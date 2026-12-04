// Tests zur Seilschaft (Issue #1): Gipfelgeher verschwinden nicht mehr am Joch, sondern gehen den Gipfelanstieg sichtbar – geführt am Seil
// hinter dem Bergführer, sonst allein. Geprüft wird Schritt für Schritt, dass Gast und Führer AUF der Route stehen (Terrain.routes.gipfel),
// dazu Gipfelrast und Gipfelbuch, Bezahlung, Abweisung ohne Klettersteig, Umkehr bei Wettersturz, Nacht, verfallendem Klettersteig und
// Ausfall des Führers, Bergung eines Verstiegenen, Speichern/Laden in jeder Phase, Dauerbetrieb und die gewöhnliche Alm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const HG = { size: 'mittel', land: 'hochgebirge' }, BA = { size: 'gross', land: 'bergalm' };
const alm = (map, extra) => Object.assign({ mode: 'endless', seasons: false, map }, JSON.parse(JSON.stringify(ALM)), extra);
const quiet = g => { g.Sim.events.random(false); g.S().berg.wsGap = 1e9; };
const setSeil = (g, id, v = 1) => { const e = g.S().berg.seg[id] || (g.S().berg.seg[id] = { s: {}, job: null }); if (v) e.s.seil = v; else delete e.s.seil; };
const klettersteig = (g, v = 1) => { for (const s of g.Sim.berg.segments()) if (s.klettern) setSeil(g, s.id, v); };
const count = (g, ev) => { const l = []; g.Bus.on(ev, (...a) => l.push(a)); return l; };
// Abstand eines Punkts zur Gipfelroute und seine Strecke entlang der Route (Meter ab dem ersten Punkt)
function onRoute(g, x, z) {
  const P = g.Terrain.routes.gipfel.pts; let best = 1e9, at = 0, cum = 0;
  for (let i = 1; i < P.length; i++) {
    const ax = P[i - 1][0], az = P[i - 1][1], dx = P[i][0] - ax, dz = P[i][1] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t), len = Math.sqrt(l2);
    if (d < best - 1e-9) { best = d; at = cum + len * t; }
    cum += len;
  }
  return { d: best, s: at };
}
// Alm mit Gasthaus (reichlich Vorrat), Bergführer und – wenn gewünscht – fertigem Klettersteig; die Uhr steht (Vormittag), bis ein Test sie laufen lässt
function welt(map, opt = {}) {
  const g = boot(alm(map, { clock: opt.clock || 9 }), opt.seed || 1); quiet(g);
  const S = g.S(); S.frozenClock = !opt.uhr;
  Object.assign(S.res, { bretter: 900, eisen: 90, taler: 500, proviant: 5000, kaese: 500, sirup: 500, milch: 500, bergzeug: 0 });
  const inn = g.put('wirtshaus', 4, 34); g.put('lager_gaeste', 16, 40); g.run(3); assert.ok(inn.worker, 'das Gasthaus hat einen Wirt');
  if (opt.steig !== false) klettersteig(g);
  let f = null; if (opt.fuehrer !== false) { f = g.Sim.X.addAgent({ name: 'Korbinian', look: 'knecht', x: 6, z: 40 }); assert.equal(g.Sim.schafe.setGuide(f.id), true); }
  if (!opt.zustrom) g.Sim.gaeste.enable(false);   // nur die Gäste des Tests – der Dauerbetrieb lässt den Zustrom laufen
  const G = g.Sim.gaeste, tote = count(g, 'berg:tot'), touren = count(g, 'guide:tour'), umkehr = count(g, 'guest:umkehr'), gipfel = count(g, 'guest:summit');
  const gaeste = (n = 2) => G.spawn(n, { goal: 'gipfel', arrived: true });
  const st = q => G.steig(q);
  return Object.assign(g, { inn, f, G, tote, touren, umkehr, gipfel, gaeste, st, sf: g.Sim.schafe });
}
// bis die Seilschaft steht (alle Gäste angeseilt und im Aufstieg)
const amSeil = (g, gs, sec = 900) => assert.ok(g.run(sec, () => gs.every(q => q.seil && g.st(q) && g.st(q).ph === 'auf' && g.st(q).d > 2)) >= 0, 'die Seilschaft steigt ein');
const unten = (g, gs, sec = 1500) => assert.ok(g.run(sec, () => gs.every(q => q.state !== 'away')) >= 0, 'alle sind wieder unten');
// nichts hängt: keine Führung, kein Gast am Berg, der Führer ist frei und steht wieder auf der Spielfläche
function sauber(g, gs) {
  const S = g.S();
  assert.equal(g.sf.tour(), null, 'keine Führung mehr'); assert.equal(g.sf.lostGuests().length, 0);
  for (const q of gs) { assert.ok(q.state !== 'away' && !q.kl && !q.seil, `${q.name} ist nicht mehr am Berg (${q.state})`); }
  for (const q of S.guests) assert.ok(!q.kl || q.state === 'away');
  if (g.f && S.agents.includes(g.f)) { assert.ok(!g.f.roped, 'der Führer ist vom Seil'); assert.ok(g.Terrain.inPlay(g.f.x, g.f.z) || onRoute(g, g.f.x, g.f.z).d < 3, 'der Führer steht nicht im Nirgendwo'); }
}

