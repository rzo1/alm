// ---------------------------------------------------------------------------
// GELÄNDE: prozedurale Höhenfunktion (Alm-Plateau, Tal, Felsgrate, Gletscher, Bach)
// Wird von Spiellogik (Platzierung, Wege) und Rendering gemeinsam genutzt.
//
// Die Karte ist wählbar: Terrain.configure({ size: 'klein' | 'mittel' | 'gross', seed }) baut Höhenraster, Spielfläche und
// Bachläufe neu auf und meldet das über Bus 'map:build' (Welt, Wegegitter, Module und Darstellung bauen sich darauf neu).
// „klein“ ist die ursprüngliche Karte (Tutorial, Kampagne, Titelbild) und bleibt unverändert bis aufs Bit.
// Alle Abfragen (h, inPlay, PLAY_R, HALF, streamX …) liefern stets die Werte der aktiven Karte – nichts davon zwischenspeichern,
// ohne auf 'map:build' zu hören.
//   Terrain.map          { size, seed, name } der aktiven Karte
//   Terrain.SIZES        Kartengrößen (Daten), Terrain.sizeOf(karte) normalisiert eine Angabe ('gross' | { size, seed } | nichts)
//   Terrain.PLAY_R/HALF  Spielradius / halbe Kantenlänge des Detailgitters; Terrain.playZ = Südgrenze der Spielfläche,
//                        Terrain.valleyZ = Tal-Eingang des Saumpfads
//   Terrain.streams      Bachläufe [{ id, name, x(z), y(z) }] – der Hauptbach ('bach') ist immer der erste;
//                        Terrain.streamNear(x, z) liefert den nächstgelegenen Lauf
//   Terrain.region(x, z) Landschaftsteil: 'west' | 'ost' | 'hoch' (Hochleger über der Geländestufe) | 'wald' (jenseits des Waldbachs)
//   Terrain.spots        Lichtungen/Almböden der Landschaftsteile { region: [[x, z, radius], …] }
// ---------------------------------------------------------------------------
const Terrain = (() => {
  // R = Spielradius; terrace = z der Geländestufe zum Hochleger (Norden); wald = Waldbach im Westen mit der Waldalm dahinter
  const SIZES = {
    klein: { name: 'Klein', R: 102, hint: 'Die vertraute Alm zwischen Bach und Kapellenhügel.' },
    mittel: { name: 'Mittel', R: 150, terrace: -88, hint: 'Mehr Wald und Weide, dazu der Hochleger über der Geländestufe im Norden – Platz für drei Almen.',
      spots: { ost: [[96, -8, 24]], hoch: [[-22, -121, 22]] } },
    gross: { name: 'Groß', R: 198, terrace: -114, wald: true, hint: 'Weites Almgebiet: Hochleger unter dem Hausberg, die Waldalm jenseits des Waldbachs und zwei Böden am Ostufer – Platz für fünf Almen.',
      spots: { ost: [[108, -22, 26], [118, 96, 24]], hoch: [[-28, -156, 26]], wald: [[-154, 6, 25]] } },
  };
  const DEFAULT_SEED = 4711, TER_H = 7, TER_W = 12;
  const KNOLL = { x: -40, z: -36 };         // Kapellenhügel

  const streamX = z => 47 + 13 * Math.sin(z * 0.033 + 0.6) + 5 * Math.sin(z * 0.081 + 2.1);
  const pathX = z => -5 + 9 * Math.sin(z * 0.028 + 1.0) + 3 * Math.sin(z * 0.07);
  const waldX = z => -114 + 10 * Math.sin(z * 0.027 + 2.0) + 4 * Math.sin(z * 0.075 + 0.5);

  // Aktive Karte (alle Maße hängen am Spielradius; bei „klein“ ergeben sich exakt die früheren festen Zahlen)
  let map, N, HALF, G, PLAY_R, PLAY_Z, grid, TER, WALD, streams;
  let E0, E1, TV0, TV1, TV2, TV3, FAR0, FAR1, HBZ, BED0, BEDR, WATR, PATH_Z;

  function raw(x, z) {
    const r = Math.hypot(x, z);
    const und = 0.3 + 0.7 * smooth(25, 95, r);
    let h = 40 - z * 0.045 + (N.fbm(x * 0.008 + 5, z * 0.008, 3) * 5 + N.fbm(x * 0.035, z * 0.035, 3) * 0.5) * und;
    // Kapellenhügel
    const kd = Math.hypot(x - KNOLL.x, z - KNOLL.z);
    h += 3.2 * (1 - smooth(5, 19, kd));
    // Geländestufe: der Hochleger im Norden liegt eine Stufe über der Heimalm
    if (TER !== null) h += TER_H * (1 - smooth(TER - TER_W, TER + TER_W, z));
    // Tal im Süden, Berge ringsum
    const tv = smooth(TV0, TV1, z) * (1 - smooth(TV2, TV3, z));
    const edge = smooth(E0, E1, r);
    const rid = N.ridged(x * 0.0031 + 11, z * 0.0031 + 3, 5);
    const big = 0.55 + 0.45 * N.fbm(x * 0.0011, z * 0.0011, 2);
    h += edge * (1 - tv) * (14 + rid * rid * 260 * big + smooth(FAR0, FAR1, r) * 70);
    h -= tv * (120 - N.fbm(x * 0.01, z * 0.01, 3) * 10);
    // Hausberg im Norden
    const hb = Math.exp(-((x + 30) * (x + 30) + (z + HBZ) * (z + HBZ)) / (2 * 150 * 150));
    h += hb * 210 * (0.55 + 0.6 * rid);
    // Bachbett
    if (r < BEDR) {
      const d = Math.abs(x - streamX(z));
      h -= (1 - smooth(0.6, 5.0, d)) * 1.5 * (1 - smooth(BED0, BEDR, r));
      if (WALD) h -= (1 - smooth(0.6, 5.0, Math.abs(x - waldX(z)))) * 1.5 * (1 - smooth(BED0, BEDR, r));
    }
    return h;
  }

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
  const isWater = (x, z) => (Math.abs(x - streamX(z)) < 2.4 && Math.hypot(x, z) < WATR) || (WALD && Math.abs(x - waldX(z)) < 2.4 && Math.hypot(x, z) < WATR);
  const onPath = (x, z) => z > 9 && z < PATH_Z && Math.abs(x - pathX(z)) < 1.7;
  const inPlay = (x, z) => Math.hypot(x, z) < PLAY_R && z < PLAY_Z;
  const waterY = z => h(streamX(z), z) + 0.55;
  function streamNear(x, z) {
    let best = streams[0], bd = Math.abs(x - best.x(z));
    for (let i = 1; i < streams.length; i++) { const d = Math.abs(x - streams[i].x(z)); if (d < bd) { bd = d; best = streams[i]; } }
    return best;
  }
  function region(x, z) {
    if (WALD && x < waldX(z)) return 'wald';
    const s = streamX(z);
    if (x > s) return 'ost';
    if (!(x < s)) return null;
    return TER !== null && z < TER - TER_W ? 'hoch' : 'west';
  }

  // Karte auswählen: 'gross' | { size, seed } | nichts (= klein)
  function sizeOf(o) {
    const size = typeof o === 'string' ? o : o && o.size, seed = o && typeof o === 'object' && Number.isFinite(o.seed) ? o.seed : DEFAULT_SEED;
    return { size: SIZES[size] ? size : 'klein', seed };
  }
  function build(m) {
    const c = SIZES[m.size], D = c.R - 102;
    map = { size: m.size, seed: m.seed, name: c.name };
    N = makeNoise(m.seed);
    PLAY_R = c.R; HALF = 128 + D; G = HALF * 2 + 1; PLAY_Z = 108 + D; PATH_Z = 240 + D;
    E0 = 92 + D; E1 = 240 + D; TV0 = 104 + D; TV1 = 235 + D; TV2 = 430 + D; TV3 = 640 + D; FAR0 = 240 + D; FAR1 = 800 + D; HBZ = 430 + D;
    BED0 = 210 + D; BEDR = 270 + D; WATR = 262 + D;
    TER = c.terrace === undefined ? null : c.terrace; WALD = !!c.wald;
    streams = [{ id: 'bach', name: 'Bergbach', x: streamX, y: waterY }];
    if (WALD) streams.push({ id: 'wald', name: 'Waldbach', x: waldX, y: z => h(waldX(z), z) + 0.55 });
    grid = new Float32Array(G * G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) grid[j * G + i] = raw(i - HALF, j - HALF);
  }
  // Baut die Karte neu auf, wenn sie sich von der aktiven unterscheidet. Liefert true, wenn neu gebaut wurde.
  function configure(o) {
    const m = sizeOf(o);
    if (map && m.size === map.size && m.seed === map.seed) return false;
    build(m);
    Bus.emit('map:build', map);
    return true;
  }
  build(sizeOf(null));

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
  return { h, raw, slope, streamX, pathX, isWater, onPath, inPlay, waterY, raycast, KNOLL, configure, sizeOf, SIZES, streamNear, region,
    get HALF() { return HALF; }, get PLAY_R() { return PLAY_R; }, get noise() { return N; }, get map() { return map; },
    get playZ() { return PLAY_Z; }, get valleyZ() { return PLAY_R + 26; }, get streams() { return streams; },
    get terrace() { return TER; }, get spots() { return SIZES[map.size].spots || {}; } };
})();
