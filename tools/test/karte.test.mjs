// Wählbare Kartengröße: „klein“ bleibt bitgleich, „mittel“ und „groß“ sind spielbar (Wege, Standorte, Almen, Module, Speichern/Laden).
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';
import { fingerprint } from './karte-fp.mjs';

// Fingerabdruck der ursprünglichen Karte (aufgenommen vor dem Umbau auf wählbare Größen: node tools/test/karte-fp.mjs)
const KLEIN = {
  heights: '58b68fab0a48cd7f', raw: 'f12fe074d856aea7', nav: '8c72cfd2d87a646c', water: '281869b184511a54',
  trees: 'cf109eae3f0ea0f4', nTrees: 6074, playTrees: 3486, rocks: 'e6bdd27918a64f07', nRocks: 949,
  bushes: '3562702f3078aac8', nBushes: 9, misc: 'b549b0007028caed', path: 'dee838d8f7cadb5b',
};
const LEER = { clock: 8, weather: 'clear' };
// Aufstellung des Endlosspiels (MISSIONS.endlos) als freie Startaufstellung mit wählbarer Karte
const endlos = (g0, map, extra) => Object.assign({ mode: 'endless', seasons: true, map }, JSON.parse(JSON.stringify(g0.MISSIONS.endlos.start)), extra);
const plen = (p, ax, az) => { let l = 0, x = ax, z = az; for (const q of p) { l += Math.hypot(q[0] - x, q[1] - z); x = q[0]; z = q[1]; } return l; };
// Ist der Weg begehbar? (keine gesperrte Zelle unterwegs; Waten durch den Bach ist erlaubt)
function walkable(g, p, ax, az) {
  let x = ax, z = az;
  for (const q of p) {
    const d = Math.hypot(q[0] - x, q[1] - z), n = Math.ceil(d / 0.8);   // dieselbe Abtastung wie die Sichtlinienprüfung der Wegsuche
    for (let i = 1; i < n; i++) { const t = i / n, px = x + (q[0] - x) * t, pz = z + (q[1] - z) * t; if (d * t >= 1.6 && d * (1 - t) >= 1.6 && g.Sim.X.blocked(px, pz)) return false; }
    x = q[0]; z = q[1];
  }
  return true;
}
// Nächster Bauplatz nach den echten Regeln (mit Alm-Regeln), sonst null
function near(g, type, cx, cz, rots = [0]) {
  for (let r = 0; r < 40; r += 1) for (let a = 0; a < 6.28; a += 0.3) for (const rot of rots) {
    const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r);
    if (g.Sim.canPlace(type, x, z, rot).ok) return g.Sim.place(type, x, z, rot);
  }
  return null;
}

// Abwarten, bis alles Gebaute fertig ist – Bauplätze im Wald werden zuerst gerodet (Modul Wald), das dauert
const built = g => assert.ok(g.run(2400, () => g.S().buildings.every(b => b.prog >= 1)) >= 0, 'alles fertig gebaut: ' + g.S().buildings.filter(b => b.prog < 1).map(b => b.type + (b.rod ? ` (Rodung, noch ${b.rod.left.length})` : '')).join(', '));

test('Karte „klein“ ist unverändert: Höhen, Wegegitter, Bäume, Felsen, Sträucher (Prüfsummen)', () => {
  const g = boot(LEER);
  assert.deepEqual(fingerprint(g), KLEIN);
  assert.deepEqual(g.S().map, { size: 'klein', seed: 4711, land: 'alm' });
  assert.equal(g.Terrain.PLAY_R, 102); assert.equal(g.Terrain.HALF, 128); assert.equal(g.Sim.X.VALLEY.z, 128);
  assert.deepEqual(g.Sim.almen.SITES.map(s => s.id), ['west', 'ost']);
  assert.equal(g.Terrain.streams.length, 1);
});

