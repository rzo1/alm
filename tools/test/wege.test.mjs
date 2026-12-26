// Wege um Zäune, Tröge und Vorbauten (#24, #25): Leute und Vieh benutzen das Gatter, niemand läuft durch Tränke, Unterstand oder Stufen,
// Kühe stehen neben dem Trog, die Milch leidet nicht darunter, und ein verbautes Gatter hält niemanden auf.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const lokal = (b, x, z) => { const a = b.rot * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), dx = x - b.x, dz = z - b.z; return [dx * c - dz * s, dx * s + dz * c]; };
const drin = (r, p, m = 0) => p[0] > r[0] - m && p[0] < r[1] + m && p[1] > r[2] - m && p[1] < r[3] + m;
// am Modell gemessen – bewusst unabhängig von HINDERNIS in 10_data.js
const TROG = [[4.14, 6.86, -4.27, -2.73], [-5.6, -5.4, 2.4, 2.6]], TROG2 = TROG.concat([[-7.5, -2.9, -5.9, -2.9], [1.05, 4.15, -5.29, -3.91]]);
const STUFEN = { almhaus: [[-1.1, 1.5, 4, 5.2], [-5, -2.7, 4, 5.4]], wohnhuette: [[-2.35, -0.45, 3, 3.95]], stall: [[-4.5, -3.2, 3.5, 4.4], [2.5, 4.7, 3.5, 4.25], [5, 6.2, -3.1, -1.3]] };
const wieder = o => JSON.parse(JSON.stringify(o));

// Alm mit gedrehter Weide und gedrehten Häusern, Ausbaustufe lvl
function alm(rot, lvl, extra = {}) {
  const g = boot({ clock: 6, weather: 'clear', res: { taler: 300, bretter: 60, proviant: 3000 }, buildings: [], agents: [{ name: 'Vroni', look: 'vroni', x: -1, z: 8 }, { name: 'Sepp', look: 'sepp', x: 1, z: 9 }], ration: 1, ...extra }, 3 + rot);
  const S = g.S();
  for (const [t, x, z] of [['almhaus', -8, -3], ['wohnhuette', 9, -19], ['wohnhuette', -22, -22], ['weide', 30, -25], ['stall', 28, -7], ['sennerei', 13, 1]]) {
    let q = null; for (let d = 0; d < 16 && !q; d++) for (let a = 0; a < 6.3 && !q; a += 0.5) { const X = Math.round(x + Math.cos(a) * d), Z = Math.round(z + Math.sin(a) * d); if (g.Sim.canPlace(t, X, Z, rot, { ignoreAlm: true }).ok) q = [X, Z]; }
    const b = g.Sim.place(t, q[0], q[1], rot, { free: true, instant: true }); if (lvl) { b.lvl = 1; g.Bus.emit('building:upgraded', b); }
  }
  const st = g.Sim.builtOf('stall')[0], w = g.Sim.builtOf('weide')[0]; for (let i = 0; i < 5; i++) { S.res.taler = 99; g.Sim.buyCow(st.id); }
  for (const c of S.cows) { const p = g.Sim.X.pasturePoint(c); Object.assign(c, { x: p[0], z: p[1], state: 'graze', path: null, moving: false, t: 1 }); }
  return Object.assign(g, { st, w });
}

