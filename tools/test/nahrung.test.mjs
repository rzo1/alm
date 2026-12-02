// Tests zum Modul „nahrung“: Fischerhütte (Forellen) und Jagdhütte (Wildbret).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

// Alm ohne Kühe und Milch – Nahrung kommt nur aus dem, was der Test vorgibt
const start = (extra = {}) => Object.assign({}, ALM, { cows: 0 }, extra);
const workerOf = (g, b) => g.S().agents.find(a => a.id === b.worker);
const alive = g => g.Sim.nahrung.game().length;

test('Daten: beide Waren sind essbar und haben einen Preis, beide Hütten sind baubar', () => {
  const g = boot(start());
  for (const k of ['forelle', 'wildbret']) {
    assert.ok(g.RES[k] && g.RES_ORDER.includes(k), k + ' ist eine Ware');
    assert.ok(g.FOOD.some(f => f[0] === k && f[1] >= 2), k + ' ist essbar');
    assert.ok(g.BALANCE.prices[k] > 0, k + ' hat einen Preis');
    assert.equal(g.S().res[k], 0);
  }
  assert.ok(g.FOOD.findIndex(f => f[0] === 'forelle') < g.FOOD.findIndex(f => f[0] === 'kaese'), 'Fisch wird vor dem Käse gegessen');
  for (const t of ['fischer', 'jagdhuette']) { assert.ok(g.BUILD_ORDER.includes(t)); assert.ok(g.BUILDINGS[t].desc && g.BUILDINGS[t].cost.bretter > 0); }
});

test('Fischerhütte: Bauplatz nur nah am Bach', () => {
  const g = boot(start());
  const far = g.Sim.canPlace('fischer', -30, 40, 0);
  assert.equal(far.ok, false); assert.match(far.why, /Bach/);
  assert.equal(g.Sim.canPlace('holzfaeller', -30, 40, 0).ok, true, 'andere Gebäude dürfen dort stehen');
  const p = g.findSpot('fischer', 44, 0);
  assert.ok(g.Sim.nahrung.waterDist(p[0], p[1]) <= g.BALANCE.nahrung.waterNear, 'gefundener Platz liegt am Wasser');
  assert.ok(g.Sim.place('fischer', p[0], p[1], 0), 'am Bach lässt sich bauen (kostet Bretter)');
  assert.equal(g.Sim.place('fischer', -30, 40, 0), null, 'fern vom Bach nicht');
});

test('Fischerhütte: ohne Bach in Reichweite fängt der Fischer nichts und sagt, warum', () => {
  const g = boot(start());
  const b = g.Sim.place('fischer', -30, 40, 0, { free: true, instant: true });   // am Platzierungstest vorbei
  g.run(240);
  assert.equal(g.Sim.stat('produced.forelle'), 0);
  assert.match(workerOf(g, b).status, /Kein Bach/);
});

test('Fischer liefert Forellen; der Bestand sinkt und erholt sich wieder (nie über das Maximum)', () => {
  const g = boot(start());
  const full = g.Sim.nahrung.fishStock(), max = g.BALANCE.nahrung.fishMax;
  assert.equal(full, g.Sim.nahrung.sections().length * max);
  const b = g.put('fischer', 44, 0);
  assert.ok(g.Sim.nahrung.reach(b).sections >= 2, 'mehrere Bachabschnitte in Reichweite');
  assert.ok(g.run(400, () => g.Sim.stat('produced.forelle') >= 3) >= 0, 'drei Forellen: ' + workerOf(g, b).status);
  assert.ok(g.S().res.forelle >= 1);
  assert.equal(g.Sim.nahrung.fishStock(), full - g.Sim.stat('caught.forelle'), 'jede Forelle fehlt im Bach');
  assert.ok(g.Sim.nahrung.fishers().includes(workerOf(g, b)));
  g.Sim.demolish(b.id);
  const low = g.Sim.nahrung.fishStock();
  let over = false;
  g.run(g.BALANCE.nahrung.fishRegrow * 2 * max + 60, () => { if (g.S().fish.some(f => f.n > max || f.n < 0)) over = true; return false; });
  assert.equal(over, false);
  assert.ok(g.Sim.nahrung.fishStock() > low, 'der Bestand erholt sich');
  assert.equal(g.Sim.nahrung.fishStock(), full, 'bis er wieder voll ist');
});

