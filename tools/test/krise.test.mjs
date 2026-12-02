// Krise (2j_krise.js): Jahrgänge, Vorratsspeicher, Winterbericht, Schneelast, Requirierung, Nachbarn, Bettler, Enden.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boot, ALM } from './harness.mjs';

const alm = (extra, seed = 3) => boot(Object.assign({ mode: 'endless', seasons: true }, ALM, extra || {}), seed);
const still = g => { g.Sim.events.random(false); g.S().kampf.next = 1e9; };   // keine Zufallskatastrophen und -überfälle
const reload = g => g.Sim.load(JSON.parse(g.Sim.serialize()));
const untilBus = (g, ev, sec) => { let hit = null; g.Bus.on(ev, (...a) => { if (!hit) hit = a; }); g.run(sec, () => !!hit); return hit; };

test('Krise: ohne enable ändert sich nichts – Faktoren 1, keine Züge, keine Zeichen, Tutorial unberührt', () => {
  const g = alm(); still(g);
  const K = g.Sim.krise;
  assert.equal(K.active(), false);
  g.S().krise.jahr.art = 'schlecht';   // selbst ein gesetzter Jahrgang wirkt nicht, solange die Jahrgänge aus sind
  g.run(720 * 2);
  for (const k of ['milch', 'heu', 'holunder', 'fisch', 'wild', 'kauf', 'verkauf', 'markt', 'heizen', 'wege']) assert.equal(K.faktor(k), 1, k);
  assert.equal(K.figuren().length, 0); assert.equal(K.vorzeichen().length, 0); assert.equal(K.forderung(), null);
  assert.deepEqual(g.S().krise.nb, {}); assert.deepEqual(g.S().krise.bil, {});
  assert.ok(!Object.keys(g.S().stats).some(k => k.startsWith('krise.')), 'keine Krisen-Statistik');
  assert.ok(!g.toasts.some(t => /Winterbericht|Soldaten|Bettler|Mäuse/.test(t)), 'keine Meldungen des Moduls');
  g.restoreRandom();
  const t = boot();   // Tutorial
  assert.equal(t.Sim.krise.active(), false);
  assert.ok(!t.S().unlocked.includes('speicher'));
  assert.ok(!t.BUILDINGS.lager, 'der Platzhalter „Lager“ ist ersetzt'); assert.ok(t.BUILDINGS.speicher.cost);
  t.run(300); assert.equal(t.Sim.krise.faktor('milch'), 1); assert.equal(t.Sim.krise.figuren().length, 0);
  t.restoreRandom();
});

test('Krise: ein schlechtes Jahr senkt Milch, Heu und Holunder nachweisbar', () => {
  const yields = art => {
    const g = alm(null, 5); still(g);
    if (art) g.Sim.krise.setJahr(art);
    for (const b of g.S().bushes) { b.n = 0; b.t = 0; }
    for (const c of g.S().cows) c.milk = 0;
    g.S().res.heu = 0;
    g.run(50); const milch = g.Sim.stat('produced.milch') + g.S().cows.reduce((s, c) => s + c.milk, 0);   // kurz: sonst begrenzt der Hirte, nicht das Gras
    g.run(370);
    const out = { milch, heu: g.Sim.stat('produced.heu'), holunder: g.S().bushes.reduce((s, b) => s + b.n + b.t / g.BALANCE.bushRegrow, 0) + g.Sim.stat('harvested.holunder') };
    g.restoreRandom(); return out;
  };
  const n = yields(null), s = yields('schlecht'), gut = yields('gut');
  assert.ok(n.milch > 4 && n.heu > 2 && n.holunder > 2, JSON.stringify(n));
  assert.ok(s.milch < n.milch * 0.75, `Milch ${s.milch} < ${n.milch}`);
  assert.ok(s.heu < n.heu * 0.75, `Heu ${s.heu} < ${n.heu}`);
  assert.ok(s.holunder < n.holunder * 0.6, `Holunder ${s.holunder} < ${n.holunder}`);
  assert.ok(gut.milch > n.milch && gut.heu > n.heu, 'ein gutes Jahr bringt mehr');
});

test('Krise: Vorzeichen kommen im Herbst davor; Händler verlangt im schlechten Jahr mehr', () => {
  const g = alm(); still(g);
  const K = g.Sim.krise;
  K.enable({ jahre: ['normal', 'schlecht'] });
  assert.equal(K.jahr().art, 'normal'); assert.equal(K.vorzeichen().length, 0);
  g.Sim.jahr.setSeason('herbst', 1);
  const z = K.vorzeichen();
  assert.equal(z.length, 1); assert.equal(z[0].zu, 'jahr'); assert.match(z[0].text, /nasses, kaltes Jahr/);
  assert.equal(K.jahr().art, 'normal', 'das Zeichen kommt, bevor das Jahr da ist');
  assert.equal(K.faktor('milch'), 1);
  g.Sim.jahr.setSeason('winter'); g.Sim.jahr.setSeason('fruehling');
  assert.equal(K.jahr().art, 'schlecht'); assert.equal(K.jahr().n, 2);
  assert.ok(K.faktor('milch') < 1 && K.faktor('heu') < 1);
  g.Sim.spawnTrader();
  assert.ok(g.Sim.buyPrice('proviant') > g.BALANCE.buy.proviant, 'Einkauf ist teurer');
  g.restoreRandom();
  // harter Winter: Zeichen im Spätsommer/Herbst, der Winter kommt früher und dauert länger
  const h = alm(); still(h);
  h.Sim.krise.enable({ jahre: 'hart' });
  h.Sim.jahr.setSeason('herbst');
  assert.ok(h.Sim.krise.vorzeichen().some(o => o.zu === 'winter' && /Schwalben/.test(o.text)));
  assert.equal(h.S().season, 'herbst');
  assert.equal(h.Sim.krise.jahr().tageWinter, h.SEASONS.winter.days + 2);
  const d0 = h.S().day; h.run(720 * 5, () => h.S().season === 'winter');
  assert.equal(h.S().day - d0, h.SEASONS.herbst.days - 1, 'einen Tag früher');
  const w0 = h.S().day; h.S().res.proviant = 2000; h.S().res.bretter = 2000; h.S().res.heu = 60;
  h.run(720 * 8, () => h.S().season === 'fruehling');
  assert.equal(h.S().day - w0, h.SEASONS.winter.days + 2, 'zwei Tage länger');
  h.restoreRandom();
});

