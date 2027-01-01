// Every sound is made in the browser, so there are no audio files to load.
let ctx, out, room, noise, hum;
export let on = true;
const live = () => on && ctx && (ctx.state === 'running' || ctx.offline);

export function connect(c) {
  ctx = c;
  hum = null;
  const limit = c.createDynamicsCompressor();
  limit.threshold.value = -8;
  limit.ratio.value = 8;
  limit.attack.value = 0.002;
  out = c.createGain();
  out.gain.value = 0.8;
  out.connect(limit).connect(c.destination);
  noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const n = noise.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  // A small, soft room, so the metal rings somewhere.
  const len = Math.floor(c.sampleRate * 1.3), tail = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = tail.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.5;
  }
  room = c.createConvolver();
  room.buffer = tail;
  const wet = c.createGain();
  wet.gain.value = 0.35;
  room.connect(wet).connect(out);
}

// Browsers only allow sound after a touch or a key press.
export function unlock() {
  if (!on) return;
  if (!ctx) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    // Plays alongside the visitor's music and respects the iPhone silent switch.
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { /* older Safari */ }
    connect(new Audio());
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}
export function rest() {
  if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
}
export function toggle() {
  on = !on;
  if (on) unlock();
  else { drone(0); rest(); }
  return on;
}

let vol = 1;
const play = (v, make) => (...a) => { if (live()) { vol = v; make(...a); } };
function env(gain, at, attack, len, echo) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain * vol, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + len);
  g.connect(out);
  if (echo) g.connect(room);
  return g;
}
function tone(f, gain, len, { at = 0, to = f, type = 'sine', attack = 0.002, echo = false } = {}) {
  const t = ctx.currentTime + at, o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + attack + len);
  o.connect(env(gain, t, attack, len, echo));
  o.start(t);
  o.stop(t + attack + len + 0.02);
}
function air(from, to, gain, len, { at = 0, q = 1.2, attack = 0.03, echo = false } = {}) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  s.buffer = noise;
  s.loop = true;
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + attack + len);
  s.connect(f).connect(env(gain, t, attack, len, echo));
  s.start(t, Math.random() * 0.5);
  s.stop(t + attack + len + 0.02);
}
// A struck coin: overtones that don't line up, each fading at its own speed.
function coin(f, gain, len, at = 0) {
  [1, 1.51, 2.26, 2.98, 4.1].forEach((r, i) => tone(f * r * (1 + (Math.random() - 0.5) * 0.004), gain / (1 + i * 0.8), len / (1 + i * 0.45), { at, echo: true }));
  air(6500, 4000, gain * 0.7, 0.025, { at, attack: 0.001 });
}

// Better days click higher.
export const tick = play(6, (good = 0) => { tone(1500 + good * 1300, 0.09, 0.035, { type: 'triangle' }); air(5200, 3800, 0.09, 0.015, { attack: 0.001 }); });
export const ridge = play(3, () => tone(3100, 0.06, 0.03, { type: 'triangle', attack: 0.001 }));
export const pick = play(6, () => { air(1800, 3600, 0.12, 0.07, { attack: 0.01 }); tone(420, 0.06, 0.06, { to: 620 }); });
export const whoosh = play(4, () => air(500, 2600, 0.3, 0.26, { attack: 0.08 }));
export const tuck = play(3.2, () => { air(3200, 900, 0.18, 0.09, { attack: 0.004 }); coin(1320, 0.1, 0.7, 0.03); });
export const thud = play(4, () => { tone(330, 0.4, 0.2, { to: 110 }); air(700, 250, 0.3, 0.09, { attack: 0.002 }); coin(620, 0.05, 0.25); });
export const flutter = play(3, () => air(2400, 5200, 0.14, 0.1, { attack: 0.02, q: 0.8 }));
export const snap = play(1.9, () => {
  tone(120, 0.35, 0.22, { to: 55 });
  coin(1568, 0.16, 1.3);
  coin(2349, 0.13, 1.5, 0.11);
});
export const flood = play(3.2, () => { air(180, 1900, 0.34, 0.9, { attack: 0.18, q: 0.7, echo: true }); tone(70, 0.35, 0.6, { to: 42 }); });
export const win = play(1.4, () => {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.12, 1.7 - i * 0.15, { at: i * 0.085, type: 'triangle', attack: 0.012, echo: true }));
  coin(2093, 0.12, 1.6, 0.36);
  coin(3136, 0.07, 1.4, 0.5);
});
export const wrong = play(1.8, () => { tone(311, 0.16, 0.34, { type: 'triangle', attack: 0.01, echo: true }); tone(233, 0.18, 0.6, { at: 0.2, to: 220, type: 'triangle', attack: 0.01, echo: true }); });

// Rises while you press and hold, and dies away if you let go.
export function drone(v) {
  if (!hum) {
    if (!v || !live()) return;
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    g.gain.value = 0;
    f.type = 'lowpass';
    f.frequency.value = 300;
    const os = [1, 1.503, 2.01].map((r) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 82 * r;
      o.connect(f);
      o.start();
      return { o, r };
    });
    f.connect(g).connect(out);
    hum = { g, f, os };
  }
  const t = ctx.currentTime;
  hum.g.gain.setTargetAtTime(v ? 0.02 + v * 0.05 : 0, t, v ? 0.05 : 0.07);
  if (v) {
    hum.f.frequency.setTargetAtTime(300 + v * v * 2400, t, 0.05);
    hum.os.forEach(({ o, r }) => o.frequency.setTargetAtTime(82 * r * 2 ** v, t, 0.05));
  } else {
    hum.os.forEach(({ o }) => o.stop(t + 0.6));
    hum = null;
  }
}
