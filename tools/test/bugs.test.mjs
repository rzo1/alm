// Regressionstests zu den gemeldeten Fehlern (Phase 1 des Arbeitsplans).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const WORK = /Fällt|Sägt|Melkt|Rührt|Pflückt|Kocht|Holt Milch|Geht zum Baum|Geht zum Holunder/;

test('Nachtruhe: nachts arbeitet niemand, morgens geht es weiter', () => {
  const g = boot(Object.assign({}, ALM, { clock: 20.5 }));
  assert.equal(g.Sim.isNight(), false);
  assert.ok(g.run(60, () => g.Sim.isNight()) >= 0, 'es wird Nacht');
  // angefangene Arbeit darf zu Ende gebracht werden, danach ist Schluss
  assert.ok(g.run(60, () => g.S().agents.every(a => a.asleep)) >= 0, 'alle schlafen: ' + g.S().agents.map(a => a.status).join(' | '));
  assert.ok(g.Sim.isNight(), 'beim Einschlafen ist noch Nacht');
  const before = JSON.stringify(g.S().stats), milk = g.S().cows.map(c => c.milk).join();
  let worked = false, milkEnd = milk;
  g.run(400, () => { if (!g.Sim.isNight()) return true; milkEnd = g.S().cows.map(c => c.milk).join(); if (g.S().agents.some(a => WORK.test(a.status) || !a.asleep)) worked = true; return false; });
  assert.equal(worked, false, 'niemand arbeitet in der Nacht');
  assert.equal(g.Sim.isNight(), false, 'die Nacht geht vorbei');
  assert.equal(milkEnd, milk, 'Kühe geben nachts keine Milch');
  const produced = k => (JSON.parse(before)[k] || 0);
  assert.ok(g.run(200, () => g.Sim.stat('produced.bretter') > produced('produced.bretter') && g.Sim.stat('produced.milch') > produced('produced.milch')) >= 0, 'am Morgen wird wieder gearbeitet');
  assert.ok(g.S().agents.every(a => !a.asleep || !a.job), 'Arbeiter sind wach');
});

test('Nachtruhe: bei angehaltener Uhr (Titelbild) gibt es keine Nacht', () => {
  const g = boot(Object.assign({}, ALM, { clock: 23, frozenClock: true }));
  assert.equal(g.Sim.isNight(), false);
  g.run(30);
  assert.ok(g.S().agents.every(a => !a.asleep));
});

test('Kühe: mit dem Startgeld des Tutorials lässt sich ein Stall ganz füllen', () => {
  const g = boot();
  g.put('weide', 28, -22); const stall = g.put('stall', 26, -6);
  const cap = g.BUILDINGS.stall.cows;
  for (let i = 0; i < cap; i++) assert.equal(g.Sim.buyCow(stall.id), true, `Kuh ${i + 1} von ${cap}`);
  assert.equal(g.S().cows.length, cap);
  assert.equal(new Set(g.S().cows.map(c => c.name)).size, cap, 'jede Kuh hat einen eigenen Namen');
  assert.equal(g.Sim.buyCow(stall.id), false);
  assert.match(g.Sim.cowBlock(stall.id), /voll/);
});

test('Kühe: ein zweiter Stall erlaubt weitere Kühe; ohne Geld nennt der Stall den Grund', () => {
  const g = boot(Object.assign({}, ALM, { cows: 0, res: { taler: 125, proviant: 500 } }));
  const s1 = g.S().buildings.find(b => b.type === 'stall'), s2 = g.put('stall', 50, -10);
  for (let i = 0; i < 6; i++) assert.ok(g.Sim.buyCow(s1.id));
  for (let i = 0; i < 6; i++) assert.ok(g.Sim.buyCow(s2.id));
  assert.equal(g.S().cows.length, 12);
  const s3 = g.put('stall', -30, 40);
  assert.equal(g.Sim.buyCow(s3.id), false);
  assert.match(g.Sim.cowBlock(s3.id), /Zu wenig Taler/);
  const leer = boot(Object.assign({}, ALM, { cows: 0, buildings: ALM.buildings.filter(b => b.type !== 'weide') }));
  assert.match(leer.Sim.cowBlock(leer.S().buildings.find(b => b.type === 'stall').id), /Weide/);
});

test('Zweiter Stall: die Sennerin holt die Milch dort ab, wo sie steht', () => {
  // Stall 1 (bei der Sennerei) hat keine Kühe; alle Milch entsteht im weit entfernten Stall 2
  const g = boot(Object.assign({}, ALM, { cows: 0, knechte: 4 }));
  const s1 = g.S().buildings.find(b => b.type === 'stall');
  g.put('wohnhuette', -20, 30); g.put('weide', 60, 20); const s2 = g.put('stall', 60, 2);
  g.run(60);   // Zuzug, damit auch der zweite Stall einen Hirten bekommt
  for (let i = 0; i < 4; i++) assert.ok(g.Sim.buyCow(s2.id));
  let seenAtS2 = 0;
  const d2 = g.Sim.doorOf(s2), vroni = g.S().agents.find(a => a.base === 'vroni');
  const t = g.run(600, () => { if (Math.hypot(vroni.x - d2[0], vroni.z - d2[1]) < 1 && vroni.carry === 'milch') seenAtS2++; return g.Sim.stat('produced.kaese') >= 2; });
  assert.ok(t >= 0, `aus der Milch von Stall 2 wird Käse (Milch: ${g.S().res.milch}, Stall 2: ${s2.milk})`);
  assert.ok(seenAtS2 > 0, 'Vroni war zum Abholen am zweiten Stall');
  assert.equal(s1.milk, 0);
  const sum = g.S().buildings.filter(b => b.type === 'stall').reduce((s, b) => s + b.milk, 0);
  assert.ok(sum <= g.S().res.milch + 1e-9, 'in den Ställen steht nie mehr Milch als insgesamt vorhanden');
});

test('Zweiter Stall: verkaufte oder gegessene Milch verschwindet auch aus den Ställen', () => {
  const g = boot(ALM);
  const s1 = g.S().buildings.find(b => b.type === 'stall');
  s1.milk = 5; g.S().res.milch = 5;
  g.Sim.spawnTrader(); assert.ok(g.run(300, () => g.S().flags.traderArrived) >= 0);
  const have = Math.floor(g.S().res.milch); assert.ok(have >= 1);
  assert.equal(g.Sim.sell('milch', 999), have);
  assert.ok(s1.milk <= g.S().res.milch + 1e-9);
});

