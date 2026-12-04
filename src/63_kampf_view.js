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
//   Tasten:   G = alle Wehrleute auswählen, H = Stellung halten, L = Sturm läuten / Entwarnung, Esc = Auswahl aufheben.
//   Touch:    Wehrmann antippen, dann Ziel (Boden oder Feind) antippen. Knopf „Alle Wehrleute“ unten links.
//   Alarm:    Knopf #kampf-alarm („Sturm läuten“ / „Entwarnung“) weckt und bietet alle Wehrfähigen auf – auch nachts, auch ohne Waffenkammer;
//             bei Gefahr blinkt er. #kampf-roster öffnet die Wehr-Übersicht (jeden einzeln aufbieten, auch Schlafende). Beides steht auch
//             im Infofenster von Kapelle, Wachturm und Waffenkammer.
//   Streife:  Wehrleute auswählen, dann P oder „Streife festlegen“: Wegpunkte anklicken/antippen, Rechtsklick, Doppelklick oder „Fertig“ schließt ab,
//             Esc bricht ab. Vorgefertigte Wege per Knopf (Um die Alm, Am Waldrand, Zur Weide, An der Palisade). Schichtplan, Späher, Ablösung im
//             Auswahlfenster und in der Wehr-Übersicht. Der Weg ist sichtbar, solange die Streife ausgewählt ist (Einstellung „Streifen zeigen“: immer).
//   Palisade: Wandstück wählen und mit gedrückter linker Maustaste eine Linie ziehen (Klick = ein Stück); auf Touch Stück für Stück.
//
// Feindarten: Aussehen und Texte kommen aus BALANCE.kampf.foes[kind] (model, look, weapon, plural, sub, states); eigene Modelle meldet ein
// Modul mit KampfView.models.name = seed => ({ root, body, legs, head, tail, t, quad: true }) an. Unbekannte Arten erscheinen als Gestalt im Diebsgewand.
//
// Die Knöpfe „Aufbieten“ erscheinen im Bewohnerfenster, sobald es ernst wird: im Endlosspiel, bei Gefahr,
// wenn eine Waffenkammer steht oder eine Mission S.flags.wehr = true setzt.
// ---------------------------------------------------------------------------
const KampfView = (() => {
  const K = BALANCE.kampf, kf = Sim.kampf, PLAT = 5.18;
  let ready = false, hooked = false, frame = 0, uiT = 0, howlT = 8, shiftDown = false;
  let hud = null, statusEl = null, allBtn = null, boxEl = null, lastStatus = '', lastBtn = '';
  let alarmBtn = null, rosterBtn = null, lineEl = null, lastAlarm = '';
  let patrolBar = null, pMode = null, showAll = false, lastTap = 0;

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
  const MODELS = { wolf };   // eigene Modelle je Feindart (BALANCE.kampf.foes[kind].model)
  const fdef = kind => kf.defOf(kind);
  function addFoe(f) {
    const def = fdef(f.kind), mk = def.model && MODELS[def.model];
    const o = mk ? mk(f.id) : Models.human(Models.LOOKS[def.look] ? def.look : Models.LOOKS[f.kind] ? f.kind : 'dieb', f.id);
    o.kind = f.kind; o.dying = -1; o.seen = frame;
    o.root.position.set(f.x, Terrain.h(f.x, f.z), f.z); o.root.rotation.y = f.hd;
    Gfx.scene.add(o.root); fObj.set(f.id, o); return o;
  }
  function towerY(a) { const bo = a.duty && Gfx.buildingObj(a.duty.b); return bo ? bo.y0 + (Sim.prop(bo.b, 'plat') || PLAT) : Terrain.h(a.x, a.z); }   // plat: Höhe der Plattform einer Ausbaustufe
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
    for (const o of fObj.values()) Gfx.drop(o.root); fObj.clear();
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
        if (f.anim === 'gather') { hideWeapons(o); o.props.axe.visible = false; } else showWeapon(o, f.gun ? 'gewehr' : fdef(f.kind).weapon || 'knueppel', aim);
      }
      bar(f.x, o.root.position.y + (o.quad ? 1.5 : 2.6) * big ** 0.5, f.z, f.hp / f.max, COL.foe, big);
    }
    for (const [id, o] of fObj) {
      if (o.dying >= 0) {
        o.dying += dt; o.root.rotation.z = Math.min(1, o.dying / 0.35) * 1.5;
        if (o.dying > 5) o.root.position.y -= dt * 0.35;
        if (o.dying > 8) { Gfx.drop(o.root); fObj.delete(id); }
      } else if (o.seen !== frame) { Gfx.drop(o.root); fObj.delete(id); }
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
    if (S.foes.length) { howlT -= dt; if (howlT <= 0) { howlT = 10 + Math.random() * 12; const w = S.foes.find(f => fdef(f.kind).model === 'wolf' && f.state !== 'flee'); if (w) Sound.playAt('howl', w.x, w.z, 320); } }
    uiT -= dt; if (uiT <= 0) { uiT = 0.25; updateDom(S, sel); }
  });
  Gfx.hooks.pick.push((ray, test, sphereT, big) => {
    for (const f of Sim.S.foes || []) test(sphereT(ray, f.x, Terrain.h(f.x, f.z) + (fdef(f.kind).beast ? 0.7 : 1.1), f.z, 1.15 * big) - 3, 'foe', f);
  });

  // ------------------------------- Ereignisse ------------------------------
  const beast = e => !!e.kind && !!fdef(e.kind).beast;
  const heightOf = e => beast(e) ? 0.7 : e.milk !== undefined ? 1.0 : 1.4;
  Bus.on('kampf:shot', (from, to, hit) => {
    if (!ready) return;
    const stones = from.duty && from.duty.k === 'turm' && Sim.S.res.munition < 1 && !from.kind;
    const y0 = (from.onTower ? towerY(from) : Terrain.h(from.x, from.z)) + 1.7, ty = to.eagle ? to.y : Terrain.h(to.x, to.z) + heightOf(to);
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
    Sound.playAt(beast(from) && Math.random() < 0.5 ? 'growl' : 'hit', to.x, to.z, 130);
    const y = Terrain.h(to.x, to.z) + heightOf(to);
    for (let i = 0; i < 3; i++) Gfx.emit(to.x, y, to.z, { life: 0.4 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 1.4, vz: (Math.random() - 0.5) * 2, s0: 0.13, s1: 0.1, a: 0.9, r: 0.55, g: 0.08, b: 0.06, grav: 1 });
  });
  Bus.on('foe:dead', f => { const o = fObj.get(f.id); if (o) { o.dying = 0; if (!o.quad) hideWeapons(o); } Gfx.setHover(null); Sound.playAt(beast(f) ? 'yelp' : 'hit', f.x, f.z, 200); });
  Bus.on('foe:gone', () => Gfx.setHover(null));
  Bus.on('foe:hurt', f => { if (beast(f) && Math.random() < 0.35) Sound.playAt('yelp', f.x, f.z, 160); });
  Bus.on('raid:warn', kind => Sound.play(fdef(kind).model === 'wolf' ? 'howl' : 'alarm'));
  Bus.on('raid:start', kind => Sound.play(fdef(kind).model === 'wolf' ? 'howl' : 'alarm'));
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
  const hintText = () => IS_TOUCH ? 'Tippe auf die Wiese, um die Auswahl dorthin zu schicken – auf einen Feind, um ihn anzugreifen.'
    : 'Rechtsklick auf den Boden: hingehen · Rechtsklick auf einen Feind: angreifen · Umschalt+Ziehen: Auswahlrahmen · G: alle Wehrleute.';
  UI.ext.agent.push((a, S) => {
    let h = '';
    if (a.hp !== undefined) h += `<div class="row"><span>Gesundheit</span>${hpBar(a.hp)}</div>`;
    if (kf.isWehr(a)) h += `<button class="btn wide" data-act="kDismiss">Zurück an die Arbeit</button>`;
    else if (active(S) && kf.eligible(a) && (!a.duty || a.duty.k === 'turm' || kf.isHiding(a))) h += `<button class="btn gold wide" data-act="kMuster">Aufbieten (${kf.hasArmory() && S.res.gewehr >= 1 ? 'Gewehr' : K.weapons[kf.meleeFor(a)].name})</button>`;
    return h;
  });
  UI.ext.sel.wehr = (sel, S) => {
    const list = sel.ref.ids.map(id => Sim.getA(id)).filter(a => kf.isWehr(a));
    sel.ref.ids = list.map(a => a.id);
    if (!list.length) return null;
    let h;
    if (list.length === 1) { const a = list[0]; h = `<h3>${esc(a.name)}</h3><div class="sub">Wehrmann · ${wName(a)}</div><div class="status">${esc(a.status)}</div><div class="row"><span>Gesundheit</span>${hpBar(kf.hpOf(a))}</div>`; }
    else h = `<h3>${list.length} Wehrleute</h3><div class="sub">Aufgebot der Alm</div>` + list.slice(0, 9).map(a => `<div class="row sm"><span>${esc(a.name)} · ${K.weapons[d2(a)].name}</span>${hpBar(kf.hpOf(a))}</div>`).join('') + (list.length > 9 ? `<div class="row sm"><span>… und ${list.length - 9} weitere</span></div>` : '');
    if (list.some(a => a.duty.arm === 'gewehr')) h += `<div class="row"><span>${UI.ic('munition')} Munition</span><b class="${S.res.munition < 1 ? 'bad' : ''}">${Math.floor(S.res.munition)}</b></div>`;
    return h + patrolBlock(list, S) + `<button class="btn wide" data-act="kHold">Stellung halten${IS_TOUCH ? '' : ' (H)'}</button><button class="btn gold wide" data-act="kDismissSel">Zurück an die Arbeit</button><div class="hint">${hintText()}</div>`;
  };
  const d2 = a => a.duty.arm;
  UI.ext.sel.foe = (sel, S) => {
    const f = sel.ref; if (!S.foes.includes(f)) return null;
    const n = kf.wehr().length;
    const def = fdef(f.kind);
    return `<h3>${def.name}</h3><div class="sub">${def.sub || ''}</div><div class="status bad">${(def.states && def.states[f.state]) || ''}</div><div class="row"><span>Lebenskraft</span>${UI.bar(Math.ceil(f.hp / f.max * 20) * 5, 'low')}</div>` +
      (n ? `<button class="btn gold wide" data-act="kAttack">Alle Wehrleute: angreifen!</button>` : `<div class="hint">Biete Knechte auf (Bewohner anwählen → „Aufbieten“), um dich zu wehren.</div>`);
  };
  // Der Adler (Hof-Modul) ist anklickbar: Schützen holen ihn herunter
  UI.ext.sel.eagle = (sel, S) => {
    if (!S.eagle || S.eagle !== sel.ref || S.eagle.st === 'leave') return null;
    const guns = kf.wehr().filter(a => a.duty.arm === 'gewehr').length;
    return `<h3>Adler</h3><div class="sub">Hühnerdieb aus den Felswänden</div><div class="status bad">${S.eagle.st === 'dive' ? 'Stößt auf die Hühner herab' : 'Kreist über dem Hühnerhof'}</div>` +
      (guns && S.res.munition >= 1 ? `<button class="btn gold wide" data-act="kEagle">Alle Schützen: auf den Adler!</button>` : '') +
      `<div class="hint">Wer ein Gewehr führt – aufgebotene Schützen mit Munition, der Turmwächter, der Jäger –, schießt von selbst auf ihn, wenn er in Reichweite kreist. Schwer zu treffen; im Sturzflug stehen die Chancen besser. Schon der Knall verscheucht ihn.</div>`;
  };
  UI.ext.act.kEagle = () => { kf.order(kf.wehr().map(a => a.id), { eagle: true }); };
  UI.ext.info.waffenkammer = (b, S) => {
    const w = kf.wehr(), out = w.filter(a => a.duty.arm === 'gewehr').length, free = S.agents.filter(a => kf.eligible(a) && !a.duty).length;
    return `<div class="row"><span>${UI.ic('gewehr')} Gewehre im Lager</span><b>${Math.floor(S.res.gewehr)}</b></div><div class="row sm"><span>ausgegeben</span><b>${out}</b></div>
      <div class="row"><span>${UI.ic('munition')} Munition</span><b class="${S.res.munition < 1 ? 'bad' : ''}">${Math.floor(S.res.munition)}</b></div>
      <div class="row"><span>Wehrleute</span><b>${w.length}</b></div>
      <button class="btn gold wide" data-act="kMusterAll" ${free ? '' : 'disabled'}>Alle aufbieten (${free})</button>
      <button class="btn wide" data-act="kDismissAll" ${w.length ? '' : 'disabled'}>Alle entlassen</button>
      <button class="btn wide" data-act="kSelAll" ${w.length ? '' : 'disabled'}>Alle Wehrleute auswählen</button>
      ${rosterHTML(S, false)}
      <div class="hint">Gewehre und Munition gibt es beim Händler. Wer kein Gewehr bekommt, kämpft mit Axt, Mistgabel oder Knüppel. Ohne Munition geht es in den Nahkampf.</div>`;
  };
  UI.ext.info.wachturm = (b, S) => {
    const a = b.worker && Sim.getA(b.worker), up = a && a.onTower;
    return `<div class="row"><span>${UI.ic('munition')} Munition</span><b class="${S.res.munition < 1 ? 'bad' : ''}">${Math.floor(S.res.munition)}</b></div>
      <div class="row"><span>Reichweite</span><b>${Math.round((S.res.munition >= 1 ? K.weapons.turm.range : K.weapons.steine.range) * (Sim.prop(b, 'reach') || 1))} m</b></div>
      <div class="hint">${up ? `Besetzt: Überfälle werden ${Sim.prop(b, 'warn') || K.towerWarn} Sekunden früher gemeldet.${Sim.prop(b, 'signal') ? ' Nachts brennt das Signalfeuer – Wölfe meiden seinen Lichtkreis.' : ''}` : 'Erst wenn der Wächter oben steht, warnt der Turm früher.'}${S.res.munition < 1 ? ' Ohne Munition wirft der Wächter nur Steine.' : ''}</div>
      <div class="row sm"><span>Bei Gefahr selbst Sturm läuten</span><div class="seg"><button class="${b.sturm ? '' : 'on'}" data-act="kSturmOff">Aus</button><button class="${b.sturm ? 'on' : ''}" data-act="kSturmOn">An</button></div></div>
      <div class="hint">${b.sturm ? 'Der Wächter weckt bei Gefahr alle Wehrfähigen und gibt danach Entwarnung.' : 'Der Wächter meldet die Gefahr nur – ob Sturm geläutet wird, entscheidest du.'}</div>${alarmBlock(S)}`;
  };
  // Palisade: Ring ohne Tor (niemand geht durch die Wand) – Hinweis und „Hier ein Tor einsetzen“ (baut das angewählte Wandstück zum Tor um)
  const torCost = () => Object.keys(BUILDINGS.tor.cost || {}).map(k => `${UI.ic(k)} ${BUILDINGS.tor.cost[k]}`).join(' ');
  const lockNote = S => (S.kampf && S.kampf.locked ? '<div class="status bad">Der Ring hat kein Tor – niemand kommt hinein oder hinaus.</div>' : '');
  UI.ext.info.palisade = (b, S) => {
    const why = kf.gateBlock(b.id);
    return lockNote(S) + `<button class="btn ${S.kampf && S.kampf.locked ? 'gold ' : ''}wide" data-act="kTor" ${why ? 'disabled' : ''}>Hier ein Tor einsetzen (${torCost()})</button>` +
      `<div class="hint">${why && why !== 'Das ist kein Wandstück.' ? esc(why) + ' ' : ''}Durch ein Tor gehen deine Leute, das Vieh, der Händler und die Gäste – Feinde müssen es erst einschlagen. Ohne Tor geht niemand durch die Wand.</div>`;
  };
  UI.ext.info.tor = (b, S) => lockNote(S);
  UI.ext.act.kTor = sel => {
    const why = kf.gateBlock(sel.ref.id), g = why ? null : kf.toGate(sel.ref.id);
    if (!g) { Sound.play('error'); UI.toast(why || 'Hier lässt sich kein Tor einsetzen.'); return; }
    Sound.play('place'); UI.toast('Das Wandstück wird zum Tor umgebaut – der Durchgang ist sofort offen.', 'good'); UI.select({ kind: 'building', ref: g });
  };
  UI.ext.act.kMuster = sel => { const a = sel.ref; if (kf.muster(a.id)) { Sound.play('place'); UI.select(wehrSel([a.id])); } };
  UI.ext.act.kDismiss = sel => { kf.dismiss(sel.ref.id); };
  UI.ext.act.kDismissSel = sel => { for (const id of sel.ref.ids.slice()) kf.dismiss(id); UI.select(null); };
  UI.ext.act.kHold = sel => { kf.order(sel.ref.ids, { hold: true }); };
  UI.ext.act.kMusterAll = () => { const n = kf.muster('all'); UI.toast(n ? `${n} Mann aufgeboten – die Arbeit ruht, bis du sie wieder entlässt.` : 'Es ist niemand mehr frei.'); if (n) Sound.play('alarm', 0.6); };
  UI.ext.act.kDismissAll = () => { const n = kf.dismiss('all'); if (n) UI.toast(`${n} Wehrleute gehen zurück an die Arbeit.`); };
  UI.ext.act.kSelAll = () => selectAll();
  UI.ext.act.kAttack = sel => { kf.order(kf.wehr().map(a => a.id), { attack: sel.ref.id }); };

  // ------------------------- Sturmläuten und Wehr-Übersicht -------------------
  function toggleAlarm() {
    const S = Sim.S; if (!S || S.mode === 'menu') return;
    if (kf.alarmed()) { const n = kf.allClear(); UI.toast(n ? `Entwarnung: ${n} ${n === 1 ? 'Wehrmann geht' : 'Wehrleute gehen'} zurück ${Sim.isNight() ? 'ins Bett' : 'an die Arbeit'}.` : 'Entwarnung.', 'good'); }
    else { const n = kf.alarm(); UI.toast(n ? `Sturmgeläut! ${n} ${n === 1 ? 'Wehrfähiger greift' : 'Wehrfähige greifen'} zu den Waffen – die Arbeit ruht bis zur Entwarnung.` : 'Es ist niemand da, der zu den Waffen greifen könnte.', n ? 'warn' : undefined); }
    uiT = 0; UI.refresh();
  }
  Bus.on('kampf:alarm', on => { if (!ready || !Sim.S || Sim.S.mode === 'menu') return; if (on) { Sound.play('alarm'); Sound.play('bell', 0.9, 520); } else Sound.play('bell', 0.6, 330); });
  Bus.on('kampf:towerAlarm', () => { if (ready && Sim.S && Sim.S.mode !== 'menu') { Sound.play('alarm', 0.8); uiT = 0; } });
  const ROS = { wehr: 'aufgeboten', turm: 'auf dem Turm', verwundet: 'verwundet', krank: 'krank', versteckt: 'versteckt sich', schlaeft: 'schläft', arbeitet: 'arbeitet', beschaeftigt: 'beschäftigt', frei: 'ohne Arbeit' };
  // Liste aller Wehrfähigen mit Zustand und Knopf je Person (full = als Dialog mit Alarmknopf)
  function rosterHTML(S, full) {
    const list = kf.roster(), on = kf.alarmed(), pats = full ? kf.patrol.list() : [];
    for (const r of list) { const a = Sim.getA(r.id); r.pat = kf.patrol.of(r.id); if (kf.patrol.resting(a)) { r.state = 'wehr'; r.rest = true; r.weapon = (a.duty.back || {}).arm || r.weapon; } }
    const patSel = r => !pats.length || !(r.state === 'wehr' || r.can) ? '' : `<select data-kpat="${r.id}" title="Streife zuteilen"><option value="0">– keine Streife –</option>${pats.map(p => `<option value="${p.id}" ${r.pat === p ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
    const rows = list.map(r => `<div class="kampf-ros"><span><b>${esc(r.name)}</b> <small>${r.rest ? 'dienstfrei' : ROS[r.state] || r.state}${r.pat ? ' · ' + esc(r.pat.name) : ''}${r.state === 'wehr' || r.can ? ' · ' + ((K.weapons[r.weapon] || {}).name || '') : ''}</small></span>${patSel(r)}${r.state === 'wehr' ? `<button class="btn" data-kwho="${r.id}">Entlassen</button>` : `<button class="btn gold" data-kwho="${r.id}" ${r.can ? '' : 'disabled'}>Aufbieten</button>`}</div>`).join('');
    if (!full) return `<h4>Wehrfähige</h4>${rows || '<div class="hint">Niemand da.</div>'}`;
    return `<button class="close">✕</button><h2>Wehr-Übersicht</h2>${patrolsHTML(pats)}${rows || '<div class="hint">Es ist niemand auf der Alm, der zu den Waffen greifen könnte.</div>'}
      <button class="btn ${on ? '' : 'gold'} wide" data-k="alarm">🔔 ${on ? 'Entwarnung – alle entlassen' : 'Sturm läuten – alle wecken und aufbieten'}</button><button class="btn wide" data-k="close">Schließen</button>
      <div class="hint">Auch wer schläft, lässt sich hier aufbieten. Nach der Entwarnung gehen nachts alle wieder ins Bett.</div>`;
  }
  function openRoster() {
    if (!Sim.S) return;
    Sound.play('click'); UI.openModal('kampf', rosterHTML(Sim.S, true));
    const box = document.getElementById('modal-box');
    box.onclick = e => {
      const b = e.target.closest('[data-k],.close'); if (!b) return;
      if (b.dataset && b.dataset.k === 'alarm') { toggleAlarm(); box.innerHTML = rosterHTML(Sim.S, true); }
      else if (b.dataset && b.dataset.k && b.dataset.k.startsWith('p:')) { const [, id, what, val] = b.dataset.k.split(':'); patrolAct(+id, what, val); box.innerHTML = rosterHTML(Sim.S, true); }
      else UI.closeModal();
    };
  }
  const alarmBlock = S => active(S) ? `<button class="btn ${kf.alarmed() ? '' : 'gold'} wide" data-act="kAlarm">🔔 ${kf.alarmed() ? 'Entwarnung' : 'Sturm läuten'}</button><button class="btn wide" data-act="kRoster">Wehr-Übersicht</button>` : '';
  UI.ext.act.kAlarm = () => toggleAlarm();
  UI.ext.act.kRoster = () => openRoster();
  UI.ext.act.kSturmOn = sel => { kf.setSturm(sel.ref.id, true); UI.refresh(); };
  UI.ext.act.kSturmOff = sel => { kf.setSturm(sel.ref.id, false); UI.refresh(); };
  { const prevKap = UI.ext.info.kapelle; UI.ext.info.kapelle = (b, S) => (prevKap ? prevKap(b, S) || '' : '') + alarmBlock(S); }   // die Glocke der Kapelle läutet Sturm (verkettet mit anderen Zusätzen)

  // -------------------------------- Streifen --------------------------------
  const SHIFT = { immer: 'Immer', tag: 'Bei Tag', nacht: 'Bei Nacht' };
  const PRE = [['alm', 'Um die Alm'], ['wald', 'Am Waldrand'], ['weide', 'Zur Weide'], ['palisade', 'An der Palisade']];
  const patInfo = p => `${p.loop ? 'Rundgang' : 'hin und zurück'}, ${p.pts.length} Wegpunkte`;
  const onOff = (id, what, on, label, title) => `<div class="seg" title="${title}"><button class="${on ? 'on' : ''}" data-k="p:${id}:${what}:${on ? 0 : 1}">${label}</button></div>`;
  function patrolAct(id, what, val) {
    if (what === 'x') kf.patrol.clear(id);
    else if (what === 'shift') kf.patrol.update(id, { shift: val });
    else kf.patrol.update(id, { [what]: val === '1' });
    Sound.play('click');
  }
  // Abschnitt „Streifen“ der Wehr-Übersicht
  function patrolsHTML(pats) {
    if (!pats.length) return '';
    return '<h4>Streifen</h4>' + pats.map(p => `<div class="kampf-pat"><b>${esc(p.name)}</b> <small>${patInfo(p)} · ${p.members.length} ${p.members.length === 1 ? 'Mann' : 'Mann'}, ${kf.patrol.onDuty(p).length} unterwegs</small><br>
      <div class="seg">${kf.patrol.SHIFTS.map(k => `<button class="${p.shift === k ? 'on' : ''}" data-k="p:${p.id}:shift:${k}">${SHIFT[k]}</button>`).join('')}</div>
      ${onOff(p.id, 'scout', p.scout, 'Späher', 'Nur melden und beobachten, nicht angreifen')}${onOff(p.id, 'relief', p.relief, 'Ablösung', 'Zwei Schichten lösen sich ab (ab zwei Mann)')}${onOff(p.id, 'hold', p.hold, 'Hält bei Sturm', 'Bei Sturmläuten den Abschnitt weiter begehen statt sich zu sammeln')}
      <button class="btn" data-k="p:${p.id}:x:1">Auflösen</button></div>`).join('') + '<h4>Wehrfähige</h4>';
  }
  // Zusatz im Auswahlfenster der Wehrleute: Streife dieser Leute, Schichtplan, vorgefertigte Wege
  function patrolBlock(list) {
    const pats = [...new Set(list.map(a => kf.patrol.of(a)).filter(Boolean))], p = pats.length === 1 ? pats[0] : null, walls = Sim.X.wallCount() >= 3;
    let h = '';
    if (p) h += `<div class="row"><span>Streife</span><b>${esc(p.name)}</b></div><div class="row sm"><span>${patInfo(p)}</span><b>${SHIFT[p.shift]}${p.scout ? ' · Späher' : ''}${p.relief ? ' · Ablösung' : ''}</b></div>
      <div class="seg" style="margin:2px 0 4px">${kf.patrol.SHIFTS.map(k => `<button style="flex:1;padding:6px 4px" class="${p.shift === k ? 'on' : ''}" data-act="kPShift_${k}">${SHIFT[k]}</button>`).join('')}</div>
      <div class="seg" style="margin:2px 0 4px"><button style="flex:1;padding:6px 4px" class="${p.scout ? 'on' : ''}" data-act="kPScout">Späher</button><button style="flex:1;padding:6px 4px" class="${p.relief ? 'on' : ''}" data-act="kPRelief">Ablösung</button><button style="flex:1;padding:6px 4px" class="${p.hold ? 'on' : ''}" data-act="kPHold" title="Bei Sturmläuten den Abschnitt weiter begehen statt sich zu sammeln">Hält Posten</button></div>
      <button class="btn wide" data-act="kPLeave">Aus der Streife nehmen</button>`;
    else if (pats.length > 1) h += `<div class="row sm"><span>Streifen</span><b>${pats.map(q => esc(q.name)).join(', ')}</b></div>`;
    h += `<button class="btn ${p ? '' : 'gold'} wide" data-act="kPatrol">Streife festlegen${IS_TOUCH ? '' : ' (P)'}</button>
      <div class="seg" style="margin:2px 0 4px;flex-wrap:wrap">${PRE.filter(q => q[0] !== 'palisade' || walls).map(q => `<button style="flex:1 1 ${IS_TOUCH ? 22 : 45}%;padding:6px 4px" data-act="kPre_${q[0]}">${IS_TOUCH ? q[1].replace(/^(Um die|Am|Zur|An der) /, '') : q[1]}</button>`).join('')}</div>`;
    return h;
  }
  const selPatrol = sel => { const ps = [...new Set(sel.ref.ids.map(id => kf.patrol.of(id)).filter(Boolean))]; return ps.length === 1 ? ps[0] : null; };
  for (const k of ['immer', 'tag', 'nacht']) UI.ext.act['kPShift_' + k] = sel => { const p = selPatrol(sel); if (p) kf.patrol.update(p.id, { shift: k }); UI.refresh(); };
  for (const k of ['scout', 'relief', 'hold']) UI.ext.act['kP' + k[0].toUpperCase() + k.slice(1)] = sel => { const p = selPatrol(sel); if (p) kf.patrol.update(p.id, { [k]: !p[k] }); UI.refresh(); };
  UI.ext.act.kPLeave = sel => { kf.patrol.clear(sel.ref.ids.slice()); UI.refresh(); };
  UI.ext.act.kPatrol = () => startPatrol();
  for (const q of PRE) UI.ext.act['kPre_' + q[0]] = sel => {
    const p = kf.patrol.preset(q[0], sel.ref.ids.slice());
    if (p) { Sound.play('place'); UI.toast(`Streife „${p.name}“ eingerichtet: ${patInfo(p)}.`, 'good'); } else { Sound.play('error'); UI.toast(q[0] === 'weide' ? 'Dafür braucht es eine Weide.' : q[0] === 'palisade' ? 'Dafür muss eine Palisade stehen.' : 'Hier lässt sich dieser Weg nicht begehen.', 'warn'); }
    UI.refresh();
  };
  // Streife von Hand festlegen: Wegpunkte anklicken
  function showBar() {
    if (!patrolBar) return;
    patrolBar.classList.toggle('hidden', !pMode);
    if (!pMode) return;
    const n = pMode.pts.length;
    patrolBar.innerHTML = `<span><b>Streife festlegen</b> – ${IS_TOUCH ? 'Wegpunkte antippen' : 'Wegpunkte anklicken (Rechtsklick oder Doppelklick: fertig, Esc: abbrechen)'} · ${n} ${n === 1 ? 'Punkt' : 'Punkte'}</span>
      <div class="seg"><button class="${pMode.loop ? 'on' : ''}" data-pb="loop">Rundgang</button><button class="${pMode.loop ? '' : 'on'}" data-pb="line">Hin und zurück</button></div>
      <button class="btn gold" data-pb="ok" id="kampf-patrol-ok" ${n >= 2 ? '' : 'disabled'}>Fertig</button><button class="btn" data-pb="undo" ${n ? '' : 'disabled'}>Zurück</button><button class="btn" data-pb="no">Abbrechen</button>`;
    hud.classList.remove('hidden');
  }
  function startPatrol() {
    const ids = selIds(); if (!ids.length) { UI.toast('Wähle zuerst die Wehrleute aus, die Streife gehen sollen.'); return; }
    pMode = { ids: ids.slice(), pts: [], loop: true }; lastTap = 0; Sound.play('open'); showBar();
    if (IS_TOUCH) UI.select(null);   // auf dem Handy verdeckt das Auswahlfenster die Karte – die Leute sind gemerkt
  }
  function cancelPatrol() { pMode = null; showBar(); }
  function finishPatrol() {
    const m = pMode; if (!m) return;
    if (m.pts.length < 2) { UI.toast('Eine Streife braucht mindestens zwei Wegpunkte.', 'warn'); return; }
    pMode = null; showBar();
    const p = kf.patrol.set(m.ids, m.pts, { loop: m.loop });
    if (!p) { Sound.play('error'); UI.toast('Dieser Weg ist nicht begehbar – setz die Wegpunkte auf freies Gelände.', 'warn'); return; }
    Sound.play('place'); UI.toast(`Streife „${p.name}“ eingerichtet: ${patInfo(p)}${p.pts.length < m.pts.length ? ' (unerreichbare Punkte ausgelassen)' : ''}.`, 'good');
    const ids = m.ids.filter(id => kf.isWehr(Sim.getA(id))); if (ids.length) UI.select(wehrSel(ids));
  }
  // Wege am Boden: Vorschau beim Festlegen, die Streife der Auswahl (kräftig), auf Wunsch alle (dezent)
  const routes = new Map();
  function drawRoute(key, pts, loop, bright) {
    const sig = pts.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(';') + (loop ? 'L' : 'P');
    let r = routes.get(key);
    if (!r) { r = { l: new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ transparent: true, depthTest: false })), sig: '' }; r.l.frustumCulled = false; r.l.renderOrder = 7; Gfx.scene.add(r.l); routes.set(key, r); }
    if (r.sig !== sig) {
      r.sig = sig; const v = [], all = loop && pts.length > 2 ? pts.concat([pts[0]]) : pts;
      for (let i = 0; i < all.length; i++) {
        const a = all[i], b = all[i + 1] || a, path = i + 1 < all.length ? Sim.findPath(a[0], a[1], b[0], b[1]) : [];
        let px = a[0], pz = a[1]; v.push(px, Terrain.h(px, pz) + 0.45, pz);
        for (const q of path) { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - px, q[1] - pz) / 2)); for (let j = 1; j <= n; j++) { const x = px + (q[0] - px) * j / n, z = pz + (q[1] - pz) * j / n; v.push(x, Terrain.h(x, z) + 0.45, z); } px = q[0]; pz = q[1]; }
      }
      r.l.geometry.dispose(); r.l.geometry = new THREE.BufferGeometry(); r.l.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
    }
    r.l.material.color.setRGB(bright ? 0.5 : 0.85, bright ? 1.5 : 0.95, bright ? 0.45 : 1.0); r.l.material.opacity = bright ? 0.95 : 0.35;
    r.l.visible = true; r.seen = frame;
  }
  Gfx.hooks.reset.push(() => { for (const r of routes.values()) Gfx.scene.remove(r.l); routes.clear(); pMode = null; showBar(); });
  Gfx.hooks.update.push((S, dt, night) => {
    if (!ready || !S.kampf || !S.kampf.patrols) return;
    const sel = selIds(), mine = new Set(sel.map(id => kf.patrol.of(id)).filter(Boolean));
    if (pMode && pMode.pts.length) { if (pMode.pts.length > 1) drawRoute('neu', pMode.pts, pMode.loop, true); for (const q of pMode.pts) ring(q[0], q[1], 0.7, ringMats.move); }
    for (const p of S.kampf.patrols) {
      if (mine.has(p)) { drawRoute('p' + p.id, p.pts, p.loop, true); for (const q of p.pts) ring(q[0], q[1], 0.55, ringMats.move); }
      else if (showAll && S.mode !== 'menu') drawRoute('p' + p.id, p.pts, p.loop, false);
      // nachts tragen Streifengänger eine Laterne (leuchtende Requisite, keine Lichtquelle)
      for (const m of p.members) {
        const h = Gfx.agentObj(m.a); if (!h) continue;
        const on = m.on && night > 0.3 && h.root.visible;
        if (on && !h.kLamp) { h.kLamp = Models.partMesh(b => { b.box('metal', 0.12, 0.04, 0.12, 0, 0.1, 0, { c: 0x2a2a2c }); b.box('metal', 0.12, 0.03, 0.12, 0, -0.1, 0, { c: 0x2a2a2c }); b.ball('fire', 0.075, 0, 0, 0, { detail: 0 }); b.box('metal', 0.02, 0.14, 0.02, 0, 0.12, 0, { c: 0x2a2a2c }); }); h.kLamp.position.set(0, -0.72, 0.05); h.armL.add(h.kLamp); }
        if (h.kLamp) { h.kLamp.visible = on; if (on) { h.armL.rotation.x = -0.75; h.armL.rotation.z = -0.1; } }
      }
    }
    for (const [key, r] of routes) if (r.seen !== frame) { if (key === 'neu' || !S.kampf.patrols.some(p => 'p' + p.id === key)) { Gfx.scene.remove(r.l); r.l.geometry.dispose(); routes.delete(key); } else r.l.visible = false; }
    // Lampen von Leuten, die keiner Streife mehr angehören
    if ((frame & 31) === 0) for (const a of S.agents) { const h = Gfx.agentObj(a.id); if (h && h.kLamp && h.kLamp.visible && !kf.patrol.of(a)) h.kLamp.visible = false; }
  });
  UI.ext.settings.push({ key: 'patrolShow', type: 'toggle', label: 'Streifen zeigen', hint: 'Zeigt die Wege aller Streifen dezent am Boden – sonst nur den der gerade ausgewählten Streife.' });
  Bus.on('settings', (k, v) => { if (k === 'patrolShow') showAll = !!v; });
  Bus.on('kampf:sighting', () => { if (ready && Sim.S && Sim.S.mode !== 'menu') { Sound.play('alarm', 0.7); Sound.play('bell', 0.6, 520); uiT = 0; } });
  UI.ext.almanach.push({ id: 'streifen', title: 'Streifen', html: () => { const P = K.patrol;
    return `<h3>Streifen</h3>
      <p>Aufgebotene Wehrleute müssen nicht am Fleck stehen: Als <b>Streife</b> gehen sie einen Weg ab – Wegpunkt für Wegpunkt, im Rundgang oder hin und zurück, mit ${P.pause} Sekunden Halt und Umschau an jedem Punkt, bis ein anderer Befehl kommt.</p>
      <p><b>Einrichten:</b> Wehrleute auswählen, dann ${IS_TOUCH ? 'Knopf „Streife festlegen“' : '<b>P</b> oder „Streife festlegen“'} und die Wegpunkte ${IS_TOUCH ? 'antippen; „Fertig“ schließt ab' : 'anklicken; Rechtsklick, Doppelklick oder „Fertig“ schließt ab, Esc bricht ab'}. Fertige Wege gibt es per Knopf: „Um die Alm“, „Am Waldrand“, „Zur Weide“ und – wenn eine steht – „An der Palisade“. Mehrere Leute auf derselben Streife verteilen sich über den Weg. In der Wehr-Übersicht teilst du Leute zu, änderst den Dienstplan und löst Streifen auf.</p>
      <p><b>Was eine Streife bringt:</b> Sie sieht Feinde auf ${P.sight} Meter (im Wald ${Math.round(P.sight * P.sightWood)}), meldet sie mit Glocke und greift an wie ein Wachposten; danach geht sie zurück auf ihren Weg. Als <b>Späher</b> meldet und beobachtet sie nur. Je weiter draußen ihr Weg führt (ab ${P.warnFar} Metern voll), desto früher bemerkt sie einen Überfall: bis zu ${P.warn} Sekunden zusätzliche Vorwarnzeit. Wölfe verlieren in ihrer Nähe schneller die Geduld, Diebe brechen eher ab. Unterwegs findet sie Kadaver, herrenloses Vieh und Brände.</p>
      <p><b>Dienstplan:</b> „Bei Tag“, „Bei Nacht“ oder „Immer“. Wer Nachtstreife geht, schläft am Tag – und fehlt bei der Arbeit, das ist der Preis. Einer allein rund um die Uhr ist nach etwa ${P.tireHours} Stunden erschöpft (vorher wird er langsamer und trifft schlechter) und muss sich rund ${P.restHours} Stunden ausschlafen. Mit <b>Ablösung</b> wechseln sich zwei Schichten alle ${P.shiftHours} Stunden ab. Verwundete gehen heim und kommen wieder, wenn sie sich erholt haben. Bei Sturmläuten sammeln sich die Streifen wie alle Wehrleute – außer du lässt sie ihren Abschnitt halten. Mit der Entwarnung endet auch der Streifendienst; der Weg bleibt und lässt sich neu besetzen.</p>`; } });

  // -------------------------------- Palisade -------------------------------
  // Vorschaubild, Baugeist und Rückfall: eine gerade Reihe Stämme. In der Szene zeichnet rebuildWalls() alle Wandstücke gemeinsam
  // (ein InstancedMesh, Stämme je nach Nachbarn gesetzt – so schließen Ecken und Linien lückenlos, und viele Stücke kosten kaum Leistung).
  const LOG = (b, x, z, h, c) => { b.cyl('wood', 0.17, 0.21, h, x, -0.3, z, { seg: 6, c }); b.add('wood', new THREE.ConeGeometry(0.17, 0.42, 6), { x, y: h - 0.3 + 0.21, z, c }); };
  Models.B.palisade = b => { [-0.8, -0.4, 0, 0.4, 0.8].forEach((x, i) => LOG(b, x, 0, 2.7 + (i % 2) * 0.18, i % 2 ? 0x8a6a48 : 0x7a5a3c)); b.box('wood', 2, 0.14, 0.1, 0, 1.5, 0.2, { c: 0x5a4330 }); };
  // Schadensstufe von Wandstück und Tor (Holz wie Stein): 0 heil · 1 angeschlagen · 2 Bresche · 3 Ruine
  const stage = hp => hp >= 0.8 ? 0 : hp >= 0.55 ? 1 : hp >= 0.3 ? 2 : 3;
  // Torflügel sind eigene Teile am Tor (nicht ins Modell gebacken): Sie stehen offen, solange kein Feind in der Nähe ist, und gehen zu,
  // sobald einer auf GATE.near Meter herankommt. Je Ausbaustufe ein Flügel: leaf[stufe](b, e) zeichnet ihn vom Angelpunkt aus in Richtung e (±x),
  // hinge[stufe] = Abstand der Angel von der Tormitte, openLv[stufe] = eigener Öffnungswinkel (sonst open). Das Steintor trägt 6t_stein_view.js ein.
  const GATE = { open: 1.4, openLv: [], near: 26, hinge: [0.64], leaf: [(b, e) => {
    b.box('wood', 0.6, 2.45, 0.09, e * 0.31, 0.15, 0, { c: 0x8a6a48 });
    for (const y of [0.55, 1.35, 2.15]) b.box('metal', 0.6, 0.09, 0.12, e * 0.31, y, 0, { c: 0x3a3c40 });
    for (const z of [-0.055, 0.055]) b.beam('wood', [e * 0.05, 0.62, z], [e * 0.57, 2.1, z], 0.07, { c: 0x5a4330 });
  }] };
  const bakedLeaves = (b, lvl, a) => { for (const sx of [-1, 1]) b.at(sx * GATE.hinge[lvl], 0, 0, -sx * a, () => GATE.leaf[lvl](b, -sx)); };   // Vorschaubild und Baugeist: halb offen
  // Holztor: zwei Pfosten mit Sturz. Mit Schaden hängt erst der Sturz schief, dann liegt er samt einem Flügel am Boden, zuletzt stehen nur noch Stümpfe.
  Models.B.tor = (b, hAt, o) => {
    const live = !!(o && o.ref), sg = live ? stage(Sim.hpOf(o.ref)) : 0, PC = 0x6b4c30, RAW = 0xb59a6c, DK = 0x5a4330; b.ud.torSg = sg;
    const post = (x, h, rz, tip) => {
      const sn = Math.sin(rz), cs = Math.cos(rz);
      b.cyl('wood', 0.2, 0.25, h, x - sn * h / 2, -0.3 + cs * h / 2 - h / 2, 0, { seg: 7, c: PC, rz });
      b.add('wood', new THREE.ConeGeometry(tip ? 0.2 : 0.19, tip ? 0.4 : 0.3, tip ? 7 : 4), { x: x - sn * (h + (tip ? 0.2 : 0.14)), y: -0.3 + cs * (h + (tip ? 0.2 : 0.14)), z: 0, rz, ry: tip ? 0 : 0.6, c: tip ? PC : RAW });
    };
    const gy = (x, z) => sg >= 2 ? Math.min(0, hAt(x, z)) : 0;   // ab der Bresche liegen die Trümmer auf dem Gelände (keine Stützmauer unter der Ruine)
    const chips = n => { const r = mulberry32(7 + sg); for (let i = 0; i < n; i++) { const x = (r() - 0.5) * 2.3, z = (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.9); b.box('wood', 0.07 + r() * 0.1, 0.04, 0.22 + r() * 0.5, x, gy(x, z), z, { c: r() < 0.5 ? RAW : 0x8a6a48, ry: r() * 3 }); } };
    const plank = (x, z, ry, len) => b.box('wood', 0.2, 0.07, len, x, gy(x, z), z, { c: 0x8a6a48, ry });
    const lying = (x0, z0, x1, z1, c, t2) => b.beam('wood', [x0, gy(x0, z0) + 0.11, z0], [x1, gy(x1, z1) + 0.11, z1], 0.24, { c, t2 });
    if (sg === 0) { for (const x of [-0.86, 0.86]) post(x, 3.5, 0, true); b.box('wood', 2.2, 0.24, 0.3, 0, 2.75, 0, { c: DK }); }
    else if (sg === 1) {   // angeschlagen: Pfosten schief, Sturz hängt, Kerben und Späne
      post(-0.86, 3.5, 0.05, true); post(0.86, 3.5, -0.03, true); b.beam('wood', [-1.15, 2.92, 0], [1.1, 2.6, 0.04], 0.24, { c: DK, t2: 0.3 });
      for (const [x, y] of [[-0.86, 1.1], [0.86, 1.6], [-0.86, 2.0]]) b.box('wood', 0.3, 0.16, 0.2, x, y, 0.16, { c: RAW, rz: 0.3 });
      chips(7);
    } else if (sg === 2) {   // Bresche: Sturz und ein Flügel liegen am Boden, ein Pfosten ist abgebrochen
      post(-0.86, 2.1, 0.14, false); post(0.86, 3.5, -0.07, true);
      lying(-1.2, 0.95, 0.95, 1.3, DK, 0.3);
      b.box('wood', 0.6, 0.08, 2.4, -0.45, gy(-0.45, -1.45), -1.45, { c: 0x8a6a48, ry: 0.5 }); for (const d of [-0.6, 0.6]) b.box('metal', 0.62, 0.1, 0.1, -0.45 + d * 0.48, gy(-0.45, -1.45), -1.45 + d * 0.88, { c: 0x3a3c40, ry: 0.5 });
      b.box('wood', 0.3, 0.16, 0.2, 0.86, 1.3, 0.16, { c: RAW, rz: 0.3 }); chips(12);
    } else {   // Ruine: Stümpfe, alles andere liegt zersplittert herum
      post(-0.86, 1.25, 0.12, false); post(0.86, 0.75, -0.2, false);
      lying(-1.3, 1.0, 0.2, 1.5, DK, 0.3); lying(0.5, 1.1, 1.25, 0.8, RAW, 0.28);
      plank(-0.5, -1.2, 0.5, 1.9); plank(-0.1, -1.5, 0.9, 1.4); plank(0.6, -1.1, -0.4, 2.1); plank(0.4, 1.9, 1.3, 1.5); plank(-0.9, -1.9, -0.2, 1.1);
      b.box('metal', 0.62, 0.08, 0.1, 0.5, gy(0.5, -1.2) + 0.05, -1.2, { c: 0x3a3c40, ry: 1.1 }); chips(16);
    }
    if (!live) bakedLeaves(b, 0, 0.5);
  };
  // Flügel je Tor anlegen, öffnen und schließen; wechselt die Schadensstufe, baut Gfx das Modell neu (die Flügel hängen dann schief oder fehlen)
  let gateList = [], gateT = 0; const gateShut = new Set();
  function gates(S, dt) {
    gateT -= dt;
    if (gateT <= 0) {
      gateT = 0.3; gateList = S.buildings.filter(b => BUILDINGS[b.type].gate); gateShut.clear();
      if (S.foes && S.foes.length) for (const b of gateList) for (const f of S.foes) if (dist2(f.x, f.z, b.x, b.z) < GATE.near) { gateShut.add(b.id); break; }
    }
    for (const b of gateList) {
      const o = Gfx.buildingObj(b.id); if (!o) continue;
      const lvl = Math.min(b.lvl || 0, GATE.leaf.length - 1), sg = stage(Sim.hpOf(b)), shut = gateShut.has(b.id); let t = o.tor;
      if (o.g.userData.torSg !== undefined && o.g.userData.torSg !== sg) Gfx.remodel(b.id);   // das Modell zeigt noch eine andere Schadensstufe
      if (!t || t.lvl !== lvl || t.sg !== sg) {
        if (t) { Gfx.drop(t.L); Gfx.drop(t.R); }
        const mk = sx => { const g = Models.partMesh(q => GATE.leaf[lvl](q, -sx)); g.position.set(sx * GATE.hinge[lvl], 0, 0); o.g.add(g); return g; };
        t = o.tor = { lvl, sg, L: mk(-1), R: mk(1), a: t ? t.a : shut ? 0 : 1 };
        t.R.rotation.z = sg ? 0.05 * sg : 0; t.R.position.y = sg ? -0.05 * sg : 0;   // angeschlagen: der rechte Flügel hängt in der Angel
      }
      const vis = b.prog >= 1; t.L.visible = vis && sg < 2; t.R.visible = vis && sg < 3;
      const want = sg >= 2 ? 0.3 : shut ? 0 : 1;   // ab der Bresche klemmt der verbliebene Flügel
      if (t.a !== want) t.a = Math.abs(want - t.a) < 0.01 ? want : lerp(t.a, want, Math.min(1, dt * 3));
      const ga = t.a * (GATE.openLv[lvl] || GATE.open); t.L.rotation.y = ga; t.R.rotation.y = -ga; o.g.userData.torOffen = t.a;
    }
  }
  let logs = null, logCap = 0, wallsDirty = true, wallsBusy = false, wallT = 0, linePrev = null;
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  function logMesh(cap) {
    const g = Models.partMesh(b => LOG(b, 0, 0, 2.85, 0xffffff)); let m = null; g.traverse(o => { if (o.isMesh) m = o; });
    const im = new THREE.InstancedMesh(m.geometry, m.material, cap);
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; Gfx.scene.add(im);
    return im;
  }
  // Schaden an der Palisade: Stämme neigen sich, brechen ab (ein dunkler Stumpf bleibt), fehlen ganz – und liegen daneben im Gras
  const L_LEAN = [0.07, 0.24, 0.42, 0.55], L_GONE = [0, 0, 0.24, 0.62], L_BROKE = [0, 0.34, 0.66, 1];
  function rebuildWalls(S) {
    wallsDirty = false; wallsBusy = false;
    const walls = S.buildings.filter(b => BUILDINGS[b.type].wall && !(b.lvl > 0)), need = walls.length * 12;   // gemauerte Stücke (Ausbaustufe) zeichnet 6t_stein_view.js
    if (!walls.length) { if (logs) logs.count = 0; return; }
    if (!logs || logCap < need) { if (logs) { Gfx.scene.remove(logs); logs.dispose(); } logCap = Math.ceil(need / 512) * 512 + 512; logs = logMesh(logCap); }
    const X = Sim.X, C = X.CELL; let n = 0;
    const rnd = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
    for (const b of walls) {
      const o = Gfx.buildingObj(b.id); if (o && o.g.visible) o.g.visible = false;   // das Einzelmodell dient nur als Vorschau
      const nb = (dx, dz) => { const id = X.wallAt(b.x + dx, b.z + dz); return !!id && id !== b.id; };
      let dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(d => nb(d[0] * C, d[1] * C));
      if (!dirs.length) dirs = b.rot & 1 ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
      else if (dirs.length === 1) dirs.push([-dirs[0][0], -dirs[0][1]]);   // Endstück: füllt seine Zelle ganz
      const pts = [[0, 0]]; for (const d of dirs) for (const r of [0.4, 0.8]) pts.push([d[0] * r, d[1] * r]);
      const hp = Sim.hpOf(b), sg = stage(hp), pr = b.prog < 1 ? 0.04 + 0.96 * b.prog : 1; if (b.prog < 1) wallsBusy = true;
      for (const p of pts) {
        const x = b.x + p[0], z = b.z + p[1], h = rnd(x, z), h2 = (h * 17.31) % 1;
        if (h2 < L_GONE[sg]) continue;
        const broke = h2 < L_BROKE[sg], lean = L_LEAN[sg] * (broke ? 0.5 : 1);
        dummy.position.set(x, Terrain.h(x, z), z);
        dummy.rotation.set((h - 0.5) * 2 * lean, h * 6.28, (0.5 - (h * 7 % 1)) * 2 * lean);
        dummy.scale.set(1, (0.9 + 0.2 * h) * pr * (broke ? (sg === 3 ? 0.1 : sg === 2 ? 0.22 : 0.42) + 0.3 * h : 1), 1); dummy.updateMatrix();
        logs.setMatrixAt(n, dummy.matrix); logs.setColorAt(n, tint.setHex(0x8a6a48).multiplyScalar((0.85 + 0.4 * h) * (broke ? 0.72 : 1 - 0.1 * sg))); n++;
      }
      for (let i = 0; i < sg && b.prog >= 1; i++) {   // herausgebrochene Stämme liegen beiderseits der Wand
        const d = dirs[0], h = rnd(b.x + i * 3.1, b.z - i * 1.7), side = i & 1 ? 1 : -1, off = 0.75 + 0.55 * h, al = (h - 0.5) * 1.3;
        const x = b.x - d[1] * off * side + d[0] * al, z = b.z + d[0] * off * side + d[1] * al;
        dummy.position.set(x, Terrain.h(x, z) + 0.17, z); dummy.rotation.set(Math.PI / 2 - 0.04, 0, Math.atan2(d[1], d[0]) + (h - 0.5) * 1.6 + 1.57); dummy.scale.set(1, 0.4 + 0.3 * h, 1); dummy.updateMatrix();
        logs.setMatrixAt(n, dummy.matrix); logs.setColorAt(n, tint.setHex(0x8a6a48).multiplyScalar(0.7 + 0.3 * h)); n++;
      }
    }
    logs.count = n; logs.instanceMatrix.needsUpdate = true; if (logs.instanceColor) logs.instanceColor.needsUpdate = true;
  }
  for (const ev of ['building:add', 'building:remove', 'building:done', 'building:damaged', 'building:repaired', 'building:upgraded']) Bus.on(ev, b => { if (b && BUILDINGS[b.type] && (BUILDINGS[b.type].wall || BUILDINGS[b.type].gate)) { wallsDirty = true; gateT = 0; } });
  Bus.on('kampf:gate', g => { const o = ready && Gfx.buildingObj(g.id); if (o) o.g.rotation.y = g.rot * Math.PI / 2; wallsDirty = true; });
  Gfx.hooks.reset.push(() => { wallsDirty = true; gateList = []; gateT = 0; if (logs) logs.count = 0; hideLine(); });
  Gfx.hooks.update.push((S, dt) => {
    if (!ready) return;
    wallT -= dt;
    if (wallsDirty || (wallsBusy && wallT <= 0)) { wallT = 0.1; rebuildWalls(S); }
    gates(S, dt);
  });
  // Linie ziehen: Vorschau aus halb durchsichtigen Klötzen (grün = wird gebaut, gelb = Bretter fehlen, rot = kein Bauplatz)
  function showLine(type, a, b, sx, sy) {
    if (!linePrev) {
      linePrev = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 2.4, 1.8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), K.lineMax + 1);
      linePrev.frustumCulled = false; linePrev.renderOrder = 6; Gfx.scene.add(linePrev);
    }
    const S = Sim.S, cost = BUILDINGS[type].cost || {}, pts = kf.wallLine(a.x, a.z, b.x, b.z);
    let can = Infinity; for (const k in cost) can = Math.min(can, Math.floor((S.res[k] || 0) / cost[k]));
    let ok = 0, short = 0, bad = 0;
    pts.forEach((p, i) => {
      const free = Sim.canPlace(type, p[0], p[1], 0).ok;
      dummy.position.set(p[0], Terrain.h(p[0], p[1]) + 1.2, p[1]); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      linePrev.setMatrixAt(i, dummy.matrix);
      if (!free) { bad++; tint.setRGB(1.2, 0.2, 0.15); } else if (ok >= can) { short++; tint.setRGB(1.2, 0.9, 0.2); } else { ok++; tint.setRGB(0.3, 1.1, 0.3); }
      linePrev.setColorAt(i, tint);
    });
    linePrev.count = pts.length; linePrev.visible = true; linePrev.instanceMatrix.needsUpdate = true; if (linePrev.instanceColor) linePrev.instanceColor.needsUpdate = true;
    if (lineEl) {
      const cs = Object.keys(cost).map(k => `${ok * cost[k]} ${RES[k].name}`).join(', ');
      lineEl.textContent = `${ok} ${ok === 1 ? 'Stück' : 'Stücke'} · ${cs}${short ? ` · für ${short} fehlen Bretter` : ''}${bad ? ` · ${bad} ohne Bauplatz` : ''}`;
      lineEl.style.display = 'block'; lineEl.style.left = sx + 16 + 'px'; lineEl.style.top = sy + 14 + 'px';
    }
  }
  function hideLine() { if (linePrev) linePrev.visible = false; if (lineEl) lineEl.style.display = 'none'; }

  // Statuszeile und Knopf „Alle Wehrleute“ (unten links), Auswahlrahmen
  function initDom() {
    const host = document.getElementById('hud'); if (!host || hud) return;
    const st = document.createElement('style');
    st.textContent = `#kampf-hud{position:absolute;left:8px;bottom:128px;display:flex;flex-direction:column;gap:6px;align-items:flex-start;max-width:min(380px,62vw)}
      #kampf-status{padding:6px 12px;font-size:14px;line-height:1.3}#kampf-status.alarm{color:#ffd9c9;border-color:#7a2a1c}
      #kampf-alarm.blink{animation:kampf-blink .9s ease-in-out infinite;border-color:#c0392b;color:#ffe2d6}
      @keyframes kampf-blink{50%{filter:brightness(1.8);box-shadow:0 0 14px #ff5a3a}}
      .kampf-ros{display:flex;align-items:center;gap:8px;padding:3px 0;font-size:14px}.kampf-ros span{flex:1}.kampf-ros small{opacity:.75}.kampf-ros .btn{padding:3px 9px;min-height:30px}
      #kampf-line{position:fixed;z-index:7;pointer-events:none;display:none;padding:3px 8px;font-size:13px;border-radius:5px;background:rgba(30,20,10,.85);color:#f4ecc4}
      #kampf-patrolbar{padding:6px 10px;font-size:13.5px;line-height:1.35;display:flex;flex-wrap:wrap;gap:5px;align-items:center;pointer-events:auto}#kampf-patrolbar .btn{padding:3px 9px;min-height:32px}#kampf-patrolbar span{flex-basis:100%}
      .kampf-pat{border-top:1px solid rgba(0,0,0,.35);padding:5px 0;font-size:14px}.kampf-pat .btn,.kampf-pat .seg button{padding:3px 8px;min-height:30px;font-size:13px}.kampf-pat .seg{display:inline-flex;vertical-align:middle;margin:2px 4px 2px 0}
      .kampf-ros select{font:inherit;font-size:13px;max-width:130px;background:#3a2616;color:#f4ecc4;border:1px solid #000;border-radius:5px;padding:3px}
      #kampf-box{position:fixed;border:2px solid #a6f08a;background:rgba(150,230,120,.15);pointer-events:none;z-index:6;display:none;border-radius:3px}
      @media (max-height:520px){#kampf-hud{bottom:118px}#kampf-status{font-size:12.5px;padding:4px 9px}}`;
    document.head.appendChild(st);
    hud = document.createElement('div'); hud.id = 'kampf-hud'; hud.className = 'hidden';
    hud.innerHTML = `<div id="kampf-status" class="wood hidden"></div><button class="btn hidden" id="kampf-alarm"></button><button class="btn hidden" id="kampf-roster">Wehr-Übersicht</button><button class="btn hidden" id="kampf-all"></button><div id="kampf-patrolbar" class="wood hidden"></div>`;
    host.appendChild(hud);
    statusEl = hud.querySelector('#kampf-status'); allBtn = hud.querySelector('#kampf-all');
    allBtn.addEventListener('click', selectAll);
    alarmBtn = hud.querySelector('#kampf-alarm'); rosterBtn = hud.querySelector('#kampf-roster');
    alarmBtn.addEventListener('click', toggleAlarm); rosterBtn.addEventListener('click', openRoster);
    lineEl = document.createElement('div'); lineEl.id = 'kampf-line'; document.body.appendChild(lineEl);
    patrolBar = hud.querySelector('#kampf-patrolbar');
    patrolBar.addEventListener('click', e => { const b = e.target.closest('[data-pb]'); if (!b || !pMode) return; Sound.play('click'); const w = b.dataset.pb; if (w === 'ok') finishPatrol(); else if (w === 'no') cancelPatrol(); else if (w === 'undo') { pMode.pts.pop(); showBar(); } else { pMode.loop = w === 'loop'; showBar(); } });
    document.addEventListener('change', e => {   // Wehr-Übersicht: Streife je Person zuteilen
      const sl = e.target.closest && e.target.closest('[data-kpat]'); if (!sl || !Sim.S) return;
      const id = +sl.dataset.kpat, pid = +sl.value;
      if (pid) kf.patrol.assign(pid, [id]); else kf.patrol.clear([id]);
      if (UI.modal === 'kampf') document.getElementById('modal-box').innerHTML = rosterHTML(Sim.S, true);
    });
    document.addEventListener('click', e => {   // Knöpfe „Aufbieten/Entlassen“ je Person (Wehr-Übersicht im Dialog und in den Infofenstern)
      const b = e.target.closest('[data-kwho]'); if (!b || !Sim.S) return;
      const id = +b.dataset.kwho, a = Sim.getA(id); if (!a) return;
      if (kf.isWehr(a) || kf.patrol.resting(a)) kf.dismiss(id); else if (kf.muster(id)) Sound.play('place'); else Sound.play('error');
      if (UI.modal === 'kampf') document.getElementById('modal-box').innerHTML = rosterHTML(Sim.S, true); else UI.refresh();
    });
    boxEl = document.createElement('div'); boxEl.id = 'kampf-box'; document.body.appendChild(boxEl);
  }
  function updateDom(S, sel) {
    if (!hud) return;
    const n = kf.wehr().length, p = S.kampf.pending, cnt = {};
    for (const f of S.foes) cnt[f.kind] = (cnt[f.kind] || 0) + 1;
    const pl = k => { const d = fdef(k); return d.plural || [d.name, d.name]; };
    let txt = Object.keys(cnt).map(k => `${cnt[k]} ${pl(k)[cnt[k] === 1 ? 0 : 1]}`).join(', ');
    if (txt) txt = `⚠ ${txt} auf der Alm!`;
    else if (p) txt = `⚠ ${pl(p.kind)[1]} im Anmarsch …`;
    const alarm = !!txt;
    if (sel.length) txt += `${txt ? '<br>' : ''}${sel.length} ${sel.length === 1 ? 'Wehrmann' : 'Wehrleute'} ausgewählt – ${IS_TOUCH ? 'Ziel antippen' : 'Rechtsklick: Ziel'}`;
    else if (alarm && !n) txt += '<br>Bewohner anwählen → „Aufbieten“';
    const btn = n && S.mode !== 'menu' ? `⚔ Alle Wehrleute (${n})${IS_TOUCH ? '' : ' · G'}` : '';
    if (S.mode === 'menu') txt = '';
    if (txt !== lastStatus) { lastStatus = txt; statusEl.innerHTML = txt; statusEl.classList.toggle('hidden', !txt); }
    statusEl.classList.toggle('alarm', alarm);
    if (btn !== lastBtn) { lastBtn = btn; allBtn.textContent = btn; allBtn.classList.toggle('hidden', !btn); }
    // Sturmläuten: sichtbar, sobald das Aufbieten überhaupt ein Thema ist; blinkt bei Gefahr, solange niemand geweckt ist
    const on = kf.alarmed(), showA = S.mode !== 'menu' && active(S);
    const aTxt = !showA ? '' : `🔔 ${on ? 'Entwarnung' : 'Sturm läuten'}${IS_TOUCH ? '' : ' · L'}`;
    if (aTxt !== lastAlarm) { lastAlarm = aTxt; alarmBtn.textContent = aTxt; alarmBtn.classList.toggle('hidden', !aTxt); }
    alarmBtn.classList.toggle('gold', !!aTxt && alarm && !on);
    alarmBtn.classList.toggle('blink', !!aTxt && alarm && !on);
    alarmBtn.title = on ? 'Alle Wehrleute entlassen – nachts gehen sie wieder schlafen' : 'Weckt alle Wehrfähigen und bietet sie auf';
    rosterBtn.classList.toggle('hidden', !(showA && (alarm || n > 0)));
    hud.classList.toggle('hidden', !txt && !btn && !aTxt);
  }

  // -------------------------------- Eingabe --------------------------------
  function orderAt(sx, sy, hit) {
    const ids = selIds(); if (!ids.length) return false;
    if (hit && hit.kind === 'foe') { kf.order(ids, { attack: hit.ref.id }); return true; }
    if (hit && hit.kind === 'eagle') { if (!kf.order(ids, { eagle: true })) UI.toast('Auf den Adler kann nur schießen, wer ein Gewehr und Munition hat.'); return true; }
    const g = Gfx.groundAt(sx, sy); if (!g) return false;
    kf.order(ids, { move: [g.x, g.z] }); return true;
  }
  function hookInput() {
    if (hooked) return;
    let G; try { G = Game; } catch (e) { return; }   // Game entsteht erst nach dieser Datei
    if (!G || !G.hooks) return;
    hooked = true;
    G.hooks.click.push((sx, sy, hit, touch) => {
      if (pMode) {   // Streife festlegen: jeder Klick setzt einen Wegpunkt, ein Doppelklick schließt ab
        const g = Gfx.groundAt(sx, sy), now = performance.now(), l = pMode.pts[pMode.pts.length - 1];
        if (g && l && now - lastTap < 380 && Math.hypot(g.x - l[0], g.z - l[1]) < 3) { finishPatrol(); return true; }
        lastTap = now;
        if (g) { pMode.pts.push([g.x, g.z]); Sound.play('click'); showBar(); }
        return true;
      }
      const cur = selIds();
      if (hit && hit.kind === 'agent' && kf.isWehr(hit.ref)) {
        const id = hit.ref.id; Sound.play('click');
        if (shiftDown && cur.length) { const ids = cur.includes(id) ? cur.filter(q => q !== id) : cur.concat(id); UI.select(ids.length ? wehrSel(ids) : null); }
        else UI.select(wehrSel([id]));
        return true;
      }
      // Touch: erst Wehrmann antippen, dann das Ziel
      if (touch && cur.length && (!hit || hit.kind === 'foe' || hit.kind === 'eagle')) return orderAt(sx, sy, hit);
      return false;
    });
    // Palisade: mit gedrückter linker Taste eine Linie ziehen (Kosten je Stück); ein Klick ohne Ziehen setzt wie gewohnt ein Stück
    G.hooks.drag.push(e => {
      const p = G.placing; if (!p || !BUILDINGS[p.type].line || e.pointerType === 'touch' || e.button !== 0) return null;
      const g0 = Gfx.groundAt(e.clientX, e.clientY); if (!g0) return null;
      const type = p.type; let g1 = g0;
      return {
        move(x, y) { const g = Gfx.groundAt(x, y); if (g) { g1 = g; showLine(type, g0, g1, x, y); } },
        end(x, y) {
          hideLine(); const g = Gfx.groundAt(x, y) || g1, r = kf.buildLine(type, g0.x, g0.z, g.x, g.z);
          Sound.play(r.placed.length ? 'place' : 'error');
          if (r.short) UI.toast(`Für ${r.short} ${r.short === 1 ? 'Wandstück' : 'Wandstücke'} fehlen die Bretter.`, 'warn');
          else if (!r.placed.length) UI.toast('Hier lässt sich keine Palisade ziehen.', 'warn');
        },
        cancel() { hideLine(); },
      };
    });
    G.hooks.rclick.push(() => pMode ? (finishPatrol(), true) : false);
    G.hooks.rclick.push((sx, sy) => selIds().length ? (orderAt(sx, sy, Gfx.pick(sx, sy)), true) : false);
    // Auswahlrahmen: Umschalt + Ziehen oder Ziehen, das auf einem Wehrmann beginnt
    G.hooks.drag.push(e => {
      if (e.pointerType === 'touch' || e.button !== 0 || !boxEl || G.placing) return null;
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
      // In der Wehr-Übersicht (Dialog 'kampf') gilt L ebenfalls – sie hat denselben Alarmknopf; andere Dialoge sperren die Tasten
      const ros = UI.modal === 'kampf';
      if (e.target.tagName === 'INPUT' || G.state !== 'game' || (UI.modal && !ros) || UI.dialogOpen() || G.placing || e.ctrlKey || e.metaKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'l' && active(Sim.S)) { toggleAlarm(); if (ros) document.getElementById('modal-box').innerHTML = rosterHTML(Sim.S, true); }
      else if (ros) return;
      else if (k === 'escape' && pMode) cancelPatrol();
      else if (k === 'p' && (pMode || selIds().length)) { if (pMode) finishPatrol(); else startPatrol(); }
      else if (k === 'g' && kf.wehr().length) selectAll();
      else if (k === 'h' && selIds().length) { kf.order(selIds(), { hold: true }); Sound.play('click'); }
    });
    window.addEventListener('keyup', e => { if (e.key === 'Shift') shiftDown = false; });
    window.addEventListener('blur', () => { shiftDown = false; });
  }

  return { wolf, selectAll, wehrSel, selIds, models: MODELS, stage, GATE, bakedLeaves };
})();
