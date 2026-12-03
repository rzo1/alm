// ---------------------------------------------------------------------------
// STEIN (Darstellung): Modell des Steinbruchs, Steinmauer und Steintor, Block und Pickel der Steinbrecher, Symbol der Ware,
// Infofenster (Steinbruch; Wandstück: Abschnitt/Ring ausbauen), Almanach-Seite, Klänge. Logik: 2m_stein.js.
//
// Steinmauern zeichnet diese Datei gemeinsam (zwei InstancedMesh: Mauerarme mit Zinne, Pfeiler) – je Wandstück ein Pfeiler in der
// Zellenmitte und ein Arm zu jedem Nachbarn (Wand oder Tor, Holz oder Stein); so schließen Linien und Ecken lückenlos, und der
// Mischzustand stößt sauber an die Stämme der Palisade (63_kampf_view.js zeichnet nur noch die hölzernen Stücke). Während des
// Ausbaus wächst der Stein zwischen den Stämmen hoch; ist das Stück fertig, verschwinden die Stämme.
// ---------------------------------------------------------------------------
(() => {
  const C = BALANCE.stein, st = Sim.stein;
  const GREY = 0xa9a49a, DARK = 0x8a857c, LITE = 0xc3beb3, WOODC = 0x7a5a3c, WOODD = 0x5a4330;
  const WALL_H = 2.45, WALL_T = 0.78, MERLON = 0.5;   // Mauerhöhe bis zum Wehrgang, Dicke, Höhe der Zinnen

  // ------------------------------ Steinbruch --------------------------------
  // Hinten die angebrochene Felswand mit Abbaustufen, links ein Schutzdach fürs Werkzeug, davor Dreibein mit Flaschenzug,
  // behauene Blöcke auf dem Stapel und der Werkstein auf dem Bock. Eingang (Lagerplatz) vorn.
  // Fels ist glatter, kantiger Stein ohne Mauerfugen (Material 'plain' wie die Felsblöcke der Landschaft); behauene Blöcke sind heller.
  const ROCK = [0x74726d, 0x807d77, 0x6a6863, 0x8a8780], CUT = [0xa8a398, 0xb3aea2, 0x9c978c];
  const lump = (b, r, x, y, z, s, sy, sz) => b.ball('plain', s, x, y, z, { sx: 1, sy, sz: sz || 1, c: ROCK[Math.floor(r() * ROCK.length)], detail: 1, ry: r() * 3, rx: (r() - 0.5) * 0.5 });
  const block = (b, x, y, z, w, h, d, c, ry) => b.box('plain', w, h, d, x, y, z, { c, ry: ry || 0 });
  Models.B.steinbruch = (b, hAt) => {
    const r = mulberry32(41); hAt(0, 0);   // folgt dem Gelände selbst: keine gemauerte Terrasse unter dem Bruch
    // Felsnase hinten: große Brocken, in der Mitte am höchsten
    for (const [x, z, s, sy] of [[-2.6, -1.9, 1.25, 1.2], [-1.3, -2.2, 1.5, 1.45], [0.2, -2.3, 1.7, 1.6], [1.7, -2.1, 1.45, 1.35], [2.8, -1.7, 1.1, 1.1], [-0.6, -1.3, 1.1, 0.9], [1.0, -1.25, 1.0, 0.8], [-3.1, -0.8, 0.8, 0.8], [3.2, -0.6, 0.7, 0.75]])
      lump(b, r, x, s * sy * 0.35, z, s, sy, 0.85 + r() * 0.3);
    // Abbaustufen: kantig herausgebrochene Bänke mit heller, frischer Bruchfläche
    for (const [x, y, z, w, h, d, ry] of [[-0.9, -0.5, -0.75, 2.3, 1.2, 1.1, 0.04], [1.25, -0.5, -0.8, 1.9, 0.95, 1.0, -0.06], [-0.2, 0.7, -1.35, 2.0, 0.85, 0.9, -0.03], [1.5, 0.45, -1.4, 1.3, 0.8, 0.8, 0.08], [0.5, 1.5, -1.9, 1.5, 0.7, 0.7, 0.05]])
      block(b, x, y, z, w, h, d, CUT[Math.floor(r() * 3)], ry);
    for (const x of [-0.5, -0.1, 0.3]) b.box('metal', 0.05, 0.24, 0.05, x, 1.5, -1.2, { c: 0x4a4c50, rz: 0.2 });   // Keile in der Bank
    // Schutzdach links vorn: vier Pfosten, Pultdach, Werkzeug an der Rückwand, Werkbank
    b.at(-2.25, 0, 1.6, 0, () => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', 0.16, sz < 0 ? 2.9 : 2.4, 0.16, sx * 1.0, -0.6, sz * 0.85, { c: WOODD });
      b.add('roof', new THREE.BoxGeometry(2.6, 0.12, 2.5), { x: 0, y: 2.0, z: 0, rx: 0.2, c: 0x5f564d });
      b.box('wood', 2.1, 1.3, 0.08, 0, 0.5, -0.86, { c: WOODC });
      b.beam('wood', [-0.6, 0.0, -0.7], [-0.45, 1.5, -0.8], 0.05, { c: 0x8a6a48 }); b.box('metal', 0.5, 0.07, 0.07, -0.45, 1.46, -0.78, { c: 0x55585d, rz: 0.15 });   // Pickel
      b.beam('wood', [0.2, 0.0, -0.7], [0.3, 1.3, -0.8], 0.05, { c: 0x8a6a48 }); b.box('metal', 0.2, 0.26, 0.2, 0.3, 1.2, -0.78, { c: 0x55585d });                 // Schlägel
      b.box('wood', 1.3, 0.08, 0.5, 0.2, 0.7, 0.1, { c: 0x8a6a48 }); for (const x of [-0.3, 0.7]) b.box('wood', 0.1, 1.2, 0.4, x, -0.5, 0.1, { c: WOODD });
    });
    // Dreibein mit Flaschenzug und hängendem Block
    b.at(0.75, 0, 1.0, 0, () => {
      const top = [0, 3.1, 0];
      for (const [x, z] of [[-0.95, 0.75], [0.95, 0.75], [0, -1.0]]) b.beam('wood', [x, -0.6, z], top, 0.13, { c: WOODC });
      b.box('metal', 0.14, 0.2, 0.14, 0, 2.86, 0, { c: 0x3a3c40 }); b.box('plain', 0.03, 1.55, 0.03, 0, 1.3, 0, { c: 0xcbbf9c });
      block(b, 0, 0.78, 0, 0.72, 0.5, 0.5, CUT[1], 0.35); b.box('plain', 0.76, 0.04, 0.05, 0, 1.0, 0, { c: 0x7a6a4a, ry: 0.35 });
    });
    // Stapel behauener Blöcke rechts vorn, Werkstein auf dem Bock
    b.at(2.45, 0, 1.8, 0.08, () => { for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) block(b, (i - (2 - row) / 2) * 0.74, row ? row * 0.44 : -0.5, (row % 2) * 0.05, 0.7, row ? 0.42 : 0.92, 0.52, CUT[(i + row) % 3]); });
    b.at(0.9, 0, 2.6, -0.2, () => { for (const x of [-0.3, 0.3]) b.box('wood', 0.12, 0.85, 0.5, x, -0.5, 0, { c: WOODD }); block(b, 0, 0.35, 0, 0.8, 0.4, 0.5, CUT[1]); b.box('metal', 0.04, 0.2, 0.04, 0.15, 0.75, 0.05, { c: 0x4a4c50, rz: 0.5 }); });
    // Bruchschutt am Boden
    for (let i = 0; i < 14; i++) b.ball('plain', 0.13 + r() * 0.16, -3.0 + r() * 6.0, 0.02, -0.5 + r() * 2.2, { sy: 0.6, c: r() < 0.4 ? CUT[0] : ROCK[Math.floor(r() * 4)], detail: 0, ry: r() * 3 });
  };

  // ------------------------- Steinmauer und Steintor ------------------------
  // Einzelmodelle (Rückfall und Tor): ein gerades Mauerstück mit Zinnen; das Tor mit zwei Pfeilern, Sturz und beschlagenen Flügeln.
  const wallArm = b => { b.box('stone', 1.0, WALL_H + 0.9, WALL_T, 0.5, -0.9, 0, { c: GREY }); b.box('stone', 0.5, MERLON, WALL_T, 0.75, WALL_H, 0, { c: LITE }); };
  Models.LV.palisade = [b => { wallArm(b); b.at(0, 0, 0, Math.PI, () => wallArm(b)); }];
  Models.LV.tor = [b => {
    // Torbau: zwei kräftige Pfeiler, Sturz mit Schlussstein, Zinnen darüber – höher als die Mauer, damit das Tor von weitem zu erkennen ist
    for (const x of [-0.8, 0.8]) { b.box('stone', 0.42, 4.5, 1.0, x, -0.9, 0, { c: GREY }); b.box('stone', 0.5, 0.18, 1.08, x, 0.0, 0, { c: DARK }); b.box('stone', 0.5, 0.14, 1.08, x, 2.62, 0, { c: DARK }); }
    b.box('stone', 2.02, 0.6, 1.0, 0, 2.76, 0, { c: LITE }); b.box('stone', 0.4, 0.72, 1.06, 0, 2.72, 0, { c: DARK });
    b.box('stone', 2.1, 0.14, 1.1, 0, 3.36, 0, { c: DARK });
    for (const x of [-0.78, 0, 0.78]) b.box('stone', 0.46, 0.46, 1.0, x, 3.5, 0, { c: LITE });
    for (const sx of [-1, 1]) b.at(sx * 0.6, 0, 0, sx * 0.5, () => {   // zwei beschlagene Flügel, einen Spalt offen
      b.box('wood', 0.6, 2.5, 0.1, -sx * 0.3, 0.1, 0, { c: 0x9a7650 });
      for (const y of [0.45, 1.3, 2.15]) b.box('metal', 0.6, 0.1, 0.13, -sx * 0.3, y, 0, { c: 0x2c2e32 });
      b.box('metal', 0.07, 0.07, 0.16, -sx * 0.52, 1.3, 0, { c: 0x2c2e32 });
    });
  }];

  let arms = null, cores = null, cap = 0, dirty = true, busy = false, tick = 0, ready = false;
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  function inst(fn, n) {
    const g = Models.partMesh(fn); let m = null; g.traverse(o => { if (o.isMesh) m = o; });
    const im = new THREE.InstancedMesh(m.geometry, m.material, n);
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; Gfx.scene.add(im);
    return im;
  }
  const free = im => { if (im) { Gfx.scene.remove(im); im.geometry.dispose(); im.dispose(); } };
  function rebuild(S) {
    dirty = false; busy = false;
    const X = Sim.X, CL = X.CELL, list = [];
    for (const b of S.buildings) { const d = BUILDINGS[b.type]; if (d.wall && ((b.lvl || 0) >= 1 || b.up > 0)) list.push(b); if ((d.wall || d.gate) && b.up > 0) busy = true; }
    if (!list.length) { if (arms) arms.count = cores.count = 0; return; }
    if (!arms || cap < list.length) { free(arms); free(cores); cap = Math.ceil(list.length / 128) * 128 + 128; arms = inst(wallArm, cap * 4); cores = inst(b => b.box('stone', WALL_T + 0.08, WALL_H + 0.94, WALL_T + 0.08, 0, -0.9, 0, { c: DARK }), cap); }
    let na = 0, nc = 0;
    for (const b of list) {
      const lv = BUILDINGS[b.type].levels[0], isStone = (b.lvl || 0) >= 1;
      // im Bau: der Stein wächst hoch, sobald das Stück an der Reihe ist (wartende Stücke eines Rings bleiben Holz)
      const pr = isStone ? 1 : clamp(1 - b.up / (lv.time || 6), 0, 1); if (pr <= 0) continue;
      if (isStone) { const o = Gfx.buildingObj(b.id); if (o && o.g.visible) o.g.visible = false; }   // das Einzelmodell dient nur als Rückfall
      const hp = Sim.hpOf(b), y = Terrain.h(b.x, b.z), sy = (0.08 + 0.92 * pr) * (0.72 + 0.28 * hp);
      const h = Math.abs(Math.sin(b.x * 12.9898 + b.z * 78.233) * 43758.5453) % 1, col = (0.9 + 0.2 * h) * (0.6 + 0.4 * hp);
      const nb = (dx, dz) => { const id = X.wallAt(b.x + dx, b.z + dz); return !!id && id !== b.id; };
      let dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(d => nb(d[0] * CL, d[1] * CL));
      if (!dirs.length) dirs = b.rot & 1 ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
      else if (dirs.length === 1) dirs.push([-dirs[0][0], -dirs[0][1]]);   // Endstück: füllt seine Zelle ganz
      for (const d of dirs) {
        dummy.position.set(b.x, y, b.z); dummy.rotation.set(0, Math.atan2(-d[1], d[0]), 0); dummy.scale.set(1, sy, 1); dummy.updateMatrix();
        arms.setMatrixAt(na, dummy.matrix); arms.setColorAt(na, tint.setHex(0xffffff).multiplyScalar(col)); na++;
      }
      dummy.position.set(b.x, y, b.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, sy, 1); dummy.updateMatrix();
      cores.setMatrixAt(nc, dummy.matrix); cores.setColorAt(nc, tint.setHex(0xffffff).multiplyScalar(col * 0.96)); nc++;
    }
    arms.count = na; cores.count = nc;
    arms.instanceMatrix.needsUpdate = cores.instanceMatrix.needsUpdate = true;
    if (arms.instanceColor) arms.instanceColor.needsUpdate = true; if (cores.instanceColor) cores.instanceColor.needsUpdate = true;
  }
  for (const ev of ['building:add', 'building:remove', 'building:done', 'building:damaged', 'building:repaired', 'building:upgraded', 'building:upgrading', 'kampf:gate'])
    Bus.on(ev, b => { if (b && BUILDINGS[b.type] && (BUILDINGS[b.type].wall || BUILDINGS[b.type].gate)) dirty = true; });
  Bus.on('building:upgraded', b => { if (ready && st.stone(b) && Sim.S.mode !== 'menu') Sound.playAt('meissel', b.x, b.z, 80); });
  Gfx.hooks.reset.push(() => { ready = true; dirty = true; if (arms) arms.count = cores.count = 0; });

  // ------------------------- Steinbrecher: Block und Pickel -----------------
  function extras(h) {
    if (h.sx) return h.sx;
    const put = (parent, fn, x, y, z) => { const g = Models.partMesh(fn); g.position.set(x, y, z); g.visible = false; parent.add(g); return g; };
    return (h.sx = {
      block: put(h.body, b => { b.box('stone', 0.46, 0.3, 0.32, 0, 0, 0, { c: LITE }); b.box('stone', 0.2, 0.05, 0.33, 0.06, 0.3, 0, { c: 0xd9d4c8 }); }, 0, 0.84, 0.4),
      pick: put(h.armR, b => { b.box('wood', 0.04, 0.04, 0.8, 0, -0.02, 0.32, { c: 0x7d6044 }); b.box('metal', 0.05, 0.46, 0.06, 0, -0.25, 0.68, { c: 0x6a6d72 }); b.box('metal', 0.05, 0.1, 0.1, 0, -0.07, 0.68, { c: 0x55585d }); }, 0, -0.56, 0),
    });
  }
  Gfx.hooks.update.push((S, dt) => {
    if (!ready) return;
    tick -= dt;
    if (dirty || (busy && tick <= 0)) { tick = 0.1; rebuild(S); }
    for (const a of S.agents) {
      const h = Gfx.agentObj(a.id); if (!h) continue;
      const jb = a.job && Sim.getB(a.job), mine = !!jb && jb.type === 'steinbruch';
      if (!mine && !h.sx) continue;
      const sx = extras(h), hack = mine && a.anim === 'chop' && !a.asleep;
      sx.block.visible = a.carry === 'stein';
      sx.pick.visible = hack; if (hack) h.props.axe.visible = false;   // Pickel statt Axt
      if (hack && (h.t * 1.05) % 1 > 0.7 && (h.t * 1.05) % 1 < 0.7 + dt * 1.2) { const s = a.plan[0]; if (s && s.fx !== undefined) Gfx.dust(s.fx, Terrain.h(s.fx, s.fz) + 0.5, s.fz, 2, 0.5); }
    }
  });

  // --------------------------------- Klänge ---------------------------------
  Sound.FX.pickel = (k = 1) => {
    const { tone, noise, now } = Sound.kit, t = now(), f = 1500 + Math.random() * 500;
    noise(t, 0.05, 'highpass', 3200, 0.7, 0.32 * k); tone('triangle', f, t, 0.002, 0.11, 0.2 * k, undefined, { to: f * 0.82 });
    noise(t + 0.03, 0.2, 'bandpass', 700, 0.9, 0.14 * k, undefined, { to: 260 });   // Brocken fallen
  };
  Sound.FX.meissel = (k = 1) => {
    const { tone, noise, now } = Sound.kit, t = now();
    for (const d of [0, 0.28]) { tone('square', 2300 + Math.random() * 300, t + d, 0.001, 0.05, 0.07 * k); noise(t + d, 0.03, 'highpass', 4200, 0.6, 0.16 * k); }
  };

  // --------------------------------- Symbol ---------------------------------
  Icons.D.stein = g => {
    const q = (x, y, w, h, c1, c2) => {
      const gr = g.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
      g.fillStyle = gr; g.beginPath(); g.moveTo(x + 3, y); g.lineTo(x + w - 2, y + 1); g.lineTo(x + w, y + h - 3); g.lineTo(x + w - 3, y + h); g.lineTo(x + 2, y + h - 1); g.lineTo(x, y + 4); g.closePath(); g.fill();
      g.strokeStyle = '#4d4a44'; g.lineWidth = 2; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 5, y + 4); g.lineTo(x + w - 6, y + 4.5); g.stroke();
    };
    q(5, 35, 27, 19, '#b9b4a8', '#8d887e'); q(33, 36, 26, 18, '#aaa59a', '#7f7a71'); q(18, 14, 29, 20, '#cdc8bc', '#9a958a');
    g.strokeStyle = 'rgba(60,56,50,.55)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(26, 22); g.lineTo(31, 27); g.lineTo(29, 31); g.moveTo(12, 44); g.lineTo(18, 47); g.moveTo(44, 43); g.lineTo(50, 49); g.stroke();
  };

  // ------------------------------- Oberfläche -------------------------------
  const cost = c => Object.keys(c).map(k => `${UI.ic(k)} ${c[k]}`).join(' ');
  const bruchInfo = (b, S) => {
    const y = st.yieldOf(b), winter = S.seasons && C.season[S.season];
    return `<div class="row"><span>Gestein</span><b>${y.name}</b></div>
      <div class="row"><span>Ergiebigkeit</span>${UI.bar(y.f * 100, y.f < 0.4 ? 'low' : '')}</div>
      ${winter ? `<div class="status${y.f > 0 ? '' : ' bad'}">${y.f > 0 ? `${SEASONS[S.season].name}: Der Fels ist gefroren – der Bruch läuft mit halber Kraft.` : `${SEASONS[S.season].name}: Unter dem Schnee findet sich kein Lesestein – der Bruch ruht bis zum Frühjahr.`}</div>` : ''}
      <div class="row"><span>${UI.ic('stein')} Stein im Vorrat</span><b>${Math.floor(S.res.stein || 0)}</b></div>
      <div class="hint">${y.proTag ? `Rund ${y.proTag} ${y.proTag === 1 ? 'Block' : 'Blöcke'} je Steinbrecher und Tag. ` : ''}${y.art === 'lese' ? 'Hier gibt es nur Lesesteine aus der Wiese – an Felsblöcken wäre mehr zu holen. ' : y.art === 'fels' ? 'Die Steinbrecher spalten die Felsblöcke in der Nähe' + (Terrain.map.land === 'alm' ? '. ' : ' – am Geröllfeld wäre mehr zu holen. ') : 'Das Geröllfeld gibt reichlich her. '}Kleinbau: zählt nicht gegen die Gebäudegrenze der Alm. Stein braucht es für Steinmauer und Steintor (Palisade anwählen) – für Reparaturen nie.</div>`;
  };
  // Wandstück und Tor: Abschnitt oder ganzen Ring ausbauen (der Knopf fürs einzelne Stück kommt vom Kern: „Ausbauen: Steinmauer“)
  function wallInfo(b, S) {
    if (!st.on() || b.prog < 1) return '';
    const ring = st.plan(b.id, 'ring'), sec = st.plan(b.id, 'abschnitt');
    let h = `<div class="row"><span>Mauerwerk</span><b>${st.stone(b) ? 'Stein' : b.up > 0 ? 'wird gemauert …' : 'Holz'}</b></div>`;
    if (ring.n > 1) h += `<div class="row"><span>Ganze Mauer</span><b>${ring.stein} von ${ring.n} aus Stein${ring.busy ? `, ${ring.busy} im Bau` : ''}</b></div>${UI.bar(ring.stein / ring.n * 100)}`;
    const knopf = (act, name, p) => {
      if (!p.todo) return '';
      const teil = p.can < p.todo;
      return `<button class="btn ${p.can ? 'gold ' : ''}wide" data-act="${act}" ${p.can ? '' : 'disabled'}>${name}: ${teil && p.can ? `${p.can} von ${p.todo}` : p.todo} Stück (${cost(teil && p.can ? p.canCost : p.cost)})</button>` +
        (teil ? `<div class="anote${p.can ? '' : ' bad'}">${p.can ? 'Das Material reicht nur für einen Teil' : 'Zu wenig Material'} – es fehlen ${Object.keys(p.fehlt).map(k => `${p.fehlt[k]} ${RES[k].name}`).join(', ')}.</div>` : '');
    };
    if (sec.todo > 1) h += knopf('steinAbschnitt', 'Diesen Abschnitt ausbauen', sec);
    if (ring.todo > Math.max(1, sec.todo)) h += knopf('steinRing', ring.todo === ring.n ? 'Ganzen Ring ausbauen' : 'Rest des Rings ausbauen', ring);
    if (ring.todo) h += `<div class="hint">Stein statt Holz: Ein Söldner braucht für ein Wandstück rund ${Math.round(BALANCE.kampf.buildCd / (BALANCE.kampf.wallDmg * BUILDINGS.palisade.levels[0].tough))} statt ${Math.round(BALANCE.kampf.buildCd / BALANCE.kampf.wallDmg)} Sekunden. Gebaut wird Stück für Stück vom gewählten aus – reicht das Material nicht, bleibt der Rest aus Holz. Feinde suchen sich die schwächste Stelle.</div>`;
    else if (ring.busy) h += `<div class="hint">Die Maurer arbeiten sich Stück für Stück die Mauer entlang.</div>`;
    return h;
  }
  // andere Module hängen eigene Zeilen an dieselben Fenster (Brand, Schneelast …): anketten statt ersetzen
  const chain = (type, fn) => { const prev = UI.ext.info[type]; UI.ext.info[type] = (b, S) => (prev ? prev(b, S) || '' : '') + (fn(b, S) || ''); };
  chain('palisade', wallInfo); chain('tor', wallInfo); chain('steinbruch', bruchInfo);
  const act = art => sel => {
    const r = st.ausbau(sel.ref.id, art);
    if (!r.started) { Sound.play('error'); UI.toast('Dafür reicht das Material nicht.'); return; }
    Sound.play('place');
    UI.toast(`${r.started} ${r.started === 1 ? 'Wandstück wird' : 'Wandstücke werden'} gemauert${r.short ? ` – für ${r.short} weitere fehlt das Material` : ''}.`, r.short ? undefined : 'good');
  };
  UI.ext.act.steinAbschnitt = act('abschnitt'); UI.ext.act.steinRing = act('ring');

  // -------------------------------- Almanach --------------------------------
  UI.ext.almanach.push({ id: 'stein', title: 'Stein und Mauern', html: () => {
    const F = Almanach.fmt, K = BALANCE.kampf, W = BUILDINGS.palisade.levels[0], T = BUILDINGS.tor.levels[0], zeit = t => Math.round(K.buildCd / (K.wallDmg * t));
    return `<h3>Stein und Mauern</h3>${st.on() ? "" : "<p><small>(In dieser Mission noch nicht freigeschaltet – im Endlosspiel steht alles zur Verfügung.)</small></p>"}
      <p>${UI.ic('stein')} <b>Stein</b> ist ein Baustoff, keine Handelsware: Der Händler verkauft ihn für ${BALANCE.buy.stein} Taler das Stück, nimmt aber keinen zurück. Stein verdirbt nicht, kein Dieb trägt ihn fort – und <b>Reparaturen kosten nie Stein</b>, auch nicht an Steinbrücke, gemauertem Turm oder Steinmauer.</p>
      <h3>Steinbruch</h3>
      <p>${BUILDINGS.steinbruch.desc} Kosten: ${F.kosten(BUILDINGS.steinbruch.cost)}; bis zu ${BUILDINGS.steinbruch.maxWorkers} Steinbrecher. Zwei Brüche brauchen ${C.abstand} m Abstand.</p>
      ${F.tabelle(['Gestein im Umkreis von ' + C.radius + ' m', 'Ergiebigkeit', 'Wo'], [
        ['Geröllfeld', `${F.pct(C.geroell[0])} – ${F.pct(C.geroell[1])}`, 'Hochgebirge, Hochleger der Bergalm – der Bruch steht am Rand, im Geröll hält kein Fundament'],
        ['Felsblöcke', `${F.pct(C.fels[0])} – ${F.pct(C.fels[1])}`, 'überall, wo größere Blöcke in der Wiese liegen'],
        ['Lesesteine', F.pct(C.lese), 'nur auf der gewöhnlichen Alm: frei platzierbar, aber karg']])}
      <p>Ein Block braucht bei voller Ergiebigkeit ${F.sek(C.breakTime)} Brechen und ${F.sek(C.dress)} Behauen, dazu die Wege. Im Winter ist der Fels gefroren (${F.pct(C.season.winter.bruch)} Leistung), Lesesteine liegen unter dem Schnee. Im Hochgebirge und auf der Bergalm braucht der Bruch Geröll oder Fels in der Nähe; die Platzier-Vorschau nennt den Ertrag oder den Grund, warum es nicht geht.</p>
      <h3>Steinmauer und Steintor</h3>
      <p>Palisade und Tor lassen sich ausbauen – einzeln, als gerader <b>Abschnitt</b> oder als ganzer <b>Ring</b> (Wandstück anwählen). Gebaut wird Stück für Stück vom gewählten aus; reicht das Material nicht, bleibt der Rest aus Holz und lässt sich später nachholen.</p>
      ${F.tabelle(['Stufe', 'Kosten', 'Umbau', 'Ein Söldner bricht durch in'], [
        ['Palisade', F.kosten(BUILDINGS.palisade.cost), '–', zeit(1) + ' s'], [W.name, F.kosten(W.cost), F.sek(W.time), zeit(W.tough) + ' s'],
        ['Palisadentor', F.kosten(BUILDINGS.tor.cost), '–', zeit(1) + ' s'], [T.name, F.kosten(T.cost), F.sek(T.time), zeit(T.tough) + ' s']])}
      <p>Hinter den Zinnen treffen Schüsse der Feinde nur noch zu ${F.pct(W.wcover)} statt ${F.pct(K.wallCover)}. Wölfe überwinden keine Wand, Diebe suchen eine Lücke. Söldner, die vor Stein stehen, sehen sich im Umkreis von ${K.weakSeek} m nach einer schwächeren Stelle um – einem Holzstück, dem Tor, einem angeschlagenen Stück. Ein halb gemauerter Ring ist also nur so stark wie sein schwächstes Stück in Reichweite. Palisaden und Mauern brennen nicht.</p>`;
  } });
})();
