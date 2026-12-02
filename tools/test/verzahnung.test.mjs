// Tests zur Verzahnung der Module: Gasthaus ↔ Küche, Jäger ↔ Wölfe, Almhütte als Lagerstelle, Jagd- und Schonzeiten,
// Wölfe ↔ Kadaver, Wölfe ↔ Hühner, Markttag-Anzeige bei Wegsperre, Kuhkauf bei Herde im Tal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const start = (extra = {}) => Object.assign({}, ALM, extra);
const workerOf = (g, b) => g.S().agents.find(a => a.id === b.worker);
const events = (g, ev) => { const l = []; g.Bus.on(ev, (...a) => l.push(a)); return l; };
// Gasthaus mit Wirt (wie in gaeste.test.mjs)
function withInn(g) { const b = g.put('wirtshaus', 4, 30); g.run(3, () => !!b.worker); assert.ok(b.worker, 'das Gasthaus hat einen Wirt'); return b; }
const nextDay = g => { const d = g.S().day; g.run(2000, () => g.S().day > d); };

// ------------------------------ 1. Gasthaus und Küche ------------------------------
test('Gasthaus: Gerichte der Almküche stehen auf der Karte und sind das Teuerste', () => {
  const g = boot(start()), G = g.Sim.gaeste, menu = G.menu();
  for (const k of ['schmarrn', 'kuchen', 'nocken']) {
    const m = menu.find(q => q.res === k);
    assert.ok(m && m.dish, k + ' steht als Gericht auf der Karte');
    assert.ok(G.price(k) >= g.BALANCE.prices[k] * g.BALANCE.gaeste.dishMarkup - 0.5, k + ' bringt im Gasthaus deutlich mehr als beim Händler');
    assert.ok(G.price(k) > G.price('kaese'));
    assert.ok(G.MENU.includes(k) && G.dishes().includes(k));
  }
  assert.ok(G.price('kuchen') > G.price('bergkaese'), 'der Kuchen ist teurer als der Bergkäse');
  assert.ok(!menu.some(m => m.res === 'ei' || m.res === 'mehl'), 'rohe Eier und Mehl werden nicht ausgeschenkt');
  G.setServe('kuchen', false); assert.equal(G.serves('kuchen'), false, 'auch Gerichte lassen sich sperren');
});

test('Gasthaus: ein Gericht macht den Gast zufriedener als Käse und zählt nicht als Mahlzeit der Bewohner', () => {
  const run = res => {
    const g = boot(start({ res })); withInn(g);
    for (const k of ['milch', 'sirup']) g.Sim.gaeste.setServe(k, false);   // nur die Speise zählt (Milch und Sirup entstehen auf der Alm laufend neu)
    const paid = events(g, 'guest:paid'), [a] = g.Sim.gaeste.spawn(1, { arrived: true, goal: 'einkehr' });
    assert.ok(g.run(60, () => paid.length > 0) >= 0, 'der Gast wird bedient');
    return { g, a, sum: paid[0][1] };
  };
  const dish = run({ schmarrn: 3, proviant: 500 }), plain = run({ kaese: 14, proviant: 500 })   /* acht Laibe wandern gleich in den Käsekeller */;
  assert.equal(dish.g.S().res.schmarrn, 2, 'der Kaiserschmarrn kommt aus dem gemeinsamen Vorrat');
  assert.equal(dish.sum, dish.g.Sim.gaeste.price('schmarrn'));
  assert.equal(dish.g.Sim.stat('guests.dishes'), 1);
  assert.ok(dish.a.mood >= plain.a.mood + dish.g.BALANCE.gaeste.mood.dish - 0.01, `Gericht hebt die Stimmung mehr (${dish.a.mood} gegen ${plain.a.mood})`);
  assert.equal(dish.g.Sim.stat('eaten.dish'), 0, 'was das Gasthaus ausschenkt, zählt nicht als gegessenes Schmankerl');
  assert.equal(dish.g.S().festBoost, 0);
});

