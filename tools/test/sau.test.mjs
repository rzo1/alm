// Tests zum Modul „sau“: Saustall, Schweine, Futter (Molke, Reste, Waldmast), Schlachten, Räucherkammer, Speck.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boot, ALM } from './harness.mjs';

const start = extra => Object.assign({}, ALM, extra);
const DAY = 720;
// Alm mit Saustall und n Schweinen (kg je Tier); der Stall steht frei südöstlich des Almhauses
function withPigs(extra, n = 3, kg) {
  const g = boot(start(extra));
  const sty = g.put('saustall', 34, 22);
  const pigs = []; for (let i = 0; i < n; i++) pigs.push(g.Sim.sau.addPig(sty.id, kg === undefined ? {} : { kg }));
  return Object.assign(g, { sty, pigs, P: g.BALANCE.sau });
}
const events = (g, ev) => { const l = []; g.Bus.on(ev, (a, b, c) => l.push([a, b, c])); return l; };
const workerOf = (g, b) => g.Sim.getA(b.worker);
const fill = g => { for (const b of g.S().buildings) if (b.type === 'saustall') b.trog = g.BALANCE.sau.trog; };
// Spieltage vorspulen und dabei den Trog gefüllt halten (oder nicht)
const days = (g, n, fed, until) => { const d0 = g.S().day + g.S().clock / 24; return g.run(n * DAY * 1.2, () => { if (fed) fill(g); return (until && until()) || g.S().day + g.S().clock / 24 - d0 >= n; }); };

test('Daten: Waren, Gebäude, Rezepte und Kennzeichnungen sind vollständig', () => {
  const g = boot(start()), B = g.BUILDINGS;
  for (const k of ['molke', 'fleisch', 'schmalz', 'speck', 'knoedel', 'braten']) { assert.ok(g.RES[k] && g.RES[k].name, k); assert.ok(g.RES_ORDER.includes(k)); assert.equal(g.S().res[k], 0); assert.ok(g.RES[k].use && g.RES[k].from && g.RES[k].group, k + ': Vorratsangaben'); }
  for (const t of ['saustall', 'raeucherkammer']) { assert.ok(g.BUILD_ORDER.includes(t)); assert.ok(B[t].desc && B[t].cost && B[t].worker && B[t].cat, t); assert.ok(!B[t].future); }
  assert.ok(B.raeucherkammer.annexOf.includes('almhaus') && B.raeucherkammer.annexOf.includes('wirtshaus'), 'Räucherkammer lässt sich einbauen');
  assert.equal(B.raeucherkammer.slots, undefined, 'keine „slots“ – das wäre der Käsekeller des Kerns');
  assert.ok(g.RES.molke.perish > 0 && g.RES.fleisch.perish > 0 && g.RES.fleisch.perish < g.RES.milch.perish, 'Frischfleisch verdirbt schneller als Milch');
  assert.ok(!g.RES.speck.perish && !g.RES.schmalz.perish, 'Speck und Schmalz halten');
  assert.equal(g.RES.speck.dish, true);
  const food = Object.fromEntries(g.FOOD), pr = g.BALANCE.prices;
  for (const k of ['fleisch', 'schmalz', 'speck']) { assert.ok(food[k] > 0, k + ' ist essbar'); assert.ok(pr[k] > 0, k + ' ist verkaufbar'); }
  assert.ok(!food.molke && !pr.molke, 'Molke ist reines Futter');
  assert.ok(pr.speck > pr.fleisch * 2 && pr.speck >= pr.bergkaese * 0.75 && pr.speck <= pr.bergkaese, 'Speck spielt in der Liga des Bergkäses');
  assert.ok(food.speck > food.bergkaese, 'Speck ist sehr nahrhaft');
  for (const d of ['friedlich', 'normal', 'hart']) assert.equal(typeof g.BALANCE.diff[d].sauFeed, 'number');
  const ids = g.Sim.hof.RECIPES.map(r => r.id); assert.ok(ids.includes('knoedel') && ids.includes('braten'));
});

test('Ohne Schweine stört nichts: Molke wird weggeschüttet, neue Waren bleiben unsichtbar, die Küche kennt die Rezepte nicht', () => {
  const g = boot(start());
  assert.ok(g.run(900, () => g.Sim.stat('produced.kaese') >= 3) >= 0, 'es wird gekäst');
  assert.equal(g.S().res.molke, 0, 'ohne Saustall bleibt keine Molke liegen');
  assert.equal(g.Sim.stat('produced.molke'), 0); assert.ok(g.Sim.stat('molke.weg') >= 3, 'sie wird weggeschüttet');
  for (const k of ['molke', 'fleisch', 'schmalz', 'speck', 'knoedel', 'braten']) assert.equal(g.RES[k].when(g.S()), false, k + ' erscheint noch nicht im Vorratsfenster');
  assert.deepEqual(g.Sim.hof.recipes().map(r => r.id), ['schmarrn', 'kuchen', 'nocken'], 'die Küche kocht wie bisher');
  assert.ok(!g.Sim.gaeste.menu().some(m => m.res === 'speck'), 'kein Speck auf der Karte');
  assert.deepEqual(g.Sim.sau.pigs(), []); assert.equal(g.Sim.sau.feed().pigs, 0);
  // Tutorial: dieselben Startwerte wie eh und je, nichts vom Modul freigeschaltet
  const t = boot();
  assert.ok(!t.S().unlocked.includes('saustall') && !t.S().unlocked.includes('raeucherkammer'));
  t.run(120); assert.equal(t.S().pigs.length, 0); assert.equal(t.S().sau.stage, 0);
});

test('Molke fällt beim Käsen an, der Sauhirt holt sie und füllt den Trog', () => {
  const g = withPigs({}, 3);
  assert.equal(g.RES.molke.when(g.S()), true, 'mit Saustall steht Molke im Vorratsfenster');
  assert.ok(g.run(60, () => !!g.sty.worker) >= 0, 'ein Knecht wird Sauhirt');
  assert.equal(g.BUILDINGS.saustall.worker, 'Sauhirt');
  assert.ok(g.run(1200, () => g.Sim.stat('produced.molke') >= 2) >= 0, 'beim Käsen fällt Molke an');
  assert.equal(g.Sim.stat('produced.molke'), g.Sim.stat('produced.kaese') * g.P.molkePerCheese);
  assert.ok(g.run(600, () => g.Sim.stat('fed.molke') >= 1) >= 0, 'die Molke wird verfüttert');
  const f = g.Sim.sau.feed();
  assert.equal(f.pigs, 3); assert.ok(f.perDay > 0 && f.stalls.length === 1 && f.cap === g.P.trog);
  assert.ok(g.Sim.stat('fed.molke') + g.S().res.molke <= g.Sim.stat('produced.molke') + 1e-9, 'es wird nicht mehr verfüttert, als angefallen ist');
  // Vorrat an Molke ist begrenzt (der Rest wird weggeschüttet)
  g.S().res.molke = g.P.molkeCap; g.Bus.emit('produced', 'kaese', 1, {});
  assert.equal(g.S().res.molke, g.P.molkeCap);
});

