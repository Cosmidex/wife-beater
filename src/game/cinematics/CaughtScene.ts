import { clamp } from '../config';

/** Moments a blow lands, in seconds. Each falls inside a cut to black: it is heard, never seen. */
const BLOWS = [1.22, 2.22, 2.95];

/**
 * What happens when he catches her. Played straight: he swings, the screen cuts to black, and the next
 * thing we see is her on the floor. No contact, no injuries and no jokes are ever shown.
 */
export class CaughtScene {
  static readonly LENGTH = 6.6;
  t = 0;
  active = false;
  start() { this.t = 0; this.active = true; }
  stop() { this.active = false; }
  /** Returns true on the frame a blow lands. */
  update(dt: number) { const was = this.t; this.t += dt; return BLOWS.some((b) => was < b && this.t >= b); }
  /** She is on the floor from the first blow on. */
  get down() { return this.t > BLOWS[0]; }
  get swinging() { return this.t > 0.7 && this.t < 3.3; }
  /** He has had enough and walks off. */
  get over() { return this.t >= 3.3; }
  /** 1 = picture, 0 = black. Cuts are hard going in; the last one opens slowly. */
  get picture() { const t = this.t; return t < 1.17 ? 1 : t < 1.6 ? 0 : t < 2.17 ? 1 : clamp((t - 3.9) / 1.4, 0, 1); }
}
