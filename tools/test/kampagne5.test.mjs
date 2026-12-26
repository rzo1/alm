// Kampagne V „Unsichere Zeiten“: Datenprüfung der sieben Missionen, Startaufstellungen, eigene Fragen und Zeitsprung der Missionsdatei,
// Fortschrittsspeicher (Attrappe statt localStorage) und davon abhängige Startaufstellungen, Niederlagen, Speichern/Laden mitten in jeder
// Mission (auch mit offener Forderung und offener Frage), Bot-Durchlauf je Mission mit zwei Saaten und ganze Kampagnen-Durchläufe je
// Entscheidungsprofil – mit dem Nachweis, dass unterschiedliche Spielweisen zu unterschiedlichen Enden führen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';
import { makeApi, BOTS, playHeadless } from '../missionbot.mjs';

const IDS = ['schlechtesjahr', 'seuche', 'soldaten', 'palisaden', 'nachbar', 'harterwinter', 'wasbleibt'];
const KEY = 'almsim.krise.v1';
// Attrappe des Browserspeichers: hält den Fortschritt der Kampagne über mehrere Spielinstanzen hinweg (wie localStorage über Seitenneustarts)
function speicher(init) { const mem = {}; const s = { mem, get: k => (mem[k] === undefined ? null : JSON.parse(mem[k])), set: (k, v) => { mem[k] = JSON.stringify(v); } }; if (init) s.set(KEY, init); return s; }
// Mission starten; mit o.store hängt der Fortschrittsspeicher schon beim Aufbau der Startaufstellung (wie im Browser)
function mboot(id, seed = 1, o = {}) {
  const g = boot(id, seed, { missions: true });
  if (o.profil) g.profil = o.profil; if (o.gehen) g.gehen = true;
  if (o.store) { g.Sim.krise.fortschritt.store = o.store; g.Sim.newGame(g.MISSIONS[id]); g.Tutorial.start(g.MISSIONS[id]); }
  return g;
}
function playTo(g, id, stepId, max = 6000) {
  const A = makeApi(g, false);
  for (let t = 0; t < max; t += 2) { if (A.stepId() === stepId) return A; BOTS[id](A); g.tick(2); assert.ok(!g.ui.lost, 'unerwartete Niederlage: ' + (g.ui.lost && g.ui.lost.text)); }
  assert.fail(`Schritt ${stepId} nicht erreicht (steht bei ${A.stepId()})`);
}
const why = r => (r.lost ? 'verloren – ' + r.lost.text : 'nicht fertig, hängt in ' + r.steps[r.steps.length - 1][0]);

test('Kampagne V: alle sieben Missionen sind eingetragen, vorhanden und haben ein Drehbuch', () => {
  const g = mboot('schlechtesjahr');
  assert.equal(g.CAMPAIGNS[4].id, 'krise');
  assert.deepEqual(g.CAMPAIGNS[4].missions.map(m => m.id), IDS);
  for (const m of g.CAMPAIGNS[4].missions) { assert.ok(g.MISSIONS[m.id], m.id + ' fehlt'); assert.equal(g.MISSIONS[m.id].title, m.title); assert.equal(g.MISSIONS[m.id].id, m.id); assert.equal(g.MISSIONS[m.id].campaign, 'krise'); assert.equal(typeof BOTS[m.id], 'function'); }
  assert.deepEqual(g.Sim.k5.IDS, IDS);
  for (const who of ['hauptmann', 'notburga']) assert.ok(g.PORTRAITS[who]);
  g.restoreRandom();
});

