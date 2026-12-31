import * as THREE from 'three';
import type { ChoreId } from '../config';
import { prop, type Builder } from '../world/Builder';
import { decal } from '../world/textures';

/** The mess for each chore. `set(p)` shows how far along the job is: 0 = filthy, 1 = done. */
export interface ChoreProp { group: THREE.Group; set(p: number, t: number): void }

const CLOTH = ['#d9705a', '#7fa9c9', '#e0b653', '#e4d6b0', '#8f6a9a', '#6f9a92'];

/** A dinner plate with a rim. */
const plate = () => new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.105, 0.006], [0.165, 0.022], [0.167, 0.026], [0.105, 0.012], [0.09, 0.006], [0, 0.005]].map(([r, h]) => new THREE.Vector2(r, h)), 36);
/** A dropped piece of clothing: a flattened ball crumpled into folds. */
export function rag(seed: number, r: number) {
  const g = new THREE.SphereGeometry(r, 40, 26), p = g.attributes.position, v = new THREE.Vector3(), f = (a: number, b: number, c: number) => Math.sin(a * 3.1 + seed) * Math.cos(b * 2.7 - seed * 1.7) + Math.sin(c * 3.7 + seed * 2.3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const w = f(v.x + v.y, v.z, v.x - v.z), ridge = 1 - Math.abs(Math.sin((v.x * 2.4 + v.z * 1.7 + w * 0.5) * 3 + seed)), out = r * (1 + 0.2 * w + 0.16 * ridge);
    p.setXYZ(i, v.x * out * 1.15, v.y * out * (v.y < 0 ? 0.2 : 0.42 + 0.2 * ridge), v.z * out);
  }
  g.computeVertexNormals(); return g;
}

/** A drift of suds: many small bubbles of mixed sizes, heaped in the middle. */
function suds(b: Builder, x: number, y: number, z: number, rx: number, rz: number, n: number) {
  for (let i = 0; i < n; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / n), r = 0.009 + ((i * 7) % 5) * 0.0035 + (1 - q) * 0.008; b.sph(x + Math.cos(a) * q * rx, y + (1 - q * q) * 0.03 + ((i * 3) % 4) * 0.004, z + Math.sin(a) * q * rz, r, i % 3 ? '#ffffff' : '#e6f1f4', { seg: 5, m: 'gloss' }); }
}

