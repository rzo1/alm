// Balance-Messung des Moduls „schafe“: node tools/balance-schafe.mjs [läufe=12]
//   1. Schafe + Webstube gegenüber Kühe + Käse: Erlös je Spieltag (Händlerpreise) und je Arbeitskraft
//   2. Trieb über den Pass / ins Tal gegenüber dem Verkauf beim Händler
//   3. Trieb mit und ohne Hund und Bergführer: Dauer, Verluste, Erlös (Attrappen-Steig mit Spalten und Steinschlag)
import { boot, ALM } from './test/harness.mjs';
const RUNS = +(process.argv[2] || 12), DT = 1 / 15;
const avg = l => l.reduce((s, v) => s + v, 0) / (l.length || 1), f1 = v => v.toFixed(1);
const run = (g, sec, until) => { for (let t = 0; t < sec; t += DT) { g.Sim.update(DT); if (until && until()) return t; } return sec; };
const base = { clock: 6, weather: 'clear', res: { taler: 100, bretter: 200, proviant: 3000 }, agents: ALM.agents, ration: 1,
  buildings: [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 }, { type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'wohnhuette', x: -22, z: -22, rot: 0 }] };
const days = g => g.S().day - 1 + g.S().clock / 24;

// ---- 1. Kühe + Käse (ein Stall mit sechs Kühen, Sennerei, Käsekeller) ----
function cows(seed, hirten) {
  const g = boot(Object.assign({}, base, { knechte: 4, cows: 6, buildings: base.buildings.concat([{ type: 'weide', x: 30, z: -24, rot: 0 }, { type: 'stall', x: 28, z: -8, rot: 0 }, { type: 'sennerei', x: 13, z: 1, rot: 0 }, { type: 'kaesekeller', x: 2, z: -30, rot: 0 }]) }), seed);
  const S = g.S(), P = g.BALANCE.prices; g.Sim.setStaff(S.buildings.find(b => b.type === 'stall').id, hirten);
  const d0 = days(g); run(g, 720 * 6);
  const d = days(g) - d0, st = k => g.Sim.stat('produced.' + k);
  const kaese = st('kaese'), berg = st('bergkaese'), taler = berg * P.bergkaese + (kaese - berg) * P.kaese + Math.max(0, st('milch') - kaese * g.BALANCE.milkPerCheese) * P.milch;
  return { perDay: taler / d, workers: hirten + 1, berg: berg / d, milch: st('milch') / d };
}
// ---- 1. Schafe + Webstube (eine Schäferei mit n Schafen) ----
function sheep(seed, n, seasons) {
  const g = boot(Object.assign({}, base, { knechte: 4, seasons, season: 'fruehling', buildings: base.buildings.concat([{ type: 'schaeferei', x: -12, z: 36, rot: 0 }, { type: 'webstube', x: 14, z: 6, rot: 0 }]) }), seed);
  const S = g.S(), P = g.BALANCE.prices, Z = g.BALANCE.schafe, fold = S.buildings.find(b => b.type === 'schaeferei');
  if (seasons) { S.season = 'fruehling'; S.res.heu = 60; S.res.bretter = 600; }
  g.Sim.schafe.setJanker(false); run(g, 3); g.Sim.schafe.add(n, { f: fold.id, wool: 0.5 });
  const total = seasons ? g.SEASON_ORDER.reduce((s, k) => s + g.SEASONS[k].days, 0) : 8, d0 = days(g);
  run(g, 720 * total * 1.6, () => days(g) - d0 >= total);
  const d = days(g) - d0, loden = g.Sim.stat('produced.loden'), wolle = g.Sim.stat('produced.wolle');
  const lambs = g.Sim.stat('schafe.laemmer'), lost = g.Sim.stat('schafe.lost');
  const taler = loden * P.loden + (wolle - loden * Z.weave.wolle) * P.wolle;
  return { perDay: taler / d, perDayLambs: (lambs - lost) * Z.trieb.talPrice / d, wolle: wolle / d, loden: loden / d, lambs, lost, heu: n * Z.hayPerDay * g.SEASONS.winter.days, d };
}
// ---- 2./3. Trieb ----
function mountain(g, d) {
  const route = [[-14, -34], [-15, -52], [-17, -70], [-18, -86], [-18, -96]];
  g.Terrain.map.land = 'hochgebirge'; g.Terrain.pass = { x: -18, z: -96, name: 'Hochjoch' }; g.Terrain.route = k => (k === 'pass' ? route : []);
  g.Terrain.ice = (x, z) => (z < -45 ? 1 : 0);
  g.Sim.berg = { danger: (x, z) => ({ ice: z < -45 ? 1 : 0, crevasse: z < -45 ? d.crevasse : 0, rockfall: z < -45 ? d.rockfall : 0, avalanche: 0 }), passOpen: () => true, snow: () => 0 };
}
function trieb(seed, o) {
  const g = boot(Object.assign({}, base, { knechte: 4, buildings: base.buildings.concat([{ type: 'schaeferei', x: -12, z: 36, rot: 0 }]) }), seed);
  const S = g.S(), sf = g.Sim.schafe, fold = S.buildings.find(b => b.type === 'schaeferei');
  S.diff = o.diff || 'normal';
  if (o.ziel === 'pass') mountain(g, { crevasse: o.crevasse === undefined ? 0.5 : o.crevasse, rockfall: o.rockfall === undefined ? 0.3 : o.rockfall });
  run(g, 3); sf.add(20, { f: fold.id });
  if (o.dog) sf.addDog(fold.id);
  if (o.guide) { const a = g.Sim.X.addAgent({ name: 'Luis', look: 'knecht', x: -6, z: 8 }); sf.setGuide(a.id); }
  let res = null; g.Bus.on('trieb:end', r => { res = r; });
  if (!sf.trieb.start({ ziel: o.ziel })) throw new Error('Trieb startet nicht: ' + sf.trieb.plan({ ziel: o.ziel }).why);
  if (o.sturz) { run(g, 400, () => { const s = sf.trieb.status(); return s && s.phase === 'hin' && s.frac > 0.25; }); sf.wettersturz(120); run(g, 1); sf.trieb.decide(o.sturz); }
  run(g, 4000, () => !!res);
  return res;
}
const row = (name, list) => console.log(`   ${name.padEnd(34)} Dauer ${f1(avg(list.map(r => r.dauer)) / 30).padStart(5)} Std. · verkauft ${f1(avg(list.map(r => r.sold))).padStart(4)} · verloren ${f1(avg(list.map(r => r.lost))).padStart(4)} (${Math.min(...list.map(r => r.lost))}–${Math.max(...list.map(r => r.lost))}) · Erlös ${f1(avg(list.map(r => r.taler))).padStart(6)} T · Verletzte ${f1(avg(list.map(r => r.hurt)))}`);
const many = o => Array.from({ length: RUNS }, (_, i) => trieb(100 + i, o));

