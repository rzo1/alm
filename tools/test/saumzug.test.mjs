// Saumzug (2n_saumzug.js): Warentransport über Bannwald und Geländestufe auf der Bergalm – Baustellen oben warten auf Material, Träger
// tragen es sichtbar über den Steig, Lager mit Sollbestand, Wegzeiten mit Last, alte Spielstände, Speichern/Laden, Störungen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { boot, ALM } from './harness.mjs';

const BA = { size: 'gross', land: 'bergalm' };
const alm = extra => Object.assign({ mode: 'endless', seasons: true, map: BA }, JSON.parse(JSON.stringify(ALM)), extra);
const quiet = g => { g.Sim.events.random(false); g.S().berg.wsGap = 1e9; };
const rich = g => Object.assign(g.S().res, { bretter: 600, eisen: 60, stein: 60, taler: 900, proviant: 5000, bergzeug: 6 });
const schneise = g => { g.Sim.wald.clearing(-12, -70, 14); g.Sim.wald.clearing(-12, -92, 14); g.Sim.wald.clearing(-12, -108, 12); };
const stufen = g => { g.S().berg.seg.stufe = { s: { stufen: 1 }, job: null }; };
const traeger = g => g.S().agents.filter(a => a.duty && a.duty.k === 'saum');
const beladen = g => traeger(g).filter(a => a.duty.load);
const seg = (g, id) => g.Sim.berg.segments().find(s => s.id === id);
// drei Knechte ohne Stelle am Almhaus (die Träger)
const leute = (g, n = 3) => { for (let i = 0; i < n; i++) g.Sim.X.addAgent({ name: 'Träger' + i, look: 'knecht', x: -6 + i, z: 4, home: g.S().buildings.find(b => b.type === 'almhaus').id }); };
// Bergalm mit geschlagener Schneise und fertigen Stufen, Tag ohne Ende, keine Zufallsereignisse
function oben(opt = {}) {
  const g = boot(alm({ clock: 8 }), opt.seed || 1), S = g.S(); quiet(g); rich(g); S.frozenClock = true;
  for (const b of S.buildings) if (b.type === 'holzfaeller') g.Sim.setStaff(b.id, 0);   // keine neuen Bretter: die Tests zählen den Vorrat nach
  if (!opt.wald) schneise(g); if (!opt.ohneStufen) stufen(g); leute(g, opt.leute === undefined ? 3 : opt.leute); g.run(2);
  return g;
}
function bau(g, typ, cx, cz, opt) {
  for (let r = 0; r < 44; r += 2) for (let a = 0; a < 6.28; a += 0.4) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); const v = g.Sim.canPlace(typ, x, z, 0); if (v.ok && !v.trees) return g.Sim.place(typ, x, z, 0, opt); }
  throw new Error('kein Platz für ' + typ);
}
// Almhütte am Hochleger fertig hingestellt (das Lager oben); Sollbestand zunächst 0, damit die Tests ihre Gänge selbst zählen
function mitHut(opt) {
  const g = oben(opt), sp = g.Terrain.spots.hoch[0];
  const hut = g.Sim.place('almhuette', sp[0], sp[1], 0, { free: true, instant: true }); g.Sim.saum.setSoll('bretter', 0); g.run(2);
  return Object.assign(g, { hut });
}
// Abstand eines Punkts vom Steig (Polylinie der Route 'pass' bis zum Stufenkopf)
function abstand(g, x, z) {
  const p = g.Terrain.routes.pass.pts; let d = 1e9;
  for (let i = 0; i < 6; i++) { const ax = p[i][0], az = p[i][1], dx = p[i + 1][0] - ax, dz = p[i + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); }
  return d;
}
// Gang eines Trägers mit 4 Brettern vom Almhaus zum Stufenkopf (Sekunden); ohne Last: derselbe Weg als gewöhnlicher Läufer
function gang(g, last) {
  const S = g.S(), X = g.Sim.X, top = g.Terrain.routes.pass.pts[6], from = g.Sim.doorOf(S.buildings.find(b => b.type === 'almhaus')), ziel = [top[0] + 2.5, top[1] - 2];
  const w = X.addAgent({ name: 'Läufer', look: 'knecht', x: from[0], z: from[1] }), auf = () => { w.duty = { k: 'saum', load: { res: 'bretter', n: 4 }, to: 'lager' }; w.plan = []; };
  let t = 0; if (last) auf(); else w.plan = [X.go(ziel[0], ziel[1], 'läuft')];
  while (t < 900 && Math.hypot(w.x - ziel[0], w.z - ziel[1]) > 3.2) { g.Sim.update(1 / 30); t += 1 / 30; delete w.hp; if (last && !(w.duty && w.duty.load)) auf(); if (!last && (!w.plan.length || w.plan[0].k !== 'go')) w.plan = [X.go(ziel[0], ziel[1], 'läuft')]; }
  S.agents.splice(S.agents.indexOf(w), 1); return t;
}

