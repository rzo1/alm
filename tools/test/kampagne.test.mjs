// Kampagne I „Käse und Holunder“: Datenprüfung aller Missionen, Startaufstellungen, Missionssteuerung (Zeitgeber, Uhr, Stichtag),
// Besonderheiten des Tutorials (Feierabend, Gewitter bei Nacht, Wolf), Niederlagen, Speichern/Laden und ein Logik-Durchlauf je Mission.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';
import { makeApi, BOTS, playHeadless } from '../missionbot.mjs';

const IDS = ['tutorial', 'sommer', 'bluete', 'schulden', 'markttag'];
const mboot = (id, seed = 1) => boot(id, seed, { missions: true });
// spielt mit dem Bot, bis der Schritt mit dieser Id seine Zielphase erreicht hat
function playTo(g, id, stepId, max = 4000) {
  const A = makeApi(g, false);
  for (let t = 0; t < max; t += 2) { if (A.stepId() === stepId) return A; BOTS[id](A); g.tick(2); assert.ok(!g.ui.lost, 'unerwartete Niederlage: ' + (g.ui.lost && g.ui.lost.text)); }
  assert.fail(`Schritt ${stepId} nicht erreicht (steht bei ${A.stepId()})`);
}

test('Kampagne I: alle fünf Missionen sind eingetragen und vorhanden', () => {
  const g = mboot('tutorial');
  assert.deepEqual(g.CAMPAIGNS[0].missions.map(m => m.id), IDS);
  for (const m of g.CAMPAIGNS[0].missions) { assert.ok(g.MISSIONS[m.id], m.id + ' fehlt'); assert.equal(g.MISSIONS[m.id].title, m.title); assert.equal(g.MISSIONS[m.id].id, m.id); }
  g.restoreRandom();
});

