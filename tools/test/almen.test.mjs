// Almen: Einzugsgebiet, Gebäudegrenze, Brücke und zweite Alm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const RICH = Object.assign({}, ALM, { res: { taler: 500, bretter: 999, proviant: 900 }, cows: 0 });
// Bauplatz nach den echten Regeln suchen (anders als g.findSpot, das nur das Gelände prüft)
function spot(g, type, cx, cz, rot = 0) {
  for (let r = 0; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.3) {
    const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r);
    if (g.Sim.canPlace(type, x, z, rot).ok) return [x, z];
  }
  return null;
}
// regulär bauen (kostet Bretter, braucht Bauzeit)
function build(g, type, cx, cz) { const p = spot(g, type, cx, cz); assert.ok(p, `Bauplatz für ${type} bei ${cx}/${cz}`); const b = g.Sim.place(type, p[0], p[1], 0); assert.ok(b, `${type} wird gebaut`); return b; }
const finish = (g, b) => assert.ok(g.run(1200, () => b.prog >= 1) >= 0, `${b.type} wird fertig`);   // am bewaldeten Ostufer wird der Bauplatz zuerst gerodet
const home = g => g.Sim.almen.list().find(a => a.home);
const BRIDGE = [59, 6], EAST = [80, 6];
// Brücke bauen und abwarten, Almhütte am Ostufer gründen
function bridge(g) { const b = g.Sim.place('bruecke', BRIDGE[0], BRIDGE[1], 0); assert.ok(b, 'Brücke lässt sich über den Bach bauen'); finish(g, b); return b; }
function second(g) { const br = bridge(g), hut = build(g, 'almhuette', EAST[0], EAST[1]); finish(g, hut); return { br, hut, alm: g.Sim.almen.list().find(a => a.hut === hut.id) }; }

test('Heimalm: Tutorial-Bauplätze, Titelbild und Testalm liegen im Einzugsgebiet', () => {
  const g = boot();
  const h = home(g);
  assert.ok(h, 'das Almhaus ist Mittelpunkt der Heimalm'); assert.equal(h.name, 'Heimalm'); assert.equal(h.founded, true);
  assert.deepEqual([h.main, h.pastures], [0, 0], 'feste Gebäude zählen nicht');
  const marks = g.MISSIONS.tutorial.steps.flatMap(s => s.goals).map(q => q.mark).filter(Array.isArray);
  assert.ok(marks.length >= 2, 'das Tutorial gibt Bauplätze vor');
  for (const [x, z] of marks) {
    const a = g.Sim.almen.of(x, z);
    assert.ok(a && a.id === h.id, `Marke ${x}/${z} gehört zur Heimalm`);
    assert.ok(Math.hypot(x - h.x, z - h.z) <= h.radius - 8, `Marke ${x}/${z} hat Luft zum Rand`);
  }
  for (const [x, z] of [[28, -22], [26, -6], [10, -16], [12, 2], [0, -22], [22, 20]]) assert.equal(g.Sim.almen.of(x, z).id, h.id, `Bauplatz ${x}/${z} des Durchlaufs`);
  for (const list of [g.MISSIONS.menu.start.buildings, ALM.buildings]) for (const b of list) assert.equal(g.Sim.almen.of(b.x, b.z).id, h.id, `${b.type} bei ${b.x}/${b.z}`);
  // das Tutorial braucht 6 Hauptgebäude und eine Weide
  assert.ok(g.BALANCE.alm.main >= 6 && g.BALANCE.alm.pastures >= 1);
  const m = boot(); m.Sim.newGame(m.MISSIONS.menu);
  assert.equal(m.S().buildings.length, m.MISSIONS.menu.start.buildings.length, 'das Titelbild wird vollständig aufgebaut');
  assert.ok(m.S().buildings.every(b => b.alm === home(m).id), 'jedes Gebäude gehört zur Heimalm');
  assert.equal(m.toasts.length, 0, 'im Titelbild meldet sich niemand');
});

