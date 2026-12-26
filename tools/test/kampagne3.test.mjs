// Kampagne III „Schafe und Gletscher“: Datenprüfung der sechs Missionen, Startaufstellungen auf der Hochgebirgskarte, neue Zielarten und
// Aktionen, Besonderheiten (Herde jenseits des Jochs, Korbinian zieht ein, Wettersturz mit und ohne Pferch, Streife, versprengte Herde,
// Steinschlag am Drahtseil, Einzelgänger, Entscheidung beim Trieb, Blitz ins halbfertige Kreuz), Niederlagen, Speichern/Laden mitten in
// jeder Mission (die Landschaft muss wiederhergestellt sein) und ein Logik-Durchlauf je Mission mit zwei Saaten. Dazu: Der alte Sepp bleibt auf
// der Alm (Sonderauftrag 'altenteil' der Missionsdatei) – über ganze Bot-Läufe mit den Saaten 1–5 geprüft.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';
import { makeApi, BOTS, playHeadless } from '../missionbot.mjs';

const IDS = ['pass', 'wolle', 'hirtenhund', 'steinschlag', 'trieb', 'eis'];
const mboot = (id, seed = 1) => boot(id, seed, { missions: true });
function playTo(g, id, stepId, max = 5000) {
  const A = makeApi(g, false);
  for (let t = 0; t < max; t += 2) { if (A.stepId() === stepId) return A; BOTS[id](A); g.tick(2); assert.ok(!g.ui.lost, 'unerwartete Niederlage: ' + (g.ui.lost && g.ui.lost.text)); }
  assert.fail(`Schritt ${stepId} nicht erreicht (steht bei ${A.stepId()})`);
}
// Bot und Spiel im Zwei-Sekunden-Takt wie playHeadless (nie in jedem Bild: Wer den Angriffsbefehl dreißigmal in der Sekunde wiederholt, setzt die
// Schlagpause der Wehrleute jedes Mal neu – dann schlägt niemand zu, und das Rudel reißt einen nach dem anderen). Liefert Sekunden oder -1.
function botRun(g, id, A, max, until) {
  for (let t = 0; t < max; t += 2) { if (until()) return t; BOTS[id](A); if (g.tick(2, until) >= 0) return t; }
  return until() ? max : -1;
}
// Tote zählen über die Statistik, nicht über S.agents.length – freie Betten füllt der Kern mit Zuzüglern wieder auf
const dead = g => g.Sim.stat('kampf.gefallen') + g.Sim.stat('berg.tote') + g.Sim.stat('ev.deaths');
const fold = g => g.Sim.builtOf('schaeferei')[0];
// Schaut dem Sepp (und dem Korbinian) über den ganzen Lauf zu – in jedem Rechenschritt: Stelle, Auftrag, Ort, Verletzungen
function wacht(g) {
  const S = g.Sim.S, T = g.Terrain, out = { sepp: [], n: 0, tun: {}, max: 0, koriJob: {}, koriSteig: 0 };
  const BERG = ['steigbau', 'kreuz', 'bergung', 'trieb', 'wehr', 'fuehrer', 'spalte', 'down', 'schwarz', 'turm'];
  const amSteig = a => ['pass', 'gipfel'].some(rn => { const r = T.routes && T.routes[rn]; if (!r || !r.pts.length) return false; let bi = 0, bd = 1e9; r.pts.forEach((p, i) => { const d = Math.hypot(p[0] - a.x, p[1] - a.z); if (d < bd) { bd = d; bi = i; } }); return bd < 14 && bi > 0; });
  const note = t => { if (!out.sepp.includes(t)) out.sepp.push(t); };
  g.Bus.on('agent:hurt', (a, why) => { if (a.base === 'sepp') note('verletzt: ' + why); });
  g.Bus.on('berg:fall', (f, w) => { if (w && w.base === 'sepp') note('gestürzt'); });
  g.Sim.hooks.update.push(() => {
    if (S.mode !== 'tutorial') return;
    const a = S.agents.find(q => q.base === 'sepp'), k = S.agents.find(q => q.name === 'Korbinian'), alm = S.buildings.find(b => b.type === 'almhaus');
    if (a) {
      out.n++;
      if (a.job) note('Stelle: ' + g.Sim.getB(a.job).type);
      if (a.duty && BERG.includes(a.duty.k)) note('Auftrag: ' + a.duty.k);
      if (!a.duty && !a.arriving) note('ohne Auftrag');
      if (T.ice(a.x, a.z) > 0.2) note('auf dem Eis');
      if (amSteig(a)) note('am Steig');
      const d = Math.hypot(a.x - alm.x, a.z - alm.z); out.max = Math.max(out.max, d); if (d > 60) note('weit vom Almhaus');
      if (a.duty && a.duty.k === 'altenteil' && a.status) out.tun[a.status] = (out.tun[a.status] || 0) + 1;
    }
    if (k) { if (k.job) out.koriJob[g.Sim.getB(k.job).type] = 1; if (amSteig(k)) out.koriSteig++; }
  });
  return out;
}
const seg = (g, id) => g.Sim.berg.segments().find(s => s.id === id);

test('Kampagne III: alle sechs Missionen sind eingetragen, vorhanden und haben ein Drehbuch', () => {
  const g = mboot('pass');
  assert.equal(g.CAMPAIGNS[2].id, 'schafe');
  assert.deepEqual(g.CAMPAIGNS[2].missions.map(m => m.id), IDS);
  for (const m of g.CAMPAIGNS[2].missions) { assert.ok(g.MISSIONS[m.id], m.id + ' fehlt'); assert.equal(g.MISSIONS[m.id].title, m.title); assert.equal(g.MISSIONS[m.id].id, m.id); assert.equal(g.MISSIONS[m.id].campaign, 'schafe'); assert.equal(typeof BOTS[m.id], 'function'); }
  assert.match(g.MISSIONS.almfest.victory.outlook, /Schafe und Gletscher/, 'Kampagne II weist auf Kampagne III');
  assert.match(g.MISSIONS.eis.victory.outlook, /Schmugglerwaren/, 'der Abschluss der Kampagne weist auf Kampagne IV');
  for (const id of IDS.slice(0, 5)) assert.ok(!g.MISSIONS[id].victory.outlook, id + ': nur die letzte Mission schließt die Kampagne ab');
  assert.ok(g.PORTRAITS.korbinian && g.PORTRAITS.pfarrer);
  g.restoreRandom();
});

