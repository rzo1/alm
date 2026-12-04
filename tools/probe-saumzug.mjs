// Sichtprüfung des Saumzugs (Bergalm) im Browser: node tools/probe-saumzug.mjs <ausgabeordner> [qualität]
// Bilder: Träger mit Last in der Schneise (Material für die Stufen), Fenster des Abschnitts „wartet auf Material“, Träger auf den Stufen,
// Baustelle oben „Wartet auf Material“, Lager am Hochleger mit Bretterstapel, Fenster „Erschließung · Steig und Gipfel“ mit Beständen,
// dasselbe mit zugewachsener Schneise – am Desktop und im Hochformat (Telefon). Jeder Konsolenfehler ist ein Fehlschlag (Exit-Code 1).
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const [out = '.', q = 'high'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let errors = 0;
const fail = t => { errors++; console.log('[FEHLER]', t); };
const BA = { size: 'gross', land: 'bergalm' };

async function open(cfg, name) {
  const page = await (await browser.newContext(cfg)).newPage(); page.setDefaultTimeout(25000);
  const seen = new Set();
  page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 600); if (seen.has(t)) return; seen.add(t); errors++; console.log(`[${name} ${m.type()}]`, t); });
  page.on('pageerror', e => { errors++; console.log(`[${name} pageerror]`, e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
  await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
  await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await ev(map => ALM.Game.startMission('endlos', { season: 'sommer', map }), BA);
  await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless' && ALM.Terrain.map.land === 'bergalm');
  await page.waitForTimeout(1200);
  return { page, ev,
    shot: async (n, wait = 1200) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); },
    cam: (o, tilt = 0) => ev(([o, tilt]) => { ALM.Gfx.Cam.set(Object.assign({ tilt }, o), true); }, [o, tilt]),
    ui: on => ev(on => { document.getElementById('ui').style.display = on ? '' : 'none'; }, on),
    // Simulation vorspulen, bis die Bedingung (Funktionstext) gilt; liefert, ob sie eintrat
    until: (sec, cond) => ev(([sec, cond]) => { const f = new Function('ALM', 'return ' + cond); for (let i = 0; i < sec * 20; i++) { ALM.Sim.update(1 / 20); if (f(ALM)) return true; } return false; }, [sec, cond]),
    text: () => ev(() => document.getElementById('info').innerText) };
}
const quiet = () => { const S = ALM.Sim.S; S.clock = 11; ALM.Sim.setWeather('clear', 99999); S.frozenClock = true; ALM.Sim.events.random(false); S.berg.wsGap = 1e9; Object.assign(S.res, { bretter: 300, taler: 600, proviant: 3000, eisen: 30, bergzeug: 4 });
  const h = S.buildings.find(b => b.type === 'almhaus'); for (let i = 0; i < 3; i++) ALM.Sim.X.addAgent({ name: ['Gidi', 'Lenz', 'Wastl'][i], look: 'knecht', x: h.x + 2 + i, z: h.z + 8, home: h.id }); };
const LOADED = `ALM.Sim.S.agents.filter(a => a.duty && a.duty.k === 'saum' && a.duty.load)`;

