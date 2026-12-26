// Berggasthaus, Matratzenlager, Wanderer und Ruf der Alm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boot } from './harness.mjs';

// Kleine Alm ohne eigene Erzeugung: Vroni und Sepp, Almhaus und Kapelle – so bleiben die Vorräte nachvollziehbar
const HOF = {
  clock: 9, weather: 'clear', res: { taler: 0, bretter: 100, proviant: 500 }, ration: 1,
  buildings: [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }],
  agents: [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }, { name: 'Sepp', look: 'sepp', x: -1, z: 5 }],
};
const hof = extra => { const o = Object.assign({}, HOF, extra); o.res = Object.assign({}, HOF.res, extra && extra.res); return boot(o); };
// Gasthaus hinstellen und warten, bis der Wirt seine Stelle angetreten hat
function withInn(g) {
  const inn = g.put('wirtshaus', 14, 34);
  assert.ok(g.run(30, () => !!inn.worker) >= 0, 'das Gasthaus bekommt einen Wirt');
  return inn;
}
const count = (g, ev) => { const c = { n: 0, args: [] }; g.Bus.on(ev, (a, b, d) => { c.n++; c.args.push([a, b, d]); }); return c; };
const gone = g => g.S().guests.length === 0;

test('Zustrom: im Sommer kommen tagsüber Wanderer herauf und kehren ein', () => {
  const g = hof({ mode: 'endless', res: { kaese: 30, sirup: 30 } });
  const inn = withInn(g), added = count(g, 'guest:add'), arrived = count(g, 'guest:arrived'), paid = count(g, 'guest:paid');
  assert.ok(g.Sim.gaeste.enabled());
  assert.ok(g.Sim.gaeste.rate() > 0);
  assert.ok(g.run(400, () => added.n > 0) >= 0, 'eine Gruppe bricht im Tal auf');
  const w = g.Sim.gaeste.list()[0];
  assert.ok(w.z > 100, 'sie startet unten am Saumpfad');
  assert.ok(g.run(200, () => arrived.n > 0) >= 0, 'und kommt am Gasthaus an');
  assert.equal(arrived.args[0][1].id, inn.id);
  assert.ok(g.run(120, () => paid.n > 0) >= 0, 'der Wirt bewirtet sie');
  assert.ok(g.S().res.taler > 0);
  assert.equal(g.Sim.stat('earned.gaeste'), g.S().res.taler);
  assert.equal(g.Sim.gaeste.income().today, g.S().res.taler);
});

test('Zustrom: nachts, im Winter und bei Gewitter kommt niemand', () => {
  const night = hof({ mode: 'endless', clock: 21.5 });
  withInn(night); const n1 = count(night, 'guest:add');
  assert.equal(night.Sim.gaeste.rate(), 0);
  assert.ok(night.run(400, () => !night.Sim.isNight()) >= 0, 'die Nacht geht vorbei');
  assert.equal(n1.n, 0, 'in der Nacht steigt niemand auf');
  assert.ok(night.run(400, () => n1.n > 0) >= 0, 'am Vormittag kommen wieder Wanderer');

  const winter = hof({ mode: 'endless', clock: 7 });
  withInn(winter); winter.S().season = 'winter';
  const n2 = count(winter, 'guest:add');
  assert.equal(winter.Sim.gaeste.rate(), 0);
  assert.ok(winter.run(600, () => winter.S().clock >= 17) >= 0);
  assert.equal(n2.n, 0, 'im Winter ist der Pfad verschneit');

  const storm = hof({ mode: 'endless', clock: 8 });
  withInn(storm); storm.Sim.setWeather('storm', 1e6);
  const n3 = count(storm, 'guest:add');
  assert.equal(storm.Sim.gaeste.rate(), 0);
  storm.run(150); assert.ok(storm.S().clock < 14);
  assert.equal(n3.n, 0, 'bei Gewitter bricht niemand auf');
  storm.Sim.setWeather('rain', 1e6);
  const rainy = storm.Sim.gaeste.rate();
  storm.Sim.setWeather('clear', 1e6);
  assert.ok(rainy > 0 && rainy < storm.Sim.gaeste.rate() / 2, 'bei Regen kommen deutlich weniger');
});

test('Zustrom: zufällige Wanderer nur im Endlosspiel oder wenn die Mission es einschaltet', () => {
  const g = hof({ clock: 7.5, res: { kaese: 10 } });
  withInn(g); const added = count(g, 'guest:add');
  assert.equal(g.Sim.gaeste.enabled(), false);
  g.run(120);
  assert.equal(added.n, 0, 'in einer Mission kommt von selbst niemand');
  g.Sim.gaeste.enable(true);
  assert.ok(g.run(120, () => added.n > 0) >= 0, 'nach enable(true) schon');
  g.Sim.gaeste.enable(false); const n = added.n;
  g.run(60); assert.ok(g.S().clock < g.BALANCE.gaeste.to, 'noch mitten am Tag');
  assert.equal(added.n, n);
});

test('Ohne Gasthaus: nur vereinzelte Durchwanderer, die nichts einbringen', () => {
  const g = hof({ mode: 'endless', clock: 7.5, res: { kaese: 20, sirup: 20, taler: 5 } });
  const added = count(g, 'guest:add'), left = count(g, 'guest:left');
  const rep = g.Sim.gaeste.reputation(), day = g.S().day;
  g.run(1200, () => g.S().day > day && gone(g));
  assert.ok(added.n >= 1 && added.n <= 6, `vereinzelt: ${added.n}`);
  assert.ok(added.args.every(a => a[0].goal === 'durch'));
  assert.equal(left.n, added.n, 'alle sind weitergezogen');
  assert.equal(g.S().res.taler, 5); assert.equal(g.S().res.kaese, 20); assert.equal(g.S().res.sirup, 20);
  assert.equal(g.Sim.gaeste.reputation(), rep);
  // mit Gasthaus (gleicher Ruf) wären es deutlich mehr
  const h = hof({ mode: 'endless', clock: 9 }); const without = h.Sim.gaeste.rate(); withInn(h);
  assert.ok(h.Sim.gaeste.rate() > without * 2);
});

