// Kampagne II „Speck und Gaudi“: Datenprüfung der fünf Missionen, Startaufstellungen, neue Zielarten und Aktionen der Missionssteuerung,
// Besonderheiten (Läufer vom Xaver, saure Molke, Funkenflug, Speckdieb, Stallgeruch, Kritiker, Absage der Kapelle, Gewitter am Festabend),
// Niederlagen, Speichern/Laden mitten in jeder Mission und ein Logik-Durchlauf je Mission mit zwei Saaten.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';
import { makeApi, BOTS, playHeadless } from '../missionbot.mjs';

const IDS = ['sauwetter', 'rauch', 'wirt', 'musikanten', 'almfest'];
const mboot = (id, seed = 1) => boot(id, seed, { missions: true });
function playTo(g, id, stepId, max = 5000) {
  const A = makeApi(g, false);
  for (let t = 0; t < max; t += 2) { if (A.stepId() === stepId) return A; BOTS[id](A); g.tick(2); assert.ok(!g.ui.lost, 'unerwartete Niederlage: ' + (g.ui.lost && g.ui.lost.text)); }
  assert.fail(`Schritt ${stepId} nicht erreicht (steht bei ${A.stepId()})`);
}

test('Kampagne II: alle fünf Missionen sind eingetragen, vorhanden und haben ein Drehbuch', () => {
  const g = mboot('sauwetter');
  assert.equal(g.CAMPAIGNS[1].id, 'speck');
  assert.deepEqual(g.CAMPAIGNS[1].missions.map(m => m.id), IDS);
  for (const m of g.CAMPAIGNS[1].missions) { assert.ok(g.MISSIONS[m.id], m.id + ' fehlt'); assert.equal(g.MISSIONS[m.id].title, m.title); assert.equal(g.MISSIONS[m.id].id, m.id); assert.equal(g.MISSIONS[m.id].campaign, 'speck'); assert.equal(typeof BOTS[m.id], 'function'); }
  assert.match(g.MISSIONS.almfest.victory.outlook, /Schafe und Gletscher/, 'der Abschluss der Kampagne weist auf Kampagne III');
  assert.match(g.MISSIONS.markttag.victory.outlook, /Speck und Gaudi/, 'Kampagne I weist auf Kampagne II');
  g.restoreRandom();
});

