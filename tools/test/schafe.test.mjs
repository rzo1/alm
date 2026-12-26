// Tests zum Modul „schafe“: Schäferei und Herde, Schur, Webstube und Loden, Hirtenhund, Bergführer, Schaftrieb.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const start = extra => Object.assign({}, ALM, extra);
// Alm mit besetzter Schäferei und n Schafen (wool = Wollstand der Tiere)
function withSheep(extra, n = 20, seed = 1, wool = 0.2) {
  const g = boot(start(extra), seed);
  const fold = g.put('schaeferei', -10, 32);
  g.run(2.5);
  assert.ok(fold.worker, 'die Schäferei hat einen Schäfer');
  if (n) g.Sim.schafe.add(n, { f: fold.id, wool });
  return Object.assign(g, { fold, Z: g.BALANCE.schafe, sf: g.Sim.schafe });
}
const count = (g, ev) => { const l = []; g.Bus.on(ev, (...a) => l.push(a)); return l; };
// Attrappe der Hochgebirgs-Schnittstelle: ein markierter Steig nach Norden zum „Joch“, Eis und Gefahr nach Wahl
function mountain(g, d = {}) {
  const route = [[-14, -34], [-15, -52], [-17, -70], [-18, -86], [-18, -96]];
  g.Terrain.map.land = 'hochgebirge';
  // Terrain.pass und Terrain.crevasses sind seit der Landschaft „Hochgebirge“ Abfragen (Getter) – die Attrappe überschreibt sie als Eigenschaft
  Object.defineProperty(g.Terrain, 'pass', { value: { x: -18, z: -96, name: 'Hochjoch' }, writable: true, configurable: true });
  g.Terrain.route = k => (k === 'pass' ? route : []);
  g.Terrain.ice = (x, z) => (z < -45 ? 1 : 0);
  Object.defineProperty(g.Terrain, 'crevasses', { value: [], writable: true, configurable: true });
  g.Sim.berg = { open: true, danger: (x, z) => ({ ice: z < -45 ? 1 : 0, crevasse: z < -45 ? d.crevasse || 0 : 0, rockfall: z < -45 ? d.rockfall || 0 : 0, avalanche: 0 }), passOpen() { return this.open; }, snow: () => d.snow || 0, crevasseAt: () => false };
  return route;
}
const helper = (g, name = 'Hansl') => g.Sim.X.addAgent({ name, look: 'knecht', x: -6, z: 8 });
const endOf = (g, sec = 1500) => { let res = null; g.Bus.on('trieb:end', r => { res = r; }); const t = g.run(sec, () => !!res); assert.ok(t >= 0, 'der Trieb endet'); return res; };

test('Daten: Waren, Gebäude, Kategorien und Schwierigkeitsfaktor sind vollständig', () => {
  const g = boot(start());
  for (const k of ['wolle', 'loden']) { assert.ok(g.RES[k].name && g.RES[k].group && g.RES[k].use && g.RES[k].from, k); assert.ok(g.RES_ORDER.includes(k)); assert.equal(g.S().res[k], 0); assert.ok(g.BALANCE.prices[k] > 0); }
  assert.ok(g.BALANCE.prices.loden > g.BALANCE.prices.wolle * g.BALANCE.schafe.weave.wolle, 'Loden ist mehr wert als die Wolle darin');
  for (const t of ['schaeferei', 'webstube', 'unterstand']) { assert.ok(g.BUILD_ORDER.includes(t)); assert.ok(g.BUILDINGS[t].desc && g.BUILDINGS[t].cost && g.BUILDINGS[t].cat, t); }
  assert.equal(g.BUILDINGS.unterstand.small, true, 'der Unterstand ist ein Kleinbau');
  assert.ok(!g.BUILDINGS.schaeferei.small && g.BUILDINGS.schaeferei.worker === 'Schäfer');
  for (const h of ['almhaus', 'almhuette']) assert.ok(g.BUILDINGS.webstube.annexOf.includes(h), h);   // weitere Wirte (Wohnhaus) meldet 29_einbauten.js an
  for (const d of ['friedlich', 'normal', 'hart']) assert.equal(typeof g.BALANCE.diff[d].schafe, 'number');
  assert.ok(g.BALANCE.schafe.hayPerDay < g.BALANCE.jahr.hayPerCowDay / 2, 'Schafe sind genügsamer als Kühe');
  const Z = g.BALANCE.schafe;
  assert.ok(Z.trieb.passPrice > Z.price && Z.price > Z.trieb.talPrice && Z.trieb.talPrice > Z.sell && Z.trieb.buyPrice < Z.price, 'Pass > Kaufpreis > Markt im Tal > Händler; drüben kauft man billiger');
  assert.ok((Z.trieb.passPrice - Z.price) * Z.cap * 2 < 250, 'Kaufen und über den Pass weiterverkaufen schlägt die Käserei nicht');
});

test('Kauf: kostet Taler, der Trupp steigt den Saumpfad herauf und schließt sich der Herde an; der Pferch ist begrenzt', () => {
  const g = withSheep({}, 0);
  const S = g.S(), added = count(g, 'sheep:add');
  S.res.taler = g.Z.price * 5 + 7;
  assert.equal(g.sf.buy(g.fold.id, 5), 5);
  assert.equal(S.res.taler, 7); assert.equal(added.length, 5);
  assert.ok(S.sheep.every(s => s.c && s.z > 100), 'sie beginnen im Tal');
  assert.ok(g.sf.buyBlock(g.fold.id, 1).includes('Taler'));
  const t = g.run(400, () => S.sheep.every(s => !s.c));
  assert.ok(t > 20, 'der Aufstieg dauert');
  g.run(60);
  const fl = g.sf.flock(g.fold.id);
  assert.equal(fl.n, 5); assert.equal(fl.out, 5, 'sie weiden bei der Herde');
  S.res.taler = 9999;
  assert.equal(g.sf.buy(g.fold.id, 99), g.Z.cap - 5, 'nur so viele, wie Platz ist');
  assert.ok(g.sf.buyBlock(g.fold.id, 1).includes('voll'));
});

