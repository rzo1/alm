// ---------------------------------------------------------------------------
// NAHRUNG (Logik): Fischerhütte und Jagdhütte – Forellen aus dem Bergbach, Wildbret aus dem Wald.
//
// Waren:     forelle (Nährwert 2), wildbret (Nährwert 3) – essbar (vor dem Käse, der soll reifen) und verkaufbar.
// Gebäude:   fischer    – muss nah am Bach stehen (Sim.hooks.canPlace). Der Fischer angelt an Bachabschnitten mit
//                         eigenem, begrenztem Bestand, der sich langsam erholt (leergefischt: nur halb so schnell).
//                         Er lässt je Abschnitt einen Fisch stehen (fishKeep) – mehr Hütten am selben Bach bringen nicht mehr.
//                         Regen und Dämmerung: Forellen beißen besser. Gewitter = Hochwasser: es wird nicht geangelt.
//            jagdhuette – der Jäger pirscht auf Wild am Waldrand, erlegt ein Tier und bringt Wildbret.
//                         Er schont die letzten Tiere (BALANCE.nahrung.gameKeep), damit sich der Bestand erholt.
//
// Zustand in S:
//   S.fish    = [{ n, t }]  – Bestand je Bachabschnitt (gleiche Reihenfolge wie Sim.nahrung.sections())
//   S.game    = [{ id, kind: 'reh'|'gams', x, z, hd, state: 'graze'|'walk'|'flee'|'dead', anim, t, s, hx, hz, tx, tz, hold, roam? }]
//   S.nahrung = { breedT, chk, kost, seed }  – Nachwuchs-Uhr, Prüf-Uhr, Kost-Bonus (Zufriedenheit), ausstehender Erstbesatz
//
// Öffentliche API (Sim.nahrung):
//   game()               lebendes Wild (Liste der Objekte aus S.game)
//   spawnGame(n, opt)    setzt n Tiere aus (opt: { x, z, kind, rad }); liefert die neuen Tiere; hartes Limit gameHard
//   clearGame()          entfernt alles Wild (Tests/Missionen)
//   fishStock(i)         Forellen im Abschnitt i, ohne Argument: im ganzen Bach
//   setFish(n, i)        Bestand setzen (alle Abschnitte oder nur i)
//   sections()           Bachabschnitte [{ x, z }]
//   waterDist(x, z)      Entfernung zum Bachufer in Metern
//   reach(b)             was eine Hütte erreicht: { sections, fish, max } bzw. { game }
//   hunters(), fishers() Bewohner, die gerade als Jäger/Fischer arbeiten (für das Kampf-Modul: Jäger gegen Wölfe)
//   flood()              true bei Hochwasser (Gewitter)
//
// Bus-Ereignisse: 'game:add' (g), 'game:remove' (g), 'game:flee' (g), 'nahrung:catch' (agent, n, abschnitt),
//                 'nahrung:shot' (agent, tier, getroffen)
// Schritt-Animationen der Bewohner: 'fish' (angeln), 'aim' (anlegen) – die Darstellung liegt in 65_nahrung_view.js.
// ---------------------------------------------------------------------------
RES.forelle = { name: 'Forelle' }; RES.wildbret = { name: 'Wildbret' };
RES_ORDER.push('forelle', 'wildbret');
{ const i = FOOD.findIndex(f => f[0] === 'kaese'); FOOD.splice(i < 0 ? FOOD.length : i, 0, ['forelle', 2], ['wildbret', 3]); }
BALANCE.prices.forelle = 3; BALANCE.prices.wildbret = 6;
BALANCE.nahrung = {
  sectionLen: 14, fishMax: 4, fishKeep: 1, fishRegrow: 300, fishRange: 32, fishBite: 10, waterNear: 10,
  gameStart: 5, gameMax: 8, gameHard: 24, gameKeep: 2, gameBreed: 150, huntRange: 250,   // Reichweite deckt die ganze Alm – weite Wege kosten den Jäger Zeit
  stalkDist: 13, shotRange: 20, alertDist: 7.5, miss: 0.15, meat: 2, carcass: 90,
  kost: 2,                 // Zufriedenheits-Bonus je vorrätiger Sorte (Forelle, Wildbret)
};
BUILDINGS.fischer = { name: 'Fischerhütte', size: [6, 5], h: 4.2, cost: { bretter: 8 }, buildTime: 8, worker: 'Fischer', look: 'fischer',
  desc: 'Der Fischer angelt Forellen im Bergbach. Muss nah am Wasser stehen – der Bestand ist begrenzt und erholt sich nur langsam.' };