for (const [name, map] of [['Hochgebirge', HG], ['Bergalm', BA]]) test(`${name}: Die Seilschaft geht den Anstieg Punkt für Punkt – Führer voraus, Gäste dahinter; Gipfelrast, Gipfelbuch, Abstieg, Lohn`, () => {
  const g = welt(map), S = g.S(), T = g.Terrain, B = g.Sim.berg, ZG = g.BALANCE.schafe.guide, GA = g.BALANCE.gaeste;
  S.berg.kreuz.st = 5; S.berg.kreuz.hp = 1;   // das Kreuz steht: oben liegt ein Gipfelbuch
  const buch0 = B.kreuz().buch, gipfel0 = g.Sim.stat('berg.gipfel'), taler0 = S.res.taler;
  const gs = g.gaeste(3);
  // Sammeln: Der Führer nimmt die Gruppe am Gasthaus an – wer fertig gegessen hat, wartet dort auf ihn und die Tischnachbarn
  assert.ok(g.run(300, () => !!g.sf.tour()) >= 0, 'der Führer nimmt die Gruppe an'); assert.equal(g.sf.tour().st, 'sammeln');
  let fern = 0;
  assert.ok(g.run(200, () => { for (const q of gs) if (q.gf && Math.hypot(q.x - g.inn.x, q.z - g.inn.z) > 16) fern++; return g.sf.tour() && g.sf.tour().st === 'auf'; }) >= 0, 'gemeinsamer Aufbruch');
  assert.equal(fern, 0, 'vor dem Aufbruch geht keiner der Geführten allein los');
  assert.ok(gs.every(q => q.gf === g.sf.tour().id && q.state === 'walk' && q.then === 'exitN'), 'alle drei brechen miteinander auf'); assert.equal(g.sf.tour().n, 3);
  for (const q of gs) assert.ok(Math.hypot(q.x - g.f.x, q.z - g.f.z) < 6, 'die Gruppe steht beim Führer am Gasthaus');
  // Anmarsch: als Gruppe über den Steig – der Führer voraus, die Gäste in kurzem Abstand dahinter (angeseilt wird erst am Einstieg)
  let zerstreut = 0, hinten = 0, schritte = 0, weit = 0;
  const marsch = () => {
    const w = gs.filter(q => q.state === 'walk' && q.then === 'exitN'); if (w.length < 3) return;
    schritte++;
    let m = 0; for (const p of w) for (const q of w) m = Math.max(m, Math.hypot(p.x - q.x, p.z - q.z)); if (m > 9) zerstreut++; weit = Math.max(weit, m);
    const lead = w.find(q => q.mo === 1), z = g.G.voraus(lead, ZG.vor);
    if (schritte > 90 && Math.hypot(g.f.x - z[0], g.f.z - z[1]) > 0.8) hinten++;   // nach dem Aufschließen: immer ein Stück vor dem Ersten
    assert.ok(gs.every(q => !q.seil && !q.kl), 'im Anmarsch ist noch niemand angeseilt');
    if (schritte > 90) assert.equal(g.f.roped, true, 'wer mit dem Führer geht, ist (auf dem Gletscher) am Seil sicher');
  };
  assert.ok(g.run(900, () => { marsch(); return g.sf.tour() && g.sf.tour().st === 'seil'; }) >= 0, 'am Einstieg wird angeseilt');
  assert.ok(schritte > 300, 'ein wirklicher Anmarsch'); assert.equal(zerstreut, 0, `die Gruppe bleibt beisammen (größter Abstand ${weit.toFixed(1)} m)`); assert.equal(hinten, 0, 'der Führer geht voraus');
  const base = g.G.steigPos(0); assert.ok(Math.hypot(base[0] - T.pass.x, base[1] - T.pass.z) < 6, 'der Einstieg liegt am Joch');
  amSeil(g, gs); assert.equal(g.sf.tour().st, 'oben');
  assert.equal(S.res.bergzeug, 0, 'die Gäste gehen mit dem Leihzeug des Führers'); assert.equal(g.f.zeug, 2, 'der Führer hat eigenes Bergzeug');
  // Aufstieg: in jedem Schritt alle auf der Route, der Führer voraus, die Gäste in Seilabstand dahinter – weit jenseits der Spielfläche
  let n = 0, maxOff = 0, minGap = 1e9, maxGap = 0, draussen = 0, hoch = 0, phasen = new Set();
  const pruefe = () => {
    const rf = onRoute(g, g.f.x, g.f.z), rs = gs.map(q => onRoute(g, q.x, q.z)); n++;
    maxOff = Math.max(maxOff, rf.d, ...rs.map(r => r.d));
    const ph = g.st(gs[0]).ph; phasen.add(ph);
    assert.ok(gs.every(q => g.st(q).ph === ph), 'alle am Seil sind in derselben Phase');
    // der Führer ist immer der Oberste: voraus im Aufstieg, sichernd im Abstieg
    for (const r of rs) assert.ok(rf.s > r.s + 0.5, `der Führer ist über den Gästen (${rf.s.toFixed(1)} gegen ${r.s.toFixed(1)}, Phase ${ph})`);
    const order = gs.slice().sort((p, q) => g.st(p).slot - g.st(q).slot).map(q => onRoute(g, q.x, q.z).s);
    for (let i = 1; i < order.length; i++) { const gap = order[i - 1] - order[i]; minGap = Math.min(minGap, gap); maxGap = Math.max(maxGap, gap); }
    const gap0 = rf.s - order[0]; minGap = Math.min(minGap, gap0); maxGap = Math.max(maxGap, gap0);
    if (!T.inPlay(g.f.x, g.f.z)) draussen++;
    hoch = Math.max(hoch, T.h(g.f.x, g.f.z));
    assert.ok(gs.every(q => q.state === 'away' && q.seil), 'am Seil'); assert.equal(g.f.roped, true);
  };
  assert.ok(g.run(600, () => { pruefe(); return g.st(gs[0]).ph === 'oben'; }) >= 0, 'die Seilschaft erreicht den Gipfel');
  assert.ok(maxOff < 0.3, `niemand weicht von der Route ab (größter Abstand ${maxOff.toFixed(2)} m)`);
  assert.ok(minGap > GA.seilGap - 0.4 && maxGap < GA.seilGap + 0.4, `Seilabstand gehalten: ${minGap.toFixed(2)}…${maxGap.toFixed(2)} m`);
  assert.ok(draussen > n * 0.5, 'der größte Teil des Anstiegs liegt außerhalb der Spielfläche – und ist trotzdem ein wirklicher Weg');
  // am Gipfel: beim Kreuz, hoch über dem Joch; das Gipfelbuch zählt, sobald sie oben stehen
  const top = T.summit;
  assert.ok(Math.hypot(g.f.x - top.x, g.f.z - top.z) < 3.5 && Math.hypot(g.f.x - top.x, g.f.z - top.z) > 2.2, 'der Führer steht neben dem Kreuz, nicht in seinem Sockel');
  for (const q of gs) assert.ok(Math.hypot(q.x - top.x, q.z - top.z) < 9 && Math.hypot(q.x - top.x, q.z - top.z) > 2.2, 'die Gäste stehen am Gipfel');
  assert.ok(hoch > T.h(T.pass.x, T.pass.z) + 120, 'hoch über dem Joch');
  assert.equal(g.gipfel.length, 3); assert.ok(g.gipfel.every(e => e[1] === true));
  g.run(2); assert.equal(B.kreuz().buch, buch0 + 3, 'drei Einträge im Gipfelbuch'); assert.equal(g.Sim.stat('berg.gipfel'), gipfel0 + 3);
  assert.ok(gs.every(q => q.top === 1 && !q.summited), 'oben, aber noch nicht zurück'); assert.equal(g.touren.length, 0, 'gezahlt wird unten');
  const rast = g.run(200, () => g.st(gs[0]).ph !== 'oben'); assert.ok(rast >= GA.gipfelRast - 3 && rast < 60, `kurze Rast am Kreuz (${rast.toFixed(0)} s)`);
  // Abstieg: wieder Schritt für Schritt auf der Route, der Führer sichert von oben
  n = 0; maxOff = 0; minGap = 1e9; maxGap = 0;
  assert.ok(g.run(600, () => { if (gs.every(q => g.st(q))) pruefe(); return gs.some(q => !g.st(q)); }) >= 0, 'die Seilschaft steigt ab');
  assert.ok(maxOff < 0.3 && n > 500, 'auch im Abstieg auf der Route'); assert.ok(phasen.has('auf') && phasen.has('oben') && phasen.has('ab'));
  unten(g, gs);
  assert.ok(g.run(60, () => g.touren.length === 3) >= 0, 'unten wird der Führer bezahlt');
  assert.equal(g.Sim.stat('schafe.gefuehrt'), 3); assert.equal(g.Sim.stat('earned.fuehrer'), 3 * ZG.fee); assert.equal(g.Sim.stat('earned.leihzeug'), 3 * g.BALANCE.berg.zeug.leih);
  assert.ok(S.res.taler >= taler0 + 3 * (ZG.fee + g.BALANCE.berg.zeug.leih));
  assert.ok(gs.every(q => q.summited && q.goal === 'gipfel')); g.run(5); sauber(g, gs);
  // … die Gäste kehren noch einmal ein – und gehen auch den Rückweg gemeinsam: der Führer hinter dem Letzten bis zum Gasthaus
  let heimN = 0, heimFern = 0, heimWeit = 0;
  assert.ok(g.run(900, () => {
    const w = gs.filter(q => q.state === 'walk' && q.heim);
    if (w.length === 3) { heimN++; let m = 0; for (const p of w) for (const q of w) m = Math.max(m, Math.hypot(p.x - q.x, p.z - q.z)); heimWeit = Math.max(heimWeit, m); if (m > 9) heimFern++;
      if (heimN > 90 && Math.min(...w.map(q => Math.hypot(q.x - g.f.x, q.z - g.f.z))) > ZG.hinter + 1.5) heimFern++; }
    return gs.every(q => q.state === 'eat' || q.state === 'rest');
  }) >= 0, 'zurück im Gasthaus');
  assert.ok(heimN > 200, 'ein wirklicher Heimweg'); assert.equal(heimFern, 0, `Rückweg gemeinsam, der Führer dicht dahinter (größter Abstand der Gäste ${heimWeit.toFixed(1)} m)`);
  assert.ok(g.run(900, () => T.inPlay(g.f.x, g.f.z) && Math.hypot(g.f.x - g.inn.x, g.f.z - g.inn.z) < 14) >= 0, 'der Führer wartet wieder am Gasthaus');
  assert.equal(g.tote.length, 0); assert.equal(B.falls().length, 0); assert.equal(g.umkehr.length, 0);
});

