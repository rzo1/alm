// Kampfmodul: Wehrleute, Waffenkammer, Wachturm, Wölfe, Viehdiebe, Söldner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';
const holzer = a => a.g === 'f' ? 'Holzfällerin' : 'Holzknecht';   // Berufsbezeichnung je nach Person

const start = extra => Object.assign({}, ALM, extra);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const knechte = g => g.S().agents.filter(a => a.base === 'knecht');
// Alle Kühe in den Stall bringen (tagsüber), danach die Uhr stellen
function shelterAll(g) {
  const stall = g.S().buildings.find(b => b.type === 'stall');
  g.Sim.setShelter(stall.id, true);
  assert.ok(g.run(200, () => g.Sim.cowsSheltered()) >= 0, 'Kühe sind im Stall');
}
function fireplace(g, x, z, lit) {
  g.BUILDINGS.feuerstelle ||= { name: 'Feuerstelle', size: [3, 3], h: 2, cost: { bretter: 2 }, buildTime: 3, open: true, desc: 'Test' };
  const b = g.put('feuerstelle', x, z); b.lit = lit;
  if (g.Sim.komfort) g.Sim.komfort.setFire(b.id, lit);   // mit dem echten Modul entscheidet der Schalter, ob nachts gebrannt wird
  return b;
}

test('Daten: Waren, Preise und Gebäude sind angelegt', () => {
  const g = boot(ALM);
  for (const k of ['gewehr', 'munition']) { assert.ok(g.RES[k]); assert.ok(g.RES_ORDER.includes(k)); assert.ok(g.BALANCE.buy[k] > 0); assert.equal(g.S().res[k], 0); }
  for (const t of ['waffenkammer', 'wachturm']) { const d = g.BUILDINGS[t]; assert.ok(d.desc && d.cost && d.size && d.buildTime && !d.future, t); assert.ok(g.BUILD_ORDER.includes(t)); }
  assert.deepEqual(g.S().foes, []); assert.equal(g.Sim.kampf.threat(), false);
  g.Sim.spawnTrader(); assert.ok(g.run(300, () => g.S().flags.traderArrived) >= 0);
  assert.equal(g.Sim.buy('gewehr', 2), 2); assert.equal(g.Sim.buy('munition', 10), 10);
  assert.equal(g.S().res.gewehr, 2); assert.equal(g.S().res.munition, 10);
});

test('Wölfe reißen nachts eine Kuh auf der Weide', () => {
  // ohne Knechte hat der Stall keinen Hirten, der das Vieh abends eintreibt (Modul komfort)
  const g = boot(start({ clock: 22, knechte: 0 }));
  const ev = []; for (const e of ['raid:start', 'cow:dead', 'cow:panic', 'raid:over', 'foe:add']) g.Bus.on(e, () => ev.push(e));
  assert.ok(g.Sim.isNight());
  const w = g.Sim.kampf.spawn('wolf', 3, { x: 52, z: -44 });
  assert.equal(w.length, 3); assert.equal(g.S().foes.length, 3); assert.equal(g.Sim.kampf.threat(), true);
  assert.ok(w.every(f => f.kind === 'wolf' && f.hp > 0 && Number.isFinite(f.x)));
  assert.ok(g.run(70, () => g.S().cows.length < 5) >= 0, 'eine Kuh wurde gerissen');
  assert.ok(ev.includes('raid:start') && ev.includes('cow:dead') && ev.includes('cow:panic'));
  assert.equal(ev.filter(e => e === 'foe:add').length, 3);
  assert.equal(g.Sim.stat('kampf.kuhGerissen'), 1);
  assert.ok(g.toasts.some(t => /gerissen/.test(t)));
  assert.ok(g.S().foes.some(f => f.state === 'eat'), 'das Rudel frisst');
  // im Morgengrauen ziehen sie ab
  assert.ok(g.run(400, () => !g.Sim.isNight()) >= 0);
  assert.ok(g.run(120, () => !g.Sim.kampf.threat()) >= 0, 'bei Tag sind die Wölfe fort');
  assert.ok(ev.includes('raid:over'));
  assert.ok(g.S().cows.length >= 3, 'ein Rudel von drei Wölfen reißt nicht die ganze Herde: ' + g.S().cows.length);
  assert.ok(g.S().cows.every(c => Number.isFinite(c.x) && c.state !== 'gone'));
  g.run(60);   // der Betrieb läuft weiter
});

test('Wölfe: Kühe im Stall sind sicher', () => {
  const g = boot(start({ clock: 18 }));
  shelterAll(g);
  g.S().clock = 22;
  g.Sim.kampf.spawn('wolf', 4, { x: 40, z: -30 });
  let minHp = 1;
  g.run(80, () => { for (const c of g.S().cows) minHp = Math.min(minHp, c.hp === undefined ? 1 : c.hp); return false; });
  assert.equal(g.S().cows.length, 5); assert.equal(minHp, 1);
  assert.equal(g.Sim.stat('kampf.kuhGerissen'), 0);
});

test('Wölfe meiden die brennende Feuerstelle – ohne Feuer holen sie die Kuh', () => {
  for (const lit of [true, false]) {
    const g = boot(start({ clock: 22, cows: 3, knechte: 0 }));   // kein Hirte → die Kühe bleiben nachts draußen
    const fire = fireplace(g, 30, -50, lit), R = g.BALANCE.kampf.fireRadius;
    g.S().cows.forEach((c, i) => { c.x = fire.x + 3 + i; c.z = fire.z + 3; c.moving = false; c.state = 'graze'; c.t = 999; });
    g.Sim.kampf.spawn('wolf', 3, { x: fire.x + 34, z: fire.z + 6 });
    let closest = 1e9;
    const t = g.run(60, () => { for (const f of g.S().foes) closest = Math.min(closest, dist(f, fire)); return g.S().cows.length < 3; });
    if (lit) {
      assert.equal(t, -1, 'keine Kuh gerissen'); assert.equal(g.S().cows.length, 3);
      assert.ok(closest > R - 1.5, `Wölfe bleiben draußen (nächster Abstand ${closest.toFixed(1)} m bei Schutzkreis ${R} m)`);
      assert.ok(g.S().cows.every(c => c.state !== 'panic'), 'am Feuer bleiben die Kühe ruhig');
      assert.ok(g.Sim.kampf.nearFire(fire.x + 2, fire.z)); assert.equal(g.Sim.kampf.nearFire(fire.x + R + 5, fire.z), null);
    } else assert.ok(t >= 0, 'ohne Feuer wird eine Kuh gerissen');
  }
});

test('Aufbieten: Waffe nach Beruf, Bewegungsbefehl, Nahkampf gegen einen Wolf, Entlassen', () => {
  const g = boot(start({ cows: 0 }));
  const S = g.S(), kf = g.Sim.kampf;
  g.run(5);
  const hf = S.buildings.find(b => b.type === 'holzfaeller'), st = S.buildings.find(b => b.type === 'stall');
  const holz = g.Sim.getA(hf.worker), hirte = g.Sim.getA(st.worker);
  assert.ok(holz && hirte);
  const ev = []; for (const e of ['kampf:muster', 'kampf:dismiss', 'kampf:order', 'foe:dead', 'foe:gone', 'kampf:shot', 'kampf:hit']) g.Bus.on(e, () => ev.push(e));
  const n = kf.muster('all');
  assert.equal(n, 5, 'vier Knechte und Sepp'); assert.equal(kf.wehr().length, 5);
  assert.ok(!kf.isWehr(S.agents.find(a => a.base === 'vroni')), 'Vroni bleibt am Kessel');
  assert.equal(holz.duty.arm, 'axt'); assert.equal(hirte.duty.arm, 'gabel');
  assert.ok(kf.wehr().some(a => a.duty.arm === 'knueppel'));
  assert.equal(hf.worker, null); assert.equal(st.worker, null);
  g.run(20);
  assert.equal(hf.worker, null, 'Wehrleute nehmen keine Arbeit an');
  assert.equal(g.Sim.stat('produced.bretter') >= 0, true);
  // Bewegungsbefehl
  const ids = kf.wehr().map(a => a.id);
  assert.equal(kf.order(ids, { move: [0, 30] }), 5);
  assert.ok(g.run(120, () => kf.wehr().every(a => Math.hypot(a.x, a.z - 30) < 4 && a.duty.mode === 'guard')) >= 0, 'alle sind am Ziel: ' + kf.wehr().map(a => `${a.x.toFixed(0)}/${a.z.toFixed(0)}`).join(' '));
  assert.ok(new Set(kf.wehr().map(a => `${a.x.toFixed(1)}/${a.z.toFixed(1)}`)).size === 5, 'sie stehen nicht aufeinander');
  // nachts bleiben sie auf dem Posten
  S.clock = 23; g.run(20); assert.ok(kf.wehr().every(a => !a.asleep && Math.hypot(a.x, a.z - 30) < 4));
  S.clock = 10;
  // ein Wolf – im Wachmodus greifen sie von selbst an
  const [wolf] = kf.spawn('wolf', 1, { x: 0, z: 44 });
  let minDistAtHit = 1e9, hp = wolf.hp;
  const t = g.run(90, () => { if (wolf.hp < hp) { hp = wolf.hp; minDistAtHit = Math.min(1e9, ...kf.wehr().map(a => dist(a, wolf))); } return !kf.threat(); });
  assert.ok(t >= 0, 'der Wolf ist erlegt oder vertrieben');
  assert.ok(wolf.hp < wolf.max, 'er hat Prügel bezogen');
  assert.ok(minDistAtHit < 3, 'Treffer nur aus der Nähe');
  assert.ok(g.Sim.stat('kampf.wolf') + g.Sim.stat('kampf.vertrieben') === 1);
  assert.ok(ev.includes('kampf:hit') && !ev.includes('kampf:shot'));
  assert.equal(S.res.munition, 0);
  // Entlassen: zurück an die Arbeit
  assert.equal(kf.dismiss('all'), 5); assert.equal(kf.wehr().length, 0);
  assert.ok(g.run(30, () => hf.worker && st.worker) >= 0, 'die Stellen sind wieder besetzt');
  const b0 = g.Sim.stat('produced.bretter');
  assert.ok(g.run(300, () => g.Sim.stat('produced.bretter') > b0) >= 0, 'es wird wieder gearbeitet');
  assert.ok(S.agents.every(a => !a.duty && (!a.plan.length || a.plan[0].k !== 'wehr')));
});