test('Missionsdaten: Gebäude, Waren, Zielarten, Aktionen, Fragen, Verweise und Texte stimmen', () => {
  const g = mboot('schlechtesjahr'), { MISSIONS, BUILDINGS, BUILD_ORDER, RES, Tutorial, PORTRAITS, BALANCE } = g;
  const EVENTS = ['flood', 'avalanche', 'fire', 'plague', 'cattlePlague', 'famine', 'blockade'], FR = g.Sim.k5.FRAGEN;
  for (const id of IDS) {
    const m = MISSIONS[id], at = `${id}`;
    assert.equal(m.diff, 'normal', `${at}: Schwierigkeit`); assert.ok(m.krise, `${at}: Krise nicht eingeschaltet`);
    for (const b of m.start.buildings) assert.ok(BUILDINGS[b.type] && !BUILDINGS[b.type].future, `${at}: Startgebäude ${b.type}`);
    for (const k in m.start.res) assert.ok(RES[k], `${at}: Startware ${k}`);
    for (const u of m.start.unlocked) assert.ok(BUILDINGS[u] && BUILD_ORDER.includes(u), `${at}: freigeschaltet ${u}`);
    assert.ok(m.victory && m.victory.title && m.victory.text && m.victory.stats, `${at}: Sieg-Text`);
    for (const f of m.fail || []) assert.ok(typeof f.test === 'function' && f.text.length > 20, `${at}: Niederlage`);
    const acts = list => { for (const a of list || []) {
      assert.ok(Tutorial.ACT[a.do], `${at}: Aktion ${a.do}`);
      if (a.do === 'give') for (const k in a.res) assert.ok(RES[k], `${at}: give ${k}`);
      if (a.do === 'event') assert.ok(EVENTS.includes(a.ev), `${at}: Ereignis ${a.ev}`);
      if (a.do === 'spawn') assert.ok(BALANCE.kampf.foes[a.kind] && a.n > 0, `${at}: Feind ${a.kind}`);
      if (a.do === 'call') assert.equal(typeof a.fn, 'function');
      if (a.do === 'frage') assert.ok(FR[a.id], `${at}: Frage ${a.id}`);
      if (a.do === 'toast') assert.ok(a.text.length > 8);
      if (a.do === 'dialog') says(a.lines);
    } };
    const says = lines => { for (const l of lines || []) { assert.ok(PORTRAITS[l.who], `${at}: Sprecher ${l.who}`); assert.ok(l.text && l.text.length > 2 && l.text.length < 300, `${at}: Dialogzeile (${l.text.length} Zeichen) „${l.text}“`); } };
    const unlocked = new Set(m.start.unlocked || []), ids = new Set();
    let chapter = 0;
    assert.ok(m.steps.length >= 4, `${at}: zu wenige Schritte`);
    for (const st of m.steps) {
      const sat = `${id}/${st.id}`;
      assert.ok(st.id && !ids.has(st.id), `${sat}: Schritt-Id doppelt`); ids.add(st.id);
      assert.ok(st.title && (st.chapter === chapter || st.chapter === chapter + 1), `${sat}: Kapitelnummer ${st.chapter} nach ${chapter}`); chapter = st.chapter;
      assert.ok(st.intro && st.intro.length, `${sat}: ohne Einleitung`); says(st.intro); says(st.outro);
      assert.ok(st.outro && st.outro.length, `${sat}: ohne Abschluss`);
      assert.equal(typeof st.tick, 'function', `${sat}: ohne Takt (Fragen, Nachtsprung)`);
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
        if (q.type === 'fn') { assert.equal(typeof q.test, 'function'); const r = q.test(g.Sim.S); assert.ok(typeof r === 'boolean' || Array.isArray(r), `${gat}: Ergebnis der Prüfung`); }
        if (q.type === 'frage') { assert.ok(FR[q.q], `${gat}: Frage ${q.q}`); assert.ok(acts.length === 1 && (st.onStart || []).some(a => a.do === 'frage' && a.id === q.q), `${gat}: die Frage wird im Schritt nicht gestellt`); }
        if (typeof q.mark === 'string') assert.match(q.mark, /^(trader|agent|foe|agent:(sepp|vroni)|building:[a-z_]+)$/, `${gat}: Markierung ${q.mark}`);
        if (typeof q.mark === 'string' && q.mark.startsWith('building:')) assert.ok(BUILDINGS[q.mark.slice(9)], `${gat}: Markierung ${q.mark}`);
        if (typeof q.mark === 'function') q.mark(g.Sim.S);
        const bb = q.hl && q.hl.match(/data-build="([a-z_]+)"/); if (bb) assert.ok(unlocked.has(bb[1]), `${gat}: Hervorhebung zeigt auf ${bb[1]}, das noch nicht in der Bauleiste steht`);
      }
    }
  }
  for (const id in FR) {
    const q = FR[id]; assert.ok(q.titel && q.text && q.antworten.length >= 2 && q.antworten.length <= 4, `Frage ${id}`);
    assert.ok(q.antworten.some(a => !a.aus), `Frage ${id}: mindestens eine Antwort geht immer`);
    for (const a of q.antworten) assert.ok(a.id && a.label && a.hint, `Frage ${id}: Antwort ${a.id}`);
  }
  g.restoreRandom();
});

test('Startaufstellungen: jede Mission lässt sich erzeugen, läuft fehlerfrei an und hält die Regeln der Alm ein', () => {
  for (const id of IDS) {
    const g = mboot(id, id === 'seuche' ? 2 : 1), S = g.Sim.S, m = g.MISSIONS[id];   // Seuche: bei etwa jeder 15. Saat sterben ohne Zutun schon in fünf Minuten vier Leute
    assert.equal(S.mission, id); assert.equal(S.mode, 'tutorial'); assert.equal(S.diff, 'normal'); assert.ok(g.Sim.krise.active(), `${id}: Krise aktiv`);
    for (const b of m.start.buildings) assert.ok(S.buildings.some(q => q.type === b.type && q.x === b.x && q.z === b.z), `${id}: ${b.type} steht nicht, wo es soll`);
    assert.ok(S.agents.some(a => a.name === 'Lenz'), `${id}: der Lenz fehlt`);
    const n0 = S.agents.length;
    g.tick(300);
    assert.ok(!g.ui.lost, `${id}: Niederlage nach fünf Minuten Nichtstun – ${g.ui.lost && g.ui.lost.text}`);
    if (id === 'seuche') assert.ok(S.agents.length >= n0 - 3, 'das Fieber kann Leben kosten, wenn niemand etwas tut'); else assert.equal(S.agents.filter(a => !a.gast).length, n0, `${id}: in fünf Minuten zieht niemand zu und keiner geht`);
    for (const a of g.Sim.almen.list()) { assert.ok(a.main <= a.mainMax, `${id}: ${a.name} hat ${a.main} Hauptgebäude`); assert.ok(a.pastures <= a.pastureMax); }
    for (const b of S.buildings) if (b.type === 'stall') assert.ok(S.cows.filter(c => c.stall === b.id).length <= g.BUILDINGS.stall.cows, `${id}: Stall überfüllt`);
    assert.ok(S.agents.every(a => a.home && g.Sim.getB(a.home)), `${id}: Bewohner ohne Bett`);
    assert.ok(S.agents.length <= g.Sim.housing().cap, `${id}: mehr Leute als Betten`);
    assert.ok(S.cows.length === m.start.cows && S.cows.every(c => c.stall), `${id}: Kühe`);
    assert.ok(S.sat > 40, `${id}: Zufriedenheit zu Beginn ${S.sat.toFixed(0)}`);
    assert.equal(S.tut.phase, 'goals'); assert.ok(g.ui.view && g.ui.view.length, `${id}: Aufgabenliste leer`);
    if (['nachbar', 'harterwinter', 'wasbleibt'].includes(id)) { assert.ok(g.Sim.krise.alarmplan().ring, `${id}: der Palisadenring ist geschlossen`); assert.equal(g.Sim.kampf.enclosed().n, 0, `${id}: nichts ist eingemauert`); assert.equal(g.Sim.builtOf('wachturm').length, 1); }
    if (id !== 'schlechtesjahr') assert.ok(g.Sim.builtOf('speicher').some(b => g.Sim.crewOf(b).length === 1), `${id}: Speicher mit Vorratsmeister`);
    g.restoreRandom();
  }
});

