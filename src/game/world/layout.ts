import type { ChoreId, RoomId } from '../config';

/**
 * Floor plan (metres, x = east, z = south):
 *
 *   kitchen | bathroom | bedroom      z 0    - 6.5
 *   ------------ hall -----------     z 6.5  - 8.5
 *   living  | laundry  | den          z 8.5  - 15
 *
 * Every room has two exits, so the player can always loop round Harold.
 */
export const WALL_H = 2.8;
export const HOUSE = { w: 20, d: 15 };

export interface Room {
  id: RoomId; name: string;
  x0: number; z0: number; x1: number; z1: number;
  floor: 'wood' | 'checker' | 'tile' | 'carpet' | 'runner' | 'slate';
  floorColors: [string, string];
  wall: 'stripes' | 'dots' | 'tiles' | 'diamonds' | 'panel';
  wallColors: [string, string, string];
  light: { x: number; z: number; color: number; power: number }[];
  /** Places Harold walks to when he patrols this room. */
  patrol: [number, number][];
}

export const ROOMS: Room[] = [
  { id: 'kitchen', name: 'Kitchen', x0: 0, z0: 0, x1: 7, z1: 6.5, floor: 'checker', floorColors: ['#d9cdb0', '#4f7d76'], wall: 'tiles', wallColors: ['#cfc08e', '#b9a874', '#8fb0a2'], light: [{ x: 3.3, z: 3.2, color: 0xffcf8a, power: 1 }], patrol: [[1.4, 5.2], [3.3, 2.0], [5.4, 3.3]] },
  { id: 'bathroom', name: 'Bathroom', x0: 7, z0: 0, x1: 12, z1: 6.5, floor: 'tile', floorColors: ['#b9cfc9', '#8fb1ad'], wall: 'tiles', wallColors: ['#a9c9c2', '#93b8b1', '#dfe6d8'], light: [{ x: 9.6, z: 3.2, color: 0xe4f1d2, power: 0.8 }], patrol: [[9.6, 2.3], [9.6, 5.2]] },
  { id: 'bedroom', name: 'Bedroom', x0: 12, z0: 0, x1: 20, z1: 6.5, floor: 'wood', floorColors: ['#8a5a3b', '#6f452c'], wall: 'dots', wallColors: ['#a4606a', '#8d4d58', '#e7c9a4'], light: [{ x: 16.2, z: 3.6, color: 0xffb273, power: 0.95 }], patrol: [[14, 3], [18.2, 4.6], [16.2, 4.2]] },
  { id: 'hall', name: 'Hallway', x0: 0, z0: 6.5, x1: 20, z1: 8.5, floor: 'runner', floorColors: ['#7a4d31', '#8e2f35'], wall: 'panel', wallColors: ['#6f7f63', '#5d6d53', '#4a3325'], light: [{ x: 4.6, z: 7.5, color: 0xffc27a, power: 0.6 }, { x: 14.6, z: 7.5, color: 0xffc27a, power: 0.6 }], patrol: [[2, 7.5], [10, 7.3], [17.5, 7.5]] },
  { id: 'living', name: 'Living Room', x0: 0, z0: 8.5, x1: 10, z1: 15, floor: 'wood', floorColors: ['#9a6a40', '#7d5230'], wall: 'stripes', wallColors: ['#c98f3d', '#b87d30', '#5b3a25'], light: [{ x: 2.8, z: 11.8, color: 0xffb469, power: 0.95 }, { x: 7.2, z: 11.6, color: 0xffc58a, power: 0.8 }], patrol: [[6.5, 11.4], [3, 9.6], [8.7, 11]] },
  { id: 'laundry', name: 'Laundry Room', x0: 10, z0: 8.5, x1: 15, z1: 15, floor: 'slate', floorColors: ['#7d8288', '#6a6f77'], wall: 'panel', wallColors: ['#8fa3ad', '#7b909b', '#e3dcc6'], light: [{ x: 12.6, z: 12, color: 0xd9ecff, power: 0.8 }], patrol: [[12.5, 12.8], [13.6, 9.7]] },
  { id: 'den', name: "Harold's Den", x0: 15, z0: 8.5, x1: 20, z1: 15, floor: 'carpet', floorColors: ['#5b3a34', '#4a2e2a'], wall: 'diamonds', wallColors: ['#4d5a3d', '#3f4b32', '#3a2619'], light: [{ x: 17.5, z: 11.2, color: 0xff9d55, power: 0.75 }], patrol: [[16.4, 10.4], [18.8, 13.6]] },
];

