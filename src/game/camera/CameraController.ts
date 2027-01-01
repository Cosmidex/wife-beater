import * as THREE from 'three';
import { clamp, damp, dampAngle, angleDiff } from '../config';
import type { CollisionWorld } from '../physics/Collision';
import { HOUSE, type HideSpot } from '../world/layout';

/** Whoever the camera rides with. */
export interface Subject {
  x: number; z: number; yaw: number; readonly speed: number; running: boolean; crouching: boolean;
  hidden: HideSpot | null; anchor: { x: number; z: number; yaw: number } | null;
  /** Metres taller than Dottie. */
  readonly tall?: number;
  readonly model: { rig: { root: THREE.Object3D; headless: { value: number } }; eye(v: THREE.Vector3): THREE.Vector3; toolTip(v: THREE.Vector3): THREE.Vector3 };
}

const PIVOT = 1.42, DIST = 2.7, SHOULDER = 0.42;

/** Third-person orbit camera with wall avoidance, a first-person view through her eyes, a peeking view for hiding, and free cinematic shots. */
export class CameraController {
  yaw = Math.PI; pitch = 0.22;
  shake = 0;
  /** Look through her eyes instead of over her shoulder. */
  first = false;
  /** Off = keep the first-person view level, for people who get motion sick. */
  sway = true;
  private wasFirst = false; private rel = new THREE.Vector3(0, 1.45, 0); private eye = new THREE.Vector3(); private glance = 0;
  private bob = 0; private fov = 66;
  private dist = DIST;
  private height = PIVOT;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private blend = 1;
  private peek = { yaw: 0, pitch: 0 };
  private wasHidden = false;

  constructor(readonly cam: THREE.PerspectiveCamera, private world: CollisionWorld) {}

  snap(p: Subject) { this.yaw = p.yaw; this.pitch = 0.22; this.dist = DIST; this.height = PIVOT + (p.tall ?? 0); this.blend = 1; this.wasHidden = false; this.wasFirst = this.first; this.glance = 0; this.rel.set(Math.sin(p.yaw) * 0.08, 1.45 + (p.tall ?? 0), Math.cos(p.yaw) * 0.08); p.model.rig.headless.value = 0; }
  /** Turns the first-person view to the job in hand, until the player looks away. */
  attend() { this.glance = 1.1; }

  rotate(dx: number, dy: number, hidden: boolean) {
    if (hidden) { this.peek.yaw = clamp(this.peek.yaw - dx, -1.15, 1.15); this.peek.pitch = clamp(this.peek.pitch + dy, -0.35, 0.35); }
    else { this.yaw -= dx; this.pitch = clamp(this.pitch + dy, this.first ? -1.25 : -0.55, this.first ? 1.3 : 1.05); if (Math.abs(dx) + Math.abs(dy) > 0.004) this.glance = 0; }
  }

