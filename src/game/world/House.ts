import * as THREE from 'three';
import { CollisionWorld } from '../physics/Collision';
import { damp, type RoomId } from '../config';
import { Builder, MAT } from './Builder';
import { Door } from './Door';
import { HOUSE, OPENINGS, ROOMS, SQUEAKS, WALL_H, type Room } from './layout';
import { decal, floorTexture, wallTexture } from './textures';
import { furnish } from './furniture';

const T = 0.1; // each room owns half of the wall between it and its neighbour

export class House {
  readonly group = new THREE.Group();
  readonly world = new CollisionWorld();
  readonly doors: Door[] = [];
  readonly squeaks = new THREE.Group();
  private lights: { l: THREE.PointLight; base: number; room: RoomId }[] = [];
  private glow!: THREE.Mesh;
  private tv!: THREE.PointLight;
  private hemi = new THREE.HemisphereLight(0xb9a6d8, 0x4a2f28, 0.75);
  readonly moon = new THREE.DirectionalLight(0xa9b8ff, 0.7);
  /** 1 = mains on, 0 = blackout. Eased, so outages flicker down. */
  power = 1;
  powerTarget = 1;

  constructor() {
    for (const r of ROOMS) this.walls(r);
    for (const o of OPENINGS) if (o.kind === 'door') { const d = new Door(o, this.world); this.doors.push(d); this.group.add(d.group); }
    this.trim();
    const solid = new Builder(), glow = new Builder(false);
    const structural = this.world.boxes.length;
    furnish(solid, glow, this.world);
    this.fixtures(solid, glow);
    this.group.add(solid.mesh(MAT.solid));
    this.glow = glow.mesh(MAT.glow.clone(), false);
    this.group.add(this.glow);
    this.floors(structural);
    this.lighting();
    for (const [x, z] of SQUEAKS) { const d = decal('squeak', 1.1); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.012, z); this.squeaks.add(d); }
    this.group.add(this.squeaks);
  }

  private walls(r: Room) {
    const mat = new THREE.MeshLambertMaterial({ map: wallTexture(r) });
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
        const pane = (y0: number, y1: number, c: string) => o.wall === 'h' ? g.box(o.c, y0, o.at - inward * 0.02, o.w, y1 - y0, 0.02, c) : g.box(o.at - inward * 0.02, y0, o.c, 0.02, y1 - y0, o.w, c);
        const n = 5, cols = ['#d9743f', '#b75a4d', '#7d4666', '#4d3a68', '#2f2c57'];
        for (let i = 0; i < n; i++) pane(o.y0 + ((o.y1 - o.y0) * i) / n, o.y0 + ((o.y1 - o.y0) * (i + 1)) / n, cols[i]);
        const cur = ['#8c2f39', '#2f6764', '#a77a2f'][Math.floor(o.c) % 3];
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) at(o.c + s * (o.w / 2 + 0.16 - i * 0.075), o.y0 - 0.28, 0.07, o.y1 - o.y0 + 0.5, 0.07, i % 2 ? cur : new THREE.Color(cur).multiplyScalar(0.75).getStyle(), inward * (0.17 + (i % 2) * 0.025));
        at(o.c, o.y1 + 0.2, o.w + 0.6, 0.04, 0.04, '#c79a45', inward * 0.17);
      }
      if (o.kind === 'front') {
        b.box(0.02, 0, o.c, 0.08, 2.13, o.w, '#8e2f35');
        for (const y of [0.2, 1.15]) for (const s of [-1, 1]) b.box(0.075, y, o.c + s * 0.27, 0.03, 0.72, 0.36, '#a23c41');
        b.sph(0.13, 1.02, o.c + 0.45, 0.05, '#e0b653');
        g.box(0.09, 1.62, o.c, 0.02, 0.36, 0.7, '#d9743f');
        b.box(0.75, 0.005, o.c, 0.7, 0.03, 1.1, '#8b7347');
      }
    }
    this.group.add(b.mesh(MAT.solid), g.mesh(MAT.glow, false));
  }

  private fixtures(b: Builder, g: Builder) {
    for (const r of ROOMS) for (const l of r.light) {
      const long = r.id !== 'hall';
      b.cyl(l.x, WALL_H - 0.04, l.z, 0.09, 0.11, 0.04, '#b38a43');
      b.cyl(l.x, long ? 2.42 : 2.6, l.z, 0.012, 0.012, 0.36, '#2a1d18', { seg: 6 });
      if (long) { b.cyl(l.x, 2.24, l.z, 0.1, 0.32, 0.22, r.wallColors[2] === '#dfe6d8' ? '#6f9a92' : '#8e2f35', { seg: 18 }); g.sph(l.x, 2.24, l.z, 0.1, '#ffe2a6'); }
      else g.sph(l.x, 2.56, l.z, 0.14, '#ffdc9c', { sy: 0.75 });
    }
  }

  private floors(structural: number) {
    const solids = this.world.boxes;
    for (const r of ROOMS) {
      const inside = solids.filter((o, i) => i >= structural && o.x1 > r.x0 && o.x0 < r.x1 && o.z1 > r.z0 && o.z0 < r.z1)
        .concat(solids.slice(0, structural).filter((o) => !o.door && o.y0 === 0 && o.x1 >= r.x0 && o.x0 <= r.x1 && o.z1 >= r.z0 && o.z0 <= r.z1));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0), new THREE.MeshLambertMaterial({ map: floorTexture(r, inside) }));
      m.rotation.x = -Math.PI / 2; m.position.set((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2); m.receiveShadow = true;
      this.group.add(m);
    }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HOUSE.w, HOUSE.d), new THREE.MeshLambertMaterial({ color: 0x8f7f72 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.set(HOUSE.w / 2, WALL_H, HOUSE.d / 2);
    this.group.add(ceil);
  }

  private lighting() {
    this.group.add(this.hemi);
    for (const r of ROOMS) for (const l of r.light) {
      const p = new THREE.PointLight(l.color, 0, 8.5, 1.7);
      p.position.set(l.x, 2.05, l.z);
      this.group.add(p);
      this.lights.push({ l: p, base: l.power * 11, room: r.id });
    }
    this.tv = new THREE.PointLight(0x7fb7ff, 1.6, 4, 1.8);
    this.tv.position.set(17.5, 1, 14);
    this.group.add(this.tv);
    // The ceiling does not cast shadows, so this reads as soft light raking through the house.
    this.moon.position.set(HOUSE.w / 2 + 4, 14, HOUSE.d / 2 - 5);
    this.moon.target.position.set(HOUSE.w / 2, 0, HOUSE.d / 2);
    this.moon.castShadow = true;
    const c = this.moon.shadow.camera; c.left = -12; c.right = 12; c.top = 11; c.bottom = -11; c.near = 2; c.far = 30;
    this.moon.shadow.mapSize.set(2048, 2048); this.moon.shadow.bias = -0.0006; this.moon.shadow.normalBias = 0.03;
    this.group.add(this.moon, this.moon.target);
  }

  doorNear(x: number, z: number, r: number) { return this.doors.find((d) => Math.hypot(d.x - x, d.z - z) < r); }

  reset(squeaky: boolean) {
    this.doors.forEach((d) => d.reset());
    this.squeaks.visible = squeaky;
    this.power = this.powerTarget = 1;
  }

  update(dt: number, t: number) {
    for (const d of this.doors) d.update(dt);
    this.power = damp(this.power, this.powerTarget, 5, dt);
    const cutting = Math.abs(this.power - this.powerTarget) > 0.08;
    const flick = cutting ? 0.4 + Math.random() * 0.6 : 1;
    this.lights.forEach(({ l, base }, i) => { l.intensity = base * this.power * flick * (0.97 + 0.03 * Math.sin(t * 9 + i * 2)); });
    this.tv.intensity = this.power * (1.3 + Math.sin(t * 13) * 0.3 + Math.sin(t * 4.7) * 0.4);
    this.hemi.intensity = 0.42 + 0.4 * this.power;
    this.moon.intensity = 0.5 + 0.25 * this.power;
    (this.glow.material as THREE.MeshBasicMaterial).color.setScalar(0.06 + 0.94 * this.power * flick);
  }
}

function mergePlain(geos: THREE.BufferGeometry[]) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (const g0 of geos) { const g = g0.toNonIndexed(); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array); g.dispose(); g0.dispose(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
