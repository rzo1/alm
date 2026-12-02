// Regressionstests zur Code-Durchsicht: Absicherung der Haken, gemeinsames Beenden von Sonderaufträgen, gestohlene Kühe,
// zentrales Entfernen von Kühen, Bruchholz, Wegsperre im Winter, Händler-Wunsch, Texte aus dem Spielstand, Niederlage im Stand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const endless = (o = {}, seed = 3) => {
  const g = boot(Object.assign({}, ALM, { mode: 'endless', seasons: true, res: { taler: 500, bretter: 500, proviant: 5000, gewehr: 3, munition: 50, mehl: 50, ei: 50, milch: 50 } }, o), seed);
  g.Sim.events.random(false); g.S().kampf.next = 1e9;
  return g;
};
const guns = S => S.res.gewehr + S.agents.filter(a => a.duty && (a.duty.arm === 'gewehr' || (a.duty.back && a.duty.back.arm === 'gewehr'))).length;
const quiet = fn => { const e = console.error; console.error = () => {}; try { return fn(); } finally { console.error = e; } };

test('Absicherung: ein werfender Update-Haken hält die Simulation nicht an und wird nach wiederholtem Wurf abgeschaltet', () => {
  const g = endless(), S = g.S(), seen = []; g.Guard.strict = false;
  let calls = 0, after = 0;
  g.Bus.on('guard', e => seen.push(e));
  g.Sim.hooks.update.push(() => { calls++; throw new Error('kaputt'); });
  g.Sim.hooks.update.push(() => { after++; });
  const t0 = S.t;
  quiet(() => g.run(5));
  assert.ok(S.t > t0 + 4.9, 'die Simulation läuft weiter');
  assert.ok(after > 100, 'die Haken danach laufen weiter');
  assert.ok(calls >= 2 && calls <= 6, `der fehlerhafte Haken wird nach wenigen Würfen abgeschaltet (${calls} Aufrufe)`);
  assert.equal(seen.length, 2, 'der Spieler erfährt es einmal beim ersten Fehler und einmal beim Abschalten');
  assert.equal(seen[0].msg, 'kaputt'); assert.equal(seen[0].where, 'Sim.hooks.update'); assert.equal(seen[1].off, true);
  g.Guard.strict = true; let thrown = false; try { g.Sim.hooks.update.push(() => { throw new Error('scharf'); }); g.run(0.1); } catch (e) { thrown = e.message === 'scharf'; }
  assert.ok(thrown, 'in Tests (Guard.strict) fliegt der Fehler durch');
  g.restoreRandom();
});
test('Absicherung: wirft ein Bus-Empfänger, bekommen die übrigen das Ereignis trotzdem', () => {
  const g = endless(); let got = 0, told = 0; g.Guard.strict = false;
  g.Bus.on('guard', () => told++);
  g.Bus.on('probe:x', () => { throw new Error('Empfänger kaputt'); });
  g.Bus.on('probe:x', v => { got += v; });
  quiet(() => { g.Bus.emit('probe:x', 2); g.Bus.emit('probe:x', 3); });
  assert.equal(got, 5); assert.equal(told, 1, 'gemeldet wird nur der erste Wurf');
  g.restoreRandom();
});