test('Überfischen lohnt nicht: ist der Bach leer, wartet der Fischer; dünner Bestand erholt sich langsamer', () => {
  const g = boot(start());
  const b = g.put('fischer', 44, 0);
  g.Sim.nahrung.setFish(g.BALANCE.nahrung.fishKeep);
  g.run(60);
  assert.equal(g.Sim.stat('produced.forelle'), 0, 'der letzte Fisch je Abschnitt bleibt im Bach');
  assert.match(workerOf(g, b).status, /Fischbestand/);
  assert.ok(g.S().fish.every(f => f.n >= 0));
  // ein leerer Abschnitt braucht für die erste Forelle doppelt so lang wie ein besetzter für die nächste
  const R = g.BALANCE.nahrung.fishRegrow;
  g.Sim.demolish(b.id); g.Sim.nahrung.setFish(0); g.Sim.nahrung.setFish(2, 0);
  g.run(R + 5);
  assert.equal(g.Sim.nahrung.fishStock(0), 3); assert.equal(g.Sim.nahrung.fishStock(1), 0);
  g.run(R);
  assert.equal(g.Sim.nahrung.fishStock(1), 1);
});

test('Hochwasser: bei Gewitter wird nicht geangelt, bei Regen beißen die Forellen besser', () => {
  const g = boot(start());
  const b = g.put('fischer', 44, 0);
  g.Sim.setWeather('storm', 1e6);
  assert.equal(g.Sim.nahrung.flood(), true);
  g.run(200);
  assert.equal(g.Sim.stat('produced.forelle'), 0);
  assert.match(workerOf(g, b).status, /Hochwasser/);
  const count = (weather) => { const h = boot(start()); h.put('fischer', 44, 0); h.Sim.setWeather(weather, 1e6); h.run(500); return h.Sim.stat('produced.forelle'); };
  const sun = count('clear'), rain = count('rain');
  assert.ok(sun >= 3, 'bei Sonne wird gefangen: ' + sun);
  assert.ok(rain > sun, `bei Regen mehr als bei Sonne (${rain} > ${sun})`);
});

test('Wild: begrenzter Bestand am Rand der Alm, flieht vor Menschen', () => {
  const g = boot(start());
  const N = g.BALANCE.nahrung;
  assert.equal(alive(g), N.gameStart);
  for (const w of g.Sim.nahrung.game()) { assert.ok(Math.hypot(w.x, w.z) > 50, 'steht am Rand'); assert.ok(g.Terrain.inPlay(w.x, w.z)); assert.ok(['reh', 'gams'].includes(w.kind)); }
  const w = g.Sim.nahrung.game()[0], sepp = g.S().agents.find(a => a.name === 'Sepp');
  sepp.x = w.x + 3; sepp.z = w.z; sepp.plan = [{ k: 'wait', t: 30, s: 'Steht im Wald' }];
  g.run(1.5);
  assert.equal(w.state, 'flee');
  g.run(6);
  assert.ok(Math.hypot(w.x - sepp.x, w.z - sepp.z) > N.alertDist, 'hat Abstand gewonnen');
  // Auslöser: nie mehr als die harte Obergrenze
  assert.ok(g.Sim.nahrung.spawnGame(100).length <= N.gameHard);
  assert.equal(g.S().game.length, N.gameHard);
  g.Sim.nahrung.clearGame(); assert.equal(alive(g), 0);
  assert.equal(g.Sim.nahrung.spawnGame(2, { x: 60, z: -50, kind: 'gams' }).length, 2);
  assert.ok(g.Sim.nahrung.game().every(q => q.kind === 'gams' && Math.hypot(q.x - 60, q.z + 50) < 8));
});

test('Jäger erlegt Wild und liefert Wildbret; der Bestand sinkt, wird geschont und erholt sich – nie unbegrenzt', () => {
  const g = boot(start());
  const N = g.BALANCE.nahrung;
  const b = g.put('jagdhuette', -50, 30);
  let min = 99, max = 0;
  const watch = () => { const n = alive(g); min = Math.min(min, n); max = Math.max(max, n); };
  assert.ok(g.run(900, () => { watch(); return g.Sim.stat('produced.wildbret') >= N.meat; }) >= 0, 'Wildbret geliefert: ' + workerOf(g, b).status);
  assert.ok(g.Sim.stat('hunted') >= 1);
  assert.ok(alive(g) < N.gameStart + 1 && min < N.gameStart, 'ein Tier fehlt');
  assert.deepEqual(g.Sim.nahrung.hunters(), [workerOf(g, b)]);
  // lange jagen: der Jäger rottet das Wild nicht aus
  g.run(1500, () => { watch(); return false; });
  assert.ok(min >= N.gameKeep, `mindestens ${N.gameKeep} Tiere bleiben (Minimum ${min})`);
  assert.ok(max <= N.gameMax, 'nie mehr als das Maximum: ' + max);
  assert.ok(g.S().game.length <= N.gameMax + 2, 'auch mit erlegten Tieren bleibt die Liste klein');
  assert.equal(g.Sim.stat('produced.wildbret'), (g.Sim.stat('hunted') - g.S().game.filter(w => w.state === 'dead').length - (workerOf(g, b).carry === 'wildbret' ? 1 : 0)) * N.meat, 'je Tier eine Lieferung');
  // ohne Jäger wächst das Rudel wieder bis zur Obergrenze – und nicht darüber
  g.Sim.demolish(b.id);
  max = 0;
  g.run(N.gameBreed * (N.gameMax + 2), () => { watch(); return false; });
  assert.equal(alive(g), N.gameMax);
  assert.ok(max <= N.gameMax);
});

