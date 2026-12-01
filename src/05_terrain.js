// ---------------------------------------------------------------------------
// GELÄNDE: prozedurale Höhenfunktion (Alm-Plateau, Tal, Felsgrate, Gletscher, Bach)
// Wird von Spiellogik (Platzierung, Wege) und Rendering gemeinsam genutzt.
// ---------------------------------------------------------------------------
const Terrain = (() => {
  const N = makeNoise(4711);
  const HALF = 128, G = HALF * 2 + 1;      // Detailgitter der Spielfläche (1 m Auflösung)
  const PLAY_R = 102;                       // bebaubarer / begehbarer Radius
  const KNOLL = { x: -40, z: -36 };         // Kapellenhügel

  const streamX = z => 47 + 13 * Math.sin(z * 0.033 + 0.6) + 5 * Math.sin(z * 0.081 + 2.1);
  const pathX = z => -5 + 9 * Math.sin(z * 0.028 + 1.0) + 3 * Math.sin(z * 0.07);

  function raw(x, z) {
    const r = Math.hypot(x, z);
    const und = 0.3 + 0.7 * smooth(25, 95, r);
    let h = 40 - z * 0.045 + (N.fbm(x * 0.008 + 5, z * 0.008, 3) * 5 + N.fbm(x * 0.035, z * 0.035, 3) * 0.5) * und;
    // Kapellenhügel
    const kd = Math.hypot(x - KNOLL.x, z - KNOLL.z);
    h += 3.2 * (1 - smooth(5, 19, kd));
    // Tal im Süden, Berge ringsum
    const tv = smooth(104, 235, z) * (1 - smooth(430, 640, z));
    const edge = smooth(92, 240, r);
    const rid = N.ridged(x * 0.0031 + 11, z * 0.0031 + 3, 5);
    const big = 0.55 + 0.45 * N.fbm(x * 0.0011, z * 0.0011, 2);
    h += edge * (1 - tv) * (14 + rid * rid * 260 * big + smooth(240, 800, r) * 70);
    h -= tv * (120 - N.fbm(x * 0.01, z * 0.01, 3) * 10);
    // Hausberg im Norden
    const hb = Math.exp(-((x + 30) * (x + 30) + (z + 430) * (z + 430)) / (2 * 150 * 150));
    h += hb * 210 * (0.55 + 0.6 * rid);
    // Bachbett
    if (r < 270) {
      const d = Math.abs(x - streamX(z));
      h -= (1 - smooth(0.6, 5.0, d)) * 1.5 * (1 - smooth(210, 270, r));
    }
    return h;
  }

  const grid = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) grid[j * G + i] = raw(i - HALF, j - HALF);

  function h(x, z) {
    const fx = x + HALF, fz = z + HALF;
    if (fx < 0 || fz < 0 || fx >= G - 1 || fz >= G - 1) return raw(x, z);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * G + i;
    return lerp(lerp(grid[o], grid[o + 1], u), lerp(grid[o + G], grid[o + G + 1], u), v);
  }
  function slope(x, z) {
    const e = 1.2;
    return Math.hypot(h(x + e, z) - h(x - e, z), h(x, z + e) - h(x, z - e)) / (2 * e);
  }
  const isWater = (x, z) => Math.abs(x - streamX(z)) < 2.4 && Math.hypot(x, z) < 262;
  const onPath = (x, z) => z > 9 && z < 240 && Math.abs(x - pathX(z)) < 1.7;
  const inPlay = (x, z) => Math.hypot(x, z) < PLAY_R && z < 108;
  const waterY = z => h(streamX(z), z) + 0.55;

  // Strahl gegen Höhenfeld (für Maus-Picking)
  function raycast(ox, oy, oz, dx, dy, dz, maxT = 900) {
    let t = 0, step = 1.5, prevT = 0;
    while (t < maxT) {
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      if (y < h(x, z)) {
        let a = prevT, b = t;
        for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (oy + dy * m < h(ox + dx * m, oz + dz * m)) b = m; else a = m; }
        return { x: ox + dx * b, y: oy + dy * b, z: oz + dz * b, t: b };
      }
      prevT = t; t += step; step = Math.min(step * 1.04, 12);
    }
    return null;
  }
  return { h, raw, slope, streamX, pathX, isWater, onPath, inPlay, waterY, raycast, HALF, PLAY_R, KNOLL, noise: N };
})();