test('Waffenkammer: mit Gewehr auf Distanz, Munition nimmt ab; ohne Munition Nahkampf', () => {
  const g = boot(start({ cows: 0, res: { taler: 100, bretter: 60, proviant: 500, gewehr: 2, munition: 12 } }));
  const S = g.S(), kf = g.Sim.kampf;
  const a = knechte(g)[0], b2 = knechte(g)[1];
  assert.equal(kf.muster(a.id), 1);
  assert.equal(S.res.gewehr, 2, 'ohne Waffenkammer gibt es kein Gewehr'); assert.notEqual(a.duty.arm, 'gewehr');
  g.put('waffenkammer', -20, 10);
  g.run(2);
  assert.equal(a.duty.arm, 'gewehr', 'das Gewehr wird nachgereicht'); assert.equal(S.res.gewehr, 1);
  assert.equal(kf.weaponOf(a), 'gewehr');
  assert.equal(kf.muster(b2.id), 1); assert.equal(b2.duty.arm, 'gewehr'); assert.equal(S.res.gewehr, 0);
  kf.dismiss(b2.id); assert.equal(S.res.gewehr, 1, 'beim Entlassen kommt das Gewehr zurück');
  kf.order([a.id], { move: [0, 30] });
  assert.ok(g.run(120, () => a.duty.mode === 'guard') >= 0);
  let shots = 0, first = -1; g.Bus.on('kampf:shot', (von, auf) => { shots++; if (first < 0) first = dist(von, auf); });
  const [wolf] = kf.spawn('wolf', 1, { x: 0, z: 30 + 24 });
  const t = g.run(60, () => !kf.threat());
  assert.ok(t >= 0, 'der Wolf ist erledigt');
  assert.ok(shots >= 1); assert.equal(S.res.munition, 12 - shots, 'jeder Schuss kostet eine Kugel');
  assert.ok(first > 12, `erster Schuss aus der Ferne (${first.toFixed(1)} m)`);
  // Munition alle → Nahkampf
  S.res.munition = 0; shots = 0;
  assert.notEqual(kf.weaponOf(a), 'gewehr');
  const [w2] = kf.spawn('wolf', 1, { x: a.x + 10, z: a.z });
  let far = false, hp = w2.hp;
  g.run(60, () => { if (w2.hp < hp) { hp = w2.hp; if (dist(a, w2) > 3.5) far = true; } return !kf.threat(); });
  assert.equal(shots, 0); assert.equal(far, false, 'ohne Munition nur Nahkampf'); assert.ok(w2.hp < w2.max);
  assert.equal(S.res.munition, 0);
});

test('Angriffsbefehl: Wehrleute verfolgen das Ziel', () => {
  const g = boot(start({ cows: 0 }));
  const kf = g.Sim.kampf; kf.muster('all');
  const [dieb] = kf.spawn('soeldner', 1, { x: 40, z: 40 });
  const ids = kf.wehr().map(a => a.id);
  assert.equal(kf.order(ids, { attack: 999999 }), 0, 'unbekanntes Ziel');
  assert.equal(kf.order(ids, { attack: dieb.id }), 5);
  assert.ok(kf.wehr().every(a => a.duty.mode === 'attack'));
  assert.ok(g.run(200, () => !kf.threat()) >= 0, 'der Söldner ist besiegt oder geflohen');
  g.run(0.2);
  assert.ok(kf.wehr().every(a => a.duty.mode === 'guard'), 'danach wieder Wachmodus');
  assert.equal(kf.order(ids, { hold: true }), kf.wehr().length);
});

test('Viehdiebe treiben eine Kuh weg; werden sie gestellt, fliehen sie und die Kuh kommt zurück', () => {
  // ungestört: die Kuh verschwindet am Kartenrand
  let g = boot(start({ cows: 2 }));
  let ev = []; for (const e of ['cow:stolen', 'raid:over']) g.Bus.on(e, () => ev.push(e));
  g.Sim.kampf.spawn('dieb', 1, { x: 50, z: -40, goal: 'cow', from: 'wald' });
  assert.ok(g.run(300, () => !g.Sim.kampf.threat()) >= 0);
  assert.equal(g.S().cows.length, 1); assert.equal(g.Sim.stat('kampf.kuhGestohlen'), 1);
  assert.deepEqual(ev, ['cow:stolen', 'raid:over']);
  // gestellt: der Dieb lässt die Kuh stehen
  g = boot(start({ cows: 2 }));
  const kf = g.Sim.kampf; kf.muster('all');
  kf.order(kf.wehr().map(a => a.id), { move: [30, -24] }); g.run(40);
  const [d] = kf.spawn('dieb', 1, { x: 60, z: -30, goal: 'cow', from: 'wald' });
  assert.ok(g.run(200, () => !kf.threat()) >= 0);
  assert.equal(g.S().cows.length, 2, 'keine Kuh verloren');
  assert.ok(g.run(120, () => g.S().cows.every(c => !c.thief && c.state === 'graze')) >= 0, 'die Kühe grasen wieder: ' + g.S().cows.map(c => c.state).join());
  assert.ok(d.gone || d.dead);
});

test('Viehdiebe stehlen Waren aus dem Almhaus; wird der Dieb erlegt, kommt die Beute zurück', () => {
  let g = boot(start({ cows: 0, res: { taler: 100, bretter: 60, proviant: 500, bergkaese: 9 } }));
  g.Sim.kampf.spawn('dieb', 1, { x: -8, z: 20, goal: 'loot', from: 'pfad' });
  assert.ok(g.run(300, () => !g.Sim.kampf.threat()) >= 0);
  const lost = 9 - g.S().res.bergkaese;
  assert.ok(lost >= 3 && lost <= 6, 'Bergkäse fehlt: ' + lost);
  assert.equal(g.Sim.stat('kampf.geraubt'), lost);
  // Beute zurück
  g = boot(start({ cows: 0, res: { taler: 100, bretter: 60, proviant: 500, bergkaese: 9 } }));
  const [d] = g.Sim.kampf.spawn('dieb', 1, { x: -8, z: 20, goal: 'loot', from: 'pfad' });
  assert.ok(g.run(120, () => !!d.loot) >= 0, 'er hat etwas eingesteckt');
  assert.ok(g.S().res.bergkaese < 9);
  g.Sim.kampf.hurtFoe(d, 999); g.run(1);
  assert.equal(g.S().res.bergkaese, 9); assert.equal(g.Sim.kampf.threat(), false);
  assert.equal(g.Sim.stat('kampf.dieb'), 1);
});

test('Söldner kommen den Saumpfad herauf, beschädigen Gebäude, plündern und ziehen wieder ab', () => {
  const g = boot(start({ res: { taler: 200, bretter: 60, proviant: 500, bergkaese: 20 } }));
  const S = g.S(), kf = g.Sim.kampf;
  const ev = []; for (const e of ['raid:warn', 'raid:start', 'raid:over', 'kampf:loot']) g.Bus.on(e, k => ev.push(e));
  assert.deepEqual(kf.spawn('soeldner', 4, { warn: 10 }), []);
  assert.equal(kf.threat(), false); assert.equal(kf.pending().kind, 'soeldner');
  assert.deepEqual(ev, ['raid:warn']); assert.ok(g.toasts.some(t => /Söldner/.test(t)));
  assert.ok(g.run(20, () => kf.threat()) >= 0, 'nach der Vorwarnung sind sie da');
  assert.equal(S.foes.length, 4); assert.ok(S.foes.every(f => f.z > 100), 'sie starten im Tal');
  assert.equal(kf.pending(), null);
  assert.ok(g.run(240, () => S.res.taler < 200 && S.buildings.some(b => g.Sim.hpOf(b) < 1)) >= 0, 'geplündert und beschädigt');
  assert.ok(S.res.taler <= 200 * 0.65 + 1); assert.ok(S.res.bergkaese < 20);
  assert.ok(ev.includes('kampf:loot'));
  assert.ok(g.run(400, () => !kf.threat()) >= 0, 'der Überfall geht zu Ende');
  assert.ok(ev.includes('raid:over'));
  assert.ok(S.buildings.some(b => !g.Sim.usable(b)), 'mindestens ein Betrieb steht still');
  assert.ok(S.buildings.filter(b => b.type === 'almhaus').length === 1);
  const vs = S.agents.filter(a => a.base === 'vroni' || a.base === 'sepp');
  assert.equal(vs.length, 2, 'Vroni und Sepp überleben jeden Überfall');
  assert.ok(g.Sim.stat('kampf.geraubt') > 0);
  g.run(200);
  assert.ok(vs.every(a => !a.duty), 'und stehen wieder auf');
});

