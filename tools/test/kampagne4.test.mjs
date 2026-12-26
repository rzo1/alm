// Kampagne IV „Schmugglerwaren“: Datenprüfung der sieben Missionen (samt aller Wegvarianten der Getter-Texte), Startaufstellungen,
// Besonderheiten je Mission (Arrest, Sicht, Razzia mit Wiederholung, die drei Wege im „Doppelten Spiel“, die Falle, Verräter, Warnung des
// Militärs, die drei Wege beim Zöllner, die drei Schlüsse), Niederlagen, Speichern/Laden mitten in jeder Mission (auch mitten in einem Gang
// und in einer Hausdurchsuchung), der maßvolle Übergang ins Endlosspiel und ein Logik-Durchlauf je Mission und Weg mit zwei Saaten.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';
import { makeApi, BOTS, playHeadless } from '../missionbot.mjs';

const IDS = ['grenze', 'salz', 'versteck', 'doppelspiel', 'bande', 'zoellner', 'ueberberge'];
const WEGE = { doppelspiel: ['list', 'verrat', 'geld'], bande: ['list', 'gewalt'], zoellner: ['list', 'geld', 'gewalt'], ueberberge: ['list', 'gewalt', 'flucht'] };
const mboot = (id, seed = 1) => boot(id, seed, { missions: true });
const withWeg = (weg, fn) => { const was = globalThis.ALM_WEG; globalThis.ALM_WEG = weg || 'list'; try { return fn(); } finally { globalThis.ALM_WEG = was; } };
function playTo(g, id, stepId, max = 5000, until) {
  const A = makeApi(g, false);
  for (let t = 0; t < max; t += 2) { if (A.stepId() === stepId && (!until || until())) return A; BOTS[id](A); g.tick(2); assert.ok(!g.ui.lost, 'unerwartete Niederlage: ' + (g.ui.lost && g.ui.lost.text)); }
  assert.fail(`Schritt ${stepId} nicht erreicht (steht bei ${A.stepId()})`);
}
const stepOf = (g, id, stepId) => g.MISSIONS[id].steps.find(s => s.id === stepId);
const sw = (g, k) => g.Sim.stat('schmuggel.' + k);

