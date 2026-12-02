// Tests für das Ereignismodul (src/23_ereignisse.js): Hochwasser, Lawine/Mure, Feuer mit Eimerkette,
// Krankheit, Viehseuche, Hunger, Zufallssteuerung, Speichern/Laden.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const WORK = /Fällt|Sägt|Melkt|Rührt|Pflückt|Kocht|Holt Milch|Geht zum Baum|Geht zum Holunder/;
const alm = (extra) => Object.assign({}, ALM, extra);
// menschenleere Alm (auch ohne Zuzug) – für Brände, die niemand löschen soll
const leer = () => { const g = boot(alm({ agents: [], knechte: 0, cows: 0 })); g.S().immT = 1e9; return g; };
const listen = (g, names) => { const log = []; for (const n of names) g.Bus.on(n, (a, b) => log.push([n, a, b])); return log; };
const hp = (g, b) => g.Sim.hpOf(b);
const byType = (g, t) => g.S().buildings.find(b => b.type === t);
const major = g => g.S().ev.list.filter(e => g.Sim.events.DEFS[e.k].major).length;

test('Jedes Ereignis lässt sich per trigger auslösen und taucht in active() auf', () => {
  for (const k of ['flood', 'avalanche', 'fire', 'plague', 'cattlePlague', 'famine']) {
    const g = boot(alm()), log = listen(g, ['event:start', 'event:warn']);
    const e = g.Sim.events.trigger(k, { warn: 0, id: k === 'avalanche' ? byType(g, 'sennerei').id : undefined });
    assert.ok(e, k + ' liefert ein Ereignis');
    assert.equal(e.k, k);
    assert.ok(log.some(l => l[0] === 'event:start' && l[1].k === k), k + ': event:start');
    const a = g.Sim.events.active(k);
    assert.equal(a.length, 1); assert.ok(a[0].name && typeof a[0].text === 'string', k + ' hat Namen und Text');
    assert.ok(g.Sim.events.is(k));
    assert.ok(Number.isFinite(e.x) && Number.isFinite(e.z), k + ' hat einen Ort für den Kamerasprung');
    g.run(20);
    JSON.parse(g.Sim.serialize());   // Zustand bleibt reines JSON
  }
  const g = boot(alm());
  assert.equal(g.Sim.events.trigger('gibtsnicht'), null);
  assert.equal(boot(alm({ cows: 0 })).Sim.events.trigger('cattlePlague'), null, 'ohne Kühe keine Viehseuche');
});

test('Vorwarnung: erst event:warn mit Meldung, nach Ablauf der Frist event:start', () => {
  const g = boot(alm()), log = listen(g, ['event:start', 'event:warn', 'event:end']);
  const e = g.Sim.events.trigger('flood', { warn: 30 });
  assert.equal(e.phase, 'warn');
  assert.ok(log.some(l => l[0] === 'event:warn') && !log.some(l => l[0] === 'event:start'));
  assert.ok(g.toasts.some(t => /Hochwasser droht/.test(t)));
  assert.equal(g.Sim.events.is('flood'), false, 'läuft noch nicht');
  g.run(20); assert.equal(g.S().ev.list[0].phase, 'warn'); assert.ok(g.S().buildings.every(b => hp(g, b) === 1));
  g.run(12); assert.equal(g.S().ev.list[0].phase, 'run');
  assert.ok(g.run(200, () => !g.Sim.events.active().length) >= 0, 'das Hochwasser geht vorbei');
  assert.ok(log.some(l => l[0] === 'event:end'));
});

test('Hochwasser trifft nur bachnahe Gebäude, nimmt Vorräte mit; Uferverbau schützt', () => {
  const run = shore => {
    const g = boot(alm({ res: { taler: 100, bretter: 60, proviant: 500, sirup: 20, holunder: 10 } }));
    const nah = g.put('sudhuette', g.Terrain.streamX(0) - 8, 0), fern = byType(g, 'almhaus');
    assert.ok(g.Sim.events.flooded(nah.x, nah.z) > 0, 'die Hütte steht im Überschwemmungsgebiet');
    assert.equal(g.Sim.events.flooded(fern.x, fern.z), 0);
    if (shore) { assert.equal(g.Sim.events.shore(nah.id), true); assert.equal(g.S().res.bretter, 60 - g.BALANCE.events.flood.shoreCost.bretter); assert.equal(g.Sim.events.shore(nah.id), false, 'nur einmal'); }
    const others = g.S().buildings.filter(b => b !== nah && g.Sim.events.flooded(b.x, b.z) === 0 && Math.abs(b.x - g.Terrain.streamX(b.z)) > 25);
    assert.ok(others.length >= 8);
    g.Sim.events.trigger('flood', { warn: 0 });
    let peak = 0; g.run(200, () => { peak = Math.max(peak, g.Sim.events.floodLevel()); return !g.Sim.events.active().length; });
    assert.ok(peak > 0.95, 'der Pegel steigt bis zum Höchststand');
    assert.equal(g.Sim.events.floodLevel(), 0);
    assert.ok(others.every(b => hp(g, b) === 1), 'bachferne Gebäude bleiben heil');
    return { g, nah, dmg: 1 - hp(g, nah), sirup: g.S().res.sirup };
  };
  const a = run(false), b = run(true);
  assert.ok(a.dmg > 0.2, `bachnahes Gebäude wird deutlich beschädigt (${a.dmg.toFixed(2)})`);
  assert.ok(a.sirup < 20, 'Vorräte gehen verloren');
  assert.ok(a.g.toasts.some(t => /fortgerissen/.test(t)));
  assert.ok(b.dmg < a.dmg * 0.5, `Uferverbau mindert den Schaden (${b.dmg.toFixed(2)} statt ${a.dmg.toFixed(2)})`);
  assert.ok(b.sirup > a.sirup, 'und die Verluste');
  assert.ok(a.g.Sim.repair(a.nah.id), 'der Schaden lässt sich reparieren');
});