test('Stall abgerissen: Kühe ziehen in einen anderen Stall um und werden wieder gemolken', () => {
  const g = boot(Object.assign({}, ALM, { knechte: 4 }));
  const s1 = g.S().buildings.find(b => b.type === 'stall');
  g.put('wohnhuette', -20, 30); const s2 = g.put('stall', 50, -10);
  g.run(60);
  assert.equal(g.Sim.demolish(s1.id), true);
  assert.ok(g.S().cows.every(c => c.stall === s2.id), 'alle Kühe gehören zum verbliebenen Stall');
  const before = g.Sim.stat('produced.milch');
  assert.ok(g.run(300, () => g.Sim.stat('produced.milch') >= before + 3) >= 0, 'der Hirte von Stall 2 melkt sie');
  g.Sim.setShelter(s2.id, true);
  assert.ok(g.run(200, () => g.Sim.cowsSheltered()) >= 0, 'die Glocke ruft sie in den Stall');
});

test('Stall abgerissen: ohne freien Stall sind die Kühe herrenlos, ein neuer Stall fängt sie wieder ein', () => {
  const g = boot(ALM);
  const s1 = g.S().buildings.find(b => b.type === 'stall');
  g.Sim.setShelter(s1.id, true); assert.ok(g.run(200, () => g.Sim.cowsSheltered()) >= 0);
  g.Sim.demolish(s1.id);
  assert.ok(g.S().cows.length === 5 && g.S().cows.every(c => c.stall === null && c.state !== 'inStall'), 'Kühe stehen draußen und sind herrenlos');
  assert.ok(g.toasts.some(t => /herrenlos/.test(t)), 'der Spieler wird informiert');
  assert.equal(g.Sim.cowsSheltered(), false);
  g.run(20);
  const neu = g.Sim.place('stall', ...g.findSpot('stall', 28, -8), 0);
  assert.ok(neu, 'neuer Stall lässt sich bauen');
  assert.ok(g.S().cows.every(c => c.stall === null), 'ein Stall im Bau nimmt noch keine Kühe auf');
  assert.ok(g.run(60, () => g.S().cows.every(c => c.stall === neu.id)) >= 0, 'der fertige Stall nimmt alle auf');
  const before = g.Sim.stat('produced.milch');
  assert.ok(g.run(300, () => g.Sim.stat('produced.milch') > before) >= 0, 'sie werden wieder gemolken');
  g.Sim.setShelter(neu.id, true);
  assert.ok(g.run(200, () => g.Sim.cowsSheltered()) >= 0, 'und folgen der Glocke');
});

test('Stall abgerissen: mehr Kühe als freie Plätze – der Rest bleibt herrenlos, bis Platz ist', () => {
  const g = boot(Object.assign({}, ALM, { cows: 5, res: { taler: 100, proviant: 500 } }));
  const s1 = g.S().buildings.find(b => b.type === 'stall'), s2 = g.put('stall', 50, -10);
  for (let i = 0; i < 3; i++) assert.ok(g.Sim.buyCow(s2.id));
  g.Sim.demolish(s1.id);
  const by = id => g.S().cows.filter(c => c.stall === id).length;
  assert.equal(by(s2.id), 6); assert.equal(by(null), 2);
  const s3 = g.put('stall', -30, 40); g.run(3);
  assert.equal(by(null), 0); assert.equal(by(s3.id), 2);
});

test('Holz: Bretter lassen sich beim Händler verkaufen (billiger als im Einkauf)', () => {
  const g = boot(ALM);
  assert.equal(g.Sim.sell('bretter', 5), 0, 'ohne Händler kein Verkauf');
  g.Sim.spawnTrader(); assert.ok(g.run(300, () => g.S().flags.traderArrived) >= 0);
  const t0 = g.S().res.taler, b0 = g.S().res.bretter, price = g.S().trader.prices.bretter;
  assert.ok(price >= 1 && price < g.BALANCE.buy.bretter, 'kein Gewinn durch Kaufen und Zurückverkaufen');
  assert.equal(g.Sim.sell('bretter', 10), 10);
  assert.equal(g.S().res.bretter, b0 - 10); assert.equal(g.S().res.taler, t0 + 10 * price);
  assert.equal(g.Sim.stat('sold.bretter'), 10);
  assert.equal(g.Sim.sell('proviant', 5), 0, 'Waren ohne Preis werden nicht angenommen');
  assert.ok(Number.isFinite(g.S().res.taler));
});

test('Namen: auch in einer großen Siedlung heißt niemand „Knecht“ und keiner doppelt', () => {
  const g = boot(Object.assign({}, ALM, { knechte: 0, cows: 0 }));
  for (let i = 0; i < 30; i++) g.put('wohnhuette', (i % 6) * 14 - 40, Math.floor(i / 6) * 14 - 60);
  const want = g.Sim.housing().cap;
  assert.ok(want >= 60);
  assert.ok(g.run(60 * 30, () => g.S().agents.length >= want) >= 0, 'alle Betten belegt');
  const names = g.S().agents.map(a => a.name);
  assert.equal(new Set(names).size, names.length, 'keine doppelten Namen');
  assert.ok(!names.some(n => /^(Knecht|undefined)?$/.test(n)), 'kein Platzhaltername');
});

test('Namen: viele Kühe, alle verschieden', () => {
  const g = boot(Object.assign({}, ALM, { cows: 0, res: { taler: 9999, proviant: 500 } }));
  for (let i = 0; i < 7; i++) { const s = g.put('stall', i * 16 - 50, 40); for (let k = 0; k < 6; k++) assert.ok(g.Sim.buyCow(s.id)); }
  const names = g.S().cows.map(c => c.name);
  assert.equal(names.length, 42); assert.equal(new Set(names).size, 42);
  assert.ok(!names.includes('Kuh'));
});

test('Spielstand: alte Stände (v1) werden beim Laden angepasst', () => {
  const g = boot(ALM);
  g.Sim.spawnTrader(); g.run(5);
  const old = JSON.parse(g.Sim.serialize());
  old.v = 1; delete old.trader.prices.bretter;
  for (const b of old.buildings) delete b.milk;
  for (const a of old.agents) { if (a.base === 'knecht') a.name = 'Knecht'; delete a.asleep; }
  for (const c of old.cows) c.name = 'Kuh';
  g.Sim.load(JSON.stringify(old));
  const S = g.S();
  assert.equal(S.v, 2);
  assert.ok(S.trader.prices.bretter >= 1);
  assert.ok(S.buildings.filter(b => b.type === 'stall').every(b => b.milk === 0));
  assert.equal(new Set(S.agents.map(a => a.name)).size, S.agents.length);
  assert.equal(new Set(S.cows.map(c => c.name)).size, S.cows.length);
  g.run(120);   // läuft ohne Fehler weiter
  const again = g.Sim.serialize(); g.Sim.load(again); assert.equal(g.S().v, 2);
});