test('Die Herde weidet frei im Umkreis – ohne Weide –, bleibt beisammen und kommt nachts und bei Unwetter heim', () => {
  const g = boot(start({ buildings: ALM.buildings.filter(b => b.type !== 'weide' && b.type !== 'stall'), cows: 0 }));
  const fold = g.put('schaeferei', -10, 32), S = g.S(), sf = g.Sim.schafe; g.run(2.5);
  sf.add(24, { f: fold.id });
  assert.ok(!S.buildings.some(b => b.type === 'weide'));
  let far = 0, places = new Set();
  for (let i = 0; i < 10; i++) {
    g.run(30);
    const fl = sf.flock(fold.id);
    assert.ok(Math.hypot(fl.x - fold.x, fl.z - fold.z) < g.BALANCE.schafe.range + 12, 'die Herde bleibt im Umkreis der Schäferei');
    for (const s of S.sheep) if (s.st === 'g' && Math.hypot(s.x - fl.x, s.z - fl.z) > 14) far++;
    places.add(Math.round(fl.x / 8) + ':' + Math.round(fl.z / 8));
  }
  assert.ok(far < 10, `die Tiere bleiben beisammen (${far} Ausreißer in 240 Messungen)`);
  assert.ok(places.size >= 3, 'die Herde zieht von Weideplatz zu Weideplatz');
  assert.equal(sf.flock(fold.id).pen, 0);
  // Abend: heim in den Pferch
  for (const s of S.sheep) if (s.st === 's') s.st = 'g';
  S.clock = 20.5; g.run(45);
  let fl = sf.flock(fold.id);
  assert.equal(fl.mode, 'pen'); assert.equal(fl.why, 'nacht');
  assert.ok(fl.pen >= fl.n - fl.strays - 1, `nachts steht die Herde im Pferch (${fl.pen} von ${fl.n})`);
  const r = g.Sim.rectOf('schaeferei', fold.x, fold.z, fold.rot);
  assert.ok(S.sheep.filter(s => s.in).every(s => s.x > r.x0 && s.x < r.x1 && s.z > r.z0 && s.z < r.z1), 'im Pferch heißt: innerhalb des Grundrisses');
  // Morgen: wieder hinaus
  S.clock = 7; g.run(50);
  assert.equal(sf.flock(fold.id).pen, 0, 'am Morgen geht es wieder auf die Wiese');
  // Unwetter
  for (const s of S.sheep) if (s.st === 's') s.st = 'g';
  g.Sim.setWeather('brewing', 200); g.run(45);
  fl = sf.flock(fold.id);
  assert.equal(fl.why, 'wetter'); assert.ok(fl.pen >= fl.n - fl.strays - 1, 'bei Unwetter im Pferch');
  // Handbefehl
  g.Sim.setWeather('clear'); g.run(40); assert.equal(sf.flock(fold.id).pen, 0);
  sf.keep(fold.id, true); g.run(45); assert.equal(sf.flock(fold.id).why, 'befehl'); assert.ok(sf.flock(fold.id).pen > 15);
});

test('Ohne Schäfer und Hund treibt niemand die Herde heim', () => {
  const g = withSheep({}, 12);
  g.run(40);
  g.Sim.setStaff(g.fold.id, 0); g.run(2);
  g.S().clock = 20.5; g.run(40);
  assert.equal(g.sf.flock(g.fold.id).pen, 0, 'die Schafe bleiben draußen');
});

test('Schur: der Schäfer schert schurreife Tiere und bringt Wolle; läuft das Jahr, nur im Frühsommer und im Herbst', () => {
  const g = withSheep({}, 8, 1, 1);
  const S = g.S(), shorn = count(g, 'shorn');
  assert.equal(g.sf.shearSeason(), true, 'ohne Jahreslauf jederzeit');
  const t = g.run(400, () => S.res.wolle >= 8 * g.Z.woolPerShear);
  assert.ok(t > 0, 'alle acht geschoren und die Wolle abgeliefert');
  assert.equal(shorn.length, 8); assert.equal(g.Sim.stat('produced.wolle'), 8 * g.Z.woolPerShear);
  assert.ok(S.sheep.every(s => s.w < 0.3), 'geschorene Schafe tragen kaum Wolle');
  g.run(60); assert.equal(S.res.wolle, 8 * g.Z.woolPerShear, 'kein Schaf wird zweimal geschoren');
  // Jahreslauf
  const h = withSheep({ mode: 'endless', seasons: true }, 6, 2, 1);
  const J = h.Sim.jahr;
  J.setSeason('fruehling'); assert.equal(h.sf.shearSeason(), false);
  h.run(150); assert.equal(h.S().res.wolle, 0, 'im Frühling wird nicht geschoren');
  J.setSeason('sommer', 0); assert.equal(h.sf.shearSeason(), true);
  J.setSeason('sommer', 4); assert.equal(h.sf.shearSeason(), false, 'im Hochsommer nicht mehr');
  J.setSeason('winter'); assert.equal(h.sf.shearSeason(), true === false);
  J.setSeason('herbst'); assert.equal(h.sf.shearSeason(), true);
  h.S().clock = 8;
  assert.ok(h.run(500, () => h.S().res.wolle >= 6 * h.Z.woolPerShear) > 0, 'im Herbst wird geschoren');
  // Wolle wächst nach
  const s = h.S().sheep[0]; s.w = 0; h.run(60); assert.ok(Math.abs(s.w - 60 / h.Z.woolTime) < 0.002, 'Wolle wächst langsam nach');
  // Auslöser
  for (const q of h.S().sheep) q.w = 1;
  assert.equal(h.sf.shear(), h.S().sheep.filter(q => !(q.lamb > 0)).length * h.Z.woolPerShear, 'Lämmer werden nicht geschoren');
});

test('Webstube: die Weberin macht aus Wolle Loden – auch als Einbau im Almhaus', () => {
  const g = boot(start());
  const S = g.S(), W = g.BALANCE.schafe.weave;
  const b = g.put('webstube', 20, 22);
  g.Sim.schafe.setJanker(false);   // sonst zieht sich jeder gleich einen Janker an
  S.res.wolle = W.wolle * 3 + 1;
  const t = g.run(600, () => S.res.loden >= 3);
  assert.ok(t > W.time * 2, 'Weben braucht Zeit');
  assert.equal(S.res.wolle, 1); assert.equal(g.Sim.stat('produced.loden'), 3);
  g.run(20); assert.match(g.Sim.getA(b.worker).status, /Wolle/);
  // Weberin wird mitten in der Arbeit abgezogen: die geholte Wolle geht nicht verloren
  S.res.wolle = W.wolle;
  g.run(400, () => !!b.loom); assert.ok(b.loom); assert.equal(S.res.wolle, 0);
  g.Sim.setStaff(b.id, 0); g.run(2);
  assert.equal(S.res.wolle, W.wolle, 'die Wolle liegt wieder im Vorrat'); assert.ok(!b.loom);
  // Einbau
  const h = boot(start()), alm = h.S().buildings.find(q => q.type === 'almhaus');
  h.S().unlocked.push('webstube'); h.S().res.bretter = 100;
  h.Sim.demolish(h.S().buildings.find(q => q.type === 'sennerei').id);
  const ax = h.Sim.addAnnex(alm.id, 'webstube');
  assert.ok(ax && ax.host === alm.id, 'lässt sich ins Almhaus einbauen');
  h.S().res.wolle = W.wolle;
  assert.ok(h.run(500, () => h.Sim.stat('produced.loden') >= 1) > 0, 'auch der Einbau webt');
});

