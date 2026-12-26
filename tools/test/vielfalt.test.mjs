// Mägde und Knechte, Hauttöne: Verteilung, Beständigkeit, Berufsbezeichnungen, alte Spielstände (Leute in 10_data.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const leer = extra => boot(Object.assign({}, ALM, { knechte: 0, cows: 0 }, extra));
const anteil = (l, f) => l.filter(f).length / l.length;

test('Anwerbung: die Hälfte Mägde, etwa jede neunte Person mit braunem oder dunklem Hautton – auch auf einer kleinen Alm', () => {
  const g = leer(), X = g.Sim.X, S = g.S(), neu = [];
  for (let i = 0; i < 900; i++) { S.nextId += i * 7 % 5; neu.push(X.freshPerson()); S.nextId++; }   // die Nummern laufen im Spiel unregelmäßig weiter
  assert.equal(anteil(neu, p => p.g === 'f'), 0.5);
  const h = anteil(neu, p => p.haut); assert.ok(h >= 1 / 10 && h <= 1 / 8, `Anteil ${h}`);
  for (const w of ['f', 'm']) { const q = anteil(neu.filter(p => p.g === w), p => p.haut); assert.ok(q > 0.06 && q < 0.17, `${w}: ${q}`); }
  assert.ok(neu.some(p => p.haut === 1) && neu.some(p => p.haut === 2));
  for (let i = 0; i + 9 <= neu.length; i += 9) { const t = neu.slice(i, i + 9); assert.equal(t.filter(p => p.haut).length, 1, 'je neun Neue genau eine Person'); assert.ok(Math.abs(t.filter(p => p.g === 'f').length - 4.5) <= 1); }
});

test('Anwerbung: der Name passt zu Magd und Knecht, keiner doppelt, kein Zufall der Simulation verbraucht', () => {
  const g = leer(), X = g.Sim.X, S = g.S(); assert.equal(g.NAMES.magd.filter(n => g.NAMES.knecht.includes(n)).length, 0, 'getrennte Namenslisten');
  assert.equal(new Set(g.NAMES.magd).size, g.NAMES.magd.length);
  const echt = Math.random; let n = 0; Math.random = () => { n++; return echt(); };
  const p = X.freshPerson(); Math.random = echt; assert.equal(n, 0);
  assert.ok(p.g);
  for (let i = 0; i < 100; i++) X.addAgent({ ...X.freshPerson(), x: 0, z: 8 });
  const k = S.agents.filter(a => a.base === 'knecht'); assert.equal(new Set(k.map(a => a.name)).size, k.length);
  for (const a of k) assert.ok(g.NAMES[a.g === 'f' ? 'magd' : 'knecht'].includes(a.name.split(' ')[0]), a.name + ' ' + a.g);
});

test('Mägde arbeiten in jedem Betrieb; Berufe tragen die passende Bezeichnung', () => {
  const g = boot(Object.assign({}, ALM, { knechte: 0, agents: ALM.agents }));
  const S = g.S(), X = g.Sim.X; for (let i = 0; i < 4; i++) X.addAgent({ name: 'M' + i, look: 'knecht', g: 'f', x: 0, z: 8 });
  assert.ok(g.run(60, () => S.buildings.filter(b => ['holzfaeller', 'stall', 'sudhuette', 'sennerei'].includes(b.type)).every(b => b.worker)) >= 0);
  const ber = t => { const b = S.buildings.find(q => q.type === t), a = g.Sim.getA(b.worker); return a && a.g === 'f' ? a.beruf : null; };
  const t = ['holzfaeller', 'stall', 'sudhuette'].map(ber).filter(Boolean); assert.ok(t.length >= 2); for (const n of t) assert.ok(['Holzfällerin', 'Hirtin', 'Sirupköchin'].includes(n), n);
  for (const typ in g.BUILDINGS) { const d = g.BUILDINGS[typ]; if (d.worker || d.hand) assert.notEqual(g.Leute.beruf(typ, { g: 'f' }), g.Leute.beruf(typ, { g: 'm' }), typ + ' hat eine Bezeichnung für beide'); }
});

