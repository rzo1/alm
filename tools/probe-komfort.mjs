// Sichtprüfung des Moduls „komfort“ im Browser: node tools/probe-komfort.mjs <outdir> [qualität] [touch]
// Baut eine fertige Alm mit Dorfplatz, Wetterhahn und zwei Ställen auf und fotografiert Tag, Abend am Feuer, Nacht und Gewitter.
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out, q = 'high', mode = ''] = process.argv.slice(2);
if (!out) { console.log('Aufruf: node tools/probe-komfort.mjs <outdir> [low|medium|high|ultra] [touch]'); process.exit(1); }
const mobile = mode === 'touch';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext(mobile ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 810 } });
const page = await ctx.newPage(); page.setDefaultTimeout(8000); blaettern(page);
let errors = 0; const seen = new Set();
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); if (m.type() === 'error') errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1200);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async n => { await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const tap = sel => mobile ? page.tap(sel) : page.click(sel);
const ff = sec => ev(n => { for (let i = 0; i < n * 30; i++) ALM.Sim.update(1 / 30); }, sec);
const fps = () => ev(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 2500) res(n / 2.5); else requestAnimationFrame(f); }; f(); }));

await tap('[data-m="start"]'); await page.waitForTimeout(1600);
const info = await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const S = ALM.Sim.S, Sim = ALM.Sim;
  S.unlocked = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette', 'wetterhahn', 'feuerstelle']; S.res.bretter = 99; S.res.taler = 200; S.mode = 'endless';
  ALM.Tutorial.stop(); ALM.UI.setBuildList(S.unlocked);
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['wohnhuette', -24, 4, 0], ['holzfaeller', -42, -4, 1], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0], ['kaesekeller', 2, -30, 0], ['sudhuette', 17, 20, 3], ['stall', 52, -8, 0]]) Sim.place(t, x, z, r, { free: true, instant: true });
  const spot = (type, cx, cz) => { for (let r = 0; r < 40; r += 1) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (Sim.canPlace(type, x, z, 0).ok) return [x, z]; } };
  const f = Sim.place('feuerstelle', ...spot('feuerstelle', 2, 11), 0, { free: true, instant: true }), w = Sim.place('wetterhahn', ...spot('wetterhahn', 14, -8), 0, { free: true, instant: true });
  for (let i = 0; i < 3000; i++) Sim.update(1 / 30);
  for (const st of Sim.builtOf('stall')) for (let i = 0; i < 3; i++) Sim.buyCow(st.id);
  for (let i = 0; i < 3000; i++) Sim.update(1 / 30);
  S.clock = 14; S.weather.cover = 0.2;
  return { f: [f.x, f.z, f.id], w: [w.x, w.z, w.id], agents: S.agents.length, cows: S.cows.length, hirten: Sim.builtOf('stall').map(b => !!b.worker) };
});
console.log('Aufbau:', JSON.stringify(info));
const [fx, fz] = info.f, [wx, wz] = info.w;
const cam = o => ev(o => ALM.Gfx.Cam.set(o, true), o);
await page.waitForTimeout(600);

// Tag: Bauleiste mit Vorschaubildern, Dorfplatz und Wetterhahn aus der Nähe
await cam({ x: fx, z: fz, dist: 26, az: 0.5 }); await page.waitForTimeout(1500); await shot('k1-dorfplatz-tag');
await cam({ x: wx, z: wz, dist: 20, az: 0.9 }); await ev(() => { ALM.Gfx.Cam.tilt = ALM.Gfx.Cam.ttilt = -0.25; }); await page.waitForTimeout(1200); await shot('k2-wetterhahn');
await page.screenshot({ path: `${out}/k3-bauleiste.png`, clip: mobile ? { x: 0, y: 250, width: 844, height: 140 } : { x: 200, y: 640, width: 1040, height: 170 } }); console.log('shot k3-bauleiste');
// Bauvorschau (Geist) der Feuerstelle
if (!mobile) { await page.click('[data-build="feuerstelle"]'); await page.mouse.move(760, 420); await page.waitForTimeout(400); await shot('k4-geist'); await page.keyboard.press('Escape'); await page.waitForTimeout(200); }

// Infofenster: Kapelle (Wetterglocke) – läuten und wieder auslassen
await ev(() => { ALM.Gfx.Cam.tilt = ALM.Gfx.Cam.ttilt = 0; const k = ALM.Sim.builtOf('kapelle')[0]; ALM.UI.select({ kind: 'building', ref: k }); ALM.Gfx.Cam.set({ x: k.x, z: k.z, dist: 30 }, true); }); await page.waitForTimeout(400); await shot('k5-kapelle-info');
await tap('[data-act="kfringin"]'); await ff(25); await page.waitForTimeout(400);
console.log('Wetterglocke: alle im Stall =', await ev(() => ALM.Sim.cowsSheltered()), JSON.stringify(await ev(() => ALM.Sim.komfort.ringState())));
await shot('k6-kapelle-gelaeutet');
await tap('[data-act="kfringout"]'); await ff(25); await page.waitForTimeout(300);
console.log('Wetterglocke: alle grasen =', await ev(() => ALM.Sim.cowsGrazing() && !ALM.Sim.S.buildings.some(b => b.shelter)));

