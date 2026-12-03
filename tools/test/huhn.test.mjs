// Hühner: Gedränge und Geflügelpest (28_hof.js) – zu viele Hennen auf engem Raum legen insgesamt weniger und werden krank.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';

const hof = (n, stalls, abstand = 6, seed = 3) => {
  const g = boot('endlos', seed), { Sim } = g, S = Sim.S; Sim.unlockAll(); S.clock = 8; Sim.setWeather('clear', 1e6); S.season = 'sommer'; S.eagleT = 1e9;
  const list = [];
  for (let i = 0; i < stalls; i++) { const b = Sim.place('huehnerstall', 30 + i * abstand, 30, 0, { free: true, instant: true, ignoreAlm: true }); assert.ok(b, 'Stall ' + i); b.lvl = 1; list.push(b); }
  for (let i = 0; i < n; i++) assert.ok(Sim.hof.addHen(list[i % stalls].id));
  return { g, Sim, S, list };
};
const eier = (o, sek) => { const e0 = o.list.reduce((s, b) => s + (b.eggs || 0), 0) + (o.Sim.stat('produced.ei') || 0); for (const b of o.list) b.eggs = 0; let n = 0; for (let t = 0; t < sek; t += 1 / 30) { o.Sim.update(1 / 30); for (const b of o.list) { n += b.eggs || 0; b.eggs = 0; } o.S.clock = 10; } return n - 0 * e0; };

test('Bis zum Maß legt jede Henne voll; darüber bringen mehr Hennen insgesamt weniger Eier', () => {
  const H = boot('endlos', 1).BALANCE.hof;
  const a = hof(H.crowdOk, 2), b = hof(H.crowdOk * 2, 3), c = hof(H.crowdOk * 3, 4);
  assert.equal(a.Sim.hof.crowd(a.list[0]).lay, 1); assert.equal(a.Sim.hof.crowd(a.list[0]).risk, 0);
  const cb = b.Sim.hof.crowd(b.list[0]); assert.equal(cb.n, H.crowdOk * 2); assert.ok(cb.lay < 0.45 && cb.risk > 0.4, JSON.stringify(cb));
  const ea = eier(a, 600), eb = eier(b, 600), ec = eier(c, 600);
  assert.ok(ea > 60, `am Maß wird ordentlich gelegt (${ea})`);
  assert.ok(eb < ea && ec < eb, `doppelt und dreifach so viele Hennen legen zusammen weniger (${ea} → ${eb} → ${ec})`);
});

test('Weit auseinander stehende Ställe stören sich nicht', () => {
  const H = boot('endlos', 1).BALANCE.hof, o = hof(20, 2, H.crowdR + 8);
  for (const b of o.list) { const c = o.Sim.hof.crowd(b); assert.equal(c.n, 10); assert.equal(c.lay, 1); }
});

test('Geflügelpest: bricht im Gedränge aus, rafft Hennen dahin, springt über, sperrt den Stall – und endet', () => {
  const o = hof(36, 4), { Sim, S, g } = o, H = g.BALANCE.hof;
  const ev = []; g.Bus.on('hen:pest', (b, how) => ev.push(how)); const tot = []; g.Bus.on('hen:lost', (h, c) => tot.push(c));
  let tage = 0; const tag = () => { g.Bus.emit('newday', ++S.day); tage++; };
  g.withRandom ? null : null;
  const r = Math.random; Math.random = () => 0.01;   // Würfel: Ausbruch und Übersprung sicher
  try { tag(); } finally { Math.random = r; }
  assert.ok(ev.includes('aus'), 'die Pest bricht aus');
  const krank = o.list.filter(b => b.pest > 0); assert.ok(krank.length >= 1);
  assert.match(Sim.hof.henBlock(krank[0].id), /Geflügelpest/);
  assert.equal(Sim.hof.crowd(krank[0]).lay, 0, 'ein kranker Stall legt nicht');
  const n0 = S.hens.length;
  Math.random = () => 0.01; try { for (let i = 0; i < 8; i++) tag(); } finally { Math.random = r; }
  assert.ok(ev.includes('über'), 'sie springt auf Nachbarställe über'); assert.ok(ev.includes('vorbei'), 'und geht vorüber');
  assert.ok(S.hens.length < n0 && tot.every(c => c === 'pest'), `Hennen verenden (${n0} → ${S.hens.length})`);
  assert.ok(o.list.some(b => b.quar >= S.day - 8), 'danach lüftet der Stall aus');
  // Stand ist JSON und lädt
  const kopie = JSON.parse(JSON.stringify(S)); Sim.load(kopie); g.tick(30);
  // sind die Hennen weniger geworden, hört es auf
  Math.random = () => 0.99; try { for (let i = 0; i < 6; i++) g.Bus.emit('newday', ++Sim.S.day); } finally { Math.random = r; }
  assert.ok(!Sim.S.buildings.some(b => b.pest > 0), 'keine Pest mehr');
  void H;
});

test('In Missionen bricht die Pest nicht von selbst aus; ein einzelner voller Hühnerhof bleibt ungestört', () => {
  const o = hof(10, 1), { Sim, S, g } = o;
  const r = Math.random; Math.random = () => 0.001; try { for (let i = 0; i < 10; i++) g.Bus.emit('newday', ++S.day); } finally { Math.random = r; }
  assert.ok(!o.list[0].pest, 'ein voller Hühnerhof (10) liegt unter dem Maß');
  const p = hof(40, 4); p.S.mode = 'tutorial';
  Math.random = () => 0.001; try { for (let i = 0; i < 5; i++) p.g.Bus.emit('newday', ++p.S.day); } finally { Math.random = r; }
  assert.ok(!p.list.some(b => b.pest), 'in Missionen kein zufälliger Ausbruch');
  assert.ok(p.Sim.hof.crowd(p.list[0]).lay < 0.3, 'das Gedränge bremst aber auch dort');
});
