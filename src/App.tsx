import { useEffect, useRef, useState } from 'react';
import { Game } from './game/Game';
import { loadModels } from './game/characters/Actor';
import { useGame } from './store/gameStore';
import { HUD } from './ui/HUD';
import { MainMenu } from './ui/MainMenu';
import { DayComplete, DayIntro, GameOver, PauseMenu, Victory } from './ui/Screens';

declare global { interface Window { __game?: Game; __store?: typeof useGame } }

export function App() {
  const host = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState('');
  const phase = useGame((s) => s.phase);
  const settings = useGame((s) => s.settings);

  useEffect(() => {
    let g: Game | undefined, gone = false;
    // Wait for the display font so in-world signs are not drawn with a fallback.
    void Promise.all([document.fonts.load('40px "Bowlby One"').catch(() => {}), loadModels()]).then(async () => {
      if (gone) return;
      try { g = new Game(host.current!); await g.start(); if (gone) return; setGame(g); if (import.meta.env.DEV) { window.__game = g; window.__store = useGame; } }
      catch (e) { console.error(e); g?.dispose(); if (gone) return; setError(g ? 'The house could not be drawn. Reload the page, or update your graphics driver.' : 'This game needs WebGL 2. Turn on hardware acceleration in your browser settings, then reload the page.'); }
    }, (e) => { console.error(e); if (!gone) setError('The characters could not be loaded. Check your connection, then reload the page.'); });
    return () => { gone = true; g?.dispose(); };
  }, []);
  useEffect(() => { game?.applySettings(settings); }, [game, settings]);

  return (
    <main className="stage" ref={host}>
      {error ? <p className="fatal">{error}</p> : !game ? <p className="fatal">Setting the table…</p> : (
        <div className="ui">
          {(phase === 'playing' || phase === 'paused') && <HUD />}
          {phase === 'menu' && <MainMenu game={game} />}
          {phase === 'intro' && <DayIntro game={game} />}
          {phase === 'paused' && <PauseMenu game={game} />}
          {phase === 'caught' && <div className="letterbox" />}
          {phase === 'gameover' && <GameOver game={game} />}
          {phase === 'dayComplete' && <DayComplete game={game} />}
          {phase === 'victory' && <Victory game={game} />}
        </div>
      )}
    </main>
  );
}
