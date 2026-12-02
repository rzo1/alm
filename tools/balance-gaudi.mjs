// Balance-Messung „Speck und Gaudi“: Wie viel Feiern verträgt die Alm?
//   node tools/balance-gaudi.mjs [läufe=4] [tage=14] [grad=friedlich]
// Spielt einen Almsommer (Frühling bis Herbst) auf derselben, fertig aufgebauten Alm mit Gasthaus, Tanzboden und Brennerei – dreimal:
//   „nie“       kein Fest, keine Musik
//   „maßvoll“   alle vier, fünf Tage ein Fest (Tanzabend, einmal je Jahreszeit die Kirchweih), ordentliche Tafel, zwei Musikanten, Schnaps nur zur Kirchweih
//   „dauernd“   jeden Abend ein Fest mit Festtafel, Schnaps und Musikanten, dazu Feierabendmusik
// Der „Spieler“ verkauft am Markttag in allen drei Fällen gleich (Bergkäse, Schnaps und Sirup über einer Reserve) und kauft Proviant nach.
// Ausgabe: Mittelwerte über die Läufe. „Vermögen“ = Taler + Vorräte zu Händlerpreisen; Standard ist „friedlich“, damit Überfälle und
// Katastrophen das Bild nicht verrauschen.
import { boot, ALM } from './test/harness.mjs';

const [runs = '4', days = '14', diff = 'friedlich'] = process.argv.slice(2);
const RUNS = +runs, DAYS = +days, DT = 1 / 15;
const WAYS = { nie: 'nie feiern', massvoll: 'maßvoll', dauernd: 'dauernd feiern' };

function play(way, seed) {
  const g = boot(ALM, seed), { Sim, Bus, BALANCE } = g;
  const start = Object.assign({}, ALM, {
    res: { taler: 150, bretter: 120, proviant: 600, sirup: 6, bergkaese: 6, kaese: 6, schnaps: 2 }, knechte: 8, cows: 6,
    buildings: ALM.buildings.concat([{ type: 'wohnhuette', x: -26, z: 32, rot: 0 }, { type: 'wohnhuette', x: 24, z: 34, rot: 0 }]),
  });
  Sim.newGame({ id: 'endlos', title: 'Balance', season: 'fruehling', mode: 'endless', seasons: true, diff, start, steps: [] });
  const S = Sim.S, G = Sim.gaudi;
  for (const [t, x, z] of [['wirtshaus', -6, 26], ['tanzboden', -24, 4], ['brennerei', 24, 12], ['feuerstelle', -14, -12]]) { const p = g.findSpot(t, x, z); Sim.place(t, p[0], p[1], 0, { free: true, instant: true }); }
  const tb = S.buildings.find(b => b.type === 'tanzboden');
  if (way === 'dauernd') G.setEvening(tb.id, true);
  const acc = { t: 0, sat: 0, moral: 0, work: 0 }, notes = {}; let feste = 0, score = 0;
  Bus.on('fest:end', (f, r) => { if (r.art === 'abend') return; feste++; score += r.score; notes[r.note] = (notes[r.note] || 0) + 1; });
  let lastPlan = 0, t = 0;
  while (S.day <= DAYS) {
    Sim.update(DT); t += DT;
    acc.t += DT; acc.sat += S.sat * DT; acc.moral += G.moral().wert * DT; acc.work += S.workSpeed * DT;
    if ((t % 2) >= DT) continue;
    const tr = S.trader;
    if (tr && tr.state === 'waiting') {
      Sim.sell('bergkaese', Math.max(0, Math.floor(S.res.bergkaese - 8))); Sim.sell('schnaps', Math.max(0, Math.floor(S.res.schnaps - 8))); Sim.sell('sirup', Math.max(0, Math.floor(S.res.sirup - 12)));
      if (S.res.proviant < 200) Sim.buy('proviant', 200);
    }
    if (way === 'nie' || G.fest() || S.clock < 8 || S.clock > 12 || lastPlan === S.day) continue;
    if (way === 'massvoll' && S.day - lastPlan < 4) continue;
    const big = !G.block('kirchweih', { tafel: 1 });
    const opt = way === 'massvoll' ? { tafel: 1, schnaps: big, musi: 2 } : { tafel: 2, schnaps: true, musi: 3 };
    const art = big ? 'kirchweih' : 'tanz';
    if (G.plan(art, opt) || G.plan(art, Object.assign(opt, { musi: 0 })) || G.plan('tanz', { tafel: opt.tafel, schnaps: opt.schnaps })) lastPlan = S.day;
  }
  g.restoreRandom();
  let wert = S.res.taler; for (const k in BALANCE.prices) wert += (S.res[k] || 0) * BALANCE.prices[k];
  const st = k => Sim.stat(k);
  return { ruf: Sim.gaeste.reputation(), stufe: G.milestone().stufe, gaeste: st('guests.arrived') + st('gaudi.gaeste'), wirt: st('earned.gaeste'), fest: st('earned.fest'), handel: st('earned'), taler: S.res.taler, wert,
    sat: acc.sat / acc.t, moral: acc.moral / acc.t, work: acc.work / acc.t * 100, feste, score: feste ? score / feste : 0, notes,
    bretter: st('produced.bretter'), milch: st('produced.milch'), kaese: st('produced.kaese'), bergkaese: st('produced.bergkaese'), sirup: st('produced.sirup'), schnaps: st('produced.schnaps'),
    kater: st('gaudi.kater'), schl: G.moral().schlendrian, frischler: st('gaudi.frischler'), ausgaben: st('gaudi.ausgaben') };
}