test('Tutorial, Titelbild, Endlosspiel ohne Wahl und alle Missionen spielen auf „klein“', () => {
  const g = boot();
  assert.equal(g.S().map.size, 'klein');
  for (const id of Object.keys(g.MISSIONS)) { assert.equal(g.MISSIONS[id].map, undefined, id); }
  g.Sim.newGame(g.MISSIONS.menu); assert.equal(g.Terrain.map.size, 'klein');
  g.Sim.newGame(g.MISSIONS.endlos); assert.equal(g.Terrain.map.size, 'klein');
  assert.deepEqual(fingerprintOhneStart(g), KLEIN_OHNE_NAV());
  // Missionen können künftig ihre Karte nennen
  g.Sim.newGame(Object.assign({}, g.MISSIONS.endlos, { map: 'mittel' })); assert.equal(g.S().map.size, 'mittel'); assert.equal(g.Terrain.PLAY_R, 150);
  g.Sim.newGame(Object.assign({}, g.MISSIONS.endlos, { map: 'gibtsnicht' })); assert.equal(g.S().map.size, 'klein');
});
// Mit Startgebäuden weicht nur das Wegegitter ab (Gebäude sperren Zellen) – alles Übrige muss stimmen
const strip = f => { const o = Object.assign({}, f); delete o.nav; delete o.path; return o; };
const fingerprintOhneStart = g => strip(fingerprint(g)), KLEIN_OHNE_NAV = () => strip(KLEIN);