for (const rot of [0, 1, 2, 3]) test(`Weide in Drehung ${rot}: Leute durchs Gatter, um Trog und Stufen herum; Kühe stehen nie im Trog; Milch kommt`, () => {
  for (const lvl of [0, 1]) {
    const g = alm(rot, lvl), S = g.S(), H = lvl ? TROG2 : TROG, war = new Map(); let leute = 0, kuehe = 0, trinkt = 0; const fehl = { trog: 0, zaun: 0, stufen: 0, kuh: 0 };
    for (let t = 0; t < 900; t += 0.1) {
      for (let i = 0; i < 3; i++) g.Sim.update(1 / 30);
      for (const a of S.agents) {
        if (a.asleep) continue; leute++; const p = lokal(g.w, a.x, a.z), i = Math.abs(p[0]) < 8.6 && Math.abs(p[1]) < 6.6;
        if (H.some(r => drin(r, p))) fehl.trog++;
        if (war.has(a.id) && war.get(a.id) !== i && !(Math.abs(p[0]) < 1.6 && p[1] > 5)) fehl.zaun++; war.set(a.id, i);
        for (const b of S.buildings) if (STUFEN[b.type]) { const l = lokal(b, a.x, a.z); if (STUFEN[b.type].some(r => drin(r, l))) fehl.stufen++; }
      }
      for (const c of S.cows) if (c.state !== 'inStall') { kuehe++; const p = lokal(g.w, c.x, c.z); if (H.some(r => drin(r, p, 0.3))) fehl.kuh++; if (c.state === 'graze' && !c.moving && drin(TROG[0], p, 1.5)) trinkt++; }
    }
    assert.deepEqual(fehl, { trog: 0, zaun: 0, stufen: 0, kuh: 0 }, `Stufe ${lvl}`); assert.ok(leute > 5000 && kuehe > 5000);
    assert.ok(trinkt > 50, 'ab und zu steht eine Kuh am Trog'); assert.ok(g.Sim.stat('produced.milch') >= 15, `Milch: ${g.Sim.stat('produced.milch')} Kannen`);
  }
});

test('Verbautes Gatter: Niemand bleibt hängen, die Kühe werden weiter gemolken', () => {
  const g = alm(0, 0), S = g.S(), w = g.w;
  for (const x of [-4, -2, 0, 2, 4]) for (const z of [8, 10]) g.Sim.place('palisade', w.x + x, w.z + z, 0, { free: true, instant: true });
  const m = g.Sim.stat('produced.milch'), d = g.Sim.doorOf(S.buildings.find(b => b.type === 'almhaus')), X = g.Sim.X;
  const geht = (ax, az, bx, bz) => { const e = { x: ax, z: az, pi: 0 }, p = g.Sim.findPath(ax, az, bx, bz); for (let i = 0; i < 90 * 30; i++) if (X.follow(e, p, 3.6, 1 / 30)) return Math.hypot(e.x - bx, e.z - bz) < 1; return false; };
  assert.ok(geht(w.x, w.z, d[0], d[1]), 'kommt von der Weide herunter'); assert.ok(geht(d[0], d[1], w.x, w.z), 'und wieder hinauf');
  g.run(300); assert.ok(g.Sim.stat('produced.milch') > m + 3, 'der Hirte melkt weiter');
  g.Sim.setShelter(g.st.id, true); assert.ok(g.run(240, () => S.cows.every(c => c.state === 'inStall')) >= 0, 'alle Kühe finden in den Stall');
  g.Sim.setShelter(g.st.id, false); assert.ok(g.run(240, () => S.cows.every(c => c.state === 'graze')) >= 0, 'und wieder auf die Weide');
});

test('Alter Spielstand: Kühe im Trog kommen von selbst heraus, auch nachts; ebenso beim Ausbau mit Unterstand', () => {
  const g = alm(1, 0), S0 = g.S(), t = g.Sim.localToWorld(g.w, 5.5, -3.5);
  S0.clock = 23; for (const c of S0.cows.slice(0, 2)) Object.assign(c, { x: t[0], z: t[1], state: 'graze', moving: false, path: null, t: 9 });
  g.Sim.load(g.Sim.serialize()); const S = g.S(), w = S.buildings.find(b => b.type === 'weide'), im = (c, H) => H.some(r => drin(r, lokal(w, c.x, c.z)));
  assert.ok(S.cows.some(c => im(c, TROG))); assert.ok(g.run(6, () => !S.cows.some(c => im(c, TROG))) >= 0, 'nach wenigen Sekunden draußen');
  const u = g.Sim.localToWorld(w, -5.2, -4.4); Object.assign(S.cows[0], { x: u[0], z: u[1], state: 'graze', moving: false, path: null, t: 9 });
  w.lvl = 1; g.Bus.emit('building:upgraded', w); assert.ok(g.run(6, () => !S.cows.some(c => im(c, TROG2))) >= 0, 'macht dem Unterstand Platz');
});