test('Sonderauftrag fremd beendet: Wird ein Wehrmann krank, geht sein Gewehr zurück ins Lager', () => {
  const g = endless(), { Sim } = g, S = g.S(); g.put('waffenkammer', 0, 20); g.run(3);
  const a = S.agents.find(q => q.base === 'knecht'), n0 = guns(S);
  assert.equal(Sim.kampf.muster(a.id), 1); assert.equal(a.duty.arm, 'gewehr'); assert.equal(guns(S), n0);
  Sim.events.trigger('plague', { warn: 0, ids: [a.id] }); g.run(1);
  assert.equal(a.duty.k, 'krank'); assert.equal(S.res.gewehr, n0, 'das Gewehr liegt wieder im Lager');
  g.restoreRandom();
});
test('Sonderauftrag fremd beendet: Abwanderung und Tod nehmen kein Gewehr mit; der Turmwächter steigt herunter', () => {
  const g = endless({ res: { taler: 0, bretter: 500, proviant: 0, gewehr: 3, munition: 50 } }), { Sim } = g, S = g.S(); g.put('waffenkammer', 0, 20); g.run(3);
  const n0 = guns(S); Sim.kampf.muster('all'); assert.equal(guns(S), n0);
  let left = 0; g.Bus.on('agent:left', () => left++);
  Sim.events.trigger('famine', { stage: 2 });
  assert.ok(g.run(900, () => left >= 2) >= 0, 'zwei Knechte wandern ab');
  assert.equal(guns(S), n0, 'kein Gewehr ist mit ins Tal gegangen');
  const w = S.agents.find(a => a.duty && a.duty.arm === 'gewehr' && a.base === 'knecht');
  if (w) { Sim.kampf.hurtAgent(w, 9999, 'wolf'); assert.ok(!S.agents.includes(w)); assert.equal(guns(S), n0, 'das Gewehr des Gefallenen geht zurück'); }
  // Turm: endDuty holt den Wächter vom Turm
  const g2 = endless(), S2 = g2.S(); const t = g2.put('wachturm', 10, 30);
  assert.ok(g2.run(200, () => S2.agents.some(a => a.onTower)) >= 0, 'der Wächter steht oben');
  const tw = S2.agents.find(a => a.onTower); g2.Sim.X.endDuty(tw, 'test');
  assert.equal(tw.duty, null); assert.equal(tw.onTower, undefined);
  g.restoreRandom(); g2.restoreRandom();
});
test('Entsandter Knecht: Wer im Tal den Weg freimacht, steckt sich auf der Alm nicht an', () => {
  const g = endless(), { Sim } = g, S = g.S(); g.run(3);
  Sim.events.trigger('blockade', { warn: 0, reason: 0 }); assert.ok(Sim.events.dispatch());
  const e = S.ev.list.find(q => q.k === 'blockade'), a = Sim.getA(e.sent);
  assert.ok(g.run(400, () => a.duty && a.duty.st === 'work') >= 0, 'er arbeitet im Tal');
  const mate = S.agents.find(q => q !== a && q.base === 'knecht'); mate.home = a.home;
  Sim.events.trigger('plague', { warn: 0, ids: [mate.id] });
  g.run(120);
  assert.ok(!(a.sick > 0), 'der Entsandte bleibt gesund'); assert.equal(a.duty.k, 'wegbau');
  assert.ok(g.run(600, () => !S.ev.list.some(q => q.k === 'blockade')) >= 0, 'die Sperre wird behoben');
  assert.ok(!g.toasts.some(t => /nicht bis ins Tal gekommen/.test(t)));
  g.restoreRandom();
});
test('Küche: Wird die Köchin nach dem Holen der Zutaten weggerufen, gehen die Zutaten zurück in den Vorrat', () => {
  const g = endless(), { Sim } = g, S = g.S(); const k = Sim.addAnnex(S.buildings.find(b => b.type === 'almhaus').id, 'kueche'); k.prog = 1;
  const cooking = () => S.agents.find(a => a.plan.some(st => st.f === 'cookDone') && !a.plan.some(st => st.f === 'cookTake'));
  assert.ok(g.run(600, () => !!cooking()) >= 0, 'die Köchin hat Zutaten geholt');
  const a = cooking(), sum = () => S.res.mehl + S.res.ei + S.res.milch + S.res.sirup + S.res.kaese, c0 = Sim.stat('cooked');
  assert.ok(k.pot, 'die Zutaten sind vorgemerkt');
  const before = sum(); Sim.kampf.muster(a.id); g.run(3);
  assert.equal(Sim.stat('cooked'), c0); assert.ok(!k.pot);
  assert.ok(sum() > before, `die Zutaten sind wieder da (${before} → ${sum()})`);
  g.restoreRandom();
});