test('Lodenjanker: je Bewohner einmalig ein Stück Loden; mit Jankern braucht es weniger Brennholz und man friert weniger', () => {
  const run = janker => {
    const g = boot(start({ mode: 'endless', seasons: true, res: { taler: 100, bretter: 400, proviant: 900 } }), 5);
    const S = g.S(); S.diff = 'friedlich';
    g.Sim.jahr.setSeason('winter'); S.res.heu = 60;
    if (!janker) g.Sim.schafe.setJanker(false);
    S.res.loden = 20;
    g.run(700);
    return { g, S, burned: g.Sim.stat('burned.bretter') - g.Sim.stat('schafe.holz') };
  };
  const a = run(true), b = run(false);
  const pop = a.S.agents.filter(q => !q.arriving).length;
  assert.equal(a.g.Sim.schafe.janker().n, pop, 'jeder trägt einen Janker');
  assert.equal(a.S.res.loden, 20 - pop, 'je Bewohner genau ein Stück');
  assert.equal(b.S.res.loden, 20, 'ausgeschaltet bleibt der Loden im Lager'); assert.equal(b.g.Sim.schafe.janker().n, 0);
  assert.ok(a.g.Sim.stat('schafe.holz') >= 2, 'mit Jankern bleibt Brennholz übrig');
  assert.ok(a.burned < b.burned, `weniger Brennholz mit Jankern (${a.burned} gegen ${b.burned})`);
  // ohne Brennholz: wer einen Janker trägt, friert nur halb
  const cold = janker => { const g = boot(start({ mode: 'endless', seasons: true, res: { taler: 0, bretter: 0, proviant: 900 } }), 6); const S = g.S(); g.Sim.jahr.setSeason('winter'); g.Sim.schafe.setJanker(janker); S.res.loden = 20; for (const q of S.buildings) if (q.type === 'holzfaeller') g.Sim.setStaff(q.id, 0); g.run(250, () => { S.res.bretter = 0; return false; }); return S.warm; };
  assert.ok(cold(true) >= g0(0.45) && cold(false) < 0.2, 'Janker halten warm, wenn das Holz aus ist');
  function g0(v) { return v; }
});

test('Hirtenhund: kaufen (einer je Schäferei), Befehle, hält die Herde enger beisammen und holt Streuner schneller zurück', () => {
  const g = withSheep({}, 20);
  const S = g.S(), ZD = g.Z.dog;
  S.res.taler = ZD.price + 3;
  const d = g.sf.buyDog(g.fold.id);
  assert.ok(d && d.name && S.dogs.length === 1); assert.equal(S.res.taler, 3);
  assert.equal(g.sf.buyDog(g.fold.id), null); assert.match(g.sf.dogBlock(g.fold.id), /schon ein Hund/);
  assert.equal(g.sf.dog(d.id), d); assert.equal(g.sf.dog(g.fold.id), d);
  g.run(60);
  assert.ok(Math.hypot(d.x - g.fold.fl.x, d.z - g.fold.fl.z) < 14, 'der Hund ist bei der Herde');
  assert.equal(g.sf.dogMode(d.id, 'hof'), true); g.run(40);
  const gt = g.sf.gate(g.fold);
  assert.ok(Math.hypot(d.x - gt[0], d.z - gt[1]) < 5, '„zum Hof“: er liegt an der Schäferei');
  assert.equal(g.sf.dogMode(d.id, 'quatsch'), false);
  g.sf.dogMode(d.id, 'herde');
  // Streuner: der Hund ist viel schneller als der Schäfer
  const fetchTime = dog => {
    const h = withSheep({}, 16, 3); if (dog) h.sf.addDog(h.fold.id);
    h.run(50); const back = count(h, 'sheep:back');
    assert.equal(h.sf.scatter(h.fold.id, 3, false), 3); assert.equal(h.sf.flock(h.fold.id).strays, 3);
    const t = h.run(400, () => back.length >= 3); assert.ok(t >= 0, 'alle Streuner kommen zurück');
    assert.ok(back.every(e => e[1] === (dog ? 'hund' : 'schaefer') || dog), 'wer sie holt'); return t;
  };
  const withDog = fetchTime(true), without = fetchTime(false);
  assert.ok(withDog < without * 0.6, `mit Hund geht es schneller (${withDog.toFixed(0)} s gegen ${without.toFixed(0)} s)`);
});

test('Streuner: ohne Hund verläuft sich öfter ein Tier; wen niemand holt, der geht verloren', () => {
  const strays = dog => { const g = withSheep({}, 24, 4); if (dog) g.sf.addDog(g.fold.id); const l = count(g, 'sheep:stray'); g.run(700); return l.length; };
  const a = strays(false), b = strays(true);
  assert.ok(a >= 2, `ohne Hund gibt es Streuner (${a})`); assert.ok(b < a, `mit Hund weniger (${b} gegen ${a})`);
  const g = withSheep({}, 10, 5);
  g.run(40); g.Sim.setStaff(g.fold.id, 0);
  const lost = count(g, 'sheep:lost');
  g.sf.scatter(g.fold.id, 2, false);
  g.run(g.Z.strayLost * 1.5 + 60, () => { g.S().clock = 10; return false; });
  assert.ok(lost.filter(e => e[1] === 'verlaufen').length >= 2, 'unbeaufsichtigte Streuner gehen verloren');
  assert.ok(g.Sim.stat('schafe.lost.verlaufen') >= 2);
});

test('Wölfe: der Hund schlägt früh an, treibt die Herde heim und stellt den Wolf – ohne Hund gibt es Verluste', () => {
  const raid = dog => {
    const g = withSheep({ buildings: ALM.buildings.filter(b => b.type !== 'weide' && b.type !== 'stall'), cows: 0 }, 20, 7);
    const S = g.S(); let d = null; if (dog) d = g.sf.addDog(g.fold.id);
    g.run(50);
    const fl = g.fold.fl, alarms = count(g, 'dog:alarm'), lost = count(g, 'sheep:lost'), bites = count(g, 'dog:bite');
    const ang = Math.atan2(fl.x - g.fold.x, fl.z - g.fold.z);
    let p = null; for (let r = 38; r > 20 && !p; r -= 3) { const x = fl.x + Math.sin(ang) * r, z = fl.z + Math.cos(ang) * r; if (g.Terrain.inPlay(x, z) && !g.Sim.X.blocked(x, z) && !g.Terrain.isWater(x, z)) p = [x, z]; }
    if (!p) p = [fl.x + 25, fl.z];
    const wolves = g.Sim.kampf.spawn('wolf', 2, { x: p[0], z: p[1], quiet: true });
    let tAlarm = -1, tLoss = -1;
    g.run(120, () => { if (tAlarm < 0 && alarms.length) tAlarm = S.t; if (tLoss < 0 && lost.length) tLoss = S.t; return false; });
    return { g, d, alarms, lost: lost.filter(e => e[1] === 'wolf').length, bites, wolves, tAlarm, tLoss, S };
  };
  const a = raid(true), b = raid(false);
  assert.ok(a.alarms.length >= 1, 'der Hund schlägt an'); assert.equal(a.alarms[0][1], 'wolf');
  assert.equal(b.alarms.length, 0, 'ohne Hund warnt niemand');
  assert.ok(b.lost >= 1, `ohne Hund reißen die Wölfe Schafe (${b.lost})`);
  assert.ok(a.lost < b.lost, `mit Hund weniger Verluste (${a.lost} gegen ${b.lost})`);
  assert.ok(b.tLoss > 0 && a.tAlarm > 0 && (a.tLoss < 0 || a.tAlarm < a.tLoss), 'die Warnung kommt vor dem ersten Riss');
  assert.ok(a.bites.length >= 2, 'der Hund stellt sich dem Wolf');
  assert.ok(a.wolves.some(f => f.hp < f.max || f.dead || f.gone || f.state === 'flee'), 'mindestens ein Wolf ist verletzt oder vertrieben');
  assert.ok(a.d.hp <= 1 && a.d.hp > 0, 'der Hund überlebt');
  assert.ok(a.g.Sim.stat('schafe.hundAlarm') >= 1 && a.g.Sim.stat('schafe.hundBiss') >= 2);
  // verletzt zieht er sich zurück und erholt sich
  const d = a.d; d.hp = 0.2; d.st = 'rest'; a.g.Sim.kampf.foes().forEach(f => { f.gone = true; });
  a.g.run(5); assert.equal(d.st, 'rest');
  const t = a.g.run(900, () => d.st !== 'rest'); assert.ok(t > 30 && d.hp >= a.g.Z.dog.fit, 'nach einer Weile ist er wieder auf den Beinen');
});

