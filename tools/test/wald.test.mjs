// Wald und Rodung: Arbeitsgebiet der Holzfällerhütte, „bleibt Wiese“, Rodung von Bauplätzen, dichter Wald bremst (Wege, Tempo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';

// Kleine Alm mit Holzfällerhütte am westlichen Waldrand; die Uhr steht (kein Feierabend), genug Vorräte
const BASE = {
  clock: 9, frozenClock: true, weather: 'clear', res: { taler: 300, bretter: 300, proviant: 900 },
  buildings: [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'wohnhuette', x: -22, z: -22, rot: 0 }, { type: 'holzfaeller', x: -42, z: -4, rot: 1 }],
  agents: [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }, { name: 'Sepp', look: 'sepp', x: -1, z: 5 }], knechte: 3, ration: 1,
};
const start = extra => Object.assign({}, BASE, extra);
const hutOf = g => g.S().buildings.find(b => b.type === 'holzfaeller');
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const felled = g => Object.keys(g.S().trees).map(Number).filter(i => g.S().trees[i] > 0 || g.S().trees[i] === -2);
// Bauplatz nach den echten Regeln suchen und (bezahlt) bauen
function build(g, type, cx, cz, want) {
  for (let r = 0; r < 30; r += 1) for (let a = 0; a < 6.28; a += 0.3) {
    const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r), c = g.Sim.canPlace(type, x, z, 0);
    if (c.ok && (want === undefined || (want ? c.trees >= want : !c.trees))) return { b: g.Sim.place(type, x, z, 0), c };
  }
  throw new Error('kein Bauplatz für ' + type);
}
// Laufzeit eines Läufers entlang eines Wegs (mit den Kern-Wegfunktionen)
function walk(g, ax, az, bx, bz, speed = 3) {
  const e = { x: ax, z: az, pi: 0 }, p = g.Sim.findPath(ax, az, bx, bz); let t = 0, len = 0, x = ax, z = az;
  for (const q of p) { len += dist(x, z, q[0], q[1]); x = q[0]; z = q[1]; }
  while (!g.Sim.X.follow(e, p, speed, 0.05) && t < 2000) t += 0.05;
  return { t, len, p };
}