test('Gebäudeschaden: beschädigte Betriebe stehen still, Reparatur kostet Bretter, Zerstörung räumt auf', () => {
  const g = boot(ALM);
  const S = g.S(), hf = S.buildings.find(b => b.type === 'holzfaeller'), stall = S.buildings.find(b => b.type === 'stall');
  g.run(5); assert.ok(hf.worker);
  g.Sim.damage(hf.id, 0.7, 'test');
  assert.equal(g.Sim.usable(hf), false); assert.equal(hf.worker, null, 'der Arbeiter ist frei');
  g.run(10); assert.equal(hf.worker, null, 'niemand fängt in der Ruine an');
  const b0 = S.res.bretter, cost = g.Sim.repairCost(hf).bretter;
  assert.ok(cost >= 1);
  assert.equal(g.Sim.repair(hf.id), true);
  assert.equal(S.res.bretter, b0 - cost); assert.equal(g.Sim.hpOf(hf), 1);
  g.run(5); assert.ok(hf.worker, 'nach der Reparatur wird wieder gearbeitet');
  S.res.bretter = 0; g.Sim.damage(hf.id, 0.3, 'test'); assert.equal(g.Sim.repair(hf.id), false, 'ohne Bretter keine Reparatur');
  const r0 = JSON.stringify(S.res);
  g.Sim.damage(stall.id, 1, 'test');
  assert.ok(!S.buildings.includes(stall), 'zerstörtes Gebäude ist weg');
  assert.equal(JSON.stringify(S.res), r0, 'keine Erstattung bei Zerstörung');
  assert.ok(S.cows.every(c => c.stall === null));
  const alm = S.buildings.find(b => b.type === 'almhaus'); g.Sim.damage(alm.id, 5, 'test');
  assert.ok(S.buildings.includes(alm), 'das Almhaus bleibt als Ruine stehen');
  g.run(30);
});

test('Spielstand: zu neue oder kaputte Stände werden abgelehnt, das laufende Spiel bleibt heil', () => {
  const g = boot(ALM);
  g.run(5);
  const cur = g.S(), good = JSON.parse(g.Sim.serialize());
  assert.throws(() => g.Sim.load(JSON.stringify(Object.assign({}, good, { v: g.Sim.SAVE_VERSION + 1 }))), /neueren/);
  assert.throws(() => g.Sim.load('{"v":2}'), /unvollständig/);
  assert.throws(() => g.Sim.load('kein json'));
  assert.equal(g.S(), cur, 'der Zustand vor dem Ladeversuch gilt weiter');
  g.run(5);
  const lean = JSON.parse(JSON.stringify(good)); delete lean.res.sirup;
  g.Sim.load(lean); assert.equal(g.S().res.sirup, 0, 'fehlende Waren werden ergänzt');
});

test('Verpflegung: die Leute leben auch von eigener Erzeugung – Billiges zuerst, Bergkäse zuletzt', () => {
  // ohne Sennerei und Keller, damit niemand die Vorräte weiterverarbeitet
  const g = boot(Object.assign({}, ALM, { cows: 0, buildings: ALM.buildings.filter(b => !['sennerei', 'kaesekeller', 'sudhuette'].includes(b.type)), res: { proviant: 0, milch: 3, kaese: 2, bergkaese: 4, sirup: 2 } }));
  const S = g.S(), hungry = () => g.toasts.some(t => /hungern/.test(t));
  g.run(g.BALANCE.eatInterval + 1);
  assert.ok(S.res.milch < 3, 'Milch wird zuerst gegessen');
  assert.equal(S.res.bergkaese, 4, 'der Bergkäse bleibt vorerst liegen');
  assert.equal(hungry(), false);
  S.res.milch = 0; S.res.kaese = 0;
  g.run(g.BALANCE.eatInterval + 1);
  assert.ok(S.res.bergkaese < 4, 'ohne Billigeres wird Bergkäse gegessen');
  assert.equal(S.res.sirup, 2, 'Sirup kommt zuletzt');
  assert.equal(hungry(), false, 'niemand hungert, solange die Alm etwas hergibt');
  assert.equal(S.fed, 1);
  S.res.bergkaese = 0; S.res.sirup = 0;
  g.run(g.BALANCE.eatInterval + 1);
  assert.equal(hungry(), true, 'erst wenn gar nichts mehr da ist, wird gehungert');
});

test('Selber melken: der Spieler kann eine volle Kuh auch ohne Hirten melken', () => {
  // kein Knecht da → der Stall hat keinen Hirten
  const g = boot(Object.assign({}, ALM, { knechte: 0, cows: 2 })), S = g.S();
  const stall = S.buildings.find(b => b.type === 'stall'), c = S.cows[0];
  c.milk = 0.2; assert.equal(g.Sim.milkCow(c.id), false); assert.match(g.Sim.milkBlock(c.id), /leer/);
  assert.ok(g.run(200, () => c.milk >= 1) >= 0);
  const m0 = S.res.milch;
  assert.equal(g.Sim.milkCow(c.id), true);
  assert.equal(S.res.milch, m0 + 1); assert.equal(stall.milk, 1, 'die Kanne steht im Stall der Kuh');
  assert.ok(c.milk < 1); assert.equal(g.Sim.stat('handmilked'), 1);
  assert.equal(g.Sim.milkCow(c.id), false, 'nicht zweimal hintereinander');
  g.Sim.setShelter(stall.id, true); g.run(1);
  S.cows[1].milk = 2; assert.equal(g.Sim.milkCow(S.cows[1].id), false, 'auf dem Weg in den Stall nicht');
});

test('Spielstand: ein echter Stand der ersten veröffentlichten Fassung (v1) lädt und läuft weiter', async () => {
  const { readFileSync } = await import('node:fs');
  const saved = JSON.parse(readFileSync(new URL('./fixtures/stand-v1.json', import.meta.url), 'utf8'));
  assert.equal(saved.sim.v, 1); assert.ok(saved.sim.agents.filter(a => a.name === 'Knecht').length >= 2, 'der alte Stand enthält den Namensfehler');
  const g = boot(ALM);
  g.Sim.load(saved.sim);
  const S = g.S();
  assert.equal(S.v, g.Sim.SAVE_VERSION);
  assert.equal(new Set(S.agents.map(a => a.name)).size, S.agents.length, 'keine doppelten Namen mehr');
  assert.ok(!S.agents.some(a => a.name === 'Knecht'), 'niemand heißt mehr „Knecht“');
  assert.equal(S.cows.length, saved.sim.cows.length); assert.equal(S.buildings.length, saved.sim.buildings.length);
  for (const k of g.RES_ORDER) assert.ok(Number.isFinite(S.res[k]), k);
  const m0 = g.Sim.stat('produced.milch'), b0 = g.Sim.stat('produced.bretter');
  S.clock = 8; g.run(600);
  assert.ok(g.Sim.stat('produced.milch') > m0 && g.Sim.stat('produced.bretter') > b0, 'die Alm arbeitet weiter');
  for (const k of g.RES_ORDER) assert.ok(Number.isFinite(S.res[k]) && S.res[k] >= -1e-9, k + ' = ' + S.res[k]);
  g.Sim.load(g.Sim.serialize()); g.run(60);
});