test('Gebäudegrenze: das neunte Hauptgebäude wird abgelehnt, Abriss gibt den Platz frei', () => {
  const g = boot(RICH), max = g.BALANCE.alm.main;
  assert.equal(home(g).main, 7, 'die Testalm hat sieben Hauptgebäude');
  const b8 = build(g, 'wohnhuette', -20, 30);
  assert.equal(b8.alm, home(g).id);
  assert.equal(home(g).main, max, 'Gebäude im Bau zählen mit'); assert.equal(home(g).full, true);
  const r = g.Sim.canPlace('wohnhuette', ...g.findSpot('wohnhuette', -20, 40), 0);
  assert.equal(r.ok, false);
  assert.match(r.why, /Heimalm ist voll \(8 von 8 Hauptgebäuden\)/); assert.match(r.why, /Brücke.*zweite Alm/, 'Hinweis auf die zweite Alm');
  const br0 = g.S().res.bretter;
  assert.equal(g.Sim.place('wohnhuette', ...g.findSpot('wohnhuette', -20, 40), 0), null, 'place() baut nicht');
  assert.equal(g.S().res.bretter, br0, 'und kostet nichts');
  assert.equal(g.Sim.demolish(b8.id), true);
  assert.equal(home(g).main, max - 1);
  assert.ok(build(g, 'sudhuette', -20, 30), 'nach dem Abriss ist wieder Platz');
  assert.equal(spot(g, 'holzfaeller', -30, 0), null);
});

test('Gebäudegrenze: Weiden haben eine eigene Grenze, Kleinbauten und feste Gebäude zählen nicht', () => {
  const g = boot(RICH), K = g.Sim.almen.kindOf;
  assert.deepEqual(['almhaus', 'kapelle', 'heustadel', 'almhuette', 'weide', 'bruecke', 'wohnhuette', 'stall'].map(K), ['fest', 'fest', 'fest', 'fest', 'weide', 'klein', 'haupt', 'haupt']);
  // Kleinbauten anderer Module: über die Namensliste oder das Kennzeichen am Datensatz
  g.BUILDINGS.feuerstelle = { name: 'Feuerstelle', size: [3, 3], h: 1, cost: { bretter: 1 }, buildTime: 1, desc: '' };
  g.BUILDINGS.brunnen = { name: 'Brunnen', size: [3, 3], h: 2, cost: { bretter: 1 }, buildTime: 1, small: true, desc: '' };
  assert.equal(K('feuerstelle'), 'klein'); assert.equal(K('brunnen'), 'klein'); assert.equal(K('palisade'), 'klein');
  build(g, 'wohnhuette', -20, 30);
  assert.equal(home(g).full, true);
  build(g, 'feuerstelle', -10, 14); build(g, 'brunnen', -16, 10);
  assert.equal(home(g).main, 8); assert.equal(home(g).small, 2);
  assert.equal(home(g).pastures, 1);
  build(g, 'weide', -30, 40);
  assert.equal(home(g).pastures, 2); assert.equal(home(g).main, 8, 'Weiden sind keine Hauptgebäude');
  const p = g.findSpot('weide', -45, 15), r = g.Sim.canPlace('weide', p[0], p[1], 0);
  assert.equal(r.ok, false); assert.match(r.why, /schon 2 Weiden/);
  assert.deepEqual(g.Sim.almen.count(home(g).id), { main: 8, pastures: 2, small: 2 });
});

