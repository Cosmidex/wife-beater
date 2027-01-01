// Automated playtest. Needs `npm run dev` running. Usage: node tests/playtest.mjs [rules|bot] [days] [runsPerDay]
// Drives the real game through its real input layer, with the clock fast-forwarded.
import { chromium } from 'playwright-core';
const [mode = 'rules', days = '1,2,3,4,5', runs = '6'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
let failed = 0;
p.on('pageerror', (e) => { failed++; console.log('PAGEERROR', e.message); });
p.on('console', (m) => m.type() === 'error' && (failed++, console.log('CONSOLE', m.text())));
await p.goto(process.env.URL ?? 'http://localhost:5173'); await p.waitForFunction(() => window.__game, null, { timeout: 30000 });

await p.evaluate(() => {
  const g = window.__game, st = () => window.__store.getState(); cancelAnimationFrame(g.raf);
  const DT = 1 / 30, D = Math.hypot, nav = g.ai.nav;
  const T = (window.T = { g, st, DT });
  T.run = (sec, each) => { for (let i = 0; i < sec / DT; i++) { each?.(); g.step(DT); if (each?.() === true) return true; } };
  T.start = (d) => { g.newGame(d); g.begin(); };
  T.freeze = () => { g.ai.update = () => {}; }; T.thaw = () => { delete g.ai.update; };
  T.put = (x, z, yaw = 0) => { g.player.x = x; g.player.z = z; g.player.yaw = yaw; g.camera.yaw = yaw; };
  T.tap = (k) => { g.input.press(k); g.step(DT); g.input.release(k); };
  /** Is this point inside solid geometry? */
  T.inside = (x, z) => g.house.world.boxes.some((q) => q.on && !q.door && q.y0 < 1.5 && x > q.x0 + 0.02 && x < q.x1 - 0.02 && z > q.z0 + 0.02 && z < q.z1 - 0.02);

  /** A decent human-ish player. */
  T.play = (day) => {
    T.start(day);
    const inp = g.input, pl = g.player, ai = g.ai, info = g.debug(), R = { chases: 0, hides: 0, clips: 0, jumps: 0, wallHarold: 0, states: {} };
    let kind, age = 0, path = [], goal = null, re = 0, mode = 'work', wait = 0, prev = ai.state, lx = ai.x, lz = ai.z, cool = 0, stuck = 0, sx = 0, sz = 0;
    let fr = 0, shut = 0;
    const len = (a, q) => { const l = nav.path(a.x, a.z, ...q); let d = 0, c = a; for (const n of l) { d += D(n.x - c.x, n.z - c.z); c = n; } return [d, l]; };
    const near = (a) => { const q = g.house.doors.map((d) => [d.x, d.z]).sort((m, n) => D(m[0] - a.x, m[1] - a.z) - D(n[0] - a.x, n[1] - a.z))[0]; return q; };
    const POS = [[2, 7.5], [17.5, 7.5], [14, 3], [18, 4.6], [9.6, 4.6], [9.6, 2.3], [6.5, 11.4], [3, 9.6], [8.7, 13], [12.6, 12.8], [13.6, 9.7], [1.4, 5.2], [5.4, 3.3], [16.4, 10.4], [18.8, 13.6], [10, 7.4]];
    // Prefer places she reaches well before Harold, by a route that does not brush past him.
    const flee = () => POS.map((q) => { const [me, l] = len(pl, q), [him] = len(ai, q); let past = 0, c = pl; for (const n of l) { for (let k = 0; k <= 1; k += 0.1) if (D(c.x + (n.x - c.x) * k - ai.x, c.z + (n.z - c.z) * k - ai.z) < Math.min(1.8, D(pl.x - ai.x, pl.z - ai.z) * 0.85)) past = 12; c = n; } return { q, v: him / 3.3 - me / 4.2 - past + Math.min(me, 9) * 0.12 }; }).filter((e) => D(e.q[0] - pl.x, e.q[1] - pl.z) > 1.5).sort((a, b) => b.v - a.v)[0].q;
    const keys = (...k) => { for (const c of ['KeyW', 'ShiftLeft', 'Space']) if (k.includes(c)) { if (!inp.down(c)) inp.press(c); } else inp.release(c); };
    const spots = info.spots;
    for (let n = 0; n < 9000 && st().phase === 'playing'; n++) {
      const dh = D(ai.x - pl.x, ai.z - pl.z); let act = false; cool -= DT;
      if (ai.state === 'chase' && prev !== 'chase') R.chases++;
      prev = ai.state; R.states[ai.state] = (R.states[ai.state] ?? 0) + 1;
      const hunted = ai.state === 'chase', scary = ai.state !== 'idle' && (dh < 4.2 || (dh < 7.5 && ai.state === 'investigate'));
      if (pl.hidden) {
        keys(...(st().inspecting ? ['Space'] : [])); wait += DT;
        if (!st().inspecting && wait > 3 && (dh > 7 || (wait > 14 && dh > 4.5) || wait > 40) && !hunted && !(g.finale && !g.cfg.escape)) { act = true; mode = 'work'; goal = null; cool = 4; }
      } else {
        const pend = g.chores.pending;
        let tx;
        if (hunted || (scary && cool <= 0) || (g.finale && !g.cfg.escape)) {
          const lost = !ai.sees && ai.unseen > 0.95;
          const s = spots.map((s) => ({ s, d: D(s.stand[0] - pl.x, s.stand[1] - pl.z), h: D(s.stand[0] - ai.x, s.stand[1] - ai.z) })).filter((e) => e.h > e.d * 0.9 || !hunted).sort((a, b) => a.d - b.d)[0];
          if ((lost && s) || !hunted) { tx = s ? s.s.stand : spots[7].stand; kind = 'hide'; }
          else { if (!goal || kind !== 'flee' || D(goal[0] - pl.x, goal[1] - pl.z) < 0.8 || (fr -= DT) <= 0) { fr = 0.8; goal = flee(); } tx = goal; kind = 'flee'; if (st().prompt.includes('close the door') && dh > 2 && D(...near(pl).map((v, i) => v - [ai.x, ai.z][i])) < dh && shut <= 0) { act = true; shut = 1.2; } shut -= DT; }
          if (g.chores.active) act = true;
        } else if (g.chores.active) { keys(...(dh > 9 && pl.stamina > 50 ? ['Space'] : [])); }
        else if (pend.length) { const c = pend.map((i) => info.chores[i]).map((c) => ({ c, d: nav.path(pl.x, pl.z, ...c.stand).reduce((a, q, i, l) => a + (i ? D(q.x - l[i - 1].x, q.z - l[i - 1].z) : D(q.x - pl.x, q.z - pl.z)), 0) + (D(c.stand[0] - ai.x, c.stand[1] - ai.z) < 4 ? 12 : 0) + (c.noise > 8 && D(ai.x - c.stand[0], ai.z - c.stand[1]) < 11 ? 25 : 0) })).sort((a, b) => a.d - b.d); tx = goal && pend.some((i) => info.chores[i].stand === goal) && ++age < 60 ? goal : ((age = 0), c[0].c.stand); kind = 'chore'; }
        else { tx = [0.75, 7.5]; kind = 'exit'; }
        if (tx) {
          if (!goal || D(goal[0] - tx[0], goal[1] - tx[1]) > 0.1 || (re -= DT) <= 0) { goal = tx; re = 1; path = nav.path(pl.x, pl.z, ...tx); }
          while (path.length && D(path[0].x - pl.x, path[0].z - pl.z) < 0.18) path.shift();
          const q = path[0] ?? { x: tx[0], z: tx[1] }, d = D(tx[0] - pl.x, tx[1] - pl.z);
          g.camera.yaw = Math.atan2(q.x - pl.x, q.z - pl.z);
          const pr = st().prompt, door = pr.includes('open the door'), hit = (kind === 'chore' && d < 0.5) || (kind === 'hide' && d < 0.5) || (kind === 'exit' && d < 1);
          if (hit) { const m = kind === 'chore' ? info.chores[pend.find((i) => info.chores[i].stand === tx)]?.marker : null; if (m) g.camera.yaw = Math.atan2(m[0] - pl.x, m[2] - pl.z); if (kind === 'hide') { const s = spots.find((s) => s.stand === tx); g.camera.yaw = s.yaw + Math.PI; } }
          const want = kind === 'chore' ? !pr.includes('hide') && !pr.includes('door') : kind === 'hide' ? pr.includes('to hide') : pr.includes('walk out');
          if (hit && pr && want) { act = true; if (kind === 'hide') { R.hides++; wait = 0; } }
          else if (door && !hit) act = true;
          keys(...(hit && want ? [] : ['KeyW']), ...(hunted || (dh > 8 && pl.stamina > 60 && !hit) ? ['ShiftLeft'] : []));
          if (D(pl.x - sx, pl.z - sz) < 0.004) { if ((stuck += DT) > 1) { act = true; stuck = 0; g.camera.yaw += 1; } } else stuck = 0;
          sx = pl.x; sz = pl.z;
        }
      }
      if (window.TRACE && n % 30 === 0) window.TRACE.push([Math.round(n * DT), kind, goal?.map((v) => +v.toFixed(1)).join(), pl.x.toFixed(1), pl.z.toFixed(1), st().prompt.slice(8, 40), g.chores.active?.id ?? '', ai.state, dh.toFixed(1), pl.hidden?.id ?? ''].join(' | '));
      if (act) inp.press('KeyE');
      g.step(DT); inp.release('KeyE');
      if (T.inside(pl.x, pl.z)) R.clips++;
      if (st().phase === 'playing') { if (D(ai.x - lx, ai.z - lz) > 4.6 * DT + 0.01) R.jumps++; if (ai.seated === 0 && T.inside(ai.x, ai.z)) R.wallHarold++; }
      lx = ai.x; lz = ai.z;
    }
    const s = st(); keys();
    return { day, end: s.phase === 'caught' ? 'caught' : s.phase, left: Math.round(g.timeLeft), todo: g.chores.pending.length, ...R, states: Object.fromEntries(Object.entries(R.states).map(([k, v]) => [k, Math.round(v * DT)])) };
  };
});

const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${extra}`); };
if (mode === 'rules') {
  const r = await p.evaluate(() => {
    const { g, st, run, start, freeze, thaw, put, tap, DT } = T, out = [], ok = (n, v, x = '') => out.push([n, !!v, String(x)]), info = g.debug();
    // Every chore and hiding place is reachable on foot, and does what it says.
    start(5); freeze(); const nav = g.ai.nav, near = (q) => { const e = nav.path(5.4, 5.7, ...q).at(-1); return e && Math.hypot(e.x - q[0], e.z - q[1]) < 0.3; };
    for (const c of Object.values(info.chores)) ok(`reach ${c.id}`, near(c.stand) && !T.inside(...c.stand));
    for (const s of info.spots) ok(`reach spot ${s.id}`, near(s.stand));
    for (const id of g.cfg.chores) { const c = info.chores[id]; put(...c.stand, c.yaw); g.step(DT); const pr = st().prompt; tap('KeyE'); const t = st().working; run(c.time + 0.4); ok(`chore ${id}`, pr.includes(c.prompt) && t >= 0 && st().chores.find((q) => q.id === id).done, pr); }
    ok('Friday sends you to the front door', st().objective.includes('front door')); put(0.8, 7.5, -Math.PI / 2); g.step(DT); tap('KeyE'); ok('walking out wins the game', st().phase === 'victory');
    for (const s of info.spots) { start(1); put(...s.stand, s.yaw + Math.PI); g.step(DT); const pr = st().prompt; tap('KeyE'); const h = g.player.hidden?.id; run(0.5); tap('KeyE'); ok(`hide ${s.id}`, h === s.id && !g.player.hidden, pr); }
    // Movement
    start(1); put(9.6, 5, 0); const z0 = g.player.z; g.input.press('KeyW'); run(0.4); ok('W walks where the camera looks', g.player.z > z0 + 0.4); g.input.release('KeyW'); run(0.4); ok('she stops', g.player.speed < 0.05);
    put(9.6, 3, 0); g.input.press('KeyW'); g.input.press('ShiftLeft'); run(1); ok('running drains stamina', g.player.stamina < 95, g.player.stamina); g.input.clear(); run(5); ok('stamina refills', g.player.stamina > 95);
    put(5.4, 5.7, 0); let bad = 0; for (let i = 0; i < 240; i++) { g.camera.yaw = i * 2.399; g.input.press('KeyW'); g.input.press('ShiftLeft'); g.player.stamina = 100; run(0.5, () => { if (T.inside(g.player.x, g.player.z) || g.player.x < 0 || g.player.x > 20 || g.player.z < 0 || g.player.z > 15) bad++; }); if (i % 20 === 0) put(...info.spots[(i / 20) % 8].stand); } g.input.clear(); ok('never clips through walls or furniture', bad === 0, bad);
    // Animation: no hand may leap between two frames, in either view (a flipped elbow once did, at 34 m/s)
    { const V = g.scene.position.constructor, M = g.player.model, view = (v) => { const s = window.__store; s.setState({ settings: { ...st().settings, view: v } }); g.applySettings(st().settings); };
      const leap = (sec, prep) => { let worst = 0; const was = {}, sp = {}; for (let i = 0; i < sec * 60; i++) { prep?.(i); g.step(1 / 60); M.rig.root.updateMatrixWorld(true); for (const b of ['hand_L', 'hand_R', 'fingers_L', 'fingers_R']) { const q = M.rig.root.worldToLocal(M.rig.bone(b).getWorldPosition(new V())); if (was[b]) { const v = q.clone().sub(was[b]).multiplyScalar(60); if (sp[b] && i > 25) worst = Math.max(worst, v.distanceTo(sp[b])); sp[b] = v; } was[b] = q; } } return +worst.toFixed(1); };
      for (const v of ['third', 'first']) {
        view(v); start(1); for (const [n, keys] of [['walk', ['KeyW']], ['run', ['KeyW', 'ShiftLeft']], ['back away', ['KeyS']], ['sneak', ['KeyC', 'KeyW']]]) { g.input.clear(); g.player.crouching = false; put(3, 7.5, Math.PI / 2); keys.forEach((k) => g.input.press(k)); const w = leap(1.6, () => { if (g.player.x > 9 || g.player.x < 1.5) g.player.x = 5; }); g.input.clear(); ok(`hands move smoothly: ${n}, ${v} person`, w < 6.5, w); }
        for (const [id, c] of Object.entries(info.chores)) { g.chores.setDay([id]); put(...c.stand, c.yaw); g.step(DT); tap('KeyE'); const w = leap(3, () => { g.chores.progress[id] = 0.1; }); g.chores.cancel(); g.player.anchor = null; ok(`hands move smoothly: ${id}, ${v} person`, w < 6.5, w); }
      }
      start(1); put(9.6, 5, 0); run(1); const head = M.eye(new V()); ok('first person looks out of her eyes', g.cam.position.distanceTo(head) < 0.1 && M.rig.headless.value === 1, g.cam.position.distanceTo(head).toFixed(3));
      const z = g.player.z; g.input.press('KeyS'); run(0.4); ok('backing up does not turn her round', g.player.z < z - 0.3 && Math.abs(g.player.yaw) < 0.1, g.player.yaw); g.input.clear(); run(0.3);
      tap('KeyV'); g.applySettings(st().settings); run(1.2); ok('V returns to third person', st().settings.view === 'third' && M.rig.headless.value === 0 && g.cam.position.distanceTo(M.eye(new V())) > 0.9);
      tap('KeyV'); g.applySettings(st().settings); run(1);
      for (const s of info.spots) { put(...s.stand, s.yaw + Math.PI); g.camera.snap(g.player); run(0.3); tap('KeyE'); const shown = M.rig.root.visible; run(1); tap('KeyE'); run(0.1); const d = Math.abs(Math.atan2(Math.sin(g.camera.yaw - s.yaw), Math.cos(g.camera.yaw - s.yaw))); ok(`first person: in and out of ${s.id}`, !shown && !g.player.hidden && d < 0.02, d.toFixed(3)); }
      { const c = info.chores.bed, sets = { ...st().settings }; g.applySettings({ ...sets, shake: false }); g.chores.setDay(['bed']); put(...c.stand, c.yaw); g.camera.snap(g.player); g.step(DT); tap('KeyE'); let seen = 0; run(3, () => { g.chores.progress.bed = 0.1; if (M.rig.headless.value !== 1) seen++; }); g.chores.cancel(); g.player.anchor = null; ok('stooping never shows her own head', seen === 0, seen); g.applySettings(sets); }
      g.caught(); g.step(DT); g.step(DT); ok('the cutscene shows all of her', M.rig.headless.value === 0 && st().phase === 'caught' && M.anim === 'fear' && !M.first);
      { const c = g.caughtScene; let lit = 0, blows = 0; const thud = g.audio.blow; g.audio.blow = () => { blows++; if (c.picture > 0) lit++; }; run(4); g.audio.blow = thud; ok('every blow falls in the dark', blows === 3 && lit === 0, `${blows} ${lit}`); ok('she ends on the floor', M.anim === 'huddle'); run(4); ok('the picture returns for game over', st().phase === 'gameover' && c.picture === 1 && st().hurt); } view('third'); }
    thaw();
    // Harold's senses
    const place = (x, z, yaw) => { Object.assign(g.ai, { x, z, yaw, lookYaw: yaw, seated: 0, state: 'patrol', suspicion: 0, path: [], timer: 0.01, stop: null, stops: [], goalIsRecliner: false }); };
    start(3); place(2, 7.5, Math.PI / 2); put(6, 7.5); run(2.5, () => st().aiState === 'chase'); ok('sees her in front of him', g.ai.state === 'chase' || st().phase === 'caught', g.ai.state);
    start(3); place(8, 7.5, -Math.PI / 2); put(12, 7.5); g.player.crouching = true; run(0.5); ok('does not see behind himself', !g.ai.sees);
    start(3); place(9.6, 5.6, 0); put(9.6, 7.5); run(0.5); ok('cannot see through walls', !g.ai.sees);
    start(3); place(9.6, 11.4, -Math.PI / 2); g.ai.x = 8.7; put(2.95, 12); g.player.crouching = true; g.step(DT); const low = g.ai.sees; g.player.crouching = false; g.step(DT); ok('crouching behind the sofa breaks sight', !low && g.ai.sees, `${low} ${g.ai.sees}`);
    start(3); place(14.6, 7.5, 0); put(16.2, 4); g.ai.hear(16.2, 4, 8); ok('investigates noise', g.ai.state === 'investigate');
    // Catch, cutscene, game over, retry without reload
    start(1); place(2, 7.5, Math.PI / 2); put(5, 7.5); run(12, () => st().phase === 'caught'); ok('catches a player who stands still', st().phase === 'caught'); run(8); ok('cutscene leads to game over', st().phase === 'gameover'); g.retry(); ok('retry resets the day', st().phase === 'intro' && g.ai.state === 'idle' && st().timeLeft === g.cfg.time); g.begin();
    // Hiding
    const check = (hold) => { start(3); const s = info.spots[4]; put(...s.stand); g.player.hidden = s; place(17, 4, 0); g.ai.state = 'suspicious'; g.ai.stops = [{ x: s.stand[0], z: s.stand[1], kind: 'check', spot: s }]; let seen = false; run(9, () => { if (st().inspecting) { seen = true; if (hold && !g.input.down('Space')) g.input.press('Space'); } if (seen && !st().inspecting) return true; }); g.input.clear(); return [seen, st().phase]; };
    let c = check(true); ok('holding breath survives an inspection', c[0] && c[1] === 'playing', c); c = check(false); ok('breathing during an inspection gets her caught', c[1] === 'caught', c);
    start(3); { const s = info.spots[4]; place(16.5, 3.4, Math.PI / 2); put(...s.stand); run(3, () => g.ai.state === 'chase'); put(...s.stand); g.player.hidden = s; g.ai.playerHid(s); run(4, () => st().phase === 'caught'); ok('hiding in plain sight fails', st().phase === 'caught', st().phase); }
    start(3); { place(2, 7.5, Math.PI / 2); put(6, 7.5); run(3, () => g.ai.state === 'chase'); g.ai.unseen = 1; g.ai.x = 3; g.ai.z = 7.5; put(18.5, 12.8); run(14, () => g.ai.state !== 'chase'); ok('gives up the chase and searches', ['suspicious', 'patrol'].includes(g.ai.state), g.ai.state); }
    // There must be nowhere she can stand that he cannot get at.
    { start(1); freeze(); const W = g.house.world, S = 0.1, key = (x, z) => Math.round(x / S) + ',' + Math.round(z / S), free = (x, z) => { const q = { x, z }; g.house.doors.forEach((d) => (d.box.on = false)); W.resolve(q, 0.28); return D2(q.x - x, q.z - z) < 0.012; }, D2 = Math.hypot;
      const seen = new Set(), todo = [[5.4, 5.7]], safe = []; let n = 0;
      while (todo.length) { const [x, z] = todo.pop(), k = key(x, z); if (seen.has(k) || !free(x, z)) continue; seen.add(k); n++; const e = nav.path(10, 7.4, x, z).at(-1); if (!e || D2(e.x - x, e.z - z) > 1.25 || !W.clear(e.x, 1, e.z, x, 0.95, z)) safe.push(k); todo.push([x + S, z], [x - S, z], [x, z + S], [x, z - S]); }
      ok('no spot is out of his reach', n > 5000 && !safe.length, `${n} points, unreachable: ${safe.slice(0, 5).join(' ')}`); thaw(); }
    start(1); { g.ai.update = (dt, p) => { g.ai.look = () => 0; }; place(1.6, 12, 0); delete g.ai.update; delete g.ai.look; put(3.05, 11.95); g.ai.spot(g.player); run(20, () => st().phase === 'caught'); ok('catches her between sofa and coffee table', st().phase === 'caught', g.ai.state); }
    start(3); { const s = info.spots[4]; place(16, 3.2, Math.PI / 2); put(...s.stand); g.ai.sees = true; g.ai.suspicion = 50; g.player.hidden = s; g.ai.playerHid(s); run(6, () => st().phase === 'caught'); ok('hiding while watched fails before a chase too', st().phase === 'caught'); }
    // Score
    const finish = () => { g.begin(); g.award(500); g.chores.today.forEach((i) => { g.chores.progress[i] = 1; }); g.beginFinale(); g.timeLeft = 0.01; g.step(DT); return st().score; };
    g.newGame(1); { const a = finish(); g.retry(); const z = finish(); ok('replaying a day does not stack score', a === z && a > 500, `${a} ${z}`); g.nextDay(); g.retry(); ok('retry keeps earlier days', st().score === z, st().score); }
    // Chore started with W still held keeps going
    start(1); freeze(); { const c = info.chores.dishes; put(...c.stand, c.yaw); g.input.press('KeyW'); g.step(DT); tap('KeyE'); run(1); const on = !!g.chores.active; g.input.release('KeyW'); run(0.1); g.input.press('KeyW'); run(0.2); ok('held W does not cancel, a fresh press does', on && !g.chores.active); g.input.clear(); } thaw();
    // Day rules
    start(1); freeze(); run(241); ok('running out of time loses', st().phase === 'gameover', st().gameOverReason);
    start(1); g.chores.today.forEach((i) => { g.chores.progress[i] = 1; }); g.beginFinale(); ok('last chore starts the final stretch', g.timeLeft <= 20); run(21); ok('surviving it completes the day', st().phase === 'dayComplete' && st().unlocked >= 2); g.nextDay(); ok('next day loads', st().day === 2 && st().phase === 'intro');
    start(4); run(34); ok('Thursday blackout', g.house.power < 0.1); g.toMenu(); ok('back to menu', st().phase === 'menu');
    start(1); g.pause(); const t = g.timeLeft; run(2); ok('pause stops the clock', g.timeLeft === t && st().phase === 'paused'); g.resume(); ok('resume', st().phase === 'playing'); thaw(); return out;
  });
  r.forEach((x) => check(...x));
  const h = await p.evaluate(() => {
    const { g, st, run, put, tap, DT } = T, out = [], ok = (n, v, x = '') => out.push([`hunt: ${n}`, !!v, String(x)]), info = g.debug(), { him, her } = g.hunt, D = Math.hypot, role = (r) => window.__store.setState({ role: r });
    const hunt = (d) => { role('husband'); g.newGame(d); g.begin(); }, still = () => { her.update = () => { her.held.clear(); }; }, free = () => { delete her.update; };
    const stand = (x, z, yaw = 0) => { Object.assign(him, { x, z, yaw, vx: 0, vz: 0, task: null }); g.camera.yaw = yaw; };
    hunt(1); ok('he is on his feet and she is far away', g.ai.seated === 0 && D(g.player.x - him.x, g.player.z - him.z) > 9); ok('the list starts unknown', st().chores.length === 5 && st().chores.every((c) => c.checked === 'unknown' && !c.done));
    still(); put(2, 7.5); stand(9.6, 5, 0); g.input.press('KeyW'); run(0.4); ok('W walks him', him.z > 5.4); g.input.clear(); run(0.5); ok('and he stops', him.speed < 0.05);
    for (const s of info.spots) { hunt(1); still(); stand(...s.stand, s.yaw + Math.PI); g.step(DT); const pr = st().prompt; tap('KeyE'); const mid = g.ai.anim; run(1.5); const empty = st().phase; stand(...s.stand, s.yaw + Math.PI); g.player.hidden = s; [g.player.x, g.player.z] = s.stand; g.step(DT); tap('KeyE'); run(1.5); ok(`searching ${s.id}`, pr.includes('to look') && empty === 'playing' && st().phase === 'caught', `${pr} ${mid}`); }
    for (const c of Object.values(info.chores)) { hunt(1); still(); g.chores.setDay([c.id]); put(2, 7.5); if (c.room === 'hall') put(9.6, 2); stand(...c.stand, c.yaw); g.step(DT); const pr = st().prompt; tap('KeyE'); run(1.1); const a = st().chores[0].checked; g.chores.progress[c.id] = 1; g.hunt.finished.set(c.id, g.elapsed); tap('KeyE'); run(1.1); ok(`checking ${c.id}`, pr.includes('to check') && a === 'undone' && st().chores[0].checked === 'done' && st().toast.includes('done just now') && st().score === 50, `${pr} / ${st().toast}`); }
    hunt(2); still(); put(10, 7.5); stand(12, 7.5, -Math.PI / 2); g.input.press('KeyW'); run(2, () => st().phase === 'caught'); g.input.clear(); ok('touching her ends the hunt', st().phase === 'caught'); { const c = g.caughtScene; let lit = 0, blows = 0; const thud = g.audio.blow; g.audio.blow = () => { blows++; if (c.picture > 0) lit++; }; run(1); const strike = g.harold.anim; run(3); ok('the same caught scene plays', c.active && strike === 'strike' && blows === 3 && lit === 0 && g.harold.anim === 'drink' && g.player.model.anim === 'huddle', `${blows} ${lit} ${strike}`); run(4); g.audio.blow = thud; ok('then the result screen, picture back', st().phase === 'dayComplete' && c.picture === 1 && blows === 3); } ok('the next day opens for Harold only', st().hunts >= 3, `${st().hunts} ${st().unlocked}`);
    hunt(1); free(); stand(17.5, 13); run(170); ok('left alone she finishes, hides and gets away', st().phase === 'gameover' && st().chores.every((c) => c.done), st().gameOverReason);
    hunt(5); g.chores.today.forEach((i) => { g.chores.progress[i] = 1; }); stand(18.8, 13.6); put(9.6, 5); g.hunt.lastStretch(); run(25, () => st().phase !== 'playing'); ok('Friday: she leaves by the front door', st().phase === 'gameover' && st().gameOverReason.includes('front door'), st().gameOverReason);
    hunt(3); put(7, 7.5, 0); stand(12, 7.5, -Math.PI / 2); run(1); ok('she runs or hides when she sees him', her.mode !== 'work', her.mode);
    const approach = (creep) => { hunt(1); still(); free(); const c = info.chores.sink; g.chores.setDay(['sink']); put(...c.stand, c.yaw); g.player.stamina = 100; her.job = null; run(1); stand(9.6, 6, Math.PI); him.creeping = creep; g.input.press('KeyW'); run(0.9); const m = her.startle > 0 || her.mode !== 'work'; g.input.clear(); return m; };
    ok('creeping is not heard, walking is', !approach(true) && approach(false));
    hunt(4); still(); put(2, 7.5); run(34); ok('blackout: he has his flashlight', g.house.power < 0.1 && g.harold.flashlight.intensity > 0);
    { hunt(1); still(); put(2, 7.5); const q = g.house.doors.find((d) => d.def.id === 'bathroom'); stand(q.x, 8, Math.PI); g.input.press('KeyW'); g.input.press('ShiftLeft'); run(1.2); ok('running he goes through doors', q.open && him.z < 6.3, him.z); g.input.clear(); }
    hunt(1); still(); put(2, 7.5); tap('KeyV'); g.applySettings(st().settings); run(1.2); { const V = g.scene.position.constructor; ok('first person looks out of his eyes', g.cam.position.distanceTo(g.harold.eye(new V())) < 0.12 && g.harold.rig.headless.value === 1, g.cam.position.distanceTo(g.harold.eye(new V())).toFixed(3)); } tap('KeyV'); g.applySettings(st().settings);
    { hunt(1); still(); put(2, 7.5); const c = info.chores.sink, check = () => { stand(...c.stand, c.yaw); g.step(DT); tap('KeyE'); run(1.1); }; g.chores.setDay(['sink']); g.chores.progress.sink = 1; check(); g.hunt.forget('sink'); check(); ok('a chore pays once', st().chores[0].checked === 'done' && st().score === 50, st().score); }
    const body = g.harold.rig.root; body.visible = false; g.stopPlay(); ok('the camera cannot leave him invisible at the end', body.visible); hunt(1); body.visible = false; g.newGame(1); ok('nor on a new day', body.visible);
    free(); g.toMenu(); ok('back to the menu', st().phase === 'menu' && st().role === 'husband'); role('wife'); g.newGame(1); ok('Dottie still plays as before', !g.ai.driven && g.ai.seated === 1 && g.timeLeft === 210 && g.harold.rig.headless.value === 0 && g.player.x === 5.4 && st().chores[0].checked === undefined); return out;
  });
  h.forEach((x) => check(...x));
} else {
  for (const d of days.split(',')) for (let i = 0; i < +runs; i++) { const r = await p.evaluate((d) => T.play(d), +d); if (r.clips || r.jumps || r.wallHarold) failed++; console.log(JSON.stringify(r)); }
}
await b.close(); console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