test('Wölfe nehmen unbewachte Schafe als leichte Beute (Lockziel); im Pferch sind sie sicher', () => {
  const g = boot(start({ buildings: ALM.buildings.filter(b => b.type !== 'weide' && b.type !== 'stall'), cows: 0 }), 3);
  const fold = g.put('schaeferei', -10, 32), S = g.S(); g.run(2.5);
  g.Sim.schafe.add(15, { f: fold.id }); g.Sim.setStaff(fold.id, 0);
  g.run(40);
  const lures = g.Sim.kampf.lures.flatMap(f => f(S) || []).filter(l => l.kind === 'schaf');
  assert.ok(lures.length > 0 && lures.length <= 12, 'frei weidende Schafe sind Lockziele');
  g.Sim.kampf.spawn('wolf', 2, { x: fold.fl.x + 20, z: fold.fl.z + 6, quiet: true });
  g.run(90);
  assert.ok(g.Sim.stat('schafe.lost.wolf') >= 1, 'das Rudel reißt Schafe');
  // im Pferch
  const h = boot(start({ buildings: ALM.buildings.filter(b => b.type !== 'weide' && b.type !== 'stall'), cows: 0 }), 3);
  const f2 = h.put('schaeferei', -10, 32); h.run(2.5); h.Sim.schafe.add(15, { f: f2.id }); h.Sim.schafe.keep(f2.id, true); h.run(50);
  assert.equal(h.Sim.schafe.flock(f2.id).pen, 15);
  assert.equal(h.Sim.kampf.lures.flatMap(f => f(h.S()) || []).filter(l => l.kind === 'schaf').length, 0);
  const gt = h.Sim.schafe.gate(f2);
  h.Sim.kampf.spawn('wolf', 2, { x: gt[0] + 6, z: gt[1] + 8, quiet: true }); h.run(60);
  assert.equal(h.S().sheep.length, 15, 'im Pferch passiert der Herde nichts');
});

test('Viehdiebe treiben unbewachte Schafe weg: gestellt kommen sie frei, entkommt der Dieb, sind sie verloren', () => {
  const setup = () => {
    const g = boot(start({ buildings: ALM.buildings.filter(b => b.type !== 'weide' && b.type !== 'stall'), cows: 0 }), 8);
    const fold = g.put('schaeferei', -10, 32); g.run(2.5); g.Sim.schafe.add(12, { f: fold.id }); g.Sim.setStaff(fold.id, 0); g.run(40);
    const f = g.Sim.kampf.spawn('dieb', 1, { x: fold.fl.x + 3, z: fold.fl.z + 3, quiet: true })[0];
    g.run(2);
    return { g, fold, f, S: g.S() };
  };
  const a = setup(), n = a.S.sheep.filter(s => s.st === 'd').length;
  assert.ok(n >= 1 && n <= a.g.BALANCE.schafe.thiefGrab, `der Dieb treibt Schafe weg (${n})`);
  a.g.Sim.kampf.hurtFoe(a.f, 999); a.g.run(3);
  assert.equal(a.S.sheep.filter(s => s.st === 'd').length, 0); assert.equal(a.S.sheep.length, 12, 'der Dieb ist gestellt – kein Schaf fehlt');
  const b = setup(), lost = count(b.g, 'sheep:lost');
  const t = b.g.run(400, () => !b.S.foes.length); assert.ok(t >= 0);
  assert.ok(lost.filter(e => e[1] === 'dieb').length >= 1, 'entkommt der Dieb, sind die Schafe weg');
  assert.equal(b.S.sheep.filter(s => s.st === 'd').length, 0);
});

test('Bergführer: Sonderrolle eines Bewohners, führt Wanderer zum Gipfel, verdient und hebt den Ruf', () => {
  const g = boot(start({ res: { taler: 100, bretter: 60, proviant: 500, bergkaese: 30, sirup: 30 } }), 2);
  const S = g.S(), sf = g.Sim.schafe;
  const inn = g.put('wirtshaus', 4, 34); g.run(3); assert.ok(inn.worker, 'das Gasthaus hat einen Wirt');
  const a = helper(g, 'Luis');
  assert.equal(sf.guide(), null);
  assert.match(sf.guideBlock(S.agents.find(q => q.base === 'vroni').id), /Vroni/);
  assert.equal(sf.setGuide(a.id), true);
  assert.equal(sf.guide(), a); assert.equal(a.duty.k, 'fuehrer'); assert.equal(a.look, 'fuehrer'); assert.equal(a.job, null);
  g.run(5); assert.equal(a.job, null, 'der Bergführer bekommt keine andere Stelle');
  const rep0 = g.Sim.gaeste.reputation(), taler0 = S.res.taler, tours = count(g, 'guide:tour');
  S.clock = 9;
  const guests = g.Sim.gaeste.spawn(2, { goal: 'gipfel', arrived: true });
  assert.equal(guests.length, 2);
  let joined = false, up = false;
  const t = g.run(900, () => { if (sf.tour()) joined = true; if (sf.tour() && sf.tour().st === 'oben') up = true; return tours.length >= 2; });
  assert.ok(t > 0, 'die Führung kommt zurück und wird bezahlt');
  assert.ok(joined && up, 'der Führer geht mit hinauf');
  assert.equal(g.Sim.stat('schafe.gefuehrt'), 2); assert.equal(g.Sim.stat('earned.fuehrer'), 2 * g.BALANCE.schafe.guide.fee);
  assert.ok(S.res.taler >= taler0 + 2 * g.BALANCE.schafe.guide.fee, 'geführte Wanderer zahlen extra');
  assert.ok(g.Sim.gaeste.reputation() > rep0, 'und der Ruf steigt');
  g.run(5); assert.equal(sf.tour(), null);
  // ablösen: ein anderer wird Führer, der alte ist wieder ein gewöhnlicher Knecht
  const b = helper(g, 'Much');
  assert.equal(sf.setGuide(b.id), true); assert.equal(sf.guide(), b); assert.equal(a.duty, null); assert.equal(a.look, a.base);
  // fremder Auftrag (Krankheit, Aufbieten) beendet die Rolle sauber
  g.Sim.X.endDuty(b, 'krank'); assert.equal(sf.guide(), null); assert.equal(S.schafe.guide, null);
  assert.equal(sf.setGuide(null), true);
});