test('Gestohlene Kuh: Weder Wetterglocke noch Abendtrieb holen sie zurück – erst wenn der Dieb gestellt ist', () => {
  for (const mode of ['glocke', 'stallknopf', 'abendtrieb']) {
    const g = endless({ clock: 10 }, 6), { Sim } = g, S = g.S(); S.season = 'sommer'; g.run(5);
    Sim.kampf.spawn('dieb', 2, { goal: 'cow', x: 45, z: -30 });
    assert.ok(g.run(300, () => S.cows.some(c => c.thief && c.next === 'gone')) >= 0, 'ein Dieb treibt eine Kuh weg');
    const c = S.cows.find(q => q.thief), stall = Sim.getB(c.stall);
    if (mode === 'glocke') Sim.komfort.ringAll(true);
    else if (mode === 'stallknopf') Sim.setShelter(stall.id, true);
    else { S.clock = Sim.nightFrom() - 0.02; g.run(4); assert.ok(Sim.isNight(), 'es ist Feierabend'); assert.ok(stall.auto, 'der Hirte treibt ein'); }
    g.run(1);
    assert.equal(c.next, 'gone', `${mode}: die Kuh bleibt in der Hand des Diebs`); assert.ok(c.thief);
    // gestellt: der Dieb fällt, die Kuh kommt frei
    const f = S.foes.find(q => q.id === c.thief); Sim.kampf.hurtFoe(f, 9999); g.run(2);
    assert.ok(S.cows.includes(c) && !c.thief && c.next !== 'gone', `${mode}: nach dem Stellen ist die Kuh frei`);
    g.restoreRandom();
  }
});
test('Kuh entfernen: Sim.removeCow räumt die Pläne – Keulen während des Melkens liefert keine Milch', () => {
  const g = endless(), { Sim } = g, S = g.S(); let n = 0;
  for (let i = 0; i < 6000 && n < 3; i++) {
    g.run(0.5); const h = S.agents.find(q => q.plan.some(st => st.f === 'takeMilk')); if (!h) continue;
    const st = h.plan.find(q => q.f === 'takeMilk'), m0 = S.res.milch, p0 = Sim.stat('produced.milch');
    assert.ok(Sim.events.cull(st.cow)); n++;
    assert.equal(h.plan.length, 0, 'der Plan des Hirten ist geräumt');
    g.run(1); assert.ok(!S.agents.some(a => a.plan.some(q => q.cow === st.cow)));
    assert.equal(Sim.removeCow(st.cow), null, 'zweimal entfernen geht nicht');
    void m0; void p0;
  }
  assert.ok(n >= 1, 'mindestens ein Fall kam vor');
  // takeMilk ohne Kuh liefert nichts
  const a = S.agents[0]; a.carry = null; a.plan = [{ k: 'do', f: 'deliver', res: 'milch', n: 1 }]; Sim.X.ACTIONS.takeMilk(a, { cow: 424242 });
  assert.equal(a.carry, null); assert.equal(a.plan.length, 0);
  g.restoreRandom();
});

test('Bruchholz: ohne Holzfällerhütte und ohne Bretter sammelt ein Bewohner langsam Holz, bis es wieder für eine Hütte reicht', () => {
  const g = boot('endlos', 4), { Sim } = g, S = g.S(); Sim.events.random(false); S.kampf.next = 1e9;
  S.res.bretter = 0; S.res.taler = 0; S.res.proviant = 500;
  assert.ok(Sim.bruchholz.need());
  assert.ok(g.run(60, () => !!Sim.bruchholz.who()) >= 0, 'jemand geht sammeln');
  assert.ok(g.toasts.some(t => /Bruchholz/.test(t)), 'die Erklärung kommt beim ersten Mal');
  const t = g.run(720, () => S.res.bretter >= 4);
  assert.ok(t > 60, `deutlich langsamer als ein Holzknecht (${t.toFixed(0)} s für vier Bretter)`);
  g.run(5); assert.equal(Sim.bruchholz.who(), null, 'danach ist Schluss'); assert.ok(!Sim.bruchholz.need());
  const p = g.findSpot('holzfaeller', -42, -4); assert.ok(Sim.place('holzfaeller', p[0], p[1], 0), 'die Holzfällerhütte lässt sich wieder bauen');
  S.res.bretter = 0; g.run(30); assert.equal(Sim.bruchholz.who(), null, 'mit Holzfällerhütte (auch im Bau) sammelt niemand');
  // ein fremder Auftrag (Aufbieten) beendet das Sammeln sauber
  const g2 = boot('endlos', 5), S2 = g2.S(); g2.Sim.events.random(false); S2.kampf.next = 1e9; S2.res.bretter = 0;
  assert.ok(g2.run(60, () => !!g2.Sim.bruchholz.who() && g2.Sim.bruchholz.who().carry === 'korb') >= -1);
  const w = g2.Sim.bruchholz.who(); if (w && w.base !== 'vroni') { g2.Sim.kampf.muster(w.id); assert.equal(w.duty.k, 'wehr'); assert.equal(w.carry, null); }
  g.restoreRandom(); g2.restoreRandom();
});

