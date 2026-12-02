// ---------------------------------------------------------------------------
// WELT: statische Kartenmerkmale (Bäume, Felsen, Holundersträucher) – deterministisch je Karte.
// World.rebuild() streut neu (läuft von selbst bei Bus 'map:build'); die Felder trees/rocks/bushes bleiben dieselben
// Arrays und werden nur neu gefüllt. Auf der Karte „klein“ entsteht exakt die ursprüngliche Welt.
// Baumarten (t.type): 0 = Fichte, 1 = Lärche, im Hochgebirge 2 = Zirbe und 3 = Latsche (niedrig, gibt wenig Holz – World.TREES).
// Im Hochgebirge (Terrain.map.land) steht über der Baumgrenze nur lichtes Krummholz; dafür liegt viel Blockwerk (rocks).
// ---------------------------------------------------------------------------
const World = (() => {
  const trees = [];   // {x,z,s,type,rot,play}
  const rocks = [];   // {x,z,s,rot}
  const bushes = [];  // {x,z,s}
  const BUSH_C = { x: 29, z: 30 };
  // Holunderplätze je Karte: [x, z, Anzahl] – der erste ist immer der am Bach bei der Heimalm
  const BUSH_SPOTS = {
    klein: [[BUSH_C.x, BUSH_C.z, 9]],
    mittel: [[BUSH_C.x, BUSH_C.z, 9], [22, -58, 7], [80, 54, 7]],
    gross: [[BUSH_C.x, BUSH_C.z, 9], [22, -58, 7], [80, 54, 7], [-90, 62, 7], [74, -150, 6], [-142, -48, 6]],
  };
  let playTreeCount = 0;
  // Baumarten: Name und Holzertrag (Anteil von BALANCE.boardsPerTree, mindestens ein Brett)
  const TREES = [{ name: 'Fichte', wood: 1 }, { name: 'Lärche', wood: 1 }, { name: 'Zirbe', wood: 1 }, { name: 'Latsche', wood: 0.34 }];

  // Am Eiskogel liegen keine Kulissenblöcke: nicht auf dem Horn (sie wären größer als das Kreuz) und nicht auf dem Gipfelanstieg
  function amGipfel(x, z) {
    if (Terrain.inPlay(x, z)) return false;   // auf der Spielfläche bleibt alles, wie es war
    const G = Terrain.summit; if (dist2(x, z, G.x, G.z) < 105) return true;
    const r = Terrain.routes.gipfel, p = r.pts; if (z > p[r.n0][1] + 14) return false;
    for (let i = r.n0; i < p.length - 1; i++) { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], t = clamp(((x - p[i][0]) * dx + (z - p[i][1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(x - p[i][0] - dx * t, z - p[i][1] - dz * t) < 11) return true; }
    return false;
  }
  // Hochgebirge: karge Hochalm – Zirben und Latschen in kleinen Gruppen, Blockwerk und Geröll, Bergwald nur unten im Tal
  function rebuildHG() {
    const map = Terrain.map, R = Terrain.PLAY_R, H = Terrain.HALF, D = R - 102, G = Terrain.glacier, TL = Terrain.treeline;
    const rnd = mulberry32(31337 + (map.seed - 4711)), N = Terrain.noise;
    trees.length = 0; rocks.length = 0; bushes.length = 0;
    const clear = [[-8, -3, 26], [Terrain.KNOLL.x, Terrain.KNOLL.z, 13], [BUSH_C.x, BUSH_C.z, 13], [-27, 17, 9]];
    for (const k in Terrain.spots) for (const s of Terrain.spots[k]) clear.push([s[0], s[1], s[2] * 0.8]);
    for (const l of Terrain.lakes) clear.push([l.x, l.z, l.r + 3]);
    const free = (x, z, m) => {
      if (Terrain.isWater(x, z) || Math.abs(x - Terrain.streamX(z)) < 4.5 + m || (z > 4 && Math.abs(x - Terrain.pathX(z)) < 4.5 + m) || Terrain.onRoute(x, z, 5 + m)) return false;
      for (const c of clear) if (dist2(x, z, c[0], c[1]) < c[2]) return false;
      return true;
    };
    // Krummholz auf der Spielfläche: nur wo das Rauschen Gruppen zulässt, nach Norden und zum Eis hin nichts mehr
    const L = 124 + D;
    for (let gz = -L; gz <= L; gz += 3.3) for (let gx = -L; gx <= L; gx += 3.3) {
      const x = gx + (rnd() - 0.5) * 2.8, z = gz + (rnd() - 0.5) * 2.8, r = Math.hypot(x, z), keep = rnd(), kind = rnd(), sc = rnd(), rot = rnd();
      const f = N.fbm(x * 0.021 + 40, z * 0.021 + 7, 3);
      // unten am Saumpfad (Talseite) reicht der Bergwald noch herauf
      const low = smooth(R - 70, R - 8, z) * (Math.abs(x) < 34 ? 0.3 : 1);
      const thr = lerp(0.3, -0.2, low) + smooth(G.zS + 40, G.zS, z) * 0.5;
      if (f < thr || keep < 0.45 || z < G.zS - 4 || !Terrain.inPlay(x, z) && r > R + 16) continue;
      if (!free(x, z, 0) || Terrain.slope(x, z) > 0.7 || Terrain.ice(x, z) > 0 || Terrain.scree(x, z) > 0.6) continue;
      const type = low > 0.5 && kind < 0.6 ? (kind < 0.3 ? 0 : 1) : kind < 0.42 ? 2 : 3;
      trees.push({ x, z, s: type === 3 ? 0.8 + sc * 0.5 : 0.7 + sc * 0.5, type, rot: rot * TAU, play: Terrain.inPlay(x, z) });
    }
    // ein paar Wetterzirben bei der Hochalm
    [[-19, 24], [17, -24], [25, 9], [-30, -9]].forEach(p => trees.push({ x: p[0], z: p[1], s: 1.0 + rnd() * 0.3, type: 2, rot: rnd() * TAU, play: true }));
    playTreeCount = trees.length;
    // Bergwald (Kulisse): nur unterhalb der Baumgrenze, also an den Talflanken
    for (let i = 0; i < 5200; i++) {
      const a = rnd() * TAU, r = H + Math.pow(rnd(), 0.8) * 470, x = Math.cos(a) * r, z = Math.sin(a) * r * 1.25 + 60;
      if (Math.abs(x) < H && Math.abs(z) < H) continue;
      const h = Terrain.raw(x, z);
      if (h > TL + N.n2(x * 0.02, z * 0.02) * 30) continue;
      const sl = Math.hypot(Terrain.raw(x + 3, z) - h, Terrain.raw(x, z + 3) - h) / 3;
      if (sl > 1.15 || N.fbm(x * 0.006, z * 0.006, 2) < -0.28) continue;
      if (Math.abs(x - Terrain.streamX(z)) < 5 && r < 262 + D) continue;
      trees.push({ x, z, s: 1.0 + rnd() * 0.9, type: rnd() < 0.3 ? 1 : 0, rot: rnd() * TAU, play: false });
    }
    // Blockwerk und Geröll: viel mehr Felsen als auf der Alm, dicht unter den Wänden und auf den Moränen, kaum auf dem Eis
    const nRocks = Math.round(2100 * (0.5 + 0.5 * R / 102));
    for (let i = 0; i < nRocks; i++) {
      const a = rnd() * TAU, r = 22 + Math.pow(rnd(), 0.75) * (380 + D), x = Math.cos(a) * r, z = Math.sin(a) * r, sz = rnd(), rot = rnd(), tilt = rnd(), keep = rnd();
      const inner = r < 110 + D;
      if (inner) {
        const ice = Terrain.ice(x, z);
        if (!free(x, z, -2) || ice > 0.5 && keep < 0.93 || amGipfel(x, z)) continue;
        const scree = Terrain.scree(x, z) + smooth(0.25, 0.6, Terrain.slope(x, z)) * 0.5 + (ice > 0 ? 0.4 : 0);
        if (scree < 0.3 && keep < 0.8) continue;
        rocks.push({ x, z, s: 0.35 + sz * sz * (scree > 0.6 ? 2.4 : 1.1), rot: rot * TAU, tilt: tilt * 0.6 });
      } else if (!amGipfel(x, z)) rocks.push({ x, z, s: 1.2 + sz * 4.5, rot: rot * TAU, tilt: tilt * 0.6 });
    }
    // Bachsteine (erst unterhalb des Gletschertors)
    for (let z = G.zG + 1; z < 200 + D; z += 2.6) if (rnd() < 0.8)
      rocks.push({ x: Terrain.streamX(z) + (rnd() - 0.5) * 6, z: z + rnd() * 2, s: 0.25 + rnd() * 0.55, rot: rnd() * TAU, tilt: rnd() });
    // ein einziger Holunderplatz im Windschatten am Bach – mehr wächst hier oben nicht
    let tries = 0;
    while (bushes.length < 5 && tries++ < 400) {
      const a = rnd() * TAU, r = 2 + rnd() * 10, x = BUSH_C.x + Math.cos(a) * r, z = BUSH_C.z + Math.sin(a) * r * 1.2;
      if (Math.abs(x - Terrain.streamX(z)) < 6 || bushes.some(b => dist2(b.x, b.z, x, z) < 5) || Terrain.slope(x, z) > 0.5) continue;
      bushes.push({ x, z, s: 0.8 + rnd() * 0.3, rot: rnd() * TAU });
    }
  }

  // Bergalm: unten Almwiese und Bergwald wie auf der Alm, dichter Bannwald an der Geländestufe (auch auf der Rampe des Steigs – dort wird
  // die Schneise geschlagen), über der Stufe Zirben und Latschen, am Gletscher nichts mehr
  function rebuildBA() {
    const map = Terrain.map, R = Terrain.PLAY_R, H = Terrain.HALF, D = R - 102, G = Terrain.glacier, TL = Terrain.treeline, XW = Terrain.xLimit, PZ = Terrain.playZ, TER = Terrain.terrace;
    const rnd = mulberry32(51773 + (map.seed - 4711)), N = Terrain.noise, spots = BUSH_SPOTS.mittel;
    trees.length = 0; rocks.length = 0; bushes.length = 0;
    const clear = [[-8, -3, 24], [Terrain.KNOLL.x, Terrain.KNOLL.z, 13], [BUSH_C.x, BUSH_C.z, 15], [-27, 17, 9]];
    for (let i = 1; i < spots.length; i++) clear.push([spots[i][0], spots[i][1], 12]);
    for (const l of Terrain.lakes) clear.push([l.x, l.z, l.r + 3]);
    const meadows = []; for (const k in Terrain.spots) for (const s of Terrain.spots[k]) meadows.push(s);
    const free = (x, z, m) => {
      if (Terrain.isWater(x, z) || Math.abs(x - Terrain.streamX(z)) < 4.5 + m || (z > 4 && Math.abs(x - Terrain.pathX(z)) < 4.5 + m)) return false;
      for (const c of clear) if (dist2(x, z, c[0], c[1]) < c[2]) return false;
      return true;
    };
    for (let gz = -(R + 4); gz <= PZ + 14; gz += 3.3) for (let gx = -(XW + 6); gx <= XW + 6; gx += 3.3) {
      const x = gx + (rnd() - 0.5) * 2.8, z = gz + (rnd() - 0.5) * 2.8, r = Math.hypot(x, z), keep = rnd(), kind = rnd(), sc = rnd(), rot = rnd();
      if (z < G.zG + 4 || r > R + 10) continue;
      const f = N.fbm(x * 0.016 + 40, z * 0.016 + 7, 3), high = smooth(TER - 12, TER - 22, z);
      // Alm: Wiese in der Mitte, Wald zum Rand; Bannwald: dicht; Hochleger: lichte Gruppen
      let thr = lerp(0.42, 0.03, smooth(34, 100, r));
      thr = lerp(thr, -0.5, Math.max(smooth(XW - 60, XW - 6, Math.abs(x)), smooth(PZ - 46, PZ + 4, z)));
      if (Terrain.region(x, z) === 'ost' && x - Terrain.streamX(z) < 46) thr = Math.min(thr, -0.5);
      thr = lerp(thr, -0.62, smooth(-56, -66, z));                       // Bannwald
      thr = lerp(thr, 0.1 + smooth(G.zG + 22, G.zG + 4, z) * 0.6, high);     // Hochleger
      for (const c of meadows) thr += 0.75 * (1 - smooth(c[2] * 0.6, c[2] * 1.2, dist2(x, z, c[0], c[1])));
      if (z > 20 && z < PZ - 7 && Math.abs(x) < 34) thr += 0.5;
      if (f < thr || keep < (high > 0.5 ? 0.4 : 0.12)) continue;
      if (!free(x, z, 0) || Terrain.slope(x, z) > 0.85 || (high > 0.5 && (Terrain.scree(x, z) > 0.6 || Terrain.onRoute(x, z, 5)))) continue;
      const type = high > 0.5 ? (kind < 0.45 ? 2 : 3) : kind < 0.3 ? 1 : 0;
      trees.push({ x, z, s: type === 3 ? 0.8 + sc * 0.5 : 0.75 + sc * 0.65, type, rot: rot * TAU, play: Terrain.inPlay(x, z) });
    }
    [[-19, 24], [17, -24], [-30, -9], [25, 9], [-14, -26], [3, 33], [-46, 14], [40, -30]].forEach(p => trees.push({ x: p[0], z: p[1], s: 1.1 + rnd() * 0.4, type: 1, rot: rnd() * TAU, play: true }));
    playTreeCount = trees.length;
    for (let i = 0; i < 5200; i++) {
      const a = rnd() * TAU, r = H * 0.7 + Math.pow(rnd(), 0.8) * 520, x = Math.cos(a) * r, z = Math.sin(a) * r * 1.25 + 60;
      if (Math.abs(x) < XW + 6 && z > -(R + 4) && z < PZ + 14) continue;
      const h = Terrain.raw(x, z);
      if (h > TL + N.n2(x * 0.02, z * 0.02) * 30) continue;
      const sl = Math.hypot(Terrain.raw(x + 3, z) - h, Terrain.raw(x, z + 3) - h) / 3;
      if (sl > 1.15 || N.fbm(x * 0.006, z * 0.006, 2) < -0.28) continue;
      if (Math.abs(x - Terrain.streamX(z)) < 5 && r < 262 + D) continue;
      trees.push({ x, z, s: 1.0 + rnd() * 0.9, type: rnd() < 0.22 ? 1 : 0, rot: rnd() * TAU, play: false });
    }
    // Felsen: unten wie auf der Alm, über der Stufe Blockwerk und Geröll
    const nRocks = 2600;
    for (let i = 0; i < nRocks; i++) {
      const a = rnd() * TAU, r = 30 + Math.pow(rnd(), 0.7) * (380 + D), x = Math.cos(a) * r, z = Math.sin(a) * r, sz = rnd(), rot = rnd(), tilt = rnd(), keep = rnd();
      const inner = Math.abs(x) < XW + 6 && z > -(R + 4) && z < PZ + 14;
      if (amGipfel(x, z)) continue;
      if (!inner) { rocks.push({ x, z, s: 1.2 + sz * 4.5, rot: rot * TAU, tilt: tilt * 0.6 }); continue; }
      if (!free(x, z, -2) || Terrain.onRoute(x, z, 4)) continue;
      const ice = Terrain.ice(x, z), up = z < TER - 14, scree = up ? Terrain.scree(x, z) + smooth(0.25, 0.6, Terrain.slope(x, z)) * 0.5 + (ice > 0 ? 0.4 : 0) : 0;
      if (ice > 0.5 && keep < 0.93) continue;
      if (up ? scree < 0.3 && keep < 0.7 : keep < 0.6) continue;
      rocks.push({ x, z, s: 0.35 + sz * sz * (scree > 0.6 ? 2.4 : 1.0), rot: rot * TAU, tilt: tilt * 0.6 });
    }
    for (let z = G.zG + 1; z < 200 + D; z += 2.6) if (rnd() < 0.8)
      rocks.push({ x: Terrain.streamX(z) + (rnd() - 0.5) * 6, z: z + rnd() * 2, s: 0.25 + rnd() * 0.55, rot: rnd() * TAU, tilt: rnd() });
    for (const sp of spots) {
      let tries = 0; const want = bushes.length + sp[2];
      while (bushes.length < want && tries++ < 400) {
        const a = rnd() * TAU, r = 2 + rnd() * 11, x = sp[0] + Math.cos(a) * r, z = sp[1] + Math.sin(a) * r * 1.2;
        if (Math.abs(x - Terrain.streamX(z)) < 6 || bushes.some(b => dist2(b.x, b.z, x, z) < 5) || !Terrain.inPlay(x, z) || Terrain.slope(x, z) > 0.5) continue;
        bushes.push({ x, z, s: 0.9 + rnd() * 0.4, rot: rnd() * TAU });
      }
    }
  }

  function rebuild() {
    if (Terrain.map.land === 'hochgebirge') return rebuildHG();
    if (Terrain.map.land === 'bergalm') return rebuildBA();
    const map = Terrain.map, small = map.size === 'klein', R = Terrain.PLAY_R, H = Terrain.HALF, D = R - 102;
    const rnd = mulberry32(20261 + (map.seed - 4711)), N = Terrain.noise, streams = Terrain.streams;
    const spots = BUSH_SPOTS[map.size] || BUSH_SPOTS.klein;
    trees.length = 0; rocks.length = 0; bushes.length = 0;
    const clearings = [[-8, -3, 24], [Terrain.KNOLL.x, Terrain.KNOLL.z, 13], [BUSH_C.x, BUSH_C.z, 15], [-27, 17, 9]];
    for (let i = 1; i < spots.length; i++) clearings.push([spots[i][0], spots[i][1], 12]);
    // Almböden der weiteren Standorte: lichte Wiesen im Wald (weicher Rand)
    const meadows = []; for (const k in Terrain.spots) for (const s of Terrain.spots[k]) meadows.push(s);

    function okSpot(x, z, margin) {
      if (Math.abs(x - Terrain.streamX(z)) < 4.5 + margin) return false;
      for (let i = 1; i < streams.length; i++) if (Math.abs(x - streams[i].x(z)) < 4.5 + margin) return false;
      if (z > 4 && Math.abs(x - Terrain.pathX(z)) < 4.5 + margin) return false;
      for (const c of clearings) if (dist2(x, z, c[0], c[1]) < c[2]) return false;
      return true;
    }
    // Waldgrenze des Rauschens: klein = Almwiese in der Mitte, nach außen immer dichter. Größere Karten: Wald und Wiesen im
    // Wechsel, dichter Saum am Rand, dichter Forst jenseits des Waldbachs, lichte Almböden an den Standorten.
    function forestThr(x, z, r) {
      if (small) return lerp(0.42, -0.5, smooth(34, 104, r)) + (z > 20 && z < 95 && Math.abs(x) < 34 ? 0.5 : 0);
      let thr = lerp(0.42, 0.03, smooth(34, 100, r));
      thr = lerp(thr, -0.5, smooth(R - 50, R + 2, r));
      // Wald, der etwas bedeutet: dichter Forst jenseits des Waldbachs, ein Uferwald am Ostufer (wie auf „klein“) und der Bannwald an
      // der Geländestufe zum Hochleger – wer dort eine Alm gründen will, schlägt zuerst eine Schneise oder geht langsam durchs Holz.
      const reg = Terrain.region(x, z), ter = Terrain.terrace;
      if (reg === 'wald') thr = Math.min(thr, -0.4);
      else if (reg === 'ost' && x - Terrain.streamX(z) < 46) thr = Math.min(thr, -0.5);
      if (ter !== null && reg !== 'ost' && Math.abs(z - ter) < 15) thr = Math.min(thr, -0.5);
      for (const c of meadows) thr += 0.75 * (1 - smooth(c[2] * 0.6, c[2] * 1.2, dist2(x, z, c[0], c[1])));
      if (z > 20 && z < R - 7 && Math.abs(x) < 34) thr += 0.5;
      return thr;
    }
    // Wald auf der Spielfläche (fällbar)
    const L = 124 + D;
    for (let gz = -L; gz <= L; gz += 3.3) for (let gx = -L; gx <= L; gx += 3.3) {
      const x = gx + (rnd() - 0.5) * 2.8, z = gz + (rnd() - 0.5) * 2.8, r = Math.hypot(x, z);
      const f = N.fbm(x * 0.016 + 40, z * 0.016 + 7, 3);
      const thr = forestThr(x, z, r);
      const keep = rnd();
      if (f < thr || keep < 0.12) continue;
      if (!okSpot(x, z, 0) || Terrain.slope(x, z) > 0.85) continue;
      trees.push({ x, z, s: 0.75 + rnd() * 0.65, type: rnd() < 0.3 ? 1 : 0, rot: rnd() * TAU, play: Terrain.inPlay(x, z) });
    }
    // ein paar frei stehende Lärchen auf der Almwiese
    [[-19, 24], [17, -24], [-30, -9], [25, 9], [-14, -26], [3, 33], [-46, 14], [40, -30]].forEach(p =>
      trees.push({ x: p[0], z: p[1], s: 1.1 + rnd() * 0.4, type: 1, rot: rnd() * TAU, play: true }));
    playTreeCount = trees.length;
    // Bergwald außerhalb (nur Kulisse)
    const far = 5200;
    for (let i = 0; i < far; i++) {
      const a = rnd() * TAU, r = H + Math.pow(rnd(), 0.8) * 470, x = Math.cos(a) * r, z = Math.sin(a) * r * 1.25 + 60;
      if (Math.abs(x) < H && Math.abs(z) < H) continue;
      const h = Terrain.raw(x, z);
      if (h > 150 + N.n2(x * 0.02, z * 0.02) * 30) continue;
      const sl = Math.hypot(Terrain.raw(x + 3, z) - h, Terrain.raw(x, z + 3) - h) / 3;
      if (sl > 1.15 || N.fbm(x * 0.006, z * 0.006, 2) < -0.28) continue;
      if (Math.abs(x - Terrain.streamX(z)) < 5 && r < 262 + D) continue;
      if (streams.length > 1 && Math.abs(x - streams[1].x(z)) < 5 && r < 262 + D) continue;
      trees.push({ x, z, s: 1.0 + rnd() * 0.9, type: rnd() < 0.22 ? 1 : 0, rot: rnd() * TAU, play: false });
    }
    // Felsen
    const nRocks = small ? 900 : Math.round(900 * (0.5 + 0.5 * R / 102));
    for (let i = 0; i < nRocks; i++) {
      const a = rnd() * TAU, r = 30 + Math.pow(rnd(), 0.7) * (380 + D), x = Math.cos(a) * r, z = Math.sin(a) * r;
      const inner = r < 110 + D;
      if (inner && (!okSpot(x, z, -2) || rnd() < 0.55)) continue;
      rocks.push({ x, z, s: inner ? 0.4 + rnd() * 1.0 : 1.2 + rnd() * 4.5, rot: rnd() * TAU, tilt: rnd() * 0.6 });
    }
    // Bachsteine
    for (const st of streams) for (let z = -120 - D; z < 200 + D; z += 2.6) if (rnd() < 0.8)
      rocks.push({ x: st.x(z) + (rnd() - 0.5) * 6, z: z + rnd() * 2, s: 0.25 + rnd() * 0.55, rot: rnd() * TAU, tilt: rnd() });
    // Holundersträucher: am Bach bei der Heimalm, auf größeren Karten weitere Plätze
    for (const sp of spots) {
      let tries = 0; const want = bushes.length + sp[2];
      while (bushes.length < want && tries++ < 400) {
        const a = rnd() * TAU, r = 2 + rnd() * 11, x = sp[0] + Math.cos(a) * r, z = sp[1] + Math.sin(a) * r * 1.2;
        if (Math.abs(x - Terrain.streamNear(x, z).x(z)) < 6) continue;
        if (bushes.some(b => dist2(b.x, b.z, x, z) < 5)) continue;
        if (!small && (!Terrain.inPlay(x, z) || Math.hypot(x, z) > R - 6 || Terrain.slope(x, z) > 0.5)) continue;
        bushes.push({ x, z, s: 0.9 + rnd() * 0.4, rot: rnd() * TAU });
      }
    }
  }
  rebuild();
  Bus.on('map:build', rebuild);
  return { trees, rocks, bushes, BUSH_C, BUSH_SPOTS, TREES, rebuild, get playTreeCount() { return playTreeCount; } };
})();