test('Gasthaus: bei reicher Karte zählt die Vielfalt – sechs Sorten freuen mehr als drei', () => {
  const run = res => {
    const g = boot(start({ res: Object.assign({ proviant: 500 }, res) })); withInn(g);
    for (const k of g.Sim.gaeste.MENU) g.Sim.gaeste.setServe(k, k in res);   // genau diese Sorten stehen auf der Karte
    const paid = events(g, 'guest:paid'), [a] = g.Sim.gaeste.spawn(1, { arrived: true, goal: 'einkehr' });
    assert.ok(g.run(60, () => paid.length > 0) >= 0);
    return a.mood;
  };
  const three = run({ kaese: 9, milch: 9, sirup: 9 }), six = run({ kaese: 9, milch: 9, sirup: 9, bergkaese: 9, forelle: 9, nocken: 9 });
  const none = run({ kaese: 9, milch: 9 });
  assert.ok(three > none, 'ab drei Sorten gilt die Karte als reichhaltig');
  assert.ok(six > three, `eine üppige Karte freut noch mehr (${six} gegen ${three})`);
});

test('Küche: ohne Gäste kocht die Köchin reihum, mit hungrigen Gästen zuerst das Gefragte', () => {
  const g = boot(start({ res: { proviant: 500, ei: 20, milch: 20, mehl: 20, sirup: 20, kaese: 20, schmarrn: 5, kuchen: 5 } }));
  const inn = withInn(g), k = g.put('kueche', -20, 12), G = g.Sim.gaeste;
  assert.deepEqual(G.demand(), [], 'ohne Gäste wird nach nichts gefragt');
  assert.equal(g.Sim.hof.wanted(k).id, 'schmarrn', 'reihum: zuerst das erste Rezept');
  G.spawn(1, { arrived: true, goal: 'einkehr' });
  assert.deepEqual(G.demand(), ['nocken'], 'Kasnocken fehlen auf der Karte');
  assert.equal(g.Sim.hof.wanted(k).id, 'nocken', 'die Köchin kocht, wonach im Gasthaus gefragt wird');
  G.setServe('nocken', false);
  assert.deepEqual(G.demand(), [], 'gesperrte Gerichte werden nicht nachgekocht');
  g.Sim.hof.setRecipe(k.id, 'schmarrn', false); G.setServe('nocken', true); g.S().res.kaese = 0;
  assert.equal(g.Sim.hof.wanted(k).id, 'kuchen', 'fehlen die Zutaten fürs Gefragte, geht es reihum weiter');
  assert.ok(inn);
});

test('Küche als Einbau im Gasthaus: kocht für die Terrasse, Gäste bekommen das Gericht', () => {
  const g = boot(start({ res: { proviant: 500, bretter: 80, kaese: 12, mehl: 12, milch: 0 } }));
  const inn = withInn(g);
  g.S().unlocked.push('kueche');
  const k = g.Sim.addAnnex(inn.id, 'kueche');
  assert.ok(k && k.host === inn.id, 'die Küche lässt sich ins Gasthaus einbauen');
  assert.deepEqual(g.Sim.doorOf(k), g.Sim.doorOf(inn));
  g.Sim.hof.setRecipe(k.id, 'schmarrn', false); g.Sim.hof.setRecipe(k.id, 'kuchen', false);
  g.Sim.gaeste.setServe('kaese', false);   // nur Gekochtes auf der Karte
  assert.ok(g.run(400, () => g.Sim.stat('cooked') >= 1) >= 0, 'die Köchin kocht Kasnocken');
  const paid = events(g, 'guest:paid');
  g.Sim.gaeste.spawn(2, { arrived: true, goal: 'einkehr' });
  assert.ok(g.run(120, () => paid.length >= 1) >= 0, 'die Gäste werden bewirtet');
  assert.ok(g.Sim.stat('ausgeschenkt.nocken') >= 1, 'aufgetragen werden die Kasnocken aus der eingebauten Küche');
});