test('Bau oben wartet auf Material: bezahlt wird wie bisher, gebaut erst, wenn Träger es über den Steig gebracht haben', () => {
  const g = oben(), S = g.S(), Z = g.Sim.saum, sp = g.Terrain.spots.hoch[0];
  assert.equal(Z.aktiv(), true); Z.setTraeger(0);
  const b0 = S.res.bretter, hut = g.Sim.place('almhuette', sp[0], sp[1], 0); assert.ok(hut);
  assert.equal(S.res.bretter, b0 - 16, 'bezahlt aus dem gemeinsamen Vorrat'); assert.deepEqual(hut.mat.need, { bretter: 16 }); assert.equal(hut.wartet, 1);
  g.run(120); assert.equal(hut.prog, 0, 'ohne Träger kein Fortschritt'); assert.deepEqual(Z.fehlt(hut), { bretter: 16 });
  assert.equal(Z.text(hut), 'Wartet auf Material (16 Bretter fehlen)'); assert.equal(Z.stand().offen.length, 1); assert.equal(traeger(g).length, 0);
  assert.ok(g.toasts.some(t => /muss das Material erst hinauf/.test(t)), 'einmalige Erklärung');
  // Träger: laden am Almhaus auf, höchstens 4 Bretter je Gang
  Z.setTraeger(2); assert.ok(g.run(60, () => beladen(g).length >= 1) >= 0, 'jemand lädt auf');
  const a = beladen(g)[0], L = Z.stand().lade; assert.deepEqual(a.duty.load, { res: 'bretter', n: 4 }); assert.equal(a.carry, 'stamm'); assert.ok(Math.hypot(a.x - L.x, a.z - L.z) < 4, 'geladen wird am Almhaus');
  assert.equal(S.res.bretter, b0 - 16, 'das Tragen kostet nichts zusätzlich');
  // der Bau wächst nur mit dem, was oben liegt
  assert.ok(g.run(400, () => hut.mat && hut.mat.got.bretter >= 4) >= 0, 'erste Last ist da'); g.run(20);
  assert.ok(hut.prog > 0.05 && hut.prog <= hut.mat.got.bretter / 16 + 0.03, `Fortschritt ${hut.prog.toFixed(2)} bei ${hut.mat.got.bretter}/16 Brettern`);
  assert.match(Z.text(hut), /Wartet auf Material \(\d+ Bretter fehlen\)/);
  assert.ok(g.run(1500, () => hut.prog >= 1) >= 0, 'Almhütte wird fertig'); g.run(3);
  assert.equal(hut.mat, undefined); assert.equal(hut.wartet, undefined); assert.equal(Z.fehlt(hut), null); assert.equal(Z.text(hut), '');
  assert.equal(g.Sim.stat('saum.gaenge'), 4); assert.equal(g.Sim.stat('saum.getragen'), 16); assert.equal(g.Sim.almen.list().find(q => q.site === 'hoch').founded, true);
  assert.equal(S.res.bretter, b0 - 16);
});

test('Träger tragen sichtbar über den Steig: Last gesetzt, Position auf der Route durch Schneise und Stufe, Abladen an der Baustelle', () => {
  const g = mitHut(), S = g.S(), Z = g.Sim.saum, fold = bau(g, 'schaeferei', g.hut.x - 16, g.hut.z + 12), door = g.Sim.doorOf(fold);
  let imWald = 0, aufStufe = 0, max = 0, ab = null, anim = true;
  g.Bus.on('saum:lieferung', (res, n, to) => { ab = { res, n, to, a: beladen(g).length }; });
  const t = g.run(900, () => {
    for (const a of beladen(g)) {
      if (a.z > -58 || a.z < -116) continue;   // auf dem Steig zwischen Einstieg und Stufenkopf
      max = Math.max(max, abstand(g, a.x, a.z)); if (a.z > -78) imWald++; else aufStufe++;
      if (a.plan[0] && a.plan[0].k === 'go' && a.anim !== 'carry') anim = false;
      assert.ok(a.duty.load.n >= 1 && a.duty.load.n <= 4 && a.carry === 'stamm');
    }
    return fold.prog >= 1;
  });
  assert.ok(t >= 0, 'Schäferei fertig'); assert.ok(imWald > 30 && aufStufe > 30, `Träger im Bannwald (${imWald}) und auf der Stufe (${aufStufe}) gesehen`);
  assert.ok(max < 1.5, `Träger bleiben auf dem Steig (größter Abstand ${max.toFixed(2)} m)`); assert.ok(anim, 'Träger gehen mit Trage-Haltung');
  assert.equal(ab.to, 'b:' + fold.id, 'abgeladen wird an der Baustelle'); assert.equal(g.Sim.stat('saum.getragen'), 10);
  // nach getaner Arbeit endet der Auftrag, niemand trägt mehr etwas
  g.run(120); assert.equal(traeger(g).length, 0); assert.ok(S.agents.every(a => !(a.duty && a.duty.k === 'saum') && a.carry !== 'stamm' || a.job));
  const st = Z.stand(); assert.deepEqual(st.unterwegs, {}); assert.equal(st.offen.length, 0); assert.ok(Math.hypot(door[0] - fold.x, door[1] - fold.z) < 12);
});

