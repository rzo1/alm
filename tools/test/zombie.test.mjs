// Easter Egg „Unheimliche Nächte“ (Zombie Survival): Schalter, Wellen, Feuer, Wehrleute, Gefallene, Zählung, Niederlage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const start = extra => Object.assign({}, ALM, { mode: 'endless', seasons: true }, extra);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const zs = g => g.Sim.zombie;
const events = (g, names) => { const ev = []; for (const e of names) g.Bus.on(e, (a, b) => ev.push([e, a, b])); return ev; };
const toNight = g => assert.ok(g.run(900, () => g.Sim.isNight()) >= 0, 'es wird Nacht');
const toDay = g => assert.ok(g.run(400, () => !g.Sim.isNight()) >= 0, 'es wird Tag');
const repairAll = g => { g.S().res.bretter = 500; for (const b of g.S().buildings.slice()) g.Sim.repair(b.id); };
function fireplace(g, x, z) {
  const b = g.put('feuerstelle', x, z); b.lit = true;
  if (g.Sim.komfort) g.Sim.komfort.setFire(b.id, true);
  return b;
}

test('Daten und Zustand: standardmäßig aus, Felder angelegt', () => {
  const g = boot(start());
  assert.ok(g.BALANCE.zombie && g.BALANCE.zombie.kinds.schlurfer && g.BALANCE.zombie.kinds.laeufer && g.BALANCE.zombie.kinds.senner);
  assert.deepEqual(g.S().zombies, []); assert.equal(g.S().zombie.on, false);
  assert.equal(zs(g).enabled(), false); assert.equal(zs(g).night(), 0); assert.equal(zs(g).survived(), 0); assert.equal(zs(g).status(), '');
  assert.equal(zs(g).list(), g.S().zombies);
});

test('Ausgeschaltet: im normalen Endlosspiel erscheint über viele Nächte kein Untoter', () => {
  const g = boot(start({ clock: 18 }));
  g.S().kampf.next = 1e9; if (g.Sim.events) g.Sim.events.random(false);
  const ev = events(g, ['zombie:night', 'zombie:add', 'zombie:dusk', 'zombie:dawn']);
  let max = 0;
  g.run(720 * 5, () => { max = Math.max(max, g.S().zombies.length); return false; });
  assert.ok(g.S().day >= 5, 'fünf Tage vergangen');
  assert.equal(max, 0); assert.equal(ev.length, 0); assert.equal(zs(g).night(), 0);
  assert.ok(!g.toasts.some(t => /Untot|Sonne sinkt/.test(t)));
});

test('Eingeschaltet: Vorwarnung in der Dämmerung, Welle in der ersten Nacht, im Morgengrauen ist sie fort', () => {
  const g = boot(start({ clock: 19 }));
  assert.equal(zs(g).enable(true), true);
  const ev = events(g, ['zombie:dusk', 'zombie:night', 'zombie:add', 'zombie:dawn', 'zombie:gone']);
  assert.ok(g.run(60, () => ev.some(e => e[0] === 'zombie:dusk')) >= 0, 'Vorwarnung');
  assert.ok(g.toasts.some(t => /Die Sonne sinkt\. Verriegelt die Türen/.test(t)));
  assert.equal(g.S().zombies.length, 0, 'bei Tag ist niemand da');
  toNight(g);
  assert.ok(g.run(5, () => g.S().zombies.length > 0) >= 0, 'die ersten Untoten erscheinen sofort');
  const night = ev.find(e => e[0] === 'zombie:night');
  assert.deepEqual(night.slice(1), [1, zs(g).waveSize(1)]);
  assert.equal(zs(g).night(), 1);
  assert.ok(g.S().zombies.every(u => u.kind === 'schlurfer' && u.hp > 0 && Number.isFinite(u.x) && Number.isFinite(u.z)));
  assert.match(zs(g).status(), /^Nacht 1 – \d+ Untoter?e?$/);
  toDay(g);
  assert.equal(ev.filter(e => e[0] === 'zombie:add').length, zs(g).waveSize(1), 'die ganze Welle ist gekommen');
  assert.ok(g.run(15, () => g.S().zombies.length === 0) >= 0, 'im Tageslicht zerfallen sie');
  assert.deepEqual(ev.find(e => e[0] === 'zombie:dawn').slice(1), [1, 1]);
  assert.equal(ev.filter(e => e[0] === 'zombie:gone').length, zs(g).waveSize(1));
  assert.equal(zs(g).survived(), 1);
  g.run(200); assert.equal(g.S().zombies.length, 0, 'tagsüber bleibt die Alm ruhig');
  JSON.stringify(g.S());
});

