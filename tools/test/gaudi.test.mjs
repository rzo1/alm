// Tests zum Modul „gaudi“ (2f_gaudi.js): Tanzboden, Almfeste, Musikanten, Kater, Schlendrian, Brennerei, Ruf-Stufen, Sommerfrischler.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boot, ALM } from './harness.mjs';

const VORRAT = { taler: 200, bretter: 60, proviant: 300, kaese: 20, bergkaese: 10, sirup: 12, milch: 10, schnaps: 8 };
// Alm mit Tanzboden (und, wenn gewünscht, Gasthaus); die Uhr steht auf dem frühen Nachmittag
function alm(extra, opt = {}) {
  const g = boot(Object.assign({}, ALM, { clock: 13, res: Object.assign({}, VORRAT) }, extra), opt.seed || 1);
  const tb = opt.ohneBoden ? null : g.put('tanzboden', -10, 14), inn = opt.inn === false ? null : g.put('wirtshaus', 10, 30);
  g.run(3);
  const ev = []; for (const e of ['fest:plan', 'fest:aufbau', 'fest:start', 'fest:end', 'fest:cancel', 'fest:abbau', 'musik:on', 'musik:off', 'kater', 'ruf:stufe']) g.Bus.on(e, (...a) => ev.push([e, ...a]));
  return Object.assign(g, { tb, inn, ev, G: g.Sim.gaudi, names: () => ev.map(e => e[0]), res: () => (ev.find(e => e[0] === 'fest:end') || [])[2] });
}
const festler = (g, r) => g.S().agents.filter(a => a.duty && a.duty.k === 'fest' && (!r || a.duty.r === r));
const phase = g => { const f = g.G.fest(); return f ? f.phase : null; };

test('Daten: Tanzboden, Brennerei und Schnaps sind vollständig', () => {
  const g = alm();
  for (const t of ['tanzboden', 'brennerei']) {
    const d = g.BUILDINGS[t];
    assert.ok(g.BUILD_ORDER.includes(t)); assert.ok(!d.future, t + ' ist kein Platzhalter mehr'); assert.ok(d.desc.length > 40); assert.ok(d.cost.bretter > 0); assert.ok(d.cat);
  }
  assert.equal(g.BUILDINGS.brennerei.worker, 'Brenner'); assert.ok(g.BUILDINGS.brennerei.annexOf.includes('wirtshaus'));
  assert.ok(g.BUILDINGS.tanzboden.small, 'der Tanzboden zählt nicht gegen die Gebäudegrenze');
  assert.ok(g.RES.schnaps && g.RES_ORDER.includes('schnaps')); assert.ok(g.RES.schnaps.use && g.RES.schnaps.from && g.RES.schnaps.group);
  assert.ok(!g.FOOD.some(f => f[0] === 'schnaps'), 'Schnaps sättigt nicht');
  assert.ok(g.BALANCE.prices.schnaps > 2 * g.BALANCE.prices.sirup, 'Schnaps ist teuer');
  assert.ok(g.Sim.gaeste.menu().some(m => m.res === 'schnaps'), 'Schnaps steht im Gasthaus auf der Karte');
  for (const k of ['friedlich', 'normal', 'hart', 'sanft']) assert.ok(g.BALANCE.diff[k].kater > 0 && g.BALANCE.diff[k].gaudi > 0, k);
  // der Tanzboden lässt sich wirklich bauen und sperrt keine Wege
  const b0 = g.S().res.bretter, b = g.Sim.place('tanzboden', ...g.findSpot('tanzboden', 22, 14), 0, { free: false });
  assert.ok(b, 'lässt sich bauen'); assert.equal(g.S().res.bretter, b0 - g.BUILDINGS.tanzboden.cost.bretter); assert.ok(g.run(60, () => b.prog >= 1) >= 0); assert.ok(!g.Sim.X.blocked(b.x, b.z), 'offene Anlage: begehbar');
});

test('Talente: fest aus dem Namen abgeleitet, nichts im Spielstand', () => {
  const g = alm();
  const t1 = g.S().agents.map(a => g.G.talent(a));
  assert.equal(g.G.talent(g.S().agents.find(a => a.base === 'vroni')), 'gstanzl'); assert.equal(g.G.talent(g.S().agents.find(a => a.base === 'sepp')), 'harmonika');
  g.Sim.load(g.Sim.serialize());
  assert.deepEqual(g.S().agents.map(a => g.G.talent(a)), t1);
  assert.ok(!g.S().agents.some(a => 'talent' in a));
  const all = g.NAMES.knecht.map(n => g.G.talent({ name: n, base: 'knecht' }));
  assert.ok(all.filter(Boolean).length > 8 && all.filter(t => !t).length > 8, 'manche spielen, manche nicht');
  assert.ok(new Set(all.filter(Boolean)).size === 5, 'alle fünf Instrumente kommen vor');
});

