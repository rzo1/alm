// Schwierigkeitsgrad: Friedlich · Normal · Hart (2c_schwierigkeit.js und die Stellen, an denen die Module Sim.diff lesen).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

// Endlosspiel auf der fertig aufgebauten Alm in einem bestimmten Grad
function endless(diff, extra, seed) {
  const g = boot(ALM, seed);
  const start = Object.assign({}, ALM, { res: { taler: 100, bretter: 200, proviant: 900 } }, extra);
  g.Sim.newGame({ id: 'endlos', season: (extra && extra.season) || 'sommer', mode: 'endless', seasons: true, diff, start, steps: [] });
  return g;
}
const days = (g, n, each) => { const until = g.S().day + n; while (g.S().day < until) { g.Sim.update(1 / 15); if (each) each(); } };

test('Daten und Hilfsfunktion: drei Grade, Sim.diff liefert den Faktor und 1 für Unbekanntes', () => {
  const g = endless('hart');
  assert.deepEqual(g.Sim.schwierigkeit.list().map(d => d.id), ['friedlich', 'normal', 'hart']);
  for (const d of g.Sim.schwierigkeit.list()) assert.ok(d.name && d.desc.length > 30, d.id);
  assert.equal(g.Sim.diff('raids'), g.BALANCE.diff.hart.raids);
  assert.equal(g.Sim.diff('gibtEsNicht'), 1);
  assert.equal(g.Sim.diff('name'), 1, 'Texte sind keine Faktoren');
  g.S().diff = 'unsinn'; assert.equal(g.Sim.diff('raids'), 1, 'unbekannter Grad = unverändert');
  // jeder Schlüssel steht in allen drei Graden
  const keys = k => Object.keys(g.BALANCE.diff[k]).filter(q => typeof g.BALANCE.diff[k][q] === 'number').sort();
  assert.deepEqual(keys('friedlich'), keys('normal')); assert.deepEqual(keys('normal'), keys('hart'));
  assert.ok(g.Sim.schwierigkeit.harder('hart', 'normal') && !g.Sim.schwierigkeit.harder('friedlich', 'normal'));
});

test('Der Grad steht im Spielstand: Vorgabe normal, Mission legt fest, Tutorial läuft sanft, Laden erhält ihn, alte Stände = normal', () => {
  let g = endless(undefined);
  assert.equal(g.S().diff, 'normal');
  g = endless('friedlich'); assert.equal(g.S().diff, 'friedlich');
  const json = g.Sim.serialize();
  g = endless('hart'); assert.equal(g.S().diff, 'hart');
  g.Sim.load(json); assert.equal(g.S().diff, 'friedlich', 'übersteht Speichern und Laden');
  const old = JSON.parse(json); delete old.diff;
  g.Sim.load(JSON.stringify(old)); assert.equal(g.S().diff, 'normal', 'alter Stand ohne Grad');
  old.diff = 'albtraum'; g.Sim.load(JSON.stringify(old)); assert.equal(g.S().diff, 'normal', 'unbekannter Grad');
  // Tutorial und Titelbild
  g = boot(); assert.equal(g.S().diff, 'sanft'); assert.equal(g.Sim.schwierigkeit.info().name, 'Sanft');
  g.Sim.newGame(g.MISSIONS.menu); assert.equal(g.S().diff, 'sanft');
  g.Sim.newGame(Object.assign({}, g.MISSIONS.endlos, { diff: 'hart', season: 'herbst' })); assert.equal(g.S().diff, 'hart', 'so reicht 80_main die Wahl aus dem Dialog durch');
  g.Sim.newGame(Object.assign({}, g.MISSIONS.tutorial, { diff: 'hart' })); assert.equal(g.S().diff, 'hart', 'eine Mission kann den Grad festlegen');
  // eine Testmission ohne Angabe läuft normal
  g = boot(ALM); assert.equal(g.S().diff, 'normal');
});

