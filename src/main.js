import * as THREE from 'three';
import { START, END, OFFERS, clamp, inr, priceAt, bestDay, timeFacing, payFacing, totalOff, toggleOffer, leftAfter, WALLET } from './deal.js';
import { studio, makeCoin, makeToken, makeWallet, makeChip, makeNotes } from './objects.js';
import * as sound from './sound.js';

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = (ms) => { if (sound.on && !calm) navigator.vibrate?.(ms); }; // Android only; iPhones don't offer it to websites
const EDGE = 1.42; // how far a coin turns away on a bad deal
const EIGHT = -1.8, PURSE = 1.85; // the 8 on the left, the wallet on the right
const MOUTH = -1.35; // where the wallet opens
const FOV = 30, HALF = 5, CAM = HALF / Math.tan((FOV / 2) * Math.PI / 180);

// Springs take over from wherever they are, so every motion can be interrupted.
class Spring {
  constructor(x, k = 120, c = 16) { this.x = this.to = x; this.v = 0; this.k = k; this.c = c; }
  step(dt) {
    if (calm) { this.x = this.to; this.v = 0; return this.x; }
    this.v += (-this.k * (this.x - this.to) - this.c * this.v) * dt;
    return (this.x += this.v * dt);
  }
}

// A coin you can grab and turn. Let go and it spins on, then comes back to the
// angle the deal gives it.
class Turn {
  constructor(R) { this.R = R; this.x = this.y = this.vx = this.vy = 0; this.notch = 0; this.held = false; }
  step(dt) {
    if (this.held) return;
    if (calm) { this.x = this.y = this.vx = this.vy = 0; return; }
    const home = Math.round(this.y / (Math.PI * 2)) * Math.PI * 2;
    if (Math.abs(this.vy) > 5) this.vy *= Math.exp(-1.5 * dt);
    else this.vy += (-22 * (this.y - home) - 4.5 * this.vy) * dt;
    this.vx += (-70 * this.x - 9 * this.vx) * dt;
    this.y += this.vy * dt;
    this.x += this.vx * dt;
  }
  click() { // the ridged edge clicks as it passes
    const n = Math.floor(this.y / (Math.PI / 6));
    if (n !== this.notch) { this.notch = n; if (this.held || Math.abs(this.vy) > 2) sound.ridge(); }
  }
}
const turnA = new Turn(1.45), turnB = new Turn(1.7);

let state, renderer, scene, camera, rig, eight, purse, wallet, notes, top, bottom, chips = [], tokens = [], view = {};
const S = {
  day: new Spring(START, 150, 22), a: new Spring(EDGE, 60, 9), b: new Spring(EDGE, 60, 9),
  spinA: new Spring(0, 26, 6.5), spinB: new Spring(0, 26, 6.5),
  yA: new Spring(0, 60, 11), yB: new Spring(0, 60, 11), gap: new Spring(1, 170, 13),
  tuck: new Spring(0, 34, 11.6), open: new Spring(0, 90, 13), bump: new Spring(0, 160, 11),
  hold: new Spring(0, 90, 19), flood: new Spring(0, 26, 10.4), px: new Spring(0, 40, 12), py: new Spring(0, 40, 12),
};
const fresh = () => ({ mode: 'play', on: new Set(), now: false, late: false, moved: false, msg: '', msgUntil: 0, holding: false, clock: 0, saved: 0, t: 0, noted: 0 });

const day = () => Math.round(clamp(S.day.to, START, END));
const shownDay = () => Math.round(clamp(S.day.x, START, END));
const facingA = () => (state.now ? 1 : timeFacing(S.day.x, state.late));
const ready = () => state.mode === 'play' && (state.now || timeFacing(day()) === 1) && payFacing(state.on) === 1;

// The coins drift together as the deal improves, and only touch when it is complete.
const apart = () => Math.max(0.15, 1 - facingA() * payFacing(state.on));

/* Words */
const priceEl = $('price');
priceEl.innerHTML = '<span>₹</span>' + [0, 1, ',', 2, 3, 4].map((c) => (c === ',' ? '<span>,</span>' : `<span class="d"><i>${'0123456789'.split('').map((n) => `<b>${n}</b>`).join('')}</i></span>`)).join('');
const digits = [...priceEl.querySelectorAll('i')];
let lastPrice, lastLine, lastWhen;
function showPrice(p) {
  p = Math.round(p / 10) * 10;
  if (p === lastPrice) return;
  lastPrice = p;
  String(p).padStart(5, '0').split('').forEach((n, i) => { digits[i].style.transform = `translateY(${-n * 0.92}em)`; });
}
const dayName = (d) => (d === START ? 'Today, 8 January' : `${d} January`);

