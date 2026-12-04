// Sichtprüfung des Ereignismoduls im Browser: node tools/probe-ereignisse.mjs <outdir> [low|high] [touch]
// Baut eine fertige Alm auf, löst nacheinander alle Ereignisse aus und macht Screenshots.
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out = '/tmp', q = 'high', mode = ''] = process.argv.slice(2);
const mobile = mode === 'touch';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext(mobile ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 810 } });
const page = await ctx.newPage(); page.setDefaultTimeout(8000); blaettern(page);
const seen = new Set(); let errors = 0;
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1200);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async n => { await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const ff = sec => ev(n => { for (let i = 0; i < n * 30; i++) ALM.Sim.update(1 / 30); }, sec);
const wait = ms => page.waitForTimeout(ms);
const fps = () => ev(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 2000) r(n / 2); else requestAnimationFrame(f); }; f(); }));

await (mobile ? page.tap('[data-m="start"]') : page.click('[data-m="start"]')); await wait(1600);
await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const S = ALM.Sim.S; S.unlocked = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette']; S.res.bretter = 99; S.res.proviant = 400; S.mode = 'endless'; ALM.Sim.events.random(false);
  ALM.Tutorial.stop(); ALM.UI.setBuildList(S.unlocked);
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['holzfaeller', -42, -4, 1], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0], ['kaesekeller', 2, -30, 0], ['sudhuette', 17, 20, 3], ['sudhuette', 44, 12, 0], ['wohnhuette', -4, -93, 0]]) ALM.Sim.place(t, x, z, r, { free: true, instant: true });
  for (let i = 0; i < 3000; i++) ALM.Sim.update(1 / 30);
  const st = ALM.Sim.builtOf('stall')[0]; S.res.taler = 99; for (let i = 0; i < 4; i++) ALM.Sim.buyCow(st.id);
  for (let i = 0; i < 4000; i++) ALM.Sim.update(1 / 30);
  S.clock = 14; ALM.Sim.setWeather('clear', 1e9);
});
await wait(600);
console.log('FPS ohne Ereignis', (await fps()).toFixed(1));

// ---- Feuer: Flammen, Rauch, Eimerkette; nachts mit Glut ----
await ev(() => { const b = ALM.Sim.builtOf('sennerei')[0]; ALM.Sim.events.ignite(b.id, 'blitz'); ALM.Gfx.Cam.set({ x: b.x + 8, z: b.z, dist: 44, az: 0.5 }, true); });
await ff(14); await wait(1500); await shot('feuer-1-eimerkette');
console.log('Eimerkette:', await ev(() => ALM.Sim.S.agents.filter(a => a.duty).map(a => a.name + ':' + a.status + (a.carry ? ' [' + a.carry + ']' : '')).join(' | ')));
await ev(() => { const b = ALM.Sim.events.burning()[0]; if (b) ALM.UI.select({ kind: 'building', ref: b }); const a = ALM.Sim.S.agents.find(a => a.carry === 'eimer'); if (a) ALM.Gfx.Cam.set({ x: a.x, z: a.z, dist: 17 }, true); });
await wait(900); await shot('feuer-2-eimer-nah');
await ev(() => { ALM.UI.select(null); ALM.Sim.S.clock = 23.2; const b = ALM.Sim.builtOf('sennerei')[0]; b.fire = 0.9; ALM.Gfx.Cam.set({ x: b.x, z: b.z, dist: 38 }, true); });
await wait(2500); await shot('feuer-3-nacht-glut');
console.log('FPS bei Feuer', (await fps()).toFixed(1));
await ev(() => { ALM.Sim.S.clock = 14; for (let i = 0; i < 400 * 30 && ALM.Sim.events.burning().length; i++) ALM.Sim.update(1 / 30); });
await wait(1500); await shot('feuer-4-geloescht-schaden');
console.log('nach dem Brand:', await ev(() => JSON.stringify({ brennt: ALM.Sim.events.burning().length, hp: ALM.Sim.builtOf('sennerei').map(b => b.hp), duty: ALM.Sim.S.agents.filter(a => a.duty).length })));
// schwer beschädigtes Gebäude: dunkel, schief, Rauchfahne + Infofenster mit Reparatur
await ev(() => { const b = ALM.Sim.builtOf('holzfaeller')[0]; ALM.Sim.damage(b.id, 0.7, 'test'); ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x: b.x, z: b.z, dist: 24, az: 0.9 }, true); });
await wait(2500); await shot('schaden-holzfaeller');

// ---- Hochwasser ----
await ev(() => { ALM.UI.select(null); ALM.Sim.setWeather('storm', 120); const w = ALM.Sim.S.weather; w.cover = 1; w.rain = 1; w.dark = 0.7; ALM.Sim.events.trigger('flood', { warn: 20 }); ALM.Gfx.Cam.set({ x: 46, z: 8, dist: 62, az: 0.2 }, true); });
await ff(15); await wait(1500); await shot('hochwasser-1-warnung');
await ff(22); await wait(2000); await shot('hochwasser-2-hoechststand');
await ev(() => { const b = ALM.Sim.S.buildings.find(b => b.type === 'sudhuette' && b.x > 40); ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x: b.x, z: b.z, dist: 30, az: 1.2 }, true); });
await wait(1500); await shot('hochwasser-3-nah-info');
await ev(() => { ALM.UI.select(null); for (let i = 0; i < 90 * 30; i++) ALM.Sim.update(1 / 30); ALM.Sim.setWeather('clear', 1e9); const w = ALM.Sim.S.weather; w.cover = 0.2; w.rain = 0; w.dark = 0; });
await wait(1500);

