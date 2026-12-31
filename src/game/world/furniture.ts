import * as THREE from 'three';
import type { CollisionWorld } from '../physics/Collision';
import type { Builder } from './Builder';
import { CupboardDoors } from './Door';

export interface Picture { x: number; y: number; z: number; w: number; h: number; axis: 'x' | 'z' }

/** Static furniture. Every piece adds its collider right next to its geometry so they cannot drift apart. */
export function furnish(b: Builder, g: Builder, w: CollisionWorld) {
  const cupboards: CupboardDoors[] = [], pictures: Picture[] = [];
  const wood = '#6e4326', dark = '#4a2b1b', cream = '#e4d6b0', mint = '#7fb0a0', brass = '#cfa046';
  const legs = (x0: number, z0: number, x1: number, z1: number, h: number, c: string, t = 0.06) => {
    for (const x of [x0 + t, x1 - t]) for (const z of [z0 + t, z1 - t]) b.box(x, 0, z, t, h, t, c);
  };
  const chair = (x: number, z: number, ry: number, c = '#b5533c') => {
    const s = Math.sin(ry), k = Math.cos(ry), at = (lx: number, lz: number): [number, number] => [x + lx * k + lz * s, z - lx * s + lz * k];
    for (const lx of [-0.17, 0.17]) for (const lz of [-0.17, 0.17]) { const [px, pz] = at(lx, lz); b.box(px, 0, pz, 0.04, 0.44, 0.04, brass); }
    b.box(x, 0.44, z, 0.44, 0.08, 0.44, c, { ry, r: 0.03 });
    const [bx, bz] = at(0, -0.2); b.box(bx, 0.56, bz, 0.42, 0.42, 0.06, c, { ry, r: 0.03 });
    w.add(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 0.95);
  };
  const plant = (x: number, z: number, s = 1) => {
    b.cyl(x, 0, z, 0.17 * s, 0.12 * s, 0.3 * s, '#a8573a');
    b.torus(x, 0.29 * s, z, 0.165 * s, 0.018 * s, '#a8573a', { rx: Math.PI / 2 }); b.cyl(x, 0.25 * s, z, 0.155 * s, 0.155 * s, 0.03 * s, '#2a1a12', { m: 'fabric' });
    for (let i = 0; i < 22; i++) { // arching blades, longest in the middle
      const a = i * 2.4, reach = (0.12 + (i % 5) * 0.045) * s, top = (0.95 - (i % 5) * 0.1) * s, n = 7, w0 = 0.036 * s, P: number[] = [], I: number[] = [], sx = -Math.sin(a), sz = Math.cos(a);
      for (let k = 0; k <= n; k++) { const u = k / n, q = 0.03 * s + reach * u * u * 1.5, y = 0.28 * s + (top - 0.28 * s) * (1 - (1 - u) ** 1.7) - 0.16 * s * u ** 4, h = w0 * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.13)); for (const e of [-1, 0, 1]) P.push(Math.cos(a) * q + sx * e * h, y + Math.abs(e) * h * 0.35, Math.sin(a) * q + sz * e * h); }
      for (let k = 0; k < n; k++) for (const e of [0, 1]) { const o = k * 3 + e; I.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o, o + 3, o + 1, o + 1, o + 3, o + 4); }
      b.add(blade(P, I), x, 0, z, i % 3 ? '#4f7445' : '#3c5c38');
    }
    w.add(x - 0.17 * s, z - 0.17 * s, x + 0.17 * s, z + 0.17 * s, 0.9 * s);
  };
  /** Tall cupboard whose front faces `face`. Slatted doors hint that you can peek out. */
  const cupboard = (x0: number, z0: number, x1: number, z1: number, h: number, c: string, c2: string, face: '-x' | '+x' | '-z' | '+z') => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
    b.box(cx, 0, cz, W, h, D, c); b.box(cx, h, cz, W + 0.08, 0.06, D + 0.08, dark); b.box(cx, 0, cz, W + 0.04, 0.08, D + 0.04, dark);
    const doors = new CupboardDoors(cx, cz); cupboards.push(doors);
    const alongX = face.endsWith('z'), n = face[0] === '-' ? -1 : 1, len = alongX ? W : D;
    const f = alongX ? cz + (n * D) / 2 : cx + (n * W) / 2;
    const put = (q: Builder, s: number, y: number, l: number, hh: number, t: number, col: string, m?: 'paint') => alongX ? q.box(cx + s, y, f + n * t / 2, l, hh, t, col, { m }) : q.box(f + n * t / 2, y, cz + s, t, hh, l, col, { m });
    put(b, 0, 0.12, len - 0.08, h - 0.2, 0.004, '#0d0908', 'paint'); // the dark inside, seen when the doors open
    for (let i = 0; i < 6; i++) put(b, (i - 2.5) * (len / 7), h * 0.42, len / 9, h * 0.46, 0.008, ['#3a2a33', '#2c3a3a', '#43342a'][i % 3], 'paint');
    for (const s of [-1, 1]) {
      const hinge = s * (len / 2 - 0.02), dir = alongX ? s * n : -s * n;
      doors.leaf(alongX ? cx + hinge : f, alongX ? f : cz + hinge, dir, (q) => {
        put(q, s * len / 4, 0.1, len / 2 - 0.03, h - 0.16, 0.03, c2);
        for (const e of [-1, 1]) put(q, s * len / 4 + e * (len / 4 - 0.06), 0.14, 0.05, h - 0.24, 0.042, c2);
        for (let i = 0; i < 9; i++) put(q, s * len / 4, h * 0.54 + i * 0.066, len / 2 - 0.2, 0.034, 0.046, dark);
        put(q, s * len / 4, h * 0.12, len / 2 - 0.22, h * 0.32, 0.038, c);
        alongX ? q.sph(cx + s * 0.06, h * 0.48, f + n * 0.065, 0.026, brass) : q.sph(f + n * 0.065, h * 0.48, cz + s * 0.06, 0.026, brass);
      });
    }
    w.add(x0, z0, x1, z1, h);
  };
  const lamp = (x: number, y: number, z: number) => { b.cyl(x, y, z, 0.03, 0.08, 0.26, brass); g.cyl(x, y + 0.24, z, 0.1, 0.17, 0.2, '#ffd08a'); };
  const picture = (x: number, y: number, z: number, pw: number, ph: number, c: string, axis: 'x' | 'z') => {
    axis === 'x' ? b.box(x, y, z, pw, ph, 0.04, brass) : b.box(x, y, z, 0.04, ph, pw, brass);
    axis === 'x' ? b.box(x, y + 0.035, z, pw - 0.07, ph - 0.07, 0.048, c, { m: 'wood' }) : b.box(x, y + 0.035, z, 0.048, ph - 0.07, pw - 0.07, c, { m: 'wood' });
    pictures.push({ x, y: y + ph / 2, z, w: pw - 0.1, h: ph - 0.1, axis });
  };

  // ---------------------------------------------------------------- Kitchen
  b.box(2.65, 0, 0.42, 5.1, 0.86, 0.64, mint); b.box(2.65, 0.86, 0.43, 5.14, 0.06, 0.7, cream);
  for (let i = 0; i < 8; i++) { const x = 0.45 + i * 0.63; if (Math.abs(x - 4.3) < 0.4) continue; b.box(x, 0.14, 0.745, 0.56, 0.62, 0.02, '#91c0af'); b.box(x, 0.66, 0.765, 0.16, 0.025, 0.02, brass); }
  b.box(2.6, 0.9, 0.42, 0.94, 0.035, 0.54, '#b9c0c0'); b.box(2.6, 0.915, 0.42, 0.78, 0.03, 0.4, '#5a6668');
  b.cyl(2.6, 0.92, 0.18, 0.02, 0.025, 0.26, '#c9d0d0'); b.box(2.6, 1.16, 0.27, 0.035, 0.03, 0.2, '#c9d0d0');
  b.box(4.3, 0, 0.45, 0.76, 0.92, 0.72, '#d8d0bd'); b.box(4.3, 0.2, 0.82, 0.58, 0.42, 0.02, '#2c2624'); b.box(4.3, 0.7, 0.84, 0.56, 0.03, 0.03, '#c9d0d0');
  for (const [x, z] of [[4.12, 0.3], [4.48, 0.3], [4.12, 0.6], [4.48, 0.6]]) b.cyl(x, 0.92, z, 0.1, 0.1, 0.015, '#241f1e');
  b.box(4.3, 0.92, 0.14, 0.76, 0.2, 0.05, '#c7bda5');
  b.box(0.9, 1.5, 0.28, 1.5, 0.75, 0.36, mint); b.box(4.6, 1.55, 0.28, 1.3, 0.7, 0.36, mint);
  for (const x of [0.52, 1.28, 4.28, 4.92]) { b.box(x, 1.56, 0.47, 0.6, 0.62, 0.02, '#91c0af'); b.sph(x + 0.2, 1.65, 0.5, 0.02, brass, { seg: 6 }); }
  w.add(0.1, 1.5, 0.1, 0.46, 2.2, 1.5); w.add(0.1, 0.1, 5.2, 0.78, 0.93);
  b.box(5.8, 0, 0.5, 0.82, 1.85, 0.78, '#c4473a', { r: 0.1 }); b.box(5.8, 1.2, 0.895, 0.78, 0.015, 0.02, '#7a251d'); b.box(5.5, 0.7, 0.93, 0.03, 0.36, 0.05, '#d8dcdc'); b.box(5.5, 1.32, 0.93, 0.03, 0.26, 0.05, '#d8dcdc');
  b.box(5.95, 1.35, 0.9, 0.16, 0.2, 0.01, '#f3e7a6'); b.box(5.75, 1.0, 0.9, 0.1, 0.12, 0.01, '#7fc0d8');
  w.add(5.38, 0.1, 6.22, 0.9, 1.85);
  // Crates fill the gap beside the fridge, which only she could squeeze into.
  b.box(6.55, 0, 0.55, 0.62, 0.55, 0.8, '#a5703f'); b.box(6.55, 0, 1.23, 0.62, 0.42, 0.5, '#8a5732'); b.box(6.57, 0.55, 0.5, 0.5, 0.4, 0.55, '#b98a52', { ry: 0.12 });
  w.add(6.2, 0.1, 6.9, 1.5, 0.95);
  cupboard(6.2, 1.5, 6.9, 2.9, 2.1, '#5e8f82', '#76a898', '-x');
  b.box(3.3, 0.72, 3.6, 1.9, 0.06, 1.1, '#d9583f', { r: 0.03 }); b.box(3.3, 0.68, 3.6, 1.86, 0.05, 1.06, '#c9d0d0'); legs(2.45, 3.12, 4.15, 4.08, 0.7, '#c9d0d0');
  w.add(2.4, 3.08, 4.2, 4.12, 0.78);
  chair(1.95, 3.6, Math.PI / 2); chair(4.65, 3.6, -Math.PI / 2); chair(3.3, 4.5, Math.PI);
  b.sph(3.3, 0.86, 3.6, 0.18, '#c9a25a', { sy: 0.5 }); b.sph(3.23, 0.94, 3.6, 0.07, '#c4473a'); b.sph(3.36, 0.94, 3.56, 0.07, '#8fae4b'); b.sph(3.32, 0.95, 3.67, 0.065, '#e0a33a');
  b.cyl(0.42, 0, 5.8, 0.2, 0.16, 0.55, '#8b9396'); b.sph(0.42, 0.55, 5.8, 0.2, '#a5adb0', { sy: 0.4 }); w.add(0.22, 5.6, 0.62, 6, 0.6);
  b.cyl(6.85, 1.95, 4.2, 0.2, 0.2, 0.05, cream, { rz: Math.PI / 2, seg: 20 }); b.box(6.82, 1.97, 4.2, 0.02, 0.14, 0.02, dark); b.box(6.82, 1.97, 4.25, 0.02, 0.02, 0.1, dark);
  b.box(0.5, 0.92, 0.35, 0.34, 0.24, 0.24, '#c9d0d0', { r: 0.06 }); // toaster
  for (let i = 0; i < 3; i++) b.cyl(1.0 + i * 0.2, 0.92, 0.25, 0.075 - i * 0.012, 0.075 - i * 0.012, 0.22 - i * 0.04, ['#d9583f', '#e0b653', '#e4d6b0'][i]);

  // ---------------------------------------------------------------- Bathroom
  b.box(7.55, 0, 1.2, 0.86, 0.58, 1.8, '#e9e4d6', { r: 0.14 }); b.box(7.55, 0.5, 1.2, 0.66, 0.1, 1.56, '#9fc6c6', { r: 0.05 });
  b.cyl(7.55, 0.6, 0.24, 0.02, 0.02, 0.2, '#c9d0d0'); b.cyl(8.02, 2.02, 1.2, 0.015, 0.015, 2.1, '#c9d0d0', { rx: Math.PI / 2 });
  for (let i = 0; i < 30; i++) b.cyl(8.0 + (i % 2) * 0.03, 0.2, 0.29 + i * 0.064, 0.036, 0.044, 1.82, i % 4 < 2 ? '#d9705a' : '#efe3c4', { seg: 10 });
  w.add(7.1, 0.2, 8.06, 2.2, 2);
  b.box(9.4, 0.4, 0.24, 0.42, 0.4, 0.2, '#e9e4d6', { r: 0.05 }); b.cyl(9.4, 0, 0.56, 0.17, 0.13, 0.38, '#e9e4d6'); b.cyl(9.4, 0.38, 0.58, 0.22, 0.2, 0.06, '#d9705a'); w.add(9.15, 0.1, 9.65, 0.82, 0.8);
  cupboard(7.1, 3.4, 7.7, 4.8, 2.05, '#d7ccb0', '#e6dcc2', '+x');
  b.box(11.62, 0, 3.85, 0.56, 0.8, 2.3, '#6f9a92'); b.box(11.6, 0.8, 3.85, 0.62, 0.05, 2.34, cream);
  for (const z of [3.05, 3.65, 4.25, 4.75]) b.box(11.33, 0.12, z, 0.02, 0.58, 0.46, '#84aea6');
  b.cyl(11.58, 0.83, 3.3, 0.23, 0.18, 0.05, '#f2efe4', { seg: 20 }); b.cyl(11.58, 0.86, 3.3, 0.18, 0.18, 0.025, '#a9bcbb', { seg: 20 }); b.cyl(11.82, 0.85, 3.3, 0.02, 0.02, 0.16, '#c9d0d0'); b.box(11.75, 1.0, 3.3, 0.16, 0.025, 0.03, '#c9d0d0');
  b.box(11.87, 1.05, 4.1, 0.05, 1.05, 1.6, brass);
  b.box(11.84, 1.1, 4.1, 0.02, 0.95, 1.5, '#dfe9ea', { m: 'mirror' });
  for (const z of [4.6, 4.72, 4.85]) b.cyl(11.7, 0.85, z, 0.03, 0.035, 0.14, ['#d9705a', '#e0b653', '#7fa9c9'][Math.round((z - 4.6) * 8) % 3], { seg: 8 });
  w.add(11.3, 2.7, 11.9, 5, 0.88);
  plant(11.55, 5.95, 0.9); b.box(10.6, 1.0, 6.36, 0.7, 0.4, 0.05, '#e6dcc2'); b.cyl(10.6, 1.42, 6.34, 0.015, 0.015, 0.8, brass, { rz: Math.PI / 2 });

  // ---------------------------------------------------------------- Bedroom
  b.box(16.2, 0.32, 1.2, 1.94, 0.14, 2.14, dark); legs(15.25, 0.15, 17.15, 2.25, 0.34, dark, 0.09);
  b.box(16.2, 0.2, 0.15, 2.06, 1.15, 0.1, wood, { r: 0.05 }); b.sph(15.2, 1.38, 0.15, 0.07, brass); b.sph(17.2, 1.38, 0.15, 0.07, brass);
  b.box(16.2, 0.2, 2.26, 2.02, 0.5, 0.08, wood, { r: 0.04 }); b.box(16.2, 0.44, 1.2, 1.84, 0.2, 2.0, '#e9dfc8', { r: 0.07 });
  // Raised off the floor so you can really see out from underneath.
  w.add(15.2, 0.1, 17.2, 2.32, 0.7);
  for (const x of [14.75, 17.65]) { b.box(x, 0, 0.36, 0.48, 0.55, 0.46, wood); b.box(x, 0.3, 0.6, 0.4, 0.18, 0.02, '#865634'); b.sph(x, 0.39, 0.62, 0.025, brass); w.add(x - 0.24, 0.12, x + 0.24, 0.6, 0.55); lamp(x, 0.55, 0.36); }
  cupboard(19.2, 2, 19.9, 3.8, 2.2, '#5a3422', '#6d4229', '-x');
  b.box(12.37, 0, 4.4, 0.5, 0.95, 1.6, wood); for (let i = 0; i < 3; i++) for (const z of [4.02, 4.78]) { b.box(12.63, 0.1 + i * 0.28, z, 0.02, 0.24, 0.7, '#865634'); b.sph(12.66, 0.22 + i * 0.28, z, 0.025, brass, { seg: 6 }); }
  w.add(12.1, 3.6, 12.64, 5.2, 0.95); b.box(12.3, 0.95, 4.1, 0.2, 0.16, 0.3, '#a4606a', { r: 0.03 }); picture(12.13, 1.4, 4.4, 0.7, 0.8, '#59708a', 'z');
  b.box(18.3, 0.7, 6.12, 1.5, 0.05, 0.5, wood); legs(17.55, 5.87, 19.05, 6.37, 0.7, wood); b.torus(18.3, 1.25, 6.34, 0.3, 0.03, brass); b.cyl(18.3, 1.23, 6.33, 0.29, 0.29, 0.02, '#dfe9ea', { rx: Math.PI / 2, seg: 40, m: 'mirror' });
  w.add(17.55, 5.85, 19.05, 6.4, 0.75); b.cyl(18.7, 0.75, 6.1, 0.03, 0.05, 0.14, '#d9705a'); b.cyl(17.9, 0.75, 6.1, 0.04, 0.04, 0.1, '#e0b653');
  plant(19.6, 0.5, 1.1);

  // ---------------------------------------------------------------- Hallway
  b.box(10.6, 0.72, 8.24, 1.3, 0.05, 0.3, wood); legs(9.95, 8.1, 11.25, 8.39, 0.72, wood); w.add(9.95, 8.1, 11.25, 8.4, 0.78);
  b.box(10.4, 0.77, 8.25, 0.24, 0.1, 0.18, '#1f1a1d', { r: 0.03 }); b.cyl(10.4, 0.9, 8.25, 0.035, 0.035, 0.3, '#1f1a1d', { rz: Math.PI / 2, seg: 8 }); lamp(11, 0.77, 8.25);
  cupboard(19.2, 6.9, 19.9, 8.1, 2.15, '#4d5a3d', '#5e6d4b', '-x');
  picture(3.4, 1.4, 6.63, 0.5, 0.62, '#7a4a3a', 'x'); picture(7.1, 1.45, 6.63, 0.8, 0.55, '#4f7d76', 'x'); picture(11.4, 1.4, 6.63, 0.5, 0.62, '#59708a', 'x'); picture(6, 1.45, 8.37, 0.7, 0.55, '#a77a2f', 'x'); picture(15.6, 1.45, 8.37, 0.8, 0.6, '#7a3a46', 'x');
  for (let i = 0; i < 4; i++) b.sph(0.18, 1.62, 8.15 - i * 0.001, 0.03, brass, { seg: 6 });
  b.cyl(0.4, 0, 6.85, 0.13, 0.13, 0.5, '#2f6764'); b.cyl(0.38, 0.1, 6.86, 0.015, 0.015, 0.85, '#8c2f39', { rz: 0.15, seg: 6 }); w.add(0.27, 6.7, 0.53, 6.98, 0.55);

  // ---------------------------------------------------------------- Living room
  b.box(0.36, 0, 12, 0.46, 0.5, 2, wood); b.box(0.4, 0.5, 12, 0.42, 0.72, 0.95, dark, { r: 0.05 }); g.box(0.615, 0.62, 11.93, 0.02, 0.48, 0.66, '#5f8fb0'); b.box(0.62, 0.62, 12.38, 0.03, 0.48, 0.12, '#8b7347');
  b.cyl(0.4, 1.2, 11.9, 0.008, 0.008, 0.5, '#c9d0d0', { rz: 0.5, seg: 5 }); b.cyl(0.4, 1.2, 12.1, 0.008, 0.008, 0.5, '#c9d0d0', { rz: -0.5, seg: 5 }); w.add(0.1, 11, 0.62, 13, 1.2);
  const sofa = '#2f6764', sofa2 = '#3d7f7a';
  b.box(3.9, 0.12, 12, 0.95, 0.34, 2.4, sofa, { r: 0.08 }); b.box(4.24, 0.3, 12, 0.3, 0.66, 2.4, sofa, { r: 0.12 }); for (const z of [10.88, 13.12]) b.box(3.85, 0.3, z, 0.9, 0.4, 0.22, sofa, { r: 0.1 });
  for (const z of [11.5, 12.5]) b.box(3.75, 0.42, z, 0.72, 0.16, 0.95, sofa2, { r: 0.06 }); w.add(3.42, 10.77, 4.4, 13.23, 0.94);
  b.box(2.3, 0.38, 12, 0.7, 0.05, 1.2, wood); legs(1.95, 11.4, 2.65, 12.6, 0.38, wood); w.add(1.95, 11.4, 2.65, 12.6, 0.43); b.box(2.25, 0.43, 11.8, 0.26, 0.03, 0.34, '#d9705a', { ry: 0.3 });
  b.box(2.2, 0.12, 14.1, 0.85, 0.34, 0.8, '#a8443a', { r: 0.08 }); b.box(2.2, 0.3, 14.45, 0.85, 0.72, 0.24, '#a8443a', { r: 0.1 }); for (const x of [1.8, 2.6]) b.box(x, 0.3, 14.1, 0.2, 0.34, 0.8, '#a8443a', { r: 0.08 }); w.add(1.7, 13.7, 2.7, 14.6, 0.95);
  b.box(5, 0, 14.72, 2, 2, 0.34, dark); for (let s = 0; s < 4; s++) { b.box(5, 0.12 + s * 0.46, 14.62, 1.84, 0.4, 0.2, '#2a1811'); for (let i = 0; i < 11; i++) if ((i * 7 + s * 5) % 9) b.box(4.2 + i * 0.155, 0.13 + s * 0.46, 14.56, 0.1 + (i % 3) * 0.02, 0.26 + ((i * 3 + s) % 4) * 0.03, 0.16, ['#8c2f39', '#2f6764', '#c79a45', '#59708a', '#d8c9a4'][(i + s * 2) % 5]); }
  w.add(4, 14.5, 6, 14.9, 2);
  b.box(8.9, 0, 14.52, 1.4, 0.6, 0.7, '#7b4a2a'); b.cyl(8.9, 0.26, 14.52, 0.35, 0.35, 1.4, '#8a5732', { rz: Math.PI / 2, seg: 16, }); for (const x of [8.4, 9.4]) b.box(x, 0, 14.165, 0.09, 0.62, 0.02, brass); b.box(8.9, 0.42, 14.155, 0.16, 0.16, 0.03, brass); w.add(8.2, 14.17, 9.6, 14.88, 0.72);
  b.box(9.62, 0, 10.6, 0.5, 0.8, 1.5, wood); for (const z of [10.25, 10.95]) b.box(9.36, 0.1, z, 0.02, 0.6, 0.62, '#865634'); w.add(9.35, 9.85, 9.9, 11.35, 0.8); b.box(9.62, 0.8, 10.6, 0.36, 0.3, 0.5, '#8a5732', { r: 0.04 }); b.cyl(9.62, 1.1, 10.6, 0.14, 0.14, 0.01, '#1f1a1d'); b.cyl(9.5, 1.12, 10.78, 0.16, 0.02, 0.3, brass, { rz: 0.7, seg: 10 });
  plant(0.55, 14.4, 1.35); plant(9.5, 9.1, 0.8);
  b.cyl(4.75, 0, 10.2, 0.14, 0.16, 0.03, brass); b.cyl(4.75, 0, 10.2, 0.018, 0.018, 1.5, brass, { seg: 8 }); g.cyl(4.75, 1.42, 10.2, 0.13, 0.24, 0.26, '#ffcf87'); w.add(4.65, 10.1, 4.85, 10.3, 1.5);
  picture(6.6, 1.35, 8.63, 1.1, 0.75, '#8c5a3a', 'x');

  // ---------------------------------------------------------------- Laundry
  for (const [x, c] of [[11.35, '#e9e4d6'], [12.12, '#dcd5c2']] as const) {
    b.box(x, 0, 14.54, 0.7, 0.92, 0.66, c, { r: 0.05 }); b.torus(x, 0.46, 14.2, 0.2, 0.035, '#8b9396'); b.cyl(x, 0.44, 14.22, 0.18, 0.18, 0.03, '#34424a', { rx: Math.PI / 2, seg: 18 });
    b.box(x, 0.92, 14.78, 0.7, 0.16, 0.16, c); b.cyl(x + 0.2, 0.98, 14.69, 0.035, 0.035, 0.03, '#d9705a', { rx: Math.PI / 2 }); b.box(x - 0.12, 0.96, 14.695, 0.24, 0.06, 0.01, '#34424a');
  }
  w.add(11, 14.2, 12.48, 14.9, 0.95);
  cupboard(13, 14.2, 14.2, 14.9, 2.1, '#6f8794', '#859daa', '-z');
  b.box(14.55, 0.82, 12.4, 0.68, 0.05, 1.6, cream); legs(14.21, 11.6, 14.89, 13.2, 0.82, '#8b9396'); w.add(14.21, 11.6, 14.89, 13.2, 0.87);
  b.box(12.4, 0.84, 11.2, 1.3, 0.05, 0.36, '#c9d6d8', { r: 0.02 }); b.box(12.4, 0, 11.2, 0.04, 0.98, 0.04, '#8b9396', { rz: 0.6 }); b.box(12.4, 0, 11.2, 0.04, 0.98, 0.04, '#8b9396', { rz: -0.6 }); w.add(11.78, 11.02, 13.05, 11.4, 0.9);
  for (const y of [0.4, 1.0, 1.6]) b.box(10.32, y, 10.1, 0.4, 0.04, 1.8, wood); for (const z of [9.22, 10.98]) b.box(10.32, 0, z, 0.4, 1.9, 0.05, wood); w.add(10.1, 9.2, 10.54, 11, 1.9);
  for (let i = 0; i < 9; i++) b.cyl(10.32, [0.44, 1.04, 1.64][i % 3], 9.5 + Math.floor(i / 3) * 0.55, 0.08, 0.09, 0.26, ['#d9583f', '#7fa9c9', '#e0b653', '#6f9a92'][i % 4], { seg: 8 });
  b.cyl(13.9, 2.3, 9.7, 0.008, 0.008, 2, '#d8c9a4', { rz: Math.PI / 2, seg: 5 }); for (let i = 0; i < 4; i++) b.box(13.2 + i * 0.44, 1.85, 9.7, 0.26, 0.46, 0.02, ['#e4d6b0', '#d9705a', '#7fa9c9', '#e4d6b0'][i]);

  // ---------------------------------------------------------------- Harold's den
  const lz = '#6b3f2a';
  b.box(17.5, 0.15, 12.05, 0.72, 0.28, 0.8, lz, { r: 0.08 }); b.box(17.5, 0.3, 11.7, 0.8, 0.92, 0.26, lz, { r: 0.12 }); for (const x of [17.05, 17.95]) b.box(x, 0.1, 12.05, 0.22, 0.56, 0.9, lz, { r: 0.09 }); w.add(16.94, 11.57, 18.06, 12.5, 1.2);
  b.box(17.5, 0, 14.65, 1.7, 0.5, 0.45, dark); b.box(17.5, 0.5, 14.62, 1.05, 0.76, 0.42, '#2a1d18', { r: 0.05 }); g.box(17.45, 0.6, 14.395, 0.78, 0.54, 0.02, '#a9d4ea'); w.add(16.6, 14.35, 18.4, 14.9, 1.25);
  b.cyl(18.6, 0, 12.1, 0.2, 0.24, 0.55, dark); b.cyl(18.6, 0.55, 12.1, 0.3, 0.3, 0.04, wood); w.add(18.35, 11.85, 18.85, 12.35, 0.6);
  b.box(19.68, 0, 10.6, 0.42, 1.1, 2, dark); w.add(19.45, 9.6, 19.9, 11.6, 1.1); for (let i = 0; i < 5; i++) { b.cyl(19.65, 1.1, 9.85 + i * 0.37, 0.05, 0.08, 0.1, dark); b.cyl(19.65, 1.2, 9.85 + i * 0.37, 0.08, 0.03, 0.16 + (i % 2) * 0.08, brass, { seg: 10 }); }
  b.sph(17, 1.75, 8.66, 0.001, brass); picture(16.1, 1.35, 14.87, 0.8, 0.7, '#4a3a2a', 'x');
  // The one fish he ever caught.
  b.box(19.86, 1.55, 10.6, 0.05, 0.45, 0.95, wood); b.sph(19.78, 1.78, 10.6, 0.13, '#6d8f8a', { sz: 2.2, sx: 0.5 }); b.box(19.78, 1.68, 10.25, 0.03, 0.22, 0.16, '#58766f', { rx: 0.6 });
  b.box(15.5, 0, 13.9, 0.5, 0.4, 0.4, '#8b7347'); b.box(15.5, 0.4, 13.95, 0.4, 0.05, 0.3, '#e4d6b0', { ry: 0.2 }); w.add(15.25, 13.7, 15.75, 14.1, 0.42);
  // Empties. They stand out of everybody's way, so nothing collides with them.
  const empty = (x: number, y: number, z: number, c = '#4f3413', fallen = 0) => { const p: [number, number][] = [[0, 0], [0.036, 0], [0.041, 0.008], [0.041, 0.155], [0.034, 0.185], [0.017, 0.215], [0.0145, 0.28], [0.018, 0.283], [0.018, 0.296], [0, 0.29]]; b.lathe(x, y + (fallen ? 0.041 : 0), z, p, c, { seg: 16, m: 'gloss', ...(fallen ? { rz: Math.PI / 2, ry: fallen } : {}) }); };
  const green = '#24402a';
  empty(16.78, 0, 12.0); empty(16.86, 0, 12.16, green); empty(16.72, 0, 12.32); empty(16.9, 0, 12.75, '#4f3413', 0.7); empty(18.2, 0, 11.6, green); empty(18.3, 0, 11.74); empty(18.12, 0, 12.7, green, 2.4); empty(18.78, 0.59, 11.95, green); empty(16.75, 0.5, 14.62); empty(16.88, 0.5, 14.7, green); empty(18.25, 0.5, 14.64);
  empty(19.6, 1.1, 10.04, green); empty(19.62, 1.1, 11.52); empty(15.42, 0.45, 13.92);
  empty(2.42, 0.43, 12.42); empty(2.3, 0.43, 12.5, green); empty(9.6, 0.8, 10.05); empty(10.95, 0.77, 8.3, green); empty(0.55, 0, 8.3); empty(0.68, 0, 8.36, green); empty(12.3, 0.95, 5.02);
  return { cupboards, pictures };
}

function blade(p: number[], i: number[]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(i); const f = g.toNonIndexed(); f.computeVertexNormals(); return f; }