function words() {
  const d = shownDay(), off = totalOff(state.on), m = state.mode;
  let when = dayName(d), line, main = '', alt = '';
  showPrice(priceAt(d, state.late) - off);
  if (m === 'play') {
    const a = state.now || timeFacing(day()) === 1, b = payFacing(state.on) === 1;
    if (a && b) { line = 'Both coins face you. That’s the deal.'; main = 'Press and hold to buy'; }
    else if (!state.moved && !state.now) line = 'Drag sideways to travel through January, or grab a coin and turn it.';
    else if (a) line = off ? `${inr(2500 - off)} still on the table. Throw another offer.` : 'The time is right. Now throw cards from your wallet at the bottom coin.';
    else if (b) line = 'You’re paying the right way. Now find the day.';
    else {
      const diff = priceAt(START) - priceAt(day());
      line = diff > 0 ? `${inr(diff)} less than today. Keep going until the coin faces you.` : 'The top coin turns away when it’s a bad day to buy.';
    }
    if (performance.now() < state.msgUntil) line = state.msg;
    if (state.now) alt = 'I can wait';
    else if (!(a && b)) alt = 'I need it today';
  } else if (m === 'run') line = state.note || 'Agent8 is watching the price for you.';
  else if (m === 'pay') {
    when = 'Paid from your wallet';
    line = `Agent8 is paying ${inr(priceAt(d, state.late) - off)}.`;
  } else {
    when = `Bought ${state.now ? 'today' : `on ${d} January`}`;
    const waited = priceAt(START) - priceAt(d, state.late);
    line = waited > 0 ? `${inr(waited)} saved by waiting, ${inr(off)} by paying right.` : `${inr(off)} saved by paying right.`;
    main = 'Start again';
    if (!state.late && !state.now) alt = 'What if the forecast is wrong?';
  }
  if (when !== lastWhen) $('when').textContent = lastWhen = when;
  if (line !== lastLine) {
    lastLine = line;
    const el = $('line');
    el.textContent = line;
    el.classList.remove('swap');
    void el.offsetWidth;
    el.classList.add('swap');
    clearTimeout(words.t);
    words.t = setTimeout(() => { $('live').textContent = `${when}. ${inr(priceAt(d, state.late) - off)}. ${line}`; }, 500);
  }
  for (const [id, t] of [['main', main], ['alt', alt]]) {
    const el = $(id);
    if (el.textContent !== t) { el.textContent = t; el.hidden = !t; }
  }
}
const say = (msg) => { state.msg = msg; state.msgUntil = performance.now() + 2800; };

/* Actions */
const spin = (s, turns = 1) => { s.x -= Math.PI * 2 * turns; };
function goDay(d) {
  if (state.mode !== 'play') return;
  state.now = false;
  state.moved = true;
  S.day.to = clamp(d, START, END);
  $('day').value = day();
}
let wasReady = false;
function settle() {
  const r = ready();
  if (r && !wasReady) { S.gap.to = 0; sound.snap(); buzz([12, 90, 18]); spin(S.spinA); spin(S.spinB, -1); }
  if (!r && ['play', 'run'].includes(state.mode)) S.gap.to = apart();
  wasReady = r;
}
function offer(t) {
  const r = toggleOffer(state.on, t.id);
  say(r.msg);
  state.on = r.on;
  if (r.ok) {
    sound.tuck();
    buzz(8);
    if (r.removed !== t.id) { // it hits, its discount lands, and it flies back to its place
      spin(S.spinB);
      S.yB.v -= 3;
      t.vel.set(7, 6, 4);
      t.w = 10;
      t.back = true;
      chip(t);
    }
    if (r.removed) { const o = tokens.find((x) => x.id === r.removed); o.vel.set(0, 5, 0); }
  } else {
    sound.thud();
    buzz(30);
    S.spinB.v += 3.5;
    t.vel.set(13, 7, 5);
    t.w = 18;
    t.back = true;
  }
  S.b.to = (1 - payFacing(state.on)) * EDGE;
  tokens.forEach((x) => x.mark(state.on.has(x.id)));
}
// The discount leaves the coin and lands in the wallet.
function chip(t) {
  if (calm) return;
  const mesh = t.chip ??= makeChip(inr(t.off));
  if (!chips.some((c) => c.mesh === mesh)) chips.push({ mesh, t: 0, off: t.off, id: t.id });
  rig.add(mesh);
}
function flyChips(dt) {
  for (const c of [...chips]) {
    c.t += dt / 0.85;
    const u = Math.min(1, c.t), v = 1 - u, m = c.mesh;
    m.position.set(EIGHT * v * v + 0.1 * 2 * u * v + view.bag.x * u * u, -1.1 * v * v + 4.4 * 2 * u * v + (MOUTH * view.bag.s + view.bag.y - 0.7) * u * u, u < 0.9 ? 0.9 - u * 0.5 : 0.07);
    m.rotation.set(u * 7, u * 3, 0);
    m.scale.setScalar(Math.min(1, u * 6) * (1 - 0.45 * u ** 6));
    if (u < 1) continue;
    chips.splice(chips.indexOf(c), 1);
    rig.remove(m);
    S.bump.v -= 2.2;
    sound.tuck();
  }
}

