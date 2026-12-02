// Sichtprüfung des Kampfmoduls im Browser: node tools/probe-kampf.mjs <outdir> [desktop|touch] [qualität]
// Baut eine fertige Alm auf, bietet die Knechte auf, prüft die Bedienung (Auswahl, Rahmen, Rechtsklick, Kamera unverändert)
// und macht Bilder von Wölfen, Viehdieben und Söldnern. Vorher: node build.mjs
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const [out, scen = 'desktop', q = 'high'] = process.argv.slice(2);
const mobile = scen === 'touch';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext(mobile ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 810 } });
const page = await ctx.newPage(); page.setDefaultTimeout(8000);
const seen = new Set(); let errors = 0;
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); if (m.type() === 'error') errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1200);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async n => { await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
let bad = 0;
const check = (label, ok, extra = '') => { console.log(ok ? 'ok  ' : 'FEHL', label, extra); if (!ok) bad++; };
const ff = sec => ev(n => { for (let i = 0; i < n * 30; i++) ALM.Sim.update(1 / 30); }, sec);
const scr = (x, z, dy = 1) => ev(([x, z, dy]) => { const p = ALM.Gfx.toScreen(x, ALM.Terrain.h(x, z) + dy, z); return [p.x, p.y]; }, [x, z, dy]);
const wehr = () => ev(() => ALM.Sim.kampf.wehr().map(a => ({ id: a.id, x: a.x, z: a.z, mode: a.duty.mode, arm: a.duty.arm })));
const selN = () => ev(() => { const s = ALM.UI.selection; return s && s.kind === 'wehr' ? s.ref.ids.length : 0; });

await (mobile ? page.tap('[data-m="start"]') : page.click('[data-m="start"]')); await page.waitForTimeout(1700);
await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const S = ALM.Sim.S; S.unlocked = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette', 'waffenkammer', 'wachturm'];
  S.mode = 'endless'; S.kampf.next = 1e9; ALM.Tutorial.stop(); S.res.bretter = 99; S.res.taler = 300; S.res.gewehr = 3; S.res.munition = 60;
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['wohnhuette', -26, 32, 0], ['holzfaeller', -42, -4, 1], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0],
    ['kaesekeller', 2, -30, 0], ['sudhuette', 17, 20, 3], ['waffenkammer', -24, 6, 0], ['wachturm', 14, 30, 0]]) ALM.Sim.place(t, x, z, r, { free: true, instant: true });
  for (let i = 0; i < 3600; i++) ALM.Sim.update(1 / 30);
  const st = ALM.Sim.builtOf('stall')[0]; for (let i = 0; i < 5; i++) ALM.Sim.buyCow(st.id);
  for (let i = 0; i < 4200; i++) ALM.Sim.update(1 / 30);
  S.clock = 11; ALM.UI.setBuildList(S.unlocked); ALM.Gfx.Cam.set({ x: -6, z: 14, dist: 62, az: 0.5 }, true);
});
await page.waitForTimeout(900);
console.log('Bewohner', await ev(() => ALM.Sim.S.agents.map(a => `${a.name}:${a.status}`).join(' | ')));
check('Wächter steht auf dem Turm', await ev(() => ALM.Sim.S.agents.some(a => a.onTower)));
await shot(scen + '-01-alm');

