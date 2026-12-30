// Gefahren-Motive (51_motive.js): Notentext, Pausen und Vorrang, Auslöser – ohne echten Ton
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const SRC = readFileSync(new URL('../../src/51_motive.js', import.meta.url), 'utf8');
function lade() {
  const h = {}, Bus = { on: (e, f) => (h[e] ||= []).push(f), emit: (e, ...a) => (h[e] || []).forEach(f => f(...a)) }, gespielt = [];
  const param = () => new Proxy({}, { get: (o, k) => k === 'value' ? 0 : () => {}, set: () => true });
  const node = () => ({ gain: param(), frequency: param(), detune: param(), Q: param(), connect() {}, start() {}, stop() {} });
  const kit = { ctx: { state: 'running', createGain: node, createOscillator: node, createBiquadFilter: node }, now: () => 0, mtof: m => m, env() {}, noise() {}, tone() {}, music: {}, hall: {} };
  const Sound = { kit, duck: d => gespielt.push(+d.toFixed(2)) }, Sim = { S: { mode: 'endless', weather: { then: null } }, kampf: { defOf: k => ({ beast: k === 'wolf' }) } };
  const M = new Function('Sound', 'Bus', 'Sim', 'performance', SRC + '\nreturn Motive;')(Sound, Bus, Sim, { now: () => 0 });
  let t = 1000; M.uhr = () => t;
  return { M, Bus, Sim, kit, gespielt, vor: s => { t += s; }, n: () => gespielt.length };
}
test('Notentext: Jede Stimme füllt das Motiv genau', () => {
  const { M } = lade();
  for (const [k, N] of Object.entries(M.NOTEN)) { for (const s of ['horn', 'unter', 'bass', 'klarinette']) if (N[s]) assert.equal(N[s].reduce((a, q) => a + q[1], 0), N.len, k + '/' + s); assert.ok(N.len * N.beat < 5, k + ' bleibt kurz'); }
});
test('Pausen: Dasselbe Motiv nicht gleich wieder; Dringendes wartet nur, Gewitter hält Abstand', () => {
  const g = lade(), { M } = g;
  assert.ok(M.spiele('gewitter')); assert.ok(!M.spiele('gewitter'));
  g.vor(1); assert.ok(M.warte('wolf') > 0, 'das Unwetter läuft noch'); assert.ok(M.spiele('wolf'), 'Wölfe gehen vor'); assert.ok(g.gespielt[1] > g.gespielt[0], 'und setzen erst danach ein');
  assert.ok(M.spiele('katastrophe'), 'das Gewitter sperrt die Lawine nicht');
  g.vor(80); assert.ok(!M.spiele('wolf')); assert.ok(!M.spiele('gewitter')); g.vor(300); assert.ok(M.spiele('wolf')); assert.ok(!M.spiele('gewitter'), 'nicht gleich nach den Wölfen'); g.vor(60); assert.ok(M.spiele('gewitter'));
  M.reset(); assert.equal(M.warte('wolf'), 0); g.kit.ctx.state = 'suspended'; assert.ok(!M.spiele('wolf')); g.kit.ctx.state = 'running'; assert.ok(M.spiele('wolf'), 'ohne Ton zählt es nicht');
});
test('Auslöser: Überfall nur einmal, Föhn und Menü bleiben still, neues Spiel beginnt von vorn', () => {
  const g = lade(), { Bus, Sim } = g;
  Bus.emit('raid:warn', 'wolf', 30); g.vor(30); Bus.emit('raid:start', 'wolf', 3); assert.equal(g.n(), 1);
  Bus.emit('raid:start', 'dieb', 2); assert.equal(g.n(), 2); g.vor(500);
  Bus.emit('weather', 'brewing'); assert.equal(g.n(), 2, 'Föhn'); Sim.S.weather.then = 'storm'; Bus.emit('weather', 'brewing'); assert.equal(g.n(), 3);
  g.vor(60); Sim.S.weather.then = null; Bus.emit('weather', 'storm'); assert.equal(g.n(), 3, 'angekündigt ist es schon');
  Bus.emit('event:warn', { k: 'avalanche' }); assert.equal(g.n(), 4); Bus.emit('event:warn', { k: 'rockfall' }); assert.equal(g.n(), 4);
  Bus.emit('state:new'); Bus.emit('event:warn', { k: 'flood' }); assert.equal(g.n(), 5);
  Bus.emit('state:new'); Sim.S.mode = 'menu'; Bus.emit('raid:start', 'wolf', 3); assert.equal(g.n(), 5);
});