function lob(t) {
  if (state.mode !== 'play') return;
  if (state.on.has(t.id)) offer(t);
  else if (!t.dash) { t.dash = true; t.back = false; t.clear = t.away > 1.2; sound.whoosh(); }
}

function commit() {
  if (!ready()) return;
  state.holding = false;
  S.hold.to = 0;
  S.flood.to = 1;
  state.target = day();
  sound.flood();
  buzz(40);
  if (state.now) return finish();
  play(START, state.target, () => finish());
}
function play(from, to, done, secs = 3.2) {
  state.mode = 'run';
  state.run = { from, to, t: 0, secs: calm ? 0.4 : secs, done };
  S.gap.to = 1;
}
function finish() {
  const d = state.now ? START : shownDay();
  if (state.now) S.day.to = START;
  state.mode = 'pay';
  state.t = 0;
  state.noted = 0;
  state.bought = d;
  state.saved = priceAt(START) - priceAt(d, state.late) + totalOff(state.on);
  top.back.set(inr(state.saved));
  bottom.back.set('saved');
  S.gap.to = 0;
  S.open.to = 1;
  sound.snap();
}
// The wallet pays, then the 8 drops into it as the money you kept.
function pay(dt) {
  const was = state.t, at = (s) => was < s && state.t >= s;
  state.t += calm ? dt * 8 : dt;
  const n = notes.filter((_, i) => state.t > 0.45 + i * 0.1).length;
  if (n > state.noted) { state.noted = n; if (!calm) sound.flutter(); }
  if (at(2.5)) { S.spinA.to = Math.PI * 3; S.spinB.to = -Math.PI * 3; sound.win(); }
  if (at(3.5)) { S.tuck.to = 1; sound.whoosh(); }
  if (at(4.3)) { S.open.to = 0; S.bump.v -= 3; sound.tuck(); state.mode = 'done'; }
}
function unpay() {
  S.tuck.to = S.open.to = 0;
  S.spinA.to = S.spinB.to = 0;
}
// What the wallet says: the money in it, and what you would keep.
let keep = leftAfter(START);
function money(dt) {
  const d = shownDay(), m = state.mode, paying = m === 'pay' || m === 'done';
  const spent = WALLET - leftAfter(state.bought ?? START, state.on, state.late);
  const u = paying ? clamp((state.t - 0.45) / 1.6, 0, 1) : 0;
  const inAir = chips.reduce((a, c) => a + (state.on.has(c.id) ? c.off : 0), 0); // not counted until it lands
  const to = leftAfter(d, state.on, state.late) - inAir;
  keep = calm || Math.abs(to - keep) < 15 ? to : keep + (to - keep) * Math.min(1, dt * 10);
  const line = paying ? `${inr(leftAfter(START))} on day one` : `Buy ${d === START ? 'now' : `on ${d} Jan`}, keep ${inr(Math.round(keep / 10) * 10)}`;
  const big = u === 1 ? WALLET - spent : Math.round((WALLET - spent * u * u * (3 - 2 * u)) / 10) * 10;
  wallet.set(inr(big), line, paying);
  notes.forEach((n, i) => {
    const q = m === 'pay' && !calm ? (state.t - 0.45 - i * 0.1) / 1.05 : -1, side = ((i * 0.618) % 1) - 0.5;
    n.visible = q > 0 && q < 1;
    if (!n.visible) return;
    n.position.set(view.bag.x + side * 3.4 * q - 1.4 * q * q, MOUTH * view.bag.s + view.bag.y - 0.55 + 1.6 * q + 8.5 * q * q, 0.06 + 1.5 * q * q);
    n.rotation.set(-0.9 * q + Math.sin(q * 8 + i) * 0.4 * q, Math.sin(q * 7 + i * 2) * 0.7 * q, -side * 1.8 * q);
  });
}
function wrong() {
  state.late = true;
  state.note = '';
  unpay();
  S.day.x = S.day.to = START;
  play(START, 17, () => {
    state.note = 'The price didn’t drop, so Agent8 didn’t buy. Next best day: 26 January.';
    sound.wrong();
    setTimeout(() => state.mode === 'run' && play(17, bestDay(17, true), finish, 2.2), calm ? 1500 : 3000);
    state.run = null;
  });
}
function reset() {
  state = fresh();
  wasReady = false;
  S.flood.to = 0;
  unpay();
  S.gap.to = 1;
  S.day.to = START;
  $('day').value = START;
  S.b.to = EDGE;
  tokens.forEach((t) => { t.dash = false; t.mark(false); });
}

