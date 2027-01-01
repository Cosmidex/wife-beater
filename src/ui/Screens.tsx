import { useState } from 'react';
import type { Game } from '../game/Game';
import { DAYS, WIFE } from '../game/config';
import { useGame } from '../store/gameStore';
import { HowTo, SettingsPanel } from './Panels';

type P = { game: Game };

export function DayIntro({ game }: P) {
  const day = useGame((s) => s.day), chores = useGame((s) => s.chores), hunt = useGame((s) => s.role === 'husband'), d = DAYS[day - 1], time = hunt ? WIFE[day - 1].time : d.time;
  return (
    <div className="screen dim"><div className="note-card">
      <h2>{d.name}</h2><p className="twist">{hunt ? WIFE[day - 1].twist : d.twist}</p>
      <ul>{chores.map((c) => <li key={c.id}><i />{c.label}<em>{c.roomName}</em></li>)}</ul>
      <p className="limit">{hunt ? 'Her list: ' : ''}{chores.length} chores, {Math.floor(time / 60)} min {time % 60} s</p>
      <button className="primary" autoFocus onClick={() => game.begin()}>{hunt ? 'Start looking' : 'Start the day'}</button>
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
  const why = useGame((s) => s.gameOverReason), hurt = useGame((s) => s.hurt), chores = useGame((s) => s.chores), day = useGame((s) => s.day), hunt = useGame((s) => s.role === 'husband');
  return (
    <div className="screen low-third"><div className="stack bad">
      <h2>{hunt ? 'She got away' : 'Game over'}</h2><p>{why}</p><p className="fine">{DAYS[day - 1].name}: {chores.filter((c) => c.done).length} of {chores.length} chores finished</p>
      {hurt && !hunt && <p className="fine">It was never about the chores. If someone at home hurts or frightens you, a domestic abuse helpline can talk it through in confidence.</p>}
      <div className="btns"><button className="primary" autoFocus onClick={() => game.retry()}>Try again</button><button onClick={() => game.toMenu()}>Main menu</button></div>
    </div></div>
  );
}

/** Harold's day is over. Finding her is how the round ends, not something to cheer about. */
function HuntOver({ game, last }: P & { last: boolean }) {
  const chores = useGame((s) => s.chores), day = useGame((s) => s.day);
  return (
    <div className="screen low-third"><div className="stack bad">
      <h2>You found her</h2><p className="fine">{DAYS[day - 1].name}: she had finished {chores.filter((c) => c.done).length} of {chores.length} chores</p>
      <Tally labels={['Chores checked', 'Found early', 'Total']} />
      <p className="fine">To her this was never a game. If you are afraid of someone at home, a domestic abuse helpline can talk it through in confidence.</p>
      <div className="btns">{!last && <button className="primary" autoFocus onClick={() => game.nextDay()}>Next day</button>}<button autoFocus={last} onClick={() => game.retry()}>Replay day</button><button onClick={() => game.toMenu()}>Main menu</button></div>
    </div></div>
  );
}

function Tally({ labels = ['Chores', 'Time bonus', 'Total'] }: { labels?: string[] }) {
  const a = useGame((s) => s.dayScore), b = useGame((s) => s.timeBonus), t = useGame((s) => s.score);
  return <dl className="tally">{[a, b, t].map((v, i) => <div key={labels[i]}><dt>{labels[i]}</dt><dd>{v}</dd></div>)}</dl>;
}

export function DayComplete({ game }: P) {
  const day = useGame((s) => s.day), hunt = useGame((s) => s.role === 'husband'); if (hunt) return <HuntOver game={game} last={false} />;
  return (
    <div className="screen low-third"><div className="stack good">
      <h2>{DAYS[day - 1].name} survived</h2><Tally /><p className="fine">Tomorrow: {DAYS[day].twist}</p>
      <div className="btns"><button className="primary" autoFocus onClick={() => game.nextDay()}>Next day</button><button onClick={() => game.retry()}>Replay day</button><button onClick={() => game.toMenu()}>Main menu</button></div>
    </div></div>
  );
}

export function Victory({ game }: P) {
  const hunt = useGame((s) => s.role === 'husband'); if (hunt) return <HuntOver game={game} last />;
  return (
    <div className="screen low-third"><div className="stack good">
      <h2>She walked out</h2>
      <p>Dottie took one suitcase and the good frying pan. Harold is still trying to find out which button starts the washing machine.</p><Tally />
      <div className="btns"><button className="primary" autoFocus onClick={() => game.toMenu()}>Main menu</button><button onClick={() => game.newGame(1)}>Play again</button></div>
    </div></div>
  );
}