test('Arbeitsgebiet: der Holzknecht fällt nur dort; ist es kahl, wartet er und meldet es; Zurücksetzen gibt den Wald um die Hütte wieder frei', () => {
  const g = boot(start()), S = g.S(), W = g.BALANCE.wald, wa = g.Sim.wald, hut = hutOf(g), X = g.Sim.X;
  const ev = []; for (const e of ['wald:area', 'wald:done']) g.Bus.on(e, b => ev.push(e + ':' + b.id));
  assert.equal(wa.info(hut.id).area, null); assert.ok(wa.info(hut.id).trees > 20, 'ohne Zuweisung zählt der Wald um die Hütte');
  // Regeln beim Setzen
  assert.match(wa.setArea(hut.id, 75, 20).why, /Zu weit von der Hütte/); assert.equal(hut.area, undefined);
  assert.equal(wa.setArea(hut.id, 0, 400).ok, false);
  assert.equal(wa.setArea(S.buildings[0].id, -60, 10).ok, false, 'nur Holzfällerhütten');
  const A = [-74, 26];
  assert.ok(dist(hut.x, hut.z, A[0], A[1]) > 30 && dist(hut.x, hut.z, A[0], A[1]) <= W.maxDist);
  assert.deepEqual(wa.setArea(hut.id, A[0], A[1]), { ok: true, why: '' });
  assert.deepEqual(ev, ['wald:area:' + hut.id]);
  const i0 = wa.info(hut.id);
  assert.deepEqual([i0.area.x, i0.area.z, i0.area.r, i0.area.keep], [A[0], A[1], W.radius, false]);
  assert.ok(i0.trees > 30 && i0.trees === i0.total, 'das Gebiet liegt im Wald: ' + i0.trees);
  assert.equal(wa.trees(A[0], A[1], W.radius), i0.trees); assert.ok(wa.density(A[0], A[1]) > 0.8);
  // er fällt – und nur im Gebiet, obwohl es um die Hütte näher wäre
  assert.ok(g.run(400, () => felled(g).length >= 4) >= 0, 'es wird gefällt');
  for (const i of felled(g)) { const t = g.World.trees[i]; assert.ok(dist(t.x, t.z, A[0], A[1]) <= W.radius + 0.01, 'gefällt wird nur im Arbeitsgebiet'); }
  assert.ok(g.Sim.stat('produced.bretter') >= 3 * g.BALANCE.boardsPerTree);
  // mehrere Holzknechte teilen sich das Gebiet (jeder seinen Baum)
  g.Sim.setStaff(hut.id, 3); g.run(60);
  const held = Object.keys(S.holds).map(Number);
  assert.ok(g.Sim.crewOf(hut).length >= 2); assert.equal(new Set(Object.values(S.holds)).size, held.length, 'jeder hat seinen eigenen Baum');
  for (const i of held) { const t = g.World.trees[i]; assert.ok(dist(t.x, t.z, A[0], A[1]) <= W.radius + 0.01); }
  // den Rest bis auf drei Bäume von Hand lichten, dann zu Ende fällen lassen
  const rest = X.treesNear(A[0], A[1], W.radius).filter(i => !S.holds[i]);
  for (const i of rest.slice(3)) { S.trees[i] = g.BALANCE.treeRegrow * 50; g.Bus.emit('tree:fell', i); }
  for (const i of X.treesNear(A[0], A[1], W.radius, k => S.trees[k] > 0)) S.trees[i] = g.BALANCE.treeRegrow * 50;   // und vorerst nichts nachwachsen lassen
  assert.ok(g.run(600, () => ev.includes('wald:done:' + hut.id)) >= 0, 'das Gebiet wird kahl');
  assert.equal(wa.info(hut.id).trees, 0); assert.equal(wa.info(hut.id).area.done, true);
  assert.equal(g.toasts.filter(t => /Arbeitsgebiet .* ist gerodet/.test(t)).length, 1, 'eine Meldung');
  // er wartet – und rührt den Wald um die Hütte nicht an
  const n0 = felled(g).length; g.run(90);
  assert.ok(felled(g).every(i => dist(g.World.trees[i].x, g.World.trees[i].z, A[0], A[1]) <= W.radius + 0.01), 'außerhalb des Gebiets wird nicht gefällt');
  assert.ok(g.Sim.crewOf(hut).some(a => a.status === 'Arbeitsgebiet ist gerodet'));
  assert.equal(g.toasts.filter(t => /Arbeitsgebiet .* ist gerodet/.test(t)).length, 1, 'die Meldung kommt nicht ständig wieder');
  // Zurücksetzen: wieder rund um die Hütte
  assert.equal(wa.clearArea(hut.id), true); assert.equal(hut.area, undefined); assert.equal(wa.clearArea(hut.id), false);
  const out = () => felled(g).filter(i => dist(g.World.trees[i].x, g.World.trees[i].z, A[0], A[1]) > W.radius);
  assert.ok(g.run(300, () => out().length > 0) >= 0, 'nach dem Zurücksetzen fällt er wieder'); void n0;
  const last = out();
  assert.ok(last.length && last.every(i => dist(g.World.trees[i].x, g.World.trees[i].z, hut.x, hut.z) <= W.hutRange), 'im Umkreis der Hütte');
});

