// Sichtprüfung des Moduls „sau“ im Browser: node tools/probe-sau.mjs <outdir> [qualität]
// Baut eine Alm mit Saustall, Schweinen in drei Größen, Räucherkammer (frei stehend und als Einbau im Almhaus) auf,
// lässt füttern, schlachten und räuchern, löst Funkenflug aus und macht Bildschirmfotos. Meldet Konsolenfehler.
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out, q = 'high'] = process.argv.slice(2);
if (!out) { console.log('Aufruf: node tools/probe-sau.mjs <outdir> [low|medium|high]'); process.exit(1); }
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
  const { Sim, UI, Gfx } = ALM, S = Sim.S;
  S.mode = 'endless'; ALM.Tutorial.stop(); Sim.unlockAll();
  if (S.kampf) S.kampf.next = 1e9; if (Sim.events && Sim.events.random) Sim.events.random(false);
  Object.assign(S.res, { bretter: 120, taler: 200, proviant: 400, mehl: 20, ei: 12, milch: 10, medizin: 2 });
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['wohnhuette', -26, 32, 0], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0],
    ['holzfaeller', -42, -4, 1], ['kueche', -20, 9, 0]]) Sim.place(t, x, z, r, { free: true, instant: true });
  // freie Plätze suchen (nicht in den Holunder, nicht vor fremde Türen)
  const spot = (t, cx, cz) => { for (let r = 0; r < 40; r += 2) for (let a = 0; a < 6.28; a += 0.4) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (Sim.canPlace(t, x, z, 0, { ignoreAlm: true }).ok) return Sim.place(t, x, z, 0, { free: true, instant: true }); } };
  spot('saustall', 38, 8); spot('raeucherkammer', 14, 16);
  const home = S.buildings.filter(b => b.type === 'wohnhuette');
  for (let i = 0; i < 6; i++) { const h = home[i % home.length], d = Sim.doorOf(h); Sim.X.addAgent({ name: Sim.X.freshName(['Hias', 'Girgl', 'Wastl', 'Toni', 'Lenz', 'Flori', 'Korbi'], S.agents.map(a => a.name)), look: 'knecht', x: d[0] + i % 2, z: d[1] + 1, home: h.id }); }
  const stall = Sim.builtOf('stall')[0]; for (let i = 0; i < 4; i++) Sim.buyCow(stall.id);
  UI.setBuildList(S.unlocked);
  const sty = Sim.builtOf('saustall')[0];
  Sim.sau.buyPig(sty.id); Sim.sau.addPig(sty.id, { kg: 12 }); Sim.sau.addPig(sty.id, { kg: 55 }); Sim.sau.addPig(sty.id, { kg: 85 }); Sim.sau.addPig(sty.id, { kg: 112 }); Sim.sau.addPig(sty.id, { kg: 128, sow: true });
  sty.trog = 6; S.res.molke = 5; S.res.fleisch = 7;
  S.clock = 9;
  for (let i = 0; i < 4200; i++) { Sim.update(1 / 30); if (S.clock > 15) S.clock = 9; }
  Gfx.Cam.set({ x: sty.x, z: sty.z + 2, dist: 24, az: 0.45 }, true);
  const rk = Sim.builtOf('raeucherkammer')[0];
  return { pigs: S.pigs.map(p => `${p.name}:${Math.round(p.kg)}:${p.st}${p.wal ? ':suhlt' : ''}`), trog: sty.trog, molke: S.res.molke, fedMolke: Sim.stat('fed.molke'), rk: Sim.sau.smokehouse(rk.id), jobs: S.agents.filter(a => a.look === 'sauhirt' || a.look === 'selcher').map(a => `${a.name} (${a.look}): ${a.status}`) };
});
console.log('Aufbau:', JSON.stringify(info));
await page.waitForTimeout(2500); await shot('sau-1-saustall');
await ev(() => { const b = ALM.Sim.builtOf('saustall')[0]; ALM.Gfx.Cam.set({ x: b.x, z: b.z + 2, dist: 13, az: 0.2, el: 0.5 }, true); }); await page.waitForTimeout(1500); await shot('sau-2-nah');
await ev(() => { const b = ALM.Sim.builtOf('saustall')[0]; ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ dist: 30, az: 0.45 }, true); });
await page.waitForTimeout(800); await shot('sau-3-info-stall');
await page.click('[data-act="sauAuto1"]'); await page.waitForTimeout(300); await page.click('[data-act="sauKg120"]'); await page.click('[data-act="sauKeep2"]'); await page.waitForTimeout(300);
console.log('Automatik nach Klicks:', await ev(() => JSON.stringify(ALM.Sim.sau.auto(ALM.Sim.builtOf('saustall')[0].id))));
await shot('sau-4-automatik');
await page.click('[data-act="sauS3"]'); await page.waitForTimeout(300);
console.log('vorgemerkt:', await ev(() => ALM.Sim.S.pigs.filter(p => p.mark).map(p => p.name).join(',')));
await page.click('[data-act="buypig"]').catch(() => console.log('(Stall voll – kein Kauf)'));
await page.click('[data-act="saushut"]'); await page.waitForTimeout(7000); await shot('sau-5-eingesperrt');
console.log('eingesperrt:', await ev(() => ALM.Sim.S.pigs.map(p => p.st).join(',')));
await page.click('[data-act="saushut"]'); await page.waitForTimeout(4000);
// einzelnes Schwein anwählen
await ev(() => { const p = ALM.Sim.S.pigs.find(q => q.st !== 'in') || ALM.Sim.S.pigs[0]; ALM.UI.select({ kind: 'sau', ref: p }); }); await page.waitForTimeout(500); await shot('sau-6-info-schwein');
await page.click('[data-act="pigSow"]'); await page.waitForTimeout(200);
// Schlachten abwarten
await ev(() => { const S = ALM.Sim.S; S.clock = 9; ALM.Sim.sau.setAuto(ALM.Sim.builtOf('saustall')[0].id, { on: false }); for (let i = 0; i < 3000 && ALM.Sim.stat('sau.geschlachtet') < 1; i++) ALM.Sim.update(1 / 30); });
console.log('geschlachtet:', await ev(() => JSON.stringify({ n: ALM.Sim.stat('sau.geschlachtet'), fleisch: ALM.Sim.S.res.fleisch, schmalz: ALM.Sim.S.res.schmalz })));
// Räucherkammer
await ev(() => { const S = ALM.Sim.S, b = ALM.Sim.builtOf('raeucherkammer')[0]; S.clock = 9; for (let i = 0; i < 9000 && !(ALM.Sim.sau.smokehouse(b.id).hams.length >= 6 && ALM.Sim.sau.smokehouse(b.id).hams[0] > 0.5); i++) { ALM.Sim.update(1 / 30); if (S.clock > 15) S.clock = 9; } b.hams[1] = 0.05; b.hams[2] = 0.95;
  ALM.Gfx.Cam.set({ x: b.x, z: b.z + 1, dist: 15, az: 0.9, el: 0.45 }, true); ALM.UI.select({ kind: 'building', ref: b }); });
