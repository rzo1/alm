// Gezielte Einzelprüfungen: node tools/probe.mjs <outdir> <szenario>
import { chromium, devices } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out, scen = 'storm', q = 'high'] = process.argv.slice(2);
const mobile = scen === 'touch';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext(mobile ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 810 } });
const page = await ctx.newPage(); page.setDefaultTimeout(8000); blaettern(page);
const seen = new Set();
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')));
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1200);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async n => { await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
// Fertige Alm direkt aufbauen (Menü-Szene als Spielstand im Tutorial-/Endlosmodus)
const setup = async (mode) => { await (mobile ? page.tap('[data-m="start"]') : page.click('[data-m="start"]')); await page.waitForTimeout(1600);
  await ev((mode) => { for (let i = 0; i < 6; i++) ALM.UI.nextDialog(); const S = ALM.Sim.S; if (mode === 'rich') { S.unlocked = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette']; S.res.bretter = 99; S.mode = 'endless'; ALM.Tutorial.stop(); ALM.UI.setBuildList(S.unlocked);
    for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['holzfaeller', -42, -4, 1], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0], ['kaesekeller', 2, -30, 0], ['sudhuette', 17, 20, 3]]) ALM.Sim.place(t, x, z, r, { free: true, instant: true });
    for (let i = 0; i < 3000; i++) ALM.Sim.update(1 / 30); const st = ALM.Sim.builtOf('stall')[0]; S.res.taler = 99; for (let i = 0; i < 4; i++) ALM.Sim.buyCow(st.id); for (let i = 0; i < 4000; i++) ALM.Sim.update(1 / 30); } }, mode); await page.waitForTimeout(500); };