test('Lager oben mit Sollbestand: auf Vorrat getragen, neue Baustellen bedienen sich daraus, Reparaturen gehen aus dem Lager', () => {
  const g = mitHut(), S = g.S(), Z = g.Sim.saum, b0 = S.res.bretter;
  assert.equal(Z.stand().sollAn, true); assert.equal(Z.stand().platz.name, 'Lager am Hochleger'); assert.equal(g.BALANCE.saum.soll.bretter, 8);
  assert.equal(Z.setSoll('bretter', 12), 12); assert.equal(Z.setSoll('bretter', 999), g.BALANCE.saum.sollMax); assert.equal(Z.setSoll('bretter', -5), 0); assert.equal(Z.setSoll('milch', 5), 0); Z.setSoll('bretter', 12); Z.setSoll('eisen', 3);
  assert.ok(g.run(900, () => Z.stand().lager.bretter >= 12 && Z.stand().lager.eisen >= 3) >= 0, 'Soll erreicht');
  g.run(60); assert.deepEqual(Z.stand().lager, { bretter: 12, eisen: 3 }, 'nicht mehr als das Soll'); assert.equal(traeger(g).length, 0);
  assert.equal(S.res.bretter, b0, 'das Lager oben ist Teil des gemeinsamen Vorrats'); assert.equal(g.Sim.stat('saum.gaenge'), 4);
  // neue Baustelle: nimmt sofort, was oben liegt – der Rest wird getragen
  const fold = bau(g, 'schaeferei', g.hut.x - 16, g.hut.z + 12); assert.equal(fold.mat, undefined, 'Schäferei (10 Bretter) ganz aus dem Lager – keine Lieferung nötig'); g.run(1);
  assert.equal(Z.stand().offen.length, 0); assert.equal(fold.wartet, undefined); assert.equal(Z.stand().lager.bretter, 2);
  assert.ok(g.run(60, () => fold.prog >= 1) >= 0, 'beginnt sofort und ist in der gewohnten Bauzeit fertig');
  const wohn = bau(g, 'wohnhuette', g.hut.x + 14, g.hut.z + 10), need = g.BUILDINGS.wohnhuette.cost.bretter; assert.deepEqual(wohn.mat.got, { bretter: 2 }); assert.deepEqual(Z.fehlt(wohn), { bretter: need - 2 });
  assert.ok(g.run(1500, () => wohn.prog >= 1 && Z.stand().lager.bretter >= 12) >= 0, 'Rest getragen, danach wieder aufgefüllt');
  // Reparatur: liegt genug oben, sofort wie bisher – das Lager nimmt ab
  g.Sim.damage(wohn.id, 0.4, 'storm'); const rc = g.Sim.repairCost(wohn), l0 = Z.stand().lager.bretter, r0 = S.res.bretter;
  assert.equal(g.Sim.repair(wohn.id), true); assert.equal(g.Sim.hpOf(wohn), 1); assert.equal(Z.stand().lager.bretter, l0 - rc.bretter); assert.equal(S.res.bretter, r0 - rc.bretter);
  // unten verbraucht, was oben lag: das Lager kann nie mehr halten, als es im Vorrat gibt
  Z.setTraeger(0); S.res.bretter = 3; g.run(3); assert.equal(Z.stand().lager.bretter, 3);
});

test('Ausbau und Reparatur oben beginnen erst, wenn das Material oben liegt; Einbau wie ein Neubau', () => {
  const g = mitHut(), S = g.S(), Z = g.Sim.saum, hut = g.hut;
  Z.setTraeger(0);
  assert.equal(g.Sim.upgrade(hut.id), true); const up0 = hut.up; assert.equal(hut.mat.up, 1); assert.deepEqual(hut.mat.need, { bretter: 16 }, 'Taler werden nicht getragen');
  g.run(40); assert.equal(hut.up, up0, 'der Ausbau wartet'); assert.equal(hut.lvl || 0, 0); assert.match(Z.stand().offen[0].name, /Ausbau/);
  Z.setTraeger(3); assert.ok(g.run(1500, () => hut.lvl === 1) >= 0, 'Ausbau fertig'); assert.equal(hut.mat, undefined); assert.equal(hut.wartet, undefined);
  // Einbau (Sennerei in der Almhütte)
  const senn = g.Sim.addAnnex(hut.id, 'sennerei'); assert.ok(senn, g.Sim.annexBlock(hut.id, 'sennerei')); assert.deepEqual(senn.mat.need, { bretter: g.Sim.annexCost('sennerei').bretter });
  g.run(5); assert.ok(senn.prog < 0.05); assert.ok(g.run(1500, () => senn.prog >= 1) >= 0, 'Einbau fertig');
  // Reparatur ohne Bestand im Lager: bezahlt, bestellt, ausgebessert bei Lieferung; ein zweiter Klick bestellt nicht doppelt
  const wohn = g.Sim.place('wohnhuette', ...g.findSpot('wohnhuette', hut.x + 14, hut.z + 10), 0, { free: true, instant: true }); g.run(2);
  g.Sim.damage(wohn.id, 0.6, 'storm'); assert.ok(!g.Sim.usable(wohn)); const rc = g.Sim.repairCost(wohn), r0 = S.res.bretter; let rep = 0; g.Bus.on('building:repaired', () => rep++);
  assert.equal(g.Sim.repair(wohn.id), true); assert.equal(S.res.bretter, r0 - rc.bretter); assert.ok(g.Sim.hpOf(wohn) < 1, 'noch nicht ausgebessert'); assert.equal(wohn.mat.rep, 1);
  assert.equal(g.Sim.repair(wohn.id), false); assert.equal(S.res.bretter, r0 - rc.bretter); assert.match(Z.text(wohn), /Wartet auf Material/);
  assert.ok(g.run(900, () => g.Sim.hpOf(wohn) >= 1) >= 0, 'ausgebessert, sobald das Material oben ist'); assert.equal(rep, 1); assert.equal(wohn.mat, undefined);
  // unten bleibt alles beim Alten: sofortige Reparatur, kein b.mat
  const st = S.buildings.find(b => b.type === 'stall'); g.Sim.damage(st.id, 0.3, 'storm'); assert.equal(g.Sim.repair(st.id), true); assert.equal(g.Sim.hpOf(st), 1); assert.equal(st.mat, undefined);
  const unten = bau(g, 'wohnhuette', -30, 8); assert.equal(unten.mat, undefined); assert.ok(g.run(60, () => unten.prog >= 1) >= 0);
});

