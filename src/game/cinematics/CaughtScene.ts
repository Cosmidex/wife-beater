import * as THREE from 'three';
import { clamp } from '../config';
import { rag } from '../chores/choreProps';
import { surface } from '../world/materials';

const N = 70, COLORS = ['#d9705a', '#7fa9c9', '#e0b653', '#e4d6b0', '#8f6a9a', '#6f9a92', '#c4473a'];

/**
 * Getting caught is slapstick, not violence: Harold throws a tantrum and an
 * avalanche of his own dirty laundry lands on Dottie. Nobody is ever hit.
 */
export class CaughtScene {
  readonly group = new THREE.Group();
  t = 0;
  static readonly LENGTH = 5;
  private pile: THREE.InstancedMesh;
  private items: { x: number; y: number; z: number; r: number; s: number; at: number }[] = [];
  private stars: THREE.Mesh[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler();

  constructor() {
    this.pile = new THREE.InstancedMesh(rag(3, 0.21).scale(1, 1.5, 1), surface({ kind: 'fabric' }), N);
    this.pile.castShadow = this.pile.receiveShadow = true; this.pile.frustumCulled = false;
    for (let i = 0; i < N; i++) {
      const a = i * 2.4, r = Math.sqrt(i / N) * 0.72;
      this.items.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: 0.08 + (1 - r / 0.72) * 0.42 * ((i % 5) / 4), r: a, s: 0.8 + (i % 4) * 0.13, at: 0.95 + ((i * 37) % N) / N * 0.65 });
      this.pile.setColorAt(i, new THREE.Color(COLORS[i % COLORS.length]));
    }
    const shape = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.035 : 0.085; shape.lineTo(Math.sin(a) * r, Math.cos(a) * r); }
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
    for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd23f).multiplyScalar(2.2) })); this.stars.push(s); this.group.add(s); }
    this.group.add(this.pile); this.group.visible = false;
  }
  start(x: number, z: number) { this.t = 0; this.group.position.set(x, 0, z); this.group.visible = true; this.update(0); }
  stop() { this.group.visible = false; }
  get buried() { return this.t > 1.05; }

  update(dt: number) {
    this.t += dt;
    this.items.forEach((o, i) => {
      const f = clamp((this.t - o.at) / 0.42, 0, 1), y = 2.75 + (o.y - 2.75) * f * f, sq = f >= 1 ? 0.5 : 0.8;
      this.e.set(f * 5 + i, o.r, f >= 1 ? 0 : f * 4); if (f >= 1) this.e.set(0, o.r, 0.2);
      this.q.setFromEuler(this.e); const s = f <= 0 ? 0.0001 : o.s;
      this.m.compose(new THREE.Vector3(o.x, y, o.z), this.q, new THREE.Vector3(s * 1.25, s * sq, s)); this.pile.setMatrixAt(i, this.m);
    });
    this.pile.instanceMatrix.needsUpdate = true;
    this.stars.forEach((s, i) => { const a = this.t * 4 + i * 1.257; s.visible = this.t > 1.5; s.position.set(Math.cos(a) * 0.36, 1.05 + Math.sin(a * 2) * 0.04, Math.sin(a) * 0.36); s.rotation.y = a * 1.5; });
  }
}