test('Missionsdaten: Gebäude, Waren, Zielarten, Aktionen, Verweise und Texte stimmen', () => {
  const g = mboot('tutorial'), { MISSIONS, BUILDINGS, BUILD_ORDER, RES, Tutorial, PORTRAITS, BALANCE } = g;
  const EVENTS = ['flood', 'avalanche', 'fire', 'plague', 'cattlePlague', 'famine'];
  for (const id of IDS) {
    const m = MISSIONS[id], at = `${id}`;
    for (const b of m.start.buildings) assert.ok(BUILDINGS[b.type] && !BUILDINGS[b.type].future, `${at}: Startgebäude ${b.type}`);
    for (const k in m.start.res) assert.ok(RES[k], `${at}: Startware ${k}`);
    for (const k in m.tradeGoals || {}) assert.ok(RES[k] && BALANCE.prices[k] > 0, `${at}: Handelsziel ${k} ist nicht verkäuflich`);
    assert.ok(m.victory && m.victory.title && m.victory.text, `${at}: Sieg-Text`);
    if (m.deadline) assert.ok(m.deadline.day >= 2 && m.deadline.text && m.deadline.label, `${at}: Stichtag`);
    const acts = list => { for (const a of list || []) {
      assert.ok(Tutorial.ACT[a.do], `${at}: Aktion ${a.do}`);
      if (a.do === 'give') for (const k in a.res) assert.ok(RES[k], `${at}: give ${k}`);
      if (a.do === 'unlock') for (const k of a.b) assert.ok(BUILDINGS[k], `${at}: unlock ${k}`);
      if (a.do === 'event') assert.ok(EVENTS.includes(a.ev), `${at}: Ereignis ${a.ev}`);
      if (a.do === 'spawn') assert.ok(BALANCE.kampf.foes[a.kind] && a.n > 0, `${at}: Feind ${a.kind}`);
      if (a.do === 'weather') assert.ok(g.WEATHER[a.type] && (!a.then || g.WEATHER[a.then]), `${at}: Wetter ${a.type}`);
      if (a.do === 'season') assert.ok(g.SEASONS[a.to], `${at}: Jahreszeit ${a.to}`);
      if (a.do === 'call') assert.equal(typeof a.fn, 'function');
    } };
    const says = lines => { for (const l of lines || []) { assert.ok(PORTRAITS[l.who], `${at}: Sprecher ${l.who}`); assert.ok(l.text && l.text.length > 8 && l.text.length < 260, `${at}: Dialogzeile „${l.text}“`); } };
    const unlocked = new Set(m.start.unlocked || []), ids = new Set();
    let chapter = 0;
    assert.ok(m.steps.length >= 5, `${at}: zu wenige Schritte`);
    for (const st of m.steps) {
      const sat = `${id}/${st.id}`;
      assert.ok(st.id && !ids.has(st.id), `${sat}: Schritt-Id doppelt`); ids.add(st.id);
      assert.ok(st.title && (st.chapter === chapter || st.chapter === chapter + 1), `${sat}: Kapitelnummer ${st.chapter} nach ${chapter}`); chapter = st.chapter;
      assert.ok(st.intro && st.intro.length, `${sat}: ohne Einleitung`); says(st.intro); says(st.outro);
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
    assert.equal(S.mission, id); assert.equal(S.mode, 'tutorial');
    g.tick(300);
    assert.ok(!g.ui.lost, `${id}: Niederlage nach fünf Minuten Nichtstun`);
    for (const a of g.Sim.almen.list()) { assert.ok(a.main <= a.mainMax, `${id}: ${a.name} hat ${a.main} Hauptgebäude`); assert.ok(a.pastures <= a.pastureMax, `${id}: ${a.name} Weiden`); assert.ok(a.founded); }
    for (const b of S.buildings) {
      if (g.BUILDINGS[b.type].worker) assert.ok(b.worker, `${id}: ${b.type} hat zu Beginn keinen Arbeiter`);
      if (b.type === 'stall') assert.ok(S.cows.filter(c => c.stall === b.id).length <= g.BUILDINGS.stall.cows, `${id}: Stall überfüllt`);
    }
    assert.ok(S.agents.every(a => a.home && g.Sim.getB(a.home)), `${id}: Bewohner ohne Bett`);
    assert.ok(S.agents.length <= g.Sim.housing().cap, `${id}: mehr Leute als Betten`);
    assert.ok(S.cows.length === (m.start.cows || 0) && S.cows.every(c => c.stall), `${id}: Kühe`);
    assert.ok(S.sat > 50, `${id}: Zufriedenheit zu Beginn ${S.sat.toFixed(0)}`);
    assert.equal(S.tut.phase, 'goals');
    assert.ok(g.ui.view && g.ui.view.length, `${id}: Aufgabenliste leer`);
    g.restoreRandom();
  }
});

test('Tutorial: kommt mit acht Hauptgebäuden aus (Feuerstelle ist ein Kleinbau)', () => {
  const g = mboot('tutorial'), need = new Set();
  for (const st of g.MISSIONS.tutorial.steps) for (const u of st.unlock || []) need.add(u);
  const main = [...need].filter(t => g.Sim.almen.kindOf(t) === 'haupt');
  assert.ok(main.length + 1 <= g.BALANCE.alm.main, `Tutorial braucht ${main.length} Hauptgebäude (+1 weitere Wohnhütte)`);
  assert.equal(g.Sim.almen.kindOf('feuerstelle'), 'klein');
  g.restoreRandom();
});

test('Missionssteuerung: Uhr stellen – when, unless, nextDay', () => {
  const g = mboot('sommer'), S = g.Sim.S, clock = g.Tutorial.ACT.clock;
  S.clock = 10; S.day = 1;
  clock({ to: 8, when: [17, 6.5], nextDay: true }); assert.equal(S.clock, 10, 'außerhalb von when bleibt die Uhr stehen');
  clock({ to: 19, unless: [18.5, 20.3], nextDay: true }); assert.equal(S.clock, 19); assert.equal(S.day, 1, 'vorwärts am selben Tag');
  clock({ to: 19.5, unless: [18.5, 20.3] }); assert.equal(S.clock, 19, 'innerhalb von unless bleibt die Uhr stehen');
  clock({ to: 8 }); assert.equal(S.clock, 19, 'ohne nextDay geht es nicht über Mitternacht');
  S.clock = 22; clock({ to: 8, when: [17, 6.5], nextDay: true }); assert.equal(S.clock, 8); assert.equal(S.day, 2, 'über Mitternacht zählt der Tag weiter');
  S.clock = 3; clock({ to: 8, when: [17, 6.5], nextDay: true }); assert.equal(S.clock, 8); assert.equal(S.day, 2, 'nach Mitternacht bleibt es derselbe Tag');
  g.restoreRandom();
});

test('Missionssteuerung: Zeitgeber feuern genau einmal, onStart/onComplete laufen nach dem Laden nicht doppelt', () => {
  const g = mboot('sommer');
  playTo(g, 'sommer', 'woelfe');
  g.tick(12);
  assert.ok(g.Sim.kampf.pending(), 'das Rudel ist angekündigt');
  assert.equal(g.Sim.S.tut.fired.rudel, true);
  const json = g.Sim.serialize(); g.restoreRandom();
  // frische Instanz, Stand laden, Mission fortsetzen
  const h = mboot('sommer', 7); h.Sim.load(json); h.Tutorial.start(h.MISSIONS.sommer);
  assert.equal(h.Sim.S.tut.step, g.Sim.S.tut.step);
  h.tick(60);
  assert.equal(h.Sim.stat('kampf.ueberfaelle'), 1, 'nach dem Laden kommt kein zweites Rudel');
  assert.equal(h.Sim.S.foes.length, 3);
  h.restoreRandom();
});

test('Speichern und Laden mitten in der Mission: jede Mission lässt sich nach dem Laden zu Ende spielen', () => {
  for (const [id, stepId] of [['sommer', 'kueche'], ['bluete', 'fieber'], ['schulden', 'rate2'], ['markttag', 'ueberfall']]) {
    const g = mboot(id);
    playTo(g, id, stepId); g.tick(9);
    const json = g.Sim.serialize(), before = JSON.parse(json); g.restoreRandom();
    const h = mboot(id, 3); h.Sim.load(json); h.Tutorial.start(h.MISSIONS[id]);
    assert.equal(h.MISSIONS[id].steps[h.Sim.S.tut.step].id, stepId, `${id}: falscher Schritt nach dem Laden`);
    assert.equal(h.Sim.S.tut.phase, 'goals');
    assert.deepEqual(h.Sim.S.res, before.res, `${id}: Vorräte nach dem Laden verändert (onStart doppelt gelaufen?)`);
    assert.equal(!!h.Sim.S.trader, !!before.trader);
    const r = playHeadless(h, id, 5000);
    assert.ok(r.won, `${id}: nach dem Laden nicht gewonnen (${r.lost ? r.lost.text : 'Zeitüberschreitung in ' + r.steps[r.steps.length - 1][0]})`);
    h.restoreRandom();
  }
});

test('Speichern während des Abschlussgesprächs: onComplete läuft nach dem Laden nicht noch einmal', () => {
  const g = mboot('schulden'), S = g.Sim.S;
  playTo(g, 'schulden', 'schuld');
  S.res.taler = 500; S.tut.phase = 'outro'; S.tut.completed = S.tut.step; S.tut.done = { r: true };   // Stand wie mitten im Abschlussgespräch: bezahlt ist schon
  const json = g.Sim.serialize(); g.restoreRandom();
  const h = mboot('schulden', 2); h.Sim.load(json); h.Tutorial.start(h.MISSIONS.schulden);
  h.tick(1);
  assert.equal(Math.floor(h.Sim.S.res.taler), 500, 'die Rate wird nicht ein zweites Mal abgezogen');
  assert.equal(h.MISSIONS.schulden.steps[h.Sim.S.tut.step].id, 'wacht');
  h.restoreRandom();
});

test('Alte Tutorial-Spielstände landen nach dem Laden im selben Kapitel (Schrittnummern verschoben)', () => {
  const steps = id => { const g = mboot('tutorial'); return g; };
  for (const [old, want] of [[3, 'kuehe'], [7, 'beduerfnisse'], [8, 'gewitter'], [9, 'gewitter2'], [10, 'markt']]) {
    const g = steps(), S = g.Sim.S;
    S.tut = { step: old, phase: 'goals', done: {} };   // so sah der Missionsstand früher aus
    const json = g.Sim.serialize(); g.restoreRandom();
    const h = mboot('tutorial', 2); h.Sim.load(json);
    assert.equal(h.MISSIONS.tutorial.steps[h.Sim.S.tut.step].id, want, `alter Schritt ${old}`);
    h.Sim.load(h.Sim.serialize());
    assert.equal(h.MISSIONS.tutorial.steps[h.Sim.S.tut.step].id, want, 'zweimal laden verschiebt nicht noch einmal');
    h.restoreRandom();
  }
});

test('Niederlage: Stichtag verstrichen (Missionen 3–5), Herde verloren (Mission 2)', () => {
  for (const id of ['bluete', 'schulden', 'markttag']) {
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
  const g = mboot('sommer'), S = g.Sim.S;
  g.tick(5); S.cows.length = 2; g.tick(1); assert.ok(!g.ui.lost, 'zwei Kühe reichen noch');
  S.cows.length = 1; g.tick(1);
  assert.ok(g.ui.lost && /Herde/.test(g.ui.lost.text));
  g.restoreRandom();
});

test('Tutorial: Feierabend – nach dem Bau der Feuerstelle ist gleich Abend, das Feuer brennt und die Leute sitzen daran', () => {
  const g = mboot('tutorial'), S = g.Sim.S;
  const A = playTo(g, 'tutorial', 'feuer');
  const t0 = S.t;
  for (let t = 0; t < 200 && A.stepId() !== 'feierabend'; t += 2) { BOTS.tutorial(A); g.tick(2); }
  assert.equal(A.stepId(), 'feierabend');
  assert.ok(S.clock >= 20.6 && S.clock < 21.2, `die Uhr steht kurz vor Feierabend (${S.clock.toFixed(2)})`);
  const dt = g.tick(120, () => A.stepId() !== 'feierabend');
  assert.ok(dt >= 0 && dt < 60, `das Feuer-Ziel braucht ${dt} s`);
  assert.ok(g.Sim.komfort.fireLit());
  assert.ok(S.t - t0 < 140, 'das ganze Kapitel dauert keine zweieinhalb Minuten');
  g.restoreRandom();
});

test('Tutorial: Fällt das Gewitter in die Nacht, springt die Uhr auf den Morgen – und nur der Handbefehl erfüllt das Ziel', () => {
  for (const how of ['glocke', 'stall']) {
    const g = mboot('tutorial'), S = g.Sim.S;
    const A = playTo(g, 'tutorial', 'feierabend');
    // es ist jetzt Abend; die Kühe gehen mit dem Hirten von selbst in den Stall
    for (let t = 0; t < 300 && A.stepId() !== 'gewitter'; t += 2) g.tick(2);
    assert.equal(A.stepId(), 'gewitter');
    assert.ok(S.clock >= 8 && S.clock < 9, `Uhr nach dem Sprung: ${S.clock.toFixed(2)}`);
    assert.equal(S.weather.type, 'brewing');
    g.tick(40);
    assert.equal(A.stepId(), 'gewitter', 'das Ziel erfüllt sich nicht von selbst');
    assert.ok(!g.Sim.cowsSheltered(), 'am Morgen sind die Kühe wieder draußen');
    if (how === 'glocke') g.Sim.komfort.ringAll(true); else g.Sim.setShelter(g.Sim.builtOf('stall')[0].id, true);
    const dt = g.tick(60, () => A.stepId() === 'gewitter2');
    assert.ok(dt >= 0, `${how}: Kühe im Stall erfüllt das Ziel`);
    g.restoreRandom();
  }
});

test('Tutorial: Abendtrieb allein (ohne Glocke) erfüllt das Gewitter-Ziel nicht', () => {
  const g = mboot('tutorial'), S = g.Sim.S;
  const A = playTo(g, 'tutorial', 'gewitter');
  S.clock = 21.2; g.tick(40);
  assert.ok(g.Sim.cowsSheltered(), 'der Hirte hat eingetrieben');
  assert.equal(A.stepId(), 'gewitter');
  g.Sim.komfort.ringAll(true); g.tick(3);
  assert.equal(A.stepId(), 'gewitter2');
  g.restoreRandom();
});

test('Tutorial: Der Wolf – ein einzelnes Tier, es kommt erst, wenn die Kühe im Stall stehen, und niemand kommt um', () => {
  for (const seed of [1, 2, 3]) {
    const g = mboot('tutorial', seed), S = g.Sim.S;
    const A = playTo(g, 'tutorial', 'wolf');
    assert.ok(S.clock >= 18.5 && S.clock < 20.4, `Dämmerung: ${S.clock.toFixed(2)} Uhr`);
    assert.ok(S.flags.wehr, 'der Knopf „Aufbieten“ ist eingeblendet');
    g.tick(20); assert.equal(S.foes.length, 0, 'solange die Kühe draußen sind, bleibt der Wolf weg');
    g.Sim.komfort.ringAll(true);
    g.tick(60, () => S.foes.length > 0);
    assert.equal(S.foes.length, 1); assert.equal(S.foes[0].kind, 'wolf');
    // der Spieler tut zwei Minuten lang gar nichts: keine Kuh, kein Bewohner geht verloren
    const pop = S.agents.length, cows = S.cows.length;
    g.tick(120);
    assert.equal(S.agents.length, pop); assert.equal(S.cows.length, cows);
    // … und kann danach in aller Ruhe aufbieten, hinschicken, angreifen, entlassen
    const sepp = S.agents.find(a => a.base === 'sepp');
    if (S.foes.length) { assert.equal(g.Sim.kampf.muster(sepp.id), 1); g.Sim.kampf.order([sepp.id], { move: [S.foes[0].x, S.foes[0].z] }); g.tick(6); if (S.foes.length) g.Sim.kampf.order([sepp.id], { attack: S.foes[0].id }); }
    const dt = g.tick(400, () => { if (!S.foes.length && !g.Sim.kampf.wehr().length && !S.tut.done.auf) g.Sim.kampf.muster(sepp.id); if (!S.foes.length && S.tut.done.weg) g.Sim.kampf.dismiss('all'); return A.stepId() === 'markt'; });
    assert.ok(dt >= 0, `Wolfskapitel nicht abgeschlossen (Saat ${seed}): ${JSON.stringify(S.tut.done)}`);
    assert.equal(S.agents.length, pop); assert.equal(S.cows.length, cows);
    assert.ok(!S.buildings.some(b => b.shelter), 'die Kühe sind nach dem Kapitel wieder freigegeben');
    g.restoreRandom();
  }
});

test('Logik-Durchlauf: jede Mission lässt sich bis zum Sieg spielen – in vernünftiger Zeit und mit Luft bis zum Stichtag', () => {
  const dayLen = 16 * 30 + 8 * 30 / 2.6;   // Sekunden je Spieltag bei 1× (Nächte laufen schneller)
  for (const id of IDS) for (const seed of [1, 5]) {
    const g = mboot(id, seed), m = g.MISSIONS[id];
    const r = playHeadless(g, id, 6000);
    assert.ok(r.won, `${id} (Saat ${seed}): ${r.lost ? 'verloren – ' + r.lost.text : 'nicht fertig, hängt in ' + r.steps[r.steps.length - 1][0]}`);
    assert.equal(g.Sim.S.tut.step, m.steps.length, `${id}: nicht alle Schritte durchlaufen`);
    assert.ok(r.t >= 8 * 60 && r.t <= 30 * 60, `${id}: der Bot braucht ${(r.t / 60).toFixed(1)} min – ein Mensch soll bei 20 bis 40 min landen`);
    if (m.deadline) {
      // Wo ein Schritt auf einen festen Tag wartet (Markttag), liegt der Sieg zeitlich fest – dort zählt der Überschuss an Ware
      const fixed = m.steps.some(st => st.goals.some(q => q.type === 'day')), limit = (m.deadline.day - 1) * dayLen + (m.deadline.clock - m.start.clock) * 30;
      assert.ok(r.t < limit * (fixed ? 1 : 0.75), `${id}: zu wenig Luft bis zum Stichtag (${r.t} von ${limit.toFixed(0)} s)`);
      if (fixed) for (const k in m.tradeGoals) assert.ok(g.Sim.stat('sold.' + k) >= m.tradeGoals[k] * 1.15, `${id}: ${k} wird zu knapp (${g.Sim.stat('sold.' + k)} für ${m.tradeGoals[k]})`);
    }
    const stats = m.victory.stats ? m.victory.stats(g.Sim.S) : [];
    for (const s of stats) { assert.equal(s.length, 3); assert.ok(Number.isFinite(s[1]) && s[1] >= 0, `${id}: Sieg-Zahl ${s[2]} = ${s[1]}`); }
    assert.ok(g.Sim.S.agents.length >= m.start.agents.length + (m.start.knechte || 0), `${id}: Leute verloren`);
    g.restoreRandom();
  }
});
