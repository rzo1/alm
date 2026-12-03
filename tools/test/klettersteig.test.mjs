// Tests zu Gipfel, Klettersteig und Bergzeug: Der Eiskogel ist ein eigenständiger Berg abseits des Jochs und der höchste Punkt seiner
// Umgebung; der Anstieg führt in Kehren hinauf (Wegsteigung begrenzt); Felsabschnitte sind ohne „Drahtseil und Klammern“ für alle gesperrt;
// wer über Gletscher und Fels geht, leiht sich ein Bergzeug aus dem Vorrat – ohne geht im Fels nichts und auf dem Gletscher nur riskant.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';
import { createHash } from 'node:crypto';

const HG = { size: 'mittel', land: 'hochgebirge' }, HGG = { size: 'gross', land: 'hochgebirge' }, BA = { size: 'gross', land: 'bergalm' };
const LEER = { clock: 8, weather: 'clear' };
const alm = (map, extra) => Object.assign({ mode: 'endless', seasons: true, map }, JSON.parse(JSON.stringify(ALM)), extra);
const quiet = g => { g.Sim.events.random(false); g.S().berg.wsGap = 1e9; };
const rich = (g, zeug = 12) => Object.assign(g.S().res, { bretter: 900, eisen: 90, taler: 900, proviant: 5000, bergzeug: zeug });
const seg = (g, id) => g.Sim.berg.segments().find(s => s.id === id);
const ersch = (g, id) => g.Sim.berg.erschlossen().find(e => e.id === id);
const duty = (g, k) => g.S().agents.filter(a => a.duty && a.duty.k === k);
const setSeil = (g, id, v = 1) => { const e = g.S().berg.seg[id] || (g.S().berg.seg[id] = { s: {}, job: null }); e.s.seil = v; };
const klettersteig = g => { for (const s of g.Sim.berg.segments()) if (s.klettern) setSeil(g, s.id); };
const start = (map, extra) => { const g = boot(alm(map, Object.assign({ clock: 7 }, extra))); quiet(g); g.S().frozenClock = true; return g; };
// größte Steigung entlang einer Strecke, in Meterschritten gemessen
function steil(T, a, b) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len)); let m = 0, h0 = T.h(a[0], a[1]);
  for (let k = 1; k <= n; k++) { const h1 = T.h(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); m = Math.max(m, Math.abs(h1 - h0) / (len / n)); h0 = h1; }
  return m;
}
const KARTEN = [HG, HGG, BA, Object.assign({ seed: 9 }, HG), Object.assign({ seed: 2 }, BA)];
const name = m => `${m.land}/${m.size}${m.seed ? ' (Saat ' + m.seed + ')' : ''}`;

for (const map of KARTEN) test(`Eiskogel ${name(map)}: eigenständiger Berg abseits des Jochs, höchster Punkt im Umkreis von 300 m`, () => {
  const T = boot(Object.assign({ map }, LEER)).Terrain, G = T.summit, P = T.pass, hP = T.h(P.x, P.z);
  assert.equal(G.name, 'Eiskogel'); assert.ok(Math.abs(G.y - T.h(G.x, G.z)) < 0.01);
  assert.ok(Math.hypot(G.x - P.x, G.z - P.z) >= 120, 'weit weg vom Joch: ' + Math.hypot(G.x - P.x, G.z - P.z).toFixed(0) + ' m');
  assert.ok(G.y > hP + 140, `hoch über dem Joch: ${G.y.toFixed(0)} gegen ${hP.toFixed(0)}`); assert.ok(G.y > T.h(0, 0) + 170, 'hoch über der Alm');
  assert.ok(!T.inPlay(G.x, G.z) && Math.hypot(G.x, G.z) > T.PLAY_R + 30, 'außerhalb der Spielfläche');
  assert.ok(Math.abs(G.x) < T.HALF - 15 && Math.abs(G.z) < T.HALF - 15, 'im fein gezeichneten Gelände (Figuren stehen auf dem Boden, den man sieht)');
  let top = -1e9, at = null;
  for (let x = G.x - 300; x <= G.x + 300; x += 4) for (let z = G.z - 300; z <= G.z + 300; z += 4) {
    const d = Math.hypot(x - G.x, z - G.z); if (d > 300 || d < 5) continue;
    const y = T.raw(x, z); if (y > top) { top = y; at = [x, z, d]; }
  }
  assert.ok(top < G.y, `nichts im Umkreis ist höher: ${top.toFixed(1)} bei ${at} gegen Gipfel ${G.y.toFixed(1)}`);
  // … und er überragt, was 60–300 m entfernt liegt, deutlich (ein Berg, kein Buckel im Hang)
  let far = -1e9; for (let x = G.x - 300; x <= G.x + 300; x += 6) for (let z = G.z - 300; z <= G.z + 300; z += 6) { const d = Math.hypot(x - G.x, z - G.z); if (d >= 60 && d <= 300) far = Math.max(far, T.raw(x, z)); }
  assert.ok(far < G.y - 25, `Umgebung ab 60 m mindestens 25 m tiefer: ${far.toFixed(0)} gegen ${G.y.toFixed(0)}`);
  // rundum fällt es ab
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; assert.ok(T.raw(G.x + Math.cos(a) * 30, G.z + Math.sin(a) * 30) < G.y - 12, 'Flanke bei ' + k * 30 + '°'); }
  // die Kamera darf dem Anstieg bis zum Gipfel folgen
  const v = T.view; assert.deepEqual([v.bx, v.bz], [G.x, G.z]); assert.ok(v.r >= 40);
});

