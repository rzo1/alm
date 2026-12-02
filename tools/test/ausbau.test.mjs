// Ausbau statt Neubau: Ausbaustufen (mehr Betten) und Einbauten (Betrieb im Haus).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const rich = extra => boot(Object.assign({}, ALM, { res: { taler: 500, bretter: 500, proviant: 5000 }, unlocked: ['sennerei', 'kaesekeller', 'wohnhuette'] }, extra));

test('Ausbaustufe: eine Wohnhütte wird zum Wohnhaus mit mehr Betten, ohne ein Gebäude mehr', () => {
  const g = rich(), S = g.S();
  const hut = S.buildings.find(b => b.type === 'wohnhuette'), n0 = S.buildings.length, cap0 = g.Sim.housing().cap;
  const lv = g.BUILDINGS.wohnhuette.levels[0], b0 = S.res.bretter;
  assert.equal(g.Sim.upgrade(hut.id), true);
  assert.equal(S.res.bretter, b0 - lv.cost.bretter);
  assert.equal(g.Sim.upgrade(hut.id), false, 'während des Umbaus kein zweiter Auftrag');
  assert.equal(g.Sim.housing().cap, cap0, 'erst nach dem Umbau gibt es mehr Platz');
  assert.ok(S.agents.some(a => a.home === hut.id), 'die Bewohner bleiben wohnen');
  g.run(lv.time + 1);
  assert.equal(hut.lvl, 1); assert.equal(g.Sim.prop(hut, 'name'), 'Wohnhaus');
  assert.equal(g.Sim.housing().cap, cap0 + lv.housing - g.BUILDINGS.wohnhuette.housing);
  assert.equal(S.buildings.length, n0);
  assert.ok(g.run(120, () => S.agents.filter(a => a.home === hut.id).length === lv.housing) >= 0, 'neue Knechte ziehen in die freien Betten');
  assert.ok(g.Sim.upgrade(hut.id)); g.run(60); assert.equal(hut.lvl, 2);
  assert.equal(g.Sim.nextLevel(hut), null); assert.equal(g.Sim.upgrade(hut.id), false, 'höchste Stufe erreicht');
});

test('Ausbaustufe: ohne Material kein Ausbau', () => {
  const g = rich({ res: { taler: 0, bretter: 3, proviant: 500 } });
  const hut = g.S().buildings.find(b => b.type === 'wohnhuette');
  assert.equal(g.Sim.upgrade(hut.id), false); assert.equal(g.S().res.bretter, 3);
});

test('Einbau: Käsekeller und Sennerei arbeiten im Almhaus wie eigene Gebäude', () => {
  const g = rich({ buildings: ALM.buildings.filter(b => !['sennerei', 'kaesekeller'].includes(b.type)) }), S = g.S();
  const alm = S.buildings.find(b => b.type === 'almhaus');
  assert.deepEqual(g.Sim.annexOptions(alm).map(o => o.type).sort(), ['kaesekeller', 'sennerei']);
  const sen = g.Sim.addAnnex(alm.id, 'sennerei');
  assert.ok(sen && sen.host === alm.id);
  assert.deepEqual(g.Sim.doorOf(sen), g.Sim.doorOf(alm), 'Eingang ist der des Almhauses');
  assert.equal(g.Sim.addAnnex(alm.id, 'kaesekeller'), null, 'nur ein Einbau im alten Almhaus');
  assert.match(g.Sim.annexOptions(alm).find(o => o.type === 'kaesekeller').why, /ausbauen/);
  assert.ok(g.Sim.upgrade(alm.id)); g.run(30);
  const kel = g.Sim.addAnnex(alm.id, 'kaesekeller'); assert.ok(kel, 'nach dem Ausbau passt ein zweiter hinein');
  assert.ok(g.run(900, () => g.Sim.stat('produced.bergkaese') >= 1) >= 0, 'Milch → Käse → Bergkäse, alles im Almhaus');
  assert.equal(S.agents.find(a => a.base === 'vroni').job, sen.id);
  // der Platz, an dem eine eigene Sennerei stünde, bleibt frei: Einbauten versperren weder Wege noch Bauplätze
  assert.ok(g.Sim.canPlace('wohnhuette', 13, 1, 0).ok);
});

test('Einbau: Abriss gibt den Platz frei; geht das Haus verloren, gehen die Einbauten mit', () => {
  const g = rich({ buildings: ALM.buildings.filter(b => !['sennerei', 'kaesekeller'].includes(b.type)) }), S = g.S();
  const alm = S.buildings.find(b => b.type === 'almhaus');
  const sen = g.Sim.addAnnex(alm.id, 'sennerei'); g.run(20);
  assert.equal(g.Sim.demolish(sen.id), true);
  assert.equal(g.Sim.annexesOf(alm).length, 0);
  assert.ok(g.Sim.addAnnex(alm.id, 'kaesekeller'));
  const hut = S.buildings.find(b => b.type === 'wohnhuette');
  assert.equal(g.Sim.annexOptions(hut).length, 0, 'eine Wohnhütte nimmt keine Einbauten auf');
});

test('Ausbau: Speichern und Laden mitten im Umbau', () => {
  const g = rich(), hut = g.S().buildings.find(b => b.type === 'wohnhuette');
  g.Sim.upgrade(hut.id); g.run(3);
  g.Sim.load(g.Sim.serialize());
  const h2 = g.S().buildings.find(b => b.id === hut.id);
  assert.ok(h2.up > 0); g.run(30); assert.equal(h2.lvl, 1);
});