test('„Bleibt Wiese“: gerodete Fläche wächst nicht nach – ohne den Schalter schon; Ausschalten forstet wieder auf', () => {
  const g = boot(start()), S = g.S(), W = g.BALANCE.wald, wa = g.Sim.wald, hut = hutOf(g), A = [-72, -22];
  const grown = []; g.Bus.on('tree:regrow', i => grown.push(i));
  wa.setArea(hut.id, A[0], A[1]); assert.equal(wa.setKeep(hut.id, true), true); assert.equal(hut.area.keep, true);
  g.Sim.setStaff(hut.id, 3);
  assert.ok(g.run(500, () => Object.values(S.trees).filter(v => v === -2).length >= 5) >= 0, 'es wird gerodet');
  const wiese = Object.keys(S.trees).map(Number).filter(i => S.trees[i] === -2);
  wa.clearArea(hut.id); g.Sim.setStaff(hut.id, 0);
  const d0 = wa.density(A[0], A[1]);
  g.run(g.BALANCE.treeRegrow * 1.6);
  for (const i of wiese) assert.equal(S.trees[i], -2, 'bleibt Wiese');
  assert.ok(!wiese.some(i => grown.includes(i)));
  assert.ok(wa.density(A[0], A[1]) <= d0);
  // Vergleich: ohne den Schalter wächst es nach
  wa.setArea(hut.id, A[0], A[1]);   // neues Gebiet über derselben Fläche: die Hütte merkt sich den Schalter, nichts forstet auf
  assert.equal(hut.area.keep, true, 'der Schalter bleibt beim neuen Zuweisen erhalten');
  for (const i of wiese) assert.equal(S.trees[i], -2, 'Zuweisen forstet nichts auf');
  wa.setKeep(hut.id, false);        // erst das ausdrückliche Ausschalten forstet auf
  assert.equal(hut.area.keep, false);
  for (const i of wiese) assert.ok(S.trees[i] > 0, 'läuft wieder auf Nachwachsen');
  g.run(g.BALANCE.treeRegrow + 20);
  assert.ok(wiese.every(i => S.trees[i] === undefined && grown.includes(i)), 'nachgewachsen');
  // im laufenden Betrieb: mit Schalter -2, nach dem Ausschalten wieder Zeitgeber
  g.Sim.setStaff(hut.id, 1); wa.setKeep(hut.id, true);
  assert.ok(g.run(300, () => Object.values(S.trees).some(v => v === -2)) >= 0);
  wa.setKeep(hut.id, false); assert.ok(!Object.values(S.trees).some(v => v === -2));
  assert.equal(wa.setKeep(999, true), false);
});

test('Bau im Wald: Vorschau nennt die Bäume, der Bau wartet auf die Rodung, Holzknechte roden mit Vorrang und liefern Bretter', () => {
  const g = boot(start()), S = g.S(), wa = g.Sim.wald, hut = hutOf(g);
  const ev = []; g.Bus.on('wald:cleared', b => ev.push(b.id));
  // Wiese: kein Hinweis
  const frei = g.Sim.canPlace('wohnhuette', 10, 8, 0); assert.ok(frei.ok && !frei.note && !frei.trees);
  // Arbeitsgebiet weit weg – der Bauplatz geht trotzdem vor
  wa.setArea(hut.id, -74, 26); g.run(30);
  const b0 = S.res.bretter, { b, c } = build(g, 'wohnhuette', -52, -22, 4);
  assert.ok(c.ok); assert.match(c.note, /Bauplatz im Wald: \d+ Bäume werden zuerst gefällt/); assert.equal(c.why, '');
  assert.ok(b && b.rod && b.rod.n === c.trees && b.rod.left.length === c.trees, 'alle Bäume sind markiert');
  assert.equal(S.res.bretter, b0 - g.BUILDINGS.wohnhuette.cost.bretter, 'bezahlt wird sofort');
  assert.deepEqual(wa.site(b.id), { n: c.trees, left: c.trees });
  assert.deepEqual(wa.marks(b.id).sort(), b.rod.left.slice().sort()); assert.equal(wa.marks().length, c.trees);
  for (const i of b.rod.left) { assert.equal(S.trees[i], undefined, 'die Bäume stehen noch'); assert.equal(wa.markOf(i), b.id); }
  assert.equal(wa.info(hut.id).marked, c.trees);
  // solange gerodet wird: kein Baufortschritt, der Platz ist begehbar
  g.run(20); assert.equal(b.prog, 0); assert.ok(!g.Sim.X.blocked(b.x, b.z), 'der Bauplatz sperrt noch nicht');
  const made0 = g.Sim.stat('produced.bretter'), t0 = S.t;
  let seen = false;
  assert.ok(g.run(900, () => { if (g.Sim.crewOf(hut).some(a => a.status === 'Rodet den Bauplatz')) seen = true; return !b.rod; }) >= 0, 'der Bauplatz wird frei');
  const tClear = S.t - t0;
  assert.ok(seen, 'der Holzknecht rodet den Bauplatz');
  assert.deepEqual(ev, [b.id]); assert.equal(wa.site(b.id), null); assert.equal(wa.marks().length, 0);
  assert.ok(g.Sim.stat('produced.bretter') - made0 >= (c.trees - 1) * g.BALANCE.boardsPerTree, 'die gerodeten Bäume bringen Bretter');
  assert.ok(g.Sim.X.blocked(b.x, b.z), 'jetzt steht dort die Baustelle');
  assert.ok(g.run(60, () => b.prog >= 1) >= 0, 'danach wird normal gebaut');
  // unter dem Haus wächst nichts nach
  for (const i of Object.keys(S.trees)) if (Math.abs(g.World.trees[i].x - b.x) < 3 && Math.abs(g.World.trees[i].z - b.z) < 3) assert.equal(S.trees[i], -1);
  // ohne Holzknecht: die Bauleute roden selbst – langsamer, ohne Bretter
  const h = boot(start({ buildings: BASE.buildings.filter(q => q.type !== 'holzfaeller') })), T = h.S();
  const s2 = build(h, 'wohnhuette', -52, -22, 4);
  assert.equal(s2.b.rod.n, c.trees, 'derselbe Bauplatz');
  const t1 = T.t; assert.ok(h.run(3000, () => !s2.b.rod) >= 0, 'auch ohne Holzknecht bleibt nichts hängen');
  const tSelf = T.t - t1;
  assert.equal(h.Sim.stat('produced.bretter'), 0, 'ohne Bretter');
  assert.ok(Math.abs(tSelf - c.trees * h.BALANCE.wald.selfClear) < 3, `Ersatzrodung: ${tSelf.toFixed(0)} s für ${c.trees} Bäume`);
  assert.ok(tSelf > tClear * 1.3, `deutlich langsamer als die Holzknechte (${tSelf.toFixed(0)} s gegen ${tClear.toFixed(0)} s)`);
  assert.ok(h.run(60, () => s2.b.prog >= 1) >= 0);
});

