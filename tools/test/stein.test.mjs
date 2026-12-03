// Stein als Rohstoff (Issue #3): Ware und Händler, Steinbruch (Standort, Ertrag, Personal, Gebäudegrenze), Reparatur ohne Stein,
// Steinmauer und Steintor (einzeln, Abschnitt, Ring, Teilausbau), Wirkung gegen Durchbruch, Feinde, Speichern/Laden – und der Alt-Stand
// tools/test/fixtures/stand-vor-stein.json (erzeugt vor der Einführung der Ware mit tools/fixture-stein.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { boot, ALM } from './harness.mjs';

const BASE = { clock: 8, weather: 'clear', res: { taler: 500, bretter: 500, proviant: 5000 },
  buildings: [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 },
    { type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'wohnhuette', x: -22, z: -22, rot: 0 }],
  agents: [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }, { name: 'Sepp', look: 'sepp', x: -1, z: 5 }], knechte: 4, ration: 1 };
const endlos = (extra, seed) => boot(Object.assign({}, BASE, { mode: 'endless', seasons: true }, extra), seed || 1);
const LANDS = [['klein', 'alm'], ['mittel', 'alm'], ['gross', 'alm'], ['mittel', 'hochgebirge'], ['gross', 'hochgebirge'], ['gross', 'bergalm']];
// alle regulären Bauplätze (mit Alm-Regeln) im Umkreis der Heimalm, nach Art des Gesteins
function plaetze(g, step = 3) {
  const by = { geroell: [], fels: [], lese: [] }, why = {};
  for (let z = -70; z <= 64; z += step) for (let x = -70; x <= 56; x += step) {
    const v = g.Sim.canPlace('steinbruch', x, z, 0);
    if (!v.ok) { why[v.why] = (why[v.why] || 0) + 1; continue; }
    const s = g.Sim.stein.site(x, z); by[s.art].push({ x, z, q: s.q, d: Math.hypot(x + 8, z + 3), note: v.note });
  }
  for (const k in by) by[k].sort((a, b) => b.q - a.q || a.d - b.d);
  return { by, why };
}
// Palisadenring ums Almhaus mit Tor nach Süden; liefert { wand: [Stücke], tor }
function ring(g, o = {}) {
  const { Sim } = g, x0 = -21, x1 = 5, z0 = -15, z1 = 9, opt = { free: true, instant: true };
  for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) Sim.kampf.buildLine('palisade', ax, az, bx, bz, opt);
  const S = g.S(), sued = S.buildings.filter(b => b.type === 'palisade' && Math.abs(b.z - Sim.X.snap(z1)) < 0.1).sort((a, b) => Math.abs(a.x + 3) - Math.abs(b.x + 3));
  const m = sued[0]; Sim.demolish(m.id);
  const tor = o.ohneTor ? null : Sim.place('tor', m.x, m.z, 0, opt);
  g.run(1);
  return { wand: S.buildings.filter(b => b.type === 'palisade'), tor, sued: sued.slice(1) };
}
const steinAn = g => { const S = g.S(); if (!S.unlocked.includes('steinbruch')) S.unlocked.push('steinbruch'); };
const mauern = (g, l) => { for (const b of l) b.lvl = 1; g.Bus.emit('building:upgraded', l[0]); };   // Stücke sofort aus Stein (ohne Umbauzeit)
const heim = g => g.Sim.almen.list().find(a => a.home);

// ------------------------------------------------------------------ Ware, Händler
test('Stein: Ware ohne Verkaufspreis – der Händler verkauft sie, nimmt sie aber nicht; sie verdirbt nicht und wird nicht gestohlen', () => {
  const g = endlos(), S = g.S(), { Sim, RES, RES_ORDER, BALANCE } = g;
  assert.ok(RES.stein && RES_ORDER.includes('stein')); assert.equal(S.res.stein, 0);
  assert.ok(BALANCE.buy.stein > BALANCE.buy.bretter, 'Stein ist beim Händler teurer als Bretter');
  assert.equal(BALANCE.prices.stein, undefined, 'kein Verkaufspreis'); assert.ok(!RES.stein.perish, 'verdirbt nicht');
  assert.equal(RES.stein.repair, false);
  S.clock = 9; Sim.spawnTrader(); assert.ok(g.run(300, () => S.trader && S.trader.state === 'waiting') >= 0);
  const t0 = S.res.taler; assert.equal(Sim.buy('stein', 5), 5); assert.equal(S.res.stein, 5); assert.equal(S.res.taler, t0 - 5 * Sim.buyPrice('stein'));
  assert.equal(Sim.sell('stein', 5), 0, 'der Händler nimmt keinen Stein zurück'); assert.equal(S.res.stein, 5);
  // Diebe und Söldner nehmen nur, was einen Verkaufspreis hat
  S.res.stein = 50; for (const k in BALANCE.prices) S.res[k] = 0; S.res.taler = 0;
  const f = Sim.kampf.spawn('dieb', 1, { x: 0, z: 12, goal: 'loot', quiet: true })[0];
  g.run(120, () => !S.foes.length); assert.equal(S.res.stein, 50, 'Stein bleibt liegen'); assert.ok(f);
  assert.ok(RES.stein.when(S), 'im Endlosspiel steht Stein im Vorrats- und Handelsfenster');
});

// ------------------------------------------------------------------ Standort
test('Steinbruch: auf jeder Landschaft gibt es im Einzugsgebiet der Heimalm brauchbare Plätze – mit Begründung, wo nicht', () => {
  for (const [size, land] of LANDS) {
    const g = endlos({ map: { size, land } }), { by, why } = plaetze(g), txt = `${land}/${size}`;
    const n = by.geroell.length + by.fels.length + by.lese.length;
    assert.ok(n >= 100, `${txt}: ${n} Plätze`);
    assert.ok(by.fels.length >= 20, `${txt}: Plätze an Felsblöcken (${by.fels.length})`);
    if (land === 'alm') {
      assert.ok(by.lese.length >= 100, `${txt}: frei platzierbar (Lesesteine)`); assert.equal(by.geroell.length, 0);
      assert.match(by.lese[0].note, /Lesesteine/); assert.ok(by.lese[0].q < by.fels[0].q, 'an Felsblöcken etwas besser');
      assert.ok(!Object.keys(why).some(w => /Gestein/.test(w)), 'auf der Alm scheitert der Bruch nie am Gestein');
    } else {
      assert.equal(by.lese.length, 0, `${txt}: keine Lesesteine`);
      assert.ok(Object.keys(why).some(w => /Kein Gestein in der Nähe/.test(w)), `${txt}: ohne Fels kein Bauplatz – mit Begründung`);
    }
    if (land === 'hochgebirge') {
      assert.ok(by.geroell.length >= 50, `${txt}: Plätze am Geröllfeld (${by.geroell.length})`);
      assert.match(by.geroell[0].note, /Geröllfeld/); assert.ok(by.geroell[0].q > by.fels[0].q);
      assert.ok(Object.keys(why).some(w => /hält kein Fundament/.test(w)), 'mitten im Geröll steht auch der Steinbruch nicht');
    }
    assert.ok(by.fels[0].note && /Fels/.test(by.fels[0].note), 'die Vorschau nennt den Ertrag');
    g.restoreRandom();
  }
});

