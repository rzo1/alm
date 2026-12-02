// Sichtprüfung der wählbaren Kartengröße im Browser: node tools/probe-karte.mjs <ausgabeordner> [qualität] [perf]
// Startet jede Kartengröße (Groß über den Dialog „Endlosspiel“, die übrigen direkt), macht Übersichtsbilder von oben, fährt an
// die Kartenränder, gründet auf „Groß“ Brücken und weitere Almen, wechselt mehrfach die Karte (Speicher der Grafikkarte darf
// nicht wachsen) und lädt einen Spielstand der großen Karte. Jeder Konsolenfehler ist ein Fehlschlag (Exit-Code 1).
// Mit „perf“ wird zusätzlich je Karte die Bildrate gemessen (ohne VSync), auf den Stufen low und medium.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const [out = '.', q = 'high', mode = ''] = process.argv.slice(2);
const perf = mode === 'perf';
const args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
if (perf) args.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(15000);
const seen = new Set(); let errors = 0;
const fail = t => { errors++; console.log('[FEHLER]', t); };
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 600); if (seen.has(t)) return; seen.add(t); errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async (n, wait = 1200) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const cam = (o, tilt = 0) => ev(([o, tilt]) => { const C = ALM.Gfx.Cam; C.set(Object.assign({ tilt }, o), true); }, [o, tilt]);
const ui = on => ev(on => { document.getElementById('ui').style.display = on ? '' : 'none'; }, on);
const info = () => ev(() => { const T = ALM.Terrain, W = ALM.World, S = ALM.Sim.S; return { karte: S.map.size, R: T.PLAY_R, baeume: W.playTreeCount, kulisse: W.trees.length - W.playTreeCount, holunder: W.bushes.length, gfx: ALM.Gfx.info() }; });
const start = async (size, viaDialog) => {
  if (viaDialog) {
    await ev(() => ALM.Game.startMenu()); await page.waitForFunction(() => ALM.Game.state === 'menu'); await page.waitForTimeout(900);
    await page.click('[data-m="endless"]'); await page.waitForTimeout(300);
    await page.click(`[data-map="${size}"]`); await page.waitForTimeout(200); await page.screenshot({ path: `${out}/dialog-${size}.png` });
    await page.click('[data-s="sommer"]'); await page.click('[data-x="go"]');
  } else await ev(size => ALM.Game.startMission('endlos', { season: 'sommer', map: size }), size);
  await page.waitForFunction(size => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless' && ALM.Sim.S.map.size === size && ALM.Terrain.map.size === size, size);
  await page.waitForTimeout(900);
  await ev(() => { const S = ALM.Sim.S; S.clock = 11; ALM.Sim.setWeather('clear', 9999); S.frozenClock = true; });
};
const measure = () => ev(() => new Promise(res => { let n = 0, worst = 0, lt = performance.now(); const t0 = lt; const f = () => { const t = performance.now(); worst = Math.max(worst, t - lt); lt = t; n++; if (t - t0 > 3000) res({ fps: n / 3, worst }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
const gpu = () => ev(() => { const gl = document.getElementById('view').getContext('webgl2'); ALM.Gfx.render(); gl.finish(); const t0 = performance.now(); for (let i = 0; i < 60; i++) ALM.Gfx.render(); gl.finish(); return (performance.now() - t0) / 60; });

const SIZES = ['klein', 'mittel', 'gross'];
for (const size of SIZES) {
  await start(size, size === 'gross');
  const i = await info(); console.log(size, JSON.stringify(i));
  const R = i.R;
  await ui(false);
  await cam({ x: 0, z: 0, dist: 63 + R, az: 0 }, 0.3); await shot(`${size}-1-uebersicht`, 2500);
  await cam({ x: 0, z: 0, dist: 63 + R, az: 2.6 }, -0.1); await shot(`${size}-2-schraeg`);
  // an die Ränder fahren (die Kamera darf die Spielfläche nicht verlassen)
  for (const [n, x, z, az] of [['nord', 0, -999, 0.3], ['ost', 999, 0, -1.2], ['sued', 0, 999, 2.8], ['west', -999, 0, 1.4]]) {
    await cam({ x, z, dist: 70, az }); await page.waitForTimeout(1500);   // die Kamera gleitet an die Grenze zurück
    // außerhalb der Spielfläche darf die Kamera nur im Streifen des Gipfelanstiegs sein (Terrain.view: vom Einstieg bis zum Gipfel)
    const c = await ev(() => { const C = ALM.Gfx.Cam, v = ALM.Terrain.view, dx = v.bx - v.ax, dz = v.bz - v.az, t = Math.max(0, Math.min(1, ((C.x - v.ax) * dx + (C.z - v.az) * dz) / (dx * dx + dz * dz))); return [C.x, C.z, Math.hypot(C.x - v.ax - dx * t, C.z - v.az - dz * t) - v.r]; });
    if (Math.hypot(c[0], c[1]) > R + 0.5 && c[2] > 0.5) fail(`${size}: Kamera außerhalb der Spielfläche und des Gipfelstreifens (${c})`);
    await shot(`${size}-3-rand-${n}`, 900);
  }
  await ui(true);
  await cam({ x: -4, z: 2, dist: 58, az: 0.35 }); await shot(`${size}-4-heimalm`);
  await cam({ x: 29, z: 30, dist: 20, az: 0.3 }); await shot(`${size}-4-holunder`);
  if (perf) for (const ql of ['low', 'medium']) {
    await ev(q => ALM.Gfx.setQuality(q), ql);
    for (const [n, o] of [['mittel', { x: 10, z: -10, dist: 48, az: 0.55 }], ['weit', { x: 6, z: -8, dist: 95, az: 0.4 }], ['totale', { x: 0, z: 0, dist: 63 + R, az: 0.4 }]]) {
      await cam(o); await page.waitForTimeout(2000);
      const r = await measure(), g = await gpu(), gi = await ev(() => ALM.Gfx.info());
      console.log('  perf', size.padEnd(6), ql.padEnd(6), n.padEnd(7), 'fps', r.fps.toFixed(1).padStart(6), 'längster Frame', r.worst.toFixed(0).padStart(3) + 'ms', 'GPU', g.toFixed(2) + ' ms/Bild', JSON.stringify(gi));
    }
    await ev(q => ALM.Gfx.setQuality(q), q);
  }
}

// ---- Groß: Brücken und weitere Almen gründen (über die echte Platzierungsprüfung) ----
const found = await ev(() => {
  const { Sim, Terrain: T } = ALM, S = Sim.S, log = [];
  S.res.bretter = 900; S.res.taler = 500; S.res.proviant = 2000;
  const near = (type, cx, cz, rots = [0]) => { for (let r = 0; r < 40; r += 1) for (let a = 0; a < 6.28; a += 0.3) for (const rot of rots) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r), c = Sim.canPlace(type, x, z, rot); if (c.ok) return Sim.place(type, x, z, rot); } return null; };
  const finish = () => { for (let i = 0; i < 30 * 40; i++) Sim.update(1 / 30); for (let i = 0; i < 30 * 4000 && S.buildings.some(b => b.prog < 1); i++) Sim.update(1 / 30); };   // Bauplätze im Wald werden erst gerodet
  const bridge = (st, z) => { const b = near('bruecke', st.x(z), z, [0, 1]); log.push(`Brücke ${st.id}: ${b ? `${b.x},${b.z}` : 'KEIN PLATZ'}`); return b; };
  const hut = (k, s) => { const why = Sim.canPlace('almhuette', s[0], s[1], 0).why, b = near('almhuette', s[0], s[1]); log.push(`Almhütte ${k} bei ${s[0]},${s[1]}: ${b ? 'gebaut' : 'ABGELEHNT (' + why + ')'}`); return b; };
  log.push('vor der Brücke: ' + Sim.canPlace('almhuette', T.spots.ost[0][0], T.spots.ost[0][1], 0).why);
  const b1 = bridge(T.streams[0], -18), b2 = bridge(T.streams[1], 8); finish();
  const huts = []; for (const k in T.spots) for (const s of T.spots[k]) huts.push(hut(k, s)); finish();
  // je Alm ein paar Gebäude, damit man im Bild etwas sieht
  for (const a of Sim.almen.list()) if (!a.home) { near('wohnhuette', a.x + 14, a.z + 6); near('holzfaeller', a.x - 16, a.z + 4); near('weide', a.x + 4, a.z - 22); }
  finish();
  return { log, almen: Sim.almen.list().map(a => `${a.name}@${Math.round(a.x)},${Math.round(a.z)} (${a.site}, ${a.main} Gebäude${a.founded ? '' : ', nicht gegründet'})`), b1: b1 && [b1.x, b1.z], b2: b2 && [b2.x, b2.z],
    ok: !!b1 && !!b2 && huts.every(Boolean) && Sim.almen.list().length === 1 + huts.length && Sim.almen.list().every(a => a.founded) };
});
for (const l of found.log) console.log(' ', l);
console.log('  Almen:', found.almen.join(' | '));
if (!found.ok) fail('Groß: Brücken/Almen ließen sich nicht vollständig gründen');
await ui(false);
if (found.b1) { await cam({ x: found.b1[0], z: found.b1[1], dist: 34, az: 0.5 }); await shot('gross-5-bruecke-bergbach'); }
if (found.b2) { await cam({ x: found.b2[0], z: found.b2[1], dist: 40, az: -0.6 }); await shot('gross-5-bruecke-waldbach'); }
const spots = await ev(() => ALM.Sim.almen.list().map(a => [a.name, a.x, a.z]));
for (const [name, x, z] of spots) { await cam({ x, z, dist: 85, az: 0.5 }); await shot(`gross-6-${name.toLowerCase()}`); }
await ui(true);
await ev(() => { ALM.Game.startPlacing('wohnhuette'); const a = ALM.Sim.almen.list().find(a => a.site === 'hoch'), p = ALM.Game.placing; p.x = a.x + 20; p.z = a.z - 8; p.touched = true; });
await cam({ x: 0, z: 0, dist: 261, az: 0 }, 0.3); await shot('gross-7-almen-uebersicht', 2500);
await ev(() => ALM.Game.startPlacing('wohnhuette'));
// Hochwasser, Wölfe, Wild und Wanderer leben auf der großen Karte
const life = await ev(() => { const { Sim } = ALM, S = Sim.S; S.frozenClock = false; S.clock = 9;
  const w = Sim.kampf ? Sim.kampf.spawn('wolf', 3) : [], g = Sim.nahrung ? Sim.nahrung.spawnGame(6) : [], gu = Sim.gaeste && Sim.gaeste.spawn ? Sim.gaeste.spawn(2) : null;
  const fl = Sim.events ? !!Sim.events.trigger('flood', { warn: 0 }) : null;
  for (let i = 0; i < 30 * 120; i++) Sim.update(1 / 30);
  return { woelfe: w.map(f => [Math.round(Math.hypot(f.hx === undefined ? f.x : f.hx, f.hz === undefined ? f.z : f.hz))]), wild: g.length, hochwasser: fl, fische: S.fish.length, tag: S.day }; });
console.log('  Leben auf Groß:', JSON.stringify(life));
await cam({ x: 40, z: -10, dist: 90, az: 0.4 }); await shot('gross-8-hochwasser');

// ---- Speichern/Laden: Stand der großen Karte sichern, auf Klein wechseln, laden ----
const save = await ev(() => ALM.Sim.serialize());
const mem = []; const snap = async l => { await page.waitForTimeout(700); const i = await ev(() => ALM.Gfx.info()); mem.push([l, i.geo, i.tex]); };
await start('klein'); await snap('klein');
const back = await ev(json => { ALM.Sim.load(json); return { karte: ALM.Terrain.map.size, almen: ALM.Sim.almen.list().length, gebaeude: ALM.Sim.S.buildings.length }; }, save);
console.log('  geladen:', JSON.stringify(back));
if (back.karte !== 'gross' || back.almen !== found.almen.length) fail('Laden stellt die große Karte nicht wieder her');
await ui(false); await cam({ x: 0, z: 0, dist: 261, az: 0.3 }, 0.3); await shot('gross-9-geladen', 2500); await ui(true);
// ---- Kartenwechsel: mehrfach hin und her, der Grafikspeicher darf dadurch nicht wachsen ----
// Vergleichsmaß: Jeder Neustart lässt (unabhängig von der Karte) ein paar Geometrien der Gebäude-/Figurenmodelle zurück – gemessen
// wird deshalb, ob Neustarts MIT Kartenwechsel mehr zurücklassen als Neustarts auf derselben Karte.
mem.length = 0;
for (const s of ['klein', 'klein', 'klein', 'gross', 'klein', 'mittel', 'klein', 'gross', 'klein', 'gross']) { await start(s); await snap(s); }
console.log('  Grafikspeicher (Karte/Geometrien/Texturen):', mem.map(m => m.join('/')).join('  '));
{
  const same = (mem[2][1] - mem[0][1]) / 2, cross = (mem[8][1] - mem[2][1]) / 6, grossD = mem[9][1] - mem[3][1] - 6 * Math.max(0, same), texD = mem[8][2] - mem[2][2];   // die Zählung schwankt um einige Geometrien (Figuren, Rauch): ein negatives „same“ darf das Maß nicht aufblähen (wie in probe-hochgebirge.mjs)
  console.log(`  je Neustart ohne Kartenwechsel: ${same.toFixed(1)} Geometrien, mit Kartenwechsel: ${cross.toFixed(1)}; Groß→…→Groß bereinigt: ${grossD.toFixed(0)}; Texturen: ${texD >= 0 ? '+' : ''}${texD}`);
  if (cross > Math.max(0, same) + 4 || grossD > 12 || texD > 1) fail('Grafikspeicher wächst beim Kartenwechsel');
}
await start('klein');
await ui(false); await cam({ x: 0, z: 0, dist: 165, az: 0 }, 0.3); await shot('klein-9-nach-wechsel', 2500); await ui(true);
// zurück ins Hauptmenü: das Titelbild spielt wieder auf der kleinen Karte
await start('gross'); await ev(() => ALM.Game.startMenu()); await page.waitForFunction(() => ALM.Game.state === 'menu' && ALM.Terrain.map.size === 'klein'); await shot('menue-nach-gross', 2000);
console.log(errors ? `FEHLER/WARNUNGEN: ${errors}` : 'Konsole sauber');
await browser.close();
process.exit(errors ? 1 : 0);