// ------------------------------- Desktop ----------------------------------
const D = await open({ viewport: { width: 1440, height: 810 } }, 'desktop');
await D.ev(quiet);
const st0 = await D.ev(() => ALM.Sim.saum.stand());
if (!st0 || st0.weg.stufen || st0.weg.schneise) fail('Anfangszustand: Saumzug nicht aktiv oder Weg schon frei ' + JSON.stringify(st0 && st0.weg));
// 1. Schneise geschlagen, Stufen bestellt: Träger bringen das Material an den Stufenfuß
await D.ev(() => { const W = ALM.Sim.wald; W.clearing(-12, -70, 14); W.clearing(-12, -92, 14); W.clearing(-12, -108, 12); ALM.Sim.update(0.05); if (!ALM.Sim.berg.secure('stufe', 'stufen').ok) throw new Error('Stufen nicht bestellbar'); });
if (!await D.until(300, `${LOADED}.filter(a => a.z < -60 && a.z > -74).length >= 1`)) fail('kein Träger mit Last in der Schneise');
const a1 = await D.ev(() => { const a = ALM.Sim.S.agents.find(a => a.duty && a.duty.k === 'saum' && a.duty.load && a.z < -60); return a ? { x: a.x, z: a.z, carry: a.carry, n: a.duty.load.n, to: a.duty.to } : null; });
console.log('  Träger in der Schneise:', JSON.stringify(a1)); if (!a1 || a1.carry !== 'stamm' || a1.to !== 'seg:stufe') fail('Träger trägt nichts zum Stufenfuß');
await D.ui(false); await D.cam({ x: a1 ? a1.x : -12, z: a1 ? a1.z - 3 : -68, dist: 26, az: 0.5 }); await D.shot('sz-1-traeger-schneise', 900);
await D.ui(true); await D.ev(() => ALM.BergView.open('stufe')); await D.shot('sz-2-fenster-stufe-wartet', 500);
if (!/Wartet auf Material/.test(await D.text())) fail('Fenster des Abschnitts nennt das fehlende Material nicht');
if (!await D.until(3000, `ALM.Sim.berg.offen('hochleger')`)) fail('Stufen wurden nicht gebaut');
// 2. Almhütte am Hochleger: Träger auf den Stufen, Baustelle wartet
const hut = await D.ev(() => { const { Sim, Terrain: T } = ALM, sp = T.spots.hoch[0]; for (let r = 0; r < 30; r += 2) for (let a = 0; a < 6.28; a += 0.4) { const x = Math.round(sp[0] + Math.cos(a) * r), z = Math.round(sp[1] + Math.sin(a) * r); if (Sim.canPlace('almhuette', x, z, 0).ok) { const b = Sim.place('almhuette', x, z, 0); return { id: b.id, x: b.x, z: b.z, mat: b.mat }; } } return null; });
if (!hut || !hut.mat) fail('Almhütte oben wird nicht zur Lieferung');
if (!await D.until(400, `${LOADED}.filter(a => a.z < -86 && a.z > -106).length >= 1`)) fail('kein Träger mit Last auf den Stufen');
const a2 = await D.ev(() => { const a = ALM.Sim.S.agents.find(a => a.duty && a.duty.k === 'saum' && a.duty.load && a.z < -86 && a.z > -106); return a ? { x: a.x, z: a.z } : null; });
await D.ui(false); await D.cam({ x: a2 ? a2.x : -12, z: a2 ? a2.z - 2 : -96, dist: 24, az: 0.6 }); await D.shot('sz-3-traeger-stufen', 900);
await D.ui(true); await D.ev(id => { const b = ALM.Sim.getB(id); ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x: b.x, z: b.z, dist: 36, az: 0.5 }, true); }, hut.id);
await D.shot('sz-4-baustelle-wartet', 900);
const t4 = await D.text(); console.log('  Baustelle:', t4.replace(/\s+/g, ' ').slice(0, 200)); if (!/Wartet auf Material \(\d+ Bretter fehlen\)/.test(t4)) fail('Baustelle zeigt „Wartet auf Material“ nicht');
if (!await D.until(1500, `ALM.Sim.getB(${hut.id}).prog >= 1`)) fail('Almhütte wird nicht fertig');
// 3. Lager oben: Sollbestand, Träger laden an der Almhütte ab; dazu zwei Baustellen
await D.ev(() => { ALM.Sim.saum.setSoll('bretter', 16); ALM.Sim.saum.setSoll('eisen', 3); ALM.Sim.saum.setTraeger(3); });
if (!await D.until(900, `ALM.Sim.saum.stand().lager.bretter >= 8 && ${LOADED}.some(a => Math.hypot(a.x - ALM.Sim.saum.stand().platz.x, a.z - ALM.Sim.saum.stand().platz.z) < 7)`)) fail('Lager oben füllt sich nicht');
await D.ev(() => ALM.UI.select(null)); await D.ui(false); await D.cam({ x: hut.x + 2, z: hut.z + 4, dist: 26, az: 0.7 }); await D.shot('sz-5-lager-oben', 1200);
const stapel = await D.ev(() => ALM.SaumView.info().stapel); console.log('  Stapel in der Szene:', stapel); if (!(stapel >= 1)) fail('kein Bretterstapel am Lager');
await D.ev(id => { const { Sim } = ALM, hut = Sim.getB(id); for (const [t, dx, dz] of [['wohnhuette', -14, 10], ['schaeferei', 16, 6], ['stall', 6, 18]]) { let ok = false; for (let r = 0; r < 30 && !ok; r += 3) for (let a = 0; a < 6.28 && !ok; a += 0.4) { const x = Math.round(hut.x + dx + Math.cos(a) * r), z = Math.round(hut.z + dz + Math.sin(a) * r); if (Sim.canPlace(t, x, z, 0).ok) ok = !!Sim.place(t, x, z, 0); } } }, hut.id);
await D.until(40, `${LOADED}.length >= 2`);
await D.ui(true); await D.ev(() => ALM.BergView.open('')); await D.ev(() => { const e = document.getElementById('info'); const r = [...e.querySelectorAll('.row')].find(q => /Saumzug zum Hochleger/.test(q.textContent)); if (r) { ALM.UI.seiten.zeige(r); r.scrollIntoView({ block: 'start' }); } });
await D.shot('sz-6-fenster-bestaende', 600);
const t6 = await D.text(); for (const w of ['Saumzug zum Hochleger', 'Lager am Hochleger', 'Träger höchstens', 'Schneise frei', 'fehlen']) if (!t6.includes(w)) fail(`Fenster „Erschließung“ ohne „${w}“`);
// Sollknopf wirkt
const s0 = await D.ev(() => ALM.Sim.saum.stand().soll.bretter); await D.page.click('[data-saum="soll:bretter:+"]'); const s1 = await D.ev(() => ALM.Sim.saum.stand().soll.bretter); if (s1 !== s0 + 4) fail(`Sollknopf: ${s0} → ${s1}`);
await D.ui(false); await D.cam({ x: -12, z: -84, dist: 62, az: 0.35 }, 0.1); await D.shot('sz-7-steig-gesamt', 900);
// 4. die Schneise wächst zu: der Weg bleibt offen, aber das Fenster zeigt, was es kostet
await D.until(600, `ALM.Sim.S.buildings.every(b => b.prog >= 1)`);
await D.ev(() => { const S = ALM.Sim.S; for (const k in S.trees) if (S.trees[k] === -2) { delete S.trees[k]; ALM.Bus.emit('tree:regrow', +k); } ALM.Sim.update(0.05); });
const w = await D.ev(() => ({ w: ALM.Sim.saum.weg(), offen: ALM.Sim.berg.offen('hochleger'), auf: ALM.Sim.berg.schneiseFrei() }));
console.log('  zugewachsen:', JSON.stringify(w)); if (!w.offen || w.auf || !(w.w.voll > w.w.frei * 2)) fail('zugewachsene Schneise: Weg nicht offen oder nicht langsamer');
await D.ui(true); await D.ev(() => ALM.BergView.open('')); await D.ev(() => { const e = document.getElementById('info'); const r = [...e.querySelectorAll('.row')].find(q => /Saumzug zum Hochleger/.test(q.textContent)); if (r) { ALM.UI.seiten.zeige(r); r.scrollIntoView({ block: 'start' }); } });
await D.shot('sz-8-fenster-zugewachsen', 600); if (!/wieder zugewachsen/.test(await D.text())) fail('Fenster zeigt die zugewachsene Schneise nicht');
const save = await D.ev(() => { const { Sim } = ALM, S = Sim.S, hut = S.buildings.find(b => b.type === 'almhuette' && ALM.Terrain.region(b.x, b.z) === 'hoch'); Sim.wald.clearing(-12, -70, 14); Sim.wald.clearing(-12, -92, 14); Sim.wald.clearing(-12, -108, 12);
  for (let r = 14; r < 40; r += 3) { let ok = false; for (let a = 0; a < 6.28 && !ok; a += 0.4) { const x = Math.round(hut.x + Math.cos(a) * r), z = Math.round(hut.z + Math.sin(a) * r); if (Sim.canPlace('wohnhuette', x, z, 0).ok) ok = !!Sim.place('wohnhuette', x, z, 0); } if (ok) break; }
  Sim.saum.setSoll('bretter', 24); for (let i = 0; i < 20 * 14; i++) Sim.update(1 / 20); return Sim.serialize(); });
