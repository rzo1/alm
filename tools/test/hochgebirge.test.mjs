// Landschaft „Hochgebirge“ (05_terrain.js, 06_world.js) und ihr Modul (2g_hochgebirge.js): Karte, Schnittstelle, Spalten und Bergung,
// Wettersturz, Heizen, Steinschlag/Lawinen, Wegsicherung, Gipfelkreuz, Speichern/Laden, Wechsel der Landschaft.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';
import { fingerprint } from './karte-fp.mjs';

const HG = { size: 'mittel', land: 'hochgebirge' };
const LEER = { clock: 8, weather: 'clear' };
const alm = (extra) => Object.assign({ mode: 'endless', seasons: true }, JSON.parse(JSON.stringify(ALM)), extra);
const hgAlm = extra => alm(Object.assign({ map: HG }, extra));
// Fingerabdruck der Alm-Karten „mittel“ und „groß“ (aufgenommen vor Einführung der Landschaftsarten; „klein“ steht in karte.test.mjs)
const ALM_FP = {
  mittel: { heights: 'b5553b4b3e98121e', raw: 'dbff98d8f2c80abe', trees: 'a5f6ee6d837e2748', nTrees: 8963, rocks: '393cc2460be628bb', bushes: '692b6c3fbd35460a' },
  gross: { heights: 'b41f394bbabf6543', raw: '4aa63412af5e761e', trees: '494d0dc613fa87de', nTrees: 12816, rocks: '313c7b456f219d8d', bushes: 'ed01044a02c02e68' },
};
const part = f => ({ heights: f.heights, raw: f.raw, trees: f.trees, nTrees: f.nTrees, rocks: f.rocks, bushes: f.bushes });
function walkable(g, p, ax, az) {
  let x = ax, z = az;
  for (const q of p) {
    const d = Math.hypot(q[0] - x, q[1] - z), n = Math.ceil(d / 0.8);
    for (let i = 1; i < n; i++) { const t = i / n, px = x + (q[0] - x) * t, pz = z + (q[1] - z) * t; if (d * t >= 1.6 && d * (1 - t) >= 1.6 && g.Sim.X.blocked(px, pz)) return false; }
    x = q[0]; z = q[1];
  }
  return true;
}
const quiet = g => { g.Sim.events.random(false); g.S().berg.wsGap = 1e9; };
const seg = (g, id) => g.Sim.berg.segments().find(s => s.id === id);
const rich = g => Object.assign(g.S().res, { bretter: 900, eisen: 90, taler: 900, proviant: 5000, bergzeug: 12 });
// Klettersteig wie fertig gebaut: Drahtseil in allen Felsabschnitten des Gipfelanstiegs
const klettersteig = g => { for (const s of g.Sim.berg.segments()) if (s.klettern) { const e = g.S().berg.seg[s.id] || (g.S().berg.seg[s.id] = { s: {}, job: null }); e.s.seil = 1; } };
const duty = (g, k) => g.S().agents.filter(a => a.duty && a.duty.k === k);

for (const size of ['mittel', 'gross']) test(`Alm-Karte „${size}“ ist inhaltlich unverändert (Prüfsummen)`, () => {
  const g = boot(Object.assign({ map: size }, LEER));
  assert.deepEqual(part(fingerprint(g)), ALM_FP[size]);
  assert.deepEqual(g.S().map, { size, seed: 4711, land: 'alm' });
});

test('Schnittstelle liefert auf der Alm Leerwerte – niemand muss nach der Landschaft fragen', () => {
  for (const map of [undefined, 'mittel']) {
    const g = boot(Object.assign({ map }, LEER)), T = g.Terrain, B = g.Sim.berg;
    assert.equal(T.map.land, 'alm'); assert.equal(g.S().map.land, 'alm');
    assert.equal(T.pass, null); assert.deepEqual(T.route('pass'), []); assert.deepEqual(T.crevasses, []); assert.deepEqual(T.lakes, []); assert.deepEqual(T.chutes, []); assert.deepEqual(T.slides, []);
    for (const [x, z] of [[0, 0], [20, -80], [-60, 40]]) { assert.equal(T.ice(x, z), 0); assert.equal(T.scree(x, z), 0); assert.equal(B.crevasseAt(x, z), null); assert.deepEqual(B.danger(x, z), { ice: 0, crevasse: 0, rockfall: 0, avalanche: 0 }); assert.equal(B.risk(x, z), 0); assert.equal(B.speed(x, z), 1); }
    assert.ok(T.treeline > T.h(0, 0) + 50, 'die Alm liegt unter der Baumgrenze');
    assert.equal(B.passOpen(), false); assert.equal(B.snow(), 0); assert.equal(B.storm(), null); assert.deepEqual(B.falls(), []); assert.equal(B.pathTo(0, 0, 'pass'), null);
    assert.equal(B.check({ x: 0, z: 0 }, 1), null);
    // der Gipfelanstieg auf den Hausberg existiert auch hier
    assert.ok(T.route('gipfel').length >= 8); assert.equal(T.summit.name, 'Hausberg'); assert.ok(T.summit.y > T.h(0, 0) + 28 && !T.inPlay(T.summit.x, T.summit.z), 'der Gipfel liegt über der Alm, außerhalb der Spielfläche');
    assert.deepEqual(B.segments().map(s => s.id), ['kar', 'schrofen', 'rinne', 'grat']);
    assert.equal(B.kreuz().stage, 'kein');
  }
  // alte Spielstände kennen keine Landschaftsart
  const g = boot(alm()), o = JSON.parse(g.Sim.serialize()); delete o.map.land; delete o.berg; delete o.res.eisen;
  g.Sim.load(JSON.stringify(o)); assert.equal(g.S().map.land, 'alm'); assert.equal(g.Terrain.map.land, 'alm'); assert.equal(g.S().berg.kreuz.st, 0); assert.equal(g.S().res.eisen, 0);
  g.run(30);
});

test('Hochgebirge baut deterministisch; „klein“ wird zu „mittel“; anderer Seed = andere Landschaft', () => {
  const a = boot(Object.assign({ map: HG }, LEER)), b = boot(Object.assign({ map: { size: 'klein', land: 'hochgebirge' } }, LEER));
  assert.deepEqual(a.S().map, { size: 'mittel', seed: 4711, land: 'hochgebirge' }); assert.deepEqual(b.S().map, a.S().map);
  assert.deepEqual(fingerprint(a), fingerprint(b));
  assert.deepEqual(a.Terrain.crevasses, b.Terrain.crevasses); assert.deepEqual(a.Terrain.route('pass'), b.Terrain.route('pass')); assert.deepEqual(a.Terrain.route('gipfel'), b.Terrain.route('gipfel'));
  const c = boot(Object.assign({ map: { size: 'mittel', land: 'hochgebirge', seed: 9 } }, LEER));
  assert.notEqual(fingerprint(c).heights, fingerprint(a).heights);
  assert.deepEqual(a.Terrain.sizeOf({ size: 'klein', land: 'hochgebirge' }), { size: 'mittel', seed: 4711, land: 'hochgebirge' });
  assert.deepEqual(a.Terrain.sizeOf({ size: 'gross', land: 'gibtsnicht' }), { size: 'gross', seed: 4711, land: 'alm' });
});