test('Eigene Fragen: stellen, beantworten, gesperrte und unbekannte Antworten, Zielart „frage“ – und sie überstehen Speichern/Laden', () => {
  const g = mboot('nachbar'), S = g.Sim.S, k5 = g.Sim.k5, C = g.Tutorial.CHECK, A = g.Tutorial.ACT;
  assert.equal(k5.frage(), null);
  A.frage({ id: 'gibtsnicht' }); assert.equal(k5.frage(), null);
  A.frage({ id: 'not' }); assert.equal(k5.frage(), 'not');
  assert.deepEqual(C.frage({ q: 'not' }, S), [false]);
  assert.equal(k5.antwort('bund', 'bund'), false, 'eine andere Frage ist gerade nicht gestellt');
  assert.equal(k5.antwort('not', 'quatsch'), false);
  S.res.medizin = 0; assert.ok(!k5.antworten('not').includes('viel'), 'ohne Medizin ist „Essen und Medizin“ gesperrt'); assert.equal(k5.antwort('not', 'viel'), false);
  const json = g.Sim.serialize(); g.restoreRandom();
  const h = mboot('nachbar', 2); h.Sim.load(json);
  assert.equal(h.Sim.k5.frage(), 'not', 'die offene Frage ist nach dem Laden noch offen');
  const p = h.Sim.S.res.proviant;
  assert.equal(h.Sim.k5.antwort('not', 'essen'), true);
  assert.equal(h.Sim.S.res.proviant, p - 14); assert.ok(h.Sim.S.agents.some(a => a.duty && a.duty.k === 'bote'), 'ein Bote trägt die Hilfe hinüber');
  assert.equal(h.Sim.k5.frage(), null); assert.deepEqual(h.Tutorial.CHECK.frage({ q: 'not' }, h.Sim.S), [true]);
  h.Tutorial.ACT.frage({ id: 'not' }); assert.equal(h.Sim.k5.frage(), null, 'eine beantwortete Frage wird nicht noch einmal gestellt');
  h.restoreRandom();
});

test('Zeitsprung der Missionen: die Nacht überspringen rückt Tag und Jahreslauf weiter – auch durch die Verlängerung des harten Winters', () => {
  const g = mboot('harterwinter'), S = g.Sim.S, A = g.Tutorial.ACT;
  assert.equal(S.season, 'winter'); assert.equal(S.seasonDay, 1); assert.equal(S.krise.ext, 2, 'der harte Winter dauert zwei Tage länger');
  let days = 0;
  for (let i = 0; i < 8 && S.season === 'winter'; i++) { S.clock = 20; const d = S.day; A.morgen({ to: 7, fade: false, text: '' }); assert.equal(S.day, d + 1); assert.equal(S.clock, 7); days++; }
  assert.equal(days, 4, 'vier Nächte bis zum Frühling'); assert.equal(S.season, 'fruehling'); assert.equal(g.Sim.krise.jahr().art, 'normal', 'im Frühling beginnt der nächste Jahrgang');
  const d = S.day; S.clock = 3; A.morgen({ to: 7, fade: false, text: '' }); assert.equal(S.day, d, 'nach Mitternacht kein Tageswechsel');
  S.clock = 12; A.morgen({ to: 7, when: [19, 5.5], fade: false }); assert.equal(S.clock, 12, 'mittags springt „toMorning“ nicht');
  g.restoreRandom();
});