test('Einbau: Küche und Waffenkammer lassen sich ins Almhaus einbauen, die Küche auch ins Gasthaus', () => {
  const g = rich({ unlocked: ['kueche', 'waffenkammer', 'sennerei', 'kaesekeller', 'wirtshaus'] }), S = g.S();
  const alm = S.buildings.find(b => b.type === 'almhaus');
  const opts = g.Sim.annexOptions(alm).map(o => o.type);
  assert.ok(opts.includes('kueche') && opts.includes('waffenkammer'), opts.join());
  const n0 = g.Sim.almen ? g.Sim.almen.count(alm.alm).main : 0;
  const k = g.Sim.addAnnex(alm.id, 'kueche'); assert.ok(k);
  if (g.Sim.almen) assert.equal(g.Sim.almen.count(alm.alm).main, n0, 'ein Einbau zählt nicht als Gebäude der Alm');
  assert.ok(g.run(60, () => !!k.worker) >= 0, 'die eingebaute Küche bekommt eine Köchin');
  const inn = g.put('wirtshaus', -30, 40);
  assert.deepEqual(g.Sim.annexOptions(inn).map(o => o.type).sort(), ['kaesekeller', 'kueche']);
});

// ---------------------------------------------------------------------------------------------------------------------
// Ausbaustufen der Betriebe und Einbauten in Wohngebäuden
// ---------------------------------------------------------------------------------------------------------------------
const ALL = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette', 'wetterhahn', 'feuerstelle', 'waffenkammer', 'wachturm', 'fischer', 'jagdhuette',
  'bruecke', 'almhuette', 'wirtshaus', 'lager_gaeste', 'huehnerstall', 'kueche', 'heuschober'];
const big = extra => boot(Object.assign({}, ALM, { res: { taler: 5000, bretter: 5000, proviant: 9000, munition: 50 }, unlocked: ALL }, extra));
const count = (g, ev) => { const l = []; g.Bus.on(ev, (...a) => l.push(a)); return l; };
// Ausbau anstoßen und abwarten; prüft Kosten, Umbauzeit und dass der Betrieb benutzbar bleibt
function up(g, b) {
  const S = g.S(), lv = g.Sim.nextLevel(b), res0 = Object.assign({}, S.res), n0 = S.buildings.length, lvl0 = b.lvl || 0;
  assert.ok(lv, `${b.type} hat eine weitere Stufe`);
  assert.equal(g.Sim.upgrade(b.id), true, `${b.type}: Ausbau zu ${lv.name}`);
  for (const k in lv.cost) assert.equal(S.res[k], res0[k] - lv.cost[k], `${lv.name} kostet ${lv.cost[k]} ${k}`);
  assert.equal(b.up, lv.time); assert.equal(g.Sim.upgrade(b.id), false, 'kein zweiter Auftrag während des Umbaus');
  assert.equal(b.lvl || 0, lvl0, 'die Stufe gilt erst nach dem Umbau'); assert.ok(g.Sim.usable(b), 'der Betrieb läuft während des Umbaus weiter');
  g.run(lv.time + 0.5);
  assert.equal(b.lvl, lvl0 + 1); assert.equal(b.up, undefined); assert.equal(g.Sim.prop(b, 'name'), lv.name); assert.equal(S.buildings.length, n0, 'kein Gebäude mehr');
  return lv;
}
const BRIDGE = [59, 6];

test('Ausbau: jedes ausbaubare Gebäude hat Namen, Kosten, Umbauzeit und erklärte Vorteile; Ausbauen kostet keinen Platz auf der Alm', () => {
  const g = big(), S = g.S(), A = g.Sim.ausbau;
  const types = Object.keys(g.BUILDINGS).filter(t => g.BUILDINGS[t].levels);
  for (const t of ['stall', 'huehnerstall', 'wachturm', 'holzfaeller', 'sennerei', 'kaesekeller', 'sudhuette', 'fischer', 'jagdhuette', 'kueche', 'wirtshaus', 'weide', 'heuschober', 'feuerstelle', 'kapelle', 'bruecke', 'wohnhuette', 'almhaus', 'almhuette'])
    assert.ok(types.includes(t), `${t} ist ausbaubar`);
  assert.ok(!g.BUILDINGS.saegewerk, 'das Sägewerk ist kein eigenes Gebäude mehr, sondern die Stufe der Holzfällerhütte');
  assert.equal(g.BUILDINGS.holzfaeller.levels[0].name, 'Sägewerk');
  for (const t of types) {
    assert.ok(A.upgradable(t));
    g.BUILDINGS[t].levels.forEach((l, i) => {
      assert.ok(l.name && l.time > 0 && Object.keys(l.cost).length, `${t} Stufe ${i + 1}: Name, Kosten, Zeit`);
      const p = A.perks(t, i); assert.ok(p.length >= 1 && p.every(s => typeof s === 'string' && s.length > 3 && !/undefined|NaN|\?/.test(s)), `${t} Stufe ${i + 1}: Stichpunkte – ${p.join(' | ')}`);
    });
  }
  assert.match(A.perks('stall', 0).join(' · '), /9 statt 6 Kühe/); assert.match(A.perks('stall', 1).join(' · '), /Heuboden für 20 Heu/);
  // alle durchbauen: Kosten, Zeit, Betrieb läuft, Zähler der Alm bleibt
  const alm = S.buildings.find(b => b.type === 'almhaus');
  let done = 0;
  for (const t of types) {
    let b = S.buildings.find(q => q.type === t && !q.host);
    if (!b && t === 'bruecke') b = g.Sim.place('bruecke', BRIDGE[0], BRIDGE[1], 0, { free: true, instant: true });
    if (!b) b = g.put(t, t === 'fischer' ? 40 : 0, 40);
    const m0 = g.Sim.almen.count(alm.alm).main;
    while (g.Sim.nextLevel(b)) { up(g, b); done++; }
    assert.equal(g.Sim.almen.count(alm.alm).main, m0, `${t}: Ausbau zählt nicht gegen die Alm-Grenze`);
    assert.equal(g.Sim.upgrade(b.id), false, 'höchste Stufe erreicht');
  }
  assert.ok(done >= 22, `${done} Stufen gebaut`);
  g.run(60);   // alles zusammen läuft ohne Fehler weiter
});

