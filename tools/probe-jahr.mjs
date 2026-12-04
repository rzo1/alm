// Sichtprüfung des Moduls „jahr“ im Browser: node tools/probe-jahr.mjs <outdir> [qualität]
// Baut eine Alm mit Stall, Kühen und Heuschober im Endlosspiel auf und zeigt Mahd, Heuhaufen, Almabtrieb,
// Winterstall, Verderb-Hinweise und Almauftrieb. Achtet auf Konsolenfehler.
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out, q = 'high'] = process.argv.slice(2);
if (!out) { console.log('Aufruf: node tools/probe-jahr.mjs <outdir> [low|medium|high]'); process.exit(1); }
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
const sim = (sec, hold) => ev(([sec, hold]) => { const S = ALM.Sim.S; for (let i = 0; i < sec * 30; i++) { ALM.Sim.update(1 / 30); if (hold) { S.seasonDay = 0; if (S.clock > hold[1]) S.clock = hold[0]; } } }, [sec, hold]);

await page.click('[data-m="start"]'); await page.waitForTimeout(1600);
// Tutorial ohne Jahreslauf: am Heustadel darf sich nichts geändert haben
console.log('Tutorial:', await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const S = ALM.Sim.S, b = S.buildings.find(q => q.type === 'heustadel'); ALM.UI.select({ kind: 'building', ref: b });
  return JSON.stringify({ aktiv: ALM.Sim.jahr.active(), info: document.querySelector('#info').innerText.replace(/\s+/g, ' ').slice(0, 160), uhr: document.querySelector('#clock').innerText.replace(/\s+/g, ' ') });
}));
await page.waitForTimeout(700); await shot('jahr-0-tutorial-stadel');
const info = await ev(() => {
  const { Sim, UI, Gfx } = ALM, S = Sim.S;
  ALM.Tutorial.stop(); Sim.goEndless(); S.weather.t = 1e9; S.nextMarket = 999;
  Object.assign(S.res, { bretter: 99, taler: 99, proviant: 900, milch: 14, ei: 8 });
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['heuschober', -38, 30, 0]]) Sim.place(t, x, z, r, { free: true, instant: true });
  UI.setBuildList(S.unlocked);
  const st = Sim.builtOf('stall')[0];
  for (let i = 0; i < 4; i++) Sim.buyCow(st.id);
  S.season = 'sommer'; S.seasonDay = 0; S.clock = 9;
  for (let i = 0; i < 9000; i++) { Sim.update(1 / 30); S.seasonDay = 0; if (S.clock > 16) S.clock = 9; }
  const hs = S.buildings.find(q => q.type === 'heustadel');
  Gfx.Cam.set({ x: hs.x, z: hs.z + 4, dist: 44, az: 0.5 }, true); UI.select({ kind: 'building', ref: hs });
  return { pop: S.agents.length, cows: S.cows.length, heu: S.res.heu, mahder: S.buildings.filter(b => ALM.BUILDINGS[b.type].hand).map(b => { const a = b.worker && Sim.getA(b.worker); return a ? a.name + ': ' + a.status : '-'; }) };
});
console.log('Aufbau:', JSON.stringify(info));
await page.waitForTimeout(2500); await shot('jahr-1-heustadel-info');
// dem Mahder beim Mähen zusehen
await ev(() => { const S = ALM.Sim.S; for (let i = 0; i < 3000; i++) { ALM.Sim.update(1 / 30); const m = S.agents.find(a => a.anim === 'mow'); if (m && m.plan[0] && m.plan[0].t < 5) { ALM.UI.select({ kind: 'agent', ref: m }); ALM.Gfx.Cam.set({ x: m.x, z: m.z, dist: 16, az: 0.6 }, true); return; } } });
await page.waitForTimeout(1500); await shot('jahr-2-mahder');
await ev(() => { const S = ALM.Sim.S; for (let i = 0; i < 3000; i++) { ALM.Sim.update(1 / 30); const m = S.agents.find(a => a.carry === 'heu'); if (m) { ALM.Gfx.Cam.set({ x: m.x, z: m.z, dist: 14, az: 0.6 }, true); return; } } });
await page.waitForTimeout(700); await shot('jahr-3-heu-tragen');
await ev(() => { const b = ALM.Sim.builtOf('heuschober')[0]; ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x: b.x, z: b.z + 2, dist: 24, az: 0.5 }, true); });
await page.waitForTimeout(1500); await shot('jahr-4-heuschober');
// die Bauleiste hat Kategorien: erst die richtige öffnen (ein offenes Infofenster verdeckt sie auf kleinen Schirmen nicht am Desktop)
if (!(await page.locator('[data-build="heuschober"]').count())) await page.click('.bb-tab[data-cat="vieh"]');
await page.locator('[data-build="heuschober"]').screenshot({ path: `${out}/jahr-4b-vorschaubild.png` });
// Herbst: Almabtrieb
await ev(() => { const S = ALM.Sim.S; S.clock = 10; ALM.Sim.jahr.setSeason('herbst'); const st = ALM.Sim.builtOf('stall')[0]; ALM.UI.select({ kind: 'building', ref: st }); ALM.Gfx.Cam.set({ x: st.x, z: st.z - 6, dist: 46, az: 0.4 }, true); });
await page.waitForTimeout(1200); await shot('jahr-5-herbst-stall');
await page.click('[data-act="jahrabtrieb"]'); await page.waitForTimeout(400); await shot('jahr-6-abtrieb-frage');
await page.click('[data-c="yes"]'); await page.waitForTimeout(300);
await sim(14, [9, 16]);
await ev(() => { const c = ALM.Sim.S.cows[0]; ALM.UI.select(null); if (c) ALM.Gfx.Cam.set({ x: c.x, z: c.z, dist: 15, az: 0.9 }, true); });
await page.waitForTimeout(1500); await shot('jahr-7-abtrieb-kuehe');
await ev(() => { const c = ALM.Sim.S.cows[0]; if (c) ALM.Gfx.Cam.set({ x: c.x, z: c.z + 6, dist: 40, az: 0.2 }, true); });
await page.waitForTimeout(2500); await shot('jahr-8-abtrieb-zug');
await sim(200, [9, 16]);
console.log('nach dem Abtrieb:', await ev(() => JSON.stringify({ cows: ALM.Sim.S.cows.length, tal: ALM.Sim.jahr.inValley().length, fest: ALM.Sim.S.festBoost.toFixed(0) })));
// Winter: Almhaus-Info (Verderb, Tagwerk), Uhr
await ev(() => { const S = ALM.Sim.S; ALM.Sim.jahr.setSeason('winter'); S.clock = 10; S.res.milch = 14; const b = S.buildings.find(q => q.type === 'almhaus'); ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x: b.x, z: b.z + 4, dist: 50, az: 0.35 }, true); });
await sim(20, [9, 16]);
await page.waitForTimeout(1500); await shot('jahr-9-winter-almhaus');
console.log('Uhr:', await ev(() => document.querySelector('#clock').innerText.replace(/\s+/g, ' ')), '| Verderb:', await ev(() => JSON.stringify(ALM.Sim.jahr.spoilage().map(e => [e.res, e.n, e.left.toFixed(1)]))));
// Frühling: Almauftrieb – danach ein Hungerwinter mit Kühen im Stall
await ev(() => { const S = ALM.Sim.S; S.clock = 9; ALM.Sim.jahr.setSeason('fruehling'); ALM.UI.select(null); });
await sim(60, [9, 16]);
await ev(() => { const c = ALM.Sim.S.cows[0]; if (c) ALM.Gfx.Cam.set({ x: c.x, z: c.z, dist: 30, az: 0.4 }, true); });
await page.waitForTimeout(1500); await shot('jahr-10-auftrieb');
await sim(240, [9, 16]);
console.log('nach dem Auftrieb:', await ev(() => JSON.stringify({ cows: ALM.Sim.S.cows.map(c => c.name + ':' + c.state), tal: ALM.Sim.jahr.inValley().length })));
await ev(() => { const S = ALM.Sim.S; S.res.heu = 3; for (const b of S.buildings) if (ALM.BUILDINGS[b.type].hand) ALM.Sim.jahr.setMow(b.id, false); ALM.Sim.jahr.setSeason('winter'); S.clock = 9; });
await sim(500, [8, 17]);
await ev(() => { const st = ALM.Sim.builtOf('stall')[0]; ALM.UI.select({ kind: 'building', ref: st }); ALM.Gfx.Cam.set({ x: st.x, z: st.z, dist: 40, az: 0.4 }, true); });
await page.waitForTimeout(1500); await shot('jahr-11-hungerwinter');
console.log('Hunger:', await ev(() => JSON.stringify(ALM.Sim.S.cows.map(c => c.name + ' ' + (c.hunger || 0).toFixed(2) + ' ' + c.state))));
// Handel im Herbst: teurer Proviant
await ev(() => { const S = ALM.Sim.S; S.res.heu = 60; ALM.Sim.jahr.setSeason('herbst'); S.clock = 10; ALM.Sim.spawnTrader(); for (let i = 0; i < 3000 && !(S.trader && S.trader.state === 'waiting'); i++) ALM.Sim.update(1 / 30); ALM.UI.select(null); ALM.UI.openTrade(); });
await page.waitForTimeout(600); await shot('jahr-12-handel-herbst');
await ev(() => ALM.UI.closeModal());
// Speichern/Laden und Bildrate
const rt = await ev(() => { const j = ALM.Sim.serialize(); ALM.Sim.load(j); return { same: ALM.Sim.serialize() === j, heu: ALM.Sim.S.res.heu }; });
await page.waitForTimeout(1000);
const fps = await ev(() => new Promise(res => { let n = 0, lt = performance.now(), worst = 0; const t0 = lt; const f = () => { const t = performance.now(); worst = Math.max(worst, t - lt); lt = t; n++; if (t - t0 > 3000) res({ fps: (n / 3).toFixed(1), worst: worst.toFixed(0) }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
console.log('Laden:', JSON.stringify(rt), 'Bildrate:', JSON.stringify(fps), 'Zeichenaufrufe:', JSON.stringify(await ev(() => ALM.Gfx.info())));
console.log(errors ? `FEHLER: ${errors} Konsolenfehler` : 'OK: keine Konsolenfehler');
await browser.close();
process.exit(errors ? 1 : 0);
