// Tests zum Modul Schmuggel (2i_schmuggel.js): Grenze, Steige, Gänge, Zöllner, Verdacht, Razzia, Verstecke, Hehler,
// der bewaffnete Weg (Gefechte, Soldaten, Blutzoll) – geprüft wird Verhalten über die öffentliche API Sim.schmuggel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boot, ALM } from './harness.mjs';

const WAREN = ['salz', 'kaffee', 'tabak', 'saccharin'];
const start = extra => Object.assign({}, ALM, { res: { taler: 400, bretter: 120, proviant: 600 } }, extra);
// Alm im Grenzgebiet: Modul an, Kraxenkammer steht, alle Steige bekannt, es ist Tag und die Uhr steht (keine Streife von selbst)
function grenzalm(seed = 1, extra) {
  const g = boot(start(extra), seed), M = g.Sim.schmuggel, S = g.S();
  M.enable(true, { quiet: true });
  g.kammer = g.put('kraxenkammer', -20, 6);
  M.reveal('alle');
  S.clock = 10; S.frozenClock = true;
  return Object.assign(g, { M });
}
const knechte = g => g.S().agents.filter(a => a.base === 'knecht');
const until = (g, sec, f) => g.run(sec, f);
// Gang starten und bis zu einem Abschnitt vorspulen
function gang(g, opt, bis) {
  const r = g.M.send(Object.assign({ pfad: 'w', traeger: 2, ware: { kaffee: 6 } }, opt));
  assert.ok(r, 'Gang lässt sich losschicken');
  if (bis) assert.ok(until(g, 600, () => r.st === bis) >= 0, `Gang erreicht „${bis}“`);
  return r;
}
// Eine Streife an eine Stelle setzen (Blick nach hd)
function streifeBei(g, x, z, hd = 0) {
  const S = g.S(); assert.ok(g.M.trigger('streife'));
  const gr = S.zoll[S.zoll.length - 1].gr, list = S.zoll.filter(q => q.gr === gr);
  list.forEach((q, i) => { q.x = x + i * 1.4; q.z = z + i; q.hd = hd; q.hd0 = hd; q.st = 'schau'; q.t = 600; });
  return list;
}
const vorTraeger = (g, r, d = 12) => { const e = g.M.member(r.m[0]), p = r.path[Math.min(r.path.length - 1, (e.pi || 0) + 1)] || [e.x, e.z + 1]; const a = Math.atan2(p[0] - e.x, p[1] - e.z); return [e.x + Math.sin(a) * d, e.z + Math.cos(a) * d, a + Math.PI]; };

test('ohne Einschalten: keine Grenze, keine Zöllner, keine Waren und Gebäude im Weg', () => {
  const g = boot(start({ mode: 'endless', seasons: true }), 2), M = g.Sim.schmuggel, S = g.S();
  assert.equal(M.active(), false);
  for (const k of WAREN) { assert.ok(!g.RES_ORDER.includes(k), k + ' steht nicht in RES_ORDER'); assert.equal(S.res[k], undefined); }
  for (const t of M.BAUTEN) { assert.ok(!g.BUILD_ORDER.includes(t)); assert.equal(g.BUILDINGS[t].future, true); assert.ok(!S.unlocked.includes(t)); }
  assert.equal(M.border(), null); assert.deepEqual(M.paths(), []); assert.equal(M.plan({ pfad: 'w', ware: { salz: 1 } }).ok, false);
  assert.equal(M.raid({ sofort: true }), null); assert.equal(M.scout('w'), false); assert.equal(M.sellFence('salz', 1), 0);
  g.run(2 * 720);
  assert.equal(S.zoll.length, 0); assert.equal(S.schmuggel.on, false); assert.equal(M.suspicion(), 0);
  assert.ok(!Object.keys(g.BALANCE.kampf.foes).includes('zoellner'), 'Feindarten erscheinen nicht in den Tabellen des Almanachs');
  assert.ok(g.BALANCE.kampf.foes.soldat && g.BALANCE.kampf.weapons.karabiner, 'Soldat und Karabiner sind trotzdem angemeldet (für andere Module)');
  g.restoreRandom();
});

test('Tutorial bleibt unberührt; mission.schmuggel schaltet ein', () => {
  const g = boot(), S = g.S();
  g.run(300);
  assert.equal(S.schmuggel.on, false); assert.equal(S.zoll.length, 0); assert.ok(!g.RES_ORDER.includes('kaffee'));
  g.Sim.newGame({ id: 'x', season: 'sommer', schmuggel: true, schmuggelOpt: { verdacht: 30, bekannt: ['w'] }, start: Object.assign({ buildings: [], res: {} }, start()), steps: [] });
  const M = g.Sim.schmuggel;
  assert.ok(M.active()); assert.equal(M.level(), 1); assert.ok(g.RES_ORDER.includes('kaffee')); assert.equal(g.S().res.kaffee, 0);
  assert.equal(M.paths().find(p => p.id === 'w').known, true); assert.equal(M.paths().find(p => p.id === 'o').known, false);
  g.Sim.newGame(g.MISSIONS.tutorial);
  assert.ok(!g.RES_ORDER.includes('kaffee'), 'das nächste Spiel ohne Schmuggel ist wieder sauber'); assert.ok(!g.BUILD_ORDER.includes('kraxenkammer'));
  g.restoreRandom();
});

test('Grenze und Steige leiten sich aus der Karte ab – auch auf der großen', () => {
  for (const map of ['klein', 'gross']) {
    const g = boot(start({ map }), 3), M = g.Sim.schmuggel; M.enable(true, { quiet: true });
    const B = M.border(), P = M.paths();
    assert.ok(B.pts.length > 20); assert.ok(g.Terrain.inPlay(B.post.x, B.post.z), 'der Posten steht auf der Spielfläche');
    assert.ok(P.length >= 2, `${map}: mindestens zwei Steige`); if (map === 'gross') assert.equal(P.length, 3);
    for (const p of P) { assert.ok(Math.hypot(p.x, p.z) > g.Terrain.PLAY_R - 22, 'Übergang liegt am Rand'); assert.equal(p.known, false); assert.ok(!g.Sim.X.blocked(p.x, p.z)); }
    g.restoreRandom();
  }
});

test('ein Steig muss erst ausgekundschaftet werden', () => {
  const g = boot(start(), 4), M = g.Sim.schmuggel, S = g.S(); M.enable(true, { quiet: true }); g.put('kraxenkammer', -20, 6);
  S.clock = 9; S.frozenClock = true;
  assert.equal(M.plan({ pfad: 'w', traeger: 1, ware: { salz: 3 } }).ok, false);
  const a = knechte(g).find(q => q.job), job = a.job;
  assert.equal(M.scout('w', a.id), a);
  assert.equal(M.scout('w'), false, 'nicht zwei Kundschafter auf denselben Steig');
  assert.ok(until(g, 400, () => M.paths().find(p => p.id === 'w').known) >= 0, 'der Kundschafter findet den Steig');
  assert.ok(until(g, 400, () => !a.duty) >= 0, 'und kommt zurück');
  assert.equal(a.job, job, 'seine Stelle hat er behalten');
  assert.equal(M.plan({ pfad: 'w', traeger: 1, ware: { salz: 3 } }).ok, true);
  assert.equal(M.plan({ pfad: 'o', traeger: 1, ware: { salz: 3 } }).ok, false);
  g.restoreRandom();
});