test('Mehrere Ställe: jeder Stall bekommt seine eigene Weide, die Kühe gehen abends in ihren Stall', () => {
  // Stall 2 steht näher an Weide 1 als an Weide 2 – früher grasten deshalb beide Herden auf Weide 1
  const g = boot(Object.assign({}, ALM, { cows: 0, knechte: 4, res: { taler: 500, proviant: 5000 } }));
  const S = g.S(), s1 = S.buildings.find(b => b.type === 'stall'), w1 = S.buildings.find(b => b.type === 'weide');
  g.put('wohnhuette', -20, 30);
  const s2 = g.put('stall', w1.x + 4, w1.z + 22), w2 = g.put('weide', w1.x + 10, w1.z + 62);
  g.run(2);
  assert.ok(Math.hypot(s2.x - w1.x, s2.z - w1.z) < Math.hypot(s2.x - w2.x, s2.z - w2.z), 'Aufbau: Stall 2 liegt näher an Weide 1');
  assert.notEqual(g.Sim.pastureOfStall(s1).id, g.Sim.pastureOfStall(s2).id, 'die Ställe teilen sich die Weiden auf');
  for (let i = 0; i < 3; i++) { assert.ok(g.Sim.buyCow(s1.id)); assert.ok(g.Sim.buyCow(s2.id)); }
  const inRect = (c, w) => { const r = g.Sim.rectOf('weide', w.x, w.z, w.rot); return c.x >= r.x0 && c.x <= r.x1 && c.z >= r.z0 && c.z <= r.z1; };
  S.clock = 8;
  assert.ok(g.run(400, () => S.cows.every(c => c.state === 'graze' && !c.moving && inRect(c, g.Sim.pastureOfStall(g.Sim.getB(c.stall))))) >= 0, 'jede Herde grast auf der Weide ihres Stalls');
  // Glocke an Stall 1: nur dessen Kühe gehen, und zwar in Stall 1
  g.Sim.setShelter(s1.id, true);
  assert.ok(g.run(200, () => S.cows.filter(c => c.stall === s1.id).every(c => c.state === 'inStall')) >= 0);
  assert.ok(S.cows.filter(c => c.stall === s2.id).every(c => c.state !== 'inStall' && c.next !== 'inStall'), 'die Herde von Stall 2 bleibt draußen');
  g.Sim.setShelter(s1.id, false); g.run(30);
  // der Spieler kann die Weide festlegen und eine Kuh umstellen
  assert.equal(g.Sim.setPasture(s2.id, w1.id), true); assert.equal(g.Sim.pastureOfStall(s2).id, w1.id);
  assert.equal(g.Sim.pastureOfStall(s1).id, w2.id, 'der andere Stall weicht auf die freie Weide aus');
  assert.equal(g.Sim.setPasture(s2.id, 0), true, 'zurück auf Automatik');
  const c = S.cows.find(q => q.stall === s1.id);
  assert.equal(g.Sim.moveCow(c.id, s2.id), true); assert.equal(c.stall, s2.id);
  assert.match(g.Sim.moveCowBlock(c.id, s2.id), /schon/);
  assert.ok(g.run(300, () => c.state === 'graze' && inRect(c, g.Sim.pastureOfStall(s2))) >= 0, 'die umgestellte Kuh wechselt die Weide');
  g.Sim.load(g.Sim.serialize()); g.run(5);
  assert.notEqual(g.Sim.pastureOfStall(g.S().buildings.find(b => b.id === s1.id)).id, g.Sim.pastureOfStall(g.S().buildings.find(b => b.id === s2.id)).id);
});

test('Angriffsbefehl in jedem Bild wiederholt (Dauerklicken): die Wehrleute schlagen trotzdem zu', () => {
  const g = boot('endlos', 3), { Sim } = g, S = Sim.S;
  S.clock = 10; S.res.gewehr = 0; S.res.munition = 0; Sim.kampf.muster('all');
  const ids = S.agents.filter(a => a.duty && a.duty.k === 'wehr').map(a => a.id); assert.ok(ids.length >= 1, 'es gibt Wehrleute');
  const a0 = Sim.getA(ids[0]); Sim.kampf.spawn('wolf', 1, { x: a0.x + 6, z: a0.z + 6 });
  const w = S.foes[S.foes.length - 1]; assert.ok(w, 'der Wolf ist da');
  const hp0 = w.hp;
  g.tick(40, () => { if (S.foes.includes(w)) Sim.kampf.order(ids, { attack: w.id }); return !S.foes.includes(w); });
  assert.ok(!S.foes.includes(w) || w.hp < hp0, `der Wolf wurde getroffen (${w.hp} von ${hp0})`);
});

