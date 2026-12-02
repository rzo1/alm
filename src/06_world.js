// ---------------------------------------------------------------------------
// WELT: statische Kartenmerkmale (Bäume, Felsen, Holundersträucher) – deterministisch je Karte.
// World.rebuild() streut neu (läuft von selbst bei Bus 'map:build'); die Felder trees/rocks/bushes bleiben dieselben
// Arrays und werden nur neu gefüllt. Auf der Karte „klein“ entsteht exakt die ursprüngliche Welt.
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

  function rebuild() {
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
  return { trees, rocks, bushes, BUSH_C, BUSH_SPOTS, rebuild, get playTreeCount() { return playTreeCount; } };
})();