test('Tod eines Knechts räumt sauber auf; Vroni und Sepp gehen nur zu Boden', () => {
  const g = boot(ALM);
  const S = g.S(), kf = g.Sim.kampf;
  const hf = S.buildings.find(b => b.type === 'holzfaeller');
  assert.ok(g.run(120, () => hf.worker && Object.values(S.holds).includes(hf.worker)) >= 0, 'der Holzknecht hat einen Baum vorgemerkt');
  const a = g.Sim.getA(hf.worker);
  assert.ok(a && a.base === 'knecht');
  const home = a.home, pop = S.agents.length;
  const dead = []; g.Bus.on('agent:dead', (x, cause) => dead.push([x.id, cause]));
  kf.hurtAgent(a, 30, 'test'); assert.ok(Math.abs(a.hp - 0.7) < 1e-9); assert.equal(kf.hpOf(a), a.hp);
  kf.hurtAgent(a, 500, 'wolf');
  assert.deepEqual(dead, [[a.id, 'wolf']]);
  assert.ok(!S.agents.includes(a)); assert.equal(S.agents.length, pop - 1);
  assert.equal(hf.worker, null, 'die Stelle ist frei');
  assert.ok(!Object.values(S.holds).includes(a.id), 'Vormerkungen sind frei');
  assert.ok(g.Sim.housing().free.some(b => b.id === home), 'das Bett ist frei');
  assert.equal(g.Sim.stat('kampf.gefallen'), 1);
  assert.ok(g.run(200, () => S.agents.length === pop && hf.worker) >= 0, 'ein neuer Knecht zieht zu und die Stelle wird besetzt');
  // Hirte beim Melken: die vorgemerkte Kuh wird frei
  const st = S.buildings.find(b => b.type === 'stall');
  assert.ok(g.run(300, () => S.cows.some(c => c.hold)) >= 0);
  const cow = S.cows.find(c => c.hold), hirte = g.Sim.getA(cow.hold);
  kf.hurtAgent(hirte, 500, 'test');
  assert.equal(cow.hold, null); assert.notEqual(cow.state, 'wait'); assert.equal(st.worker, null);
  // Vroni
  const vroni = S.agents.find(q => q.base === 'vroni'), sepp = S.agents.find(q => q.base === 'sepp');
  g.run(30);
  kf.hurtAgent(vroni, 500, 'soeldner'); kf.hurtAgent(sepp, 500, 'soeldner');
  assert.ok(S.agents.includes(vroni) && S.agents.includes(sepp));
  assert.equal(vroni.duty.k, 'down'); assert.ok(vroni.hp > 0);
  kf.hurtAgent(vroni, 500, 'soeldner'); assert.ok(S.agents.includes(vroni), 'am Boden nicht weiter verwundbar');
  assert.ok(g.run(120, () => !vroni.duty && !sepp.duty) >= 0, 'sie rappeln sich auf');
  assert.ok(g.run(60, () => !!vroni.job) >= 0, 'Vroni steht wieder am Kessel');
  // Erholung mit der Zeit
  const h0 = vroni.hp; assert.ok(h0 < 1);
  g.run(60); assert.ok(vroni.hp > h0);
  assert.ok(g.run(2000, () => vroni.hp === undefined) >= 0, 'irgendwann wieder ganz gesund');
});

test('Verwundete erholen sich im Schlaf zu Hause schneller', () => {
  const rate = clock => {
    const g = boot(start({ clock, cows: 0 }));
    g.run(clock > 20 ? 45 : 5);
    const a = knechte(g)[0]; if (clock > 20) assert.ok(a.asleep);
    a.hp = 0.3; g.run(10); if (clock > 20) assert.ok(a.asleep && g.Sim.isNight()); return a.hp - 0.3;
  };
  const day = rate(9), night = rate(21.5);
  assert.ok(day > 0); assert.ok(night > day * 3, `nachts ${night.toFixed(3)} gegen tags ${day.toFixed(3)}`);
});

test('Wachturm: der Wächter hält auch nachts Ausschau, schießt weit und warnt früher', () => {
  const g = boot(start({ cows: 0, res: { taler: 100, bretter: 60, proviant: 500, munition: 30 } }));
  const S = g.S(), kf = g.Sim.kampf;
  g.put('wohnhuette', -20, 30); const turm = g.put('wachturm', 10, 30);
  assert.ok(g.run(200, () => S.agents.some(a => a.onTower)) >= 0, 'der Wächter steht oben');
  const w = S.agents.find(a => a.onTower);
  assert.equal(w.job, turm.id); assert.equal(w.x, turm.x); assert.equal(kf.towerManned(), true);
  S.clock = 23; g.run(30); assert.ok(w.onTower && !w.asleep, 'nachts auf dem Posten');
  S.clock = 10;
  let shots = 0; g.Bus.on('kampf:shot', () => shots++);
  const [f] = kf.spawn('soeldner', 1, { x: turm.x + 30, z: turm.z });
  g.run(10);
  assert.ok(shots >= 1, 'er schießt über 30 m'); assert.ok(S.res.munition < 30);
  assert.ok(g.run(300, () => !kf.threat()) >= 0);
  assert.ok(S.agents.includes(w), 'auf dem Turm ist er sicher');
  // ohne Munition: Steine
  S.res.munition = 0;
  shots = 0; kf.spawn('wolf', 1, { x: turm.x + 8, z: turm.z + 4 }); g.run(12);
  assert.ok(shots >= 1, 'ohne Munition wirft er Steine'); assert.equal(S.res.munition, 0);
  g.run(200, () => !kf.threat());
  // Abriss holt ihn herunter
  g.Sim.demolish(turm.id); g.run(2);
  assert.ok(!w.onTower && !w.duty); assert.ok(Math.hypot(w.x - turm.x, w.z - turm.z) > 1.5);
  g.run(30);
});

test('Spielstand: Speichern und Laden mitten im Gefecht; alte Stände werden ergänzt', () => {
  const g = boot(start({ res: { taler: 100, bretter: 60, proviant: 500, gewehr: 2, munition: 40 } }));
  const kf = g.Sim.kampf;
  g.put('waffenkammer', -20, 10); g.run(3);
  kf.muster('all'); kf.order(kf.wehr().map(a => a.id), { move: [0, 22] });
  kf.spawn('soeldner', 4, { x: 4, z: 50 }); kf.spawn('wolf', 2, { x: 50, z: -40 }); kf.spawn('dieb', 1, { warn: 30 });
  g.run(14);
  const json = g.Sim.serialize();
  assert.doesNotThrow(() => JSON.parse(json));
  const before = JSON.parse(json);
  assert.ok(before.foes.length >= 4 && before.kampf.pending);
  g.Sim.load(json);
  const S = g.S();
  assert.equal(JSON.stringify(S), json, 'Laden verändert den Stand nicht');
  assert.equal(kf.wehr().length, before.agents.filter(a => a.duty && a.duty.k === 'wehr').length);
  assert.ok(g.run(600, () => !kf.threat() && !kf.pending()) >= 0, 'das Gefecht geht nach dem Laden zu Ende');
  const nums = o => Object.values(o).every(v => typeof v !== 'number' || Number.isFinite(v));
  assert.ok(S.agents.every(nums) && S.cows.every(nums) && S.foes.every(nums));
  assert.ok(Number.isFinite(S.res.taler) && S.res.munition >= 0 && S.res.gewehr >= 0);
  g.run(60);
  // alter Stand ohne Kampffelder
  const old = JSON.parse(g.Sim.serialize()); delete old.foes; delete old.kampf; delete old.res.gewehr; delete old.res.munition;
  g.Sim.load(JSON.stringify(old));
  assert.deepEqual(g.S().foes, []); assert.ok(g.S().kampf.next > 0); assert.equal(g.S().res.gewehr, 0);
  g.Sim.load(g.Sim.serialize()); g.run(30);
  assert.equal(kf.spawn('wolf', 1, { x: 0, z: 40 }).length, 1);
});

test('Titelbild und Tutorial: von selbst kommen keine Feinde; im Endlosspiel erst nach der Schonfrist', () => {
  const quiet = g => { let seen = false; g.run(2600, () => { if (g.S().foes.length || g.S().kampf.pending) seen = true; return seen; }); return !seen; };
  const tut = boot(); assert.equal(tut.S().mode, 'tutorial'); tut.S().kampf.next = 1;
  assert.ok(quiet(tut), 'Tutorial bleibt friedlich');
  const menu = boot(); menu.Sim.newGame(menu.MISSIONS.menu); assert.equal(menu.S().mode, 'menu'); menu.S().kampf.next = 1;
  assert.ok(quiet(menu), 'Titelbild bleibt friedlich');
  const g = boot(start({ mode: 'endless' }));
  assert.equal(g.S().mode, 'endless');
  const grace = g.BALANCE.kampf.grace; assert.ok(grace >= 600);
  let first = -1;
  g.Bus.on('raid:warn', () => { if (first < 0) first = g.S().t; }); g.Bus.on('raid:start', () => { if (first < 0) first = g.S().t; });
  g.run(grace - 5); assert.equal(first, -1, 'Schonfrist'); assert.equal(g.S().foes.length, 0);
  assert.ok(g.run(1200, () => first >= 0) >= 0, 'danach kommt irgendwann ein Überfall');
  assert.ok(first >= grace - 1);
  assert.ok(g.S().kampf.next >= g.BALANCE.kampf.interval[0] * 0.99 || g.S().kampf.kind, 'der nächste ist erst nach dem eingestellten Abstand fällig');
  // Häufigkeit ist einstellbar
  const h = boot(start({ mode: 'endless' })); h.BALANCE.kampf.grace = 1e9; h.Sim.newGame({ id: 'test', season: 'sommer', mode: 'endless', start: Object.assign({ buildings: [], res: {} }, ALM), steps: [] });
  assert.ok(quiet(h), 'mit sehr langer Schonfrist bleibt es ruhig');
});

// ====================== Feinschliff: Grade, Zivilisten, Sichtlinie, Feindarten, Todesereignis ======================
const holz = g => g.S().agents.find(a => a.job && g.Sim.getB(a.job).type === 'holzfaeller');