test('Kern meldet Mahlzeiten (Bus „eaten“); nur Gegessenes hebt die Stimmung – auch nach Speichern und Laden', () => {
  const g = boot(start({ res: { proviant: 0, schmarrn: 6, kaese: 4 } }));
  const eaten = events(g, 'eaten'), dish = events(g, 'dish:eaten');
  g.Sim.load(g.Sim.serialize());                         // der alte Merkzettel außerhalb von S ging hier verloren
  g.S().eatT = 0.01; g.run(0.2);
  assert.equal(eaten.length, 1, 'eine Mahlzeit, eine Meldung');
  const [ate, need] = eaten[0];
  assert.ok(ate.schmarrn >= 1 && need > 0, 'gemeldet wird, was gegessen wurde: ' + JSON.stringify(ate));
  assert.equal(g.S().res.schmarrn, 6 - ate.schmarrn);
  assert.equal(dish.length, 1); assert.equal(g.Sim.stat('eaten.dish'), ate.schmarrn);
  assert.ok(g.S().festBoost > 0 && g.S().festBoost <= g.BALANCE.hof.dishFestMax, 'Schmankerl heben die Stimmung');
  // Verkauf an den Händler zählt nicht
  const h = boot(start({ res: { proviant: 500, schmarrn: 6 } })), d2 = events(h, 'dish:eaten');
  h.Sim.spawnTrader(); h.run(300, () => h.S().trader && h.S().trader.state === 'waiting'); h.Sim.sell('schmarrn', 6);
  h.S().eatT = 0.01; h.run(0.2);
  assert.equal(d2.length, 0); assert.equal(h.S().festBoost, 0);
});

test('Küche: Milch für ein Gericht wird auch aus den Ställen ausgebucht (Sim.X.trimMilk)', () => {
  const g = boot(start({ res: { proviant: 500, ei: 4, milch: 1, mehl: 2 }, cows: 0 }));
  const k = g.put('kueche', -20, 12), stall = g.S().buildings.find(b => b.type === 'stall');
  stall.milk = 1;
  const a = { plan: [], carry: null };
  g.Sim.X.ACTIONS.cookTake(a, { r: 'schmarrn', b: k.id });
  assert.equal(g.S().res.milch, 0); assert.equal(stall.milk, 0, 'im Stall steht nie mehr Milch als im Vorrat');
  assert.equal(a.carry, 'korb');
});

// ------------------------------- 2. Jäger gegen Wölfe ------------------------------
function withHunter(extra) {
  const g = boot(start(Object.assign({ cows: 0 }, extra)));
  const hut = g.put('jagdhuette', -30, 30); g.run(2, () => !!hut.worker);
  const a = workerOf(g, hut); assert.ok(a, 'die Jagdhütte hat einen Jäger');
  return Object.assign(g, { hut, hunter: a });
}
test('Jäger gehen von selbst gegen Wölfe vor, behalten ihre Stelle und jagen danach weiter', () => {
  const g = withHunter(), a = g.hunter, shots = events(g, 'nahrung:shot'), dead = events(g, 'foe:dead');
  const wolves = g.Sim.kampf.spawn('wolf', 2, { x: a.x + 18, z: a.z + 4, quiet: true });
  assert.equal(wolves.length, 2); assert.equal(g.Sim.nahrung.wolfAlarm(), true);
  const t = g.run(240, () => !g.Sim.kampf.threat());
  assert.ok(t >= 0, 'das Rudel ist erledigt oder vertrieben');
  assert.ok(shots.some(s => s[1].kind === 'wolf'), 'der Jäger hat auf die Wölfe geschossen');
  assert.ok(g.Sim.stat('hunted.wolf') >= 1, 'und mindestens einen erlegt');
  assert.ok(dead.some(d => d[0].kind === 'wolf'), 'das Kampf-Modul meldet den toten Wolf');
  assert.ok(g.Sim.kadaver.list().some(c => c.kind === 'wolf'), 'erlegte Wölfe bleiben als Kadaver liegen (Fell)');
  if (g.S().agents.includes(a)) {
    assert.equal(a.job, g.hut.id, 'er ist Jäger geblieben'); assert.equal(g.hut.worker, a.id);
    assert.ok(!a.duty, 'er war nie aufgeboten');
    assert.equal(g.Sim.nahrung.wolfAlarm(), false);
    g.Sim.nahrung.spawnGame(4, { x: g.hut.x + 20, z: g.hut.z + 10, rad: 8 });
    assert.ok(g.run(400, () => g.Sim.stat('hunted') >= 1) >= 0, 'danach geht er wieder auf die Pirsch');
  }
  assert.equal(g.S().res.munition, 0, 'das Gewehr ist Berufsausrüstung – es kostet keine Munition aus dem Vorrat');
});

test('Jäger: Diebe und Söldner sind nicht ihre Sache', () => {
  const g = withHunter(), a = g.hunter, shots = events(g, 'nahrung:shot');
  g.Sim.nahrung.clearGame();
  g.Sim.kampf.spawn('dieb', 2, { x: a.x + 14, z: a.z, quiet: true });
  assert.equal(g.Sim.nahrung.wolfAlarm(), false);
  g.run(20);
  assert.equal(shots.length, 0, 'auf Diebe schießt der Jäger nicht');
  assert.ok(!a.plan.some(s => s.wolf !== undefined));
});