const B = boot(base).BALANCE, Z = B.schafe;
console.log(`Balance Schafe (${RUNS} Läufe je Zeile beim Trieb)\n`);
console.log('1. Erlös je Spieltag zu Händlerpreisen (ohne Überfälle und Ereignisse)');
for (const h of [1, 2]) { const l = [1, 2, 3].map(s => cows(s, h)); console.log(`   Kühe + Käse, 6 Kühe, ${h} Hirte(n), Sennerin, Keller: ${f1(avg(l.map(r => r.perDay)))} T/Tag (${f1(avg(l.map(r => r.berg)))} Bergkäse, ${f1(avg(l.map(r => r.milch)))} Milch) · ${h + 1} Leute, 4 Gebäude → ${f1(avg(l.map(r => r.perDay)) / (h + 1))} T je Kopf`); }
for (const n of [15, 30]) { const l = [1, 2, 3].map(s => sheep(s, n, false)); console.log(`   Schafe + Webstube, ${n} Schafe, ohne Jahreslauf:        ${f1(avg(l.map(r => r.perDay)))} T/Tag (${f1(avg(l.map(r => r.loden)))} Loden, ${f1(avg(l.map(r => r.wolle)))} Wolle) · 2 Leute, 2 Gebäude → ${f1(avg(l.map(r => r.perDay)) / 2)} T je Kopf`); }
for (const n of [15, 24]) { const l = [1, 2, 3].map(s => sheep(s, n, true)); console.log(`   Schafe + Webstube, ${n} Schafe, ein ganzes Jahr (${f1(l[0].d)} Tage): ${f1(avg(l.map(r => r.perDay)))} T/Tag aus Loden + ${f1(avg(l.map(r => r.perDayLambs)))} T/Tag aus Lämmern (${f1(avg(l.map(r => r.lambs)))} Lämmer, ${f1(avg(l.map(r => r.lost)))} verloren; am Markt im Tal) · Heu für den Winter: ${f1(l[0].heu)}`); }
console.log(`   Einmalig: ${Z.price} T je Schaf, Hund ${Z.dog.price} T; ein Lodenjanker je Bewohner spart ${Math.round(Z.janker.heat * 100)} % Brennholz.`);
console.log(`\n2. Verkauf von 20 Schafen: Händler ${20 * Z.sell} T (sofort) · Markt im Tal ${20 * Z.trieb.talPrice} T · jenseits des Passes ${20 * Z.trieb.passPrice} T (Einkauf ${20 * Z.price} T, drüben ${20 * Z.trieb.buyPrice} T)`);
row('ins Tal, nur Schäfer', many({ ziel: 'tal' }));
row('ins Tal, mit Hund', many({ ziel: 'tal', dog: true }));
console.log('\n3. Über den Pass (Steig mit Spalten 0,5 und Steinschlag 0,3 auf dem Gletscher)');
row('nur Schäfer', many({ ziel: 'pass' }));
row('mit Hund', many({ ziel: 'pass', dog: true }));
row('mit Bergführer', many({ ziel: 'pass', guide: true }));
row('mit Hund und Bergführer', many({ ziel: 'pass', dog: true, guide: true }));
row('Hund + Führer, Grad „hart“', many({ ziel: 'pass', dog: true, guide: true, diff: 'hart' }));
row('nur Schäfer, Grad „hart“', many({ ziel: 'pass', diff: 'hart' }));
console.log('   Wettersturz auf halbem Weg (Hund + Führer):');
row('  weiterziehen', many({ ziel: 'pass', dog: true, guide: true, sturz: 'weiter' }));
row('  im Freien abwarten', many({ ziel: 'pass', dog: true, guide: true, sturz: 'warten' }));
row('  umkehren', many({ ziel: 'pass', dog: true, guide: true, sturz: 'umkehr' }));
row('  nur Schäfer, weiterziehen', many({ ziel: 'pass', sturz: 'weiter' }));