test('Kuhstall: 6 → 9 → 12 Plätze, Heuboden, zweiter Hirte von selbst, Stallsennerei erst in Stufe 2', () => {
  const g = big({ seasons: true, mode: 'endless' }), S = g.S();
  const st = S.buildings.find(b => b.type === 'stall');
  while (g.Sim.buyCow(st.id));
  assert.equal(S.cows.filter(c => c.stall === st.id).length, 6); assert.match(g.Sim.cowBlock(st.id), /voll \(6 Kühe\).*baue ihn aus/);
  assert.equal(g.Sim.annexOptions(st).length, 0, 'im einfachen Stall kein Einbau');
  const hay0 = g.Sim.jahr.hay().cap;
  up(g, st);
  while (g.Sim.buyCow(st.id));
  assert.equal(S.cows.filter(c => c.stall === st.id).length, 9, 'drei Kühe mehr kaufbar');
  assert.equal(g.Sim.jahr.hay().cap, hay0); assert.equal(g.Sim.staffOf(st), 1); assert.equal(g.Sim.annexOptions(st).length, 0);
  up(g, st);
  while (g.Sim.buyCow(st.id));
  assert.equal(S.cows.filter(c => c.stall === st.id).length, 12); assert.match(g.Sim.cowBlock(st.id), /voll \(12 Kühe\) – baue einen weiteren/);
  assert.equal(g.Sim.jahr.hay().cap, hay0 + 20, 'Heuboden fasst 20 Heu');
  assert.equal(g.Sim.staffOf(st), 2); assert.equal(g.Sim.maxStaff(st), 3);
  g.put('wohnhuette', 40, 0); g.put('wohnhuette', 40, 10);
  assert.ok(g.run(400, () => g.Sim.crewOf(st).length === 2) >= 0, 'der zweite Hirte kommt ohne eigene Zuteilung');
  g.Sim.setStaff(st.id, 1); assert.equal(g.Sim.crewOf(st).length, 1, 'der Spieler kann ihn wieder abziehen');
  assert.deepEqual(g.Sim.annexOptions(st).map(o => o.type), ['sennerei'], 'Stallsennerei');
  const sen = g.Sim.addAnnex(st.id, 'sennerei'); assert.ok(sen);
  g.run(g.BUILDINGS.sennerei.buildTime + 1); assert.ok(g.Sim.usable(sen));
  assert.equal(g.Sim.nextLevel(sen), null, 'ein Einbau lässt sich nicht ausbauen');
});

test('Hühnerstall: mehr Hennen und Nestplätze, das Schutzdach rettet Hennen vor dem Adler', () => {
  const losses = lvl => {
    const g = big({ clock: 9 }), S = g.S(), st = g.put('huehnerstall', 0, 40);
    if (lvl) up(g, st);
    let n = 0; while (g.Sim.hof.buyHen(st.id)) n++;
    assert.equal(n, lvl ? 10 : 6); assert.match(g.Sim.hof.henBlock(st.id), lvl ? /voll \(10 Hühner\) – baue einen/ : /voll \(6 Hühner\) – baue ihn aus/);
    for (const b of S.buildings) if (g.BUILDINGS[b.type].worker) g.Sim.setStaff(b.id, 0);
    S.agents.forEach(a => { a.x = -60; a.z = -60; a.plan = [g.Sim.X.wait(99999)]; });   // niemand in der Nähe
    const lost = count(g, 'hen:lost');
    for (let i = 0; i < 12; i++) { S.clock = 10; while (S.hens.length < 6) g.Sim.hof.addHen(st.id); S.eagle = null; g.Sim.hof.eagle({ warn: 1 }); g.run(60, () => !S.eagle); }
    return { lost: lost.length, saved: g.Sim.stat('hof.gerettet'), g, st };
  };
  const a = losses(0), b = losses(1);
  assert.ok(a.lost >= 8, `ohne Dach schlägt der Adler fast immer zu (${a.lost})`); assert.equal(a.saved, 0);
  assert.ok(b.saved >= 3 && b.lost < a.lost, `mit Schutzdach weniger Verluste (${b.lost} statt ${a.lost}, ${b.saved} gerettet)`);
  // Nestplätze: der ausgebaute Stall sammelt mehr Eier, bevor die Hennen aufhören zu legen
  for (const [r, cap] of [[a, a.g.BALANCE.hof.eggCap], [b, 20]]) {
    const S = r.g.S(); S.eagle = null; r.st.eggs = cap - 1; S.clock = 10;
    for (const h of S.hens) h.e = 0.99;
    r.g.run(20); assert.equal(r.st.eggs, cap, `Nest fasst ${cap} Eier`);
  }
});