test('Jäger: nachts weckt ihn das Rudel – er steht auf und stellt den Wölfen nach', () => {
  const g = withHunter({ clock: 23 }), a = g.hunter, shots = events(g, 'nahrung:shot');
  assert.ok(g.run(200, () => a.asleep) >= 0, 'der Jäger schläft');
  const [w] = g.Sim.kampf.spawn('wolf', 2, { x: a.x + 16, z: a.z + 6, quiet: true });
  assert.ok(w);
  assert.ok(g.run(60, () => shots.length > 0) >= 0, 'er schießt auch in der Nacht');
  assert.equal(a.asleep, false);
  assert.ok(g.run(400, () => !g.Sim.kampf.threat()) >= 0);
  if (g.S().agents.includes(a)) assert.ok(g.run(200, () => a.asleep) >= 0, 'danach legt er sich wieder schlafen');
});

test('Jäger: bei Wolfsgeheul (Vorwarnung) eilt er zur Herde und lauert', () => {
  const g = withHunter({ cows: 5 }), a = g.hunter;
  g.Sim.kampf.spawn('wolf', 2, { warn: 60 });
  assert.equal(g.Sim.nahrung.wolfAlarm(), true);
  g.run(3);
  assert.match(a.status, /Wolfsgeheul|Lauert/);
  const cow = g.S().cows[0];
  g.run(50);
  assert.ok(Math.hypot(a.x - cow.x, a.z - cow.z) < 60, 'er steht bei der Herde');
});

// --------------------------- 3. Almhütte als Lagerstelle ---------------------------
function twoAlms(extra) {
  const g = boot(start(extra));
  const alm = g.S().buildings.find(b => b.type === 'almhaus');
  const hut = g.put('almhuette', 75, 0);
  assert.ok(hut.x > g.Terrain.streamX(hut.z), 'die Almhütte steht am Ostufer');
  return Object.assign(g, { alm, hut });
}
test('Lagerstelle: der nächstgelegene Almmittelpunkt, das eigene Bachufer geht vor', () => {
  const g = twoAlms();
  assert.equal(g.Sim.depot(g.hut.x + 10, g.hut.z + 5), g.hut);
  assert.equal(g.Sim.depot(-20, 0), g.alm);
  const z = 0, sx = g.Terrain.streamX(z);
  assert.equal(g.Sim.depot(sx - 6, z), g.alm, 'knapp westlich des Bachs bleibt das Almhaus zuständig, auch wenn die Hütte näher läge');
  assert.equal(g.Sim.depot(sx + 6, z), g.hut);
  const half = boot(start()); const h2 = half.Sim.place('almhuette', 75, 0, 0, { free: true });
  assert.ok(h2 && h2.prog < 1); assert.equal(half.Sim.depot(80, 0).type, 'almhaus', 'eine Almhütte im Bau ist noch keine Lagerstelle');
});

test('Lagerstelle: Sennerin und Köchin der zweiten Alm holen an der Almhütte statt am Almhaus', () => {
  const g = twoAlms({ res: { proviant: 500, milch: 6, ei: 6, mehl: 6 }, cows: 0 });
  const door = g.Sim.doorOf(g.hut), almDoor = g.Sim.doorOf(g.alm);
  const senn = g.put('sennerei', g.hut.x + 12, g.hut.z + 12), k = g.put('kueche', g.hut.x - 12, g.hut.z + 14);
  const fake = { id: -1, x: senn.x, z: senn.z + 6, plan: [], look: 'knecht', base: 'knecht' };
  const p1 = g.Sim.X.PLANNERS.sennerei(fake, senn);
  assert.equal(p1[0].s, 'Holt Milch'); assert.deepEqual([p1[0].x, p1[0].z], door, 'Milch ohne Stallbestand wird an der Almhütte geholt');
  const p2 = g.Sim.X.PLANNERS.kueche(fake, k);
  assert.equal(p2[0].s, 'Holt Zutaten'); assert.deepEqual([p2[0].x, p2[0].z], door);
  assert.notDeepEqual(door, almDoor);
  // westlich des Bachs bleibt es beim Almhaus
  const k2 = g.put('kueche', -24, 14), p3 = g.Sim.X.PLANNERS.kueche(fake, k2);
  assert.deepEqual([p3[0].x, p3[0].z], almDoor);
});