test('Steinbruch: zwei Brüche brauchen Abstand; als Außenposten darf er außerhalb des Einzugsgebiets stehen und gehört zur nächsten Alm', () => {
  const g = endlos(), S = g.S(), { Sim, BALANCE } = g;
  const p = plaetze(g).by.fels[0], a = Sim.place('steinbruch', p.x, p.z, 0); assert.ok(a);
  assert.match(Sim.canPlace('steinbruch', p.x + 12, p.z, 0).why, /nächsten Steinbruch/);
  // weit draußen am Westufer: Wohnhütte verboten, Steinbruch erlaubt
  let far = null;
  for (let r = BALANCE.alm.radius + 6; r < 95 && !far; r += 3) for (let w = 0; w < 6.28 && !far; w += 0.2) {
    const x = -8 + Math.cos(w) * r, z = -3 + Math.sin(w) * r;
    if (g.Terrain.region(x, z) === 'west' && Sim.canPlace('steinbruch', x, z, 0).ok && Sim.canPlace('wohnhuette', x, z, 0, { ignoreAlm: true }).ok) far = [x, z];
  }
  assert.ok(far, 'Platz außerhalb des Einzugsgebiets');
  assert.match(Sim.canPlace('wohnhuette', far[0], far[1], 0).why, /Zu weit weg/);
  const b = Sim.place('steinbruch', far[0], far[1], 0); assert.ok(b);
  assert.equal(b.alm, heim(g).id, 'gehört zur Heimalm'); assert.equal(heim(g).small, 2);
  // jenseits des Bachs ohne Brücke bleibt es verboten
  assert.match(Sim.canPlace('steinbruch', g.Terrain.streamX(0) + 25, 0, 0).why, /Brücke/);
});

test('Bergalm: am Geröll des Hochlegers ist der Bruch ergiebig – aber erst, wenn der Hochleger erschlossen ist', () => {
  const g = endlos({ map: { size: 'gross', land: 'bergalm' } }), { Sim, Terrain } = g;
  let p = null, why = '';
  for (let z = -90; z > -200 && !p; z -= 3) for (let x = -80; x <= 80 && !p; x += 3) {
    if (Terrain.region(x, z) !== 'hoch' || Sim.stein.site(x, z).art !== 'geroell') continue;
    const v = Sim.canPlace('steinbruch', x, z, 0, { ignoreAlm: true }); if (v.ok) { p = [x, z]; why = Sim.canPlace('steinbruch', x, z, 0).why; }
  }
  assert.ok(p, 'Platz am Geröll des Hochlegers'); assert.ok(Sim.stein.site(p[0], p[1]).q >= 0.75);
  assert.ok(why && !/Gestein/.test(why), 'gesperrt ist er wegen der Erschließung, nicht wegen des Gesteins: ' + why);
});

// ------------------------------------------------------------------ Ertrag
test('Steinbruch: Ertrag je Landschaft und Jahreszeit – Geröll vor Fels vor Lesesteinen, im Winter deutlich weniger, nie ein Geldbringer', () => {
  const tag = (size, land, art) => {
    const g0 = endlos({ map: { size, land } }), p = plaetze(g0).by[art][0]; g0.restoreRandom();
    const out = {};
    for (const seas of ['sommer', 'winter']) {
      const g = endlos({ map: { size, land } }, 3), S = g.S();
      const b = g.Sim.place('steinbruch', p.x, p.z, 0, { free: true, instant: true }); g.Sim.setStaff(b.id, 2);
      S.season = seas; S.seasonDay = 0; g.run(10); const d0 = S.day, s0 = S.res.stein; let t = 0;
      while ((S.day === d0 || S.clock < 8) && t < 3000) { g.Sim.update(1 / 30); t += 1 / 30; S.season = seas; S.res.bretter = 500; }
      out[seas] = S.res.stein - s0; g.restoreRandom();
    }
    return out;
  };
  const alm = { fels: tag('klein', 'alm', 'fels'), lese: tag('klein', 'alm', 'lese') }, hg = { geroell: tag('mittel', 'hochgebirge', 'geroell'), fels: tag('mittel', 'hochgebirge', 'fels') }, ba = { fels: tag('gross', 'bergalm', 'fels') };
  const txt = JSON.stringify({ alm, hg, ba });
  // zwei Steinbrecher, ein Tag
  assert.ok(hg.geroell.sommer > hg.fels.sommer && hg.fels.sommer > alm.lese.sommer, txt);
  assert.ok(alm.fels.sommer > alm.lese.sommer * 1.5, 'Lesesteine bringen deutlich weniger: ' + txt);
  assert.ok(alm.lese.sommer >= 5 && alm.lese.sommer <= 12, txt);
  assert.ok(hg.geroell.sommer >= 18 && hg.geroell.sommer <= 32, 'maßvoll: ' + txt);
  for (const o of [alm.fels, hg.geroell, hg.fels, ba.fels]) { assert.ok(o.winter > 0 && o.winter <= o.sommer * 0.6, 'Winter: langsamer – ' + txt); assert.ok(o.sommer >= 12, txt); }
  assert.ok(alm.lese.winter <= 2, 'Lesesteine ruhen im Winter: ' + txt);
});

