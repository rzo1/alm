// Kadaver-Modul: Leichname, Friedhof, Tierkadaver, Beute, Verwesung und ihre Folgen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';
const holzer = a => a.g === 'f' ? 'Holzfällerin' : 'Holzknecht';   // Berufsbezeichnung je nach Person

const start = extra => Object.assign({}, ALM, extra);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Endlosspiel ohne fremden Zufall (Überfälle, Katastrophen), damit nur die Folgen der Kadaver zählen
function endless(extra) {
  const g = boot(start(Object.assign({ mode: 'endless' }, extra)));
  g.Sim.events.random(false); g.S().kampf.next = 1e9;
  return g;
}
const events = (g, names) => { const ev = []; for (const n of names) g.Bus.on(n, (a, b, c) => ev.push([n, a, b, c])); return ev; };
const cleared = (g, id) => () => !g.Sim.kadaver.get(id);

test('Daten: Wolfsfell ist Ware mit Preis, der Zustand ist angelegt, im Titelbild passiert nichts', () => {
  const g = boot(ALM), S = g.S(), kd = g.Sim.kadaver;
  assert.ok(g.RES.fell && g.RES_ORDER.includes('fell') && g.BALANCE.prices.fell > 0);
  assert.equal(S.res.fell, 0); assert.deepEqual(S.corpses, []); assert.deepEqual(S.graves, []);
  assert.deepEqual(kd.list(), []); assert.deepEqual(kd.graves(), []); assert.equal(kd.malus(), 0);
  S.res.fell = 2; g.Sim.spawnTrader(); assert.ok(g.run(300, () => S.flags.traderArrived) >= 0);
  const t0 = S.res.taler; assert.equal(g.Sim.sell('fell', 2), 2); assert.ok(S.res.taler > t0);
  const m = boot(start({ mode: 'menu' }));
  assert.equal(m.Sim.kadaver.add('wolf', 0, 20), null); assert.equal(m.S().corpses.length, 0);
});

test('Tod eines Knechts: Leichnam bleibt liegen, Trauer, Begräbnis bei der Kapelle, Grab mit Namen, Abzug klingt ab', () => {
  const g = boot(ALM), S = g.S(), kd = g.Sim.kadaver;
  const ev = events(g, ['corpse:add', 'corpse:pickup', 'grave:add', 'corpse:cleared']);
  g.run(5);
  const a = S.agents.find(q => q.job && g.Sim.getB(q.job).type === 'holzfaeller'), sat0 = S.sat, n0 = S.agents.length;
  assert.ok(a, 'es gibt einen Holzknecht');
  const pos = { x: a.x, z: a.z };
  g.Sim.kampf.hurtAgent(a, 500, 'wolf');
  assert.equal(S.agents.length, n0 - 1);
  assert.equal(S.corpses.length, 1);
  const c = S.corpses[0];
  assert.equal(c.kind, 'mensch'); assert.equal(c.name, a.name); assert.equal(c.title, holzer(a));
  assert.ok(dist(c, pos) < 0.01, 'er liegt, wo er gefallen ist'); assert.ok(c.age < 0.01);
  assert.equal(kd.list()[0], c); assert.equal(kd.label(c), 'Leichnam von ' + a.name);
  g.run(0.2);
  assert.equal(kd.malus(), g.BALANCE.kadaver.sat.mensch);
  assert.ok(S.sat < sat0 - 5, `Zufriedenheit sinkt spürbar (${sat0.toFixed(1)} → ${S.sat.toFixed(1)})`);
  // jemand holt ihn
  assert.ok(g.run(60, () => c.by) >= 0, 'ein Bewohner ist eingeteilt');
  const carrier = g.Sim.getA(c.by);
  assert.equal(carrier.duty.k, 'kadaver');
  assert.ok(g.run(300, () => c.carried) >= 0, 'er wird aufgebahrt');
  assert.equal(carrier.carry, 'kadaver');
  assert.ok(g.run(400, () => S.graves.length === 1) >= 0, 'er wird begraben');
  const gr = S.graves[0], kap = S.buildings.find(b => b.type === 'kapelle');
  assert.equal(gr.name, a.name); assert.equal(gr.title, holzer(a)); assert.equal(gr.day, c.day);
  assert.equal(gr.text, `Hier ruht ${a.name}, ${holzer(a)}, † Tag ${c.day}`);
  assert.ok(dist(gr, kap) < 12, 'das Grab liegt neben der Kapelle'); assert.ok(dist(gr, kap) > 2.5);
  assert.equal(S.corpses.length, 0); assert.equal(kd.graves()[0], gr);
  assert.equal(carrier.duty, null); assert.equal(carrier.carry, null);
  assert.deepEqual(ev.map(e => e[0]), ['corpse:add', 'corpse:pickup', 'grave:add', 'corpse:cleared']);
  assert.equal(ev[3][2], 'grab'); assert.equal(ev[2][2], carrier);
  assert.ok(g.toasts.some(t => t.includes(a.name) && t.includes('beigesetzt')));
  // kurzer Trauerabzug, der abklingt
  const m1 = kd.malus();
  assert.ok(m1 > 0 && m1 < g.BALANCE.kadaver.sat.mensch, 'nach der Beerdigung bleibt ein kleinerer Abzug');
  g.run(60); assert.ok(kd.malus() < m1);
  g.run(400); assert.equal(kd.malus(), 0);
  // Gräber bleiben und werden nicht überbaut
  assert.equal(S.graves.length, 1);
  assert.equal(g.Sim.canPlace('wohnhuette', Math.round(gr.x), Math.round(gr.z), 0, { ignoreAlm: true }).ok, false);
});