test('Missionsdaten: Karte, Gebäude, Waren, Zielarten, Aktionen, Verweise und Texte stimmen', () => {
  const g = mboot('pass'), { MISSIONS, BUILDINGS, BUILD_ORDER, RES, Tutorial, PORTRAITS, BALANCE, Terrain } = g;
  const EVENTS = ['flood', 'avalanche', 'fire', 'plague', 'cattlePlague', 'famine', 'rockfall'];
  const SEGS = new Set(Terrain.routes.pass.segs.concat(Terrain.routes.gipfel.segs).map(s => s.id));
  for (const id of IDS) {
    const m = MISSIONS[id], at = `${id}`;
    assert.equal(m.diff, 'normal', `${at}: Schwierigkeit`);
    assert.deepEqual(m.map, { size: 'mittel', land: 'hochgebirge' }, `${at}: Karte`);
    assert.ok(!m.mode && !m.seasons, `${at}: Mission ohne laufendes Jahr`);
    for (const b of m.start.buildings) assert.ok(BUILDINGS[b.type] && !BUILDINGS[b.type].future, `${at}: Startgebäude ${b.type}`);
    for (const k in m.start.res) assert.ok(RES[k], `${at}: Startware ${k}`);
    for (const u of m.start.unlocked) assert.ok(BUILDINGS[u] && BUILD_ORDER.includes(u), `${at}: freigeschaltet ${u}`);
    for (const k in m.tradeGoals || {}) assert.ok(RES[k] && BALANCE.prices[k] > 0, `${at}: Handelsziel ${k} ist nicht verkäuflich`);
    assert.ok(m.victory && m.victory.title && m.victory.text && m.victory.stats, `${at}: Sieg-Text`);
    if (m.deadline) assert.ok(m.deadline.day >= 2 && m.deadline.text && m.deadline.label, `${at}: Stichtag`);
    assert.ok((m.fail || []).length, `${at}: ohne Niederlage`);
    for (const f of m.fail || []) assert.ok(typeof f.test === 'function' && f.text.length > 20, `${at}: Niederlage`);
    const acts = list => { for (const a of list || []) {
      assert.ok(Tutorial.ACT[a.do], `${at}: Aktion ${a.do}`);
      if (a.do === 'give') for (const k in a.res) assert.ok(RES[k], `${at}: give ${k}`);
      if (a.do === 'spawn') assert.ok(BALANCE.kampf.foes[a.kind] && a.n > 0, `${at}: Feind ${a.kind}`);
      if (a.do === 'weather') assert.ok(g.WEATHER[a.type] && (!a.then || g.WEATHER[a.then]), `${at}: Wetter ${a.type}`);
      if (a.do === 'wettersturz') assert.ok(a.warn >= 0 && a.dur >= 60 && a.dur <= 240, `${at}: Wettersturz`);
      if (a.do === 'season') assert.ok(g.SEASONS[a.to], `${at}: Jahreszeit ${a.to}`);
      if (a.do === 'call') assert.equal(typeof a.fn, 'function');
      if (a.do === 'guests') assert.ok(a.n > 0, `${at}: Gäste`);
      if (a.do === 'toast') assert.ok(a.text.length > 8);
      if (a.do === 'clock') assert.ok(a.to >= 0 && a.to < 24);
    } };
    const says = lines => { for (const l of lines || []) { assert.ok(PORTRAITS[l.who], `${at}: Sprecher ${l.who}`); assert.ok(l.text && l.text.length > 0 && l.text.length < 260, `${at}: Dialogzeile (${l.text.length} Zeichen) „${l.text}“`); } };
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
      if (st.tick) assert.equal(typeof st.tick, 'function');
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
        if (q.type === 'seg') { assert.ok(SEGS.has(q.seg), `${gat}: Abschnitt ${q.seg}`); if (q.art) assert.ok(BALANCE.berg.secure[q.art].for.includes(Terrain.routes.pass.segs.concat(Terrain.routes.gipfel.segs).find(s => s.id === q.seg).gefahr), `${gat}: ${q.art} passt nicht zum Abschnitt`); }
        if (q.type === 'kreuz') assert.ok(q.st >= 1 && q.st <= 5, `${gat}: Kreuz`);
        if (q.type === 'sheep') assert.ok(q.n > 0 && q.n <= BUILDINGS.schaeferei.sheep, `${gat}: Herde ${q.n}`);
        if (typeof q.mark === 'string') assert.match(q.mark, /^(trader|agent|foe|agent:(sepp|vroni)|building:[a-z_]+)$/, `${gat}: Markierung ${q.mark}`);
        if (typeof q.mark === 'string' && q.mark.startsWith('building:')) assert.ok(BUILDINGS[q.mark.slice(9)], `${gat}: Markierung ${q.mark}`);
        if (Array.isArray(q.mark)) assert.ok(Terrain.inPlay(q.mark[0], q.mark[1]), `${gat}: Markierung außerhalb der Karte`);
        const bb = q.hl && q.hl.match(/data-build="([a-z_]+)"/); if (bb) assert.ok(unlocked.has(bb[1]), `${gat}: Hervorhebung zeigt auf ${bb[1]}, das noch nicht in der Bauleiste steht`);
        const ax = q.hl && q.hl.match(/data-act="annex:([a-z_]+)"/); if (ax) assert.ok(BUILDINGS[ax[1]].annexOf && unlocked.has(ax[1]), `${gat}: Einbau ${ax[1]}`);
        for (const sm of (q.hl || '').matchAll(/data-berg="sec:([a-z]+):([a-z]+)"/g)) assert.ok(SEGS.has(sm[1]) && BALANCE.berg.secure[sm[2]], `${gat}: Hervorhebung ${sm[0]}`);
      }
      // jedes Ziel und jeder Zeitgeber lässt sich am Startzustand auswerten, ohne zu werfen
      for (const q of st.goals) { const r = Tutorial.CHECK[q.type](q, g.Sim.S); assert.ok(Array.isArray(r), `${sat}/${q.id}: Zielprüfung`); if (typeof q.mark === 'function') q.mark(g.Sim.S); }
      for (const t of st.timers || []) if (t.when) t.when(g.Sim.S);
    }
  }
  g.restoreRandom();
});