test('Lagerstelle: Obdachlose schlafen am nächsten Almmittelpunkt, Eier gehen dorthin', () => {
  const g = twoAlms({ clock: 22 });
  const a = g.Sim.X.addAgent({ name: 'Ostknecht', look: 'knecht', x: g.hut.x + 8, z: g.hut.z + 10 });
  const door = g.Sim.doorOf(g.hut);
  assert.ok(g.run(120, () => a.asleep) >= 0, 'er legt sich schlafen');
  assert.ok(Math.hypot(a.x - door[0], a.z - door[1]) < 2, 'und zwar an der Almhütte, nicht drüben am Almhaus');
  // Eier: Sammler liefert an der Almhütte ab
  const h = twoAlms(), st = h.put('huehnerstall', h.hut.x + 10, h.hut.z - 10); st.eggs = 4;
  const b = { id: -2, x: st.x, z: st.z, plan: [], duty: { k: 'eier', stall: st.id, s: 0, n: 0 } };
  const plan = h.Sim.X.DUTIES.eier(b), goHome = plan.find(s => s.s === 'Trägt die Eier heim');
  assert.deepEqual([goHome.x, goHome.z], h.Sim.doorOf(h.hut));
});

test('Lagerstelle: der Markt bleibt am Almhaus (ein Händler, ein Platz)', () => {
  const g = twoAlms();
  g.Sim.spawnTrader(); g.run(300, () => g.S().trader && g.S().trader.state === 'waiting');
  const t = g.S().trader;
  assert.ok(Math.hypot(t.x - g.Sim.MARKET[0], t.z - g.Sim.MARKET[1]) < 1);
  assert.ok(g.Sim.sell('bretter', 1) === 1, 'gehandelt wird aus dem gemeinsamen Vorrat – gleich, von welchem Fenster aus');
});

// ----------------------------- 4. Jagd- und Schonzeiten ----------------------------
test('Jahreszeiten: ohne Jahreslauf gelten keine Jagd- und Schonzeiten', () => {
  const g = boot(start());
  const s = g.Sim.nahrung.season();
  assert.equal(s.hunt, 1); assert.equal(s.fish, 1); assert.equal(s.ice, false);
  for (const k of g.SEASON_ORDER) { assert.ok(g.SEASONS[k].hunt > 0 && g.SEASONS[k].hunt <= 1, 'Jagdzeit steht in den Daten: ' + k); assert.ok(g.SEASONS[k].fish >= 0 && g.SEASONS[k].fish <= 1); }
  assert.ok(g.SEASONS.herbst.hunt > g.SEASONS.sommer.hunt && g.SEASONS.sommer.hunt > g.SEASONS.fruehling.hunt, 'gejagt wird vor allem im Herbst, im Frühling ist Schonzeit');
  assert.ok(g.SEASONS.winter.ice && g.SEASONS.winter.fish < 0.5);
});

test('Schonzeit: im Frühling hegt der Jäger und bringt deutlich weniger als im Herbst', () => {
  const hunt = season => {
    const g = boot(start({ cows: 0, seasons: true }), 3);
    g.Sim.jahr.setSeason(season);
    const hut = g.put('jagdhuette', -30, 30), seen = new Set();
    g.Sim.nahrung.spawnGame(8, { x: hut.x + 16, z: hut.z + 12, rad: 12 });
    for (let i = 0; i < 480; i++) { g.run(1); const a = workerOf(g, hut); if (a) seen.add(a.status); if (g.Sim.nahrung.game().length < 6) g.Sim.nahrung.spawnGame(2, { x: hut.x + 16, z: hut.z + 12, rad: 12 }); }
    return { n: g.Sim.stat('hunted'), seen: [...seen], g, hut };
  };
  const spring = hunt('fruehling'), autumn = hunt('herbst');
  assert.ok(autumn.n >= 3, 'im Herbst wird gejagt: ' + autumn.n);
  assert.ok(spring.n <= autumn.n / 2, `im Frühling kommt deutlich weniger (${spring.n} gegen ${autumn.n})`);
  assert.ok(spring.seen.some(s => /^Schonzeit: /.test(s)), 'der Jäger steht nicht herum, er hegt: ' + spring.seen.join(' | '));
  assert.ok(!autumn.seen.some(s => /Schonzeit/.test(s)));
  assert.match(spring.g.Sim.nahrung.season().huntText, /Schonzeit/);
  assert.ok(spring.hut.hege >= 0 && spring.hut.hegeS === 'fruehling', 'die Hegezeit steht am Gebäude (Spielstand)');
});