test('Der Friedhof wächst reihenweise: jedes Grab bekommt seinen eigenen Platz', () => {
  const g = boot(ALM), S = g.S(), kd = g.Sim.kadaver, kap = S.buildings.find(b => b.type === 'kapelle');
  for (let i = 0; i < 9; i++) { const c = kd.add('mensch', 5 + i, 20, { name: 'Tote ' + i, title: 'Magd' }); assert.equal(kd.bury(c.id), true); }
  assert.equal(S.graves.length, 9); assert.equal(S.corpses.length, 0);
  for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) assert.ok(dist(S.graves[i], S.graves[j]) > 1.4, 'Gräber liegen nicht aufeinander');
  for (const gr of S.graves) { assert.ok(dist(gr, kap) < 16); assert.ok(!g.Sim.X.blocked(gr.x, gr.z)); }
  assert.ok(kd.malus() <= g.BALANCE.kadaver.sat.trauerMax, 'die Trauer ist gedeckelt');
});

test('Erlegter Wolf: Kadaver bleibt liegen, nach dem Wegräumen gibt es ein Fell', () => {
  const g = boot(ALM), S = g.S(), kd = g.Sim.kadaver, kf = g.Sim.kampf;
  const ev = events(g, ['loot', 'corpse:cleared']);
  const [f] = kf.spawn('wolf', 1, { x: 6, z: 24 });
  kf.hurtFoe(f, 999); g.run(0.2);
  assert.equal(S.foes.length, 0); assert.equal(S.corpses.length, 1);
  const c = S.corpses[0]; assert.equal(c.kind, 'wolf'); assert.equal(kd.label(c), 'Wolfskadaver');
  assert.equal(S.res.fell, 0, 'das Fell gibt es erst beim Wegräumen');
  assert.ok(g.run(400, cleared(g, c.id)) >= 0, 'der Kadaver wird weggeräumt');
  assert.equal(S.res.fell, 1); assert.equal(S.graves.length, 0);
  assert.equal(ev[0][0], 'loot'); assert.deepEqual(ev[0][2], [{ res: 'fell', n: 1 }]);
  assert.equal(ev[1][2], 'verscharrt');
  assert.ok(S.agents.every(a => !a.duty && a.carry !== 'kadaver'));
});