test('Missionsdaten: Gebäude, Waren, Zielarten, Aktionen, Verweise und Texte stimmen', () => {
  const g = mboot('sauwetter'), { MISSIONS, BUILDINGS, BUILD_ORDER, RES, Tutorial, PORTRAITS, BALANCE } = g;
  const EVENTS = ['flood', 'avalanche', 'fire', 'plague', 'cattlePlague', 'famine'];
  for (const id of IDS) {
    const m = MISSIONS[id], at = `${id}`;
    assert.equal(m.diff, 'normal', `${at}: Schwierigkeit`); assert.equal(m.gaeste, true);
    for (const b of m.start.buildings) assert.ok(BUILDINGS[b.type] && !BUILDINGS[b.type].future, `${at}: Startgebäude ${b.type}`);
    for (const k in m.start.res) assert.ok(RES[k], `${at}: Startware ${k}`);
    for (const u of m.start.unlocked) assert.ok(BUILDINGS[u] && BUILD_ORDER.includes(u), `${at}: freigeschaltet ${u}`);
    for (const k in m.tradeGoals || {}) assert.ok(RES[k] && BALANCE.prices[k] > 0, `${at}: Handelsziel ${k} ist nicht verkäuflich`);
    assert.ok(m.victory && m.victory.title && m.victory.text && m.victory.stats, `${at}: Sieg-Text`);
    if (m.deadline) assert.ok(m.deadline.day >= 2 && m.deadline.text && m.deadline.label, `${at}: Stichtag`);
    for (const f of m.fail || []) assert.ok(typeof f.test === 'function' && f.text.length > 20, `${at}: Niederlage`);
    const acts = list => { for (const a of list || []) {
      assert.ok(Tutorial.ACT[a.do], `${at}: Aktion ${a.do}`);
      if (a.do === 'give') for (const k in a.res) assert.ok(RES[k], `${at}: give ${k}`);
      if (a.do === 'event') assert.ok(EVENTS.includes(a.ev), `${at}: Ereignis ${a.ev}`);
      if (a.do === 'spawn') { assert.ok(BALANCE.kampf.foes[a.kind] && a.n > 0, `${at}: Feind ${a.kind}`); if (a.opt && a.opt.res) assert.ok(RES[a.opt.res] && BALANCE.prices[a.opt.res] > 0, `${at}: Diebesgut ${a.opt.res}`); }
      if (a.do === 'weather') assert.ok(g.WEATHER[a.type] && (!a.then || g.WEATHER[a.then]), `${at}: Wetter ${a.type}`);
      if (a.do === 'season') assert.ok(g.SEASONS[a.to], `${at}: Jahreszeit ${a.to}`);
      if (a.do === 'call') assert.equal(typeof a.fn, 'function');
      if (a.do === 'pigs') assert.ok(a.kg.length && a.kg.every(k => k > 0 && k <= BALANCE.sau.kgMax), `${at}: Schweine`);
      if (a.do === 'guests') assert.ok(a.n > 0, `${at}: Gäste`);
      if (a.do === 'toast') assert.ok(a.text.length > 8);
    } };
    const says = lines => { for (const l of lines || []) { assert.ok(PORTRAITS[l.who], `${at}: Sprecher ${l.who}`); assert.ok(l.text && l.text.length > 8 && l.text.length < 260, `${at}: Dialogzeile (${l.text.length} Zeichen) „${l.text}“`); } };
    const unlocked = new Set(m.start.unlocked || []), ids = new Set();
    let chapter = 0;
    assert.ok(m.steps.length >= 5, `${at}: zu wenige Schritte`);
    for (const st of m.steps) {
      const sat = `${id}/${st.id}`;
      assert.ok(st.id && !ids.has(st.id), `${sat}: Schritt-Id doppelt`); ids.add(st.id);
      assert.ok(st.title && (st.chapter === chapter || st.chapter === chapter + 1), `${sat}: Kapitelnummer ${st.chapter} nach ${chapter}`); chapter = st.chapter;
      assert.ok(st.intro && st.intro.length, `${sat}: ohne Einleitung`); says(st.intro); says(st.outro);
      assert.ok(st.outro && st.outro.length, `${sat}: ohne Abschluss`);
      for (const u of st.unlock || []) { assert.ok(BUILDINGS[u] && BUILDINGS[u].cost && BUILD_ORDER.includes(u), `${sat}: Freischaltung ${u}`); unlocked.add(u); }
      acts(st.onStart); acts(st.onComplete);
      for (const t of st.timers || []) { assert.ok(t.id && t.do && t.do.length, `${sat}: Zeitgeber`); acts(t.do); if (t.after) assert.ok(st.goals.some(q => q.id === t.after), `${sat}: Zeitgeber nach unbekanntem Ziel ${t.after}`); }
      const gids = new Set();
      assert.ok(st.goals && st.goals.length, `${sat}: ohne Ziele`);
      for (const q of st.goals) {
        const gat = `${sat}/${q.id}`;
        assert.ok(q.id && !gids.has(q.id), `${gat}: Ziel-Id doppelt`); gids.add(q.id);
        assert.ok(Tutorial.CHECK[q.type], `${gat}: Zielart ${q.type}`);
        assert.ok(q.text && q.text.length > 8, `${gat}: Zieltext`);
        if (q.after) assert.ok(st.goals.some(o => o.id === q.after), `${gat}: after ${q.after} unbekannt`);
        if (q.b) { assert.ok(BUILDINGS[q.b], `${gat}: Gebäude ${q.b}`); if (BUILDINGS[q.b].cost) assert.ok(unlocked.has(q.b), `${gat}: ${q.b} ist an dieser Stelle noch nicht freigeschaltet`); }
        if (q.type === 'res') assert.ok(RES[q.key], `${gat}: Ware ${q.key}`);
        if (q.type === 'fn') assert.equal(typeof q.test, 'function');
        if (q.type === 'evDone') assert.ok(EVENTS.includes(q.ev), `${gat}: Ereignis ${q.ev}`);
        if (q.type === 'fest') assert.ok(BALANCE.gaudi.feste[q.art] && q.min > 0 && q.min <= 100, `${gat}: Fest ${q.art}`);
        if (q.type === 'ruf' || q.type === 'moral' || q.type === 'pigs') assert.ok(q.n > 0 && q.n <= 100, `${gat}: Schwelle ${q.n}`);
        if (typeof q.mark === 'string') assert.match(q.mark, /^(trader|agent|foe|agent:(sepp|vroni)|building:[a-z_]+)$/, `${gat}: Markierung ${q.mark}`);
        if (typeof q.mark === 'string' && q.mark.startsWith('building:')) assert.ok(BUILDINGS[q.mark.slice(9)], `${gat}: Markierung ${q.mark}`);
        const bb = q.hl && q.hl.match(/data-build="([a-z_]+)"/); if (bb) assert.ok(unlocked.has(bb[1]), `${gat}: Hervorhebung zeigt auf ${bb[1]}, das noch nicht in der Bauleiste steht`);
        const ax = q.hl && q.hl.match(/data-act="annex:([a-z_]+)"/); if (ax) assert.ok(BUILDINGS[ax[1]].annexOf && unlocked.has(ax[1]), `${gat}: Einbau ${ax[1]}`);
      }
    }
  }
  g.restoreRandom();
});