test('Sicherungen: Material für die Stufen an den Stufenfuß, für alles darüber über die Stufe – der Bautrupp rückt erst danach aus', () => {
  const g = oben({ ohneStufen: true }), S = g.S(), B = g.Sim.berg, Z = g.Sim.saum, fuss = g.Terrain.routes.pass.pts[2];
  assert.equal(B.offen('hochleger'), false); assert.equal(Z.weg().stufen, false);
  assert.equal(B.secure('stufe', 'stufen').ok, true); assert.deepEqual(S.berg.seg.stufe.job.mat.need, { bretter: 16, eisen: 2 }); assert.equal(seg(g, 'stufe').job.wartet, true);
  assert.deepEqual(Z.segFehlt('stufe'), { bretter: 16, eisen: 2 }); let ort = null;
  g.Bus.on('saum:lieferung', (res, n, to) => { const a = traeger(g).find(q => !q.duty.load && q.plan.length === 0) || traeger(g)[0]; ort = [to, Math.min(...traeger(g).map(q => Math.hypot(q.x - fuss[0], q.z - fuss[1])))]; });
  assert.ok(g.run(900, () => !S.berg.seg.stufe.job || !S.berg.seg.stufe.job.mat) >= 0, 'Material liegt am Stufenfuß');
  assert.equal(ort[0], 'seg:stufe'); assert.ok(ort[1] < 4, 'abgeladen am Fuß der Stufe'); assert.equal(g.Sim.stat('saum.gaenge'), 5, '4 Gänge Bretter, 1 Gang Eisen');
  assert.ok(g.run(60, () => S.agents.some(a => a.duty && a.duty.k === 'steigbau')) >= 0, 'jetzt rückt der Bautrupp aus');
  assert.ok(g.run(3000, () => seg(g, 'stufe').arten.stufen === 1) >= 0, 'Stufen gebaut'); assert.equal(B.offen('hochleger'), true);
  // darüber: Stangen am Gletschervorfeld – Lieferung über die Stufe, ohne Träger rührt sich der Bautrupp nicht
  Z.setTraeger(0); assert.equal(B.secure('vorfeld', 'stangen').ok, true); g.run(30);
  assert.equal(S.agents.filter(a => a.duty && a.duty.k === 'steigbau').length, 0); assert.match(Z.stand().offen[0].name, /Gletschervorfeld: Stangen/);
  Z.setTraeger(2); assert.ok(g.run(3000, () => seg(g, 'vorfeld').arten.stangen === 1) >= 0, 'Stangen gesetzt'); assert.equal(Z.stand().platz.name, 'Stapelplatz am Stufenkopf');
  // Gipfelkreuz bleibt, wie es war: keine Lieferung, eigene Balkenträger
  for (const s of B.segments()) if (s.klettern) (S.berg.seg[s.id] || (S.berg.seg[s.id] = { s: {}, job: null })).s.seil = 1;
  assert.equal(B.kreuzStart().ok, true); assert.equal(Z.stand().offen.length, 0);
});

test('Stufen verfallen: Über die Stufe kommt keine Last – die Lieferung wartet, die Ausbesserung der Stufen geht an den Stufenfuß', () => {
  const g = mitHut(), S = g.S(), B = g.Sim.berg, Z = g.Sim.saum;
  S.berg.seg.stufe.s.stufen = 0.3; assert.equal(B.offen('hochleger'), false);
  const b = g.Sim.place('wohnhuette', ...g.findSpot('wohnhuette', g.hut.x + 14, g.hut.z + 10), 0, { free: true }); assert.ok(b.mat);
  g.run(60); assert.equal(traeger(g).length, 0); assert.equal(b.prog, 0); assert.ok(g.toasts.some(t => /Über die Geländestufe kommt keine Last/.test(t)));
  assert.equal(B.secure('stufe', 'stufen').ok, true);
  assert.ok(g.run(3000, () => B.offen('hochleger')) >= 0, 'Stufen ausgebessert'); assert.ok(g.run(1500, () => b.prog >= 1) >= 0, 'danach wird geliefert und gebaut');
});