test('Einzugsgebiet: außerhalb des Radius wird nicht gebaut; die reine Geländeprüfung bleibt möglich', () => {
  const g = boot(RICH), h = home(g);
  const far = g.findSpot('wohnhuette', -78, 20);
  assert.ok(Math.hypot(far[0] - h.x, far[1] - h.z) > h.radius);
  assert.equal(g.Sim.almen.of(far[0], far[1]), null);
  const r = g.Sim.canPlace('wohnhuette', far[0], far[1], 0);
  assert.equal(r.ok, false); assert.match(r.why, /außerhalb der Heimalm/);
  assert.equal(g.Sim.place('wohnhuette', far[0], far[1], 0), null);
  assert.equal(g.Sim.canPlace('wohnhuette', far[0], far[1], 0, { ignoreAlm: true }).ok, true, 'ignoreAlm prüft nur das Gelände');
  assert.equal(g.Sim.canPlace('wohnhuette', 59, 6, 0, { ignoreAlm: true }).ok, false, 'im Bach geht es trotzdem nicht');
  const near = spot(g, 'wohnhuette', -60, 20);
  assert.ok(near && Math.hypot(near[0] - h.x, near[1] - h.z) <= h.radius, 'die Suche nach den echten Regeln bleibt im Radius');
  // kostenlos gesetzte Gebäude (Tests, Missionsaufbau) landen bei der nächstgelegenen Alm
  const b = g.put('wohnhuette', -78, 20);
  assert.equal(b.alm, h.id);
  const a2 = g.Sim.canPlace('almhuette', -30, 40, 0);
  assert.equal(a2.ok, false); assert.match(a2.why, /schon die Heimalm/, 'am Westufer gibt es keine zweite Alm');
});

test('Ostufer: ohne Brücke gesperrt', () => {
  const g = boot(RICH);
  assert.equal(g.Sim.almen.bridged(), false); assert.equal(g.Sim.almen.canFound(), false); assert.match(g.Sim.almen.foundHint(), /Brücke/);
  const p = g.findSpot('wohnhuette', EAST[0], EAST[1]);
  assert.ok(p[0] > g.Terrain.streamX(p[1]), 'der Platz liegt östlich des Bachs');
  for (const t of ['wohnhuette', 'almhuette', 'weide']) { const r = g.Sim.canPlace(t, p[0], p[1], 0); assert.equal(r.ok, false, t); assert.match(r.why, /erst eine Brücke bauen/); }
  // auch dort, wo der Radius der Heimalm über den Bach reicht
  const q = [41, -36];
  assert.ok(q[0] > g.Terrain.streamX(q[1]) + 3 && Math.hypot(q[0] + 8, q[1] + 3) < 60);
  assert.equal(g.Sim.almen.of(q[0], q[1]), null); assert.match(g.Sim.canPlace('wohnhuette', q[0], q[1], 0).why, /Brücke/);
});

test('Brücke: nur quer über den Bach, beide Enden am Ufer', () => {
  const g = boot(RICH), can = (x, z, rot = 0) => g.Sim.canPlace('bruecke', x, z, rot);
  assert.match(can(0, 30).why, /Bach überspannen/, 'auf der Wiese');
  assert.equal(can(0, 30).ok, false);
  assert.equal(can(BRIDGE[0], BRIDGE[1]).ok, true); assert.equal(can(BRIDGE[0], BRIDGE[1], 2).ok, true);
  assert.match(can(BRIDGE[0], BRIDGE[1], 1).why, /längs zum Bach – drehen/);
  assert.match(can(BRIDGE[0] - 5, BRIDGE[1]).why, /Ufer/, 'ein Ende läge im Wasser');
  assert.equal(can(BRIDGE[0], BRIDGE[1], 0).ok, g.Sim.canPlace('bruecke', BRIDGE[0], BRIDGE[1], 0, { ignoreAlm: true }).ok, 'die Brückenprüfung gilt auch ohne Alm-Regeln');
  assert.match(can(Math.round(g.Terrain.streamX(-100)), -100).why, /draußen/);
  // an jedem Bachabschnitt findet sich eine Stelle
  for (const z of [-70, -50, -10, 10, 30, 50, 70]) { const sx = Math.round(g.Terrain.streamX(z)); assert.ok([0, 1, -1, 2, -2].some(d => can(sx + d, z).ok), `Brücke bei z = ${z}`); }
  const b0 = g.S().res.bretter, b = g.Sim.place('bruecke', BRIDGE[0], BRIDGE[1], 0);
  assert.ok(b); assert.equal(g.S().res.bretter, b0 - g.BUILDINGS.bruecke.cost.bretter);
  assert.equal(g.Sim.almen.bridged(), false, 'im Bau zählt sie noch nicht');
  assert.match(g.Sim.canPlace('almhuette', ...g.findSpot('almhuette', EAST[0], EAST[1]), 0).why, /Brücke/);
  assert.match(can(BRIDGE[0], BRIDGE[1] + 2).why, /Zu nah/, 'nicht zwei Brücken übereinander');
  finish(g, b);
  assert.equal(g.Sim.almen.bridged(), true); assert.equal(g.Sim.almen.canFound(), true); assert.equal(g.Sim.almen.foundHint(), '');
  assert.ok(g.toasts.some(t => /Brücke steht/.test(t)));
  assert.equal(home(g).main, 7, 'die Brücke zählt nicht als Hauptgebäude');
  assert.ok(b.alm, 'gehört aber zu einer Alm');
});