await page.waitForTimeout(3500); await shot('sau-7-raeucherkammer');
console.log('Räucherkammer:', await ev(() => JSON.stringify(ALM.Sim.sau.smokehouse(ALM.Sim.builtOf('raeucherkammer')[0].id))));
await ev(() => ALM.Gfx.Cam.set({ az: -0.7, dist: 20 }, true)); await page.waitForTimeout(2000); await shot('sau-8-raeucherkammer-seite');
await page.click('[data-act="smokeSafe1"]'); await page.waitForTimeout(200); await page.click('[data-act="smokeSafe0"]');
// Funkenflug
await ev(() => { const b = ALM.Sim.builtOf('raeucherkammer')[0]; ALM.Sim.sau.spark(b.id, 12); }); await page.waitForTimeout(3000); await shot('sau-9-funkenflug');
await page.waitForTimeout(11000); await shot('sau-10-brand');
console.log('Brand:', await ev(() => JSON.stringify({ fire: ALM.Sim.builtOf('raeucherkammer')[0] && ALM.Sim.builtOf('raeucherkammer')[0].fire, burning: ALM.Sim.events.burning().length })));
await ev(() => { for (const b of ALM.Sim.events.burning()) ALM.Sim.events.extinguish(b.id); });
// Einbau im Almhaus
const annex = await ev(() => { const S = ALM.Sim.S, alm = S.buildings.find(b => b.type === 'almhaus'); S.res.bretter = 80; const a = ALM.Sim.addAnnex(alm.id, 'raeucherkammer'); for (let i = 0; i < 600; i++) ALM.Sim.update(1 / 30); if (a) a.hams = [0.1, 0.5, 0.9, 1]; ALM.Gfx.Cam.set({ x: alm.x, z: alm.z, dist: 26, az: 2.2, el: 0.5 }, true); ALM.UI.select({ kind: 'building', ref: a || alm }); return a ? { prog: a.prog, host: a.host } : null; });
console.log('Einbau:', JSON.stringify(annex));
await page.waitForTimeout(2500); await shot('sau-11-einbau');
await ev(() => ALM.Gfx.Cam.set({ az: -1.4 }, true)); await page.waitForTimeout(1500); await shot('sau-12-einbau-andere-seite');
await ev(() => ALM.Gfx.Cam.set({ az: 3.3 }, true)); await page.waitForTimeout(1500); await shot('sau-13-einbau-hinten');
// Vorrat, Handel, Almanach, Bauleiste
await ev(() => { const S = ALM.Sim.S; Object.assign(S.res, { speck: 9, schmalz: 3, knoedel: 2, braten: 1 }); ALM.UI.select(null); ALM.UI.togglePop('vorrat'); });
await page.waitForTimeout(500); await shot('sau-14-vorrat');
await ev(() => { ALM.UI.togglePop(''); ALM.Almanach.open('sau'); }); await page.waitForTimeout(600); await shot('sau-15-almanach');
await ev(() => { const m = document.querySelector('#modal .body, #modal'); if (m) m.scrollTop = 900; }); await page.waitForTimeout(300); await shot('sau-16-almanach-unten');
await ev(() => { ALM.UI.closeModal(); const S = ALM.Sim.S; S.clock = 10; ALM.Sim.spawnTrader(); for (let i = 0; i < 3000 && !(S.trader && S.trader.state === 'waiting'); i++) ALM.Sim.update(1 / 30); ALM.UI.openTrade(); });
await page.waitForTimeout(600); await shot('sau-17-handel');
await ev(() => { ALM.UI.closeModal(); const b = ALM.Sim.builtOf('kueche')[0]; ALM.UI.select({ kind: 'building', ref: b }); }); await page.waitForTimeout(500); await shot('sau-18-kueche');
// Bauleiste: Vorschaubilder
await ev(() => { ALM.UI.select(null); const c = document.querySelector('[data-cat="vieh"]'); if (c) c.click(); }); await page.waitForTimeout(700); await shot('sau-19-bauleiste-vieh');
await ev(() => { const c = document.querySelector('[data-cat="nahrung"]'); if (c) c.click(); }); await page.waitForTimeout(700); await shot('sau-20-bauleiste-nahrung');
// Winter und Nacht
await ev(() => { const S = ALM.Sim.S, b = ALM.Sim.builtOf('saustall')[0]; S.seasons = true; ALM.Sim.jahr.setSeason('winter'); S.clock = 11; for (let i = 0; i < 600; i++) ALM.Sim.update(1 / 30); ALM.Gfx.Cam.set({ x: b.x, z: b.z + 2, dist: 26, az: 0.45, el: 0.6 }, true); ALM.UI.select({ kind: 'building', ref: b }); });
await page.waitForTimeout(2500); await shot('sau-21-winter');
console.log('Winter:', await ev(() => ALM.Sim.S.pigs.map(p => p.st).join(',')));
// Herbst: Waldmast am Waldrand, viele Tiere (Bildrate)
const perf = await ev(async () => {
  const { Sim, Gfx } = ALM, S = Sim.S; Sim.jahr.setSeason('herbst'); S.clock = 10; ALM.UI.select(null);
  let n = 0;
  for (const [x, z] of [[-46, 14], [-30, 44], [44, 34], [50, 4]]) { for (let r = 0; r < 30 && n < 4; r += 3) for (let a = 0; a < 6.28; a += 0.5) { const px = Math.round(x + Math.cos(a) * r), pz = Math.round(z + Math.sin(a) * r); if (Sim.canPlace('saustall', px, pz, 0, { ignoreAlm: true }).ok) { const b = Sim.place('saustall', px, pz, 0, { free: true, instant: true }); for (let i = 0; i < 6; i++) Sim.sau.addPig(b.id, { kg: 15 + i * 22 }); b.trog = 10; n++; r = 99; break; } } }
  for (let i = 0; i < 900; i++) Sim.update(1 / 30);
  const b = Sim.builtOf('saustall')[1] || Sim.builtOf('saustall')[0];
  Gfx.Cam.set({ x: b.x, z: b.z + 4, dist: 34, az: 0.5, el: 0.55 }, true);
  const t0 = performance.now(); let f = 0; await new Promise(res => { const tick = () => { f++; if (performance.now() - t0 > 3000) res(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  return { stalls: Sim.builtOf('saustall').length, pigs: S.pigs.length, out: S.pigs.filter(p => p.st !== 'in').length, wald: S.pigs.filter(p => p.o).length, mast: Sim.sau.feed().mast, fps: Math.round(f / 3), calls: Gfx.info().calls };
});
console.log('Viele Schweine:', JSON.stringify(perf));
await page.waitForTimeout(1500); await shot('sau-22-waldmast');
// Kadaver eines verhungerten Schweins
await ev(() => { const S = ALM.Sim.S, p = S.pigs.find(q => q.st !== 'in') || S.pigs[0]; p.h = 0.999; const b = ALM.Sim.getB(p.stall); b.trog = 0; S.res.molke = 0; ALM.Sim.jahr.setSeason('sommer'); for (let i = 0; i < 600 && S.pigs.includes(p); i++) ALM.Sim.update(1 / 30); const c = (S.corpses || []).find(k => k.kind === 'sau'); if (c) { ALM.Gfx.Cam.set({ x: c.x, z: c.z, dist: 14 }, true); ALM.UI.select({ kind: 'kadaver', ref: c }); } });
await page.waitForTimeout(1500); await shot('sau-23-kadaver');
// Speichern / Laden
const rt = await ev(() => { const j = ALM.Sim.serialize(); ALM.Sim.load(j); for (let i = 0; i < 120; i++) ALM.Sim.update(1 / 30); return { pigs: ALM.Sim.S.pigs.length, hams: ALM.Sim.S.buildings.filter(b => b.type === 'raeucherkammer').map(b => (b.hams || []).length) }; });
console.log('nach dem Laden:', JSON.stringify(rt));
await page.waitForTimeout(1500); await shot('sau-24-geladen');
console.log(errors ? `FEHLER: ${errors} Konsolenfehler` : 'keine Konsolenfehler');
await browser.close();
process.exit(errors ? 1 : 0);
