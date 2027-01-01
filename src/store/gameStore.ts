import { create } from 'zustand';
import { DAYS, type ChoreId, type RoomId } from '../game/config';

export type Phase = 'menu' | 'intro' | 'playing' | 'paused' | 'caught' | 'gameover' | 'dayComplete' | 'victory';
export type AIState = 'idle' | 'patrol' | 'investigate' | 'suspicious' | 'chase' | 'attack';

/** Who the player is. */
export type Role = 'wife' | 'husband';
/** `checked` is only there when playing Harold: what he found when he last looked. */
export interface ChoreView { id: ChoreId; label: string; room: RoomId; roomName: string; done: boolean; checked?: 'unknown' | 'undone' | 'done' }
export interface Settings { master: number; music: number; sfx: number; sensitivity: number; invertY: boolean; quality: 'low' | 'medium' | 'high'; shake: boolean; view: 'third' | 'first'; brightness: number }

export interface GameState {
  phase: Phase;
  role: Role;
  day: number;
  unlocked: number;
  /** Days open to Harold. */
  hunts: number;
  score: number;
  dayScore: number;
  timeBonus: number;
  gameOverReason: string;
  /** The day ended with Harold catching her. */
  hurt: boolean;
  chores: ChoreView[];
  timeLeft: number;
  stamina: number;
  exhausted: boolean;
  suspicion: number;
  aiState: AIState;
  danger: number;
  room: string;
  prompt: string;
  hint: string;
  working: number;
  hidden: '' | 'slats' | 'under' | 'curtain' | 'lid';
  inspecting: boolean;
  holding: boolean;
  bark: string;
  toast: string;
  objective: string;
  /** Playing Harold: what he can hear, how clearly (0..1), and whether he is creeping. */
  sound: string; heard: number; creeping: boolean;
  settings: Settings;
}

const read = (key: string): Record<string, unknown> => {
  try { const v = JSON.parse(localStorage.getItem(key) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
};
const num = (v: unknown, lo: number, hi: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback);
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked: play without saving */ } };

export const DEFAULT_SETTINGS: Settings = { master: 0.8, music: 0.6, sfx: 0.9, sensitivity: 1, invertY: false, quality: 'medium', shake: true, view: 'third', brightness: 1 };

/** Saved data can be stale or hand-edited, so every field is checked on its own. */
function loadSettings(): Settings {
  const s = read('hstd.settings'), d = DEFAULT_SETTINGS;
  return {
    master: num(s.master, 0, 1, d.master), music: num(s.music, 0, 1, d.music), sfx: num(s.sfx, 0, 1, d.sfx), sensitivity: num(s.sensitivity, 0.2, 2.5, d.sensitivity),
    invertY: bool(s.invertY, d.invertY), shake: bool(s.shake, d.shake), quality: s.quality === 'low' || s.quality === 'high' ? s.quality : d.quality,
    view: s.view === 'first' ? 'first' : d.view, brightness: num(s.brightness, 0.6, 1.8, d.brightness),
  };
}

export const useGame = create<GameState>(() => ({
  phase: 'menu', role: 'wife', day: 1, unlocked: Math.floor(num(read('hstd.progress').unlocked, 1, DAYS.length, 1)), hunts: Math.floor(num(read('hstd.progress').hunts, 1, DAYS.length, 1)),
  score: 0, dayScore: 0, timeBonus: 0, gameOverReason: '', hurt: false, chores: [], timeLeft: 0, stamina: 100, exhausted: false,
  suspicion: 0, aiState: 'idle', danger: 0, room: '', prompt: '', hint: '', working: -1, hidden: '',
  inspecting: false, holding: false, bark: '', toast: '', objective: '', sound: '', heard: 0, creeping: false,
  settings: loadSettings(),
}));

/** Writes only when something actually changed, so the engine can call this every frame. */
export function patch(p: Partial<GameState>) {
  const s = useGame.getState();
  for (const k in p) if (p[k as keyof GameState] !== s[k as keyof GameState]) { useGame.setState(p); return; }
}
export function saveSettings(p: Partial<Settings>) {
  const settings = { ...useGame.getState().settings, ...p };
  useGame.setState({ settings });
  write('hstd.settings', settings);
}
export function unlock(day: number, role: Role) {
  const s = useGame.getState(), unlocked = role === 'wife' ? Math.max(s.unlocked, day) : s.unlocked, hunts = role === 'husband' ? Math.max(s.hunts, day) : s.hunts;
  useGame.setState({ unlocked, hunts });
  write('hstd.progress', { unlocked, hunts });
}