// ------------------------------------------------------------------ Gebäudegrenze
test('Gebäudegrenze: Der Steinbruch zählt nicht mit – auf einer vollen Alm lässt er sich bauen, Zählung und Anzeige bleiben, auch nach dem Laden', () => {
  const g = endlos({ buildings: ALM.buildings }), S = g.S(), { Sim, BALANCE } = g;   // sieben Hauptgebäude
  const turm = g.put('wachturm', 5, 6);
  assert.equal(Sim.almen.kindOf('wachturm'), 'haupt'); assert.ok(turm);
  const a0 = heim(g); assert.equal(a0.main, BALANCE.alm.main); assert.equal(a0.full, true);
  const voll = Sim.canPlace('waffenkammer', -30, 2, 0); assert.equal(voll.ok, false); assert.match(voll.why, /voll \(8 von 8 Hauptgebäuden\)/);
  assert.equal(Sim.almen.kindOf('steinbruch'), 'klein');
  const p = plaetze(g).by.fels[0]; assert.ok(p, 'Platz trotz voller Alm');
  const b0 = S.res.bretter, b = Sim.place('steinbruch', p.x, p.z, 0);
  assert.ok(b, 'regulär gebaut und bezahlt'); assert.equal(S.res.bretter, b0 - g.BUILDINGS.steinbruch.cost.bretter);
  assert.ok(g.run(200, () => b.prog >= 1) >= 0);
  const a1 = heim(g);
  assert.equal(a1.main, a0.main, 'Zählung unverändert'); assert.equal(a1.mainMax, a0.mainMax); assert.equal(a1.full, true); assert.equal(a1.pastures, a0.pastures);
  assert.equal(a1.small, a0.small + 1, 'er läuft unter den Kleinbauten');
  assert.deepEqual(Sim.almen.count(a1.id), { main: 8, pastures: a0.pastures, small: a0.small + 1 });
  assert.equal(Sim.canPlace('waffenkammer', -30, 2, 0).ok, false, 'die Alm ist weiter voll');
  // ein zweiter Bruch mit Abstand geht ebenfalls – und Arbeiter bekommt er auch auf der vollen Alm
  assert.ok(g.run(60, () => Sim.crewOf(b).length === 1) >= 0, 'ein Steinbrecher tritt an');
  Sim.load(Sim.serialize());
  const a2 = heim(g);
  assert.equal(a2.main, 8); assert.equal(a2.small, a1.small); assert.equal(a2.full, true);
  assert.equal(g.S().buildings.find(q => q.type === 'steinbruch').alm, a2.id);
  assert.equal(Sim.canPlace('waffenkammer', -30, 2, 0).ok, false);
});

test('Kleinbau ohne Nebenwirkung: Abriss, Schaden, Reparatur, Brand und Personal des Steinbruchs wie bei jedem Betrieb', () => {
  const g = endlos(), S = g.S(), { Sim } = g, p = plaetze(g).by.fels[0];
  const b = Sim.place('steinbruch', p.x, p.z, 0, { free: true, instant: true });
  assert.equal(Sim.maxStaff(b), 2); assert.equal(Sim.staffOf(b), 1);
  g.run(3); assert.equal(Sim.crewOf(b).length, 1);
  Sim.damage(b.id, 0.6, 'test'); assert.equal(Sim.usable(b), false); assert.equal(Sim.crewOf(b).length, 0, 'beschädigt steht der Bruch still');
  assert.deepEqual(Object.keys(Sim.repairCost(b)), ['bretter']); assert.ok(Sim.repair(b.id)); g.run(3); assert.equal(Sim.crewOf(b).length, 1);
  assert.ok(Sim.events.ignite(b.id, 'test'), 'er kann brennen wie jede Hütte'); Sim.events.extinguish(b.id);
  const br = S.res.bretter; assert.ok(Sim.demolish(b.id)); assert.equal(S.res.bretter, br + 5, 'halbe Kosten zurück');
  assert.ok(!S.agents.some(a => a.job === b.id));
});

// ------------------------------------------------------------------ Steinbrecher
test('Steinbrecher: gehen in den Bruch, brechen, tragen den Block heim – Personal einstellbar, nachts ruht die Arbeit', () => {
  const g = endlos(), S = g.S(), { Sim } = g, p = plaetze(g).by.fels[0];
  const b = Sim.place('steinbruch', p.x, p.z, 0, { free: true, instant: true });
  g.run(2); const a = Sim.crewOf(b)[0]; assert.ok(a); assert.notEqual(a.base, 'vroni', 'Vroni bleibt am Käsekessel');
  const seen = new Set(); let carried = false;
  assert.ok(g.run(400, () => { seen.add(a.status); if (a.carry === 'stein') carried = true; return S.res.stein >= 1; }) >= 0, 'der erste Block: ' + [...seen].join(' | '));
  assert.ok(carried, 'der Block wird getragen');
  for (const s of ['Geht in den Bruch', 'Spaltet einen Felsblock', 'Trägt einen Block zum Bruch', 'Behaut den Block']) assert.ok(seen.has(s), s + ' – ' + [...seen].join(' | '));
  assert.equal(Sim.stat('produced.stein'), S.res.stein);
  assert.ok(Sim.setStaff(b.id, 2)); g.run(3); assert.equal(Sim.crewOf(b).length, 2);
  assert.ok(Sim.setStaff(b.id, 3)); assert.equal(Sim.staffOf(b), 2, 'höchstens zwei');
  Sim.setStaff(b.id, 0); g.run(2); assert.equal(Sim.crewOf(b).length, 0); const s0 = S.res.stein; g.run(120); assert.equal(S.res.stein, s0, 'ohne Leute kein Stein');
  Sim.setStaff(b.id, 2); g.run(3);
  S.clock = 21.7; assert.ok(g.run(120, () => Sim.crewOf(b).every(q => q.asleep)) >= 0, 'Nachtruhe: alle schlafen');
  S.clock = 23; const n0 = S.res.stein; g.run(30); assert.ok(Sim.isNight()); assert.equal(S.res.stein, n0, 'nachts wird nicht gebrochen'); assert.ok(Sim.crewOf(b).every(q => q.asleep));
});

// ------------------------------------------------------------------ Kosten und Reparatur
test('Stein kostet nur Gemauertes: Steinmauer, Steintor, Steinbrücke und gemauerter Wachturm (#9) – keine Stufe wurde umsortiert', () => {
  const g = endlos(), B = g.BUILDINGS, mit = [];
  for (const t in B) {
    if (B[t].cost && 'stein' in B[t].cost) mit.push(t);
    (B[t].levels || []).forEach((l, i) => { if (l.cost && 'stein' in l.cost) mit.push(t + ':' + (i + 1)); });
  }
  assert.deepEqual(mit.sort(), ['bruecke:1', 'palisade:1', 'tor:1', 'wachturm:2']);
  assert.deepEqual(B.bruecke.cost, { bretter: 10 }); assert.deepEqual(B.bruecke.levels.map(l => [l.name, l.cost]), [['Steinbrücke', { bretter: 12, stein: 20 }]]);
  assert.deepEqual(B.wachturm.levels.map(l => [l.name, l.cost]), [['Hoher Wachturm', { bretter: 14, taler: 15 }], ['Gemauerter Wachturm', { bretter: 18, stein: 24 }]]);
  assert.deepEqual(B.almhaus.levels.map(l => l.cost), [{ bretter: 18, taler: 30 }, { bretter: 30, taler: 80 }]);
  assert.deepEqual(B.kapelle.levels.map(l => l.cost), [{ bretter: 30, taler: 80 }]);
  assert.deepEqual([B.kaesekeller.cost, B.kaesekeller.levels[0].cost], [{ bretter: 10 }, { bretter: 14, taler: 25 }]);
  assert.deepEqual([B.palisade.cost, B.tor.cost, B.lawinenverbau.cost], [{ bretter: 1 }, { bretter: 5 }, { bretter: 8 }]);
  assert.deepEqual([B.speicher.cost, B.speicher.levels[0].cost], [B.speicher.cost, { bretter: 16, taler: 20 }]); assert.ok(!('stein' in B.speicher.cost));
  assert.equal(B.steinbruch.cost.stein, undefined, 'der erste Steinbruch braucht keinen Stein');
});

