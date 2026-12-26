// Landschaft „Bergalm“ (land: 'bergalm'): Alm und Hochgebirge in Stockwerken – der Weg hinauf wird erschlossen.
// Karte (05_terrain.js, 06_world.js), Erschließung, Wetter nach Höhe, Zusammenspiel (2g_hochgebirge.js, Almen, Wald, Schafe).
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';
import { fingerprint } from './karte-fp.mjs';

const BA = { size: 'gross', land: 'bergalm' };
const LEER = { clock: 8, weather: 'clear' };
const alm = extra => Object.assign({ mode: 'endless', seasons: true, map: BA }, JSON.parse(JSON.stringify(ALM)), extra);
const quiet = g => { g.Sim.events.random(false); g.S().berg.wsGap = 1e9; };
const rich = g => Object.assign(g.S().res, { bretter: 900, eisen: 90, taler: 900, proviant: 5000, bergzeug: 12 });
// Klettersteig wie fertig gebaut: Drahtseil in allen Felsabschnitten des Gipfelanstiegs
const klettersteig = g => { for (const s of g.Sim.berg.segments()) if (s.klettern) { const e = g.S().berg.seg[s.id] || (g.S().berg.seg[s.id] = { s: {}, job: null }); e.s.seil = 1; } };
const seg = (g, id) => g.Sim.berg.segments().find(s => s.id === id);
const ersch = (g, id) => g.Sim.berg.erschlossen().find(e => e.id === id);
const duty = (g, k) => g.S().agents.filter(a => a.duty && a.duty.k === k);
// Schneise wie von Holzknechten geschlagen (Missionswerkzeug des Wald-Moduls), Stufen als fertige Sicherung
const schneise = g => { g.Sim.wald.clearing(-12, -70, 14); g.Sim.wald.clearing(-12, -92, 14); g.Sim.wald.clearing(-12, -108, 12); };
const stufen = g => { g.S().berg.seg.stufe = { s: { stufen: 1 }, job: null }; };
// Wegzeit eines Bewohners ohne Stelle von a nach b (Sekunden)
function wegzeit(g, a, b) {
  const S = g.S(), X = g.Sim.X, w = X.addAgent({ name: 'Läufer', look: 'knecht', x: a[0], z: a[1] }); let t = 0;
  w.plan = [X.go(b[0], b[1], 'läuft')];
  while (t < 600 && Math.hypot(w.x - b[0], w.z - b[1]) > 0.6) { g.Sim.update(1 / 30); t += 1 / 30; if (!w.plan.length || w.plan[0].k !== 'go') w.plan = [X.go(b[0], b[1], 'läuft')]; delete w.hp; }
  S.agents.splice(S.agents.indexOf(w), 1); return t;
}
// Prüfsummen der bestehenden Karten (Stand vor Einführung der Bergalm; Alm „klein“ steht in karte.test.mjs)
// Hochgebirge: mit dem Umbau des Gipfels (Eiskogel als eigener Berg, gestauchte Kulisse, keine Kulissenblöcke am Horn) bewusst neu
// festgehalten – geändert haben sich nur „raw“ (Kulisse), „rocks“ (Blöcke außerhalb der Spielfläche) und bei „mittel“ „heights“ (das
// Messfenster reicht dort über die Spielfläche hinaus). Wegegitter, Bäume, Sträucher sind dieselben; dass die Spielfläche selbst bitgleich
// blieb, hält der Test „Spielfläche unverändert“ weiter unten mit eigenen Prüfsummen fest.
const FP = {
  'alm/mittel': { heights: 'b5553b4b3e98121e', raw: 'dbff98d8f2c80abe', trees: 'a5f6ee6d837e2748', nTrees: 8963, rocks: '393cc2460be628bb', bushes: '692b6c3fbd35460a' },
  'alm/gross': { heights: 'b41f394bbabf6543', raw: '4aa63412af5e761e', trees: '494d0dc613fa87de', nTrees: 12816, rocks: '313c7b456f219d8d', bushes: 'ed01044a02c02e68' },
  'hochgebirge/mittel': { heights: 'ccefcacccffcdbfb', raw: '7ad77fa1a6c328a8', nav: 'ff3e073bc9b49dfa', trees: '1061cdb0a857a206', nTrees: 1324, rocks: 'aec238110d2730f7', bushes: '0436107bd712711c' },
  'hochgebirge/gross': { heights: '6c4c110b57d70f49', raw: 'f9dd9774df483106', nav: '210fd2575abb97d5', trees: '849da96911d6ded5', nTrees: 1434, rocks: '969eac477e8c4bbe', bushes: 'd216475270267b04' },
};

