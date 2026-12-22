// ---------------------------------------------------------------------------
// HOCHGEBIRGE – DARSTELLUNG: Steigmarkierung (Stangen, Steinmänner), Passkreuz, Gletschertor, Sicherungen der Abschnitte, der Gipfelanstieg
// als Trittspur in Kehren (Klettersteig: Drahtseil an Stiften, Klammern, Leitern in den steilsten Stücken), Symbol der Ware „Bergzeug“,
// Gipfelkreuz in seinen Etappen, Verunglückte (Notsignal), Wolkenbank, Schneetreiben und Nebel beim Wettersturz, Neuschnee;
// Fenster „Steig und Gipfel“ (Auswahl-Arten 'steig' und 'kreuz'), Zusätze in Kapelle, Lawinenverbau und Bewohnerfenster, Almanach.
// Logik: 2g_hochgebirge.js (Sim.berg); die Landschaft selbst (Eis, Spalten, Geröll, See, Krummholz) zeichnet 32_gfx_world.js.
//
// Bedienung: Abschnitt am Steig anklicken (Kugel-Trefferfläche an der Abschnittsmitte) → Zustand, Gefahr, Sicherungen mit Kosten.
// Die Übersicht „Steig und Gipfel“ öffnet der Knopf im Fenster der Bergkapelle, ein Klick aufs Passkreuz oder BergView.open().
// Für Prüfskripte: BergView.open(segId?), BergView.info() → { marks, falls, snowing, fog, high, rain } (Wetter an der Stelle, auf die die Kamera schaut).
// ---------------------------------------------------------------------------
const BergView = (() => {
  const K = BALANCE.berg, B = () => Sim.berg;
  const hg = () => Terrain.map.land === 'hochgebirge';
  // Bergalm: Wettersturz, Nebel und Schneetreiben gibt es nur über der Stufe – maßgeblich ist, wohin die Kamera schaut
  // Früher schaltete das hart um (Kameraziel nördlich der Stufe oder nicht). Jetzt hängt es am Ort: Nördlich von HI_Z() fällt Schnee und
  // steht der Nebel, südlich regnet es – dazwischen ein Band von ± HI_W m, in dem beides ineinander übergeht (GfxCore.env.hiZ/hiK/fogHi;
  // Regen: 36_gfx.js, Nebel: 30_gfx_core.js, Schneetreiben: hier). hiAt(z) = Anteil „oben“ an einer Stelle (für Anzeige und Prüfskripte).
  // Regenstreifen und Flocken schweben nah vor der Kamera: Ob einer gezeichnet wird, entscheidet deshalb der Boden, vor dem er im Bild
  // steht (Sehstrahl bis zur Höhe des Kameraziels, env.hiY, höchstens env.hiR weit) – so stimmt das Bild auch in der Totale. Der Regen setzt erst talwärts des
  // Schneebands ein (HI_Z … HI_Z + 2·HI_W, rainAt), damit über der Stufe keine Streifen ins Bild ragen.
  const HI_W = 20, HI_Z = () => Terrain.highZ + 22;
  const hiAt = z => Terrain.highZ === null ? 1 : 1 - smooth(HI_Z() - HI_W, HI_Z() + HI_W, z);
  const rainAt = z => Terrain.highZ === null ? 1 : smooth(HI_Z(), HI_Z() + 2 * HI_W, z);

  // -------------------------------- Symbole --------------------------------
  Icons.D.eisen = g => {
    g.strokeStyle = '#59606a'; g.lineWidth = 6; g.beginPath(); g.arc(26, 30, 14, 0, TAU); g.stroke(); g.beginPath(); g.arc(38, 36, 14, 0, TAU); g.stroke();
    g.strokeStyle = '#aeb6c0'; g.lineWidth = 2; g.beginPath(); g.arc(26, 30, 14, 3.4, 5.2); g.stroke(); g.beginPath(); g.arc(38, 36, 14, 3.4, 5.2); g.stroke();
    g.fillStyle = '#3a3f46'; g.fillRect(8, 50, 30, 6); g.fillRect(8, 46, 5, 10); g.fillRect(33, 46, 5, 10);
  };
  Icons.D.bergzeug = g => {   // Seilring, davor ein Pickel
    g.strokeStyle = '#b5482f'; g.lineWidth = 5; for (const r of [15, 10]) { g.beginPath(); g.ellipse(27, 37, r, r * 1.15, -0.2, 0, TAU); g.stroke(); }
    g.strokeStyle = '#e9c9a0'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(27, 37, 12.5, 14.4, -0.2, 3.6, 5.6); g.stroke();
    g.strokeStyle = '#6a4a30'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(52, 56); g.lineTo(38, 12); g.stroke();
    g.strokeStyle = '#8a9098'; g.lineWidth = 4.5; g.beginPath(); g.moveTo(26, 12); g.quadraticCurveTo(38, 5, 50, 15); g.stroke(); g.lineCap = 'butt';
    g.fillStyle = '#8a9098'; g.beginPath(); g.moveTo(52, 56); g.lineTo(50, 61); g.lineTo(55, 59); g.fill();
  };
  Icons.D.wettersturz = g => {
    Icons.D.cloudShape(g, '#7d8794'); g.strokeStyle = '#eaf3ff'; g.lineWidth = 2.5;
    for (const [x, y] of [[20, 54], [32, 58], [44, 53]]) for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; g.beginPath(); g.moveTo(x - Math.cos(a) * 5, y - Math.sin(a) * 5); g.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); g.stroke(); }
  };

  // -------------------------------- Modelle --------------------------------
  // Lawinenverbau: drei Schneerechen quer zum Hang
  Models.B.lawinenverbau = (b, hAt) => {
    for (const z of [-0.9, 0.9]) for (let x = -4; x <= 4.01; x += 2) {
      const y = hAt(x, z); b.beam('wood', [x, y - 0.4, z + 0.5], [x, y + 1.9, z - 0.35], 0.16, { c: 0x5a4330 });
      b.beam('wood', [x, y + 0.9, z - 0.05], [x, y - 0.2, z - 1.0], 0.12, { c: 0x4a3524 });
    }
    for (const z of [-0.9, 0.9]) for (const h of [0.5, 1.05, 1.6]) b.beam('wood', [-4.3, hAt(-4.3, z) + h, z + 0.28 - h * 0.34], [4.3, hAt(4.3, z) + h, z + 0.28 - h * 0.34], 0.13, { c: 0x7a5c3e, t2: 0.2 });
  };
  const Y = (x, z) => Terrain.h(x, z);
  function cross(b, x, z, h, o = {}) {      // Holzkreuz mit Blechdach; lean = Neigung (Blitzschaden)
    const y = Y(x, z) - 0.3, t = h * 0.075, w = h * 0.3, c = o.c || 0x6a4a30, l = o.lean || 0;
    b.at(x, y, z, 0.5, () => {
      if (!o.steine) b.box('stone', h * 0.34, h * 0.12, h * 0.34, 0, 0, 0, { c: 0x8f8b84 });
      // 'plain' statt 'wood': die Bretterfugen der Holztextur lägen am stehenden Balken quer und sähen wie Mauerwerk aus
      b.beam('plain', [0, 0, 0], [l * h, h, 0], t, { c });
      b.beam('plain', [l * h * 0.72 - w, h * 0.72 - l * w, 0], [l * h * 0.72 + w, h * 0.72 + l * w, 0], t, { c });
      if (!o.plain) { b.beam('metal', [l * h - t * 0.9, h + t * 0.15, 0], [l * h, h + t * 0.9, 0], t * 0.2, { c: 0xb8bcc2, t2: t * 1.5 }); b.beam('metal', [l * h + t * 0.9, h + t * 0.15, 0], [l * h, h + t * 0.9, 0], t * 0.2, { c: 0xb8bcc2, t2: t * 1.5 }); }
    });
  }
  // Sockel des Gipfelkreuzes: geschichtete Steine wie ein Steinmann. Jeder Stein sitzt eingelassen auf seiner eigenen Geländehöhe, die
  // nächste Lage rückt nach innen – so ragt auf dem spitzen Gipfel nichts über die Kante, und wer am Kreuz steht, bleibt sichtbar.
  function sockel(b, x, z, h) {
    const r = mulberry32(31), R = h * 0.07, y0 = Y(x, z), C = [0x8d8a84, 0x9a968f, 0x7d7a74, 0x86837d];
    for (const [n, rad, s, up] of [[7, 1, 0.52, 0], [5, 0.56, 0.5, 0.42], [3, 0.2, 0.46, 0.84]]) for (let i = 0; i < n; i++) {
      const a = i / n * TAU + up * 2.3, px = x + Math.cos(a) * R * rad, pz = z + Math.sin(a) * R * rad, sz = R * s * (0.85 + r() * 0.3);
      b.ball('stone', sz, px, Math.min(Y(px, pz) + sz * 0.25, y0 - 0.25) + R * up, pz, { c: C[(i + n) % 4], sy: 0.62, sx: 1 + r() * 0.25, ry: r() * 3, detail: 1 });
    }
  }
  function cairn(b, x, z, s) { const y = Y(x, z); b.ball('stone', 0.42 * s, x, y + 0.2 * s, z, { c: 0x8d8a84, sy: 0.7 }); b.ball('stone', 0.3 * s, x + 0.04, y + 0.62 * s, z, { c: 0x9a968f, sy: 0.75 }); b.ball('stone', 0.2 * s, x - 0.03, y + 0.93 * s, z + 0.03, { c: 0x86837d, sy: 0.8 }); }
  function pole(b, x, z, h) { const y = Y(x, z) - 0.3; b.cyl('wood', 0.045, 0.06, h + 0.3, x, y, z, { c: 0x3a2c20, seg: 5 }); b.cyl('plain', 0.07, 0.07, 0.34, x, y + h, z, { c: 0xc8261c, seg: 5 }); b.cyl('plain', 0.07, 0.07, 0.17, x, y + h - 0.17, z, { c: 0xf2efe8, seg: 5 }); }

  // Alles Feste am Berg in einer Gruppe; neu gebaut, wenn sich Karte, Sicherungen oder das Kreuz ändern
  let scenery = null, sceneKey = '', dirty = true, weiheT = 0, fireAt = null, felled = [];
  // Gipfel freischlagen: Sobald Balken oben liegen, verschwinden die Kulissenbäume rund um den Gipfel (sonst stünde das Kreuz im Wald)
  function clearSummit(on) {
    for (const i of felled) GfxWorld.setTree(i, 1); felled = [];
    if (!on) return;
    const G = Terrain.summit; World.trees.forEach((t, i) => { if (!t.play && dist2(t.x, t.z, G.x, G.z) < 17) { felled.push(i); GfxWorld.setTree(i, 0.0001); } });
  }
  Bus.on('map:build', () => { felled = []; });
  const key = () => { const S = Sim.S, bg = S && S.berg; if (!bg) return ''; const k = bg.kreuz; return [Terrain.map.land, Terrain.map.size, Terrain.map.seed, JSON.stringify(Object.fromEntries(Object.entries(bg.seg).map(([id, s]) => [id, Object.keys(s.s).map(a => a + (s.s[a] < 0.5 ? '-' : '')).join()]))), k.st, k.up, k.hp < 0.5 ? 1 : 0, weiheT > 0 ? 1 : 0].join('|'); };
  function buildScenery() {
    if (scenery) { Gfx.drop(scenery); scenery = null; }
    const S = Sim.S; if (!S || !S.berg) return;
    clearSummit(S.berg.kreuz.st >= 2);
    const R = Terrain.routes, segS = S.berg.seg, has = (id, art) => segS[id] && segS[id].s[art] !== undefined;
    scenery = Models.partMesh(b => {
      const pass = R.pass;
      if (pass) {
        // Grundmarkierung: Steinmänner im Vorfeld, Stangen auf dem Eis (jeder zweite Punkt; mit „Stangen und Steinmännern“ jeder Punkt und dazwischen)
        for (const sg of pass.segs) {
          const dense = has(sg.id, 'stangen');
          for (let i = sg.a; i < sg.b; i++) {
            const p = pass.pts[i], q = pass.pts[i + 1];
            for (const t of dense ? [0, 0.5] : i % 2 ? [] : [0]) { const x = lerp(p[0], q[0], t) + 1.6, z = lerp(p[1], q[1], t); if (Terrain.ice(x, z) > 0.3) pole(b, x, z, 2.3); else cairn(b, x, z, dense ? 1.25 : 1); }
          }
        }
        const P = Terrain.pass; cross(b, P.x + 3, P.z + 1, 3.4, { c: 0x4f3a28 }); cairn(b, P.x - 2.5, P.z + 1.5, 1.6);
        // Gletschertor: dunkles Gewölbe im Eis, aus dem der Bach tritt
        const G = Terrain.glacier, gx = Terrain.streamX(G.zG), gz = G.zG - 2.5, gy = Y(gx, G.zG + 1) - 0.6;
        b.ball('plain', 1, gx, gy, gz, { c: 0x061018, sx: 3.6, sy: 2.6, sz: 2.4, detail: 2 });
        for (let k = 0; k < 7; k++) { const a = Math.PI * (0.08 + 0.84 * k / 6), r = 4.2; b.ball('plain', 1.25 + (k % 3) * 0.25, gx + Math.cos(a) * r, gy + Math.sin(a) * r * 0.72, gz - 0.6, { c: k % 2 ? 0x9fc6d8 : 0x7fb0c8, sy: 0.8, detail: 1 }); }
      }
      // Sicherungen der Abschnitte (beider Steige)
      for (const rn of ['pass', 'gipfel']) { const r = R[rn]; if (!r) continue; for (const sg of r.segs) {
        if (rn === 'gipfel' && pass && pass.segs.some(q => q.id === sg.id)) continue;
        const pts = r.pts, m = Math.round((sg.a + sg.b) / 2);
        // Gipfelanstieg: eine Trittspur aus dunklen, ausgetretenen Steinen zieht in Kehren durch Fels und Firn (immer da – auch ungesichert erkennbar)
        if (rn === 'gipfel') for (let i = sg.a; i < sg.b; i++) {
          const p = pts[i], q = pts[i + 1], l = dist2(p[0], p[1], q[0], q[1]) || 1, n = Math.max(2, Math.round(l / 1.1)), nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l;
          for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, o = (k % 2 ? 0.22 : -0.22), x = lerp(p[0], q[0], t) + nx * o, z = lerp(p[1], q[1], t) + nz * o; b.ball('stone', 0.36, x, Y(x, z) + 0.04, z, { c: (i + k) % 3 ? 0x6b655b : 0x857d6e, sy: 0.24, detail: 0 }); }   // dunkel: hebt sich vom Schnee wie vom hellen Fels ab
        }
        if (rn === 'gipfel' && has(sg.id, 'stangen')) for (let i = sg.a; i <= sg.b; i += 2) cairn(b, pts[i][0] + 1.4, pts[i][1], 1.3);
        // Klettersteig: Drahtseil an Stiften bergseitig, in steilen Stücken Klammern (Eisenbügel als Tritte), in den steilsten Leitern
        if (has(sg.id, 'seil')) for (let i = sg.a; i < sg.b; i++) {
          const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
          // bergseitig = quer zum Weg dorthin, wo das Gelände ansteigt
          const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, sgn = Y(mx - uz * 1.2, mz + ux * 1.2) > Y(mx + uz * 1.2, mz - ux * 1.2) ? 1 : -1, nx = -uz * sgn * 0.9, nz = ux * sgn * 0.9;
          const ya = Y(p[0] + nx, p[1] + nz), yb = Y(q[0] + nx, q[1] + nz), st = Math.abs(Y(q[0], q[1]) - Y(p[0], p[1])) / l;
          b.cyl('metal', 0.05, 0.05, 1.35, p[0] + nx, ya - 0.15, p[1] + nz, { c: 0x3c4047, seg: 5 }); if (i === sg.b - 1) b.cyl('metal', 0.05, 0.05, 1.35, q[0] + nx, yb - 0.15, q[1] + nz, { c: 0x3c4047, seg: 5 });
          b.beam('metal', [p[0] + nx, ya + 1.05, p[1] + nz], [q[0] + nx, yb + 1.05, q[1] + nz], 0.045, { c: 0xaab0b8 });
          if (st > 0.95 && rn === 'gipfel') {   // Leiter: zwei Holme, Sprossen
            for (const s of [-0.3, 0.3]) b.beam('wood', [p[0] - uz * s, Y(p[0], p[1]) + 0.25, p[1] + ux * s], [q[0] - uz * s, Y(q[0], q[1]) + 0.25, q[1] + ux * s], 0.07, { c: 0x7a5c3e });
            for (let k = 0.4; k < l; k += 0.55) { const x = p[0] + ux * k, z = p[1] + uz * k, y = lerp(Y(p[0], p[1]), Y(q[0], q[1]), k / l) + 0.27; b.beam('wood', [x - uz * 0.33, y, z + ux * 0.33], [x + uz * 0.33, y, z - ux * 0.33], 0.05, { c: 0xa98458 }); }
          } else if (st > 0.55 && rn === 'gipfel') for (let k = 0.5; k < l; k += 0.9) {   // Klammern
            const x = p[0] + ux * k, z = p[1] + uz * k, y = Y(x, z) + 0.16; b.beam('metal', [x - uz * 0.28, y, z + ux * 0.28], [x + uz * 0.28, y, z - ux * 0.28], 0.04, { c: 0x5a6068 });
          }
        }
        if (has(sg.id, 'steg')) for (let i = sg.a + 1; i < sg.b; i++) {
          const p = pts[i], q = pts[i + 1] || p, dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, y = Y(p[0], p[1]) + 0.12;
          for (const s of [-0.38, 0.38]) b.beam('wood', [p[0] - dz / l * s - dx / l * 2.2, y, p[1] + dx / l * s - dz / l * 2.2], [p[0] - dz / l * s + dx / l * 2.2, Y(p[0] + dx / l * 2.2, p[1] + dz / l * 2.2) + 0.12, p[1] + dx / l * s + dz / l * 2.2], 0.11, { c: 0x8a6a48 });
          for (let k = -4; k <= 4; k++) b.beam('wood', [p[0] + dx / l * k * 0.5 + dz / l * 0.5, y + 0.07, p[1] + dz / l * k * 0.5 - dx / l * 0.5], [p[0] + dx / l * k * 0.5 - dz / l * 0.5, y + 0.07, p[1] + dz / l * k * 0.5 + dx / l * 0.5], 0.07, { c: 0xa98458, t2: 0.3 });
        }
        if (has(sg.id, 'verbau')) for (let k = -1; k <= 1; k++) {
          const p = pts[clamp(m + k, sg.a, sg.b)], x = p[0] - 7, z = p[1], y = Y(x, z);
          for (const s of [-2, 0, 2]) b.beam('wood', [x + 0.4, y - 0.3, z + s], [x - 0.5, y + 1.8, z + s], 0.15, { c: 0x5a4330 });
          for (const h of [0.5, 1.1, 1.6]) b.beam('wood', [x + 0.2 - h * 0.42, y + h, z - 2.4], [x + 0.2 - h * 0.42, y + h, z + 2.4], 0.12, { c: 0x7a5c3e, t2: 0.2 });
        }
        if (has(sg.id, 'stufen')) for (let i = sg.a; i < sg.b; i++) {   // Holzstufen mit Handlauf über die Rampe
          const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
          for (let k = 0; k < l; k += 1.25) { const x = p[0] + dx / l * k, z = p[1] + dz / l * k, y = Y(x, z); b.beam('wood', [x - nx * 1.1, y + 0.1, z - nz * 1.1], [x + nx * 1.1, y + 0.1, z + nz * 1.1], 0.2, { c: 0x8a6a48, t2: 0.42 }); }
          const ya = Y(p[0] + nx * 1.35, p[1] + nz * 1.35), yb = Y(q[0] + nx * 1.35, q[1] + nz * 1.35);
          b.cyl('wood', 0.06, 0.07, 1.2, p[0] + nx * 1.35, ya - 0.1, p[1] + nz * 1.35, { c: 0x4a3524, seg: 5 }); b.beam('wood', [p[0] + nx * 1.35, ya + 1.0, p[1] + nz * 1.35], [q[0] + nx * 1.35, yb + 1.0, q[1] + nz * 1.35], 0.07, { c: 0x6a4a30 });
        }
        if (has(sg.id, 'biwak')) { const p = pts[m], x = p[0] + 3.2, z = p[1], y = Y(x, z) - 0.2; b.at(x, y, z, 0.3, () => { b.box('stone', 3.2, 0.5, 2.6, 0, 0, 0, { c: 0x8f8b84 }); b.box('plain', 2.8, 1.5, 2.2, 0, 0.5, 0, { c: 0xb23a26 }); b.box('metal', 3.0, 0.14, 2.4, 0, 2.0, 0, { c: 0xaeb4bb }); b.box('plain', 0.7, 1.1, 0.06, 0, 0.55, 1.11, { c: 0x2a1c14 }); }); }
      } }
      // Gipfelkreuz: Balkenstapel → halb aufgerichtet → Kreuz (weithin sichtbar; bei Blitzschaden schief)
      const k = S.berg.kreuz, G = Terrain.summit;
      if (k.st === 2 || k.st === 3) for (let i = 0; i < k.up; i++) b.beam('wood', [G.x - 3.5, Y(G.x, G.z) + 0.25 + (i >> 1) * 0.5, G.z + 1.2 + (i & 1) * 0.6], [G.x + 3.5, Y(G.x, G.z) + 0.25 + (i >> 1) * 0.5, G.z + 1.2 + (i & 1) * 0.6], 0.4, { c: 0x8a6a48 });
      // die Größe wächst mit der Entfernung zur Alm – das Kreuz soll von unten zu sehen sein
      const kh = clamp(Math.hypot(G.x, G.z, G.y - 40) / 16, 10, 14);
      if (k.st === 3) cross(b, G.x, G.z, kh * 0.5, { plain: true, lean: 0.55, c: 0x8a6a48 });
      if (k.st >= 4) { sockel(b, G.x, G.z, kh); cross(b, G.x, G.z, kh, { c: 0xb08a5c, lean: k.hp < 0.5 ? 0.22 : 0, steine: true }); }
      fireAt = null;
      if (weiheT > 0 && k.st === 5) { const y = Y(G.x + 3.5, G.z + 2); b.ball('fire', 0.9, G.x + 3.5, y + 0.7, G.z + 2, { sy: 1.5 }); for (let i = 0; i < 5; i++) b.beam('wood', [G.x + 3.5 + Math.cos(i * 1.26) * 1.1, y, G.z + 2 + Math.sin(i * 1.26) * 1.1], [G.x + 3.5, y + 1.3, G.z + 2], 0.16, { c: 0x3a2a1c }); fireAt = [G.x + 3.5, y + 1.6, G.z + 2]; }
    });
    scenery.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; c.frustumCulled = false; } });
    Gfx.scene.add(scenery);
  }

  // ------------------- Notsignal, Wolkenbank, Schneetreiben ----------------
  let beacons = null, bank = null, snowMesh = null, snowMat = null, fogK = 0, snowK = 0, stormK = 0, built = false;
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  function buildFx() {
    built = true;
    beacons = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.7, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.25, 0.1), depthTest: false, transparent: true, opacity: 0.9 }), 8);
    beacons.count = 0; beacons.frustumCulled = false; beacons.renderOrder = 8; Gfx.scene.add(beacons);
    // Wolkenbank: ein paar flache, dunkle Ballen über dem Joch (bzw. im Norden)
    const bg = new THREE.IcosahedronGeometry(1, 2), bm = new THREE.MeshBasicMaterial({ color: 0x4a5058, transparent: true, opacity: 0, depthWrite: false, fog: false });
    bank = new THREE.InstancedMesh(bg, bm, 9); bank.frustumCulled = false; bank.visible = false; bank.renderOrder = 3; Gfx.scene.add(bank);
    buildSnow(GfxCore.quality);
  }
  function placeBank() {
    const P = Terrain.pass || { x: -20, z: -(Terrain.PLAY_R + 30) }, r = mulberry32(7), y0 = Terrain.raw(P.x, P.z) + 34;
    for (let i = 0; i < 9; i++) bank.setMatrixAt(i, m4.compose(v3.set(P.x + (i - 4) * 26 + r() * 14, y0 + r() * 18, P.z - 18 - r() * 30), q4.identity(), s3.set(34 + r() * 22, 13 + r() * 9, 26 + r() * 14)));
    bank.instanceMatrix.needsUpdate = true;
  }
  function buildSnow(q) {
    if (snowMesh) { Gfx.scene.remove(snowMesh); snowMesh.geometry.dispose(); }
    const n = Math.round(q.rain * 1.4), base = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) base[i] = Math.random();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(base, 3));
    snowMat = snowMat || new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: GfxCore.U.uTime, uC: { value: new THREE.Vector3() }, uSnow: { value: 0 }, uAmbCol: GfxCore.U.uAmbCol, uWind: GfxCore.U.uWind, uPx: { value: 300 }, uHi: { value: new THREE.Vector3(0, 0, 0) }, uHiR: { value: 200 }, uFar: { value: 0 } },
      vertexShader: `uniform float uTime, uSnow, uWind, uPx; uniform vec3 uC, uHi; uniform float uHiR; varying float vA;
        void main(){ vec3 b = position, p; float sp = 3.2 + b.x*2.4;
          p.y = mod(b.y*46. - uTime*sp, 46.) - 18.;
          p.xz = mod(b.xz*76. + vec2(uTime*uWind*3.4 + sin(uTime*0.9 + b.y*40.)*1.2, uTime*uWind*1.3 + cos(uTime*0.7 + b.x*40.)*1.2) - uC.xz, 76.) - 38.;
          vec4 mv = viewMatrix*vec4(uC + p, 1.);
          vA = step(fract(b.z*17.37 + b.x*3.1), uSnow) * (0.55 + 0.4*b.y);
          if (uHi.y > 0.) {   // Bergalm: Schnee nur über der Stufe, zum Tal hin dünnt er aus – nach dem Boden, vor dem die Flocke im Bild steht (Sehstrahl bis zur Höhe des Kameraziels)
            vec3 d = uC + p - cameraPosition; float t = clamp(d.y < -1e-3 ? (uHi.z - cameraPosition.y)/d.y : 1e4, 1., uHiR/max(length(d), 1.));
            vA *= 1. - smoothstep(uHi.x - uHi.y, uHi.x + uHi.y, cameraPosition.z + d.z*t); }
          gl_PointSize = clamp(uPx*(0.07 + 0.06*b.z)/max(-mv.z, 1.), 1., 7.); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying float vA; uniform vec3 uAmbCol; uniform float uFar; void main(){ if (vA < 0.01) discard; vec2 d = gl_PointCoord - 0.5; float r = dot(d, d); if (r > 0.25) discard; gl_FragColor = vec4(vec3(0.95,0.97,1.0)*(uAmbCol*0.7+0.25)*(1. + 0.7*uFar), min(vA*(1. + 0.6*uFar), 1.)*(1.-r*3.2)); }`,
    });
    snowMesh = new THREE.Points(g, snowMat); snowMesh.frustumCulled = false; snowMesh.renderOrder = 6; snowMesh.visible = false; Gfx.scene.add(snowMesh);
  }
  Bus.on('quality', q => { if (built) buildSnow(q); });
  for (const ev of ['map:build', 'berg:secured', 'berg:decay', 'berg:kreuz', 'state:new']) Bus.on(ev, () => { dirty = true; });
  Bus.on('map:build', () => { if (built) placeBank(); });
  Bus.on('berg:weihe', () => { weiheT = 90; dirty = true; if (live()) Sound.play('chapel'); });
  Bus.on('berg:fall', f => { if (live()) Sound.play('bell', 0.8, 300); if (f && live()) Gfx.dust(f.x, Terrain.h(f.x, f.z) + 0.5, f.z, 10, 2); });
  Bus.on('berg:rescued', () => { if (live()) Sound.play('produce'); UI.refresh(); });
  Bus.on('berg:wettersturz', (ws, ph) => { if (live() && ph === 'start') Sound.play('bell', 0.7, 170); });
  Bus.on('berg:warnung', () => { if (live()) Sound.play('bell', 0.4, 240); });
  const live = () => typeof Game !== 'undefined' && Game.state === 'game';

  Gfx.hooks.reset.push(() => { if (!built) buildFx(); placeBank(); dirty = true; weiheT = 0; fogK = snowK = stormK = 0; GfxCore.env.fog = GfxCore.env.fogHi = GfxCore.env.hiK = 0; GfxCore.env.hiZ = null; GfxWorld.WU.uFresh.value = Sim.berg ? Sim.berg.snow() : 0; });
  let exported = false;
  Gfx.hooks.update.push((S, dt) => {
    if (!exported && window.ALM) { exported = true; Object.assign(window.ALM, { BergView, GfxCore, GfxWorld }); }   // für Prüfskripte
    if (!built || !S.berg) return;
    if (weiheT > 0) { weiheT -= dt; if (weiheT <= 0) dirty = true; else if (fireAt && Math.random() < dt * 9) Gfx.smoke(fireAt[0], fireAt[1], fireAt[2], 1.6); }
    if (dirty) { const k = key(); dirty = false; if (k !== sceneKey) { sceneKey = k; buildScenery(); } }
    // Wettersturz: Nebel und Schneetreiben blenden weich ein und aus; der Neuschnee folgt der Logik
    const ws = S.berg.ws, storm = S.weather.type === 'wettersturz' || !!(ws && ws.phase === 'run'), env = GfxCore.env;
    if (Terrain.highZ === null) {      // Hochgebirge: der Wettersturz gilt überall
      fogK = lerp(fogK, storm ? 1 : 0, Math.min(1, Gfx.uiDt * 0.35)); snowK = lerp(snowK, storm ? 1 : 0, Math.min(1, Gfx.uiDt * 0.6));
      env.fog = fogK < 0.002 ? 0 : fogK; env.fogHi = env.hiK = 0; env.hiZ = null; snowMat.uniforms.uHi.value.set(0, 0, 0);
    } else {                           // Bergalm: oben Schneetreiben im Nebel, unten Regen – nach dem Ort, nicht nach der Kamera
      stormK = lerp(stormK, storm ? 1 : 0, Math.min(1, Gfx.uiDt * 0.5)); if (stormK < 0.002 && !storm) stormK = 0;
      snowK = stormK; fogK = stormK * lerp(0.12, 1, hiAt(Gfx.Cam.z));
      env.fog = stormK * 0.12; env.fogHi = stormK; env.hiK = stormK; env.hiZ = HI_Z(); env.hiW = HI_W; env.hiY = Terrain.h(Gfx.Cam.x, Gfx.Cam.z); env.hiR = snowMat.uniforms.uHiR.value = Gfx.Cam.dist * 1.6 + 60; snowMat.uniforms.uHi.value.set(HI_Z(), HI_W, env.hiY);
    }
    const U = GfxWorld.WU.uFresh; U.value = lerp(U.value, S.berg.snow, Math.min(1, Gfx.uiDt * 0.5)); if (U.value < 0.004 && !S.berg.snow) U.value = 0;
    snowMesh.visible = snowK > 0.01;
    if (snowMesh.visible) { const cam = Gfx.camera; cam.getWorldDirection(v3); snowMat.uniforms.uC.value.copy(cam.position).addScaledVector(v3, 26); snowMat.uniforms.uSnow.value = snowK; snowMat.uniforms.uPx.value = (GfxCore.renderer ? GfxCore.renderer.domElement.height : 700) * (Terrain.highZ === null ? 1 : clamp(Gfx.Cam.dist / 110, 1, 2.2)); snowMat.uniforms.uFar.value = Terrain.highZ === null ? 0 : smooth(120, 260, Gfx.Cam.dist); }   // Bergalm: aus der Übersicht größere, hellere Flocken – das Treiben steht dort nur vor dem oberen, vernebelten Bildteil
    const bo = bank.material.opacity, bt = ws ? (ws.phase === 'warn' ? 0.85 : 0.6) : 0; bank.material.opacity = lerp(bo, bt, Math.min(1, Gfx.uiDt * 0.25)); bank.visible = bank.material.opacity > 0.01;
    // Notsignal über Verunglückten
    const fl = S.berg.falls, t = GfxCore.U.uTime.value; let n = 0;
    for (const f of fl) { if (n >= 8) break; const s = 1 + Math.sin(t * 5 + n) * 0.25; beacons.setMatrixAt(n++, m4.compose(v3.set(f.x, Terrain.h(f.x, f.z) + 3.2 + Math.sin(t * 2.5) * 0.3, f.z), q4.identity(), s3.set(s, s * 1.5, s))); }
    if (beacons.count !== n || n) { beacons.count = n; beacons.instanceMatrix.needsUpdate = true; }
    // wer in der Spalte liegt, steckt bis zur Brust im Eis
    for (const f of fl) if (f.kind === 'agent') { const o = Gfx.agentObj && Gfx.agentObj(f.ref), g = o && (o.g || o.root || o); if (g && g.position) g.position.y = Terrain.h(f.x, f.z) - 1.0; }
  });

  // ------------------------------- Auswahl ---------------------------------
  const REF = {};   // Auswahl-Objekte je Abschnitt (bleiben dieselben, damit die Auswahl hält)
  const refOf = (id, x, z) => { const r = REF[id] || (REF[id] = { id }); r.x = x; r.z = z; return r; };
  Gfx.hooks.pick.push((ray, test, sphereT, big) => {
    const S = Sim.S; if (!S || !S.berg || !Sim.berg) return;
    for (const s of Sim.berg.segments()) test(sphereT(ray, s.mitte[0], Terrain.h(s.mitte[0], s.mitte[1]) + 1.2, s.mitte[1], 2.6 * big) - 3, 'steig', refOf(s.id, s.mitte[0], s.mitte[1]));
    const P = Terrain.pass; if (P) test(sphereT(ray, P.x + 3, Terrain.h(P.x + 3, P.z + 1) + 2, P.z + 1, 2.2 * big) - 3, 'steig', refOf('', P.x, P.z));
    const k = S.berg.kreuz, G = Terrain.summit; if (k.st > 0) test(sphereT(ray, G.x, G.y + 4, G.z, 7 * big) - 3, 'kreuz', refOf('#kreuz', G.x, G.z));
  });
  const F = () => typeof Almanach !== 'undefined' ? Almanach.fmt : { sek: s => Math.round(s) + ' s', kosten: c => Object.keys(c).map(k => c[k] + ' ' + k).join(', '), pct: v => Math.round(v * 100) + ' %', tabelle: () => '', liste: l => l.join(' · ') };
  const cost = c => Object.keys(c).map(k => `${UI.ic(k)} ${c[k]}`).join(' ') || 'nichts';
  const pct = v => Math.round(v * 100) + ' %';
  function kreuzBlock(S) {
    const k = Sim.berg.kreuz(), Z = K.kreuz;
    let h = `<div class="row big"><span>Gipfelkreuz am ${esc(k.name)}</span><b>${['noch keines', 'Balken werden gezimmert', `Balken ${k.balken} / ${k.von} oben`, 'wird aufgerichtet', 'steht – Weihe steht an', k.hp < 0.5 ? 'vom Blitz beschädigt' : 'geweiht'][k.st]}</b></div>`;
    if (k.st > 0 && k.st < 5) h += UI.bar(k.progress * 100);
    if (k.st === 0) h += `<button class="btn gold wide" data-berg="kreuz" ${Object.keys(Z.cost).every(r => S.res[r] >= Z.cost[r]) ? '' : 'disabled'}>Gipfelkreuz stiften (${cost(Z.cost)})</button><div class="hint">Balken zimmern, ${Z.balken} Traglasten auf den Gipfel tragen, aufrichten, weihen. Das Kreuz hebt den Glauben (${Z.faith} %), den Ruf der Alm und lockt Gipfelgeher.</div>`;
    if (k.st === 4) h += `<button class="btn gold wide" data-berg="weihe">Kreuzweihe jetzt halten</button>`;
    if (k.st === 5) h += `<div class="row"><span>Zustand</span>${UI.bar(k.hp * 100, k.hp < 0.5 ? 'low' : '')}</div><div class="row"><span>Gipfelbuch</span><b>${k.buch} Einträge</b></div>` +
      (k.fix ? '<div class="status">Wird ausgebessert.</div>' : k.hp < 1 ? `<button class="btn gold wide" data-berg="fix" ${Object.keys(Z.fix).every(r => S.res[r] >= Z.fix[r]) ? '' : 'disabled'}>Ausbessern (${cost(Z.fix)})</button>` : '');
    return h;
  }
  function overview(S) {
    const bg = Sim.berg, segsL = bg.segments(), ws = bg.storm(), falls = bg.falls(), P = Terrain.pass;
    let h = `<h3>Steig und Gipfel</h3><div class="sub">${Terrain.floors.length ? 'Bergalm – vom Tal zum Gipfel' : hg() ? 'Hochgebirge' : 'Gipfelanstieg auf den ' + esc(Terrain.summit.name)}</div>`;
    const kopf = h; h = '';   // Seiten des Fensters (erst wenn es zu lang wird, werden Reiter daraus): Übersicht · Erschließung · Saumzug · Gipfelkreuz · Abschnitte
    if (ws) h += `<div class="status bad">${ws.phase === 'warn' ? 'Ein Wettersturz zieht auf!' : 'Wettersturz – wer oben ist, kehrt um.'}</div>`;
    if (P) h += `<div class="row"><span>${esc(P.name)}</span><b class="${bg.passOpen() ? '' : 'bad'}">${bg.passOpen() ? 'offen' : 'geschlossen'}</b></div>`;
    if (bg.snow() > 0.02) h += `<div class="row"><span>Neuschnee</span>${UI.bar(bg.snow() * 100)}</div>`;
    for (const f of falls) h += `<div class="status bad">${f.kind === 'gast' ? 'Ein Wanderer' : esc((Sim.getA(f.ref) || {}).name || 'Jemand')} liegt ${f.what === 'lawine' ? 'unter dem Schnee' : 'in einer Spalte'} – noch ${Math.ceil(f.t)} s${f.helper ? ', Hilfe ist unterwegs' : ''}.</div>${f.helper ? '' : `<button class="btn gold wide" data-berg="rescue:${f.id}">Bergung schicken</button>`}`;
    const fl = Terrain.floors, er = bg.erschlossen();
    h += `<div class="row sm"><span>Springe zu</span></div><div class="seg" style="flex-wrap:wrap">${fl.map(q => `<button data-berg="jump:${q.id}">${esc(q.name)}</button>`).join('')}${!fl.length && P ? '<button data-berg="jump:joch">Joch</button>' : ''}<button data-berg="jump:steig">Anstieg</button><button data-berg="jump:gipfel">Gipfel</button></div>`;
    const zg = bg.zeug(), zu = bg.sperre();
    h += `<div class="row"><span>${UI.ic('bergzeug')} Bergzeug</span><b class="${zg.gesamt ? '' : 'bad'}">${zg.gesamt}${zg.unterwegs ? ` (${zg.unterwegs} unterwegs)` : ''}${zg.fuehrer ? ' · Führer hat eigenes' : ''}</b></div>`;
    if (zu) h += `<div class="status bad">Klettersteig gesperrt: ${esc(zu.text)}.</div>`;
    const t0 = h; h = '';
    if (er.length > 1) h += '<div class="row"><span>Erschließung</span><b></b></div>' + er.map(e => `<div class="row sm"><span>${esc(e.name)}</span><b class="${e.stufe ? '' : 'bad'}">${esc(e.zustand)}</b></div>${UI.bar(e.stufe / 3 * 100, e.stufe ? '' : 'low')}`).join('') + (er.find(e => e.hinweis) ? `<div class="hint"><b>Nächster Schritt:</b> ${esc(er.find(e => e.hinweis).hinweis)}</div>` : '');
    if (fl.length) { const so = bg.soemmerung(); if (so.oben + so.platzOben > 0) h += `<div class="row"><span>Vieh am Hochleger</span><b>${so.oben} oben · ${so.unten} unten</b></div><div class="row"><button class="btn" style="flex:1" data-berg="auf" ${so.unten && so.platzOben ? '' : 'disabled'}>Auftrieb</button><button class="btn" style="flex:1" data-berg="ab" ${so.oben && so.platzUnten ? '' : 'disabled'}>Abtrieb</button></div><div class="hint">${so.bonus ? `Sommerweide: oben geben die Kühe jetzt ${Math.round(so.bonus * 100)} % mehr Milch.` : 'Die Sommerweide oben lohnt im Frühling und Sommer; im Herbst gehört das Vieh herunter.'}</div>`; }
    const t1 = h, t2 = kreuzBlock(S), segBtns = [], tS = fl.length && typeof SaumView !== 'undefined' ? SaumView.block(S) : '';   // Bergalm: Saumzug zum Hochleger (6u_saumzug_view.js) – eigene Seite
    h = '<div class="row"><span>Abschnitte</span><b>Sicherung</b></div>';
    for (const s of segsL) segBtns.push(`<button class="btn wide" data-berg="seg:${s.id}" style="display:flex;justify-content:space-between;gap:8px"><span>${s.klettern ? '🧗 ' : ''}${esc(s.name)} <small>· ${K.seg[s.gefahr].name}</small></span><b style="white-space:nowrap" class="${s.klettern && !s.offen ? 'bad' : ''}">${s.job ? (s.job.wartet ? 'wartet auf Material' : 'Bau …') : s.klettern && !s.offen ? 'gesperrt' : pct(s.sicher)}</b></button>`);
    return kopf + UI.seite('uebersicht', t0, 'Übersicht') + UI.seite('erschliessung', t1, 'Erschließung') + UI.seite('saumzug', tS, 'Saumzug') + UI.seite('kreuz', t2, 'Gipfelkreuz') + UI.seite('abschnitte', h + UI.seiten.liste('steig-abschnitte', segBtns, [5, 3, 4]) + `<div class="hint">Abschnitt wählen (hier oder am Steig), um ihn zu sichern. Gesicherte Abschnitte sind bei Nebel und Neuschnee weniger gefährlich – Winter, Lawinen und Steinschlag setzen den Sicherungen zu. <b>Felsabschnitte</b> (🧗) sind erst mit „${K.secure.seil.name}“ gangbar; wer über Gletscher und Fels geht, nimmt sich ein <b>Bergzeug</b> aus dem Vorrat und bringt es wieder.</div>`, 'Abschnitte');
  }
  UI.ext.sel.steig = (sel, S) => {
    if (!S.berg || !Sim.berg) return null;
    const s = sel.ref.id ? Sim.berg.segments().find(q => q.id === sel.ref.id) : null;
    if (!s) return overview(S);
    const g = K.seg[s.gefahr];
    let h = `<h3>${esc(s.name)}</h3><div class="sub">${s.route === 'pass' ? 'Steig zum ' + esc((Terrain.pass || {}).name || 'Joch') : 'Gipfelanstieg'} · ${g.name}</div><div class="desc">${g.text}.</div>
      <div class="row"><span>Sicherung</span>${UI.bar(s.sicher * 100, s.sicher < 0.3 ? 'low' : '')}</div>
      <div class="row"><span>Gefahr gerade</span><b class="${s.risk > 0.001 ? 'bad' : ''}">${s.risk <= 0 ? 'keine' : s.risk < 0.001 ? 'gering' : s.risk < 0.003 ? 'erhöht' : 'hoch'}</b></div>`;
    if (s.klettern) h += `<div class="status ${s.offen ? '' : 'bad'}">${s.offen ? 'Klettersteig – gangbar (mit Bergzeug).' : `Klettersteig – <b>gesperrt</b>: Ohne „${K.secure.seil.name}“ (Zustand mindestens ${pct(K.zeug.seil)}) kommt hier niemand hinauf.`} Steigung bis ${Math.round(Math.atan(s.steil) * 180 / Math.PI)}°.</div>`;
    if (s.job && s.job.wartet) h += `<div class="status bad">${K.secure[s.job.art].name}: ${esc(Sim.saum.fehltText(Sim.saum.segFehlt(s.id) || {}))}. Der Bautrupp rückt aus, sobald die Träger es ${s.id === 'stufe' ? 'an den Stufenfuß' : 'über die Stufe'} gebracht haben.</div>`;
    else if (s.job) h += `<div class="status">Bautrupp am Werk: ${K.secure[s.job.art].name}</div>${UI.bar((1 - s.job.left) * 100)}`;
    if (s.gefahr === 'wald') h += `<div class="hint">Hier hilft kein Bautrupp: Leg das <b>Arbeitsgebiet einer Holzfällerhütte</b> auf den Steig und stell „Bleibt Wiese“ ein – die Holzknechte schlagen die Schneise. Die Sicherung oben zeigt, wie frei der Weg schon ist.</div>`;
    for (const o of Sim.berg.options(s.id)) {
      h += `<div class="row sm"><span>${o.repair && o.zustand >= 0.999 ? '✔ ' : ''}${o.name}</span><b>${o.repair ? pct(o.zustand) : ''}</b></div>`;
      if (!(o.repair && o.zustand >= 0.999)) h += `<button class="btn ${o.ok ? 'gold' : ''} wide" data-berg="sec:${s.id}:${o.art}" ${o.ok ? '' : 'disabled'} title="${esc(o.why || o.desc)}">${o.repair ? 'Ausbessern' : 'Bauen'} (${cost(o.cost)})</button><div class="hint">${o.desc}${o.why && !o.ok ? ' <b>' + o.why + '.</b>' : ''}</div>`;
    }
    return h + '<button class="btn wide" data-berg="seg:">Übersicht: Steig und Gipfel</button>';
  };
  UI.ext.sel.kreuz = (sel, S) => S.berg && Sim.berg ? overview(S) : null;
  // Sprung zu einem Stockwerk (Bergalm): Kamera dorthin, Abstand passend zur Größe des Stockwerks
  // … oder zum Gipfel, zum Anstieg (die Kehren im Fels) und zum Joch
  function jump(id) {
    const G = Terrain.summit, v = Terrain.view, P = Terrain.pass;
    if (id === 'gipfel') { Gfx.Cam.set({ x: G.x, z: G.z, dist: 100, az: Math.atan2(G.x, G.z), tilt: 0 }); return true; }   // von jenseits des Gipfels: Kreuz vorn, die Alm dahinter in der Tiefe
    if (id === 'steig') { Gfx.Cam.set({ x: lerp(v.ax, v.bx, 0.5), z: lerp(v.az, v.bz, 0.5), dist: clamp(dist2(v.ax, v.az, v.bx, v.bz) * 1.25, 60, 190), az: 0.5 }); return true; }
    const q = Terrain.floors.find(o => o.id === id) || (id === 'joch' && P ? { x: P.x, z: P.z + 14 } : null); if (q) Gfx.Cam.set({ x: q.x, z: q.z, dist: id === 'gletscher' || id === 'joch' ? 120 : 90 }); return !!q;
  }
  function open(id) { const s = id ? Sim.berg.segments().find(q => q.id === id) : null, P = Terrain.pass || Terrain.summit; UI.select({ kind: 'steig', ref: s ? refOf(s.id, s.mitte[0], s.mitte[1]) : refOf('', P.x, P.z) }); }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-berg]'); if (!b || b.disabled || !Sim.S || !Sim.S.berg) return;
    const [cmd, a1, a2] = b.dataset.berg.split(':'); let r = null;
    if (cmd === 'seg') { Sound.play('click'); open(a1); return; }
    if (cmd === 'open') { Sound.play('click'); open(''); return; }
    if (cmd === 'jump') { if (jump(a1)) Sound.play('click'); return; }
    if (cmd === 'sec') r = Sim.berg.secure(a1, a2);
    else if (cmd === 'auf') r = { ok: Sim.berg.auftrieb() > 0, why: Sim.berg.schneiseFrei() ? 'Oben ist kein Platz frei' : '' };   // zugewachsene Schneise: die Logik meldet es selbst
    else if (cmd === 'ab') r = { ok: Sim.berg.abtrieb() > 0, why: 'Unten ist kein Platz frei' };
    else if (cmd === 'kreuz') r = Sim.berg.kreuzStart();
    else if (cmd === 'fix') r = Sim.berg.kreuzRepair();
    else if (cmd === 'weihe') r = { ok: Sim.berg.kreuzWeihe(), why: 'Noch nicht so weit' };
    else if (cmd === 'rescue') r = { ok: !!Sim.berg.rescue(+a1), why: 'Gerade ist niemand frei' };
    if (r && r.ok) Sound.play('place'); else { Sound.play('error'); if (r && r.why) UI.toast(r.why, 'warn'); }
    UI.refresh();
  });
  // Bergkapelle: Zugang zur Übersicht (hängt sich an vorhandene Zusätze an)
  { const prev = UI.ext.info.kapelle; UI.ext.info.kapelle = (b, S) => (prev ? prev(b, S) || '' : '') + (S.berg && (S.mode !== 'menu') ? `<button class="btn wide" data-berg="open">${Terrain.floors.length ? 'Erschließung · ' : ''}Steig und Gipfel${S.berg.kreuz.st === 5 ? ' · Kreuz steht' : S.berg.kreuz.st ? ' · Kreuz im Bau' : ''}</button>` : ''); }
  // Auf der Bergalm führt der Weg nach oben über dieses Fenster (Stufen und Leitern, Sicherungen): Es ist deshalb auch vom
  // Almhaus und von der Holzfällerhütte aus erreichbar, dort mit dem nächsten Schritt der Erschließung als Hinweis.
  for (const t of ['almhaus', 'holzfaeller']) {
    const prev = UI.ext.info[t];
    UI.ext.info[t] = (b, S) => {
      let h = prev ? prev(b, S) || '' : '';
      if (!S.berg || S.mode === 'menu' || !Terrain.floors.length) return h;
      const e = Sim.berg.erschlossen().find(q => q.stufe < 3 && q.id !== 'alm');
      h += `<button class="btn wide" data-berg="open">Erschließung · Steig und Gipfel</button>`;
      if (e && e.hinweis) h += `<div class="hint">${esc(e.name)}: ${esc(e.hinweis)}</div>`;
      return h;
    };
  }
  UI.ext.info.lawinenverbau = (b, S) => {
    const l = Terrain.slides.map(q => [q, Sim.berg.guard(q.id)]).filter(q => dist2(b.x, b.z, q[0].x - q[0].dx * q[0].len / 2, q[0].z - q[0].dz * q[0].len / 2) < q[0].len);
    return l.length ? l.map(q => `<div class="row"><span>Schutz: ${esc(q[0].name)}</span>${UI.bar(q[1] * 100)}</div>`).join('') : '<div class="status">Steht in keinem Lawinenstrich – hier hält er nichts auf.</div>';
  };
  UI.ext.agent.push(a => {
    const d = a.duty && a.duty.k; if (!Sim.S.berg || (!d && !a.zeug)) return '';
    if (d === 'spalte') { const f = Sim.S.berg.falls.find(q => q.kind === 'agent' && q.ref === a.id); return f ? `<div class="status bad">Verunglückt – erfriert in ${Math.ceil(f.t)} s, wenn niemand hilft.</div>${f.helper ? '' : `<button class="btn gold wide" data-berg="rescue:${f.id}">Bergung schicken</button>`}` : ''; }
    return (a.zeug ? `<div class="row sm"><span>${UI.ic('bergzeug')} Bergzeug</span><b>${a.zeug === 2 ? 'eigenes' : 'aus dem Vorrat'}</b></div>` : '') + (d === 'bergung' ? '<div class="status">Bergrettung: unterwegs mit dem Seil.</div>' : d === 'steigbau' ? '<div class="status">Im Bautrupp am Steig.</div>' : d === 'kreuz' ? '<div class="status">Arbeitet am Gipfelkreuz.</div>' : '');
  });
  UI.ext.cow.push(c => c.kraft !== undefined && c.kraft < 1 ? `<div class="row"><span>Kraft (Kälte)</span>${UI.bar(c.kraft * 100, c.kraft < 0.5 ? 'low' : '')}</div>` : '');

  // -------------------------------- Almanach -------------------------------
  UI.ext.almanach.push({ id: 'hochgebirge', title: 'Hochgebirge', html: () => {
    const f = F(), W = K.ws, FA = K.fall, Z = K.kreuz, heat = K.heat.hochgebirge;
    return `<h3>Hochgebirge</h3>
      ${f.zitat ? f.zitat('Da Berg vergibt nix. Aber wer eam kennt, der kimmt wieder hoam.', 'Sepp') : ''}
      <p>Die zweite Landschaft neben der Alm (im Endlosspiel wählbar): eine karge Hochalm über der Baumgrenze. Felsriegel und Geröllfelder lassen wenig Baugrund – auf Geröll und auf dem Gletscher hält kein Fundament. Statt Fichtenwald wachsen nur Zirben und Latschen; eine Latsche gibt ${Math.max(1, Math.round(BALANCE.boardsPerTree * World.TREES[3].wood))} Brett statt ${BALANCE.boardsPerTree}. <b>Holz ist knapp</b> – das meiste muss der Händler bringen.</p>
      <h4>Kälte</h4>
      <p>Hier oben wird länger geheizt. Brennholz je bewohntem Haus und Heizrunde (alle ${f.sek(BALANCE.heatInterval)}):</p>
      ${f.tabelle(['Jahreszeit', 'Alm', 'Hochgebirge'], SEASON_ORDER.map(k => [SEASONS[k].name, SEASONS[k].heat || 0, heat[k]]))}
      <h4>Gletscher und Spalten</h4>
      <p>Über den Gletscher führt ein markierter Steig zum Joch am Kartenrand. <b>Auf dem Steig ist man bei gutem Wetter sicher.</b> Abseits davon droht auf dem Eis der Sturz in eine Spalte – in den Spaltenzonen (dunkle Risse) etwa ${pct(FA.zone)} je Sekunde, Neuschnee verdeckt die Spalten und macht es bis zu ${1 + FA.snowK}-mal so gefährlich. Das gilt für Leute, Vieh und Wanderer; ein gestürztes Tier ist meist verloren (${pct(FA.cowLost)}).</p>
      <p>Wer stürzt, lebt noch: Ein Bewohner eilt mit dem Seil hin und zieht ihn in ${f.sek(FA.rescue)} heraus (von selbst, oder über „Bergung schicken“). Kommt binnen ${f.sek(FA.freeze)} niemand, erfriert der Verunglückte – im Wettersturz schneller.</p>
      <h4>Wettersturz</h4>
      <p>Ein jäher Kälteeinbruch mit Schneetreiben und Nebel, auch mitten im Sommer. Vorwarnung: nur ${f.sek(W.warn)} – eine Wolkenbank steht über dem Joch; steht ein Wetterhahn, schlägt er an und die Hirten treiben von selbst ein. Dauer ${f.sek(W.dur[0])} bis ${f.sek(W.dur[1])}.</p>
      ${f.liste(['Der Pass ist zu, Bautrupps und Träger kehren um (oder warten im Biwak).', `Vieh im Freien gibt keine Milch und verliert an Kraft – nach etwa ${f.sek(1 / W.cold)} im Schneetreiben erfriert es.`, 'Die Öfen brennen wie im Winter.', `Der Neuschnee bleibt liegen (im Sommer etwa ${f.sek(1 / W.melt.sommer)}), verdeckt die Spalten und erhöht die Lawinengefahr bis aufs ${1 + W.avaK}-Fache.`, 'Kein Wanderer steigt auf.'])}
      <h4>Steinschlag und Lawinen</h4>
      <p>Die Rinnen (Schuttstreifen) und Lahner (helle Striche im Hang) der Karte sind die Stellen, an denen es kracht: dort nicht bauen, nicht weiden. Ein <b>${BUILDINGS.lawinenverbau.name}</b> (${f.kosten(BUILDINGS.lawinenverbau.cost)}) im Lawinenstrich bremst die Lawine, zwei halten sie auf.</p>
      <p>An heißen, klaren Sommernachmittagen schmilzt der Gletscher: Der Gletscherbach kann dann auch ohne Gewitter über die Ufer treten. Fisch gibt es in dem trüben Wasser nur auf dem kurzen Stück unterhalb des Gletschertors.</p>
      <h4>Wegsicherung</h4>
      <p>Die Steige bestehen aus Abschnitten mit je einer Gefahr. Ein Klick auf den Abschnitt (oder der Knopf „Steig und Gipfel“ in der Bergkapelle) zeigt Zustand und mögliche Sicherungen. Ein Bautrupp von bis zu ${K.crew} Leuten steigt auf und baut; bei Wettersturz und zum Feierabend kehrt er um und setzt später fort.</p>
      ${f.tabelle(['Sicherung', 'Kosten', 'Arbeit', 'Wirkung', 'Verfall je Winter'], Object.keys(K.secure).map(a => { const d = K.secure[a]; return [d.name, f.kosten(d.cost), f.sek(d.work), '−' + pct(d.s) + ' Gefahr', '≈ ' + pct(d.decay)]; }))}
      ${f.tabelle(['Abschnittsart', 'Gefahr'], Object.keys(K.seg).map(g => [K.seg[g].name, K.seg[g].text]))}
      <p>Lawinen und Steinschlag beschädigen die Sicherungen in der Nähe; im Frühsommer meldet die <b>Wegschau</b>, was auszubessern ist. Gesicherte Abschnitte gehen sich bis zu ${pct(K.fast)} schneller.</p>
      <h4>Gipfel und Klettersteig</h4>
      ${f.zitat ? f.zitat('Ohne Seil geht da koana auffi. I aa ned.', 'Korbinian') : ''}
      <p>Der Gipfel ist ein eigener Berg: im Hochgebirge und auf der Bergalm der <b>Eiskogel</b>, vom Joch aus erst hinüber und dann hinauf – in Kehren durch die Felsstufe, die Rinne und über den Grat. Die Karte lässt sich über den Rand der Spielfläche hinaus bis zum Gipfel schieben („Steig und Gipfel“ → Springe zu: Anstieg, Gipfel). Auf der Alm ist es ein Vorgipfel des Hausbergs gleich hinter dem Nordrand.</p>
      <p><b>Felsabschnitte</b> (🧗 Felsstufe und Gipfelgrat, auf der Alm Schrofen und Gipfelgrat) sind eine Sperre: Erst <b>${K.secure.seil.name}</b> (${f.kosten(K.secure.seil.cost)}) macht aus ihnen einen Klettersteig. Ohne ihn kommt niemand hinauf – kein Träger, kein Wanderer, auch der Bautrupp nur in den Abschnitt, den er gerade sichert (also von unten nach oben). Verfällt das Seil unter ${pct(K.zeug.seil)}, ist der Weg wieder zu; wer oben ist, steigt noch ab. Im Fels geht es bergauf mit ${pct(K.zeug.fels)} des gewohnten Tempos.</p>
      <h4>Bergzeug</h4>
      <p>Seil, Steigeisen und Pickel – ${UI.ic('bergzeug')} beim Händler für ${BALANCE.buy.bergzeug} Taler das Stück. <b>Ein Stück je Person</b>, es wird nicht verbraucht: Wer über Gletscher oder Fels geht, nimmt sich eines aus dem Vorrat und bringt es wieder (das Fenster „Steig und Gipfel“ zeigt den Bestand und wie viele unterwegs sind).</p>
      ${f.liste([`<b>Im Fels</b> geht ohne Bergzeug niemand: Bautrupp und Kreuzträger warten, bis welches da ist.`, `<b>Auf dem Gletscher</b> ist es kein Verbot, aber ein Wagnis: Auch am markierten Steig droht dann der Spaltensturz (${(K.zeug.spalte * 100).toFixed(1)} % je Sekunde in den Spaltenabschnitten, abseits das ${K.zeug.crev}-Fache), und es geht nur mit ${pct(K.zeug.slow)} des Tempos voran.`, `Bei einem Spaltensturz bleibt das Bergzeug in etwa jedem dritten Fall (${pct(K.zeug.lose)}) im Eis.`, `Der <b>Bergführer</b> hat eigenes; seine Gäste gehen am Seil mit Leihzeug – das bringt ${K.zeug.leih} Taler Aufschlag je Gast.`, `Schaftrieb und Schwärzer übers Joch: ohne Bergzeug nur riskanter (Faktor ${K.zeug.herd} bzw. ${K.zeug.schmuggel}), kein Verbot – das Joch ist kein Klettersteig.`])}
      <h4>Gipfelkreuz</h4>
      <p>Steht der Klettersteig und ist Bergzeug für die Träger im Haus, lässt sich auf dem Gipfel ein Kreuz errichten: ${f.kosten(Z.cost)}. Die Balken werden gezimmert, in ${Z.balken} Traglasten hinaufgetragen (${Z.traeger} Träger), oben aufgerichtet und am nächsten Vormittag geweiht. Das geweihte Kreuz hebt den Glauben auf ${Z.faith} % (die Kapelle allein: ${BUILDINGS.kapelle.faith} %), den Ruf der Alm um ${Z.ruf} Punkte, und mehr Wanderer wollen auf den Gipfel; das Gipfelbuch zählt die Besteigungen. Ein Blitz kann es beschädigen – Ausbessern kostet ${f.kosten(Z.fix)}.</p>`;
  } });

  UI.ext.almanach.push({ id: 'bergalm', title: 'Bergalm: vom Tal zum Gipfel', html: () => {
    const f = F(), SE = K.secure.stufen, L = Terrain.LANDS.bergalm, A = K.alp, SZ = BALANCE.saum;
    return `<h3>Bergalm: vom Tal zum Gipfel</h3>
      ${f.zitat ? f.zitat('Aufi kimmst ned von alloa – an Weg muaßt da scho selber macha.', 'Sepp') : ''}
      <p>Die dritte Landschaft (im Endlosspiel wählbar) legt Alm und Hochgebirge übereinander – eine Karte, höher als breit, in <b>Stockwerken</b>: unten das Tal mit dem Saumpfad, darüber die vertraute Alm, dann der <b>Bannwald</b> an der <b>Geländestufe</b>, der <b>Hochleger</b> an der Baumgrenze mit dem Bergsee, das Kar mit dem <b>Gletscher</b> und ganz oben <b>Joch</b> und <b>Gipfel</b>. Der Bergbach entspringt am Gletschertor und stürzt an der Stufe als Wasserfall herab.</p>
      <h4>Der Weg hinauf will erschlossen sein</h4>
      ${f.liste([
        `<b>Schneise:</b> Durch den Bannwald führt kein Weg, und dichter Wald bremst. Leg das Arbeitsgebiet einer Holzfällerhütte auf den Steig (Abschnitte „Bannwald“ und „Geländestufe“) und stell „Bleibt Wiese“ ein – zweimal, bis über die Stufe. Die Schneise gilt als geschlagen, wenn die Walddichte am Steig unter ${pct(K.schneise)} liegt.`,
        `<b>Stufen und Leitern:</b> Die Rampe über die Stufe ist die einzige Stelle, an der man hinaufkommt – unbefestigt steil und gefährlich, für Vieh und Lasten kein Weg. Ein Bautrupp setzt ${SE.name} (${f.kosten(SE.cost)}, ${f.sek(SE.work)} Arbeit); danach geht es dort ${pct(SE.fast)} schneller.`,
        'Erst dann lässt sich am <b>Hochleger</b> bauen: Almhütte (zweite Alm mit eigener Gebäudegrenze), Schäferei, Stall und Weide – und erst dann kommt Material für Sicherungen am Gletscher und fürs Gipfelkreuz hinauf.',
        '<b>Gletscher und Joch:</b> Steig markieren (Stangen), dann sichern (Stege, Lawinenverbau, Drahtseil, Biwak) – siehe „Hochgebirge“. Über das Joch gehen Schaftrieb und Wanderer.',
        '<b>Klettersteig:</b> Vom Joch hinüber zum Eiskogel ist Fels – Drahtseil und Klammern erst in die Felsstufe, dann an den Gipfelgrat; dazu Bergzeug für jeden, der hinaufsoll.',
        '<b>Gipfelkreuz</b> auf dem Eiskogel als Krönung.',
      ])}
      <h4>Saumzug: Das Material muss hinauf</h4>
      <p>Der Vorrat ist einer – aber was <b>über der Geländestufe</b> verbaut wird (Neubau, Einbau, Ausbau, Reparatur, Sicherungen am Steig), muss erst hinaufgetragen werden. Bis zu ${SZ.traeger} Träger (einstellbar, höchstens ${SZ.traegerMax}) laden am Almhaus auf und tragen die Last über den Steig: ${Object.keys(SZ.last).map(k => `${SZ.last[k]} ${RES[k].name}`).join(', ')} je Gang. Eine Baustelle oben wächst nur so weit, wie Material da ist – ihr Fenster nennt, was fehlt.</p>
      ${f.liste([
        `<b>Im dichten Bannwald</b> kommt ein Lastträger kaum voran: ${pct(SZ.wald)} des Tempos (ohne Last ${pct(BALANCE.wald.slow)}). Die <b>Schneise</b> macht den Weg frei, <b>Stufen und Leitern</b> machen ihn schnell – und ohne Stufen kommt gar keine Last über die Stufe (ihr eigenes Material wird an den Stufenfuß getragen).`,
        'Wächst die Schneise wieder zu, bleibt der Hochleger offen – aber jeder Gang dauert ein Mehrfaches, und <b>Vieh lässt sich nur durch eine freie Schneise auftreiben</b>.',
        `<b>Lager am Hochleger:</b> Mit einer Almhütte oben lässt sich ein <b>Sollbestand</b> einstellen (Vorgabe ${SZ.soll.bretter} Bretter). Die Träger füllen ihn auf Vorrat auf; dann beginnt oben jeder Bau sofort, und Reparaturen gehen aus dem Lager.`,
        `Nachts wird nicht aufgeladen, bei Wettersturz trägt niemand über die Stufe, im Winter geht es mit Last nur mit ${pct(SZ.winter)} des Tempos. Stürzt ein Träger oder wird er abgezogen, bleibt die Last liegen und wird später geholt.`,
        'Hinunter wird nichts getragen: Milch, Käse, Wolle und Stein vom Hochleger landen wie gewohnt im gemeinsamen Vorrat. Das Gipfelkreuz hat seine eigenen Balkenträger.',
      ])}
      <p>Den Stand zeigt das Fenster <b>„Erschließung · Steig und Gipfel“</b> (Knopf in der Bergkapelle) mit dem nächsten sinnvollen Schritt; dort springst du auch von Stockwerk zu Stockwerk.</p>
      <h4>Niederleger und Hochleger</h4>
      <p>Steht oben ein Stall mit Weide, lässt sich das Vieh mit <b>Auftrieb</b> und <b>Abtrieb</b> zwischen unten und oben umstellen. Im ${A.seasons.map(k => SEASONS[k].name).join(' und ')} geben Kühe auf der Hochleger-Weide ${pct(A.milk)} mehr Milch. Oben sind auch die Schafe daheim: von der Schäferei am Hochleger ist es zum Joch nicht weit.</p>
      <h4>Wetter und Schnee nach der Höhe</h4>
      <p>Ein <b>Wettersturz</b> trifft nur die Stockwerke über der Stufe: oben Schneetreiben und Nebel, der Pass ist zu, das Vieh am Hochleger friert – unten regnet es bloß. Die Schneegrenze wandert mit den Jahreszeiten: Im Herbst liegt am Gletscher und über dem Hochleger schon Schnee, während die Alm noch grün ist.</p>
      ${f.tabelle(['Jahreszeit', 'Schneegrenze (Höhe)', 'zum Vergleich'], SEASON_ORDER.map(k => [SEASONS[k].name, L.snow[k], k === 'sommer' ? 'Alm ≈ 40, Hochleger ≈ 72, Joch ≈ 95' : '']))}`;
  } });

  // info(): snowing/fog/rain gelten an der Stelle, auf die die Kamera schaut (high = Anteil „über der Stufe“ dort)
  return { open, jump, info: () => { const hi = hiAt(Gfx.Cam.z), S = Sim.S; return { marks: scenery ? scenery.children.length : 0, falls: beacons ? beacons.count : 0, snowing: snowK * hi, fog: fogK, high: hi, rain: S ? S.weather.rain * (1 - (1 - rainAt(Gfx.Cam.z)) * (Terrain.highZ === null ? 0 : stormK)) : 0, key: sceneKey }; } };
})();
