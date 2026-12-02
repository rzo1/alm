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
//                        'gipfel' = Gipfelanstieg (Hochgebirge: zweigt oben am Firn vom Passsteig ab; Alm: vom Nordrand auf den Hausberg –
//                        die Punkte jenseits der Spielfläche liegen außerhalb des Wegegitters)
//   Terrain.routes       { name: { pts, segs: [{ id, name, gefahr: 'geroell'|'spalten'|'lawine'|'steinschlag'|'fels', a, b }] } } – Abschnitte
//                        (a…b = Punktindizes); Terrain.onRoute(x, z, breite = 3.5) = auf dem markierten Passsteig?
//   Terrain.summit       { x, z, y, name } – Gipfel (Ziel der Route 'gipfel'): im Hochgebirge der Eiskogel über dem Westufer des Gletschers,
//                        auf der Alm ein Vorgipfel des Hausbergs knapp außerhalb der Spielfläche (so niedrig, dass die Kamera ihn erreicht)
//   Terrain.crevasses    Spaltenzonen [{ x, z, r, len, rot }] (Alm: [])
//   Terrain.lakes        Bergseen [{ x, z, r, y, name }];  Terrain.chutes / Terrain.slides = Steinschlagrinnen / Lawinenstriche
//                        [{ id, name, x, z (Auslauf), dx, dz (Fallrichtung), len, w }];  Terrain.ways = Almwege [[ax, az, bx, bz], …]
//   Terrain.treeline     Höhe der Baumgrenze (darüber wächst kein Wald);  Terrain.glacier = { zG, zP, cx(z), w(z) } | null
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
  };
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
      // Eiskogel: ein Felskopf über dem Westufer des Gletschers (Gipfel der Karte – niedrig genug, dass ihn die Kamera von oben erreicht)
      const sd = Math.hypot(x - g.sum.x, z - g.sum.z);
      if (sd < 34) { const m = (1 - smooth(12, 32, sd)) * smooth(w + 6, w + 24, dx); h = lerp(h, g.sum.base + N.fbm(x * 0.09, z * 0.09, 2) * 5, m); h += 34 * Math.exp(-sd * sd / 300) * smooth(w + 6, w + 24, dx); }
    }
    // Bergsee: ebenes Ufer, steil abfallendes Becken
    { const L = g.lake, d = dist2(x, z, L.x, L.z); if (d < L.r + 16) { h = lerp(h, L.y + 0.6, 1 - smooth(L.r + 2, L.r + 16, d)); h -= 3.2 * (1 - smooth(L.r - 1.5, L.r + 1.5, d)); } }
    // Bachbett: der Gletscherbach entspringt am Gletschertor
    if (r < BEDR && z > g.zG - 3) h -= (1 - smooth(0.6, 5.0, Math.abs(x - streamX(z)))) * 1.5 * (1 - smooth(BED0, BEDR, r)) * smooth(g.zG - 3, g.zG + 6, z);
    return h;
  }
  // Kenngrößen, Spaltenzonen, Steig, Rinnen und Lahner des Hochgebirges (deterministisch aus Größe und Seed)
  function buildHG(c, seed) {
    const R = c.R, s = R / 150, rnd = mulberry32(seed * 7 + 99);
    const g = HG = { s, zG: Math.round(-66 * s), zP: -(R - 9), PX: 14 * s, W: 40 * s, rise: 0.27, stepH: 5, crev: [], ways: [] };
    g.zS = g.zG + 22; g.x0 = streamX(g.zG); g.HT = 40 - g.zG * 0.045 + g.stepH + 1;
    g.sum = { x: Math.round(g.PX - 66 * s), z: Math.round(g.zP + 15 * s) }; g.sum.base = g.HT + g.rise * (g.zG - g.sum.z) + 46;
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
    if (HG) {   // der eigens geformte Felskopf: von seiner Mitte aus zur höchsten Stelle
      best = [HG.sum.x, HG.sum.z]; bh = raw(best[0], best[1]);
      for (let k = 0; k < 12; k++) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = raw(best[0] + dx, best[1] + dz); if (h > bh) { bh = h; best = [best[0] + dx, best[1] + dz]; } }
      return routeCache.summit = { x: best[0], z: best[1], y: bh, name: 'Eiskogel' };
    }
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
  function gipfelRoute() {
    if (routeCache.gipfel) return routeCache.gipfel;
    const S = findSummit(), pts = [], segs = [];
    let from, n0 = 0;
    if (HG) {   // zweigt am oberen Ende des Firnfelds vom Passsteig ab
      const pr = HG.route, br = pr.segs[3].b; for (let i = 0; i <= br; i++) pts.push(pr.pts[i]);
      for (let i = 0; i < 4; i++) segs.push(pr.segs[i]);
      from = pr.pts[br]; n0 = br;
    } else {   // Einstieg: die begehbare Stelle am Rand der Alm, die dem Gipfel am nächsten liegt
      const r = Math.hypot(S.x, S.z); from = [-20, -(PLAY_R - 14)];
      for (let d = PLAY_R - 6; d > PLAY_R - 50; d -= 2) { const x = S.x / r * d, z = S.z / r * d; if (inPlay(x, z) && slope(x, z) < 0.5 && !isWater(x, z)) { from = [+x.toFixed(1), +z.toFixed(1)]; break; } }
      pts.push(from);
    }
    const N1 = Math.max(9, Math.round(dist2(from[0], from[1], S.x, S.z) / 14));
    for (let i = 1; i <= N1; i++) pts.push([+lerp(from[0], S.x, i / N1).toFixed(1), +lerp(from[1], S.z, i / N1).toFixed(1)]);
    const at = f => n0 + Math.round(f * N1);
    if (HG) segs.push({ id: 'wand', name: 'Felsstufe', gefahr: 'fels', a: n0, b: at(0.4) }, { id: 'rinne', name: 'Gipfelrinne', gefahr: 'steinschlag', a: at(0.4), b: at(0.72) }, { id: 'grat', name: 'Gipfelgrat', gefahr: 'fels', a: at(0.72), b: at(1) });
    else segs.push({ id: 'kar', name: 'Hochkar', gefahr: 'geroell', a: 0, b: at(0.35) }, { id: 'schrofen', name: 'Schrofen', gefahr: 'fels', a: at(0.35), b: at(0.6) },
      { id: 'rinne', name: 'Gipfelrinne', gefahr: 'steinschlag', a: at(0.6), b: at(0.82) }, { id: 'grat', name: 'Gipfelgrat', gefahr: 'fels', a: at(0.82), b: at(1) });
    return routeCache.gipfel = { pts, segs };
  }
  const routeOf = name => name === 'pass' ? (HG ? HG.route : null) : name === 'gipfel' ? gipfelRoute() : null;
  const onRoute = (x, z, w) => !!HG && z <= HG.zS + 2 && z >= HG.zP - 2 && Math.abs(x - steigX(z)) < (w || 3.5);

  function raw(x, z) {
    if (HG) return rawHG(x, z);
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

  // Karte auswählen: 'gross' | { size, seed, land } | nichts (= klein, Alm). Liefert stets { size, seed, land }.
  function sizeOf(o) {
    const size = typeof o === 'string' ? o : o && o.size, seed = o && typeof o === 'object' && Number.isFinite(o.seed) ? o.seed : DEFAULT_SEED;
    const land = o && typeof o === 'object' && LANDS[o.land] ? o.land : 'alm', ok = LANDS[land].sizes;
    return { size: ok && !ok.includes(size) ? ok[0] : SIZES[size] ? size : 'klein', seed, land };
  }
  function build(m) {
    const c = SIZES[m.size], D = c.R - 102, hg = m.land === 'hochgebirge';
    map = { size: m.size, seed: m.seed, name: c.name, land: m.land || 'alm' };
    HG = null; routeCache = {};
    N = makeNoise(m.seed);
    PLAY_R = c.R; HALF = 128 + D; G = HALF * 2 + 1; PLAY_Z = 108 + D; PATH_Z = 240 + D;
    E0 = 92 + D; E1 = 240 + D; TV0 = 104 + D; TV1 = 235 + D; TV2 = 430 + D; TV3 = 640 + D; FAR0 = 240 + D; FAR1 = 800 + D; HBZ = 430 + D;
    BED0 = 210 + D; BEDR = 270 + D; WATR = 262 + D;
    TER = c.terrace === undefined ? null : c.terrace; WALD = !!c.wald;
    if (hg) { TER = Math.round(-42 * c.R / 150); WALD = false; buildHG(c, m.seed); }
    streams = [{ id: 'bach', name: hg ? 'Gletscherbach' : 'Bergbach', x: streamX, y: waterY }];
    if (hg) { streams[0].milky = true; streams[0].from = HG.zG; }   // from = Quelle (Gletschertor): nördlich davon gibt es keinen Bach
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
    ice: (x, z) => HG ? iceHG(x, z) : 0, scree: (x, z) => HG ? screeHG(x, z) : 0, crack: (x, z) => HG ? crackHG(x, z) : 0, route: name => { const r = routeOf(name); return r ? r.pts : []; }, onRoute,
    get routes() { const o = { gipfel: gipfelRoute() }; if (HG) o.pass = HG.route; return o; },
    get pass() { return HG ? HG.pass : null; }, get summit() { return findSummit(); }, get crevasses() { return HG ? HG.crev : []; },
    get lakes() { return HG ? [HG.lake] : []; }, get chutes() { return HG ? HG.chutes : []; }, get slides() { return HG ? HG.slides : []; },
    get ways() { return HG ? HG.ways : []; }, get treeline() { return LANDS[map.land].treeline; }, get glacier() { return HG ? { zG: HG.zG, zP: HG.zP, zS: HG.zS, cx: hgCx, w: hgW } : null; },
    get HALF() { return HALF; }, get PLAY_R() { return PLAY_R; }, get noise() { return N; }, get map() { return map; },
    get playZ() { return PLAY_Z; }, get valleyZ() { return PLAY_R + 26; }, get streams() { return streams; },
    get terrace() { return TER; }, get spots() { return HG ? HG.spots : SIZES[map.size].spots || {}; } };
})();