test('Lawine/Mure: Schutzwald hält sie auf, ohne Wald trifft sie mit voller Wucht', () => {
  const run = fell => {
    const g = boot(alm({ agents: [], knechte: 0, cows: 0 }));
    const b = g.put('wohnhuette', -4, -93), safe = byType(g, 'almhaus');
    const hz = g.Sim.events.hazard(b.id);
    assert.ok(hz.risk > 0.5, 'Hanglage unter dem Steilhang ist gefährdet: ' + hz.risk);
    assert.equal(g.Sim.events.hazard(safe.id).risk, 0, 'das Almhaus auf der Wiese nicht');
    assert.ok(hz.forest > 0.8, 'dichter Wald am Hang: ' + hz.forest);
    if (fell) g.World.trees.forEach((t, i) => { if (i < g.World.playTreeCount && Math.hypot(t.x - b.x, t.z - b.z) < 110) g.S().trees[i] = 1e6; });
    const after = g.Sim.events.hazard(b.id);
    const e = g.Sim.events.trigger('avalanche', { id: b.id, warn: 25 });
    assert.equal(e.phase, 'warn'); assert.ok(g.toasts.some(t => /grollt/.test(t)), 'Vorwarnung: Grollen');
    assert.ok(e.path.length > 5, 'Sturzbahn vom Hang zum Gebäude');
    const id = b.id; g.run(200, () => !g.Sim.events.active().length);
    assert.equal(g.Sim.events.active().length, 0);
    assert.equal(hp(g, safe), 1);
    const now = g.Sim.getB(id);
    return { g, forest: after.forest, dmg: now ? 1 - hp(g, now) : 1 };
  };
  const wald = run(false), kahl = run(true);
  assert.ok(kahl.forest < 0.3, 'abgeholzt: kaum Schutzwald übrig (' + kahl.forest + ')');
  assert.ok(kahl.dmg >= 0.5, `ohne Schutzwald schwerer Schaden (${kahl.dmg.toFixed(2)})`);
  assert.ok(wald.dmg < kahl.dmg * 0.4, `mit Schutzwald viel weniger (${wald.dmg.toFixed(2)} gegen ${kahl.dmg.toFixed(2)})`);
  assert.ok(wald.g.toasts.some(t => /Schutzwald/.test(t)));
  // ohne Angabe sucht sich die Mure das am stärksten gefährdete Gebäude; gibt es keines, passiert nichts
  const g = boot(alm());
  assert.equal(g.Sim.events.trigger('avalanche'), null, 'auf der flachen Alm droht keine Mure');
});

test('Feuer: richtet laufend Schaden an und zerstört unbekämpft das Gebäude', () => {
  const g = leer(), log = listen(g, ['fire:start', 'fire:out', 'building:destroyed']);
  const b = byType(g, 'sennerei'), id = b.id;
  assert.equal(g.Sim.events.ignite(id, 'brandstiftung'), true);
  assert.equal(g.Sim.events.ignite(id), false, 'brennt schon');
  assert.ok(b.fire > 0); assert.deepEqual(g.Sim.events.burning().map(q => q.id), [id]);
  assert.equal(log[0][0], 'fire:start'); assert.equal(log[0][2], 'brandstiftung');
  g.run(30); const h1 = hp(g, b); assert.ok(h1 < 1, 'Schaden nach 30 s');
  g.run(30); assert.ok(hp(g, b) < h1, 'der Schaden wächst');
  assert.ok(g.run(400, () => !g.Sim.getB(id)) >= 0, 'ohne Löschen brennt das Gebäude nieder');
  assert.ok(log.some(l => l[0] === 'building:destroyed') && log.some(l => l[0] === 'fire:out' && l[2] === 'destroyed'));
  const weide = byType(g, 'weide'); assert.equal(g.Sim.events.ignite(weide.id), false, 'eine Weide brennt nicht');
  // Almhaus, Kapelle und Stadel brennen aus, bleiben aber als Ruine stehen
  const almhaus = byType(g, 'almhaus'); g.BALANCE.events.fire.spread = 0; g.Sim.events.ignite(almhaus.id);
  assert.ok(g.run(600, () => !(almhaus.fire > 0)) >= 0); assert.ok(g.Sim.getB(almhaus.id) && hp(g, almhaus) < 0.1);
  g.run(5); assert.equal(g.Sim.events.active('fire').length, 0);
});