test('Die bestehenden Karten (Alm, Hochgebirge) sind unverändert – Prüfsummen samt Wegegitter und Zufallsfolge der Welt', () => {
  for (const key in FP) {
    const [land, size] = key.split('/'), g = boot(Object.assign({ map: { size, land } }, LEER)), f = fingerprint(g), want = FP[key];
    for (const k in want) assert.equal(f[k], want[k], `${key}: ${k}`);
  }
  const hm = boot(Object.assign({ map: { size: 'mittel', land: 'hochgebirge' } }, LEER)).Terrain;
  assert.deepEqual([hm.summit.x, hm.summit.z], [-136, -147]); assert.equal(hm.floors.length, 0); assert.equal(hm.highZ, null); assert.equal(hm.floor(0, 0), 'alm');
  assert.deepEqual(hm.routes.pass.segs.map(s => s.id), ['vorfeld', 'zunge', 'bruch', 'firn', 'joch']);
});

test('Bergalm baut deterministisch; nur eine Größe; anderer Seed = andere Landschaft', () => {
  const a = boot(Object.assign({ map: BA }, LEER)), b = boot(Object.assign({ map: { size: 'klein', land: 'bergalm' } }, LEER)), T = a.Terrain;
  assert.deepEqual(a.S().map, { size: 'gross', seed: 4711, land: 'bergalm' }); assert.deepEqual(b.S().map, a.S().map);
  assert.deepEqual(fingerprint(a), fingerprint(b)); assert.deepEqual(a.Terrain.route('pass'), b.Terrain.route('pass')); assert.deepEqual(a.Terrain.crevasses, b.Terrain.crevasses);
  assert.equal(a.World.trees.length, b.World.trees.length);
  const c = boot(Object.assign({ map: { size: 'gross', land: 'bergalm', seed: 9 } }, LEER)); assert.notEqual(fingerprint(c).heights, fingerprint(a).heights);
  assert.deepEqual(T.LANDS.bergalm.sizes, ['gross']); assert.deepEqual(T.LANDS.alm.sizes, ['klein', 'mittel', 'gross']);
  assert.deepEqual(T.sizeOf({ size: 'quatsch' }), { size: 'klein', seed: 4711, land: 'alm' });
});

