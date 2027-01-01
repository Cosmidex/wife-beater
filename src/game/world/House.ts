import * as THREE from 'three';
import { CollisionWorld } from '../physics/Collision';
import { damp, type RoomId } from '../config';
import { Builder, MAT } from './Builder';
import { Door, type CupboardDoors } from './Door';
import { HIDE_SPOTS, HOUSE, OPENINGS, roomAt, ROOMS, SQUEAKS, WALL_H, type Room } from './layout';
import { surface, type RoomEnv } from './materials';
import { painting, skyTexture, SUN } from './sky';
import { decal, floorTexture, wallTexture } from './textures';
import { furnish, type Picture } from './furniture';
import { sunbeams } from './sunbeams';

const T = 0.1; // each room owns half of the wall between it and its neighbour

export class House {
  readonly group = new THREE.Group();
  readonly world = new CollisionWorld();
  readonly doors: Door[] = [];
  readonly squeaks = new THREE.Group();
  /** Cupboard doors by hiding-place id. */
  readonly cupboards: Record<string, CupboardDoors> = {};
  /** Reflections as seen from the middle of each room. */
  readonly env = {} as Record<RoomId, THREE.Texture>;
  /** Every ceiling lamp, and the few real lights that stand in for whichever lamps matter right now. */
  private lamps: { x: number; y: number; z: number; color: THREE.Color; base: number; room: RoomId }[] = [];
  private pool: { l: THREE.PointLight; lamp: number; w: number; stale: number }[] = [];
  private focus = new THREE.Vector3(1e3, 0, 0);
  private roomMats: THREE.MeshStandardMaterial[] = []; private probes: THREE.WebGLRenderTarget[] = [];
  private boxes = {} as Record<RoomId, RoomEnv>;
  private glow!: THREE.Mesh;
  /** The television, or her candle during a blackout. */
  private extra = new THREE.PointLight(0x7fb7ff, 1.6, 5.5, 1.7);
  /** A faint light at the viewpoint: whatever is close stays readable while the far end of the room does not. */
  readonly fill = new THREE.PointLight(0xcfd8e0, 0, 6, 1.3);
  private hemi = new THREE.HemisphereLight(0x8fa6bd, 0x3a3a3c, 0.2);
  /** Moonlight, or lightning during Thursday's storm. */
  readonly sun = new THREE.DirectionalLight(MOON, 1.8);
  private beams = sunbeams();
  readonly skies = [skyTexture(false), skyTexture(true)];
  storm = false; private bolt = 0; private nextBolt = 6; private frame = 0;
  /** Called when lightning strikes. */
  onThunder: () => void = () => {};
  /** Without shadows nothing would stop the sun at the walls, so it is left out. */
  shadows = true;
  /** 0 = the day begins, 1 = time is up. The lamps sink as it goes. */
  dusk = 0;
  /** 1 = mains on, 0 = blackout. Eased, so outages flicker down. */
  power = 1;
  powerTarget = 1;