test('Ferkel kaufen: kostet Taler, sofort da, begrenzte Plätze', () => {
  const g = boot(start()), sty = g.put('saustall', 34, 22), cap = g.BUILDINGS.saustall.pigs, P = g.BALANCE.sau, added = events(g, 'pig:add');
  g.S().res.taler = P.price * cap + 7;
  for (let i = 0; i < cap; i++) assert.equal(g.Sim.sau.buyPig(sty.id), true);
  assert.equal(g.S().res.taler, 7); assert.equal(added.length, cap); assert.equal(g.Sim.stat('sau.gekauft'), cap); assert.equal(g.Sim.stat('sau.max'), cap);
  assert.equal(g.Sim.sau.buyPig(sty.id), false); assert.match(g.Sim.sau.pigBlock(sty.id), /voll/);
  for (const p of g.Sim.sau.pigs()) { assert.equal(p.kg, P.kgStart); assert.equal(p.stall, sty.id); assert.ok(p.name); }
  assert.equal(new Set(g.Sim.sau.pigs().map(p => p.name)).size, cap, 'jedes Schwein hat seinen Namen');
  const s2 = g.put('saustall', -30, 44); g.S().res.taler = 0;
  assert.equal(g.Sim.sau.buyPig(s2.id), false, 'ohne Taler kein Ferkel');
  assert.equal(g.Sim.sau.buyPig(g.Sim.builtOf('stall')[0].id), false, 'nur im Saustall');
});

test('Ferkel wachsen mit Futter zur schlachtreifen Sau – ohne Futter nicht', () => {
  const a = withPigs({}, 2), grown = events(a, 'pig:grown');
  days(a, 1, true);
  for (const p of a.pigs) assert.ok(p.kg > a.P.kgStart + a.P.growPerDay * 0.7, `gefüttert: ${p.kg.toFixed(1)} kg nach einem Tag`);
  assert.ok(days(a, 6, true, () => grown.length >= 2) >= 0, 'beide werden schlachtreif');
  assert.ok(a.pigs.every(p => a.Sim.sau.ripe(p) && p.kg >= a.P.kgRipe));
  assert.ok(a.S().day <= 6, 'in wenigen Spieltagen (Tag ' + a.S().day + ')');
  days(a, 4, true); assert.ok(a.pigs.every(p => p.kg <= a.P.kgMax), 'mehr als ausgewachsen wird keine');
  const b = withPigs({ res: { taler: 100, bretter: 60, proviant: 500 } }, 2);
  b.Sim.setStaff(b.Sim.builtOf('sennerei')[0].id, 0);   // keine Molke
  days(b, 1, false);
  for (const p of b.pigs) assert.ok(p.kg <= b.P.kgStart + 0.01, 'ohne Futter kein Zuwachs');
  // halber Trog: langsamer
  const c = withPigs({}, 1); c.Sim.setStaff(c.Sim.builtOf('sennerei')[0].id, 0);
  const need = c.Sim.sau.feed().perDay; c.sty.trog = need * 0.5 + 0.01;
  // Futter reicht nur für einen halben Tag
  days(c, 1, false);
  assert.ok(c.pigs[0].kg > c.P.kgStart + 2 && c.pigs[0].kg < a.P.kgStart + c.P.growPerDay * 0.8, 'mit wenig Futter wächst es langsamer: ' + c.pigs[0].kg.toFixed(1));
});

test('Hunger: Warnungen mit Vorlauf, die Tiere magern ab und verenden erst nach Tagen', () => {
  const g = withPigs({}, 2, 80), lost = events(g, 'pig:lost'), stages = events(g, 'sau:feed');
  g.Sim.setStaff(g.Sim.builtOf('sennerei')[0].id, 0);
  days(g, 1.2, false);
  assert.equal(lost.length, 0); assert.ok(stages.some(s => s[0] === 1), 'erste Warnung: der Trog ist leer');
  assert.ok(g.toasts.some(t => /Sautrog ist leer/.test(t)));
  days(g, 2, false);
  assert.equal(lost.length, 0, 'nach drei Tagen lebt noch jedes Tier');
  assert.ok(g.pigs.every(p => p.kg < 80), 'sie magern ab'); assert.ok(g.toasts.some(t => /magern ab/.test(t)));
  // rechtzeitig gefüttert erholen sie sich
  const h = g.pigs[0].h; days(g, 1, true); assert.ok(g.pigs[0].h < h, 'gefüttert erholen sie sich'); assert.ok(stages.some(s => s[0] === 0) || g.S().sau.stage < 2);
  days(g, 8, false);
  assert.equal(g.Sim.sau.pigs().length, 0, 'ohne Futter verenden sie schließlich');
  assert.ok(lost.every(l => l[1] === 'hunger')); assert.equal(g.Sim.stat('sau.verendet'), 2);
  assert.ok(g.toasts.some(t => /Verhungern/.test(t)), 'davor kam die letzte Warnung');
  assert.equal(g.S().corpses.filter(c => c.kind === 'sau').length + g.Sim.stat('kadaver.verscharrt'), 2, 'verendete Schweine bleiben als Kadaver liegen');
});

