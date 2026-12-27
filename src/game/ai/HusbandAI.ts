import { angleDiff, clamp, damp, dampAngle, dist2D, type DayConfig, type RoomId } from '../config';
import type { AIState } from '../../store/gameStore';
import type { CollisionWorld } from '../physics/Collision';
import type { Door } from '../world/Door';
import { HIDE_SPOTS, RECLINER, ROOMS, roomAt, roomById, type HideSpot } from '../world/layout';
import type { HaroldAnim } from '../characters/Harold';
import type { NavGrid, Pt } from './NavGrid';

/** Where he plants himself to look inside: a step back, so the peeking camera sees his face. */
const peer = (s: HideSpot, kind: 'look' | 'check' = 'check') => ({ x: s.stand[0] + Math.sin(s.yaw) * 0.4, z: s.stand[1] + Math.cos(s.yaw) * 0.4, kind, spot: s });

/** What Harold is allowed to know about the player. */
export interface Target { x: number; z: number; crouching: boolean; hidden: HideSpot | null; holdingBreath: boolean; speed: number }
export interface AIEvents {
  bark(kind: 'chase' | 'lost' | 'noise' | 'chore' | 'check' | 'clear' | 'wake' | 'giveup' | 'wheeze'): void;
  caught(): void;
  door(d: Door): void;
  /** Label of an unfinished chore he would notice in this room. */
  undoneIn(room: RoomId): string | null;
  inspecting(on: boolean): void;
}

type Stop = Pt & { kind: 'look' | 'check'; spot?: HideSpot };
const FOV = Math.cos((62 * Math.PI) / 180);
const CATCH = 0.82;
/** Reach once he can get no closer, e.g. leaning over the coffee table. */
const LUNGE = 1.25;
const SPRINT = 5.5;
const ROUTE: RoomId[] = ['den', 'hall', 'living', 'kitchen', 'hall', 'bathroom', 'bedroom', 'laundry'];

/**
 * Finite state machine: idle -> patrol -> investigate -> suspicious -> chase -> attack.
 * He only ever moves along nav paths at a finite speed, so he can never teleport.
 */
export class HusbandAI {
  x = 0; z = 0; yaw = 0; speed = 0;
  state: AIState = 'idle';
  suspicion = 0;
  anim: HaroldAnim = 'sit';
  /** 0..1 blend of him being down in the recliner. */
  seated = 1;
  sees = false;
  private cfg!: DayConfig['husband'];
  private path: Pt[] = [];
  private timer = 0;
  private repath = 0;
  private route = 0;
  private stops: Stop[] = [];
  private stop: Stop | null = null;
  private known: Pt = { x: 0, z: 0 };
  private unseen = 99;
  private windup = 0;
  private sawHide: HideSpot | null = null;
  private calm = 0;
  private choreCd = 0;
  private ignored: (Pt & { t: number })[] = [];
  private lookYaw = 0;
  private goal: Pt = { x: 0, z: 0 };
  private goalIsRecliner = false;
  private breathFail = 0;
  private fumble = 0;
  /** Seconds of sprinting since his last breather. */
  private winded = 0;
  rng: () => number = Math.random;

  constructor(private world: CollisionWorld, private nav: NavGrid, private doors: Door[], private on: AIEvents) {}

  reset(cfg: DayConfig['husband']) {
    this.cfg = cfg;
    [this.x, this.z] = RECLINER.seat; this.yaw = RECLINER.yaw;
    Object.assign(this, { speed: 0, state: 'idle', suspicion: 0, anim: 'sit', seated: 1, sees: false, path: [], timer: cfg.firstIdle, route: 0, stops: [], stop: null, unseen: 99, windup: 0, sawHide: null, calm: 0, choreCd: 0, ignored: [], goalIsRecliner: true, breathFail: 0, fumble: 0, winded: 0 });
  }

