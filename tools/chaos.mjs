// Zufallslauf („Chaos“): spielt ein Endlosspiel ohne Grafik und führt in zufälliger Folge alles aus, was ein Spieler (und die Module
// untereinander) tun können – bauen, abreißen, beschädigen, Personal, Ausbau, Einbauten, Kühe, Glocke, Überfälle, Aufbieten, Ereignisse,
// Tod, Handel, Jahreszeiten, Almabtrieb, Hühner, Kadaver, Gäste, Schwierigkeitsgrad – und dazwischen immer wieder Speichern und Laden.
// Geprüft wird jede Spielsekunde: kein Wurf, keine negative oder nicht endliche Ware, keine verwaisten Stellen (b.worker/a.job/b.host),
// keine Kuh in einem unbekannten Zustand oder mit totem Verweis, kein hängender Sonderauftrag, kein endloses Ereignis, sauberes JSON.
//
//   node tools/chaos.mjs [--seeds=1,2,3] [--days=12] [--map=klein|mittel|gross] [--land=alm|hochgebirge] [--diff=friedlich|normal|hart] [--rate=8] [--zombie] [--noload]
// Endet mit Fehlercode 1, wenn etwas gefunden wurde (je Art einmal gemeldet, mit Anzahl und den letzten Aktionen davor).
import { boot } from './test/harness.mjs';
const arg = (k, d) => { const a = process.argv.find(q => q.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SEEDS = arg('seeds', '1,2,3').split(',').map(Number), DAYS = +arg('days', 12), MAP = arg('map', 'klein'), DIFF = arg('diff', 'normal'), NOLOAD = process.argv.includes('--noload'), RATE = +arg('rate', 8), ZOMBIE = process.argv.includes('--zombie'), LAND = arg('land', 'alm');
function bad(o, p = 'S', out = [], seen = new Set()) {
  if (typeof o === 'number') { if (!Number.isFinite(o)) out.push(p + '=' + o); }
  else if (typeof o === 'function' || (o === undefined && /\.\d+$/.test(p))) out.push(p + '=' + typeof o);
  else if (o && typeof o === 'object') { if (seen.has(o)) { out.push(p + '=cycle'); return out; } seen.add(o); for (const k in o) bad(o[k], p + '.' + k, out, seen); }
  return out;
}
const found = new Map();
for (const seed of SEEDS) {
  const g = boot(Object.assign({}, { mode: 'endless', seasons: true, map: LAND === 'alm' ? MAP : { size: MAP, land: LAND } }, { clock: 8, weather: 'clear', res: { taler: 300, bretter: 120, proviant: 200 },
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
    [6, () => { const t = pick(types), d = BUILDINGS[t]; if (d.annexOf && (d.annexOnly || R() < 0.5)) { const h = pick(S.buildings.filter(b => d.annexOf.includes(b.type))); if (!h) return 'x'; for (const k in d.cost) S.res[k] = Math.max(S.res[k] || 0, d.cost[k] * 2); return 'annex ' + t + ' ' + !!Sim.addAnnex(h.id, t); } const x = Math.round((R() - 0.5) * 120), z = Math.round((R() - 0.5) * 120); return 'place ' + t + ' ' + !!Sim.place(t, x, z, Math.floor(R() * 4), { free: R() < 0.7, instant: R() < 0.5 }) ; }],
    [3, () => { const b = pick(S.buildings); return b ? 'demolish ' + b.type + ' ' + Sim.demolish(b.id) : 'x'; }],
    [3, () => { const b = pick(S.buildings); return b ? 'damage ' + b.type + ' ' + Sim.damage(b.id, R() * 0.8, 'test') : 'x'; }],
    [2, () => { const b = pick(S.buildings.filter(b => Sim.hpOf(b) < 1)); if (!b) return 'x'; S.res.bretter += 30; return 'repair ' + Sim.repair(b.id); }],
    [3, () => { const b = pick(S.buildings); return b ? 'staff ' + b.type + ' ' + Sim.setStaff(b.id, Math.floor(R() * 4)) : 'x'; }],
    [2, () => { const b = pick(S.buildings); if (!b) return 'x'; S.res.bretter += 40; S.res.taler += 40; S.res.stein = (S.res.stein || 0) + 4; return 'upgrade ' + b.type + ' ' + Sim.upgrade(b.id); }],
    // Ausbau (29_einbauten.js): gezielt ein ausbaubares Gebäude auf die nächste Stufe heben (alle Betriebe haben Stufen), sofort fertig
    [3, () => { const b = pick(S.buildings.filter(b => Sim.nextLevel(b) && b.prog >= 1)); if (!b) return 'x'; if (R() < 0.5) { b.lvl = (b.lvl || 0) + 1; Bus.emit('building:upgraded', b); return 'stufe ' + b.type + ' ' + b.lvl; } S.res.bretter += 60; S.res.taler += 160; S.res.stein = (S.res.stein || 0) + 6; return 'ausbau ' + b.type + ' ' + Sim.upgrade(b.id); }],
    // Stein (2m_stein.js): Steinbruch an zufälliger Stelle (mit allen Regeln), Wandlinien samt Tor, Ausbau einzeln/als Abschnitt/als Ring – mal mit,
    // mal ohne genug Material –, gemauerte Stücke beschädigen und ohne Stein reparieren
    [3, () => { const ST = Sim.stein; if (!ST) return 'x'; const r = R(), bars = S.buildings.filter(b => b.type === 'palisade' || b.type === 'tor'), bar = pick(bars);
      if (r < 0.2) { const x = Math.round((R() - 0.5) * 130), z = Math.round((R() - 0.5) * 130); S.res.bretter += 12; const v = Sim.canPlace('steinbruch', x, z, 0); return 'steinbruch ' + (v.ok ? !!Sim.place('steinbruch', x, z, 0) : v.why.slice(0, 24)) + ' ' + ST.site(x, z).art; }
      if (r < 0.4 || !bar) { const x = (R() - 0.5) * 90, z = (R() - 0.5) * 90, h = R() < 0.5, l = Sim.kampf.buildLine('palisade', x, z, x + (h ? 8 + R() * 16 : 0), z + (h ? 0 : 8 + R() * 16), { free: true, instant: R() < 0.7 }); const m = pick(l.placed);
        if (m && R() < 0.6) { Sim.demolish(m.id); Sim.place('tor', m.x, m.z, 0, { free: true, instant: true }); } return 'wand ' + l.placed.length; }
      if (r < 0.5) { const q = pick(S.buildings.filter(b => b.type === 'steinbruch')); return q ? 'steinbrecher ' + Sim.setStaff(q.id, Math.floor(R() * 3)) + ' ' + ST.yieldOf(q).f.toFixed(2) : 'x'; }
      if (r < 0.6) { const q = pick(bars.filter(ST.stone)); if (!q) return 'x'; Sim.damage(q.id, R() * 6, 'test'); const b = Sim.getB(q.id); if (!b) return 'mauer zerstört'; S.res.stein = 0; S.res.bretter += 10; return 'mauer repair ' + Sim.repair(b.id); }
      S.res.stein = (S.res.stein || 0) + Math.floor(R() * 40); S.res.bretter += Math.floor(R() * 30);
      return 'stein ' + JSON.stringify(ST.plan(bar.id, 'ring')).slice(0, 60) + ' ' + JSON.stringify(ST.ausbau(bar.id, pick(['stueck', 'abschnitt', 'ring', 'ring']))); }],
    [2, () => { const b = pick(S.buildings.filter(b => b.type === 'stall')); if (!b) return 'x'; S.res.taler += 60; return 'buyCow ' + Sim.buyCow(b.id); }],
    [3, () => { const b = pick(S.buildings.filter(b => b.type === 'stall')); if (!b) return 'x'; const on = R() < 0.5; Sim.setShelter(b.id, on); return 'shelter ' + on; }],
    [2, () => 'ringAll ' + JSON.stringify(Sim.komfort.ringAll && Sim.komfort.ringAll(R() < 0.5))],
    [2, () => { const k = pick(foeKinds); return 'spawn ' + k + ' ' + Sim.kampf.spawn(k, 1 + Math.floor(R() * 4), R() < 0.5 ? {} : { warn: 5 }).length; }],
    [2, () => 'muster ' + Sim.kampf.muster(R() < 0.5 ? 'all' : (pick(S.agents) || {}).id)],
    [2, () => 'dismiss ' + Sim.kampf.dismiss(R() < 0.5 ? 'all' : (pick(S.agents) || {}).id)],
    [1, () => 'alarm ' + Sim.kampf.alarm()], [1, () => 'allClear ' + Sim.kampf.allClear()],
    // Streifen: einrichten (vorgefertigt oder frei), Dienstplan ändern, Leute herausnehmen, auflösen
    [2, () => { const P = Sim.kampf.patrol, w = S.agents.filter(a => a.base !== 'vroni'); if (!w.length) return 'x'; const ids = [pick(w).id, pick(w).id], r = R(), p = pick(P.list());
      const xy = () => [(R() - 0.5) * 120, (R() - 0.5) * 120], opt = { shift: pick(['immer', 'tag', 'nacht']), scout: R() < 0.3, relief: R() < 0.5, hold: R() < 0.3, loop: R() < 0.5 };
      if (r < 0.3) return 'patrol preset ' + !!P.preset(pick(['alm', 'wald', 'weide', 'palisade']), ids, opt);
      if (r < 0.55) return 'patrol set ' + !!P.set(ids, [xy(), xy(), xy(), xy()], opt);
      if (!p) return 'x';
      if (r < 0.7) return 'patrol update ' + P.update(p.id, opt);
      if (r < 0.8) return 'patrol assign ' + P.assign(p.id, ids);
      return 'patrol clear ' + P.clear(r < 0.9 ? p.id : ids); }],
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
    [2, () => { const u = Sim.sau, b = pick(S.buildings.filter(b => b.type === 'saustall')); if (!u || !b) return 'x'; S.res.taler += 20; const p = pick(u.pigsOf(b.id)), r = R();
      return 'sau ' + (r < 0.3 ? 'buy ' + u.buyPig(b.id) : r < 0.4 ? 'add ' + !!u.addPig(b.id, { kg: 10 + R() * 120, sow: R() < 0.3 }) : r < 0.5 ? 'ripe ' + u.slaughter('ripe', R() < 0.3 ? { now: true } : {}) : r < 0.6 ? 'auto ' + u.setAuto(b.id, { on: R() < 0.7, kg: 60 + R() * 60, keep: Math.floor(R() * 3), cold: R() < 0.3 })
        : r < 0.7 ? 'shut ' + u.setShut(b.id, R() < 0.5) : !p ? 'x' : r < 0.78 ? 'sow ' + u.setSow(p.id, R() < 0.5) : r < 0.86 ? 'kill ' + u.slaughter(p.id, R() < 0.5 ? { now: true } : {}) : r < 0.92 ? 'sick ' + !!u.sicken(p.id) + u.treat(p.id) : r < 0.96 ? 'kg ' + u.setWeight(p.id, R() * 140) : 'litter ' + u.litter(p.id).length); }],
    [1, () => { const u = Sim.sau, b = pick(S.buildings.filter(b => b.type === 'raeucherkammer')); if (!u || !b) return 'x'; S.res.fleisch = (S.res.fleisch || 0) + Math.floor(R() * 6); const r = R(); return 'selch ' + (r < 0.4 ? 'spark ' + u.spark(b.id, R() < 0.3 ? 0 : 10) : r < 0.8 ? 'safe ' + u.setSafe(b.id, R() < 0.5) : JSON.stringify(u.smokehouse(b.id).paused)); }],
    [1, () => { const k = Sim.kadaver; const c = pick(k.list()); if (R() < 0.3) { k.add({ kind: pick(['kuh', 'wolf', 'mensch']), x: (R() - 0.5) * 60, z: (R() - 0.5) * 60, name: 'X' }); return 'corpse add'; } if (!c) return 'x'; return 'corpse ' + (R() < 0.5 ? k.prioritize(c.id) : !!k.bury(c.id)); }],
    [1, () => 'guest ' + !!Sim.gaeste.spawn()],
    // Gaudi (2f_gaudi.js): Feste ansetzen, sofort beginnen, absagen, beenden, Musikanten, Kater, Feierabendmusik, Sommerfrischler
    [2, () => { const G = Sim.gaudi, art = pick(['tanz', 'kirchweih', 'sautanz', 'abend']), opt = { in: Math.floor(R() * 3), tafel: Math.floor(R() * 3), schnaps: R() < 0.5, musi: Math.floor(R() * 4) }; S.res.schnaps += 2; S.res.taler += 30;
      const r = R(); return 'gaudi ' + (r < 0.35 ? 'plan ' + art + ' ' + !!G.plan(art, opt) : r < 0.6 ? 'start ' + art + ' ' + !!G.start(art, opt) : r < 0.75 ? 'cancel ' + G.cancel() : r < 0.85 ? 'finish ' + !!G.finish() : 'hire ' + G.hire(1 + Math.floor(R() * 3))); }],
    [1, () => { const G = Sim.gaudi, tb = pick(S.buildings.filter(b => b.type === 'tanzboden')), a = pick(S.agents); G.setKater(R(), R() < 0.5 && a ? a.id : undefined); if (R() < 0.3) G.setGewohnt(R() * 5); return 'gaudi kater/abend ' + (tb ? G.setEvening(tb.id, R() < 0.6) : '-') + ' frischler ' + Sim.gaeste.spawn(1, { stay: 1 + Math.floor(R() * 3), rich: 2 }).length; }],
    // Schafe (2h_schafe.js): Herde, Hund, Bergführer, Trieb samt Abbruch und Entscheidung, Unwetter, Verstiegene
    [3, () => { const sf = Sim.schafe; if (!sf) return 'x'; const b = pick(S.buildings.filter(q => q.type === 'schaeferei')), r = R(); S.res.taler += 30;
      if (r < 0.1) return 'sturz ' + sf.wettersturz(R() * 80) + sf.accident();
      if (r < 0.2) { const a = pick(S.agents); return 'guide ' + (a && R() < 0.8 ? sf.setGuide(a.id) : sf.setGuide(null)); }
      if (r < 0.3) return 'trieb ' + [sf.trieb.abort(), sf.trieb.decide(pick(['umkehr', 'warten', 'weiter']))] + sf.shear();
      if (!b) return 'x';
      if (r < 0.5) return 'schaf ' + [sf.buy(b.id, 1 + Math.floor(R() * 6)), sf.add(Math.floor(R() * 5), { f: b.id }).length, sf.lose(Math.floor(R() * 3), 'test'), sf.lambs(b.id), sf.keep(b.id, R() < 0.3)];
      if (r < 0.65) { const d = sf.dog(b.id); return 'hund ' + (d ? sf.dogMode(d.id, R() < 0.5 ? 'hof' : 'herde') : !!sf.buyDog(b.id)); }
      if (r < 0.75) return 'streu ' + sf.scatter(b.id, 1 + Math.floor(R() * 4), R() < 0.5) + sf.sell(b.id, 1) + sf.slaughter(b.id, R() < 0.3 ? 1 : 0);
      return 'trieb ' + !!sf.trieb.start({ von: b.id, zweck: pick(['verkauf', 'verkauf', 'weide', 'winter', 'holen']), ziel: R() < 0.2 ? 'pass' : undefined, helfer: Math.floor(R() * 3), n: R() < 0.5 ? 3 : undefined }); }],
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
    // Krise (2j_krise.js): einschalten, Jahrgänge, Forderungen samt Antworten, Boten, Not, Flüchtlinge, Bettler, Speicher, Schnee
    [3, () => { const K = Sim.krise; if (!K) return 'x'; const r = R(), nb = pick(['moar', 'sonnberg', 'schwaig']), w = pick(Object.keys(S.res));
      if (r < 0.08) return 'krise on ' + JSON.stringify(K.enable(R() < 0.8 ? undefined : false));
      if (r < 0.16) return 'krise jahr ' + K.setJahr(pick(Object.keys(BALANCE.krise.jahre)));
      if (r < 0.26) return 'krise fordere ' + !!K.fordere({ art: pick(['abgabe', 'quartier', 'aushebung']), sofort: R() < 0.5 });
      if (r < 0.40) return 'krise antwort ' + JSON.stringify(pick([K.liefern, K.verhandeln, K.verstecken, K.widersetzen])().ok);
      if (r < 0.50) return 'krise bote ' + K.bote(nb, pick(['tausch', 'hilfe', 'bitte', 'wehr', 'buendnis', 'beistand', 'aufnahme']), { gib: { [w]: 1 + Math.floor(R() * 6) }, nimm: pick(Object.keys(S.res)), was: pick(['essen', 'heu', 'holz']) });
      if (r < 0.56) return 'krise not ' + K.not(nb, R() < 0.4 ? 1 : R());
      if (r < 0.64) return 'krise flucht ' + (R() < 0.5 ? K.aufnehmen(1 + Math.floor(R() * 4)) : K.abweisen());
      if (r < 0.72) return 'krise bettler ' + !!K.bettler(1 + Math.floor(R() * 5), { sofort: R() < 0.5 }) + ' ' + K.almosen(pick(['geben', 'arbeit', 'weg'])).ok;
      if (r < 0.82) return 'krise lager ' + K.einlagern(w, Math.round((R() - 0.4) * 30)) + ' ' + K.reserve(w, Math.floor(R() * 30));
      if (r < 0.88) return 'krise schnee ' + (S.krise.schnee = R()) + ' ' + K.schaufeln('all') + K.wegeRaeumen() + K.raeumen(R() < 0.5);
      if (r < 0.92) return 'krise wehr ' + K.verbuendete(nb, 1 + Math.floor(R() * 2)).length;
      if (r < 0.96) return 'krise streit ' + K.streit(nb) + ' ' + K.schlichten(pick(['nachgeben', 'teilen', 'hart'])).ok;
      return 'krise ende ' + K.ende().id + ' ' + K.winterbericht().ampel + ' ' + K.obrigkeit((R() - 0.5) * 40, 'test').rel + K.alarmplan(R() < 0.5).ring; }],
    // Berg (2g_hochgebirge.js): Wettersturz, Sicherungen, Verfall, Gipfelkreuz, Blitz, Steinschlag/Lawine an den Stellen der Karte, Sturz und Bergung
    [3, () => { const B = Sim.berg, T = g.Terrain, r = R(); if (!B) return 'x'; S.res.bretter += 12; S.res.eisen = (S.res.eisen || 0) + 2;
      if (R() < 0.3) S.res.bergzeug = Math.min(8, (S.res.bergzeug || 0) + 1);   // Bergzeug: mal da, mal knapp
      if (R() < 0.08) { for (const q of B.segments()) if (q.klettern) (S.berg.seg[q.id] || (S.berg.seg[q.id] = { s: {}, job: null })).s.seil = R() < 0.7 ? 1 : 0.3; return 'klettersteig ' + B.offen('gipfel'); }
      if (r < 0.14) return 'wettersturz ' + !!B.wettersturz(R() < 0.5 ? { warn: 0, dur: 60 + R() * 300 } : {});
      if (r < 0.2) { B.endStorm(); return 'endStorm'; }
      if (r < 0.4) { const s = pick(B.segments()), o = s && pick(B.options(s.id)); return o ? 'secure ' + s.id + ' ' + o.art + ' ' + B.secure(s.id, o.art).ok : 'x'; }
      if (r < 0.46) { B.winter(); return 'winter'; }
      if (r < 0.52) { const s = pick(B.segments()); if (s) B.hit(s.mitte[0], s.mitte[1]); return 'hit'; }
      if (r < 0.62) return 'kreuz ' + B.kreuzStart().ok + B.kreuzWeihe() + B.kreuzRepair().ok;
      if (r < 0.68) return 'blitz ' + B.kreuzHit(R());
      if (r < 0.76) return 'hazard ' + !!B.hazard(pick(['rockfall', 'avalanche']));
      if (r < 0.82) { B.setSnow(R()); return 'snow'; }
      if (r < 0.9) { const c = pick(T.crevasses), a = pick(S.agents); if (!c || !a || a.duty) return 'x'; a.x = c.x; a.z = c.z; a.plan = [Sim.X.wait(60)]; return 'aufsEis ' + a.name; }
      if (r < 0.93 && T.floors.length && Sim.wald) return 'schneise ' + Sim.wald.clearing(-12, R() < 0.5 ? -72 : -98, 8 + R() * 10) + JSON.stringify(B.erschlossen().map(e => e.stufe));
      if (r < 0.95) { B.autoRescue(R() < 0.7); return 'auto'; }
      return 'rescue ' + !!B.rescue(); }],
    // Saumzug (2n_saumzug.js, nur Bergalm): Hochleger öffnen/sperren, oben bauen, ausbauen, beschädigen und reparieren, Soll und Trägerzahl
    // verstellen, Träger mit Last abziehen oder verschwinden lassen
    [3, () => { const Z = Sim.saum, T = g.Terrain, B = Sim.berg, r = R(); if (!Z || !Z.aktiv()) return 'x'; S.res.bretter += 10;
      const hoch = S.buildings.filter(b => T.region(b.x, b.z) === 'hoch'), tr = S.agents.filter(a => a.duty && a.duty.k === 'saum');
      if (r < 0.15) { Sim.wald.clearing(-12, -70, 14); Sim.wald.clearing(-12, -92, 14); Sim.wald.clearing(-12, -108, 12); S.berg.seg.stufe = { s: { stufen: R() < 0.85 ? 1 : 0.3 }, job: null }; return 'saum oeffnen ' + B.offen('hochleger'); }
      if (r < 0.4) { const t = pick(['almhuette', 'wohnhuette', 'schaeferei', 'stall', 'weide', 'unterstand', 'palisade', 'lawinenverbau']), sp = T.spots.hoch[0], x = Math.round(sp[0] + (R() - 0.5) * 70), z = Math.round(sp[1] + (R() - 0.5) * 50); if (!BUILDINGS[t]) return 'x'; const v = Sim.canPlace(t, x, z, 0); return 'saum bau ' + t + ' ' + (v.ok ? !!Sim.place(t, x, z, 0) : v.why.slice(0, 20)); }
      if (r < 0.5) { const b = pick(hoch); if (!b) return 'x'; S.res.taler += 30; return 'saum ausbau ' + b.type + ' ' + Sim.upgrade(b.id); }
      if (r < 0.62) { const b = pick(hoch); if (!b) return 'x'; Sim.damage(b.id, R() * 0.7, 'test'); const q = Sim.getB(b.id); return 'saum repair ' + (q ? Sim.repair(q.id) : 'zerstört'); }
      if (r < 0.7) { const b = pick(hoch.filter(q => !BUILDINGS[q.type].fixed)); if (!b) return 'x'; return 'saum abriss ' + b.type + ' ' + Sim.demolish(b.id); }
      if (r < 0.8) return 'saum soll ' + Z.setSoll(pick(Z.WAREN), Math.floor(R() * 30)) + ' traeger ' + Z.setTraeger(Math.floor(R() * 5));
      if (r < 0.88) { const a = pick(tr); if (!a) return 'x'; Sim.X.endDuty(a, 'test'); a.plan = []; return 'saum abgezogen ' + a.name; }
      if (r < 0.94) { const a = pick(tr.filter(q => q.base !== 'vroni' && q.base !== 'sepp')); if (!a) return 'x'; Sim.X.endDuty(a, 'tod'); Sim.X.freeAgent(a); S.agents.splice(S.agents.indexOf(a), 1); Bus.emit('agent:remove', a); return 'saum traeger weg ' + a.name; }
      S.res.bretter = Math.floor(R() * 6); return 'saum vorrat leer'; }],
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
        // Stein: Reparaturen verlangen nie Stein; ein Umbau läuft nicht ewig (auch nicht das wartende Stück eines Ring-Ausbaus)
        if (Sim.hpOf(b) < 1 && 'stein' in Sim.repairCost(b)) note('repair.stein.' + b.type, `Reparatur von ${b.type} (Stufe ${b.lvl || 0}) verlangt Stein`);
        if (b.up !== undefined && !(b.up > 0 && b.up < 400)) note('b.up.' + b.type, `${b.type} Umbau ${b.up}`);
        // Saumzug: Lieferdaten nur auf der Bergalm und nur über der Stufe; nichts bleibt ohne Lieferung angehalten
        if ((b.mat || b.wartet) && !(Sim.saum && Sim.saum.aktiv())) note('saum.fremd', `${b.type} trägt Lieferdaten auf einer Karte ohne Stockwerke`);
        if (b.mat) { if (!['hoch', 'kar'].includes(g.Terrain.region(b.x, b.z))) note('saum.unten', `${b.type} wartet unterhalb der Stufe`); for (const k in b.mat.got) if (!(b.mat.got[k] >= 0 && b.mat.got[k] <= b.mat.need[k])) note('saum.got', `${b.type}: ${k} ${b.mat.got[k]}/${b.mat.need[k]}`); }
        if (b.wartet && !b.mat) { const k = 'sw' + b.id; if (!evSince.has(k)) evSince.set(k, S.t); else if (S.t - evSince.get(k) > 5) note('saum.haelt', `${b.type} ist angehalten ohne offene Lieferung`); } else evSince.delete('sw' + b.id);
      }
      if (S.saum) { for (const k in S.saum.lager) if (!(S.saum.lager[k] >= 0) || S.saum.lager[k] !== Math.floor(S.saum.lager[k])) note('saum.lager', `Lager oben ${k} = ${S.saum.lager[k]}`); if (!g.Terrain.floors.length) note('saum.fremd', 'S.saum auf einer Karte ohne Stockwerke'); }
      for (const a of S.agents) {
        if (a.duty && a.duty.k === 'saum' && !a.duty.load && (a.carry === 'stamm' || a.carry === 'korb')) note('saum.luft', `${a.name} trägt sichtbar eine Last ohne Ladung`);
        if (!Number.isFinite(a.x) || !Number.isFinite(a.z)) note('a.pos', `${a.name} ${a.x},${a.z} duty=${JSON.stringify(a.duty)} plan=${JSON.stringify(a.plan[0]).slice(0, 200)}`);
        if (a.job) { const b = Sim.getB(a.job); if (!b) note('a.job.gone', `${a.name} job ${a.job} fehlt`); else if (!Sim.crewOf(b).includes(a)) note('a.job.notcrew.' + b.type, `${a.name} job=${b.type}#${b.id} aber nicht in crew (worker=${b.worker}, crew=${JSON.stringify(b.crew)}) duty=${JSON.stringify(a.duty)}`); }
        if (a.onTower && !(a.duty && a.duty.k === 'turm')) note('a.onTower', `${a.name} onTower ohne Turmdienst, duty=${JSON.stringify(a.duty)}`);
        const dk = a.duty ? a.duty.k : (a.asleep && !Sim.isNight() ? 'asleepDay' : '');
        const e = dutySince.get(a.id);
        if (!e || e.k !== dk) dutySince.set(a.id, { k: dk, t: S.t }); else if (dk && S.t - e.t > (dk === 'wehr' || dk === 'turm' || dk === 'bruchholz' || dk === 'fuehrer' || dk === 'ruhe' ? 1e9 : dk === 'steigbau' || dk === 'kreuz' ? 2600 : dk === 'fest' || dk === 'kater' ? 700 : dk === 'schwarz' ? 6 * 720 : 1500)) { note('duty.long.' + dk, `${a.name} seit ${(S.t - e.t).toFixed(0)} s in ${dk}: ${JSON.stringify(a.duty)} status=${a.status} sick=${a.sick} plan=${JSON.stringify(a.plan[0] || null).slice(0, 150)} x=${a.x.toFixed(0)} z=${a.z.toFixed(0)}`); e.t = S.t; }
      }
      for (const q of S.sheep || []) { if (!Number.isFinite(q.x) || !Number.isFinite(q.z) || !Number.isFinite(q.w)) note('schaf.pos', `Schaf ${q.id} ${q.x},${q.z} w=${q.w} st=${q.st}`); if (q.c && !(S.schafe.trieb && S.schafe.trieb.id === q.c) && !S.schafe.cars.some(c => c.id === q.c)) note('schaf.trupp', `Schaf ${q.id} folgt Trupp ${q.c}, den es nicht gibt`); }
      for (const d of S.dogs || []) if (!Number.isFinite(d.x) || !Number.isFinite(d.z) || !(d.hp > 0)) note('hund.pos', `${d.name} ${d.x},${d.z} hp=${d.hp}`);
      if (S.schafe && S.schafe.trieb && !Number.isFinite(S.schafe.trieb.d)) note('trieb.nan', JSON.stringify(S.schafe.trieb).slice(0, 200));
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
      for (const p of S.pigs || []) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.z) || !Number.isFinite(p.kg)) note('pig.nan', `${p.name} ${p.x},${p.z} kg=${p.kg} st=${p.st}`);
        const st = Sim.getB(p.stall); if (!st || st.type !== 'saustall') note('pig.stall', `${p.name} ohne Saustall (stall ${p.stall})`);
        if (!['in', 'out', 'home'].includes(p.st)) note('pig.st.' + p.st, p.name);
        const key = 'p' + p.id, e = dutySince.get(key); if (!e || e.k !== p.st) dutySince.set(key, { k: p.st, t: S.t }); else if (p.st === 'home' && S.t - e.t > 300) { note('pig.long.home', `${p.name} seit ${(S.t - e.t).toFixed(0)} s auf dem Heimweg`); dutySince.delete(key); }
      }
      for (const b of S.buildings) { if (b.type === 'saustall' && S.pigs.filter(p => p.stall === b.id).length > BUILDINGS.saustall.pigs) note('pig.cap', 'Saustall überbelegt'); if (b.type === 'raeucherkammer' && (b.hams || []).length > BUILDINGS.raeucherkammer.smoke) note('ham.cap', 'zu viele Seiten am Haken'); }
      // Gaudi: Talleute mit gültigen Koordinaten und nicht ewig da, kein Festauftrag ohne Fest, Fest hängt nicht in einer Phase
      const GS = S.gaudi;
      for (const l of GS.leut) { if (!Number.isFinite(l.x) || !Number.isFinite(l.z)) note('gaudi.leut.pos', `${l.k} ${l.x},${l.z} st=${l.st}`); const k = 'gl' + l.id, e = dutySince.get(k); if (!e) dutySince.set(k, { t: S.t }); else if (S.t - e.t > 900) { note('gaudi.leut.long.' + l.k + l.st, `${l.name} seit ${(S.t - e.t).toFixed(0)} s: ${l.st} „${l.status}“ x=${l.x.toFixed(0)} z=${l.z.toFixed(0)}`); e.t = S.t; } }
      for (const a of S.agents) if (a.duty && a.duty.k === 'fest' && a.duty.r !== 'hocker' && !GS.fest) note('gaudi.duty.ohneFest.' + a.duty.r, `${a.name} hat ${JSON.stringify(a.duty)} ohne Fest`);
      if (GS.fest) { if (!Sim.getB(GS.fest.b)) note('gaudi.fest.ort', 'Fest ohne Ort'); const k = 'gf' + GS.fest.id + GS.fest.phase, e = dutySince.get(k); if (!e) dutySince.set(k, { t: S.t }); else if (S.t - e.t > 900) { note('gaudi.fest.long.' + GS.fest.phase, `Fest ${GS.fest.art} seit ${(S.t - e.t).toFixed(0)} s in ${GS.fest.phase}: ${JSON.stringify(GS.fest).slice(0, 300)}`); e.t = S.t; } }
      if (!(GS.schlendrian >= 0 && GS.schlendrian <= 1) || !Number.isFinite(GS.gewohnt)) note('gaudi.moral', `schlendrian=${GS.schlendrian} gewohnt=${GS.gewohnt}`);
    }
  } catch (e) { firstErr = e; note('THROW:' + e.message.slice(0, 80), e.stack.split('\n').slice(0, 6).join(' | ')); }
  g.restoreRandom();
}
for (const [k, v] of found) console.log(`[${k}] x${v.n}\n   ${v.first}\n   zuletzt: ${v.last}`);
console.log(found.size ? `${found.size} Arten von Verstößen` : `Zufallslauf ohne Befund (${SEEDS.length} Läufe, je ${DAYS} Spieltage, Karte ${MAP}${LAND === 'alm' ? '' : ', ' + LAND}, ${DIFF}${ZOMBIE ? ', Zombies' : ''})`);
if (found.size) process.exitCode = 1;
