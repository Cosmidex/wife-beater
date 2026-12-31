import * as THREE from 'three';
import type { Box } from '../physics/Collision';
import { WALL_H, type Room } from './layout';

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
};
const tex = (c: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};

export interface Skin { map: THREE.Texture; normalMap: THREE.Texture }
/** Turns the brightness of a painted texture into relief: dark grout and gaps sink, light tiles stand proud. */
function relief(c: HTMLCanvasElement, strength: number): THREE.Texture {
  const w = Math.max(2, c.width >> 1), h = Math.max(2, c.height >> 1), [o, g] = canvas(w, h); g.drawImage(c, 0, 0, w, h);
  const im = g.getImageData(0, 0, w, h), d = im.data, L = new Float32Array(w * h); for (let i = 0; i < L.length; i++) L[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.6 + d[i * 4 + 2] * 0.1) / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, r = y * w + ((x + 1) % w), u = ((y + 1) % h) * w + x, dx = (L[i] - L[r]) * strength, dy = (L[u] - L[i]) * strength, k = 127.5 / Math.hypot(dx, dy, 1);
    d[i * 4] = 127.5 + dx * k; d[i * 4 + 1] = 127.5 + dy * k; d[i * 4 + 2] = 127.5 + k; d[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(o); t.anisotropy = 8; return t;
}

/** Floor covering for a whole room, with grime and contact shadows under the furniture painted in. */
export function floorTexture(room: Room, solids: Box[]): Skin {
  const s = 110, W = Math.round((room.x1 - room.x0) * s), H = Math.round((room.z1 - room.z0) * s);
  const [c, g] = canvas(W, H);
  const [a, b] = room.floorColors;
  g.fillStyle = a; g.fillRect(0, 0, W, H);
  if (room.floor === 'checker' || room.floor === 'tile' || room.floor === 'slate') {
    const n = (room.floor === 'tile' ? 0.33 : room.floor === 'slate' ? 0.8 : 0.5) * s;
    for (let j = 0; j * n < H; j++) for (let i = 0; i * n < W; i++) {
      g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * n, j * n, n, n);
      g.fillStyle = `rgba(0,0,0,${rnd() * 0.1})`; g.fillRect(i * n, j * n, n, n);
      g.strokeStyle = 'rgba(30,25,20,.35)'; g.lineWidth = 2; g.strokeRect(i * n, j * n, n, n);
    }
  } else if (room.floor === 'carpet') {
    for (let i = 0; i < 14000; i++) { g.fillStyle = rnd() > 0.5 ? b : 'rgba(255,220,180,.05)'; g.fillRect(rnd() * W, rnd() * H, 2, 5); }
    g.strokeStyle = 'rgba(214,170,90,.35)'; g.lineWidth = 6; g.strokeRect(60, 60, W - 120, H - 120);
  } else {
    const pw = 0.17 * s;
    for (let j = 0; j * pw < H; j++) for (let x = -rnd() * 150; x < W;) {
      const len = 130 + rnd() * 150;
      g.fillStyle = rnd() > 0.5 && room.floor === 'wood' ? b : a; g.fillRect(x, j * pw, len, pw);
      g.fillStyle = `rgba(20,8,0,${rnd() * 0.2})`; g.fillRect(x, j * pw, len, pw);
      g.strokeStyle = 'rgba(25,10,5,.5)'; g.lineWidth = 1.5; g.strokeRect(x, j * pw, len, pw);
      g.strokeStyle = 'rgba(30,12,5,.13)';
      for (let k = 0; k < 3; k++) { const y = j * pw + rnd() * pw; g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + rnd() * 3); g.stroke(); }
      x += len;
    }
    const rug = (x: number, z: number, w: number, d: number, col: string, trim: string) => {
      const px = (x - room.x0) * s, pz = (z - room.z0) * s;
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(px - 4, pz - 4, w * s + 8, d * s + 8);
      g.fillStyle = trim; g.fillRect(px, pz, w * s, d * s);
      g.fillStyle = col; g.fillRect(px + 12, pz + 12, w * s - 24, d * s - 24);
      g.strokeStyle = trim; g.lineWidth = 4; g.strokeRect(px + 24, pz + 24, w * s - 48, d * s - 48);
      g.fillStyle = trim;
      for (let u = 60; u < w * s - 40; u += 62) for (let v = 50; v < d * s - 36; v += 56) { g.beginPath(); g.moveTo(px + u, pz + v - 9); g.lineTo(px + u + 9, pz + v); g.lineTo(px + u, pz + v + 9); g.lineTo(px + u - 9, pz + v); g.fill(); }
    };
    if (room.id === 'hall') rug(1.2, 7.05, 17.4, 0.9, '#7f2b34', '#d1a35a');
    if (room.id === 'living') rug(1, 10.7, 3.6, 2.6, '#2f6764', '#e0b766');
    if (room.id === 'bedroom') rug(14.6, 1.2, 3.8, 2.4, '#d9b48b', '#7d3f52');
  }
  for (let i = 0; i < 22; i++) {
    const x = rnd() * W, y = rnd() * H, r = 20 + rnd() * 110, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(25,14,8,.12)'); gr.addColorStop(1, 'rgba(25,14,8,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Years of wear: trodden-in dirt and rings nobody ever got out.
  for (let i = 0; i < 9; i++) { const x = rnd() * W, y = rnd() * H, r = 60 + rnd() * 170, gr = g.createRadialGradient(x, y, r * 0.2, x, y, r); gr.addColorStop(0, 'rgba(14,10,8,.34)'); gr.addColorStop(0.7, 'rgba(14,10,8,.16)'); gr.addColorStop(1, 'rgba(14,10,8,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.strokeStyle = 'rgba(20,12,8,.28)'; for (let i = 0; i < 7; i++) { g.lineWidth = 2 + rnd() * 3; g.beginPath(); g.arc(rnd() * W, rnd() * H, 5 + rnd() * 9, rnd() * 6, rnd() * 6 + 4); g.stroke(); }
  const normalMap = relief(c, room.floor === 'carpet' ? 3 : room.floor === 'checker' || room.floor === 'tile' || room.floor === 'slate' ? 1.1 : 1.8);
  // Contact shadows: draw off-canvas and keep only the blurred shadow.
  g.save();
  g.shadowColor = 'rgba(8,3,10,.55)'; g.shadowBlur = 30; g.shadowOffsetX = 10000;
  for (const o of solids) {
    if (o.y0 > 0.5 || o.door) continue;
    g.fillRect((o.x0 - room.x0) * s - 10000, (o.z0 - room.z0) * s, (o.x1 - o.x0) * s, (o.z1 - o.z0) * s);
  }
  g.restore();
  return { map: tex(c), normalMap };
}

/** Damp, soot and cracks. Tiles sideways, so anything near an edge is drawn twice. */
function damage(g: CanvasRenderingContext2D, M: number) {
  const wrap = (x: number, r: number, f: (x: number) => void) => { f(x); if (x < r) f(x + M); if (x > M - r) f(x - M); };
  for (let i = 0; i < 5; i++) { // damp patches with a brown tide line
    const x = rnd() * M, y = rnd() * M * 0.5, r = 26 + rnd() * 62, ph = rnd() * 9, shape = (cx: number, k: number) => { g.beginPath(); for (let j = 0; j <= 36; j++) { const t = (j / 36) * Math.PI * 2, q = r * k * (0.8 + 0.13 * Math.sin(t * 3 + ph) + 0.08 * Math.sin(t * 7 + ph * 2)); g.lineTo(cx + Math.cos(t) * q, y + Math.sin(t) * q * 0.8); } };
    wrap(x, r, (cx) => { g.fillStyle = 'rgba(48,40,22,.13)'; for (const k of [1, 0.86, 0.68]) { shape(cx, k); g.fill(); } shape(cx, 1); g.strokeStyle = 'rgba(52,36,16,.26)'; g.lineWidth = 1.6; g.stroke(); });
  }
  for (let i = 0; i < 16; i++) { const x = rnd() * M, w = 2 + rnd() * 9, h = 60 + rnd() * 270, gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(24,20,14,.26)'); gr.addColorStop(1, 'rgba(24,20,14,0)'); g.fillStyle = gr; wrap(x, w, (cx) => g.fillRect(cx, 0, w, h)); } // runs
  for (let i = 0; i < 3; i++) { let x = 60 + rnd() * (M - 120), y = rnd() < 0.6 ? 0 : 120 + rnd() * 120; g.strokeStyle = 'rgba(12,8,6,.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 11; k++) { x += rnd() * 22 - 11; y += 7 + rnd() * 15; g.lineTo(x, y); if (k % 4 === 2) { g.lineTo(x + rnd() * 26 - 13, y + rnd() * 16); g.moveTo(x, y); } } g.stroke(); } // cracks
}

/** One 2.8 m square of wall: paper, wainscot, skirting and baked corner shading. */
export function wallTexture(room: Room): Skin {
  const N = 1024, [c, g] = canvas(N, N);
  const [a, b, trim] = room.wallColors, M = 512, y = (m: number) => M - (m / WALL_H) * M;
  g.scale(2, 2);
  g.fillStyle = a; g.fillRect(0, 0, M, M);
  g.fillStyle = b;
  if (room.wall === 'stripes') for (let i = 0; i < 8; i++) { g.fillRect(i * 64, 0, 30, M); g.fillRect(i * 64 + 40, 0, 3, M); }
  if (room.wall === 'dots') for (let j = 0; j < 12; j++) for (let i = 0; i < 8; i++) {
    const px = i * 64 + (j % 2) * 32 + 16, py = j * 44 + 18;
    for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(px + Math.cos(k * 1.257) * 7, py + Math.sin(k * 1.257) * 7, 5, 0, 7); g.fill(); }
    g.fillStyle = trim; g.beginPath(); g.arc(px, py, 3, 0, 7); g.fill(); g.fillStyle = b;
  }
  if (room.wall === 'diamonds') for (let j = -1; j < 9; j++) for (let i = 0; i < 8; i++) {
    const px = i * 64 + (j % 2) * 32, py = j * 64; g.beginPath(); g.moveTo(px, py); g.lineTo(px + 24, py + 32); g.lineTo(px, py + 64); g.lineTo(px - 24, py + 32); g.fill();
  }
  if (room.wall === 'tiles') {
    g.fillStyle = trim; g.fillRect(0, y(1.45), M, M);
    g.strokeStyle = 'rgba(40,40,30,.28)'; g.lineWidth = 2;
    for (let j = 0; y(j * 0.175) > y(1.45); j++) for (let i = -1; i < 9; i++) g.strokeRect(i * 64 + (j % 2) * 32, y(j * 0.175), 64, 32);
    g.fillStyle = b; g.fillRect(0, y(1.48), M, 10);
  }
  if (room.wall === 'panel' || room.wall === 'stripes' || room.wall === 'diamonds') {
    g.fillStyle = trim; g.fillRect(0, y(0.95), M, M);
    for (let i = 0; i < 4; i++) {
      g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 4; g.strokeRect(i * 128 + 16, y(0.8), 96, 92);
      g.strokeStyle = 'rgba(255,240,210,.13)'; g.lineWidth = 2; g.strokeRect(i * 128 + 20, y(0.8) + 4, 96, 92);
    }
    g.fillStyle = 'rgba(255,235,200,.18)'; g.fillRect(0, y(0.99), M, 7);
  }
  g.fillStyle = 'rgba(25,14,10,.6)'; g.fillRect(0, y(0.12), M, M);
  for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(40,20,10,${rnd() * 0.03})`; g.fillRect(rnd() * M, rnd() * 160, 5 + rnd() * 22, 90 + rnd() * 220); }
  damage(g, M);
  const normalMap = relief(c, room.wall === 'dots' || room.wall === 'stripes' ? 1.2 : 2); normalMap.wrapS = THREE.RepeatWrapping;
  const sh = g.createLinearGradient(0, 0, 0, M);
  sh.addColorStop(0, 'rgba(6,6,9,.72)'); sh.addColorStop(0.28, 'rgba(6,6,9,.2)'); sh.addColorStop(0.75, 'rgba(6,6,9,.1)'); sh.addColorStop(1, 'rgba(6,6,9,.55)');
  g.fillStyle = sh; g.fillRect(0, 0, M, M);
  const map = tex(c); map.wrapS = THREE.RepeatWrapping;
  return { map, normalMap };
}

export function blobTexture(kind: 'dirt' | 'spill' | 'puddle' | 'grime' | 'squeak'): THREE.Texture {
  const N = 256, [c, g] = canvas(N, N);
  const blob = (x: number, y: number, r: number, col: string) => {
    g.fillStyle = col; g.beginPath();
    const ph = rnd() * 9;
    for (let i = 0; i <= 40; i++) { const t = (i / 40) * Math.PI * 2, rr = r * (0.82 + 0.12 * Math.sin(t * 3 + ph) + 0.07 * Math.sin(t * 7 + ph * 2)); g.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr); }
    g.fill();
  };
  if (kind === 'dirt') {
    for (let i = 0; i < 12; i++) blob(50 + rnd() * 156, 50 + rnd() * 156, 14 + rnd() * 30, 'rgba(50,30,18,.35)');
    for (let i = 0; i < 260; i++) { const a = rnd() * 6.3, r = Math.sqrt(rnd()) * 118; g.fillStyle = ['#3b2415', '#6b4a2c', '#a98a5a', '#2a1a12'][i % 4]; g.fillRect(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 2 + rnd() * 5, 2 + rnd() * 4); }
  } else if (kind === 'spill') {
    blob(128, 128, 98, '#a83a1c'); blob(110, 118, 60, '#c9532a'); blob(215, 60, 18, '#a83a1c'); blob(48, 210, 14, '#a83a1c');
    for (let i = 0; i < 26; i++) { g.fillStyle = i % 3 ? '#7fa045' : '#e8a040'; g.beginPath(); g.arc(70 + rnd() * 116, 70 + rnd() * 116, 4 + rnd() * 5, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,230,200,.35)'; g.beginPath(); g.ellipse(100, 90, 26, 9, -0.5, 0, 7); g.fill();
  } else if (kind === 'puddle') {
    blob(128, 128, 112, 'rgba(74,66,44,.62)'); blob(120, 120, 82, 'rgba(98,88,56,.55)');
    for (let i = 0; i < 12; i++) { g.save(); g.translate(50 + rnd() * 156, 50 + rnd() * 156); g.rotate(rnd() * 6); g.fillStyle = 'rgba(30,22,12,.6)'; g.beginPath(); g.ellipse(0, 0, 7, 15, 0, 0, 7); g.fill(); g.restore(); }
  } else if (kind === 'grime') {
    for (let i = 0; i < 16; i++) blob(rnd() * N, rnd() * N, 18 + rnd() * 42, 'rgba(88,82,52,.42)');
    g.strokeStyle = 'rgba(60,55,35,.55)'; g.lineWidth = 6; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(rnd() * N, 0); g.lineTo(rnd() * N, N); g.stroke(); }
  } else {
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#4a2a17' : '#5d371f'; g.fillRect(28, 40 + i * 46, 200, 42); }
    g.strokeStyle = '#1b0c06'; g.lineWidth = 5;
    for (let i = 0; i < 4; i++) { g.beginPath(); let x = 40 + rnd() * 30, y = 50 + i * 46; g.moveTo(x, y); while (x < 215) { x += 16 + rnd() * 18; y += rnd() * 22 - 11; g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = '#c9b48a'; for (let i = 0; i < 4; i++) for (const x of [38, 216]) { g.beginPath(); g.arc(x, 61 + i * 46, 4, 0, 7); g.fill(); }
  }
  return tex(c);
}

export function decal(kind: Parameters<typeof blobTexture>[0], size: number): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ roughness: kind === 'puddle' || kind === 'spill' ? 0.12 : 0.9, map: blobTexture(kind), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.receiveShadow = true;
  return m;
}
