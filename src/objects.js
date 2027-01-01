import * as THREE from 'three';

// Phones get smaller coin textures: they redraw on every day you pass.
const N = Math.min(screen.width, screen.height) < 600 ? 512 : 720;
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

// A dark photo studio: a few softboxes, so the metal gets long clean highlights.
export function studio(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x120a06);
  const box = (color, power, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  box(0xfff1e2, 9, 7, 2.2, 0, 8, 4);
  box(0xffffff, 6, 1.6, 9, -8, 1, 4);
  box(0xffd2b0, 4, 1.2, 9, 8, 0, 3);
  box(0xffe3cc, 5, 1.3, 9, -3.6, 2, 10);
  box(0xffc79c, 2.2, 5, 1.2, 2.5, 4.2, 10);
  box(0xff9a5c, 1.1, 3, 5, 5, -1.5, 9);
  box(0x2fbf80, 1.2, 9, 3, 0, -8, 1);
  box(0xffe7d6, 3, 5, 5, 3, 3, -9);
  const p = new THREE.PMREMGenerator(renderer);
  const t = p.fromScene(s, 0.03).texture;
  p.dispose();
  return t;
}

// Points the metal grain around the centre, like a spun watch dial.
let grain;
function spun() {
  if (grain) return grain;
  const n = 512, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = Math.atan2(y - n / 2 + 0.5, x - n / 2 + 0.5) + Math.PI / 2, i = (y * n + x) * 4;
    d[i] = (Math.cos(a) * 0.5 + 0.5) * 255;
    d[i + 1] = (Math.sin(a) * 0.5 + 0.5) * 255;
    d[i + 2] = d[i + 3] = 255;
  }
  grain = new THREE.DataTexture(d, n, n);
  grain.minFilter = grain.magFilter = THREE.LinearFilter;
  grain.needsUpdate = true;
  return grain;
}

class Face {
  constructor(radius, depth, material) {
    this.c = canvas(N, N);
    this.b = canvas(N, N);
    this.map = new THREE.CanvasTexture(this.c);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 8;
    this.bump = new THREE.CanvasTexture(this.b);
    this.bump.anisotropy = 8;
    const g = new THREE.RingGeometry(0.0001, radius, 128, 40);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const q = Math.hypot(p.getX(i), p.getY(i)) / radius;
      p.setZ(i, -depth * (1 - q * q));
    }
    g.computeVertexNormals();
    const m = material.clone();
    m.map = this.map;
    m.bumpMap = this.bump;
    m.bumpScale = 2.6;
    m.roughness = 0.34;
    m.anisotropy = 0.88;
    m.anisotropyMap = spun();
    m.clearcoat = 0.25;
    this.mesh = new THREE.Mesh(g, m);
    this.set('');
  }
  set(big, small = '') {
    const key = big + '|' + small;
    if (key === this.key) return;
    this.key = key;
    const draw = (cv, bg, fg, blur) => {
      const x = cv.getContext('2d');
      x.setTransform(N / 1024, 0, 0, N / 1024, 0, 0);
      x.shadowColor = 'transparent';
      x.fillStyle = bg;
      x.fillRect(0, 0, 1024, 1024);
      // Safari has no canvas blur filter, so draw off-canvas and keep only the soft shadow.
      const off = blur ? 2048 : 0;
      if (blur) { x.shadowColor = fg; x.shadowBlur = blur * 2 * N / 1024; x.shadowOffsetX = off * N / 1024; }
      x.fillStyle = fg;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      let size = 460;
      x.font = `700 ${size}px "League Spartan"`;
      const w = x.measureText(big).width;
      if (w > 760) size *= 760 / w;
      x.font = `700 ${size}px "League Spartan"`;
      x.fillText(big, 512 - off, small ? 490 : 540);
      if (small) {
        x.font = '700 96px "League Spartan"';
        x.fillText(small, 512 - off, 490 + size * 0.5 + 50);
      }
    };
    draw(this.c, '#fff', '#1d120d', 0);
    draw(this.b, '#fff', '#000', 5);
    this.map.needsUpdate = this.bump.needsUpdate = true;
  }
}