test('Fortschrittsspeicher: Abschluss hält Bilanz und Vorgeschichte fest; spätere Missionen bauen ihre Startaufstellung daraus – einzeln gestartet gilt die Vorgabe', () => {
  // ohne Vorgeschichte: Vorgabe
  const g0 = mboot('harterwinter'), v0 = g0.Sim.k5.vorgeschichte(), w0 = g0.Sim.k5.winterStart();
  assert.equal(v0.neu, true); assert.equal(w0.knechte, 8); assert.equal(g0.Sim.S.agents.length, 10);
  assert.ok(g0.Sim.krise.buendnis('sonnberg'), 'Vorgabe: der Sonnberg ist verbündet'); assert.equal(g0.Sim.krise.obrigkeit().rel, 0);
  g0.restoreRandom();
  // abschluss() schreibt in den Speicher – und eine neue Instanz liest es wieder
  const st = speicher();
  const g = mboot('soldaten', 1, { store: st }), K = g.Sim.krise, S = g.Sim.S;
  g.tick(400, () => { const f = K.forderung(); return !!f && f.st === 'da'; }); assert.equal(K.widersetzen().ok, true); g.tick(2);
  S.flags.k5tote = ['Hias']; S.agents.splice(S.agents.findIndex(a => a.base === 'knecht' && a.name !== 'Lenz'), 1);
  g.Tutorial.ACT.abschluss();
  const o = st.get(KEY);
  assert.equal(o.missionen.soldaten.widersetzt, 1); assert.equal(o.letzte, 'soldaten');
  assert.ok(o.k5.rel <= -40); assert.deepEqual(o.k5.graeber, [{ name: 'Hias', m: 'soldaten' }]); assert.equal(o.k5.leute, 7);
  g.Tutorial.ACT.abschluss(); assert.equal(st.get(KEY).k5.graeber.length, 1, 'ein zweiter Abschluss derselben Mission verdoppelt die Gräber nicht');
  g.restoreRandom();
  const p = mboot('palisaden', 1, { store: st });
  assert.equal(p.Sim.S.flags.k5straf, true, 'wer sich widersetzt hat, bekommt in „Palisaden“ das Strafkommando');
  assert.ok(p.Sim.krise.obrigkeit().rel <= -40); assert.equal(p.Sim.S.agents.length, 9, 'sieben Knechte, Vroni und Sepp');
  p.restoreRandom();
  // Vorräte, Leute und Nachbarn im harten Winter folgen aus der Vorgeschichte
  const reich = speicher({ missionen: {}, k5: { rel: 0, leute: 8, allein: true, nb: { sonnberg: { rel: -20, bund: false }, schwaig: { rel: 0, tot: true }, moar: { rel: -30 } } } });
  const arm = speicher({ missionen: { soldaten: { geliefert: 3 }, nachbar: { geholfen: 4, gegeben: 6 } }, k5: { rel: 40, leute: 12, graeber: [{ name: 'Lenz', m: 'seuche' }], nb: { sonnberg: { rel: 60, bund: true }, schwaig: { rel: 45, bund: true }, moar: { rel: 0 } } } });
  const a = mboot('harterwinter', 1, { store: reich }), b = mboot('harterwinter', 1, { store: arm });
  assert.ok(a.Sim.S.res.proviant > b.Sim.S.res.proviant - 2 * 22 + 40, `wer nichts hergab, hat mehr in der Kammer (${a.Sim.S.res.proviant} gegen ${b.Sim.S.res.proviant} bei zwei Essern mehr)`);
  assert.equal(a.Sim.S.agents.length, 10); assert.equal(b.Sim.S.agents.length, 12, 'aufgenommene Flüchtlinge sind noch da (höchstens zehn Knechte)');
  assert.deepEqual(a.Sim.krise.buendnis(), []); assert.deepEqual(b.Sim.krise.buendnis().sort(), ['schwaig', 'sonnberg']);
  assert.ok(a.Sim.krise.nachbar('schwaig').tot, 'ein untergegangener Hof bleibt untergegangen');
  assert.ok(!b.Sim.S.agents.some(q => q.name === 'Lenz'), 'wer begraben ist, steht nicht wieder auf'); assert.equal(b.Sim.krise.obrigkeit().rel, 40);
  a.restoreRandom(); b.restoreRandom();
  // „Was bleibt“: die Gräber der Kampagne stehen hinter der Kapelle, der Rückblick nennt die Namen
  const w = mboot('wasbleibt', 1, { store: arm });
  assert.ok(w.Sim.kadaver.graves().some(q => q.name === 'Lenz')); assert.match(w.Sim.k5.rueckblick()[0], /Lenz/);
  w.restoreRandom();
});

test('Niederlagen lösen aus: Herde verloren, Stuben leer, Hunger im Winter, zu viele Gräber', () => {
  for (const id of IDS.filter(q => q !== 'wasbleibt')) {
    const g = mboot(id), S = g.Sim.S; g.tick(8); assert.ok(!g.ui.lost);
    S.cows.length = id === 'harterwinter' ? 2 : 1; g.tick(1);
    assert.ok(g.ui.lost && /Herde|Stall/.test(g.ui.lost.text), `${id}: Herde`); assert.ok(!g.Tutorial.active); g.restoreRandom();
  }
  for (const id of IDS) {
    const g = mboot(id), S = g.Sim.S; g.tick(8);
    S.agents = S.agents.filter(a => a.base !== 'knecht').concat(S.agents.filter(a => a.base === 'knecht').slice(0, id === 'wasbleibt' ? 0 : 1)); g.tick(1);
    if (id === 'wasbleibt') assert.ok(!g.ui.lost, 'zu zweit lässt sich das letzte Frühjahr noch erleben'); else assert.ok(g.ui.lost && g.ui.lost.text.length > 30, `${id}: Leute`);
    g.restoreRandom();
  }
  const g = mboot('schlechtesjahr'), S = g.Sim.S; g.tick(5);
  for (const k of ['proviant', 'bergkaese', 'kaese', 'mehl', 'ei', 'milch']) S.res[k] = 0;
  const dt = g.tick(900, () => { for (const k of ['proviant', 'bergkaese', 'kaese', 'mehl', 'ei', 'milch', 'schmarrn', 'nocken', 'kuchen']) S.res[k] = 0; for (const b of S.buildings) if (b.milk) b.milk = 0; return !!g.ui.lost; });
  assert.ok(dt > 120, 'ein paar ausgefallene Mahlzeiten sind noch keine Niederlage'); assert.ok(g.ui.lost && /Tisch|Stuben/.test(g.ui.lost.text), 'leerer Tisch');
  g.restoreRandom();
  const h = mboot('seuche'); h.tick(5); h.Sim.S.flags.k5tote = ['a', 'b', 'c']; h.tick(1); assert.ok(!h.ui.lost);
  h.Sim.S.flags.k5tote.push('d'); h.tick(1); assert.ok(h.ui.lost && /Gräber/.test(h.ui.lost.text)); h.restoreRandom();
});