test('Palisade: Wanderer, Händler und Bewohner gehen durchs Tor – niemand läuft durch ein Wandstück, auch wenn das Tor nicht am Saumpfad steht', () => {
  const g = boot('wirt', 1, { missions: true }), { Sim } = g, S = Sim.S, X = Sim.X, B = g.BUILDINGS;
  Sim.goEndless(); Sim.unlockAll(); S.season = 'sommer'; S.clock = 8; Sim.setWeather('clear', 1e6); S.res.proviant = 999;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const b of S.buildings) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x); z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z); }
  const snap = v => Math.floor(v / 2) * 2 + 1; x0 = snap(x0 - 12); x1 = snap(x1 + 12); z0 = snap(z0 - 12); z1 = snap(z1 + 12);
  const gate = [x0, snap((z0 + z1) / 2)];   // Tor an der Westseite, der Saumpfad kommt von Süden
  const ring = []; for (let x = x0; x <= x1; x += 2) ring.push([x, z0], [x, z1]); for (let z = z0 + 2; z < z1; z += 2) ring.push([x0, z], [x1, z]);
  for (const [x, z] of ring) { const tor = x === gate[0] && z === gate[1]; assert.ok(Sim.place(tor ? 'tor' : 'palisade', x, z, tor ? 1 : 0, { free: true, instant: true, ignoreAlm: true }), `Wandstück ${x},${z}`); }
  const inWall = e => { const id = X.wallAt(e.x, e.z), b = id && Sim.getB(id); return !!b && !!B[b.type].wall && Math.abs(e.x - b.x) < 0.7 && Math.abs(e.z - b.z) < 0.7; };
  const hits = new Set(); let n = 0, inn = 0, gesehen = new Set();
  Sim.spawnTrader && Sim.spawnTrader();
  for (let t = 0; t < 900; t += 1 / 30) {
    Sim.update(1 / 30); n++;
    if (n % 900 === 1 && (S.guests || []).length < 8) Sim.gaeste.spawn(2);
    if (n % 3) continue;
    for (const e of S.guests || []) { gesehen.add(e.id); if (e.state !== 'away' && inWall(e)) hits.add('Gast ' + e.name); if (e.x > x0 && e.x < x1 && e.z > z0 && e.z < z1) inn++; }
    for (const e of S.agents) if (inWall(e)) hits.add(e.name);
    if (S.trader && inWall(S.trader)) hits.add('Händler');
  }
  assert.ok(gesehen.size >= 4 && inn > 0, 'es kamen Wanderer, und sie waren innerhalb des Rings');
  assert.deepEqual([...hits], [], 'niemand in einem Wandstück');
});

test('Großer Trupp auf der Bergalm: steht irgendwo eine Palisade, bleibt trotzdem niemand im Tal auf dem Saumpfad stecken', () => {
  const g0 = boot({ clock: 8, weather: 'clear' });
  const g = boot(Object.assign({}, g0.MISSIONS.endlos.start, { map: { size: 'gross', land: 'bergalm' } }), 3), { Sim } = g, S = Sim.S;
  S.clock = 9; Sim.setWeather('clear', 1e6);
  for (const [x, z] of [[41, 41], [43, 41], [45, 41]]) assert.ok(Sim.place('palisade', x, z, 0, { free: true, instant: true, ignoreAlm: true }));
  const out = Sim.kampf.spawn('soeldner', 20, { from: 'pfad', quiet: true });
  assert.equal(out.length, 20); assert.ok(out.every(f => f.state === 'come'), 'alle im Anmarsch');
  out[19].hp -= 1;   // ein Angeschossener in der Schlange bricht den Anmarsch ab – auch er muss von außerhalb des Wegegitters heraufkommen
  g.tick(60);
  const unten = S.foes.filter(f => out.includes(f) && f.z > 100);
  assert.equal(unten.length, 0, `niemand hängt im Tal (${unten.length})`);
});

test('Weidezaun: Kühe gehen nur durchs Gatter hinein und hinaus – über einen ganzen Tag mit Heimweg in den Stall (Leute steigen drüber)', () => {
  const g = boot('sommer', 1, { missions: true }), { Sim } = g, S = Sim.S, F = Sim.X.FENCES.weide;
  Sim.goEndless(); S.clock = 6; Sim.setWeather('clear', 1e6);
  const W = S.buildings.filter(b => b.type === 'weide' && b.prog >= 1); assert.ok(W.length >= 1 && S.cows.length >= 2);
  const loc = (b, x, z) => { const a = b.rot * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), dx = x - b.x, dz = z - b.z; return [dx * c - dz * s, dx * s + dz * c]; };
  const inside = P => P[0] > F.x0 && P[0] < F.x1 && P[1] > F.z0 && P[1] < F.z1;
  const last = new Map(), quer = []; let tor = 0, kuhTor = 0;
  const track = (kind, list) => { for (const e of list) for (const b of W) {
    const P = loc(b, e.x, e.z), k = kind + (e.id || e.name) + ':' + b.id, q = last.get(k); last.set(k, P);
    if (!q || Math.hypot(P[0] - q[0], P[1] - q[1]) > 3 || inside(P) === inside(q)) continue;
    const M = [(P[0] + q[0]) / 2, (P[1] + q[1]) / 2];
    if (Math.hypot(M[0] - F.gate[0], M[1] - F.gate[1]) < F.gw + 0.4) { tor++; if (kind === 'kuh') kuhTor++; } else quer.push(`${kind} ${e.name || e.id} bei ${M.map(v => v.toFixed(1)).join(',')} (${e.state || ''})`);
  } };
  for (let t = 0; t < BALANCE_DAY(g) * 1.3; t += 1 / 30) { Sim.update(1 / 30); track('kuh', S.cows); }
  assert.ok(kuhTor >= S.cows.length * 2, `die Kühe sind durchs Gatter aus- und eingegangen (${kuhTor})`);
  assert.deepEqual(quer, [], 'niemand quer über den Zaun');
  assert.ok(Sim.stat('produced.milch') > 0, 'gemolken wird weiterhin');
  // Gewitter: Kühe in Panik rennen kreuz und quer – auch sie kommen nur durchs Gatter. (Früher ging eine Kuh, die dicht am Zaun stand, quer
  // hindurch: Im Randstreifen des Zauns fand sich kein Umweg außen herum.)
  for (const seed of [2, 3]) {
    const h = boot('sommer', seed, { missions: true }), T = h.Sim.S; h.Sim.goEndless(); T.clock = 6; h.Sim.setWeather('clear', 1e6);
    const V = T.buildings.filter(b => b.type === 'weide' && b.prog >= 1), vor = new Map(), durch = []; let panik = 0, gatter = 0;
    for (let t = 0; t < 2600; t += 1 / 30) {
      h.Sim.update(1 / 30); if (Math.abs(t % 500 - 100) < 0.02) h.Sim.setWeather('storm', 200);
      for (const c of T.cows) for (const b of V) {
        if (c.state === 'panic') panik++;
        const P = loc(b, c.x, c.z), k = c.id + ':' + b.id, q = vor.get(k); vor.set(k, P);
        if (!q || Math.hypot(P[0] - q[0], P[1] - q[1]) > 3 || inside(P) === inside(q)) continue;
        const M = [(P[0] + q[0]) / 2, (P[1] + q[1]) / 2];
        if (Math.hypot(M[0] - F.gate[0], M[1] - F.gate[1]) < F.gw + 0.4) gatter++; else durch.push(`${c.name} bei ${M.map(v => v.toFixed(1)).join(',')} (${c.state})`);
      }
    }
    assert.ok(panik > 200, `Saat ${seed}: das Gewitter hat die Kühe in Panik versetzt (${panik})`); assert.ok(gatter >= 4, `Saat ${seed}: durchs Gatter (${gatter})`);
    assert.deepEqual(durch, [], `Saat ${seed}: auch in Panik geht keine Kuh durch den Zaun`);
    h.restoreRandom();
  }
});
function BALANCE_DAY(g) { return g.BALANCE.dayLength; }

