// ---------------------------------------------------------------------------
// GAUDI – DARSTELLUNG: Tanzboden mit Musikpavillon, Brennerei (auch als Einbau), Festschmuck (Tafeln, Girlanden, Fahnen,
// Feuerkörbe), Musikanten und Festgäste aus dem Tal als Figuren, Instrumente, Tanz- und Spielhaltungen, Festmusik
// (Sound.setBand in 50_audio.js), Infofenster mit Festplanung, Arbeitsmoral, Almanach-Seite.
// Logik und Zustand: 2f_gaudi.js (Sim.gaudi, S.gaudi).
// ---------------------------------------------------------------------------
const GaudiView = (() => {
  const G = Sim.gaudi, GB = BALANCE.gaudi, FESTE = GB.feste;
  const FY = 0.38, PY = 0.83;   // Höhe von Tanzboden und Podium über der Gebäudebasis

  // ------------------------------- Modelle ---------------------------------
  Models.B.tanzboden = b => {
    // Sockel und Bretterboden (7,2 × 6,5 m), Dielen im Wechsel
    b.box('stone', 7.5, 2.6 + 0.26, 8.7, 0, -2.6, -0.25, { c: 0x8f8a80 });
    for (let i = 0; i < 12; i++) b.box('wood', 0.59, FY - 0.24, 6.5, -3.3 + i * 0.6, 0.24, 0.7, { c: i % 2 ? 0xa98558 : 0x9a7648 });
    b.box('wood', 7.4, 0.14, 0.16, 0, 0.2, 3.98, { c: 0x5a3e28 });
    for (const [x, w] of [[0, 2.4]]) { b.box('stone', w, 2.6 + 0.19, 0.5, x, -2.6, 4.25, { c: 0x9c978d }); }
    // Podium mit Rückwand und Pultdach für die Musikanten
    b.box('wood', 7.4, PY - 0.24, 2.0, 0, 0.24, -3.5, { c: 0x7d6044 }); b.box('wood', 7.4, 0.06, 0.1, 0, PY - 0.03, -2.52, { c: 0x4a3323 });
    b.box('wood', 7.2, 1.25, 0.1, 0, PY, -4.42, { c: 0x86623f });
    for (let i = 0; i < 9; i++) b.box('wood', 0.05, 1.25, 0.04, -3.2 + i * 0.8, PY, -4.36, { c: 0x5a3e28 });
    for (const x of [-3.5, 3.5]) { b.box('wood', 0.17, 3.0, 0.17, x, PY, -4.4, { c: 0x4a3323 }); b.box('wood', 0.17, 3.5, 0.17, x, PY, -2.6, { c: 0x4a3323 }); b.beam('wood', [x, PY + 2.4, -2.6], [x * 0.86, PY + 3.4, -2.6], 0.1, { c: 0x4a3323 }); }
    b.add('roof', new THREE.BoxGeometry(8.2, 0.14, 2.9), { y: PY + 3.38, z: -3.45, rx: -0.2, c: 0x5f554b });
    b.box('wood', 7.3, 0.16, 0.14, 0, PY + 3.44, -2.6, { c: 0x4a3323 }); b.box('wood', 7.3, 0.16, 0.14, 0, PY + 2.94, -4.4, { c: 0x4a3323 });
    // geschnitzter Zierfries und Laterne
    for (let i = 0; i < 15; i++) b.add('plain', new THREE.ConeGeometry(0.2, 0.3, 4), { x: -3.3 + i * 0.47, y: PY + 3.28, z: -2.56, rx: Math.PI, sz: 0.2, c: i % 2 ? 0xb8322a : 0xf1e7cf });
    b.box('metal', 0.03, 0.5, 0.03, 0, PY + 2.9, -2.9, { c: 0x26262a }); b.box('metal', 0.26, 0.3, 0.26, 0, PY + 2.6, -2.9, { c: 0x2a2a2c }); b.box('window', 0.2, 0.22, 0.2, 0, PY + 2.64, -2.9);
    // Geländer links und rechts, vorn offen
    for (const s of [-1, 1]) {
      for (const z of [-2.4, -0.6, 1.2, 3.0]) b.box('wood', 0.11, 0.95, 0.11, s * 3.6, FY, z, { c: 0x5a3e28 });
      for (const y of [0.45, 0.9]) b.box('wood', 0.07, 0.08, 5.5, s * 3.6, FY + y, 0.3, { c: 0x6b4a2f });
      // Eckmasten für die Girlanden
      for (const z of [-2.5, 3.85]) { b.cyl('wood', 0.06, 0.08, 3.5, s * 3.62, FY, z, { c: 0x6b4c30, seg: 6 }); b.ball('plain', 0.1, s * 3.62, FY + 3.55, z, { c: 0xd8b24a, detail: 0 }); }
    }
    // Notenständer und Hocker auf dem Podium
    b.box('wood', 0.36, 0.42, 0.36, -2.6, PY, -3.9, { c: 0x6b4c30 }); b.box('wood', 0.36, 0.42, 0.36, 2.6, PY, -3.9, { c: 0x6b4c30 });
    b.cyl('metal', 0.02, 0.02, 1.1, 0.9, PY, -2.95, { c: 0x26262a, seg: 5 }); b.box('plain', 0.34, 0.26, 0.02, 0.9, PY + 1.05, -2.95, { c: 0xeee8d6, rx: -0.3 });
  };
  // Brennblase: gemauerter Ofen, Kupferkessel mit Helm, Geistrohr ins Kühlfass
  function still(b, x, y, z, ry) {
    b.at(x, y, z, ry || 0, () => {
      b.box('stone', 1.15, 0.75, 1.05, 0, 0, 0, { c: 0xa49e94 }); b.box('fire', 0.42, 0.3, 0.06, 0, 0.18, 0.53); b.box('metal', 0.5, 0.06, 0.08, 0, 0.5, 0.54, { c: 0x2a2a2c });
      b.ball('metal', 0.5, 0, 1.08, 0, { sy: 0.85, c: 0xc17a3a, detail: 2 }); b.cyl('metal', 0.52, 0.52, 0.07, 0, 0.74, 0, { c: 0xa9642c, seg: 14 });
      b.ball('metal', 0.27, 0, 1.6, 0, { sy: 0.9, c: 0xd08a45, detail: 1 }); b.cyl('metal', 0.07, 0.11, 0.2, 0, 1.78, 0, { c: 0xd08a45, seg: 8 });
      b.beam('metal', [0, 1.95, 0], [0.95, 1.6, 0.05], 0.07, { c: 0xc17a3a }); b.beam('metal', [0.95, 1.62, 0.05], [1.05, 0.95, 0.05], 0.06, { c: 0xc17a3a });
      b.barrel(1.05, 0, 0.05, 1.2); b.cyl('plain', 0.33, 0.33, 0.02, 1.05, 0.9, 0.05, { c: 0x5d7f95, seg: 10 });
      b.beam('metal', [1.05, 0.25, 0.4], [1.05, 0.2, 0.62], 0.04, { c: 0xc17a3a });
      b.cyl('plain', 0.07, 0.08, 0.26, 1.05, 0, 0.72, { c: 0xdfe9e2, seg: 8 }); b.cyl('plain', 0.03, 0.05, 0.1, 1.05, 0.26, 0.72, { c: 0xdfe9e2, seg: 6 });
      b.ud.smoke.push(b.point(0, 1.3, 0.55).toArray().concat(0.35));
    });
  }
  const bottles = (b, x, y, z, n) => { for (let i = 0; i < n; i++) { const px = x + (i % 4) * 0.2, pz = z + Math.floor(i / 4) * 0.2; b.cyl('plain', 0.06, 0.07, 0.24, px, y, pz, { c: i % 3 ? 0xdfe9e2 : 0xb9d0c2, seg: 7 }); b.cyl('plain', 0.025, 0.04, 0.1, px, y + 0.24, pz, { c: 0xdfe9e2, seg: 6 }); b.cyl('plain', 0.03, 0.03, 0.04, px, y + 0.34, pz, { c: 0xc9a66b, seg: 6 }); } };
  Models.B.brennerei = b => {
    b.at(-1.0, 0, -0.75, 0, () => {
      b.base(3.9, 3.2, 0.4);
      const r = b.house({ w: 3.7, d: 3.0, h: 2.05, y: 0.4, pitch: 1.25, ov: 0.6, wc: 0x7a5a3c, rc: 0x5a5148, gc: 0x86623f });
      b.door(-0.8, 0.4, 1.5, 0, { h: 1.75, w: 0.85, c: 0x4f3a28 }); b.window(0.85, 1.45, 1.5, 0, { w: 0.6, h: 0.6, shutter: 0x8a3b1f });
      b.window(1.85, 1.45, -0.1, Math.PI / 2, { w: 0.6, h: 0.6, shutter: 0x8a3b1f });
      b.chimney(-1.0, r.roofAt(-1.0) - 0.5, -0.6, 1.5, { rate: 0.9 });
      // Zunftschild: Kupferkessel
      b.box('plain', 0.62, 0.5, 0.05, -0.8, 2.3, 1.54, { c: 0xeee6cf }); b.ball('plain', 0.15, -0.8, 2.52, 1.57, { sz: 0.3, c: 0xc17a3a, detail: 1 }); b.box('plain', 0.1, 0.1, 0.05, -0.8, 2.66, 1.57, { c: 0xc17a3a });
    });
    // Vordach an der Seite mit der Brennblase
    for (const [x, z] of [[2.85, 0.35], [2.85, -1.7]]) b.box('wood', 0.14, 2.5, 0.14, x, 0, z, { c: 0x4a3323 });
    b.add('roof', new THREE.BoxGeometry(2.2, 0.12, 2.3), { x: 1.95, y: 2.52, z: -0.7, rz: -0.16, c: 0x64584e });
    b.box('stone', 2.0, 0.12, 3.9, 1.95, -0.04, 0.15, { c: 0x8f8a80 });
    b.woodpile(1.9, 0.08, -1.2, 0, 5, 0.5);
    still(b, 1.5, 0.08, 1.3, 0);
    // Flaschenbord, Sirupkrüge, Holz
    b.box('wood', 1.3, 0.06, 0.4, -1.0, 0.75, 1.75, { c: 0x7d6044 }); for (const x of [-1.55, -0.45]) b.box('wood', 0.07, 0.75, 0.36, x, 0, 1.75, { c: 0x5a4330 });
    bottles(b, -1.4, 0.81, 1.68, 5);
    for (const [x, z] of [[0.55, 1.85], [0.2, 2.1]]) { b.cyl('plain', 0.17, 0.2, 0.36, x, 0, z, { c: 0x5b1f55, seg: 9 }); b.cyl('plain', 0.08, 0.12, 0.12, x, 0.36, z, { c: 0x4a1a45, seg: 8 }); }
    b.woodpile(-2.9, 0, -0.6, Math.PI / 2, 6, 0.5);
  };
  // Einbau: Brennkessel unter einem Vordach an der Hauswand
  Models.ANNEX.brennerei = b => {
    for (const x of [-1.3, 1.3]) b.box('wood', 0.13, 2.4, 0.13, x, -0.3, 1.2, { c: 0x4a3323 });
    b.add('roof', new THREE.BoxGeometry(3.0, 0.12, 1.6), { y: 2.2, z: 0.62, rx: 0.24, c: 0x64584e });
    b.box('stone', 2.8, 0.3, 1.3, 0, -0.22, 0.65, { c: 0x8f8a80 });
    still(b, -0.55, 0.08, 0.58, 0);
    bottles(b, 0.95, 0.08, 0.95, 3);
  };

  // ------------------------------- Symbole ----------------------------------
  Icons.D.schnaps = g => {
    const gr = g.createLinearGradient(20, 0, 44, 0); gr.addColorStop(0, '#a9c4b6'); gr.addColorStop(0.45, '#f1faf4'); gr.addColorStop(1, '#93b0a2');
    g.fillStyle = gr; g.beginPath(); g.moveTo(20, 58); g.lineTo(20, 32); g.quadraticCurveTo(20, 24, 27, 21); g.lineTo(27, 11); g.lineTo(37, 11); g.lineTo(37, 21); g.quadraticCurveTo(44, 24, 44, 32); g.lineTo(44, 58); g.closePath(); g.fill();
    g.strokeStyle = '#4d6a5c'; g.lineWidth = 2.5; g.stroke();
    g.fillStyle = '#c9a66b'; g.fillRect(27, 5, 10, 7); g.strokeStyle = '#7a5a2a'; g.lineWidth = 1.5; g.strokeRect(27, 5, 10, 7);
    g.fillStyle = '#f4ecd6'; g.fillRect(22, 34, 20, 15); g.strokeStyle = '#8a6a3a'; g.strokeRect(22, 34, 20, 15);
    g.fillStyle = '#6a2a6a'; for (const [x, y] of [[29, 40], [33, 39], [36, 42], [31, 44], [27, 43]]) { g.beginPath(); g.arc(x, y, 2.2, 0, TAU); g.fill(); }
  };

  // ------------------------------ Instrumente -------------------------------
  const GOLD = 0xd8b24a;
  const INST = {
    harmonika: b => { for (const s of [-1, 1]) { b.box('plain', 0.1, 0.34, 0.2, s * 0.22, 0.86, 0.27, { c: 0x8a1f1f }); b.box('plain', 0.03, 0.26, 0.14, s * 0.28, 0.9, 0.27, { c: 0xf1e7cf }); } for (let i = 0; i < 6; i++) b.box('plain', 0.055, 0.3 - (i % 2) * 0.04, 0.18 - (i % 2) * 0.03, -0.14 + i * 0.056, 0.88 + (i % 2) * 0.02, 0.27, { c: i % 2 ? 0x2a2a2c : 0xd9c79a }); },
    klarinette: b => { b.cyl('plain', 0.024, 0.03, 0.62, 0, 0, 0, { x: 0, y: 1.18, z: 0.4, rx: 0.62, c: 0x1c1a18, seg: 6 }); b.cyl('metal', 0.05, 0.03, 0.08, 0, 0, 0, { x: 0, y: 0.93, z: 0.58, rx: 0.62, c: GOLD, seg: 7 }); },
    hackbrett: b => { b.box('wood', 0.66, 0.06, 0.38, 0, 0.98, 0.44, { c: 0x9a6a3a }); b.box('wood', 0.5, 0.07, 0.3, 0, 0.99, 0.44, { c: 0xc9a66b }); for (let i = 0; i < 5; i++) b.box('metal', 0.56, 0.008, 0.008, 0, 1.065, 0.32 + i * 0.06, { c: 0xd9d9d9 }); b.box('plain', 0.03, 0.4, 0.03, -0.2, 0.6, 0.3, { c: 0x3a2a1c, rz: 0.2 }); b.box('plain', 0.03, 0.4, 0.03, 0.2, 0.6, 0.3, { c: 0x3a2a1c, rz: -0.2 }); },
    tuba: b => { b.add('metal', new THREE.TorusGeometry(0.2, 0.055, 6, 12), { x: 0.02, y: 0.98, z: 0.26, c: GOLD }); b.cyl('metal', 0.06, 0.06, 0.5, -0.2, 0.95, 0.2, { c: GOLD, seg: 7 }); b.cyl('metal', 0.26, 0.07, 0.42, -0.2, 1.42, 0.16, { c: GOLD, seg: 10 }); b.cyl('metal', 0.02, 0.02, 0.3, 0, 0, 0, { x: 0.08, y: 1.36, z: 0.2, rx: 1.1, c: GOLD, seg: 5 }); },
    gstanzl: null,
  };
  const instMesh = k => INST[k] ? Models.partMesh(INST[k]) : null;
  const mugMesh = () => Models.partMesh(b => { b.cyl('plain', 0.07, 0.075, 0.17, 0, -0.66, 0.1, { c: 0xb9b4a8, seg: 8 }); b.box('plain', 0.03, 0.09, 0.03, 0.09, -0.62, 0.1, { c: 0xb9b4a8 }); b.cyl('plain', 0.065, 0.065, 0.03, 0, -0.5, 0.1, { c: 0xf4f0e2, seg: 8 }); });

  // ------------------------------- Figuren ----------------------------------
  Models.LOOKS.musikant = r => ({ shirt: 0xf3eee3, vest: [0xa3242b, 0x2f6b3f, 0x24365a][Math.floor(r() * 3)], pants: 0x3d2c1c, hair: [0x4a3222, 0x2b2019, 0x8a5a2e, 0xb0b0aa][Math.floor(r() * 4)], sock: 0xf1ece0, hat: 0x2f4a33, beard: r() < 0.35 ? 0x4a3222 : 0 });
  Models.LOOKS.festgast = r => ({ shirt: [0xf3eee3, 0xd9c79a, 0x90a9c6, 0xe8d0d0][Math.floor(r() * 4)], vest: [0x6a2a3a, 0x2f4d80, 0x4f5b3b, 0x5a4330, 0x8a3b1f][Math.floor(r() * 5)], pants: [0x2a2a30, 0x4a3828, 0x3a3f4a][Math.floor(r() * 3)],
    hair: [0x4a3222, 0x2b2019, 0x8a5a2e, 0xc9a23a, 0x9a9a94][Math.floor(r() * 5)], sock: 0xe6dfcf, hat: r() < 0.5 ? [0x2b2722, 0x38543b, 0x5a4330][Math.floor(r() * 3)] : 0, beard: r() < 0.2 ? 0x4a3222 : 0 });
  const objs = new Map();   // Id eines Talgasts/Musikanten → { h, inst, mug, y }
  function addLeut(l) {
    const h = Models.human(l.k === 'musi' ? 'musikant' : 'festgast', l.v % 9973, undefined, l), o = { h, inst: null, mug: null, y: null };
    if (l.k === 'musi') { o.inst = instMesh(l.inst); if (o.inst) h.body.add(o.inst); }
    if (l.k !== 'musi' || l.inst === 'gstanzl') { o.mug = mugMesh(); o.mug.visible = false; Models.hold(h,'R',o.mug); }
    Gfx.scene.add(h.root); objs.set(l.id, o);
    return o;
  }
  // Höhe der Bretter, wenn (x, z) auf Tanzboden oder Podium liegt – sonst sehr tief
  function floorY(b, x, z) {
    const o = Gfx.buildingObj(b.id); if (!o || b.prog < 1) return -1e9;
    const a = b.rot * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), dx = x - b.x, dz = z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) > 3.7) return -1e9;
    return lz > -2.5 && lz < 3.98 ? o.y0 + FY : lz <= -2.5 && lz > -4.5 ? o.y0 + PY : lz >= 3.98 && lz < 4.5 && Math.abs(lx) < 1.2 ? o.y0 + 0.19 : -1e9;
  }
  // Haltungen (nach Models.animateHuman): spielen, tanzen, an der Tafel sitzen, zuschauen
  function pose(h, mode, t, id, inst, o) {
    const ph = id * 1.7, beat = t * 7.4;
    if (mode === 'musi') {
      const s = Math.sin(beat + ph);
      h.legR.rotation.x = Math.max(0, s) * 0.22; h.body.rotation.z = Math.sin(beat * 0.5 + ph) * 0.05; h.head.rotation.y = Math.sin(t * 0.8 + ph) * 0.3; h.head.rotation.x = 0.05;
      if (inst === 'harmonika') { h.armL.rotation.x = h.armR.rotation.x = -1.0; h.armL.rotation.z = -0.1 - (0.5 + 0.5 * s) * 0.3; h.armR.rotation.z = 0.1 + (0.5 + 0.5 * s) * 0.3; if (o && o.inst) o.inst.scale.x = 1 + (0.5 + 0.5 * s) * 0.3; }
      else if (inst === 'klarinette') { h.armL.rotation.x = -1.5; h.armR.rotation.x = -1.25; h.armL.rotation.z = -0.5; h.armR.rotation.z = 0.5; h.head.rotation.x = 0.2; h.head.rotation.y = 0; h.body.rotation.x = 0.08 + s * 0.04; }
      else if (inst === 'hackbrett') { h.armL.rotation.x = -0.95 + Math.sin(beat * 2 + ph) * 0.22; h.armR.rotation.x = -0.95 - Math.sin(beat * 2 + ph) * 0.22; h.armL.rotation.z = -0.15; h.armR.rotation.z = 0.15; h.head.rotation.x = 0.3; h.head.rotation.y = 0; }
      else if (inst === 'tuba') { h.armL.rotation.x = -1.2; h.armR.rotation.x = -1.0; h.armL.rotation.z = -0.35; h.armR.rotation.z = 0.3; h.body.rotation.x = -0.08; h.head.rotation.y = 0; }
      else { h.armR.rotation.x = -1.6 + s * 0.3; h.armR.rotation.z = 0.5; h.armL.rotation.x = -0.4; h.head.rotation.x = -0.25; h.body.position.y = Math.abs(s) * 0.03; }
    } else if (mode === 'tanz') {
      const s = Math.sin(beat + ph);
      h.body.position.y = Math.abs(s) * 0.09; h.legL.rotation.x = s * 0.45; h.legR.rotation.x = -s * 0.45;
      h.armL.rotation.x = -1.35; h.armL.rotation.z = -0.55; h.armR.rotation.x = id % 2 ? -2.6 : -1.2; h.armR.rotation.z = 0.5; h.head.rotation.y = 0; h.head.rotation.x = -0.08; h.body.rotation.x = 0.03;
    } else if (mode === 'sitz') {
      const s = Math.sin(t * 1.1 + ph), drink = s > 0.72;
      h.legL.rotation.x = h.legR.rotation.x = -1.42; h.body.position.y = -0.38; h.body.rotation.x = 0.1;
      h.armL.rotation.x = -0.9; h.armR.rotation.x = drink ? -2.0 : -0.95; h.armR.rotation.z = drink ? 0.25 : 0.1; h.head.rotation.x = drink ? -0.25 : 0.05; h.head.rotation.y = drink ? 0 : Math.sin(t * 0.6 + ph) * 0.5;
    } else if (mode === 'steh') {
      const s = Math.sin(beat + ph);
      h.armL.rotation.x = h.armR.rotation.x = -1.15; h.armL.rotation.z = -0.25 + Math.max(0, s) * 0.35; h.armR.rotation.z = 0.25 - Math.max(0, s) * 0.35; h.body.position.y = Math.abs(s) * 0.025;   // klatscht im Takt
    }
  }
  // Paartanz: beide drehen sich um die Mitte des Paars (cx, cz), Blick zueinander
  function spin(root, cx, cz, slot, t, y) {
    const a = t * 1.9 * ((slot >> 1) % 2 ? -1 : 1) + (slot >> 1) * 1.3 + (slot & 1 ? Math.PI : 0);
    root.position.set(cx + Math.sin(a) * 0.42, y, cz + Math.cos(a) * 0.42); root.rotation.y = a + Math.PI;
  }

  // ------------------------------ Festschmuck -------------------------------
  let decor = null;   // { id, b, parts: [Tafeln, Girlanden, Fahnen, Feuerkörbe], fires: [[x, y, z]] }
  const PENNANT = [0xb8322a, 0xf1ebe0, 0x2f5d8a, 0xe8b23a, 0x2f6b3f];
  function buildDecor(f, b) {
    const o = Gfx.buildingObj(b.id), y0 = o ? o.y0 : Terrain.h(b.x, b.z), boden = f.vk === 'boden', oz = boden ? 0 : BUILDINGS[b.type].size[1] / 2 + 6;
    const hl = (lx, lz) => { const w = Sim.localToWorld(b, lx, lz); return Terrain.h(w[0], w[1]) - y0; };
    const g = new THREE.Group(), fires = [];
    g.position.set(b.x, y0, b.z); g.rotation.y = b.rot * Math.PI / 2;
    const part = fn => { const m = Models.partMesh(fn); g.add(m); return m; };
    // 1 · zwei lange Tafeln mit Bänken, Krügen, Brettln und Flaschen
    const tafel = part(m => {
      for (const s of [-1, 1]) m.at(s * 5.0, hl(s * 5.0, oz + 0.2), oz + 0.2, 0, () => {
        m.box('wood', 0.78, 0.07, 6.3, 0, 0.72, 0, { c: 0x9a7650 }); m.box('plain', 0.5, 0.012, 6.0, 0, 0.792, 0, { c: s > 0 ? 0xeee6d6 : 0xf1e7cf });
        for (const z of [-2.6, 0, 2.6]) { m.box('wood', 0.6, 0.72, 0.09, 0, 0, z, { c: 0x5a4330 }); }
        for (const x of [-0.6, 0.6]) { m.box('wood', 0.3, 0.06, 6.3, x, 0.42, 0, { c: 0x7d6044 }); for (const z of [-2.7, 0, 2.7]) m.box('wood', 0.26, 0.42, 0.08, x, 0, z, { c: 0x5a4330 }); }
        const r = mulberry32(s > 0 ? 31 : 47);
        for (let i = 0; i < 9; i++) { const z = -2.7 + i * 0.68, x = (r() - 0.5) * 0.4; m.cyl('plain', 0.06, 0.065, 0.15, x, 0.8, z, { c: 0xb9b4a8, seg: 7 }); if (i % 3 === 0) { m.cyl('wood', 0.2, 0.2, 0.03, -x, 0.8, z + 0.3, { c: 0x6b4c30, seg: 9 }); m.cyl('plain', 0.13, 0.13, 0.07, -x, 0.83, z + 0.3, { c: 0xf0c95a, seg: 9 }); } if (i % 4 === 1) { m.cyl('plain', 0.045, 0.05, 0.2, -x * 0.5, 0.8, z + 0.25, { c: 0xdfe9e2, seg: 6 }); m.cyl('plain', 0.02, 0.03, 0.08, -x * 0.5, 1.0, z + 0.25, { c: 0xdfe9e2, seg: 5 }); } }
      });
    });
    // 2 · Girlanden mit Wimpeln zwischen den Masten (am Gasthaus bringt das Fest seine Masten mit)
    const px = boden ? 3.62 : 3.9, z0 = boden ? -2.5 : oz - 2.9, z1 = boden ? 3.85 : oz + 3.9, top = (x, z) => boden ? FY + 3.5 : hl(x, z) + 3.6;
    const girl = part(m => {
      if (!boden) for (const s of [-1, 1]) for (const z of [z0, z1]) { const y = hl(s * px, z); m.cyl('wood', 0.06, 0.08, 3.9, s * px, y - 0.3, z, { c: 0x6b4c30, seg: 6 }); m.ball('plain', 0.1, s * px, y + 3.65, z, { c: GOLD, detail: 0 }); }
      const line = (ax, az, bx, bz, n, sag) => {
        let prev = null;
        for (let i = 0; i <= n; i++) {
          const t = i / n, x = lerp(ax, bx, t), z = lerp(az, bz, t), y = lerp(top(ax, az), top(bx, bz), t) - Math.sin(t * Math.PI) * sag, p = [x, y, z];
          if (prev) m.beam('plain', prev, p, 0.025, { c: 0x3a2a1c });
          if (i > 0 && i < n) m.add('plain', new THREE.ConeGeometry(0.13, 0.3, 3), { x, y: y - 0.17, z, rx: Math.PI, ry: Math.atan2(bx - ax, bz - az), sz: 0.12, c: PENNANT[i % PENNANT.length] });
          prev = p;
        }
      };
      line(-px, z1, px, z1, 12, 0.55); line(-px, z0, -px, z1, 10, 0.5); line(px, z0, px, z1, 10, 0.5); line(-px, z0, px, z1, 14, 0.75); line(px, z0, -px, z1, 14, 0.75);
      if (!boden) line(-px, z0, px, z0, 12, 0.55);
    });
    // 3 · Fahnen am Zugang und Laternen an der vorderen Girlande
    const fahnen = part(m => {
      for (const s of [-1, 1]) {
        const x = s * 5.7, z = z1 + 0.5, y = hl(x, z);
        m.cyl('wood', 0.05, 0.08, 5.6, x, y - 0.3, z, { c: 0xe9e2cf, seg: 6 }); m.ball('plain', 0.1, x, y + 5.35, z, { c: GOLD, detail: 0 });
        for (let i = 0; i < 6; i++) m.box('plain', 0.62, 0.36, 0.03, x + s * 0.36, y + 2.9 + i * 0.36, z, { c: i % 2 ? 0x2f5d8a : 0xf1ebe0 });
      }
      for (let i = 1; i < 12; i += 2) { const t = i / 12, x = lerp(-px, px, t), y = top(0, z1) - Math.sin(t * Math.PI) * 0.55 - 0.5; m.box('fire', 0.16, 0.2, 0.16, x, y, z1, {}); m.box('metal', 0.2, 0.04, 0.2, x, y + 0.2, z1, { c: 0x2a2a2c }); }
    });
    // 4 · Feuerkörbe (brennen nur während des Fests, wenn Holz da ist)
    const korb = part(m => {
      for (const s of [-1, 1]) {
        const x = s * 4.4, z = z1 + 1.3, y = hl(x, z);
        for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; m.beam('metal', [x + Math.sin(a) * 0.4, y, z + Math.cos(a) * 0.4], [x + Math.sin(a) * 0.12, y + 0.85, z + Math.cos(a) * 0.12], 0.05, { c: 0x26262a }); }
        m.cyl('metal', 0.34, 0.2, 0.3, x, y + 0.8, z, { c: 0x2a2a2c, seg: 8 }); m.ball('fire', 0.26, x, y + 1.08, z, { sy: 0.7, detail: 0 });
        const w = Sim.localToWorld(b, x, z); fires.push([w[0], y0 + y + 1.2, w[1]]);
      }
    });
    Gfx.scene.add(g);
    return { id: f.id, b: b.id, vk: f.vk, g, parts: [tafel, girl, fahnen, korb], fires };
  }
  function dropDecor() { if (decor) { Gfx.drop(decor.g); decor = null; } }
  Gfx.hooks.reset.push(() => { for (const o of objs.values()) Gfx.drop(o.h.root); objs.clear(); dropDecor(); stamped.clear(); Sound.setBand(null); });
  Bus.on('building:remove', b => { if (decor && decor.b === b.id) dropDecor(); stamped.delete(b.id); });

  // -------------------------------- Klänge ----------------------------------
  Sound.FX.juchzer = (k = 1) => { const { tone, now, sfx } = Sound.kit, t = now(), f = 520 + Math.random() * 180; tone('triangle', f, t, 0.02, 0.22, 0.09 * k, sfx, { to: f * 1.9, glide: 0.18, rev: true }); tone('triangle', f * 1.9, t + 0.2, 0.01, 0.3, 0.08 * k, sfx, { to: f * 1.5, rev: true }); };
  Sound.FX.prost = (k = 1) => { const { tone, now, sfx } = Sound.kit, t = now(); for (let i = 0; i < 2; i++) { tone('sine', 2600 + i * 420 + Math.random() * 200, t + i * 0.07, 0.002, 0.25, 0.07 * k, sfx); tone('sine', 5200 + i * 600, t + i * 0.07, 0.002, 0.12, 0.03 * k, sfx); } };
  Sound.FX.tusch = (k = 1) => { const { tone, now, sfx } = Sound.kit, t = now(); for (const [m, d] of [[55, 0], [62, 0], [67, 0], [71, 0], [62, 0.32], [67, 0.32], [74, 0.32], [79, 0.32]]) tone('sawtooth', 440 * Math.pow(2, (m - 69) / 12), t + d, 0.02, d ? 0.9 : 0.28, 0.05 * k, sfx, { rev: true }); };
  Sound.FX.klatschen = (k = 1) => { const { noise, now } = Sound.kit, t = now(); for (let i = 0; i < 3; i++) noise(t + i * 0.16 + Math.random() * 0.03, 0.04, 'bandpass', 1500 + Math.random() * 600, 1.2, 0.12 * k); };
  const at = f => { const b = f && Sim.getB(f.b); return b ? Sim.gaudi.spot(f, 'musi', 2) || [b.x, b.z] : null; };
  Bus.on('fest:start', f => { const p = at(f); if (p && f.art !== 'abend') Sound.playAt('tusch', p[0], p[1], 220); });
  Bus.on('fest:end', (f, r) => { if (Sim.S.mode === 'menu' || r.art === 'abend') return; Sound.play(r.note === 'rauschend' || r.note === 'gelungen' ? 'goal' : 'error'); });
  let coinT = 0;
  Bus.on('gaudi:paid', (l, n) => { if (Sim.S.mode === 'menu') return; UI.floater(`+${n} ${UI.ic('taler')}`, l.x, l.z); if (GfxCore.U.uTime.value - coinT > 0.4) { coinT = GfxCore.U.uTime.value; Sound.playAt('coin', l.x, l.z, 130); } });

  // ------------------------------ Bild für Bild -----------------------------
  const stamped = new Set();
  let fxT = 0, fireAcc = 0;
  function stamp(b) { for (let x = -5.6; x <= 5.6; x += 0.8) for (let z = -3; z <= 5; z += 0.8) { if (Math.abs(x) < 3.9 && z < 4) continue; const w = Sim.localToWorld(b, x, z); for (let i = 0; i < 4; i++) GfxWorld.trample(w[0], w[1]); } }
  Gfx.hooks.update.push((S, dt, night) => {
    const g = S.gaudi; if (!g) return;
    const time = GfxCore.U.uTime.value, f = g.fest, live = f && f.phase === 'fest' ? f : null, fb = f && Sim.getB(f.b);
    const floors = S.buildings.filter(b => b.type === 'tanzboden' && b.prog >= 1);
    for (const b of floors) if (!stamped.has(b.id)) { stamped.add(b.id); stamp(b); }
    const yAt = (x, z) => { let y = Terrain.h(x, z); for (const b of floors) if (Math.abs(x - b.x) < 8 && Math.abs(z - b.z) < 8) y = Math.max(y, floorY(b, x, z)); return y; };
    // Leute aus dem Tal
    for (const l of g.leut) {
      const o = objs.get(l.id) || addLeut(l), h = o.h;
      h.root.visible = l.st !== 'wart';
      if (!h.root.visible) continue;
      const y = yAt(l.x, l.z), walking = l.anim === 'walk';
      o.y = o.y === null ? y : lerp(o.y, y, Math.min(1, dt * 9));
      h.root.position.set(l.x, o.y, l.z); h.root.rotation.y = angLerp(h.root.rotation.y, l.hd, Math.min(1, dt * 9));
      Models.animateHuman(h, walking ? 'walk' : 'idle', dt, null, l.run ? 1.5 : 0.9);
      if (o.mug) o.mug.visible = l.anim === 'sitz' || (l.k === 'musi' && l.anim === 'musi');
      if (walking) { if (o.inst) { h.armL.rotation.x = -0.9; h.armR.rotation.x = -0.9; o.inst.scale.x = 1; } continue; }
      pose(h, l.anim, time, l.id, l.inst, o);
      if (l.anim === 'tanz' && live) { const p = G.spot(live, 'tal', l.s); if (p && p[2] === 'tanz') spin(h.root, p[3], p[4], l.s + 12, time, o.y + h.body.position.y * 0); }
    }
    if (objs.size > g.leut.length) for (const [id, o] of objs) if (!g.leut.some(l => l.id === id)) { Gfx.drop(o.h.root); objs.delete(id); }
    // Bewohner: auf die Bretter heben, Instrument in die Hand, Haltung
    if (floors.length || f) for (const a of S.agents) {
      const h = Gfx.agentObj(a.id); if (!h || !h.root.visible) continue;
      const d = a.duty && a.duty.k === 'fest' ? a.duty : null;
      if (floors.length) { const y = yAt(a.x, a.z); if (y > h.root.position.y) h.root.position.y = y; }
      const musi = !!d && d.r === 'musi' && a.anim === 'musi';
      if (h.gdInst && h.gdInst.k !== (musi ? d.i : null)) { if (h.gdInst.m) { h.body.remove(h.gdInst.m); Gfx.drop(h.gdInst.m); } h.gdInst = null; }
      if (musi && !h.gdInst) { const m = instMesh(d.i); if (m) h.body.add(m); h.gdInst = { k: d.i, m }; }
      if (!d) continue;
      if (a.anim === 'musi' || a.anim === 'tanz' || a.anim === 'sitz' || a.anim === 'steh') pose(h, a.anim, time, a.id, d.i, h.gdInst && { inst: h.gdInst.m });
      if (a.anim === 'tanz' && live) { const p = G.spot(live, 'res', d.s); if (p && p[2] === 'tanz') spin(h.root, p[3], p[4], d.s, time, h.root.position.y); }
    }
    // Festschmuck: wächst beim Aufbau, verschwindet beim Abbau
    const show = f && fb && f.art !== 'abend' && f.vk !== 'stube' && (f.phase === 'aufbau' || f.phase === 'fest' || f.phase === 'abbau');
    if (decor && (!show || decor.id !== f.id || decor.b !== f.b || decor.vk !== f.vk)) dropDecor();
    if (show) {
      if (!decor) decor = buildDecor(f, fb);
      const def = FESTE[f.art];
      let p = 1;
      if (f.phase === 'aufbau') { let h = S.clock - (f.von - def.aufbau); if (h < -12) h += 24; p = (f.bau || 0) >= 90 ? 1 : clamp(h / Math.max(0.1, def.aufbau), 0, 1); }
      else if (f.phase === 'abbau') p = 1 - clamp((f.abT || 0) / 45, 0, 1);
      decor.parts[0].visible = p > 0.2; decor.parts[1].visible = p > 0.5; decor.parts[2].visible = p > 0.8;
      const burn = !!live && f.holz > 0; decor.parts[3].visible = !!live || p > 0.9;
      decor.parts[3].children.forEach(m => { if (m.material === Models.M.fire) m.visible = burn; });
      if (burn) {
        const cam = Gfx.Cam; fireAcc += dt * 9;
        while (fireAcc >= 1) { fireAcc--; const q = decor.fires[Math.floor(Math.random() * decor.fires.length)]; if (Math.hypot(q[0] - cam.x, q[2] - cam.z) > cam.dist * 1.6 + 60) continue;
          Gfx.emit(q[0] + (Math.random() - 0.5) * 0.3, q[1], q[2] + (Math.random() - 0.5) * 0.3, { life: 0.5 + Math.random() * 0.5, vx: (Math.random() - 0.5) * 0.4, vy: 1.3 + Math.random(), vz: (Math.random() - 0.5) * 0.4, s0: 0.4, s1: 0.1, a: 0.75, r: 30, g: 11 + Math.random() * 6, b: 2, wind: 0.3 });
          if (Math.random() < 0.3) Gfx.emit(q[0], q[1] + 0.3, q[2], { life: 1.2 + Math.random(), vx: (Math.random() - 0.5), vy: 1.6 + Math.random() * 2, vz: (Math.random() - 0.5), s0: 0.08, s1: 0.03, a: 1, r: 60, g: 26, b: 5, drag: 0.5, wind: 1.2 }); }
      }
    }
    // Musik: Besetzung und Ort an den Klang melden (dort entscheidet die Entfernung über die Lautstärke)
    const band = live && live.mus ? G.band() : [];
    if (Sound.hold) { /* Prüfskripte halten die Besetzung fest (tools/probe-gaudi.mjs) */ }
    else if (band.length && fb) { const p = live.vk === 'stube' ? [fb.x, fb.z] : G.spot(live, 'musi', 2); Sound.setBand({ on: true, instr: band, x: p[0], z: p[1], muffled: live.vk === 'stube', piece: live.id + (live.art === 'kirchweih' ? 0 : 1) }); }
    else Sound.setBand(null);
    // Juchzer, Klatschen, Anstoßen
    if (live && fb && S.mode !== 'menu') { fxT -= dt; if (fxT <= 0) { fxT = 2.5 + Math.random() * 6; const r = Math.random(); Sound.playAt(band.length && r < 0.45 ? 'juchzer' : r < 0.75 ? 'prost' : 'klatschen', fb.x, fb.z, 120); } }
  });
  Gfx.hooks.pick.push((ray, test, sphereT, big) => {
    const g = Sim.S.gaudi; if (!g) return;
    for (const l of g.leut) { const o = objs.get(l.id); if (o && o.h.root.visible) test(sphereT(ray, o.h.root.position.x, o.h.root.position.y + 1.1, o.h.root.position.z, 1.0 * big) - 3, 'gdleut', l); }
  });

  // ------------------------------ Oberfläche -------------------------------
  const D = { art: 'tanz', in: 0, tafel: 1, schnaps: false, musi: 0, open: false };   // Entwurf im Planungsfenster (nur Oberfläche)
  const short = k => RES[k].name.replace(/ \(.*/, '');
  const uhr = h => `${Math.floor(h)}${h % 1 ? ':' + String(Math.round(h % 1 * 60)).padStart(2, '0') : ''} Uhr`;
  const tag = (S, day) => day === S.day ? 'heute' : day === S.day + 1 ? 'morgen' : `in ${day - S.day} Tagen`;
  const NOTE = { rauschend: 'rauschend', gelungen: 'gelungen', maessig: 'mäßig', blamabel: 'blamabel', verregnet: 'verregnet', abgebrochen: 'abgebrochen' };
  const musikText = p => p <= 0 ? 'keine Musik' : p < 15 ? 'dünn' : p < 24 ? /*t*/'ordentlich' : /*t*/'satt';
  const instList = l => l.length ? l.map(k => GB.instr[k]).join(', ') : 'niemand';
  function moralRows(S) {
    const m = G.moral();
    return `<div class="row"><span>Arbeitsmoral</span>${UI.bar(m.wert, m.wert < 85 ? 'low' : '')}</div>
      <div class="row sm"><span>${m.kater > 0.02 ? `Kater ${Math.round(m.kater * 100)} %` : 'kein Kater'} · ${m.schlendrian > 0.02 ? `Schlendrian ${Math.round(m.schlendrian * 100)} %` : 'kein Schlendrian'}</span><b>${m.wert} %</b></div>`;
  }
  function gewohntText(S) {
    const m = G.moral();
    return m.gewohnt < 0.5 ? 'Die Leute freuen sich auf das nächste Fest.' : m.gewohnt < GB.gewohntFrei ? 'Es wurde erst gefeiert – ein weiteres Fest wirkt schon etwas schwächer.' : m.schlendrian < 0.3 ? 'Es wird oft gefeiert: Die Wirkung lässt nach, der Schlendrian schleicht sich ein.' : 'Zu viel Gaudi! Die Leute bummeln und erwarten das nächste Fest. Ein paar Tage Enthaltsamkeit helfen.';
  }
  function festStatus(S, f) {
    const def = FESTE[f.art], name = G.nameOf(f), g = S.gaudi;
    if (f.phase === 'geplant') return `<div class="status">${name}: angesetzt für <b>${tag(S, f.day)}</b>, Beginn ${uhr(f.von)} (Aufbau ab ${uhr(f.von - def.aufbau)}).</div>
      <div class="row sm"><span>Tafel „${GB.tafel[f.opt.tafel].name}“${f.opt.schnaps ? ' mit Schnaps' : ''}${f.opt.musi ? ` · ${f.opt.musi} Musikanten aus dem Tal` : ''}</span></div>
      <button class="btn wide" data-act="gdCancel">Fest absagen${f.paid ? ` (${UI.ic('taler')} ${f.paid} zurück)` : ''}</button>`;
    if (f.phase === 'aufbau') return `<div class="status">${name}: Es wird aufgebaut – Beginn ${uhr(f.von)}.</div><div class="row"><span>Unterwegs aus dem Tal</span><b>${g.leut.filter(l => l.st !== 'da').length} / ${g.leut.length}</b></div><button class="btn wide" data-act="gdCancel">Fest absagen</button>`;
    if (f.phase === 'fest') { const band = G.band();
      return `<div class="status">${name}: ${f.art === 'abend' ? 'Die Musik spielt zum Feierabend.' : 'Das Fest ist in vollem Gang!'}</div>
        <div class="row"><span>Musik</span><b style="text-align:right">${band.length ? instList(band) : 'keine'}</b></div>
        ${f.art === 'abend' ? '' : `<div class="row"><span>Gäste aus dem Tal</span><b>${f.kamen || 0}</b></div><div class="row"><span>${UI.ic('taler')} Kasse</span><b>${f.kasse || 0}</b></div><div class="row"><span>Tafel</span>${UI.bar((f.tafel ? f.tafel.q : 0) * 100, f.tafel && f.tafel.q < 0.3 ? 'low' : '')}</div>`}
        <div class="row"><span>Dauer</span>${UI.bar(clamp(f.h / f.dauer, 0, 1) * 100)}</div>
        <button class="btn wide" data-act="gdCancel">${f.art === 'abend' ? 'Musik beenden' : 'Fest abbrechen'}</button>`; }
    return `<div class="status">${name}: Die Tafel wird abgebaut.</div>`;
  }
  function planPanel(S) {
    const g = S.gaudi, f = G.fest();
    let h = '';
    if (f && f.phase !== 'abbau') return festStatus(S, f);
    if (f) h += festStatus(S, f);
    const arts = Object.keys(FESTE).filter(k => !FESTE[k].intern), winter = S.season === 'winter';
    if (!arts.includes(D.art)) D.art = 'tanz';
    const o = { in: D.in, tafel: D.tafel, schnaps: D.schnaps, musi: D.musi }, pv = G.preview(D.art, o), why = G.block(D.art, o);
    if (!pv) return h;
    const take = Object.keys(pv.tafel.take).map(k => `${UI.ic(k)} ${pv.tafel.take[k]}`).join(' ') || '<span class="bad">nichts da</span>';
    h += `<div class="row big"><span>Fest ansetzen</span></div>
      <div class="row"><div class="seg">${arts.map(k => `<button class="${D.art === k ? 'on' : ''}" data-act="gdArt_${k}" title="${G.block(k, { in: 1 }) || ''}">${winter && FESTE[k].winter ? FESTE[k].winter : FESTE[k].name}</button>`).join('')}</div></div>
      <div class="row"><span>Wann</span><div class="seg">${[0, 1, 2, 3].map(n => `<button class="${D.in === n ? 'on' : ''}" data-act="gdIn_${n}">${n === 0 ? 'Heute' : n === 1 ? 'Morgen' : `+${n} T.`}</button>`).join('')}</div></div>
      <div class="row sm"><span>Beginn ${uhr(pv.von)}, Aufbau ${Oberflaeche.num(FESTE[D.art].aufbau)} Stunden vorher · ${pv.vk === 'boden' ? 'am Tanzboden' : pv.vk === 'wirt' ? 'vor dem Gasthaus' : 'in der Stube'}</span></div>
${UI.seiten.klapp('fest-tafel', `Tafel und Musik <small>${GB.tafel[D.tafel].name}${D.schnaps ? ' · Schnaps' : ''}${D.musi ? ` · ${D.musi} Musikanten` : ''}</small>`, `
      <div class="row"><span>Tafel</span><div class="seg">${GB.tafel.map((t, i) => `<button class="${D.tafel === i ? 'on' : ''}" data-act="gdTafel_${i}">${t.name}</button>`).join('')}</div></div>
      <div class="row sm"><span>Aufgetragen wird</span><b style="text-align:right">${take}</b></div>
      <div class="row"><span>${UI.ic('schnaps')} Schnaps</span><div class="seg"><button class="${D.schnaps ? 'on' : ''}" data-act="gdSchnaps1">Ja${D.schnaps ? ` (${pv.schnaps} / ${pv.schnapsSoll})` : ''}</button><button class="${D.schnaps ? '' : 'on'}" data-act="gdSchnaps0">Nein</button></div></div>
      <div class="row"><span>Musikanten aus dem Tal</span><div class="seg">${[0, 1, 2, 3, 4].map(n => `<button class="${D.musi === n ? 'on' : ''}" data-act="gdMusi_${n}">${n}</button>`).join('')}</div></div>
      <div class="row sm"><span>Musik (${musikText(pv.musik)}): ${instList(pv.band)}</span></div>`)}
      <div class="row"><span>Gäste aus dem Tal</span><b>etwa ${pv.gaeste}</b></div>
      <div class="row sm"><span>${UI.ic('bretter')} Brennholz ${pv.holz} / ${pv.holzSoll}${pv.kosten ? ` · Musikanten ${UI.ic('taler')} ${pv.kosten}` : ''}</span></div>
      <div class="row sm"><span>Wetter: ${pv.wetter.text}</span></div>
      ${why ? `<div class="status bad">${why}</div>` : ''}
      <button class="btn gold wide" data-act="gdPlan" ${why ? 'disabled' : ''}>${pv.name} ansetzen${pv.kosten ? ` (${UI.ic('taler')} ${pv.kosten})` : ''}</button>`;
    return h;
  }
  function common(S) {
    const g = S.gaudi, ms = G.milestone(), last = g.last;
    return `${last ? `<div class="row sm"><span>Letztes Fest: ${last.name}</span><b>${NOTE[last.note]} (${last.score})</b></div>` : ''}
      ${moralRows(S)}<div class="hint">${gewohntText(S)}</div>
      <div class="row"><span>Ruf der Alm</span><b>${ms.def ? ms.def.name : 'noch unbekannt'}</b></div>${ms.next ? `<div class="row sm"><span>ab Ruf ${ms.next.ab}: „${ms.next.name}“</span><b>${ms.ruf.toFixed(0)} / ${ms.next.ab}</b></div>` : ''}`;
  }
  UI.ext.info.tanzboden = (b, S) => {
    if (!S.gaudi) return '';
    if (!Sim.usable(b)) return '<div class="status bad">Die Bretter sind hin – erst reparieren, dann tanzen.</div>';
    const mu = G.musicians(), hb = G.hireBlock(2), tal = mu.tal.length, f = G.fest(), busy = f && f.phase !== 'abbau';
    return `${UI.seite('fest', planPanel(S))}${UI.seite('musik', `
      <div class="row big"><span>Musik</span></div>
      <div class="row sm"><span>Eigene Musikanten</span><b style="text-align:right">${mu.talente.map(t => `${esc(t.name)} (${GB.instr[t.inst]})`).join(', ') || 'niemand'}</b></div>
      <div class="row"><span>Feierabendmusik</span><div class="seg"><button class="${b.musi ? 'on' : ''}" data-act="gdAbend1">An</button><button class="${b.musi ? '' : 'on'}" data-act="gdAbend0">Aus</button></div></div>
      ${busy ? '' : `<button class="btn wide" data-act="gdHire" ${hb ? 'disabled' : ''} title="${hb}">${tal ? `${tal} Musikanten sind verpflichtet` : `Zwei Musikanten für heute Abend holen (${UI.ic('taler')} ${G.hireCost(2)})`}</button>`}
      ${common(S)}
      <div class="hint">Feste bringen Ruf, Gäste aus dem Tal und Taler und stillen das Bedürfnis „Feiern“. Wer bis spät feiert und Schnaps trinkt, hat am nächsten Tag einen Kater – und wer zu oft feiert, dem reißt der Schlendrian ein.</div>`, 'Musik')}`;
  };
  const chain = (type, fn) => { const prev = UI.ext.info[type]; UI.ext.info[type] = (b, S) => (prev ? prev(b, S) || '' : '') + (fn(b, S) || ''); };
  chain('wirtshaus', (b, S) => {
    if (!S.gaudi || !Sim.usable(b)) return '';
    const tb = S.buildings.find(q => q.type === 'tanzboden' && Sim.usable(q)), f = G.fest(), fr = S.guests.filter(q => q.stay).length;
    let h = `<div class="row big"><span>Feste und Gaudi</span></div>`;
    if (fr) h += `<div class="row"><span>Sommerfrischler im Haus</span><b>${fr}</b></div>`;
    if (tb && S.season !== 'winter') h += `${f ? festStatus(S, f) : ''}<button class="btn wide" data-act="goto:${tb.id}">Feste setzt du am Tanzboden an</button>`;
    else if (f && f.phase !== 'abbau' || D.open) h += planPanel(S) + (f && f.phase !== 'abbau' ? '' : '<button class="btn wide" data-act="gdOpen">Planung schließen</button>');
    else h += `<button class="btn wide" data-act="gdOpen">${S.season === 'winter' ? 'Stubenmusi ansetzen …' : 'Fest vor dem Gasthaus ansetzen …'}</button>`;
    return UI.seite('fest', h + common(S));
  });
  UI.ext.info.brennerei = (b, S) => {
    if (!S.gaudi) return '';
    const B = GB.brenn, keep = S.gaudi.keepSirup;
    return `<div class="row"><span>${UI.ic('schnaps')} Schnaps im Vorrat</span><b>${Math.floor(S.res.schnaps || 0)}</b></div>
      <div class="row"><span>${UI.ic('sirup')} Sirup · ${UI.ic('bretter')} Brennholz</span><b>${Math.floor(S.res.sirup)} · ${Math.floor(S.res.bretter)}</b></div>
      <div class="row"><span>Sirup zurückhalten</span><div class="seg">${[0, 2, 6, 12].map(n => `<button class="${keep === n ? 'on' : ''}" data-act="gdKeep_${n}">${n}</button>`).join('')}</div></div>
      <div class="hint">Aus ${B.sirup} Flaschen Holundersirup und ${B.holz === 1 ? 'einem Brett' : B.holz + ' Brettern'} Brennholz wird eine Flasche Schnaps – der Händler zahlt ${BALANCE.prices.schnaps} Taler, im Gasthaus bringt sie ${Sim.gaeste ? Sim.gaeste.price('schnaps') : BALANCE.prices.schnaps}. So viel Sirup, wie du zurückhältst, bleibt für Handel, Küche und Gasthaus. Im Herbst brennt der Brenner auch Vogelbeeren, wenn der Sirup ausgeht.</div>`;
  };
  for (const k of Object.keys(FESTE)) UI.ext.act['gdArt_' + k] = () => { D.art = k; };
  for (const n of [0, 1, 2, 3]) UI.ext.act['gdIn_' + n] = () => { D.in = n; };
  for (const n of [0, 1, 2]) UI.ext.act['gdTafel_' + n] = () => { D.tafel = n; };
  for (const n of [0, 1, 2, 3, 4]) UI.ext.act['gdMusi_' + n] = () => { D.musi = n; };
  for (const n of [0, 2, 6, 12]) UI.ext.act['gdKeep_' + n] = () => G.setKeepSirup(n);
  UI.ext.act.gdSchnaps1 = () => { D.schnaps = true; }; UI.ext.act.gdSchnaps0 = () => { D.schnaps = false; };
  UI.ext.act.gdOpen = () => { D.open = !D.open; };
  UI.ext.act.gdPlan = (sel, S) => { const f = G.plan(D.art, { in: D.in, tafel: D.tafel, schnaps: D.schnaps, musi: D.musi }); if (f) { Sound.play('produce'); UI.toast(`${G.nameOf(f)} ist für ${tag(S, f.day)} angesetzt – Beginn ${uhr(f.von)}.`, 'good'); D.open = false; } else Sound.play('error'); };
  UI.ext.act.gdCancel = () => { if (G.cancel()) UI.toast('Das Fest ist abgesagt.'); else Sound.play('error'); };
  UI.ext.act.gdHire = () => { const n = G.hire(2); if (n) { Sound.play('coin'); UI.toast(`${n} Musikanten aus dem Tal sind verpflichtet – sie steigen den Saumpfad herauf und spielen heute nach Feierabend auf.`, 'good'); } else Sound.play('error'); };
  UI.ext.act.gdAbend1 = sel => G.setEvening(sel.ref.id, true); UI.ext.act.gdAbend0 = sel => G.setEvening(sel.ref.id, false);
  if (Sim.gaeste) UI.ext.act.ausschank_schnaps = () => Sim.gaeste.setServe('schnaps', !Sim.gaeste.serves('schnaps'));
  // Bewohner: Talent, Kater, Arbeitsmoral (erst, wenn Gaudi im Spiel ist)
  UI.ext.agent.push((a, S) => {
    if (!S.gaudi) return '';
    const inPlay = S.unlocked.includes('tanzboden') || S.buildings.some(b => b.type === 'tanzboden' || b.type === 'brennerei') || Sim.stat('gaudi.feste') > 0, k = G.kater(a.id), m = G.moral(), t = G.talent(a);
    if (!inPlay && k <= 0.02 && m.wert >= 100) return '';
    return `${t ? `<div class="row sm"><span>Musikant</span><b>${GB.instr[t]}</b></div>` : ''}${k > 0.02 ? `<div class="row"><span>Kater</span>${UI.bar(k * 100, 'low')}</div>` : ''}${m.wert < 100 || k > 0.02 ? moralRows(S) : ''}`;
  });
  UI.ext.sel.gdleut = (sel, S) => {
    const l = sel.ref; if (!S.gaudi || !S.gaudi.leut.includes(l)) return null;
    return `<h3>${esc(l.name)}</h3><div class="sub">${l.k === 'musi' ? 'Musikant aus dem Tal · ' + GB.instr[l.inst] : 'Festgast aus dem Tal'}</div><div class="status">${esc(l.status || '')}</div>
      ${l.k === 'gast' ? `<div class="row"><span>${UI.ic('taler')} Dagelassen</span><b>${l.paid}</b></div><div class="hint">Festgäste zahlen Eintritt und am Ende ihre Zeche – je reicher die Tafel, desto mehr.</div>` : '<div class="hint">Für einen Abend verpflichtet. Nach dem Fest steigt er wieder ins Tal ab.</div>'}`;
  };

  // -------------------------------- Almanach -------------------------------
  UI.ext.almanach.push({ id: 'gaudi', title: 'Musik, Feste und Schnaps', html: S => {
    const F = Almanach.fmt, num = F.num, pct = v => Math.round(v * 100) + ' %', arts = Object.keys(FESTE).filter(k => !FESTE[k].intern), B = GB.brenn, FR = GB.frischler;
    const waren = t => Object.keys(t).filter(k => RES[k]).map(k => `${UI.ic(k)} ${short(k)}`);
    return `<h3>Musik, Feste und Schnaps</h3>
      ${F.zitat('A Gaudi muaß sei – aber ned jeden Tag, sunst bleibt d\'Arbeit liegn.', 'Sepp')}
      <p>Am <b>${BUILDINGS.tanzboden.name}</b> (oder, solange es keinen gibt, vor dem Berggasthaus) setzt du Feste an: für heute Abend oder bis zu ${GB.planMax} Tage im Voraus. Am Nachmittag wird aufgebaut, am Abend gefeiert – über die Nachtruhe hinaus –, am Morgen danach abgebaut. Von selbst feiert niemand.</p>
      ${F.tabelle(['Fest', 'Beginn', 'Dauer', 'Gäste aus dem Tal', 'Brennholz', 'Ruf'], arts.map(k => { const d = FESTE[k]; return [`<b>${d.name}</b>${d.gross ? '<br><small>einmal je Jahreszeit</small>' : ''}${d.season ? `<br><small>im ${SEASONS[d.season].name}${d.fleisch ? ', braucht ' + d.fleisch + ' × ' + (RES.fleisch ? RES.fleisch.name : 'Fleisch') : ''}</small>` : ''}`, F.uhr(d.von), `${num(d.dauer)} Std.`, `etwa ${d.gaeste} (bei Ruf 50)`, `${UI.ic('bretter')} ${d.holz}`, `bis ±${d.ruf}`]; }))}
      <h4>Was ein Fest gut macht</h4>
      <p>Jedes Fest wird bewertet (0 bis 100). Es zählen: die <b>Tafel</b> (bis ${GB.score.tafel} Punkte), die <b>Musik</b> (bis ${GB.band[GB.band.length - 1]}), der <b>Trunk</b> (${GB.score.trunk} für Milch und Sirup, ${GB.score.schnaps} für Schnaps), das <b>Festfeuer</b> (${GB.score.feuer}), das <b>Wetter</b> (${GB.score.wetter}) und die <b>Stimmung</b> auf der Alm (${GB.score.laune}; wer um Tote trauert, feiert nicht recht). Ab ${GB.noten[1][0]} Punkten gilt es als gelungen, ab ${GB.noten[0][0]} als rauschend – unter ${GB.noten[2][0]} ist es eine Blamage und kostet Ruf.</p>
      ${F.liste([`<b>Tafel</b> – ${GB.tafel.map(t => `„${t.name}“`).join(', ')}: Je reicher, desto mehr kommt aus dem Vorrat (nie mehr als ${pct(GB.anteil)} einer Ware). Auf den Tisch kommen ${waren(GB.speisen).join(', ')}; getrunken wird ${waren(GB.getraenke).join(', ')}.`,
        `<b>Musik</b> – Bewohner mit Talent spielen auf (von je ${GB.spieler} Feiernden höchstens einer – die anderen wollen tanzen). Mehr Instrumente bringen Musikanten aus dem Tal: ${GB.musiPreis} Taler je Kopf und Abend, bis zu ${GB.musiMax}. Eine Ziehharmonika allein klingt dünn, die volle Kapelle satt.`,
        `<b>Wetter</b> – Regen ohne Dach verdirbt die Laune, bei <b>Gewitter fällt das Fest ins Wasser</b>. Der Wetterhahn sagt, wie beständig das Wetter ist.`,
        `<b>Gäste aus dem Tal</b> zahlen Eintritt und am Ende ihre Zeche. Je besser der Ruf, desto mehr kommen; ohne Berggasthaus nur ${pct(GB.ohneWirt)} davon, und sie lassen weniger da.`,
        `Bei Gefahr (Überfall, Brand, Fieber) wird nicht gefeiert – ein laufendes Fest bricht ab. Sturmläuten macht die Feiernden munter.`,
        `Im <b>Winter</b> gibt es nur die Stubenmusi im Warmen: kleiner, ohne Gäste und Musikanten aus dem Tal.`])}
      <h4>Die Kehrseite</h4>
      <p><b>Kater:</b> Wer bis spät in die Nacht feiert, schläft am Morgen bis zu ${num(GB.ausschlafen)} Stunden länger und arbeitet den Tag über langsamer (bei vollem Kater um ${pct(GB.katerArbeit)}). Schnaps verstärkt ihn kräftig, eine gute Tafel mildert ihn.</p>
      <p><b>Gewöhnung und Schlendrian:</b> Jedes Fest wirkt etwas schwächer als das vorige, wenn die Leute sich daran gewöhnt haben; nach etwa ${num(1 / GB.gewohntAb)} Tagen ohne Fest ist ein Tanzabend vergessen. Häufen sich die Feste, reißt der Schlendrian ein: bis zu ${pct(GB.schlendrianArbeit)} weniger Arbeitsleistung, das Bedürfnis „Feiern“ sinkt schneller, und einzelne bleiben nach Feierabend im Gasthaus hängen. Ein Fest alle vier, fünf Tage schadet nicht – jeden zweiten Abend aufspielen lassen schon.</p>
      <p>Den Stand zeigt die <b>Arbeitsmoral</b> im Fenster von Tanzboden, Gasthaus und Bewohnern.</p>
      <h4>${BUILDINGS.brennerei.name}</h4>
      <p>Der Brenner macht aus ${B.sirup} Flaschen ${short('sirup')} und ${B.holz} Brett Brennholz in ${F.sek(B.time)} eine Flasche <b>${UI.ic('schnaps')} Schnaps</b> (Händler ${BALANCE.prices.schnaps} Taler, im Gasthaus ${Sim.gaeste ? Sim.gaeste.price('schnaps') : '–'}). Schnaps hält ewig, sättigt aber nicht. Im Herbst brennt er auch Vogelbeeren. Kosten: ${F.kosten(BUILDINGS.brennerei.cost)}; als Einbau möglich in ${BUILDINGS.brennerei.annexOf.map(t => BUILDINGS[t].name).join(', ')}.</p>
      <h4>Ruf und Sommerfrischler</h4>
      ${F.tabelle(['ab Ruf', 'Die Alm gilt als', 'Folge'], GB.stufen.map(s => [s.ab, `<b>${s.name}</b>`, `${s.text} <small>(Wanderer ×${num(s.gaeste)}, Festgäste ×${num(s.festgaeste)}${s.preise > 1 ? `, Händlerpreise ×${num(s.preise)}` : ''}${s.musi < 1 ? `, Musikanten ×${num(s.musi)}` : ''})</small>`]))}
      <p><b>Sommerfrischler</b> kommen ab der ersten Stufe im ${FR.season.map(k => SEASONS[k].name).join('/')}: Sie bleiben ${FR.stay[0]} bis ${FR.stay[1]} Nächte, zahlen das ${num(FR.rich)}-Fache fürs Bett und essen jeden Tag im Gasthaus. Dafür sind sie anspruchsvoll: Lärm nach ${F.uhr(FR.lautAb)}, kein frisch Gekochtes auf der Karte oder ein Saustall neben dem Haus verderben ihnen die Laune; Musik am frühen Abend gefällt ihnen.</p>`;
  } });

  return { get objs() { return objs; }, draft: D, floorY };
})();