test('Krise: Winterbericht rechnet ehrlich – sagt er „reicht“, hungert und friert niemand', () => {
  const g = alm(); still(g);
  const S = g.S(), K = g.Sim.krise;
  K.enable({ jahre: true });
  g.Sim.jahr.setSeason('winter');
  for (const k in S.res) if (k !== 'taler') S.res[k] = 0;
  // erst zu wenig …
  S.res.proviant = 60; S.res.bretter = 10; S.res.heu = 10;
  let r = K.winterbericht();
  assert.equal(r.leute, 6); assert.equal(r.vieh, 5); assert.ok(Math.abs(r.winter - (3 - S.clock / 24)) < 0.01);
  assert.equal(r.reicht, false); assert.equal(r.ampel, 'rot');
  assert.match(r.text, /bei 6 Leuten und 5 Stück Vieh/);
  // … dann genau so viel, wie der Bericht mit Puffer verlangt
  for (const b of S.buildings) if (b.type === 'holzfaeller' || b.type === 'sudhuette' || b.type === 'sennerei') g.Sim.setStaff(b.id, 0);   // nichts wächst nach
  for (const [k, ware] of [['essen', 'proviant'], ['holz', 'bretter'], ['heu', 'heu']]) { S.res[ware] = 0; while (!K.winterbericht()[k].reicht) S.res[ware] += 1; }
  r = K.winterbericht();
  assert.ok(r.essen.vorrat < r.essen.proTag * r.winter * 1.35 && r.holz.vorrat < r.holz.proTag * r.winter * 1.35, 'knapp bemessen, nicht üppig: ' + JSON.stringify([r.essen, r.holz, r.winter]));
  assert.equal(r.reicht, true, JSON.stringify(r)); assert.equal(r.ampel, 'gruen');
  let minFed = 1, minWarm = 1, hungry = 0;
  g.run(720 * 5, () => { minFed = Math.min(minFed, S.fed); minWarm = Math.min(minWarm, S.warm); hungry = Math.max(hungry, g.Sim.jahr.hungry().length); return S.season !== 'winter'; });
  assert.equal(S.season, 'fruehling');
  assert.equal(minFed, 1, 'niemand hungert'); assert.equal(minWarm, 1, 'niemand friert'); assert.equal(hungry, 0, 'kein Vieh hungert');
  g.restoreRandom();
});

test('Krise: Speicher schützt vor Verderb und Plünderung, die Reserve wird erst im Hunger angerührt', () => {
  const g = alm(); still(g);
  const S = g.S(), K = g.Sim.krise;
  assert.equal(K.einlagern('proviant', 10), 0, 'ohne Speicher kein Platz');
  g.put('speicher', -20, 6);
  S.res.wildbret = 20; S.res.bergkaese = 20; S.res.proviant = 600;
  assert.equal(K.einlagern('wildbret', 10), 10); assert.equal(K.einlagern('bergkaese', 20), 20); assert.equal(K.einlagern('proviant', 100), 30, 'nur 60 Plätze');
  assert.equal(K.einlagern('milch', 1), 0, 'frische Milch lässt sich nicht einlagern'); assert.equal(K.einlagern('taler', 5), 0);
  assert.equal(K.speicher().used, 60); assert.equal(S.res.bergkaese, 0);
  g.run(720 * 4);
  assert.ok(g.Sim.stat('spoiled.wildbret') > 0, 'offen liegendes Wild verdirbt');
  assert.equal(K.speicher().lager.wildbret, 10, 'im Speicher verdirbt nichts');
  assert.equal(K.speicher().lager.proviant, 30, 'die Reserve bleibt liegen, solange es zu essen gibt');
  // Plünderung: Söldner räumen das offene Lager aus, nicht den Speicher
  S.res.sirup = 12; S.res.taler = 100;
  const alm0 = S.buildings.find(b => b.type === 'almhaus'), d = g.Sim.doorOf(alm0);
  g.Sim.kampf.spawn('soeldner', 1, { x: d[0], z: d[1] + 3, quiet: true });
  g.run(60, () => g.Sim.stat('kampf.geraubt') > 0 || S.res.sirup < 12);
  assert.ok(S.res.sirup < 12 || S.res.taler < 100, 'offenes Lager geplündert');
  assert.equal(K.speicher().lager.bergkaese, 20, 'der Bergkäse im Speicher ist sicher');
  for (const f of S.foes) f.hp = 0, f.dead = true; g.run(2);
  // Hunger: jetzt gehen die Leute an die Reserve
  for (const f of g.FOOD) S.res[f[0]] = 0;
  // (welche eingelagerte Speise zuerst drankommt, hängt von der Essensreihenfolge aller Module ab – gezählt wird die Reserve insgesamt)
  const essbar = () => g.FOOD.reduce((n, f) => n + (K.speicher().lager[f[0]] || 0), 0), vorher = essbar();
  // die Alm erzeugt laufend Milch, Eier usw. – bis kurz vor der Mahlzeit bleibt das offene Lager deshalb leer geräumt
  let minFed = 1; g.run(200, () => { if (S.eatT > 2) for (const f of g.FOOD) S.res[f[0]] = 0; minFed = Math.min(minFed, S.fed); });
  assert.ok(essbar() < vorher, `Reserve angebrochen (${vorher} → ${essbar()})`); assert.equal(minFed, 1, 'niemand hungert');
  assert.ok(g.Sim.stat('krise.reserve') > 0);
  // Sollbestand: füllt sich aus Überschüssen
  K.einlagern('bergkaese', -20); assert.equal(S.res.bergkaese, 20);
  S.res.proviant = 400; K.reserve('bergkaese', 15); g.run(3);
  assert.equal(K.speicher().lager.bergkaese, 15); assert.equal(S.res.bergkaese, 5);
  // Abriss: der Bestand kommt zurück
  g.Sim.demolish(S.buildings.find(b => b.type === 'speicher').id);
  assert.equal(K.speicher().used, 0); assert.equal(S.res.bergkaese, 20);
  g.restoreRandom();
});

