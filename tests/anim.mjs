// Close-ups of every animation in the real renderer: node tests/anim.mjs [dottie|harold|house]. Saves to tests/shots.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
mkdirSync('tests/shots', { recursive: true });
const what = process.argv[2] ?? 'dottie', b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 480 } });
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 300))); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const t0 = Date.now(); await p.goto(process.env.URL ?? 'http://localhost:5173'); await p.waitForFunction(() => window.__game, null, { timeout: 60000 }); console.log('ready after', Date.now() - t0, 'ms');
await p.evaluate(() => { const g = window.__game; cancelAnimationFrame(g.raf); document.querySelector('.ui').style.display = 'none'; const s = __store; s.setState({ settings: { ...s.getState().settings, quality: 'high' } }); g.newGame(5); g.begin(); g.cfg = { ...g.cfg, flickers: false }; g.ai.update = () => {}; g.interact = () => {};
  const V = g.scene.position.constructor;
  window.view = (m, az, dist, y, sec, set) => { for (let i = 0; i < sec * 30; i++) { set?.(); g.step(1 / 30); } g.house.update(0.001, 0, [], m.rig.root.position.clone().setY(1.4)); const o = m.rig.root, a = o.rotation.y + az; g.cam.fov = 40; g.cam.updateProjectionMatrix(); g.cam.position.set(o.position.x + Math.sin(a) * dist, y + 0.25, o.position.z + Math.cos(a) * dist); g.cam.lookAt(new V(o.position.x, y, o.position.z)); g.fx.scale(480 / 0.73); g.render(); }; });
const snap = async (n, f, arg) => { await p.evaluate(f, arg); await p.waitForTimeout(60); await p.screenshot({ path: `tests/shots/${n}.png` }); };
if (what === 'dottie') {
  const chores = await p.evaluate(() => Object.keys(__game.debug().chores));
  for (const c of chores) await snap(`d-${c}`, (c) => { const g = __game, d = g.debug().chores[c]; g.chores.setDay([c]); g.chores.begin(c); g.chores.progress[c] = 0.3; Object.assign(g.player, { x: d.stand[0], z: d.stand[1], yaw: d.yaw, anchor: { x: d.stand[0], z: d.stand[1], yaw: d.yaw } }); g.ai.x = 10; g.ai.z = 7.5; view(g.player.model, { spill: 1.5, dust: -2.2, clothes: 1.6, organize: 1.3 }[c] ?? 1.75, 1.8, 0.95, 1.4, () => { g.chores.progress[c] = Math.min(g.chores.progress[c], 0.45); }); }, c);
  await p.evaluate(() => { const g = __game; g.chores.cancel(); g.player.anchor = null; g.chores.setDay([]); });
  for (const [n, s] of Object.entries({ idle: {}, walk: { vz: 2.3 }, run: { vz: 4.3, running: true }, sneak: { vz: 1.2, crouching: true }, crouch: { crouching: true } })) await snap(`d-z${n}`, (s) => { const g = __game; g.player.update = () => {}; Object.assign(g.player, { x: 9.6, z: 3, yaw: 0, vx: 0, vz: 0, crouching: false, running: false }, s); view(g.player.model, 0.9, 2.4, 0.85, 0.9); }, s);
  await snap('d-zfear', () => { const g = __game; Object.assign(g.player, { vz: 0, crouching: false, running: false }); g.ai.x = 9.6; g.ai.z = 5.6; g.ai.state = 'chase'; view(g.player.model, 0.3, 1.2, 1.35, 1); });
  await snap('d-zface', () => { const g = __game; g.ai.state = 'idle'; g.ai.x = 17; g.ai.z = 12; view(g.player.model, 0.35, 1.0, 1.42, 1.5); });
} else if (what === 'harold') {
  for (const [n, a, sp, sec] of [['idle', 'idle', 0, 1], ['walk', 'walk', 1.5, 1], ['stomp', 'stomp', 2, 1], ['chase', 'chase', 3, 1], ['look', 'look', 0, 1], ['check', 'check', 0, 1], ['gasp', 'gasp', 0, 0.5], ['smug', 'smug', 0, 1], ['tantrum', 'tantrum', 0, 1], ['wheeze', 'wheeze', 0, 1]])
    await snap(`h-${n}`, ([a, sp, sec]) => { const g = __game; Object.assign(g.ai, { x: 9.6, z: 3.2, yaw: 0, anim: a, speed: sp, seated: 0, state: a === 'chase' || a === 'gasp' ? 'chase' : 'patrol' }); g.player.x = 9.6; g.player.z = 7.5; view(g.harold, 0.6, 2.8, 1.0, sec); }, [a, sp, sec]);
  await snap('h-zface', () => { const g = __game; Object.assign(g.ai, { anim: 'chase', speed: 0, state: 'chase' }); view(g.harold, 0.35, 1.3, 1.6, 1); });
  await snap('h-zsit', () => { const g = __game; Object.assign(g.ai, { x: 17.5, z: 12.12, yaw: 0, anim: 'sit', speed: 0, seated: 1, state: 'idle' }); view(g.harold, 0.7, 2.4, 0.95, 1.5); });
  await snap('h-ztorch', () => { const g = __game; g.house.powerTarget = 0; Object.assign(g.ai, { x: 6, z: 7.5, yaw: 1.57, anim: 'walk', speed: 1.5, seated: 0, state: 'patrol' }); view(g.harold, 0.25, 3, 1.1, 2); });
}
await b.close();