export function buildChoreProps(): Record<ChoreId, ChoreProp> {
  const make = (set: (g: THREE.Group) => (p: number, t: number) => void): ChoreProp => { const group = new THREE.Group(); return { group, set: set(group) }; };
  const add = (g: THREE.Group, fn: (b: Builder) => void) => { const m = prop(fn); g.add(m); return m; };
  const floorDecal = (g: THREE.Group, kind: Parameters<typeof decal>[0], size: number, x: number, z: number) => { const d = decal(kind, size); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.015, z); g.add(d); return d; };
  /** Items that vanish one after another and are replaced by tidy versions. */
  const swap = (messy: THREE.Object3D[], tidy: THREE.Object3D[]) => (p: number) => {
    messy.forEach((m, i) => { m.visible = p < (i + 1) / (messy.length + 0.01) - 0.001 || p === 0; });
    tidy.forEach((m, i) => { m.visible = p >= (i + 1) / tidy.length - 0.02; });
  };
  const crumple = (g: THREE.Group, x: number, y: number, z: number, c: string, i: number) => add(g, (b) => { b.as('fabric').add(rag(i, 0.2), x, y + 0.045, z, c); });
  const stack = (g: THREE.Group, x: number, y: number, z: number, n: number) => Array.from({ length: n }, (_, i) => add(g, (b) => { b.as('fabric'); for (const k of [0, 1]) b.box(x + (k ? 0.006 : 0), y + i * 0.07 + k * 0.033, z, 0.36 - k * 0.012, 0.032, 0.3, CLOTH[i % 6], { r: 0.015 }); }));

  return {
    dishes: make((g) => {
      const messy = Array.from({ length: 7 }, (_, i) => add(g, (b) => { b.add(plate(), 2.5 + (i % 2) * 0.05, 0.935 + i * 0.03, 0.42 + (i % 3) * 0.02, i % 2 ? '#d8c9a4' : '#c7d3cf', { rx: (i % 3 - 1) * 0.1 }); b.sph(2.56, 0.95 + i * 0.03, 0.4, 0.045, '#7a4a22', { sy: 0.3, seg: 6 }); })).reverse();
      const mugs = add(g, (b) => { b.cyl(2.85, 0.93, 0.5, 0.06, 0.05, 0.12, '#d9583f'); b.cyl(2.83, 1.05, 0.48, 0.06, 0.05, 0.11, '#e0b653', { rz: 0.3 }); });
      const tidy = Array.from({ length: 7 }, (_, i) => add(g, (b) => { b.add(plate(), 3.3 + i * 0.075, 1.07, 0.42, '#f2ead6', { rz: Math.PI / 2 - 0.15 }); }));
      const foam = add(g, (b) => { suds(b, 2.36, 0.94, 0.46, 0.13, 0.15, 70); suds(b, 2.72, 0.94, 0.6, 0.12, 0.06, 40); });
      const f = swap(messy, tidy);
      return (p) => { f(p); mugs.visible = p < 0.5; foam.visible = p > 0 && p < 1; };
    }),
    spill: make((g) => {
      const d = floorDecal(g, 'spill', 1.3, 5.3, 4.6);
      const pot = add(g, (b) => { b.cyl(5.65, 0.02, 4.3, 0.16, 0.16, 0.2, '#8b9396', { rx: 1.45 }); b.box(5.9, 0.1, 4.3, 0.2, 0.03, 0.04, '#2c2624'); });
      return (p) => { d.scale.setScalar(Math.max(0.001, 1 - p * 0.85)); d.material.opacity = 1 - p; d.visible = p < 1; pot.visible = p < 0.35; };
    }),
    cook: make((g) => {
      const raw = add(g, (b) => { b.box(3.75, 0.92, 0.4, 0.3, 0.03, 0.24, '#a5703f'); b.sph(3.72, 1, 0.4, 0.1, '#a83a3a', { sx: 1.3 }); b.cyl(3.85, 0.95, 0.33, 0.01, 0.03, 0.18, '#e08a3a', { rz: 1.4 }); });
      add(g, (b) => { b.as('gloss').cyl(4.3, 0.935, 0.45, 0.19, 0.17, 0.17, '#c4473a', { seg: 32 }); b.torus(4.3, 1.105, 0.45, 0.19, 0.012, '#8b2a20', { rx: Math.PI / 2, seg: 32 }); for (const s of [-1, 1]) b.torus(4.3 + s * 0.2, 1.05, 0.45, 0.035, 0.01, '#8b2a20', { rx: Math.PI / 2 }); b.cyl(4.3, 1.09, 0.45, 0.175, 0.175, 0.01, '#4a2412'); });
      const roast = add(g, (b) => { b.sph(4.3, 1.14, 0.45, 0.15, '#7a3f1d', { sy: 0.6 }); for (let i = 0; i < 6; i++) b.sph(4.3 + Math.cos(i) * 0.14, 1.12, 0.45 + Math.sin(i) * 0.14, 0.035, i % 2 ? '#e08a3a' : '#7fa045', { seg: 6 }); });
      return (p) => { raw.visible = p < 0.15; roast.visible = p > 0.55; };
    }),
    sweep: make((g) => {
      const d = floorDecal(g, 'dirt', 2.1, 6.4, 12.3), d2 = floorDecal(g, 'dirt', 1.2, 7.4, 13);
      const pile = add(g, (b) => { b.cyl(6.4, 0, 12.2, 0.02, 0.2, 0.09, '#5a4128', { seg: 9 }); });
      return (p) => { for (const m of [d, d2]) { m.scale.setScalar(Math.max(0.001, 1 - p * 0.7)); m.material.opacity = 1 - p * 0.8; m.visible = p < 1; } pile.visible = p > 0.35 && p < 1; pile.scale.setScalar(1); };
    }),
    organize: make((g) => {
      const messy = [
        add(g, (b) => { b.box(6.2, 0.02, 9.9, 0.42, 0.42, 0.14, '#e0b653', { rx: 1.4, r: 0.06 }); }), add(g, (b) => { b.box(6.9, 0.02, 10.1, 0.42, 0.42, 0.14, '#d9705a', { rx: 1.3, rz: 0.5, r: 0.06 }); }),
        add(g, (b) => { for (let i = 0; i < 5; i++) b.box(5.8 + i * 0.13, 0.01 + (i % 2) * 0.03, 9.6 + (i % 3) * 0.12, 0.2, 0.04, 0.27, ['#8c2f39', '#2f6764', '#c79a45'][i % 3], { ry: i }); }),
        add(g, (b) => { b.box(6.7, 0.17, 9.55, 0.4, 0.05, 0.4, '#8a5732', { rz: 1.35 }); for (const s of [-0.14, 0.14]) for (const y of [0.06, 0.32]) b.box(6.95, y, 9.55 + s, 0.4, 0.035, 0.035, '#6e4326'); }),
      ];
      const tidy = [
        add(g, (b) => { b.box(6.5, 0.36, 9.0, 0.44, 0.06, 0.44, '#8a5732'); for (const x of [-0.17, 0.17]) for (const z of [-0.17, 0.17]) b.box(6.5 + x, 0, 9 + z, 0.04, 0.36, 0.04, '#6e4326'); }),
        add(g, (b) => { for (let i = 0; i < 5; i++) b.box(6.5, 0.42 + i * 0.045, 9.0, 0.28, 0.04, 0.2, ['#8c2f39', '#2f6764', '#c79a45'][i % 3], { ry: (i % 2) * 0.1 }); }),
        add(g, (b) => { b.box(3.95, 0.6, 11.2, 0.14, 0.4, 0.4, '#e0b653', { rz: -0.25, r: 0.06 }); }), add(g, (b) => { b.box(3.95, 0.6, 12.8, 0.14, 0.4, 0.4, '#d9705a', { rz: -0.25, r: 0.06 }); }),
      ];
      return swap(messy, tidy);
    }),
    dust: make((g) => {
      const webs = Array.from({ length: 10 }, (_, i) => add(g, (b) => { for (let k = 0; k < 16; k++) b.sph(4.2 + (i % 5) * 0.4 + Math.sin(k * 2.4 + i) * 0.13, 0.532 + Math.floor(i / 5) * 0.92, 14.5 + Math.cos(k * 1.7) * 0.03, 0.012 + (k % 4) * 0.006, k % 2 ? '#a59c90' : '#8b8378', { sy: 0.5, seg: 5, m: 'fabric' }); }));
      return swap(webs, []);
    }),
    bed: make((g) => {
      const messy = [
        add(g, (b) => { b.as('fabric'); b.add(rag(4, 0.46), 16.4, 0.68, 1.5, '#a4606a', { sx: 1.35, sy: 0.62, ry: 0.5 }); b.add(rag(9, 0.3), 15.75, 0.67, 1.85, '#a4606a', { sy: 0.7 }); b.add(rag(2, 0.3), 16.85, 0.68, 1.1, '#8d4d58', { sy: 0.7, sx: 1.4 }); }),
        add(g, (b) => { b.box(16.7, 0.64, 0.75, 0.62, 0.16, 0.38, '#f0e8d2', { ry: 0.9, r: 0.07 }); b.box(15.55, 0.02, 2.75, 0.62, 0.16, 0.38, '#f0e8d2', { ry: 0.3, r: 0.07 }); }),
      ];
      const tidy = [
        add(g, (b) => { b.box(16.2, 0.5, 1.45, 1.98, 0.2, 1.5, '#a4606a', { r: 0.06 }); b.box(16.2, 0.69, 0.82, 1.96, 0.035, 0.3, '#f0e8d2'); for (let i = 0; i < 6; i++) b.box(15.4 + i * 0.32, 0.695, 1.55, 0.05, 0.015, 1.25, '#c78188'); }),
        add(g, (b) => { for (const x of [15.72, 16.68]) b.box(x, 0.63, 0.42, 0.7, 0.18, 0.4, '#f0e8d2', { r: 0.08, rx: -0.2 }); }),
      ];
      return swap(messy, tidy);
    }),
    clothes: make((g) => {
      const at: [number, number][] = [[13.3, 4.1], [13.9, 4.3], [13.5, 3.6], [14.1, 3.8], [13.1, 4.55], [13.75, 4.65]];
      return swap(at.map(([x, z], i) => crumple(g, x, 0, z, CLOTH[i], i)), stack(g, 13.5, 0, 4.1, 6));
    }),
    mirror: make((g) => {
      const d = decal('grime', 1); d.rotation.y = -Math.PI / 2; d.scale.set(1.5, 0.95, 1); d.position.set(11.82, 1.575, 4.1); g.add(d);
      const shine = add(g, (b) => { b.box(11.815, 1.5, 4.25, 0.005, 0.5, 0.05, '#ffffff', { rx: 0.6 }); b.box(11.815, 1.45, 4.4, 0.005, 0.5, 0.025, '#ffffff', { rx: 0.6 }); });
      return (p) => { d.material.opacity = 1 - p; d.visible = p < 1; shine.visible = p >= 1; };
    }),
    sink: make((g) => {
      const d = decal('grime', 0.62); d.rotation.x = -Math.PI / 2; d.position.set(11.58, 0.896, 3.3); g.add(d);
      const foam = add(g, (b) => { suds(b, 11.57, 0.895, 3.3, 0.14, 0.16, 90); });
      return (p) => { d.material.opacity = 1 - p; d.visible = p < 1; foam.visible = p > 0 && p < 1; };
    }),
    mop: make((g) => {
      const d = floorDecal(g, 'puddle', 2, 9.7, 2.9), d2 = floorDecal(g, 'puddle', 1, 10.6, 3.6);
      add(g, (b) => { b.cyl(10.75, 0, 2.6, 0.17, 0.13, 0.28, '#c4473a'); b.cyl(10.75, 0.24, 2.6, 0.15, 0.15, 0.02, '#8fb0b8'); b.torus(10.75, 0.3, 2.6, 0.16, 0.01, '#8b9396', { arc: Math.PI }); });
      return (p) => { for (const m of [d, d2]) { m.material.opacity = 1 - p; m.visible = p < 1; } };
    }),
    washer: make((g) => {
      const basket = add(g, (b) => { b.cyl(10.72, 0, 13.9, 0.24, 0.19, 0.32, '#c79a5a'); b.as('fabric'); for (let i = 0; i < 6; i++) b.add(rag(i + 3, 0.12), 10.72 + Math.cos(i * 1.1) * 0.09, 0.31 + (i % 2) * 0.05, 13.9 + Math.sin(i * 1.1) * 0.09, CLOTH[i]); });
      const drum = new THREE.Group(); drum.position.set(11.35, 0.46, 14.185); g.add(drum);
      drum.add(prop((b) => { for (let i = 0; i < 5; i++) b.sph(Math.cos(i * 1.26) * 0.09, Math.sin(i * 1.26) * 0.09, 0, 0.065, CLOTH[i], { sz: 0.2, seg: 7 }); }));
      return (p, t) => { basket.visible = p < 0.6; drum.visible = p >= 0.6; if (p >= 1) { drum.rotation.z = t * 5; drum.position.x = 11.35 + Math.sin(t * 40) * 0.004; } };
    }),
    fold: make((g) => {
      const at: [number, number][] = [[14.5, 11.9], [14.6, 12.2], [14.4, 12.35], [14.65, 12.6], [14.45, 12.8], [14.55, 12.45]];
      return swap(at.map(([x, z], i) => crumple(g, x, 0.87 + (i > 3 ? 0.08 : 0), z, CLOTH[(i + 2) % 6], i)), [...stack(g, 14.55, 0.87, 12.05, 3), ...stack(g, 14.55, 0.87, 12.75, 3)]);
    }),
    iron: make((g) => {
      const wr = add(g, (b) => { b.as('fabric'); b.add(rag(6, 0.17), 12.24, 0.895, 11.2, '#f0e8d2', { sx: 1.35, sy: 0.4 }); b.add(rag(11, 0.13), 12.56, 0.895, 11.22, '#f0e8d2', { sy: 0.4 }); b.add(rag(8, 0.13), 12.9, 0.905, 11.2, '#d9e2e6', { sy: 0.8 }); });
      const flat = add(g, (b) => { b.box(12.4, 0.89, 11.2, 0.62, 0.02, 0.32, '#f0e8d2'); b.box(12.4, 0.905, 11.2, 0.02, 0.01, 0.3, '#c9b98f'); });
      return (p) => { wr.visible = p < 0.6; flat.visible = p >= 0.6; };
    }),
    vacuum: make((g) => {
      const d = floorDecal(g, 'dirt', 1.25, 7.5, 7.5), d2 = floorDecal(g, 'dirt', 1.1, 8.3, 7.4);
      const vac = add(g, (b) => { b.box(7.05, 0.03, 6.8, 0.26, 0.14, 0.26, '#c4473a', { r: 0.04 }); b.cyl(7.05, 0.16, 6.76, 0.09, 0.11, 0.5, '#2f6764', { rx: -0.12 }); b.cyl(7.05, 0.6, 6.7, 0.015, 0.015, 0.5, '#c9d0d0', { rx: -0.12, seg: 6 }); });
      return (p) => { for (const m of [d, d2]) { m.material.opacity = 1 - p * 0.85; m.visible = p < 1; } vac.visible = p === 0 || p >= 1; };
    }),
    mugs: make((g) => {
      const messy = Array.from({ length: 5 }, (_, i) => add(g, (b) => { const a = i * 1.26; b.cyl(18.6 + Math.cos(a) * 0.15, 0.59, 12.1 + Math.sin(a) * 0.15, 0.05, 0.045, 0.11, CLOTH[i]); b.torus(18.6 + Math.cos(a) * 0.15 + 0.055, 0.645, 12.1 + Math.sin(a) * 0.15, 0.03, 0.009, CLOTH[i]); }));
      const coaster = add(g, (b) => { b.cyl(18.6, 0.59, 12.1, 0.09, 0.09, 0.01, '#d9705a'); });
      const f = swap(messy, [coaster]);
      return (p) => f(p);
    }),
  };
}