test('Ohne Klettersteig steigt niemand auf den Eiskogel: Abweisung wie bisher – keine Führung, niemand am Berg', () => {
  const g = welt(HG, { steig: false }), gs = g.gaeste(2);
  g.run(3); assert.ok(gs.every(q => q.goal === 'einkehr')); assert.ok(g.Sim.stat('berg.abgewiesen') >= 2);
  assert.ok(g.toasts.some(t => /Wanderer wollten auf den Eiskogel.*nicht gesichert/.test(t)));
  let weg = false; g.run(500, () => { if (gs.some(q => q.state === 'away' || q.kl) || g.sf.tour()) weg = true; });
  assert.equal(weg, false, 'niemand geht los'); assert.equal(g.touren.length, 0);
  // verfällt der Klettersteig, während die Gäste schon zum Joch unterwegs sind, kehren sie am Einstieg um, statt zu verschwinden
  const h = welt(HG), hs = h.gaeste(2);
  assert.ok(h.run(400, () => hs.every(q => q.state === 'walk' && q.then === 'exitN')) >= 0); klettersteig(h, 0);
  assert.ok(h.run(900, () => hs.every(q => q.state !== 'walk' || q.then !== 'exitN')) >= 0);
  assert.ok(hs.every(q => !q.kl && q.state !== 'away'), 'kein Einstieg'); h.run(30); sauber(h, hs); assert.equal(h.touren.length, 0);
});

test('Wettersturz mitten im Aufstieg: Die Seilschaft kehrt geordnet um – niemand stirbt, niemand stürzt, alle kommen ins Gasthaus', () => {
  const g = welt(HG), S = g.S(), gs = g.gaeste(3);
  amSeil(g, gs); assert.ok(g.run(300, () => g.st(gs[0]).frac > 0.45) >= 0);
  const hoch = g.st(gs[0]).d; g.Sim.berg.setSnow(1);   // dazu Neuschnee: am Seil trotzdem kein Sturz
  assert.ok(g.Sim.berg.wettersturz({ warn: 0, dur: 400 })); g.run(2.5);
  assert.ok(gs.every(q => g.st(q).ph === 'ab'), 'alle kehren um'); assert.equal(g.umkehr.length, 3); assert.ok(g.umkehr.every(e => e[1] === 'wetter'));
  assert.ok(g.toasts.some(t => /Gipfelgeher kehren um/.test(t)));
  let maxOff = 0;
  assert.ok(g.run(600, () => { for (const q of gs) if (g.st(q)) { maxOff = Math.max(maxOff, onRoute(g, q.x, q.z).d); assert.ok(g.st(q).d <= hoch + 12, 'es geht nur noch abwärts'); } const r = onRoute(g, g.f.x, g.f.z); if (gs.some(q => g.st(q))) maxOff = Math.max(maxOff, r.d); return gs.every(q => q.state !== 'away'); }) >= 0, 'alle erreichen das Joch');
  assert.ok(maxOff < 0.3, 'auf dem Steig hinunter');
  assert.ok(gs.every(q => !q.summited && q.goal === 'einkehr' && q.top === 0), 'der Gipfel gilt als nicht erreicht'); assert.equal(g.gipfel.length, 0);
  assert.ok(g.run(900, () => gs.every(q => q.state === 'eat' || q.state === 'rest' || q.state === 'sleep')) >= 0, 'zurück im Gasthaus');
  assert.equal(g.tote.length, 0); assert.equal(g.Sim.berg.falls().length, 0); assert.equal(g.Sim.stat('berg.stuerze'), 0);
  assert.equal(g.touren.length, 3, 'der Führer hat sie heil heruntergebracht und wird bezahlt');
  g.run(10); sauber(g, gs); assert.ok(S.agents.includes(g.f) && !(g.f.hp < 1));
  // Gewitter auf der Alm wirkt genauso; wer schon oben war, hat den Gipfel
  const h = welt(HG), hs = h.gaeste(2); amSeil(h, hs); assert.ok(h.run(400, () => h.st(hs[0]).ph === 'oben') >= 0); h.run(3);
  h.Sim.setWeather('storm', 300); h.run(2.5); assert.ok(hs.every(q => h.st(q).ph === 'ab'), 'die Rast wird abgebrochen');
  unten(h, hs); assert.ok(hs.every(q => q.summited && q.top === 1)); h.run(10); sauber(h, hs);
});