test('Kostenlos gesetzte Startgebäude räumen sofort; Abriss eines Bauplatzes in Rodung gibt die Markierungen frei', () => {
  const g = boot(start()), S = g.S(), wa = g.Sim.wald;
  let p = null, n = 0;
  for (let x = -64; x <= -50 && !p; x += 2) for (let z = -30; z <= -16 && !p; z += 2) { const c = g.Sim.canPlace('wohnhuette', x, z, 0, { ignoreAlm: true }); if (c.ok && c.trees >= 3) { p = [x, z]; n = c.trees; } }
  assert.ok(p && n >= 3, 'der Platz liegt im Wald');
  const f = g.Sim.place('wohnhuette', p[0], p[1], 0, { free: true, instant: true });
  assert.ok(f.prog >= 1 && !f.rod); assert.equal(wa.marks().length, 0);
  assert.equal(Object.values(S.trees).filter(v => v === -1).length >= n, true, 'die Bäume sind sofort weg');
  // Missionen, Titelbild, Tutorial: die Startaufstellung steht fertig da
  for (const id of ['menu', 'tutorial', 'endlos']) { const q = boot(id === 'tutorial' ? undefined : g.MISSIONS[id].start && Object.assign({ mode: g.MISSIONS[id].mode }, g.MISSIONS[id].start)); assert.ok(q.S().buildings.every(b => b.prog >= 1 && !b.rod), id); }
  // Bauplatz in Rodung abreißen
  g.Sim.setStaff(g.S().buildings.find(b => b.type === 'holzfaeller').id, 0);
  const { b, c } = build(g, 'wohnhuette', -50, 24, 4), marks = b.rod.left.slice();
  assert.equal(wa.marks().length, c.trees);
  g.run(g.BALANCE.wald.selfClear + 2); assert.equal(wa.site(b.id).left, c.trees - 1, 'die Bauleute haben einen Baum gefällt');
  const b0 = S.res.bretter;
  assert.equal(g.Sim.demolish(b.id), true);
  assert.equal(wa.marks().length, 0); assert.equal(wa.site(b.id), null);
  assert.ok(S.res.bretter > b0, 'die halben Kosten kommen zurück');
  const still = marks.filter(i => S.trees[i] === undefined);
  assert.equal(still.length, c.trees - 1, 'die übrigen Bäume bleiben stehen');
  g.run(200); assert.ok(still.every(i => S.trees[i] === undefined), 'niemand fällt sie mehr von selbst');
  // derselbe Platz lässt sich wieder bebauen
  assert.ok(g.Sim.canPlace('wohnhuette', b.x, b.z, 0).ok);
});