for (const size of ['mittel', 'gross']) test(`Hochgebirge „${size}“: Pass, Steig, Gletscher mit Spalten, See, Hochalm mit Standorten, Tal-Eingang`, () => {
  const g = boot(Object.assign({ mode: 'endless', seasons: true, map: { size, land: 'hochgebirge' } }, JSON.parse(JSON.stringify(boot().MISSIONS.endlos.start)))), T = g.Terrain, X = g.Sim.X, R = T.PLAY_R;
  quiet(g);
  // Pass am oberen Kartenrand, auf der Spielfläche, höher als die Alm, dahinter geht es wieder hinab
  const P = T.pass; assert.ok(P && P.name); assert.ok(T.inPlay(P.x, P.z) && P.z < -(R - 14), 'Pass am Nordrand');
  assert.ok(T.h(P.x, P.z) > T.h(-8, -3) + 15); assert.ok(T.raw(P.x, P.z - 40) < T.h(P.x, P.z) - 8, 'jenseits des Jochs fällt das Gelände');
  assert.ok(T.raw(P.x - 85, P.z) > T.h(P.x, P.z) + 25 && T.raw(P.x + 115, P.z) > T.h(P.x, P.z) + 25, 'das Joch liegt zwischen Felswänden');
  // der Steig: durchgehend begehbar, vom Tal bis zum Pass
  const route = T.route('pass'); assert.ok(route.length >= 12);
  assert.deepEqual(route[route.length - 1], [P.x, P.z]);
  for (const p of route) { assert.ok(!X.blocked(p[0], p[1]), `Steigpunkt ${p} begehbar`); assert.ok(T.onRoute(p[0], p[1])); }
  assert.ok(walkable(g, route.slice(1), route[0][0], route[0][1]), 'der Steig ist zwischen den Punkten begehbar');
  const v = [T.pathX(X.VALLEY.z - 2), X.VALLEY.z - 2];
  assert.equal(T.valleyZ, R + 26); assert.ok(T.h(v[0], v[1]) < T.h(0, 0) - 5);
  for (let z = 12; z <= R + 20; z += 9) assert.ok(T.onPath(T.pathX(z), z), 'Saumpfad bei z=' + z);
  assert.ok(g.Sim.findPath(T.pathX(T.playZ - 3), T.playZ - 3, -5, 6, true), 'Saumpfad vom Tal zur Hochalm'); assert.ok(X.trailFromValley(-5, 6).length > 10);
  assert.ok(g.Sim.findPath(-5, 6, route[0][0], route[0][1], true), 'Hochalm → Einstieg'); assert.ok(g.Sim.findPath(route[0][0], route[0][1], P.x, P.z, true), 'Einstieg → Pass');
  const viaSteig = g.Sim.berg.pathTo(-5, 6, 'pass'); assert.deepEqual(viaSteig[viaSteig.length - 1], [P.x, P.z]);
  // Gletscher mit Spaltenzonen abseits des Steigs
  const G = T.glacier, zm = (G.zG + G.zP) / 2;
  assert.ok(T.ice(G.cx(zm), zm) > 0.95); assert.equal(T.ice(-8, -3), 0); assert.equal(T.ice(T.streamX(G.zG + 10), G.zG + 10), 0);
  assert.ok(T.crevasses.length >= 5);
  for (const c of T.crevasses) {
    assert.ok(T.ice(c.x, c.z) > 0.5, 'Spaltenzone liegt auf dem Eis'); assert.ok(c.r >= 5 && c.len > c.r);
    for (const p of route) assert.ok(Math.hypot(p[0] - c.x, p[1] - c.z) > c.r + 2, 'der Steig meidet die Spalten');
    const hit = g.Sim.berg.crevasseAt(c.x, c.z); assert.ok(hit && Math.hypot(hit.x - c.x, hit.z - c.z) < hit.r);
  }
  let trench = 0; for (const c of T.crevasses) for (let dz = -c.r; dz <= c.r; dz += 1) if (T.crack(c.x, c.z + dz) > 0.6) trench++;
  assert.ok(trench > 8, 'die Spalten sind echte Gräben im Gelände');
  // Gletscherbach ab dem Gletschertor, Bergsee
  assert.equal(T.streams.length, 1); assert.equal(T.streams[0].name, 'Gletscherbach'); assert.equal(T.streams[0].milky, true);
  assert.ok(T.isWater(T.streamX(G.zG + 12), G.zG + 12) && T.isWater(T.streamX(40), 40)); assert.ok(!T.isWater(T.streamX(G.zG - 20), G.zG - 20), 'über dem Gletschertor fließt kein Bach');
  const L = T.lakes[0]; assert.ok(L && T.isWater(L.x, L.z) && T.inPlay(L.x, L.z)); assert.ok(T.h(L.x, L.z) < L.y, 'der See hat ein Becken');
  assert.ok(g.S().fish.length >= 6 && g.S().fish.length < boot(Object.assign({ map: size }, LEER)).S().fish.length, 'weniger Fischabschnitte als auf der Alm');
  // karge Hochalm: über der Baumgrenze, kaum Bäume (Zirben, Latschen), viel Blockwerk
  const A = boot(Object.assign({ map: size }, LEER));
  assert.ok(T.treeline < T.h(-8, -3)); assert.ok(g.World.playTreeCount > 60 && g.World.playTreeCount < A.World.playTreeCount / 8, `Bäume ${g.World.playTreeCount}`);
  const kinds = new Set(g.World.trees.slice(0, g.World.playTreeCount).map(t => t.type)); assert.ok(kinds.has(2) && kinds.has(3), 'Zirben und Latschen');
  assert.ok(g.World.rocks.length > A.World.rocks.length * 1.5); assert.equal(g.S().bushes.length, g.World.bushes.length);
  // bebaubare Hochalm: Almhaus steht, Platz für ein Dutzend Gebäude – aber weniger Baugrund als auf der Alm
  assert.ok(g.S().buildings.some(b => b.type === 'almhaus')); assert.equal(g.Sim.almen.list()[0].name, 'Heimalm');
  const grund = q => { let n = 0; for (let z = -58; z <= 58; z += 4) for (let x = -64; x <= 48; x += 4) if (Math.hypot(x + 8, z + 3) < 58 && q.Sim.canPlace('wohnhuette', x, z, 0, { ignoreAlm: true }).ok) n++; return n; };
  const A2 = boot(Object.assign({ mode: 'endless', map: size }, JSON.parse(JSON.stringify(boot().MISSIONS.endlos.start))));
  assert.ok(grund(g) < grund(A2) * 0.9, `Baugrund ${grund(g)} gegen ${grund(A2)} auf der Alm`);
  rich(g); let built = 0;
  for (const t of ['wohnhuette', 'wohnhuette', 'holzfaeller', 'stall', 'weide', 'sennerei', 'kaesekeller', 'wohnhuette', 'wirtshaus', 'fischer', 'feuerstelle', 'wetterhahn', 'wohnhuette'])
    scan: for (let r = 8; r < 56; r += 3) for (let a = 0; a < 6.28; a += 0.25) { const x = Math.round(-8 + Math.cos(a) * r), z = Math.round(-3 + Math.sin(a) * r); if (g.BUILDINGS[t] && g.Sim.canPlace(t, x, z, 0, { ignoreAlm: true }).ok && g.Sim.place(t, x, z, 0, { free: true })) { built++; break scan; } }
  assert.ok(built >= 12, `ein Dutzend Gebäude auf der Hochalm (${built})`);
  // weitere Standorte: Hochleger am See (ohne Brücke), Schäferhütte am Gletscherrand (jenseits des Bachs)
  assert.deepEqual(g.Sim.almen.SITES.map(s => s.id).sort(), ['hoch', 'ost', 'west']);
  for (const k of ['hoch', 'ost']) { const s = T.spots[k][0]; assert.equal(T.region(s[0], s[1]), k); assert.ok(g.Sim.findPath(-5, 6, s[0], s[1], true), `Standort ${k} erreichbar`); assert.ok(g.Sim.canPlace('almhuette', s[0], s[1], 0, { ignoreAlm: true }).ok, `Almhütte am Standort ${k}`); }
  assert.ok(g.Sim.canPlace('almhuette', T.spots.hoch[0][0], T.spots.hoch[0][1], 0).ok, 'der Hochleger lässt sich ohne Brücke gründen');
  assert.ok(!g.Sim.canPlace('almhuette', T.spots.ost[0][0], T.spots.ost[0][1], 0).ok, 'der Standort am Ostufer braucht eine Brücke');
  // Rinnen, Lahner, Gipfel, Abschnitte
  assert.equal(T.chutes.length, 2); assert.equal(T.slides.length, 2); assert.ok(T.summit.y > T.h(P.x, P.z) + 60); assert.equal(T.summit.name, 'Eiskogel');
  assert.deepEqual(g.Sim.berg.segments().map(s => s.id), ['vorfeld', 'zunge', 'bruch', 'firn', 'joch', 'wand', 'rinne', 'grat']);
  const gr = T.route('gipfel'); assert.deepEqual(gr[gr.length - 1], [T.summit.x, T.summit.z]); assert.deepEqual(gr[0], route[0]);
});