test('ein Gang bringt Ware heim, kostet Taler und hebt den Verdacht; Traglast begrenzt', () => {
  const g = grenzalm(5), { M } = g, S = g.S();
  assert.equal(M.plan({ pfad: 'w', traeger: 1, ware: { kaffee: 7 } }).ok, false, 'sieben Last sind für einen zu viel');
  assert.equal(M.plan({ pfad: 'w', traeger: 1, ware: { saccharin: 12 } }).ok, true, 'Saccharin ist leicht');
  M.abort(M.runs()[0].id);
  const t0 = S.res.taler, r = gang(g, { ware: { kaffee: 8, salz: 4 } });
  assert.equal(S.res.taler, t0 - 8 * M.cost('kaffee') - 4 * M.cost('salz'));
  const tr = r.m.map(m => g.Sim.getA(m.a));
  assert.ok(tr.every(a => a.duty && a.duty.k === 'schwarz'));
  assert.ok(until(g, 900, () => !M.runs().length) >= 0, 'der Gang kommt an');
  assert.equal(S.res.kaffee, 8); assert.equal(S.res.salz, 4);
  assert.ok(tr.every(a => !a.duty && !a.carry && !a.asleep), 'die Träger sind wieder frei');
  assert.ok(M.suspicion() > 0); assert.equal(g.Sim.stat('schmuggel.gaenge'), 1); assert.equal(g.Sim.stat('schmuggel.ware.kaffee'), 8);
  assert.equal(M.log()[0].aus, 'heim'); assert.ok(M.log()[0].ertrag > 0);
  g.restoreRandom();
});

test('Tausch gegen Alm-Erzeugnisse spart Taler', () => {
  const g = grenzalm(6), { M } = g, S = g.S(); S.res.bergkaese = 5;
  const t0 = S.res.taler, kost = 6 * M.cost('kaffee'), tw = M.tauschWert('bergkaese');
  assert.ok(tw > g.BALANCE.prices.bergkaese);
  gang(g, { traeger: 1, ware: { kaffee: 6 }, tausch: { bergkaese: 1 } });
  assert.equal(S.res.bergkaese, 4); assert.equal(S.res.taler, t0 - Math.max(0, kost - tw));
  assert.ok(!M.tauschWaren().includes('loden') || g.RES.loden, 'nur Waren, die es gibt');
  g.restoreRandom();
});

test('Nacht, Neumond und Nebel schützen – und machen den Berg gefährlicher', () => {
  const g = grenzalm(7), { M } = g, S = g.S();
  const tag = M.sichtweite({ nacht: false, nebel: false, wetter: 'clear' }), voll = M.sichtweite({ nacht: true, nebel: false, wetter: 'clear', mond: 1 }), neu = M.sichtweite({ nacht: true, nebel: false, wetter: 'clear', mond: 0 });
  assert.ok(neu < voll && voll < tag); assert.ok(M.sichtweite({ nacht: false, nebel: true, wetter: 'clear' }) < tag); assert.ok(M.sichtweite({ nacht: false, nebel: false, wetter: 'rain' }) < tag);
  assert.ok(M.risk({ pfad: 'w', nacht: true, wetter: 'clear', nebel: false }) < M.risk({ pfad: 'w', nacht: false, wetter: 'clear', nebel: false }) * 0.7, 'der Gang bei Nacht ist deutlich sicherer');
  assert.ok(M.risk({ pfad: 'w', nacht: false, nebel: true }) < M.risk({ pfad: 'w', nacht: false, nebel: false }));
  // tatsächliche Sicht: Ein Finanzer blickt über eine freie Wiese auf eine Stelle in 25 m
  const z = { x: 0, z: 30, hd: Math.PI, st: 'geh' };
  g.Sim.setWeather('clear', 1e6);
  assert.equal(M.sees(z, 0, 5), true, 'am Tag sieht er 25 m weit');
  assert.equal(M.sees(Object.assign({}, z, { hd: 0 }), 0, 5), false, 'aber nicht hinter sich');
  assert.equal(M.sees(Object.assign({}, z, { hd: 0 }), 0, 26), true, 'ganz nah hört er einen');
  S.frozenClock = false; S.clock = 1;
  assert.equal(M.sees(z, 0, 5), false, 'bei Nacht nicht');
  const b0 = M.lage().berg; g.Sim.setWeather('storm', 1e6); assert.ok(M.lage().berg > b0, 'Schlechtwetter erhöht die Gefahr am Berg');
  S.clock = 12; g.Sim.setWeather('clear', 1e6); assert.ok(M.lage().berg < b0, 'am Tag ist der Berg sicherer als in der Nacht');
  assert.ok(M.moon(5) < 0.01 && M.moon(1) > 0.9, 'Mondlauf aus dem Tag');
  g.restoreRandom();
});

test('Streife stellt Träger im Sichtkegel – Abwerfen rettet den Träger', () => {
  const g = grenzalm(8), { M } = g, S = g.S();
  const r = gang(g, { ware: { tabak: 6, kaffee: 6 } }, 'her');
  const tr = r.m.map(m => g.Sim.getA(m.a)), v0 = M.suspicion();
  const p = vorTraeger(g, r, 14); streifeBei(g, p[0], p[1], p[2]);
  let alarm = 0, drop = 0; g.Bus.on('schmuggel:alarm', () => alarm++); g.Bus.on('schmuggel:drop', () => drop++);
  assert.ok(until(g, 60, () => alarm > 0) >= 0, 'die Streife bemerkt die Partie');
  assert.equal(drop, 1);
  assert.ok(until(g, 600, () => !M.runs().length) >= 0);
  assert.equal(S.res.tabak, 0); assert.equal(S.res.kaffee, 0, 'die Ware ist verloren');
  assert.ok(tr.every(a => S.agents.includes(a) && !a.duty), 'die Träger sind davongekommen');
  assert.equal(g.Sim.stat('schmuggel.erwischt'), 0); assert.ok(M.suspicion() > v0);
  assert.equal(S.foes.length, 0, 'niemand hat gekämpft');
  assert.equal(g.Sim.stat('schmuggel.abgeworfen'), 12);
  g.restoreRandom();
});

