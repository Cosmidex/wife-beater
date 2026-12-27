import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { kindOf, SPEC, surface, type Kind } from './materials';

export type Col = THREE.ColorRepresentation;
interface Opt { rx?: number; ry?: number; rz?: number; r?: number; seg?: number; sx?: number; sy?: number; sz?: number; arc?: number; /** Surface, when the colour alone does not say. */ m?: Kind }

/**
 * Collects coloured primitives and bakes them into one mesh, so a whole room of furniture costs a
 * single draw call. What each part is made of travels in the `surf` vertex attribute.
 */
export class Builder {
  private parts: { g: THREE.BufferGeometry; x: number; z: number }[] = [];
  private fallback: Kind | null = null;
  constructor(private ao = true) {}
  /** Everything added from here on is made of this (null = guess from the colour again). */
  as(k: Kind | null) { this.fallback = k; return this; }

  add(g: THREE.BufferGeometry, x: number, y: number, z: number, color: Col, o: Opt = {}, grain = 1) {
    const geo = g.index ? g.toNonIndexed() : g;
    if (geo !== g) g.dispose();
    geo.deleteAttribute('uv');
    geo.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)),
      new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1),
    ));
    const c = new THREE.Color(color), p = geo.attributes.position, a = new Float32Array(p.count * 3), s = new Float32Array(p.count * 4), k = SPEC[o.m ?? this.fallback ?? kindOf(color)];
    for (let i = 0; i < p.count; i++) {
      const d = this.ao ? 0.7 + 0.3 * Math.min(1, Math.max(0, p.getY(i)) / 0.3) : 1;
      a[i * 3] = c.r * d; a[i * 3 + 1] = c.g * d; a[i * 3 + 2] = c.b * d;
      s[i * 4] = k[0]; s[i * 4 + 1] = k[1]; s[i * 4 + 2] = k[2]; s[i * 4 + 3] = grain;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.setAttribute('surf', new THREE.BufferAttribute(s, 4));
    this.parts.push({ g: geo, x, z });
    return this;
  }
  /** Box centred on x/z with its base at y. Edges are always softened a little so they catch the light. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: Col, o: Opt = {}) {
    const lo = Math.min(w, h, d), hi = Math.max(w, h, d), r = o.r ? Math.min(o.r, lo / 2.01) : hi > 0.1 && lo > 0.015 ? Math.min(0.012, lo * 0.24) : 0;
    return this.add(r ? new RoundedBoxGeometry(w, h, d, o.r ? 3 : 1, r) : new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, c, o, w === hi ? 0 : h === hi ? 1 : 2);
  }
  cyl(x: number, y: number, z: number, rt: number, rb: number, h: number, c: Col, o: Opt = {}) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 24), x, y + h / 2, z, c, o);
  }
  sph(x: number, y: number, z: number, r: number, c: Col, o: Opt = {}) {
    const n = o.seg ? o.seg + 6 : 22; return this.add(new THREE.SphereGeometry(r, n, Math.ceil(n * 0.65)), x, y, z, c, o);
  }
  torus(x: number, y: number, z: number, r: number, t: number, c: Col, o: Opt = {}) {
    return this.add(new THREE.TorusGeometry(r, t, 10, o.seg ?? 28, o.arc ?? Math.PI * 2), x, y, z, c, o);
  }
  /** Surface of revolution from [radius, height] pairs. */
  lathe(x: number, y: number, z: number, pts: [number, number][], c: Col, o: Opt = {}) {
    return this.add(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), o.seg ?? 28), x, y, z, c, o);
  }

  private bake(parts: { g: THREE.BufferGeometry }[], material: THREE.Material, shadow: boolean) {
    const g = parts.length ? mergeGeometries(parts.map((p) => p.g))! : new THREE.BufferGeometry();
    parts.forEach((p) => p.g.dispose());
    const m = new THREE.Mesh(g, material); m.castShadow = shadow; m.receiveShadow = shadow; return m;
  }
  mesh(material: THREE.Material, shadow = true): THREE.Mesh { const p = this.parts; this.parts = []; return this.bake(p, material, shadow); }
  /** One mesh per group, so off-screen rooms can be skipped. */
  split<K>(key: (x: number, z: number) => K, material: (k: K) => THREE.Material): THREE.Mesh[] {
    const by = new Map<K, typeof this.parts>();
    for (const p of this.parts) { const k = key(p.x, p.z); by.set(k, [...(by.get(k) ?? []), p]); }
    this.parts = [];
    return [...by].map(([k, p]) => this.bake(p, material(k), true));
  }
}

export const MAT = {
  /** Shared by all props that move or change. */
  solid: surface({ vertexColors: true }),
  /** Lampshades, screens. */
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
/** One-off prop mesh. */
export function prop(fn: (b: Builder) => void, shadow = true): THREE.Mesh {
  const b = new Builder(false);
  fn(b);
  return b.mesh(MAT.solid, shadow);
}