test('Nacht: Wer es nicht mehr schafft, bleibt über Nacht und bricht in aller Früh auf; eine verspätete Seilschaft kehrt vor der Dunkelheit um', () => {
  // Ankunft am Nachmittag: Der Tag reicht nicht mehr für den Eiskogel
  const g = welt(HG, { uhr: true, clock: 12.2 }), S = g.S(), gs = g.gaeste(2);
  assert.ok(g.G.tourZeit(gs[0]) / g.BALANCE.dayLength * 24 > 7, 'die Tour dauert den halben Tag');
  assert.ok(g.run(400, () => gs.every(q => q.morgen === 1)) >= 0, 'sie verschieben den Gipfel auf morgen'); assert.ok(gs.every(q => q.bed && q.state === 'rest' && /morgen/.test(q.status)));
  let nachts = 0;
  assert.ok(g.run(2000, () => { if (g.Sim.isNight() && S.guests.some(q => q.state === 'away')) nachts++; return gs.every(q => q.state === 'away'); }) >= 0, 'am Morgen steigen sie ein');
  assert.equal(S.day, 2); assert.ok(S.clock < 9, `früh am Tag (${S.clock.toFixed(1)} Uhr)`); assert.ok(gs.every(q => q.gf), 'der Führer ist dabei');
  assert.ok(g.run(2000, () => { if (g.Sim.isNight() && S.guests.some(q => q.state === 'away')) nachts++; return gs.every(q => q.summited && q.state !== 'away'); }) >= 0, 'und kommen vom Gipfel zurück');
  assert.equal(S.day, 2); assert.ok(S.clock < g.Sim.nightFrom(), `vor der Nacht (${S.clock.toFixed(1)} Uhr)`); assert.equal(nachts, 0, 'nachts ist niemand am Berg');
  g.run(2); assert.equal(g.umkehr.length, 0); assert.equal(g.touren.length, 2);
  const left = count(g, 'guest:left');
  assert.ok(g.run(2500, () => left.length >= 2) >= 0, 'danach reisen sie ab'); g.run(5); sauber(g, gs); assert.equal(S.guests.filter(q => gs.includes(q)).length, 0);
  // verspätet (die Uhr wird mitten im Aufstieg auf den späten Nachmittag gestellt): Umkehr, ehe es dunkel ist
  const h = welt(HG, { uhr: true, clock: 6 }), HS = h.S(), hs = h.gaeste(2);
  amSeil(h, hs, 1500); assert.ok(h.run(300, () => h.st(hs[0]).frac > 0.3) >= 0); HS.clock = 18.2; h.run(2.5);
  assert.ok(hs.every(q => h.st(q).ph === 'ab'), 'die Seilschaft kehrt um'); assert.ok(h.umkehr.every(e => e[1] === 'nacht')); assert.equal(h.umkehr.length, 2);
  unten(h, hs); assert.ok(HS.clock < h.Sim.nightFrom() + 0.2 && HS.day === 1, `vor der Nacht am Joch (${HS.clock.toFixed(1)} Uhr)`);
  assert.ok(h.run(900, () => hs.every(q => q.state !== 'walk')) >= 0); h.run(10); sauber(h, hs); assert.equal(h.tote.length, 0);
  assert.ok(hs.every(q => !q.summited && q.goal === 'einkehr'));
});

test('Verfällt der Klettersteig während der Tour, kommt herunter, wer oben ist', () => {
  const g = welt(HG), gs = g.gaeste(2);
  amSeil(g, gs); assert.ok(g.run(300, () => g.st(gs[0]).frac > 0.6) >= 0);
  klettersteig(g, 0); g.run(2.5); assert.equal(g.Sim.berg.offen('gipfel'), false);
  assert.ok(gs.every(q => g.st(q).ph === 'ab'), 'ohne Klettersteig geht es nicht weiter hinauf'); assert.ok(g.umkehr.every(e => e[1] === 'zu'));
  unten(g, gs); g.run(10); sauber(g, gs); assert.equal(g.tote.length, 0);
  // am Gipfel überrascht: die Rast geht zu Ende, dann der Abstieg – der Gipfel zählt
  const h = welt(HG), hs = h.gaeste(2); amSeil(h, hs); assert.ok(h.run(400, () => h.st(hs[0]).ph === 'oben') >= 0); klettersteig(h, 0);
  unten(h, hs); assert.ok(hs.every(q => q.summited)); h.run(10); sauber(h, hs); assert.equal(h.touren.length, 2);
});