for (const size of ['mittel', 'gross']) {
  test(`Karte „${size}“: größere Spielfläche, Bach und Saumpfad, Tal-Eingang, mehr Wald und Holunder`, () => {
    const k = boot(LEER), g = boot(Object.assign({ map: size }, LEER)), T = g.Terrain, X = g.Sim.X, R = T.PLAY_R;
    assert.equal(g.S().map.size, size);
    assert.ok(R >= (size === 'gross' ? 190 : 145), 'Spielradius ' + R);
    assert.ok(T.inPlay(R - 8, 0) && T.inPlay(0, -(R - 8)) && T.inPlay(-(R - 8), 0) && T.inPlay(0, R - 2), 'Spielfläche reicht bis an den neuen Rand');
    assert.ok(!k.Terrain.inPlay(R - 8, 0), 'auf klein liegt dieselbe Stelle draußen');
    // begehbare Fläche wächst deutlich
    const area = q => { let n = 0; for (let z = -220; z <= 220; z += 4) for (let x = -220; x <= 220; x += 4) if (!q.Sim.X.blocked(x, z)) n++; return n; };
    assert.ok(area(g) > area(k) * (size === 'gross' ? 3.2 : 1.9), `Fläche ${area(g)} gegen ${area(k)}`);
    // Bach über die ganze Länge, Saumpfad bis zum Tal-Eingang
    for (let z = -(R - 6); z <= R; z += 9) { assert.ok(T.isWater(T.streamX(z), z), 'Bach bei z=' + z); assert.ok(T.h(T.streamX(z), z) < T.h(T.streamX(z) + 7, z), 'Bachbett liegt tiefer, z=' + z); }
    for (let z = 12; z <= R + 20; z += 9) assert.ok(T.onPath(T.pathX(z), z), 'Saumpfad bei z=' + z);
    assert.equal(X.VALLEY.z, R + 26); assert.equal(T.valleyZ, R + 26);
    assert.ok(T.h(T.pathX(X.VALLEY.z), X.VALLEY.z) < T.h(0, 0) - 5, 'der Tal-Eingang liegt unterhalb der Alm');
    // mehr Wald, mehr Holunder, mehr Fischabschnitte
    assert.ok(g.World.playTreeCount > k.World.playTreeCount * 1.4, `Bäume ${g.World.playTreeCount}`);
    assert.ok(g.World.bushes.length >= k.World.bushes.length + 12, `Holunder ${g.World.bushes.length}`);
    assert.equal(g.S().bushes.length, g.World.bushes.length);
    for (const b of g.World.bushes) assert.ok(T.inPlay(b.x, b.z) && !T.isWater(b.x, b.z), 'Holunder auf der Spielfläche');
    assert.ok(g.S().fish.length > k.S().fish.length, 'längerer Bach = mehr Fischabschnitte');
    assert.equal(g.S().fish.length, g.Sim.nahrung.sections().length);
    for (let i = 0; i < g.World.playTreeCount; i++) { const t = g.World.trees[i]; assert.ok(Math.abs(t.x) <= T.HALF && Math.abs(t.z) <= T.HALF); }
  });

  test(`Karte „${size}“: Startgebäude platzierbar, Weg vom Tal zum Almhaus, Wegsuche quer über die Karte in vertretbarer Zeit`, () => {
    const g0 = boot(Object.assign({ map: size }, LEER)), start = g0.MISSIONS.endlos.start;
    for (const b of start.buildings) { const c = g0.Sim.canPlace(b.type, b.x, b.z, b.rot, { ignoreAlm: true }); assert.ok(c.ok, `${b.type}: ${c.why}`); g0.Sim.place(b.type, b.x, b.z, b.rot, { free: true, instant: true }); }
    const g = boot(endlos(g0, size)), T = g.Terrain, X = g.Sim.X, R = T.PLAY_R, S = g.S();
    const alm = S.buildings.find(b => b.type === 'almhaus'), door = g.Sim.doorOf(alm);
    // Tal → Almhaus: der Saumpfad führt herauf, das letzte Stück ist ein begehbarer Weg bis vor die Tür
    const trail = X.trailFromValley(door[0], door[1]), top = trail.findIndex(p => p[1] < 20);
    assert.ok(trail[0][1] > R + 15, 'beginnt im Tal'); assert.deepEqual(trail[trail.length - 1], door);
    assert.ok(top > 10 && walkable(g, trail.slice(top), trail[top - 1][0], trail[top - 1][1]), 'Weg vom Pfadende zum Almhaus ist frei');
    // ein Knecht kommt wirklich an
    const h = g.put('wohnhuette', 10, -18); g.S().immT = 0;
    assert.ok(g.run(400, () => g.S().agents.some(a => a.home === h.id && !a.arriving)) >= 0, 'Zuzug aus dem Tal kommt an');
    // quer über die Karte
    const E = R * 0.68, cases = [[-E, -E, E, E], [-(R - 12), 0, R - 12, 0], [0, -(R - 12), 0, R - 5], [E, -E, -E, E], [door[0], door[1], -(R - 14), 30]];
    const t0 = performance.now(); let n = 0;
    for (let rep = 0; rep < 10; rep++) for (const [ax, az, bx, bz] of cases) {
      const p = g.Sim.findPath(ax, az, bx, bz), e = p[p.length - 1]; n++;
      assert.ok(Math.hypot(e[0] - bx, e[1] - bz) < 6, 'Ziel erreicht'); assert.ok(walkable(g, p, ax, az), 'Weg ist begehbar');
      assert.ok(plen(p, ax, az) < Math.hypot(ax - bx, az - bz) * 1.6 + 20, 'kein unsinniger Umweg');
    }
    const ms = (performance.now() - t0) / n;
    assert.ok(ms < 40, `Wegsuche quer über die Karte: ${ms.toFixed(2)} ms je Weg`);
    // schlimmster Fall: das Ziel ist ringsum zugebaut – die Suche läuft die ganze Karte ab, bevor sie aufgibt. Auch das bleibt bezahlbar.
    const sz = g.BUILDINGS.wohnhuette.size, cx = -56, cz = 60;
    for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) if (dx || dz) g.Sim.place('wohnhuette', cx + dx * sz[0], cz + dz * sz[1], 0, { free: true, instant: true });
    assert.ok(!X.blocked(cx, cz), 'der Innenhof ist frei');
    const t1 = performance.now(), dead = g.Sim.findPath(R * 0.6, -R * 0.6, cx, cz), worst = performance.now() - t1;
    assert.deepEqual(dead, [[cx, cz]], 'kein Weg in den Innenhof (Luftlinie als Notlösung)');
    assert.ok(worst < 150, `Wegsuche zu einem unerreichbaren Ziel: ${worst.toFixed(1)} ms`);
    if (process.env.KARTE_ZEITEN) console.log(`${size}: ${ms.toFixed(2)} ms je Weg quer über die Karte, ${worst.toFixed(1)} ms für ein unerreichbares Ziel`);
  });

  test(`Karte „${size}“: jeder Standort laut Daten ist erreichbar und mit Almhütte gründbar (jenseits der Bäche erst mit Brücke)`, () => {
    const g0 = boot(LEER), g = boot(endlos(g0, size, { res: { taler: 500, bretter: 900, proviant: 900 } })), T = g.Terrain, A = g.Sim.almen;
    const door = g.Sim.doorOf(g.S().buildings.find(b => b.type === 'almhaus'));
    const ids = Object.keys(T.spots), want = ids.reduce((n, k) => n + T.spots[k].length, 0);
    assert.deepEqual(A.SITES.map(s => s.id).sort(), ['west'].concat(ids).sort());
    assert.ok(want >= (size === 'gross' ? 4 : 2), 'zusätzliche Standorte: ' + want);
    if (size === 'gross') { assert.equal(T.streams.length, 2); assert.ok(ids.includes('hoch') && ids.includes('wald')); }
    for (const k of ids) for (const s of T.spots[k]) {
      assert.equal(T.region(s[0], s[1]), k); assert.equal(A.siteOf(s[0], s[1]).id, k);
      const p = g.Sim.findPath(door[0], door[1], s[0], s[1]), e = p[p.length - 1];
      assert.ok(Math.hypot(e[0] - s[0], e[1] - s[1]) < 4 && walkable(g, p, door[0], door[1]), `Standort ${k} ist zu Fuß erreichbar`);
      assert.ok(g.Sim.canPlace('almhuette', s[0], s[1], 0, { ignoreAlm: true }).ok, `Almboden ${k} ist bebaubar`);
    }
    // ohne Brücke: Hochleger frei, alles jenseits eines Bachs gesperrt
    for (const site of A.SITES) for (const s of T.spots[site.id] || []) {
      const c = g.Sim.canPlace('almhuette', s[0], s[1], 0);
      if (site.needs) assert.match(c.why, /erst eine Brücke/, site.id); else assert.ok(c.ok, site.id + ': ' + c.why);
    }
    assert.ok(A.canFound(), 'der Hochleger lässt sich sofort gründen');
    // Brücken über jeden Bachlauf
    for (const st of T.streams) {
      const z = st.id === 'bach' ? -18 : 8, b = near(g, 'bruecke', st.x(z), z, [0, 1]);
      assert.ok(b, 'Brücke über den ' + st.name); assert.equal(T.streamNear(b.x, b.z).id, st.id);
    }
    built(g); for (const st of T.streams) assert.ok(A.bridgedOver(st.id), st.id);
    // nur die Brücke über den Bergbach erschließt das Ostufer, nur die über den Waldbach den Waldboden
    const huts = [];
    for (const k of ids) for (const s of T.spots[k]) { const h = near(g, 'almhuette', s[0], s[1]); assert.ok(h && Math.hypot(h.x - s[0], h.z - s[1]) < 12, `Almhütte am Standort ${k}`); huts.push([k, h]); }
    built(g);
    const list = A.list();
    assert.equal(list.length, 1 + want); assert.ok(list.every(a => a.founded));
    assert.equal(new Set(list.map(a => a.name)).size, list.length, 'jede Alm hat ihren eigenen Namen');
    assert.equal(list.find(a => a.site === 'hoch').name, 'Hochleger');
    assert.equal(list.find(a => a.site === 'ost').name, 'Bachalm');
    if (size === 'gross') { assert.equal(list.find(a => a.site === 'wald').name, 'Waldalm'); assert.equal(list.filter(a => a.site === 'ost').length, 2); assert.ok(list.length >= 5); }
    for (const n of list.map(a => a.name)) assert.ok(n === 'Heimalm' || A.NAMES.includes(n), n);
    assert.ok(!A.canFound(), 'alle Standorte sind vergeben'); assert.match(A.foundHint(), /keinen freien Standort/);
    // auf jeder neuen Alm lässt sich bauen, und die Leute finden hin
    for (const [k, h] of huts) {
      const w = near(g, 'wohnhuette', h.x + 14, h.z + 6); assert.ok(w, 'Wohnhütte auf der Alm am Standort ' + k);
      assert.equal(A.of(w.x, w.z).hut, h.id);
      const d = g.Sim.doorOf(w), p = g.Sim.findPath(door[0], door[1], d[0], d[1]);
      assert.ok(walkable(g, p, door[0], door[1]) && Math.hypot(p[p.length - 1][0] - d[0], p[p.length - 1][1] - d[1]) < 1);
    }
    // die Heimalm reicht nicht auf den Hochleger hinauf und nicht über den Waldbach
    assert.equal(A.of(-8, -3).name, 'Heimalm');
    // zwei Almen am selben Standort brauchen Abstand
    if (size === 'gross') { g.Sim.demolish(huts.find(q => q[0] === 'ost')[1].id); const o = huts.filter(q => q[0] === 'ost')[1][1]; assert.match(g.Sim.canPlace('almhuette', o.x + 20, o.z, 0).why, /Zu nah an der/); }
  });
}

