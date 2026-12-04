// Sichtprüfung des Moduls „schafe“ im Browser: node tools/probe-schafe.mjs <outdir> [qualität]
// Baut eine Alm mit Schäferei, Herde, Hund, Webstube und Unterstand auf, macht den Bergführer, startet einen Trieb
// (ins Tal – oder über den Pass, wenn die Karte einen Steig hat) und macht Bildschirmfotos.
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out, q = 'high'] = process.argv.slice(2);
if (!out) { console.log('Aufruf: node tools/probe-schafe.mjs <outdir> [low|medium|high]'); process.exit(1); }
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
const fwd = (sec, keep) => ev(([sec, keep]) => { const { Sim } = ALM; for (let i = 0; i < sec * 30; i++) { Sim.update(1 / 30); if (keep && (Sim.S.clock > 15 || Sim.S.clock < 7)) Sim.S.clock = 9; } }, [sec, keep]);

await page.click('[data-m="start"]'); await page.waitForTimeout(1600);
const info = await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const { Sim, UI, Gfx } = ALM, S = Sim.S, sf = Sim.schafe;
  S.mode = 'endless'; ALM.Tutorial.stop();
  S.unlocked = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'schaeferei', 'webstube', 'unterstand', 'wirtshaus'];
  Object.assign(S.res, { bretter: 99, taler: 300, proviant: 300, wolle: 9 });
  const spot = (t, cx, cz) => { for (let r = 0; r < 50; r += 2) for (let a = 0; a < 6.28; a += 0.4) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (Sim.canPlace(t, x, z, 0, { ignoreAlm: true }).ok) return Sim.place(t, x, z, 0, { free: true, instant: true }); } return null; };
  spot('wohnhuette', 9, -19); spot('wohnhuette', -22, -22);
  const fold = spot('schaeferei', -12, 34), web = spot('webstube', 18, 18), ust = spot('unterstand', 4, 44);
  for (let i = 0; i < 4; i++) Sim.X.addAgent({ name: ['Hias', 'Girgl', 'Wastl', 'Luis'][i], look: 'knecht', x: -4 + i, z: 8 });
  UI.setBuildList(S.unlocked);
  S.clock = 9;
  for (let i = 0; i < 90; i++) Sim.update(1 / 30);
  sf.add(26, { f: fold.id }); for (const s of S.sheep) s.w = Math.random() < 0.5 ? 1 : 0.1;
  sf.lambs(fold.id);
  const dog = sf.buyDog(fold.id), luis = S.agents.find(a => a.name === 'Luis');
  const guide = sf.setGuide(luis.id);
  for (let i = 0; i < 1800; i++) { Sim.update(1 / 30); if (S.clock > 15) S.clock = 9; }
  Gfx.Cam.set({ x: fold.x, z: fold.z + 2, dist: 30, az: 0.5 }, true);
  return { fold: fold.id, web: web && web.id, ust: !!ust, sheep: S.sheep.length, dog: dog && dog.name, guide, flock: sf.flock(fold.id), wolle: S.res.wolle, loden: S.res.loden, janker: sf.janker() };
});
console.log('Aufbau:', JSON.stringify(info));
await page.waitForTimeout(2500); await shot('schafe-1-schaeferei');
await ev(id => { const { Sim, UI, Gfx } = ALM, b = Sim.getB(id), fl = Sim.schafe.flock(id); UI.select({ kind: 'building', ref: b }); Gfx.Cam.set({ x: fl.x, z: fl.z, dist: 24, az: 0.9 }, true); }, info.fold);
await page.waitForTimeout(1500); await shot('schafe-2-herde-info');
console.log('Infofenster:', (await ev(() => document.getElementById('info').innerText)).replace(/\n+/g, ' | ').slice(0, 900));
// Nacht: Herde im Pferch
await ev(() => { ALM.Sim.S.clock = 20.6; }); await fwd(45);
await ev(id => { const { Sim, Gfx } = ALM, b = Sim.getB(id); Gfx.Cam.set({ x: b.x + 1, z: b.z + 1, dist: 17, az: 0.6 }, true); ALM.Sim.S.clock = 20.8; }, info.fold);
await page.waitForTimeout(1500); await shot('schafe-3-pferch-abend');
console.log('Abend:', JSON.stringify(await ev(id => ALM.Sim.schafe.flock(id), info.fold)));
// Hund und Bergführer
await ev(() => { const { Sim, UI, Gfx } = ALM, S = Sim.S; S.clock = 9; for (let i = 0; i < 1500; i++) Sim.update(1 / 30); const d = S.dogs[0]; UI.select({ kind: 'dog', ref: d }); Gfx.Cam.set({ x: d.x, z: d.z, dist: 12, az: 0.4 }, true); });
await page.waitForTimeout(1500); await shot('schafe-4-hund');
await ev(() => { const { Sim, UI, Gfx } = ALM, a = Sim.schafe.guide(); UI.select({ kind: 'agent', ref: a }); Gfx.Cam.set({ x: a.x, z: a.z, dist: 9, az: 0.2 }, true); });
await page.waitForTimeout(1500); await shot('schafe-5-bergfuehrer');
// Webstube und Unterstand
await ev(id => { const { Sim, UI, Gfx } = ALM, b = Sim.getB(id); UI.select({ kind: 'building', ref: b }); Gfx.Cam.set({ x: b.x, z: b.z + 2, dist: 18, az: 0.5 }, true); }, info.web);
await page.waitForTimeout(1500); await shot('schafe-6-webstube');
await ev(() => { const { Sim, UI, Gfx } = ALM, b = Sim.builtOf('unterstand')[0]; if (b) { UI.select({ kind: 'building', ref: b }); Gfx.Cam.set({ x: b.x, z: b.z + 1, dist: 14, az: 2.4 }, true); } });
await page.waitForTimeout(1500); await shot('schafe-7-unterstand');
// Trieb
const plan = await ev(id => { const { Sim, UI, Gfx } = ALM, S = Sim.S; S.clock = 6; const p = Sim.schafe.trieb.plan({ von: id }); const T = Sim.schafe.trieb.start({ von: id, helfer: 1 }); UI.select({ kind: 'building', ref: Sim.getB(id) }); return { p, started: !!T }; }, info.fold);
console.log('Trieb:', JSON.stringify(plan));
await fwd(36);
await ev(() => { const { Sim, Gfx } = ALM, s = Sim.schafe.trieb.status(); if (s) Gfx.Cam.set({ x: s.x, z: s.z, dist: 20, az: 0.7 }, true); });
await page.waitForTimeout(1500); await shot('schafe-8-trieb');
await fwd(34);
console.log('Unterwegs:', JSON.stringify(await ev(() => ALM.Sim.schafe.trieb.status())), '| Leiste:', await ev(() => { const e = document.getElementById('trieb-hud'); return e ? e.parentNode.id + (e.offsetParent ? '' : ' (verborgen)') + ': ' + e.innerText : 'fehlt'; }));
await ev(() => { ALM.Sim.schafe.wettersturz(60); for (let i = 0; i < 45; i++) ALM.Sim.update(1 / 30); });
await page.waitForTimeout(1200); await shot('schafe-9-entscheidung');
console.log('Entscheidung:', JSON.stringify(await ev(() => ALM.Sim.schafe.trieb.status().decision)), '| Knöpfe:', await ev(() => [...document.querySelectorAll('#info [data-act^="sfDec_"]')].map(b => b.innerText).join(' / ')));
await page.click('#info [data-act="sfDec_warten"]');
const end = await ev(() => { const { Sim } = ALM; let res = null; ALM.Bus.on('trieb:end', r => { res = r; }); for (let i = 0; i < 30 * 1500 && !res; i++) Sim.update(1 / 30); return res; });
console.log('Ergebnis:', JSON.stringify(end));
// Almanach-Seite
const alm = await ev(() => { const p = ALM.UI.ext.almanach.find(q => q.id === 'schafe'); return p ? p.html(ALM.Sim.S).length : 0; });
console.log('Almanach-Seite:', alm, 'Zeichen');
// Vorschaubilder der Gebäude
const thumbs = await ev(() => ['schaeferei', 'webstube', 'unterstand'].map(t => { try { return t + ':' + (ALM.UI.thumb(t) || '').length; } catch (e) { return t + ':FEHLER ' + e.message; } }));
console.log('Vorschaubilder:', thumbs.join(' '));
await ev(() => { const bb = document.querySelector('[data-build="schaeferei"]'); if (bb) bb.scrollIntoView(); });
await page.waitForTimeout(600); await shot('schafe-10-ende');
console.log(errors ? `FEHLER: ${errors} Konsolenfehler` : 'OK: keine Konsolenfehler');
await browser.close();
process.exit(errors ? 1 : 0);
