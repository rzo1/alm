// Gewitter: Die Arbeit im Freien ruht, alle warten unter Dach und machen danach von selbst weiter (#27, #29)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const alm = (extra = {}) => Object.assign({}, ALM, { mode: 'endless', res: { taler: 100, bretter: 60, proviant: 900 } }, extra);
const byJob = (g, type) => g.S().agents.find(a => { const b = a.job && g.Sim.getB(a.job); return b && b.type === type; });
const idle = g => g.S().agents.filter(a => !a.job && !a.duty);
const drin = (g, a) => g.Sim.imHaus(a);
const storm = (g, dur = 60) => g.Sim.setWeather('storm', dur, 'clear', 4000);

test('Leute ohne Arbeit gehen ins Wohnhaus und kommen danach wieder heraus', () => {
  const g = boot(alm({ knechte: 8 })); g.run(20);
  const l = idle(g); assert.ok(l.length >= 2, 'es gibt Leute ohne Arbeit');
  storm(g, 60);
  assert.ok(g.run(40, () => l.every(a => drin(g, a))) >= 0, 'alle sind drinnen');
  for (const a of l) {
    const b = g.Sim.getB(a.plan[0].drin); assert.equal(b.id, a.home, 'im eigenen Wohnhaus');
    assert.equal(a.asleep, false, 'zählt nicht als schlafend'); assert.equal(a.status, 'Wartet drinnen das Gewitter ab');
  }
  g.run(15, () => { for (const a of l) if (!a.duty) assert.ok(drin(g, a), 'bleibt ohne Unterbrechung drinnen'); return g.S().weather.type !== 'storm'; });
  assert.ok(g.run(60, () => g.S().weather.type !== 'storm') >= 0);
  assert.ok(g.run(5, () => l.every(a => !drin(g, a))) >= 0, 'alle sind wieder draußen');
});

test('Holzfäller und Sirupkocher: es wird abgebrochen, nichts geht verloren, danach geht es weiter', () => {
  for (const seed of [1, 2, 3, 4]) for (const vor of [6, 13, 19, 26]) {
    const g = boot(alm(), seed); g.run(vor);
    const w = byJob(g, 'holzfaeller'), s = byJob(g, 'sudhuette'), trug = [w.carry, s.carry], S = g.S();
    const holz = g.Sim.stat('produced.bretter'), sirup = g.Sim.stat('produced.sirup');
    storm(g, 90); g.run(0.1);
    if (!trug[0]) assert.ok(!Object.values(S.holds).includes(w.id), 'der Baum ist wieder frei');
    if (!trug[1]) assert.ok(!S.bushes.some(b => b.hold === s.id), 'der Strauch ist wieder frei');
    assert.ok(g.run(60, () => drin(g, w) && drin(g, s)) >= 0, 'beide sind drinnen');
    if (trug[0]) assert.ok(g.Sim.stat('produced.bretter') > holz, 'der getragene Stamm ist gesägt');
    if (trug[1]) assert.ok(g.Sim.stat('produced.sirup') > sirup, 'der gepflückte Holunder ist verkocht');
    const h2 = g.Sim.stat('produced.bretter'), n2 = g.Sim.stat('harvested.holunder');
    g.run(25); assert.equal(g.Sim.stat('produced.bretter'), h2); assert.equal(g.Sim.stat('harvested.holunder'), n2);
    assert.ok(g.run(200, () => g.Sim.stat('produced.bretter') > h2) >= 0, 'der Holzknecht arbeitet weiter');
    assert.equal(byJob(g, 'holzfaeller').id, w.id, 'die Stelle ist geblieben');
  }
});

test('kein Pendeln: jeder geht einmal hinein und bleibt, bis es vorbei ist', () => {
  const g = boot(alm({ knechte: 8 })); g.run(15); storm(g, 120);
  const n = {}, war = {};
  g.run(110, () => { for (const a of g.S().agents) { if (a.duty) { delete war[a.id]; continue; } const d = drin(g, a), b = a.job && g.Sim.getB(a.job); if (war[a.id] && !d && (!b || ['holzfaeller', 'sudhuette', 'heustadel'].includes(b.type))) n[a.id] = 1; war[a.id] = d; } });
  assert.deepEqual(n, {});
});