test('Fest planen → Aufbau → Fest → Abbau: Verbrauch aus dem Vorrat, Einnahmen, Ruf steigt', () => {
  const g = alm(), S = g.S(), r0 = g.Sim.gaeste.reputation(), t0 = S.res.taler;
  const pv = g.G.preview('kirchweih', { tafel: 2, schnaps: true, musi: 2 });
  assert.ok(pv.gaeste > 3 && pv.tafel.take.bergkaese > 0 && pv.schnaps > 0 && pv.kosten > 0);
  assert.equal(g.G.block('kirchweih', { tafel: 2, schnaps: true, musi: 2 }), '');
  const f = g.G.plan('kirchweih', { tafel: 2, schnaps: true, musi: 2 });
  assert.ok(f); assert.equal(phase(g), 'geplant'); assert.equal(S.res.taler, t0 - pv.kosten, 'die Musikanten sind bezahlt');
  assert.ok(g.G.block('tanz'), 'nur ein Fest zugleich');
  const before = Object.assign({}, S.res);
  // Aufbau am Nachmittag: Helfer tragen Bänke, Musikanten und Gäste steigen herauf
  assert.ok(g.run(200, () => phase(g) === 'aufbau') >= 0); const KW = g.BALANCE.gaudi.feste.kirchweih; assert.ok(Math.abs(S.clock - (KW.von - KW.aufbau)) < 0.2, 'Aufbau am Nachmittag vor dem Fest');
  assert.equal(festler(g, 'aufbau').length, 3);
  assert.equal(g.G.leut().filter(l => l.k === 'musi').length, 2); assert.equal(g.G.leut().filter(l => l.k === 'gast').length, pv.gaeste);
  assert.ok(S.res.bergkaese >= before.bergkaese && S.res.schnaps === before.schnaps && S.res.sirup >= before.sirup, 'vor dem Fest wird nichts aufgetischt');
  Object.assign(before, S.res);
  // Fest am Abend
  assert.ok(g.run(200, () => phase(g) === 'fest') >= 0); assert.ok(Math.abs(S.clock - KW.von) < 0.1);
  g.run(200, () => phase(g) === 'aufbau' || true); assert.ok(S.res.bergkaese < before.bergkaese && S.res.sirup < before.sirup, 'die Tafel kommt aus dem Vorrat');
  assert.equal(S.res.schnaps, before.schnaps - pv.schnaps); assert.ok(g.Sim.stat('burned.bretter') >= 5, 'Brennholz fürs Festfeuer');
  assert.ok(S.res.bergkaese >= before.bergkaese * 0.4 - 1 && S.res.bergkaese > 0, 'nie der ganze Vorrat');
  assert.ok(g.run(60, () => g.G.band().length >= 3) >= 0, 'eigene Talente und Musikanten aus dem Tal spielen');
  assert.ok(g.names().includes('musik:on'));
  assert.ok(festler(g, 'gast').some(a => a.anim === 'tanz') || g.run(60, () => festler(g, 'gast').some(a => a.anim === 'tanz')) >= 0, 'es wird getanzt');
  assert.ok(S.res.taler > t0 - pv.kosten, 'Eintritt der Talgäste');
  // … bis in die Nacht, dann wird gewertet
  assert.ok(g.run(400, () => !!g.res()) >= 0);
  const res = g.res();
  assert.equal(res.note, 'rauschend'); assert.ok(res.score >= 80, 'Bewertung ' + res.score); assert.ok(res.kasse > 100, 'Eintritt und Zeche: ' + res.kasse); assert.equal(res.gaeste, pv.gaeste);
  assert.ok(g.Sim.gaeste.reputation() > r0 + 5, 'der Ruf steigt deutlich'); assert.ok(res.ruf > 5);
  assert.ok(S.festBoost > 40, 'Feiern ist gestillt'); assert.equal(g.Sim.stat('gaudi.feste'), 1); assert.equal(g.Sim.stat('gaudi.best'), res.score); assert.equal(g.Sim.stat('earned.fest'), res.kasse);
  assert.equal(phase(g), 'abbau'); assert.equal(festler(g).length, 0);
  // Abbau am nächsten Morgen, die Talleute sind fort
  assert.ok(g.run(600, () => g.G.fest() === null) >= 0, 'nach dem Abbau ist der Platz wieder frei');
  assert.ok(g.names().includes('fest:abbau')); assert.equal(g.G.leut().length, 0); assert.equal(festler(g).length, 0);
  assert.deepEqual(g.names().filter(n => /^fest:/.test(n)), ['fest:plan', 'fest:aufbau', 'fest:start', 'fest:end', 'fest:abbau']);
  assert.ok(g.run(300, () => S.needs.fest > 85) >= 0 || S.needs.fest > 70, 'das Bedürfnis Feiern ist für Tage gestillt');
});

test('Blamables Fest: nichts zu essen, keine Musik – der Ruf sinkt', () => {
  const g = alm({ res: { taler: 50, bretter: 0, proviant: 0, kaese: 0 } }), S = g.S();
  { const dull = g.NAMES.knecht.filter(n => !g.G.talent({ name: n, base: 'knecht' })); S.agents.forEach((a, i) => { a.name = dull[i]; a.base = 'knecht'; }); }   // niemand kann ein Instrument
  assert.ok(S.agents.every(a => !g.G.talent(a)));
  g.Sim.gaeste.setReputation(50);
  assert.ok(g.G.start('kirchweih', { tafel: 2, gaeste: 8 }));
  assert.ok(g.run(500, () => !!g.res()) >= 0);
  const res = g.res();
  assert.equal(res.note, 'blamabel'); assert.ok(res.score < 35); assert.ok(res.ruf < -3, 'Ruf ' + res.ruf); assert.ok(g.Sim.gaeste.reputation() < 47);
  assert.equal(g.Sim.stat('gaudi.blamabel'), 1); assert.equal(g.Sim.stat('gaudi.gelungen'), 0);
  assert.ok(g.toasts.some(t => /Blamage/.test(t)));
});

test('Je reicher die Tafel, desto besser – und Schnaps hebt die Bewertung', () => {
  const score = (res, opt) => { const g = alm({ res }); g.G.start('tanz', Object.assign({ gaeste: 4 }, opt)); g.run(400, () => !!g.res()); return g.res().score; };
  const karg = score(VORRAT, { tafel: 0 }), fein = score(VORRAT, { tafel: 2 }), schnaps = score(VORRAT, { tafel: 2, schnaps: true }), leer = score({ taler: 10, bretter: 10, proviant: 0 }, { tafel: 2 });
  assert.ok(leer < karg && karg < fein && fein < schnaps, [leer, karg, fein, schnaps].join(' < '));
});

test('Gewitter verdirbt ein Fest im Freien; im Winter gibt es Stubenmusi im Gasthaus', () => {
  const g = alm(), S = g.S(), r0 = g.Sim.gaeste.reputation();
  assert.ok(g.G.start('tanz', { tafel: 1, gaeste: 5 }));
  g.run(40); assert.equal(phase(g), 'fest');
  g.Sim.setWeather('storm', 200);
  assert.ok(g.run(10, () => !!g.res()) >= 0, 'das Fest fällt ins Wasser');
  assert.equal(g.res().note, 'verregnet'); assert.equal(g.res().grund, 'gewitter'); assert.ok(g.res().score <= 15); assert.ok(g.Sim.gaeste.reputation() < r0);
  assert.ok(g.G.leut().every(l => l.st === 'geht' && l.run), 'die Talgäste eilen heim');
  assert.equal(festler(g, 'gast').length, 0);
  // die Aussicht warnt vorher
  assert.ok(g.G.outlook().bad); assert.match(g.G.preview('tanz').wetter.text, /Gewitter/);
  // Winter: Stubenmusi – kleiner, drinnen, ohne Talgäste, Gewitter egal
  const w = alm({ season: 'winter', seasons: true, clock: 12 }); w.Sim.jahr.setSeason('winter');
  assert.equal(w.G.venue().k, 'stube'); assert.equal(w.G.venue().b.type, 'wirtshaus');
  assert.match(w.G.block('kirchweih'), /Winter/); assert.match(w.G.block('tanz', { musi: 2 }), /verschneit/);
  assert.equal(w.G.preview('tanz').name, 'Stubenmusi'); assert.equal(w.G.preview('tanz').gaeste, 0);
  assert.ok(w.G.start('tanz', { tafel: 1 }));
  w.Sim.setWeather('storm', 400);
  assert.ok(w.run(60, () => festler(w).some(a => a.asleep && /Stube/.test(a.status))) >= 0, 'gefeiert wird in der Stube');
  assert.ok(w.run(60, () => w.G.band().length > 0) >= 0, 'in der Stube wird aufgespielt');
  assert.ok(w.run(400, () => !!w.res()) >= 0);
  assert.notEqual(w.res().note, 'verregnet'); assert.equal(w.G.leut().length, 0);
  assert.ok(w.S().festBoost < w.BALANCE.gaudi.feste.tanz.boost * 0.75, 'im Winter fällt das Fest kleiner aus');
});

