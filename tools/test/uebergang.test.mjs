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