test('Besonderheiten: Bettler werden gemerkt, Medizin kommt aus dem Speicher, der Schutzbrief hält Versprengte fern, Reparaturziele sind keine Sackgasse', () => {
  let g = mboot('schlechtesjahr'), S = g.Sim.S, A = playTo(g, 'schlechtesjahr', 'bettler');
  g.tick(400, () => { const b = g.Sim.krise.bettelzug(); return !!b && b.st === 'da'; });
  assert.equal(g.Sim.krise.bettelzug().st, 'da'); assert.ok(!S.flags.k5bettler);
  assert.equal(g.Sim.krise.almosen('arbeit').ok, true); assert.equal(S.flags.k5bettler, 'arbeit');
  assert.equal(S.season, 'herbst'); assert.ok(S.seasonDay <= 2, 'der Herbst wartet, bis der Winterbericht steht');
  g.restoreRandom();
  g = mboot('seuche'); S = g.Sim.S; g.tick(8);
  assert.ok(g.Sim.events.sick().length >= 3 && S.agents.find(a => a.name === 'Lenz').sev, 'drei Kranke, der Lenz schwer'); assert.ok(!S.agents.some(a => a.med), 'die Medizin liegt im Speicher');
  assert.equal(g.Sim.krise.einlagern('medizin', -5), -2); g.tick(3); assert.equal(S.agents.filter(a => a.med).length, 2);
  g.restoreRandom();
  // Versprengte: mit Schutzbrief kehren sie um
  g = mboot('soldaten', 1, { profil: 'gehorsam' }); S = g.Sim.S; A = playTo(g, 'soldaten', 'versprengte');
  assert.ok(g.Sim.krise.schutz() > 0, 'wer geliefert hat, hat einen Schutzbrief');
  const dt = g.tick(300, () => { BOTS.soldaten(A); return A.stepId() === 'danach'; });
  assert.ok(dt >= 0); assert.equal(g.Sim.stat('kampf.ueberfaelle'), S.flags.k5raid, 'kein Überfall'); assert.ok(g.toasts.some(t => /Schutzbrief/.test(t) && /kehrt um/.test(t)));
  g.restoreRandom();
  // Reparaturziel: ohne Taler lässt sich der ausgebaute Turm nicht flicken – das Ziel gibt nach
  g = mboot('wasbleibt'); S = g.Sim.S; g.tick(3);
  assert.equal(S.buildings.filter(b => g.Sim.hpOf(b) < 1).length, 2, 'der Winter hat zwei Dächer beschädigt');
  S.res.bretter = 0; g.tick(30, () => g.Sim.S.tut.step > 0); assert.equal(S.tut.step, 1, 'ohne Bretter geht es trotzdem weiter');
  g.restoreRandom();
});

test('Speichern und Laden mitten in jeder Mission – auch mit offener Forderung und offener Frage: nach dem Laden lässt sie sich zu Ende spielen', () => {
  const st = speicher();
  for (const [id, stepId, offen] of [['schlechtesjahr', 'bericht'], ['seuche', 'vieh'], ['soldaten', 'aushebung', 'forderung'], ['palisaden', 'turm'], ['nachbar', 'bund', 'frage'], ['harterwinter', 'sturm', 'frage'], ['wasbleibt', 'hauptmann', 'forderung']]) {
    const g = mboot(id, 1, { store: st });
    playTo(g, id, stepId);
    if (offen === 'forderung') { const dt = g.tick(400, () => { const f = g.Sim.krise.forderung(); return !!f && f.st === 'da'; }); assert.ok(dt >= 0, `${id}: der Trupp kommt an`); }
    else g.tick(offen ? 1 : 9);
    if (offen === 'frage') assert.ok(g.Sim.k5.frage(), `${id}: eine Frage ist offen`);
    const json = g.Sim.serialize(), before = JSON.parse(json); g.restoreRandom();
    const h = mboot(id, 3, { store: st }); h.Sim.load(json); h.Tutorial.start(h.MISSIONS[id]);
    assert.equal(h.MISSIONS[id].steps[h.Sim.S.tut.step].id, stepId, `${id}: falscher Schritt nach dem Laden`);
    assert.equal(h.Sim.S.tut.phase, 'goals');
    assert.deepEqual(h.Sim.S.res, before.res, `${id}: Vorräte nach dem Laden verändert (onStart doppelt gelaufen?)`);
    assert.deepEqual(h.Sim.S.flags, before.flags, `${id}: Missionszustand nach dem Laden verändert`);
    assert.deepEqual(h.Sim.S.krise.lager, before.krise.lager); assert.equal(h.Sim.S.season, before.season); assert.equal(h.Sim.S.seasonDay, before.seasonDay);
    if (offen === 'forderung') assert.equal(h.Sim.krise.forderung().st, 'da', `${id}: die Forderung ist nach dem Laden noch offen`);
    if (offen === 'frage') assert.equal(h.Sim.k5.frage(), before.flags.k5frage);
    const r = playHeadless(h, id, 9000);
    assert.ok(r.won, `${id}: nach dem Laden nicht gewonnen (${why(r)})`);
    h.restoreRandom();
  }
});