test('Bauverbote: kein Fundament auf Gletscher und Geröll', () => {
  const g = boot(hgAlm()), T = g.Terrain, G = T.glacier, zm = (G.zG + G.zP) / 2;
  assert.match(g.Sim.canPlace('wohnhuette', Math.round(G.cx(zm) - 12), Math.round(zm), 0, { ignoreAlm: true }).why, /Gletscher/);
  let s = null; for (let z = -50; z < 60 && !s; z += 3) for (let x = -90; x < 30; x += 3) if (T.scree(x, z) > 0.9 && T.slope(x, z) < 0.1) { s = [x, z]; break; }
  assert.ok(s, 'es gibt Geröllfelder'); assert.match(g.Sim.canPlace('wohnhuette', s[0], s[1], 0, { ignoreAlm: true }).why, /Geröll/); assert.match(g.Sim.canPlace('weide', s[0], s[1], 0, { ignoreAlm: true }).why, /Geröll|steil/);
  assert.equal(T.scree(-8, -3), 0, 'rund ums Almhaus liegt kein Geröll');
});

test('Sturz in eine Spalte: abseits des Steigs möglich, am Steig nicht', () => {
  const g = boot(hgAlm()), T = g.Terrain, B = g.Sim.berg, S = g.S(), c = T.crevasses[0], r = T.route('pass');
  quiet(g); B.autoRescue(false); S.res.bergzeug = 4;   // mit Bergzeug im Vorrat (ohne: eigener Test unten)
  const falls = []; g.Bus.on('berg:fall', (f, e) => falls.push([f, e]));
  S.agents[2].g = 'f';   // eine Magd: „sonst erfriert sie“
  const off = S.agents[2], on = S.agents[3], mid = r[Math.round(r.length * 0.55)];
  assert.ok(T.ice(mid[0], mid[1]) > 0.9, 'der Steigpunkt liegt auf dem Eis');
  assert.ok(B.risk(c.x, c.z) > 0.01); assert.equal(B.risk(mid[0], mid[1]), 0); assert.equal(B.danger(c.x, c.z).crevasse, 1); assert.ok(B.danger(mid[0], mid[1]).crevasse <= g.BALANCE.berg.herd.crev, 'am Steig bleibt für eine Herde nur ein Restrisiko');
  const hold = () => { off.x = c.x; off.z = c.z; on.x = mid[0]; on.z = mid[1]; };
  off.plan = [g.Sim.X.wait(9999)]; on.plan = [g.Sim.X.wait(9999)]; hold();
  assert.ok(g.run(400, () => { if (!falls.length) hold(); return falls.length > 0; }) >= 0, 'in der Spaltenzone stürzt man');
  assert.ok(g.toasts.some(t => t.includes(off.name) && /sonst erfriert sie\./.test(t)), 'die Meldung passt zur Magd');
  assert.equal(falls[0][1], off); assert.equal(falls[0][0].kind, 'agent'); assert.equal(off.duty.k, 'spalte'); assert.equal(B.falls().length, 1); assert.equal(g.Sim.stat('berg.stuerze'), 1);
  for (let t = 0; t < 280; t += 1 / 10) { on.x = mid[0]; on.z = mid[1]; if (!on.plan.length) on.plan = [g.Sim.X.wait(9999)]; g.Sim.update(1 / 10); }
  assert.equal(falls.length, 1, 'am Steig stürzt bei gutem Wetter niemand'); assert.ok(!on.duty);
  // am Seil eines Führers geschieht auch in der Spaltenzone nichts
  let n = 0; for (let i = 0; i < 4000; i++) if (B.check({ x: c.x, z: c.z, seil: true }, 0.5)) n++; assert.equal(n, 0);
  for (let i = 0; i < 4000; i++) if (B.check({ x: c.x, z: c.z }, 0.5)) n++; assert.ok(n > 30, 'ohne Seil schon');
  // Neuschnee verdeckt die Spalten
  const dry = B.risk(c.x, c.z); B.setSnow(1); assert.ok(B.risk(c.x, c.z) > dry * 2.5);
});

test('Bergung rettet; ohne Bergung erfriert der Verunglückte nach der Frist', () => {
  for (const help of [true, false]) {
    const g = boot(hgAlm()), T = g.Terrain, B = g.Sim.berg, S = g.S(), c = T.crevasses[1], K = g.BALANCE.berg.fall; quiet(g);
    const v = S.agents[4], n0 = S.agents.length; B.autoRescue(help);
    v.plan = [g.Sim.X.wait(9999)];
    assert.ok(g.run(600, () => { if (!B.falls().length) { v.x = c.x; v.z = c.z; } return B.falls().length > 0; }) >= 0);
    if (help) {
      assert.ok(g.run(K.freeze - 5, () => B.falls().length === 0) >= 0, 'der Helfer kommt rechtzeitig');
      assert.equal(g.Sim.stat('berg.gerettet'), 1); assert.ok(S.agents.includes(v)); assert.ok(!v.duty); assert.ok(v.hp < 1, 'der Gerettete ist verletzt');
      assert.equal(duty(g, 'bergung').length, 0); assert.ok(g.toasts.some(t => /aus der Spalte gezogen/.test(t)));
      g.run(200); assert.equal(B.falls().length, 0);
    } else {
      assert.equal(B.rescue(999), null);
      g.run(K.freeze - 20); assert.ok(S.agents.includes(v), 'noch lebt er');
      g.run(40); assert.ok(!S.agents.includes(v), 'erfroren'); assert.equal(g.Sim.stat('berg.tote'), 1); assert.equal(B.falls().length, 0); assert.ok(n0 > 0);
      assert.ok(g.toasts.some(t => /erfroren/.test(t)));
    }
  }
  // von Hand: der Spieler schickt einen bestimmten Helfer; fällt der aus, rückt ein anderer nach
  const g = boot(hgAlm()), B = g.Sim.berg, S = g.S(), c = g.Terrain.crevasses[0]; quiet(g); B.autoRescue(false);
  const v = S.agents[2]; v.plan = [g.Sim.X.wait(9999)];
  g.run(600, () => { if (!B.falls().length) { v.x = c.x; v.z = c.z; } return B.falls().length > 0; });
  const h = B.rescue(B.falls()[0].id, S.agents[5].id); assert.equal(h, S.agents[5]); assert.equal(h.duty.k, 'bergung'); assert.equal(B.falls()[0].helper, h.id);
  g.Sim.X.endDuty(h, 'krank'); assert.equal(B.falls()[0].helper, null, 'die Vormerkung ist wieder frei');
  B.autoRescue(true); assert.ok(g.run(280, () => B.falls().length === 0) >= 0); assert.ok(S.agents.includes(v));
});

test('Vieh auf dem Eis: ein gestürztes Tier ist meist verloren', () => {
  const g = boot(hgAlm()), B = g.Sim.berg, S = g.S(), c = g.Terrain.crevasses[0]; quiet(g);
  const n0 = S.cows.length; let ev = 0; g.Bus.on('berg:fall', f => { if (f.kind === 'kuh') ev++; });
  for (const k of S.cows) { k.state = 'graze'; k.moving = false; k.t = 9999; }
  g.run(900, () => { for (const k of S.cows) { k.x = c.x; k.z = c.z; k.t = 9999; if (k.state === 'panic') k.state = 'graze'; } return S.cows.length <= n0 - 3; });
  assert.ok(S.cows.length <= n0 - 3 && ev >= 3, `Kühe ${S.cows.length} von ${n0}`); assert.ok(g.Sim.stat('berg.vieh') >= 3);
});