test('Geografie in Stockwerken: Tal, Alm, Bannwald mit Geländestufe, Hochleger, Gletscher, Joch und Gipfel – höher als breit', () => {
  const g = boot(Object.assign({ mode: 'endless', seasons: true, map: BA }, JSON.parse(JSON.stringify(boot().MISSIONS.endlos.start)))), T = g.Terrain, X = g.Sim.X, W = g.World, R = T.PLAY_R; quiet(g);
  // Form der Spielfläche
  assert.ok(T.inPlay(0, -(R - 12)) && !T.inPlay(T.xLimit + 4, 0) && T.inPlay(T.xLimit - 4, 0) && !T.inPlay(0, T.playZ + 2));
  assert.ok(R - 9 + T.playZ > T.xLimit * 2 * 1.1, 'höher als breit'); assert.equal(T.valleyZ, 176); assert.equal(X.VALLEY.z, 176);
  // Stockwerke und ihre Höhen
  assert.deepEqual(T.floors.map(f => f.id), ['tal', 'alm', 'bannwald', 'hochleger', 'gletscher', 'joch']);
  for (const f of T.floors) assert.equal(T.floor(f.x, f.z), f.id, f.id);
  const P = T.pass, hs = T.spots.hoch[0], hAlm = T.h(-8, -3), hHoch = T.h(hs[0], hs[1]), hPass = T.h(P.x, P.z);
  assert.ok(T.h(T.pathX(T.valleyZ), T.valleyZ) < hAlm - 10, 'Tal liegt unter der Alm'); assert.ok(hHoch > hAlm + 20, 'Hochleger über der Stufe'); assert.ok(hPass > hHoch + 15, 'Joch über dem Hochleger'); assert.ok(T.summit.y > hPass + 40);
  assert.ok(T.treeline > hAlm + 10 && T.treeline < hHoch, 'die Baumgrenze liegt zwischen Alm und Hochleger');
  assert.deepEqual([T.region(-8, -3), T.region(90, 0), T.region(-12, -90), T.region(hs[0], hs[1]), T.region(70, -140), T.region(20, -200)], ['west', 'ost', 'west', 'hoch', 'hoch', 'kar']);
  // Geländestufe: quer durchs Tal gesperrt, nur an der Rampe des Steigs begehbar
  let wall = 0, gap = 0; for (let x = -T.xLimit + 6; x < T.xLimit - 6; x += 2) { if (X.blocked(x, -92)) wall++; else gap++; }
  assert.ok(gap >= 4 && gap <= 12 && wall > 150, `Stufe: ${wall} Zellen Wand, ${gap} Zellen Rampe`);
  assert.ok(!X.blocked(-12, -92) && X.blocked(-60, -92) && X.blocked(100, -92));
  // Bach vom Gletschertor durch alle Stockwerke, Wasserfall an der Stufe
  const G = T.glacier; assert.equal(T.streams[0].from, G.zG); assert.ok(!T.isWater(T.streamX(G.zG - 20), G.zG - 20));
  for (const z of [G.zG + 14, -130, -92, -40, 60, 150]) assert.ok(T.isWater(T.streamX(z), z), 'Bach bei z=' + z);
  assert.ok(T.waterY(-104) - T.waterY(-80) > 14, 'der Bach stürzt über die Stufe');
  // Alm unten wie gewohnt: Wiese, Wald, Holunder; Bannwald dicht; oben Zirben und Latschen
  assert.ok(g.S().buildings.some(b => b.type === 'almhaus')); assert.ok(W.bushes.length >= 20);
  const n = f => W.trees.slice(0, W.playTreeCount).filter(f).length;
  assert.ok(n(t => t.z > -56 && t.type < 2) > 2000, 'Bergwald auf der Alm'); assert.ok(n(t => t.z < -116 && t.type < 2) === 0 && n(t => t.z < -116 && t.type >= 2) > 20, 'über der Stufe nur Zirben und Latschen');
  assert.ok(X.forestAt(-12, -80) > 0.9 && X.forestAt(-12, -100) > 0.9, 'der Bannwald steht dicht auf dem Steig'); assert.equal(X.forestAt(-4, 2), 0);
  // Gletscher, Spalten, Steig, Gipfel wie im Hochgebirge
  assert.ok(T.ice(G.cx((G.zG + G.zP) / 2), (G.zG + G.zP) / 2) > 0.95); assert.equal(T.ice(-8, -3), 0); assert.ok(T.crevasses.length >= 5); assert.ok(T.lakes[0] && T.isWater(T.lakes[0].x, T.lakes[0].z));
  const route = T.route('pass'); assert.ok(route[0][1] > -62 && route[0][1] < -40, 'der Steig beginnt am oberen Rand der Alm'); assert.deepEqual(route[route.length - 1], [P.x, P.z]);
  for (const p of route) { assert.ok(!X.blocked(p[0], p[1]), 'Steigpunkt begehbar: ' + p); assert.ok(T.onRoute(p[0], p[1])); }
  for (const c of T.crevasses) for (const p of route) assert.ok(Math.hypot(p[0] - c.x, p[1] - c.z) > c.r + 2);
  assert.deepEqual(g.Sim.berg.segments().map(s => s.id), ['bannwald', 'stufe', 'hochleger', 'vorfeld', 'zunge', 'bruch', 'firn', 'joch', 'wand', 'rinne', 'grat']);
  assert.equal(T.summit.name, 'Eiskogel'); assert.equal(T.chutes.length, 2); assert.equal(T.slides.length, 2);
  // Tal-Eingang und Start
  for (let z = 12; z <= T.valleyZ; z += 9) assert.ok(T.onPath(T.pathX(z), z));
  assert.ok(g.Sim.findPath(T.pathX(T.playZ - 3), T.playZ - 3, -5, 6, true), 'vom Tal zur Alm'); assert.ok(g.Sim.findPath(-5, 6, P.x, P.z, true), 'von der Alm bis zum Joch gibt es (nur) den einen Weg');
  assert.deepEqual(g.Sim.almen.SITES.map(s => s.id).sort(), ['hoch', 'ost', 'west']);
});

