import { angleDiff, dist2D, HUSBAND, type ChoreId, type WifeConfig } from '../config';
import type { CollisionWorld } from '../physics/Collision';
import type { PlayerController } from '../player/PlayerController';
import type { Keys } from '../player/steer';
import type { Door } from '../world/Door';
import { CHORES, FRONT_DOOR, HIDE_SPOTS, ROOMS, roomAt, type HideSpot } from '../world/layout';
import { crosses, type NavGrid, type Pt } from './NavGrid';

/** What Dottie is allowed to know about the man looking for her. */
export interface Hunter { x: number; z: number; yaw: number; /** Radius of the sound he made this frame, 0 for none. */ noise: number; torch: boolean; searching: HideSpot | null }
export interface WifeEvents {
  begin(id: ChoreId): void;
  drop(): void;
  hide(s: HideSpot): void;
  leave(s: HideSpot): void;
  /** She noticed him. */
  fright(): void;
  /** A breath he might hear from inside a hiding place. */
  breath(): void;
  door(d: Door): void;
  /** Through the front door. */
  out(): void;
}
export type WifeMode = 'work' | 'hide' | 'flee' | 'exit';

const CONE = Math.cos((62 * Math.PI) / 180);

/**
 * Plays Dottie when the player is Harold. She holds the same keys a player would, so her speed, stamina and
 * hiding follow the player's own rules, and she only knows what she could see or hear.
 */
export class WifeAI {
  mode: WifeMode = 'work';
  /** He has her in plain view. */
  seen = false;
  yaw = 0;
  rng: () => number = Math.random;
  private held = new Set<string>();
  readonly keys: Keys = { down: (...c) => c.some((k) => this.held.has(k)), hit: () => false };
  private cfg!: WifeConfig;
  private path: Pt[] = []; private goal: Pt = { x: 0, z: 0 }; private repath = 0;
  private startle = 0; private heard = 0; private rushed = false; private lost = 99; private fumble = 0; private stuck = 0; private dodge = 0; private think = 0;
  private job: ChoreId | null = null; private spot: HideSpot | null = null; private lastSpot: HideSpot | null = null;
  private quiet = 0; private patience = 0; private breathT = 0; private bolting = -1; private asked: HideSpot | null = null;
  private scare = { x: 0, z: 0, t: 0 };
  /** Where she was when he last had her in view: the first place he will look. */
  private glimpse = { x: 0, z: 0, t: 0 };
  private behind: Door | null = null;

  constructor(private world: CollisionWorld, private nav: NavGrid, private doors: Door[], private body: PlayerController, private on: WifeEvents) {}

  reset(cfg: WifeConfig) {
    this.cfg = cfg; this.held.clear();
    Object.assign(this, { mode: 'work', seen: false, yaw: this.body.yaw, path: [], repath: 0, startle: 0, heard: 0, rushed: false, lost: 99, fumble: 0, stuck: 0, dodge: 0, think: 0, job: null, spot: null, lastSpot: null, quiet: 0, patience: 0, breathT: 1, bolting: -1, asked: null, behind: null });
    this.scare.t = this.glimpse.t = 0;
  }

  /** A sound of his other than footsteps. */
  hear(x: number, z: number, radius: number) { if (dist2D(x, z, this.body.x, this.body.z) < radius) { this.heard = 1.5; this.scare = { x, z, t: 12 }; } }

