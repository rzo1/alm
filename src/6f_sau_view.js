// ---------------------------------------------------------------------------
// SAU – DARSTELLUNG: Modelle für Saustall (Koben, Auslauf, Suhle) und Räucherkammer (frei stehend und als Einbau),
// Schweine (eine gemeinsame Geometrie, ein Zeichenaufruf für alle – die Größe folgt dem Gewicht), Speckseiten am Haken,
// Symbole, Klänge, Infofenster und die Almanach-Seite „Schweine und Speck". Die Logik steht in 2e_sau.js.
//
//   SauView.pig(farbe)      einzelnes Schwein als Gruppe ({ root }) – für Kadaver (66_kadaver_view.js)
//   SauView.scaleOf(kg)     Größe eines Schweins nach Gewicht
// ---------------------------------------------------------------------------
const SauView = (() => {
  const P = BALANCE.sau, DEF = BUILDINGS.saustall, SM = BUILDINGS.raeucherkammer, SP = Sim.sau.SPOTS;

  // -------------------------------- Gebäude --------------------------------
  // Saustall: niedriger Koben hinten, davor der eingezäunte Auslauf mit Trog und Suhle (der Auslauf folgt dem Gelände)
  Models.B.saustall = (b, hAt) => {
    b.at(0, 0, -2.2, 0, () => {
      b.base(8.9, 3.5, 0.3);
      b.box('stone', 8.7, 0.7, 3.3, 0, 0.3, 0, { c: 0xa29c92 });
      const r = b.house({ w: 8.7, d: 3.3, h: 1.0, y: 1.0, pitch: 1.15, ov: 0.6, wc: 0x6b4a30, rc: 0x5f554b, gc: 0x6b4a30 });
      for (let i = 0; i < 3; i++) b.box('plain', 8.74, 0.05, 3.34, 0, 1.18 + i * 0.3, 0, { c: 0x1d1610 });
      // zwei Schlupftüren zum Auslauf, eine halb offen
      for (const x of [SP.DOOR[0], 1.6]) { b.box('wood', 1.1, 1.25, 0.1, x, 0.3, 1.66, { c: 0x2c2018 }); b.box('plain', 0.9, 1.05, 0.06, x, 0.3, 1.7, { c: 0x130e0a }); }
      b.box('wood', 0.9, 1.05, 0.06, SP.DOOR[0] + 0.75, 0.3, 2.0, { c: 0x7a5536, ry: 1.2 });
      b.box('wood', 0.9, 0.5, 0.06, 1.6, 0.3, 1.74, { c: 0x7a5536 });
      b.window(-0.4, 1.35, 1.67, 0, { w: 0.6, h: 0.45, frame: 0x4a3524 }); b.window(3.4, 1.35, 1.67, 0, { w: 0.6, h: 0.45, frame: 0x4a3524 });
      b.window(4.36, 1.3, 0, Math.PI / 2, { w: 0.6, h: 0.45, frame: 0x4a3524 }); b.window(-4.36, 1.3, 0, -Math.PI / 2, { w: 0.6, h: 0.45, frame: 0x4a3524 });
      b.cyl('stone', 0.2, 0.24, 0.8, 3.2, r.roofAt(3.2) - 0.25, -0.5, { c: 0x8a857c, seg: 8 });   // Dunstabzug
      b.stones(6, 8, 3, r.roofAt, 31);
      b.beam('wood', [-4.2, 0.3, 1.9], [-4.05, 1.9, 1.7], 0.05, { c: 0x7d6044 });   // Mistgabel
    });
    // Zaun um den Auslauf, vorn in der Mitte das offene Gatter
    const X0 = -4.7, X1 = 4.7, Z0 = -0.4, Z1 = 3.85;
    const run = pts => {
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], y = hAt(p[0], p[1]);
        b.cyl('wood', 0.07, 0.08, 1.35, p[0], y - 0.3, p[1], { c: 0x5f4630, seg: 6 });
        const q = pts[i + 1]; if (!q) continue;
        const y2 = hAt(q[0], q[1]);
        for (const hh of [0.22, 0.52, 0.86]) b.beam('wood', [p[0], y + hh, p[1]], [q[0], y2 + hh, q[1]], 0.07, { c: hh > 0.6 ? 0x8a6c4c : 0x74583c, t2: 0.035 });
      }
    };
    run([[-0.85, Z1], [-2.8, Z1], [X0, Z1], [X0, 1.7], [X0, Z0]]);
    run([[0.85, Z1], [2.8, Z1], [X1, Z1], [X1, 1.7], [X1, Z0]]);
    b.at(0.85, hAt(0.85, Z1), Z1, 2.0, () => { for (const hh of [0.22, 0.52, 0.86]) b.box('wood', 1.6, 0.07, 0.035, 0.8, hh, 0, { c: 0x8a6c4c }); b.beam('wood', [0.05, 0.22, 0], [1.55, 0.86, 0], 0.06, { c: 0x74583c, t2: 0.03 }); });
    // Trog mit Molke
    const ty = hAt(SP.TROUGH[0], SP.TROUGH[1]);
    b.at(SP.TROUGH[0], ty, SP.TROUGH[1] + 0.35, 0, () => {
      b.box('wood', 2.2, 0.34, 0.6, 0, 0.02, 0, { c: 0x5a4330 }); b.box('plain', 2.0, 0.04, 0.42, 0, 0.3, 0, { c: 0xe6e2c8 });
      for (const x of [-0.95, 0.95]) b.box('wood', 0.14, 0.3, 0.72, x, -0.2, 0, { c: 0x4a3524 });
    });
    // Suhle: dunkler Schlamm mit Pfütze
    const my = hAt(SP.MUD[0], SP.MUD[1]);
    b.cyl('plain', 1.5, 1.6, 0.1, SP.MUD[0], my - 0.045, SP.MUD[1], { c: 0x4a3626, seg: 14, sz: 0.78 });
    b.cyl('plain', 0.95, 1.0, 0.1, SP.MUD[0] + 0.1, my - 0.03, SP.MUD[1], { c: 0x3a2a1e, seg: 12, sz: 0.7 });
    b.cyl('plain', 0.5, 0.5, 0.1, SP.MUD[0] + 0.2, my - 0.022, SP.MUD[1] + 0.05, { c: 0x5d5a52, seg: 10, sz: 0.6 });
    // Stroh, Misthaufen, Eimer
    b.ball('plain', 0.55, -1.0, hAt(-1.0, 0.5) + 0.01, 0.5, { sy: 0.16, c: 0xa8935a, detail: 1 });
    b.ball('plain', 0.75, 4.0, hAt(4.0, 0.3) + 0.05, 0.3, { sy: 0.5, sx: 0.8, c: 0x4a3a22, detail: 1 });
    b.cyl('metal', 0.17, 0.14, 0.3, -4.2, hAt(-4.2, 3.3), 3.3, { c: 0x8a8d92, seg: 9 });
  };
  // Räucherkammer: gemauerter Sockel, hölzerner Aufbau mit Lüftungsschlitzen, steiles Dach mit Rauchabzug am First; daneben das
  // Trockengestell unterm Vordach – dort hängen die Speckseiten (b.ud.speck = Hakenplätze, die Engine hängt sie je nach Fortschritt ein)
  function speckRack(b, x, z, n, len) {
    b.ud.speck = b.ud.speck || [];
    for (const zz of [z - len / 2, z + len / 2]) b.box('wood', 0.12, 2.25, 0.12, x, -0.3, zz, { c: 0x4a3524 });
    b.box('wood', 0.1, 0.1, len + 0.3, x, 1.95, z, { c: 0x5a4330 });
    for (const dx of [-0.2, 0.2]) b.box('wood', 0.05, 0.05, len, x + dx, 1.82, z, { c: 0x3b2a1c });
    const per = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) { const row = i % 2, k = Math.floor(i / 2); b.ud.speck.push(b.point(x + (row ? 0.2 : -0.2), 1.8, z - len / 2 + (k + 0.5) * len / per).toArray()); }
  }
  Models.B.raeucherkammer = b => {
    b.at(-0.75, 0, -0.3, 0, () => {
      b.base(3.3, 3.5, 0.4);
      b.box('stone', 3.1, 2.1, 3.3, 0, 0.4, 0, { c: 0x9a948a });
      const r = b.house({ w: 3.1, d: 3.3, h: 1.3, y: 2.5, pitch: 1.7, ov: 0.45, wc: 0x4f3a28, rc: 0x4d453e, gc: 0x4f3a28 });
      for (let i = 0; i < 3; i++) b.box('plain', 3.14, 0.06, 3.34, 0, 2.75 + i * 0.32, 0, { c: 0x120d09 });   // Lüftungsschlitze
      b.door(0, 0.4, 1.66, 0, { w: 0.95, h: 1.75, c: 0x3f2c1c });
      for (const y of [0.85, 1.75]) b.box('metal', 0.95, 0.07, 0.03, 0, y, 1.78, { c: 0x26262a });
      b.box('stone', 0.5, 0.36, 0.1, -1.0, 0.45, 1.66, { c: 0x6f6a62 }); b.box('fire', 0.34, 0.2, 0.05, -1.0, 0.5, 1.7);   // Feuerloch
      // Rauchabzug: offener Firstreiter, darunter rußige Sparren
      b.box('plain', 0.6, 0.35, 1.5, 0, r.ridge - 0.05, 0, { c: 0x17110c });
      b.add('roof', new THREE.BoxGeometry(1.0, 0.1, 1.9), { y: r.ridge + 0.42, c: 0x443c35 });
      for (const z of [-0.8, 0.8]) b.box('wood', 0.1, 0.5, 0.1, 0, r.ridge, z, { c: 0x2c2018 });
      b.ud.smoke.push(b.point(0, r.ridge + 0.3, 0.4).toArray().concat(1.6), b.point(0, r.ridge + 0.3, -0.4).toArray().concat(1.2));
      b.ud.vent = b.point(0, r.ridge + 0.4, 0).toArray();
      b.box('plain', 3.16, 0.5, 0.06, 0, 2.3, 1.64, { c: 0x2a211a });   // Rußfahne über der Tür
      b.stones(3, 2.8, 3, r.roofAt, 9);
    });
    // Vordach mit Trockengestell an der Seite, davor der Buchenholzstoß
    b.add('roof', new THREE.BoxGeometry(1.7, 0.12, 3.2), { x: 1.55, y: 2.45, z: -0.2, rz: -0.22, c: 0x4d453e });
    for (const z of [-1.6, 1.2]) b.box('wood', 0.12, 2.6, 0.12, 2.25, -0.3, z, { c: 0x4a3524 });
    speckRack(b, 1.5, -0.2, SM.smoke, 2.3);
    b.woodpile(1.4, 0, 1.95, 0, 5, 0.6);
    b.box('wood', 0.5, 0.45, 0.5, -1.9, 0, 1.9, { c: 0x5a4330 }); b.box('metal', 0.04, 0.3, 0.26, -1.9, 0.45, 1.9, { c: 0x8a8d92, rz: 0.4 });   // Hackstock mit Beil
  };
  // Einbau „Selchkammer": gemauerter Rauchkasten an der Hauswand mit eigenem Kamin, daneben vier Speckseiten unterm Wetterbrett
  Models.ANNEX.raeucherkammer = b => {
    b.box('stone', 1.35, 5.0, 1.05, -0.65, -2.6, 0.53, { c: 0x9a948a });
    b.box('wood', 0.8, 1.5, 0.08, -0.65, 0.1, 1.08, { c: 0x2c2018 }); b.box('wood', 0.68, 1.4, 0.06, -0.65, 0.12, 1.12, { c: 0x4a3323 });
    for (const y of [0.45, 1.15]) b.box('metal', 0.68, 0.06, 0.03, -0.65, y, 1.16, { c: 0x26262a });
    b.box('plain', 0.8, 0.3, 0.05, -0.65, 1.7, 1.08, { c: 0x241b14 });
    b.box('stone', 0.42, 3.4, 0.4, -0.65, 2.3, 0.21, { c: 0xa49e94 }); b.box('stone', 0.58, 0.14, 0.56, -0.65, 5.6, 0.21, { c: 0x7d776f });
    b.ud.smoke.push(b.point(-0.65, 5.9, 0.21).toArray().concat(1.4));
    b.ud.vent = b.point(-0.65, 5.9, 0.21).toArray();
    b.add('roof', new THREE.BoxGeometry(1.5, 0.08, 0.8), { x: 0.85, y: 2.15, z: 0.36, rx: 0.3, c: 0x4d453e });
    b.box('wood', 1.35, 0.07, 0.07, 0.85, 1.9, 0.4, { c: 0x3b2a1c });
    for (const x of [0.22, 1.48]) b.beam('wood', [x, 1.9, 0.4], [x, 1.9, 0.02], 0.06, { c: 0x3b2a1c });
    b.ud.speck = [];
    for (let i = 0; i < 4; i++) b.ud.speck.push(b.point(0.4 + i * 0.3, 1.86, 0.4).toArray());
    b.woodpile(0.85, 0, 0.3, 0, 4, 0.5);
  };
  Models.LOOKS.sauhirt = () => ({ shirt: 0x8a8f7a, vest: 0x5a4632, pants: 0x4a4038, hair: 0x5a3e28, sock: 0x6b5a48, hat: 0x6b5a3c });
  Models.LOOKS.selcher = () => ({ shirt: 0xe9e2d2, vest: 0x2e2a28, pants: 0x38302c, hair: 0x2c2018, sock: 0xd8d0c0, hat: 0x2e2a28, beard: 0x2c2018 });

  // -------------------------------- Schweine --------------------------------
  // Ein InstancedMesh für alle Schweine: eine Geometrie (Schnauze nach +z), ein Material, ein Zeichenaufruf. Die Größe kommt aus dem Gewicht.
  const PIG_COL = [0xffffff, 0xf3d9c4, 0xd9b9a6].map(c => new THREE.Color(c)), MUD = new THREE.Color(0x8a6a50), ILL = new THREE.Color(0xb8c2a8);
  const scaleOf = kg => lerp(0.42, 1, Math.pow(clamp((kg - P.kgMin) / (P.kgMax - P.kgMin), 0, 1), 0.6));
  let pigMesh = null, pigGeo = null, pigCap = 0;
  const pigView = new Map(), dummy = new THREE.Object3D(), tmpCol = new THREE.Color(); dummy.rotation.order = 'YXZ';
  function pigGeometry() {
    const b = new Models.MB(), skin = 0xeeb6a8, dark = 0xd99a8c;
    b.ball('plain', 0.36, 0, 0.5, -0.05, { sx: 0.92, sy: 0.9, sz: 1.75, c: skin, detail: 1 });                 // Rumpf
    b.ball('plain', 0.26, 0, 0.5, 0.6, { sx: 0.95, sy: 0.95, sz: 1.1, c: skin, detail: 1 });                   // Kopf
    b.cyl('plain', 0.1, 0.12, 0.16, 0, 0.36, 0.88, { rx: Math.PI / 2, y: 0.44, c: dark, seg: 8 });             // Rüssel
    b.box('plain', 0.03, 0.03, 0.02, -0.04, 0.44, 0.965, { c: 0x6b3a34 }); b.box('plain', 0.03, 0.03, 0.02, 0.04, 0.44, 0.965, { c: 0x6b3a34 });
    for (const s of [-1, 1]) {
      b.box('plain', 0.14, 0.16, 0.05, s * 0.17, 0.66, 0.62, { c: dark, rz: -s * 0.5, rx: 0.5 });              // Schlappohren
      b.box('plain', 0.03, 0.03, 0.02, s * 0.13, 0.58, 0.8, { c: 0x1a1210 });                                  // Augen
      b.box('plain', 0.11, 0.28, 0.12, s * 0.19, 0, 0.36, { c: skin }); b.box('plain', 0.11, 0.28, 0.12, s * 0.19, 0, -0.42, { c: skin });   // Beine
      b.box('plain', 0.11, 0.06, 0.12, s * 0.19, 0, 0.36, { c: 0x5a4238 }); b.box('plain', 0.11, 0.06, 0.12, s * 0.19, 0, -0.42, { c: 0x5a4238 });   // Klauen
    }
    b.box('plain', 0.04, 0.04, 0.16, 0, 0.62, -0.7, { c: dark, rx: -0.7 }); b.box('plain', 0.04, 0.1, 0.04, 0.03, 0.66, -0.78, { c: dark, rz: 0.5 });   // Ringelschwanz
    return Gfx.share(b.build().children[0].geometry);
  }
  function makePigs(cap) {
    if (pigMesh) { Gfx.scene.remove(pigMesh); pigMesh.dispose(); }
    pigGeo = pigGeo || pigGeometry(); pigCap = cap;
    pigMesh = new THREE.InstancedMesh(pigGeo, Models.M.plain, cap);
    pigMesh.castShadow = true; pigMesh.receiveShadow = true; pigMesh.frustumCulled = false; pigMesh.count = 0;
    for (let i = 0; i < cap; i++) pigMesh.setColorAt(i, PIG_COL[0]);
    Gfx.scene.add(pigMesh);
  }
  function updatePigs(S, dt) {
    const T = GfxCore.U.uTime.value, k = Math.min(1, dt * 7);
    if (S.pigs.length > pigCap) makePigs(Math.max(24, S.pigs.length * 2));
    let n = 0;
    for (const p of S.pigs) {
      if (p.st === 'in') continue;
      let v = pigView.get(p.id); if (!v) { v = { ry: p.hd, ph: (p.id * 0.37) % 1, roll: 0, mud: 0, tr: 0, sc: scaleOf(p.kg) }; pigView.set(p.id, v); }
      v.ry = angLerp(v.ry, p.hd, k); v.sc = lerp(v.sc, scaleOf(p.kg), Math.min(1, dt * 2));
      v.mud = clamp(v.mud + (p.wal ? dt * 0.25 : -dt * 0.012), 0, 1);
      let pitch = 0, y = Terrain.h(p.x, p.z), roll = 0;
      if (p.mv) {
        const s = T * (p.st === 'home' ? 13 : 8) + p.id; y += Math.abs(Math.sin(s)) * 0.03 * v.sc; pitch = Math.sin(s * 2) * 0.04;
        v.tr -= dt; if (v.tr <= 0) { v.tr = 0.9; GfxWorld.trample(p.x, p.z); }
      } else if (p.wal) {
        roll = 1.25 + Math.sin(T * 2.2 + p.id) * 0.25; y -= 0.05;   // wälzt sich im Schlamm
        if (Math.random() < dt * 1.2) Gfx.emit(p.x + (Math.random() - 0.5) * 0.6, y + 0.25, p.z + (Math.random() - 0.5) * 0.6, { life: 0.5 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 1.5, vy: 0.8 + Math.random(), vz: (Math.random() - 0.5) * 1.5, s0: 0.1, s1: 0.06, a: 0.9, r: 0.3, g: 0.22, b: 0.15, grav: 1.2 });
      } else { const q = (T * 0.3 + v.ph) % 1; if (q < 0.55) pitch = 0.22 + Math.abs(Math.sin(q / 0.55 * Math.PI * 4)) * 0.12; }   // wühlt mit dem Rüssel im Boden
      v.roll = lerp(v.roll, roll, Math.min(1, dt * 3));
      dummy.position.set(p.x, y + Math.sin(Math.min(1.4, Math.abs(v.roll))) * 0.3 * v.sc, p.z); dummy.rotation.set(pitch, v.ry, v.roll); dummy.scale.setScalar(v.sc * 1.12); dummy.updateMatrix();
      pigMesh.setMatrixAt(n, dummy.matrix);
      tmpCol.copy(PIG_COL[p.hue % 3]); if (v.mud > 0) tmpCol.lerp(MUD, v.mud * 0.6); if (p.sick > 0) tmpCol.lerp(ILL, 0.55);
      pigMesh.setColorAt(n, tmpCol); n++;
    }
    if (pigMesh.count || n) { pigMesh.count = n; pigMesh.instanceMatrix.needsUpdate = true; pigMesh.instanceColor.needsUpdate = true; }
  }
  // einzelnes Schwein (Kadaver, Vorschau)
  const pig = hue => { const root = new THREE.Group(), m = new THREE.Mesh(pigGeo || (pigGeo = pigGeometry()), Models.M.plain); m.castShadow = true; root.add(m); return { root, hue }; };

  // ------------------------------ Speckseiten --------------------------------
  // Je Hakenplatz (ud.speck des Modells bzw. des Anbauteils) eine Speckseite; die Farbe wandert von frischem Rosa zu rauchigem Goldbraun.
  const RAW = new THREE.Color(0xd98a84), DONE = new THREE.Color(0x5c2f16);
  let hamGeo = null;
  const hamSets = new Map();   // Gebäude-Id → { parent, list: [Mesh] }
  function hamGeometry() {
    const b = new Models.MB();
    b.box('plain', 0.2, 0.5, 0.07, 0, -0.56, 0, { c: 0xffffff }); b.box('plain', 0.2, 0.06, 0.075, 0, -0.12, 0, { c: 0xf2e6d2 });   // Seite mit Schwarte
    b.box('plain', 0.02, 0.1, 0.02, 0, -0.08, 0, { c: 0x8a7a5a });                                                                   // Schnur
    return Gfx.share(b.build().children[0].geometry);
  }
  function hamParent(q) {
    if (!q.host) { const o = Gfx.buildingObj(q.id); return o ? o.g : null; }
    const o = Gfx.buildingObj(q.host); if (!o || !o.annex) return null;
    const i = Sim.S.buildings.filter(x => x.host === q.host).indexOf(q);
    return o.annex[i] || null;
  }
  function updateHams(S) {
    for (const q of S.buildings) {
      if (q.type !== 'raeucherkammer') continue;
      const parent = q.prog >= 1 ? hamParent(q) : null, pts = parent && parent.userData.speck;
      let set = hamSets.get(q.id);
      if (set && set.parent !== parent) { hamSets.delete(q.id); set = null; }   // Modell getauscht: die alten Teile sind mit ihm freigegeben
      if (!pts) continue;
      if (!set) {
        set = { parent, list: [] }; hamGeo = hamGeo || hamGeometry();
        for (const pt of pts) { const m = new THREE.Mesh(hamGeo, new THREE.MeshStandardMaterial({ color: 0xd98a84, roughness: 0.7 })); m.position.fromArray(pt); m.rotation.y = (set.list.length * 1.3) % 0.5 - 0.25; m.castShadow = true; m.visible = false; parent.add(m); set.list.push(m); }
        hamSets.set(q.id, set);
      }
      const hams = q.hams || [], n = set.list.length;
      for (let i = 0; i < n; i++) {
        // mehr Seiten als sichtbare Haken (Einbau): die Plätze zeigen einen Querschnitt
        const h = hams.length <= n ? hams[i] : hams[Math.floor(i * hams.length / n)], m = set.list[i];
        m.visible = h !== undefined; if (m.visible) m.material.color.copy(RAW).lerp(DONE, Math.pow(Math.min(1, h), 0.7));
      }
    }
    for (const id of hamSets.keys()) if (!S.buildings.some(q => q.id === id)) hamSets.delete(id);
  }
  // Funkenflug: glühende Funken am Rauchabzug, solange der Brand droht
  function updateSparks(S, dt) {
    for (const q of S.buildings) {
      if (q.type !== 'raeucherkammer' || !(q.glut > 0)) continue;
      const parent = hamParent(q), v = parent && parent.userData.vent; if (!v) continue;
      if (Math.random() > dt * 22) continue;
      const w = new THREE.Vector3(v[0], v[1], v[2]); parent.localToWorld(w);
      Gfx.emit(w.x, w.y, w.z, { life: 0.9 + Math.random() * 0.9, vx: 1.5 + Math.random() * 2.5, vy: 0.6 + Math.random() * 1.6, vz: 0.5 + Math.random() * 1.2, s0: 0.24, s1: 0.08, a: 1, r: 2.4, g: 1.1 + Math.random() * 0.6, b: 0.25, grav: 0.5, wind: 1 });
    }
  }

  Gfx.hooks.reset.push(S => { if (!pigMesh) makePigs(24); pigView.clear(); pigMesh.count = 0; hamSets.clear(); });
  let hamT = 0;
  Gfx.hooks.update.push((S, dt) => {
    if (!pigMesh || !S.pigs) return;
    if (S.pigs.length || pigMesh.count) updatePigs(S, dt);
    hamT -= dt; if (hamT <= 0) { hamT = 0.5; updateHams(S); }
    updateSparks(S, dt);
  });
  Gfx.hooks.pick.push((ray, test, sphereT, big) => { for (const p of Sim.S.pigs || []) if (p.st !== 'in') test(sphereT(ray, p.x, Terrain.h(p.x, p.z) + 0.45, p.z, 0.75 * big) - 3, 'sau', p); });
  Bus.on('pig:lost', (p, cause) => {
    pigView.delete(p.id);
    const sel = UI.selection; if (sel && sel.kind === 'sau' && sel.ref === p) UI.select(null);
    if (cause === 'wolf') Gfx.dust(p.x, Terrain.h(p.x, p.z) + 0.3, p.z, 8, 1.2);
  });

  // --------------------------------- Klänge ---------------------------------
  // Grunzen: tiefe, schnarrende Stöße; Quieken: hoher, gezogener Schrei
  Sound.FX.grunt = (k = 1) => {
    const { tone, noise, now, sfx } = Sound.kit, t = now(), n = 1 + Math.floor(Math.random() * 3), base = 85 + Math.random() * 35;
    for (let i = 0; i < n; i++) { const tt = t + i * (0.17 + Math.random() * 0.05); tone('sawtooth', base, tt, 0.01, 0.12, 0.09 * k, sfx, { to: base * 0.72 }); tone('square', base * 2.02, tt, 0.01, 0.1, 0.025 * k, sfx, { to: base * 1.5 }); noise(tt, 0.11, 'bandpass', 420, 1.5, 0.05 * k, sfx); }
  };
  Sound.FX.squeal = (k = 1) => {
    const { tone, noise, now, sfx } = Sound.kit, t = now();
    for (let i = 0; i < 2; i++) { const tt = t + i * 0.34, f = 1500 + Math.random() * 300; tone('sawtooth', f, tt, 0.02, 0.3, 0.06 * k, sfx, { to: f * 1.5, glide: 0.12, rev: true }); tone('square', f * 1.01, tt, 0.02, 0.28, 0.025 * k, sfx, { to: f * 1.35, glide: 0.2 }); noise(tt, 0.25, 'bandpass', 2600, 3, 0.04 * k, sfx); }
  };
  Bus.on('pig:grunt', p => Sound.playAt('grunt', p.x, p.z, 70));
  Bus.on('pig:squeal', p => Sound.playAt('squeal', p.x, p.z, 170));
  Bus.on('pig:litter', p => Sound.playAt('squeal', p.x, p.z, 90, 0.5));
  Bus.on('smoked', (n, b) => Sound.playAt('produce', b.x, b.z, 120));

  // -------------------------------- Symbole --------------------------------
  const slab = (g, x, y, w, h, rot, meat, fat) => {
    g.save(); g.translate(x, y); g.rotate(rot);
    g.fillStyle = meat; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 6); g.fill(); g.strokeStyle = 'rgba(70,25,15,.8)'; g.lineWidth = 2; g.stroke();
    g.fillStyle = fat; for (const k of [-0.22, 0.12]) { g.beginPath(); g.roundRect(-w / 2 + 3, h * k - 2.5, w - 6, 5, 2.5); g.fill(); }
    g.restore();
  };
  Object.assign(Icons.D, {
    molke(g) {
      // Holzeimer mit dünner, grünlich-weißer Molke
      g.fillStyle = '#9a6f42'; g.beginPath(); g.moveTo(13, 22); g.lineTo(51, 22); g.lineTo(46, 57); g.lineTo(18, 57); g.closePath(); g.fill(); g.strokeStyle = '#5a3a1a'; g.lineWidth = 2; g.stroke();
      g.strokeStyle = '#3a3a3c'; g.lineWidth = 3; g.beginPath(); g.moveTo(15, 32); g.lineTo(49, 32); g.moveTo(17, 48); g.lineTo(47, 48); g.stroke();
      g.fillStyle = '#e9efd2'; g.beginPath(); g.ellipse(32, 22, 19, 6, 0, 0, TAU); g.fill(); g.strokeStyle = '#5a3a1a'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#f8fbe9'; g.beginPath(); g.ellipse(27, 21, 6, 2, 0, 0, TAU); g.fill();
      g.strokeStyle = '#5a3a1a'; g.lineWidth = 2.5; g.beginPath(); g.arc(32, 22, 20, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    },
    fleisch(g) {
      g.fillStyle = '#c9463e'; g.beginPath(); g.moveTo(12, 30); g.quadraticCurveTo(10, 12, 30, 12); g.quadraticCurveTo(54, 12, 54, 32); g.quadraticCurveTo(54, 54, 32, 54); g.quadraticCurveTo(14, 54, 12, 30); g.fill(); g.strokeStyle = '#6b1c16'; g.lineWidth = 2.5; g.stroke();
      g.strokeStyle = '#f4d9cc'; g.lineWidth = 4; g.beginPath(); g.moveTo(15, 30); g.quadraticCurveTo(13, 16, 30, 15); g.quadraticCurveTo(50, 15, 51, 32); g.stroke();
      g.strokeStyle = 'rgba(244,217,204,.75)'; g.lineWidth = 2; g.beginPath(); g.moveTo(22, 40); g.quadraticCurveTo(30, 30, 44, 38); g.moveTo(24, 47); g.quadraticCurveTo(33, 41, 43, 46); g.stroke();
      g.fillStyle = '#f6efe2'; g.beginPath(); g.arc(30, 28, 5, 0, TAU); g.fill(); g.fillStyle = '#b9a58c'; g.beginPath(); g.arc(30, 28, 2, 0, TAU); g.fill();
    },
    schmalz(g) {
      g.fillStyle = '#8a5a34'; g.beginPath(); g.moveTo(14, 26); g.lineTo(50, 26); g.quadraticCurveTo(52, 58, 32, 58); g.quadraticCurveTo(12, 58, 14, 26); g.fill(); g.strokeStyle = '#4a2c14'; g.lineWidth = 2.5; g.stroke();
      g.fillStyle = '#fbf6e6'; g.beginPath(); g.ellipse(32, 26, 18, 7, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#efe6cc'; g.beginPath(); g.ellipse(35, 27, 9, 3, 0, 0, TAU); g.fill();
      g.strokeStyle = '#c9a23a'; g.lineWidth = 2; g.beginPath(); g.moveTo(16, 40); g.quadraticCurveTo(32, 46, 48, 40); g.stroke();
      g.strokeStyle = '#6b4a22'; g.lineWidth = 3; g.beginPath(); g.moveTo(38, 22); g.lineTo(52, 6); g.stroke();
    },
    speck(g) {
      // Speckseite am Haken: Schwarte, Fett- und Fleischstreifen
      g.strokeStyle = '#3a3a3c'; g.lineWidth = 2.5; g.beginPath(); g.arc(32, 9, 4, Math.PI * 0.9, Math.PI * 2.2); g.moveTo(32, 13); g.lineTo(32, 18); g.stroke();
      g.fillStyle = '#7a3a24'; g.beginPath(); g.roundRect(12, 17, 40, 41, 7); g.fill(); g.strokeStyle = '#3d1a0e'; g.lineWidth = 2.5; g.stroke();
      const rows = [['#f1e2c6', 22, 7], ['#b0452f', 29, 7], ['#f1e2c6', 36, 5], ['#b0452f', 41, 8], ['#f1e2c6', 49, 4]];
      for (const [c, y, h] of rows) { g.fillStyle = c; g.beginPath(); g.roundRect(15, y, 34, h, 2.5); g.fill(); }
      g.fillStyle = 'rgba(40,15,5,.28)'; g.fillRect(15, 21, 6, 34);
    },
    knoedel(g) {
      g.fillStyle = '#e9e2d2'; g.beginPath(); g.ellipse(32, 44, 27, 12, 0, 0, TAU); g.fill(); g.strokeStyle = '#8a8272'; g.lineWidth = 2; g.stroke();
      for (const [x, y, s] of [[22, 34, 12], [41, 35, 12], [31, 23, 12]]) {
        const gr = g.createRadialGradient(x - 3, y - 4, 2, x, y, s); gr.addColorStop(0, '#fbf0c8'); gr.addColorStop(1, '#d6b470'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); g.strokeStyle = 'rgba(110,75,25,.7)'; g.lineWidth = 1.5; g.stroke();
        g.fillStyle = '#a8432e'; for (const [dx, dy] of [[-4, -2], [3, 3], [5, -5], [-2, 5]]) g.fillRect(x + dx, y + dy, 3, 2.4);
        g.fillStyle = '#4f8a2c'; g.fillRect(x - 6, y + 1, 2.5, 1.6); g.fillRect(x + 1, y - 6, 2.5, 1.6);
      }
    },
    braten(g) {
      g.fillStyle = '#d9d2c2'; g.beginPath(); g.ellipse(32, 46, 28, 11, 0, 0, TAU); g.fill(); g.strokeStyle = '#8a8272'; g.lineWidth = 2; g.stroke();
      const gr = g.createLinearGradient(0, 16, 0, 48); gr.addColorStop(0, '#b5682c'); gr.addColorStop(1, '#6b3312'); g.fillStyle = gr;
      g.beginPath(); g.moveTo(10, 42); g.quadraticCurveTo(8, 18, 32, 16); g.quadraticCurveTo(56, 18, 54, 42); g.quadraticCurveTo(32, 50, 10, 42); g.fill(); g.strokeStyle = '#3d1a08'; g.lineWidth = 2.5; g.stroke();
      g.strokeStyle = 'rgba(255,214,140,.8)'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(17 + i * 9, 24); g.lineTo(21 + i * 9, 40); g.stroke(); }
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(15, 28 + i * 4); g.quadraticCurveTo(32, 22 + i * 4, 49, 28 + i * 4); g.stroke(); }
    },
    sau(g) {
      g.fillStyle = '#eeb6a8'; g.strokeStyle = '#8a4a40'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(29, 36, 21, 14, 0, 0, TAU); g.fill(); g.stroke();
      for (const x of [16, 24, 34, 42]) { g.fillRect(x, 46, 5, 10); g.strokeRect(x, 46, 5, 10); }
      g.beginPath(); g.arc(47, 30, 10, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(40, 22); g.lineTo(43, 13); g.lineTo(48, 21); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#d98a7c'; g.beginPath(); g.ellipse(56, 32, 4.5, 5.5, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#5a2a24'; g.beginPath(); g.arc(55, 31, 1, 0, TAU); g.arc(57.5, 33, 1, 0, TAU); g.arc(48, 27, 1.6, 0, TAU); g.fill();
      g.strokeStyle = '#8a4a40'; g.lineWidth = 2.5; g.beginPath(); g.arc(6, 30, 4, 0, Math.PI * 1.6); g.stroke();
    },
  });

  // ------------------------------- Infofenster -----------------------------
  const ic = UI.ic, bar = UI.bar, num = v => Oberflaeche.num(v), kgT = kg => `${Math.round(kg)} kg`;
  const tags = p => [p.sow ? 'Muttersau' : '', p.sick > 0 ? '<span class="bad">Rotlauf</span>' : '', p.h > P.thinAt ? '<span class="bad">hungert</span>' : '', p.mark ? 'wird geschlachtet' : '', !p.sow && Sim.sau.ripe(p) && !p.mark ? 'schlachtreif' : ''].filter(Boolean).join(' · ');
  const stage = p => p.kg < 45 ? 'Ferkel' : p.kg < P.kgRipe ? 'Läufer' : p.sow ? 'Muttersau' : 'Mastsau';
  const feedText = f => !f.pigs ? '' : f.days === Infinity ? 'die Waldmast deckt den Bedarf' : f.days >= 2 ? `reicht für etwa ${num(f.days)} Tage` : f.days >= 0.4 ? `reicht für knapp ${f.days >= 1 ? num(f.days) + ' Tage' : 'einen Tag'}` : 'reicht nicht einmal einen halben Tag';
  UI.ext.info.saustall = (b, S) => {
    const pigs = Sim.sau.pigsOf(b.id), block = Sim.sau.pigBlock(b.id), au = Sim.sau.auto(b.id), f = Sim.sau.feed(), my = f.stalls.find(q => q.id === b.id) || { perDay: 0, mast: false };
    let h = `<div class="row"><span>${ic('sau')} Schweine</span><b>${pigs.length} / ${DEF.pigs}</b></div>`;
    if (pigs.length) h += `<div class="status">${pigs.every(p => p.st === 'in') ? (b.shut ? 'Eingesperrt im Koben.' : 'Alle im Koben.') : `${pigs.filter(p => p.st !== 'in').length} im Auslauf${pigs.some(p => p.wal) ? ' – eine suhlt sich' : ''}`}</div>`;
    h += `<div class="row"><span>Trog</span>${bar((b.trog || 0) / P.trog * 100, (b.trog || 0) < 1 && pigs.length && !my.mast ? 'low' : '')}</div>`;
    h += `<div class="row sm"><span>${ic('molke')} Molke im Vorrat</span><b>${f.molke}</b></div>`;
    if (pigs.length) h += `<div class="row sm"><span>Bedarf</span><b>${num(my.perDay)} am Tag${my.mast ? ' (Waldmast)' : ''}</b></div><div class="status${f.stage ? ' bad' : ''}">${f.stage >= 2 ? 'Die Schweine hungern und magern ab!' : f.stage === 1 ? 'Der Trog ist leer – die Schweine wachsen nicht.' : 'Futter ' + feedText(f) + '.'}</div>`;
    if ((b.mist || 0) >= 1) h += `<div class="status">Der Koben gehört ausgemistet${b.worker ? '' : ' – es fehlt der Sauhirt'}.</div>`;
    h += `<button class="btn gold wide" data-act="buypig" ${block ? 'disabled' : ''}>Ferkel kaufen (${ic('taler')} ${P.price})</button>`;
    if (block) h += `<div class="status bad">${block}</div>`;
    if (pigs.length) {
      const n = pigs.filter(p => Sim.sau.ripe(p) && !p.sow && !(p.sick > 0) && !p.mark).length;
      h += `<button class="btn wide" data-act="sauripe" ${n ? '' : 'disabled'}>Alle schlachtreifen schlachten (${n})</button>`;
      h += `<button class="btn wide" data-act="saushut">${b.shut ? 'In den Auslauf lassen' : 'Schweine einsperren'}</button>`;
      if (pigs.some(p => p.sick > 0)) h += `<button class="btn wide" data-act="sautreat" ${S.res.medizin >= 1 ? '' : 'disabled'}>Medizin geben (${ic('medizin')} 1, Vorrat ${Math.floor(S.res.medizin || 0)})</button>`;
    }
    h += `<div class="row"><span>Schlacht-Automatik</span><div class="seg"><button class="${au.on ? '' : 'on'}" data-act="sauAuto0">Aus</button><button class="${au.on ? 'on' : ''}" data-act="sauAuto1">An</button></div></div>`;
    if (au.on) h += `<div class="row sm"><span>ab Gewicht</span><div class="seg">${[80, 100, 120].map(k => `<button class="${au.kg === k ? 'on' : ''}" data-act="sauKg${k}">${k} kg</button>`).join('')}</div></div>
      <div class="row sm"><span>Muttersauen behalten</span><div class="seg">${[0, 1, 2].map(k => `<button class="${au.keep === k ? 'on' : ''}" data-act="sauKeep${k}">${k}</button>`).join('')}</div></div>
      <div class="row sm"><span>nur zum Sautanz (Herbst, Winter)</span><div class="seg"><button class="${au.cold ? '' : 'on'}" data-act="sauCold0">Nein</button><button class="${au.cold ? 'on' : ''}" data-act="sauCold1">Ja</button></div></div>`;
    let list = '';
    pigs.forEach((p, i) => {
      list += `<div class="row sm"><span>${esc(p.name)} <small>${kgT(p.kg)}${tags(p) ? ' · ' + tags(p) : ''}</small></span>${bar(clamp(p.kg / P.kgMax * 100, 0, 100), p.h > P.thinAt || p.sick > 0 ? 'low' : '')}</div>
        <div class="row sm"><span></span><div class="seg"><button class="${p.mark ? 'on' : ''}" data-act="sauS${i}" ${p.sick > 0 ? 'disabled' : ''} title="Der Sauhirt schlachtet dieses Tier">${p.mark ? 'vorgemerkt' : 'Schlachten'}</button><button class="${p.sow ? 'on' : ''}" data-act="sauM${i}" title="Als Muttersau zurückhalten: wirft Ferkel, wird nie von selbst geschlachtet">Muttersau</button></div></div>`;
    });
    h += list;
    const near = S.buildings.filter(q => q.stink > 0 && Math.hypot(q.x - b.x, q.z - b.z) < P.stinkR).map(q => `${Sim.prop(q, 'name')} (−${q.stink})`);
    const inn = S.buildings.filter(q => q.type === 'wirtshaus' && Math.hypot(q.x - b.x, q.z - b.z) < P.stinkR && pigs.length);
    if (near.length || inn.length) h += `<div class="status bad">Geruch stört: ${near.concat(inn.map(q => Sim.prop(q, 'name') + ' (Gäste)')).join(', ')}</div>`;
    return h + `<div class="hint">Schweine fressen ${ic('molke')} Molke aus der Sennerei, Küchenabfälle und alles, was verdirbt; im Herbst mästet sie der nahe Wald. Schlachtreif ab ${P.kgRipe} kg. ${ic('fleisch')} Frischfleisch hält im Sommer nur kurz – die Räucherkammer macht ${ic('speck')} Speck daraus. Nachts, bei Regen und im Winter bleiben sie im Koben, dort sind die Ferkel auch vor dem Wolf sicher. Abstand zu Wohnhäusern und Gasthaus: ${P.stinkR} m.</div>`;
  };
  const pigAt = (sel, i) => Sim.sau.pigsOf(sel.ref.id)[i];
  for (let i = 0; i < DEF.pigs + 2; i++) {
    UI.ext.act['sauS' + i] = sel => { const p = pigAt(sel, i); if (!p) return; if (p.mark) Sim.sau.unmark(p.id); else { if (p.sow) Sim.sau.setSow(p.id, false); Sim.sau.slaughter(p.id); } };
    UI.ext.act['sauM' + i] = sel => { const p = pigAt(sel, i); if (p) Sim.sau.setSow(p.id, !p.sow); };
  }
  UI.ext.act.buypig = sel => { if (Sim.sau.buyPig(sel.ref.id)) { Sound.play('squeal', 0.5); UI.toast('Ein Ferkel ist da – in der Kraxe heraufgetragen.'); } else Sound.play('error'); };
  UI.ext.act.sauripe = sel => { const n = Sim.sau.pigsOf(sel.ref.id).filter(p => Sim.sau.ripe(p) && !p.sow && !(p.sick > 0)); for (const p of n) Sim.sau.slaughter(p.id); if (!n.length) Sound.play('error'); };
  UI.ext.act.saushut = sel => { Sim.sau.setShut(sel.ref.id, !sel.ref.shut); Sound.play('grunt', 0.8); };
  UI.ext.act.sautreat = sel => { const p = Sim.sau.pigsOf(sel.ref.id).find(q => q.sick > 0); if (!p || !Sim.sau.treat(p.id)) Sound.play('error'); };
  for (const v of [0, 1]) { UI.ext.act['sauAuto' + v] = sel => Sim.sau.setAuto(sel.ref.id, { on: !!v }); UI.ext.act['sauCold' + v] = sel => Sim.sau.setAuto(sel.ref.id, { cold: !!v }); }
  for (const k of [80, 100, 120]) UI.ext.act['sauKg' + k] = sel => Sim.sau.setAuto(sel.ref.id, { kg: k });
  for (const k of [0, 1, 2]) UI.ext.act['sauKeep' + k] = sel => Sim.sau.setAuto(sel.ref.id, { keep: k });

  // einzelnes Schwein (im Auslauf anklicken)
  UI.ext.sel.sau = (sel, S) => {
    const p = sel.ref; if (!S.pigs || !S.pigs.includes(p)) return null;
    const b = Sim.getB(p.stall), y = Sim.sau.yieldOf(p);
    const what = p.st === 'in' ? 'Im Koben' : p.wal ? 'Suhlt sich im Schlamm' : p.o ? 'Sucht unter den Bäumen nach Eicheln und Bucheckern' : p.mv ? 'Trottet durch den Auslauf' : 'Wühlt im Auslauf';
    let h = `<h3>${esc(p.name)}</h3><div class="sub">${stage(p)}${b ? ` · <a data-act="goto:${b.id}">${Sim.prop(b, 'name')}</a>` : ''}</div><div class="status${p.sick > 0 || p.h > P.thinAt ? ' bad' : ''}">${p.sick > 0 ? 'Hat den Rotlauf – frisst nicht und nimmt ab' : p.h > P.thinAt ? 'Hungert und magert ab' : what}</div>
      <div class="row"><span>Gewicht</span><b>${kgT(p.kg)}</b></div>${bar(clamp(p.kg / P.kgMax * 100, 0, 100))}
      <div class="row sm"><span>Schlachtreif ab</span><b>${P.kgRipe} kg${Sim.sau.ripe(p) ? ' – erreicht' : ''}</b></div>
      <div class="row sm"><span>Brächte</span><b>${y.fleisch} ${ic('fleisch')} ${y.schmalz ? y.schmalz + ' ' + ic('schmalz') : ''}</b></div>`;
    if (p.h > 0.05) h += `<div class="row sm"><span>Hunger</span>${bar(p.h * 100, 'low')}</div>`;
    if (p.sow) h += `<div class="row sm"><span>Muttersau</span><b>${p.kg < P.sowKg ? `wirft erst ab ${P.sowKg} kg` : p.lit > 0 ? `nächster Wurf in etwa ${num(Math.max(0.1, p.lit))} Tagen` : 'wartet auf Platz im Stall'}</b></div>`;
    h += `<div class="seg wide"><button class="${p.mark ? 'on' : ''}" data-act="pigMark" ${p.sick > 0 ? 'disabled' : ''}>${p.mark ? 'Zum Schlachten vorgemerkt' : 'Schlachten'}</button><button class="${p.sow ? 'on' : ''}" data-act="pigSow">Muttersau</button></div>`;
    if (p.sick > 0) h += `<button class="btn wide" data-act="pigTreat" ${S.res.medizin >= 1 ? '' : 'disabled'}>Medizin geben (${ic('medizin')} 1)</button>`;
    return h + `<div class="hint">${p.kg < P.wolfKg ? 'So kleine Schweine holt sich der Wolf aus dem Auslauf – im Koben sind sie sicher.' : 'Eine ausgewachsene Sau ist dem Wolf zu wehrhaft.'} Geschlachtet wird vom Sauhirten.</div>`;
  };
  UI.ext.act.pigMark = sel => { const p = sel.ref; if (p.mark) Sim.sau.unmark(p.id); else { if (p.sow) Sim.sau.setSow(p.id, false); Sim.sau.slaughter(p.id); } };
  UI.ext.act.pigSow = sel => Sim.sau.setSow(sel.ref.id, !sel.ref.sow);
  UI.ext.act.pigTreat = sel => { if (!Sim.sau.treat(sel.ref.id)) Sound.play('error'); };

  UI.ext.info.raeucherkammer = (b, S) => {
    const s = Sim.sau.smokehouse(b.id), left = s.fuel * P.fuelTime, F = typeof Almanach !== 'undefined' ? Almanach.fmt : null;
    let h = `<div class="row"><span>${ic('speck')} Am Haken</span><b>${s.hams.length} / ${s.slots}</b></div><div class="slots">${Array.from({ length: s.slots }, (_, i) => s.hams[i] === undefined ? '<div class="slot"></div>' : `<div class="slot full" style="--p:${(s.hams[i] * 100).toFixed(0)}%"><span>${(s.hams[i] * 100).toFixed(0)}%</span></div>`).join('')}</div>`;
    h += `<div class="row"><span>${ic('bretter')} Glut</span>${bar(clamp(s.fuel / P.fuelMax * 100, 0, 100), s.raw && s.fuel <= 0 ? 'low' : '')}</div>`;
    h += `<div class="status${s.glut > 0 || s.paused === 'holz' ? ' bad' : ''}">${s.glut > 0 ? `Funkenflug! In ${Math.ceil(s.glut)} s brennt das Dach – deck die Glut ab!` : s.paused === 'holz' ? 'Kein Holz in der Glut – das Räuchern ruht.' : s.paused === 'wind' ? 'Glut abgedeckt, solange der Wind so stark weht.' : s.paused === 'leer' ? (s.ready ? 'Der Speck ist fertig und wird abgenommen.' : `Die Haken sind leer – es fehlt ${ic('fleisch')} Frischfleisch (Vorrat ${Math.floor(S.res.fleisch || 0)}).`) : `Es raucht – die Glut reicht noch ${F ? F.sek(left) : Math.round(left) + ' s'}.`}</div>`;
    h += `<div class="row"><span>Bei starkem Wind die Glut abdecken</span><div class="seg"><button class="${s.safe ? '' : 'on'}" data-act="smokeSafe0">Nein</button><button class="${s.safe ? 'on' : ''}" data-act="smokeSafe1">Ja</button></div></div>`;
    h += `<div class="row sm"><span>${ic('speck')} Speck im Vorrat</span><b>${Math.floor(S.res.speck || 0)}</b></div>`;
    return h + `<div class="hint">Eine Seite braucht ${F ? F.sek(P.smokeTime) : P.smokeTime + ' s'} im Rauch (auch nachts), ein ${ic('bretter')} Brett glimmt ${F ? F.sek(P.fuelTime) : P.fuelTime + ' s'}. Bei starkem Wind können Funken das Dach erwischen: Abgedeckt ist die Glut sicher, aber das Räuchern ruht so lange. Speck verdirbt nicht und steht im Berggasthaus als Brettljause auf der Karte.</div>`;
  };
  for (const v of [0, 1]) UI.ext.act['smokeSafe' + v] = sel => Sim.sau.setSafe(sel.ref.id, !!v);

  // -------------------------------- Almanach --------------------------------
  UI.ext.almanach.push({ id: 'sau', title: 'Schweine und Speck', html: () => {
    const F = Almanach.fmt, R = RES, pr = BALANCE.prices, food = Object.fromEntries(FOOD), y = Sim.sau.yieldOf({ kg: 100 }), G = BALANCE.gaeste, rec = (Sim.hof && Sim.hof.RECIPES || []).filter(r => r.id === 'knoedel' || r.id === 'braten');
    const days = n => `${num(n)} ${n === 1 ? 'Spieltag' : 'Spieltage'}`, grow = (P.kgRipe - P.kgStart) / P.growPerDay, w = k => `${ic(k)} ${R[k].name}`;
    return `<h3>Schweine und Speck</h3>
      <p>Das Schwein ist der Resteverwerter der Alm – und der Speck neben dem Bergkäse ihr zweites großes Handelsgut. Die Kette: ${w('molke')} aus der Sennerei → <b>${DEF.name}</b> → ${w('fleisch')} → <b>${SM.name}</b> → ${w('speck')}.</p>
      ${F.zitat("A Sau, de nix frisst, und a Knecht, der nix isst – de zwoa taug'n nix.", 'Sepp')}
      <h4>Der Saustall</h4>
      <p>Kosten: ${F.kosten(DEF.cost)}. Platz für ${DEF.pigs} Schweine, dazu ein ${DEF.worker}, der füttert, ausmistet und schlachtet. Ein Ferkel kostet ${ic('taler')} ${P.price} Taler und wiegt ${P.kgStart} kg; es ist sofort da (in der Kraxe heraufgetragen – auch im Winter).
      Bei vollem Trog legt es am Tag ${P.growPerDay} kg zu und ist nach etwa ${days(Math.round(grow * 10) / 10)} schlachtreif (${P.kgRipe} kg). Ausgewachsen wiegt eine Sau ${P.kgMax} kg.</p>
      <p>Tagsüber wühlen und suhlen sich die Schweine im Auslauf; ab ${F.uhr(P.dusk)}, bei Regen und im Winter gehen sie in den Koben. Ein ungemisteter Koben bremst die Mast um bis zu ${F.pct(P.mistSlow)}.</p>
      <h4>Futter</h4>
      ${F.tabelle(['Futter', 'woher', 'bringt'], [
        [w('molke'), 'bei jedem Laib Käse in der Sennerei', `${P.molkePerCheese} je Laib (höchstens ${P.molkeCap} je Saustall werden aufgehoben)`],
        ['Küchenabfälle', 'Almküche', `${num(P.scraps)} je gekochtem Gericht`],
        ['Verdorbenes', 'alles, was im Vorrat verdirbt', `${num(P.spoiled)} je Stück`],
        ['Waldmast', `im Herbst, wenn mindestens ${P.mast.trees} Bäume im Umkreis von ${P.mast.radius} m stehen`, `deckt ${F.pct(P.mast.share)} des Bedarfs`],
      ])}
      <p>Eine ausgewachsene Sau frisst ${num(P.feedPerDay)} Einheiten am Tag, ein Ferkel ${F.pct(P.feedSmall)} davon, im Winter alle das ${num(SEASONS.winter.sauFeed)}-Fache. Der Trog fasst ${P.trog}. Ohne Schweine wird die Molke einfach weggeschüttet.</p>
      <p><b>Hunger</b> kommt mit Vorlauf: Bei leerem Trog wachsen die Tiere nicht mehr, dann magern sie ab (${P.losePerDay} kg am Tag) – erst nach rund ${days(P.starveDays)} ohne Futter verenden sie. Rechtzeitig schlachten rettet das Fleisch.</p>
      <h4>Schlachten</h4>
      <p>Der Sauhirt schlachtet auf Anweisung – einzeln, „alle schlachtreifen" oder über die Automatik (ab Gewicht, so viele Muttersauen bleiben; auf Wunsch nur zum <b>Sautanz</b> in Herbst und Winter). Eine Sau von 100 kg gibt ${y.fleisch} ${w('fleisch')} und ${y.schmalz} ${w('schmalz')}.
      Frischfleisch hält nur etwa ${Oberflaeche.tage(R.fleisch.perish)} (im Winter rund dreimal so lang) – darum wartet die Automatik, solange noch ${P.autoMeat} oder mehr Stück unverarbeitet liegen.</p>
      <p><b>Muttersau:</b> Ein zurückgehaltenes Tier ab ${P.sowKg} kg wirft alle ${num(P.litterEvery[0])} bis ${num(P.litterEvery[1])} Tage ${P.litter[0]} bis ${P.litter[1]} Ferkel (je ${P.kgBorn} kg) – aber nur, soweit im Stall Platz ist.</p>
      <h4>Die Räucherkammer</h4>
      <p>Kosten: ${F.kosten(SM.cost)}; lässt sich auch einbauen (${SM.annexOf.filter(t => BUILDINGS[t] && !BUILDINGS[t].future).map(t => BUILDINGS[t].name).join(', ')}). Der ${SM.worker} hängt bis zu ${SM.smoke} Stück Fleisch in den Rauch; nach ${F.sek(P.smokeTime)} ist daraus Speck geworden – es räuchert auch nachts.
      Solange etwas hängt, glimmt alle ${F.sek(P.fuelTime)} ein ${ic('bretter')} Brett weg. Ohne Holz ruht die Kammer.</p>
      <p><b>Rauch überm Dach:</b> Weht der Wind stark (ab Stärke ${num(P.spark.wind)}, also bei Gewitter), können Funken aus dem Rauchabzug das Dach anstecken. Es gibt eine Vorwarnung von ${F.sek(P.spark.warn)}: Wer dann die Glut abdeckt (Schalter am Gebäude), wendet den Brand ab. Mit dem Schalter „bei starkem Wind abdecken" passiert nie etwas – dafür ruht das Räuchern bei Sturm.</p>
      <h4>Was es einbringt</h4>
      ${F.tabelle(['Ware', 'Nährwert', 'Händler', 'hält'], ['fleisch', 'schmalz', 'speck', 'knoedel', 'braten'].map(k => [w(k), food[k] || '–', pr[k] ? pr[k] + ' T' : '–', R[k].perish ? Oberflaeche.tage(R[k].perish) : 'unbegrenzt']))}
      <p>Zum Vergleich: ${w('bergkaese')} bringt ${pr.bergkaese} T. Im Berggasthaus steht der Speck als <b>Brettljause</b> auf der Karte${G ? ` (${G.prices.speck} T)` : ''}. Die Almküche kocht daraus ${rec.map(r => `${w(r.id)} (${Object.keys(r.in).map(k => `${r.in[k]} ${R[k].name}`).join(', ')}${r.n > 1 ? ` → ${r.n} Portionen` : ''})`).join(' und ')}.</p>
      <h4>Gefahren</h4>
      ${F.liste([
        `<b>Wölfe</b> reißen Ferkel und Läufer unter ${P.wolfKg} kg aus dem Auslauf, wenn kein Vieh auf der Weide steht. Im Koben (nachts, eingesperrt) sind sie sicher; große Sauen lässt der Wolf in Ruhe.`,
        `<b>Rotlauf:</b> Ein krankes Schwein nimmt ab, lässt sich nicht schlachten und steckt Stallgenossen an. Nach ${days(P.sick.days)} ist es durch – oder verendet. ${R.medizin ? ic('medizin') + ' Medizin heilt sofort.' : ''} Ein sauberer Koben beugt vor.`,
        `<b>Geruch:</b> Ein belegter Saustall drückt im Umkreis von ${P.stinkR} m die Unterkunft der Wohnhäuser (bis −${P.stinkComfort}) und die Laune der Gäste im Berggasthaus (bis −${P.stinkGuest}). Je näher und je voller, desto schlimmer.`,
        `<b>Diebe</b> nehmen aus dem Lager, was am meisten wert ist – Speck steht weit oben auf ihrer Liste.`,
      ])}`;
  } });

  return { pig, scaleOf };
})();
