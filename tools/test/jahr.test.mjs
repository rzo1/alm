// Jahreslauf, Markttage und Winter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const endless = extra => boot(Object.assign({}, ALM, { mode: 'endless', seasons: true, res: { taler: 100, bretter: 400, proviant: 5000 } }, extra));
const nextDay = g => { const d = g.S().day; assert.ok(g.run(1500, () => g.S().day > d) >= 0); };

test('Markttag: der Händler kommt nur alle paar Tage und zieht am Abend wieder ab', () => {
  const g = endless();
  let visits = 0; g.Bus.on('trader:spawn', () => visits++);
  const seen = [];
  g.Bus.on('trader:arrived', () => seen.push([g.S().day, g.S().clock]));
  while (g.S().day < 9) nextDay(g);
  assert.equal(visits, Math.floor((8 - 2) / g.BALANCE.marketEvery) + 1, `Besuche bis Tag 8: ${JSON.stringify(seen)}`);
  for (const [, clock] of seen) assert.ok(clock >= g.BALANCE.marketFrom && clock < g.BALANCE.marketTo, 'kommt tagsüber an');
  for (let i = 1; i < seen.length; i++) assert.equal(seen[i][0] - seen[i - 1][0], g.BALANCE.marketEvery);
  assert.equal(g.S().trader, null, 'über Nacht ist er nicht da');
});

test('Markttag: Anzeige „nächster Markttag“ stimmt', () => {
  const g = endless();
  assert.equal(g.Sim.marketIn(), 1);
  nextDay(g); assert.equal(g.Sim.marketIn(), 0);
  g.run(600, () => !!g.S().trader); assert.ok(g.S().trader);
  nextDay(g); assert.equal(g.Sim.marketIn(), g.BALANCE.marketEvery - 1);
});

test('Jahreslauf: die Jahreszeiten wechseln nach ihrer Länge, im Winter bleibt der Händler aus', () => {
  const g = endless();
  const order = []; g.Bus.on('season', s => order.push([s, g.S().day]));
  let winterVisits = 0; g.Bus.on('trader:spawn', () => { if (g.S().season === 'winter') winterVisits++; });
  const year = g.SEASON_ORDER.reduce((s, k) => s + g.SEASONS[k].days, 0);
  while (g.S().day <= year + 1) nextDay(g);
  assert.deepEqual(order.map(o => o[0]), ['herbst', 'winter', 'fruehling', 'sommer']);
  assert.equal(order[0][1], 1 + g.SEASONS.sommer.days);
  assert.equal(order[2][1] - order[1][1], g.SEASONS.winter.days);
  assert.equal(winterVisits, 0);
  assert.ok(g.toasts.some(t => /verschneit/.test(t)), 'der Spieler wird gewarnt');
  assert.ok(g.toasts.some(t => /Leg Vorräte an/.test(t)), 'und zwar schon vorher');
});

test('Jahreslauf: in Missionen ohne Jahreslauf bleibt es Sommer und es kommt kein Händler von selbst', () => {
  const g = boot(ALM);
  for (let i = 0; i < 8; i++) nextDay(g);
  assert.equal(g.S().season, 'sommer'); assert.equal(g.S().trader, null);
});

test('Winter: die Arbeit geht langsamer, Häuser brauchen Brennholz, ohne Holz wird gefroren', () => {
  const g = endless();
  g.run(30); const summer = g.S().workSpeed;
  g.S().season = 'winter'; g.S().seasonDay = 0;
  const b0 = g.S().res.bretter;
  g.run(g.BALANCE.heatInterval + 5);
  assert.ok(g.Sim.stat('burned.bretter') > 0, 'es wird geheizt');
  assert.equal(g.S().warm, 1);
  assert.ok(g.S().workSpeed < summer * 0.8, `Winter bremst: ${g.S().workSpeed.toFixed(2)} statt ${summer.toFixed(2)}`);
  const cold = endless({ res: { bretter: 0, proviant: 5000 }, buildings: ALM.buildings.filter(b => b.type !== 'holzfaeller') });
  cold.S().unlocked = cold.S().unlocked.filter(t => t !== 'holzfaeller');   // ohne den Notnagel „Bruchholz“ (2d_bruchholz.js) – hier geht es um das Frieren
  cold.S().season = 'winter'; cold.run(30); const h0 = cold.S().needs.housing;
  cold.run(cold.BALANCE.heatInterval + 30);
  assert.equal(cold.S().warm, 0);
  assert.ok(cold.S().needs.housing < h0 * 0.6, 'kalte Stuben drücken die Unterkunft');
  assert.ok(cold.toasts.some(t => /frieren/.test(t)));
  assert.ok(b0 > 0);
});

test('Winter: Holunder wächst nicht nach, im Sommer schon', () => {
  const g = endless({ buildings: ALM.buildings.filter(b => b.type !== 'sudhuette') });
  g.S().bushes[0].n = 0; g.S().season = 'winter';
  g.run(g.BALANCE.bushRegrow * 3); assert.equal(g.S().bushes[0].n, 0);
  g.S().season = 'sommer';
  g.run(g.BALANCE.bushRegrow * 1.5 / g.SEASONS.sommer.holler); assert.ok(g.S().bushes[0].n >= 1);   // im Hochsommer trägt der Holunder wenig (2a_jahr.js)
});

test('Jahreslauf: alte Spielstände bekommen Markttag und Jahreslauf nachgetragen', () => {
  const g = endless();
  const old = JSON.parse(g.Sim.serialize());
  delete old.nextMarket; delete old.seasonDay; delete old.seasons; delete old.warm; delete old.heatT; old.traderT = 100;
  g.Sim.load(old);
  assert.equal(g.S().seasons, true); assert.equal(g.S().nextMarket, g.S().day + 1); assert.equal(g.S().warm, 1);
  nextDay(g); nextDay(g);
});

test('Endlosspiel lässt sich ohne Tutorial direkt beginnen', () => {
  const g = boot();
  g.Sim.newGame(g.MISSIONS.endlos);
  const S = g.S();
  assert.equal(S.mode, 'endless'); assert.equal(S.seasons, true); assert.equal(S.season, 'fruehling');
  assert.equal(g.MISSIONS.endlos.steps.length, 0);
  assert.ok(g.Sim.canAfford('holzfaeller') && g.Sim.canAfford('wohnhuette'), 'das Startkapital reicht für den Anfang');
  let came = false; g.Bus.on('trader:arrived', () => { came = true; });
  assert.ok(g.run(3000, () => came) >= 0, 'der erste Markttag kommt von selbst');
});

test('Winter: ohne Holzfäller bleiben die Bretter für eine neue Hütte beim Heizen liegen', () => {
  const g = endless({ res: { bretter: 4, proviant: 5000 }, buildings: ALM.buildings.filter(b => b.type !== 'holzfaeller') });
  g.S().season = 'winter';
  g.run(g.BALANCE.heatInterval * 3 + 5);
  assert.ok(g.S().res.bretter >= 4, 'die vier Bretter für die Holzfällerhütte sind noch da: ' + g.S().res.bretter);
  assert.ok(g.S().warm < 1, 'dafür wird gefroren');
  assert.ok(g.Sim.canAfford('holzfaeller'));
});