const STRIP = 170;
let sharp = 1;
/* Layout: one unit is a tenth of the window height */
function resize() {
  const w = $('gl').clientWidth, h = $('gl').clientHeight, hw = HALF * (w / h), tall = w / h < 1.25;
  const px = h / (HALF * 2);
  // Upright phones: fit the 8 and its cards between the top edge and the words.
  const head = document.querySelector('header').offsetTop + 34, room = document.querySelector('main').offsetTop - head - 8;
  const s = tall ? clamp(Math.min(hw / 3.72, room / (6.75 * px)), 0.3, 0.92) : Math.min(1.12, hw * 0.147);
  const spare = Math.max(0, room - 6.75 * px * s);
  // Small screens: spare width goes to the wallet, so its words stay readable.
  const big = tall ? clamp((hw * 2 - 0.3 - 3.75 * s) / (3.4 * s), 1, 1.15) : h < 480 ? 1.15 : 1;
  const bag = { s: big, x: PURSE + 1.7 * (big - 1), y: 3.2 * (big - 1) }; // grows up and to the right
  view = { w, h, hw, tall, s, bag, x: tall ? -1.7 * (big - 1) * s : Math.min(hw * 0.46, hw - (3.8 + 3.4 * (big - 1)) * s), y: tall ? HALF - (head + spare * 0.35) / px - 3.38 * s : 0, px };
  view.cx = w / 2 + (view.x + EIGHT * s) * px; // the middle of the 8
  if (!w || !h) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * sharp);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  rig.position.set(view.x, view.y, 0);
  rig.scale.setScalar(s);
  const r = $('ruler'), q = Math.min(devicePixelRatio, 2);
  r.width = w * q;
  r.height = STRIP * q; // only a strip, so phones repaint less
  view.q = q;
  view.ry = h / 2 - (view.y + 1.72 * s) * view.px;
  r.style.top = `${view.ry - 70}px`;
  tokens.forEach((t, i) => t.slot(i));
}
const local = (e) => new THREE.Vector3(((e.clientX / view.w) * 2 - 1) * view.hw - view.x, (1 - (e.clientY / view.h) * 2) * HALF - view.y, 0).divideScalar(view.s);

/* The ruler: every tick is a day, taller when it is a better day */
function ruler() {
  const c = $('ruler').getContext('2d'), { q, w } = view;
  c.setTransform(q, 0, 0, q, 0, 0);
  c.clearRect(0, 0, w, STRIP);
  if (S.flood.x > 0.3 && state.mode !== 'run') return;
  const cream = document.body.classList.contains('cream');
  const cx = view.cx, y = 70, gap = view.gap = view.tall ? 44 : 68, t = S.day.x;
  c.textAlign = 'center';
  c.font = '500 13px Inter';
  for (let i = START * 4; i <= END * 4; i++) {
    const d = i / 4, x = cx + (d - t) * gap;
    if (x < -30 || x > w + 30) continue;
    const g = timeFacing(d, state.late), whole = i % 4 === 0;
    const len = (whole ? 12 : 6) + g * g * Math.min(view.tall ? 46 : 92, view.h * 0.11);
    c.globalAlpha = whole ? 1 : 0.5;
    c.fillStyle = g > 0.985 ? '#FF7A2B' : cream ? '#0E1F16' : '#F7F4ED';
    c.fillRect(x - 1, y - len / 2, 2, len);
    if (whole && (view.h > 480 || view.tall || x > w * 0.46)) { // clear of the words on a sideways phone
      c.globalAlpha = 0.85; c.fillText(d, x, y + Math.min(view.tall ? 50 : 74, view.h * 0.12)); }
  }
}

const BAD = new THREE.Color('#0A1F15'), GOOD = new THREE.Color('#037845'), mix = new THREE.Color();
let last = performance.now(), tickDay = START, lastPull = 0, waiting = 0;
// If frames run slow, draw fewer pixels. If that doesn't help (an iPhone in Low
// Power Mode is capped at 30 a second), go back to full sharpness and stop.
const speed = { n: 0, sum: 0, before: 0, done: false };
function pace(ms) {
  if (speed.done || ms > 120 || document.hidden) return;
  speed.sum += ms;
  if (++speed.n < 60) return;
  const avg = speed.sum / speed.n;
  speed.n = speed.sum = 0;
  if (speed.before && avg > speed.before * 0.9) { sharp = Math.min(1, sharp / 0.8); speed.done = true; }
  else if (avg > 21 && sharp > 0.6) { speed.before = avg; sharp *= 0.8; }
  else { speed.done = speed.before > 0; return; }
  resize();
}
function frame(now) {
  requestAnimationFrame(frame);
  if (about.open && !about.classList.contains('bye') && ++waiting > 3) { last = now; return; } // rest while it's hidden
  const real = Math.min((now - last) / 1000, 0.05);
  pace(now - last);
  last = now;
  update(real, now / 1000);
  renderer.render(scene, camera);
}