test('Zweite Alm: nach der Brücke zuerst die Almhütte, dann bis zur Grenze bauen', () => {
  const g = boot(RICH); const events = []; g.Bus.on('alm:founded', (a, first) => events.push([a.name, first]));
  g.run(1); bridge(g);
  const p = g.findSpot('wohnhuette', EAST[0], EAST[1] + 14);
  assert.match(g.Sim.canPlace('wohnhuette', p[0], p[1], 0).why, /zuerst eine Almhütte/);
  const hut = build(g, 'almhuette', EAST[0], EAST[1]);
  assert.ok(hut.x > g.Terrain.streamX(hut.z));
  assert.equal(g.Sim.almen.list().length, 2);
  assert.match(g.Sim.canPlace('wohnhuette', p[0], p[1], 0).why, /noch im Bau/);
  assert.deepEqual(events, []);
  finish(g, hut);
  const a = g.Sim.almen.list().find(q => q.hut === hut.id);
  assert.equal(a.founded, true); assert.equal(a.home, false); assert.equal(a.site, 'ost');
  assert.ok(g.Sim.almen.NAMES.includes(a.name)); assert.notEqual(a.name, 'Heimalm');
  assert.deepEqual(events, [[a.name, true]]);
  assert.ok(g.toasts.some(t => t.includes(a.name) && /gegründet/.test(t)), 'die Gründung wird gewürdigt');
  assert.equal(hut.alm, a.id); assert.deepEqual([a.main, a.pastures], [0, 0], 'die Almhütte selbst zählt nicht');
  assert.equal(g.Sim.almen.canFound(), false, 'der Standort ist vergeben');
  assert.match(g.Sim.canPlace('almhuette', p[0], p[1], 0).why, new RegExp('schon die ' + a.name));
  assert.equal(g.Sim.almen.of(p[0], p[1]).id, a.id);
  // Heimalm voll → der Hinweis nennt die neue Alm
  build(g, 'wohnhuette', -20, 30);
  assert.match(g.Sim.canPlace('wohnhuette', ...g.findSpot('wohnhuette', -20, 42), 0).why, new RegExp(`voll.*auf der ${a.name} ist noch Platz`));
  const types = ['wohnhuette', 'holzfaeller', 'stall', 'sennerei', 'kaesekeller', 'sudhuette', 'wohnhuette', 'wohnhuette'];
  for (const t of types) { const b = build(g, t, EAST[0], EAST[1]); assert.equal(b.alm, a.id, t); assert.ok(b.x > g.Terrain.streamX(b.z)); }
  build(g, 'weide', EAST[0], EAST[1] - 30);
  const now = g.Sim.almen.list().find(q => q.id === a.id);
  assert.deepEqual([now.main, now.pastures, now.full], [8, 1, true]);
  assert.equal(spot(g, 'wohnhuette', EAST[0], EAST[1]), null, 'das neunte Hauptgebäude der zweiten Alm gibt es nicht');
  assert.match(g.Sim.canPlace('wohnhuette', ...g.findSpot('wohnhuette', EAST[0], EAST[1]), 0).why, new RegExp(a.name + ' ist voll.*reiß zuerst etwas ab'));
  assert.equal(home(g).main, 8, 'die Heimalm zählt für sich');
  assert.equal(g.S().res.bretter > 0, true); g.run(60);
});