test('Der Führer fällt aus (krank, abgelöst, tot): Die Gäste kehren um und kommen allein herunter – ohne Lohn, ohne Hänger', () => {
  for (const wie of ['krank', 'abgeloest', 'tot', 'anseilen', 'abstieg']) {
    const g = welt(HG), S = g.S(), gs = g.gaeste(2);
    if (wie === 'anseilen') assert.ok(g.run(900, () => gs.some(q => g.st(q) && g.st(q).ph === 'seil')) >= 0);   // einer wartet schon am Einstieg
    else { amSeil(g, gs); assert.ok(g.run(300, () => g.st(gs[0]).frac > 0.4) >= 0); }
    if (wie === 'abstieg') {   // der Führer wird mitten im Abstieg geholt (Werbetrupp): die Gäste steigen ohne Seil weiter ab – der Gipfel zählt, Lohn gibt es keinen
      assert.ok(g.run(600, () => g.st(gs[0]).ph === 'ab' && g.st(gs[0]).frac < 0.7) >= 0);
      g.Sim.X.endDuty(g.f, 'tot'); g.Sim.X.freeAgent(g.f); S.agents.splice(S.agents.indexOf(g.f), 1); g.Bus.emit('agent:remove', g.f); g.run(1.5);
      assert.equal(g.sf.tour(), null); assert.ok(gs.every(q => g.st(q).ph === 'ab' && !q.seil && !q.gf && /ohne Bergführer/.test(q.status)));
      unten(g, gs); assert.ok(gs.every(q => q.summited)); g.run(20); assert.equal(g.touren.length, 0); sauber(g, gs); continue;
    }
    if (wie === 'krank' || wie === 'anseilen') g.Sim.X.endDuty(g.f, 'krank');
    else if (wie === 'abgeloest') assert.equal(g.sf.setGuide(null), true);
    else { g.Sim.X.endDuty(g.f, 'tot'); g.Sim.X.freeAgent(g.f); S.agents.splice(S.agents.indexOf(g.f), 1); g.Bus.emit('agent:remove', g.f); }
    g.run(1.5); assert.equal(g.sf.tour(), null, wie + ': die Führung ist zu Ende'); assert.equal(g.sf.guide(), null);
    if (wie === 'anseilen') {   // noch nicht am Seil: sie gehen ohne Führer weiter (wie früher)
      unten(g, gs, 2500); assert.ok(gs.every(q => q.summited), 'sie gehen allein auf den Gipfel');
    } else {
      assert.ok(gs.every(q => g.st(q).ph === 'ab' && !q.seil && !q.gf), wie + ': die Gäste steigen ab'); assert.ok(g.umkehr.every(e => e[1] === 'fuehrer'));
      unten(g, gs); assert.ok(gs.every(q => !q.summited && q.goal === 'einkehr'));
    }
    g.run(20); assert.equal(g.touren.length, 0, wie + ': kein Führerlohn'); sauber(g, gs); assert.equal(g.tote.length, 0);
    if (S.agents.includes(g.f)) { assert.ok(!g.f.duty && g.f.look === g.f.base, 'der Führer ist wieder ein gewöhnlicher Knecht'); assert.ok(g.run(900, () => g.Terrain.inPlay(g.f.x, g.f.z)) >= 0, 'und steigt selbst vom Berg'); }
  }
});

test('Abriss des Gasthauses während der Tour: Die Seilschaft kommt herunter, die Gäste steigen ins Tal ab', () => {
  const g = welt(HG), S = g.S(), gs = g.gaeste(2), left = count(g, 'guest:left');
  amSeil(g, gs); assert.ok(g.run(300, () => g.st(gs[0]).frac > 0.5) >= 0);
  for (const b of S.buildings.filter(q => q.type === 'wirtshaus' || q.type === 'lager_gaeste')) g.Sim.demolish(b.id);
  unten(g, gs); assert.ok(gs.every(q => q.summited && q.then === 'exitS' && !q.inn && !q.bed), 'ohne Gasthaus gleich ins Tal');
  assert.ok(g.run(1500, () => left.length >= 2) >= 0); g.run(10); sauber(g, gs); assert.equal(S.guests.length, 0); assert.equal(g.touren.length, 2);
});

test('Einzelgänger ohne Führer: steigt sichtbar allein auf; versteigt er sich, sitzt er abseits des Steigs fest, bis ihn der Führer am Seil herunterbringt', () => {
  // allein hinauf und herunter (der Führer ist mit einer anderen Gruppe unterwegs)
  const g = welt(HG, { fuehrer: false }), [a] = g.gaeste(1);
  assert.ok(g.run(900, () => a.state === 'away') >= 0); assert.ok(g.st(a) && g.st(a).ph === 'auf' && !a.seil && !a.gf, 'er steigt ohne Seil ein');
  let maxOff = 0; assert.ok(g.run(900, () => { if (g.st(a)) maxOff = Math.max(maxOff, onRoute(g, a.x, a.z).d); return a.state !== 'away'; }) >= 0);
  assert.ok(maxOff < 0.3); assert.ok(a.summited && a.top === 1); assert.equal(g.gipfel.length, 1); assert.equal(g.touren.length, 0); g.run(5); sauber(g, [a]);
  // verstiegen – ohne Führer kämpft er sich nach langer Zeit selbst herunter (Rufverlust), mit Führer wird er geholt
  const lauf = mitFuehrer => {
    const h = welt(HG, { fuehrer: false }), S = h.S(), [b] = h.gaeste(1), ZG = h.BALANCE.schafe.guide;
    assert.ok(h.run(900, () => b.state === 'away') >= 0); assert.equal(h.sf.accident(b.id), b); assert.deepEqual(h.sf.lostGuests(), [b.id]);
    assert.ok(h.run(300, () => h.st(b).halt) >= 0, 'er kommt vom Steig ab und sitzt fest');
    const r = onRoute(h, b.x, b.z); assert.ok(r.d > 1.5 && r.d < 4, `abseits des Steigs (${r.d.toFixed(1)} m), aber zu sehen`); assert.ok(h.st(b).frac >= ZG.irr - 0.02 && h.st(b).frac < 0.6);
    assert.match(b.status, /verstiegen/); const rep0 = h.G.reputation(), x0 = b.x, z0 = b.z;
    let f = null, t = 0;
    if (mitFuehrer) {
      f = S.agents.find(q => q.base === 'knecht' && !q.duty); assert.equal(h.sf.setGuide(f.id), true); h.f = f;
      assert.ok(h.run(60, () => h.sf.tour() && h.sf.tour().st === 'bergung') >= 0, 'der Führer bricht zur Bergung auf');
      let drauf = 0, fern = 0;
      t = h.run(900, () => { if (!h.Terrain.inPlay(f.x, f.z)) { drauf++; if (onRoute(h, f.x, f.z).d > 3.2) fern++; } return h.sf.tour() && h.sf.tour().s === 2; });
      assert.ok(t >= 0, 'er findet ihn und seilt ihn an'); assert.ok(drauf > 100 && fern === 0, 'der Führer steigt sichtbar über den Steig auf');
      assert.ok(Math.hypot(b.x - x0, b.z - z0) < 0.01 || h.st(b).ph === 'ab', 'der Verstiegene hat gewartet'); assert.equal(h.Sim.stat('schafe.gerettet'), 1);
      assert.ok(b.seil && h.st(b).ph === 'ab');
      let ok = true; assert.ok(h.run(600, () => { if (h.st(b)) { const rf = onRoute(h, f.x, f.z), rb = onRoute(h, b.x, b.z); if (rf.d > 0.3 || rb.d > 0.3 || rf.s < rb.s + 0.5) ok = false; } return b.state !== 'away'; }) >= 0, 'am Seil hinunter');
      assert.ok(ok, 'beide auf der Route, der Führer sichert von oben');
    } else t = h.run(900, () => b.state !== 'away');
    h.run(2); assert.ok(!b.summited && b.goal === 'einkehr');
    return { h, b, t, rep: h.G.reputation() - rep0 };
  };
  const ohne = lauf(false), mit = lauf(true);
  assert.ok(ohne.t > 150, 'allein sitzt er lange fest'); assert.ok(ohne.rep <= -ohne.h.BALANCE.schafe.guide.repLoss + 0.01); assert.equal(ohne.b.vs, 3);
  assert.ok(mit.rep > 0); assert.equal(mit.b.vs, 2); assert.equal(mit.h.touren.length, 0, 'eine Bergung ist keine bezahlte Führung'); assert.equal(mit.h.Sim.stat('schafe.gefuehrt'), 0);
  mit.h.run(5); sauber(mit.h, [mit.b]); ohne.h.run(5); sauber(ohne.h, [ohne.b]);
  assert.equal(mit.h.tote.length + ohne.h.tote.length, 0);
});