// ---- Mure: Warnung, Abgang, Trümmer ----
await ev(() => { const b = ALM.Sim.S.buildings.find(b => b.type === 'wohnhuette' && b.z < -80); ALM.World.trees.forEach((t, i) => { if (i < ALM.World.playTreeCount && Math.hypot(t.x - b.x, t.z - b.z) < 110 && ALM.Sim.S.trees[i] === undefined) { ALM.Sim.S.trees[i] = 9999; ALM.Bus.emit('tree:clear', i); } });
  ALM.Sim.S.clock = 13; ALM.UI.select({ kind: 'building', ref: b }); ALM.Sim.events.trigger('avalanche', { id: b.id, warn: 12 }); ALM.Gfx.Cam.set({ x: b.x, z: b.z - 8, dist: 62, az: 0.5 }, true); });
await ff(5); await wait(2500); await shot('mure-1-warnung');
await wait(7500); await shot('mure-2-abgang');
await wait(4200); await shot('mure-3-einschlag');
await ff(12); await wait(800);

// ---- Krankheit, Viehseuche, Hunger: Warnfenster ----
await ev(() => { const S = ALM.Sim.S; ALM.UI.select(null); ALM.Sim.events.trigger('plague', { warn: 0, n: 2, severe: false }); ALM.Sim.events.trigger('cattlePlague', { warn: 0, n: 2 }); for (const k of ['proviant', 'milch', 'kaese']) S.res[k] = 0; S.res.medizin = 1;
  const st = ALM.Sim.builtOf('stall')[0]; ALM.UI.select({ kind: 'building', ref: st }); ALM.Gfx.Cam.set({ x: st.x + 4, z: st.z - 8, dist: 40, az: 0.4 }, true); });
await ff(60); await wait(1500); await shot('seuche-1-stall-warnfenster');
await ev(() => { const c = ALM.Sim.events.sickCows()[0]; if (c) { ALM.UI.select({ kind: 'cow', ref: c }); ALM.Gfx.Cam.set({ x: c.x, z: c.z, dist: 18 }, true); } });
await wait(1200); await shot('seuche-2-kuh');
if (await page.$('#info [data-ev^="iso:"]')) { if (mobile) await ev(() => document.querySelector('#info [data-ev^="iso:"]').click()); else await page.click('#info [data-ev^="iso:"]'); await wait(400); console.log('abgesondert:', await ev(() => ALM.Sim.S.cows.filter(c => c.iso).length)); }
await ev(() => { const a = ALM.Sim.events.sick()[0]; if (a) { const h = ALM.Sim.getB(a.home); if (h) { ALM.UI.select({ kind: 'building', ref: h }); ALM.Gfx.Cam.set({ x: h.x, z: h.z, dist: 26 }, true); } } });
await wait(1200); await shot('krank-haus');
// Klick ins Warnfenster springt zur Gefahr
const rows = await page.$$('#ev-panel .ev-row'); console.log('Einträge im Warnfenster:', rows.length, await ev(() => [...document.querySelectorAll('#ev-panel .ev-row b')].map(b => b.textContent).join(', ')));
if (rows.length) { const before = await ev(() => [ALM.Gfx.Cam.tx, ALM.Gfx.Cam.tz].join()); await (mobile ? rows[1].tap() : rows[1].click()); await wait(700); console.log('Kamerasprung:', before, '→', await ev(() => [ALM.Gfx.Cam.tx.toFixed(0), ALM.Gfx.Cam.tz.toFixed(0)].join())); }
await ev(() => { ALM.Sim.S.ev.hunger = 235; }); await ff(20);
await ev(() => { const a = ALM.Sim.S.agents.find(a => a.duty && a.duty.k === 'leave'); if (a) { ALM.UI.select({ kind: 'agent', ref: a }); ALM.Gfx.Cam.set({ x: a.x, z: a.z, dist: 20 }, true); } });
await wait(1500); await shot('hunger-abwanderung');
// ---- Steinschlag, Brücke im Sturm, Händler bleibt aus (Entsendung) ----
await ev(() => { const S = ALM.Sim.S; ALM.UI.select(null); S.clock = 13; S.res.proviant = 300; for (const a of S.agents) if (a.duty && a.duty.k === 'leave') a.duty = null;
  const b = S.buildings.find(b => b.type === 'wohnhuette' && b.z < -80) || ALM.Sim.builtOf('wohnhuette')[0]; ALM.Sim.events.trigger('rockfall', { id: b.id, warn: 3 }); ALM.Gfx.Cam.set({ x: b.x, z: b.z - 6, dist: 48, az: 0.5 }, true); });
