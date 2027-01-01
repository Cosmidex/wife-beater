/** All balance numbers live here so the game can be tuned without touching logic. */

export type RoomId = 'kitchen' | 'bathroom' | 'bedroom' | 'living' | 'laundry' | 'den' | 'hall';

export type ChoreId =
  | 'dishes' | 'spill' | 'cook' | 'sweep' | 'organize' | 'dust' | 'bed' | 'clothes'
  | 'mirror' | 'sink' | 'mop' | 'washer' | 'fold' | 'iron' | 'vacuum' | 'mugs';

export const PLAYER = {
  radius: 0.28,
  walk: 2.3,
  run: 4.3,
  crouch: 1.2,
  staminaDrain: 16,
  staminaRegen: 15,
  breathDrain: 21,
  rushDrain: 13,
  noise: { walk: 2.2, run: 6.5, crouch: 0 },
};

export interface DayConfig {
  day: number;
  name: string;
  twist: string;
  time: number;
  chores: ChoreId[];
  husband: {
    patrolSpeed: number;
    searchSpeed: number;
    chaseSpeed: number;
    sight: number;
    detect: number;
    hearing: number;
    /** Seconds in the recliner before the first patrol. */
    firstIdle: number;
    idleChance: number;
    /** 0 = fixed route, 1 = fully random. */
    randomness: number;
    /** Chance that a patrol leg goes to the room the player is in. */
    hunch: number;
    /** Chance to open each hiding place near where she vanished. */
    checkHide: number;
    /** Chance to open a hiding place on an ordinary patrol stop. */
    patrolCheck: number;
  };
  squeaky: boolean;
  /** Seconds into the day when the power dies (null = never). */
  blackoutAt: number | null;
  flickers: boolean;
  muddyBoots: boolean;
  /** After the chores, get out of the front door instead of waiting for the clock. */
  escape: boolean;
}

export const DAYS: DayConfig[] = [
  {
    day: 1, name: 'Monday', time: 210,
    twist: 'Harold is passed out in his recliner. Learn the house while he snores.',
    chores: ['dishes', 'sweep', 'bed', 'mirror', 'washer'],
    husband: { patrolSpeed: 1.35, searchSpeed: 1.8, chaseSpeed: 2.7, sight: 7.5, detect: 0.7, hearing: 0.85, firstIdle: 24, idleChance: 0.3, randomness: 0, hunch: 0, checkHide: 0.15, patrolCheck: 0 },
    squeaky: false, blackoutAt: null, flickers: false, muddyBoots: false, escape: false,
  },
  {
    day: 2, name: 'Tuesday', time: 202,
    twist: 'The floorboards have started to squeak. Crouch over the cracked planks.',
    chores: ['dishes', 'spill', 'organize', 'clothes', 'mop', 'washer', 'fold'],
    husband: { patrolSpeed: 1.5, searchSpeed: 2.05, chaseSpeed: 2.9, sight: 8.2, detect: 0.8, hearing: 0.95, firstIdle: 14, idleChance: 0.22, randomness: 0.3, hunch: 0.05, checkHide: 0.3, patrolCheck: 0 },
    squeaky: true, blackoutAt: null, flickers: false, muddyBoots: false, escape: false,
  },
  {
    day: 3, name: 'Wednesday', time: 196,
    twist: 'Harold has learned about the wardrobes. Hold your breath when he checks one.',
    chores: ['dishes', 'cook', 'sweep', 'dust', 'bed', 'mirror', 'sink', 'iron', 'vacuum'],
    husband: { patrolSpeed: 1.65, searchSpeed: 2.3, chaseSpeed: 3.0, sight: 8.4, detect: 0.86, hearing: 1, firstIdle: 9, idleChance: 0.15, randomness: 0.55, hunch: 0.08, checkHide: 0.5, patrolCheck: 0.2 },
    squeaky: true, blackoutAt: null, flickers: false, muddyBoots: false, escape: false,
  },
  {
    day: 4, name: 'Thursday', time: 192,
    twist: 'A storm is coming and the fuse box is older than Harold. He owns a flashlight.',
    chores: ['spill', 'cook', 'organize', 'dust', 'clothes', 'sink', 'mop', 'washer', 'fold', 'iron', 'mugs'],
    husband: { patrolSpeed: 1.75, searchSpeed: 2.4, chaseSpeed: 3.1, sight: 8.6, detect: 0.91, hearing: 1, firstIdle: 8, idleChance: 0.1, randomness: 0.75, hunch: 0.11, checkHide: 0.55, patrolCheck: 0.24 },
    squeaky: true, blackoutAt: 28, flickers: false, muddyBoots: false, escape: false,
  },
  {
    day: 5, name: 'Friday', time: 188,
    twist: 'Muddy boots, bad wiring, worse mood. Finish the list, then walk out the front door for good.',
    chores: ['dishes', 'spill', 'sweep', 'organize', 'bed', 'clothes', 'mirror', 'mop', 'washer', 'fold', 'vacuum', 'mugs'],
    husband: { patrolSpeed: 1.85, searchSpeed: 2.5, chaseSpeed: 3.2, sight: 8.7, detect: 0.93, hearing: 1, firstIdle: 8, idleChance: 0.05, randomness: 0.9, hunch: 0.13, checkHide: 0.6, patrolCheck: 0.28 },
    squeaky: true, blackoutAt: null, flickers: true, muddyBoots: true, escape: true,
  },
];