test('Brücke über den Waldbach erschließt nur den Waldboden, die über den Bergbach nur das Ostufer', () => {
  const g0 = boot(LEER), g = boot(endlos(g0, 'gross', { res: { taler: 500, bretter: 900, proviant: 900 } })), T = g.Terrain, A = g.Sim.almen;
  const ost = T.spots.ost[0], wald = T.spots.wald[0];
  const b1 = near(g, 'bruecke', T.streams[1].x(8), 8, [0, 1]); built(g);
  assert.ok(b1 && A.bridged() && A.bridgedOver('wald') && !A.bridgedOver('bach'));
  assert.match(g.Sim.canPlace('almhuette', ost[0], ost[1], 0).why, /Jenseits des Bachs/);
  assert.ok(g.Sim.canPlace('almhuette', wald[0], wald[1], 0).ok);
  g.Sim.demolish(b1.id);
  assert.match(g.Sim.canPlace('almhuette', wald[0], wald[1], 0).why, /Jenseits des Waldbachs/);
  const b2 = near(g, 'bruecke', T.streamX(-18), -18, [0, 1]); built(g);
  assert.ok(b2 && A.bridgedOver('bach') && !A.bridgedOver('wald'));
  assert.ok(g.Sim.canPlace('almhuette', ost[0], ost[1], 0).ok);
  assert.match(g.Sim.canPlace('almhuette', wald[0], wald[1], 0).why, /Jenseits des Waldbachs/);
  // Fischer am Waldbach: auch dort gibt es Abschnitte und das Ufer gilt als „am Wasser“
  assert.ok(g.Sim.nahrung.sections().some(s => s.s === 1));
  assert.ok(g.Sim.nahrung.waterDist(T.streams[1].x(40) + 6, 40) < 6);
});