test('Wettersturz: Vorwarnung, Pass zu, Vieh im Freien friert, Neuschnee, Ende', () => {
  const g = boot(hgAlm({ clock: 9 })), B = g.Sim.berg, S = g.S(), W = g.BALANCE.berg.ws; quiet(g);
  const log = []; g.Bus.on('berg:warnung', ws => log.push(ws.phase)); g.Bus.on('berg:wettersturz', (ws, ph) => { log.push(ph); assert.equal(ws.phase, ph === 'start' ? 'run' : 'end'); if (ph === 'start') assert.ok(ws.dur > 0); }); g.Bus.on('berg:pass', o => log.push(o ? 'auf' : 'zu'));
  assert.equal(B.passOpen(), true); assert.equal(B.cold(), 0);
  const st = S.buildings.find(b => b.type === 'stall'); g.put('stall', 60, 30); g.Sim.adoptStrays();
  // eine Kuh steht im Stall, die anderen draußen
  const inn = S.cows[0]; inn.state = 'inStall';
  const ws = B.wettersturz({ warn: 20, dur: 150 }); assert.equal(ws.phase, 'warn'); assert.equal(B.storm().phase, 'warn'); assert.equal(B.passOpen(), true);
  assert.ok(g.toasts.some(t => /Wolkenbank/.test(t)));
  g.run(25, () => { inn.state = 'inStall'; });
  assert.equal(B.storm().phase, 'run'); assert.equal(S.weather.type, 'wettersturz'); assert.equal(B.passOpen(), false); assert.equal(B.cold(), 1);
  for (let t = 0; t < 100; t += 1 / 30) { inn.state = 'inStall'; for (const c of S.cows) if (c !== inn && c.state === 'inStall') { c.state = 'graze'; } g.Sim.update(1 / 30); }
  assert.ok(B.snow() > 0.5, 'Neuschnee ' + B.snow()); assert.equal(inn.kraft, undefined, 'im Stall friert nichts');
  const out = S.cows.filter(c => c !== inn); assert.ok(out.length && out.every(c => c.kraft < 0.85 && c.milk === 0), 'draußen verliert das Vieh an Kraft');
  assert.ok(B.risk(...g.Terrain.route('pass')[8]) > 0, 'bei Nebel und Neuschnee ist auch der Steig nicht mehr sicher');
  assert.ok(g.run(120, () => !B.storm()) >= 0, 'der Wettersturz endet'); assert.notEqual(S.weather.type, 'wettersturz');
  assert.deepEqual(log.slice(0, 3), ['warn', 'start', 'zu']); assert.ok(log.includes('end'));
  // der Neuschnee hält den Pass noch zu, taut dann ab; das Vieh erholt sich
  assert.equal(B.passOpen(), B.snow() < W.passSnow); g.run(1 / W.melt.sommer + 30); assert.equal(B.snow(), 0); assert.equal(B.passOpen(), true); assert.equal(log[log.length - 1], 'auf');
  g.run(400); assert.ok(out.filter(c => S.cows.includes(c)).every(c => c.kraft === undefined));
  // mit Wetterhahn: klare Warnung, die Hirten treiben von selbst ein
  g.put('wetterhahn', 0, 20); g.toasts.length = 0; B.wettersturz({ warn: 30, dur: 60 });
  assert.ok(g.toasts.some(t => /Wetterhahn/.test(t)));
  B.endStorm(); assert.equal(B.storm(), null);
  // wer lange draußen bleibt, erfriert
  const n0 = S.cows.length; B.wettersturz({ warn: 0, dur: 900 });
  g.run(1 / W.cold + 60, () => { for (const c of S.cows) if (c.state === 'inStall') c.state = 'graze'; });
  assert.ok(S.cows.length < n0, 'Vieh im Schneetreiben erfriert'); assert.ok(g.toasts.some(t => /erfroren/.test(t)));
});

test('Wettersturz kommt im Hochgebirge von selbst – auf der Alm nie', () => {
  for (const land of ['hochgebirge', 'alm']) {
    const g = boot(alm({ map: { size: 'mittel', land } })), S = g.S(); g.Sim.events.random(false); S.berg.wsGap = 0; S.t = 1000;
    let n = 0; g.Bus.on('berg:warnung', () => n++);
    const save = g.BALANCE.berg.ws.chance.sommer; g.BALANCE.berg.ws.chance.sommer = 40; S.ev.off = false; S.ev.cool = 1e9;
    g.run(400); g.BALANCE.berg.ws.chance.sommer = save;
    assert.equal(n > 0, land === 'hochgebirge', land + ': ' + n);
  }
});

test('Dünne Luft: im Hochgebirge wird länger und mehr geheizt', () => {
  const burned = (land, season) => { const g = boot(alm({ map: { size: 'mittel', land } })), S = g.S(); quiet(g); S.season = season; S.seasons = false; S.frozenClock = true; S.clock = 12; S.res.bretter = 500; g.run(g.BALANCE.heatInterval * 4 + 5); return g.Sim.stat('burned.bretter'); };
  assert.equal(burned('alm', 'herbst'), 0); assert.ok(burned('hochgebirge', 'herbst') > 0, 'im Herbst wird oben schon geheizt');
  assert.equal(burned('hochgebirge', 'sommer'), 0);
  const a = burned('alm', 'winter'), h = burned('hochgebirge', 'winter'); assert.ok(h > a * 1.3, `Winter: ${h} gegen ${a}`);
  // ein Wettersturz lässt auch im Sommer die Öfen brennen
  const g = boot(hgAlm()), S = g.S(); quiet(g); S.frozenClock = true; S.clock = 12; g.Sim.berg.wettersturz({ warn: 0, dur: 400 }); g.run(380); assert.ok(g.Sim.stat('burned.bretter') > 0);
});

test('Holz ist knapp: Latschen geben wenig, der Holzknecht findet kaum Bäume', () => {
  const g = boot(hgAlm()), S = g.S(), W = g.World; quiet(g);
  const hut = S.buildings.find(b => b.type === 'holzfaeller'), near = W.trees.slice(0, W.playTreeCount).filter(t => Math.hypot(t.x - hut.x, t.z - hut.z) < g.BALANCE.wald.hutRange).length;
  assert.ok(near < 60, 'Bäume im Umkreis der Hütte: ' + near);
  const a = S.agents.find(q => q.job === hut.id), li = W.trees.findIndex((t, i) => i < W.playTreeCount && t.type === 3), zi = W.trees.findIndex((t, i) => i < W.playTreeCount && t.type === 2);
  const yieldOf = i => { const p = g.Sim.X.PLANNERS.holzfaeller(a, hut), f = p.find(q => q.f === 'fell'); f.tree = i; delete S.holds[f.tree]; return f; };
  // der umhüllte Planer kürzt die Lieferung, wenn eine Latsche gefällt wird
  let seenL = 0, seenZ = 0;
  for (let k = 0; k < 400 && !(seenL && seenZ); k++) { for (const q of Object.keys(S.holds)) delete S.holds[q]; const p = g.Sim.X.PLANNERS.holzfaeller(a, hut), f = p.find(q => q.f === 'fell'), d = p.find(q => q.f === 'deliver'); if (!f) break; const t = W.trees[f.tree]; if (t.type === 3) { assert.equal(d.n, 1); seenL++; } else { assert.equal(d.n, g.BALANCE.boardsPerTree); seenZ++; } S.trees[f.tree] = 100; g.Bus.emit('tree:fell', f.tree); }
  assert.ok(seenL && seenZ, `Latschen ${seenL}, andere ${seenZ}`); assert.ok(li >= 0 && zi >= 0 && yieldOf);
  // … und was gefällt ist, wächst hier oben viel langsamer nach
  const fresh = boot(hgAlm()), t0 = Object.keys(fresh.S().trees).length; quiet(fresh);
  assert.ok(fresh.run(600, () => Object.values(fresh.S().trees).some(v => v > fresh.BALANCE.treeRegrow * 2)) >= 0, 'gefällter Baum mit langer Nachwuchszeit'); assert.ok(t0 >= 0);
});