const mean = (rs, k) => rs.reduce((s, r) => s + r[k], 0) / rs.length, f = (rs, k, d = 0) => mean(rs, k).toFixed(d);
console.log(`Gaudi-Balance: ${RUNS} Läufe je Spielweise, ${DAYS} Spieltage ab Frühling, Grad „${diff}“ – 10 Bewohner, 6 Kühe, Gasthaus, Tanzboden, Brennerei\n`);
const all = {};
for (const way in WAYS) {
  const rs = []; for (let i = 0; i < RUNS; i++) rs.push(play(way, 11 + i * 13));
  all[way] = rs;
  const notes = {}; for (const r of rs) for (const k in r.notes) notes[k] = (notes[k] || 0) + r.notes[k];
  console.log(`${WAYS[way].toUpperCase()}`);
  console.log(`   Feste ${f(rs, 'feste', 1)} (Ø Bewertung ${f(rs, 'score')}${Object.keys(notes).length ? '; ' + Object.keys(notes).map(k => `${k} ${(notes[k] / RUNS).toFixed(1)}`).join(', ') : ''}) · Ruf ${f(rs, 'ruf')} (Stufe ${f(rs, 'stufe', 1)}) · Gäste ${f(rs, 'gaeste')} (Sommerfrischler ${f(rs, 'frischler', 1)})`);
  console.log(`   Einnahmen: Gasthaus ${f(rs, 'wirt')} · Feste ${f(rs, 'fest')} · Handel ${f(rs, 'handel')} · Musikanten −${f(rs, 'ausgaben')}  →  Taler am Ende ${f(rs, 'taler')} · Vermögen ${f(rs, 'wert')}`);
  console.log(`   Zufriedenheit Ø ${f(rs, 'sat')} % · Arbeitsmoral Ø ${f(rs, 'moral')} % · Arbeitsleistung Ø ${f(rs, 'work')} % · Katertage ${f(rs, 'kater')} · Schlendrian am Ende ${f(rs, 'schl', 2)}`);
  console.log(`   Erzeugt: Bretter ${f(rs, 'bretter')} · Milch ${f(rs, 'milch')} · Jungkäse ${f(rs, 'kaese')} · Bergkäse ${f(rs, 'bergkaese')} · Sirup ${f(rs, 'sirup')} · Schnaps ${f(rs, 'schnaps')}\n`);
}
const v = k => mean(all[k], 'wert');
console.log(`Vermögen: maßvoll ${v('massvoll').toFixed(0)} · nie ${v('nie').toFixed(0)} · dauernd ${v('dauernd').toFixed(0)}  →  ${v('massvoll') > v('nie') && v('massvoll') > v('dauernd') ? 'maßvoll fährt am besten' : 'ACHTUNG: maßvoll ist nicht die beste Spielweise'}`);
