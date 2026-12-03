// Spielstand als Datei (2l_stand.js): Packen, Auspacken, Prüfung fremder Dateien, Rundlauf über Sim.load.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boot } from './harness.mjs';

const wrap = S => ({ v: S.v, at: 1, sim: JSON.parse(JSON.stringify(S)), cam: { x: 1, z: 2, dist: 60, az: 0.5 } });

test('Rundlauf: packen → auspacken → laden ergibt denselben Zustand, samt Fortschritt', () => {
  const g = boot('endlos', 4), { Sim } = g; g.tick(120);
  const vorher = JSON.stringify(Sim.S);
  const text = Sim.stand.pack({ save: wrap(Sim.S), progress: { tutorialDone: true, done: { tutorial: true, sommer: true } }, krise: { k5: { rel: 12 } }, version: 'test' });
  const r = Sim.stand.unpack(text); assert.equal(r.ok, true, r.why);
  assert.deepEqual(r.data.progress, { tutorialDone: true, done: { tutorial: true, sommer: true } }); assert.deepEqual(r.data.krise, { k5: { rel: 12 } }); assert.deepEqual(r.data.save.cam, { x: 1, z: 2, dist: 60, az: 0.5 });
  const h = boot('endlos', 9); h.Sim.load(r.data.save.sim);
  assert.equal(JSON.stringify(h.Sim.S), vorher, 'Zustand nach dem Laden gleich');
  h.tick(60);   // und er läuft weiter
  assert.match(Sim.stand.name(r.data.save, new Date(2026, 0, 5)), /^almsimulator-endlos-tag\d+-2026-01-05\.json$/);
});

test('Alter Stand (v1) aus einer Datei – auch als roher Browser-Stand ohne Hülle – lädt und wird migriert', () => {
  const alt = JSON.parse(readFileSync(new URL('./fixtures/stand-v1.json', import.meta.url), 'utf8'));
  const sim = alt.sim || alt, g = boot('endlos', 1), { Sim } = g;
  for (const text of [Sim.stand.pack({ save: { v: 1, at: 0, sim, cam: {} } }), JSON.stringify({ v: 1, at: 0, sim })]) {
    const r = Sim.stand.unpack(text); assert.equal(r.ok, true, r.why);
    assert.deepEqual(r.data.save.cam, { x: 0, z: 0, dist: 70, az: 0 }, 'fehlende Kamera bekommt Vorgaben');
    const h = boot('endlos', 2); h.Sim.load(JSON.parse(JSON.stringify(r.data.save.sim)));
    assert.equal(h.Sim.S.v, h.Sim.SAVE_VERSION); h.tick(30);
  }
});

test('Fremde und kaputte Dateien werden mit Begründung abgelehnt; der laufende Stand bleibt unberührt', () => {
  const g = boot('endlos', 4), { Sim } = g; g.tick(30);
  const vorher = JSON.stringify(Sim.S), gut = wrap(Sim.S);
  const nein = (text, re) => { const r = Sim.stand.unpack(text); assert.equal(r.ok, false, String(text).slice(0, 40)); assert.match(r.why, re); };
  nein('', /leer/); nein('   ', /leer/); nein('kein json {', /kein JSON/); nein('[1,2]', /kein Spielstand/); nein('"text"', /kein Spielstand/);
  nein(JSON.stringify({ app: 'anderes', format: 1, save: gut }), /nicht aus dem Almsimulator/);
  nein(JSON.stringify({ app: 'almsimulator', format: 99, save: gut }), /neueren Spielversion/);
  nein(JSON.stringify({ app: 'almsimulator', format: 1, save: { sim: { res: {}, buildings: 'x', agents: [] } } }), /unvollständig/);
  nein(JSON.stringify({ app: 'almsimulator', format: 1, save: { sim: Object.assign({}, gut.sim, { v: 999 }) } }), /neueren Spielversion/);
  nein(JSON.stringify({ app: 'almsimulator', format: 1, save: { sim: Object.assign({}, gut.sim, { v: 'zwei' }) } }), /beschädigt/);
  nein(JSON.stringify({ app: 'almsimulator', format: 1, save: null, progress: { done: {} } }), /weder Spielstand noch Fortschritt/);
  nein('x'.repeat(Sim.stand.MAX + 1), /zu groß/);
  // formal in Ordnung, aber innen kaputt: erst Sim.load merkt es – und stellt den laufenden Stand wieder her
  const kaputt = JSON.parse(JSON.stringify(gut)); kaputt.sim.agents = [{ nichts: true }, null]; kaputt.sim.cows = 'viele';
  const r = Sim.stand.unpack(Sim.stand.pack({ save: kaputt })); assert.equal(r.ok, true);
  let fehler = null; try { Sim.load(r.data.save.sim); } catch (e) { fehler = e; }
  if (fehler) assert.equal(JSON.stringify(Sim.S), vorher, 'nach gescheitertem Laden ist der Stand von vorher wieder da');
  else g.tick(5);   // wurde er angenommen, muss das Spiel damit laufen
});

test('Fortschritt: nur saubere Einträge werden übernommen; reine Fortschrittsdatei ohne Spielstand ist erlaubt', () => {
  const { Sim } = boot('endlos', 1);
  const r = Sim.stand.unpack(JSON.stringify({ app: 'almsimulator', format: 1, save: null, progress: { tutorialDone: 'ja', done: { sommer: true, bluete: 1, '<script>': true, __proto__x: true, eis: true } }, krise: [1, 2] }));
  assert.equal(r.ok, true, r.why); assert.equal(r.data.save, null);
  assert.deepEqual(r.data.progress, { tutorialDone: false, done: { sommer: true, eis: true } }); assert.equal(r.data.krise, null);
});