  follow(dt: number, t: number, p: Subject) {
    const spot = p.hidden;
    if (!!spot !== this.wasHidden) {
      this.wasHidden = !!spot; this.blend = 0;
      if (spot) this.peek = { yaw: 0, pitch: 0 }; else this.yaw = p.yaw;
    }
    if (this.first !== this.wasFirst) { this.wasFirst = this.first; this.blend = spot ? this.blend : 0; this.pitch = clamp(this.pitch, -0.55, 1.05); }
    const want = new THREE.Vector3(), aim = new THREE.Vector3();
    if (spot) {
      const y = spot.yaw + this.peek.yaw, q = this.peek.pitch;
      want.set(...spot.cam);
      aim.set(Math.sin(y) * Math.cos(q), -Math.sin(q), Math.cos(y) * Math.cos(q)).multiplyScalar(4).add(want);
      p.model.rig.root.visible = !this.first && this.blend < 0.6;
    } else if (this.first) {
      // Follow her head, but let the walk come through softened.
      const e = p.model.eye(this.eye), k = this.sway ? 16 : 5; this.rel.x = damp(this.rel.x, e.x - p.x, 16, dt); this.rel.z = damp(this.rel.z, e.z - p.z, 16, dt); this.rel.y = damp(this.rel.y, e.y, k, dt);
      const f = this.world.cast(p.x, this.rel.y, p.z, p.x + this.rel.x, this.rel.y, p.z + this.rel.z, 0.07);
      want.set(p.x + this.rel.x * f, this.rel.y, p.z + this.rel.z * f);
      if (p.anchor && this.glance > 0) {
        this.glance -= dt; const tip = p.model.toolTip(this.eye); this.yaw = dampAngle(this.yaw, p.anchor.yaw, 7, dt);
        this.pitch = damp(this.pitch, clamp(Math.atan2(want.y - tip.y, Math.hypot(tip.x - want.x, tip.z - want.z)) * 0.8, -0.3, 0.82), 5, dt);
      }
      const cp = Math.cos(this.pitch); aim.set(want.x + Math.sin(this.yaw) * cp * 4, want.y - Math.sin(this.pitch) * 4, want.z + Math.cos(this.yaw) * cp * 4);
      this.dist = DIST; this.height = this.rel.y; p.model.rig.root.visible = true;
    } else {
      // With her back to a wall the camera rises so it looks over her instead of into her hair.
      const cramped = clamp((2.1 - this.dist) / 1.2, 0, 1) * 0.42;
      this.height = damp(this.height, (p.crouching ? 0.98 : PIVOT) + (p.tall ?? 0) + cramped, 9, dt);
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), h = this.height;
      const side = SHOULDER * this.world.cast(p.x, h, p.z, p.x - c * SHOULDER, h, p.z + s * SHOULDER, 0.12);
      const px = p.x - c * side, pz = p.z + s * side, cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      let bx = px - s * cp * DIST, by = h + sp * DIST, bz = pz - c * cp * DIST;
      const roof = by > 2.62 ? (2.62 - h) / (by - h) : 1;
      const free = Math.min(roof, this.world.cast(px, h, pz, bx, by, bz, 0.13)) * DIST;
      this.dist = free < this.dist ? free : damp(this.dist, free, 5, dt); // snap in, ease out
      const k = this.dist / DIST;
      bx = px + (bx - px) * k; by = h + (by - h) * k; bz = pz + (bz - pz) * k;
      want.set(bx, by, bz); aim.set(px + s * cp * 4, h - sp * 4, pz + c * cp * 4);
      p.model.rig.root.visible = this.dist > 0.95;
    }
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt * 1.9);
      const e = 1 - Math.pow(1 - this.blend, 3);
      this.pos.lerp(want, e); this.look.lerp(aim, e);
    } else { this.pos.copy(want); this.look.copy(aim); }
    // Running widens the lens and adds a footfall bounce; hiding closes in.
    const run = !spot && p.running && p.speed > 2.6 ? 1 : 0; this.bob = damp(this.bob, run, 6, dt); this.zoom(spot ? 60 : (this.first ? 72 : 66) + this.bob * 7, 5, dt);
    this.apply(t);
    p.model.rig.headless.value = this.first && !spot && (this.blend >= 1 || this.pos.distanceTo(p.model.eye(this.eye)) < 0.32) ? 1 : 0;
    if (this.first) return;
    if (this.bob > 0.01) { this.cam.position.y += Math.abs(Math.sin(t * 7.8)) * 0.028 * this.bob; this.cam.rotateZ(Math.sin(t * 7.8) * 0.004 * this.bob); }
  }
  private zoom(to: number, k: number, dt: number) { this.fov = damp(this.fov, to, k, dt); if (Math.abs(this.cam.fov - this.fov) > 0.02) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); } }

  private apply(t: number) {
    this.cam.position.copy(this.pos); this.cam.lookAt(this.look);
    if (this.shake > 0.001) {
      this.cam.rotateX(Math.sin(t * 31) * 0.006 * this.shake); this.cam.rotateY(Math.sin(t * 27 + 2) * 0.006 * this.shake); this.cam.rotateZ(Math.sin(t * 23 + 4) * 0.007 * this.shake);
    }
  }

  /** Smoothly frame a target from a chosen angle (caught / victory shots). */
  cinematic(dt: number, t: number, target: THREE.Vector3, yaw: number, dist: number, height: number, k = 3.5) {
    const dx = -Math.sin(yaw) * dist, dz = -Math.cos(yaw) * dist;
    const f = this.world.cast(target.x, 1.1, target.z, target.x + dx, Math.min(2.6, height), target.z + dz, 0.12);
    const want = new THREE.Vector3(target.x + dx * f, 1.1 + (Math.min(2.6, height) - 1.1) * f, target.z + dz * f);
    this.pos.lerp(want, 1 - Math.exp(-k * dt)); this.look.lerp(target, 1 - Math.exp(-k * 1.5 * dt));
    this.zoom(54, 3, dt); this.apply(t);
  }
  /** Direction with the most room for a camera around this point. */
  /** The roomiest angle on a spot near `prefer`. With `keep`, `man` must not stand in front of `her` or fill the lens. */
  bestAngle(x: number, z: number, dist: number, prefer: number, from = 1.1, to = 1.7, keep?: { her: { x: number; z: number }; man: { x: number; z: number } }) {
    let best = prefer, score = -Infinity;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, f = this.world.cast(x, from, z, x - Math.sin(a) * dist, to, z - Math.cos(a) * dist, 0.15);
      let s = f - Math.abs(angleDiff(a, prefer)) * 0.08;
      if (keep) {
        const { her, man } = keep, cx = x - Math.sin(a) * dist * f, cz = z - Math.cos(a) * dist * f, lx = her.x - cx, lz = her.z - cz;
        const k = Math.min(1, Math.max(0, ((man.x - cx) * lx + (man.z - cz) * lz) / (lx * lx + lz * lz || 1)));
        const off = Math.hypot(cx + lx * k - man.x, cz + lz * k - man.z), near = Math.hypot(cx - man.x, cz - man.z);
        s -= Math.max(0, 0.55 - off) * 1.6 + Math.max(0, 1.1 - near);
      }
      if (s > score) { score = s; best = a; }
    }
    return best;
  }

  /** Slow drift through the house behind the main menu. */
  menu(t: number) {
    this.zoom(58, 100, 1);
    const shots = [
      { a: [4.7, 1.65, 14.2], b: [6.2, 1.6, 13.6], l: [6.4, 1.1, 8.8] }, { a: [2, 1.55, 7.5], b: [5.5, 1.55, 7.5], l: [19, 1.3, 7.5] },
      { a: [6, 1.7, 5.9], b: [5, 1.75, 6], l: [2.4, 1, 0.8] }, { a: [18.9, 1.5, 9.1], b: [18.4, 1.55, 9.4], l: [17.2, 0.9, 12.3] }, { a: [18.7, 1.75, 5.7], b: [18, 1.7, 5.9], l: [15.8, 0.9, 1] },
    ];
    const T = 11, i = Math.floor(t / T) % shots.length, k = (t % T) / T, s = shots[i];
    this.pos.set(s.a[0] + (s.b[0] - s.a[0]) * k, s.a[1] + (s.b[1] - s.a[1]) * k, s.a[2] + (s.b[2] - s.a[2]) * k);
    this.look.set(s.l[0], s.l[1], s.l[2]);
    this.cam.position.copy(this.pos); this.cam.lookAt(this.look);
  }
  get inside() { return this.pos.x > 0 && this.pos.x < HOUSE.w && this.pos.z > 0 && this.pos.z < HOUSE.d; }
  turnToward(yaw: number, dt: number) { this.yaw = dampAngle(this.yaw, yaw, 2, dt); }
}