test('Krise: Dörren – der Vorratsmeister macht aus Wild und Holunder haltbare Notnahrung', () => {
  const g = alm(); still(g);
  const S = g.S(), b = g.put('speicher', -20, 6);
  assert.equal(g.Sim.staffOf(b), 0, 'gedörrt wird erst auf Wunsch');
  for (const q of S.buildings) if (q.type === 'sudhuette') g.Sim.setStaff(q.id, 0);
  g.Sim.setStaff(b.id, 1); S.res.wildbret = 2;
  g.run(400, () => g.Sim.stat('produced.doerrfleisch') >= 2 && g.Sim.stat('produced.doerrobst') >= 1);
  assert.ok(g.Sim.stat('produced.doerrfleisch') >= 2); assert.ok(g.Sim.stat('produced.doerrobst') >= 1);
  assert.ok(!g.RES.doerrobst.perish && g.FOOD.some(f => f[0] === 'doerrfleisch'));
  g.restoreRandom();
});

test('Krise: Schneelast beschädigt Dächer ohne Räumen – mit Räumen nicht', () => {
  const winter = auto => {
    const g = alm(); still(g);
    const S = g.S(); g.Sim.krise.setJahr('hart'); g.Sim.jahr.setSeason('winter');
    S.res.proviant = 3000; S.res.bretter = 3000; S.res.heu = 60;
    g.Sim.krise.raeumen(auto);
    let warned = false; g.Bus.on('krise:schneelast', (b, st) => { if (st === 1) warned = true; });
    let wege = 0, f = 1;
    g.run(720 * 4, () => { wege = Math.max(wege, g.Sim.krise.schnee().wege); f = Math.min(f, g.Sim.krise.faktor('wege')); return S.season !== 'winter'; });
    const out = { warned, schaden: g.Sim.stat('krise.dachschaden'), kaputt: S.buildings.filter(b => g.Sim.hpOf(b) < 1).length, geraeumt: g.Sim.stat('krise.daecher'), wege, f };
    g.restoreRandom(); return out;
  };
  const ohne = winter(false), mit = winter(true);
  assert.ok(ohne.warned, 'Vorwarnung'); assert.ok(ohne.schaden > 0 && ohne.kaputt > 0, JSON.stringify(ohne));
  assert.ok(ohne.wege > 0.9 && ohne.f < 0.6, 'tiefer Schnee bremst die Wege');
  assert.equal(mit.schaden, 0, JSON.stringify(mit)); assert.equal(mit.kaputt, 0); assert.ok(mit.geraeumt >= 5);
  assert.ok(mit.wege < 0.9, 'Wege werden freigeschaufelt');
  // einzelner Auftrag
  const g = alm(); still(g);
  g.Sim.krise.setJahr('hart'); g.Sim.jahr.setSeason('winter');
  const b = g.S().buildings.find(q => q.type === 'stall'); b.schnee = 0.8;
  assert.equal(g.Sim.krise.schaufeln(b.id), 1);
  g.run(120, () => !(b.schnee > 0.05));
  assert.ok(!(b.schnee > 0.05), 'das Dach ist frei'); assert.ok(!g.S().agents.some(a => a.duty && a.duty.k === 'dach'));
  g.restoreRandom();
});

test('Krise: Requirierung – liefern bringt den Schutzbrief', () => {
  const g = alm(); still(g);
  const S = g.S(), K = g.Sim.krise;
  S.res.bergkaese = 20; S.res.taler = 100;
  const f = K.fordere();
  assert.equal(f.st, 'kommt'); assert.ok(K.figuren().length >= 4);
  assert.equal(K.liefern().ok, false, 'noch unterwegs');
  assert.ok(untilBus(g, 'krise:frage', 400), 'der Trupp kommt an');
  const fo = K.forderung();
  assert.equal(fo.st, 'da'); assert.ok(fo.liste.bergkaese >= 4 && fo.liste.taler > 0 && fo.liste.kuh === 1, JSON.stringify(fo.liste));
  assert.ok(fo.frist > 300);
  assert.equal(S.foes.length, 0, 'der Trupp kämpft nicht von sich aus');
  const cows = S.cows.length, r = K.liefern();
  assert.equal(r.ok, true);
  assert.equal(S.res.bergkaese, 20 - fo.liste.bergkaese); assert.equal(S.cows.length, cows - 1);
  assert.equal(K.schutz(), 8); assert.equal(K.obrigkeit().rel, 12);
  // Schutzbrief: Angekündigte Viehdiebe kehren um
  g.Sim.kampf.spawn('dieb', 2, { warn: 30 }); g.run(3);
  assert.equal(g.Sim.kampf.pending(), null); assert.equal(S.foes.length, 0);
  g.run(300, () => !K.forderung());
  assert.equal(K.forderung(), null); assert.equal(K.figuren().length, 0, 'der Trupp ist abgezogen');
  assert.equal(g.Sim.stat('krise.geliefert'), 1);
  g.restoreRandom();
});

test('Krise: Requirierung – verstecken (Fund oder nicht), verhandeln, Frist', () => {
  const run = fund => {
    const g = alm(); still(g);
    const S = g.S(), K = g.Sim.krise; g.BALANCE.krise.ford.fund = fund;
    S.res.bergkaese = 20; S.res.taler = 100;
    K.fordere({ sofort: true });
    const L = K.forderung().liste, cows = S.cows.length;
    assert.equal(K.verstecken().ok, true);
    assert.equal(S.res.bergkaese, 20 - L.bergkaese, 'im Versteck'); assert.equal(S.cows.length, cows - 1, 'das Vieh ist im Wald');
    g.run(400, () => !K.forderung());
    const out = { kaese: S.res.bergkaese, cows: S.cows.length - cows, taler: S.res.taler, rel: K.obrigkeit().rel, entdeckt: g.Sim.stat('krise.entdeckt'), versteckt: g.Sim.stat('krise.versteckt'), L };
    g.restoreRandom(); return out;
  };
  const no = run(0), yes = run(1);
  assert.equal(no.versteckt, 1); assert.equal(no.kaese, 20, 'alles kommt zurück'); assert.equal(no.cows, 0); assert.equal(no.taler, 100);
  assert.equal(yes.entdeckt, 1); assert.equal(yes.kaese, 20 - yes.L.bergkaese, 'das Versteckte ist weg'); assert.equal(yes.cows, -1);
  assert.equal(yes.taler, 100 - yes.L.taler - 30, 'dazu die Strafe'); assert.ok(yes.rel <= -20);
  // verhandeln: nur einmal; bei Erfolg kleinere Liste
  const g = alm(null, 11); still(g);
  const S = g.S(), K = g.Sim.krise; g.BALANCE.krise.ford.verhandeln = 2;
  S.res.bergkaese = 20; K.fordere({ sofort: true });
  const before = K.forderung().liste.bergkaese, v = K.verhandeln();
  assert.equal(v.ok, true); assert.ok(K.forderung().liste.bergkaese < before);
  assert.equal(K.verhandeln().ok, false);
  // Frist verstreicht: gepfändet, kein Schutzbrief
  S.krise.ford.bis = S.t + 5; g.run(8);
  assert.equal(g.Sim.stat('krise.gepfaendet'), 1); assert.equal(K.schutz(), 0); assert.ok(S.res.bergkaese < 20);
  g.restoreRandom();
});