await wait(4600); await shot('steinschlag-1'); await wait(2200); await shot('steinschlag-2');
await ev(() => { const x = ALM.Terrain.streamX(-40); let b = null; for (const r of [0, 1]) for (let d = 0; d < 8 && !b; d++) for (const zz of [-40 + d * 3, -40 - d * 3]) { const xx = Math.round(ALM.Terrain.streamX(zz)); if (!b && ALM.Sim.canPlace('bruecke', xx, zz, r, { ignoreAlm: true }).ok) b = ALM.Sim.place('bruecke', xx, zz, r, { free: true, instant: true }); }
  window.__br = b && b.id; if (b) { ALM.Sim.setWeather('storm', 60); ALM.Sim.events.trigger('bridge', { id: b.id, power: 0.6, warn: 4 }); ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x: b.x, z: b.z, dist: 40, az: 0.6 }, true); } });
await wait(6500); await shot('bruecke-sturm');
console.log('Brücke:', await ev(() => { const b = ALM.Sim.getB(window.__br); return b ? 'Zustand ' + b.hp + ', begehbar ' + ALM.Sim.almen.bridged() : 'keine Brücke gebaut'; }));
await ev(() => { ALM.UI.select(null); ALM.Sim.setWeather('clear', 1e9); const w = ALM.Sim.S.weather; w.cover = 0.2; w.rain = 0; w.dark = 0; ALM.Sim.events.trigger('blockade', { reason: 1 }); const h = ALM.Sim.S.buildings.find(b => b.type === 'almhaus'); ALM.UI.select({ kind: 'building', ref: h }); ALM.Gfx.Cam.set({ x: h.x, z: h.z + 6, dist: 40, az: 0.3 }, true); });
await wait(900); await shot('haendler-bleibt-aus');
const send = await page.$('#ev-panel [data-ev="send"]'); console.log('Knopf „Knecht entsenden“ im Gefahren-Fenster:', !!send);
if (send) { if (mobile) await ev(() => document.querySelector('#ev-panel [data-ev="send"]').click()); else await send.click(); await wait(400); }
console.log('entsandt:', await ev(() => { const a = ALM.Sim.S.agents.find(a => a.duty && a.duty.k === 'wegbau'); return a ? a.name + ' · ' + a.status + ' [' + a.carry + ']' : 'niemand'; }));
await ff(25); await ev(() => { const a = ALM.Sim.S.agents.find(a => a.duty && a.duty.k === 'wegbau'); if (a) { ALM.UI.select({ kind: 'agent', ref: a }); ALM.Gfx.Cam.set({ x: a.x, z: a.z, dist: 18 }, true); } }); await wait(1200); await shot('entsendung-unterwegs');
await ev(() => { for (let i = 0; i < 900 * 30 && ALM.Sim.events.blockade(); i++) ALM.Sim.update(1 / 30); }); console.log('Sperre nach der Rückkehr:', await ev(() => JSON.stringify(ALM.Sim.events.blockade())), '· nächster Markt Tag', await ev(() => ALM.Sim.S.nextMarket + ' (heute ' + ALM.Sim.S.day + ')'));
// Handel: Medizin kaufbar
await ev(() => { ALM.UI.select(null); ALM.Sim.S.res.taler = 80; ALM.Sim.spawnTrader(); for (let i = 0; i < 120 * 30 && !(ALM.Sim.S.trader && ALM.Sim.S.trader.state === 'waiting'); i++) ALM.Sim.update(1 / 30); ALM.UI.openTrade(); });
await wait(800); await shot('handel-medizin');
await ev(() => ALM.UI.closeModal());
// Speichern und Laden mitten im Brand
await ev(() => { const b = ALM.Sim.builtOf('kaesekeller')[0]; ALM.Sim.events.ignite(b.id); for (let i = 0; i < 150; i++) ALM.Sim.update(1 / 30); ALM.Game.save(true); });
await wait(300); const before = await ev(() => JSON.stringify([ALM.Sim.events.burning().length, ALM.Sim.events.active().map(e => e.k).sort()]));
await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await wait(800);
console.log('Titelbild: Ereignisse', await ev(() => ALM.Sim.events.active().length), 'Warnfenster sichtbar', await ev(() => { const p = document.getElementById('ev-panel'); return !!p && p.offsetParent !== null; }));
await (mobile ? page.tap('[data-m="continue"]') : page.click('[data-m="continue"]')); await wait(2400);
const after = await ev(() => JSON.stringify([ALM.Sim.events.burning().length, ALM.Sim.events.active().map(e => e.k).sort()]));
console.log('vor dem Laden', before, 'nach dem Laden', after, before === after ? 'OK' : 'ABWEICHUNG');
await ev(() => { const b = ALM.Sim.events.burning()[0]; if (b) ALM.Gfx.Cam.set({ x: b.x, z: b.z, dist: 36 }, true); }); await wait(1500); await shot('geladen-brand');
console.log(errors ? `${errors} Konsolenfehler/-warnungen` : 'keine Konsolenfehler');
await browser.close();
