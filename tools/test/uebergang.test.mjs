// Übergang ins Endlosspiel: Nach jedem Sieg der Kampagne muss „Hier weiterspielen“ in einen überlebensfähigen Zustand führen.
// Je Mission: mit dem Missions-Bot gewinnen, wie 80_main.js (afterVictory) ins Endlosspiel wechseln und zehn Spieltage mit einer
// einfachen Spieler-Automatik (handeln, reparieren, bei Überfällen aufbieten – wie tools/dauerlauf.mjs) durchlaufen:
// kein Totalverlust des Viehs, keine verhungerte Kuh, kein Hunger.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';
import { playHeadless } from '../missionbot.mjs';

function player(g) {
  const { Sim, BALANCE } = g, S = g.S();
  // Markttag: Überschüsse verkaufen, Proviant und Bretter nachkaufen
  if (S.trader && S.trader.state === 'waiting') {
    for (const k of ['bergkaese', 'sirup', 'fell', 'wildbret']) if (S.res[k] > 6) Sim.sell(k, Math.floor(S.res[k]) - 6);
    const heads = S.agents.length, want = heads * 14;
    if (S.res.proviant < want) Sim.buy('proviant', Math.ceil(want - S.res.proviant));
    if (S.res.bretter < 20) Sim.buy('bretter', 20 - Math.floor(S.res.bretter));
    if (BALANCE.buy.mehl && S.res.mehl < 6) Sim.buy('mehl', 6);
  }
  for (const b of S.buildings) if (Sim.hpOf(b) < 0.9) Sim.repair(b.id);
  // Überfall: alle aufbieten, danach zurück an die Arbeit; Kühe in den Stall
  if (S.foes.length || Sim.kampf.pending()) { if (!Sim.kampf.alarmed()) { Sim.kampf.alarm(); Sim.komfort.ringAll(true); } }
  else if (Sim.kampf.wehr().length) { Sim.kampf.allClear(); Sim.komfort.ringAll(false); }
  const e = Sim.events.blockade(); if (e && e.fix && !e.sent && !e.cleared) Sim.events.dispatch();
  for (const c of Sim.events.sickCows()) if (!c.iso) Sim.events.isolate(c.id, true);
}

for (const id of ['tutorial', 'sommer', 'bluete', 'schulden', 'markttag', 'sauwetter', 'rauch', 'wirt', 'musikanten', 'almfest']) {
  test(`Nach dem Sieg in „${id}“ führt „Hier weiterspielen“ in ein überlebensfähiges Endlosspiel`, () => {
    const g = boot(id, 1, { missions: true }), { Sim } = g;
    const r = playHeadless(g, id, 9000);
    assert.ok(r.won, `Mission ${id} gewonnen`);
    const S = g.S(), cows0 = S.cows.length;
    // wie afterVictory('endless') in 80_main.js
    S.celebrate = false; S.frozenClock = false; g.Tutorial.stop(); Sim.goEndless(); if (S.trader) S.trader.t = 120; Sim.setWeather('clear', 200);
    assert.equal(S.mode, 'endless'); assert.ok(S.seasons);
    const herd = () => S.cows.length + Sim.jahr.inValley().length;
    assert.equal(herd(), cows0, 'beim Übergang geht keine Kuh verloren');
    if (S.season === 'winter') { assert.equal(S.seasonDay, 0, 'der Winter fängt erst an'); assert.ok(Sim.jahr.hay().n >= Sim.jahr.hay().winterNeed - 1e-6, 'das Heu reicht für die Kühe, die oben bleiben'); }
    let hungry = 0, minHerd = herd();
    const day0 = S.day;
    while (S.day < day0 + 10) {
      player(g);
      g.run(4);
      if (S.fed < 0.5) hungry++;
      minHerd = Math.min(minHerd, herd());
    }
    assert.equal(Sim.stat('jahr.starved'), 0, 'keine Kuh ist verhungert');
    if (cows0) assert.ok(minHerd > 0, 'das Vieh ist nicht verloren');
    assert.ok(minHerd >= Math.ceil(cows0 / 2), `der Großteil der Herde lebt (${minHerd} von ${cows0})`);
    assert.equal(hungry, 0, 'niemand hat gehungert');
    assert.ok(S.agents.length >= 2);
    g.restoreRandom();
  });
}