test('Krise: Requirierung – widersetzen macht aus dem Trupp Angreifer mit Karabinern, Verstärkung folgt', () => {
  const g = alm(); still(g);
  const S = g.S(), K = g.Sim.krise;
  K.fordere({ sofort: true, n: 4 });
  const r = K.widersetzen();
  assert.equal(r.ok, true); assert.equal(S.foes.length, 4);
  assert.ok(S.foes.every(f => f.kind === 'soldat' && f.gun), 'Soldaten mit Karabiner');
  const def = g.BALANCE.kampf.foes.soldat, own = g.BALANCE.kampf.weapons.gewehr;
  assert.ok(def.gun.range > own.range && def.gun.hit >= 0.7, 'dem Gewehr der Alm überlegen');
  assert.ok(K.obrigkeit().rel <= -40); assert.equal(K.forderung(), null); assert.equal(K.figuren().length, 0);
  assert.equal(g.Sim.stat('krise.widersetzt'), 1);
  g.run(100, () => !!g.Sim.kampf.pending());
  assert.equal(g.Sim.kampf.pending().kind, 'soldat', 'Verstärkung ist angekündigt');
  // die Beziehung führt das Modul auch ohne Einschalten (Schmuggel: Gefechte mit Zöllnern)
  const h = alm(); assert.equal(h.Sim.krise.obrigkeit(-15, 'zoellner').rel, -15); assert.equal(h.Sim.krise.active(), false);
  h.restoreRandom(); g.restoreRandom();
});

test('Krise: Einquartierung (essen mit) und Aushebung (ein Knecht geht – und kommt vielleicht wieder)', () => {
  const g = alm(); still(g);
  const S = g.S(), K = g.Sim.krise; S.res.proviant = 2000;
  K.fordere({ art: 'quartier', sofort: true, n: 3, tage: 2 });
  assert.equal(K.liefern().ok, true); assert.equal(K.forderung().st, 'quartier');
  assert.equal(K.winterbericht().leute, 9, 'drei Mäuler mehr');
  const eaten = sec => { const p = S.res.proviant; g.run(sec); return p - S.res.proviant; };
  const mit = eaten(360);
  g.run(720 * 3, () => !K.forderung());
  assert.equal(K.forderung(), null); assert.equal(S.krise.bil.einquartiert, 1); assert.ok(K.obrigkeit().rel > 0);
  const ohne = eaten(360);
  assert.ok(mit > ohne * 1.25, `mit Soldaten ${mit}, ohne ${ohne}`);
  // Aushebung
  g.BALANCE.krise.ford.heimkehr = 1; g.BALANCE.krise.ford.fortTage = [1, 1];
  const n0 = S.agents.length;
  K.fordere({ art: 'aushebung', sofort: true });
  const r = K.liefern();
  assert.equal(r.ok, true); assert.equal(S.agents.length, n0 - 1); assert.ok(!S.agents.some(a => a.name === r.wer));
  assert.ok(S.agents.some(a => a.base === 'vroni') && S.agents.some(a => a.base === 'sepp'), 'Vroni und Sepp bleiben');
  g.run(720 * 2, () => S.agents.some(a => a.name === r.wer));
  assert.ok(S.agents.some(a => a.name === r.wer), 'er kommt wieder');
  g.restoreRandom();
});

test('Krise: Bote geht und kommt zurück – Tausch ohne Händler, Hilfe hebt die Beziehung', () => {
  const g = alm(); still(g);
  const S = g.S(), K = g.Sim.krise;
  K.enable({ nachbarn: true });
  assert.equal(K.nachbarn().length, 3);
  S.res.bretter = 60; const p0 = S.res.proviant, n0 = S.agents.length;
  assert.equal(K.bote('sonnberg', 'tausch', { gib: { bretter: 12 }, nimm: 'proviant' }), true);
  assert.equal(S.res.bretter, 48, 'die Ware geht mit');
  assert.equal(K.bote('sonnberg', 'hilfe', { gib: { bretter: 2 } }), false, 'dorthin ist schon einer unterwegs');
  const m = S.agents.find(a => a.duty && a.duty.k === 'bote'); assert.ok(m && m.base !== 'vroni' && m.base !== 'sepp');
  assert.equal(K.nachbar('sonnberg').bote, m.name);
  const hit = untilBus(g, 'krise:bote', 1400);
  assert.ok(hit, 'der Bote ist zurück'); assert.equal(hit[2].ok, true);
  assert.ok(hit[2].bekommt.proviant >= 10, JSON.stringify(hit[2]));
  assert.equal(S.trader, null, 'ohne Händler'); assert.equal(m.duty, null); assert.equal(S.agents.length, n0);
  // Hilfe
  const rel0 = K.nachbar('schwaig').rel; S.res.proviant = 300;
  assert.equal(K.bote('schwaig', 'hilfe', { gib: { proviant: 12 } }), true);
  assert.ok(untilBus(g, 'krise:bote', 1400));
  assert.ok(K.nachbar('schwaig').rel > rel0 + 5, `Beziehung ${rel0} → ${K.nachbar('schwaig').rel}`);
  assert.equal(g.Sim.stat('krise.geholfen'), 1); assert.ok(K.kennzahlen().gewissen > 0);
  // der Geizige gibt nichts, solange man sich nicht kennt
  assert.equal(K.bote('moar', 'bitte', { was: 'heu' }), true);
  const no = untilBus(g, 'krise:bote', 1400);
  assert.equal(no[2].ok, false);
  void p0; g.restoreRandom();
});