test('Jäger: ohne Wild wartet er; ausgestorbenes Wild wandert langsam wieder zu', () => {
  const g = boot(start());
  const N = g.BALANCE.nahrung;
  const b = g.put('jagdhuette', -50, 30);
  g.Sim.nahrung.clearGame();
  g.run(40);
  assert.match(workerOf(g, b).status, /Wartet auf Wild/);
  assert.equal(g.Sim.stat('produced.wildbret'), 0);
  assert.ok(g.run(N.gameBreed * 2 + 10, () => alive(g) >= 1) >= 0, 'ein Tier wandert zu');
  g.run(60);
  assert.equal(g.Sim.stat('hunted'), 0, 'einzelne Tiere werden geschont');
  assert.match(workerOf(g, b).status, /Schont/);
});

test('Beide Waren werden gegessen, wenn Proviant fehlt – niemand hungert', () => {
  for (const k of ['forelle', 'wildbret']) {
    const g = boot(start({ res: { taler: 0, bretter: 0, [k]: 60 } }));
    g.run(g.BALANCE.eatInterval * 3 + 5);
    assert.ok(g.S().res[k] < 60, k + ' wurde gegessen');
    assert.equal(g.S().fed, 1);
    assert.ok(!g.toasts.some(t => /hungern/.test(t)), 'keine Hungermeldung');
  }
  // ohne Sudhütte: seit alles Essbare der Alm zählt, würde sonst frischer Sirup den Hunger stillen
  const leer = boot(start({ res: { taler: 0, bretter: 0 }, buildings: ALM.buildings.filter(b => b.type !== 'sudhuette') }));
  leer.run(leer.BALANCE.eatInterval + 5);
  assert.ok(leer.toasts.some(t => /hungern/.test(t)), 'Gegenprobe: ohne alles wird gehungert');
});

test('Abwechslungsreiche Kost hebt die Zufriedenheit leicht', () => {
  const a = boot(start()), b = boot(start({ res: { taler: 100, bretter: 60, proviant: 500, forelle: 40, wildbret: 40 } }));
  a.run(60); b.run(60);
  const d = b.S().sat - a.S().sat;
  assert.ok(d > 1 && d <= 2 * a.BALANCE.nahrung.kost + 0.01, 'kleiner Bonus: ' + d.toFixed(2));
});

test('Beide Waren sind beim Händler verkaufbar', () => {
  const g = boot(start({ res: { taler: 0, proviant: 500, forelle: 7, wildbret: 4 } }));
  g.Sim.spawnTrader(); assert.ok(g.run(300, () => g.S().flags.traderArrived) >= 0);
  const pf = g.S().trader.prices.forelle, pw = g.S().trader.prices.wildbret, t0 = g.S().res.taler;
  assert.ok(pf > 0 && pw > pf, 'Wildbret ist mehr wert als Forelle');
  const f = Math.floor(g.S().res.forelle), w = Math.floor(g.S().res.wildbret);
  assert.ok(f >= 1 && w >= 1);
  assert.equal(g.Sim.sell('forelle', 99), f); assert.equal(g.Sim.sell('wildbret', 99), w);
  assert.equal(g.S().res.taler, t0 + f * pf + w * pw);
  assert.ok(g.BALANCE.prices.forelle < g.BALANCE.prices.bergkaese && g.BALANCE.prices.wildbret < g.BALANCE.prices.bergkaese, 'Bergkäse bleibt die beste Ware');
});

