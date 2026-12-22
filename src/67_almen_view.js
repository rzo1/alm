// ---------------------------------------------------------------------------
// ALMEN – DARSTELLUNG: Modelle für Brücke und Almhütte, Einzugskreise in der Bauvorschau,
// Infofenster-Zusätze für Almhaus/Almhütte/Brücke, Leute und Vieh auf dem Brückenbelag.
// ---------------------------------------------------------------------------
(() => {
  // Holzsteg entlang der lokalen x-Achse; die Enden liegen auf den Ufern auf (hAt = Gelände relativ zur Gebäudebasis)
  Models.B.bruecke = (b, hAt) => {
    const L = BUILDINGS.bruecke.size[0], W = 3, D = Sim.almen.DECK, AR = Sim.almen.ARCH, ya = hAt(-L / 2, 0) + D, yb = hAt(L / 2, 0) + D;
    const top = x => lerp(ya, yb, (x + L / 2) / L) + AR * (1 - 4 * x * x / (L * L));   // Oberkante des Belags (wie Sim.almen.deckY)
    // Widerlager aus Stein an beiden Ufern, Rampenbohlen ins Gelände
    for (const s of [-1, 1]) {
      const x = s * (L / 2 - 0.5), y = top(s * L / 2);
      b.box('stone', 1.3, 2.4, W + 0.7, x, y - 2.55, 0, { c: 0x9c978d });
      const gx = s * (L / 2 + 1.5);
      b.beam('wood', [s * L / 2, y - 0.05, 0], [gx, hAt(gx, 0) - 0.02, 0], 0.09, { c: 0x8a6a48, t2: W });
    }
    // Joche im Bachbett
    for (const x of [-2.6, 2.6]) {
      for (const z of [-1.15, 1.15]) { const g = hAt(x, z) - 0.8; b.cyl('wood', 0.15, 0.17, top(x) - 0.3 - g, x, g, z, { c: 0x4a3524, seg: 7 }); }
      b.box('wood', 0.2, 0.2, W + 0.2, x, top(x) - 0.52, 0, { c: 0x4a3524 });
      b.beam('wood', [x, top(x) - 0.55, -1.15], [x, Math.max(hAt(x, 1.15) + 0.1, top(x) - 1.7), 1.15], 0.09, { c: 0x5a4330 });
    }
    // Längsträger, Bohlen, Geländer – in Abschnitten, damit die Wölbung mitgeht
    const N = 6;
    for (let i = 0; i < N; i++) {
      const x0 = -L / 2 + i * L / N, x1 = x0 + L / N;
      for (const z of [-1.1, 1.1]) b.beam('wood', [x0, top(x0) - 0.26, z], [x1, top(x1) - 0.26, z], 0.3, { c: 0x4f3826, t2: 0.24 });
    }
    const P = 24;
    for (let i = 0; i < P; i++) {
      const x = -L / 2 + (i + 0.5) * L / P, sl = Math.atan2(top(x + 0.3) - top(x - 0.3), 0.6);
      b.box('wood', L / P - 0.05, 0.09, W, x, top(x) - 0.09, 0, { rz: sl, c: i % 3 === 0 ? 0xa5804f : i % 3 === 1 ? 0x93703f : 0x9c7846 });
    }
    const posts = 7, px = i => -L / 2 + 0.35 + i * (L - 0.7) / (posts - 1);
    for (const z of [-W / 2 + 0.08, W / 2 - 0.08]) for (let i = 0; i < posts; i++) {
      const x = px(i);
      b.box('wood', 0.14, 1.25, 0.14, x, top(x) - 0.2, z, { c: 0x5a4330 });
      if (i === posts - 1) continue;
      const x1 = px(i + 1);
      b.beam('wood', [x, top(x) + 1.0, z], [x1, top(x1) + 1.0, z], 0.1, { c: 0x6f553c, t2: 0.12 });
      b.beam('wood', [x, top(x) + 0.52, z], [x1, top(x1) + 0.52, z], 0.07, { c: 0x7d6044, t2: 0.06 });
    }
  };

  // Kleiner als das Almhaus: gemauerter Sockel, Blockbau darüber, Almglocke im Giebel und Fahnenmast
  Models.B.almhuette = b => {
    b.base(7.4, 5.4, 0.6);
    b.box('plaster', 7.0, 1.35, 5.0, 0, 0.6, 0, { c: 0xe9e2d2 });
    const r = b.house({ w: 7.0, d: 5.0, h: 1.15, y: 1.95, pitch: 1.75, ov: 1.0, wc: 0x8f6a45, rc: 0x5a5148, gc: 0x835f3d });
    for (const sx of [-1, 1]) b.box('wood', 0.26, 2.5, 0.26, sx * 3.42, 0.6, 2.42, { c: 0x4a3524 });
    b.door(1.7, 0.6, 2.5, 0, { h: 1.85, c: 0x4b3625 });
    b.window(-1.3, 1.9, 2.5, 0, { shutter: 0xa3242b, flowers: 0xf2c230 });
    b.window(0, 3.55, 2.52, 0, { w: 0.6, h: 0.6, shutter: 0xa3242b });
    b.window(3.5, 1.9, 0, Math.PI / 2, { shutter: 0xa3242b }); b.window(-3.5, 1.9, 0.3, -Math.PI / 2, { shutter: 0xa3242b, flowers: 0xf2c230 }); b.window(-1, 1.9, -2.5, Math.PI, { shutter: 0xa3242b });
    b.chimney(-1.9, r.roofAt(-1.9) - 0.45, -0.8, 1.4, { rate: 0.8 });
    b.stones(5, 6.4, 4.6, r.roofAt, 21);
    b.box('stone', 1.7, 0.3, 0.8, 1.7, 0.3, 2.95, { c: 0x8f8a80 }); b.box('stone', 2.0, 0.3, 0.7, 1.7, 0, 3.5, { c: 0x8f8a80 });
    // Almglocke am Firstbalken
    b.beam('wood', [0, r.ridge - 0.25, 2.3], [0, r.ridge - 0.25, 3.75], 0.16, { c: 0x4a3524 });
    b.box('metal', 0.04, 0.3, 0.04, 0, r.ridge - 0.6, 3.5, { c: 0x2a2a2c });
    b.cyl('metal', 0.14, 0.3, 0.42, 0, r.ridge - 1.0, 3.5, { c: 0xc9a23a, seg: 10 });
    // Fahnenmast (weiß-blau)
    b.cyl('wood', 0.05, 0.07, 7.2, -3.75, -0.4, 2.85, { c: 0xd9d2c0, seg: 6 });
    b.box('plain', 1.3, 0.36, 0.04, -3.05, 6.04, 2.85, { c: 0xf4f1e8 }); b.box('plain', 1.3, 0.36, 0.04, -3.05, 5.68, 2.85, { c: 0x3f77b8 });
    // Lager und Handelsplatz: Fässer, Kisten, Milchkannen, Bank
    b.barrel(-2.9, 0, 3.4); b.barrel(-2.25, 0, 3.6, 0.85);
    b.box('wood', 0.8, 0.6, 0.8, 3.4, 0, 3.4, { c: 0x8a6a45, ry: 0.3 }); b.box('wood', 0.65, 0.5, 0.65, 3.45, 0.6, 3.38, { c: 0x77583a, ry: -0.2 });
    b.milkcan(0.2, 0, 3.3); b.milkcan(-0.25, 0, 3.5);
    b.box('wood', 1.7, 0.08, 0.4, -1.3, 1.05, 2.78, { c: 0x5a3e28 }); b.box('wood', 0.1, 0.45, 0.4, -2.0, 0.6, 2.78, { c: 0x4a3323 }); b.box('wood', 0.1, 0.45, 0.4, -0.6, 0.6, 2.78, { c: 0x4a3323 });
    b.woodpile(3.72, 0.6, -0.7, Math.PI / 2, 6, 0.5);
  };

  // ------------------------------ Infofenster ------------------------------
  const almInfo = (b, S) => {
    const a = Sim.almen.list().find(q => q.hut === b.id); if (!a) return '';
    return UI.seite('alm', almRows(a, S));
  };
  const almRows = (a, S) => {
    let h = `<div class="row"><span>Alm</span><b>${a.name}</b></div>
      <div class="row"><span>Hauptgebäude</span><b>${a.main} / ${a.mainMax}</b></div>
      <div class="row"><span>Weiden</span><b>${a.pastures} / ${a.pastureMax}</b></div>`;
    if (a.main > a.mainMax) h += `<div class="status bad">Mehr Gebäude, als eine Alm trägt – Bestehendes bleibt, Neues ist gesperrt.</div>`;
    // Die Almhütte ist Lagerstelle wie das Almhaus: gemeinsamer Vorrat, und gehandelt wird auch von hier aus (der Händler selbst steht am Almhaus)
    if (!a.home) {
      if (S.mode === 'endless') { const m = Sim.marketIn(); h += `<div class="row"><span>Nächster Markttag</span><b>${S.trader ? 'heute' : m < 0 ? 'erst nach dem Winter' : m === 0 ? 'heute' : m === 1 ? 'morgen' : 'in ' + m + ' Tagen'}</b></div>`; }
      if (S.trader && S.trader.state === 'waiting') h += `<button class="btn gold wide" data-act="trade">${UI.ic('taler')} Handeln (der Händler steht am Almhaus)</button>`;
      h += `<div class="hint">Lagerstelle der ${a.name}: Sennerin, Köchin und Eiersammler holen und bringen ihre Ware hier statt drüben am Almhaus – der Vorrat ist für alle Almen derselbe.</div>`;
    }
    const second = Sim.almen.list().length > 1, hint = Sim.almen.foundHint();
    h += `<div class="hint">Gebaut wird nur im Umkreis von ${a.radius} m um ${a.home ? 'das Almhaus' : 'die Almhütte'}. Brücken und andere Kleinbauten zählen nicht mit.${
      second ? '' : hint ? (hint === 'Erst eine Brücke über den Bach bauen' ? ' Für eine zweite Alm: eine Brücke über den Bach schlagen und drüben eine Almhütte bauen.' : '') : ' Am anderen Ufer ist Platz für eine zweite Alm – baue dort eine Almhütte.'}</div>`;
    return h;
  };
  UI.ext.info.almhaus = almInfo;
  UI.ext.info.almhuette = almInfo;
  UI.ext.info.bruecke = (b, S) => {
    const ok = Sim.usable(b), over = Sim.almen.list().some(a => !a.home && a.hut);
    return `<div class="status${ok ? '' : ' bad'}">${ok ? 'Der Weg ans andere Ufer ist frei.' : 'Beschädigt – hinüber geht es nur durchs Wasser.'}</div>
      <div class="hint">${over ? 'Ohne Brücke lässt sich drüben nichts Neues bauen.' : 'Drüben lässt sich jetzt mit einer Almhütte eine zweite Alm gründen.'}</div>`;
  };
  Bus.on('alm:founded', (a, first) => { const S = Sim.S; if (first && S && S.t > 0 && S.mode !== 'menu') { Sound.play('chapel'); if (UI.refresh) UI.refresh(); } });

  // ---------------------- Einzugskreise in der Bauvorschau -----------------
  // Ein schmales Band am Boden je Alm, nur auf dem eigenen Ufer; rot, wenn die Alm für das gewählte Gebäude voll ist.
  let rings = [], ringKey = null, mats = null, colT = 0;
  function ringMesh(a) {
    const N = 160, R = a.radius, pos = [], site = Sim.almen.SITES.find(s => s.id === a.site);
    const pt = (ang, r) => { const x = a.x + Math.sin(ang) * r, z = a.z + Math.cos(ang) * r; return [x, Terrain.h(x, z) + 0.4, z]; };
    for (let i = 0; i < N; i++) {
      const a0 = i / N * TAU, a1 = (i + 1) / N * TAU, m = pt((a0 + a1) / 2, R);
      if (!Terrain.inPlay(m[0], m[2]) || Terrain.isWater(m[0], m[2]) || (site && !site.has(m[0], m[2]))) continue;
      if (i % 4 === 3) continue;   // gestrichelt
      const p0 = pt(a0, R - 0.35), p1 = pt(a0, R + 0.35), p2 = pt(a1, R - 0.35), p3 = pt(a1, R + 0.35);
      pos.push(...p0, ...p1, ...p2, ...p2, ...p1, ...p3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(g, mats.ok); m.frustumCulled = false; m.renderOrder = 7; m.visible = false;
    return m;
  }
  function clearRings() { for (const r of rings) { Gfx.scene.remove(r.m); r.m.geometry.dispose(); } rings = []; ringKey = null; }
  Gfx.hooks.reset.push(clearRings);
  Gfx.hooks.update.push((S, dt) => {
    let p = null; try { p = Game.placing; } catch (e) { /* Game entsteht erst nach dem ersten Bild */ }
    const show = !!p && !!S.almen && S.mode !== 'menu';
    if (show) {
      const key = S.almen.map(a => a.hut ? `${a.id}:${a.x}:${a.z}` : '').join('|');
      if (key !== ringKey) {
        clearRings(); ringKey = key;
        if (!mats) { const mk = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }); mats = { ok: mk(new THREE.Color(1.1, 0.95, 0.6)), full: mk(new THREE.Color(1.2, 0.3, 0.2)) }; }
        for (const a of Sim.almen.list()) if (a.hut) { const m = ringMesh(a); Gfx.scene.add(m); rings.push({ id: a.id, m }); }
      }
      colT -= Gfx.uiDt;
      if (colT <= 0) {
        colT = 0.4;
        const k = Sim.almen.kindOf(p.type), all = Sim.almen.list();
        for (const r of rings) { const a = all.find(q => q.id === r.id); r.m.material = a && ((k === 'haupt' && a.main >= a.mainMax) || (k === 'weide' && a.pastures >= a.pastureMax) || !a.founded) ? mats.full : mats.ok; }
      }
    } else colT = 0;
    for (const r of rings) r.m.visible = show;
    // Auf der Brücke gehen Leute und Vieh über den Belag statt durchs Bachbett
    if (!S.buildings.some(b => b.type === 'bruecke')) return;
    for (const a of S.agents) { const y = Sim.almen.deckY(a.x, a.z); if (y !== null) { const o = Gfx.agentObj(a.id); if (o) o.root.position.y = y; } }
    for (const c of S.cows) { const y = Sim.almen.deckY(c.x, c.z); if (y !== null) { const o = Gfx.cowObj(c.id); if (o) { o.root.position.y = y; o.root.rotation.x = 0; } } }
  });
})();