test('Schlachten: der Sauhirt schlachtet vorgemerkte Tiere, es gibt Fleisch und Schmalz', () => {
  const g = withPigs({}, 3, 100), sl = events(g, 'slaughter');
  g.pigs[2].kg = 40;
  assert.equal(g.Sim.sau.slaughter('ripe'), 2, 'zwei sind schlachtreif');
  assert.ok(g.pigs[0].mark && g.pigs[1].mark && !g.pigs[2].mark);
  const y = g.Sim.sau.yieldOf(g.pigs[0]); assert.ok(y.fleisch >= 6 && y.schmalz >= 1);
  assert.ok(g.run(400, () => sl.length >= 2) >= 0, 'der Sauhirt schlachtet');
  assert.equal(g.Sim.sau.pigs().length, 1); assert.equal(g.Sim.stat('sau.geschlachtet'), 2);
  assert.ok(g.Sim.stat('produced.fleisch') >= 2 * y.fleisch - 1); assert.ok(g.S().res.fleisch > 0 && g.S().res.schmalz >= 2);
  assert.ok(sl[0][2] && sl[0][2].id === g.sty.worker, 'geschlachtet hat der Sauhirt');
  // einzelnes Tier, Vormerkung zurücknehmen, sofort (ohne Sauhirt)
  assert.equal(g.Sim.sau.slaughter(g.pigs[2].id), 1); assert.equal(g.Sim.sau.unmark(g.pigs[2].id), true); assert.equal(g.pigs[2].mark, false);
  assert.equal(g.Sim.sau.slaughter(g.pigs[2].id, { now: true }), 1); assert.equal(g.Sim.sau.pigs().length, 0);
  assert.equal(g.Sim.sau.slaughter('ripe'), 0);
});

test('Automatik: schlachtet ab dem eingestellten Gewicht und behält Muttersauen', () => {
  const g = withPigs({}, 4, 110);
  g.pigs[3].kg = 60;
  assert.deepEqual(g.Sim.sau.auto(g.sty.id), g.P.auto); assert.equal(g.P.auto.on, false, 'von Haus aus ist die Automatik aus');
  g.run(120); assert.equal(g.Sim.stat('sau.geschlachtet'), 0);
  g.Sim.sau.setAuto(g.sty.id, { on: true, kg: 100, keep: 1 });
  assert.ok(g.run(300, () => g.Sim.stat('sau.geschlachtet') >= 1) >= 0);
  assert.ok(g.S().res.fleisch >= g.P.autoMeat); g.run(200);
  assert.equal(g.Sim.stat('sau.geschlachtet'), 1, 'solange Frischfleisch unverarbeitet liegt, wartet die Automatik');
  assert.ok(g.run(600, () => { g.S().res.fleisch = 0; return g.Sim.stat('sau.geschlachtet') >= 2; }) >= 0);
  g.run(200, () => { g.S().res.fleisch = 0; });
  assert.equal(g.Sim.stat('sau.geschlachtet'), 2, 'die leichte und die Muttersau bleiben');
  const left = g.Sim.sau.pigs(); assert.equal(left.length, 2);
  assert.equal(left.filter(p => p.sow).length, 1, 'eine Muttersau wurde zurückgehalten'); assert.ok(left.find(p => p.sow).kg >= 100);
  assert.ok(left.some(p => p.kg < 100 && !p.sow));
  // „Sautanz“: nur in der kalten Jahreszeit
  const s = withPigs({ seasons: true }, 2, 110);
  s.Sim.sau.setAuto(s.sty.id, { on: true, kg: 100, keep: 0, cold: true });
  s.run(200, () => { fill(s); }); assert.equal(s.Sim.stat('sau.geschlachtet'), 0, 'im Sommer wartet die Automatik');
  s.Sim.jahr.setSeason('herbst');
  assert.ok(s.run(600, () => { fill(s); s.S().res.fleisch = 0; return s.Sim.stat('sau.geschlachtet') >= 2; }) >= 0, 'im Herbst wird geschlachtet');
});

test('Muttersau: von Zeit zu Zeit ein Wurf – aber nur, soweit Platz im Stall ist', () => {
  const g = withPigs({}, 1, 110), cap = g.BUILDINGS.saustall.pigs, lit = events(g, 'pig:litter');
  g.Sim.sau.setSow(g.pigs[0].id, true); assert.equal(g.pigs[0].sow, true);
  assert.ok(days(g, g.P.litterEvery[1] + 1, true, () => lit.length > 0) >= 0, 'nach einigen Tagen wirft sie');
  const n = g.Sim.sau.pigs().length; assert.ok(n >= 1 + g.P.litter[0] && n <= 1 + g.P.litter[1], n + ' Tiere');
  assert.equal(g.Sim.stat('sau.ferkel'), n - 1);
  assert.ok(g.Sim.sau.pigs().filter(p => p !== g.pigs[0]).every(p => p.kg <= g.P.kgBorn + 3), 'Ferkel sind klein');
  days(g, 12, true);
  assert.ok(g.Sim.sau.pigs().length <= cap, 'nie mehr als Plätze');
  // voller Stall: kein Wurf
  while (g.Sim.sau.room(g.sty.id) > 0) g.Sim.sau.addPig(g.sty.id);
  assert.deepEqual(g.Sim.sau.litter(g.pigs[0].id), []);
  const born = g.Sim.stat('sau.ferkel'); g.pigs[0].lit = 0.01; days(g, 0.5, true);
  assert.equal(g.Sim.stat('sau.ferkel'), born); assert.equal(g.Sim.sau.pigs().length, cap);
  // zwei Plätze frei: höchstens zwei Ferkel
  g.Sim.sau.slaughter(g.Sim.sau.pigs().filter(p => !p.sow)[0].id, { now: true }); g.Sim.sau.slaughter(g.Sim.sau.pigs().filter(p => !p.sow)[0].id, { now: true });
  assert.ok(g.Sim.sau.litter(g.pigs[0].id).length <= 2); assert.ok(g.Sim.sau.pigs().length <= cap);
  // eine Muttersau wird von der Automatik nie geschlachtet
  g.Sim.sau.setAuto(g.sty.id, { on: true, kg: 40, keep: 0 }); g.run(400, () => { fill(g); g.S().res.fleisch = 0; });
  assert.ok(g.Sim.sau.pigs().includes(g.pigs[0]));
});

