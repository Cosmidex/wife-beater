import * as THREE from 'three';
import { patch, saveSettings, unlock, useGame, type Role, type Settings } from '../store/gameStore';
import { NavGrid } from './ai/NavGrid';
import { HusbandAI, type AIEvents } from './ai/HusbandAI';
import { AudioEngine } from './audio/AudioEngine';
import { CameraController } from './camera/CameraController';
import { Harold, type HaroldAnim } from './characters/Harold';
import type { DottieAnim } from './characters/Dottie';
import { ChoreManager } from './chores/ChoreManager';
import { CaughtScene } from './cinematics/CaughtScene';
import { angleDiff, clamp, damp, DAYS, dampAngle, dist2D, FINAL_STRETCH, PLAYER, WIFE, type DayConfig } from './config';
import { Hunt } from './hunt/Hunt';
import { Input } from './player/Input';
import { nearest } from './player/nearest';
import { PlayerController } from './player/PlayerController';
import { Particles, type FxKind } from './fx/Particles';
import { PostFX } from './world/PostFX';
import type { Door } from './world/Door';
import { House } from './world/House';
import { CHORES, FRONT_DOOR, HIDE_SPOTS, PLAYER_START, RECLINER, roomAt, SQUEAKS, type HideSpot } from './world/layout';

const BARKS: Record<Parameters<AIEvents['bark']>[0], string[]> = {
  wake: ['Hrmph... wha? Whersh my slippers?', 'Bottle\'s empty. *hic* DOTTIE!', 'Commershal break. Inshpection time.'],
  noise: ['Whuzzat?', 'Dottie? Izzat you clatterin\' about?', 'I heard that. *hic* I hear EVERYTHING.'],
  chore: ['Why izh thish not done?!', 'I could shpell my name in thish mess! ...Probably.', 'Unfinished! *hic* UNFINISHED!'],
  chase: ['AHA! THERE you are! Both of you!', 'DOTTIE! *hic* The STATE of thish houshe!', 'You call thish FINISHED?!'],
  lost: ['Where\'d she go... where\'d the FLOOR go...', "Can't have gone far.", 'Dottieee... *hic* ...come out...'],
  check: ['Perhapsh... in HERE?', 'Nobody hidesh in my furniture!', "Knock knock... *hic*"],
  clear: ['Hmph. Musht be the pipes.', 'Nothing. *hic* Typical.', 'Thish housh and its noises.'],
  wheeze: ['*wheeze* ...room\'s shpinning...', 'Hold on... hold on... *hic*', 'I ushed to... run track...'],
  giveup: ['Bah. I need a drink.', "I'll find her later.", 'Who moved the hallway?'],
};

const EXPOSURE = 1.4;