  constructor() {
    for (const r of ROOMS) this.boxes[r.id] = { min: new THREE.Vector3(r.x0, 0, r.z0), max: new THREE.Vector3(r.x1, WALL_H, r.z1), pos: new THREE.Vector3((r.x0 + r.x1) / 2, 1.35, (r.z0 + r.z1) / 2) };
    for (const r of ROOMS) this.walls(r);
    for (const o of OPENINGS) if (o.kind === 'door') { const d = new Door(o, this.world); this.doors.push(d); this.group.add(d.group); }
    this.trim();
    const solid = new Builder(), glow = new Builder(false);
    const structural = this.world.boxes.length;
    const { cupboards, pictures } = furnish(solid, glow, this.world);
    for (const c of cupboards) { const s = HIDE_SPOTS.find((h) => Math.hypot(h.cam[0] - c.x, h.cam[2] - c.z) < 0.6); if (s) this.cupboards[s.id] = c; this.group.add(c.group); }
    this.pictures(pictures);
    const shades = new Builder(false); this.fixtures(solid, glow, shades);
    for (const m of shades.split((x, z) => roomAt(x, z).id, (id) => this.mat(id, { vertexColors: true, side: THREE.DoubleSide }))) { m.castShadow = false; this.group.add(m); } // cloth shades let light through
    this.group.add(...solid.split((x, z) => roomAt(x, z).id, (id) => this.mat(id, { vertexColors: true })));
    this.glow = glow.mesh(MAT.glow.clone(), false);
    this.group.add(this.glow);
    this.floors(structural); this.eaves();
    this.lighting();
    for (const [x, z] of SQUEAKS) { const d = decal('squeak', 1.1); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.012, z); this.squeaks.add(d); }
    this.group.add(this.squeaks, this.beams.group);
  }
  /** A surface that reflects the room it is in. */
  private mat(id: RoomId, o: Parameters<typeof surface>[0]) { const m = surface({ ...o, box: this.boxes[id] }); m.userData.room = id; this.roomMats.push(m); return m; }
  private pictures(list: Picture[]) {
    list.forEach((p, i) => {
      const r = roomAt(p.x, p.z), m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), this.mat(r.id, { kind: 'paint', map: painting([1, 0, 3, 2, 1, 4, 0, 3][i % 8], p.w, p.h) }));
      if (p.axis === 'x') { const n = p.z < (r.z0 + r.z1) / 2 ? 1 : -1; m.position.set(p.x, p.y, p.z + n * 0.0255); m.rotation.y = n > 0 ? 0 : Math.PI; }
      else { const n = p.x < (r.x0 + r.x1) / 2 ? 1 : -1; m.position.set(p.x + n * 0.0255, p.y, p.z); m.rotation.y = (n * Math.PI) / 2; }
      m.receiveShadow = true; // or the moon would light it through the wall
      this.group.add(m);
    });
  }

  /** Photographs every room once so shiny things have something to reflect. Call with the characters hidden. */
  bakeReflections(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    const old = this.probes; this.probes = [];
    const gen = new THREE.PMREMGenerator(renderer);
    this.sun.shadow.needsUpdate = true; this.fill.intensity = 0;
    for (const r of ROOMS) { this.assign(this.boxes[r.id].pos, 0, true); for (const p of this.pool) { this.shine(p, 1, -1); p.l.shadow.needsUpdate = true; } const t = gen.fromScene(scene, 0.01, 0.05, 40, { size: ENV_SIZE, position: this.boxes[r.id].pos }); this.probes.push(t); this.env[r.id] = t.texture; }
    gen.dispose(); this.focus.x = 1e3;
    for (const m of this.roomMats) m.envMap = this.env[m.userData.room as RoomId];
    old.forEach((p) => p.dispose());
  }
  /** A blank stand-in, so shaders can be compiled in their final form before the real reflections exist. */
  blankReflections(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    const gen = new THREE.PMREMGenerator(renderer), t = gen.fromScene(new THREE.Scene(), 0, 0.1, 10, { size: ENV_SIZE }); gen.dispose(); this.probes.push(t);
    scene.environment = t.texture; for (const m of this.roomMats) m.envMap = t.texture;
  }
  disposeExtras() { this.probes.forEach((p) => p.dispose()); this.skies.forEach((s) => s.dispose()); }

  private walls(r: Room) {
    const mat = this.mat(r.id, { kind: 'floor', ...wallTexture(r) }); mat.userData.wall = true;
    const geos: THREE.BufferGeometry[] = [];
    const side = (wall: 'h' | 'v', at: number, a0: number, a1: number, inward: 1 | -1) => {
      const outer = at === 0 || at === (wall === 'h' ? HOUSE.d : HOUSE.w);
      const piece = (s0: number, s1: number, y0: number, y1: number, solid = true) => {
        if (s1 - s0 < 0.01 || y1 - y0 < 0.01) return;
        const c0 = at, c1 = at + inward * T, mid = (c0 + c1) / 2;
        const g = new THREE.BoxGeometry(wall === 'h' ? s1 - s0 : T, y1 - y0, wall === 'h' ? T : s1 - s0);
        g.translate(wall === 'h' ? (s0 + s1) / 2 : mid, (y0 + y1) / 2, wall === 'h' ? mid : (s0 + s1) / 2);
        const p = g.attributes.position, uv = g.attributes.uv;
        for (let i = 0; i < p.count; i++) uv.setXY(i, (wall === 'h' ? p.getX(i) + p.getZ(i) : p.getZ(i) + p.getX(i)) / WALL_H, p.getY(i) / WALL_H);
        geos.push(g);
        if (!solid) return;
        const back = outer ? at - inward * 0.4 : at;
        if (wall === 'h') this.world.add(s0, back, s1, c1, y1, y0); else this.world.add(back, s0, c1, s1, y1, y0);
      };
      const ops = OPENINGS.filter((o) => o.wall === wall && o.at === at && o.c > a0 && o.c < a1).sort((p, q) => p.c - q.c);
      let s = a0;
      for (const o of ops) {
        const l = o.c - o.w / 2, e = o.c + o.w / 2;
        piece(s, l, 0, WALL_H);
        piece(l, e, o.y1, WALL_H);
        if (o.y0 > 0) {
          piece(l, e, 0, o.y0, false);
          // Glass stops people even though it is a hole in the wall.
          const back = at - inward * 0.4, c1 = at + inward * T;
          if (wall === 'h') this.world.add(l, back, e, c1, o.y1); else this.world.add(back, l, c1, e, o.y1);
        }
        if (o.kind === 'front') this.world.add(at - 0.4, l, at + T, e, o.y1);
        s = e;
      }
      piece(s, a1, 0, WALL_H);
    };
    side('h', r.z0, r.x0, r.x1, 1); side('h', r.z1, r.x0, r.x1, -1);
    side('v', r.x0, r.z0, r.z1, 1); side('v', r.x1, r.z0, r.z1, -1);
    const b = new THREE.Mesh(mergePlain(geos), mat);
    b.receiveShadow = true; b.castShadow = true;
    this.group.add(b);
  }

  private glass = new THREE.MeshStandardMaterial({ color: 0x9fb4c4, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
  private trim() {
    const b = new Builder(), g = new Builder(false);
    const wood = '#4b2d1c', cream = '#d8c9a4';
    for (const o of OPENINGS) {
      const col = o.kind === 'window' ? cream : wood, D = 0.26, F = 0.08;
      const at = (s: number, y: number, len: number, h: number, d: number, c: string, off = 0) =>
        o.wall === 'h' ? b.box(s, y, o.at + off, len, h, d, c) : b.box(o.at + off, y, s, d, h, len, c);
      at(o.c - o.w / 2, o.y0, F, o.y1 - o.y0, D, col); at(o.c + o.w / 2, o.y0, F, o.y1 - o.y0, D, col);
      at(o.c, o.y1 - 0.02, o.w + F, F, D, col);
      if (o.kind === 'window') {
        const inward = o.at === 0 ? 1 : -1;
        at(o.c, o.y0 - 0.05, o.w + 0.24, 0.06, 0.4, col);
        at(o.c, o.y0, 0.04, o.y1 - o.y0, 0.1, col); at(o.c, (o.y0 + o.y1) / 2, o.w, 0.04, 0.1, col);
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.y1 - o.y0), this.glass); pane.position.set(o.wall === 'h' ? o.c : o.at - inward * 0.02, (o.y0 + o.y1) / 2, o.wall === 'h' ? o.at - inward * 0.02 : o.c); if (o.wall === 'v') pane.rotation.y = Math.PI / 2; this.group.add(pane);
        const cur = ['#8c2f39', '#2f6764', '#a77a2f'][Math.floor(o.c) % 3];
        for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const q = o.c + s * (o.w / 2 + 0.17 - i * 0.032), f = inward * (0.17 + (i % 2) * 0.022), h = o.y1 - o.y0 + 0.5; b.cyl(o.wall === 'h' ? q : o.at + f, o.y0 - 0.28, o.wall === 'h' ? o.at + f : q, 0.02, 0.03, h, i % 3 ? cur : new THREE.Color(cur).multiplyScalar(0.7).getStyle(), { m: 'fabric', seg: 10 }); }
        at(o.c, o.y1 + 0.2, o.w + 0.6, 0.04, 0.04, '#c79a45', inward * 0.17);
      }
      if (o.kind === 'front') {
        b.box(0.02, 0, o.c, 0.08, 2.13, o.w, '#8e2f35');
        for (const y of [0.2, 1.15]) for (const s of [-1, 1]) b.box(0.075, y, o.c + s * 0.27, 0.03, 0.72, 0.36, '#a23c41');
        b.sph(0.13, 1.02, o.c + 0.45, 0.05, '#e0b653');
        g.box(0.09, 1.62, o.c, 0.02, 0.36, 0.7, '#2c4256');
        b.box(0.75, 0.005, o.c, 0.7, 0.03, 1.1, '#8b7347');
      }
    }
    this.group.add(...b.split((x, z) => roomAt(x, z).id, (id) => this.mat(id, { vertexColors: true })), g.mesh(MAT.glow, false));
  }

  private fixtures(b: Builder, g: Builder, shade: Builder) {
    for (const r of ROOMS) for (const l of r.light) {
      const long = r.id !== 'hall';
      b.cyl(l.x, WALL_H - 0.04, l.z, 0.09, 0.11, 0.04, '#b38a43');
      b.cyl(l.x, long ? 2.42 : 2.6, l.z, 0.012, 0.012, 0.36, '#2a1d18', { seg: 6 });
      if (long) { this.world.add(l.x - 0.3, l.z - 0.3, l.x + 0.3, l.z + 0.3, 2.5, 2.2); /* only the camera ever gets this high */ shade.lathe(l.x, 2.22, l.z, [[0.325, 0], [0.32, 0.012], [0.24, 0.1], [0.12, 0.21], [0.05, 0.25], [0, 0.255]], r.wallColors[2] === '#dfe6d8' ? '#6f9a92' : '#a8443a', { seg: 40, m: 'paint' }); g.sph(l.x, 2.24, l.z, 0.1, '#ffe2a6'); }
      else g.sph(l.x, 2.56, l.z, 0.14, '#ffdc9c', { sy: 0.75 });
    }
  }

  /** Eaves and corner posts outside the walls, so no sun slips through the seams. */
  private eaves() {
    const b = new Builder(false), W = HOUSE.w, D = HOUSE.d, h = WALL_H - 2.36, c = '#2a1d18';
    for (const z of [-0.16, D + 0.16]) b.box(W / 2, 2.36, z, W + 0.64, h + 0.3, 0.3, c);
    for (const x of [-0.16, W + 0.16]) { b.box(x, 2.36, D / 2, 0.3, h + 0.3, D + 0.64, c); for (const z of [-0.16, D + 0.16]) b.box(x, 0, z, 0.32, WALL_H, 0.32, c); }
    this.group.add(b.mesh(MAT.solid));
  }

  private floors(structural: number) {
    const solids = this.world.boxes;
    for (const r of ROOMS) {
      const inside = solids.filter((o, i) => i >= structural && o.x1 > r.x0 && o.x0 < r.x1 && o.z1 > r.z0 && o.z0 < r.z1)
        .concat(solids.slice(0, structural).filter((o) => !o.door && o.y0 === 0 && o.x1 >= r.x0 && o.x0 <= r.x1 && o.z1 >= r.z0 && o.z0 <= r.z1));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0), this.mat(r.id, { kind: r.floor === 'carpet' ? 'fabric' : 'floor', ...floorTexture(r, inside) }));
      m.rotation.x = -Math.PI / 2; m.position.set((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2); m.receiveShadow = true;
      this.group.add(m);
    }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HOUSE.w + 1.5, HOUSE.d + 1.5), surface({ kind: 'paint', color: 0xb3a593 }));
    (ceil.material as THREE.Material).shadowSide = THREE.DoubleSide; ceil.castShadow = ceil.receiveShadow = true;
    ceil.rotation.x = Math.PI / 2; ceil.position.set(HOUSE.w / 2, WALL_H, HOUSE.d / 2);
    this.group.add(ceil);
  }

  private lighting() {
    this.group.add(this.hemi);
    for (const r of ROOMS) for (const l of r.light) this.lamps.push({ x: l.x, y: r.id === 'hall' ? 2.36 : 2.08, z: l.z, color: new THREE.Color(l.color).lerp(new THREE.Color(0xffdca0), 0.5), base: l.power * 7.5, room: r.id });
    for (let i = 0; i < 5; i++) {
      const p = new THREE.PointLight(0xffffff, 0, 8, 1.75);
      p.castShadow = true; p.shadow.mapSize.set(512, 512); p.shadow.camera.near = 0.08; p.shadow.bias = -0.002; p.shadow.normalBias = 0.03; p.shadow.radius = 2.5; p.shadow.autoUpdate = false;
      this.group.add(p); this.pool.push({ l: p, lamp: i, w: 1, stale: 1 }); this.place(this.pool[i], i);
    }
    this.group.add(this.extra, this.fill);
    const s = this.sun; s.target.position.set(HOUSE.w / 2, 0.5, HOUSE.d / 2); s.position.copy(s.target.position).addScaledVector(SUN, 20); s.castShadow = true;
    const c = s.shadow.camera; c.left = -13; c.right = 13; c.top = 8; c.bottom = -8; c.near = 1; c.far = 40;
    s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0008; s.shadow.normalBias = 0.02; s.shadow.autoUpdate = false;
    this.group.add(s, s.target);
  }

  private place(p: (typeof this.pool)[number], lamp: number) { const o = this.lamps[lamp]; p.lamp = lamp; p.stale = 99; p.l.position.set(o.x, o.y, o.z); p.l.color.copy(o.color); }
  private shine(p: (typeof this.pool)[number], on: number, t: number) { const o = this.lamps[p.lamp]; p.l.intensity = o.base * on * p.w * (t < 0 ? 1 : (1 - 0.3 * this.dusk) * falter(p.lamp, t)); } // t < 0: steady, for the reflection photographs
  /** Hands the pool to the lamps nearest the camera, lamps in the same room first. Swaps fade unless the view jumped. */
  private assign(at: THREE.Vector3, dt: number, jump = at.distanceTo(this.focus) > 4) {
    this.focus.copy(at); const room = roomAt(at.x, at.z).id, held = this.pool.map((p) => p.lamp);
    const want = this.lamps.map((o, i) => ({ i, d: Math.hypot(o.x - at.x, o.z - at.z) - (o.room === room ? 5 : 0) - (held.includes(i) ? 0.8 : 0) })).sort((a, b) => a.d - b.d).slice(0, this.pool.length).map((o) => o.i);
    const free = want.filter((i) => !held.includes(i));
    for (const p of this.pool) {
      const keep = want.includes(p.lamp); p.w = keep ? Math.min(1, p.w + dt * 5) : Math.max(0, p.w - dt * 5);
      if (!keep && (jump || p.w === 0)) { this.place(p, free.shift()!); p.w = jump ? 1 : 0; }
      if (jump) p.w = 1;
    }
  }

  doorNear(x: number, z: number, r: number) { return this.doors.find((d) => Math.hypot(d.x - x, d.z - z) < r); }

  reset(squeaky: boolean, storm = false) {
    this.doors.forEach((d) => d.reset()); Object.values(this.cupboards).forEach((c) => c.reset());
    this.squeaks.visible = squeaky; this.storm = storm; this.bolt = 0; this.nextBolt = 5; this.dusk = 0;
    this.power = this.powerTarget = 1; this.pool.forEach((l) => (l.stale = 99));
  }

  /** `movers` are the people walking about: only lamps near something that moves redraw their shadows. */
  update(dt: number, t: number, movers: { x: number; z: number }[] = [], eye: THREE.Vector3 = this.focus) {
    this.assign(eye, dt);
    const busy: { x: number; z: number }[] = [...movers];
    for (const d of this.doors) { d.update(dt); if (d.moving) busy.push(d); }
    for (const c of Object.values(this.cupboards)) { c.update(dt); if (c.moving) busy.push(c); }
    this.power = damp(this.power, this.powerTarget, 5, dt);
    const cutting = Math.abs(this.power - this.powerTarget) > 0.08;
    const flick = cutting ? 0.4 + Math.random() * 0.6 : 1, on = this.power * flick;
    this.pool.forEach((o) => { this.shine(o, on, t); for (const m of busy) { const d = Math.hypot(m.x - o.l.position.x, m.z - o.l.position.z); if (d < 7.5) o.stale += 1 / (1 + d); } });
    const her = movers[0], dark = this.power < 0.5 && her;
    if (dark) { this.extra.position.set(her.x, 1.5, her.z); this.extra.color.set(0xffb060); this.extra.intensity = (0.5 - this.power) * 7 * (0.94 + 0.06 * Math.sin(t * 11)); }
    else { this.extra.position.set(17.5, 1, 14); this.extra.color.set(0x7fb7ff); this.extra.intensity = Math.max(0, this.power * 2 - 1) * (1.5 + Math.sin(t * 13) * 0.3 + Math.sin(t * 4.7) * 0.4); }
    if (this.storm) {
      if ((this.nextBolt -= dt) <= 0) { this.nextBolt = 8 + Math.random() * 13; this.bolt = 1; this.onThunder(); }
      this.bolt = Math.max(0, this.bolt - dt * 1.5);
    }
    // Lightning stutters: two or three quick flashes, then dark.
    const near = this.lamps.findIndex((o) => o.room === roomAt(eye.x, eye.z).id);
    const flash = this.storm ? this.bolt * (Math.sin(this.bolt * 34) > -0.2 ? 1 : 0.15) : 0, moon = this.storm ? 0 : 1 - this.dusk * 0.4;
    this.sun.color.set(this.storm ? 0xbfd0ff : MOON);
    this.sun.intensity = !this.shadows ? 0 : this.storm ? 0.12 + flash * 7 : 1.9 * moon;
    this.beams.set(t, this.storm ? flash * 0.5 : moon * 0.8, this.sun.color);
    this.hemi.intensity = 0.34 + 0.14 * this.power + flash * 0.5;
    this.glass.opacity = 0.1; (this.glow.material as THREE.MeshBasicMaterial).color.setScalar(0.03 + 1.25 * on * falter(near, t));
    const refl = 0.07 + 0.42 * on + flash * 0.3; for (const m of this.roomMats) m.envMapIntensity = refl * (m.userData.wall ? 0.7 : 1);
    this.reflect = refl; this.skyLight = this.storm ? 0.25 + flash * 2.2 : 0.9;
  }
  reflect = 1; skyLight = 1;
  /** Picks which shadow maps to redraw this frame: at most two lamps, the most disturbed first. */
  scheduleShadows() {
    if (this.frame++ % 2 === 0) this.sun.shadow.needsUpdate = true;
    const q = this.pool.filter((l) => l.stale > 0 && l.l.intensity > 0.05).sort((a, b) => b.stale - a.stale).slice(0, 2);
    for (const l of q) { l.l.shadow.needsUpdate = true; l.stale = 0; }
  }
}
const ENV_SIZE = 128;
const MOON = 0x8fb4dc;
/** Old wiring: now and then a bulb sags and recovers. Soft and seldom, so it never strobes. */
const falter = (i: number, t: number) => 0.96 + 0.04 * Math.sin(t * 5 + i * 2) - 0.45 * THREE.MathUtils.smoothstep(Math.sin(t * 0.43 + i * 2.1) * Math.sin(t * 0.171 + i * 5.3), 0.72, 0.9) * (0.6 + 0.4 * Math.sin(t * 7 + i));

function mergePlain(geos: THREE.BufferGeometry[]) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (const g0 of geos) { const g = g0.toNonIndexed(); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array); g.dispose(); g0.dispose(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