test('Alter Spielstand: Auch eine Kuh, die gerade in den Trog hineinläuft, bleibt daneben stehen', () => {
  const g = alm(2, 0), c = g.S().cows[0], a = g.Sim.localToWorld(g.w, 5.5, 1), t = g.Sim.localToWorld(g.w, 5.5, -3.5);
  g.run(5); Object.assign(c, { x: a[0], z: a[1], state: 'graze', moving: true, path: [t], pi: 0, t: 18, milk: 0, hold: null }); g.Sim.load(g.Sim.serialize());
  const S = g.S(), w = S.buildings.find(b => b.type === 'weide'), k = S.cows.find(q => q.id === c.id); S.frozenClock = true; S.clock = 11; let drinnen = 0;
  for (let i = 0; i < 300; i++) { g.run(0.05); if (TROG.some(r => drin(r, lokal(w, k.x, k.z)))) drinnen++; } assert.equal(drinnen, 0);
});

test('Wer jeden Takt mit frischem Weg geht (Festgäste, Wartende), pendelt nicht vor dem Gatter', () => {
  const g = alm(1, 0), X = g.Sim.X;
  for (const [A, B] of [[[4, 9], [7, 3]], [[7, 3], [12, 3]], [[-6, 10], [-6, -1]], [[-6, -1], [-10, 2]], [[0, 10], [0, 0]]]) {
    const a = g.Sim.localToWorld(g.w, ...A), b = g.Sim.localToWorld(g.w, ...B), e = { x: a[0], z: a[1], pi: 0 }; let k = 0;
    for (; k < 900 && Math.hypot(e.x - b[0], e.z - b[1]) > 0.3; k++) { e.pi = 0; X.follow(e, [b.slice()], 3, 1 / 30); }
    assert.ok(k < 900, `von ${A} nach ${B}`);
  }
});

test('Jede Tür bleibt erreichbar, und kein Weg führt durch Mauern oder Vorbauten', () => {
  const g = boot(Object.assign(wieder(ALM), { cows: 0 })), X = g.Sim.X; let n = 0;
  for (const b of g.S().buildings) if (!g.BUILDINGS[b.type].open) for (const l of g.BUILDINGS[b.type].levels ? [0, 1] : [0]) {
    b.lvl = l; X.rebuildNav(); const d = g.Sim.doorOf(b);
    assert.ok(!X.solids.some(r => d[0] > r.x0 && d[0] < r.x1 && d[1] > r.z0 && d[1] < r.z1), `${b.type}: vor der Tür ist frei`);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, x = b.x + Math.sin(a) * 12, z = b.z + Math.cos(a) * 12; if (X.blocked(x, z) || X.solids.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) continue;
      const p = g.Sim.findPath(x, z, d[0], d[1], true); if (!p) continue; n++; const e = p[p.length - 1];
      assert.ok(Math.hypot(e[0] - d[0], e[1] - d[1]) < 0.01, `${b.type}: der Weg endet an der Tür`);
      let q = [x, z]; for (const r of p) { const k = Math.ceil(Math.hypot(r[0] - q[0], r[1] - q[1]) / 0.1); for (let j = 0; j <= k; j++) { const px = q[0] + (r[0] - q[0]) * j / k, pz = q[1] + (r[1] - q[1]) * j / k, s = X.solids.find(o => px > o.x0 + 0.02 && px < o.x1 - 0.02 && pz > o.z0 + 0.02 && pz < o.z1 - 0.02); assert.ok(!s || !s.haus, `${b.type}: der Weg führt durch ein Haus`); } q = r; }
    }
  }
  assert.ok(n > 60);
});