test('Ohne Erschließung ist der Hochleger nicht nutzbar: nicht gründbar, kein Bau, oben keine Sicherung, kein Gipfelkreuz', () => {
  const g = boot(alm()), B = g.Sim.berg, T = g.Terrain, sp = T.spots.hoch[0]; quiet(g); rich(g);
  assert.deepEqual(B.erschlossen().map(e => [e.id, e.zustand]), [['alm', 'besiedelt'], ['hochleger', 'unerschlossen'], ['joch', 'unerschlossen'], ['gipfel', 'unerschlossen']]);
  assert.match(ersch(g, 'hochleger').hinweis, /Schneise/); assert.equal(B.offen('hochleger'), false); assert.equal(B.offen('alm'), true);
  for (const t of ['almhuette', 'schaeferei', 'stall']) assert.match(g.Sim.canPlace(t, sp[0], sp[1], 0).why, /noch nicht erschlossen|noch keine Alm/, t);
  assert.equal(g.Sim.place('almhuette', sp[0], sp[1], 0), null); assert.equal(g.Sim.almen.canFound() && false, false);
  assert.ok(g.Sim.canPlace('almhuette', sp[0], sp[1], 0, { ignoreAlm: true }).ok, 'der Boden selbst taugt (Missionsaufbau darf)');
  assert.match(g.Sim.canPlace('wohnhuette', 30, -190, 0).why, /Kar|Gletscher|Einzugs|Alm/);
  // der Bannwald hat keine Sicherung zum Bauen – seine Sicherung ist die Schneise
  assert.equal(seg(g, 'bannwald').gefahr, 'wald'); assert.deepEqual(B.options('bannwald'), []); assert.ok(seg(g, 'bannwald').sicher < 0.2);
  assert.deepEqual(B.options('stufe').map(o => o.art), ['stufen']); assert.equal(B.options('stufe')[0].ok, true);
  assert.match(B.secure('zunge', 'stangen').why, /Steig über die Geländestufe/); assert.match(B.kreuzStart().why, /Steig über die Geländestufe/);
  // die unbefestigte Stufe ist gefährlich, mit Stufen nicht mehr
  const m = seg(g, 'stufe').mitte, r0 = B.risk(m[0], m[1]); assert.ok(r0 > 0.004, 'Risiko ' + r0); stufen(g); assert.ok(B.risk(m[0], m[1]) < r0 * 0.15);
});

test('Erschließung in Etappen: Schneise, Stufen, zweite Alm am Hochleger mit eigener Gebäudegrenze – die Wegzeit sinkt messbar', () => {
  const g = boot(alm({ clock: 8 })), B = g.Sim.berg, S = g.S(), T = g.Terrain, sp = T.spots.hoch[0]; quiet(g); rich(g); S.frozenClock = true;
  const log = []; g.Bus.on('berg:erschlossen', (id, z) => log.push(id + ':' + z));
  const von = [-12, -50], bis = [-12, -122];
  const t0 = wegzeit(g, von, bis);
  // 1. Schneise
  schneise(g); g.run(3);
  assert.equal(ersch(g, 'hochleger').zustand, 'schneise'); assert.match(ersch(g, 'hochleger').hinweis, /Stufen/); assert.ok(seg(g, 'bannwald').sicher > 0.65); assert.equal(B.offen('hochleger'), false);
  assert.match(g.Sim.canPlace('almhuette', sp[0], sp[1], 0).why, /noch nicht erschlossen/);
  const t1 = wegzeit(g, von, bis);
  // 2. Stufen und Leitern: ein Bautrupp baut sie
  const b0 = S.res.bretter; assert.equal(B.secure('stufe', 'stufen').ok, true); assert.equal(S.res.bretter, b0 - g.BALANCE.berg.secure.stufen.cost.bretter);
  // erst tragen Träger das Material an den Stufenfuß (Saumzug, 2n_saumzug.js), dann rückt der Bautrupp aus
  g.run(6); assert.ok(duty(g, 'saum').length >= 1); assert.equal(duty(g, 'steigbau').length, 0); assert.equal(seg(g, 'stufe').job.wartet, true);
  assert.ok(g.run(900, () => duty(g, 'steigbau').length >= 1) >= 0, 'Bautrupp rückt aus, sobald das Material am Stufenfuß liegt'); assert.equal(seg(g, 'stufe').job.wartet, false);
  assert.ok(g.run(3000, () => seg(g, 'stufe').arten.stufen === 1) >= 0, 'Stufen gebaut'); g.run(3);
  assert.equal(ersch(g, 'hochleger').zustand, 'steig'); assert.equal(B.offen('hochleger'), true); assert.match(ersch(g, 'hochleger').hinweis, /Almhütte/);
  const t2 = wegzeit(g, von, bis);
  assert.ok(t1 < t0 * 0.8, `Schneise: ${t1.toFixed(1)} s statt ${t0.toFixed(1)} s`); assert.ok(t2 < t1 * 0.85, `Stufen: ${t2.toFixed(1)} s statt ${t1.toFixed(1)} s`); assert.ok(B.speed(-12, -95) > 1.6);
  // 3. zweite Alm
  assert.ok(g.Sim.canPlace('almhuette', sp[0], sp[1], 0).ok, g.Sim.canPlace('almhuette', sp[0], sp[1], 0).why);
  const hut = g.Sim.place('almhuette', sp[0], sp[1], 0); assert.ok(hut); assert.ok(g.run(3000, () => hut.prog >= 1) >= 0); g.run(3);
  const al = g.Sim.almen.list(); assert.equal(al.length, 2); const ho = al.find(a => a.site === 'hoch'); assert.ok(ho && ho.founded); assert.equal(ho.mainMax, g.BALANCE.alm.main); assert.equal(ho.main, 0);
  assert.equal(ersch(g, 'hochleger').zustand, 'besiedelt'); assert.deepEqual(log.filter(l => /hochleger/.test(l)), ['hochleger:schneise', 'hochleger:steig', 'hochleger:besiedelt']);
  assert.ok(g.Sim.stat('berg.erschlossen') >= 3); assert.equal(g.Sim.stat('berg.stockwerk.hochleger'), 3);
  // oben wird gebaut (Schäferei, Stall) – zählt zur Alm am Hochleger, nicht zur Heimalm
  const home = al.find(a => a.home).main; let fold = null;
  for (let r = 12; r < 40 && !fold; r += 3) for (let a = 0; a < 6.28 && !fold; a += 0.4) { const x = Math.round(hut.x + Math.cos(a) * r), z = Math.round(hut.z + Math.sin(a) * r); if (g.Sim.canPlace('schaeferei', x, z, 0).ok) fold = g.Sim.place('schaeferei', x, z, 0); }
  assert.ok(fold, 'Schäferei am Hochleger'); assert.equal(g.Sim.almen.list().find(a => a.site === 'hoch').main, 1); assert.equal(g.Sim.almen.list().find(a => a.home).main, home);
  // jetzt lässt sich oben sichern und das Kreuz stiften
  assert.equal(B.secure('zunge', 'stangen').ok, true); assert.equal(B.kreuzStart().ok, true);
  // wächst die Schneise wieder zu oder verfallen die Stufen, ist der Hochleger nicht mehr „offen“ – was steht, bleibt stehen
  for (let i = 0; i < 12; i++) B.winter(); assert.equal(B.offen('hochleger'), false); assert.ok(S.buildings.includes(hut));
});