test('Bewirtung: nur freigegebene Waren gehen über den Tresen und bringen mehr als beim Händler', () => {
  const g = hof({ res: { kaese: 5, bergkaese: 5 } });
  withInn(g);
  const G = g.Sim.gaeste, paid = count(g, 'guest:paid');
  assert.equal(G.serves('bergkaese'), false, 'Bergkäse ist anfangs dem Händler vorbehalten');
  assert.equal(G.serves('kaese'), true);
  const [a] = G.spawn(1, { arrived: true, goal: 'einkehr' });
  assert.equal(a.state, 'eat');
  assert.ok(g.run(60, () => paid.n > 0) >= 0, 'der Gast wird bedient');
  assert.equal(g.S().res.bergkaese, 5, 'gesperrter Bergkäse bleibt liegen');
  assert.equal(g.S().res.kaese, 4);
  assert.equal(g.S().res.taler, G.price('kaese'));
  assert.ok(G.price('kaese') > g.BALANCE.prices.kaese, 'Jungkäse bringt im Gasthaus mehr als beim Händler');
  assert.equal(paid.args[0][1], G.price('kaese')); assert.equal(paid.args[0][2], 'bewirtung');
  assert.equal(g.Sim.stat('ausgeschenkt.kaese'), 1);
  // umgekehrt freigeben
  G.setServe('bergkaese', true); G.setServe('kaese', false);
  G.spawn(1, { arrived: true, goal: 'einkehr' });
  assert.ok(g.run(60, () => paid.n > 1) >= 0);
  assert.equal(g.S().res.bergkaese, 4); assert.equal(g.S().res.kaese, 4);
  assert.equal(paid.args[1][1], G.price('bergkaese'));
  for (const k of ['bergkaese', 'kaese', 'sirup', 'milch']) assert.ok(G.price(k) > g.BALANCE.prices[k], k + ' ist im Gasthaus veredelt');
  // Forelle und Wildbret kommen dazu, sobald das Nahrungsmodul geladen ist, Schnaps mit dem Gaudi-Modul (2f_gaudi.js)
  // Verzahnung: Gerichte der Almküche (RES.x.dish) stehen seither ebenfalls auf der Karte – hier zählt die Grundkarte
  assert.deepEqual(G.menu().filter(m => !m.dish).map(m => m.res).filter(k => !['forelle', 'wildbret', 'schnaps'].includes(k)).sort(), ['bergkaese', 'kaese', 'milch', 'sirup']);
});

test('Bewirtung: Speise und Getränk je Gast, Milch verschwindet auch aus dem Stall', () => {
  const g = hof({ res: { kaese: 3, milch: 3 } });
  withInn(g);
  const stall = g.put('stall', 40, -10); stall.milk = 3;
  const paid = count(g, 'guest:paid'), G = g.Sim.gaeste;
  const guests = G.spawn(2, { arrived: true, goal: 'einkehr' });
  assert.ok(g.run(120, () => paid.n >= 2) >= 0);
  assert.equal(g.S().res.kaese, 1); assert.equal(g.S().res.milch, 1);
  assert.equal(g.S().res.taler, 2 * (G.price('kaese') + G.price('milch')));
  assert.ok(stall.milk <= g.S().res.milch, 'im Stall steht nicht mehr Milch als insgesamt da ist');
  assert.ok(guests.every(q => q.mood > 50), 'gut bewirtete Gäste sind zufrieden');
  assert.equal(g.Sim.stat('guests.served'), 2);
});

test('Ohne Vorräte: kein Umsatz, die Gäste ziehen enttäuscht ab und der Ruf sinkt', () => {
  const g = hof({});
  withInn(g);
  const G = g.Sim.gaeste, hungry = count(g, 'guest:hungry'), rated = count(g, 'guest:rated'), paid = count(g, 'guest:paid');
  const rep = G.reputation();
  G.spawn(2, { arrived: true, goal: 'einkehr' });
  assert.ok(g.run(200, () => rated.n >= 2) >= 0, 'beide gehen wieder');
  assert.equal(hungry.n, 2); assert.equal(paid.n, 0);
  assert.equal(g.S().res.taler, 0); assert.equal(G.income().today, 0);
  assert.ok(G.reputation() < rep, `Ruf ${G.reputation()} < ${rep}`);
  assert.ok(rated.args.every(a => a[1] < 0));
  assert.ok(g.toasts.some(t => /nichts zu essen/.test(t)), 'der Spieler erfährt es');
  assert.ok(g.run(300, () => gone(g)) >= 0, 'sie steigen ins Tal ab');
});

test('Zufriedene Gäste heben den Ruf; eine reiche Karte und die Kapelle helfen', () => {
  const g = hof({ res: { kaese: 9, bergkaese: 9, sirup: 9, milch: 9 } });
  withInn(g);
  const G = g.Sim.gaeste, rated = count(g, 'guest:rated'); G.setServe('bergkaese', true);
  const rep = G.reputation();
  const [a] = G.spawn(1, { arrived: true, goal: 'einkehr' });
  assert.ok(g.run(300, () => rated.n >= 1) >= 0);
  assert.ok(G.reputation() > rep);
  // karge Karte, keine Kapelle: derselbe Gast ist weniger angetan
  const k = boot(Object.assign({}, HOF, { buildings: HOF.buildings.slice(0, 1), res: { proviant: 500, kaese: 9 } }));
  withInn(k);
  const r2 = count(k, 'guest:rated'), [b] = k.Sim.gaeste.spawn(1, { arrived: true, goal: 'einkehr' });
  assert.ok(k.run(300, () => r2.n >= 1) >= 0);
  assert.ok(b.mood < a.mood, `${b.mood} < ${a.mood}`);
});

test('Ohne Wirt wird niemand bedient', () => {
  const g = hof({ res: { kaese: 9 } });
  const holz = g.put('holzfaeller', -36, -6);   // Sepp ist als Holzknecht gebunden, Vroni bleibt der Sennerei vorbehalten
  assert.ok(g.run(10, () => !!holz.worker) >= 0);
  const inn = g.put('wirtshaus', 14, 34);
  g.run(5); assert.equal(inn.worker, null);
  const G = g.Sim.gaeste, rated = count(g, 'guest:rated'), rep = G.reputation();
  assert.equal(G.beds().cap, 0, 'ohne Wirt auch keine Betten');
  G.spawn(1, { arrived: true, goal: 'einkehr' });
  assert.ok(g.run(200, () => rated.n > 0) >= 0);
  assert.equal(g.S().res.kaese, 9); assert.equal(g.S().res.taler, 0);
  assert.ok(G.reputation() < rep);
});

test('Übernachtung: wer spät kommt, nimmt ein Bett, zahlt dafür und geht am Morgen', () => {
  const g = hof({ clock: 16.5, res: { kaese: 20, sirup: 20 } });
  withInn(g);
  const G = g.Sim.gaeste, paid = count(g, 'guest:paid'), left = count(g, 'guest:left');
  assert.deepEqual(G.beds(), { cap: g.BUILDINGS.wirtshaus.beds, used: 0, free: g.BUILDINGS.wirtshaus.beds, rest: 0 });
  const [a] = G.spawn(1, { arrived: true, goal: 'einkehr' });
  assert.ok(g.run(200, () => !!a.bed) >= 0, 'er bucht ein Bett');
  assert.equal(G.beds().used, 1);
  assert.ok(paid.args.some(p => p[2] === 'bett' && p[1] === g.BALANCE.gaeste.bedPrice), 'und zahlt dafür');
  assert.equal(a.paid, g.S().res.taler);
  assert.ok(g.run(300, () => a.state === 'sleep') >= 0, 'am Abend legt er sich schlafen');
  assert.ok(a.asleep); assert.equal(g.Sim.stat('guests.nights'), 1);
  assert.ok(g.run(400, () => !g.Sim.isNight()) >= 0);
  assert.equal(a.state, 'sleep', 'er schläft die Nacht durch');
  assert.ok(g.run(200, () => a.state === 'walk') >= 0, 'am Morgen bricht er auf');
  assert.ok(g.S().clock >= g.BALANCE.gaeste.wakeFrom && g.S().clock < 9);
  assert.equal(G.beds().used, 0, 'das Bett ist wieder frei');
  assert.ok(g.run(300, () => left.n === 1) >= 0, 'und steigt ins Tal ab');
  assert.ok(gone(g));
});