test('Feinde kümmert der Zaun nicht; Leute und Vieh finden das Gatter schon bei der Wegsuche', () => {
  const g = alm(0, 0), X = g.Sim.X, w = g.w, A = [w.x, w.z - 12], B = [w.x, w.z - 2], quer = p => { let q = A; return p.some(r => { const z = X.zaunQuer(q[0], q[1], r[0], r[1]); q = r; return z; }); };
  assert.equal(quer(X.pathRaw(...A, ...B)), true); assert.equal(quer(g.Sim.findPath(...A, ...B)), false);
  const f = { x: A[0], z: A[1], pi: 0 }, pf = [B.slice()]; for (let i = 0; i < 200; i++) X.follow(f, pf, 4, 1 / 30, 1, true); assert.equal(pf.length, 1); assert.ok(Math.hypot(f.x - B[0], f.z - B[1]) < 0.1);
  const m = { x: A[0], z: A[1], pi: 0 }, pm = [B.slice()]; X.follow(m, pm, 4, 1 / 30); assert.ok(pm.length > 2, 'ein Mensch geht auch auf fester Bahn außen herum zum Gatter');
});

test('Pferch und Koben: Schweine und Schafe stehen nicht im Trog', () => {
  const g = boot(Object.assign(wieder(ALM), { cows: 0 })), S = g.S(), sau = g.put('saustall', -10, 30), sf = g.put('schaeferei', 40, 30); S.frozenClock = true; S.clock = 11;
  for (let i = 0; i < 6; i++) { S.res.taler = 500; g.Sim.sau.buyPig(sau.id); } g.Sim.schafe.add(14, { f: sf.id }); g.Sim.schafe.keep(sf.id, true);
  let n = 0, bad = 0; g.run(5);
  for (let t = 0; t < 400; t += 0.5) {
    g.run(0.5);
    for (const p of S.pigs) if (p.st === 'out') { n++; if (drin([-4.2, -2, 2.95, 3.55], lokal(sau, p.x, p.z))) bad++; }
    for (const s of S.sheep) if (s.in && !s.mv) { n++; const p = lokal(sf, s.x, s.z); if (drin([0.08, 0.52, 0.95, 2.25], p) || drin([4.07, 4.63, -2.65, -0.75], p)) bad++; }
  }
  assert.ok(n > 3000, `${n} Proben`); assert.equal(bad, 0);
});