test('Reparatur kostet nie Stein: jedes Gebäude auf jeder Stufe, auch Steinmauer und Steintor – und für alles Bisherige gilt die alte Rechnung', () => {
  const g = endlos(), S = g.S(), { Sim, BUILDINGS } = g;
  for (const t in BUILDINGS) {
    const d = BUILDINGS[t]; if (!d.cost && !d.fixed) continue;
    for (let lvl = 0; lvl <= (d.levels || []).length; lvl++) for (const hp of [0.9, 0.5, 0.05]) {
      const b = { id: -1, type: t, x: 0, z: 0, rot: 0, prog: 1, lvl, hp }, c = Sim.repairCost(b), w = Sim.worth(b), alt = {};
      assert.ok(!('stein' in c), `${t} Stufe ${lvl}`); assert.ok(Object.keys(c).length >= 1, `${t}: Reparatur kostet etwas`);
      for (const k in w) if (k !== 'stein') alt[k] = Math.max(1, Math.ceil(w[k] * (1 - hp) * 0.6));
      assert.deepEqual(c, alt, `${t} Stufe ${lvl}: Rechnung wie bisher (ohne den Stein)`);
    }
  }
  // Steinmauer und Steintor: schwer beschädigt, kein Stein im Lager – trotzdem reparierbar
  steinAn(g); const r = ring(g); mauern(g, r.wand.concat(r.tor));
  S.res.stein = 0; const w = r.wand[3];
  for (const b of [w, r.tor]) {
    Sim.damage(b.id, 5, 'test'); assert.ok(Sim.hpOf(b) < 0.3 && Sim.hpOf(b) > 0, 'Stein hält viel aus: ' + Sim.hpOf(b));
    const c = Sim.repairCost(b), br = S.res.bretter; assert.deepEqual(Object.keys(c), ['bretter']);
    assert.ok(Sim.repair(b.id)); assert.equal(Sim.hpOf(b), 1); assert.equal(S.res.bretter, br - c.bretter); assert.equal(S.res.stein, 0); assert.equal(b.lvl, 1, 'bleibt aus Stein');
  }
  // eine erfundene Ware mit repair: false und ein Bau, der nur sie kostet: Reparatur kostet dann ein Brett (keine Sackgasse, nie umsonst)
  BUILDINGS.testbau = { name: 'Testbau', size: [3, 3], h: 2, cost: { stein: 6 }, buildTime: 1 };
  assert.deepEqual(Sim.repairCost({ type: 'testbau', prog: 1, hp: 0.4 }), { bretter: 1 });
  delete BUILDINGS.testbau;
});

// ------------------------------------------------------------------ Steinmauer
test('Steinmauer: ein einzelnes Wandstück wird ausgebaut – der Typ bleibt Palisade, es hält ein Vielfaches aus', () => {
  const g = endlos(), S = g.S(), { Sim, BUILDINGS, BALANCE } = g, r = ring(g), w = r.wand[4], lv = BUILDINGS.palisade.levels[0];
  assert.equal(Sim.nextLevel(w).name, 'Steinmauer');
  S.res.stein = 1; assert.equal(Sim.upgrade(w.id), false, 'ohne genug Stein kein Ausbau');
  S.res.stein = 10; const br = S.res.bretter; assert.ok(Sim.upgrade(w.id));
  assert.equal(S.res.stein, 10 - lv.cost.stein); assert.equal(S.res.bretter, br - lv.cost.bretter);
  assert.equal(Sim.stein.stone(w), false); g.run(lv.time + 0.5);
  assert.equal(w.lvl, 1); assert.equal(w.type, 'palisade'); assert.ok(Sim.stein.stone(w)); assert.equal(Sim.prop(w, 'name'), 'Steinmauer');
  assert.equal(Sim.nextLevel(w), null); assert.equal(Sim.stat('stein.gemauert'), 1);
  const holz = r.wand[10]; Sim.damage(w.id, 0.5, 'test'); Sim.damage(holz.id, 0.5, 'test');
  assert.ok(Math.abs(Sim.hpOf(w) - (1 - 0.5 * lv.tough)) < 1e-9); assert.ok(Math.abs(Sim.hpOf(holz) - 0.5) < 1e-9); assert.ok(lv.tough <= 0.2);
  assert.equal(Math.round(Sim.stein.breachTime(holz) / Sim.hpOf(holz)), Math.round(BALANCE.kampf.buildCd / BALANCE.kampf.wallDmg));
  assert.ok(Math.abs(Sim.stein.breachTime(r.wand[5]) / lv.tough - Sim.stein.breachTime({ type: 'palisade', lvl: 1 })) < 1e-6, 'Stein: 1 / tough so lange');
  assert.ok(Sim.stein.breachTime({ type: 'palisade', lvl: 1 }) > BALANCE.kampf.raidTime && Sim.stein.breachTime({ type: 'tor', lvl: 1 }) > BALANCE.kampf.raidTime, 'länger als ein Überfall dauert');
  // Wegegitter und Ring gelten weiter
  assert.equal(Sim.X.wallAt(w.x, w.z), w.id); assert.equal(Sim.X.wallCount(), r.wand.length + 1); assert.equal(Sim.kampf.enclosed().n, 0);
  // Abriss gibt die halben Grundkosten zurück wie bisher (kein Stein)
  const s0 = S.res.stein; Sim.demolish(w.id); assert.equal(S.res.stein, s0);
});