test('Feuer springt auf Nachbargebäude über', () => {
  const g = leer();
  g.BALANCE.events.fire.spread = 0.4;
  const a = g.put('wohnhuette', 60, 40), p = g.findSpot('wohnhuette', a.x + 9, a.z), b = g.Sim.place('wohnhuette', p[0], p[1], 0, { free: true, instant: true });
  const far = byType(g, 'kapelle');
  g.Sim.events.ignite(a.id);
  assert.ok(g.run(90, () => b.fire > 0) >= 0, 'das Feuer greift auf die Nachbarhütte über');
  assert.ok(g.toasts.some(t => /übergesprungen/.test(t)));
  assert.ok(!(far.fire > 0), 'weit entfernte Gebäude fangen kein Feuer');
});

test('Eimerkette: Bewohner löschen mit Wasser vom Bach und arbeiten danach wieder', () => {
  const g = boot(alm()), log = listen(g, ['fire:out', 'fire:douse']);
  g.run(60);
  const stall = byType(g, 'stall'), before = g.Sim.stat('produced.bretter');
  g.Sim.events.ignite(stall.id, 'blitz');
  const crew = g.S().agents.filter(a => a.duty && a.duty.k === 'loeschen');
  assert.ok(crew.length >= 3, 'mehrere Leute lassen die Arbeit liegen: ' + crew.length);
  let eimer = false, amBach = false;
  const t = g.run(400, () => {
    for (const a of g.S().agents) { if (a.carry === 'eimer') eimer = true; if (a.duty && Math.abs(a.x - g.Terrain.streamX(a.z)) < 4.5) amBach = true; }
    return !g.Sim.events.burning().length;
  });
  assert.ok(t >= 0, 'das Feuer wird gelöscht');
  assert.ok(eimer && amBach, 'sie holen Eimer voll Wasser am Bachufer');
  assert.ok(log.some(l => l[0] === 'fire:out' && l[2] === 'crew'), 'fire:out (crew)');
  assert.ok(log.filter(l => l[0] === 'fire:douse').length >= 3);
  assert.equal(g.Sim.stat('ev.fire.out'), 1);
  assert.ok(g.Sim.getB(stall.id) && hp(g, stall) < 1 && hp(g, stall) > 0.3, 'das Gebäude ist angesengt, steht aber: ' + hp(g, stall));
  g.run(2);
  assert.equal(g.Sim.events.active('fire').length, 0);
  assert.ok(g.S().agents.every(a => !a.duty && a.carry !== 'eimer'), 'niemand hängt in der Eimerkette fest');
  assert.ok(g.S().agents.filter(a => a.job).length >= 4, 'die Leute haben ihre Stellen behalten');
  assert.ok(g.run(300, () => g.Sim.stat('produced.bretter') > before + 2 && g.S().agents.some(a => WORK.test(a.status))) >= 0, 'danach wird wieder gearbeitet');
});

test('Eimerkette: je näher der Bach, desto schneller ist das Feuer aus', () => {
  const dauer = dx => {
    const g = boot(alm({ cows: 0 })); g.BALANCE.events.fire.spread = 0;
    const b = g.put('sudhuette', g.Terrain.streamX(-40) - dx, -40);
    for (const a of g.S().agents) { a.x = b.x - 6 + Math.random() * 3; a.z = b.z + 8 + Math.random() * 3; a.plan = []; }
    g.Sim.events.ignite(b.id);
    const t = g.run(600, () => !(b.fire > 0) || !g.Sim.getB(b.id));
    return g.Sim.getB(b.id) && t >= 0 ? t : 1e9;
  };
  const nah = dauer(10), fern = dauer(40);
  assert.ok(nah < 1e9, 'am Bach wird gelöscht');
  assert.ok(nah < fern, `nah ${nah.toFixed(0)} s, fern ${fern.toFixed(0)} s`);
});

