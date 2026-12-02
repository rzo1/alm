// ---------------------------------------------------------------------------
// NAHRUNG (Darstellung): Fischerhütte, Jagdhütte, Reh und Gämse, Angel und Gewehr,
// springende Forellen, Symbole, Klänge und Infofenster. Logik: 24_nahrung.js
// ---------------------------------------------------------------------------
(() => {
  const N = BALANCE.nahrung, PI = Math.PI;

  // -------------------------------- Gebäude --------------------------------
  // hängender Fisch (Trockengestell)
  const hangFish = (b, x, y, z, s) => {
    b.ball('plain', 0.085 * s, x, y - 0.2 * s, z, { sy: 2.4, sx: 0.7, c: 0x8f9c8c, detail: 1 });
    b.ball('plain', 0.07 * s, x + 0.012, y - 0.22 * s, z, { sy: 2.1, sx: 0.5, c: 0xd8d2bd, detail: 0 });
    b.box('plain', 0.02, 0.1 * s, 0.13 * s, x, y - 0.5 * s, z, { c: 0x6f7b6c });
    b.box('plain', 0.012, 0.1, 0.012, x, y - 0.02, z, { c: 0x3a3026 });
  };
  Models.B.fischer = b => {
    b.at(-0.9, 0, -0.75, 0, () => {
      b.base(3.9, 3.2, 0.35);
      const r = b.house({ w: 3.7, d: 3.0, h: 2.0, y: 0.35, pitch: 1.15, ov: 0.6, wc: 0x7a7466, rc: 0x4f5c60, gc: 0x6c6658 });
      b.door(0.7, 0.35, 1.5, 0, { h: 1.75, w: 0.9, c: 0x3f5f70 }); b.window(-0.85, 1.4, 1.5, 0, { w: 0.6, h: 0.6, shutter: 0x3f6f86 });
      b.window(-1.85, 1.4, 0.2, -PI / 2, { w: 0.6, h: 0.6, shutter: 0x3f6f86 });
      b.chimney(-1.0, r.roofAt(-1.0) - 0.4, -0.5, 1.0, { rate: 0.4 });
      b.stones(3, 3.4, 2.6, r.roofAt, 21);
      // Netz zum Trocknen an der Rückwand des Unterstands, mit Korkschwimmern
      b.box('plain', 0.03, 1.25, 2.3, 1.9, 0.75, -0.1, { c: 0x4d5f55 });
      for (let i = 0; i < 6; i++) b.box('plain', 0.04, 1.25, 0.03, 1.91, 0.75, -1.15 + i * 0.42, { c: 0x36443c });
      for (let i = 0; i < 4; i++) b.box('plain', 0.04, 0.03, 2.3, 1.91, 0.95 + i * 0.3, -0.1, { c: 0x36443c });
      for (let i = 0; i < 5; i++) b.ball('plain', 0.08, 1.93, 2.02, -1.0 + i * 0.45, { c: 0xc98a4a, detail: 0 });
      // Angelruten lehnen an der Wand
      b.beam('wood', [-1.5, 0.35, 1.75], [-1.35, 3.0, 1.55], 0.035, { c: 0x8a6a45 }); b.beam('wood', [-1.25, 0.35, 1.8], [-1.2, 2.7, 1.56], 0.03, { c: 0x6b4c30 });
    });
    // Trockengestell mit Forellen
    b.at(2.05, 0, -0.9, 0, () => {
      for (const z of [-1.2, 1.2]) { b.box('wood', 0.13, 2.1, 0.13, 0, -0.2, z, { c: 0x5a4330 }); b.beam('wood', [0, 0, z], [0.5, 0.9, z], 0.07, { c: 0x4a3524 }); }
      for (const y of [1.2, 1.78]) b.box('wood', 0.08, 0.08, 2.7, 0, y, 0, { c: 0x6b4c30 });
      for (let i = 0; i < 7; i++) hangFish(b, 0, 1.78, -1.0 + i * 0.33, 0.95 + (i % 3) * 0.08);
      for (let i = 0; i < 5; i++) hangFish(b, 0, 1.2, -0.85 + i * 0.42, 0.8 + (i % 2) * 0.12);
    });
    // Steg auf Pfählen, Fass, Eimer mit Fang und Reuse
    b.at(1.6, 0, 1.55, 0, () => {
      for (let i = 0; i < 6; i++) b.box('wood', 1.5, 0.07, 0.3, 0, 0.3, -0.75 + i * 0.33, { c: i % 2 ? 0x8a7a62 : 0x7b6c56, ry: (i % 3 - 1) * 0.03 });
      for (const x of [-0.65, 0.65]) for (const z of [-0.8, 0.9]) b.cyl('wood', 0.08, 0.09, 3.4, x, -2.6, z, { c: 0x4a3f33, seg: 6 });
      b.box('wood', 0.07, 0.07, 1.9, -0.7, 0.72, 0.05, { c: 0x5a4330 }); for (const z of [-0.8, 0.9]) b.box('wood', 0.07, 0.5, 0.07, -0.7, 0.3, z, { c: 0x5a4330 });
      b.cyl('plain', 0.2, 0.16, 0.3, 0.3, 0.34, 0.5, { c: 0x6d7378, seg: 9 }); b.ball('plain', 0.15, 0.3, 0.63, 0.5, { sy: 0.35, c: 0x9fb0a6, detail: 1 });
      b.cyl('plain', 0.24, 0.12, 0.7, 0.2, 0, 0, { rz: PI / 2, y: 0.55, z: -0.45, c: 0xa9844e, seg: 8 });
    });
    b.barrel(-0.2, 0, 1.55, 0.9); b.barrel(-2.55, 0, 1.3);
  };
  // Geweih: Schädelplatte mit zwei verzweigten Stangen
  const antlers = (b, x, y, z, s = 1) => b.at(x, y, z, 0, () => {
    const bone = 0xdccfae;
    b.box('wood', 0.36 * s, 0.42 * s, 0.05, 0, -0.2 * s, -0.02, { c: 0x3b2a1c }); b.ball('plain', 0.1 * s, 0, 0.02, 0.05, { sy: 1.2, c: 0xe8e0cc, detail: 1 });
    for (const q of [-1, 1]) {
      b.beam('plain', [q * 0.05 * s, 0.08 * s, 0.05], [q * 0.34 * s, 0.5 * s, 0.14], 0.05 * s, { c: bone });
      b.beam('plain', [q * 0.34 * s, 0.5 * s, 0.14], [q * 0.28 * s, 0.86 * s, 0.1], 0.04 * s, { c: bone });
      b.beam('plain', [q * 0.2 * s, 0.3 * s, 0.1], [q * 0.18 * s, 0.56 * s, 0.26], 0.035 * s, { c: bone });
      b.beam('plain', [q * 0.33 * s, 0.56 * s, 0.13], [q * 0.56 * s, 0.74 * s, 0.14], 0.035 * s, { c: bone });
    }
  });
  Models.B.jagdhuette = b => {
    b.at(-0.7, 0, -0.6, 0, () => {
      b.base(4.4, 3.4, 0.45);
      b.box('stone', 4.3, 0.5, 3.3, 0, 0.45, 0, { c: 0x9c978d });
      const r = b.house({ w: 4.3, d: 3.3, h: 1.75, y: 0.95, pitch: 1.35, ov: 0.75, wc: 0x5f422a, rc: 0x4c4a3f, gc: 0x543a25 });
      for (let i = 0; i < 4; i++) b.box('plain', 4.34, 0.05, 3.34, 0, 1.3 + i * 0.36, 0, { c: 0x1d1610 });   // Blockbohlen
      b.door(0, 0.45, 1.65, 0, { h: 1.8, w: 0.95, c: 0x3d5233 });
      b.window(-1.4, 1.75, 1.65, 0, { w: 0.6, h: 0.6, shutter: 0x3d5233 }); b.window(1.4, 1.75, 1.65, 0, { w: 0.6, h: 0.6, shutter: 0x3d5233, flowers: 0xe8e2d2 });
      b.window(2.15, 1.75, -0.2, PI / 2, { w: 0.6, h: 0.6, shutter: 0x3d5233 });
      antlers(b, 0, 2.95, 1.7, 1.15);
      b.chimney(1.25, r.roofAt(1.25) - 0.45, -0.7, 1.3, { rate: 0.6 });
      b.stones(4, 4, 3, r.roofAt, 17);
      b.box('stone', 1.5, 0.25, 0.7, 0, 0.2, 2.0, { c: 0x8f8a80 });
      antlers(b, -2.17, 2.3, 0.4, 0.7);
    });
    // Wildgalgen mit aufgehängtem Stück, Hackstock, Bank
    b.at(2.2, 0, 0.2, 0, () => {
      for (const z of [-1.1, 1.1]) { b.box('wood', 0.14, 2.5, 0.14, 0, -0.2, z, { c: 0x4a3524 }); b.beam('wood', [0, 1.7, z], [0, 2.25, z * 0.55], 0.08, { c: 0x4a3524 }); }
      b.box('wood', 0.12, 0.12, 2.6, 0, 2.25, 0, { c: 0x5a4330 });
      b.ball('plain', 0.24, 0, 1.35, -0.25, { sy: 2.3, sx: 0.85, c: 0x9a6238, detail: 1 }); b.ball('plain', 0.16, 0.02, 1.0, -0.25, { sy: 1.6, c: 0xd9c3a0, detail: 0 });
      for (const q of [-1, 1]) b.box('plain', 0.05, 0.5, 0.05, 0, 1.75, -0.25 + q * 0.09, { c: 0x7a4c2a });
      b.box('plain', 0.03, 0.8, 0.6, 0.02, 1.3, 0.55, { c: 0x8a5c36, rx: 0.05 }); b.box('plain', 0.035, 0.6, 0.42, 0.02, 1.4, 0.55, { c: 0xa3764a });   // gespanntes Fell
    });
    b.cyl('wood', 0.33, 0.38, 0.5, 0.9, 0, 1.9, { c: 0x8a6a48, seg: 9 }); b.box('metal', 0.05, 0.3, 0.16, 0.9, 0.5, 1.9, { c: 0x6a6d72, rz: 0.5 });
    b.at(-2.2, 0, 1.75, 0, () => { b.box('wood', 1.3, 0.08, 0.4, 0, 0.45, 0, { c: 0x6b4c30 }); for (const x of [-0.55, 0.55]) b.box('wood', 0.08, 0.45, 0.4, x, 0, 0, { c: 0x4a3323 }); });
    b.woodpile(-2.9, 0, -0.4, PI / 2, 5, 0.5);
  };
  Models.LOOKS.fischer = r => ({ shirt: [0x5f7f96, 0x6f8a8a, 0x7a8fa8][Math.floor(r() * 3)], vest: 0, pants: 0x3f4a44, hair: [0x4a3222, 0x8a5a2e, 0x2b2019][Math.floor(r() * 3)], sock: 0x3a3f3a, hat: 0x8a7a4a });
  Models.LOOKS.jaeger = r => ({ shirt: 0x5a6b45, vest: 0x34452b, pants: 0x4a3f2e, hair: 0x3a2a1c, sock: 0x6b6558, hat: 0x2f4a2c, beard: r() < 0.6 ? 0x4a3222 : 0 });

  // --------------------------------- Wild ----------------------------------
  // Eigener Vierbeiner aus dem Baukasten: schlank, langer Hals; Rehbock mit Gehörn, Gämse mit Krucken und Gesichtsmaske
  function deer(kind, seed) {
    const r = mulberry32(seed * 13 + 1), gams = kind === 'gams', P = Models.partMesh;
    const coat = gams ? [0x4a3a2c, 0x54422f][Math.floor(r() * 2)] : [0xa86a3c, 0x9a5f38, 0xb0733f][Math.floor(r() * 3)];
    const belly = gams ? 0x6e5c48 : 0xd9c3a0, dark = 0x2a1d14, pale = 0xece2c8, buck = gams || r() < 0.45;
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const LH = gams ? 0.56 : 0.64, BY = LH + 0.22, BL = gams ? 0.5 : 0.54, W = gams ? 0.9 : 0.74;
    body.add(P(b => {
      b.ball('plain', 0.3, 0, BY, 0, { sx: W, sy: 0.84, sz: BL / 0.3, c: coat, detail: 2 });
      b.ball('plain', 0.25, 0, BY - 0.07, 0.03, { sx: W * 0.95, sy: 0.8, sz: BL / 0.25 * 0.92, c: belly, detail: 1 });
      b.ball('plain', 0.24, 0, BY + 0.05, BL * 0.62, { sx: W, sy: 0.95, sz: 0.9, c: coat, detail: 1 });               // Brust
      b.ball('plain', 0.13, 0, BY + 0.03, -BL * 0.97, { sx: 1.0, sy: 1.05, sz: 0.4, c: gams ? coat : pale, detail: 1 });   // Spiegel
      if (gams) b.box('plain', 0.07, 0.05, BL * 1.9, 0, BY + 0.235, 0, { c: dark });                                    // Aalstrich
    }));
    const leg = (sx, z) => { const g = P(b => {
      b.box('plain', 0.09, LH * 0.5, 0.11, 0, -LH * 0.5, 0, { c: coat }); b.box('plain', 0.06, LH * 0.44, 0.07, 0, -LH * 0.94, 0, { c: gams ? dark : coat }); b.box('plain', 0.075, 0.07, 0.09, 0, -LH, 0.01, { c: dark });
    }); g.position.set(sx * 0.13 * (gams ? 1.15 : 1), LH, z); root.add(g); return g; };
    const legs = [leg(-1, BL * 0.78), leg(1, BL * 0.78), leg(-1, -BL * 0.8), leg(1, -BL * 0.8)];
    const head = P(b => {
      b.beam('plain', [0, -0.08, -0.06], [0, 0.46, 0.2], 0.17, { c: coat, t2: 0.15 });                                   // Hals
      b.ball('plain', 0.12, 0, 0.56, 0.3, { sx: 0.95, sy: 1.0, sz: 1.5, c: gams ? pale : coat, detail: 1 });
      b.ball('plain', 0.075, 0, 0.52, 0.49, { sx: 1.0, sy: 0.9, sz: 1.3, c: gams ? pale : 0xc79a6a, detail: 1 });
      b.ball('plain', 0.04, 0, 0.53, 0.585, { c: dark, detail: 0 });
      for (const s of [-1, 1]) {
        b.box('plain', 0.025, 0.03, 0.03, s * 0.1, 0.6, 0.36, { c: 0x120d0a });
        b.box('plain', 0.05, 0.17, 0.09, s * 0.12, 0.64, 0.2, { c: gams ? dark : coat, rz: -s * 0.75, rx: -0.2 });       // Lauscher
        if (gams) {
          b.box('plain', 0.03, 0.07, 0.3, s * 0.105, 0.535, 0.36, { c: dark });                                           // Zügelstreif
          b.beam('plain', [s * 0.05, 0.66, 0.26], [s * 0.07, 0.94, 0.25], 0.035, { c: 0x16110d }); b.beam('plain', [s * 0.07, 0.94, 0.25], [s * 0.08, 0.99, 0.14], 0.03, { c: 0x16110d });
        } else if (buck) {
          b.beam('plain', [s * 0.05, 0.66, 0.24], [s * 0.1, 0.92, 0.2], 0.03, { c: 0x8a7458 }); b.beam('plain', [s * 0.08, 0.8, 0.22], [s * 0.1, 0.9, 0.32], 0.024, { c: 0x8a7458 });
          b.beam('plain', [s * 0.1, 0.92, 0.2], [s * 0.13, 1.0, 0.12], 0.022, { c: 0xcbb994 });
        }
      }
      if (gams) b.box('plain', 0.1, 0.07, 0.2, 0, 0.62, 0.33, { c: dark });
    }); head.position.set(0, BY + 0.1, BL * 0.86); body.add(head);
    const tail = P(b => { b.box('plain', 0.06, 0.15, 0.05, 0, -0.14, 0, { c: gams ? dark : pale }); });
    tail.position.set(0, BY + 0.14, -BL * 1.1); body.add(tail);
    root.scale.setScalar((gams ? 1.0 : 1.05) * (0.92 + r() * 0.14));
    return { root, body, legs, head, tail, t: r() * 10, flick: 0, dead: 0 };
  }
  function animateDeer(q, anim, dt) {
    q.t += dt;
    const t = q.t, k = Math.min(1, dt * 8);
    let amp = 0, f = 0, hx = 0.1, hy = 0, by = 0;
    if (anim === 'walk') { amp = 0.45; f = 6.5; hx = 0.25 + Math.sin(t * 6.5) * 0.04; }
    else if (anim === 'run') { amp = 0.95; f = 13; hx = 0.05; by = Math.abs(Math.sin(t * 13)) * 0.16; }   // Fluchtsprünge
    else if (anim === 'graze') { hx = 1.5 + Math.sin(t * 5) * 0.06; hy = Math.sin(t * 0.7) * 0.2; }
    else if (anim === 'dead') { hx = 0.9; }
    else { hx = -0.12; hy = Math.sin(t * 0.6) * 0.7; }                                                    // sichern: Kopf hoch, lauschen
    const s = Math.sin(t * f) * amp, run = anim === 'run';
    q.legs[0].rotation.x = lerp(q.legs[0].rotation.x, s, k); q.legs[3].rotation.x = lerp(q.legs[3].rotation.x, run ? -s : s, k);
    q.legs[1].rotation.x = lerp(q.legs[1].rotation.x, run ? s : -s, k); q.legs[2].rotation.x = lerp(q.legs[2].rotation.x, -s, k);
    q.head.rotation.x = lerp(q.head.rotation.x, hx, k * 0.5); q.head.rotation.y = lerp(q.head.rotation.y, hy, k * 0.5);
    q.tail.rotation.x = anim === 'run' ? -1.4 : 0.2 + Math.max(0, Math.sin(t * 3.1) - 0.8) * 3;
    q.body.position.y = by;
  }
  const gObj = new Map();
  function addGameObj(g) { const q = deer(g.kind, g.id); q.root.position.set(g.x, Terrain.h(g.x, g.z), g.z); q.root.rotation.y = g.hd; Gfx.scene.add(q.root); gObj.set(g.id, q); return q; }
  function clearGameObjs() { for (const q of gObj.values()) Gfx.scene.remove(q.root); gObj.clear(); }

  // ----------------------- Berufsausrüstung der Figuren --------------------
  function extras(h) {
    if (h.nx) return h.nx;
    const P = Models.partMesh, nx = {};
    const put = (name, parent, fn, x, y, z) => { const g = P(fn); g.position.set(x, y, z); g.visible = false; parent.add(g); nx[name] = g; };
    // Angel: Rute nach vorn, Schnur und Schwimmer (für den vorgestreckten Arm ausgerichtet)
    put('rod', h.armR, b => {
      b.add('wood', new THREE.CylinderGeometry(0.01, 0.024, 2.3, 5), { rx: PI / 2, z: 1.15, c: 0x8a6a45 });
      b.beam('plain', [0, 0, 2.3], [0, -2.1, 0.86], 0.012, { c: 0xe8e4d8 });
      b.ball('plain', 0.05, 0, -2.1, 0.86, { c: 0xd8452e, detail: 0 }); b.ball('plain', 0.035, 0, -2.06, 0.89, { c: 0xf1ece0, detail: 0 });
    }, 0, -0.56, 0);
    const rifle = (b, a, c) => {   // a = Kolbenende, c = Mündung
      const m = [lerp(a[0], c[0], 0.42), lerp(a[1], c[1], 0.42), lerp(a[2], c[2], 0.42)];
      b.beam('wood', a, m, 0.085, { c: 0x5a3a22, t2: 0.05 }); b.beam('wood', m, [lerp(a[0], c[0], 0.7), lerp(a[1], c[1], 0.7), lerp(a[2], c[2], 0.7)], 0.055, { c: 0x6b4528, t2: 0.045 });
      b.beam('metal', m, c, 0.032, { c: 0x34363a });
    };
    put('rifleBack', h.body, b => { rifle(b, [0.2, 0.62, -0.2], [-0.2, 1.92, -0.2]); b.beam('plain', [0.17, 0.72, 0.15], [-0.16, 1.36, 0.15], 0.04, { c: 0x3b2a1c, t2: 0.015 }); }, 0, 0, 0);
    put('rifleAim', h.body, b => rifle(b, [0.17, 1.3, 0.02], [0.14, 1.38, 1.35]), 0, 0, 0);
    // Traglasten: zwei Forellen an der Schnur, das Stück Wild über den Schultern
    put('fish', h.body, b => {
      for (const [x, s] of [[-0.07, 1], [0.08, 0.85]]) { b.ball('plain', 0.07 * s, x, -0.18 * s, 0, { sy: 2.5, sx: 0.7, c: 0x8f9c8c, detail: 1 }); b.ball('plain', 0.055 * s, x, -0.2 * s, 0.02, { sy: 2.2, sx: 0.5, c: 0xd8d2bd, detail: 0 }); b.box('plain', 0.02, 0.09, 0.12, x, -0.46 * s, 0, { c: 0x6f7b6c }); }
      b.box('plain', 0.2, 0.015, 0.015, 0, 0, 0, { c: 0x3a3026 });
    }, 0, 0.98, 0.42);
    put('meat', h.body, b => {
      b.ball('plain', 0.2, 0, 0, 0, { sx: 2.5, sy: 0.9, sz: 1.0, c: 0x9a6238, detail: 1 });
      for (const s of [-1, 1]) { b.box('plain', 0.06, 0.42, 0.06, s * 0.38, -0.44, 0.1, { c: 0x8a5632 }); b.box('plain', 0.06, 0.36, 0.06, s * 0.3, -0.38, 0.16, { c: 0x8a5632 }); }
      b.ball('plain', 0.09, -0.52, -0.12, 0.08, { sz: 1.4, c: 0xa86a3c, detail: 0 });
    }, 0, 1.58, -0.08);
    return (h.nx = nx);
  }
  function updateAgents(S, dt) {
    for (const a of S.agents) {
      const h = Gfx.agentObj(a.id); if (!h) continue;
      const jb = a.job && Sim.getB(a.job), type = jb ? jb.type : null, fisher = type === 'fischer', hunter = type === 'jagdhuette';
      if (!fisher && !hunter && !h.nx) continue;
      const nx = extras(h), fishing = a.anim === 'fish', aiming = a.anim === 'aim';
      nx.rod.visible = fishing; nx.rifleAim.visible = aiming; nx.rifleBack.visible = hunter && !aiming;
      nx.fish.visible = a.carry === 'forelle'; nx.meat.visible = a.carry === 'wildbret';
      if (a.asleep) continue;
      if (fishing) {
        const t = h.t, twitch = Math.max(0, Math.sin(t * 0.9) - 0.93) * 3;
        h.armR.rotation.x = -0.6 + Math.sin(t * 1.3) * 0.03 - twitch; h.armR.rotation.z = -0.04; h.armL.rotation.x = -0.45; h.armL.rotation.z = -0.3;
        h.body.rotation.x = 0.06; h.head.rotation.x = 0.18; h.head.rotation.y = 0;
        if (Math.random() < dt * 0.5) ripple(a.x + Math.sin(a.hd) * 3.1, a.z + Math.cos(a.hd) * 3.1, 2, 0.5);
      } else if (aiming) {
        h.armR.rotation.x = -1.1; h.armR.rotation.z = 0.12; h.armL.rotation.x = -1.5; h.armL.rotation.z = -0.5;
        h.body.rotation.x = 0.05; h.head.rotation.x = 0.06; h.head.rotation.y = -0.22; h.legL.rotation.x = 0.22; h.legR.rotation.x = -0.2;
      }
    }
  }

  // ------------------------- Wasser: Spritzer, Sprünge ---------------------
  const waterYAt = (x, z) => Terrain.streamNear(x, z).y(z) + 0.05;
  function ripple(x, z, n, power) {
    const y = waterYAt(x, z);
    for (let i = 0; i < n; i++) Gfx.emit(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3, { life: 0.45 + Math.random() * 0.35, vx: (Math.random() - 0.5) * 2.2 * power, vy: (1.2 + Math.random() * 2.2) * power, vz: (Math.random() - 0.5) * 2.2 * power, s0: 0.14, s1: 0.07, a: 0.95, r: 0.9, g: 0.96, b: 1, grav: 1 });
    Gfx.emit(x, y + 0.04, z, { life: 0.9, s0: 0.3, s1: 1.7 * power + 0.5, a: 0.4, r: 0.92, g: 0.97, b: 1 });   // Ring
  }
  const pending = [];
  let jumpT = 3;
  function fishJump(x, z) {
    const y = waterYAt(x, z), a = Math.random() * TAU, vx = Math.sin(a) * 1.1, vz = Math.cos(a) * 1.1;
    ripple(x, z, 4, 0.7);
    // der Fisch selbst: zwei silbrige Punkte hintereinander auf derselben Bahn
    for (const lag of [0, 0.07]) Gfx.emit(x - vx * lag, y - 3.4 * lag, z - vz * lag, { life: 0.74, vx, vy: 3.4, vz, s0: lag ? 0.2 : 0.3, s1: lag ? 0.16 : 0.24, a: 1.5, r: lag ? 0.5 : 0.82, g: lag ? 0.56 : 0.86, b: lag ? 0.5 : 0.84, grav: 1 });
    pending.push({ x: x + vx * 0.72, z: z + vz * 0.72, t: 0.7 });
    Sound.playAt('platsch', x, z, 75, 0.6);
  }
  function updateWater(S, dt) {
    for (let i = pending.length - 1; i >= 0; i--) { const p = pending[i]; p.t -= dt; if (p.t <= 0) { ripple(p.x, p.z, 5, 0.8); pending.splice(i, 1); } }
    jumpT -= dt * (S.weather.rain > 0.3 ? 2 : 1);
    if (jumpT > 0) return;
    jumpT = 2.5 + Math.random() * 5;
    if (GfxCore.env.night > 0.6 || S.weather.type === 'storm' || !S.fish) return;
    // nur dort, wo Fische stehen und die Kamera hinschaut
    const secs = Sim.nahrung.sections(), cam = Gfx.Cam;
    for (let tries = 0; tries < 4; tries++) {
      const i = Math.floor(Math.random() * secs.length), s = secs[i];
      if (!S.fish[i] || S.fish[i].n < 1 || dist2(s.x, s.z, cam.x, cam.z) > 50 + cam.dist) continue;
      const z = s.z + (Math.random() - 0.5) * N.sectionLen;
      fishJump(Terrain.streams[s.s || 0].x(z) + (Math.random() - 0.5) * 2.2, z); break;
    }
  }

  // ------------------------------ Szenen-Hooks -----------------------------
  Gfx.hooks.reset.push(S => { clearGameObjs(); pending.length = 0; for (const g of S.game || []) addGameObj(g); });
  Gfx.hooks.update.push((S, dt) => {
    if (!S.game) return;
    for (const g of S.game) {
      const q = gObj.get(g.id) || addGameObj(g);
      Gfx.place(q.root, g.x, g.z, g.hd, dt, g.state !== 'dead');
      const dead = g.state === 'dead';
      q.dead = lerp(q.dead, dead ? 1 : 0, Math.min(1, dt * 7));
      q.root.rotation.z = q.dead * 1.45; if (dead) { q.root.rotation.x = 0; q.root.position.y += 0.22 * q.dead; }
      animateDeer(q, g.anim, dt);
    }
    if (gObj.size !== S.game.length) for (const [id, q] of gObj) if (!S.game.some(g => g.id === id)) { Gfx.scene.remove(q.root); gObj.delete(id); }
    updateAgents(S, dt);
    updateWater(S, dt);
  });
  Gfx.hooks.pick.push((ray, test, sphereT, big) => { for (const g of Sim.S.game || []) test(sphereT(ray, g.x, Terrain.h(g.x, g.z) + 0.8, g.z, 1.0 * big) - 3, 'game', g); });

  Bus.on('nahrung:jump', (x, z) => fishJump(x, z));   // Auslöser für Missionen/Sichtprüfung: Bus.emit('nahrung:jump', x, z)
  Bus.on('nahrung:catch', a => { const x = a.x + Math.sin(a.hd) * 3.1, z = a.z + Math.cos(a.hd) * 3.1; ripple(x, z, 9, 1.1); Sound.playAt('platsch', x, z, 110); });
  Bus.on('nahrung:shot', (a, g, hit) => {
    const y = Terrain.h(a.x, a.z) + 1.7, sx = Math.sin(a.hd), sz = Math.cos(a.hd), mx = a.x + sx * 1.7, mz = a.z + sz * 1.7;
    Gfx.emit(mx, y, mz, { life: 0.14, s0: 1.3, s1: 0.4, a: 3, r: 3, g: 2.3, b: 1.1 });   // Mündungsfeuer
    for (let i = 0; i < 6; i++) Gfx.emit(mx, y, mz, { life: 1.4 + Math.random(), vx: sx * (1 + Math.random() * 2.5) + (Math.random() - 0.5) * 0.6, vy: 0.3 + Math.random() * 0.5, vz: sz * (1 + Math.random() * 2.5) + (Math.random() - 0.5) * 0.6, s0: 0.3, s1: 1.5, a: 0.4, r: 0.85, g: 0.85, b: 0.85, drag: 1.6, wind: 0.6 });
    if (hit) Gfx.dust(g.x, Terrain.h(g.x, g.z) + 0.3, g.z, 5, 1);
    Sound.playAt('schuss', a.x, a.z, 320);
  });

  // --------------------------------- Klänge --------------------------------
  Sound.FX.platsch = (k = 1, soft = 1) => {
    const { tone, noise, now } = Sound.kit, t = now(), v = k * soft;
    noise(t, 0.14, 'bandpass', 1500, 1.2, 0.3 * v, undefined, { to: 500 }); noise(t + 0.05, 0.32, 'highpass', 2600, 0.6, 0.1 * v, undefined, { a: 0.03 });
    tone('sine', 560, t, 0.004, 0.12, 0.11 * v, undefined, { to: 170 }); tone('sine', 900, t + 0.09, 0.004, 0.07, 0.05 * v, undefined, { to: 1500 });
  };
  Sound.FX.schuss = (k = 1) => {
    const { tone, noise, now } = Sound.kit, t = now();
    noise(t, 0.06, 'highpass', 1200, 0.5, 1.1 * k, undefined, { rev: true }); noise(t, 0.45, 'lowpass', 2200, 0.6, 0.9 * k, undefined, { to: 140, rev: true });
    tone('sine', 160, t, 0.002, 0.2, 0.7 * k, undefined, { to: 42 });
    noise(t + 0.5, 1.1, 'lowpass', 600, 0.6, 0.22 * k, undefined, { to: 110, a: 0.1, rev: true });   // Echo von den Felswänden
  };

  // -------------------------------- Symbole --------------------------------
  Icons.D.forelle = g => {
    g.save(); g.translate(32, 33); g.rotate(-0.22);
    g.fillStyle = '#5f7466'; g.beginPath(); g.moveTo(17, 0); g.lineTo(30, -11); g.lineTo(26, 0); g.lineTo(30, 11); g.closePath(); g.fill();                    // Schwanz
    g.beginPath(); g.moveTo(-6, -11); g.lineTo(4, -18); g.lineTo(9, -9); g.closePath(); g.fill(); g.beginPath(); g.moveTo(-4, 10); g.lineTo(2, 17); g.lineTo(7, 9); g.closePath(); g.fill();
    const gr = g.createLinearGradient(0, -13, 0, 13); gr.addColorStop(0, '#55705c'); gr.addColorStop(0.45, '#a9b79a'); gr.addColorStop(0.62, '#e9c9b4'); gr.addColorStop(1, '#f2ecd8');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-27, 1); g.quadraticCurveTo(-14, -15, 4, -12); g.quadraticCurveTo(15, -8, 21, 0); g.quadraticCurveTo(14, 9, 3, 12); g.quadraticCurveTo(-15, 14, -27, 1); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(30,45,35,.75)'; g.lineWidth = 1.6; g.stroke();
    g.fillStyle = '#a3352c'; for (const [x, y] of [[-8, -3], [0, 1], [8, -2], [-2, -7], [5, 4], [-12, 3]]) { g.beginPath(); g.arc(x, y, 1.5, 0, TAU); g.fill(); }
    g.fillStyle = '#2a3a30'; for (const [x, y] of [[-5, -8], [3, -5], [11, 2], [-9, 6], [-14, -4]]) { g.beginPath(); g.arc(x, y, 1.1, 0, TAU); g.fill(); }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-19, -1, 3, 0, TAU); g.fill(); g.fillStyle = '#16110d'; g.beginPath(); g.arc(-19.4, -1, 1.6, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(30,45,35,.6)'; g.lineWidth = 1.4; g.beginPath(); g.arc(-17, 1, 7, -0.9, 0.9); g.stroke();
    g.restore();
  };
  Icons.D.wildbret = g => {
    // Keule mit Knochen
    g.save(); g.translate(31, 33); g.rotate(-0.6);
    g.strokeStyle = '#e9e2cf'; g.lineWidth = 7; g.beginPath(); g.moveTo(8, 0); g.lineTo(28, 0); g.stroke();
    g.fillStyle = '#e9e2cf'; g.beginPath(); g.arc(29, -4, 4.5, 0, TAU); g.arc(29, 4, 4.5, 0, TAU); g.fill();
    g.strokeStyle = '#9a927c'; g.lineWidth = 1.2; g.beginPath(); g.arc(29, -4, 4.5, -2, 1.2); g.stroke(); g.beginPath(); g.arc(29, 4, 4.5, -1.2, 2); g.stroke();
    const gr = g.createRadialGradient(-10, -6, 3, -6, 0, 24); gr.addColorStop(0, '#c9603f'); gr.addColorStop(0.7, '#8e3524'); gr.addColorStop(1, '#5f2016');
    g.fillStyle = gr; g.beginPath(); g.moveTo(12, -5); g.quadraticCurveTo(0, -20, -14, -17); g.quadraticCurveTo(-28, -12, -26, 2); g.quadraticCurveTo(-24, 17, -9, 17); g.quadraticCurveTo(4, 16, 12, 5); g.closePath(); g.fill();
    g.strokeStyle = '#4a170f'; g.lineWidth = 2; g.stroke();
    g.strokeStyle = 'rgba(255,214,180,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-19, -7); g.quadraticCurveTo(-12, -13, -3, -10); g.stroke();
    g.strokeStyle = 'rgba(60,20,10,.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-16, 8); g.quadraticCurveTo(-8, 12, 2, 8); g.stroke();
    g.restore();
    g.fillStyle = '#3d7a2c'; g.beginPath(); g.ellipse(15, 50, 9, 4, -0.5, 0, TAU); g.fill(); g.beginPath(); g.ellipse(24, 54, 7, 3.2, 0.3, 0, TAU); g.fill();   // Kräuter
  };

  // ------------------------------- Oberfläche ------------------------------
  UI.ext.info.fischer = (b, S) => {
    const r = Sim.nahrung.reach(b);
    if (!r.sections) return `<div class="status bad">Kein Bach in Reichweite – hier gibt es nichts zu angeln.</div>`;
    return `<div class="row"><span>${UI.ic('forelle')} Forellen im Bach</span>${UI.bar(r.fish / r.max * 100, r.fish <= r.sections * N.fishKeep ? 'low' : '')}</div>
      <div class="row"><span>Bestand in Reichweite</span><b>${r.fish} / ${r.max}</b></div>
      ${Sim.nahrung.flood() ? '<div class="status bad">Hochwasser – bei Gewitter wird nicht geangelt.</div>' : ''}
      ${S.seasons ? `<div class="row"><span>${SEASONS[S.season].name}</span><b class="${Sim.nahrung.season().fish < 0.5 ? 'bad' : ''}">${Sim.nahrung.season().fishText}</b></div>` : ''}
      <div class="hint">Bei Regen und in der Dämmerung beißen die Forellen besser. In jedem Bachabschnitt bleibt ein Fisch stehen, damit sich der Bestand erholt – eine zweite Hütte am selben Bachstück bringt kaum mehr Fang. Im Herbst laichen die Forellen, im Winter bleibt nur das Eisloch.</div>`;
  };
  UI.ext.info.jagdhuette = (b, S) => {
    const n = Sim.nahrung.game().length;
    return `<div class="row"><span>${UI.ic('wildbret')} Wild auf der Alm</span>${UI.bar(n / N.gameMax * 100, n <= N.gameKeep ? 'low' : '')}</div>
      <div class="row"><span>Rehe und Gämsen</span><b>${n} / ${N.gameMax}</b></div>
      ${Sim.nahrung.wolfAlarm() ? '<div class="status bad">Wölfe auf der Alm – der Jäger stellt ihnen nach.</div>' : ''}
      ${S.seasons ? `<div class="row"><span>${SEASONS[S.season].name}</span><b class="${Sim.nahrung.season().hunt < 0.35 ? 'bad' : ''}">${Sim.nahrung.season().huntText}</b></div>` : ''}
      <div class="hint">Jedes erlegte Stück gibt ${N.meat} ${UI.ic('wildbret')}. Das Wild vermehrt sich langsam; die letzten ${N.gameKeep} Tiere schont der Jäger. Weite Wege zum Waldrand kosten Zeit. Gejagt wird vor allem im Herbst, im Frühling ist Schonzeit. Kommen Wölfe, geht der Jäger von selbst mit dem Gewehr gegen sie vor.</div>`;
  };
  const GAME_STATE = { graze: 'Äst am Waldrand', walk: 'Zieht umher', flee: 'Flüchtet!', dead: 'Erlegt' };
  UI.ext.sel.game = (sel, S) => {
    const g = sel.ref; if (!S.game || !S.game.includes(g)) return null;
    const hunted = g.hold && g.state !== 'dead';
    return `<h3>${g.kind === 'gams' ? 'Gämse' : 'Reh'}</h3><div class="sub">Wild · ${Sim.nahrung.game().length} von ${N.gameMax} auf der Alm</div>
      <div class="status">${hunted ? 'Der Jäger ist ihm auf der Spur' : Sim.isNight() && g.state === 'graze' ? 'Ruht im Unterholz' : GAME_STATE[g.state] || ''}</div>
      <div class="hint">Scheues Wild flieht, wenn ihm jemand zu nahe kommt. Eine Jagdhütte macht daraus ${UI.ic('wildbret')} Wildbret.</div>`;
  };
})();