test('Steinmauer: Abschnitt und Ring auf einen Klick – Gesamtkosten, Teilausbau soweit das Material reicht, Stück für Stück vom gewählten aus', () => {
  const g = endlos(), S = g.S(), { Sim, BUILDINGS } = g, r = ring(g), st = Sim.stein, n = r.wand.length + 1;
  const lw = BUILDINGS.palisade.levels[0], lt = BUILDINGS.tor.levels[0];
  const start = r.sued[8], all = st.ring(start.id), sec = st.section(start.id);   // ein Stück der Südseite, ein paar Felder neben dem Tor
  assert.equal(all.length, n, 'der Ring umfasst alle Wandstücke und das Tor'); assert.equal(all[0], start);
  assert.ok(sec.length >= 10 && sec.length < n, 'Abschnitt = die gerade Südseite: ' + sec.length);
  assert.ok(sec.every(b => Math.abs(b.z - start.z) < 0.1) && sec.includes(r.tor), 'samt Tor');
  S.res.stein = 0;
  let p = st.plan(start.id, 'ring');
  assert.deepEqual([p.n, p.todo, p.stein, p.busy, p.can], [n, n, 0, 0, 0]);
  assert.deepEqual(p.cost, { stein: (n - 1) * lw.cost.stein + lt.cost.stein, bretter: (n - 1) * lw.cost.bretter + lt.cost.bretter });
  assert.equal(p.fehlt.stein, p.cost.stein); assert.deepEqual(st.ausbau(start.id, 'ring'), { started: 0, short: n, cost: {} });
  // Material für sieben Wandstücke: Teilausbau, zusammenhängend um das gewählte Stück
  S.res.stein = 7 * lw.cost.stein + 1;
  p = st.plan(start.id, 'ring'); assert.equal(p.can, 7); assert.deepEqual(p.canCost, { stein: 14, bretter: 7 });
  const res = st.ausbau(start.id, 'ring');
  assert.deepEqual(res, { started: 7, short: n - 7, cost: { stein: 14, bretter: 7 } }); assert.equal(S.res.stein, 1);
  const busy = S.buildings.filter(b => b.up > 0); assert.equal(busy.length, 7); assert.ok(busy.includes(start));
  assert.ok(busy.every(b => Math.hypot(b.x - start.x, b.z - start.z) <= 2 * 7), 'die Stücke liegen beieinander');
  assert.equal(st.plan(start.id, 'ring').busy, 7);
  // sichtbarer Fortschritt: nicht alle zugleich, das gewählte Stück zuerst
  g.run(lw.time + 0.3); assert.equal(start.lvl, 1); const fertig = busy.filter(b => b.lvl === 1).length; assert.ok(fertig >= 1 && fertig < 7, 'Stück für Stück: ' + fertig);
  g.run(7 * g.BALANCE.stein.takt + 1); assert.equal(busy.filter(b => b.lvl === 1).length, 7);
  assert.deepEqual([st.plan(start.id, 'ring').stein, st.plan(start.id, 'ring').todo], [7, n - 7]);
  // Rest nachholen: erst der Abschnitt, dann der ganze Ring
  S.res.stein = 500;
  const a = st.ausbau(start.id, 'abschnitt'); assert.equal(a.short, 0); assert.ok(a.started >= 3 && a.started < n - 7);
  const b = st.ausbau(start.id, 'ring'); assert.equal(b.started, n - 7 - a.started); assert.equal(b.short, 0);
  assert.equal(S.res.stein, 500 - (n - 8) * lw.cost.stein - lt.cost.stein);
  assert.equal(st.ausbau(start.id, 'ring').started, 0, 'alles läuft schon');
  g.run(n * g.BALANCE.stein.takt + lt.time + 2);
  assert.ok(st.ring(start.id).every(q => st.stone(q)), 'der ganze Ring ist aus Stein'); assert.equal(r.tor.lvl, 1); assert.equal(Sim.prop(r.tor, 'name'), 'Steintor');
  assert.equal(Sim.stat('stein.gemauert'), n);
  // keine Meldungsflut: nicht jedes Wandstück meldet sich, sondern die Mauer – einmal nach dem Teilausbau, einmal am Ende
  assert.equal(g.toasts.filter(t => /fertig ausgebaut/.test(t)).length, 0);
  assert.deepEqual(g.toasts.filter(t => /gemauert|Mauer ist fertig/.test(t)), [`Fertig gemauert: 7 von ${n} Stücken der Mauer sind aus Stein.`, `Die Mauer ist fertig: alle ${n} Stücke sind aus Stein.`]);
  assert.match(Sim.prop(start, 'desc'), /Gemauert/); assert.match(Sim.prop(r.sued[0], 'name'), /Steinmauer/);
  // der Ring bleibt „geschlossen“ und begehbar: Feinde kommen nicht hinein, eigene Leute durchs Tor
  const d = Sim.doorOf(S.buildings.find(q => q.type === 'almhaus'));
  assert.equal(Sim.X.pathFoe(g.Terrain.pathX(40), 40, d[0], d[1]), null, 'für Feinde zu');
  assert.ok(Sim.findPath(g.Terrain.pathX(40), 40, d[0], d[1], true), 'durchs Tor offen'); assert.equal(Sim.kampf.enclosed().n, 0);
  assert.equal(S.buildings.filter(q => q.type === 'palisade').length, n - 1, 'Missionszählung: es bleiben Palisaden');
});

test('Steinmauer: Speichern und Laden mitten im Ring-Ausbau – die Mauer wird fertig, nichts wird doppelt bezahlt', () => {
  const g = endlos(), { Sim } = g, r = ring(g), n = r.wand.length + 1;
  g.S().res.stein = 500; const res = Sim.stein.ausbau(r.sued[2].id, 'ring'); assert.equal(res.started, n);
  g.run(6.5);
  const mid = g.S().buildings.filter(b => b.lvl === 1).length; assert.ok(mid >= 1 && mid < n, 'mittendrin: ' + mid);
  const stein = g.S().res.stein, json = Sim.serialize();
  Sim.load(json); const S = g.S();
  assert.equal(S.res.stein, stein); assert.equal(S.stein.v, 1);
  assert.equal(S.buildings.filter(b => b.lvl === 1).length, mid); assert.equal(S.buildings.filter(b => b.up > 0).length, n - mid);
  assert.equal(Sim.stein.plan(S.buildings.find(b => b.type === 'tor').id, 'ring').busy, n - mid);
  g.run(n * g.BALANCE.stein.takt + 12);
  assert.equal(S.buildings.filter(b => (b.type === 'palisade' || b.type === 'tor') && b.lvl === 1).length, n); assert.equal(S.res.stein, stein);
  assert.equal(Sim.kampf.enclosed().n, 0);
  Sim.load(Sim.serialize()); assert.equal(g.S().buildings.filter(b => b.lvl === 1).length, n);
});