test('Geführte brechen gemeinsam auf, Ungeführte gehen einzeln; fällt der Führer beim Sammeln oder im Anmarsch aus, gehen die Gäste allein weiter; bei aufziehendem Wetter sagt er ab', () => {
  // ohne Führer: jeder geht für sich los, sobald er gegessen hat – niemand wartet
  const o = welt(HG, { fuehrer: false }), os = o.gaeste(3); let wartend = 0;
  assert.ok(o.run(900, () => { if (os.some(q => o.G.wartet(q))) wartend++; return os.every(q => q.state === 'away'); }) >= 0, 'alle drei steigen ein');
  assert.equal(wartend, 0, 'ohne Führer wartet niemand'); assert.equal(o.sf.tour(), null); assert.ok(os.every(q => !q.gf && !q.seil));
  // der Führer fällt beim Sammeln aus: die Wartenden gehen allein los
  let g = welt(HG), gs = g.gaeste(2);
  assert.ok(g.run(300, () => g.sf.tour() && g.sf.tour().st === 'sammeln' && g.G.wartet(gs[0])) >= 0);
  g.sf.setGuide(null); assert.equal(g.sf.tour(), null); assert.ok(gs.every(q => !q.gf && !g.G.wartet(q)), 'niemand wartet mehr');
  assert.ok(g.run(900, () => gs.every(q => q.state === 'away')) >= 0, 'sie steigen allein ein'); unten(g, gs); g.run(5); sauber(g, gs); assert.equal(g.touren.length, 0);
  // … und im Anmarsch: die Gruppe geht ohne ihn weiter (kein Hänger, kein Lohn)
  g = welt(HG); gs = g.gaeste(2);
  assert.ok(g.run(400, () => g.sf.tour() && g.sf.tour().st === 'auf' && Math.hypot(gs[0].x - g.inn.x, gs[0].z - g.inn.z) > 30) >= 0);
  g.sf.setGuide(null); assert.equal(g.sf.tour(), null); assert.ok(!g.f.roped);
  assert.ok(g.run(900, () => gs.every(q => q.state === 'away')) >= 0); assert.ok(gs.every(q => !q.gf && !q.seil)); unten(g, gs); g.run(5); sauber(g, gs); assert.equal(g.touren.length, 0);
  // die Gäste warten nicht ewig: kommt der Führer nicht (er ist verhindert), gehen sie nach der Wartezeit allein
  g = welt(HG); gs = g.gaeste(1); const ZG = g.BALANCE.schafe.guide;
  assert.ok(g.run(300, () => g.sf.tour() && g.G.wartet(gs[0])) >= 0);
  const t = g.run(ZG.treffMax + 30, () => { g.f.plan = [g.Sim.X.wait(5, 'Ist verhindert')]; g.f.x = -60; g.f.z = 20; return !g.G.wartet(gs[0]); });
  assert.ok(t >= ZG.treffMax - 10, `der Gast wartet seine Zeit ab (${t.toFixed(0)} s)`); g.run(3); assert.equal(g.sf.tour(), null, 'die Führung ist abgesagt'); assert.ok(!gs[0].gf);
  assert.ok(g.run(900, () => gs[0].state === 'away') >= 0, 'er geht allein'); unten(g, gs); g.run(5); sauber(g, gs);
  // das Wetter zieht auf, während er sammelt: Absage, die Gäste bleiben im Gasthaus
  g = welt(HG); gs = g.gaeste(2);
  assert.ok(g.run(300, () => g.sf.tour() && g.sf.tour().st === 'sammeln') >= 0); g.Sim.setWeather('brewing', 200);
  assert.ok(g.run(120, () => !g.sf.tour()) >= 0, 'die Tour wird abgesagt'); assert.ok(gs.every(q => q.goal === 'einkehr' && !q.gf && !g.G.wartet(q)));
  assert.ok(g.run(300, () => gs.every(q => q.state === 'eat' || q.state === 'rest')) >= 0, 'die Gäste sitzen wieder im Gasthaus'); sauber(g, gs);
});