test('Startaufstellungen: jede Mission lässt sich erzeugen, läuft fehlerfrei an und hält die Regeln der Alm ein', () => {
  for (const id of IDS) {
    const g = mboot(id), S = g.Sim.S, m = g.MISSIONS[id];
    assert.equal(S.mission, id); assert.equal(S.mode, 'tutorial'); assert.equal(S.diff, 'normal');
    for (const b of m.start.buildings) assert.ok(S.buildings.some(q => q.type === b.type && q.x === b.x && q.z === b.z), `${id}: ${b.type} steht nicht, wo es soll`);
    g.tick(300);
    assert.ok(!g.ui.lost, `${id}: Niederlage nach fünf Minuten Nichtstun`);
    for (const a of g.Sim.almen.list()) { assert.ok(a.main <= a.mainMax, `${id}: ${a.name} hat ${a.main} Hauptgebäude`); assert.ok(a.pastures <= a.pastureMax, `${id}: ${a.name} Weiden`); assert.ok(a.founded); }
    const home = g.Sim.almen.list().find(a => a.home);
    assert.ok(home.main + (S.buildings.some(b => b.type === 'saustall' && b.x < 0) ? 0 : 1) <= home.mainMax, `${id}: auf der Heimalm ist Platz für den Saustall`);
    for (const b of S.buildings) {
      if (g.BUILDINGS[b.type].worker) assert.ok(b.worker, `${id}: ${b.type} hat zu Beginn keinen Arbeiter`);
      if (b.type === 'stall') assert.ok(S.cows.filter(c => c.stall === b.id).length <= g.BUILDINGS.stall.cows, `${id}: Stall überfüllt`);
      if (b.type === 'saustall') assert.ok(S.pigs.filter(p => p.stall === b.id).length <= g.BUILDINGS.saustall.pigs, `${id}: Saustall überfüllt`);
    }
    assert.ok(S.agents.every(a => a.home && g.Sim.getB(a.home)), `${id}: Bewohner ohne Bett`);
    assert.ok(S.agents.length <= g.Sim.housing().cap, `${id}: mehr Leute als Betten`);
    assert.ok(S.agents.some(a => !a.job && a.base !== 'vroni'), `${id}: es ist kein Knecht für neue Betriebe frei`);
    assert.ok(S.cows.length === (m.start.cows || 0) && S.cows.every(c => c.stall), `${id}: Kühe`);
    assert.ok(S.sat > 50, `${id}: Zufriedenheit zu Beginn ${S.sat.toFixed(0)}`);
    assert.equal(S.tut.phase, 'goals');
    assert.ok(g.ui.view && g.ui.view.length, `${id}: Aufgabenliste leer`);
    assert.equal(g.Sim.stat('sau.verendet'), 0, `${id}: in fünf Minuten verendet kein Schwein`);
    g.restoreRandom();
  }
});

