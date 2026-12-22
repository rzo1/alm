// Sichtprüfung der Landschaft „Hochgebirge“ im Browser: node tools/probe-hochgebirge.mjs <ausgabeordner> [qualität] [perf]
// Startet das Endlosspiel im Hochgebirge über den Dialog (Zeile „Landschaft“), macht Bilder von Hochalm, See, Gletscher, Spalten, Joch
// und Gipfel, spielt Sturz und Bergung, Wegsicherung, Wettersturz (Nebel, Schneetreiben, Neuschnee), den Klettersteig (ohne Drahtseil und
// ohne Bergzeug kommt kein Träger hinauf; Bau über das Fenster; Bilder des Anstiegs in Kehren) und das Gipfelkreuz bis zur Weihe (Gipfel aus
// mehreren Blickwinkeln, Träger im Fels) durch, baut auf der Alm-Landschaft ein Gipfelkreuz, wechselt mehrfach zwischen Alm und Hochgebirge (Grafikspeicher darf nicht
// wachsen) und lädt einen Hochgebirgs-Stand. Mit „perf“ wird die Bildrate auf low und medium gemessen – neben der Alm-Karte „mittel“
// als Vergleich. Jeder Konsolenfehler ist ein Fehlschlag (Exit-Code 1).
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out = '.', q = 'high', mode = ''] = process.argv.slice(2);
const perf = mode === 'perf';
const args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
if (perf) args.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(20000); blaettern(page);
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
const start = async (map, viaDialog) => {
  const land = map.land || 'alm', size = map.size;
  if (viaDialog) {
    await ev(() => ALM.Game.startMenu()); await page.waitForFunction(() => ALM.Game.state === 'menu'); await page.waitForTimeout(900);
    await page.click('[data-m="endless"]'); await page.waitForTimeout(300);
    await page.click(`[data-land="${land}"]`); await page.waitForTimeout(200); await page.screenshot({ path: `${out}/dialog-${land}.png` });
    if (land === 'hochgebirge' && await page.$('[data-map="klein"]')) fail('Dialog bietet „klein“ fürs Hochgebirge an');
    await page.click(`[data-map="${size}"]`); await page.click('[data-s="sommer"]'); await page.click('[data-x="go"]');
  } else await ev(map => ALM.Game.startMission('endlos', { season: 'sommer', map }), map);
  await page.waitForFunction(([size, land]) => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless' && ALM.Sim.S.map.size === size && ALM.Sim.S.map.land === land && ALM.Terrain.map.land === land, [size, land]);
  await page.waitForTimeout(900); await quiet();
};
const measure = () => ev(() => new Promise(res => { let n = 0, worst = 0, lt = performance.now(); const t0 = lt; const f = () => { const t = performance.now(); worst = Math.max(worst, t - lt); lt = t; n++; if (t - t0 > 3000) res({ fps: n / 3, worst }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
const gpu = () => ev(() => { const gl = document.getElementById('view').getContext('webgl2'); ALM.Gfx.render(); gl.finish(); const t0 = performance.now(); for (let i = 0; i < 60; i++) ALM.Gfx.render(); gl.finish(); return (performance.now() - t0) / 60; });
const HG = { size: 'mittel', land: 'hochgebirge' };

// ---- Landschaft ----
await start(HG, true);
const T = await ev(() => { const T = ALM.Terrain, W = ALM.World; return { R: T.PLAY_R, pass: T.pass, summit: T.summit, lake: T.lakes[0], crev: T.crevasses, G: { zG: T.glacier.zG, zP: T.glacier.zP, gx: T.streamX(T.glacier.zG) }, route: T.route('pass'), spots: T.spots, baeume: W.playTreeCount, felsen: W.rocks.length, gfx: ALM.Gfx.info() }; });
console.log('Hochgebirge:', JSON.stringify({ R: T.R, pass: T.pass, gipfel: T.summit, baeume: T.baeume, felsen: T.felsen, gfx: T.gfx }));
await ui(false);
await cam({ x: 0, z: -20, dist: 63 + T.R, az: 0 }, 0.3); await shot('hg-1-uebersicht', 2500);
await cam({ x: 0, z: -30, dist: 63 + T.R, az: 2.6 }, -0.1); await shot('hg-2-schraeg');
await cam({ x: -4, z: 2, dist: 62, az: 0.35 }); await shot('hg-3-hochalm');
await cam({ x: T.G.gx - 6, z: T.G.zG + 6, dist: 46, az: 0.2 }); await shot('hg-4-gletschertor');
await cam({ x: T.crev[2].x - 10, z: T.crev[2].z, dist: 44, az: 0.5 }, 0.15); await shot('hg-5-spalten');
await cam({ x: T.pass.x, z: T.pass.z + 16, dist: 50, az: 0.1 }, -0.1); await shot('hg-6-joch');
await cam({ x: T.lake.x + 10, z: T.lake.z, dist: 52, az: -0.5 }); await shot('hg-7-see');
await cam({ x: T.route[6][0], z: T.route[6][1], dist: 30, az: 0.9 }); await shot('hg-8-steig');
await cam({ x: 0, z: -60, dist: 150, az: 3.14 }, -0.25); await shot('hg-9-blick-zum-tal');
await ui(true);
if (perf) {
  const run = async (label, R) => { for (const ql of ['low', 'medium']) { await ev(q => ALM.Gfx.setQuality(q), ql);
    for (const [n, o] of [['mittel', { x: 10, z: -10, dist: 48, az: 0.55 }], ['weit', { x: 6, z: -8, dist: 95, az: 0.4 }], ['totale', { x: 0, z: 0, dist: 63 + R, az: 0.4 }], ['gletscher', { x: 20, z: -90, dist: 70, az: 0.3 }]]) {
      await cam(o); await page.waitForTimeout(2000);
      const r = await measure(), g = await gpu(), gi = await ev(() => ALM.Gfx.info());
      console.log('  perf', label.padEnd(12), ql.padEnd(6), n.padEnd(9), 'fps', r.fps.toFixed(1).padStart(6), 'längster Frame', r.worst.toFixed(0).padStart(3) + 'ms', 'GPU', g.toFixed(2) + ' ms/Bild', JSON.stringify(gi));
    } } await ev(q => ALM.Gfx.setQuality(q), q); };
  await run('hochgebirge', T.R);
  await ev(() => ALM.Sim.berg.wettersturz({ warn: 0, dur: 600 })); await sim(40); await page.waitForTimeout(4000); await run('wettersturz', T.R); await ev(() => { ALM.Sim.berg.endStorm(); ALM.Sim.berg.setSnow(0); });
  await start({ size: 'mittel' }); await run('alm mittel', T.R); await start(HG);
}

// ---- Sturz in die Spalte und Bergung ----
const fall = await ev(() => { const { Sim, Terrain: T } = ALM, S = Sim.S, c = T.crevasses[0], a = S.agents.find(q => q.base === 'knecht') || S.agents[1];
  a.x = c.x; a.z = c.z; a.plan = [Sim.X.wait(400)]; Sim.berg.autoRescue(false);
  for (let i = 0; i < 20 * 300 && !Sim.berg.falls().length; i++) Sim.update(1 / 20);
  return { n: Sim.berg.falls().length, name: a.name, x: a.x, z: a.z }; });
console.log('  Sturz:', JSON.stringify(fall)); if (!fall.n) fail('kein Sturz in der Spaltenzone');
await cam({ x: fall.x, z: fall.z, dist: 26, az: 0.6 }); await ev(() => ALM.BergView.open('')); await shot('hg-10-sturz');
if ((await ev(() => ALM.BergView.info().falls)) < 1) fail('Notsignal über dem Verunglückten fehlt');
await page.click('[data-berg^="rescue:"]'); await sim(8); await shot('hg-11-bergung', 600);
const saved = await ev(() => { const { Sim } = ALM; for (let i = 0; i < 20 * 400 && Sim.berg.falls().length; i++) Sim.update(1 / 20); Sim.berg.autoRescue(true); return { offen: Sim.berg.falls().length, gerettet: Sim.stat('berg.gerettet') }; });
console.log('  Bergung:', JSON.stringify(saved)); if (saved.gerettet !== 1) fail('Bergung über den Knopf hat nicht gerettet');

// ---- Wegsicherung über das Fenster ----
await ev(() => ALM.BergView.open('bruch')); await page.waitForTimeout(300);
await shot('hg-12-abschnitt', 400);
await page.click('[data-berg="sec:bruch:steg"]'); await page.waitForTimeout(200);
const sec = await ev(() => { const { Sim } = ALM; Sim.berg.secure('bruch', 'stangen'); Sim.S.frozenClock = true;
  for (let i = 0; i < 20 * 1500 && !(Sim.berg.segments().find(s => s.id === 'bruch').arten.steg === 1); i++) Sim.update(1 / 20);
  for (const [id, art] of [['bruch', 'stangen'], ['joch', 'seil'], ['firn', 'verbau'], ['zunge', 'biwak'], ['vorfeld', 'stangen']]) { Sim.berg.secure(id, art); for (let i = 0; i < 20 * 2500 && Sim.berg.segments().find(s => s.id === id).job; i++) Sim.update(1 / 20); }
  return Sim.berg.segments().map(s => `${s.id}:${Math.round(s.sicher * 100)}%`).join(' '); });
console.log('  Sicherungen:', sec); if (!/bruch:8\d%/.test(sec)) fail('Sicherung des Spaltenbruchs nicht fertig: ' + sec);
await ui(false);
const mid = await ev(() => ALM.Sim.berg.segments().map(s => s.mitte));
await cam({ x: mid[2][0], z: mid[2][1], dist: 24, az: 0.7 }); await shot('hg-13-steg');
await cam({ x: mid[1][0], z: mid[1][1], dist: 24, az: 0.4 }); await shot('hg-13-biwak');
await cam({ x: mid[4][0], z: mid[4][1], dist: 26, az: -0.4 }); await shot('hg-13-seil');
await ui(true);

// ---- Wettersturz ----
await ev(() => { const { Sim } = ALM; Sim.berg.wettersturz({ warn: 25, dur: 500 }); });
await cam({ x: 0, z: -40, dist: 120, az: 0 }, -0.2); await sim(10); await shot('hg-14-wolkenbank', 3500);
await sim(60); await cam({ x: -4, z: 2, dist: 60, az: 0.35 }); await shot('hg-15-wettersturz', 5000);
const ws = await ev(() => { const { Sim } = ALM, v = ALM.BergView.info(); return { wetter: Sim.S.weather.type, pass: Sim.berg.passOpen(), schnee: +Sim.berg.snow().toFixed(2), nebel: +v.fog.toFixed(2), treiben: +v.snowing.toFixed(2) }; });
console.log('  Wettersturz:', JSON.stringify(ws)); if (ws.wetter !== 'wettersturz' || ws.pass || ws.nebel < 0.5 || ws.treiben < 0.5) fail('Wettersturz ohne Nebel/Schneetreiben oder Pass offen');
await cam({ x: 20, z: -90, dist: 70, az: 0.3 }); await sim(120); await shot('hg-16-neuschnee-gletscher', 3000);
await ev(() => ALM.Sim.berg.endStorm()); await cam({ x: -4, z: 2, dist: 80, az: 0.35 }); await shot('hg-17-nach-dem-sturm', 6000);
await ev(() => ALM.Sim.berg.setSnow(0));

// ---- Gipfel und Klettersteig: der Eiskogel ist ein eigener Berg; ohne Drahtseil und ohne Bergzeug kommt kein Träger hinauf ----
const gip = await ev(() => { const T = ALM.Terrain, G = T.summit, P = T.pass, R = T.routes.gipfel; let top = -1e9;
  for (let x = G.x - 300; x <= G.x + 300; x += 5) for (let z = G.z - 300; z <= G.z + 300; z += 5) { const d = Math.hypot(x - G.x, z - G.z); if (d > 8 && d <= 300) top = Math.max(top, T.raw(x, z)); }
  return { hoehe: Math.round(G.y), joch: Math.round(T.h(P.x, P.z)), abstand: Math.round(Math.hypot(G.x - P.x, G.z - P.z)), umgebung: Math.round(top), steil: R.segs.filter(s => s.steil).map(s => s.id + ' ' + s.steil).join(', '), punkte: R.pts.length - R.n0 }; });
console.log('  Gipfel:', JSON.stringify(gip)); if (gip.abstand < 120 || gip.umgebung >= gip.hoehe || gip.hoehe < gip.joch + 140) fail('der Eiskogel ist kein eigenständiger, höchster Gipfel');
await ev(() => { ALM.Sim.berg.setSnow(0); ALM.GfxWorld.WU.uFresh.value = 0; });   // der Neuschnee des Wettersturzes ist getaut (sonst ist alles weiß in weiß)
await ui(false);
await cam({ x: T.summit.x, z: T.summit.z, dist: 100, az: Math.atan2(T.summit.x, T.summit.z) }); await shot('hg-g1-gipfel-von-jenseits', 2000);
await cam({ x: T.summit.x, z: T.summit.z, dist: 85, az: 1.9 }, -0.3); await shot('hg-g2-gipfel-schraeg');
await cam({ x: -20, z: -90, dist: 213, az: 2.3 }, -0.3); await shot('hg-g3-anstieg-von-nordost');
await cam({ x: (T.summit.x + T.pass.x) / 2, z: (T.summit.z + T.pass.z) / 2, dist: 200, az: 0 }, 0.3); await shot('hg-g4-anstieg-von-oben');
await ui(true);
await ev(() => ALM.BergView.open('')); await shot('hg-g5-fenster-gesperrt', 500);
if (!(await page.$('text=Klettersteig gesperrt'))) fail('das Fenster nennt die Sperre nicht');
await page.click('[data-berg="kreuz"]'); await page.waitForTimeout(200);
const zu = await ev(() => { const { Sim, Terrain: T } = ALM, S = Sim.S; S.frozenClock = true; let far = 0;
  for (let i = 0; i < 20 * 700; i++) { Sim.update(1 / 20); for (const a of S.agents) far = Math.max(far, T.pass.z - a.z); }
  return { st: Sim.berg.kreuz().st, balken: Sim.berg.kreuz().balken, weit: +far.toFixed(1), offen: Sim.berg.offen('gipfel'), sperre: Sim.berg.sperre() }; });
console.log('  ohne Klettersteig:', JSON.stringify(zu)); if (zu.st !== 2 || zu.balken || zu.weit > 6 || zu.offen) fail('ohne Drahtseil ist jemand über das Joch hinausgekommen (oder das Kreuz wurde nicht gezimmert)');
// die Felsstufe über das Fenster sichern, den Grat hinterher (vorher ist der Knopf gesperrt)
await ev(() => ALM.BergView.open('grat')); await page.waitForTimeout(200);
if (!(await page.$('[data-berg="sec:grat:seil"][disabled]'))) fail('der Grat ließe sich vor der Felsstufe sichern');
await ev(() => ALM.BergView.open('wand')); await shot('hg-g6-fenster-felsstufe', 400); await page.click('[data-berg="sec:wand:seil"]'); await page.waitForTimeout(200);
const bau = await ev(() => { const { Sim, Terrain: T } = ALM, S = Sim.S; let c = null;
  for (let i = 0; i < 20 * 900 && !c; i++) { Sim.update(1 / 20); c = S.agents.find(a => a.duty && a.duty.k === 'steigbau' && a.anim === 'work' && !T.inPlay(a.x, a.z)); }
  return c ? { x: c.x, z: c.z, zeug: c.zeug, stand: Sim.berg.zeug() } : null; });
console.log('  Bautrupp in der Felsstufe:', JSON.stringify(bau)); if (!bau || !bau.zeug) fail('kein Bautrupp mit Bergzeug in der Felsstufe');
if (bau) { await ui(false); await cam({ x: bau.x, z: bau.z, dist: 30, az: 1.4 }, -0.1); await shot('hg-g7-bautrupp-felsstufe'); await ui(true); }
const ks = await ev(() => { const { Sim } = ALM; const done = id => Sim.berg.segments().find(s => s.id === id).arten.seil === 1;
  for (let i = 0; i < 20 * 3000 && !done('wand'); i++) Sim.update(1 / 20);
  const r = Sim.berg.secure('grat', 'seil'); for (let i = 0; i < 20 * 4000 && !done('grat'); i++) Sim.update(1 / 20);
  Sim.berg.secure('rinne', 'stangen'); for (let i = 0; i < 20 * 2000 && Sim.berg.segments().find(s => s.id === 'rinne').job; i++) Sim.update(1 / 20);
  return { grat: r.ok, offen: Sim.berg.offen('gipfel'), ersch: Sim.berg.erschlossen().find(e => e.id === 'gipfel').zustand }; });
console.log('  Klettersteig:', JSON.stringify(ks)); if (!ks.grat || !ks.offen) fail('Klettersteig nicht fertig');
await ui(false);
await cam({ x: T.pass.x - 26, z: T.pass.z - 16, dist: 60, az: 1.3 }, -0.15); await shot('hg-g8-klettersteig-felsstufe', 2000);
await cam({ x: T.summit.x + 30, z: T.summit.z, dist: 70, az: 2.6 }, -0.1); await shot('hg-g9-klettersteig-grat');
await ui(true);

// ---- Gipfelkreuz ----
await ev(() => ALM.BergView.open('')); await page.waitForTimeout(200);
const kz = await ev(() => { const { Sim, Terrain: T } = ALM, S = Sim.S; S.frozenClock = true;
  for (let i = 0; i < 20 * 6000 && Sim.berg.kreuz().st < 2; i++) Sim.update(1 / 20);
  let c = null; for (let i = 0; i < 20 * 900 && !c; i++) { Sim.update(1 / 20); c = S.agents.find(a => a.duty && a.duty.k === 'kreuz' && a.duty.load && !T.inPlay(a.x, a.z) && a.z < T.pass.z - 14); }
  return { st: Sim.berg.kreuz().st, traeger: c ? [c.x, c.z] : null, zeug: Sim.berg.zeug(), neben: c ? Math.min(...T.routes.gipfel.pts.map(p => Math.hypot(p[0] - c.x, p[1] - c.z))) : 0 }; });
console.log('  Kreuz, Träger im Klettersteig:', JSON.stringify(kz));
if (kz.traeger) { await ui(false); await cam({ x: kz.traeger[0], z: kz.traeger[1], dist: 26, az: 1.2 }, -0.1); await shot('hg-18-traeger'); await cam({ x: kz.traeger[0], z: kz.traeger[1], dist: 70, az: 0.4 }); await shot('hg-18-traeger-weit'); await ui(true); } else fail('kein Träger mit Balken im Klettersteig');
if (!kz.zeug.unterwegs) fail('die Träger haben kein Bergzeug ausgeliehen');
const save = await ev(() => ALM.Sim.serialize());
const kz2 = await ev(() => { const { Sim } = ALM; for (let i = 0; i < 20 * 9000 && Sim.berg.kreuz().st < 4; i++) Sim.update(1 / 20); return Sim.berg.kreuz(); });
await page.waitForTimeout(500); await ev(() => ALM.BergView.open('')); await page.click('[data-berg="weihe"]');
await ui(false); await cam({ x: T.summit.x, z: T.summit.z, dist: 100, az: Math.atan2(T.summit.x, T.summit.z) }); await shot('hg-19-gipfelkreuz', 2500);
await cam({ x: T.summit.x, z: T.summit.z, dist: 60, az: 0.95 }, -0.2); await shot('hg-19-gipfelkreuz-schraeg');
await cam({ x: T.summit.x, z: T.summit.z, dist: 120, az: 3.3 }, 0.3); await shot('hg-19-gipfelkreuz-von-oben');
await cam({ x: -20, z: -90, dist: 213, az: 2.3 }, -0.3); await shot('hg-20-kreuz-ueber-dem-gletscher');
await ev(() => { ALM.Sim.S.clock = 23.5; }); await shot('hg-21-kreuz-nachts', 3500); await ev(() => { ALM.Sim.S.clock = 11; });
await ui(true);
const kz3 = await ev(() => ({ k: ALM.Sim.berg.kreuz(), glaube: (() => { for (let i = 0; i < 20 * 60; i++) ALM.Sim.update(1 / 20); return Math.round(ALM.Sim.S.needs.faith); })() }));
console.log('  Kreuz:', JSON.stringify(kz2.stage), '→', kz3.k.stage, 'Glaube', kz3.glaube); if (kz3.k.st !== 5 || kz3.glaube < 90) fail('Gipfelkreuz nicht geweiht oder ohne Wirkung');
await ev(() => { ALM.Sim.berg.kreuzHit(0.7); }); await ev(() => ALM.BergView.open('')); await shot('hg-22-kreuz-blitz', 800);

// ---- Almanach ----
await ev(() => ALM.Almanach.open('hochgebirge')); await shot('hg-23-almanach', 600); await ev(() => ALM.UI.closeModal());

// ---- Laden mitten im Hinauftragen; Alm-Landschaft mit Gipfelkreuz; Wechsel der Landschaft ----
const mem = []; const snap = async l => { await page.waitForTimeout(700); const i = await ev(() => ALM.Gfx.info()); mem.push([l, i.geo, i.tex]); };
await start({ size: 'klein' });
const back = await ev(json => { ALM.Sim.load(json); const S = ALM.Sim.S; return { land: ALM.Terrain.map.land, st: ALM.Sim.berg.kreuz().st, traeger: S.agents.filter(a => a.duty && a.duty.k === 'kreuz').length, seg: Object.keys(S.berg.seg).length }; }, save);
console.log('  geladen:', JSON.stringify(back)); if (back.land !== 'hochgebirge' || back.st !== 2 || !back.traeger) fail('Laden stellt Hochgebirge/Kreuzbau nicht wieder her');
await ui(false); await cam({ x: 0, z: -20, dist: 63 + T.R, az: 0.3 }, 0.3); await shot('hg-24-geladen', 2500); await ui(true);
await start({ size: 'klein' });
const almK = await ev(() => { const { Sim, Terrain: T } = ALM; Sim.S.frozenClock = true;
  for (const s of Sim.berg.segments()) if (s.klettern) { Sim.berg.secure(s.id, 'seil'); for (let i = 0; i < 20 * 4000 && Sim.berg.segments().find(q => q.id === s.id).job; i++) Sim.update(1 / 20); }   // Schrofen und Grat: Klettersteig
  const r = Sim.berg.kreuzStart(); for (let i = 0; i < 20 * 20000 && Sim.berg.kreuz().st < 4; i++) Sim.update(1 / 20); Sim.berg.kreuzWeihe(); return { ok: r.ok, k: Sim.berg.kreuz(), pass: T.pass, eis: T.ice(0, -80), seg: Sim.berg.segments().length }; });
console.log('  Alm:', JSON.stringify(almK)); if (almK.k.st !== 5 || almK.pass || almK.eis) fail('Gipfelkreuz auf der Alm nicht fertig (oder Leerwerte falsch)');
await ui(false); { const k = 96 / Math.hypot(almK.k.x, almK.k.z); await cam({ x: almK.k.x * k, z: almK.k.z * k, dist: 160, az: -0.5 }); await shot('alm-1-gipfelkreuz', 2500); await cam({ x: almK.k.x * k, z: almK.k.z * k, dist: 70, az: 0.4 }); await shot('alm-1-gipfelkreuz-nah', 1500); } await ui(true);
mem.length = 0;
for (const m of [{ size: 'mittel' }, { size: 'mittel' }, { size: 'mittel' }, HG, { size: 'mittel' }, HG, { size: 'klein' }, HG, { size: 'mittel' }, HG]) { await start(m); await snap(m.land ? 'hg' : m.size); }
console.log('  Grafikspeicher (Karte/Geometrien/Texturen):', mem.map(m => m.join('/')).join('  '));
{
  const same = (mem[2][1] - mem[0][1]) / 2, cross = (mem[8][1] - mem[2][1]) / 6, hgD = mem[9][1] - mem[3][1] - 6 * Math.max(0, same), texD = mem[8][2] - mem[2][2], texH = mem[9][2] - mem[3][2];
  console.log(`  je Neustart ohne Wechsel: ${same.toFixed(1)} Geometrien, mit Wechsel der Landschaft: ${cross.toFixed(1)}; Hochgebirge→…→Hochgebirge bereinigt: ${hgD.toFixed(0)}; Texturen: Alm ${texD >= 0 ? '+' : ''}${texD}, Hochgebirge ${texH >= 0 ? '+' : ''}${texH}`);
  if (cross > Math.max(0, same) + 4 || hgD > 12 || texD > 4 || texH > 4) fail('Grafikspeicher wächst beim Wechsel der Landschaft');   // Texturen werden zum Teil erst nach dem ersten Bild geladen: die Zahl schwankt um bis zu drei, ein Leck läge über neun Wechsel deutlich höher
}
await start({ size: 'mittel' }); await ui(false); await cam({ x: 0, z: 0, dist: 213, az: 0 }, 0.3); await shot('alm-2-nach-wechsel', 2500); await ui(true);
const rest = await ev(() => ({ eis: ALM.Terrain.ice(20, -100), nebel: ALM.GfxCore.env.fog, neuschnee: ALM.GfxWorld.WU.uFresh.value, land: ALM.GfxWorld.WU.uLand.value }));
if (rest.eis || rest.nebel || rest.neuschnee || rest.land) fail('Reste des Hochgebirges auf der Alm: ' + JSON.stringify(rest));
await start(HG); await ev(() => ALM.Game.startMenu()); await page.waitForFunction(() => ALM.Game.state === 'menu' && ALM.Terrain.map.land === 'alm' && ALM.Terrain.map.size === 'klein'); await shot('menue-nach-hochgebirge', 2000);
console.log(errors ? `FEHLER/WARNUNGEN: ${errors}` : 'Konsole sauber');
await browser.close();
process.exit(errors ? 1 : 0);