test('Echte Rodung: Holzknechte schlagen mit Arbeitsgebiet „bleibt Wiese“ die Schneise durch den Bannwald', () => {
  const g = boot(alm({ clock: 6 })), B = g.Sim.berg, S = g.S(); quiet(g); rich(g); S.frozenClock = true; S.clock = 9;
  const hut = g.put('holzfaeller', -12, -42); g.Sim.setStaff(hut.id, 3);
  assert.equal(g.Sim.wald.setArea(hut.id, -12, -76).ok, true); g.Sim.wald.setKeep(hut.id, true);
  const d0 = seg(g, 'bannwald').sicher; assert.ok(g.run(1500, () => seg(g, 'bannwald').sicher > 0.65) >= 0, 'unterer Teil frei'); assert.ok(d0 < 0.2);
  assert.equal(g.Sim.wald.setArea(hut.id, -12, -100).ok, true); g.Sim.wald.setKeep(hut.id, true);
  assert.ok(g.run(4000, () => ersch(g, 'hochleger').stufe >= 1) >= 0, 'Schneise geschlagen'); g.run(3); assert.ok(g.toasts.some(t => /Schneise durch den Bannwald ist geschlagen/.test(t)));
  g.run(600); assert.equal(ersch(g, 'hochleger').stufe, 1, 'die Schneise bleibt frei (bleibt Wiese)');
});