test('Endlosspiel auf „groß“ läuft mehrere Spieltage mit allen Modulen ohne Fehler', () => {
  const g0 = boot(LEER), g = boot(endlos(g0, 'gross', { res: { taler: 600, bretter: 900, proviant: 3000 }, knechte: 0 }), 7), T = g.Terrain, S = g.S(), R = T.PLAY_R;
  for (const m of ['kampf', 'events', 'nahrung', 'almen', 'gaeste', 'hof', 'jahr', 'komfort', 'kadaver']) assert.ok(g.Sim[m], 'Modul ' + m);
  for (const [t, x, z] of [['wohnhuette', 9, -19], ['wohnhuette', -22, -22], ['wohnhuette', 20, 18], ['holzfaeller', -42, -4], ['weide', 30, -24], ['stall', 28, -8], ['sennerei', 13, 1], ['kaesekeller', 2, -30], ['sudhuette', 17, 20], ['fischer', 36, -2], ['jagdhuette', -50, 20]]) g.put(t, x, z);
  near(g, 'bruecke', T.streamX(-18), -18, [0, 1]); near(g, 'bruecke', T.streams[1].x(8), 8, [0, 1]); built(g);
  for (const k in T.spots) for (const s of T.spots[k]) { const h = near(g, 'almhuette', s[0], s[1]); assert.ok(h, k); }
  built(g);
  for (const a of g.Sim.almen.list()) if (!a.home) { near(g, 'wohnhuette', a.x + 14, a.z + 6); near(g, 'holzfaeller', a.x - 16, a.z + 4); }
  built(g);
  S.res.taler = 400; const st = g.Sim.builtOf('stall')[0]; for (let i = 0; i < 4; i++) g.Sim.buyCow(st.id);
  const day0 = S.day;
  const all = () => S.agents.concat(S.cows, S.foes || [], S.game || [], S.guests || []);
  const check = () => { for (const e of all()) { assert.ok(Number.isFinite(e.x) && Number.isFinite(e.z), 'Position ist eine Zahl'); assert.ok(Math.hypot(e.x, e.z) < R + 40, `niemand verlässt die Karte (${e.name || e.kind}: ${e.x.toFixed(0)}, ${e.z.toFixed(0)})`); } };
  // Tag 1: Wölfe vom Waldrand der großen Karte, Wild, Wanderer
  const wolves = g.Sim.kampf.spawn('wolf', 3); assert.ok(wolves.length === 3);
  for (const w of wolves) assert.ok(Math.hypot(w.x, w.z) > 130 && T.inPlay(w.x, w.z), `Wolf kommt vom Rand der großen Karte (${Math.hypot(w.x, w.z).toFixed(0)} m)`);
  const game = g.Sim.nahrung.spawnGame(8); assert.ok(game.length >= 4); for (const q of game) assert.ok(T.inPlay(q.x, q.z));
  assert.ok(game.some(q => Math.hypot(q.x, q.z) > 110), 'Wild steht auch draußen auf der großen Karte');
  g.Sim.gaeste.spawn(3); g.run(720); check();
  // Tag 2: Hochwasser und Mure
  assert.ok(g.Sim.events.trigger('flood', { warn: 0 })); g.run(360); g.Sim.events.trigger('avalanche', { warn: 0 }); g.run(360); check();
  // Tag 3–5: einfach laufen lassen (Zufallsereignisse des Endlosspiels inklusive)
  for (let d = 0; d < 3; d++) { g.run(720); check(); }
  assert.ok(S.day >= day0 + 3, 'mehrere Spieltage vergangen: ' + (S.day - day0));
  assert.ok(g.Sim.stat('produced.bretter') > 0, 'die Holzfäller arbeiten');
  assert.ok(S.agents.length >= 2);
  assert.doesNotThrow(() => JSON.parse(g.Sim.serialize()));
  assert.equal(S.map.size, 'gross');
  // Wanderer zum Hausberg: der Nordausstieg liegt am Nordrand der großen Karte
  S.guests.length = 0; const gs = g.Sim.gaeste.spawn(1, { goal: 'gipfel' });
  if (gs && gs.length) { g.run(900, () => !S.guests.includes(gs[0]) || gs[0].z < -120); assert.ok(!S.guests.includes(gs[0]) || gs[0].z < -120, 'der Gipfelgänger zieht nach Norden über die große Karte'); }
});