for (const map of KARTEN.concat([{ size: 'klein', land: 'alm' }, { size: 'mittel', land: 'alm' }, { size: 'gross', land: 'alm' }])) test(`Gipfelanstieg ${name(map)}: Kehren statt Falllinie – nirgends steiler als 1,2 entlang des Wegs`, () => {
  const T = boot(Object.assign({ map }, LEER)).Terrain, R = T.routes.gipfel, p = R.pts, G = T.summit, n0 = R.n0;
  assert.deepEqual(p[p.length - 1], [G.x, G.z]); assert.equal(R.segs[R.segs.length - 1].b, p.length - 1);
  for (let i = 1; i < R.segs.length; i++) assert.equal(R.segs[i].a, R.segs[i - 1].b, 'Abschnitte schließen aneinander an');
  let worst = 0, len = 0;
  for (let i = n0; i < p.length - 1; i++) { worst = Math.max(worst, steil(T, p[i], p[i + 1])); len += Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); assert.ok(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) < 9, 'keine Sprünge im Weg'); }
  assert.ok(worst <= 1.2, 'größte Wegsteigung im Anstieg ' + worst.toFixed(2));
  for (const s of R.segs) if (s.a >= n0) { assert.ok(s.steil <= 1.2 && s.steil > 0); assert.equal(s.klettern, s.gefahr === 'fels'); assert.ok(s.b > s.a); }
  if (!T.pass) { assert.deepEqual(R.segs.map(s => s.id), ['kar', 'schrofen', 'rinne', 'grat']); assert.equal(n0, 0); return; }
  // Gletscherkarten: bis zum Joch ist der Anstieg der Passsteig (flach), dann Felsstufe – Rinne – Grat
  const pass = T.routes.pass;
  assert.deepEqual(p.slice(0, n0 + 1), pass.pts); assert.deepEqual(R.segs.map(s => s.id), pass.segs.map(s => s.id).concat(['wand', 'rinne', 'grat']));
  for (let i = 0; i < n0; i++) assert.ok(steil(T, p[i], p[i + 1]) <= 0.7, 'Passsteig bleibt ein Gehweg: ' + steil(T, p[i], p[i + 1]).toFixed(2));
  // Kehren: der Weg ist viel länger als die Luftlinie, bleibt aber unter der Steilheit der Falllinie, und er wechselt mehrfach die Richtung
  const air = Math.hypot(G.x - p[n0][0], G.z - p[n0][1]), climb = G.y - T.h(p[n0][0], p[n0][1]);
  assert.ok(len > air * 1.8, `Weg ${len.toFixed(0)} m gegen Luftlinie ${air.toFixed(0)} m`); assert.ok(climb / air > 0.9, 'die Falllinie wäre steiler als 0,9: ' + (climb / air).toFixed(2));
  let turns = 0; for (let i = n0 + 1; i < p.length - 1; i++) { const ax = p[i][0] - p[i - 1][0], az = p[i][1] - p[i - 1][1], bx = p[i + 1][0] - p[i][0], bz = p[i + 1][1] - p[i][1]; if ((ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz)) < 0.2) turns++; }
  assert.ok(turns >= 4, 'Kehren: ' + turns);
  for (let i = n0 + 1; i < p.length; i++) assert.ok(T.h(p[i][0], p[i][1]) > T.h(p[n0][0], p[n0][1]) - 12, 'der Anstieg taucht nicht in den Trog jenseits des Jochs ab');
});

