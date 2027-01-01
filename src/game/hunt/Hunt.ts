import * as THREE from 'three';
import { patch, useGame, type ChoreView, type Settings } from '../../store/gameStore';
import { WifeAI } from '../ai/WifeAI';
import { clamp, DAYS, dist2D, HUNT_STRETCH, HUSBAND, PLAYER, WIFE, type ChoreId } from '../config';
import type { Game } from '../Game';
import { HusbandController } from '../player/HusbandController';
import { nearest } from '../player/nearest';
import { CHORES, HIDE_SPOTS, RECLINER, ROOMS, roomAt, type HideSpot, type LoopSound } from '../world/layout';

const SOUNDS: Record<LoopSound, string> = { water: 'Running water', broom: 'A broom on the boards', mop: 'A mop slapping tiles', cloth: 'Something rustling', squeak: 'Squeaking glass', sizzle: 'Something sizzling', vacuum: 'The vacuum cleaner', steam: 'An iron hissing', clink: 'China clinking', none: 'Somebody working' };
/** Arm's length, and a longer lunge when she has nowhere left to go. */
const GRAB = 0.9, LUNGE = 1.15;

/** The game from the other side: the player is Harold, looking in on the chores and looking for Dottie. */
export class Hunt {
  readonly him: HusbandController;
  readonly her: WifeAI;
  /** What he found the last time he looked at each chore. */
  private seen = new Map<ChoreId, 'done' | 'undone'>(); private paid = new Set<ChoreId>();
  private finished = new Map<ChoreId, number>();
  private sound = { x: 0, z: 0, t: 0, loud: 0 };
  private callT = 0; private chase = 0; private hideT = 0; private workT = 0; private stretch = false; private plank = -1;
  private v = new THREE.Vector3(); private w = new THREE.Vector3();

  constructor(private g: Game) {
    this.him = new HusbandController(g.ai, g.harold, g.house.world);
    const p = g.player;
    this.her = new WifeAI(g.house.world, g.nav, g.house.doors, p, {
      begin: (id) => { const c = CHORES[id]; g.chores.begin(id); p.anchor = { x: c.stand[0], z: c.stand[1], yaw: c.yaw }; p.crouching = false; this.workT = 0; },
      drop: () => { g.chores.cancel(); p.anchor = null; },
      hide: (s) => { p.hidden = s; [p.x, p.z] = s.stand; p.vx = p.vz = 0; p.yaw = s.yaw + Math.PI; p.model.act('climb'); this.hideT = 0; g.ruffle(s); g.audio.hide(this.vol(9), this.pan()); this.noise(5, 'A door clicking shut'); },
      leave: (s) => { g.ruffle(s); p.hidden = null; [p.x, p.z] = s.stand; p.yaw = s.yaw; g.house.world.resolve(p, PLAYER.radius); g.audio.hide(this.vol(9), this.pan()); this.noise(5, 'Something creaking open'); },
      fright: () => { g.audio.gasp(this.vol(10), this.pan()); this.noise(7, 'A gasp'); },
      breath: () => { g.audio.gasp(0.55 * this.vol(6), this.pan()); this.noise(4, 'Somebody breathing'); },
      door: (d) => { g.audio.door(d.open, this.vol(13), this.pan()); this.noise(9, 'A door'); },
      out: () => { p.model.rig.root.visible = false; this.end(false, 'Her list was done, and so was she. She walked out of the front door with one suitcase.'); },
    });
  }

  reset() {
    const g = this.g, [x, z] = RECLINER.front;
    g.ai.driven = true; Object.assign(g.ai, { seated: 0, state: 'patrol', suspicion: 0 });
    this.him.reset(x, z, Math.PI);
    const far = ROOMS.flatMap((r) => r.patrol).filter(([a, b]) => dist2D(a, b, x, z) > 9), [px, pz] = far[Math.floor(Math.random() * far.length)]; g.player.reset(px, pz, Math.random() * 6);
    this.her.reset(WIFE[g.cfg.day - 1]); this.seen.clear(); this.paid.clear(); this.finished.clear();
    Object.assign(this, { callT: 0, chase: 0, hideT: 0, workT: 0, stretch: false, plank: -1 }); this.sound.t = 0;
    patch({ chores: this.view(), objective: 'Find Dottie' });
  }
  private view(): ChoreView[] { return this.g.chores.view().map((c) => { const s = this.seen.get(c.id); return { ...c, done: s === 'done', checked: s ?? 'unknown' }; }); }

