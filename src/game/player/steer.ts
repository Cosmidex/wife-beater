import { clamp, damp } from '../config';
import type { CollisionWorld } from '../physics/Collision';

/** The part of the keyboard a body reads. The computer can hold these keys down too. */
export interface Keys { down(...c: string[]): boolean; hit(c: string): boolean }

/** Forward and sideways, from the movement keys. */
export function axes(k: Keys) {
  const f = (k.down('KeyW', 'ArrowUp') ? 1 : 0) - (k.down('KeyS', 'ArrowDown') ? 1 : 0);
  const s = (k.down('KeyD', 'ArrowRight') ? 1 : 0) - (k.down('KeyA', 'ArrowLeft') ? 1 : 0);
  return { f, s, moving: f !== 0 || s !== 0 };
}

/** Moves a body relative to the camera, sliding along walls. Returns the direction it was asked to go. */
export function steer(b: { x: number; z: number; vx: number; vz: number }, world: CollisionWorld, radius: number, a: ReturnType<typeof axes>, camYaw: number, max: number, dt: number) {
  const { f, s, moving } = a, len = Math.hypot(f, s) || 1, sin = Math.sin(camYaw), cos = Math.cos(camYaw);
  const tx = ((sin * f - cos * s) / len) * max, tz = ((cos * f + sin * s) / len) * max, k = moving ? 11 : 15;
  b.vx = damp(b.vx, tx, k, dt); b.vz = damp(b.vz, tz, k, dt);
  if (!moving && Math.hypot(b.vx, b.vz) < 0.05) b.vx = b.vz = 0;
  const ox = b.x, oz = b.z;
  b.x += b.vx * dt; b.z += b.vz * dt;
  world.resolve(b, radius);
  // Use the distance really covered, so nobody moonwalks against walls.
  if (dt > 0) { b.vx = clamp((b.x - ox) / dt, -6, 6); b.vz = clamp((b.z - oz) / dt, -6, 6); }
  return Math.atan2(tx, tz);
}