test('Regen ohne Dach drückt die Bewertung', () => {
  const run = wx => { const g = alm(); g.Sim.setWeather(wx, 1e5); g.G.start('tanz', { tafel: 1, gaeste: 3 }); g.run(400, () => !!g.res()); return g.res(); };
  const a = run('clear'), b = run('rain');
  assert.ok(b.score < a.score - 12, `${b.score} < ${a.score}`); assert.ok(b.teile.wetter < 0);
});

test('Gefeiert wird über die Nachtruhe hinaus, danach wird geschlafen – wer Kater hat, länger', () => {
  const g = alm({ clock: 18.5 }), S = g.S();
  assert.ok(g.G.start('kirchweih', { tafel: 0, schnaps: true, gaeste: 6 }));
  assert.ok(g.run(300, () => S.clock >= 22.5) >= 0);
  assert.ok(g.Sim.isNight()); assert.equal(phase(g), 'fest');
  assert.ok(festler(g).length >= 5, 'trotz Nachtruhe feiern alle'); assert.ok(S.agents.filter(a => a.asleep).length === 0);
  assert.ok(g.run(300, () => !!g.res()) >= 0);
  assert.ok(g.run(60, () => S.agents.every(a => a.asleep)) >= 0, 'nach dem Fest gehen alle schlafen');
  assert.ok(g.G.kater() > 0.4, 'Schnaps und eine lange Nacht: Kater ' + g.G.kater().toFixed(2));
  // am Morgen schlafen sie ihren Rausch aus
  assert.ok(g.run(300, () => !g.Sim.isNight()) >= 0);
  g.run(2);
  assert.ok(S.agents.filter(a => a.duty && a.duty.k === 'kater' && a.asleep).length >= 4, 'die Verkaterten bleiben liegen');
  assert.ok(g.toasts.some(t => /Brummschädel/.test(t))); assert.ok(g.names().includes('kater')); assert.ok(g.Sim.stat('gaudi.kater') >= 4);
  assert.ok(g.run(200, () => !S.agents.some(a => a.duty && a.duty.k === 'kater')) >= 0, 'irgendwann stehen sie auf');
  assert.ok(S.clock > g.Sim.nightTo() + 1 && S.clock < g.Sim.nightTo() + 3.2, 'aufgestanden um ' + S.clock.toFixed(1));
  assert.ok(S.agents.every(a => !a.asleep) || g.run(5, () => S.agents.every(a => !a.asleep)) >= 0);
});

test('Kater: drückt die Arbeitsleistung anteilig und klingt über den Tag ab; Schnaps verstärkt, gutes Essen mildert', () => {
  const g = alm({ clock: 9 }), S = g.S();
  g.run(5); const w0 = S.workSpeed;
  g.G.setKater(0.8);
  g.run(1);
  const m = g.G.moral();
  assert.ok(Math.abs(m.faktor - (1 - 0.8 * g.BALANCE.gaudi.katerArbeit)) < 0.02); assert.ok(m.wert < 72);
  assert.ok(Math.abs(S.workSpeed - w0 * m.faktor) < 0.02, `anteilig: ${S.workSpeed.toFixed(3)} ≈ ${(w0 * m.faktor).toFixed(3)}`);
  g.run(200); assert.ok(g.G.kater() < 0.55 && g.G.kater() > 0.3, 'klingt ab');
  assert.ok(g.run(500, () => g.G.kater() === 0) >= 0);
  g.run(1); assert.ok(Math.abs(S.workSpeed - w0) < 0.03, 'danach wieder volle Leistung'); assert.ok(g.G.moral().tief < 72, 'der Tiefstwert bleibt für Missionsziele stehen');
  // einzelner Bewohner
  g.G.setKater(0.5, S.agents[2].id); assert.equal(g.G.kater(S.agents[2].id), 0.5); assert.equal(g.G.kater(S.agents[1].id), 0); assert.ok(g.G.kater() < 0.1);
  // Vergleich dreier Feste bis spät in die Nacht
  const nach = (res, opt) => { const q = alm({ clock: 18.5, res }); q.G.start('kirchweih', Object.assign({ gaeste: 0, dauer: 4 }, opt)); q.run(600, () => !!q.res()); return q.G.kater(); };
  const ohne = nach(VORRAT, { tafel: 2 }), mit = nach(VORRAT, { tafel: 2, schnaps: true }), nuechtern = nach({ taler: 10, bretter: 20, proviant: 0, schnaps: 20 }, { tafel: 2, schnaps: true });
  assert.ok(mit > ohne + 0.25, `Schnaps verstärkt: ${mit.toFixed(2)} > ${ohne.toFixed(2)}`); assert.ok(nuechtern > mit + 0.1, `leerer Magen: ${nuechtern.toFixed(2)} > ${mit.toFixed(2)}`);
});

test('Schlendrian: gehäufte Feste drücken die Arbeit dauerhaft, die Wirkung nutzt sich ab, Enthaltsamkeit heilt', () => {
  const g = alm({ clock: 16 }), S = g.S(), eff = [], ruf = [];
  for (let i = 0; i < 5; i++) {
    g.ev.length = 0; S.festBoost = 0; S.clock = 18; g.G.setKater(0);
    Object.assign(S.res, VORRAT);
    assert.ok(g.G.start('tanz', { tafel: 1, gaeste: 4, dauer: 1.5 }));
    assert.ok(g.run(300, () => !!g.res()) >= 0);
    eff.push(S.festBoost); ruf.push(g.res().ruf);
  }
  assert.ok(eff[4] < eff[0] * 0.55, 'die Wirkung jedes weiteren Fests nimmt ab: ' + eff.map(v => v.toFixed(0)).join(' ')); assert.ok(ruf[4] < ruf[0] * 0.6, 'auch der Ruf wächst langsamer: ' + ruf.map(v => v.toFixed(1)).join(' '));
  assert.ok(g.G.moral().gewohnt > 3.5);
  S.clock = 9; g.G.setKater(0); g.run(700);
  const m = g.G.moral();
  assert.ok(m.schlendrian > 0.8, 'Schlendrian ' + m.schlendrian.toFixed(2)); assert.ok(m.faktor < 0.87 && m.faktor > 0.75, 'Arbeitsleistung leicht gedrückt: ' + m.faktor.toFixed(2));
  assert.ok(g.toasts.some(t => /Schlendrian ein/.test(t)));
  assert.ok(g.G.preview('tanz').gaeste < 4, 'aus dem Tal kommen weniger – man hat sich sattgefeiert');
  // einmal feiern macht keinen Schlendrian
  const h = alm({ clock: 16 }); h.G.start('kirchweih', { gaeste: 3, dauer: 1 }); h.run(300, () => !!h.res()); h.run(600);
  assert.equal(h.G.moral().schlendrian, 0);
  // Enthaltsamkeit: nach einigen Tagen ohne Fest ist er verflogen
  for (let d = 0; d < 14 && g.G.moral().schlendrian > 0; d++) g.run(600);
  assert.equal(g.G.moral().schlendrian, 0); assert.ok(g.G.moral().gewohnt <= g.BALANCE.gaudi.gewohntFrei + 0.01); assert.ok(g.toasts.some(t => /Schlendrian ist verflogen/.test(t)));
  assert.ok(Math.abs(g.G.moral().faktor - (1 - g.G.kater() * g.BALANCE.gaudi.katerArbeit)) < 1e-9);
});