test('Die Wand ist eine Sperre: ohne Drahtseil kommt kein Träger hinauf, die Reihenfolge ist Felsstufe → Grat → Kreuz', () => {
  const g = start(HG), B = g.Sim.berg, S = g.S(), T = g.Terrain, P = T.pass, K = g.BALANCE.berg; rich(g);
  assert.equal(B.offen('gipfel'), false); assert.equal(B.offen('wand'), false); assert.equal(B.offen('joch'), true); assert.equal(B.sperre().id, 'wand');
  assert.deepEqual(B.segments().filter(s => s.klettern).map(s => s.id), ['wand', 'grat']); assert.equal(seg(g, 'wand').offen, false);
  assert.equal(ersch(g, 'gipfel').stufe, 0); assert.match(ersch(g, 'gipfel').hinweis, /Felsstufe.*Gipfelgrat.*Drahtseil/);
  // das Kreuz lässt sich stiften und zimmern – aber hinauf geht niemand
  assert.equal(B.kreuzStart().ok, true); assert.ok(g.run(900, () => B.kreuz().st === 2) >= 0);
  let far = 0; g.run(500, () => { for (const a of S.agents) far = Math.max(far, P.z - a.z); });
  assert.ok(far < 6, 'niemand ist über das Joch hinausgekommen: ' + far.toFixed(1)); assert.equal(B.kreuz().balken, 0); assert.equal(duty(g, 'kreuz').length, 0);
  assert.ok(g.toasts.some(t => /Gipfelkreuz wartet.*Felsstufe.*nicht gesichert/.test(t)), 'eine Meldung sagt, was fehlt'); assert.match(ersch(g, 'gipfel').hinweis, /wartet.*Drahtseil/);
  // der Grat lässt sich erst sichern, wenn die Felsstufe gangbar ist
  assert.match(B.options('grat').find(o => o.art === 'seil').why, /Felsstufe/); assert.equal(B.secure('grat', 'seil').ok, false); assert.equal(B.secure('rinne', 'stangen').ok, false);
  assert.equal(B.secure('wand', 'seil').ok, true);
  assert.ok(g.run(60, () => duty(g, 'steigbau').length >= 1 && duty(g, 'steigbau').every(a => a.zeug)) >= 0, 'der Bautrupp nimmt Bergzeug mit');
  assert.ok(g.run(4000, () => seg(g, 'wand').arten.seil === 1) >= 0, 'Klettersteig durch die Felsstufe'); assert.equal(B.offen('wand'), true); assert.equal(B.offen('gipfel'), false); assert.equal(B.sperre().id, 'grat');
  g.run(200); assert.equal(B.kreuz().balken, 0, 'immer noch kein Balken oben');
  assert.equal(B.secure('grat', 'seil').ok, true); assert.ok(g.run(6000, () => seg(g, 'grat').arten.seil === 1) >= 0); assert.equal(B.offen('gipfel'), true); assert.equal(B.sperre(), null);
  g.run(3); assert.equal(ersch(g, 'gipfel').zustand, 'im Bau');
  // jetzt steigen die Träger auf
  assert.ok(g.run(3000, () => B.kreuz().balken >= 1) >= 0, 'der erste Balken ist oben');
  // Verfall unter die Schwelle sperrt wieder – wer oben ist, kommt noch herunter
  assert.ok(g.run(900, () => duty(g, 'kreuz').some(a => !T.inPlay(a.x, a.z) && a.z < P.z - 20)) >= 0, 'ein Träger ist im Fels');
  const up = duty(g, 'kreuz').find(a => !T.inPlay(a.x, a.z) && a.z < P.z - 20); setSeil(g, 'wand', K.zeug.seil - 0.05);
  assert.equal(B.offen('gipfel'), false); const n = B.kreuz().balken;
  assert.ok(g.run(900, () => S.agents.every(a => a.z > P.z + 4)) >= 0, 'alle sind wieder herunten'); assert.ok(S.agents.includes(up));
  g.run(300); assert.ok(B.kreuz().balken <= n + 1); assert.equal(duty(g, 'kreuz').length, 0, 'der Kreuzbau ruht');
  setSeil(g, 'wand', 1); assert.ok(g.run(20000, () => B.kreuz().st === 4) >= 0, 'mit ausgebessertem Seil geht es weiter');
});

test('Ohne Bergzeug steigt niemand in den Fels; die Träger leihen es aus dem Vorrat und bringen es zurück', () => {
  const g = start(HG), B = g.Sim.berg, S = g.S(), T = g.Terrain, P = T.pass, Z = g.BALANCE.berg.kreuz; rich(g, 0); klettersteig(g);
  assert.deepEqual(B.zeug(), { vorrat: 0, unterwegs: 0, gesamt: 0, fuehrer: false });
  assert.match(ersch(g, 'gipfel').hinweis, /Bergzeug/); assert.equal(ersch(g, 'gipfel').stufe, 1); assert.equal(ersch(g, 'gipfel').zustand, 'klettersteig');
  assert.match(B.options('grat').find(o => o.art === 'stangen').why, /Bergzeug/, 'auch der Bautrupp braucht es im Fels'); assert.equal(B.options('zunge').find(o => o.art === 'stangen').ok, true, 'auf dem Gletscher kein Verbot');
  B.kreuzStart(); assert.ok(g.run(900, () => B.kreuz().st === 2) >= 0);
  let far = 0; g.run(400, () => { for (const a of S.agents) far = Math.max(far, P.z - a.z); });
  assert.ok(far < 6); assert.equal(B.kreuz().balken, 0); assert.ok(g.toasts.some(t => /Gipfelkreuz wartet.*Bergzeug/.test(t)), 'Meldung: Bergzeug fehlt');
  // zwei Stück: zwei Träger gehen, der dritte bleibt unten
  S.res.bergzeug = 2;
  assert.ok(g.run(600, () => duty(g, 'kreuz').length === 2 && duty(g, 'kreuz').every(a => a.zeug === 1)) >= 0, 'zwei Träger mit Bergzeug');
  assert.deepEqual(B.zeug(), { vorrat: 0, unterwegs: 2, gesamt: 2, fuehrer: false }); g.run(120); assert.equal(duty(g, 'kreuz').length, 2);
  S.res.bergzeug += 4;
  assert.ok(g.run(200, () => duty(g, 'kreuz').length === Z.traeger) >= 0, 'mit mehr Bergzeug gehen alle Träger'); assert.equal(B.zeug().gesamt, 6); assert.equal(B.zeug().unterwegs, Z.traeger);
  assert.ok(g.run(30000, () => B.kreuz().st === 4) >= 0, 'das Kreuz steht');
  assert.ok(g.run(1500, () => duty(g, 'kreuz').length === 0 && S.agents.every(a => !a.zeug)) >= 0, 'alle sind herunten und haben abgegeben');
  assert.equal(S.res.bergzeug, 6, 'kein Stück verbraucht'); assert.equal(B.zeug().unterwegs, 0);
});

