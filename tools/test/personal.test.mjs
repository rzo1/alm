// Personal: einem Betrieb lassen sich mehrere Leute zuteilen oder alle abziehen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const big = extra => { const g = boot(Object.assign({}, ALM, { knechte: 0, res: { taler: 100, bretter: 60, proviant: 5000 } }, extra)); for (let i = 0; i < 3; i++) g.put('wohnhuette', -60 + i * 12, 40); return g; };
const fill = g => assert.ok(g.run(600, () => g.S().agents.length >= g.Sim.housing().cap) >= 0, 'alle Betten belegt');

test('Personal: drei Holzknechte schaffen deutlich mehr als einer', () => {
  const rate = n => {
    const g = big(); fill(g);
    const hf = g.S().buildings.find(b => b.type === 'holzfaeller');
    assert.equal(g.Sim.maxStaff(hf), 3);
    assert.equal(g.Sim.setStaff(hf.id, n), true);
    g.run(20); assert.equal(g.Sim.crewOf(hf).length, n, 'Kopfzahl ' + n);
    assert.equal(new Set(g.Sim.crewOf(hf).map(a => a.id)).size, n);
    const b0 = g.Sim.stat('produced.bretter'); g.S().clock = 8; g.run(240);
    return g.Sim.stat('produced.bretter') - b0;
  };
  const one = rate(1), three = rate(3);
  assert.ok(three >= one * 2, `3 Leute: ${three} Bretter, 1 Mann: ${one}`);
});

test('Personal: jeder Betrieb bekommt erst einen Arbeiter, bevor Zusatzstellen besetzt werden', () => {
  const g = boot(Object.assign({}, ALM, { knechte: 2 }));   // Vroni, Sepp, zwei Knechte für vier Betriebe
  const S = g.S(), hf = S.buildings.find(b => b.type === 'holzfaeller');
  g.Sim.setStaff(hf.id, 3); g.run(10);
  for (const t of ['holzfaeller', 'stall', 'sennerei', 'sudhuette']) assert.ok(S.buildings.find(b => b.type === t).worker, t + ' ist besetzt');
  assert.equal(g.Sim.crewOf(hf).length, 1, 'für die Zusatzstellen ist niemand übrig');
});

test('Personal: Leute abziehen, Betrieb ruhen lassen und wieder aufnehmen', () => {
  const g = big(); fill(g);
  const S = g.S(), hf = S.buildings.find(b => b.type === 'holzfaeller');
  g.Sim.setStaff(hf.id, 3); g.run(20);
  const crew = g.Sim.crewOf(hf).map(a => a.id);
  g.Sim.setStaff(hf.id, 1);
  assert.equal(g.Sim.crewOf(hf).length, 1); assert.equal(g.Sim.crewOf(hf)[0].id, crew[0], 'wer zuerst da war, bleibt');
  assert.ok(S.agents.filter(a => crew.includes(a.id) && a.job !== hf.id).every(a => !a.carry), 'Abgezogene tragen nichts mehr');
  assert.equal(Object.keys(S.holds).length <= 1, true, 'vorgemerkte Bäume sind wieder frei');
  g.Sim.setStaff(hf.id, 0); g.run(15);
  assert.equal(hf.worker, null); assert.equal(g.Sim.crewOf(hf).length, 0, 'der Betrieb ruht, niemand wird zugeteilt');
  const b0 = g.Sim.stat('produced.bretter'); g.run(60); assert.equal(g.Sim.stat('produced.bretter'), b0);
  g.Sim.setStaff(hf.id, 2); g.run(15); assert.equal(g.Sim.crewOf(hf).length, 2);
  assert.equal(g.Sim.setStaff(hf.id, 99), true); assert.equal(g.Sim.staffOf(hf), 3, 'mehr als die Höchstzahl geht nicht');
  const keller = S.buildings.find(b => b.type === 'kaesekeller'); assert.equal(g.Sim.setStaff(keller.id, 2), false, 'ein Betrieb ohne Arbeiter nimmt kein Personal');
});

test('Personal: fällt der erste Arbeiter aus, rückt ein Kollege nach; Stall, Sennerei und Sudhütte arbeiten zu zweit', () => {
  const g = big(); fill(g);
  const S = g.S();
  for (const t of ['stall', 'sennerei', 'sudhuette']) g.Sim.setStaff(S.buildings.find(b => b.type === t).id, 2);
  g.run(30);
  for (const t of ['stall', 'sennerei', 'sudhuette']) assert.equal(g.Sim.crewOf(S.buildings.find(b => b.type === t)).length, 2, t);
  const sen = S.buildings.find(b => b.type === 'sennerei');
  assert.equal(S.agents.find(a => a.base === 'vroni').job, sen.id, 'Vroni bleibt Sennerin');
  const st = S.buildings.find(b => b.type === 'stall'), first = st.worker, second = st.crew[0];
  S.agents.splice(S.agents.findIndex(a => a.id === first), 1);   // der Hirte ist fort
  g.run(5);
  assert.equal(st.worker, second, 'der zweite Hirte übernimmt');
  S.clock = 8; const m0 = g.Sim.stat('produced.milch'), k0 = g.Sim.stat('produced.kaese'), s0 = g.Sim.stat('produced.sirup');
  g.run(400);
  assert.ok(g.Sim.stat('produced.milch') > m0 && g.Sim.stat('produced.kaese') > k0 && g.Sim.stat('produced.sirup') > s0, 'alle drei Ketten laufen');
  for (const k of Object.keys(S.res)) assert.ok(Number.isFinite(S.res[k]) && S.res[k] >= 0, k + ' = ' + S.res[k]);
  g.Sim.load(g.Sim.serialize()); g.run(30);
  assert.equal(g.Sim.crewOf(g.S().buildings.find(b => b.type === 'sennerei')).length, 2, 'übersteht Speichern und Laden');
});