test('Eimerkette geht der Nachtruhe vor', () => {
  const g = boot(alm({ clock: 23 }));
  assert.ok(g.run(120, () => g.S().agents.every(a => a.asleep)) >= 0, 'alle schlafen');
  const b = byType(g, 'wohnhuette'); g.Sim.events.ignite(b.id);
  g.run(3);
  assert.ok(g.S().agents.filter(a => !a.asleep && a.duty && a.duty.k === 'loeschen').length >= 3, 'die Schläfer springen aus den Betten');
  assert.ok(g.run(400, () => !g.Sim.events.burning().length) >= 0);
  assert.ok(g.Sim.isNight());
  assert.ok(g.run(60, () => g.S().agents.every(a => a.asleep)) >= 0, 'danach legen sie sich wieder hin');
});

test('Regen dämpft das Feuer und löscht es schließlich', () => {
  const run = rain => {
    const g = leer(); g.BALANCE.events.fire.spread = 0;
    const b = byType(g, 'sennerei'); g.Sim.events.ignite(b.id);
    if (rain) { g.Sim.setWeather('storm', 1e9); g.S().weather.rain = 1; }
    g.run(40);
    return { g, b, fire: b.fire || 0, hp: hp(g, b) };
  };
  const dry = run(false), wet = run(true);
  assert.ok(dry.fire > g0(), 'trocken wächst das Feuer');
  assert.ok(wet.fire < dry.fire * 0.6, `im Regen bleibt es klein (${wet.fire.toFixed(2)} gegen ${dry.fire.toFixed(2)})`);
  assert.ok(wet.hp > dry.hp, 'und richtet weniger Schaden an');
  const log = listen(wet.g, ['fire:out']);
  assert.ok(wet.g.run(200, () => !(wet.b.fire > 0)) >= 0, 'starker Regen löscht das Feuer');
  assert.equal(log[0][2], 'rain'); assert.ok(wet.g.Sim.getB(wet.b.id), 'das Gebäude steht noch');
  function g0() { return dry.g.BALANCE.events.fire.start; }
});

test('Blitzschlag und Funkenflug der Feuerstelle (Endlosspiel, starker Wind)', () => {
  const g = boot(alm({ mode: 'endless', agents: [], knechte: 0, cows: 0 })), strikes = listen(g, ['lightning']);
  assert.ok(g.Sim.events.trigger('fire', { cause: 'blitz' }));
  assert.equal(strikes.length, 1, 'der Blitz ist zu sehen'); assert.ok(g.toasts.some(t => /Blitz/.test(t)));
  // Feuerstelle (baut das Modul „komfort“): brennt sie bei starkem Wind, fliegen Funken
  const h = boot(alm({ mode: 'endless', agents: [], knechte: 0, cows: 0 })), E = h.BALANCE.events;
  if (!h.BUILDINGS.feuerstelle || h.BUILDINGS.feuerstelle.future) h.BUILDINGS.feuerstelle = { name: 'Feuerstelle', size: [3, 3], h: 1, cost: {}, buildTime: 1, open: true, desc: '' };
  const hut = byType(h, 'wohnhuette'), p = h.findSpot('feuerstelle', hut.x + 7, hut.z), f = h.Sim.place('feuerstelle', p[0], p[1], 0, { free: true, instant: true });
  f.lit = true; E.grace = 0; h.S().ev.cool = 0; E.chance = { flood: 0, lightning: 0, sparks: 50, avalanche: 0, cattle: 0, plague: 0 };
  h.Sim.setWeather('clear', 1e9); h.run(120);
  assert.equal(h.Sim.events.burning().length, 0, 'bei ruhigem Wetter passiert nichts');
  h.Sim.setWeather('brewing', 1e9); h.S().weather.wind = 1.6;
  assert.ok(h.run(200, () => h.Sim.events.burning().length > 0) >= 0, 'bei starkem Wind springt ein Funke über');
  assert.ok(h.toasts.some(t => /Funkenflug/.test(t))); assert.ok(!(f.fire > 0), 'die Feuerstelle selbst gilt nicht als Brand');
  f.lit = false; const n = h.Sim.stat('ev.fire'); h.Sim.events.burning().forEach(b => h.Sim.events.extinguish(b.id)); h.run(5); h.S().ev.cool = 0; h.run(300);
  assert.equal(h.Sim.stat('ev.fire'), n, 'eine kalte Feuerstelle zündet nichts an');
});

