import { useState } from 'react';
import type { Game } from '../game/Game';
import { DAYS } from '../game/config';
import { useGame } from '../store/gameStore';
import { HowTo, SettingsPanel } from './Panels';

type P = { game: Game };

export function DayIntro({ game }: P) {
  const day = useGame((s) => s.day), chores = useGame((s) => s.chores), d = DAYS[day - 1];
  return (
    <div className="screen dim"><div className="note-card">
      <h2>{d.name}</h2><p className="twist">{d.twist}</p>
      <ul>{chores.map((c) => <li key={c.id}><i />{c.label}<em>{c.roomName}</em></li>)}</ul>
      <p className="limit">{chores.length} chores, {Math.floor(d.time / 60)} min {d.time % 60} s</p>
      <button className="primary" autoFocus onClick={() => game.begin()}>Start the day</button>
    </div></div>
  );
}

export function PauseMenu({ game }: P) {
  const [tab, setTab] = useState<'how' | 'settings' | null>(null);
  return (
    <div className="screen dim split"><div className="stack">
      <h2>Paused</h2>
      <button className="primary" autoFocus onClick={() => game.resume()}>Resume</button>
      <button onClick={() => game.retry()}>Restart day</button>
      <button onClick={() => setTab(tab === 'how' ? null : 'how')}>How to Play</button>
      <button onClick={() => setTab(tab === 'settings' ? null : 'settings')}>Settings</button>
      <button onClick={() => game.toMenu()}>Quit to menu</button>
    </div>{tab === 'how' && <HowTo />}{tab === 'settings' && <SettingsPanel />}</div>
  );
}

export function GameOver({ game }: P) {
  const why = useGame((s) => s.gameOverReason), hurt = useGame((s) => s.hurt), chores = useGame((s) => s.chores), day = useGame((s) => s.day);
  return (
    <div className="screen low-third"><div className="stack bad">
      <h2>Game over</h2><p>{why}</p><p className="fine">{DAYS[day - 1].name}: {chores.filter((c) => c.done).length} of {chores.length} chores finished</p>
      {hurt && <p className="fine">It was never about the chores. If someone at home hurts or frightens you, a domestic abuse helpline can talk it through in confidence.</p>}
      <div className="btns"><button className="primary" autoFocus onClick={() => game.retry()}>Try again</button><button onClick={() => game.toMenu()}>Main menu</button></div>
    </div></div>
  );
}

function Tally() {
  const a = useGame((s) => s.dayScore), b = useGame((s) => s.timeBonus), t = useGame((s) => s.score);
  return <dl className="tally"><div><dt>Chores</dt><dd>{a}</dd></div><div><dt>Time bonus</dt><dd>{b}</dd></div><div><dt>Total</dt><dd>{t}</dd></div></dl>;
}

export function DayComplete({ game }: P) {
  const day = useGame((s) => s.day);
  return (
    <div className="screen low-third"><div className="stack good">
      <h2>{DAYS[day - 1].name} survived</h2><Tally /><p className="fine">Tomorrow: {DAYS[day].twist}</p>
      <div className="btns"><button className="primary" autoFocus onClick={() => game.nextDay()}>Next day</button><button onClick={() => game.retry()}>Replay day</button><button onClick={() => game.toMenu()}>Main menu</button></div>
    </div></div>
  );
}

export function Victory({ game }: P) {
  return (
    <div className="screen low-third"><div className="stack good">
      <h2>She walked out</h2>
      <p>Dottie took one suitcase and the good frying pan. Harold is still trying to find out which button starts the washing machine.</p><Tally />
      <div className="btns"><button className="primary" autoFocus onClick={() => game.toMenu()}>Main menu</button><button onClick={() => game.newGame(1)}>Play again</button></div>
    </div></div>
  );
}
