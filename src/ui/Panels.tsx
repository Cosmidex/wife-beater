import { saveSettings, useGame, type Settings } from '../store/gameStore';

const KEYS: [string, string][] = [['W A S D', 'Move'], ['Mouse', 'Look around'], ['V', 'Switch between first and third person'], ['Shift', 'Run (loud, uses stamina)'], ['C', 'Crouch (silent, harder to see)'], ['E', 'Do chores, open doors, hide'], ['Space', 'Rush a chore, or hold your breath while hiding'], ['Esc', 'Pause']];

const HUNT_KEYS: [string, string][] = [['W A S D', 'Move'], ['Mouse', 'Look around'], ['V', 'Switch between first and third person'], ['Shift', 'Run (she hears it). Closed doors fly open'], ['C', 'Creep (she does not hear you)'], ['E', 'Check a chore, search a hiding place, use doors'], ['Space', 'Call her name'], ['Esc', 'Pause']];

function HowToHunt() {
  return (
    <div className="panel">
      <h2>How to play Harold</h2>
      <dl className="keys">{HUNT_KEYS.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl>
      <ul className="tips">
        <li>Find Dottie before she finishes her list and the clock runs out. On Friday she leaves by the front door.</li>
        <li>You do not know what she has done until you look. A chore done just now tells you which way she went. One left undone will bring her back.</li>
        <li>The arrow points at whatever you can hear. Chores, running and doors all carry.</li>
        <li>She runs faster than you but tires sooner, and hides as soon as she is out of sight. Calling her name may make her gasp, but it also tells her where you are.</li>
      </ul>
    </div>
  );
}

export function HowTo() {
  const role = useGame((s) => s.role); if (role === 'husband') return <HowToHunt />;
  return (
    <div className="panel">
      <h2>How to play</h2>
      <dl className="keys">{KEYS.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl>
      <ul className="tips">
        <li>Finish every chore on the list, then stay out of sight until the clock runs out.</li>
        <li>Harold hears running, doors and noisy chores. Vacuuming is the worst of them.</li>
        <li>If he sees you climb into a hiding place, it will not help. Break his line of sight first.</li>
        <li>You are faster than Harold while your stamina lasts. Shut doors behind you, and make the most of it when he stops to wheeze.</li>
      </ul>
    </div>
  );
}

export function SettingsPanel() {
  const s = useGame((g) => g.settings);
  const slide = (k: 'master' | 'music' | 'sfx' | 'sensitivity' | 'brightness', label: string, min = 0, max = 1) => (
    <label className="row"><span>{label}</span><input type="range" min={min} max={max} step={0.05} value={s[k]} onChange={(e) => saveSettings({ [k]: +e.target.value })} /><output>{Math.round(s[k] * 100)}%</output></label>
  );
  return (
    <div className="panel">
      <h2>Settings</h2>
      {slide('master', 'Volume')}{slide('music', 'Music')}{slide('sfx', 'Effects')}{slide('sensitivity', 'Mouse speed', 0.2, 2.5)}{slide('brightness', 'Brightness', 0.6, 1.8)}
      <label className="row"><span>View</span><select value={s.view} onChange={(e) => saveSettings({ view: e.target.value as Settings['view'] })}><option value="third">Third person</option><option value="first">First person</option></select></label>
      <label className="row"><span>Graphics</span><select value={s.quality} onChange={(e) => saveSettings({ quality: e.target.value as Settings['quality'] })}><option value="low">Low: no shadows</option><option value="medium">Medium: shadows</option><option value="high">High: shadows and ambient occlusion</option></select></label>
      <label className="row check"><span>Invert mouse Y</span><input type="checkbox" checked={s.invertY} onChange={(e) => saveSettings({ invertY: e.target.checked })} /></label>
      <label className="row check"><span>Camera shake and head bob</span><input type="checkbox" checked={s.shake} onChange={(e) => saveSettings({ shake: e.target.checked })} /></label>
    </div>
  );
}

export function Credits() {
  return (
    <div className="panel">
      <h2>Credits</h2>
      <p>Starring Dottie, who does everything, and Harold, who does not.</p>
      <p>All models, textures, music and sound effects are generated in code. Built with Three.js, React, Zustand and Vite. Lettering in Bowlby One, Patrick Hand and Karla, under the SIL Open Font License.</p>
      <p className="note">This game shows domestic abuse. If someone at home frightens you for real, you deserve help: a local domestic abuse helpline can talk it through in confidence.</p>
    </div>
  );
}
