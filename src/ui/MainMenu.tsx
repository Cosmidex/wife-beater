import { useState } from 'react';
import type { Game } from '../game/Game';
import { DAYS, WIFE } from '../game/config';
import { useGame, type Role } from '../store/gameStore';
import { Credits, HowTo, SettingsPanel } from './Panels';

const ROLES: { id: Role; name: string; job: string }[] = [{ id: 'wife', name: 'Dottie', job: 'Do the chores, stay hidden' }, { id: 'husband', name: 'Harold', job: 'Check the chores, find her' }];
type Tab = 'how' | 'settings' | 'credits' | null;

export function MainMenu({ game }: { game: Game }) {
  const [tab, setTab] = useState<Tab>(null);
  const role = useGame((s) => s.role), unlocked = useGame((s) => (s.role === 'husband' ? s.hunts : s.unlocked));
  const [day, setDay] = useState(unlocked);
  const pick = (r: Role) => { useGame.setState({ role: r }); const s = useGame.getState(); setDay(r === 'husband' ? s.hunts : s.unlocked); game.audio.start(); game.audio.click(); };
  const open = (t: Tab) => { game.audio.start(); game.audio.click(); setTab(t === tab ? null : t); };
  return (
    <div className="menu">
      <div className="menu-main">
        <h1><span>Housewife</span><small>Survive the Day</small></h1>
        <p className="tag">{role === 'husband' ? 'Her list is on the counter. She is somewhere in the house. Find her.' : 'Five days. One list. Do not wake Harold.'}</p>
        <fieldset className="roles"><legend>Play as</legend>{ROLES.map((r) => <button key={r.id} aria-pressed={r.id === role} onClick={() => pick(r.id)}><b>{r.name}</b><small>{r.job}</small></button>)}</fieldset>
        <nav>
          <button className="primary" onClick={() => game.newGame(day)}>Play</button>
          <button onClick={() => open('how')} aria-expanded={tab === 'how'}>How to Play</button>
          <button onClick={() => open('settings')} aria-expanded={tab === 'settings'}>Settings</button>
          <button onClick={() => open('credits')} aria-expanded={tab === 'credits'}>Credits</button>
        </nav>
        <fieldset className="days"><legend>Start from</legend>{DAYS.map((d) => <button key={d.day} disabled={d.day > unlocked} aria-pressed={d.day === day} onClick={() => setDay(d.day)} title={d.day > unlocked ? 'Finish the day before to unlock' : role === 'husband' ? WIFE[d.day - 1].twist : d.twist}>{d.name.slice(0, 3)}</button>)}</fieldset>
      </div>
      {tab === 'how' && <HowTo />}{tab === 'settings' && <SettingsPanel />}{tab === 'credits' && <Credits />}
    </div>
  );
}