test('Normal: das Rudel reißt höchstens eine Kuh und zieht dann ab; auf Hart frisst es sich satt', () => {
  const kills = diff => {
    const g = boot(start({ clock: 11, cows: 6, knechte: 0 }));   // ohne Hirten: niemand treibt ein, niemand greift ein
    g.S().diff = diff;
    const ev = []; g.Bus.on('raid:over', () => ev.push('over'));
    g.Sim.kampf.spawn('wolf', 6, { x: 50, z: -40 });
    assert.ok(g.run(400, () => !g.Sim.kampf.threat()) >= 0, diff + ': das Rudel zieht von selbst ab');
    assert.deepEqual(ev, ['over']);
    return g.Sim.stat('kampf.kuhGerissen');
  };
  assert.equal(kills('normal'), 1);
  assert.ok(kills('hart') >= 2, 'auf Hart mehr als ein Riss');
});

test('Zivilisten fliehen vor nahen Feinden ins Haus, verstecken sich und arbeiten danach weiter', () => {
  const g = boot(start({ clock: 10 }));
  g.run(20);
  const a = holz(g), job = a.job, ev = [];
  g.Bus.on('kampf:hide', q => ev.push('hide:' + q.id)); g.Bus.on('kampf:safe', q => ev.push('safe:' + q.id));
  // ein ferner Wolf legt die Alm nicht lahm
  g.Sim.kampf.spawn('wolf', 1, { x: a.x + 45, z: a.z, quiet: true }).forEach(f => { f.state = 'eat'; f.t = 4; });
  g.run(3); assert.equal(g.Sim.kampf.hiding().length, 0, 'niemand versteckt sich vor einem fernen Wolf');
  g.S().foes.length = 0; g.S().kampf.packs = {};
  // Söldner dicht beim Holzknecht
  const f = g.Sim.kampf.spawn('soeldner', 2, { x: a.x + 9, z: a.z + 2 });
  assert.ok(g.run(5, () => g.Sim.kampf.isHiding(a)) >= 0, 'er ergreift die Flucht');
  assert.ok(/Flieht|Versteckt/.test(a.status), a.status);
  assert.equal(a.job, job, 'die Stelle bleibt seine');
  for (const q of f) { q.state = 'loot'; q.t = 999; q.role = null; }   // die Söldner bleiben, wo sie sind
  assert.ok(g.run(60, () => a.asleep && a.status === 'Versteckt sich') >= 0, 'er erreicht ein Haus');
  const wood = g.Sim.stat('produced.bretter');
  g.run(30); assert.equal(a.status, 'Versteckt sich', 'solange die Gefahr anhält, bleibt er drin');
  // Gefahr vorbei
  for (const q of g.S().foes) g.Sim.kampf.hurtFoe(q, 999);
  assert.ok(g.run(30, () => !g.Sim.kampf.hiding().length) >= 0, 'alle kommen wieder heraus');
  assert.ok(ev.includes('hide:' + a.id) && ev.includes('safe:' + a.id));
  assert.ok(g.run(200, () => g.Sim.stat('produced.bretter') > wood) >= 0, 'der Holzknecht arbeitet weiter');
  assert.equal(a.job, job); assert.equal(a.duty, null); assert.equal(a.asleep, false);
  // Diebe schrecken niemanden auf
  g.Sim.kampf.spawn('dieb', 1, { x: a.x + 5, z: a.z, goal: 'loot' }); g.run(2);
  assert.equal(g.Sim.kampf.hiding().length, 0);
});

test('Zivilisten: auch Versteckte lassen sich aufbieten; in die Enge getrieben wehren sie sich schwach', () => {
  const g = boot(start({ clock: 10 }));
  g.run(5);
  const a = holz(g);
  const f = g.Sim.kampf.spawn('soeldner', 1, { x: a.x + 8, z: a.z }); f[0].state = 'loot'; f[0].t = 999; f[0].role = null;
  assert.ok(g.run(60, () => a.status === 'Versteckt sich') >= 0);
  assert.equal(g.Sim.kampf.muster(a.id), 1); assert.ok(g.Sim.kampf.isWehr(a) && !a.asleep);
  g.Sim.kampf.dismiss('all'); g.S().foes.length = 0; g.S().kampf.packs = {}; g.run(1);
  // weit weg von jedem Haus stellt ihn ein Wolf
  a.duty = null; a.asleep = false; a.x = 60; a.z = 40; a.plan = [];
  const [w] = g.Sim.kampf.spawn('wolf', 1, { x: 61, z: 40.5 });
  let fought = false;
  assert.ok(g.run(20, () => { if (a.status === 'Wehrt sich verzweifelt') fought = true; return w.hp < w.max; }) >= 0, 'der Wolf bekommt etwas ab');
  assert.ok(fought); assert.equal(w.max - w.hp, g.BALANCE.kampf.civil.dmg, 'schwach: ' + (w.max - w.hp));
});

test('Sichtlinie: kein Schuss durch ein Gebäude – der Schütze rückt vor, bis die Bahn frei ist', () => {
  const g = boot(start({ clock: 10, res: { gewehr: 3, munition: 99, bretter: 60, proviant: 500 } }));
  g.put('waffenkammer', -24, 6); g.run(3);
  const alm = g.S().buildings.find(b => b.type === 'almhaus'), kf = g.Sim.kampf;
  assert.equal(kf.sight(alm.x, alm.z - 9, alm.x, alm.z + 12), false, 'das Almhaus steht im Weg');
  assert.equal(kf.sight(alm.x + 14, alm.z - 9, alm.x + 14, alm.z + 12), true, 'daneben ist die Bahn frei');
  assert.equal(kf.sight(alm.x, alm.z - 6, alm.x, alm.z + 60, g.BALANCE.kampf.towerEye), true, 'vom Turm über das Dach hinweg');
  assert.equal(kf.sight(alm.x, alm.z - 6, alm.x, alm.z + 60), false);
  // Bäume sind Deckung
  const ti = g.World.trees.findIndex((t, i) => g.S().trees[i] === undefined), t = g.World.trees[ti];
  assert.ok(kf.cover(t.x - 6, t.z, t.x + 6, t.z) <= g.BALANCE.kampf.treeCover, 'ein Baum in der Schussbahn senkt die Trefferchance');
  assert.equal(kf.cover(alm.x - 3, alm.z + 8, alm.x + 3, alm.z + 8), 1, 'freie Wiese');
  // Gefecht: ein Schütze hinter dem Haus, der Feind steht davor
  const a = holz(g); a.x = alm.x; a.z = alm.z - 9; a.plan = [];
  kf.muster(a.id); assert.equal(a.duty.arm, 'gewehr');
  const [f] = kf.spawn('soeldner', 1, { x: alm.x + 1, z: alm.z + 12 }); f.state = 'loot'; f.t = 999; f.role = null;
  const shots = []; g.Bus.on('kampf:shot', (from, to) => shots.push(kf.sight(from.x, from.z, to.x, to.z)));
  let moved = false, sought = false;
  assert.ok(g.run(60, () => { if (a.status === 'Sucht freie Schussbahn') sought = true; if (dist(a, { x: alm.x, z: alm.z - 9 }) > 3) moved = true; return shots.length > 0; }) >= 0, 'er kommt zum Schuss');
  assert.ok(sought && moved, 'vorher hat er sich eine Stellung gesucht');
  g.run(20);
  assert.ok(shots.length >= 1 && shots.every(Boolean), 'kein einziger Schuss ging durch ein Gebäude');
  // Söldner mit Gewehr halten sich an dieselbe Regel
  const h = boot(start({ clock: 10 }));
  h.run(3); const hk = h.Sim.kampf, alm2 = h.S().buildings.find(b => b.type === 'almhaus');
  const w = holz(h); w.x = alm2.x; w.z = alm2.z - 9; w.plan = []; hk.muster(w.id);
  const foes = hk.spawn('soeldner', 3, { x: alm2.x, z: alm2.z + 14 });
  const all = []; h.Bus.on('kampf:shot', (from, to) => all.push(hk.sight(from.x, from.z, to.x, to.z)));
  hk.hurtFoe(foes[2], 1, w);   // der Schütze des Trupps hat ihn auf dem Korn
  h.run(40);
  assert.ok(all.every(Boolean), 'auch die Söldner schießen nicht durchs Haus');
});