test('Missionssteuerung: neue Zielarten pigs, ruf, moral, fest und Aktionen pigs, guests', () => {
  const g = mboot('almfest'), S = g.Sim.S, C = g.Tutorial.CHECK, A = g.Tutorial.ACT;
  const n = S.pigs.length;
  assert.deepEqual(C.pigs({ n }, S), [true, `${n} / ${n}`]); assert.equal(C.pigs({ n: n + 1 }, S)[0], false);
  A.pigs({ kg: [30] }); assert.equal(S.pigs.length, n + 1); assert.equal(Math.round(S.pigs[n].kg), 30);
  A.pigs({ kg: [30, 30, 30, 30, 30] }); assert.equal(S.pigs.length, g.BUILDINGS.saustall.pigs, 'mehr als der Stall fasst, kommt nicht');
  g.Sim.gaeste.setReputation(61.9);
  assert.deepEqual(C.ruf({ n: 62 }, S), [false, 'Ruf 61 / 62']); g.Sim.gaeste.setReputation(62); assert.equal(C.ruf({ n: 62 }, S)[0], true);
  assert.deepEqual(C.moral({ n: 90 }, S), [true, '100 %']);
  g.Sim.gaudi.setKater(1); assert.equal(C.moral({ n: 90 }, S)[0], false); assert.equal(C.moral({ n: 60 }, S)[0], true); g.Sim.gaudi.setKater(0);
  assert.equal(C.fest({ art: 'tanz', min: 50 }, S)[0], false, 'ohne Fest');
  const f = g.Sim.gaudi.start('tanz', { tafel: 1, gaeste: 4 }); assert.ok(f);
  assert.deepEqual(C.fest({ art: 'tanz', min: 1 }, S), [false, 'das Fest läuft']);
  const r = g.Sim.gaudi.finish();
  assert.equal(C.fest({ art: 'tanz', min: r.score }, S)[0], true); assert.equal(C.fest({ art: 'tanz', min: r.score + 1 }, S)[0], false); assert.equal(C.fest({ art: 'kirchweih', min: 1 }, S)[0], false);
  const before = S.guests.length;
  A.guests({ n: 1, opt: { goal: 'einkehr' }, name: 'Dr. Federl', flag: 'probe' });
  assert.equal(S.guests.length, before + 1); assert.equal(S.guests[before].name, 'Dr. Federl'); assert.equal(S.flags.probe, S.guests[before].id);
  g.restoreRandom();
});

test('Sauwetter: Der Xaver liefert vier Läufer in den fertigen Stall, die Molke kippt um, der Rotlauf kommt – und alles übersteht Nichtstun eine Weile', () => {
  const g = mboot('sauwetter'), S = g.Sim.S;
  assert.equal(S.pigs.length, 0); assert.ok(!S.flags.k2sau);
  S.pigs.length = 0; g.tick(5); assert.ok(!g.ui.lost, 'ohne gelieferte Schweine ist ein leerer Stall keine Niederlage');
  const A = playTo(g, 'sauwetter', 'molke');
  assert.equal(S.pigs.length, 4); assert.ok(S.flags.k2sau); assert.ok(S.pigs.every(p => p.kg > 50 && p.kg < 70)); assert.ok(S.res.molke >= 6);
  playTo(g, 'sauwetter', 'regen'); assert.equal(S.weather.type, 'rain');
  assert.ok(g.Sim.events.active('flood').length, 'das Hochwasser ist angekündigt');
  playTo(g, 'sauwetter', 'futter');
  assert.equal(Math.floor(S.res.molke), 0); assert.ok(g.Sim.builtOf('saustall').every(b => !b.trog), 'der Trog ist leer');
  playTo(g, 'sauwetter', 'rotlauf'); g.tick(8);
  assert.equal(S.pigs.filter(p => p.sick > 0).length, 1, 'genau ein Schwein hat den Rotlauf');
  // der Spieler tut zwei Minuten nichts: das kostet kein Schwein
  const n = S.pigs.length; g.tick(120); assert.equal(S.pigs.length, n); assert.ok(!g.ui.lost);
  playTo(g, 'sauwetter', 'herbst'); g.tick(3);
  assert.equal(S.season, 'herbst'); assert.equal(S.weather.type, 'clear');
  assert.equal(A.stepId(), 'herbst');
  g.restoreRandom();
});

