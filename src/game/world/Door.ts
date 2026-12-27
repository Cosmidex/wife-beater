import * as THREE from 'three';
import type { Box, CollisionWorld } from '../physics/Collision';
import { damp } from '../config';
import type { Opening } from './layout';
import { prop, type Builder } from './Builder';

/** Hinged door. Closed doors block movement and sight; Harold opens them, she can shut them. */
export class Door {
  readonly group = new THREE.Group();
  readonly box: Box;
  readonly x: number; readonly z: number;
  open = false;
  amount = 0;
  /** What you see: swings past the stop and settles, while `amount` decides collisions. */
  private angle = 0; private spin = 0; private knobs: THREE.Object3D[] = []; private turned = 0;

  constructor(readonly def: Opening, world: CollisionWorld) {
    const { wall, at, c, w } = def;
    this.x = wall === 'h' ? c : at; this.z = wall === 'h' ? at : c;
    this.box = wall === 'h'
      ? world.add(c - w / 2, at - 0.06, c + w / 2, at + 0.06, 2.15, 0, true)
      : world.add(at - 0.06, c - w / 2, at + 0.06, c + w / 2, 2.15, 0, true);
    this.group.add(prop((b) => {
      b.box(w / 2, 0.01, 0, w - 0.04, 2.1, 0.05, '#6b4429');
      for (const s of [-1, 1]) for (const [y, h] of [[0.2, 0.72], [1.1, 0.82]]) { // a moulded frame round each sunk panel
        b.box(w / 2, y + 0.03, s * 0.023, w - 0.42, h - 0.06, 0.02, '#5c3921', { m: 'wood' });
        for (const e of [-1, 1]) { b.box(w / 2 + e * (w / 2 - 0.2), y, s * 0.03, 0.045, h, 0.026, '#7d5233'); b.box(w / 2, y + (e > 0 ? h - 0.045 : 0), s * 0.03, w - 0.36, 0.045, 0.026, '#7d5233'); }
      }
      for (const y of [0.3, 1.75]) b.cyl(0.01, y, 0, 0.016, 0.016, 0.1, '#cfa046', { seg: 10 });
    }));
    for (const s of [-1, 1]) {
      const k = prop((b) => { b.cyl(0, -0.012, 0, 0.034, 0.034, 0.012, '#d6a848', { rx: Math.PI / 2 }); b.cyl(0, -0.02, 0.03, 0.013, 0.013, 0.04, '#d6a848', { rx: Math.PI / 2, seg: 12 }); b.sph(0, 0, 0.062, 0.031, '#d6a848', { sz: 0.75 }); b.box(0, 0.012, 0.084, 0.006, 0.018, 0.004, '#5c3921'); });
      k.position.set(w - 0.13, 1.0, s * 0.03); if (s < 0) k.rotation.y = Math.PI; this.knobs.push(k); this.group.add(k);
    }
    if (wall === 'h') this.group.position.set(c - w / 2, 0, at);
    else { this.group.position.set(at, 0, c - w / 2); }
    this.apply();
  }

  get moving() { return Math.abs(this.spin) > 0.02 || Math.abs(this.angle - (this.open ? 1 : 0)) > 0.004; }
  private apply() {
    const base = this.def.wall === 'h' ? 0 : -Math.PI / 2;
    // rotation.y moves local +x toward -z, so the sign flips between the two wall directions.
    const dir = this.def.wall === 'h' ? -this.def.swing! : this.def.swing!;
    this.group.rotation.y = base + dir * this.angle * 1.65;
    for (const k of this.knobs) k.rotation.z = this.turned * 1.1;
  }
  set(open: boolean) { if (open !== this.open) this.turned = 1; this.open = open; }
  reset() { this.open = false; this.amount = this.angle = this.spin = this.turned = 0; this.box.on = true; this.apply(); }
  update(dt: number) {
    const t = this.open ? 1 : 0;
    if (this.turned > 0.001 || this.moving) {
      this.turned = damp(this.turned, 0, 5, dt);
      this.spin += ((t - this.angle) * 95 - this.spin * 12.5) * dt; this.angle += this.spin * dt;
      if (!this.open && this.angle < 0) { this.angle = 0; this.spin = Math.abs(this.spin) * 0.25; } // bounces off the frame
      if (!this.moving) { this.angle = t; this.spin = 0; }
      this.apply();
    }
    if (Math.abs(this.amount - t) < 0.001) return;
    this.amount = damp(this.amount, t, 8, dt);
    if (Math.abs(this.amount - t) < 0.002) this.amount = t;
    this.box.on = this.amount < 0.45;
  }
}

/** The pair of doors on a cupboard she can hide in. Purely visual: they fly open when somebody climbs in or looks inside. */
export class CupboardDoors {
  readonly group = new THREE.Group();
  private leaves: { g: THREE.Group; dir: number }[] = []; private a = 0; private v = 0; private held = 0;
  constructor(readonly x: number, readonly z: number) {}
  /** `fn` draws in world coordinates; the leaf then swings about (hx, hz). */
  leaf(hx: number, hz: number, dir: number, fn: (b: Builder) => void) { const g = new THREE.Group(), m = prop(fn); m.position.set(-hx, 0, -hz); g.position.set(hx, 0, hz); g.add(m); this.group.add(g); this.leaves.push({ g, dir }); }
  hold(seconds: number) { this.held = Math.max(this.held, seconds); }
  get moving() { return Math.abs(this.v) > 0.02 || this.held > 0; }
  reset() { this.a = this.v = this.held = 0; for (const l of this.leaves) l.g.rotation.y = 0; }
  update(dt: number) {
    this.held -= dt; const t = this.held > 0 ? 1 : 0; if (!t && this.a === 0) return;
    this.v += ((t - this.a) * 130 - this.v * 13) * dt; this.a += this.v * dt;
    if (!t && this.a < 0.002) this.a = this.v = 0;
    for (const l of this.leaves) l.g.rotation.y = l.dir * this.a * 1.45;
  }
}