test('Ohne Führer versteigt sich ein Wanderer: Rufverlust – mit Führer wird er geborgen', () => {
  const tour = withGuide => {
    const g = boot(start({ res: { taler: 100, bretter: 60, proviant: 500, bergkaese: 30, sirup: 30 } }), 2);
    const S = g.S(), sf = g.Sim.schafe; g.put('wirtshaus', 4, 34); g.run(3);
    S.clock = 9;
    const guest = g.Sim.gaeste.spawn(1, { goal: 'gipfel', arrived: true })[0];
    assert.ok(g.run(600, () => guest.state === 'away') >= 0, 'der Wanderer steigt auf');
    assert.equal(sf.accident(), guest); assert.deepEqual(sf.lostGuests(), [guest.id]); assert.equal(sf.accident(), null);
    const rep0 = g.Sim.gaeste.reputation();
    let a = null; if (withGuide) { a = helper(g, 'Luis'); sf.setGuide(a.id); }
    const t = g.run(900, () => guest.state !== 'away'); g.run(1.5);
    return { g, t, rep: g.Sim.gaeste.reputation() - rep0, guest };
  };
  const a = tour(false), b = tour(true);
  assert.ok(a.t > 150, 'allein irrt er lange umher'); assert.ok(a.rep <= -a.g.BALANCE.schafe.guide.repLoss + 0.01, 'das kostet Ruf');
  assert.equal(b.g.Sim.stat('schafe.gerettet'), 1, 'der Führer holt ihn'); assert.ok(b.t < a.t, 'und zwar schneller'); assert.ok(b.rep > 0);
  assert.equal(b.g.Sim.schafe.lostGuests().length, 0);
});

test('Ohne Hochgebirge: kein Pass, niemand gesichert – der Trieb geht über den Saumpfad ins Tal und bringt Erlös', () => {
  const g = withSheep({}, 12, 1, 0.2);
  const S = g.S(), T = g.Z.trieb;
  assert.equal(g.sf.secured(0, 0), false); assert.equal(g.sf.trieb.status(), null);
  assert.equal(g.sf.trieb.plan({ ziel: 'pass' }).ok, false); assert.match(g.sf.trieb.plan({ ziel: 'pass' }).why, /Pass/);
  const p = g.sf.trieb.plan({});
  assert.equal(p.ok, true); assert.equal(p.ziel, 'tal'); assert.equal(p.n, 12); assert.equal(p.erloes, 12 * T.talPrice); assert.ok(p.len > 80 && p.dauer > 200 && p.stunden > 5, 'es dauert Stunden');
  assert.ok(p.warn.some(w => /Hirtenhund/.test(w)));
  assert.equal(S.schafe.trieb, null, 'planen beginnt nichts');
  const started = count(g, 'trieb:start'), prog = count(g, 'trieb:progress'), shepherd = g.Sim.getA(g.fold.worker), taler0 = S.res.taler;
  assert.ok(g.sf.trieb.start({})); assert.equal(started.length, 1);
  assert.equal(g.sf.trieb.start({}), null, 'nur ein Trieb zur selben Zeit'); assert.match(g.sf.trieb.plan({}).why, /schon ein Trieb/);
  assert.equal(shepherd.duty.k, 'trieb');
  g.run(60);
  const stt = g.sf.trieb.status();
  assert.equal(stt.phase, 'hin'); assert.ok(stt.frac > 0 && stt.frac < 0.5 && stt.eta > 0);
  assert.ok(Math.hypot(shepherd.x - stt.x, shepherd.z - stt.z) < 10, 'der Schäfer zieht mit der Herde');
  assert.ok(S.sheep.filter(s => s.c).every(s => Math.hypot(s.x - stt.x, s.z - stt.z) < 25), 'die Herde folgt dem Trupp');
  const res = endOf(g);
  assert.equal(res.ok, true); assert.equal(res.ziel, 'tal'); assert.equal(res.sold + res.lost, 12);
  assert.ok(res.taler >= res.sold * T.talPrice * 0.85 && res.taler <= res.sold * T.talPrice * 1.15);
  assert.equal(S.res.taler, taler0 + res.taler);
  assert.ok(res.taler > res.sold * g.Z.sell, 'im Tal gibt es mehr als beim Händler');
  assert.equal(S.sheep.length, 0); assert.equal(shepherd.duty, null); assert.equal(shepherd.job, g.fold.id, 'der Schäfer ist wieder an seiner Stelle');
  assert.ok(prog.length >= 8, 'Fortschritt wird gemeldet');
  assert.equal(g.Sim.stat('schafe.trieb'), 1); assert.equal(g.Sim.stat('earned.trieb'), res.taler); assert.deepEqual(g.sf.trieb.last(), res);
});

test('Trieb über den Pass (Attrappen-Steig): kommt an, bringt den besseren Preis; Führer und Hund machen ihn schneller und sicher', () => {
  const trip = (crew, d, seed = 1) => {
    const g = withSheep({}, 20, seed);
    mountain(g, d);
    if (crew.dog) g.sf.addDog(g.fold.id);
    let guide = null; if (crew.guide) { guide = helper(g, 'Luis'); assert.ok(g.sf.setGuide(guide.id)); }
    g.S().clock = 5.5;
    const p = g.sf.trieb.plan({ ziel: 'pass' }); assert.equal(p.ok, true, p.why);
    assert.ok(g.sf.trieb.start({ ziel: 'pass' }));
    let roped = false, sec = false;
    g.Bus.on('trieb:progress', T => { if (guide && guide.roped) roped = true; if (g.sf.secured(T.x, T.z)) sec = true; });
    const res = endOf(g, 2500);
    return { g, p, res, roped, sec, guide };
  };
  const plain = trip({}, {});
  assert.equal(plain.p.ziel, 'pass'); assert.equal(plain.p.preis, plain.g.Z.trieb.passPrice);
  assert.ok(plain.p.warn.some(w => /Bergführer/.test(w)));
  assert.equal(plain.res.ok, true); assert.ok(plain.res.sold >= 15);
  assert.ok(plain.res.taler > plain.res.sold * plain.g.Z.trieb.talPrice, 'jenseits des Jochs zahlt man mehr als im Tal');
  assert.equal(plain.sec, false, 'ohne Führer und Hund ist niemand gesichert');
  const full = trip({ dog: true, guide: true }, {});
  assert.equal(full.res.ok, true); assert.equal(full.res.hund, true); assert.equal(full.res.fuehrer, true);
  assert.ok(full.res.dauer < plain.res.dauer * 0.85, `mit Hund und Führer schneller (${full.res.dauer} s gegen ${plain.res.dauer} s)`);
  assert.ok(full.roped, 'auf dem Eis gehen die Leute am Seil des Führers'); assert.ok(full.sec, 'Sim.schafe.secured meldet den Trupp als gesichert');
  assert.equal(full.guide.roped, undefined, 'nach dem Trieb ist das Seil ab'); assert.equal(full.guide.duty.k, 'fuehrer');
  assert.equal(full.g.sf.secured(full.guide.x, full.guide.z), false);
  // Spalten: ungesichert kostet der Gletscher Tiere, gesichert kaum
  let open = 0, safe = 0;
  for (const seed of [11, 12, 13]) { open += trip({}, { crevasse: 1 }, seed).res.why.spalte || 0; safe += trip({ dog: true, guide: true }, { crevasse: 1 }, seed).res.why.spalte || 0; }
  assert.ok(open >= 4, `ungesichert stürzen Schafe in Spalten (${open} in drei Trieben)`);
  assert.ok(safe <= open / 3, `am Steig mit Führer und Hund kaum (${safe} gegen ${open})`);
  // Steinschlag
  let rock = 0; for (const seed of [21, 22, 23, 24]) rock += trip({}, { rockfall: 1 }, seed).res.why.stein || 0;
  assert.ok(rock >= 1, 'Steinschlag kostet Tiere');
  // gesperrter Pass
  const g = withSheep({}, 5); mountain(g); g.Sim.berg.open = false;
  assert.match(g.sf.trieb.plan({ ziel: 'pass' }).why, /gesperrt/);
});