if (!mobile) {
  // Waffenkammer: Infofenster und „Alle aufbieten“
  await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('waffenkammer')[0] })); await page.waitForTimeout(400);
  await shot('desktop-02-waffenkammer');
  await page.click('[data-act="kMusterAll"]'); await page.waitForTimeout(400);
  let w = await wehr();
  check('Alle aufbieten', w.length >= 4, `${w.length} Wehrleute, Waffen: ${w.map(a => a.arm).join(',')}`);
  check('drei Gewehre ausgegeben', w.filter(a => a.arm === 'gewehr').length === 3);
  // G wählt alle, Rechtsklick schickt sie los
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  await page.keyboard.press('g'); await page.waitForTimeout(200);
  check('G wählt alle Wehrleute', await selN() === w.length, String(await selN()));
  await page.mouse.click(700, 470, { button: 'right' }); await page.waitForTimeout(250);
  w = await wehr(); check('Rechtsklick auf den Boden = Bewegungsbefehl', w.every(a => a.mode === 'move'));
  check('Auswahl bleibt nach dem Befehl', await selN() === w.length);
  await page.waitForTimeout(350); await shot('desktop-03-befehl');
  await ff(25); await page.waitForTimeout(500);
  w = await wehr(); check('alle angekommen (Wachmodus)', w.every(a => a.mode === 'guard'));
  await shot('desktop-04-aufstellung');
  // Kamera: Rechts-Ziehen dreht weiterhin, Links-Ziehen auf der Wiese verschiebt weiterhin
  const cam0 = await ev(() => [ALM.Gfx.Cam.taz, ALM.Gfx.Cam.tx, ALM.Gfx.Cam.tz]);
  await page.mouse.move(900, 300); await page.mouse.down({ button: 'right' }); await page.mouse.move(1000, 320, { steps: 5 }); await page.mouse.up({ button: 'right' }); await page.waitForTimeout(200);
  const cam1 = await ev(() => [ALM.Gfx.Cam.taz, ALM.Gfx.Cam.tx, ALM.Gfx.Cam.tz]);
  check('Rechts-Ziehen dreht die Kamera und gibt keinen Befehl', Math.abs(cam1[0] - cam0[0]) > 0.2 && (await wehr()).every(a => a.mode === 'guard'));
  await ev(a => ALM.Gfx.Cam.set({ az: a }, true), cam0[0]);
  await page.mouse.move(330, 300); await page.mouse.down(); await page.mouse.move(430, 350, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(200);
  const cam2 = await ev(() => [ALM.Gfx.Cam.taz, ALM.Gfx.Cam.tx, ALM.Gfx.Cam.tz]);
  check('Links-Ziehen verschiebt die Karte', Math.hypot(cam2[1] - cam1[1], cam2[2] - cam1[2]) > 2 && await selN() === w.length);
  await ev(c => ALM.Gfx.Cam.set({ x: c[1], z: c[2] }, true), cam0); await page.waitForTimeout(300);
  // Klick auf einen Wehrmann, Umschalt+Klick, Auswahlrahmen
  w = await wehr();
  let p = await scr(w[0].x, w[0].z); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(200);
  check('Klick wählt einen Wehrmann', await selN() === 1);
  await shot('desktop-05-einzeln');
  p = await scr(w[1].x, w[1].z); await page.keyboard.down('Shift'); await page.mouse.click(p[0], p[1]); await page.keyboard.up('Shift'); await page.waitForTimeout(200);
  check('Umschalt+Klick nimmt einen dazu', await selN() === 2, String(await selN()));
  await page.keyboard.press('Escape'); await page.waitForTimeout(150); check('Esc hebt die Auswahl auf', await selN() === 0);
  const pts = []; for (const a of w) pts.push(await scr(a.x, a.z));
  const xa = Math.min(...pts.map(q => q[0])) - 30, xb = Math.max(...pts.map(q => q[0])) + 30, ya = Math.min(...pts.map(q => q[1])) - 30, yb = Math.max(...pts.map(q => q[1])) + 30;
  await page.keyboard.down('Shift'); await page.mouse.move(xa, ya); await page.mouse.down(); await page.mouse.move((xa + xb) / 2, (ya + yb) / 2, { steps: 4 }); await page.mouse.move(xb, yb, { steps: 4 });
  await shot('desktop-06-rahmen'); await page.mouse.up(); await page.keyboard.up('Shift'); await page.waitForTimeout(200);
  check('Auswahlrahmen (Umschalt+Ziehen) wählt alle', await selN() === w.length, String(await selN()));
  const cam3 = await ev(() => [ALM.Gfx.Cam.tx, ALM.Gfx.Cam.tz]);
  check('Rahmen verschiebt die Karte nicht', Math.hypot(cam3[0] - cam0[1], cam3[1] - cam0[2]) < 0.5);
  await page.keyboard.press('Escape');
  p = await scr(w[0].x, w[0].z); await page.mouse.move(p[0], p[1]); await page.mouse.down(); await page.mouse.move(p[0] + 60, p[1] + 40, { steps: 4 }); await page.mouse.move(xb, yb, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(200);
  check('Rahmen durch Ziehen ab einem Wehrmann', await selN() >= 1, String(await selN()));
  // Söldner am Tag: Rechtsklick auf einen Feind = Angriff
  await page.keyboard.press('g');
  await ev(() => { ALM.Sim.kampf.spawn('soeldner', 5, { x: 4, z: 46 }); ALM.Gfx.Cam.set({ x: 0, z: 34, dist: 58 }, true); }); await page.waitForTimeout(500);
  const f = await ev(() => { const f = ALM.Sim.S.foes[0]; return [f.id, f.x, f.z]; });
  p = await scr(f[1], f[2]); await page.mouse.click(p[0], p[1], { button: 'right' }); await page.waitForTimeout(200);
  w = await wehr(); check('Rechtsklick auf einen Feind = Angriffsbefehl', w.some(a => a.mode === 'attack'), w.map(a => a.mode).join(','));
  await page.waitForTimeout(1800); await shot('desktop-07-soeldner');
  await ev(() => { const f = ALM.Sim.S.foes[0]; ALM.Gfx.Cam.set({ x: f.x, z: f.z - 4, dist: 24, az: 0.9 }, true); }); await page.waitForTimeout(2500); await shot('desktop-08-gefecht-nah');
  p = await ev(() => { const f = ALM.Sim.S.foes[0]; const p = ALM.Gfx.toScreen(f.x, ALM.Terrain.h(f.x, f.z) + 1.2, f.z); return [p.x, p.y]; });
  await page.keyboard.press('Escape'); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(300); await shot('desktop-09-feind-info');
  await ff(60); await page.waitForTimeout(600); await shot('desktop-10-nach-gefecht');
  console.log('Stand:', await ev(() => JSON.stringify({ foes: ALM.Sim.S.foes.length, wehr: ALM.Sim.kampf.wehr().length, mun: ALM.Sim.S.res.munition, taler: Math.floor(ALM.Sim.S.res.taler), tot: ALM.Sim.stat('kampf.gefallen'), erlegt: ALM.Sim.stat('kampf.soeldner') })));
  await ff(200);
  // Nacht: Wölfe an der Weide
  await ev(() => { const S = ALM.Sim.S; ALM.Sim.kampf.dismiss('all'); S.clock = 22.5; ALM.Sim.kampf.spawn('wolf', 4, { x: 44, z: -34 }); ALM.Gfx.Cam.set({ x: 34, z: -24, dist: 34, az: 0.6 }, true); });
  await page.waitForTimeout(2500); await shot('desktop-11-woelfe-nacht');
  await ev(() => { const f = ALM.Sim.S.foes[0]; if (f) ALM.Gfx.Cam.set({ x: f.x, z: f.z, dist: 15, az: 1.2 }, true); }); await page.waitForTimeout(700); await shot('desktop-12-wolf-nah');
  await ev(() => { ALM.Sim.S.clock = 12; const f = ALM.Sim.S.foes[0]; if (f) ALM.Gfx.Cam.set({ x: f.x, z: f.z, dist: 14, az: 1.2 }, true); }); await page.waitForTimeout(900); await shot('desktop-13-wolf-tag');
  await ff(120);
  // Viehdieb, Wachturm, Bauleiste
  await ev(() => { ALM.Sim.kampf.spawn('dieb', 2, { x: 20, z: 38, from: 'pfad' }); ALM.Gfx.Cam.set({ x: 16, z: 32, dist: 26, az: 0.2 }, true); });
  await page.waitForTimeout(1500); await shot('desktop-14-diebe-turm');
  await ff(90);
  await ev(() => { ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('wachturm')[0] }); document.getElementById('toasts').innerHTML = ''; ALM.Gfx.Cam.set({ x: 14, z: 30, dist: 30, az: 0.7 }, true); ALM.Gfx.Cam.lift = ALM.Gfx.Cam.tlift = 4; }); await page.waitForTimeout(900); await shot('desktop-15-wachturm'); await ev(() => { ALM.Gfx.Cam.tlift = 0; });
  await ev(() => { ALM.UI.select(null); ALM.Gfx.Cam.set({ x: -24, z: 8, dist: 20, az: 0.5 }, true); }); await page.waitForTimeout(900); await shot('desktop-16-waffenkammer-nah');
  // Speichern und Laden mit Feinden
  await ev(() => { ALM.Sim.kampf.muster('all'); ALM.Sim.kampf.spawn('soeldner', 3, { x: 0, z: 40 }); ALM.Game.save(true); });
  const before = await ev(() => JSON.stringify([ALM.Sim.S.foes.length, ALM.Sim.kampf.wehr().length]));
  await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await page.waitForTimeout(800);
  await page.click('[data-m="continue"]'); await page.waitForTimeout(2200);
  const after = await ev(() => JSON.stringify([ALM.Sim.S.foes.length, ALM.Sim.kampf.wehr().length]));
  check('Laden mitten im Gefecht', before === after, `${before} → ${after}`);
  await ev(() => ALM.Gfx.Cam.set({ x: 0, z: 34, dist: 40, az: 0.4 }, true)); await page.waitForTimeout(1500); await shot('desktop-17-geladen');
} else {
  await ev(() => { ALM.Sim.S.trader = null; ALM.Sim.S.traderT = 1e9; ALM.Sim.kampf.muster('all'); ALM.Gfx.Cam.set({ x: -12, z: 28, dist: 40, az: 0.5 }, true); });
  await ev(() => ALM.Sim.kampf.order(ALM.Sim.kampf.wehr().map(a => a.id), { move: [-12, 30] })); await ff(30); await page.waitForTimeout(600);
  await shot('touch-02-aufgeboten');
  let w = await wehr();
  let p = await scr(w[0].x, w[0].z); await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(300);
  check('Antippen wählt einen Wehrmann', await selN() === 1);
  await shot('touch-03-auswahl');
  p = await scr(-20, 24, 0); await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(300);
  w = await wehr(); check('Ziel antippen = Bewegungsbefehl', w.filter(a => a.mode === 'move').length === 1);
  await page.tap('#kampf-all'); await page.waitForTimeout(300);
  check('Knopf „Alle Wehrleute“', await selN() === w.length, String(await selN()));
  await ev(() => { ALM.Sim.kampf.spawn('soeldner', 2, { x: -4, z: 44 }); ALM.Game.setSpeed(0); const f = ALM.Sim.S.foes[0]; ALM.Gfx.Cam.set({ x: f.x - 2, z: f.z - 5, dist: 40 }, true); }); await page.waitForTimeout(600);
  p = await ev(() => { const f = ALM.Sim.S.foes[0]; const p = ALM.Gfx.toScreen(f.x, ALM.Terrain.h(f.x, f.z) + 1.1, f.z); return [p.x, p.y]; });
  await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(300);
  w = await wehr(); check('Feind antippen = Angriffsbefehl', w.some(a => a.mode === 'attack'), w.map(a => a.mode).join(','));
  await ev(() => ALM.Game.setSpeed(1));
  await page.waitForTimeout(1500); await shot('touch-04-angriff');
  // Ein-Finger-Ziehen verschiebt weiterhin
  const c0 = await ev(() => [ALM.Gfx.Cam.tx, ALM.Gfx.Cam.tz]);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i })) });
  await touch('touchStart', [[500, 200]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[500 - i * 15, 200 - i * 5]]); await touch('touchEnd', []); await page.waitForTimeout(200);
  const c1 = await ev(() => [ALM.Gfx.Cam.tx, ALM.Gfx.Cam.tz]);
  check('Ein-Finger-Ziehen verschiebt die Karte', Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) > 2);
}
console.log(bad || errors ? `FEHLER: ${bad} Prüfungen, ${errors} Konsolenfehler` : 'alles in Ordnung');
await browser.close();
process.exit(bad || errors ? 1 : 0);
