// ---------------------------------------------------------------------------
// KAMPF (Darstellung und Bedienung): Wolf, Viehdiebe, Söldner, Waffen als Requisiten,
// Waffenkammer und Wachturm, Lebensbalken, Auswahlringe, Zielmarken, Mündungsfeuer,
// Klänge (Schuss, Heulen, Alarm), Infofenster, Truppensteuerung.
//
// Bedienung
//   Maus:     Klick auf einen Wehrmann wählt ihn aus, Umschalt+Klick nimmt ihn dazu / heraus.
//             Auswahlrahmen: Umschalt + Ziehen mit der linken Taste – oder das Ziehen auf einem Wehrmann beginnen
//             (gewöhnliches Ziehen auf der Wiese verschiebt weiterhin die Karte).
//             Rechtsklick (ohne Ziehen) auf den Boden = hingehen, auf einen Feind = angreifen. Rechts-Ziehen dreht die Kamera wie bisher.
//   Tasten:   G = alle Wehrleute auswählen, H = Stellung halten, Esc = Auswahl aufheben.
//   Touch:    Wehrmann antippen, dann Ziel (Boden oder Feind) antippen. Knopf „Alle Wehrleute“ unten links.
//
// Die Knöpfe „Aufbieten“ erscheinen im Bewohnerfenster, sobald es ernst wird: im Endlosspiel, bei Gefahr,
// wenn eine Waffenkammer steht oder eine Mission S.flags.wehr = true setzt.
// ---------------------------------------------------------------------------
const KampfView = (() => {
  const K = BALANCE.kampf, kf = Sim.kampf, PLAT = 5.18;
  let ready = false, hooked = false, frame = 0, uiT = 0, howlT = 8, shiftDown = false;
  let hud = null, statusEl = null, allBtn = null, boxEl = null, lastStatus = '', lastBtn = '';

  // ------------------------------- Aussehen --------------------------------
  Models.LOOKS.dieb = r => ({ shirt: 0x4a463c, vest: 0x2b2824, pants: 0x35302a, hair: 0x1d1612, sock: 0x2b2824, hat: 0x1f1c19, cape: r() < 0.5 ? 0x3a372f : 0 });
  Models.LOOKS.soeldner = r => ({ shirt: [0x7a2a22, 0x6a5a22, 0x2f4a6a][Math.floor(r() * 3)], vest: 0x5d6066, pants: 0x3a3226, hair: 0x2b2019, sock: 0x4a4038, hat: 0x565a60, beard: r() < 0.6 ? 0x3a2a1f : 0 });

  // Eigenes Wolfsmodell (gleicher Aufbau wie Models.quadruped, damit Models.animateQuad passt)
  function wolf(seed) {
    const coat = [0x6d6f73, 0x595b60, 0x7f7d78][seed % 3], belly = 0xb5b2a8, dark = 0x2e2e31;
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const LH = 0.5, BY = 0.72;
    body.add(Models.partMesh(b => {
      b.ball('plain', 0.27, 0, BY, -0.05, { sx: 0.8, sy: 0.85, sz: 2.3, c: coat, detail: 2 });
      b.ball('plain', 0.27, 0, BY + 0.05, 0.36, { sx: 0.9, sy: 1.0, sz: 1.15, c: coat, detail: 1 });
      b.ball('plain', 0.2, 0, BY - 0.1, 0.05, { sx: 0.85, sy: 0.6, sz: 2.4, c: belly, detail: 1 });
      b.ball('plain', 0.17, 0, BY + 0.2, 0.3, { sx: 0.7, sy: 0.6, sz: 2.0, c: dark, detail: 1 });
      b.ball('plain', 0.2, 0, BY + 0.12, 0.62, { sx: 0.85, sy: 0.95, sz: 1.0, c: coat, detail: 1 });
    }));
    const leg = (sx, z) => {
      const g = Models.partMesh(b => { b.box('plain', 0.11, LH * 0.55, 0.14, 0, -LH * 0.55, 0, { c: coat }); b.box('plain', 0.08, LH * 0.4, 0.09, 0, -LH * 0.95, 0.01, { c: coat }); b.box('plain', 0.1, 0.06, 0.15, 0, -LH, 0.03, { c: dark }); });
      g.position.set(sx * 0.15, LH, z); root.add(g); return g;
    };
    const legs = [leg(-1, 0.42), leg(1, 0.42), leg(-1, -0.5), leg(1, -0.5)];
    const head = Models.partMesh(b => {
      b.ball('plain', 0.17, 0, 0.05, 0.1, { sx: 1.0, sy: 0.95, sz: 1.15, c: coat, detail: 1 });
      b.box('plain', 0.13, 0.1, 0.26, 0, -0.07, 0.2, { c: coat }); b.box('plain', 0.11, 0.05, 0.24, 0, -0.1, 0.2, { c: belly });
      b.box('plain', 0.06, 0.05, 0.05, 0, -0.01, 0.44, { c: 0x141416 });
      for (const s of [-1, 1]) {
        b.add('plain', new THREE.ConeGeometry(0.06, 0.16, 4), { x: s * 0.1, y: 0.25, z: 0.04, rz: -s * 0.15, c: dark });
        b.ball('fire', 0.022, s * 0.075, 0.09, 0.24, { detail: 0 });   // die Augen glühen im Dunkeln
      }
    });
    head.position.set(0, BY + 0.2, 0.74); body.add(head);
    const tail = Models.partMesh(b => { b.ball('plain', 0.09, 0, -0.26, -0.1, { sx: 0.9, sy: 3.0, sz: 0.9, rx: 0.35, c: coat, detail: 1 }); b.ball('plain', 0.06, 0, -0.5, -0.19, { c: dark, detail: 0 }); });
    tail.position.set(0, BY + 0.08, -0.62); body.add(tail);
    root.scale.setScalar(1.15);
    return { root, body, legs, head, tail, t: seed % 10, quad: true };
  }

  // Waffen als Requisiten an der rechten Hand (zeigen bei hängendem Arm nach vorn)
  function addProps(h) {
    if (h.kp) return h.kp;
    const mk = fn => { const g = Models.partMesh(fn); g.position.set(0, -0.56, 0); g.visible = false; h.armR.add(g); return g; };
    h.kp = {
      knueppel: mk(b => { b.cyl('wood', 0.07, 0.035, 0.75, 0, 0, 0, { rx: Math.PI / 2, y: -0.02, z: 0.3, c: 0x5a4330, seg: 6 }); }),
      gabel: mk(b => {
        b.cyl('wood', 0.025, 0.025, 1.5, 0, 0, 0, { rx: Math.PI / 2, y: -0.02, z: 0.45, c: 0x7d6044, seg: 6 });
        b.box('metal', 0.26, 0.03, 0.03, 0, -0.035, 1.2, { c: 0x6a6d72 }); for (const x of [-0.12, 0, 0.12]) b.box('metal', 0.022, 0.022, 0.34, x, -0.03, 1.37, { c: 0x8a8d92 });
      }),
      gewehr: mk(b => {
        b.box('wood', 0.05, 0.09, 0.55, 0, -0.06, 0.12, { c: 0x5a3a22 }); b.box('wood', 0.045, 0.13, 0.24, 0, -0.11, -0.24, { c: 0x4a2f1c });
        b.cyl('metal', 0.018, 0.018, 0.78, 0, 0, 0, { rx: Math.PI / 2, y: 0.01, z: 0.62, c: 0x3a3c40, seg: 6 });
      }),
      saebel: mk(b => { b.box('metal', 0.02, 0.05, 0.78, 0, -0.04, 0.5, { c: 0xb9bcc0 }); b.box('metal', 0.16, 0.04, 0.03, 0, -0.035, 0.1, { c: 0x8a6a2a }); b.box('wood', 0.035, 0.035, 0.14, 0, -0.035, 0.02, { c: 0x2a1d14 }); }),
    };
    return h.kp;
  }
  function showWeapon(h, which, aim) {
    const kp = addProps(h);
    for (const n in kp) kp[n].visible = n === which;
    h.props.axe.visible = which === 'axt';
    if (aim) { h.armR.rotation.x = -1.35; h.armR.rotation.z = 0.12; h.armL.rotation.x = -1.2; h.armL.rotation.z = -0.55; h.body.rotation.x = 0.05; }
    if (which === 'gewehr') kp.gewehr.rotation.x = aim ? 1.35 : -1.3 - h.armR.rotation.x;   // angelegt bzw. geschultert
  }
  function hideWeapons(h) { if (h.kp) for (const n in h.kp) h.kp[n].visible = false; }

  // -------------------------------- Gebäude --------------------------------
  Models.B.waffenkammer = b => {
    b.base(5.6, 4.4, 0.4);
    b.box('stone', 5.4, 2.3, 4.2, 0, 0.4, 0, { c: 0xa29d93 });
    const r = b.house({ w: 5.5, d: 4.3, h: 0.9, y: 2.7, pitch: 1.4, ov: 0.7, wc: 0x6a4a30, rc: 0x5a514a, gc: 0x6a4a30 });
    b.door(0, 0.4, 2.1, 0, { w: 1.3, h: 1.9, cross: true, c: 0x4b3625 });
    for (const y of [0.9, 1.8]) b.box('metal', 1.34, 0.09, 0.04, 0, y, 2.26, { c: 0x2a2a2c });
    for (const x of [-1.9, 1.9]) { b.window(x, 1.75, 2.1, 0, { w: 0.5, h: 0.5, frame: 0x3a3a3c }); for (const dx of [-0.12, 0.12]) b.box('metal', 0.04, 0.5, 0.04, x + dx, 1.5, 2.2, { c: 0x2a2a2c }); }
    b.window(2.7, 1.75, 0, Math.PI / 2, { w: 0.5, h: 0.5, frame: 0x3a3a3c }); b.window(-2.7, 1.75, 0.2, -Math.PI / 2, { w: 0.5, h: 0.5, frame: 0x3a3a3c });
    // Schild überm Tor, Gewehrständer, Pulverfass, Kiste, Strohscheibe
    b.box('metal', 0.5, 0.6, 0.06, 0, 2.5, 2.16, { c: 0x8c2f25 }); b.box('metal', 0.36, 0.08, 0.07, 0, 2.76, 2.17, { c: 0xd8b24a }); b.box('metal', 0.08, 0.4, 0.07, 0, 2.6, 2.17, { c: 0xd8b24a });
    b.at(1.75, 0, 2.5, 0, () => {
      b.box('wood', 1.3, 0.08, 0.1, 0, 1.0, 0, { c: 0x4a3323 }); for (const x of [-0.6, 0.6]) b.box('wood', 0.09, 1.05, 0.09, x, 0, 0, { c: 0x4a3323 });
      for (const x of [-0.35, 0, 0.35]) { b.beam('wood', [x, 0, 0.35], [x, 1.25, 0.03], 0.06, { c: 0x5a3a22 }); b.beam('metal', [x, 0.7, 0.17], [x, 1.55, -0.03], 0.03, { c: 0x3a3c40 }); }
    });
    b.barrel(-1.9, 0, 2.75, 0.9); b.box('wood', 0.8, 0.5, 0.6, -2.55, 0, 2.5, { c: 0x77583a, ry: 0.25 });
    b.at(-3.0, 0, -0.6, 0, () => {
      b.beam('wood', [0, 0, 0.3], [0, 1.3, 0], 0.08, { c: 0x5a4330 }); b.beam('wood', [0, 0, -0.3], [0, 1.3, 0], 0.08, { c: 0x5a4330 });
      b.cyl('plain', 0.6, 0.6, 0.14, 0, 0, 0, { rz: Math.PI / 2, x: -0.05, y: 1.3, c: 0xd6ba62, seg: 14 }); b.cyl('plain', 0.3, 0.3, 0.16, 0, 0, 0, { rz: Math.PI / 2, x: -0.06, y: 1.3, c: 0xf1ece0, seg: 12 }); b.cyl('plain', 0.11, 0.11, 0.18, 0, 0, 0, { rz: Math.PI / 2, x: -0.07, y: 1.3, c: 0xa3242b, seg: 10 });
    });
    b.stones(4, 5, 4, r.roofAt, 21);
  };
  Models.B.wachturm = b => {
    const P = 5.0;
    b.base(3.0, 3.0, 0.3);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      b.beam('wood', [sx * 1.35, 0.3, sz * 1.35], [sx * 1.15, P, sz * 1.15], 0.2, { c: 0x5a4330 });
      b.beam('wood', [sx * 1.4, P, sz * 1.4], [sx * 1.4, P + 2.15, sz * 1.4], 0.12, { c: 0x5a4330 });
    }
    for (let i = 0; i < 4; i++) b.at(0, 0, 0, i * Math.PI / 2, () => {
      b.beam('wood', [-1.32, 0.5, 1.32], [1.22, 2.6, 1.24], 0.1, { c: 0x6b4c30 }); b.beam('wood', [1.24, 2.7, 1.24], [-1.16, 4.85, 1.16], 0.1, { c: 0x6b4c30 });
      b.box('wood', 2.55, 0.12, 0.12, 0, 2.58, 1.24, { c: 0x4a3524 });
      b.box('wood', 3.3, 0.1, 0.1, 0, P + 1.0, 1.55, { c: 0x4a3323 }); b.box('wood', 3.2, 0.55, 0.06, 0, P + 0.18, 1.55, { c: 0x7d5a3a });
    });
    b.box('wood', 3.3, 0.18, 3.3, 0, P, 0, { c: 0x6b4c30 });
    b.add('roof', new THREE.ConeGeometry(2.75, 1.3, 4), { y: P + 2.15 + 0.65, ry: Math.PI / 4, c: 0x5a514a });
    b.box('wood', 0.14, 0.5, 0.14, 0, P + 3.3, 0, { c: 0x4a3524 }); b.box('plain', 0.5, 0.3, 0.03, 0.3, P + 3.5, 0, { c: 0xa3242b });
    // Leiter an der Vorderseite, Alarmglocke unterm Dach
    for (const x of [-0.3, 0.3]) b.beam('wood', [x, 0, 2.15], [x, P + 0.2, 1.68], 0.07, { c: 0x6b4c30 });
    for (let i = 0; i < 11; i++) b.box('wood', 0.6, 0.05, 0.05, 0, 0.4 + i * 0.45, 2.11 - i * 0.041, { c: 0x7d6044 });
    b.ball('metal', 0.2, 0.95, P + 1.8, 0.95, { c: 0xc9a23a, sy: 1.1 }); b.box('metal', 0.03, 0.3, 0.03, 0.95, P + 1.95, 0.95, { c: 0x2a2a2c });
  };

  // -------------------------------- Symbole --------------------------------
  Icons.D.gewehr = g => {
    g.save(); g.translate(32, 33); g.rotate(-0.62);
    g.fillStyle = '#5c6066'; g.fillRect(0, -6, 30, 5); g.strokeStyle = '#1f2124'; g.lineWidth = 1.5; g.strokeRect(0, -6, 30, 5);
    g.fillStyle = '#7a4d28'; g.beginPath(); g.moveTo(-29, -2); g.lineTo(-12, -7); g.lineTo(14, -6); g.lineTo(14, 1); g.lineTo(-8, 3); g.lineTo(-27, 12); g.closePath(); g.fill();
    g.strokeStyle = '#2f1c0c'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#d8b24a'; g.fillRect(-6, -8, 7, 4); g.strokeStyle = '#2f1c0c'; g.lineWidth = 2; g.beginPath(); g.arc(-4, 6, 4.5, 0, Math.PI); g.stroke();
    g.restore();
  };
  Icons.D.munition = g => {
    g.fillStyle = '#7a4d28'; g.beginPath(); g.moveTo(12, 30); g.quadraticCurveTo(8, 58, 32, 58); g.quadraticCurveTo(56, 58, 52, 30); g.closePath(); g.fill(); g.strokeStyle = '#2f1c0c'; g.lineWidth = 2.5; g.stroke();
    g.fillStyle = '#5a3a1e'; g.beginPath(); g.moveTo(10, 30); g.quadraticCurveTo(32, 46, 54, 30); g.lineTo(52, 24); g.lineTo(12, 24); g.closePath(); g.fill(); g.stroke();
    for (const [x, y] of [[22, 16], [33, 11], [44, 17]]) { const gr = g.createRadialGradient(x - 2, y - 2, 1, x, y, 7); gr.addColorStop(0, '#e6e9ec'); gr.addColorStop(1, '#4d5257'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 6.5, 0, TAU); g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#1f2124'; g.stroke(); }
    g.fillStyle = '#d8b24a'; g.beginPath(); g.arc(32, 38, 3.5, 0, TAU); g.fill();
  };

  // --------------------------------- Klänge --------------------------------
  Sound.FX.shot = (k = 1) => { const { tone, noise, now } = Sound.kit, t = now(); noise(t, 0.05, 'highpass', 1600, 0.7, 0.9 * k); noise(t, 0.4, 'lowpass', 1100, 0.8, 0.9 * k, undefined, { to: 140, rev: true }); tone('sine', 150, t, 0.002, 0.14, 0.6 * k, undefined, { to: 48 }); };
  Sound.FX.howl = (k = 1) => {
    const { tone, now } = Sound.kit, t = now();
    for (const [d, f, g] of [[0, 300, 0.11], [1.1, 350, 0.08], [2.0, 270, 0.06]]) {
      tone('sine', f, t + d, 0.5, 2.4, g * k, undefined, { to: f * 1.62, glide: 0.8, rev: true });
      tone('triangle', f * 2, t + d, 0.6, 2.0, g * 0.25 * k, undefined, { to: f * 3.24, glide: 0.8, rev: true });
    }
  };
  Sound.FX.alarm = (k = 1) => { const { tone, now } = Sound.kit, t = now(); for (let i = 0; i < 6; i++) for (const [m, a] of [[1, 1], [2.76, 0.5], [5.4, 0.25]]) tone('sine', 830 * m, t + i * 0.2, 0.002, 0.5 / Math.sqrt(m), 0.16 * a * k, undefined, { rev: true }); };
  Sound.FX.hit = (k = 1) => { const { tone, noise, now } = Sound.kit, t = now(); noise(t, 0.08, 'lowpass', 600, 1, 0.5 * k); tone('sine', 110, t, 0.002, 0.1, 0.4 * k, undefined, { to: 60 }); };
  Sound.FX.growl = (k = 1) => { const { tone, noise, now } = Sound.kit, t = now(); tone('sawtooth', 75, t, 0.05, 0.45, 0.2 * k, undefined, { to: 95 }); noise(t, 0.45, 'lowpass', 500, 2, 0.2 * k, undefined, { a: 0.05 }); };
  Sound.FX.yelp = (k = 1) => { const { tone, now } = Sound.kit, t = now(); tone('sine', 950, t, 0.01, 0.22, 0.2 * k, undefined, { to: 420, rev: true }); };

  // ------------------------------ Szenenobjekte ----------------------------
  const fObj = new Map(), bars = [], rings = [], pulses = [], tracers = [], flashes = [];
  let barN = 0, ringN = 0, ringGeo = null, ringMats = null;
  const right = new THREE.Vector3(), COL = { own: new THREE.Color(0.3, 0.95, 0.25), foe: new THREE.Color(1.15, 0.18, 0.12), cow: new THREE.Color(1.1, 0.85, 0.2) };
  function initScene() {
    ringGeo = new THREE.RingGeometry(0.78, 1.0, 40); ringGeo.rotateX(-Math.PI / 2);
    const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide });
    ringMats = { sel: mat(new THREE.Color(0.35, 1.25, 0.3), 0.95), wehr: mat(new THREE.Color(0.75, 0.9, 1.0), 0.4), foe: mat(new THREE.Color(1.4, 0.2, 0.12), 0.9), move: mat(new THREE.Color(0.35, 1.25, 0.3), 0.6) };
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(ringGeo, mat(new THREE.Color(1, 1, 1), 0)); m.visible = false; m.renderOrder = 8; Gfx.scene.add(m); pulses.push({ m, t: 0, foe: null }); }
    for (let i = 0; i < 5; i++) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: new THREE.Color(3, 2.5, 1.2), transparent: true })); l.visible = false; l.frustumCulled = false; Gfx.scene.add(l); tracers.push({ l, t: 0 });
    }
    const c = Tex.mk(32), g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,220,140,.8)'); gr.addColorStop(1, 'rgba(255,160,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(5, 3.6, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.visible = false; s.renderOrder = 9; Gfx.scene.add(s); flashes.push({ s, t: 0 }); }
  }
  function ring(x, z, rad, mat) {
    let m = rings[ringN];
    if (!m) { m = rings[ringN] = new THREE.Mesh(ringGeo, mat); m.renderOrder = 8; Gfx.scene.add(m); }
    ringN++; m.visible = true; m.material = mat; m.position.set(x, Terrain.h(x, z) + 0.3, z); m.scale.setScalar(rad);
  }
  function bar(x, y, z, frac, col, k) {
    let b = bars[barN];
    if (!b) {
      const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x120c08, depthTest: false, transparent: true, opacity: 0.85 })), fg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffffff, depthTest: false, transparent: true }));
      fg.center.set(0, 0.5); bg.renderOrder = 9; fg.renderOrder = 10; Gfx.scene.add(bg, fg); b = bars[barN] = { bg, fg };
    }
    barN++;
    const w = 1.15 * k, h = 0.13 * k;
    b.bg.visible = b.fg.visible = true; b.bg.position.set(x, y, z); b.bg.scale.set(w + 0.09 * k, h + 0.09 * k, 1);
    b.fg.position.set(x - right.x * w / 2, y - right.y * w / 2, z - right.z * w / 2); b.fg.scale.set(Math.max(0.001, w * clamp(frac, 0, 1)), h, 1); b.fg.material.color.copy(col);
  }
  function pulse(x, z, foe, mat) {
    let p = pulses[0]; for (const q of pulses) if (q.t <= 0) { p = q; break; } else if (q.t < p.t) p = q;
    p.t = 1.1; p.x = x; p.z = z; p.foe = foe || null; p.m.material.color.copy(mat.color); p.m.visible = true;
  }
  function addFoe(f) {
    const o = f.kind === 'wolf' ? wolf(f.id) : Models.human(f.kind, f.id);
    o.kind = f.kind; o.dying = -1; o.seen = frame;
    o.root.position.set(f.x, Terrain.h(f.x, f.z), f.z); o.root.rotation.y = f.hd;
    Gfx.scene.add(o.root); fObj.set(f.id, o); return o;
  }
  function towerY(a) { const bo = a.duty && Gfx.buildingObj(a.duty.b); return bo ? bo.y0 + PLAT : Terrain.h(a.x, a.z); }
  const selIds = () => { const s = UI.selection; return s && s.kind === 'wehr' ? s.ref.ids : []; };
  // Auswahl-Art 'wehr': ref trägt die Ids; x/z liegen weit draußen, damit der Standard-Auswahlring nicht stört
  const wehrSel = ids => ({ kind: 'wehr', ref: { ids, x: 1e5, z: 1e5 } });
  function selectAll() {
    const ids = kf.wehr().map(a => a.id);
    if (!ids.length) { UI.toast('Niemand ist aufgeboten – wähle einen Knecht an und biete ihn auf.'); return; }
    Sound.play('click'); UI.select(wehrSel(ids));
  }

  Gfx.hooks.reset.push(S => {
    if (!ready) { initScene(); ready = true; }
    for (const o of fObj.values()) Gfx.scene.remove(o.root); fObj.clear();
    for (const p of pulses) { p.t = 0; p.m.visible = false; }
    for (const f of S.foes || []) addFoe(f);
    initDom(); hookInput();
  });

  Gfx.hooks.update.push((S, dt) => {
    if (!ready || !S.foes) return;
    if (!hooked) hookInput();
    frame++; barN = 0; ringN = 0;
    right.setFromMatrixColumn(Gfx.camera.matrixWorld, 0);
    const big = clamp(Gfx.Cam.dist / 45, 1, 2.6), sel = selIds();
    // Feinde
    for (const f of S.foes) {
      const o = fObj.get(f.id) || addFoe(f); o.seen = frame;
      Gfx.place(o.root, f.x, f.z, f.hd, dt, !!o.quad);
      if (o.quad) {
        Models.animateQuad(o, f.anim === 'bite' ? 'graze' : f.anim, dt, 1.25);
        o.body.position.z = f.anim === 'bite' ? Math.sin(o.t * 13) * 0.1 : 0;
      } else {
        const aim = f.anim === 'aim';
        Models.animateHuman(o, aim ? 'idle' : f.anim, dt, null, 1.15);
        if (f.anim === 'gather') { hideWeapons(o); o.props.axe.visible = false; } else showWeapon(o, f.kind === 'soeldner' ? (f.gun ? 'gewehr' : 'saebel') : 'knueppel', aim);
      }
      bar(f.x, o.root.position.y + (o.quad ? 1.5 : 2.6) * big ** 0.5, f.z, f.hp / f.max, COL.foe, big);
    }
    for (const [id, o] of fObj) {
      if (o.dying >= 0) {
        o.dying += dt; o.root.rotation.z = Math.min(1, o.dying / 0.35) * 1.5;
        if (o.dying > 5) o.root.position.y -= dt * 0.35;
        if (o.dying > 8) { Gfx.scene.remove(o.root); fObj.delete(id); }
      } else if (o.seen !== frame) { Gfx.scene.remove(o.root); fObj.delete(id); }
    }
    // Bewohner: Waffen, Turmwächter, Verwundete, Auswahlringe
    for (const a of S.agents) {
      const h = Gfx.agentObj(a.id); if (!h) continue;
      const d = a.duty, wehr = !!d && d.k === 'wehr', down = !!d && d.k === 'down';
      if (wehr) {
        h.kOn = true;
        if (h.root.visible) showWeapon(h, d.arm, a.anim === 'aim');
        const on = sel.includes(a.id);
        ring(a.x, a.z, (on ? 1.0 : 0.8) * (0.75 + big * 0.35), on ? ringMats.sel : ringMats.wehr);
        if (on && d.mode === 'move') ring(d.x, d.z, 0.7, ringMats.move);
        if (on && d.mode === 'attack') { const f = S.foes.find(q => q.id === d.foe); if (f) ring(f.x, f.z, 1.3, ringMats.foe); }
      } else if (a.onTower) {
        h.kOn = true; h.root.position.y = towerY(a);
        showWeapon(h, S.res.munition >= 1 ? 'gewehr' : null, a.anim === 'aim');
      } else if (h.kOn) { h.kOn = false; hideWeapons(h); }
      if (down) { h.kDown = true; h.root.rotation.z = lerp(h.root.rotation.z, 1.45, Math.min(1, dt * 6)); h.root.position.y += 0.12; }
      else if (h.kDown) { h.root.rotation.z = lerp(h.root.rotation.z, 0, Math.min(1, dt * 6)); if (Math.abs(h.root.rotation.z) < 0.02) { h.root.rotation.z = 0; h.kDown = false; } }
      if (a.hp !== undefined && h.root.visible) bar(a.x, h.root.position.y + (down ? 1.2 : 2.6) * big ** 0.5, a.z, a.hp, COL.own, big);
    }
    for (const c of S.cows) if (c.hp !== undefined && c.state !== 'inStall') bar(c.x, Terrain.h(c.x, c.z) + 2.3 * big ** 0.5, c.z, c.hp, COL.cow, big);
    for (let i = barN; i < bars.length; i++) bars[i].bg.visible = bars[i].fg.visible = false;
    for (let i = ringN; i < rings.length; i++) rings[i].visible = false;
    // Zielmarken, Leuchtspur, Mündungsfeuer
    for (const p of pulses) {
      if (p.t <= 0) continue;
      p.t -= dt; const f = p.foe && S.foes.find(q => q.id === p.foe); if (f) { p.x = f.x; p.z = f.z; }
      const u = clamp(p.t / 1.1, 0, 1);
      p.m.visible = p.t > 0; p.m.position.set(p.x, Terrain.h(p.x, p.z) + 0.35, p.z); p.m.scale.setScalar(0.6 + u * 2.2); p.m.material.opacity = 0.95 * (1 - u * 0.6);
    }
    for (const t of tracers) if (t.t > 0) { t.t -= dt; t.l.visible = t.t > 0; t.l.material.opacity = clamp(t.t / 0.09, 0, 1); }
    for (const fl of flashes) if (fl.t > 0) { fl.t -= dt; fl.s.visible = fl.t > 0; fl.s.material.opacity = clamp(fl.t / 0.09, 0, 1); }
    // Wölfe heulen ab und zu
    if (S.foes.length) { howlT -= dt; if (howlT <= 0) { howlT = 10 + Math.random() * 12; const w = S.foes.find(f => f.kind === 'wolf' && f.state !== 'flee'); if (w) Sound.playAt('howl', w.x, w.z, 320); } }
    uiT -= dt; if (uiT <= 0) { uiT = 0.25; updateDom(S, sel); }
  });
  Gfx.hooks.pick.push((ray, test, sphereT, big) => {
    for (const f of Sim.S.foes || []) test(sphereT(ray, f.x, Terrain.h(f.x, f.z) + (f.kind === 'wolf' ? 0.7 : 1.1), f.z, 1.15 * big) - 3, 'foe', f);
  });

  // ------------------------------- Ereignisse ------------------------------
  const heightOf = e => e.kind === 'wolf' ? 0.7 : e.milk !== undefined ? 1.0 : 1.4;
  Bus.on('kampf:shot', (from, to, hit) => {
    if (!ready) return;
    const stones = from.duty && from.duty.k === 'turm' && Sim.S.res.munition < 1 && !from.kind;
    const y0 = (from.onTower ? towerY(from) : Terrain.h(from.x, from.z)) + 1.7, ty = Terrain.h(to.x, to.z) + heightOf(to);
    let dx = to.x - from.x, dy = ty - y0, dz = to.z - from.z; const d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d;
    const mx = from.x + dx * 1.1, my = y0 + dy * 1.1, mz = from.z + dz * 1.1;
    const ex = hit ? to.x : to.x + dx * 6 + (Math.random() - 0.5) * 3, ey = hit ? ty : ty + dy * 6 + Math.random(), ez = hit ? to.z : to.z + dz * 6 + (Math.random() - 0.5) * 3;
    if (stones) { Gfx.emit(mx, my, mz, { life: Math.min(1.2, d / 22), vx: dx * 22, vy: dy * 22 + 3, vz: dz * 22, s0: 0.22, s1: 0.2, a: 1, r: 0.5, g: 0.5, b: 0.5, grav: 1 }); Sound.playAt('hit', to.x, to.z, 140); }
    else {
      let t = tracers[0]; for (const q of tracers) if (q.t <= 0) { t = q; break; }
      const p = t.l.geometry.attributes.position; p.setXYZ(0, mx, my, mz); p.setXYZ(1, ex, ey, ez); p.needsUpdate = true; t.t = 0.09; t.l.visible = true;
      let fl = flashes[0]; for (const q of flashes) if (q.t <= 0) { fl = q; break; }
      fl.t = 0.09; fl.s.visible = true; fl.s.position.set(mx, my, mz); fl.s.scale.setScalar(1.3);
      for (let i = 0; i < 4; i++) Gfx.emit(mx + dx * i * 0.25, my + dy * i * 0.25, mz + dz * i * 0.25, { life: 1.4 + Math.random(), vx: dx * (1.5 - i * 0.3) + (Math.random() - 0.5) * 0.4, vy: 0.35 + Math.random() * 0.4, vz: dz * (1.5 - i * 0.3) + (Math.random() - 0.5) * 0.4, s0: 0.3, s1: 1.5 + Math.random() * 0.8, a: 0.5, r: 0.86, g: 0.86, b: 0.84, drag: 1.6, wind: 0.6 });
      Sound.playAt('shot', from.x, from.z, 320);
    }
    if (hit) for (let i = 0; i < 4; i++) Gfx.emit(to.x, ty, to.z, { life: 0.4 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 2.4, vy: 1 + Math.random() * 1.6, vz: (Math.random() - 0.5) * 2.4, s0: 0.14, s1: 0.1, a: 0.9, r: 0.55, g: 0.08, b: 0.06, grav: 1 });
  });
  Bus.on('kampf:hit', (from, to) => {
    if (!ready) return;
    if (to.type) { Sound.playAt('chop', to.x, to.z, 130); const d = Sim.doorOf(to); Gfx.dust(d[0], Terrain.h(d[0], d[1]) + 1, d[1], 3, 1.2); return; }
    Sound.playAt(from.kind === 'wolf' && Math.random() < 0.5 ? 'growl' : 'hit', to.x, to.z, 130);
    const y = Terrain.h(to.x, to.z) + heightOf(to);
    for (let i = 0; i < 3; i++) Gfx.emit(to.x, y, to.z, { life: 0.4 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 1.4, vz: (Math.random() - 0.5) * 2, s0: 0.13, s1: 0.1, a: 0.9, r: 0.55, g: 0.08, b: 0.06, grav: 1 });
  });
  Bus.on('foe:dead', f => { const o = fObj.get(f.id); if (o) { o.dying = 0; if (!o.quad) hideWeapons(o); } Gfx.setHover(null); Sound.playAt(f.kind === 'wolf' ? 'yelp' : 'hit', f.x, f.z, 200); });
  Bus.on('foe:gone', () => Gfx.setHover(null));
  Bus.on('foe:hurt', f => { if (f.kind === 'wolf' && Math.random() < 0.35) Sound.playAt('yelp', f.x, f.z, 160); });
  Bus.on('raid:warn', kind => Sound.play(kind === 'wolf' ? 'howl' : 'alarm'));
  Bus.on('raid:start', kind => Sound.play(kind === 'wolf' ? 'howl' : 'alarm'));
  Bus.on('raid:over', () => { if (Sim.S && Sim.S.mode !== 'menu') Sound.play('goal'); });
  Bus.on('cow:dead', c => { if (ready) { Gfx.dust(c.x, Terrain.h(c.x, c.z) + 0.6, c.z, 10, 2); Sound.playAt('moo', c.x, c.z, 220); } });
  Bus.on('cow:panic', c => Sound.playAt('moo', c.x, c.z, 160));
  Bus.on('agent:dead', a => { if (ready) { Gfx.dust(a.x, Terrain.h(a.x, a.z) + 0.6, a.z, 10, 1.5); Sound.play('bell', 0.7, 220); } });
  Bus.on('agent:down', a => Sound.playAt('hit', a.x, a.z, 200));
  Bus.on('kampf:brand', (f, b) => { if (ready) for (let i = 0; i < 6; i++) Gfx.smoke(b.x + (Math.random() - 0.5) * 3, Terrain.h(b.x, b.z) + 2 + Math.random() * 2, b.z + (Math.random() - 0.5) * 3, 1.3); });
  Bus.on('kampf:order', (list, o) => {
    if (!ready) return;
    if (o.move) pulse(o.move[0], o.move[1], null, ringMats.move);
    else if (o.attack !== undefined) { const f = Sim.S.foes.find(q => q.id === o.attack); if (f) pulse(f.x, f.z, f.id, ringMats.foe); }
    Sound.play('open');
  });

  // ------------------------------ Oberfläche -------------------------------
  const active = S => S.mode === 'endless' || S.foes.length > 0 || !!S.kampf.pending || !!S.flags.wehr || kf.wehr().length > 0 || S.buildings.some(b => b.type === 'waffenkammer');
  const hpBar = v => UI.bar(Math.ceil(v * 20) * 5, v < 0.4 ? 'low' : '');
  const wName = a => { const d = a.duty, w = K.weapons; return d.arm === 'gewehr' ? (Sim.S.res.munition >= 1 ? 'Gewehr' : `${w[d.melee].name} (Gewehr ohne Munition)`) : w[d.arm].name; };
  const FOE_SUB = { wolf: 'Hungriger Räuber aus dem Bergwald', dieb: 'Hat es auf Vieh und Vorräte abgesehen', soeldner: 'Marodierender Landsknecht' };
  const FOE_STATE = {
    wolf: { come: 'Schleicht heran', main: 'Auf der Jagd', eat: 'Frisst an seinem Riss', flee: 'Flieht in den Wald' },
    dieb: { come: 'Schleicht den Saumpfad herauf', main: 'Sucht nach Beute', drive: 'Treibt eine Kuh davon', loot: 'Räumt das Almhaus aus', flee: 'Macht sich aus dem Staub' },
    soeldner: { come: 'Zieht den Saumpfad herauf', main: 'Plündert und brandschatzt', loot: 'Plündert das Almhaus', flee: 'Zieht ab' },
  };
  const hintText = () => IS_TOUCH ? 'Tippe auf die Wiese, um die Auswahl dorthin zu schicken – auf einen Feind, um ihn anzugreifen.'
    : 'Rechtsklick auf den Boden: hingehen · Rechtsklick auf einen Feind: angreifen · Umschalt+Ziehen: Auswahlrahmen · G: alle Wehrleute.';
  UI.ext.agent.push((a, S) => {
    let h = '';
    if (a.hp !== undefined) h += `<div class="row"><span>Gesundheit</span>${hpBar(a.hp)}</div>`;
    if (kf.isWehr(a)) h += `<button class="btn wide" data-act="kDismiss">Zurück an die Arbeit</button>`;
    else if (active(S) && kf.eligible(a) && (!a.duty || a.duty.k === 'turm')) h += `<button class="btn gold wide" data-act="kMuster">Aufbieten (${kf.hasArmory() && S.res.gewehr >= 1 ? 'Gewehr' : K.weapons[kf.meleeFor(a)].name})</button>`;
    return h;
  });
  UI.ext.sel.wehr = (sel, S) => {
    const list = sel.ref.ids.map(id => Sim.getA(id)).filter(a => kf.isWehr(a));
    sel.ref.ids = list.map(a => a.id);
    if (!list.length) return null;
    let h;
    if (list.length === 1) { const a = list[0]; h = `<h3>${a.name}</h3><div class="sub">Wehrmann · ${wName(a)}</div><div class="status">${a.status}</div><div class="row"><span>Gesundheit</span>${hpBar(kf.hpOf(a))}</div>`; }
    else h = `<h3>${list.length} Wehrleute</h3><div class="sub">Aufgebot der Alm</div>` + list.slice(0, 9).map(a => `<div class="row sm"><span>${a.name} · ${K.weapons[d2(a)].name}</span>${hpBar(kf.hpOf(a))}</div>`).join('') + (list.length > 9 ? `<div class="row sm"><span>… und ${list.length - 9} weitere</span></div>` : '');
    if (list.some(a => a.duty.arm === 'gewehr')) h += `<div class="row"><span>${UI.ic('munition')} Munition</span><b class="${S.res.munition < 1 ? 'bad' : ''}">${Math.floor(S.res.munition)}</b></div>`;
    return h + `<button class="btn wide" data-act="kHold">Stellung halten${IS_TOUCH ? '' : ' (H)'}</button><button class="btn gold wide" data-act="kDismissSel">Zurück an die Arbeit</button><div class="hint">${hintText()}</div>`;
  };
  const d2 = a => a.duty.arm;
  UI.ext.sel.foe = (sel, S) => {
    const f = sel.ref; if (!S.foes.includes(f)) return null;
    const n = kf.wehr().length;
    return `<h3>${K.foes[f.kind].name}</h3><div class="sub">${FOE_SUB[f.kind]}</div><div class="status bad">${FOE_STATE[f.kind][f.state] || ''}</div><div class="row"><span>Lebenskraft</span>${UI.bar(Math.ceil(f.hp / f.max * 20) * 5, 'low')}</div>` +
      (n ? `<button class="btn gold wide" data-act="kAttack">Alle Wehrleute: angreifen!</button>` : `<div class="hint">Biete Knechte auf (Bewohner anwählen → „Aufbieten“), um dich zu wehren.</div>`);
  };
  UI.ext.info.waffenkammer = (b, S) => {
    const w = kf.wehr(), out = w.filter(a => a.duty.arm === 'gewehr').length, free = S.agents.filter(a => kf.eligible(a) && !a.duty).length;
    return `<div class="row"><span>${UI.ic('gewehr')} Gewehre im Lager</span><b>${Math.floor(S.res.gewehr)}</b></div><div class="row sm"><span>ausgegeben</span><b>${out}</b></div>
      <div class="row"><span>${UI.ic('munition')} Munition</span><b class="${S.res.munition < 1 ? 'bad' : ''}">${Math.floor(S.res.munition)}</b></div>
      <div class="row"><span>Wehrleute</span><b>${w.length}</b></div>
      <button class="btn gold wide" data-act="kMusterAll" ${free ? '' : 'disabled'}>Alle aufbieten (${free})</button>
      <button class="btn wide" data-act="kDismissAll" ${w.length ? '' : 'disabled'}>Alle entlassen</button>
      <button class="btn wide" data-act="kSelAll" ${w.length ? '' : 'disabled'}>Alle Wehrleute auswählen</button>
      <div class="hint">Gewehre und Munition gibt es beim Händler. Wer kein Gewehr bekommt, kämpft mit Axt, Mistgabel oder Knüppel. Ohne Munition geht es in den Nahkampf.</div>`;
  };
  UI.ext.info.wachturm = (b, S) => {
    const a = b.worker && Sim.getA(b.worker), up = a && a.onTower;
    return `<div class="row"><span>${UI.ic('munition')} Munition</span><b class="${S.res.munition < 1 ? 'bad' : ''}">${Math.floor(S.res.munition)}</b></div>
      <div class="row"><span>Reichweite</span><b>${S.res.munition >= 1 ? K.weapons.turm.range : K.weapons.steine.range} m</b></div>
      <div class="hint">${up ? `Besetzt: Überfälle werden ${K.towerWarn} Sekunden früher gemeldet.` : 'Erst wenn der Wächter oben steht, warnt der Turm früher.'}${S.res.munition < 1 ? ' Ohne Munition wirft der Wächter nur Steine.' : ''}</div>`;
  };
  UI.ext.act.kMuster = sel => { const a = sel.ref; if (kf.muster(a.id)) { Sound.play('place'); UI.select(wehrSel([a.id])); } };
  UI.ext.act.kDismiss = sel => { kf.dismiss(sel.ref.id); };
  UI.ext.act.kDismissSel = sel => { for (const id of sel.ref.ids.slice()) kf.dismiss(id); UI.select(null); };
  UI.ext.act.kHold = sel => { kf.order(sel.ref.ids, { hold: true }); };
  UI.ext.act.kMusterAll = () => { const n = kf.muster('all'); UI.toast(n ? `${n} Mann aufgeboten – die Arbeit ruht, bis du sie wieder entlässt.` : 'Es ist niemand mehr frei.'); if (n) Sound.play('alarm', 0.6); };
  UI.ext.act.kDismissAll = () => { const n = kf.dismiss('all'); if (n) UI.toast(`${n} Wehrleute gehen zurück an die Arbeit.`); };
  UI.ext.act.kSelAll = () => selectAll();
  UI.ext.act.kAttack = sel => { kf.order(kf.wehr().map(a => a.id), { attack: sel.ref.id }); };

  // Statuszeile und Knopf „Alle Wehrleute“ (unten links), Auswahlrahmen
  function initDom() {
    const host = document.getElementById('hud'); if (!host || hud) return;
    const st = document.createElement('style');
    st.textContent = `#kampf-hud{position:absolute;left:8px;bottom:128px;display:flex;flex-direction:column;gap:6px;align-items:flex-start;max-width:min(380px,62vw)}
      #kampf-status{padding:6px 12px;font-size:14px;line-height:1.3}#kampf-status.alarm{color:#ffd9c9;border-color:#7a2a1c}
      #kampf-box{position:fixed;border:2px solid #a6f08a;background:rgba(150,230,120,.15);pointer-events:none;z-index:6;display:none;border-radius:3px}
      @media (max-height:520px){#kampf-hud{bottom:118px}#kampf-status{font-size:12.5px;padding:4px 9px}}`;
    document.head.appendChild(st);
    hud = document.createElement('div'); hud.id = 'kampf-hud'; hud.className = 'hidden';
    hud.innerHTML = `<div id="kampf-status" class="wood hidden"></div><button class="btn hidden" id="kampf-all"></button>`;
    host.appendChild(hud);
    statusEl = hud.querySelector('#kampf-status'); allBtn = hud.querySelector('#kampf-all');
    allBtn.addEventListener('click', selectAll);
    boxEl = document.createElement('div'); boxEl.id = 'kampf-box'; document.body.appendChild(boxEl);
  }
  function updateDom(S, sel) {
    if (!hud) return;
    const n = kf.wehr().length, p = S.kampf.pending, cnt = {};
    for (const f of S.foes) cnt[f.kind] = (cnt[f.kind] || 0) + 1;
    const NAMES_PL = { wolf: ['Wolf', 'Wölfe'], dieb: ['Viehdieb', 'Viehdiebe'], soeldner: ['Söldner', 'Söldner'] };
    let txt = Object.keys(cnt).map(k => `${cnt[k]} ${NAMES_PL[k][cnt[k] === 1 ? 0 : 1]}`).join(', ');
    if (txt) txt = `⚠ ${txt} auf der Alm!`;
    else if (p) txt = `⚠ ${NAMES_PL[p.kind][1]} im Anmarsch …`;
    const alarm = !!txt;
    if (sel.length) txt += `${txt ? '<br>' : ''}${sel.length} ${sel.length === 1 ? 'Wehrmann' : 'Wehrleute'} ausgewählt – ${IS_TOUCH ? 'Ziel antippen' : 'Rechtsklick: Ziel'}`;
    else if (alarm && !n) txt += '<br>Bewohner anwählen → „Aufbieten“';
    const btn = n && S.mode !== 'menu' ? `⚔ Alle Wehrleute (${n})${IS_TOUCH ? '' : ' · G'}` : '';
    if (S.mode === 'menu') txt = '';
    if (txt !== lastStatus) { lastStatus = txt; statusEl.innerHTML = txt; statusEl.classList.toggle('hidden', !txt); }
    statusEl.classList.toggle('alarm', alarm);
    if (btn !== lastBtn) { lastBtn = btn; allBtn.textContent = btn; allBtn.classList.toggle('hidden', !btn); }
    hud.classList.toggle('hidden', !txt && !btn);
  }

  // -------------------------------- Eingabe --------------------------------
  function orderAt(sx, sy, hit) {
    const ids = selIds(); if (!ids.length) return false;
    if (hit && hit.kind === 'foe') { kf.order(ids, { attack: hit.ref.id }); return true; }
    const g = Gfx.groundAt(sx, sy); if (!g) return false;
    kf.order(ids, { move: [g.x, g.z] }); return true;
  }
  function hookInput() {
    if (hooked) return;
    let G; try { G = Game; } catch (e) { return; }   // Game entsteht erst nach dieser Datei
    if (!G || !G.hooks) return;
    hooked = true;
    G.hooks.click.push((sx, sy, hit, touch) => {
      const cur = selIds();
      if (hit && hit.kind === 'agent' && kf.isWehr(hit.ref)) {
        const id = hit.ref.id; Sound.play('click');
        if (shiftDown && cur.length) { const ids = cur.includes(id) ? cur.filter(q => q !== id) : cur.concat(id); UI.select(ids.length ? wehrSel(ids) : null); }
        else UI.select(wehrSel([id]));
        return true;
      }
      // Touch: erst Wehrmann antippen, dann das Ziel
      if (touch && cur.length && (!hit || hit.kind === 'foe')) return orderAt(sx, sy, hit);
      return false;
    });
    G.hooks.rclick.push((sx, sy) => selIds().length ? (orderAt(sx, sy, Gfx.pick(sx, sy)), true) : false);
    // Auswahlrahmen: Umschalt + Ziehen oder Ziehen, das auf einem Wehrmann beginnt
    G.hooks.drag.push(e => {
      if (e.pointerType === 'touch' || e.button !== 0 || !boxEl) return null;
      let start = e.shiftKey;
      if (!start) { const h = Gfx.pick(e.clientX, e.clientY); start = !!h && h.kind === 'agent' && kf.isWehr(h.ref); }
      if (!start) return null;
      const x0 = e.clientX, y0 = e.clientY, add = e.shiftKey ? selIds().slice() : [];
      return {
        move(x, y) { const s = boxEl.style; s.display = 'block'; s.left = Math.min(x0, x) + 'px'; s.top = Math.min(y0, y) + 'px'; s.width = Math.abs(x - x0) + 'px'; s.height = Math.abs(y - y0) + 'px'; },
        end(x, y) {
          boxEl.style.display = 'none';
          const xa = Math.min(x0, x), xb = Math.max(x0, x), ya = Math.min(y0, y), yb = Math.max(y0, y), ids = add;
          for (const a of kf.wehr()) { const p = Gfx.toScreen(a.x, Terrain.h(a.x, a.z) + 1, a.z); if (p.ok && p.x >= xa && p.x <= xb && p.y >= ya && p.y <= yb && !ids.includes(a.id)) ids.push(a.id); }
          if (ids.length) { Sound.play('click'); UI.select(wehrSel(ids)); } else if (selIds().length) UI.select(null);
        },
        cancel() { boxEl.style.display = 'none'; },
      };
    });
    window.addEventListener('keydown', e => {
      if (e.key === 'Shift') shiftDown = true;
      if (e.target.tagName === 'INPUT' || G.state !== 'game' || UI.modal || UI.dialogOpen() || G.placing || e.ctrlKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      if (k === 'g' && kf.wehr().length) selectAll();
      else if (k === 'h' && selIds().length) { kf.order(selIds(), { hold: true }); Sound.play('click'); }
    });
    window.addEventListener('keyup', e => { if (e.key === 'Shift') shiftDown = false; });
    window.addEventListener('blur', () => { shiftDown = false; });
  }

  return { wolf, selectAll, wehrSel, selIds };
})();