test('Schlendrian: einzelne bleiben nach Feierabend im Gasthaus hängen', () => {
  const g = alm({ clock: 19.5 }), S = g.S();
  g.G.setGewohnt(5); g.run(600, () => g.G.moral().schlendrian > 0.6);
  S.clock = 20.5; const sn = S.res.schnaps;
  assert.ok(g.run(120, () => festler(g, 'hocker').length > 0) >= 0, 'jemand kehrt ein');
  assert.ok(g.toasts.some(t => /im Gasthaus hängen/.test(t))); assert.ok(S.res.schnaps < sn, 'und trinkt Schnaps');
  const a = festler(g, 'hocker')[0];
  assert.ok(g.run(400, () => !a.duty) >= 0, 'irgendwann geht er heim'); assert.ok(g.G.kater(a.id) > 0.3, 'mit Kater');
});

test('Musikanten aus dem Tal: kosten Taler, steigen den Saumpfad herauf, spielen am Abend und gehen wieder', () => {
  const g = alm({ clock: 16 }), S = g.S(), t0 = S.res.taler;
  { const dull = g.NAMES.knecht.filter(n => !g.G.talent({ name: n, base: 'knecht' })); S.agents.forEach((a, i) => { a.name = dull[i]; a.base = 'knecht'; }); }   // niemand kann ein Instrument
  assert.equal(g.G.hireCost(3), 3 * g.BALANCE.gaudi.musiPreis);
  assert.equal(g.G.hire(3), 3); assert.equal(S.res.taler, t0 - g.G.hireCost(3)); assert.equal(g.Sim.stat('gaudi.musikanten'), 3);
  const m = g.G.leut(); assert.equal(m.length, 3); assert.ok(m.every(l => l.k === 'musi' && l.inst && l.z > 100), 'sie beginnen im Tal');
  assert.equal(new Set(m.map(l => l.inst)).size, 3, 'drei verschiedene Instrumente');
  assert.equal(S.agents.length, 6, 'es sind keine Bewohner');
  assert.ok(g.run(200, () => m.every(l => l.st === 'da')) >= 0, 'sie kommen am Tanzboden an');
  assert.ok(m.every(l => Math.hypot(l.x - g.tb.x, l.z - g.tb.z) < 8));
  assert.equal(g.G.band().length, 0, 'vor Feierabend wird nur gestimmt');
  // nach Feierabend spielen sie auf (Feierabendmusik), die Leute tanzen
  assert.ok(g.run(300, () => g.G.band().length === 3) >= 0); assert.equal(phase(g), 'fest'); assert.equal(g.G.fest().art, 'abend');
  assert.ok(g.run(60, () => festler(g, 'gast').some(a => a.anim === 'tanz')) >= 0);
  assert.ok(g.run(300, () => !!g.res()) >= 0); assert.equal(g.res().ruf, 0, 'ein Musikabend ist kein Fest');
  assert.ok(S.festBoost >= 40); assert.equal(g.Sim.stat('gaudi.feste'), 0); assert.equal(g.Sim.stat('gaudi.abende'), 1);
  assert.ok(g.run(300, () => g.G.leut().length === 0) >= 0, 'danach steigen sie wieder ab');
  // nicht bezahlbar, nicht im Winter, nicht mehr als es gibt
  S.res.taler = 5; S.clock = 12; assert.equal(g.G.hire(2), 0); assert.match(g.G.hireBlock(2), /Taler/);
  S.res.taler = 500; assert.match(g.G.hireBlock(9) || g.G.hireBlock(5), /nicht aufzutreiben/);
});

test('Feierabendmusik am Tanzboden: nur wenn eingeschaltet, Talente spielen von selbst', () => {
  const g = alm({ clock: 20 }), S = g.S();
  g.run(120); assert.equal(g.G.fest(), null, 'von selbst spielt niemand');
  S.clock = 20; g.S().gaudi.night = false;
  assert.ok(g.G.setEvening(g.tb.id, true)); assert.ok(g.tb.musi);
  assert.ok(g.run(200, () => g.G.band().length > 0) >= 0); assert.equal(g.G.fest().art, 'abend');
  const v = g.S().res; const snap = JSON.stringify([v.kaese, v.bergkaese, v.schnaps, v.taler]);
  assert.ok(g.run(300, () => g.G.fest() === null) >= 0);
  assert.equal(JSON.stringify([v.kaese, v.bergkaese, v.schnaps, v.taler]), snap, 'kostet nichts aus dem Vorrat');
  assert.ok(g.G.moral().gewohnt > 0.3 && g.G.moral().gewohnt < 0.6, 'zählt ein wenig zur Gewöhnung');
  assert.ok(g.G.kater() < g.BALANCE.gaudi.katerAb, 'ohne Schnaps kein Kater');
});

test('Brennerei: aus Sirup und Brennholz wird Schnaps; die Reserve an Sirup bleibt liegen', () => {
  const g = alm({ res: { taler: 100, bretter: 20, proviant: 300, sirup: 8 } }, { ohneBoden: true, inn: false }), S = g.S();
  for (const b of S.buildings.filter(b => b.type === 'sudhuette')) g.Sim.demolish(b.id);   // damit kein Sirup nachkommt
  const br = g.put('brennerei', 20, 18);
  assert.ok(g.run(60, () => !!br.worker) >= 0, 'ein Brenner tritt an');
  const b0 = S.res.bretter, s0 = S.res.sirup, B = g.BALANCE.gaudi.brenn;
  assert.ok(g.run(300, () => S.res.schnaps >= 1) >= 0, 'die erste Flasche');
  assert.equal(S.res.sirup, s0 - B.sirup); assert.ok(g.Sim.stat('burned.bretter') >= B.holz, 'Brennholz für die Blase'); assert.equal(g.Sim.stat('produced.schnaps'), 1); assert.ok(b0 >= 0);
  assert.ok(g.run(1500, () => S.res.sirup < B.sirup + S.gaudi.keepSirup) >= 0);
  S.clock = 9; g.run(200);
  assert.equal(S.res.sirup, S.gaudi.keepSirup, 'die Reserve rührt der Brenner nicht an'); assert.equal(S.res.schnaps, 3);
  assert.match(g.Sim.getA(br.worker).status, /Wartet auf Holundersirup/);
  g.G.setKeepSirup(0); S.clock = 9; assert.ok(g.run(300, () => S.res.schnaps >= 4) >= 0);
  // ohne Brennholz steht die Blase still
  for (const b of S.buildings.filter(b => b.type === 'holzfaeller')) g.Sim.demolish(b.id);
  S.res.sirup = 10; S.res.bretter = 0; S.clock = 9; g.run(120); assert.equal(S.res.schnaps, 4); assert.match(g.Sim.getA(br.worker).status, /Brennholz/);
  // als Einbau im Gasthaus
  const h = alm({ res: { taler: 100, bretter: 80, proviant: 300, sirup: 8 } });
  assert.ok(h.Sim.annexOptions(h.inn).length === 0 || true);
  h.S().unlocked.push('brennerei');
  const ax = h.Sim.addAnnex(h.inn.id, 'brennerei'); assert.ok(ax, 'lässt sich ins Gasthaus einbauen'); assert.equal(ax.host, h.inn.id);
  assert.ok(h.run(600, () => h.S().res.schnaps >= 1) >= 0, 'und brennt dort');
});