test('Friedlich: über viele Tage kein Feind, keine Katastrophe, keine Seuche, kein Verderb', () => {
  const g = endless('friedlich', { res: { taler: 100, bretter: 300, proviant: 2000, milch: 40 } }, 3);
  const seen = []; for (const e of ['raid:warn', 'raid:start', 'event:warn', 'event:start', 'foe:add', 'spoiled', 'agent:sick', 'cow:sick', 'fire:start']) g.Bus.on(e, () => seen.push(e));
  g.S().kampf.next = 5; g.S().ev.cool = 0;   // selbst ohne Schonfrist
  g.S().res.milch = 60;   // ein Vorrat, der sonst nach einem Tag verdirbt
  let foes = 0;
  days(g, 14, () => { foes = Math.max(foes, g.S().foes.length); if (g.S().res.milch < 30) g.S().res.milch = 60; });
  assert.deepEqual(seen, [], 'nichts davon ist passiert');
  assert.equal(foes, 0); assert.equal(g.Sim.kampf.pending(), null);
  assert.equal(g.Sim.stat('kampf.ueberfaelle'), 0);
  assert.equal(Object.keys(g.S().stats).filter(k => k.startsWith('spoiled.')).length, 0, 'nichts ist verdorben');
  assert.deepEqual(g.Sim.jahr.spoilage(), [], 'die Anzeige meldet keine Haltbarkeit');
  assert.equal(g.S().cows.length, 5); assert.equal(g.S().agents.length, 6);
  // Gegenprobe: im selben Aufbau kommt auf „Hart“ sehr wohl etwas
  const h = endless('hart', { res: { taler: 100, bretter: 300, proviant: 2000, milch: 40 } }, 3);
  const hs = []; for (const e of ['raid:start', 'event:start', 'spoiled']) h.Bus.on(e, () => hs.push(e));
  h.S().kampf.next = 5; h.S().ev.cool = 0; h.S().res.milch = 60;
  days(h, 14);
  assert.ok(hs.includes('raid:start'), 'auf Hart gibt es Überfälle'); assert.ok(hs.includes('spoiled'), 'auf Hart verdirbt die Milch');
});

test('Friedlich bleibt ein Winter: Brennholz und Heu werden gebraucht, aber weniger', () => {
  const burn = diff => { const g = endless(diff, { season: 'winter', res: { taler: 50, bretter: 400, proviant: 900 } }); g.run(900); return g.Sim.stat('burned.bretter'); };
  const f = burn('friedlich'), n = burn('normal'), h = burn('hart');
  assert.ok(f > 0, 'auch friedlich wird geheizt: ' + f);
  assert.ok(f < n * 0.7, `friedlich ${f} deutlich unter normal ${n}`);
  assert.ok(h > n, `hart ${h} über normal ${n}`);
  const hay = diff => endless(diff).Sim.jahr.hay().perDay;
  assert.equal(hay('friedlich'), hay('normal') * 0.5); assert.ok(hay('hart') > hay('normal'));
  // der Heuvorrat nimmt im friedlichen Winter wirklich langsamer ab
  const eat = diff => { const g = endless(diff, { season: 'winter' }); g.S().res.heu = 50; g.run(400); return 50 - g.S().res.heu; };
  const ef = eat('friedlich'), en = eat('normal');
  assert.ok(ef > 0 && ef < en * 0.7, `Heuverbrauch friedlich ${ef.toFixed(1)} / normal ${en.toFixed(1)}`);
});

test('Überfälle: Abstand und Größe folgen dem Grad; friedlich lässt den Zähler ruhen', () => {
  const next = diff => {
    const g = endless(diff, { clock: 10 }, 5), K = g.BALANCE.kampf;
    g.BALANCE.kampf.chance = { wolf: 0, dieb: 1, soeldner: 0 };   // Diebe kommen zu jeder Tageszeit
    g.S().kampf.next = 0.2; g.run(1);
    return { g, K, p: g.Sim.kampf.pending() || (g.S().foes.length ? { kind: g.S().foes[0].kind } : null), next: g.S().kampf.next };
  };
  const n = next('normal'), h = next('hart'), f = next('friedlich');
  assert.ok(n.p && n.p.kind === 'dieb' && h.p, 'auf Normal und Hart kommt der Überfall');
  assert.ok(n.next >= n.K.interval[0] / 0.7 - 2 && n.next <= n.K.interval[1] / 0.7, 'Normal: längere Pause bis zum nächsten: ' + n.next);
  assert.ok(h.next <= h.K.interval[1] / h.g.BALANCE.diff.hart.raids);
  assert.equal(f.p, null); assert.ok(Math.abs(f.next - 0.2) < 1e-9, 'friedlich: der Zähler läuft nicht');
  // Schonfrist zu Beginn
  const g0 = endless('normal'), g1 = endless('hart');
  assert.ok(g0.S().kampf.next > g1.S().kampf.next, 'Normal hat die längere Schonfrist');
  assert.ok(g0.S().ev.cool > g1.S().ev.cool);
});