test('Kampagne IV: alle sieben Missionen sind eingetragen, vorhanden und haben ein Drehbuch', () => {
  const g = mboot('grenze');
  assert.equal(g.CAMPAIGNS[3].id, 'schmuggel');
  assert.deepEqual(g.CAMPAIGNS[3].missions.map(m => m.id), IDS);
  for (const m of g.CAMPAIGNS[3].missions) { assert.ok(g.MISSIONS[m.id], m.id + ' fehlt'); assert.equal(g.MISSIONS[m.id].title, m.title); assert.equal(g.MISSIONS[m.id].id, m.id); assert.equal(g.MISSIONS[m.id].campaign, 'schmuggel'); assert.equal(typeof BOTS[m.id], 'function'); assert.equal(g.MISSIONS[m.id].schmuggel, true); }
  assert.match(g.MISSIONS.ueberberge.victory.outlook, /Unsichere Zeiten/, 'der Abschluss der Kampagne weist auf Kampagne V');
  for (const id of IDS.slice(0, 6)) assert.ok(!g.MISSIONS[id].victory.outlook, id + ': nur die Schlussmission hat einen Ausblick');
  assert.equal(g.PORTRAITS.griesbacher, 'Oberaufseher Griesbacher');
  // die Drehbücher tragen für den Browser Helfer und Weg im Quelltext mit
  const src = withWeg('gewalt', () => BOTS.zoellner.toString());
  assert.match(src, /^zoellner\(A\) \{/); assert.match(src, /"gewalt"/); assert.doesNotThrow(() => new Function(`return { ${src} }`)());
  g.restoreRandom();
});

test('Missionsdaten: Gebäude, Waren, Zielarten, Aktionen, Verweise und Texte stimmen – für jeden Weg', () => {
  const g = mboot('grenze'), { MISSIONS, BUILDINGS, BUILD_ORDER, RES, Tutorial, PORTRAITS, BALANCE } = g, S = g.Sim.S;
  const HL = /^(\[data-(act|s|build|ev)[\^]?="[^"]+"\]|#[a-z-]+|\.[a-z-]+)(,(\[data-(act|s|build|ev)[\^]?="[^"]+"\]|#[a-z-]+|\.[a-z-]+))*$/;
  for (const id of IDS) for (const weg of ['', 'verrat', 'geld', 'list', 'gewalt']) for (const ende of ['', 'rein', 'bande', 'fort']) {
    if ((weg && !WEGE[id]) || (ende && id !== 'ueberberge') || (weg && ende)) continue;
    S.flags.k4weg = weg; S.flags.k4ende = ende;
    const m = MISSIONS[id], at = `${id}${weg ? '/' + weg : ''}`;
    assert.equal(m.diff, 'normal', `${at}: Schwierigkeit`);
    for (const b of m.start.buildings) assert.ok(BUILDINGS[b.type], `${at}: Startgebäude ${b.type}`);
    for (const k in m.start.res) assert.ok(RES[k], `${at}: Startware ${k}`);
    for (const u of m.start.unlocked) assert.ok(BUILDINGS[u] && BUILD_ORDER.includes(u), `${at}: freigeschaltet ${u}`);
    assert.ok(m.victory && m.victory.title && m.victory.text.length > 80 && m.victory.stats, `${at}: Sieg-Text`);
    assert.ok(!/undefined/.test(m.victory.text), `${at}: Sieg-Text „${m.victory.text}“`);
    if (m.deadline) assert.ok(m.deadline.day >= 2 && m.deadline.text && m.deadline.label, `${at}: Stichtag`);
    assert.ok(m.fail.length >= 2); for (const f of m.fail) assert.ok(typeof f.test === 'function' && f.text.length > 20, `${at}: Niederlage`);
    const acts = list => { for (const a of list || []) {
      assert.ok(Tutorial.ACT[a.do], `${at}: Aktion ${a.do}`);
      if (a.do === 'give') for (const k in a.res) assert.ok(RES[k], `${at}: give ${k}`);
      if (a.do === 'weather') assert.ok(g.WEATHER[a.type] && (!a.then || g.WEATHER[a.then]), `${at}: Wetter ${a.type}`);
      if (a.do === 'call') assert.equal(typeof a.fn, 'function');
      if (a.do === 'guests') assert.ok(a.n > 0 && m.gaeste, `${at}: Gäste`);
      if (a.do === 'toast') assert.ok(a.text.length > 8);
      if (a.do === 'clock') assert.ok(a.to >= 0 && a.to < 24);
    } };
    const says = lines => { assert.ok(Array.isArray(lines) && lines.length, `${at}: Gespräch fehlt`); for (const l of lines) { assert.ok(PORTRAITS[l.who], `${at}: Sprecher ${l.who}`); assert.ok(l.text && l.text.length > 8 && l.text.length < 260, `${at}: Dialogzeile (${l.text.length} Zeichen) „${l.text}“`); } };
    const unlocked = new Set((m.start.unlocked || []).concat(m.start.buildings.some(b => b.type === 'kraxenkammer') ? ['kraxenkammer', 'versteck_kreuz'] : [])), ids = new Set();
    let chapter = 0;
    assert.ok(m.steps.length >= 4, `${at}: zu wenige Schritte`);
    for (const st of m.steps) {
      const sat = `${at}/${st.id}`;
      assert.ok(st.id && !ids.has(st.id), `${sat}: Schritt-Id doppelt`); ids.add(st.id);
      assert.ok(st.title && st.chapter === chapter + 1, `${sat}: Kapitelnummer ${st.chapter} nach ${chapter}`); chapter = st.chapter;
      says(st.intro); says(st.outro);
      for (const u of st.unlock || []) { assert.ok(BUILDINGS[u] && BUILDINGS[u].cost && BUILD_ORDER.includes(u), `${sat}: Freischaltung ${u}`); unlocked.add(u); }
      acts(st.onStart); acts(st.onComplete);
      if (st.tick) assert.equal(typeof st.tick, 'function');
      for (const t of st.timers || []) { assert.ok(t.id && t.do && t.do.length, `${sat}: Zeitgeber`); acts(t.do); if (t.after) assert.ok(st.goals.some(q => q.id === t.after), `${sat}: Zeitgeber nach unbekanntem Ziel ${t.after}`); }
      const gids = new Set();
      assert.ok(st.goals && st.goals.length, `${sat}: ohne Ziele`);
      for (const q of st.goals) {
        const gat = `${sat}/${q.id}`;
        assert.ok(q.id && !gids.has(q.id), `${gat}: Ziel-Id doppelt`); gids.add(q.id);
        assert.ok(Tutorial.CHECK[q.type], `${gat}: Zielart ${q.type}`);
        assert.ok(typeof q.text === 'string' && q.text.length > 8 && !/undefined/.test(q.text), `${gat}: Zieltext`);
        if (q.after) assert.ok(st.goals.some(o => o.id === q.after), `${gat}: after ${q.after} unbekannt`);
        if (q.b) assert.ok(BUILDINGS[q.b] && unlocked.has(q.b), `${gat}: ${q.b} ist an dieser Stelle noch nicht freigeschaltet`);
        if (q.type === 'res') assert.ok(RES[q.key], `${gat}: Ware ${q.key}`);
        if (q.type === 'stat') assert.match(q.key, /^schmuggel\.(gaenge|ware\.(salz|kaffee|tabak|saccharin)|verkauft\.(salz|kaffee|tabak|saccharin)|razzien)$/, `${gat}: Zähler ${q.key}`);
        if (q.type === 'fn') assert.equal(typeof q.test, 'function');
        if (q.type === 'flag') assert.match(q.key, /^k4/, `${gat}: Merker ${q.key}`);
        if (typeof q.mark === 'string') { assert.match(q.mark, /^(trader|agent|foe|agent:(sepp|vroni)|building:[a-z_]+)$/, `${gat}: Markierung ${q.mark}`); if (q.mark.startsWith('building:')) assert.ok(BUILDINGS[q.mark.slice(9)], `${gat}: Markierung ${q.mark}`); }
        if (q.hl) assert.match(q.hl, HL, `${gat}: Hervorhebung ${q.hl}`);
        const bb = q.hl && q.hl.match(/data-build="([a-z_]+)"/); if (bb) assert.ok(unlocked.has(bb[1]), `${gat}: Hervorhebung zeigt auf ${bb[1]}, das noch nicht in der Bauleiste steht`);
      }
    }
  }
  g.restoreRandom();
});

test('Startaufstellungen: jede Mission lässt sich erzeugen, läuft fehlerfrei an und hält die Regeln der Alm ein', () => {
  for (const id of IDS) {
    const g = mboot(id), S = g.Sim.S, m = g.MISSIONS[id], M = g.Sim.schmuggel;
    assert.equal(S.mission, id); assert.equal(S.mode, 'tutorial'); assert.equal(S.diff, 'normal'); assert.ok(M.active(), `${id}: Schmuggel läuft`);
    for (const b of m.start.buildings) {
      assert.ok(S.buildings.some(q => q.type === b.type && q.x === b.x && q.z === b.z), `${id}: ${b.type} steht nicht, wo es soll`);
      // nur die aus den Kampagnen I/II übernommenen Plätze (Weide am Bach, Sudhütte am Holunder) sind älter als die heutigen Bauregeln
    }
    if (id !== 'grenze') { assert.ok(M.hub(), `${id}: Kraxenkammer steht`); assert.ok(S.unlocked.includes('kraxenkammer') && S.unlocked.includes('versteck_kreuz'), `${id}: Schmuggelbauten in der Bauleiste`); assert.ok(M.paths().some(p => p.known), `${id}: ein Steig ist bekannt`); assert.ok(M.patrols().known, `${id}: die Runden sind bekannt`); }
    else { assert.ok(!M.hub()); assert.ok(!M.paths().some(p => p.known)); assert.ok(g.Sim.canPlace('kraxenkammer', -30, -20, 0).ok, 'der vorgeschlagene Platz der Kraxenkammer ist frei'); }
    if (id === 'versteck') assert.ok(g.Sim.canPlace('versteck_kreuz', -22, -34, 0).ok, 'der vorgeschlagene Platz des Almkreuzes ist frei');
    if (id === 'zoellner') assert.ok(g.Sim.canPlace('wachturm', 2, 30, 0).ok, 'der vorgeschlagene Platz des Wachturms ist frei: ' + g.Sim.canPlace('wachturm', 2, 30, 0).why);
    if (id === 'ueberberge') { assert.equal(g.Terrain.map.land, 'hochgebirge'); assert.ok(M.paths().some(p => p.id === 'pass' && p.known), 'der Pass ist ein Übergang'); assert.ok(g.Sim.canPlace('wachturm', 10, 28, 0).ok, 'Platz für den Wachturm'); assert.equal(M.blood(), 6); assert.equal(M.military().st, 'frist'); }
    if (['doppelspiel', 'bande', 'zoellner'].includes(id)) { const st = M.stashes(); assert.deepEqual(st.map(s => s.type).sort(), ['versteck_boden', 'versteck_keller', 'versteck_kreuz', 'versteck_nische']); assert.ok(st.every(s => s.fertig)); assert.ok(st.find(s => s.type === 'versteck_nische').fern); }
    if (['bande', 'zoellner', 'ueberberge'].includes(id)) { assert.ok(g.Sim.kampf.hasArmory(), `${id}: Waffenkammer`); assert.ok(S.res.gewehr >= 4 && S.flags.wehr); }
    g.tick(300);
    assert.ok(!g.ui.lost, `${id}: Niederlage nach fünf Minuten Nichtstun`);
    for (const a of g.Sim.almen.list()) { assert.ok(a.main <= a.mainMax, `${id}: ${a.name} hat ${a.main} Hauptgebäude`); assert.ok(a.pastures <= a.pastureMax, `${id}: ${a.name} Weiden`); assert.ok(a.founded); }
    for (const b of S.buildings) {
      if (g.BUILDINGS[b.type].worker) assert.ok(b.worker, `${id}: ${b.type} hat zu Beginn keinen Arbeiter`);
      if (b.type === 'stall') assert.ok(S.cows.filter(c => c.stall === b.id).length <= g.BUILDINGS.stall.cows, `${id}: Stall überfüllt`);
    }
    assert.ok(S.agents.every(a => a.home && g.Sim.getB(a.home)), `${id}: Bewohner ohne Bett`);
    assert.ok(S.agents.length <= g.Sim.housing().cap, `${id}: mehr Leute als Betten`);
    assert.ok(S.agents.filter(a => M.canCarry(a)).length >= 6, `${id}: genug Leute für Kraxen`);
    assert.ok(S.cows.length === (m.start.cows || 0) && S.cows.every(c => c.stall), `${id}: Kühe`);
    assert.ok(S.sat > 50, `${id}: Zufriedenheit zu Beginn ${S.sat.toFixed(0)}`);
    assert.equal(S.tut.phase, 'goals');
    assert.ok(g.ui.view && g.ui.view.length, `${id}: Aufgabenliste leer`);
    assert.ok(S.schmuggel.almrecht);
    g.restoreRandom();
  }
});

test('Die Grenze: erst der Kundschafter öffnet den Steig, der Ausguck lernt die Runden, die Streife rückt zum Zuschauen aus', () => {
  const g = mboot('grenze'), S = g.Sim.S, M = g.Sim.schmuggel;
  assert.ok(!M.plan({ pfad: 'w', traeger: 2, ware: { salz: 12 } }).ok, 'ohne Kraxenkammer kein Gang');
  const A = playTo(g, 'grenze', 'steig');
  assert.ok(!M.plan({ pfad: 'w', traeger: 2, ware: { salz: 12 } }).ok, 'ohne Kundschafter kein Gang');
  playTo(g, 'grenze', 'streife'); assert.ok(M.paths().find(p => p.id === 'w').known);
  g.tick(3); assert.ok(S.zoll.length >= 1 && !S.zoll.some(z => z.rz), 'eine Streife ist ausgerückt');
  assert.ok(!M.patrols().known);
  playTo(g, 'grenze', 'gang'); assert.ok(M.patrols().known);
  playTo(g, 'grenze', 'xaver'); assert.ok(S.res.salz >= 12 && sw(g, 'gaenge') >= 1);
  assert.equal(A.stepId(), 'xaver');
  g.restoreRandom();
});

test('Salz bei Nacht: Tausch statt Taler, der Hehler bei der Kapelle, ein Knecht im Arrest und der Gang im Nebel', () => {
  const g = mboot('salz'), S = g.Sim.S, M = g.Sim.schmuggel;
  // ein Gang gegen Taler zählt nicht als Tausch
  const r = M.send({ pfad: 'w', traeger: 1, ware: { salz: 2 } }); assert.ok(r); g.tick(1); assert.ok(!S.flags.k4tausch); M.abort(r.id);
  playTo(g, 'salz', 'hehler'); assert.ok(S.flags.k4tausch);
  assert.ok(M.fence().da && M.fence().wo === 'treff', 'der Hehler wartet am Treffpunkt'); assert.ok(g.Sim.isNight());
  const p0 = M.price('salz');
  playTo(g, 'salz', 'vollmond'); assert.ok(M.price('salz') < p0, 'der Salzmarkt sättigt sich');
  const arr = S.agents.filter(a => a.duty && a.duty.k === 'schwarz' && a.duty.role === 'arrest');
  assert.equal(arr.length, 1, 'genau einer sitzt im Arrest'); assert.ok(arr[0].base !== 'sepp' && arr[0].base !== 'vroni'); assert.equal(sw(g, 'erwischt'), 1);
  assert.ok(!S.flags.k4dunkel); assert.equal(S.weather.type, 'rain');
  g.tick(15); assert.ok(M.lage().nebel && M.lage().sicht < 12, `im Nebel sieht ein Finanzer keine zwölf Meter (${M.lage().sicht.toFixed(1)})`);
  playTo(g, 'salz', 'kaffee'); assert.ok(S.flags.k4dunkel && sw(g, 'ware.salz') >= 30);
  g.restoreRandom();
});

test('Das Versteck: Wer nichts versteckt, dem finden sie alles – sie kommen wieder, und nach dem dritten Fund ist das Almrecht dahin', () => {
  const g = mboot('versteck'), S = g.Sim.S, M = g.Sim.schmuggel, A = makeApi(g, false);
  playTo(g, 'versteck', 'razzia'); g.tick(2);
  assert.ok(M.level() >= 2, 'die Alm ist im Visier'); assert.ok(M.status().razzia && M.status().razzia.st === 'warn');
  assert.ok(S.res.tabak >= 6 && S.res.kaffee >= 4, 'frische Ware liegt offen');
  // der Spieler tut nichts: Fund, Strafe, Wiederholung
  let dt = g.tick(900, () => (S.flags.k4fund || 0) >= 1); assert.ok(dt >= 0, 'die erste Durchsuchung findet die offene Ware');
  assert.equal(S.res.tabak, 0); assert.equal(S.schmuggel.vorstrafen, 1); assert.ok(!g.ui.lost);
  dt = g.tick(300, () => !!M.status().razzia); assert.ok(dt >= 0, 'sie sagen sich wieder an');
  // jetzt mit dem Drehbuch: Die zweite Durchsuchung geht leer aus, die Mission läuft weiter
  dt = g.tick(1500, () => { BOTS.versteck(A); return A.stepId() === 'nische'; }); assert.ok(dt >= 0, 'nach einer sauberen Durchsuchung geht es weiter');
  assert.equal(sw(g, 'razzien'), 1);
  // Almrecht: dritter Fund = Niederlage
  S.schmuggel.vorstrafen = 2; S.res.kaffee = 5; M.raid({ sofort: true }); g.tick(1);
  assert.ok(g.ui.lost && /Almrecht/.test(g.ui.lost.text));
  g.restoreRandom();
});

test('Das Versteck: Hebt die Streife die Nische aus, bleibt die Mission lösbar; der Hehler kommt jede Nacht wieder', () => {
  const g = mboot('versteck', 2), S = g.Sim.S, M = g.Sim.schmuggel, A = makeApi(g, false);
  playTo(g, 'versteck', 'nische', 5000, () => !!S.flags.k4depot);
  const n = g.Sim.builtOf('versteck_nische')[0]; assert.ok(M.stash(n.id).used > 0 && M.stash(n.id).fern);
  S.schmuggel.lager[n.id] = {};   // die Streife war schneller
  const dt = g.tick(600, () => { BOTS.versteck(A); return A.stepId() === 'liefern'; }); assert.ok(dt >= 0, 'weiter trotz ausgehobener Nische'); assert.ok(S.flags.k4aus);
  S.schmuggel.hehler.da = 0; S.clock = 23; g.tick(1); assert.ok(M.fence().da, 'der Hehler ist wieder da');
  g.restoreRandom();
});

test('Doppeltes Spiel: drei Wege senken den Verdacht – und jeder hat seine Folge', () => {
  for (const [weg, tat] of [['verrat', g => g.Sim.schmuggel.rival('verraten')], ['geld', g => { for (let i = 0; i < 6 && g.Sim.schmuggel.suspicion() >= 45; i++) g.Sim.schmuggel.bribe(50); }], ['list', null]]) withWeg(weg, () => {
    const g = mboot('doppelspiel', 2), S = g.Sim.S, M = g.Sim.schmuggel;
    assert.equal(S.schmuggel.bande.st, 'aktiv'); assert.equal(M.level(), 2);
    playTo(g, 'doppelspiel', 'wahl'); assert.ok(M.status().razzia.hin, 'der Zöllner ist hingehalten');
    const v0 = M.suspicion(); assert.ok(v0 >= 60);
    if (tat) { tat(g); g.tick(2); }
    playTo(g, 'doppelspiel', 'auftrag'); assert.equal(S.flags.k4weg, weg, 'der Weg wird erkannt'); assert.ok(M.suspicion() < 45);
    if (weg === 'list') assert.ok(S.flags.k4lock >= 1, 'ein Lockvogel ist gefilzt worden');
    const A = playTo(g, 'doppelspiel', 'folgen'); g.tick(2);
    const goal = stepOf(g, 'doppelspiel', 'folgen').goals[0];
    if (weg === 'verrat') { const rz = S.schmuggel.razzia; assert.ok(rz && rz.tip, 'die Brandner haben ein Versteck verraten'); assert.ok(M.stash(rz.tip).used > 0); assert.match(goal.text, /verratene Versteck/); assert.ok(!goal.test(S)); }
    if (weg === 'geld') { assert.match(goal.text, /Schweigegeld/); assert.ok(!goal.test(S)); }
    if (weg === 'list') { assert.match(goal.text, /Niemand hat etwas gegen dich/); assert.ok(goal.test(S)); }
    playTo(g, 'doppelspiel', 'liefern'); assert.equal(S.flags.k4falle, 2); assert.ok(!g.ui.lost);
    assert.equal(A.stepId(), 'liefern');
    g.restoreRandom();
  });
});

test('Doppeltes Spiel: Schweigegeld verweigert = es wird geredet; wer dem Käuzchen am Tag verkauft, läuft in die Falle', () => withWeg('geld', () => {
  const g = mboot('doppelspiel', 3), S = g.Sim.S, M = g.Sim.schmuggel;
  playTo(g, 'doppelspiel', 'folgen'); g.tick(2);
  assert.ok(!g.Sim.isNight(), 'die Falle wird am Tag gestellt');
  let dt = g.tick(60, () => S.flags.k4falle === 1); assert.ok(dt >= 0); assert.ok(M.fence().da, 'der falsche Hehler steht da');
  const v0 = M.suspicion(), n = M.sellFence('tabak', 2); assert.ok(n > 0); g.tick(1);
  assert.equal(S.flags.k4falle, 2); assert.ok(M.suspicion() > v0 + 10, 'die Falle schnappt zu'); assert.ok(!M.fence().da);
  const v1 = M.suspicion();
  dt = g.tick(200, () => !!S.flags.k4geredet); assert.ok(dt >= 0, 'ohne Schweigegeld redet der Finanzer'); assert.ok(M.suspicion() > v1 + 8);
  g.tick(3); assert.equal(makeApi(g, false).stepId(), 'liefern', 'die Mission geht trotzdem weiter');
  g.restoreRandom();
}));

test('Die Bande: Helfer, Ablenkung, der Verräter mit Vorzeichen – und nach dem Gefecht die Warnung des Militärs', () => withWeg('gewalt', () => {
  const g = mboot('bande'), S = g.Sim.S, M = g.Sim.schmuggel;
  assert.equal(M.status().helfer, 2);
  playTo(g, 'bande', 'verraeter'); assert.ok(S.flags.k4helfer && S.flags.k4ablenk); g.tick(2);
  assert.ok(M.status().verrat, 'einer fragt zu viel');
  playTo(g, 'bande', 'wahl'); assert.equal(M.status().helfer, 0); assert.ok(!M.status().verrat);
  // die Zollwache steht dicht: ohne Zutun ist bald wieder eine Streife draußen
  g.tick(30); assert.ok(S.zoll.some(z => !z.rz) || S.foes.length > 0);
  playTo(g, 'bande', 'abrechnung'); g.tick(1);
  assert.equal(S.flags.k4weg, 'gewalt'); assert.ok(sw(g, 'gefechte') >= 1); assert.ok(g.Sim.stat('kampf.zoellner') >= 1);
  const goal = stepOf(g, 'bande', 'abrechnung').goals[0]; assert.match(goal.text, /Militär rückt aus/);
  if (M.blood() >= 1) { assert.equal(M.military().st, 'frist'); assert.ok(!goal.test(S)); }
  g.restoreRandom();
}));

test('Die Bande: Wer nach dem Gefecht stillhält, wird durchsucht und in Ruhe gelassen', () => withWeg('gewalt', () => {
  const g = mboot('bande', 2), S = g.Sim.S, M = g.Sim.schmuggel, K = g.Sim.kampf;
  playTo(g, 'bande', 'abrechnung'); g.tick(2);
  K.dismiss('all'); for (const k of M.WAREN) { S.res[k] = 0; } S.schmuggel.lager = {};
  if (M.blood() < 1) M.setBlood(3);
  const n = S.agents.length;
  let dt = g.tick(700, () => S.foes.some(f => f.kind === 'soldat')); assert.ok(dt >= 0, 'der Soldatentrupp kommt');
  dt = g.tick(900, () => ['stillgehalten', 'abgezogen'].includes(S.flags.k4mil)); assert.ok(dt >= 0, 'die Soldaten rücken wieder ab: ' + S.flags.k4mil);
  assert.ok(S.agents.length >= n - 1, 'ohne Widerstand gibt es kein Blutbad'); assert.ok(!g.ui.lost);
  assert.ok(stepOf(g, 'bande', 'abrechnung').goals[0].test(S));
  g.restoreRandom();
}));

test('Der Zöllner: kaufen, bloßstellen oder den Posten ausheben – drei Wege, drei Folgen', () => {
  for (const weg of WEGE.zoellner) withWeg(weg, () => {
    const g = mboot('zoellner', 2), S = g.Sim.S, M = g.Sim.schmuggel;
    assert.equal(M.level(), 3, 'der Zöllner sitzt fest am Posten');
    playTo(g, 'zoellner', 'gast'); assert.ok((S.flags.k4razzia || 0) >= 1, 'Griesbachers Durchsuchung ist überstanden');
    playTo(g, 'zoellner', 'wahl'); const h = M.house(); assert.ok(!h.kaffee && !h.tabak);
    playTo(g, 'zoellner', 'folgen'); g.tick(1);
    assert.equal(S.flags.k4weg, weg);
    const [a, m] = stepOf(g, 'zoellner', 'folgen').goals, intro = stepOf(g, 'zoellner', 'folgen').intro;
    if (weg === 'geld') { assert.ok(sw(g, 'bestochen') >= 150); assert.ok(M.suspicion() <= 45.01); assert.match(a.text, /Schweigegeld/); assert.equal(intro[0].who, 'griesbacher'); assert.ok(m.test(S)); }
    if (weg === 'list') { assert.ok(sw(g, 'razzien') >= 1); assert.ok(M.suspicion() <= 32.01, 'der Neue kennt die Alm nicht'); assert.match(a.text, /Bergkäse/); assert.match(intro[0].text, /Galizien/); assert.ok(m.test(S)); }
    if (weg === 'gewalt') {
      assert.ok(M.status().posten, 'der Posten ist ausgehoben'); assert.ok(M.blood() >= 1 && M.blood() <= 7.5); assert.equal(M.military().st, 'frist'); assert.ok(!m.test(S)); assert.match(m.text, /Soldatentrupp/);
      playTo(g, 'zoellner', 'ernte'); assert.ok(g.Sim.stat('kampf.soldat') >= 1 || ['stillgehalten', 'abgezogen'].includes(S.flags.k4mil)); assert.ok(g.Sim.builtOf('wachturm').length >= 1);
      assert.ok(S.agents.length >= 12, 'die Abwehr aus der Stellung kostet nicht die halbe Alm');
    }
    g.restoreRandom();
  });
});

test('Der Zöllner, Weg List: Wer sauber spielt, scheitert nicht am Würfel – wer Ware offen liegen lässt, wird gefunden und gewarnt', () => withWeg('list', () => {
  // (1) Die Durchsuchung nach der Falschmeldung ist „blind“: Verstecke bleiben unentdeckt, bei jeder Saat
  for (let seed = 1; seed <= 12; seed++) {
    const g = mboot('zoellner', seed), S = g.Sim.S, M = g.Sim.schmuggel;
    playTo(g, 'zoellner', 'wahl');
    const voll = M.stashes().reduce((n, s) => n + s.used, 0); assert.ok(voll >= 6, 'in den Verstecken liegt Ware');
    assert.equal(M.WAREN.reduce((n, k) => n + Math.floor(S.res[k] || 0), 0), 0, 'nichts liegt offen');
    assert.ok(M.informant(), `Saat ${seed}: die Zollwache hört zu (Verdacht ${M.suspicion().toFixed(0)})`);
    // steigt der Trupp der ersten Durchsuchung gerade erst ab, wartet der Tipp, bis er im Tal ist – er verfällt nicht
    for (let t = 0; t < 300 && !(S.schmuggel.razzia && S.schmuggel.razzia.st === 'warn'); t++) g.tick(1);
    const rz = S.schmuggel.razzia; assert.ok(rz && rz.blind && rz.streng && rz.st === 'warn', 'Griesbacher rückt an – auf falscher Fährte');
    const f0 = sw(g, 'funde');
    for (let t = 0; t < 1500 && !S.flags.k4weg; t += 2) g.tick(2);   // ohne weiteres Zutun
    assert.equal(sw(g, 'funde'), f0, `Saat ${seed}: nichts gefunden`);
    assert.equal(M.stashes().reduce((n, s) => n + s.used, 0), voll, `Saat ${seed}: die Verstecke sind unberührt`);
    assert.equal(S.flags.k4weg, 'list', `Saat ${seed}: Griesbacher wird versetzt`);
    g.restoreRandom();
  }
  // (2) Wer schlampt: offene Ware wird sicher gefunden, der Tipp ist verpufft – mit Vorwarnung und Erklärung
  const g = mboot('zoellner', 3), S = g.Sim.S, M = g.Sim.schmuggel, toasts = [];
  g.Bus.on('toast', t => toasts.push(t));
  playTo(g, 'zoellner', 'wahl');
  const goal = stepOf(g, 'zoellner', 'wahl').goals[0];
  assert.match(goal.text, /nichts offen liegen/); assert.match(goal.text, /kein Gang unterwegs/);
  assert.ok(stepOf(g, 'zoellner', 'wahl').intro.some(l => /offen/.test(l.text) && /Visier/.test(l.text)), 'der Sepp sagt, was „sauber“ heißt');
  const f1 = sw(g, 'funde');   // bei der ersten Durchsuchung kann schon etwas gefunden worden sein
  S.res.tabak = 5;
  assert.equal(goal.test(S)[1], '5 Stück offen', 'die Aufgabenzeile zeigt offene Ware schon vor dem Tipp');
  assert.ok(M.informant()); for (let t = 0; t < 300 && !(S.schmuggel.razzia && S.schmuggel.razzia.st === 'warn'); t++) g.tick(1);
  assert.ok(toasts.some(t => /5 Stück Ware liegen noch offen/.test(t)), 'Vorwarnung bei der Falschmeldung');
  assert.equal(goal.test(S)[1], 'Durchsuchung: 5 Stück offen!');
  const voll = M.stashes().reduce((n, s) => n + s.used, 0);
  for (let t = 0; t < 900 && S.schmuggel.razzia; t += 2) g.tick(2);
  assert.equal(sw(g, 'funde') - f1, 1, 'die offene Ware ist gefunden'); assert.equal(Math.floor(S.res.tabak), 0);
  assert.equal(M.stashes().reduce((n, s) => n + s.used, 0), voll, 'die Verstecke bleiben trotzdem unentdeckt');
  assert.ok(toasts.some(t => /schon am Saumweg/.test(t)), 'zweite Warnung, als die Finanzer heraufsteigen');
  assert.ok(toasts.some(t => /Der Tipp war umsonst/.test(t)), 'Erklärung nach dem Fund');
  assert.equal(g.MISSIONS.zoellner.steps[S.tut.step].id, 'wahl', 'Griesbacher bleibt'); assert.ok(!S.flags.k4weg); assert.ok(!g.ui.lost);
  // die anderen Wege stehen weiter offen
  for (let i = 0; i < 4; i++) M.bribe(50); g.tick(2);
  playTo(g, 'zoellner', 'folgen'); assert.equal(S.flags.k4weg, 'geld');
  g.restoreRandom();
}));

test('Der Zöllner: alle drei Wege sind mit den Saaten 1 bis 6 gewinnbar – und es bleibt beim gewählten Weg', () => {
  for (const weg of WEGE.zoellner) for (let seed = 1; seed <= 6; seed++) withWeg(weg, () => {
    const g = mboot('zoellner', seed), S = g.Sim.S, r = playHeadless(g, 'zoellner', 6000);
    assert.ok(r.won, `zoellner/${weg} (Saat ${seed}): ${r.lost ? 'verloren – ' + r.lost.text : 'hängt in ' + r.steps[r.steps.length - 1][0]}`);
    assert.equal(S.flags.k4weg, weg, `zoellner/${weg} (Saat ${seed}): Weg`);
    assert.ok(S.schmuggel.almrecht);
    g.restoreRandom();
  });
});

test('Blinde Durchsuchung (Sim.schmuggel.raid({ blind })): findet Offenes und das verratene Versteck, sonst kein Versteck – ohne Würfel', () => {
  const g = mboot('doppelspiel', 4), S = g.Sim.S, M = g.Sim.schmuggel;
  for (const k of M.WAREN) S.res[k] = 0;
  const st = M.stashes().filter(s => !s.fern); for (const s of st) { S.res.tabak = 3; assert.equal(M.hide(s.id, 'tabak', 3), 3); }
  S.schmuggel.razzia = null;
  for (let i = 0; i < 300; i++) { const rz = M.raid({ sofort: true, streng: true, blind: true }); assert.deepEqual(rz.fund, {}, 'Durchgang ' + i); }
  const tip = st[0].id, rz = M.raid({ sofort: true, blind: true, tip }); assert.deepEqual(rz.fund, { tabak: 3 }, 'nur das verratene Versteck'); assert.equal(M.stash(tip).used, 0);
  S.res.kaffee = 2; assert.deepEqual(M.raid({ sofort: true, blind: true }).fund, { kaffee: 2 }, 'offene Ware wird sicher gefunden');
  // eine schon angekündigte Razzia lässt sich „blind“ machen (Hinhalten, Falschmeldung)
  assert.ok(M.raid({ warn: 60 })); assert.ok(!S.schmuggel.razzia.blind); assert.equal(M.raid({ warn: 5 }), null, 'eine zweite Razzia gibt es nicht');
  assert.equal(M.raid({ blind: true }), S.schmuggel.razzia); assert.equal(S.schmuggel.razzia.blind, true); assert.ok(S.schmuggel.razzia.t > 30, 'die Frist bleibt');
  // ohne „blind“ würfelt die strenge Durchsuchung weiter nach Güte
  S.schmuggel.razzia = null; let funde = 0; for (let i = 0; i < 300; i++) { const r = M.raid({ sofort: true, streng: true }); if (Object.keys(r.fund).length) { funde++; for (const s of st) if (!M.stash(s.id).used) { S.res.tabak = 3; M.hide(s.id, 'tabak', 3); } } }
  assert.ok(funde >= 5, 'gewöhnliche Durchsuchungen finden weiterhin gelegentlich ein Versteck (' + funde + ')');
  g.restoreRandom();
});

test('Doppeltes Spiel: Die hingehaltene Durchsuchung und die Rache der Brandner hängen nicht am Würfel', () => {
  for (let seed = 1; seed <= 6; seed++) withWeg('verrat', () => {
    const g = mboot('doppelspiel', seed), S = g.Sim.S, M = g.Sim.schmuggel;
    playTo(g, 'doppelspiel', 'wahl'); assert.ok(S.schmuggel.razzia.hin && S.schmuggel.razzia.blind, 'hingehalten: Sie suchen nur noch obenhin');
    playTo(g, 'doppelspiel', 'folgen'); g.tick(2);
    const rz = S.schmuggel.razzia; assert.ok(rz && rz.tip && rz.blind, 'die Rache gilt dem verratenen Versteck');
    playTo(g, 'doppelspiel', 'liefern');
    assert.equal(sw(g, 'funde'), 0, `Saat ${seed}: Wer das verratene Versteck räumt, dem finden sie nichts`);
    g.restoreRandom();
  });
});

test('Über alle Berge: Wettersturz am Pass, eingeschneiter Posten – und drei Schlüsse mit eigenem Sieg-Text', () => {
  for (const [weg, ende, re] of [['list', 'rein', /reingewaschen/], ['gewalt', 'bande', /Jochwirtin/], ['flucht', 'fort', /über alle Berge/]]) withWeg(weg, () => {
    const g = mboot('ueberberge', 3), S = g.Sim.S, M = g.Sim.schmuggel;
    if (weg === 'list') {
      playTo(g, 'ueberberge', 'wettersturz'); g.tick(3); assert.ok(g.Sim.berg.storm(), 'ein Wettersturz zieht auf');
      playTo(g, 'ueberberge', 'coup'); assert.ok(M.status().frei, 'der Posten ist eingeschneit'); assert.equal(sw(g, 'erwischt'), 0);
    }
    const r = playHeadless(g, 'ueberberge', 4000);
    assert.ok(r.won, `${weg}: ${r.lost ? r.lost.text : 'hängt in ' + r.steps[r.steps.length - 1][0]}`);
    assert.equal(S.flags.k4ende, ende); assert.match(g.MISSIONS.ueberberge.victory.text, re);
    if (weg === 'list') { assert.equal(M.blood(), 0); assert.equal(g.Sim.stat('kampf.soldat'), 0); }
    if (weg === 'gewalt') assert.ok(sw(g, 'kommandos') >= 1);
    if (weg === 'flucht') assert.equal(sw(g, 'kommandos'), 0);
    assert.ok(S.res.taler >= 250, 'der Coup hat sich gelohnt');
    g.restoreRandom();
  });
});

test('Niederlagen: Stichtag verstrichen, Almrecht verwirkt, kaum noch Leute – aber nicht kleinlich', () => {
  for (const id of ['salz', 'doppelspiel', 'bande']) {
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
  for (const id of IDS) {
    const g = mboot(id), S = g.Sim.S, M = g.Sim.schmuggel;
    g.tick(3);
    // zwei Funde, fünf Leute im Arrest: noch keine Niederlage
    S.schmuggel.vorstrafen = 2; const kn = S.agents.filter(a => a.base !== 'vroni' && a.base !== 'sepp');
    for (const a of kn.slice(0, 5)) assert.ok(M.arrest(a.id, 2));
    g.tick(2); assert.ok(!g.ui.lost, `${id}: zu früh verloren`);
    if (id === 'grenze') { for (const a of kn.slice(5)) M.arrest(a.id, 2); for (const a of S.agents.filter(q => q.base === 'sepp')) M.arrest(a.id, 2); g.tick(1); assert.ok(g.ui.lost && /Arrest/.test(g.ui.lost.text), 'fast alle im Arrest'); }
    else { S.schmuggel.almrecht = false; g.tick(1); assert.ok(g.ui.lost && /Almrecht/.test(g.ui.lost.text), `${id}: Almrecht`); }
    g.restoreRandom();
  }
});

test('Speichern und Laden mitten in der Mission – auch mitten in einem Gang, in einer Hausdurchsuchung und vor dem Anmarsch der Soldaten', () => {
  const FAELLE = [
    ['grenze', 'gang', '', g => g.Sim.schmuggel.runs().some(r => r.st === 'drueben'), (h, b) => { assert.equal(h.Sim.schmuggel.runs().length, 1); assert.equal(h.Sim.schmuggel.runs()[0].st, 'drueben'); assert.ok(h.Sim.S.agents.some(a => a.duty && a.duty.role === 'traeger' && a.asleep)); }],
    ['salz', 'vollmond', '', null, h => assert.equal(h.Sim.S.agents.filter(a => a.duty && a.duty.role === 'arrest').length, 1)],
    ['versteck', 'razzia', '', g => { const rz = g.Sim.S.schmuggel.razzia; return !!rz && rz.st === 'kommt' && g.Sim.S.zoll.some(z => z.rz && z.st === 'such'); }, h => { assert.equal(h.Sim.S.schmuggel.razzia.st, 'kommt'); assert.ok(h.Sim.S.zoll.some(z => z.rz)); }],
    ['doppelspiel', 'folgen', 'verrat', g => !!g.Sim.S.schmuggel.razzia, h => assert.ok(h.Sim.S.schmuggel.razzia.tip)],
    ['bande', 'wahl', 'gewalt', g => g.Sim.stat('schmuggel.gefechte') >= 1, h => assert.ok(h.Sim.schmuggel.blood() >= 1)],
    ['zoellner', 'folgen', 'gewalt', null, h => assert.equal(h.Sim.schmuggel.military().st, 'frist')],
    ['ueberberge', 'entscheidung', 'gewalt', null, h => { assert.equal(h.Terrain.map.land, 'hochgebirge'); assert.equal(h.Sim.schmuggel.military().st, 'frist'); }],
  ];
  for (const [id, stepId, weg, until, check] of FAELLE) withWeg(weg, () => {
    const g = mboot(id);
    playTo(g, id, stepId, 5000, until && (() => until(g))); if (!until) g.tick(9);
    const json = g.Sim.serialize(), before = JSON.parse(json); g.restoreRandom();
    const h = mboot('grenze', 3); h.Sim.load(json); h.Tutorial.start(h.MISSIONS[id]);
    assert.equal(h.MISSIONS[id].steps[h.Sim.S.tut.step].id, stepId, `${id}: falscher Schritt nach dem Laden`);
    assert.equal(h.Sim.S.tut.phase, 'goals');
    assert.deepEqual(h.Sim.S.res, before.res, `${id}: Vorräte nach dem Laden verändert (onStart doppelt gelaufen?)`);
    assert.deepEqual(h.Sim.S.flags, before.flags, `${id}: Missionszustand nach dem Laden verändert`);
    assert.deepEqual(h.Sim.S.schmuggel.lager, before.schmuggel.lager, `${id}: Verstecke`); assert.equal(h.Sim.S.schmuggel.verdacht, before.schmuggel.verdacht);
    assert.equal(h.Sim.S.zoll.length, before.zoll.length); assert.equal(h.Sim.S.weather.type, before.weather.type, `${id}: Wetter`);
    assert.ok(h.RES_ORDER.includes('salz') && h.BUILD_ORDER.includes('kraxenkammer'), `${id}: Waren und Bauten nach dem Laden angemeldet`);
    check(h, before);
    const r = playHeadless(h, id, 6000);
    assert.ok(r.won, `${id}: nach dem Laden nicht gewonnen (${r.lost ? r.lost.text : 'Zeitüberschreitung in ' + r.steps[r.steps.length - 1][0]})`);
    h.restoreRandom();
  });
});

test('Übergang ins Endlosspiel: Blutzoll, Eskalation und Verdacht werden maßvoll zurückgesetzt – nur für diese Kampagne', () => {
  const g = mboot('zoellner'), S = g.Sim.S, M = g.Sim.schmuggel;
  M.setBlood(24); M.milFrist(50, { stufe: 2 }); M.addSuspicion(100); S.schmuggel.vorstrafen = 2; M.raid({ warn: 200 });
  g.Tutorial.stop(); g.Sim.goEndless();
  assert.equal(M.blood(), 3); assert.equal(M.military().st, 'ruhe'); assert.equal(S.schmuggel.mil.stufe, 0); assert.equal(S.schmuggel.mil.ruheBis, S.day + 4);
  assert.equal(M.suspicion(), 45); assert.equal(M.level(), 1); assert.equal(S.schmuggel.vorstrafen, 1); assert.ok(!M.status().razzia); assert.ok(S.schmuggel.almrecht);
  // vier ruhige Tage: der Blutzoll klingt ab, kein Soldat erscheint
  for (let i = 0; i < 2600 && S.day < 6; i++) { g.run(1); assert.ok(!S.foes.some(f => f.kind === 'soldat'), 'kein Soldat in den ersten Tagen'); }
  assert.ok(M.blood() < 1, `Blutzoll ${M.blood()}`); assert.equal(M.military().st, 'ruhe');
  g.restoreRandom();
  // ein freies Endlosspiel mit Schmuggel bleibt unberührt
  const e = boot(Object.assign({ mode: 'endless', seasons: true }, JSON.parse(JSON.stringify(boot().MISSIONS.endlos.start))), 1, { missions: true });
  e.Sim.schmuggel.enable(true); e.Sim.schmuggel.setBlood(9); e.Sim.goEndless(); assert.equal(e.Sim.schmuggel.blood(), 9);
  e.restoreRandom();
});

test('Logik-Durchlauf: jede Mission lässt sich auf jedem Weg bis zum Sieg spielen – in vernünftiger Zeit und mit Luft bis zum Stichtag', () => {
  const dayLen = 16 * 30 + 8 * 30 / 2.6;
  for (const id of IDS) for (const weg of WEGE[id] || ['']) for (const seed of [1, 5]) withWeg(weg, () => {
    const g = mboot(id, seed), m = g.MISSIONS[id], S = g.Sim.S, M = g.Sim.schmuggel, at = `${id}${weg ? '/' + weg : ''} (Saat ${seed})`;
    const r = playHeadless(g, id, 6000);
    assert.ok(r.won, `${at}: ${r.lost ? 'verloren – ' + r.lost.text : 'nicht fertig, hängt in ' + r.steps[r.steps.length - 1][0]}`);
    assert.equal(S.tut.step, m.steps.length, `${at}: nicht alle Schritte durchlaufen`);
    assert.ok(r.t >= 4.5 * 60 && r.t <= 30 * 60, `${at}: der Bot braucht ${(r.t / 60).toFixed(1)} min – ein Mensch soll bei 20 bis 40 min landen`);
    if (m.deadline) {
      const limit = (m.deadline.day - 1) * dayLen + (m.deadline.clock - m.start.clock) * 30;
      assert.ok(r.t < limit * 0.75, `${at}: zu wenig Luft bis zum Stichtag (${r.t} von ${limit.toFixed(0)} s)`);
    }
    const stats = m.victory.stats(S);
    assert.equal(stats.length, 4);
    for (const s of stats) { assert.equal(s.length, 3); assert.ok(Number.isFinite(s[1]) && s[1] >= 0, `${at}: Sieg-Zahl ${s[2]} = ${s[1]}`); }
    assert.ok(S.schmuggel.almrecht, `${at}: Almrecht`);
    assert.ok(S.agents.length >= (id === 'ueberberge' ? 6 : 12), `${at}: zu viele Leute verloren (${S.agents.length})`);
    assert.ok(S.fed >= 0.5, `${at}: am Ende wird gehungert`);
    if (WEGE[id] && id !== 'ueberberge') assert.equal(S.flags.k4weg, weg, `${at}: Weg`);
    if (id === 'zoellner' && weg === 'list') assert.equal(sw(g, 'bestochen'), 0, `${at}: List kommt ohne Schmiergeld aus`);
    if (id === 'grenze') assert.ok(sw(g, 'ware.salz') >= 12 && sw(g, 'verkauft.salz') >= 10 && sw(g, 'erwischt') === 0);
    if (id === 'salz') assert.ok(sw(g, 'verkauft.salz') >= 30 && sw(g, 'verkauft.kaffee') >= 8);
    if (id === 'versteck') assert.ok(sw(g, 'razzien') >= 1 && M.stashes().length >= 3);
    if (id === 'doppelspiel') assert.ok(sw(g, 'verkauft.tabak') >= 14 && sw(g, 'verkauft.saccharin') >= 6 && M.suspicion() < 62);
    if (id === 'bande') assert.equal(sw(g, 'gefechte') > 0, weg === 'gewalt');
    if (id === 'zoellner') assert.equal(g.Sim.stat('kampf.zoellner') > 0, weg === 'gewalt');
    if (id === 'ueberberge') assert.equal(S.flags.k4ende, { list: 'rein', gewalt: 'bande', flucht: 'fort' }[weg]);
    g.restoreRandom();
  });
});