test('Feindarten als Register: neue Art aus Daten, eigenes Verhalten, zufälliger Überfall; Unbekanntes stürzt nicht ab', () => {
  const g = boot(start({ clock: 10, knechte: 0 })), K = g.BALANCE.kampf, kf = g.Sim.kampf;
  // nur Daten: ein Bär mit dem Verhalten des Wolfs
  K.foes.baer = { name: 'Bär', plural: ['Bär', 'Bären'], akk: 'einen Bären', hp: 90, dmg: 12, range: 2, cd: 1.5, speed: 3.5, ai: 'wolf', via: 'wald', beast: true, scares: true, size: [1, 1] };
  const [b] = kf.spawn('baer', 1, { x: 22, z: -46 });   // auf der Wiese (im dichten Wald am Ostufer wäre auch ein Bär zu langsam für diese Frist)
  assert.ok(b && b.kind === 'baer' && b.hp === 90);
  assert.ok(g.run(240, () => g.S().cows.length < 5) >= 0, 'der Bär jagt wie ein Wolf');   // die Kuh flieht in den Wald, dort sind beide langsam
  kf.hurtFoe(b, 999); g.run(1);
  assert.equal(g.Sim.stat('kampf.baer'), 1); assert.ok(g.toasts.some(t => /geschlagen/.test(t)));
  // eigenes Verhalten über das Register
  let steps = 0;
  K.foes.geist = { name: 'Geist', hp: 10, dmg: 0, range: 1, cd: 1, speed: 1, via: 'wald', text: { start: 'Es spukt!' } };
  kf.kinds.geist = { step(f, dt, S, def, pack) { steps++; assert.equal(def, K.foes.geist); if (pack.t > 2) pack.flee = true; }, size: () => 2 };
  kf.spawn('geist', 2, { x: 0, z: 40 });
  assert.ok(g.toasts.includes('Es spukt!'));
  assert.ok(g.run(200, () => !kf.threat()) >= 0, 'der Trupp zieht ab, wie es sein Verhalten vorgibt'); assert.ok(steps > 10);
  // zufälliger Überfall der neuen Art
  g.S().mode = 'endless'; g.S().diff = 'hart'; K.chance = { geist: 1 }; g.S().kampf.next = 0.1; if (g.S().ev) g.S().ev.off = true; g.run(1);
  assert.ok(kf.threat() || kf.pending()); assert.equal((kf.pending() || g.S().foes[0]).kind, 'geist'); assert.equal(g.S().foes.length || kf.pending().n, 2);
  g.S().foes.length = 0; g.S().kampf.pending = null; g.S().kampf.packs = {}; g.S().kampf.next = 1e9;
  // unbekannte Art: anmelden geht nicht, ein Feind aus einem alten Spielstand läuft trotzdem weiter
  assert.deepEqual(kf.spawn('drache', 2), []);
  g.S().foes.push({ id: g.S().nextId++, kind: 'drache', x: 0, z: 40, hd: 0, hp: 30, state: 'main', pack: 999 });
  const j = g.Sim.serialize(); g.Sim.load(j);
  assert.doesNotThrow(() => g.run(60));
  assert.equal(kf.defOf('drache').name, 'Eindringling');
  const d = g.S().foes.find(f => f.kind === 'drache');
  if (d) { kf.hurtFoe(d, 999); g.run(1); }
  assert.ok(!g.S().foes.some(f => f.kind === 'drache'));
  // ein Wehrmann nennt die Art beim Namen
  const a = g.S().agents.find(q => q.base === 'sepp'); kf.muster(a.id);
  kf.spawn('baer', 1, { x: a.x + 1.2, z: a.z });
  assert.ok(g.run(10, () => /einen Bären/.test(a.status)) >= 0, a.status);
});

test('Beruf im Todesereignis: agent:dead und agent:died tragen die letzte Stelle als drittes Argument', () => {
  const g = boot(start({ clock: 10 })), kf = g.Sim.kampf;
  g.run(5);
  const got = []; g.Bus.on('agent:dead', (a, cause, job) => got.push(['dead', a.name, job])); g.Bus.on('agent:died', (a, cause, job) => got.push(['died', a.name, job]));
  const a = holz(g); assert.deepEqual(kf.jobOf(a), { type: 'holzfaeller', name: holzer(a) });
  kf.hurtAgent(a, 999, 'wolf');
  assert.equal(a.job, null, 'die Stelle ist beim Ereignis schon frei …');
  assert.deepEqual(got[0], ['dead', a.name, { type: 'holzfaeller', name: holzer(a) }], '… steht aber im Ereignis');
  if (g.Sim.kadaver) assert.equal(g.Sim.kadaver.list().find(c => c.name === a.name).title, holzer(a), 'die Grabinschrift nimmt sie von dort');
  // ein Aufgebotener: die Stelle vor dem Aufgebot
  const h = g.S().agents.find(q => q.job && g.Sim.getB(q.job).type === 'stall');
  kf.muster(h.id); assert.equal(h.job, null);
  kf.hurtAgent(h, 999, 'soeldner');
  assert.deepEqual(got[1][2], { type: 'stall', name: g.Leute.beruf('stall', h) });
  // Fieber: infect() gibt die Stelle schon beim Erkranken frei
  if (!g.Sim.events) return;
  g.run(5);
  const s = g.S().agents.find(q => q.job && q.base === 'knecht'), type = g.Sim.getB(s.job).type;
  g.Sim.events.trigger('plague', { warn: 0, ids: [s.id], severe: true });
  assert.equal(s.job, null); assert.equal(s.wasJob, type);
  g.S().fed = 0; s.crisis = g.BALANCE.events.plague.crisisEnd; g.S().eatT = 1e9;
  assert.ok(g.run(10, () => got.some(e => e[0] === 'died')) >= 0, 'er stirbt am Fieber');
  const e = got.find(q => q[0] === 'died');
  assert.deepEqual(e[2], { type, name: g.Leute.beruf(type, s) });
});

// ================================================ Sturmläuten ================================================
test('Sturmläuten bei Nacht: alle Wehrfähigen sind wach und aufgeboten (Vroni nicht), Entwarnung → sie schlafen wieder', () => {
  const g = boot(start({ clock: 23 })), kf = g.Sim.kampf;   // keine Waffenkammer
  assert.ok(g.run(120, () => g.S().agents.every(a => a.asleep)) >= 0, 'nachts schlafen alle');
  const ros = kf.roster();
  assert.equal(ros.length, 5, 'Sepp und vier Knechte'); assert.ok(ros.every(r => r.state === 'schlaeft' && r.can));
  const ev = []; g.Bus.on('kampf:alarm', (on, n) => ev.push([on, n]));
  assert.equal(kf.alarm(), 5); assert.equal(kf.alarmed(), true);
  const vroni = g.S().agents.find(a => a.base === 'vroni');
  for (const a of g.S().agents) {
    if (a === vroni) { assert.ok(!kf.isWehr(a)); continue; }
    assert.ok(kf.isWehr(a) && !a.asleep, a.name + ' ist wach und aufgeboten');
    assert.ok(['axt', 'gabel', 'knueppel'].includes(a.duty.arm), 'ohne Waffenkammer mit Axt, Mistgabel oder Knüppel: ' + a.duty.arm);
  }
  assert.ok(kf.roster().every(r => r.state === 'wehr'));
  g.run(20); assert.ok(vroni.asleep, 'Vroni schläft weiter'); assert.ok(g.S().agents.filter(kf.isWehr).every(a => !a.asleep));
  // sie wehren sich wirklich
  const w0 = g.S().agents.find(kf.isWehr);
  kf.spawn('wolf', 2, { x: w0.x + 6, z: w0.z + 2 });
  assert.ok(g.run(160, () => !kf.threat()) >= 0, 'die Wölfe werden erlegt oder vertrieben');
  // Entwarnung
  assert.equal(kf.allClear(), kf.roster().length); assert.equal(kf.alarmed(), false);
  assert.deepEqual(ev.map(e => e[0]), [true, false]);
  g.S().clock = 23.5;
  assert.ok(g.run(150, () => g.S().agents.every(a => a.asleep)) >= 0, 'nach der Entwarnung gehen alle wieder schlafen');
  // am Morgen ist niemand bestraft: alle haben ihre Arbeit wieder
  g.S().clock = 7.5; g.run(40);
  const jobs = g.S().buildings.filter(b => g.BUILDINGS[b.type].worker && g.Sim.usable(b));
  assert.ok(jobs.every(b => b.worker), 'alle Stellen sind wieder besetzt');
  assert.ok(g.S().agents.every(a => !a.duty && !a.asleep));
});

test('Wehr-Übersicht: auch Schlafende lassen sich einzeln aufbieten', () => {
  const g = boot(start({ clock: 23 })), kf = g.Sim.kampf;
  g.run(120, () => g.S().agents.every(a => a.asleep));
  const r = kf.roster().find(q => q.state === 'schlaeft' && q.can);
  assert.equal(kf.muster(r.id), 1);
  const a = g.Sim.getA(r.id); assert.ok(kf.isWehr(a) && !a.asleep);
  assert.equal(kf.roster().filter(q => q.state === 'wehr').length, 1);
  assert.equal(kf.roster().filter(q => q.state === 'schlaeft').length, 4);
  assert.equal(kf.roster().find(q => q.id === r.id).weapon, a.duty.arm);
});

test('Wachturm bei Nacht: meldet die Gefahr; mit „selbst Sturm läuten“ bietet er alle auf und gibt danach Entwarnung', () => {
  for (const auto of [false, true]) {
    const g = boot(start({ clock: 20 })), kf = g.Sim.kampf;
    const t = g.put('wachturm', 14, 30);
    assert.ok(g.run(200, () => kf.towerManned()) >= 0, 'der Wächter steht oben');
    g.S().clock = 23; g.run(120, () => g.S().agents.filter(a => !a.onTower).every(a => a.asleep));
    assert.equal(kf.setSturm(t.id, auto), true);
    const ev = []; g.Bus.on('kampf:towerAlarm', (kind, self) => ev.push(self)); g.Bus.on('kampf:alarm', on => ev.push(on ? 'an' : 'aus'));
    kf.spawn('wolf', 2, { warn: 10 });
    assert.deepEqual(ev.slice(0, 1), [auto]);
    if (!auto) {
      assert.equal(kf.wehr().length, 0, 'er weckt nicht von selbst alle'); assert.equal(kf.alarmed(), false);
      assert.ok(g.toasts.some(x => /läute Sturm/.test(x)), 'aber er meldet es');
      continue;
    }
    assert.ok(kf.wehr().length >= 3 && kf.alarmed(), 'alle sind aufgeboten');
    assert.ok(g.run(60, () => kf.threat()) >= 0);
    for (const f of g.S().foes) kf.hurtFoe(f, 999);
    g.run(2);
    assert.equal(kf.wehr().length, 0, 'nach dem Überfall entlässt der Turm alle wieder');
    assert.deepEqual(ev, [true, 'an', 'aus']);
    assert.ok(g.run(150, () => g.S().agents.filter(a => !a.onTower).every(a => a.asleep)) >= 0, 'und sie gehen wieder schlafen');
  }
});