test('Fieber: Schwere Fälle sterben nach Pflege, nicht nach Würfel – Medizin zuerst für die Schwersten, üppige Kost rettet, normale nie', () => {
  // (1) derselbe schwere Fall, acht Saaten: bei normaler Kost stirbt er immer, bei üppiger nie, mit Medizin nie
  const fall = (seed, ration, med, sev = true) => {
    const g = mboot('schlechtesjahr', seed), S = g.Sim.S, P = g.BALANCE.events.plague; P.house = 0; P.close = 0;
    g.Sim.setRation(ration); S.res.medizin = med; S.res.proviant = 900;
    const a = S.agents.find(q => q.base === 'knecht');
    g.Sim.events.trigger('plague', { warn: 0, ids: [a.id], severe: sev }); g.tick(2);
    const c0 = g.Sim.events.care(a);
    g.tick(700, () => !g.Sim.events.sick().length);
    const out = { tot: !S.agents.includes(a), c0, toasts: g.toasts.slice(), med: S.res.medizin };
    g.restoreRandom(); return out;
  };
  for (let seed = 1; seed <= 8; seed++) {
    const normal = fall(seed, 1, 0), ueppig = fall(seed, 2, 0), karg = fall(seed, 0, 0), medizin = fall(seed, 0, 1), gefahr = fall(seed, 2, 0, 2), gefahrMed = fall(seed, 1, 1, 2);
    assert.ok(normal.tot, `Saat ${seed}: schwer krank bei normaler Kost und ohne Medizin – stirbt`);
    assert.ok(karg.tot, `Saat ${seed}: karge Kost – stirbt`);
    assert.ok(!ueppig.tot, `Saat ${seed}: durchgehend üppige Kost bringt ihn durch`);
    assert.ok(!medizin.tot && medizin.med === 0, `Saat ${seed}: Medizin rettet, auch bei karger Kost`);
    assert.ok(gefahr.tot, `Saat ${seed}: bei Lebensgefahr (Stufe 2) hilft üppige Kost nicht mehr`);
    assert.ok(!gefahrMed.tot, `Saat ${seed}: bei Lebensgefahr rettet Medizin`);
    if (seed === 1) {
      // Vorwarnung mit Frist und dem Hinweis, was hilft
      assert.equal(normal.c0.sev, 1); assert.equal(normal.c0.safe, false); assert.ok(normal.c0.left > 100 && normal.c0.left <= 130, 'bei normaler Kost bleiben gut zwei Minuten: ' + normal.c0.left);
      assert.match(normal.c0.text, /braucht Medizin oder üppige Kost/);
      assert.ok(normal.toasts.some(t => /ist schwer krank! Ohne Medizin oder üppige Kost bleiben etwa/.test(t)), 'Warnung gleich zu Beginn');
      assert.ok(normal.toasts.some(t => /geht es sehr schlecht/.test(t)), 'zweite Warnung');
      assert.equal(ueppig.c0.safe, true); assert.match(ueppig.c0.text, /üppiger Kost kommt er durch/);
      assert.ok(karg.c0.left < normal.c0.left, 'karge Kost verkürzt die Frist');
      assert.equal(gefahr.c0.sev, 2); assert.match(gefahr.c0.text, /nur noch Medizin/); assert.ok(gefahr.toasts.some(t => /Lebensgefahr! Jetzt hilft nur noch Medizin/.test(t)));
    }
  }
  // (2) wer mittendrin auf üppig umstellt, rettet ihn noch – wer zu spät kommt, nicht
  for (const [nach, lebt] of [[40, true], [120, false]]) {
    const g = mboot('schlechtesjahr', 3), S = g.Sim.S, P = g.BALANCE.events.plague; P.house = 0; P.close = 0; S.res.proviant = 900; S.res.medizin = 0;
    const a = S.agents.find(q => q.base === 'knecht'); g.Sim.events.trigger('plague', { warn: 0, ids: [a.id], severe: true });
    g.tick(2); assert.equal(a.sev, 1); a.sick = 240; g.tick(nach - 2); g.Sim.setRation(2); g.tick(600, () => !g.Sim.events.sick().length);
    assert.equal(S.agents.includes(a), lebt, `üppig nach ${nach} s`);
    g.restoreRandom();
  }
  // (3) gezielte Zuteilung: eine Flasche, zwei Kranke – der schwere Fall bekommt sie, gleich wo er in der Liste steht
  const g = mboot('schlechtesjahr', 2), S = g.Sim.S, P = g.BALANCE.events.plague; P.house = 0; P.close = 0;
  const kn = S.agents.filter(q => q.base === 'knecht'), leicht = kn[0], schwer = kn[kn.length - 1];
  S.res.medizin = 0;
  g.Sim.events.trigger('plague', { warn: 0, ids: [leicht.id], severe: false }); g.Sim.events.trigger('plague', { warn: 0, ids: [schwer.id], severe: true });
  g.tick(5); assert.ok(!leicht.med && !schwer.med);
  S.res.medizin = 1; g.tick(2);
  assert.ok(schwer.med && !schwer.sev, 'der schwere Fall bekommt die Medizin'); assert.ok(!leicht.med, 'der leichte wartet'); assert.equal(S.res.medizin, 0);
  assert.ok(g.toasts.some(t => t.includes(schwer.name) && /Schlimmste ist überstanden/.test(t)));
  assert.equal(g.Sim.events.care(schwer).safe, true); assert.equal(g.Sim.events.care(g.Sim.S.agents.find(q => !(q.sick > 0))), null);
  g.restoreRandom();
});

