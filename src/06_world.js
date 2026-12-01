// ---------------------------------------------------------------------------
// WELT: statische Kartenmerkmale (Bäume, Felsen, Holundersträucher) – deterministisch
// ---------------------------------------------------------------------------
const World = (() => {
  const rnd = mulberry32(20261), N = Terrain.noise;
  const trees = [];   // {x,z,s,type,rot,play}
  const rocks = [];   // {x,z,s,rot}
  const bushes = [];  // {x,z,s}
  const BUSH_C = { x: 29, z: 30 };
  const clearings = [[-8, -3, 24], [Terrain.KNOLL.x, Terrain.KNOLL.z, 13], [BUSH_C.x, BUSH_C.z, 15], [-27, 17, 9]];

  function okSpot(x, z, margin) {
    if (Math.abs(x - Terrain.streamX(z)) < 4.5 + margin) return false;
    if (z > 4 && Math.abs(x - Terrain.pathX(z)) < 4.5 + margin) return false;
    for (const c of clearings) if (dist2(x, z, c[0], c[1]) < c[2]) return false;
    return true;
  }
  // Wald auf der Spielfläche (fällbar)
  for (let gz = -124; gz <= 124; gz += 3.3) for (let gx = -124; gx <= 124; gx += 3.3) {
    const x = gx + (rnd() - 0.5) * 2.8, z = gz + (rnd() - 0.5) * 2.8, r = Math.hypot(x, z);
    const f = N.fbm(x * 0.016 + 40, z * 0.016 + 7, 3);
    const thr = lerp(0.42, -0.5, smooth(34, 104, r)) + (z > 20 && z < 95 && Math.abs(x) < 34 ? 0.5 : 0);
    const keep = rnd();
    if (f < thr || keep < 0.12) continue;
    if (!okSpot(x, z, 0) || Terrain.slope(x, z) > 0.85) continue;
    trees.push({ x, z, s: 0.75 + rnd() * 0.65, type: rnd() < 0.3 ? 1 : 0, rot: rnd() * TAU, play: Terrain.inPlay(x, z) });
  }
  // ein paar frei stehende Lärchen auf der Almwiese
  [[-19, 24], [17, -24], [-30, -9], [25, 9], [-14, -26], [3, 33], [-46, 14], [40, -30]].forEach(p =>
    trees.push({ x: p[0], z: p[1], s: 1.1 + rnd() * 0.4, type: 1, rot: rnd() * TAU, play: true }));
  const playTreeCount = trees.length;
  // Bergwald außerhalb (nur Kulisse)
  for (let i = 0; i < 5200; i++) {
    const a = rnd() * TAU, r = 128 + Math.pow(rnd(), 0.8) * 470, x = Math.cos(a) * r, z = Math.sin(a) * r * 1.25 + 60;
    if (Math.abs(x) < 128 && Math.abs(z) < 128) continue;
    const h = Terrain.raw(x, z);
    if (h > 150 + N.n2(x * 0.02, z * 0.02) * 30) continue;
    const sl = Math.hypot(Terrain.raw(x + 3, z) - h, Terrain.raw(x, z + 3) - h) / 3;
    if (sl > 1.15 || N.fbm(x * 0.006, z * 0.006, 2) < -0.28) continue;
    if (Math.abs(x - Terrain.streamX(z)) < 5 && r < 262) continue;
    trees.push({ x, z, s: 1.0 + rnd() * 0.9, type: rnd() < 0.22 ? 1 : 0, rot: rnd() * TAU, play: false });
  }
  // Felsen
  for (let i = 0; i < 900; i++) {
    const a = rnd() * TAU, r = 30 + Math.pow(rnd(), 0.7) * 380, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const inner = r < 110;
    if (inner && (!okSpot(x, z, -2) || rnd() < 0.55)) continue;
    rocks.push({ x, z, s: inner ? 0.4 + rnd() * 1.0 : 1.2 + rnd() * 4.5, rot: rnd() * TAU, tilt: rnd() * 0.6 });
  }
  // Bachsteine
  for (let z = -120; z < 200; z += 2.6) if (rnd() < 0.8)
    rocks.push({ x: Terrain.streamX(z) + (rnd() - 0.5) * 6, z: z + rnd() * 2, s: 0.25 + rnd() * 0.55, rot: rnd() * TAU, tilt: rnd() });
  // Holundersträucher am Bach
  let tries = 0;
  while (bushes.length < 9 && tries++ < 400) {
    const a = rnd() * TAU, r = 2 + rnd() * 11, x = BUSH_C.x + Math.cos(a) * r, z = BUSH_C.z + Math.sin(a) * r * 1.2;
    if (Math.abs(x - Terrain.streamX(z)) < 6) continue;
    if (bushes.some(b => dist2(b.x, b.z, x, z) < 5)) continue;
    bushes.push({ x, z, s: 0.9 + rnd() * 0.4, rot: rnd() * TAU });
  }
  return { trees, rocks, bushes, playTreeCount, BUSH_C };
})();
