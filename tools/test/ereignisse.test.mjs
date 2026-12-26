// Tests für das Ereignismodul (src/23_ereignisse.js): Hochwasser, Lawine/Mure, Feuer mit Eimerkette,
// Krankheit, Viehseuche, Hunger, Zufallssteuerung, Speichern/Laden.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const WORK = /Fällt|Sägt|Melkt|Rührt|Pflückt|Kocht|Holt Milch|Geht zum Baum|Geht zum Holunder/;
const alm = (extra) => Object.assign({}, ALM, extra);
// menschenleere Alm (auch ohne Zuzug) – für Brände, die niemand löschen soll
const leer = () => { const g = boot(alm({ agents: [], knechte: 0, cows: 0 })); g.S().immT = 1e9; return g; };
// Alm ohne eigene Nahrungsquellen (keine Kühe, kein Holunder – seit alle erzeugten Waren essbar sind, hungert sonst niemand)
const KARG = ALM.buildings.filter(b => !['weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette'].includes(b.type));
// Ruhe vor den anderen Modulen: keine Überfälle des Kampfmoduls (die haben ihre eigenen Tests)
const friedlich = g => { if (g.S().kampf) g.S().kampf.next = 1e9; return g; };
const listen = (g, names) => { const log = []; for (const n of names) g.Bus.on(n, (a, b) => log.push([n, a, b])); return log; };
const hp = (g, b) => g.Sim.hpOf(b);
const byType = (g, t) => g.S().buildings.find(b => b.type === t);
const major = g => g.S().ev.list.filter(e => g.Sim.events.DEFS[e.k].major).length;