test('Speichern und Laden während eines Brandes', () => {
  const g = boot(alm()); g.run(30);
  const stall = byType(g, 'stall'); g.Sim.events.ignite(stall.id); g.run(8);
  assert.ok(g.S().agents.some(a => a.duty && a.duty.k === 'loeschen'));
  const json = g.Sim.serialize(), fire = stall.fire;
  const h = boot(alm({ agents: [], knechte: 0, cows: 0 }), 7); h.Sim.load(json);
  const st = h.Sim.getB(stall.id);
  assert.equal(st.fire, fire); assert.equal(h.Sim.events.burning().length, 1); assert.equal(h.Sim.events.active('fire').length, 1);
  assert.ok(h.S().agents.some(a => a.duty && a.duty.k === 'loeschen'), 'die Eimerkette läuft weiter');
  assert.ok(h.run(400, () => !h.Sim.events.burning().length) >= 0, 'und löscht nach dem Laden');
  h.run(2); assert.ok(h.S().agents.every(a => !a.duty)); assert.equal(h.Sim.events.active().length, 0);
  // alte Spielstände ohne Ereignisfelder werden ergänzt
  const old = JSON.parse(json); delete old.ev; delete old.res.medizin; for (const b of old.buildings) delete b.fire; for (const a of old.agents) { a.duty = null; a.plan = []; }
  h.Sim.load(old); assert.deepEqual(h.S().ev.list, []); assert.equal(h.S().res.medizin, 0); h.run(30);
  h.Sim.load(JSON.parse(h.Sim.serialize())); h.run(5);
});

test('Krankheit: Kranke arbeiten nicht, liegen daheim, stecken an und genesen', () => {
  const g = boot(alm()), log = listen(g, ['agent:sick', 'agent:cured']);
  g.run(60); g.BALANCE.events.plague.house = 0.2;
  const knechte = g.S().agents.filter(a => a.base === 'knecht'), a = knechte.find(q => q.job), mate = knechte.find(q => q !== a && q.home === a.home);
  assert.ok(a && mate, 'ein Knecht mit Stelle und Mitbewohner');
  const job = g.Sim.getB(a.job);
  g.Sim.events.trigger('plague', { warn: 0, ids: [a.id], severe: false });
  assert.ok(a.sick > 0); assert.deepEqual(g.Sim.events.sick().map(q => q.id), [a.id]);
  assert.equal(a.job, null, 'die Stelle wird frei'); assert.notEqual(job.worker, a.id);
  let worked = false, bed = false, caught = false;
  const t = g.run(1500, () => {
    for (const q of g.S().agents) if (q.sick > 0 && (WORK.test(q.status) || q.job)) worked = true;
    if (a.sick > 0 && a.asleep && /krank im Bett/.test(a.status)) bed = true;
    if (mate.sick > 0) caught = true;
    return !(a.sick > 0);
  });
  assert.ok(t >= 0, 'der Kranke wird mit der Zeit gesund');
  assert.equal(worked, false, 'Kranke arbeiten nicht');
  assert.ok(bed, 'er liegt daheim im Bett'); assert.ok(caught, 'der Mitbewohner steckt sich an');
  assert.ok(log.some(l => l[0] === 'agent:cured' && l[1] === a));
  assert.ok(g.run(2500, () => !g.Sim.events.sick().length && !g.Sim.events.active('plague').length) >= 0, 'das Fieber klingt ab');
  assert.ok(g.run(900, () => !g.Sim.isNight() && !a.duty && !a.asleep && g.S().buildings.every(b => !g.BUILDINGS[b.type].worker || b.worker) && g.S().agents.some(q => WORK.test(q.status))) >= 0, 'danach sind alle Stellen wieder besetzt, der Genesene ist auf den Beinen');
  assert.equal(g.S().agents.length, 6, 'bei leichtem Verlauf stirbt niemand');
});

test('Krankheit: gute Verpflegung und Medizin beschleunigen die Genesung', () => {
  const dauer = (ration, med) => {
    const g = boot(alm({ ration, res: { taler: 100, proviant: 900, medizin: med } })); g.BALANCE.events.plague.house = 0; g.BALANCE.events.plague.close = 0;
    const a = g.S().agents.find(q => q.base === 'knecht');
    g.Sim.events.trigger('plague', { warn: 0, ids: [a.id], severe: false }); a.sick = 240;
    const t = g.run(2000, () => !(a.sick > 0));
    return { t, med: g.S().res.medizin };
  };
  const karg = dauer(0, 0), ueppig = dauer(2, 0), medizin = dauer(1, 2);
  assert.ok(karg.t > 0 && ueppig.t > 0 && medizin.t > 0);
  assert.ok(ueppig.t < karg.t * 0.75, `üppig ${ueppig.t.toFixed(0)} s, karg ${karg.t.toFixed(0)} s`);
  assert.ok(medizin.t < ueppig.t * 0.6, `mit Medizin ${medizin.t.toFixed(0)} s`);
  assert.equal(medizin.med, 1, 'eine Dosis wird verbraucht');
  // Medizin gibt es beim Händler
  const g = boot(alm()); g.Sim.spawnTrader(); g.run(200, () => g.S().trader && g.S().trader.state === 'waiting');
  assert.equal(g.Sim.buy('medizin', 2), 2); assert.equal(g.S().res.medizin, 2); assert.equal(g.S().res.taler, 100 - 2 * g.BALANCE.buy.medizin);
});