  /** `escape`: once her list is done she leaves for good. */
  update(dt: number, h: Hunter, dark: boolean, pending: ChoreId[], working: boolean, escape: boolean) {
    const p = this.body, d = dist2D(p.x, p.z, h.x, h.z), over = !pending.length;
    this.held.clear(); this.heard -= dt; this.scare.t -= dt;
    if (h.noise > 0 && d < h.noise * (roomAt(p.x, p.z) === roomAt(h.x, h.z) ? 1 : 0.85)) { this.heard = 1.2; this.rushed = h.noise > 8; }
    const clear = !p.hidden && this.world.clear(p.x, 1.35, p.z, h.x, 1.6, h.z);
    const facing = (ax: number, az: number, yaw: number, bx: number, bz: number) => ((bx - ax) * Math.sin(yaw) + (bz - az) * Math.cos(yaw)) / (Math.hypot(bx - ax, bz - az) || 1);
    const sees = clear && (d < 1.4 || (d < (dark && !h.torch ? 5 : 11) && facing(p.x, p.z, p.yaw, h.x, h.z) > -0.2));
    this.seen = clear && d < (dark ? 8 : 11) && facing(h.x, h.z, h.yaw, p.x, p.z) > CONE;
    this.lost = this.seen ? 0 : this.lost + dt; this.glimpse.t -= dt;
    if (this.seen) this.glimpse = { x: p.x, z: p.z, t: 15 };
    if (sees || this.heard > 0) this.scare = { x: h.x, z: h.z, t: 12 };
    if (p.hidden) { this.lieLow(dt, h, d, over && !escape); return; }

    const danger = sees ? (this.seen || d < 4 ? 2 : 1) : this.heard > 0 && d < this.cfg.nerve * (this.rushed ? 1.8 : 1) ? 1 : 0;
    this.startle = danger ? this.startle + dt * (danger === 2 && d < 3 ? 1.6 : 1) : Math.max(0, this.startle - dt * 0.5);
    if ((this.mode === 'work' || this.mode === 'exit') && this.startle > this.cfg.react && !(this.mode === 'exit' && this.nearerDoor(h))) {
      if (working) this.on.drop();
      this.on.fright(); this.job = null; this.startle = 0;
      if (danger === 2) this.run(h); else this.seekCover(h);
      return;
    }

    switch (this.mode) {
      case 'work': {
        if (working) return;
        if (over) { if (escape) { this.mode = 'exit'; this.path = []; this.repath = 0; } else this.seekCover(h); return; }
        if (!this.job || !pending.includes(this.job)) { this.job = this.choose(pending); this.repath = 0; }
        const c = CHORES[this.job];
        if (this.go(dt, { x: c.stand[0], z: c.stand[1] }, 0.3)) { const id = this.job; this.job = null; this.on.begin(id); }
        break;
      }
      case 'hide': {
        const s = this.spot!;
        if (this.seen && d < 7 && dist2D(p.x, p.z, s.stand[0], s.stand[1]) > 1) { this.run(h); break; }
        if (this.lost < 4 && !p.exhausted) this.held.add('ShiftLeft'); else if (d < 6) p.crouching = d > 2.5;
        if (this.go(dt, { x: s.stand[0], z: s.stand[1] }, 0.35)) { p.crouching = false; this.lastSpot = s; this.quiet = 0; this.patience = this.cfg.calm * (0.8 + this.rng() * 0.5); this.breathT = 0.8; this.bolting = -1; this.asked = null; this.on.hide(s); }
        break;
      }
      case 'flee': {
        p.crouching = false; if (!p.exhausted && (this.seen || d < 7)) this.held.add('ShiftLeft');
        if (this.lost > 1.1 && this.cover(h)) { this.seekCover(h); break; }
        if (this.lost > 6) { this.mode = 'work'; break; }
        this.think -= dt;
        if (this.think <= 0 ? this.brushes(this.path, h, Math.min(1.9, d * 0.85)) || !this.path.length : false) this.away(h);
        if (this.think <= 0) this.think = 0.4;
        if (this.go(dt, this.goal, 0.7)) this.away(h);
        break;
      }
      case 'exit':
        if (d < 7 && !p.exhausted) this.held.add('ShiftLeft');
        if (this.go(dt, FRONT_DOOR, 0.45)) this.on.out();
    }
    this.shutBehind(d, h);
  }

  private nearerDoor(h: Hunter) { const p = this.body; return dist2D(p.x, p.z, FRONT_DOOR.x, FRONT_DOOR.z) < dist2D(h.x, h.z, FRONT_DOOR.x, FRONT_DOOR.z); }
  private run(h: Hunter) { this.mode = 'flee'; this.think = 0.4; this.away(h); }

  /** Holding still in the dark, listening. */
  private lieLow(dt: number, h: Hunter, d: number, forGood: boolean) {
    const p = this.body, spot = p.hidden!;
    if (this.heard > 0 || d < 2) this.quiet = 0; else this.quiet += dt;
    if (d < 3.4 && (this.breathT -= dt) <= 0) { this.breathT = 2.6 + this.rng() * 2; if (this.rng() < this.cfg.breath) this.on.breath(); }
    // He is going through the cupboard next door: sit tight, or run for it?
    if (h.searching && h.searching !== spot && h.searching !== this.asked && d < 5) { this.asked = h.searching; if (this.rng() < this.cfg.bolt) this.bolting = 0.45; }
    if (!h.searching) this.asked = null;
    if (this.bolting > 0 && (this.bolting -= dt) <= 0 && h.searching !== spot) { this.on.leave(spot); this.on.fright(); this.lost = 0; this.run(h); return; }
    if (!forGood && this.quiet > this.patience) { this.on.leave(spot); this.mode = 'work'; this.startle = 0; this.job = null; }
  }

  /** The nearest job, unless he was just there. */
  private choose(ids: ChoreId[]): ChoreId {
    const p = this.body, s = this.scare;
    const cost = (id: ChoreId) => { const [x, z] = CHORES[id].stand; return dist2D(x, z, p.x, p.z) + (s.t > 0 && dist2D(x, z, s.x, s.z) < 5 ? 14 : 0) + (roomAt(x, z) === roomAt(p.x, p.z) ? -2 : 0) + this.rng() * 5; };
    return ids.map((id) => ({ id, c: cost(id) })).sort((a, b) => a.c - b.c)[0].id;
  }