// ------------------------------------------------------------------ Feinde
// Ein Trupp Söldner zieht den Saumpfad herauf und will ins Almhaus. Liefert, wann das erste Wandstück fiel (oder -1) und was aus dem Trupp wurde.
function sturm(n, vor, sek = 420) {
  const g = endlos({ knechte: 0, agents: [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }] }, 5), S = g.S(), { Sim, Bus } = g, r = ring(g);
  if (vor) vor(g, r);
  S.clock = 9; let t = 0, first = -1, hit0 = -1; const fallen = [], chopped = new Set();
  Bus.on('kampf:hit', (f, w) => { if (w && w.type && g.BUILDINGS[w.type] && (g.BUILDINGS[w.type].wall || g.BUILDINGS[w.type].gate)) { chopped.add(w.id); if (hit0 < 0) hit0 = t; } });
  Bus.on('building:destroyed', b => { if (b.type === 'palisade' || b.type === 'tor') { fallen.push(b); if (first < 0) first = t; } });
  const foes = Sim.kampf.spawn('soeldner', n, { from: 'pfad', quiet: true });
  let still = 0, maxStill = 0; const last = foes.map(f => [f.x, f.z]);
  for (; t < sek && S.foes.length; t += 1 / 30) {
    Sim.update(1 / 30);
    if (Math.round(t * 30) % 30 === 0) {   // einmal je Sekunde: steht jemand untätig herum (weder gegangen noch am Hacken, Plündern, Schießen)?
      let idle = false;
      foes.forEach((f, i) => { if (!S.foes.includes(f)) return; const mv = Math.hypot(f.x - last[i][0], f.z - last[i][1]); last[i] = [f.x, f.z]; if (mv < 0.05 && !['chop', 'gather', 'aim'].includes(f.anim)) idle = true; });
      still = idle ? still + 1 : 0; maxStill = Math.max(maxStill, still);
    }
  }
  return { g, r, first: first < 0 ? -1 : first - hit0, fallen, chopped, weg: !S.foes.length, t, maxStill };
}
test('Durchbruch: Holz fällt in Sekunden, Stein hält – ein einzelner Söldner gibt auf und zieht ab, ein Trupp braucht ein Vielfaches', () => {
  const stein = (g, r) => mauern(g, r.wand.concat(r.tor));
  const h1 = sturm(1), s1 = sturm(1, stein), h4 = sturm(4), s4 = sturm(4, stein);
  const K = h1.g.BALANCE.kampf, txt = `Holz 1: ${h1.first.toFixed(0)} s, Stein 1: ${s1.first.toFixed(0)} s, Holz 4: ${h4.first.toFixed(0)} s, Stein 4: ${s4.first.toFixed(0)} s`;
  assert.ok(h1.first > 8 && h1.first < 26, 'ein Söldner, Holz: rund 16 s – ' + txt);
  assert.equal(s1.first, -1, 'ein Söldner allein kommt in der Zeit eines Überfalls nicht durch Stein – ' + txt);
  assert.ok(s1.chopped.size >= 1, 'er hat es versucht'); assert.ok(s1.r.wand.concat(s1.r.tor).some(b => s1.g.Sim.hpOf(b) < 1), 'die Mauer ist angeschlagen');
  assert.ok(h4.first > 0 && h4.first < 12, txt);
  assert.ok(s4.first > h4.first * 2.5 && s4.first < K.raidTime, 'ein Trupp bricht Stein, braucht aber ein Vielfaches – ' + txt);
  for (const o of [h1, s1, h4, s4]) { assert.ok(o.weg, 'der Trupp ist am Ende abgezogen oder geschlagen (' + o.t.toFixed(0) + ' s)'); assert.ok(o.maxStill <= 12, 'niemand bleibt hängen: ' + o.maxStill + ' s'); }
});

test('Mischzustand: Vor Stein suchen Söldner die schwächere Stelle – das Holzstück daneben oder das Tor; reiner Holzring unverändert', () => {
  // Südseite aus Stein bis auf ein Holzstück drei Felder neben dem Tor; das Tor selbst ist aus Stein
  const o = sturm(3, (g, r) => { const holz = r.sued[5]; mauern(g, r.wand.filter(b => b !== holz).concat(r.tor)); r.holz = holz; });
  assert.ok(o.fallen.length >= 1, 'sie brechen durch'); assert.equal(o.fallen[0].id, o.r.holz.id, 'und zwar am Holzstück');
  // alles Stein, nur das Tor aus Holz: das Tor fällt
  const t = sturm(3, (g, r) => mauern(g, r.wand));
  assert.ok(t.fallen.length >= 1); assert.equal(t.fallen[0].type, 'tor');
  for (const q of [o, t]) { assert.ok(q.weg); assert.ok(q.maxStill <= 12, 'niemand bleibt hängen: ' + q.maxStill); }
});

test('Steinmauer: Deckung hinter den Zinnen, kein Brand an Wand und Tor, Wölfe und Diebe bleiben draußen', () => {
  const g = endlos(), S = g.S(), { Sim, BALANCE } = g, r = ring(g), w = r.sued[3];
  const c0 = Sim.kampf.cover(w.x, w.z + 8, w.x, w.z - 6, true); assert.equal(c0, BALANCE.kampf.wallCover);
  mauern(g, r.wand.concat(r.tor));
  assert.equal(Sim.kampf.cover(w.x, w.z + 8, w.x, w.z - 6, true), g.BUILDINGS.palisade.levels[0].wcover, 'Schüsse der Feinde über die Steinmauer');
  assert.equal(Sim.kampf.cover(w.x, w.z - 6, w.x, w.z + 8, false), 1, 'die eigenen Leute schießen ungehindert hinaus');
  assert.equal(Sim.events.ignite(w.id, 'test'), false); assert.equal(Sim.events.ignite(r.tor.id, 'test'), false);
  const d = Sim.doorOf(S.buildings.find(q => q.type === 'almhaus'));
  assert.equal(Sim.X.pathFoe(g.Terrain.pathX(40), 40, d[0], d[1]), null);
  S.clock = 23; Sim.kampf.spawn('wolf', 3, { x: w.x, z: w.z + 14, quiet: true }); Sim.kampf.spawn('dieb', 2, { x: w.x + 4, z: w.z + 16, goal: 'loot', quiet: true });
  let innen = 0; for (let t = 0; t < 200 && S.foes.length; t += 1 / 30) { Sim.update(1 / 30); for (const f of S.foes) if (f.x > -20 && f.x < 4 && f.z > -14 && f.z < 8) innen++; }
  assert.equal(innen, 0, 'kein Wolf und kein Dieb war je im Ring'); assert.ok(r.wand.every(b => Sim.hpOf(b) === 1));
});

