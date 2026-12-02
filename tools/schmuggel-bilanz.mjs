// Ausgewogenheit des Schmuggels in Zahlen: spielt drei Spielweisen über mehrere Spieltage (ohne Grafik) und nennt Gewinn, Verdacht,
// Razzien, Erwischte, Blutzoll und Verluste – dazu als Vergleich den Käsehandel derselben Alm.
//   node tools/schmuggel-bilanz.mjs [--tage=20] [--seeds=1,2,3,4,5,6] [--diff=normal]
//   vorsichtig   kundschaftet und beobachtet, geht jede zweite Nacht mit zwei Trägern (Salz, Kaffee), versteckt die Ware, wirft bei Gefahr ab,
//                verkauft in kleinen Mengen und schmiert, wenn der Verdacht steigt
//   gierig       geht bei Tag und Nacht mit drei Trägern und heißer Ware, hat kein Versteck, rennt mit der Ware, schmiert nie
//   mit Gewalt   geht jede Nacht mit bewaffneter Bedeckung („durchbrechen“), greift Streifen an, hebt den Posten aus, zahlt kein Sühnegeld
import { boot, ALM } from './test/harness.mjs';
const arg = (k, d) => { const a = process.argv.find(q => q.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const DAYS = +arg('tage', 20), SEEDS = arg('seeds', '1,2,3,4,5,6').split(',').map(Number), DIFF = arg('diff', 'normal');
const START = 400, STURM = process.argv.includes('--sturm');   // --sturm: die Spielweise „mit Gewalt“ hebt zusätzlich alle sechs Tage nachts den Grenzposten aus

function play(style, seed) {
  const g = boot(Object.assign({}, ALM, { mode: 'endless', seasons: false, res: { taler: START, bretter: 150, proviant: 2500, gewehr: style === 'gewalt' ? 6 : 0, munition: style === 'gewalt' ? 250 : 0 } }), seed);
  const { Sim, Bus } = g, M = Sim.schmuggel, K = Sim.kampf; let S = g.S();
  if (DIFF !== 'normal') Sim.schwierigkeit.set(DIFF);
  M.enable(true, { quiet: true });
  g.put('kraxenkammer', -20, 6); g.put('wohnhuette', -30, 30); g.put('wohnhuette', 24, 22);   // genug Leute, dass Betrieb und Schmuggel nebeneinander laufen
  const o = { verdacht: [], razzien: 0, funde: 0, erwischt: 0, tote: 0, soldaten: 0, abgewehrt: 0, almrechtTag: 0, strafen: 0, gebaeude: S.buildings.length };
  Bus.on('schmuggel:raidEnd', (rz, f) => { o.razzien++; if (f) { o.funde++; o.strafen += rz.strafe; } });
  Bus.on('schmuggel:caught', (w, r, c) => { o.erwischt++; o.strafen += c.strafe; });
  o.ursachen = {}; Bus.on('agent:dead', (a, c) => { o.tote++; const k = c + (M.runs().some(r => r.bed.includes(a.id) || r.m.some(m => m.a === a.id)) ? ' (auf dem Gang)' : S.foes.some(f => f.kind === 'soldat') ? ' (Alm)' : ''); o.ursachen[k] = (o.ursachen[k] || 0) + 1; });
  Bus.on('schmuggel:militaer', p => { if (p === 'da') o.soldaten++; if (p === 'abgewehrt') o.abgewehrt++; });
  Bus.on('schmuggel:almrecht', () => { o.almrechtTag = S.day; });
  if (style === 'vorsichtig') { const st = S.buildings.find(b => b.type === 'heustadel'); M.buildStash('versteck_boden', st.id); g.put('versteck_kreuz', -30, -12); M.scout('w'); M.scout('o'); }
  else M.reveal('alle');
  if (style === 'gewalt') { g.put('waffenkammer', -14, 14); const st = S.buildings.find(b => b.type === 'heustadel'); M.buildStash('versteck_boden', st.id); g.put('versteck_kreuz', -30, -12); }
  let day = 0, lastRun = -9, dayRun = 0, watched = false, tStorm = 0, posse = false;
  for (let t = 0; t < DAYS * 720 && S.day <= DAYS; t += 0.05) {
    Sim.update(0.05); S = g.S();
    S.kampf.next = 1e6; if (S.ev) S.ev.next = 1e6;      // keine Wölfe, Diebe und Katastrophen: Es geht nur um den Schmuggel
    if (S.day !== day) { day = S.day; dayRun = 0; o.verdacht.push(Math.round(M.suspicion())); if (S.res.proviant < 500) S.res.proviant = 2500; }
    if (Math.floor(t * 20) % 40) continue;               // der „Spieler“ schaut alle zwei Sekunden hin
    const free = S.agents.filter(M.canCarry).length, night = Sim.isNight(), known = M.paths().filter(p => p.known);
    const f = M.fence();
    if (style === 'vorsichtig') {
      if (!watched && known.length >= 2 && free > 2) watched = !!M.watch();
      for (const st of M.stashes()) if (st.fertig && !st.fern) for (const k of M.WAREN) if (S.res[k] >= 1) M.hide(st.id, k, 99);
      // geht nachts, sobald keine Streife unterwegs ist, über den Steig mit dem kleinsten geschätzten Risiko (der Ausguck kennt die festen Runden)
      if (night && S.day - lastRun >= 2 && known.length && !M.runs().length && free >= 2 && M.suspicion() < 45 && !S.zoll.length && S.clock > 22.2 || (night && S.clock < 2 && S.day - lastRun >= 2 && known.length && !M.runs().length && free >= 2 && M.suspicion() < 45 && !S.zoll.length)) { const st = M.stashes().filter(q => q.fertig && !q.fern).sort((a, b) => a.used - b.used)[0]; const best = known.slice().sort((a, b) => M.risk({ pfad: a.id, um: S.clock }) - M.risk({ pfad: b.id, um: S.clock }))[0]; if (M.send({ pfad: best.id, traeger: 2, ware: { salz: 4, kaffee: 8 }, ziel: st ? st.id : 0, alarm: 'abwerfen' })) lastRun = S.day; }
      if (f.da) for (const k of M.WAREN) { let n = 0; while (n < 6 && M.price(k) >= g.BALANCE.schmuggel.waren[k].hueben * 0.85 && M.sellFence(k, 1)) n++; }
      if (M.suspicion() > 38 && S.res.taler > 150) M.bribe(25);
      if (M.status().razzia && M.status().razzia.st === 'warn') M.stall();
    } else if (style === 'gierig') {
      if (!M.runs().length && free >= 3 && dayRun < 3 && S.res.taler > 130) { if (M.send({ pfad: known[(S.day + dayRun) % known.length].id, traeger: 3, ware: { saccharin: 12, tabak: 12 }, alarm: 'halten' })) dayRun++; }
      if (f.da) for (const k of M.WAREN) M.sellFence(k, 99);
    } else {
      for (const st of M.stashes()) if (st.fertig && !st.fern) for (const k of M.WAREN) if (S.res[k] >= 1 && !f.da) M.hide(st.id, k, 99);
      if (night && S.clock > 22 && S.clock < 23 && !M.runs().length && free >= 5 && dayRun < 1 && S.res.taler > 130) { if (M.send({ pfad: known[S.day % known.length].id, traeger: 2, bedeckung: 3, modus: 'durchbrechen', ware: { salz: 3, kaffee: 4, tabak: 3, saccharin: 4 } })) dayRun++; }
      if (f.da) for (const k of M.WAREN) M.sellFence(k, 99);
      // Soldaten im Anmarsch: alle aufbieten; danach entlassen
      // Soldaten: Verteidigt wird nur, wenn der Trupp nicht größer ist als die eigene Schar – sonst hält die Alm still und lässt nur den Turm sprechen
      const mil = M.military(), sold = S.foes.filter(q => q.kind === 'soldat').length, guns = Math.min(Math.floor(S.res.gewehr) + K.wehr().filter(a => a.duty.arm === 'gewehr').length, S.agents.length - 2);
      const fight = !sold && mil.st !== 'trommel' && S.foes.some(q => q.kind === 'zoellner');   // gegen Zöllner wird gekämpft, vor Soldaten hält die Alm still
      // aufgeboten wird nur, wer ein Gewehr bekommt – mit Knüppeln läuft niemand gegen Karabiner an
      const aufbieten = () => { for (const a of S.agents) { if (S.res.gewehr < 1) break; if (!a.duty && K.eligible(a)) K.muster(a.id); } return K.wehr().length; };
      if (fight && !posse) { posse = true; aufbieten(); }
      if (!fight && posse && !M.runs().length) { posse = false; for (const a of K.wehr()) if (!M.runs().some(r => r.bed.includes(a.id))) K.dismiss(a.id); }
      if (S.res.munition < 60 && S.res.taler > 200) { S.res.taler -= 60; S.res.munition += 60; }   // Munition beim Händler (1 Taler je Schuss)
      if (STURM && S.day >= 6 && S.day % 6 === 0 && (S.clock > 23.2 || S.clock < 0.5) && S.day !== tStorm && !M.status().posten) { tStorm = S.day; for (const a of S.agents) { if (S.res.gewehr < 1) break; if (!a.duty && K.eligible(a)) K.muster(a.id); } posse = true; const foes = K.wehr().length >= 5 ? M.stormPost() : []; if (foes.length) K.order(K.wehr().map(a => a.id), { attack: foes[0].id }); }
    }
  }
  o.taler = Math.round(S.res.taler - START); o.gewinn = Sim.stat('schmuggel.gewinn'); o.gaenge = Sim.stat('schmuggel.gaenge'); o.heim = Sim.stat('schmuggel.heimgebracht');
  o.blut = M.blood(); o.zoellner = Sim.stat('kampf.zoellner'); o.sold = Sim.stat('kampf.soldat'); o.leute = S.agents.length; o.verlorenGeb = Math.max(0, o.gebaeude + (style === 'gierig' ? 0 : 2) + (style === 'gewalt' ? 1 : 0) - S.buildings.length);
  o.rest = M.WAREN.reduce((n, k) => n + M.vorrat(k) * M.price(k), 0); o.kaese = Sim.stat('produced.bergkaese'); o.almrecht = M.status().almrecht;
  g.restoreRandom();
  return o;
}
const avg = (l, f) => l.reduce((s, o) => s + f(o), 0) / l.length, r1 = v => Math.round(v * 10) / 10;
console.log(`Schmuggel-Bilanz: ${DAYS} Spieltage, Seeds ${SEEDS.join(',')}, Schwierigkeit ${DIFF}\n`);
let kaese = 0;
for (const [style, name] of [['vorsichtig', 'vorsichtig'], ['gierig', 'gierig'], ['gewalt', 'mit Gewalt']]) {
  const res = SEEDS.map(s => play(style, s));
  if (style === 'vorsichtig') kaese = avg(res, o => o.kaese);
  const vd = d => r1(avg(res, o => o.verdacht[Math.min(o.verdacht.length - 1, d)] || 0));
  console.log(`== ${name} ==`);
  console.log(`  Taler am Ende (netto, mit Strafen/Schmiergeld): ${Math.round(avg(res, o => o.taler))}   · Schmuggel-Gewinn laut Statistik: ${Math.round(avg(res, o => o.gewinn))}   · unverkaufte Ware im Wert von ${Math.round(avg(res, o => o.rest))}`);
  console.log(`  Gänge ${r1(avg(res, o => o.gaenge))} (davon mit Ware heim ${r1(avg(res, o => o.heim))})   · je Gang netto ${Math.round(avg(res, o => (o.taler + o.rest) / Math.max(1, o.gaenge)))} Taler   · je Spieltag ${Math.round(avg(res, o => (o.taler + o.rest) / DAYS))} Taler`);
  console.log(`  Verdacht Tag 3/6/10/15/${DAYS}: ${[2, 5, 9, 14, DAYS - 1].map(vd).join(' / ')}`);
  console.log(`  Razzien ${r1(avg(res, o => o.razzien))}, davon mit Fund ${r1(avg(res, o => o.funde))}   · Erwischte ${r1(avg(res, o => o.erwischt))}   · Strafen ${Math.round(avg(res, o => o.strafen))} Taler   · Almrecht verwirkt in ${res.filter(o => !o.almrecht).length} von ${res.length} Läufen${res.some(o => o.almrechtTag) ? ' (im Schnitt an Tag ' + r1(avg(res.filter(o => o.almrechtTag), o => o.almrechtTag)) + ')' : ''}`);
  console.log(`  Blutzoll am Ende ${r1(avg(res, o => o.blut))}   · gefallene Zöllner ${r1(avg(res, o => o.zoellner))}, Soldaten ${r1(avg(res, o => o.sold))}   · Soldatentrupps ${r1(avg(res, o => o.soldaten))}, davon abgewehrt ${r1(avg(res, o => o.abgewehrt))}   · eigene Tote ${r1(avg(res, o => o.tote))}   · Gebäude verloren ${r1(avg(res, o => o.verlorenGeb))}`);
  const urs = {}; for (const o of res) for (const k in o.ursachen) urs[k] = (urs[k] || 0) + o.ursachen[k] / res.length;
  console.log(Object.keys(urs).length ? `  Todesursachen (je Lauf): ${Object.keys(urs).map(k => `${k} ${r1(urs[k])}`).join(', ')}\n` : '');
}
const B = (await import('./test/harness.mjs')).boot(ALM, 1); const preis = B.BALANCE.prices.bergkaese; B.restoreRandom();
console.log(`Zum Vergleich – Käsehandel derselben Alm: ${r1(kaese)} Laibe Bergkäse in ${DAYS} Tagen × ${preis} Taler = ${Math.round(kaese * preis)} Taler, also ${Math.round(kaese * preis / DAYS)} Taler je Spieltag.`);