test('wer mit der Ware rennt und gestellt wird: beschlagnahmt, Strafe, Arrest – die Stelle bleibt', () => {
  const g = grenzalm(9), { M } = g, S = g.S();
  const a = knechte(g).find(q => q.job), job = a.job, b = g.Sim.getB(job);
  const r = gang(g, { traeger: [a.id], ware: { tabak: 6 }, alarm: 'halten' }, 'her');
  const p = vorTraeger(g, r, 5); streifeBei(g, p[0], p[1], p[2]);
  const t0 = S.res.taler; let caught = null; g.Bus.on('schmuggel:caught', (who, run, o) => { caught = o; });
  assert.ok(until(g, 120, () => caught) >= 0, 'der Träger wird gestellt');
  assert.equal(caught.ware.tabak, 6); assert.ok(caught.strafe > 0); assert.equal(S.res.taler, t0 - caught.strafe);
  assert.equal(a.duty.role, 'arrest'); assert.equal(a.asleep, true, 'er fehlt auf der Alm');
  assert.equal(a.job, job); assert.ok(g.Sim.crewOf(b).includes(a), 'seine Stelle bleibt besetzt');
  assert.equal(g.Sim.stat('schmuggel.erwischt'), 1); assert.equal(M.status().asservat.tabak, 6);
  S.frozenClock = false;
  const bis = a.duty.bis;
  g.run(720); assert.ok(a.duty && a.duty.role === 'arrest', 'nach einem Tag sitzt er noch');
  assert.ok(until(g, 6 * 720, () => !a.duty) >= 0, 'er kommt zurück');
  assert.ok(S.day >= bis); assert.equal(a.asleep, false); assert.equal(a.job, job);
  g.restoreRandom();
});

test('Verdacht steigt mit Gängen und sinkt mit der Zeit; Stufen melden sich', () => {
  const g = grenzalm(10), { M } = g, S = g.S();
  const lv = []; g.Bus.on('schmuggel:suspicion', l => lv.push(l));
  const v = []; for (let i = 0; i < 3; i++) { gang(g, { ware: { saccharin: 10 }, traeger: 1 }); until(g, 900, () => !M.runs().length); v.push(M.suspicion()); }
  assert.ok(v[0] > 0 && v[1] > v[0] && v[2] > v[1], 'jeder Gang hebt den Verdacht');
  M.addSuspicion(30, 'test'); assert.ok(lv.includes(1)); assert.equal(M.level(), g.BALANCE.schmuggel.stufen.filter(t => M.suspicion() >= t).length);
  const n0 = S.schmuggel.dienste.length; M.addSuspicion(30, 'test'); assert.ok(S.schmuggel.dienste.length > n0, 'höhere Stufe: mehr Streifen');
  const hi = M.suspicion(); S.frozenClock = false; S.res.taler = 50;
  g.run(4 * 720);
  assert.ok(M.suspicion() < hi - 10, `ruhige Tage senken den Verdacht (${hi.toFixed(1)} → ${M.suspicion().toFixed(1)})`);
  g.restoreRandom();
});

test('Bestechung senkt den Verdacht und kostet; jede Gabe wirkt schwächer', () => {
  const g = grenzalm(11), { M } = g, S = g.S(); g.BALANCE.schmuggel.bestechung.pech = 0;
  M.addSuspicion(60, 'test'); const v0 = M.suspicion(), t0 = S.res.taler;
  const d1 = M.bribe(50); assert.ok(d1 > 0); assert.equal(S.res.taler, t0 - 50); assert.ok(Math.abs(M.suspicion() - (v0 - d1)) < 1e-6);
  const d2 = M.bribe(50); assert.ok(d2 > 0 && d2 < d1, 'er wird gieriger');
  S.res.taler = 0; assert.equal(M.bribe(50), 0);
  g.restoreRandom();
});

test('Razzia: offene Ware wird sicher gefunden, versteckte selten', () => {
  const g = grenzalm(12), { M } = g, S = g.S(), C = g.BALANCE.schmuggel;
  S.res.kaffee = 10; S.res.salz = 3;
  const rz = M.raid({ sofort: true });
  assert.equal(rz.fund.kaffee, 10); assert.equal(rz.fund.salz, 3); assert.equal(S.res.kaffee, 0); assert.ok(rz.strafe > 0);
  assert.equal(S.schmuggel.vorstrafen, 1); assert.equal(g.Sim.stat('schmuggel.funde'), 1);
  // doppelter Boden im Heustadel
  const stadel = S.buildings.find(b => b.type === 'heustadel');
  assert.ok(M.stashOptions(stadel).some(o => o.type === 'versteck_boden' && o.ok));
  const vb = M.buildStash('versteck_boden', stadel.id); assert.ok(vb && vb.host === stadel.id);
  assert.equal(M.buildStash('versteck_boden', stadel.id), null, 'nur ein Versteck je Haus');
  assert.ok(until(g, 60, () => vb.prog >= 1) >= 0);
  S.res.kaffee = 10; assert.equal(M.hide(vb.id, 'kaffee', 10), 10); assert.equal(S.res.kaffee, 0); assert.equal(M.stash(vb.id).ware.kaffee, 10);
  let found = 0; const N = 300;
  for (let i = 0; i < N; i++) { S.res.taler = 500; S.schmuggel.vorstrafen = 0; S.schmuggel.lager[vb.id] = { kaffee: 10 }; if (Object.keys(M.raid({ sofort: true }).fund).length) found++; }
  const p = C.razzia.q * (1 - g.BUILDINGS.versteck_boden.versteck.guete);
  assert.ok(found > 0 && found / N < p * 2 && found / N < 0.2, `versteckte Ware wird selten gefunden (${found} von ${N}, erwartet ${(p * 100).toFixed(1)} %)`);
  assert.ok(g.Sim.stat('schmuggel.razzien') > N * 0.7, 'überstandene Razzien werden gezählt');
  // strenge Durchsuchung ist gründlicher, ein Tipp trifft sicher
  S.schmuggel.lager[vb.id] = { kaffee: 4 }; assert.equal(M.raid({ sofort: true, tip: vb.id }).fund.kaffee, 4);
  assert.equal(M.take(vb.id, 'kaffee', 1), 0);
  g.restoreRandom();
});

test('Razzia mit Figuren: Zöllner steigen herauf, durchsuchen, ziehen ab; Almrecht geht nach Wiederholung verloren', () => {
  const g = grenzalm(13), { M } = g, S = g.S(); S.res.tabak = 5; S.schmuggel.vorstrafen = g.BALANCE.schmuggel.almrecht - 1;
  let recht = 0, ende = null; g.Bus.on('schmuggel:almrecht', () => recht++); g.Bus.on('schmuggel:raidEnd', (rz, f) => { ende = f; });
  const rz = M.raid({ warn: 20 }); assert.equal(rz.st, 'warn'); assert.equal(S.zoll.length, 0);
  assert.equal(M.stall(), true); assert.ok(rz.t > 300, 'hinhalten verschiebt die Razzia'); assert.equal(M.stall(), false);
  rz.t = 5; g.run(8);
  assert.ok(S.zoll.length >= 2 && S.zoll.every(z => z.rz)); assert.equal(S.foes.length, 0);
  assert.ok(until(g, 900, () => ende !== null) >= 0, 'die Durchsuchung kommt zum Ende');
  assert.equal(ende, true); assert.equal(S.res.tabak, 0); assert.equal(recht, 1); assert.equal(M.status().almrecht, false);
  assert.ok(until(g, 600, () => !S.zoll.length) >= 0, 'die Zöllner ziehen wieder ab');
  assert.equal(M.status().razzia, null);
  g.restoreRandom();
});