test('Fischen: im Winter nur am Eisloch und viel weniger, im Herbst Laichzeit', () => {
  const fish = season => {
    const g = boot(start({ cows: 0, seasons: true }), 5);
    g.Sim.jahr.setSeason(season); g.S().clock = 9;
    const p = g.findSpot('fischer', 44, 0), b = g.Sim.place('fischer', p[0], p[1], 0, { free: true, instant: true }), seen = new Set();
    for (let i = 0; i < 300; i++) { g.run(1); const a = workerOf(g, b); if (a) seen.add(a.status); g.S().clock = 10; }
    return { n: g.Sim.stat('caught.forelle'), seen: [...seen], g };
  };
  const summer = fish('sommer'), winter = fish('winter'), autumn = fish('herbst');
  assert.ok(summer.n >= 4, 'im Sommer beißen sie: ' + summer.n);
  assert.ok(winter.n < summer.n / 2, `Eisfischen bringt wenig (${winter.n} gegen ${summer.n})`);
  assert.ok(winter.seen.includes('Hackt ein Loch ins Eis') && winter.seen.includes('Fischt am Eisloch'), winter.seen.join(' | '));
  assert.ok(autumn.n <= summer.n, 'Laichzeit: nicht mehr als im Sommer');
  assert.ok(autumn.seen.some(s => /Laichzeit/.test(s)));
  assert.equal(winter.g.Sim.nahrung.season().ice, true);
});

// ------------------------------ 5. Wölfe und Kadaver -------------------------------
test('Kadaver: das angelockte Rudel taucht beim verwesenden Kadaver auf', () => {
  const g = boot(start({ clock: 22.5, cows: 0, mode: 'endless' }));
  if (g.Sim.events && g.Sim.events.random) g.Sim.events.random(false);
  g.BALANCE.kadaver.wolfChance = 1;
  const c = g.Sim.kadaver.add('kuh', 30, 34, { name: 'Alma', age: 40 });
  assert.ok(c && c.rot);
  const starts = events(g, 'raid:start');
  assert.ok(g.run(30, () => !!g.Sim.kampf.pending()) >= 0, 'Wölfe sind angekündigt');
  const p = g.Sim.kampf.pending(), L = g.BALANCE.kadaver.lure;
  assert.equal(p.kind, 'wolf');
  assert.ok(p.x !== undefined && Math.hypot(p.x - c.x, p.z - c.z) <= L[1] + 0.5 && Math.hypot(p.x - c.x, p.z - c.z) >= L[0] - 0.5, 'der Auftrittsort liegt in Witterungsweite des Kadavers');
  assert.ok(g.run(60, () => starts.length > 0) >= 0);
  for (const f of starts[0][2]) assert.ok(Math.hypot(f.x - c.x, f.z - c.z) < L[1] + 8, 'jeder Wolf des Rudels erscheint beim Kadaver');
});

// ------------------------------ 6. Wölfe und Hühner --------------------------------
function withHens(extra) {
  const g = boot(start(Object.assign({ clock: 10 }, extra)));
  const st = g.put('huehnerstall', -30, 34); const hens = [];
  for (let i = 0; i < 4; i++) hens.push(g.Sim.hof.addHen(st.id));
  g.run(2);
  return Object.assign(g, { st, hens });
}
test('Hühner: vor Wölfen flüchten die Hennen in den Stall', () => {
  const g = withHens({ cows: 0, knechte: 0, agents: [] });
  g.BALANCE.hof.wolfBite = 0;
  const h = g.hens[0];
  g.Sim.kampf.spawn('wolf', 1, { x: h.x + 9, z: h.z + 6, quiet: true });
  g.run(1.5);
  assert.ok(g.hens.every(q => q.st !== 'out'), 'alle Hennen sind auf dem Weg in den Stall oder drin: ' + g.hens.map(q => q.st).join(','));
});