test('Wettersturz beim Trieb: Entscheidung umkehren / abwarten / weiter – Unterstand und Loden schützen', () => {
  const trip = (choice, opt = {}) => {
    const g = withSheep({}, 20, opt.seed || 31);
    mountain(g, {});
    if (opt.loden) for (const a of g.S().agents) a.loden = 1;
    g.S().clock = 5.5;
    const decide = count(g, 'trieb:decide');
    assert.ok(g.sf.trieb.start({ ziel: 'pass' }));
    assert.ok(g.run(600, () => { const s = g.sf.trieb.status(); return s.phase === 'hin' && s.frac > 0.2; }) >= 0);
    if (opt.shelter) { const s = g.sf.trieb.status(), b = g.put('unterstand', s.x + 8, s.z); assert.ok(Math.hypot(b.x - s.x, b.z - s.z) < g.Z.trieb.shelter, 'Unterstand am Steig'); }
    g.sf.wettersturz(150);
    g.run(1);
    assert.equal(decide.length, 1, 'der Spieler wird gefragt'); assert.ok(g.sf.trieb.status().decision);
    const d0 = g.S().schafe.trieb.d; g.run(3); assert.equal(g.S().schafe.trieb.d, d0, 'solange beraten wird, steht der Trupp');
    if (choice) assert.equal(g.sf.trieb.decide(choice), true);
    const shepherd = g.Sim.getA(g.fold.worker); let hp = 1;
    g.Bus.on('agent:hurt', a => { if (a === shepherd) hp = Math.min(hp, a.hp); });
    const res = endOf(g, 3000);
    return { g, res, shepherd, hp };
  };
  const on = trip('weiter'), back = trip('umkehr'), wait = trip('warten', { shelter: true }), auto = trip(null);
  assert.ok((on.res.why.wetter || 0) >= 1, `wer weiterzieht, verliert Tiere im Schneetreiben (${on.res.why.wetter})`);
  assert.ok(on.res.hurt >= 1 && on.hp < 1, 'und die Leute frieren');
  assert.equal(back.res.abbruch, true); assert.equal(back.res.ok, false); assert.equal(back.res.sold, 0); assert.equal(back.res.taler, 0);
  assert.equal(back.res.back + back.res.lost, 20, 'beim Umkehren kommt die Herde wieder heim');
  assert.ok(back.g.S().sheep.every(s => !s.c));
  assert.equal(wait.res.ok, true); assert.equal(wait.res.why.wetter || 0, 0, 'unter dem Unterstand geht kein Tier verloren');
  assert.equal(wait.res.hurt, 0, 'und niemand friert');
  assert.ok(wait.res.dauer > on.res.dauer, 'Abwarten kostet Zeit');
  assert.ok(auto.res, 'ohne Antwort entscheiden die Hirten selbst');
  const warm = trip('weiter', { loden: true });
  assert.equal(warm.res.hurt, 0, 'im Lodenjanker übersteht man den Wettersturz');
  assert.equal(trip('weiter').g.sf.trieb.decide('weiter'), false, 'ohne offene Entscheidung nichts zu entscheiden');
});

test('Abbruch: der Trieb kehrt um und die Herde ist wieder daheim', () => {
  const g = withSheep({}, 10);
  mountain(g, {}); g.S().clock = 6;
  const taler0 = g.S().res.taler;
  assert.equal(g.sf.trieb.abort(), false);
  g.sf.trieb.start({ ziel: 'pass' });
  g.run(120); assert.equal(g.sf.trieb.status().phase, 'hin');
  assert.equal(g.sf.trieb.abort(), true); assert.equal(g.sf.trieb.abort(), false);
  assert.equal(g.sf.trieb.status().phase, 'rueck');
  const res = endOf(g);
  assert.equal(res.abbruch, true); assert.equal(res.ok, false); assert.equal(res.back + res.lost, 10); assert.equal(g.S().res.taler, taler0);
  g.run(60); assert.ok(g.sf.flock(g.fold.id).n >= 9);
  assert.equal(g.Sim.stat('schafe.trieb'), 0);
  // schon beim Sammeln abgebrochen: sofort vorbei
  g.sf.trieb.start({ ziel: 'pass' }); assert.equal(g.sf.trieb.abort(), true); assert.equal(g.sf.trieb.status(), null);
  // Zukauf jenseits des Passes, aber umgekehrt, bevor man drüben war: das Kaufgeld ist nicht weg
  const t1 = g.S().res.taler;
  assert.ok(g.sf.trieb.start({ ziel: 'pass', zweck: 'holen', kauf: 3 })); assert.equal(g.S().res.taler, t1 - 3 * g.Z.trieb.buyPrice);
  g.run(60); assert.equal(g.sf.trieb.abort(), true);
  const r2 = endOf(g); assert.equal(r2.abbruch, true); assert.equal(g.S().res.taler, t1, 'Kaufgeld zurück');
});