test('Brücke abgerissen: Gebäude am Ostufer bleiben, Neues ist gesperrt', () => {
  const g = boot(RICH); g.run(1);
  const { br, hut, alm } = second(g);
  const w = build(g, 'wohnhuette', EAST[0], EAST[1]); finish(g, w);
  assert.equal(g.Sim.demolish(br.id), true);
  assert.equal(g.Sim.almen.bridged(), false);
  assert.ok(g.S().buildings.includes(hut) && g.S().buildings.includes(w));
  assert.equal(g.Sim.almen.list().length, 2); assert.equal(w.alm, alm.id);
  assert.match(g.Sim.canPlace('sudhuette', ...g.findSpot('sudhuette', EAST[0], EAST[1]), 0).why, /erst eine Brücke bauen/);
  assert.ok(g.toasts.some(t => /Ohne Brücke/.test(t)));
  bridge(g);
  assert.ok(build(g, 'sudhuette', EAST[0], EAST[1]), 'mit neuer Brücke geht es weiter');
  // eine schwer beschädigte Brücke trägt nicht
  const nb = g.S().buildings.find(b => b.type === 'bruecke'); g.Sim.damage(nb.id, 0.7, 'test');
  assert.equal(g.Sim.almen.bridged(), false); assert.equal(g.Sim.repair(nb.id), true); assert.equal(g.Sim.almen.bridged(), true);
});

test('Almhütte verloren: die Alm ruht, bis wieder eine Almhütte steht', () => {
  const g = boot(RICH); g.run(1);
  const { hut, alm } = second(g);
  const w = build(g, 'wohnhuette', EAST[0], EAST[1]);
  g.Sim.damage(hut.id, 1, 'test');
  assert.ok(!g.S().buildings.includes(hut));
  const lost = g.Sim.almen.list().find(q => q.id === alm.id);
  assert.ok(lost && lost.hut === null && !lost.founded, 'die Alm bleibt mit ihren Gebäuden bestehen');
  assert.equal(w.alm, alm.id);
  assert.match(g.Sim.canPlace('sudhuette', ...g.findSpot('sudhuette', EAST[0], EAST[1]), 0).why, /keine Almhütte mehr/);
  assert.equal(g.Sim.almen.canFound(), true);
  const neu = build(g, 'almhuette', EAST[0] + 6, EAST[1] - 16); finish(g, neu);
  const back = g.Sim.almen.list();
  assert.equal(back.length, 2); assert.equal(back[1].name, alm.name, 'dieselbe Alm lebt wieder auf'); assert.equal(back[1].hut, neu.id); assert.equal(back[1].main, 1);
  // ohne übrige Gebäude verschwindet eine Alm mit ihrer Hütte ganz
  g.Sim.demolish(w.id); g.Sim.demolish(neu.id);
  assert.equal(g.Sim.almen.list().length, 1);
});

test('Zuzug: in die Almhütte der zweiten Alm zieht jemand ein', () => {
  const g = boot(Object.assign({}, RICH, { knechte: 4 })); g.run(1);
  assert.equal(g.Sim.housing().free.length, 0, 'vorher sind alle Betten belegt');
  const cap = g.Sim.housing().cap, { hut } = second(g);
  assert.equal(g.Sim.housing().cap, cap + g.BUILDINGS.almhuette.housing);
  assert.ok(g.run(900, () => g.S().agents.filter(a => a.home === hut.id && !a.arriving).length >= 2) >= 0, 'zwei Leute ziehen ein');
  const d = g.Sim.doorOf(hut), neu = g.S().agents.filter(a => a.home === hut.id);
  assert.ok(neu.every(a => a.x > g.Terrain.streamX(a.z) - 30), 'sie sind drüben angekommen: ' + neu.map(a => a.x.toFixed(0)).join());
  assert.ok(d[0] > g.Terrain.streamX(d[1]));
});