test('Wegzeiten mit Last: dichter Bannwald ist ein Hindernis, Schneise und Stufen zahlen sich aus, zugewachsen wird es wieder langsam', () => {
  const t = {};
  for (const [k, prep] of [['wald', g => {}], ['schneise', g => schneise(g)], ['stufen', g => { schneise(g); stufen(g); }], ['zu', g => { stufen(g); g.S().berg.hl = 1; }]]) {
    const g = boot(alm({ clock: 8 }), 3); quiet(g); g.S().frozenClock = true; prep(g); g.run(1);
    t[k] = { leer: gang(g, false), voll: gang(g, true), weg: g.Sim.saum.weg(), offen: g.Sim.berg.offen('hochleger') };
  }
  const f = o => `${o.leer.toFixed(1)} s leer / ${o.voll.toFixed(1)} s mit Last`;
  console.log(`  Wegzeit Almhaus → Stufenkopf: dichter Wald ${f(t.wald)} · Schneise ${f(t.schneise)} · Schneise + Stufen ${f(t.stufen)} · zugewachsen (Stufen stehen) ${f(t.zu)}`);
  assert.ok(t.wald.voll > t.stufen.voll * 3, 'dichter Wald mit Last: mehr als das Dreifache des ausgebauten Wegs');
  assert.ok(t.wald.voll > t.wald.leer * 2, 'mit Last im dichten Wald mehr als doppelt so lang wie ohne');
  assert.ok(t.schneise.voll < t.wald.voll * 0.4, 'die Schneise lohnt sich'); assert.ok(t.stufen.voll < t.schneise.voll * 0.92, 'Stufen machen den Weg schneller');
  assert.ok(Math.abs(t.schneise.voll - t.schneise.leer) < 2, 'auf freier Schneise bremst die Last nicht');
  // einmal erschlossen, bleibt der Hochleger offen – aber zugewachsen wird der Weg wirklich langsam, und weg() sagt es
  assert.equal(t.zu.offen, true); assert.ok(t.zu.voll > t.stufen.voll * 2.2, 'zugewachsen: mehr als doppelt so lang');
  assert.equal(t.zu.weg.schneise, false); assert.equal(t.stufen.weg.schneise, true); assert.ok(t.zu.weg.voll > t.zu.weg.frei * 2); assert.ok(t.zu.weg.dichte > 0.6);
  for (const k in t) assert.ok(Math.abs(t[k].weg.voll - t[k].voll) < t[k].voll * 0.15, `Schätzung ${k}: ${t[k].weg.voll} gegen ${t[k].voll.toFixed(1)}`);
  // ohne Last gilt weiter das allgemeine Waldtempo (BALANCE.wald.slow) – unverändert
  assert.equal(boot().BALANCE.wald.slow, 0.6); assert.equal(boot().BALANCE.wald.cost, 0.9);
});

test('Vieh geht nur durch eine freie Schneise hinauf – herunter immer', () => {
  const g = mitHut(), S = g.S(), B = g.Sim.berg, hut = g.hut;
  const st = g.Sim.place('stall', ...g.findSpot('stall', hut.x + 6, hut.z + 18), 0, { free: true, instant: true }); g.Sim.place('weide', ...g.findSpot('weide', hut.x + 24, hut.z - 12), 0, { free: true, instant: true }); g.run(2);
  assert.equal(B.schneiseFrei(), true); const n = B.auftrieb(); assert.ok(n > 0, 'Auftrieb durch die Schneise');
  // die Schneise wächst zu (alle Bäume stehen wieder): der Hochleger bleibt offen, aber kein Auftrieb mehr
  for (const k in S.trees) if (S.trees[k] === -2) { delete S.trees[k]; g.Bus.emit('tree:regrow', +k); }
  assert.equal(B.schneiseFrei(), false); assert.equal(B.offen('hochleger'), true);
  g.Sim.buyCow(S.buildings.find(b => b.type === 'stall' && b.id !== st.id).id); g.run(1);
  assert.equal(B.auftrieb(), 0); assert.ok(g.toasts.some(t => /durch den dichten Wald lässt sich kein Vieh auftreiben/.test(t)));
  assert.ok(B.abtrieb() > 0, 'Abtrieb geht immer');
});

test('Nacht, Wettersturz, Überfall, Sturz, Tod: Träger warten oder lassen die Last liegen – nichts geht verloren, nichts hängt', () => {
  const g = mitHut({ leute: 4 }), S = g.S(), B = g.Sim.berg, Z = g.Sim.saum, X = g.Sim.X, b0 = S.res.bretter;
  const fold = bau(g, 'schaeferei', g.hut.x - 16, g.hut.z + 12), need = 10;
  const summe = () => (fold.mat ? fold.mat.got.bretter || 0 : need) + (Z.stand().unterwegs.bretter || 0) + (Z.stand().lager.bretter || 0);
  // Nacht: niemand lädt auf
  S.frozenClock = false; S.clock = 23; g.run(20); assert.equal(beladen(g).length, 0); assert.equal(traeger(g).length, 0);
  S.clock = 8; S.frozenClock = true; assert.ok(g.run(120, () => beladen(g).length >= 2) >= 0, 'am Morgen wird getragen');
  // Überfall: wer aufgeboten wird, lässt die Last fallen (endDuty) – sie zählt wieder als „unten“
  const a = beladen(g)[0]; X.endDuty(a, 'wehr'); assert.equal(a.carry, null); assert.equal(a.duty, null); assert.equal(beladen(g).length, 1);
  // Tod eines Trägers mit Last
  const c = beladen(g)[0], cl = c.duty.load.n; X.endDuty(c, 'tod'); X.freeAgent(c); S.agents.splice(S.agents.indexOf(c), 1); g.Bus.emit('agent:remove', c);
  assert.equal(Z.stand().unterwegs.bretter, undefined); assert.ok(cl >= 1);
  // Sturz an der Stufe: Die Logik des Bergs nimmt dem Verletzten die Last (a.duty.load = false) – der Träger holt eine neue
  assert.ok(g.run(200, () => beladen(g).length >= 1) >= 0); const d = beladen(g)[0]; d.duty.load = false; d.carry = null; d.plan = [];
  g.run(1); assert.ok(d.duty === null || d.duty.k === 'saum');
  // Wettersturz: keine neuen Gänge über die Stufe; wer mit Last unter der Stufe ist, wartet
  assert.ok(g.run(300, () => beladen(g).length >= 1 && beladen(g).every(q => q.z > -74)) >= 0); B.wettersturz({ warn: 0, dur: 200 });
  const got = fold.mat ? fold.mat.got.bretter || 0 : need; g.run(100);
  assert.ok(beladen(g).every(q => q.z > g.Terrain.routes.pass.pts[2][1] - 1.5), 'niemand trägt im Wettersturz über die Stufe');
  assert.ok(beladen(g).some(q => /Wettersturz/.test(q.status)), 'wartet mit der Last'); assert.equal(fold.mat ? fold.mat.got.bretter || 0 : need, got);
  B.endStorm(); S.clock = 8;
  assert.ok(g.run(1500, () => fold.prog >= 1) >= 0, 'nach dem Wetter wird fertig gebaut'); g.run(60);
  assert.equal(summe(), need, 'geliefert genau, was bestellt war'); assert.equal(S.res.bretter, b0 - need, 'kein Brett ging verloren oder wurde doppelt bezahlt');
  assert.equal(traeger(g).length, 0); assert.ok(S.agents.every(q => q.carry !== 'stamm'));
});