test('Krise: Bündnis bringt Verstärkung bei einem Überfall', () => {
  const g = alm(); still(g);
  const S = g.S(), K = g.Sim.krise;
  K.enable({ nachbarn: true });
  assert.equal(K.bote('sonnberg', 'buendnis'), true);
  let hit = untilBus(g, 'krise:bote', 1400);
  assert.equal(hit[2].ok, false, 'ohne Vertrauen kein Bündnis');
  S.krise.nb.sonnberg.rel = 40; S.krise.nb.schwaig.rel = 40;
  K.bote('sonnberg', 'buendnis'); K.bote('schwaig', 'buendnis');
  g.run(1400, () => K.buendnis().length === 2 && !S.agents.some(a => a.duty && a.duty.k === 'bote'));
  assert.deepEqual(K.buendnis().sort(), ['schwaig', 'sonnberg']);
  const n0 = S.agents.length;
  g.Sim.kampf.spawn('soeldner', 3, { from: 'pfad', quiet: true });
  g.run(120, () => S.agents.some(a => a.gast));
  const allies = S.agents.filter(a => a.gast);
  assert.equal(allies.length, 3, 'Sonnberg schickt 1, die Schwaig 2');
  assert.ok(allies.every(a => g.Sim.kampf.isWehr(a)), 'sie stehen als Wehrleute bei');
  for (const f of S.foes) { f.hp = 0; f.dead = true; }
  g.run(400, () => !S.agents.some(a => a.gast));
  assert.equal(S.agents.filter(a => a.gast).length, 0, 'nach dem Überfall gehen sie heim'); assert.equal(S.agents.length, n0);
  g.restoreRandom();
});

test('Krise: Nachbar in Not → Flüchtlinge; Aufnahme erhöht Kopfzahl und Verbrauch', () => {
  const g = alm(); still(g);
  const S = g.S(), K = g.Sim.krise;
  assert.equal(K.not('schwaig', 0.6), true);
  assert.ok(K.nachbar('schwaig').bitte, 'erst bitten sie um Hilfe');
  assert.equal(K.not('schwaig'), true);
  assert.equal(K.nachbar('schwaig').tot, true);
  assert.equal(K.fluechtlinge().n, 5); assert.equal(K.fluechtlinge().st, 'kommt');
  assert.ok(untilBus(g, 'krise:frage', 600), 'sie kommen an');
  const n0 = S.agents.length, need0 = K.winterbericht().essen.proTag;
  assert.equal(K.aufnehmen(3), 3);
  assert.equal(S.agents.length, n0 + 3);
  assert.ok(K.winterbericht().essen.proTag > need0 * 1.25, 'mehr Mäuler');
  assert.equal(S.krise.bil.aufgenommen, 3); assert.equal(S.krise.bil.abgewiesen, 2, 'die übrigen ziehen weiter');
  for (const b of S.buildings) if (b.type === 'holzfaeller') g.Sim.setStaff(b.id, 3);
  g.run(5); assert.ok(S.agents.filter(a => a.fluechtling).some(a => a.job), 'mehr Hände');
  g.run(600, () => !K.fluechtlinge()); assert.equal(K.fluechtlinge(), null);
  // abweisen
  const h = alm(); still(h);
  h.Sim.krise.not('sonnberg'); h.run(600, () => h.Sim.krise.fluechtlinge().st === 'da');
  const n1 = h.S().agents.length;
  assert.equal(h.Sim.krise.abweisen(), true);
  assert.equal(h.S().agents.length, n1); assert.ok(h.Sim.krise.kennzahlen().gewissen < 0); assert.equal(h.S().krise.bil.abgewiesen, 2);
  g.restoreRandom(); h.restoreRandom();
});

test('Krise: Bettler – geben, arbeiten lassen, wegschicken (im schlechten Jahr werden Marodeure daraus)', () => {
  const g = alm(); still(g);
  const S = g.S(), K = g.Sim.krise;
  K.bettler(3, { sofort: true }); g.run(2);
  assert.equal(K.bettelzug().st, 'da');
  const p = S.res.proviant; assert.equal(K.almosen('geben').ok, true);
  assert.equal(S.res.proviant, p - 9); assert.equal(S.krise.bil.gegeben, 3);
  g.run(300, () => !K.bettelzug()); assert.equal(K.bettelzug(), null);
  K.bettler(2, { sofort: true }); g.run(2);
  const b0 = S.res.bretter; assert.equal(K.almosen('arbeit').ok, true);
  g.BALANCE.krise.bettel.bleibt = 0;
  g.run(200, () => K.bettelzug().st === 'geht');
  assert.ok(S.res.bretter >= b0 + 6 - 3, 'sie hacken Holz');
  g.run(300, () => !K.bettelzug());
  // schlechtes Jahr: fortgeschickte Bettler plündern – am offenen Lager, nicht am Speicher
  K.setJahr('schlecht'); g.BALANCE.krise.bettel.wut = 5;
  g.put('speicher', -20, 6); S.res.proviant = 200; K.einlagern('proviant', 50);
  K.bettler(3, { sofort: true }); g.run(2);
  assert.equal(K.almosen('weg').ok, true);
  assert.equal(S.foes.length, 3); assert.ok(S.foes.every(f => f.kind === 'marodeur'));
  const open = S.res.proviant; g.run(200, () => g.Sim.stat('kampf.geraubt') > 0 || !S.foes.length);
  assert.ok(S.res.proviant < open - 5, 'das offene Lager wird geplündert'); assert.equal(K.speicher().lager.proviant, 50);
  g.restoreRandom();
});

test('Krise: Marodeure scheitern an einer geschlossenen Palisade; Alarmplan holt das Vieh herein', () => {
  const g = alm(); still(g);
  const S = g.S(), K = g.Sim.krise; K.enable({ jahre: true });
  assert.equal(K.alarmplan().ring, false);
  const a0 = S.buildings.find(b => b.type === 'almhaus');
  const r = g.Sim.rectOf('almhaus', a0.x, a0.z, a0.rot), m = 7, kf = g.Sim.kampf, o = { free: true, instant: true, ignoreAlm: true };
  kf.buildLine('palisade', r.x0 - m, r.z0 - m, r.x1 + m, r.z0 - m, o); kf.buildLine('palisade', r.x1 + m, r.z0 - m, r.x1 + m, r.z1 + m, o);
  kf.buildLine('palisade', r.x1 + m, r.z1 + m, r.x0 - m, r.z1 + m, o); kf.buildLine('palisade', r.x0 - m, r.z1 + m, r.x0 - m, r.z0 - m, o);
  const w = S.buildings.find(b => b.type === 'palisade' && Math.abs(b.z - g.Sim.X.snap(r.z1 + m)) < 0.1 && Math.abs(b.x - a0.x) < 1.5);
  g.Sim.demolish(w.id); g.Sim.place('tor', w.x, w.z, 0, o);
  assert.equal(K.alarmplan().ring, true, 'die Palisade schließt das Almhaus ein');
  const p = S.res.proviant;
  kf.spawn('marodeur', 3, { x: a0.x, z: r.z1 + m + 8, from: 'pfad', quiet: true });
  kf.alarm();
  assert.ok(S.buildings.filter(b => b.type === 'stall').every(b => b.shelter), 'Alarmplan: Vieh in den Stall');
  kf.dismiss('all');   // niemand kämpft – die Wand allein muss halten
  g.run(400, () => !S.foes.length);
  assert.equal(S.foes.length, 0, 'sie ziehen ab'); assert.equal(g.Sim.stat('kampf.geraubt'), 0);
  assert.ok(S.res.proviant >= p - 60, 'nichts geplündert (nur gegessen)');
  assert.ok(g.toasts.some(t => /Palisade hält/.test(t)));
  g.restoreRandom();
});

