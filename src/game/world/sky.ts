import * as THREE from 'three';

/** Direction towards the moon: north-west and low, so it reaches deep into the kitchen, bathroom and bedroom. */
export const SUN = new THREE.Vector3(-0.42, 0.36, -0.83).normalize();
const D = 0.36 / Math.hypot(0.42, 0.36, 0.83), W = 2048, H = 1024;

/** Painted neighbourhood at night, seen through the windows. */
export function skyTexture(storm: boolean): THREE.Texture {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), hy = H / 2;
  const sky = g.createLinearGradient(0, 0, 0, hy);
  (storm ? [[0, '#0b0e1c'], [0.6, '#1b2138'], [0.9, '#333a55'], [1, '#474c62']] : [[0, '#05070d'], [0.45, '#0b111c'], [0.75, '#162130'], [0.92, '#243242'], [1, '#2f3d49']]).forEach(([k, v]) => sky.addColorStop(k as number, v as string));
  g.fillStyle = sky; g.fillRect(0, 0, W, hy);
  const sx = (Math.atan2(SUN.z, SUN.x) / (2 * Math.PI) + 0.5) * W, sy = hy - (Math.asin(D) / Math.PI) * H;
  if (!storm) { const r = g.createRadialGradient(sx, sy, 4, sx, sy, 330); r.addColorStop(0, 'rgba(205,222,240,.5)'); r.addColorStop(0.12, 'rgba(150,178,205,.28)'); r.addColorStop(1, 'rgba(90,120,150,0)'); g.fillStyle = r; g.fillRect(sx - 340, sy - 340, 680, 680); g.fillStyle = '#dfe8ee'; g.beginPath(); g.arc(sx, sy, 24, 0, 7); g.fill(); g.fillStyle = 'rgba(120,140,160,.35)'; for (const [x, y, q] of [[-8, -5, 7], [7, 6, 5], [3, -11, 4]]) { g.beginPath(); g.arc(sx + x, sy + y, q, 0, 7); g.fill(); } }
  for (let i = 0; i < 46; i++) { const x = rnd() * W, y = hy * (0.25 + rnd() * 0.62), w = 60 + rnd() * 220; for (let k = 0; k < 7; k++) { g.fillStyle = storm ? `rgba(20,24,44,${0.1 + rnd() * 0.12})` : `rgba(${20 + rnd() * 30},${30 + rnd() * 30},${44 + rnd() * 30},${0.08 + rnd() * 0.12})`; g.beginPath(); g.ellipse(x + (rnd() - 0.5) * w, y + (rnd() - 0.5) * 16, w * (0.2 + rnd() * 0.35), 4 + rnd() * 12, 0, 0, 7); g.fill(); } }
  const layer = (col: string, lit: string, step: number, size: number, base: number) => {
    for (let x = -40; x < W + 40; x += step * (0.7 + rnd() * 0.7)) {
      const w = size * (0.8 + rnd() * 0.6), h = size * (0.42 + rnd() * 0.25), y = hy + base; g.fillStyle = col;
      if (rnd() > 0.36) {
        g.fillRect(x, y - h, w, h + 20); g.beginPath(); g.moveTo(x - 7, y - h); g.lineTo(x + w * 0.5, y - h - size * (0.3 + rnd() * 0.2)); g.lineTo(x + w + 7, y - h); g.fill(); g.fillRect(x + w * 0.7, y - h - size * 0.38, size * 0.1, size * 0.32);
        g.fillStyle = lit; for (let k = 0; k < 3; k++) if (rnd() > 0.45) g.fillRect(x + w * (0.14 + k * 0.28), y - h * 0.7, w * 0.13, h * 0.3);
      } else for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(x + w * (0.2 + rnd() * 0.6), y - h * (0.5 + rnd() * 1.1), size * (0.16 + rnd() * 0.12), 0, 7); g.fill(); }
    }
  };
  g.fillStyle = storm ? '#10131d' : '#0a0e14'; g.fillRect(0, hy, W, H - hy);
  layer(storm ? '#262b3f' : '#1a2530', storm ? '#ffd48a' : '#2a3038', 90, 40, 3); layer(storm ? '#171a29' : '#0f161e', '#a8823f', 150, 74, 12);
  g.fillStyle = storm ? '#0d1016' : '#080c11'; for (let x = 0; x < W; x += 9) g.fillRect(x, hy + 8, 6, 26); g.fillRect(0, hy + 14, W, 4);
  g.strokeStyle = storm ? '#0d1016' : '#080c11'; g.lineWidth = 3; for (let x = 60; x < W; x += 330) { g.fillRect(x, hy - 105, 5, 120); g.fillRect(x - 18, hy - 95, 41, 4); g.beginPath(); g.moveTo(x, hy - 93); g.quadraticCurveTo(x + 165, hy - 62, x + 330, hy - 93); g.lineWidth = 1.2; g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; return t;
}

