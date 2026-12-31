import { memo } from 'react';
import { DAYS } from '../game/config';
import { useGame, type AIState } from '../store/gameStore';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const MOOD: Record<AIState, string> = { idle: 'Passed out', patrol: 'Stumbling', investigate: 'Heard something', suspicious: 'Searching', chase: 'After you!', attack: 'Got you' };

const Checklist = memo(function Checklist() {
  const chores = useGame((s) => s.chores), room = useGame((s) => s.room), day = useGame((s) => s.day), objective = useGame((s) => s.objective);
  const done = chores.filter((c) => c.done).length;
  return (
    <section className="card" aria-label="Chore checklist">
      <header><b>{DAYS[day - 1].name}</b><span>{Math.round((done / Math.max(1, chores.length)) * 100)}% done</span></header>
      {objective && <p className="objective">{objective}</p>}
      <ul>{chores.map((c) => <li key={c.id} className={`${c.done ? 'done' : ''} ${c.roomName === room && !c.done ? 'here' : ''}`}><i />{c.label}<em>{c.roomName}</em></li>)}</ul>
    </section>
  );
});

function Timer() {
  const t = useGame((s) => s.timeLeft), day = useGame((s) => s.day), score = useGame((s) => s.score);
  return <div className={`timer ${t <= 20 ? 'late' : ''}`} role="timer"><small>Day {day} of {DAYS.length}</small><strong>{clock(t)}</strong><small>{score} pts</small></div>;
}

function Suspicion() {
  const v = useGame((s) => s.suspicion), st = useGame((s) => s.aiState);
  return (
    <div className={`suspicion ${st}`}>
      <svg viewBox="0 0 120 70" aria-hidden="true">
        <path className="brow" d="M14 16 L48 24" /><path className="brow r" d="M106 16 L72 24" />
        <circle cx="35" cy="33" r="5" /><circle cx="85" cy="33" r="5" />
        <path className="stache" d="M60 46 C46 36 24 42 12 58 C28 56 48 66 60 54 C72 66 92 56 108 58 C96 42 74 36 60 46Z" />
      </svg>
      <div><span>Harold: {MOOD[st]}</span><div className="bar" role="meter" aria-label="Suspicion" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}><i style={{ transform: `scaleX(${v / 100})` }} /></div></div>
    </div>
  );
}

function Stamina() {
  const v = useGame((s) => s.stamina), ex = useGame((s) => s.exhausted), holding = useGame((s) => s.holding);
  return <div className={`stamina ${ex ? 'out' : ''}`}><span>{ex ? 'Out of breath' : holding ? 'Holding breath' : 'Stamina'}</span><div className="bar" role="meter" aria-label="Stamina" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}><i style={{ transform: `scaleX(${v / 100})` }} /></div></div>;
}

function Prompt() {
  const prompt = useGame((s) => s.prompt), hint = useGame((s) => s.hint), working = useGame((s) => s.working), inspecting = useGame((s) => s.inspecting), holding = useGame((s) => s.holding);
  if (inspecting) return <div className={`prompt urgent ${holding ? 'ok' : ''}`}><p>{holding ? 'Shhh...' : 'HOLD YOUR BREATH: Space'}</p></div>;
  if (working < 0 && !prompt) return null;
  return <div className="prompt">{working >= 0 ? <div className="work"><i style={{ transform: `scaleX(${working / 100})` }} /></div> : <p>{prompt.startsWith('Press E') ? <>Press <kbd>E</kbd>{prompt.slice(7)}</> : prompt}</p>}{hint && <small>{hint}</small>}</div>;
}

function Danger() {
  const d = useGame((s) => s.danger), st = useGame((s) => s.aiState), hidden = useGame((s) => s.hidden);
  return <><div className="vignette" style={{ opacity: d }} />{d > 0.2 && st !== 'idle' && !hidden && <div className={`threat ${st}`} style={{ opacity: d }}><i /></div>}{hidden && <div className={`peek ${hidden}`} />}</>;
}
const Bark = () => { const b = useGame((s) => s.bark); return b ? <p className="bark" key={b}><b>Harold</b>{b}</p> : null; };
const Toast = () => { const t = useGame((s) => s.toast); return t ? <p className="toast" key={t} role="status">{t}</p> : null; };
const RoomName = () => { const r = useGame((s) => s.room); return <span className="room" key={r}>{r}</span>; };

const Aim = () => { const on = useGame((s) => s.settings.view === 'first' && !s.hidden && s.working < 0); return on ? <i className="aim" /> : null; };
const View = () => { const v = useGame((s) => s.settings.view); return <span className="view"><kbd>V</kbd> {v === 'first' ? 'Third person' : 'First person'}</span>; };

export const HUD = () => (
  <div className="hud"><Danger /><Aim /><Checklist /><Timer /><Suspicion /><div className="low"><RoomName /><Stamina /><View /></div><div className="mid"><Toast /><Bark /><Prompt /></div></div>
);