test('Krise: mehrere Enden – unterschiedliche Verläufe führen zu verschiedenen Schlüssen', () => {
  const seen = {};
  const fin = (name, play) => { const g = alm(); still(g); g.Sim.krise.enable(); g.S().res.proviant = 5000; g.S().res.bretter = 500; play(g, g.Sim.krise, g.S()); const e = g.Sim.krise.ende(); seen[name] = e.id; assert.ok(e.titel && e.text && e.grund.length, name); g.restoreRandom(); return e; };
  // nichts getan: die Alm steht – allein
  assert.equal(fin('still', () => {}).id, 'allein');
  // zweimal geliefert, nie widersetzt
  assert.equal(fin('brav', (g, K, S) => { for (let i = 0; i < 2; i++) { S.res.bergkaese = 20; K.fordere({ sofort: true }); assert.equal(K.liefern().ok, true); g.run(300, () => !K.forderung()); } }).id, 'fahne');
  // widersetzt
  assert.equal(fin('stur', (g, K) => { K.fordere({ sofort: true, n: 2 }); K.widersetzen(); }).id, 'frei');
  // geholfen und verbündet
  assert.equal(fin('nachbarn', (g, K, S) => {
    for (const id of ['sonnberg', 'schwaig']) { S.krise.nb[id].not = 0.5; assert.equal(K.bote(id, 'hilfe', { gib: { proviant: 14 } }), true); }
    g.run(1500, () => g.Sim.stat('krise.geholfen') === 2 && !S.agents.some(a => a.duty));
    for (const id of ['sonnberg', 'schwaig']) { S.krise.nb[id].rel = Math.max(S.krise.nb[id].rel, 35); assert.equal(K.bote(id, 'buendnis'), true); }
    g.run(1500, () => K.buendnis().length === 2);
  }).id, 'talschaft');
  // Flüchtlinge aufgenommen, Bettlern gegeben
  assert.equal(fin('offen', (g, K, S) => { K.not('moar'); g.run(700, () => K.fluechtlinge().st === 'da'); K.aufnehmen(); K.bettler(2, { sofort: true }); g.run(2); K.almosen('geben'); }).id, 'offen');
  // aufgegeben
  assert.equal(fin('fort', (g, K) => K.merke('aufgegeben')).id, 'davon');
  // mehr Tote als Lebende
  assert.equal(fin('tod', (g, K, S) => { for (const a of S.agents.filter(q => q.base === 'knecht').slice(0, 3)) g.Sim.kampf.hurtAgent(a, 500, 'soeldner'); S.krise.bil.verloren += 2; }).id, 'kapelle');
  assert.ok(new Set(Object.values(seen)).size >= 6, JSON.stringify(seen));
});

test('Krise: Fortschrittsspeicher – Kennzahlen früherer Missionen zählen am Ende mit', () => {
  const g = alm(); still(g);
  const K = g.Sim.krise; K.enable();
  const mem = {}; K.fortschritt.store = { get: k => mem[k] ? JSON.parse(mem[k]) : null, set: (k, v) => { mem[k] = JSON.stringify(v); } };
  g.S().mission = 'k1'; K.fordere({ sofort: true, n: 2 }); K.widersetzen();
  const k1 = K.fortschritt.abschluss();
  assert.equal(k1.widersetzt, 1); assert.ok(mem[K.KEY]);
  g.restoreRandom();
  const h = alm(); still(h); h.Sim.krise.enable();
  h.Sim.krise.fortschritt.store = { get: k => mem[k] ? JSON.parse(mem[k]) : null, set: (k, v) => { mem[k] = JSON.stringify(v); } };
  h.S().mission = 'k2';
  assert.equal(h.Sim.krise.kennzahlen().widersetzt, 1, 'aus der früheren Mission');
  assert.equal(h.Sim.krise.kennzahlen({ gesamt: false }).widersetzt, 0);
  assert.equal(h.Sim.krise.fortschritt.lesen().letzte, 'k1');
  h.restoreRandom();
});

test('Krise: Speichern und Laden in jeder Phase', () => {
  const g = alm(); still(g);
  let S = g.S(); const K = g.Sim.krise;
  const cycle = what => { reload(g); S = g.S(); still(g); g.run(3); assert.ok(S.krise, what); };
  K.enable({ jahre: 'hart', obrigkeit: true, nachbarn: true }); S.res.proviant = 5000; S.res.bretter = 2000; S.res.bergkaese = 30;
  g.put('speicher', -20, 6); K.einlagern('bergkaese', 10); K.reserve('proviant', 20);
  K.fordere(); g.run(10); cycle('Trupp unterwegs');
  assert.equal(K.forderung().st, 'kommt'); assert.ok(K.figuren().length >= 4);
  g.run(400, () => K.forderung().st === 'da'); cycle('Trupp da');
  assert.equal(K.forderung().st, 'da'); assert.ok(K.forderung().liste);
  K.verstecken(); g.run(2); cycle('Durchsuchung');
  assert.equal(K.forderung().st, 'sucht');
  g.run(400, () => !K.forderung()); cycle('abgezogen');
  assert.equal(K.speicher().lager.bergkaese, 10); assert.equal(K.speicher().lager.proviant, 20);
  K.fordere({ art: 'quartier', sofort: true }); K.liefern(); cycle('Quartier');
  assert.equal(K.forderung().st, 'quartier'); assert.ok(S.krise.quart);
  K.widersetzen(); cycle('Gefecht'); for (const f of S.foes) { f.hp = 0; f.dead = true; } S.krise.verst = null; g.run(3);
  K.bote('sonnberg', 'hilfe', { gib: { proviant: 10 } });
  g.run(600, () => S.agents.some(a => a.duty && a.duty.k === 'bote' && a.duty.st === 'dort')); cycle('Bote beim Nachbarn');
  assert.ok(S.agents.some(a => a.duty && a.duty.k === 'bote' && a.duty.st === 'dort'));
  g.run(900, () => g.Sim.stat('krise.geholfen') === 1); assert.equal(g.Sim.stat('krise.geholfen'), 1);
  K.not('moar'); g.run(700, () => K.fluechtlinge().st === 'da'); cycle('Flüchtlinge warten');
  assert.equal(K.fluechtlinge().st, 'da'); K.aufnehmen(2);
  K.bettler(2, { sofort: true }); g.run(2); K.almosen('arbeit'); cycle('Bettler arbeiten');
  assert.equal(K.bettelzug().st, 'arbeit');
  g.Sim.jahr.setSeason('winter'); g.run(720); cycle('harter Winter');
  assert.ok(K.schnee().wege > 0.2); assert.equal(K.jahr().art, 'hart');
  g.run(200);
  assert.doesNotThrow(() => JSON.parse(g.Sim.serialize()));
  g.restoreRandom();
});