function update(dt, time) {
  if (state.run) {
    const r = state.run;
    r.t = Math.min(1, r.t + dt / r.secs);
    const e = r.t * r.t * (3 - 2 * r.t);
    S.day.x = S.day.to = r.from + (r.to - r.from) * e;
    S.day.v = 0;
    if (r.t === 1) { state.run = null; r.done(); }
  }
  if (state.holding) {
    state.clock += dt;
    if (state.clock > 0.12) S.hold.to = Math.min(1, S.hold.to + dt / 0.95);
    if (S.hold.to >= 1) commit();
  } else if (state.mode === 'play') S.hold.to = 0;

  if (state.mode === 'pay') pay(dt);
  flyChips(dt);
  money(dt);
  const pull = state.holding ? S.hold.to : 0;
  if (pull !== lastPull) sound.drone(lastPull = pull);

  S.a.to = (1 - facingA()) * EDGE;
  settle();
  const steps = Math.max(1, Math.ceil(dt / 0.006)), h = dt / steps;
  for (let i = 0; i < steps; i++) {
    for (const k in S) S[k].step(h);
    for (const t of tokens) t.step(h, time);
    turnA.step(h);
    turnB.step(h);
  }
  turnA.click();
  turnB.click();
  const d = shownDay();
  if (d !== tickDay) { tickDay = d; sound.tick(timeFacing(d, state.late)); }
  top.front.set(String(d), 'JAN');
  const off = totalOff(state.on);
  bottom.front.set(off ? '−' + off.toLocaleString('en-IN') : '₹', off ? 'OFF' : '');

  const lean = clamp(S.day.v * 0.05, -0.5, 0.5), idle = calm ? 0 : 1, hold = S.hold.x;
  const shake = hold * 0.03 * idle;
  top.group.rotation.set(Math.sin(time * 0.8) * 0.035 * idle - S.py.x * 0.1 + turnA.x, -S.a.x + S.spinA.x + turnA.y + lean + S.px.x * 0.12, 0);
  bottom.group.rotation.set(Math.sin(time * 0.7 + 1) * 0.035 * idle - S.py.x * 0.1 + turnB.x, S.b.x + S.spinB.x + turnB.y + S.px.x * 0.12, 0);
  const g = S.gap.x * 0.17;
  top.group.position.set(Math.sin(time * 71) * shake, 1.7 + g + S.yA.x - hold * 0.1 + Math.sin(time * 0.9) * 0.03 * idle, 0);
  bottom.group.position.set(Math.cos(time * 67) * shake, -1.45 - g + S.yB.x + hold * 0.1 + Math.sin(time * 0.9 + 0.6 * S.gap.x) * 0.03 * idle, 0);
  eight.scale.setScalar(1 - hold * 0.05);
  const k = S.tuck.x, j = clamp(k, 0, 1); // 0 = side by side, 1 = the 8 is in the wallet
  eight.position.set(EIGHT * (1 - k) + (view.tall ? 1.7 * (view.bag.s - 1) : 0) * k, 0.36 * k + Math.sin(j * Math.PI) * 1.75 + S.bump.x * j, 0.06 * k);
  eight.scale.multiplyScalar(1 - 0.38 * k);
  const bag = view.bag, mid = view.tall ? 1.7 * (bag.s - 1) : 0; // ends in the middle of the screen
  purse.position.set(bag.x * (1 - k) + mid * k, bag.y * (1 - k) + 0.5 * k + S.bump.x, 0);
  purse.scale.setScalar(bag.s * (1 - k) + 1.12 * k);
  wallet.front.rotation.x = S.open.x * 0.2 + hold * 0.06;
  wallet.front.position.z = 0.14 + 0.32 * j;
  camera.position.set(S.px.x * 0.5, S.py.x * 0.35, CAM);
  camera.lookAt(0, 0, 0);
  const glow = (S.day.x - START) * 0.16; // the light moves with the days, and ends where the numbers read best
  scene.environmentRotation.set(0, glow + (1.44 - glow) * j + S.px.x * 0.35, 0);

  mix.copy(BAD).lerp(GOOD, clamp((1 - Math.abs(S.a.x) / EDGE) * 0.75 + (1 - Math.abs(S.b.x) / EDGE) * 0.25, 0, 1) ** 1.5);
  document.body.style.backgroundColor = mix.getStyle();
  const cx = view.cx, cy = view.h / 2 - view.y * view.px;
  const reach = Math.hypot(Math.max(cx, view.w - cx), Math.max(cy, view.h - cy)) + 20;
  const f = clamp(Math.max(S.flood.x, hold * 0.42), 0, 1);
  $('flood').style.clipPath = `circle(${(f * reach).toFixed(1)}px at ${cx}px ${cy}px)`;
  const cream = S.flood.x > 0.5;
  if (cream !== document.body.classList.contains('cream')) {
    document.body.classList.toggle('cream', cream);
    document.querySelector('meta[name=theme-color]').content = cream ? '#F7F4ED' : '#0B2418'; // tints Safari's bars
  }
  $('labels').classList.toggle('off', state.mode !== 'play');
  tokens.forEach((t) => t.place());
  ruler();
  words();
}