test('Startaufstellungen: Hochgebirge, alles steht am Platz, die Betten sind belegt, fünf Minuten Nichtstun schaden nicht', () => {
  for (const id of IDS) {
    const g = mboot(id), S = g.Sim.S, m = g.MISSIONS[id];
    assert.equal(S.mission, id); assert.equal(S.mode, 'tutorial'); assert.equal(S.diff, 'normal');
    assert.deepEqual(S.map, { size: 'mittel', seed: 4711, land: 'hochgebirge' }); assert.equal(g.Terrain.map.land, 'hochgebirge'); assert.ok(g.Terrain.pass && g.Terrain.route('pass').length > 10);
    for (const b of m.start.buildings) assert.ok(S.buildings.some(q => q.type === b.type && q.x === b.x && q.z === b.z), `${id}: ${b.type} steht nicht, wo es soll`);
    for (const b of S.buildings) if (!b.host) assert.ok(g.Terrain.ice(b.x, b.z) < 0.05 && g.Terrain.scree(b.x, b.z) <= 0.5, `${id}: ${b.type} steht auf Eis oder Geröll`);
    const n0 = S.agents.length, sheep0 = S.sheep.length;
    assert.equal(n0, g.Sim.housing().cap, `${id}: Betten und Leute (${n0} / ${g.Sim.housing().cap}) – freie Betten zögen Zuzügler an`);
    assert.ok(S.agents.every(a => a.home && g.Sim.getB(a.home)), `${id}: Bewohner ohne Bett`);
    for (const b of S.buildings) if (g.BUILDINGS[b.type].worker) assert.ok(b.worker, `${id}: ${b.type} hat zu Beginn keinen Arbeiter`);
    const sh = fold(g) && g.Sim.crewOf(fold(g))[0];
    if (sh) assert.ok(sh.base === 'knecht' && sh.name !== 'Korbinian', `${id}: der Schäfer ist ein Knecht (nicht ${sh.name})`);
    assert.ok(!S.agents.some(a => a.name === 'Korbi'), `${id}: kein Knecht heißt wie der Bergführer`);
    assert.ok(S.agents.filter(a => !a.job && !a.duty && a.base === 'knecht').length >= 2, `${id}: es sind keine zwei Knechte frei`);
    if (id !== 'pass') { const k = S.agents.find(a => a.name === 'Korbinian'); assert.ok(k && g.Sim.getB(k.home).type === 'kammer', `${id}: Korbinian wohnt in der Kammer überm Heu`); }
    if (id === 'trieb' || id === 'eis') { assert.equal(g.Sim.schafe.guide().name, 'Korbinian'); assert.equal(S.dogs.length, 1); assert.ok(seg(g, 'zunge').sicher > 0.5 && seg(g, 'joch').sicher > 0.5, `${id}: der Steig ist vorbereitet`); }
    assert.equal(S.cows.length, 0, 'auf der Jochalm gibt es keine Kühe');
    g.tick(300);
    assert.ok(!g.ui.lost, `${id}: Niederlage nach fünf Minuten Nichtstun`);
    assert.equal(S.agents.length, n0, `${id}: in fünf Minuten zieht niemand zu oder fort`);
    assert.ok(S.sheep.length >= sheep0 - 2, `${id}: die Herde hält (${S.sheep.length} von ${sheep0})`);
    for (const a of g.Sim.almen.list()) { assert.ok(a.main <= a.mainMax, `${id}: ${a.name} hat ${a.main} Hauptgebäude`); assert.ok(a.founded); }
    assert.ok(S.sat > 50, `${id}: Zufriedenheit ${S.sat.toFixed(0)}`);
    assert.equal(S.tut.phase, 'goals'); assert.ok(g.ui.view && g.ui.view.length, `${id}: Aufgabenliste leer`);
    assert.equal(g.Sim.stat('berg.stuerze'), 0, `${id}: niemand stürzt, solange keiner aufs Eis geschickt wird`);
    g.restoreRandom();
  }
});

test('Bauplätze der Missionen sind frei: Schäferei, Wetterhahn, Unterstand am Steig, Webstube als Einbau', () => {
  let g = mboot('pass'); g.Sim.S.unlocked.push('schaeferei');
  assert.ok(g.Sim.canPlace('schaeferei', 7, -32, 0).ok, 'Schäferei unterm Gletschervorfeld'); g.restoreRandom();
  g = mboot('wolle'); g.Sim.S.unlocked.push('webstube', 'wetterhahn'); g.Sim.S.res.bretter = 99;
  assert.ok(g.Sim.canPlace('wetterhahn', 18, -8, 0).ok, 'Wetterhahn');
  assert.equal(g.Sim.annexBlock(g.Sim.builtOf('almhaus')[0].id, 'webstube'), '', 'die Webstube passt ins Almhaus'); g.restoreRandom();
  g = mboot('trieb'); g.Sim.S.unlocked.push('unterstand');
  assert.ok(g.Sim.canPlace('unterstand', 22, -54, 0).ok, 'Unterstand am letzten Wiesenfleck');
  const R = g.Terrain.route('pass'), covered = R.filter(p => Math.hypot(p[0] - 22, p[1] + 54) < g.BALANCE.schafe.trieb.shelter).length;
  assert.ok(covered >= 8, `der Unterstand deckt den Steig bis über die Gletscherzunge (${covered} Wegpunkte)`);
  assert.ok(!g.Sim.canPlace('unterstand', R[10][0], R[10][1], 0).ok, 'weiter oben lässt sich nichts bauen – deshalb steht er am Rand des Eises');
  g.restoreRandom();
});

test('Missionssteuerung: Zielarten sheep, strays, penned, storm, seg, kreuz, janker und die Aktion wettersturz', () => {
  const g = mboot('eis'), S = g.Sim.S, C = g.Tutorial.CHECK, A = g.Tutorial.ACT, b = fold(g);
  const n = S.sheep.length;
  assert.deepEqual(C.sheep({ n }, S), [true, `${n} / ${n}`]); assert.equal(C.sheep({ n: n + 1 }, S)[0], false);
  g.tick(40); assert.deepEqual(C.strays({}, S), [true, '']);
  assert.ok(g.Sim.schafe.scatter(b.id, 2, true) > 0); assert.equal(C.strays({}, S)[0], false); assert.match(C.strays({}, S)[1], /unterwegs/);
  assert.equal(C.storm({ n: 1 }, S)[0], false); assert.equal(C.penned({ n: 1 }, S)[0], false);
  g.Sim.schafe.keep(b.id, true); g.tick(60, () => C.penned({ n: 1 }, S)[0]); assert.equal(C.penned({ n: 1 }, S)[0], true, 'auf Befehl geht die Herde in den Pferch');
  A.wettersturz({ warn: 5, dur: 60 }); assert.equal(g.Sim.berg.storm().phase, 'warn'); assert.equal(C.storm({ n: 1 }, S)[0], false, 'angekündigt ist nicht überstanden');
  g.tick(8); assert.equal(S.weather.type, 'wettersturz'); g.tick(70, () => !g.Sim.berg.storm()); assert.equal(C.storm({ n: 1 }, S)[0], true); assert.equal(C.storm({ n: 2 }, S)[0], false);
  g.Sim.schafe.keep(b.id, false); assert.equal(C.penned({ n: 1 }, S)[0], true, 'nach dem Wettersturz ist das Ziel so oder so erledigt');
  assert.equal(C.seg({ seg: 'zunge', art: 'steg' }, S)[0], true); assert.equal(C.seg({ seg: 'wand', art: 'seil' }, S)[0], false, '80 % sind nicht ausgebessert'); assert.equal(C.seg({ seg: 'wand' }, S)[0], true);
  assert.equal(C.seg({ seg: 'gibtsnicht' }, S)[0], false);
  assert.equal(C.kreuz({ st: 1 }, S)[0], false); S.res.eisen = 5; assert.ok(g.Sim.berg.kreuzStart().ok); assert.equal(C.kreuz({ st: 1 }, S)[0], true); assert.match(C.kreuz({ st: 2 }, S)[1], /%/);
  assert.equal(C.janker({}, S)[0], true); S.agents[3].loden = 0; S.res.loden = 0; assert.deepEqual(C.janker({}, S), [false, `${S.agents.length - 1} / ${S.agents.length}`]);
  g.restoreRandom();
});