test('Übernachtung: ohne freies Bett steigt der Gast wieder ab; das Matratzenlager schafft Platz', () => {
  const g = hof({ clock: 16.5, res: { kaese: 40, sirup: 40 } });
  withInn(g);
  const G = g.Sim.gaeste, nobed = count(g, 'guest:nobed'), cap = g.BUILDINGS.wirtshaus.beds, rep = G.reputation();
  const guests = [...G.spawn(3, { arrived: true, goal: 'einkehr' }), ...G.spawn(3, { arrived: true, goal: 'einkehr' })];
  assert.ok(g.run(400, () => guests.every(q => q.bed || q.rated)) >= 0);
  assert.equal(guests.filter(q => q.bed).length, cap);
  assert.equal(nobed.n, guests.length - cap);
  assert.equal(G.beds().free, 0);
  const out = guests.filter(q => !q.bed);
  assert.ok(out.every(q => q.state === 'walk' && q.then === 'exitS'), 'wer kein Bett bekommt, steigt ab');
  assert.ok(g.toasts.some(t => /kein Bett/.test(t)));
  assert.ok(g.S().res.taler >= cap * g.BALANCE.gaeste.bedPrice);
  // Matratzenlager: mehr Betten
  g.put('lager_gaeste', 30, 40);
  assert.equal(G.beds().cap, cap + g.BUILDINGS.lager_gaeste.beds);
  const more = G.spawn(2, { arrived: true, goal: 'einkehr' });
  assert.ok(g.run(300, () => more.every(q => q.bed)) >= 0, 'jetzt finden auch sie ein Bett');
  assert.ok(more.every(q => g.Sim.getB(q.bed).type === 'lager_gaeste'));
  assert.ok(rep !== G.reputation());
});

test('Gipfel: Bergsteiger buchen ein Bett, steigen zum Hausberg, kommen zurück und bleiben über Nacht', () => {
  const g = hof({ clock: 9, res: { kaese: 20, sirup: 20 } });
  withInn(g);
  const G = g.Sim.gaeste, left = count(g, 'guest:left');
  const [a] = G.spawn(1, { arrived: true, goal: 'gipfel' });
  assert.ok(g.run(300, () => a.state === 'away') >= 0, 'er verlässt die Alm Richtung Hausberg');
  assert.ok(a.z < -55, `am Nordrand (z=${a.z.toFixed(0)})`);
  assert.ok(a.bed, 'das Bett ist reserviert');
  assert.ok(g.run(300, () => a.state === 'walk' && a.summited) >= 0, 'er kommt zurück');
  assert.ok(g.run(300, () => a.state === 'eat') >= 0, 'und kehrt noch einmal ein');
  assert.ok(g.run(500, () => a.state === 'sleep') >= 0, 'dann übernachtet er');
  assert.ok(g.run(900, () => left.n === 1) >= 0, 'und steigt am nächsten Morgen ab');
  assert.equal(g.S().day, 2);
  assert.ok(a.paid >= g.BALANCE.gaeste.bedPrice + G.price('kaese'));
  // ohne Bett kein Gipfel
  const h = hof({ clock: 9, res: { kaese: 20 } }); withInn(h);
  h.BUILDINGS.wirtshaus.beds = 0;
  const [b] = h.Sim.gaeste.spawn(1, { arrived: true, goal: 'gipfel' });
  assert.ok(h.run(300, () => b.rated) >= 0);
  assert.equal(b.then, 'exitS'); assert.ok(!b.summited);
});

test('Ruf beeinflusst den Zustrom', () => {
  const day = rep => {
    const g = hof({ mode: 'endless', clock: 7, res: { kaese: 99, sirup: 99 } });
    withInn(g); g.Sim.gaeste.setReputation(rep);
    const added = count(g, 'guest:add'), r = g.S().clock < 8 ? 0 : g.Sim.gaeste.rate();
    g.run(60, () => g.S().clock >= 9); const rate = g.Sim.gaeste.rate();
    g.run(600, () => g.S().clock >= 17);
    return { n: added.n, rate, r };
  };
  const low = day(5), high = day(95);
  assert.ok(high.rate > low.rate * 2, `${high.rate} > 2 × ${low.rate}`);
  assert.ok(high.n > low.n, `bei gutem Ruf kommen mehr Wanderer: ${high.n} > ${low.n}`);
  assert.ok(low.n >= 1, 'auch bei schlechtem Ruf verirrt sich jemand herauf');
});

test('Wanderer sind keine Bewohner und essen nicht aus der Vorratskammer mit', () => {
  const play = guests => {
    const g = hof({ res: { kaese: 6, milch: 6 } });
    withInn(g);
    for (const k of ['kaese', 'milch', 'bergkaese', 'sirup']) g.Sim.gaeste.setServe(k, false);
    if (guests) g.Sim.gaeste.spawn(3, { arrived: true, goal: 'einkehr' });
    const pop = g.S().agents.length, cap = g.Sim.housing().cap;
    g.run(100);
    assert.equal(g.S().agents.length, pop); assert.equal(g.Sim.housing().cap, cap);
    return g;
  };
  const a = play(false), b = play(true);
  assert.ok(b.Sim.stat('guests.hungry') > 0, 'die Gäste waren da (und bekamen nichts)');
  assert.ok(a.S().res.proviant < 500, 'die Bewohner haben gegessen');
  assert.deepEqual(b.S().res, a.S().res, 'mit Gästen ist genau so viel im Vorrat wie ohne');
  assert.equal(b.S().sat, a.S().sat);
});

test('Gewitter: wer oben ist, sucht Schutz im Gasthaus', () => {
  const g = hof({ res: { kaese: 20, sirup: 20 } });
  withInn(g);
  const G = g.Sim.gaeste, guests = G.spawn(2, { arrived: true, goal: 'einkehr' });
  g.run(1);
  g.Sim.setWeather('storm', 40, 'clear');
  g.run(2);
  assert.ok(guests.every(q => q.inside), 'beide sind im Haus');
  assert.match(guests[0].status, /Schutz/);
  const state = guests.map(q => q.state);
  g.run(20);
  assert.deepEqual(guests.map(q => q.state), state, 'drinnen wartet man ab');
  assert.ok(g.run(100, () => g.S().weather.type !== 'storm') >= 0);
  g.run(2);
  assert.ok(guests.every(q => !q.inside), 'danach kommen sie wieder heraus');
  assert.ok(g.run(400, () => gone(g)) >= 0);
});

