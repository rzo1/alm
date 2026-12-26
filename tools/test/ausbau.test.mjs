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
const big = extra => boot(Object.assign({}, ALM, { res: { taler: 5000, bretter: 5000, proviant: 9000, munition: 50, stein: 500 }, unlocked: ALL }, extra));   // Stein: Steinbrücke und gemauerter Turm kosten ihn, wo es ihn gibt (#9)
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

test('Kuhstall: 6 → 9 → 12 Plätze, Heuboden, zweiter Hirte von selbst, Stallsennerei und Hühnersteige', () => {
  const g = big({ seasons: true, mode: 'endless' }), S = g.S();
  const st = S.buildings.find(b => b.type === 'stall');
  while (g.Sim.buyCow(st.id));
  assert.equal(S.cows.filter(c => c.stall === st.id).length, 6); assert.match(g.Sim.cowBlock(st.id), /voll \(6 Kühe\).*baue ihn aus/);
  assert.equal(g.Sim.annexOptions(st).length, 0, 'im einfachen Stall kein Einbau');
  const hay0 = g.Sim.jahr.hay().cap;
  up(g, st);
  while (g.Sim.buyCow(st.id));
  assert.equal(S.cows.filter(c => c.stall === st.id).length, 9, 'drei Kühe mehr kaufbar');
  assert.equal(g.Sim.jahr.hay().cap, hay0); assert.equal(g.Sim.staffOf(st), 1);
  assert.deepEqual(g.Sim.annexOptions(st).map(o => o.type).filter(t => !/^versteck|^speicher/.test(t)).sort(), ['huehnerstall', 'kammer', 'sennerei'], 'Stufe 1: ein Platz für Stallsennerei, Hühnersteige oder Knechtkammer');
  const sen = g.Sim.addAnnex(st.id, 'sennerei'); assert.ok(sen); assert.equal(g.Sim.addAnnex(st.id, 'huehnerstall'), null); assert.match(g.Sim.annexBlock(st.id, 'huehnerstall'), /erst ausbauen/);
  up(g, st);
  while (g.Sim.buyCow(st.id));
  assert.equal(S.cows.filter(c => c.stall === st.id).length, 12); assert.match(g.Sim.cowBlock(st.id), /voll \(12 Kühe\) – baue einen weiteren/);
  assert.equal(g.Sim.jahr.hay().cap, hay0 + 20, 'Heuboden fasst 20 Heu');
  assert.equal(g.Sim.staffOf(st), 2); assert.equal(g.Sim.maxStaff(st), 3);
  g.put('wohnhuette', 40, 0); g.put('wohnhuette', 40, 10);
  assert.ok(g.run(400, () => g.Sim.crewOf(st).length === 2) >= 0, 'der zweite Hirte kommt ohne eigene Zuteilung');
  g.Sim.setStaff(st.id, 1); assert.equal(g.Sim.crewOf(st).length, 1, 'der Spieler kann ihn wieder abziehen');
  assert.ok(g.Sim.usable(sen)); assert.equal(g.Sim.nextLevel(sen), null, 'ein Einbau lässt sich nicht ausbauen');
  // Hühnersteige am Stall: zweiter Platz in Stufe 2; die Hennen laufen vor dem Stall, legen und gehen abends hinein
  const hs = g.Sim.addAnnex(st.id, 'huehnerstall'); assert.ok(hs, 'Stufe 2: zweiter Platz'); g.run(g.BUILDINGS.huehnerstall.buildTime + 1);
  assert.equal(g.Sim.prop(hs, 'hens'), g.BUILDINGS.huehnerstall.hens, 'im voll ausgebauten Stall hat die Steige die volle Größe');
  let n = 0; while (g.Sim.hof.buyHen(hs.id)) n++; assert.equal(n, g.BUILDINGS.huehnerstall.hens);
  S.clock = 9; g.run(200); assert.ok((hs.eggs || 0) + S.res.ei >= 1, 'die Hennen legen');
  const r = g.Sim.rectOf('stall', st.x, st.z, st.rot);
  assert.ok(S.hens.every(h => h.st === 'in' || !(h.x > r.x0 + 0.5 && h.x < r.x1 - 0.5 && h.z > r.z0 + 0.5 && h.z < r.z1 - 0.5)), 'keine Henne läuft durch den Stall');
  S.clock = 20.5; assert.ok(g.run(120, () => S.hens.every(h => h.st === 'in')) >= 0, 'abends sind alle in der Steige');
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
  assert.ok(g.run(400, () => got.filter(e => e[0] === 'kaese').length >= 2) >= 0); assert.equal(first('kaese')[1], 2, 'zwei Laibe je Arbeitsgang');   // zwei Gänge: Die Milch für den ersten kann sie schon vorher geholt haben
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
  for (const t of ['kaesekeller', 'kueche', 'sudhuette', 'lager_gaeste', 'jagdhuette']) assert.ok(g.Sim.annexOptions(inn).some(o => o.type === t), t);
  assert.ok(g.Sim.addAnnex(inn.id, 'kueche')); assert.equal(g.Sim.addAnnex(inn.id, 'kaesekeller'), null, 'ein Platz im einfachen Gasthaus');
  up(g, inn);
  assert.equal(G.beds().cap, 7); assert.equal(seats().length, 12);
  assert.ok(g.Sim.addAnnex(inn.id, 'kaesekeller'), 'zweiter Einbau mit der Ausbaustufe');
  up(g, inn);
  assert.equal(G.beds().cap, 12); assert.equal(g.Sim.maxStaff(inn), 3);
  const ml = g.Sim.addAnnex(inn.id, 'lager_gaeste'); assert.ok(ml, 'das Berghotel hat einen dritten Platz'); g.run(g.BUILDINGS.lager_gaeste.buildTime + 1);
  assert.equal(G.beds().cap, 12 + g.BUILDINGS.lager_gaeste.beds, 'Matratzenlager unterm Dach');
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
  assert.match(g.Sim.annexBlock(hut.id, 'kueche'), /erst ausbauen/); assert.match(g.Sim.annexBlock(hut.id, 'sennerei'), /lässt sich hier nicht einbauen/);
  assert.deepEqual(A.guests('wohnhuette', 0), []); assert.ok(A.guests('wohnhuette', 1).includes('kueche') && A.guests('wohnhuette', 1).includes('waffenkammer'));
  assert.match(A.perks('wohnhuette', 0).join(' · '), /Platz für einen Einbau.*nimmt auf: .*Almküche/);
  up(g, hut);
  assert.deepEqual(g.Sim.annexOptions(hut).map(o => o.type).sort(), ['huehnerstall', 'jagdhuette', 'kaesekeller', 'kueche', 'lager_gaeste', 'stall', 'sudhuette', 'waffenkammer'], 'alles Häusliche – die Sennerei (Molke, Dampf) gehört nicht ins Wohnhaus');
  const notes = A.annexNotes('kueche', hut).join(' · ');
  assert.match(notes, /ein Arbeitsplatz statt 2/); assert.match(notes, /kostet als Einbau etwas mehr/); assert.match(notes, /−8 Wohnlichkeit/); assert.match(notes, /zählt nicht als Gebäude der Alm/); assert.match(notes, /kein eigener Ausbau/);
  assert.match(A.annexNotes('kaesekeller', hut).join(' · '), /6 statt 8 Reifeplätze.*volle Größe im voll ausgebauten Haus/);
  assert.equal(g.Sim.comfortOf(hut), 100);
  g.run(60); const h0 = S.needs.housing;
  const main0 = g.Sim.almen.count(alm.alm).main, free = g.Sim.canPlace('sudhuette', hut.x + 12, hut.z, 0).ok;
  const br0 = S.res.bretter, ku = g.Sim.addAnnex(hut.id, 'kueche'); assert.ok(ku && ku.host === hut.id);
  assert.equal(br0 - S.res.bretter, Math.ceil(g.BUILDINGS.kueche.cost.bretter * 1.25), 'der Einbau kostet ein Viertel mehr'); assert.deepEqual(g.Sim.annexCost('kueche'), { bretter: 15 });
  assert.equal(g.Sim.maxStaff(ku), 1, 'als Einbau nur ein Arbeitsplatz');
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
  assert.equal(g.Sim.maxStaff(ku), 2, 'im voll ausgebauten Haus hat die Küche die volle Größe');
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

test('Einbauten und Stufen späterer Module greifen von selbst: vorgemerkte Typen werden angemeldet, sobald es sie gibt; fehlende stören nicht', () => {
  const g = big(), S = g.S(), A = g.Sim.ausbau;
  // die inzwischen eingegliederten Module: Räucherkammer, Brennerei, Webstube lassen sich auch ins Wohnhaus und (Selch, Brennkessel) in den Käsekeller einbauen
  for (const [t, hosts] of [['raeucherkammer', ['wohnhuette', 'kaesekeller', 'almhaus', 'wirtshaus']], ['brennerei', ['wohnhuette', 'kaesekeller', 'wirtshaus']], ['webstube', ['wohnhuette', 'almhaus']]])
    if (g.BUILDINGS[t] && !g.BUILDINGS[t].future) for (const h of hosts) assert.ok(g.BUILDINGS[t].annexOf.includes(h), `${t} in ${h}`);
  for (const t of ['saustall', 'tanzboden', 'schaeferei', 'unterstand']) if (g.BUILDINGS[t]) assert.ok(!g.BUILDINGS[t].annexOf, `${t} braucht Platz im Freien`);
  // ein Modul, das es noch nicht gibt: vorgemerkt (speicher) bzw. per into() selbst angemeldet – mit einer Stufe aus einer Zeile Daten
  assert.ok(!g.BUILDINGS.speicher || g.BUILDINGS.speicher.future || g.BUILDINGS.speicher.annexOf);
  if (!g.BUILDINGS.speicher || g.BUILDINGS.speicher.future) { g.BUILDINGS.speicher = { name: 'Speicher', size: [6, 5], h: 4, cost: { bretter: 9 }, buildTime: 5, desc: 'Test' }; g.BUILD_ORDER.push('speicher'); }
  g.BUILDINGS.testwerk = { name: 'Testwerk', size: [6, 5], h: 4, cost: { bretter: 9 }, buildTime: 5, worker: 'Werker', look: 'knecht', desc: 'Test', levels: [{ name: 'Großes Testwerk', cost: { bretter: 5 }, time: 5, speed: 1.2, maxWorkers: 2 }] }; g.BUILD_ORDER.push('testwerk');
  A.wire(); A.wire();   // mehrfach aufrufbar
  for (const h of ['wohnhuette', 'almhaus', 'heustadel', 'kaesekeller', 'kapelle']) assert.ok(g.BUILDINGS.speicher.annexOf.includes(h), h);
  assert.equal(new Set(g.BUILDINGS.speicher.annexOf).size, g.BUILDINGS.speicher.annexOf.length, 'kein Wirt doppelt');
  assert.ok(A.into('testwerk', ['wohnhuette', 'gibtsnicht'], { noise: 2, size: { maxWorkers: 1 } })); assert.deepEqual(g.BUILDINGS.testwerk.annexOf, ['wohnhuette']);
  assert.equal(A.into('gibtsnicht', ['wohnhuette']), false);
  assert.deepEqual(A.perks('testwerk', 0), ['arbeitet 20 % schneller', 'bis zu 2 Arbeitskräfte'], 'neue Stufen erklären sich aus den Daten');
  for (const t of ['speicher', 'testwerk']) if (!S.unlocked.includes(t)) S.unlocked.push(t);
  const hut = S.buildings.find(b => b.type === 'wohnhuette'); hut.lvl = 2;
  const w = g.Sim.addAnnex(hut.id, 'speicher'), tw = g.Sim.addAnnex(hut.id, 'testwerk'); assert.ok(w && tw);
  w.prog = 1; tw.prog = 1;
  assert.equal(g.Sim.comfortOf(hut), 100 - 8 * 0.25 - 8 * 2);
  const own = g.put('testwerk', 0, 40); assert.ok(g.Sim.upgrade(own.id)); g.run(6); assert.equal(g.Sim.maxStaff(own), 2); assert.equal(g.Sim.prop(own, 'speed'), 1.2);
  // beim Laden läuft die Zuordnung von selbst
  g.BUILDINGS.speicher.annexOf = g.BUILDINGS.speicher.annexOf.filter(h => h !== 'wohnhuette'); g.Sim.load(g.Sim.serialize()); assert.ok(g.BUILDINGS.speicher.annexOf.includes('wohnhuette'));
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

// ---------------------------------------------------------------------------------------------------------------------
// Einbauten großzügig: Tabelle Wirt × Betrieb und eine ganze Wirtschaft auf einer einzigen Alm
// ---------------------------------------------------------------------------------------------------------------------
test('Einbauten: Tabelle Wirt × Betrieb – alles laut Daten Erlaubte lässt sich einbauen, arbeitet und zählt nicht zur Alm; anderes wird mit Grund abgelehnt', () => {
  const g0 = big(), A0 = g0.Sim.ausbau, real = t => g0.BUILDINGS[t] && !g0.BUILDINGS[t].future && g0.BUILDINGS[t].size;
  const hosts = Object.keys(g0.BUILDINGS).filter(t => real(t) && A0.slotLevel(t) >= 0), all = g0.BUILD_ORDER.filter(t => real(t) && g0.BUILDINGS[t].cost);
  for (const h of ['almhaus', 'almhuette', 'wirtshaus', 'wohnhuette', 'stall', 'heustadel', 'heuschober', 'kaesekeller', 'holzfaeller', 'wachturm', 'kapelle']) assert.ok(hosts.includes(h), `${h} nimmt Einbauten auf`);
  for (const t of ['sennerei', 'kaesekeller', 'kueche', 'waffenkammer', 'sudhuette', 'huehnerstall', 'lager_gaeste', 'jagdhuette', 'kammer', 'stall']) assert.ok(A0.hosts(t).length >= 2, `${t} ist einbaubar (${A0.hosts(t).map(h => h.name).join(', ')})`);
  for (const t of ['weide', 'feuerstelle', 'palisade', 'tor', 'bruecke', 'wachturm', 'fischer', 'saustall', 'tanzboden']) if (real(t)) assert.ok(!g0.BUILDINGS[t].annexOf, `${t} bleibt ein eigenes Gebäude`);
  // Plätze wachsen mit der Stufe
  const slots = t => [g0.BUILDINGS[t].annexSlots || 0].concat((g0.BUILDINGS[t].levels || []).map((l, i) => { for (let k = i; k >= 0; k--) if (g0.BUILDINGS[t].levels[k].annexSlots !== undefined) return g0.BUILDINGS[t].levels[k].annexSlots; return g0.BUILDINGS[t].annexSlots || 0; }));
  assert.deepEqual(slots('wohnhuette'), [0, 1, 2]); assert.deepEqual(slots('almhaus'), [1, 2, 3]); assert.deepEqual(slots('wirtshaus'), [1, 2, 3]); assert.deepEqual(slots('stall'), [0, 1, 2]);
  assert.deepEqual(slots('sennerei'), [1, 1]); assert.deepEqual(slots('almhuette'), [1, 2]); assert.deepEqual(slots('kaesekeller'), [1, 2]); assert.deepEqual(slots('heuschober'), [1, 2]); assert.deepEqual(slots('holzfaeller'), [0, 1]);
  let ok = 0, no = 0;
  for (const H of hosts.concat(['weide', 'sudhuette', 'bruecke'])) {
    const g = big({ cows: 0, res: { taler: 9000, bretter: 9000, proviant: 9000, kaese: 0, munition: 20 } }), S = g.S(), alm = S.buildings.find(b => b.type === 'almhaus');
    let b = S.buildings.find(q => q.type === H && !q.host);
    if (!b) b = H === 'bruecke' ? g.Sim.place('bruecke', BRIDGE[0], BRIDGE[1], 0, { free: true, instant: true }) : g.put(H, 0, 40);
    if ((g.BUILDINGS[H].levels || []).length) b.lvl = g.BUILDINGS[H].levels.length;   // voll ausgebaut: alle Plätze, auch der Stallteil geht
    for (const q of S.buildings) if (g.BUILDINGS[q.type].worker) g.Sim.setStaff(q.id, 0);   // alle Leute sind frei für die Einbauten
    for (const t of all) if (!S.unlocked.includes(t)) S.unlocked.push(t);
    for (const T of all) {
      for (const q of g.Sim.annexesOf(b)) g.Sim.demolish(q.id);
      const allowed = (g.BUILDINGS[T].annexOf || []).includes(H), main0 = g.Sim.almen.count(alm.alm).main, n0 = S.buildings.filter(q => !q.host).length, res0 = S.res.bretter;
      const a = g.Sim.addAnnex(b.id, T);
      if (!allowed) { no++; assert.equal(a, null, `${T} in ${H} ist nicht vorgesehen`); assert.ok(g.Sim.annexBlock(b.id, T).length > 5, 'mit Grund'); assert.equal(S.res.bretter, res0); continue; }
      ok++;
      assert.ok(a && a.host === b.id, `${T} lässt sich in ${H} einbauen: ${g.Sim.annexBlock(b.id, T)}`);
      assert.equal(res0 - S.res.bretter, g.Sim.annexCost(T).bretter || 0);
      assert.ok(g.Sim.ausbau.annexNotes(T, b).length >= 1);
      g.run(g.BUILDINGS[T].buildTime + 0.5);
      assert.ok(g.Sim.usable(a), `${T} in ${H} ist fertig und benutzbar`);
      assert.equal(g.Sim.almen.count(alm.alm).main, main0, `${T} in ${H} zählt nicht gegen die Alm-Grenze`); assert.equal(S.buildings.filter(q => !q.host).length, n0);
      assert.deepEqual(g.Sim.doorOf(a), g.Sim.doorOf(b)); assert.equal(g.Sim.nextLevel(a), null);
      // (Betriebe, die ohne Zuteilung ruhen – der Vorratsspeicher dörrt erst, wenn der Spieler jemanden einteilt –, sind ausgenommen)
      if (g.BUILDINGS[T].worker && g.Sim.staffOf(a) > 0) assert.ok(g.run(120, () => !!a.worker) >= 0, `${T} in ${H} bekommt eine Arbeitskraft`);
      if (T === 'kaesekeller') { S.res.kaese = 20; g.run(1); assert.equal(a.slots.length, g.Sim.prop(a, 'slots')); assert.ok(a.slots.length >= 6); S.res.kaese = 0; }
      if (T === 'waffenkammer') assert.equal(g.Sim.kampf.hasArmory(), true);
      if (T === 'huehnerstall') { assert.ok(g.Sim.hof.buyHen(a.id)); g.run(5); }
      if (T === 'lager_gaeste') assert.ok(g.Sim.prop(a, 'beds') >= 4);
      if (T === 'kammer') assert.ok(g.Sim.housing().free.includes(a) || S.agents.some(q => q.home === a.id), 'die Kammer ist Wohnraum');
      if (T === 'stall') assert.ok(g.Sim.prop(a, 'cows') === 3);
      g.run(5);
    }
    // geht das Wirtsgebäude verloren, sind Einbau und Leute sauber frei
    if (g.Sim.annexesOf(b).length && !g.BUILDINGS[H].fixed) { g.Sim.damage(b.id, 99, 'test'); assert.ok(S.buildings.every(q => !q.host || g.Sim.getB(q.host))); assert.ok(S.agents.every(q => !q.job || g.Sim.getB(q.job))); g.run(3); }
  }
  assert.ok(ok >= 35, `${ok} erlaubte Paarungen geprüft`); assert.ok(no >= 100, `${no} abgelehnte Paarungen geprüft`);
});

test('Einbauten sind etwas kleiner: der Keller im Almhaus fasst sechs Laibe, im voll ausgebauten Almhof acht; ein Einbau teilt das Schicksal des Hauses', () => {
  const g = big({ buildings: ALM.buildings.filter(b => !['sennerei', 'kaesekeller'].includes(b.type)), cows: 0, res: { taler: 5000, bretter: 5000, proviant: 9000, kaese: 40 } }), S = g.S();
  const alm = S.buildings.find(b => b.type === 'almhaus'), kel = g.Sim.addAnnex(alm.id, 'kaesekeller'); g.run(g.BUILDINGS.kaesekeller.buildTime + 1);
  assert.equal(g.Sim.prop(kel, 'slots'), 6); assert.equal(kel.slots.length, 6);
  up(g, alm); assert.equal(g.Sim.prop(kel, 'slots'), 6, 'noch nicht voll ausgebaut');
  up(g, alm); g.run(1); assert.equal(g.Sim.prop(kel, 'slots'), 8); assert.equal(kel.slots.length, 8, 'im Stattlichen Almhof hat der Keller die volle Größe');
  const sen = g.Sim.addAnnex(alm.id, 'sennerei'); g.run(g.BUILDINGS.sennerei.buildTime + 1); assert.equal(g.Sim.maxStaff(sen), g.BUILDINGS.sennerei.maxWorkers);
  // Brand/Überfall am Haus: der Betrieb im Haus steht mit still
  g.Sim.damage(alm.id, 0.6, 'fire'); assert.equal(g.Sim.usable(kel), false); assert.equal(g.Sim.usable(sen), false);
  g.Sim.repair(alm.id); assert.equal(g.Sim.usable(kel), true);
});

test('Volle Alm: Käse, Holz, Sirup, Nahrung, Gäste und Wehr der Kampagne I passen mit Ausbauten und Einbauten auf eine einzige Alm (8 Hauptgebäude)', () => {
  const g = boot({ clock: 7, weather: 'clear', res: { taler: 9000, bretter: 9000, proviant: 9000, mehl: 300, munition: 40, gewehr: 4 }, unlocked: ALL, ration: 1, knechte: 4,
    buildings: [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 }, { type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'wohnhuette', x: -22, z: -22, rot: 0 }],
    agents: ALM.agents });
  const S = g.S(), alm = S.buildings.find(b => b.type === 'almhaus'), LIMIT = g.BALANCE.alm.main, main = () => g.Sim.almen.count(alm.alm).main;
  const spot = (type, cx, cz) => { for (let r = 0; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (g.Sim.canPlace(type, x, z, 0).ok) return [x, z]; } return null; };
  const build = (type, cx, cz) => { const p = spot(type, cx, cz); assert.ok(p, `Bauplatz für ${type}`); const b = g.Sim.place(type, p[0], p[1], 0); assert.ok(b, type); return b; };
  // die übrigen sechs Hauptgebäude – dann ist die Alm voll
  const stall = build('stall', 28, -8), holz = build('holzfaeller', -42, -4), turm = build('wachturm', 6, 22), fisch = build('fischer', 36, 12), inn = build('wirtshaus', -30, 40), kel = build('kaesekeller', 2, -32), platz = build('feuerstelle', 8, 6);
  const weide = build('weide', 30, -26);
  assert.equal(main(), LIMIT, `${LIMIT} Hauptgebäude stehen`);
  assert.equal(spot('sennerei', 13, 1), null, 'für ein weiteres Hauptgebäude ist auf der Alm kein Platz mehr');
  assert.ok(g.run(1500, () => [stall, holz, turm, fisch, inn, kel, platz, weide].every(b => b.prog >= 1)) >= 0, 'alles gebaut');
  // ausbauen statt neu bauen
  const huts = S.buildings.filter(b => b.type === 'wohnhuette');
  for (const b of [alm, alm, huts[0], huts[0], huts[1], huts[1], stall, stall, holz, turm, kel]) { assert.ok(g.Sim.upgrade(b.id), `Ausbau ${b.type}`); g.run(g.Sim.nextLevel(b).time + 1); }
  const add = (h, t) => { const a = g.Sim.addAnnex(h.id, t); assert.ok(a, `${t} in ${g.Sim.prop(h, 'name')}: ${g.Sim.annexBlock(h.id, t)}`); return a; };
  const sud = add(alm, 'sudhuette'), ku = add(alm, 'kueche'), jagd = add(alm, 'jagdhuette'), sen = add(stall, 'sennerei'), hen = add(stall, 'huehnerstall'), wk = add(huts[0], 'waffenkammer'), ml = add(inn, 'lager_gaeste');
  add(turm, 'waffenkammer');
  assert.equal(main(), LIMIT, 'Ausbauten und Einbauten kosten keinen Platz');
  g.run(30);
  for (let i = 0; i < 9; i++) assert.ok(g.Sim.buyCow(stall.id), 'neun Kühe im ausgebauten Stall'); for (let i = 0; i < 4; i++) g.Sim.hof.buyHen(hen.id);
  assert.ok(g.Sim.housing().cap >= 16, `Betten: ${g.Sim.housing().cap}`);
  const need = ['produced.bretter', 'produced.milch', 'produced.kaese', 'produced.bergkaese', 'produced.sirup', 'produced.forelle', 'produced.wildbret', 'produced.ei', 'cooked'];
  const left = () => need.filter(k => g.Sim.stat(k) < 1);
  let t = 0; for (; t < 6000 && left().length; t += 30) { g.run(30); if (S.clock > 19 || S.clock < 6) S.clock = 7; S.res.proviant = 9000; }
  assert.deepEqual(left(), [], `nach ${t} s läuft die ganze Wirtschaft – offen: ${left().join(', ')}`);
  assert.ok(g.Sim.kampf.hasArmory() && g.Sim.kampf.towerManned(), 'Wehr: Waffenkammer und besetzter Turm');
  assert.ok(g.Sim.gaeste.open(inn) && g.Sim.gaeste.beds().cap >= 8, 'Gasthaus mit Wirt und Matratzenlager');
  for (const a of [sud, ku, sen, hen, jagd, wk, ml]) assert.ok(g.Sim.usable(a));
  assert.equal(g.Sim.prop(kel, 'slots'), 14, 'der eigene Käsekeller ist ausgebaut');
  assert.ok(S.sat > 45, `die Leute sind zufrieden (${S.sat.toFixed(0)} %)`);
  assert.equal(main(), LIMIT);
});

// ---------------------------------------------------------------------------------------------------------------------
// Wohnen und Wirtschaften unter einem Dach: Knechtkammer (nur als Einbau) und Stallteil im Wohnhaus / Almhof
// ---------------------------------------------------------------------------------------------------------------------
test('Knechtkammer: nur als Einbau, schafft Wohnplätze im Stall, der Hirte zieht ein, Zuzug füllt auf; weniger wohnlich, zählt nicht zur Alm', () => {
  const g = boot(Object.assign({}, ALM, { res: { taler: 500, bretter: 500, proviant: 5000 }, unlocked: ['wohnhuette', 'stall'] })), S = g.S(), D = g.BUILDINGS.kammer;
  const stall = S.buildings.find(b => b.type === 'stall'), alm = S.buildings.find(b => b.type === 'almhaus'), hut = S.buildings.find(b => b.type === 'wohnhuette');
  assert.ok(D.annexOnly && g.BUILD_ORDER.includes('kammer')); assert.equal(g.Sim.place('kammer', 0, 40, 0, { free: true, instant: true }), null, 'kein eigenes Gebäude');
  assert.ok(!S.unlocked.includes('kammer') && g.Sim.X.isUnlocked('kammer'), 'die Kammer kommt mit der Wohnhütte');
  assert.match(g.Sim.annexBlock(stall.id, 'kammer'), /erst ausbauen/, 'im einfachen Stall ist kein Platz');
  for (const h of ['stall', 'heustadel', 'heuschober', 'sennerei', 'holzfaeller', 'wirtshaus']) assert.ok(D.annexOf.includes(h), h); assert.ok(!D.annexOf.includes('kaesekeller'));
  up(g, stall);
  const hirte = g.Sim.getA(stall.worker); assert.ok(hirte && hirte.home !== null && g.Sim.getB(hirte.home).type === 'wohnhuette');
  const cap0 = g.Sim.housing().cap, main0 = g.Sim.almen.count(alm.alm).main, b0 = S.res.bretter;
  assert.match(g.Sim.ausbau.annexNotes('kammer', stall).join(' · '), /2 Betten, Wohnlichkeit 55.*kein Arbeitsweg.*50 % Brennholz.*12 s frühere Warnung/);
  const k = g.Sim.addAnnex(stall.id, 'kammer'); assert.ok(k); assert.equal(b0 - S.res.bretter, D.cost.bretter);
  assert.equal(g.Sim.housing().cap, cap0, 'erst die fertige Kammer zählt');
  g.run(D.buildTime + 0.5);
  assert.equal(g.Sim.housing().cap, cap0 + 2); assert.equal(g.Sim.almen.count(alm.alm).main, main0, 'zählt nicht gegen die Alm-Grenze');
  assert.equal(hirte.home, k.id, 'der Hirte wohnt, wo er arbeitet');
  assert.equal(g.Sim.comfortOf(k), 55); assert.ok(g.Sim.comfortOf(k) < g.Sim.comfortOf(hut), 'Stallgeruch: weniger wohnlich als die Wohnhütte');
  assert.ok(g.run(300, () => S.agents.filter(a => a.home === k.id && !a.arriving).length === 2) >= 0, 'ein Zuzügler füllt das zweite Bett');
  assert.equal(S.agents.filter(a => a.home === k.id).length, 2, 'nie mehr Leute als Betten');
  // nachts schläft er am Stall – und wer dort schläft, schreckt bei Gefahr früher hoch
  assert.equal(g.Sim.ausbau.nightWarn(), 0, 'am Tag keine Zusatzwarnung');
  S.clock = 22.5; assert.ok(g.run(200, () => hirte.asleep) >= 0);
  const d = g.Sim.doorOf(stall); assert.ok(Math.hypot(hirte.x - d[0], hirte.z - d[1]) < 2, 'Schlafplatz ist der Eingang des Stalls');
  assert.equal(g.Sim.ausbau.nightWarn(), 12);
  // Speichern/Laden
  g.Sim.load(g.Sim.serialize());
  const S2 = g.S(), k2 = S2.buildings.find(b => b.id === k.id), st2 = S2.buildings.find(b => b.id === stall.id);
  assert.equal(k2.host, st2.id); assert.equal(S2.agents.filter(a => a.home === k2.id).length, 2); assert.equal(g.Sim.housing().cap, cap0 + 2);
  // Brand/Zerstörung des Stalls: die Kammer geht mit, die Bewohner sind obdachlos und suchen sich ein freies Bett
  const res = S2.agents.filter(a => a.home === k2.id), extra = g.put('wohnhuette', -20, 30);
  g.Sim.damage(st2.id, 99, 'fire');
  assert.equal(g.Sim.getB(k2.id), undefined); assert.ok(res.every(a => a.home === null), 'obdachlos');
  g.run(2); assert.ok(res.every(a => a.home === extra.id), 'sie ziehen ins nächste freie Bett');
  assert.equal(g.Sim.ausbau.nightWarn(), 0);
});

test('Knechtkammer: kein Arbeitsweg – der Hirte ist morgens früher bei der Herde; im Winter wärmt das Vieh (halbes Brennholz)', () => {
  const firstMilking = withRoom => {
    const g = boot({ clock: 12, weather: 'clear', res: { taler: 500, bretter: 500, proviant: 5000 }, unlocked: ['wohnhuette', 'stall', 'weide'], ration: 1, knechte: 1,
      buildings: [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'wohnhuette', x: -30, z: -30, rot: 0 }], agents: [] }), S = g.S();
    const stall = g.put('stall', 40, -10); g.put('weide', 44, -28); stall.lvl = 1;
    assert.ok(g.run(100, () => !!stall.worker) >= 0);
    const a = g.Sim.getA(stall.worker);
    if (withRoom) { g.Sim.addAnnex(stall.id, 'kammer'); g.run(8); assert.equal(g.Sim.getB(a.home).type, 'kammer'); }
    for (let i = 0; i < 3; i++) g.Sim.buyCow(stall.id);
    assert.ok(g.run(600, () => S.cows.every(c => c.state === 'graze')) >= 0);
    S.clock = 22; assert.ok(g.run(400, () => a.asleep) >= 0, 'er schläft');
    S.clock = g.Sim.nightTo() + 0.01;
    const t = g.run(900, () => { for (const c of S.cows) c.milk = 2; return /^Melkt/.test(a.status); }); assert.ok(t >= 0, a.status);
    return { t, g, stall, a };
  };
  const far = firstMilking(false), near = firstMilking(true);
  // seit die Kühe durchs Gatter auf die Weide gehen, wartet der Hirte morgens ohnehin kurz auf die Herde – der Vorsprung der Kammer ist kleiner
  assert.ok(near.t <= far.t - 2, `mit Kammer im Stall melkt er nach ${near.t.toFixed(0)} s, vom Dorf aus erst nach ${far.t.toFixed(0)} s`);
  // Heizen: zwei Heizrunden – das Wohnhaus braucht je ein Brett, die Kammer im Stall nur ein halbes
  const burn = r => { const S = r.g.S(); S.season = 'winter'; S.res.bretter = 100; const b0 = r.g.Sim.stat('burned.bretter'); for (let i = 0; i < 2; i++) { S.heatT = 0; r.g.Sim.update(1 / 30); } return r.g.Sim.stat('burned.bretter') - b0; };
  const homes = (r, kammer) => r.g.S().buildings.filter(b => (b.type === 'kammer') === kammer && r.g.Sim.prop(b, 'housing') && r.g.S().agents.some(q => q.home === b.id && !q.arriving)).length;
  assert.equal(homes(far, true), 0); assert.equal(homes(near, true), 1);
  assert.equal(burn(far), 2 * homes(far, false), 'jedes bewohnte Haus: zwei Bretter in zwei Runden');
  assert.equal(burn(near), 2 * homes(near, false) + 1, 'die Kammer im Stall: nur eines in zwei Runden');
  assert.equal(near.g.S().warm, 1);
});

test('Einhof: Stallteil im Großen Wohnhaus und im Stattlichen Almhof – drei Kühe, Hirte, Glocke und Abendtrieb wie im Kuhstall', () => {
  const g = big({ cows: 0, buildings: ALM.buildings.filter(b => !['stall', 'sennerei', 'kaesekeller'].includes(b.type)), res: { taler: 5000, bretter: 5000, proviant: 9000, kaese: 0 } }), S = g.S();
  const hut = S.buildings.find(b => b.type === 'wohnhuette'), alm = S.buildings.find(b => b.type === 'almhaus');
  assert.deepEqual(g.Sim.ausbau.hosts('stall').map(h => h.name).sort(), ['Großes Wohnhaus', 'Stattlicher Almhof']);
  up(g, hut); assert.match(g.Sim.annexBlock(hut.id, 'stall'), /Erst im ausgebauten Haus \(Großes Wohnhaus\)/); assert.equal(g.Sim.addAnnex(hut.id, 'stall'), null);
  up(g, hut);
  const main0 = g.Sim.almen.count(alm.alm).main, st = g.Sim.addAnnex(hut.id, 'stall'); assert.ok(st && st.host === hut.id && st.shelter === false && st.milk === 0);
  g.run(g.BUILDINGS.stall.buildTime + 1);
  assert.equal(g.Sim.almen.count(alm.alm).main, main0); assert.equal(g.Sim.prop(st, 'cows'), 3, 'bleibt auch im voll ausgebauten Haus klein'); assert.equal(g.Sim.maxStaff(st), 1);
  assert.equal(g.Sim.comfortOf(hut), 100 - 8 * 1.5, 'Vieh im Haus kostet Wohnlichkeit');
  let n = 0; while (g.Sim.buyCow(st.id)) n++; assert.equal(n, 3); assert.match(g.Sim.cowBlock(st.id), /voll \(3 Kühe\)/);
  assert.ok(g.run(120, () => !!st.worker) >= 0, 'ein Hirte übernimmt den Stallteil');
  assert.ok(g.run(900, () => g.Sim.stat('produced.milch') >= 2) >= 0, 'es wird gemolken');
  // Glocke: alle in den Stallteil, wieder hinaus; Abendtrieb
  g.Sim.setShelter(st.id, true); assert.ok(g.run(300, () => S.cows.every(c => c.state === 'inStall')) >= 0, 'Glocke: die Kühe stehen im Stallteil');
  const d = g.Sim.doorOf(hut); assert.ok(S.cows.every(c => Math.hypot(c.x - d[0], c.z - d[1]) < 3), 'am Eingang des Hauses');
  g.Sim.setShelter(st.id, false); assert.ok(g.run(300, () => S.cows.every(c => c.state === 'graze')) >= 0, 'und wieder auf der Weide');
  S.clock = 20.9; assert.ok(g.run(400, () => S.cows.every(c => c.state === 'inStall')) >= 0, 'Abendtrieb: zur Nacht stehen sie im Stall');
  S.clock = 8; assert.ok(g.run(400, () => S.cows.every(c => c.state === 'graze')) >= 0, 'morgens geht es wieder hinaus');
  // Almhof als Einhof: Stall, Sennerei und Käsekeller unter einem Dach – Milch → Käse → Bergkäse
  up(g, alm); up(g, alm);
  const st2 = g.Sim.addAnnex(alm.id, 'stall'), sen = g.Sim.addAnnex(alm.id, 'sennerei'), kel = g.Sim.addAnnex(alm.id, 'kaesekeller'); assert.ok(st2 && sen && kel, 'drei Plätze im Stattlichen Almhof');
  g.run(12); for (let i = 0; i < 3; i++) assert.ok(g.Sim.buyCow(st2.id));
  let t = 0; for (; t < 5000 && g.Sim.stat('produced.bergkaese') < 1; t += 20) { g.run(20); if (S.clock > 19 || S.clock < 6) S.clock = 7; }
  assert.ok(g.Sim.stat('produced.bergkaese') >= 1, 'der Einhof macht Bergkäse');
  // Abriss des Stallteils: die Kühe wechseln in den anderen Stall oder sind herrenlos gemeldet – niemand hängt in der Luft
  assert.equal(g.Sim.demolish(st.id), true); g.run(2);
  assert.ok(S.cows.every(c => !c.stall || g.Sim.getB(c.stall)), 'keine Kuh hängt an einem Stall, den es nicht mehr gibt'); assert.equal(g.Sim.comfortOf(hut), 100);
  g.Sim.load(g.Sim.serialize()); g.run(30);
});

test('Beschreibung: nennt der Text des Grundgebäudes eine Größe, haben Ausbaustufe und kleiner Einbau einen eigenen (#20)', () => {
  const g = boot(), Z = /\b(zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|zwölf|\d+)\b/i;
  const REZEPT = ['sennerei'];   // „aus zwei Kannen Milch ein Laib Käse“ gilt in jeder Stufe
  const text = (type, lvl, host) => g.Sim.prop({ type, lvl, host }, 'desc');
  for (const t of Object.keys(g.BUILDINGS)) {
    const d = g.BUILDINGS[t]; if (!Z.test(d.desc || '') || REZEPT.includes(t)) continue;
    (d.levels || []).forEach((l, i) => assert.doesNotMatch(text(t, i + 1), Z, `${t}, Stufe ${l.name}: feste Zahl des Grundgebäudes`));
    if (d.annex) assert.ok(d.annex.desc && !Z.test(d.annex.desc), `${t} als Einbau: feste Zahl des eigenen Gebäudes`);
  }
  // Berggasthaus bis zum Berghotel: „Vier Betten“ steht nur am einfachen Haus
  assert.equal(g.BUILDINGS.wirtshaus.beds, 4); assert.match(text('wirtshaus', 0), /Vier Betten/);
  for (const l of [1, 2]) { assert.doesNotMatch(text('wirtshaus', l), /Vier Betten/); assert.match(text('wirtshaus', l), /Mehr Betten/); }
  assert.doesNotMatch(text('bruecke', 1), /Holzsteg/, 'die Steinbrücke ist kein Holzsteg');
  // Einbau: klein, bis das Haus voll ausgebaut ist – dann volle Größe und der gewöhnliche Text; die Stichpunkte bleiben ohne Beschreibung
  const h = rich({ unlocked: ['wirtshaus', 'lager_gaeste'] }), W = h.put('wirtshaus', 14, 34), L = h.Sim.addAnnex(W.id, 'lager_gaeste');
  assert.equal(h.Sim.prop(L, 'beds'), 4); assert.doesNotMatch(h.Sim.prop(L, 'desc'), Z);
  assert.ok(!h.Sim.ausbau.annexNotes('lager_gaeste', W).some(t => /Schlafplätze/.test(t)));
  W.lvl = 2; assert.equal(h.Sim.prop(L, 'beds'), 6); assert.match(h.Sim.prop(L, 'desc'), /^Sechs /);
});
