// What the player sees through Dottie's eyes: every chore and every way of moving. Saves to tests/shots/f-*.png.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
mkdirSync('tests/shots', { recursive: true });
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 400 } });
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 300))); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto(process.env.URL ?? 'http://localhost:5173'); await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
const chores = await p.evaluate(() => { const g = window.__game; cancelAnimationFrame(g.raf); document.querySelector('.ui').style.display = 'none'; const s = __store; s.setState({ settings: { ...s.getState().settings, view: 'first' } }); g.applySettings(s.getState().settings); g.newGame(5); g.begin(); g.cfg = { ...g.cfg, flickers: false }; g.ai.update = () => {};
  window.go = (sec, f) => { for (let i = 0; i < sec * 60; i++) { f?.(); g.step(1 / 60); } g.render(); g.render(); g.render(); }; return Object.keys(g.debug().chores); });
const snap = async (n, f, arg) => { await p.evaluate(f, arg); await p.waitForTimeout(40); await p.screenshot({ path: `tests/shots/f-${n}.png` }); };
for (const c of chores) await snap(c, (c) => { const g = __game, d = g.debug().chores[c]; g.chores.setDay([c]); Object.assign(g.player, { x: d.stand[0], z: d.stand[1], yaw: d.yaw }); g.camera.snap(g.player); g.step(1 / 60); g.input.press('KeyE'); g.step(1 / 60); g.input.clear(); go(1.6, () => { g.chores.progress[c] = Math.min(g.chores.progress[c], 0.45); }); g.chores.cancel(); g.player.anchor = null; }, c);
for (const [n, k] of Object.entries({ idle: [], walk: ['KeyW'], run: ['KeyW', 'ShiftLeft'], sneak: ['KeyC', 'KeyW'] })) await snap(`z${n}`, (k) => { const g = __game; g.chores.setDay([]); Object.assign(g.player, { x: 3, z: 7.5, yaw: 1.57, crouching: false }); g.camera.snap(g.player); g.camera.pitch = 0.12; g.input.clear(); k.forEach((q) => g.input.press(q)); go(0.8); g.input.clear(); }, k);
await snap('zdown', () => { const g = __game; Object.assign(g.player, { x: 9.6, z: 4, yaw: 0, crouching: false }); g.camera.snap(g.player); go(0.4); g.camera.pitch = 1.1; go(0.4); });
await snap('zharold', () => { const g = __game; Object.assign(g.player, { x: 9.6, z: 5.6, yaw: Math.PI }); g.camera.snap(g.player); g.camera.pitch = -0.02; Object.assign(g.ai, { x: 9.6, z: 3.5, yaw: 0, anim: 'drink', speed: 0, seated: 0, state: 'patrol' }); go(1); });
await b.close();