test('Hühner: ein Wolf reißt frei laufende Hennen nur, wenn keine Kuh draußen ist', () => {
  const lost = cows => {
    const g = withHens({ cows, knechte: 0, agents: [] });
    g.BALANCE.hof.wolfBite = 1000; g.BALANCE.hof.henSpeed = 0.01;   // die Henne kommt nicht mehr weg
    const ev = events(g, 'hen:lost'), h = g.hens[0];
    g.Sim.kampf.spawn('wolf', 1, { x: h.x + 1, z: h.z + 1, quiet: true });
    g.run(0.5);
    return { ev, g };
  };
  const none = lost(0), herd = lost(5);
  assert.ok(none.ev.length >= 1 && none.ev[0][1] === 'wolf', 'ohne Kühe holt der Wolf ein Huhn');
  assert.equal(none.g.Sim.stat('hof.wolfHens'), none.ev.length);
  assert.ok(none.g.toasts.some(t => /Wolf hat ein Huhn/.test(t)));
  assert.equal(herd.ev.length, 0, 'sind Kühe auf der Weide, hält sich der Wolf an die');
});

// --------------------------- 7. Markttag bei Wegsperre -----------------------------
// Vorhersage gegen die Wirklichkeit: An welchem Tag steigt der Händler tatsächlich herauf?
function marketDay(g, maxDays = 14) {
  const d0 = g.S().day;
  for (let i = 0; i < maxDays * 800; i++) { g.run(1); if (g.S().trader) return g.S().day - d0; }
  return -1;
}
function endless(season, day = 0) {
  const g = boot(start({ mode: 'endless', seasons: true, clock: 6 }));
  if (g.Sim.events.random) g.Sim.events.random(false);
  g.Sim.jahr.setSeason(season, day);
  return g;
}
test('Markttag-Anzeige: stimmt ohne Sperre mit der Ankunft des Händlers überein (auch über den Winter)', () => {
  const a = endless('sommer'); a.S().nextMarket = a.S().day + 2;
  assert.equal(a.Sim.marketIn(), 2); assert.equal(marketDay(a), 2);
  const w = endless('winter'); w.S().nextMarket = w.S().day + 1;
  const m = w.Sim.marketIn();
  assert.ok(m >= w.SEASONS.winter.days, 'im Winter kommt keiner: frühestens im Frühling (' + m + ')');
  assert.equal(marketDay(w), m, 'die Anzeige nennt den Tag, an dem der Händler wirklich kommt');
});

test('Markttag-Anzeige: bei „Händler bleibt aus“ zählen die ausfallenden Markttage mit', () => {
  const g = endless('sommer'); g.S().nextMarket = g.S().day + 1;
  const before = g.Sim.marketIn();
  assert.equal(before, 1);
  const e = g.Sim.events.trigger('blockade', { markets: 2, reason: 0 });
  assert.ok(e && g.Sim.events.blockade().left === 2);
  const m = g.Sim.marketIn();
  assert.equal(m, before + 2 * g.BALANCE.marketEvery, 'zwei Markttage fallen aus – die Anzeige nennt den dritten');
  assert.equal(marketDay(g, 12), m, 'und genau dann kommt der Händler wieder');
});

