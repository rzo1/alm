// Belegbilder zur Darstellung von Berg und Wetter: node tools/probe-darst-berg.mjs <ausgabeordner> [qualität] [filter] [perf]
// Je Landschaft (Hochgebirge mittel, Bergalm): Gipfelkreuz aus vier Richtungen nah und weit, Blick von der Jochseite auf den Gipfel,
// Gelände nördlich des Jochs (Streifen Joch → Gipfel, außerhalb des Detailgitters), Seilschaft im Fels, am Grat und am Kreuz – nah und
// aus Spielentfernung –, Wettersturz oben / unten / am Übergang. „filter“ ist ein regulärer Ausdruck auf die Bildnamen (leer = alle;
// „hg“ / „ba“ grenzt auf eine Landschaft ein, „kreuz|joch|nord|seil|wetter“ auf ein Thema – was nicht passt, wird gar nicht erst gestellt).
// Mit „perf“ als viertem Argument werden statt der Bilder Dreiecke, Zeichenaufrufe und die Zeit je Bild (ms, 60 Bilder mit gl.finish)
// an festen Kamerastellungen gemessen. Geprüft wird nebenbei: Über der Baumgrenze fällt im Wettersturz kein Regen, unten kein Schnee,
// und Nebel/Schneetreiben springen beim Schwenk über die Stufe nicht. Jeder Konsolenfehler ist ein Fehlschlag (Exit-Code 1).
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const [out = '.', q = 'high', filter = '', mode = ''] = process.argv.slice(2);
const perf = mode === 'perf', RE = new RegExp(filter || '.');
mkdirSync(out, { recursive: true });
const args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
if (perf) args.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(25000);
const seen = new Set(); let errors = 0;
const fail = t => { errors++; console.log('[FEHLER]', t); };
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 600); if (seen.has(t)) return; seen.add(t); errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const want = n => RE.test(n);
const shot = async (n, wait = 700) => { if (perf || !want(n)) return; await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const cam = (o, tilt = 0) => ev(([o, tilt]) => { ALM.Gfx.Cam.set(Object.assign({ tilt }, o), true); }, [o, tilt]);
const ui = on => ev(on => { document.getElementById('ui').style.display = on ? '' : 'none'; }, on);
const sim = sec => ev(sec => { for (let i = 0; i < sec * 20; i++) ALM.Sim.update(1 / 20); }, sec);
const until = (cond, max = 1500) => ev(([cond, max]) => { const f = new Function('S', 'G', 'return ' + cond); let t = 0; for (; t < max; t += 1 / 30) { ALM.Sim.update(1 / 30); if (f(ALM.Sim.S, ALM.Sim.gaeste)) return +t.toFixed(1); } return -1; }, [cond, max]);
const look = (dist, az, tilt) => ev(([dist, az, tilt]) => { const S = ALM.Sim.S, a = ALM.Sim.getA(S.schafe.guide); ALM.Gfx.Cam.set({ x: a.x, z: a.z, dist, az, tilt }, true); }, [dist, az, tilt]);
const gpu = () => ev(() => { const gl = document.getElementById('view').getContext('webgl2'); ALM.Gfx.render(); gl.finish(); const t0 = performance.now(); for (let i = 0; i < 60; i++) ALM.Gfx.render(); gl.finish(); const i = ALM.Gfx.info(); return { ms: +((performance.now() - t0) / 60).toFixed(2), tris: i.tris, calls: i.calls }; });
const messe = async (n, o, tilt) => { await cam(o, tilt); await page.waitForTimeout(1200); const a = await gpu(), b = await gpu(); console.log(`  perf ${q} ${n}: ${Math.min(a.ms, b.ms)} ms/Bild, ${a.tris} Dreiecke, ${a.calls} Aufrufe`); };
const wx = () => ev(() => { const I = ALM.BergView.info(); return { wetter: ALM.Sim.S.weather.type, nebel: +I.fog.toFixed(2), treiben: +I.snowing.toFixed(2), hoehe: I.high === undefined ? null : +I.high.toFixed(2), regen: I.rain === undefined ? null : +I.rain.toFixed(2) }; });

async function szene(map) {
  await ev(map => ALM.Game.startMission('endlos', { season: 'sommer', map }), map);
  await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless'); await page.waitForTimeout(900);
  const T = await ev(() => {
    const { Sim, Terrain: T } = ALM, S = Sim.S;
    S.clock = 10.5; Sim.setWeather('clear', 99999); S.frozenClock = true; Sim.events.random(false); S.berg.wsGap = 1e9; Sim.gaeste.enable(false); ALM.Game.setSpeed && ALM.Game.setSpeed(0);
    Object.assign(S.res, { bretter: 900, taler: 900, proviant: 3000, eisen: 60, bergzeug: 0, kaese: 300, sirup: 300 });
    const spot = (type, cx, cz) => { for (let r = 0; r < 70; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (Sim.canPlace(type, x, z, 0, { ignoreAlm: true }).ok) return [x, z]; } return null; };
    if (!S.buildings.some(b => b.type === 'wirtshaus')) { const p = spot('wirtshaus', 4, 34); Sim.place('wirtshaus', p[0], p[1], 0, { free: true, instant: true }); }
    for (let i = 0; i < 90; i++) Sim.update(1 / 20);
    for (const s of Sim.berg.segments()) if (s.klettern) (S.berg.seg[s.id] || (S.berg.seg[s.id] = { s: {}, job: null })).s.seil = 1;
    S.berg.kreuz.st = 5; S.berg.kreuz.hp = 1; ALM.Bus.emit('berg:kreuz', Sim.berg.kreuz());
    return { land: T.map.land, R: T.PLAY_R, half: T.HALF, G: T.summit, P: T.pass, v: T.view, highZ: T.highZ, floors: T.floors };
  });
  await ui(false);
  return T;
}

for (const [n, map] of [['hg', { size: 'mittel', land: 'hochgebirge' }], ['ba', { size: 'gross', land: 'bergalm' }]]) {
  if (!perf && !['kreuz', 'joch', 'nord', 'seil', 'wetter'].some(t => want(`${n}-${t}`) || want(`${n}-${t}-x`))) continue;
  const T = await szene(map), G = T.G, P = T.P, v = T.v;
  console.log(n + ':', JSON.stringify({ R: T.R, half: T.half, gipfel: [Math.round(G.x), Math.round(G.z), Math.round(G.y)], joch: [P.x, P.z], highZ: T.highZ }));
  const azJ = Math.atan2(P.x - G.x, P.z - G.z);   // Kamera steht auf der Jochseite des Gipfels
  const mid = t => ({ x: v.ax + (v.bx - v.ax) * t, z: v.az + (v.bz - v.az) * t });

  if (perf) {
    await messe(`${n} alm-mitte`, { x: 0, z: 10, dist: 80, az: 0.35 });
    await messe(`${n} uebersicht`, { x: 0, z: -20, dist: 63 + T.R, az: 0 }, 0.3);
    await messe(`${n} joch-gipfel`, { x: G.x, z: G.z, dist: 150, az: azJ }, -0.3);
    await messe(`${n} nord-mitte`, Object.assign(mid(0.45), { dist: 70, az: azJ + 0.6 }), -0.15);
    await messe(`${n} gipfel-nah`, { x: G.x, z: G.z, dist: 30, az: azJ }, -0.1);
    continue;
  }

  // ---- Gipfelkreuz: vier Richtungen, nah und weit ----
  if (want(`${n}-kreuz`)) for (const [w, dist, tilt] of [['nah', 30, -0.12], ['weit', 110, -0.2]]) for (let i = 0; i < 4; i++) { await cam({ x: G.x, z: G.z, dist, az: i * Math.PI / 2 + 0.4 }, tilt); await shot(`${n}-kreuz-${w}-${'SOWN'[i === 2 ? 3 : i === 3 ? 2 : i]}`.replace(/-(.)$/, (m, c) => '-' + i + c)); }
  // ---- Jochseite: Blick vom Joch hinüber auf den Gipfel ----
  if (want(`${n}-joch`)) {
    await cam({ x: G.x, z: G.z, dist: 150, az: azJ }, -0.3); await shot(`${n}-joch-1-gipfel`);
    await cam({ x: G.x, z: G.z, dist: 90, az: azJ + 0.35 }, -0.3); await shot(`${n}-joch-2-gipfel-nah`);
    await cam(Object.assign(mid(0.5), { dist: 190, az: azJ - 0.3 }), -0.2); await shot(`${n}-joch-3-anstieg`);
    await ev(() => ALM.BergView.jump('steig')); await page.waitForTimeout(1500); await shot(`${n}-joch-4-sprung-anstieg`);
  }
  // ---- Gelände nördlich des Jochs (außerhalb des Detailgitters) ----
  if (want(`${n}-nord`)) {
    await cam(Object.assign(mid(0.25), { dist: 45, az: 0.3 }), -0.1); await shot(`${n}-nord-1-hinterm-joch`);
    await cam(Object.assign(mid(0.5), { dist: 60, az: azJ + 0.7 }), -0.15); await shot(`${n}-nord-2-mitte`);
    await cam(Object.assign(mid(0.5), { dist: 28, az: 2.2 }), -0.05); await shot(`${n}-nord-3-mitte-nah`);
    await cam(Object.assign(mid(0.8), { dist: 40, az: azJ - 0.8 }), -0.1); await shot(`${n}-nord-4-unterm-gipfel`);
    await cam({ x: P.x, z: P.z, dist: 60, az: Math.PI }, -0.1); await shot(`${n}-nord-5-vom-norden-aufs-joch`);
  }
  // ---- Seilschaft: im Fels, am Grat, am Kreuz – nah und aus Spielentfernung ----
  if (want(`${n}-seil`)) {
    const ids = await ev(() => { const { Sim } = ALM, f = Sim.X.addAgent({ name: 'Korbinian', look: 'knecht', x: 6, z: 40 }); Sim.schafe.setGuide(f.id); return Sim.gaeste.spawn(3, { goal: 'gipfel', arrived: true }).map(g => g.id); });
    const fr = f => `S.guests.some(g => g.seil) && G.steig(S.guests.find(g => g.seil)).frac > ${f}`;
    if (await until(`S.guests.filter(g => g.seil).length === 3 && G.steig(S.guests.find(g => g.seil)).frac > 0.22`) < 0) fail(n + ': die Seilschaft steigt nicht ein (' + ids + ')');
    await look(24, 0.7, -0.22); await shot(`${n}-seil-1-fels-nah`); await look(45, 0.7, -0.22); await shot(`${n}-seil-1-fels-mittel`); await look(70, 0.7, -0.22); await shot(`${n}-seil-1-fels-spiel`);
    await until(fr(0.5)); await look(22, 1.2, -0.22); await shot(`${n}-seil-2-rinne-nah`); await look(60, 1.2, -0.2); await shot(`${n}-seil-2-rinne-spiel`);
    await until(fr(0.84)); for (let i = 0; i < 4; i++) { await look(20, i * Math.PI / 2 + 0.4, -0.22); await shot(`${n}-seil-3-grat-nah-${i}`, 500); }
    await look(60, 0.7 + Math.PI, 0); await shot(`${n}-seil-3-grat-spiel`); await look(60, 0.7, -0.2); await shot(`${n}-seil-3-grat-spiel-sued`);
    if (await until(`G.steig(S.guests.find(g => g.seil)).ph === 'oben'`) < 0) fail(n + ': der Gipfel wird nicht erreicht');
    await until('false', 3);
    for (let i = 0; i < 4; i++) { await look(16, i * Math.PI / 2 + 0.4, -0.1); await shot(`${n}-seil-4-kreuz-nah-${i}`, 500); }
    for (let i = 0; i < 4; i++) { await look(55, i * Math.PI / 2 + 0.4, -0.2); await shot(`${n}-seil-4-kreuz-spiel-${i}`, 500); }
    await ev(() => { ALM.Sim.schafe.setGuide(null); });
  }
  // ---- Wettersturz: oben Schneetreiben, unten Regen, Übergang ----
  if (want(`${n}-wetter`)) {
    await ev(() => ALM.Sim.berg.wettersturz({ warn: 0, dur: 900 })); await sim(90);
    if (T.highZ === null) {
      await cam({ x: -4, z: 2, dist: 60, az: 0.35 }); await shot(`${n}-wetter-1-alm`, 6000); console.log('  Alm:', JSON.stringify(await wx()));
      await cam({ x: P.x, z: P.z + 14, dist: 90, az: 0.3 }); await shot(`${n}-wetter-2-joch`, 2500);
      await cam({ x: G.x, z: G.z, dist: 60, az: azJ }, -0.2); await shot(`${n}-wetter-3-gipfel`, 2500);
    } else {
      const hoch = T.floors.find(f => f.id === 'hochleger') || { x: 0, z: T.highZ - 30 }, alm = T.floors.find(f => f.id === 'alm') || { x: 0, z: 10 };
      await cam({ x: hoch.x, z: hoch.z, dist: 70, az: 0.4 }); await shot(`${n}-wetter-1-oben`, 6000); const o = await wx(); console.log('  oben:', JSON.stringify(o));
      await cam({ x: P.x, z: P.z + 14, dist: 80, az: 0.3 }); await shot(`${n}-wetter-1-oben-joch`, 2500);
      await cam({ x: alm.x, z: alm.z, dist: 70, az: 0.4 }); await shot(`${n}-wetter-2-unten`, 6000); const u = await wx(); console.log('  unten:', JSON.stringify(u));
      // Übergang: Ziel an der Stufe, Blick bergwärts – unten Regen, darüber Schneetreiben im Nebel
      await cam({ x: -6, z: T.highZ + 26, dist: 75, az: 0.2 }, -0.2); await shot(`${n}-wetter-3-uebergang-von-unten`, 6000); console.log('  Übergang (von unten):', JSON.stringify(await wx()));
      await cam({ x: -6, z: T.highZ + 4, dist: 110, az: 0.2 }, -0.1); await shot(`${n}-wetter-3-uebergang-stufe`, 6000); console.log('  Übergang (Stufe):', JSON.stringify(await wx()));
      await cam({ x: -6, z: T.highZ - 6, dist: 60, az: Math.PI + 0.3 }, -0.2); await shot(`${n}-wetter-3-uebergang-talwaerts`, 6000); console.log('  Übergang (talwärts):', JSON.stringify(await wx()));
      await cam({ x: 0, z: -40, dist: 63 + T.R, az: 0 }, 0.3); await shot(`${n}-wetter-4-totale`, 6000); console.log('  Totale:', JSON.stringify(await wx()));
      // Schwenk über die Stufe: Nebel und Schneetreiben dürfen von Schritt zu Schritt nicht springen (je 0,25 s Echtzeit, 4 m Weg)
      await cam({ x: -6, z: T.highZ + 40, dist: 60, az: 0.4 }); await page.waitForTimeout(5000); let last = await wx(), jump = 0; const log = [];
      for (let z = T.highZ + 40; z >= T.highZ - 30; z -= 4) { await ev(([z]) => ALM.Gfx.Cam.set({ x: -6, z }, true), [z]); await page.waitForTimeout(250); const w = await wx(); jump = Math.max(jump, Math.abs(w.nebel - last.nebel), Math.abs(w.treiben - last.treiben)); last = w; log.push(`${z}:${w.nebel}/${w.treiben}`); if (z === T.highZ + 12) await shot(`${n}-wetter-5-schwenk-mitte`, 0); }
      console.log('  Schwenk (z:Nebel/Treiben):', log.join(' '), '· größter Sprung', jump.toFixed(2));
      if (u.regen !== null) {   // nur mit der überarbeiteten Darstellung prüfbar
        if (jump > 0.3) fail(n + ': Nebel/Schneetreiben springen beim Schwenk über die Stufe (' + jump.toFixed(2) + ')');
        if (o.regen > 0.15 || o.treiben < 0.6) fail(n + ': oben Regen statt Schneetreiben ' + JSON.stringify(o));
        if (u.regen < 0.4 || u.treiben > 0.15) fail(n + ': unten Schneetreiben statt Regen ' + JSON.stringify(u));
      }
    }
    await ev(() => { ALM.Sim.berg.endStorm(); ALM.Sim.berg.setSnow(0); ALM.Sim.setWeather('clear', 99999); });
  }
}
console.log(errors ? `${errors} Fehler` : 'Darstellung Berg: alles in Ordnung');
await browser.close();
process.exit(errors ? 1 : 0);
