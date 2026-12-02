// Drehbuch des Trailers: Szenen (Welt, Aufbau, Kamerafahrt, Titel) und Zeitplan des Tons.
// Jede setup-/init-Funktion läuft IN DER SEITE (page.evaluate) – sie sieht nur window.ALM und die Regie-Helfer window.TR aus trailer.mjs.
// Szenen ohne eigenes „start“ spielen in der Welt der vorigen Szene weiter; ein anderes start-Objekt lädt die Welt frisch.
// Kamera: TR.keys = [{ x, z, dist, az, pitch, lift }, …] (Blickziel, Abstand, Drehung, Neigung, Anhebung des Blickziels), gleichmäßig durchfahren.
const sommer = () => { TR.quiet(10); TR.season('sommer'); TR.sim(240); TR.quiet(10); TR.gfx(60); };
// voll ausgebaute Alm der Kampagne II: Ställe, Sennerei, Tanzboden, Saustall, Brücke, Gasthaus
const W1 = { mission: 'almfest', init: sommer }, W1b = { mission: 'almfest', init: sommer }, W1c = { mission: 'almfest', init: sommer }, W1d = { mission: 'almfest', init: sommer };
const W2 = { mission: 'harterwinter', init: () => { TR.quiet(11); TR.sim(60); TR.quiet(11); TR.gfx(60); } };   // Kampagne V: Palisade, Tor, Wachturm – im Winter
const W2s = { mission: 'harterwinter', init: () => { TR.quiet(17.6); TR.season('herbst'); TR.sim(60); TR.quiet(17.6); TR.gfx(90); } };   // dieselbe Wehranlage im Herbst
// Jochalm im Hochgebirge (Kampagne III): Schäferei, Gletscher, Steig zum Schafjoch
const W3 = { mission: 'eis', init: () => {
  TR.quiet(10); TR.season('sommer'); const { Sim } = ALM, f = TR.b('schaeferei'); Sim.berg.setSnow(0);
  const n = Sim.schafe.flock(f.id).n; if (n < 28) Sim.schafe.add(28 - n, { f: f.id }); if (!Sim.schafe.dog(f.id) && Sim.schafe.addDog) Sim.schafe.addDog(f.id);
  TR.sim(180); TR.quiet(10); TR.gfx(60);
} };
// Bergalm (Endlosspiel): Alm unten, Hochleger über der Geländestufe, Gletscher, Joch und Gipfel – hier aus dem Stand aufgebaut
const W4 = { mission: 'endlos', opt: { season: 'sommer', map: { size: 'gross', land: 'bergalm' } }, init: () => {
  TR.quiet(11); const { Sim, Terrain: T } = ALM, S = Sim.S;
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['holzfaeller', -42, -4, 1], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0], ['kaesekeller', 2, -30, 0], ['sudhuette', 17, 20, 3], ['feuerstelle', -4, -18, 0], ['huehnerstall', -20, 4, 0], ['tanzboden', 0, 14, 0]]) if (!TR.near(t, x, z, r)) console.error('kein Platz', t);
  // Erschließung: Schneise durch den Bannwald, Stufen, dann die Alm am Hochleger
  const R = T.routes.gipfel, seg = id => R.segs.find(s => s.id === id);
  for (const id of ['bannwald', 'stufe']) { const sg = seg(id); if (sg) for (let i = sg.a; i <= sg.b; i++) Sim.wald.clearing(R.pts[i][0], R.pts[i][1], 13); }
  TR.sim(3);
  // alle Abschnitte des Steigs gelten als fertig gesichert (Stufen, Stangen, Stege …) – der Zustand wird direkt gesetzt statt Bautrupps abzuwarten
  for (const sg of Sim.berg.segments()) for (const o of Sim.berg.options(sg.id) || []) { (S.berg.seg[sg.id] || (S.berg.seg[sg.id] = { s: {}, job: null })).s[o.art] = 1; ALM.Bus.emit('berg:secured', sg.id, o.art); }
  S.berg.kreuz.st = 5; S.berg.kreuz.hp = 1; ALM.Bus.emit('berg:kreuz', Sim.berg.kreuz());
  const sp = T.spots.hoch[0], hut = TR.near('almhuette', sp[0], sp[1]);
  if (hut) for (const [t, dx, dz] of [['schaeferei', 16, 6], ['wohnhuette', -14, 10], ['weide', 24, -12], ['stall', 6, 18]]) TR.near(t, hut.x + dx, hut.z + dz);
  const fold = S.buildings.find(b => b.type === 'schaeferei'); if (fold) Sim.schafe.add(16, { f: fold.id });
  S.res.taler = 2000; for (const b of Sim.builtOf('stall')) for (let i = 0; i < 4; i++) Sim.buyCow(b.id);
  for (let i = 0; i < 40; i++) { S.immT = 0; TR.sim(2); }
  TR.sim(500); TR.quiet(11); TR.gfx(60);
} };

