// Visual check: node tests/shots.mjs [quality]. Saves screenshots to tests/shots.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
mkdirSync('tests/shots', { recursive: true });
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 300)));
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto('http://localhost:5173'); await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
if (process.argv[2]) await p.evaluate((q) => { const s = window.__store; s.setState({ settings: { ...s.getState().settings, quality: q } }); }, process.argv[2]);
const shot = (n) => p.screenshot({ path: `tests/shots/${n}.png` });
await p.waitForTimeout(1500); await shot('menu');
await p.getByText('Play', { exact: true }).click(); await p.waitForTimeout(300); await shot('intro');
await p.getByText('Start the day').click(); await p.waitForTimeout(600); await shot('start');
// Tour: place the player, freeze Harold's patrol by simply looking quickly.
const tour = { kitchen: [3.3, 5.6, Math.PI], bath: [9.6, 5.8, Math.PI], bedroom: [14, 5.6, 2.6], living: [8, 9.4, -0.7], laundry: [12, 9.4, 0.3], den: [16, 9.6, 0.7], hall: [2, 7.5, 1.57] };
for (const [n, [x, z, yaw]] of Object.entries(tour)) { await p.evaluate(([x, z, yaw]) => { const g = window.__game; g.player.x = x; g.player.z = z; g.camera.yaw = yaw; g.player.yaw = yaw; }, [x, z, yaw]); await p.waitForTimeout(350); await shot(n); }
console.log(await p.evaluate(() => { const d = window.__game.debug(); return { draws: d.draws, tris: d.tris }; }));
const fps = await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t > 2000 ? r(n / 2) : requestAnimationFrame(f); }; f(); }));
console.log('fps', fps, await p.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2'); const e = c.getExtension('WEBGL_debug_renderer_info'); return c.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
await b.close();