test('Rauch überm Dach: Holzknechte warten im kahlen Arbeitsgebiet, Funkenflug lässt sich abdecken – oder es brennt, und der Dieb will den Speck', () => {
  const g = mboot('rauch'), S = g.Sim.S, hut = g.Sim.builtOf('holzfaeller')[0];
  assert.ok(hut.area, 'das Arbeitsgebiet ist zugewiesen'); assert.equal(g.Sim.wald.info(hut.id).trees, 0, '… und kahl');
  const ku = g.Sim.builtOf('kueche')[0]; assert.ok(!g.Sim.hof.recipeOn(ku, 'braten') && !g.Sim.hof.recipeOn(ku, 'knoedel'), 'die Köchin lässt Fleisch und Speck in Ruhe');
  assert.ok(!g.Sim.gaeste.serves('speck'));
  g.tick(200); assert.equal(g.Sim.stat('produced.bretter'), 0, 'ohne neues Gebiet kommt kein Brett');
  playTo(g, 'rauch', 'funken'); g.tick(8);
  const rk = g.Sim.builtOf('raeucherkammer')[0];
  // ohne Abdecken: es brennt, die Leute löschen, danach wird repariert – der Schritt bleibt lösbar
  g.Sim.sau.setSafe(rk.id, false); g.Sim.sau.spark(rk.id, 3); g.tick(8);
  assert.ok(g.Sim.events.burning().length, 'ohne Abdecken brennt das Dach');
  const A = makeApi(g, false);
  const dt = g.tick(900, () => { BOTS.rauch(A); return A.stepId() === 'dieb'; });
  assert.ok(dt >= 0, 'nach dem Brand geht es weiter: ' + JSON.stringify(S.tut.done));
  S.res.speck = Math.max(S.res.speck, 6); S.res.bergkaese = 9; S.res.schnaps = 0;
  g.tick(40, () => S.foes.length > 0); assert.equal(S.foes.length, 2);
  assert.ok(S.foes.every(f => f.kind === 'dieb' && f.res === 'speck' && f.want === 'loot'), 'beide Diebe wollen den Speck');
  // niemand stellt sich ihnen: Sie nehmen Speck mit, nicht den gleich teuren Käse
  const speck = S.res.speck, kaese = Math.floor(S.res.bergkaese);
  g.tick(240, () => g.Sim.stat('kampf.geraubt') > 0 || !S.foes.length);
  assert.ok(S.res.speck < speck || S.foes.some(f => f.loot && f.loot.some(l => l.res === 'speck')), 'der Speck ist weg');
  assert.ok(Math.floor(S.res.bergkaese) >= kaese, 'der Käse bleibt liegen');
  g.restoreRandom();
});

test('Der Wirt von der Hochalm: Stallgeruch am Gasthaus, Umzug der Schweine, Urteil des Kritikers und der Konkurrent im Tal', () => {
  const g = mboot('wirt'), S = g.Sim.S, inn = g.Sim.builtOf('wirtshaus')[0];
  assert.ok(g.Sim.sau.smell(inn.x, inn.z) > 0.2, 'der alte Saustall riecht bis ins Gasthaus');
  assert.ok(!g.Sim.gaeste.serves('speck'), 'der Speck ist zu Beginn gesperrt');
  const A = playTo(g, 'wirt', 'geruch');
  const n = S.pigs.length;
  playTo(g, 'wirt', 'kueche');
  assert.equal(g.Sim.builtOf('saustall').length, 1); assert.ok(g.Sim.sau.smell(inn.x, inn.z) < 0.05, 'am Gasthaus riecht es nicht mehr');
  assert.equal(S.pigs.length, n, 'beim Umzug geht kein Schwein verloren');
  playTo(g, 'wirt', 'kritiker');
  const k = S.guests.find(q => q.id === S.flags.k2kritiker); assert.ok(k && k.name === 'Dr. Federl');
  const rate0 = g.Sim.gaeste.rate();
  // sein Urteil: je nach Stimmung bei der Abreise steigt oder fällt der Ruf zusätzlich
  for (const [mood, d] of [[90, 6], [60, 3], [30, -5]]) {
    const h = mboot('wirt', 2); const T = h.MISSIONS.wirt.steps.find(st => st.id === 'kritiker').timers[0];
    h.Sim.S.flags.k2urteil = mood; const r = h.Sim.gaeste.reputation(); assert.ok(T.when(h.Sim.S)); T.do[0].fn(h.Sim.S);
    assert.equal(Math.round(h.Sim.gaeste.reputation() - r), d, `Stimmung ${mood}`); h.restoreRandom();
  }
  const dt = g.tick(900, () => { BOTS.wirt(A); return A.stepId() === 'konkurrent'; });
  assert.ok(dt >= 0, 'der Kritiker reist ab und das Urteil fällt'); assert.ok(S.flags.k2urteil !== undefined);
  assert.ok(S.flags.k2konkurrent);
  if (rate0 > 0 && g.Sim.gaeste.rate() > 0) { S.flags.k2konkurrent = false; const a = g.Sim.gaeste.rate(); S.flags.k2konkurrent = true; assert.ok(g.Sim.gaeste.rate() < a * 0.75, 'der „Talblick“ zieht Wanderer ab'); }
  g.restoreRandom();
});