test('Nachtruhe gilt auch für Fischer und Jäger', () => {
  const g = boot(start({ clock: 20.3 }));
  const fb = g.put('fischer', 44, 0), jb = g.put('jagdhuette', -50, 30);
  g.run(2);
  assert.ok(workerOf(g, fb) && workerOf(g, jb), 'beide Hütten sind besetzt');
  assert.ok(g.run(120, () => g.Sim.isNight()) >= 0);
  assert.ok(g.run(150, () => g.S().agents.every(a => a.asleep)) >= 0, 'alle schlafen: ' + g.S().agents.map(a => a.status).join(' | '));
  assert.ok(g.Sim.isNight());
  const before = [g.Sim.stat('produced.forelle'), g.Sim.stat('produced.wildbret'), g.Sim.stat('caught.forelle'), g.Sim.stat('hunted')].join();
  let awake = false;
  g.run(500, () => { if (!g.Sim.isNight()) return true; if (g.S().agents.some(a => !a.asleep)) awake = true; return false; });
  assert.equal(awake, false, 'niemand ist nachts unterwegs');
  assert.equal([g.Sim.stat('produced.forelle'), g.Sim.stat('produced.wildbret'), g.Sim.stat('caught.forelle'), g.Sim.stat('hunted')].join(), before, 'nachts wird weder geangelt noch gejagt');
  const f0 = g.Sim.stat('produced.forelle');
  assert.ok(g.run(400, () => g.Sim.stat('produced.forelle') > f0) >= 0, 'am Morgen wird wieder geangelt');
});

test('Speichern/Laden mitten in der Pirsch und beim Angeln', () => {
  const g = boot(start());
  const fb = g.put('fischer', 44, 0), jb = g.put('jagdhuette', -50, 30);
  assert.ok(g.run(600, () => /Pirscht/.test(workerOf(g, jb).status) && workerOf(g, jb).plan.length > 0) >= 0, 'Jäger pirscht');
  const held = g.S().game.filter(w => w.hold === jb.worker).length;
  assert.equal(held, 1, 'genau ein Tier ist vorgemerkt');
  const json = g.Sim.serialize();
  assert.deepEqual(JSON.parse(json).game, JSON.parse(JSON.stringify(g.S().game)), 'Wild ist reines JSON');
  const h = boot(start(), 7);
  h.Sim.load(json);
  assert.equal(h.S().game.length, g.S().game.length);
  const hunter = h.S().agents.find(a => a.id === jb.worker);
  assert.match(hunter.status, /Pirscht/);
  assert.ok(h.run(900, () => h.Sim.stat('produced.wildbret') >= h.BALANCE.nahrung.meat) >= 0, 'nach dem Laden wird das Wild erlegt und geliefert: ' + hunter.status);
  // … und der Fischer mitten im Angeln
  const g2 = boot(start());
  const b2 = g2.put('fischer', 44, 0);
  assert.ok(g2.run(300, () => workerOf(g2, b2).anim === 'fish') >= 0);
  const h2 = boot(start(), 3); h2.Sim.load(g2.Sim.serialize());
  assert.ok(h2.run(300, () => h2.Sim.stat('produced.forelle') >= 1) >= 0, 'der Fang kommt an');
  assert.equal(fb.type, 'fischer');
});

test('Alte Spielstände bekommen Bach, Wild und Händlerpreise nachgetragen (mehrfach ladbar)', () => {
  const g = boot(start());
  g.Sim.spawnTrader();
  const old = JSON.parse(g.Sim.serialize());
  delete old.fish; delete old.game; delete old.nahrung; delete old.res.forelle; delete old.res.wildbret; delete old.trader.prices.forelle; delete old.trader.prices.wildbret;
  g.Sim.load(JSON.stringify(old));
  const S = g.S();
  assert.equal(S.res.forelle, 0); assert.equal(S.res.wildbret, 0);
  assert.equal(S.fish.length, g.Sim.nahrung.sections().length);
  assert.ok(S.trader.prices.forelle > 0 && S.trader.prices.wildbret > 0);
  g.run(1);
  assert.equal(alive(g), g.BALANCE.nahrung.gameStart, 'das Wild zieht ein');
  g.Sim.load(g.Sim.serialize()); g.run(1);
  assert.equal(alive(g), g.BALANCE.nahrung.gameStart, 'erneutes Laden verdoppelt nichts');
});

test('Hütte abgerissen oder Jäger entlassen: vorgemerktes Wild wird wieder frei', () => {
  const g = boot(start());
  const jb = g.put('jagdhuette', -50, 30);
  assert.ok(g.run(600, () => g.S().game.some(w => w.hold)) >= 0);
  g.Sim.demolish(jb.id);
  g.run(3);
  assert.ok(g.S().game.every(w => !w.hold));
  assert.deepEqual(g.Sim.nahrung.hunters(), []);
  assert.ok(g.S().agents.every(a => a.look !== 'jaeger'), 'die Berufskleidung ist abgelegt');
});