  // ------------------------------------------------------------- hearing
  private get gap() { const p = this.g.player; return dist2D(p.x, p.z, this.him.x, this.him.z); }
  private vol(range = 12) { return clamp(1 - this.gap / range, 0, 1) ** 1.4; }
  private pan() { return this.g.panTo(this.him, this.g.player); }
  /** She made a sound. If it carries to him, show what and where. */
  private noise(radius: number, what: string) {
    const p = this.g.player, d = this.gap, r = radius * (roomAt(p.x, p.z) === roomAt(this.him.x, this.him.z) ? 1 : 0.75); if (d > r) return;
    const loud = clamp(1.1 - d / r, 0.25, 1); if (this.sound.t > 0.5 && loud < this.sound.loud * 0.6) return;
    this.sound = { x: p.x, z: p.z, t: 1.5, loud }; patch({ sound: what });
  }

  // ------------------------------------------------------------- one frame
  step(dt: number, set: Settings) {
    const { g, him, her } = this, { player: p, input, chores, house } = g, dark = house.power < 0.5;
    g.elapsed += dt; g.timeLeft -= dt; this.callT -= dt; him.first = set.view === 'first';
    this.interact(); this.barge();
    const task = him.update(dt, input, g.camera.yaw);
    if (task?.kind === 'search') { if (p.hidden === task.spot) { this.found(); return; } g.bark('clear'); }
    else if (task) this.report(task.id);

    her.update(dt, { x: him.x, z: him.z, yaw: him.yaw, noise: him.noise, torch: dark, searching: him.searching }, dark, chores.pending, !!chores.active, g.cfg.escape);
    if (useGame.getState().phase !== 'playing') return; // she got out
    p.update(dt, her.keys, her.yaw);
    const done = chores.update(dt, g.t, false, him);
    chores.mark((id) => this.seen.get(id) !== 'done');
    g.audio.place(this.vol(11), this.pan()); g.audio.work(chores.active?.sound ?? null);
    if (chores.active && (this.workT -= dt) <= 0) { this.workT = 0.8; this.noise(3 + chores.active.noise * 1.2, SOUNDS[chores.active.sound]); }
    if (done) { p.anchor = null; this.finished.set(done.id, g.elapsed); if (done.id === 'washer') g.washerT = 14; if (chores.allDone) this.lastStretch(); }
    g.washerNoise(dt); g.hazards(dt); this.planks();

    const d = this.gap;
    if (!p.hidden && d < (p.speed < 0.5 ? LUNGE : GRAB) && house.world.clear(him.x, 1, him.z, p.x, 0.95, p.z)) { this.found(); return; }

    // The chase: music and barks while she runs from him in plain view.
    const was = this.chase; this.chase = her.mode === 'flee' && her.seen ? 2.2 : this.chase - dt;
    if (was <= 0 && this.chase > 0) g.bark('chase'); else if (was > 0 && this.chase <= 0) g.bark('lost');
    g.audio.chasing = this.chase > 0; g.audio.intensity = Math.max(this.chase > 0 ? 0.7 : 0.15, this.stretch ? 0.45 : 0); g.danger = 0; g.camera.shake = 0;
    g.ai.suspicion = this.chase > 0 ? 120 : 0;

    p.model.look = !p.hidden && d < 9 && her.mode !== 'work' ? g.harold.rig.bone('head').getWorldPosition(this.v) : null;
    g.harold.look = this.chase > 0 ? p.model.rig.bone('head').getWorldPosition(this.w) : null;
    const scared = her.mode === 'flee' ? 1 : her.mode === 'hide' ? 0.6 : 0, act = chores.active?.anim ?? null;
    if (p.animate(dt, g.t, act, 1, scared)) { const f = roomAt(p.x, p.z).floor; g.audio.step(p.running ? 'run' : p.crouching ? 'crouch' : 'walk', f === 'checker' || f === 'tile' || f === 'slate', this.vol(10), this.pan()); }
    if (p.trod && !p.crouching) this.noise(PLAYER.noise[p.running ? 'run' : 'walk'] * 1.35, p.running ? 'Running feet' : 'Footsteps');
    this.hideT += dt; p.model.rig.root.visible = !p.hidden || this.hideT < 0.55;
    if (act) g.workFx(dt, act, false);
    const spot = him.searching; if (spot) house.cupboards[spot.id]?.hold(0.25);
    g.animateHarold(dt, him.anim);
    g.camera.follow(dt, g.t, him);

    g.fadeText(dt); this.sound.t -= dt; if (this.sound.t <= 0) patch({ sound: '' });
    patch({ timeLeft: Math.max(0, Math.ceil(g.timeLeft)), stamina: Math.round(him.stamina), exhausted: him.exhausted, room: roomAt(him.x, him.z).name, heard: Math.round(clamp(this.sound.t, 0, 1) * this.sound.loud * 20) / 20, creeping: him.creeping, working: him.task ? Math.round((1 - him.task.t / HUSBAND[him.task.kind]) * 100) : -1 });
    g.point(him, this.sound);

    if (g.timeLeft <= 0) {
      this.end(false, chores.allDone ? 'Every chore was done, and you never found her.' : 'The clock ran out, and you never found her.');
    }
  }

