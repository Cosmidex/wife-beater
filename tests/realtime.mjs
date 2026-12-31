// Plays with real key presses in real time, against any URL (default: production preview).
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
p.on('pageerror', (e) => ok('no page errors', false, e.message)); p.on('console', (m) => m.type() === 'error' && ok('no console errors', false, m.text()));
p.on('requestfailed', (r) => ok('no failed requests', false, r.url()));
await p.goto(process.env.URL ?? 'http://localhost:4173'); await p.getByText('Play', { exact: true }).waitFor();
for (const t of ['How to Play', 'Settings', 'Credits']) { await p.getByRole('button', { name: t }).click(); ok(`${t} panel`, await p.locator('.panel h2').isVisible()); }
await p.getByRole('button', { name: 'Settings' }).click(); for (const q of ['high', 'low', 'medium']) { await p.getByLabel('Graphics').selectOption(q); await p.waitForTimeout(150); }
await p.getByText('Play', { exact: true }).click(); await p.getByText('Start the day').click(); await p.waitForTimeout(300);
ok('timer runs', /3:(28|29|30)/.test(await p.locator('.timer strong').innerText()));
await p.keyboard.press('KeyV'); await p.waitForTimeout(900); ok('V switches to first person', await p.locator('.aim').isVisible()); await p.keyboard.press('KeyV'); await p.waitForTimeout(700); ok('and back', !(await p.locator('.aim').isVisible()));
// Walk north past the table to the counter, then west to the sink.
await p.keyboard.down('KeyW'); await p.waitForTimeout(1500); await p.keyboard.up('KeyW');
await p.keyboard.down('KeyA'); await p.waitForTimeout(800); const seen = []; for (let i = 0; i < 25; i++) { const t = await p.locator('.prompt').allInnerTexts(); if (t[0]?.includes('wash dishes')) { seen.push(t[0]); break; } await p.waitForTimeout(60); } await p.keyboard.up('KeyA');
ok('prompt says Press E to wash dishes', seen.length, seen[0]);
await p.keyboard.press('KeyE'); await p.waitForTimeout(400); ok('progress bar shows', await p.locator('.work').isVisible());
await p.keyboard.down('Space'); await p.waitForTimeout(5000); await p.keyboard.up('Space'); await p.waitForTimeout(2200); ok('dishes ticked off', (await p.locator('.card li.done').count()) === 1);
await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok('Esc pauses', await p.getByText('Paused').isVisible()); const t0 = await p.locator('.timer strong').innerText(); await p.waitForTimeout(1300); ok('clock frozen', t0 === (await p.locator('.timer strong').innerText()));
await p.setViewportSize({ width: 1000, height: 620 }); await p.waitForTimeout(200); ok('canvas follows resize', (await p.locator('canvas').boundingBox()).width === 1000);
await p.getByText('Restart day').click(); ok('restart shows the intro', await p.getByText('Start the day').isVisible()); await p.getByText('Start the day').click(); await p.waitForTimeout(200); ok('list is reset', (await p.locator('.card li.done').count()) === 0);
await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.getByText('Resume').click(); await p.waitForTimeout(400); ok('resume plays on', !(await p.getByText('Paused').isVisible())); await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.getByText('Quit to menu').click(); ok('back to menu', await p.getByText('Play', { exact: true }).isVisible());
if (await p.evaluate(() => !!window.__game)) { // dev build only
  await p.getByText('Play', { exact: true }).click(); await p.getByText('Start the day').click(); await p.keyboard.down('Space');
  await p.evaluate(() => { __game.timeLeft = 0.3; }); for (let i = 0; i < 12; i++) { await p.waitForTimeout(70); await p.keyboard.down('Space'); } await p.keyboard.up('Space'); await p.waitForTimeout(200);
  ok('releasing Space does not skip the result screen', await p.getByText('Game over').isVisible());
  await p.keyboard.press('Space'); await p.waitForTimeout(200); ok('a fresh Space still works', await p.getByText('Start the day').isVisible());
  for (const v of ['null', '{"unlocked":null}', '{"unlocked":99}', '{"unlocked":"x"}']) { await p.evaluate((v) => { localStorage.setItem('hstd.progress', v); localStorage.setItem('hstd.settings', '{"quality":"zz","master":"loud"}'); }, v); await p.reload(); await p.getByText('Play', { exact: true }).click(); ok(`survives bad save ${v}`, await p.getByText('Start the day').isVisible()); }
}
await b.close(); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