test('Speichern und Laden stellt die richtige Karte wieder her – bevor der Zustand benutzt wird', () => {
  const g0 = boot(LEER), g = boot(endlos(g0, 'gross', { res: { taler: 500, bretter: 900, proviant: 900 } })), T = g.Terrain;
  near(g, 'bruecke', T.streams[1].x(8), 8, [0, 1]); built(g);
  const hut = near(g, 'almhuette', T.spots.wald[0][0], T.spots.wald[0][1]); built(g);
  const hoch = near(g, 'almhuette', T.spots.hoch[0][0], T.spots.hoch[0][1]); built(g);
  assert.ok(hut && hoch); g.put('holzfaeller', hut.x - 16, hut.z + 4); g.run(200);
  const fpG = fingerprint(g), json = g.Sim.serialize(), almen = g.Sim.almen.list().map(a => a.name + '@' + a.site);
  assert.deepEqual(JSON.parse(json).map, { size: 'gross', seed: 4711, land: 'alm' });
  // auf eine andere Karte wechseln, dann laden
  g.Sim.newGame(g.MISSIONS.endlos); assert.equal(T.map.size, 'klein'); assert.equal(g.Sim.almen.SITES.length, 2);
  g.Sim.load(json);
  assert.equal(T.map.size, 'gross'); assert.equal(g.S().map.size, 'gross');
  assert.deepEqual(fingerprint(g), fpG, 'Gelände, Welt und Wegegitter wie beim Speichern');
  assert.deepEqual(g.Sim.almen.list().map(a => a.name + '@' + a.site), almen);
  assert.equal(g.S().bushes.length, g.World.bushes.length); assert.equal(g.S().fish.length, g.Sim.nahrung.sections().length);
  assert.ok(g.Sim.almen.bridgedOver('wald'));
  const before = g.Sim.stat('produced.bretter'); g.run(400); assert.ok(g.Sim.stat('produced.bretter') > before, 'nach dem Laden wird weitergearbeitet');
  // frische Instanz (Seite neu geladen): dasselbe
  const h = boot(LEER); h.Sim.load(json); assert.equal(h.Terrain.map.size, 'gross'); assert.deepEqual(fingerprint(h), fingerprint(g));
  // alte Spielstände ohne Kartenangabe → klein
  const k = boot(endlos(g0, 'klein')); const old = JSON.parse(k.Sim.serialize()); delete old.map;
  g.Sim.load(old); assert.deepEqual(g.S().map, { size: 'klein', seed: 4711, land: 'alm' }); assert.equal(T.PLAY_R, 102);
  assert.deepEqual(strip(fingerprint(g)), strip(KLEIN));
  // ein kaputter Stand lässt Karte und Zustand unberührt
  g.Sim.load(json); const cur = g.S();
  assert.throws(() => g.Sim.load({ v: 999, map: { size: 'klein' }, res: {}, buildings: [], agents: [] }));
  assert.throws(() => g.Sim.load({ v: 2, map: { size: 'mittel' }, res: {}, buildings: [{ type: 'gibtsnicht', x: 0, z: 0, rot: 0 }], agents: [] }));
  assert.equal(g.S(), cur); assert.equal(T.map.size, 'gross'); assert.deepEqual(fingerprint(g), fpG);
});

