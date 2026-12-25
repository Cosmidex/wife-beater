import { useState } from 'react';
import type { Game } from '../game/Game';
import { DAYS } from '../game/config';
import { useGame } from '../store/gameStore';
import { Credits, HowTo, SettingsPanel } from './Panels';

type Tab = 'how' | 'settings' | 'credits' | null;

export function MainMenu({ game }: { game: Game }) {
  const [tab, setTab] = useState<Tab>(null);
  const unlocked = useGame((s) => s.unlocked);
  const [day, setDay] = useState(unlocked);
  const open = (t: Tab) => { game.audio.start(); game.audio.click(); setTab(t === tab ? null : t); };
  return (
    <div className="menu">
      <div className="menu-main">
        <h1><span>Housewife</span><small>Survive the Day</small></h1>
        <p className="tag">Five days. One list. Do not wake Harold.</p>
        <nav>
          <button className="primary" onClick={() => game.newGame(day)}>Play</button>
          <button onClick={() => open('how')} aria-expanded={tab === 'how'}>How to Play</button>
          <button onClick={() => open('settings')} aria-expanded={tab === 'settings'}>Settings</button>
          <button onClick={() => open('credits')} aria-expanded={tab === 'credits'}>Credits</button>
        </nav>
        <fieldset className="days"><legend>Start from</legend>{DAYS.map((d) => <button key={d.day} disabled={d.day > unlocked} aria-pressed={d.day === day} onClick={() => setDay(d.day)} title={d.day > unlocked ? 'Finish the day before to unlock' : d.twist}>{d.name.slice(0, 3)}</button>)}</fieldset>
      </div>
      {tab === 'how' && <HowTo />}{tab === 'settings' && <SettingsPanel />}{tab === 'credits' && <Credits />}
    </div>
  );
}