// The bottom coin, measured from the wallet.
const spot = new THREE.Vector3();
const coinSpot = () => spot.set((EIGHT - view.bag.x) / view.bag.s, (-1.45 - view.bag.y) / view.bag.s, 0);

/* Offers are objects with weight: hold, throw, collide, return */
class Token {
  constructor({ id, name, off }) {
    this.id = id;
    this.off = off;
    this.mesh = makeToken(id, name, `−${inr(off)}`);
    this.home = new THREE.Vector3();
    this.pos = new THREE.Vector3(0, -9, 2);
    this.vel = new THREE.Vector3();
    this.at = new THREE.Vector3();
    this.w = 0;
    this.r = 0;
    this.tapped = -1e4;
    this.seed = Math.random() * 6;
    this.el = document.createElement('button');
    this.el.setAttribute('aria-label', `${name}, ${inr(off)} off`); // the words are printed on the card
    this.el.setAttribute('aria-pressed', false);
    this.el.onclick = (e) => { if (e.timeStamp - this.tapped > 600) lob(this); }; // keyboards and screen readers
    $('labels').append(this.el);
    purse.add(this.mesh);
  }
  mark(on) {
    if (on !== this.on) this.mesh.userData.draw(on);
    this.on = on;
    this.el.setAttribute('aria-pressed', on);
  }
  // Positions are measured from the wallet. The first card sits at the back.
  slot(i) {
    this.home.set(0, -0.3 - i * 0.5, -0.24 + i * 0.075);
    if (this.pos.y < -8) this.pos.copy(this.home);
    const b = view.bag, s = view.s * view.px, st = this.el.style;
    st.width = `${3 * b.s * s}px`;
    st.height = `${0.5 * b.s * s}px`;
    st.transform = `translate(${view.w / 2 + view.x * view.px + (b.x - 1.5 * b.s) * s}px,${view.h / 2 - view.y * view.px - ((this.home.y + 0.95) * b.s + b.y) * s}px)`;
  }
  toCoin(ahead) { const c = coinSpot(); return Math.hypot(this.pos.x + this.vel.x * ahead - c.x, this.pos.y + this.vel.y * ahead - c.y); }
  get away() { return this.pos.distanceTo(this.home); }
  step(h, time) {
    let k = 46, c = 8.5;
    if (this.held) { this.at.copy(this.held); k = 420; c = 34; }
    else if (state.mode !== 'play') { this.at.copy(this.home).setY(MOUTH - 0.95); this.back = this.dash = false; } // sinks out of the way
    else if (this.dash) { // up out of its slot, then across to the coin
      const out = this.pos.y > this.home.y + 1.1 || Math.abs(this.pos.x) > 1.5;
      if (out || this.clear) { this.clear = true; this.at.copy(coinSpot()).setZ(0.75); k = 90; c = 9; }
      else { this.at.copy(this.home); this.at.y += 1.7; k = 130; c = 12; }
    } else if (this.back) { // back above the slot, then down into it
      const up = this.pos.y > this.home.y + 1.1, over = Math.abs(this.pos.x) < 0.3;
      this.at.set(0, this.home.y + 1.6, up ? this.home.z : 0.9);
      if (up && over && Math.abs(this.pos.z - this.home.z) < 0.1) this.back = false;
    } else { this.at.copy(this.home); k = 90; c = 15; if (!calm) this.at.y += Math.sin(time * 1.1 + this.seed) * 0.012; }
    if (calm && !this.held) { this.pos.copy(this.at); this.vel.set(0, 0, 0); this.w = this.r = 0; }
    else {
      this.vel.addScaledVector(this.at.clone().sub(this.pos), k * h).multiplyScalar(Math.exp(-c * h));
      this.pos.addScaledVector(this.vel, h);
      this.w += (-this.r * 30 - this.w * 4) * h;
      this.r += this.w * h;
    }
    if (this.dash && this.toCoin(0) < 1.25) { this.dash = false; offer(this); }
  }
  place() {
    const m = this.mesh, v = this.vel;
    m.position.copy(this.pos);
    const d = state.mode === 'play' ? this.away : 0, tilt = clamp((d - 0.9) / 0.8, 0, 1); // flat and full size in its slot
    m.scale.setScalar(state.mode === 'play' ? 1 - 0.5 * clamp(d / 1.6, 0, 1) : 1 - 0.14 * clamp(this.away / 0.6, 0, 1));
    m.rotation.set(clamp(-v.y * 0.05, -0.9, 0.9) * tilt, (clamp(v.x * 0.06, -1.1, 1.1) + this.r) * tilt, 0);
  }
}