test('Toter Söldner: am Rand verscharrt, hinterlässt Beute; Gewehr und Munition nur manchmal', () => {
  const g = boot(ALM), S = g.S(), kd = g.Sim.kadaver, kf = g.Sim.kampf;
  const [f] = kf.spawn('soeldner', 1, { x: 4, z: 26 });
  kf.hurtFoe(f, 999); g.run(0.2);
  const c = S.corpses[0]; assert.equal(c.kind, 'feind'); assert.equal(c.sub, 'soeldner');
  const t0 = S.res.taler; let loot = null; g.Bus.on('loot', (q, l) => { loot = l; });
  assert.ok(g.run(400, cleared(g, c.id)) >= 0);
  assert.ok(S.res.taler >= t0 + g.BALANCE.kadaver.loot.soeldner.taler[0], 'Taler eingesammelt');
  assert.ok(loot && loot[0].res === 'taler' && loot[0].n === S.res.taler - t0);
  assert.equal(S.graves.length, 0, 'Feinde bekommen kein Grab');
  // viele Söldner: manchmal ein Gewehr, manchmal Munition – nie garantiert
  const g0 = S.res.gewehr, m0 = S.res.munition; let guns = 0, ammo = 0;
  g.Bus.on('loot', (q, l) => { if (l.some(x => x.res === 'gewehr')) guns++; if (l.some(x => x.res === 'munition')) ammo++; });
  for (let i = 0; i < 40; i++) kd.clear(kd.add('feind', 10, 20, { sub: 'soeldner', gun: i % 3 === 2 }).id);
  assert.ok(guns > 0 && guns < 40, `Gewehre: ${guns}`); assert.ok(ammo > 0 && ammo < 40, `Munition: ${ammo}`);
  assert.equal(S.res.gewehr, g0 + guns); assert.ok(S.res.munition > m0);
  // Diebe tragen nur ein paar Taler
  const t1 = S.res.taler; kd.clear(kd.add('feind', 10, 20, { sub: 'dieb' }).id);
  const d = S.res.taler - t1; assert.ok(d >= 3 && d <= 8, `Diebesbeute ${d}`);
  // vorgegebene Beute (Missionen)
  const t2 = S.res.taler; kd.clear(kd.add('feind', 10, 20, { sub: 'dieb', loot: [{ res: 'taler', n: 50 }] }).id);
  assert.equal(S.res.taler, t2 + 50);
});

test('Gerissene Kuh: frisch geborgen gibt sie Proviant – alt, verseucht oder notgeschlachtet nicht', () => {
  const g = boot(ALM), S = g.S(), kd = g.Sim.kadaver, M = g.BALANCE.kadaver.meat;
  const food = () => S.res.proviant;
  // frisch gerissen und von einem Bewohner geholt
  S.res.proviant = 1e6;   // groß genug, dass die Mahlzeiten das Ergebnis nicht verdecken
  const c = kd.add('kuh', 20, -16, { name: 'Liesl', cause: 'wolf' });
  assert.equal(kd.label(c), 'Kadaver von Liesl');
  let got = null; g.Bus.on('loot', (q, l) => { if (q === c) got = l; });
  assert.ok(g.run(400, cleared(g, c.id)) >= 0);
  assert.deepEqual(got, [{ res: 'proviant', n: M }]);
  // sofortiges Wegräumen: frisch ja, alt nein, verseucht nein
  let p = food(); kd.clear(kd.add('kuh', 20, -16, { name: 'A', cause: 'wolf' }).id); assert.equal(food(), p + M);
  p = food(); kd.clear(kd.add('kuh', 20, -16, { name: 'B', cause: 'wolf', age: g.BALANCE.kadaver.meatHours + 1 }).id); assert.equal(food(), p, 'zu alt');
  p = food(); kd.clear(kd.add('kuh', 20, -16, { name: 'C', cause: 'wolf', tainted: true }).id); assert.equal(food(), p, 'verseucht');
  // Notschlachtung über die echte API: das Fleisch gab es schon, der Kadaver bleibt trotzdem liegen
  const cow = S.cows[0]; p = food();
  assert.equal(g.Sim.events.cull(cow.id), true);
  const k = S.corpses.find(q => q.name === cow.name);
  assert.ok(k && k.kind === 'kuh' && k.cause === 'cull'); assert.equal(food(), p + g.BALANCE.events.cattle.meat);
  p = food(); kd.clear(k.id); assert.equal(food(), p, 'kein zweites Mal Fleisch');
});