test('Sennerei läuft weiter, der Hirte bleibt bei der Herde und wacht im Stall, sobald sie drin ist', () => {
  const g = boot(alm({ res: { milch: 40, proviant: 900 } })); g.run(5); const k = g.Sim.stat('produced.kaese');
  storm(g, 150); g.run(60);
  assert.ok(g.Sim.stat('produced.kaese') > k, 'Käse wird weiter gemacht');
  const h = byJob(g, 'stall'); assert.ok(!drin(g, h), 'die Kühe sind draußen: der Hirte auch');
  g.Sim.setShelter(h.job, true);
  assert.ok(g.run(60, () => g.Sim.cowsSheltered() && drin(g, h)) >= 0); assert.equal(h.plan[0].drin, h.job);
  assert.equal(h.status, 'Wacht bei den Kühen im Stall');
});

test('Jeder Beruf im Freien ruht, jeder Beruf im Haus nicht', () => {
  const g = boot(alm({ mode: 'endless', seasons: true, knechte: 4, res: { proviant: 2000, bretter: 300, taler: 100 } }));
  const X = g.Sim.X, mine = [];
  for (const [t, x, z] of [['fischer', 44, 0], ['jagdhuette', -40, 20], ['steinbruch', -50, 30], ['wohnhuette', 20, 40], ['wohnhuette', 30, 40], ['wohnhuette', 40, 40]]) mine.push(g.put(t, x, z));
  for (let i = 0; i < 6; i++) X.addAgent({ name: 'Neu ' + i, look: 'knecht', x: 2 + i, z: 8, home: mine[3 + (i >> 1)].id });
  g.run(30); storm(g, 120); g.run(75);
  const frei = ['holzfaeller', 'sudhuette', 'heustadel', 'fischer', 'jagdhuette', 'steinbruch'];
  for (const t of frei) { const a = byJob(g, t); if (t !== 'heustadel') assert.ok(a, t + ' ist besetzt'); if (a && !a.duty) assert.ok(drin(g, a), `${t}: ${a.status}`); }
  // Jeder Arbeitsplatz ist bewusst eingeordnet: im Freien, im Haus oder ausdrücklich „läuft weiter“
  const weiter = ['wirtshaus', 'wachturm'];
  for (const t in X.PLANNERS) assert.ok(X.GEWITTER[t] || weiter.includes(t), 'nicht eingeordnet: ' + t);
});

test('Ohne Wohnhaus: der Almmittelpunkt gibt Schutz; ohne jedes Dach bleibt niemand hängen', () => {
  const g = boot(alm({ knechte: 8 })); g.run(5); const a = idle(g)[0]; storm(g, 90); const heim = g.Sim.getB(a.home);
  for (const b of g.S().buildings.filter(q => q.type === 'wohnhuette')) g.Sim.demolish(b.id, true);   // die Häuser sind weg, mitten im Gewitter
  assert.ok(heim && !g.Sim.getB(heim.id));
  assert.ok(g.run(60, () => drin(g, a)) >= 0); assert.ok(g.BUILDINGS[g.Sim.getB(a.plan[0].drin).type]);
  const h = boot({ mode: 'endless', clock: 9, weather: 'clear', res: { proviant: 100 }, buildings: [{ type: 'weide', x: 30, z: -24, rot: 0 }], agents: [{ name: 'Sepp', look: 'sepp', x: 0, z: 5 }] });
  storm(h, 30); h.run(10); const s = h.S().agents[0]; assert.ok(!drin(h, s)); assert.equal(s.status, 'Duckt sich vor dem Gewitter');
  h.run(40); assert.notEqual(s.status, 'Duckt sich vor dem Gewitter');
});

test('Alarm geht vor: Wehr, Löschen und Wolfsjagd holen die Leute heraus', () => {
  const g = boot(alm({ knechte: 8 })); g.run(5); storm(g, 200);
  const sepp = g.S().agents.find(a => a.name === 'Sepp'); assert.ok(g.run(60, () => drin(g, sepp)) >= 0);
  assert.ok(g.Sim.kampf.muster(sepp.id)); g.run(0.5); assert.equal(sepp.duty.k, 'wehr'); assert.ok(!drin(g, sepp));
  g.Sim.kampf.dismiss(sepp.id); assert.ok(g.run(60, () => drin(g, sepp)) >= 0, 'danach wieder unter Dach');
  const b = g.S().buildings.find(q => q.type === 'holzfaeller');
  assert.ok(g.Sim.events.ignite(b.id, 'blitz')); g.run(0.1);
  const l = g.S().agents.filter(a => a.duty && a.duty.k === 'loeschen'); assert.ok(l.length > 0); for (const a of l) assert.ok(!drin(g, a));
  g.run(1); for (const a of g.S().agents) if (drin(g, a)) assert.notEqual(a.plan[0].drin, b.id, 'niemand sucht Schutz im brennenden Haus');
});