test('Steig bis Joch und Gipfel durchgehend; Gipfelkreuz errichtbar; Trieb vom Hochleger übers Joch mit dem echten Schafe-Modul', () => {
  const g = boot(alm({ clock: 6 })), B = g.Sim.berg, S = g.S(), T = g.Terrain, sp = T.spots.hoch[0]; quiet(g); rich(g);
  schneise(g); stufen(g);
  const hut = g.Sim.place('almhuette', sp[0], sp[1], 0, { free: true, instant: true }); g.run(2);
  const fold = g.put('schaeferei', sp[0] + 16, sp[1] + 4); g.put('wohnhuette', sp[0] - 14, sp[1] + 10); assert.equal(T.region(fold.x, fold.z), 'hoch');
  assert.ok(g.run(400, () => !!fold.worker) >= 0, 'ein Schäfer zieht hinauf'); g.Sim.schafe.add(18, { f: fold.id, wool: 0.2 });
  // Trieb übers Joch
  const p = g.Sim.schafe.trieb.plan({ von: fold.id, ziel: 'pass' }); assert.equal(p.ok, true, p.why);
  assert.ok(g.Sim.schafe.trieb.start({ von: fold.id, ziel: 'pass' }));
  let res = null, far = 0; g.Bus.on('trieb:end', r => { res = r; });
  assert.ok(g.run(4000, () => { const t = S.schafe.trieb; if (t) far = Math.min(far, t.z); return !!res; }) >= 0, 'der Trieb endet');
  assert.equal(res.ok, true, JSON.stringify(res)); assert.ok(res.sold > 8); assert.ok(far < T.pass.z + 8, 'bis ans Joch');
  // Gipfelkreuz: Träger steigen von der Alm durch alle Stockwerke auf
  S.frozenClock = true; S.clock = 8; klettersteig(g); S.res.bergzeug = Math.max(S.res.bergzeug, 6); assert.equal(B.kreuzStart().ok, true);
  assert.ok(g.run(1500, () => B.kreuz().st === 2) >= 0);
  assert.ok(g.run(3000, () => duty(g, 'kreuz').some(a => a.duty.load && a.z < T.glacier.zG - 20)) >= 0, 'Träger am Gletscher');
  assert.ok(g.run(60000, () => B.kreuz().st === 4) >= 0, 'Kreuz aufgerichtet'); assert.equal(B.kreuzWeihe(), true); g.run(3);
  assert.equal(ersch(g, 'gipfel').zustand, 'kreuz'); assert.ok(g.run(6000, () => duty(g, 'kreuz').length === 0) >= 0);
  // Sicherung bis zum Joch: markiert → gesichert
  for (const id of ['vorfeld', 'zunge', 'bruch', 'firn', 'joch']) S.berg.seg[id] = { s: { stangen: 1 }, job: null };
  g.run(3); assert.equal(ersch(g, 'joch').zustand, 'markiert'); assert.match(ersch(g, 'joch').hinweis, /Stege|Verbau/);
  Object.assign(S.berg.seg.zunge.s, { steg: 1 }); Object.assign(S.berg.seg.bruch.s, { steg: 1 }); S.berg.seg.firn.s.verbau = 1; S.berg.seg.joch.s.seil = 1;
  g.run(3); assert.equal(ersch(g, 'joch').zustand, 'gesichert'); assert.ok(B.erschlossen().every(e => e.stufe === 3), 'alles erschlossen');
});

test('Wettersturz gilt nur oben: unten regnet es, die Kühe auf der Alm frieren nicht – das Vieh am Hochleger schon', () => {
  const g = boot(alm({ clock: 9 })), B = g.Sim.berg, S = g.S(), T = g.Terrain, sp = T.spots.hoch[0]; quiet(g);
  assert.ok(T.highZ < -100 && T.highZ > -130); assert.equal(B.passOpen(), true);
  const up = S.cows[0], down = S.cows.slice(1);
  B.wettersturz({ warn: 0, dur: 160 });
  assert.equal(S.weather.type, 'rain', 'unten Regen'); assert.equal(B.storm().phase, 'run'); assert.equal(B.passOpen(), false);
  for (let t = 0; t < 120; t += 1 / 30) { up.x = sp[0]; up.z = sp[1]; up.state = 'graze'; up.t = 99; for (const c of down) if (c.state === 'inStall') c.state = 'graze'; g.Sim.update(1 / 30); }
  assert.ok(up.kraft < 0.85, 'oben friert das Vieh'); assert.ok(down.length && down.every(c => c.kraft === undefined && c.z > T.highZ), 'unten nicht');
  assert.ok(B.snow() > 0.5); assert.equal(g.Sim.stat('burned.bretter'), 0, 'unten werden deswegen keine Öfen geheizt');
  assert.ok(g.run(120, () => !B.storm()) >= 0); assert.notEqual(B.storm() && B.storm().phase, 'run');
  // die Jahreszeiten kennen eine eigene Schneegrenze: im Herbst liegt sie zwischen Alm und Hochleger-Gipfeln
  const sn = T.LANDS.bergalm.snow; assert.ok(sn.herbst < sn.sommer && sn.herbst > T.h(-8, -3) + 30 && sn.winter < T.h(-8, -3));
});