test('Dichter Wald bremst: gleicher Weg dauert länger; die Wegsuche nimmt die Wiese oder eine gerodete Schneise, wenn es sich lohnt', () => {
  const g = boot(start({ buildings: [BASE.buildings[0]], knechte: 0 })), S = g.S(), X = g.Sim.X, W = g.BALANCE.wald, wa = g.Sim.wald;
  assert.equal(wa.density(0, 10), 0, 'Almwiese'); assert.ok(wa.density(-80, 30) > 0.9, 'dichter Wald im Westen');
  assert.equal(wa.density(g.Terrain.pathX(70), 70), 0, 'der Saumpfad ist frei');
  assert.equal(wa.density(-19, 24), 0, 'eine einzelne Lärche auf der Wiese bremst nicht');
  // Tempo: 40 m Wiese gegen 40 m Wald
  const wiese = walk(g, -20, 0, 20, 0), holz = walk(g, -95, 10, -62, 32);
  const vW = wiese.len / wiese.t, vH = holz.len / holz.t;
  assert.ok(Math.abs(vW - 3) < 0.1, 'auf der Wiese volle Geschwindigkeit');
  assert.ok(vH < 3 * (W.slow + 0.12) && vH > 3 * W.slow - 0.05, `im dichten Wald rund ${Math.round(W.slow * 100)} % (${(vH / 3 * 100).toFixed(0)} %)`);
  // Vieh ist noch langsamer
  const cow = { x: -95, z: 10, pi: 0 }; let tc = 0; while (!X.follow(cow, holz.p, 3, 0.05, 1.4) && tc < 999) tc += 0.05;
  assert.ok(tc > holz.t * 1.15, 'Vieh braucht im Wald noch länger');
  // Umweg über die Wiese: vom Waldrand im Norden zum Waldrand im Süden – außen herum durch den Wald wäre kürzer
  const a = [-90, -42], b = [-42, 86];
  const r1 = g.Sim.findPath(a[0], a[1], b[0], b[1]);
  let wood = 0; { let x = a[0], z = a[1]; for (const q of r1) { wood += Math.max(0, X.lineForest(x, z, q[0], q[1])); x = q[0]; z = q[1]; } }
  const direct = X.lineForest(a[0], a[1], b[0], b[1]);
  assert.ok(direct > 25, 'die Luftlinie führt durch den Wald: ' + direct.toFixed(0));
  assert.ok(wood < direct * 0.5, `der Weg meidet den Wald (${wood.toFixed(0)} statt ${direct.toFixed(0)} Waldmeter)`);
  // Schneise: quer durch den Westwald, dann eine Gasse roden – der Weg nimmt sie und wird schneller
  const s = [-98, 6], e = [-62, 8];
  const before = walk(g, s[0], s[1], e[0], e[1]);
  for (const i of X.treesIn(-100, 12, -58, 26)) { S.trees[i] = -2; g.Bus.emit('tree:clear', i); }
  assert.equal(wa.density(-80, 19), 0, 'die Schneise ist frei');
  const after = walk(g, s[0], s[1], e[0], e[1]);
  assert.ok(after.p.some(q => q[1] > 13 && q[1] < 25), 'der Weg führt durch die Schneise');
  assert.ok(after.t < before.t * 0.85, `und ist schneller (${after.t.toFixed(1)} s statt ${before.t.toFixed(1)} s)`);
  assert.ok(after.len > before.len, 'obwohl er länger ist');
  // nachgewachsen ist es wieder Wald
  for (const i of X.treesIn(-100, 12, -58, 26, () => true)) if (S.trees[i] === -2) { delete S.trees[i]; g.Bus.emit('tree:regrow', i); }
  assert.ok(wa.density(-80, 19) > 0.9);
  const again = walk(g, s[0], s[1], e[0], e[1]); assert.ok(Math.abs(again.t - before.t) < 0.5);
});