test('Nachtruhe und Unwetter: die Schweine gehen in den Koben und kommen morgens wieder heraus', () => {
  const g = withPigs({ clock: 10 }, 4, 60);
  g.run(60);
  assert.ok(g.pigs.every(p => p.st === 'out'), 'tagsüber im Auslauf');
  for (const p of g.pigs) assert.ok(Math.hypot(p.x - g.sty.x, p.z - g.sty.z) < 8, 'im Auslauf am Stall');
  const pos = g.pigs.map(p => [p.x, p.z].join()); g.run(60);
  assert.ok(g.pigs.some((p, i) => [p.x, p.z].join() !== pos[i]), 'sie laufen umher');
  g.S().clock = g.P.dusk + 0.05;
  assert.ok(g.run(90, () => g.pigs.every(p => p.st === 'in')) >= 0, 'abends gehen sie hinein');
  g.S().clock = 23; g.run(30); assert.ok(g.pigs.every(p => p.st === 'in'));
  g.S().clock = 7; assert.ok(g.run(60, () => g.pigs.every(p => p.st === 'out')) >= 0, 'morgens kommen sie heraus');
  g.Sim.setWeather('storm', 200); assert.ok(g.run(120, () => g.pigs.every(p => p.st === 'in')) >= 0, 'bei Unwetter hinein');
  g.Sim.setWeather('clear'); assert.ok(g.run(200, () => g.pigs.every(p => p.st === 'out')) >= 0);
  g.Sim.sau.setShut(g.sty.id, true); assert.ok(g.run(60, () => g.pigs.every(p => p.st === 'in')) >= 0, 'einsperren');
  g.Sim.sau.setShut(g.sty.id, false); assert.ok(g.run(60, () => g.pigs.every(p => p.st === 'out')) >= 0);
  // Winter (bei laufendem Jahr): sie bleiben drin und brauchen mehr Futter
  const w = withPigs({ seasons: true, clock: 10 }, 2, 60), need = w.Sim.sau.feed().perDay;
  w.Sim.jahr.setSeason('winter');
  assert.ok(w.run(90, () => w.pigs.every(p => p.st === 'in')) >= 0); w.run(120); assert.ok(w.pigs.every(p => p.st === 'in'), 'im Winter bleiben sie im Stall');
  assert.ok(w.Sim.sau.feed().perDay > need * 1.2, 'im Winter fressen sie mehr');
});

test('Wolf: holt ein Ferkel aus dem Auslauf – im Koben sind die Schweine sicher', () => {
  const mk = () => { const g = withPigs({ cows: 0, clock: 9 }, 3, 20); g.S().kampf.next = 1e9; return g; };
  const g = mk(), lost = events(g, 'pig:lost');
  g.pigs.forEach(p => { p.kg = 20; });
  const near = g.Sim.localToWorld(g.sty, 0, g.BUILDINGS.saustall.size[1] / 2 + 6);
  g.Sim.kampf.spawn('wolf', 1, { x: near[0], z: near[1], quiet: true });
  assert.ok(g.run(120, () => lost.length > 0) >= 0, 'der Wolf reißt ein Ferkel');
  assert.equal(lost[0][1], 'wolf'); assert.equal(g.Sim.stat('sau.wolf'), lost.length);
  assert.ok(g.toasts.some(t => /Wolf hat ein Ferkel/.test(t)));
  // eingesperrt: nichts zu holen
  const h = mk(), lost2 = events(h, 'pig:lost');
  h.Sim.sau.setShut(h.sty.id, true); assert.ok(h.run(60, () => h.pigs.every(p => p.st === 'in')) >= 0);
  const n2 = h.Sim.localToWorld(h.sty, 0, h.BUILDINGS.saustall.size[1] / 2 + 6);
  h.Sim.kampf.spawn('wolf', 2, { x: n2[0], z: n2[1], quiet: true });
  h.run(120); assert.equal(lost2.length, 0, 'im Koben passiert ihnen nichts'); assert.equal(h.Sim.sau.pigs().length, 3);
  // große Sauen sind dem Wolf zu wehrhaft
  const b = mk(), lost3 = events(b, 'pig:lost'); b.pigs.forEach(p => { p.kg = 100; }); b.Sim.sau.setShut(b.sty.id, false);
  const n3 = b.Sim.localToWorld(b.sty, 0, b.BUILDINGS.saustall.size[1] / 2 + 6);
  b.Sim.kampf.spawn('wolf', 1, { x: n3[0], z: n3[1], quiet: true }); b.run(90);
  assert.equal(lost3.length, 0);
});

test('Frischfleisch verdirbt bei laufendem Jahr schnell, Speck nicht – Verdorbenes geht an die Schweine', () => {
  const g = boot(start({ seasons: true, res: { taler: 100, bretter: 60, proviant: 900, fleisch: 12, speck: 12, schmalz: 6 } }));
  g.run(DAY * 1.6);
  assert.ok(g.Sim.stat('spoiled.fleisch') >= 6, 'das meiste Fleisch ist nach gut einem Tag verdorben: ' + g.Sim.stat('spoiled.fleisch'));
  assert.equal(g.Sim.stat('spoiled.speck'), 0); assert.equal(g.S().res.speck, 12); assert.equal(g.S().res.schmalz, 6);
  assert.equal(g.Sim.stat('sau.reste'), 0, 'ohne Schweine ist es einfach verloren');
  const h = withPigs({ seasons: true, res: { taler: 100, bretter: 60, proviant: 900, fleisch: 12 } }, 2);
  h.Sim.setStaff(h.Sim.builtOf('sennerei')[0].id, 0);
  h.run(DAY * 1.6);
  assert.ok(h.Sim.stat('spoiled.fleisch') >= 6); assert.ok(h.Sim.stat('sau.reste') >= 3, 'Verdorbenes landet im Trog');
  assert.ok(h.pigs.some(p => p.kg > h.P.kgStart + 1), 'und macht die Schweine satt');
  // ohne Jahreslauf verdirbt nichts
  const t = boot(start({ res: { taler: 100, bretter: 60, proviant: 900, fleisch: 12 } })); t.run(DAY * 1.6); assert.equal(t.Sim.stat('spoiled.fleisch'), 0);
});