  // ------------------------------------------------------------- senses
  /** 0 = cannot see her, otherwise how clearly (closer is clearer). */
  private look(p: Target, dark: boolean): number {
    if (p.hidden) return 0;
    const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
    const range = this.cfg.sight * (p.crouching ? 0.72 : 1) * (dark ? 0.82 : 1) * (this.state === 'chase' ? 1.4 : 1);
    if (d > range) return 0;
    const facing = d < 0.01 ? 1 : (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / d;
    const touching = d < (p.crouching ? 0.6 : 1.25);
    if (!touching && facing < (this.state === 'chase' ? -0.2 : FOV)) return 0;
    const eye = this.seated > 0.5 ? 1.25 : 1.7, top = p.crouching ? 0.85 : 1.45;
    if (!this.world.clear(this.x, eye, this.z, p.x, top, p.z) && !this.world.clear(this.x, eye, this.z, p.x, top * 0.6, p.z)) return 0;
    return clamp(1 - d / range, 0.05, 1);
  }

  hear(x: number, z: number, radius: number, repeat = false) {
    if (this.state === 'chase' || this.state === 'attack' || radius <= 0) return;
    const d = dist2D(x, z, this.x, this.z);
    let r = radius * this.cfg.hearing;
    if (roomAt(x, z) !== roomAt(this.x, this.z)) r *= 0.85;
    if (this.state === 'idle') r *= 0.65; // the TV is loud
    if (d > r) return;
    if (this.ignored.some((i) => i.t > 0 && dist2D(i.x, i.z, x, z) < 2)) return;
    this.suspicion = Math.max(this.suspicion, Math.min(72, this.suspicion + 6 + 16 * (1 - d / r)));
    const target = { x: x + (this.rng() - 0.5) * 1.2, z: z + (this.rng() - 0.5) * 1.2 };
    if (this.state === 'investigate' && dist2D(this.goal.x, this.goal.z, x, z) < 2) { this.calm = 3; return; }
    if (this.state === 'suspicious' && this.stop?.kind === 'check') return;
    if (this.state !== 'investigate') this.on.bark(this.state === 'idle' ? 'wake' : 'noise');
    if (repeat) this.ignored.push({ x, z, t: 16 });
    this.state = 'investigate'; this.timer = 0; this.stops = []; this.stop = null; this.calm = 3; this.on.inspecting(false);
    this.go(target);
  }

  /** Call when she ducks into a hiding place. If he was watching, it does not count. */
  playerHid(spot: HideSpot) {
    if (this.state === 'chase' && this.unseen < 0.7) this.sawHide = spot;
    else if (this.state === 'chase') this.known = { x: spot.stand[0], z: spot.stand[1] };
    else if (this.sees && this.suspicion > 45) { this.spot({ x: spot.stand[0], z: spot.stand[1] }); this.sawHide = spot; }
  }

  // ------------------------------------------------------------- movement
  private go(p: Pt) { this.goal = p; this.goalIsRecliner = false; this.path = this.nav.path(this.x, this.z, p.x, p.z); }

  /** Walk the current path. Returns true once there. */
  private walk(dt: number, max: number): boolean {
    if (this.seated > 0) { this.stand(dt); return false; }
    const n = this.path[0];
    if (!n) { this.speed = damp(this.speed, 0, 12, dt); return true; }
    const dx = n.x - this.x, dz = n.z - this.z, d = Math.hypot(dx, dz);
    const want = Math.atan2(dx, dz), off = Math.abs(angleDiff(this.yaw, want));
    this.yaw = dampAngle(this.yaw, want, this.state === 'chase' ? 11 : 7, dt);
    let target = max * (off > 1.2 ? 0.35 : 1);
    const door = this.doors.find((q) => dist2D(q.x, q.z, this.x, this.z) < 1.05 && q.amount < 0.7);
    if (door && this.crosses(door)) {
      // Shutting a door in his face buys time: he has to find the handle first.
      if (!door.open && (this.fumble += dt) > (this.state === 'chase' ? 0.8 : 0.3)) { door.set(true); this.fumble = 0; this.on.door(door); }
      if (door.amount < 0.55) target = 0;
    } else this.fumble = 0;
    this.speed = target === 0 ? 0 : damp(this.speed, target, 8, dt);
    const step = Math.min(d, this.speed * dt);
    if (d > 1e-4) { this.x += (dx / d) * step; this.z += (dz / d) * step; }
    if (d - step < 0.08) this.path.shift();
    return !this.path.length;
  }
  /** Does the next leg of the path go through this door? */
  private crosses(q: Door) {
    let a: Pt = this;
    for (const n of this.path.slice(0, 3)) {
      const h = q.def.wall === 'h', u0 = h ? a.z - q.z : a.x - q.x, u1 = h ? n.z - q.z : n.x - q.x;
      if (u0 * u1 <= 0 && u0 !== u1) { const t = u0 / (u0 - u1), v = h ? a.x + (n.x - a.x) * t - q.x : a.z + (n.z - a.z) * t - q.z; if (Math.abs(v) < q.def.w / 2 + 0.1) return true; }
      a = n;
    }
    return false;
  }
  private stand(dt: number) { this.slide(dt, 0); }
  private slide(dt: number, to: 0 | 1) {
    this.speed = 0;
    this.seated = clamp(this.seated + (to ? 1 : -1) * dt * 1.6, 0, 1);
    const k = this.seated * this.seated * (3 - 2 * this.seated), { seat, front } = RECLINER;
    this.x = front[0] + (seat[0] - front[0]) * k; this.z = front[1] + (seat[1] - front[1]) * k;
    this.yaw = dampAngle(this.yaw, RECLINER.yaw, 8, dt);
  }

  // ------------------------------------------------------------- decisions
  private pickPatrol(p: Target) {
    const c = this.cfg, r = this.rng;
    this.state = 'patrol'; this.timer = 0; this.stop = null;
    if (r() < c.idleChance && this.route > 2) { this.go({ x: RECLINER.front[0], z: RECLINER.front[1] }); this.goalIsRecliner = true; this.route = 0; return; }
    let room: RoomId;
    if (r() < c.hunch) room = roomAt(p.x, p.z).id;
    else if (r() < c.randomness) { const here = roomAt(this.x, this.z).id, pool = ROOMS.filter((q) => q.id !== here && q.id !== 'hall'); room = pool[Math.floor(r() * pool.length)].id; }
    else room = ROUTE[this.route % ROUTE.length];
    this.route++;
    const pts = roomById(room).patrol, [x, z] = pts[Math.floor(r() * pts.length)];
    this.go({ x, z });
  }

  private startSearch(center: Pt, eager: number) {
    this.state = 'suspicious'; this.stop = null; this.timer = 0;
    const here = roomAt(center.x, center.z), spots = HIDE_SPOTS
      .map((s) => ({ s, d: dist2D(s.stand[0], s.stand[1], center.x, center.z) + (s.room === here.id ? 0 : 3) })).filter((e) => e.d < 8).sort((a, b) => a.d - b.d);
    const stops: Stop[] = [];
    for (const { s } of spots) if (stops.length < 3 && this.rng() < this.cfg.checkHide * eager) stops.push(peer(s));
    const near = ROOMS.flatMap((q) => q.patrol.map(([x, z]) => ({ x, z, kind: 'look' as const }))).filter((q) => dist2D(q.x, q.z, center.x, center.z) < 7).sort(() => this.rng() - 0.5).slice(0, 2);
    this.stops = [{ ...center, kind: 'look' }, ...stops, ...near];
  }

  private spot(p: Pt) {
    this.state = 'chase'; this.suspicion = 100; this.unseen = 0; this.windup = 0.9; this.winded = 0; this.sawHide = null; this.repath = 0;
    this.known = { x: p.x, z: p.z }; this.stops = []; this.stop = null; this.on.inspecting(false); this.on.bark('chase');
  }

  update(dt: number, p: Target, dark: boolean) {
    if (this.state === 'attack') { this.speed = 0; return; }
    for (const i of this.ignored) i.t -= dt;
    if (this.ignored.length > 6) this.ignored = this.ignored.filter((i) => i.t > 0);
    this.choreCd -= dt;

    const clarity = this.look(p, dark);
    this.sees = clarity > 0;
    if (this.state !== 'chase') {
      if (this.sees) {
        const asleep = this.state === 'idle' && this.seated > 0.5 ? 0.45 : 1;
        this.suspicion += (34 + 190 * clarity * clarity) * this.cfg.detect * (p.crouching ? 0.6 : 1) * asleep * dt;
        this.calm = 1.6; this.known = { x: p.x, z: p.z };
        if (this.suspicion >= 100) this.spot(p);
        else if (this.suspicion > 42 && (this.state === 'patrol' || this.state === 'idle')) { this.on.bark('noise'); this.state = 'investigate'; this.timer = 0; this.go(this.known); }
      } else { this.calm -= dt; if (this.calm <= 0) this.suspicion = Math.max(this.state === 'suspicious' ? 25 : 0, this.suspicion - 9 * dt); }
    }

    switch (this.state) {
      case 'idle': {
        this.slide(dt, 1); this.anim = 'sit';
        this.timer -= dt;
        if (this.timer <= 0) { this.on.bark('wake'); this.pickPatrol(p); }
        break;
      }
      case 'patrol': {
        if (!this.walk(dt, this.cfg.patrolSpeed)) { this.anim = 'walk'; break; }
        if (this.goalIsRecliner) { this.state = 'idle'; this.timer = 9 + this.rng() * 7; this.goalIsRecliner = false; break; }
        this.anim = 'look';
        if (this.timer === 0) {
          this.lookYaw = this.yaw;
          const room = roomAt(this.x, this.z), undone = this.choreCd <= 0 ? this.on.undoneIn(room.id) : null;
          if (undone) { this.choreCd = 34; this.suspicion = Math.max(this.suspicion, 40); this.on.bark('chore'); this.startSearch({ x: this.x, z: this.z }, 0.5); break; }
          const s = HIDE_SPOTS.filter((h) => h.room === room.id);
          if (s.length && this.rng() < this.cfg.patrolCheck) { const h = s[Math.floor(this.rng() * s.length)]; this.state = 'suspicious'; this.stops = [peer(h)]; break; }
        }
        this.timer += dt; this.yaw = this.lookYaw + Math.sin(this.timer * 1.9) * 0.9;
        if (this.timer > 1.9) this.pickPatrol(p);
        break;
      }
      case 'investigate': {
        if (!this.walk(dt, this.cfg.searchSpeed)) { this.anim = 'stomp'; break; }
        if (this.timer === 0) this.lookYaw = this.yaw;
        this.timer += dt; this.anim = 'look'; this.yaw = this.lookYaw + Math.sin(this.timer * 2.4) * 1.3;
        if (this.timer > 2.1) { if (this.suspicion > 30) this.startSearch({ x: this.x, z: this.z }, 0.6); else { this.on.bark('clear'); this.pickPatrol(p); } }
        break;
      }
      case 'suspicious': this.search(dt, p); break;
      case 'chase': this.chase(dt, p); break;
    }
  }

  /** The hiding place he has his head in right now. */
  get checking(): HideSpot | null { return this.anim === 'check' ? this.stop?.spot ?? null : null; }
  get wheezing() { return this.state === 'chase' && this.winded > SPRINT; }

  private search(dt: number, p: Target) {
    if (!this.stop) {
      this.stop = this.stops.shift() ?? null; this.timer = 0; this.breathFail = 0;
      if (!this.stop) { this.on.bark('giveup'); this.suspicion = Math.min(this.suspicion, 15); this.pickPatrol(p); return; }
      this.go(this.stop);
    }
    const s = this.stop;
    if (!this.walk(dt, this.cfg.searchSpeed)) { this.anim = 'stomp'; return; }
    if (this.timer === 0) { this.lookYaw = this.yaw; if (s.kind === 'check') this.on.bark('check'); }
    this.timer += dt;
    if (s.kind === 'look') {
      this.anim = 'look'; this.yaw = this.lookYaw + Math.sin(this.timer * 2.2) * 1.4;
      if (this.timer > 1.7) this.stop = null;
      return;
    }
    this.anim = 'check'; this.yaw = dampAngle(this.yaw, s.spot!.yaw + Math.PI, 9, dt);
    const inside = p.hidden === s.spot;
    this.on.inspecting(inside);
    // Half a second of grace to grab a breath, then any gasp gives her away.
    if (inside && this.timer > 0.75 && !p.holdingBreath) { this.breathFail += dt; if (this.breathFail > 0.12) { this.attack(); return; } }
    if (this.timer > 2.7) { this.on.inspecting(false); if (inside) this.ignored.push({ x: this.x, z: this.z, t: 8 }); this.stop = null; this.on.bark('clear'); }
  }

  private chase(dt: number, p: Target) {
    if (this.windup > 0) {
      this.windup -= dt; this.anim = 'gasp'; this.speed = 0;
      if (this.seated > 0) this.stand(dt); else this.yaw = dampAngle(this.yaw, Math.atan2(p.x - this.x, p.z - this.z), 10, dt);
      return;
    }
    if (this.sees) this.unseen = 0; else this.unseen += dt;
    // Bad knees: after a long sprint he has to slow down and wheeze, which is her chance to get away.
    const before = this.winded; this.winded += dt;
    if (before < SPRINT && this.winded >= SPRINT) this.on.bark('wheeze');
    if (this.winded > SPRINT + 2.4) this.winded = 0;
    const wheezing = this.winded > SPRINT, pace = this.cfg.chaseSpeed * (wheezing ? 0.5 : 1);
    this.anim = wheezing ? (this.speed < 0.2 ? 'wheeze' : 'stomp') : 'chase';
    if (this.sawHide) {
      if (p.hidden !== this.sawHide) { this.sawHide = null; this.known = { x: p.x, z: p.z }; }
      else {
        if ((this.repath -= dt) <= 0) { this.repath = 0.6; this.go({ x: this.sawHide.stand[0], z: this.sawHide.stand[1] }); }
        if (this.walk(dt, pace)) this.attack();
        return;
      }
    }
    // A moment of momentum: he keeps heading the right way just after losing sight of her.
    if (this.sees || (this.unseen < 0.9 && !p.hidden)) this.known = { x: p.x, z: p.z };
    if ((this.repath -= dt) <= 0) { this.repath = 0.22; this.go(this.known); }
    const there = this.walk(dt, pace);
    if (!p.hidden && dist2D(this.x, this.z, p.x, p.z) < (there && p.speed < 0.5 ? LUNGE : CATCH) && this.world.clear(this.x, 1, this.z, p.x, 0.95, p.z)) { this.attack(); return; }
    this.suspicion = clamp(100 - this.unseen * 7, 55, 100);
    if (!this.sees && (there || this.unseen > 9)) { this.on.bark('lost'); this.startSearch({ x: this.x, z: this.z }, 1.2); }
  }

  private attack() { this.state = 'attack'; this.speed = 0; this.on.inspecting(false); this.on.caught(); }
}