// ------------------------- 8. Kuhkauf, während die Herde im Tal ist ----------------
test('Almabtrieb: die Plätze der Tal-Herde gelten als belegt – kein Heimkehrer wird herrenlos', () => {
  const g = boot(start({ seasons: true, cows: 0, res: { taler: 500, proviant: 500, bretter: 60 } }));
  const stall = g.S().buildings.find(b => b.type === 'stall'), cap = g.BUILDINGS.stall.cows;
  for (let i = 0; i < cap; i++) g.Sim.buyCow(stall.id);
  assert.match(g.Sim.cowBlock(stall.id), /voll/);
  // Herde ins Tal (wie nach dem Almabtrieb): S.cows leer, S.jahr.tal gefüllt
  g.S().jahr.tal = g.S().cows.map(c => ({ id: c.id, name: c.name, hue: c.hue, stall: c.stall })); g.S().cows.length = 0;
  assert.equal(g.Sim.jahr.inValley().length, cap);
  assert.match(g.Sim.cowBlock(stall.id), /Tal/, 'der Stall gilt als voll, solange die Herde im Tal ihre Plätze hält');
  assert.equal(g.Sim.buyCow(stall.id), false);
  assert.equal(g.S().cows.length, 0);
  // eine Kuh im Tal, deren Stall es nicht mehr gibt, darf den anderen den Platz nicht wegnehmen
  g.S().jahr.tal.unshift({ id: 9999, name: 'Streunerin', hue: 0, stall: 123456 });
  g.Sim.jahr.setSeason('fruehling');
  if (g.Sim.jahr.inValley().length) g.Sim.jahr.auftrieb();
  assert.equal(g.Sim.jahr.inValley().length, 0);
  const back = g.S().cows.filter(c => c.id !== 9999);
  assert.equal(back.length, cap);
  assert.ok(back.every(c => c.stall === stall.id), 'alle Heimkehrer haben ihren Stallplatz behalten');
  assert.equal(g.S().cows.filter(c => c.stall === stall.id).length, cap, 'der Stall ist nicht überbelegt');
  // ist ein Platz frei geworden, lässt sich wieder kaufen – auch während die übrige Herde im Tal steht
  const h = boot(start({ seasons: true, cows: 0, res: { taler: 500, proviant: 500 } })), st2 = h.S().buildings.find(b => b.type === 'stall');
  h.S().jahr.tal = Array.from({ length: cap - 1 }, (_, i) => ({ id: 5000 + i, name: 'Kuh ' + i, hue: 0, stall: st2.id }));
  assert.equal(h.Sim.cowBlock(st2.id), ''); assert.equal(h.Sim.buyCow(st2.id), true);
  assert.match(h.Sim.cowBlock(st2.id), /Tal/);
});

// ------------------------------ 9. Weitere Reibungen -------------------------------
test('Einbau: in einem schwer beschädigten Haus steht auch der eingebaute Betrieb still', () => {
  const g = boot(start({ res: { proviant: 500, bretter: 80, kaese: 12, mehl: 12 } }));
  const inn = withInn(g);
  g.S().unlocked.push('kueche');
  const k = g.Sim.addAnnex(inn.id, 'kueche'); k.prog = 1;
  g.run(3, () => !!k.worker);
  const cook = workerOf(g, k); assert.ok(cook, 'die Küche hat eine Köchin');
  assert.equal(g.Sim.usable(k), true);
  g.Sim.damage(inn.id, 0.6, 'test');
  assert.equal(g.Sim.usable(inn), false);
  assert.equal(g.Sim.usable(k), false, 'der Einbau ist unbenutzbar, obwohl er selbst heil ist');
  assert.equal(k.worker, null, 'die Köchin ist frei'); assert.equal(cook.job, null);
  g.run(5); assert.equal(k.worker, null, 'und es wird niemand neu eingeteilt');
  g.S().res.bretter = 200; assert.equal(g.Sim.repair(inn.id), true);
  assert.ok(g.run(10, () => !!k.worker) >= 0, 'nach der Reparatur wird wieder gekocht');
});

test('Küche: gekocht wird nicht auf Halde – ist die Speis voll, ruht der Herd (außer das Gasthaus fragt)', () => {
  const g = boot(start({ res: { proviant: 500, ei: 40, milch: 40, mehl: 40, sirup: 40, kaese: 40 } }));
  const k = g.put('kueche', -20, 12), cap = g.BALANCE.hof.dishStock;
  for (const r of ['schmarrn', 'kuchen', 'nocken']) g.S().res[r] = cap;
  assert.equal(g.Sim.hof.wanted(k), null);
  g.run(60);
  assert.equal(g.Sim.stat('cooked'), 0);
  assert.match(workerOf(g, k).status, /Speis ist voll|Eier|Hühnerstall/);
  g.S().res.nocken = cap - 1;
  assert.equal(g.Sim.hof.wanted(k).id, 'nocken');
});

test('Fischer: beim Ereignis „Hochwasser“ wird nicht geangelt', () => {
  const g = boot(start({ cows: 0, mode: 'endless' }));
  if (g.Sim.events.random) g.Sim.events.random(false);
  assert.equal(g.Sim.nahrung.flood(), false);
  g.Sim.events.trigger('flood', { warn: 0, level: 1 });
  g.run(2);
  assert.equal(g.Sim.events.is('flood'), true);
  assert.equal(g.Sim.nahrung.flood(), true, 'der Bach ist über die Ufer getreten – auch ohne Gewitter');
});