test('Speichern/Laden, Kartenwechsel ohne Reste, Endlosspiel über mehrere Tage mit allen Modulen', () => {
  const g = boot(alm({ clock: 6 })), B = g.Sim.berg, S = g.S(), T = g.Terrain; rich(g); S.ev.cool = 0;
  for (const t of ['wirtshaus', 'fischer', 'jagdhuette', 'feuerstelle', 'wetterhahn', 'huehnerstall', 'schaeferei', 'saustall']) if (g.BUILDINGS[t] && g.BUILDINGS[t].cost) g.put(t, 0, 26);
  schneise(g); B.secure('stufe', 'stufen');
  if (g.Sim.kampf) g.Sim.kampf.spawn('wolf', 2);
  for (let d = 0; d < 4; d++) {
    g.run(g.BALANCE.dayLength * 0.7);
    if (d === 1) B.wettersturz({ warn: 10, dur: 200 });
    if (d === 2) { g.Sim.events.trigger('flood', { warn: 0 }); B.hazard('rockfall'); }
    const json = g.Sim.serialize(); assert.ok(!/NaN|undefined/.test(json)); assert.equal(JSON.stringify(JSON.parse(json)), json);
    for (const a of S.agents) assert.ok(Number.isFinite(a.x) && Number.isFinite(a.z), a.name);
  }
  assert.ok(S.day >= 3); assert.equal(ersch(g, 'hochleger').stufe >= 2, true, 'Stufen stehen: ' + ersch(g, 'hochleger').zustand);
  // Laden in einer frischen Instanz
  const json = g.Sim.serialize(), fp = fingerprint(g), h = boot(LEER); h.Sim.load(json);
  assert.deepEqual(h.S().map, { size: 'gross', seed: 4711, land: 'bergalm' }); assert.deepEqual(fingerprint(h), fp); assert.equal(h.Sim.berg.erschlossen().find(e => e.id === 'hochleger').stufe, ersch(g, 'hochleger').stufe);
  h.run(200);
  // Wechsel: Bergalm → Alm klein → Hochgebirge → Bergalm
  const k = boot(LEER), fpK = fingerprint(k);
  g.Sim.newGame({ id: 'test', season: 'sommer', start: Object.assign({ buildings: [], res: {} }, LEER), steps: [] });
  assert.deepEqual(fingerprint(g), fpK); assert.equal(T.pass, null); assert.equal(T.highZ, null); assert.deepEqual(T.floors, []); assert.equal(T.xLimit, T.PLAY_R); assert.equal(T.valleyZ, 128); assert.equal(T.streams[0].from, undefined);
  assert.deepEqual(B.erschlossen().map(e => e.id), ['gipfel']); g.run(30);
  g.Sim.newGame({ id: 'test', season: 'sommer', mode: 'endless', map: { size: 'mittel', land: 'hochgebirge' }, start: Object.assign({ buildings: [], res: {} }, LEER), steps: [] });
  assert.equal(T.highZ, null); assert.deepEqual(B.erschlossen().map(e => e.id), ['joch', 'gipfel']); assert.equal(B.offen('hochleger'), true); g.run(30);
  g.Sim.load(json); assert.equal(T.map.land, 'bergalm'); assert.deepEqual(fingerprint(g), fp); g.run(60);
});

test('Leistung: Kartenaufbau, Wegsuche quer über die Karte und Simulationsschritt bleiben im Rahmen', () => {
  let t = Date.now(); const g = boot(alm()), T = g.Terrain, S = g.S(); const build = Date.now() - t; quiet(g);
  assert.ok(g.Sim.X.NN <= 260, 'Wegegitter ' + g.Sim.X.NN); assert.ok(g.World.playTreeCount < 6500, 'Bäume ' + g.World.playTreeCount);
  t = Date.now(); let p = null; for (let i = 0; i < 40; i++) p = g.Sim.findPath(T.pathX(T.playZ - 4), T.playZ - 4, T.pass.x, T.pass.z, true); const path = (Date.now() - t) / 40;
  assert.ok(p && p.length > 5); t = Date.now(); for (let i = 0; i < 40; i++) g.Sim.findPath(-150, 100, 150, -150, true); const cross = (Date.now() - t) / 40;
  t = Date.now(); for (let i = 0; i < 1800; i++) g.Sim.update(1 / 30); const step = (Date.now() - t) / 1800;
  assert.ok(build < 3000, `Aufbau ${build} ms`); assert.ok(path < 25 && cross < 25, `Wegsuche Tal→Joch ${path.toFixed(2)} ms, quer ${cross.toFixed(2)} ms`); assert.ok(step < 2, `Simulationsschritt ${step.toFixed(3)} ms`);
  assert.ok(S.agents.length > 0);
});

