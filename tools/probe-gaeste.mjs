// Sichtprüfung des Gäste-Moduls im Browser: node tools/probe-gaeste.mjs <ausgabeordner> [qualität]
// Baut eine Alm mit Berggasthaus und Matratzenlager auf, lässt Wanderer kommen und macht Screenshots.
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out, q = 'high'] = process.argv.slice(2);
if (!out) { console.log('Aufruf: node tools/probe-gaeste.mjs <ausgabeordner> [low|medium|high|ultra]'); process.exit(1); }
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(8000); blaettern(page);
let errors = 0; const seen = new Set();
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); if (m.type() === 'error') errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1200);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async n => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const ff = async sec => { for (let t = 0; t < sec; t += 10) { await ev(n => { for (let i = 0; i < n * 30; i++) ALM.Sim.update(1 / 30); }, Math.min(10, sec - t)); await page.waitForTimeout(50); } };

// Titelbild: Wanderer als Belebung
await ff(120);
console.log('Titelbild: Wanderer', await ev(() => ALM.Sim.S.guests.length), 'Taler', await ev(() => ALM.Sim.S.res.taler));
await shot('g0-titel');

// Alm mit Gasthaus im Endlosspiel
await page.click('[data-m="start"]'); await page.waitForTimeout(1600);
const pos = await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const S = ALM.Sim.S; ALM.Tutorial.stop(); ALM.Sim.goEndless();
  S.unlocked = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette', 'wirtshaus', 'lager_gaeste'];
  Object.assign(S.res, { bretter: 99, taler: 50, kaese: 12, bergkaese: 12, sirup: 12, milch: 8, proviant: 300 });
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['holzfaeller', -42, -4, 1], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0]]) ALM.Sim.place(t, x, z, r, { free: true, instant: true });
  const spot = (type, cx, cz) => { for (let r = 0; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (ALM.Sim.canPlace(type, x, z, 0).ok) return [x, z]; } };
  const p = spot('wirtshaus', 16, 34), inn = ALM.Sim.place('wirtshaus', p[0], p[1], 0, { free: true, instant: true });
  const l = spot('lager_gaeste', 34, 40); ALM.Sim.place('lager_gaeste', l[0], l[1], 0, { free: true, instant: true });
  ALM.UI.setBuildList(S.unlocked); S.clock = 9.5;
  for (let i = 0; i < 2400; i++) ALM.Sim.update(1 / 30);
  return { inn: inn.id, x: p[0], z: p[1], wirt: inn.worker, lager: l };
});
console.log('Gasthaus', JSON.stringify(pos));
await page.waitForTimeout(600);
await ev(() => { ALM.Sim.gaeste.setServe('bergkaese', true); ALM.Sim.gaeste.spawn(3, { arrived: true, goal: 'einkehr' }); ALM.Sim.gaeste.spawn(2, { arrived: true, goal: 'einkehr' }); ALM.Sim.gaeste.spawn(2, { goal: 'einkehr' }); });
await ev(p => ALM.Gfx.Cam.set({ x: p.x, z: p.z + 2, dist: 26, az: 0.5 }, true), pos);
await ff(14); await shot('g1-terrasse');
await ev(p => ALM.Gfx.Cam.set({ x: p.x, z: p.z + 1, dist: 17, az: -0.6 }, true), pos); await ff(4); await shot('g2-nah');
await ev(p => { ALM.UI.select({ kind: 'building', ref: ALM.Sim.getB(p.inn) }); ALM.Gfx.Cam.set({ x: p.x + 4, z: p.z, dist: 44, az: 0.2 }, true); }, pos); await ff(6); await shot('g3-info');
await page.click('[data-act="ausschank_bergkaese"]'); await page.waitForTimeout(300);
console.log('Bergkäse nach Klick gesperrt:', await ev(() => !ALM.Sim.gaeste.serves('bergkaese')));
await ev(() => { const g = ALM.Sim.S.guests.find(g => g.state !== 'walk') || ALM.Sim.S.guests[0]; if (g) ALM.UI.select({ kind: 'guest', ref: g }); }); await page.waitForTimeout(400); await shot('g4-gast');
// Anklicken eines Wanderers mit der Maus
const hit = await ev(() => { const g = ALM.Sim.S.guests.find(g => g.state === 'eat' || g.state === 'rest'); if (!g) return null; ALM.UI.select(null); const p = ALM.Gfx.toScreen(g.x, ALM.Terrain.h(g.x, g.z) + 1.3, g.z); return [p.x, p.y]; });
if (hit) { await page.mouse.click(hit[0], hit[1]); await page.waitForTimeout(300); console.log('Mausklick wählt:', await ev(() => ALM.UI.selection && ALM.UI.selection.kind)); }
// Aufstieg am Saumpfad
await ev(() => { ALM.UI.select(null); ALM.Sim.gaeste.spawn(3, { goal: 'gipfel' }); }); await ff(22);
await ev(() => { const g = ALM.Sim.S.guests.filter(g => g.state === 'walk' && g.z > 30)[0]; if (g) ALM.Gfx.Cam.set({ x: g.x, z: g.z, dist: 20, az: 0.9 }, true); }); await page.waitForTimeout(700); await shot('g5-saumpfad');
// Matratzenlager und Abend
await ev(p => { ALM.Gfx.Cam.set({ x: p.lager[0], z: p.lager[1], dist: 20, az: 0.5 }, true); }, pos); await shot('g6-lager');
await ev(p => { ALM.Sim.S.clock = 19.6; ALM.Sim.gaeste.spawn(3, { arrived: true, goal: 'einkehr' }); ALM.Gfx.Cam.set({ x: p.x, z: p.z + 2, dist: 30, az: 0.4 }, true); }, pos); await ff(20); await page.waitForTimeout(1500); await shot('g7-abend');
// Bauleiste mit Vorschaubildern
await ev(p => { ALM.Sim.S.clock = 11; ALM.Gfx.Cam.set({ x: p.x - 6, z: p.z - 10, dist: 70, az: 0.3 }, true); }, pos); await page.waitForTimeout(1200); await shot('g8-uebersicht');
// Abriss mit Gästen
await ev(p => { ALM.Sim.demolish(p.inn); }, pos); await ff(10);
console.log('nach Abriss: Gäste', await ev(() => ALM.Sim.S.guests.map(g => g.state + ':' + g.then).join(',')), 'Einnahmen', await ev(() => JSON.stringify(ALM.Sim.gaeste.income())), 'Ruf', await ev(() => ALM.Sim.gaeste.reputation().toFixed(1)));
// Speichern und Laden
await ev(() => { ALM.Sim.gaeste.spawn(2, { goal: 'durch' }); for (let i = 0; i < 300; i++) ALM.Sim.update(1 / 30); ALM.Game.save(true); }); await page.waitForTimeout(300);
const before = await ev(() => ALM.Sim.S.guests.length);
await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await page.waitForTimeout(800);
await page.click('[data-m="continue"]'); await page.waitForTimeout(2200);
console.log('Laden: Gäste vorher', before, 'nachher', await ev(() => ALM.Sim.S.guests.length)); await ff(5); await shot('g9-geladen');
console.log(errors ? `FEHLER: ${errors} Konsolenfehler` : 'keine Konsolenfehler');
await browser.close();
process.exit(errors ? 1 : 0);