// Stützpunkte eines Wegs dicht abtasten
function samples(path, from) {
  const out = []; let p = from;
  for (const q of path) { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.4); for (let i = 1; i <= n; i++) out.push([p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n]); p = q; }
  return out;
}
const len = (path, from) => { let l = 0, p = from; for (const q of path) { l += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } return l; };

test('Brücke: Leute gehen trocken hinüber statt zu waten', () => {
  const g = boot(RICH); g.run(1);
  const A = [BRIDGE[0] - 22, BRIDGE[1] + 9], B = [BRIDGE[0] + 22, BRIDGE[1] + 9];
  const wet = path => samples(path, A).filter(p => g.Terrain.isWater(p[0], p[1]) && g.Sim.almen.deckY(p[0], p[1]) === null).length;
  const before = g.Sim.findPath(A[0], A[1], B[0], B[1]);
  assert.ok(wet(before) > 0, 'ohne Brücke führt der Weg durchs Wasser');
  const br = bridge(g);
  const over = g.Sim.findPath(A[0], A[1], B[0], B[1]);
  assert.equal(wet(over), 0, 'mit Brücke bleibt der Weg trocken');
  assert.ok(samples(over, A).some(p => g.Sim.almen.deckY(p[0], p[1]) !== null), 'er führt über den Belag');
  assert.ok(len(over, A) < len(before, A) + 16, 'der Umweg ist kurz');
  // im Wegegitter ist die Brücke die billigere Verbindung: Waten kostet jetzt mehr, der Belag nichts
  const W = g.Sim.X.navWater, cell = g.Sim.X.cellOf;
  assert.equal(W[cell(BRIDGE[0], BRIDGE[1])], 0);
  assert.ok(W[cell(g.Terrain.streamX(40), 40)] > 1);
  // ein Bewohner läuft wirklich über die Brücke
  const a = g.Sim.X.addAgent({ name: 'Probe', look: 'knecht', x: A[0], z: A[1] });
  a.duty = { k: 'probe' }; let arrived = false, onDeck = 0, inWater = 0;
  g.Sim.X.DUTIES.probe = q => arrived ? [g.Sim.X.wait(1, 'Da')] : [g.Sim.X.go(B[0], B[1], 'Geht hinüber'), g.Sim.X.act('probeDone')];
  g.Sim.X.ACTIONS.probeDone = () => { arrived = true; };
  assert.ok(g.run(120, () => { if (g.Sim.almen.deckY(a.x, a.z) !== null) onDeck++; else if (g.Terrain.isWater(a.x, a.z)) inWater++; return arrived; }) >= 0, 'kommt an');
  assert.ok(onDeck > 0, 'war auf der Brücke'); assert.equal(inWater, 0, 'ist nicht gewatet');
  assert.ok(Math.abs(g.Sim.almen.deckY(BRIDGE[0], BRIDGE[1]) - g.Terrain.h(BRIDGE[0], BRIDGE[1])) > 1, 'der Belag liegt über dem Bachbett');
  // weit weg von der Brücke wird weiter gewatet
  const far = g.Sim.findPath(20, -70, 50, -70);
  assert.ok(samples(far, [20, -70]).some(p => g.Terrain.isWater(p[0], p[1])), 'fern der Brücke geht es durchs Wasser');
  // nach dem Abriss ist alles wie vorher
  g.Sim.demolish(br.id);
  assert.deepEqual(g.Sim.findPath(A[0], A[1], B[0], B[1]), before);
  assert.equal(W[cell(g.Terrain.streamX(40), 40)], 1); assert.equal(W[cell(BRIDGE[0], BRIDGE[1])], 1);
  assert.equal(g.Sim.almen.deckY(BRIDGE[0], BRIDGE[1]), null);
});