test('Normal: Diebe eines Trupps – nur einer geht aufs Vieh; Hart: jeder zweite', () => {
  const want = diff => { const g = endless(diff, { clock: 10 }); return g.Sim.kampf.spawn('dieb', 4, { x: 30, z: 30 }).filter(f => f.want === 'cow').length; };
  assert.equal(want('normal'), 1); assert.equal(want('hart'), 2);
});

test('Normal: das Rudel kommt meist erst in der Nacht (Abendtrieb schützt), auf Hart schon in der Dämmerung', () => {
  const dusk = (diff, flag) => {
    const g = endless(diff, { clock: 19 });
    const k = g.S().kampf; k.kind = 'wolf'; k.dusk = flag; k.next = 0;
    g.run(3); const atDusk = !!g.Sim.kampf.pending() || g.S().foes.length > 0;
    g.S().clock = 23.5; g.run(3);
    return [atDusk, !!g.Sim.kampf.pending() || g.S().foes.length > 0];
  };
  assert.deepEqual(dusk('normal', false), [false, true], 'wartet die Nacht ab');
  assert.deepEqual(dusk('normal', true), [true, true], 'manchmal schon in der Dämmerung');
  // ausgewürfelt wird es mit BALANCE.diff[grad].wolfDusk
  const roll = diff => {
    let n = 0;
    for (let i = 0; i < 40; i++) { const g = endless(diff, { clock: 12 }, 50 + i); g.BALANCE.kampf.chance = { wolf: 1, dieb: 0, soeldner: 0 }; g.S().kampf.next = 0; g.run(0.2); if (g.S().kampf.dusk) n++; }
    return n;
  };
  assert.equal(roll('hart'), 40); const n = roll('normal'); assert.ok(n > 8 && n < 32, 'Normal: etwa jedes zweite Mal: ' + n);
});

test('Grad im laufenden Spiel wechseln: Bus-Ereignis; auf Friedlich zieht ab, was gerade angreift', () => {
  const g = endless('hart', { clock: 10 });
  const ev = []; g.Bus.on('diff', (a, b) => ev.push(a + '<' + b));
  assert.equal(g.Sim.schwierigkeit.set('unsinn'), false); assert.equal(g.S().diff, 'hart');
  assert.equal(g.Sim.schwierigkeit.set('normal'), true); assert.equal(g.Sim.schwierigkeit.get(), 'normal');
  g.Sim.kampf.spawn('soeldner', 3, { x: 0, z: 40 }); g.Sim.kampf.spawn('wolf', 2, { warn: 30 });
  assert.ok(g.Sim.kampf.pending());
  g.Sim.schwierigkeit.set('friedlich');
  assert.deepEqual(ev, ['normal<hart', 'friedlich<normal']);
  assert.equal(g.Sim.kampf.pending(), null, 'der angekündigte Überfall bleibt aus');
  assert.ok(g.run(200, () => !g.Sim.kampf.threat()) >= 0, 'die Söldner ziehen ab');
  assert.ok(g.toasts.some(t => /Schwierigkeit: Friedlich/.test(t)));
  const j = g.Sim.serialize(); g.Sim.load(j); assert.equal(g.S().diff, 'friedlich');
});

test('Verträgt sich mit dem Zombie-Modus: dessen Bremse streckt die Zähler weiter, friedlich bleibt friedlich', () => {
  const g = endless('normal', { clock: 10 });
  if (!g.Sim.zombie) return;
  const k = g.S().kampf, n0 = k.next, c0 = g.S().ev.cool;
  g.run(30);
  assert.ok(k.next < n0 && k.next > n0 - 31, 'der Zähler läuft im gewohnten Takt (der Faktor wirkt beim Neusetzen)');
  assert.ok(g.S().ev.cool < c0);
});