test('Die Wellen wachsen von Nacht zu Nacht, später kommen zähere Arten', () => {
  const g = boot(start({ clock: 20.5 }));
  zs(g).enable(true); g.S().kampf.next = 1e9; if (g.Sim.events) g.Sim.events.random(false);
  fireplace(g, -8, 10);   // schützt das Almhaus, damit die Alm die Nächte übersteht
  const per = {}, kinds = new Set();
  g.Bus.on('zombie:add', u => { if (!u.risen) per[zs(g).night()] = (per[zs(g).night()] || 0) + 1; kinds.add(u.kind); });
  g.Bus.on('zombie:dawn', () => repairAll(g));
  for (let n = 1; n <= 4; n++) { toNight(g); toDay(g); g.S().res.bretter = 500; }
  assert.equal(zs(g).isOver(), false);
  for (let n = 1; n <= 4; n++) assert.equal(per[n], zs(g).waveSize(n), `Nacht ${n}`);
  assert.ok(per[1] < per[2] && per[2] < per[3] && per[3] < per[4], JSON.stringify(per));
  assert.ok(kinds.has('laeufer'), 'ab der dritten Nacht sind Läufer dabei');
  for (let n = 1; n < 30; n++) assert.ok(zs(g).waveSize(n + 1) >= zs(g).waveSize(n));
  assert.ok(zs(g).waveSize(100) <= g.BALANCE.zombie.max);
  // Mischung: erste Nacht nur Schlurfer, in Nacht 5 ein Untoter Senner
  const h = boot(start({ clock: 23 }));
  assert.ok(zs(h).wave(3, { night: 1, quiet: true }).every(u => u.kind === 'schlurfer'));
  const w5 = zs(h).wave(11, { night: 5, quiet: true }).map(u => u.kind);
  assert.equal(w5.filter(k => k === 'senner').length, 1); assert.ok(w5.includes('laeufer') && w5.includes('schlurfer'));
});

test('Feuer hält sie auf Abstand – ohne Feuer rütteln sie am Almhaus; der Untote Senner scheut es nicht', () => {
  for (const lit of [true, false]) {
    const g = boot(start({ clock: 22, knechte: 0, cows: 0, buildings: [{ type: 'almhaus', x: -8, z: -3, rot: 0 }] }));
    const alm = g.S().buildings[0], door = g.Sim.doorOf(alm), R = g.BALANCE.zombie.fireRadius;
    const fire = lit ? fireplace(g, door[0], door[1] + 7) : { x: door[0], z: door[1] + 7 };
    assert.ok(dist(fire, { x: door[0], z: door[1] }) < R - 2, 'die Tür liegt im Feuerschein');
    const w = zs(g).wave(4, { x: fire.x + 30, z: fire.z + 4, quiet: true });
    assert.equal(w.length, 4);
    let closest = 1e9;
    g.run(70, () => { for (const u of g.S().zombies) closest = Math.min(closest, dist(u, fire)); return false; });
    assert.equal(g.S().zombies.length, 4, 'noch ist Nacht');
    if (lit) {
      assert.ok(closest > R - 1.5, `sie bleiben draußen (nächster Abstand ${closest.toFixed(1)} m bei Schein ${R} m)`);
      assert.equal(g.Sim.hpOf(alm), 1, 'das Almhaus im Feuerschein bleibt heil');
      assert.ok(zs(g).nearFire(fire.x + 2, fire.z)); assert.equal(zs(g).nearFire(fire.x + R + 5, fire.z), null);
      const s = zs(g).wave(1, { kind: 'senner', x: fire.x + 22, z: fire.z, quiet: true })[0];
      let cs = 1e9; g.run(40, () => { cs = Math.min(cs, dist(s, fire)); return false; });
      assert.ok(cs < R - 3, `der Senner geht durchs Feuer (${cs.toFixed(1)} m)`);
    } else {
      assert.ok(g.Sim.hpOf(alm) < 1, 'ohne Feuer wird das Almhaus beschädigt');
      assert.ok(closest < R - 3);
    }
  }
});

