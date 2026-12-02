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
//
// Landschaftsart: Terrain.configure({ size, seed, land: 'alm' | 'hochgebirge' }) – 'alm' (Vorgabe) ist die bisherige Landschaft.
// „Hochgebirge“ (Größen mittel und groß; klein wird zu mittel) ist eine karge Hochalm über der Baumgrenze: Felsriegel zerteilen den
// Almboden, im Norden fließt ein Gletscher mit Spaltenzonen vom Joch herab (Gletschertor = Quelle des Gletscherbachs), ein Bergsee liegt
// am Hochleger, Steinschlagrinnen und Lawinenstriche sind Daten der Karte. Die folgenden Abfragen gibt es auf JEDER Landschaft – auf der
// Alm liefern sie Leerwerte, niemand muss nach der Landschaftsart fragen:
//   Terrain.map.land     'alm' | 'hochgebirge';  Terrain.LANDS = Daten der Landschaftsarten (name, hint, sizes)
//   Terrain.ice(x, z)    Gletschereis 0…1 an dieser Stelle (Alm: 0);  Terrain.scree(x, z) = Geröllfeld 0…1 (kein Baugrund; Alm: 0)
//   Terrain.pass         { x, z, name } – Übergang am Kartenrand, oder null
//   Terrain.route(name)  Wegpunkte [[x, z], …]: 'pass' = markierter Steig vom Rand der Hochalm über den Gletscher zum Joch ([] ohne Pass),
//                        'gipfel' = Gipfelanstieg (Hochgebirge/Bergalm: der ganze Passsteig bis ans Joch, von dort in Kehren hinüber auf den
//                        Eiskogel; Alm: vom Nordrand in Kehren auf den Vorgipfel – die Punkte jenseits der Spielfläche liegen außerhalb des
//                        Wegegitters). Der Anstieg ist eine Steigsuche über das Höhenfeld: nirgends steiler als 1,12 entlang des Wegs.
//   Terrain.routes       { name: { pts, segs: [{ id, name, gefahr: 'geroell'|'spalten'|'lawine'|'steinschlag'|'fels', a, b }] } } – Abschnitte
//                        (a…b = Punktindizes; Abschnitte des Gipfelanstiegs zusätzlich steil = größte Steigung, klettern = Felsabschnitt, nur
//                        als Klettersteig gangbar); routes.gipfel.n0 = Index, an dem der Anstieg den Passsteig verlässt;
//                        Terrain.onRoute(x, z, breite = 3.5) = auf dem markierten Passsteig?
//   Terrain.summit       { x, z, y, name } – Gipfel (Ziel der Route 'gipfel'): im Hochgebirge und auf der Bergalm der Eiskogel, ein eigenständiger
//                        Berg rund 140–180 m nordwestlich des Jochs, der höchste Punkt im Umkreis von gut 300 m (die Kulisse ringsum ist dafür
//                        gestaucht); auf der Alm ein Vorgipfel des Hausbergs knapp außerhalb der Spielfläche (dort ragt der Hausberg dahinter höher auf)
//   Terrain.view         { ax, az, bx, bz, r } – Streifen vom Einstieg des Gipfelanstiegs (Joch bzw. Nordrand) zum Gipfel, in dem die Kamera die
//                        Spielfläche verlassen darf (36_gfx.js)
//   Terrain.crevasses    Spaltenzonen [{ x, z, r, len, rot }] (Alm: [])
//   Terrain.lakes        Bergseen [{ x, z, r, y, name }];  Terrain.chutes / Terrain.slides = Steinschlagrinnen / Lawinenstriche
//                        [{ id, name, x, z (Auslauf), dx, dz (Fallrichtung), len, w }];  Terrain.ways = Almwege [[ax, az, bx, bz], …]
//   Terrain.treeline     Höhe der Baumgrenze (darüber wächst kein Wald);  Terrain.glacier = { zG, zP, cx(z), w(z) } | null
//
// „Bergalm“ (land: 'bergalm', eine Größe: groß) verbindet beides in Stockwerken von Süd nach Nord: Tal mit Saumpfad – die vertraute Alm –
// Bannwald mit Geländestufe (nur an der Rampe des Steigs begehbar; der Bach stürzt als Wasserfall herab) – Hochleger an der Baumgrenze
// mit Bergsee – Kar und Gletscher – Joch und Gipfel. Die Spielfläche ist höher als breit (|x| < Terrain.xLimit, der Tal-Eingang liegt nah).
//   Terrain.floor(x, z)  Stockwerk: 'tal' | 'alm' | 'bannwald' | 'hochleger' | 'gletscher' | 'joch' (andere Landschaften: 'alm' bzw. 'gletscher' auf Eis)
//   Terrain.floors       [{ id, name, x, z }] – Stockwerke der Karte mit einem Blickpunkt (für Sprungleiste und Anzeige); Alm/Hochgebirge: []
//   Terrain.highZ        z, nördlich dessen das Hochgebirgswetter gilt (Wettersturz nur oben), oder null = überall
//   Terrain.region       liefert hier 'west' | 'ost' (Alm samt Bannwald), 'hoch' (Hochleger über der Stufe, beide Ufer), 'kar' (Gletscher, Joch)
// ---------------------------------------------------------------------------
const Terrain = (() => {
  // R = Spielradius; terrace = z der Geländestufe zum Hochleger (Norden); wald = Waldbach im Westen mit der Waldalm dahinter
  const SIZES = {
    klein: { name: 'Klein', R: 102, hint: 'Die vertraute Alm zwischen Bach und Kapellenhügel.' },
    mittel: { name: 'Mittel', R: 150, terrace: -88, hint: 'Mehr Wald und Weide, dazu der Hochleger über der Geländestufe im Norden – Platz für drei Almen.',
      spots: { ost: [[96, -8, 24]], hoch: [[-22, -121, 22]] } },
    gross: { name: 'Groß', R: 198, terrace: -114, wald: true, hint: 'Weites Almgebiet: Hochleger unter dem Hausberg, die Waldalm jenseits des Waldbachs und zwei Böden am Ostufer – Platz für fünf Almen.',
      spots: { ost: [[108, -22, 26], [118, 96, 24]], hoch: [[-28, -156, 26]], wald: [[-154, 6, 15]] } },
  };
  // Landschaftsarten: sizes = erlaubte Größen (die erste ist der Ersatz für nicht erlaubte)
  const LANDS = {
    alm: { name: 'Alm', hint: 'Sanfte Almwiesen zwischen Bergwald und Bach.', treeline: 150 },
    hochgebirge: { name: 'Hochgebirge', sizes: ['mittel', 'gross'], treeline: 30,
      hint: 'Karge Hochalm über der Baumgrenze: kaum Holz, lange Heizzeit, Gletscher mit Spalten, Steinschlag und Wetterstürze – und ein Joch am Kartenrand.' },
    // Bergalm: R = Spielradius (Nordhälfte), south = wie weit die Spielfläche nach Süden reicht (als R einer Alm-Karte), xw = halbe Breite,
    // snow = Schneegrenze je Jahreszeit (Höhe): im Herbst liegt oben schon Schnee, unten ist es noch grün
    bergalm: { name: 'Bergalm', sizes: ['gross'], treeline: 68, R: 246, south: 150, xw: 176, snow: { fruehling: 104, sommer: 150, herbst: 98, winter: 20 },
      sizeHint: 'Vom Tal zum Gipfel: unten die Alm, darüber Bannwald und Geländestufe, Hochleger, Gletscher und Joch.',
      hint: 'Alm und Hochgebirge in Stockwerken: Der Weg hinauf will erschlossen sein – Schneise durch den Bannwald, Steig über die Stufe, Hochleger, Gletscher, Joch und Gipfel.' },
  };
  LANDS.alm.sizes = ['klein', 'mittel', 'gross'];
  const DEFAULT_SEED = 4711, TER_H = 7, TER_W = 12;
  const KNOLL = { x: -40, z: -36 };         // Kapellenhügel

  const streamX = z => 47 + 13 * Math.sin(z * 0.033 + 0.6) + 5 * Math.sin(z * 0.081 + 2.1);
  const pathX = z => -5 + 9 * Math.sin(z * 0.028 + 1.0) + 3 * Math.sin(z * 0.07);
  const waldX = z => -114 + 10 * Math.sin(z * 0.027 + 2.0) + 4 * Math.sin(z * 0.075 + 0.5);

  // Aktive Karte (alle Maße hängen am Spielradius; bei „klein“ ergeben sich exakt die früheren festen Zahlen)
  let map, N, HALF, G, PLAY_R, PLAY_Z, grid, TER, WALD, streams;
  let E0, E1, TV0, TV1, TV2, TV3, FAR0, FAR1, HBZ, BED0, BEDR, WATR, PATH_Z;
  let HG = null, routeCache = {};   // HG = Kenngrößen des Hochgebirges (null auf der Alm)
  const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

  // ------------------------------ Hochgebirge ------------------------------
  // Der Gletscher fließt vom Joch (zP, Nordrand) zur Zunge (zG) herab; seine Mittellinie mündet ins Gletschertor am Bach.
  const hgT = z => (HG.zG - z) / (HG.zG - HG.zP);
  const hgCx = z => { if (z >= HG.zG) return streamX(z); const t = Math.min(1, hgT(z)); return lerp(HG.x0, HG.PX, t) + 7 * HG.s * Math.sin(t * Math.PI); };
  const hgW = z => z >= HG.zG ? 0 : HG.W * Math.sqrt(Math.min(1, (HG.zG - z) / (34 * HG.s))) * (1 - 0.32 * Math.min(1, hgT(z)));
  const steigX = z => hgCx(z) - (10 * HG.s + 0.15 * hgW(z));
  function iceHG(x, z) {
    if (z >= HG.zG) return 0;
    const w = hgW(z); return (1 - smooth(w - 7, w, Math.abs(x - hgCx(z)))) * smooth(0, 9, HG.zG - z) * smooth(HG.zP - 80, HG.zP - 40, z);
  }
  // 0…1: Wo dürfen Felsriegel stehen? (frei bleiben Heimalm, Kapellenhügel, Stadel, Standorte, Wege, Bach und See)
  function hgOpen(x, z) {
    let k = smooth(30, 44, dist2(x, z, -8, -3)) * smooth(11, 19, dist2(x, z, KNOLL.x, KNOLL.z)) * smooth(7, 13, dist2(x, z, -27, 17));
    if (k <= 0) return 0;
    k *= smooth(5, 10, Math.abs(x - streamX(z))); if (z > 0) k *= smooth(5, 10, Math.abs(x - pathX(z)));
    if (z < HG.zS + 8) k *= smooth(5, 10, Math.abs(x - steigX(z)));
    for (const w of HG.ways) k *= smooth(4, 9, segDist(x, z, w[0], w[1], w[2], w[3]));
    for (const id in HG.spots) for (const c of HG.spots[id]) k *= smooth(c[2] * 0.8, c[2] * 1.25, dist2(x, z, c[0], c[1]));
    return k * smooth(HG.lake.r + 4, HG.lake.r + 16, dist2(x, z, HG.lake.x, HG.lake.z));
  }
  // Spaltenrisse 0…1 (Tiefe der Gräben in den Spaltenzonen)
  function crackHG(x, z) {
    let k = 0;
    for (const c of HG.crev) {
      const ddx = x - c.x, ddz = z - c.z, d = Math.hypot(ddx, ddz); if (d >= c.r) continue;
      const cs = Math.cos(c.rot), sn = Math.sin(c.rot), u = ddx * cs + ddz * sn, v = -ddx * sn + ddz * cs + N.n2(u * 0.16 + c.x, c.z) * 1.6;
      const f = Math.abs(v / 4.6 - Math.round(v / 4.6)) * 4.6;
      k = Math.max(k, (1 - smooth(0.35, 1.5, f)) * (1 - smooth(c.r * 0.6, c.r, d)));
    }
    return k ? k * iceHG(x, z) : 0;
  }
  // Geröllfelder 0…1: kein Baugrund, kaum Bewuchs (sichtbar als Schutt und Blockwerk)
  const screeHG = (x, z) => Math.hypot(x, z) > PLAY_R + 20 ? 0 : smooth(0.02, 0.16, N.fbm(x * 0.03 + 9, z * 0.03 + 2, 2)) * hgOpen(x, z) * (1 - smooth(0, 0.4, iceHG(x, z)));
  function rawHG(x, z) {
    const g = HG, r = Math.hypot(x, z);
    const und = 0.3 + 0.7 * smooth(25, 95, r);
    let h = 40 - z * 0.045 + (N.fbm(x * 0.008 + 5, z * 0.008, 3) * 5 + N.fbm(x * 0.035, z * 0.035, 3) * 0.5) * und;
    h += 3.2 * (1 - smooth(5, 19, Math.hypot(x - KNOLL.x, z - KNOLL.z)));
    h += g.stepH * (1 - smooth(TER - TER_W, TER + TER_W, z));   // Stufe zum Hochleger und zum Gletschervorfeld
    // Felsriegel und Blockwerk zerteilen den Almboden
    if (r < E0 + 24) {
      const k = hgOpen(x, z) * (1 - smooth(E0 - 6, E0 + 22, r));
      if (k > 0.01) h += k * smooth(0.4, 0.58, N.ridged(x * 0.021 + 31, z * 0.021 + 7, 3)) * (4.2 + 2.5 * N.fbm(x * 0.07, z * 0.07, 2));
    }
    // Tal im Süden, Hochgebirge ringsum (höher und schroffer als um die Alm)
    const tv = smooth(TV0, TV1, z) * (1 - smooth(TV2, TV3, z));
    const edge = smooth(E0, E1, r);
    const rid = N.ridged(x * 0.0031 + 11, z * 0.0031 + 3, 5);
    const big = 0.55 + 0.45 * N.fbm(x * 0.0011, z * 0.0011, 2);
    h += edge * (1 - tv) * (20 + rid * rid * 310 * big + smooth(FAR0, FAR1, r) * 90);
    h -= tv * (120 - N.fbm(x * 0.01, z * 0.01, 3) * 10);
    const hb = Math.exp(-((x + 30) * (x + 30) + (z + HBZ) * (z + HBZ)) / (2 * 150 * 150));
    h += hb * 230 * (0.55 + 0.6 * rid);
    // Gletscher: Eisstrom im Trog zwischen Felswänden, Seitenmoränen, jenseits des Jochs geht es wieder hinab
    if (z < g.zG + 4) {
      const cx = hgCx(z), w = hgW(z), dx = Math.abs(x - cx), dn = smooth(0, 10 * g.s, g.zG - z);
      const surf = g.HT + g.rise * (g.zG - Math.max(z, g.zP)) - (z < g.zP ? 0.5 * (g.zP - z) : 0) + 2.4 * Math.max(0, 1 - dx * dx / (w * w + 1)) + N.fbm(x * 0.03 + 3, z * 0.03, 2) * 1.6;
      h = lerp(h, surf, (1 - smooth(w - 3, w + 9, dx)) * dn);
      const wall = smooth(w + 10, w + 48, dx) * (1 - smooth(g.zG - 48 * g.s, g.zG - 20 * g.s, z));
      h += wall * (50 + 45 * rid);
      h += 2.2 * Math.exp(-Math.pow((dx - (w + 5)) / 3.5, 2)) * dn * (1 - wall);
      // Spalten: echte Gräben im Eis (quer zur Fließrichtung, im Wegegitter gesperrt)
      h -= 3.4 * crackHG(x, z);
      // Jochkopf: ein Felskopf über dem Westufer des Gletschers (hier stand früher das Gipfelkreuz; der Eiskogel selbst folgt in massiv())
      const sd = Math.hypot(x - g.kopf.x, z - g.kopf.z);
      if (sd < 34) { const m = (1 - smooth(12, 32, sd)) * smooth(w + 6, w + 24, dx); h = lerp(h, g.kopf.base + N.fbm(x * 0.09, z * 0.09, 2) * 5, m); h += 34 * Math.exp(-sd * sd / 300) * smooth(w + 6, w + 24, dx); }
    }
    h = massiv(h, x, z, r);
    // Bergsee: ebenes Ufer, steil abfallendes Becken
    { const L = g.lake, d = dist2(x, z, L.x, L.z); if (d < L.r + 16) { h = lerp(h, L.y + 0.6, 1 - smooth(L.r + 2, L.r + 16, d)); h -= 3.2 * (1 - smooth(L.r - 1.5, L.r + 1.5, d)); } }
    // Bachbett: der Gletscherbach entspringt am Gletschertor
    if (r < BEDR && z > g.zG - 3) h -= (1 - smooth(0.6, 5.0, Math.abs(x - streamX(z)))) * 1.5 * (1 - smooth(BED0, BEDR, r)) * smooth(g.zG - 3, g.zG + 6, z);
    return h;
  }
  // Eiskogel: ein eigenständiger Berg nordwestlich über dem Joch – deutlich abgerückt (rund 140 m), der höchste Punkt seiner weiten Umgebung.
  // Zwei Eingriffe, beide nur AUSSERHALB der Spielfläche (innerhalb bleibt das Gelände bis aufs Bit, was es war):
  //  1. Die Kulisse ringsum wird gestaucht: Was im Umkreis R2 über „cap“ aufragt, behält nur einen Bruchteil seiner Höhe (weiter draußen
  //     steigt die Grenze wieder an) – so überragt nichts in der Nähe den Gipfel.
  //  2. Das Horn selbst: steile Flanken, drei Grate; der Ostgrat läuft flach zur Hochfläche über dem Joch aus – über ihn führt der Anstieg.
  const gipfelDaten = (x, z, dy) => { const g = HG, y = g.HT + g.rise * (g.zG - g.zP) + dy; return { x, z, y, cap: y - 92, R2: 330, R3: 560 }; };
  function massiv(h, x, z, r) {
    const M = HG.sum, ddx = x - M.x, ddz = z - M.z, d = Math.hypot(ddx, ddz);
    if (d > M.R3 || (r < PLAY_R + 3 && (!HG.xw || Math.abs(x) < HG.xw + 3))) return h;   // Spielfläche (Bergalm: nur der Streifen |x| < xw) samt Rand
    const k = Math.max(smooth(PLAY_R + 3, PLAY_R + 24, r), HG.xw ? smooth(HG.xw + 3, HG.xw + 24, Math.abs(x)) : 0);
    const C = M.cap + Math.max(0, d - M.R2) * 1.1;
    if (h > C) { const e = h - C; h = lerp(h, C + (e < 150 ? e * 0.2 : 30 + (e - 150) * 0.05), k); }   // gestaucht: ein Fünftel, ganz Hohes noch stärker
    if (d > 150) return h;
    const a = Math.atan2(ddz, ddx);
    let rd = 0; for (const q of GRATE) { let da = Math.abs(a - q[0]); if (da > Math.PI) da = TAU - da; rd = Math.max(rd, q[1] * Math.exp(-da * da / (q[2] * q[2]))); }
    const P = M.y - (1.9 - rd) * (Math.sqrt(d * d + 36) - 6) - (N.fbm(x * 0.06 + 3, z * 0.06, 2) * 5 + 5) * smooth(5, 30, d);
    if (P <= h - 6) return h;
    const t = clamp(0.5 + (P - h) / 12, 0, 1);   // weicher Übergang am Wandfuß
    return lerp(h, lerp(h, P, t) + 6 * t * (1 - t), k);
  }
  const GRATE = [[0.16, 1.3, 0.3], [-2.2, 0.95, 0.28], [2.1, 0.85, 0.28]];   // Grate des Horns: [Richtung (Bogenmaß, 0 = Osten), Abflachung, Breite]
  // -------------------------------- Bergalm --------------------------------
  // Stockwerke von Süd nach Nord; benutzt die Gletscherfunktionen des Hochgebirges (HG trägt dieselben Kenngrößen, dazu ba = true)
  const screeBA = (x, z) => {
    const g = HG; if (z > g.stepZ - 22 || Math.abs(x) > g.xw + 10) return 0;
    let k = smooth(5, 10, Math.abs(x - streamX(z))) * smooth(g.lake.r + 4, g.lake.r + 16, dist2(x, z, g.lake.x, g.lake.z)) * (onRoute(x, z, 8) ? 0 : 1) * smooth(g.stepZ - 22, g.stepZ - 34, z);
    for (const w of g.ways) k *= smooth(4, 9, segDist(x, z, w[0], w[1], w[2], w[3]));
    for (const c of g.spots.hoch) k *= smooth(c[2] * 0.9, c[2] * 1.3, dist2(x, z, c[0], c[1]));
    return k <= 0 ? 0 : k * smooth(0.04, 0.18, N.fbm(x * 0.03 + 9, z * 0.03 + 2, 2)) * (1 - smooth(0, 0.4, iceHG(x, z)));
  };
  function rawBA(x, z) {
    const g = HG, r = Math.hypot(x, z), ax = Math.abs(x);
    const und = 0.3 + 0.7 * smooth(25, 95, r);
    let h = 40 - z * 0.045 + (N.fbm(x * 0.008 + 5, z * 0.008, 3) * 5 + N.fbm(x * 0.035, z * 0.035, 3) * 0.5) * und;
    h += 3.2 * (1 - smooth(5, 19, Math.hypot(x - KNOLL.x, z - KNOLL.z)));
    // Geländestufe: eine Wand quer durchs Tal – nur an der Rampe des Steigs flach genug zum Gehen
    const sw = lerp(46, 13, smooth(4, 15, Math.abs(x - g.rampX)));
    h += g.stepH * (1 - smooth(g.stepZ - sw, g.stepZ + sw, z));
    // Tal im Süden, Berge ringsum und an den Flanken (die Karte ist ein Hochtal)
    const tv = smooth(TV0, TV1, z) * (1 - smooth(TV2, TV3, z));
    const edge = Math.max(smooth(E0, E1, r), smooth(g.xw - 22, g.xw + 150, ax));
    const rid = N.ridged(x * 0.0031 + 11, z * 0.0031 + 3, 5);
    const big = 0.55 + 0.45 * N.fbm(x * 0.0011, z * 0.0011, 2);
    h += edge * (1 - tv) * (16 + rid * rid * 290 * big + smooth(FAR0, FAR1, r) * 80);
    h -= tv * (120 - N.fbm(x * 0.01, z * 0.01, 3) * 10);
    const hb = Math.exp(-((x + 30) * (x + 30) + (z + HBZ) * (z + HBZ)) / (2 * 150 * 150));
    h += hb * 230 * (0.55 + 0.6 * rid);
    // Kar und Gletscher (wie im Hochgebirge)
    if (z < g.zG + 4) {
      const cx = hgCx(z), w = hgW(z), dx = Math.abs(x - cx), dn = smooth(0, 10, g.zG - z);
      const surf = g.HT + g.rise * (g.zG - Math.max(z, g.zP)) - (z < g.zP ? 0.5 * (g.zP - z) : 0) + 2.4 * Math.max(0, 1 - dx * dx / (w * w + 1)) + N.fbm(x * 0.03 + 3, z * 0.03, 2) * 1.6;
      h = lerp(h, surf, (1 - smooth(w - 3, w + 9, dx)) * dn);
      const wall = smooth(w + 10, w + 48, dx) * (1 - smooth(g.zG - 44, g.zG - 18, z));
      h += wall * (50 + 45 * rid);
      h += 2.2 * Math.exp(-Math.pow((dx - (w + 5)) / 3.5, 2)) * dn * (1 - wall);
      h -= 3.4 * crackHG(x, z);
      const sd = Math.hypot(x - g.kopf.x, z - g.kopf.z);
      if (sd < 34) { const m = (1 - smooth(12, 32, sd)) * smooth(w + 6, w + 24, dx); h = lerp(h, g.kopf.base + N.fbm(x * 0.09, z * 0.09, 2) * 5, m); h += 34 * Math.exp(-sd * sd / 300) * smooth(w + 6, w + 24, dx); }
    }
    h = massiv(h, x, z, r);
    { const L = g.lake, d = dist2(x, z, L.x, L.z); if (d < L.r + 16) { h = lerp(h, L.y + 0.6, 1 - smooth(L.r + 2, L.r + 16, d)); h -= 3.2 * (1 - smooth(L.r - 1.5, L.r + 1.5, d)); } }
    if (r < BEDR && z > g.zG - 3) h -= (1 - smooth(0.6, 5.0, Math.abs(x - streamX(z)))) * 1.5 * (1 - smooth(BED0, BEDR, r)) * smooth(g.zG - 3, g.zG + 6, z);
    return h;
  }
  function buildBA(c, seed) {
    const R = c.R, rnd = mulberry32(seed * 7 + 199);
    const g = HG = { ba: true, s: 1, zG: -160, zP: -(R - 9), PX: 14, W: 40, rise: 0.27, stepH: 24, stepZ: -92, rampX: -12, xw: c.xw, vz: c.south + 26, highZ: -112, crev: [], ways: [] };
    g.zS = g.zG + 22; g.x0 = streamX(g.zG); g.HT = 40 - g.zG * 0.045 + g.stepH + 1;
    g.kopf = { x: g.PX - 66, z: g.zP + 15 }; g.kopf.base = g.HT + g.rise * (g.zG - g.kopf.z) + 46;
    g.sum = gipfelDaten(-150, g.zP - 13, 180);
    g.lake = { x: -98, z: -134, r: 11, name: 'Bergsee' }; g.lake.y = 40 - g.lake.z * 0.045 + g.stepH - 0.6;
    g.spots = { ost: [[96, -8, 24]], hoch: [[-50, -138, 22]] };
    // unterer Steig: vom Rand der Alm durch den Bannwald, über die Rampe der Stufe, über den Hochleger zum Gletschervorfeld
    g.low = [[g.rampX, -58], [g.rampX, -68], [g.rampX, -78], [g.rampX, -88], [g.rampX, -98], [g.rampX, -108], [g.rampX, -116], [0, -124], [14, -131], [+steigX(g.zS).toFixed(1), g.zS]];
    g.ways = [[-6, -14, g.rampX, -58], [g.rampX, -116, -34, -130]];
    const L = g.zG - g.zP;
    for (const [t, side] of [[0.2, 1], [0.34, 1], [0.47, 1], [0.47, -1], [0.6, 1], [0.72, 1], [0.72, -1], [0.86, 1]]) {
      const z = g.zG - t * L + (rnd() - 0.5) * 5, cx = hgCx(z), w = hgW(z), sx = steigX(z); let r = 9 + rnd() * 5, x;
      if (side > 0) { x = Math.max(cx + w * (0.3 + rnd() * 0.3), sx + r + 6); r = Math.min(r, (cx + w - 2 - x) * 1.5); }
      else { r = Math.min(r * 0.75, (sx - (cx - w)) / 2 - 3); x = sx - r - 6; }
      if (r < 5) continue;
      g.crev.push({ x: +x.toFixed(1), z: +z.toFixed(1), r: +r.toFixed(1), len: +(r * 1.7).toFixed(1), rot: +((rnd() - 0.5) * 0.5).toFixed(2) });
    }
    const pts = g.low.slice(), n0 = pts.length - 1; for (let z = g.zS - 6; z > g.zP + 3; z -= 6) pts.push([+steigX(z).toFixed(1), z]);
    pts.push([+steigX(g.zP).toFixed(1), g.zP]);
    const n = pts.length - 1 - n0, at = f => n0 + Math.round(f * n);
    g.pass = { x: pts[pts.length - 1][0], z: g.zP, name: 'Schafjoch' };
    g.route = { pts, segs: [
      { id: 'bannwald', name: 'Bannwald', gefahr: 'wald', a: 0, b: 2 },
      { id: 'stufe', name: 'Geländestufe', gefahr: 'stufe', a: 2, b: 6 },
      { id: 'hochleger', name: 'Hochleger', gefahr: 'geroell', a: 6, b: n0 },
      { id: 'vorfeld', name: 'Gletschervorfeld', gefahr: 'geroell', a: n0, b: at(0.26) },
      { id: 'zunge', name: 'Gletscherzunge', gefahr: 'spalten', a: at(0.26), b: at(0.45) },
      { id: 'bruch', name: 'Spaltenbruch', gefahr: 'spalten', a: at(0.45), b: at(0.64) },
      { id: 'firn', name: 'Firnfeld unterm Lahner', gefahr: 'lawine', a: at(0.64), b: at(0.82) },
      { id: 'joch', name: 'Jochsteig', gefahr: 'steinschlag', a: at(0.82), b: pts.length - 1 }] };
    const mid = id => { const s = g.route.segs.find(q => q.id === id); return pts[Math.round((s.a + s.b) / 2)]; }, pf = mid('firn'), pj = mid('joch'), hs = g.spots.hoch[0];
    g.chutes = [{ id: 'jochrinne', name: 'Jochrinne', x: pj[0], z: pj[1], dx: 1, dz: 0.15, len: 46, w: 7 },
      { id: 'wandrinne', name: 'Wandrinne', x: -70, z: g.stepZ + 20, dx: 0, dz: 1, len: 30, w: 7 }];
    g.slides = [{ id: 'lahner', name: 'Westlahner', x: pf[0], z: pf[1], dx: 1, dz: 0.1, len: 60, w: 13 },
      { id: 'karlahn', name: 'Karlahn', x: hs[0] - 30, z: hs[1] - 16, dx: 0.5, dz: 0.85, len: 44, w: 12 }];
    for (const q of g.chutes.concat(g.slides)) { const l = Math.hypot(q.dx, q.dz); q.dx = +(q.dx / l).toFixed(3); q.dz = +(q.dz / l).toFixed(3); }
    g.floors = [{ id: 'tal', name: 'Tal', x: pathX(c.south - 14), z: c.south - 14 }, { id: 'alm', name: 'Alm', x: -4, z: 2 }, { id: 'bannwald', name: 'Bannwald', x: g.rampX, z: g.stepZ + 10 },
      { id: 'hochleger', name: 'Hochleger', x: hs[0] + 14, z: hs[1] + 6 }, { id: 'gletscher', name: 'Gletscher', x: +hgCx((g.zG + g.zP) / 2).toFixed(0), z: (g.zG + g.zP) / 2 }, { id: 'joch', name: 'Joch und Gipfel', x: -22, z: g.zP + 12 }];
  }
  const floorOf = (x, z) => {
    const g = HG; if (!g) return 'alm';
    if (!g.ba) return iceHG(x, z) > 0.3 ? 'gletscher' : 'alm';
    return z > PLAY_Z - 34 ? 'tal' : z > -62 ? 'alm' : z > g.stepZ - 16 ? 'bannwald' : z > g.zG + 8 ? 'hochleger' : z > g.zP + 16 ? 'gletscher' : 'joch';
  };
  // Kenngrößen, Spaltenzonen, Steig, Rinnen und Lahner des Hochgebirges (deterministisch aus Größe und Seed)
  function buildHG(c, seed) {
    const R = c.R, s = R / 150, rnd = mulberry32(seed * 7 + 99);
    const g = HG = { s, zG: Math.round(-66 * s), zP: -(R - 9), PX: 14 * s, W: 40 * s, rise: 0.27, stepH: 5, crev: [], ways: [] };
    g.zS = g.zG + 22; g.x0 = streamX(g.zG); g.HT = 40 - g.zG * 0.045 + g.stepH + 1;
    g.kopf = { x: Math.round(g.PX - 66 * s), z: Math.round(g.zP + 15 * s) }; g.kopf.base = g.HT + g.rise * (g.zG - g.kopf.z) + 46;
    g.sum = gipfelDaten(Math.round(g.PX - 150 * s), Math.round(g.zP - 6 * s), 172);
    g.lake = { x: Math.round(-88 * s), z: Math.round(-70 * s), r: Math.round(11 * Math.sqrt(s)), name: 'Bergsee' }; g.lake.y = 40 - g.lake.z * 0.045 + g.stepH - 0.6;
    g.spots = { hoch: [[Math.round(-60 * s), Math.round(-76 * s), 20]], ost: [[Math.round(74 * s), Math.round(-44 * s), 20]] };
    g.ways = [[-6, -14, +steigX(g.zS).toFixed(1), g.zS], [-22, -18, g.spots.hoch[0][0] + 8, g.spots.hoch[0][1] + 10]];
    // Spaltenzonen: östlich des Steigs (der westlich der Mitte verläuft) und zwei kleine am Westrand – nie näher als r + 5 am Steig
    const L = g.zG - g.zP;
    for (const [t, side] of [[0.2, 1], [0.34, 1], [0.47, 1], [0.47, -1], [0.6, 1], [0.72, 1], [0.72, -1], [0.86, 1]]) {
      const z = g.zG - t * L + (rnd() - 0.5) * 5, cx = hgCx(z), w = hgW(z), sx = steigX(z); let r = (9 + rnd() * 5) * Math.sqrt(s), x;
      if (side > 0) { x = Math.max(cx + w * (0.3 + rnd() * 0.3), sx + r + 6); r = Math.min(r, (cx + w - 2 - x) * 1.5); }
      else { r = Math.min(r * 0.75, (sx - (cx - w)) / 2 - 3); x = sx - r - 6; }
      if (r < 5) continue;
      g.crev.push({ x: +x.toFixed(1), z: +z.toFixed(1), r: +r.toFixed(1), len: +(r * 1.7).toFixed(1), rot: +((rnd() - 0.5) * 0.5).toFixed(2) });
    }
    // Der markierte Steig: vom Rand der Hochalm (zS) übers Vorfeld und den Gletscher zum Joch
    const pts = []; for (let z = g.zS; z > g.zP + 3; z -= 6) pts.push([+steigX(z).toFixed(1), z]);
    pts.push([+steigX(g.zP).toFixed(1), g.zP]);
    const n = pts.length - 1, at = f => Math.round(f * n);
    g.pass = { x: pts[n][0], z: g.zP, name: 'Schafjoch' };
    g.route = { pts, segs: [
      { id: 'vorfeld', name: 'Gletschervorfeld', gefahr: 'geroell', a: 0, b: at(0.26) },
      { id: 'zunge', name: 'Gletscherzunge', gefahr: 'spalten', a: at(0.26), b: at(0.45) },
      { id: 'bruch', name: 'Spaltenbruch', gefahr: 'spalten', a: at(0.45), b: at(0.64) },
      { id: 'firn', name: 'Firnfeld unterm Lahner', gefahr: 'lawine', a: at(0.64), b: at(0.82) },
      { id: 'joch', name: 'Jochsteig', gefahr: 'steinschlag', a: at(0.82), b: n }] };
    // Steinschlagrinnen und Lawinenstriche: Auslauf (x, z), Fallrichtung (dx, dz), Länge und Breite
    const mid = i => pts[Math.round((g.route.segs[i].a + g.route.segs[i].b) / 2)], hs = g.spots.hoch[0], os = g.spots.ost[0];
    const pf = mid(3), pj = mid(4);
    g.chutes = [{ id: 'jochrinne', name: 'Jochrinne', x: pj[0], z: pj[1], dx: 1, dz: 0.15, len: 46, w: 7 },
      { id: 'seerinne', name: 'Seerinne', x: hs[0] - 6, z: hs[1] - 17, dx: 0.25, dz: 1, len: 40, w: 7 }];
    g.slides = [{ id: 'lahner', name: 'Westlahner', x: pf[0], z: pf[1], dx: 1, dz: 0.1, len: 60, w: 13 },
      { id: 'ostlahn', name: 'Ostlahn', x: os[0] + 4, z: os[1] - 19, dx: -0.2, dz: 1, len: 48, w: 12 }];
    for (const q of g.chutes.concat(g.slides)) { const l = Math.hypot(q.dx, q.dz); q.dx = +(q.dx / l).toFixed(3); q.dz = +(q.dz / l).toFixed(3); }
  }
  // Gipfel und Gipfelanstieg (erst bei Bedarf gesucht – die Alm-Karten bleiben davon unberührt)
  // Der Gipfel ist der markanteste Kopf am Nordrand der Karte, den die Kamera noch von oben erreicht (die großen Gipfel der Kulisse
  // liegen weit über jedem Blickwinkel): gesucht wird knapp außerhalb der Spielfläche die Kuppe, die ihre Umgebung am weitesten
  // überragt, 50–125 m über der Alm. Im Hochgebirge westlich über dem Joch, auf der Alm ein Vorgipfel des Hausbergs.
  function findSummit() {
    if (routeCache.summit) return routeCache.summit;
    const R = PLAY_R, h0 = 41; let best = null, bs = -1e9, bh = 0;
    if (HG) return routeCache.summit = { x: HG.sum.x, z: HG.sum.z, y: raw(HG.sum.x, HG.sum.z), name: 'Eiskogel' };   // der eigens geformte Berg (massiv)
    for (let z = -(R + 76); z <= -R * 0.3; z += 4) for (let x = -(R + 76); x <= R + 76; x += 4) {
      const r = Math.hypot(x, z); if (r < R + 6 || r > R + 38) continue;
      const h = raw(x, z); if (h < h0 + 30 || h > h0 + 110) continue;
      let ring = 0, top = true; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, q = raw(x + Math.cos(a) * 26, z + Math.sin(a) * 26); ring += q / 8; if (raw(x + Math.cos(a) * 7, z + Math.sin(a) * 7) > h) top = false; }
      const s = h - ring + (top ? 12 : 0) - Math.abs(x + 20) * 0.04;
      if (s > bs) { bs = s; best = [x, z]; bh = h; }
    }
    if (!best) { best = [-20, -(R + 40)]; bh = raw(best[0], best[1]); }
    return routeCache.summit = { x: best[0], z: best[1], y: bh, name: 'Hausberg' };
  }
  // Steigsuche: der günstigste Weg von a nach b über das Höhenfeld, dessen Steigung ENTLANG des Wegs „lim“ nirgends übersteigt – an steilen
  // Flanken ergeben sich daraus von selbst Kehren (Suche auf einem 3-m-Raster mit 16 Richtungen; steile Stücke kosten mehr als flache).
  const DIRS = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if ((i || j) && Math.abs(i * j) !== 4 && !(i === 0 && Math.abs(j) === 2) && !(j === 0 && Math.abs(i) === 2)) DIRS.push([i, j, Math.hypot(i, j)]);
  // größte Steigung auf der Strecke (ax, az) → (bx, bz), in Schritten von etwa einem Meter gemessen
  function steilheit(ax, az, bx, bz) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len)); let m = 0, h0 = h(ax, az);
    for (let k = 1; k <= n; k++) { const h1 = h(lerp(ax, bx, k / n), lerp(az, bz, k / n)); m = Math.max(m, Math.abs(h1 - h0) / (len / n)); h0 = h1; }
    return m;
  }
  const TURN = 7;
  function steigSuche(a, b, lim, pad) {
    const C = 3, i0 = Math.ceil((a[0] - Math.min(a[0], b[0]) + pad) / C), j0 = Math.ceil((a[1] - Math.min(a[1], b[1]) + pad) / C), x0 = a[0] - i0 * C, z0 = a[1] - j0 * C;   // a liegt genau auf einem Rasterpunkt
    const W = Math.ceil((Math.max(a[0], b[0]) + pad - x0) / C) + 1, H = Math.ceil((Math.max(a[1], b[1]) + pad - z0) / C) + 1;
    const n = W * H, cost = new Float32Array(n).fill(1e9), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
    const s = j0 * W + i0, e = clamp(Math.round((b[1] - z0) / C), 0, H - 1) * W + clamp(Math.round((b[0] - x0) / C), 0, W - 1);
    const heap = [s]; cost[s] = 0;
    const up = k => { const v = heap[k]; while (k > 0) { const q = (k - 1) >> 1; if (cost[heap[q]] <= cost[v]) break; heap[k] = heap[q]; k = q; } heap[k] = v; };
    const down = k => { const v = heap[k], m = heap.length; for (;;) { let c = 2 * k + 1; if (c >= m) break; if (c + 1 < m && cost[heap[c + 1]] < cost[heap[c]]) c++; if (cost[heap[c]] >= cost[v]) break; heap[k] = heap[c]; k = c; } heap[k] = v; };
    while (heap.length) {
      const u = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; down(0); }
      if (done[u]) continue; done[u] = 1; if (u === e) break;
      const ui = u % W, uj = (u - ui) / W, ux = x0 + ui * C, uz = z0 + uj * C, p = prev[u], pi = p < 0 ? 0 : p % W - ui, pj = p < 0 ? 0 : (p - p % W) / W - uj;
      for (const d of DIRS) {
        const vi = ui + d[0], vj = uj + d[1]; if (vi < 0 || vj < 0 || vi >= W || vj >= H) continue;
        const v = vj * W + vi; if (done[v]) continue;
        const len = d[2] * C, base = cost[u] + len; if (base >= cost[v]) continue;
        const st = steilheit(ux, uz, x0 + vi * C, z0 + vj * C); if (st > lim) continue;
        // Steilheit kostet viel, Richtungswechsel ein wenig (sonst zittert der Weg)
        const c = base + len * 5 * Math.max(0, st - 0.25) + (p >= 0 && pi * d[1] !== pj * d[0] ? TURN : 0);
        if (c < cost[v]) { cost[v] = c; prev[v] = u; heap.push(v); up(heap.length - 1); }
      }
    }
    if (prev[e] < 0 && e !== s) return null;
    const out = []; for (let u = e; u >= 0; u = prev[u]) { out.push([+(x0 + (u % W) * C).toFixed(1), +(z0 + ((u - u % W) / W) * C).toFixed(1)]); if (u === s) break; }
    out.reverse(); out[out.length - 1] = [b[0], b[1]];
    return out;
  }
  // … mit Rückfall: findet sich unter der Wunschsteigung kein Weg, wird sie schrittweise gelockert (zuletzt die gerade Linie)
  function steig(a, b, lim, pad) {
    for (const l of [lim, lim * 1.3, lim * 1.8, 9]) { const p = steigSuche(a, b, l, pad); if (p) return p; }
    const n = Math.max(2, Math.round(dist2(a[0], a[1], b[0], b[1]) / 8)), p = []; for (let i = 0; i <= n; i++) p.push([+lerp(a[0], b[0], i / n).toFixed(1), +lerp(a[1], b[1], i / n).toFixed(1)]); return p;
  }
  // Gipfelanstieg. Hochgebirge/Bergalm: führt über den ganzen Passsteig bis ans Joch und von dort hinüber zum Eiskogel – in Kehren durch
  // die Felsstufe über dem Joch, durch die Rinne unter dem Ostgrat und über den Grat zum Gipfel. Alm: vom Nordrand in Kehren auf den
  // Vorgipfel. Kein Stück ist steiler als FELS; jeder Abschnitt des Anstiegs trägt steil = seine größte Steigung und klettern = true, wenn er
  // nur als Klettersteig zu gehen ist (Gefahr 'fels') – 2g_hochgebirge.js sperrt solche Abschnitte ohne Drahtseil.
  const FELS = 1.12;
  function gipfelRoute() {
    if (routeCache.gipfel) return routeCache.gipfel;
    const S = findSummit(), pts = [], segs = [];
    let from, n0 = 0;
    if (HG) {
      const pr = HG.route; n0 = pr.pts.length - 1; for (let i = 0; i < n0; i++) pts.push(pr.pts[i]);
      for (const q of pr.segs) segs.push(q);
      from = pr.pts[n0];
    } else {   // Einstieg: die begehbare Stelle am Rand der Alm, die dem Gipfel am nächsten liegt
      const r = Math.hypot(S.x, S.z); from = [-20, -(PLAY_R - 14)];
      for (let d = PLAY_R - 6; d > PLAY_R - 50; d -= 2) { const x = S.x / r * d, z = S.z / r * d; if (inPlay(x, z) && slope(x, z) < 0.5 && !isWater(x, z)) { from = [+x.toFixed(1), +z.toFixed(1)]; break; } }
    }
    // gesucht wird vom Gipfel abwärts (so liegt der Gipfel genau auf dem Suchraster), gegangen wird andersherum
    const way = steig([S.x, S.z], from, FELS, HG ? 40 : 30).reverse(), N1 = way.length - 1; for (const p of way) pts.push(p);
    const st = [], cum = [0]; for (let i = 0; i < N1; i++) { st.push(steilheit(way[i][0], way[i][1], way[i + 1][0], way[i + 1][1])); cum.push(cum[i] + dist2(way[i][0], way[i][1], way[i + 1][0], way[i + 1][1])); }
    const at = f => { let i = 1; while (i < N1 - 1 && cum[i] < f * cum[N1]) i++; return n0 + i; };   // Wegpunkt beim Anteil f der Weglänge
    if (HG) segs.push({ id: 'wand', name: 'Felsstufe', gefahr: 'fels', a: n0, b: at(0.38) }, { id: 'rinne', name: 'Gipfelrinne', gefahr: 'steinschlag', a: at(0.38), b: at(0.64) }, { id: 'grat', name: 'Gipfelgrat', gefahr: 'fels', a: at(0.64), b: n0 + N1 });
    else segs.push({ id: 'kar', name: 'Hochkar', gefahr: 'geroell', a: 0, b: at(0.35) }, { id: 'schrofen', name: 'Schrofen', gefahr: 'fels', a: at(0.35), b: at(0.6) },
      { id: 'rinne', name: 'Gipfelrinne', gefahr: 'steinschlag', a: at(0.6), b: at(0.82) }, { id: 'grat', name: 'Gipfelgrat', gefahr: 'fels', a: at(0.82), b: n0 + N1 });
    for (const q of segs) if (q.a >= n0) { let m = 0; for (let i = q.a; i < q.b; i++) m = Math.max(m, st[i - n0]); q.steil = +m.toFixed(2); q.klettern = q.gefahr === 'fels'; }
    return routeCache.gipfel = { pts, segs, n0 };
  }
  const routeOf = name => name === 'pass' ? (HG ? HG.route : null) : name === 'gipfel' ? gipfelRoute() : null;
  const onLow = (x, z, w) => { const l = HG.low; if (!l || z < HG.zS - 2 || z > l[0][1] + w) return false; for (let i = 1; i < l.length; i++) if (segDist(x, z, l[i - 1][0], l[i - 1][1], l[i][0], l[i][1]) < w) return true; return false; };
  const onRoute = (x, z, w) => !!HG && ((z <= HG.zS + 2 && z >= HG.zP - 2 && Math.abs(x - steigX(z)) < (w || 3.5)) || onLow(x, z, w || 3.5));

  function raw(x, z) {
    if (HG) return HG.ba ? rawBA(x, z) : rawHG(x, z);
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
  const isWater = (x, z) => HG ? (z > HG.zG && Math.abs(x - streamX(z)) < 2.4 && Math.hypot(x, z) < WATR) || dist2(x, z, HG.lake.x, HG.lake.z) < HG.lake.r - 0.5
    : (Math.abs(x - streamX(z)) < 2.4 && Math.hypot(x, z) < WATR) || (WALD && Math.abs(x - waldX(z)) < 2.4 && Math.hypot(x, z) < WATR);
  const onPath = (x, z) => z > 9 && z < PATH_Z && Math.abs(x - pathX(z)) < 1.7;
  const inPlay = (x, z) => Math.hypot(x, z) < PLAY_R && z < PLAY_Z && (!HG || !HG.xw || Math.abs(x) < HG.xw);
  const waterY = z => h(streamX(z), z) + 0.55;
  function streamNear(x, z) {
    let best = streams[0], bd = Math.abs(x - best.x(z));
    for (let i = 1; i < streams.length; i++) { const d = Math.abs(x - streams[i].x(z)); if (d < bd) { bd = d; best = streams[i]; } }
    return best;
  }
  function region(x, z) {
    if (HG && HG.ba) {   // Bergalm: Stockwerke – der Hochleger (beide Ufer) liegt über der Stufe, darüber das Kar
      if (z <= HG.zG + 8) return 'kar';
      if (z < HG.stepZ - 16) return 'hoch';
      const s = streamX(z); return x > s ? 'ost' : x < s ? 'west' : null;
    }
    if (WALD && x < waldX(z)) return 'wald';
    const s = streamX(z);
    if (x > s) return 'ost';
    if (!(x < s)) return null;
    return TER !== null && z < TER - TER_W ? 'hoch' : 'west';
  }

  // Karte auswählen: 'gross' | { size, seed, land } | nichts (= klein, Alm). Liefert stets { size, seed, land }.
  function sizeOf(o) {
    const size = typeof o === 'string' ? o : o && o.size, seed = o && typeof o === 'object' && Number.isFinite(o.seed) ? o.seed : DEFAULT_SEED;
    const land = o && typeof o === 'object' && LANDS[o.land] ? o.land : 'alm', ok = LANDS[land].sizes;
    return { size: ok && !ok.includes(size) ? ok[0] : SIZES[size] ? size : 'klein', seed, land };
  }
  function build(m) {
    const ba = m.land === 'bergalm', c = ba ? LANDS.bergalm : SIZES[m.size], D = c.R - 102, hg = m.land === 'hochgebirge';
    map = { size: m.size, seed: m.seed, name: ba ? SIZES[m.size].name : c.name, land: m.land || 'alm' };
    HG = null; routeCache = {};
    N = makeNoise(m.seed);
    PLAY_R = c.R; HALF = 128 + D; G = HALF * 2 + 1; PLAY_Z = 108 + D; PATH_Z = 240 + D;
    E0 = 92 + D; E1 = 240 + D; TV0 = 104 + D; TV1 = 235 + D; TV2 = 430 + D; TV3 = 640 + D; FAR0 = 240 + D; FAR1 = 800 + D; HBZ = 430 + D;
    BED0 = 210 + D; BEDR = 270 + D; WATR = 262 + D;
    TER = c.terrace === undefined ? null : c.terrace; WALD = !!c.wald;
    if (hg) { TER = Math.round(-42 * c.R / 150); WALD = false; buildHG(c, m.seed); }
    if (ba) {   // der Süden (Tal, Saumpfad) liegt so nah wie auf einer Alm-Karte mit Radius c.south
      const DS = c.south - 102; PLAY_Z = 108 + DS; PATH_Z = 240 + DS; TV0 = 104 + DS; TV1 = 235 + DS; TV2 = 430 + DS; TV3 = 640 + DS;
      WALD = false; buildBA(c, m.seed); TER = HG.stepZ;
    }
    streams = [{ id: 'bach', name: hg ? 'Gletscherbach' : 'Bergbach', x: streamX, y: waterY }];
    if (hg || ba) { streams[0].milky = hg; streams[0].from = HG.zG; }   // from = Quelle (Gletschertor): nördlich davon gibt es keinen Bach
    if (WALD) streams.push({ id: 'wald', name: 'Waldbach', x: waldX, y: z => h(waldX(z), z) + 0.55 });
    grid = new Float32Array(G * G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) grid[j * G + i] = raw(i - HALF, j - HALF);
  }
  // Baut die Karte neu auf, wenn sie sich von der aktiven unterscheidet. Liefert true, wenn neu gebaut wurde.
  function configure(o) {
    const m = sizeOf(o);
    if (map && m.size === map.size && m.seed === map.seed && m.land === map.land) return false;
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
  return { h, raw, slope, streamX, pathX, isWater, onPath, inPlay, waterY, raycast, KNOLL, configure, sizeOf, SIZES, streamNear, region, LANDS,
    ice: (x, z) => HG ? iceHG(x, z) : 0, scree: (x, z) => HG ? (HG.ba ? screeBA(x, z) : screeHG(x, z)) : 0, floor: floorOf,
    get floors() { return HG && HG.floors ? HG.floors : []; }, get highZ() { return HG && HG.ba ? HG.highZ : null; }, get xLimit() { return HG && HG.xw ? HG.xw : PLAY_R; }, crack: (x, z) => HG ? crackHG(x, z) : 0, route: name => { const r = routeOf(name); return r ? r.pts : []; }, onRoute,
    get routes() { const o = { gipfel: gipfelRoute() }; if (HG) o.pass = HG.route; return o; },
    get pass() { return HG ? HG.pass : null; }, get summit() { return findSummit(); },
    get view() { const r = gipfelRoute(), a = r.pts[r.n0 || 0], S = findSummit(); return { ax: a[0], az: a[1], bx: S.x, bz: S.z, r: HG ? 55 : 30 }; }, get crevasses() { return HG ? HG.crev : []; },
    get lakes() { return HG ? [HG.lake] : []; }, get chutes() { return HG ? HG.chutes : []; }, get slides() { return HG ? HG.slides : []; },
    get ways() { return HG ? HG.ways : []; }, get treeline() { return LANDS[map.land].treeline; }, get glacier() { return HG ? { zG: HG.zG, zP: HG.zP, zS: HG.zS, cx: hgCx, w: hgW } : null; },
    get HALF() { return HALF; }, get PLAY_R() { return PLAY_R; }, get noise() { return N; }, get map() { return map; },
    get playZ() { return PLAY_Z; }, get valleyZ() { return HG && HG.vz ? HG.vz : PLAY_R + 26; }, get streams() { return streams; },
    get terrace() { return TER; }, get spots() { return HG ? HG.spots : SIZES[map.size].spots || {}; } };
})();