test('Sommerweide jenseits des Passes und zurückholen; Winterquartier im Tal; Zukauf jenseits des Jochs', () => {
  const g = withSheep({ mode: 'endless', seasons: true, cows: 0 }, 12, 1, 0.1);
  const S = g.S(), sf = g.sf; S.diff = 'friedlich';
  mountain(g, {}); g.Sim.jahr.setSeason('sommer', 1); S.clock = 5.5;
  assert.match(sf.trieb.plan({ ziel: 'pass', zweck: 'winter' }).why, /Tal/);
  assert.match(sf.trieb.plan({ ziel: 'pass', zweck: 'holen' }).why, /wartet keine Herde/);
  assert.ok(sf.trieb.start({ ziel: 'pass', zweck: 'weide' }));
  let res = endOf(g, 2500);
  assert.equal(res.ok, true); assert.equal(res.zweck, 'weide');
  const away = sf.away(); assert.equal(away.length, 1); assert.equal(away[0].wo, 'pass'); assert.equal(away[0].n + res.lost, 12);
  assert.equal(S.sheep.length, 0); assert.equal(sf.flock(g.fold.id).away, away[0].n);
  assert.equal(sf.room(g.fold.id), g.Z.cap - away[0].n, 'ihr Platz im Pferch bleibt frei');
  // Herbst: herunterholen – mit Lämmern, vollem Vlies und zwei zugekauften Tieren
  g.Sim.jahr.setSeason('herbst'); S.day += 3; S.clock = 5.5; S.res.taler = 100;
  assert.ok(g.toasts.some(t => /Sommerweide/.test(t)));
  const n0 = away[0].n;
  assert.ok(sf.trieb.start({ ziel: 'pass', zweck: 'holen', kauf: 2 }));
  assert.equal(S.res.taler, 100 - 2 * g.Z.trieb.buyPrice, 'drüben sind Schafe billiger');
  res = endOf(g, 2500);
  assert.equal(res.ok, true); assert.equal(sf.away().length, 0);
  assert.ok(res.back + res.lost >= n0 + 2 + Math.round(n0 * g.Z.trieb.weideLambs), 'die Herde kommt mit Zuwachs zurück');
  assert.ok(S.sheep.some(s => s.lamb > 0), 'Lämmer von der Sommerweide'); assert.ok(S.sheep.some(s => s.w >= 1), 'volles Vlies');
  assert.ok(S.sheep.every(s => !s.c && s.f === g.fold.id));
  // Winterquartier im Tal
  S.clock = 5.5; const n1 = S.sheep.length, taler = S.res.taler;
  assert.ok(sf.trieb.start({ ziel: 'tal', zweck: 'winter' }));
  assert.equal(S.res.taler, taler - n1 * g.Z.trieb.winterFee, 'das Winterquartier kostet Kostgeld');
  res = endOf(g, 2500); assert.equal(res.ok, true);
  assert.equal(sf.away()[0].wo, 'tal'); assert.equal(S.sheep.length, 0);
  g.Sim.jahr.setSeason('winter'); const heu = S.res.heu; g.run(200); assert.equal(S.res.heu, heu, 'im Tal frisst die Herde kein Heu der Alm');
  assert.match(sf.trieb.plan({ ziel: 'tal', zweck: 'holen' }).why, /Winter/);
  g.Sim.jahr.setSeason('fruehling'); S.clock = 5.5;
  assert.ok(sf.trieb.start({ ziel: 'tal', zweck: 'holen' })); res = endOf(g, 2500);
  assert.ok(res.back >= n1 - res.lost - 1 && S.sheep.length === res.back);
});

test('Speichern und Laden mitten im Trieb: er läuft nach dem Laden zu Ende', () => {
  const g = withSheep({}, 14);
  mountain(g, {}); g.sf.addDog(g.fold.id); const guide = helper(g, 'Luis'); g.sf.setGuide(guide.id);
  g.S().clock = 5.5;
  g.sf.trieb.start({ ziel: 'pass' });
  g.run(55);
  const before = g.sf.trieb.status(); assert.equal(before.phase, 'hin');
  const json = g.Sim.serialize();
  assert.ok(!/NaN|undefined/.test(json), 'sauberes JSON');
  g.Sim.load(json);
  const S = g.S(), after = g.sf.trieb.status();
  assert.equal(after.phase, 'hin'); assert.ok(Math.abs(after.frac - before.frac) < 1e-9); assert.equal(after.n, before.n);
  assert.equal(S.dogs.length, 1); assert.equal(g.sf.guide().name, 'Luis');
  g.run(5); assert.ok(g.sf.trieb.status().frac > after.frac, 'der Trupp zieht weiter');
  const res = endOf(g, 2500);
  assert.equal(res.ok, true); assert.ok(res.sold >= 10); assert.equal(g.Sim.getA(g.fold.worker).duty, null);
  assert.equal(S.dogs[0].tr, 0);
});

test('Alte Spielstände ohne Schafe werden ergänzt und laufen weiter', () => {
  const g = boot(start());
  g.run(5);
  const o = JSON.parse(g.Sim.serialize());
  delete o.sheep; delete o.dogs; delete o.schafe; delete o.res.wolle; delete o.res.loden;
  g.Sim.load(JSON.stringify(o));
  const S = g.S();
  assert.deepEqual(S.sheep, []); assert.deepEqual(S.dogs, []); assert.equal(S.res.wolle, 0); assert.equal(S.res.loden, 0);
  assert.ok(S.schafe && Array.isArray(S.schafe.away) && S.schafe.trieb === null);
  g.run(10);
  const fold = g.put('schaeferei', -10, 32); g.run(3); g.Sim.schafe.add(5, { f: fold.id }); g.run(30);
  assert.equal(g.Sim.schafe.flock(fold.id).n, 5);
  g.Sim.load(g.Sim.serialize()); g.Sim.load(g.Sim.serialize()); g.run(5);
  assert.equal(g.S().sheep.length, 5, 'mehrfaches Laden ändert nichts');
});

test('Winter: die Herde steht im Pferch und frisst Heu – genügsamer als Kühe; ohne Heu verhungern Tiere', () => {
  const g = withSheep({ mode: 'endless', seasons: true, cows: 0 }, 20, 1);
  const S = g.S(), J = g.Sim.jahr; S.diff = 'normal';
  J.setSeason('herbst'); g.run(1);
  const per = 20 * g.Z.hayPerDay;
  assert.ok(Math.abs(J.hay().perDay - per) < 1e-9, 'die Heuvorschau des Jahr-Moduls rechnet die Schafe ein');
  assert.ok(g.toasts.some(t => /Schafe etwa/.test(t)), 'Herbst: Hinweis auf den Heubedarf');
  J.setSeason('winter'); S.res.heu = 40; S.clock = 9;
  g.run(60);
  const fl = g.sf.flock(g.fold.id);
  assert.equal(fl.why, 'winter'); assert.ok(fl.pen >= 19, 'im Winter bleibt die Herde im Pferch');
  const h0 = S.res.heu, d0 = S.day + S.clock / 24;
  g.run(300);
  const days = S.day + S.clock / 24 - d0, used = h0 - S.res.heu;
  assert.ok(Math.abs(used - per * days) < per * 0.1, `Heuverbrauch ${used.toFixed(2)} ≈ ${(per * days).toFixed(2)}`);
  assert.ok(used < 20 * g.BALANCE.jahr.hayPerCowDay * days / 3, 'viel weniger als ebenso viele Kühe');
  assert.equal(S.sheep.length, 20);
  S.res.heu = 0;
  const lost = count(g, 'sheep:lost');
  g.run(900, () => { S.res.heu = 0; if (S.season !== 'winter') J.setSeason('winter'); return false; });
  assert.ok(lost.filter(e => e[1] === 'hunger').length >= 2, 'ohne Heu verhungern Schafe');
  assert.ok(S.sheep.length >= 5, 'aber nicht alle auf einmal');
});