/** Pictures for the walls. Harold chose most of them. */
export function painting(kind: number, w: number, h: number): THREE.Texture {
  const c = document.createElement('canvas'), S = 420; c.width = Math.round(w * S); c.height = Math.round(h * S); const g = c.getContext('2d')!, W = c.width, H = c.height;
  const fill = (col: string, f: () => void) => { g.fillStyle = col; g.beginPath(); f(); g.fill(); }, oval = (x: number, y: number, rx: number, ry: number, col: string, r = 0) => fill(col, () => g.ellipse(x * W, y * H, rx * H, ry * H, r, 0, 7));
  const bg = g.createLinearGradient(0, 0, 0, H), tones = [['#6b5236', '#2f2217'], ['#e9b27a', '#c96f56'], ['#56705c', '#26352b'], ['#8fb0b8', '#cfd6bd'], ['#7a3a46', '#3a1b24']][kind % 5]; bg.addColorStop(0, tones[0]); bg.addColorStop(1, tones[1]); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const k = kind % 5;
  if (k === 0 || k === 4) { // portraits: himself, and Mother (same moustache)
    oval(0.5, 1.08, 0.44, 0.36, k ? '#2a1a2a' : '#26303c'); oval(0.5, 0.78, 0.1, 0.14, '#d29a76'); oval(0.5, 0.5, 0.2, 0.25, '#e2ab86'); if (k) { oval(0.5, 0.3, 0.23, 0.15, '#9c9a9c'); oval(0.5, 0.14, 0.11, 0.09, '#8a888c'); }
    for (const s of [-1, 1]) { oval(0.5 + s * 0.07 * H / W, 0.46, 0.03, 0.035, '#fbf3e2'); oval(0.5 + s * 0.07 * H / W, 0.465, 0.013, 0.016, '#1b1210'); oval(0.5 + s * 0.08 * H / W, 0.4, 0.05, 0.013, k ? '#77757a' : '#2a1c17', s * 0.3); oval(0.5 + s * 0.07 * H / W, 0.6, 0.09, 0.03, k ? '#77757a' : '#2a1c17', s * -0.3); } oval(0.5, 0.54, 0.04, 0.045, '#cf7f62');
  } else if (k === 1) { fill('#ffe2a0', () => g.arc(W * 0.68, H * 0.46, H * 0.12, 0, 7)); g.fillStyle = '#3d6a72'; g.fillRect(0, H * 0.58, W, H); for (let i = 0; i < 24; i++) { g.fillStyle = 'rgba(255,215,150,.35)'; g.fillRect(W * (0.5 + 0.3 * Math.sin(i * 7)), H * (0.6 + i * 0.016), W * 0.12, 2); } fill('#4a2b1b', () => { g.moveTo(W * 0.2, H * 0.62); g.lineTo(W * 0.52, H * 0.62); g.lineTo(W * 0.47, H * 0.73); g.lineTo(W * 0.25, H * 0.73); }); fill('#f3e8cf', () => { g.moveTo(W * 0.36, H * 0.16); g.quadraticCurveTo(W * 0.54, H * 0.4, W * 0.49, H * 0.58); g.lineTo(W * 0.36, H * 0.58); }); fill('#d9705a', () => { g.moveTo(W * 0.34, H * 0.22); g.lineTo(W * 0.34, H * 0.58); g.lineTo(W * 0.23, H * 0.58); }); }
  else if (k === 2) { g.fillStyle = '#5a3422'; g.fillRect(0, H * 0.74, W, H); oval(0.5, 0.74, 0.36, 0.09, '#d8c9a4'); for (const [x, y, r, col] of [[0.38, 0.58, 0.13, '#b8382c'], [0.56, 0.56, 0.14, '#d9922f'], [0.47, 0.44, 0.12, '#8fa04a'], [0.66, 0.64, 0.09, '#6d3a5c']] as const) { oval(x, y, r, r, col); oval(x - 0.03, y - 0.05, r * 0.3, r * 0.2, 'rgba(255,245,220,.5)', -0.5); } }
  else { g.fillStyle = '#5f7a4a'; g.fillRect(0, H * 0.62, W, H); oval(0.2, 0.66, 0.4, 0.13, '#48633a'); oval(0.48, 0.55, 0.2, 0.12, '#f4ead2'); oval(0.66, 0.38, 0.085, 0.08, '#f4ead2'); oval(0.62, 0.46, 0.05, 0.1, '#f4ead2', 0.4); oval(0.75, 0.4, 0.05, 0.02, '#e0902f'); oval(0.68, 0.36, 0.012, 0.012, '#1b1210'); oval(0.45, 0.55, 0.11, 0.07, '#d9cdb0', 0.2); }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${i % 2 ? '255,240,210' : '30,15,5'},.05)`; g.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 16, 1.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
