// Balance-Messung „Speck gegen Bergkäse": Was bringt ein Saustall mit Räucherkammer je Spieltag, verglichen mit Stall + Sennerei + Keller?
//   node tools/balance-sau.mjs [tage=16] [kühe=6] [jahr=0|1]
// Gespielt wird die fertig aufgebaute Test-Alm (tools/test/harness.mjs) ohne Zufallsereignisse: einmal nur mit der Käsekette, einmal zusätzlich mit
// Saustall, Räucherkammer und zwei weiteren Knechten (Sauhirt, Selcher). Gewertet wird zu Händler-Grundpreisen; gemessen ab Tag 4 (Anlaufzeit).
import { boot, ALM } from './test/harness.mjs';

const [daysArg = '16', cowsArg = '6', yearArg = '0'] = process.argv.slice(2);
const DAYS = +daysArg, COWS = +cowsArg, YEAR = yearArg === '1', DT = 1 / 15, FROM = 4;

function play(mode, seed) {   // mode: 'kaese' | 'zucht' (Muttersau) | 'kauf' (Ferkel kaufen)
  const pigsOn = mode !== 'kaese';
  const g = boot(Object.assign({}, ALM, { seasons: YEAR, cows: COWS, knechte: pigsOn ? 6 : 4, res: { taler: 300, bretter: 80, proviant: 5000 },
    buildings: ALM.buildings.concat(pigsOn ? [{ type: 'wohnhuette', x: -26, z: 32, rot: 0 }] : []) }), seed), { Sim, BALANCE } = g, S = Sim.S, P = BALANCE.sau;
  if (S.kampf) S.kampf.next = 1e9;
  let sty = null, rk = null;
  if (pigsOn) {
    sty = g.put('saustall', 30, 14); rk = g.put('raeucherkammer', 12, 16);
    for (let i = 0; i < (mode === 'zucht' ? 2 : 6); i++) Sim.sau.buyPig(sty.id);
    Sim.sau.setAuto(sty.id, { on: true, kg: 100, keep: mode === 'zucht' ? 1 : 0 });
  }
  let base = null, pigDays = 0, t = 0, trogLeer = 0, n = 0;
  const snap = () => Object.assign({}, S.stats);
  while (S.day <= DAYS) {
    Sim.update(DT); t += DT;
    if (S.day >= FROM && !base) base = { st: snap(), t };
    if (sty && (t % 5) < DT) {
      if (mode === 'kauf' && !Sim.sau.pigBlock(sty.id)) Sim.sau.buyPig(sty.id);
      if (base) { pigDays += S.pigs.length; n++; if ((sty.trog || 0) < 0.2) trogLeer++; }
    }
    // der Händler kauft laufend alles ab (damit nichts die Lager verstopft); Fleisch bleibt für die Räucherkammer
    if ((t % 30) < DT) for (const k of ['bergkaese', 'speck', 'schmalz', 'sirup']) { const v = Math.floor(S.res[k] || 0); if (v > 0) { S.res[k] -= v; S.res.taler += v * BALANCE.prices[k]; } }
  }
  g.restoreRandom();
  const d = DAYS + 1 - FROM, per = k => ((S.stats[k] || 0) - (base.st[k] || 0)) / d, pr = BALANCE.prices;
  const r = { kaese: per('produced.kaese'), bergkaese: per('produced.bergkaese'), molke: per('produced.molke'), molkeWeg: per('molke.weg'), fed: per('fed.molke'),
    geschlachtet: per('sau.geschlachtet'), fleisch: per('produced.fleisch'), schmalz: per('produced.schmalz'), speck: per('produced.speck'), holz: per('sau.holz'),
    ferkel: per('sau.gekauft'), wurf: per('sau.ferkel'), verdorben: per('spoiled.fleisch'), pigs: n ? pigDays / n : 0, trogLeer: n ? trogLeer / n : 0 };
  r.wertKaese = r.bergkaese * pr.bergkaese;
  r.wertSau = r.speck * pr.speck + r.schmalz * pr.schmalz - r.ferkel * P.price - r.holz * BALANCE.buy.bretter;
  return r;
}
const avg = (rs, k) => rs.reduce((s, r) => s + r[k], 0) / rs.length, f = (v, d = 1) => v.toFixed(d).replace('.', ',');
console.log(`Speck gegen Bergkäse: ${DAYS} Spieltage, ${COWS} Kühe, ${YEAR ? 'mit' : 'ohne'} Jahreslauf, Mittel aus 3 Läufen, je Spieltag ab Tag ${FROM}\n`);
for (const mode of ['kaese', 'kauf', 'zucht']) {
  const rs = [11, 23, 37].map(s => play(mode, s)), a = k => avg(rs, k);
  console.log(mode === 'kaese' ? 'Nur Käsekette (Hirte + Sennerin, Stall + Sennerei + Keller)' : mode === 'kauf' ? 'Dazu Saustall + Räucherkammer (Sauhirt + Selcher), Ferkel werden laufend zugekauft' : 'Dazu Saustall + Räucherkammer, Zucht mit einer Muttersau (kein Zukauf)');
  console.log(`   Käse ${f(a('kaese'))} → Bergkäse ${f(a('bergkaese'))} / Tag = ${f(a('wertKaese'), 0)} Taler / Tag (${f(a('wertKaese') / 2, 0)} je Arbeitskraft)`);
  if (mode !== 'kaese') {
    console.log(`   Molke ${f(a('molke'))} angefallen, ${f(a('fed'))} verfüttert, ${f(a('molkeWeg'))} weggeschüttet · im Mittel ${f(a('pigs'))} Schweine · Trog leer in ${f(a('trogLeer') * 100, 0)} % der Zeit`);
    console.log(`   geschlachtet ${f(a('geschlachtet'), 2)} / Tag → Fleisch ${f(a('fleisch'))}, Schmalz ${f(a('schmalz'))}, Speck ${f(a('speck'))} · Holz ${f(a('holz'))} Bretter · Ferkel gekauft ${f(a('ferkel'), 2)}, geworfen ${f(a('wurf'), 2)} · Fleisch verdorben ${f(a('verdorben'))}`);
    console.log(`   Speck + Schmalz − Ferkel − Holz = ${f(a('wertSau'), 0)} Taler / Tag (${f(a('wertSau') / 2, 0)} je Arbeitskraft) · zusammen mit dem Käse ${f(a('wertSau') + a('wertKaese'), 0)} Taler / Tag`);
  }
  console.log('');
}
