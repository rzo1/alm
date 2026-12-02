// Ausbau statt Neubau: Ausbaustufen (mehr Betten) und Einbauten (Betrieb im Haus).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const rich = extra => boot(Object.assign({}, ALM, { res: { taler: 500, bretter: 500, proviant: 5000 }, unlocked: ['sennerei', 'kaesekeller', 'wohnhuette'] }, extra));

test('Ausbaustufe: eine Wohnhütte wird zum Wohnhaus mit mehr Betten, ohne ein Gebäude mehr', () => {
  const g = rich(), S = g.S();
  const hut = S.buildings.find(b => b.type === 'wohnhuette'), n0 = S.buildings.length, cap0 = g.Sim.housing().cap;
  const lv = g.BUILDINGS.wohnhuette.levels[0], b0 = S.res.bretter;
  assert.equal(g.Sim.upgrade(hut.id), true);
  assert.equal(S.res.bretter, b0 - lv.cost.bretter);
  assert.equal(g.Sim.upgrade(hut.id), false, 'während des Umbaus kein zweiter Auftrag');
  assert.equal(g.Sim.housing().cap, cap0, 'erst nach dem Umbau gibt es mehr Platz');
  assert.ok(S.agents.some(a => a.home === hut.id), 'die Bewohner bleiben wohnen');
  g.run(lv.time + 1);
  assert.equal(hut.lvl, 1); assert.equal(g.Sim.prop(hut, 'name'), 'Wohnhaus');
  assert.equal(g.Sim.housing().cap, cap0 + lv.housing - g.BUILDINGS.wohnhuette.housing);
  assert.equal(S.buildings.length, n0);
  assert.ok(g.run(120, () => S.agents.filter(a => a.home === hut.id).length === lv.housing) >= 0, 'neue Knechte ziehen in die freien Betten');
  assert.ok(g.Sim.upgrade(hut.id)); g.run(60); assert.equal(hut.lvl, 2);
  assert.equal(g.Sim.nextLevel(hut), null); assert.equal(g.Sim.upgrade(hut.id), false, 'höchste Stufe erreicht');
});

test('Ausbaustufe: ohne Material kein Ausbau', () => {
  const g = rich({ res: { taler: 0, bretter: 3, proviant: 500 } });
  const hut = g.S().buildings.find(b => b.type === 'wohnhuette');
  assert.equal(g.Sim.upgrade(hut.id), false); assert.equal(g.S().res.bretter, 3);
});

test('Einbau: Käsekeller und Sennerei arbeiten im Almhaus wie eigene Gebäude', () => {
  const g = rich({ buildings: ALM.buildings.filter(b => !['sennerei', 'kaesekeller'].includes(b.type)) }), S = g.S();
  const alm = S.buildings.find(b => b.type === 'almhaus');
  assert.deepEqual(g.Sim.annexOptions(alm).map(o => o.type).sort(), ['kaesekeller', 'sennerei']);
  const sen = g.Sim.addAnnex(alm.id, 'sennerei');
  assert.ok(sen && sen.host === alm.id);
  assert.deepEqual(g.Sim.doorOf(sen), g.Sim.doorOf(alm), 'Eingang ist der des Almhauses');
  assert.equal(g.Sim.addAnnex(alm.id, 'kaesekeller'), null, 'nur ein Einbau im alten Almhaus');
  assert.match(g.Sim.annexOptions(alm).find(o => o.type === 'kaesekeller').why, /ausbauen/);
  assert.ok(g.Sim.upgrade(alm.id)); g.run(30);
  const kel = g.Sim.addAnnex(alm.id, 'kaesekeller'); assert.ok(kel, 'nach dem Ausbau passt ein zweiter hinein');
  assert.ok(g.run(900, () => g.Sim.stat('produced.bergkaese') >= 1) >= 0, 'Milch → Käse → Bergkäse, alles im Almhaus');
  assert.equal(S.agents.find(a => a.base === 'vroni').job, sen.id);
  // der Platz, an dem eine eigene Sennerei stünde, bleibt frei: Einbauten versperren weder Wege noch Bauplätze
  assert.ok(g.Sim.canPlace('wohnhuette', 13, 1, 0).ok);
});

test('Einbau: Abriss gibt den Platz frei; geht das Haus verloren, gehen die Einbauten mit', () => {
  const g = rich({ buildings: ALM.buildings.filter(b => !['sennerei', 'kaesekeller'].includes(b.type)) }), S = g.S();
  const alm = S.buildings.find(b => b.type === 'almhaus');
  const sen = g.Sim.addAnnex(alm.id, 'sennerei'); g.run(20);
  assert.equal(g.Sim.demolish(sen.id), true);
  assert.equal(g.Sim.annexesOf(alm).length, 0);
  assert.ok(g.Sim.addAnnex(alm.id, 'kaesekeller'));
  const hut = S.buildings.find(b => b.type === 'wohnhuette');
  assert.equal(g.Sim.annexOptions(hut).length, 0, 'eine Wohnhütte nimmt keine Einbauten auf');
});

test('Ausbau: Speichern und Laden mitten im Umbau', () => {
  const g = rich(), hut = g.S().buildings.find(b => b.type === 'wohnhuette');
  g.Sim.upgrade(hut.id); g.run(3);
  g.Sim.load(g.Sim.serialize());
  const h2 = g.S().buildings.find(b => b.id === hut.id);
  assert.ok(h2.up > 0); g.run(30); assert.equal(h2.lvl, 1);
});

test('Einbau: Küche und Waffenkammer lassen sich ins Almhaus einbauen, die Küche auch ins Gasthaus', () => {
  const g = rich({ unlocked: ['kueche', 'waffenkammer', 'sennerei', 'kaesekeller', 'wirtshaus'] }), S = g.S();
  const alm = S.buildings.find(b => b.type === 'almhaus');
  const opts = g.Sim.annexOptions(alm).map(o => o.type);
  assert.ok(opts.includes('kueche') && opts.includes('waffenkammer'), opts.join());
  const n0 = g.Sim.almen ? g.Sim.almen.count(alm.alm).main : 0;
  const k = g.Sim.addAnnex(alm.id, 'kueche'); assert.ok(k);
  if (g.Sim.almen) assert.equal(g.Sim.almen.count(alm.alm).main, n0, 'ein Einbau zählt nicht als Gebäude der Alm');
  assert.ok(g.run(60, () => !!k.worker) >= 0, 'die eingebaute Küche bekommt eine Köchin');
  const inn = g.put('wirtshaus', -30, 40);
  assert.deepEqual(g.Sim.annexOptions(inn).map(o => o.type).sort(), ['kaesekeller', 'kueche']);
});
