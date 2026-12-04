// Sichtprüfung des Moduls „hof“ im Browser: node tools/probe-hof.mjs <outdir> [qualität]
// Baut eine fertige Alm mit Hühnerstall, Hennen und Almküche auf, löst den Adler aus und macht Bildschirmfotos.
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out, q = 'high'] = process.argv.slice(2);
if (!out) { console.log('Aufruf: node tools/probe-hof.mjs <outdir> [low|medium|high]'); process.exit(1); }
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 } });
const page = await ctx.newPage(); page.setDefaultTimeout(8000); blaettern(page);
let errors = 0; const seen = new Set();
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); if (m.type() === 'error') errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async n => { await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };

await page.click('[data-m="start"]'); await page.waitForTimeout(1600);
const info = await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const { Sim, UI, Gfx, BUILDINGS } = ALM, S = Sim.S;
  S.mode = 'endless'; ALM.Tutorial.stop();
  S.unlocked = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette', 'huehnerstall', 'kueche'];
  Object.assign(S.res, { bretter: 99, taler: 99, proviant: 200, mehl: 20, milch: 12, sirup: 6, kaese: 4 });
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['huehnerstall', -4, 24, 0], ['kueche', -20, 9, 0]]) {
    Sim.place(t, x, z, r, { free: true, instant: true });
  }
  UI.setBuildList(S.unlocked);
  const st = Sim.builtOf('huehnerstall')[0];
  for (let i = 0; i < 6; i++) Sim.hof.buyHen(st.id);
  S.clock = 9;
  for (let i = 0; i < 4500; i++) { Sim.update(1 / 30); if (S.clock > 15) S.clock = 9; }
  Gfx.Cam.set({ x: st.x, z: st.z + 3, dist: 20, az: 0.5 }, true);
  return { hens: S.hens.length, out: S.hens.filter(h => h.st !== 'in').length, nest: st.eggs, ei: S.res.ei, schmarrn: S.res.schmarrn, kuchen: S.res.kuchen, nocken: S.res.nocken, koch: S.agents.filter(a => a.look === 'koch').map(a => a.name + ': ' + a.status), small: BUILDINGS.huehnerstall.small };
});
console.log('Aufbau:', JSON.stringify(info));
await page.waitForTimeout(2500); await shot('hof-1-huehnerstall');
await ev(() => { const b = ALM.Sim.builtOf('huehnerstall')[0]; ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ dist: 34 }, true); });
await page.waitForTimeout(800); await shot('hof-2-info-stall');
await page.click('[data-act="henshut"]'); await page.waitForTimeout(6000); await shot('hof-3-eingesperrt');
console.log('eingesperrt:', await ev(() => ALM.Sim.S.hens.map(h => h.st).join(',')));
await page.click('[data-act="henshut"]'); await page.waitForTimeout(5000);
// Adler: kreisen, Sturzflug, Abflug
await ev(() => { ALM.Sim.S.agents.forEach(a => { if (!a.job) { a.x = -50; a.z = -40; a.plan = []; } }); ALM.UI.select(null); ALM.Sim.hof.eagle({ warn: 7 }); ALM.Gfx.Cam.set({ dist: 70, az: 0.5 }, true); });
await page.waitForTimeout(4500); await shot('hof-4-adler-kreist');
console.log('Adler:', await ev(() => JSON.stringify(ALM.Sim.S.eagle && { st: ALM.Sim.S.eagle.st, y: ALM.Sim.S.eagle.y.toFixed(1), r: ALM.Sim.S.eagle.r })));
await ev(() => { const e = ALM.Sim.S.eagle; if (e) ALM.Gfx.Cam.set({ x: e.x, z: e.z, dist: 42 }, true); }); await page.waitForTimeout(120); await shot('hof-5-adler-nah');
await ev(() => { const b = ALM.Sim.builtOf('huehnerstall')[0]; ALM.Gfx.Cam.set({ x: b.x, z: b.z + 4, dist: 30 }, true); });
await page.waitForFunction(() => !ALM.Sim.S.eagle || ALM.Sim.S.eagle.st !== 'circle', null, { timeout: 30000 });
await page.waitForTimeout(500); await shot('hof-6-sturzflug');
await page.waitForTimeout(2500); await shot('hof-7-abflug');
console.log('nach dem Adler:', await ev(() => JSON.stringify({ hens: ALM.Sim.S.hens.length, eagle: ALM.Sim.S.eagle && ALM.Sim.S.eagle.st, got: ALM.Sim.S.eagle && ALM.Sim.S.eagle.got })));
// Küche
await ev(() => { const b = ALM.Sim.builtOf('kueche')[0]; ALM.Gfx.Cam.set({ x: b.x, z: b.z + 2, dist: 22, az: 0.4 }, true); ALM.UI.select({ kind: 'building', ref: b }); });
await page.waitForTimeout(1800); await shot('hof-8-kueche');
await page.click('[data-act="rec_kuchen"]'); await page.waitForTimeout(300);
console.log('Kuchen nach Klick erlaubt:', await ev(() => ALM.Sim.hof.recipeOn(ALM.Sim.builtOf('kueche')[0], 'kuchen')));
await ev(() => { ALM.Gfx.Cam.set({ az: 2.6, dist: 30 }, true); }); await page.waitForTimeout(1200); await shot('hof-9-kueche-hinten');
// Nacht: Hühner im Stall
await ev(() => { ALM.UI.select(null); ALM.Sim.S.clock = 20.2; for (let i = 0; i < 900; i++) ALM.Sim.update(1 / 30); const b = ALM.Sim.builtOf('huehnerstall')[0]; ALM.Gfx.Cam.set({ x: b.x, z: b.z + 3, dist: 22, az: 0.5 }, true); });
await page.waitForTimeout(1500); await shot('hof-10-abend');
console.log('abends:', await ev(() => ALM.Sim.S.hens.map(h => h.st).join(',')));
// Handel: Mehl kaufen, Speisen verkaufen
await ev(() => { ALM.Sim.S.clock = 10; ALM.Sim.spawnTrader(); for (let i = 0; i < 3000 && !(ALM.Sim.S.trader && ALM.Sim.S.trader.state === 'waiting'); i++) ALM.Sim.update(1 / 30); ALM.UI.openTrade(); });
await page.waitForTimeout(600); await shot('hof-11-handel');
await ev(() => ALM.UI.closeModal());
// Speichern / Laden mit laufendem Adler
const rt = await ev(() => { ALM.Sim.hof.eagle({ warn: 60 }); for (let i = 0; i < 200; i++) ALM.Sim.update(1 / 30); const j = ALM.Sim.serialize(); ALM.Sim.load(j); return { same: ALM.Sim.serialize() === j, hens: ALM.Sim.S.hens.length, eagle: !!ALM.Sim.S.eagle }; });
await page.waitForTimeout(1200); await shot('hof-12-geladen');
console.log('Laden:', JSON.stringify(rt), 'Zeichenaufrufe:', JSON.stringify(await ev(() => ALM.Gfx.info())));
// Bildrate mit vielen Hühnern
const fps = await ev(() => new Promise(res => { const S = ALM.Sim.S; for (let k = 0; k < 4; k++) { const b = ALM.Sim.place('huehnerstall', -30 + k * 9, 34, 0, { free: true, instant: true }); if (b) for (let i = 0; i < 6; i++) ALM.Sim.hof.addHen(b.id); }
  let n = 0, worst = 0, lt = performance.now(); const t0 = lt; const f = () => { const t = performance.now(); worst = Math.max(worst, t - lt); lt = t; n++; if (t - t0 > 3000) res({ hens: S.hens.length, fps: (n / 3).toFixed(1), worst: worst.toFixed(0) }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
console.log('Bildrate:', JSON.stringify(fps));
console.log(errors ? `FEHLER: ${errors} Konsolenfehler` : 'OK: keine Konsolenfehler');
await browser.close();
process.exit(errors ? 1 : 0);