test('Die Seuche: Bei gutem Spiel stirbt niemand (alle Profile, Saaten 1–6); Tote sind die Folge von Entscheidungen', () => {
  const tote = S => (S.flags.k5tote || []).length;
  for (const profil of ['hilfsbereit', 'eigennuetzig', 'gehorsam']) for (let seed = 1; seed <= 6; seed++) {
    const g = mboot('seuche', seed, { profil }), S = g.Sim.S, r = playHeadless(g, 'seuche', 9000);
    assert.ok(r.won, `${profil} (Saat ${seed}): ${why(r)}`);
    assert.equal(tote(S), 0, `${profil} (Saat ${seed}): gestorben ${(S.flags.k5tote || []).join(', ')}`);
    assert.equal(S.flags.k5w_schwaig, profil === 'hilfsbereit' ? 'alles' : profil === 'gehorsam' ? 'essen' : 'nichts');
    assert.equal(S.flags.k5rueck, 1, 'der Rückfall ist gekommen – und versorgt worden');
    g.restoreRandom();
  }
  // Wer bei normaler Kost bleibt, verliert die schweren Fälle, für die keine Medizin da ist
  let summe = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const g = mboot('seuche', seed, { profil: 'eigennuetzig' }), S = g.Sim.S, A = makeApi(g, false);
    for (let t = 0; t < 9000 && !g.ui.won && !g.ui.lost; t += 2) { BOTS.seuche(A); if (S.tut.step > 0) g.Sim.setRation(1); g.tick(2); }
    summe += tote(S); assert.ok(tote(S) <= 3);
    g.restoreRandom();
  }
  assert.ok(summe >= 3, `normale Kost kostet über sechs Saaten Leben (${summe})`);
  // Die Bitte der Schwaiger: Wer alle Medizin hinüberschickt und beim Rückfall keine nachkauft, verliert den Kranken – wer nachkauft, nicht
  for (const kauft of [false, true]) {
    const g = mboot('seuche', 2, { profil: 'hilfsbereit' }), S = g.Sim.S, A = playTo(g, 'seuche', 'bitte');
    g.tick(40, () => { if (!S.flags.k5w_schwaig) BOTS.seuche(A); return !!S.flags.k5w_schwaig; });
    assert.equal(S.flags.k5w_schwaig, 'alles'); S.res.medizin = 0;
    g.tick(40, () => !!S.flags.k5rueck); assert.equal(S.flags.k5rueck, 1); g.tick(2);
    const a = g.Sim.events.sick().find(q => q.sev === 2); assert.ok(a, 'ein Rückfall in Lebensgefahr');
    assert.ok(g.toasts.some(t => /flackert noch einmal auf/.test(t) && /kein Tropfen Medizin/.test(t) && /Xaver/.test(t)), 'die Meldung sagt, was fehlt und wo es das gibt');
    const goal = g.MISSIONS.seuche.steps.find(s => s.id === 'bitte').goals[1];
    assert.match(goal.test(S)[1], new RegExp(a.name + ': braucht Medizin – noch \\d:\\d\\d'), 'die Aufgabenzeile nennt den Kranken und die Frist');
    assert.ok(S.trader && S.trader.state === 'waiting', 'der Xaver steht noch da');
    if (kauft) { g.tick(60); assert.equal(g.Sim.buy('medizin', 1), 1); }
    g.tick(200);
    assert.equal(S.agents.includes(a), kauft, kauft ? 'mit nachgekaufter Medizin überlebt er' : 'ohne Medizin stirbt er');
    assert.equal(tote(S), kauft ? 0 : 1); assert.ok(!g.ui.lost);
    g.restoreRandom();
  }
  // Wer gar nichts tut, verliert den Lenz
  // (nicht bei jedem Würfelwurf: über 40 Saaten sind es rund 70 % – deshalb zählt die Quote, nicht die einzelne Saat)
  let lenz = 0;
  for (let seed = 1; seed <= 8; seed++) { const g = mboot('seuche', seed), S = g.Sim.S; g.tick(260); if (!S.agents.some(a => a.name === 'Lenz') && tote(S) >= 1) lenz++; g.restoreRandom(); }
  assert.ok(lenz >= 3, `ohne Medizin und bei normaler Kost stirbt der Lenz meistens (${lenz} von 8)`);
});