test('Musikantenstadl: Die Kapelle sagt ab (Geld zurück), das Gewitter verlangt ein Verschieben – wer es aussitzt, kann trotzdem weiterspielen', () => {
  const g = mboot('musikanten'), S = g.Sim.S, G = g.Sim.gaudi;
  assert.ok(!g.Sim.gaeste.serves('schnaps'), 'der Schnaps ist im Gasthaus gesperrt');
  const A = playTo(g, 'musikanten', 'kapelle');
  assert.ok(g.Sim.stat('gaudi.abende') >= 1, 'die Feierabendmusik hat stattgefunden');
  assert.ok(S.clock >= 7 && S.clock < 9, `Morgen des zweiten Tages (${S.clock.toFixed(1)} Uhr)`);
  BOTS.musikanten(A); const f = G.fest(); assert.ok(f && f.art === 'tanz' && f.opt.musi === 2 && f.paid > 0);
  const taler = S.res.taler, paid = f.paid;
  const dt = g.tick(400, () => A.stepId() === 'gewitter'); assert.ok(dt >= 0, 'um 14 Uhr geht es weiter');
  const f2 = G.fest(); assert.ok(f2 && f2.art === 'tanz' && f2.opt.musi === 0, 'das Fest steht noch, aber ohne Kapelle');
  assert.ok(S.res.taler >= taler + paid - 0.01 - 60 && f2.paid === 0, 'der Lohn der Musikanten ist zurück');
  assert.equal(S.weather.type, 'brewing'); assert.equal(S.weather.then, 'storm');
  // der Spieler verschiebt nicht: Das Fest fällt im Gewitter aus oder geht unter – danach lässt es sich für morgen ansetzen, und die Mission geht weiter
  g.tick(600, () => !G.fest() || S.day > S.flags.k2sturm);
  assert.equal(A.stepId(), 'gewitter');
  const dt2 = g.tick(1500, () => { BOTS.musikanten(A); return A.stepId() === 'tanzabend'; });
  assert.ok(dt2 >= 0, 'nach dem verpatzten Abend geht es weiter: ' + JSON.stringify(S.tut.done));
  assert.ok(!g.ui.lost);
  g.restoreRandom();
});

test('Das größte Almfest: Gerichte kommen auf die Festtafel, ein mattes Fest ist die Niederlage, ein rauschendes mit Ruf 90 der Sieg', () => {
  const g = mboot('almfest'), S = g.Sim.S, G = g.Sim.gaudi;
  assert.equal(G.milestone().stufe, 2, 'die Alm ist schon „Ausflugsziel“'); assert.ok(g.toasts.every(t => !/Ausflugsziel/.test(t)), 'ohne Meldung zu Beginn');
  S.res.knoedel = 10; S.res.braten = 10;
  const pv = G.preview('kirchweih', { tafel: 2, schnaps: true, musi: 4 });
  assert.ok(pv.tafel.take.knoedel > 0 && pv.tafel.take.braten > 0, 'Speckknödel und Schweinsbraten stehen auf der Festtafel');
  assert.ok(pv.gaeste >= 16, `bei diesem Ruf kommen genug Talgäste (${pv.gaeste})`);
  g.tick(3); assert.ok(!g.ui.lost);
  S.gaudi.last = { art: 'tanz', score: 20 }; g.tick(1); assert.ok(!g.ui.lost, 'ein anderes Fest zählt nicht');
  S.gaudi.last = { art: 'kirchweih', score: 79 }; g.tick(1);
  assert.ok(g.ui.lost && /rauschendes Fest war es nicht/.test(g.ui.lost.text));
  g.restoreRandom();
});

