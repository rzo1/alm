// ---------------------------------------------------------------------------
// KOMFORT (Darstellung): Modelle für Wetterhahn und Dorfplatz, Flammen, Glut, Funken und Rauch,
// warmes Feuerlicht, Klänge (Wetterglocke, Knistern), Infofenster (Kapelle, Stall, Wetterhahn, Feuerstelle).
// Logik und öffentliche API: 21_komfort.js (Sim.komfort).
// ---------------------------------------------------------------------------
(() => {
  const K = Sim.komfort;

  // -------------------------------- Modelle ----------------------------------
  // Wetterhahn: Pfahl in der Gebäudemitte; Pfeil und Gockel liegen in einem eigenen Material-Teil, damit sie sich im Wind drehen lassen
  Models.B.wetterhahn = b => {
    const M = Models.M; if (!M.kfvane) M.kfvane = M.metal.clone();
    b.box('stone', 1.1, 2.9, 1.1, 0, -2.6, 0, { c: 0x9c978d }); b.box('stone', 0.8, 0.22, 0.8, 0, 0.3, 0, { c: 0x8a857c });
    b.cyl('wood', 0.085, 0.12, 4.1, 0, 0.3, 0, { c: 0x5a4330, seg: 8 });
    for (const [x, z] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) b.beam('wood', [x, 0.5, z], [0, 1.5, 0], 0.07, { c: 0x4a3524 });
    // Windrose mit den vier Himmelsrichtungen
    b.cyl('metal', 0.035, 0.035, 0.5, 0, 4.4, 0, { c: 0x2a2a2c, seg: 6 });
    b.box('metal', 1.3, 0.04, 0.04, 0, 3.95, 0, { c: 0x2a2a2c }); b.box('metal', 0.04, 0.04, 1.3, 0, 3.95, 0, { c: 0x2a2a2c });
    for (const [x, z] of [[0.65, 0], [-0.65, 0], [0, -0.65]]) b.ball('metal', 0.07, x, 3.97, z, { c: 0xc9a23a, detail: 0 });
    b.add('metal', new THREE.ConeGeometry(0.09, 0.22, 4), { x: 0, y: 3.97, z: 0.7, rx: Math.PI / 2, c: 0xb5302a });
    b.ball('metal', 0.09, 0, 4.4, 0, { c: 0xc9a23a, detail: 1 });
    // drehbarer Teil: Pfeil mit Gockel (flach wie aus Blech geschnitten)
    const v = 'kfvane', gold = 0xd8b24a, y = 4.9, s = 1.5;
    b.box(v, 0.04, 0.04, 1.5 * s, 0, y - 0.02, 0, { c: 0x3a3a3c });
    b.add(v, new THREE.ConeGeometry(0.11 * s, 0.3 * s, 4), { x: 0, y, z: 0.85 * s, rx: Math.PI / 2, sx: 0.35, c: gold });
    b.box(v, 0.035, 0.3 * s, 0.34 * s, 0, y - 0.15 * s, -0.72 * s, { c: gold });
    b.box(v, 0.035, 0.22 * s, 0.035, 0, y, 0.05 * s, { c: 0x3a3a3c });
    b.ball(v, 0.2 * s, 0, y + 0.36 * s, 0.05 * s, { sx: 0.16, sy: 0.85, sz: 1.25, c: gold, detail: 1 });
    b.ball(v, 0.11 * s, 0, y + 0.62 * s, 0.25 * s, { sx: 0.2, sy: 1.25, c: gold, detail: 1 });
    b.ball(v, 0.085 * s, 0, y + 0.79 * s, 0.29 * s, { sx: 0.25, c: gold, detail: 1 });
    b.add(v, new THREE.ConeGeometry(0.035 * s, 0.12 * s, 4), { x: 0, y: y + 0.78 * s, z: 0.41 * s, rx: Math.PI / 2, sx: 0.4, c: 0xc17a3a });
    for (let i = 0; i < 3; i++) b.box(v, 0.035, 0.09 * s, 0.06 * s, 0, y + 0.85 * s, (0.22 + i * 0.06) * s, { c: 0xb5302a });
    b.box(v, 0.035, 0.07 * s, 0.05 * s, 0, y + 0.66 * s, 0.36 * s, { c: 0xb5302a });
    for (let i = 0; i < 4; i++) b.beam(v, [0, y + 0.42 * s, -0.12 * s], [0, y + (0.62 + i * 0.1) * s, (-0.5 + i * 0.06) * s], 0.07 * s, { c: i % 2 ? gold : 0xc17a3a, t2: 0.035 });
  };
  // Dorfplatz: liegt offen im Gelände (wie die Weide), deshalb folgt jedes Teil der Höhe hAt
  Models.B.feuerstelle = (b, hAt) => {
    const B = K.BENCH, y0 = hAt(0, 0);
    b.cyl('plain', 0.95, 1.0, 0.1, 0, y0 - 0.03, 0, { c: 0x2b2622, seg: 14 });
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; b.ball('stone', 0.22 + (i % 3) * 0.03, Math.sin(a) * 0.95, y0 + 0.1, Math.cos(a) * 0.95, { sy: 0.75, c: i % 2 ? 0x8a857c : 0x77726a, detail: 0, ry: i }); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; b.beam('wood', [Math.sin(a) * 0.62, y0 + 0.05, Math.cos(a) * 0.62], [Math.sin(a + 2.6) * 0.1, y0 + 0.95, Math.cos(a + 2.6) * 0.1], 0.15, { c: i % 2 ? 0x3a2a1e : 0x4a3524 }); }
    b.ball('plain', 0.45, 0, y0 + 0.08, 0, { sy: 0.3, c: 0x1c1815, detail: 1 });
    // vier Bänke aus halbierten Stämmen
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2, x = Math.sin(a) * B.r, z = Math.cos(a) * B.r;
      b.at(x, hAt(x, z), z, a, () => {
        b.box('wood', 2.1, 0.16, 0.5, 0, 0.3, 0, { c: 0x8a6a48 }); b.box('wood', 2.1, 0.06, 0.44, 0, 0.24, 0, { c: 0x5a4330 });
        for (const sx of [-0.75, 0.75]) b.cyl('wood', 0.2, 0.22, 0.6, sx, -0.3, 0, { c: 0x6b4c30, seg: 8 });
      });
    }
    // Brennholz und Hackstock
    const wx = -3.0, wz = -0.2;
    b.woodpile(wx, hAt(wx, wz), wz, Math.PI / 2, 6, 0.5);
    b.cyl('wood', 0.3, 0.34, 0.45, 2.95, hAt(2.95, 0.3) - 0.05, 0.3, { c: 0x8a6a48, seg: 9 });
    b.beam('wood', [2.95, hAt(2.95, 0.3) + 0.4, 0.3], [3.3, hAt(2.95, 0.3) + 0.95, 0.15], 0.05, { c: 0x6b4c30 });
    b.box('metal', 0.05, 0.22, 0.18, 2.98, hAt(2.95, 0.3) + 0.38, 0.3, { c: 0x6a6d72, rz: 0.5 });
    // zwei Fackelpfähle am Zugang
    for (const sx of [-1, 1]) { const px = sx * 1.7, pz = 3.2, py = hAt(px, pz); b.cyl('wood', 0.06, 0.08, 1.7, px, py - 0.2, pz, { c: 0x4a3524, seg: 6 }); b.cyl('metal', 0.1, 0.07, 0.16, px, py + 1.5, pz, { c: 0x2a2a2c, seg: 6 }); }
  };

  // --------------------------------- Klänge ----------------------------------
  Sound.FX.knistern = (k = 1) => {
    const { noise, now } = Sound.kit, t = now(), n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) noise(t + Math.random() * 0.3, 0.012 + Math.random() * 0.03, 'bandpass', 1600 + Math.random() * 3800, 3, (0.1 + Math.random() * 0.22) * k);
    if (Math.random() < 0.4) noise(t, 0.6, 'lowpass', 340 + Math.random() * 120, 0.7, 0.07 * k, undefined, { a: 0.2 });
  };
  Sound.FX.zunder = (k = 1) => { const { noise, now } = Sound.kit, t = now(); noise(t, 0.9, 'lowpass', 300, 0.6, 0.3 * k, undefined, { to: 1400, a: 0.25 }); Sound.FX.knistern(k); };
  Sound.FX.wetterglocke = () => {
    const { tone, now, sfx } = Sound.kit, t = now();
    for (let i = 0; i < 5; i++) [[1, 1], [2.4, 0.5], [3.9, 0.28], [5.2, 0.15]].forEach(([m, a]) => tone('sine', 523 * m, t + i * 0.46, 0.004, 1.9 / Math.sqrt(m), 0.15 * a, sfx, { rev: true }));
  };
  Sound.FX.wetterhahn = (k = 1) => { const { tone, now, sfx } = Sound.kit, t = now(); for (let i = 0; i < 3; i++) tone('sawtooth', 950 + i * 130, t + i * 0.16, 0.02, 0.12, 0.035 * k, sfx, { to: 1500 + i * 90, rev: true }); };
  Bus.on('komfort:ring', () => Sound.play('wetterglocke'));
  Bus.on('komfort:auto', (b, on, why) => { if (on && why === 'wetter') for (const w of Sim.builtOf('wetterhahn')) Sound.playAt('wetterhahn', w.x, w.z, 160); if (why === 'nacht') Sound.playAt('bell', b.x, b.z, 130, 440); });
  Bus.on('fire:lit', b => Sound.playAt('zunder', b.x, b.z, 110));

  // ------------------------------ Feuer und Licht ------------------------------
  const fx = new Map();   // Gebäude-Id → { g, flames, t, acc… } – nur für Feuerstellen, die schon einmal gebrannt haben
  const LIGHTS = 2, lights = [], near = [];
  let flameGeo, flameMat, coreMat, emberGeo, emberMat, dirt = true, crackleT = 0;
  function makeFire(b) {
    if (!flameGeo) {
      flameGeo = new THREE.ConeGeometry(0.34, 1.15, 7, 1, true); flameGeo.translate(0, 0.575, 0);
      const mat = (r, g, bl, o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, bl), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      flameMat = mat(2.6, 0.75, 0.12, 0.8); coreMat = mat(3.2, 2.0, 0.6, 0.9); emberMat = mat(2.4, 0.5, 0.08, 1);
      emberGeo = new THREE.CircleGeometry(0.62, 12); emberGeo.rotateX(-Math.PI / 2);
    }
    const g = new THREE.Group(), flames = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(flameGeo, i === 3 ? coreMat : flameMat), a = i / 3 * TAU;
      m.position.set(i === 3 ? 0 : Math.sin(a) * 0.2, 0.12, i === 3 ? 0 : Math.cos(a) * 0.2); m.userData.s = i === 3 ? 0.62 : 0.85 + i * 0.12; m.userData.p = i * 1.7;
      m.renderOrder = 3; g.add(m); flames.push(m);
    }
    const ember = new THREE.Mesh(emberGeo, emberMat); ember.position.y = 0.16; ember.renderOrder = 3; g.add(ember);
    g.position.set(b.x, Terrain.h(b.x, b.z), b.z); g.visible = false; Gfx.scene.add(g);
    const o = { g, flames, on: 0, aF: 0, aS: 0, aR: 0, y: g.position.y }; fx.set(b.id, o); return o;
  }
  function clearFires() { for (const o of fx.values()) Gfx.scene.remove(o.g); fx.clear(); }
  Gfx.hooks.reset.push(() => {
    clearFires(); dirt = true;
    // feste Zahl an Punktlichtern (immer in der Szene, sonst unsichtbar dunkel) – so müssen die Materialien nie neu übersetzt werden
    while (lights.length < LIGHTS) { const l = new THREE.PointLight(0xff8a3c, 0, 30, 1.7); l.position.set(0, -50, 0); Gfx.scene.add(l); lights.push(l); }
  });
  Bus.on('building:add', b => { if (b.type === 'feuerstelle') dirt = true; });
  Bus.on('building:remove', b => { const o = fx.get(b.id); if (o) { Gfx.scene.remove(o.g); fx.delete(b.id); } dirt = true; });

  Gfx.hooks.update.push((S, dt, night) => {
    const time = GfxCore.U.uTime.value, cam = Gfx.Cam, wind = S.weather.wind;
    near.length = 0;
    for (const b of S.buildings) {
      if (b.type === 'wetterhahn') { turnVane(b, S, time, dt); continue; }
      if (b.type !== 'feuerstelle') continue;
      let o = fx.get(b.id);
      if (!o) { if (b.lit !== true) continue; o = makeFire(b); }
      o.on = clamp(o.on + (b.lit === true ? dt * 0.9 : -dt * 1.6), 0, 1);
      o.g.visible = o.on > 0.01;
      if (!o.g.visible) continue;
      const k = o.on;
      for (const m of o.flames) {
        const p = m.userData.p, s = m.userData.s * k;
        m.scale.set(s * (0.9 + Math.sin(time * 13 + p) * 0.12), s * (0.95 + Math.sin(time * 9.1 + p * 2) * 0.22 + Math.sin(time * 21.7 + p) * 0.1), s * (0.9 + Math.cos(time * 11 + p) * 0.12));
        m.rotation.y = time * (1.4 + p * 0.2); m.rotation.z = Math.sin(time * 6.3 + p) * 0.1 + wind * 0.03;
      }
      near.push(b);
      if (b.lit !== true) continue;
      // Partikel: Flammenzungen, Funken, Rauch (nur in Kameranähe, damit der Vorrat für alle reicht)
      const d = Math.hypot(b.x - cam.x, b.z - cam.z); if (d > cam.dist * 1.6 + 60) continue;
      const y = o.y;
      o.aF += dt * 16; o.aS += dt * 5; o.aR += dt * 3.2;
      while (o.aF >= 1) { o.aF--; const a = Math.random() * TAU, r = Math.random() * 0.3; Gfx.emit(b.x + Math.sin(a) * r, y + 0.25 + Math.random() * 0.3, b.z + Math.cos(a) * r, { life: 0.45 + Math.random() * 0.4, vx: (Math.random() - 0.5) * 0.4, vy: 1.6 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 0.4, s0: 0.55, s1: 0.12, a: 0.75, r: 30, g: 11 + Math.random() * 6, b: 2, wind: 0.3 }); }
      while (o.aS >= 1) { o.aS--; Gfx.emit(b.x + (Math.random() - 0.5) * 0.5, y + 0.7, b.z + (Math.random() - 0.5) * 0.5, { life: 1.2 + Math.random() * 1.6, vx: (Math.random() - 0.5) * 1.1, vy: 1.8 + Math.random() * 2.2, vz: (Math.random() - 0.5) * 1.1, s0: 0.09, s1: 0.04, a: 1, r: 60, g: 26, b: 5, drag: 0.5, wind: 1.2 }); }
      while (o.aR >= 1) { o.aR--; Gfx.smoke(b.x, y + 1.5, b.z, 0.55); }
    }
    // Licht: die wenigen Lichter wandern zu den Feuern nächst der Kamera
    if (near.length > LIGHTS) near.sort((p, q) => Math.hypot(p.x - cam.x, p.z - cam.z) - Math.hypot(q.x - cam.x, q.z - cam.z));
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i], b = near[i], o = b && fx.get(b.id);
      if (!o) { l.intensity = 0; continue; }
      l.position.set(b.x + Math.sin(time * 7.3 + i) * 0.12, o.y + 1.5, b.z + Math.cos(time * 5.9 + i) * 0.12);
      l.intensity = 105 * o.on * (0.25 + 0.75 * clamp(night * 1.6, 0, 1)) * (0.86 + Math.sin(time * 9.3 + i * 2) * 0.08 + Math.sin(time * 23.7 + i) * 0.06);
    }
    // Knistern am nächstgelegenen Feuer
    crackleT -= dt;
    if (crackleT <= 0) { crackleT = 0.12 + Math.random() * 0.4; const b = near[0]; if (b && b.lit === true) Sound.playAt('knistern', b.x, b.z, 75); }
    // Wer auf der Bank sitzt, sitzt auch so (weicher Übergang aus der und in die normale Haltung)
    for (const a of S.agents) {
      const h = Gfx.agentObj(a.id); if (!h) continue;
      const sit = a.status === 'Sitzt am Feuer' && a.anim === 'idle';
      if (!sit && !(h.kfSit > 0)) continue;
      h.kfSit = clamp((h.kfSit || 0) + (sit ? dt * 3.5 : -dt * 5), 0, 1);
      const s = h.kfSit, warm = Math.sin(time * 1.7 + a.id) * 0.08;
      h.legL.rotation.x = lerp(h.legL.rotation.x, -1.4, s); h.legR.rotation.x = lerp(h.legR.rotation.x, -1.4, s);
      h.body.position.y = lerp(h.body.position.y, -0.38, s); h.body.rotation.x = lerp(h.body.rotation.x, 0.12, s);
      h.armL.rotation.x = lerp(h.armL.rotation.x, -1.0 + warm, s); h.armR.rotation.x = lerp(h.armR.rotation.x, -1.0 - warm, s);
    }
    // festgetretener Platz ums Feuer (nach jedem Neuaufbau der Bodenmaske)
    if (dirt) { dirt = false; for (const b of S.buildings) if (b.type === 'feuerstelle') stampPlace(b); }
  });
  function stampPlace(b) {
    for (let i = 0; i < 12; i++) GfxWorld.trample(b.x, b.z);
    for (let r = 1.2; r < 3.4; r += 0.9) for (let a = 0; a < TAU; a += 0.9 / r) for (let i = 0; i < 6; i++) GfxWorld.trample(b.x + Math.sin(a) * r, b.z + Math.cos(a) * r);
  }
  // Der Gockel zeigt in den Wind; zieht ein Gewitter auf, dreht er sich zum Hausberg und zittert
  function turnVane(b, S, time, dt) {
    const o = Gfx.buildingObj(b.id); if (!o) return;
    if (o.kfVane === undefined) o.kfVane = o.g.children.find(m => m.material === Models.M.kfvane) || null;
    if (!o.kfVane) return;
    const w = S.weather, bad = w.type === 'brewing' || w.type === 'storm';
    const want = (bad ? 2.5 : w.type === 'rain' ? 1.5 : 0.5) + Math.sin(time * 0.7 + b.id) * 0.12 * w.wind + Math.sin(time * (bad ? 9 : 2.3) + b.id) * (bad ? 0.14 : 0.04) * w.wind;
    o.kfAng = angLerp(o.kfAng === undefined ? want : o.kfAng, want, Math.min(1, dt * 1.2));
    o.kfVane.rotation.y = o.kfAng - o.g.rotation.y;
  }

  // ------------------------------- Infofenster --------------------------------
  const chain = (type, fn) => { const prev = UI.ext.info[type]; UI.ext.info[type] = (b, S) => (prev ? prev(b, S) || '' : '') + (fn(b, S) || ''); };
  chain('kapelle', (b, S) => {
    const r = K.ringState(), ok = Sim.usable(b);
    return `<div class="row"><span>Wetterglocke</span><b>${r.in} / ${r.cows} Kühe im Stall</b></div>
      <div class="row"><button class="btn gold" style="flex:1" data-act="kfringin" ${ok && r.canIn ? '' : 'disabled'}>Alle in den Stall</button><button class="btn" style="flex:1" data-act="kfringout" ${ok && r.canOut ? '' : 'disabled'}>Alle auf die Weide</button></div>
      <div class="hint">${r.cows ? 'Die Wetterglocke ruft die Kühe aller Ställe auf einmal.' : 'Noch sind keine Kühe auf der Alm.'}${K.hasVane() ? ' Bei Gewitter treiben die Hirten dank Wetterhahn von selbst ein.' : S.unlocked.includes('wetterhahn') ? ' Ein Wetterhahn nimmt dir das bei Gewitter ab.' : ''}</div>`;
  });
  chain('stall', (b, S) => {
    if (b.shelter) return '';
    const why = K.autoIn(b.id);
    return why === 'wetter' ? '<div class="status">Der Wetterhahn warnt: Der Hirte hält die Kühe im Stall, bis das Gewitter vorbei ist.</div>'
      : why === 'nacht' ? '<div class="status">Nachtruhe: Der Hirte lässt die Kühe am Morgen wieder auf die Weide.</div>' : '';
  });
  chain('wetterhahn', (b, S) => {
    const w = S.weather.type, bad = w === 'brewing' || w === 'storm', n = S.buildings.filter(q => q.type === 'stall' && q.prog >= 1 && q.worker).length;
    return `<div class="row"><span>Wetter</span><b>${WEATHER[w].name}</b></div><div class="status${bad ? ' bad' : ''}">${!Sim.usable(b) ? 'Verbogen – der Gockel zeigt nichts mehr an.' : bad ? 'Der Gockel zeigt zum Hausberg – die Hirten treiben ein!' : 'Der Gockel dreht sich ruhig im Wind.'}</div>
      <div class="hint">${n ? `Gilt für alle Ställe mit Hirte (derzeit ${n}).` : 'Wirkt nur bei Ställen mit Hirte.'} Kühe, die du selbst eingesperrt hast, bleiben drin, bis du sie wieder auslässt.</div>`;
  });
  chain('feuerstelle', (b, S) => {
    const on = b.on !== false, night = Sim.isNight(), n = S.agents.filter(a => a.duty && a.duty.k === 'feuer' && a.duty.f === b.id).length;
    const st = !Sim.usable(b) ? ['Beschädigt – hier brennt nichts.', 1] : b.lit ? ['Das Feuer brennt.', 0] : !on ? ['Ausgeschaltet – heute bleibt es dunkel.', 0] : night ? ['Kein Holz – es fehlen Bretter!', 1] : ['Wird bei Einbruch der Nacht entzündet.', 0];
    return `<div class="row"><span>Feuer</span><div class="seg"><button class="${on ? 'on' : ''}" data-act="kffireon">An</button><button class="${on ? '' : 'on'}" data-act="kffireoff">Aus</button></div></div>
      <div class="status${st[1] ? ' bad' : ''}">${st[0]}</div>
      <div class="row"><span>${UI.ic('bretter')} Brennholz im Lager</span><b>${Math.floor(S.res.bretter)}</b></div>
      ${b.lit ? `<div class="row"><span>${UI.ic('pop')} Am Feuer</span><b>${n}</b></div>` : ''}
      <div class="hint">Eine Nacht kostet etwa drei Bretter und hebt „Feiern“. „Aus“ spart Holz.</div>`;
  });
  UI.ext.act.kfringin = () => { if (!K.ringAll(true)) Sound.play('error'); };
  UI.ext.act.kfringout = () => { if (!K.ringAll(false)) Sound.play('error'); };
  UI.ext.act.kffireon = sel => K.setFire(sel.ref.id, true);
  UI.ext.act.kffireoff = sel => K.setFire(sel.ref.id, false);
})();
