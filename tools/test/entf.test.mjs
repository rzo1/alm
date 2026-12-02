// Taste Entf (Sim.entf, 2k_entf.js): Ausgewähltes sofort töten bzw. zerstören.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

// Endlosspiel ohne fremden Zufall (Überfälle, Katastrophen)
function quiet(extra) {
  const g = boot(Object.assign({}, ALM, { mode: 'endless' }, extra));
  g.Sim.events.random(false); g.S().kampf.next = 1e9;
  g.run(3);
  return g;
}
const events = (g, names) => { const ev = []; for (const n of names) g.Bus.on(n, (a, b, c) => ev.push([n, a, b, c])); return ev; };
const knecht = S => S.agents.find(a => a.base !== 'vroni' && a.base !== 'sepp' && !a.arriving);

test('Knecht: tot, Leichnam bleibt liegen, agent:dead mit Ursache entf, Stelle wird frei', () => {
  const g = quiet(), S = g.S(), ev = events(g, ['agent:dead']);
  const a = knecht(S), n0 = S.agents.length;
  const r = g.Sim.entf.kill({ kind: 'agent', ref: a });
  assert.deepEqual(r, { n: 1, why: '' });
  assert.equal(S.agents.length, n0 - 1); assert.ok(!S.agents.includes(a));
  assert.equal(ev.length, 1); assert.equal(ev[0][2], 'entf');
  assert.ok(S.corpses.some(c => c.kind === 'mensch' && c.name === a.name && c.cause === 'entf'));
  assert.equal(g.Sim.stat('entf'), 1);
  g.run(10);   // nichts stürzt danach ab
});

test('Vroni und Sepp sterben nie: sie gehen zu Boden; liegen sie schon, kommt ein Grund zurück', () => {
  const g = quiet(), S = g.S();
  const v = S.agents.find(a => a.base === 'vroni'), n0 = S.agents.length;
  assert.equal(g.Sim.entf.kill({ kind: 'agent', ref: v }).n, 1);
  assert.equal(S.agents.length, n0); assert.equal(v.duty.k, 'down');
  const r = g.Sim.entf.kill({ kind: 'agent', ref: v });
  assert.equal(r.n, 0); assert.match(r.why, /am Boden/);
});

test('Mehrfachauswahl der Wehrleute: alle ausgewählten sterben', () => {
  const g = quiet(), S = g.S();
  const ids = S.agents.filter(a => a.base !== 'vroni' && a.base !== 'sepp' && !a.arriving).slice(0, 3).map(a => a.id);
  for (const id of ids) g.Sim.kampf.muster(id);
  const wehr = ids.filter(id => g.Sim.kampf.isWehr(g.Sim.getA(id)));
  assert.ok(wehr.length >= 2, 'mindestens zwei aufgeboten');
  const r = g.Sim.entf.kill({ kind: 'wehr', ref: { ids: wehr.slice(), x: 1e5, z: 1e5 } });
  assert.equal(r.n, wehr.length);
  for (const id of wehr) assert.ok(!g.Sim.getA(id));
  g.run(10);
});

test('Kuh: tot, Kadaver liegt da, cow:dead mit Ursache entf', () => {
  const g = quiet(), S = g.S(), ev = events(g, ['cow:dead']);
  const c = S.cows[0], n0 = S.cows.length;
  assert.equal(g.Sim.entf.kill({ kind: 'cow', ref: c }).n, 1);
  assert.equal(S.cows.length, n0 - 1);
  assert.deepEqual(ev.map(e => e[2]), ['entf']);
  assert.ok(S.corpses.some(k => k.kind === 'kuh' && k.name === c.name));
  g.run(10);
});