test('Niederlagen: Stichtag verstrichen (Missionen 2–5), Schweine verloren (Mission 1), Herde verloren', () => {
  for (const id of ['rauch', 'wirt', 'musikanten', 'almfest']) {
    const g = mboot(id), S = g.Sim.S, d = g.MISSIONS[id].deadline;
    g.tick(5); assert.ok(!g.ui.lost);
    const row = g.ui.view[g.ui.view.length - 1];
    assert.ok(row.info && /Tag/.test(row.text) && /noch/.test(row.prog), `${id}: Stichtag steht nicht in der Aufgabenliste`);
    S.day = d.day; S.clock = d.clock - 0.5; g.tick(2); assert.ok(!g.ui.lost, `${id}: zu früh verloren`);
    S.clock = d.clock + 0.01; g.tick(1);
    assert.ok(g.ui.lost && g.ui.lost.text === d.text, `${id}: Stichtag löst keine Niederlage aus`);
    assert.ok(!g.Tutorial.active);
    g.restoreRandom();
  }
  const g = mboot('sauwetter'), S = g.Sim.S;
  playTo(g, 'sauwetter', 'molke');
  S.pigs.length = 1; g.tick(1); assert.ok(!g.ui.lost, 'ein Schwein reicht noch');
  S.pigs.length = 0; g.tick(1);
  assert.ok(g.ui.lost && /Saustall ist leer/.test(g.ui.lost.text));
  g.restoreRandom();
  const h = mboot('wirt'); h.tick(5); h.Sim.S.cows.length = 1; h.tick(1); assert.ok(h.ui.lost && /Herde/.test(h.ui.lost.text)); h.restoreRandom();
});

test('Speichern und Laden mitten in der Mission: jede Mission lässt sich nach dem Laden zu Ende spielen', () => {
  for (const [id, stepId] of [['sauwetter', 'futter'], ['rauch', 'funken'], ['wirt', 'kritiker'], ['musikanten', 'gewitter'], ['almfest', 'fieber']]) {
    const g = mboot(id);
    playTo(g, id, stepId); g.tick(9);
    const json = g.Sim.serialize(), before = JSON.parse(json); g.restoreRandom();
    const h = mboot(id, 3); h.Sim.load(json); h.Tutorial.start(h.MISSIONS[id]);
    assert.equal(h.MISSIONS[id].steps[h.Sim.S.tut.step].id, stepId, `${id}: falscher Schritt nach dem Laden`);
    assert.equal(h.Sim.S.tut.phase, 'goals');
    assert.deepEqual(h.Sim.S.res, before.res, `${id}: Vorräte nach dem Laden verändert (onStart doppelt gelaufen?)`);
    assert.deepEqual(h.Sim.S.flags, before.flags, `${id}: Missionszustand nach dem Laden verändert`);
    assert.equal(h.Sim.S.pigs.length, before.pigs.length); assert.equal(h.Sim.S.guests.length, before.guests.length);
    assert.equal(h.Sim.S.weather.type, before.weather.type, `${id}: Wetter`);
    const r = playHeadless(h, id, 6000);
    assert.ok(r.won, `${id}: nach dem Laden nicht gewonnen (${r.lost ? r.lost.text : 'Zeitüberschreitung in ' + r.steps[r.steps.length - 1][0]})`);
    h.restoreRandom();
  }
});

test('Logik-Durchlauf: jede Mission lässt sich bis zum Sieg spielen – in vernünftiger Zeit und mit Luft bis zum Stichtag', () => {
  const dayLen = 16 * 30 + 8 * 30 / 2.6;   // Sekunden je Spieltag bei 1× (Nächte laufen schneller)
  for (const id of IDS) for (const seed of [1, 5]) {
    const g = mboot(id, seed), m = g.MISSIONS[id], S = g.Sim.S;
    const r = playHeadless(g, id, 6000);
    assert.ok(r.won, `${id} (Saat ${seed}): ${r.lost ? 'verloren – ' + r.lost.text : 'nicht fertig, hängt in ' + r.steps[r.steps.length - 1][0]}`);
    assert.equal(S.tut.step, m.steps.length, `${id}: nicht alle Schritte durchlaufen`);
    assert.ok(r.t >= 8 * 60 && r.t <= 30 * 60, `${id}: der Bot braucht ${(r.t / 60).toFixed(1)} min – ein Mensch soll bei 20 bis 40 min landen`);
    if (m.deadline) {
      // Wo das Drehbuch die Uhr stellt (Festabende), liegt der Sieg zeitlich fest – sonst soll ein Viertel der Frist übrig bleiben
      const fixed = id === 'musikanten' || id === 'almfest', limit = (m.deadline.day - 1) * dayLen + (m.deadline.clock - m.start.clock) * 30;
      if (!fixed) assert.ok(r.t < limit * 0.75, `${id}: zu wenig Luft bis zum Stichtag (${r.t} von ${limit.toFixed(0)} s)`);
      const left = (m.deadline.day - S.day) * 24 + m.deadline.clock - S.clock;
      assert.ok(left >= 4, `${id}: nur noch ${left.toFixed(1)} Spielstunden bis zum Stichtag`);
    }
    for (const k in m.tradeGoals) assert.ok(g.Sim.stat('sold.' + k) >= m.tradeGoals[k], `${id}: ${k} nicht geliefert`);
    const stats = m.victory.stats(S);
    assert.equal(stats.length, 4);
    for (const s of stats) { assert.equal(s.length, 3); assert.ok(Number.isFinite(s[1]) && s[1] >= 0, `${id}: Sieg-Zahl ${s[2]} = ${s[1]}`); }
    assert.ok(S.agents.length >= m.start.agents.length + 10, `${id}: Leute verloren`);
    assert.equal(g.Sim.stat('sau.verendet'), 0, `${id}: ein Schwein ist verendet`);
    if (id === 'sauwetter') assert.ok(S.pigs.length >= 5 && g.Sim.stat('sau.reif') >= 3);
    if (id === 'wirt') assert.ok(g.Sim.gaeste.reputation() >= 60 && g.Sim.stat('earned.gaeste') >= 500);
    if (id === 'musikanten') assert.ok(g.Sim.stat('gaudi.best') >= 58 && g.Sim.gaudi.moral().wert >= 90);
    if (id === 'almfest') assert.ok(S.gaudi.last.art === 'kirchweih' && S.gaudi.last.score >= 80 && g.Sim.stat('gaudi.gaeste') >= 16 && g.Sim.gaeste.reputation() >= 90);
    g.restoreRandom();
  }
});