test('Gletscher ohne Bergzeug: kein Verbot, aber Spaltengefahr auch am Steig und langsamer; mit Bergzeug wie bisher', () => {
  const g = start(HG), B = g.Sim.berg, S = g.S(), T = g.Terrain, K = g.BALANCE.berg, r = T.route('pass'), z = T.routes.pass.segs.find(s => s.id === 'bruch'), m = r[Math.round((z.a + z.b) / 2)];
  assert.ok(T.ice(m[0], m[1]) > 0.9);
  assert.equal(B.risk(m[0], m[1], { zeug: 1 }), 0, 'mit Bergzeug ist der Steig bei gutem Wetter sicher'); assert.ok(B.risk(m[0], m[1], { zeug: 0 }) >= K.zeug.spalte, 'ohne nicht');
  const c = T.crevasses[0]; assert.ok(Math.abs(B.risk(c.x, c.z, { zeug: 0 }) / B.risk(c.x, c.z, { zeug: 1 }) - K.zeug.crev) < 1e-9);
  // Trieb und Schwärzer: nur riskanter
  assert.equal(B.gefahr(), K.zeug.schmuggel); const d0 = B.danger(m[0], m[1]).crevasse;
  S.res.bergzeug = 2; assert.equal(B.gefahr(), 1); const d1 = B.danger(m[0], m[1]).crevasse; assert.ok(Math.abs(d0 / d1 - K.zeug.herd) < 1e-9, `Herde ohne ${d0} gegen mit ${d1}`);
  // Stürze: viele Gänge über den Gletscher, einmal ohne, einmal mit
  const count = zeug => { let n = 0; for (let i = 0; i < 20000; i++) if (B.check({ x: m[0], z: m[1], zeug }, 0.5)) n++; return n; };
  assert.equal(count(1), 0); const ohne = count(0); assert.ok(ohne > 10 && ohne < 80, 'Stürze ohne Bergzeug: ' + ohne);
  // Tempo: ein Läufer ohne Bergzeug braucht über das Eis deutlich länger
  const lauf = zeug => {
    S.res.bergzeug = zeug ? 1 : 0; B.autoRescue(false);
    const a = g.Sim.X.addAgent({ name: 'Läufer', look: 'knecht', x: r[z.a - 1][0], z: r[z.a - 1][1] }), ziel = r[z.b + 1], path = r.slice(z.a, z.b + 2).map(p => [p[0], p[1]]);
    a.plan = [Object.assign(g.Sim.X.go(ziel[0], ziel[1], 'läuft'), { path })]; a.pi = 0; a.duty = { k: 'bergung', f: -1 };   // am Seil: kein Unfall, der die Messung stört
    let t = 0; while (t < 200 && Math.hypot(a.x - ziel[0], a.z - ziel[1]) > 0.5) { a.duty = { k: 'bergung', f: -1 }; if (!a.plan.length) break; g.Sim.update(1 / 30); t += 1 / 30; }
    const had = a.zeug; a.duty = null; S.agents.splice(S.agents.indexOf(a), 1); g.Bus.emit('agent:remove', a); return [t, had];
  };
  const [tMit, hatte] = lauf(true), [tOhne, hatteNicht] = lauf(false);
  assert.equal(hatte, 1, 'wer aufs Eis geht, nimmt sich ein Bergzeug'); assert.equal(hatteNicht, undefined); assert.equal(S.res.bergzeug, 0);
  assert.ok(tOhne > tMit * 1.35, `ohne ${tOhne.toFixed(1)} s gegen mit ${tMit.toFixed(1)} s`);
});