test('Feind: stirbt wie im Kampf (foe:dead), Wolfskadaver bleibt', () => {
  const g = quiet(), S = g.S(), ev = events(g, ['foe:dead']);
  const [w] = g.Sim.kampf.spawn('wolf', 1, { x: 40, z: 30, quiet: true });
  assert.equal(g.Sim.entf.kill({ kind: 'foe', ref: w }).n, 1);
  g.run(2);
  assert.equal(ev.length, 1); assert.ok(!S.foes.some(f => f.id === w.id && !f.dead));
  assert.ok(S.corpses.some(k => k.kind === 'wolf'));
  assert.equal(g.Sim.entf.kill({ kind: 'foe', ref: w }).n, 0, 'ein toter Feind stirbt nicht zweimal');
});

test('Gebäude: Wohnhütte wird zerstört (ohne Bretter zurück), das Almhaus bleibt als Ruine', () => {
  const g = quiet(), S = g.S(), ev = events(g, ['building:destroyed']);
  const h = S.buildings.find(b => b.type === 'wohnhuette'), br = S.res.bretter;
  assert.equal(g.Sim.entf.kill({ kind: 'building', ref: h }).n, 1);
  assert.ok(!S.buildings.includes(h)); assert.equal(S.res.bretter, br);
  assert.equal(ev[0][2], 'entf');
  const haus = S.buildings.find(b => b.type === 'almhaus');
  assert.equal(g.Sim.entf.kill({ kind: 'building', ref: haus }).n, 1);
  assert.ok(S.buildings.includes(haus)); assert.ok(g.Sim.hpOf(haus) <= 0.05);
  assert.match(g.Sim.entf.kill({ kind: 'building', ref: haus }).why, /Trümmern/);
  g.run(20);
});

test('Schwein, Hund, Gast, Wild, Untoter, Adler', () => {
  const g = quiet(), S = g.S(), E = g.Sim.entf;
  const sty = g.put('saustall', 34, 22), p = g.Sim.sau.addPig(sty.id);
  assert.ok(p); assert.equal(E.kill({ kind: 'sau', ref: p }).n, 1); assert.ok(!S.pigs.includes(p));
  assert.ok(S.corpses.some(k => k.kind === 'sau'));

  const fold = g.put('schaeferei', -30, 30), d = g.Sim.schafe.addDog(fold.id);
  assert.ok(d); assert.equal(E.kill({ kind: 'dog', ref: d }).n, 1); assert.ok(!S.dogs.includes(d));

  g.put('wirtshaus', -6, 30); const [q] = g.Sim.gaeste.spawn(1, { arrived: true, goal: 'einkehr' });
  assert.ok(q); assert.equal(E.kill({ kind: 'guest', ref: q }).n, 1); assert.ok(!S.guests.includes(q));

  const [w] = g.Sim.nahrung.spawnGame(1);
  assert.ok(w, 'Wild erschienen'); { assert.equal(E.kill({ kind: 'game', ref: w }).n, 1); assert.equal(w.state, 'dead'); assert.equal(E.kill({ kind: 'game', ref: w }).n, 0); }

  g.Sim.zombie.enable(true); const [u] = g.Sim.zombie.wave(1, { quiet: true });
  assert.ok(u, 'Untoter erschienen'); { assert.equal(E.kill({ kind: 'zombie', ref: u }).n, 1); assert.ok(u.dead); }

  const e = g.Sim.hof.eagle({ x: 0, z: 0, warn: 30 });
  assert.ok(e, 'Adler erschienen'); { assert.equal(E.kill({ kind: 'eagle', ref: e }).n, 1); assert.equal(S.eagle, null); }
  g.run(10);
});

test('Was sich nicht beseitigen lässt: Händler, Strauch, unbekannte Art', () => {
  const g = quiet(), S = g.S(), E = g.Sim.entf;
  g.Sim.spawnTrader();
  const r = E.kill({ kind: 'trader', ref: S.trader });
  assert.equal(r.n, 0); assert.ok(r.why); assert.ok(S.trader);
  assert.equal(E.kill({ kind: 'bush', ref: 0 }).n, 0);
  assert.equal(E.kill({ kind: 'gibtsnicht', ref: {} }).n, 0);
  assert.deepEqual(E.kill(null), { n: 0, why: '' });
  assert.equal(E.can({ kind: 'cow' }), true); assert.equal(E.can({ kind: 'trader' }), false);
});