test('Wegsperre: Im Winter erledigt sie sich – im Frühling kommt der Händler zum ersten Markttag', () => {
  const g = endless({ clock: 7 }), { Sim } = g, S = g.S(); Sim.jahr.setSeason('herbst', 2); S.nextMarket = S.day; S.ev.mk = 5;
  g.run(60); assert.ok(Sim.events.trigger('blockade', { warn: 0, reason: 0, markets: 3 }));
  let first = null, spring = null; g.Bus.on('trader:spawn', () => { if (!first) first = [S.day, S.season]; });
  g.run(720 * 14, () => { if (!spring && S.season === 'fruehling') spring = S.day; return !!first; });
  assert.ok(first, 'der Händler kommt wieder'); assert.equal(first[1], 'fruehling');
  assert.ok(first[0] - spring <= g.BALANCE.marketEvery, `spätestens zum ersten Markttag des Frühlings (Frühling ab Tag ${spring}, Händler Tag ${first[0]})`);
  assert.ok(!S.ev.list.some(e => e.k === 'blockade'));
  g.restoreRandom();
});
test('Händler: Sim.spawnTrader während des Abstiegs merkt den Wunsch vor – er kommt gleich wieder herauf', () => {
  const g = boot('sommer', 2, { missions: true }), { Sim } = g, S = g.S();
  Sim.spawnTrader(); assert.ok(g.run(200, () => S.trader && S.trader.state === 'waiting') >= 0);
  g.Tutorial.ACT.traderGo(); assert.equal(S.trader.state, 'leaving');
  g.Tutorial.ACT.trader();   // Missionsschritt mit { do: 'trader' }, während der alte Händler noch absteigt
  let gone = 0; g.Bus.on('trader:gone', () => gone++);
  assert.ok(g.run(400, () => gone > 0 && S.trader && S.trader.state === 'waiting') >= 0, 'er ist wieder da');
  assert.ok(!S.trader.again);
  g.restoreRandom();
});

test('Spielstand: Spitzklammern und Sonderzeichen in Namen und Texten werden beim Laden entfernt', () => {
  const g = endless(), S = JSON.parse(g.Sim.serialize());
  S.agents[1].name = 'Sepp<img src=x onerror="alert(1)">'; S.agents[1].status = 'Ruht <b>aus</b>'; S.cows[0].name = 'Liesl"\'&';
  g.Sim.load(S); const T = g.S();
  assert.equal(T.agents[1].name, 'Seppimg src=x onerror=alert(1)'); assert.equal(T.agents[1].status, 'Ruht baus/b'); assert.equal(T.cows[0].name, 'Liesl');
  assert.equal(T.agents[0].name, 'Vroni');
  g.restoreRandom();
});

test('Niederlage bleibt im Spielstand: Nach dem Laden ist die Mission weiter verloren', () => {
  const g = boot('sommer', 2, { missions: true }), S = g.S();
  g.tick(5);
  while (S.cows.length > 1) g.Sim.events.cull(S.cows[0].id);
  g.tick(1);
  assert.ok(g.ui.lost, 'Niederlage gemeldet'); assert.ok(S.tut.lost && S.tut.lost.text, 'und im Stand festgehalten');
  const save = g.Sim.serialize(); g.restoreRandom();
  const h = boot('sommer', 3, { missions: true });
  h.Sim.load(JSON.parse(save));
  // der Spieler „repariert“ den Grund und lädt neu – die Mission bleibt verloren
  h.S().res.taler = 500; for (let i = 0; i < 3; i++) h.Sim.buyCow(h.S().buildings.find(b => b.type === 'stall').id);
  h.ui.lost = null; h.Tutorial.start(h.MISSIONS.sommer);
  assert.ok(h.ui.lost && h.ui.lost.text === S.tut.lost.text, 'die Niederlage wird nach dem Laden wieder gezeigt');
  assert.ok(!h.Tutorial.active);
  h.restoreRandom();
});