test('Wehrleute besiegen die Untoten im Nahkampf und kehren auf ihren Posten zurück', () => {
  const g = boot(start({ clock: 22 }));
  assert.equal(g.Sim.kampf.muster('all'), 5);
  const wehr = g.Sim.kampf.wehr(), post = wehr.map(a => [a.x, a.z]);
  const cx = wehr.reduce((s, a) => s + a.x, 0) / wehr.length, cz = wehr.reduce((s, a) => s + a.z, 0) / wehr.length;
  const ev = events(g, ['zombie:dead', 'zombie:hurt', 'kampf:hit']);
  const w = zs(g).wave(2, { x: wehr[1].x + 6, z: wehr[1].z + 3, quiet: true });
  assert.equal(w.length, 2);
  assert.ok(g.run(90, () => g.S().zombies.length === 0) >= 0, 'beide Untoten sind erledigt');
  assert.equal(g.Sim.stat('zombie.erlegt'), 2); assert.equal(ev.filter(e => e[0] === 'zombie:dead').length, 2);
  assert.ok(ev.some(e => e[0] === 'kampf:hit' && e[1].duty && e[2].kind === 'schlurfer'), 'Treffer laufen über die Ereignisse des Kampfmoduls');
  assert.ok(g.S().agents.length >= 5, 'gegen zwei Schlurfer fällt niemand');
  g.run(25);
  assert.ok(wehr.every(a => a.duty && a.duty.k === 'wehr' && a.duty.mode === 'guard'), 'alle halten wieder Wache');
  wehr.forEach((a, i) => assert.ok(Math.hypot(a.x - post[i][0], a.z - post[i][1]) < 3, `${a.name} steht wieder am Posten`));
  assert.ok(Number.isFinite(cx + cz)); JSON.stringify(g.S());
});

test('Gewehre und Turmwächter schießen auf Untote; befohlener Angriff', () => {
  const g = boot(start({ clock: 12 }));
  g.put('waffenkammer', -24, 6); const turm = g.put('wachturm', 14, 30);
  g.S().res.gewehr = 2; g.S().res.munition = 80;
  assert.ok(g.run(300, () => g.S().agents.some(a => a.onTower)) >= 0, 'der Wächter steht auf dem Turm');
  g.S().clock = 22;
  const shots = []; g.Bus.on('kampf:shot', (a, u, hit) => shots.push([a, u, hit]));
  zs(g).wave(2, { x: turm.x + 20, z: turm.z + 6, quiet: true });
  assert.ok(g.run(120, () => g.S().zombies.length === 0) >= 0, 'der Turmwächter erledigt sie');
  assert.ok(shots.length > 0 && shots.every(s => s[0].onTower && s[1].kind === 'schlurfer'));
  assert.ok(g.S().res.munition < 80, 'Schüsse kosten Munition');
  // Aufgebot mit Gewehr, Angriff auf Befehl über die halbe Alm
  const sepp = g.S().agents.find(a => a.base === 'sepp');
  assert.equal(g.Sim.kampf.muster(sepp.id), 1); assert.equal(sepp.duty.arm, 'gewehr');
  const far = zs(g).wave(1, { x: sepp.x - 45, z: sepp.z - 30, quiet: true, kind: 'senner' })[0];
  assert.equal(zs(g).attack([sepp.id], far.id), 1);
  assert.equal(zs(g).attack([sepp.id], 99999), 0);
  const n0 = shots.length;
  assert.ok(g.run(120, () => shots.length > n0 && shots[shots.length - 1][0] === sepp) >= 0, 'Sepp rückt vor und schießt');
  assert.ok(far.hp < far.max || shots.slice(n0).some(s => !s[2]));
});