test('Echter Wolfsriss und Seuchentod hinterlassen Kadaver; Hühner hinterlassen nichts', () => {
  const g = boot(start({ clock: 22, knechte: 0 })), S = g.S();
  g.Sim.kampf.spawn('wolf', 3, { x: 52, z: -44 });
  assert.ok(g.run(90, () => S.cows.length < 5) >= 0, 'eine Kuh wurde gerissen');
  const c = S.corpses.find(q => q.kind === 'kuh');
  assert.ok(c && c.cause === 'wolf' && !c.tainted && c.name);
  // an der Seuche verendet: verseucht
  const h = boot(ALM), cow = h.S().cows[0];
  h.Sim.events.trigger('cattlePlague', { warn: 0, ids: [cow.id], severe: true });
  assert.ok(h.run(400, () => !h.S().cows.includes(cow)) >= 0, 'die Kuh verendet');
  const k = h.S().corpses.find(q => q.name === cow.name);
  assert.ok(k && k.kind === 'kuh' && k.tainted && k.cause === 'plague');
  const n = h.S().corpses.length;
  h.Bus.emit('hen:lost', { id: 999, x: 3, z: 3 }, 'adler');
  assert.equal(h.S().corpses.length, n);
});

test('Nachts wird nicht geräumt – am Morgen schon', () => {
  const g = boot(start({ clock: 22 })), S = g.S(), kd = g.Sim.kadaver;
  assert.ok(g.Sim.isNight());
  const c = kd.add('wolf', 4, 24);
  g.run(40);
  assert.ok(g.Sim.isNight()); assert.equal(c.by, null); assert.equal(kd.block(), 'nacht');
  assert.ok(S.agents.every(a => !a.duty), 'niemand wird aus dem Bett geholt');
  kd.prioritize(c.id); g.run(10);
  assert.equal(c.by, null, 'auch mit Vorrang nicht');
  S.clock = 6.5;
  assert.ok(g.run(400, cleared(g, c.id)) >= 0, 'bei Tag wird er geholt');
});

test('Bei Gefahr wird nicht geräumt, und Wehrleute werden nicht eingeteilt', () => {
  const g = boot(ALM), S = g.S(), kd = g.Sim.kadaver, kf = g.Sim.kampf;
  kf.spawn('dieb', 1, { warn: 60 });   // angekündigter Überfall = Gefahr
  assert.ok(kf.pending());
  const c = kd.add('wolf', 4, 24);
  g.run(30);
  assert.equal(c.by, null); assert.equal(kd.block(), 'gefahr'); assert.ok(S.agents.every(a => !a.duty));
  S.kampf.pending = null;
  // alle Knechte aufgeboten: nur wer nicht kämpft, darf räumen
  assert.ok(kf.muster('all') >= 4);
  assert.ok(g.run(400, cleared(g, c.id)) >= 0, 'ohne Gefahr wird geräumt');
  assert.ok(kf.wehr().length >= 4 && kf.wehr().every(a => a.duty.k === 'wehr'), 'die Wehrleute bleiben auf Posten');
  // taucht ein Feind auf, während jemand unterwegs ist, lässt er den Kadaver liegen
  kf.dismiss('all');
  const d = kd.add('kuh', 20, -16, { name: 'Zenzi' });
  assert.ok(g.run(300, () => d.carried) >= 0);
  const carrier = g.Sim.getA(d.by);
  const [f] = kf.spawn('wolf', 1, { x: 80, z: 60, quiet: true });
  g.run(1.5);
  assert.equal(d.by, null); assert.equal(d.carried, false); assert.equal(carrier.duty, null); assert.equal(carrier.carry, null);
  assert.ok(dist(d, carrier) < 3, 'er liegt dort, wo er fallen gelassen wurde');
  kf.hurtFoe(f, 999);
  assert.ok(g.run(500, cleared(g, d.id)) >= 0, 'danach wird er doch noch weggeräumt');
});