await D.page.close();

// ------------------------------ Hochformat --------------------------------
const H = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, 'hoch');
await H.ev(json => { ALM.Sim.load(json); const S = ALM.Sim.S; S.frozenClock = true; ALM.Sim.events.random(false); S.berg.wsGap = 1e9; }, save);
await H.page.waitForTimeout(1500);
if (!await H.until(300, `${LOADED}.filter(a => a.z < -64 && a.z > -110).length >= 1`)) fail('Hochformat: kein Träger mit Last am Steig');
const a3 = await H.ev(() => { const a = ALM.Sim.S.agents.find(a => a.duty && a.duty.k === 'saum' && a.duty.load && a.z < -64 && a.z > -110); return a ? { x: a.x, z: a.z } : null; });
await H.cam({ x: a3 ? a3.x : -12, z: a3 ? a3.z - 4 : -90, dist: 30, az: 0.4 }); await H.shot('sz-h1-traeger', 1200);
const eng = async label => { const r = await H.ev(() => { const e = document.getElementById('info'), b = e.getBoundingClientRect(); return { sw: e.scrollWidth, cw: e.clientWidth, l: Math.round(b.left), r: Math.round(b.right), W: innerWidth }; }); if (r.sw > r.cw + 1 || r.l < -1 || r.r > r.W + 1) fail(`Hochformat ${label}: Fenster läuft über ${JSON.stringify(r)}`); };
await H.ev(() => ALM.BergView.open('')); await H.ev(() => { const e = document.getElementById('info'); const r = [...e.querySelectorAll('.row')].find(q => /Saumzug zum Hochleger/.test(q.textContent)); if (r) { ALM.UI.seiten.zeige(r); r.scrollIntoView({ block: 'start' }); } });
await H.shot('sz-h2-fenster-bestaende', 700); await eng('Erschließung'); if (!/Saumzug zum Hochleger/.test(await H.text())) fail('Hochformat: Block fehlt');
await H.ev(() => { const b = ALM.Sim.S.buildings.find(b => b.mat && !b.host) || ALM.Sim.S.buildings.find(b => b.type === 'almhuette' && ALM.Terrain.region(b.x, b.z) === 'hoch'); ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x: b.x, z: b.z, dist: 40, az: 0.5 }, true); });
await H.shot('sz-h3-baustelle-wartet', 900); await eng('Baustelle'); if (!/Wartet auf Material/.test(await H.text())) fail('Hochformat: Baustelle ohne Hinweis');
await H.ev(() => { const b = ALM.Sim.S.buildings.find(b => b.type === 'almhuette' && ALM.Terrain.region(b.x, b.z) === 'hoch'); ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x: b.x, z: b.z, dist: 40, az: 0.5 }, true); });
await H.shot('sz-h4-almhuette-lager', 900); await eng('Almhütte');

console.log(errors ? `FEHLER/WARNUNGEN: ${errors}` : 'Konsole sauber');
await browser.close();
process.exit(errors ? 1 : 0);