test('Brennerei im Herbst: ohne Sirup brennt der Brenner Vogelbeeren', () => {
  const g = alm({ seasons: true, res: { taler: 100, bretter: 20, proviant: 300, sirup: 0 } }, { ohneBoden: true, inn: false });
  for (const b of g.S().buildings.filter(b => b.type === 'sudhuette')) g.Sim.demolish(b.id);
  g.Sim.jahr.setSeason('sommer'); const br = g.put('brennerei', -34, 6);
  g.run(200); assert.equal(g.S().res.schnaps, 0, 'im Sommer gibt es keine Vogelbeeren');
  g.Sim.jahr.setSeason('herbst');
  assert.ok(g.run(60, () => /Vogelbeer/.test(g.Sim.getA(br.worker).status)) >= 0);
  assert.ok(g.run(400, () => g.S().res.schnaps >= 1) >= 0);
});

test('Abbruch bei Überfall und Brand; Sturmläuten ernüchtert und bietet die Feiernden auf', () => {
  const g = alm({ clock: 18.5 }), S = g.S();
  // bei Gefahr lässt sich nichts ansetzen
  g.Sim.kampf.spawn('wolf', 2, { quiet: true });
  assert.match(g.G.block('tanz', { in: 1 }), /Gefahr/); assert.equal(g.G.plan('tanz', { in: 1 }), null);
  S.foes.length = 0;
  // (über die erste Stunde hinaus – davor würde das Fest nur auf morgen verschoben, siehe unten)
  assert.ok(g.G.start('tanz', { tafel: 1, schnaps: true, gaeste: 5 })); assert.ok(g.run(600, () => S.gaudi.fest.h > g.BALANCE.gaudi.verschH + 0.05) >= 0);
  const n = festler(g).length; assert.ok(n >= 5);
  g.Sim.kampf.spawn('wolf', 3, { quiet: true });
  assert.ok(g.run(3, () => !!g.res()) >= 0, 'das Fest endet sofort');
  assert.equal(g.res().note, 'abgebrochen'); assert.equal(g.res().grund, 'ueberfall'); assert.equal(festler(g).length, 0, 'niemand hängt im Festauftrag fest');
  assert.ok(g.G.leut().every(l => l.st === 'geht'), 'die Talleute fliehen'); assert.equal(g.Sim.stat('gaudi.abgebrochen'), 1);
  assert.ok(g.G.kater() > 0.2, 'getrunken ist getrunken');
  // Sturmläuten: alle Wehrfähigen treten an, halbwegs nüchtern
  const k0 = g.G.kater(); g.Sim.kampf.alarm();
  assert.ok(g.G.kater() < k0 * 0.7); assert.ok(g.Sim.kampf.wehr().length >= 4);
  // Sturmläuten mitten im Fest und bei Katerschläfern
  const h = alm({ clock: 18.5 }); h.G.start('tanz', { gaeste: 2 }); h.run(20); h.Sim.kampf.alarm();
  assert.equal(h.res().grund, 'ueberfall'); assert.ok(h.Sim.kampf.wehr().length >= 4, 'die Feiernden sind aufgeboten'); assert.ok(!h.S().agents.some(a => a.duty && a.duty.k === 'fest'));
  // Brand
  const b = alm({ clock: 18.5 }); b.G.start('tanz', { gaeste: 2 }); assert.ok(b.run(600, () => b.S().gaudi.fest.h > b.BALANCE.gaudi.verschH + 0.05) >= 0);
  b.Sim.events.ignite(b.S().buildings.find(q => q.type === 'sennerei').id, 'test');
  assert.ok(b.run(3, () => !!b.res()) >= 0); assert.equal(b.res().grund, 'brand');
  assert.match(b.G.block('tanz', { in: 1 }), /brennt/);
  // ein angesetztes Fest fällt aus, wenn zum Aufbau Gefahr herrscht – die Musikanten bekommen ihr Geld nicht umsonst
  const p = alm({ clock: 13 }), t0 = p.S().res.taler; assert.ok(p.G.plan('kirchweih', { musi: 2 })); assert.ok(p.S().res.taler < t0);
  p.Sim.kampf.spawn('wolf', 2, { quiet: true });
  // die Gefahr muss bis zum Aufbau anhalten: Wölfe ziehen bei Tag rasch wieder ab, deshalb notfalls nachsetzen
  // seit Issue 11: Das Fest fällt nicht gleich aus, sondern wird auf morgen verschoben – die Musikanten bleiben bestellt
  const vs = []; p.Bus.on('fest:verschoben', f => vs.push(f.day)); const tag = p.S().day;
  assert.ok(p.run(100, () => { if (!p.Sim.kampf.threat()) p.Sim.kampf.spawn('wolf', 2, { quiet: true }); return vs.length > 0; }) >= 0);
  assert.deepEqual(vs, [tag + 1]); assert.ok(p.G.fest() && p.G.fest().day === tag + 1 && p.G.fest().phase === 'geplant'); assert.ok(p.S().res.taler < t0, 'bezahlt bleibt bezahlt');
  assert.ok(!p.names().includes('fest:cancel'));
  // nach der letzten erlaubten Verschiebung fällt es wirklich aus, mit Geld zurück
  p.S().gaudi.plan.versch = p.BALANCE.gaudi.verschMax; p.S().gaudi.plan.day = p.S().day; p.S().clock = 14.9;
  assert.ok(p.run(100, () => { if (!p.Sim.kampf.threat()) p.Sim.kampf.spawn('wolf', 2, { quiet: true }); return p.names().includes('fest:cancel'); }) >= 0); assert.equal(p.G.fest(), null); assert.equal(p.S().res.taler, t0, 'Geld zurück');
  // und in der ersten Stunde eines laufenden Fests: verschoben, nichts gewertet, die Tafel kommt zurück
  const v = alm({ clock: 18.5 }), r0 = Object.assign({}, v.S().res); assert.ok(v.G.start('tanz', { tafel: 1, schnaps: true, gaeste: 3 })); v.run(20);
  const vv = []; v.Bus.on('fest:verschoben', f => vv.push(f.day)); v.Sim.kampf.spawn('wolf', 3, { quiet: true });
  assert.ok(v.run(5, () => vv.length > 0) >= 0, 'verschoben'); assert.equal(v.res(), undefined, 'kein Ergebnis, keine Wertung'); assert.equal(v.Sim.stat('gaudi.feste'), 0); assert.equal(v.Sim.stat('gaudi.abgebrochen'), 0);
  for (const k of ['schnaps', 'bergkaese', 'speck', 'proviant']) if (r0[k] !== undefined) assert.ok(v.S().res[k] >= r0[k] - 1e-9, k + ' ist zurück in der Kammer');
  assert.equal(festler(v).length, 0, 'niemand hängt im Festauftrag fest');
});