  private lastStretch() {
    const g = this.g; this.stretch = true;
    if (g.cfg.escape) { g.timeLeft = Math.max(g.timeLeft, 30); patch({ objective: 'Stop her at the front door' }); g.toast('Every chore is done. She is making for the front door.'); }
    else { g.timeLeft = Math.min(g.timeLeft, HUNT_STRETCH); patch({ objective: 'She is hiding. Search the house' }); g.toast('Every chore is done. Now she only has to stay hidden.'); }
  }

  /** Squeaky boards give both of them away. */
  private planks() {
    const { g, him } = this; if (!g.cfg.squeaky) return;
    const p = g.player, i = p.hidden ? -1 : g.plankAt(p);
    if (i >= 0 && i !== g.onPlank && !p.crouching && p.speed > 0.3) { g.audio.squeak(this.vol(), this.pan()); this.noise(10, 'A floorboard'); }
    g.onPlank = i;
    const h = g.plankAt(him); if (h >= 0 && h !== this.plank && !him.creeping && him.speed > 0.3) { g.audio.squeak(1); this.her.hear(him.x, him.z, 7.5); }
    this.plank = h;
  }

  // ------------------------------------------------------------- what he can do
  /** At a run he does not stop for doors. */
  private barge() {
    const { g, him } = this, { input } = g; if (him.task || him.exhausted || !input.down('ShiftLeft', 'ShiftRight') || !g.player.wantsMove(input)) return;
    for (const q of g.house.doors) if (!q.open && dist2D(q.x, q.z, him.x, him.z) < 0.85 && (q.x - him.x) * Math.sin(him.yaw) + (q.z - him.z) * Math.cos(him.yaw) > 0) { q.set(true); g.audio.door(true); this.her.hear(q.x, q.z, 9); }
  }