test('Hehler: Verkauf, Markt sättigt sich und erholt sich; Gasthaus schenkt unter der Hand aus', () => {
  const g = grenzalm(14), { M } = g, S = g.S(), C = g.BALANCE.schmuggel;
  S.res.kaffee = 40;
  assert.equal(M.fence().da, false); assert.equal(M.sellFence('kaffee', 5), 0, 'ohne Hehler kein Verkauf');
  M.fenceCome(300); assert.equal(M.fence().da, true); assert.equal(M.fence().wo, 'treff');
  const p0 = M.price('kaffee'), t0 = S.res.taler; assert.ok(p0 > M.cost('kaffee') * 2);
  assert.equal(M.sellFence('kaffee', 10), 10); assert.equal(S.res.kaffee, 30);
  const e1 = S.res.taler - t0, p1 = M.price('kaffee'); assert.ok(p1 < p0, 'der Preis fällt');
  M.sellFence('kaffee', 10); const e2 = S.res.taler - t0 - e1; assert.ok(e2 < e1, 'die zweiten zehn bringen weniger');
  M.sellFence('kaffee', 20); assert.ok(M.price('kaffee') >= Math.round(C.waren.kaffee.hueben * C.preis.min), 'nie unter dem Bodenpreis');
  assert.equal(g.Sim.stat('schmuggel.verkauft.kaffee'), 40); assert.ok(g.Sim.stat('schmuggel.gewinn') > 0);
  const low = M.price('kaffee'); S.frozenClock = false; g.run(3 * 720); assert.ok(M.price('kaffee') > low, 'der Markt erholt sich');
  // mit dem Händler kommt er unauffällig mit
  assert.equal(M.fence().da, false); g.Sim.spawnTrader(); S.clock = 9; S.frozenClock = true; until(g, 300, () => S.trader && S.trader.state === 'waiting');
  assert.equal(M.fence().wo, 'haendler');
  // Gasthaus
  S.res.kaffee = 20; S.res.tabak = 0; const t1 = S.res.taler, v1 = M.suspicion();
  for (let i = 0; i < 19; i++) g.Bus.emit('guest:paid', { x: 0, z: 0 }, 5, 'bewirtung');   // weniger Gäste als Kaffee: der Vorrat kann nicht ganz ausgehen
  assert.ok(S.res.kaffee < 20 && S.res.kaffee > 0, 'Kaffee nach 40 Gästen: ' + S.res.kaffee);
  assert.ok(S.res.taler - t1 >= (20 - S.res.kaffee) * C.gast.preis.kaffee, 'jede Tasse ist bezahlt (andere Module dürfen am selben Ereignis zusätzlich verdienen)'); assert.ok(M.suspicion() > v1, 'Verdacht ' + v1 + ' → ' + M.suspicion());
  M.setHouse('kaffee', false); const k = S.res.kaffee; for (let i = 0; i < 20; i++) g.Bus.emit('guest:paid', { x: 0, z: 0 }, 5, 'bewirtung'); assert.equal(S.res.kaffee, k, 'abgestellt wird nichts ausgeschenkt');
  // Kasse: Was am Tisch eines Gasthauses über die Budel geht, steht bei diesem Haus – ohne Haus unter „Sonstiges“; zusammen die Kasse der Alm
  M.setHouse('kaffee', true); S.res.kaffee = 40;
  const GA = g.Sim.gaeste, inn = g.put('wirtshaus', 14, 34), i0 = GA.income().today; assert.equal(GA.sonstiges().today, i0); assert.ok(i0 > 0);
  for (let i = 0; i < 19; i++) g.Bus.emit('guest:paid', { x: 0, z: 0, inn: inn.id }, 5, 'bewirtung');
  assert.ok(GA.income(inn).today > 0, 'Kaffee am Tisch zählt zum Haus'); assert.equal(GA.sonstiges().today, i0); assert.equal(GA.income(inn).today + i0, GA.income().today);
  M.setHouse('kaffee', true); M.trigger('zollgast');
  if (M.status().zollgast) { const v2 = M.suspicion(); for (let i = 0; i < 20; i++) g.Bus.emit('guest:paid', { x: 0, z: 0 }, 5, 'bewirtung'); assert.ok(M.suspicion() > v2 + 4, 'ein Zöllner als Gast sieht hin'); }
  g.restoreRandom();
});

test('Abbruch eines Gangs: Träger kehren um, das Geld kommt zurück', () => {
  const g = grenzalm(15), { M } = g, S = g.S(), t0 = S.res.taler;
  const p = M.plan({ pfad: 'w', traeger: 1, ware: { salz: 3 }, um: 23 }); assert.ok(p.ok); assert.equal(p.run.st, 'geplant');
  assert.equal(M.abort(p.run.id), true); assert.equal(M.runs().length, 0); assert.equal(S.res.taler, t0);
  const r = gang(g, { ware: { kaffee: 6 } }, 'hin'); assert.ok(S.res.taler < t0);
  g.run(5); assert.equal(M.abort(r.id), true); assert.equal(S.res.taler, t0); assert.equal(r.st, 'her');
  assert.ok(until(g, 600, () => !M.runs().length) >= 0);
  assert.equal(S.res.kaffee, 0); assert.ok(S.agents.every(a => !a.duty || a.duty.k !== 'schwarz'));
  assert.equal(M.abort(999), false);
  g.restoreRandom();
});

test('Tod oder Ausfall unterwegs räumt auf', () => {
  const g = grenzalm(16), { M } = g, S = g.S();
  const r = gang(g, { ware: { kaffee: 10 } }, 'her');
  const [a, b] = r.m.map(m => g.Sim.getA(m.a));
  g.Sim.kampf.hurtAgent(a, 500, 'wolf');
  assert.ok(!S.agents.includes(a));
  g.Sim.X.endDuty(b, 'krank'); b.duty = null;   // ein anderes Modul nimmt den zweiten aus dem Gang
  assert.equal(b.carry, null);
  g.run(2);
  assert.equal(M.runs().length, 0, 'der Gang ist beendet'); assert.equal(M.log()[0].aus, 'verloren'); assert.equal(S.res.kaffee, 0);
  g.run(60);
  // Träger, der drüben ist, wird herausgerissen: taucht am Übergang wieder auf
  const r2 = gang(g, { traeger: 1, ware: { salz: 2 } }, 'drueben'), c = g.Sim.getA(r2.m[0].a);
  assert.equal(c.asleep, true); g.Sim.X.endDuty(c, 'test'); assert.equal(c.asleep, false); g.run(2); assert.equal(M.runs().length, 0);
  g.restoreRandom();
});