// Zusammenspiel mit dem Gewitter (#27, #29) und den Mägden (#31): Wer beim Losbrechen auf der Weide steht, geht durchs Gatter heim und um die Stufen herum
test('Gewitter: Knechte, Mägde und der Hirte gehen durchs Gatter und nicht durch Vorbauten unter Dach', () => {
  for (const rot of [0, 1, 2, 3]) for (const lvl of [0, 1]) {
    const g = alm(rot, lvl), S = g.S(), X = g.Sim.X, H = lvl ? TROG2 : TROG;
    const neu = ['f', 'm', 'f', 'm'].map((geschlecht, i) => X.addAgent({ name: 'Probe' + i, look: 'knecht', g: geschlecht, x: S.agents[0].x, z: S.agents[0].z })); g.run(20);
    // in der freien Mitte und an der gatterfernen Seite der Weide verteilt
    neu.forEach((a, i) => { const p = g.Sim.localToWorld(g.w, -4 + i * 2, 0); Object.assign(a, { x: p[0], z: p[1], plan: [], path: null }); });
    g.Sim.setWeather('storm', 200, 'clear', 4000);
    const war = new Map(), fehl = { trog: 0, zaun: 0, stufen: 0 }, schau = () => {
      for (const a of S.agents) {
        const p = lokal(g.w, a.x, a.z), i = Math.abs(p[0]) < 8.6 && Math.abs(p[1]) < 6.6;
        if (H.some(r => drin(r, p))) fehl.trog++;
        if (war.has(a.id) && war.get(a.id) !== i && !(Math.abs(p[0]) < 1.6 && p[1] > 5)) fehl.zaun++; war.set(a.id, i);
        for (const b of S.buildings) if (STUFEN[b.type]) { const l = lokal(b, a.x, a.z); if (STUFEN[b.type].some(r => drin(r, l))) fehl.stufen++; }
      }
    };
    g.run(60, () => { schau(); return neu.every(a => g.Sim.imHaus(a)); });
    assert.ok(neu.every(a => g.Sim.imHaus(a)), `Drehung ${rot}, Stufe ${lvl}: alle unter Dach (${neu.map(a => a.status)})`);
    const h = S.agents.find(a => a.job === g.st.id); assert.ok(h, 'es gibt einen Hirten'); g.Sim.setShelter(g.st.id, true);
    g.run(120, () => { schau(); return g.Sim.imHaus(h); });
    assert.ok(g.Sim.imHaus(h), `Drehung ${rot}, Stufe ${lvl}: der Hirte folgt der Herde in den Stall (${h.status})`);
    g.Sim.setWeather('clear', 4000); g.run(30, () => { schau(); });
    assert.ok(!S.agents.some(a => g.Sim.imHaus(a)), 'danach sind alle wieder draußen');
    assert.deepEqual(fehl, { trog: 0, zaun: 0, stufen: 0 }, `Drehung ${rot}, Stufe ${lvl}`);
  }
});

// Schafe gehen beim Aus- und Eintrieb durchs Gatter des Pferchs, nicht durch die Hürden und nicht durch das Haus
test('Schafe: Aus- und Eintrieb nur durchs Gatter, alle kommen an', () => {
  for (const rot of [0, 1, 2, 3]) {
    const g = boot(ALM, 3 + rot), S = g.S(), f = g.put('schaeferei', -10, 32, rot); g.run(3); g.Sim.schafe.add(20, { f: f.id, wool: 0.2 }); S.frozenClock = true; S.clock = 10;
    g.Sim.setWeather('clear', 99999); g.Sim.events.random(false);
    const war = new Map(), P = [-0.5, 5.1, -3.8, 3.4], fehl = { hurde: 0, haus: 0 }; let quer = 0;
    const schau = () => {
      for (const s of S.sheep) {
        const p = lokal(f, s.x, s.z), i = drin(P, p);
        if (war.has(s.id) && war.get(s.id) !== i) { quer++; if (!(Math.abs(p[0] - 2.3) < 0.85 && p[1] > 2.5)) fehl.hurde++; } war.set(s.id, i);
        if (drin([-5.4, -0.6, -4.4, 4.4], p)) fehl.haus++;
      }
    };
    f.keep = true; g.run(60); Object.assign(fehl, { hurde: 0, haus: 0 }); schau(); Object.assign(fehl, { hurde: 0, haus: 0 });
    assert.equal(g.Sim.schafe.flock(f.id).pen, 20, `Drehung ${rot}: zu Beginn alle im Pferch`);
    for (let k = 0; k < 3; k++) {
      f.keep = false; g.run(50, () => { schau(); }); assert.equal(g.Sim.schafe.flock(f.id).pen, 0, `Drehung ${rot}: alle draußen`);
      f.keep = true; g.run(90, () => { schau(); }); assert.ok(g.Sim.schafe.flock(f.id).pen >= 19, `Drehung ${rot}: wieder im Pferch (${g.Sim.schafe.flock(f.id).pen})`);
    }
    assert.ok(quer >= 100, `${quer} Durchgänge`); assert.deepEqual(fehl, { hurde: 0, haus: 0 }, `Drehung ${rot}`);
  }
});