test('Nichts bleibt im Wald hängen: Holzknecht, Jäger, Wolf, Wild, Kuh auf dem Weg zum Stall, Zuzug', () => {
  const g = boot(start({ frozenClock: false, clock: 8, buildings: BASE.buildings.concat([{ type: 'stall', x: 28, z: -8, rot: 0 }, { type: 'weide', x: 30, z: -24, rot: 0 }, { type: 'jagdhuette', x: -30, z: 30, rot: 0 }]), knechte: 4, cows: 3 }), 5), S = g.S();
  const hut = hutOf(g); g.Sim.wald.setArea(hut.id, -78, -30);
  // Kuh tief in den Wald stellen und heimtreiben
  const cow = S.cows[0]; cow.x = -84; cow.z = 44; cow.state = 'graze';
  const stall = S.buildings.find(b => b.type === 'stall'); g.Sim.setShelter(stall.id, true);
  assert.ok(g.run(400, () => cow.state === 'inStall') >= 0, 'die Kuh kommt aus dem Wald in den Stall');
  g.Sim.setShelter(stall.id, false);
  // Wolf vom Waldrand, Wild im Wald
  const w = g.Sim.kampf.spawn('wolf', 2, { x: -92, z: 20 }); assert.equal(w.length, 2);
  const game = g.Sim.nahrung.spawnGame(4, { x: -70, z: 40, rad: 12 });
  const pos = () => S.agents.concat(S.foes, S.game).map(q => [q, q.x, q.z]);
  let p0 = pos(), stuck = new Map();
  for (let k = 0; k < 20; k++) {
    g.run(30);
    for (const [q, x, z] of p0) { if (dist(q.x, q.z, x, z) < 0.05 && q.anim === 'walk') stuck.set(q, (stuck.get(q) || 0) + 1); else stuck.delete(q); }
    p0 = pos();
    for (const q of S.agents.concat(S.cows, S.foes, S.game)) assert.ok(Number.isFinite(q.x) && Number.isFinite(q.z));
  }
  assert.equal([...stuck.values()].filter(n => n >= 3).length, 0, 'niemand läuft auf der Stelle');
  assert.ok(g.Sim.stat('produced.bretter') > 0, 'der Holzknecht arbeitet im Wald');
  assert.ok(w.every(f => !S.foes.includes(f) || dist(f.x, f.z, -92, 20) > 5), 'die Wölfe sind aus dem Wald herausgekommen');
  assert.ok(S.agents.length >= 6);
});

test('Speichern und Laden: Arbeitsgebiet, Markierungen und Waldraster bleiben; alte Stände haben weder noch', () => {
  const g = boot(start()), S = g.S(), wa = g.Sim.wald, hut = hutOf(g);
  wa.setArea(hut.id, -74, 26); wa.setKeep(hut.id, true);
  g.Sim.setStaff(hut.id, 0);
  const { b, c } = build(g, 'wohnhuette', -52, -22, 4);
  g.run(g.BALANCE.wald.selfClear * 2 + 3);
  assert.equal(wa.site(b.id).left, c.trees - 2);
  const dens = () => { const o = []; for (let z = -90; z <= 90; z += 6) for (let x = -90; x <= 90; x += 6) o.push(wa.density(x, z)); return o.join(); };
  const json = g.Sim.serialize(), d0 = dens(), marks = wa.marks().sort().join();
  const h = boot({ clock: 8, weather: 'clear' }); h.Sim.load(json);
  const hb = h.Sim.getB(b.id), hh = h.Sim.getB(hut.id);
  assert.deepEqual(hh.area, { x: -74, z: 26, keep: true, done: false });
  assert.deepEqual(h.Sim.wald.site(hb.id), { n: c.trees, left: c.trees - 2 });
  assert.equal(h.Sim.wald.marks().sort().join(), marks);
  assert.equal((() => { const o = []; for (let z = -90; z <= 90; z += 6) for (let x = -90; x <= 90; x += 6) o.push(h.Sim.wald.density(x, z)); return o.join(); })(), d0, 'das Waldraster folgt dem geladenen Fällzustand');
  assert.ok(!h.Sim.X.blocked(hb.x, hb.z), 'der Bauplatz in Rodung ist auch nach dem Laden begehbar');
  assert.ok(h.run(600, () => hb.prog >= 1) >= 0, 'nach dem Laden wird fertig gerodet und gebaut');
  // im selben Prozess: anderes Spiel, dann laden
  g.Sim.newGame(g.MISSIONS.endlos); assert.equal(g.Sim.wald.marks().length, 0); assert.notEqual(dens(), d0);
  g.Sim.load(json); assert.equal(g.Sim.wald.marks().sort().join(), marks); assert.equal(dens(), d0);
  // alter Stand: ohne Arbeitsgebiet und Markierungen, ein kaputtes Arbeitsgebiet wird verworfen
  const old = JSON.parse(json); for (const q of old.buildings) { delete q.area; delete q.rod; }
  h.Sim.load(old); assert.equal(h.Sim.wald.marks().length, 0); assert.equal(h.Sim.wald.info(hut.id).area, null);
  assert.ok(h.run(60, () => h.Sim.getB(b.id).prog >= 1) >= 0, 'ohne Markierung baut es wie früher sofort');
  const bad = JSON.parse(json); bad.buildings.find(q => q.id === hut.id).area = { x: 'a' }; bad.buildings.find(q => q.id === b.id).rod = { n: 3, left: [999999, 5] };
  h.Sim.load(bad); assert.equal(h.Sim.getB(hut.id).area, undefined); h.run(5);
});