test('Speichern und Laden mitten im Gang und während einer Razzia', () => {
  const g = grenzalm(17), { M } = g;
  gang(g, { ware: { kaffee: 6, saccharin: 6 } }, 'hin'); g.run(6);
  g.Sim.load(g.Sim.serialize());
  assert.ok(M.active()); assert.equal(M.runs().length, 1); assert.ok(g.RES_ORDER.includes('kaffee'));
  assert.ok(until(g, 600, () => M.runs()[0] && M.runs()[0].st === 'drueben') >= 0);
  g.Sim.load(g.Sim.serialize());
  assert.ok(until(g, 900, () => !M.runs().length) >= 0, 'der Gang kommt auch nach dem Laden an');
  assert.equal(g.S().res.kaffee, 6); assert.equal(g.S().res.saccharin, 6);
  assert.ok(g.S().agents.every(a => !a.duty && !a.asleep));
  g.S().res.salz = 4; M.raid({ warn: 0 }); g.run(40);
  assert.ok(g.S().zoll.length > 0);
  const json = g.Sim.serialize(); JSON.parse(json); g.Sim.load(json);
  let ende = null; g.Bus.on('schmuggel:raidEnd', (rz, f) => { ende = f; });
  assert.ok(until(g, 900, () => ende !== null) >= 0, 'die Razzia läuft nach dem Laden weiter'); assert.equal(ende, true);
  // ausgeschaltet gespeichert → ausgeschaltet geladen
  M.enable(false); assert.equal(g.S().zoll.length, 0); g.Sim.load(g.Sim.serialize()); assert.equal(M.active(), false); assert.ok(!g.RES_ORDER.includes('kaffee'));
  g.restoreRandom();
});

test('alte Spielstände laden ohne Schmuggel', () => {
  const g = boot(start(), 18);
  g.Sim.load(JSON.parse(readFileSync(new URL('./fixtures/stand-v1.json', import.meta.url), 'utf8')).sim);
  assert.equal(g.S().schmuggel.on, false); assert.deepEqual(g.S().zoll, []); assert.equal(g.Sim.schmuggel.active(), false);
  g.run(60);
  assert.equal(g.Sim.schmuggel.enable(true, { quiet: true }), true); assert.ok(g.Sim.schmuggel.paths().length >= 2);
  g.restoreRandom();
});

test('Verstecke: Felsnische am Steig als Etappe, Almkreuz, Abriss', () => {
  const g = grenzalm(19), { M } = g, S = g.S();
  const n = M.dig('w'); assert.ok(n && n.type === 'versteck_nische'); assert.equal(M.dig('w'), null, 'nur eine Nische je Steig');
  assert.ok(until(g, 60, () => n.prog >= 1) >= 0);
  assert.equal(M.stash(n.id).fern, true); assert.equal(M.hide(n.id, 'salz', 1), 0, 'ein Depot am Steig füllen nur die Träger');
  gang(g, { ware: { kaffee: 10 }, ziel: n.id });
  assert.ok(until(g, 900, () => !M.runs().length) >= 0);
  assert.equal(S.res.kaffee, 0); assert.equal(M.stash(n.id).ware.kaffee, 10, 'die Ware liegt im Depot');
  S.res.kaffee = 0; assert.equal(Object.keys(M.raid({ sofort: true }).fund).length, 0, 'die Razzia auf der Alm findet das Depot am Steig nicht');
  const r = M.fetch(n.id, { traeger: 2 }); assert.ok(r);
  assert.ok(until(g, 900, () => !M.runs().length) >= 0);
  assert.equal(S.res.kaffee, 10); assert.equal(M.stash(n.id).used, 0);
  const k = g.put('versteck_kreuz', -30, -10); S.res.tabak = 12;
  assert.equal(M.hide(k.id, 'tabak', 99), 8, 'das Kreuz fasst wenig'); assert.equal(M.take(k.id, 'tabak', 3), 3);
  g.Sim.demolish(k.id); assert.equal(S.res.tabak, 12, 'beim Abriss kommt die Ware zurück in den Vorrat');
  assert.equal(M.stashes().length, 1);
  g.restoreRandom();
});

test('Lockvogel und Lärm lenken die Streife ab', () => {
  const g = grenzalm(20), { M } = g, S = g.S();
  const r = M.decoy('o'); assert.ok(r && r.art === 'lock');
  assert.ok(until(g, 600, () => r.st === 'warten') >= 0);
  const e = g.M.member(r.m[0]), z = streifeBei(g, e.x + 8, e.z, -Math.PI / 2);
  assert.ok(until(g, 30, () => z[0].st === 'kontrolle') >= 0, 'die Streife filzt den Lockvogel');
  assert.equal(S.foes.length, 0);
  assert.ok(until(g, 900, () => !M.runs().length) >= 0); assert.equal(g.Sim.stat('schmuggel.erwischt'), 0);
  const z2 = streifeBei(g, -60, -40, 0); z2[0].st = 'geh';
  assert.equal(M.distract('fest'), true); assert.equal(z2[0].st, 'neugier'); assert.equal(M.distract('fest'), false, 'nicht gleich noch einmal');
  g.restoreRandom();
});

test('Ausguck verrät die Runden; die Bande: Helfer, Konkurrenz, Verräter, doppeltes Spiel', () => {
  const g = grenzalm(21), { M } = g, S = g.S();
  assert.equal(M.patrols().known, false); assert.equal(M.patrols().dienste[0].um, null);
  const a = M.watch(); assert.ok(a);
  assert.ok(until(g, 900, () => M.patrols().known) >= 0);
  const d = M.patrols().dienste.find(q => q.fest); assert.ok(typeof d.um === 'number' && Object.keys(d.eta).length >= 2);
  S.schmuggel.ruf = 50; assert.equal(M.trigger('helfer'), true); assert.ok(M.status().helfer >= 1);
  const r = gang(g, { traeger: 1, helfer: 1, ware: { kaffee: 12 } }); assert.equal(r.m.length, 2); assert.equal(r.m.filter(m => !m.a).length, 1);
  const t0 = S.res.taler; assert.ok(until(g, 900, () => !M.runs().length) >= 0); assert.equal(S.res.kaffee, 12); assert.ok(S.res.taler < t0, 'der Helfer bekommt seinen Anteil');
  assert.equal(M.trigger('konkurrenz'), true); assert.equal(M.rival('partner'), true); assert.equal(M.status().bande.st, 'partner');
  assert.equal(M.trigger('verraeter'), true); assert.equal(M.status().verrat, true); assert.equal(M.dismissHelpers(), true); assert.equal(M.status().verrat, false);
  assert.equal(M.informant(), false, 'erst wenn die Zollwache zuhört'); M.addSuspicion(60, 'test'); const v = M.suspicion();
  assert.equal(M.informant(), true); assert.ok(M.suspicion() < v - 10); assert.equal(M.informant(), false, 'nicht jeden Tag');
  g.restoreRandom();
});