test('Räucherkammer: aus Fleisch und Holz wird über Zeit Speck – ohne Holz nicht', () => {
  const g = boot(start({ res: { taler: 100, bretter: 40, proviant: 900, fleisch: 9 } })), P = g.BALANCE.sau, smoked = events(g, 'smoked');
  g.Sim.setStaff(g.Sim.builtOf('holzfaeller')[0].id, 0);
  const b = g.put('raeucherkammer', 20, 24), cap = g.BUILDINGS.raeucherkammer.smoke;
  assert.ok(g.run(30, () => !!b.worker) >= 0, 'ein Selcher tritt an'); assert.equal(g.BUILDINGS.raeucherkammer.worker, 'Selcher');
  assert.ok(g.run(300, () => g.Sim.sau.smokehouse(b.id).hams.length >= cap) >= 0, 'er hängt Fleisch in den Rauch');
  let s = g.Sim.sau.smokehouse(b.id);
  assert.equal(s.slots, cap); assert.equal(s.raw, cap); assert.ok(s.fuel > 0 && s.smoking, 'es raucht');
  assert.equal(g.S().res.fleisch, 9 - cap, 'mehr als Haken da sind, hängt nicht'); assert.ok(g.S().res.bretter < 40, 'Holz ist nachgelegt');
  assert.equal(g.S().res.speck, 0, 'Speck braucht Zeit');
  const t0 = g.S().t;
  assert.ok(g.run(P.smokeTime * 2, () => g.S().res.speck >= cap) >= 0, 'nach der Räucherzeit ist der Speck fertig');
  assert.ok(g.S().t - t0 > P.smokeTime * 0.6, 'das dauert'); assert.equal(g.Sim.stat('produced.speck'), cap); assert.ok(smoked.length >= 1);
  assert.ok(g.run(P.smokeTime * 2, () => g.S().res.speck >= 9) >= 0, 'auch der Rest wird geräuchert');
  assert.equal(g.S().res.fleisch, 0);
  const wood = g.Sim.stat('sau.holz'); assert.ok(wood >= 4, 'Räuchern verbraucht spürbar Holz: ' + wood); assert.equal(40 - g.S().res.bretter, wood);
  // Nachts glimmt es weiter
  g.S().res.fleisch = 3; assert.ok(g.run(300, () => g.Sim.sau.smokehouse(b.id).hams.length === 3) >= 0);
  g.S().clock = 22; const p0 = g.Sim.sau.smokehouse(b.id).hams[0]; g.run(40); assert.ok(g.Sim.sau.smokehouse(b.id).hams[0] > p0, 'auch nachts räuchert es');
  // ohne Holz
  const h = boot(start({ res: { taler: 100, bretter: 0, proviant: 900, fleisch: 6 } }));
  h.Sim.setStaff(h.Sim.builtOf('holzfaeller')[0].id, 0);
  const c = h.put('raeucherkammer', 20, 24);
  h.run(200);
  assert.equal(h.S().res.speck, 0); assert.equal(h.Sim.stat('produced.speck'), 0);
  assert.match(workerOf(h, c).status, /Kein Holz/); assert.ok(h.Sim.sau.smokehouse(c.id).hams.every(x => x === 0));
  h.S().res.bretter = 30; assert.ok(h.run(P.smokeTime * 2.5, () => h.S().res.speck >= 6) >= 0, 'mit Holz geht es los');
  // ohne Holzfäller bleiben die Bretter für eine neue Hütte liegen
  const k = boot(start({ res: { taler: 100, bretter: 4, proviant: 900, fleisch: 6 } })); k.Sim.setStaff(k.Sim.builtOf('holzfaeller')[0].id, 0);
  k.put('raeucherkammer', 20, 24); k.run(200); assert.equal(k.S().res.bretter, 4);
});

test('Speck: essbar, beim Händler verkaufbar, Brettljause im Gasthaus, Speckknödel in der Küche', () => {
  const g = boot(start({ res: { taler: 0, bretter: 60, proviant: 0, speck: 10, mehl: 10 } }));
  // essbar
  g.run(g.BALANCE.eatInterval + 5); assert.ok(g.S().res.speck < 10, 'ohne anderes Essen wird Speck gegessen'); assert.ok(g.S().fed > 0.9);
  // verkaufbar
  g.S().res.speck = 10; g.S().res.proviant = 900; g.Sim.spawnTrader();
  assert.ok(g.run(300, () => g.S().trader && g.S().trader.state === 'waiting') >= 0);
  assert.ok(g.S().trader.prices.speck >= g.BALANCE.prices.speck * 0.85);
  assert.equal(g.Sim.sell('speck', 4), 4); assert.equal(g.Sim.stat('sold.speck'), 4); assert.ok(g.S().res.taler >= 4 * 13);
  // Karte des Gasthauses
  const inn = g.put('wirtshaus', 4, 30); g.run(5, () => !!inn.worker);
  const m = g.Sim.gaeste.menu().find(x => x.res === 'speck');
  assert.ok(m && m.dish && m.on && m.stock === 6, 'Speck steht als Gericht auf der Karte'); assert.ok(m.price > g.BALANCE.prices.speck, 'im Gasthaus bringt er mehr');
  assert.ok(g.Sim.gaeste.dishes().includes('speck'));
  for (const k of ['milch', 'sirup', 'kaese', 'bergkaese']) g.Sim.gaeste.setServe(k, false);
  const paid = events(g, 'guest:paid'); g.Sim.gaeste.spawn(1, { arrived: true, goal: 'einkehr' });
  assert.ok(g.run(90, () => paid.length > 0) >= 0, 'ein Gast bestellt die Brettljause'); assert.ok(g.S().res.speck < 6);
  // Küche: Speckknödel
  assert.ok(g.Sim.hof.recipes().some(r => r.id === 'knoedel'), 'mit Speck im Haus kennt die Küche das Rezept');
  const k = g.put('kueche', -20, 12); for (const r of ['schmarrn', 'kuchen', 'nocken', 'braten']) g.Sim.hof.setRecipe(k.id, r, false);
  g.S().res.speck = 4; g.S().res.ei = 10;
  assert.ok(g.run(400, () => g.Sim.stat('produced.knoedel') >= 2) >= 0, 'die Köchin dreht Speckknödel');
  const food = Object.fromEntries(g.FOOD); assert.ok(food.knoedel * 2 > food.speck + food.ei, 'Knödel sättigen mehr als ihre Zutaten');
});

test('Küche: Abfälle gehen in den Trog, Schweinsbraten aus Fleisch und Schmalz', () => {
  const g = withPigs({ res: { taler: 100, bretter: 60, proviant: 900, fleisch: 8, schmalz: 4 } }, 2);
  g.Sim.setStaff(g.Sim.builtOf('sennerei')[0].id, 0);
  const k = g.put('kueche', -20, 12); for (const r of ['schmarrn', 'kuchen', 'nocken', 'knoedel']) g.Sim.hof.setRecipe(k.id, r, false);
  assert.ok(g.run(600, () => g.Sim.stat('produced.braten') >= 2) >= 0, 'es gibt Schweinsbraten');
  assert.ok(g.Sim.stat('sau.reste') >= 2 * g.P.scraps - 1e-9, 'Küchenabfälle landen im Trog');
});