test('Krise: alte Spielstände bekommen die Felder nachgetragen (alles aus)', () => {
  const g = alm();
  const old = JSON.parse(readFileSync(new URL('./fixtures/stand-v1.json', import.meta.url), 'utf8'));
  g.Sim.load(old.sim || old);
  const Y = g.S().krise;
  assert.ok(Y && !Y.on.jahre && !Y.on.obrigkeit && !Y.on.nachbarn);
  assert.equal(g.Sim.krise.faktor('milch'), 1); assert.equal(g.S().res.doerrobst, 0);
  g.run(60);
  // ein Stand dieser Version ohne S.krise (Modul fehlte) und einer mit halbem Zustand
  const h = alm(); const j = JSON.parse(h.Sim.serialize()); delete j.krise; h.Sim.load(j);
  assert.equal(h.Sim.krise.active(), false); h.run(30);
  const j2 = JSON.parse(h.Sim.serialize()); j2.krise = { on: { jahre: true }, jahr: { art: 'gibtsnicht', n: 3 }, lager: { quatsch: 4, proviant: 5 } }; h.Sim.load(j2);
  assert.equal(h.Sim.krise.jahr().art, 'normal'); assert.deepEqual(h.S().krise.lager, { proviant: 5 }); h.run(30);
  g.restoreRandom(); h.restoreRandom();
});

test('Krise: Missionen schalten über mission.krise ein; Endlosspiel würfelt Jahrgänge nach Schwierigkeit', () => {
  const g = boot(Object.assign({}, ALM, { mode: 'tutorial', seasons: true }), 2);
  assert.equal(g.Sim.krise.active(), false);
  g.restoreRandom();
  const m = { id: 'kt', season: 'sommer', seasons: true, krise: { jahre: ['schlecht', 'hart'], nachbarn: ['sonnberg'], rel: -20 }, start: Object.assign({ buildings: [], res: {} }, ALM), steps: [] };
  const { Sim } = g; Sim.newGame(m);
  assert.equal(Sim.krise.jahr().art, 'schlecht'); assert.equal(Sim.S.krise.next, 'hart');
  assert.deepEqual(Sim.krise.nachbarn().map(n => n.id), ['sonnberg']); assert.equal(Sim.krise.obrigkeit().rel, -20);
  assert.equal(Sim.krise.an().obrigkeit, false);
  // Endlos: auf „Friedlich“ gibt es keine schlechten Jahrgänge, auf „Hart“ öfter als auf „Normal“
  const share = diff => { const e = alm(null, 9); e.Sim.schwierigkeit.set(diff); e.Sim.krise.enable({ jahre: true }); let bad = 0; for (let i = 0; i < 300; i++) { e.Sim.jahr.setSeason('winter'); e.Sim.jahr.setSeason('fruehling'); if (e.BALANCE.krise.jahre[e.Sim.krise.jahr().art].hart) bad++; } e.restoreRandom(); return bad / 300; };
  const f = share('friedlich'), n = share('normal'), h = share('hart');
  assert.equal(f, 0); assert.ok(n > 0.25 && n < 0.55, 'normal ' + n); assert.ok(h > n + 0.05, `hart ${h} > normal ${n}`);
});

