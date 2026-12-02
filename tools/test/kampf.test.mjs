// Kampfmodul: Wehrleute, Waffenkammer, Wachturm, Wölfe, Viehdiebe, Söldner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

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