test('Waldmast: im Herbst fressen die Schweine unter den Bäumen, wenn Wald beim Stall steht', () => {
  const g = boot(start({ clock: 9 }));
  // am Waldrand im Westen
  const t = g.World.trees.slice(0, g.World.playTreeCount).map(q => [q, g.Sim.X.treesNear(q.x, q.z, 12).length]).sort((a, b) => b[1] - a[1])[0][0];
  const sty = g.put('saustall', t.x, t.z), P = g.BALANCE.sau, p = g.Sim.sau.addPig(sty.id, { kg: 40 });
  g.Sim.setStaff(g.Sim.builtOf('sennerei')[0].id, 0);
  assert.ok(g.Sim.X.treesNear(sty.x, sty.z, P.mast.radius).length >= P.mast.trees, 'der Stall steht am Wald');
  assert.equal(g.Sim.sau.feed().mast, false, 'im Sommer keine Waldmast');
  g.S().season = 'herbst';
  assert.equal(g.Sim.sau.feed().mast, true); assert.ok(g.Sim.sau.feed().perDay < P.feedPerDay);
  days(g, 1, false);
  assert.ok(p.kg > 40 + P.growPerDay * P.mast.share * 0.4, 'allein vom Wald nimmt es zu: ' + p.kg.toFixed(1));
  // fern vom Wald hilft der Herbst nicht
  const h = withPigs({ clock: 9 }, 1, 40); h.Sim.setStaff(h.Sim.builtOf('sennerei')[0].id, 0); h.S().season = 'herbst';
  for (const i of h.Sim.X.treesNear(h.sty.x, h.sty.z, P.mast.radius + 2)) { h.S().trees[i] = -2; h.Bus.emit('tree:clear', i); }
  h.run(8); assert.equal(h.Sim.sau.feed().mast, false); days(h, 1, false); assert.ok(h.pigs[0].kg <= 40.01);
});

test('Geruch: ein belegter Saustall drückt die Unterkunft naher Wohnhäuser und die Laune der Gäste', () => {
  const g = boot(start()), P = g.BALANCE.sau;
  const sty = g.put('saustall', 34, 26);
  let spot = null; for (let a = 0; a < 6.28 && !spot; a += 0.2) { const x = Math.round(sty.x + Math.cos(a) * 13), z = Math.round(sty.z + Math.sin(a) * 13); if (g.Sim.canPlace('wohnhuette', x, z, 0, { ignoreAlm: true }).ok) spot = [x, z]; }
  const near = g.Sim.place('wohnhuette', spot[0], spot[1], 0, { free: true, instant: true }), far = g.S().buildings.find(b => b.type === 'wohnhuette' && Math.hypot(b.x - sty.x, b.z - sty.z) > P.stinkR + 5);
  g.run(10); assert.ok(!near.stink, 'ein leerer Stall riecht nicht');
  assert.equal(g.Sim.sau.smell(near.x, near.z), 0);
  for (let i = 0; i < 6; i++) g.Sim.sau.addPig(sty.id);
  g.run(10);
  assert.ok(near.stink > 2 && near.stink <= P.stinkComfort, 'nahes Wohnhaus: Abzug ' + near.stink); assert.ok(!far.stink, 'mit Abstand riecht man nichts');
  assert.ok(g.Sim.sau.smell(sty.x + 4, sty.z) > g.Sim.sau.smell(near.x, near.z), 'je näher, desto schlimmer');
  assert.equal(g.Sim.sau.smell(sty.x + P.stinkR + 1, sty.z), 0);
  // wirkt auf das Bedürfnis Unterkunft
  const q = boot(start()), wh = q.S().buildings.find(b => b.type === 'wohnhuette' && q.S().agents.some(a => a.home === b.id));
  let sp = null; for (let a = 0; a < 6.28 && !sp; a += 0.2) { const x = Math.round(wh.x + Math.cos(a) * 12), z = Math.round(wh.z + Math.sin(a) * 12); if (q.Sim.canPlace('saustall', x, z, 0, { ignoreAlm: true }).ok) sp = [x, z]; }
  const qs = q.Sim.place('saustall', sp[0], sp[1], 0, { free: true, instant: true });
  q.run(40); const h0 = q.S().needs.housing;
  for (let i = 0; i < 6; i++) q.Sim.sau.addPig(qs.id);
  q.run(40); assert.ok(wh.stink > 0 && q.S().needs.housing < h0 - 1.5, `die Unterkunft leidet (${h0.toFixed(1)} → ${q.S().needs.housing.toFixed(1)})`);
  assert.ok(q.toasts.some(t => /stinkt bis in die Stube/.test(t)), 'der Spieler erfährt, woran es liegt');
  // Gäste
  let ip = null; for (let r = 13; r < 20 && !ip; r += 2) for (let w = 0; w < 6.28 && !ip; w += 0.2) { const x = Math.round(sty.x + Math.cos(w) * r), z = Math.round(sty.z + Math.sin(w) * r); if (g.Sim.canPlace('wirtshaus', x, z, 0, { ignoreAlm: true }).ok) ip = [x, z]; }
  const inn = g.Sim.place('wirtshaus', ip[0], ip[1], 0, { free: true, instant: true }); g.run(5, () => !!inn.worker);
  assert.ok(g.Sim.sau.smell(inn.x, inn.z) > 0.05, 'das Gasthaus steht im Geruch');
  const [a] = g.Sim.gaeste.spawn(1, { arrived: false, goal: 'einkehr' }); const m0 = a.mood;
  g.Bus.emit('guest:arrived', a, inn); assert.ok(a.mood < m0, 'der Gast rümpft die Nase');
  assert.ok(g.toasts.some(t => /rümpfen die Nase/.test(t)));
  // Abriss: der Geruch vergeht
  g.Sim.demolish(sty.id); g.run(10); assert.ok(!near.stink);
});