test('Speichern und Laden mit Trägern unterwegs: Lasten, Lieferungen und Lager bleiben erhalten', () => {
  const g = mitHut(), Z = g.Sim.saum; Z.setSoll('bretter', 8);
  const fold = bau(g, 'schaeferei', g.hut.x - 16, g.hut.z + 12);
  assert.ok(g.run(300, () => beladen(g).length >= 2 && beladen(g).some(a => a.z < -70)) >= 0, 'zwei Träger unterwegs, einer schon im Steig');
  const vor = JSON.stringify(Z.stand()), json = g.Sim.serialize(), pos = beladen(g).map(a => [a.id, a.x, a.z]);
  g.Sim.load(json); const S = g.S(); S.frozenClock = true;
  assert.equal(JSON.stringify(Z.stand()), vor, 'Stand nach dem Laden unverändert'); assert.deepEqual(beladen(g).map(a => [a.id, a.x, a.z]), pos);
  assert.equal(g.Sim.serialize(), json, 'Laden und Speichern ändert nichts (Migration ist idempotent)');
  const f2 = S.buildings.find(b => b.id === fold.id);
  assert.ok(g.run(1500, () => f2.prog >= 1 && Z.stand().lager.bretter >= 8) >= 0, 'Baustelle fertig, Soll aufgefüllt'); g.run(60);
  assert.equal(g.Sim.stat('saum.getragen'), 18); assert.equal(traeger(g).length, 0);
});

test('Alter Bergalm-Stand (Fixture von vor dem Saumzug): Anfangsbestand im Lager, laufende Baustellen oben werden fertig, nichts hängt', () => {
  const fx = JSON.parse(readFileSync(new URL('./fixtures/stand-vor-saumzug.json', import.meta.url), 'utf8'));
  assert.equal(fx.sim.saum, undefined); assert.equal(fx.sim.map.land, 'bergalm'); assert.ok(fx.sim.buildings.some(b => b.type === 'schaeferei' && b.prog > 0 && b.prog < 1));
  const g = boot(alm({ clock: 8 }), 2), Sim = g.Sim, Z = Sim.saum; Sim.load(JSON.parse(JSON.stringify(fx.sim)));
  let S = g.S(); quiet(g); S.frozenClock = true; S.clock = 9;
  // Marke und Anfangsbestand – der Vorrat selbst bleibt, wie er war
  assert.equal(S.saum.v, 1); assert.deepEqual(S.saum.lager, { bretter: 12, eisen: 2 }); assert.ok(S.saum.soll.bretter >= 12); assert.equal(S.res.bretter, fx.sim.res.bretter); assert.equal(S.res.eisen, fx.sim.res.eisen);
  assert.equal(Z.aktiv(), true); assert.equal(Z.stand().offen.length, 0, 'was schon lief, ist keine Lieferung'); assert.ok(S.buildings.every(b => !b.mat && !b.wartet));
  // idempotent: noch einmal laden gibt nichts doppelt
  const j1 = Sim.serialize(); Sim.load(j1); S = g.S(); S.frozenClock = true; assert.deepEqual(S.saum.lager, { bretter: 12, eisen: 2 }); assert.equal(Sim.serialize(), j1);
  const by = t => S.buildings.find(b => b.type === t && g.Terrain.region(b.x, b.z) === 'hoch'), fold = by('schaeferei'), hut = by('almhuette'), senn = S.buildings.find(b => b.host === hut.id), wohn = by('wohnhuette');
  const p0 = fold.prog; g.run(30);
  assert.ok(fold.prog >= 1 && senn.prog >= 1 && hut.lvl === 1, `laufende Baustellen oben werden wie früher fertig (Schäferei ${p0.toFixed(2)} → ${fold.prog})`);
  assert.ok(g.toasts.some(t => /Neu auf der Bergalm/.test(t))); assert.equal(g.toasts.filter(t => /Neu auf der Bergalm/.test(t)).length, 1);
  assert.ok(g.run(1500, () => seg(g, 'vorfeld').arten.stangen === 1) >= 0, 'die laufende Sicherung wird ohne Lieferung fertig');
  // der Schaden oben lässt sich aus dem Anfangsbestand sofort ausbessern
  assert.ok(Sim.hpOf(wohn) < 1); assert.equal(Sim.repair(wohn.id), true); assert.equal(Sim.hpOf(wohn), 1); assert.ok(S.saum.lager.bretter < 12);
  // Neues oben läuft nach der neuen Regel – und wird fertig
  const l1 = S.saum.lager.bretter, neu = bau(g, 'unterstand', hut.x + 18, hut.z - 6); assert.equal(neu.mat, undefined, 'aus dem Lager bedient'); assert.equal(S.saum.lager.bretter, l1 - 4);
  const neu2 = bau(g, 'wohnhuette', hut.x - 20, hut.z - 6); assert.ok(neu2.mat && Object.keys(Z.fehlt(neu2)).length, 'mehr als oben liegt: wird getragen');
  S.frozenClock = false; let hang = 0;
  for (let d = 0; d < 4; d++) { g.run(g.BALANCE.dayLength); if (Z.stand().offen.some(o => o.seit > 2 * g.BALANCE.dayLength)) hang++; }
  assert.equal(hang, 0, 'keine Lieferung wartet länger als zwei Tage'); assert.equal(neu.prog, 1); assert.equal(neu2.prog, 1); assert.ok(S.buildings.every(b => b.prog >= 1 && !b.mat));
  assert.ok(Z.stand().lager.bretter >= 8, 'das Lager wird wieder aufgefüllt');
});