test('Schlafende im heilen Haus bleiben unversehrt – im aufgebrochenen Haus nicht', () => {
  const g = boot(start({ clock: 21.2 }));
  zs(g).enable(true);
  assert.ok(g.run(60, () => g.S().agents.every(a => a.asleep)) >= 0, 'alle schlafen');
  const n = g.S().agents.length; let hurt = 0;
  g.Bus.on('agent:hurt', () => hurt++);
  toDay(g);
  assert.equal(hurt, 0, 'niemand wurde angerührt'); assert.equal(g.S().agents.length, n);
  assert.ok(g.S().agents.every(a => a.hp === undefined));
  assert.ok(g.S().buildings.some(b => g.Sim.hpOf(b) < 1), 'an den Häusern haben sie gerüttelt');
  assert.ok(g.S().buildings.every(b => g.Sim.hpOf(b) >= g.BALANCE.zombie.razeTo - 0.01), 'eingerissen wird nichts');
  assert.equal(zs(g).survived(), 1);
  // Gegenprobe: eine aufgebrochene Hütte
  const h = boot(start({ clock: 22 }));
  assert.ok(h.run(60, () => h.S().agents.every(a => a.asleep)) >= 0);
  const hut = h.S().buildings.find(b => b.type === 'wohnhuette'), d = h.Sim.doorOf(hut);
  h.Sim.damage(hut.id, 0.6, 'test');
  let hit = 0; h.Bus.on('agent:hurt', (a, cause) => { if (cause === 'zombie' && a.home === hut.id) hit++; });
  h.Sim.zombie.wave(3, { x: d[0] + 6, z: d[1] + 8, quiet: true });
  assert.ok(h.run(60, () => hit > 0) >= 0, 'die Schlafenden werden herausgezerrt');
});

test('Ein Gefallener steht in der nächsten Nacht wieder auf, ein Bestatteter nicht', () => {
  const g = boot(start({ clock: 21.5 }));
  zs(g).enable(true); fireplace(g, -8, 10);
  toNight(g); g.run(1);
  const [a, b] = g.S().agents.filter(q => q.base === 'knecht');
  const ev = events(g, ['zombie:fallen', 'zombie:risen', 'zombie:buried']);
  g.Sim.kampf.hurtAgent(a, 999, 'zombie'); g.Sim.kampf.hurtAgent(b, 999, 'zombie');
  assert.deepEqual(zs(g).fallen().map(f => f.name).sort(), [a.name, b.name].sort());
  const before = g.S().res.bretter;
  assert.equal(zs(g).bury(b.id), true); assert.equal(zs(g).bury(b.id), false);
  assert.equal(g.S().res.bretter, before - g.BALANCE.zombie.buryCost.bretter);
  assert.equal(g.S().zombie.graves.length, 1); assert.equal(g.Sim.stat('zombie.bestattet'), 1);
  toDay(g); assert.equal(ev.filter(e => e[0] === 'zombie:risen').length, 0, 'in derselben Nacht steht noch niemand auf');
  repairAll(g);
  g.S().clock = g.Sim.nightFrom() - 0.1;   // gleich wieder Abend: sonst tragen die Bewohner (Kadaver-Modul) den Toten tagsüber zu Grabe
  toNight(g); g.run(1);
  const risen = ev.filter(e => e[0] === 'zombie:risen');
  assert.equal(risen.length, 1); assert.equal(risen[0][1].name, a.name); assert.equal(risen[0][2].aid, a.id);
  assert.ok(g.S().zombies.some(u => u.risen && u.name === a.name));
  assert.equal(zs(g).fallen().length, 0);
  assert.ok(g.toasts.some(t => t.includes(a.name) && /steht als Untoter wieder auf/.test(t)));
  // ohne Bretter kein Grab
  const c = g.S().agents.find(q => q.base === 'knecht'); g.Sim.kampf.hurtAgent(c, 999, 'zombie'); g.S().res.bretter = 0;
  assert.equal(zs(g).bury(c.id), false); assert.equal(zs(g).fallen().length, 1);
});