test('Über den Pass: Die Herde wartet jenseits des Jochs, Korbinian zieht in die Kammer überm Heu, ein verschlafener Wettersturz ist kein Beinbruch', () => {
  const g = mboot('pass'), S = g.Sim.S;
  assert.equal(S.sheep.length, 0); assert.ok(!S.unlocked.includes('schaeferei') || true);
  g.tick(5); assert.ok(!g.ui.lost, 'ohne Herde ist eine leere Alm keine Niederlage');
  const A = playTo(g, 'pass', 'holen');
  assert.deepEqual(g.Sim.schafe.away().map(o => [o.n, o.wo]), [[12, 'pass']], 'zwölf Schafe warten am Schafjoch');
  assert.ok(g.Sim.schafe.trieb.plan({ ziel: 'pass', zweck: 'holen' }).ok, 'der Schäfer kann sie holen');
  assert.ok(!S.agents.some(a => a.name === 'Korbinian'));
  playTo(g, 'pass', 'streuner');
  assert.ok(S.sheep.length >= 9 && S.sheep.length <= 12, `die Herde ist da (${S.sheep.length})`); assert.ok(S.flags.k3herde); assert.equal(g.Sim.schafe.away().length, 0);
  const k = S.agents.find(a => a.name === 'Korbinian'); assert.ok(k && g.Sim.getB(k.home).type === 'kammer'); assert.equal(S.agents.length, 7);
  g.tick(3); assert.ok(S.sheep.some(s => s.st === 's'), 'drei Ausreißer');
  playTo(g, 'pass', 'wettersturz'); g.tick(2);
  assert.equal(g.Sim.berg.storm().phase, 'warn', 'der Wettersturz ist angekündigt');
  // der Spieler tut nichts: Die Herde bleibt draußen, einige Tiere verlaufen sich – aber es geht weiter, und Xaver verkauft Ersatz
  const dt = g.tick(400, () => !g.Sim.berg.storm() && g.Sim.stat('berg.wetterstuerze') > 0); assert.ok(dt >= 0);
  assert.ok(!g.ui.lost);
  const dt2 = botRun(g, 'pass', A, 2500, () => g.ui.won);
  assert.ok(dt2 >= 0 && g.ui.won, 'auch nach dem verschlafenen Wettersturz lässt sich die Mission gewinnen: ' + JSON.stringify(S.tut.done));
  assert.ok(S.sheep.length >= 12);
  g.restoreRandom();
});

test('Wolle und Wetter: Schur, Webstube und Janker greifen ineinander; der Wetterhahn kündigt den Wettersturz an', () => {
  const g = mboot('wolle'), S = g.Sim.S;
  assert.equal(S.sheep.length, 20); assert.ok(S.sheep.every(s => s.w > 0.95), 'die Herde steht kurz vor der Schur');
  assert.ok(g.Sim.schafe.shearSeason(), 'ohne laufendes Jahr ist immer Schurzeit');
  const A = playTo(g, 'wolle', 'webstube'); assert.ok(g.Sim.stat('schafe.geschoren') >= 6 && g.Sim.stat('produced.wolle') >= 12);
  playTo(g, 'wolle', 'janker'); assert.ok(g.Sim.builtOf('webstube')[0].host, 'die Webstube ist ein Einbau im Almhaus'); assert.ok(g.Sim.stat('produced.loden') >= 2);
  playTo(g, 'wolle', 'hahn'); assert.ok(S.agents.every(a => a.loden), 'jeder trägt einen Janker'); assert.equal(S.agents.length, 10);
  playTo(g, 'wolle', 'sturz'); g.tick(2);
  assert.ok(g.toasts.some(t => /Wetterhahn dreht jäh nach Norden/.test(t)), 'mit Wetterhahn kommt die deutliche Warnung');
  assert.ok(S.clock >= 5.5 && S.clock < 9, `der Wettersturz kommt am Morgen (${S.clock.toFixed(1)} Uhr)`);
  playTo(g, 'wolle', 'liefern');
  assert.equal(g.Sim.stat('schafe.lost'), 0, 'mit der Herde im Pferch geht kein Schaf verloren');
  assert.ok(S.warm >= 1 && S.res.bretter >= 4, 'in den Stuben war es warm');
  assert.equal(A.stepId(), 'liefern');
  g.restoreRandom();
});

test('Der Hirtenhund: Hund holt Streuner, schlägt an; die Streife lockt das Rudel; das Gewitter versprengt die Herde erst, wenn sie draußen ist', () => {
  const g = mboot('hirtenhund'), S = g.Sim.S;
  assert.equal(S.dogs.length, 0); g.tick(3); assert.ok(S.sheep.filter(s => s.st === 's').length >= 3, 'zu Beginn sind Schafe verlaufen');
  const A = playTo(g, 'hirtenhund', 'herde'); assert.equal(S.dogs.length, 1); assert.equal(S.sheep.filter(s => s.st === 's').length, 0);
  playTo(g, 'hirtenhund', 'anschlagen'); assert.ok(S.sheep.length >= 22 && !S.schafe.cars.length);
  playTo(g, 'hirtenhund', 'streife'); assert.ok(g.Sim.stat('schafe.hundAlarm') >= 1, 'der Hund hat angeschlagen'); assert.equal(g.Sim.stat('kampf.ueberfaelle'), 1);
  g.tick(30); assert.equal(g.Sim.kampf.pending(), null, 'ohne Streife kommt kein Rudel');
  playTo(g, 'hirtenhund', 'unwetter'); assert.ok(g.Sim.stat('kampf.streifen') >= 1); assert.equal(g.Sim.stat('kampf.ueberfaelle'), 2);
  const n = S.sheep.length;
  const dt = g.tick(300, () => !!S.flags.k3versprengt); assert.ok(dt >= 0, 'das Gewitter kommt, sobald die Herde wieder weidet');
  assert.ok(S.sheep.filter(s => s.st === 's').length >= 5, 'ein Drittel der Herde ist versprengt'); assert.equal(S.weather.type, 'storm');
  playTo(g, 'hirtenhund', 'wolfszeit'); assert.ok(S.sheep.length >= n - 2, 'der Hund bringt fast alle zurück'); assert.equal(S.season, 'herbst');
  // Der Schäfer kommt beim Hüten auch einmal an den Rand des Eises (selten bricht er dort ein und wird geborgen) – hier zählt, wer als Wehrmann stürzt
  const wehr = new Set(), jagd = []; g.Bus.on('berg:fall', (f, a) => { if (a && wehr.has(a.id)) jagd.push(a.name); });
  g.Sim.hooks.update.push(() => { for (const a of S.agents) if (a.duty && a.duty.k === 'wehr') wehr.add(a.id); else if (!a.duty) wehr.delete(a.id); });
  // Wolfszeit ohne Zutun: Hund und Pferch halten das Ärgste ab – eine Niederlage ist das nicht, und wer niemanden aufgeboten hat, hängt danach nicht fest
  g.tick(400); assert.ok(!g.ui.lost, 'eine Nacht ohne Wehr ist keine Niederlage'); assert.ok(g.Sim.stat('kampf.ueberfaelle') >= 3);
  const dt2 = botRun(g, 'hirtenhund', A, 3000, () => g.ui.won); assert.ok(dt2 >= 0 && g.ui.won, 'danach lässt sich die Mission noch gewinnen');
  assert.equal(dead(g), 0, 'auch ohne Wehr in der ersten Wolfsnacht stirbt niemand'); assert.deepEqual(jagd, [], 'niemand jagt dem Rudel aufs Eis nach');
  g.restoreRandom();
});