test('Bergzeug nimmt nur, wer wirklich aufs Eis oder in den Fels geht – und wer von der Alm verschwindet, hat es nicht mitgenommen', () => {
  const g = start(HG), B = g.Sim.berg, S = g.S(), T = g.Terrain, r = T.route('pass'), z = T.routes.pass.segs.find(s => s.id === 'zunge'); rich(g, 3); B.autoRescue(false);
  // am Bergsee, nördlicher als der Einstieg in die Gletscherzunge, aber auf der Wiese: kein Bergzeug
  const see = T.lakes[0], a = S.agents[3], b = S.agents[4]; assert.ok(see.z - 14 < r[z.a][1] + 30 && T.ice(see.x, see.z - 14) === 0);
  g.run(5, () => { a.x = see.x; a.z = see.z - 14; a.plan = [g.Sim.X.wait(5)]; }); assert.equal(a.zeug, undefined); assert.equal(S.res.bergzeug, 3);
  // auf dem Steig über die Zunge: ja – und wieder herunten gibt er es ab
  const m = r[z.a + 1]; g.run(3, () => { a.x = m[0]; a.z = m[1]; a.plan = [g.Sim.X.wait(5)]; a.duty = { k: 'bergung', f: -1 }; }); assert.equal(a.zeug, 1); assert.deepEqual(B.zeug(), { vorrat: 2, unterwegs: 1, gesamt: 3, fuehrer: false });
  a.duty = null; g.run(3, () => { a.x = -5; a.z = 6; a.plan = [g.Sim.X.wait(5)]; }); assert.equal(a.zeug, undefined); assert.equal(S.res.bergzeug, 3);
  // zwei leihen sich Zeug; einer zieht fort, ohne dass ein Modul es meldet (schlicht aus der Liste genommen): sein Stück kehrt in den Vorrat zurück
  g.run(3, () => { for (const q of [a, b]) { q.x = m[0]; q.z = m[1]; q.plan = [g.Sim.X.wait(5)]; q.duty = { k: 'bergung', f: -1 }; } }); assert.equal(B.zeug().unterwegs, 2); assert.equal(S.res.bergzeug, 1);
  b.duty = null; g.Sim.X.freeAgent(b); S.agents.splice(S.agents.indexOf(b), 1); a.duty = { k: 'bergung', f: -1 }; g.run(2, () => { a.x = m[0]; a.z = m[1]; a.plan = [g.Sim.X.wait(5)]; a.duty = { k: 'bergung', f: -1 }; });
  assert.deepEqual(B.zeug(), { vorrat: 2, unterwegs: 1, gesamt: 3, fuehrer: false }, 'nichts geht verloren, nur weil jemand geht');
});