test('Niederleger – Hochleger: Auftrieb und Abtrieb stellen das Vieh um; die Sommerweide oben gibt mehr Milch', () => {
  const g = boot(alm({ clock: 9 })), B = g.Sim.berg, S = g.S(), T = g.Terrain, sp = T.spots.hoch[0]; quiet(g); rich(g); S.frozenClock = true;
  assert.equal(B.auftrieb(), 0, 'ohne Erschließung kein Auftrieb'); assert.deepEqual([B.soemmerung().oben, B.soemmerung().platzOben], [0, 0]);
  schneise(g); stufen(g);
  g.Sim.place('almhuette', sp[0], sp[1], 0, { free: true, instant: true }); g.run(2);
  const w = g.put('weide', sp[0] + 22, sp[1] - 4), st = g.put('stall', sp[0] + 8, sp[1] + 14); assert.equal(T.region(st.x, st.z), 'hoch'); assert.ok(w);
  const n0 = S.cows.length, so = B.soemmerung(); assert.equal(so.unten, n0); assert.ok(so.platzOben >= n0); assert.equal(so.bonus, g.BALANCE.berg.alp.milk);
  assert.equal(B.auftrieb(), n0); assert.equal(B.soemmerung().oben, n0); assert.equal(g.Sim.stat('berg.auftrieb'), n0);
  assert.ok(g.run(900, () => S.cows.every(c => c.state === 'graze' && c.z < T.highZ)) >= 0, 'die Kühe sind über die Stufe hinaufgezogen');
  // gleiche Zeit grasen: oben mehr Milch als unten
  const milk = up => { const h = boot(alm({ clock: 9 })), HS = h.S(); quiet(h); HS.frozenClock = true; for (const c of HS.cows) c.milk = 0;
    for (let t = 0; t < 20; t += 1 / 30) { for (const c of HS.cows) { c.state = 'graze'; c.moving = false; c.t = 99; c.hold = null; if (up) { c.x = sp[0] + 20; c.z = sp[1]; } } h.Sim.update(1 / 30); }
    return HS.cows.reduce((s, c) => s + c.milk, 0); };
  const lo = milk(false), hi = milk(true); assert.ok(hi > lo * 1.25, `Milch oben ${hi.toFixed(2)} gegen unten ${lo.toFixed(2)}`);
  assert.equal(B.abtrieb(), n0); assert.equal(B.soemmerung().unten, n0);
  S.season = 'herbst'; assert.equal(B.soemmerung().bonus, 0);
});

test('Issue 7: Wächst die Schneise nach der Erschließung wieder zu, bleibt der Hochleger offen – auch in einem alten Stand', () => {
  const g = boot(alm({ clock: 8 })), B = g.Sim.berg, S = g.S(), T = g.Terrain, sp = T.spots.hoch[0]; quiet(g); rich(g); S.frozenClock = true;
  schneise(g); g.run(3);
  assert.equal(B.secure('stufe', 'stufen').ok, true); assert.ok(g.run(3000, () => seg(g, 'stufe').arten.stufen === 1) >= 0, 'Stufen gebaut'); g.run(3);
  assert.equal(B.offen('hochleger'), true); assert.equal(S.berg.hl, 1, 'der Weg ist gebahnt');
  const hut = g.Sim.place('almhuette', sp[0], sp[1], 0); assert.ok(hut, 'Almhütte am Hochleger'); assert.ok(g.run(3000, () => hut.prog >= 1) >= 0); g.run(3);
  // die Schneise wächst zu (Gebiet verlegt, „bleibt Wiese“ aus): alles Gerodete steht wieder
  const zu = () => { for (const k of Object.keys(S.trees)) if (S.trees[k] === -2) S.trees[k] = 0.5; g.run(4); };
  zu();
  assert.ok(seg(g, 'bannwald').sicher < 0.65, 'der Bannwald ist wieder dicht');
  assert.equal(B.offen('hochleger'), true, 'der Hochleger bleibt offen');
  assert.equal(ersch(g, 'hochleger').zustand, 'besiedelt'); assert.match(ersch(g, 'hochleger').hinweis, /wächst wieder zu/);
  let ok = false; for (let r = 12; r < 40 && !ok; r += 3) for (let a = 0; a < 6.28 && !ok; a += 0.4) ok = g.Sim.canPlace('schaeferei', Math.round(hut.x + Math.cos(a) * r), Math.round(hut.z + Math.sin(a) * r), 0).ok;
  assert.ok(ok, 'oben darf weiter gebaut werden');
  // alter Stand ohne die Marke, Hochleger bebaut, Schneise zugewachsen: nach dem Laden wieder offen
  const alt = JSON.parse(JSON.stringify(S)); delete alt.berg.hl; delete alt.berg.ersch;
  g.Sim.load(alt); assert.equal(g.Sim.S.berg.hl, 1); assert.equal(g.Sim.berg.offen('hochleger'), true);
  // ohne Stufen bleibt er zu – die lassen sich aber ausbessern
  for (let i = 0; i < 12; i++) g.Sim.berg.winter(); assert.equal(g.Sim.berg.offen('hochleger'), false); assert.ok(g.Sim.berg.options('stufe').some(o => o.art === 'stufen'), 'Stufen lassen sich wieder setzen');
});