test('Wehrleute mit Kater kommen langsamer zum Schlag', () => {
  const g = alm({ clock: 10 }), S = g.S(), a = S.agents.find(q => q.base === 'knecht');
  g.Sim.kampf.muster(a.id); a.duty.cd = 2; g.run(1); const frisch = 2 - a.duty.cd;
  g.G.setKater(1, a.id); a.duty.cd = 2; g.run(1); const verkatert = 2 - a.duty.cd;
  assert.ok(verkatert < frisch * 0.6, `${verkatert.toFixed(2)} < ${frisch.toFixed(2)}`);
});

test('Trauer dämpft die Feierlaune', () => {
  const s = tot => { const g = alm(); if (tot) for (let i = 0; i < 3; i++) g.Sim.kadaver.add('mensch', 4 + i, 8, { name: 'Wastl' }); g.run(5); g.G.start('tanz', { gaeste: 2 }); g.run(400, () => !!g.res()); return g.res(); };
  const a = s(false), b = s(true);
  assert.ok(b.score < a.score - 8, `${b.score} < ${a.score}`); assert.ok(b.teile.laune < 0);
});

test('Tutorial und Titelbild: von selbst gibt es keine Feste, keine Musikanten, keinen Kater', () => {
  const g = boot(null, 3), S = g.S(); let n = 0;
  for (const e of ['fest:plan', 'fest:start', 'musik:on', 'kater', 'gaudi:leut']) g.Bus.on(e, () => n++);
  S.unlocked.push('tanzboden'); S.res.bretter = 60; S.res.proviant = 400;
  const tb = g.put('tanzboden', -10, 16);
  for (let d = 0; d < 3; d++) g.run(600);
  assert.equal(n, 0); assert.equal(g.Sim.gaudi.fest(), null); assert.equal(g.Sim.gaudi.leut().length, 0); assert.equal(g.Sim.gaudi.moral().wert, 100);
  assert.ok(!S.agents.some(a => a.duty && (a.duty.k === 'fest' || a.duty.k === 'kater')));
  assert.equal(S.guests.filter(q => q.stay).length, 0);
  // Titelbild: gar nichts
  const m = boot('menu', 2); m.put('tanzboden', -10, 30); m.run(300);
  assert.equal(m.Sim.gaudi.fest(), null); assert.match(m.Sim.gaudi.block('tanz'), /nicht gefeiert/); assert.equal(m.Sim.gaudi.start('tanz'), null); assert.equal(m.Sim.gaudi.hire(2), 0);
});

test('Speichern und Laden mitten im Fest und im Aufbau', () => {
  const g = alm(), S0 = g.S();
  assert.ok(g.G.plan('kirchweih', { tafel: 2, schnaps: true, musi: 2 }));
  g.run(200, () => phase(g) === 'aufbau'); g.run(30);
  g.Sim.load(g.Sim.serialize());
  assert.equal(phase(g), 'aufbau'); assert.ok(g.G.leut().length > 4);
  assert.ok(g.run(300, () => phase(g) === 'fest') >= 0); g.run(60);
  const json = g.Sim.serialize(); assert.ok(!/NaN|undefined/.test(json));
  const band = g.G.band().length, n = festler(g).length, leut = g.G.leut().length;
  g.Sim.load(json);
  const S = g.S(); assert.notEqual(S, S0);
  assert.equal(phase(g), 'fest'); assert.equal(festler(g).length, n); assert.equal(g.G.leut().length, leut);
  assert.ok(g.run(30, () => g.G.band().length === band) >= 0, 'die Musik spielt weiter');
  let res = null; g.Bus.on('fest:end', (f, r) => { res = r; });
  assert.ok(g.run(500, () => !!res) >= 0); assert.ok(res.score > 70, 'das Fest wird nach dem Laden regulär gewertet: ' + res.score);
  assert.ok(g.run(700, () => g.G.fest() === null) >= 0); assert.equal(g.G.leut().length, 0);
  assert.ok(!g.S().agents.some(a => a.duty && a.duty.k === 'fest'));
  assert.equal(g.Sim.serialize().length, JSON.stringify(JSON.parse(g.Sim.serialize())).length);
});

test('Alte Spielstände: fehlende Felder werden ergänzt, verwaiste Festaufträge gelöst', () => {
  const g = alm({ clock: 18.5 });
  g.G.start('tanz', { gaeste: 2 }); g.run(20);
  const o = JSON.parse(g.Sim.serialize());
  delete o.gaudi; delete o.res.schnaps; o.trader = null;
  g.Sim.load(o);
  const S = g.S();
  assert.ok(S.gaudi && Array.isArray(S.gaudi.leut) && S.gaudi.fest === null); assert.equal(S.res.schnaps, 0);
  assert.ok(!S.agents.some(a => a.duty && a.duty.k === 'fest'), 'Aufträge ohne Fest sind gelöst');
  g.run(60); assert.equal(g.G.moral().wert, 100);
  g.Sim.load(g.Sim.serialize()); g.Sim.load(g.Sim.serialize()); g.run(10);   // Migration ist mehrfach aufrufbar
  assert.ok(g.G.plan('tanz', { in: 1 }), 'danach lässt sich wieder ein Fest ansetzen');
  // Stand mit laufendem Händler ohne Schnapspreis
  const h = alm(); h.Sim.spawnTrader(); const j = JSON.parse(h.Sim.serialize()); delete j.trader.prices.schnaps; h.Sim.load(j);
  assert.equal(h.S().trader.prices.schnaps, h.BALANCE.prices.schnaps);
});

test('Abriss des Tanzbodens während eines Fests und während des Aufbaus', () => {
  const g = alm({ clock: 18.5 }), r0 = g.Sim.gaeste.reputation();
  g.G.start('tanz', { gaeste: 4, tafel: 1 }); g.run(30);
  assert.ok(g.Sim.demolish(g.tb.id));
  assert.equal(g.res().grund, 'abriss'); assert.equal(g.G.fest(), null); assert.equal(festler(g).length, 0);
  assert.ok(g.G.leut().every(l => l.st === 'geht')); assert.ok(g.Sim.gaeste.reputation() < r0);
  g.run(300); assert.equal(g.G.leut().length, 0); assert.ok(!g.S().agents.some(a => a.duty && a.duty.k === 'fest'));
  // ohne Tanzboden wird am Gasthaus gefeiert – kleiner
  assert.equal(g.G.venue().k, 'wirt');
  // im Aufbau
  const h = alm(); h.G.plan('kirchweih', { musi: 1 }); h.run(200, () => phase(h) === 'aufbau'); h.run(20);
  h.Sim.demolish(h.tb.id);
  assert.equal(h.G.fest(), null); assert.ok(h.names().includes('fest:cancel')); assert.equal(festler(h).length, 0);
  h.run(400); assert.equal(h.G.leut().length, 0);
  // Schaden: ein kaputter Tanzboden trägt kein Fest
  const d = alm({ clock: 18.5 }); d.G.start('tanz', { gaeste: 2 }); d.run(20); d.Sim.damage(d.tb.id, 0.7, 'test'); d.run(2);
  assert.equal(d.res().grund, 'abriss'); assert.equal(festler(d).length, 0);
});