test('Krankheit: im schlimmen Fall stirbt jemand – Vroni und Sepp nie; Medizin rettet', () => {
  const g = boot(alm({ res: { taler: 100, proviant: 0 } })), log = listen(g, ['agent:died']);
  g.BALANCE.events.plague.house = 0; g.BALANCE.events.plague.close = 0;
  const k = g.S().agents.find(a => a.base === 'knecht'), vroni = g.S().agents.find(a => a.base === 'vroni'), sepp = g.S().agents.find(a => a.base === 'sepp');
  g.Sim.events.trigger('plague', { warn: 0, ids: [k.id, vroni.id, sepp.id], severe: true });
  assert.equal(g.Sim.events.sick().length, 3);
  g.run(g.BALANCE.events.plague.crisisWarn + 5);
  assert.ok(g.toasts.some(t => t.includes(k.name) && /sehr schlecht/.test(t)), 'Warnung vor dem Tod');
  assert.ok(g.S().agents.includes(k), 'noch lebt er');
  g.run(g.BALANCE.events.plague.crisisEnd);
  assert.ok(!g.S().agents.includes(k), 'hungrig und ohne Medizin stirbt der Knecht');
  assert.equal(log.length, 1); assert.equal(g.Sim.stat('ev.deaths'), 1);
  g.run(3000, () => !g.Sim.events.sick().length);
  assert.ok(g.S().agents.includes(vroni) && g.S().agents.includes(sepp), 'Vroni und Sepp überleben immer');
  assert.ok(byType(g, 'holzfaeller').worker !== k.id, 'seine Stelle ist frei geworden');
  // mit Medizin im Haus übersteht auch ein schwerer Fall das Fieber
  const h = boot(alm({ res: { taler: 100, proviant: 0, medizin: 1 } })); h.BALANCE.events.plague.house = 0; h.BALANCE.events.plague.close = 0;
  const q = h.S().agents.find(a => a.base === 'knecht');
  h.Sim.events.trigger('plague', { warn: 0, ids: [q.id], severe: true });
  assert.ok(h.run(3000, () => !h.Sim.events.sick().length) >= 0); assert.ok(h.S().agents.includes(q)); assert.equal(h.S().res.medizin, 0);
});

test('Viehseuche: kranke Kühe geben keine Milch, stecken Stallgenossen an; absondern, behandeln, notschlachten', () => {
  const g = boot(alm()); g.BALANCE.events.cattle.spread = 0.3;
  g.run(30);
  const c = g.S().cows[0];
  g.Sim.events.trigger('cattlePlague', { warn: 0, ids: [c.id], severe: false });
  assert.deepEqual(g.Sim.events.sickCows().map(q => q.id), [c.id]);
  let milk = 0; g.run(40, () => { milk = Math.max(milk, c.milk); return g.Sim.events.sickCows().length > 1; });
  assert.equal(milk, 0, 'die kranke Kuh gibt keine Milch');
  assert.ok(g.Sim.events.sickCows().length > 1, 'ohne Absondern steckt sie Stallgenossen an');
  // Absondern verhindert die Ansteckung
  const h = boot(alm()); h.BALANCE.events.cattle.spread = 0.3; h.run(30);
  const d = h.S().cows[0];
  h.Sim.events.trigger('cattlePlague', { warn: 0, ids: [d.id], severe: false });
  assert.equal(h.Sim.events.isolate(d.id, true), true); h.run(120);
  assert.equal(h.Sim.events.sickCows().length, 1, 'abgesondert steckt sie niemanden an');
  assert.ok(h.run(600, () => !h.Sim.events.active('cattlePlague').length) >= 0, 'sie wird von selbst gesund');
  assert.ok(!d.sick && !d.iso && h.S().cows.includes(d));
  assert.ok(h.run(400, () => d.milk > 0.5) >= 0, 'und gibt wieder Milch');
  // Medizin und Notschlachtung
  const m = boot(alm({ res: { taler: 100, proviant: 500, medizin: 1 } })); m.BALANCE.events.cattle.spread = 0;
  const [x, y] = m.S().cows;
  m.Sim.events.trigger('cattlePlague', { warn: 0, ids: [x.id, y.id], severe: true });
  assert.equal(m.Sim.events.treatCow(x.id), true); assert.equal(m.S().res.medizin, 0); assert.equal(m.Sim.events.treatCow(y.id), false, 'keine Medizin mehr');
  m.run(15); assert.ok(!x.sick, 'die behandelte Kuh ist gesund');
  const p = m.S().res.proviant, n = m.S().cows.length;
  assert.equal(m.Sim.events.cull(y.id), true); assert.equal(m.S().cows.length, n - 1); assert.ok(m.S().res.proviant > p);
  m.run(3); assert.equal(m.Sim.events.active('cattlePlague').length, 0);
  // unbehandelt verendet ein schwerer Fall
  const s = boot(alm()); s.BALANCE.events.cattle.spread = 0; const z = s.S().cows[0];
  s.Sim.events.trigger('cattlePlague', { warn: 0, ids: [z.id], severe: true });
  s.run(s.BALANCE.events.cattle.crisisEnd + 5);
  assert.ok(!s.S().cows.includes(z)); assert.ok(s.toasts.some(t => /verendet/.test(t))); assert.equal(s.Sim.stat('ev.cowsLost'), 1);
});