test('Personal: Schaden und Abriss geben die ganze Mannschaft frei', () => {
  const g = big(); fill(g);
  const S = g.S(), hf = S.buildings.find(b => b.type === 'holzfaeller');
  g.Sim.setStaff(hf.id, 3); g.run(20);
  const crew = g.Sim.crewOf(hf).map(a => a.id);
  g.Sim.damage(hf.id, 0.7, 'test');
  assert.ok(S.agents.filter(a => crew.includes(a.id)).every(a => a.job !== hf.id)); assert.equal(g.Sim.crewOf(hf).length, 0);
  g.Sim.repair(hf.id); g.run(10); assert.equal(g.Sim.crewOf(hf).length, 3, 'nach der Reparatur ist wieder voll besetzt');
  g.Sim.demolish(hf.id); assert.ok(S.agents.every(a => a.job !== hf.id));
});

test('Personal: Fischer, Jäger, Küche und Gasthaus arbeiten auch zu zweit sauber', () => {
  const g = boot(Object.assign({}, ALM, { knechte: 0, mode: 'tutorial', res: { taler: 200, bretter: 200, proviant: 5000, mehl: 80, ei: 40, milch: 20 } }));
  for (let i = 0; i < 4; i++) g.put('wohnhuette', -60 + i * 12, 40);
  const S = g.S(), B = {};
  for (const [t, x, z] of [['fischer', 44, 0], ['jagdhuette', -50, 30], ['kueche', -8, 14], ['wirtshaus', -30, 60]]) { B[t] = g.put(t, x, z); assert.equal(g.Sim.maxStaff(B[t]), 2, t); g.Sim.setStaff(B[t].id, 2); }
  assert.ok(g.run(900, () => Object.values(B).every(b => g.Sim.crewOf(b).length === 2)) >= 0, 'alle vier doppelt besetzt: ' + Object.keys(B).map(t => t + '=' + g.Sim.crewOf(B[t]).length).join(' '));
  if (g.Sim.gaeste) { g.Sim.gaeste.enable(true); g.Sim.gaeste.spawn(4, { arrived: true, goal: 'einkehr' }); }
  S.clock = 7;
  for (let d = 0; d < 6; d++) {
    g.run(300);
    for (const k of Object.keys(S.res)) assert.ok(Number.isFinite(S.res[k]) && S.res[k] >= -1e-9, `${k} = ${S.res[k]}`);
    for (const a of S.agents) assert.ok(Number.isFinite(a.x) && Number.isFinite(a.z), a.name + ' steht irgendwo');
    if (d === 2) g.Sim.load(g.Sim.serialize());
  }
  assert.ok(g.Sim.stat('produced.forelle') > 0, 'Forellen'); assert.ok(g.Sim.stat('produced.wildbret') > 0, 'Wildbret'); assert.ok(g.Sim.stat('cooked') > 0, 'gekocht');
  for (const t of Object.keys(B)) { const b = g.S().buildings.find(q => q.id === B[t].id), crew = g.Sim.crewOf(b); assert.equal(crew.length, 2, t); assert.notEqual(crew[0].id, crew[1].id); }
  // nachts schlafen auch die Zweitkräfte
  assert.ok(g.run(900, () => g.Sim.isNight()) >= 0); assert.ok(g.run(200, () => g.S().agents.filter(a => !a.duty).every(a => a.asleep)) >= 0, 'Nachtruhe: ' + g.S().agents.filter(a => !a.asleep).map(a => a.name + ':' + a.status).join(' | '));
});

test('Käsekeller: zurückgehaltener Jungkäse bleibt im Vorrat', () => {
  const g = boot(Object.assign({}, ALM, { cows: 0, res: { kaese: 6, proviant: 5000 }, buildings: ALM.buildings.filter(b => b.type !== 'sennerei') }));
  g.Sim.setKeepKaese(4); g.run(5);
  const kel = g.S().buildings.find(b => b.type === 'kaesekeller');
  assert.equal(g.S().res.kaese, 4); assert.equal(kel.slots.length, 2);
  g.Sim.setKeepKaese(0); g.run(5); assert.equal(g.S().res.kaese, 0); assert.equal(kel.slots.length, 6);
  g.Sim.load(g.Sim.serialize()); assert.equal(g.S().keepKaese, 0);
});