test('Lämmer im Frühjahr, Verkauf beim Händler, Schlachten, Abriss der Schäferei', () => {
  const g = withSheep({ mode: 'endless', seasons: true }, 10, 1);
  const S = g.S(), sf = g.sf; S.diff = 'friedlich';
  g.Sim.jahr.setSeason('winter'); S.res.heu = 60; g.run(1);
  const born = count(g, 'lambs');
  g.Sim.jahr.setSeason('fruehling');
  const lambs = S.sheep.filter(s => s.lamb > 0).length;
  assert.ok(lambs >= 2 && lambs <= 6, `Lämmer im Frühjahr (${lambs})`); assert.equal(born.length, 1); assert.equal(g.Sim.stat('schafe.laemmer'), lambs);
  assert.equal(sf.flock(g.fold.id).lambs, lambs);
  g.run(g.Z.lambGrow + 5, () => { if (S.season !== 'fruehling') g.Sim.jahr.setSeason('fruehling', 1); return false; });
  assert.equal(S.sheep.filter(s => s.lamb > 0).length, 0, 'nach zwei Tagen sind sie ausgewachsen');
  // Händler
  assert.equal(sf.sell(g.fold.id, 2), 0, 'ohne Händler kein Verkauf');
  for (const s of S.sheep) s.st = 'g';
  S.trader = { state: 'waiting', prices: {}, x: 0, z: 0, path: [[0, 0]], pi: 0, t: 1e9, anim: 'idle' };
  const n = S.sheep.length, taler = S.res.taler;
  assert.equal(sf.sell(g.fold.id, 3), 3); assert.equal(S.sheep.length, n - 3); assert.equal(S.res.taler, taler + 3 * g.Z.sell);
  S.trader = null;
  const food = g.RES.fleisch ? 'fleisch' : 'proviant', f0 = S.res[food];
  assert.equal(sf.slaughter(g.fold.id, 2), 2); assert.equal(S.res[food], f0 + 2 * g.Z.meat);
  // Abriss: die Herde zieht in eine andere Schäferei, sonst läuft sie davon
  sf.addDog(g.fold.id);
  const f2 = g.put('schaeferei', 30, 40); const left = S.sheep.length;
  g.Sim.demolish(g.fold.id);
  assert.equal(S.sheep.length, left); assert.ok(S.sheep.every(s => s.f === f2.id)); assert.equal(S.dogs[0].f, f2.id);
  g.run(10);
  const lost = count(g, 'sheep:lost');
  g.Sim.demolish(f2.id);
  assert.equal(S.sheep.length, 0); assert.equal(lost.length, left); assert.equal(S.dogs.length, 0);
  g.run(5);
  // Abriss, während ein gekaufter Trupp noch im Anstieg ist: er zieht zur anderen Schäferei – oder löst sich auf
  const h = withSheep({}, 0), S2 = h.S(); S2.res.taler = 500;
  const other = h.put('schaeferei', 30, 40);
  assert.equal(h.sf.buy(h.fold.id, 4), 4); h.run(10);
  h.Sim.demolish(h.fold.id);
  assert.ok(S2.sheep.length === 4 && S2.sheep.every(q => q.f === other.id && q.c), 'der Trupp gehört jetzt zur anderen Schäferei');
  assert.ok(h.run(500, () => S2.sheep.every(q => !q.c)) > 0, 'und kommt dort an');
  h.run(40); assert.equal(h.sf.flock(other.id).n, 4);
  assert.equal(h.sf.buy(other.id, 3), 3); h.run(5); h.Sim.demolish(other.id);
  assert.equal(S2.sheep.length, 0); assert.equal(S2.schafe.cars.length, 0); h.run(5);
});

test('Viehseuche trifft auch die Schafe; Gewitter versprengt eine unbehütete Herde', () => {
  const g = withSheep({}, 30, 2);
  g.run(30);
  const lost = count(g, 'sheep:lost');
  g.Sim.events.trigger('cattlePlague', { warn: 0 });
  g.run(2);
  const n = lost.filter(e => e[1] === 'seuche').length;
  assert.ok(n >= 1 && n <= 8, `die Seuche kostet einen Teil der Herde (${n})`);
  const h = withSheep({}, 20, 2); h.run(40); h.Sim.setStaff(h.fold.id, 0); h.run(2);
  h.Sim.setWeather('storm', 30); h.run(1);
  assert.ok(h.sf.flock(h.fold.id).strays >= 2, 'das Gewitter versprengt Tiere');
});

test('Mit dem Hund sind auch die Kühe abends schneller im Stall', () => {
  const time = dog => {
    const g = boot(start(), 9), S = g.S();
    const stall = S.buildings.find(b => b.type === 'stall'), fold = g.put('schaeferei', stall.x + 4, stall.z + 16); g.run(2.5);
    if (dog) { const d = g.Sim.schafe.addDog(fold.id); g.Sim.schafe.dogMode(d.id, 'hof'); }
    g.run(30);
    g.Sim.komfort.ringAll(true);
    return g.run(200, () => g.Sim.cowsSheltered());
  };
  const a = time(true), b = time(false);
  assert.ok(a > 0 && b > 0 && a < b, `mit Hund schneller eingetrieben (${a.toFixed(1)} s gegen ${b.toFixed(1)} s)`);
});

test('Große Herde: 60 Schafe und zwei Hunde kosten kaum Rechenzeit', () => {
  const g = boot(start(), 1), S = g.S();
  const a = g.put('schaeferei', -10, 32), b = g.put('schaeferei', 30, 40); g.run(3);
  const step = n => { const t0 = process.hrtime.bigint(); for (let i = 0; i < n; i++) g.Sim.update(1 / 30); return Number(process.hrtime.bigint() - t0) / 1e6 / n; };
  step(300); const base = Math.min(step(600), step(600));
  g.Sim.schafe.add(30, { f: a.id }); g.Sim.schafe.add(30, { f: b.id }); g.Sim.schafe.addDog(a.id); g.Sim.schafe.addDog(b.id);
  step(300); const full = Math.min(step(600), step(600));
  assert.equal(S.sheep.length >= 55, true);
  assert.ok(full - base < 0.5, `Mehraufwand je Simulationsschritt ${(full - base).toFixed(3)} ms (ohne ${base.toFixed(3)} ms, mit ${full.toFixed(3)} ms)`);
  assert.ok(full < 4, `ein Schritt bleibt weit unter einem Bild (${full.toFixed(3)} ms)`);
});

test('Titelbild und Missionsstart: im Menü passiert nichts; start.sheep/start.dog setzen eine Herde', () => {
  const g = boot(Object.assign({}, ALM, { buildings: ALM.buildings.concat([{ type: 'schaeferei', x: -12, z: 40, rot: 0 }]), sheep: 9, dog: true }));
  const S = g.S();
  assert.equal(S.sheep.length, 9); assert.equal(S.dogs.length, 1);
  g.run(30); assert.equal(g.Sim.schafe.flock().length, 1); assert.equal(g.Sim.schafe.flock()[0].n, 9);
});