test('Unglück auf der Alm (Brand, Feinde, Seuche) verdirbt den Gästen die Stimmung', () => {
  for (const make of [S => { S.buildings[0].fire = 1; }, S => { S.foes = [{ id: 999, kind: 'wolf', x: 0, z: 0, hp: 1 }]; }, S => { S.agents[0].sick = 30; }]) {
    const g = hof({ res: { kaese: 20, sirup: 20 } });
    withInn(g);
    const [a] = g.Sim.gaeste.spawn(1, { arrived: true, goal: 'einkehr' });
    g.run(3); const before = a.mood;
    make(g.S()); g.run(4);
    assert.ok(a.mood < before, `${a.mood} < ${before}`);
  }
});

test('Abriss des Gasthauses mit Gästen darin räumt sauber auf', () => {
  const g = hof({ clock: 16.5, res: { kaese: 40, sirup: 40 } });
  const inn = withInn(g), wirt = g.Sim.getA(inn.worker);
  const G = g.Sim.gaeste, left = count(g, 'guest:left');
  const sleeper = G.spawn(1, { arrived: true, goal: 'einkehr' })[0];
  assert.ok(g.run(600, () => sleeper.state === 'sleep') >= 0);
  const up = G.spawn(2, { goal: 'einkehr' }), sitting = G.spawn(2, { arrived: true, goal: 'einkehr' });
  g.run(5);
  const all = [sleeper, ...up, ...sitting];
  assert.equal(g.Sim.demolish(inn.id), true);
  assert.equal(wirt.job, null, 'der Wirt ist wieder frei');
  for (const q of all) { assert.equal(q.inn, null); assert.equal(q.bed, null); assert.equal(q.seat, null); assert.ok(!q.asleep && !q.inside); assert.equal(q.then, 'exitS', q.status); }
  assert.deepEqual(G.beds(), { cap: 0, used: 0, free: 0, rest: 0 });
  assert.ok(g.run(600, () => left.n === all.length) >= 0, 'alle steigen ab');
  assert.ok(gone(g));
  g.run(60);   // der Wirt plant danach ohne Fehler weiter
});

test('Abriss: mit einem zweiten Gasthaus ziehen die Gäste um; Abriss des Matratzenlagers weckt die Schläfer', () => {
  const g = hof({ clock: 10, res: { kaese: 40, sirup: 40 }, agents: HOF.agents.concat([{ name: 'Hias', look: 'knecht', x: 2, z: 8 }]) });
  const a = g.put('wirtshaus', 14, 34), b = g.put('wirtshaus', -30, 40);
  assert.ok(g.run(40, () => a.worker && b.worker) >= 0);
  const G = g.Sim.gaeste, q = G.spawn(1, { arrived: true, goal: 'einkehr' })[0], first = g.Sim.getB(q.inn), other = first === a ? b : a;
  assert.equal(g.Sim.demolish(first.id), true);
  assert.equal(q.inn, other.id, 'er geht ins andere Gasthaus');
  assert.ok(g.run(300, () => q.state === 'eat') >= 0);
  // Matratzenlager
  const h = hof({ clock: 16.5, res: { kaese: 40, sirup: 40 } });
  withInn(h); h.BUILDINGS.wirtshaus.beds = 0;
  const lager = h.put('lager_gaeste', 30, 40), s = h.Sim.gaeste.spawn(1, { arrived: true, goal: 'einkehr' })[0];
  assert.ok(h.run(600, () => s.state === 'sleep') >= 0);
  assert.equal(s.bed, lager.id);
  assert.equal(h.Sim.demolish(lager.id), true);
  assert.equal(s.bed, null); assert.ok(!s.asleep); assert.equal(s.then, 'exitS');
  assert.equal(h.Sim.gaeste.beds().cap, 0);
});

test('Speichern/Laden mit Gästen unterwegs', () => {
  const g = hof({ clock: 15, res: { kaese: 40, sirup: 40 } });
  withInn(g);
  const G = g.Sim.gaeste;
  G.setServe('sirup', false); G.setReputation(61);
  G.spawn(2, { goal: 'einkehr' }); G.spawn(1, { arrived: true, goal: 'gipfel' }); G.spawn(1, { arrived: true, goal: 'einkehr' });
  g.run(25);
  const json = g.Sim.serialize(), before = JSON.parse(json);
  assert.equal(before.guests.length, 4);
  g.Sim.load(json);
  const S = g.S();
  // (andere Module dürfen beim Laden z. B. Wege neu berechnen lassen – verglichen wird der Zustand dieses Moduls)
  const after = JSON.parse(g.Sim.serialize());
  assert.deepEqual(after.guests, before.guests, 'die Gäste überstehen das Laden unverändert'); assert.deepEqual(after.inn, before.inn);
  assert.equal(S.guests.length, 4); assert.equal(G.reputation(), 61); assert.equal(G.serves('sirup'), false);
  const left = count(g, 'guest:left'), taler = S.res.taler;
  assert.ok(g.run(250, () => S.guests.every(q => q.meals > 0 || q.rated)) >= 0, 'nach dem Laden werden alle bewirtet');
  assert.ok(S.res.taler > taler);
  assert.equal(S.res.sirup, 40, 'die Sperre gilt weiter');
  assert.ok(g.run(1500, () => left.n === 4) >= 0, 'und alle gehen irgendwann wieder (' + S.guests.map(q => q.state + ':' + q.status).join(' | ') + ')');
});

test('Alte Spielstände ohne Gäste-Felder werden ergänzt', () => {
  const g = hof({});
  const old = JSON.parse(g.Sim.serialize()); delete old.guests; delete old.inn;
  g.Sim.load(old);
  assert.deepEqual(g.S().guests, []);
  assert.equal(g.Sim.gaeste.reputation(), g.BALANCE.gaeste.repStart);
  assert.equal(g.Sim.gaeste.serves('bergkaese'), false);
  g.Sim.load(g.Sim.serialize()); g.run(5);
});

test('Tageseinnahmen: heute und gestern werden getrennt geführt', () => {
  const g = hof({ clock: 10, res: { kaese: 40, sirup: 40 } });
  withInn(g);
  const G = g.Sim.gaeste, paid = count(g, 'guest:paid');
  G.spawn(1, { arrived: true, goal: 'einkehr' });
  assert.ok(g.run(100, () => paid.n > 0) >= 0);
  const today = G.income().today; assert.ok(today > 0);
  const day = g.S().day; assert.ok(g.run(1500, () => g.S().day > day) >= 0); g.run(1);
  assert.deepEqual(G.income(), { today: 0, yesterday: today, total: today });
});