test('Hunger: erst Warnung und schleppende Arbeit, dann wandern Knechte ab – Vroni und Sepp bleiben', () => {
  const g = boot(alm({ mode: 'endless', cows: 0, res: { taler: 0, proviant: 6 } })), H = g.BALANCE.events.hunger;
  g.Sim.events.random(false);
  g.run(2);
  assert.equal(g.Sim.events.active('famine')[0].phase, 'warn', 'knappe Vorräte: Vorwarnung');
  assert.ok(g.toasts.some(t => /zur Neige/.test(t)));
  const n0 = g.S().agents.length;
  const tHunger = g.run(400, () => g.Sim.events.hunger().stage >= 1);
  assert.ok(tHunger > 40, 'gehungert wird erst, wenn die Vorräte wirklich aufgebraucht sind');
  assert.ok(g.toasts.some(t => /^Hunger!/.test(t)));
  g.run(5);
  assert.ok(g.S().workSpeed < 0.65, 'die Arbeitsleistung sinkt deutlich: ' + g.S().workSpeed);
  assert.equal(g.S().agents.length, n0);
  g.run(H.leaveAt - H.leaveWarn);
  assert.ok(g.toasts.some(t => /Bündel/.test(t)), 'Vorwarnung vor der Abwanderung');
  assert.equal(g.S().agents.filter(a => a.duty && a.duty.k === 'leave').length, 0, 'noch geht keiner');
  assert.ok(g.run(H.leaveWarn + 20, () => g.S().agents.some(a => a.duty && a.duty.k === 'leave')) >= 0, 'dann bricht der erste auf');
  const weg = g.S().agents.find(a => a.duty && a.duty.k === 'leave');
  let trail = false;
  assert.ok(g.run(300, () => { if (weg.z > 60 && Math.abs(weg.x - g.Terrain.pathX(weg.z)) < 2) trail = true; return !g.S().agents.includes(weg); }) >= 0, 'er verschwindet ins Tal');
  assert.ok(trail, 'sichtbar den Saumpfad hinunter');
  assert.ok(g.Sim.stat('ev.left') >= 1);
  g.run(2500);
  const rest = g.S().agents.map(a => a.base).sort();
  assert.deepEqual(rest, ['sepp', 'vroni'], 'am Ende sind nur Vroni und Sepp übrig: ' + rest);
  assert.ok(g.Sim.events.hunger().stage === 3 && g.toasts.some(t => /krank/.test(t)), 'zuletzt macht der Hunger krank');
  assert.equal(g.Sim.stat('arrived'), 0, 'solange gehungert wird, zieht niemand zu');
});

test('Hunger: mit Essen wandert niemand ab; kommt rechtzeitig Essen, kehrt Ruhe ein', () => {
  const g = boot(alm({ mode: 'endless', res: { taler: 0, proviant: 900 } })); g.Sim.events.random(false);
  const n = g.S().agents.length; g.run(1200);
  assert.equal(g.S().agents.length, n); assert.equal(g.Sim.events.active('famine').length, 0); assert.equal(g.Sim.events.hunger().stage, 0);
  assert.ok(!g.toasts.some(t => /Hunger|zur Neige/.test(t)));
  const h = boot(alm({ mode: 'endless', cows: 0, res: { taler: 0, proviant: 0 } })); h.Sim.events.random(false);
  assert.ok(h.run(200, () => h.Sim.events.hunger().stage === 1) >= 0);
  h.run(60); h.S().res.proviant = 900;
  assert.ok(h.run(240, () => h.Sim.events.hunger().stage === 0 && !h.Sim.events.active('famine').length) >= 0, 'mit Essen ist der Hunger vorbei');
  assert.ok(h.toasts.some(t => /überstanden/.test(t)));
  h.run(600); assert.equal(h.S().agents.length, n, 'niemand ist gegangen'); assert.ok(h.S().workSpeed > 0.8);
});