test('Im Klettersteig geht es langsamer als auf dem Gletscher – und niemand versinkt oder schwebt', () => {
  const g = start(HG), B = g.Sim.berg, S = g.S(), T = g.Terrain, K = g.BALANCE.berg, R = T.routes.gipfel; rich(g); klettersteig(g);
  S.berg.kreuz.st = 2; S.berg.kreuz.t = 0; let v = 0, n = 0, bad = 0;
  g.run(1500, () => {
    for (const a of duty(g, 'kreuz')) {
      if (a.z > T.pass.z - 10 || !a.plan.length || a.plan[0].k !== 'go') { a.px = undefined; continue; }
      if (a.px !== undefined) { v += Math.hypot(a.x - a.px, a.z - a.pz) * 30; n++; }
      a.px = a.x; a.pz = a.z;
      // der Träger steht auf dem Steig (höchstens 2 m daneben) – seine Höhe ist die des Geländes an dieser Stelle
      let d = 1e9; for (let i = R.n0; i < R.pts.length - 1; i++) { const p = R.pts[i], q = R.pts[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], t = Math.max(0, Math.min(1, ((a.x - p[0]) * dx + (a.z - p[1]) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(a.x - p[0] - dx * t, a.z - p[1] - dz * t)); }
      if (d > 2) bad++;
    }
    return B.kreuz().balken >= 2;
  });
  assert.ok(n > 500, 'Träger im Fels beobachtet: ' + n); assert.equal(bad, 0, 'niemand verlässt den Steig');
  const speed = v / n, soll = g.BALANCE.walkSpeed * K.zeug.fels;
  assert.ok(speed < g.BALANCE.walkSpeed * 0.9 && speed > soll * 0.8, `Tempo im Anstieg ${speed.toFixed(2)} m/s (Fels: ${soll.toFixed(2)})`);
});

test('Bergzeug kann bei einem Spaltensturz verloren gehen; der Bergführer hat eigenes', () => {
  const g = start(HG), B = g.Sim.berg, S = g.S(), T = g.Terrain, K = g.BALANCE.berg, c = T.crevasses[0]; rich(g, 3); B.autoRescue(false);
  const a = S.agents[3], b = S.agents[4], hold = (q, dx) => { q.x = c.x + dx; q.z = c.z; q.plan = [g.Sim.X.wait(5)]; };
  K.zeug.lose = 1; assert.ok(g.run(400, () => { hold(a, 0); return B.falls().length === 1; }) >= 0, 'Sturz');
  assert.equal(a.zeug, undefined, 'das Bergzeug ist im Eis geblieben'); assert.equal(S.res.bergzeug, 2); assert.equal(B.zeug().gesamt, 2); assert.equal(g.Sim.stat('berg.zeugVerloren'), 1);
  assert.ok(g.toasts.some(t => /Bergzeug ist im Eis geblieben/.test(t)));
  K.zeug.lose = 0; assert.ok(g.run(400, () => { hold(b, 3); return B.falls().length === 2; }) >= 0);
  assert.equal(b.zeug, 1, 'meist bleibt es am Mann'); assert.equal(B.zeug().gesamt, 2); K.zeug.lose = 0.35;
  // Bergung: der Retter leiht sich eines, beide kommen herunter und geben ab
  B.autoRescue(true); assert.ok(g.run(900, () => B.falls().length === 0) >= 0, 'beide geborgen');
  assert.ok(g.run(600, () => S.agents.every(q => !q.zeug)) >= 0, 'alle haben abgegeben'); assert.equal(S.res.bergzeug, 2);
  // Bergführer: eigenes Zeug, zählt nicht gegen den Vorrat
  const f = g.Sim.X.addAgent({ name: 'Korbinian', look: 'knecht', x: -6, z: 8 }); g.put('schaeferei', -12, 30); assert.equal(g.Sim.schafe.setGuide(f.id), true);
  S.res.bergzeug = 0; klettersteig(g); assert.equal(B.zeug().fuehrer, true); assert.equal(B.options('grat').find(o => o.art === 'stangen').ok, true, 'der Führer kann allein in den Fels');
  assert.equal(B.secure('grat', 'stangen').ok, true);
  assert.ok(g.run(600, () => f.duty && f.duty.k === 'steigbau' && f.zeug === 2) >= 0, 'der Führer geht mit eigenem Bergzeug'); assert.equal(duty(g, 'steigbau').length, 1, 'sonst kann keiner mit');
  assert.equal(S.res.bergzeug, 0); assert.equal(B.zeug().unterwegs, 0);
  assert.ok(g.run(6000, () => seg(g, 'grat').arten.stangen === 1) >= 0); g.run(600); assert.equal(S.res.bergzeug, 0, 'sein Zeug landet nicht im Vorrat');
});

test('Gipfelwanderer und Führung: ohne Klettersteig bleibt man beim Gasthaus; mit ihm geht die Tour, und das Leihzeug bringt einen Aufschlag', () => {
  const g = start(HG, { clock: 9 }), B = g.Sim.berg, S = g.S(), K = g.BALANCE.berg, ZG = g.BALANCE.schafe.guide; rich(g, 0);
  g.put('wirtshaus', 4, 34); g.put('schaeferei', -12, 30); g.run(3);
  const f = g.Sim.X.addAgent({ name: 'Korbinian', look: 'knecht', x: -6, z: 8 }); assert.equal(g.Sim.schafe.setGuide(f.id), true);
  const tours = []; g.Bus.on('guide:tour', (gs, fee) => tours.push(fee));
  // ohne Klettersteig
  const a = g.Sim.gaeste.spawn(2, { goal: 'gipfel', arrived: true }); assert.equal(a.length, 2); g.run(3);
  assert.ok(a.every(q => q.goal === 'einkehr'), 'die Wanderer bleiben unten'); assert.ok(g.Sim.stat('berg.abgewiesen') >= 2);
  assert.ok(g.toasts.some(t => /Wanderer wollten auf den Eiskogel.*Felsstufe.*nicht gesichert/.test(t)), 'die Meldung nennt den Grund');
  g.run(400); assert.equal(g.Sim.schafe.tour(), null); assert.equal(tours.length, 0);
  // mit Klettersteig: geführte Tour (der Führer hat eigenes Bergzeug, die Gäste Leihzeug – der Vorrat der Alm bleibt unberührt)
  klettersteig(g); S.clock = 9; const taler0 = S.res.taler, t0 = S.t;
  const b = g.Sim.gaeste.spawn(2, { goal: 'gipfel', arrived: true }); let oben = false, away = 0;
  assert.ok(g.run(2500, () => { const t = g.Sim.schafe.tour(); if (t && t.st === 'oben') oben = true; if (b.some(q => q.state === 'away')) away += 1 / 30; return tours.length >= 2; }) >= 0, 'die Führung kommt zurück und wird bezahlt');
  assert.ok(oben); assert.ok(b.every(q => q.summited && q.goal === 'gipfel'));
  const n = g.Sim.stat('schafe.gefuehrt'); assert.ok(n >= 2); assert.equal(g.Sim.stat('earned.fuehrer'), n * ZG.fee); assert.equal(g.Sim.stat('earned.leihzeug'), n * K.zeug.leih, 'je geführtem Wanderer ein Aufschlag');
  assert.ok(S.res.taler >= taler0 + 2 * (ZG.fee + K.zeug.leih), 'Führerlohn samt Leihzeug');
  assert.ok(away > g.BALANCE.gaeste.awayTime * 0.8 + K.zeug.gipfelZeit * 0.9, 'der Weg über den Klettersteig dauert: ' + away.toFixed(0) + ' s');
  assert.equal(S.res.bergzeug, 0); assert.ok(S.t > t0);
});

test('Auf der Alm gilt dasselbe: Schrofen und Grat brauchen das Drahtseil, die Träger Bergzeug', () => {
  const g = boot(alm({ size: 'klein', land: 'alm' }, { clock: 7 })), B = g.Sim.berg, S = g.S(), T = g.Terrain; g.Sim.events.random(false); rich(g, 0); S.frozenClock = true;
  assert.deepEqual(B.segments().filter(s => s.klettern).map(s => s.id), ['schrofen', 'grat']); assert.deepEqual(B.erschlossen().map(e => e.id), ['gipfel']); assert.equal(B.gefahr(), 1, 'ohne Joch kein Aufschlag für Schwärzer');
  assert.equal(B.kreuzStart().ok, true); g.run(900, () => B.kreuz().st === 2); g.run(300);
  assert.ok(S.agents.every(a => T.inPlay(a.x, a.z)), 'niemand im Fels'); assert.equal(B.kreuz().balken, 0);
  assert.match(B.options('schrofen').find(o => o.art === 'seil').why, /Bergzeug/); S.res.bergzeug = 4;
  assert.equal(B.secure('schrofen', 'seil').ok, true); assert.ok(g.run(6000, () => seg(g, 'schrofen').arten.seil === 1) >= 0);
  assert.equal(B.secure('grat', 'seil').ok, true); assert.ok(g.run(6000, () => seg(g, 'grat').arten.seil === 1) >= 0);
  assert.ok(g.run(40000, () => B.kreuz().st === 4) >= 0, 'Kreuz am Hausberg'); assert.equal(B.kreuzWeihe(), true);
  assert.ok(g.run(4000, () => duty(g, 'kreuz').length === 0 && S.agents.every(a => T.inPlay(a.x, a.z) && !a.zeug)) >= 0); assert.equal(S.res.bergzeug, 4);
  // Gäste zum Hausberg werden auf der Alm nicht abgewiesen (sie steigen dann nur bis unter den ungesicherten Fels – siehe seilschaft.test.mjs)
  setSeil(g, 'grat', 0.1); g.put('wirtshaus', -6, 30); S.clock = 9; const w = g.Sim.gaeste.spawn(1, { goal: 'gipfel', arrived: true })[0]; g.run(5); assert.equal(w.goal, 'gipfel');
});

test('Die Kreuzweihe wartet, wenn der Klettersteig verfallen ist', () => {
  const g = start(HG), B = g.Sim.berg, S = g.S(); rich(g); klettersteig(g);
  S.berg.kreuz.st = 4; S.berg.kreuz.up = 6; S.berg.kreuz.tag = S.day - 1; S.clock = 10; setSeil(g, 'grat', 0.2);
  g.run(5); assert.equal(B.kreuz().st, 4); assert.ok(g.toasts.some(t => /Kreuzweihe muss warten.*Gipfelgrat/.test(t)));
  setSeil(g, 'grat', 1); g.run(3); assert.equal(B.kreuz().st, 5); assert.equal(ersch(g, 'gipfel').stufe, 3);
  // steht das Kreuz und verfällt der Steig, sagt es der Hinweis
  setSeil(g, 'wand', 0.2); assert.match(ersch(g, 'gipfel').hinweis, /verfallen.*Felsstufe/); assert.equal(ersch(g, 'gipfel').stufe, 3);
});

test('Speichern und Laden mitten im Aufstieg: Bergzeug bleibt bei den Trägern und kommt am Ende vollzählig zurück', () => {
  const g = start(HG), B = g.Sim.berg, S = g.S(), T = g.Terrain; rich(g, 5); klettersteig(g);
  B.kreuzStart(); g.run(900, () => B.kreuz().st === 2);
  assert.ok(g.run(900, () => duty(g, 'kreuz').some(a => a.duty.load && a.z < T.pass.z - 20)) >= 0);
  const n = duty(g, 'kreuz').length, json = g.Sim.serialize(); assert.equal(S.res.bergzeug, 5 - n);
  const h = boot(LEER); h.Sim.load(json); const HS = h.S(), HB = h.Sim.berg; HS.frozenClock = true;
  assert.equal(HS.res.bergzeug, 5 - n); assert.deepEqual(HB.zeug(), { vorrat: 5 - n, unterwegs: n, gesamt: 5, fuehrer: false }); assert.equal(HB.offen('gipfel'), true);
  assert.equal(JSON.stringify(JSON.parse(json).berg.seg), JSON.stringify(HS.berg.seg));
  assert.ok(h.run(30000, () => HB.kreuz().st === 4) >= 0, 'nach dem Laden wird weitergebaut');
  assert.ok(h.run(1500, () => HS.agents.every(a => !a.zeug)) >= 0); assert.equal(HS.res.bergzeug, 5);
  assert.doesNotThrow(() => JSON.parse(h.Sim.serialize()));
});

test('Alte Spielstände: Bergzeug als Geschenk, ein stehendes Kreuz behält seinen Klettersteig – und das nur einmal', () => {
  const alt = (map, mod) => { const g = start(map); rich(g, 0); const o = JSON.parse(g.Sim.serialize()); delete o.berg.zeugV; delete o.berg.told; delete o.res.bergzeug; mod(o); return JSON.stringify(o); };
  // 1. Kreuz steht, Steig markiert
  let h = boot(LEER); h.Sim.load(alt(HG, o => { o.berg.kreuz.st = 5; o.berg.kreuz.up = 6; o.berg.seg.zunge = { s: { stangen: 0.8 }, job: null }; }));
  const K = h.BALANCE.berg; let B = h.Sim.berg, S = h.S();
  assert.equal(S.res.bergzeug, K.zeug.gift); assert.equal(B.kreuz().st, 5); assert.equal(B.offen('gipfel'), true); assert.equal(seg(h, 'wand').arten.seil, 1); assert.equal(seg(h, 'grat').arten.seil, 1);
  assert.equal(seg(h, 'zunge').arten.stangen, 0.8); assert.equal(ersch(h, 'gipfel').stufe, 3); assert.equal(ersch(h, 'gipfel').hinweis, '');
  // … zweimal laden schenkt nicht zweimal (auch nicht, wenn inzwischen etwas verbraucht oder verfallen ist)
  S.res.bergzeug = 1; S.berg.seg.grat.s.seil = 0.3; const again = h.Sim.serialize(); h = boot(LEER); h.Sim.load(again);
  assert.equal(h.S().res.bergzeug, 1); assert.equal(seg(h, 'grat').arten.seil, 0.3); assert.equal(h.Sim.berg.offen('gipfel'), false);
  // 2. nur ein gesicherter Steig: Bergzeug ja, Klettersteig nein
  h = boot(LEER); h.Sim.load(alt(BA, o => { o.berg.seg.stufe = { s: { stufen: 1 }, job: null }; }));
  assert.equal(h.S().res.bergzeug, K.zeug.gift); assert.equal(h.Sim.berg.offen('gipfel'), false); assert.equal(h.S().map.land, 'bergalm');
  // 3. Kreuz im Bau auf der Alm: die Träger dürfen weitermachen
  h = boot(LEER); h.Sim.load(alt({ size: 'klein', land: 'alm' }, o => { o.berg.kreuz.st = 2; o.berg.kreuz.up = 3; })); B = h.Sim.berg; S = h.S(); S.frozenClock = true; S.clock = 8; h.Sim.events.random(false);
  assert.equal(S.res.bergzeug, K.zeug.gift); assert.equal(B.offen('gipfel'), true);
  assert.ok(h.run(30000, () => B.kreuz().st === 4) >= 0, 'das begonnene Kreuz wird fertig');
  // 4. weder Steig noch Kreuz: nichts geschenkt
  h = boot(LEER); h.Sim.load(alt(HG, () => {})); assert.equal(h.S().res.bergzeug, 0); assert.equal(h.Sim.berg.offen('gipfel'), false); assert.equal(h.S().berg.zeugV, 1);
});

test('Bergzeug ist eine Ware: beim Händler zu kaufen, im Vorrat geführt', () => {
  const g = start(HG), S = g.S();
  assert.equal(g.RES.bergzeug.name, 'Bergzeug'); assert.equal(g.RES.bergzeug.group, 'ausruestung'); assert.ok(g.RES_ORDER.includes('bergzeug')); assert.ok(g.BALANCE.buy.bergzeug > g.BALANCE.buy.eisen);
  assert.equal(S.res.bergzeug, 0); S.res.taler = 100;
  S.trader = { state: 'waiting', x: 0, z: 0 }; assert.equal(g.Sim.buy('bergzeug', 3), 3); assert.equal(S.res.bergzeug, 3); assert.equal(S.res.taler, 100 - 3 * g.BALANCE.buy.bergzeug);
});

// Prüfsummen der Spielfläche, aufgenommen VOR dem Umbau des Gipfels (Stand „alle fünf Kampagnen“): Höhe, Hangneigung, Eis und Geröll im
// 2-m-Raster der Spielfläche; Wegegitter; Bäume der Spielfläche; Felsen der Spielfläche; Joch, Passsteig, Spalten, See, Rinnen, Lahner,
// Standorte und Almwege. Der Umbau hat nur Gipfel, Gipfelanstieg und Kulisse angefasst – die Bauplätze der Missionen bleiben gültig.
const SPIEL = {
  'hochgebirge/mittel': { spielflaeche: '7166455e517582f3', gitter: 'a1a480d8b22f171e', spielbaeume: 'f1a4515c5111fb19', felsenInnen: '8ca371880826bf41', pass: '7132911a439818e4' },
  'hochgebirge/gross': { spielflaeche: '160f8e7f866ede67', gitter: '91aac3133e0a595e', spielbaeume: 'e12e2cea369b62e0', felsenInnen: 'eee8d0fc71de9b06', pass: 'd2dcb4ce5db0ef14' },
  'bergalm/gross': { spielflaeche: '94c95233e4e5e3ec', gitter: 'e9551fc553395cfa', spielbaeume: '90e939e6e710b7bf', felsenInnen: '11c71142352c6ff3', pass: 'deb3c3aa6018c806' },
};
const sha = v => createHash('sha1').update(typeof v === 'string' ? v : Buffer.from(new Float64Array(v).buffer)).digest('hex').slice(0, 16);
for (const key in SPIEL) test(`Spielfläche unverändert (${key}): Gelände, Wegegitter, Bäume, Felsen, Joch, Passsteig, Gletscher und See wie vor dem Umbau`, () => {
  const [land, size] = key.split('/'), g = boot(Object.assign({ map: { size, land } }, LEER)), T = g.Terrain, R = T.PLAY_R, hs = [], nav = [];
  for (let z = -R; z <= T.playZ; z += 2) for (let x = -R; x <= R; x += 2) { if (T.inPlay(x, z)) hs.push(T.h(x, z), T.slope(x, z), T.ice(x, z), T.scree(x, z)); nav.push(g.Sim.X.blocked(x, z) ? 1 : 0); }
  assert.deepEqual({ spielflaeche: sha(hs), gitter: sha(nav), spielbaeume: sha(JSON.stringify(g.World.trees.slice(0, g.World.playTreeCount))), felsenInnen: sha(JSON.stringify(g.World.rocks.filter(r => T.inPlay(r.x, r.z)))),
    pass: sha(JSON.stringify([T.pass, T.routes.pass, T.crevasses, T.lakes, T.chutes, T.slides, T.spots, T.ways])) }, SPIEL[key]);
});