test('Steinschlagrinnen und Lawinenstriche: Ereignisse an den Stellen der Karte, Lawinenverbau schützt', () => {
  const g = boot(hgAlm()), T = g.Terrain, B = g.Sim.berg, S = g.S(); quiet(g);
  const ch = T.chutes[1], sl = T.slides[1];
  assert.ok(B.danger(ch.x, ch.z).rockfall > 0.9); assert.equal(B.danger(-8, -3).rockfall, 0); assert.ok(B.danger(sl.x, sl.z).avalanche > 0.2); B.setSnow(1); assert.ok(B.danger(sl.x, sl.z).avalanche > 0.9); B.setSnow(0);
  const e = B.hazard('rockfall', ch.id); assert.ok(e && e.k === 'rockfall'); assert.ok(Math.hypot(e.x - ch.x, e.z - ch.z) < 1);
  g.run(120, () => !g.Sim.events.busy());
  const a = B.hazard('avalanche', sl.id); assert.ok(a && a.k === 'avalanche' && a.power === 1); g.run(200, () => !g.Sim.events.busy());
  // zwei Verbauten im Strich halten die Lawine auf
  assert.equal(B.guard(sl.id), 0);
  for (const t of [10, 22]) g.Sim.place('lawinenverbau', Math.round(sl.x - sl.dx * t), Math.round(sl.z - sl.dz * t), 0, { free: true, instant: true });
  assert.equal(B.guard(sl.id), 1); g.toasts.length = 0;
  assert.equal(B.hazard('avalanche', sl.id), null); assert.ok(g.toasts.some(t => /Lawinenverbau hat es aufgehalten/.test(t)));
  assert.equal(B.guard(T.slides[0].id), 0);
  // im Endlosspiel kracht es an den Rinnen von selbst
  const h = boot(hgAlm()), HS = h.S(); HS.berg.wsGap = 1e9; HS.ev.cool = 0; HS.ev.off = false; const C = h.BALANCE.events.chance, keep = Object.assign({}, C); for (const k in C) C[k] = 0;
  const hz = h.BALANCE.berg.hazard, old = hz.rockfall; hz.rockfall = 60; let n = 0; h.Bus.on('event:warn', q => { if (q.k === 'rockfall') n++; }); h.Bus.on('event:start', q => { if (q.k === 'rockfall') n++; });
  h.run(300); hz.rockfall = old; assert.ok(n > 0, 'Steinschlag an einer Rinne');
  // Gletscherschmelze: an einem heißen, klaren Sommernachmittag tritt der Gletscherbach über die Ufer
  const m = boot(hgAlm({ clock: 14 })), MS = m.S(); MS.berg.wsGap = 1e9; MS.ev.cool = 0; MS.frozenClock = true; m.Sim.setWeather('clear', 1e9);
  const mh = m.BALANCE.berg.hazard, mo = [mh.melt, mh.rockfall, mh.avalanche]; mh.melt = 80; mh.rockfall = 0; mh.avalanche = 0;
  assert.ok(m.run(300, () => m.Sim.events.active('flood').length > 0) >= 0, 'Hochwasser durch Gletscherschmelze'); assert.ok(m.toasts.some(t => /Gletscherbach schwillt an/.test(t)));
  [mh.melt, mh.rockfall, mh.avalanche] = mo; Object.assign(C, keep);
});

test('Wegsicherung: Bautrupp baut, Sicherung senkt die Stürze nachweisbar und verfällt ohne Pflege', () => {
  const g = boot(hgAlm()), B = g.Sim.berg, S = g.S(), K = g.BALANCE.berg; quiet(g); rich(g); S.frozenClock = true; S.clock = 10;
  const m = seg(g, 'bruch').mitte;
  // ohne Neuschnee ist der Steig sicher, mit Neuschnee nicht
  assert.equal(seg(g, 'bruch').risk, 0); B.setSnow(1); const r0 = seg(g, 'bruch').risk; assert.ok(r0 > 0.004);
  const count = () => { B.setSnow(1); let n = 0; for (let i = 0; i < 40000; i++) if (B.check({ x: m[0], z: m[1] }, 0.5)) n++; return n; };
  const before = count(); assert.ok(before > 8, 'Stürze ungesichert: ' + before);
  // Auswahl der Sicherungen und Kosten
  assert.deepEqual(B.options('bruch').map(o => o.art), ['stangen', 'steg', 'biwak']); assert.deepEqual(B.options('joch').map(o => o.art), ['stangen', 'seil', 'verbau', 'biwak']);
  assert.equal(B.secure('bruch', 'seil').ok, false); assert.equal(B.secure('gibtsnicht', 'steg').ok, false);
  S.res.eisen = 0; assert.match(B.secure('bruch', 'steg').why, /Material/); S.res.eisen = 50;
  const b0 = S.res.bretter; assert.equal(B.secure('bruch', 'steg').ok, true); assert.equal(S.res.bretter, b0 - K.secure.steg.cost.bretter); assert.equal(S.res.eisen, 49);
  assert.match(B.secure('bruch', 'stangen').why, /schon gebaut/);
  g.run(5); const crew = duty(g, 'steigbau'); assert.ok(crew.length >= 1 && crew.length <= K.crew);
  assert.ok(g.run(40, () => crew.some(a => /Steigt zum Spaltenbruch auf/.test(a.status))) >= 0);
  const t = g.run(1500, () => seg(g, 'bruch').arten.steg === 1); assert.ok(t > 60, 'der Bau dauert (' + t.toFixed(0) + ' s)');
  assert.ok(g.run(30, () => duty(g, 'steigbau').length === 0) >= 0, 'der Trupp ist entlassen'); assert.equal(g.Sim.stat('berg.gesichert'), 1); assert.ok(seg(g, 'bruch').sicher >= 0.7);
  assert.ok(g.run(300, () => crew.every(a => g.Terrain.ice(a.x, a.z) === 0)) >= 0, 'der Trupp steigt wieder ab');
  const after = count(); assert.ok(after < before * 0.5, `Stürze gesichert ${after} gegen ${before}`);
  assert.ok(B.speed(m[0], m[1]) > 1.15, 'gesicherte Abschnitte gehen sich schneller');
  // zweite Sicherung ergänzt die erste
  B.secure('bruch', 'stangen'); g.run(1500, () => !seg(g, 'bruch').job); assert.ok(seg(g, 'bruch').sicher > 0.8);
  // Verfall: jeder Winter nagt, Lawinen und Steinschlag beschädigen, am Ende ist die Sicherung weg
  g.Bus.emit('season', 'fruehling', 'winter'); const z1 = seg(g, 'bruch').arten.steg; assert.ok(z1 < 1 && z1 > 0.3, 'nach einem Winter: ' + z1);
  g.toasts.length = 0; g.Bus.emit('season', 'sommer', 'fruehling'); assert.ok(g.toasts.some(t => /Wegschau.*Spaltenbruch/.test(t)), 'die Wegschau meldet den Abschnitt');
  S.berg.seg.bruch.s.steg = 0.8; B.hit(m[0], m[1]); assert.ok(seg(g, 'bruch').arten.steg < 0.8);   // fester Ausgangswert: der Winterverfall ist gewürfelt assert.equal(seg(g, 'joch').zustand, 1);
  // Ausbessern kostet anteilig und stellt wieder her
  const fix = B.options('bruch').find(o => o.art === 'steg'); assert.equal(fix.repair, true); assert.ok(fix.cost.bretter >= 1 && fix.cost.bretter < K.secure.steg.cost.bretter + 1);
  assert.equal(B.secure('bruch', 'steg').ok, true); assert.ok(g.run(1500, () => seg(g, 'bruch').arten.steg === 1) >= 0);
  for (let i = 0; i < 12; i++) B.winter();
  assert.deepEqual(seg(g, 'bruch').arten, {}, 'ohne Pflege verfallen'); assert.equal(seg(g, 'bruch').sicher, 0); assert.ok(count() > after * 1.5);
});

test('Bautrupp kehrt bei Wettersturz um (oder wartet im Biwak) und setzt danach fort', () => {
  const g = boot(hgAlm()), B = g.Sim.berg, S = g.S(), T = g.Terrain; quiet(g); rich(g); S.frozenClock = true; S.clock = 9;
  assert.equal(B.secure('joch', 'seil').ok, true);
  assert.ok(g.run(400, () => duty(g, 'steigbau').some(a => a.anim === 'work')) >= 0, 'der Trupp arbeitet am Jochsteig');
  g.run(20); const crew = duty(g, 'steigbau'), left = seg(g, 'joch').job.left; assert.ok(left < 1 && left > 0.2, 'Rest ' + left);
  B.wettersturz({ warn: 0, dur: 260 });
  assert.match(B.secure('firn', 'verbau').why, /Wettersturz/);
  assert.ok(g.run(200, () => crew.every(a => T.ice(a.x, a.z) === 0 && a.z > T.glacier.zG)) >= 0, 'alle sind vom Gletscher herunter');
  assert.ok(crew.every(a => a.duty && a.duty.k === 'steigbau'), 'der Auftrag bleibt bestehen'); assert.ok(Math.abs(seg(g, 'joch').job.left - left) < 0.25, 'im Sturm wird nicht weitergebaut');
  assert.ok(g.run(300, () => !B.storm()) >= 0); B.setSnow(0);
  assert.ok(g.run(2500, () => seg(g, 'joch').arten.seil === 1) >= 0, 'nach dem Sturm wird fertig gebaut');
  // mit Biwak auf halbem Weg wartet der Trupp dort
  B.secure('zunge', 'biwak'); g.run(2500, () => !seg(g, 'zunge').job); assert.equal(seg(g, 'zunge').arten.biwak, 1);
  B.secure('joch', 'verbau'); g.run(500, () => duty(g, 'steigbau').some(a => a.anim === 'work'));
  B.wettersturz({ warn: 0, dur: 200 });
  assert.ok(g.run(190, () => duty(g, 'steigbau').some(a => /Biwak/.test(a.status))) >= 0, 'Schutz im Biwak');
  // Sonderauftrag sauber: Krankheit o. Ä. nimmt einen Mann aus dem Trupp, ein anderer rückt nach
  B.endStorm(); B.setSnow(0); const one = duty(g, 'steigbau')[0]; g.Sim.X.endDuty(one, 'krank'); one.sick = 100; one.plan = [];
  assert.ok(g.run(3000, () => seg(g, 'joch').arten.verbau === 1) >= 0);
});