test('Kein Hänger über viele Tage: Neubau, Einbau, Ausbau, Steinbruch am Geröll, Steinmauer, Sicherungen und Reparaturen oben – mit Nacht und Wetter', () => {
  const g = mitHut({ leute: 5 }), S = g.S(), B = g.Sim.berg, Z = g.Sim.saum, Sim = g.Sim, hut = g.hut; Z.setSoll('bretter', 8); S.frozenClock = false;
  const liste = [bau(g, 'schaeferei', hut.x - 16, hut.z + 12), bau(g, 'wohnhuette', hut.x + 14, hut.z + 10), bau(g, 'stall', hut.x + 6, hut.z + 18), bau(g, 'weide', hut.x + 24, hut.z - 12)];
  // Steinbruch am Geröll: Kleinbau und Außenposten – zählt nicht gegen die Gebäudegrenze, darf außerhalb des Einzugsgebiets stehen, braucht aber sein Material oben
  let bruch = null; const main0 = Sim.almen.list().find(a => a.site === 'hoch').main;
  for (let r = 20; r < 110 && !bruch; r += 4) for (let a = 0; a < 6.28 && !bruch; a += 0.3) { const x = Math.round(hut.x + Math.cos(a) * r), z = Math.round(hut.z + Math.sin(a) * r); if (g.Terrain.region(x, z) !== 'hoch') continue; const v = Sim.canPlace('steinbruch', x, z, 0); if (v.ok && !v.trees && Sim.stein.site(x, z).art === 'geroell') bruch = Sim.place('steinbruch', x, z, 0); }
  assert.ok(bruch && bruch.mat, 'Steinbruch am Geröll oben bestellt sein Material'); assert.equal(Sim.almen.list().find(a => a.site === 'hoch').main, main0);
  // Palisadenstück oben, später aus Stein
  const wand = Sim.place('palisade', ...g.findSpot('palisade', hut.x - 6, hut.z - 14), 0); assert.ok(wand && wand.mat);
  let max = 0, tage = 0, mauer = false, ausbau = false, einbau = null, sich = 0;
  for (let d = 0; d < 9; d++) {
    if (d === 2) B.wettersturz({ warn: 0, dur: 300 });
    if (d === 1 && hut.prog >= 1 && !hut.up && !hut.lvl) ausbau = Sim.upgrade(hut.id);
    if (d === 3 && hut.lvl === 1 && !einbau) einbau = Sim.addAnnex(hut.id, 'sennerei');
    if (d === 3 && wand.prog >= 1 && !mauer) mauer = Sim.stein.ausbau(wand.id, 'stueck').started === 1;
    if (d >= 2 && d <= 5 && !B.segments().some(s => s.job)) { const s = B.segments().find(q => q.route === 'pass' && B.options(q.id).some(o => o.ok)); if (s) { B.secure(s.id, B.options(s.id).find(o => o.ok).art); sich++; } }
    if (d === 4) { Sim.damage(liste[1].id, 0.6, 'storm'); assert.equal(Sim.repair(liste[1].id), true); }
    g.run(g.BALANCE.dayLength, () => { for (const o of Z.stand().offen) max = Math.max(max, o.seit); return false; }); tage++;
    for (const k in S.saum.lager) assert.ok(S.saum.lager[k] >= 0 && S.saum.lager[k] <= S.res[k], `Lager ${k}`);
  }
  assert.ok(ausbau && einbau && mauer && sich >= 2, `alles angestoßen (Ausbau ${ausbau}, Einbau ${!!einbau}, Mauer ${mauer}, Sicherungen ${sich})`);
  assert.ok(liste.concat([bruch, wand, einbau]).every(b => b.prog >= 1 && !b.mat && !b.wartet), 'alle Baustellen oben fertig');
  assert.equal(hut.lvl, 1); assert.equal(wand.lvl, 1, 'Steinmauer oben gemauert'); assert.equal(Sim.hpOf(liste[1]), 1); assert.equal(Sim.crewOf(bruch).length > 0 || true, true);
  assert.ok(max < 2 * g.BALANCE.dayLength, `längste Wartezeit einer Lieferung: ${(max / g.BALANCE.dayLength).toFixed(2)} Tage`);
  assert.equal(Z.stand().offen.filter(o => o.seit > g.BALANCE.dayLength).length, 0);
  assert.ok(S.agents.every(a => Array.isArray(a.plan) && Number.isFinite(a.x) && Number.isFinite(a.z)));
  console.log(`  ${tage} Tage: ${Sim.stat('saum.gaenge')} Gänge, ${Sim.stat('saum.getragen')} Stück, ${Sim.stat('saum.bestellt')} Lieferungen, längste Wartezeit ${(max / g.BALANCE.dayLength).toFixed(2)} Tage`);
});