test('Wachturm: höher = weiter schießen und früher warnen; gemauert = robuster, zweiter Schütze, Signalfeuer; Waffenkammer im Turm', () => {
  const g = big({ cows: 0, clock: 10 }), S = g.S(), kf = g.Sim.kampf, W = g.BALANCE.kampf.weapons.turm, K = g.BALANCE.kampf;
  g.put('wohnhuette', -20, 30); const turm = g.put('wachturm', 10, 30);
  assert.ok(g.run(300, () => S.agents.some(a => a.onTower)) >= 0, 'der Wächter steht oben');
  assert.equal(kf.towerLead(), K.towerWarn);
  assert.equal(g.Sim.annexOptions(turm).length, 0, 'der einfache Turm hat keinen Platz');
  // ein Söldner, der in fester Entfernung stehen bleibt: Wie oft schießt der Turm in acht Sekunden?
  const shotsAt = dist => {
    const l = count(g, 'kampf:shot'), [f] = kf.spawn('soeldner', 1, { x: turm.x, z: turm.z + dist, quiet: true }), x = f.x, z = f.z;
    for (let i = 0; i < 240; i++) { f.x = x; f.z = z; f.hp = 999; g.Sim.update(1 / 30); }
    S.foes.length = 0; g.run(1);
    return l.filter(e => e[0].onTower && e[1] === f).length;
  };
  const far = W.range + 6;
  assert.equal(shotsAt(far), 0, `${far} m sind dem einfachen Turm zu weit`);
  up(g, turm);
  assert.ok(S.agents.some(a => a.onTower), 'der Wächter bleibt während des Umbaus auf dem Posten');
  assert.ok(shotsAt(far) >= 1, 'der hohe Turm schießt weiter'); assert.equal(kf.towerLead(), 45);
  assert.deepEqual(g.Sim.annexOptions(turm).map(o => o.type), ['waffenkammer']);
  const wk = g.Sim.addAnnex(turm.id, 'waffenkammer'); assert.ok(wk); g.run(g.BUILDINGS.waffenkammer.buildTime + 1);
  assert.equal(kf.hasArmory(), true, 'die Rüstkammer im Turm gilt als Waffenkammer');
  up(g, turm);
  assert.equal(kf.towerLead(), 60); assert.equal(g.Sim.maxStaff(turm), 2);
  g.Sim.setStaff(turm.id, 2);
  assert.ok(g.run(400, () => S.agents.filter(a => a.onTower).length === 2) >= 0, 'zwei Schützen auf dem Turm');
  const two = S.agents.filter(a => a.onTower); assert.ok(two[0].x !== two[1].x, 'sie stehen nicht ineinander');
  // Signalfeuer: nur nachts und nur besetzt – Wölfe meiden den Lichtkreis
  assert.equal(kf.signalLit(turm), false); assert.equal(kf.nearFire(turm.x + 5, turm.z), null);
  S.clock = 23; g.run(2); assert.equal(kf.signalLit(turm), true); assert.equal(kf.nearFire(turm.x + 5, turm.z), turm);
  S.clock = 10;
  // gemauert: halber Schaden; die Reparatur rechnet die Stufen mit
  const holz = g.put('wachturm', 30, 40);
  g.Sim.damage(holz.id, 0.4, 'test'); g.Sim.damage(turm.id, 0.4, 'test');
  assert.ok(Math.abs(g.Sim.hpOf(holz) - 0.6) < 1e-9); assert.ok(Math.abs(g.Sim.hpOf(turm) - 0.8) < 1e-9, 'der gemauerte Turm nimmt halben Schaden');
  g.Sim.damage(turm.id, 0.4, 'test');   // jetzt beide bei 0.6
  const c0 = g.Sim.repairCost(holz), c1 = g.Sim.repairCost(turm), lv = g.BUILDINGS.wachturm.levels;
  assert.equal(c0.bretter, Math.ceil(12 * 0.4 * 0.6));
  assert.equal(c1.bretter, Math.ceil((12 + lv[0].cost.bretter + lv[1].cost.bretter) * 0.4 * 0.6), 'Reparatur samt Stufenkosten');
  assert.equal(c1.taler, Math.ceil((lv[0].cost.taler + lv[1].cost.taler) * 0.4 * 0.6));
  // Zerstörung: Einbau weg, beide Schützen frei und wieder am Boden
  g.Sim.damage(turm.id, 5, 'test');
  assert.equal(g.Sim.getB(turm.id), undefined); assert.equal(g.Sim.getB(wk.id), undefined, 'der Einbau geht mit');
  g.run(1);
  for (const a of two) { assert.ok(a.job !== turm.id); assert.ok(!a.onTower); assert.ok(!a.duty || a.duty.k !== 'turm' || a.duty.b !== turm.id); }
  assert.equal(S.buildings.some(b => b.type === 'waffenkammer'), false);
});