test('Gipfelkreuz: Etappen bis zur Weihe, Wirkung auf Glaube und Ruf, Blitzschaden und Reparatur', () => {
  const g = boot(hgAlm({ clock: 7 })), B = g.Sim.berg, S = g.S(), Z = g.BALANCE.berg.kreuz, G = g.Terrain.summit; quiet(g);
  const log = []; g.Bus.on('berg:kreuz', k => { if (log[log.length - 1] !== k.stage) log.push(k.stage); });
  let weihe = 0; g.Bus.on('berg:weihe', () => weihe++);
  S.res.bretter = 5; assert.match(B.kreuzStart().why, /Material/); rich(g); klettersteig(g);
  const rep0 = g.Sim.gaeste.reputation(), b0 = S.res.bretter;
  assert.equal(B.kreuzStart().ok, true); assert.equal(S.res.bretter, b0 - Z.cost.bretter); assert.equal(B.kreuzStart().ok, false);
  assert.equal(B.kreuz().stage, 'zimmern');
  assert.ok(g.run(600, () => B.kreuz().st === 2) >= 0, 'Balken gezimmert'); assert.ok(g.toasts.some(t => /Traglasten/.test(t)));
  // hinauftragen: Träger steigen sichtbar mit Balken auf den Gipfel
  assert.ok(g.run(300, () => duty(g, 'kreuz').some(a => a.duty.load && a.carry === 'stamm' && a.z < g.Terrain.glacier.zG)) >= 0, 'Träger mit Balken am Gletscher');
  assert.ok(duty(g, 'kreuz').length <= Z.traeger);
  const tUp = g.run(5000, () => B.kreuz().balken >= 1); assert.ok(tUp >= 0); const c = duty(g, 'kreuz').find(a => Math.hypot(a.x - G.x, a.z - G.z) < 8); assert.ok(c, 'ein Träger steht am Gipfel');
  assert.ok(B.kreuz().progress > 0.2 && B.kreuz().progress < 0.7);
  assert.ok(g.run(20000, () => B.kreuz().st === 3) >= 0, 'alle Balken oben'); assert.equal(B.kreuz().balken, Z.balken);
  assert.ok(g.run(20000, () => B.kreuz().st === 4) >= 0, 'aufgerichtet'); assert.equal(S.needs.faith <= 81, true);
  assert.ok(g.run(3000, () => duty(g, 'kreuz').length === 0) >= 0);
  // Weihe am nächsten Vormittag
  assert.ok(g.run(1500, () => B.kreuz().st === 5) >= 0, 'geweiht'); assert.ok(S.clock >= 9 && S.clock < 17); assert.equal(weihe, 1);
  assert.deepEqual(log, ['zimmern', 'tragen', 'aufrichten', 'weihe', 'steht']);
  assert.equal(g.Sim.gaeste.reputation(), Math.min(100, rep0 + Z.ruf)); assert.equal(g.Sim.stat('berg.kreuz'), 1); assert.ok(g.Sim.stat('berg.gipfel') >= Z.balken); assert.ok(B.kreuz().buch >= Z.balken);
  g.run(40); assert.ok(S.needs.faith > 90, 'Glaube ' + S.needs.faith);
  // mehr Wanderer wollen auf den Gipfel; das Gipfelbuch zählt sie
  g.put('wirtshaus', -6, 30); S.clock = 9; let gipfel = 0; for (let i = 0; i < 60; i++) for (const q of g.Sim.gaeste.spawn(1, { goal: 'einkehr' })) if (q.goal === 'gipfel') gipfel++;
  assert.ok(gipfel > 8 && gipfel < 35, 'Gipfelgeher ' + gipfel);
  const buch = B.kreuz().buch; S.guests[0].summited = true; g.run(3); assert.equal(B.kreuz().buch, buch + 1);
  S.guests.length = 0;
  // Blitzschlag: beschädigt, unter der Hälfte kein Trost; Ausbessern als Arbeit am Gipfel
  assert.equal(B.kreuzRepair().ok, false); assert.equal(B.kreuzHit(0.7), true); assert.ok(B.kreuz().hp < 0.5);
  g.run(60); assert.ok(S.needs.faith < 85, 'beschädigt: Glaube ' + S.needs.faith);
  S.clock = 8; assert.equal(B.kreuzRepair().ok, true); assert.equal(B.kreuz().fix, true);
  assert.ok(g.run(3000, () => B.kreuz().hp === 1) >= 0, 'ausgebessert'); assert.ok(g.run(2000, () => duty(g, 'kreuz').length === 0) >= 0);
  g.run(60); assert.ok(S.needs.faith > 90);
  // im Endlosspiel schlägt der Blitz von selbst ein
  const old = Z.blitz; Z.blitz = 1; g.Bus.emit('lightning', 0, 0); Z.blitz = old; assert.ok(B.kreuz().hp < 1);
});

test('Träger kehren bei Wettersturz um; Speichern/Laden mitten im Hinauftragen', () => {
  const g = boot(hgAlm({ clock: 7 })), B = g.Sim.berg, S = g.S(), T = g.Terrain; quiet(g); rich(g); klettersteig(g); S.frozenClock = true;
  B.kreuzStart(); g.run(600, () => B.kreuz().st === 2);
  assert.ok(g.run(600, () => duty(g, 'kreuz').some(a => a.duty.load && a.z < T.glacier.zG - 30)) >= 0);
  const json = g.Sim.serialize();
  B.wettersturz({ warn: 0, dur: 420 });
  assert.ok(g.run(400, () => duty(g, 'kreuz').every(a => a.z > T.glacier.zG - 4)) >= 0, 'die Träger sind umgekehrt'); assert.equal(B.kreuz().st, 2);
  // Laden: Landschaft, Etappe und Träger sind wieder da, es geht bis zur Weihe weiter
  const h = boot(LEER); h.Sim.load(json); const HB = h.Sim.berg, HS = h.S();
  assert.equal(h.Terrain.map.land, 'hochgebirge'); assert.deepEqual(HS.map, { size: 'mittel', seed: 4711, land: 'hochgebirge' }); assert.deepEqual(fingerprint(h), fingerprint(g));
  assert.equal(HB.kreuz().st, 2); const tr = HS.agents.filter(a => a.duty && a.duty.k === 'kreuz'); assert.ok(tr.some(a => a.duty.load && a.carry === 'stamm'));
  HS.berg.wsGap = 1e9; h.Sim.events.random(false);
  assert.ok(h.run(30000, () => HB.kreuz().st === 4) >= 0, 'nach dem Laden wird weitergebaut'); assert.equal(HB.kreuzWeihe(), true); assert.equal(HB.kreuz().stage, 'steht');
  assert.equal(JSON.stringify(JSON.parse(h.Sim.serialize())), h.Sim.serialize());
});

test('Auf der Alm: Gipfelkreuz am Hausberg, Wegsicherung des Anstiegs, Wettersturz auf Abruf – ohne Fehler', () => {
  const g = boot(alm({ clock: 7 })), B = g.Sim.berg, S = g.S(); g.Sim.events.random(false); rich(g); S.frozenClock = true;
  assert.equal(B.secure('schrofen', 'seil').ok, true); assert.ok(g.run(6000, () => seg(g, 'schrofen').arten.seil === 1) >= 0, 'Drahtseil in den Schrofen'); klettersteig(g);
  assert.equal(B.kreuzStart().ok, true);
  assert.ok(g.run(60000, () => B.kreuz().st === 4) >= 0, 'Kreuz am Hausberg aufgerichtet'); assert.equal(B.kreuzWeihe(), true);
  g.run(40); assert.ok(S.needs.faith > 90); assert.equal(B.kreuz().name, 'Hausberg');
  assert.ok(g.run(4000, () => duty(g, 'kreuz').length === 0 && S.agents.every(a => g.Terrain.inPlay(a.x, a.z))) >= 0, 'alle sind wieder auf der Alm');
  B.wettersturz({ warn: 5, dur: 120 }); g.run(60); assert.equal(S.weather.type, 'wettersturz'); assert.equal(B.passOpen(), false); g.run(200); assert.equal(B.storm(), null);
  B.winter(); assert.ok(seg(g, 'schrofen').arten.seil < 1);
  S.frozenClock = false; g.run(1500);
});