test('Speichern im Gewitter: geht nach dem Laden nahtlos weiter; auch alte Stände ohne Kennzeichen', () => {
  const g = boot(alm({ knechte: 8 })); g.run(10); storm(g, 40); g.run(25);
  assert.ok(g.S().agents.some(a => drin(g, a)));
  g.Sim.load(g.Sim.serialize()); g.run(5); assert.ok(g.S().agents.some(a => drin(g, a)));
  g.run(40); assert.ok(!g.S().agents.some(a => drin(g, a)), 'alle wieder draußen');
  // alter Stand: mitten im Gewitter wird noch Holz gefällt – der Gang geht zu Ende, dann ist Pause
  const h = boot(alm()); h.run(6); h.S().weather.type = 'storm'; h.S().weather.t = 300; h.S().weather.then = 'clear';
  h.Sim.load(h.Sim.serialize()); assert.ok(h.run(90, () => drin(h, byJob(h, 'holzfaeller'))) >= 0);
});

test('Nacht im Gewitter: geschlafen wird wie immer', () => {
  const g = boot(alm({ clock: 20, knechte: 8 })); storm(g, 400);
  assert.ok(g.run(200, () => g.S().agents.filter(a => !a.duty).every(a => a.asleep)) >= 0);
  for (const a of g.S().agents) assert.ok(!drin(g, a));
});

test('Am Berg: Träger und Bautrupp warten das Gewitter ab, die Last bleibt, danach wird fertig gearbeitet', () => {
  const g = boot(alm({ seasons: true, map: { size: 'gross', land: 'bergalm' } })), S = g.S(), B = g.Sim.berg;
  g.Sim.events.random(false); S.berg.wsGap = 1e9; S.frozenClock = true; Object.assign(S.res, { bretter: 600, eisen: 60, stein: 60, taler: 900, proviant: 5000, bergzeug: 6 });
  for (const z of [-70, -92, -108]) g.Sim.wald.clearing(-12, z, z === -108 ? 12 : 14);
  for (let i = 0; i < 3; i++) g.Sim.X.addAgent({ name: 'Träger' + i, look: 'knecht', x: -6 + i, z: 4, home: S.buildings.find(b => b.type === 'almhaus').id });
  assert.equal(B.secure('stufe', 'stufen').ok, true);
  const tr = () => S.agents.filter(a => a.duty && a.duty.k === 'saum' && a.duty.load), ladung = () => tr().reduce((n, a) => n + a.duty.load.n, 0);
  assert.ok(g.run(300, () => tr().some(a => a.z < -69)) >= 0, 'ein Träger ist mit Last am Steig');
  const a = tr().find(q => q.z < -69), n = ladung(), geliefert = g.Sim.stat('saum.getragen'); storm(g, 60); g.run(3); const p = [a.x, a.z];
  assert.match(a.status, /Felsnische/); g.run(30); assert.deepEqual([a.x, a.z], p, 'er bleibt, wo er ist'); assert.ok(a.duty.load);
  assert.equal(ladung() + g.Sim.stat('saum.getragen') - geliefert, n, 'keine Last ist verloren');
  assert.ok(g.run(1500, () => S.agents.some(q => q.duty && q.duty.k === 'steigbau')) >= 0, 'das Material kommt an, der Bautrupp geht los');
  storm(g, 60); g.run(45); assert.ok(!S.agents.some(q => q.anim === 'work' && q.duty && q.duty.k === 'steigbau'), 'im Gewitter wird nicht gebaut');
  assert.ok(g.run(3000, () => (S.berg.seg.stufe.s || {}).stufen === 1) >= 0, 'die Stufen werden fertig');
});