// Gewitter mit Wetterhahn
await ev(() => { ALM.Sim.setWeather('brewing', 40, 'storm', 30); }); await ff(20); await page.waitForTimeout(600);
await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('wetterhahn')[0] }));
await cam({ x: wx, z: wz, dist: 30, az: 0.9 }); await page.waitForTimeout(1500); await shot('k7-gewitter-wetterhahn');
console.log('Wetterhahn: alle im Stall =', await ev(() => ALM.Sim.cowsSheltered()), 'Handbefehl:', await ev(() => ALM.Sim.S.buildings.some(b => b.shelter)));
await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('stall')[0] })); await page.waitForTimeout(400); await shot('k8-stall-info');
await ev(() => { ALM.Sim.setWeather('clear', 500); const w = ALM.Sim.S.weather; w.cover = 0.2; w.rain = 0; w.dark = 0; }); await ff(20);
console.log('nach dem Gewitter: alle grasen =', await ev(() => ALM.Sim.cowsGrazing()));

// Abend: Feuer wird entzündet, die Leute kommen zusammen
await ev(() => { ALM.UI.select(null); ALM.Sim.S.clock = 20.95; });
await cam({ x: fx, z: fz, dist: 24, az: 0.6 }); await ff(3); await page.waitForTimeout(1500); await shot('k9-feuer-entzuendet');
await ff(14); await page.waitForTimeout(2500); await shot('k10-am-feuer');
console.log('am Feuer:', await ev(() => ALM.Sim.komfort.gathering()), 'Status:', await ev(() => ALM.Sim.S.agents.map(a => a.status).join(' | ')), 'Uhr', await ev(() => ALM.Sim.S.clock.toFixed(2)));
await ev(([x, z]) => { const b = ALM.Sim.S.buildings.find(b => b.type === 'feuerstelle'); ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x, z, dist: 15, az: 2.2 }, true); }, [fx, fz]); await page.waitForTimeout(2200); await shot('k11-feuer-nah-info');
console.log('FPS am Feuer (' + q + '):', (await fps()).toFixed(1));
await ev(() => ALM.UI.select(null)); await cam({ x: fx, z: fz - 6, dist: 70, az: 0.4 }); await page.waitForTimeout(2000); await shot('k12-nacht-uebersicht');
// Schalter aus
await ev(() => { const b = ALM.Sim.S.buildings.find(b => b.type === 'feuerstelle'); ALM.UI.select({ kind: 'building', ref: b }); }); await page.waitForTimeout(300);
await tap('[data-act="kffireoff"]'); await cam({ x: fx, z: fz, dist: 24, az: 0.6 }); await page.waitForTimeout(2500); await shot('k13-feuer-aus');
await tap('[data-act="kffireon"]'); await page.waitForTimeout(300);
// Speichern und Laden mitten in der Nacht
if (!mobile) {
  const before = await ev(() => { ALM.Game.save(true); return JSON.stringify([ALM.Sim.komfort.fireLit(), ALM.Sim.cowsSheltered(), ALM.Sim.S.buildings.length]); });
  await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await page.waitForTimeout(800);
  await page.click('[data-m="continue"]'); await page.waitForTimeout(2500);
  const after = await ev(() => JSON.stringify([ALM.Sim.komfort.fireLit(), ALM.Sim.cowsSheltered(), ALM.Sim.S.buildings.length]));
  console.log('Speichern/Laden nachts: vor', before, 'nach', after, before === after ? 'OK' : 'ABWEICHUNG');
  await ev(([x, z]) => ALM.Gfx.Cam.set({ x, z, dist: 24, az: 0.6 }, true), [fx, fz]); await page.waitForTimeout(2500); await shot('k14-nach-dem-laden');
  await ff(160); await page.waitForTimeout(1500);
  console.log('Morgen: Uhr', await ev(() => ALM.Sim.S.clock.toFixed(2)), 'Feuer', await ev(() => ALM.Sim.komfort.fireLit()), 'grasen', await ev(() => ALM.Sim.cowsGrazing()), 'verbrannt', await ev(() => ALM.Sim.stat('burned.bretter')));
  await shot('k15-morgen');
}
console.log(errors ? `FEHLER in der Konsole: ${errors}` : 'keine Konsolenfehler');
await browser.close();
process.exit(errors ? 1 : 0);
