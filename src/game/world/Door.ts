import * as THREE from 'three';
import type { Box, CollisionWorld } from '../physics/Collision';
import { damp } from '../config';
import type { Opening } from './layout';
import { prop } from './Builder';

/** Hinged door. Closed doors block movement and sight; Harold opens them, she can shut them. */
export class Door {
  readonly group = new THREE.Group();
  readonly box: Box;
  readonly x: number; readonly z: number;
  open = false;
  amount = 0;

  constructor(readonly def: Opening, world: CollisionWorld) {
    const { wall, at, c, w } = def;
    this.x = wall === 'h' ? c : at; this.z = wall === 'h' ? at : c;
    this.box = wall === 'h'
      ? world.add(c - w / 2, at - 0.06, c + w / 2, at + 0.06, 2.15, 0, true)
      : world.add(at - 0.06, c - w / 2, at + 0.06, c + w / 2, 2.15, 0, true);
    const m = prop((b) => {
      b.box(w / 2, 0.01, 0, w - 0.04, 2.1, 0.06, '#6b4429');
      for (const s of [-1, 1]) {
        b.box(w / 2, 0.2, s * 0.03, w - 0.36, 0.72, 0.02, '#7d5233');
        b.box(w / 2, 1.1, s * 0.03, w - 0.36, 0.82, 0.02, '#7d5233');
        b.sph(w - 0.13, 1.0, s * 0.08, 0.045, '#d6a848');
      }
    });
    this.group.add(m);
    if (wall === 'h') this.group.position.set(c - w / 2, 0, at);
    else { this.group.position.set(at, 0, c - w / 2); }
    this.apply();
  }

  private apply() {
    const base = this.def.wall === 'h' ? 0 : -Math.PI / 2;
    // rotation.y moves local +x toward -z, so the sign flips between the two wall directions.
    const dir = this.def.wall === 'h' ? -this.def.swing! : this.def.swing!;
    this.group.rotation.y = base + dir * this.amount * 1.65;
  }
  set(open: boolean) { this.open = open; }
  reset() { this.open = false; this.amount = 0; this.box.on = true; this.apply(); }
  update(dt: number) {
    const t = this.open ? 1 : 0;
    if (Math.abs(this.amount - t) < 0.001) return;
    this.amount = damp(this.amount, t, 8, dt);
    if (Math.abs(this.amount - t) < 0.002) this.amount = t;
    this.box.on = this.amount < 0.45;
    this.apply();
  }
}