test('Speichern und Laden in jeder Phase (Sammeln, Anmarsch, Anseilen, Fels, Gipfel, Abstieg, Bergung): Die Tour läuft im geladenen Spiel zu Ende', () => {
  const PHASEN = {
    sammeln: (g, gs) => g.run(300, () => g.sf.tour() && g.sf.tour().st === 'sammeln' && gs.some(q => g.G.wartet(q))),
    anmarsch: (g, gs) => g.run(400, () => g.sf.tour() && g.sf.tour().st === 'auf' && gs.every(q => q.state === 'walk' && q.then === 'exitN' && !g.G.wartet(q)) && Math.hypot(gs[0].x - g.inn.x, gs[0].z - g.inn.z) > 25),
    anseilen: (g, gs) => g.run(900, () => g.sf.tour() && g.sf.tour().st === 'seil'),
    fels: (g, gs) => { amSeil(g, gs); return g.run(300, () => g.st(gs[0]).frac > 0.35); },
    gipfel: (g, gs) => { amSeil(g, gs); return g.run(400, () => g.st(gs[0]).ph === 'oben'); },
    abstieg: (g, gs) => { amSeil(g, gs); return g.run(600, () => g.st(gs[0]).ph === 'ab' && g.st(gs[0]).frac < 0.6); },
  };
  for (const ph in PHASEN) {
    const g = welt(HG), gs = g.gaeste(2); assert.ok(PHASEN[ph](g, gs) >= 0, ph + ' erreicht');
    const json = g.Sim.serialize(); assert.doesNotThrow(() => JSON.parse(json));
    const h = boot({ clock: 8, weather: 'clear' }); h.Sim.load(json); quiet(h);
    const S = h.S(), hs = S.guests.filter(q => gs.some(o => o.id === q.id)), f = h.Sim.schafe.guide(); assert.equal(hs.length, 2); assert.ok(f, ph + ': der Führer ist noch Führer');
    for (let i = 0; i < 2; i++) { assert.ok(Math.hypot(hs[i].x - gs[i].x, hs[i].z - gs[i].z) < 0.01, ph + ': die Gäste stehen, wo sie standen'); assert.deepEqual(hs[i].kl, gs[i].kl); }
    assert.ok(Math.hypot(f.x - g.f.x, f.z - g.f.z) < 0.01); assert.deepEqual(S.schafe.tour, g.S().schafe.tour);
    const touren = count(h, 'guide:tour'), tote = count(h, 'berg:tot'); let maxOff = 0;
    assert.ok(h.run(2500, () => { for (const q of hs) if (q.kl && q.kl.ph !== 'seil' && q.kl.d > 0) maxOff = Math.max(maxOff, onRoute(h, q.x, q.z).d); return hs.every(q => q.summited && q.state !== 'away') && touren.length === 2; }) >= 0, ph + ': die Tour geht nach dem Laden zu Ende');
    assert.ok(maxOff < 0.3, ph + ': auf der Route'); assert.equal(h.Sim.stat('schafe.gefuehrt'), 2); assert.equal(tote.length, 0);
    h.run(10); assert.equal(h.Sim.schafe.tour(), null); assert.ok(hs.every(q => !q.kl && !q.seil)); assert.ok(!f.roped);
    assert.ok(h.run(900, () => h.Terrain.inPlay(f.x, f.z)) >= 0, ph + ': der Führer kommt heim');
  }
  // Bergung: laden, während der Führer zum Verstiegenen aufsteigt
  const g = welt(HG, { fuehrer: false }), [b] = g.gaeste(1); assert.ok(g.run(900, () => b.state === 'away') >= 0); g.sf.accident(b.id); assert.ok(g.run(300, () => g.st(b).halt) >= 0);
  const f = g.S().agents.find(q => q.base === 'knecht' && !q.duty); g.sf.setGuide(f.id); assert.ok(g.run(400, () => !g.Terrain.inPlay(f.x, f.z)) >= 0);
  const h = boot({ clock: 8, weather: 'clear' }); h.Sim.load(g.Sim.serialize()); quiet(h);
  const hb = h.S().guests.find(q => q.id === b.id); assert.ok(h.run(1500, () => hb.state !== 'away') >= 0, 'die Bergung geht nach dem Laden zu Ende');
  assert.equal(h.Sim.stat('schafe.gerettet'), 1); h.run(5); assert.equal(h.Sim.schafe.tour(), null); assert.ok(!hb.kl && !hb.seil);
  // alter Spielstand: ein Gast ist „fort“, ohne dass es den Anstieg gab – er kommt wie früher nach seiner Zeit zurück
  const o = welt(HG, { fuehrer: false }), [c] = o.gaeste(1); assert.ok(o.run(900, () => c.state === 'away') >= 0);
  const alt = JSON.parse(o.Sim.serialize()), ac = alt.guests.find(q => q.id === c.id); delete ac.kl; ac.t = 20;
  const p = boot({ clock: 8, weather: 'clear' }); p.Sim.load(JSON.stringify(alt)); quiet(p);
  const pc = p.S().guests.find(q => q.id === c.id); assert.ok(p.run(200, () => pc.state !== 'away') >= 0); assert.ok(pc.summited && !pc.kl);
});

test('Kartenwechsel mitten in der Tour: Das neue Spiel beginnt sauber', () => {
  const g = welt(HG), gs = g.gaeste(2); amSeil(g, gs);
  g.Sim.newGame({ id: 'test', season: 'sommer', mode: 'endless', start: Object.assign({ buildings: [], res: {} }, JSON.parse(JSON.stringify(ALM))), steps: [] });
  const S = g.S(); assert.equal(S.guests.length, 0); assert.equal(S.schafe.tour, null); assert.equal(g.Terrain.pass, null);
  g.run(30);
  // auf der neuen Karte (gewöhnliche Alm) führt der Anstieg vom Nordrand auf den Hausberg
  const p = g.G.steigPos(0), r = g.Terrain.routes.gipfel; assert.ok(Math.hypot(p[0] - r.pts[0][0], p[1] - r.pts[0][1]) < 0.01);
});