export const SCENES = [
  { id: 'auftakt', dur: 7.5, start: W1, fadeIn: 1.2,
    titles: [{ t0: 1.4, t1: 6.6, big: true, html: '<div class="tr-sub">Eine Wirtschaftssimulation in den Alpen</div><h1>ALMSIMULATOR</h1><div class="tr-orn"><i></i><span>✦</span><i></i></div>' }],
    setup: () => {
      TR.quiet(7.1); TR.gfx(20);
      TR.keys = [{ x: 14, z: 0, dist: 104, az: 2.2, pitch: 0.36, lift: 12 }, { x: 8, z: -4, dist: 84, az: 2.62, pitch: 0.33, lift: 9 }];
    } },
  { id: 'kuehe', dur: 3.8, titles: [{ t0: 0.7, t1: 3.5, text: 'Bau dir deine Alm auf', sub: 'Vieh · Käse · Holz' }],
    setup: () => {
      TR.quiet(9.5); TR.sim(30); TR.gfx(5);
      const w = ALM.Sim.builtOf('weide')[0];
      TR.keys = [{ x: w.x - 2, z: w.z + 2, dist: 30, az: 0.5, pitch: 0.3, lift: 1 }, { x: w.x + 2, z: w.z, dist: 24, az: 0.85, pitch: 0.27, lift: 1 }];
    } },
  { id: 'betrieb', dur: 3.0,
    setup: () => {
      TR.quiet(10.5); TR.sim(10); TR.gfx(3);
      const s = TR.b('sennerei');
      TR.keys = [{ x: s.x - 2, z: s.z - 6, dist: 44, az: -0.2, pitch: 0.42 }, { x: s.x + 2, z: s.z - 8, dist: 38, az: 0.15, pitch: 0.4 }];
    } },
  { id: 'holz', dur: 2.8,
    setup: () => {
      TR.quiet(10.5); const { Sim } = ALM, S = Sim.S, h = TR.b('holzfaeller');
      const crew = () => S.agents.filter(a => a.job === h.id);
      const ok = TR.until(() => crew().some(a => /chop|saw|hack/.test(a.anim || '')), 300); TR.gfx(3);
      const a = crew().find(a => /chop|saw|hack/.test(a.anim || '')) || crew()[0] || h;
      TR.keys = [{ x: a.x, z: a.z, dist: 13, az: 1.9, pitch: 0.3, lift: 2 }, { x: a.x, z: a.z, dist: 10.5, az: 2.3, pitch: 0.27, lift: 2 }];
      return { ok, crew: crew().map(a => [a.anim, a.status, Math.round(a.x), Math.round(a.z)]) };
    } },
  { id: 'bauen', dur: 4.4, ui: true,
    setup: () => {
      TR.quiet(11); const { Sim } = ALM;
      const b = Sim.place('wohnhuette', -22, -22, 0, { free: true });
      TR.until(() => b.prog > 0.03, 400); TR.gfx(3);
      TR.keys = [{ x: b.x + 3, z: b.z, dist: 30, az: -1.25, pitch: 0.44 }, { x: b.x + 2, z: b.z, dist: 23, az: -0.95, pitch: 0.4 }];
      const p0 = b.prog;
      TR.hook = (t, dt) => { if (dt < 0.01) return; const want = Math.min(1, p0 + (1 - p0) * t / (TR.dur * 0.82)); for (let i = 0; i < 20 && b.prog < want; i++) Sim.update(1 / 30); };
      return { p0 };
    } },
  { id: 'markt', dur: 3.2,
    setup: () => {
      TR.quiet(12); const { Sim } = ALM, S = Sim.S, [mx, mz] = Sim.MARKET;
      S.trader = null; Sim.spawnTrader(); TR.until(() => S.trader && Math.hypot(S.trader.x - mx, S.trader.z - mz) < 34, 900); TR.gfx(3);
      TR.track = () => S.trader && [S.trader.x, S.trader.z];
      TR.keys = [{ x: 0, z: -3, dist: 20, az: 0.5, pitch: 0.3, lift: 1 }, { x: 0, z: -3, dist: 16, az: 0.15, pitch: 0.28, lift: 1 }];
      return { m: Sim.MARKET, tr: S.trader && [S.trader.state, S.trader.x, S.trader.z] };
    } },
  { id: 'gasthaus', dur: 3.6, titles: [{ t0: 0.7, t1: 3.3, text: 'Wanderer, Wirtshaus, Gaudi', sub: 'Leben auf der Alm' }],
    setup: () => {
      TR.quiet(13); const { Sim } = ALM;
      Sim.gaeste.spawn(4, { arrived: true, goal: 'einkehr' }); Sim.gaeste.spawn(3, { arrived: true, goal: 'einkehr' }); Sim.gaeste.spawn(3, { goal: 'einkehr' }); TR.sim(40); TR.gfx(3);
      const w = TR.b('wirtshaus');
      TR.keys = [{ x: w.x, z: w.z + 4, dist: 27, az: 0.95, pitch: 0.62 }, { x: w.x, z: w.z + 4, dist: 22, az: 0.62, pitch: 0.57 }];
    } },
  { id: 'fest', dur: 4.4,
    setup: () => {
      TR.quiet(19.0); const { Sim } = ALM;
      Sim.gaudi.start('tanz', { tafel: 2, musi: 4, gaeste: 12, schnaps: true }); TR.sim(45); TR.gfx(8);
      const t = TR.b('tanzboden');
      TR.keys = [{ x: t.x, z: t.z, dist: 34, az: 0.75, pitch: 0.4 }, { x: t.x, z: t.z, dist: 25, az: 0.3, pitch: 0.34 }];
    } },
  { id: 'sau', dur: 2.8,
    setup: () => {
      const { Sim } = ALM; try { Sim.gaudi.finish(); } catch (e) { /* kein Fest */ }
      TR.quiet(15); const s = TR.b('saustall'); for (const kg of [30, 60, 95, 120]) Sim.sau.addPig(s.id, { kg }); TR.sim(30); TR.gfx(8);
      TR.keys = [{ x: s.x, z: s.z + 3, dist: 20, az: 0.3, pitch: 0.42 }, { x: s.x, z: s.z + 3, dist: 16, az: 0.6, pitch: 0.38 }];
    } },
  { id: 'herbst', dur: 3.6, start: W1b, titles: [{ t0: 0.7, t1: 3.3, text: 'Das Jahr zieht durchs Land', sub: 'Herbst · Winter · Wettersturz' }],
    setup: () => {
      TR.quiet(16.5); TR.season('herbst'); TR.sim(20); TR.quiet(16.5); TR.gfx(70);
      TR.keys = [{ x: 6, z: -8, dist: 70, az: 2.3, pitch: 0.3, lift: 8 }, { x: 8, z: -8, dist: 62, az: 2.55, pitch: 0.28, lift: 8 }];
    } },
  { id: 'winter', dur: 3.4, start: W2,
    setup: () => {
      TR.quiet(11);
      TR.keys = [{ x: -6, z: 0, dist: 58, az: 0.5, pitch: 0.42, lift: 3 }, { x: -6, z: 0, dist: 50, az: 0.85, pitch: 0.38, lift: 3 }];
      return TR.dump();
    } },
  { id: 'gewitter', dur: 3.4, start: W1c,
    setup: () => {
      TR.quiet(15, 'storm'); TR.sim(8); TR.gfx(20);
      TR.keys = [{ x: 8, z: -6, dist: 66, az: 0.4, pitch: 0.36, lift: 6 }, { x: 8, z: -6, dist: 58, az: 0.6, pitch: 0.33, lift: 6 }];
      const at = [0.9, 2.3, 2.5]; TR.hook = (t, dt) => { if (at.length && t >= at[0]) { at.shift(); ALM.Bus.emit('lightning', 10 + Math.random() * 40, -70 - Math.random() * 30); } };
    } },
  { id: 'feuer', dur: 3.8, titles: [{ t0: 0.7, t1: 3.5, text: 'Der Berg schenkt dir nichts', sub: 'Feuer · Hochwasser · Lawinen' }],
    setup: () => {
      TR.quiet(20.1, 'clear'); const { Sim } = ALM, b = TR.b('sennerei');
      Sim.events.ignite(b.id, 'blitz', 0.8); for (let i = 0; i < 16; i++) { TR.sim(1); b.fire = Math.max(b.fire || 0, 0.7); b.hp = 1; } TR.gfx(10);
      TR.hook = () => { b.fire = Math.max(b.fire || 0, 0.7); b.hp = 1; };   // für die Aufnahme bleibt das Feuer groß und das Haus stehen
      TR.keys = [{ x: b.x + 4, z: b.z + 2, dist: 36, az: 0.3, pitch: 0.4, lift: 2 }, { x: b.x + 4, z: b.z + 2, dist: 29, az: 0.65, pitch: 0.36, lift: 2 }];
      return { fire: b.fire, hp: b.hp, duty: Sim.S.agents.map(a => a.duty && a.duty.k).filter(Boolean) };
    } },
  { id: 'hochwasser', dur: 2.8,
    setup: () => {
      const { Sim } = ALM; for (const b of Sim.events.burning()) Sim.events.extinguish(b.id);
      TR.quiet(14, 'rain'); Sim.events.trigger('flood', { warn: 0 }); TR.sim(25); TR.gfx(10);
      TR.keys = [{ x: 40, z: 6, dist: 52, az: -0.5, pitch: 0.42, lift: 2 }, { x: 42, z: 14, dist: 46, az: -0.3, pitch: 0.4, lift: 2 }];
      return { lvl: Sim.events.floodLevel(), act: Sim.events.active().map(e => e.k) };
    } },
  { id: 'woelfe', dur: 4.0, start: W2, titles: [{ t0: 0.7, t1: 3.7, text: 'Wehr dich', sub: 'Wölfe · Viehdiebe · Söldner' }],
    setup: () => {
      TR.quiet(16); const { Sim } = ALM, K = Sim.kampf;
      K.alarm(); TR.sim(6); K.order(K.wehr().map(a => a.id), { move: [22, -14] }); TR.until(() => K.wehr().every(a => Math.hypot(a.x - 22, a.z + 14) < 9), 120);
      K.spawn('wolf', 7, { x: 44, z: -36, quiet: true }); TR.sim(4.5); TR.gfx(4);
      TR.track = () => { const f = K.foes(), w = K.wehr(); if (!f.length) return null; let x = 0, z = 0; for (const e of f) { x += e.x; z += e.z; } x /= f.length; z /= f.length; let wx = 0, wz = 0; for (const e of w) { wx += e.x; wz += e.z; } if (w.length) { x = (x + wx / w.length) / 2; z = (z + wz / w.length) / 2; } return [x, z]; };
      TR.keys = [{ x: 0, z: 0, dist: 22, az: 0.9, pitch: 0.4, lift: 1 }, { x: 0, z: 0, dist: 17, az: 1.25, pitch: 0.36, lift: 1 }];
      return { wehr: K.wehr().map(a => [Math.round(a.x), Math.round(a.z)]), foes: K.foes().map(a => [Math.round(a.x), Math.round(a.z)]) };
    } },
  { id: 'soeldner', dur: 3.4, start: W2s,
    setup: () => {
      TR.quiet(17.6); const { Sim } = ALM, S = Sim.S, K = Sim.kampf, tor = TR.b('tor');
      K.alarm(); TR.sim(6); K.order(K.wehr().map(a => a.id), { move: [tor.x, tor.z - 4] }); TR.sim(25);
      K.spawn('soeldner', 7, { x: tor.x + 2, z: tor.z + 30, quiet: true }); TR.sim(7); TR.gfx(4);
      TR.keys = [{ x: tor.x + 4, z: tor.z + 6, dist: 44, az: 0.75, pitch: 0.42, lift: 2 }, { x: tor.x + 4, z: tor.z + 5, dist: 34, az: 0.45, pitch: 0.38, lift: 2 }];
      return { wehr: K.wehr().length, foes: K.foes().map(f => [Math.round(f.x), Math.round(f.z)]), season: S.season };
    } },
  { id: 'jochalm', dur: 3.8, start: W3, titles: [{ t0: 0.7, t1: 3.5, text: 'Hinauf ins Hochgebirge', sub: 'Schafe · Gletscher · Gipfelkreuz' }],
    setup: () => {
      TR.quiet(10); const { Sim, Terrain: T } = ALM, S = Sim.S, f = TR.b('schaeferei'), fl = Sim.schafe.flock(f.id);
      TR.track = () => { const q = Sim.schafe.flock(f.id); return q && [q.x, q.z]; };
      TR.track = null; TR.keys = [{ x: 4, z: -30, dist: 92, az: 0.5, pitch: 0.36, lift: 16 }, { x: 6, z: -38, dist: 78, az: 0.2, pitch: 0.33, lift: 16 }];
      return { fl, sheep: S.sheep.length, pass: T.pass, summit: T.summit };
    } },
  { id: 'trieb', dur: 3.6,
    setup: () => {
      TR.quiet(11); const { Sim, Terrain: T } = ALM, S = Sim.S, f = TR.b('schaeferei');
      const plan = Sim.schafe.trieb.plan({ von: f.id, ziel: 'pass', zweck: 'weide' }), tr = Sim.schafe.trieb.start({ von: f.id, ziel: 'pass', zweck: 'weide' });
      const cen = () => { const l = S.sheep.filter(s => s.c); if (!l.length) return null; let x = 0, z = 0; for (const s of l) { x += s.x; z += s.z; } return [x / l.length, z / l.length]; };
      const ok = TR.until(() => { const st = Sim.schafe.trieb.status(), c = cen(); return !st || (c && T.ice(c[0], c[1]) > 0.5 && c[1] < -78); }, 1500); TR.gfx(4);
      TR.track = cen;
      TR.keys = [{ x: 0, z: -4, dist: 46, az: 0.5, pitch: 0.36, lift: 3 }, { x: 0, z: -4, dist: 36, az: 0.2, pitch: 0.32, lift: 3 }];
      return { plan: plan && [plan.ok, plan.why], tr: !!tr, ok, st: Sim.schafe.trieb.status(), c: cen() };
    } },
  { id: 'steig', dur: 6, start: W4,
    setup: () => {
      TR.quiet(15.5); const T = ALM.Terrain, P = T.routes.gipfel.pts, n = P.length;
      // Flug den Steig entlang: von der Alm über Bannwald und Stufe zum Hochleger und über den Gletscher bis unter den Gipfel
      const at = u => { const x = u * (n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i; return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f]; };
      TR.keys = [0, 0.11, 0.22, 0.33, 0.44, 0.55, 0.66].map((u, i) => { const p = at(u); return { x: p[0], z: p[1], dist: 84, az: 0.3 - i * 0.04, pitch: 0.52, lift: 4 }; });
      return TR.dump();
    } },
  { id: 'kreuz', dur: 3.4,
    setup: () => {
      TR.quiet(17.8); const s = ALM.Terrain.summit; TR.gfx(10);
      TR.keys = [{ x: s.x, z: s.z, dist: 44, az: 2.75, pitch: 0.42, lift: 9 }, { x: s.x, z: s.z, dist: 52, az: 2.3, pitch: 0.4, lift: 9 }];
      return ALM.Sim.berg.kreuz().stage;
    } },
  { id: 'schluss', dur: 9, start: W1d, fadeOut: 1.4,
    titles: [{ t0: 2.2, t1: 11, big: true, html: '<h1>ALMSIMULATOR</h1><div class="tr-orn"><i></i><span>✦</span><i></i></div><div class="tr-line">Fünf Kampagnen · 30 Missionen · Endlosspiel – läuft im Browser</div><div class="tr-url">github.com/rzo1/alm</div>' }],
    setup: () => {
      TR.quiet(19.6); TR.sim(20); TR.gfx(20);
      // Totale im Abendlicht: langsam zurück und hinauf
      TR.keys = [{ x: 8, z: -6, dist: 92, az: 2.62, pitch: 0.36, lift: 12 }, { x: 10, z: -2, dist: 124, az: 2.36, pitch: 0.4, lift: 15 }];
    } },
];

