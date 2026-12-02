// Zufallslauf („Chaos“): spielt ein Endlosspiel ohne Grafik und führt in zufälliger Folge alles aus, was ein Spieler (und die Module
// untereinander) tun können – bauen, abreißen, beschädigen, Personal, Ausbau, Einbauten, Kühe, Glocke, Überfälle, Aufbieten, Ereignisse,
// Tod, Handel, Jahreszeiten, Almabtrieb, Hühner, Kadaver, Gäste, Schwierigkeitsgrad – und dazwischen immer wieder Speichern und Laden.
// Geprüft wird jede Spielsekunde: kein Wurf, keine negative oder nicht endliche Ware, keine verwaisten Stellen (b.worker/a.job/b.host),
// keine Kuh in einem unbekannten Zustand oder mit totem Verweis, kein hängender Sonderauftrag, kein endloses Ereignis, sauberes JSON.
//
//   node tools/chaos.mjs [--seeds=1,2,3] [--days=12] [--map=klein|mittel|gross] [--diff=friedlich|normal|hart] [--rate=8] [--zombie] [--noload]
// Endet mit Fehlercode 1, wenn etwas gefunden wurde (je Art einmal gemeldet, mit Anzahl und den letzten Aktionen davor).
import { boot } from './test/harness.mjs';
const arg = (k, d) => { const a = process.argv.find(q => q.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SEEDS = arg('seeds', '1,2,3').split(',').map(Number), DAYS = +arg('days', 12), MAP = arg('map', 'klein'), DIFF = arg('diff', 'normal'), NOLOAD = process.argv.includes('--noload'), RATE = +arg('rate', 8), ZOMBIE = process.argv.includes('--zombie');
function bad(o, p = 'S', out = [], seen = new Set()) {
  if (typeof o === 'number') { if (!Number.isFinite(o)) out.push(p + '=' + o); }
  else if (typeof o === 'function' || (o === undefined && /\.\d+$/.test(p))) out.push(p + '=' + typeof o);
  else if (o && typeof o === 'object') { if (seen.has(o)) { out.push(p + '=cycle'); return out; } seen.add(o); for (const k in o) bad(o[k], p + '.' + k, out, seen); }
  return out;
}
const found = new Map();
for (const seed of SEEDS) {
  const g = boot(Object.assign({}, { mode: 'endless', seasons: true, map: MAP }, { clock: 8, weather: 'clear', res: { taler: 300, bretter: 120, proviant: 200 },
    buildings: [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 }, { type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'wohnhuette', x: -22, z: -22, rot: 0 }, { type: 'holzfaeller', x: -42, z: -4, rot: 1 }, { type: 'weide', x: 30, z: -24, rot: 0 }, { type: 'stall', x: 28, z: -8, rot: 0 }, { type: 'sennerei', x: 13, z: 1, rot: 0 }],
    agents: [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }, { name: 'Sepp', look: 'sepp', x: -1, z: 5 }], knechte: 4, cows: 4, ration: 1 }), seed);
  const { Sim, BUILDINGS, BUILD_ORDER, BALANCE, Bus } = g;
  const R = Math.random, pick = a => a[Math.floor(R() * a.length)];
  if (DIFF !== 'normal') Sim.schwierigkeit.set(DIFF);
  if (ZOMBIE) Sim.zombie.enable(true);
  let last = [], S = Sim.S, firstErr = null;
  const note = (key, msg) => { const k = key; if (!found.has(k)) { found.set(k, { n: 0, first: `seed ${seed} t=${S.t.toFixed(0)} Tag ${S.day}: ${msg}`, last: last.slice(-6).join(' ; ') }); } found.get(k).n++; };
  const types = BUILD_ORDER.filter(t => BUILDINGS[t] && BUILDINGS[t].cost);
  const foeKinds = Object.keys(BALANCE.kampf.foes), evs = ['flood', 'avalanche', 'rockfall', 'fire', 'bridge', 'plague', 'cattlePlague', 'famine', 'blockade'];
  const ACT = [
    [6, () => { const t = pick(types), d = BUILDINGS[t]; if (d.annexOf) { const h = pick(S.buildings.filter(b => d.annexOf.includes(b.type))); if (!h) return 'x'; for (const k in d.cost) S.res[k] = Math.max(S.res[k] || 0, d.cost[k]); return 'annex ' + t + ' ' + !!Sim.addAnnex(h.id, t); } const x = Math.round((R() - 0.5) * 120), z = Math.round((R() - 0.5) * 120); return 'place ' + t + ' ' + !!Sim.place(t, x, z, Math.floor(R() * 4), { free: R() < 0.7, instant: R() < 0.5 }) ; }],
    [3, () => { const b = pick(S.buildings); return b ? 'demolish ' + b.type + ' ' + Sim.demolish(b.id) : 'x'; }],
    [3, () => { const b = pick(S.buildings); return b ? 'damage ' + b.type + ' ' + Sim.damage(b.id, R() * 0.8, 'test') : 'x'; }],
    [2, () => { const b = pick(S.buildings.filter(b => Sim.hpOf(b) < 1)); if (!b) return 'x'; S.res.bretter += 30; return 'repair ' + Sim.repair(b.id); }],
    [3, () => { const b = pick(S.buildings); return b ? 'staff ' + b.type + ' ' + Sim.setStaff(b.id, Math.floor(R() * 4)) : 'x'; }],
    [2, () => { const b = pick(S.buildings); if (!b) return 'x'; S.res.bretter += 40; S.res.taler += 40; return 'upgrade ' + b.type + ' ' + Sim.upgrade(b.id); }],
    [2, () => { const b = pick(S.buildings.filter(b => b.type === 'stall')); if (!b) return 'x'; S.res.taler += 60; return 'buyCow ' + Sim.buyCow(b.id); }],
    [3, () => { const b = pick(S.buildings.filter(b => b.type === 'stall')); if (!b) return 'x'; const on = R() < 0.5; Sim.setShelter(b.id, on); return 'shelter ' + on; }],
    [2, () => 'ringAll ' + JSON.stringify(Sim.komfort.ringAll && Sim.komfort.ringAll(R() < 0.5))],
    [2, () => { const k = pick(foeKinds); return 'spawn ' + k + ' ' + Sim.kampf.spawn(k, 1 + Math.floor(R() * 4), R() < 0.5 ? {} : { warn: 5 }).length; }],
    [2, () => 'muster ' + Sim.kampf.muster(R() < 0.5 ? 'all' : (pick(S.agents) || {}).id)],
    [2, () => 'dismiss ' + Sim.kampf.dismiss(R() < 0.5 ? 'all' : (pick(S.agents) || {}).id)],
    [1, () => 'alarm ' + Sim.kampf.alarm()], [1, () => 'allClear ' + Sim.kampf.allClear()],
    [1, () => { const w = Sim.kampf.wehr(); if (!w.length) return 'x'; const f = pick(S.foes); return 'order ' + Sim.kampf.order(w.map(a => a.id), R() < 0.3 && f ? { attack: f.id } : R() < 0.5 ? { move: [(R() - 0.5) * 100, (R() - 0.5) * 100] } : R() < 0.5 ? { hold: true } : { eagle: true }); }],
    [3, () => { const e = pick(evs); const r = Sim.events.trigger(e, R() < 0.5 ? { warn: 0 } : {}); return 'event ' + e + ' ' + !!r; }],
    [1, () => { const a = pick(S.agents); if (!a) return 'x'; Sim.kampf.hurtAgent(a, 30 + R() * 200, 'wolf'); return 'hurt ' + a.name; }],
    [1, () => { const c = pick(S.cows); if (!c) return 'x'; return 'cowact ' + [Sim.events.isolate(c.id), R() < 0.2 && Sim.events.cull(c.id), Sim.events.treatCow(c.id), Sim.milkCow(c.id)]; }],
    [1, () => 'dispatch ' + Sim.events.dispatch()],
    [1, () => { Sim.setRation(Math.floor(R() * 3)); return 'ration'; }],
    [1, () => { Sim.setWeather(pick(['clear', 'cloudy', 'rain', 'storm', 'brewing']), 60 + R() * 100); return 'weather'; }],
    [1, () => { if (!S.trader) { Sim.spawnTrader(); return 'trader'; } const r = pick(Object.keys(S.res)); return 'trade ' + r + ' ' + Sim.sell(r, 1 + Math.floor(R() * 5)) + '/' + (BALANCE.buy[r] ? Sim.buy(r, 1 + Math.floor(R() * 3)) : '-'); }],
    [1, () => { const b = pick(S.buildings.filter(b => b.type === 'feuerstelle')); return b ? 'fire ' + Sim.komfort.setFire(b.id, R() < 0.5) : 'x'; }],
    [1, () => { const j = Sim.jahr; if (!j) return 'x'; const r = R(); return r < 0.25 ? 'abtrieb ' + JSON.stringify(j.abtrieb()) : r < 0.5 ? 'auftrieb ' + JSON.stringify(j.auftrieb()) : r < 0.6 ? 'season ' + j.setSeason(pick(['fruehling', 'sommer', 'herbst', 'winter'])) : 'mow ' + j.setMow(R() < 0.5); }],
    [1, () => { const h = Sim.hof, b = pick(S.buildings.filter(b => b.type === 'huehnerstall')); if (!b) return 'x'; S.res.taler += 20; return 'hen ' + h.buyHen(b.id) + h.setShut(b.id, R() < 0.5) + ' eagle ' + (R() < 0.3 ? h.eagle() : ''); }],
    [1, () => { const k = Sim.kadaver; const c = pick(k.list()); if (R() < 0.3) { k.add({ kind: pick(['kuh', 'wolf', 'mensch']), x: (R() - 0.5) * 60, z: (R() - 0.5) * 60, name: 'X' }); return 'corpse add'; } if (!c) return 'x'; return 'corpse ' + (R() < 0.5 ? k.prioritize(c.id) : !!k.bury(c.id)); }],
    [1, () => 'guest ' + !!Sim.gaeste.spawn()],
    [0.7, () => { const d = pick(['friedlich', 'normal', 'hart']); return 'diff ' + Sim.schwierigkeit.set(d); }],
    // Modul schmuggel: einschalten/ausschalten, Kammer, Gänge, Kundschafter, Lockvogel, Razzia, Hehler, Verstecke, Gefechte, Posten, Militär, Sühne
    [3, () => { const M = Sim.schmuggel; if (!M) return 'x'; if (!M.active()) { M.enable(true, { quiet: true }); M.reveal('alle'); return 'schm an'; }
      const r = R(), ag = pick(S.agents) || {}, run = pick(M.runs()), zl = pick(S.zoll), stash = pick(M.stashes());
      if (!M.hub()) { try { g.put('kraxenkammer', -20, 6); } catch (e) { return 'schm kammer x'; } return 'schm kammer'; }
      if (r < 0.25) { S.res.taler += 60; return 'schm gang ' + !!M.send({ pfad: pick(['w', 'o', 'n']), traeger: 1 + Math.floor(R() * 2), helfer: Math.floor(R() * 2), ware: { [pick(M.WAREN)]: 1 + Math.floor(R() * 6) }, alarm: pick(['abwerfen', 'halten']), modus: pick(['schleichen', 'durchbrechen']), bedeckung: Math.floor(R() * 2), ziel: stash ? stash.id : 0, um: R() < 0.3 ? Math.floor(R() * 24) : undefined }); }
      if (r < 0.32) return 'schm abbruch ' + (run ? M.abort(run.id) + '/' + M.order(run.id, { abwerfen: R() < 0.5 }) : 'x');
      if (r < 0.40) return 'schm kund ' + !!M.scout(pick(['w', 'o']), ag.id) + !!M.watch() + !!M.decoy(pick(['w', 'o']));
      if (r < 0.50) return 'schm razzia ' + !!M.raid(R() < 0.4 ? { sofort: true } : { warn: R() < 0.5 ? 0 : 20, streng: R() < 0.3 }) + M.stall();
      if (r < 0.60) { M.fenceCome(60); const k = pick(M.WAREN); S.res[k] = (S.res[k] || 0) + 3; return 'schm hehler ' + M.sellFence(k, 2) + ' ' + (stash ? M.hide(stash.id, k, 2) + '/' + M.take(stash.id, k, 1) : '-'); }
      if (r < 0.68) { S.res.bretter += 8; const h = pick(S.buildings); return 'schm versteck ' + !!(h && M.buildStash(pick(['versteck_boden', 'versteck_keller']), h.id)) + !!M.dig(pick(['w', 'o'])); }
      if (r < 0.76) return 'schm streife ' + M.trigger(pick(['streife', 'helfer', 'konkurrenz', 'verraeter', 'zollgast', 'nebel', 'rache'])) + M.distract(pick(['fest', 'feuer']));
      if (r < 0.84) return 'schm angriff ' + (zl ? M.attack(zl.id).length : 'x');
      if (r < 0.88) return 'schm posten ' + M.stormPost().length;
      if (r < 0.92) return 'schm militaer ' + M.trigger('militaer');
      if (r < 0.97) { S.res.taler += 30; return 'schm suehne ' + M.atone(20) + M.surrender(ag.id) + M.bribe(10) + M.informant() + M.rival(pick(['verraten', 'partner'])) + M.dismissHelpers(); }
      return 'schm aus ' + M.enable(false); }],
    [2, () => { if (NOLOAD) return 'x'; const j = JSON.stringify(S); const b = bad(S); if (b.length) note('json:' + b[0].replace(/\d+/g, '#'), 'nicht serialisierbar: ' + b.slice(0, 4)); Sim.load(JSON.parse(j)); S = Sim.S; return 'saveload'; }],
  ];
  const total = ACT.reduce((s, a) => s + a[0], 0);
  const dutySince = new Map(), evSince = new Map();
  let nextAct = 5, tChk = 0;
  const DT = 1 / 20;
  try {
    while (S.day <= DAYS) {
      Sim.update(DT); S = Sim.S;
      nextAct -= DT;
      if (nextAct <= 0) { nextAct = R() * RATE; let r = R() * total; for (const a of ACT) { if ((r -= a[0]) < 0) { let res; res = a[1](); S = Sim.S; last.push(`t=${S.t.toFixed(0)} ${res}`); if (last.length > 30) last.shift(); break; } } }
      tChk -= DT; if (tChk > 0) continue; tChk = 1;
      for (const k in S.res) { const v = S.res[k]; if (!Number.isFinite(v)) note('res.nan.' + k, `S.res.${k} = ${v}`); else if (v < -1e-6) note('res.neg.' + k, `S.res.${k} = ${v}`); }
      for (const b of S.buildings) {
        if (b.worker && !Sim.getA(b.worker)) note('b.worker.gone', `${b.type} worker ${b.worker} existiert nicht`);
        if (b.worker && Sim.getA(b.worker) && Sim.getA(b.worker).job !== b.id) note('b.worker.job.' + b.type, `${b.type}#${b.id}.worker=${b.worker}, aber a.job=${Sim.getA(b.worker).job} duty=${JSON.stringify(Sim.getA(b.worker).duty)}`);
        if (b.host && !Sim.getB(b.host)) note('host.gone', `${b.type} host fehlt`);
        if (!BUILDINGS[b.type]) note('b.type', b.type);
      }
      for (const a of S.agents) {
        if (!Number.isFinite(a.x) || !Number.isFinite(a.z)) note('a.pos', `${a.name} ${a.x},${a.z} duty=${JSON.stringify(a.duty)} plan=${JSON.stringify(a.plan[0]).slice(0, 200)}`);
        if (a.job) { const b = Sim.getB(a.job); if (!b) note('a.job.gone', `${a.name} job ${a.job} fehlt`); else if (!Sim.crewOf(b).includes(a)) note('a.job.notcrew.' + b.type, `${a.name} job=${b.type}#${b.id} aber nicht in crew (worker=${b.worker}, crew=${JSON.stringify(b.crew)}) duty=${JSON.stringify(a.duty)}`); }
        if (a.onTower && !(a.duty && a.duty.k === 'turm')) note('a.onTower', `${a.name} onTower ohne Turmdienst, duty=${JSON.stringify(a.duty)}`);
        const dk = a.duty ? a.duty.k : (a.asleep && !Sim.isNight() ? 'asleepDay' : '');
        const e = dutySince.get(a.id);
        if (!e || e.k !== dk) dutySince.set(a.id, { k: dk, t: S.t }); else if (dk && S.t - e.t > (dk === 'wehr' || dk === 'turm' || dk === 'bruchholz' ? 1e9 : dk === 'schwarz' ? 6 * 720 : 1500)) { note('duty.long.' + dk, `${a.name} seit ${(S.t - e.t).toFixed(0)} s in ${dk}: ${JSON.stringify(a.duty)} status=${a.status} sick=${a.sick} plan=${JSON.stringify(a.plan[0] || null).slice(0, 150)} x=${a.x.toFixed(0)} z=${a.z.toFixed(0)}`); e.t = S.t; }
      }
      for (const c of S.cows) {
        if (!Number.isFinite(c.x) || !Number.isFinite(c.z)) note('c.pos', `${c.name} ${c.x},${c.z} state=${c.state}`);
        if (!['graze', 'path', 'inStall', 'wait', 'panic', 'gone'].includes(c.state)) note('c.state.' + c.state, `${c.name} state=${c.state}`);
        if (c.state === 'path' && !Array.isArray(c.path)) note('c.path', `${c.name} path fehlt`);
        if (c.hold && !Sim.getA(c.hold)) note('c.hold.gone', `${c.name} hold ${c.hold} fehlt`);
        if (c.thief && !S.foes.some(f => f.id === c.thief)) note('c.thief.gone', `${c.name} thief fehlt`);
        const key = 'c' + c.id, st = c.state + (c.next || ''), e = dutySince.get(key);
        if (!e || e.k !== st) dutySince.set(key, { k: st, t: S.t }); else if ((c.state === 'path' || c.state === 'wait' || c.state === 'panic') && S.t - e.t > 900) { note('cow.long.' + st, `${c.name} seit ${(S.t - e.t).toFixed(0)} s in ${c.state}→${c.next}: thief=${c.thief} iso=${c.iso} hold=${c.hold} sick=${c.sick} abtrieb=${c.abtrieb} x=${c.x.toFixed(0)} z=${c.z.toFixed(0)} pi=${c.pi}/${(c.path || []).length}`); e.t = S.t; }
      }
      for (const e of S.ev.list) { const s = evSince.get(e.id) || S.t; evSince.set(e.id, s); if (S.t - s > 3000 && e.k !== 'famine' && e.k !== 'blockade' && e.k !== 'plague') { note('ev.long.' + e.k, `Ereignis ${e.k} läuft seit ${(S.t - s).toFixed(0)} s: ${JSON.stringify(e).slice(0, 300)}`); evSince.set(e.id, S.t); } }
      for (const f of S.foes) if (!Number.isFinite(f.x) || !Number.isFinite(f.z)) note('f.pos', `${f.kind} ${f.x},${f.z} state=${f.state}`);
    }
  } catch (e) { firstErr = e; note('THROW:' + e.message.slice(0, 80), e.stack.split('\n').slice(0, 6).join(' | ')); }
  g.restoreRandom();
}
for (const [k, v] of found) console.log(`[${k}] x${v.n}\n   ${v.first}\n   zuletzt: ${v.last}`);
console.log(found.size ? `${found.size} Arten von Verstößen` : `Zufallslauf ohne Befund (${SEEDS.length} Läufe, je ${DAYS} Spieltage, Karte ${MAP}, ${DIFF}${ZOMBIE ? ', Zombies' : ''})`);
if (found.size) process.exitCode = 1;