test('Freie Bewohner zuerst; sonst ein Arbeiter nach seinem Arbeitsgang – mit Vorrang sofort', () => {
  // sechs Bewohner, vier Stellen: es gibt freie Leute
  let g = boot(ALM), S = g.S(), kd = g.Sim.kadaver;
  g.run(3);
  assert.ok(S.agents.some(a => !a.job));
  let c = kd.add('wolf', 0, 20); g.run(1.2);
  assert.ok(c.by); assert.equal(g.Sim.getA(c.by).job, null, 'ein freier Bewohner geht');
  // vier Bewohner, vier Stellen: alle haben Arbeit
  g = boot(start({ knechte: 2 })); S = g.S(); kd = g.Sim.kadaver;
  S.immT = 1e9;   // kein Zuzug
  g.run(20);
  assert.ok(S.agents.every(a => a.job), 'alle haben Arbeit');
  c = kd.add('wolf', 0, 20); g.run(1.2);
  let a = g.Sim.getA(c.by);
  assert.ok(a && a.job, 'ein Arbeiter ist vorgemerkt');
  const job = a.job;
  assert.ok(a.plan.length > 0 && a.plan.every(st => st.kad === undefined), 'er bringt erst seinen Arbeitsgang zu Ende');
  assert.ok(g.run(600, cleared(g, c.id)) >= 0);
  assert.equal(a.job, job, 'danach hat er seine Stelle noch'); assert.equal(a.duty, null);
  // Vorrang: der Nächste lässt alles liegen
  g.run(30);
  c = kd.add('wolf', 0, 20); g.run(1.2);
  a = g.Sim.getA(c.by);
  assert.equal(kd.prioritize(c.id), true); g.run(0.2);
  assert.ok(a.plan.length > 0 && a.plan.every(st => st.kad === c.id), 'er geht sofort los');
  assert.equal(kd.prioritize(12345), false);
});

test('Verwesung: Warnung, dann Seuchengefahr – ein weggeräumter Kadaver ist ungefährlich', () => {
  const K = boot(ALM).BALANCE.kadaver;
  // Warnung und Verwesung (nachts, damit ihn niemand wegräumt)
  const g = endless({ clock: 23, knechte: 0 }), S = g.S(), kd = g.Sim.kadaver;
  let rot = 0; g.Bus.on('corpse:rot', () => rot++);
  const c = kd.add('kuh', 30, -24, { name: 'Liesl', age: K.warnAt - 0.2 });
  assert.equal(kd.risk().plague, 0); assert.equal(kd.risk().cattle, 0); assert.equal(kd.risk().wolf, 0);
  g.run(8);
  assert.ok(g.toasts.some(t => t.includes('Kadaver von Liesl') && t.includes('auf der Weide') && t.includes('verwesen')), 'deutliche Warnung vorher');
  assert.equal(c.rot, false); assert.equal(rot, 0);
  c.age = K.rotAfter - 0.1; g.run(4);
  assert.equal(c.rot, true); assert.equal(rot, 1);
  const r1 = kd.risk();
  assert.ok(r1.plague > 0 && r1.cattle > 0 && r1.wolf > 0, 'die Gefahr ist messbar');
  c.age += 30; assert.ok(kd.risk().cattle > r1.cattle, 'sie steigt mit der Liegezeit');
  assert.ok(kd.malus() > 0, 'Verwesendes drückt auf die Stimmung');
  kd.clear(c.id);
  assert.deepEqual(kd.risk(), { plague: 0, cattle: 0, wolf: 0 });

  // Vieh: verwesender Kadaver auf der Weide steckt die Kühe an – ohne Kadaver bleibt die Herde gesund
  const herd = withCorpse => {
    const h = endless({ clock: 23, knechte: 0 }), s = h.S();
    h.BALANCE.kadaver.cattle = 3; h.BALANCE.kadaver.wolfChance = 0;
    const cow = s.cows[0], k = h.Sim.kadaver.add('wolf', cow.x + 2, cow.z, { age: K.rotAfter + 5 });
    if (!withCorpse) h.Sim.kadaver.clear(k.id);
    h.run(60);
    return h.Sim.events.sickCows().length;
  };
  assert.ok(herd(true) > 0, 'mit Kadaver: Viehseuche'); assert.equal(herd(false), 0, 'ohne Kadaver: nichts');
  // Leute: wer in der Nähe ist, holt sich das Fieber
  const folk = withCorpse => {
    const h = endless({}), s = h.S();
    h.BALANCE.kadaver.plague = 40; h.BALANCE.kadaver.wolfChance = 0;
    const a = s.agents[0], k = h.Sim.kadaver.add('kuh', a.x + 3, a.z, { name: 'Alma', age: K.rotAfter + 5 });
    if (!withCorpse) h.Sim.kadaver.clear(k.id);
    h.run(40);
    return h.Sim.events.sick().length;
  };
  assert.ok(folk(true) > 0, 'mit Kadaver: Fieber'); assert.equal(folk(false), 0, 'ohne Kadaver: nichts');
  // in einer Mission hat Verwesung nur Folgen, wenn sie es zulässt
  const m = boot(start({ clock: 23, knechte: 0 }));
  m.BALANCE.kadaver.cattle = 3;
  m.Sim.kadaver.add('wolf', m.S().cows[0].x + 2, m.S().cows[0].z, { age: K.rotAfter + 5 });
  assert.equal(m.Sim.kadaver.active(), false);
  m.run(25); assert.equal(m.Sim.events.sickCows().length, 0);
  m.Sim.kadaver.allow(true); assert.equal(m.Sim.kadaver.active(), true);
  m.run(40); assert.ok(m.Sim.events.sickCows().length > 0);
});