// ------------------------------ der bewaffnete Weg ------------------------------
function wehralm(seed, n = 2) {
  const g = grenzalm(seed, { res: { taler: 600, bretter: 120, proviant: 600, gewehr: 6, munition: 200 } }), S = g.S();
  g.put('waffenkammer', -14, 14);
  g.wehr = knechte(g).slice(0, n); for (const a of g.wehr) g.Sim.kampf.muster(a.id);
  assert.ok(g.wehr.every(a => a.duty.arm === 'gewehr'));
  return g;
}
const stelle = (list, x, z) => list.forEach((a, i) => { a.x = x + i * 1.6; a.z = z - i; if (a.duty) { a.duty.x = a.x; a.duty.z = a.z; a.duty.cd = 0; a.duty.path = null; } });
const waldplatz = g => { for (let i = 0; i < 6000; i++) { const x = -92 + Math.random() * 60, z = -40 + Math.random() * 70; if (g.Sim.X.forestAt(x, z) > 0.9 && !g.Sim.X.blocked(x, z) && !g.Sim.X.blocked(x + 9, z)) return [x, z]; } throw new Error('kein Wald'); };

test('eine friedliche Streife bleibt friedlich – auch neben bewaffneten Wehrleuten', () => {
  const g = wehralm(30), { M } = g, S = g.S();
  S.frozenClock = false; S.clock = 9;
  const z = streifeBei(g, 4, 30, Math.PI); z[0].st = 'geh';
  stelle(g.wehr, 6, 22);
  let shots = 0; g.Bus.on('kampf:shot', () => shots++);
  assert.ok(until(g, 1500, () => !S.zoll.length) >= 0, 'die Streife geht ihre Runde und kehrt zum Posten zurück');
  assert.equal(S.foes.length, 0); assert.equal(shots, 0); assert.equal(M.blood(), 0); assert.equal(M.military().st, 'ruhe');
  assert.ok(g.wehr.every(a => S.agents.includes(a) && a.hp === undefined));
  g.restoreRandom();
});

test('Angriffsbefehl macht die Streife zum Gegner – ohne doppeltes Dasein; erste Folge: Warnung vor dem Militär', () => {
  const g = wehralm(31), { M } = g, S = g.S();
  const z = streifeBei(g, 4, 40, Math.PI), n = z.length, v0 = M.suspicion(); stelle(g.wehr, 4, 6);
  const ev = []; g.Bus.on('schmuggel:militaer', p => ev.push(p));
  const foes = M.attack(z[0].id, g.wehr.map(a => a.id));
  assert.equal(foes.length, n); assert.ok(foes.every(f => f.kind === 'zoellner' && S.foes.includes(f) && f.gun));
  assert.ok(!S.zoll.some(q => z.includes(q)), 'in S.zoll gibt es sie nicht mehr');
  assert.ok(g.wehr.every(a => a.duty.mode === 'attack'));
  assert.ok(M.suspicion() >= v0 + 25, 'ein Gefecht hebt den Verdacht stark'); assert.ok(M.blood() >= 1);
  assert.deepEqual(ev, ['warnung']); assert.equal(M.military().st, 'frist'); assert.equal(g.Sim.stat('schmuggel.gefechte'), 1);
  assert.deepEqual(M.attack(z[0].id), [], 'ein zweiter Befehl auf dieselbe Streife geht ins Leere');
  g.restoreRandom();
});

test('Dienstkarabiner: überlegen und nie leer – Zöllner schießen weiter, wenn den Wehrleuten die Munition ausgeht', () => {
  const g = wehralm(32), { M } = g, S = g.S(), W = g.BALANCE.kampf.weapons;
  for (const k of ['dmg', 'range']) { assert.ok(W.karabiner[k] > W.gewehr[k]); assert.ok(W.karabiner_m[k] > W.karabiner[k], 'Soldaten noch eine Stufe besser'); }
  assert.ok(W.karabiner.cd < W.gewehr.cd && W.karabiner_m.cd < W.karabiner.cd); assert.ok(W.karabiner.free && W.karabiner_m.free);
  assert.equal(g.BALANCE.kampf.foes.zoellner.gun, W.karabiner); assert.equal(g.BALANCE.kampf.foes.soldat.gun, W.karabiner_m);
  S.res.munition = 0; S.schmuggel.verst = 0;
  const z = streifeBei(g, 4, 34, Math.PI); stelle(g.wehr, 4, 6);
  let foeShots = 0, ownShots = 0, beute = false; g.Bus.on('foe:dead', () => { beute = true; });   // erst ein Gefallener bringt Patronen
  g.Bus.on('kampf:shot', from => { if (from.kind === 'zoellner') foeShots++; else if (!beute) ownShots++; });
  M.attack(z[0].id, g.wehr.map(a => a.id)); g.run(25, () => { S.schmuggel.verst = 0; });
  assert.equal(ownShots, 0, 'ohne Munition fällt kein Schuss der Alm'); assert.ok(foeShots >= 2, `die Zöllner feuern weiter (${foeShots} Schüsse)`);
  if (!beute) assert.equal(S.res.munition, 0);
  g.restoreRandom();
});

test('offenes Gelände: gleich viele Wehrleute unterliegen – aus dem Hinterhalt im Wald können sie gewinnen', () => {
  const kampf = (seed, hinterhalt) => {
    const g = wehralm(seed), { M } = g, S = g.S(); M.addSuspicion(30, 'test');   // Stufe 1: Die Streife geht zu zweit
    let wx = 5, wz = 2, zx = 5, zz = 40;
    if (hinterhalt) { const p = waldplatz(g); wx = p[0]; wz = p[1]; zx = wx + 9; zz = wz; }
    const z = streifeBei(g, zx, zz, 0); stelle(g.wehr, wx, wz);
    const foes = M.attack(z[0].id, g.wehr.map(a => a.id));
    assert.equal(foes.length, g.wehr.length, 'gleiche Zahl');
    g.run(150, () => { S.schmuggel.verst = 0; return !S.foes.some(f => !f.dead && f.state !== 'flee') || !g.wehr.some(a => S.agents.includes(a)); });
    const win = !S.foes.some(f => !f.dead && f.state !== 'flee') && g.wehr.some(a => S.agents.includes(a));
    g.restoreRandom(); return win;
  };
  let offen = 0, wald = 0; const N = 8;
  for (let s = 40; s < 40 + N; s++) { if (kampf(s, false)) offen++; if (kampf(s, true)) wald++; }
  assert.ok(offen <= 2, `im offenen Feld gewinnen die Wehrleute kaum (${offen} von ${N})`);
  assert.ok(wald >= N - 2, `aus dem Hinterhalt meist (${wald} von ${N})`);
});