test('Wanderer nehmen den markierten Steig zum Joch; ein gestürzter Wanderer lässt sich bergen', () => {
  const g = boot(hgAlm({ clock: 9 })), B = g.Sim.berg, S = g.S(), T = g.Terrain; quiet(g); klettersteig(g); g.put('wirtshaus', -6, 30);
  const w = g.Sim.gaeste.spawn(1, { goal: 'gipfel', arrived: true })[0]; assert.ok(w);
  assert.ok(g.run(900, () => w.state === 'walk' && /Hausberg|aufi|auf/.test(w.status || '') && w.z < T.glacier.zS) >= 0 || w.summited || w.state === 'away', 'der Wanderer steigt auf');
  let off = 0; g.run(400, () => { if (w.state === 'walk' && T.ice(w.x, w.z) > 0.5 && !T.onRoute(w.x, w.z, 6)) off++; return w.state === 'away' || w.summited; });
  assert.equal(off, 0, 'auf dem Eis bleibt er am Steig'); assert.equal(B.falls().length, 0);
  // Sturz und Bergung eines Wanderers
  const v = g.Sim.gaeste.spawn(1, { goal: 'einkehr' })[0], c = T.crevasses[0];
  assert.ok(g.run(600, () => { if (!B.falls().length) { v.x = c.x; v.z = c.z; v.state = 'walk'; v.path = [[c.x, c.z - 400]]; v.pi = 0; } return B.falls().length > 0; }) >= 0, 'der Wanderer stürzt abseits des Steigs');
  assert.equal(B.falls()[0].kind, 'gast'); assert.ok(g.run(290, () => B.falls().length === 0) >= 0); assert.ok(S.guests.includes(v)); assert.equal(g.Sim.stat('berg.gerettet'), 1);
});

test('Endlosspiel im Hochgebirge: mehrere Spieltage mit allen Modulen ohne Fehler; Spielstand bleibt sauberes JSON', () => {
  const g = boot(hgAlm({ clock: 6 })), S = g.S(); rich(g); S.ev.cool = 0; S.berg.wsGap = 0;
  for (const t of ['wirtshaus', 'fischer', 'jagdhuette', 'feuerstelle', 'wetterhahn', 'huehnerstall', 'kueche', 'waffenkammer', 'friedhof']) if (g.BUILDINGS[t] && g.BUILDINGS[t].cost) g.put(t, 0, 24);
  klettersteig(g); g.Sim.berg.kreuzStart(); g.Sim.berg.secure('zunge', 'stangen');
  if (g.Sim.kampf) g.Sim.kampf.spawn('wolf', 2);
  for (let d = 0; d < 4; d++) {
    g.run(g.BALANCE.dayLength * 0.7);
    if (d === 1) g.Sim.berg.wettersturz({ warn: 20, dur: 300 });
    if (d === 2) { g.Sim.events.trigger('flood', { warn: 0 }); g.Sim.berg.hazard('rockfall'); }
    const json = g.Sim.serialize(); assert.ok(!/NaN|undefined/.test(json)); assert.equal(JSON.stringify(JSON.parse(json)), json);
    for (const a of S.agents) assert.ok(Number.isFinite(a.x) && Number.isFinite(a.z), a.name);
  }
  assert.ok(S.day >= 3); assert.ok(S.agents.length >= 2);
  const json = g.Sim.serialize(), h = boot(LEER); h.Sim.load(json); assert.equal(h.Terrain.map.land, 'hochgebirge'); h.run(300);
});

test('Wechsel der Landschaft im selben Prozess: keine Reste (Alm ↔ Hochgebirge ↔ Laden)', () => {
  const ref = boot(LEER), fpK = fingerprint(ref), g = boot(hgAlm()), T = g.Terrain, B = g.Sim.berg; quiet(g); rich(g);
  const fpH = fingerprint(g);
  B.wettersturz({ warn: 0, dur: 500 }); B.secure('zunge', 'stangen'); B.kreuzStart(); g.run(60);
  const c = T.crevasses[0], v = g.S().agents[3]; v.plan = [g.Sim.X.wait(999)]; g.run(300, () => { if (!B.falls().length) { v.x = c.x; v.z = c.z; } return B.falls().length > 0; });
  const save = g.Sim.serialize();
  // → Alm klein: Karte wie eh und je, Zustand frisch, nichts vom Gletscher übrig
  g.Sim.newGame({ id: 'test', season: 'sommer', start: Object.assign({ buildings: [], res: {} }, LEER), steps: [] });
  assert.deepEqual(fingerprint(g), fpK); assert.equal(T.map.land, 'alm'); assert.equal(T.pass, null); assert.equal(T.ice(c.x, c.z), 0); assert.deepEqual(T.crevasses, []); assert.equal(T.streams[0].name, 'Bergbach'); assert.equal(T.streams[0].from, undefined);
  assert.equal(B.storm(), null); assert.equal(B.snow(), 0); assert.deepEqual(B.falls(), []); assert.equal(B.kreuz().st, 0); assert.deepEqual(B.segments().map(s => s.id), ['kar', 'schrofen', 'rinne', 'grat']); assert.equal(g.S().weather.type, 'clear');
  assert.deepEqual(g.Sim.almen.SITES.map(s => s.id), ['west', 'ost']); g.run(60);
  // → zurück ins Hochgebirge (Laden), → Alm mittel, → Hochgebirge groß
  g.Sim.load(save); assert.deepEqual(fingerprint(g), fpH); assert.equal(B.storm().phase, 'run'); assert.equal(B.falls().length, 1); assert.equal(B.kreuz().st, 1); g.run(120);
  g.Sim.newGame({ id: 'test', season: 'sommer', mode: 'endless', map: 'mittel', start: Object.assign({ buildings: [], res: {} }, LEER), steps: [] }); assert.equal(T.map.land, 'alm'); assert.equal(T.terrace, -88); assert.equal(T.lakes.length, 0); g.run(60);
  g.Sim.newGame({ id: 'test', season: 'sommer', mode: 'endless', map: { size: 'gross', land: 'hochgebirge' }, start: Object.assign({ buildings: [], res: {} }, LEER), steps: [] });
  assert.equal(T.PLAY_R, 198); assert.ok(T.pass.z < -180); assert.equal(g.S().berg.falls.length, 0); g.run(60);
  // Laden schlägt fehl → die vorige Landschaft steht wieder
  assert.throws(() => g.Sim.load('{"kaputt":'), /./); assert.equal(T.map.land, 'hochgebirge'); assert.equal(T.map.size, 'gross'); g.run(30);
});

// ---------------------------------------------------------------------------
// Zusammenspiel mit dem echten Schafe-Modul (2h_schafe.js): Trieb über den Pass, Wettersturz, Sicherung, Bergführer, Hund
// ---------------------------------------------------------------------------
function mitSchafen(extra, n = 20, seed = 1) {
  const g = boot(hgAlm(extra), seed); quiet(g);
  const fold = g.put('schaeferei', -12, 30); g.run(2.5);
  assert.ok(fold.worker, 'die Schäferei hat einen Schäfer');
  g.Sim.schafe.add(n, { f: fold.id, wool: 0.2 });
  return Object.assign(g, { fold, sf: g.Sim.schafe });
}
const triebEnde = (g, sec = 2500, each) => { let res = null; g.Bus.on('trieb:end', r => { res = r; }); const t = g.run(sec, () => { if (each) each(); return !!res; }); assert.ok(t >= 0, 'der Trieb endet'); return res; };

