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

const W = 1.36, H = 0.86;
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

function art(id) {
  const c = canvas(680, 430), x = c.getContext('2d');
  const fill = (k) => { x.fillStyle = k; x.fillRect(0, 0, 680, 430); };
  const chip = (k) => { x.fillStyle = k; x.beginPath(); x.roundRect(62, 150, 104, 80, 16); x.fill(); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 4; x.strokeRect(96, 150, 36, 80); };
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
    x.fillStyle = '#ffc9a6'; x.fillRect(430, 0, 56, 430); x.fillRect(0, 190, 680, 50);
    x.strokeStyle = '#ffc9a6'; x.lineWidth = 26;
    for (const d of [-1, 1]) { x.beginPath(); x.ellipse(458 + d * 62, 160, 62, 34, d * 0.5, 0, 7); x.stroke(); }
  } else {
    fill('#f7f0e2');
    x.fillStyle = '#e6651a'; x.font = '700 250px "League Spartan"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('%', 420, 235);
    x.setLineDash([14, 14]); x.strokeStyle = '#e6651a'; x.lineWidth = 6; x.beginPath(); x.moveTo(200, 24); x.lineTo(200, 406); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.repeat.set(1 / W, 1 / H);
  t.offset.set(0.5, 0.5);
  return t;
}

export function makeToken(id) {
  const g = new THREE.ExtrudeGeometry(shape(id), { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 20 });
  g.translate(0, 0, -0.018);
  const face = new THREE.MeshPhysicalMaterial({ map: art(id), metalness: 0, roughness: 0.6, clearcoat: 0.3, clearcoatRoughness: 0.2, envMapIntensity: 0.38 });
  const side = new THREE.MeshPhysicalMaterial({ color: { icici: 0xc4512c, sbi: 0x8d93a0, gift: 0x3142e6, coupon: 0xe6651a }[id], metalness: 0.7, roughness: 0.25 });
  const m = new THREE.Mesh(g, [face, side]);
  m.userData.id = id;
  return m;
}
