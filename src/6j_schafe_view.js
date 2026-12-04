// ---------------------------------------------------------------------------
// SCHAFE – DARSTELLUNG: Modelle für Schäferei (Hütte mit Pferch aus Hürden), Spinn- und Webstube (auch als Einbau) und
// Unterstand; die Herde als Instanzen (zwei Zeichenaufrufe für alle Schafe: im Vlies und geschoren), Hirtenhund,
// Bergführer mit Seil und Pickel, Symbole, Klänge, Infofenster (Herde, Wolle, Trieb planen), Trieb-Anzeige, Almanach-Seite.
// Die Logik dazu steht in 2h_schafe.js.
// ---------------------------------------------------------------------------
(() => {
  const sf = Sim.schafe, Z = BALANCE.schafe, ZT = Z.trieb, ZG = Z.guide, PEN = sf.PEN, ic = UI.ic;

  // -------------------------------- Gebäude --------------------------------
  // Hürde: zwei Pfosten mit drei Latten und einer Schräge (Flechtzaun-Feld)
  const hurdle = (b, hAt, x0, z0, x1, z1) => {
    const y0 = hAt(x0, z0), y1 = hAt(x1, z1);
    b.cyl('wood', 0.07, 0.08, 1.35, x0, y0 - 0.3, z0, { c: 0x6b5138, seg: 6 });
    for (const hh of [0.22, 0.5, 0.78]) b.beam('wood', [x0, y0 + hh, z0], [x1, y1 + hh, z1], 0.06, { c: hh > 0.6 ? 0x8a6c4c : 0x7a5f43, t2: 0.035 });
    b.beam('wood', [x0, y0 + 0.2, z0], [x1, y1 + 0.8, z1], 0.05, { c: 0x6f5540, t2: 0.03 });
  };
  Models.B.schaeferei = (b, hAt) => {
    // Schäferhütte links hinten: niedrig, Bruchsteinsockel, weit herabgezogenes Dach
    b.at(-3.3, 0, -1.4, 0, () => {
      b.base(4.2, 5.0, 0.45);
      const r = b.house({ w: 4.0, d: 4.8, h: 1.9, y: 0.45, pitch: 1.25, ov: 0.6, wc: 0x8a6240, rc: 0x5d544b, gc: 0x7a5536 });
      b.door(0.6, 0.45, 2.42, 0, { h: 1.6, w: 0.8, c: 0x5c3d24, cross: true });
      b.window(-1.0, 1.45, 2.42, 0, { w: 0.5, h: 0.5, shutter: 0x2f6b3f });
      b.window(2.02, 1.45, -0.6, Math.PI / 2, { w: 0.5, h: 0.5 });
      b.stones(5, 4, 4.4, r.roofAt, 31);
      b.box('stone', 0.6, 2.0, 0.6, -1.1, r.roofAt(-1.1) - 0.8, -1.2, { c: 0xa49e94 }); b.box('stone', 0.78, 0.14, 0.78, -1.1, r.roofAt(-1.1) + 1.2, -1.2, { c: 0x7d776f });
      b.ud.smoke.push(b.point(-1.1, r.roofAt(-1.1) + 1.5, -1.2).toArray().concat(0.8));
      // Bank mit Wollsäcken und Schurschere an der Wand
      b.box('wood', 1.5, 0.08, 0.4, -0.9, 0.9, 2.75, { c: 0x7d6044 }); for (const x of [-1.5, -0.3]) b.box('wood', 0.08, 0.45, 0.36, x, 0.45, 2.75, { c: 0x5a4330 });
      b.ball('plain', 0.3, -1.25, 1.2, 2.75, { sy: 0.85, c: 0xf2ecdc, detail: 1 }); b.ball('plain', 0.24, -0.7, 1.14, 2.78, { sy: 0.8, c: 0xe6dcc6, detail: 1 });
    });
    // Pferch: Hürden rundum, vorn das Gatter (offen)
    const x0 = PEN.x - PEN.hw - 0.3, x1 = PEN.x + PEN.hw + 0.3, z0 = PEN.z - PEN.hd - 0.3, z1 = PEN.z + PEN.hd + 0.3, gx0 = PEN.gx - 0.85, gx1 = PEN.gx + 0.85;
    const ring = [[x0, z1], [x0, (z0 + z1) / 2 + 1.1], [x0, (z0 + z1) / 2 - 1.1], [x0, z0], [(x0 + x1) / 2 - 0.9, z0], [(x0 + x1) / 2 + 0.9, z0], [x1, z0], [x1, (z0 + z1) / 2 - 1.1], [x1, (z0 + z1) / 2 + 1.1], [x1, z1]];
    for (let i = 0; i < ring.length - 1; i++) hurdle(b, hAt, ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]);
    hurdle(b, hAt, x1, z1, gx1, z1); hurdle(b, hAt, gx0, z1, x0, z1);
    b.cyl('wood', 0.07, 0.08, 1.35, x1, hAt(x1, z1) - 0.3, z1, { c: 0x6b5138, seg: 6 });
    b.at(gx1, hAt(gx1, z1), z1, -1.9, () => { for (const hh of [0.22, 0.5, 0.78]) b.box('wood', 1.6, 0.06, 0.035, -0.8, hh, 0, { c: 0x8a6c4c }); b.beam('wood', [-0.05, 0.22, 0], [-1.55, 0.78, 0], 0.05, { c: 0x7a5f43, t2: 0.03 }); });
    // Heuraufe, Tränke, Salzstein, Stroh
    const ry = hAt(x1 - 0.7, PEN.z - 1.5);
    b.at(x1 - 0.75, ry, PEN.z - 1.5, Math.PI / 2, () => {
      for (const s of [-1, 1]) { b.beam('wood', [s * 0.9, 0, -0.25], [s * 0.9, 0.95, 0.25], 0.07, { c: 0x5a4330 }); b.beam('wood', [s * 0.9, 0, 0.25], [s * 0.9, 0.95, -0.25], 0.07, { c: 0x5a4330 }); }
      b.box('wood', 1.9, 0.06, 0.06, 0, 0.5, 0, { c: 0x6b5138 }); b.ball('plain', 0.5, 0, 0.78, 0, { sx: 1.7, sy: 0.5, sz: 0.55, c: 0xcdb056, detail: 1 });
    });
    const ty = hAt(x0 + 0.8, PEN.z + 1.8);
    b.box('wood', 1.3, 0.3, 0.45, x0 + 0.8, ty, PEN.z + 1.8, { c: 0x5a4330, ry: Math.PI / 2 }); b.box('plain', 1.14, 0.03, 0.3, x0 + 0.8, ty + 0.27, PEN.z + 1.8, { c: 0x4d7f94, ry: Math.PI / 2 });
    b.box('plain', 0.26, 0.2, 0.22, PEN.x - 0.4, hAt(PEN.x - 0.4, z0 + 0.8), z0 + 0.8, { c: 0xe9e2d6, ry: 0.4 });
    for (const [sx, sz, r] of [[-1.2, 1.9, 0.7], [1.3, -2.2, 0.8], [0.6, 0.9, 0.6]]) b.ball('plain', r, PEN.x + sx, hAt(PEN.x + sx, PEN.z + sz) + 0.02, PEN.z + sz, { sy: 0.1, c: 0xbfa45a, detail: 1 });   // Stroh
  };
  Models.B.webstube = b => {
    b.at(-0.6, 0, -0.7, 0, () => {
      b.base(5.4, 4.1, 0.5);
      const r = b.house({ w: 5.2, d: 3.9, h: 2.4, y: 0.5, pitch: 1.5, ov: 0.75, wall: 'plaster', wc: 0xefe7d6, rc: 0x5d544b, gmat: 'wood', gc: 0x7a5536 });
      b.box('wood', 5.24, 0.2, 3.94, 0, 2.3, 0, { c: 0x5a3e28 });
      b.door(-1.5, 0.5, 1.95, 0, { h: 1.8, w: 0.9, c: 0x5c3d24 });
      b.window(0.9, 1.7, 1.95, 0, { w: 0.9, h: 0.8, shutter: 0x2f5d6b, flowers: 0xe8e2d2 });
      b.window(2.6, 1.7, 0, Math.PI / 2, { shutter: 0x2f5d6b }); b.window(-2.6, 1.7, 0.2, -Math.PI / 2, { shutter: 0x2f5d6b });
      b.window(0, 3.45, 1.97, 0, { w: 0.6, h: 0.6 });
      b.chimney(1.6, r.roofAt(1.6) - 0.6, -0.8, 1.5, { rate: 0.7 });
      b.stones(4, 5, 3.6, r.roofAt, 23);
    });
    // Vordach mit Webstuhl und Spinnrad
    b.at(1.7, 0.15, 2.0, 0, () => {
      b.box('stone', 3.4, 0.2, 2.0, 0, -0.15, 0, { c: 0x8f8a80 });
      for (const x of [-1.5, 1.5]) b.box('wood', 0.14, 2.3, 0.14, x, 0, 0.8, { c: 0x5a4330 });
      b.add('roof', new THREE.BoxGeometry(3.6, 0.12, 2.3), { y: 2.35, z: 0.1, rx: 0.2, c: 0x64584e });
      loom(b, 0.5, 0.05, 0.05);
      wheel(b, -1.0, 0.05, 0.3);
    });
    b.at(-2.7, 0.1, 2.2, 0.3, () => { for (let i = 0; i < 3; i++) b.cyl('plain', 0.2, 0.2, 0.62, (i - 1) * 0.42, 0, 0, { rz: Math.PI / 2, y: 0.22 + (i === 1 ? 0.34 : 0), x: i === 1 ? 0 : (i - 1) * 0.21, c: [0x5a6652, 0x6b6558, 0x4f5747][i], seg: 10 }); });   // Lodenballen
  };
  // Webstuhl: Rahmen, Kettbaum, halbfertiges Tuch
  function loom(b, x, y, z) {
    b.at(x, y, z, 0, () => {
      for (const sx of [-0.7, 0.7]) { b.box('wood', 0.09, 1.5, 0.09, sx, 0, -0.45, { c: 0x6b4c30 }); b.box('wood', 0.09, 0.95, 0.09, sx, 0, 0.5, { c: 0x6b4c30 }); b.beam('wood', [sx, 0.9, 0.5], [sx, 1.45, -0.45], 0.07, { c: 0x7d6044 }); b.box('wood', 0.07, 0.07, 1.0, sx, 0.2, 0.02, { c: 0x5a4330 }); }
      b.cyl('wood', 0.09, 0.09, 1.5, 0, 0, 0, { rz: Math.PI / 2, y: 1.45, z: -0.45, c: 0x8a6c4c, seg: 8 }); b.cyl('plain', 0.12, 0.12, 1.3, 0, 0, 0, { rz: Math.PI / 2, y: 0.9, z: 0.5, c: 0x5a6652, seg: 8 });
      b.add('plain', new THREE.BoxGeometry(1.25, 0.02, 1.1), { y: 1.18, z: 0.02, rx: -0.52, c: 0xe9e2d2 });
      b.add('plain', new THREE.BoxGeometry(1.25, 0.025, 0.4), { y: 0.98, z: 0.36, rx: -0.52, c: 0x5a6652 });
      b.box('wood', 1.3, 0.06, 0.1, 0, 1.12, 0.1, { c: 0x4a3524 });
      b.box('wood', 1.0, 0.07, 0.3, 0, 0.5, 0.95, { c: 0x7d6044 }); for (const sx of [-0.4, 0.4]) b.box('wood', 0.07, 0.5, 0.07, sx, 0, 0.95, { c: 0x5a4330 });
    });
  }
  function wheel(b, x, y, z) {
    b.at(x, y, z, 0.5, () => {
      b.box('wood', 0.2, 0.08, 0.9, 0, 0.42, 0, { c: 0x6b4c30, rx: 0.12 }); for (const [lx, lz] of [[-0.12, -0.4], [0.12, -0.4], [0, 0.42]]) b.box('wood', 0.05, 0.45, 0.05, lx, 0, lz, { c: 0x5a4330 });
      b.add('wood', new THREE.TorusGeometry(0.36, 0.03, 5, 14), { x: 0, y: 0.92, z: -0.25, ry: Math.PI / 2, c: 0x7d6044 });
      for (let i = 0; i < 4; i++) b.box('wood', 0.02, 0.7, 0.03, 0, 0.57, -0.25, { rx: i * Math.PI / 4, y: 0.92, c: 0x8a6c4c });
      b.box('wood', 0.05, 0.6, 0.05, 0, 0.45, 0.3, { c: 0x5a4330 }); b.ball('plain', 0.11, 0, 1.1, 0.3, { c: 0xf2ecdc, detail: 0 });
    });
  }
  Models.ANNEX.webstube = b => {
    for (const x of [-1.25, 1.25]) b.box('wood', 0.14, 2.4, 0.14, x, -0.4, 1.12, { c: 0x5a4330 });
    b.add('roof', new THREE.BoxGeometry(3.0, 0.14, 1.65), { y: 2.2, z: 0.6, rx: 0.26, c: 0x64584e });
    b.box('stone', 2.7, 0.3, 1.3, 0, -0.2, 0.65, { c: 0x8f8a80 });
    b.at(0.45, 0.1, 0.55, 0, () => { b.at(0, 0, 0, 0, () => loom(b, 0, 0, 0)); });
    wheel(b, -0.95, 0.1, 0.75);
    b.cyl('plain', 0.17, 0.17, 0.5, -0.95, 0.1, 0.2, { rz: Math.PI / 2, y: 0.28, c: 0x5a6652, seg: 9 });
  };
  Models.B.unterstand = (b, hAt) => {
    // offenes Schutzdach: Bruchsteinmauer im Rücken, Pultdach auf zwei Stützen, Bank
    b.box('stone', 4.4, 3.2, 0.5, 0, -1.4, -1.4, { c: 0x8f8a80 });
    for (const x of [-2.0, 2.0]) b.box('stone', 0.5, 2.6, 1.3, x, -1.4, -0.75, { c: 0x99948a });
    for (const x of [-1.9, 1.9]) b.box('wood', 0.16, 3.6, 0.16, x, -1.3, 1.3, { c: 0x5a4330 });
    b.box('wood', 4.2, 0.14, 0.16, 0, 2.2, 1.3, { c: 0x4a3524 });
    b.add('roof', new THREE.BoxGeometry(4.9, 0.14, 3.6), { y: 2.2, z: 0, rx: 0.17, c: 0x5d544b });
    for (const [x, z] of [[-1.4, -0.6], [0.3, 0.4], [1.5, -0.9], [-0.4, -1.1]]) b.ball('stone', 0.24, x, 2.36 - z * 0.17, z, { sy: 0.55, c: 0x9a958c, detail: 0 });
    b.box('wood', 3.0, 0.08, 0.4, 0, hAt(0, -0.9) + 0.45, -0.9, { c: 0x7d6044 }); for (const x of [-1.3, 1.3]) b.box('wood', 0.08, 0.45, 0.36, x, hAt(x, -0.9), -0.9, { c: 0x5a4330 });
    b.ball('plain', 0.5, 1.1, hAt(1.1, 0.3) + 0.05, 0.3, { sy: 0.35, c: 0xcdb056, detail: 1 });
    b.cyl('wood', 0.04, 0.04, 2.4, -2.3, hAt(-2.3, 1.5) - 0.3, 1.5, { c: 0x6b4c30, seg: 6 }); b.box('plain', 0.5, 0.3, 0.02, -2.02, hAt(-2.3, 1.5) + 1.75, 1.5, { c: 0xc0392b });   // Wegzeichen
  };
  Models.LOOKS.fuehrer = () => ({ shirt: 0xa8402f, vest: 0x3d3329, pants: 0x4a4038, hair: 0x2b2019, sock: 0xa8402f, hat: 0x3f4a35, beard: 0x3a2a1f });

  // --------------------------------- Schafe --------------------------------
  // Zwei InstancedMesh für die ganze Herde (im Vlies / geschoren): sehr wenige Dreiecke, je ein Zeichenaufruf.
  const FLEECE = [0xf4efe2, 0xe9e1cf, 0xd8d0c0, 0x8a7a68].map(c => new THREE.Color(c)), BARE = [0xe6d6c8, 0xdccdbd, 0xd0c4b6, 0x9a8878].map(c => new THREE.Color(c));
  let wool = null, bare = null, cap = 0, geoW = null, geoB = null;
  const dummy = new THREE.Object3D(); dummy.rotation.order = 'YXZ';
  function sheepGeo(shorn) {
    const b = new Models.MB(), face = 0x3a3028;
    if (shorn) b.ball('plain', 0.26, 0, 0.5, -0.02, { sx: 0.85, sy: 0.85, sz: 1.45, c: 0xffffff, detail: 1 });
    else {
      b.ball('plain', 0.36, 0, 0.55, -0.03, { sx: 0.92, sy: 0.88, sz: 1.3, c: 0xffffff, detail: 1 });
      b.ball('plain', 0.2, 0, 0.72, 0.24, { c: 0xffffff, detail: 0 }); b.ball('plain', 0.17, 0, 0.6, -0.48, { c: 0xffffff, detail: 0 });
    }
    b.ball('plain', 0.13, 0, 0.7, 0.5, { sx: 0.85, sy: 0.9, sz: 1.35, c: face, detail: 0 });
    for (const s of [-1, 1]) { b.box('plain', 0.12, 0.03, 0.06, s * 0.14, 0.74, 0.42, { c: face, rz: -s * 0.4 }); b.box('plain', 0.06, 0.3, 0.06, s * 0.13, 0, 0.26, { c: face }); b.box('plain', 0.06, 0.3, 0.06, s * 0.13, 0, -0.3, { c: face }); }
    return b.build().children[0].geometry;
  }
  function makeFlock(n) {
    for (const m of [wool, bare]) if (m) { Gfx.scene.remove(m); m.dispose(); }
    if (!geoW) { geoW = sheepGeo(false); geoB = sheepGeo(true); Gfx.share(geoW); Gfx.share(geoB); } cap = n;
    const mk = geo => { const m = new THREE.InstancedMesh(geo, Models.M.plain, n); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; for (let i = 0; i < n; i++) m.setColorAt(i, FLEECE[0]); Gfx.scene.add(m); return m; };
    wool = mk(geoW); bare = mk(geoB);
  }
  function updateSheep(S, dt) {
    const T = GfxCore.U.uTime.value, list = S.sheep;
    if (list.length > cap) makeFlock(Math.max(96, list.length * 2));
    let nw = 0, nb = 0;
    for (let i = 0; i < list.length; i++) {
      const s = list[i], ph = (s.id * 0.37) % 1;
      let y = Terrain.h(s.x, s.z), pitch = 0;
      if (s.mv) { const q = T * (s.mv > 1 ? 15 : 8) + s.id; y += Math.abs(Math.sin(q)) * (s.mv > 1 ? 0.09 : 0.03); pitch = Math.sin(q * 2) * 0.05; }
      else if (!s.in && !s.hold) { const p = (T * 0.11 + ph) % 1; if (p < 0.6) pitch = 0.3 + Math.sin(T * 5 + s.id) * 0.04; }   // grast
      dummy.position.set(s.x, y, s.z); dummy.rotation.set(pitch, s.hd, 0); dummy.scale.setScalar(s.lamb > 0 ? 0.72 : 1.22); dummy.updateMatrix();
      if (s.w < 0.3 && !(s.lamb > 0)) { bare.setMatrixAt(nb, dummy.matrix); bare.setColorAt(nb, BARE[s.hue % 4]); nb++; }
      else { wool.setMatrixAt(nw, dummy.matrix); wool.setColorAt(nw, FLEECE[s.hue % 4]); nw++; }
    }
    for (const [m, n] of [[wool, nw], [bare, nb]]) if (m.count || n) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }

  // ---------------------------------- Hund ---------------------------------
  const dogObj = new Map();
  function makeDog(d) {
    const root = new THREE.Group(); root.rotation.order = 'YXZ';
    const body = Models.partMesh(b => {
      b.ball('plain', 0.2, 0, 0.5, 0, { sx: 0.85, sy: 0.85, sz: 1.9, c: 0x1d1a18, detail: 1 });
      b.ball('plain', 0.17, 0, 0.47, 0.22, { sx: 0.9, sy: 0.9, sz: 1.0, c: 0xf1ebe0, detail: 0 });          // weiße Brust
      b.ball('plain', 0.14, 0, 0.7, 0.42, { sx: 0.9, sy: 0.9, sz: 1.1, c: 0x1d1a18, detail: 0 });
      b.box('plain', 0.1, 0.09, 0.2, 0, 0.62, 0.58, { c: 0xf1ebe0 }); b.box('plain', 0.05, 0.04, 0.04, 0, 0.7, 0.68, { c: 0x16110d });
      for (const s of [-1, 1]) { b.box('plain', 0.06, 0.12, 0.04, s * 0.09, 0.8, 0.38, { c: 0x1d1a18, rz: s * 0.3 }); b.box('plain', 0.07, 0.34, 0.07, s * 0.1, 0, 0.26, { c: 0xf1ebe0 }); b.box('plain', 0.07, 0.34, 0.07, s * 0.1, 0, -0.26, { c: 0x1d1a18 }); }
    });
    const tail = Models.partMesh(b => { b.box('plain', 0.06, 0.06, 0.34, 0, 0, -0.17, { c: 0x1d1a18 }); b.box('plain', 0.07, 0.07, 0.1, 0, 0, -0.38, { c: 0xf1ebe0 }); });
    tail.position.set(0, 0.56, -0.36); root.add(body); root.add(tail); root.scale.setScalar(1.25); Gfx.scene.add(root);
    const o = { root, body, tail, ry: d.hd }; dogObj.set(d.id, o); return o;
  }
  function updateDogs(S, dt) {
    const T = GfxCore.U.uTime.value;
    for (const d of S.dogs) {
      const o = dogObj.get(d.id) || makeDog(d), r = o.root.rotation;
      o.ry = angLerp(o.ry, d.hd, Math.min(1, dt * 10));
      let y = Terrain.h(d.x, d.z), pitch = 0, low = 0;
      if (d.anim === 'run') { y += Math.abs(Math.sin(T * 16 + d.id)) * 0.12; pitch = Math.sin(T * 16 + d.id) * 0.1; }
      else if (d.anim === 'walk') y += Math.abs(Math.sin(T * 9 + d.id)) * 0.03;
      else if (d.anim === 'bite') pitch = 0.25 + Math.sin(T * 22) * 0.12;
      else if (d.anim === 'sit') pitch = -0.5;
      else if (d.anim === 'lie') low = 0.2;
      o.root.position.set(d.x, y - low, d.z); r.y = o.ry; r.x = lerp(r.x, pitch, Math.min(1, dt * 8));
      o.tail.rotation.y = d.anim === 'lie' ? 0 : Math.sin(T * (d.anim === 'idle' || d.anim === 'sit' ? 9 : 5) + d.id) * 0.5; o.tail.rotation.x = d.anim === 'run' ? 0.1 : -0.5;
    }
    if (dogObj.size > S.dogs.length) for (const [id, o] of dogObj) if (!S.dogs.some(d => d.id === id)) { Gfx.drop(o.root); dogObj.delete(id); }
  }

  // Bergführer: Seil über der Schulter, Pickel in der Hand
  function guideProps(S) {
    const a = sf.guide(); if (!a) return;
    const h = Gfx.agentObj(a.id); if (!h || h.look !== 'fuehrer' || h.root.userData.sf) return;
    h.root.userData.sf = true;
    const rope = Models.partMesh(b => { for (let i = 0; i < 3; i++) b.add('plain', new THREE.TorusGeometry(0.2 + i * 0.012, 0.022, 5, 12), { x: (i - 1) * 0.03, y: 0, z: 0, c: 0xd9c79a }); });
    rope.position.set(-0.1, 1.08, 0.02); rope.rotation.set(0.25, 0, 0.9); rope.scale.set(1, 1.35, 1); h.body.add(rope);
    const axe = Models.partMesh(b => { b.box('wood', 0.035, 0.035, 0.85, 0, -0.02, 0.2, { c: 0x7d6044 }); b.box('metal', 0.3, 0.035, 0.05, 0.03, -0.02, 0.62, { c: 0x9a9da2 }); b.box('metal', 0.03, 0.03, 0.1, 0, -0.02, -0.26, { c: 0x9a9da2 }); });
    axe.position.set(0, -0.56, 0); h.armR.add(axe);
  }

  // Seilschaft: ein rotes Bergseil vom Bergführer zum ersten Gast und von Gast zu Gast (Stücke werden wiederverwendet). Es hängt leicht
  // durch (im Shader, die Geometrie bleibt geteilt) und wird mit der Kameraentfernung breiter – wie die Grashalme –, damit man die
  // Seilschaft auch aus Spielentfernung auf Schnee wie auf Fels als solche erkennt.
  const ropes = [], ROPE_UP = new THREE.Vector3(0, 1, 0), ropeV = new THREE.Vector3(), ROPE_W = { value: 1 };
  let ropeGeo = null, ropeMat = null;
  function ropeSeg(i, x0, z0, x1, z1) {
    let m = ropes[i];
    if (!m) {
      ropeGeo = ropeGeo || Gfx.share(new THREE.CylinderGeometry(0.04, 0.04, 1, 5, 6));
      if (!ropeMat) {
        ropeMat = new THREE.MeshLambertMaterial({ color: 0xa02a1a });
        ropeMat.onBeforeCompile = sh => {
          sh.uniforms.uRopeW = ROPE_W;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uRopeW;')
            .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x*uRopeW, position.y, position.z*uRopeW);')
            .replace('#include <project_vertex>', `vec4 wpR = modelMatrix*vec4(transformed, 1.);
              wpR.y -= min(0.11*length(modelMatrix[1].xyz), 0.5)*(1. - 4.*position.y*position.y);
              vec4 mvPosition = viewMatrix*wpR; gl_Position = projectionMatrix*mvPosition;`);
        };
        ropeMat.customProgramCacheKey = () => 'alm-seil';
      }
      m = ropes[i] = new THREE.Mesh(ropeGeo, ropeMat); Gfx.scene.add(m);
    }
    const y0 = Terrain.h(x0, z0) + 0.92, y1 = Terrain.h(x1, z1) + 0.92, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.hypot(dx, dy, dz);
    m.visible = len > 0.25 && len < 9; if (!m.visible) return;
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.scale.set(1, len, 1);
    m.quaternion.setFromUnitVectors(ROPE_UP, ropeV.set(dx / len, dy / len, dz / len));
  }
  function updateRope(S) {
    const t = S.schafe.tour, a = t && (t.st === 'oben' || t.s === 2) && S.schafe.guide ? Sim.getA(S.schafe.guide) : null; let n = 0;
    if (a && S.guests) {
      let px = a.x, pz = a.z, slot = 0;
      for (;;) {   // der Reihe nach: Platz 1, 2, … am Seil
        let nx = null; for (const g of S.guests) if (g.gf === t.id && g.seil && g.kl && g.kl.slot > slot && (!nx || g.kl.slot < nx.kl.slot)) nx = g;
        if (!nx) break;
        ropeSeg(n++, px, pz, nx.x, nx.z); px = nx.x; pz = nx.z; slot = nx.kl.slot;
      }
    }
    for (let i = n; i < ropes.length; i++) ropes[i].visible = false;
    ROPE_W.value = clamp(Gfx.Cam.dist / 26, 1, 3);
  }

  Gfx.hooks.reset.push(() => {
    for (const m of ropes) Gfx.drop(m); ropes.length = 0;
    if (!wool) makeFlock(96);
    wool.count = 0; bare.count = 0;
    for (const o of dogObj.values()) Gfx.drop(o.root); dogObj.clear();
  });
  let slow = 0;
  Gfx.hooks.update.push((S, dt) => {
    if (!wool || !S.sheep) return;
    if (S.schafe.tour || ropes.length) updateRope(S);
    if (S.sheep.length || wool.count || bare.count) updateSheep(S, dt);
    if (S.dogs.length || dogObj.size) updateDogs(S, dt);
    slow -= dt; if (slow <= 0) { slow = 0.4; if (S.schafe.guide) guideProps(S); updateHud(S); }
  });
  Gfx.hooks.pick.push((ray, test, sphereT, big) => {
    const S = Sim.S; if (!S.sheep) return;
    for (const s of S.sheep) { const b = s.f && Sim.getB(s.f); if (b) test(sphereT(ray, s.x, Terrain.h(s.x, s.z) + 0.6, s.z, 0.75 * big) - 3, 'building', b); }
    for (const d of S.dogs) test(sphereT(ray, d.x, Terrain.h(d.x, d.z) + 0.6, d.z, 0.9 * big) - 3.2, 'dog', d);
  });
  const tuft = (x, z, n) => { const y = Terrain.h(x, z) + 0.7; for (let i = 0; i < n; i++) Gfx.emit(x, y, z, { life: 1.4 + Math.random(), vx: (Math.random() - 0.5) * 2, vy: 0.6 + Math.random() * 1.4, vz: (Math.random() - 0.5) * 2, s0: 0.26, s1: 0.16, a: 0.95, r: 0.96, g: 0.94, b: 0.88, drag: 1.8, wind: 0.5 }); };
  Bus.on('shorn', s => { tuft(s.x, s.z, 7); });
  Bus.on('sheep:lost', (s, why) => { if (why === 'wolf') { tuft(s.x, s.z, 12); Sound.playAt('maeh', s.x, s.z, 170, 1); } });

  // --------------------------------- Klänge --------------------------------
  // Blöken: tiefer, meckernd zitternder Ton; als Angstruf (b) höher und kürzer
  Sound.FX.maeh = (k = 1, alarm) => {
    const { tone, now, sfx } = Sound.kit, t = now(), f = (alarm ? 420 : 300) + Math.random() * 70, n = alarm ? 5 : 8;
    for (let i = 0; i < n; i++) { const tt = t + i * 0.055; tone('sawtooth', f * (i % 2 ? 1.0 : 0.94), tt, 0.008, 0.06, 0.07 * k, sfx, { to: f * 0.9 }); tone('triangle', f * 2, tt, 0.008, 0.05, 0.03 * k, sfx); }
  };
  Sound.FX.wuff = (k = 1) => {
    const { tone, now, sfx } = Sound.kit, t = now(), n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) { const tt = t + i * 0.2; tone('sawtooth', 260, tt, 0.004, 0.09, 0.14 * k, sfx, { to: 150, glide: 0.07 }); tone('square', 520, tt, 0.004, 0.05, 0.04 * k, sfx, { to: 300, glide: 0.05 }); }
  };
  Sound.FX.pfiff = (k = 1) => { const { tone, now, sfx } = Sound.kit, t = now(); tone('sine', 1500, t, 0.02, 0.22, 0.1 * k, sfx, { to: 2500, glide: 0.18 }); tone('sine', 2500, t + 0.26, 0.02, 0.3, 0.1 * k, sfx, { to: 1700, glide: 0.25, rev: true }); };
  Sound.FX.schere = (k = 1) => { const { tone, now, sfx } = Sound.kit, t = now(); for (let i = 0; i < 2; i++) tone('square', 2400 - i * 500, t + i * 0.16, 0.002, 0.03, 0.05 * k, sfx, { to: 1200 }); };
  Sound.FX.webstuhl = (k = 1) => { const { tone, now, sfx } = Sound.kit, t = now(); tone('square', 150, t, 0.003, 0.05, 0.09 * k, sfx, { to: 90 }); tone('triangle', 620, t + 0.22, 0.003, 0.04, 0.05 * k, sfx, { to: 380 }); tone('square', 130, t + 0.5, 0.003, 0.05, 0.08 * k, sfx, { to: 80 }); };
  Bus.on('sheep:bleat', s => Sound.playAt('maeh', s.x, s.z, 90));
  Bus.on('sheep:stray', s => Sound.playAt('maeh', s.x, s.z, 110, 1));
  Bus.on('dog:alarm', d => Sound.playAt('wuff', d.x, d.z, 260));
  Bus.on('dog:bark', d => Sound.playAt('wuff', d.x, d.z, 140));
  Bus.on('dog:bite', d => { if (Math.random() < 0.4) Sound.playAt('wuff', d.x, d.z, 160); });
  Bus.on('shepherd:whistle', a => Sound.playAt('pfiff', a.x, a.z, 150));
  Bus.on('trieb:start', T => { Sound.playAt('pfiff', T.x, T.z, 300); Sound.playAt('maeh', T.x, T.z, 300); });

  // -------------------------------- Symbole --------------------------------
  Object.assign(Icons.D, {
    wolle(g) {
      const gr = g.createRadialGradient(26, 26, 4, 32, 34, 26); gr.addColorStop(0, '#fffdf4'); gr.addColorStop(0.7, '#e9e0c8'); gr.addColorStop(1, '#a89878');
      g.fillStyle = gr; g.beginPath(); g.arc(32, 34, 22, 0, TAU); g.fill(); g.strokeStyle = '#6b5a45'; g.lineWidth = 2; g.stroke();
      g.strokeStyle = 'rgba(120,100,70,.75)'; g.lineWidth = 1.6;
      for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(32, 34, 21, 5 + i * 3.6, 0.5, 0, TAU); g.stroke(); }
      for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(32, 34, 6 + i * 5, 21, -0.6, 0, TAU); g.stroke(); }
      g.strokeStyle = '#e9e0c8'; g.lineWidth = 3; g.beginPath(); g.moveTo(48, 48); g.quadraticCurveTo(58, 54, 52, 61); g.stroke();
    },
    loden(g) {
      const fold = (y, c1, c2) => { const gr = g.createLinearGradient(0, y, 0, y + 14); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.beginPath(); g.roundRect(8, y, 48, 14, 5); g.fill(); g.strokeStyle = '#1f2a1c'; g.lineWidth = 2; g.stroke(); };
      fold(40, '#5f6f58', '#3d4a39'); fold(27, '#6f7f66', '#4a5945'); fold(14, '#7d8d72', '#55654e');
      g.strokeStyle = 'rgba(20,30,18,.45)'; g.lineWidth = 1; for (let x = 14; x < 54; x += 5) { g.beginPath(); g.moveTo(x, 16); g.lineTo(x - 2, 26); g.stroke(); }
      g.fillStyle = '#c9a23a'; g.beginPath(); g.arc(46, 21, 3, 0, TAU); g.fill();
    },
    schaf(g) {
      g.fillStyle = '#3a3028'; for (const x of [22, 30, 38, 45]) g.fillRect(x, 42, 4, 14);
      g.fillStyle = '#f4efe2'; g.strokeStyle = '#6b5a45'; g.lineWidth = 2;
      g.beginPath(); for (const [x, y, r] of [[20, 32, 10], [30, 26, 11], [42, 27, 11], [48, 36, 9], [36, 40, 11], [24, 40, 9]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } g.fill(); g.stroke();
      g.fillStyle = '#f4efe2'; g.beginPath(); g.ellipse(34, 33, 16, 10, 0, 0, TAU); g.fill();
      g.fillStyle = '#3a3028'; g.beginPath(); g.ellipse(13, 28, 7, 9, 0.5, 0, TAU); g.fill(); g.beginPath(); g.ellipse(19, 21, 5, 2.5, -0.5, 0, TAU); g.fill();
      g.fillStyle = '#f4efe2'; g.beginPath(); g.arc(11, 26, 1.5, 0, TAU); g.fill();
    },
    hund(g) {
      g.fillStyle = '#1d1a18'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(34, 36, 18, 10, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(16, 24, 9, 8, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(10, 18); g.lineTo(13, 8); g.lineTo(18, 17); g.closePath(); g.fill(); g.beginPath(); g.moveTo(17, 17); g.lineTo(22, 9); g.lineTo(24, 19); g.closePath(); g.fill();
      for (const x of [22, 28, 42, 48]) g.fillRect(x, 42, 4, 14);
      g.lineWidth = 5; g.strokeStyle = '#1d1a18'; g.beginPath(); g.moveTo(50, 32); g.quadraticCurveTo(60, 26, 57, 16); g.stroke();
      g.fillStyle = '#f1ebe0'; g.beginPath(); g.ellipse(21, 37, 6, 8, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(9, 27, 4.5, 3.5, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(57, 16, 3, 0, TAU); g.fill(); g.fillRect(22, 52, 4, 4); g.fillRect(28, 52, 4, 4);
      g.fillStyle = '#16110d'; g.beginPath(); g.arc(5.5, 26.5, 1.8, 0, TAU); g.fill(); g.fillStyle = '#e9b42a'; g.beginPath(); g.arc(14, 22, 1.5, 0, TAU); g.fill();
    },
  });

  // ------------------------------- Infofenster -----------------------------
  const MODE = { graze: 'Weidet frei auf den Bergwiesen', out: 'Zieht hinaus auf die Weide', home: 'Wird in den Pferch getrieben', pen: 'Steht im Pferch' };
  const WHY = { nacht: 'über Nacht', wetter: 'wegen des Wetters', winter: 'der Winter ist da', gefahr: 'Gefahr!', befehl: 'auf deinen Befehl', trieb: 'die Hirten sind mit dem Trieb fort' };
  const PHASE = { sammeln: 'Die Hirten sammeln die Herde', hin: 'Unterwegs', ziel: 'Am Ziel', rueck: 'Auf dem Heimweg', warten: 'Wartet das Wetter ab' };
  const OPT = [['pass', 'verkauf', 'Über den Pass: verkaufen'], ['pass', 'weide', 'Auf die Sommerweide jenseits des Passes'], ['pass', 'holen', 'Herde vom Pass herunterholen'],
    ['tal', 'verkauf', 'Ins Tal: am Markt verkaufen'], ['tal', 'winter', 'Ins Winterquartier im Tal'], ['tal', 'holen', 'Herde aus dem Tal heraufholen']];
  const std = sec => String(Math.round(sec / BALANCE.dayLength * 24 * 10) / 10).replace('.', ',') + ' Std.';
  const hasPass = () => !!(Terrain.route && (Terrain.route('pass') || []).length >= 2);
  function triebHTML(b, S) {
    const s = sf.trieb.status();
    if (s) {
      if (s.von !== b.id) return `<div class="status">Der Trieb einer anderen Schäferei ist unterwegs.</div>`;
      let h = `<div class="row"><span><b>Trieb ${s.ziel === 'pass' ? 'über den Pass' : 'ins Tal'}</b></span><b>${PHASE[s.phase]}</b></div>${UI.bar(Math.round(s.frac * 100))}
        <div class="row sm"><span>${ic('schaf')} ${s.n} bei der Herde${s.lost ? ` · <span class="bad">${s.lost} verloren</span>` : ''}</span><b>noch etwa ${std(s.eta)}</b></div>
        <div class="row sm"><span>${s.crew} ${s.crew === 1 ? 'Hirte' : 'Hirten'}${s.fuehrer ? ' · Bergführer' : ''}${s.hund ? ' · Hund' : ''}</span><b>${s.secured ? 'gesichert' : 'ungesichert'}</b></div>`;
      if (s.decision) h += `<div class="status bad">Das Wetter schlägt um – was tun? (${Math.ceil(s.decision.t)} s)</div><button class="btn gold wide" data-act="sfDec_warten">${s.decision.shelter ? 'Im Unterstand abwarten' : 'Im Freien abwarten'}</button><button class="btn wide" data-act="sfDec_umkehr">Umkehren</button><button class="btn danger wide" data-act="sfDec_weiter">Weiterziehen</button>`;
      else if (s.phase === 'sammeln' || s.phase === 'hin' || s.phase === 'warten') h += `<button class="btn wide" data-act="sfAbort" ${s.abbruch ? 'disabled' : ''}>Trieb abbrechen und umkehren</button>`;
      return h;
    }
    let h = `<div class="row"><span><b>Trieb planen</b></span><div class="seg" title="Freie Bewohner als Helfer">${[0, 1, 2].map(n => `<button class="${(b.th || 0) === n ? 'on' : ''}" data-act="sfH${n}">${n} Helfer</button>`).join('')}</div></div>`;
    const pass = hasPass(), away = sf.away(); let warn = null;
    for (const [ziel, zweck, label] of OPT) {
      if (ziel === 'pass' && !pass) continue;
      if (zweck === 'holen' && !away.some(o => o.wo === ziel)) continue;
      const p = sf.trieb.plan({ von: b.id, ziel, zweck, helfer: b.th || 0 });
      if (!p.ok && (zweck === 'weide' || zweck === 'winter')) continue;   // nur zur rechten Jahreszeit anbieten
      if (p.ok && !warn) warn = p;
      h += `<button class="btn ${p.ok && zweck === 'verkauf' ? 'gold ' : ''}wide" data-act="sfT_${ziel}_${zweck}" ${p.ok ? '' : 'disabled'} title="${esc(p.why || '')}">${label}${p.ok ? ` <small>(${p.n} ${ic('schaf')}${p.erloes ? ` ≈ ${ic('taler')} ${p.erloes}` : ''} · ${std(p.dauer)} · Gefahr ${p.risiko})</small>` : ''}</button>`;
      if (!p.ok && zweck === 'verkauf') h += `<div class="status bad">${esc(p.why)}</div>`;
    }
    if (warn) h += `<div class="row sm"><span>Es ziehen mit: ${warn.crew.map(esc).join(', ')}${warn.hund ? ' und ' + esc(warn.hund) : ''}</span></div>` + warn.warn.map(w => `<div class="status note">${w}</div>`).join('');
    const l = sf.trieb.last();
    if (l) h += `<div class="row sm"><span>Letzter Trieb (Tag ${l.day})</span><b>${l.abbruch ? 'abgebrochen' : l.taler ? l.taler + ' Taler' : 'gelungen'}${l.lost ? ` · ${l.lost} verloren` : ''}</b></div>`;
    return h;
  }
  UI.ext.info.schaeferei = (b, S) => {
    const f = sf.flock(b.id); if (!f) return '';
    const d = sf.dog(b.id), block = sf.buyBlock(b.id, 1), trader = S.trader && S.trader.state === 'waiting';
    let h = `<div class="row"><span>${ic('schaf')} Schafe</span><b>${f.n} / ${f.cap}${f.lambs ? ` <small>(${f.lambs} ${f.lambs === 1 ? 'Lamm' : 'Lämmer'})</small>` : ''}</b></div>`;
    if (f.away) h += `<div class="row sm"><span>${sf.away().filter(o => o.f === b.id).map(o => o.wo === 'pass' ? 'Auf der Sommerweide jenseits des Passes' : 'Im Winterquartier im Tal').join(', ')}</span><b>${f.away}</b></div>`;
    if (f.n) h += `<div class="status${f.why === 'gefahr' ? ' bad' : ''}">${MODE[f.mode]}${f.mode !== 'graze' && f.mode !== 'out' && WHY[f.why] ? ' – ' + WHY[f.why] : ''}${f.strays ? ` · <span class="bad">${f.strays} ${f.strays === 1 ? 'hat' : 'haben'} sich verlaufen</span>` : ''}</div>`;
    if (f.n) h += `<div class="row"><span>${ic('wolle')} Schurreif</span><b>${f.ready} <small>${sf.shearSeason() ? '(Schurzeit)' : '(Schur im Frühsommer und Herbst)'}</small></b></div>`;
    const tr = sf.trieb.status(), mine = tr && tr.von === b.id;
    if (mine) h += triebHTML(b, S);
    if (f.n && !f.shepherd && !mine) h += `<div class="status bad">Ohne Schäfer treibt niemand die Herde heim und niemand schert.</div>`;
    h += `<div class="row"><div class="seg"><button data-act="sfBuy1" ${block ? 'disabled' : ''}>Schaf kaufen (${ic('taler')} ${Z.price})</button><button data-act="sfBuy5" ${sf.buyBlock(b.id, 5) ? 'disabled' : ''}>5 kaufen</button></div></div>`;
    if (block) h += `<div class="status bad">${block}</div>`;
    if (trader && f.adults) h += `<button class="btn wide" data-act="sfSell">Ein Schaf dem Händler verkaufen (${ic('taler')} ${Z.sell})</button>`;
    if (f.n) h += `<button class="btn wide" data-act="sfKeep">${b.keep ? 'Herde wieder ausweiden lassen' : 'Herde im Pferch halten'}</button>`;
    if (d) h += `<div class="row"><span>${ic('hund')} <a data-act="sfDogSel">${esc(d.name)}</a></span>${UI.bar(Math.round(d.hp * 100), d.hp < Z.dog.low ? 'low' : '')}</div><div class="row sm"><span>${esc(d.status || '')}</span></div>`;
    else { const db = sf.dogBlock(b.id); h += `<button class="btn wide" data-act="sfDog" ${db ? 'disabled' : ''} title="${esc(db)}">Hirtenhund kaufen (${ic('taler')} ${Z.dog.price})</button>`; }
    if (!mine) h += triebHTML(b, S);
    return h + `<div class="hint">Schafe brauchen keine Weide: Sie grasen frei im Umkreis, auch im Steilen. Im Winter stehen sie im Pferch und fressen Heu (${String(Z.hayPerDay).replace('.', ',')} je Tier und Tag). Ein Hirtenhund hält die Herde beisammen und schlägt bei Wölfen an.</div>`;
  };
  UI.ext.act.sfBuy1 = sel => { if (sf.buy(sel.ref.id, 1)) { Sound.play('maeh', 0.7); UI.toast('Ein Schaf ist unterwegs – es steigt vom Tal herauf.'); } else Sound.play('error'); };
  UI.ext.act.sfBuy5 = sel => { const n = sf.buy(sel.ref.id, 5); if (n) { Sound.play('maeh', 0.8); UI.toast(`${n} Schafe sind unterwegs – sie steigen vom Tal herauf.`); } else Sound.play('error'); };
  UI.ext.act.sfSell = sel => { Sound.play(sf.sell(sel.ref.id, 1) ? 'coin' : 'error'); };
  UI.ext.act.sfKeep = sel => { sf.keep(sel.ref.id, !sel.ref.keep); Sound.play('pfiff', 0.6); };
  UI.ext.act.sfDog = sel => { Sound.play(sf.buyDog(sel.ref.id) ? 'wuff' : 'error', 0.8); };
  UI.ext.act.sfDogSel = sel => { const d = sf.dog(sel.ref.id); if (d) UI.select({ kind: 'dog', ref: d }); };
  UI.ext.act.sfAbort = () => { Sound.play(sf.trieb.abort() ? 'pfiff' : 'error', 0.7); };
  for (const n of [0, 1, 2]) UI.ext.act['sfH' + n] = sel => { sel.ref.th = n; };
  for (const k of ['warten', 'umkehr', 'weiter']) UI.ext.act['sfDec_' + k] = () => { Sound.play(sf.trieb.decide(k) ? 'click' : 'error'); };
  for (const [ziel, zweck] of OPT) UI.ext.act[`sfT_${ziel}_${zweck}`] = sel => { Sound.play(sf.trieb.start({ von: sel.ref.id, ziel, zweck, helfer: sel.ref.th || 0 }) ? 'pfiff' : 'error', 0.8); };

  UI.ext.sel.dog = (sel, S) => {
    const d = sel.ref; if (!S.dogs.includes(d)) return null;
    const b = Sim.getB(d.f);
    return `<h3>${esc(d.name)}</h3><div class="sub">Hirtenhund${b ? ` · <a data-act="sfDogHome">Schäferei</a>` : ''}</div><div class="status${d.st === 'rest' || d.st === 'fight' ? ' bad' : ''}">${esc(d.status || '')}</div>
      <div class="row"><span>Gesundheit</span>${UI.bar(Math.round(d.hp * 100), d.hp < Z.dog.low ? 'low' : '')}</div>
      <div class="row"><span>Befehl</span><div class="seg"><button class="${d.mode === 'herde' ? 'on' : ''}" data-act="sfDogHerde">Bei der Herde bleiben</button><button class="${d.mode === 'hof' ? 'on' : ''}" data-act="sfDogHof">Zum Hof</button></div></div>
      <div class="hint">Bei der Herde hält er die Schafe beisammen, holt Streuner zurück, schlägt bei Wölfen und Dieben früh an und stellt sich ihnen. Verletzt zieht er sich zurück und erholt sich. Beim Trieb läuft er mit.</div>`;
  };
  UI.ext.act.sfDogHerde = sel => { sf.dogMode(sel.ref.id, 'herde'); Sound.play('wuff', 0.6); };
  UI.ext.act.sfDogHof = sel => { sf.dogMode(sel.ref.id, 'hof'); Sound.play('wuff', 0.6); };
  UI.ext.act.sfDogHome = sel => { const b = Sim.getB(sel.ref.f); if (b) UI.select({ kind: 'building', ref: b }); };

  UI.ext.info.webstube = (b, S) => {
    const j = sf.janker(), W = Z.weave;
    return `<div class="row"><span>${ic('wolle')} Wolle</span><b>${Math.floor(S.res.wolle)}</b></div><div class="row"><span>${ic('loden')} Loden</span><b>${Math.floor(S.res.loden)}</b></div>
      <div class="row"><span>Lodenjanker</span><div class="seg"><button class="${j.on ? 'on' : ''}" data-act="sfJanker">${j.on ? 'werden ausgegeben' : 'aus'}</button></div></div>
      <div class="row sm"><span>Bewohner mit Janker</span><b>${j.n} / ${j.pop}</b></div>
      <div class="hint">Aus ${W.wolle} Bündeln Wolle wird ein Ballen Loden. Jeder Bewohner bekommt einmalig ein Stück für einen Janker: Das spart im Winter Brennholz (bis zu ${Math.round(Z.janker.heat * 100)} %), und im Wettersturz friert niemand. Schalte die Ausgabe ab, wenn du den Loden lieber verkaufst.</div>`;
  };
  UI.ext.act.sfJanker = () => { sf.setJanker(!sf.janker().on); };
  UI.ext.info.unterstand = () => `<div class="hint">Steht der Unterstand höchstens ${ZT.shelter} m vom Trieb entfernt, wenn das Wetter umschlägt, warten Hirten und Herde hier ohne Verluste ab. Am besten auf halbem Weg am Steig bauen.</div>`;

  // Bewohnerfenster: Bergführer bestellen / ablösen, Lodenjanker
  const guideUseful = S => S.buildings.some(b => (b.type === 'schaeferei' || b.type === 'wirtshaus') && b.prog >= 1) || hasPass();
  UI.ext.agent.push((a, S) => {
    let h = a.loden ? `<div class="row sm"><span>${ic('loden')} Trägt einen Lodenjanker</span></div>` : '';
    const g = sf.guide();
    if (g === a) h += `<div class="row"><span><b>Bergführer</b></span></div><div class="hint">Führt Wanderer gegen ${ZG.fee} Taler je Kopf auf den Berg, geht beim Trieb voran und holt Verstiegene.</div><button class="btn wide" data-act="sfGuideOff">Wieder als Knecht arbeiten</button>`;
    else if (!a.arriving && guideUseful(S) && !sf.guideBlock(a.id)) h += `<button class="btn wide" data-act="sfGuideOn" title="Führt Wanderer und den Schaftrieb, holt Verstiegene">${g ? 'Als Bergführer ablösen: ' + esc(g.name) : 'Zum Bergführer machen'}</button>`;
    return h;
  });
  UI.ext.act.sfGuideOn = sel => { Sound.play(sf.setGuide(sel.ref.id) ? 'place' : 'error'); };
  UI.ext.act.sfGuideOff = () => { Sound.play(sf.setGuide(null) ? 'click' : 'error'); };

  // Trieb-Anzeige in der linken Spalte: Fortschritt auf einen Blick, Klick springt zur Schäferei
  let hud = null, hudHTML = '';
  function updateHud(S) {
    const s = S.mode === 'menu' ? null : sf.trieb.status();
    if (!hud) {
      const host = document.getElementById('hud'); if (!host || !s) return;
      const st = document.createElement('style');
      st.textContent = '#trieb-hud{position:absolute;left:8px;bottom:210px;padding:6px 10px;cursor:pointer;font-size:13px;display:flex;gap:8px;align-items:center;min-height:36px}#trieb-hud img{width:22px;height:22px}#trieb-hud.alarm{box-shadow:0 0 0 2px #ffab8f inset}';
      document.head.appendChild(st);
      hud = document.createElement('div'); hud.id = 'trieb-hud'; hud.className = 'wood panel hidden'; host.appendChild(hud); UI.dock(hud, 'dock-left');
      hud.addEventListener('click', () => { const t = sf.trieb.status(), b = t && Sim.getB(t.von); if (b) UI.select({ kind: 'building', ref: b }); });
    }
    const html = s ? `${ic('schaf')}<span><b>Trieb</b> · ${PHASE[s.phase]} · ${Math.round(s.frac * 100)} %${s.lost ? ` · <span class="bad">−${s.lost}</span>` : ''}${s.decision ? ' · <b class="bad">Entscheidung!</b>' : ''}</span>` : '';
    if (html === hudHTML) return; hudHTML = html;
    hud.classList.toggle('hidden', !s); hud.classList.toggle('alarm', !!(s && s.decision)); hud.innerHTML = html;
  }
  Bus.on('trieb:decide', T => { const b = Sim.getB(T.f); if (b && !UI.modal) UI.select({ kind: 'building', ref: b }); Sound.play('error'); });

  // -------------------------------- Almanach -------------------------------
  UI.ext.almanach.push({ id: 'schafe', title: 'Schafe, Wolle und der Trieb', html: () => {
    const F = typeof Almanach !== 'undefined' ? Almanach.fmt : null, sek = s => (F ? F.sek(s) : s + ' s'), pct = v => Math.round(v * 100) + ' %', num = v => String(Math.round(v * 100) / 100).replace('.', ',');
    const tab = (k, z) => (F ? F.tabelle(k, z) : z.map(r => r.join(' · ')).join('<br>'));
    return `<h3>Schafe, Wolle und der Trieb</h3>
      <p>Die <b>Schäferei</b> ist Hütte und Pferch in einem und fasst ${Z.cap} Schafe. Anders als Kühe brauchen Schafe keine eingezäunte Weide: Die Herde zieht frei über die Bergwiesen im Umkreis von ${Z.range} m, auch durch steiles, karges Gelände. Abends, bei Unwetter und bei Gefahr treibt der Schäfer sie in den Pferch – dort ist sie vor Wölfen sicher. Ein Schaf kostet ${Z.price} Taler; der Händler zahlt ${Z.sell}.</p>
      <h4>Schur und Loden</h4>
      <p>Das Vlies wächst in ${sek(Z.woolTime)} nach. Geschoren wird im <b>Frühsommer</b> und im <b>Herbst</b> (in Missionen ohne Jahreslauf jederzeit); jede Schur bringt ${Z.woolPerShear} Bündel Wolle. In der <b>Spinn- und Webstube</b> – als eigenes Gebäude oder als Einbau in Almhaus und Almhütte – werden aus ${Z.weave.wolle} Bündeln in ${sek(Z.weave.time)} ein Ballen Loden.</p>
      ${tab(['Ware', 'Händler zahlt'], [['Wolle', BALANCE.prices.wolle + ' T'], ['Loden', BALANCE.prices.loden + ' T'], ['Schaf (beim Händler)', Z.sell + ' T'], ['Schaf (Markt im Tal)', ZT.talPrice + ' T'], ['Schaf (jenseits des Passes)', ZT.passPrice + ' T']])}
      <p><b>Lodenjanker:</b> Jeder Bewohner bekommt einmalig ein Stück Loden. Tragen alle einen Janker, braucht die Alm im Winter ${pct(Z.janker.heat)} weniger Brennholz, die Leute frieren bei leerem Holzlager nur halb so sehr, und im Wettersturz am Berg kommt niemand zu Schaden. Die Ausgabe lässt sich in der Webstube abschalten.</p>
      <h4>Lämmer und Winter</h4>
      <p>Im Frühjahr kommen Lämmer zur Welt – etwa ${num(Z.lambShare * 10)} auf zehn Mutterschafe, soweit im Pferch Platz ist; nach ${sek(Z.lambGrow)} sind sie ausgewachsen. Im Winter steht die Herde im Pferch und frisst Heu aus dem Stadel: ${num(Z.hayPerDay)} je Schaf und Tag (eine Kuh braucht ${BALANCE.jahr ? num(BALANCE.jahr.hayPerCowDay) : '3'}). Ohne Heu verhungern nach und nach Tiere.</p>
      <h4>Der Hirtenhund</h4>
      <p>Zu jeder Schäferei gehört höchstens ein Hund (${Z.dog.price} Taler). Er hält die Herde enger beisammen, holt Streuner zurück, bevor sie verloren gehen, treibt schneller ein und schlägt an, sobald er Wölfe oder Diebe auf ${Z.dog.sense} m wittert – die Herde drängt dann von selbst zum Pferch. Wölfen und Dieben stellt er sich; wird er dabei verletzt, zieht er sich zurück und erholt sich. Mit „Zum Hof“ wacht er an der Schäferei. Auch die Kühe sind mit ihm abends schneller im Stall.</p>
      <h4>Der Bergführer</h4>
      <p>Einen Bewohner machst du in seinem Fenster zum Bergführer (Seil und Pickel). Er führt Wanderer, die zum Gipfel wollen: Er geht ihnen voraus zum Einstieg, seilt dort bis zu ${ZG.max} Gäste an und steigt als Seilschaft mit ihnen auf und wieder ab – die ganze Tour ist zu sehen, auch jenseits der Spielfläche. Jeder zahlt ${ZG.fee} Taler extra, kommt sicher zurück und hebt den Ruf der Alm. Im Hochgebirge versteigt sich ohne Führer gelegentlich ein Wanderer und sitzt dann abseits des Steigs fest – der Führer steigt auf und bringt ihn am Seil herunter, sonst leidet der Ruf. Beim Trieb geht der Führer voran und nimmt die Hirten auf dem Eis ans Seil.</p>
      <h4>Der Schaftrieb</h4>
      <p>An der Schäferei planst du den Trieb: <b>über den Pass</b> (wo ein markierter Steig hinaufführt) oder über den Saumpfad <b>ins Tal</b>. Schäfer, Hund, Bergführer und bis zu zwei freie Helfer ziehen mit der Herde los; das dauert Stunden. Am Ziel wird verkauft – jenseits des Jochs für ${ZT.passPrice}, am Markt im Tal für ${ZT.talPrice} Taler je Schaf –, oder die Herde bleibt drüben auf der <b>Sommerweide</b> (zurück kommt sie mit Lämmern und vollem Vlies) bzw. im <b>Winterquartier</b> im Tal (${ZT.winterFee} Taler je Tier, dafür kein Heu). Geholt wird sie mit einem zweiten Trieb.</p>
      <p>Unterwegs drohen Gletscherspalten, Steinschlag, Wölfe und das Wetter. Mit Führer oder Hund am Steig gilt der Trupp als gesichert (Spalten sind dann kaum eine Gefahr), mit Hund verläuft sich nur ein Viertel so oft ein Tier, und beide machen den Trieb schneller (Hund ×${num(ZT.dog)}, Führer ×${num(ZT.guide)}). Schlägt das Wetter um, entscheidest du: <b>umkehren</b>, <b>abwarten</b> – ohne Verluste, wenn ein <b>Unterstand</b> in ${ZT.shelter} m Nähe steht – oder <b>weiterziehen</b> und Tiere im Schneetreiben verlieren.</p>`;
  } });
})();