test('Kartenwechsel zwischen zwei Spielen im selben Prozess hinterlässt keine Reste: danach ist „klein“ wieder bitgleich', () => {
  const g = boot(LEER), T = g.Terrain;
  assert.deepEqual(fingerprint(g), KLEIN);
  const leer = map => ({ id: 'test', season: 'sommer', map, start: { clock: 8, weather: 'clear', buildings: [], res: {} }, steps: [] });
  const fps = {};
  for (const size of ['gross', 'klein', 'mittel', 'gross', 'mittel', 'klein']) {
    g.Sim.newGame(leer(size));
    assert.equal(T.map.size, size); assert.equal(g.S().map.size, size);
    const f = fingerprint(g);
    if (fps[size]) assert.deepEqual(f, fps[size], size + ' ist bei jedem Aufbau gleich'); else fps[size] = f;
    if (size === 'klein') assert.deepEqual(f, KLEIN);
    assert.equal(g.S().bushes.length, g.World.bushes.length);
    assert.equal(g.S().fish.length, g.Sim.nahrung.sections().length);
    assert.equal(g.Sim.almen.SITES.length, { klein: 2, mittel: 3, gross: 4 }[size]);
  }
  assert.notDeepEqual(fps.gross.heights, fps.klein.heights); assert.notDeepEqual(fps.mittel.trees, fps.klein.trees);
  // ein volles Spiel auf Groß mit Brücke, danach Klein: Brückenreste, Wasserzellen, Fischabschnitte, Wild – nichts bleibt hängen
  g.Sim.newGame(Object.assign({}, g.MISSIONS.endlos, { map: 'gross' })); g.S().res.bretter = 500;
  near(g, 'bruecke', T.streams[1].x(8), 8, [0, 1]); near(g, 'bruecke', T.streamX(-18), -18, [0, 1]); g.run(300);
  g.Sim.newGame(leer('klein'));
  assert.deepEqual(fingerprint(g), KLEIN);
  assert.equal(g.Sim.almen.deckY(50, -18), null); assert.ok(!g.Sim.almen.bridged());
  // und das Spiel auf klein verläuft danach genauso wie ohne vorherige Kartenwechsel
  const seeded = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const verlauf = prep => {
    const q = boot(LEER, 3); prep(q);
    Math.random = seeded(11); q.Sim.newGame(q.MISSIONS.endlos); q.put('wohnhuette', 9, -19); q.put('holzfaeller', -42, -4); q.run(900);
    return JSON.stringify([q.S().agents.map(a => [a.name, +a.x.toFixed(3), +a.z.toFixed(3)]), q.S().res, q.S().trees]);
  };
  assert.equal(verlauf(q => { q.Sim.newGame(leer('gross')); q.run(60); q.Sim.newGame(leer('mittel')); q.run(60); }), verlauf(q => { q.Sim.newGame(leer('klein')); q.run(120); }));
});

