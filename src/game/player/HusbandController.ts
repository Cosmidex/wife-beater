import * as THREE from 'three';
import { dampAngle, HUSBAND } from '../config';
import type { Harold, HaroldAnim } from '../characters/Harold';
import type { HusbandAI } from '../ai/HusbandAI';
import type { Subject } from '../camera/CameraController';
import type { CollisionWorld } from '../physics/Collision';
import type { ChoreId } from '../config';
import type { HideSpot } from '../world/layout';
import { axes, steer, type Keys } from './steer';

type Task = { kind: 'search'; spot: HideSpot; t: number; yaw: number } | { kind: 'inspect'; id: ChoreId; t: number; yaw: number };

/** Harold with the player at the wheel. He borrows the AI's body, so sounds, cutscenes and the camera find him where they always did. */
export class HusbandController implements Subject {
  vx = 0; vz = 0; stamina = 100; exhausted = false; running = false; creeping = false; first = false;
  readonly crouching = false; readonly hidden = null; readonly anchor = null; readonly tall = 0.27;
  task: Task | null = null;
  /** How far off this frame's footstep carries, 0 on most frames. */
  noise = 0; private paces = 0;
  readonly model: Subject['model'];

  constructor(private body: HusbandAI, harold: Harold, private world: CollisionWorld) {
    this.model = { rig: harold.rig, eye: (v) => harold.eye(v), toolTip: (v: THREE.Vector3) => harold.rig.bone('hand_R').getWorldPosition(v) };
  }
  get x() { return this.body.x; } set x(v) { this.body.x = v; }
  get z() { return this.body.z; } set z(v) { this.body.z = v; }
  get yaw() { return this.body.yaw; } set yaw(v) { this.body.yaw = v; }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get searching() { return this.task?.kind === 'search' ? this.task.spot : null; }

  reset(x: number, z: number, yaw: number) { Object.assign(this, { x, z, yaw, vx: 0, vz: 0, stamina: 100, exhausted: false, running: false, creeping: false, task: null, noise: 0, paces: 0 }); }

  /** Returns the job he finished this frame, if any. */
  update(dt: number, input: Keys, camYaw: number): Task | null {
    this.noise = 0; this.running = false; let resting = true, done: Task | null = null;
    if (input.hit('KeyC')) this.creeping = !this.creeping;
    if (this.task) {
      this.vx = this.vz = 0; this.yaw = dampAngle(this.yaw, this.task.yaw, 9, dt);
      if ((this.task.t -= dt) <= 0) { done = this.task; this.task = null; }
    } else {
      const a = axes(input);
      if (a.moving && input.down('ShiftLeft', 'ShiftRight') && !this.exhausted) { this.running = true; this.creeping = false; }
      const heading = steer(this, this.world, HUSBAND.radius, a, camYaw, this.running ? HUSBAND.run : this.creeping ? HUSBAND.creep : HUSBAND.walk, dt);
      if (this.first) this.yaw = dampAngle(this.yaw, camYaw, 20, dt); else if (a.moving) this.yaw = dampAngle(this.yaw, heading, 10, dt);
      if (this.running && this.speed > 1) { resting = false; this.stamina = Math.max(0, this.stamina - HUSBAND.staminaDrain * dt); if (!this.stamina) this.exhausted = true; }
      const was = Math.floor(this.paces); this.paces += (this.speed * dt) / (this.running ? 0.88 : 0.5);
      if (this.speed > 0.3 && Math.floor(this.paces) !== was) this.noise = HUSBAND.noise[this.running ? 'run' : this.creeping ? 'creep' : 'walk'];
    }
    if (resting) this.stamina = Math.min(100, this.stamina + HUSBAND.staminaRegen * dt * (this.speed < 0.2 ? 1.3 : 0.85));
    if (this.exhausted && this.stamina > 30) this.exhausted = false;
    this.body.speed = this.speed;
    return done;
  }

  get anim(): HaroldAnim {
    if (this.task) return this.task.kind === 'search' ? 'check' : 'look';
    const s = this.speed; return s > 2.7 ? 'chase' : s > 1.4 ? 'stomp' : s > 0.15 ? 'walk' : this.exhausted ? 'wheeze' : 'idle';
  }
}
