import { clamp, damp, dampAngle, PLAYER } from '../config';
import type { CollisionWorld } from '../physics/Collision';
import type { HideSpot } from '../world/layout';
import { Dottie } from '../characters/Dottie';
import type { Input } from './Input';

/** Movement, stamina, crouching and hiding. Knows nothing about chores or Harold. */
export class PlayerController {
  readonly model = new Dottie();
  x = 0; z = 0; yaw = 0;
  vx = 0; vz = 0;
  stamina = 100;
  exhausted = false;
  crouching = false;
  running = false;
  hidden: HideSpot | null = null;
  holdingBreath = false;
  /** Pinned to a chore: she eases to this spot and stops responding to movement. */
  anchor: { x: number; z: number; yaw: number } | null = null;
  /** True on frames when Harold could hear a footstep. Paced by distance, not by the animation, so looks never change the balance. */
  trod = false; private paces = 0;

  constructor(private world: CollisionWorld) {}

  reset(x: number, z: number, yaw: number) {
    Object.assign(this, { x, z, yaw, vx: 0, vz: 0, stamina: 100, exhausted: false, crouching: false, running: false, hidden: null, holdingBreath: false, anchor: null });
    this.model.rig.root.visible = true; this.model.fear = 0; this.model.anim = 'idle';
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  wantsMove(i: Input) { return i.down('KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'); }

  drain(rate: number, dt: number) {
    this.stamina = Math.max(0, this.stamina - rate * dt);
    if (this.stamina === 0) this.exhausted = true;
  }

  /** First person: her body always faces where she looks. */
  first = false;

  update(dt: number, input: Input, camYaw: number) {
    let resting = true;
    this.holdingBreath = false; this.running = false;
    if (input.hit('KeyC') && !this.hidden) this.crouching = !this.crouching;

    if (this.hidden) {
      this.vx = this.vz = 0;
      if (input.down('Space') && !this.exhausted) { this.holdingBreath = true; resting = false; this.drain(PLAYER.breathDrain, dt); }
    } else if (this.anchor) {
      const a = this.anchor;
      this.x = damp(this.x, a.x, 9, dt); this.z = damp(this.z, a.z, 9, dt); this.yaw = dampAngle(this.yaw, a.yaw, 10, dt);
      this.vx = this.vz = 0; resting = false;
    } else {
      const f = (input.down('KeyW', 'ArrowUp') ? 1 : 0) - (input.down('KeyS', 'ArrowDown') ? 1 : 0);
      const s = (input.down('KeyD', 'ArrowRight') ? 1 : 0) - (input.down('KeyA', 'ArrowLeft') ? 1 : 0);
      const moving = f !== 0 || s !== 0;
      if (moving && input.down('ShiftLeft', 'ShiftRight') && !this.exhausted) { this.running = true; this.crouching = false; }
      const max = this.running ? PLAYER.run : this.crouching ? PLAYER.crouch : PLAYER.walk;
      const len = Math.hypot(f, s) || 1, sin = Math.sin(camYaw), cos = Math.cos(camYaw);
      const tx = ((sin * f - cos * s) / len) * max, tz = ((cos * f + sin * s) / len) * max, k = moving ? 11 : 15;
      this.vx = damp(this.vx, tx, k, dt); this.vz = damp(this.vz, tz, k, dt);
      if (!moving && this.speed < 0.05) this.vx = this.vz = 0;
      const ox = this.x, oz = this.z;
      this.x += this.vx * dt; this.z += this.vz * dt;
      this.world.resolve(this, PLAYER.radius);
      // Use the distance really covered, so she does not moonwalk against walls.
      if (dt > 0) { this.vx = clamp((this.x - ox) / dt, -6, 6); this.vz = clamp((this.z - oz) / dt, -6, 6); }
      if (this.first) this.yaw = dampAngle(this.yaw, camYaw, 20, dt);
      else if (moving) this.yaw = dampAngle(this.yaw, Math.atan2(tx, tz), 12, dt);
      if (this.running && this.speed > 1) { resting = false; this.drain(PLAYER.staminaDrain, dt); }
    }
    if (resting) this.stamina = Math.min(100, this.stamina + PLAYER.staminaRegen * dt * (this.speed < 0.2 ? 1.3 : 0.85));
    if (this.exhausted && this.stamina > 28) this.exhausted = false;
  }

  /** Places the model and picks a locomotion clip. Returns true when a foot lands. */
  animate(dt: number, t: number, action: Dottie['anim'] | null, busy: number, danger: number): boolean {
    const m = this.model, sp = this.speed;
    // Brushing along a wall makes the real speed flutter; the legs should not.
    m.speed = sp < 0.05 ? 0 : damp(m.speed, sp, 14, dt); const pace = m.speed;
    m.first = this.first; m.back = this.first && this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw) < -0.3;
    const was = Math.floor(this.paces); this.paces += (sp * dt) / (this.running ? 0.92 : this.crouching ? 0.5 : 0.62); this.trod = sp > 0.3 && Math.floor(this.paces) !== was;
    m.fear = damp(m.fear, danger, 6, dt);
    m.anim = action ?? (this.hidden ? 'hide' : this.crouching ? 'crouch' : pace > 3 ? 'run' : pace > 0.25 ? 'walk' : danger > 0.55 ? 'fear' : 'idle');
    m.rig.root.position.set(this.x, 0, this.z); m.rig.root.rotation.y = this.yaw;
    return m.update(dt, t, busy);
  }
}