test('Anderer Seed ergibt eine andere, wiederholbare Landschaft; Terrain.sizeOf normalisiert Angaben', () => {
  const g = boot(LEER), T = g.Terrain;
  assert.deepEqual(T.sizeOf('gross'), { size: 'gross', seed: 4711, land: 'alm' }); assert.deepEqual(T.sizeOf(null), { size: 'klein', seed: 4711, land: 'alm' });
  assert.deepEqual(T.sizeOf({ size: 'quatsch', seed: 'x' }), { size: 'klein', seed: 4711, land: 'alm' }); assert.deepEqual(T.sizeOf({ size: 'mittel', seed: 9 }), { size: 'mittel', seed: 9, land: 'alm' });
  assert.equal(T.configure('klein'), false, 'gleiche Karte wird nicht neu gebaut');
  let built = 0; g.Bus.on('map:build', () => built++);
  assert.equal(T.configure({ size: 'mittel', seed: 9 }), true); const a = fingerprint(g);
  assert.equal(T.configure({ size: 'mittel', seed: 4711 }), true); const b = fingerprint(g);
  assert.equal(T.configure({ size: 'mittel', seed: 9 }), true); assert.deepEqual(fingerprint(g), a);
  assert.notEqual(a.heights, b.heights); assert.notEqual(a.trees, b.trees); assert.equal(built, 3);
  assert.equal(Object.keys(T.SIZES).join(), 'klein,mittel,gross'); for (const k in T.SIZES) assert.ok(T.SIZES[k].name && T.SIZES[k].hint);
});

test('Kein Baum steht im Wasser – auf keiner Karte, auch nicht die von Hand gesetzten Lärchen', () => {
  for (const [land, size] of [['alm', 'klein'], ['alm', 'mittel'], ['alm', 'gross'], ['hochgebirge', 'mittel'], ['hochgebirge', 'gross'], ['bergalm', 'gross']]) {
    const g = boot(Object.assign({ map: { size, land } }, LEER)), T = g.Terrain;
    const nass = g.World.trees.filter(t => T.isWater(t.x, t.z)).map(t => `[${t.x.toFixed(0)},${t.z.toFixed(0)}]`);
    assert.deepEqual(nass, [], `${land}/${size}: Bäume im Wasser`);
  }
});