function pointers() {
  const gl = $('gl');
  // A card's label is part of the card, so a thumb landing there still works.
  const both = (type, fn) => [gl, $('labels')].forEach((el) => el.addEventListener(type, fn));
  let drag = null;
  // Which coin is under the pointer. An edge-on coin is thin, but never too thin to grab.
  const coinAt = (q) => (state.mode === 'pay' ? [] : state.mode === 'done' ? [[turnA, top]] : [[turnA, top], [turnB, bottom]]).find(([t, c]) => {
    const p = q.clone().sub(eight.position).divideScalar(eight.scale.x);
    const wide = Math.max(0.6, t.R * Math.abs(Math.cos(c.group.rotation.y)));
    return Math.hypot((p.x - c.group.position.x) / wide, (p.y - c.group.position.y) / t.R) < 1;
  })?.[0];
  both('pointerdown', (e) => {
    if (drag) return;
    const p = local(e);
    const label = e.target.closest('#labels button');
    const coin = label ? null : coinAt(p);
    if (state.mode !== 'play' && !coin) return;
    const t = label ? tokens.find((t) => t.el === label) : null;
    (label || gl).setPointerCapture(e.pointerId);
    gl.classList.add('held');
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t, day: S.day.x, v: 0, lx: e.clientX, lt: e.timeStamp, moved: false, coin, ty: coin?.y, tx: coin?.x };
    if (coin) { coin.held = true; coin.vx = coin.vy = 0; }
    const onEight = Math.hypot(p.x - EIGHT, p.y - 1.8) < 1.7 || Math.hypot(p.x - EIGHT, p.y + 1.5) < 1.9;
    if (t) { t.dash = false; sound.pick(); }
    else { drag.t = null; if (ready() && onEight) { state.holding = true; state.clock = 0; } }
  });
  both('pointermove', (e) => {
    const mx = (e.clientX / view.w) * 2 - 1, my = 1 - (e.clientY / view.h) * 2;
    S.px.to = mx;
    S.py.to = my;
    if (!drag && e.pointerType === 'mouse') {
      gl.style.cursor = coinAt(local(e)) ? '' : state.mode === 'play' ? 'ew-resize' : 'default';
    }
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
    drag.moved = true;
    if (drag.t) { const p = local(e); (drag.t.held ??= new THREE.Vector3()).set((p.x - view.bag.x) / view.bag.s, (p.y - view.bag.y) / view.bag.s, 1.3); return; }
    if (state.holding) state.holding = false;
    if (!drag.coin && state.mode !== 'play') return;
    const dt = Math.max(1, e.timeStamp - drag.lt);
    drag.v = drag.v * 0.6 + ((e.clientX - drag.lx) / dt) * 0.4;
    drag.lx = e.clientX;
    drag.lt = e.timeStamp;
    if (drag.coin) { // the metal stays under your finger
      const c = drag.coin, r = c.R * view.s * view.px;
      c.y = drag.ty + (e.clientX - drag.x) / r;
      c.x = clamp(drag.tx + (e.clientY - drag.y) / r, -1, 1);
      return;
    }
    let d = drag.day - (e.clientX - drag.x) / view.gap;
    if (d < START) d = START - (START - d) * 0.25; // soft ends
    if (d > END) d = END + (d - END) * 0.25;
    state.now = false;
    state.moved = true;
    S.day.v = (d - S.day.x) * 14;
    S.day.x = S.day.to = d;
  });
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { t, moved, v, coin } = drag, stale = e.timeStamp - drag.lt > 90;
    drag = null;
    gl.classList.remove('held');
    state.holding = false;
    if (coin) {
      coin.held = false;
      if (moved && !stale) coin.vy = clamp((v * 1000) / (coin.R * view.s * view.px), -24, 24);
      if (moved && state.mode === 'play') {
        if (coin === turnA && facingA() < 1) say('It turns away again, because this isn’t the best day yet.');
        if (coin === turnB && payFacing(state.on) < 1) say('It turns away again. Add offers to make it face you.');
      }
    } else if (t) {
      t.held = null;
      t.tapped = e.timeStamp;
      t.clear = moved;
      if (!moved) return lob(t);
      t.back = true;
      const hit = t.toCoin(0.16) < 2.1; // where the throw is heading
      if (hit && state.on.has(t.id)) say('Already applied. Tap the card to take it off.');
      else if (hit) lob(t);
    } else if (moved && state.mode === 'play') goDay(Math.round(S.day.x - (stale ? 0 : clamp((v * 190) / view.gap, -4, 4))));
  };
  both('pointerup', up);
  both('pointercancel', up);
  let wheel = 0;
  gl.addEventListener('wheel', (e) => {
    e.preventDefault();
    wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(wheel) > 40) { goDay(day() + Math.sign(wheel)); wheel = 0; }
  }, { passive: false });
}