test('Bedeckung „durchbrechen“ kämpft sich mit der Ware durch; „schleichen“ wirft ab', () => {
  const g = grenzalm(50, { res: { taler: 600, bretter: 120, proviant: 600, gewehr: 6, munition: 200 } }), { M } = g, S = g.S();
  g.put('waffenkammer', -14, 14); S.schmuggel.verst = 0;
  const r = gang(g, { traeger: 1, ware: { kaffee: 6 }, bedeckung: 3, modus: 'durchbrechen' });
  assert.equal(r.bed.length, 3); assert.ok(r.bed.every(id => g.Sim.kampf.isWehr(g.Sim.getA(id))));
  assert.ok(until(g, 600, () => r.st === 'her') >= 0);
  const tr = g.Sim.getA(r.m[0].a), bed = r.bed.map(id => g.Sim.getA(id));
  stelle(bed, tr.x + 2, tr.z + 2);
  const p = vorTraeger(g, r, 12), z = streifeBei(g, p[0], p[1], p[2]).slice(0, 1); S.zoll.length = 0; S.zoll.push(z[0]);   // eine einzelne Streife
  let drop = 0; g.Bus.on('schmuggel:drop', () => drop++);
  assert.ok(until(g, 60, () => S.foes.length > 0) >= 0, 'die Begegnung wird zum Gefecht');
  assert.equal(S.zoll.length, 0); assert.equal(drop, 0, 'die Ware bleibt auf der Kraxe');
  until(g, 900, () => { S.schmuggel.verst = 0; return !M.runs().length; });
  assert.equal(M.runs().length, 0);
  if (S.agents.includes(tr)) assert.equal(S.res.kaffee, 6, 'der Träger bringt die Ware heim');
  assert.ok(M.blood() >= 1); assert.ok(S.agents.filter(a => g.Sim.kampf.isWehr(a)).length === 0 || S.foes.length > 0, 'nach dem Gang ist die Bedeckung entlassen');
  g.restoreRandom();
});

test('Eskalation: erster Angriff → Warnung → Soldatentrupp nach der Frist; Stärke wächst mit dem Blutzoll', () => {
  const g = wehralm(60), { M } = g, S = g.S(), C = g.BALANCE.schmuggel;
  const n1 = (S.schmuggel.blut = 1, M.military().n), n2 = (S.schmuggel.blut = 12, M.military().n), n3 = (S.schmuggel.blut = 20, M.military().n);
  assert.ok(n1 < n2 && n2 < n3, `Truppstärke ${n1} < ${n2} < ${n3}`); S.schmuggel.blut = 0;
  const z = streifeBei(g, 60, 60, 0); const ev = []; g.Bus.on('schmuggel:militaer', p => ev.push(p));
  const foes = M.attack(z[0].id, []); S.schmuggel.verst = 0;
  for (const f of foes) g.Sim.kampf.hurtFoe(f, 999, g.wehr[0]);
  g.run(1); assert.equal(g.Sim.stat('kampf.zoellner'), foes.length); assert.ok(M.blood() >= 1 + foes.length * C.blut.tot, 'Gefallene zählen schwer');
  assert.ok(S.res.munition > 200, 'erbeutete Munition geht in den Vorrat');
  assert.equal(M.military().st, 'frist'); assert.equal(S.foes.filter(f => f.kind === 'soldat').length, 0);
  for (const a of g.wehr) g.Sim.kampf.dismiss(a.id);
  S.frozenClock = false;
  g.run(C.mil.frist * 0.5); assert.equal(M.military().st, 'frist', 'innerhalb der Frist kommt niemand');
  assert.ok(until(g, C.mil.frist, () => ev.includes('trommel')) >= 0, 'Trommeln als Vorwarnung');
  assert.ok(until(g, C.mil.trommel + 5, () => S.foes.some(f => f.kind === 'soldat')) >= 0, 'dann steigen die Soldaten herauf');
  const sold = S.foes.filter(f => f.kind === 'soldat'); assert.ok(sold.length >= C.mil.stufen[0].n, `${sold.length} Soldaten`);
  assert.ok(sold.every(f => f.gun && f.max > foes[0].max), 'härter als Zöllner');
  // Stillhalten: Sie durchkämmen die Alm und rücken ab, der Blutzoll sinkt
  S.res.salz = 5; const b0 = M.blood();
  assert.ok(until(g, 1500, () => ev.includes('stillgehalten') || ev.includes('abgezogen') || ev.includes('abgewehrt')) >= 0, 'der Trupp rückt wieder ab');
  assert.ok(ev.includes('stillgehalten')); assert.ok(M.blood() < b0 * 0.6); assert.equal(S.res.salz, 0, 'offene Ware nehmen sie mit');
  assert.equal(M.military().stufe, 0);
  g.restoreRandom();
});

test('Sühnegeld und Ausliefern senken den Blutzoll – ist er bereinigt, bleibt das Militär im Tal', () => {
  const g = wehralm(61), { M } = g, S = g.S(), C = g.BALANCE.schmuggel;
  const z = streifeBei(g, 60, 60, 0); M.attack(z[0].id, []); S.schmuggel.verst = 0; S.schmuggel.blut = 8;
  for (const f of S.foes.slice()) f.gone = true; g.run(1);
  for (const a of g.wehr) g.Sim.kampf.dismiss(a.id);
  const a = knechte(g).find(q => q.job), job = a.job;
  assert.equal(M.surrender(a.id), true); assert.equal(M.blood(), 8 - C.mil.ausliefern); assert.equal(a.duty.role, 'arrest'); assert.equal(a.job, job);
  const t0 = S.res.taler, paid = M.atone(); assert.ok(paid > 0); assert.equal(S.res.taler, t0 - paid); assert.equal(M.blood(), 0);
  assert.equal(M.atone(), 0);
  const ev = []; g.Bus.on('schmuggel:militaer', p => ev.push(p));
  S.frozenClock = false; g.run(C.mil.frist + C.mil.trommel + 60);
  assert.deepEqual(ev, ['abgesagt']); assert.equal(S.foes.filter(f => f.kind === 'soldat').length, 0); assert.equal(M.military().st, 'ruhe');
  g.restoreRandom();
});