// ================================================= Palisade =================================================
// Quadratischer Ring aus Wandstücken um einen Rasterpunkt (r Zellen); gap/gate = 'i,j' einer Zelle, die offen bleibt bzw. ein Tor bekommt
function ring(g, cx, cz, r, opt = {}) {
  const X = g.Sim.X, x0 = X.snap(cx), z0 = X.snap(cz), out = [];
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== r || opt.gap === i + ',' + j) continue;
    const type = opt.gate === i + ',' + j ? 'tor' : 'palisade', x = x0 + i * 2, z = z0 + j * 2;
    const ok = g.Sim.canPlace(type, x, z, 0, { ignoreAlm: true });
    assert.ok(ok.ok, `Wandstück bei ${x}/${z}: ${ok.why}`);
    out.push(g.Sim.place(type, x, z, 0, { free: true, instant: true }));
  }
  return { x: x0, z: z0, r, list: out, inside: e => Math.abs(e.x - x0) < r * 2 - 1 && Math.abs(e.z - z0) < r * 2 - 1 };
}
const penCow = (g, R, n = 1) => g.S().cows.slice(0, n).map((c, i) => { c.x = R.x + i; c.z = R.z; c.state = 'graze'; c.moving = false; c.t = 1e9; return c; });

test('Palisade: Daten, Einrasten im Raster, lückenloses Aneinanderreihen, Linie mit Kosten je Stück', () => {
  const g = boot(start({ clock: 10 })), kf = g.Sim.kampf, X = g.Sim.X;
  for (const t of ['palisade', 'tor']) { const d = g.BUILDINGS[t]; assert.ok(d.desc && d.cost && d.small && d.grid && g.BUILD_ORDER.includes(t), t); }
  g.S().res.bretter = 10;
  const a = g.Sim.place('palisade', -4.3, 40.6, 0);
  assert.ok(a, 'ein Stück lässt sich bauen'); assert.equal(a.x, X.snap(-4.3)); assert.equal(a.z, X.snap(40.6)); assert.equal(Math.abs(a.x % 2), 1, 'Mitte der Gitterzelle');
  assert.equal(g.S().res.bretter, 9);
  assert.equal(g.Sim.canPlace('palisade', a.x + 2, a.z, 0).ok, true, 'das nächste stößt direkt an');
  assert.equal(g.Sim.canPlace('palisade', a.x + 0.4, a.z, 0).ok, false, 'aber nicht auf demselben Platz');
  assert.equal(g.Sim.canPlace('tor', a.x, a.z + 2, 0).ok, true);
  assert.equal(g.Sim.canPlace('wohnhuette', a.x + 2, a.z, 0, { ignoreAlm: true }).ok, false, 'andere Gebäude stehen nicht auf der Wand');
  // Linie: schräg gezogen, trotzdem teilen Nachbarn immer eine Kante
  const pts = kf.wallLine(a.x, a.z, a.x + 12, a.z + 8);
  assert.equal(pts.length, 11); assert.deepEqual(pts[pts.length - 1], [a.x + 12, a.z + 8]);
  for (let i = 1; i < pts.length; i++) assert.equal(Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1]), 2, 'Schritt ' + i);
  const r = kf.buildLine('palisade', a.x, a.z, a.x + 12, a.z + 8);
  assert.equal(r.placed.length, 9, 'neun Bretter reichen für neun Stücke'); assert.equal(r.blocked, 1, 'das erste stand schon'); assert.equal(r.short, 1);
  assert.equal(g.S().res.bretter, 0);
  assert.ok(g.run(20, () => g.S().buildings.filter(b => b.type === 'palisade').every(b => b.prog >= 1)) >= 0, 'sie werden fertig');
  // die Wand sperrt das Wegegitter: der Weg von der einen auf die andere Seite führt außen herum
  const path = g.Sim.findPath(a.x + 3, a.z + 8, a.x + 9, a.z);
  assert.ok(path.length > 1, 'kein gerader Weg durch die Wand');
  let px = a.x + 3, pz = a.z + 8;
  for (const q of path) { for (let i = 1; i < 10; i++) assert.equal(X.wallAt(px + (q[0] - px) * i / 10, pz + (q[1] - pz) * i / 10), 0, 'der Weg kreuzt kein Wandstück'); px = q[0]; pz = q[1]; }
  // Abreißen gibt den Weg frei
  const n = X.wallCount(); g.Sim.demolish(r.placed[4].id); assert.equal(X.wallCount(), n - 1);
  // Spielstand
  const j = g.Sim.serialize(); g.Sim.load(j); assert.equal(g.Sim.X.wallCount(), n - 1);
  g.Sim.newGame(g.MISSIONS.tutorial); assert.equal(g.Sim.X.wallCount(), 0, 'ein neues Spiel beginnt ohne Wände');
});

test('Palisade hält Wölfe ab – durch eine Lücke kommen sie herein', () => {
  for (const gap of [null, '3,0']) {
    const g = boot(start({ clock: 11, knechte: 0 })), kf = g.Sim.kampf;
    shelterAll(g);
    const R = ring(g, -6, 44, 3, { gap }), [c] = penCow(g, R);
    g.Sim.kampf.spawn('wolf', 3, { x: R.x + 20, z: R.z + 2 });
    let inside = false;
    const t = g.run(100, () => { if (g.S().foes.some(f => R.inside(f))) inside = true; return !g.S().cows.includes(c); });
    if (gap) { assert.ok(t >= 0 && inside, 'durch die Lücke holen sie die Kuh'); continue; }
    assert.equal(t, -1, 'die Kuh lebt'); assert.equal(c.hp, undefined, 'und ist unversehrt'); assert.equal(inside, false, 'kein Wolf ist über die Wand gekommen');
    assert.ok(g.S().buildings.filter(b => b.type === 'palisade').every(b => g.Sim.hpOf(b) === 1), 'Wölfe beschädigen die Wand nicht');
    assert.ok(g.run(300, () => !kf.threat()) >= 0, 'das Rudel zieht unverrichteter Dinge ab');
  }
});

test('Tor: eigene Leute und Vieh gehen durch, Feinde nicht; ohne Tor warnt das Spiel', () => {
  const g = boot(start({ clock: 11, knechte: 0 })), kf = g.Sim.kampf, X = g.Sim.X;
  shelterAll(g);
  const R = ring(g, -6, 44, 3), [c] = penCow(g, R);
  g.run(1);
  const e = kf.enclosed();
  assert.ok(e.n >= 1 && e.cows.includes(c.id), 'die Kuh ist eingeschlossen');
  assert.ok(g.toasts.some(t => /kein Tor/.test(t)), 'Warnung: ' + g.toasts.slice(-1));
  // ein Wandstück durch ein Tor ersetzen
  const piece = R.list.find(b => b.x === R.x + 6 && b.z === R.z);
  g.Sim.demolish(piece.id);
  const tor = g.Sim.place('tor', piece.x, piece.z, 0, { free: true, instant: true });
  g.run(1);
  assert.equal(kf.enclosed().n, 0, 'mit Tor ist niemand mehr abgeschnitten');
  assert.equal(tor.rot & 1, 1, 'das Tor richtet sich nach der Wand aus (Durchgang quer zur Wand)');
  // Bewohner: der Weg führt durchs Tor
  const p = g.Sim.findPath(R.x + 14, R.z, R.x, R.z); let via = false, px = R.x + 14, pz = R.z;
  for (const q of p) { for (let i = 0; i <= 10; i++) { const x = px + (q[0] - px) * i / 10, z = pz + (q[1] - pz) * i / 10; assert.ok(!X.blocked(x, z), 'der Weg kreuzt keine Wand'); if (X.wallAt(x, z) === tor.id) via = true; } px = q[0]; pz = q[1]; }
  assert.ok(via, 'durchs Tor');
  const a = g.S().agents.find(q => q.base === 'sepp'); a.x = R.x + 14; a.z = R.z; a.plan = [g.Sim.X.go(R.x + 2, R.z, 'Geht hinein'), g.Sim.X.wait(99, 'Steht drin')];
  assert.ok(g.run(30, () => R.inside(a)) >= 0, 'Sepp geht durchs Tor hinein');
  // Vieh: die Kuh kommt hinaus in den Stall
  c.t = 0; g.Sim.X.driveToStall(c, g.Sim.getB(c.stall));
  assert.ok(g.run(120, () => c.state === 'inStall') >= 0, 'die Kuh geht durchs Tor hinaus');
  // Feinde: für sie ist das Tor zu
  assert.equal(X.pathFoe(R.x + 14, R.z, R.x, R.z), null);
  assert.ok(X.blockedFoe(tor.x, tor.z) && !X.blocked(tor.x, tor.z));
  a.asleep = true; a.plan = [g.Sim.X.wait(999, 'Schläft')];
  const c2 = g.S().cows[1]; c2.x = R.x; c2.z = R.z; c2.state = 'graze'; c2.moving = false; c2.t = 1e9;
  kf.spawn('wolf', 3, { x: R.x + 18, z: R.z });
  let inside = false;
  assert.equal(g.run(80, () => { if (g.S().foes.some(f => R.inside(f))) inside = true; return !g.S().cows.includes(c2); }), -1, 'die Wölfe kommen nicht durchs Tor');
  assert.equal(inside, false);
});