test('Issue 11: Kommen die Viehdiebe am Kirchweihtag, wird das Fest verschoben statt als gefeiert zu zählen – die Mission bleibt gewinnbar', () => {
  const g = mboot('almfest'), S = g.Sim.S, G = g.Sim.gaudi;
  const A = playTo(g, 'almfest', 'diebe');
  // wie bei einem Spieler, der länger gebraucht hat: Die Kirchweih ist für heute angesetzt, und jetzt kommen die Diebe
  const p = G.fest(); assert.ok(p && p.art === 'kirchweih', 'die Kirchweih ist angesetzt');
  S.gaudi.plan ? (S.gaudi.plan.day = S.day) : (S.gaudi.fest.day = S.day); if (S.gaudi.grossDay !== undefined) S.gaudi.grossDay = S.day;
  const tag = S.day, vorrat = { schnaps: S.res.schnaps, speck: S.res.speck, bergkaese: S.res.bergkaese };
  const ev = []; g.Bus.on('fest:verschoben', f => ev.push(f.day)); g.Bus.on('fest:end', (f, r) => ev.push('ende:' + r.grund));
  for (let t = 0; t < 400 && !ev.length; t += 2) { BOTS.almfest(A); g.tick(2); assert.ok(!g.ui.lost, 'keine Niederlage: ' + (g.ui.lost && g.ui.lost.text)); }
  assert.deepEqual(ev, [tag + 1], 'die Kirchweih ist auf morgen verschoben, nicht abgebrochen');
  assert.equal(g.Sim.stat('gaudi.feste.kirchweih'), 0, 'sie zählt nicht als gefeiert'); assert.ok(!S.gaudi.last || S.gaudi.last.art !== 'kirchweih');
  assert.equal(S.flags.k2versch, 1); assert.equal(g.MISSIONS.almfest.deadline.day, 5, 'der Stichtag rückt mit');
  assert.ok(S.res.schnaps >= vorrat.schnaps && S.res.speck >= vorrat.speck && S.res.bergkaese >= vorrat.bergkaese, 'was aufgetragen war, ist zurück in der Kammer');
  assert.ok(g.toasts.some(t => /auf morgen verschoben/.test(t)) && g.toasts.some(t => /nachgeholt/.test(t)));
  // und weiter bis zum Sieg: Diebe vertreiben, am nächsten Tag wird gefeiert
  for (let t = 0; t < 6000 && !g.ui.won; t += 2) { BOTS.almfest(A); g.tick(2); assert.ok(!g.ui.lost, 'keine Niederlage: ' + (g.ui.lost && g.ui.lost.text)); }
  assert.ok(g.ui.won, 'die Mission ist gewonnen');
  assert.equal(g.Sim.stat('gaudi.feste.kirchweih'), 1); assert.equal(S.gaudi.last.art, 'kirchweih'); assert.equal(S.gaudi.last.grund, ''); assert.ok(S.gaudi.last.gaeste > 0, 'mit Gästen aus dem Tal');
});