// ----------------------------------------------------------------------------------------------------------------------
// Ausgewogenheit: drei Jahre (gut, schlecht, harter Winter) mit einfachen „Spielern“.
//   vorausschauend  Speicher, zweiter Heustadel, zwei Holzknechte, kauft im Herbst nach dem Winterbericht ein, lagert ein, räumt Schnee,
//                   gibt das Vieh ins Tal, wenn das Heu nicht reicht
//   sorglos         verkauft alles, kauft nur das Nötigste, räumt keinen Schnee
//   nachbar / eigenbroetler   mittlere Vorsorge; der eine hilft Nachbarn, die bitten, der andere nicht – im harten Winter bitten beide selbst
function lauf(stil, seed = 1, log = false) {
  const g = boot(Object.assign({ mode: 'endless', seasons: true }, ALM, { res: { taler: 120, bretter: 60, proviant: 160 } }), seed);
  const { Sim, SEASONS, BALANCE } = g, K = Sim.krise; let S = g.S();
  Sim.jahr.setSeason('fruehling');
  Sim.events.random(false); S.kampf.next = 1e9;
  K.enable({ jahre: ['gut', 'schlecht', 'hart'], nachbarn: true });
  const klug = stil === 'vorausschauend', hilft = stil === 'nachbar', mittel = stil === 'nachbar' || stil === 'eigenbroetler';
  if (mittel) K.raeumen(true);
  if (klug) { g.put('speicher', -20, 6); g.put('heuschober', -34, 28); for (const b of S.buildings) if (b.type === 'holzfaeller') Sim.setStaff(b.id, 2); K.raeumen(true); }
  const m = { hungerS: 0, kaltS: 0, kuhTot: 0, fort: 0, schaden: 0, gesendet: 0, bekommen: 0, gebeten: 0, erhalten: 0, log: [] };
  g.Bus.on('cow:died', () => m.kuhTot++); g.Bus.on('agent:left', () => m.fort++); g.Bus.on('agent:died', () => m.fort++);
  g.Bus.on('building:damaged', (b, c) => { if (c === 'schnee') m.schaden++; });
  g.Bus.on('krise:bote', (a, nb, e) => { if (e.anliegen === 'bitte') { m.gebeten++; if (e.ok) m.erhalten += Object.values(e.bekommt).reduce((s, n) => s + n, 0); } });
  let lastDay = 0, jahrN = 1;
  const DT = 1 / 20, tage = 3 * 17 + 4;
  while (S.day <= tage && K.jahr().n <= 3) {
    Sim.update(DT);
    if (S.fed < 1) m.hungerS += DT; if (S.warm < 1) m.kaltS += DT;
    // Händler: der Kluge kauft Vorräte, der Sorglose verkauft alles und kauft nur das Nötigste
    const t = S.trader;
    if (t && t.state === 'waiting' && !t.done) {
      t.done = 1;
      for (const k of ['bergkaese', 'sirup']) Sim.sell(k, 99);
      if (klug) {
        const wb = K.winterbericht(), herbst = S.season === 'herbst' || S.season === 'sommer';
        const zielP = herbst ? Math.ceil(wb.essen.proTag * K.jahr().tageWinter * 1.3) + 40 : 120;
        if (S.res.proviant + (K.speicher().lager.proviant || 0) < zielP) Sim.buy('proviant', zielP - Math.floor(S.res.proviant) - (K.speicher().lager.proviant || 0));
        if (herbst) { const zb = Math.ceil(wb.holz.proTag * K.jahr().tageWinter * 1.3) + 20; if (S.res.bretter < zb) Sim.buy('bretter', Math.min(40, zb - Math.floor(S.res.bretter))); }
      } else { if (S.res.proviant < (mittel ? 90 : 40)) Sim.buy('proviant', mittel ? 90 : 40); Sim.sell('bretter', Math.max(0, Math.floor(S.res.bretter) - 30)); Sim.sell('kaese', 99); }
    }
    if (S.day !== lastDay) {
      lastDay = S.day;
      if (klug) {
        // einlagern, was über den Bedarf einiger Tage hinausgeht; im Herbst notfalls Vieh ins Tal
        if (S.res.proviant > 90) K.einlagern('proviant', Math.floor(S.res.proviant - 90));
        if (S.season === 'herbst' && S.seasonDay >= 1) { const wb = K.winterbericht(); if (!wb.heu.reicht && !S.jahr.tal.length && !Sim.jahr.abtriebBlock()) { m.log.push(`Tag ${S.day}: Abtrieb (Heu ${Math.floor(wb.heu.vorrat)}, reicht ${wb.heu.tage.toFixed(1)} von ${wb.winter} Tagen)`); Sim.jahr.abtrieb(); } }
      }
      for (const n of K.nachbarn()) {
        if (hilft && n.bitte && !n.bote && n.bitte.was !== 'wehr' && S.res.proviant >= 40) { if (K.bote(n.id, 'hilfe', { gib: { proviant: 12 } })) m.gesendet += 12; }
      }
      // in der Not (harter Winter, Jahr 3) bitten beide um Hilfe
      if (K.jahr().n === 3 && S.season === 'winter' && mittel) { const wb = K.winterbericht(); if (!wb.essen.reicht || !wb.holz.reicht) for (const n of K.nachbarn().sort((a, b) => b.rel - a.rel)) if (!n.tot && !n.bote) { K.bote(n.id, 'bitte', { was: !wb.essen.reicht ? 'essen' : 'holz' }); break; } }
      if (log && (S.seasonDay === 0)) m.log.push(`Tag ${S.day} ${SEASONS[S.season].name} (${K.jahr().name}): Leute ${S.agents.length}, Kühe ${S.cows.length}+${S.jahr.tal.length} Tal, Taler ${Math.floor(S.res.taler)}, Proviant ${Math.floor(S.res.proviant)}+${K.speicher().lager.proviant || 0}, Heu ${Math.floor(S.res.heu)}, Bretter ${Math.floor(S.res.bretter)}, Ampel ${K.winterbericht().ampel}`);
    }
    S = g.S();
  }
  const out = { stil, leute: S.agents.length, kuehe: S.cows.length + S.jahr.tal.length, taler: Math.floor(S.res.taler), hungerStd: +(m.hungerS / 30).toFixed(1), kaltStd: +(m.kaltS / 30).toFixed(1), kuhTot: m.kuhTot, fort: m.fort, dachschaden: Sim.stat('krise.dachschaden'), ruinen: S.buildings.filter(b => Sim.hpOf(b) < 0.5).length,
    gesendet: m.gesendet, gebeten: m.gebeten, erhalten: m.erhalten, nachbarnTot: K.nachbarn().filter(n => n.tot).length, rel: K.nachbarn().map(n => Math.round(n.rel)).join('/'), ende: K.ende({ gesamt: false }).id, log: m.log };
  g.restoreRandom(); return out;
}

test('Krise: Ausgewogenheit über drei Jahre – Vorsorge trägt durch Missernte und harten Winter, Sorglosigkeit nicht', () => {
  const klug = lauf('vorausschauend'), sorglos = lauf('sorglos');
  assert.equal(klug.fort, 0, JSON.stringify(klug)); assert.equal(klug.hungerStd, 0); assert.equal(klug.kaltStd, 0); assert.equal(klug.ruinen, 0); assert.equal(klug.dachschaden, 0);
  assert.equal(klug.leute, 6); assert.ok(klug.kuehe >= 5);
  assert.ok(sorglos.fort >= 1 && sorglos.hungerStd > 5, 'Hunger und Abwanderung: ' + JSON.stringify(sorglos));
  assert.ok(sorglos.ruinen >= 2 && sorglos.dachschaden > 20, 'eingebrochene Dächer');
  assert.ok(['kapelle', 'davon'].includes(sorglos.ende), sorglos.ende); assert.equal(klug.ende, 'allein');
});

test('Krise: Ausgewogenheit – Hilfe für Nachbarn kostet spürbar und zahlt sich in der Not aus', () => {
  const hilft = lauf('nachbar'), allein = lauf('eigenbroetler');
  assert.ok(hilft.gesendet >= 48, 'Hilfe kostet: ' + JSON.stringify(hilft));
  assert.ok(hilft.erhalten >= 40, 'und kommt in der Not zurück');
  assert.equal(allein.gesendet, 0); assert.equal(allein.erhalten, 0, 'wer nie half, bekommt nichts: ' + JSON.stringify(allein));
  assert.ok(hilft.nachbarnTot <= allein.nachbarnTot && allein.nachbarnTot >= 1, 'ohne Hilfe gehen Nachbarhöfe unter');
});