test('abgewehrter Trupp: Ruhe und freie Pfade – danach kommt die nächste, größere Stufe', () => {
  const g = wehralm(62), { M } = g, S = g.S(), C = g.BALANCE.schmuggel;
  S.schmuggel.blut = 2; assert.equal(M.trigger('militaer'), true); g.run(1);
  const sold = S.foes.filter(f => f.kind === 'soldat'), n0 = sold.length; assert.ok(n0 >= 3);
  const ev = []; g.Bus.on('schmuggel:militaer', p => ev.push(p));
  for (const f of sold) g.Sim.kampf.hurtFoe(f, 999, g.wehr[0]);
  g.run(1);
  assert.deepEqual(ev.filter(e => e === 'abgewehrt'), ['abgewehrt']); assert.equal(g.Sim.stat('schmuggel.kommandos'), 1);
  const m = M.military(); assert.equal(m.st, 'ruhe'); assert.equal(m.stufe, 1); assert.equal(m.ruheBis, S.day + C.mil.ruhe);
  assert.equal(M.status().frei, true, 'die Grenze gehört der Bande'); assert.ok(M.risk({ pfad: 'w', nacht: false }) < 0.1);
  assert.ok(M.military().n > n0, 'der nächste Trupp wird größer');
  for (const a of g.wehr) g.Sim.kampf.dismiss(a.id);
  S.frozenClock = false; S.clock = 6;
  g.run(C.mil.ruhe * 300); assert.equal(S.foes.filter(f => f.kind === 'soldat').length, 0, 'in der Ruhezeit kommt niemand'); assert.equal(S.zoll.length, 0, 'und keine Streife geht');
  assert.ok(until(g, (C.mil.ruhe + 3) * 720 + C.mil.frist, () => S.foes.some(f => f.kind === 'soldat')) >= 0, 'dann rückt die nächste Stufe an');
  assert.ok(S.foes.filter(f => f.kind === 'soldat').length > n0);
  g.restoreRandom();
});

test('Grenzposten ausheben: Besatzung wehrt sich, danach geht tagelang keine Streife; Beschlagnahmtes liegt dort', () => {
  const g = wehralm(63), { M } = g, S = g.S();
  S.schmuggel.asservat = { tabak: 7 };
  const foes = M.stormPost(); assert.ok(foes.length >= 2); assert.deepEqual(M.stormPost(), [], 'nicht zweimal zugleich');
  S.schmuggel.verst = 0;
  for (const f of foes) g.Sim.kampf.hurtFoe(f, 999, g.wehr[0]);
  g.run(1);
  assert.equal(M.status().posten, true); assert.equal(M.border().post.aus, true); assert.equal(S.res.tabak, 7);
  S.frozenClock = false; for (const a of g.wehr) g.Sim.kampf.dismiss(a.id);
  g.run(2 * 720); assert.equal(S.zoll.length, 0, 'keine Streife, solange der Posten leer steht');
  assert.ok(M.blood() > 0);
  g.restoreRandom();
});

test('Speichern und Laden mitten im Gefecht und in der Eskalation', () => {
  const g = wehralm(64), { M } = g;
  const z = streifeBei(g, 4, 36, Math.PI); stelle(g.wehr, 4, 6);
  M.attack(z[0].id, g.wehr.map(a => a.id)); g.run(4);
  const n = g.S().foes.length, blut = M.blood(), mil = M.military().st; assert.ok(n > 0);
  const json = g.Sim.serialize(); assert.ok(!/NaN|undefined/.test(json));
  g.Sim.load(json);
  const S = g.S();
  assert.equal(S.foes.length, n); assert.ok(S.foes.every(f => f.kind === 'zoellner')); assert.equal(S.zoll.length, 0); assert.equal(M.blood(), blut); assert.equal(M.military().st, mil);
  g.run(30); assert.ok(Number.isFinite(M.suspicion()));
  S.schmuggel.blut = 3; M.trigger('militaer'); g.run(1); const k = S.foes.filter(f => f.kind === 'soldat').length; assert.ok(k > 0);
  g.Sim.load(g.Sim.serialize());
  assert.equal(g.S().foes.filter(f => f.kind === 'soldat').length, k); assert.equal(M.military().st, 'da');
  g.run(60);
  g.restoreRandom();
});

test('Soldaten funktionieren auch ohne eingeschaltetes Schmuggel-Modul (für andere Module)', () => {
  const g = boot(start(), 65), S = g.S();
  const foes = g.Sim.kampf.spawn('soldat', 3, { from: 'pfad', quiet: true });
  assert.equal(foes.length, 3); assert.ok(foes.every(f => f.gun));
  g.run(900, () => !S.foes.length);
  assert.equal(S.foes.length, 0, 'sie durchkämmen die Alm und rücken ab'); assert.equal(S.schmuggel.on, false);
  g.restoreRandom();
});

test('Soldaten erwidern das Feuer vom Wachturm: Der Turm nimmt Schaden', () => {
  const g = grenzalm(66, { res: { taler: 600, bretter: 120, proviant: 600, gewehr: 2, munition: 300 } }), S = g.S();
  const turm = g.put('wachturm', 2, 16); S.frozenClock = false; S.clock = 10;
  assert.ok(until(g, 200, () => S.agents.some(a => a.onTower)) >= 0, 'der Turm ist besetzt');
  const foes = g.Sim.kampf.spawn('soldat', 4, { x: 4, z: 40, from: 'pfad', quiet: true });
  let aufTurm = 0; g.Bus.on('kampf:shot', (from, to) => { if (from.kind === 'soldat' && to && to.x === turm.x && to.z === turm.z) aufTurm++; });
  until(g, 240, () => g.Sim.hpOf(turm) < 0.9 || !S.foes.length || !g.Sim.getB(turm.id));
  assert.ok(aufTurm > 0, 'die Soldaten schießen auf den Turm'); assert.ok(!g.Sim.getB(turm.id) || g.Sim.hpOf(turm) < 1 || foes.every(f => f.dead || f.gone), 'der Turm bekommt etwas ab – oder er war schneller');
  g.restoreRandom();
});

test('Dauerbetrieb im Endlosspiel: eine Woche mit Gängen – der Spielstand bleibt sauber', () => {
  const g = boot(start({ mode: 'endless', seasons: true }), 70), M = g.Sim.schmuggel; M.enable(true, { quiet: true }); g.put('kraxenkammer', -20, 6); M.reveal('alle');
  let S = g.S(), day = 0;
  for (let t = 0; t < 7 * 720; t += 1 / 20) {
    g.Sim.update(1 / 20); S = g.S();
    if (S.day !== day) { day = S.day; if (!M.runs().length) M.send({ pfad: day % 2 ? 'w' : 'o', traeger: 2, ware: { kaffee: 6, tabak: 6 }, um: 22.5 }); const j = g.Sim.serialize(); assert.ok(!/NaN|undefined/.test(j)); if (day % 3 === 0) g.Sim.load(j); }
    if (M.fence().da) for (const k of WAREN) M.sellFence(k, 99);
  }
  assert.ok(g.Sim.stat('schmuggel.gaenge') >= 4); assert.ok(M.suspicion() >= 0 && M.suspicion() <= 100);
  for (const k in S.res) assert.ok(Number.isFinite(S.res[k]) && S.res[k] >= 0, k);
  g.restoreRandom();
});
