// Sichtprüfung der Landschaft „Bergalm“ im Browser: node tools/probe-bergalm.mjs <ausgabeordner> [qualität] [perf]
// Startet das Endlosspiel über den Dialog (Landschaft „Bergalm“), macht je Stockwerk ein Bild (über die Sprungleiste im Fenster
// „Erschließung · Steig und Gipfel“), zeigt die Erschließung in Etappen (Bannwald → Schneise → Stufen → Alm am Hochleger → Auftrieb),
// Herbstschnee nach Höhe, Wettersturz oben/Regen unten, misst mit „perf“ Bildrate (low/medium), Wegsuche und Simulationsschritt und
// wechselt zwischen den drei Landschaften (Grafikspeicher darf nicht wachsen). Jeder Konsolenfehler ist ein Fehlschlag (Exit-Code 1).
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out = '.', q = 'high', mode = ''] = process.argv.slice(2);
const perf = mode === 'perf';
const args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
if (perf) args.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(25000); blaettern(page);
const seen = new Set(); let errors = 0;
const fail = t => { errors++; console.log('[FEHLER]', t); };
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 600); if (seen.has(t)) return; seen.add(t); errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async (n, wait = 1200) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const cam = (o, tilt = 0) => ev(([o, tilt]) => { ALM.Gfx.Cam.set(Object.assign({ tilt }, o), true); }, [o, tilt]);
const ui = on => ev(on => { document.getElementById('ui').style.display = on ? '' : 'none'; }, on);
const sim = sec => ev(sec => { for (let i = 0; i < sec * 20; i++) ALM.Sim.update(1 / 20); }, sec);
const quiet = () => ev(() => { const S = ALM.Sim.S; S.clock = 11; ALM.Sim.setWeather('clear', 99999); S.frozenClock = true; ALM.Sim.events.random(false); S.berg.wsGap = 1e9; Object.assign(S.res, { bretter: 900, taler: 900, proviant: 3000, eisen: 60, bergzeug: 8 }); });
const BA = { size: 'gross', land: 'bergalm' };
const start = async (map, viaDialog) => {
  const land = map.land || 'alm', size = map.size;
  if (viaDialog) {
    await ev(() => ALM.Game.startMenu()); await page.waitForFunction(() => ALM.Game.state === 'menu'); await page.waitForTimeout(900);
    await page.click('[data-m="endless"]'); await page.waitForTimeout(300);
    await page.click(`[data-land="${land}"]`); await page.waitForTimeout(200); await page.screenshot({ path: `${out}/dialog-${land}.png` });
    if ((await page.$$('[data-map]')).length !== 1) fail('Der Dialog soll für die Bergalm genau eine Größe anbieten');
    await page.click('[data-s="sommer"]'); await page.click('[data-x="go"]');
  } else await ev(map => ALM.Game.startMission('endlos', { season: 'sommer', map }), map);
  await page.waitForFunction(([size, land]) => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless' && ALM.Sim.S.map.size === size && ALM.Sim.S.map.land === land && ALM.Terrain.map.land === land, [size, land]);
  await page.waitForTimeout(1200); await quiet();
};
const measure = () => ev(() => new Promise(res => { let n = 0, worst = 0, lt = performance.now(); const t0 = lt; const f = () => { const t = performance.now(); worst = Math.max(worst, t - lt); lt = t; n++; if (t - t0 > 3000) res({ fps: n / 3, worst }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
const gpu = () => ev(() => { const gl = document.getElementById('view').getContext('webgl2'); ALM.Gfx.render(); gl.finish(); const t0 = performance.now(); for (let i = 0; i < 60; i++) ALM.Gfx.render(); gl.finish(); return (performance.now() - t0) / 60; });

await start(BA, true);
const T = await ev(() => { const T = ALM.Terrain, W = ALM.World; return { R: T.PLAY_R, half: T.HALF, floors: T.floors, pass: T.pass, summit: T.summit, hoch: T.spots.hoch[0], highZ: T.highZ, baeume: W.playTreeCount, alle: W.trees.length, felsen: W.rocks.length, gfx: ALM.Gfx.info(), nn: ALM.Sim.X.NN }; });
console.log('Bergalm:', JSON.stringify({ R: T.R, half: T.half, wegegitter: T.nn, baeume: T.baeume, kulisse: T.alle - T.baeume, felsen: T.felsen, gfx: T.gfx }));
// ---- Übersicht und Stockwerke (über die Sprungleiste) ----
await ui(false);
await cam({ x: 0, z: -40, dist: 63 + T.R, az: 0 }, 0.3); await shot('ba-1-uebersicht', 2500);
await cam({ x: 0, z: -110, dist: 63 + T.R, az: 0.5 }, -0.1); await shot('ba-2-oben');
await cam({ x: 0, z: 60, dist: 220, az: 2.9 }, -0.2); await shot('ba-3-blick-talwaerts');
await ui(true);
await ev(() => ALM.BergView.open('')); await page.waitForTimeout(300); await shot('ba-4-fenster-erschliessung', 500);
for (const f of T.floors) { await page.click(`[data-berg="jump:${f.id}"]`); await page.waitForTimeout(1200); const c = await ev(() => [ALM.Gfx.Cam.x, ALM.Gfx.Cam.z]); if (Math.hypot(c[0] - f.x, c[1] - f.z) > 6) fail(`Sprung zu „${f.name}“ kommt nicht an (${c})`); await ui(false); await shot('ba-5-stockwerk-' + f.id, 900); await ui(true); await ev(() => ALM.BergView.open('')); }
await ui(false);
await cam({ x: 30, z: -88, dist: 60, az: -0.5 }); await shot('ba-6-wasserfall');
await cam({ x: -12, z: -86, dist: 70, az: 0.3 }); await shot('ba-7a-bannwald');
// ---- Erschließung in Etappen ----
const e0 = await ev(() => ({ er: ALM.Sim.berg.erschlossen().map(e => e.id + ':' + e.zustand), hoch: ALM.Sim.canPlace('almhuette', ALM.Terrain.spots.hoch[0][0], ALM.Terrain.spots.hoch[0][1], 0).why }));
console.log('  Anfang:', JSON.stringify(e0)); if (!/erschlossen/.test(e0.hoch)) fail('Hochleger ist ohne Erschließung bebaubar');
await ev(() => { const W = ALM.Sim.wald; W.clearing(-12, -70, 14); W.clearing(-12, -92, 14); W.clearing(-12, -108, 12); }); await sim(3);
await shot('ba-7b-schneise', 1500);
await ui(true); await ev(() => ALM.BergView.open('stufe')); await page.waitForTimeout(300); await shot('ba-7c-fenster-stufe', 400);
await page.click('[data-berg="sec:stufe:stufen"]');
const e1 = await ev(() => { const { Sim } = ALM; for (let i = 0; i < 20 * 3000 && !(Sim.berg.erschlossen()[1].stufe >= 2); i++) Sim.update(1 / 20); return Sim.berg.erschlossen()[1].zustand; });
console.log('  nach Stufenbau:', e1); if (e1 !== 'steig') fail('Stufen wurden nicht gebaut');
await ui(false); await cam({ x: -12, z: -92, dist: 34, az: 0.5 }); await shot('ba-7d-stufen', 1500);
const e2 = await ev(() => { const { Sim, Terrain: T } = ALM, S = Sim.S, sp = T.spots.hoch[0], log = [];
  const near = (t, cx, cz) => { for (let r = 0; r < 44; r += 3) for (let a = 0; a < 6.28; a += 0.4) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (Sim.canPlace(t, x, z, 0).ok) return Sim.place(t, x, z, 0); } log.push('kein Platz: ' + t); return null; };
  const fin = () => { for (let i = 0; i < 20 * 4000 && S.buildings.some(b => b.prog < 1); i++) Sim.update(1 / 20); };
  const hut = near('almhuette', sp[0], sp[1]); fin(); for (const [t, dx, dz] of [['schaeferei', 16, 6], ['wohnhuette', -14, 10], ['weide', 24, -12], ['stall', 6, 18]]) near(t, hut.x + dx, hut.z + dz); fin();
  for (let i = 0; i < 20 * 200; i++) Sim.update(1 / 20);
  const fold = S.buildings.find(b => b.type === 'schaeferei' && T.region(b.x, b.z) === 'hoch'); if (fold && Sim.schafe) Sim.schafe.add(14, { f: fold.id });
  // unten ein Stall mit drei Kühen – die ziehen beim Auftrieb über die Stufe hinauf
  near('weide', 34, -22); const lo = near('stall', 30, -4); fin(); for (let i = 0; i < 3; i++) Sim.buyCow(lo.id);
  for (let i = 0; i < 20 * 900 && !S.cows.every(c => c.state === 'graze'); i++) Sim.update(1 / 20);
  const up = Sim.berg.auftrieb(); for (let i = 0; i < 20 * 900 && !S.cows.every(c => c.state === 'graze' && c.z < T.highZ); i++) Sim.update(1 / 20);
  return { log, er: Sim.berg.erschlossen().map(e => e.id + ':' + e.zustand), almen: Sim.almen.list().map(a => a.name + '/' + a.site), auftrieb: up, oben: S.cows.filter(c => c.z < T.highZ).length, hut: [hut.x, hut.z] }; });
console.log('  Hochleger:', JSON.stringify(e2)); if (!/hochleger:besiedelt/.test(e2.er.join()) || !e2.auftrieb || e2.oben < 1) fail('Hochleger nicht besiedelt oder kein Auftrieb');
await cam({ x: e2.hut[0] + 6, z: e2.hut[1] + 4, dist: 70, az: 0.4 }); await shot('ba-8-hochleger-besiedelt', 1800);
await ui(true); await ev(() => ALM.BergView.open('')); await shot('ba-9-fenster-besiedelt', 500); await ui(false);
// ---- Herbstschnee nach Höhe; Wettersturz oben, Regen unten ----
await ev(() => ALM.Sim.jahr.setSeason('herbst')); await cam({ x: 0, z: -90, dist: 63 + T.R, az: 0.25 }, 0.1); await shot('ba-10-herbst-schneegrenze', 9000);
await ev(() => ALM.Sim.jahr.setSeason('sommer')); await page.waitForTimeout(6000);
await ev(() => ALM.Sim.berg.wettersturz({ warn: 0, dur: 600 })); await sim(90);
await cam({ x: e2.hut[0], z: e2.hut[1], dist: 70, az: 0.4 }); await shot('ba-11-wettersturz-oben', 5000);
const w1 = await ev(() => ({ wetter: ALM.Sim.S.weather.type, nebel: +ALM.BergView.info().fog.toFixed(2), treiben: +ALM.BergView.info().snowing.toFixed(2) }));
await cam({ x: -4, z: 2, dist: 60, az: 0.35 }); await shot('ba-12-regen-unten', 5000);
const w2 = await ev(() => ({ nebel: +ALM.BergView.info().fog.toFixed(2), treiben: +ALM.BergView.info().snowing.toFixed(2), kraftUnten: ALM.Sim.S.cows.filter(c => c.z > ALM.Terrain.highZ && c.kraft !== undefined).length }));
console.log('  Wettersturz oben/unten:', JSON.stringify(w1), JSON.stringify(w2)); if (w1.wetter !== 'rain' || w1.treiben < 0.5 || w2.treiben > 0.1 || w2.nebel > 0.3 || w2.kraftUnten) fail('Wettersturz gilt nicht nur oben');
await ev(() => { ALM.Sim.berg.endStorm(); ALM.Sim.berg.setSnow(0); ALM.Sim.setWeather('clear', 99999); });
// Gipfel: eigener Berg abseits des Jochs; Klettersteig und Kreuz aus mehreren Blickwinkeln; Sprungleiste „Anstieg“ / „Gipfel“
await ev(() => { const S = ALM.Sim.S; ALM.GfxWorld.WU.uFresh.value = 0; for (const s of ALM.Sim.berg.segments()) if (s.route === 'gipfel') S.berg.seg[s.id] = { s: { stangen: 1, seil: 1 }, job: null }; S.berg.kreuz.st = 5; ALM.Bus.emit('berg:kreuz'); });
const gip = await ev(() => { const T = ALM.Terrain, G = T.summit, P = T.pass; let top = -1e9; for (let x = G.x - 300; x <= G.x + 300; x += 5) for (let z = G.z - 300; z <= G.z + 300; z += 5) { const d = Math.hypot(x - G.x, z - G.z); if (d > 8 && d <= 300) top = Math.max(top, T.raw(x, z)); } return { hoehe: Math.round(G.y), joch: Math.round(T.h(P.x, P.z)), abstand: Math.round(Math.hypot(G.x - P.x, G.z - P.z)), umgebung: Math.round(top) }; });
console.log('  Gipfel:', JSON.stringify(gip)); if (gip.abstand < 120 || gip.umgebung >= gip.hoehe || gip.hoehe < gip.joch + 140) fail('der Eiskogel ist kein eigenständiger, höchster Gipfel');
await cam({ x: T.summit.x, z: T.summit.z, dist: 100, az: Math.atan2(T.summit.x, T.summit.z) }); await shot('ba-13-gipfel-mit-kreuz', 2500);
await cam({ x: T.summit.x, z: T.summit.z, dist: 60, az: 0.95 }, -0.2); await shot('ba-13-gipfel-schraeg');
await cam({ x: T.pass.x - 20, z: T.pass.z + 40, dist: 230, az: 2.3 }, -0.3); await shot('ba-13-anstieg-in-kehren');
await ui(true); await ev(() => ALM.BergView.open(''));
for (const id of ['steig', 'gipfel']) { await page.click(`[data-berg="jump:${id}"]`); await page.waitForTimeout(1500); const c = await ev(() => [ALM.Gfx.Cam.x, ALM.Gfx.Cam.z, ALM.Terrain.inPlay(ALM.Gfx.Cam.x, ALM.Gfx.Cam.z)]); if (c[2] || (id === 'gipfel' && Math.hypot(c[0] - T.summit.x, c[1] - T.summit.z) > 6)) fail(`Sprung „${id}“ kommt nicht an (${c})`); await shot('ba-13-sprung-' + id, 600); }
await ui(false);
await ui(true);
// ---- Leistung ----
if (perf) {
  const logic = await ev(() => { const { Sim, Terrain: T } = ALM; let t = performance.now(); for (let i = 0; i < 50; i++) Sim.findPath(T.pathX(T.playZ - 4), T.playZ - 4, T.pass.x, T.pass.z, true); const p1 = (performance.now() - t) / 50;
    t = performance.now(); for (let i = 0; i < 50; i++) Sim.findPath(-150, 100, 150, -150, true); const p2 = (performance.now() - t) / 50; t = performance.now(); for (let i = 0; i < 1200; i++) Sim.update(1 / 20); return { talJoch: +p1.toFixed(2), quer: +p2.toFixed(2), schritt: +((performance.now() - t) / 1200).toFixed(3) }; });
  console.log('  Wegsuche Tal→Joch / quer / Simulationsschritt (ms):', JSON.stringify(logic));
  const run = async (label, R, pts) => { for (const ql of ['low', 'medium']) { await ev(q => ALM.Gfx.setQuality(q), ql);
    for (const [n, o] of pts) { await cam(o); await page.waitForTimeout(2000); const r = await measure(), g = await gpu(), gi = await ev(() => ALM.Gfx.info());
      console.log('  perf', label.padEnd(10), ql.padEnd(6), n.padEnd(10), 'fps', r.fps.toFixed(1).padStart(6), 'längster Frame', r.worst.toFixed(0).padStart(3) + 'ms', 'GPU', g.toFixed(2) + ' ms/Bild', JSON.stringify(gi)); } } await ev(q => ALM.Gfx.setQuality(q), q); };
  await run('bergalm', T.R, [['alm', { x: 10, z: -10, dist: 48, az: 0.55 }], ['weit', { x: 6, z: -8, dist: 95, az: 0.4 }], ['bannwald', { x: -12, z: -86, dist: 90, az: 0.3 }], ['hochleger', { x: T.hoch[0], z: T.hoch[1], dist: 90, az: 0.4 }], ['gletscher', { x: 20, z: -196, dist: 80, az: 0.3 }], ['totale', { x: 0, z: -40, dist: 63 + T.R, az: 0.4 }]]);
  await start({ size: 'gross' }); await run('alm gross', 198, [['alm', { x: 10, z: -10, dist: 48, az: 0.55 }], ['weit', { x: 6, z: -8, dist: 95, az: 0.4 }], ['totale', { x: 0, z: 0, dist: 261, az: 0.4 }]]);
}
// ---- Speichern/Laden und Wechsel der Landschaft ----
await start(BA); const save = await ev(() => { const W = ALM.Sim.wald; W.clearing(-12, -70, 14); W.clearing(-12, -92, 14); W.clearing(-12, -108, 12); ALM.Sim.S.berg.seg.stufe = { s: { stufen: 1 }, job: null }; for (let i = 0; i < 100; i++) ALM.Sim.update(1 / 20); return ALM.Sim.serialize(); });
await start({ size: 'klein' });
const back = await ev(json => { ALM.Sim.load(json); return { land: ALM.Terrain.map.land, er: ALM.Sim.berg.erschlossen()[1].zustand }; }, save);
console.log('  geladen:', JSON.stringify(back)); if (back.land !== 'bergalm' || back.er !== 'steig') fail('Laden stellt die Bergalm nicht wieder her');
await ui(false); await cam({ x: -12, z: -90, dist: 80, az: 0.3 }); await shot('ba-14-geladen', 2500); await ui(true);
const mem = []; const snap = async l => { await page.waitForTimeout(700); const i = await ev(() => ALM.Gfx.info()); mem.push([l, i.geo, i.tex]); };
const HG = { size: 'mittel', land: 'hochgebirge' };
for (const m of [{ size: 'mittel' }, { size: 'mittel' }, { size: 'mittel' }, BA, { size: 'mittel' }, BA, HG, BA, { size: 'klein' }, BA]) { await start(m); await snap(m.land || m.size); }
console.log('  Grafikspeicher (Karte/Geometrien/Texturen):', mem.map(m => m.join('/')).join('  '));
{
  const same = Math.max(0, (mem[2][1] - mem[0][1]) / 2), baD = mem[9][1] - mem[3][1] - 6 * same, texA = mem[4][2] - mem[2][2], texB = mem[9][2] - mem[3][2];
  console.log(`  je Neustart ohne Wechsel: ${same.toFixed(1)} Geometrien; Bergalm→…→Bergalm bereinigt: ${baD.toFixed(0)}; Texturen: Alm ${texA >= 0 ? '+' : ''}${texA}, Bergalm ${texB >= 0 ? '+' : ''}${texB}`);
  if (baD > 14 || texA > 1 || texB > 1) fail('Grafikspeicher wächst beim Wechsel der Landschaft');
}
await start({ size: 'mittel' });
const rest = await ev(() => ({ nebel: ALM.GfxCore.env.fog, neuschnee: ALM.GfxWorld.WU.uFresh.value, land: ALM.GfxWorld.WU.uLand.value, fy: ALM.GfxWorld.WU.uFreshY.value, hz: ALM.Terrain.highZ }));
if (rest.nebel || rest.neuschnee || rest.land || rest.fy > -500 || rest.hz !== null) fail('Reste der Bergalm auf der Alm: ' + JSON.stringify(rest));
await ui(false); await cam({ x: 0, z: 0, dist: 213, az: 0 }, 0.3); await shot('alm-nach-bergalm', 2500); await ui(true);
console.log(errors ? `FEHLER/WARNUNGEN: ${errors}` : 'Konsole sauber');
await browser.close();
process.exit(errors ? 1 : 0);