test('Jedes Ereignis lässt sich per trigger auslösen und taucht in active() auf', () => {
  for (const k of ['flood', 'avalanche', 'rockfall', 'fire', 'plague', 'cattlePlague', 'famine', 'blockade']) {
    const g = boot(alm()), log = listen(g, ['event:start', 'event:warn']);
    const e = g.Sim.events.trigger(k, { warn: 0, id: k === 'avalanche' || k === 'rockfall' ? byType(g, 'sennerei').id : undefined });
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
  // Feuerstelle (Modul „komfort“): Sie brennt nur nachts und nur mit Brettern – dann fliegen bei starkem Wind Funken
  const h = friedlich(boot(alm({ mode: 'endless', clock: 22, agents: [], knechte: 0, cows: 0 }))), E = h.BALANCE.events;
  h.S().immT = 1e9;
  const hut = byType(h, 'wohnhuette'), p = h.findSpot('feuerstelle', hut.x + 9, hut.z), f = h.Sim.place('feuerstelle', p[0], p[1], 0, { free: true, instant: true });
  const nacht = () => { h.S().clock = 22; return false; };     // die Nacht anhalten
  E.grace = 0; h.S().ev.cool = 0; E.chance = { flood: 0, lightning: 0, sparks: 50, avalanche: 0, cattle: 0, plague: 0, melt: 0, rockfall: 0, gale: 0, blockade: 0 };
  h.Sim.setWeather('clear', 1e9); h.run(120, nacht);
  assert.equal(f.lit, true, 'die Feuerstelle brennt in der Nacht');
  assert.equal(h.Sim.events.burning().length, 0, 'bei ruhigem Wetter passiert nichts');
  h.Sim.setWeather('brewing', 1e9); h.S().weather.wind = 1.6;
  assert.ok(h.run(300, () => { nacht(); return h.Sim.events.burning().length > 0; }) >= 0, 'bei starkem Wind springt ein Funke über');
  assert.ok(h.toasts.some(t => /Funkenflug/.test(t))); assert.ok(!(f.fire > 0), 'die Feuerstelle selbst gilt nicht als Brand');
  f.on = false; h.run(2, nacht); assert.equal(f.lit, false);
  const n = h.Sim.stat('ev.fire'); h.Sim.events.burning().forEach(b => h.Sim.events.extinguish(b.id)); h.run(5, nacht); h.S().ev.cool = 0; h.run(300, () => { nacht(); h.S().ev.cool = 0; return false; });
  assert.equal(h.Sim.stat('ev.fire'), n, 'eine kalte Feuerstelle zündet nichts an');
  // tagsüber ist das Feuer aus: auch bei Wind kein Funkenflug
  const d = friedlich(boot(alm({ mode: 'endless', clock: 9, agents: [], knechte: 0, cows: 0 }))); d.S().immT = 1e9;
  const q = d.findSpot('feuerstelle', byType(d, 'wohnhuette').x + 9, byType(d, 'wohnhuette').z); d.Sim.place('feuerstelle', q[0], q[1], 0, { free: true, instant: true });
  d.BALANCE.events.grace = 0; d.S().ev.cool = 0; for (const k in d.BALANCE.events.chance) d.BALANCE.events.chance[k] = k === 'sparks' ? 50 : 0;
  d.Sim.setWeather('brewing', 1e9); d.run(200, () => { d.S().clock = 10; d.S().weather.wind = 1.6; return false; });
  assert.equal(d.Sim.stat('ev.fire'), 0, 'am Tag brennt die Feuerstelle nicht');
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
  g.BALANCE.events.plague.die = 1; g.BALANCE.events.plague.dieRation = [1, 1, 1];   // der schlimme Fall, ohne Würfelglück
  const k = g.S().agents.find(a => a.base === 'knecht'), vroni = g.S().agents.find(a => a.base === 'vroni'), sepp = g.S().agents.find(a => a.base === 'sepp');
  g.Sim.events.trigger('plague', { warn: 0, ids: [k.id, vroni.id, sepp.id], severe: true });
  assert.equal(g.Sim.events.sick().length, 3);
  g.run(g.BALANCE.events.plague.crisisWarn + 5);
  assert.ok(g.toasts.some(t => t.includes(k.name) && /sehr schlecht/.test(t)), 'Warnung vor dem Tod');
  assert.ok(g.S().agents.includes(k), 'noch lebt er');
  g.run(g.BALANCE.events.plague.crisisEnd);
  assert.ok(!g.S().agents.includes(k), 'ohne Medizin stirbt der schwer Erkrankte');
  assert.equal(log.length, 1); assert.equal(g.Sim.stat('ev.deaths'), 1);
  g.run(3000, () => !g.Sim.events.sick().length);
  assert.ok(g.S().agents.includes(vroni) && g.S().agents.includes(sepp), 'Vroni und Sepp überleben immer');
  assert.ok(byType(g, 'holzfaeller').worker !== k.id, 'seine Stelle ist frei geworden');
  // mit Medizin im Haus übersteht auch ein schwerer Fall das Fieber
  const h = boot(alm({ res: { taler: 100, proviant: 0, medizin: 1 } })); h.BALANCE.events.plague.house = 0; h.BALANCE.events.plague.close = 0; h.BALANCE.events.plague.die = 1; h.BALANCE.events.plague.dieRation = [1, 1, 1];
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
  const g = friedlich(boot(alm({ mode: 'endless', cows: 0, buildings: KARG, res: { taler: 0, proviant: 6 } }))), H = g.BALANCE.events.hunger;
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
  const g = friedlich(boot(alm({ mode: 'endless', res: { taler: 0, proviant: 900 } }))); g.Sim.events.random(false);
  const n = g.S().agents.length; g.run(1200);
  assert.equal(g.S().agents.length, n); assert.equal(g.Sim.events.active('famine').length, 0); assert.equal(g.Sim.events.hunger().stage, 0);
  assert.ok(!g.toasts.some(t => /Hunger|zur Neige/.test(t)));
  const h = friedlich(boot(alm({ mode: 'endless', cows: 0, buildings: KARG, res: { taler: 0, proviant: 0 } }))); h.Sim.events.random(false);
  assert.ok(h.run(200, () => h.Sim.events.hunger().stage === 1) >= 0);
  h.run(60); h.S().res.proviant = 900;
  assert.ok(h.run(240, () => h.Sim.events.hunger().stage === 0 && !h.Sim.events.active('famine').length) >= 0, 'mit Essen ist der Hunger vorbei');
  assert.ok(h.toasts.some(t => /überstanden/.test(t)));
  h.run(600); assert.equal(h.S().agents.length, n, 'niemand ist gegangen'); assert.ok(h.S().workSpeed > 0.8);
});

test('Hunger: im Tutorial gibt es keine Abwanderung; trigger("famine") schaltet sie für Missionen ein', () => {
  const g = boot(alm({ cows: 0, buildings: KARG, res: { taler: 0, proviant: 0 } }));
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
  const g = friedlich(boot(alm({ mode: 'endless', res: { taler: 100, bretter: 60, proviant: 5000 } }))), E = g.BALANCE.events, log = listen(g, ['event:warn', 'event:start']);
  g.put('wohnhuette', -4, -93);
  for (const k in E.chance) E.chance[k] = 20;   // alles extrem wahrscheinlich: trotzdem bleibt die Schonfrist
  g.Sim.setWeather('storm', 300, 'clear', 200); g.Sim.spawnTrader(); g.run(E.grace - 20);
  assert.equal(log.length, 0, 'in der Schonfrist passiert nichts'); assert.equal(g.Sim.events.active().length, 0);
  E.gap = [30, 40]; let max = 0; const kinds = new Set(); for (const k in E.chance) E.chance[k] = 1000;
  for (let i = 0; i < 16; i++) { g.Sim.setWeather(i % 2 ? 'storm' : 'brewing', 200); if (!g.S().trader) g.Sim.spawnTrader(); g.run(200, () => { max = Math.max(max, major(g)); for (const e of g.S().ev.list) kinds.add(e.k); return false; }); }
  assert.ok(kinds.size >= 3, 'verschiedene Ereignisse treten auf: ' + [...kinds]);
  assert.equal(max, 1, 'nie mehr als eine Katastrophe gleichzeitig');
  // abgeschaltet: Ruhe
  const h = friedlich(boot(alm({ mode: 'endless', res: { taler: 100, proviant: 5000 } }))); h.Sim.events.random(false);
  h.BALANCE.events.grace = 0; h.S().ev.cool = 0; for (const k in h.BALANCE.events.chance) h.BALANCE.events.chance[k] = 20;
  h.Sim.setWeather('storm', 300); h.run(600); assert.equal(h.Sim.stat('ev.flood') + h.Sim.stat('ev.fire') + h.Sim.stat('ev.avalanche'), 0);
});

test('Zusammenspiel: Überfälle und Katastrophen stapeln sich nicht', () => {
  // ein angekündigter oder laufender Überfall hält die Zufallsereignisse zurück
  const g = boot(alm({ mode: 'endless', res: { taler: 100, bretter: 60, proviant: 5000 } })), E = g.BALANCE.events, log = listen(g, ['event:warn', 'event:start']);
  g.put('wohnhuette', -4, -93); g.S().kampf.next = 1e9;
  E.grace = 0; g.S().ev.cool = 0; for (const k in E.chance) E.chance[k] = 1000;
  g.Sim.kampf.spawn('wolf', 2, { warn: 60, quiet: true });
  assert.ok(g.Sim.kampf.pending());
  g.Sim.setWeather('storm', 1e9); g.run(55);
  assert.equal(log.length, 0, 'während der Vorwarnung eines Überfalls beginnt keine Katastrophe');
  g.run(20); assert.ok(g.Sim.kampf.threat(), 'die Wölfe sind da');
  g.run(40, () => !g.Sim.kampf.threat()); if (g.Sim.kampf.threat()) assert.equal(log.length, 0, 'auch nicht, solange Feinde auf der Alm sind');
  for (const f of g.S().foes.slice()) g.Sim.kampf.hurtFoe(f, 999);
  g.run(5); assert.equal(g.Sim.kampf.threat(), false);
  assert.ok(g.S().ev.cool >= E.afterRaid - 10, 'nach dem Überfall gibt es eine Atempause');
  g.S().ev.cool = 0; assert.ok(g.run(120, () => log.length > 0) >= 0, 'danach geht es weiter');
  // umgekehrt wartet das Kampfmodul, solange eine Katastrophe läuft
  const h = boot(alm({ mode: 'endless', res: { taler: 100, bretter: 60, proviant: 5000 } })), raids = listen(h, ['raid:warn', 'raid:start']);
  h.Sim.events.random(false); h.S().clock = 22; h.S().kampf.next = 1;
  h.Sim.events.trigger('flood', { warn: 30 });
  assert.equal(h.Sim.events.busy(), true);
  h.run(90, () => { h.S().clock = 22; return false; });
  assert.equal(raids.length, 0, 'kein Überfall während des Hochwassers'); assert.ok(h.S().kampf.next > 60);
  h.run(400, () => { h.S().clock = 22; return raids.length > 0; });
  assert.equal(h.Sim.events.busy(), false); assert.ok(raids.length > 0, 'nach der Atempause kommt er');
});

test('Jahreszeiten prägen die Gefahren', () => {
  const zaehle = (season, opt = {}) => {
    const g = friedlich(boot(alm({ mode: 'endless', res: { taler: 100, bretter: 60, proviant: 9000 } }))), E = g.BALANCE.events, n = {};
    g.S().season = season; g.put('wohnhuette', -4, -93);
    g.World.trees.forEach((t, i) => { if (i < g.World.playTreeCount && Math.hypot(t.x + 4, t.z + 93) < 110) g.S().trees[i] = 1e6; });   // kahler Hang
    E.grace = 0; g.S().ev.cool = 0; E.gap = [20, 30]; for (const k in E.chance) E.chance[k] = (opt.only ? opt.only.includes(k) : !['cattle', 'plague', 'blockade'].includes(k)) ? 3 : 0;
    g.Bus.on('event:warn', e => { n[e.k] = (n[e.k] || 0) + 1; if (e.k === 'avalanche') n[g.Sim.events.active('avalanche')[0].name] = 1; if (e.melt) n.melt = 1; });
    g.Bus.on('fire:start', (b, c) => { n[c] = (n[c] || 0) + 1; n.fire = 1; });
    for (let i = 0; i < 8; i++) { g.Sim.setWeather(opt.clear ? 'clear' : i % 2 ? 'storm' : 'rain', 120); g.run(120, () => { for (const b of g.Sim.events.burning()) g.Sim.events.extinguish(b.id); return false; }); }
    return n;
  };
  const winter = zaehle('winter'), sommer = zaehle('sommer'), lenz = zaehle('fruehling', { clear: true, only: ['melt'] });
  assert.ok(!winter.flood && !winter.blitz, 'im Winter weder Hochwasser noch Blitzschlag: ' + JSON.stringify(winter));
  assert.ok(winter.Lawine && !winter.Mure, 'im Winter gehen Lawinen ab, keine Muren: ' + JSON.stringify(winter));
  assert.ok(sommer.flood > 0, 'im Sommer Hochwasser nach Gewittern: ' + JSON.stringify(sommer));
  assert.ok(zaehle('sommer', { only: ['lightning'] }).blitz > 0, 'im Sommer schlägt der Blitz ein');
  assert.ok(!zaehle('winter', { only: ['lightning', 'flood', 'melt'] }).fire, 'im Winter nicht');
  assert.ok(sommer.Mure && !sommer.Lawine, 'im Sommer Muren statt Lawinen: ' + JSON.stringify(sommer));
  assert.ok(lenz.flood > 0 && lenz.melt, 'im Frühling Hochwasser durch die Schneeschmelze, auch ohne Gewitter: ' + JSON.stringify(lenz));
  assert.ok(!zaehle('sommer', { clear: true, only: ['melt', 'flood'] }).flood, 'im Sommer ohne Gewitter kein Hochwasser');
  // die Chancen selbst: Brandgefahr im Sommer am größten, Hochwasser im Frühling
  const T = boot(alm()).BALANCE.events.season;
  assert.ok(T.sommer.lightning > T.fruehling.lightning && T.sommer.lightning > T.herbst.lightning && T.winter.lightning === 0);
  assert.ok(T.fruehling.flood > T.sommer.flood && T.winter.flood === 0 && T.winter.avalanche >= T.sommer.avalanche);
});

test('Steinschlag: kurze Vorwarnung, kleiner Schaden, verletzt Vieh und Leute – tötet aber niemanden', () => {
  const g = boot(alm()), log = listen(g, ['event:warn', 'rockfall:hit', 'agent:hurt', 'cow:hurt']);
  const hut = g.put('wohnhuette', -4, -93), id = hut.id;
  const a = g.S().agents.find(q => q.base === 'knecht'), c = g.S().cows[0];
  g.BALANCE.events.rockfall.warn = 5;
  const e = g.Sim.events.trigger('rockfall', { id });
  assert.ok(e && e.phase === 'warn' && e.t <= 8, 'kurze Vorwarnung'); assert.ok(g.toasts.some(t => /Steinschlag!/.test(t)));
  assert.ok(e.path.length >= 2 && e.len <= g.BALANCE.events.rockfall.run + 3, 'kurze Sturzbahn');
  // ein Knecht und eine Kuh stehen an der Einschlagstelle
  const hold = () => { a.x = hut.x + 4.2; a.z = hut.z + 1; a.plan = [g.Sim.X.wait(1, 'steht')]; a.asleep = false; c.x = hut.x - 4.2; c.z = hut.z + 1; c.state = 'graze'; c.moving = false; return false; };
  g.run(4.5, hold); g.run(30, () => { if (!log.some(l => l[0] === 'rockfall:hit')) hold(); return !g.Sim.events.active().length; });
  assert.equal(g.Sim.events.active().length, 0);
  const b = g.Sim.getB(id); assert.ok(b && hp(g, b) < 1 && hp(g, b) > 0.6, 'das Gebäude ist leicht beschädigt: ' + (b && hp(g, b)));
  assert.ok(log.some(l => l[0] === 'cow:hurt') && c.hp < 1 && g.S().cows.includes(c), 'die Kuh ist verletzt');
  assert.ok(log.some(l => l[0] === 'agent:hurt' && l[2] === 'steinschlag') && a.hp < 1, 'der Knecht ist verletzt');
  assert.ok(g.S().agents.includes(a) && a.hp > 0, 'aber er lebt');
  assert.ok(g.toasts.some(t => /Steinschlag hat getroffen/.test(t) && t.includes(a.name) && t.includes(c.name)));
  // auch mehrere Treffer hintereinander bringen niemanden um
  for (let i = 0; i < 4; i++) { g.Sim.events.trigger('rockfall', { x: a.x, z: a.z, warn: 0 }); g.run(20, () => { a.plan = [g.Sim.X.wait(1, 'steht')]; return !g.Sim.events.active().length; }); }
  assert.ok(g.S().agents.includes(a) && a.hp > 0, 'Steinschlag ist nie tödlich für Bewohner');
  // eine schon schwer verletzte Kuh kann er erschlagen
  c.hp = 0.3; c.x = 40; c.z = 40; c.state = 'graze'; g.Sim.events.trigger('rockfall', { cow: c.id, warn: 0 }); g.run(20, () => { c.moving = false; return !g.Sim.events.active().length; });
  assert.ok(!g.S().cows.includes(c), 'die verletzte Kuh überlebt den zweiten Treffer nicht');
  JSON.parse(g.Sim.serialize());
});

test('Brücke: Sturm und Hochwasser beschädigen sie, eine angeschlagene wird fortgerissen', () => {
  assert.equal(boot(alm()).Sim.events.trigger('bridge'), null, 'ohne Brücke kein Ereignis');
  const g = boot(alm({ res: { taler: 100, bretter: 60, proviant: 500 } })), log = listen(g, ['bridge:hit', 'alm:bridge', 'building:destroyed']);
  const br = g.put('bruecke', g.Terrain.streamX(0), 0), id = br.id;
  assert.equal(g.Sim.almen.bridged(), true);
  const e = g.Sim.events.trigger('bridge', { power: 0.6 });
  assert.equal(e.phase, 'warn'); assert.ok(g.toasts.some(t => /Sturmböen/.test(t)));
  g.run(g.BALANCE.events.bridge.warn + 8);
  assert.equal(g.Sim.events.active().length, 0);
  assert.ok(g.Sim.getB(id) && Math.abs(hp(g, br) - 0.4) < 0.01, 'eine heile Brücke übersteht den Sturm beschädigt');
  assert.equal(g.Sim.almen.bridged(), false, 'sie trägt aber nicht mehr'); assert.ok(g.toasts.some(t => /trägt nicht mehr/.test(t)));
  assert.equal(g.Sim.repair(id), true, 'reparieren hilft'); assert.equal(g.Sim.almen.bridged(), true);
  g.Sim.events.trigger('bridge', { power: 0.6, warn: 0 }); g.run(6);
  g.Sim.events.trigger('bridge', { power: 0.6, warn: 0 }); g.run(6);
  assert.equal(g.Sim.getB(id), undefined, 'ohne Reparatur reißt der zweite Sturm sie fort');
  assert.ok(log.some(l => l[0] === 'bridge:hit' && l[1].id === id) && g.toasts.some(t => /fortgerissen/.test(t)));
  assert.equal(g.Sim.almen.bridged(), false);
  // Hochwasser: am Höchststand trifft die Flut die Brücke
  const h = boot(alm({ res: { taler: 100, bretter: 60, proviant: 500 } })), b2 = h.put('bruecke', h.Terrain.streamX(0), 0), haus = h.put('wohnhuette', h.Terrain.streamX(0) + 30, 0);
  h.Sim.events.trigger('flood', { warn: 0 }); h.run(200, () => !h.Sim.events.active().length);
  assert.ok(h.Sim.getB(b2.id) && Math.abs(hp(h, b2) - (1 - h.BALANCE.events.bridge.flood)) < 0.01, 'Hochwasser beschädigt die Brücke: ' + hp(h, b2));
  h.Sim.events.trigger('flood', { warn: 0 }); h.run(200, () => !h.Sim.events.active().length);
  assert.equal(h.Sim.getB(b2.id), undefined, 'das zweite Hochwasser reißt sie weg');
  assert.ok(h.Sim.getB(haus.id), 'die Gebäude am anderen Ufer bleiben stehen');
  // Zufall: nur bei Sturm mit starkem Wind
  const z = friedlich(boot(alm({ mode: 'endless', res: { taler: 100, bretter: 60, proviant: 5000 } }))), E = z.BALANCE.events; z.put('bruecke', z.Terrain.streamX(0), 0);
  E.grace = 0; z.S().ev.cool = 0; for (const k in E.chance) E.chance[k] = k === 'gale' ? 50 : 0;
  z.Sim.setWeather('clear', 1e9); z.run(200); assert.equal(z.Sim.stat('ev.bridge'), 0, 'bei ruhigem Wetter nicht');
  // schlägt vorher ein Blitz ein, brennt es und danach gilt die Schonfrist – die zählt hier nicht
  z.Sim.setWeather('storm', 1e9); assert.ok(z.run(200, () => { z.S().ev.cool = 0; return z.Sim.stat('ev.bridge') > 0; }) >= 0, 'im Gewittersturm schon');
});

test('Händler bleibt aus: ein entsandter Knecht macht den Weg frei, sonst dauert es mehrere Markttage', () => {
  const start = () => { const g = friedlich(boot(alm({ mode: 'endless', res: { taler: 100, bretter: 60, proviant: 9000 } }))); g.Sim.events.random(false); return g; };
  const bisTag = (g, d, f) => g.run(720 * 12, () => { if (f) f(); return g.S().day >= d && g.S().clock >= 15; });
  // ohne Hilfe: drei Markttage fallen aus (Markt ist an den Tagen 2, 5, 8, 11)
  const g = start(), log = listen(g, ['trader:spawn', 'trader:blocked', 'event:end']);
  const e = g.Sim.events.trigger('blockade', { reason: 0 });
  assert.ok(e && g.Sim.events.blockade().fix); assert.ok(g.toasts.some(t => /Händler bleibt aus: Der Saumpfad/.test(t) && /Knecht/.test(t)));
  assert.equal(g.Sim.events.busy(), false, 'eine Sperre gilt nicht als Katastrophe');
  bisTag(g, 2); assert.equal(log.filter(l => l[0] === 'trader:spawn').length, 0, 'am Markttag kommt kein Händler'); assert.equal(log.filter(l => l[0] === 'trader:blocked').length, 1);
  bisTag(g, 8); assert.equal(log.filter(l => l[0] === 'trader:spawn').length, 0); assert.equal(log.filter(l => l[0] === 'trader:blocked').length, 3);
  assert.ok(g.toasts.some(t => /bleibt weiter aus/.test(t)));
  bisTag(g, 11); assert.equal(g.Sim.events.blockade(), null); assert.equal(log.filter(l => l[0] === 'trader:spawn').length, 1, 'danach kommt er wieder');
  // mit Entsendung: einer geht den Saumpfad hinunter, ist eine Weile fort, kommt zurück – am nächsten Tag ist Markt
  const h = start(), l2 = listen(h, ['trader:spawn', 'dispatch:start', 'dispatch:back']);
  h.Sim.events.trigger('blockade', { reason: 1 });   // Steg weggespült: kostet Bretter
  bisTag(h, 2); assert.equal(l2.filter(l => l[0] === 'trader:spawn').length, 0);
  const n = h.S().agents.length, bretter = h.S().res.bretter;
  h.S().res.bretter = 2; assert.equal(h.Sim.events.dispatch(), false, 'ohne Material geht es nicht'); h.S().res.bretter = bretter;
  assert.equal(h.Sim.events.dispatch(h.S().agents.find(a => a.base === 'vroni').id), false, 'Vroni bleibt auf der Alm');
  assert.equal(h.Sim.events.dispatch(), true); assert.equal(h.Sim.events.dispatch(), false, 'einer genügt');
  assert.equal(h.S().res.bretter, bretter - h.Sim.events.REASONS[1].cost.bretter);
  const a = h.S().agents.find(q => q.duty && q.duty.k === 'wegbau'); assert.ok(a && a.base === 'knecht' && a.carry === 'werkzeug' && !a.job);
  let trail = false, fort = false, tag = 0;
  const t = h.run(720 * 3, () => { if (a.z > 70 && Math.abs(a.x - h.Terrain.pathX(a.z)) < 2.5) trail = true; if (a.duty && a.duty.st === 'work' && a.asleep) fort = true; if (!a.duty) { tag = h.S().day; return true; } return false; });
  assert.ok(t >= 0 && trail && fort, 'er steigt den Saumpfad hinab, arbeitet im Tal und kommt wieder');
  assert.equal(h.S().agents.length, n, 'er zählt die ganze Zeit als Bewohner'); assert.ok(h.S().agents.includes(a) && Math.abs(a.z) < 60, 'und ist wieder auf der Alm');
  assert.ok(h.toasts.some(q => /Der Weg ist frei/.test(q))); h.run(1); assert.equal(h.Sim.events.blockade(), null);
  assert.equal(h.S().nextMarket, tag + 1, 'der Händler kommt am nächsten Tag außer der Reihe');
  bisTag(h, tag + 1); assert.equal(l2.filter(l => l[0] === 'trader:spawn').length, 1);
  assert.ok(h.run(900, () => !h.Sim.isNight() && !a.duty && !a.carry && h.S().buildings.every(b => !h.BUILDINGS[b.type].worker || b.worker)) >= 0, 'danach ist er wieder ein gewöhnlicher Knecht, alle Stellen sind besetzt');
  // nicht behebbar: da hilft nur warten, ein Markttag fällt aus
  const u = start(), l3 = listen(u, ['trader:spawn']);
  u.Sim.events.trigger('blockade', { reason: 3 });
  assert.equal(u.Sim.events.dispatch(), false); assert.ok(u.toasts.some(q => /Muli/.test(q) && /warten/.test(q)));
  bisTag(u, 2); assert.equal(l3.length, 0); bisTag(u, 5); assert.equal(l3.length, 1); assert.equal(u.Sim.events.blockade(), null);
  // Speichern/Laden unterwegs
  const s = start(); s.Sim.events.trigger('blockade', { reason: 0 }); s.Sim.events.dispatch(); s.run(60);
  const k = boot(alm()); k.Sim.load(s.Sim.serialize()); friedlich(k);
  assert.ok(k.Sim.events.blockade().sent); assert.ok(k.run(720 * 3, () => !k.Sim.events.blockade()) >= 0, 'nach dem Laden geht die Entsendung weiter');
  // von selbst: nur im Endlosspiel und nicht gleich am ersten Markttag
  const z = start(); z.S().ev.off = false; for (const c in z.BALANCE.events.chance) z.BALANCE.events.chance[c] = c === 'blockade' ? 2 : 0;   // × Schwierigkeitsfaktor (Normal 0,7) → sicher, unabhängig von der Zufallsfolge
  bisTag(z, 5); assert.equal(z.Sim.stat('ev.blockade'), 0, 'die ersten Markttage sind sicher');
  bisTag(z, 8); assert.equal(z.Sim.stat('ev.blockade'), 1, 'später kann der Händler ausbleiben');
});

test('Ausgewogenheit: eine versorgte Alm geht im Endlosspiel mit allen Modulen nicht von selbst unter', () => {
  let total = 0;
  for (const seed of [3, 11]) {
    // niemand greift ein: kein Aufgebot, keine Reparatur, kein Nachkauf – nur Vorräte sind da
    const g = boot(alm({ mode: 'endless', seasons: true, res: { taler: 300, bretter: 300, proviant: 4000, medizin: 2 } }), seed), log = listen(g, ['event:start', 'raid:start']);
    g.Sim.setWeather('clear', 200);
    let max = 0; const d0 = g.S().day;
    g.run(720 * 16, () => { max = Math.max(max, major(g) + (major(g) && g.S().ev.list.some(e => e.k !== 'fire' && g.Sim.events.DEFS[e.k].major) && g.Sim.kampf.threat() ? 1 : 0)); return g.S().day - d0 >= 16; });   // 16 Spieltage: fast einmal durchs Jahr, Winter inbegriffen
    const n = log.filter(l => l[0] === 'raid:start' || (l[1].k !== 'famine' && l[1].k !== 'blockade')).length; total += n;
    assert.ok(n <= 24, 'höchstens anderthalb Vorfälle am Tag: ' + n);
    assert.ok(g.S().buildings.length >= 9, `Lauf ${seed}: die Siedlung steht noch (${g.S().buildings.length} von 11 Gebäuden)`);
    assert.ok(g.S().agents.length >= 4, `Lauf ${seed}: und ist bewohnt (${g.S().agents.length})`);
    assert.ok(g.S().agents.some(a => a.base === 'vroni') && g.S().agents.some(a => a.base === 'sepp'));
  }
  assert.ok(total >= 6, 'aber ruhig bleibt es auch nicht: ' + total);
});