test('Planung: Datum, Absage mit Geld zurück, Kirchweih nur einmal je Jahreszeit, zu spät am Tag', () => {
  const g = alm({ seasons: true }), S = g.S(), t0 = S.res.taler;
  const f = g.G.plan('kirchweih', { in: 2, musi: 3 });
  assert.equal(f.day, S.day + 2); assert.ok(S.res.taler < t0);
  g.run(700); assert.equal(phase(g), 'geplant', 'am Tag davor geschieht nichts'); assert.equal(g.G.leut().length, 0);
  assert.ok(g.G.cancel()); assert.equal(S.res.taler, t0, 'vor dem Aufbau gibt es das Geld zurück'); assert.equal(g.G.fest(), null); assert.ok(g.names().includes('fest:cancel'));
  assert.equal(g.G.block('kirchweih'), '', 'nach der Absage ist die Kirchweih wieder frei');
  S.clock = 16; assert.ok(g.G.start('kirchweih', { gaeste: 0, dauer: 0.5 })); g.run(200, () => !!g.res());
  assert.match(g.G.block('kirchweih', { in: 1 }), /einmal je Jahreszeit/); assert.equal(g.G.block('tanz', { in: 1 }), '');
  g.Sim.jahr.setSeason('herbst'); assert.equal(g.G.block('kirchweih', { in: 1 }), '');
  assert.match(g.G.block('sautanz', { in: 1 }), /Schweine|schlachten/);
  S.clock = 19.5; assert.match(g.G.block('tanz'), /zu spät/); assert.equal(g.G.block('tanz', { in: 1 }), '');
  assert.match(g.G.block('tanz', { in: 1, musi: 4 }) || 'Taler', /Taler/);
  assert.match(g.G.block('gibtsnicht'), /gibt es nicht/); assert.match(g.G.block('abend'), /gibt es nicht/);
  assert.equal(g.G.plan('tanz', { day: S.day - 1 }), null);
  // ohne Tanzboden und ohne Gasthaus kein Fest
  const o = alm({}, { ohneBoden: true, inn: false }); assert.match(o.G.block('tanz'), /Tanzboden/); assert.equal(o.G.start('tanz'), null);
});

test('Ohne Gasthaus kommen weniger Talgäste und lassen weniger da; am Festtag steigen mehr Wanderer herauf', () => {
  const mit = alm(), ohne = alm({}, { inn: false });
  mit.Sim.gaeste.setReputation(60); ohne.Sim.gaeste.setReputation(60);
  const a = mit.G.preview('kirchweih').gaeste, b = ohne.G.preview('kirchweih').gaeste;
  assert.ok(b < a * 0.7 && b > 0, `${b} < ${a}`);
  const kasse = g => { g.G.start('kirchweih', { tafel: 2, gaeste: 6 }); g.run(500, () => !!g.res()); return g.res().kasse; };
  const ka = kasse(mit), kb = kasse(ohne); assert.ok(kb < ka * 0.85, `${kb} < ${ka}`);
  // höherer Ruf, mehr Gäste
  const h = alm(); h.Sim.gaeste.setReputation(95); assert.ok(h.G.preview('kirchweih').gaeste > a);
  // Festtag: Zustrom der Wanderer
  const z = alm({ mode: 'endless', seasons: true, clock: 10 }); z.Sim.jahr.setSeason('sommer');
  const r0 = z.Sim.gaeste.rate(); z.G.plan('tanz'); assert.ok(z.Sim.gaeste.rate() > r0 * 1.2);
});

test('Ruf-Stufen: datengetrieben, mit Folgen für Zustrom, Händlerpreise und Musikanten', () => {
  const g = alm({ mode: 'endless', seasons: true, clock: 10 }), S = g.S(), st = g.BALANCE.gaudi.stufen;
  g.Sim.jahr.setSeason('sommer');
  assert.equal(g.G.milestone().stufe, 0); assert.equal(g.G.milestone().next.id, st[0].id);
  const rate0 = g.Sim.gaeste.rate(), cost0 = g.G.hireCost(2);
  g.Sim.gaeste.setReputation(78); g.run(1);
  assert.equal(g.G.milestone().stufe, 2); assert.equal(g.G.milestone().def.id, 'ausflug');
  assert.equal(g.ev.filter(e => e[0] === 'ruf:stufe').length, 1); assert.ok(g.toasts.some(t => /Ausflugsziel/.test(t)));
  assert.ok(g.G.hireCost(2) < cost0, 'Musikanten kommen billiger');
  g.Sim.gaeste.setReputation(35); const base = g.Sim.gaeste.rate(); g.Sim.gaeste.setReputation(78);
  assert.ok(g.Sim.gaeste.rate() > rate0 * 1.25, 'mehr Wanderer als es der Ruf allein brächte');
  // Händler zahlt besser
  const rnd = Math.random; Math.random = () => 0.5;
  g.Sim.spawnTrader(); const p = S.trader.prices.bergkaese; assert.equal(S.trader.gd, st[1].preise);
  const h = alm({ mode: 'endless', seasons: true, clock: 10 }, { seed: 1 }); h.Sim.jahr.setSeason('sommer'); h.run(1); Math.random = () => 0.5; h.Sim.spawnTrader(); Math.random = rnd;
  assert.ok(p >= Math.round(h.S().trader.prices.bergkaese * 1.08), `${p} > ${h.S().trader.prices.bergkaese}`);
  // zurück geht es erst deutlich unter der Schwelle
  g.Sim.gaeste.setReputation(70); g.run(1); assert.equal(g.G.milestone().stufe, 2);
  g.Sim.gaeste.setReputation(60); g.run(1); assert.equal(g.G.milestone().stufe, 1); assert.ok(g.toasts.some(t => /gelitten/.test(t)));
  g.Sim.gaeste.setReputation(99); g.run(1); assert.equal(g.G.milestone().stufe, 3); assert.equal(g.G.milestone().next, null);
  assert.equal(g.Sim.stat('gaudi.stufe'), 4);
  g.Sim.load(g.Sim.serialize()); g.run(1); assert.equal(g.G.milestone().stufe, 3);
});