  private interact() {
    const { g, him, her } = this, { input, house, chores } = g, e = input.hit('KeyE');
    if (input.hit('Space') && this.callT <= 0 && !him.task) {
      this.callT = HUSBAND.call; g.bark('lost'); her.hear(him.x, him.z, 10);
      if (g.player.hidden && this.gap < 8 && Math.random() < WIFE[g.cfg.day - 1].breath) { g.audio.gasp(0.7 * this.vol(10), this.pan()); this.noise(9, 'A gasp'); }
    }
    if (him.task) { patch({ prompt: '', hint: '' }); return; }
    const near = nearest(him, g.camera.yaw), open = ([x, z]: [number, number]) => house.world.clear(him.x, 0.35, him.z, x, 0.35, z);
    const face = (x: number, z: number) => Math.atan2(x - him.x, z - him.z);
    for (const s of HIDE_SPOTS) if (open(s.stand)) near.add(s.stand[0], s.stand[1], 1.3, 0, `Press E to look ${s.view === 'under' ? 'under' : s.view === 'curtain' ? 'behind' : 'in'} ${s.name}`, () => this.search(s), s.cam[0], s.cam[2]);
    for (const c of chores.view()) { const q = CHORES[c.id]; if (this.seen.get(c.id) !== 'done' && chores.active?.id !== c.id && open(q.stand)) near.add(q.stand[0], q.stand[1], 1.35, 0.05, `Press E to check: ${q.label.toLowerCase()}`, () => { him.task = { kind: 'inspect', id: c.id, t: HUSBAND.inspect, yaw: face(q.marker[0], q.marker[2]) }; }, q.marker[0], q.marker[2]); }
    for (const q of house.doors) if (!(q.open && (dist2D(q.x, q.z, him.x, him.z) < 0.55 || dist2D(q.x, q.z, g.player.x, g.player.z) < 0.55))) near.add(q.x, q.z, 1.35, q.open ? 0.45 : 0.1, `Press E to ${q.open ? 'close' : 'open'} the door`, () => { q.set(!q.open); g.audio.door(q.open, him.creeping ? 0.35 : 1); her.hear(q.x, q.z, him.creeping ? 1.5 : 6); });
    patch({ prompt: near.best?.text ?? '', hint: '' });
    if (e) near.best?.run();
  }
  private search(s: HideSpot) {
    const { g, him } = this; him.task = { kind: 'search', spot: s, t: HUSBAND.search, yaw: s.yaw + Math.PI };
    g.ruffle(s); g.audio.hide(); g.bark('check'); this.her.hear(him.x, him.z, 5);
  }

  /** What the chore tells him. A fresh one is a trail. */
  private report(id: ChoreId) {
    const { g } = this, c = CHORES[id], k = g.chores.progressOf(id), her = roomAt(g.player.x, g.player.z), here = her.id === c.room;
    if (g.chores.isDone(id)) {
      this.seen.set(id, 'done'); if (!this.paid.has(id)) { this.paid.add(id); g.award(50); }
      const age = g.elapsed - (this.finished.get(id) ?? -99);
      g.toast(age < 16 ? (here ? `${c.label}: done just now. She is still in this room.` : `${c.label}: done just now. She went toward the ${her.name.toLowerCase()}.`) : age < 50 ? `${c.label}: done, not long ago.` : `${c.label}: done a while ago.`);
    } else { this.seen.set(id, 'undone'); g.toast(k > 0.05 ? `${c.label}: half done. She left in a hurry.` : `${c.label}: not done. She has to come back here.`); }
    patch({ chores: this.view() });
  }
  /** Muddy boots: a chore he had ticked off is undone again. */
  forget(id: ChoreId) { this.seen.delete(id); this.finished.delete(id); patch({ chores: this.view() }); }

  // ------------------------------------------------------------- endings
  /** He has her. If she was hiding he steps back first, so there is room for her to come out. */
  private found() {
    const { g, him } = this, h = g.player.hidden;
    if (h) { const q = { x: h.stand[0] + Math.sin(h.yaw) * 1.05, z: h.stand[1] + Math.cos(h.yaw) * 1.05 }; g.house.world.resolve(q, 0.4); him.x = q.x; him.z = q.z; }
    him.vx = him.vz = 0; him.task = null; g.caught();
  }

  /** The quiet picture behind the result screen when she got away. */
  tableau(dt: number) {
    const { g, him } = this; g.ai.speed = 0;
    g.player.animate(dt, g.t, null, 1, 0); g.animateHarold(dt, 'look');
    g.shotYaw += dt * 0.08; g.camera.cinematic(dt, g.t, this.v.set(him.x, 1.2, him.z), g.shotYaw, 2.8, 1.7);
  }

  end(found: boolean, why: string) {
    const g = this.g, last = g.cfg.day === DAYS.length;
    if (!found) { g.stopPlay(); g.audio.caught(); this.him.vx = this.him.vz = 0; this.him.task = null; if (g.player.hidden) g.player.model.rig.root.visible = false; g.shotYaw = g.camera.bestAngle(this.him.x, this.him.z, 2.8, this.him.yaw + Math.PI); }
    patch({ chores: g.chores.view(), gameOverReason: why, hurt: found, objective: '' });
    if (found) g.winDay(Math.round(Math.max(0, g.timeLeft)) * 3, last); else patch({ phase: 'gameover' });
  }
}
