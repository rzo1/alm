// ---------------------------------------------------------------------------
// SCHMUGGEL – DARSTELLUNG UND BEDIENUNG: Grenzsteine, Grenzposten mit Schlagbaum, ausgekundschaftete Steige und beobachtete
// Runden, Zöllner mit Laterne, Träger mit Kraxe, Helfer aus dem Tal, der Hehler; Kraxenkammer und Verstecke als Modelle;
// das Schwärzerbuch (Fenster über die Kraxenkammer oder Taste K), Auswahl von Zöllnern und Grenzposten (Angriffsbefehl),
// Meldeleiste für laufende Gänge, Almanach-Seite „Schwärzen“, Symbole und Klänge.
// Logik und Zustand: 2i_schmuggel.js (Sim.schmuggel, S.schmuggel, S.zoll). Alles hier erscheint erst, wenn das Modul eingeschaltet ist.
// Für Prüfskripte: SchmuggelView.open(reiter?), .close(), .tab, .draft
// ---------------------------------------------------------------------------
const SchmuggelView = (() => {
  const M = Sim.schmuggel, C = BALANCE.schmuggel, WAREN = M.WAREN;
  const on = () => M.active();
  const short = k => RES[k] ? RES[k].name.replace(/ \(.*/, '') : k;
  const hh = h => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 6) * 10).padStart(2, '0')}`;

  // Eigene Warengruppe im Vorratsfenster (vor „Sonstiges“); leer bleibt sie unsichtbar
  if (!Oberflaeche.RES_GROUPS.some(g => g.id === 'schwarz')) Oberflaeche.RES_GROUPS.splice(Oberflaeche.RES_GROUPS.length - 1, 0, { id: 'schwarz', name: 'Schmuggelware', short: 'Schmuggel' });

  // -------------------------------- Symbole --------------------------------
  const sack = (g, c1, c2) => { g.fillStyle = c2; g.beginPath(); g.moveTo(14, 56); g.quadraticCurveTo(8, 30, 22, 20); g.lineTo(42, 20); g.quadraticCurveTo(56, 30, 50, 56); g.closePath(); g.fill(); g.fillStyle = c1; g.beginPath(); g.moveTo(18, 54); g.quadraticCurveTo(13, 32, 24, 23); g.lineTo(38, 23); g.quadraticCurveTo(46, 32, 42, 54); g.closePath(); g.fill(); g.strokeStyle = '#4a3320'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(21, 20); g.lineTo(26, 10); g.lineTo(38, 10); g.lineTo(43, 20); g.stroke(); g.beginPath(); g.moveTo(20, 20); g.lineTo(44, 20); g.stroke(); };
  Icons.D.salz = g => { sack(g, '#f4f1ea', '#cfc9bc'); g.fillStyle = '#8fa3b8'; g.font = 'bold 17px Georgia'; g.textAlign = 'center'; g.fillText('S', 31, 45); g.fillStyle = '#fff'; for (const [x, y] of [[48, 50], [53, 56], [44, 57]]) g.fillRect(x, y, 4, 4); };
  Icons.D.kaffee = g => { sack(g, '#b98a55', '#7d5730'); g.fillStyle = '#3a2212'; for (const [x, y, r] of [[26, 38, 0.4], [36, 36, -0.5], [31, 47, 0.2]]) { g.save(); g.translate(x, y); g.rotate(r); g.beginPath(); g.ellipse(0, 0, 5.5, 3.6, 0, 0, TAU); g.fill(); g.strokeStyle = '#b98a55'; g.lineWidth = 1; g.beginPath(); g.moveTo(-4, 0); g.lineTo(4, 0); g.stroke(); g.restore(); } };
  Icons.D.tabak = g => { g.fillStyle = '#6b4a22'; g.beginPath(); g.roundRect(10, 22, 44, 30, 6); g.fill(); g.strokeStyle = '#3a2610'; g.lineWidth = 2.5; g.stroke(); g.fillStyle = '#a6803c'; g.beginPath(); g.moveTo(10, 30); g.quadraticCurveTo(32, 46, 54, 30); g.lineTo(54, 26); g.quadraticCurveTo(32, 16, 10, 26); g.closePath(); g.fill(); g.stroke(); g.strokeStyle = '#8a6a2a'; g.lineWidth = 2; for (const x of [22, 30, 38, 46]) { g.beginPath(); g.moveTo(x, 14); g.quadraticCurveTo(x - 5, 8, x - 2, 3); g.stroke(); } };
  Icons.D.saccharin = g => { g.fillStyle = '#c9ced6'; g.beginPath(); g.roundRect(12, 24, 40, 28, 5); g.fill(); g.strokeStyle = '#5a6068'; g.lineWidth = 2.5; g.stroke(); g.fillStyle = '#3f6a9a'; g.fillRect(12, 30, 40, 9); g.fillStyle = '#fff'; g.font = 'bold 9px Georgia'; g.textAlign = 'center'; g.fillText('SÜSS', 32, 38); for (const [x, y] of [[20, 14], [30, 10], [41, 15], [26, 19], [36, 19]]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 3.4, 0, TAU); g.fill(); g.strokeStyle = '#9aa2ac'; g.lineWidth = 1; g.stroke(); } };
  Icons.D.kraxe = g => { g.strokeStyle = '#6b4a22'; g.lineWidth = 4; g.beginPath(); g.moveTo(18, 8); g.lineTo(18, 58); g.moveTo(44, 8); g.lineTo(44, 58); g.moveTo(18, 48); g.lineTo(52, 48); g.moveTo(18, 14); g.lineTo(44, 14); g.stroke(); g.fillStyle = '#b98a55'; g.beginPath(); g.roundRect(21, 20, 22, 26, 5); g.fill(); g.strokeStyle = '#4a3320'; g.lineWidth = 2; g.stroke(); g.beginPath(); g.moveTo(21, 30); g.lineTo(43, 30); g.stroke(); };

  // --------------------------------- Klänge --------------------------------
  const K = Sound.kit;
  Sound.FX.kauz = (v = 1) => { const t = K.now(); for (const [o, f, d] of [[0, 520, 0.22], [0.34, 500, 0.2], [0.6, 470, 0.5]]) K.tone('sine', f, t + o, 0.03, d, 0.2 * v, null, { to: f * 0.86, glide: d, rev: true }); };
  Sound.FX.pfiff = (v = 1) => { const t = K.now(); K.tone('sine', 1500, t, 0.02, 0.16, 0.16 * v, null, { to: 2300, glide: 0.14, rev: true }); K.tone('sine', 2300, t + 0.2, 0.02, 0.28, 0.16 * v, null, { to: 1500, glide: 0.26, rev: true }); };
  Sound.FX.halt = (v = 1) => { const t = K.now(); for (const [o, f, d] of [[0, 230, 0.2], [0.34, 210, 0.16], [0.52, 250, 0.3]]) { K.tone('sawtooth', f, t + o, 0.02, d, 0.2 * v, null, { to: f * 0.8, glide: d, rev: true }); K.noise(t + o, d, 'bandpass', 1300, 1.5, 0.12 * v); } };
  Sound.FX.trommel = (v = 1) => { const t = K.now(); for (const o of [0, 0.22, 0.44, 0.55, 0.66, 0.88, 1.1, 1.21, 1.32]) { K.noise(t + o, 0.09, 'bandpass', 240, 1.2, 0.5 * v, null, { rev: true }); K.tone('sine', 110, t + o, 0.004, 0.1, 0.3 * v, null, { to: 70, glide: 0.1 }); } };
  Bus.on('schmuggel:signal', (art, x, z) => { if (Sim.S.mode !== 'menu') Sound.playAt(art, x, z, art === 'trommel' || art === 'halt' ? 420 : 260); });

  // -------------------------------- Modelle --------------------------------
  const kraxe = (b, x, y, z, ry, full) => b.at(x, y, z, ry, () => {
    for (const s of [-0.19, 0.19]) b.box('wood', 0.04, 0.95, 0.04, s, 0, 0, { c: 0x7d5a34 });
    for (const h of [0.08, 0.5, 0.9]) b.box('wood', 0.42, 0.04, 0.04, 0, h, 0, { c: 0x7d5a34 });
    b.box('wood', 0.42, 0.04, 0.3, 0, 0.08, -0.15, { c: 0x6b4a2a });
    if (full) { b.box('plain', 0.36, 0.44, 0.26, 0, 0.13, -0.16, { c: 0xb09468 }); b.box('plain', 0.3, 0.2, 0.22, 0, 0.58, -0.15, { c: 0x8a7a5a }); b.box('plain', 0.38, 0.03, 0.28, 0, 0.36, -0.16, { c: 0x4a3320 }); }
  });
  Models.B.kraxenkammer = b => {
    b.base(4.6, 3.6, 0.3);
    const r = b.house({ w: 4.4, d: 3.4, h: 1.8, y: 0.3, pitch: 1.1, ov: 0.6, wc: 0x6f5034, rc: 0x5c534a, gc: 0x664a30 });
    b.door(-0.9, 0.3, 1.7, 0, { w: 0.95, h: 1.7, cross: true, c: 0x4b3625 });
    b.window(1.2, 1.2, 1.7, 0, { w: 0.55, h: 0.5, frame: 0x4a3828 });
    b.stones(4, 4.2, 3.2, r.roofAt, 31);
    kraxe(b, 1.75, 0.3, 1.95, 0.25, true); kraxe(b, 0.75, 0.3, 1.9, -0.15, false);
    b.cyl('plain', 0.2, 0.2, 0.09, 2.25, 0, 0.6, { rx: Math.PI / 2, y: 1.5, c: 0xb9a070, seg: 10 });               // Seilrolle an der Wand
    for (const z of [-0.6, 0.2]) b.beam('wood', [2.3, 0.3, z], [2.26, 1.9, z + 0.25], 0.045, { c: 0x8a6a45 });      // Bergstecken
    b.woodpile(-2.4, 0.3, -0.2, Math.PI / 2, 4, 0.5);
  };
  Models.B.versteck_kreuz = b => {
    b.box('stone', 1.3, 0.55, 1.3, 0, -0.1, 0, { c: 0x9c978d }); b.box('stone', 0.95, 0.5, 0.95, 0, 0.45, 0, { c: 0xa8a399 });
    b.box('wood', 0.2, 3.4, 0.2, 0, 0.95, 0, { c: 0x5a3e28 }); b.box('wood', 1.5, 0.2, 0.2, 0, 3.2, 0, { c: 0x5a3e28 });
    b.beam('wood', [-1.0, 3.85, 0], [0, 4.6, 0], 0.09, { c: 0x4a3323 }); b.beam('wood', [1.0, 3.85, 0], [0, 4.6, 0], 0.09, { c: 0x4a3323 });
    b.box('plain', 0.12, 0.5, 0.06, 0, 2.5, 0.12, { c: 0xe6dcc0 });
    const r = mulberry32(11); for (let i = 0; i < 9; i++) b.ball('plain', 0.1 + r() * 0.05, (r() - 0.5) * 1.3, 0.5 + r() * 0.1, 0.55 + r() * 0.15, { c: r() < 0.5 ? 0xd12a2a : r() < 0.5 ? 0xf2c230 : 0x3d7a2c, detail: 0 });
  };
  Models.B.versteck_nische = b => {
    const r = mulberry32(23);
    for (const [x, z, s] of [[-0.6, -0.4, 0.95], [0.6, -0.5, 0.8], [0.1, 0.5, 0.6], [-0.9, 0.6, 0.5], [0.95, 0.5, 0.45]]) b.ball('stone', s, x, s * 0.35 - 0.2, z, { sy: 0.7 + r() * 0.2, ry: r() * 3, c: [0x8f8a80, 0x9c978d, 0x827d74][Math.floor(r() * 3)], detail: 1 });
    b.box('stone', 1.5, 0.16, 1.0, 0, 0.72, -0.35, { c: 0x8a857c, ry: 0.2 });
    const moos = () => { for (let i = 0; i < 6; i++) b.ball('ground', 0.22 + r() * 0.1, (r() - 0.5) * 2.2, 0.05, 0.9 + r() * 0.3, { c: 0x55663a, detail: 0 }); };
    if (b.det) b.pair(moos, () => {      // Moospolster und Grasbüschel am Fuß der Steine
      for (let i = 0; i < 15; i++) { const a = -0.5 + i / 14 * 4.1, x = Math.cos(a) * (1.15 + r() * 0.25), z = Math.sin(a) * (0.85 + r() * 0.25) + 0.15; if (i % 3) b.tuft(x, -0.04, z, 0.2 + r() * 0.2, 7); const s = 0.13 + r() * 0.13; b.ball('ground', s, x * 0.92, 0.0, z * 0.92, { sx: 1.3, sy: 0.42, c: [0x3c4826, 0x46532b, 0x343f21][i % 3], detail: 2 }); }
    }); else moos();
  };
  // Einbau-Verstecke sehen nach nichts aus: ein paar Heuballen bzw. Kisten an der Wand
  Models.ANNEX.versteck_boden = b => { for (const [x, y, z] of [[-0.5, 0, 0.45], [0.35, 0, 0.5], [-0.1, 0.5, 0.45]]) b.box('plain', 0.8, 0.5, 0.6, x, y, z, { c: 0xd2bb72 }); b.beam('wood', [0.95, 0, 0.9], [0.9, 1.6, 0.1], 0.05, { c: 0x7d6044 }); };
  Models.ANNEX.versteck_keller = b => { b.box('wood', 0.8, 0.55, 0.6, -0.4, 0, 0.45, { c: 0x77583a }); b.box('wood', 0.6, 0.45, 0.5, -0.35, 0.55, 0.45, { c: 0x6b4c30, ry: 0.2 }); b.barrel(0.55, 0, 0.5, 0.8); };
  Models.LOOKS.zoellner = r => ({ shirt: 0x5f6f5a, vest: 0x4c5a48, pants: 0x3f473c, hair: [0x4a3222, 0x2b2019, 0x8a5a2e][Math.floor(r() * 3)], sock: 0x2a2a2c, hat: 0x46523f, beard: r() < 0.5 ? 0x4a3222 : 0 });
  Models.LOOKS.soldat = r => ({ shirt: 0x70745f, vest: 0x5c6050, pants: 0x565a4a, hair: 0x3a2a1f, sock: 0x3a352c, hat: 0x5c6050, beard: r() < 0.25 ? 0x3a2a1f : 0, cape: r() < 0.3 ? 0x62665a : 0 });
  Models.LOOKS.hehler = () => ({ shirt: 0x2f2b28, vest: 0x1f1c1a, pants: 0x2a2622, hair: 0x2b2019, sock: 0x2a2622, hat: 0x1a1816, beard: 0x2b2019, cape: 0x2b2826 });
  Models.LOOKS.talbursch = r => ({ shirt: [0x8a8f7a, 0x7a6a55, 0x9a8a6a][Math.floor(r() * 3)], vest: 0x4a3f33, pants: 0x3d3329, hair: 0x4a3222, sock: 0x6b6558, hat: 0x2f2a25 });

  // ------------------------------- Szenenteile -----------------------------
  let scene = null, dirty = true, lampMat = null;
  const zObj = new Map(), hObj = new Map(); let fenceObj = null;
  const kraxeMesh = () => Models.partMesh(b => kraxe(b, 0, 0.72, -0.2, 0, true));
  function buildScene(S) {
    if (scene) { Gfx.drop(scene); scene = null; }
    dirty = false;
    if (!on()) return;
    const B = M.border(), b = new Models.MB(), y = (x, z) => Terrain.h(x, z);
    // Grenzsteine: weiß mit roter Kappe, alle paar Schritte entlang der Linie
    B.pts.forEach((p, i) => { if (i % 2) return; b.at(p[0], y(p[0], p[1]), p[1], Math.atan2(p[0], p[1]), () => { b.box('stone', 0.34, 1.0, 0.34, 0, -0.25, 0, { c: 0xe9e5db }); b.box('plain', 0.36, 0.14, 0.36, 0, 0.75, 0, { c: 0xb8322a }); }); });
    // Grenzposten am Saumweg: Zollhäusl, Schlagbaum, Fahne (ausgehoben: Schlagbaum offen, Fahne eingeholt)
    const px = B.post.x, pz = B.post.z, wx = Terrain.pathX(pz), side = px > wx ? 1 : -1;
    b.at(px, y(px, pz), pz, side > 0 ? -Math.PI / 2 : Math.PI / 2, () => {
      b.box('stone', 2.6, 0.9, 2.4, 0, -0.6, 0, { c: 0x9c978d });
      const r = b.house({ w: 2.4, d: 2.2, h: 2.0, y: 0.3, pitch: 0.9, ov: 0.45, wc: 0x55604e, rc: 0x4f4a45, gc: 0x4c5646 });
      b.door(0, 0.3, 1.1, 0, { w: 0.8, h: 1.7, c: 0x2f3a2c }); b.window(0.75, 1.3, 1.1, 0, { w: 0.4, h: 0.4 });
      b.box('plain', 0.9, 0.3, 0.05, 0, 2.2, 1.14, { c: 0xe9e2cf }); b.box('plain', 0.5, 0.07, 0.06, 0, 2.31, 1.15, { c: 0x2a2a2c });
      b.cyl('wood', 0.05, 0.06, 4.2, 1.5, -0.3, 0.9, { c: 0xd9d4c8, seg: 6 });
      if (!B.post.aus) { b.box('plain', 0.04, 0.5, 0.8, 1.5, 3.3, 1.32, { c: 0xb8322a }); b.box('plain', 0.045, 0.17, 0.8, 1.5, 3.46, 1.32, { c: 0xf1ece0 }); }
      b.stones(3, 2.2, 2, r.roofAt, 7);
    });
    b.at(wx + side * 2.6, y(wx, pz + 2.5), pz + 2.5, 0, () => {
      b.box('wood', 0.3, 1.3, 0.3, 0, -0.2, 0, { c: 0x3b2a1c });
      const e = B.post.aus ? [-side * 1.6, 5.0, 0] : [-side * 5.4, 1.05, 0];
      for (let i = 0; i < 6; i++) { const t0 = i / 6, t1 = (i + 1) / 6; b.beam('plain', [e[0] * t0, 1.0 + (e[1] - 1.0) * t0, 0], [e[0] * t1, 1.0 + (e[1] - 1.0) * t1, 0], 0.12, { c: i % 2 ? 0xf1ece0 : 0xb8322a }); }
    });
    scene = b.build(); scene.name = 'schmuggel';
    // Steige (nach dem Auskundschaften) und Runden der Finanzer (nach dem Ausguck) als Linien knapp über dem Boden
    const line = (pts, color, op) => {
      const v = []; let px0 = null;
      for (const p of pts) { if (px0) { const d = dist2(px0[0], px0[1], p[0], p[1]), n = Math.max(1, Math.ceil(d / 2.5)); for (let i = 1; i <= n; i++) { const x = lerp(px0[0], p[0], i / n), z = lerp(px0[1], p[1], i / n); v.push(x, Terrain.h(x, z) + 0.45, z); } } else v.push(p[0], Terrain.h(p[0], p[1]) + 0.45, p[1]); px0 = p; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); l.renderOrder = 6; scene.add(l);
    };
    const hub = M.hub(), from = hub ? Sim.doorOf(hub) : null;
    for (const p of M.paths()) {
      if (!p.known) continue;
      const mb = new Models.MB(); mb.at(p.x, y(p.x, p.z), p.z, 0, () => { for (const [dx, dz, s] of [[0, 0, 0.34], [0.05, 0.03, 0.24], [0, 0, 0.16]].map((q, i) => [q[0], q[1], q[2], i])) mb.ball('stone', s, dx, s === 0.34 ? 0.1 : s === 0.24 ? 0.5 : 0.8, dz, { c: 0x9a958c, detail: 0, sy: 0.8 }); });   // Steinmandl am Übergang
      scene.add(mb.build());
      if (from) line([from].concat(Sim.findPath(from[0], from[1], p.x, p.z)), 0xf2c94c, 0.55);
    }
    const pt = M.patrols();
    if (pt.known) for (const d of pt.dienste) { if (!d.order) continue; const pts = [[B.post.x, B.post.z]]; for (const id of d.order) { const p = M.paths().find(q => q.id === id); if (p) pts.push([p.x, p.z]); } line(pts, 0xd0453a, 0.5); }
    Gfx.scene.add(scene);
  }
  for (const ev of ['schmuggel:enable', 'schmuggel:scouted', 'schmuggel:observed', 'schmuggel:posten', 'schmuggel:suspicion']) Bus.on(ev, () => { dirty = true; });
  Bus.on('building:done', b => { if (b && b.type === 'kraxenkammer') dirty = true; });
  Bus.on('building:remove', b => { if (b && b.type === 'kraxenkammer') dirty = true; });
  Bus.on('schmuggel:enable', () => { syncAlmanach(); if (Sim.S && Sim.S.mode !== 'menu' && UI.setBuildList) UI.setBuildList(Sim.S.unlocked); });

  function rifle(h) { const g = Models.partMesh(b => { b.box('wood', 0.05, 0.09, 0.55, 0, -0.06, 0.12, { c: 0x4a2f1c }); b.box('wood', 0.045, 0.13, 0.24, 0, -0.11, -0.24, { c: 0x3a2416 }); b.cyl('metal', 0.018, 0.018, 0.8, 0, 0, 0, { rx: Math.PI / 2, y: 0.01, z: 0.64, c: 0x2f3134, seg: 6 }); }); g.position.set(0, -0.56, 0); Models.hold(h,'R',g); return g; }
  function addZoll(z) {
    const h = Models.human('zoellner', z.v % 9973), o = { h, gun: rifle(h), lamp: null };
    if (!lampMat) lampMat = new THREE.MeshBasicMaterial({ color: 0xffd97a });
    const l = new THREE.Group(), box = Models.partMesh(b => { b.box('metal', 0.14, 0.05, 0.14, 0, 0, 0, { c: 0x2a2a2c }); b.box('metal', 0.14, 0.04, 0.14, 0, 0.2, 0, { c: 0x2a2a2c }); });
    const glow = new THREE.Mesh(Gfx.share ? Gfx.share(new THREE.BoxGeometry(0.15, 0.2, 0.15)) : new THREE.BoxGeometry(0.15, 0.2, 0.15), lampMat); glow.position.y = 0.12;
    l.add(box, glow); l.position.set(0, -0.78, 0.06); Models.hold(h,'L',l); o.lamp = l;
    Gfx.scene.add(h.root); zObj.set(z.id, o); return o;
  }
  function addHelper(m) { const h = Models.human('talbursch', m.v % 9973), k = kraxeMesh(); h.body.add(k); const o = { h, k }; Gfx.scene.add(h.root); hObj.set(m.id, o); return o; }
  Gfx.hooks.reset.push(S => {
    for (const o of zObj.values()) Gfx.drop(o.h.root); zObj.clear();
    for (const o of hObj.values()) Gfx.drop(o.h.root); hObj.clear();
    if (fenceObj) { Gfx.drop(fenceObj.root); fenceObj = null; }
    if (scene) { Gfx.drop(scene); scene = null; }
    dirty = true; syncAlmanach(); initDom(); hookInput();
  });
  Gfx.hooks.update.push((S, dt) => {
    if (dirty) buildScene(S);
    if (!on()) { if (hud) hud.classList.add('hidden'); return; }
    const night = Sim.isNight();
    // Zöllner
    for (const z of S.zoll) {
      const o = zObj.get(z.id) || addZoll(z), h = o.h;
      Gfx.place(h.root, z.x, z.z, z.hd, dt);
      const aim = z.anim === 'aim';
      Models.animateHuman(h, aim ? 'idle' : z.anim, dt, null, z.st === 'jagd' ? 1.4 : 0.9);
      if (aim) { h.armR.rotation.x = -1.35; h.armR.rotation.z = 0.12; h.armL.rotation.x = -1.2; h.armL.rotation.z = -0.55; }
      o.gun.rotation.x = aim ? 1.35 : -1.3 - h.armR.rotation.x;
      o.lamp.visible = night && !aim; if (o.lamp.visible) { h.armL.rotation.x = -0.9; o.lamp.rotation.x = 0.9; }
    }
    if (zObj.size > S.zoll.length) for (const [id, o] of zObj) if (!S.zoll.some(z => z.id === id)) { Gfx.drop(o.h.root); zObj.delete(id); }
    // Kraxen der Träger, Helfer aus dem Tal
    let helpers = 0;
    for (const a of S.agents) {
      const h = Gfx.agentObj(a.id); if (!h) continue;
      const want = a.carry === 'kraxe';
      if (want && !h.swK) { h.swK = kraxeMesh(); h.body.add(h.swK); }
      if (h.swK) { h.swK.visible = want; if (want && h.root.visible) { h.armL.rotation.x = -0.5; h.armR.rotation.x = -0.5; h.armL.rotation.z = -0.1; h.armR.rotation.z = 0.1; } }
    }
    for (const r of S.schmuggel.runs) for (const m of r.m) {
      if (m.a || (m.st !== 'ok' && m.st !== 'frei')) continue;
      helpers++;
      const o = hObj.get(m.id) || addHelper(m); o.seen = S.t;
      o.h.root.visible = !m.hid; if (m.hid) continue;
      Gfx.place(o.h.root, m.x, m.z, m.hd || 0, dt);
      Models.animateHuman(o.h, m.anim || 'idle', dt, null, 1); o.h.armL.rotation.x = -0.5; o.h.armR.rotation.x = -0.5;
    }
    if (hObj.size > helpers) for (const [id, o] of hObj) if (o.seen !== S.t) { Gfx.drop(o.h.root); hObj.delete(id); }
    // der Hehler am Treffpunkt
    const f = M.fence(), show = f.da && f.wo === 'treff';
    if (show && !fenceObj) { fenceObj = Models.human('hehler', 77); Gfx.scene.add(fenceObj.root); }
    if (fenceObj) { fenceObj.root.visible = show; if (show) { Gfx.place(fenceObj.root, f.x, f.z, 0.8, dt); Models.animateHuman(fenceObj, 'idle', dt, null, 1); } }
    uiT -= Gfx.uiDt; if (uiT <= 0) { uiT = 0.3; updateDom(S); }
  });
  Gfx.hooks.pick.push((ray, test, sphereT, big) => {
    if (!on()) return;
    const S = Sim.S;
    for (const z of S.zoll) test(sphereT(ray, z.x, Terrain.h(z.x, z.z) + 1.1, z.z, 1.1 * big) - 3, 'zoll', z);
    const B = M.border(); test(sphereT(ray, B.post.x, Terrain.h(B.post.x, B.post.z) + 1.5, B.post.z, 2.4), 'posten', B.post);
    const f = M.fence(); if (f.da && f.wo === 'treff') test(sphereT(ray, f.x, Terrain.h(f.x, f.z) + 1.1, f.z, 1.1 * big) - 3, 'hehler', f);
  });

  // ------------------------------- Auswahl ---------------------------------
  const wehrN = () => Sim.kampf ? Sim.kampf.wehr().length : 0;
  const ZST = { geh: 'Geht seine Runde', schau: 'Hält Ausschau', such: 'Durchsucht ein Haus', jagd: 'Jagt den Trägern nach', sichern: 'Sammelt abgeworfene Ware ein', kontrolle: 'Filzt einen Verdächtigen', neugier: 'Schaut nach dem Lärm auf der Alm' };
  UI.ext.sel.zoll = (sel, S) => {
    const z = sel.ref; if (!on() || !S.zoll.includes(z)) return null;
    const n = wehrN();
    return `<h3>Zöllner</h3><div class="sub">${z.rz ? 'Zollwache bei der Hausdurchsuchung' : 'Finanzer auf Streife'}</div><div class="status">${ZST[z.st] || 'Im Dienst'}</div>
      <div class="row"><span>Bewaffnung</span><b>${BALANCE.kampf ? BALANCE.kampf.weapons.karabiner.name : 'Karabiner'}</b></div>
      ${n ? `<button class="btn danger wide" data-act="swAttack">${n === 1 ? 'Der Wehrmann' : 'Alle ' + n + ' Wehrleute'}: angreifen!</button>` : ''}
      <div class="hint">Solange ihn niemand angreift, tut er nur seinen Dienst. Sein Karabiner trägt weiter als jedes Gewehr der Alm und wird nie leer – wer es mit ihm aufnimmt, braucht Deckung, Überzahl oder die Nacht. Und wer auf Zöllner schießt, ruft die Soldaten.</div>`;
  };
  UI.ext.act.swAttack = sel => { const f = M.attack(sel.ref.id); if (f.length) { Sound.play('alarm', 0.5); UI.select({ kind: 'foe', ref: f[0] }); } };
  UI.ext.sel.posten = (sel, S) => {
    if (!on()) return null;
    const st = M.status(), n = wehrN();
    return `<h3>Grenzposten</h3><div class="sub">Zollhäusl am Saumweg</div><div class="status${st.posten ? '' : ' bad'}">${st.posten ? 'Ausgehoben – bis auf Weiteres rückt keine Streife aus.' : st.stufe >= 3 ? 'Ein Zöllner sitzt hier fest im Quartier.' : 'Von hier rücken die Streifen aus.'}</div>
      ${Object.keys(st.asservat).some(k => st.asservat[k] > 0) ? `<div class="row"><span>Asservatenkammer</span><b>${Object.keys(st.asservat).filter(k => st.asservat[k] > 0).map(k => `${UI.ic(k)} ${st.asservat[k]}`).join(' ')}</b></div>` : ''}
      ${!st.posten && Sim.kampf ? `<button class="btn danger wide" data-act="swStorm" ${n ? '' : 'disabled'}>Posten ausheben</button>` : ''}
      <div class="hint">${n ? 'Die Besatzung wehrt sich mit Karabinern. Ist sie geschlagen, geht tagelang keine Streife – und was beschlagnahmt wurde, liegt hier.' : 'Mit aufgebotenen Wehrleuten lässt sich der Posten ausheben.'}</div>`;
  };
  UI.ext.act.swStorm = () => { const f = M.stormPost(); if (f.length) { Sound.play('alarm', 0.5); if (Sim.kampf) Sim.kampf.order(Sim.kampf.wehr().map(a => a.id), { attack: f[0].id }); UI.select({ kind: 'foe', ref: f[0] }); } };
  UI.ext.sel.hehler = (sel, S) => { if (!on() || !M.fence().da) return null; return `<h3>Der Hehler</h3><div class="sub">Aufkäufer ohne Namen</div><div class="status">Wartet im Dunkeln und zahlt bar.</div><button class="btn gold wide" data-act="swBuchWare">${UI.ic('taler')} Ware anbieten</button>`; };
  UI.ext.act.swBuchWare = () => open('ware');
  UI.ext.act.swBuch = () => open();
  UI.ext.info.kraxenkammer = (b, S) => {
    if (!on()) return '';
    const st = M.status(), runs = M.runs();
    return `<div class="row"><span>Verdacht</span>${UI.bar(st.verdacht, st.verdacht >= 50 ? 'low' : '')}</div><div class="row sm"><span>${st.stufenName}</span><b>${st.verdacht.toFixed(0)} / 100</b></div>
      <div class="row"><span>Gänge unterwegs</span><b>${runs.filter(r => r.st !== 'geplant').length}</b></div>
      <button class="btn gold wide" data-act="swBuch">${UI.ic('kraxe')} Schwärzerbuch aufschlagen${IS_TOUCH ? '' : ' (K)'}</button>
      <div class="hint">Von hier brechen die Träger auf. Im Buch planst du Gänge, verwaltest Verstecke und siehst, was die Finanzer von dir halten.</div>`;
  };
  const stashInfo = (b, S) => {
    if (!on()) return '';
    const s = M.stash(b.id); if (!s) return '';
    return `<div class="row"><span>Im Versteck</span><b>${s.used} / ${s.cap} Last</b></div>${WAREN.filter(k => s.ware[k] > 0).map(k => `<div class="row sm"><span>${UI.ic(k)} ${short(k)}</span><b>${s.ware[k]}</b></div>`).join('') || '<div class="row sm"><span>leer</span></div>'}
      <div class="row sm"><span>Entdeckung bei einer Razzia</span><b>etwa ${Math.round(C.razzia.q * (1 - s.guete) * 100)} %</b></div>
      <button class="btn wide" data-act="swBuchVersteck">Im Schwärzerbuch verwalten</button>`;
  };
  for (const t of ['versteck_kreuz', 'versteck_nische', 'versteck_boden', 'versteck_keller']) UI.ext.info[t] = stashInfo;
  UI.ext.act.swBuchVersteck = () => open('verstecke');
  UI.ext.agent.push((a, S) => {
    if (!on() || !a.duty || a.duty.k !== 'schwarz') return '';
    const d = a.duty;
    return `<div class="row"><span>${UI.ic('kraxe')} Unter der Hand</span><b>${d.role === 'arrest' ? `im Arrest bis Tag ${d.bis}` : d.role === 'kund' ? 'Kundschafter' : d.role === 'ausguck' ? 'auf Ausguck' : d.role === 'lock' ? 'Lockvogel' : 'Träger'}</b></div>`;
  });

  // ----------------------------- Schwärzerbuch -----------------------------
  let tab = 'gaenge', isOpen = false;
  const D = { pfad: null, n: 1, helfer: 0, ware: {}, tausch: {}, ziel: 0, modus: 'schleichen', alarm: 'abwerfen', bed: 0 };
  const TABS = [['gaenge', 'Gänge'], ['ware', 'Ware & Hehler'], ['verstecke', 'Verstecke'], ['verdacht', 'Verdacht'], ['bande', 'Bande']];
  const btn = (act, label, o = {}) => `<button class="btn${o.gold ? ' gold' : ''}${o.danger ? ' danger' : ''}${o.wide ? ' wide' : ''}" data-s="${act}" ${o.off ? 'disabled' : ''} ${o.title ? `title="${o.title}"` : ''}>${label}</button>`;
  const seg = (list, cur, act) => `<div class="seg">${list.map(([v, l, off]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-s="${act}:${v}" ${off ? 'disabled' : ''}>${l}</button>`).join('')}</div>`;
  const step = (act, v, min, max) => `<div class="seg"><button data-s="${act}:-1" ${v > min ? '' : 'disabled'}>−</button><button class="on" disabled>${v}</button><button data-s="${act}:1" ${v < max ? '' : 'disabled'}>+</button></div>`;
  function planOpt() { return { pfad: D.pfad, traeger: D.n, helfer: D.helfer, ware: D.ware, tausch: D.tausch, ziel: D.ziel, modus: D.modus, alarm: D.alarm, bedeckung: D.bed }; }
  const RST = { geplant: 'wartet auf die Stunde', sammeln: 'sammelt sich an der Kammer', hin: 'steigt zur Grenze', drueben: 'ist drüben', her: 'kommt mit Ware zurück', warten: 'lungert am Steig' };
  function gaengeHTML(S) {
    const L = M.lage(), paths = M.paths(), known = paths.filter(p => p.known), st = M.status(), free = S.agents.filter(M.canCarry).length;
    if (!known.some(p => p.id === D.pfad)) D.pfad = known.length ? known[0].id : null;
    D.n = clamp(D.n, 0, Math.max(0, free)); D.helfer = clamp(D.helfer, 0, st.helfer); D.bed = clamp(D.bed, 0, Math.max(0, free - D.n));
    const cap = (D.n + D.helfer) * C.traglast; let last = 0, kost = 0, tw = 0;
    for (const k of WAREN) { last += (D.ware[k] || 0) * C.waren[k].last; kost += (D.ware[k] || 0) * M.cost(k); }
    for (const k of M.tauschWaren()) tw += (D.tausch[k] || 0) * M.tauschWert(k);
    const pt = M.patrols(), risk = D.pfad ? M.risk({ pfad: D.pfad, ware: D.ware }) : 0, riskN = D.pfad ? M.risk({ pfad: D.pfad, ware: D.ware, um: 23 }) : 0;
    let h = `<div class="sw-lage"><span>${L.nacht ? '🌙 Nacht' : '☀ Tag'}</span><span>${L.mondName}</span><span>${WEATHER[L.wetter].name}${L.nebel ? ' · Nebel' : ''}</span><span>Sicht der Finanzer: <b>${Math.round(L.sicht)} m</b></span><span>Gefahr am Berg: <b>${Math.round(L.berg * 100)} %</b></span></div>`;
    if (!st.kammer) h += '<div class="status bad">Ohne Kraxenkammer kann niemand aufbrechen.</div>';
    h += '<h4>Steige über die Grenze</h4>' + paths.map(p => `<div class="row"><span><b>${p.known ? p.name : 'Unbekannter Steig'}</b> <small>${p.known ? (p.deck > 0.6 ? 'gut gedeckt im Wald' : p.deck > 0.3 ? 'teils offen' : 'offenes Gelände') + (p.depot ? ' · mit Felsnische' : '') : 'irgendwo ' + (p.id === 'w' ? 'im Westen' : p.id === 'o' ? 'im Osten' : 'im Norden')}</small></span>${p.known ? btn('lock:' + p.id, 'Lockvogel', { off: !free, title: 'Ein Bewohner mit leerer Kraxe lenkt die Streife auf diesen Steig' }) : btn('scout:' + p.id, 'Kundschafter schicken', { gold: true, off: !free })}</div>`).join('');
    h += `<div class="row"><span>Runden der Finanzer</span>${pt.known ? `<b>bekannt bis Tag ${pt.bis}</b>` : btn('watch', 'Ausguck stellen', { off: !free })}</div>`;
    if (pt.known) h += pt.dienste.map(d => `<div class="row sm"><span>${d.fest ? 'Streife ab ' + hh(d.um) : 'eine Streife zu wechselnder Stunde'}</span><b>${d.fest ? Object.keys(d.eta).map(id => `${(paths.find(p => p.id === id) || {}).name || id} ${hh(d.eta[id])}`).join(' · ') : '?'}</b></div>`).join('');
    h += `<div class="row sm"><span>Ablenkung</span><span>${Object.keys(C.ablenkung).map(k => btn('ablenk:' + k, C.ablenkung[k].name, { title: 'Kostet ' + Object.keys(C.ablenkung[k].cost).map(r => C.ablenkung[k].cost[r] + ' ' + short(r)).join(', ') })).join(' ')}</span></div>`;
    if (D.pfad) {
      h += `<h4>Gang planen</h4><div class="row"><span>Steig</span>${seg(known.map(p => [p.id, p.name]), D.pfad, 'pfad')}</div>
        <div class="row"><span>${UI.ic('pop')} Träger <small>(${free} frei)</small></span>${step('n', D.n, 0, free - D.bed)}</div>
        ${st.helfer ? `<div class="row"><span>Helfer aus dem Tal <small>(${Math.round(C.bande.lohn * 100)} % Anteil)</small></span>${step('helfer', D.helfer, 0, st.helfer)}</div>` : ''}
        ${WAREN.map(k => `<div class="row sm"><span>${UI.ic(k)} ${short(k)} <small>drüben ${M.cost(k)} T · herüben ${M.price(k)} T</small></span>${step('w_' + k, D.ware[k] || 0, 0, (D.ware[k] || 0) + Math.floor((cap - last + 1e-6) / C.waren[k].last))}</div>`).join('')}
        <div class="row"><span>Last</span><b class="${last > cap ? 'bad' : ''}">${last} / ${cap}</b></div>
        ${M.tauschWaren().filter(k => S.res[k] >= 1).map(k => `<div class="row sm"><span>Tausch: ${UI.ic(k)} ${short(k)} <small>gilt drüben ${M.tauschWert(k)} T</small></span>${step('t_' + k, D.tausch[k] || 0, 0, Math.floor(S.res[k]))}</div>`).join('')}
        <div class="row"><span>${UI.ic('taler')} Einkauf</span><b class="${Math.max(0, kost - tw) > S.res.taler ? 'bad' : ''}">${Math.max(0, kost - tw)} Taler${tw ? ` <small>(+ Tauschware für ${Math.min(tw, kost)})</small>` : ''}</b></div>
        <div class="row"><span>Wohin mit der Ware</span>${seg([[0, 'offen ins Lager']].concat(M.stashes().filter(s => s.fertig).map(s => [s.id, s.name + (s.fern ? ' (Depot)' : '')])), D.ziel, 'ziel')}</div>
        <div class="row"><span>Wenn die Streife ruft</span>${seg([['abwerfen', 'abwerfen & laufen'], ['halten', 'mit der Ware rennen']], D.alarm, 'alarm')}</div>
        ${Sim.kampf ? `<div class="row"><span>Bewaffnete Bedeckung</span>${step('bed', D.bed, 0, Math.max(0, free - D.n))}</div>${D.bed ? `<div class="row sm"><span>Haltung</span>${seg([['schleichen', /*t*/'schleichen'], ['durchbrechen', /*t*/'durchbrechen']], D.modus, 'modus')}</div>` : ''}` : ''}
        <div class="row"><span>Risiko jetzt</span>${UI.bar(risk * 100, risk > 0.35 ? 'low' : '')}</div><div class="row sm"><span>${L.nacht ? 'Es ist Nacht – die beste Zeit.' : `bei Nacht etwa ${Math.round(riskN * 100)} %`}</span><b>${Math.round(risk * 100)} %</b></div>
        <div class="row">${btn('los', 'Jetzt losschicken', { gold: true, off: !st.kammer })}${btn('nachts', 'Bei Einbruch der Nacht', { off: !st.kammer || L.nacht })}</div>`;
    } else h += '<div class="hint">Noch kennt niemand einen Weg hinüber. Schick einen Kundschafter – er sucht den Steig und prägt ihn sich ein.</div>';
    const runs = M.runs();
    if (runs.length) h += '<h4>Unterwegs</h4>' + runs.map(r => { const p = paths.find(q => q.id === r.pfad), w = r.art === 'gang' ? Object.keys(r.ware).map(k => `${UI.ic(k)} ${r.ware[k]}`).join(' ') : r.art === 'holen' ? 'holt Ware aus dem Depot' : 'Lockvogel';
      return `<div class="row"><span><b>${p ? p.name : 'Etappe'}</b> <small>${RST[r.st] || r.st}${r.st === 'geplant' && r.um !== null ? ' (' + hh(r.um) + ')' : ''}</small> ${w}</span><span>${r.st === 'her' && r.art !== 'lock' ? btn('abwurf:' + r.id, 'Abwerfen!', { danger: true }) : btn('abbruch:' + r.id, 'Abbrechen', { off: r.st === 'her' })}</span></div>`; }).join('');
    return h;
  }
  function wareHTML(S) {
    const f = M.fence(), st = M.status(), H = st.haus;
    let h = `<div class="status${f.da ? '' : ' bad'}">${f.da ? (f.wo === 'treff' ? 'Der Hehler wartet bei der Kapelle – er zahlt bar und fragt nicht.' : 'Einer von Xavers Leuten kauft unter der Hand, solange der Händler da ist.') : f.sperre ? 'Der Hehler lässt sich vorerst nicht blicken.' : st.stufe >= 3 ? 'Der Zöllner am Posten schaut dem Händler in die Säcke – der Hehler kommt nur noch nachts.' : 'Der Hehler kommt nachts zum Treffpunkt oder unauffällig mit dem Händler.'}</div>`;
    h += WAREN.map(k => `<div class="trow">${UI.ic(k, 'lg')}<div class="tn"><b>${short(k)}</b><small>offen ${st.offen[k]} · gesamt ${M.vorrat(k)}</small></div><div class="tp">${UI.ic('taler')} ${f.preise[k] !== undefined ? f.preise[k] : M.price(k)}</div><div class="tb">${[1, 5, 999].map(n => btn(`sell:${k}:${n}`, n === 999 ? 'Alle' : n, { off: !f.da || M.vorrat(k) < 1 })).join('')}</div></div>`).join('');
    h += '<div class="hint">Je mehr du auf einmal losschlägst, desto schlechter der Preis – der Markt erholt sich über Tage.</div>';
    h += `<h4>Im Gasthaus unter der Budel</h4>${['kaffee', 'tabak'].map(k => `<div class="row sm"><span>${UI.ic(k)} ${short(k)} <small>${C.gast.preis[k]} T je Gast</small></span>${seg([[1, /*t*/'ausschenken'], [0, /*t*/'nicht']], H[k] ? 1 : 0, 'haus_' + k)}</div>`).join('')}
      ${st.zollgast ? '<div class="status bad">Am Ecktisch sitzt einer, der zu genau hinschaut …</div>' : ''}
      <h4>Für die eigenen Leute</h4><div class="row sm"><span>${UI.ic('salz')} Salz in die Käserei <small>jeder ${C.eigen.salzJe}. Laib doppelt</small></span>${seg([[1, /*t*/'ja'], [0, /*t*/'nein']], H.salz ? 1 : 0, 'haus_salz')}</div>
      <div class="row sm"><span>${UI.ic('kaffee')} Kaffee am Morgen <small>hebt die Laune</small></span>${seg([[1, /*t*/'ja'], [0, /*t*/'nein']], H.eigenKaffee ? 1 : 0, 'haus_eigenKaffee')}</div>
      <div class="hint">Ausgeschenkt und verbraucht wird nur, was offen im Vorrat liegt – und was offen liegt, findet jede Razzia.</div>`;
    return h;
  }
  function versteckeHTML(S) {
    const list = M.stashes(), st = M.status();
    let h = `<div class="row"><span>Offen im Vorrat</span><b>${WAREN.filter(k => st.offen[k] > 0).map(k => `${UI.ic(k)} ${st.offen[k]}`).join(' ') || 'nichts'}</b></div>`;
    h += list.map(s => `<h4>${s.name} <small>${s.wo}${s.fertig ? '' : ' · im Bau'}</small></h4><div class="row sm"><span>Belegt ${s.used} / ${s.cap} · Entdeckung etwa ${Math.round(C.razzia.q * (1 - s.guete) * 100)} %</span></div>` +
      (s.fern ? `<div class="row sm"><span>${WAREN.filter(k => s.ware[k] > 0).map(k => `${UI.ic(k)} ${s.ware[k]}`).join(' ') || 'leer'}</span>${btn('holen:' + s.id, 'Träger holen die Ware', { off: !s.used })}</div>`
        : WAREN.map(k => `<div class="row sm"><span>${UI.ic(k)} ${short(k)} <b>${s.ware[k] || 0}</b></span><span>${btn(`hide:${s.id}:${k}`, /*t*/'hinein', { off: !s.fertig || st.offen[k] < 1 || s.used >= s.cap })}${btn(`take:${s.id}:${k}`, /*t*/'heraus', { off: !(s.ware[k] > 0) })}</span></div>`).join(''))).join('');
    if (!list.length) h += '<div class="hint">Noch gibt es kein Versteck. Was offen im Vorrat liegt, findet eine Hausdurchsuchung mit Sicherheit.</div>';
    const opts = []; for (const b of S.buildings) for (const o of M.stashOptions(b)) opts.push([b, o]);
    h += '<h4>Neue Verstecke</h4>' + opts.map(([b, o]) => `<div class="row sm"><span>${BUILDINGS[o.type].name} <small>in ${Sim.prop(b, 'name')}</small></span>${btn(`bau:${o.type}:${b.id}`, 'Einbauen (' + Object.keys(BUILDINGS[o.type].cost).map(k => `${UI.ic(k)} ${BUILDINGS[o.type].cost[k]}`).join(' ') + ')', { off: !o.ok, title: o.why })}</div>`).join('');
    h += M.paths().filter(p => p.known && !p.depot).map(p => `<div class="row sm"><span>${BUILDINGS.versteck_nische.name} <small>am ${p.name}</small></span>${btn('dig:' + p.id, 'Anlegen (' + UI.ic('bretter') + ' ' + BUILDINGS.versteck_nische.cost.bretter + ')', { off: !Sim.canAfford('versteck_nische') })}</div>`).join('');
    h += `<div class="hint">Das ${BUILDINGS.versteck_kreuz.name} setzt du über die Bauleiste. Ein Depot am Steig erlaubt Etappen: erst zwischenlagern, in einer ruhigen Nacht holen.</div>`;
    return h;
  }
  function verdachtHTML(S) {
    const st = M.status(), m = st.mil;
    let h = `<div class="row big"><span>Verdacht</span>${UI.bar(st.verdacht, st.verdacht >= 50 ? 'low' : '')}</div><div class="row sm"><span>${st.stufenName}</span><b>${st.verdacht.toFixed(0)} / 100</b></div>
      <div class="hint">Er wächst mit jedem Gang, mit heißer Ware, mit Zeugen, auffälligem Wohlstand und jedem Erwischten – und sinkt an ruhigen Tagen, erst recht, wenn die Alm brav Käse verkauft.</div>`;
    if (st.razzia) h += `<div class="status bad">${st.razzia.st === 'warn' ? 'Eine Hausdurchsuchung ist angesagt!' : 'Die Zollwache durchsucht die Alm!'}</div>${st.razzia.st === 'warn' ? btn('hinhalten', 'Den Zöllner hinhalten', { wide: true, off: st.razzia.hin }) : ''}`;
    h += `<div class="row"><span>Hausdurchsuchungen mit Fund</span><b class="${st.vorstrafen ? 'bad' : ''}">${st.vorstrafen} / ${C.almrecht}</b></div>${st.almrecht ? '' : '<div class="status bad">Das Almrecht ist verwirkt.</div>'}
      <h4>Schmieren</h4><div class="row"><span>Dem Finanzer etwas zustecken</span><span>${[10, 25, 50].map(n => btn('bribe:' + n, n + ' T', { off: S.res.taler < n })).join('')}</span></div>
      <div class="hint">Jede Gabe macht ihn gieriger. Sitzt ein Zöllner fest am Posten, wirkt sie besser.</div>
      <div class="row"><span>Doppeltes Spiel</span>${btn('spitzel', 'Falschmeldung liefern', { off: !st.spitzel, title: 'Erst wenn die Zollwache die Alm im Visier hat, hört sie dir zu' })}</div>
      <div class="hint">Als Zuträger lenkst du die Finanzer auf andere Banden. Das senkt den Verdacht kräftig – fliegt aber irgendwann auf.</div>`;
    if (Sim.kampf) {
      h += `<h4>Der bewaffnete Weg</h4><div class="row"><span>Blutzoll</span><b class="${st.blut >= 1 ? 'bad' : ''}">${Oberflaeche.num(st.blut)}</b></div>
        <div class="status${m.st === 'ruhe' && st.blut < 1 ? '' : ' bad'}">${m.st === 'frist' ? `Im Tal sammelt sich Militär: ${m.name}, etwa ${m.staerke} Mann – noch ${Almanach.fmt.sek(m.sek)}.` : m.st === 'trommel' ? 'Trommeln am Saumweg – die Soldaten sind gleich da!' : m.st === 'da' ? 'Soldaten durchkämmen die Alm.' : st.frei ? 'Die Grenze gehört der Bande – für ein paar Tage geht keine Streife.' : st.blut >= 1 ? 'Das Militär rückt wieder aus, sobald die Ruhe um ist.' : 'Kein Blut an den Händen.'}</div>
        <div class="row">${btn('suehne', `Sühnegeld zahlen (${st.suehne} T)`, { off: st.blut <= 0 || S.res.taler < 1 })}${btn('ausliefern', 'Einen Schuldigen stellen', { off: st.blut <= 0 })}</div>
        <div class="row"><span>Grenzposten</span>${btn('sturm', st.posten ? 'ist ausgehoben' : /*t*/'ausheben', { danger: true, off: st.posten || !wehrN() })}</div>
        <div class="hint">Wer Zöllner angreift, ruft Soldaten: erst eine Warnung, dann ein Trupp, bei weiterem Widerstand größere bis zur Strafexpedition. Stillhalten, Sühnegeld oder ein Schuldiger im Arrest besänftigen die Obrigkeit. Ein geschlagenes Kommando öffnet die Pfade für ${C.mil.frei} Tage.</div>`;
    }
    return h;
  }
  function bandeHTML(S) {
    const st = M.status(), b = st.bande, log = M.log();
    let h = `<div class="row big"><span>Ruf unter der Hand</span>${UI.bar(st.ruf)}</div><div class="row"><span>Helfer aus dem Tal</span><b>${st.helfer}</b></div>
      ${st.helfer ? btn('heim', 'Helfer heimschicken', { wide: true }) : `<div class="hint">Mit jedem geglückten Gang wächst dein Ruf. Ab ${C.bande.helferJe} schließen sich Burschen aus dem Tal an.</div>`}
      ${st.verrat ? '<div class="status bad">Einer der Talleute stellt zu viele Fragen …</div>' : ''}`;
    if (b && (b.st === 'aktiv' || b.st === 'gehetzt')) h += `<h4>Konkurrenz</h4><div class="status bad">${esc(b.name)} gehen dieselben Steige${b.st === 'gehetzt' ? ' – die Finanzer sind ihnen auf den Fersen' : ' und machen die Finanzer hellhörig'}.</div><div class="row">${btn('rival:verraten', 'Verraten', { danger: true })}${btn('rival:partner', `Gemeinsame Sache (${C.bande.partner} T)`, { gold: true, off: S.res.taler < C.bande.partner })}</div>`;
    else if (b && b.st === 'partner') h += `<h4>Verbündete</h4><div class="status">${esc(b.name)} teilen die Pfade mit dir.</div>`;
    h += '<h4>Die letzten Gänge</h4>' + (log.length ? log.map(e => `<div class="row sm"><span>Tag ${e.tag} · ${e.art === 'gang' ? 'Gang' : e.art === 'holen' ? 'Etappe' : 'Lockvogel'} · ${e.aus === 'heim' ? 'heimgekommen' : e.aus === 'leer' ? 'leer zurück' : 'gescheitert'}</span><b>${Object.keys(e.heim).map(k => `${UI.ic(k)} ${e.heim[k]}`).join(' ')}${e.art === 'gang' ? ` ${e.ertrag >= 0 ? '+' : ''}${e.ertrag} T` : ''}</b></div>`).join('') : '<div class="hint">Noch ist niemand über die Grenze gegangen.</div>');
    h += `<div class="row sm"><span>Gänge ${Sim.stat('schmuggel.gaenge')} · erwischt ${Sim.stat('schmuggel.erwischt')} · überstandene Razzien ${Sim.stat('schmuggel.razzien')}</span><b>Gewinn ${Sim.stat('schmuggel.gewinn')} T</b></div>`;
    return h;
  }
  function html() {
    const S = Sim.S, body = tab === 'ware' ? wareHTML(S) : tab === 'verstecke' ? versteckeHTML(S) : tab === 'verdacht' ? verdachtHTML(S) : tab === 'bande' ? bandeHTML(S) : gaengeHTML(S);
    return `<button class="close">✕</button><h2>Schwärzerbuch</h2><div class="sw-tabs">${TABS.map(([id, n]) => `<button class="${tab === id ? 'on' : ''}" data-s="tab:${id}">${n}</button>`).join('')}</div><div class="sw-body">${body}</div>`;
  }
  function act(a) {
    const S = Sim.S, [cmd, p1, p2] = a.split(':'); let ok = true;
    if (cmd === 'tab') tab = p1;
    else if (cmd === 'pfad') D.pfad = p1; else if (cmd === 'ziel') D.ziel = +p1; else if (cmd === 'alarm') D.alarm = p1; else if (cmd === 'modus') D.modus = p1;
    else if (cmd === 'n') D.n += +p1; else if (cmd === 'helfer') D.helfer += +p1; else if (cmd === 'bed') D.bed += +p1;
    else if (cmd.startsWith('w_')) { const k = cmd.slice(2); D.ware[k] = Math.max(0, (D.ware[k] || 0) + +p1); }
    else if (cmd.startsWith('t_')) { const k = cmd.slice(2); D.tausch[k] = Math.max(0, (D.tausch[k] || 0) + +p1); }
    else if (cmd.startsWith('haus_')) M.setHouse(cmd.slice(5), p1 === '1');
    else if (cmd === 'scout') ok = !!M.scout(p1); else if (cmd === 'watch') ok = !!M.watch(); else if (cmd === 'lock') ok = !!M.decoy(p1);
    else if (cmd === 'ablenk') { ok = M.distract(p1); if (!ok) UI.toast('Dafür fehlt das Nötige – oder die Finanzer fallen so bald nicht wieder darauf herein.'); }
    else if (cmd === 'los' || cmd === 'nachts') {
      const o = planOpt(); if (cmd === 'nachts') o.um = Sim.nightFrom() + 0.5;
      const r = M.plan(o); ok = r.ok;
      if (!r.ok) UI.toast(r.why, 'warn'); else { if (cmd === 'los') ok = !!M.go(r.run.id); if (ok) { D.ware = {}; D.tausch = {}; Sound.play('pfiff', 0.7); } }
    }
    else if (cmd === 'abbruch') ok = M.abort(+p1); else if (cmd === 'abwurf') ok = M.order(+p1, { abwerfen: true });
    else if (cmd === 'sell') { ok = M.sellFence(p1, +p2) > 0; if (ok) Sound.play('coin'); }
    else if (cmd === 'hide') ok = M.hide(+p1, p2, 5) > 0; else if (cmd === 'take') ok = M.take(+p1, p2, 5) > 0;
    else if (cmd === 'holen') { ok = !!M.fetch(+p1, { traeger: 2 }); if (!ok) UI.toast('Dafür ist gerade kein Träger frei.'); }
    else if (cmd === 'bau') { ok = !!M.buildStash(p1, +p2); if (ok) Sound.play('place'); } else if (cmd === 'dig') { ok = !!M.dig(p1); if (ok) Sound.play('place'); else UI.toast('Am Steig findet sich kein Platz für eine Nische.'); }
    else if (cmd === 'bribe') ok = M.bribe(+p1) !== 0 || true; else if (cmd === 'spitzel') ok = M.informant(); else if (cmd === 'hinhalten') ok = M.stall();
    else if (cmd === 'suehne') ok = M.atone() > 0;
    else if (cmd === 'ausliefern') { const a = S.agents.filter(q => !q.arriving && q.base !== 'vroni' && q.base !== 'sepp' && !(q.duty && q.duty.k === 'schwarz' && q.duty.role === 'arrest')).sort((p, q) => (p.job ? 1 : 0) - (q.job ? 1 : 0))[0]; ok = !!a && M.surrender(a.id); if (!a) UI.toast('Es findet sich keiner, der den Kopf hinhält.'); }
    else if (cmd === 'sturm') { close(); UI.ext.act.swStorm(); return; }
    else if (cmd === 'heim') ok = M.dismissHelpers(); else if (cmd === 'rival') ok = M.rival(p1);
    Sound.play(ok ? 'click' : 'error');
    render();
  }
  function render() { if (!isOpen) return; const box = document.getElementById('modal-box'), sb = box.querySelector('.sw-body'), y = sb ? sb.scrollTop : 0; box.innerHTML = html(); const nb = box.querySelector('.sw-body'); if (nb) nb.scrollTop = y; }
  function open(t) {
    if (!on() || Sim.S.mode === 'menu') return false;
    if (t) tab = t;
    UI.openModal('schwarz', html()); isOpen = true; Sound.play('open');
    document.getElementById('modal-box').onclick = e => { if (e.target.closest('.close')) { Sound.play('click'); close(); return; } const b = e.target.closest('[data-s]'); if (b && !b.disabled) act(b.dataset.s); };
    return true;
  }
  function close() { if (UI.modal === 'schwarz') UI.closeModal(); isOpen = false; }
  Bus.on('ui:modal', o => { if (!o) isOpen = false; });

  // ------------------------------ Meldeleiste ------------------------------
  let hud = null, hudHTML = '', uiT = 0, hooked = false;
  function initDom() {
    if (hud) return;
    const st = document.createElement('style');
    st.textContent = `#modal-box.m-schwarz{width:min(680px,100%);display:flex;flex-direction:column;max-height:calc(100dvh - 24px);overflow:hidden}
      .sw-tabs{display:flex;flex-wrap:wrap;gap:4px;padding-bottom:6px;flex:none}.sw-tabs button{font:inherit;color:var(--cream);background:linear-gradient(#5a4028,#3a2616);border:2px solid var(--iron);border-radius:7px;padding:6px 10px;cursor:pointer;white-space:nowrap;min-height:36px}
      .sw-tabs button.on{background:linear-gradient(#e2b54a,#9a6a18);color:#2a1a06;font-weight:700}.sw-body{overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;flex:1;min-height:0;padding-right:6px}.sw-body .btn{margin:2px}.sw-body .btn.wide{margin:6px 0}
      .sw-lage{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:13.5px;padding:6px 9px;border-radius:7px;background:rgba(0,0,0,.28);margin-bottom:4px}
      #schwarz-hud{display:flex;flex-direction:column;gap:5px;align-items:flex-start;max-width:min(360px,62vw);pointer-events:auto}
      #schwarz-hud .sw-line{padding:5px 10px;border-radius:8px;background:rgba(38,26,16,.9);border:2px solid #7a6ca8;color:#f6ead2;font-weight:600;font-size:13.5px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
      #schwarz-hud .sw-line.bad{border-color:#c0563a}#schwarz-hud .btn{margin:0;padding:3px 9px;min-height:30px}
      @media (max-height:520px){#schwarz-hud .sw-line{font-size:12.5px;padding:3px 8px}}`;
    document.head.appendChild(st);
    hud = document.createElement('div'); hud.id = 'schwarz-hud'; hud.className = 'hidden';
    hud.addEventListener('pointerdown', e => e.stopPropagation());
    hud.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; Sound.play('click'); if (b.dataset.s === 'buch') open(); else if (b.dataset.s.startsWith('abwurf:')) M.order(+b.dataset.s.slice(7), { abwerfen: true }); });
    document.getElementById('ui').querySelector('#hud').appendChild(hud); UI.dock(hud, 'dock-left');
  }
  function updateDom(S) {
    if (!hud) return;
    const st = M.status(), lines = [];
    if (S.mode !== 'menu') {
      for (const r of M.runs()) { if (r.st === 'geplant') continue; const hot = r.st === 'her' && r.m.some(m => m.hot); lines.push(`<div class="sw-line${r.al ? ' bad' : ''}">${UI.ic('kraxe')} ${r.al ? 'Zollwache!' : RST[r.st] || ''}${hot ? ` <button class="btn" data-s="abwurf:${r.id}">Abwerfen</button>` : ''}</div>`); }
      if (st.razzia) lines.push(`<div class="sw-line bad">${st.razzia.st === 'warn' ? `Hausdurchsuchung in ${Almanach.fmt.sek(Math.max(1, st.razzia.t))}` : 'Hausdurchsuchung läuft'}</div>`);
      if (st.mil.st === 'frist') lines.push(`<div class="sw-line bad">Militär rückt aus in ${Almanach.fmt.sek(Math.max(1, st.mil.sek))}</div>`);
      else if (st.mil.st === 'trommel') lines.push('<div class="sw-line bad">Trommeln am Saumweg!</div>');
      if (lines.length) lines.push('<div class="sw-line"><button class="btn" data-s="buch">Schwärzerbuch</button></div>');
    }
    const h = lines.join('');
    if (h !== hudHTML) { hudHTML = h; hud.innerHTML = h; }
    hud.classList.toggle('hidden', !h);
    if (isOpen && tab !== 'gaenge') { rT -= 1; if (rT <= 0) { rT = 4; render(); } }
  }
  let rT = 4;
  function hookInput() {
    if (hooked) return;
    let G; try { G = Game; } catch (e) { return; }
    if (!G || !G.hooks) return;
    hooked = true;
    const sel = () => { try { return KampfView.selIds(); } catch (e) { return []; } };
    // Wehrleute ausgewählt: Rechtsklick (Touch: Antippen) auf einen Zöllner = angreifen, auf den Posten = ausheben. Vor dem Kampfmodul eingehängt.
    const cmd = hit => {
      if (!on() || !hit || !sel().length) return false;
      if (hit.kind === 'zoll') { M.attack(hit.ref.id, sel()); return true; }
      if (hit.kind === 'posten' && !hit.ref.aus) { const f = M.stormPost(); if (f.length) Sim.kampf.order(sel(), { attack: f[0].id }); return true; }
      return false;
    };
    G.hooks.rclick.unshift((sx, sy) => cmd(Gfx.pick(sx, sy)));
    G.hooks.click.unshift((sx, sy, hit, touch) => touch ? cmd(hit) : false);
    window.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey || !on() || G.state !== 'game' || UI.dialogOpen()) return;
      if (e.key.toLowerCase() === 'k' && (!UI.modal || UI.modal === 'schwarz')) { if (isOpen) close(); else open(); }
    });
  }
  // Xavers Vorschlag: im Endlosspiel ohne Schmuggel bietet der Händler einmal an, was „drüben“ zu holen wäre
  Bus.on('trader:arrived', () => {
    const S = Sim.S; if (!S || S.mode !== 'endless' || on() || S.day < 8 || S.flags.schwarzFrage || UI.modal || UI.dialogOpen()) return;
    S.flags.schwarzFrage = true;
    UI.confirm('Der Xaver hat da einen Vorschlag …', '„Vroni, unter uns: Drent überm Joch kost’ der Kaffee an Pappenstiel, und herent zahlt ma si dumm und deppert. A paar Kraxn, a finstere Nacht … Die Finanzer derfst halt ned unterschätzen.“<br><br>Einschlagen schaltet das Grenzgebiet frei: Schmuggel, Zöllner, Razzien.', 'Einschlagen', () => M.enable(true));
  });

  // -------------------------------- Almanach -------------------------------
  const PAGE = { id: 'schwaerzen', title: 'Schwärzen', html: () => {
    const { sek, tabelle, zitat, liste, pct, uhr } = Almanach.fmt, Kp = BALANCE.kampf, W = Kp ? Kp.weapons : null, F = Kp ? Kp.foes : null;
    return `<h3>Schwärzen</h3>${zitat('A Finanzer, der di ned siecht, is da liabste Finanzer.', 'Sepp')}
      <p>Die Alm liegt an der Grenze. Drüben ist billig, was herüben teuer ist. Wer es herüberträgt, „schwärzt“ – und hat die Zollwache am Hals. Alles Nötige steht im <b>Schwärzerbuch</b> in der ${BUILDINGS.kraxenkammer.name} (Taste <b>K</b>).</p>
      <h4>Ware</h4>${tabelle(['Ware', /*t*/'drüben', 'herüben etwa', 'Last', 'Hitze'], WAREN.map(k => [`${UI.ic(k)} ${short(k)}`, C.waren[k].drueben + ' T', C.waren[k].hueben + ' T', C.waren[k].last, '×' + Oberflaeche.num(C.waren[k].heiss)]))}
      <p>Ein Träger schafft ${C.traglast} Last. Bezahlt wird in Talern oder im Tausch gegen Alm-Erzeugnisse (drüben gelten sie das ${Oberflaeche.num(C.tausch.faktor)}-Fache des Händlerpreises). Der Hehler zahlt je nach Sättigung des Markts ${pct(C.preis.min)} bis ${pct(C.preis.max)} des Richtpreises; er kommt nachts zur Kapelle oder unauffällig mit dem Händler. Kaffee und Tabak gehen im Gasthaus unter der Budel für ${C.gast.preis.kaffee} und ${C.gast.preis.tabak} Taler weg.</p>
      <h4>Der Gang</h4>${liste([
        'Ein <b>Steig</b> muss erst ausgekundschaftet sein. Ein <b>Ausguck</b> verrät die festen Runden der Finanzer für ' + C.kundTage + ' Tage.',
        `Am Tag sehen die Finanzer ${C.sicht.weit} Meter weit, bei Nacht je nach Mond nur ${Math.round(C.sicht.weit * C.sicht.nacht * 0.55)} bis ${Math.round(C.sicht.weit * C.sicht.nacht * 1.45)}. Nebel halbiert die Sicht, Regen und Wald helfen ebenfalls – aber Nacht und Schlechtwetter machen den Berg gefährlicher.`,
        'Ruft die Streife „Halt!“, werfen die Träger die Ware ab und kommen davon – oder sie rennen mit der Ware und riskieren Schüsse, Strafe und ' + C.arrest[0] + '–' + C.arrest[1] + ' Tage Arrest. Wer sitzt, behält seine Stelle.',
        'Ein <b>Lockvogel</b> mit leerer Kraxe, ein Fest oder ein Feuer ziehen die Streifen ab.'])}
      <h4>Verdacht</h4><p>Vier Stufen (${C.stufenNamen.join(' → ')}), ab ${C.stufen.join(', ')} Punkten. Ab Stufe ${C.razzia.abStufe} drohen <b>Hausdurchsuchungen</b>: Offene Ware wird sicher gefunden, versteckte nur selten. Nach ${C.almrecht} Durchsuchungen mit Fund ist das Almrecht verwirkt.</p>
      ${tabelle(['Versteck', /*t*/'fasst', 'wird gefunden'], ['versteck_boden', 'versteck_keller', 'versteck_kreuz', 'versteck_nische'].map(t => [BUILDINGS[t].name, BUILDINGS[t].versteck.cap + ' Last', 'etwa ' + pct(C.razzia.q * (1 - BUILDINGS[t].versteck.guete))]))}
      ${W && F ? `<h4>Der bewaffnete Weg</h4><p>Zöllner lassen sich auch bekämpfen: Wehrleute auswählen und einen Zöllner (oder den Grenzposten) mit Rechtsklick angreifen, oder einer Partie eine <b>Bedeckung</b> mitgeben, die „durchbricht“. Leicht wird das nicht:</p>
      ${tabelle(['Waffe', 'Schaden', 'Reichweite', 'Pause', 'Munition'], [['gewehr', 'aus dem Vorrat'], ['karabiner', /*t*/'unbegrenzt'], ['karabiner_m', /*t*/'unbegrenzt']].map(([k, m]) => [W[k].name, W[k].dmg, W[k].range + ' m', Oberflaeche.num(W[k].cd) + ' s', m]))}
      <p>Wer auf Zöllner schießt, ruft <b>Soldaten</b>: nach dem ersten Gefecht eine Warnung und eine Frist von ${sek(C.mil.frist)}, dann rückt ein Trupp an (${C.mil.stufen.map(s => `${s.name}: ${s.n} Mann`).join(', ')} – mehr, je höher der Blutzoll). Stillhalten, Sühnegeld (${C.mil.suehne} Taler je Punkt) oder ein Schuldiger im Arrest senken ihn. Ein geschlagenes Kommando bringt ${C.mil.ruhe} Tage Ruhe und ${C.mil.frei} Tage freie Pfade – der nächste Trupp ist größer.</p>` : ''}`; } };
  function syncAlmanach() { const l = UI.ext.almanach, i = l.indexOf(PAGE), want = !!(Sim.S && on()); if (want && i < 0) l.push(PAGE); if (!want && i >= 0) l.splice(i, 1); }

  const V = { open, close, get tab() { return tab; }, get draft() { return D; }, get isOpen() { return isOpen; }, render };
  window.SchmuggelView = V;
  return V;
})();