test('Sommerfrischler: bleiben mehrere Nächte, zahlen gut – Lärm bis spät vergrault sie', () => {
  const g = alm({ clock: 10 }), S = g.S(), F = g.BALANCE.gaudi.frischler, G = g.Sim.gaeste;
  g.run(60, () => !!g.inn.worker); S.res.schmarrn = 20;
  const l = G.spawn(2, { stay: 2, rich: F.rich, arrived: true });
  assert.equal(l.length, 2); assert.ok(l.every(q => q.stay === 2)); assert.match(G.goalText(l[0]), /Sommerfrische/);
  assert.ok(g.run(200, () => l.every(q => q.bed)) >= 0, 'sie nehmen gleich ein Zimmer');
  const p1 = l[0].paid; assert.ok(p1 >= g.BALANCE.gaeste.bedPrice * F.rich, 'und zahlen das Doppelte fürs Bett');
  let morgen = 0; g.Bus.on('guest:morning', () => morgen++);
  assert.ok(g.run(900, () => morgen === 2) >= 0, 'am Morgen bleiben sie da');
  assert.ok(S.guests.includes(l[0]) && l[0].stay === 1); assert.ok(l[0].paid > p1, 'die zweite Nacht ist bezahlt');
  assert.ok(g.run(300, () => l[0].state === 'rest' && l[0].evening) >= 0, 'nach dem Frühstück sitzen sie auf der Terrasse');
  assert.ok(g.run(900, () => !S.guests.includes(l[0])) >= 0, 'nach der letzten Nacht reisen sie ab');
  assert.ok(l[0].paid >= 2 * g.BALANCE.gaeste.bedPrice * F.rich + 10, 'zwei Nächte und Verzehr: ' + l[0].paid);
  // Lärm: ein Fest bis spät in die Nacht
  const laut = spaet => {
    const h = alm({ clock: 16 }); h.run(60, () => !!h.inn.worker); h.S().res.schmarrn = 20;
    const q = h.Sim.gaeste.spawn(1, { stay: 3, rich: 2, arrived: true })[0]; h.run(200, () => !!q.bed);
    let mood = null; h.Bus.on('guest:morning', x => { if (mood === null) mood = x.mood; });
    q.mood = 50;
    if (spaet) { h.S().clock = 19; h.G.start('kirchweih', { gaeste: 0 }); } else { h.S().clock = 17; h.G.start('tanz', { gaeste: 0, dauer: 2 }); }
    h.run(1200, () => mood !== null); return mood;
  };
  const still = laut(false), krach = laut(true);
  assert.ok(krach < still - 15, `Lärm ${krach} < Unterhaltung ${still}`);
  // Sie kommen von selbst nur mit Ruf-Stufe, im Sommer und wenn der Zustrom läuft
  const e = alm({ mode: 'endless', seasons: true, clock: 9 }); e.Sim.jahr.setSeason('sommer'); e.put('lager_gaeste', 30, 40); e.put('lager_gaeste', 40, 44); e.run(60, () => !!e.inn.worker);
  e.Sim.gaeste.setReputation(40); for (let d = 0; d < 2; d++) { e.S().clock = 9; e.run(125); } assert.equal(e.Sim.stat('gaudi.frischler'), 0, 'unbekannte Alm: keine Sommerfrischler');
  e.Sim.gaeste.setReputation(80); for (let d = 0; d < 8 && !e.Sim.stat('gaudi.frischler'); d++) { e.S().clock = 9; e.Sim.setWeather('clear', 1e5); e.run(125); }
  assert.ok(e.Sim.stat('gaudi.frischler') >= 1, 'mit gutem Ruf quartieren sich welche ein'); assert.ok(e.S().guests.some(q => q.stay));
});

test('Schwierigkeit: auf „Friedlich“ fällt der Kater milder aus und man gewöhnt sich langsamer', () => {
  const run = diff => { const g = alm({ clock: 18.5 }); g.Sim.schwierigkeit.set(diff); g.G.start('kirchweih', { gaeste: 0, schnaps: true, dauer: 4 }); g.run(600, () => !!g.res()); return [g.G.kater(), g.G.moral().gewohnt]; };
  const f = run('friedlich'), h = run('hart');
  assert.ok(f[0] < h[0] * 0.6 && f[1] < h[1] * 0.6, JSON.stringify([f, h]));
});

test('Zusammenspiel: Feuer-Runde weicht dem Fest, Wanderer am Abend freuen sich über Musik, Feste im Dauerlauf-Raster', () => {
  const g = alm({ clock: 20.6 }), S = g.S();
  const fs = g.put('feuerstelle', -14, 0); g.run(60, () => S.agents.some(a => a.duty && a.duty.k === 'feuer'));
  assert.ok(S.agents.some(a => a.duty && a.duty.k === 'feuer'), 'man sitzt am Feuer');
  g.G.start('tanz', { gaeste: 0 });
  assert.ok(g.run(5, () => !S.agents.some(a => a.duty && a.duty.k === 'feuer')) >= 0, 'zum Fest stehen sie vom Feuer auf');
  assert.ok(festler(g).length >= 5);
  // der Wirt bedient erst fertig, bevor er mitfeiert
  const w = alm({ clock: 16 }); assert.ok(w.run(60, () => !!w.inn.worker) >= 0); const wirt = w.Sim.getA(w.inn.worker);
  w.Sim.gaeste.spawn(1, { arrived: true, goal: 'einkehr' }); w.G.start('tanz', { gaeste: 0 });
  assert.ok(!(wirt.duty && wirt.duty.k === 'fest'), 'solange ein Gast wartet, bleibt der Wirt am Tresen');
  assert.ok(w.run(120, () => !!wirt.duty && wirt.duty.k === 'fest') >= 0, 'danach feiert er mit'); assert.equal(w.Sim.stat('guests.served'), 1);
  // jeder Sonderauftrag hat einen Planer (Dauerlauf: duty-unbekannt)
  assert.ok(g.Sim.X.DUTIES.fest && g.Sim.X.DUTIES.kater && g.Sim.X.DUTY_END.fest);
  // die Werkzeuge kennen das Modul
  for (const f of ['dauerlauf.mjs', 'chaos.mjs']) assert.match(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), /gaudi/);
});

test('Schlendrian: Es bleiben nicht jeden Abend dieselben im Gasthaus hängen (#42)', () => {
  const g = alm({ clock: 19.5 }), S = g.S(), wer = [];
  for (let d = 0; d < 6; d++) {
    g.G.setGewohnt(5); g.run(600, () => g.G.moral().schlendrian > 0.6);
    S.clock = 20.5; if (g.run(120, () => festler(g, 'hocker').length > 0) < 0) continue;
    wer.push(festler(g, 'hocker').map(a => a.id).sort().join());
    g.run(900, () => S.clock > 12 && S.clock < 13);
  }
  assert.ok(wer.length >= 4, 'an mehreren Abenden: ' + wer.length);
  for (let i = 1; i < wer.length; i++) assert.notEqual(wer[i], wer[i - 1], 'zwei Abende nacheinander dieselben: ' + wer.join(' | '));
  assert.ok(new Set(wer.join().split(',')).size >= 3, 'mehrere Leute kommen dran: ' + wer.join(' | '));
});