/** Harold's legs when the player is wearing them. */
export const HUSBAND = {
  radius: 0.3,
  creep: 1,
  walk: 2.1,
  run: 3.75,
  staminaDrain: 17,
  staminaRegen: 12,
  /** How far off Dottie can hear him. */
  noise: { creep: 0.9, walk: 6, run: 12 },
  /** Seconds to look over a chore, and to go through a hiding place. */
  inspect: 0.8,
  search: 1.1,
  /** Seconds between calls. */
  call: 11,
};

/** Dottie's nerves when the computer plays her: one entry per day, weakest first. */
export interface WifeConfig {
  twist: string;
  /** Seconds on the clock, and how many of the day's chores are on her list. */
  time: number; jobs: number;
  /** Seconds before she acts on what she saw or heard. */
  react: number;
  /** How close he can get, unseen by her but heard, before she drops what she is doing. */
  nerve: number;
  /** Seconds of quiet before she climbs out again. */
  calm: number;
  /** Chance that she is heard breathing when he walks past her hiding place. */
  breath: number;
  /** Chance that she makes a run for it when he searches right next to her. */
  bolt: number;
  /** Chance that she shuts a door behind her when she runs. */
  slam: number;
}
export const WIFE: WifeConfig[] = [
  { twist: 'Dottie is somewhere in the house, working through her list. Listen for her.', time: 140, jobs: 5, react: 0.7, nerve: 4.5, calm: 5, breath: 0.95, bolt: 0.6, slam: 0 },
  { twist: 'She knows your footsteps now. Creep with C and she will not hear you coming.', time: 130, jobs: 6, react: 0.55, nerve: 5, calm: 6, breath: 0.85, bolt: 0.5, slam: 0.2 },
  { twist: 'She has started shutting doors behind her.', time: 120, jobs: 6, react: 0.45, nerve: 5.4, calm: 7, breath: 0.7, bolt: 0.4, slam: 0.5 },
  { twist: 'The power will not last the evening. You have a flashlight. She has the dark.', time: 115, jobs: 7, react: 0.38, nerve: 5.7, calm: 8, breath: 0.55, bolt: 0.35, slam: 0.6 },
  { twist: 'She has packed a suitcase. When the list is done, she will make for the front door.', time: 110, jobs: 7, react: 0.32, nerve: 6, calm: 8, breath: 0.45, bolt: 0.3, slam: 0.7 },
];
/** Once her list is done she only has to stay hidden this long. */
export const HUNT_STRETCH = 30;

/** Once every chore is done the remaining clock is cut down to this. */
export const FINAL_STRETCH = 20;

export const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const angleDiff = (a: number, b: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
export const dampAngle = (a: number, b: number, k: number, dt: number) => a + angleDiff(a, b) * (1 - Math.exp(-k * dt));
export const dist2D = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