// ---------------------------------------------------------------------------------------------------------------------------------
// Ton: Einsätze im Echtzeit-Durchlauf. at = Beginn jeder Szene im fertigen Film (Sekunden), total = Länge des Films.
// k: 'music' (Ländler an/aus) · 'band' (Festmusik: Besetzung, Stück 0 Polka/1 Boarischer/2 Zwiefacher) · 'play' (Klang aus Sound.FX, a/b = Argumente)
//    'weather' (Wind- und Regenrauschen) · 'lightning' (Donner über das Bus-Ereignis) · 'vol' (Lautstärken)
export const AUDIO = (at, total) => {
  const c = [], P = (t, name, a, b) => c.push({ t, k: 'play', name, a, b }), has = id => at[id] !== undefined;
  const rep = (t0, n, gap, name, a, b) => { for (let i = 0; i < n; i++) P(t0 + i * gap, name, a, b); };
  c.push({ t: 0, k: 'music', on: true });
  if (has('auftakt')) { const t = at.auftakt; P(t + 0.3, 'bell', 0.8, 520); P(t + 1.0, 'bell', 0.7, 590); P(t + 1.4, 'yodel'); P(t + 3.2, 'moo', 0.6); P(t + 5.0, 'bell', 0.7, 660); }
  if (has('kuehe')) { const t = at.kuehe; P(t + 0.4, 'bell', 0.9, 520); P(t + 0.9, 'moo', 0.9); P(t + 1.6, 'bell', 0.9, 660); P(t + 2.4, 'bell', 0.8, 590); P(t + 3.0, 'moo', 0.7); }
  if (has('betrieb')) { const t = at.betrieb; P(t + 0.6, 'stir', 0.9); P(t + 1.6, 'milk', 0.9); P(t + 2.4, 'stir', 0.8); }
  if (has('holz')) { const t = at.holz; rep(t + 0.5, 4, 0.5, 'chop', 1); P(t + 2.3, 'treefall', 0.9); }
  if (has('bauen')) { const t = at.bauen; P(t + 0.4, 'place'); rep(t + 0.7, 10, 0.32, 'hammer', 0.9); P(t + 1.5, 'saw', 0.8); P(t + 2.6, 'saw', 0.8); P(t + 3.8, 'produce'); }
  if (has('markt')) { const t = at.markt; P(t + 1.2, 'coin'); P(t + 2.6, 'coin'); }
  if (has('gasthaus')) { const t = at.gasthaus; c.push({ t: t + 0.2, k: 'band', on: true, instr: ['harmonika', 'klarinette', 'tuba', 'hackbrett'], piece: 0 }); P(t + 1.8, 'prost', 0.9); }
  if (has('fest')) { const t = at.fest; P(t + 0.8, 'juchzer', 1); P(t + 2.4, 'klatschen', 0.8); P(t + 3.4, 'juchzer', 0.9); }
  if (has('sau')) { const t = at.sau; P(t + 0.7, 'grunt', 1); P(t + 1.5, 'grunt', 0.9); P(t + 2.2, 'cluck', 0.8); }
  const bandOff = has('herbst') ? at.herbst : has('winter') ? at.winter : null; if (bandOff !== null) c.push({ t: bandOff + 0.1, k: 'band', on: false });
  if (has('herbst')) { const t = at.herbst; P(t + 1.0, 'bell', 0.8, 590); P(t + 2.4, 'moo', 0.6); }
  if (has('winter')) { const t = at.winter; c.push({ t: t + 0.2, k: 'weather', w: 'cloudy' }); P(t + 1.2, 'chapel'); }
  if (has('gewitter')) { const t = at.gewitter; c.push({ t: t - 0.4, k: 'music', on: false }, { t: t + 0.1, k: 'weather', w: 'storm' }, { t: t + 0.9, k: 'lightning', d: 60 }, { t: t + 2.3, k: 'lightning', d: 30 }); }
  if (has('feuer')) { const t = at.feuer; c.push({ t: t + 0.5, k: 'weather', w: 'cloudy' }); P(t + 0.4, 'ev_alarm', 1); rep(t + 0.6, 6, 0.6, 'ev_crackle', 1); P(t + 1.6, 'alarm', 0.9); P(t + 2.6, 'ev_hiss', 0.9); P(t + 3.4, 'ev_hiss', 0.9); }
  if (has('hochwasser')) { const t = at.hochwasser; c.push({ t: t + 0.2, k: 'weather', w: 'rain' }); P(t + 0.4, 'ev_water', 1); P(t + 1.0, 'ev_roar', 0.9); P(t + 2.2, 'ev_water', 0.9); }
  if (has('woelfe')) { const t = at.woelfe; c.push({ t: t + 0.3, k: 'weather', w: 'cloudy' }); P(t + 0.3, 'howl', 1); P(t + 1.3, 'alarm', 0.9); P(t + 1.9, 'growl', 1); P(t + 2.3, 'shot', 1); P(t + 2.7, 'shot', 0.9); P(t + 3.0, 'yelp', 1); P(t + 3.4, 'shot', 0.9); }
  if (has('soeldner')) { const t = at.soeldner; P(t + 0.3, 'trommel', 1); P(t + 0.9, 'shot', 1); P(t + 1.4, 'hit', 1); P(t + 1.8, 'shot', 0.9); P(t + 2.3, 'hit', 0.9); P(t + 2.7, 'shot', 1); P(t + 3.0, 'hit', 0.9); }
  if (has('jochalm')) { const t = at.jochalm; c.push({ t: t - 0.6, k: 'music', on: true }, { t: t + 0.2, k: 'weather', w: 'clear' }); P(t + 0.6, 'yodel'); P(t + 1.2, 'maeh', 0.9); P(t + 2.3, 'wuff', 0.8); P(t + 3.1, 'maeh', 0.8); }
  if (has('trieb')) { const t = at.trieb; P(t + 0.5, 'pfiff', 0.9); P(t + 1.1, 'maeh', 1); P(t + 1.8, 'wuff', 0.9); P(t + 2.5, 'maeh', 0.9); P(t + 3.3, 'maeh', 0.8); }
  if (has('steig')) { const t = at.steig; P(t + 2.0, 'eagle', 0.8); P(t + 4.5, 'bell', 0.6, 520); }
  if (has('kreuz')) { const t = at.kreuz; P(t + 0.4, 'chapel'); }
  if (has('schluss')) { const t = at.schluss; P(t + 0.8, 'yodel'); P(t + 3.0, 'chapel'); P(t + 5.2, 'bell', 0.7, 520); P(t + 6.0, 'bell', 0.6, 660); }
  return c.filter(q => q.t >= 0 && q.t < total);
};