export function makeCoin(R) {
  const h = 0.36;
  const metal = new THREE.MeshPhysicalMaterial({ color: 0xf47a3c, metalness: 1, roughness: 0.2, clearcoat: 0.5, clearcoatRoughness: 0.12, envMapIntensity: 1.25 });
  const pts = [];
  const b = 0.075;
  const inner = R * 0.9;
  pts.push(new THREE.Vector2(inner - 0.03, h / 2 - 0.07), new THREE.Vector2(inner, h / 2 - 0.05), new THREE.Vector2(inner + 0.04, h / 2 - 0.008), new THREE.Vector2(inner + 0.07, h / 2));
  for (let i = 0; i <= 5; i++) {
    const a = (i / 5) * Math.PI / 2;
    pts.push(new THREE.Vector2(R - b + Math.sin(a) * b, h / 2 - b + Math.cos(a) * b));
  }
  const n = pts.length;
  const half = pts.map((p) => p.clone());
  for (let i = n - 1; i >= 0; i--) half.push(new THREE.Vector2(pts[i].x, -pts[i].y));
  const g = new THREE.LatheGeometry(half.reverse(), 960);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r > R - 0.004) {
      const k = 1 - (0.016 * (0.5 + 0.5 * Math.cos(Math.atan2(z, x) * 120))) / 1;
      p.setX(i, x * k);
      p.setZ(i, z * k);
    }
  }
  g.computeVertexNormals();
  const body = new THREE.Mesh(g, metal);
  body.material.side = THREE.DoubleSide;
  body.rotation.x = Math.PI / 2;
  const front = new Face(inner, 0.085, metal);
  front.mesh.position.z = h / 2 - 0.06;
  const back = new Face(inner, 0.085, metal);
  back.mesh.position.z = -h / 2 + 0.06;
  back.mesh.rotation.y = Math.PI;
  const group = new THREE.Group();
  group.add(body, front.mesh, back.mesh);
  return { group, front, back, R };
}

const W = 3, H = 1.9; // a card in the wallet; only its top strip shows
function shape(id) {
  const s = new THREE.Shape(), r = 0.1, w = W / 2, h = H / 2;
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h);
  s.quadraticCurveTo(w, -h, w, -h + r);
  if (id === 'coupon') s.lineTo(w, -0.12), s.absarc(w, 0, 0.12, -Math.PI / 2, Math.PI / 2, true);
  s.lineTo(w, h - r);
  s.quadraticCurveTo(w, h, w - r, h);
  s.lineTo(-w + r, h);
  s.quadraticCurveTo(-w, h, -w, h - r);
  if (id === 'coupon') s.lineTo(-w, 0.12), s.absarc(-w, 0, 0.12, Math.PI / 2, -Math.PI / 2, true);
  s.lineTo(-w, -h + r);
  s.quadraticCurveTo(-w, -h, -w + r, -h);
  return s;
}

// Maps a canvas onto a flat shape w wide and h tall, centred on zero.
function printed(c, w, h) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.repeat.set(1 / w, 1 / h);
  t.offset.set(0.5, 0.5);
  return t;
}