test('Arbeitsgebiet jenseits der Brücke; Schutzwald-Warnung; große Karte: Wald am Zugang zu den Almböden, Wegsuche im Rahmen', () => {
  // klein: Hütte nahe am Bach, Brücke, Gebiet am bewaldeten Ostufer
  const g = boot(start({ buildings: BASE.buildings.concat([{ type: 'holzfaeller', x: 30, z: 4, rot: 0 }, { type: 'bruecke', x: 59, z: 6, rot: 0 }]), knechte: 4 })), S = g.S(), wa = g.Sim.wald;
  const hut = S.buildings.filter(b => b.type === 'holzfaeller')[1], A = [84, 6];
  assert.ok(A[0] > g.Terrain.streamX(A[1]) + 10, 'jenseits des Bachs');
  assert.ok(wa.setArea(hut.id, A[0], A[1]).ok); assert.ok(wa.info(hut.id).trees > 40, 'das Ostufer ist bewaldet');
  assert.ok(g.run(600, () => felled(g).some(i => dist(g.World.trees[i].x, g.World.trees[i].z, A[0], A[1]) <= 22)) >= 0, 'der Holzknecht fällt am anderen Ufer');
  assert.ok(g.run(400, () => g.Sim.stat('produced.bretter') >= 3) >= 0, 'und bringt den Stamm über die Brücke heim');
  // Schutzwald: ein Gebiet in der Sturzbahn über einem Gebäude warnt
  if (g.Sim.events) {
    let found = null; const inner = hz => hz.idx.find(i => i < g.World.playTreeCount && Math.hypot(g.World.trees[i].x, g.World.trees[i].z) < g.Terrain.PLAY_R - 12);   // Schutzwald auf der Spielfläche
    for (const b of S.buildings) { const hz = g.Sim.events.hazard(b.id); if (hz && hz.risk > 0 && inner(hz) !== undefined) { found = [b, hz]; break; } }
    if (!found) { for (let x = -70; x <= 70 && !found; x += 6) for (let z = -90; z <= -40 && !found; z += 6) { if (!g.Sim.canPlace('wohnhuette', x, z, 0, { ignoreAlm: true }).ok) continue; const b = g.Sim.place('wohnhuette', x, z, 0, { free: true, instant: true }), hz = g.Sim.events.hazard(b.id); if (hz.risk > 0 && inner(hz) !== undefined) found = [b, hz]; else g.Sim.demolish(b.id, true); } }
    assert.ok(found, 'es gibt ein Gebäude mit Schutzwald');
    const t = g.World.trees[inner(found[1])], h2 = g.put('holzfaeller', t.x + 14, t.z + 14);
    const sa = wa.setArea(h2.id, t.x, t.z); assert.ok(sa.ok, `Gebiet am Schutzwald (${t.x.toFixed(0)}, ${t.z.toFixed(0)}; Hütte ${h2.x}, ${h2.z}): ${sa.why}`);
    assert.ok(wa.info(h2.id).protect.includes(g.Sim.prop(found[0], 'name')), 'Warnung nennt das geschützte Gebäude');
    assert.deepEqual(wa.info(hut.id).protect, []);
  }
  // mittel/groß: der Weg von der Heimalm zu jedem Almboden führt durch Wald (oder der Boden selbst ist bewaldet)
  for (const size of ['mittel', 'gross']) {
    const q = boot(start({ map: size, knechte: 0, buildings: [BASE.buildings[0]] })), T = q.Terrain, X = q.Sim.X;
    for (const k in T.spots) for (const s of T.spots[k]) {
      const p = q.Sim.findPath(-8, 3, s[0], s[1]); let wood = 0, x = -8, z = 3;
      for (const pt of p) { wood += Math.max(0, X.lineForest(x, z, pt[0], pt[1])); x = pt[0]; z = pt[1]; }
      assert.ok(wood >= 6 || X.treesNear(s[0], s[1], 22).length > 20, `${size}/${k}: Zugang durch den Wald (${wood.toFixed(0)} Waldmeter)`);
      assert.ok(X.treesNear(s[0], s[1], 60).length > 150, `${size}/${k}: die Alm liegt im Wald`);
    }
    // Wegsuche quer über die Karte samt Waldkosten
    const R = T.PLAY_R, t0 = performance.now(); let n = 0;
    for (let i = 0; i < 12; i++) { q.Sim.findPath(-R * 0.68, -R * 0.68 + i, R * 0.68, R * 0.68); q.Sim.findPath(R * 0.6, -R * 0.5 + i, -R * 0.7, 20); n += 2; }
    const ms = (performance.now() - t0) / n;
    assert.ok(ms < 40, `${size}: ${ms.toFixed(2)} ms je Weg`);
    if (process.env.WALD_ZEITEN) console.log(`${size}: ${ms.toFixed(2)} ms je Weg quer über die Karte`);
  }
  // auf „klein“ ist das Ostufer bewaldet: eine Almhütte dort braucht Rodung
  const k = boot(start({ buildings: BASE.buildings.concat([{ type: 'bruecke', x: 59, z: 6, rot: 0 }]) }));
  const c = k.Sim.canPlace('almhuette', 80, 6, 0); assert.ok(c.ok && c.trees >= 5, 'Almhütte am Ostufer: ' + c.note);
});