test('Sägewerk: vier Bretter je Baum, schnelleres Sägen – am Bach mit Wasserrad', () => {
  const g = big(), S = g.S(), hut = S.buildings.find(b => b.type === 'holzfaeller');
  const got = count(g, 'produced');
  assert.ok(g.run(300, () => got.some(e => e[0] === 'bretter')) >= 0); assert.equal(got.find(e => e[0] === 'bretter')[1], g.BALANCE.boardsPerTree);
  const sawTime = () => { let t = 0, on = false; const r = g.run(600, () => { const s = S.agents.some(a => a.job === hut.id && a.plan[0] && a.plan[0].a === 'saw'); if (s) { on = true; t += 1 / 30; } return on && !s; }); assert.ok(r >= 0); return t; };
  const t0 = sawTime();
  up(g, hut); got.length = 0;
  assert.equal(g.Sim.ausbau.nearWater(hut), false); assert.equal(g.Sim.prop(hut, 'speed'), 1.4);
  const t1 = sawTime();
  assert.ok(t1 < t0 * 0.8 && t1 > t0 * 0.6, `Sägen ${t1.toFixed(2)} s statt ${t0.toFixed(2)} s`);
  got.length = 0;   // der Baum, der beim Umbau schon in Arbeit war, zählt noch nach altem Maß – der nächste nicht mehr
  assert.ok(g.run(600, () => got.filter(e => e[0] === 'bretter').length >= 2) >= 0); assert.equal(got.filter(e => e[0] === 'bretter')[1][1], 4, 'vier Bretter je Baum');
  assert.equal(g.Sim.maxStaff(hut), 4);
  // am Bach: Wasserrad
  const p = g.findSpot('holzfaeller', 40, 30), am = g.Sim.place('holzfaeller', p[0], p[1], 0, { free: true, instant: true });
  assert.equal(g.Sim.ausbau.nearWater(am), true, `Hütte bei ${p} steht am Bach`);
  am.lvl = 1; assert.equal(g.Sim.prop(am, 'speed'), 2);
});

test('Sennerei, Käsekeller, Sudhütte: großer Kessel, mehr und schnellere Reifeplätze, zweiter Sudkessel', () => {
  const g = big({ res: { taler: 5000, bretter: 5000, proviant: 9000, milch: 0, kaese: 0 }, cows: 0 }), S = g.S();
  const sen = S.buildings.find(b => b.type === 'sennerei'), kel = S.buildings.find(b => b.type === 'kaesekeller'), sud = S.buildings.find(b => b.type === 'sudhuette');
  const got = count(g, 'produced'), first = res => got.find(e => e[0] === res);
  S.keepKaese = 20; S.res.milch = 40;
  assert.ok(g.run(400, () => first('kaese')) >= 0); assert.equal(first('kaese')[1], 1);
  assert.ok(g.run(400, () => first('sirup')) >= 0); assert.equal(first('sirup')[1], 1);
  up(g, sen); up(g, sud); g.run(60); got.length = 0; S.res.milch = 40; for (const bu of S.bushes) bu.n = g.BALANCE.bushMax;
  const m0 = S.res.milch, h0 = g.Sim.stat('harvested.holunder');
  assert.ok(g.run(400, () => first('kaese')) >= 0); assert.equal(first('kaese')[1], 2, 'zwei Laibe je Arbeitsgang');
  assert.ok(m0 - S.res.milch >= 4, 'der große Kessel braucht auch doppelt so viel Milch');
  got.length = 0; for (const bu of S.bushes) bu.n = g.BALANCE.bushMax;
  assert.ok(g.run(400, () => got.filter(e => e[0] === 'sirup').length >= 2) >= 0); assert.equal(got.filter(e => e[0] === 'sirup')[1][1], 2, 'zwei Flaschen je Gang');
  assert.ok(g.Sim.stat('harvested.holunder') - h0 >= 4 && S.res.holunder >= 0);
  assert.equal(g.Sim.maxStaff(sen), 3); assert.equal(g.Sim.maxStaff(sud), 3);
  // Käsekeller: 8 → 14 Plätze, reift ein Viertel schneller
  S.keepKaese = 0; S.res.kaese = 40; g.Sim.setStaff(sen.id, 0); g.run(1);
  assert.equal(kel.slots.length, 8);
  const ripe = () => { kel.slots = []; g.run(0.1); const b0 = g.Sim.stat('produced.bergkaese'); return g.run(600, () => g.Sim.stat('produced.bergkaese') > b0); };
  const t0 = ripe();
  up(g, kel); g.run(1);
  assert.equal(kel.slots.length, 14, 'mehr Reifeplätze');
  const t1 = ripe();
  assert.ok(Math.abs(t1 - t0 / 1.25) < 2, `reift in ${t1.toFixed(0)} s statt ${t0.toFixed(0)} s`);
});

test('Fischerhütte mit Reusen und Jagdhaus: Grundertrag ohne Arbeit, mehr Wildbret je Stück', () => {
  const g = big({ cows: 0 }), S = g.S(), N = g.BALANCE.nahrung;
  const fi = g.put('fischer', 40, 30); g.Sim.setStaff(fi.id, 0);
  g.run(300); assert.equal(S.res.forelle, 0, 'ohne Fischer und ohne Reusen kein Fang');
  up(g, fi); assert.equal(g.Sim.staffOf(fi), 0);
  const stock0 = g.Sim.nahrung.reach(fi).fish, f1 = S.res.forelle;
  g.run(250);
  assert.equal(S.res.forelle - f1, 2, 'zwei Forellen in 250 s aus den Reusen'); assert.ok(g.Sim.stat('caught.reuse') >= 2);
  assert.ok(g.Sim.nahrung.reach(fi).fish <= stock0 - 1, 'die Reusen fischen aus demselben Bestand');
  g.Sim.nahrung.setFish(N.fishKeep); const f0 = S.res.forelle; g.run(250); assert.equal(S.res.forelle, f0, 'ein leerer Bach gibt nichts her');
  // Jagdhaus
  const ja = g.put('jagdhuette', -50, 30); up(g, ja);
  const got = count(g, 'produced');
  assert.ok(g.run(1200, () => got.some(e => e[0] === 'wildbret')) >= 0, 'Wildbret geliefert');
  assert.equal(got.find(e => e[0] === 'wildbret')[1], 3); assert.ok(3 > N.meat);
});