test('Diebe suchen eine Lücke: ohne Lücke ziehen sie ohne Kuh ab, durch die Lücke holen sie sie', () => {
  for (const gap of [null, '-3,1']) {
    const g = boot(start({ clock: 11, knechte: 0 })), kf = g.Sim.kampf;
    shelterAll(g);
    const R = ring(g, -6, 44, 3, { gap }), [c] = penCow(g, R);
    kf.spawn('dieb', 1, { x: R.x + 16, z: R.z + 3, goal: 'cow', from: 'wald' });
    const t = g.run(120, () => c.thief);
    if (gap) { assert.ok(t >= 0, 'der Dieb findet die Lücke'); continue; }
    assert.equal(t, -1, 'kein Weg zur Kuh');
    assert.ok(g.run(300, () => !kf.threat()) >= 0, 'der Dieb zieht ab');
    assert.equal(g.Sim.stat('kampf.kuhGestohlen'), 0);
    assert.ok(g.S().buildings.filter(b => b.type === 'palisade').every(b => g.Sim.hpOf(b) === 1), 'Diebe reißen nichts ein');
  }
});

test('Söldner brechen durch: sie hacken Wand oder Tor ein und plündern dahinter', () => {
  const g = boot({ clock: 10, weather: 'clear', res: { taler: 200, bretter: 20, proviant: 200 }, buildings: [{ type: 'almhaus', x: -8, z: -3, rot: 0 }], agents: [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }], ration: 1 });
  const kf = g.Sim.kampf, alm = g.S().buildings[0], vroni = g.S().agents[0];
  vroni.asleep = true; vroni.plan = [g.Sim.X.wait(1e6, 'Schläft')];   // niemand, der die Söldner ablenkt
  const R = ring(g, alm.x, alm.z + 1, 5, { gate: '0,5' });
  g.run(1); assert.equal(kf.enclosed().n, 0);
  const n0 = g.S().buildings.length, gone = [];
  g.Bus.on('building:destroyed', (b, cause) => gone.push(b.type + ':' + cause));
  const foes = kf.spawn('soeldner', 3, { x: R.x + 2, z: R.z + 24 });
  let hacking = false;
  assert.ok(g.run(240, () => { if (g.S().foes.some(f => f.state === 'wall')) hacking = true; return gone.length > 0; }) >= 0, 'ein Wandstück fällt');
  assert.ok(hacking, 'die Söldner hacken auf die Wand ein');
  assert.ok(/^(palisade|tor):soeldner$/.test(gone[0]), gone[0]);
  assert.equal(g.S().buildings.length, n0 - gone.length);
  assert.ok(g.run(200, () => g.S().res.taler < 200 || !kf.threat()) >= 0);
  assert.ok(g.S().res.taler < 200, 'durch die Bresche erreichen sie das Almhaus und plündern');
  assert.ok(foes.some(f => f.loot) || g.Sim.stat('kampf.geraubt') > 0);
});

// ====================== Befunde aus dem Dauerlauf, Lockziele der Wölfe, Adler ======================
test('Entlassen, während Sepp verwundet am Boden liegt: er steht als Zivilist wieder auf', () => {
  const g = boot(start({ clock: 10, res: { gewehr: 1, munition: 5, bretter: 60, proviant: 500 } })), kf = g.Sim.kampf;
  g.put('waffenkammer', -24, 6); g.run(2);
  const sepp = g.S().agents.find(a => a.base === 'sepp');
  assert.equal(kf.muster(sepp.id), 1); assert.equal(sepp.duty.arm, 'gewehr'); assert.equal(g.S().res.gewehr, 0);
  kf.hurtAgent(sepp, 1000, 'wolf'); assert.equal(sepp.duty.k, 'down');
  assert.equal(kf.dismiss('all'), 1, 'auch der Verwundete zählt als entlassen');
  assert.equal(g.S().res.gewehr, 1, 'sein Gewehr geht zurück in die Kammer');
  g.run(65);
  assert.ok(!kf.isWehr(sepp), 'er hält danach nicht Wache'); assert.notEqual(sepp.duty && sepp.duty.k, 'down');
  assert.equal(kf.wehr().length, 0);
  assert.ok(!sepp.duty || sepp.duty.k !== 'wehr', 'kein Sonderauftrag der Wehr mehr: ' + JSON.stringify(sepp.duty));
  assert.ok(sepp.plan.every(st => st.k !== 'wehr'), 'er bewegt sich wieder frei');
});

test('Söldner: Einbauten sind nie ein eigenes Abrissziel', () => {
  const g = boot(start({ clock: 10, knechte: 0 })), kf = g.Sim.kampf, S = g.S();
  const alm = S.buildings.find(b => b.type === 'almhaus');
  for (const t of ['sennerei', 'kaesekeller']) if (!S.unlocked.includes(t)) S.unlocked.push(t);
  const annex = g.Sim.addAnnex(alm.id, 'kaesekeller'); assert.ok(annex && annex.host === alm.id, 'Einbau im Almhaus');
  g.run(15);
  S.agents.forEach(a => { a.asleep = true; a.plan = [g.Sim.X.wait(1e6, 'Schläft')]; });
  kf.spawn('soeldner', 4, { x: alm.x + 2, z: alm.z + 18 });
  let bad = 0;
  g.run(70, () => { for (const f of S.foes) { const b = f.b && g.Sim.getB(f.b); if (b && b.host) bad++; } return false; });
  assert.equal(bad, 0, 'kein Söldner hat einen Einbau ins Visier genommen');
  assert.equal(annex.hp, undefined, 'der Einbau trägt keinen eigenen Schaden');
  assert.ok(g.Sim.hpOf(alm) < 1, 'das Haus selbst wurde beschädigt');
});

test('Wölfe: Lockziele – am Aas frisst sich das Rudel satt und zieht ab; Hühner nur, wenn kein Vieh zu holen ist', () => {
  // Aas näher als die Herde
  let g = boot(start({ clock: 11, knechte: 0 })), kf = g.Sim.kampf, taken = 0;
  kf.lures.push(() => [{ x: -30, z: 44, kind: 'aas', take: () => { taken++; return true; } }]);
  kf.spawn('wolf', 3, { x: -44, z: 50 });
  let ate = false;
  assert.ok(g.run(300, () => { if (g.S().foes.some(f => f.state === 'eat')) ate = true; return !kf.threat(); }) >= 0, 'das Rudel zieht ab');
  assert.ok(ate && taken >= 1, 'es hat am Aas gefressen'); assert.equal(g.Sim.stat('kampf.kuhGerissen'), 0, 'die Herde blieb verschont'); assert.equal(g.S().cows.length, 5);
  // Hühner: solange Vieh draußen ist, bleiben sie unbeachtet
  g = boot(start({ clock: 11, knechte: 0, cows: 6 })); kf = g.Sim.kampf; g.S().diff = 'hart'; let hens = 0;
  kf.lures.push(() => [{ x: 40, z: -30, kind: 'huhn', take: () => { hens++; return true; } }]);
  kf.spawn('wolf', 2, { x: 46, z: -34 });
  g.run(300, () => !kf.threat());
  assert.ok(g.Sim.stat('kampf.kuhGerissen') >= 1); assert.equal(hens, 0, 'Vieh geht vor');
  // … sind die Kühe im Stall, holen sie sich die Hühner
  g = boot(start({ clock: 11, knechte: 0 })); kf = g.Sim.kampf; hens = 0;
  shelterAll(g);
  kf.lures.push(() => [{ x: 40, z: -30, kind: 'huhn', take: () => { hens++; return true; } }]);
  kf.spawn('wolf', 2, { x: 52, z: -38 });
  assert.ok(g.run(300, () => !kf.threat()) >= 0);
  assert.equal(hens, 2, 'jeder Wolf ein Huhn, dann ist das Rudel satt');
});

test('Wölfe und Kadaver/Hühnerhof: verwesendes Aas wird abgenagt, frei laufende Hennen werden geholt', () => {
  const g = boot(start({ clock: 11, knechte: 0 })), kf = g.Sim.kampf;
  if (g.Sim.kadaver) {
    shelterAll(g);
    const c = g.Sim.kadaver.add('kuh', -30, 44, { name: 'Alte Liesl', age: g.BALANCE.kadaver.rotAfter + 2 });
    assert.ok(c.rot);
    g.S().agents.forEach(a => { a.asleep = true; a.plan = [g.Sim.X.wait(1e6, 'Schläft')]; });
    kf.spawn('wolf', 2, { x: -44, z: 50 });
    assert.ok(g.run(120, () => c.gnawed) >= 0, 'die Wölfe fressen am Kadaver');
    assert.ok(g.run(200, () => !kf.threat()) >= 0, 'und ziehen satt ab');
  }
  if (g.Sim.hof) {
    const h = boot(start({ clock: 11, knechte: 0 })), hk = h.Sim.kampf;
    shelterAll(h);
    const st = h.put('huehnerstall', 0, 40);
    for (let i = 0; i < 4; i++) h.Sim.hof.addHen(st.id);
    h.S().agents.forEach(a => { a.asleep = true; a.plan = [h.Sim.X.wait(1e6, 'Schläft')]; });
    h.run(20); const n0 = h.S().hens.length; assert.ok(n0 >= 3 && h.S().hens.some(q => q.st === 'out'));
    const hen = h.S().hens.find(q => q.st === 'out');
    let went = false;
    hk.spawn('wolf', 2, { x: hen.x + 30, z: hen.z + 8 });
    h.run(60, () => { if (h.S().foes.some(f => dist(f, st) < 14)) went = true; return !hk.threat(); });
    assert.ok(went, 'die Wölfe kommen zum Hühnerhof (früher liefen sie daran vorbei)');
  }
});