test('Schaftrieb über das Joch (echtes Schafe-Modul): geht über den markierten Steig, kommt an und bringt den Passpreis', () => {
  const g = mitSchafen({ clock: 6 }), T = g.Terrain, S = g.S();
  const p = g.sf.trieb.plan({ von: g.fold.id, ziel: 'pass' }); assert.equal(p.ok, true, p.why); assert.equal(p.ziel, 'pass'); assert.ok(p.len > 150, 'Weg ' + p.len);
  assert.ok(g.sf.trieb.start({ von: g.fold.id, ziel: 'pass' }));
  let onIce = 0, off = 0, far = 0;
  const res = triebEnde(g, 3000, () => { const t = S.schafe.trieb; if (!t) return; far = Math.min(far, t.z); if (T.ice(t.x, t.z) > 0.5) { onIce++; if (!T.onRoute(t.x, t.z, 4)) off++; } });
  assert.equal(res.ok, true, JSON.stringify(res)); assert.equal(res.ziel, 'pass'); assert.ok(res.sold > 10, 'verkauft ' + res.sold); assert.ok(res.taler >= res.sold * g.BALANCE.schafe.trieb.passPrice * 0.9);
  assert.ok(onIce > 100 && off === 0, `der Trupp bleibt auf dem Eis am Steig (${onIce} Schritte, ${off} daneben)`); assert.ok(far < T.pass.z + 8, 'bis ans Joch');
  assert.equal(g.Sim.berg.falls().length, 0, 'kein Hirte stürzt am Steig');
  // bei geschlossenem Pass geht kein Trieb los
  g.Sim.berg.setSnow(1); assert.match(g.sf.trieb.plan({ von: g.fold.id, ziel: 'pass', zweck: 'holen', kauf: 2 }).why, /gesperrt/);
});

test('Wettersturz und Trieb: das Schafe-Modul erfährt Beginn und Ende, der Trieb muss sich entscheiden; kein Sturm durch das Ende-Ereignis', () => {
  const g = mitSchafen({ clock: 6 }), B = g.Sim.berg, S = g.S();
  // Warnung allein löst beim Schafe-Modul noch nichts aus
  B.wettersturz({ warn: 30, dur: 120 }); assert.equal(S.schafe.sturz, 0); B.endStorm(); assert.equal(S.schafe.sturz, 0, 'das Ende-Ereignis startet keinen Sturm');
  assert.ok(g.sf.trieb.start({ von: g.fold.id, ziel: 'pass' }));
  let dec = 0; g.Bus.on('trieb:decide', () => dec++);
  assert.ok(g.run(900, () => { const t = S.schafe.trieb; return !!t && t.phase === 'hin' && g.Terrain.ice(t.x, t.z) > 0.5; }) >= 0, 'der Trieb ist auf dem Gletscher');
  B.wettersturz({ warn: 0, dur: 300 });
  assert.ok(S.schafe.sturz > 250 && S.schafe.sturz <= 300, 'Dauer kommt beim Schafe-Modul an: ' + S.schafe.sturz); assert.equal(B.passOpen(), false);
  assert.ok(g.run(60, () => dec > 0) >= 0, 'Entscheidung verlangt'); assert.ok(g.sf.trieb.status().decision);
  assert.equal(g.sf.trieb.decide('umkehr'), true);
  const res = triebEnde(g, 3000); assert.equal(res.abbruch, true); assert.equal(res.sold, 0);
  B.endStorm(); assert.equal(S.schafe.sturz, 0, 'Ende kommt an'); g.run(30); assert.equal(S.schafe.sturz, 0);
  // der Sturm endet von selbst: auch dann ist beim Schafe-Modul Schluss
  B.wettersturz({ warn: 0, dur: 60 }); g.run(80); assert.equal(B.storm(), null); assert.ok(S.schafe.sturz <= 0.5);
});

test('Trieb bei Neuschnee: der gesicherte Steig kostet deutlich weniger Schafe als der ungesicherte; mit Hund und Führer geht es auch ohne', () => {
  const run = (secure, helpers, seed) => {
    const g = mitSchafen({ clock: 6 }, 24, seed), B = g.Sim.berg, S = g.S(), W = g.BALANCE.berg.ws; W.passSnow = 2;   // der Pass bleibt trotz Neuschnee offen (nur für diesen Vergleich)
    if (secure) for (const id of ['zunge', 'bruch']) S.berg.seg[id] = { s: { steg: 1, stangen: 1 }, job: null };
    if (helpers) { g.sf.addDog(g.fold.id); const a = g.Sim.X.addAgent({ name: 'Führer', look: 'knecht', x: -6, z: 8 }); assert.equal(g.sf.setGuide(a.id), true); }
    B.setSnow(0.5); assert.ok(g.sf.trieb.start({ von: g.fold.id, ziel: 'pass' }), 'Start');
    const res = triebEnde(g, 4000, () => { S.berg.snow = 0.5; }); W.passSnow = 0.6;
    return (res.why && res.why.spalte) || 0;
  };
  let bare = 0, safe = 0, led = 0;
  for (const seed of [1, 2, 3, 4]) { bare += run(false, false, seed); safe += run(true, false, seed); led += run(false, true, seed); }
  assert.ok(bare >= 6, 'ungesichert stürzen Schafe in die Spalten: ' + bare);
  assert.ok(safe <= bare * 0.4, `gesichert ${safe} gegen ungesichert ${bare}`); assert.ok(led <= bare * 0.4, `mit Hund und Führer ${led} gegen ${bare}`);
});

test('Bergführer und Hund: der Führer baut am Steig und am Kreuz mit und nimmt danach seinen Dienst wieder auf; Hund und Führer verkürzen die Bergung', () => {
  const g = mitSchafen({ clock: 7 }, 8), B = g.Sim.berg, S = g.S(), K = g.BALANCE.berg; rich(g); S.frozenClock = true;
  const f = g.Sim.X.addAgent({ name: 'Naz', look: 'knecht', x: -6, z: 8 }); assert.equal(g.sf.setGuide(f.id), true); assert.equal(g.sf.guide(), f);
  // Wegsicherung: der Führer ist der Erste im Trupp
  assert.equal(B.secure('zunge', 'stangen').ok, true); g.run(4);
  assert.equal(f.duty.k, 'steigbau'); assert.deepEqual(f.duty.back, { k: 'fuehrer' }); assert.equal(S.schafe.guide, f.id);
  assert.ok(g.run(1500, () => seg(g, 'zunge').arten.stangen === 1) >= 0); g.run(20);
  assert.equal(f.duty.k, 'fuehrer', 'der Dienst als Bergführer lebt wieder auf'); assert.equal(g.sf.guide(), f);
  // Gipfelkreuz: er arbeitet mit, danach ist er wieder Bergführer
  klettersteig(g); B.kreuzStart(); assert.ok(g.run(900, () => B.kreuz().st >= 1 && f.duty.k === 'kreuz') >= 0, 'der Führer arbeitet am Kreuz mit');
  assert.ok(g.run(20000, () => B.kreuz().st >= 4) >= 0); g.run(300); assert.equal(f.duty.k, 'fuehrer'); assert.equal(duty(g, 'kreuz').length, 0);
  // am Seil des Führers stürzt niemand; Hund und Führer verkürzen die Bergung
  const c = g.Terrain.crevasses[0]; let n = 0; for (let i = 0; i < 3000; i++) if (B.check({ x: c.x, z: c.z, roped: true }, 0.5)) n++; assert.equal(n, 0);
  assert.equal(g.sf.rescueFactor(), 0.7); g.sf.addDog(g.fold.id); assert.equal(g.sf.rescueFactor(), 0.35);
  B.autoRescue(false); const v = S.agents.find(a => a.base === 'knecht' && !a.duty && a !== f); v.plan = [g.Sim.X.wait(9999)];
  assert.ok(g.run(600, () => { if (!B.falls().length) { v.x = c.x; v.z = c.z; } return B.falls().length > 0; }) >= 0);
  const h = B.rescue(); assert.equal(h, f, 'der Bergführer rückt als Erster aus'); assert.equal(f.duty.k, 'bergung');
  assert.ok(g.run(250, () => f.plan.some(p => p.k === 'anim' && p.s && /Seil/.test(p.s))) >= 0);
  const step = f.plan.find(p => p.k === 'anim'); assert.ok(step.t <= K.fall.rescue * 0.35 + 0.01, 'Bergung dauert nur ' + step.t);
  assert.ok(g.run(200, () => B.falls().length === 0) >= 0); assert.ok(S.agents.includes(v)); assert.equal(f.duty.k, 'fuehrer');
});