test('Hunger: im Tutorial gibt es keine Abwanderung; trigger("famine") schaltet sie für Missionen ein', () => {
  const g = boot(alm({ cows: 0, res: { taler: 0, proviant: 0 } }));
  const n = g.S().agents.length; g.run(1500);
  assert.equal(g.S().agents.length, n); assert.equal(g.Sim.events.active().length, 0);
  const h = boot(alm({ cows: 0 }));
  assert.ok(h.Sim.events.trigger('famine', { stage: 2 }));
  assert.equal(h.S().res.proviant, 0, 'die Vorräte sind verdorben');
  assert.ok(h.S().agents.some(a => a.duty && a.duty.k === 'leave'), 'Stufe 2: der erste Knecht bricht sofort auf');
});

test('Zufall: im Titelbild und im Tutorial passiert von selbst nichts', () => {
  for (const mode of ['menu', undefined]) {
    const g = boot(alm({ mode })), E = g.BALANCE.events, log = listen(g, ['event:warn', 'event:start', 'fire:start', 'agent:sick', 'cow:sick']);
    E.grace = 0; g.S().ev.cool = 0; for (const k in E.chance) E.chance[k] = 1000;
    g.put('wohnhuette', -4, -93); g.put('sudhuette', g.Terrain.streamX(0) - 8, 0);
    const n = g.S().agents.length;
    g.Sim.setWeather('storm', 300, 'clear', 1e9); g.run(400);
    g.Sim.spawnTrader(); g.run(300);
    assert.equal(log.length, 0, `Modus ${mode || 'tutorial'}: keine Ereignisse`);
    assert.equal(g.Sim.events.active().length, 0);
    assert.ok(g.S().buildings.every(b => hp(g, b) === 1 && !b.fire), 'alle Gebäude heil');
    assert.ok(g.S().agents.length >= n && g.S().agents.every(a => !a.sick));
  }
});

test('Zufall im Endlosspiel: Schonfrist am Anfang, danach Ereignisse – aber nie zwei Katastrophen zugleich', () => {
  const g = boot(alm({ mode: 'endless', res: { taler: 100, bretter: 60, proviant: 5000 } })), E = g.BALANCE.events, log = listen(g, ['event:warn', 'event:start']);
  g.put('wohnhuette', -4, -93);
  for (const k in E.chance) E.chance[k] = 20;   // alles extrem wahrscheinlich: trotzdem bleibt die Schonfrist
  g.Sim.setWeather('storm', 300, 'clear', 200); g.Sim.spawnTrader(); g.run(E.grace - 20);
  assert.equal(log.length, 0, 'in der Schonfrist passiert nichts'); assert.equal(g.Sim.events.active().length, 0);
  E.gap = [30, 40]; let max = 0; const kinds = new Set(); for (const k in E.chance) E.chance[k] = 1000;
  for (let i = 0; i < 16; i++) { g.Sim.setWeather(i % 2 ? 'storm' : 'brewing', 200); if (!g.S().trader) g.Sim.spawnTrader(); g.run(200, () => { max = Math.max(max, major(g)); for (const e of g.S().ev.list) kinds.add(e.k); return false; }); }
  assert.ok(kinds.size >= 3, 'verschiedene Ereignisse treten auf: ' + [...kinds]);
  assert.equal(max, 1, 'nie mehr als eine Katastrophe gleichzeitig');
  // abgeschaltet: Ruhe
  const h = boot(alm({ mode: 'endless', res: { taler: 100, proviant: 5000 } })); h.Sim.events.random(false);
  h.BALANCE.events.grace = 0; h.S().ev.cool = 0; for (const k in h.BALANCE.events.chance) h.BALANCE.events.chance[k] = 20;
  h.Sim.setWeather('storm', 300); h.run(600); assert.equal(h.Sim.stat('ev.flood') + h.Sim.stat('ev.fire') + h.Sim.stat('ev.avalanche'), 0);
});

test('Ausgewogenheit: im normalen Endlosspiel bleibt die Alm über Tage bewohnbar', () => {
  let total = 0;
  for (const seed of [3, 11]) {
    const g = boot(alm({ mode: 'endless', res: { taler: 300, bretter: 80, proviant: 3000, medizin: 2 } }), seed), log = listen(g, ['event:start']);
    g.run(720 * 6);   // sechs Spieltage
    total += log.filter(l => l[1].k !== 'famine').length;
    assert.ok(log.filter(l => l[1].k !== 'famine').length <= 10, 'nicht mehr als ein, zwei Katastrophen am Tag: ' + log.map(l => l[1].k));
    assert.ok(g.S().buildings.length >= 9, 'die Siedlung steht noch: ' + g.S().buildings.length);
    assert.ok(g.S().agents.length >= 4, 'und ist bewohnt: ' + g.S().agents.length);
  }
  assert.ok(total >= 1, 'aber ganz ohne Ereignisse bleibt es auch nicht');
});