  /** Somewhere to hide that she reaches before he does. */
  private cover(h: Hunter): HideSpot | null {
    const p = this.body;
    return HIDE_SPOTS.map((s) => { const [x, z] = s.stand, me = dist2D(x, z, p.x, p.z), him = dist2D(x, z, h.x, h.z); return { s, me, him, v: me + Math.max(0, 7 - him) * 1.6 + (this.glimpse.t > 0 ? Math.max(0, 8 - dist2D(x, z, this.glimpse.x, this.glimpse.z)) * 1.5 : 0) + (s === this.lastSpot ? 5 : 0) + this.rng() * 5 }; })
      .filter((e) => e.him > e.me * 0.9).sort((a, b) => a.v - b.v)[0]?.s ?? null;
  }
  private seekCover(h: Hunter) { const s = this.cover(h); if (!s) { this.run(h); return; } this.spot = s; this.mode = 'hide'; this.path = []; this.repath = 0; }

  /** Picks somewhere she reaches well before he does, by a route that does not brush past him. */
  private away(h: Hunter) {
    const p = this.body, gap = dist2D(p.x, p.z, h.x, h.z), mine = this.nav.distances(p.x, p.z), his = this.nav.distances(h.x, h.z);
    const pts = [...ROOMS.flatMap((r) => r.patrol), ...HIDE_SPOTS.map((s) => s.stand)].map(([x, z]) => { const me = mine(x, z); return { x, z, me, v: his(x, z) / HUSBAND.run - me / 3.9 + Math.min(me, 12) * 0.14 + this.rng() * 0.4 }; }).filter((q) => q.me > 2.5).sort((a, b) => b.v - a.v).slice(0, 8);
    let best: { q: Pt; l: Pt[]; v: number } | null = null;
    for (const q of pts) {
      if (best && best.v >= q.v) break; // sorted, so nothing further down can beat it
      const l = this.nav.path(p.x, p.z, q.x, q.z), v = q.v - (this.brushes(l, h, Math.min(1.9, gap * 0.85)) ? 12 : 0);
      if (l.length && (!best || v > best.v)) best = { q, l, v };
    }
    if (best) { this.goal = best.q; this.path = best.l; this.repath = 3; }
  }
  /** Does this route pass close to him? */
  private brushes(l: Pt[], h: Hunter, r: number) {
    let c: Pt = this.body, len = 0;
    for (const n of l) { const w = dist2D(c.x, c.z, n.x, n.z); for (let k = 0.3; k < w + 0.3; k += 0.3) { const t = Math.min(1, k / (w || 1)); if (len + k < 9 && dist2D(c.x + (n.x - c.x) * t, c.z + (n.z - c.z) * t, h.x, h.z) < r) return true; } len += w; c = n; }
    return false;
  }

  /** Walks toward a point, opening doors on the way. True once there. */
  private go(dt: number, to: Pt, reach: number): boolean {
    const p = this.body;
    if (dist2D(p.x, p.z, to.x, to.z) < reach) return true;
    if ((this.repath -= dt) <= 0 || !this.path.length) { this.repath = 1.2; this.path = this.nav.path(p.x, p.z, to.x, to.z); this.goal = to; }
    while (this.path.length > 1 && dist2D(this.path[0].x, this.path[0].z, p.x, p.z) < 0.2) this.path.shift();
    const n = this.path.length === 1 ? to : this.path[0] ?? to;
    this.yaw = Math.atan2(n.x - p.x, n.z - p.z);
    const q = this.doors.find((e) => dist2D(e.x, e.z, p.x, p.z) < 1.05 && e.amount < 0.7);
    if (q && crosses(p, this.path, q)) {
      if (!q.open && (this.fumble += dt) > (this.mode === 'flee' ? 0.1 : 0.25)) { q.set(true); this.fumble = 0; this.behind = q; this.on.door(q); }
      if (q.amount < 0.55) return false;
    } else this.fumble = 0;
    // Wedged on a corner: sidestep, then look for a new way round.
    if (p.speed < 0.25 && Math.abs(angleDiff(p.yaw, this.yaw)) < 1) { if ((this.stuck += dt) > 0.6) { this.stuck = 0; this.dodge = 0.35; this.repath = 0; } } else this.stuck = 0;
    if (this.dodge > 0) { this.dodge -= dt; this.yaw += 1.2; }
    this.held.add('KeyW');
    return false;
  }

  private shutBehind(d: number, h: { x: number; z: number }) {
    const q = this.behind; if (!q) return;
    const p = this.body, gap = dist2D(q.x, q.z, p.x, p.z);
    if (gap > 2.5) { this.behind = null; return; }
    if (gap < 0.75 || dist2D(q.x, q.z, h.x, h.z) < 0.75 || crosses(p, this.path, q) || d < 2) return;
    this.behind = null; if (this.mode !== 'work' && q.open && this.rng() < this.cfg.slam) { q.set(false); this.on.door(q); }
  }
}