export const roomById = (id: RoomId) => ROOMS.find((r) => r.id === id)!;
export function roomAt(x: number, z: number): Room {
  return ROOMS.find((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) ?? roomById('hall');
}

/** `h` walls run along x at z = at. `v` walls run along z at x = at. */
export interface Opening {
  id: string; wall: 'h' | 'v'; at: number; c: number; w: number;
  y0: number; y1: number;
  kind: 'door' | 'arch' | 'window' | 'front';
  /** Which way the door swings: +1 toward +z/+x, -1 toward -z/-x. */
  swing?: 1 | -1;
}
const door = (id: string, wall: 'h' | 'v', at: number, c: number, swing: 1 | -1): Opening => ({ id, wall, at, c, w: 1.15, y0: 0, y1: 2.15, kind: 'door', swing });
const win = (id: string, wall: 'h' | 'v', at: number, c: number, w: number): Opening => ({ id, wall, at, c, w, y0: 1.15, y1: 2.2, kind: 'window' });

export const OPENINGS: Opening[] = [
  door('kitchen', 'h', 6.5, 1.4, -1),
  { id: 'kitchenArch', wall: 'h', at: 6.5, c: 5.4, w: 1.5, y0: 0, y1: 2.25, kind: 'arch' },
  door('bathroom', 'h', 6.5, 8.8, -1),
  door('ensuite', 'v', 12, 1.6, 1),
  door('bedroom', 'h', 6.5, 14.5, -1),
  { id: 'livingArch', wall: 'h', at: 8.5, c: 3, w: 1.9, y0: 0, y1: 2.25, kind: 'arch' },
  door('living', 'h', 8.5, 8.4, 1),
  door('livingLaundry', 'v', 10, 12.6, 1),
  door('laundry', 'h', 8.5, 12.5, 1),
  door('laundryDen', 'v', 15, 10, 1),
  door('den', 'h', 8.5, 17.5, 1),
  { id: 'front', wall: 'v', at: 0, c: 7.5, w: 1.15, y0: 0, y1: 2.15, kind: 'front' },
  win('wKitchen', 'h', 0, 2.6, 1.5),
  win('wBath', 'h', 0, 10.6, 0.8),
  win('wBed1', 'h', 0, 13.6, 1.2),
  win('wBed2', 'h', 0, 18.6, 1.2),
  win('wLiving1', 'h', 15, 2.6, 1.6),
  win('wLiving2', 'v', 0, 10, 1.2),
  win('wLaundry', 'h', 15, 11.4, 1),
  win('wDen', 'v', 20, 13.2, 1.2),
];

export interface HideSpot {
  id: string; name: string; room: RoomId;
  /** Where she stands to climb in (and where Harold stands to look inside). */
  stand: [number, number];
  /** Peeking camera position and the direction it faces. */
  cam: [number, number, number]; yaw: number;
  view: 'slats' | 'under' | 'curtain' | 'lid';
}

const PI = Math.PI;
export const HIDE_SPOTS: HideSpot[] = [
  { id: 'pantry', name: 'the pantry', room: 'kitchen', stand: [5.75, 2.2], cam: [6.12, 1.4, 2.2], yaw: -PI / 2, view: 'slats' },
  { id: 'tub', name: 'the shower curtain', room: 'bathroom', stand: [8.45, 1.2], cam: [8.1, 1.35, 1.2], yaw: PI / 2, view: 'curtain' },
  { id: 'linen', name: 'the linen cabinet', room: 'bathroom', stand: [8.15, 4.1], cam: [7.78, 1.35, 4.1], yaw: PI / 2, view: 'slats' },
  { id: 'bed', name: 'the bed', room: 'bedroom', stand: [14.8, 1.6], cam: [15.12, 0.24, 1.6], yaw: -PI / 2, view: 'under' },
  { id: 'wardrobe', name: 'the wardrobe', room: 'bedroom', stand: [18.75, 2.9], cam: [19.12, 1.4, 2.9], yaw: -PI / 2, view: 'slats' },
  { id: 'trunk', name: 'the blanket trunk', room: 'living', stand: [8.9, 13.75], cam: [8.9, 0.78, 14.12], yaw: PI, view: 'lid' },
  { id: 'laundryCupboard', name: 'the utility cupboard', room: 'laundry', stand: [13.6, 13.75], cam: [13.6, 1.4, 14.12], yaw: PI, view: 'slats' },
  { id: 'hallCloset', name: 'the coat closet', room: 'hall', stand: [18.75, 7.5], cam: [19.12, 1.4, 7.5], yaw: -PI / 2, view: 'slats' },
];

export type ActionAnim = 'wash' | 'wipe' | 'scrub' | 'sweep' | 'mop' | 'tidy' | 'gather' | 'fold' | 'iron' | 'vacuum' | 'press' | 'dust' | 'cook';
export type LoopSound = 'water' | 'broom' | 'mop' | 'cloth' | 'squeak' | 'sizzle' | 'vacuum' | 'steam' | 'clink' | 'none';

export interface ChoreDef {
  id: ChoreId; room: RoomId; label: string; prompt: string;
  /** Seconds of work at normal pace. */
  time: number;
  /** Radius in metres at which Harold can hear it. */
  noise: number;
  points: number;
  stand: [number, number]; yaw: number;
  /** Where the marker floats. */
  marker: [number, number, number];
  anim: ActionAnim; sound: LoopSound;
}

export const CHORES: Record<ChoreId, ChoreDef> = {
  dishes: { id: 'dishes', room: 'kitchen', label: 'Wash the dishes', prompt: 'wash dishes', time: 7, noise: 5, points: 150, stand: [2.6, 1.12], yaw: PI, marker: [2.6, 1.5, 0.45], anim: 'wash', sound: 'water' },
  spill: { id: 'spill', room: 'kitchen', label: 'Clean up spilled food', prompt: 'clean up the spill', time: 5, noise: 1.5, points: 100, stand: [5.3, 5.25], yaw: PI, marker: [5.3, 0.7, 4.65], anim: 'scrub', sound: 'cloth' },
  cook: { id: 'cook', room: 'kitchen', label: 'Cook the pot roast', prompt: 'cook dinner', time: 8.5, noise: 5.5, points: 200, stand: [4.3, 1.12], yaw: PI, marker: [4.3, 1.6, 0.45], anim: 'cook', sound: 'sizzle' },
  sweep: { id: 'sweep', room: 'living', label: 'Sweep the floor', prompt: 'sweep the floor', time: 7, noise: 4, points: 150, stand: [6.4, 13.1], yaw: PI, marker: [6.4, 0.8, 12.4], anim: 'sweep', sound: 'broom' },
  organize: { id: 'organize', room: 'living', label: 'Organize the furniture', prompt: 'tidy up', time: 6, noise: 3.5, points: 130, stand: [6.3, 10.6], yaw: PI, marker: [6.3, 0.9, 9.9], anim: 'tidy', sound: 'clink' },
  dust: { id: 'dust', room: 'living', label: 'Dust the bookshelf', prompt: 'dust the shelf', time: 5, noise: 1, points: 100, stand: [5, 14.08], yaw: 0, marker: [5, 2.1, 14.5], anim: 'dust', sound: 'cloth' },
  bed: { id: 'bed', room: 'bedroom', label: 'Make the bed', prompt: 'make the bed', time: 6, noise: 1.5, points: 130, stand: [16.2, 2.68], yaw: PI, marker: [16.2, 1.2, 1.6], anim: 'tidy', sound: 'cloth' },
  clothes: { id: 'clothes', room: 'bedroom', label: 'Fold the scattered clothes', prompt: 'fold clothes', time: 6.5, noise: 1.5, points: 130, stand: [13.5, 4.85], yaw: PI, marker: [13.5, 0.8, 4.2], anim: 'fold', sound: 'cloth' },
  mirror: { id: 'mirror', room: 'bathroom', label: 'Clean the mirror', prompt: 'clean the mirror', time: 5.5, noise: 4, points: 120, stand: [11.02, 4.45], yaw: PI / 2, marker: [11.75, 2.2, 4.3], anim: 'wipe', sound: 'squeak' },
  sink: { id: 'sink', room: 'bathroom', label: 'Scrub the sink', prompt: 'scrub the sink', time: 5, noise: 3, points: 110, stand: [11.02, 3.3], yaw: PI / 2, marker: [11.5, 1.35, 3.3], anim: 'wash', sound: 'water' },
  mop: { id: 'mop', room: 'bathroom', label: 'Mop the floor', prompt: 'mop the floor', time: 7, noise: 3, points: 150, stand: [9.7, 3.7], yaw: PI, marker: [9.7, 0.8, 3], anim: 'mop', sound: 'mop' },
  washer: { id: 'washer', room: 'laundry', label: 'Start the washing machine', prompt: 'start the washing machine', time: 3, noise: 3, points: 120, stand: [11.35, 13.78], yaw: 0, marker: [11.35, 1.4, 14.5], anim: 'press', sound: 'clink' },
  fold: { id: 'fold', room: 'laundry', label: 'Fold the laundry', prompt: 'fold laundry', time: 7.5, noise: 1, points: 150, stand: [13.82, 12.4], yaw: PI / 2, marker: [14.5, 1.5, 12.4], anim: 'fold', sound: 'cloth' },
  iron: { id: 'iron', room: 'laundry', label: 'Iron his shirts', prompt: 'iron shirts', time: 7, noise: 3.5, points: 150, stand: [12.4, 11.8], yaw: PI, marker: [12.4, 1.5, 11.2], anim: 'iron', sound: 'steam' },
  vacuum: { id: 'vacuum', room: 'hall', label: 'Vacuum the hallway', prompt: 'vacuum the carpet', time: 7.5, noise: 9, points: 220, stand: [7, 7.45], yaw: PI / 2, marker: [7.4, 1.2, 7.45], anim: 'vacuum', sound: 'vacuum' },
  mugs: { id: 'mugs', room: 'den', label: 'Collect his dirty mugs', prompt: 'collect the mugs', time: 4.5, noise: 3.5, points: 220, stand: [18.6, 12.72], yaw: PI, marker: [18.6, 1.2, 12.1], anim: 'gather', sound: 'clink' },
};

export const SQUEAKS: [number, number][] = [[4.4, 7.5], [11.7, 7.3], [16, 7.6], [8.4, 9.9], [1.4, 4.7], [14.5, 5.4], [9, 12.6]];

export const PLAYER_START = { x: 5.4, z: 5.7, yaw: PI };
export const RECLINER = { seat: [17.5, 12.12] as [number, number], front: [17.5, 13.05] as [number, number], yaw: 0 };
export const FRONT_DOOR = { x: 0.75, z: 7.5 };