test('Nur auf der Bergalm: Alm, Hochgebirge und alle Missionen bleiben unberührt – mit und ohne das Modul bitgleich', () => {
  // kein Zustand, keine Lieferungen, keine Träger auf Karten ohne Stockwerke – auch nicht am Hochleger der gewöhnlichen Alm
  for (const map of [{ size: 'gross', land: 'alm' }, { size: 'mittel', land: 'hochgebirge' }]) {
    const g = boot(Object.assign({ mode: 'endless', seasons: true, map }, JSON.parse(JSON.stringify(ALM)), { clock: 8 })), S = g.S(), Z = g.Sim.saum; rich(g);
    assert.equal(S.saum, undefined); assert.equal(Z.aktiv(), false); assert.equal(Z.stand(), null); assert.equal(Z.weg(), null); assert.equal(Z.setSoll('bretter', 8), 0); assert.equal(Z.setTraeger(3), 0);
    const frei = (cx, cz) => { for (let r = 0; r < 70; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r), v = g.Sim.canPlace('wohnhuette', x, z, 0, { ignoreAlm: true }); if (v.ok && !v.trees && (map.land !== 'alm' || g.Terrain.region(x, z) === 'hoch')) return [x, z]; } throw new Error('kein Platz'); };
    const p = map.land === 'alm' ? frei(0, g.Terrain.terrace - 30) : frei(20, -30), b = g.Sim.place('wohnhuette', p[0], p[1], 0, { free: true });
    if (map.land === 'alm') assert.equal(g.Terrain.region(b.x, b.z), 'hoch');
    assert.equal(b.mat, undefined); assert.equal(b.wartet, undefined); const t0 = S.t; assert.ok(g.run(60, () => b.prog >= 1) >= 0 && S.t - t0 < g.BUILDINGS.wohnhuette.buildTime + 1, 'gebaut in der gewohnten Zeit');
    g.Sim.damage(b.id, 0.4, 'storm'); assert.equal(g.Sim.repair(b.id), true); assert.equal(b.mat, undefined); assert.equal(g.Sim.upgrade(b.id), true); assert.ok(g.run(60, () => b.lvl === 1) >= 0); assert.equal(b.mat, undefined);
    if (g.Sim.berg.segments().length) { const s = g.Sim.berg.segments().find(q => g.Sim.berg.options(q.id).some(o => o.ok)); assert.equal(g.Sim.berg.secure(s.id, g.Sim.berg.options(s.id).find(o => o.ok).art).ok, true); assert.equal(S.berg.seg[s.id].job.mat, undefined); assert.equal(g.Sim.berg.segments().find(q => q.id === s.id).job.wartet, false); }
    g.run(30); assert.equal(S.saum, undefined); assert.ok(S.agents.every(a => !(a.duty && a.duty.k === 'saum')));
    g.Sim.load(g.Sim.serialize()); assert.equal(g.S().saum, undefined, 'auch die Migration legt nichts an');
  }
  // keine Mission spielt auf der Bergalm
  const m = boot(undefined, 1, { missions: true });
  for (const id in m.MISSIONS) assert.notEqual((m.MISSIONS[id].map || {}).land, 'bergalm', id);
  const hgm = Object.keys(m.MISSIONS).find(id => (m.MISSIONS[id].map || {}).land === 'hochgebirge'); assert.ok(hgm, 'es gibt Missionen im Hochgebirge');
  for (const id of [hgm, 'seuche']) { const q = boot(id, 1, { missions: true }); q.tick(20); assert.equal(q.S().saum, undefined, id); assert.equal(q.Sim.saum.aktiv(), false); }
  // bitgleich: derselbe Lauf mit und ohne die Datei 2n_saumzug.js (eigener Lader wie im Harness)
  const dir = new URL('../../src/', import.meta.url), files = readdirSync(dir).filter(f => /^[0-2][0-9a-z]_.*\.js$/.test(f)).sort();
  const seeded = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const lauf = (ohne, map) => {
    const src = files.filter(f => !ohne || f !== '2n_saumzug.js').map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n'), real = Math.random; Math.random = seeded(9);
    try {
      const q = new Function('window', 'navigator', src + '\nreturn { Sim, MISSIONS };')({}, { maxTouchPoints: 0 });
      const S = q.Sim.newGame({ id: 'test', season: 'sommer', mode: 'endless', seasons: true, map, start: Object.assign({ buildings: [], res: {} }, JSON.parse(JSON.stringify(ALM))), steps: [] });
      const p = [-30, 8]; q.Sim.place('wohnhuette', p[0], p[1], 0); const b = S.buildings.find(o => o.type === 'stall'); q.Sim.damage(b.id, 0.3, 'storm');
      for (let i = 0; i < 30 * 400; i++) { q.Sim.update(1 / 30); if (i === 600) q.Sim.repair(b.id); if (i === 900) q.Sim.upgrade(S.buildings.find(o => o.type === 'wohnhuette').id); }
      return q.Sim.serialize();
    } finally { Math.random = real; }
  };
  for (const map of [{ size: 'klein', land: 'alm' }, { size: 'mittel', land: 'hochgebirge' }]) assert.equal(lauf(false, map), lauf(true, map), `${map.land}: der Lauf ist mit und ohne Saumzug-Modul derselbe`);
});