test('Almküche und Berggasthaus: mehr Vorrat und schnelleres Kochen; mehr Betten und Sitzplätze, zweiter Einbau', () => {
  const g = big({ res: { taler: 5000, bretter: 5000, proviant: 9000, ei: 200, milch: 200, mehl: 200, kaese: 50, sirup: 50 }, cows: 0 }), S = g.S(), H = g.BALANCE.hof, G = g.Sim.gaeste;
  const ku = g.put('kueche', 0, 40);
  for (const r of g.Sim.hof.recipes()) S.res[r.id] = H.dishStock;
  assert.equal(g.Sim.hof.wanted(ku), null, 'die einfache Küche kocht nicht über den Vorrat hinaus');
  up(g, ku);
  for (const r of g.Sim.hof.recipes()) S.res[r.id] = H.dishStock;
  assert.ok(g.Sim.hof.wanted(ku), 'die große Küche kocht weiter'); assert.equal(g.Sim.prop(ku, 'speed'), 1.5);
  for (const r of g.Sim.hof.recipes()) S.res[r.id] = 10;
  assert.equal(g.Sim.hof.wanted(ku), null);
  // Gasthaus
  const inn = g.put('wirtshaus', 14, 60);
  assert.ok(g.run(300, () => G.open(inn)) >= 0, 'ein Wirt ist da');
  const seats = () => { const pts = []; for (let i = 0; i < g.Sim.prop(inn, 'seats'); i++) { const s = G.seatOf(inn, i); pts.push(s); assert.equal(s.sit, 1); } return pts; };
  assert.equal(G.beds().cap, 4); assert.equal(seats().length, 8);
  assert.deepEqual(g.Sim.annexOptions(inn).map(o => o.type).sort(), ['kaesekeller', 'kueche']);
  assert.ok(g.Sim.addAnnex(inn.id, 'kueche')); assert.equal(g.Sim.addAnnex(inn.id, 'kaesekeller'), null, 'ein Platz im einfachen Gasthaus');
  up(g, inn);
  assert.equal(G.beds().cap, 7); assert.equal(seats().length, 12);
  assert.ok(g.Sim.addAnnex(inn.id, 'kaesekeller'), 'zweiter Einbau mit der Ausbaustufe');
  up(g, inn);
  assert.equal(G.beds().cap, 12); assert.equal(g.Sim.maxStaff(inn), 3);
  const pts = seats(); assert.equal(pts.length, 16);
  const r = g.Sim.rectOf('wirtshaus', inn.x, inn.z, inn.rot);
  for (const p of pts) assert.ok(p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1, 'alle Sitzplätze liegen im Grundriss');
  for (let i = 0; i < pts.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z) > 0.6, 'kein Platz doppelt');
});

test('Weide mit Unterstand, Heuschober, Dorfplatz, Bergkirche, Steinbrücke', () => {
  const g = big({ seasons: true, mode: 'endless', clock: 9 }), S = g.S();
  S.eagleT = 1e9; if (S.kampf) S.kampf.next = 1e9;
  // Weide: Tränke = mehr Milch, Unterstand = keine Panik
  const weide = S.buildings.find(b => b.type === 'weide');
  const idle = () => { for (const a of S.agents) if (!a.plan.length || a.plan[0].k !== 'wait' || a.plan[0].t < 100) a.plan = [g.Sim.X.wait(99999)]; };
  const milkIn = sec => { S.clock = 9; for (const c of S.cows) { c.milk = 0; c.state = 'graze'; c.hold = null; } for (let t = 0; t < sec; t += 1 / 30) { idle(); g.Sim.update(1 / 30); } return S.cows.reduce((s, c) => s + c.milk, 0); };
  const m0 = milkIn(25);
  up(g, weide); g.run(40);   // spätestens beim nächsten Weidegang kennt jede Kuh den Unterstand
  const m1 = milkIn(25);
  assert.ok(Math.abs(m1 / m0 - 1.15) < 0.02, `15 % mehr Milch (${(m1 / m0).toFixed(3)})`);
  const blitz = count(g, 'lightning'); S.clock = 10;
  for (const c of S.cows) c.milk = 1;
  g.Sim.setWeather('storm', 80); for (let t = 0; t < 60; t += 1 / 30) { idle(); g.Sim.update(1 / 30); }
  assert.ok(blitz.length >= 3, 'es hat geblitzt'); assert.ok(S.cows.every(c => c.state !== 'panic' && c.milk >= 1), 'unter dem Unterstand bleibt die Herde ruhig');
  g.Sim.setWeather('clear');
  // Heuschober: 60 → 100
  const cap0 = g.Sim.jahr.hay().cap, hs = g.put('heuschober', 0, 40);
  assert.equal(g.Sim.jahr.hay().cap, cap0 + 60); up(g, hs); assert.equal(g.Sim.jahr.hay().cap, cap0 + 100);
  // Bergkirche: der Glaube steigt über das, was die Kapelle gibt; Wetterglocke und Friedhof bleiben an der Kapelle
  const kap = S.buildings.find(b => b.type === 'kapelle');
  g.run(30); assert.ok(S.needs.faith <= 80.01);
  up(g, kap); g.run(40);
  assert.ok(S.needs.faith > 93, `Glaube ${S.needs.faith.toFixed(1)}`); assert.equal(kap.type, 'kapelle');
  assert.doesNotThrow(() => g.Sim.komfort.ringAll(true));
  // Dorfplatz mit Linde: mehr Sitzplätze, mehr Feierlaune
  const fs = g.put('feuerstelle', -20, 20), K = g.Sim.komfort, r = g.Sim.rectOf('feuerstelle', fs.x, fs.z, fs.rot);
  S.festBoost = 0; S.clock = 21.2; g.run(60); assert.ok(K.fireLit()); assert.ok(S.festBoost <= g.BALANCE.fireFest + 0.01 && S.festBoost > 5);
  up(g, fs); S.clock = 21.2; g.run(80);
  assert.ok(S.festBoost > g.BALANCE.fireFest + 5, `Feierlaune ${S.festBoost.toFixed(1)}`);
  const pts = []; for (let i = 0; i < 18; i++) pts.push(K.seatOf(fs, i));
  for (let i = 0; i < 18; i++) { assert.ok(pts[i][0] > r.x0 && pts[i][0] < r.x1 && pts[i][1] > r.z0 && pts[i][1] < r.z1, `Platz ${i} liegt auf dem Dorfplatz`); for (let j = 0; j < i; j++) assert.ok(Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) > 0.5, `Platz ${i} und ${j}`); }
  // Steinbrücke: hochwasserfest
  const b1 = g.Sim.place('bruecke', BRIDGE[0], BRIDGE[1], 0, { free: true, instant: true }); assert.ok(b1);
  up(g, b1);
  g.Sim.damage(b1.id, 1, 'flood'); assert.ok(g.Sim.getB(b1.id) && g.Sim.usable(b1), 'das Hochwasser reißt die Steinbrücke nicht fort');
  assert.ok(Math.abs(g.Sim.hpOf(b1) - 0.8) < 1e-9);
});