// ----------------------------- Ring ohne Tor -------------------------------
// Baut einen geschlossenen Palisadenring um alle Gebäude der Mission (ohne Tor); liefert die Grenzen und Prüfhilfen
function torloserRing(g, rand = 12) {
  const { Sim } = g, S = Sim.S, X = Sim.X;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const b of S.buildings) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x); z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z); }
  const snap = v => Math.floor(v / 2) * 2 + 1; x0 = snap(x0 - rand); x1 = snap(x1 + rand); z0 = snap(z0 - rand); z1 = snap(z1 + rand);
  const ring = []; for (let x = x0; x <= x1; x += 2) ring.push([x, z0], [x, z1]); for (let z = z0 + 2; z < z1; z += 2) ring.push([x0, z], [x1, z]);
  for (const [x, z] of ring) assert.ok(Sim.place('palisade', x, z, 0, { free: true, instant: true, ignoreAlm: true }), `Wandstück ${x},${z}`);
  const drin = e => e.x > x0 && e.x < x1 && e.z > z0 && e.z < z1;
  const alle = () => [].concat(S.agents.map(a => ['Bewohner ' + a.name, a]), S.cows.filter(c => c.state !== 'inStall').map(c => ['Kuh ' + c.name, c]),
    (S.guests || []).filter(q => q.state !== 'away' && !q.asleep).map(q => ['Gast ' + q.id, q]), S.trader ? [['Händler', S.trader]] : [], (S.sheep || []).map(q => ['Schaf ' + q.id, q]), (S.dogs || []).map(q => ['Hund ' + q.name, q]));
  const seite = new Map(), inWand = new Set(), wechsel = new Set();
  const pruefe = () => { for (const [k, e] of alle()) { if (X.inWand(e.x, e.z)) inWand.add(k); const s = drin(e), o = seite.get(k); if (o !== undefined && o !== s) wechsel.add(k); seite.set(k, s); } };
  return { x0, x1, z0, z1, drin, pruefe, inWand, wechsel, sued: () => S.buildings.find(b => b.type === 'palisade' && b.z === z1 && Math.abs(b.x - snap(Sim.MARKET[0])) < 1.1) || S.buildings.find(b => b.type === 'palisade' && b.z === z1) };
}

test('Ring ohne Tor: einen ganzen Tag lang steht niemand in einem Wandstück und niemand wechselt die Seite; es wird gewarnt; mit eingesetztem Tor normalisiert sich alles', () => {
  const g = boot('wirt', 1, { missions: true }), { Sim } = g, S = Sim.S, X = Sim.X, kf = Sim.kampf;
  Sim.goEndless(); Sim.unlockAll(); S.season = 'sommer'; S.clock = 6; Sim.setWeather('clear', 1e6); S.res.proviant = 999; Sim.events.random(false);
  assert.equal(X.wandTrennt(0, 0, 0, 100), false, 'ohne Wände trennt nichts');
  const halte = {}; g.Bus.on('wand:halt', (e, art) => { halte[art] = (halte[art] || 0) + 1; });
  const R = torloserRing(g), rep0 = Sim.gaeste.reputation();
  assert.equal(X.wandTrennt(Sim.MARKET[0], Sim.MARKET[1], Sim.MARKET[0], R.z1 + 8), true, 'der Ring trennt den Markt vom Saumpfad');
  assert.equal(Sim.findPath(Sim.MARKET[0], R.z1 + 8, Sim.MARKET[0], Sim.MARKET[1], true), null, 'kein Weg hinein');
  const p = Sim.findPath(Sim.MARKET[0], R.z1 + 12, Sim.MARKET[0], Sim.MARKET[1]), e = p[p.length - 1];
  assert.equal(p.cut, true); assert.ok(e[1] > R.z1 && e[1] < R.z1 + 4, `der Weg endet vor der Wand (z = ${e[1]}, Wand bei ${R.z1})`);
  Sim.spawnTrader(); g.run(1);
  assert.equal(kf.locked(), true); assert.ok(kf.enclosed().n > 5, 'die Alm ist abgeschnitten');
  assert.ok(g.toasts.some(t => /Der Ring hat kein Tor – niemand kommt hinein oder hinaus/.test(t)), 'Warnung beim Schließen des Rings');
  let n = 0; const t0 = S.t, arr0 = Sim.stat('guests.arrived');
  while (S.t - t0 < g.BALANCE.dayLength) { Sim.update(1 / 30); n++; if (n % 900 === 1 && (S.guests || []).length < 8) Sim.gaeste.spawn(2); if (n % 2 === 0) R.pruefe(); }
  assert.deepEqual([...R.inWand], [], 'niemand in einem Wandstück'); assert.deepEqual([...R.wechsel], [], 'niemand wechselt die Seite');
  assert.ok(g.toasts.filter(t => /Der Ring hat (noch immer )?kein Tor/.test(t)).length >= 3, 'die Warnung wiederholt sich');
  assert.ok(halte.gast >= 4 && halte.haendler >= 1 && halte.bewohner >= 1, 'Gäste, Händler und Bewohner blieben vor der Wand stehen: ' + JSON.stringify(halte));
  assert.equal(Sim.stat('guests.arrived'), arr0, 'kein Gast kam herein'); assert.ok(Sim.gaeste.reputation() < rep0, 'abgewiesene Gäste kosten Ruf');
  assert.ok(S.trader ? !R.drin(S.trader) : true, 'der Händler blieb draußen'); assert.ok(g.toasts.some(t => /Händler kommt nicht durch/.test(t)));
  assert.ok(S.agents.every(R.drin) && S.cows.every(c => c.state === 'inStall' || R.drin(c)), 'Leute und Vieh sind auf ihrer Seite geblieben');
  assert.ok(S.agents.some(a => /Kommt nicht durch/.test(a.status)) || halte.bewohner > 10, 'wer hinaus müsste, wartet an der Wand');
  // Spielstand mit torlosem Ring: lädt und läuft weiter, ohne dass jemand durch die Wand geht
  const h = boot({ clock: 8, weather: 'clear' }); h.Sim.load(Sim.serialize()); assert.equal(h.Sim.kampf.locked(), true);
  const hw = []; for (let i = 0; i < 3000; i++) { h.Sim.update(1 / 30); for (const a of h.Sim.S.agents) if (h.Sim.X.inWand(a.x, a.z)) hw.push(a.name); }
  assert.deepEqual(hw, [], 'auch nach dem Laden steht niemand in der Wand'); h.restoreRandom();
  // ein Wandstück zum Tor umbauen: kostet ein Tor, der Durchgang ist sofort offen, alles normalisiert sich
  const stueck = R.sued(); S.res.bretter = 3; assert.match(kf.gateBlock(stueck.id), /Zu wenig/); assert.equal(kf.toGate(stueck.id), null);
  S.res.bretter = 20; assert.equal(kf.gateBlock(stueck.id), '');
  const n0 = S.buildings.length, tor = kf.toGate(stueck.id);
  assert.ok(tor && tor.type === 'tor' && tor.x === stueck.x && tor.z === stueck.z); assert.equal(S.res.bretter, 20 - g.BUILDINGS.tor.cost.bretter); assert.equal(S.buildings.length, n0);
  assert.equal(X.wandTrennt(Sim.MARKET[0], Sim.MARKET[1], Sim.MARKET[0], R.z1 + 8), false);
  g.run(1); assert.equal(kf.locked(), false); assert.ok(g.toasts.some(t => /wieder einen Durchgang/.test(t)));
  g.toasts.length = 0; R.inWand.clear(); S.clock = 7; if (!S.trader) Sim.spawnTrader();
  const t1 = S.t; let marktDa = false;
  while (S.t - t1 < g.BALANCE.dayLength) { Sim.update(1 / 30); n++; if (n % 900 === 1 && (S.guests || []).length < 8) Sim.gaeste.spawn(2); if (n % 2 === 0) R.pruefe(); if (S.trader && S.trader.state === 'waiting' && R.drin(S.trader)) marktDa = true; }
  assert.deepEqual([...R.inWand], [], 'auch mit Tor steht niemand in einem Wandstück');
  assert.ok(Sim.stat('guests.arrived') >= arr0 + 4, 'die Gäste kommen wieder herein'); assert.ok(marktDa, 'der Händler steht wieder am Marktplatz');
  assert.equal(g.toasts.filter(t => /kein Tor/.test(t)).length, 0, 'keine Warnung mehr'); assert.ok(tor.prog >= 1, 'das Tor ist fertig gebaut');
  assert.ok(!S.agents.some(a => /Kommt nicht durch/.test(a.status)), 'niemand wartet mehr an der Wand');
  g.restoreRandom();
});

