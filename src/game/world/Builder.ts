import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type Col = THREE.ColorRepresentation;
interface Opt { rx?: number; ry?: number; rz?: number; r?: number; seg?: number; sx?: number; sy?: number; sz?: number; arc?: number }

/**
 * Collects coloured primitives and bakes them into one mesh, so a whole room of
 * furniture costs a single draw call. Vertices near the floor are darkened (cheap AO).
 */
export class Builder {
  private parts: THREE.BufferGeometry[] = [];
  constructor(private ao = true) {}

  add(g: THREE.BufferGeometry, x: number, y: number, z: number, color: Col, o: Opt = {}) {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.deleteAttribute('uv');
    geo.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)),
      new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1),
    ));
    const c = new THREE.Color(color), p = geo.attributes.position, a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = this.ao ? 0.62 + 0.38 * Math.min(1, Math.max(0, p.getY(i)) / 0.45) : 1;
      a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(geo);
    return this;
  }
  /** Box centred on x/z with its base at y. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: Col, o: Opt = {}) {
    const g = o.r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(o.r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d);
    return this.add(g, x, y + h / 2, z, c, o);
  }
  cyl(x: number, y: number, z: number, rt: number, rb: number, h: number, c: Col, o: Opt = {}) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 14), x, y + h / 2, z, c, o);
  }
  sph(x: number, y: number, z: number, r: number, c: Col, o: Opt = {}) {
    return this.add(new THREE.SphereGeometry(r, o.seg ?? 14, 10), x, y, z, c, o);
  }
  torus(x: number, y: number, z: number, r: number, t: number, c: Col, o: Opt = {}) {
    return this.add(new THREE.TorusGeometry(r, t, 8, o.seg ?? 18, o.arc ?? Math.PI * 2), x, y, z, c, o);
  }
  get empty() { return !this.parts.length; }

  mesh(material: THREE.Material, shadow = true): THREE.Mesh {
    const g = this.parts.length ? mergeGeometries(this.parts)! : new THREE.BufferGeometry();
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    const m = new THREE.Mesh(g, material);
    m.castShadow = shadow; m.receiveShadow = shadow;
    return m;
  }
}

export const MAT = {
  /** Shared by all furniture, characters and props. */
  solid: new THREE.MeshLambertMaterial({ vertexColors: true }),
  /** Lampshades, windows, screens. */
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
/** One-off prop mesh. */
export function prop(fn: (b: Builder) => void, shadow = true): THREE.Mesh {
  const b = new Builder(false);
  fn(b);
  return b.mesh(MAT.solid, shadow);
}