function buttons() {
  const m = $('main');
  const start = () => { if (state.mode === 'play') { state.holding = true; state.clock = 0.12; } };
  const stop = () => { state.holding = false; };
  m.addEventListener('pointerdown', (e) => { m.setPointerCapture(e.pointerId); start(); });
  m.addEventListener('pointerup', stop);
  m.addEventListener('pointercancel', stop);
  m.addEventListener('contextmenu', (e) => e.preventDefault());
  m.addEventListener('click', (e) => {
    if (state.mode === 'done') reset();
    else if (state.mode === 'play' && e.detail === 0) commit(); // keyboard and screen readers
  });
  $('alt').onclick = () => {
    if (state.mode === 'done') return wrong();
    if (state.now) state.now = false;
    else { S.day.to = START; $('day').value = START; state.now = true; spin(S.spinA); }
  };
  $('sound').onclick = (e) => {
    const on = sound.toggle();
    e.target.textContent = on ? 'Sound on' : 'Sound off';
    e.target.setAttribute('aria-pressed', on);
    sound.tuck();
  };
  // Safari counts the end of a touch, not the start
  for (const k of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, sound.unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { state.holding = false; sound.rest(); } else sound.unlock(); });
  $('day').oninput = (e) => goDay(+e.target.value);
  addEventListener('keydown', (e) => {
    if (about.open || e.target.matches('input') || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    goDay(day() + (e.key === 'ArrowRight' ? 1 : -1));
  });
}

/* The opening screen says what this is. Closing it drops the coins in. */
const about = $('about');
let dropped = false;
function openAbout() {
  about.classList.remove('bye');
  about.showModal();
}
function drop() {
  if (dropped) return;
  dropped = true;
  setTimeout(sound.tuck, 420);
  setTimeout(sound.tuck, 560);
  if (calm) return;
  S.yA.x = 11; S.yB.x = 8.5;
  S.spinA.x = -Math.PI * 7; S.spinB.x = Math.PI * 6;
}
function closeAbout() {
  if (about.classList.contains('bye')) return;
  about.classList.add('bye');
  drop();
  setTimeout(() => about.close(), calm ? 0 : 560);
}

async function init() {
  state = fresh();
  $('go').onclick = closeAbout;
  $('info').onclick = openAbout;
  about.addEventListener('cancel', (e) => { e.preventDefault(); closeAbout(); });
  about.addEventListener('close', drop);
  openAbout();
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('gl'), alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch {
    $('line').textContent = 'This prototype needs 3D graphics, which are switched off in this browser.';
    return;
  }
  await Promise.all(['700 80px "League Spartan"', '500 16px Inter'].map((f) => document.fonts.load(f, '₹8')));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  scene = new THREE.Scene();
  scene.environment = studio(renderer);
  camera = new THREE.PerspectiveCamera(FOV, 1, 1, 60);
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-3, 5, 8);
  scene.add(key);
  rig = new THREE.Group();
  scene.add(rig);
  top = makeCoin(1.45);
  bottom = makeCoin(1.7);
  eight = new THREE.Group();
  eight.add(top.group, bottom.group);
  purse = new THREE.Group();
  wallet = makeWallet();
  purse.add(wallet.group);
  notes = makeNotes(14);
  rig.add(eight, purse, ...notes);
  tokens = OFFERS.map((o) => new Token(o));
  resize();
  new ResizeObserver(resize).observe($('gl')); // also catches Safari's bars and rotation
  $('gl').addEventListener('webglcontextrestored', () => { scene.environment = studio(renderer); }); // iPhones drop 3D in the background
  pointers();
  buttons();
  last = performance.now();
  requestAnimationFrame(frame);
  if (DEV) window.__eight = { finish, chips, notes: () => notes, purse: () => purse, eight: () => eight, closeAbout, turnA, turnB, top, bottom, sound, view: () => view, S, update, goDay, lob, commit, wrong, reset, tokens, ready, state: () => state };
}
init();