test('Spielstand: Almen, Zugehörigkeit und Brückenwege überstehen Speichern und Laden', () => {
  const g = boot(RICH); g.run(1);
  const { alm } = second(g); build(g, 'wohnhuette', EAST[0], EAST[1]);
  const json = g.Sim.serialize(), A = [BRIDGE[0] - 22, BRIDGE[1] + 9], B = [BRIDGE[0] + 22, BRIDGE[1] + 9], want = g.Sim.findPath(A[0], A[1], B[0], B[1]);
  const f = boot(RICH);   // frische Instanz: das Wegegitter kennt die Brücke noch nicht
  f.Sim.load(json);
  assert.deepEqual(f.Sim.almen.list(), g.Sim.almen.list());
  assert.deepEqual(f.S().buildings.map(b => b.alm), g.S().buildings.map(b => b.alm));
  assert.equal(f.Sim.almen.bridged(), true);
  assert.deepEqual(f.Sim.findPath(A[0], A[1], B[0], B[1]), want, 'der Weg führt nach dem Laden wieder über die Brücke');
  assert.equal(f.Sim.almen.list()[1].name, alm.name);
  f.Sim.load(f.Sim.serialize()); f.run(30);
  assert.equal(f.Sim.almen.list().length, 2);
  // ein Stand ohne Brücke stellt das Waten wieder her
  f.Sim.load(boot(RICH).Sim.serialize());
  assert.equal(f.Sim.X.navWater[f.Sim.X.cellOf(BRIDGE[0], BRIDGE[1])], 1); assert.equal(f.Sim.almen.list().length, 1);
});

test('Spielstand: alte Stände ohne Almen werden zugeordnet; zu viele Gebäude bleiben spielbar', () => {
  const g = boot(RICH);
  for (let i = 0; i < 6; i++) g.put('wohnhuette', -60 + i * 14, 44);
  g.put('stall', 80, 0); g.put('weide', 80, 30); g.put('weide', -60, -10); g.put('weide', -40, 60);
  g.run(5);
  const old = JSON.parse(g.Sim.serialize());
  delete old.almen; for (const b of old.buildings) delete b.alm;
  old.mode = 'endless'; old.unlocked = ['holzfaeller', 'wohnhuette'];
  g.Sim.load(JSON.stringify(old));
  const S = g.S(), h = home(g);
  assert.equal(g.Sim.almen.list().length, 1); assert.equal(h.name, 'Heimalm');
  assert.ok(S.buildings.every(b => b.alm === h.id), 'jedes Gebäude gehört zur nächstgelegenen Alm');
  assert.equal(h.main, 14); assert.equal(h.pastures, 4); assert.equal(h.full, true);
  assert.equal(S.buildings.length, old.buildings.length, 'nichts wird abgerissen');
  assert.match(g.Sim.canPlace('wohnhuette', ...g.findSpot('wohnhuette', -20, 30), 0).why, /voll \(14 von 8/);
  assert.match(g.Sim.canPlace('weide', ...g.findSpot('weide', -45, 15), 0).why, /Weiden/);
  assert.ok(S.unlocked.includes('bruecke') && S.unlocked.includes('almhuette'), 'im Endlosspiel sind Brücke und Almhütte baubar');
  assert.ok(g.run(300, () => g.Sim.stat('produced.bretter') > 0) >= 0, 'das Spiel läuft weiter');
  assert.ok(g.Sim.place('bruecke', BRIDGE[0], BRIDGE[1], 0), 'eine Brücke geht immer');
  const again = g.Sim.serialize(); g.Sim.load(again); g.Sim.load(again);
  assert.deepEqual(g.Sim.almen.list().map(a => a.id), [h.id], 'Migration ist mehrfach aufrufbar');
  // ein Spiel ganz ohne Almhaus bleibt ohne Alm-Regeln bebaubar
  const leer = boot({ clock: 8, weather: 'clear', res: { bretter: 50 } });
  assert.deepEqual(leer.Sim.almen.list(), []);
  assert.ok(leer.Sim.place('wohnhuette', ...leer.findSpot('wohnhuette', 0, 0), 0));
});