// ------------------------------------------------------------------ Kampagnen
test('Kampagnen unberührt: keine Mission schaltet Steinbruch oder Stein frei; dort gibt es weder die Ware im Fenster noch die Steinstufe', () => {
  const g = boot('palisaden', 1, { missions: true }), { Sim, MISSIONS, RES } = g;
  for (const id in MISSIONS) {
    const m = MISSIONS[id]; assert.ok(!JSON.stringify(m).includes('steinbruch'), id);
    assert.ok(!((m.start || {}).unlocked || []).includes('steinbruch'), id); assert.ok(!((m.start || {}).res || {}).stein, id);
  }
  const dir = new URL('../../src/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => /^(6[0-9a-z]_missionen.*|10_data|70_tutorial)\.js$/.test(f))) assert.ok(!/steinbruch|res\.stein|stein:/.test(readFileSync(new URL(f, dir), 'utf8')), f);
  const S = g.S(); assert.equal(S.mode, 'tutorial'); assert.equal(Sim.stein.on(), false); assert.equal(RES.stein.when(S), false);
  assert.ok(!S.unlocked.includes('steinbruch'));
  const w = Sim.place('palisade', 30, 30, 0, { free: true, instant: true }); assert.ok(w);
  assert.equal(Sim.nextLevel(w), null, 'in der Mission hat die Palisade keine Ausbaustufe'); S.res.stein = 50; assert.equal(Sim.upgrade(w.id), false);
  assert.equal(Sim.stein.plan(w.id, 'ring').todo, 0); assert.equal(Sim.stein.ausbau(w.id, 'ring').started, 0);
  // mit der Freischaltung (die eine künftige Mission setzen kann) ist alles da; im Endlosspiel von selbst
  S.unlocked.push('steinbruch'); assert.ok(Sim.stein.on()); assert.equal(Sim.nextLevel(w).name, 'Steinmauer');
  g.restoreRandom();
  const e = boot('endlos', 1, { missions: true }); assert.ok(e.S().unlocked.includes('steinbruch')); assert.ok(e.Sim.stein.on()); assert.equal(e.S().stein.v, 1);
});

// ------------------------------------------------------------------ Alt-Stand
const FIX = () => JSON.parse(readFileSync(new URL('./fixtures/stand-vor-stein.json', import.meta.url), 'utf8'));
test('Alt-Stand (vor Stein): lädt, kennt danach die Ware mit 0 und den Steinbruch – Gebäude, Stufen, Zählung und laufender Ausbau unverändert', () => {
  const saved = FIX(), old = FIX().sim;   // Sim.load übernimmt das Objekt – zum Vergleich eine zweite, unberührte Kopie
  assert.equal(old.v, 2); assert.ok(!('stein' in old.res) && !old.stein && !old.unlocked.includes('steinbruch'), 'die Datei stammt von vor der Ware');
  const g = boot(ALM, 2), { Sim } = g; Sim.load(saved.sim); const S = g.S();
  assert.equal(S.v, Sim.SAVE_VERSION); assert.equal(Sim.SAVE_VERSION, 2, 'die Spielstand-Version bleibt');
  assert.equal(S.res.stein, 0); assert.deepEqual(S.stein, { v: 1 }); assert.ok(S.unlocked.includes('steinbruch')); assert.ok(Sim.stein.on());
  assert.equal(S.buildings.length, old.buildings.length);
  const br = S.buildings.find(b => b.type === 'bruecke'), turm = S.buildings.find(b => b.type === 'wachturm'), tor = S.buildings.find(b => b.type === 'tor');
  assert.equal(br.lvl, 1); assert.equal(Sim.prop(br, 'name'), 'Steinbrücke'); assert.equal(Sim.prop(br, 'tough'), 0.2); assert.equal(Sim.nextLevel(br), null);
  assert.equal(turm.lvl, 2); assert.equal(Sim.prop(turm, 'name'), 'Gemauerter Wachturm'); assert.equal(Sim.prop(turm, 'tough'), 0.5); assert.equal(Sim.nextLevel(turm), null, 'keine neue Stufe obendrauf');
  assert.ok(S.buildings.filter(b => b.type === 'palisade').every(b => !b.lvl) && !tor.lvl, 'die Palisade ist Holz geblieben');
  const a = heim(g); assert.deepEqual([a.main, a.mainMax, a.full], [8, 8, true], 'Gebäudegrenze wie gespeichert');
  assert.equal(a.small, old.buildings.filter(b => ['palisade', 'tor', 'bruecke'].includes(b.type)).length);
  const haus = S.buildings.find(b => b.up > 0); assert.equal(haus.type, 'wohnhuette'); assert.ok(haus.up > 0 && haus.up < 10);
  for (const b of S.buildings) { const o = old.buildings.find(q => q.id === b.id); assert.equal(Sim.hpOf(b), o.hp === undefined ? 1 : o.hp); assert.equal(b.lvl || 0, o.lvl || 0); }
  assert.equal(S.foes.length, 3); assert.equal(S.trader.state, 'waiting');
  // Migration ist mehrfach aufrufbar
  for (const h of Sim.hooks.migrate) h(S); assert.deepEqual(S.stein, { v: 1 }); assert.equal(S.res.stein, 0); assert.equal(S.unlocked.filter(t => t === 'steinbruch').length, 1);
});

test('Alt-Stand: alles ist ohne Stein reparierbar – nie teurer als vor der Einführung', () => {
  const saved = FIX(), g = boot(ALM, 2), { Sim } = g; Sim.load(saved.sim); const S = g.S();
  const kaputt = S.buildings.filter(b => Sim.hpOf(b) < 1); assert.ok(kaputt.length >= 5);
  assert.deepEqual(kaputt.map(b => b.type).sort(), ['bruecke', 'palisade', 'sudhuette', 'tor', 'wachturm']);
  // Preise mit der alten Formel (Baukosten samt Stufen × Schaden × 0,6, mindestens 1 je Kostenart)
  const alt = b => { const w = Sim.worth(b), o = {}; for (const k in w) if (k !== 'stein') o[k] = Math.max(1, Math.ceil(w[k] * (1 - Sim.hpOf(b)) * 0.6)); return o; };   // Stein zählt bei Reparaturen nie mit (seit #9 kosten Steinbrücke und gemauerter Turm Stein statt Taler – ihre Reparatur wird dadurch billiger, nie teurer)
  S.res.stein = 0;
  for (const b of kaputt) {
    const c = Sim.repairCost(b); assert.deepEqual(c, alt(b), b.type); assert.ok(!('stein' in c));
    const vor = Object.assign({}, S.res); assert.ok(Sim.repair(b.id), b.type + ' lässt sich reparieren');
    for (const k in c) assert.equal(S.res[k], vor[k] - c[k]); assert.equal(Sim.hpOf(b), 1);
  }
  assert.deepEqual(Sim.repairCost(Object.assign({}, S.buildings.find(b => b.type === 'bruecke'), { hp: 0.56 })), { bretter: 6 }, 'Steinbrücke: nur noch Bretter – billiger als zuvor (früher zusätzlich 16 Taler), nie Stein');
  assert.equal(S.res.stein, 0);
});

test('Alt-Stand: läuft 900 Sekunden weiter – der Ausbau wird fertig, der Händler bietet Stein an, der Steinbruch lässt sich trotz voller Alm bauen', () => {
  const saved = FIX(), g = boot(ALM, 2), { Sim, RES_ORDER } = g; Sim.load(saved.sim); const S = g.S();
  const haus = S.buildings.find(b => b.up > 0);
  // Händler wartet: Stein steht in der Kaufliste (BALANCE.buy, RES.stein.when) und lässt sich kaufen
  assert.ok(g.BALANCE.buy.stein > 0 && g.RES.stein.when(S)); const t0 = S.res.taler; assert.equal(Sim.buy('stein', 6), 6); assert.equal(S.res.taler, t0 - 6 * Sim.buyPrice('stein'));
  // Steinbruch trotz voller Gebäudegrenze, regulär bezahlt
  assert.equal(heim(g).full, true); assert.equal(Sim.canPlace('waffenkammer', -30, 30, 0).ok, false);
  const p = plaetze(g).by.fels[0], q = Sim.place('steinbruch', p.x, p.z, 0); assert.ok(q, 'Steinbruch gebaut');
  assert.equal(heim(g).main, 8);
  g.run(12); assert.equal(haus.up, undefined); assert.equal(haus.lvl, 1, 'der laufende Ausbau ist fertig'); assert.equal(Sim.prop(haus, 'name'), 'Wohnhaus');
  const bad = []; g.Bus.on('guard', e => bad.push(e));
  g.run(900);
  for (const k of RES_ORDER) assert.ok(Number.isFinite(S.res[k]) && S.res[k] >= -1e-9, k + ' = ' + S.res[k]);
  assert.equal(bad.length, 0); assert.equal(S.foes.length, 0, 'der Überfall ist vorbei – niemand hängt fest');
  assert.ok(S.buildings.includes(q) && q.prog >= 1); assert.ok(S.res.stein >= 6, 'der Bruch liefert: ' + S.res.stein);
  assert.equal(heim(g).main, S.buildings.filter(b => !b.host && Sim.almen.kindOf(b.type) === 'haupt').length);
  assert.ok(heim(g).main <= 8); assert.equal(Sim.almen.kindOf('steinbruch'), 'klein');
  // danach: Ring mit dem Stein aus Bruch und Handel aufrüsten
  S.res.stein = 400; S.res.bretter += 100; const tor = S.buildings.find(b => b.type === 'tor') || S.buildings.find(b => b.type === 'palisade');
  const n = Sim.stein.ring(tor.id).length, r = Sim.stein.ausbau(tor.id, 'ring'); assert.ok(r.started >= n - 1 && r.short === 0, JSON.stringify(r));
  g.run(n * g.BALANCE.stein.takt + 14); assert.ok(Sim.stein.ring(tor.id).every(b => Sim.stein.stone(b)));
});

test('Alt-Stand: erneutes Speichern und Laden, Export und Import als Datei (Sim.stand) – nichts geht verloren, Version bleibt 2', () => {
  const saved = FIX(), g = boot(ALM, 2), { Sim } = g; Sim.load(saved.sim);
  g.run(30); g.S().res.stein = 9;
  const snap = S => ({ n: S.buildings.length, lv: S.buildings.map(b => (b.lvl || 0) + ':' + b.type).sort().join(), main: heim(g).main, stein: S.res.stein, mark: S.stein.v, day: S.day, agents: S.agents.length });
  const a = snap(g.S()), json = Sim.serialize();
  Sim.load(json); assert.deepEqual(snap(g.S()), a); assert.equal(g.S().v, 2);
  const file = Sim.stand.pack({ save: { v: g.S().v, at: 1, sim: JSON.parse(Sim.serialize()), cam: saved.cam }, progress: { tutorialDone: true, done: { sommer: true } }, version: 'test' });
  const un = Sim.stand.unpack(file); assert.equal(un.ok, true);
  const h = boot(ALM, 9); h.Sim.load(un.data.save.sim);
  assert.equal(h.S().res.stein, 9); assert.equal(h.S().buildings.length, a.n); assert.equal(h.Sim.almen.list().find(q => q.home).main, a.main);
  h.run(120); assert.ok(h.S().t > g.S().t);
  // die rohe Alt-Datei (Browserspeicher-Form { v, at, sim, cam }) wird ebenfalls als Datei angenommen
  const roh = Sim.stand.unpack(JSON.stringify(FIX())); assert.equal(roh.ok, true);
  const k = boot(ALM, 4); k.Sim.load(roh.data.save.sim); assert.equal(k.S().res.stein, 0); assert.deepEqual(k.S().stein, { v: 1 }); k.run(60);
});

test('Issue 9: Steinbrücke und gemauerter Wachturm kosten Stein statt Taler – nur wo es Stein gibt; Reparatur bleibt ohne Stein', () => {
  const E = boot('endlos', 2), { Sim } = E, S = Sim.S, B = E.BUILDINGS;
  assert.deepEqual(B.bruecke.levels[0].cost, { bretter: 12, stein: 20 }); assert.deepEqual(B.wachturm.levels[1].cost, { bretter: 18, stein: 24 });
  assert.deepEqual(B.wachturm.levels[0].cost, { bretter: 14, taler: 15 }, 'der Hohe Wachturm bleibt, wie er war');
  Sim.unlockAll(); S.res.bretter = 500; S.res.taler = 500; S.res.stein = 0;
  const t = Sim.place('wachturm', 30, 30, 0, { free: true, instant: true, ignoreAlm: true }); assert.ok(t); t.lvl = 1;
  const r0 = Sim.upgrade(t.id); assert.ok(!r0 || r0.ok === false || !t.up, 'ohne Stein kein gemauerter Turm – Taler helfen nicht'); assert.equal(S.res.taler, 500);
  S.res.stein = 30; const r1 = Sim.upgrade(t.id); assert.ok(r1 === true || (r1 && r1.ok !== false)); assert.equal(S.res.stein, 6); assert.equal(S.res.taler, 500, 'Taler kostet es nicht mehr');
  E.tick(60); assert.equal(t.lvl, 2);
  Sim.damage(t.id, 0.5, 'test'); const rc = Sim.repairCost(t); assert.ok(rc && !('stein' in rc), 'Reparatur ohne Stein: ' + JSON.stringify(rc));
  // in einer Mission ohne Steinbruch gelten die alten Kosten
  const M = boot('sommer', 1, { missions: true });
  assert.equal(M.Sim.stein.on(), false);
  assert.deepEqual(M.BUILDINGS.bruecke.levels[0].cost, { bretter: 12, taler: 60 }); assert.deepEqual(M.BUILDINGS.wachturm.levels[1].cost, { bretter: 18, taler: 60 });
});