BUILDINGS.jagdhuette = { name: 'Jagdhütte', size: [6, 5], h: 4.4, cost: { bretter: 10 }, buildTime: 9, worker: 'Jäger', look: 'jaeger',
  desc: 'Der Jäger pirscht am Waldrand auf Rehe und Gämsen und bringt Wildbret. Er schont die letzten Tiere, damit das Wild nicht ausstirbt.' };
BUILD_ORDER.push('fischer', 'jagdhuette');

Sim.nahrung = (() => {
  const X = Sim.X, N = BALANCE.nahrung;
  const S = () => Sim.S;

  // ------------------------------- Bergbach --------------------------------
  // Abschnitte entlang aller Bachläufe der aktiven Karte (s = Lauf-Index, fehlt beim Hauptbach); wird bei Kartenwechsel neu angelegt
  const SECTIONS = [];
  function buildSections() {
    SECTIONS.length = 0;
    Terrain.streams.forEach((st, si) => {
      for (let z = -(Terrain.PLAY_R - 4); z <= Terrain.PLAY_R + 2; z += N.sectionLen) {
        const x = st.x(z);
        if (Terrain.inPlay(x, z) && Math.hypot(x, z) < Terrain.PLAY_R - 4) SECTIONS.push(si ? { x, z, s: si } : { x, z });
      }
    });
  }
  buildSections();
  function waterDist(x, z) {
    let best = 1e9;
    for (const st of Terrain.streams) for (let dz = -16; dz <= 16; dz += 1) { const d = Math.hypot(x - st.x(z + dz), dz); if (d < best) best = d; }
    return Math.max(0, best - 2.4);
  }
  const flood = () => S().weather.type === 'storm';
  const rainy = () => S().weather.type === 'rain' || S().weather.rain > 0.3;
  const dusk = () => { const c = S().clock; return (c >= 5 && c < 8) || (c >= 18 && c < 21); };
  // Wie lange es dauert, bis einer anbeißt: dünner Bestand → langes Warten
  function biteTime(i) {
    const f = S().fish[i];
    return N.fishBite * (1.7 - 0.9 * f.n / N.fishMax) * (rainy() ? 0.6 : 1) * (dusk() ? 0.8 : 1) * (0.85 + Math.random() * 0.3);
  }
  // Standplatz am Ufer eines Abschnitts, möglichst auf der Seite der Hütte: [x, z, Wasser-x, Wasser-z]
  function bankSpot(sec, fromX, fromZ) {
    let best = null, bd = 1e9;
    for (const dz of [0, -3, 3, -5.5, 5.5]) for (const side of [-1, 1]) {
      const z = sec.z + dz, wx = Terrain.streams[sec.s || 0].x(z), x = wx + side * 3.5;
      if (Terrain.isWater(x, z) || !Terrain.inPlay(x, z) || X.blocked(x, z)) continue;
      const d = dist2(x, z, fromX, fromZ) + Math.abs(dz) * 0.5; if (d < bd) { bd = d; best = [x, z, wx, z]; }
    }
    return best;
  }
  const fishStock = i => i === undefined ? S().fish.reduce((s, f) => s + f.n, 0) : (S().fish[i] ? S().fish[i].n : 0);
  function setFish(n, i) {
    n = clamp(Math.floor(n), 0, N.fishMax);
    S().fish.forEach((f, k) => { if (i === undefined || i === k) { f.n = n; f.t = 0; } });
  }

  // --------------------------------- Wild ----------------------------------
  const alive = () => S().game.filter(g => g.state !== 'dead');
  const passable = (x, z) => Terrain.inPlay(x, z) && Math.hypot(x, z) < Terrain.PLAY_R - 3 && z < Terrain.PLAY_R && !Terrain.isWater(x, z) && !X.blocked(x, z);
  // Baumdichte (4-m-Raster): das Wild hält sich auf Lichtungen und am Waldsaum auf – dort sieht man es auch
  const TG = 4; let TN, TH, treeGrid;
  function buildTreeGrid() {
    TH = Terrain.HALF; TN = Math.ceil(TH * 2 / TG); treeGrid = new Uint8Array(TN * TN);
    for (let i = 0; i < World.playTreeCount; i++) {
      const t = World.trees[i], gi = Math.floor((t.x + TH) / TG), gj = Math.floor((t.z + TH) / TG);
      if (gi >= 0 && gj >= 0 && gi < TN && gj < TN) treeGrid[gj * TN + gi]++;
    }
  }
  buildTreeGrid();
  Bus.on('map:build', () => { buildSections(); buildTreeGrid(); });
  function treesNear(x, z) {
    const gi = Math.floor((x + TH) / TG), gj = Math.floor((z + TH) / TG); let n = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const i = gi + di, j = gj + dj; if (i >= 0 && j >= 0 && i < TN && j < TN) n += treeGrid[j * TN + i]; }
    return n;
  }
  function gameSpot(cx, cz, rad) {
    for (let i = 0; i < 160; i++) {
      const a = Math.random() * TAU; let x, z;
      if (cx !== undefined) { const r = Math.random() * rad; x = cx + Math.sin(a) * r; z = cz + Math.cos(a) * r; }
      else { const r = 56 + Math.random() * (Terrain.PLAY_R - 64); x = Math.sin(a) * r; z = Math.cos(a) * r; }
      if (!passable(x, z) || Terrain.onPath(x, z)) continue;
      if (treesNear(x, z) > (i < 110 ? 2 : 6)) continue;   // erst lichte Stellen suchen, dann nehmen, was da ist
      if (cx === undefined && S().buildings.some(b => dist2(b.x, b.z, x, z) < 22)) continue;
      return [x, z];
    }
    return null;
  }
  function addGame(x, z, kind) {
    const g = { id: S().nextId++, kind: kind || (Math.random() < 0.65 ? 'reh' : 'gams'), x, z, hd: Math.random() * TAU, state: 'graze', anim: 'graze',
      t: 2 + Math.random() * 6, s: Math.random() * 0.4, hx: x, hz: z, tx: x, tz: z, hold: null };
    S().game.push(g); Bus.emit('game:add', g); return g;
  }
  function spawnGame(n = 1, opt = {}) {
    const out = [];
    for (let i = 0; i < n && S().game.length < N.gameHard; i++) {
      const p = opt.x !== undefined ? (gameSpot(opt.x, opt.z, opt.rad === undefined ? 5 : opt.rad) || [opt.x, opt.z]) : gameSpot();
      if (!p) break;
      out.push(addGame(p[0], p[1], opt.kind));
    }
    return out;
  }
  function removeGame(g) { const i = S().game.indexOf(g); if (i >= 0) { S().game.splice(i, 1); Bus.emit('game:remove', g); } }
  function clearGame() { for (const g of S().game.slice()) removeGame(g); }
  const getG = id => S().game.find(g => g.id === id);

  // geradeaus zum Ziel; true = angekommen oder Weg versperrt
  function move(g, speed, dt) {
    const dx = g.tx - g.x, dz = g.tz - g.z, d = Math.hypot(dx, dz), step = speed * dt;
    if (d <= step) { if (passable(g.tx, g.tz)) { g.x = g.tx; g.z = g.tz; } return true; }
    const nx = g.x + dx / d * step, nz = g.z + dz / d * step;
    if (!passable(nx, nz)) return true;
    g.x = nx; g.z = nz; g.hd = Math.atan2(dx, dz); return false;
  }
  function flee(g, fx, fz) {
    const base = Math.atan2(g.x - fx, g.z - fz);
    for (const k of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) {
      const a = base + k + (Math.random() - 0.5) * 0.3, sx = Math.sin(a), sz = Math.cos(a);
      if (!passable(g.x + sx * 5, g.z + sz * 5) || !passable(g.x + sx * 10, g.z + sz * 10) || !passable(g.x + sx * 16, g.z + sz * 16)) continue;
      g.tx = g.x + sx * 16; g.tz = g.z + sz * 16; g.state = 'flee'; g.anim = 'run'; g.t = 5;
      // das Revier wandert mit, solange es am Rand der Alm bleibt
      if (Math.hypot(g.tx, g.tz) > 50 && treesNear(g.tx, g.tz) <= 3) { g.hx = g.tx; g.hz = g.tz; }
      Bus.emit('game:flee', g); return true;
    }
    return false;
  }
  function threat(g) {
    const st = S();
    for (const a of st.agents) if (!a.asleep && dist2(a.x, a.z, g.x, g.z) < N.alertDist) return a;
    if (st.foes) for (const f of st.foes) if (dist2(f.x, f.z, g.x, g.z) < N.alertDist * 1.6) return f;
    return null;
  }
  function stepGame(g, dt) {
    if (g.state === 'dead') { g.t -= dt; if (g.t <= 0) removeGame(g); return; }
    if (g.state !== 'flee') { g.s -= dt; if (g.s <= 0) { g.s = 0.4; const th = threat(g); if (th) flee(g, th.x, th.z); } }
    switch (g.state) {
      case 'flee': g.t -= dt; if (move(g, 6.5, dt) || g.t <= 0) { g.state = 'graze'; g.anim = 'idle'; g.t = 2 + Math.random() * 3; } break;
      case 'walk':
        if (move(g, 1.2, dt)) {
          if (g.roam) { g.roam = false; if (Math.hypot(g.x, g.z) > 50) { g.hx = g.x; g.hz = g.z; } }
          g.state = 'graze'; g.anim = Math.random() < 0.8 ? 'graze' : 'idle'; g.t = 5 + Math.random() * 9;
        }
        break;
      default:
        if (X.isNight()) { g.anim = 'idle'; break; }   // nachts ruht das Wild
        g.t -= dt;
        if (g.t <= 0) {
          // ab und zu zieht ein Tier ein Stück am Waldrand weiter – so verteilt sich das Rudel immer wieder neu
          const far = Math.random() < 0.1, a = Math.random() * TAU, r = far ? 14 + Math.random() * 22 : 3 + Math.random() * 8, x = g.hx + Math.sin(a) * r, z = g.hz + Math.cos(a) * r;
          if (far && Math.hypot(x, z) > 55 && treesNear(x, z) <= 2 && passable(x, z) && passable((g.x + x) / 2, (g.z + z) / 2)) { g.tx = x; g.tz = z; g.roam = true; g.state = 'walk'; g.anim = 'walk'; }
          else if (!far && Math.random() < 0.65 && treesNear(x, z) <= 4 && passable(x, z)) { g.tx = x; g.tz = z; g.state = 'walk'; g.anim = 'walk'; }
          else { g.anim = Math.random() < 0.6 ? 'graze' : 'idle'; g.t = 3 + Math.random() * 6; }
        }
    }
  }

  // ------------------------------- Arbeiter --------------------------------
  const workersOf = type => S().agents.filter(a => { const b = a.job && Sim.getB(a.job); return !!b && b.type === type; });
  const atHome = (a, d, t, s) => dist2(a.x, a.z, d[0], d[1]) > 2.5 ? [X.go(d[0], d[1], s)] : [X.wait(t, s)];

  X.PLANNERS.fischer = (a, b) => {
    const d = Sim.doorOf(b), st = S();
    if (flood()) return atHome(a, d, 3, 'Hochwasser – der Bach ist zu wild zum Angeln');
    let best = -1, bn = 0, bd = 1e9, any = false;
    SECTIONS.forEach((s, i) => {
      const dd = dist2(s.x, s.z, b.x, b.z); if (dd > N.fishRange) return;
      any = true;
      const n = st.fish[i].n; if (n <= N.fishKeep) return;
      if (n > bn || (n === bn && dd < bd)) { bn = n; bd = dd; best = i; }
    });
    if (!any) return atHome(a, d, 4, 'Kein Bach in Reichweite – hier gibt es nichts zu angeln');
    if (best < 0) return atHome(a, d, 4, 'Wartet, bis sich der Fischbestand erholt');
    const p = bankSpot(SECTIONS[best], b.x, b.z);
    if (!p) return atHome(a, d, 4, 'Kommt nicht ans Ufer');
    return [X.go(p[0], p[1], 'Geht zum Bach'), X.anim('fish', biteTime(best), 'Angelt Forellen', { fx: p[2], fz: p[3], sec: best }), X.act('catch', { sec: best }),
      X.go(d[0], d[1], 'Trägt den Fang zur Fischerhütte'), X.act('deliver', { res: 'forelle', n: 1 })];
  };
  X.ACTIONS.catch = (a, st) => {
    const f = S().fish[st.sec];
    if (!f || f.n <= N.fishKeep || flood()) { a.plan = [X.wait(1.5, 'Nichts gefangen')]; return; }
    const n = rainy() && f.n >= N.fishKeep + 2 && Math.random() < 0.35 ? 2 : 1;
    f.n -= n; a.carry = 'forelle';
    const del = a.plan.find(s => s.k === 'do' && s.f === 'deliver'); if (del) del.n = n;
    Sim.addStat('caught.forelle', n); Bus.emit('nahrung:catch', a, n, st.sec);
  };

  function stalkPlan(a, g, n) {
    const dx = a.x - g.x, dz = a.z - g.z, dd = Math.hypot(dx, dz) || 1;
    if (dd <= N.stalkDist + 1) return [X.act('aim', { game: g.id, n })];
    return [Object.assign(X.go(g.x + dx / dd * N.stalkDist, g.z + dz / dd * N.stalkDist, 'Pirscht sich an das Wild an'), { game: g.id }), X.act('aim', { game: g.id, n })];
  }
  function fetchPlan(a, g) {
    const b = a.job && Sim.getB(a.job), d = b ? Sim.doorOf(b) : [a.x, a.z], ang = Math.atan2(a.x - g.x, a.z - g.z);
    return [Object.assign(X.go(g.x + Math.sin(ang) * 1.2, g.z + Math.cos(ang) * 1.2, 'Geht zum erlegten Wild'), { game: g.id }),
      X.anim('gather', 3.5, 'Bricht das Wild auf', { fx: g.x, fz: g.z, game: g.id }), X.act('dress', { game: g.id }),
      X.go(d[0], d[1], 'Trägt Wildbret zur Jagdhütte'), X.act('deliver', { res: 'wildbret', n: N.meat })];
  }
  X.PLANNERS.jagdhuette = (a, b) => {
    const d = Sim.doorOf(b);
    let best = null, bd = 1e9, dead = null;
    const live = alive().length;
    for (const g of S().game) {
      if (dist2(g.x, g.z, b.x, b.z) > N.huntRange) continue;
      if (g.hold && g.hold !== a.id) continue;
      if (g.state === 'dead') { dead = dead || g; continue; }
      const da = dist2(g.x, g.z, a.x, a.z); if (da < bd) { bd = da; best = g; }
    }
    if (dead) { dead.hold = a.id; return fetchPlan(a, dead); }
    if (live > 0 && live <= N.gameKeep) return atHome(a, d, 4, 'Schont den Bestand – zu wenig Wild auf der Alm');
    if (!best) return atHome(a, d, 4, 'Wartet auf Wild');
    best.hold = a.id;
    return stalkPlan(a, best, 0);
  };
  X.ACTIONS.aim = (a, st) => {
    const g = getG(st.game);
    if (!g || g.state === 'dead') { a.plan = []; return; }
    if (dist2(a.x, a.z, g.x, g.z) <= N.shotRange) { a.plan = [X.anim('aim', 2.2, 'Legt an', { fx: g.x, fz: g.z, game: g.id }), X.act('shoot', { game: g.id })]; return; }
    if ((st.n || 0) >= 4) { g.hold = null; a.plan = [X.wait(3, 'Das Wild ist entwischt')]; return; }
    a.plan = stalkPlan(a, g, (st.n || 0) + 1);
  };
  X.ACTIONS.shoot = (a, st) => {
    const g = getG(st.game);
    if (!g || g.state === 'dead') { a.plan = []; return; }
    const hit = dist2(a.x, a.z, g.x, g.z) <= N.shotRange * 1.25 && Math.random() >= N.miss;
    for (const o of S().game) if (o.state !== 'dead' && (o !== g || !hit) && dist2(o.x, o.z, a.x, a.z) < 38) flee(o, a.x, a.z);   // der Knall verscheucht das Rudel
    Bus.emit('nahrung:shot', a, g, hit);
    if (!hit) { g.hold = null; a.plan = [X.wait(2, 'Daneben! Das Wild ist auf und davon')]; return; }
    g.state = 'dead'; g.anim = 'dead'; g.t = N.carcass; Sim.addStat('hunted', 1);
    a.plan = fetchPlan(a, g);
  };
  X.ACTIONS.dress = (a, st) => {
    const g = getG(st.game);
    if (!g) { a.plan = []; return; }
    removeGame(g); a.carry = 'wildbret';
  };

  // Berufskleidung (wie beim Hirten): Knechte ziehen sich um, Vroni und Sepp bleiben, wie sie sind
  Bus.on('agent:job', (a, b) => {
    const look = b.type === 'fischer' ? 'fischer' : b.type === 'jagdhuette' ? 'jaeger' : null;
    if (look && a.base === 'knecht' && a.look !== look) { a.look = look; Bus.emit('agent:look', a); }
  });

  // ------------------------------- Zustand ---------------------------------
  const freshFish = () => SECTIONS.map(() => ({ n: N.fishMax, t: 0 }));
  Sim.hooks.newGame.push(st => {
    st.fish = freshFish(); st.game = []; st.nahrung = { breedT: N.gameBreed, chk: 1, kost: 0, seed: 0 };
    spawnGame(N.gameStart);
  });
  Sim.hooks.migrate.push(st => {
    if (!Array.isArray(st.fish)) st.fish = [];
    while (st.fish.length < SECTIONS.length) st.fish.push({ n: N.fishMax, t: 0 });
    st.fish.length = SECTIONS.length;
    if (!st.nahrung) st.nahrung = { breedT: N.gameBreed, chk: 1, kost: 0, seed: 0 };
    // Erstbesatz erst im nächsten Takt: beim Laden ist das Wegegitter noch nicht aufgebaut
    if (!Array.isArray(st.game)) { st.game = []; st.nahrung.seed = N.gameStart; }
    if (st.trader) for (const k of ['forelle', 'wildbret']) if (st.trader.prices[k] === undefined) st.trader.prices[k] = BALANCE.prices[k];
  });
  Sim.hooks.canPlace.push((type, x, z) => type === 'fischer' && waterDist(x, z) > N.waterNear ? 'Zu weit vom Bach – die Fischerhütte braucht Wasser' : null);
  Sim.hooks.update.push((dt, st) => {
    const n = st.nahrung;
    if (n.seed > 0) { const k = n.seed; n.seed = 0; spawnGame(k); }
    // Forellen wachsen nach – in leergefischten Abschnitten deutlich langsamer
    for (const f of st.fish) if (f.n < N.fishMax) { f.t += dt * (f.n >= 1 ? 1 : 0.5); if (f.t >= N.fishRegrow) { f.t = 0; f.n++; } }
    for (let i = st.game.length - 1; i >= 0; i--) stepGame(st.game[i], dt);
    // Nachwuchs: ab zwei Tieren vermehrt sich das Rudel, sonst wandert selten eines aus den Bergen zu
    const live = alive();
    if (live.length < N.gameMax) {
      n.breedT -= dt * (live.length >= 2 ? 1 : 0.5);
      if (n.breedT <= 0) {
        n.breedT = N.gameBreed;
        if (live.length >= 2 && Math.random() < 0.5) { const p = pick(live); spawnGame(1, { x: p.hx, z: p.hz, rad: 6, kind: p.kind }); }   // Kitz beim Rudel …
        else spawnGame(1);   // … oder Zuzug aus dem Bergwald irgendwo am Rand
      }
    }
    // verwaiste Vormerkungen lösen (Jäger entlassen, Hütte weg, Plan verworfen)
    n.chk -= dt;
    if (n.chk <= 0) {
      n.chk = 1;
      for (const g of st.game) if (g.hold) { const a = Sim.getA(g.hold); if (!a || !a.plan.some(s => s.game === g.id)) g.hold = null; }
    }
    // Abwechslungsreiche Kost hebt die Stimmung ein wenig
    const want = st.fed >= 0.5 ? N.kost * ((st.res.forelle >= 1 ? 1 : 0) + (st.res.wildbret >= 1 ? 1 : 0)) : 0;
    n.kost = lerp(n.kost, want, Math.min(1, dt * 0.2));
    if (n.kost > 0.01) { st.sat = Math.min(100, st.sat + n.kost); st.workSpeed = 0.7 + 0.5 * st.sat / 100; }
  });

  function reach(b) {
    if (b.type === 'fischer') {
      let sections = 0, fish = 0;
      SECTIONS.forEach((s, i) => { if (dist2(s.x, s.z, b.x, b.z) <= N.fishRange) { sections++; fish += S().fish[i].n; } });
      return { sections, fish, max: sections * N.fishMax };
    }
    return { game: alive().filter(g => dist2(g.x, g.z, b.x, b.z) <= N.huntRange).length };
  }
  return { game: alive, spawnGame, clearGame, fishStock, setFish, sections: () => SECTIONS, waterDist, reach, flood,
    hunters: () => workersOf('jagdhuette'), fishers: () => workersOf('fischer') };
})();