/** Game manager: owns the scene, the loop and the day, and wires the other systems together. */
export class Game {
  readonly input: Input;
  readonly audio = new AudioEngine();
  readonly player: PlayerController;
  readonly ai: HusbandAI;
  readonly chores = new ChoreManager();
  readonly camera: CameraController;
  readonly house = new House();
  readonly harold = new Harold();
  readonly nav: NavGrid;
  /** Runs the day when the player is Harold. */
  readonly hunt: Hunt; private hunting = false;
  private caughtScene = new CaughtScene();
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(66, 1, 0.05, 60);
  readonly fx = new Particles();
  private post: PostFX | null = null; private resScale = 1; private slow = 0; private frames = 0; private fxT = 0; private v = new THREE.Vector3(); private headH = new THREE.Vector3(); private headD = new THREE.Vector3();
  private raf = 0; private last = 0; t = 0;
  cfg: DayConfig = DAYS[0];
  timeLeft = 0; elapsed = 0;
  private baseScore = 0; private dayScore = 0; private scoreBefore = 0; private paid = new Set<string>();
  private barkT = 0; private toastT = 0; private noiseT = 0; private snoreT = 1; private outage = 0; private nextFlicker = 20;
  private muddied = false; private finale = false; onPlank = -1; private haroldPlank = -1; danger = 0; private blackedOut = false;
  shotYaw = 0; private ro: ResizeObserver; private lastTick = 0;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = EXPOSURE;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    host.appendChild(this.renderer.domElement);
    this.scene.background = this.house.skies[0]; this.scene.fog = new THREE.Fog(0x080b10, 2.5, 21);
    this.player = new PlayerController(this.house.world);
    this.camera = new CameraController(this.cam, this.house.world);
    this.input = new Input(this.renderer.domElement);
    this.input.onUnlock = () => this.pause();
    this.input.onEscape = () => { const p = useGame.getState().phase; if (p === 'playing') this.pause(); else if (p === 'paused') this.resume(); };
    this.nav = new NavGrid(this.house.world);
    this.ai = new HusbandAI(this.house.world, this.nav, this.house.doors, {
      bark: (k) => this.bark(k), caught: () => this.caught(), door: (d) => this.doorSound(d),
      undoneIn: (r) => (this.elapsed > this.cfg.time * 0.22 ? this.chores.undoneIn(r) : null),
      inspecting: (on) => patch({ inspecting: on }),
    });
    this.hunt = new Hunt(this);
    // Room reflections only live on the graphics card, so take them again after a driver reset.
    this.renderer.domElement.addEventListener('webglcontextrestored', () => { if (!this.gone && this.raf) this.photograph(); });
    this.scene.add(this.house.group, this.chores.group, this.player.model.rig.root, this.harold.rig.root, this.fx.points);
    this.player.model.fx = this.harold.fx = this.fx;
    this.harold.onHic = () => { if (this.audio.playing) this.audio.hic(this.haroldVol(9), this.pan()); };
    this.house.onThunder = () => { if (this.audio.playing) this.audio.thunder(); };
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    this.applySettings(useGame.getState().settings);
    this.load(1);
    patch({ phase: 'menu' });
  }
  private gone = false;
  /** Everything slow happens here, behind the loading screen. */
  async start() {
    await this.prepare(); if (this.gone) return;
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      let dt = Math.min(0.15, (now - this.last) / 1000 || 0); this.last = now;
      while (dt > 0) { const s = Math.min(dt, 0.05); this.step(s); dt -= s; }
      this.pace(now);
      this.render();
    };
    this.raf = requestAnimationFrame(loop);
  }
  /** Lights the house once, photographs each room for reflections, then compiles everything. */
  private async prepare() {
    this.house.blankReflections(this.renderer, this.scene); this.house.update(0.001, 0);
    // Compiling against an off-screen target yields the same shaders the post chain and the room photographs use.
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.renderer.setRenderTarget(rt); const compiled = this.renderer.compileAsync(this.scene, this.cam); this.renderer.setRenderTarget(null);
    await compiled; rt.dispose(); if (this.gone) return;
    this.photograph();
  }
  private photograph() {
    const hide = [this.player.model.rig.model, this.harold.rig.model, this.chores.group, this.fx.points]; hide.forEach((o) => (o.visible = false));
    this.house.bakeReflections(this.renderer, this.scene); hide.forEach((o) => (o.visible = true));
    this.scene.environment = this.house.env.kitchen;
  }
  /** Lowers the render resolution when the computer cannot keep up, and raises it again when there is room. */
  private pace(now: number) {
    const gap = now - this.lastFrame; this.lastFrame = now;
    if (gap > 250) { this.frames = 0; return; } // hidden tab or a one-off stall, not a slow machine
    if (this.frames++ === 0) this.windowStart = now;
    if (this.frames < 46) return;
    const ms = (now - this.windowStart) / 45, set = (k: number) => { this.resScale = k; this.setPixels(); }; this.frames = 0;
    if (this.before) { // did the last drop help? If not (a 30 fps cap, a busy processor) take it back and leave it alone
      if (ms > this.before * 0.93) { this.fixed = true; set(Math.min(1, this.resScale + 0.1)); }
      this.before = 0; return;
    }
    if (this.fixed) return;
    this.slow = ms > 26 ? this.slow + 1 : 0; this.fast = ms < 17.5 ? this.fast + 1 : 0;
    if (this.slow >= 2 && this.resScale > 0.6) { this.slow = 0; if (this.raised) this.fixed = true; this.before = this.fixed ? 0 : ms; set(Math.max(0.6, this.resScale - 0.1)); }
    else if (this.fast >= 12 && this.resScale < 1) { this.fast = 0; this.raised = true; set(Math.min(1, this.resScale + 0.1)); }
  }
  private lastFrame = 0; private windowStart = 0; private before = 0; private fast = 0; private raised = false; private fixed = false;
  private setPixels() { const q = useGame.getState().settings.quality; this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, { low: 0.8, medium: 1.25, high: 1.75 }[q]) * this.resScale); this.resize(); }

  // ------------------------------------------------------------- setup
  applySettings(s: Settings) {
    this.audio.volumes(s); this.renderer.toneMappingExposure = EXPOSURE * s.brightness;
    this.camera.first = s.view === 'first'; this.camera.sway = s.shake;
    const shadows = s.quality !== 'low';
    if (this.renderer.shadowMap.enabled !== shadows) {
      this.renderer.shadowMap.enabled = shadows;
      this.scene.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) m.needsUpdate = true; });
    }
    if (s.quality !== this.quality) { this.quality = s.quality; this.resScale = 1; this.before = this.slow = this.fast = this.frames = 0; this.raised = this.fixed = false; this.house.shadows = shadows; this.post?.dispose(); this.post = new PostFX(s.quality); this.setPixels(); }
  }
  private quality: Settings['quality'] | '' = '';
  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h); const r = this.renderer.getPixelRatio(); this.post?.setSize(w * r, h * r);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.pxH = h * r;
  }
  private pxH = 1;
  render() {
    const h = this.house, c = this.cam.position; h.scheduleShadows();
    h.fill.position.copy(c); h.fill.intensity = 0.55 + 0.35 * h.power;
    const env = h.env[roomAt(c.x, c.z).id]; if (env && this.scene.environment !== env) this.scene.environment = env;
    this.scene.environmentIntensity = h.reflect; this.scene.backgroundIntensity = h.skyLight; this.fx.light = 0.15 + 0.85 * h.power; this.fx.scale(this.pxH * this.cam.projectionMatrix.elements[5] * 0.5);
    if (this.post) { this.post.dread = this.danger; this.post.picture = this.caughtScene.active ? this.caughtScene.picture : 1; this.post.render(this.renderer, this.scene, this.cam, this.t); } else this.renderer.render(this.scene, this.cam);
  }
  dispose() { this.gone = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.input.dispose(); this.audio.work(null); this.audio.machine(false); this.audio.close(); this.post?.dispose(); this.house.disposeExtras(); this.player.model.dispose(); this.harold.dispose();
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.Points) { o.geometry.dispose(); for (const m of [o.material].flat()) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); } } });
    this.renderer.dispose(); this.renderer.domElement.remove(); }

  // ------------------------------------------------------------- day flow
  private load(day: number, role: Role = 'wife') {
    this.hunting = role === 'husband'; const w = WIFE[day - 1], today = DAYS[day - 1];
    const cfg = (this.cfg = this.hunting ? { ...today, time: w.time, chores: today.chores.slice(-w.jobs) } : today);
    this.house.reset(cfg.squeaky, cfg.blackoutAt !== null); this.scene.background = this.house.skies[cfg.blackoutAt !== null ? 1 : 0]; this.fx.clear(); this.chores.setDay(cfg.chores);
    this.player.model.rig.stopShot(); this.player.reset(PLAYER_START.x, PLAYER_START.z, PLAYER_START.yaw); this.camera.snap(this.player); this.ai.driven = false; this.harold.rig.headless.value = 0; this.harold.tipsy = 1; this.audio.place(1, 0); this.camera.shake = 0;
    this.ai.reset(cfg.husband); this.caughtScene.stop(); this.input.clear();
    this.harold.anger = 0; this.harold.setTorch(false);
    this.timeLeft = cfg.time; this.elapsed = 0; this.dayScore = 0; this.paid.clear();
    Object.assign(this, { barkT: 0, toastT: 0, noiseT: 0, outage: 0, nextFlicker: 22, washerT: 0, muddied: false, finale: false, onPlank: -1, haroldPlank: -1, danger: 0, blackedOut: false, lastTick: 0 });
    this.audio.work(null); this.audio.machine(false); this.audio.chasing = false; this.audio.intensity = 0; this.audio.playing = false;
    patch({ day, chores: this.chores.view(), timeLeft: cfg.time, stamina: 100, exhausted: false, suspicion: 0, aiState: 'idle', danger: 0, prompt: '', hint: '', working: -1, hidden: '', inspecting: false, holding: false, bark: '', toast: '', objective: '', hurt: false, dayScore: 0, timeBonus: 0, score: this.baseScore, sound: '', heard: 0, creeping: false });
    this.harold.rig.root.visible = true; if (this.hunting) { this.hunt.reset(); this.camera.snap(this.hunt.him); this.steady(useGame.getState().settings); }
  }
  newGame(day = 1) { this.baseScore = this.scoreBefore = 0; this.startDay(day); }
  startDay(day: number) { this.audio.start(); this.audio.suspend(false); this.load(day, useGame.getState().role); patch({ phase: 'intro' }); }
  /** Called from the intro card, which also gives us the click that pointer lock needs. */
  begin() { this.input.clear(); this.input.enabled = true; this.input.lock(); this.audio.playing = true; patch({ phase: 'playing' }); this.toast(this.hunting ? WIFE[this.cfg.day - 1].twist : this.cfg.twist); }
  retry() { this.baseScore = this.scoreBefore; this.startDay(this.cfg.day); }
  nextDay() { this.scoreBefore = this.baseScore; this.startDay(Math.min(DAYS.length, this.cfg.day + 1)); }
  pause() { if (useGame.getState().phase !== 'playing') return; this.input.enabled = false; this.input.clear(); this.input.unlock(); this.audio.work(null); this.audio.suspend(true); patch({ phase: 'paused' }); }
  resume() { if (useGame.getState().phase !== 'paused') return; this.audio.suspend(false); this.input.clear(); this.input.enabled = true; this.input.lock(); patch({ phase: 'playing' }); }
  toMenu() { this.audio.suspend(false); this.stopPlay(); this.baseScore = 0; this.load(1); patch({ phase: 'menu' }); }

  stopPlay() {
    this.harold.rig.root.visible = true; // the camera hides whoever it follows when it is pushed right up against them
    this.player.model.rig.headless.value = this.harold.rig.headless.value = 0;
    this.input.enabled = false; this.input.clear(); this.input.unlock(); this.chores.cancel(); this.player.anchor = null; this.ai.speed = 0; this.camera.shake = 0; this.danger = 0;
    this.audio.work(null); this.audio.machine(false); this.audio.chasing = false; this.audio.intensity = 0; this.audio.playing = false;
    patch({ prompt: '', hint: '', working: -1, hidden: '', inspecting: false, holding: false, danger: 0, bark: '', toast: '', sound: '', heard: 0 });
  }
  /** He has her: the same scene whichever of them the player is. */
  caught() {
    if (useGame.getState().phase !== 'playing') return;
    const h = this.player.hidden;
    if (h) { [this.player.x, this.player.z] = h.stand; this.house.world.resolve(this.player, PLAYER.radius); this.player.hidden = null; }
    this.stopPlay(); this.audio.caught(); this.player.model.rig.stopShot();
    const p = this.player;
    // Arm's length.
    let dx = this.ai.x - p.x, dz = this.ai.z - p.z; const d = Math.hypot(dx, dz);
    if (d < 0.05) { dx = Math.sin(p.yaw); dz = Math.cos(p.yaw); } else { dx /= d; dz /= d; }
    this.standoff = { x: p.x + dx * 0.95, z: p.z + dz * 0.95 }; this.house.world.resolve(this.standoff, 0.4);
    p.crouching = false; p.vx = p.vz = 0; p.model.rig.root.visible = true;
    this.shotYaw = this.camera.bestAngle((p.x + this.standoff.x) / 2, (p.z + this.standoff.z) / 2, 2.6, Math.atan2(-dx, -dz) + 0.75, 1.1, 1.7, { her: p, man: this.standoff });
    this.harold.tipsy = 1; this.caughtScene.start();
    patch({ phase: 'caught', gameOverReason: 'Harold found you.', hurt: true });
  }
  private standoff = { x: 0, z: 0 };
  private finishDay() {
    const bonus = Math.round(Math.max(0, this.timeLeftAtFinish)) * 3;
    this.stopPlay(); this.audio.win(); this.house.powerTarget = 1;
    this.player.hidden = null; this.player.model.rig.root.visible = true;
    this.shotYaw = this.camera.bestAngle(this.player.x, this.player.z, 2.6, this.player.yaw + Math.PI);
    this.winDay(bonus, this.cfg.day === DAYS.length);
  }
  winDay(bonus: number, last: boolean) {
    this.baseScore += this.dayScore + bonus;
    if (!last) unlock(this.cfg.day + 1, this.hunting ? 'husband' : 'wife');
    patch({ phase: last ? 'victory' : 'dayComplete', dayScore: this.dayScore, timeBonus: bonus, score: this.baseScore });
  }
  private timeLeftAtFinish = 0;

  // ------------------------------------------------------------- feedback helpers
  /** Whose ears the player has. */
  private get ear() { return this.hunting ? this.ai : this.player; }
  private pan() { return this.hunting ? 0 : this.panTo(this.player, this.ai); }
  /** Left-right position of a sound, as the camera faces. */
  panTo(ear: { x: number; z: number }, at: { x: number; z: number }) { const dx = at.x - ear.x, dz = at.z - ear.z, d = Math.hypot(dx, dz) || 1, y = this.camera.yaw; return ((-Math.cos(y) * dx + Math.sin(y) * dz) / d) * Math.min(1, d / 2) * 0.8; }
  private haroldVol(range = 12) { return this.hunting ? (this.hunt.him.creeping ? 0.15 : 0.55) : clamp(1 - dist2D(this.ai.x, this.ai.z, this.player.x, this.player.z) / range, 0, 1) ** 1.4; }
  bark(k: keyof typeof BARKS) {
    const l = BARKS[k]; patch({ bark: l[Math.floor(Math.random() * l.length)] }); this.barkT = 2.8; this.harold.talk = 1.7;
    if (k === 'chase') this.audio.spotted();
    this.audio.mumble(k === 'chase' || k === 'chore', Math.max(0.25, this.haroldVol(16)), this.pan());
  }
  toast(s: string) { patch({ toast: s }); this.toastT = 5; }
  private doorSound(d: Door) { const v = clamp(1 - dist2D(d.x, d.z, this.player.x, this.player.z) / 13, 0.05, 1); this.audio.door(d.open, v, 0); }
  award(n: number) { this.dayScore += n; patch({ score: this.baseScore + this.dayScore }); }

  // ------------------------------------------------------------- simulation
  /** Advances the game by dt seconds. Rendering is separate so tests can fast-forward. */
  step(dt: number) {
    const s = useGame.getState();
    if (s.phase === 'paused') return;
    this.t += dt; this.player.first = !this.hunting && s.phase === 'playing' && s.settings.view === 'first'; // cutscenes always act for the outside camera
    if (this.hunting && s.phase !== 'playing' && s.phase !== 'intro') { if (this.caughtScene.active) this.playCaught(dt); else this.hunt.tableau(dt); }
    else switch (s.phase) {
      case 'playing': if (this.hunting) this.playHunt(dt, s.settings); else this.play(dt, s.settings); break;
      case 'caught': this.playCaught(dt); break;
      case 'gameover': this.playCaught(dt); break;
      case 'dayComplete': case 'victory': {
        const p = this.player; this.shotYaw += dt * 0.12;
        p.yaw = dampAngle(p.yaw, this.shotYaw + Math.PI, 5, dt); p.animate(dt, this.t, 'cheer', 1, 0); this.animateHarold(dt, 'idle'); if (Math.random() < dt * 5) this.fx.emit('spark', p.x + Math.random() - 0.5, 1.5 + Math.random() * 0.6, p.z + Math.random() - 0.5, 3, 0.1, 0.6);
        this.camera.cinematic(dt, this.t, new THREE.Vector3(p.x, 0.95, p.z), this.shotYaw, 2.6, 1.6); break;
      }
      default: { // menu + intro: the house lives on behind the UI
        this.chores.update(0, this.t, false, this.player); this.player.animate(dt, this.t, 'sweep', 0.6, 0); this.animateHarold(dt, this.hunting ? 'idle' : 'sit');
        const r = this.player.model.rig.root; if (s.phase === 'menu') { r.position.set(6.4, 0, 10.4); r.rotation.y = -1; this.camera.menu(this.t); } else this.camera.follow(dt, this.t, this.hunting ? this.hunt.him : this.player);
        this.audio.intensity = 0.12;
      }
    }
    this.house.dusk = damp(this.house.dusk, s.phase === 'playing' ? clamp(1 - this.timeLeft / this.cfg.time, 0, 1) : this.house.dusk, 1, dt);
    this.house.update(dt, this.t, [s.phase === 'menu' ? this.player.model.rig.root.position : this.player, this.ai], this.cam.getWorldDirection(this.v).multiplyScalar(1.6).add(this.cam.position)); this.fx.update(dt);
    this.audio.update(dt, this.danger);
    this.input.endFrame();
  }

  /** Mouse look and the view key, whoever the player is. */
  private lookAround(set: Settings, hidden: boolean) {
    const { input } = this; if (input.hit('KeyV')) saveSettings({ view: set.view === 'first' ? 'third' : 'first' });
    const m = 0.0023 * set.sensitivity; this.camera.rotate(input.dx * m, input.dy * m * (set.invertY ? -1 : 1), hidden);
  }
  /** How much he sways: less when the player looks out of his eyes, none if they turned camera shake off. */
  private steady(set: Settings) { this.harold.tipsy = set.view === 'first' ? (set.shake ? 0.35 : 0) : 1; }
  private playHunt(dt: number, set: Settings) { this.lookAround(set, false); this.steady(set); this.hunt.step(dt, set); this.lateTick(); }

  private play(dt: number, set: Settings) {
    const { player: p, ai, input, chores, house } = this, dark = house.power < 0.5;
    this.elapsed += dt; this.timeLeft -= dt;
    this.lookAround(set, !!p.hidden);

    this.interact(dt);
    if (useGame.getState().phase !== 'playing') return; // she just walked out of the front door
    const rushing = !!chores.active && input.down('Space') && !p.exhausted;
    if (rushing) p.drain(PLAYER.rushDrain, dt);
    p.update(dt, input, this.camera.yaw);

    const done = chores.update(dt, this.t, rushing, p);
    if (chores.active) {
      if ((this.noiseT -= dt) <= 0) { this.noiseT = 0.75; ai.hear(p.x, p.z, chores.active.noise * (rushing ? 1.7 : 1)); }
      this.audio.work(chores.active.sound, rushing);
    } else this.audio.work(null);
    if (done) {
      p.anchor = null; this.audio.chore(); this.fx.emit('spark', done.marker[0], done.marker[1] - 0.25, done.marker[2], 26, 0.35);
      const points = this.paid.has(done.id) ? 0 : done.points; this.paid.add(done.id); this.award(points);
      if (done.id === 'washer') this.washerT = 14;
      patch({ chores: chores.view() }); this.toast(`${done.label}: done.${points ? ` +${points}` : ''}`);
      if (chores.allDone) this.beginFinale();
    }
    this.washerNoise(dt); this.hazards(dt); this.squeaks();

    ai.update(dt, { x: p.x, z: p.z, crouching: p.crouching && !p.anchor, hidden: p.hidden, holdingBreath: p.holdingBreath, speed: p.speed }, dark);
    if (useGame.getState().phase !== 'playing') return;

    // Danger drives the heartbeat, vignette, music and shake together.
    const d = dist2D(p.x, p.z, ai.x, ai.z), awake = ai.state !== 'idle';
    const near = clamp(1 - (d - 1) / 6, 0, 1) * (ai.sees || p.hidden ? 1 : 0.75);
    this.danger = damp(this.danger, ai.state === 'chase' ? 0.6 + near * 0.4 : awake ? near * 0.85 : near * 0.15, 4, dt);
    this.audio.chasing = ai.state === 'chase'; this.audio.intensity = Math.max(this.danger, ai.suspicion / 130, this.finale ? 0.45 : 0);
    this.camera.shake = set.shake ? Math.max(0, this.danger - 0.35) * 1.6 : 0;

    const action = chores.active ? chores.active.anim : null;
    p.model.look = d < 9 && !p.hidden && (ai.state === 'chase' || this.danger > 0.2) ? this.harold.rig.bone('head').getWorldPosition(this.headH) : null;
    this.harold.look = ai.sees ? p.model.rig.bone('head').getWorldPosition(this.headD) : null;
    if (p.animate(dt, this.t, action, rushing ? 1.7 : 1, this.danger)) this.footstep();
    if (p.trod) ai.hear(p.x, p.z, PLAYER.noise[p.running ? 'run' : p.crouching ? 'crouch' : 'walk']);
    this.animateHarold(dt, ai.anim);
    const spot = ai.checking; if (spot && p.hidden !== spot) house.cupboards[spot.id]?.hold(0.25);
    if (action) this.workFx(dt, action, rushing);
    this.camera.follow(dt, this.t, p);

    this.fadeText(dt); this.lateTick();
    patch({
      timeLeft: Math.max(0, Math.ceil(this.timeLeft)), stamina: Math.round(p.stamina), exhausted: p.exhausted, suspicion: Math.round(ai.suspicion), aiState: ai.state,
      danger: Math.round(this.danger * 20) / 20, room: roomAt(p.x, p.z).name, hidden: p.hidden?.view ?? '', holding: p.holdingBreath, working: chores.active ? Math.round(chores.progressOf(chores.active.id) * 100) : -1,
    });
    this.point(p, ai);

    if (this.timeLeft <= 0) {
      if (chores.allDone && !this.cfg.escape) this.finishDay();
      else {
        this.stopPlay(); this.audio.caught(); this.shotYaw = this.camera.bestAngle(p.x, p.z, 2.7, p.yaw); this.caughtScene.stop();
        patch({ phase: 'gameover', gameOverReason: chores.allDone ? 'The list was done, but the front door stayed shut.' : `Time is up with ${chores.pending.length} ${chores.pending.length === 1 ? 'chore' : 'chores'} left. Harold noticed.` });
      }
    }
  }
  washerT = 0;
  /** Lets barks and messages run out. */
  fadeText(dt: number) {
    if (this.barkT > 0 && (this.barkT -= dt) <= 0) patch({ bark: '' });
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) patch({ toast: '' });
  }
  /** The clock ticks out loud for the last twenty seconds. */
  private lateTick() { if (this.timeLeft <= 20 && this.timeLeft > 0) { const s = Math.ceil(this.timeLeft); if (s !== this.lastTick) { this.lastTick = s; this.audio.tick(); } } }
  /** Turns the arrow round the middle of the screen. */
  point(from: { x: number; z: number }, to: { x: number; z: number }) { this.host.style.setProperty('--threat', `${(-angleDiff(this.camera.yaw, Math.atan2(to.x - from.x, to.z - from.z)) * 180) / Math.PI}deg`); }

  private beginFinale() {
    this.finale = true; this.timeLeftAtFinish = this.timeLeft;
    if (this.cfg.escape) { patch({ objective: 'Get to the front door' }); this.toast('That was the last chore you will ever do here. Front door. Go.'); this.timeLeft = Math.max(this.timeLeft, 30); }
    else { this.timeLeft = Math.min(this.timeLeft, FINAL_STRETCH); patch({ objective: 'Stay out of sight until the clock runs out' }); this.toast('List finished! Lie low until the clock runs out.'); }
  }

  washerNoise(dt: number) {
    if (this.washerT <= 0) return;
    this.washerT -= dt; const c = CHORES.washer, [x, , z] = c.marker;
    if (this.washerT <= 0) { this.audio.machine(false); return; }
    this.audio.machine(true, clamp(1 - dist2D(x, z, this.ear.x, this.ear.z) / 14, 0.04, 1));
    if (this.washerT < 12) this.ai.hear(x, c.stand[1], 10, true);
  }

  hazards(dt: number) {
    const { cfg, house, ai } = this;
    if (cfg.blackoutAt !== null && !this.blackedOut && this.elapsed > cfg.blackoutAt) { this.blackedOut = true; house.powerTarget = 0; this.audio.thunder(); this.audio.power(true); this.toast(this.hunting ? 'The fuse box just died. At least you have a flashlight.' : 'The fuse box just died. Harold is looking for his flashlight.'); }
    if (cfg.flickers) {
      if (this.outage > 0) { this.outage -= dt; if (this.outage <= 0) { house.powerTarget = 1; this.audio.power(false); this.nextFlicker = 14 + Math.random() * 18; } }
      else if ((this.nextFlicker -= dt) <= 0) { this.outage = 9 + Math.random() * 7; house.powerTarget = 0; this.audio.power(true); }
    }
    this.harold.setTorch(house.power < 0.5 && ai.seated < 0.3);
    if (cfg.muddyBoots && !this.muddied && !this.finale && !this.chores.allDone && this.elapsed > 40 && ai.state === 'patrol') {
      const c = this.chores.muddy(roomAt(ai.x, ai.z).id);
      if (c) { this.muddied = true; if (this.hunting) { this.hunt.forget(c.id); this.toast(`Your muddy boots undid a chore: ${c.label.toLowerCase()}.`); } else { patch({ chores: this.chores.view() }); this.toast(`Harold tracked mud everywhere! Redo: ${c.label.toLowerCase()}.`); } }
    }
  }

  plankAt(p: { x: number; z: number }) { return SQUEAKS.findIndex(([a, b]) => Math.abs(a - p.x) < 0.5 && Math.abs(b - p.z) < 0.5); }
  private squeaks() {
    if (!this.cfg.squeaky) return;
    const p = this.player, i = p.hidden ? -1 : this.plankAt(p);
    if (i >= 0 && i !== this.onPlank && !p.crouching && p.speed > 0.3) { this.audio.squeak(1); this.ai.hear(p.x, p.z, 7.5); }
    this.onPlank = i;
    const h = this.ai.speed > 0.2 ? this.plankAt(this.ai) : this.haroldPlank;
    if (h >= 0 && h !== this.haroldPlank) this.audio.squeak(this.haroldVol() * 0.7, this.pan());
    this.haroldPlank = h;
  }

  private footstep() {
    const p = this.player, k = p.running ? 'run' : p.crouching ? 'crouch' : 'walk', f = roomAt(p.x, p.z).floor;
    this.audio.step(k, f === 'checker' || f === 'tile' || f === 'slate');
    if (k === 'run') this.fx.emit('puff', p.x, 0.04, p.z, 3, 0.06, 0.6);
  }
  /** Suds, dust, steam: whatever the current job throws up. */
  workFx(dt: number, a: DottieAnim, rushing: boolean) {
    if ((this.fxT -= dt * (rushing ? 1.8 : 1)) > 0) return; this.fxT = 0.09;
    const v = this.player.model.toolTip(this.v), f = (k: FxKind, n: number, dy = 0, r = 0.08, pow = 1) => this.fx.emit(k, v.x, v.y + dy, v.z, n, r, pow);
    if (a === 'wash') { f('bubble', 1, 0.02, 0.16); if (Math.random() < 0.6) f('drop', 2, 0, 0.1); }
    else if (a === 'scrub') { f('bubble', 1, 0, 0.12, 0.6); } else if (a === 'wipe') { if (Math.random() < 0.35) f('drop', 1, 0, 0.1, 0.4); }
    else if (a === 'mop') f('drop', 2, 0.02, 0.12, 0.8); else if (a === 'sweep') f('dust', 1, 0.03, 0.16); else if (a === 'vacuum') f('dust', 1, 0.03, 0.2, 0.5);
    else if (a === 'dust') { f('dust', 1, 0, 0.12, 0.6); f('lint', 1, 0, 0.1, 0.5); } else if (a === 'iron') f('steam', 1, -0.03, 0.1);
    else if (a === 'cook') this.fx.emit('steam', 4.3, 1.16, 0.45, 1, 0.13); else if ((a === 'fold' || a === 'tidy') && Math.random() < 0.4) f('lint', 1);
  }

  /** Finds the best thing to press E on, shows its prompt and performs it. */
  private interact(dt: number) {
    const { player: p, input, chores, house, ai } = this, e = input.hit('KeyE');
    if (chores.active) {
      patch({ prompt: '', hint: 'Hold Space to rush (faster, louder). Move or press E to stop.' });
      this.workT += dt;
      const move = p.wantsMove(input);
      if (!move) this.moveHeld = false; // keys still down from walking up do not count
      if (this.workT > 0.25 && (e || (move && !this.moveHeld))) { chores.cancel(); p.anchor = null; }
      return;
    }
    if (p.hidden) {
      patch({ prompt: 'Press E to climb out', hint: 'Hold Space to hold your breath' });
      if (e) { const h = p.hidden; this.ruffle(h); p.hidden = null; [p.x, p.z] = h.stand; p.yaw = this.camera.yaw = h.yaw; house.world.resolve(p, PLAYER.radius); this.audio.hide(); ai.hear(p.x, p.z, 1.5); }
      return;
    }
    const near = nearest(p, this.camera.yaw);
    const chased = ai.state === 'chase';
    const open = ([x, z]: [number, number]) => house.world.clear(p.x, 0.35, p.z, x, 0.35, z);
    for (const id of chores.pending) { const c = CHORES[id]; if (open(c.stand)) near.add(c.stand[0], c.stand[1], 1.25, chased ? 0.6 : -0.1, `Press E to ${chores.progressOf(id) > 0 ? 'keep going: ' : ''}${c.prompt}`, () => { chores.begin(id); p.anchor = { x: c.stand[0], z: c.stand[1], yaw: c.yaw }; p.crouching = false; this.camera.attend(); this.workT = 0; this.moveHeld = p.wantsMove(input); this.noiseT = 0.3; }, c.marker[0], c.marker[2]); }
    for (const h of HIDE_SPOTS) if (open(h.stand)) near.add(h.stand[0], h.stand[1], 1.05, 0.05, `Press E to hide ${h.view === 'under' ? 'under' : h.view === 'curtain' ? 'behind' : 'in'} ${h.name}`, () => { p.hidden = h; p.crouching = false; [p.x, p.z] = h.stand; p.yaw = h.yaw + Math.PI; p.model.act('climb'); this.ruffle(h); this.audio.hide(); ai.playerHid(h); }, h.cam[0], h.cam[2]);
    for (const q of house.doors) {
      const blocked = q.open && (dist2D(q.x, q.z, p.x, p.z) < 0.5 || dist2D(q.x, q.z, ai.x, ai.z) < 0.75);
      if (!blocked) near.add(q.x, q.z, 1.3, q.open ? 0.45 : 0.1, `Press E to ${q.open ? 'close' : 'open'} the door`, () => { q.set(!q.open); if (p.speed < 1.5) p.model.act('reach'); this.audio.door(q.open, p.crouching ? 0.35 : 1); ai.hear(q.x, q.z, p.crouching ? 1.5 : 4.5); });
    }
    if (dist2D(FRONT_DOOR.x, FRONT_DOOR.z, p.x, p.z) < 1.3) {
      if (this.finale && this.cfg.escape) near.add(FRONT_DOOR.x, FRONT_DOOR.z, 1.3, -1, 'Press E to walk out and never come back', () => this.finishDay(), 0, 7.5);
    }
    patch({ prompt: near.best?.text ?? '', hint: '' });
    if (e) near.best?.run();
  }
  /** Doors fly open and a little dust comes out. */
  ruffle(h: HideSpot) { this.house.cupboards[h.id]?.hold(0.45); this.fx.emit('dust', (h.stand[0] + h.cam[0]) / 2, 0.5, (h.stand[1] + h.cam[2]) / 2, 9, 0.4, 0.8); }
  private workT = 0; private moveHeld = false;

  private swig = false; private swigs = 0; private resting = false;
  animateHarold(dt: number, anim: HaroldAnim) {
    // Most pauses on his rounds are for a drink.
    const resting = anim === 'look' && this.ai.state === 'patrol' && !this.hunting;
    if (resting && !this.resting && (this.swig = this.swigs++ % 3 < 2)) this.audio.gulp(this.haroldVol(9), this.pan());
    this.resting = resting; if (resting && this.swig) anim = 'drink';
    const h = this.harold, a = this.ai, st = useGame.getState().phase;
    const sitting = anim === 'sit' && a.seated > 0.5;
    h.anim = anim === 'sit' && !sitting ? 'idle' : anim; h.speed = a.speed; h.puffing = st === 'playing' && (this.hunting ? this.hunt.him.exhausted : a.wheezing);
    const rage = st === 'caught' ? 1 : a.state === 'chase' ? 1 : a.state === 'suspicious' ? 0.55 : a.suspicion / 170;
    h.anger = damp(h.anger, rage, 3, dt);
    h.setMark(st !== 'playing' || this.hunting ? '' : a.state === 'chase' ? '!' : a.state === 'investigate' || a.state === 'suspicious' ? '?' : sitting ? 'z' : '');
    h.rig.root.position.set(a.x, 0, a.z); h.rig.root.rotation.y = a.yaw;
    if (h.update(dt, this.t)) this.audio.haroldStep(this.haroldVol() * 0.75, this.pan(), a.state === 'chase');
    if (sitting && st === 'playing' && (this.snoreT -= dt) <= 0) { this.snoreT = 3.9; this.audio.snore(this.haroldVol(11), this.pan()); }
  }

  private playCaught(dt: number) {
    const { player: p, ai, caughtScene: c } = this, over = useGame.getState().phase !== 'caught';
    if (!c.active) { // ran out of time: no cutscene, just the tableau
      p.animate(dt, this.t, 'fear', 1, 1); this.animateHarold(dt, ai.seated > 0.5 ? 'sit' : 'smug');
      this.camera.cinematic(dt, this.t, new THREE.Vector3(p.x, 1, p.z), this.shotYaw, 2.4, 1.6); return;
    }
    const wasOver = c.over;
    const opening = c.t === 0; if (c.update(dt)) this.audio.blow();
    const away = Math.atan2(ai.x - p.x, ai.z - p.z);
    if (!c.over) { ai.x = damp(ai.x, this.standoff.x, 5, dt); ai.z = damp(ai.z, this.standoff.z, 5, dt); ai.yaw = dampAngle(ai.yaw, away + Math.PI, 10, dt); }
    else if (!wasOver) { // behind the black he has turned his back on her and wandered off a step
      const q = { x: ai.x + Math.sin(away) * 0.9, z: ai.z + Math.cos(away) * 0.9 }; this.house.world.resolve(q, 0.4); if (this.house.world.clear(ai.x, 1, ai.z, q.x, 1, q.z)) { ai.x = q.x; ai.z = q.z; } ai.yaw = away;
      this.shotYaw = this.camera.bestAngle(p.x, p.z, 2.3, this.shotYaw + Math.PI * 0.55, 1.1, 1.5, { her: p, man: ai });
    }
    ai.speed = 0; if (!c.down) p.yaw = dampAngle(p.yaw, away, 8, dt);
    p.animate(dt, this.t, c.down ? 'huddle' : c.t < 0.35 ? 'fear' : 'cower', 1, 1);
    this.animateHarold(dt, c.swinging ? 'strike' : c.over ? 'drink' : 'idle');
    // Over his shoulder while he stands there; then down on the floor with her.
    const mid = c.over ? new THREE.Vector3(p.x, 0.55, p.z) : new THREE.Vector3((p.x + ai.x) / 2, 1.1, (p.z + ai.z) / 2);
    this.camera.cinematic(opening || c.over !== wasOver ? 99 : dt, this.t, mid, this.shotYaw, c.over ? 2.3 : 2.6, c.over ? 1.5 : 1.7); // a huge step is a hard cut
    if (!over && c.t > CaughtScene.LENGTH) { if (this.hunting) this.hunt.end(true, 'You found her.'); else patch({ phase: 'gameover' }); }
  }
  /** Read-only snapshot for the automated playtest. */
  debug() { return { recliner: RECLINER, chores: CHORES, spots: HIDE_SPOTS, days: DAYS, ...(this.post?.stats ?? { draws: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles }) }; }
}