test('Ring ohne Tor: Kühe bleiben auf ihrer Seite (kein Stall durch die Wand), Schafe und Hund gehen nicht hindurch, ein eingeschlossener Händler wartet auf ein Tor', () => {
  const g = boot('sommer', 1, { missions: true }), { Sim } = g, S = Sim.S, X = Sim.X;
  Sim.goEndless(); Sim.unlockAll(); S.clock = 9; Sim.setWeather('clear', 1e6); Sim.events.random(false); S.res.taler = 500;
  // der Händler steht schon am Markt, als der Ring geschlossen wird
  Sim.spawnTrader(); assert.ok(g.run(400, () => S.trader && S.trader.state === 'waiting') >= 0);
  const R = torloserRing(g, 10); g.run(1); assert.ok(R.drin(S.trader));
  // eine Kuh steht draußen und soll in den Stall: sie bleibt vor der Wand und grast dort
  const c = S.cows[0], st = Sim.getB(c.stall); c.x = Sim.MARKET[0] + 6; c.z = R.z1 + 10; c.state = 'graze'; c.moving = false; c.t = 1e9;
  Sim.setShelter(st.id, true);
  assert.ok(g.run(200, () => c.state === 'graze' && c.z < R.z1 + 4.5) >= 0, 'die Kuh geht bis an die Wand'); assert.ok(!R.drin(c) && c.state !== 'inStall', 'und bleibt draußen');
  assert.ok(g.toasts.some(t => /Vieh kommt nicht in den Stall/.test(t)));
  // Schafe und Hund: die Herde ist drinnen, ein Bezugspunkt draußen lockt sie nicht durch die Wand
  const fold = g.put('schaeferei', (R.x0 + R.x1) / 2, R.z1 - 16); assert.ok(R.drin(fold), 'die Schäferei steht im Ring'); g.run(3); Sim.schafe.add(8, { f: fold.id }); const d = Sim.schafe.addDog(fold.id); g.run(20);
  assert.ok(S.sheep.every(R.drin) && R.drin(d));
  fold.fl.x = Sim.MARKET[0]; fold.fl.z = R.z1 + 14; fold.fl.path = null; fold.fl.m = 'graze'; fold.fl.t = 1e9;
  let quer = 0; g.run(60, () => { fold.fl.x = Sim.MARKET[0]; fold.fl.z = R.z1 + 14; for (const s of S.sheep.concat([d])) if (X.inWand(s.x, s.z) || !R.drin(s)) quer++; return false; });
  assert.equal(quer, 0, 'kein Schaf und kein Hund in oder hinter der Wand');
  // ein neuer Knecht steigt vom Tal herauf: er wartet vor der Wand und zieht ein, sobald es ein Tor gibt
  g.put('wohnhuette', (R.x0 + R.x1) / 2 - 14, R.z1 - 16); const k0 = S.agents.length; S.immT = 0;
  assert.ok(g.run(60, () => S.agents.length > k0) >= 0, 'ein Knecht macht sich auf den Weg'); const neu = S.agents[S.agents.length - 1];
  assert.ok(g.run(400, () => /Steht vor der Palisade/.test(neu.status)) >= 0, 'er steht vor der Wand'); assert.ok(neu.arriving && !R.drin(neu));
  g.run(40); assert.ok(neu.arriving && !R.drin(neu) && !X.inWand(neu.x, neu.z), 'und bleibt dort');
  // der Händler will abends ins Tal und kommt nicht hinaus: er wartet (und bleibt erreichbar), bis ein Tor steht
  S.clock = g.BALANCE.marketTo + 0.1; g.run(120);
  assert.ok(S.trader && S.trader.state === 'waiting' && R.drin(S.trader), 'der Händler ist eingeschlossen und wartet'); assert.ok(g.toasts.some(t => /Händler ist eingeschlossen/.test(t)));
  S.res.bretter = 20; assert.ok(Sim.kampf.toGate(R.sued().id));
  assert.ok(g.run(600, () => !S.trader) >= 0, 'mit Tor zieht er ab');
  assert.ok(g.run(600, () => !neu.arriving) >= 0, 'der Knecht zieht durchs Tor ein'); assert.ok(R.drin(neu));
  g.restoreRandom();
});