test('Gewöhnliche Alm: Gäste zum Hausberg gehen den Anstieg vom Nordrand sichtbar – mit Klettersteig bis zum Gipfel, ohne ihn bis unter die Schrofen', () => {
  // ohne Klettersteig (wie in den ersten Kampagnen): niemand wird abgewiesen, der Ausflug endet am Fuß der Schrofen
  const g = welt(undefined, { steig: false }), T = g.Terrain, GA = g.BALANCE.gaeste, gs = g.gaeste(2), S = g.S();
  S.berg.kreuz.st = 5; const buch0 = g.Sim.berg.kreuz().buch;
  assert.equal(T.pass, null); assert.equal(g.Sim.stat('berg.abgewiesen'), 0);
  amSeil(g, gs, 600); const base = g.G.steigPos(0); assert.ok(T.inPlay(base[0], base[1]), 'der Einstieg liegt am Nordrand der Spielfläche');
  let maxOff = 0, away = 0, vorn = true;
  assert.ok(g.run(400, () => { away += 1 / 30; for (const q of gs) if (g.st(q)) { maxOff = Math.max(maxOff, onRoute(g, q.x, q.z).d); if (g.st(q).ph !== 'ab' && onRoute(g, g.f.x, g.f.z).s < onRoute(g, q.x, q.z).s) vorn = false; } return gs.every(q => q.state !== 'away'); }) >= 0);
  assert.ok(maxOff < 0.3 && vorn, 'auf der Route, der Führer voraus'); assert.equal(g.gipfel.length, 2); assert.ok(g.gipfel.every(e => e[1] === false), 'nicht bis zum Gipfel');
  const schrofen = T.routes.gipfel.segs.find(s => s.klettern), fuss = T.routes.gipfel.pts[schrofen.a];
  assert.ok(gs.every(q => q.summited && q.top === 0), 'der Ausflug zählt wie bisher, aber nicht als Gipfel'); g.run(3); assert.equal(g.Sim.berg.kreuz().buch, buch0, 'kein Eintrag im Gipfelbuch');
  assert.ok(away > GA.awayTime * 0.7 && away < GA.awayTime * 1.4 + 30, `so lange am Berg wie früher (${away.toFixed(0)} s)`);
  assert.ok(g.run(60, () => g.touren.length === 2) >= 0, 'geführt und bezahlt wie bisher'); g.run(5); sauber(g, gs);
  assert.ok(Math.hypot(fuss[0] - T.summit.x, fuss[1] - T.summit.z) > 10);
  // mit Klettersteig: bis hinauf auf den Vorgipfel, mit Eintrag ins Gipfelbuch
  const h = welt(undefined), hs = h.gaeste(2), HT = h.Terrain; h.S().berg.kreuz.st = 5; const b0 = h.Sim.berg.kreuz().buch;
  amSeil(h, hs, 600); assert.ok(h.run(200, () => h.st(hs[0]).ph === 'oben') >= 0);
  assert.ok(Math.hypot(h.f.x - HT.summit.x, h.f.z - HT.summit.z) < 3.5 && !HT.inPlay(h.f.x, h.f.z), 'der Führer steht am Vorgipfel, außerhalb der Spielfläche');
  assert.ok(hs.every(q => Math.hypot(q.x - HT.summit.x, q.z - HT.summit.z) < 9 && onRoute(h, q.x, q.z).d < 0.3));
  h.run(2); assert.equal(h.Sim.berg.kreuz().buch, b0 + 2); unten(h, hs); assert.ok(hs.every(q => q.summited && q.top === 1)); h.run(5); sauber(h, hs); assert.equal(h.touren.length, 2);
  // ohne Führer und ohne Klettersteig: der Wanderer geht allein, bleibt sichtbar und kommt zurück
  const o = welt(undefined, { steig: false, fuehrer: false }), [c] = o.gaeste(1); let off = 0;
  assert.ok(o.run(600, () => c.state === 'away') >= 0); assert.ok(o.st(c), 'kein stilles Verschwinden am Kartenrand');
  assert.ok(o.run(400, () => { if (o.st(c)) off = Math.max(off, onRoute(o, c.x, c.z).d); return c.state !== 'away'; }) >= 0); assert.ok(off < 0.3 && c.summited);
});

for (const [name, map, tage] of [['Hochgebirge', HG, 5], ['Bergalm', BA, 4], ['Alm', undefined, 4]]) test(`Dauerbetrieb ${name}: viele Gäste über mehrere Tage – niemand bleibt am Berg hängen, nachts ist der Berg leer`, () => {
  const g = welt(map, { uhr: true, clock: 6, seed: 3, zustrom: true }), S = g.S(), GA = g.BALANCE.gaeste;
  g.put('lager_gaeste', -8, 40); g.G.setReputation(90);
  const oben = new Map(); let nachts = 0, max = 0, gefuehrt = 0, schief = '', stuerze = 0;
  const day0 = S.day, lang = name === 'Bergalm' ? 420 : name === 'Hochgebirge' ? 330 : 150;
  let t = 0;
  while (S.day < day0 + tage) {
    g.Sim.update(1 / 30); t += 1 / 30;
    if (Math.round(t * 30) % 15) continue;
    // zusätzlich zum Zustrom: am Vormittag kommen immer wieder Gipfelgeher an
    if (S.clock > 7 && S.clock < 11 && Math.round(t * 2) % 120 === 0) g.G.spawn(1 + Math.round(t) % 3, { goal: 'gipfel', arrived: true });
    const tour = g.sf.tour();
    for (const q of S.guests) {
      if (q.state !== 'away') { oben.delete(q.id); continue; }
      if (q.berg) { stuerze++; continue; }   // in eine Gletscherspalte gestürzt (ungeführt, auf dem Weg zum Joch): Sache der Bergung, nicht des Anstiegs
      const n = (oben.get(q.id) || 0) + 0.5; oben.set(q.id, n); max = Math.max(max, n);
      if (!q.kl) schief = schief || `${q.name} ist fort, ohne am Anstieg zu sein`;
      else if (onRoute(g, q.x, q.z).d > (q.kl.halt > 0 ? 4 : q.kl.ph === 'seil' || q.kl.d <= 0 ? 2 : 0.3)) schief = schief || `${q.name} steht neben der Route`;   // Wartende am Einstieg stehen nebeneinander
      if (q.seil && !(tour && q.gf === tour.id)) schief = schief || `${q.name} hängt an einem Seil ohne Führung`;
    }
    if (g.Sim.isNight() && S.clock > g.Sim.nightFrom() + 0.3 && S.guests.some(q => q.state === 'away' && !q.berg)) nachts++;
    const f = g.sf.guide();
    if (f && !g.Terrain.inPlay(f.x, f.z) && !tour) schief = schief || 'der Führer ist ohne Führung jenseits der Spielfläche';
    if (tour && tour.st === 'oben' && !S.guests.some(q => q.gf === tour.id && q.state === 'away')) { /* endet im nächsten Planschritt */ }
  }
  gefuehrt = g.Sim.stat('schafe.gefuehrt');
  assert.equal(schief, ''); assert.ok(max < lang, `kein Gast länger als ${lang} s am Berg (längster: ${max.toFixed(0)} s)`); assert.equal(nachts, 0, 'nachts ist niemand am Berg');
  assert.ok(gefuehrt >= tage - 1, `der Führer führt jeden Tag (${gefuehrt} Gäste in ${tage} Tagen)`); assert.ok(g.Sim.stat('berg.gipfel') >= 0);
  assert.equal(g.tote.length, 0, 'kein Toter (Gestürzte werden geborgen)'); if (!stuerze) assert.equal(g.Sim.stat('berg.stuerze'), 0);
  // Zustrom aus: alle Gäste reisen ab, nichts bleibt übrig
  g.G.enable(false);
  assert.ok(g.run(2 * g.BALANCE.dayLength, () => S.guests.length === 0) >= 0, `alle Gäste reisen ab (übrig: ${S.guests.map(q => q.name + ':' + q.state + (q.kl ? '/' + q.kl.ph : '')).join(', ')})`);
  g.run(30); assert.equal(g.sf.tour(), null);
  assert.ok(g.Terrain.inPlay(g.sf.guide().x, g.sf.guide().z)); assert.ok(!g.sf.guide().roped);
});
