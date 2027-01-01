import * as THREE from 'three';
import type { ChoreId, RoomId } from '../config';
import { CHORES, roomById, type ChoreDef } from '../world/layout';
import type { ChoreView } from '../../store/gameStore';
import { buildChoreProps } from './choreProps';

const FLOOR_JOBS: ChoreId[] = ['sweep', 'mop', 'spill'];

/** Owns which chores exist today, how far along each one is, and the mess you see for it. */
export class ChoreManager {
  readonly group = new THREE.Group();
  active: ChoreDef | null = null;
  private props = buildChoreProps();
  private today: ChoreId[] = [];
  private progress = {} as Record<ChoreId, number>;
  private markers = {} as Record<ChoreId, THREE.Sprite>;

  constructor() {
    const map = markerTexture();
    for (const id of Object.keys(CHORES) as ChoreId[]) {
      const c = CHORES[id], s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
      s.position.set(...c.marker); s.scale.setScalar(0.26);
      this.markers[id] = s; this.group.add(this.props[id].group, s);
      this.progress[id] = 1;
    }
  }
  setDay(ids: ChoreId[]) {
    this.today = ids; this.active = null;
    for (const id of Object.keys(CHORES) as ChoreId[]) { this.progress[id] = ids.includes(id) ? 0 : 1; this.props[id].set(this.progress[id], 0); }
  }
  isDone(id: ChoreId) { return this.progress[id] >= 1; }
  progressOf(id: ChoreId) { return this.progress[id]; }
  get pending() { return this.today.filter((id) => !this.isDone(id)); }
  get allDone() { return this.pending.length === 0; }
  undoneIn(room: RoomId) { const id = this.pending.find((i) => CHORES[i].room === room); return id ? CHORES[id].label : null; }

  begin(id: ChoreId) { this.active = CHORES[id]; }
  /** Progress is kept, so being interrupted is annoying rather than fatal. */
  cancel() { this.active = null; }

  /** Returns the chore that was finished this frame, if any. */
  update(dt: number, t: number, rushing: boolean, player: { x: number; z: number }): ChoreDef | null {
    let finished: ChoreDef | null = null;
    const a = this.active;
    if (a) {
      this.progress[a.id] = Math.min(1, this.progress[a.id] + (dt / a.time) * (rushing ? 1.75 : 1));
      if (this.isDone(a.id)) { finished = a; this.active = null; }
    }
    for (const id of this.today) {
      this.props[id].set(this.progress[id], t);
      const m = this.markers[id], c = CHORES[id];
      m.position.y = c.marker[1] + Math.sin(t * 3 + c.marker[0]) * 0.05;
      m.material.opacity = Math.min(1, Math.max(0, 1.25 - Math.hypot(player.x - c.marker[0], player.z - c.marker[2]) / 7));
    }
    for (const id in this.markers) this.markers[id as ChoreId].visible = this.today.includes(id as ChoreId) && !this.isDone(id as ChoreId) && a?.id !== id;
    return finished;
  }

  /** Overrides which chores are flagged: Harold has to go and look. */
  mark(shown: (id: ChoreId) => boolean) { for (const id of this.today) this.markers[id].visible = shown(id); }

  /** Friday's muddy boots: undo one finished floor job in the room Harold is standing in. */
  muddy(room: RoomId): ChoreDef | null {
    const id = this.today.find((i) => FLOOR_JOBS.includes(i) && this.isDone(i) && CHORES[i].room === room);
    if (!id) return null;
    this.progress[id] = 0;
    return CHORES[id];
  }
  view(): ChoreView[] { return this.today.map((id) => ({ id, label: CHORES[id].label, room: CHORES[id].room, roomName: roomById(CHORES[id].room).name, done: this.isDone(id) })); }
}

function markerTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
  g.translate(64, 64); g.fillStyle = '#1b1420'; g.beginPath(); g.arc(0, 0, 52, 0, 7); g.fill(); g.fillStyle = '#ffc94a'; g.beginPath(); g.arc(0, 0, 43, 0, 7); g.fill();
  g.strokeStyle = '#1b1420'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -24); g.lineTo(0, 6); g.stroke(); g.fillStyle = '#1b1420'; g.beginPath(); g.arc(0, 24, 7, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