test('Mit Kadaver-Modul entscheidet dessen Liste über die Auferstehung', () => {
  const g = boot(start({ clock: 21.5 }));
  zs(g).enable(true); fireplace(g, -8, 10);
  toNight(g); g.run(1);
  const [a, b] = g.S().agents.filter(q => q.base === 'knecht');
  g.Sim.kampf.hurtAgent(a, 999, 'zombie'); g.Sim.kampf.hurtAgent(b, 999, 'zombie');
  const corpses = [{ id: 71, agent: a.id, name: a.name, x: a.x + 1, z: a.z }], removed = [];   // b ist schon bestattet
  g.Sim.kadaver = { list: () => corpses, remove: id => { removed.push(id); corpses.splice(corpses.findIndex(k => k.id === id), 1); } };
  assert.deepEqual(zs(g).fallen().map(f => f.name), [a.name]);
  const risen = []; g.Bus.on('zombie:risen', u => risen.push(u));
  toDay(g); repairAll(g); toNight(g); g.run(1);
  assert.deepEqual(risen.map(u => u.name), [a.name]); assert.deepEqual(removed, [71]);
  assert.equal(g.S().zombie.fallen.length, 0);
});

test('Die Zählung der überstandenen Nächte stimmt und übersteht Speichern und Laden', () => {
  const g = boot(start({ clock: 20.5 }));
  zs(g).enable(true); fireplace(g, -8, 10);
  g.Bus.on('zombie:dawn', () => repairAll(g));
  for (let n = 1; n <= 2; n++) { toNight(g); assert.equal(zs(g).night(), n); assert.equal(zs(g).survived(), n - 1); toDay(g); g.run(1); assert.equal(zs(g).survived(), n); }
  assert.equal(zs(g).best(), 2); assert.match(zs(g).status(), /^2 Nächte überstanden$/);
  toNight(g); g.run(8);
  assert.ok(g.S().zombies.length > 0);
  const json = g.Sim.serialize(), count = g.S().zombies.length;
  const h = boot(start());
  zs(h).prefer(false);
  h.Sim.load(json);
  assert.equal(zs(h).enabled(), true, 'der Stand merkt sich den Modus, egal wie der Schalter steht');
  assert.equal(zs(h).survived(), 2); assert.equal(zs(h).night(), 3); assert.equal(h.S().zombies.length, count);
  assert.match(zs(h).status(), /^Nacht 3 – \d+ Untote$/);
  h.Bus.on('zombie:dawn', () => repairAll(h));
  toDay(h); h.run(20);
  assert.equal(zs(h).survived(), 3); assert.equal(h.S().zombies.length, 0);
  // umgekehrt: ein Stand ohne Modus bleibt ohne, auch wenn der Schalter inzwischen an ist; alte Stände bekommen die Felder nachgetragen
  const k = boot(start()), old = JSON.parse(k.Sim.serialize()); delete old.zombie; delete old.zombies;
  zs(k).prefer(true); k.Sim.load(JSON.stringify(old));
  assert.equal(zs(k).enabled(), false); assert.deepEqual(k.S().zombies, []); assert.equal(k.S().zombie.survived, 0);
  k.Sim.load(k.Sim.serialize()); assert.equal(zs(k).enabled(), false);
});

test('Niederlage: steht niemand mehr, ist die Alm gefallen – danach kommt nichts mehr', () => {
  const g = boot(start({ clock: 21.5, knechte: 0 }));
  zs(g).enable(true);
  const ev = events(g, ['zombie:over', 'zombie:night', 'zombie:dawn']);
  toNight(g);
  assert.ok(g.run(60, () => g.S().agents.every(a => a.asleep)) >= 0);
  const alm = g.S().buildings.find(b => b.type === 'almhaus'), d = g.Sim.doorOf(alm);
  g.Sim.damage(alm.id, 0.6, 'test');
  zs(g).wave(8, { x: d[0] + 5, z: d[1] + 8, quiet: true });
  assert.ok(g.run(100, () => zs(g).isOver()) >= 0, 'Vroni und Sepp liegen am Boden – verloren');
  const over = ev.find(e => e[0] === 'zombie:over');
  assert.deepEqual(over.slice(1), [0, 1]);
  assert.match(zs(g).status(), /Die Alm ist gefallen – 0 Nächte überstanden/);
  assert.ok(g.toasts.some(t => /Die Alm ist gefallen/.test(t)));
  assert.equal(g.S().agents.filter(a => a.base === 'vroni' || a.base === 'sepp').length, 2, 'Vroni und Sepp sterben nicht');
  const nightsBefore = ev.filter(e => e[0] === 'zombie:night').length;
  g.run(720 * 2);
  assert.equal(g.S().zombies.length, 0);
  assert.equal(ev.filter(e => e[0] === 'zombie:night').length, nightsBefore, 'keine weiteren Nächte');
  assert.equal(ev.filter(e => e[0] === 'zombie:dawn').length, 0); assert.equal(zs(g).survived(), 0);
  const h = boot(start()); h.Sim.load(g.Sim.serialize()); assert.equal(zs(h).isOver(), true);
});