function art(id, name, amount) {
  const c = canvas(1020, 645), x = c.getContext('2d');
  const fill = (k) => { x.fillStyle = k; x.fillRect(0, 0, 680, 430); };
  const chip = (k) => { x.fillStyle = k; x.beginPath(); x.roundRect(62, 150, 104, 80, 16); x.fill(); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 4; x.strokeRect(96, 150, 36, 80); };
  const paint = () => {
  if (id === 'icici') {
    fill('#8f1f12');
    for (let i = 0; i < 9; i++) { x.strokeStyle = `rgba(255,170,90,${0.12 + i * 0.07})`; x.lineWidth = 12; x.beginPath(); x.arc(700, 470, 90 + i * 46, 0, 7); x.stroke(); }
    chip('#f2c98a');
  } else if (id === 'sbi') {
    fill('#23262d');
    for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(160,185,225,${0.04 + i * 0.018})`; x.beginPath(); x.moveTo(230 + i * 36, 0); x.lineTo(248 + i * 36, 0); x.lineTo(60 + i * 36, 430); x.lineTo(42 + i * 36, 430); x.fill(); }
    chip('#c9ccd4');
  } else if (id === 'gift') {
    fill('#0a1fd0');
    x.fillStyle = '#ffc9a6'; x.fillRect(430, 120, 56, 310); x.fillRect(0, 230, 680, 50);
    x.strokeStyle = '#ffc9a6'; x.lineWidth = 26;
    for (const d of [-1, 1]) { x.beginPath(); x.ellipse(458 + d * 62, 200, 62, 34, d * 0.5, 0, 7); x.stroke(); }
  } else {
    fill('#f7f0e2');
    x.fillStyle = '#e6651a'; x.font = '700 250px "League Spartan"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('%', 420, 280);
    x.setLineDash([14, 14]); x.strokeStyle = '#e6651a'; x.lineWidth = 6; x.beginPath(); x.moveTo(200, 130); x.lineTo(200, 406); x.stroke();
  }
  };
  const t = printed(c, W, H);
  t.userData.draw = (on) => {
    x.setTransform(1.5, 0, 0, 1.5, 0, 0);
    paint();
    const g = x.createLinearGradient(0, 90, 0, 150), base = { icici: '143,31,18', sbi: '35,38,45' }[id];
    if (base) { g.addColorStop(0, `rgba(${base},1)`); g.addColorStop(1, `rgba(${base},0)`); x.fillStyle = g; x.fillRect(0, 0, 680, 150); }
    // Name, discount and a tick on the strip that shows above the wallet.
    x.setLineDash([]);
    x.fillStyle = x.strokeStyle = id === 'coupon' ? '#2a1a10' : '#fff6e8';
    x.textBaseline = 'middle';
    x.font = '700 50px "League Spartan"';
    x.textAlign = 'left';
    x.fillText(name, 36, 66);
    const w = x.measureText(name).width;
    x.textAlign = 'right';
    x.fillText(amount, 646, 66);
    if (on) { x.lineWidth = 8; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(w + 54, 60); x.lineTo(w + 66, 73); x.lineTo(w + 88, 44); x.stroke(); }
    t.needsUpdate = true;
  };
  t.userData.draw(false);
  return t;
}

export function makeToken(id, name, amount) {
  const g = new THREE.ExtrudeGeometry(shape(id), { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 20 });
  g.translate(0, 0, -0.018);
  const face = new THREE.MeshPhysicalMaterial({ map: art(id, name, amount), metalness: 0, roughness: 0.6, clearcoat: 0.3, clearcoatRoughness: 0.2, envMapIntensity: 0.38 });
  const side = new THREE.MeshPhysicalMaterial({ color: { icici: 0xc4512c, sbi: 0x8d93a0, gift: 0x3142e6, coupon: 0xe6651a }[id], metalness: 0.7, roughness: 0.25 });
  const m = new THREE.Mesh(g, [face, side]);
  m.userData.draw = face.map.userData.draw;
  return m;
}

/* The wallet: a back, a front pocket that opens, and the money printed on it */
const PW = 3.3, PH = 1.85;
function leather(h, dip) {
  const s = new THREE.Shape(), w = PW / 2, t = h / 2, r = 0.2;
  s.moveTo(-w + r, -t);
  s.lineTo(w - r, -t);
  s.quadraticCurveTo(w, -t, w, -t + r);
  s.lineTo(w, t - 0.06);
  s.quadraticCurveTo(w, t, w - 0.06, t);
  s.quadraticCurveTo(0, t - dip * 2, -w + 0.06, t);
  s.quadraticCurveTo(-w, t, -w, t - 0.06);
  s.lineTo(-w, -t + r);
  s.quadraticCurveTo(-w, -t, -w + r, -t);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 4, curveSegments: 24 });
  return g;
}
export function makeWallet() {
  const c = canvas(1320, 740), x = c.getContext('2d'), map = printed(c, PW, PH);
  const g = canvas(512, 288), gx = g.getContext('2d');
  gx.fillStyle = '#888';
  gx.fillRect(0, 0, 512, 288);
  for (let i = 0; i < 9000; i++) { gx.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},.16)`; gx.beginPath(); gx.arc(Math.random() * 512, Math.random() * 288, 0.6 + Math.random() * 1.6, 0, 7); gx.fill(); }
  const bump = printed(g, PW, PH);
  bump.colorSpace = THREE.NoColorSpace;
  const skin = { metalness: 0, roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.5, envMapIntensity: 0.5 };
  const edge = new THREE.MeshPhysicalMaterial({ ...skin, color: 0x4a2413 });
  const face = new THREE.MeshPhysicalMaterial({ ...skin, map, bumpMap: bump, bumpScale: 1.6 });
  const group = new THREE.Group(), front = new THREE.Group();
  const pocket = new THREE.Mesh(leather(PH, 0.07), [face, edge]);
  pocket.position.y = PH / 2;
  front.position.set(0, -1.35 - PH, 0.14);
  front.add(pocket);
  const back = new THREE.Mesh(leather(PH + 0.3, 0), [new THREE.MeshPhysicalMaterial({ ...skin, color: 0x3a1b0e }), edge]);
  back.position.set(0, -1.35 - PH / 2 + 0.15, -0.42);
  group.add(back, front);
  let key;
  const set = (big, small, faint) => {
    if (key === (key = big + small + faint)) return;
    x.setTransform(2, 0, 0, 2, 0, 0);
    x.fillStyle = '#6a3519';
    x.fillRect(0, 0, 660, 370);
    x.strokeStyle = '#d99a63';
    x.lineWidth = 3;
    x.setLineDash([11, 8]);
    x.beginPath();
    x.moveTo(18, 36); x.lineTo(18, 318); x.quadraticCurveTo(18, 352, 52, 352); x.lineTo(608, 352); x.quadraticCurveTo(642, 352, 642, 318); x.lineTo(642, 36);
    x.stroke();
    const text = (t, size, y, color) => {
      x.font = `700 ${size}px "League Spartan"`;
      const w = x.measureText(t).width;
      if (w > 560) x.font = `700 ${size * 560 / w}px "League Spartan"`;
      x.fillStyle = color;
      x.fillText(t, 50, y);
    };
    x.textBaseline = 'middle';
    text(big, 124, 156, '#ffe6c4');
    text(small, 50, 274, faint ? 'rgba(255,230,196,.72)' : '#ffe6c4');
    map.needsUpdate = true;
  };
  return { group, front, set };
}

// A discount breaks off the big coin as one of these and drops into the wallet.
export function makeChip(text) {
  const c = canvas(256, 256), x = c.getContext('2d');
  x.fillStyle = '#ee8a4e';
  x.fillRect(0, 0, 256, 256);
  x.strokeStyle = '#a24a1e';
  x.lineWidth = 7;
  x.beginPath(); x.arc(128, 128, 110, 0, 7); x.stroke();
  x.fillStyle = '#2a140a';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '700 64px "League Spartan"';
  x.fillText(text, 128, 136);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const cap = new THREE.MeshPhysicalMaterial({ map, metalness: 0.55, roughness: 0.35, envMapIntensity: 0.9 });
  const side = new THREE.MeshPhysicalMaterial({ color: 0xf47a3c, metalness: 1, roughness: 0.25 });
  const g = new THREE.CylinderGeometry(0.46, 0.46, 0.09, 64);
  g.rotateY(Math.PI / 2);
  g.rotateX(Math.PI / 2);
  return new THREE.Mesh(g, [side, cap, cap]);
}

// Invented notes, not real currency.
export function makeNotes(n) {
  const c = canvas(512, 240), x = c.getContext('2d');
  x.fillStyle = '#a5d2a0';
  x.fillRect(0, 0, 512, 240);
  x.strokeStyle = '#1c7a4c';
  x.lineWidth = 8;
  x.strokeRect(16, 16, 480, 208);
  x.lineWidth = 2;
  for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(256, 120, 50 + i * 8, 0, 7); x.stroke(); }
  x.fillStyle = '#a5d2a0';
  x.beginPath(); x.arc(256, 120, 50, 0, 7); x.fill();
  x.fillStyle = '#0f5c38';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '700 84px "League Spartan"';
  x.fillText('₹', 256, 128);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.PlaneGeometry(1.5, 0.7, 14, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.6) * 0.07);
  g.computeVertexNormals();
  const m = new THREE.MeshPhysicalMaterial({ map, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 0.6 });
  return Array.from({ length: n }, () => Object.assign(new THREE.Mesh(g, m), { visible: false }));
}