if (scen === 'storm') {
  await setup('rich');
  await ev(() => { ALM.Sim.setWeather('storm', 60); ALM.Sim.S.weather.cover = 1; ALM.Sim.S.weather.rain = 1; ALM.Sim.S.weather.dark = 0.85; ALM.Sim.S.clock = 15; ALM.Gfx.Cam.set({ x: 10, z: -8, dist: 70, az: 0.4 }, true); });
  await page.waitForTimeout(2500); await shot('storm-1');
  await ev(() => ALM.Bus.emit('lightning', 30, -60)); await page.waitForTimeout(60); await shot('storm-2-blitz');
  await ev(() => { ALM.Gfx.Cam.set({ dist: 28, x: 28, z: -20 }, true); }); await page.waitForTimeout(1500); await shot('storm-3-nah');
  await ev(() => { ALM.Sim.setWeather('clear'); const w = ALM.Sim.S.weather; w.cover = 0.2; w.rain = 0; w.dark = 0; ALM.Sim.S.clock = 20.2; ALM.Gfx.Cam.set({ dist: 60, x: 6, z: -8, az: 2.4 }, true); ALM.Gfx.Cam.tilt = ALM.Gfx.Cam.ttilt = -0.28; }); await page.waitForTimeout(2500); await shot('abend');
  await ev(() => { ALM.Sim.S.clock = 23.5; ALM.Gfx.Cam.set({ dist: 50, az: 0.4 }, true); }); await page.waitForTimeout(2500); await shot('nacht');
  await ev(() => { ALM.Sim.S.clock = 12; ALM.Sim.setWeather('rain', 99); const w = ALM.Sim.S.weather; w.cover = 0.9; w.rain = 0.6; w.dark = 0.45; }); await page.waitForTimeout(2000); await shot('regen');
}
if (scen === 'perf') {
  await setup('rich');
  for (const ql of ['low', 'medium', 'high', 'ultra']) {
    await ev(q => ALM.Gfx.setQuality(q), ql); await page.waitForTimeout(1500);
    const r = await ev(() => new Promise(res => { let n = 0, worst = 0, lt = performance.now(); const t0 = lt; const f = () => { const t = performance.now(); worst = Math.max(worst, t - lt); lt = t; n++; if (t - t0 > 3000) res({ fps: n / 3, worst }); else requestAnimationFrame(f); }; f(); }));
    const info = await ev(() => { const i = ALM.Gfx.info(); return i; });
    console.log(ql.padEnd(7), 'fps', r.fps.toFixed(1), 'längster Frame', r.worst.toFixed(0) + 'ms', JSON.stringify(info));
    if (ql === 'low' || ql === 'ultra') await shot('q-' + ql);
  }
}
if (scen === 'load') {
  await setup('rich');
  await ev(() => { ALM.Game.save(true); }); await page.waitForTimeout(300);
  const before = await ev(() => JSON.stringify([ALM.Sim.S.buildings.length, ALM.Sim.S.agents.length, ALM.Sim.S.cows.length, ALM.Sim.S.res.bretter]));
  await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await page.waitForTimeout(800);
  await shot('load-menu'); await page.click('[data-m="continue"]'); await page.waitForTimeout(2200);
  const after = await ev(() => JSON.stringify([ALM.Sim.S.buildings.length, ALM.Sim.S.agents.length, ALM.Sim.S.cows.length, ALM.Sim.S.res.bretter]));
  console.log('vor', before, 'nach', after, before === after ? 'OK' : 'ABWEICHUNG'); await shot('load-game');
  // Abreißen
  await ev(() => { const b = ALM.Sim.builtOf('sudhuette')[0]; ALM.UI.select({ kind: 'building', ref: b }); }); await page.waitForTimeout(400);
  await page.click('[data-act="demolish"]'); await page.waitForTimeout(300); await page.click('[data-act="demolish"]'); await page.waitForTimeout(600);
  console.log('Sudhütten nach Abriss:', await ev(() => ALM.Sim.builtOf('sudhuette').length), 'Arbeiter frei:', await ev(() => ALM.Sim.S.agents.filter(a => !a.job).map(a => a.name).join(',')));
  // Bauen per echter Maus
  await page.click('[data-build="wohnhuette"]'); await page.mouse.move(600, 520); await page.waitForTimeout(300); await shot('ghost'); await page.keyboard.press('r'); await page.mouse.click(600, 520); await page.waitForTimeout(500);
  console.log('Wohnhütten:', await ev(() => ALM.Sim.S.buildings.filter(b => b.type === 'wohnhuette').length));
  // Pause-Menü & Einstellungen
  await page.keyboard.press('Escape'); await page.waitForTimeout(300); await shot('pause'); await page.click('[data-p="settings"]'); await page.waitForTimeout(300); await shot('settings');
  await page.click('[data-x]'); await page.waitForTimeout(300); await page.click('[data-p="menu"]'); await page.waitForTimeout(1800); console.log('Zustand:', await ev(() => ALM.Game.state));
  await page.click('[data-m="start"]'); await page.waitForTimeout(400); await shot('confirm');
}
if (scen === 'touch') {
  await shot('touch-menu'); await page.tap('[data-m="start"]'); await page.waitForTimeout(2000); await shot('touch-dialog');
  for (let i = 0; i < 8; i++) { await page.tap('#dlg-next').catch(() => {}); await page.waitForTimeout(200); }
  await shot('touch-kamera');
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i })) });
  await touch('touchStart', [[400, 200]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[400 - i * 20, 200 - i * 6]]); await touch('touchEnd', []);
  await touch('touchStart', [[300, 200]]); await touch('touchStart', [[300, 200], [500, 200]]); for (let i = 1; i <= 10; i++) { await touch('touchMove', [[300 - i * 8, 200 - i * 9], [500 + i * 8, 200 + i * 9]]); await page.waitForTimeout(20); } await touch('touchEnd', []);
  await page.waitForTimeout(600);
  console.log('Kamera-Flags (touch):', await ev(() => JSON.stringify(ALM.Sim.S.flags)));
  await page.waitForTimeout(2500); for (let i = 0; i < 8; i++) { await page.tap('#dlg-next').catch(() => {}); await page.waitForTimeout(200); }
  await shot('touch-holz'); await page.tap('[data-build="holzfaeller"]'); await page.waitForTimeout(300); await page.touchscreen.tap(300, 180); await page.waitForTimeout(400); await shot('touch-bauen');
  await page.tap('[data-place="ok"]'); await page.waitForTimeout(500); console.log('Gebäude:', await ev(() => ALM.Sim.S.buildings.map(b => b.type).join(',')), 'placing', await ev(() => !!ALM.Game.placing)); await shot('touch-gebaut');
}
await browser.close();
