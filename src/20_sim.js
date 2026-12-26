// ---------------------------------------------------------------------------
// SPIELLOGIK: Zustand, Gebäude, Produktionsketten, Bewohner, Kühe, Wetter, Handel.
// Kennt weder three.js noch DOM – der gesamte Zustand S ist reines JSON (Speichern/Laden).
// ---------------------------------------------------------------------------
BALANCE.satt = BALANCE.satt || {};   // Marktsättigung je Ware: { n: Stück zum vollen Preis, min: Preisanteil am Boden } – siehe sell()
const Sim = (() => {
  let S = null;
  // Erweiterungspunkte für Module in eigenen Dateien (siehe src/ERWEITERN.md)
  const HOOKS = { newGame: [], migrate: [], update: Guard.list(), demolish: [], canPlace: [], placeNote: [], market: [], marketSkip: [], clearSite: [], endless: [], heat: [], faith: [] };
  const DUTIES = {};   // Sonderaufträge: a.duty = { k, … } → DUTIES[k](a) liefert den Plan, geht Arbeit und Nachtruhe vor
  // Aufräumen je Auftragsart: DUTY_END[k](a, auftrag, grund) läuft, wenn ein Sonderauftrag über endDuty endet (Gewehr zurück, Vormerkung frei …)
  const DUTY_END = {};
  // Beendet den Sonderauftrag eines Bewohners – auch den eines fremden Moduls. Wer a.duty überschreibt (Krankheit, Abwanderung, Tod,
  // Aufbieten), ruft vorher endDuty, damit das Modul des alten Auftrags aufräumen kann. Liefert den beendeten Auftrag oder null.
  function endDuty(a, why) {
    const d = a && a.duty; if (!d) return null;
    a.duty = null;
    const f = DUTY_END[d.k]; if (f) f(a, d, why || '');
    return d;
  }
  const NIGHT = {};    // Nachtarbeit: NIGHT[typ](a, b) === true → der Arbeiter dieses Gebäudes plant auch nachts wie am Tag (z. B. Jäger bei Wolfsalarm)
  // Wegegitter: Zellen à 2 m über die Spielfläche der aktiven Karte (klein: 112×112). Wird bei jedem Kartenwechsel
  // ('map:build') neu angelegt – samt der Arbeitsfelder der Wegsuche.
  // Palisaden: navFoe = Wegegitter der Feinde (wie nav, dazu sind Tore gesperrt), navOpen = Gitter ohne Wandstücke und Tore (Weg zum Durchbrechen),
  // wallId = Gebäude-Id des Wandstücks/Tors je Zelle (0 = keines), wallN = Zahl der Wandstücke und Tore
  const CELL = 2;
  let NH, NN, navStatic, navWater, nav, navFoe, navOpen, wallId, gS, fS, from, mark, shut, pathGuard;
  let wallN = 0;
  let navSoft, zaunC, solids = [], solidAt = new Map(), tueren = [], qid = 0;   // was über die Grundrisse hinausragt oder auf der Weide steht (siehe baueHindernisse)
  let comp = null, compOpen = null, fremd = false;   // Zusammenhangsgebiete des Wegegitters (siehe wandTrennt); fremd = Wegsuche auf einem anderen Gitter (pathOn)
  const gridSnap = v => Math.floor(v / CELL) * CELL + CELL / 2;   // Mitte der Gitterzelle (für Bauten mit grid: true)
  const VALLEY = { z: 128 };                   // Tal-Eingang des Saumpfads (wandert mit der Kartengröße)
  function buildNav() {
    NH = NN = Terrain.PLAY_R + 10; VALLEY.z = Terrain.valleyZ;
    navStatic = new Uint8Array(NN * NN); navWater = new Uint8Array(NN * NN); nav = new Uint8Array(NN * NN);
    navFoe = new Uint8Array(NN * NN); navOpen = new Uint8Array(NN * NN); wallId = new Int32Array(NN * NN); wallN = 0;
    navSoft = new Uint8Array(NN * NN); zaunC = new Uint8Array(NN * NN); solids = []; solidAt = new Map(); tueren = [];
    gS = new Float32Array(NN * NN); fS = new Float32Array(NN * NN); from = new Int32Array(NN * NN); mark = new Uint32Array(NN * NN); shut = new Uint32Array(NN * NN); markId = 0;
    pathGuard = Math.max(20000, NN * NN * 4);  // Abbruchgrenze der Wegsuche: jede Zelle darf mehrfach in die Warteschlange (Wald und Wasser kosten unterschiedlich)
    for (let j = 0; j < NN; j++) for (let i = 0; i < NN; i++) {
      const x = -NH + (i + 0.5) * CELL, z = -NH + (j + 0.5) * CELL;
      navStatic[j * NN + i] = (!Terrain.inPlay(x, z) || Terrain.slope(x, z) > 0.62) ? 1 : 0;
      navWater[j * NN + i] = Terrain.isWater(x, z) ? 1 : 0;
    }
    nav.set(navStatic); navFoe.set(navStatic); navOpen.set(navStatic); comp = compOpen = null;
  }
  const cellOf = (x, z) => {
    const i = Math.floor((x + NH) / CELL), j = Math.floor((z + NH) / CELL);
    return (i < 0 || j < 0 || i >= NN || j >= NN) ? -1 : j * NN + i;
  };
  const cellX = c => -NH + ((c % NN) + 0.5) * CELL, cellZ = c => -NH + (Math.floor(c / NN) + 0.5) * CELL;

  // ------------------------------ Waldraster -------------------------------
  // Dichter Wald bremst: navForest[c] = stehende Bäume im Umkreis von zwei Zellen (10 × 10 m), auf dem Saumpfad immer 0.
  // Ab WOOD_DENSE Bäumen gilt die Zelle als dichter Wald. Das Raster fließt in die Wegkosten (findPath), in die Glättung der Wege
  // und in die Gehgeschwindigkeit (follow) ein – für alle, die die Kern-Wegfunktionen benutzen. Es folgt dem Fällzustand S.trees
  // über die Bus-Ereignisse tree:fell / tree:clear / tree:regrow und wird bei Kartenwechsel, Spielstart und Laden neu aufgebaut.
  // Einzelne Bäume auf der Wiese bremsen nicht: Dichte = (Bäume − 2) / (WOOD_DENSE − 2), begrenzt auf 0…1 (WF = Nachschlagetabelle)
  const WOOD_DENSE = 7, WF = new Float32Array(256);
  for (let n = 0; n < 256; n++) WF[n] = clamp((n - 2) / (WOOD_DENSE - 2), 0, 1);
  let navForest, forestOff, treeCell, standing, cellTrees;
  function forestAdd(c, d) {
    const ci = c % NN, cj = Math.floor(c / NN);
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= NN || j >= NN) continue;
      const k = j * NN + i; if (!forestOff[k]) navForest[k] += d;
    }
  }
  const treeUp = i => i < World.playTreeCount && S.trees[i] === undefined;
  // Alles neu aus World.trees und S.trees (ohne Spielstand: alle Bäume stehen)
  function buildForest() {
    const n = World.playTreeCount;
    navForest = new Uint8Array(NN * NN); forestOff = new Uint8Array(NN * NN); treeCell = new Int32Array(n); standing = new Uint8Array(n); cellTrees = new Map();
    for (let c = 0; c < NN * NN; c++) { const x = cellX(c), z = cellZ(c); if (z > 4 && Math.abs(x - Terrain.pathX(z)) < 3) forestOff[c] = 1; }
    for (let i = 0; i < n; i++) {
      const t = World.trees[i], c = treeCell[i] = cellOf(t.x, t.z); if (c < 0) continue;
      let l = cellTrees.get(c); if (!l) cellTrees.set(c, l = []); l.push(i);
      if (!S || S.trees[i] === undefined) { standing[i] = 1; forestAdd(c, 1); }
    }
  }
  // Ein Baum hat seinen Zustand gewechselt (gefällt, geräumt, nachgewachsen)
  function treeChanged(i) {
    if (!S || !(i < standing.length)) return;
    const up = S.trees[i] === undefined ? 1 : 0; if (up === standing[i]) return;
    standing[i] = up; if (treeCell[i] >= 0) forestAdd(treeCell[i], up ? 1 : -1);
  }
  for (const ev of ['tree:fell', 'tree:clear', 'tree:regrow']) Bus.on(ev, treeChanged);
  // Walddichte 0…1 an einer Stelle (1 = dichter Wald)
  const forestAt = (x, z) => { const c = cellOf(x, z); return c < 0 ? 0 : WF[navForest[c]]; };
  // Bäume in einem Rechteck bzw. Umkreis (Indizes in World.trees); ohne Filter: die stehenden
  function treesIn(x0, z0, x1, z1, keep) {
    const out = [], i0 = Math.max(0, Math.floor((x0 + NH) / CELL)), i1 = Math.min(NN - 1, Math.floor((x1 + NH) / CELL)), j0 = Math.max(0, Math.floor((z0 + NH) / CELL)), j1 = Math.min(NN - 1, Math.floor((z1 + NH) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const l = cellTrees.get(j * NN + i); if (!l) continue;
      for (const k of l) { const t = World.trees[k]; if (t.x > x0 && t.x < x1 && t.z > z0 && t.z < z1 && (keep ? keep(k, t) : standing[k])) out.push(k); }
    }
    return out;
  }
  const treesNear = (x, z, r, keep) => treesIn(x - r, z - r, x + r, z + r, keep ? (k, t) => dist2(t.x, t.z, x, z) <= r && keep(k, t) : (k, t) => standing[k] && dist2(t.x, t.z, x, z) <= r);

  // ----------------------------- Wegfindung (A*) ---------------------------
  let markId = 0;
  buildNav(); buildForest();
  Bus.on('map:build', () => { buildNav(); buildForest(); });
  function freeCell(x, z) {
    const c = cellOf(clamp(x, -NH + 1, NH - 1), clamp(z, -NH + 1, NH - 1));
    if (c >= 0 && !nav[c]) return c;
    const ci = c % NN, cj = Math.floor(c / NN);
    for (let r = 1; r < 14; r++) {
      let best = -1, bd = 1e9;
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= NN || j >= NN) continue;
        const k = j * NN + i; if (nav[k]) continue;
        const d = dist2(cellX(k), cellZ(k), x, z); if (d < bd) { bd = d; best = k; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  function los(ax, az, bx, bz) {
    const d = dist2(ax, az, bx, bz), n = Math.ceil(d / 0.8);
    for (let i = 1; i < n; i++) {
      const t = i / n, x = lerp(ax, bx, t), z = lerp(az, bz, t);
      if (d * t < 1.6 || d * (1 - t) < 1.6) continue;
      const c = cellOf(x, z); if (c < 0 || nav[c] || navWater[c] > 1) return false;   // Waten mit erhöhtem Aufpreis (es gibt eine Brücke): nicht quer durchs Wasser abkürzen
    }
    return true;
  }
  // Wald entlang einer Luftlinie (Dichte × Meter); -1, wenn sie versperrt ist. Die Glättung der Wege kürzt nur ab, wo die
  // Luftlinie nicht mehr Wald durchquert als der gefundene Weg – sonst würde sie eine gerodete Schneise wieder wegoptimieren.
  function lineForest(ax, az, bx, bz) {
    const d = dist2(ax, az, bx, bz), n = Math.ceil(d / 0.8); let sum = 0;
    for (let i = 1; i < n; i++) {
      const t = i / n, c = cellOf(lerp(ax, bx, t), lerp(az, bz, t));
      // an den Enden ist die Luftlinie nachsichtig (Türen, Ufer) – nur nicht bei Palisaden: durch ein Wandstück führt nie eine Abkürzung
      if ((c < 0 || nav[c] || navWater[c] > 1) && (!(d * t < 1.6 || d * (1 - t) < 1.6) || (c >= 0 && wallId[c] && nav[c]))) return -1;
      if (c >= 0) sum += WF[navForest[c]];
    }
    return sum * d / Math.max(1, n);
  }
  // ---- Erreichbarkeit hinter Wänden: Zusammenhangsgebiete des Wegegitters (comp) und des Gitters ohne Wandstücke (compOpen). Nur bei Bedarf
  // berechnet (erst wenn Wände stehen) und bei jeder Änderung am Wegegitter verworfen. „Die Wand trennt“ heißt: ohne Wandstücke gäbe es einen Weg.
  function gebiete(grid) {
    const out = new Int32Array(NN * NN), q = new Int32Array(NN * NN); let id = 0;
    for (let c0 = 0; c0 < out.length; c0++) {
      if (grid[c0] || out[c0]) continue;
      id++; let h = 0, t = 0; q[t++] = c0; out[c0] = id;
      while (h < t) {
        const c = q[h++], i = c % NN;
        if (i > 0 && !grid[c - 1] && !out[c - 1]) { out[c - 1] = id; q[t++] = c - 1; }
        if (i < NN - 1 && !grid[c + 1] && !out[c + 1]) { out[c + 1] = id; q[t++] = c + 1; }
        if (c >= NN && !grid[c - NN] && !out[c - NN]) { out[c - NN] = id; q[t++] = c - NN; }
        if (c < NN * NN - NN && !grid[c + NN] && !out[c + NN]) { out[c + NN] = id; q[t++] = c + NN; }
      }
    }
    return out;
  }
  function zellenGetrennt(s, g) {
    if (!comp) comp = gebiete(nav);
    if (comp[s] === comp[g]) return false;
    if (!compOpen) compOpen = gebiete(navOpen);
    return compOpen[s] === compOpen[g];
  }
  // Liegt zwischen den beiden Stellen eine Wand ohne Tor (Ring ohne Tor)? Ohne Wände immer false.
  function wandTrennt(ax, az, bx, bz) {
    if (!wallN) return false;
    const s = freeCell(ax, az), g = freeCell(bx, bz);
    return s >= 0 && g >= 0 && s !== g && zellenGetrennt(s, g);
  }
  // Die Zelle des Gebiets id, die der Zelle g am nächsten liegt (dort endet der Weg vor der Wand); -1 = keine
  function naechsteZelle(g, id) {
    const gi = g % NN, gj = Math.floor(g / NN); let best = -1, bd = 1e9, bis = NN;
    for (let r = 1; r <= bis; r++) {
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = gi + di, j = gj + dj; if (i < 0 || j < 0 || i >= NN || j >= NN) continue;
        const k = j * NN + i; if (comp[k] !== id) continue;
        const d = di * di + dj * dj; if (d < bd) { bd = d; best = k; }
      }
      if (best >= 0 && bis === NN) bis = Math.ceil(r * 1.42);   // noch bis zum Umkreis der Fundstelle weitersuchen (Ecken des Rings liegen weiter weg)
    }
    return best;
  }
  // strict: liefert null statt der Luftlinie, wenn es keinen Weg gibt.
  // Trennt eine Wand ohne Tor Start und Ziel, endet der Weg vor der Wand – an der Stelle, die dem Ziel am nächsten liegt (path.cut = true).
  // Niemand außer den Feinden geht durch ein Wandstück: follow hält davor an. Ob das Ziel hinter der Wand liegt, sagt X.wandTrennt.
  // luft: wie früher – ohne Weg die Luftlinie, auch durch die Wand (nur für Feinde: sie brechen durch oder ziehen ab; X.pathRaw).
  // Wer kein Feind ist (luft, fremd), geht dabei um Vorbauten und Weidezäune herum: Zellen im Vorbau und Schritte über einen Zaun kosten viel
  // (sind aber nie ganz gesperrt – es bleibt immer ein Weg), abgekürzt wird nur, wo nichts im Weg steht; putzen räumt die Reste aus.
  function findPath(ax, az, bx, bz, strict, luft) {
    const alt = fein; fein = !luft && !fremd && (solids.length > 0 || fenceList.length > 0);
    try { const p = suche(ax, az, bx, bz, strict, luft); return p && fein ? putzen(ax, az, p) : p; } finally { fein = alt; }
  }
  let fein = false;
  function suche(ax, az, bx, bz, strict, luft) {
    const s = freeCell(ax, az), g = freeCell(bx, bz);
    if (strict && (s < 0 || g < 0)) return null;
    if (fein && s === g && s >= 0 && nav[cellOf(bx, bz)]) return [[cellX(g), cellZ(g)]];   // Ziel im Haus, man steht schon davor: nicht durch die Wand
    if (s < 0 || g < 0 || s === g) return [[bx, bz]];
    if (wallN && !luft && !fremd && zellenGetrennt(s, g)) {
      if (strict) return null;
      const t = naechsteZelle(g, comp[s]), o = t < 0 || t === s ? [[ax, az]] : findPath(ax, az, cellX(t), cellZ(t));
      o.cut = true; return o;
    }
    // Luftlinie: nur, wenn sie frei ist und (fast) keinen Wald durchquert – oder das Ziel gleich nebenan liegt
    if (!nav[cellOf(bx, bz)]) { const lf = lineForest(ax, az, bx, bz); if (lf >= 0 && (lf <= 1.5 || dist2(ax, az, bx, bz) < 9) && !(fein && quer(ax, az, bx, bz))) return [[bx, bz]]; }
    const WC = BALANCE.wald ? BALANCE.wald.cost : 0;
    markId++;
    const heap = [s]; gS[s] = 0; fS[s] = 0; from[s] = -1; mark[s] = markId;
    const gx = g % NN, gj = Math.floor(g / NN);
    let found = false, guard = 0;
    while (heap.length && guard++ < pathGuard) {
      // kleinstes f entnehmen (binärer Heap)
      const cur = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last; let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1; let m = i;
          if (l < heap.length && fS[heap[l]] < fS[heap[m]]) m = l;
          if (r < heap.length && fS[heap[r]] < fS[heap[m]]) m = r;
          if (m === i) break; const t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m;
        }
      }
      if (cur === g) { found = true; break; }
      if (shut[cur] === markId) continue;   // schon abgearbeitet (ein verbesserter Eintrag derselben Zelle kam früher dran)
      shut[cur] = markId;
      const ci = cur % NN, cj = Math.floor(cur / NN);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= NN || j >= NN) continue;
        const k = j * NN + i; if (nav[k] || shut[k] === markId) continue;
        if (di && dj && (nav[cj * NN + i] || nav[j * NN + ci])) continue;
        const ng = gS[cur] + (di && dj ? 1.4142 : 1) * (1 + WF[navForest[k]] * WC) + navWater[k] * 2.5 + (fein ? navSoft[k] + (zaunC[cur] !== zaunC[k] && zaunSchritt(cur, k) ? 30 : 0) : 0);
        if (mark[k] === markId && ng >= gS[k]) continue;
        gS[k] = ng; from[k] = cur; mark[k] = markId;
        fS[k] = ng + Math.hypot(i - gx, j - gj);
        heap.push(k); let h = heap.length - 1;
        while (h > 0) { const p = (h - 1) >> 1; if (fS[heap[p]] <= fS[heap[h]]) break; const t = heap[p]; heap[p] = heap[h]; heap[h] = t; h = p; }
      }
    }
    if (!found) return strict ? null : [[bx, bz]];
    const cells = []; for (let c = g; c !== -1; c = from[c]) cells.push(c);
    cells.reverse();
    const pts = [[ax, az]]; for (let i = 1; i < cells.length - 1; i++) pts.push([cellX(cells[i]), cellZ(cells[i])]);
    pts.push(nav[cellOf(bx, bz)] === 0 ? [bx, bz] : [cellX(g), cellZ(g)]);
    // Glätten: so weit wie möglich abkürzen – aber nicht durch mehr Wald als auf dem gefundenen Weg
    const pf = [0]; for (let k = 1; k < pts.length; k++) pf.push(pf[k - 1] + Math.max(0, lineForest(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1])));
    const out = []; let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      for (; j > i + 1; j--) { const lf = lineForest(pts[i][0], pts[i][1], pts[j][0], pts[j][1]); if (lf >= 0 && lf <= pf[j] - pf[i] + 1 && !(fein && quer(pts[i][0], pts[i][1], pts[j][0], pts[j][1]))) break; }
      out.push(pts[j]); i = j;
    }
    return out;
  }
  // Wegsuche auf einem anderen Gitter (Feinde, Durchbruch): null, wenn das Ziel nicht erreichbar ist
  function pathOn(grid, ax, az, bx, bz) { const keep = nav; nav = grid; fremd = true; try { return findPath(ax, az, bx, bz, true); } finally { nav = keep; fremd = false; } }
  // wood: wie stark der Wald diesen Läufer bremst (1 = Mensch, Vieh mehr) – im dichten Wald geht es nur mit BALANCE.wald.slow voran
  const COW_WOOD = 1.4;   // Vieh tut sich im Wald schwerer als Leute
  // Wandstück (kein Tor) an dieser Stelle?
  const wallCell = (x, z) => { const c = cellOf(x, z); return c >= 0 && !!wallId[c] && !!nav[c]; };
  // Viele Wege sind feste Punktfolgen (Saumpfad, Steige, Triebe) und wissen nichts von Palisaden. Führt das nächste Wegstück durch ein
  // Wandstück, wird hier ein Umweg durchs Tor eingefügt. Gibt es keinen (Ring ohne Tor), geht es bis an die Wand – dort hält follow an.
  function umWand(e, path) {
    const p = path[e.pi], dx = p[0] - e.x, dz = p[1] - e.z, d = Math.hypot(dx, dz); if (d < 0.01) return;
    let hit = false; for (let s = 0.6; s <= Math.min(d, 2.6); s += 0.6) if (wallCell(e.x + dx / d * s, e.z + dz / d * s)) { hit = true; break; }
    if (!hit || wallCell(e.x, e.z)) return;
    e.nw = S.t + 1.5;   // nicht in jedem Bild neu suchen
    umweg(e, path);
  }
  // Umweg um das Wandstück vor dem Läufer einfügen (zum nächsten Wegpunkt dahinter); false = es gibt keinen
  function umweg(e, path) {
    let j = e.pi; while (j < path.length - 1 && (wallCell(path[j][0], path[j][1]) || dist2(e.x, e.z, path[j][0], path[j][1]) < 3)) j++;
    const um = findPath(e.x, e.z, path[j][0], path[j][1], true); if (!um || !um.length) return false;
    path.splice(e.pi, j - e.pi + 1, ...um);
    return true;
  }
  // ------------------------------- Zäune ---------------------------------
  // Ein Zaun ist ein Rechteck mit einem Gatter (lokale Koordinaten des Gebäudes): FENCES[typ] = { x0, x1, z0, z1, gate: [gx, gz], gw }.
  // Vieh und Leute kommen nur durchs Gatter hinein und hinaus und gehen sonst außen herum; Feinde (raw) und Wild kümmert er nicht.
  // Ist das Gatter verbaut (Wand, Fels, Haus davor oder dahinter), hält der Zaun niemanden auf. Weitere Zäune meldet ein Modul über Sim.X.FENCES an.
  const FENCES = { weide: { x0: -8.6, x1: 8.6, z0: -6.6, z1: 6.6, gate: [0, 6.6], gw: 1.3 } };
  let fenceList = [];   // zaunC: Zelle liegt im Gehege Nummer n (0 = draußen)
  function buildFences() {
    fenceList = []; zaunC.fill(0);
    for (const b of S.buildings) {
      const f = FENCES[b.type]; if (!f || b.host) continue;
      const G = gatter(f), F = { b, f, G, r: Math.hypot(f.x1 - f.x0, f.z1 - f.z0) / 2 + 3, zu: false, hin: hindernisse(b) }; fenceList.push(F);
      F.zu = [G.out, G.inn].some(q => { const w = localToWorld(b, q[0], q[1]), c = cellOf(w[0], w[1]); return c < 0 || !!nav[c]; });
      if (b.prog < 1 || F.zu) continue;
      const w = rectW(b, [f.x0, f.x1, f.z0, f.z1]); zellen(w, 0, c => { if (inRect(w, [cellX(c), cellZ(c)])) zaunC[c] = fenceList.length; });
    }
  }
  // Führt der Schritt von einer Zelle zur nächsten abseits des Gatters über einen Zaun?
  function zaunSchritt(a, b) { const A = [cellX(a), cellZ(a)], B = [cellX(b), cellZ(b)]; for (const n of [zaunC[a], zaunC[b]]) if (n && zaunQuer(fenceList[n - 1], A, B)) return true; return false; }
  function zaunQuer(F, P, Q, m) {   // m: außen am Zaun entlang so viel Abstand halten (Ecken nicht schneiden)
    const b = F.b, f = F.f; if (F.zu || b.prog < 1 || (dist2(P[0], P[1], b.x, b.z) > F.r && dist2(Q[0], Q[1], b.x, b.z) > F.r && dist2(P[0], P[1], Q[0], Q[1]) < 4)) return false;
    const A = toLocal(b, P[0], P[1]), B = toLocal(b, Q[0], Q[1]), iA = inRect(f, A), iB = inRect(f, B);
    return iA && iB ? false : iA !== iB ? !amGatter(f, A, B, iA) : m ? schneidet(f, A, B, m) : segRect(f, A, B, 0) >= 0;
  }
  // Schneidet die Strecke (ein Ende drinnen, eines draußen) den Zaun am Gatter?
  function amGatter(f, A, B, iA) {
    const O = iA ? B : A, I = iA ? A : B, t = Math.max(0, segRect(f, O, I, 0));
    return Math.hypot(lerp(O[0], I[0], t) - f.gate[0], lerp(O[1], I[1], t) - f.gate[1]) < f.gw;
  }

  // ---------------- Hindernisse: Vorbauten, Anbauten, Tröge ----------------
  // Das Wegegitter kennt nur Grundrisse in 2-m-Zellen. Genauer steht hier, was wirklich im Weg ist: die Grundrisse selbst, ihre Vorbauten (VORBAU),
  // die Anbauten der Einbauten (EINBAU_PLATZ), am Hang die Stützmauer ringsum – und Trog, Leckstein, Unterstand auf der Weide (HINDERNIS).
  // solids = Rechtecke in Weltkoordinaten, solidAt = je Zelle die Rechtecke in der Nähe.
  const rectO = r => ({ x0: r[0], x1: r[1], z0: r[2], z1: r[3] });
  const rectW = (b, r) => { const p = localToWorld(b, r[0], r[2]), q = localToWorld(b, r[1], r[3]); return { x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), z0: Math.min(p[1], q[1]), z1: Math.max(p[1], q[1]) }; };
  const zellen = (r, m, fn) => { for (let j = Math.floor((r.z0 - m + NH) / CELL); j <= Math.floor((r.z1 + m + NH) / CELL); j++) for (let i = Math.floor((r.x0 - m + NH) / CELL); i <= Math.floor((r.x1 + m + NH) / CELL); i++) if (i >= 0 && j >= 0 && i < NN && j < NN) fn(j * NN + i); };
  const stufe = b => { const H = HINDERNIS[b.type]; return H && b.prog >= 1 ? H[Math.min(b.lvl || 0, H.length - 1)] : null; };
  const hindernisse = b => { const H = stufe(b); return H ? H.r.map(rectO) : []; };
  // Anbau an Platz s: rund 2,9 m breit und 1,3 m tief vor der Wand
  const platzRect = (s, w, t) => { const c = Math.cos(s[2]), n = Math.sin(s[2]), P = [[-w, 0], [w, 0], [-w, t], [w, t]].map(p => [s[0] + p[0] * c + p[1] * n, s[1] - p[0] * n + p[1] * c]); return [Math.min(...P.map(p => p[0])), Math.max(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[1]))]; };
  function vorbauten(b) {
    const s = BUILDINGS[b.type].size, X = s[0] / 2, Z = s[1] / 2, vor = Z + 1.2, out = (VORBAU[b.type] || []).slice();
    let P = null; for (let l = b.lvl || 0; l >= 0 && !P; l--) P = EINBAU_PLATZ[l ? b.type + ':' + l : b.type];
    const plaetze = P || [], n = annexesOf(b).length; for (let i = 0; i < Math.min(n, plaetze.length); i++) out.push(platzRect(plaetze[i], 1.45, 1.3));
    // am Hang reicht die Stützmauer (settle in 34_models.js) rundum bis unter alles, was am Boden steht – auch unter noch leere Plätze
    const T = [-X, X, -Z, Z]; for (const r of (VORBAU[b.type] || []).concat(plaetze.map(p => platzRect(p, 1.7, 1.75)))) { T[0] = Math.min(T[0], r[0]); T[1] = Math.max(T[1], r[1]); T[2] = Math.min(T[2], r[2]); T[3] = Math.max(T[3], r[3]); }
    const y0 = Math.max(...[[-X, -Z], [X, -Z], [-X, Z], [X, Z], [0, 0]].map(p => { const w = localToWorld(b, p[0], p[1]); return Terrain.h(w[0], w[1]); })) - 0.1;
    const tief = (ax, az, bx, bz) => { for (let i = 0; i <= 4; i++) { const w = localToWorld(b, lerp(ax, bx, i / 4), lerp(az, bz, i / 4)); if (y0 - Terrain.h(w[0], w[1]) > 0.4) return true; } return false; };
    const t0 = T[0] - 0.25, t1 = T[1] + 0.25, t2 = T[2] - 0.25, t3 = Math.min(T[3] + 0.25, vor);
    if (tief(t0, -Z, t0, Z)) out.push([t0, -X, -Z, Z]); if (tief(t1, -Z, t1, Z)) out.push([X, t1, -Z, Z]); if (tief(-X, t2, X, t2)) out.push([-X, X, t2, -Z]); if (tief(-X, t3, X, t3)) out.push([-X, X, Z, t3]);
    return out;
  }
  function baueHindernisse() {
    solids = []; solidAt = new Map(); tueren = []; navSoft.fill(0);
    for (const b of S.buildings) {
      const def = BUILDINGS[b.type]; if (b.host || def.wall || def.gate || (b.rod && b.rod.left.length)) continue;
      tueren.push(doorOf(b));
      const X = def.size[0] / 2, Z = def.size[1] / 2, L = def.open ? (stufe(b) || { r: [] }).r : [[-X, X, -Z, Z]].concat(vorbauten(b));
      L.forEach((r, i) => {
        const w = rectW(b, r); w.haus = !def.open && !i; solids.push(w);
        zellen(w, 0.6, c => { const l = solidAt.get(c); if (l) l.push(w); else solidAt.set(c, [w]); const x = cellX(c), z = cellZ(c); if (!nav[c] && x > w.x0 - 0.3 && x < w.x1 + 0.3 && z > w.z0 - 0.3 && z < w.z1 + 0.3) navSoft[c] = 8; });
      });
    }
    buildFences();
  }
  const abstand = (r, P) => Math.hypot(Math.max(0, r.x0 - P[0], P[0] - r.x1), Math.max(0, r.z0 - P[1], P[1] - r.z1));
  // Führt die Strecke durch das Rechteck (mit m Abstand, soweit die Enden nicht selbst näher dran sind)? Wer drinsteht oder hineinwill, darf.
  function schneidet(r, A, B, m) {
    if (inRect(r, A) || inRect(r, B)) return false;
    return segRect(r, A, B, 0) >= 0 || segRect(r, A, B, Math.max(0, Math.min(m, abstand(r, A) - 0.02, abstand(r, B) - 0.02))) >= 0;
  }
  // alle Rechtecke, die der Strecke im Weg stehen
  function imWeg(ax, az, bx, bz, eins) {
    const d = dist2(ax, az, bx, bz), n = Math.max(1, Math.ceil(d / 0.9)), A = [ax, az], B = [bx, bz], out = []; qid++;
    if (solids.length) for (let i = 0; i <= n; i++) {
      const l = solidAt.get(cellOf(lerp(ax, bx, i / n), lerp(az, bz, i / n))); if (!l) continue;
      for (const r of l) if (r.q !== qid) { r.q = qid; if (schneidet(r, A, B, 0.3)) { out.push(r); if (eins) return out; } }
    }
    return out;
  }
  // Streift die Strecke ein Wandstück? follow hält davor an – deshalb feiner geprüft als in lineForest
  function anWand(ax, az, bx, bz) { if (!wallN || wallCell(ax, az)) return false; const n = Math.ceil(dist2(ax, az, bx, bz) / 0.15); for (let i = 1; i <= n; i++) if (wallCell(lerp(ax, bx, i / n), lerp(az, bz, i / n))) return true; return false; }
  function quer(ax, az, bx, bz) {
    if (anWand(ax, az, bx, bz) || imWeg(ax, az, bx, bz, true).length) return true;
    for (const F of fenceList) if (zaunQuer(F, [ax, az], [bx, bz], 0.4)) return true;
    return false;
  }
  // Kürzester Weg von P nach Q über die Ecken der Rechtecke R (m Abstand); ok(Punkt) = dort darf man gehen. [] = frei, null = es gibt keinen
  function eckenweg(R, P, Q, m, ok) {
    const frei = (A, B) => !R.some(r => schneidet(r, A, B, m - 0.2)); if (frei(P, Q)) return [];
    const N = [P, Q]; for (const r of R) for (const q of [[r.x0 - m, r.z0 - m], [r.x1 + m, r.z0 - m], [r.x1 + m, r.z1 + m], [r.x0 - m, r.z1 + m]]) if (!R.some(o => abstand(o, q) < 0.25) && ok(q)) N.push(q);
    const D = N.map(() => 1e9), V = N.map(() => -1), zu = []; D[0] = 0;
    for (;;) {
      let k = -1; for (let i = 0; i < N.length; i++) if (!zu[i] && D[i] < 1e9 && (k < 0 || D[i] < D[k])) k = i;
      if (k < 0) return null; if (k === 1) break; zu[k] = 1;
      for (let i = 1; i < N.length; i++) { const d = D[k] + Math.hypot(N[i][0] - N[k][0], N[i][1] - N[k][1]); if (!zu[i] && d < D[i] && frei(N[k], N[i])) { D[i] = d; V[i] = k; } }
    }
    const L = []; for (let i = V[1]; i > 0; i = V[i]) L.unshift(N[i]); return L;
  }
  // Punkt aus den Rechtecken R heraus auf die nächste Seite schieben (m Abstand); ok wie oben
  function heraus(R, P, m, ok) {
    const nah = q => R.some(r => abstand(r, q) < m - 0.01); if (!nah(P)) return P;
    let best = null, bd = 1e9;
    for (const r of R) for (const q of [[r.x0 - m, P[1]], [r.x1 + m, P[1]], [P[0], r.z0 - m], [P[0], r.z1 + m], [r.x0 - m, r.z0 - m], [r.x1 + m, r.z0 - m], [r.x1 + m, r.z1 + m], [r.x0 - m, r.z1 + m]]) {
      const d = Math.hypot(q[0] - P[0], q[1] - P[1]); if (d < bd && !nah(q) && ok(q)) { bd = d; best = q; }
    }
    return best || P;
  }
  const begehbar = q => { const c = cellOf(q[0], q[1]); return c >= 0 && !nav[c] && navWater[c] < 2; };
  // Letzter Schliff am Weg: Ecken, die das Gitter nicht sieht, außen herum; und niemand bleibt in einem Vorbau stehen (außer vor einer Tür)
  function putzen(ax, az, path) {
    const e = path[path.length - 1], l = solidAt.get(cellOf(e[0], e[1]));
    if (l && !tueren.some(d => dist2(d[0], d[1], e[0], e[1]) < 0.1)) { const q = heraus(l, e, 0.3, begehbar); if (q !== e && dist2(q[0], q[1], e[0], e[1]) < 4 && !fenceList.some(F => zaunQuer(F, e, q))) path[path.length - 1] = q; }
    // auch nicht auf der Zaunlinie: einen halben Meter hinein oder hinaus
    for (const F of fenceList) {
      if (F.zu || F.b.prog < 1) continue;
      const E = path[path.length - 1], f = F.f, P = toLocal(F.b, E[0], E[1]), w = 0.5; if (Math.hypot(P[0] - f.gate[0], P[1] - f.gate[1]) < f.gw) continue;
      const da = abstand(f, P), q = inRect(f, P) ? [clamp(P[0], f.x0 + w, f.x1 - w), clamp(P[1], f.z0 + w, f.z1 - w)] : da < w ? vomZaun(f, P) : P;
      if (q[0] !== P[0] || q[1] !== P[1]) { const g = localToWorld(F.b, q[0], q[1]); if (begehbar(g)) path[path.length - 1] = g; }
    }
    let A = [ax, az];
    for (let i = 0; i < path.length; i++) {
      const B = path[i]; let R = imWeg(A[0], A[1], B[0], B[1]);
      if (R.length) {
        // die Nachbarn mitnehmen (Haus hinter dem Vorbau), sonst führte der Umweg um das eine durch das andere
        const N = new Set(R); for (const r of R) zellen(r, 1, c => { for (const o of solidAt.get(c) || []) N.add(o); });
        const L = eckenweg([...N], A, B, 0.6, begehbar);
        if (L && L.length && !fenceList.some(F => { let p = A; return L.concat([B]).some(q => { const z = zaunQuer(F, p, q); p = q; return z; }); }) && !L.concat([B]).some((q, k) => { const p = k ? L[k - 1] : A; return anWand(p[0], p[1], q[0], q[1]); })) { path.splice(i, 0, ...L); i += L.length; }
      }
      A = B;
    }
    return path;
  }
  // Wer in einem Hindernis der Weide steht (alter Spielstand, eben ausgebaut), geht gleich heraus; wer gerade hineinwill, bekommt einen Platz daneben
  function raeumen() {
    for (const F of fenceList) if (F.hin.length && F.b.prog >= 1) for (const c of S.cows) {
      if (c.state !== 'graze' && c.state !== 'wait') continue;
      if (c.moving) {   // auch wer unterwegs zum Melken angehalten wurde
        const n = c.path ? c.path.length - 1 : -1; if (n < 0) continue;
        const Z = toLocal(F.b, c.path[n][0], c.path[n][1]), z = F.hin.some(r => inRect(r, Z)) ? heraus(F.hin, Z, KUH_FREI, innen(F.f, 1.4)) : Z; if (z !== Z) c.path[n] = localToWorld(F.b, z[0], z[1]);
        continue;
      }
      if (c.state === 'wait') continue;
      const P = toLocal(F.b, c.x, c.z); if (!F.hin.some(r => inRect(r, P))) continue;
      const q = heraus(F.hin, P, KUH_FREI, innen(F.f, 1.4)); if (q !== P) { c.path = [localToWorld(F.b, q[0], q[1])]; c.pi = 0; c.moving = true; c.t = 7; }
    }
  }
  const KUH_FREI = 1.25, innen = (f, m) => q => q[0] > f.x0 + m && q[0] < f.x1 - m && q[1] > f.z0 + m && q[1] < f.z1 - m;   // so viel Platz braucht eine Kuh, die irgendwie herum dasteht
  // Standplatz im Gehege: Punkt (Welt) aus allem herausgeschoben, was dort steht
  function freierPlatz(b, x, z, m, rand) {
    const f = FENCES[b.type], R = hindernisse(b); if (!f) return [x, z];
    const P = toLocal(b, x, z), K = [clamp(P[0], f.x0 + rand, f.x1 - rand), clamp(P[1], f.z0 + rand, f.z1 - rand)], q = heraus(R, K, m, innen(f, rand - 0.01));
    return q[0] === P[0] && q[1] === P[1] ? [x, z] : localToWorld(b, q[0], q[1]);
  }
  for (const ev of ['building:done', 'building:upgraded', 'building:add']) Bus.on(ev, b => { if (!S || !S.buildings.includes(b) || BUILDINGS[b.type].wall || BUILDINGS[b.type].gate) return; baueHindernisse(); if (HINDERNIS[b.type]) raeumen(); });
  const toLocal = (b, x, z) => { const a = b.rot * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), dx = x - b.x, dz = z - b.z; return [dx * c - dz * s, dx * s + dz * c]; };
  // Schnitt der Strecke P→Q mit dem Rechteck (um m erweitert): Parameter des Eintritts oder -1
  function segRect(f, P, Q, m) {
    let t0 = 0, t1 = 1;
    for (let k = 0; k < 2; k++) {
      const d = Q[k] - P[k], lo = (k ? f.z0 : f.x0) - m, hi = (k ? f.z1 : f.x1) + m;
      if (Math.abs(d) < 1e-9) { if (P[k] <= lo || P[k] >= hi) return -1; continue; }
      let a = (lo - P[k]) / d, b = (hi - P[k]) / d; if (a > b) { const t = a; a = b; b = t; }
      t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 >= t1) return -1;
    }
    return t0;
  }
  const inRect = (f, P) => P[0] > f.x0 && P[0] < f.x1 && P[1] > f.z0 && P[1] < f.z1;
  // Punkt draußen im Randstreifen (näher als 0,3 m am Zaun): derselbe Punkt, 0,45 m vom Zaun abgerückt – sonst der Punkt selbst
  function vomZaun(f, P) {
    const m = 0.3, w = 0.45;
    if (P[0] <= f.x0 - m || P[0] >= f.x1 + m || P[1] <= f.z0 - m || P[1] >= f.z1 + m || inRect(f, P)) return P;
    return [P[0] <= f.x0 ? f.x0 - w : P[0] >= f.x1 ? f.x1 + w : P[0], P[1] <= f.z0 ? f.z0 - w : P[1] >= f.z1 ? f.z1 + w : P[1]];
  }
  // außen herum von P nach Q (beide draußen): Eckpunkte, über die der Weg den Zaun nicht schneidet
  function aussenrum(f, P, Q) {
    // Steht einer der beiden dicht am Zaun (im Randstreifen), gilt von dort jede Strecke als „durch den Zaun“ und es fände sich kein Umweg –
    // die Kuh ginge quer durch. Deshalb erst einen Schritt vom Zaun weg (bzw. zuletzt einen hin) und von dort außen herum.
    if (segRect(f, P, Q, 0) < 0 && segRect(f, P, Q, 0.3) < 0) return [];
    const P2 = vomZaun(f, P), Q2 = vomZaun(f, Q);
    if (P2 !== P || Q2 !== Q) {
      if (segRect(f, P, Q, 0) < 0) return [];   // am Zaun entlang, ohne ihn zu schneiden
      const L = aussenrum(f, P2, Q2); if (P2 !== P) L.unshift(P2); if (Q2 !== Q) L.push(Q2); return L;
    }
    const m = 1.0, C = [[f.x0 - m, f.z0 - m], [f.x1 + m, f.z0 - m], [f.x1 + m, f.z1 + m], [f.x0 - m, f.z1 + m]], frei = (A, B) => segRect(f, A, B, 0.3) < 0;
    let best = null, bl = 1e9; const len = L => { let d = 0, a = P; for (const q of L.concat([Q])) { d += Math.hypot(q[0] - a[0], q[1] - a[1]); a = q; } return d; };
    for (let i = 0; i < 4; i++) {
      if (frei(P, C[i]) && frei(C[i], Q)) { const l = len([C[i]]); if (l < bl) { bl = l; best = [C[i]]; } }
      for (const j of [(i + 1) % 4, (i + 3) % 4]) if (frei(P, C[i]) && frei(C[j], Q)) { const l = len([C[i], C[j]]); if (l < bl) { bl = l; best = [C[i], C[j]]; } }
    }
    if (best) return best;
    for (let i = 0; i < 4; i++) for (const dir of [1, 3]) { const L = [C[i], C[(i + dir) % 4], C[(i + 2 * dir) % 4]]; if (frei(P, L[0]) && frei(L[2], Q)) { const l = len(L); if (l < bl) { bl = l; best = L; } } }
    return best || [];
  }
  // Gatter: Punkt davor (draußen) und dahinter (drinnen)
  function gatter(f) {
    const g = f.gate, n = Math.abs(g[1] - f.z1) < 0.01 ? [0, 1] : Math.abs(g[1] - f.z0) < 0.01 ? [0, -1] : Math.abs(g[0] - f.x1) < 0.01 ? [1, 0] : [-1, 0];
    return { out: [g[0] + n[0] * 1.4, g[1] + n[1] * 1.4], inn: [g[0] - n[0] * 1.2, g[1] - n[1] * 1.2] };
  }
  function umZaun(e, path) {
    // Höchstens ein paar Umwege je Weg: Liegen Zäune so dicht, dass der Umweg um den einen durch den anderen führt, soll niemand
    // zwischen zwei Gattern pendeln – dann geht es eben einmal quer. (path.zn ist kein Listenelement und wird nicht gespeichert.)
    if (path.zn >= 8) return;
    const p = path[e.pi];
    for (const F of fenceList) {
      const b = F.b, f = F.f; if (F.zu || b.prog < 1 || (dist2(e.x, e.z, b.x, b.z) > F.r && dist2(p[0], p[1], b.x, b.z) > F.r && dist2(e.x, e.z, p[0], p[1]) < 4)) continue;
      const A = toLocal(b, e.x, e.z), B = toLocal(b, p[0], p[1]), iA = inRect(f, A), iB = inRect(f, B);
      let L;
      const G = F.G, hin = F.hin.length && F.hin.some(r => schneidet(r, A, B, 0.45));
      if (iA && iB) {   // drinnen: um Trog, Leckstein und Unterstand herum
        if (!hin || path.hn >= 12 || !(L = eckenweg(F.hin, A, B, 0.7, innen(f, 0.3))) || !L.length) continue;
        path.hn = (path.hn || 0) + 1; path.splice(e.pi, 0, ...L.map(q => localToWorld(b, q[0], q[1]))); return;
      }
      if (iA !== iB) {
        // einmal über den Zaun: nur am Gatter erlaubt
        if (amGatter(f, A, B, iA)) {
          if (!hin) continue;
          L = iA ? [G.inn, G.out] : [G.inn];   // durchs Gatter, aber nicht schnurgerade durch den Trog dahinter
          if (Math.hypot(A[0] - G.inn[0], A[1] - G.inn[1]) < 0.3) continue;
        } else {
        // kommt man außen gar nicht ans Gatter (Wand ohne Tor dazwischen), geht es über den Zaun
        const o = localToWorld(b, G.out[0], G.out[1]), w = iA ? p : [e.x, e.z]; if (wandTrennt(w[0], w[1], o[0], o[1])) continue;
        L = iA ? [G.inn, G.out].concat(aussenrum(f, G.out, B)) : aussenrum(f, A, G.out).concat([G.out, G.inn]);
        if (iA && Math.hypot(A[0] - G.inn[0], A[1] - G.inn[1]) < 0.3) L.shift();
        if (!iA && Math.hypot(A[0] - G.out[0], A[1] - G.out[1]) < 0.3) L.splice(L.length - 2, 1);
        // Schon im Gatter: weiter hindurch, nicht erst zurück (wer jeden Takt mit frischem Weg geht, pendelte sonst davor hin und her)
        else if (Math.hypot(A[0] - f.gate[0], A[1] - f.gate[1]) < 1.45 && amGatter(f, A, iA ? G.out : G.inn, iA)) L = iA ? [G.out].concat(aussenrum(f, G.out, B)) : [G.inn];
        }
      } else { if (segRect(f, A, B, 0) < 0) continue; L = aussenrum(f, A, B); }
      while (L.length && Math.hypot(L[0][0] - A[0], L[0][1] - A[1]) < 0.25) L.shift();   // nichts einfügen, wo man schon steht
      if (!L.length) continue;
      path.zn = (path.zn || 0) + 1;
      const W = L.map(q => localToWorld(b, q[0], q[1])), end = W[W.length - 1];
      // Steht außen etwas im Weg (Haus, Wand, Fels dicht am Zaun), sucht die Wegsuche den Umweg
      if (W.some(q => !begehbar(q)) && begehbar(p)) { const um = findPath(e.x, e.z, iA !== iB ? end[0] : p[0], iA !== iB ? end[1] : p[1], true); if (um && um.length) { path.splice(e.pi, iA !== iB ? 0 : 1, ...um); return; } }
      path.splice(e.pi, 0, ...W);
      return;
    }
  }
  // raw: Wegstücke nicht um Palisaden und Zäune herumführen (Feinde – sie brechen durch oder haben ihr eigenes Wegegitter)
  function follow(e, path, speed, dt, wood, raw) {
    if (wallN && !raw && e.pi < path.length && !(e.nw > S.t)) umWand(e, path);
    if (fenceList.length && !raw && e.pi < path.length) umZaun(e, path);
    const fc = cellOf(e.x, e.z), fo = fc >= 0 ? WF[navForest[fc]] : 0;
    if (fo && BALANCE.wald) speed *= Math.max(0.3, 1 - fo * (1 - BALANCE.wald.slow) * (wood || 1));
    let rem = speed * dt;
    const wand = wallN && !raw;
    while (rem > 0 && e.pi < path.length) {
      const p = path[e.pi], dx = p[0] - e.x, dz = p[1] - e.z, d = Math.hypot(dx, dz);
      // Vor einem Wandstück ist Schluss (Ring ohne Tor, Weg ohne Umweg): Der Weg endet hier (path.cut). Wer schon in einem steht (alter
      // Spielstand, Wand über ihm gebaut), darf heraus.
      if (wand && d > 0 && wallCell(d <= rem ? p[0] : e.x + dx / d * rem, d <= rem ? p[1] : e.z + dz / d * rem) && !wallCell(e.x, e.z)) {
        // erst noch einmal einen Umweg suchen (ein alter Weg, über den inzwischen eine Wand gebaut wurde; ein Wegstück, das die Vorausschau nicht sah)
        if (!(path.um >= 4) && umweg(e, path)) { path.um = (path.um || 0) + 1; continue; }
        path.length = e.pi; path.cut = true; break;
      }
      if (d <= rem) { e.x = p[0]; e.z = p[1]; rem -= d; e.pi++; }
      else { e.x += dx / d * rem; e.z += dz / d * rem; e.hd = Math.atan2(dx, dz); rem = 0; }
    }
    return e.pi >= path.length;
  }
  // Saumpfad vom Tal herauf, danach normaler Weg zum Ziel
  function trailFromValley(tx, tz, luft) {
    const pts = [];
    for (let z = VALLEY.z - 5; z > 15; z -= 5) pts.push([Terrain.pathX(z), z]);
    const l = pts[pts.length - 1];
    return pts.concat(findPath(l[0], l[1], tx, tz, false, luft));
  }

  // ------------------------------ Gebäude-Geometrie ------------------------
  function rectOf(type, x, z, rot) {
    const s = BUILDINGS[type].size, w = rot & 1 ? s[1] : s[0], d = rot & 1 ? s[0] : s[1];
    return { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 };
  }
  function localToWorld(b, lx, lz) {
    const a = b.rot * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
    return [b.x + lx * c + lz * s, b.z - lx * s + lz * c];
  }
  const getB = id => S.buildings.find(b => b.id === id);
  // Eingebaute Betriebe (b.host) haben keinen eigenen Grundriss: ihr Eingang ist der des Wirtsgebäudes
  const doorOf = b => { const h = (b.host && getB(b.host)) || b; return localToWorld(h, 0, BUILDINGS[h.type].size[1] / 2 + 1.5); };
  // Eigenschaft eines Gebäudes unter Berücksichtigung seiner Ausbaustufe (b.lvl)
  function prop(b, key) {
    const d = BUILDINGS[b.type];
    let v = d[key];
    // Einbauten sind etwas kleiner als das eigene Gebäude (BUILDINGS.x.annex = { kennwert: wert }) – erst im voll ausgebauten Haus haben sie die volle Größe
    if (b.host && d.annex && d.annex[key] !== undefined) { const h = getB(b.host); if (d.annexFixed || !h || (h.lvl || 0) < (BUILDINGS[h.type].levels || []).length) return d.annex[key]; }   // annexFixed: bleibt immer klein (Stallteil im Wohnhaus)
    for (let l = Math.min(b.lvl || 0, (d.levels || []).length); l > 0; l--) if (d.levels[l - 1][key] !== undefined) { v = d.levels[l - 1][key]; break; }
    return typeof v === 'function' ? v(b) : v;   // ein Kennwert darf vom Standort abhängen (z. B. Wasserrad nur am Bach)
  }
  // Wohnlichkeit eines Hauses: Betriebe im Wohnhaus (Einbauten) stören ein wenig – je Einbau annexNoise Punkte (× BUILDINGS.einbau.noise)
  // Eine Kammer unter fremdem Dach (Einbau mit housing) ist so wohnlich, wie ihr Wirtsgebäude es zulässt (BUILDINGS.wirt.roomComfort: Stallgeruch, Gaststube …).
  function comfortOf(h) {
    let c = prop(h, 'comfort'); const n = prop(h, 'annexNoise');
    if (h.host) { const w = getB(h.host); if (w) c += BUILDINGS[w.type].roomComfort || 0; }
    if (n) for (const q of S.buildings) if (q.host === h.id && q.prog >= 1) { const k = BUILDINGS[q.type].noise; c -= n * (k === undefined ? 1 : k); }
    return Math.max(20, c);
  }
  const getA = id => S.agents.find(a => a.id === id);
  const done = b => b && b.prog >= 1;
  const builtOf = type => S.buildings.filter(b => b.type === type && b.prog >= 1);
  function nearestB(type, x, z) {
    let best = null, bd = 1e9;
    for (const b of S.buildings) if (b.type === type && b.prog >= 1) { const d = dist2(b.x, b.z, x, z); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  // Lagerstelle: der nächstgelegene Almmittelpunkt (Almhaus oder Almhütte – BUILDINGS.x.almCenter). Die Waren sind ein gemeinsamer
  // Vorrat, geholt und geschlafen wird aber dort, wo es am nächsten ist; das eigene Bachufer geht vor (der Weg über die Brücke ist weit).
  function depot(x, z) {
    let best = null, bd = 1e9; const west = x < Terrain.streamX(z);
    for (const b of S.buildings) {
      if (b.prog < 1 || !(BUILDINGS[b.type].almCenter || b.type === 'almhaus')) continue;
      const d = dist2(b.x, b.z, x, z) + ((b.x < Terrain.streamX(b.z)) === west ? 0 : 60); if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  function rebuildNav() {
    nav.set(navStatic); navOpen.set(navStatic); if (wallN) wallId.fill(0); wallN = 0;
    for (const b of S.buildings) {
      const def = BUILDINGS[b.type];
      if (def.open || b.host || (b.rod && b.rod.left.length)) continue;   // ein Bauplatz, der noch gerodet wird, ist begehbar
      const bar = def.wall || def.gate; if (bar) wallN++;   // Wandstücke sperren alle, Tore nur die Feinde
      const r = rectOf(b.type, b.x, b.z, b.rot);
      for (let z = r.z0 - 0.6; z <= r.z1 + 0.6; z += 1) for (let x = r.x0 - 0.6; x <= r.x1 + 0.6; x += 1) {
        const c = cellOf(x, z); if (c < 0) continue;
        const cx = cellX(c), cz = cellZ(c);
        if (!(cx > r.x0 - 0.3 && cx < r.x1 + 0.3 && cz > r.z0 - 0.3 && cz < r.z1 + 0.3)) continue;
        if (bar) { if (!wallId[c]) wallId[c] = b.id; if (!def.gate) nav[c] = 1; } else { nav[c] = 1; navOpen[c] = 1; }
      }
    }
    navFoe.set(nav);
    if (wallN) for (let c = 0; c < wallId.length; c++) if (wallId[c]) navFoe[c] = 1;
    comp = compOpen = null;
    baueHindernisse();
  }

  function canAfford(type) {
    const c = BUILDINGS[type].cost || {};
    return Object.keys(c).every(k => (S.res[k] || 0) >= c[k]);
  }
  // Liefert { ok, why } – und, wenn gebaut werden darf, aber erst gerodet werden muss, zusätzlich note (Hinweis, kein Verbot) und trees
  function canPlace(type, x, z, rot, opt) {
    const v = canPlaceRaw(type, x, z, rot, opt);
    if (v.ok && HOOKS.clearSite.length) {
      const def = BUILDINGS[type], px = def.grid ? gridSnap(x) : x, pz = def.grid ? gridSnap(z) : z, r = rectOf(type, px, pz, rot), m = siteMargin(def);
      const n = treesIn(r.x0 - m, r.z0 - m, r.x1 + m, r.z1 + m).length;
      if (n) return Object.assign({}, v, { trees: n, note: `Bauplatz im Wald: ${n === 1 ? 'ein Baum wird' : n + ' Bäume werden'} zuerst gefällt` });
    }
    // placeNote-Haken: Hinweis zu einem erlaubten Bauplatz (kein Verbot) – z. B. wie ergiebig ein Steinbruch an dieser Stelle wäre
    if (v.ok) for (const h of HOOKS.placeNote) { const t = h(type, x, z, rot); if (t) return Object.assign({}, v, { note: t }); }
    return v;
  }
  const siteMargin = def => def.open || def.wall || def.gate ? 0.5 : 1.6;
  function canPlaceRaw(type, x, z, rot, opt) {
    const def = BUILDINGS[type], wl = !!(def.wall || def.gate);
    if (def.grid) { x = gridSnap(x); z = gridSnap(z); }
    const r = rectOf(type, x, z, rot);
    // Module können die Platzierung entscheiden: { ok, why } = endgültig (auch Erlaubnis, z. B. Brücke im Bach), nichts = Standardprüfung
    for (const h of HOOKS.canPlace) { const v = h(type, x, z, rot, r, opt); if (v) return typeof v === 'string' ? { ok: false, why: v } : v; }
    let hmin = 1e9, hmax = -1e9;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
      const px = lerp(r.x0, r.x1, i / 4), pz = lerp(r.z0, r.z1, j / 4);
      if (!Terrain.inPlay(px, pz) || Math.hypot(px, pz) > Terrain.PLAY_R - 4) return { ok: false, why: 'Zu weit draußen' };
      if (Terrain.isWater(px, pz)) return { ok: false, why: 'Nicht im Bach' };
      const h = Terrain.h(px, pz); hmin = Math.min(hmin, h); hmax = Math.max(hmax, h);
    }
    if (hmax - hmin > (def.open ? 5 : 2.6)) return { ok: false, why: 'Gelände zu steil' };
    const fake = { type, x, z, rot }, myDoor = doorOf(fake);
    for (const b of S.buildings) {
      if (b.host) continue;
      // Wandstücke und Tore stoßen lückenlos aneinander und dürfen dicht an Hauswände heran (ein Eingang haben sie nicht)
      const bd = BUILDINGS[b.type], bw = !!(bd.wall || bd.gate), m = wl && bw ? -0.05 : (wl || bw) && !bd.open && !def.open ? (wl ? -1 : 0) : 1.2;
      const o = rectOf(b.type, b.x, b.z, b.rot);
      if (r.x0 < o.x1 + m && r.x1 > o.x0 - m && r.z0 < o.z1 + m && r.z1 > o.z0 - m) return { ok: false, why: wl && bw ? 'Hier steht schon ein Wandstück' : 'Zu nah an einem Gebäude' };
      if (bw) continue;
      const d = doorOf(b);
      if (d[0] > r.x0 - 1 && d[0] < r.x1 + 1 && d[1] > r.z0 - 1 && d[1] < r.z1 + 1) return { ok: false, why: 'Versperrt einen Eingang' };
      if (!wl && myDoor[0] > o.x0 - 1 && myDoor[0] < o.x1 + 1 && myDoor[1] > o.z0 - 1 && myDoor[1] < o.z1 + 1) return { ok: false, why: 'Eingang ist versperrt' };
    }
    for (const b of World.bushes) if (b.x > r.x0 - 1.5 && b.x < r.x1 + 1.5 && b.z > r.z0 - 1.5 && b.z < r.z1 + 1.5) return { ok: false, why: 'Hier wächst Holunder' };
    const dc = cellOf(myDoor[0], myDoor[1]);
    if (wl) return { ok: true, why: '' };
    if (dc < 0 || navStatic[dc] || Terrain.isWater(myDoor[0], myDoor[1])) return { ok: false, why: 'Eingang nicht erreichbar' };
    return { ok: true, why: '' };
  }
  function place(type, x, z, rot, opt = {}) {
    const def = BUILDINGS[type];
    if (def.annexOnly) return null;   // gibt es nur als Einbau (Sim.addAnnex)
    if (def.grid) { x = gridSnap(x); z = gridSnap(z); }
    if (!opt.free) {
      if (!canAfford(type) || !canPlace(type, x, z, rot).ok) return null;
      for (const k in def.cost) S.res[k] -= def.cost[k];
    }
    const b = { id: S.nextId++, type, x, z, rot, prog: opt.instant ? 1 : 0, worker: null };
    if (def.slots) b.slots = [];
    if (type === 'stall') { b.shelter = false; b.milk = 0; }
    S.buildings.push(b);
    const r = rectOf(type, x, z, rot), m = siteMargin(def);
    // Bäume auf dem Bauplatz: kostenlos/sofort gesetzte Gebäude (Startaufstellung, Missionen, Tests) räumen sie gleich weg; sonst werden
    // die stehenden Bäume markiert (b.rod) und der Bau beginnt erst, wenn sie gefällt sind (Modul Wald, 2d_wald.js).
    const mark = [];
    for (const i of treesIn(r.x0 - m, r.z0 - m, r.x1 + m, r.z1 + m, k => S.trees[k] !== -1)) {
      if (S.trees[i] === undefined && !opt.instant && HOOKS.clearSite.length) { mark.push(i); continue; }
      delete S.holds[i]; S.trees[i] = -1; Bus.emit('tree:clear', i);
    }
    if (mark.length) { b.rod = { n: mark.length, left: mark, t: 0 }; for (const h of HOOKS.clearSite) h(b); }
    rebuildNav();
    Bus.emit('building:add', b);
    if (b.prog >= 1) Bus.emit('building:done', b);
    return b;
  }
  // ---- Ausbau: Stufen (mehr Betten statt mehr Häuser) und Einbauten (Betrieb im Haus statt eigenes Gebäude) ----
  // Einbauten (b.host) lassen sich nicht ausbauen: Wer den größeren Kessel will, braucht ein eigenes Gebäude
  // Eine Stufe mit when(S, b) gibt es erst, wenn die Funktion wahr liefert (z. B. Steinstufen erst mit freigeschaltetem Steinbruch)
  const nextLevel = b => { const n = (!b.host && (BUILDINGS[b.type].levels || [])[b.lvl || 0]) || null; return n && n.when && !n.when(S, b) ? null : n; };
  const affordable = c => Object.keys(c || {}).every(k => (S.res[k] || 0) >= c[k]);
  function upgrade(id) {
    const b = getB(id), n = b && nextLevel(b);
    if (!n || b.prog < 1 || b.up || !affordable(n.cost)) return false;
    for (const k in n.cost) S.res[k] -= n.cost[k];
    b.up = n.time || 10;   // während des Umbaus bleibt das Haus bewohnbar und der Betrieb läuft weiter
    Bus.emit('building:upgrading', b);
    return true;
  }
  const annexesOf = b => S.buildings.filter(q => q.host === b.id);
  // Ein Einbau kostet etwas mehr als das eigene Gebäude (Umbau im Bestand): Faktor BUILDINGS.x.annexCost, sonst ANNEX_COST
  const ANNEX_COST = 1.25;
  function annexCost(type) {
    const d = BUILDINGS[type], k = d.annexCost === undefined ? ANNEX_COST : d.annexCost, out = {};
    for (const r in d.cost || {}) out[r] = Math.ceil(d.cost[r] * k);
    return out;
  }
  // unlockWith: gilt als freigeschaltet, sobald es das genannte Gebäude ist (die Kammer kommt mit der Wohnhütte)
  const isUnlocked = t => S.unlocked.includes(t) || (!!BUILDINGS[t].unlockWith && S.unlocked.includes(BUILDINGS[t].unlockWith));
  // Warum sich ein Betrieb gerade nicht in ein Haus einbauen lässt ('' = geht)
  function annexBlock(hostId, type) {
    const b = getB(hostId), d = BUILDINGS[type];
    if (!b || !d || d.future) return 'Das gibt es nicht.';
    if (b.host) return 'Ein Einbau nimmt selbst keine Einbauten auf.';
    if (!d.annexOf || !d.annexOf.includes(b.type)) return `${d.name} lässt sich hier nicht einbauen.`;
    if (b.prog < 1) return 'Das Haus ist noch nicht fertig.';
    const slots = prop(b, 'annexSlots') || 0;
    if (!slots) return nextLevel(b) ? 'Hier ist noch kein Platz – erst ausbauen.' : 'Hier ist kein Platz für Einbauten.';
    if (!isUnlocked(type)) return `${d.name} ist noch nicht freigeschaltet.`;
    const from = d.annexFrom && d.annexFrom[b.type]; if (from && (b.lvl || 0) < from) return `Erst im ausgebauten Haus (${BUILDINGS[b.type].levels[from - 1].name}).`;
    if (slots - annexesOf(b).length <= 0) return nextLevel(b) ? 'Kein Platz mehr im Haus – erst ausbauen' : 'Kein Platz mehr im Haus';
    if (!affordable(annexCost(type))) return 'Zu wenig Baumaterial';
    return '';
  }
  // Welche Betriebe sich in b einbauen lassen: [{ type, ok, why, cost }] – nur Freigeschaltetes
  function annexOptions(b) {
    const out = [];
    if (b.prog < 1 || b.host || !prop(b, 'annexSlots')) return out;
    for (const t of BUILD_ORDER) {
      const d = BUILDINGS[t]; if (!d || !d.annexOf || !d.annexOf.includes(b.type) || !isUnlocked(t)) continue;
      const why = annexBlock(b.id, t); out.push({ type: t, ok: !why, why, cost: annexCost(t) });
    }
    return out;
  }
  function addAnnex(hostId, type) {
    const h = getB(hostId);
    if (!h || annexBlock(hostId, type)) return null;
    const def = BUILDINGS[type], cost = annexCost(type);
    for (const k in cost) S.res[k] -= cost[k];
    const b = { id: S.nextId++, type, x: h.x, z: h.z, rot: h.rot, prog: 0, worker: null, host: h.id };
    if (def.slots) b.slots = [];
    if (type === 'stall') { b.shelter = false; b.milk = 0; }
    S.buildings.push(b); Bus.emit('building:add', b);
    return b;
  }
  // Zustand eines Gebäudes: b.hp fehlt oder 1 = heil; unter 0.5 steht der Betrieb still; bei 0 ist es zerstört
  const hpOf = b => b.hp === undefined ? 1 : b.hp;
  // Ein eingebauter Betrieb (b.host) steht mit seinem Haus still: in einer Ruine wird weder gekäst noch gekocht
  const usable = b => !!b && b.prog >= 1 && hpOf(b) >= 0.5 && (!b.host || usable(getB(b.host)));
  function damage(id, amount, cause) {
    const b = getB(id); if (!b || amount <= 0) return false;
    const tough = prop(b, 'tough'); if (tough !== undefined) amount *= tough;   // gemauerte Ausbaustufen nehmen weniger Schaden
    if (amount <= 0) return false;
    b.hp = Math.max(0, hpOf(b) - amount);
    Bus.emit('building:damaged', b, cause);
    if (b.hp > 0) { if (b.hp < 0.5) for (const q of [b].concat(annexesOf(b))) for (const a of crewOf(q)) freeAgent(a); return true; }   // auch die Leute in den Einbauten
    if (BUILDINGS[b.type].fixed) { b.hp = 0.05; return true; }   // Almhaus, Kapelle und Stadel bleiben als Ruine stehen
    Bus.emit('building:destroyed', b, cause);
    demolish(id, true);
    return true;
  }
  // Was in einem Gebäude steckt: Baukosten samt aller erreichten Ausbaustufen (danach richtet sich die Reparatur)
  function worth(b) {
    const d = BUILDINGS[b.type], out = Object.assign({}, d.cost || { bretter: 8 });
    for (let l = 0; l < Math.min(b.lvl || 0, (d.levels || []).length); l++) for (const k in d.levels[l].cost || {}) out[k] = (out[k] || 0) + d.levels[l].cost[k];
    return out;
  }
  function repairCost(b) {
    const c = worth(b), out = {};
    // Waren mit RES.x.repair === false (Stein) werden bei Reparaturen nie fällig: Die Blöcke liegen noch da, gebraucht werden nur Holz und Hände.
    // So kann kein Steinbau in eine Sackgasse führen, wenn gerade kein Stein da ist; bliebe gar nichts übrig, kostet es ein Brett.
    for (const k in c) if (!RES[k] || RES[k].repair !== false) out[k] = Math.max(1, Math.ceil(c[k] * (1 - hpOf(b)) * 0.6));
    if (!Object.keys(out).length) out.bretter = 1;
    return out;
  }
  function repair(id) {
    const b = getB(id); if (!b || hpOf(b) >= 1) return false;
    const c = repairCost(b);
    if (!Object.keys(c).every(k => (S.res[k] || 0) >= c[k])) return false;
    for (const k in c) S.res[k] -= c[k];
    delete b.hp; S.jobT = 0;
    Bus.emit('building:repaired', b);
    return true;
  }
  function demolish(id, destroyed) {
    const b = getB(id); if (!b || (BUILDINGS[b.type].fixed && !destroyed)) return false;
    const def = BUILDINGS[b.type];
    for (const q of annexesOf(b)) demolish(q.id, destroyed);   // Einbauten gehen mit dem Haus
    for (const h of HOOKS.demolish) h(b, !!destroyed);
    if (!destroyed) for (const k in def.cost) S.res[k] += Math.floor(def.cost[k] / 2);
    for (const a of crewOf(b)) freeAgent(a);
    for (const a of S.agents) if (a.home === b.id) a.home = null;
    if (b.type === 'stall') for (const c of S.cows) if (c.stall === b.id) { c.stall = null; if (c.state === 'inStall' || c.next === 'inStall') { const d = doorOf(b); if (c.state === 'inStall') { c.x = d[0]; c.z = d[1]; } c.state = 'graze'; c.t = 1; } }
    S.buildings.splice(S.buildings.indexOf(b), 1);
    rebuildNav();
    if (b.type === 'stall') {
      adoptStrays();
      const n = S.cows.filter(c => !c.stall).length;
      if (n) Bus.emit('toast', `${n} ${n === 1 ? 'Kuh ist' : 'Kühe sind'} jetzt herrenlos – ein Kuhstall mit freiem Platz nimmt sie auf.`, 'warn');
    }
    for (const a of S.agents) if (a.plan.length && a.plan[0].k === 'go') a.plan[0].path = null;
    Bus.emit('building:remove', b);
    return true;
  }

  // ------------------------------ Bewohner ---------------------------------
  // Liefert einen noch nicht vergebenen Namen; ist der Vorrat erschöpft, kommen Hof- bzw. Zählnamen dazu.
  function freshName(pool, used, extra) {
    const free = pool.find(n => !used.includes(n)); if (free) return free;
    for (let k = 0; ; k++) for (const n of pool) {
      const name = extra ? `${n} ${extra[k % extra.length]}${k >= extra.length ? ' ' + (Math.floor(k / extra.length) + 1) : ''}` : `${n} ${k + 2}`;
      if (!used.includes(name)) return name;
    }
  }
  // Wer als Nächstes auf die Alm kommt: Name, Magd oder Knecht, Hautton – Vorlage für addAgent (used = vergebene Namen)
  function freshPerson(used, look) {
    const p = Leute.los(S);
    return Object.assign({ name: freshName(p.g === 'f' ? NAMES.magd : NAMES.knecht, used || S.agents.map(a => a.name), NAMES.hof), look: look || 'knecht' }, p);
  }
  // Feierabend: nachts wird nicht gearbeitet (bei angehaltener Uhr – Titelbild, Siegesfeier – gibt es keine Nacht)
  // Läuft das Jahr, folgt der Arbeitstag der Jahreszeit (SEASONS[k].nightFrom/nightTo): lange Sommertage, kurze Wintertage
  const nightFrom = () => { const s = S.seasons && SEASONS[S.season]; return s && s.nightFrom !== undefined ? s.nightFrom : BALANCE.nightFrom; };
  const nightTo = () => { const s = S.seasons && SEASONS[S.season]; return s && s.nightTo !== undefined ? s.nightTo : BALANCE.nightTo; };
  const isNight = () => !S.frozenClock && (S.clock >= nightFrom() || S.clock < nightTo());
  function addAgent(o) {
    const a = { id: S.nextId++, name: o.name, look: o.look, base: o.look, x: o.x, z: o.z, hd: o.hd || 0, anim: 'idle', carry: null,
      job: null, home: o.home || null, plan: [], status: 'Ruht sich aus', arriving: false, mood: Math.random() * 8 - 4 };
    for (const k of ['g', 'haut', 'v']) if (o[k]) a[k] = o[k];   // Magd oder Knecht, Hautton, Aussehen (Leute in 10_data.js)
    S.agents.push(a); Bus.emit('agent:add', a); return a;
  }
  function releaseHolds(a) {
    for (const k in S.holds) if (S.holds[k] === a.id) delete S.holds[k];
    for (const b of S.bushes) if (b.hold === a.id) b.hold = null;
    for (const c of S.cows) if (c.hold === a.id) { c.hold = null; if (c.state === 'wait') c.state = 'graze'; }
  }
  function freeAgent(a) {
    releaseHolds(a);
    const b = a.job && getB(a.job);
    if (b) {   // rückt ein Kollege nach, bleibt der Betrieb besetzt
      if (b.crew) b.crew = b.crew.filter(id => id !== a.id);
      if (b.worker === a.id || !getA(b.worker)) b.worker = (b.crew && b.crew.length) ? b.crew.shift() : null;
    }
    a.job = null; a.plan = []; a.carry = null; a.status = 'Ohne Arbeit';
    if (a.look !== a.base) { a.look = a.base; Bus.emit('agent:look', a); }
  }
  // ---- Personal: Ein Betrieb hat einen ersten Arbeiter (b.worker) und, wenn der Spieler mehr zuteilt, Kollegen (b.crew).
  // b.staff = gewünschte Kopfzahl (fehlt = 1, 0 = Betrieb ruht), höchstens BUILDINGS[typ].maxWorkers.
  // Ausbaustufen können mehr Stellen bieten (maxWorkers) und von sich aus mehr Leute beschäftigen (staff = Kopfzahl ohne eigene Zuteilung).
  const maxStaff = b => BUILDINGS[b.type].worker ? (prop(b, 'maxWorkers') || 1) : 0;
  const staffOf = b => clamp(b.staff === undefined ? (prop(b, 'staff') || 1) : b.staff, 0, maxStaff(b));
  function crewOf(b) {
    const out = []; const w = b.worker && getA(b.worker); if (w) out.push(w);
    for (const id of b.crew || []) { const a = getA(id); if (a && a.job === b.id && !out.includes(a)) out.push(a); }
    return out;
  }
  function setStaff(id, n) {
    const b = getB(id); if (!b || !maxStaff(b)) return false;
    b.staff = clamp(Math.round(n), 0, maxStaff(b));
    const crew = crewOf(b);
    while (crew.length > b.staff) freeAgent(crew.pop());   // zuletzt Gekommene gehen zuerst
    S.jobT = 0;
    Bus.emit('building:staff', b);
    return true;
  }
  // Wohnt, wo er arbeitet: Ist im Haus der Arbeitsstelle (Kammer im Stall, in der Sennerei …) ein Bett frei, zieht der Arbeiter dort ein.
  // Geprüft wird nur, wenn er die Stelle antritt oder die Kammer fertig wird – niemand zieht ständig um.
  function liveIn(a, b) {
    const hid = b.host || b.id; if (a.arriving) return false;
    const cur = a.home && getB(a.home); if (cur && (cur.host === hid || cur.id === hid)) return false;
    for (const q of S.buildings) {
      if (q.host !== hid || q.prog < 1) continue;
      const n = prop(q, 'housing'); if (!n || S.agents.filter(o => o.home === q.id).length >= n) continue;
      a.home = q.id; Bus.emit('agent:moved', a, q); return true;
    }
    return false;
  }
  // Wer sein Dach verloren hat (Abriss, Brand), sucht sich das nächste freie Bett
  function rehome() {
    for (const a of S.agents) {
      if (a.arriving || (a.home && getB(a.home))) continue;
      const f = housing().free[0]; if (!f) return;
      a.home = f.id; Bus.emit('agent:moved', a, f);
    }
  }
  function assignJobs() {
    // erst bekommt jeder Betrieb seinen ersten Arbeiter, dann werden zusätzliche Stellen besetzt
    for (let pass = 0; pass < 2; pass++) for (const b of S.buildings) {
      const def = BUILDINGS[b.type];
      if (!def.worker || !usable(b)) continue;
      if (b.crew) { b.crew = b.crew.filter(id => { const a = getA(id); return a && a.job === b.id; }); if (!b.crew.length) delete b.crew; }
      if (b.worker && !getA(b.worker)) b.worker = b.crew && b.crew.length ? b.crew.shift() : null;
      const have = (b.worker ? 1 : 0) + (b.crew ? b.crew.length : 0), want = pass ? staffOf(b) : Math.min(1, staffOf(b));
      if (have >= want) continue;
      let best = null, bd = 1e9;
      for (const a of S.agents) {
        if (a.job || a.arriving || a.duty) continue;
        const isV = a.base === 'vroni';
        if (isV !== (b.type === 'sennerei') && !(b.type === 'sennerei' && !S.agents.some(q => q.base === 'vroni' && !q.job))) continue;
        const d = dist2(a.x, a.z, b.x, b.z); if (d < bd) { bd = d; best = a; }
      }
      if (!best) continue;
      best.job = b.id; best.plan = []; releaseHolds(best);
      if (!b.worker) b.worker = best.id; else (b.crew || (b.crew = [])).push(best.id);
      liveIn(best, b);
      if (def.look === 'hirte' && best.base === 'knecht') { best.look = 'hirte'; Bus.emit('agent:look', best); }
      Bus.emit('agent:job', best, b);
    }
  }
  const go = (x, z, s) => ({ k: 'go', x, z, s });
  const anim = (a, t, s, extra) => Object.assign({ k: 'anim', a, t, s }, extra);
  const act = (f, extra) => Object.assign({ k: 'do', f }, extra);
  const wait = (t, s) => ({ k: 'wait', t, s });

  function melkplatz(c) {
    const S2 = [1, -1].map(k => [c.x + k * Math.cos(c.hd) * 1.25, c.z - k * Math.sin(c.hd) * 1.25]), F = fenceList.find(F => F.b.prog >= 1 && inRect(F.f, toLocal(F.b, c.x, c.z))); if (!F) return S2[0];
    const gut = q => { const P = toLocal(F.b, q[0], q[1]); return innen(F.f, 0.3)(P) && !F.hin.some(r => abstand(r, P) < 0.25); };
    return S2.find(gut) || freierPlatz(F.b, S2[0][0], S2[0][1], 0.3, 0.4);
  }
  // Kannen je Gang: so viele, dass er mit dem Umweg durchs Gatter ungefähr so schnell melkt wie quer über den Zaun (3,2 s je Kuh, etwa 6 m von Kuh zu Kuh)
  function kannen(d, c) {
    const lang = quer => { let l = 0, x = d[0], z = d[1]; for (const q of findPath(d[0], d[1], c.x, c.z, false, quer)) { l += dist2(x, z, q[0], q[1]); x = q[0]; z = q[1]; } return l; };
    const l = lang(false), v = BALANCE.walkSpeed, je = 1 / (2 * lang(true) / v + 3.2);
    let n = 1; while (n < 4 && n / ((2 * l + (n - 1) * 6) / v + n * 3.2) < 0.86 * je) n++;
    return n;
  }
  const X_WOOD = { plan: null, fell: null };   // vom Modul Wald gesetzt (Sim.X.wood)
  const PLANNERS = {
    holzfaeller(a, b) {
      if (X_WOOD.plan) return X_WOOD.plan(a, b);   // Arbeitsgebiet und Rodung: Modul Wald (2d_wald.js); andere Module dürfen diesen Planer weiter umhüllen
      let best = -1, bd = 70;
      for (let i = 0; i < World.playTreeCount; i++) {
        if (S.trees[i] !== undefined || S.holds[i]) continue;
        const t = World.trees[i], d = dist2(t.x, t.z, b.x, b.z);
        if (d < bd && !nav[Math.max(0, freeCellQuick(t.x, t.z))]) { bd = d; best = i; }
      }
      if (best < 0) return [wait(4, 'Findet keinen Baum in der Nähe')];
      S.holds[best] = a.id;
      const t = World.trees[best], d = doorOf(b), ang = Math.atan2(d[0] - t.x, d[1] - t.z);
      return [go(t.x + Math.sin(ang) * 1.3, t.z + Math.cos(ang) * 1.3, 'Geht zum Baum'),
        anim('chop', 5, 'Fällt einen Baum', { fx: t.x, fz: t.z, snd: 'chop' }), act('fell', { tree: best }),
        go(d[0], d[1], 'Trägt den Stamm zur Hütte'), anim('saw', 3.5, 'Sägt Bretter', { snd: 'saw', busy: b.id, fx: b.x, fz: b.z }),
        act('deliver', { res: 'bretter', n: prop(b, 'boards') || BALANCE.boardsPerTree })];
    },
    stall(a, b) {
      const d = doorOf(b);
      if (b.shelter) return dist2(a.x, a.z, d[0], d[1]) > 2 ? [go(d[0], d[1], 'Treibt die Kühe in den Stall')] : [wait(2, 'Wacht bei den Kühen im Stall')];
      let cow = null, bm = 0.99;
      for (const c of S.cows) if (c.stall === b.id && c.state === 'graze' && !c.hold && c.milk > bm) { bm = c.milk; cow = c; }
      if (cow) {
        // Der Weg führt durchs Gatter: Muss der Hirte dafür weit außen herum, melkt er auf einem Gang gleich mehrere Kühe (so bringt er je Tag etwa so viel
        // heim, wie wenn er geradewegs über den Zaun stiege)
        const herde = [cow], n = kannen(d, cow); let von = cow;
        while (herde.length < n) {
          let q = null, bq = 1e9; for (const c of S.cows) if (c.stall === b.id && c.state === 'graze' && !c.hold && c.milk >= 1 && !herde.includes(c)) { const e = dist2(c.x, c.z, von.x, von.z); if (e < bq) { bq = e; q = c; } }
          if (!q) break; herde.push(von = q);
        }
        const plan = [];
        herde.forEach((c, i) => {
          c.hold = a.id; c.state = 'wait'; c.t = 40 + i * 12; c.anim = 'idle';
          // an der Seite melken, an der Platz ist (nicht im Trog, nicht jenseits des Zauns)
          const [sx, sz] = melkplatz(c);
          plan.push(go(sx, sz, 'Geht zu ' + c.name), anim('milk', 3.2, 'Melkt ' + c.name, { fx: c.x, fz: c.z, snd: 'milk' }), act('takeMilk', { cow: c.id }));
        });
        return plan.concat([go(d[0], d[1], 'Bringt Milch in den Stall'), act('deliver', { res: 'milch', n: herde.length, at: b.id })]);
      }
      const p = pastureOfStall(b);
      if (p && S.cows.some(c => c.stall === b.id)) {
        const r = rectOf(p.type, p.x, p.z, p.rot);
        const q = freierPlatz(p, lerp(r.x0, r.x1, Math.random()), lerp(r.z0, r.z1, Math.random()), 0.5, 1);
        return [go(q[0], q[1], 'Hütet die Kühe'), wait(3 + Math.random() * 3, 'Hütet die Kühe')];
      }
      return [go(d[0] + Math.random() * 3 - 1.5, d[1] + Math.random() * 2, 'Wartet auf Kühe'), wait(4, S.cows.length ? 'Wartet auf eine Weide' : 'Wartet auf Kühe')];
    },
    sennerei(a, b) {
      const d = doorOf(b);
      if (S.res.milch < BALANCE.milkPerCheese) return dist2(a.x, a.z, d[0], d[1]) > 2.5 ? [go(d[0], d[1], 'Geht zur Sennerei')] : [wait(2, 'Wartet auf Milch')];
      // Milch dort holen, wo sie steht: beim vollsten Stall (bei Gleichstand beim näheren), sonst im Almhaus
      let src = null, bm = 0, bd = 1e9;
      for (const q of S.buildings) {
        if (q.type !== 'stall' || q.prog < 1 || !(q.milk >= 1)) continue;
        const m = Math.min(q.milk, BALANCE.milkPerCheese), dd = dist2(q.x, q.z, b.x, b.z);
        if (m > bm || (m === bm && dd < bd)) { bm = m; bd = dd; src = q; }
      }
      if (!src) src = depot(b.x, b.z) || nearestB('stall', b.x, b.z);
      // großer Kessel (Ausbaustufe, batch): mehrere Laibe je Arbeitsgang, solange die Milch dafür reicht
      const nb = clamp(Math.floor(S.res.milch / BALANCE.milkPerCheese), 1, prop(b, 'batch') || 1);
      const sd = src ? doorOf(src) : d;
      const kel = nearestB('kaesekeller', b.x, b.z);
      const plan = [go(sd[0], sd[1], 'Holt Milch'), act('take', { res: 'milch', n: BALANCE.milkPerCheese * nb, from: src && src.id }),
        go(d[0], d[1], 'Trägt Milch zur Sennerei'), anim('work', BALANCE.cheeseTime, 'Rührt den Käse im Kessel', { busy: b.id, fx: b.x, fz: b.z, snd: 'stir' }), act('carry', { what: 'kaese' })];
      if (kel) { const kd = doorOf(kel); plan.push(go(kd[0], kd[1], 'Bringt den Laib in den Käsekeller')); }
      plan.push(act('deliver', { res: 'kaese', n: nb }));
      return plan;
    },
    sudhuette(a, b) {
      const d = doorOf(b);
      let best = -1, bd = 90;
      S.bushes.forEach((bu, i) => {
        if (bu.n < BALANCE.berriesPerTrip || bu.hold) return;
        const w = World.bushes[i], dd = dist2(w.x, w.z, b.x, b.z); if (dd < bd) { bd = dd; best = i; }
      });
      if (best < 0) return dist2(a.x, a.z, d[0], d[1]) > 2.5 ? [go(d[0], d[1], 'Geht zur Sudhütte')] : [wait(3, 'Wartet, bis der Holunder nachreift')];
      S.bushes[best].hold = a.id;
      const nb = clamp(Math.floor(S.bushes[best].n / BALANCE.berriesPerTrip), 1, prop(b, 'batch') || 1);   // zweiter Kessel (Ausbaustufe): doppelte Ernte, doppelter Sud
      const w = World.bushes[best], ang = Math.atan2(d[0] - w.x, d[1] - w.z);
      return [go(w.x + Math.sin(ang) * 1.8, w.z + Math.cos(ang) * 1.8, 'Geht zum Holunder'), anim('gather', 4, 'Pflückt Holunderdolden', { fx: w.x, fz: w.z, snd: 'rustle' }), act('pick', { bush: best, n: nb }),
        go(d[0], d[1], 'Trägt Holunder zur Sudhütte'), anim('work', 6, 'Kocht Holundersirup', { busy: b.id, fx: b.x, fz: b.z, snd: 'stir' }), act('cook', { n: nb }), act('deliver', { res: 'sirup', n: nb })];
    },
  };
  const freeCellQuick = (x, z) => { const c = freeCell(x, z); return c < 0 ? 0 : c; };

  const ACTIONS = {
    fell(a, st) { if (X_WOOD.fell) return X_WOOD.fell(a, st); S.trees[st.tree] = BALANCE.treeRegrow; delete S.holds[st.tree]; a.carry = 'stamm'; Bus.emit('tree:fell', st.tree); },
    take(a, st) {
      if (S.res[st.res] >= st.n) {
        S.res[st.res] -= st.n; a.carry = st.res;
        const src = st.from && getB(st.from); if (src && src.milk) src.milk = Math.max(0, src.milk - st.n);
        if (st.res === 'milch') trimMilk();
      }
      else { a.plan = [wait(2, 'Wartet auf ' + RES[st.res].name)]; }
    },
    carry(a, st) { a.carry = st.what; },
    deliver(a, st) {
      S.res[st.res] = (S.res[st.res] || 0) + st.n; addStat('produced.' + st.res, st.n); a.carry = null;
      const at = st.at && getB(st.at); if (at) at.milk = (at.milk || 0) + st.n;
      Bus.emit('produced', st.res, st.n, a);
    },
    takeMilk(a, st) {
      const c = S.cows.find(c => c.id === st.cow);
      if (!c) {   // die Kuh gibt es nicht mehr (gekeult, verendet, gestohlen): keine Milch – war sie eine von mehreren, geht der Gang weiter
        const ab = a.plan.find(s => s.f === 'deliver' && s.res === 'milch'); if (ab && ab.n > 1) { ab.n--; return; }
        a.plan = []; a.carry = null; return;
      }
      c.milk = Math.max(0, c.milk - 1); c.hold = null; if (c.state === 'wait') { c.state = 'graze'; c.t = 2; }
      a.carry = 'milch';
    },
    pick(a, st) {
      const b = S.bushes[st.bush], n = BALANCE.berriesPerTrip * (st.n || 1); b.n = Math.max(0, b.n - n); b.hold = null;
      S.res.holunder += n; addStat('harvested.holunder', n); a.carry = 'korb';
      Bus.emit('produced', 'holunder', n, a);
    },
    cook(a, st) { S.res.holunder = Math.max(0, S.res.holunder - BALANCE.berriesPerTrip * (st.n || 1)); a.carry = null; },
    arrive(a) { a.arriving = false; a.status = 'Ist eingezogen'; addStat('arrived', 1); Bus.emit('agent:arrived', a); },
  };

  // ---- Gewitter: Die Arbeit im Freien ruht, die Leute warten unter dem nächsten Dach (Wohnhaus oder Arbeitsstätte) und machen danach weiter.
  // GEWITTER[typ] = { ruht, drin, s }: ruht = Arbeit im Freien (true oder (a, b) => bool), drin = wer hier bloß wartet, wartet im Haus
  // (true oder (a, b) => bool), s = eigener Status. Ohne Eintrag geht die Arbeit weiter wie immer. Arbeitsschritte im Freien in einem
  // sonst häuslichen Beruf tragen { draussen: 1 }. GEWITTER_DIENST[k] = Sonderauftrag, der ruht: 'leer' = nur ohne Last abbrechen, 'immer' = auch mit Last
  // (der Auftrag merkt sie sich); sein Planer liefert dann schutz(a). Alle anderen Sonderaufträge (Wehr, Löschen, Bergung …) laufen weiter.
  // Wer drinnen ist, hat plan[0].drin = Id des Hauses: unsichtbar wie Schlafende, aber wach (a.asleep bleibt false) und jederzeit abrufbar.
  const gewitter = () => S.weather.type === 'storm';
  const GEWITTER = {
    holzfaeller: { ruht: true }, sudhuette: { ruht: true }, sennerei: { drin: true },
    // der Hirte bleibt bei der Herde, solange sie draußen ist; steht sie im Stall, wacht er drinnen
    stall: { ruht: (a, b) => !S.cows.some(c => c.stall === b.id), drin: (a, b) => S.cows.every(c => c.stall !== b.id || c.state === 'inStall') },
  };
  const GEWITTER_DIENST = {};
  const gilt = (v, a, b) => typeof v === 'function' ? !!v(a, b) : !!v;
  const imHaus = a => !!(a.plan && a.plan.length && a.plan[0].drin);
  function schutz(a, s) {
    const brennt = q => q.fire > 0 || !!(q.host && (getB(q.host) || {}).fire > 0), dach = q => !!q && q.prog >= 1 && !brennt(q);
    const b = a.job && getB(a.job), weit = q => { const d = doorOf(q); return dist2(a.x, a.z, d[0], d[1]) + (wallN && wandTrennt(a.x, a.z, d[0], d[1]) ? 1000 : 0); };
    let l = [a.home && getB(a.home), b && usable(b) && !BUILDINGS[b.type].open ? b : null].filter(dach);
    if (!l.length) l = [depot(a.x, a.z)].filter(dach);
    if (!l.length) l = S.buildings.filter(q => { const d = BUILDINGS[q.type]; return dach(q) && !d.open && !d.wall && !d.gate && d.h >= 3 && q.type !== 'bruecke'; });
    let best = null, bd = 1e9; for (const q of l) { const d = weit(q); if (d < bd) { bd = d; best = q; } }
    if (!best) return [Object.assign(wait(2, 'Duckt sich vor dem Gewitter'), { schutz: 1 })];   // nirgends ein Dach
    const d = doorOf(best);
    return dist2(a.x, a.z, d[0], d[1]) > 2.5 ? [Object.assign(go(d[0], d[1], s || 'Sucht Schutz vor dem Gewitter'), { schutz: 1 })]
      : [Object.assign(wait(2, s || 'Wartet drinnen das Gewitter ab'), { schutz: 1, drin: best.id })];
  }
  // Es bricht los: Angefangenes im Freien bleibt liegen. Wer schon etwas trägt, bringt es heim und arbeitet es unter Dach auf – nichts geht verloren.
  function gewitterBeginnt() {
    for (const a of S.agents) {
      if (a.arriving || a.asleep || !a.plan.length || a.plan[0].k === 'do') continue;
      if (a.duty) { const k = GEWITTER_DIENST[a.duty.k]; if (k && (k === 'immer' || !a.carry)) a.plan = []; continue; }
      if (a.carry) continue;
      const b = a.job && getB(a.job), g = b && GEWITTER[b.type];
      if (!b) { if (a.plan[0].frei) a.plan = []; }
      else if (g && !a.plan.some(q => q.berg) && (gilt(g.ruht, a, b) || a.plan.some(q => q.draussen))) { releaseHolds(a); a.plan = []; }
    }
  }
  // … und vorüber: einer nach dem anderen kommt heraus; wer noch unterwegs zum Dach war, kehrt gleich um
  function gewitterEndet() {
    for (const a of S.agents) {
      const st = a.plan[0]; if (!st || !st.schutz) continue;
      if (st.drin) st.t = 0.4 + a.id % 6 * 0.5; else a.plan = [];
    }
  }

  function planAgent(a) {
    const b = a.job && getB(a.job);
    if (a.job && !b) freeAgent(a);
    if (a.duty) {
      const f = DUTIES[a.duty.k], p = f && f(a);
      if (p && p.length) { a.asleep = false; a.plan = p; return; }
      if (!f) a.duty = null;
    }
    if (isNight() && !(b && NIGHT[b.type] && usable(b) && NIGHT[b.type](a, b))) {
      const home = (a.home && getB(a.home)) || depot(a.x, a.z), d = home ? doorOf(home) : [a.x, a.z];
      if (dist2(a.x, a.z, d[0], d[1]) > 1.5) { a.plan = [go(d[0], d[1], 'Geht schlafen')]; return; }
      a.asleep = true; a.plan = [wait(2, 'Schläft')]; return;
    }
    a.asleep = false;
    if (b && !usable(b)) { freeAgent(a); }
    else if (b && PLANNERS[b.type]) {
      const g = gewitter() ? GEWITTER[b.type] : null;
      if (g && gilt(g.ruht, a, b)) { a.plan = schutz(a, g.s); return; }
      a.plan = PLANNERS[b.type](a, b);
      if (g && a.plan.length === 1 && a.plan[0].k === 'wait' && gilt(g.drin, a, b)) a.plan[0].drin = b.id;
      return;
    }
    if (gewitter()) { a.plan = schutz(a); return; }
    // ohne Arbeit: gemütlich ums Haus schlendern
    const home = (a.home && getB(a.home)) || depot(a.x, a.z);
    const d = home ? doorOf(home) : [a.x, a.z];
    const ang = Math.random() * TAU, r = 2 + Math.random() * 6, vorm = (x, z) => localToWorld({ x: d[0], z: d[1], rot: home ? home.rot : 0 }, x, z);   // vor dem Haus, wie es auch gedreht ist
    let w = vorm(Math.sin(ang) * r, 2 + Math.abs(Math.cos(ang)) * r); if (fenceList.some(F => inRect(F.f, toLocal(F.b, w[0], w[1])))) w = vorm(Math.sin(ang), 1.5);   // nicht zum Spazieren auf die Weide
    a.plan = [wait(3 + Math.random() * 5, a.base === 'vroni' ? 'Sieht sich auf der Alm um' : 'Wartet auf Arbeit'), go(w[0], w[1], 'Schlendert umher')];
    for (const st of a.plan) st.frei = 1;
  }
  // Das Ziel liegt hinter einer Wand ohne Tor: Der Bewohner bleibt an der Wand stehen, lässt den Plan fallen (samt Vormerkungen) und versucht es
  // gleich wieder – sobald ein Tor steht, geht alles seinen gewohnten Gang. Gemeldet wird es gedrosselt (S.wandT, je Art); Bus 'wand:halt' (wer, art).
  function wandMeldung(art, text) {
    const T = S.wandT || (S.wandT = {});
    if (S.mode === 'menu' || S.t < (T[art] || 0)) return;
    T[art] = S.t + BALANCE.dayLength / 3; Bus.emit('toast', text, 'warn');
  }
  function wandHalt(a) {
    if (a.arriving) {   // ein Neuer vom Tal: wartet vor der Wand und versucht denselben Weg wieder (sein Einzug steht noch im Plan)
      const st = a.plan[0]; st.path = null; st.trail = false;
      a.plan.unshift(wait(5 + Math.random() * 3, 'Steht vor der Palisade – kommt nicht herein'));
    } else {
      releaseHolds(a); a.carry = null;
      a.plan = [wait(4 + Math.random() * 3, 'Kommt nicht durch – die Palisade hat kein Tor')];
    }
    Bus.emit('wand:halt', a, 'bewohner');
    wandMeldung('bewohner', `${a.name} kommt nicht durch: Der Ring hat kein Tor – niemand kommt hinein oder hinaus. Setz ein Tor in die Wand!`);
  }
  function stepAgent(a, dt) {
    if (!a.plan.length) { planAgent(a); if (!a.plan.length) { a.anim = 'idle'; return; } }
    const st = a.plan[0];
    if (st.s) a.status = st.s;
    switch (st.k) {
      case 'go':
        if (!st.path) { st.path = st.trail ? trailFromValley(st.x, st.z) : findPath(a.x, a.z, st.x, st.z); a.pi = 0; }
        a.anim = a.carry ? 'carry' : 'walk';
        if (follow(a, st.path, BALANCE.walkSpeed * (0.85 + S.workSpeed * 0.15) * (Sim.krise ? Sim.krise.faktor('wege') : 1), dt)) {   // tiefer Schnee (2j_krise.js)
          if (wallN && wandTrennt(a.x, a.z, st.x, st.z)) wandHalt(a);
          // das Ziel liegt in oder dicht hinter einem Wandstück (Jäger, der dem Wolf an der Palisade nachstellt): kurz innehalten statt jeden Takt neu zu planen
          // der Weg brach an einem Wandstück ab, das Ziel ist aber erreichbar (alter Weg, neue Wand): von hier neu suchen – höchstens ein paarmal
          else if (st.path.cut && dist2(a.x, a.z, st.x, st.z) > 3 && (st.rt = (st.rt || 0) + 1) <= 3 && !wallCell(st.x, st.z)) { st.path = null; st.trail = false; }
          else { a.plan.shift(); if (st.path.cut && !a.plan.length) a.plan.push(wait(1.2, st.s)); }
        }
        break;
      case 'anim':
        a.anim = st.a;
        if (st.fx !== undefined) a.hd = angLerp(a.hd, Math.atan2(st.fx - a.x, st.fz - a.z), Math.min(1, dt * 8));
        let rate = 1;   // Ausbaustufen mit „speed“: alles, was im Betrieb selbst geschieht (Sägen, Rühren, Kochen), geht schneller
        if (st.busy) { const b = getB(st.busy); if (b) { b.busyT = 0.6; if (b.lvl) rate = prop(b, 'speed') || 1; } }
        if (st.snd) { st.sn = (st.sn || 0) - dt; if (st.sn <= 0) { st.sn = st.snd === 'chop' ? 0.95 : st.snd === 'saw' ? 0.7 : 1.6; Bus.emit('worksound', st.snd, a); } }
        st.t -= dt * S.workSpeed * rate; if (st.t <= 0) a.plan.shift();
        break;
      case 'wait': a.anim = S.celebrate ? 'cheer' : 'idle'; st.t -= dt; if (st.t <= 0) { a.plan.shift(); if (st.drin && !a.plan.length) planAgent(a); } break;   // drinnen: gleich weiterplanen, sonst stünde er ein Bild lang vor der Tür
      case 'do': a.plan.shift(); ACTIONS[st.f](a, st); break;
    }
  }
  function spawnKnecht(home) {
    const a = addAgent({ ...freshPerson(), x: Terrain.pathX(VALLEY.z), z: VALLEY.z, home: home.id });
    const d = doorOf(home);
    a.arriving = true; a.plan = [Object.assign(go(d[0], d[1], 'Steigt vom Tal herauf'), { trail: true }), act('arrive')];
    return a;
  }
  function housing() {
    let cap = 0; const free = [];
    for (const b of S.buildings) {
      const h = prop(b, 'housing'); if (!h || b.prog < 1) continue;
      cap += h; const n = S.agents.filter(a => a.home === b.id).length; if (n < h) free.push(b);
    }
    return { cap, free };
  }

  // -------------------------------- Kühe -----------------------------------
  // ---- Stall und Weide gehören zusammen: Jeder Stall hat seine Weide (b.weide). Die Automatik verteilt die Weiden so,
  // dass möglichst jeder Stall eine eigene, nahe Weide bekommt – sonst grasen Kühe zweier Ställe auf derselben Weide und
  // laufen abends scheinbar „in den falschen Stall". Eine vom Spieler gewählte Weide (b.weideFix) bleibt bestehen.
  function assignPastures(force) {
    const ws = S.buildings.filter(b => b.type === 'weide' && b.prog >= 1), stalls = S.buildings.filter(b => b.type === 'stall');
    const sig = stalls.map(b => b.id + (b.weideFix ? 'f' + b.weide : '')).join() + '|' + ws.map(b => b.id).join();
    if (!force && S.pastSig === sig) return;
    S.pastSig = sig;
    const taken = new Set(), open = [];
    for (const b of stalls) {
      if (b.weideFix && ws.some(w => w.id === b.weide)) taken.add(b.weide);
      else { delete b.weideFix; b.weide = null; open.push(b); }
    }
    const pairs = [];
    for (const b of open) for (const w of ws) pairs.push([dist2(b.x, b.z, w.x, w.z), b, w]);
    pairs.sort((p, q) => p[0] - q[0] || p[1].id - q[1].id || p[2].id - q[2].id);
    for (const [, b, w] of pairs) if (!b.weide && !taken.has(w.id)) { b.weide = w.id; taken.add(w.id); }   // erst jedem Stall eine eigene Weide
    for (const [, b, w] of pairs) if (!b.weide) b.weide = w.id;                                           // dann teilen sich die übrigen die nächste
    for (const c of S.cows) if (c.state === 'graze' && c.stall) { c.moving = false; c.t = Math.min(c.t, 1); }   // wer umgeteilt ist, wechselt die Weide
  }
  function pastureOfStall(b) { const w = b && b.weide && getB(b.weide); return w && w.prog >= 1 ? w : nearestB('weide', b ? b.x : 0, b ? b.z : 0); }
  function setPasture(stallId, weideId) {
    const b = getB(stallId), w = weideId && getB(weideId); if (!b || b.type !== 'stall') return false;
    if (!weideId) { delete b.weideFix; assignPastures(true); return true; }   // zurück zur Automatik
    if (!w || w.type !== 'weide' || w.prog < 1) return false;
    b.weide = w.id; b.weideFix = true; assignPastures(true);
    return true;
  }
  // Eine Kuh in einen anderen Stall umstellen ('' = möglich, sonst der Grund)
  function moveCowBlock(cowId, stallId) {
    const c = S.cows.find(c => c.id === cowId), b = getB(stallId);
    if (!c) return 'Diese Kuh gibt es nicht mehr.';
    if (!done(b) || b.type !== 'stall') return 'Der Stall ist noch nicht fertig.';
    if (c.stall === b.id) return 'Sie steht schon in diesem Stall.';
    if (c.thief || c.state === 'panic') return 'Die Kuh lässt sich gerade nicht führen.';
    if (stallRoom(b) <= 0) return 'In diesem Stall ist kein Platz frei.';
    return '';
  }
  function moveCow(cowId, stallId) {
    if (moveCowBlock(cowId, stallId)) return false;
    const c = S.cows.find(c => c.id === cowId), b = getB(stallId), from = c.stall && getB(c.stall);
    if (c.state === 'inStall' && from) { const d = doorOf(from); c.x = d[0]; c.z = d[1]; }
    c.stall = b.id; c.hold = null; c.moving = false;
    if (b.shelter || b.auto) driveToStall(c, b);
    else { const p = pasturePoint(c); c.path = findPath(c.x, c.z, p[0], p[1]); c.pi = 0; c.state = 'path'; c.next = 'graze'; c.hurry = false; }
    Bus.emit('cow:moved', c, b);
    return true;
  }
  function pastureOf(c) { const st = c.stall && getB(c.stall); return st ? pastureOfStall(st) : nearestB('weide', c.x, c.z); }
  function pasturePoint(c) {
    const p = pastureOf(c);
    // Weide mit Unterstand und Tränke (Ausbaustufe): c.pk = Milchfaktor, c.calm = bleibt bei Gewitter ruhig
    c.pk = (p && p.lvl && prop(p, 'milk')) || 1; c.calm = !!(p && p.lvl && prop(p, 'calm'));
    if (!p) { const a = Math.random() * TAU; return [c.x + Math.sin(a) * 5, c.z + Math.cos(a) * 5]; }
    const r = rectOf(p.type, p.x, p.z, p.rot), m = 2;
    return freierPlatz(p, lerp(r.x0 + m, r.x1 - m, Math.random()), lerp(r.z0 + m, r.z1 - m, Math.random()), KUH_FREI, 1.5);
  }
  // Ab und zu geht eine Kuh saufen: ein freier Platz am Trog (Winkel und Takt aus Nummer und Zeit – der Zufall der Simulation bleibt unberührt)
  function trinkplatz(c) {
    const p = pastureOf(c), H = p && stufe(p); if (!H || !H.trink || (c.id * 7 + Math.floor(S.t / 15)) % 6 || !inRect(FENCES[p.type], toLocal(p, c.x, c.z))) return null;
    for (let i = 0; i < H.trink.length; i++) {
      const t = H.trink[(i + c.id) % H.trink.length], w = localToWorld(p, t[0], t[1]);
      if (!S.cows.some(q => { if (q === c || q.state === 'inStall') return false; const z = q.moving && q.path ? q.path[q.path.length - 1] : null; return dist2(q.x, q.z, w[0], w[1]) < 1.6 || (z && dist2(z[0], z[1], w[0], w[1]) < 1.6); })) return [w, localToWorld(p, t[2], t[3])];
    }
    return null;
  }
  // Kühe, die im Tal überwintern (Almabtrieb, 2a_jahr.js), behalten ihren Platz im Stall
  const awayCows = b => ((S.jahr && S.jahr.tal) || []).filter(o => o.stall === b.id).length;
  const stallRoom = b => prop(b, 'cows') - S.cows.filter(c => c.stall === b.id).length - awayCows(b);
  // Warum in diesem Stall gerade keine Kuh gekauft werden kann ('' = Kauf möglich)
  function cowBlock(stallId) {
    const b = getB(stallId);
    if (!done(b)) return 'Der Stall ist noch nicht fertig.';
    if (!builtOf('weide').length) return 'Erst eine Weide anlegen!';
    if (stallRoom(b) <= 0) return awayCows(b) ? `Der Stall ist voll (${prop(b, 'cows')} Plätze, ${awayCows(b)} davon hält die Herde im Tal besetzt) – ${nextLevel(b) ? 'baue ihn aus oder ' : ''}baue einen weiteren Kuhstall.` : `Der Stall ist voll (${prop(b, 'cows')} Kühe) – ${nextLevel(b) ? 'baue ihn aus oder ' : ''}baue einen weiteren Kuhstall.`;
    if (S.res.taler < BALANCE.cowPrice) return `Zu wenig Taler (${Math.floor(S.res.taler)} von ${BALANCE.cowPrice}).`;
    return '';
  }
  function driveToStall(c, b) {
    const d = doorOf(b); c.path = findPath(c.x, c.z, d[0], d[1]); c.pi = 0; c.state = 'path'; c.next = 'inStall'; c.hurry = true; c.hold = null;
  }
  // Herrenlose Kühe (Stall abgerissen) kommen im nächstgelegenen Stall mit freiem Platz unter
  function adoptStrays() {
    for (const c of S.cows) {
      if (c.stall && getB(c.stall)) continue;
      c.stall = null;
      let best = null, bd = 1e9;
      for (const b of S.buildings) if (b.type === 'stall' && b.prog >= 1 && stallRoom(b) > 0) { const d = dist2(b.x, b.z, c.x, c.z); if (d < bd) { bd = d; best = b; } }
      if (!best) continue;
      c.stall = best.id;
      if (best.shelter && !c.thief) driveToStall(c, best);
      else if (c.state === 'graze') { c.moving = false; c.t = 0; }
      Bus.emit('cow:adopted', c, best);
    }
  }
  // Nimmt eine Kuh aus dem Spiel (verendet, gekeult, gestohlen, ins Tal gezogen): räumt die Pläne der Bewohner, die gerade zu ihr
  // unterwegs sind oder sie melken. Meldungen und Bus-Ereignisse bleiben Sache des aufrufenden Moduls. Liefert die Kuh oder null.
  function removeCow(ref, why) {
    const c = typeof ref === 'object' ? ref : S.cows.find(q => q.id === ref), i = c ? S.cows.indexOf(c) : -1;
    if (i < 0) return null;
    for (const a of S.agents) if (a.plan.some(st => st.cow === c.id)) { a.plan = []; if (a.carry === 'milch') a.carry = null; }
    c.hold = null; c.gone = why || 'weg';
    S.cows.splice(i, 1);
    return c;
  }
  function buyCow(stallId) {
    const b = getB(stallId);
    if (cowBlock(stallId)) return false;
    S.res.taler -= BALANCE.cowPrice;
    const name = freshName(NAMES.cow, S.cows.map(c => c.name));
    const c = { id: S.nextId++, name, x: Terrain.pathX(VALLEY.z) + Math.random() * 2, z: VALLEY.z + S.cows.length * 2.5, hd: Math.PI, state: 'path', next: 'graze', anim: 'walk',
      milk: 0, t: 3, stall: b.id, hold: null, pi: 0, hue: Math.floor(Math.random() * 3) };
    const tp = pasturePoint(c); c.path = trailFromValley(tp[0], tp[1]);
    S.cows.push(c); Bus.emit('cow:add', c); return true;
  }
  // Von Hand melken (Klick des Spielers): geht auch ohne Hirten, sobald die Kuh eine Kanne Milch hat
  function milkBlock(cowId) {
    const c = S.cows.find(c => c.id === cowId);
    if (!c) return 'Diese Kuh gibt es nicht mehr.';
    if (c.state === 'panic') return 'Die Kuh ist in Panik.';
    if (c.state === 'wait' || c.hold) return 'Der Hirte melkt sie gerade.';
    if (c.state !== 'graze') return 'Erst auf der Weide lässt sie sich melken.';
    if (c.milk < 1) return 'Das Euter ist noch leer.';
    return '';
  }
  function milkCow(cowId) {
    if (milkBlock(cowId)) return false;
    const c = S.cows.find(c => c.id === cowId), st = c.stall && getB(c.stall);
    c.milk -= 1; S.res.milch += 1; addStat('produced.milch', 1); addStat('handmilked', 1);
    if (st) st.milk = (st.milk || 0) + 1;
    c.moving = false; c.anim = 'idle'; c.t = 3;
    Bus.emit('produced', 'milch', 1, c); Bus.emit('cow:milked', c);
    return true;
  }
  function setShelter(stallId, on) {
    const b = getB(stallId); if (!done(b)) return;
    b.shelter = on; const d = doorOf(b);
    for (const c of S.cows) {
      if (c.stall !== b.id || c.thief) continue;   // eine Kuh in der Hand eines Diebs hört nicht auf die Glocke
      if (on && c.state !== 'inStall') driveToStall(c, b);
      else if (!on && (c.state === 'inStall' || c.next === 'inStall')) {
        if (c.state === 'inStall') { c.x = d[0]; c.z = d[1]; }
        const p = pasturePoint(c); c.path = findPath(c.x, c.z, p[0], p[1]); c.pi = 0; c.state = 'path'; c.next = 'graze'; c.hurry = false;
      }
    }
    for (const w of crewOf(b)) { releaseHolds(w); w.plan = []; w.carry = null; }
    Bus.emit('cow:bellring', b);
  }
  // Herrenlose Kühe haben keinen Stall und zählen hier nicht mit
  const cowsSheltered = () => S.cows.some(c => c.stall) && S.cows.every(c => !c.stall || c.state === 'inStall');
  const cowsGrazing = () => S.cows.length > 0 && S.cows.every(c => c.state !== 'inStall' && c.next !== 'inStall' || c.state === 'graze');
  // Am Ende ihres Wegs vor einer Wand ohne Tor: Die Kuh bleibt auf ihrer Seite und grast dort (nicht in den Stall, nicht ins Tal, nicht gestohlen).
  // Liefert true, wenn sie nicht ans Ziel kam.
  function cowHalt(c) {
    if (!wallN) return false;
    const st = c.next === 'inStall' && c.stall ? getB(c.stall) : null, d = st ? doorOf(st) : null;
    const ring = !!(d && wandTrennt(c.x, c.z, d[0], d[1]));
    if (!(c.path && c.path.cut) && !ring) { delete c.wr; return false; }
    // der Weg brach an einem Wandstück ab, der Stall ist aber erreichbar (alter Weg, neue Wand): von hier neu suchen – höchstens ein paarmal
    if (d && !ring && dist2(c.x, c.z, d[0], d[1]) > 2 && (c.wr = (c.wr || 0) + 1) <= 3) { c.path = findPath(c.x, c.z, d[0], d[1]); c.pi = 0; return true; }
    delete c.wr;
    if (d && !ring && dist2(c.x, c.z, d[0], d[1]) <= 2) return false;
    const next = c.next;
    c.state = 'graze'; c.next = 'graze'; c.moving = false; c.hurry = false; c.t = 4 + Math.random() * 6;
    Bus.emit('wand:halt', c, 'kuh');
    if (next !== 'graze' && (ring || !d)) wandMeldung('kuh', `${c.name} steht vor der Wand: Der Ring hat kein Tor – das Vieh kommt nicht ${next === 'inStall' ? 'in den Stall' : 'hindurch'}. Setz ein Tor in die Wand!`);
    return true;
  }
  function stepCow(c, dt) {
    switch (c.state) {
      case 'path': {
        c.anim = c.hurry ? 'run' : 'walk';
        if (follow(c, c.path, BALANCE.cowSpeed * (c.hurry ? 3 : 1.4), dt, COW_WOOD)) {
          if (cowHalt(c)) break;
          c.state = c.next; c.hurry = false; c.t = 2 + Math.random() * 5;
          if (c.state === 'inStall') Bus.emit('cow:install', c);
        }
        if (Math.random() < dt * 0.5) Bus.emit('cow:bell', c);
        break;
      }
      case 'graze': {
        if (isNight() && !c.moving) { c.anim = 'idle'; break; }   // nachts ruhen die Kühe und geben keine Milch
        c.milk = Math.min(BALANCE.milkMax, c.milk + dt / BALANCE.milkTime * SEASONS[S.season].milk * (Sim.krise ? Sim.krise.faktor('milch') : 1) * (c.pk || 1));   // Jahrgang (2j_krise.js)
        c.t -= dt;
        if (c.moving) {
          c.anim = 'walk';
          if (follow(c, c.path, BALANCE.cowSpeed, dt, COW_WOOD)) {
            c.moving = false; c.anim = Math.random() < 0.8 ? 'graze' : 'idle';
            if (c.trog) { if (dist2(c.x, c.z, c.trog[0], c.trog[1]) < 3) { c.hd = Math.atan2(c.trog[0] - c.x, c.trog[1] - c.z); c.anim = 'graze'; } delete c.trog; }   // säuft
          }
          if (Math.random() < dt * 0.35) Bus.emit('cow:bell', c);
        } else if (c.t <= 0) {
          const p = pasturePoint(c), t = trinkplatz(c); if (t) c.trog = t[1]; else delete c.trog;
          c.path = [t ? t[0] : p]; c.pi = 0; c.moving = true; c.t = 7 + Math.random() * 12;
        } else if (Math.random() < dt * 0.06) Bus.emit('cow:bell', c);
        break;
      }
      case 'wait': c.anim = 'idle'; c.t -= dt; if (c.t <= 0) { c.hold = null; c.state = 'graze'; } break;
      case 'panic': {
        c.anim = 'run'; c.t -= dt;
        if (follow(c, c.path, 5, dt, COW_WOOD)) { const a = Math.random() * TAU, x = c.x + Math.sin(a) * 9, z = c.z + Math.cos(a) * 9; c.path = Terrain.inPlay(x, z) && !nav[freeCellQuick(x, z)] && (!wallN || los(c.x, c.z, x, z)) ? [[x, z]] : [[c.x, c.z]]; c.pi = 0; }
        if (Math.random() < dt * 1.5) Bus.emit('cow:bell', c);
        if (c.t <= 0) { c.state = 'graze'; c.moving = false; c.t = 1; }
        break;
      }
    }
  }

  // ------------------------------- Wetter ----------------------------------
  function setWeather(type, dur, then, thenDur) {
    const w = S.weather, war = w.type; w.type = type; w.t = dur || 1e9; w.then = then || null; w.thenDur = thenDur || 0; w.lt = 3;
    if (type !== war) { if (type === 'storm') gewitterBeginnt(); else if (war === 'storm') gewitterEndet(); }
    Bus.emit('weather', type);
  }
  function stepWeather(dt) {
    const w = S.weather, tg = WEATHER[w.type], k = Math.min(1, dt * (w.type === 'brewing' ? 0.07 : 0.22));
    w.cover = lerp(w.cover, tg.cover, k); w.rain = lerp(w.rain, tg.rain, k * 1.5); w.dark = lerp(w.dark, tg.dark, k); w.wind = lerp(w.wind, tg.wind, k);
    w.t -= dt;
    if (w.t <= 0) {
      if (w.then) setWeather(w.then, w.thenDur);
      else if (w.type === 'storm') setWeather('rain', 12, 'clear', S.mode === 'endless' ? 200 : 0);
      else if (S.mode === 'endless') {
        const r = Math.random();
        if (r < 0.5) setWeather('clear', 150 + Math.random() * 200);
        else if (r < 0.75) setWeather('cloudy', 80 + Math.random() * 100);
        else if (r < 0.9) setWeather('rain', 50 + Math.random() * 60);
        else setWeather('brewing', 60, 'storm', 45);
      } else setWeather('clear');
    }
    if (w.type === 'storm' && w.rain > 0.5) {
      w.lt -= dt;
      if (w.lt <= 0) {
        w.lt = 2.5 + Math.random() * 5;
        const a = Math.random() * TAU, r = 40 + Math.random() * 160;
        Bus.emit('lightning', Math.sin(a) * r, Math.cos(a) * r);
        let scared = false;
        for (const c of S.cows) if ((c.state === 'graze' || c.state === 'wait' || c.state === 'panic') && !(c.calm && c.state !== 'panic')) { c.state = 'panic'; c.t = 7; c.path = [[c.x, c.z]]; c.pi = 0; c.milk = 0; c.hold = null; scared = true; }
        if (scared && !S.flags.cowsPanicked) { S.flags.cowsPanicked = true; Bus.emit('toast', 'Die Kühe sind in Panik und geben keine Milch! Bring sie in den Stall.', 'warn'); }
      }
    }
  }

  // ------------------------------- Händler ---------------------------------
  const MARKET = [3.5, 13.5];
  function spawnTrader() {
    // steigt der Händler gerade ab, kommt er gleich danach wieder herauf (Missionsschritt mit { do: 'trader' } geht nie leer aus)
    if (S.trader) { if (S.trader.state === 'leaving') S.trader.again = true; return; }
    // Läuft das Jahr, schwanken die Preise mit der Jahreszeit (SEASONS[k].sell / .buy = { Ware: Faktor })
    const sf = (S.seasons && SEASONS[S.season].sell) || {}, bf = S.seasons && SEASONS[S.season].buy;
    const prices = {}; for (const k in BALANCE.prices) prices[k] = Math.max(1, Math.round(BALANCE.prices[k] * (0.9 + Math.random() * 0.25) * (sf[k] || 1)));
    S.trader = { x: Terrain.pathX(VALLEY.z), z: VALLEY.z, hd: Math.PI, state: 'coming', path: trailFromValley(MARKET[0], MARKET[1]), pi: 0, prices, t: 1e9, anim: 'walk' };
    if (bf) { S.trader.buy = {}; for (const k in bf) if (BALANCE.buy[k]) S.trader.buy[k] = Math.max(1, Math.round(BALANCE.buy[k] * bf[k])); }
    Bus.emit('trader:spawn', S.trader);
  }
  // Weg von einer Stelle auf der Alm hinunter ins Tal (zum Saumpfad und ihn hinab)
  function talweg(x, z) {
    const p = findPath(x, z, Terrain.pathX(20), 20);
    for (let q = 25; q <= VALLEY.z; q += 5) p.push([Terrain.pathX(q), q]);
    return p;
  }
  function stepTrader(dt) {
    const t = S.trader;
    if (!t) {
      // Markttag: nur alle paar Tage, morgens – und nie, wenn der Saumpfad verschneit ist
      if (S.mode === 'endless' && S.day >= S.nextMarket && S.clock >= BALANCE.marketFrom && S.clock < BALANCE.marketTo - 3) {
        S.nextMarket = S.day + BALANCE.marketEvery;
        // market-Haken: liefert einer false, fällt dieser Markttag aus (z. B. Saumpfad versperrt)
        if (SEASONS[S.season].trader && !HOOKS.market.map(h => h(S)).includes(false)) spawnTrader();
      }
      return;
    }
    if (t.state === 'coming') {
      t.anim = 'walk';
      if (follow(t, t.path, 2.9, dt)) {
        t.state = 'waiting'; t.anim = 'idle'; t.hd = 0.6; S.flags.traderArrived = true;
        // Ring ohne Tor: Er bleibt draußen vor der Wand stehen – gehandelt wird dort
        if (wallN && wandTrennt(t.x, t.z, MARKET[0], MARKET[1])) { t.vor = 1; Bus.emit('wand:halt', t, 'haendler'); if (S.mode !== 'menu') Bus.emit('toast', 'Der Händler kommt nicht durch die Palisade – der Ring hat kein Tor. Er wartet draußen vor der Wand.', 'warn'); }
        Bus.emit('trader:arrived', t);
      }
    } else if (t.state === 'waiting') {
      // stand er draußen vor der Wand und gibt es jetzt ein Tor, geht er weiter zum Marktplatz
      if (t.vor) { t.vt = (t.vt || 0) - dt; if (t.vt <= 0) { t.vt = 2; if (!wandTrennt(t.x, t.z, MARKET[0], MARKET[1])) { delete t.vor; delete t.vt; t.state = 'coming'; t.pi = t.path.length; t.path = t.path.concat(findPath(t.x, t.z, MARKET[0], MARKET[1])); } } }
      if (S.mode === 'endless') {
        t.t -= dt;
        if (t.t <= 0 || S.clock >= BALANCE.marketTo || S.clock < BALANCE.marketFrom - 2) {
          // eingeschlossen (der Ring wurde hinter ihm geschlossen): Er wartet, bis es ein Tor gibt, und versucht es dann wieder
          if (t.fest && wallN && wandTrennt(t.x, t.z, Terrain.pathX(VALLEY.z - 6), VALLEY.z - 6)) t.t = 20;
          else { const fest = t.fest; delete t.fest; t.state = 'leaving'; t.path = fest ? talweg(t.x, t.z) : t.path.slice().reverse(); t.pi = 0; Bus.emit('toast', 'Der Händler zieht wieder ins Tal.'); }
        }
      }
    } else if (t.state === 'leaving') {
      t.anim = 'walk';
      if (follow(t, t.path, 2.9, dt)) {
        if (wallN && t.z < VALLEY.z - 8 && wandTrennt(t.x, t.z, Terrain.pathX(VALLEY.z - 6), VALLEY.z - 6)) {   // kommt nicht hinaus
          t.state = 'waiting'; t.anim = 'idle'; t.t = 20;
          if (!t.fest) { t.fest = 1; Bus.emit('wand:halt', t, 'haendler'); Bus.emit('toast', 'Der Händler ist eingeschlossen: Der Ring hat kein Tor. Er wartet, bis er wieder hinauskann.', 'warn'); }
        } else { S.trader = null; Bus.emit('trader:gone'); if (t.again) spawnTrader(); }
      }
    }
  }
  // Tage bis zum nächsten Markttag (0 = heute), -1 = vorerst keiner (Winter) bzw. außerhalb des Endlosspiels unbestimmt
  function marketIn() {
    if (S.mode !== 'endless') return -1;
    // Markttage, die sicher ausfallen (marketSkip-Haken, z. B. „Händler bleibt aus“) – gezählt werden nur Termine bei offenem Saumpfad
    let skip = 0; for (const h of HOOKS.marketSkip) skip += Math.max(0, h(S) || 0);
    let season = S.season, left = SEASONS[season].days - S.seasonDay, off = 0;   // off = Tage bis zum Beginn von „season“
    for (let d = Math.max(0, S.nextMarket - S.day), i = 0; i < 40; i++, d += BALANCE.marketEvery) {
      if (S.seasons) while (d >= off + left) { off += left; season = SEASON_ORDER[(SEASON_ORDER.indexOf(season) + 1) % 4]; left = SEASONS[season].days; }
      if (!SEASONS[season].trader) { if (!S.seasons) return -1; continue; }   // im Winter verstreichen die Termine ungenutzt
      if (skip > 0) { skip--; continue; }
      return d;
    }
    return -1;
  }
  // Jahreslauf: nach days Tagen beginnt die nächste Jahreszeit
  function stepSeason() {
    if (!S.seasons) return;
    if (++S.seasonDay < SEASONS[S.season].days) {
      const n = SEASON_ORDER[(SEASON_ORDER.indexOf(S.season) + 1) % 4];
      if (S.seasonDay === SEASONS[S.season].days - 1 && !SEASONS[n].trader && SEASONS[S.season].trader) Bus.emit('toast', `Der ${SEASONS[n].name} steht vor der Tür: Bald ist der Saumpfad verschneit und der Händler bleibt aus. Leg Vorräte an!`, 'warn');
      return;
    }
    const was = S.season; S.season = SEASON_ORDER[(SEASON_ORDER.indexOf(was) + 1) % 4]; S.seasonDay = 0;
    Bus.emit('season', S.season, was);
    if (!SEASONS[S.season].trader) Bus.emit('toast', `${SEASONS[S.season].name}: Der Saumpfad ist verschneit – bis zum ${SEASONS[SEASON_ORDER[(SEASON_ORDER.indexOf(S.season) + 1) % 4]].name} kommt kein Händler herauf.`, 'warn');
    else if (!SEASONS[was].trader) Bus.emit('toast', `${SEASONS[S.season].name}: Der Saumpfad ist wieder frei, der Händler kommt bald.`, 'good');
    else Bus.emit('toast', `Es wird ${SEASONS[S.season].name}.`);
  }
  // Marktsättigung: Für Waren in BALANCE.satt ({ ware: { n, min } }) zahlt der Händler nur die ersten n Stück voll. Was darüber
  // hinaus in kurzer Zeit auf den Markt kommt, drückt den Preis – linear bis auf den Anteil min bei 2 · n Stück. Die verkaufte
  // Menge steht in S.markt[ware] und halbiert sich jeden Tag (der Markt erholt sich). Andere Waren behalten ihren festen Preis.
  const sattK = (res, g) => { const s = BALANCE.satt[res]; return s ? clamp(1 - (1 - s.min) * Math.max(0, g - s.n) / s.n, s.min, 1) : 1; };
  const glut = res => (S.markt && S.markt[res]) || 0;
  // Preis des nächsten Stücks beim wartenden Händler (0 = nimmt er nicht)
  function priceNow(res) { const t = S.trader; return t && t.prices[res] > 0 ? t.prices[res] * sattK(res, glut(res)) : 0; }
  // Erlös für n Stück, Stück für Stück gerechnet
  function sellValue(res, n) {
    const t = S.trader; if (!t || !(t.prices[res] > 0)) return 0;
    if (!BALANCE.satt[res]) return n * t.prices[res];
    let sum = 0, g = glut(res); for (let i = 0; i < n; i++) sum += t.prices[res] * sattK(res, g + i);
    return sum;
  }
  function sell(res, n) {
    const t = S.trader; if (!t || t.state !== 'waiting') return 0;
    n = Math.min(n, Math.floor(S.res[res] || 0)); if (n <= 0) return 0;
    if (!(t.prices[res] > 0)) return 0;
    let got = sellValue(res, n);
    if (BALANCE.satt[res]) {   // Bruchteile eines Talers gehen nicht verloren, sondern in den nächsten Verkauf (S.marktRest)
      if (!S.markt) S.markt = {}; S.markt[res] = glut(res) + n;
      got += S.marktRest || 0; S.marktRest = got - Math.floor(got + 1e-9); got = Math.floor(got + 1e-9);
    }
    S.res[res] -= n; S.res.taler += got; addStat('sold.' + res, n); addStat('earned', got);
    if (res === 'milch') trimMilk();
    Bus.emit('sold', res, n); return n;
  }
  // Die Milch in den Ställen kann nie mehr sein als der Gesamtvorrat (Rest steht im Almhaus)
  function trimMilk() {
    const st = S.buildings.filter(b => b.type === 'stall' && b.milk > 0);
    let over = st.reduce((s, b) => s + b.milk, 0) - S.res.milch;
    while (over > 0 && st.length) {
      st.sort((a, b) => b.milk - a.milk);
      const cut = Math.min(over, st[0].milk); st[0].milk -= cut; over -= cut;
      if (st[0].milk <= 0) st.shift();
    }
  }
  function buy(res, n) {
    const t = S.trader; if (!t || t.state !== 'waiting') return 0;
    const p = buyPrice(res);
    n = Math.min(n, Math.floor(S.res.taler / p)); if (n <= 0) return 0;
    S.res.taler -= n * p; S.res[res] += n; Bus.emit('bought', res, n); return n;
  }
  // Einkaufspreis beim Händler (je Jahreszeit kann er vom Grundpreis abweichen)
  const buyPrice = res => (S.trader && S.trader.buy && S.trader.buy[res]) || BALANCE.buy[res];

  // ------------------------------ Bedürfnisse ------------------------------
  function stepNeeds(dt) {
    const n = S.needs, pop = S.agents.filter(a => !a.arriving).length || 1;
    S.eatT -= dt;
    if (S.eatT <= 0) {
      S.eatT = BALANCE.eatInterval;
      let need = pop * BALANCE.eatPerHead * BALANCE.rations[S.ration], want = need;
      const worth = f => (BALANCE.prices[f[0]] || 0) / f[1], eaten = {};
      for (const [k, v] of FOOD.slice().sort((a, b) => worth(a) - worth(b))) {
        const take = Math.min(S.res[k], Math.ceil(need / v)); if (take > 0 && need > 0) { S.res[k] -= take; need -= take * v; eaten[k] = take; }
      }
      trimMilk();
      Bus.emit('eaten', eaten, want);   // Mahlzeit: { ware: menge } und der Bedarf in Nährwert (Module: Schmankerl, Statistik)
      S.fed = clamp(1 - Math.max(0, need) / want, 0, 1);
      if (S.fed < 0.5 && S.hungerDay !== S.day) { S.hungerDay = S.day; Bus.emit('toast', 'Die Vorräte sind aufgebraucht – deine Leute hungern!', 'warn'); }   // einmal am Tag genügt
    }
    // Heizen: im Winter braucht jedes bewohnte Haus Brennholz, sonst frieren die Leute
    let heat = SEASONS[S.season].heat || 0;
    for (const h of HOOKS.heat) heat = h(heat, S);   // heat-Haken: Module ändern den Brennholzbedarf (Hochgebirge: längere Heizzeit, Wettersturz)
    if (!heat) S.warm = 1;
    else {
      S.heatT -= dt;
      if (S.heatT <= 0) {
        S.heatT = BALANCE.heatInterval / Math.max(0.1, diff('heat'));   // milder Winter: seltener nachlegen
        // eine Kammer im Stall wärmt das Vieh mit: BUILDINGS.wirt.roomHeat = Anteil des Brennholzes für eine Kammer unter diesem Dach
        let homes = 0; for (const b of S.buildings) if (b.prog >= 1 && prop(b, 'housing') && S.agents.some(a => a.home === b.id && !a.arriving)) { const w = b.host && getB(b.host), k = w && BUILDINGS[w.type].roomHeat; homes += k === undefined || !w ? 1 : k; }
        // Ohne besetzte Holzfällerhütte bleiben die Bretter für eine neue Hütte unangetastet – lieber frieren als nie wieder Holz haben
        const cutter = S.buildings.some(b => b.type === 'holzfaeller' && usable(b) && b.worker), keep = cutter ? 0 : ((BUILDINGS.holzfaeller.cost || {}).bretter || 0);
        const need = homes * heat + (S.heatR || 0), want = Math.ceil(need - 0.999); S.heatR = need - want;   // halbe Scheite (Kammer im Stall) werden zur nächsten Runde mitgezählt
        const take = Math.min(want, Math.max(0, Math.floor(S.res.bretter) - keep));
        S.res.bretter -= take; if (take) addStat('burned.bretter', take);
        const was = S.warm; S.warm = want ? take / want : 1;
        if (S.warm < 1 && was >= 1) Bus.emit('toast', 'Das Brennholz ist aus – deine Leute frieren! Schlag Holz oder kauf Bretter.', 'warn');
      }
    }
    const foodT = S.fed < 0.5 ? 12 : BALANCE.rationFood[S.ration] * S.fed;
    let hs = 0, cnt = 0;
    for (const a of S.agents) { if (a.arriving) continue; const h = a.home && getB(a.home); hs += h ? comfortOf(h) - (h.stink || 0) : 20; cnt++; }   // h.stink: Geruch eines nahen Saustalls (2e_sau.js)
    let faith = 20; for (const b of S.buildings) if (b.prog >= 1 && BUILDINGS[b.type].faith) faith = Math.max(faith, prop(b, 'faith'));
    for (const h of HOOKS.faith) faith = Math.max(faith, h(S) || 0);   // faith-Haken: Glaubensquellen, die keine Gebäude sind (Gipfelkreuz)
    const k = Math.min(1, dt * 0.35);
    n.food = lerp(n.food, foodT, k); n.housing = lerp(n.housing, (cnt ? hs / cnt : 50) * (0.35 + 0.65 * S.warm), k); n.faith = lerp(n.faith, faith, k); n.fest = lerp(n.fest, 40 + S.festBoost, k);
    S.festBoost = Math.max(0, S.festBoost - dt * 0.05);
    S.sat = n.food * 0.4 + n.housing * 0.3 + n.faith * 0.15 + n.fest * 0.15;
    S.workSpeed = (0.7 + 0.5 * S.sat / 100) * (SEASONS[S.season].work || 1) * (0.8 + 0.2 * S.warm);   // Winter und Kälte bremsen die Arbeit
  }
  function setRation(r) { S.ration = clamp(r, 0, 2); Bus.emit('ration', S.ration); }

  // ------------------------------- Statistik -------------------------------
  function addStat(key, n) { S.stats[key] = (S.stats[key] || 0) + n; }
  const stat = key => S.stats[key] || 0;

  // Schwierigkeitsgrad: Faktor einer Stellschraube aus BALANCE.diff[S.diff] (Daten und Umschalten in 2c_schwierigkeit.js); unbekannt = 1
  const diff = key => { const d = S && BALANCE.diff && BALANCE.diff[S.diff], v = d && d[key]; return typeof v === 'number' ? v : 1; };

  // ------------------------------ Spielstart -------------------------------
  function newGame(mission) {
    const st = mission.start;
    Terrain.configure(mission.map);   // Karte der Mission (fehlt = klein); baut Gelände, Welt und Wegegitter bei Bedarf neu
    S = {
      v: SAVE_VERSION, map: { size: Terrain.map.size, seed: Terrain.map.seed, land: Terrain.map.land }, mission: mission.id, mode: mission.mode || (mission.id === 'menu' ? 'menu' : 'tutorial'), season: mission.season || 'sommer', diff: mission.diff || 'normal',
      t: 0, day: 1, clock: st.clock, frozenClock: !!st.frozenClock, nextId: 1,
      res: Object.assign(Object.fromEntries(RES_ORDER.map(k => [k, 0])), st.res),
      stats: {}, flags: {}, unlocked: (st.unlocked || []).slice(), buildings: [], agents: [], cows: [], trees: {}, holds: {},
      bushes: World.bushes.map(() => ({ n: BALANCE.bushMax, t: 0, hold: null })),
      weather: { type: st.weather, t: 1e9, then: null, thenDur: 0, cover: WEATHER[st.weather].cover, rain: 0, dark: 0, wind: 0.6, lt: 3 },
      ration: st.ration || 0, eatT: BALANCE.eatInterval, fed: 1, heatT: BALANCE.heatInterval, warm: 1, festBoost: 0,
      needs: { food: BALANCE.rationFood[st.ration || 0], housing: 60, faith: 80, fest: 40 }, sat: 60, workSpeed: 1,
      immT: 6, trader: null, nextMarket: 2, seasonDay: 0, seasons: !!mission.seasons, tut: { step: 0, phase: 'intro', done: {} }, jobT: 0,
    };
    rebuildNav(); buildForest();
    for (const b of st.buildings) place(b.type, b.x, b.z, b.rot, { free: true, instant: true });
    const alm = S.buildings.find(b => b.type === 'almhaus');
    for (const a of st.agents || []) addAgent(Object.assign({ home: alm && alm.id }, a));
    if (st.knechte) for (let i = 0; i < st.knechte; i++) {
      const h = housing().free.find(b => b.type === 'wohnhuette'); if (!h) break;
      const d = doorOf(h); addAgent({ ...freshPerson(), x: d[0] + i % 2, z: d[1] + 1, home: h.id });
    }
    assignJobs();
    if (st.cows) {
      const stall = S.buildings.find(b => b.type === 'stall');
      for (let i = 0; i < st.cows; i++) {
        const c = { id: S.nextId++, name: freshName(NAMES.cow, S.cows.map(c => c.name)), x: 0, z: 0, hd: Math.random() * TAU, state: 'graze', next: 'graze', anim: 'graze', milk: Math.random(), t: Math.random() * 8, stall: stall.id, hold: null, pi: 0, hue: i % 3, path: [] };
        const p = pasturePoint(c); c.x = p[0]; c.z = p[1]; S.cows.push(c);
      }
    }
    if (S.mode === 'endless') unlockAll();
    for (const h of HOOKS.newGame) h(S, mission);
    stepNeeds(0.01);
    Bus.emit('state:new', S);
    return S;
  }
  // Spielstände älterer Versionen werden Schritt für Schritt angehoben: MIGRATIONS[n] macht aus Version n die Version n + 1.
  // Wer das Format des Kernzustands ändert, erhöht SAVE_VERSION und ergänzt hier den passenden Schritt.
  const SAVE_VERSION = 2;
  const MIGRATIONS = { 1: migrate1 };
  function migrate() {
    for (let v = S.v || 1; v < SAVE_VERSION; v++) {
      if (!MIGRATIONS[v]) throw new Error(`Spielstand der Version ${v} wird nicht mehr unterstützt`);
      MIGRATIONS[v](); S.v = v + 1;
    }
    for (const k of RES_ORDER) if (S.res[k] === undefined) S.res[k] = 0;
    if (!S.diff) S.diff = 'normal';   // Stände aus der Zeit vor den Schwierigkeitsgraden
    if (S.warm === undefined) { S.warm = 1; S.heatT = BALANCE.heatInterval; }
    if (S.nextMarket === undefined) { S.nextMarket = S.day + 1; S.seasonDay = 0; S.seasons = S.mode === 'endless'; if (S.trader && S.trader.t < 1e6 && S.mode !== 'endless') S.trader.t = 1e9; }
    if (S.mode === 'endless') unlockAll();   // auch Gebäude, die es beim Speichern noch nicht gab
    for (const h of HOOKS.migrate) h(S);   // jedes Modul ergänzt seine Felder selbst (muss mehrfach aufrufbar sein)
  }
  // Im Endlosspiel steht alles Baubare zur Verfügung
  function unlockAll() { for (const t of BUILD_ORDER) if (BUILDINGS[t] && BUILDINGS[t].cost && !S.unlocked.includes(t)) S.unlocked.push(t); }
  function migrate1() {
    for (const b of S.buildings) if (b.type === 'stall' && b.milk === undefined) b.milk = 0;
    if (S.trader) for (const k in BALANCE.prices) if (S.trader.prices[k] === undefined) S.trader.prices[k] = BALANCE.prices[k];
    const seenA = [], seenC = [];   // doppelte Namen („Knecht“, „Kuh“) ersetzen
    for (const a of S.agents) { if (seenA.includes(a.name) || a.name === 'Knecht') a.name = freshName(NAMES.knecht, seenA.concat(S.agents.map(q => q.name)), NAMES.hof); seenA.push(a.name); }
    for (const c of S.cows) { if (seenC.includes(c.name) || c.name === 'Kuh') c.name = freshName(NAMES.cow, seenC.concat(S.cows.map(q => q.name))); seenC.push(c.name); }
  }
  // Texte aus dem Spielstand landen in der Oberfläche: Spitzklammern überall entfernen, Namen auf harmlose Zeichen beschränken
  function cleanText(o, depth = 0) {
    if (!o || typeof o !== 'object' || depth > 12) return;
    for (const k in o) {
      const v = o[k];
      if (typeof v === 'string') { if (k === 'name') o[k] = v.replace(/[<>&"'`\\]/g, '').slice(0, 48); else if (v.indexOf('<') >= 0 || v.indexOf('>') >= 0) o[k] = v.replace(/[<>]/g, ''); }
      else if (v && typeof v === 'object') cleanText(v, depth + 1);
    }
  }
  function load(json) {
    // Scheitert das Laden (kaputt, zu neu, nicht migrierbar), bleibt der laufende Zustand unberührt und der Aufrufer bekommt den Fehler
    const prev = S;
    try {
      S = typeof json === 'string' ? JSON.parse(json) : json;
      if (!S || typeof S !== 'object' || !S.res || !Array.isArray(S.buildings) || !Array.isArray(S.agents)) throw new Error('Spielstand ist unvollständig');
      if ((S.v || 1) > SAVE_VERSION) throw new Error('Spielstand stammt aus einer neueren Spielversion');
      // Zuerst die Welt dieses Stands aufbauen (alte Stände: klein) – alles Weitere rechnet schon mit Gelände und Wegegitter
      cleanText(S);
      S.map = Terrain.sizeOf(S.map);   // alte Stände: klein, Alm
      Terrain.configure(S.map);
      migrate();
      rebuildNav(); buildForest(); raeumen();
    } catch (e) {
      // zurück zum vorigen Stand – samt seiner Karte (die Module richten ihre kartenabhängigen Zwischenspeicher über migrate wieder ein)
      S = prev; if (S) { if (Terrain.configure(S.map)) for (const h of HOOKS.migrate) h(S); rebuildNav(); buildForest(); }
      throw e;
    }
    Bus.emit('state:new', S);
    return S;
  }
  const serialize = () => JSON.stringify(S);

  // -------------------------------- Takt -----------------------------------
  function update(dt) {
    S.t += dt;
    if (!S.frozenClock) {
      const night = S.clock > nightFrom() + 0.5 || S.clock < nightTo() - 0.5;
      S.clock += dt * 24 / BALANCE.dayLength * (night ? BALANCE.nightSpeed : 1);
      if (S.clock >= 24) { S.clock -= 24; S.day++; stepSeason(); if (S.markt) for (const k in S.markt) { S.markt[k] *= 0.5; if (S.markt[k] < 0.5) delete S.markt[k]; } Bus.emit('newday', S.day); }
    }
    stepWeather(dt);
    for (const b of S.buildings) {
      if (b.prog < 1) {
        if ((b.rod && b.rod.left.length) || b.wartet) continue;   // der Bauplatz wird noch gerodet · b.wartet: die Baustelle wartet auf Material (Bergalm, 2n_saumzug.js)
        b.prog += dt / BUILDINGS[b.type].buildTime;
        if (b.prog >= 1) { b.prog = 1; Bus.emit('building:done', b); S.jobT = 0; }
      }
      if (b.up && !b.wartet) { b.up -= dt; if (b.up <= 0) { delete b.up; b.lvl = (b.lvl || 0) + 1; S.jobT = 0; Bus.emit('building:upgraded', b); if (!BUILDINGS[b.type].wall && !BUILDINGS[b.type].gate) Bus.emit('toast', `${prop(b, 'name')} ist fertig ausgebaut.`, 'good'); } }   // Wandstücke meldet 2m_stein.js gesammelt
      if (b.busyT > 0) b.busyT -= dt;
      if (b.slots && b.prog >= 1) {
        // S.keepKaese: so viele Laibe Jungkäse bleiben für Küche, Gasthaus und Handel im Vorrat, statt in den Keller zu wandern
        const cap = prop(b, 'slots'), ripen = (b.lvl && prop(b, 'ripen')) || 1;   // tiefer Keller (Ausbaustufe): mehr Plätze, reift schneller
        while (b.slots.length < cap && S.res.kaese >= 1 + (S.keepKaese || 0)) { S.res.kaese -= 1; b.slots.push(0); }
        for (let i = b.slots.length - 1; i >= 0; i--) {
          b.slots[i] += dt / BALANCE.ripenTime * ripen;
          if (b.slots[i] >= 1) { b.slots.splice(i, 1); S.res.bergkaese += 1; addStat('produced.bergkaese', 1); Bus.emit('produced', 'bergkaese', 1, { x: b.x, z: b.z }); }
        }
      }
    }
    S.jobT -= dt; if (S.jobT <= 0) { S.jobT = 1; assignJobs(); adoptStrays(); assignPastures(); rehome(); }
    for (const a of S.agents) stepAgent(a, dt);
    for (const c of S.cows) stepCow(c, dt);
    stepTrader(dt);
    stepNeeds(dt);
    // Sträucher & Bäume wachsen nach
    const grow = SEASONS[S.season].grow === undefined ? 1 : SEASONS[S.season].grow;   // im Winter wächst nichts nach
    for (const b of S.bushes) if (b.n < BALANCE.bushMax) { b.t += dt * grow; if (b.t >= BALANCE.bushRegrow) { b.t = 0; b.n++; } }
    for (const k in S.trees) if (S.trees[k] > 0) { S.trees[k] -= dt * grow; if (S.trees[k] <= 0) { delete S.trees[k]; Bus.emit('tree:regrow', +k); } }
    // Zuzug aus dem Tal
    Guard.run(HOOKS.update, 'Sim.hooks.update', dt, S);   // ein Fehler in einem Modul hält die übrigen nicht auf
    const h = housing();
    if (S.agents.length < h.cap && h.free.length) { S.immT -= dt; if (S.immT <= 0) { S.immT = BALANCE.immigration; spawnKnecht(h.free[0]); } }
  }

  return {
    get S() { return S; }, newGame, load, serialize, update, diff,
    canPlace, canAfford, place, demolish, rectOf, doorOf, localToWorld, getB, getA, builtOf,
    buyCow, removeCow, cowBlock, milkCow, milkBlock, adoptStrays, isNight, setShelter, imHaus, cowsSheltered, cowsGrazing, setWeather, spawnTrader, sell, buy, setRation,
    stat, addStat, housing, findPath, MARKET, marketIn, buyPrice, nightFrom, nightTo, depot,
    // Übergang ins Endlosspiel (nach einer Mission): Jahreslauf und Markttage beginnen
    unlockAll,
    // Module richten sich über Sim.hooks.endless darauf ein (z. B. Heu für den ersten Winter, siehe 2a_jahr.js)
    goEndless() { S.mode = 'endless'; unlockAll(); S.seasons = true; S.nextMarket = Math.max(S.nextMarket || 0, S.day + 1); for (const h of HOOKS.endless) h(S); },
    damage, repair, repairCost, hpOf, usable, SAVE_VERSION, priceNow, sellValue, glut,
    setStaff, staffOf, maxStaff, crewOf, pastureOfStall, setPasture, moveCow, moveCowBlock, assignPastures,
    setKeepKaese(n) { S.keepKaese = clamp(Math.round(n), 0, 20); },
    prop, comfortOf, worth, upgrade, nextLevel, annexesOf, annexOptions, addAnnex, annexBlock, annexCost,
    hooks: HOOKS,
    // Innenleben für Erweiterungsmodule (nicht für Oberfläche/Grafik gedacht)
    X: { aussenrum, GEWITTER, GEWITTER_DIENST, gewitter, schutz, imHaus, PLANNERS, ACTIONS, DUTIES, DUTY_END, endDuty, NIGHT, depot, go, anim, act, wait, follow, freeCell, los, nearestB, addAgent, freeAgent, releaseHolds, trailFromValley, FENCES, toLocal, eckenweg, heraus, rectO, baueHindernisse, get solids() { return solids; }, zaunQuer: (ax, az, bx, bz) => fenceList.some(F => zaunQuer(F, [ax, az], [bx, bz])),
      done, isNight, driveToStall, trimMilk, liveIn, rehome, isUnlocked, get navWater() { return navWater; }, cellX, cellZ, pasturePoint, freshName, freshPerson, rebuildNav, assignJobs, VALLEY, cellOf, CELL,
      blocked: (x, z) => { const c = cellOf(x, z); return c < 0 || !!nav[c]; },
      // Ring ohne Tor: wandTrennt(ax, az, bx, bz) = zwischen den Stellen liegt eine Wand ohne Tor; inWand(x, z) = Stelle in einem Wandstück (kein Tor);
      // wandVor(x0, z0, x1, z1) = der Schritt führte in ein Wandstück (für Läufer ohne follow); cowHalt(kuh) = Kuh am Wegende vor der Wand anhalten
      wandTrennt, inWand: wallCell, wandVor: (x0, z0, x1, z1) => wallN > 0 && wallCell(x1, z1) && !wallCell(x0, z0), cowHalt, wandMeldung,
      // Palisaden: Wege der Feinde (null = nicht erreichbar), Weg ohne Wände (zum Durchbrechen), Wandstück an einer Stelle, Raster-Einrasten
      pathRaw: (ax, az, bx, bz) => findPath(ax, az, bx, bz, false, true),   // Weg der Feinde ohne Rücksicht auf Wände (ohne Weg: Luftlinie)
      pathFoe: (ax, az, bx, bz) => pathOn(navFoe, ax, az, bx, bz), pathOpen: (ax, az, bx, bz) => pathOn(navOpen, ax, az, bx, bz),
      blockedFoe: (x, z) => { const c = cellOf(x, z); return c < 0 || !!navFoe[c]; }, wallAt: (x, z) => { const c = cellOf(x, z); return c < 0 ? 0 : wallId[c]; },
      wallCount: () => wallN, snap: gridSnap, get NN() { return NN; },
      // Wald: Dichte 0…1 an einer Stelle, Bäume in Rechteck/Umkreis, Waldanteil einer Luftlinie, Raster neu aufbauen
      forestAt, treesIn, treesNear, lineForest, buildForest, treeUp, siteMargin, WOOD_DENSE, wood: X_WOOD, get navForest() { return navForest; } },
  };
})();
// „Händler bleibt aus“ (23_ereignisse.js): Solange die Sperre läuft, fallen ihre restlichen Markttage aus – Sim.marketIn() zählt sie mit.
Sim.hooks.marketSkip.push(() => { const e = Sim.events && Sim.events.blockade && Sim.events.blockade(); return e && !e.cleared ? e.left || 0 : 0; });