test('Funkenflug: Vorwarnung, Abdecken wendet den Brand ab – sonst brennt die Räucherkammer', () => {
  const g = boot(start({ res: { taler: 100, bretter: 40, proviant: 900, fleisch: 6 } })), P = g.BALANCE.sau;
  const b = g.put('raeucherkammer', 20, 24); g.S().kampf.next = 1e9;
  g.run(200, () => g.Sim.sau.smokehouse(b.id).smoking);
  assert.equal(g.Sim.sau.spark(b.id, 20), true); assert.ok(g.Sim.sau.smokehouse(b.id).glut > 0);
  assert.ok(g.toasts.some(t => /Funken stieben/.test(t)), 'der Spieler wird gewarnt');
  g.run(8); assert.ok(!(b.fire > 0), 'noch brennt nichts');
  g.Sim.sau.setSafe(b.id, true); g.run(2);
  assert.equal(g.Sim.sau.smokehouse(b.id).glut, 0); g.run(40); assert.ok(!(b.fire > 0), 'abgedeckt: kein Brand');
  // abgedeckt ruht das Räuchern bei starkem Wind, bei ruhiger Luft nicht
  g.S().weather.wind = 2.2; g.S().weather.type = 'storm'; g.S().weather.t = 1e9; g.run(1);
  assert.equal(g.Sim.sau.smokehouse(b.id).paused, 'wind'); assert.equal(g.Sim.sau.smokehouse(b.id).smoking, false);
  g.Sim.setWeather('clear'); g.run(60); assert.equal(g.Sim.sau.smokehouse(b.id).paused, '');
  // ohne Eingreifen brennt es
  g.Sim.sau.setSafe(b.id, false); g.Sim.sau.spark(b.id, 6);
  assert.ok(g.run(30, () => b.fire > 0) >= 0, 'nach der Vorwarnzeit brennt das Dach'); assert.equal(g.Sim.stat('sau.funken'), 1);
  assert.ok(g.Sim.events.burning().some(q => q.id === b.id));
  // von selbst nur im Endlosspiel
  const m = boot(start({ res: { taler: 100, bretter: 40, proviant: 900, fleisch: 6 } })); const c = m.put('raeucherkammer', 20, 24);
  m.run(200, () => m.Sim.sau.smokehouse(c.id).smoking); P.spark.chance = 1e6; m.S().weather.wind = 2.5; m.S().weather.type = 'storm'; m.S().weather.t = 1e9; m.S().weather.then = null;
  m.run(20); assert.equal(m.Sim.sau.smokehouse(c.id).glut, 0, 'in einer Mission fliegen keine Funken von selbst');
});

test('Rotlauf: krank nimmt das Schwein ab, lässt sich nicht schlachten, Medizin heilt', () => {
  const g = withPigs({ res: { taler: 100, bretter: 60, proviant: 900, medizin: 1 } }, 2, 100), sick = events(g, 'pig:sick');
  g.run(DAY); assert.equal(sick.length, 0, 'in einer Mission bricht nichts von selbst aus');
  const p = g.Sim.sau.sicken(g.pigs[0].id); assert.equal(p, g.pigs[0]); assert.ok(p.sick > 0);
  assert.equal(g.Sim.sau.slaughter(p.id), 0, 'ein krankes Tier wird nicht geschlachtet');
  const kg = p.kg; days(g, 0.4, true); assert.ok(p.kg < kg, 'es nimmt ab');
  assert.equal(g.Sim.sau.treat(p.id), true); assert.ok(!p.sick); assert.equal(g.S().res.medizin, 0);
  assert.equal(g.Sim.sau.treat(g.pigs[1].id), false);
  assert.equal(g.Sim.sau.sicken(p.id), null, 'danach ist es eine Weile gefeit');
});

test('Abriss räumt auf: Schweine ziehen um oder laufen davon, Speck am Haken kommt zurück', () => {
  const g = withPigs({ res: { taler: 100, bretter: 60, proviant: 900, fleisch: 4 } }, 4, 60), lost = events(g, 'pig:lost');
  const s2 = g.put('saustall', -30, 44); g.Sim.sau.addPig(s2.id); g.Sim.sau.addPig(s2.id); g.Sim.sau.addPig(s2.id);
  g.run(30); g.Sim.sau.slaughter(g.pigs[0].id);
  assert.equal(g.Sim.demolish(g.sty.id), true);
  assert.equal(lost.length, 1, 'für ein Schwein war kein Platz mehr'); assert.equal(lost[0][1], 'abriss');
  assert.equal(g.Sim.sau.pigs().length, 6); assert.ok(g.Sim.sau.pigs().every(p => p.stall === s2.id));
  assert.ok(g.toasts.some(t => /ohne Stall davongelaufen/.test(t)));
  g.run(120); assert.ok(g.S().agents.every(a => !a.plan.some(st => st.b === g.sty.id)), 'niemand plant mehr für den alten Stall');
  assert.equal(g.Sim.demolish(s2.id), true); assert.equal(g.Sim.sau.pigs().length, 0);
  g.run(60); assert.equal(g.S().res.molke, 0, 'ohne Saustall bleibt keine Molke liegen');
  // Räucherkammer
  const b = g.put('raeucherkammer', 20, 24);
  assert.ok(g.run(300, () => g.Sim.sau.smokehouse(b.id).hams.length === 4) >= 0);
  b.hams[0] = 1;
  g.Sim.demolish(b.id); assert.equal(g.S().res.fleisch, 3); assert.equal(g.S().res.speck, 1);
  g.run(60);
});

test('Speichern und Laden: Schweine, Trog und Räucherkammer bleiben erhalten', () => {
  const g = withPigs({ res: { taler: 100, bretter: 60, proviant: 900, fleisch: 6 } }, 4, 70);
  const b = g.put('raeucherkammer', 20, 24); g.Sim.sau.setSow(g.pigs[0].id, true); g.Sim.sau.setAuto(g.sty.id, { on: true, kg: 120, keep: 2 }); g.Sim.sau.setSafe(b.id, true);
  g.run(300, () => { fill(g); });
  const json = g.Sim.serialize(), snap = JSON.parse(json);
  const h = boot(start()); h.Sim.load(json);
  assert.equal(h.Sim.sau.pigs().length, 4); assert.deepEqual(h.Sim.sau.pigs().map(p => [p.name, Math.round(p.kg), p.sow, p.st]), snap.pigs.map(p => [p.name, Math.round(p.kg), p.sow, p.st]));
  const sty = h.S().buildings.find(q => q.type === 'saustall'), rk = h.S().buildings.find(q => q.type === 'raeucherkammer');
  assert.deepEqual(h.Sim.sau.auto(sty.id), { on: true, kg: 120, keep: 2, cold: false });
  assert.deepEqual(h.Sim.sau.smokehouse(rk.id).hams.map(x => +x.toFixed(3)), snap.buildings.find(q => q.type === 'raeucherkammer').hams.map(x => +x.toFixed(3)));
  assert.equal(h.Sim.sau.smokehouse(rk.id).safe, true);
  assert.ok(h.run(DAY, () => { fill(h); return h.S().res.speck >= 3; }) >= 0, 'nach dem Laden wird weitergeräuchert');
  assert.ok(h.Sim.sau.pigs().every(p => p.kg > 70), 'und weitergemästet');
  assert.doesNotThrow(() => JSON.parse(h.Sim.serialize()));
});