test('Hirtenhund: Ein Trupp, der lange bei der Herde steht (Soldaten durchkämmen die Alm), wird einmal gemeldet – nicht alle halbe Minute', () => {
  const g = boot(Object.assign({}, ALM, { buildings: ALM.buildings.filter(b => b.type !== 'weide' && b.type !== 'stall'), cows: 0 }), 7), { Sim } = g, S = Sim.S, ZD = g.BALANCE.schafe.dog;
  const fold = g.put('schaeferei', -10, 32); g.run(2.5); Sim.schafe.add(12, { f: fold.id }); const d = Sim.schafe.addDog(fold.id); g.run(40);
  const alarme = []; g.Bus.on('dog:alarm', (hund, art) => alarme.push(art));
  const kind = g.BALANCE.kampf.foes.soldat ? 'soldat' : 'soeldner';
  const halte = (fs, dx) => { for (const f of fs) { f.x = fold.fl.x + dx; f.z = fold.fl.z + 34; f.hp = f.max; f.state = 'main'; f.path = null; } };
  const trupp = Sim.kampf.spawn(kind, 3, { x: fold.fl.x + 30, z: fold.fl.z + 34, quiet: true });
  let herdeAlarm = 0;
  g.run(ZD.calm * 6, () => { halte(trupp, 30); if (S.schafe.alarm > 0) herdeAlarm++; return false; });   // drei Minuten stehen sie in Witterung, greifen aber nichts an
  const meld = () => g.toasts.filter(t => /schlägt an/.test(t)).length;
  assert.equal(alarme.length, 1, `ein Alarm für denselben Trupp (${alarme.length})`); assert.equal(meld(), 1, 'eine Meldung');
  assert.ok(herdeAlarm > ZD.calm * 6 * 30 * 0.9, 'die Herde bleibt trotzdem die ganze Zeit gewarnt (am Pferch)');
  // kurz außer Witterung und wieder da: derselbe Trupp wird nicht noch einmal gemeldet
  g.run(ZD.calm + 5, () => { halte(trupp, 200); return false; }); g.run(20, () => { halte(trupp, 30); return false; });
  assert.equal(meld(), 1, 'derselbe Trupp kehrt zurück: keine neue Meldung'); assert.ok(S.schafe.alarm > 0, 'aber die Herde ist wieder gewarnt');
  // eine andere Gefahr meldet er sofort
  for (const f of trupp) { f.hp = 0; f.dead = true; } g.run(2);
  Sim.kampf.spawn('wolf', 2, { x: fold.fl.x + 26, z: fold.fl.z + 20, quiet: true });
  assert.ok(g.run(30, () => meld() === 2) >= 0, 'Wölfe meldet er neu'); assert.equal(alarme[alarme.length - 1], 'wolf');
  assert.ok(d.hp > 0); g.restoreRandom();
});

test('Verbündete: Wer erst nach der Entwarnung eintrifft, hält nicht wieder Wache – er kehrt um; bei Gefahr stehen sie als Wehrleute bei', () => {
  const g = boot(Object.assign({}, ALM, { mode: 'endless' })), { Sim } = g, S = Sim.S, K = Sim.krise, kf = Sim.kampf;
  Sim.events.random(false); K.enable({ nachbarn: true }); const n0 = S.agents.length;
  // ohne Gefahr gerufen (oder zu spät gekommen): keine Wehrleute, sie gehen gleich wieder heim
  const l = K.verbuendete('sonnberg', 2); assert.equal(l.length, 2);
  assert.ok(l.every(a => !kf.isWehr(a)), 'ohne Gefahr wird niemand aufgeboten'); assert.equal(kf.wehr().length, 0);
  assert.ok(g.toasts.some(t => /alles ruhig/.test(t)));
  let wache = 0; assert.ok(g.run(600, () => { if (kf.wehr().length) wache++; return S.agents.length === n0; }) >= 0, 'sie gehen wieder heim'); assert.equal(wache, 0, 'und halten unterwegs nie Wache');
  // der Ruf ist unterwegs, die Gefahr aber schon vorbei: sie kehren auf halbem Weg um
  S.krise.nb.sonnberg.bund = true; S.krise.ruf.push({ nb: 'sonnberg', t: 3, n: 2 }); g.toasts.length = 0;
  g.run(10); assert.equal(S.agents.length, n0, 'niemand trifft ein'); assert.ok(g.toasts.some(t => /kehren auf halbem Weg um/.test(t))); assert.equal(S.krise.ruf.length, 0);
  // bei Gefahr wie gehabt: sie stehen bei, „alle entlassen“ schickt sie heim
  kf.spawn('soeldner', 2, { from: 'pfad', quiet: true });
  const m = K.verbuendete('sonnberg', 2); assert.ok(m.every(a => kf.isWehr(a)), 'bei Gefahr stehen sie als Wehrleute bei');
  for (const f of S.foes) { f.hp = 0; f.dead = true; } g.run(3); kf.dismiss('all');
  wache = 0; assert.ok(g.run(600, () => { if (kf.wehr().some(a => a.gast)) wache++; return S.agents.length === n0; }) >= 0, 'nach „alle entlassen“ gehen sie heim'); assert.equal(wache, 0, 'kein Verbündeter hält nach dem Entlassen wieder Wache');
  g.restoreRandom();
});

test('Nach einem Gefecht: Viele tote Feinde ohne Beute werden nicht einzeln gemeldet – verscharrt werden sie alle', () => {
  const g = boot(Object.assign({}, ALM, { mode: 'endless' })), { Sim } = g, S = Sim.S, K = Sim.kadaver;
  const tote = []; for (let i = 0; i < 9; i++) tote.push(K.add('feind', 10 + i, 20, { sub: 'soldat', loot: [] }));
  g.toasts.length = 0; for (const c of tote) assert.equal(K.bury(c.id), true);
  assert.equal(g.toasts.filter(t => /am Waldrand verscharrt/.test(t)).length, 1, 'eine Meldung für alle'); assert.equal(Sim.stat('kadaver.verscharrt'), 9); assert.equal(K.list().length, 0);
  // mit Beute wird weiterhin jeder gemeldet; nach einer Weile auch wieder einer ohne
  const reich = K.add('feind', 12, 22, { sub: 'dieb', loot: [{ res: 'taler', n: 5 }] }); K.bury(reich.id);
  assert.ok(g.toasts.some(t => /Beute: 5 Taler/.test(t)));
  g.run(g.BALANCE.kadaver.quiet + 2); const spaet = K.add('feind', 12, 22, { sub: 'soldat', loot: [] }); K.bury(spaet.id);
  assert.equal(g.toasts.filter(t => /ist am Waldrand verscharrt\.$/.test(t)).length, 2);
  g.restoreRandom();
});