test('Logik-Durchlauf: jede Mission lässt sich einzeln (ohne Vorgeschichte) bis zum Sieg spielen – zwei Saaten, vernünftige Zeit, Zahlen für den Sieg-Bildschirm', () => {
  for (const id of IDS) for (const seed of [1, 5]) {
    const g = mboot(id, seed), m = g.MISSIONS[id], S = g.Sim.S;
    const r = playHeadless(g, id, 9000);
    assert.ok(r.won, `${id} (Saat ${seed}): ${why(r)}`);
    assert.equal(S.tut.step, m.steps.length, `${id}: nicht alle Schritte durchlaufen`);
    const [lo, hi] = id === 'wasbleibt' ? [1.5, 15] : [6, 32];
    assert.ok(r.t >= lo * 60 && r.t <= hi * 60, `${id}: der Bot braucht ${(r.t / 60).toFixed(1)} min`);
    const v = m.victory, stats = v.stats(S);
    assert.ok(v.title && v.text); assert.equal(stats.length, 4);
    for (const s of stats) { assert.equal(s.length, 3); assert.ok(Number.isFinite(s[1]) && s[1] >= 0, `${id}: Sieg-Zahl ${s[2]} = ${s[1]}`); }
    assert.ok(S.agents.filter(a => !a.gast).length >= 8, `${id}: zu viele Leute verloren (${S.agents.length})`);
    assert.ok(S.cows.length + g.Sim.jahr.inValley().length >= 5, `${id}: Herde`);
    assert.ok(g.Sim.krise.fortschritt.lesen().missionen[id], `${id}: der Abschluss steht im Fortschrittsspeicher`);
    if (id === 'schlechtesjahr') { assert.equal(S.season, 'fruehling'); assert.ok((S.flags.k5hunger || 0) <= 150, 'ohne Hunger durch den Winter'); assert.ok(S.flags.k5bettler); }
    if (id === 'seuche') assert.ok(!g.Sim.events.sick().length && S.flags.k5w_schwaig);
    if (id === 'soldaten') assert.equal(S.flags.k5fordN, 3, 'drei Forderungen beantwortet');
    if (id === 'palisaden') { assert.ok(g.Sim.krise.alarmplan().ring && g.Sim.builtOf('wachturm')[0].lvl >= 1 && g.Sim.kampf.patrol.list().length >= 1); // seit die Marodeure wirklich bis an die Wand heraufkommen (statt im Tal „am Tor zu rütteln“), vertreibt sie oft schon der Wachturm, bevor die Palisade ihr Urteil spricht
      assert.ok(g.toasts.some(t => /Palisade hält|Marodeure sind abgezogen/.test(t)) && !g.toasts.some(t => /Marodeure plündern/.test(t)), 'die Marodeure scheitern an Wand und Turm, geplündert wird nicht'); }
    if (id === 'nachbar') assert.ok(g.Sim.krise.buendnis().length >= 1 && g.Sim.stat('krise.aufgenommen') >= 2 && g.Sim.krise.nachbarn().some(n => n.tot));
    if (id === 'harterwinter') { assert.equal(S.season, 'fruehling'); assert.ok(g.Sim.stat('krise.daecher') >= 5); }
    if (id === 'wasbleibt') { assert.ok(S.flags.k5ende); assert.equal(v.id, S.flags.k5ende); assert.match(v.outlook, /ALMSIMULATOR/); }
    g.restoreRandom();
  }
});

test('Ganze Kampagne je Entscheidungsprofil: alle sieben Missionen in Folge gewinnbar – und verschiedene Spielweisen führen zu verschiedenen Enden', () => {
  const ENDE = { hilfsbereit: 'talschaft', gehorsam: 'fahne', widerstaendig: 'frei', eigennuetzig: 'allein', barmherzig: 'offen', 'eigennuetzig+gehen': 'davon' };
  const seen = {};
  for (const lauf of Object.keys(ENDE)) {
    const [profil, gehen] = lauf.split('+'), st = speicher();
    let ende = null;
    for (const id of IDS) {
      const g = mboot(id, 1, { store: st, profil, gehen: !!gehen });
      const r = playHeadless(g, id, 9000);
      assert.ok(r.won, `${lauf}/${id}: ${why(r)}`);
      const o = st.get(KEY); assert.ok(o.missionen[id] && o.k5, `${lauf}/${id}: Fortschritt gespeichert`);
      if (id === 'wasbleibt') { ende = g.MISSIONS.wasbleibt.victory; assert.equal(ende.id, g.Sim.S.flags.k5ende); assert.ok(ende.title.length > 5 && ende.text.length > 80, 'Abspann mit Begründung'); assert.match(ende.text, /Hinter der Kapelle/); }
      g.restoreRandom();
    }
    seen[lauf] = ende.id;
    const k = st.get(KEY);
    if (profil === 'gehorsam') assert.ok(k.k5.rel >= 20 && k.k5.rekrut, 'gehorsam: gute Beziehung, ein Knecht beim Regiment');
    if (profil === 'widerstaendig') assert.ok(k.k5.rel < 0 && k.missionen.soldaten.widersetzt >= 1);
    if (profil === 'hilfsbereit') assert.ok(Object.values(k.k5.nb).filter(n => n.bund).length >= 2 && k.missionen.nachbar.geholfen >= 2);
  }
  assert.ok(new Set(Object.values(seen)).size >= 4, 'mindestens vier verschiedene Enden: ' + JSON.stringify(seen));
  assert.deepEqual(seen, ENDE, 'jedes Profil erreicht sein Ende');
});
