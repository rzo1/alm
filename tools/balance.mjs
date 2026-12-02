// Balance-Messung der Schwierigkeitsgrade: spielt je Grad mehrere Endlosspiele ohne Grafik durch und zählt, was der Alm zustößt.
//   node tools/balance.mjs [läufe=6] [tage=30] [grade=friedlich,normal,hart]
// Zwei Spielweisen je Grad:
//   „ohne Eingriff“  – die fertig aufgebaute Alm läuft einfach (niemand reagiert auf irgendetwas)
//   „vernünftig“     – Feuerstelle an der Weide, Wetterhahn, zwei Wehrleute an der Weide, Schäden werden repariert
// Ausgabe: Mittelwerte über die Läufe (in Klammern kleinster–größter Wert).
import { boot, ALM } from './test/harness.mjs';

const [runs = '6', days = '30', gradeArg = 'friedlich,normal,hart'] = process.argv.slice(2);
const RUNS = +runs, DAYS = +days, DT = 1 / 15;

function play(diff, smart, seed) {
  const g = boot(ALM, seed), { Sim, Bus } = g;
  const start = Object.assign({}, ALM, {
    res: { taler: 150, bretter: 150, proviant: 1500 }, knechte: 6, cows: 6,
    buildings: ALM.buildings.concat([{ type: 'wohnhuette', x: -26, z: 32, rot: 0 }]),
  });
  const cnt = { raids: {}, events: {}, destroyed: 0, cowLoss: {}, dead: 0, left: 0 };
  const inc = (o, k) => { o[k] = (o[k] || 0) + 1; };
  Bus.on('raid:start', kind => inc(cnt.raids, kind));
  Bus.on('event:start', e => inc(cnt.events, e.k || e.name || '?'));
  Bus.on('building:destroyed', () => cnt.destroyed++);
  Bus.on('cow:dead', (c, cause) => inc(cnt.cowLoss, cause || 'wolf'));
  Bus.on('cow:died', (c, cause) => inc(cnt.cowLoss, cause || 'seuche'));
  Bus.on('cow:stolen', () => inc(cnt.cowLoss, 'dieb'));
  Bus.on('agent:dead', () => cnt.dead++); Bus.on('agent:died', () => cnt.dead++); Bus.on('agent:left', () => cnt.left++);
  Sim.newGame({ id: 'endlos', title: 'Balance', season: 'fruehling', mode: 'endless', seasons: true, diff, start, steps: [] });
  const S = Sim.S, b0 = S.buildings.length, a0 = S.agents.length, c0 = S.cows.length;
  if (smart) {
    const weide = S.buildings.find(b => b.type === 'weide');
    for (const [t, x, z] of [['feuerstelle', weide.x - 2, weide.z + 12], ['wetterhahn', weide.x - 14, weide.z + 6]]) {
      if (!g.BUILDINGS[t]) continue;
      const p = g.findSpot(t, x, z), b = Sim.place(t, p[0], p[1], 0, { free: true, instant: true });
      if (t === 'feuerstelle' && Sim.komfort) Sim.komfort.setFire(b.id, true);
    }
    g.run(5);
    const free = S.agents.filter(a => a.base === 'knecht' && !a.job).slice(0, 2);
    const pick = free.concat(S.agents.filter(a => a.base === 'knecht' && a.job && !free.includes(a) && Sim.getB(a.job).type !== 'stall')).slice(0, 2);
    for (const a of pick) Sim.kampf.muster(a.id);
    Sim.kampf.order(pick.map(a => a.id), { move: [weide.x, weide.z + 4] });
  }
  const nb = S.buildings.length;
  let minCows = S.cows.length, t = 0;
  while (S.day <= DAYS) {
    Sim.update(DT); t += DT;
    if (S.cows.length < minCows) minCows = S.cows.length;
    if (smart && (t % 20) < DT) for (const b of S.buildings) if (Sim.hpOf(b) < 0.9 && !(b.fire > 0)) Sim.repair(b.id);
  }
  g.restoreRandom();
  const sum = o => Object.values(o).reduce((s, n) => s + n, 0);
  return { cows: S.cows.length, cows0: c0, minCows, wolf: (cnt.cowLoss.wolf || 0), dieb: cnt.cowLoss.dieb || 0, cowOther: sum(cnt.cowLoss) - (cnt.cowLoss.wolf || 0) - (cnt.cowLoss.dieb || 0),
    agents: S.agents.length, agents0: a0, dead: cnt.dead, left: cnt.left, buildings: S.buildings.length - (nb - b0), buildings0: b0, destroyed: cnt.destroyed,
    raids: sum(cnt.raids), rWolf: cnt.raids.wolf || 0, rDieb: cnt.raids.dieb || 0, rSold: cnt.raids.soeldner || 0, events: sum(cnt.events), spoiled: Object.keys(S.stats).filter(k => k.startsWith('spoiled.')).reduce((s, k) => s + S.stats[k], 0),
    evKinds: cnt.events, cowKinds: cnt.cowLoss };
}

const fmt = (rs, k, d = 1) => { const v = rs.map(r => r[k]), m = v.reduce((s, n) => s + n, 0) / v.length; return `${m.toFixed(d)} (${Math.min(...v)}–${Math.max(...v)})`; };
console.log(`Balance: ${RUNS} Läufe je Zeile, ${DAYS} Spieltage, Start im Frühling mit 6 Kühen, 8 Bewohnern, 12 Gebäuden\n`);
for (const diff of gradeArg.split(',')) for (const smart of [false, true]) {
  const rs = []; for (let i = 0; i < RUNS; i++) rs.push(play(diff === 'vorher' ? undefined : diff, smart, 100 + i * 7));
  const ev = {}; for (const r of rs) for (const k in r.evKinds) ev[k] = (ev[k] || 0) + r.evKinds[k];
  const cl = {}; for (const r of rs) for (const k in r.cowKinds) cl[k] = (cl[k] || 0) + r.cowKinds[k];
  console.log(`${diff.padEnd(10)} ${smart ? 'vernünftig    ' : 'ohne Eingriff '}`);
  console.log(`   Vieh am Ende ${fmt(rs, 'cows')} von ${rs[0].cows0} · gerissen ${fmt(rs, 'wolf')} · gestohlen ${fmt(rs, 'dieb')} · sonst verendet ${fmt(rs, 'cowOther')} [${Object.keys(cl).filter(k => k !== 'wolf' && k !== 'dieb').map(k => `${k} ${(cl[k] / RUNS).toFixed(1)}`).join(', ')}]`);
  console.log(`   Bewohner ${fmt(rs, 'agents')} von ${rs[0].agents0} · gestorben ${fmt(rs, 'dead')} · abgewandert ${fmt(rs, 'left')}`);
  console.log(`   Gebäude zerstört ${fmt(rs, 'destroyed')} · Überfälle ${fmt(rs, 'raids')} (Wölfe ${fmt(rs, 'rWolf')}, Diebe ${fmt(rs, 'rDieb')}, Söldner ${fmt(rs, 'rSold')})`);
  console.log(`   Katastrophen ${fmt(rs, 'events')} [${Object.keys(ev).map(k => `${k} ${(ev[k] / RUNS).toFixed(1)}`).join(', ')}] · verdorben ${fmt(rs, 'spoiled', 0)}\n`);
}
