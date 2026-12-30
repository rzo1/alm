// ---------------------------------------------------------------------------
// STEIN (Darstellung): Modell des Steinbruchs, Steinmauer und Steintor, Block und Pickel der Steinbrecher, Symbol der Ware,
// Infofenster (Steinbruch; Wandstück: Abschnitt/Ring ausbauen), Almanach-Seite, Klänge. Logik: 2m_stein.js.
//
// Steinmauern zeichnet diese Datei gemeinsam (InstancedMesh je Bauteil: Mauerarme und Pfeiler in vier Schadensstufen, Trümmer) – je Wandstück
// ein Pfeiler in der Zellenmitte und ein Arm zu jedem Nachbarn (Wand oder Tor, Holz oder Stein); so schließen Linien und Ecken lückenlos, und
// der Mischzustand stößt sauber an die Stämme der Palisade (63_kampf_view.js zeichnet nur noch die hölzernen Stücke). Während des
// Ausbaus wächst der Stein zwischen den Stämmen hoch; ist das Stück fertig, verschwinden die Stämme.
// Schaden (Stufen aus KampfView.stage: heil · angeschlagen · Bresche · Ruine): ausgebrochene Zinnen und Risse, dann eine Bresche in der
// Zellenmitte, zuletzt nur noch der Mauerfuß – dazu herabgefallene Steine beiderseits. Das Steintor baut sein Modell je Stufe neu
// (Gfx.remodel, angestoßen von 63_kampf_view.js); seine Flügel sind eigene Teile (KampfView.GATE) und stehen offen, solange kein Feind naht.
// Der Steinbruch sieht je Standort anders aus (Sim.stein.site: Geröllfeld, Felsblöcke, Lesesteine); Fels und Blöcke tragen im Winter Schnee
// (Material 'rock').
// ---------------------------------------------------------------------------
(() => {
  const C = BALANCE.stein, st = Sim.stein;
  const GREY = 0xa9a49a, DARK = 0x8a857c, LITE = 0xc3beb3, WOODC = 0x7a5a3c, WOODD = 0x5a4330, IRON = 0x2c2e32;
  const WALL_H = 2.45, WALL_T = 0.78, MERLON = 0.5;   // Mauerhöhe bis zum Wehrgang, Dicke, Höhe der Zinnen
  const stage = KampfView.stage;

  // ------------------------------ Steinbruch --------------------------------
  // Hinten die Abbauwand mit drei Bänken (oben verwittert, unten frisch gebrochen, Bohrlöcher und Keile), daneben die Schutthalde; links vorn
  // die Werkhütte mit Werkzeug, in der Mitte das Dreibein mit Flaschenzug und Haspel, rechts vorn der Blockstapel auf Lagerhölzern, davor der
  // Werkstein auf dem Bock. Eingang (Lagerplatz) vorn. Hinter und neben der Wand fällt der gewachsene Fels als unregelmäßiger Rücken zum
  // Gelände ab (ruecken: kantige Flächen, flache Stellen und der Fuß tragen Gras bzw. Schutt) – keine senkrechte Rückwand.
  // Je Standort anders: am Geröllfeld eine breite, dunkelgraue Wand zwischen Schuttkegeln, an Felsblöcken ein angebrochener, bemooster
  // Felskopf, auf der Wiese ein angeschnittener Wiesenbuckel (Grasnarbe, Erdschicht, darunter der helle Stein) mit Lesesteinhaufen und Schlitten.
  // Farben: gewachsener Fels wie die Felsblöcke bzw. das Geröll der Landschaft, frischer Bruch und behauene Blöcke etwas heller – nie weiß.
  const PAL = {
    geroell: { rock: [0x46484c, 0x505256, 0x3e4044, 0x585a5d], cut: [0x66686b, 0x707173, 0x5d5f62], block: [0x7c7d7e, 0x868787, 0x737475], moss: 0 },
    fels: { rock: [0x70726e, 0x7a7c77, 0x666864, 0x82837e], cut: [0x8a8983, 0x94928b, 0x81807a], block: [0x8c8982, 0x959189, 0x837f79], moss: 0x4a6426 },
    lese: { rock: [0x6f6d66, 0x79766e, 0x65635d, 0x817e76], cut: [0x89867d, 0x938f86, 0x807d75], block: [0x8c8982, 0x959189, 0x837f79], moss: 0x4a6426 },
  };
  const BLOCK = [0x837f79, 0x8c8982, 0x7a7771], ERDE = 0x5a4632;   // getragener Block; Erdschicht unter der Grasnarbe
  Models.B.steinbruch = (b, hAt, o) => {
    const ref = o && o.ref, art = ref ? st.site(ref.x, ref.z).art : 'fels', kind = PAL[art] ? art : 'fels', P = PAL[kind], BLOCK = P.block, r = mulberry32(41);
    const G = (x, z) => Math.min(0.08, hAt(x, z));   // folgt dem Gelände selbst: keine gemauerte Terrasse unter dem Bruch
    const pick = a => a[Math.floor(r() * a.length)];
    const chunk = (x, y, z, s, sy, c, mat) => b.add(mat || 'rock', new THREE.IcosahedronGeometry(s, mat ? 1 : 0), { x, y, z, sy: sy || 0.7, sz: 0.8 + r() * 0.4, ry: r() * 6, rx: mat ? 0 : (r() - 0.5) * 0.5, c: c === undefined ? pick(P.rock) : c });
    // großer Brocken: verbeulter, kantiger Fels (keine Würfelform); oben auf Wunsch ein Graspolster
    const brocken = (x, z, s, sy, c) => {
      const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, sd = Math.floor(r() * 1e4);
      for (let i = 0; i < p.count; i++) { const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i), hsh = Math.sin(vx * 12.9898 + vy * 78.233 + vz * 37.719 + sd) * 43758.5453, f = 0.72 + 0.5 * (hsh - Math.floor(hsh)); p.setXYZ(i, vx * f, vy * f, vz * f); }
      g.computeVertexNormals();
      b.add('rock', g, { x, y: G(x, z) + s * sy * 0.22, z, sx: s, sy: s * sy, sz: s * (0.85 + r() * 0.3), ry: r() * 6, c: c === undefined ? pick(P.rock) : c });
    };
    const quad = (x, y, z, w, h, d, c, ry) => b.box('rock', w, h, d, x, y, z, { c, ry: ry || 0 });
    const g0 = G(0, -1.2);
    // Abbauwand: Bänke von hinten (hoch) nach vorn (niedrig); jede Bank aus nebeneinander gebrochenen Quadern mit versetzten Kanten.
    // soil: Erdschicht unter der Grasnarbe (Wiesenbuckel) – dann ist auch die oberste Bank frisch gebrochen.
    const face = (x0, x1, rows, soil) => {
      for (let k = 0; k < rows.length; k++) {
        const [zb, zf, h] = rows[k]; let x = x0;
        while (x < x1 - 0.2) {
          const w = Math.min(x1 - x, 0.75 + r() * 0.85), u = ((x + w / 2) - (x0 + x1) / 2) / ((x1 - x0) / 2), fall = 1 - 0.42 * u * u * (k === 0 ? 1 : 0.6);
          const top = g0 + h * fall * (k === 0 ? 0.93 + r() * 0.17 : 0.9 + r() * 0.2), zc = (zb + zf) / 2 + (r() - 0.5) * 0.16, bot = Math.min(G(x + w / 2, zf), G(x + w / 2, zb), G(x, zf), G(x + w, zf)) - 0.9;
          const ry = (r() - 0.5) * 0.1, rz = (r() - 0.5) * 0.07, d = zf - zb + 0.1;
          b.box('rock', w + 0.04, top - bot, d, x + w / 2, bot, zc, { c: k === 0 && !soil ? pick(P.rock) : pick(P.cut), ry, rz });
          if (h > 0.7 && r() < 0.8) b.box('rock', w * 0.9, 0.035, 0.03, x + w / 2, top - (top - g0) * (0.35 + r() * 0.3), zc + d / 2, { c: 0x2f2e2c, ry });   // Schichtfuge
          if (k === 0 && soil) b.box('plain', w + 0.05, 0.2, d + 0.03, x + w / 2, top - 0.12, zc, { c: ERDE, ry, rz });                                         // Erdschicht
          if (k > 0 && r() < 0.7) b.box('rock', 0.045, Math.min(1.1, h * 0.7), 0.03, x + w * (0.3 + r() * 0.4), top - Math.min(1.1, h * 0.7) - 0.04, zf + 0.05 + (zc - (zb + zf) / 2), { c: 0x2f2e2c });   // Bohrloch-Spur an der Bruchfläche
          x += w;
        }
      }
    };
    // Felsrücken: ein verbeultes Höhenfeld, das sich als Kuppe über die oberste Bank legt (knapp hinter deren Bruchfläche taucht es in die
    // Quader ein) und nach hinten und zu den Seiten bis unter das Gelände abfällt. Steile Flächen sind Fels, flache und der Fuß tragen Gras
    // (turf = Anteil) – am Geröll bleibt alles Stein.
    const ruecken = (x0, x1, zb, zf, H, turf, lift) => {
      const SW = 1.2, ZB = -3.85, X0 = x0 - SW, X1 = x1 + SW, zt = zf - 0.07, Z1 = zt + 0.9, nx = Math.round((X1 - X0) / 0.55), V = [];
      const zs = [0, 0.28, 0.55, 0.8, 1].map(t => lerp(ZB, zb, t)).concat([(zb + zt) / 2, zt, zt + 0.012, zt + 0.45, Z1]), nz = zs.length - 1;
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const rim = i === 0 || i === nx || j === 0 || j === nz, edge = j === 6 || j === 7, jx = rim || edge ? 0 : (r() - 0.5) * 0.28, jz = rim || edge ? 0 : (r() - 0.5) * 0.2;
        const x = lerp(X0, X1, i / nx) + jx, z = zs[j] + jz, inside = x > x0 + 0.02 && x < x1 - 0.02;
        const ux = x < x0 ? (x0 - x) / SW : x > x1 ? (x - x1) / SW : 0, uz = z < zb ? (zb - z) / (zb - ZB) : z > zt ? (z - zt) / (Z1 - zt) : 0;
        const d = rim ? 1 : Math.min(1, Math.hypot(ux, uz)), u = clamp((x - (x0 + x1) / 2) / ((x1 - x0) / 2), -1, 1), fall = 1 - 0.42 * u * u;
        let prof = Math.pow(1 - d, z > zt ? 1.5 : 0.85) * (rim ? 1 : 0.94 + r() * 0.2);
        if (inside && j === 6) prof = 0.84; else if (inside && j > 6) prof = 0;   // taucht hinter der Bruchfläche in die Quader und bleibt unter den Bänken
        V.push([x, G(x, z) - 0.3 + (H * fall * 1.04 + (lift || 0) + 0.3) * prof, z, d]);
      }
      const lists = { turf: [], r0: [], r1: [], r2: [] };
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const a = V[j * (nx + 1) + i], c = V[j * (nx + 1) + i + 1], e = V[(j + 1) * (nx + 1) + i], f = V[(j + 1) * (nx + 1) + i + 1];
        for (const [p, q, s] of ((i + j) % 2 ? [[a, e, c], [c, e, f]] : [[a, e, f], [a, f, c]])) {
          const ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = s[0] - p[0], by = s[1] - p[1], bz = s[2] - p[2];
          const nyv = az * bx - ax * bz, nl = Math.hypot(ay * bz - az * by, nyv, ax * by - ay * bx) || 1, ny = nyv / nl, dm = (p[3] + q[3] + s[3]) / 3;
          const L = turf && (ny > (turf >= 1 ? 0.42 : 0.8) || dm > 0.74 || (ny > 0.62 && r() < turf)) ? lists.turf : lists['r' + Math.floor(r() * 3)];
          L.push(p[0], p[1], p[2], q[0], q[1], q[2], s[0], s[1], s[2]);
        }
      }
      for (const k in lists) { if (!lists[k].length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lists[k], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(lists[k].length / 3 * 2), 2)); g.computeVertexNormals();
        b.add(k === 'turf' ? 'ground' : 'rock', g, { c: k === 'turf' ? P.moss : P.rock[+k[1]] }); }
    };
    // Haufwerk: Kegel aus kantigem Schutt
    const heap = (x, z, rad, h, n, cols) => { for (let i = 0; i < n; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * rad, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d * 0.8, s = 0.16 + r() * 0.22 + (1 - d / rad) * 0.08; chunk(px, G(px, pz) + Math.max(0, h * (1 - d / rad)) + s * 0.1, pz, s, 0.75, pick(cols || P.rock)); } };
    if (kind === 'geroell') {
      face(-3.3, 3.3, [[-2.55, -1.9, 3.0], [-1.9, -1.4, 1.95], [-1.4, -0.9, 0.95]]); ruecken(-3.3, 3.3, -2.55, -1.9, 3.0, 0);
      for (const [x, z, s] of [[-3.5, -1.2, 0.7], [3.55, -1.3, 0.75], [-3.9, -2.6, 0.6], [3.8, -2.9, 0.65], [-1.6, -3.7, 0.55], [1.2, -3.8, 0.6]]) brocken(x, z, s, 0.8);
      heap(-2.75, -0.35, 1.0, 0.75, 16); heap(2.55, -0.15, 1.35, 1.05, 30, P.rock.concat(P.cut)); heap(0.2, -3.6, 1.6, 0.3, 14);
    } else if (kind === 'fels') {
      face(-2.5, 2.3, [[-2.55, -1.9, 2.7], [-1.9, -1.4, 1.75], [-1.4, -0.9, 0.85]]); ruecken(-2.5, 2.3, -2.55, -1.9, 2.7, 0.3);
      // Brocken des Felskopfs neben den unteren Bänken und am Fuß des Rückens
      for (const [x, z, s, sy] of [[-3.0, -1.35, 0.85, 0.95], [2.85, -1.4, 0.9, 0.9], [-3.45, -0.75, 0.5, 0.7], [3.3, -0.8, 0.5, 0.7], [-2.9, -3.5, 0.55, 0.8], [2.2, -3.75, 0.5, 0.75]]) brocken(x, z, s, sy);
      heap(2.6, -0.2, 1.1, 0.8, 20, P.rock.concat(P.cut));
    } else {
      // Lesesteine: ein Wiesenbuckel, vorn angeschnitten – Grasnarbe, Erdschicht, darunter zwei Bänke hellen Steins; rechts vorn der Lesesteinhaufen
      face(-2.9, 2.9, [[-2.5, -1.85, 1.75], [-1.85, -1.25, 0.8]], true); ruecken(-2.9, 2.9, -2.5, -1.85, 1.75, 1, 0.34);
      for (const [x, z, s] of [[-3.3, -1.3, 0.55], [3.3, -1.5, 0.6]]) brocken(x, z, s, 0.7);
      for (let i = 0; i < 30; i++) { const t = r(), px = 2.3 + t * 1.3 + (r() - 0.5) * 0.5, pz = -0.9 + t * 1.3 + (r() - 0.5) * 0.8, s = 0.17 + r() * 0.2; b.ball('rock', s, px, G(px, pz) + 0.12 + r() * 0.5 * (1 - Math.abs(t - 0.5) * 1.6), pz, { sy: 0.7, ry: r() * 6, c: pick(P.rock.concat(P.cut)), detail: 1 }); }
      // Steinschlitten: zwei Kufen, Querhölzer, ein Brocken darauf
      const sx = -0.7, sz = -0.45, sg = G(sx, sz);
      b.at(sx, sg, sz, 0.5, () => { for (const z of [-0.32, 0.32]) b.box('wood', 1.7, 0.14, 0.12, 0, 0.0, z, { c: WOODD }); for (const x of [-0.5, 0.1, 0.6]) b.box('wood', 0.14, 0.08, 0.86, x, 0.14, 0, { c: WOODC }); chunk(-0.1, 0.5, 0, 0.36, 0.75, pick(P.cut)); chunk(0.45, 0.4, 0.1, 0.24, 0.8); });
    }
    // Keile in der mittleren Bank und ein halb gelöster Quader davor
    if (kind !== 'lese') { for (const x of [-0.9, -0.55, -0.2]) b.box('metal', 0.06, 0.26, 0.06, x, g0 + 1.72, -1.6, { c: 0x4a4c50, rz: 0.15 }); quad(-0.55, G(-0.55, -0.55) - 0.1, -0.55, 1.0, 0.62, 0.55, pick(P.cut), 0.22); }
    // Werkhütte links vorn: Pultdach, Rück- und Seitenwand aus Brettern, Werkbank, Werkzeug an der Wand
    const lo = kind === 'lese' ? 0.4 : 0, hx = -2.35 - lo * 0.4, hz = 1.55 + lo * 0.75, hg = G(hx, hz);   // auf der Wiese niedriger und weiter vorn: die Bruchkante dahinter bleibt frei
    b.at(hx, hg, hz, 0, () => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', 0.17, (sx > 0 ? 2.72 : 2.2) - lo + 0.7, 0.17, sx * 1.0, -0.7, sz * 0.9, { c: WOODD });
      b.add('roof', new THREE.BoxGeometry(2.75, 0.13, 2.6), { x: 0, y: 2.5 - lo, z: 0, rz: 0.24, c: 0x5f564d });
      b.box('wood', 0.08, 1.75 - lo, 1.8, -1.0, 0.1, 0, { c: WOODC }); b.box('wood', 2.0, 1.45, 0.08, 0, 0.1, -0.9, { c: 0x86643f });
      b.beam('wood', [-1.0, 2.15 - lo, -0.9], [1.0, 2.66 - lo, -0.9], 0.1, { c: WOODD }); b.beam('wood', [-1.0, 2.15 - lo, 0.9], [1.0, 2.66 - lo, 0.9], 0.1, { c: WOODD });
      b.box('wood', 0.6, 0.08, 1.4, -0.62, 0.72, 0.05, { c: 0x8a6a48 }); for (const z of [-0.5, 0.6]) b.box('wood', 0.5, 0.9, 0.1, -0.62, -0.18, z, { c: WOODD });   // Werkbank
      b.box('metal', 0.1, 0.1, 0.26, -0.6, 0.8, -0.2, { c: 0x55585d }); b.box('wood', 0.05, 0.05, 0.4, -0.55, 0.8, 0.35, { c: 0x8a6a48 });   // Fäustel und Eisen auf der Bank
      b.beam('wood', [0.05, 0.0, -0.72], [0.15, 1.45, -0.84], 0.05, { c: 0x8a6a48 }); b.box('metal', 0.56, 0.07, 0.07, 0.15, 1.4, -0.82, { c: 0x55585d, rz: 0.12 });   // Pickel
      b.beam('wood', [0.5, 0.0, -0.72], [0.56, 1.25, -0.84], 0.05, { c: 0x8a6a48 }); b.box('metal', 0.22, 0.24, 0.18, 0.56, 1.14, -0.82, { c: 0x4a4c50 });              // Schlägel
      b.beam('metal', [0.82, 0.0, -0.7], [0.9, 1.6, -0.84], 0.04, { c: 0x3a3c40 });                                                                                 // Brechstange
    });
    // Dreibein mit Flaschenzug, hängendem Block und Haspel
    const kx = 0.55, kz = 0.25, kg = G(kx, kz);
    b.at(kx, kg, kz, 0, () => {
      const top = [0, 3.35, 0];
      for (const [x, z] of [[-1.0, 0.8], [1.0, 0.8], [0, -1.05]]) b.beam('wood', [x, G(kx + x, kz + z) - kg - 0.5, z], top, 0.14, { c: WOODC });
      b.box('wood', 0.3, 0.16, 0.3, 0, 3.3, 0, { c: WOODD }); b.box('metal', 0.16, 0.24, 0.12, 0, 2.96, 0, { c: 0x3a3c40 });
      b.box('plain', 0.035, 1.5, 0.035, 0, 1.46, 0, { c: 0xcbbf9c }); b.beam('plain', [0.03, 2.96, 0.03], [0.62, 0.95, 0.52], 0.03, { c: 0xcbbf9c });   // Seil zum Block, Zugseil zur Haspel
      quad(0, 0.72, 0, 0.74, 0.5, 0.52, BLOCK[1], 0.35); b.box('metal', 0.8, 0.05, 0.06, 0, 1.2, 0, { c: IRON, ry: 0.35 });
      for (const s of [-1, 1]) b.beam('metal', [0, 1.44, 0], [s * 0.36 * Math.cos(0.35), 1.22, -s * 0.36 * Math.sin(0.35)], 0.035, { c: IRON });
      b.beam('wood', [-1.0 * 0.76, 0.75, 0.8 * 0.76], [1.0 * 0.76, 0.75, 0.8 * 0.76], 0.1, { c: WOODD });                                              // Querholz
      b.cyl('wood', 0.13, 0.13, 0.7, 0.62, 0.6, 0.6, { c: 0x8a6a48, rz: Math.PI / 2, seg: 8 }); b.beam('metal', [1.0, 0.95, 0.6], [1.12, 0.6, 0.6], 0.04, { c: IRON }); b.box('metal', 0.14, 0.04, 0.04, 1.14, 0.58, 0.6, { c: IRON });   // Haspel mit Kurbel
    });
    // Stapel behauener Blöcke rechts vorn auf Lagerhölzern
    const sx0 = 2.35, sz0 = 1.9, sg0 = G(sx0, sz0);
    b.at(sx0, sg0, sz0, 0.1, () => {
      for (const x of [-0.75, 0.75]) b.box('wood', 0.14, 0.52, 1.25, x, -0.4, 0.3, { c: WOODD });
      for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) quad((i - (2 - row) / 2) * 0.76, 0.12 + row * 0.45, (row % 2) * 0.05, 0.72, 0.43, 0.54, BLOCK[(i + row) % 3], (r() - 0.5) * 0.06);
      for (let i = 0; i < 2; i++) quad((i - 0.5) * 0.78, 0.12, 0.64, 0.72, 0.43, 0.54, BLOCK[(i + 1) % 3], (r() - 0.5) * 0.06);
    });
    // Werkstein auf dem Bock, Eisen und Knüpfel, Splitt darunter
    const wx = 0.95, wz = 2.55, wg = G(wx, wz);
    b.at(wx, wg, wz, -0.2, () => {
      for (const x of [-0.3, 0.3]) b.box('wood', 0.12, 1.0, 0.5, x, -0.65, 0, { c: WOODD });
      quad(0, 0.35, 0, 0.8, 0.4, 0.5, BLOCK[1]); b.box('metal', 0.04, 0.2, 0.04, 0.15, 0.75, 0.05, { c: 0x4a4c50, rz: 0.5 }); b.box('wood', 0.1, 0.1, 0.24, -0.2, 0.75, 0.02, { c: 0x8a6a48, ry: 0.6 });
    });
    for (let i = 0; i < 12; i++) { const px = wx - 0.8 + r() * 1.6, pz = wz - 0.7 + r() * 1.2; chunk(px, G(px, pz) + 0.03, pz, 0.07 + r() * 0.08, 0.6, BLOCK[i % 3]); }
    // Bruchschutt vor der Wand
    for (let i = 0; i < 12; i++) { const px = -2.2 + r() * 4.6, pz = -0.75 + r() * 0.9; chunk(px, G(px, pz) + 0.04, pz, 0.1 + r() * 0.13, 0.65, r() < 0.4 ? pick(P.cut) : undefined); }
  };

  // ------------------------- Steinmauer und Steintor ------------------------
  // Mauerarm (halbe Zelle, von der Mitte x = 0 bis zur Zellgrenze x = 1) je Schadensstufe; die Bresche sitzt in der Zellenmitte.
  const seg = (b, x0, x1, top, c) => b.box('stone', x1 - x0, top + 0.9, WALL_T, (x0 + x1) / 2, -0.9, 0, { c: c || GREY });
  const crack = (b, pts, zf, w) => { for (const s of [-1, 1]) for (let i = 0; i + 1 < pts.length; i++) b.beam('stone', [pts[i][0], pts[i][1], s * (zf + 0.012)], [pts[i + 1][0], pts[i + 1][1], s * (zf + 0.012)], w || 0.032, { c: 0x24211e, t2: 0.02 }); };
  const ARMS = [
    b => { seg(b, 0, 1, WALL_H); b.box('stone', 0.5, MERLON, WALL_T, 0.75, WALL_H, 0, { c: LITE }); },
    b => {   // angeschlagen: Zinne abgebrochen, Krone ausgebrochen, Risse
      seg(b, 0, 0.34, WALL_H); seg(b, 0.34, 0.62, WALL_H - 0.42, DARK); seg(b, 0.62, 1, WALL_H - 0.12);
      b.box('stone', 0.2, 0.2, WALL_T, 0.9, WALL_H - 0.12, 0, { c: LITE });
      crack(b, [[0.48, 2.03], [0.4, 1.55], [0.55, 1.15], [0.45, 0.6], [0.52, 0.25]], WALL_T / 2); crack(b, [[0.83, 2.33], [0.78, 1.9], [0.88, 1.55]], WALL_T / 2, 0.024);
    },
    b => {   // Bresche: zur Zellenmitte hin bis fast auf den Fuß ausgebrochen
      seg(b, 0, 0.3, 0.8, DARK); seg(b, 0.3, 0.55, 1.3); seg(b, 0.55, 0.78, 1.85, DARK); seg(b, 0.78, 1, 2.3);
      crack(b, [[0.9, 2.3], [0.84, 1.7], [0.93, 1.2], [0.86, 0.6]], WALL_T / 2); crack(b, [[0.62, 1.85], [0.66, 1.3], [0.6, 0.9]], WALL_T / 2, 0.024);
    },
    b => { seg(b, 0, 0.36, 0.26, DARK); seg(b, 0.36, 0.7, 0.5); seg(b, 0.7, 1, 0.85, DARK); crack(b, [[0.85, 0.85], [0.8, 0.4], [0.88, 0.1]], WALL_T / 2, 0.024); },   // Ruine: nur der Mauerfuß
  ];
  const core = top => b => b.box('stone', WALL_T + 0.08, top + 0.94, WALL_T + 0.08, 0, -0.9, 0, { c: DARK });
  const CORES = [core(WALL_H), core(WALL_H - 0.1), core(0.82), core(0.3)];
  // herabgefallene Steine auf einer Seite der Mauer (lokal +z)
  const tumble = (b, r, n, x0, x1, z0, z1, big, gy) => { for (let i = 0; i < n; i++) { const s = (0.15 + r() * 0.2) * (big || 1), x = x0 + r() * (x1 - x0), z = z0 + r() * r() * (z1 - z0); b.box('stone', s * 1.5, s * 0.85, s, x, (gy ? gy(x, z) : 0) - 0.07, z, { c: [GREY, LITE, DARK][i % 3], ry: r() * 3, rz: (r() - 0.5) * 0.5, rx: (r() - 0.5) * 0.4 }); } };
  const rubble = b => tumble(b, mulberry32(5), 9, -0.9, 0.9, 0.5, 1.45);

  // Steintor: Torbau mit Rundbogen aus Keilsteinen über dem Durchgang, Sockel, Kämpfer, Gesims und Zinnenkranz – breiter und höher als die Mauer,
  // damit es aus der Übersicht als Tor zu erkennen ist. Die Flanken greifen über die Zellgrenze und fassen Steinmauer wie Palisade ein.
  const TW = 1.16, PW = 0.66, SPR = 2.0, TOP = 3.6, TD = 1.2;   // halbe Breite, halbe Durchgangsbreite, Kämpferhöhe, Oberkante, Tiefe
  const arc = n => { const p = []; for (let i = 0; i <= n; i++) { const a = Math.PI * (1 - i / n); p.push([PW * Math.cos(a), SPR + PW * Math.sin(a)]); } return p; };
  const slab = (b, mat, pts, depth, c) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2); b.add(mat, g, { c }); };
  const OUT = [
    () => [[-TW, -0.9], [-PW, -0.9]].concat(arc(9), [[PW, -0.9], [TW, -0.9], [TW, TOP], [-TW, TOP]]),
    () => [[-TW, -0.9], [-PW, -0.9]].concat(arc(9), [[PW, -0.9], [TW, -0.9], [TW, TOP], [0.2, TOP], [0.14, TOP - 0.22], [-0.3, TOP - 0.26], [-0.36, TOP], [-TW, TOP]]),
    () => [[-TW, -0.9], [-PW, -0.9]].concat(arc(9), [[PW, -0.9], [TW, -0.9], [TW, TOP], [0.5, TOP], [0.44, 3.1], [0.05, 3.0], [-0.02, 2.9], [-0.38, 2.94], [-0.45, 2.64], [-0.8, 2.58], [-0.86, 2.2], [-TW, 2.14]]),
  ];
  Models.LV.palisade = [b => { ARMS[0](b); b.at(0, 0, 0, Math.PI, () => ARMS[0](b)); }];
  Models.LV.tor = [(b, hAt, o) => {
    const live = !!(o && o.ref), sg = live ? stage(Sim.hpOf(o.ref)) : 0, r = mulberry32(11 + sg), F = TD / 2; b.ud.torSg = sg;
    if (sg < 3) slab(b, 'stone', OUT[sg](), TD, GREY);
    else {   // Ruine: zwei Pfeilerstümpfe
      slab(b, 'stone', [[-TW, -0.9], [-PW, -0.9], [-PW, 1.8], [-0.78, 1.86], [-0.82, 2.26], [-0.98, 2.2], [-1.02, 1.7], [-TW, 1.64]], TD, GREY);
      slab(b, 'stone', [[PW, -0.9], [TW, -0.9], [TW, 0.8], [1.04, 0.86], [1.0, 1.3], [0.84, 1.34], [0.8, 1.04], [PW, 0.98]], TD, GREY);
    }
    for (const s of [-1, 1]) {
      b.box('stone', 0.6, 0.42, TD + 0.16, s * 0.91, -0.04, 0, { c: DARK });                                          // Sockel
      if (sg < 3) b.box('stone', 0.56, 0.15, TD + 0.1, s * 0.905, SPR - 0.12, 0, { c: DARK });                        // Kämpfer
    }
    // Bogen aus Keilsteinen, Schlussstein in der Mitte (2 cm in die Leibung vorgezogen: keine deckungsgleichen Flächen mit dem Torbau)
    if (sg < 3) for (let i = 0; i < 9; i++) {
      if (sg === 2 && i >= 6) continue;
      const a = Math.PI * (i + 0.5) / 9, key = i === 4, h = key ? 0.52 : 0.36, rm = PW - 0.02 + h / 2;
      b.box('rock', key ? 0.3 : 0.245, h, TD + (key ? 0.34 : 0.22), rm * Math.cos(a), SPR + rm * Math.sin(a) - h / 2, 0, { c: key ? 0xe0dbcf : i % 2 ? 0xcdc8bc : 0x8e897f, rz: a - Math.PI / 2 });
    }
    // Gesims, Brüstung und Zinnenkranz
    const merlon = (x, s) => b.box('stone', 0.5, 0.56, 0.34, x, TOP + 0.38, s * (F - 0.1), { c: LITE });
    // Schindeldach über dem Zinnenkranz (First längs der Mauer): daran erkennt man das Tor auch von weit oben
    const dach = stub => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const y0 = TOP + (stub && sx < 0 && sz > 0 ? 0.58 : 0.94); b.box('wood', 0.14, TOP + 1.4 - y0, 0.14, sx * 0.88, y0, sz * (F - 0.1), { c: WOODD }); }
      for (const sz of [-1, 1]) b.box('wood', 2.6, 0.12, 0.14, 0, TOP + 1.28, sz * (F - 0.1), { c: WOODD });
      b.at(0, 0, 0, Math.PI / 2, () => b.roof('roof', 2.1, 2.95, 0.85, TOP + 1.0, { c: 0x5f564d }));
    };
    if (sg === 0) {
      b.box('stone', 2 * TW + 0.16, 0.16, TD + 0.2, 0, TOP, 0, { c: DARK });
      for (const s of [-1, 1]) { b.box('stone', 2 * TW + 0.06, 0.24, 0.3, 0, TOP + 0.16, s * (F - 0.08), { c: GREY }); for (const x of [-0.88, 0, 0.88]) merlon(x, s); }
      for (const s of [-1, 1]) b.box('stone', 0.3, 0.24, TD - 0.4, s * (TW - 0.12), TOP + 0.16, 0, { c: GREY });
      dach();
    } else if (sg === 1) {   // angeschlagen: Zinnen ausgebrochen, Gesims gerissen
      b.box('stone', 1.04, 0.16, TD + 0.2, 0.72, TOP, 0, { c: DARK }); b.box('stone', 0.88, 0.16, TD + 0.2, -0.8, TOP, 0, { c: DARK });
      for (const s of [-1, 1]) { b.box('stone', 0.95, 0.24, 0.3, 0.72, TOP + 0.16, s * (F - 0.08), { c: GREY }); b.box('stone', 0.7, 0.24, 0.3, -0.84, TOP + 0.16, s * (F - 0.08), { c: GREY }); }
      merlon(0.88, 1); merlon(0.88, -1); merlon(-0.88, -1); b.box('stone', 0.5, 0.2, 0.34, -0.88, TOP + 0.38, F - 0.1, { c: LITE }); dach(true);
      crack(b, [[-0.3, 3.34], [-0.42, 2.9], [-0.3, 2.5]], F); crack(b, [[0.95, 3.55], [0.86, 2.7], [0.98, 2.2], [0.88, 1.5]], F); crack(b, [[-0.95, 1.7], [-0.86, 1.1], [-0.97, 0.6]], F, 0.024);
    } else if (sg === 2) {   // Bresche: die halbe Krone ist herunter
      b.box('stone', 0.74, 0.16, TD + 0.2, 0.87, TOP, 0, { c: DARK });
      b.box('stone', 0.56, 0.24, 0.3, 0.9, TOP + 0.16, F - 0.08, { c: GREY }); merlon(0.88, 1); b.box('stone', 0.5, 0.2, 0.34, 0.88, TOP + 0.16, -(F - 0.1), { c: LITE });
      crack(b, [[0.44, 3.1], [0.5, 2.6], [0.9, 2.2], [0.84, 1.5], [0.95, 0.9]], F); crack(b, [[-0.86, 2.2], [-0.95, 1.6], [-0.84, 1.0], [-0.92, 0.4]], F);
    } else { crack(b, [[-0.82, 1.86], [-0.9, 1.2], [-0.8, 0.6]], F, 0.024); }
    // herabgefallene Steine: erst neben den Pfeilern, in der Ruine auch quer über den Durchgang; ein Flügel liegt am Boden
    // (ab der Bresche liegt alles auf dem Gelände – keine Stützmauer unter der Ruine)
    const gy = (x, z) => sg >= 2 ? Math.min(0, hAt(x, z)) : 0, gyR = z => z > 0 ? gy : (x, zz) => gy(-x, -zz);
    if (sg) for (const s of [-1, 1]) for (const z of [-1, 1]) b.at(0, 0, 0, z > 0 ? 0 : Math.PI, () => tumble(b, r, [0, 3, 6, 8][sg], s * 0.72, s * 1.35, F + 0.12, F + 0.5 + 0.3 * sg, sg > 1 ? 1.25 : 1, gyR(z)));
    if (sg === 3) for (const z of [-1, 1]) b.at(0, 0, 0, z > 0 ? 0 : Math.PI, () => tumble(b, r, 7, -0.7, 0.7, 0.0, 1.3, 1.4, gyR(z)));
    if (sg >= 2) { const y = gy(-0.5, -1.75); b.box('wood', 0.6, 0.09, 1.9, -0.5, y, -1.75, { c: 0x6b4c30, ry: 0.5 }); for (const d of [-0.5, 0.5]) b.box('metal', 0.62, 0.11, 0.1, -0.5 + d * 0.48, y, -1.75 + d * 0.88, { c: IRON, ry: 0.5 }); }
    if (sg === 3) { b.box('wood', 0.22, 0.08, 1.7, 0.7, gy(0.7, 1.9), 1.9, { c: 0x6b4c30, ry: -0.7 }); b.box('wood', 0.2, 0.08, 1.2, 0.2, gy(0.2, -2.0), -2.0, { c: 0x7d5a3a, ry: 1.2 }); }
    if (!live) KampfView.bakedLeaves(b, 1, 0.9);
  }];
  // Flügel des Steintors: Eichenbohlen mit Bogenkopf, drei Eisenbänder mit Nagelköpfen, Zugring
  KampfView.GATE.hinge[1] = PW - 0.02; KampfView.GATE.openLv[1] = 1.02;   // steht schräg im Durchgang: die beschlagenen Flügel sieht man auch von vorn
  KampfView.GATE.leaf[1] = (b, e) => {
    const W = PW - 0.04, pts = [[0, 0.06], [e * W, 0.06]];
    for (let i = 0; i <= 6; i++) { const u = W * (1 - i / 6), d = PW - 0.02 - u; pts.push([e * u, SPR + Math.sqrt(Math.max(0, PW * PW - d * d)) - 0.05]); }
    slab(b, 'wood', pts, 0.1, 0x7a573a);
    for (const u of [0.21, 0.42]) b.box('wood', 0.02, 1.95, 0.112, e * u, 0.08, 0, { c: 0x3d2c1e });
    for (const y of [0.42, 1.12, 1.82]) { b.box('metal', W, 0.1, 0.14, e * W / 2, y, 0, { c: IRON }); for (const u of [0.1, 0.31, 0.52]) b.box('metal', 0.06, 0.06, 0.18, e * u, y + 0.02, 0, { c: 0x505359 }); }
    b.box('metal', 0.1, 0.12, 0.2, e * (W - 0.1), 1.42, 0, { c: 0x505359 });
  };

  // Gemeinsame Zeichnung aller Mauerstücke: je Bauteil und Schadensstufe ein InstancedMesh, angelegt erst, wenn es gebraucht wird
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  const mk = fn => ({ fn, im: null, cap: 0, rec: [] });
  const BAT = { arm: ARMS.map(mk), core: CORES.map(mk), rub: mk(rubble) }, ALL = BAT.arm.concat(BAT.core, [BAT.rub]);
  let dirty = true, busy = false, tick = 0, ready = false;
  function inst(fn, n) {
    const g = Bau.part(fn, 0.42), ms = []; g.traverse(o => { if (o.isMesh) ms.push(o); });
    if (ms.length !== 1) console.error('Steinmauer: Bauteil hat ' + ms.length + ' Meshes statt einem – gezeichnet wird nur eines');   // mehrere Materialien im Bauteil ließen sonst still Teile verschwinden
    const m = ms[ms.length - 1], im = new THREE.InstancedMesh(m.geometry, m.material, n);
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; Gfx.scene.add(im);
    return im;
  }
  const free = im => { if (im) { Gfx.scene.remove(im); im.geometry.dispose(); im.dispose(); } };
  Bus.on('bau:stufe', () => { for (const B of ALL) { free(B.im); B.im = null; } dirty = true; });
  function flush(B) {
    const n = B.rec.length;
    if (!n) { if (B.im) { B.im.count = 0; B.im.visible = false; } return; }
    if (!B.im || B.cap < n) { free(B.im); B.cap = Math.ceil(n / 64) * 64 + 64; B.im = inst(B.fn, B.cap); }
    for (let i = 0; i < n; i++) {
      const q = B.rec[i]; dummy.position.set(q[0], q[1], q[2]); dummy.rotation.set(0, q[3], 0); dummy.scale.set(q[7] || q[5], q[4], q[5]); dummy.updateMatrix();
      B.im.setMatrixAt(i, dummy.matrix); B.im.setColorAt(i, tint.setScalar(q[6]));
    }
    B.im.count = n; B.im.visible = true; B.im.instanceMatrix.needsUpdate = true; if (B.im.instanceColor) B.im.instanceColor.needsUpdate = true; B.rec.length = 0;
  }
  function rebuild(S) {
    dirty = false; busy = false;
    const X = Sim.X, CL = X.CELL;
    for (const b of S.buildings) {
      const d = BUILDINGS[b.type]; if ((d.wall || d.gate) && b.up > 0) busy = true;
      if (!d.wall || !((b.lvl || 0) >= 1 || b.up > 0)) continue;
      const lv = d.levels[0], isStone = (b.lvl || 0) >= 1;
      // im Bau: der Stein wächst hoch, sobald das Stück an der Reihe ist (wartende Stücke eines Rings bleiben Holz)
      const pr = isStone ? 1 : clamp(1 - b.up / (lv.time || 6), 0, 1); if (pr <= 0) continue;
      if (isStone) { const o = Gfx.buildingObj(b.id); if (o && o.g.visible) o.g.visible = false; }   // das Einzelmodell dient nur als Rückfall
      const hp = Sim.hpOf(b), sg = isStone ? stage(hp) : 0, y = Terrain.h(b.x, b.z), sy = 0.08 + 0.92 * pr;
      const h = Math.abs(Math.sin(b.x * 12.9898 + b.z * 78.233) * 43758.5453) % 1, col = (0.9 + 0.2 * h) * (1 - 0.07 * sg);
      const nb = (dx, dz) => { const id = X.wallAt(b.x + dx, b.z + dz); return !!id && id !== b.id; };
      let dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(d => nb(d[0] * CL, d[1] * CL));
      const eck = Sim.kampf.wallCorners(b);   // schräge Nachbarn: Arm bis zur gemeinsamen Ecke
      if (!dirs.length && !eck.length) dirs = b.rot & 1 ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
      else if (dirs.length === 1 && !eck.length) dirs.push([-dirs[0][0], -dirs[0][1]]);   // Endstück: füllt seine Zelle ganz
      for (const d of dirs) BAT.arm[sg].rec.push([b.x, y, b.z, Math.atan2(-d[1], d[0]), sy * (sg === 3 ? 0.8 + 0.5 * h : 1), 1, col]);
      for (const d of eck) BAT.arm[sg].rec.push([b.x, y, b.z, Math.atan2(-d[1], d[0]), sy * (sg === 3 ? 0.8 + 0.5 * h : 1), 1, col, 1.42]);
      BAT.core[sg].rec.push([b.x, y, b.z, 0, sy, 1, col * 0.96]);
      if (sg) {   // Trümmer beiderseits (angeschlagen: nur auf einer Seite), auf Höhe des Geländes daneben
        const d = dirs[0] || eck[0], a0 = Math.atan2(-d[1], d[0]);
        for (const s of sg === 1 ? [h < 0.5 ? 1 : -1] : [1, -1]) BAT.rub.rec.push([b.x, Terrain.h(b.x - d[1] * 0.9 * s, b.z + d[0] * 0.9 * s), b.z, s > 0 ? a0 : a0 + Math.PI, [0, 0.75, 1, 1.3][sg], [0, 0.8, 1, 1.12][sg], 0.92 + 0.16 * h]);
      }
    }
    for (const B of ALL) flush(B);
  }
  for (const ev of ['building:add', 'building:remove', 'building:done', 'building:damaged', 'building:repaired', 'building:upgraded', 'building:upgrading', 'kampf:gate'])
    Bus.on(ev, b => { if (b && BUILDINGS[b.type] && (BUILDINGS[b.type].wall || BUILDINGS[b.type].gate)) dirty = true; });
  Bus.on('building:upgraded', b => { if (ready && st.stone(b) && Sim.S.mode !== 'menu') Sound.playAt('meissel', b.x, b.z, 80); });
  Gfx.hooks.reset.push(() => { ready = true; dirty = true; for (const B of ALL) { B.rec.length = 0; if (B.im) { B.im.count = 0; B.im.visible = false; } } });

  // ------------------------- Steinbrecher: Block und Pickel -----------------
  function extras(h) {
    if (h.sx) return h.sx;
    const put = (parent, fn, x, y, z) => { const g = Models.partMesh(fn); g.position.set(x, y, z); g.visible = false; parent.add(g); return g; };
    return (h.sx = {
      block: put(h.body, b => { b.box('rock', 0.46, 0.3, 0.32, 0, 0, 0, { c: BLOCK[1] }); b.box('rock', 0.2, 0.05, 0.33, 0.06, 0.3, 0, { c: 0x7d796e }); }, 0, 0.84, 0.4),
      pick: put(h.armR, b => { b.box('wood', 0.04, 0.04, 0.8, 0, -0.02, 0.32, { c: 0x7d6044 }); b.loft('plain', [[-0.27, 0.002, 0.004, -0.045], [-0.15, 0.011, 0.012, -0.012], [-0.02, 0.018, 0.020], [0.05, 0.018, 0.020], [0.14, 0.012, 0.018, -0.008], [0.2, 0.026, 0.003, -0.022]], 0, -0.02, 0.66, { c: 0x5a5a5c }); }, 0, -0.56, 0),
    });
  }
  Gfx.hooks.update.push((S, dt) => {
    if (!ready) return;
    tick -= Gfx.uiDt;
    if (dirty || (busy && tick <= 0)) { tick = 0.1; rebuild(S); }
    for (const a of S.agents) {
      const h = Gfx.agentObj(a.id); if (!h) continue;
      const jb = a.job && Sim.getB(a.job), mine = !!jb && jb.type === 'steinbruch';
      if (!mine && !h.sx) continue;
      const sx = extras(h), hack = mine && a.anim === 'chop' && !a.asleep;
      sx.block.visible = a.carry === 'stein';
      sx.pick.visible = hack; if (hack) h.props.axe.visible = false;   // Pickel statt Axt
      if (hack && (h.t * 1.05) % 1 > 0.7 && (h.t * 1.05) % 1 < 0.7 + dt * 1.2) { const s = a.plan[0]; if (s && s.fx !== undefined) Gfx.dust(s.fx, Terrain.h(s.fx, s.fz) + 0.5, s.fz, 2, 0.5); }
    }
  });

  // --------------------------------- Klänge ---------------------------------
  Sound.FX.pickel = (k = 1) => {
    const { tone, noise, now } = Sound.kit, t = now(), f = 1500 + Math.random() * 500;
    noise(t, 0.05, 'highpass', 3200, 0.7, 0.32 * k); tone('triangle', f, t, 0.002, 0.11, 0.2 * k, undefined, { to: f * 0.82 });
    noise(t + 0.03, 0.2, 'bandpass', 700, 0.9, 0.14 * k, undefined, { to: 260 });   // Brocken fallen
  };
  Sound.FX.meissel = (k = 1) => {
    const { tone, noise, now } = Sound.kit, t = now();
    for (const d of [0, 0.28]) { tone('square', 2300 + Math.random() * 300, t + d, 0.001, 0.05, 0.07 * k); noise(t + d, 0.03, 'highpass', 4200, 0.6, 0.16 * k); }
  };

  // --------------------------------- Symbol ---------------------------------
  Icons.D.stein = g => {
    const q = (x, y, w, h, c1, c2) => {
      const gr = g.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
      g.fillStyle = gr; g.beginPath(); g.moveTo(x + 3, y); g.lineTo(x + w - 2, y + 1); g.lineTo(x + w, y + h - 3); g.lineTo(x + w - 3, y + h); g.lineTo(x + 2, y + h - 1); g.lineTo(x, y + 4); g.closePath(); g.fill();
      g.strokeStyle = '#4d4a44'; g.lineWidth = 2; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 5, y + 4); g.lineTo(x + w - 6, y + 4.5); g.stroke();
    };
    q(5, 35, 27, 19, '#b9b4a8', '#8d887e'); q(33, 36, 26, 18, '#aaa59a', '#7f7a71'); q(18, 14, 29, 20, '#cdc8bc', '#9a958a');
    g.strokeStyle = 'rgba(60,56,50,.55)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(26, 22); g.lineTo(31, 27); g.lineTo(29, 31); g.moveTo(12, 44); g.lineTo(18, 47); g.moveTo(44, 43); g.lineTo(50, 49); g.stroke();
  };

  // ------------------------------- Oberfläche -------------------------------
  const cost = c => Object.keys(c).map(k => `${UI.ic(k)} ${c[k]}`).join(' ');
  const bruchInfo = (b, S) => {
    const y = st.yieldOf(b), winter = S.seasons && C.season[S.season];
    return `<div class="row"><span>Gestein</span><b>${y.name}</b></div>
      <div class="row"><span>Ergiebigkeit</span>${UI.bar(y.f * 100, y.f < 0.4 ? 'low' : '')}</div>
      ${winter ? `<div class="status${y.f > 0 ? '' : ' bad'}">${y.f > 0 ? `${SEASONS[S.season].name}: Der Fels ist gefroren – der Bruch läuft mit halber Kraft.` : `${SEASONS[S.season].name}: Unter dem Schnee findet sich kein Lesestein – der Bruch ruht bis zum Frühjahr.`}</div>` : ''}
      <div class="row"><span>${UI.ic('stein')} Stein im Vorrat</span><b>${Math.floor(S.res.stein || 0)}</b></div>
      <div class="hint">${y.proTag ? `Rund ${y.proTag} ${y.proTag === 1 ? 'Block' : 'Blöcke'} je Steinbrecher und Tag. ` : ''}${y.art === 'lese' ? 'Hier gibt es nur Lesesteine aus der Wiese – an Felsblöcken wäre mehr zu holen. ' : y.art === 'fels' ? 'Die Steinbrecher spalten die Felsblöcke in der Nähe' + (Terrain.map.land === 'alm' ? '. ' : ' – am Geröllfeld wäre mehr zu holen. ') : 'Das Geröllfeld gibt reichlich her. '}Kleinbau: zählt nicht gegen die Gebäudegrenze der Alm. Stein braucht es für Steinmauer und Steintor (Palisade anwählen) – für Reparaturen nie.</div>`;
  };
  // Wandstück und Tor: Abschnitt oder ganzen Ring ausbauen (der Knopf fürs einzelne Stück kommt vom Kern: „Ausbauen: Steinmauer“)
  function wallInfo(b, S) {
    if (!st.on() || b.prog < 1) return '';
    const ring = st.plan(b.id, 'ring'), sec = st.plan(b.id, 'abschnitt');
    let h = `<div class="row"><span>Mauerwerk</span><b>${st.stone(b) ? 'Stein' : b.up > 0 ? 'wird gemauert …' : 'Holz'}</b></div>`;
    if (ring.n > 1) h += `<div class="row"><span>Ganze Mauer</span><b>${ring.stein} von ${ring.n} aus Stein${ring.busy ? `, ${ring.busy} im Bau` : ''}</b></div>${UI.bar(ring.stein / ring.n * 100)}`;
    const knopf = (act, name, p) => {
      if (!p.todo) return '';
      const teil = p.can < p.todo;
      return `<button class="btn ${p.can ? 'gold ' : ''}wide" data-act="${act}" ${p.can ? '' : 'disabled'}>${name}: ${teil && p.can ? `${p.can} von ${p.todo}` : p.todo} Stück (${cost(teil && p.can ? p.canCost : p.cost)})</button>` +
        (teil ? `<div class="anote${p.can ? '' : ' bad'}">${p.can ? 'Das Material reicht nur für einen Teil' : 'Zu wenig Material'} – es fehlen ${Object.keys(p.fehlt).map(k => `${p.fehlt[k]} ${RES[k].name}`).join(', ')}.</div>` : '');
    };
    if (sec.todo > 1) h += knopf('steinAbschnitt', 'Diesen Abschnitt ausbauen', sec);
    if (ring.todo > Math.max(1, sec.todo)) h += knopf('steinRing', ring.todo === ring.n ? 'Ganzen Ring ausbauen' : 'Rest des Rings ausbauen', ring);
    if (ring.todo) h += `<div class="hint">Stein statt Holz: Ein Söldner braucht für ein Wandstück rund ${Math.round(BALANCE.kampf.buildCd / (BALANCE.kampf.wallDmg * BUILDINGS.palisade.levels[0].tough))} statt ${Math.round(BALANCE.kampf.buildCd / BALANCE.kampf.wallDmg)} Sekunden. Gebaut wird Stück für Stück vom gewählten aus – reicht das Material nicht, bleibt der Rest aus Holz. Feinde suchen sich die schwächste Stelle.</div>`;
    else if (ring.busy) h += `<div class="hint">Die Maurer arbeiten sich Stück für Stück die Mauer entlang.</div>`;
    return h;
  }
  // andere Module hängen eigene Zeilen an dieselben Fenster (Brand, Schneelast …): anketten statt ersetzen
  const chain = (type, fn) => { const prev = UI.ext.info[type]; UI.ext.info[type] = (b, S) => (prev ? prev(b, S) || '' : '') + (fn(b, S) || ''); };
  chain('palisade', wallInfo); chain('tor', wallInfo); chain('steinbruch', bruchInfo);
  const act = art => sel => {
    const r = st.ausbau(sel.ref.id, art);
    if (!r.started) { Sound.play('error'); UI.toast('Dafür reicht das Material nicht.'); return; }
    Sound.play('place');
    UI.toast(`${r.started} ${r.started === 1 ? 'Wandstück wird' : 'Wandstücke werden'} gemauert${r.short ? ` – für ${r.short} weitere fehlt das Material` : ''}.`, r.short ? undefined : 'good');
  };
  UI.ext.act.steinAbschnitt = act('abschnitt'); UI.ext.act.steinRing = act('ring');

  // -------------------------------- Almanach --------------------------------
  UI.ext.almanach.push({ id: 'stein', title: 'Stein und Mauern', html: () => {
    const F = Almanach.fmt, K = BALANCE.kampf, W = BUILDINGS.palisade.levels[0], T = BUILDINGS.tor.levels[0], zeit = t => Math.round(K.buildCd / (K.wallDmg * t));
    return `<h3>Stein und Mauern</h3>${st.on() ? "" : "<p><small>(In dieser Mission noch nicht freigeschaltet – im Endlosspiel steht alles zur Verfügung.)</small></p>"}
      <p>${UI.ic('stein')} <b>Stein</b> ist ein Baustoff, keine Handelsware: Der Händler verkauft ihn für ${BALANCE.buy.stein} Taler das Stück, nimmt aber keinen zurück. Stein verdirbt nicht, kein Dieb trägt ihn fort – und <b>Reparaturen kosten nie Stein</b>, auch nicht an Steinbrücke, gemauertem Turm oder Steinmauer.</p>
      <h3>Steinbruch</h3>
      <p>${BUILDINGS.steinbruch.desc} Kosten: ${F.kosten(BUILDINGS.steinbruch.cost)}; bis zu ${BUILDINGS.steinbruch.maxWorkers} Steinbrecher. Zwei Brüche brauchen ${C.abstand} m Abstand.</p>
      ${F.tabelle(['Gestein im Umkreis von ' + C.radius + ' m', 'Ergiebigkeit', 'Wo'], [
        ['Geröllfeld', `${F.pct(C.geroell[0])} – ${F.pct(C.geroell[1])}`, 'Hochgebirge, Hochleger der Bergalm – der Bruch steht am Rand, im Geröll hält kein Fundament'],
        ['Felsblöcke', `${F.pct(C.fels[0])} – ${F.pct(C.fels[1])}`, 'überall, wo größere Blöcke in der Wiese liegen'],
        ['Lesesteine', F.pct(C.lese), 'nur auf der gewöhnlichen Alm: frei platzierbar, aber karg']])}
      <p>Ein Block braucht bei voller Ergiebigkeit ${F.sek(C.breakTime)} Brechen und ${F.sek(C.dress)} Behauen, dazu die Wege. Im Winter ist der Fels gefroren (${F.pct(C.season.winter.bruch)} Leistung), Lesesteine liegen unter dem Schnee. Im Hochgebirge und auf der Bergalm braucht der Bruch Geröll oder Fels in der Nähe; die Platzier-Vorschau nennt den Ertrag oder den Grund, warum es nicht geht.</p>
      <h3>Steinmauer und Steintor</h3>
      <p>Palisade und Tor lassen sich ausbauen – einzeln, als gerader <b>Abschnitt</b> oder als ganzer <b>Ring</b> (Wandstück anwählen). Gebaut wird Stück für Stück vom gewählten aus; reicht das Material nicht, bleibt der Rest aus Holz und lässt sich später nachholen.</p>
      ${F.tabelle(['Stufe', 'Kosten', 'Umbau', 'Ein Söldner bricht durch in'], [
        ['Palisade', F.kosten(BUILDINGS.palisade.cost), '–', zeit(1) + ' s'], [W.name, F.kosten(W.cost), F.sek(W.time), zeit(W.tough) + ' s'],
        ['Palisadentor', F.kosten(BUILDINGS.tor.cost), '–', zeit(1) + ' s'], [T.name, F.kosten(T.cost), F.sek(T.time), zeit(T.tough) + ' s']])}
      <p>Hinter den Zinnen treffen Schüsse der Feinde nur noch zu ${F.pct(W.wcover)} statt ${F.pct(K.wallCover)}. Wölfe überwinden keine Wand, Diebe suchen eine Lücke. Söldner, die vor Stein stehen, sehen sich im Umkreis von ${K.weakSeek} m nach einer schwächeren Stelle um – einem Holzstück, dem Tor, einem angeschlagenen Stück. Ein halb gemauerter Ring ist also nur so stark wie sein schwächstes Stück in Reichweite. Palisaden und Mauern brennen nicht.</p>`;
  } });
})();