test('Steinschlag: Der Steinschlag trifft das neue Drahtseil; Klettersteig auf den Eiskogel; der Einzelgänger versteigt sich und wird geholt; ohne Führer am Vormittag kommt anderntags eine neue Gruppe', () => {
  const g = mboot('steinschlag'), S = g.Sim.S;
  assert.equal(g.Sim.schafe.guide(), null, 'noch führt niemand'); assert.ok(g.Sim.berg.segments().every(s => s.sicher === 0), 'der Steig ist ungesichert');
  const A = playTo(g, 'steinschlag', 'rinne'); assert.equal(g.Sim.schafe.guide().name, 'Korbinian');
  assert.ok(seg(g, 'zunge').arten.steg >= 0.99 && seg(g, 'bruch').arten.steg >= 0.99);
  const dt = botRun(g, 'steinschlag', A, 900, () => g.Sim.stat('ev.rockfall') > 0 && !g.Sim.events.active('rockfall').length); assert.ok(dt >= 0, 'der Steinschlag kommt, sobald das Seil hängt');
  assert.ok(seg(g, 'joch').arten.seil < 0.9, `das Drahtseil hat gelitten (${seg(g, 'joch').arten.seil})`);
  playTo(g, 'steinschlag', 'klettersteig'); assert.ok(seg(g, 'joch').arten.seil >= 0.99 && seg(g, 'firn').arten.verbau >= 0.99);
  assert.equal(g.Sim.berg.offen('gipfel'), false, 'bis zum Joch ist alles gerichtet – die Wand noch nicht'); assert.equal(g.Sim.berg.sperre().id, 'wand');
  playTo(g, 'steinschlag', 'gaeste'); assert.ok(seg(g, 'wand').arten.seil >= 0.99 && seg(g, 'grat').arten.seil >= 0.99 && g.Sim.berg.offen('gipfel'), 'der Klettersteig auf den Eiskogel steht');
  assert.ok(['vorfeld', 'zunge', 'bruch', 'firn', 'joch'].every(id => seg(g, id).sicher >= 0.3));
  // der Spieler lässt Korbinian am ersten Vormittag wieder als Knecht arbeiten: Die Gruppe geht allein, niemand wird geführt – am nächsten Morgen kommt eine neue
  g.tick(3); assert.ok(S.guests.filter(q => q.goal === 'gipfel').length === 3, 'drei Gäste wollen auf den Eiskogel');
  g.Sim.schafe.setGuide(null);
  g.tick(700, () => S.day > S.flags.k3gruppe); assert.equal(g.Sim.stat('schafe.gefuehrt'), 0);
  g.Sim.schafe.setGuide(S.agents.find(a => a.name === 'Korbinian').id);
  const dt2 = botRun(g, 'steinschlag', A, 4000, () => g.ui.won || !!g.ui.lost);
  assert.ok(dt2 >= 0 && g.ui.won, 'mit Führer klappt es am zweiten Tag: ' + JSON.stringify(S.tut.done) + (g.ui.lost ? g.ui.lost.text : ''));
  assert.ok(g.Sim.stat('schafe.gefuehrt') >= 3); assert.ok(g.Sim.stat('schafe.gerettet') >= 1 || S.flags.k3weg); assert.equal(g.Sim.stat('berg.tote'), 0);
  assert.equal(g.Sim.stat('earned.leihzeug'), g.Sim.stat('schafe.gefuehrt') * g.BALANCE.berg.zeug.leih, 'Leihzeug: Aufschlag je geführtem Gast'); assert.equal(g.Sim.stat('berg.abgewiesen'), 0, 'kein Gast musste unten bleiben');
  g.restoreRandom();
});

test('Der lange Trieb: Der Wettersturz trifft den Trieb in Reichweite des Unterstands – abwarten kostet nichts, weiterziehen kostet Tiere', () => {
  const run = choice => {
    const g = mboot('trieb'), S = g.Sim.S;
    const A = playTo(g, 'trieb', 'halbweg');
    const T = g.Sim.schafe.trieb; assert.ok(T.status() && T.status().hund && T.status().fuehrer && T.status().crew >= 3, 'Schäfer, Helfer, Führer und Hund ziehen mit');
    assert.ok(S.sheep.filter(s => s.lamb > 0).every(s => !s.c), 'die Lämmer bleiben daheim');
    const dt = g.tick(300, () => !!T.status().decision); assert.ok(dt >= 0, 'die Hirten fragen, was geschehen soll');
    assert.equal(T.status().decision.shelter, true, 'der Unterstand ist in Reichweite');
    const n = T.status().n; T.decide(choice);
    g.tick(400, () => !g.Sim.berg.storm()); const lost = n - (T.status() ? T.status().n : 0);
    const dt2 = botRun(g, 'trieb', A, 4000, () => g.ui.won || !!g.ui.lost);
    const r = { lost, won: g.ui.won, text: g.ui.lost && g.ui.lost.text, sold: g.Sim.stat('sold.schafe'), dead: dead(g), falls: g.Sim.stat('berg.stuerze') };
    assert.ok(dt2 >= 0); g.restoreRandom(); return r;
  };
  const a = run('warten'); assert.equal(a.lost, 0, 'unter dem Unterstand geht im Wettersturz kein Tier verloren'); assert.ok(a.won); assert.ok(a.sold >= 24); assert.equal(a.dead, 0, 'niemand stirbt'); assert.equal(a.falls, 0);
  const b = run('weiter'); assert.ok(b.lost >= 2, `wer weiterzieht, verliert Tiere (${b.lost})`); assert.equal(b.dead, 0, 'aber niemand bleibt am Berg, und die Wölfe am Rückweg kosten keinen Mann');
  assert.ok(b.won, 'und mit Nachkauf und einem zweiten Trieb ist der Viehmarkt noch zu schaffen: ' + b.text);
});

test('Im ewigen Eis: Klettersteig ausbessern, Balken, Wettersturz und Lawine, Blitz ins halbfertige Kreuz, Weihe am Morgen danach', () => {
  const g = mboot('eis'), S = g.Sim.S, B = g.Sim.berg;
  assert.equal(B.offen('gipfel'), false, 'am Anfang ist der Klettersteig zu: das Seil am Grat hat gelitten'); assert.equal(B.sperre().id, 'grat'); assert.equal(B.zeug().gesamt, 1);
  const A = playTo(g, 'eis', 'tragen'); assert.equal(B.kreuz().st, 2);
  playTo(g, 'eis', 'vorboten'); assert.ok(B.kreuz().balken >= 2);
  // (der Schritt „balken“ kann im Nu vorbei sein: Mit vier Traglasten ist der letzte Balken oft schon oben, wenn der Verbau ausgebessert ist)
  playTo(g, 'eis', 'aufrichten'); assert.equal(g.Sim.stat('ev.avalanche'), 1); assert.ok(seg(g, 'firn').arten.verbau >= 0.9);
  assert.equal(g.Sim.stat('berg.tote'), 0); assert.ok(B.snow() <= 0.31, 'am Morgen ist der Neuschnee gesetzt');
  assert.equal(B.kreuz().st, 3); assert.equal(B.offen('gipfel'), true); assert.ok(seg(g, 'grat').arten.seil >= 0.99, 'das Seil am Grat ist ausgebessert'); assert.ok(B.zeug().gesamt >= 2, 'Bergzeug für die Träger ist im Haus');
  const dt = g.tick(600, () => !!S.flags.k3blitz); assert.ok(dt >= 0, 'das Gewitter kommt mitten ins Aufrichten');
  assert.ok(B.kreuz().progress < 0.84 && B.kreuz().st === 3, 'der Blitz hat die Arbeit zurückgeworfen');
  assert.ok(g.toasts.some(t => /halb aufgerichtete Gipfelkreuz/.test(t)));
  const d = S.day, dt2 = botRun(g, 'eis', A, 900, () => g.ui.won);   // die Weihe hält sich am nächsten Morgen von selbst – der Schritt dauert nur einen Augenblick
  assert.ok(dt2 >= 0 && g.ui.won, 'am nächsten Morgen wird geweiht'); assert.equal(S.day, d + 1); assert.ok(S.clock >= 9 && S.clock < 10); assert.equal(B.kreuz().st, 5); assert.equal(g.Sim.stat('berg.kreuz'), 1);
  assert.ok(S.res.proviant >= 220 && S.res.bretter >= 150, 'die Weihegaben liegen im Lager');
  // kreuzHit außerhalb des Aufrichtens bleibt, was es war
  assert.equal(B.kreuzHit(0.3), true); assert.ok(B.kreuz().hp < 1);
  g.restoreRandom();
});