test('Spielstand: Magd, Hautton und Name bleiben; Leute aus alten Ständen bleiben Knechte', () => {
  const g = boot(ALM), S = g.S(), X = g.Sim.X; for (let i = 0; i < 9; i++) X.addAgent({ ...X.freshPerson(), x: 0, z: 8 });
  const bild = l => l.map(a => [a.id, a.name, a.look, a.g, a.haut]); const vor = bild(S.agents), json = g.Sim.serialize ? g.Sim.serialize() : JSON.stringify(S);
  const h = boot(ALM); h.Sim.load(json); assert.deepEqual(bild(h.S().agents), vor);
  const alt = JSON.parse(typeof json === 'string' ? json : JSON.stringify(json)), sim = alt.sim || alt; for (const a of sim.agents) { delete a.g; delete a.haut; } delete sim.leute;
  const k = boot(ALM); k.Sim.load(typeof json === 'string' ? JSON.stringify(alt) : alt); k.run(5);
  assert.deepEqual(k.S().agents.map(a => a.name), vor.map(v => v[1])); assert.ok(k.S().agents.every(a => a.g === undefined && a.haut === undefined));
  const p = k.Sim.X.freshPerson(); assert.ok(p.g === 'f' || p.g === 'm', 'neue Leute kommen auch auf alte Almen gemischt');
});

test('Gäste: Geschlecht folgt dem Namen, etwa jeder neunte mit dunklerem Hautton', () => {
  const g = boot(Object.assign({}, ALM, { mode: 'endless' })), l = [];
  for (let i = 0; i < 120; i++) l.push(...g.Sim.gaeste.spawn(5, { cosmetic: true }));
  const h = anteil(l, p => p.haut); assert.ok(h > 0.07 && h < 0.16, `Anteil ${h}`);
  for (const p of l) assert.equal(p.g === 'f', g.NAMES.wandrerin.includes(p.name), p.name);
  assert.ok(g.NAMES.wandrerin.every(n => g.NAMES.wanderer.includes(n)));
  const f = anteil(l, p => p.g === 'f'); assert.ok(f > 0.4 && f < 0.6, `Frauen ${f}`);
});

test('Hautton hat nichts mit Feinden zu tun', () => {
  const g = boot(Object.assign({}, ALM, { mode: 'endless' })); g.Sim.kampf.spawn('dieb', 6); g.Sim.kampf.spawn('soeldner', 6); g.run(20);
  assert.ok(g.S().foes.length >= 6); assert.ok(g.S().foes.every(f => !f.haut));
});

test('Aushebung: Wer heimkehrt, ist dieselbe Person', () => {
  const g = boot(Object.assign({}, ALM, { mode: 'endless', clock: 9 })), S = g.S(); S.immT = 1e9;
  const a = g.Sim.X.addAgent({ name: 'Apollonia', look: 'knecht', g: 'f', haut: 2, x: 0, z: 8 }), id = a.id;
  g.Sim.krise.fordere({ art: 'aushebung', sofort: true }); assert.ok(g.Sim.krise.liefern(id).ok);
  assert.ok(g.toasts.some(t => /Apollonia.*Ob sie wiederkommt/.test(t))); const o = S.krise.fort[0]; assert.deepEqual([o.g, o.haut, o.v], ['f', 2, id]);
  o.heim = true; o.tag = S.day; S.season = 'sommer'; assert.ok(g.run(10, () => S.agents.some(q => q.name === 'Apollonia')) >= 0);
  const b = S.agents.find(q => q.name === 'Apollonia'); assert.deepEqual([b.g, b.haut, b.v], ['f', 2, id]);
});

test('Texte, die eine Magd treffen können, sind nicht auf Männer gemünzt', () => {
  const g = boot(ALM, 1, { missions: true }), alle = JSON.stringify(g.MISSIONS, (k, v) => typeof v === 'function' ? undefined : v);
  for (const t of ['Der Bua is fleißig', 'oana von de Buam hat', 'einen gesunden Mann von diesem Hof', 'dei Knecht trag', 'dei Knecht ausricht', 'Da Knecht tragt']) assert.ok(!alle.includes(t), t);
});