test('Verwesende Kadaver locken nachts im Endlosspiel Wölfe an – weggeräumte nicht, Missionen nur auf Wunsch', () => {
  const night = (mode, withCorpse, chance) => {
    const g = boot(start({ mode, clock: 20.9, cows: 0 })), S = g.S();
    if (mode === 'endless') { g.Sim.events.random(false); S.kampf.next = 1e9; }
    g.BALANCE.kadaver.wolfChance = chance; g.BALANCE.kadaver.plague = 0; g.BALANCE.kadaver.cattle = 0;
    const c = g.Sim.kadaver.add('kuh', 70, 40, { name: 'Liesl', age: 30 });   // weit draußen: bis zur Nacht schafft es keiner
    if (!withCorpse) g.Sim.kadaver.clear(c.id);
    let warned = false, came = false;
    g.Bus.on('raid:warn', k => { if (k === 'wolf') warned = true; }); g.Bus.on('raid:start', k => { if (k === 'wolf') came = true; });
    g.run(60);
    return { warned, came, toast: g.toasts.some(t => t.includes('Aasgeruch')), g };
  };
  const a = night('endless', true, 1);
  assert.ok(a.warned && a.came && a.toast, 'Wölfe kommen');
  assert.equal(a.g.Sim.stat('kadaver.woelfe'), 1, 'je Nacht höchstens ein Rudel');
  const b = night('endless', false, 1);
  assert.ok(!b.warned && !b.came && !b.toast, 'ohne Kadaver keine Wölfe');
  const c = night('endless', true, 0);
  assert.ok(!c.warned && !c.came, 'es ist nur eine Chance, kein Automatismus');
  const d = night(undefined, true, 1);
  assert.ok(!d.warned && !d.came, 'in einer Mission ohne Erlaubnis nicht');
});

test('Zerfall: nach langer Zeit bleiben nur Knochen – kein Fell, kein Grab, aber Trauer um Unbestattete', () => {
  const g = boot(start({ clock: 23 })), S = g.S(), kd = g.Sim.kadaver, K = g.BALANCE.kadaver;
  const ev = events(g, ['corpse:cleared']);
  const w = kd.add('wolf', 4, 24, { age: K.boneAfter - 0.2 }), m = kd.add('mensch', 6, 24, { name: 'Hias', title: 'Holzknecht', age: K.boneAfter - 0.2 });
  assert.equal(w.rot, true);
  g.run(10);
  assert.equal(S.corpses.length, 0); assert.equal(S.res.fell, 0); assert.equal(S.graves.length, 0);
  assert.deepEqual(ev.map(e => e[2]), ['zerfall', 'zerfall']);
  assert.ok(kd.malus() > K.sat.burial, 'ein Unbestatteter lastet schwerer als ein Begräbnis');
  assert.ok(g.toasts.some(t => t.includes('Hias') && t.includes('Gebeine')));
  assert.equal(g.Sim.stat('kadaver.zerfallen'), 2);
  void m;
});