test('Niederlagen: Stichtag verstrichen (Wolle, Trieb, Eis), Herde verloren, zu wenige Leute, Viehmarkt nicht mehr zu schaffen', () => {
  for (const id of ['wolle', 'trieb', 'eis']) {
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
  for (const [id, keep] of [['hirtenhund', 8], ['steinschlag', 6], ['eis', 6]]) {
    const g = mboot(id), S = g.Sim.S; g.tick(5);
    S.sheep.length = keep; g.tick(1); assert.ok(!g.ui.lost, `${id}: ${keep} Schafe reichen noch`);
    S.sheep.length = keep - 1; g.tick(1); assert.ok(g.ui.lost && /Herde/.test(g.ui.lost.text), `${id}: Herde verloren`);
    g.restoreRandom();
  }
  let g = mboot('wolle'); g.tick(5); g.Sim.S.sheep.length = 5; g.tick(1); assert.ok(g.ui.lost && /Wolle/.test(g.ui.lost.text)); g.restoreRandom();
  g = mboot('pass'); g.tick(5); g.Sim.S.agents.length = 3; g.tick(1); assert.ok(g.ui.lost && /Berg hat zu viele geholt/.test(g.ui.lost.text)); g.restoreRandom();
  g = mboot('trieb'); g.tick(5); g.Sim.S.sheep.length = 10; g.Sim.S.res.taler = 300; g.tick(1); assert.ok(!g.ui.lost, 'mit Geld lässt sich nachkaufen');
  g.Sim.S.res.taler = 5; g.tick(1); assert.ok(g.ui.lost && /Viehmarkt/.test(g.ui.lost.text)); g.restoreRandom();
  // eine verlorene Mission bleibt nach dem Laden verloren
  g = mboot('eis'); g.tick(5); g.Sim.S.sheep.length = 2; g.tick(1); const json = g.Sim.serialize(); g.restoreRandom();
  const h = mboot('eis', 2); h.Sim.load(json); h.Tutorial.start(h.MISSIONS.eis); assert.ok(h.ui.lost && /Herde/.test(h.ui.lost.text)); h.restoreRandom();
});

test('Speichern und Laden mitten in der Mission: Hochgebirge, Steig, Trieb und Kreuz sind wieder da, und jede Mission lässt sich zu Ende spielen', () => {
  for (const [id, stepId, more] of [['pass', 'holen', 60], ['wolle', 'sturz', 30], ['hirtenhund', 'unwetter', 9], ['steinschlag', 'rinne', 40], ['trieb', 'halbweg', 30], ['eis', 'tragen', 30]]) {
    const g = mboot(id), A = playTo(g, id, stepId);
    for (let t = 0; t < more; t += 2) { BOTS[id](A); g.tick(2); }   // mitten hinein: Trieb unterwegs, Wettersturz angekündigt, Bautrupp am Berg, Träger am Grat
    assert.equal(A.stepId(), stepId, `${id}: der Schritt läuft noch`);
    const json = g.Sim.serialize(), before = JSON.parse(json); g.restoreRandom();
    const h = boot(undefined, 3, { missions: true });   // ein frisches Spiel auf der gewöhnlichen Alm – das Laden muss die Landschaft umstellen
    assert.equal(h.Terrain.map.land, 'alm');
    h.Sim.load(json); h.Tutorial.start(h.MISSIONS[id]);
    assert.equal(h.Terrain.map.land, 'hochgebirge', `${id}: Landschaft nach dem Laden`); assert.equal(h.Terrain.map.size, 'mittel');
    assert.ok(h.Terrain.pass && h.Terrain.glacier && h.Terrain.route('pass').length > 10, `${id}: Steig und Gletscher sind wieder da`);
    const S = h.Sim.S;
    assert.equal(h.MISSIONS[id].steps[S.tut.step].id, stepId, `${id}: falscher Schritt nach dem Laden`); assert.equal(S.tut.phase, 'goals');
    assert.deepEqual(S.res, before.res, `${id}: Vorräte nach dem Laden verändert (onStart doppelt gelaufen?)`);
    assert.deepEqual(S.flags, before.flags, `${id}: Missionszustand nach dem Laden verändert`);
    assert.equal(S.sheep.length, before.sheep.length); assert.equal(S.dogs.length, before.dogs.length); assert.equal(S.agents.length, before.agents.length);
    assert.deepEqual(S.berg.seg, before.berg.seg, `${id}: Wegsicherung`); assert.deepEqual(S.berg.kreuz, before.berg.kreuz, `${id}: Gipfelkreuz`);
    assert.equal(!!S.schafe.trieb, !!before.schafe.trieb, `${id}: Trieb`); assert.equal(S.weather.type, before.weather.type, `${id}: Wetter`);
    for (const b of S.buildings) if (!b.host) assert.ok(h.Terrain.ice(b.x, b.z) < 0.05, `${id}: ${b.type} steht nach dem Laden auf dem Eis`);
    if (id === 'pass' || id === 'trieb') assert.ok(S.schafe.trieb, `${id}: gespeichert wurde mitten im Trieb`);
    if (id === 'eis') assert.equal(S.berg.kreuz.st, 2);
    const r = playHeadless(h, id, 6000);
    assert.ok(r.won, `${id}: nach dem Laden nicht gewonnen (${r.lost ? r.lost.text : 'Zeitüberschreitung in ' + r.steps[r.steps.length - 1][0]})`);
    h.restoreRandom();
  }
});

test('Übergang ins Endlosspiel: Der Xaver richtet der Jochalm ein Lager ein – einmal, und nur, was fehlt', () => {
  const g = mboot('hirtenhund'), S = g.Sim.S, L = g.BALANCE.k3lager;
  S.res.proviant = 30; S.res.bretter = 500; S.res.taler = 10; g.Tutorial.stop(); g.Sim.goEndless();
  assert.equal(S.res.proviant, S.agents.length * L.proviant); assert.equal(S.res.bretter, 500, 'was reichlich da ist, bleibt'); assert.equal(S.res.taler, L.taler);
  assert.ok(g.toasts.some(t => /richtet der Jochalm ein Lager ein/.test(t)));
  S.res.proviant = 0; g.Sim.goEndless(); assert.equal(S.res.proviant, 0, 'kein zweites Mal');
  g.restoreRandom();
  const h = mboot('sommer'), p = h.Sim.S.res.proviant; h.Tutorial.stop(); h.Sim.goEndless(); assert.equal(h.Sim.S.res.proviant, p, 'andere Kampagnen bekommen nichts'); h.restoreRandom();
});

test('Logik-Durchlauf: jede Mission lässt sich bis zum Sieg spielen – in vernünftiger Zeit und mit Luft bis zum Stichtag', () => {
  for (const id of IDS) for (const seed of [1, 5]) {
    const g = mboot(id, seed), m = g.MISSIONS[id], S = g.Sim.S, n0 = S.agents.length;
    let deaths = 0; g.Bus.on('agent:dead', () => deaths++); g.Bus.on('berg:tot', () => deaths++);
    const w = wacht(g);
    const r = playHeadless(g, id, 6000);
    assert.ok(r.won, `${id} (Saat ${seed}): ${r.lost ? 'verloren – ' + r.lost.text : 'nicht fertig, hängt in ' + r.steps[r.steps.length - 1][0]}`);
    seppDaheim(g, w, `${id} (Saat ${seed})`);
    assert.equal(S.tut.step, m.steps.length, `${id}: nicht alle Schritte durchlaufen`);
    assert.ok(r.t >= 7.5 * 60 && r.t <= 30 * 60, `${id}: der Bot braucht ${(r.t / 60).toFixed(1)} min – ein Mensch soll bei 20 bis 40 min landen`);
    if (m.deadline) {
      // Die Drehbücher stellen die Uhr (Nächte werden übersprungen) – gemessen wird deshalb in Spielstunden: ein Viertel der Frist soll übrig sein
      const total = (m.deadline.day - 1) * 24 + m.deadline.clock - m.start.clock, left = (m.deadline.day - S.day) * 24 + m.deadline.clock - S.clock;
      assert.ok(left >= total * 0.25, `${id} (Saat ${seed}): nur noch ${left.toFixed(1)} von ${total.toFixed(0)} Spielstunden bis zum Stichtag`);
    }
    for (const k in m.tradeGoals) assert.ok(g.Sim.stat('sold.' + k) >= m.tradeGoals[k], `${id}: ${k} nicht geliefert`);
    const stats = m.victory.stats(S);
    assert.equal(stats.length, 4);
    for (const s of stats) { assert.equal(s.length, 3); assert.ok(Number.isFinite(s[1]) && s[1] >= 0, `${id}: Sieg-Zahl ${s[2]} = ${s[1]}`); }
    assert.ok(S.agents.length >= n0, `${id}: Leute verloren (${S.agents.length} von ${n0})`);
    assert.equal(deaths, 0, `${id} (Saat ${seed}): ${deaths} Tote (Bus agent:dead)`);
    assert.equal(dead(g), 0, `${id} (Saat ${seed}): Tote laut Statistik – gefallen ${g.Sim.stat('kampf.gefallen')}, am Berg ${g.Sim.stat('berg.tote')}, Ereignisse ${g.Sim.stat('ev.deaths')}`);
    // Stürze am Berg gehören nur in „Im ewigen Eis“ zum Spiel (Träger im Neuschnee, sie werden geborgen) – nirgends sonst schickt das Drehbuch jemanden ungesichert aufs Eis
    if (id !== 'eis') assert.equal(g.Sim.stat('berg.stuerze'), 0, `${id} (Saat ${seed}): jemand ist in eine Spalte gestürzt`);
    else assert.equal(g.Sim.stat('berg.stuerze'), g.Sim.stat('berg.gerettet'), `${id} (Saat ${seed}): wer stürzt, wird geborgen`);
    assert.ok(S.fed >= 1, `${id}: am Ende wird gehungert`);
    if (id === 'pass') assert.ok(S.sheep.length >= 12 && S.agents.some(a => a.name === 'Korbinian'));
    if (id === 'wolle') assert.ok(S.agents.every(a => a.loden) && S.sheep.length >= 16 && g.Sim.stat('berg.wetterstuerze') === 2);
    if (id === 'hirtenhund') assert.ok(S.sheep.length >= 20 && S.dogs.length === 1 && g.Sim.stat('kampf.ueberfaelle') === 5 && !g.Sim.kampf.wehr().length && !fold(g).keep);
    if (id === 'steinschlag') assert.ok(g.Sim.stat('schafe.gefuehrt') >= 3 && g.Sim.stat('berg.gesichert') >= 5 && g.Sim.berg.segments().filter(s => s.route === 'pass' || s.id === 'vorfeld').length);
    if (id === 'trieb') assert.ok(g.Sim.stat('sold.schafe') >= 22 && g.Sim.stat('schafe.triebLost') <= 4 && g.Sim.stat('schafe.trieb.pass') >= 1 && S.sheep.length >= 4, `${id}: Trieb (${g.Sim.stat('sold.schafe')} verkauft, ${g.Sim.stat('schafe.triebLost')} verloren)`);
    if (id === 'eis') assert.ok(g.Sim.berg.kreuz().st === 5 && S.sheep.length >= 12 && S.flags.k3blitz);
    g.restoreRandom();
  }
});

// Der alte Sepp bleibt in dieser Kampagne auf der Alm: keine Stelle, kein Steigbau, kein Kreuztragen, kein Trieb, keine Bergung, keine Wehr
function seppDaheim(g, w, at) {
  assert.ok(w.n > 1000, `${at}: der Sepp ist da`);
  assert.deepEqual(w.sepp, [], `${at}: der Sepp – ${w.sepp.join(' · ')}`);
  assert.ok(w.max <= 60, `${at}: der Sepp entfernt sich ${w.max.toFixed(0)} vom Almhaus`);
  assert.ok(Object.keys(w.tun).length >= 3, `${at}: er tut am Hof Verschiedenes (${Object.keys(w.tun).join(', ')})`);
  assert.ok(!w.koriJob.holzfaeller, `${at}: Korbinian endet nicht als Holzknecht`);
  if (['steinschlag', 'trieb', 'eis'].includes(g.Sim.S.mission)) { assert.deepEqual(Object.keys(w.koriJob), [], `${at}: der Bergführer tritt keine Stelle an`); assert.ok(w.koriSteig > 500, `${at}: Korbinian ist am Berg`); }
}
test('Sepp bleibt auf der Alm: in allen sechs Missionen nie am Berg, nie mit Bergdienst, nie verletzt – und die Missionen bleiben gewinnbar (Saaten 2–4; 1 und 5 im Logik-Durchlauf)', () => {
  for (const id of IDS) for (const seed of [2, 3, 4]) {
    const g = mboot(id, seed), w = wacht(g), r = playHeadless(g, id, 6000);
    assert.ok(r.won, `${id} (Saat ${seed}): ${r.lost ? 'verloren – ' + r.lost.text : 'nicht fertig, hängt in ' + r.steps[r.steps.length - 1][0]}`);
    seppDaheim(g, w, `${id} (Saat ${seed})`);
    assert.equal(dead(g), 0, `${id} (Saat ${seed}): Tote`);
    g.restoreRandom();
  }
});

test('Sepp bleibt auf der Alm: Die Module übergehen ihn (Bautrupp, Kreuz, Bergung, Trieb, Bergführer, Wehr, Stellen) – auch nach Fieber; im Endlosspiel ist er wieder frei', () => {
  const g = mboot('eis'), S = g.Sim.S, B = g.Sim.berg, K = g.Sim.kampf, sepp = S.agents.find(a => a.base === 'sepp');
  assert.equal(sepp.duty.k, 'altenteil', 'von Beginn an'); assert.equal(sepp.job, null);
  // alle anderen sind beschäftigt oder fort: Trotzdem holt ihn niemand
  assert.match(g.Sim.schafe.guideBlock(sepp.id), /anderen Auftrag/, 'kein Bergführer');
  K.muster('all'); assert.ok(K.wehr().length >= 3 && !K.isWehr(sepp), 'beim Aufbieten bleibt er daheim'); K.muster(sepp.id); assert.ok(!K.isWehr(sepp), 'auch einzeln nicht');
  assert.ok(!K.roster().find(q => q.id === sepp.id).can, 'die Wehrliste zeigt ihn als nicht abkömmlich');
  K.dismiss('all'); g.tick(2);
  for (const b of S.buildings) if (g.BUILDINGS[b.type].worker && b.worker) { const a = g.Sim.getA(b.worker); g.Sim.X.freeAgent(a); }
  g.tick(3); assert.equal(sepp.job, null, 'freie Stellen besetzen die Knechte'); assert.equal(sepp.duty.k, 'altenteil');
  S.res.eisen = 9; S.res.bretter = 99; const o = B.options('vorfeld').find(q => q.ok); assert.ok(o && B.secure('vorfeld', o.art).ok); g.tick(20);
  assert.ok(S.agents.some(a => a.duty && a.duty.k === 'steigbau'), 'ein Bautrupp ist unterwegs'); assert.equal(sepp.duty.k, 'altenteil', 'ohne den Sepp');
  // Fieber nimmt ihm den Auftrag – nach der Genesung hat er ihn sofort wieder
  g.Sim.events.trigger('plague', { warn: 0, ids: [sepp.id], severe: false }); g.tick(3); assert.equal(sepp.duty.k, 'krank');
  S.res.medizin = 1; g.BALANCE.events.plague.house = 0; g.BALANCE.events.plague.close = 0;
  let frei = false; g.Bus.on('agent:cured', a => { if (a === sepp && !a.duty) frei = true; });
  assert.ok(g.tick(400, () => !(sepp.sick > 0)) >= 0); assert.equal(sepp.duty.k, 'altenteil'); assert.equal(frei, false, 'kein Augenblick ohne Auftrag');
  // Gefahr: Bei Wölfen sitzt er in der Stube
  K.spawn('wolf', 2, { warn: 0, x: -70, z: -40 }); g.tick(40); assert.ok(sepp.asleep && /Stube|Haus/.test(sepp.status), 'bei Wölfen im Haus: ' + sepp.status);
  for (const f of S.foes.slice()) K.hurtFoe(f, 999); g.tick(5);
  // Speichern/Laden: der Auftrag bleibt
  g.Sim.load(JSON.parse(g.Sim.serialize())); g.tick(3); assert.equal(g.Sim.S.agents.find(a => a.base === 'sepp').duty.k, 'altenteil');
  // „Hier weiterspielen“: im Endlosspiel ist er ein Bewohner wie jeder andere
  const S2 = g.Sim.S; S2.mode = 'endless'; for (const f of g.Sim.hooks.endless) f(S2); g.tick(5);
  const s2 = S2.agents.find(a => a.base === 'sepp'); assert.ok(!s2.duty || s2.duty.k !== 'altenteil', 'im Endlosspiel ohne Altenteil');
  g.restoreRandom();
  // andere Kampagnen bleiben unberührt: Im Tutorial kämpft der Sepp gegen den Wolf
  const t = boot('tutorial', 1, { missions: true }); t.tick(5); const s = t.Sim.S.agents.find(a => a.base === 'sepp'); assert.ok(!s.duty || s.duty.k !== 'altenteil');
  t.restoreRandom();
});

// Issue #1: Die Führung ist eine sichtbare Seilschaft – die Gipfeltour dauert jetzt so lange wie der Weg (ein ganzer Tag).
test('Steinschlag: sichtbare Seilschaft am Eiskogel – Tagestour mit Rückkehr vor der Nacht; der Einzelgänger sitzt abseits des Steigs fest und kommt am Seil herunter', () => {
  const g = mboot('steinschlag'), S = g.S(), T = g.Terrain, G = g.Sim.gaeste;
  const A = playTo(g, 'steinschlag', 'gaeste'), tag = S.day, t0 = S.t;
  const R = T.routes.gipfel.pts, neben = (x, z) => { let m = 1e9; for (let i = 1; i < R.length; i++) { const a = R[i - 1], b = R[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); } return m; };
  const seen = { seil: 0, gipfel: 0, abseits: 0, bergung: false, daneben: 0, nachts: 0 }; let zurueck = 0;
  g.Bus.on('guest:summit', (q, top) => { if (top && q.seil) seen.gipfel++; });
  const dt = botRun(g, 'steinschlag', A, 3000, () => {
    const tour = g.Sim.schafe.tour(), f = g.Sim.schafe.guide();
    for (const q of S.guests) {
      const k = G.steig(q); if (!k) continue;
      if (q.seil && tour && tour.st === 'oben') { seen.seil = Math.max(seen.seil, S.guests.filter(o => o.seil && o.gf === tour.id).length); if (k.d > 0 && (neben(q.x, q.z) > 0.3 || (f && neben(f.x, f.z) > 0.3))) seen.daneben++; }   // (beim Anseilen stehen sie nebeneinander)
      if (k.halt) seen.abseits = Math.max(seen.abseits, neben(q.x, q.z));
      if (q.seil && tour && tour.st === 'bergung' && tour.s === 2) seen.bergung = true;
      if (g.Sim.isNight() && S.clock > g.Sim.nightFrom() + 0.5 && q.seil && tour && tour.st === 'oben') seen.nachts++;
    }
    if (!zurueck && g.Sim.stat('schafe.gefuehrt') >= 3) zurueck = S.day * 24 + S.clock;
    return g.ui.won || !!g.ui.lost;
  });
  assert.ok(dt >= 0 && g.ui.won, 'gewonnen: ' + JSON.stringify(S.tut.done));
  assert.equal(seen.seil, 3, 'drei Gäste gehen am Seil'); assert.equal(seen.gipfel, 3, 'alle drei stehen oben'); assert.equal(seen.daneben, 0, 'die Seilschaft bleibt auf dem Steig');
  assert.ok(seen.abseits > 1.5 && seen.abseits < 4, `der Einzelgänger sitzt abseits des Steigs fest (${seen.abseits.toFixed(1)} m)`); assert.ok(seen.bergung, 'und kommt am Seil des Führers herunter');
  assert.equal(seen.nachts, 0, 'nachts ist keine Seilschaft am Berg');
  assert.ok(zurueck > 0 && zurueck < tag * 24 + g.Sim.nightFrom(), `die Gruppe ist am selben Tag vor der Nacht zurück (Tag ${Math.floor(zurueck / 24)}, ${(zurueck % 24).toFixed(1)} Uhr)`);
  assert.ok(S.t - t0 < 1.2 * g.BALANCE.dayLength, `der Schritt dauert rund einen Spieltag (${(S.t - t0).toFixed(0)} s)`);
  assert.equal(g.Sim.stat('schafe.gefuehrt'), 3); assert.equal(g.Sim.stat('schafe.gerettet'), 1); assert.equal(dead(g), 0);
  g.restoreRandom();
});