// ------------------------------ Kampagne III „Schafe und Gletscher“ ------------------------------
// Die Jochalm (Landschaft Hochgebirge) erzeugt weder Nahrung noch Holz, und der Bergherbst heizt schon: Beim Übergang richtet der Xaver ein
// Lager ein (6n_missionen3.js, BALANCE.k3lager). Geprüft wird mit einem vorsichtigen Spieler, der am Markttag Wolle und Loden verkauft und
// Proviant bis zum übernächsten Markt sowie Brennholz für die Heizzeit kauft: zehn Tage ohne Hunger, ohne Frieren, mit lebender Herde.
function jochPlayer(g) {
  const { Sim, BALANCE } = g, S = g.S();
  if (S.trader && S.trader.state === 'waiting') {
    for (const k of ['fell', 'loden', 'wolle']) { const keep = k === 'wolle' && Sim.builtOf('webstube').length ? 20 : 0; if (S.res[k] > keep) Sim.sell(k, Math.floor(S.res[k]) - keep); }
    const late = S.season === 'herbst', want = Math.ceil(S.agents.length * 5.2 * (late ? 9 : 8)), wood = late ? 170 : S.season === 'sommer' ? 25 : 60;
    if (S.res.proviant < want) Sim.buy('proviant', Math.min(Math.ceil(want - S.res.proviant), Math.floor(S.res.taler * 0.7 / BALANCE.buy.proviant)));
    if (S.res.bretter < wood) Sim.buy('bretter', Math.min(wood - Math.floor(S.res.bretter), Math.floor(S.res.taler / BALANCE.buy.bretter)));
  }
  for (const b of S.buildings) if (Sim.hpOf(b) < 0.9) Sim.repair(b.id);
  if (S.foes.length || Sim.kampf.pending()) { if (!Sim.kampf.alarmed()) Sim.kampf.alarm(); }
  else if (Sim.kampf.wehr().length) Sim.kampf.allClear();
  const e = Sim.events.blockade(); if (e && e.fix && !e.sent && !e.cleared) Sim.events.dispatch();
}
for (const id of ['pass', 'wolle', 'hirtenhund', 'steinschlag', 'trieb', 'eis']) {
  test(`Kampagne III: Nach dem Sieg in „${id}“ trägt „Hier weiterspielen“ die Jochalm durch Bergherbst und Winter`, () => {
    const g = boot(id, 1, { missions: true }), { Sim } = g;
    const r = playHeadless(g, id, 9000);
    assert.ok(r.won, `Mission ${id} gewonnen`);
    const S = g.S(), sheep0 = S.sheep.length, people0 = S.agents.length;
    S.celebrate = false; S.frozenClock = false; g.Tutorial.stop(); Sim.goEndless(); if (S.trader) S.trader.t = 120; Sim.setWeather('clear', 200);
    assert.equal(S.mode, 'endless'); assert.ok(S.seasons); assert.equal(g.Terrain.map.land, 'hochgebirge');
    assert.ok(S.flags.k3lager && S.res.proviant >= people0 * g.BALANCE.k3lager.proviant, 'das Lager ist eingerichtet');
    assert.equal(S.sheep.length, sheep0, 'beim Übergang geht kein Schaf verloren');
    assert.ok(!Sim.schafe.trieb.status() && !Sim.berg.storm(), 'kein Trieb und kein Wettersturz hängen über dem Übergang');
    let hungry = 0, cold = 0, minSheep = sheep0, winter = false;
    const day0 = S.day;
    while (S.day < day0 + 10) {
      jochPlayer(g);
      g.run(4);
      if (S.fed < 0.5) hungry++;
      if (S.warm < 0.5) cold++;
      if (S.season === 'winter') winter = true;
      minSheep = Math.min(minSheep, S.sheep.length + Sim.schafe.away().reduce((n, o) => n + o.n, 0));
    }
    assert.equal(hungry, 0, 'niemand hat gehungert');
    assert.equal(cold, 0, 'niemand hat gefroren');
    assert.equal(Sim.stat('schafe.lost.hunger'), 0, 'kein Schaf ist im Winterpferch verhungert');
    assert.ok(minSheep >= Math.ceil(sheep0 / 2), `der Großteil der Herde lebt (${minSheep} von ${sheep0})`);
    assert.ok(S.agents.length >= people0 - 2, `die Leute sind noch da (${S.agents.length} von ${people0})`);
    if (winter) assert.ok(Sim.stat('burned.bretter') > 20, 'es wurde geheizt');
    g.restoreRandom();
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Kampagne V „Unsichere Zeiten“: Hier bleibt die Krise auch im Endlosspiel eingeschaltet (Jahrgänge, Obrigkeit, Nachbarn je nach Mission).
// Die Spieler-Automatik beantwortet deshalb zusätzlich, was das Krisen-Modul fragt, und lässt bei Schnee räumen.
function krisenPlayer(g) {
  const { Sim } = g, S = g.S(), K = Sim.krise;
  player(g);
  const f = K.forderung(); if (f && f.st === 'da' && !K.liefern().ok) { if (!f.verh) K.verhandeln(); else K.verstecken(); }
  const b = K.bettelzug(); if (b && b.st === 'da' && !K.almosen('arbeit').ok) K.almosen('weg');
  const fl = K.fluechtlinge(); if (fl && fl.st === 'da') { if (fl.betten >= fl.n) K.aufnehmen(); else K.abweisen(); }
  if (S.krise.streit) K.schlichten('teilen');
  if (!K.schnee().auto) K.raeumen(true);
  if (S.trader && S.trader.state === 'waiting' && S.season === 'herbst') { const w = K.winterbericht(); if (!w.essen.reicht) Sim.buy('proviant', Math.min(60, Math.floor(S.res.taler / 3))); }
  for (const c of Sim.kadaver.list()) if (c.kind === 'mensch' && !c.prio) Sim.kadaver.prioritize(c.id);
}
for (const id of ['schlechtesjahr', 'seuche', 'soldaten', 'palisaden', 'nachbar', 'harterwinter', 'wasbleibt']) {
  test(`Kampagne V: Nach dem Sieg in „${id}“ führt „Hier weiterspielen“ in ein überlebensfähiges Endlosspiel`, () => {
    const g = boot(id, 1, { missions: true }), { Sim } = g;
    const r = playHeadless(g, id, 9000);
    assert.ok(r.won, `Mission ${id} gewonnen`);
    const S = g.S(), cows0 = S.cows.length, folk0 = S.agents.filter(a => !a.gast).length;
    // wie afterVictory('endless') in 80_main.js
    S.celebrate = false; S.frozenClock = false; g.Tutorial.stop(); Sim.goEndless(); if (S.trader) S.trader.t = 120; Sim.setWeather('clear', 200);
    assert.equal(S.mode, 'endless'); assert.ok(S.seasons); assert.ok(Sim.krise.active(), 'die Krise bleibt eingeschaltet');
    assert.ok(!S.flags.k5frage, 'keine Frage der Mission bleibt offen');
    const herd = () => S.cows.length + Sim.jahr.inValley().length;
    assert.equal(herd(), cows0, 'beim Übergang geht keine Kuh verloren');
    let hungry = 0, minHerd = herd();
    const day0 = S.day;
    while (S.day < day0 + 10) {
      krisenPlayer(g);
      g.run(4);
      if (S.fed < 0.5) hungry++;
      minHerd = Math.min(minHerd, herd());
    }
    assert.equal(Sim.stat('jahr.starved'), 0, 'keine Kuh ist verhungert');
    assert.ok(minHerd >= Math.ceil(cows0 / 2), `der Großteil der Herde lebt (${minHerd} von ${cows0})`);
    assert.equal(hungry, 0, 'niemand hat gehungert');
    assert.ok(S.agents.filter(a => !a.gast).length >= Math.ceil(folk0 * 0.7), `die Leute sind noch da (${S.agents.filter(a => !a.gast).length} von ${folk0})`);
    g.restoreRandom();
  });
}

// ---- Kampagne IV „Schmugglerwaren“: Nach dem Sieg läuft das Schmuggel-Modul im Endlosspiel weiter. Der Übergang setzt Blutzoll, Eskalation
// und Verdacht maßvoll zurück (Sim.hooks.endless in 6o_missionen4.js) – auch nach den Wegen der Gewalt darf nicht gleich eine Strafexpedition anrücken.
for (const [id, weg] of [['grenze'], ['salz'], ['versteck'], ['doppelspiel'], ['bande'], ['bande', 'gewalt'], ['zoellner'], ['zoellner', 'gewalt'], ['ueberberge'], ['ueberberge', 'gewalt'], ['ueberberge', 'flucht']]) {
  test(`Nach dem Sieg in „${id}“${weg ? ' (Weg: ' + weg + ')' : ''} führt „Hier weiterspielen“ in ein überlebensfähiges Endlosspiel`, () => {
    const was = globalThis.ALM_WEG; globalThis.ALM_WEG = weg || 'list';
    const g = boot(id, 1, { missions: true }), { Sim } = g, M = Sim.schmuggel;
    let r; try { r = playHeadless(g, id, 9000); } finally { globalThis.ALM_WEG = was; }
    assert.ok(r.won, `Mission ${id} gewonnen`);
    const S = g.S(), cows0 = S.cows.length, people0 = S.agents.length;
    S.celebrate = false; S.frozenClock = false; g.Tutorial.stop(); Sim.goEndless(); if (S.trader) S.trader.t = 120; Sim.setWeather('clear', 200);
    assert.equal(S.mode, 'endless'); assert.ok(S.seasons); assert.ok(M.active(), 'das Schmuggel-Modul läuft weiter');
    assert.ok(M.blood() <= 3, `Blutzoll ${M.blood()}`); assert.ok(M.suspicion() <= 45.01); assert.ok(S.schmuggel.almrecht); assert.equal(S.schmuggel.mil.stufe, 0);
    assert.ok(M.military().st === 'ruhe' || M.military().st === 'da');
    const herd = () => S.cows.length + Sim.jahr.inValley().length;
    assert.equal(herd(), cows0, 'beim Übergang geht keine Kuh verloren');
    let hungry = 0, minHerd = herd(), soldaten = 0;
    const day0 = S.day;
    while (S.day < day0 + 10) {
      player(g);
      if (Sim.berg.storm() && !Sim.cowsSheltered()) Sim.komfort.ringAll(true);   // Hochgebirge: bei Wettersturz gehört das Vieh in den Stall
      g.run(4);
      if (S.fed < 0.5) hungry++;
      minHerd = Math.min(minHerd, herd());
      if (S.day <= day0 + 4 && S.foes.some(f => f.kind === 'soldat') && M.military().st !== 'ruhe' && S.schmuggel.mil.t > 0) soldaten++;
    }
    assert.equal(soldaten, 0, 'in den ersten vier Tagen rückt kein neues Kommando an');
    assert.equal(Sim.stat('jahr.starved'), 0, 'keine Kuh ist verhungert');
    assert.ok(minHerd >= Math.ceil(cows0 / 2), `der Großteil der Herde lebt (${minHerd} von ${cows0})`);
    assert.equal(hungry, 0, 'niemand hat gehungert');
    assert.ok(S.agents.length >= Math.max(2, people0 - 4), `die Leute sind noch da (${S.agents.length} von ${people0})`);
    g.restoreRandom();
  });
}