test('Diebe und Söldner räumen das nächste Lager aus – auch die Almhütte der zweiten Alm', () => {
  const g = boot(start({ clock: 10, knechte: 0 })), kf = g.Sim.kampf, S = g.S();
  if (!g.BUILDINGS.almhuette) return;
  const p = g.findSpot('almhuette', 70, -20), hut = g.Sim.place('almhuette', p[0], p[1], 0, { free: true, instant: true });
  S.res.bergkaese = 10; S.agents.forEach(a => { a.asleep = true; a.plan = [g.Sim.X.wait(1e6, 'Schläft')]; });
  const d = g.Sim.doorOf(hut);
  const [f] = kf.spawn('dieb', 1, { x: d[0] + 6, z: d[1] + 14, goal: 'loot', from: 'wald' });
  assert.ok(g.run(60, () => f.state === 'loot') >= 0, 'der Dieb macht sich an einem Lager zu schaffen');
  assert.ok(dist(f, { x: d[0], z: d[1] }) < 4, 'und zwar an der Almhütte nebenan, nicht am fernen Almhaus');
  assert.ok(g.run(20, () => !!f.loot) >= 0); assert.ok(g.toasts.some(t => /Almhütte/.test(t)), g.toasts.slice(-1)[0]);
});

test('Jäger im Wolfsalarm fliehen nicht; am Feuer sammelt sich während eines Überfalls niemand', () => {
  const g = boot(start({ clock: 10 })), kf = g.Sim.kampf;
  if (g.Sim.nahrung && g.BUILDINGS.jagdhuette) {
    g.put('jagdhuette', -30, 40);
    assert.ok(g.run(60, () => g.Sim.nahrung.hunters().length > 0) >= 0, 'ein Jäger tritt an');
    const j = g.Sim.nahrung.hunters()[0], other = g.S().agents.find(a => a !== j && a.base === 'knecht' && !a.duty);
    other.x = j.x + 1; other.z = j.z + 1; other.plan = [g.Sim.X.wait(30, 'Steht herum')];
    kf.spawn('wolf', 2, { x: j.x + 9, z: j.z });
    let hid = false, jHid = false;
    g.run(6, () => { if (kf.isHiding(other)) hid = true; if (kf.isHiding(j)) jHid = true; return false; });
    assert.ok(hid, 'der Knecht daneben flieht'); assert.equal(jHid, false, 'der Jäger stellt sich den Wölfen');
  }
  if (!g.Sim.komfort) return;
  const fire = raid => {
    const h = boot(start({ clock: 20.9, season: 'sommer' }));
    const b = fireplace(h, 0, 14, true); h.Sim.komfort.setFire(b.id, true);
    if (raid) h.Sim.kampf.spawn('soeldner', 2, { warn: 500 });
    let n = 0; h.run(60, () => { n = Math.max(n, h.Sim.komfort.gathering()); return false; });
    return n;
  };
  assert.ok(fire(false) > 0, 'ohne Gefahr sitzt man abends am Feuer'); assert.equal(fire(true), 0, 'bei angekündigtem Überfall nicht');
});

test('Adler: wer ein Gewehr führt, kann ihn verscheuchen oder herunterholen', () => {
  if (!boot(ALM).Sim.hof) return;
  const real = Math.random, seq = v => { let i = 0; Math.random = () => v[Math.min(i++, v.length - 1)]; };
  const setup = () => {
    const g = boot(start({ clock: 10, res: { gewehr: 2, munition: 10, bretter: 60, proviant: 500 } }));
    g.put('waffenkammer', -24, 6); const st = g.put('huehnerstall', 0, 40); for (let i = 0; i < 3; i++) g.Sim.hof.addHen(st.id);
    g.run(3);
    const a = knechte(g)[0]; a.x = st.x + 3; a.z = st.z + 8; a.plan = [];
    g.Sim.kampf.muster(a.id); assert.equal(a.duty.arm, 'gewehr');
    g.Sim.hof.eagle({ x: st.x, z: st.z + 4, warn: 1e6 });
    const far = g.Sim.hof.eagleState(); assert.ok(far && far.st === 'circle' && far.h > 10);
    assert.equal(g.Sim.kampf.shootEagle(a), null, 'noch zu weit weg');
    a.duty.cd = 1e6; g.run(8); a.duty.cd = 0;   // er kreist jetzt über dem Hof
    return { g, a, kf: g.Sim.kampf };
  };
  try {
    // Fehlschuss: kostet Munition und verscheucht ihn für dieses Mal
    let { g, a, kf } = setup();
    const shots = []; g.Bus.on('kampf:shot', (from, to, hit) => shots.push([to.eagle, hit]));
    seq([0.99]); assert.equal(kf.shootEagle(a), 'miss'); Math.random = real;
    assert.equal(g.S().res.munition, 9); assert.deepEqual(shots, [[true, false]]);
    assert.equal(g.Sim.hof.eagleState(), null, 'er dreht ab'); assert.equal(kf.shootEagle(a), null);
    // Streifschuss: vertreibt ihn für lange Zeit
    ({ g, a, kf } = setup());
    seq([0, 0]); assert.equal(kf.shootEagle(a), 'fled'); Math.random = real;
    assert.ok(g.S().eagleT >= g.BALANCE.hof.eagleEvery[1] * 2, 'so schnell kommt keiner wieder: ' + g.S().eagleT);
    assert.ok(g.toasts.some(t => /gestreift/.test(t)));
    // Volltreffer: er fällt
    ({ g, a, kf } = setup());
    const ev = []; g.Bus.on('eagle:down', (e, by) => ev.push(by.name));
    seq([0, 0.95]); assert.equal(kf.shootEagle(a), 'down'); Math.random = real;
    assert.equal(g.S().eagle, null); assert.deepEqual(ev, [a.name]); assert.equal(g.Sim.stat('hof.adler'), 1);
    assert.ok(g.toasts.some(t => /vom Himmel geholt/.test(t)));
    // von selbst: der Wachposten schießt, sobald kein Feind am Boden ist – ohne Munition nicht
    ({ g, a, kf } = setup());
    const n0 = g.S().res.munition;
    assert.ok(g.run(40, () => g.S().res.munition < n0) >= 0, 'er schießt von selbst'); assert.ok(/Adler/.test(a.status), a.status);
    ({ g, a, kf } = setup()); g.S().res.munition = 0;
    g.run(15); assert.ok(!/Adler/.test(a.status)); assert.ok(g.Sim.hof.eagleState(), 'ohne Munition bleibt er unbehelligt');
    // auf Befehl
    ({ g, a, kf } = setup()); a.x += 60; a.duty.x = a.x; a.duty.z = a.z; a.duty.path = null;
    assert.equal(kf.order([a.id], { eagle: true }), 1); assert.equal(a.duty.mode, 'attack');
    assert.ok(g.run(40, () => g.S().res.munition < 10) >= 0, 'er läuft hin und schießt');
    g.Sim.hof.scareEagle(); g.run(12); assert.equal(a.duty.mode, 'guard', 'ist der Adler fort, hält er wieder Wache');
    assert.equal(kf.order([a.id], { eagle: true }), 0, 'ohne Adler kein Befehl');
    // der Jäger schießt mit dem eigenen Gewehr (keine Munition aus dem Vorrat)
    if (g.Sim.nahrung && g.BUILDINGS.jagdhuette) {
      const h = boot(start({ clock: 10 })); const st = h.put('huehnerstall', 0, 40); h.Sim.hof.addHen(st.id); h.put('jagdhuette', 6, 50);
      assert.ok(h.run(60, () => h.Sim.nahrung.hunters().length > 0) >= 0);
      const j = h.Sim.nahrung.hunters()[0]; j.x = st.x + 2; j.z = st.z + 8; j.plan = []; j.carry = null;
      h.Sim.hof.eagle({ x: st.x, z: st.z + 4, warn: 1e6 });
      let aimed = false; const shot = []; h.Bus.on('kampf:shot', (from, to) => { if (to.eagle) shot.push(from.name); });
      assert.ok(h.run(60, () => { if (j.status === 'Legt auf den Adler an') aimed = true; return shot.length > 0; }) >= 0, 'der Jäger schießt auf den Adler');
      assert.ok(aimed); assert.deepEqual(shot, [j.name]); assert.equal(h.S().res.munition, 0, 'ohne Munition aus dem Vorrat');
    }
    // der Turmwächter
    const t = boot(start({ clock: 10, res: { munition: 20, bretter: 60, proviant: 500 } })); const st = t.put('huehnerstall', 0, 40); t.Sim.hof.addHen(st.id); t.put('wachturm', 8, 46);
    assert.ok(t.run(200, () => t.Sim.kampf.towerManned()) >= 0);
    t.Sim.hof.eagle({ x: st.x, z: st.z + 4, warn: 1e6 });
    assert.ok(t.run(60, () => t.S().res.munition < 20) >= 0, 'der Turmwächter schießt auf den Adler');
  } finally { Math.random = real; }
});

test('Palisade: Wandstücke, die sich nur über Eck berühren, gelten als dichte Ecke – die Ansicht schließt sie (#45)', () => {
  const g = boot(start({ clock: 11, knechte: 0 })), K = g.Sim.kampf, o = { free: true, instant: true };
  let p = null; for (let r = 14; r < 60 && !p; r += 2) for (let a = 0; a < 6.2 && !p; a += 0.3) { const x = Math.round(Math.cos(a) * r / 2) * 2, z = Math.round(Math.sin(a) * r / 2) * 2; if ([[0, 0], [2, 2], [2, 0], [0, 2]].every(d => g.Sim.canPlace('palisade', x + d[0], z + d[1], 0, o).ok)) p = [x, z]; }
  assert.ok(p, 'freier Platz');
  const a = g.Sim.place('palisade', p[0], p[1], 0, o), b = g.Sim.place('palisade', p[0] + 2, p[1] + 2, 0, o);
  const D = q => JSON.stringify(K.wallCorners(q)); assert.equal(D(a), '[[1,1]]'); assert.equal(D(b), '[[-1,-1]]');
  g.Sim.place('palisade', p[0] + 2, p[1], 0, o); assert.equal(D(a), '[]', 'mit Eckstück schließt die Reihe gerade'); assert.equal(D(b), '[]');
});