test('Einbau im Wohnhaus: ab der ersten Stufe, arbeitet wie ein eigenes Gebäude, zählt nicht zur Alm, drückt die Wohnlichkeit', () => {
  const g = big({ res: { taler: 5000, bretter: 5000, proviant: 9000, ei: 100, milch: 100, mehl: 100 }, cows: 0 }), S = g.S(), A = g.Sim.ausbau;
  const hut = S.buildings.find(b => b.type === 'wohnhuette'), alm = S.buildings.find(b => b.type === 'almhaus');
  assert.equal(g.Sim.annexOptions(hut).length, 0); assert.equal(g.Sim.addAnnex(hut.id, 'kueche'), null, 'die einfache Wohnhütte hat keinen Platz');
  assert.deepEqual(A.hosts('kueche').map(h => h.name).sort(), ['Altes Almhaus', 'Almhütte', 'Berggasthaus', 'Wohnhaus'].sort());
  assert.deepEqual(A.guests('wohnhuette', 0), []); assert.ok(A.guests('wohnhuette', 1).includes('kueche') && A.guests('wohnhuette', 1).includes('waffenkammer'));
  assert.match(A.perks('wohnhuette', 0).join(' · '), /Platz für einen Einbau.*nimmt auf: .*Almküche/);
  up(g, hut);
  assert.deepEqual(g.Sim.annexOptions(hut).map(o => o.type).sort(), ['kueche', 'waffenkammer'], 'Sennerei und Käsekeller bleiben Almhaus, Almhütte und Gasthaus vorbehalten');
  assert.equal(g.Sim.comfortOf(hut), 100);
  g.run(60); const h0 = S.needs.housing;
  const main0 = g.Sim.almen.count(alm.alm).main, free = g.Sim.canPlace('sudhuette', hut.x + 12, hut.z, 0).ok;
  const ku = g.Sim.addAnnex(hut.id, 'kueche'); assert.ok(ku && ku.host === hut.id);
  assert.equal(g.Sim.comfortOf(hut), 100, 'im Bau stört die Küche noch nicht');
  g.run(g.BUILDINGS.kueche.buildTime + 1);
  assert.equal(g.Sim.almen.count(alm.alm).main, main0, 'der Einbau zählt nicht gegen die 8 Hauptgebäude');
  assert.equal(g.Sim.canPlace('sudhuette', hut.x + 12, hut.z, 0).ok, free, 'und versperrt keinen Bauplatz');
  assert.equal(g.Sim.comfortOf(hut), 92, 'eine Küche im Haus: 8 Punkte weniger Wohnlichkeit');
  assert.equal(g.Sim.addAnnex(hut.id, 'waffenkammer'), null, 'nur ein Platz im Wohnhaus');
  assert.ok(g.run(120, () => !!ku.worker) >= 0, 'die Küche im Wohnhaus bekommt eine Köchin');
  assert.ok(g.run(900, () => g.Sim.stat('cooked') >= 1) >= 0, 'und es wird gekocht');
  assert.ok(S.agents.filter(a => a.home === hut.id).length >= 2, 'das Haus bleibt bewohnt');
  g.run(30); assert.ok(S.needs.housing < h0 - 0.5, `das Bedürfnis Unterkunft sinkt spürbar (${h0.toFixed(1)} → ${S.needs.housing.toFixed(1)})`);
  up(g, hut);
  const wk = g.Sim.addAnnex(hut.id, 'waffenkammer'); assert.ok(wk, 'das Große Wohnhaus hat zwei Plätze'); g.run(g.BUILDINGS.waffenkammer.buildTime + 1);
  assert.equal(g.Sim.comfortOf(hut), 88, 'ein Gewehrschrank stört nur halb so sehr'); assert.equal(g.Sim.kampf.hasArmory(), true);
  // Abriss des Einbaus: Platz und Ruhe kommen zurück, die Köchin ist frei
  const koch = g.Sim.getA(ku.worker);
  assert.equal(g.Sim.demolish(ku.id), true); assert.equal(g.Sim.comfortOf(hut), 96); assert.equal(koch.job, null);
  assert.equal(g.Sim.annexesOf(hut).length, 1);
  // Zerstörung des Hauses: Einbauten weg, Bewohner ohne Heim, niemand hängt an einer Stelle, die es nicht mehr gibt
  const ku2 = g.Sim.addAnnex(hut.id, 'kueche'); g.run(g.BUILDINGS.kueche.buildTime + 1); assert.ok(g.run(120, () => !!ku2.worker) >= 0);
  const res = S.agents.filter(a => a.home === hut.id);
  g.Sim.damage(hut.id, 1, 'test');
  for (const id of [hut.id, ku2.id, wk.id]) assert.equal(g.Sim.getB(id), undefined);
  assert.ok(res.every(a => a.home === null)); assert.ok(S.agents.every(a => !a.job || g.Sim.getB(a.job)), 'alle Stellen gibt es noch');
  assert.ok(S.buildings.every(b => !b.host || g.Sim.getB(b.host)), 'kein Einbau ohne Haus'); assert.equal(g.Sim.kampf.hasArmory(), false);
  g.run(30);
});