test('Schneise aus mehreren Gebieten: Verschieben behält „bleibt Wiese“ und lässt die schon gerodete Fläche Wiese', () => {
  const g = boot(start()), S = g.S(), wa = g.Sim.wald, W = g.BALANCE.wald, hut = hutOf(g);
  // zwei überlappende Gebiete im Wald suchen, die die Hütte erreicht
  let A = null, B = null;
  for (let x = -110; x <= 110 && !B; x += 6) for (let z = -110; z <= 110 && !B; z += 6) {
    if (!wa.areaCheck(hut.id, x, z).ok || !wa.areaCheck(hut.id, x + W.radius, z).ok) continue;
    if (g.Sim.X.treesNear(x, z, W.radius).length >= 6 && g.Sim.X.treesNear(x + W.radius, z, W.radius).length >= 6) { A = [x, z]; B = [x + W.radius, z]; }
  }
  assert.ok(B, 'zwei überlappende Waldgebiete gefunden');
  assert.ok(wa.setArea(hut.id, A[0], A[1]).ok); wa.setKeep(hut.id, true);
  const erste = g.Sim.X.treesNear(A[0], A[1], W.radius); for (const i of erste) S.trees[i] = -2;   // als wäre das erste Gebiet gerodet
  assert.ok(wa.setArea(hut.id, B[0], B[1]).ok);
  assert.equal(hut.area.keep, true, 'der Schalter übersteht das Verschieben');
  for (const i of erste) assert.equal(S.trees[i], -2, 'das erste Stück der Schneise bleibt Wiese');
  g.run(g.BALANCE.treeRegrow * 1.5);
  for (const i of erste) assert.equal(S.trees[i], -2, 'auch nach der Nachwachszeit');
});