test('Gipfelkreuz: Gewitter an jedem Abschnitt hält den Bau nur auf', () => {
  const g = boot(alm({ clock: 8, seasons: true, map: { size: 'mittel', land: 'hochgebirge' } })), S = g.S(), B = g.Sim.berg;
  g.Sim.events.random(false); S.berg.wsGap = 1e9; S.frozenClock = true; Object.assign(S.res, { bretter: 900, eisen: 90, taler: 900, proviant: 9000, bergzeug: 6 });
  for (const q of B.segments()) if (q.route === 'gipfel' && q.klettern) S.berg.seg[q.id] = { s: { seil: 1 }, job: null };
  const r = B.kreuzStart(); assert.equal(r.ok, true, r.why);
  for (const st of [1, 2, 3]) {
    assert.ok(g.run(20000, () => B.kreuz().st === st && S.agents.some(a => a.duty && a.duty.k === 'kreuz')) >= 0, 'Abschnitt ' + st);
    g.run(20); storm(g, 60); g.run(45); assert.ok(!S.agents.some(a => a.duty && a.duty.k === 'kreuz' && a.plan.length && a.plan[0].k === 'anim'), 'im Gewitter ruht das Kreuz');
  }
  assert.ok(g.run(20000, () => B.kreuz().st >= 4) >= 0, 'das Kreuz steht');
});

test('Räucherkammer: der Selcher wartet drinnen, nicht vor der Tür', () => {
  const g = boot(alm({ knechte: 8 })); g.Sim.events.random(false); const b = g.put('raeucherkammer', 30, 35); g.run(30);
  const a = byJob(g, 'raeucherkammer'); assert.ok(a, 'die Räucherkammer ist besetzt');
  storm(g, 120); assert.ok(g.run(60, () => drin(g, a)) >= 0); assert.equal(a.plan[0].drin, b.id);
  g.run(40, () => { assert.ok(drin(g, a), 'bleibt drinnen: ' + a.status); return false; });
});

test('Abgebrochene Schur: kein Schaf bleibt vorgemerkt stehen', () => {
  const g = boot(alm({ knechte: 8 })), S = g.S(), f = g.put('schaeferei', -10, 32); g.Sim.events.random(false); g.run(3); g.Sim.schafe.add(20, { f: f.id, wool: 1 });
  g.Sim.schafe.keep(f.id, true); const a = () => byJob(g, 'schaeferei');
  assert.ok(g.run(300, () => g.Sim.schafe.flock(f.id).mode === 'pen' && a() && !a().carry && S.sheep.some(s => s.hold === a().id) && a().plan[0].k === 'go') >= 0, 'geschoren wird im Pferch');
  storm(g, 60); assert.ok(!S.sheep.some(s => s.hold), 'alle Schafe sind wieder frei');
  assert.ok(g.run(40, () => drin(g, a())) >= 0, 'der Schäfer ist drinnen');
});

test('Träger oben auf dem Hochleger steigen im Gewitter nicht ins Tal ab', () => {
  const g = boot(alm({ seasons: true, map: { size: 'gross', land: 'bergalm' } })), S = g.S(), T = g.Terrain, oben = a => ['hoch', 'kar'].includes(T.region(a.x, a.z));
  g.Sim.events.random(false); S.berg.wsGap = 1e9; S.frozenClock = true; Object.assign(S.res, { bretter: 900, eisen: 90, stein: 90, taler: 2000, proviant: 9000, bergzeug: 6 });
  for (const z of [-70, -92, -108]) g.Sim.wald.clearing(-12, z, z === -108 ? 12 : 14);
  S.berg.seg.stufe = { s: { stufen: 1 }, job: null }; g.run(2);
  for (let i = 0; i < 5; i++) g.Sim.X.addAgent({ name: 'Träger' + i, look: 'knecht', x: i, z: 4, home: S.buildings.find(b => b.type === 'almhaus').id });
  const b = g.Sim.place('almhuette', -60, -150, 0, {}); assert.ok(b);
  const weg = a => { const p = T.routes.pass.pts; return Math.min(...p.map(q => Math.hypot(q[0] - a.x, q[1] - a.z))); };
  const last = () => S.agents.find(a => a.duty && a.duty.k === 'saum' && a.duty.load && oben(a) && weg(a) > 20 && a.plan.some(q => q.k === 'go'));
  assert.ok(g.run(1500, () => !!last()) >= 0, 'ein Träger ist oben unterwegs zur Baustelle');
  const a = last(), p = [a.x, a.z]; storm(g, 60); g.run(40);
  assert.match(a.status, /Felsnische/); assert.ok(Math.hypot(a.x - p[0], a.z - p[1]) < 1, 'er bleibt oben'); assert.ok(a.duty.load);
  assert.ok(g.run(4000, () => g.Sim.getB(b.id).prog >= 1) >= 0, 'danach wird fertig geliefert und gebaut');
});