// Die echte Fensterfunktion aus der Oberfläche (Grafik und Ton als Attrappe): Text des Infofensters eines Hauses ohne Markup
function fenster(g) {
  const UI = { ext: { info: {}, act: {}, sel: {} }, bar: v => `[${Math.round(v)}]`, ic: () => '', seite: () => '', floater() {} };
  const P = new Proxy(function () {}, { get: (t, k) => k === 'push' ? () => {} : P, apply: () => P });
  new Function('Sim', 'Bus', 'BUILDINGS', 'BALANCE', 'RES', 'SEASONS', 'UI', 'Models', 'Gfx', 'Sound', 'THREE', 'esc', readFileSync(new URL('../../src/68_gaeste_view.js', import.meta.url), 'utf8'))(
    g.Sim, g.Bus, g.BUILDINGS, g.BALANCE, g.RES, g.SEASONS, UI, { B: {}, LOOKS: {} }, P, P, P, x => x);
  return b => UI.ext.info[b.type](b, g.S()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

// Zwei Gasthäuser mit Wirt, Gäste nur am ersten (Issue #13: beide Fenster zeigten dieselben, almweiten Zahlen)
function zweiHaeuser() {
  const g = hof({ mode: 'endless', clock: 14, knechte: 4, res: { kaese: 60, sirup: 60 },
    buildings: HOF.buildings.concat([{ type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'wohnhuette', x: -22, z: -22, rot: 0 }]) });
  const A = g.put('wirtshaus', 14, 34), B = g.put('wirtshaus', -20, 30);
  g.Sim.gaeste.enable(false);   // kein zufälliger Zustrom: nur die eine Gruppe
  assert.ok(g.run(300, () => !!A.worker && !!B.worker) >= 0, 'beide Gasthäuser bekommen einen Wirt');
  const per = { [A.id]: 0, [B.id]: 0 };
  g.Bus.on('guest:paid', (q, n) => { per[q.inn] += n; });
  g.Sim.gaeste.spawn(3, { goal: 'einkehr', arrived: true });
  assert.ok(g.S().guests.every(q => q.inn === A.id), 'die Gruppe sitzt geschlossen im ersten Haus');
  assert.ok(g.run(900, () => g.S().guests.filter(q => q.bed).length === 3) >= 0, 'alle drei nehmen am Abend ein Bett');
  return { g, A, B, per };
}

test('Mehrere Gasthäuser: Betten und Einnahmen werden je Haus geführt, die Summe der Alm bleibt', () => {
  const { g, A, B, per } = zweiHaeuser(), G = g.Sim.gaeste, S = g.S();
  assert.ok(S.guests.every(q => q.bed === A.id), 'sie schlafen im ersten Haus');
  assert.deepEqual([G.beds(A).used, G.beds(B).used, G.beds().used], [3, 0, 3]);
  assert.equal(G.beds(A).cap, g.Sim.prop(A, 'beds')); assert.equal(G.beds().cap, G.beds(A).cap + G.beds(B).cap);
  assert.ok(per[A.id] > 0);
  assert.equal(G.income(A).today, per[A.id]); assert.equal(G.income(B).today, 0);
  assert.equal(G.income().today, per[A.id] + per[B.id], 'die Kasse der Alm ist die Summe der Häuser');
  assert.equal(G.income().today, S.res.taler);
  // Speichern/Laden behält die Kasse je Haus, der Tageswechsel schiebt sie nach „gestern“
  const today = G.income(A).today, h = boot(); h.Sim.load(g.Sim.serialize());
  const A2 = h.Sim.getB(A.id), B2 = h.Sim.getB(B.id), day = h.S().day;
  assert.equal(h.Sim.gaeste.income(A2).today, today);
  assert.ok(h.run(1500, () => h.S().day > day) >= 0); h.run(1);
  assert.equal(h.Sim.gaeste.income(A2).yesterday, today); assert.equal(h.Sim.gaeste.income(B2).yesterday, 0);
  assert.equal(h.Sim.gaeste.income().yesterday, today);
  // Alter Spielstand ohne Kasse am Haus: lädt, zeigt je Haus 0 und rechnet ab dann mit
  const old = JSON.parse(g.Sim.serialize()); for (const b of old.buildings) delete b.kasse;
  const k = boot(); k.Sim.load(JSON.stringify(old));
  assert.deepEqual(k.Sim.gaeste.income(k.Sim.getB(A.id)), { today: 0, yesterday: 0 });
  assert.equal(k.Sim.gaeste.income().today, today);
});

test('Mehrere Gasthäuser: das Infofenster zeigt die Zahlen des eigenen Hauses', () => {
  const { g, A, B } = zweiHaeuser(), G = g.Sim.gaeste, text = fenster(g);
  const a = text(A), b = text(B), cap = g.Sim.prop(A, 'beds'), sum = G.income().today;
  assert.match(a, new RegExp(`Betten belegt 3 / ${cap} auf der ganzen Alm 3 / ${2 * cap} `));
  assert.match(b, new RegExp(`Betten belegt 0 / ${cap} auf der ganzen Alm 3 / ${2 * cap} `));
  assert.match(a, new RegExp(`Heute eingenommen ${sum} gestern 0 Zustrom`), 'alles kam im ersten Haus herein – keine Summenzeile nötig');
  assert.match(b, new RegExp(`Heute eingenommen 0 gestern 0 auf der ganzen Alm ${sum} · gestern 0 `));
});

test('Gasthaus ohne Wirt: das Fenster nennt es geschlossen und widerspricht der Summe der Alm nicht', () => {
  // ein einzelnes Haus, für das kein Wirt frei ist: keine „0 / 4“ über „auf der ganzen Alm 0 / 0“
  const g = hof({ clock: 16.5, res: { kaese: 40, sirup: 40 } }), G = g.Sim.gaeste, text = fenster(g);
  const holz = g.put('holzfaeller', -36, -6);   // Sepp ist als Holzknecht gebunden, Vroni bleibt der Sennerei vorbehalten
  assert.ok(g.run(10, () => !!holz.worker) >= 0);
  const A = g.put('wirtshaus', 14, 34), cap = g.Sim.prop(A, 'beds'); g.run(5);
  assert.equal(A.worker, null);
  assert.deepEqual(G.beds(A), { cap: 0, used: 0, free: 0, zu: true }, 'das Haus zählt wie in der Summe mit 0 Betten');
  assert.deepEqual(G.beds(), { cap: 0, used: 0, free: 0, rest: 0 }, 'die Summe der Alm bleibt, wie sie war');
  assert.match(text(A), /Betten geschlossen Kein Wirt im Haus – ohne ihn werden keine Betten vergeben Ruf der Alm/);
  assert.doesNotMatch(text(A), /Betten belegt|auf der ganzen Alm/);
  // auch das Matratzenlager dazu vergibt nichts, solange kein Gasthaus offen ist
  const L = g.put('lager_gaeste', 30, 40), lcap = g.Sim.prop(L, 'beds');
  assert.deepEqual(G.beds(L), { cap: 0, used: 0, free: 0, zu: true });
  assert.doesNotMatch(text(A), /auf der ganzen Alm/);
  assert.match(text(L), new RegExp(`Schlafplätze belegt 0 / ${lcap} Ohne Berggasthaus mit Wirt bleibt das Lager leer`));
  // mit Wirt: offen, die Alm-Zeile zählt das Lager mit
  g.Sim.demolish(holz.id);
  assert.ok(g.run(60, () => !!A.worker && G.open(A)) >= 0, 'der frei gewordene Knecht wird Wirt');
  assert.deepEqual(G.beds(A), { cap, used: 0, free: cap, zu: false });
  assert.match(text(A), new RegExp(`Betten belegt 0 / ${cap} auf der ganzen Alm 0 / ${cap + lcap} `));
  // Gäste liegen schon im Bett, dann fällt der Wirt weg: die belegten Betten bleiben sichtbar, kein „2 / 0“
  const gs = G.spawn(2, { arrived: true, goal: 'einkehr' });
  assert.ok(g.run(400, () => gs.every(q => q.bed === A.id)) >= 0, 'beide buchen im Gasthaus');
  assert.match(text(A), new RegExp(`Betten belegt 2 / ${cap} auf der ganzen Alm 2 / ${cap + lcap} `));
  const wirt = A.worker; A.worker = null;
  assert.deepEqual(G.beds(A), { cap: 0, used: 2, free: 0, zu: true }); assert.deepEqual(G.beds(), { cap: 0, used: 2, free: 0, rest: 2 });
  assert.match(text(A), /Betten noch 2 belegt · geschlossen Kein Wirt im Haus/);
  assert.doesNotMatch(text(A), /auf der ganzen Alm \d+ \/ /);
  A.worker = wirt;
  // zwei Häuser, das zweite ohne Wirt: nur das offene zählt, das geschlossene verweist auf die Betten der Alm
  const B = g.put('wirtshaus', -20, 30); g.run(2);
  assert.equal(B.worker, null);
  assert.match(text(A), new RegExp(`Betten belegt 2 / ${cap} auf der ganzen Alm 2 / ${cap + lcap} `));
  assert.match(text(B), new RegExp(`Betten geschlossen Kein Wirt im Haus – ohne ihn werden keine Betten vergeben auf der ganzen Alm 2 / ${cap + lcap} `));
});

test('Gasthaus ohne Wirt: sind alle Häuser zu, steht in der Alm-Zeile kein „3 / 0“', () => {
  const { g, A, B } = zweiHaeuser(), G = g.Sim.gaeste, text = fenster(g);
  A.worker = null; B.worker = null;   // beide Wirte fort: die drei Gäste in A behalten ihr Bett
  assert.deepEqual(G.beds(), { cap: 0, used: 3, free: 0, rest: 3 }); assert.deepEqual(G.beds(B), { cap: 0, used: 0, free: 0, zu: true });
  assert.match(text(B), /Betten geschlossen Kein Wirt im Haus – ohne ihn werden keine Betten vergeben Alm: kein Haus offen noch 3 belegt Ruf der Alm/);
  assert.match(text(A), /Betten noch 3 belegt · geschlossen Kein Wirt im Haus – ohne ihn werden keine Betten vergeben Ruf der Alm/, 'im Haus mit den Gästen sagt es schon die eigene Zeile');
  for (const b of [A, B]) assert.doesNotMatch(text(b), /\d+ \/ 0\b/);
});

test('Gasthaus ohne Wirt: belegte Betten eines geschlossenen Hauses zählen nicht gegen die Betten der offenen – kein „7 / 4“', () => {
  const { g, A, B } = zweiHaeuser(), G = g.Sim.gaeste, S = g.S(), text = fenster(g), cap = g.Sim.prop(B, 'beds');
  g.Sim.setStaff(A.id, 0);   // die Stelle in A wird gestrichen: geschlossen, die drei Gäste behalten ihr Bett
  assert.ok(g.run(60, () => !G.open(A)) >= 0); assert.ok(G.open(B));
  assert.deepEqual(G.beds(), { cap, used: 3, free: cap, rest: 3 }, 'alle Betten von B sind noch frei; rest = belegt in geschlossenen Häusern');
  assert.match(text(B), new RegExp(`Betten belegt 0 / ${cap} in geschlossenen Häusern noch 3 belegt Ruf der Alm`), 'die Alm-Zeile wäre „0 / 4“ wie das Haus selbst: nur der Rest steht da');
  assert.match(text(A), new RegExp(`Betten noch 3 belegt · geschlossen Kein Wirt im Haus – ohne ihn werden keine Betten vergeben auf der ganzen Alm 0 / ${cap} Ruf der Alm`), 'die eigenen drei nennt schon die Zeile des Hauses');
  // B füllt sich: vier Neue buchen dort – die Alm zeigt „4 / 4“, nicht „7 / 4“
  const neu = G.spawn(cap + 1, { arrived: true, goal: 'einkehr' });
  assert.ok(neu.every(q => q.inn === B.id), 'Neue gehen ins offene Haus');
  assert.ok(g.run(900, () => neu.every(q => q.bed || q.then === 'exitS')) >= 0, 'jeder hat gebucht oder steigt ab');
  assert.equal(neu.filter(q => q.bed === B.id).length, cap, 'vier bekommen ein Bett, der fünfte keines – die Betten von A werden nicht vergeben');
  assert.deepEqual(G.beds(), { cap, used: cap + 3, free: 0, rest: 3 });
  assert.match(text(B), new RegExp(`Betten belegt ${cap} / ${cap} in geschlossenen Häusern noch 3 belegt Ruf der Alm`));
  assert.match(text(A), new RegExp(`Betten noch 3 belegt · geschlossen Kein Wirt im Haus – ohne ihn werden keine Betten vergeben auf der ganzen Alm ${cap} / ${cap} Ruf der Alm`));
  for (const b of [A, B]) assert.doesNotMatch(text(b), new RegExp(`${cap + 3} / ${cap}\\b`));
  assert.equal(S.guests.filter(q => q.bed).length, G.beds().used);
});

test('Sommerfrischler frühstücken im Haus, in dem ihr Bett steht – nicht im leersten Gasthaus der Alm', () => {
  const g = hof({ mode: 'endless', clock: 10, knechte: 4, res: { kaese: 90, sirup: 90 },
    buildings: HOF.buildings.concat([{ type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'wohnhuette', x: -22, z: -22, rot: 0 }]) });
  const G = g.Sim.gaeste, S = g.S(), A = g.put('wirtshaus', 14, 34), B = g.put('wirtshaus', -20, 30);
  G.enable(false);
  assert.ok(g.run(300, () => G.open(A) && G.open(B)) >= 0, 'beide Gasthäuser haben einen Wirt');
  const l = G.spawn(2, { stay: 3, arrived: true });
  assert.ok(l.every(q => q.inn === A.id));
  assert.ok(g.run(200, () => l.every(q => q.bed === A.id)) >= 0, 'sie nehmen ein Zimmer im eigenen Haus');
  let morgen = 0; g.Bus.on('guest:morning', () => morgen++);
  assert.ok(g.run(1500, () => morgen === 2) >= 0, 'der erste Morgen');
  assert.ok(l.every(q => q.bed === A.id && q.inn === A.id && q.then === 'inn'), 'zum Frühstück ins Haus mit dem Bett (B wäre leerer)');
  assert.ok(g.run(300, () => l.every(q => q.state === 'rest' && q.evening)) >= 0, 'danach sitzen sie dort auf der Terrasse');
  assert.ok(l.every(q => q.inn === A.id)); assert.equal(G.guestsAt(B.id).length, 0);
  assert.equal(G.income(B).today, 0, 'Bett und Frühstück stehen in der Kasse von A'); assert.equal(G.income(A).today, G.income().today);
  // hat das Haus mit dem Bett am Morgen keinen Wirt mehr, gibt es das Frühstück im anderen
  g.Sim.setStaff(A.id, 0);
  assert.ok(g.run(1500, () => morgen === 4) >= 0, 'der zweite Morgen');
  assert.ok(!G.open(A)); assert.ok(l.every(q => q.inn === B.id), 'ohne Wirt im eigenen Haus: Frühstück im offenen');
});

test('Bettenvergabe: Gäste schlafen im eigenen Gasthaus, erst wenn es voll ist woanders – vergeben wird gleich viel', () => {
  const g = hof({ mode: 'endless', clock: 14, knechte: 4, res: { kaese: 90, sirup: 90 },
    buildings: HOF.buildings.concat([{ type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'wohnhuette', x: -22, z: -22, rot: 0 }]) });
  const G = g.Sim.gaeste, S = g.S(), A = g.put('wirtshaus', 14, 34), B = g.put('wirtshaus', -20, 30), cap = g.Sim.prop(A, 'beds');
  G.enable(false);
  const LB = g.Sim.addAnnex(B.id, 'lager_gaeste'); assert.ok(LB, 'Matratzenlager unterm Dach des zweiten Hauses');
  assert.ok(g.run(300, () => G.open(A) && G.open(B) && LB.prog >= 1) >= 0, 'beide Häuser haben einen Wirt, das Lager ist fertig');
  const lcap = g.Sim.prop(LB, 'beds'), nobed = count(g, 'guest:nobed'), used = () => [A, B, LB].map(b => G.beds(b).used);
  assert.deepEqual([A, B, LB].map(b => G.beds(b).cap), [cap, cap, lcap]);
  S.clock = 16; S.frozenClock = true;   // später Nachmittag: Wer gegessen hat, nimmt ein Bett – und die Nacht bricht nicht herein
  // n Gäste an ein bestimmtes Haus setzen (das andere ist für den Augenblick der Ankunft nicht nutzbar) und warten, bis jeder sein Bett hat oder absteigt
  const an = (haus, n) => {
    const o = haus === A ? B : A; o.prog = 0.5; const gs = G.spawn(n, { arrived: true, goal: 'einkehr' }); o.prog = 1;
    assert.ok(gs.every(q => q.inn === haus.id));
    assert.ok(g.run(400, () => gs.every(q => q.bed || q.then === 'exitS')) >= 0, 'alle haben gebucht oder steigen ab');
    return gs;
  };
  an(A, 2); const b6 = an(B, 6);
  assert.deepEqual(used(), [2, cap, 6 - cap], 'jeder im eigenen Haus, die Überzähligen im Lager unter demselben Dach – nicht im ersten Haus der Baureihenfolge');
  assert.ok(b6.every(q => q.bed === B.id || q.bed === LB.id));
  an(A, 3);
  assert.deepEqual(used(), [cap, cap, 6 - cap + 5 - cap], 'ist das eigene Haus voll, geht es ins nächste freie Bett der Alm');
  an(A, 4);
  assert.deepEqual(used(), [cap, cap, lcap]); assert.deepEqual(G.beds(), { cap: 2 * cap + lcap, used: 2 * cap + lcap, free: 0, rest: 0 });
  assert.equal(nobed.n, 15 - (2 * cap + lcap), 'kein Bett bleibt leer, solange jemand eines sucht: abgewiesen wird erst, wenn die Alm voll ist');
  // Bettgeld: das Lager unterm Dach von B bucht in die Kasse von B; Häuser zusammen = Alm
  assert.equal(G.income(A).today + G.income(B).today, G.income().today); assert.equal(G.income().today, S.res.taler);
  assert.ok(G.income(B).today - G.income(A).today >= lcap * g.BALANCE.gaeste.bedPrice - 6 * 40, 'das Bettgeld des Lagers liegt bei B');
});

test('Gasthaus mit eingebautem Matratzenlager: das Fenster zählt die Betten unterm eigenen Dach mit (#19)', () => {
  const { g, A, B } = zweiHaeuser(), G = g.Sim.gaeste, S = g.S(), text = fenster(g), cap = g.Sim.prop(A, 'beds');
  const L = g.Sim.addAnnex(A.id, 'lager_gaeste'); assert.ok(L);
  assert.doesNotMatch(text(A), /eingebauten Matratzenlager/, 'solange gebaut wird, gibt es dort keine Betten');
  L.prog = 1; const lcap = g.Sim.prop(L, 'beds'), alle = 2 * cap + lcap;
  S.guests[0].bed = L.id;   // einer der drei liegt im Lager
  assert.match(text(A), new RegExp(`Betten belegt 2 / ${cap} dazu im eingebauten Matratzenlager 1 / ${lcap} auf der ganzen Alm 3 / ${alle} `));
  assert.match(text(B), new RegExp(`Betten belegt 0 / ${cap} auf der ganzen Alm 3 / ${alle} `)); assert.doesNotMatch(text(B), /eingebauten/, 'das Lager gehört zum anderen Haus');
  // A ohne Wirt, B offen: das Lager vergibt weiter Betten, nur die des Hauses sind zu
  const wA = A.worker, wB = B.worker; A.worker = null;
  assert.match(text(A), new RegExp(`Betten noch 2 belegt · geschlossen .* dazu im eingebauten Matratzenlager 1 / ${lcap} auf der ganzen Alm 1 / ${cap + lcap} Ruf der Alm`));
  // alle Häuser zu: beide Zeilen des Hauses nennen zusammen alle drei – keine Alm-Zeile, kein „1 / 0“
  B.worker = null;
  assert.match(text(A), /Betten noch 2 belegt · geschlossen .* dazu im eingebauten Matratzenlager noch 1 belegt Ruf der Alm/);
  assert.match(text(B), /Alm: kein Haus offen noch 3 belegt/); assert.doesNotMatch(text(A), /\d+ \/ 0\b/);
  // das Lager allein ist nicht nutzbar: sein Gast steht in der eigenen Zeile, nicht noch einmal unter „in geschlossenen Häusern“
  A.worker = wA; B.worker = wB; L.prog = 0.5;
  assert.match(text(A), new RegExp(`Betten belegt 2 / ${cap} dazu im eingebauten Matratzenlager noch 1 belegt auf der ganzen Alm 2 / ${2 * cap} Ruf der Alm`));
  assert.match(text(B), /in geschlossenen Häusern noch 1 belegt/);
});

test('Matratzenlager ohne offenes Gasthaus: „bleibt leer“ steht nur da, wenn niemand mehr darin liegt (#21)', () => {
  const { g, A, B } = zweiHaeuser(), S = g.S(), text = fenster(g), L = g.put('lager_gaeste', 30, 40), E = g.Sim.addAnnex(A.id, 'lager_gaeste'); E.prog = 1;
  const offen = /Kein Berggasthaus|Ohne Berggasthaus/;
  S.guests[0].bed = L.id; S.guests[1].bed = E.id; S.guests[2].bed = E.id;
  for (const b of [L, E]) assert.doesNotMatch(text(b), offen, 'mit Wirt kein Hinweis');
  A.worker = B.worker = null;   // beide Wirte fort: gebuchte Plätze bleiben belegt – frei stehend wie eingebaut
  for (const [b, n] of [[L, 1], [E, 2]]) {
    assert.match(text(b), new RegExp(`Schlafplätze belegt ${n} / ${g.Sim.prop(b, 'beds')} Kein Berggasthaus mit Wirt – es kommen keine neuen Gäste, noch ${n} belegt\\. `));
    assert.doesNotMatch(text(b) + g.Sim.prop(b, 'desc'), /leer/);
  }
  for (const q of S.guests) q.bed = 0;
  for (const b of [L, E]) assert.match(text(b), /Schlafplätze belegt 0 \/ \d+ Ohne Berggasthaus mit Wirt bleibt das Lager leer\./);
});

test('Feste: Eintritt steht als „davon Feste u. a.“ unter der Alm-Zeile – Häuser + Sonstiges = Alm, auch nach Laden und Abriss', () => {
  const { g, A, B } = zweiHaeuser(), G = g.Sim.gaeste, S = g.S(), text = fenster(g);
  const haus = G.income(A).today, summe = h => h.S().buildings.reduce((n, b) => n + h.Sim.gaeste.income(b).today, 0) + h.Sim.gaeste.sonstiges().today;
  assert.deepEqual(G.sonstiges(), { today: 0, yesterday: 0 }); assert.doesNotMatch(text(A) + text(B), /Feste u\. a\./);
  g.put('tanzboden', -10, 14);
  assert.ok(g.Sim.gaudi.start('tanz', { gaeste: 5 }), 'ein Tanzabend mit fünf Talgästen');
  const fest = g.Sim.stat('earned.fest'); assert.ok(fest > 0, 'sie zahlen Eintritt');
  assert.deepEqual([G.income(A).today, G.income(B).today, G.income().today], [haus, 0, haus + fest], 'der Eintritt geht an kein Haus');
  assert.deepEqual(G.sonstiges(), { today: fest, yesterday: 0 }); assert.equal(summe(g), G.income().today);
  assert.match(text(A), new RegExp(`Heute eingenommen ${haus} gestern 0 auf der ganzen Alm ${haus + fest} · gestern 0 davon Feste u. a. ${fest} · gestern 0 Zustrom`));
  assert.match(text(B), new RegExp(`Heute eingenommen 0 gestern 0 auf der ganzen Alm ${haus + fest} · gestern 0 davon Feste u. a. ${fest} · gestern 0 Zustrom`));
  // Speichern/Laden und Tageswechsel
  const save = g.Sim.serialize(), h = boot(); h.Sim.load(save);
  assert.deepEqual(h.Sim.gaeste.sonstiges(), { today: fest, yesterday: 0 }); assert.equal(summe(h), haus + fest);
  // alte Spielstände: ohne „Sonstiges“ (Stand #16) und ganz ohne Hauskassen – der Rest der Alm-Kasse steht dann unter Sonstiges
  const o16 = JSON.parse(save); delete o16.inn.sonst;
  const k = boot(); k.Sim.load(JSON.stringify(o16));
  assert.deepEqual(k.Sim.gaeste.sonstiges(), { today: fest, yesterday: 0 }); assert.equal(summe(k), haus + fest);
  const alt = JSON.parse(save); delete alt.inn.sonst; for (const b of alt.buildings) delete b.kasse;
  const m = boot(); m.Sim.load(JSON.stringify(alt));
  assert.deepEqual(m.Sim.gaeste.sonstiges(), { today: haus + fest, yesterday: 0 }); assert.equal(summe(m), haus + fest);
  const day = k.S().day; assert.ok(k.run(1500, () => k.S().day > day) >= 0); k.run(1);
  const KG = k.Sim.gaeste, gestern = KG.sonstiges().yesterday;   // der Tanzabend lief weiter: zum Eintritt kam die Zeche
  assert.ok(gestern >= fest); assert.equal(KG.sonstiges().today, 0); assert.equal(KG.income().yesterday, KG.income(k.Sim.getB(A.id)).yesterday + KG.income(k.Sim.getB(B.id)).yesterday + gestern);
  assert.match(fenster(k)(k.Sim.getB(B.id)), new RegExp(`auf der ganzen Alm 0 · gestern ${KG.income().yesterday} davon Feste u. a. 0 · gestern ${gestern} Zustrom`));
  // Abriss: die Kasse des Hauses bleibt in der Summe der Alm und steht fortan unter Sonstiges
  g.Sim.demolish(A.id);
  assert.equal(G.income().today, haus + fest); assert.deepEqual(G.sonstiges(), { today: haus + fest, yesterday: 0 }); assert.equal(summe(g), haus + fest);
});

test('Titelbild: ein paar Wanderer beleben die Alm, ohne etwas zu verändern', () => {
  const g = boot();
  g.Sim.newGame(g.MISSIONS.menu);
  const res = JSON.stringify(g.S().res.taler), added = count(g, 'guest:add');
  let max = 0;
  g.run(400, () => { max = Math.max(max, g.S().guests.length); return false; });
  assert.ok(added.n >= 2, 'es laufen Wanderer');
  assert.ok(max <= g.BALANCE.gaeste.menuHikers + 1);
  assert.ok(added.args.every(a => a[0].cos));
  assert.equal(JSON.stringify(g.S().res.taler), res);
  assert.equal(g.Sim.stat('earned.gaeste'), 0);
  assert.equal(g.Sim.gaeste.reputation(), g.BALANCE.gaeste.repStart);
});

test('Tutorial bleibt unberührt: keine Wanderer, Gasthaus ist baubar angelegt', () => {
  const g = boot();
  g.run(120);
  assert.equal(g.S().guests.length, 0);
  assert.ok(g.BUILD_ORDER.includes('wirtshaus') && g.BUILD_ORDER.includes('lager_gaeste'));
  assert.ok(g.BUILDINGS.wirtshaus.cost && g.BUILDINGS.wirtshaus.desc && !g.BUILDINGS.wirtshaus.future);
  assert.equal(g.BUILDINGS.lager_gaeste.small, true);
});