test('Schalter: neue Endlosspiele übernehmen ihn – Tutorial und Titelbild sind nie betroffen', () => {
  const g = boot(null);
  zs(g).prefer(true);
  for (const id of ['tutorial', 'menu']) {
    g.Sim.newGame(g.MISSIONS[id]);
    assert.equal(zs(g).enabled(), false, id); assert.equal(g.S().zombie.on, false);
    const frozen = g.S().frozenClock; g.S().frozenClock = false; g.S().clock = 20;
    let max = 0; g.run(500, () => { max = Math.max(max, g.S().zombies.length); return false; });
    assert.equal(max, 0, id + ': keine Untoten'); assert.equal(zs(g).night(), 0); assert.equal(zs(g).status(), '');
    g.S().frozenClock = frozen;
  }
  assert.deepEqual(zs(g).wave(3), [], 'im Titelbild wirkt auch der direkte Auslöser nicht');
  g.Sim.newGame(g.MISSIONS.endlos);
  assert.equal(zs(g).enabled(), true); assert.match(zs(g).status(), /erste Nacht/);
  // nach einer Mission ins Endlosspiel gewechselt: der Modus bleibt aus
  g.Sim.newGame(g.MISSIONS.tutorial); g.Sim.goEndless(); assert.equal(zs(g).enabled(), false);
  zs(g).prefer(false); g.Sim.newGame(g.MISSIONS.endlos); assert.equal(zs(g).enabled(), false);
});

test('Im Modus laufen die Uhren für Überfälle und Katastrophen langsamer', () => {
  const run = on => { const g = boot(start({ clock: 8 })); zs(g).enable(on); const k0 = g.S().kampf.next, e0 = g.S().ev ? g.S().ev.cool : 0; g.run(100); return [k0 - g.S().kampf.next, g.S().ev ? e0 - g.S().ev.cool : 0]; };
  const off = run(false), on = run(true);
  assert.ok(Math.abs(off[0] - 100) < 1, String(off[0]));
  assert.ok(on[0] > 30 && on[0] < 50, `Überfälle: ${on[0].toFixed(1)} statt 100`);
  if (off[1] > 0) assert.ok(on[1] < off[1] * 0.6, `Ereignisse: ${on[1].toFixed(1)} statt ${off[1].toFixed(1)}`);
});

test('Issue 10: Der Turmwächter meldet auch Untote – mit „selbst Sturm läuten“ bietet er alle auf, sonst sagt er Bescheid', () => {
  for (const auto of [false, true]) {
    const g = boot(start({ clock: 20, knechte: 4 })), kf = g.Sim.kampf, S = g.S();
    const t = g.put('wachturm', 14, 30);
    assert.ok(g.run(300, () => kf.towerManned()) >= 0, 'der Wächter steht oben');
    S.clock = 23; g.run(120, () => S.agents.filter(a => !a.onTower).every(a => a.asleep));
    assert.equal(kf.setSturm(t.id, auto), true);
    const ev = []; g.Bus.on('kampf:towerAlarm', (kind, self) => ev.push([kind, self]));
    assert.ok(zs(g).wave(3, { x: 40, z: 40 }).length === 3);
    assert.deepEqual(ev, [['zombie', auto]], 'der Wächter meldet die Untoten genau einmal');
    if (auto) { assert.equal(kf.alarmed(), true, 'er läutet selbst Sturm'); assert.ok(kf.wehr().length >= 1, 'die Wehrfähigen greifen zu den Waffen'); }
    else { assert.equal(kf.alarmed(), false); assert.ok(g.toasts.some(x => /läute Sturm/.test(x)), 'er meldet es'); }
    // eine zweite Welle derselben Nacht löst keinen zweiten Alarm aus, solange noch Untote da sind
    zs(g).wave(2, { x: 42, z: 40 }); g.run(3); assert.equal(ev.length, 1);
  }
});