test('Speichern und Laden mit Leichnam unterwegs', () => {
  const g = boot(ALM), S = g.S();
  g.run(5);
  const a = S.agents.find(q => q.base === 'knecht');
  g.Sim.kampf.hurtAgent(a, 500, 'soeldner');
  const c = S.corpses[0];
  assert.ok(g.run(400, () => c.carried) >= 0);
  g.run(1.5);
  const json = g.Sim.serialize();
  const h = boot(ALM); h.Sim.load(json);
  const T = h.S(), c2 = T.corpses[0];
  assert.equal(T.corpses.length, 1); assert.equal(c2.name, a.name); assert.equal(c2.carried, true);
  const carrier = h.Sim.getA(c2.by);
  assert.ok(carrier && carrier.duty.k === 'kadaver' && carrier.carry === 'kadaver');
  assert.ok(h.run(400, () => T.graves.length === 1) >= 0, 'nach dem Laden wird er zu Ende getragen');
  assert.equal(T.graves[0].name, a.name); assert.equal(T.corpses.length, 0); assert.equal(carrier.duty, null);
  // Gräber überstehen das Speichern
  const again = boot(ALM); again.Sim.load(h.Sim.serialize());
  assert.equal(again.S().graves[0].text, T.graves[0].text);
});

test('Alte Spielstände ohne Kadaver-Felder laden; verwaiste Aufträge werden aufgeräumt', () => {
  const g = boot(ALM); g.run(3);
  const old = JSON.parse(g.Sim.serialize());
  delete old.corpses; delete old.graves; delete old.kadaver; delete old.res.fell;
  old.agents[2].duty = { k: 'kadaver', c: 4711 }; old.agents[2].carry = 'kadaver';
  const h = boot(ALM); h.Sim.load(JSON.stringify(old));
  const S = h.S();
  assert.deepEqual(S.corpses, []); assert.deepEqual(S.graves, []); assert.equal(S.res.fell, 0); assert.equal(S.kadaver.trauer, 0);
  assert.equal(S.agents[2].duty, null); assert.equal(S.agents[2].carry, null);
  h.run(10);
  const c = h.Sim.kadaver.add('wolf', 4, 24);
  assert.ok(h.run(400, cleared(h, c.id)) >= 0); assert.equal(S.res.fell, 1);
  h.Sim.load(h.Sim.serialize()); h.Sim.load(h.Sim.serialize());   // Migration ist mehrfach aufrufbar
  assert.equal(h.S().res.fell, 1);
});

test('remove(id) entfernt spurlos (Zombie-Modus); stirbt der Träger, bleibt der Leichnam liegen', () => {
  const g = boot(ALM), S = g.S(), kd = g.Sim.kadaver;
  const c = kd.add('mensch', 4, 24, { name: 'Hias', title: 'Knecht' });
  assert.deepEqual(kd.list().map(q => q.kind), ['mensch']);
  assert.ok(g.run(300, () => c.carried) >= 0);
  const carrier = g.Sim.getA(c.by);
  // der Träger fällt: zwei Leichname, keiner wird „getragen“
  if (carrier.base === 'knecht') {
    g.Sim.kampf.hurtAgent(carrier, 500, 'soeldner'); g.run(1.2);
    assert.equal(S.corpses.length, 2); assert.equal(c.carried, false);
    assert.ok(S.corpses.every(q => !q.by || g.Sim.getA(q.by)));
  }
  const how = []; g.Bus.on('corpse:cleared', (q, h) => how.push(h));
  const t0 = S.res.taler;
  for (const q of S.corpses.slice()) assert.equal(kd.remove(q.id), q);
  assert.equal(kd.remove(c.id), null);
  assert.equal(S.corpses.length, 0); assert.equal(S.graves.length, 0); assert.equal(S.res.taler, t0);
  assert.ok(how.every(h => h === 'entfernt'));
  g.run(3);
  assert.ok(S.agents.every(a => !a.duty && a.carry !== 'kadaver'), 'niemand trägt mehr etwas');
});