test('Einbauten der späteren Module werden angemeldet, sobald es sie gibt; fehlende Typen stören nicht', () => {
  const g = big(), S = g.S(), A = g.Sim.ausbau;
  const neu = t => { if (g.BUILDINGS[t] && !g.BUILDINGS[t].future) return false; g.BUILD_ORDER.push(t); return true; };
  if (neu('webstube')) g.BUILDINGS.webstube = { name: 'Webstube', size: [6, 5], h: 4, cost: { bretter: 9 }, buildTime: 5, worker: 'Weberin', look: 'knecht', desc: 'Test' };
  if (neu('brennerei')) g.BUILDINGS.brennerei = { name: 'Brennerei', size: [6, 5], h: 4, cost: { bretter: 9 }, buildTime: 5, desc: 'Test', levels: [{ name: 'Große Brennerei', cost: { bretter: 5 }, time: 5, speed: 1.2 }] };
  A.wire(); A.wire();   // mehrfach aufrufbar
  for (const h of ['wohnhuette', 'almhaus', 'almhuette']) assert.ok(g.BUILDINGS.webstube.annexOf.includes(h));
  assert.equal(new Set(g.BUILDINGS.webstube.annexOf).size, g.BUILDINGS.webstube.annexOf.length, 'kein Wirt doppelt');
  assert.ok(g.BUILDINGS.brennerei.annexOf.includes('wohnhuette') && g.BUILDINGS.brennerei.annexOf.includes('wirtshaus'));
  assert.ok(A.perks('brennerei', 0).length >= 1, 'neue Stufen erklären sich aus den Daten');
  for (const t of ['webstube', 'brennerei']) if (!S.unlocked.includes(t)) S.unlocked.push(t);
  const hut = S.buildings.find(b => b.type === 'wohnhuette'); hut.lvl = 2;
  const w = g.Sim.addAnnex(hut.id, 'webstube'), br = g.Sim.addAnnex(hut.id, 'brennerei'); assert.ok(w && br);
  w.prog = 1; br.prog = 1;
  assert.equal(g.Sim.comfortOf(hut), 100 - 8 * g.BUILDINGS.webstube.noise - 8 * g.BUILDINGS.brennerei.noise);
  assert.ok(g.Sim.comfortOf(hut) < 100);
  // beim Laden läuft die Zuordnung von selbst
  g.BUILDINGS.webstube.annexOf = g.BUILDINGS.webstube.annexOf.filter(h => h !== 'wohnhuette'); g.Sim.load(g.Sim.serialize()); assert.ok(g.BUILDINGS.webstube.annexOf.includes('wohnhuette'));
});

test('Ausbau der Betriebe: Speichern/Laden mitten im Umbau; alte Stände ohne die neuen Felder laden als Stufe 0', () => {
  const g = big(), S = g.S(), st = S.buildings.find(b => b.type === 'stall'), kel = S.buildings.find(b => b.type === 'kaesekeller');
  up(g, st); g.Sim.upgrade(st.id); g.Sim.upgrade(kel.id); g.run(3);
  g.Sim.load(g.Sim.serialize());
  const S2 = g.S(), st2 = S2.buildings.find(b => b.id === st.id), kel2 = S2.buildings.find(b => b.id === kel.id);
  assert.equal(st2.lvl, 1); assert.ok(st2.up > 0 && kel2.up > 0); assert.equal(g.Sim.prop(st2, 'cows'), 9);
  g.run(20); assert.equal(st2.lvl, 2); assert.equal(kel2.lvl, 1); assert.equal(g.Sim.prop(st2, 'cows'), 12); assert.equal(g.Sim.prop(kel2, 'slots'), 14);
  // alter Stand: keine Stufen, keine der neuen Felder
  const old = JSON.parse(g.Sim.serialize());
  for (const b of old.buildings) { delete b.lvl; delete b.up; delete b.trapT; }
  for (const c of old.cows) { delete c.pk; delete c.calm; }
  g.Sim.load(JSON.stringify(old));
  const S3 = g.S(), st3 = S3.buildings.find(b => b.type === 'stall');
  for (const b of S3.buildings) { assert.equal(b.lvl, undefined); assert.equal(g.Sim.prop(b, 'name'), g.BUILDINGS[b.type].name); }
  assert.equal(g.Sim.prop(st3, 'cows'), 6); assert.equal(g.Sim.staffOf(st3), 1); assert.equal(g.Sim.comfortOf(S3.buildings.find(b => b.type === 'wohnhuette')), 100);
  g.run(60);
  assert.ok(S3.cows.every(c => c.pk === 1));
});