test('Alte Spielstände: fehlende Felder werden ergänzt, der Stand von vor dem Modul läuft weiter', () => {
  const saved = JSON.parse(readFileSync(new URL('./fixtures/stand-v1.json', import.meta.url), 'utf8'));
  const g = boot(start()); g.Sim.load(saved.sim);
  assert.deepEqual(g.S().pigs, []); assert.ok(g.S().sau && g.S().sau.stage === 0);
  for (const k of ['molke', 'fleisch', 'schmalz', 'speck', 'knoedel', 'braten']) assert.equal(g.S().res[k], 0);
  g.run(120);
  // Stand ohne die Felder des Moduls, aber mit laufendem Händler
  const h = boot(start()); h.Sim.spawnTrader(); h.run(5);
  const old = JSON.parse(h.Sim.serialize()); delete old.pigs; delete old.sau; for (const k of ['molke', 'fleisch', 'schmalz', 'speck', 'knoedel', 'braten']) { delete old.res[k]; delete old.trader.prices[k]; }
  const k = boot(start()); k.Sim.load(JSON.stringify(old)); k.Sim.load(k.Sim.serialize());   // Migration ist mehrfach aufrufbar
  assert.ok(k.S().trader.prices.speck > 0, 'der Händler kennt den Speckpreis'); assert.deepEqual(k.S().pigs, []);
  const sty = k.put('saustall', 34, 22); k.Sim.sau.addPig(sty.id); k.run(60);
  // ein Schwein ohne Stall (beschädigter Stand) fliegt beim Laden heraus
  const bad = JSON.parse(k.Sim.serialize()); bad.pigs.push(Object.assign({}, bad.pigs[0], { id: 99999, stall: 424242 })); bad.buildings = bad.buildings.filter(b => b.type !== 'saustall');
  const m = boot(start()); m.Sim.load(JSON.stringify(bad)); assert.equal(m.S().pigs.length, 0); m.run(30);
});

test('Einbau: die Selchkammer im Almhaus räuchert wie die frei stehende', () => {
  const g = boot(start({ res: { taler: 100, bretter: 60, proviant: 900, fleisch: 6 } }));
  g.S().unlocked.push('raeucherkammer');
  const alm = g.S().buildings.find(b => b.type === 'almhaus'), n = g.S().buildings.filter(b => !b.host).length;
  assert.ok(g.Sim.annexOptions(alm).some(o => o.type === 'raeucherkammer' && o.ok), 'lässt sich ins Almhaus einbauen');
  const b = g.Sim.addAnnex(alm.id, 'raeucherkammer'); assert.ok(b && b.host === alm.id);
  assert.equal(g.S().buildings.filter(q => !q.host).length, n, 'zählt nicht als eigenes Gebäude');
  assert.ok(g.run(120, () => b.prog >= 1 && !!b.worker) >= 0, 'fertig eingebaut und besetzt');
  assert.ok(g.run(g.BALANCE.sau.smokeTime * 2.5, () => g.S().res.speck >= 6) >= 0, 'es wird Speck geräuchert');
  // Funkenflug trifft das Wirtsgebäude
  g.S().res.fleisch = 3; g.run(200, () => g.Sim.sau.smokehouse(b.id).smoking);
  g.Sim.sau.spark(b.id, 0); assert.ok(alm.fire > 0, 'es brennt das Almhaus');
  g.Sim.events.extinguish(alm.id);
  // mit dem Haus geht der Einbau
  g.Sim.demolish(b.id); assert.ok(!g.S().buildings.includes(b)); g.run(30);
});

test('Große Karte: Schweinehaltung läuft auch dort', () => {
  const g = boot(start({ map: 'gross', res: { taler: 100, bretter: 60, proviant: 900, fleisch: 4 } }));
  const sty = g.put('saustall', 40, 30), rk = g.put('raeucherkammer', 30, 40);
  for (let i = 0; i < 5; i++) g.Sim.sau.addPig(sty.id, { kg: 30 + i * 15 });
  g.Sim.sau.setAuto(sty.id, { on: true, kg: 90, keep: 1 });
  assert.ok(g.run(DAY * 2, () => { fill(g); return g.S().res.speck >= 4 && g.Sim.stat('sau.geschlachtet') >= 1; }) >= 0, 'geschlachtet und geräuchert');
  for (const p of g.Sim.sau.pigs()) assert.ok(Math.hypot(p.x - sty.x, p.z - sty.z) < 20 && g.Terrain.inPlay(p.x, p.z));
  const far = g.put('saustall', g.Terrain.PLAY_R * 0.55, -g.Terrain.PLAY_R * 0.3); g.Sim.sau.addPig(far.id); g.run(120);
  assert.ok(g.Sim.sau.pigs().every(p => Number.isFinite(p.x) && Number.isFinite(p.z)));
});

test('Statistik für Missionsziele: Schweine halten, Molke verfüttern, Speck räuchern und verkaufen', () => {
  const g = withPigs({ res: { taler: 100, bretter: 60, proviant: 900 } }, 5, 95);
  const rk = g.put('raeucherkammer', 20, 24);
  assert.equal(g.Sim.sau.pigs().length, 5); assert.equal(g.Sim.stat('sau.max'), 5);
  g.Sim.sau.slaughter('ripe');
  assert.ok(g.run(DAY * 3, () => g.Sim.stat('produced.speck') >= 8 && g.Sim.stat('fed.molke') >= 1 || (g.Sim.stat('produced.speck') >= 8 && g.Sim.sau.pigs().length === 0)) >= 0);
  assert.ok(g.Sim.stat('sau.geschlachtet') >= 4);
  g.Sim.spawnTrader(); assert.ok(g.run(300, () => g.S().trader && g.S().trader.state === 'waiting') >= 0);
  g.Sim.sell('speck', 5); assert.equal(g.Sim.stat('sold.speck'), 5);
  assert.equal(g.Sim.stat('sau.max'), 5, 'der Höchststand bleibt stehen');
});
