import * as THREE from 'three';
import { damp } from '../config';
import { Builder, MAT } from '../world/Builder';

export type JointName = 'hips' | 'torso' | 'head' | 'shL' | 'shR' | 'elL' | 'elR' | 'hipL' | 'hipR' | 'knL' | 'knR';
const JOINTS: JointName[] = ['hips', 'torso', 'head', 'shL', 'shR', 'elL', 'elR', 'hipL', 'hipR', 'knL', 'knR'];

export interface Dims { hipY: number; torso: number; shoulder: number; upperArm: number; foreArm: number; hipW: number; thigh: number; shin: number }

/**
 * Procedurally animated skeleton. The model faces +z, its right hand is at -x.
 * Each frame an animation writes target angles; `update` eases the joints toward them,
 * which gives free blending between every pair of animations.
 */
export class Rig {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  readonly j = {} as Record<JointName, THREE.Group>;
  private target = {} as Record<JointName, THREE.Vector3>;
  readonly offset = new THREE.Vector3();
  private offTarget = new THREE.Vector3();

  constructor(readonly d: Dims) {
    for (const n of JOINTS) { this.j[n] = new THREE.Group(); this.target[n] = new THREE.Vector3(); }
    const { j } = this, link = (p: THREE.Object3D, c: THREE.Object3D, x: number, y: number, z = 0) => { p.add(c); c.position.set(x, y, z); };
    this.root.add(this.body);
    link(this.body, j.hips, 0, d.hipY); link(j.hips, j.torso, 0, 0.04); link(j.torso, j.head, 0, d.torso);
    link(j.torso, j.shL, d.shoulder, d.torso - 0.07); link(j.torso, j.shR, -d.shoulder, d.torso - 0.07);
    link(j.shL, j.elL, 0, -d.upperArm); link(j.shR, j.elR, 0, -d.upperArm);
    link(j.hips, j.hipL, d.hipW, 0); link(j.hips, j.hipR, -d.hipW, 0);
    link(j.hipL, j.knL, 0, -d.thigh); link(j.hipR, j.knR, 0, -d.thigh);
  }
  skin(joint: JointName, fn: (b: Builder) => void) {
    const b = new Builder(false); fn(b);
    const m = b.mesh(MAT.solid); this.j[joint].add(m); return m;
  }
  clear() { for (const n of JOINTS) this.target[n].set(0, 0, 0); this.offTarget.set(0, 0, 0); }
  set(n: JointName, x: number, y = 0, z = 0) { this.target[n].set(x, y, z); }
  lift(x: number, y: number, z = 0) { this.offTarget.set(x, y, z); }
  update(dt: number, k = 14) {
    for (const n of JOINTS) {
      const r = this.j[n].rotation, t = this.target[n];
      r.set(damp(r.x, t.x, k, dt), damp(r.y, t.y, k, dt), damp(r.z, t.z, k, dt));
    }
    this.offset.set(damp(this.offset.x, this.offTarget.x, k, dt), damp(this.offset.y, this.offTarget.y, k, dt), damp(this.offset.z, this.offTarget.z, k, dt));
    this.body.position.copy(this.offset);
  }
  /** Shared walk/run cycle. */
  stride(phase: number, amp: number, armAmp: number, bounce: number) {
    const s = Math.sin(phase), c = Math.cos(phase);
    this.set('hipL', -s * amp); this.set('hipR', s * amp);
    this.set('knL', Math.max(0, c) * amp * 1.7 + 0.06); this.set('knR', Math.max(0, -c) * amp * 1.7 + 0.06);
    this.set('shL', s * armAmp, 0, 0.12); this.set('shR', -s * armAmp, 0, -0.12);
    this.lift(0, Math.abs(c) * bounce);
  }
}
