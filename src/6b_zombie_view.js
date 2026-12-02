// ---------------------------------------------------------------------------
// UNHEIMLICHE NÄCHTE (Darstellung, Klang, Bedienung) – zur Logik in 2b_zombie.js.
// Untote Figuren (fahle Haut, zerrissene Tracht, glimmende Augen, schlurfender Gang), grünlicher Bodennebel,
// Stöhnen und Totenglocke, Anzeige „Nacht 4 – 17 Untote“, Schalter in den Einstellungen, Ende mit Neubeginn,
// unbestattete Gefallene und Grabkreuze.
//
// Bedienung: Untote lassen sich anklicken („Alle Wehrleute: angreifen!“); mit ausgewählten Wehrleuten greift ein
// Rechtsklick (Touch: Antippen) auf einen Untoten an. Gefallene anklicken → „Bestatten“.
// ---------------------------------------------------------------------------
const ZombieView = (() => {
  const zs = Sim.zombie, Z = BALANCE.zombie, LS_BEST = 'almsim.zombie.best';
  let ready = false, hooked = false, frame = 0, uiT = 0, fogT = 0, moanT = 5, syncT = 0, hud = null, lastTxt = null, endShown = false;
  let eyeGeo = null, eyeMat = null, eyeMatRed = null, barN = 0;
  const zObj = new Map(), marks = new Map(), bars = [], right = new THREE.Vector3(), BAR_COL = new THREE.Color(0.55, 1.1, 0.35);
  const best = () => { try { return +(JSON.parse(localStorage.getItem(LS_BEST)) || 0) || 0; } catch (e) { return 0; } };
  const saveBest = n => { if (n > best()) try { localStorage.setItem(LS_BEST, JSON.stringify(n)); } catch (e) { /* egal */ } };
  const nights = n => `${n} ${n === 1 ? 'Nacht' : 'Nächte'}`;

  // ------------------------------- Aussehen --------------------------------
  Models.LOOKS.schlurfer = r => ({ shirt: [0x8a8f7a, 0x7b7466, 0x9a9482, 0x6f7a72][Math.floor(r() * 4)], vest: r() < 0.3 ? 0x3d4136 : 0, pants: 0x3b382f, hair: [0x2a2622, 0x4a463c, 0x1d1a17][Math.floor(r() * 3)], sock: 0x5a5648, hat: r() < 0.3 ? 0x2b2722 : 0 });
  Models.LOOKS.laeufer = r => ({ shirt: [0x6f6a5a, 0x7d6f62][Math.floor(r() * 2)], vest: 0, pants: 0x2f2c28, hair: 0x1d1a17, sock: 0x3d3a33 });
  Models.LOOKS.senner = () => ({ shirt: 0x8b8674, vest: 0x35402e, pants: 0x2e261c, hair: 0xbdbdb0, sock: 0x6b6558, hat: 0x26301f, beard: 0x9a9a8e });
  const PALE = { schlurfer: 0x9fb08f, laeufer: 0xa9ad98, senner: 0x869a80 };
  // Hautfarbe der fertigen Figur umfärben (die Menschenfigur kennt nur einen Hautton)
  function recolor(root, to) {
    const lin = [new THREE.Color(0xe2b08c), new THREE.Color(0xd49a78)], raw = [[0xe2 / 255, 0xb0 / 255, 0x8c / 255], [0xd4 / 255, 0x9a / 255, 0x78 / 255]];
    const tl = new THREE.Color(to), tr = [(to >> 16 & 255) / 255, (to >> 8 & 255) / 255, (to & 255) / 255];
    const near = (c, i, r, g, b) => Math.abs(c.getX(i) - r) + Math.abs(c.getY(i) - g) + Math.abs(c.getZ(i) - b) < 0.04;
    root.traverse(m => {
      const c = m.isMesh && m.geometry && m.geometry.attributes.color; if (!c) return;
      let hit = false;
      for (let i = 0; i < c.count; i++) {
        if (lin.some(q => near(c, i, q.r, q.g, q.b))) { c.setXYZ(i, tl.r, tl.g, tl.b); hit = true; }
        else if (raw.some(q => near(c, i, q[0], q[1], q[2]))) { c.setXYZ(i, tr[0], tr[1], tr[2]); hit = true; }
      }
      if (hit) c.needsUpdate = true;
    });
  }
  function figure(u) {
    const o = Models.human(KINDS_LOOK[u.kind] || 'schlurfer', u.id), big = u.kind === 'senner';
    recolor(o.root, PALE[u.kind] || PALE.schlurfer);
    // zerrissene Tracht: Risse, Flecken, ein Fetzen am Saum
    const r = mulberry32(u.id * 31 + 7);
    o.body.add(Models.partMesh(b => {
      for (let i = 0; i < 4; i++) b.box('plain', 0.06 + r() * 0.1, 0.05 + r() * 0.12, 0.02, (r() - 0.5) * 0.32, 0.86 + r() * 0.4, 0.13, { c: r() < 0.5 ? 0x2a1512 : 0x1c1a16, rz: (r() - 0.5) * 1.2 });
      b.box('plain', 0.1, 0.16, 0.02, (r() - 0.5) * 0.25, 0.66, 0.135, { c: 0x23201b, rz: 0.4 }); b.box('plain', 0.08, 0.12, 0.02, (r() - 0.5) * 0.3, 0.9, -0.135, { c: 0x2a1512 });
    }));
    // fahl glimmende Augen
    for (const s of [-1, 1]) { const e = new THREE.Mesh(eyeGeo, big ? eyeMatRed : eyeMat); e.position.set(s * 0.06, 0.255, 0.158); o.head.add(e); }
    o.root.scale.multiplyScalar(big ? 1.3 : u.kind === 'laeufer' ? 0.95 : 1);
    o.rise0 = u.state === 'rise' ? Math.max(0.5, u.t) : 0; o.dying = -1; o.dust = 0; o.seen = frame; o.sc = o.root.scale.x;
    o.root.position.set(u.x, Terrain.h(u.x, u.z), u.z); o.root.rotation.y = u.hd;
    Gfx.scene.add(o.root); zObj.set(u.id, o);
    return o;
  }
  const KINDS_LOOK = { schlurfer: 'schlurfer', laeufer: 'laeufer', senner: 'senner' };
  function animate(o, u, dt) {
    const walk = u.anim === 'walk', claw = u.anim === 'claw', run = u.kind === 'laeufer';
    Models.animateHuman(o, walk ? 'walk' : 'idle', dt, null, run ? 1.05 : 0.42);
    const t = o.t;
    o.armL.rotation.x = claw ? -1.5 + Math.sin(t * 7) * 0.6 : -1.3 + Math.sin(t * 1.7) * 0.14;
    o.armR.rotation.x = claw ? -1.5 - Math.sin(t * 7) * 0.6 : -1.45 + Math.cos(t * 1.3) * 0.14;
    o.armL.rotation.z = 0.12; o.armR.rotation.z = -0.05;
    o.legR.rotation.x *= run ? 1 : 0.35;   // ein Bein zieht er nach
    o.body.rotation.x = (run ? 0.42 : 0.24) + Math.sin(t * 2.1) * 0.04;
    o.body.rotation.z = Math.sin(t * (walk ? (run ? 9.5 : 4) : 1.2)) * 0.07;
    o.head.rotation.z = 0.32; o.head.rotation.x = claw ? -0.2 : 0.12; o.head.rotation.y = Math.sin(t * 0.7) * 0.25;
    o.props.axe.visible = false;
  }
  function bar(x, y, z, frac, k) {
    let b = bars[barN];
    if (!b) {
      const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x120c08, depthTest: false, transparent: true, opacity: 0.85 })), fg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffffff, depthTest: false, transparent: true }));
      fg.center.set(0, 0.5); bg.renderOrder = 9; fg.renderOrder = 10; fg.material.color.copy(BAR_COL); Gfx.scene.add(bg, fg); b = bars[barN] = { bg, fg };
    }
    barN++;
    const w = 1.15 * k, h = 0.13 * k;
    b.bg.visible = b.fg.visible = true; b.bg.position.set(x, y, z); b.bg.scale.set(w + 0.09 * k, h + 0.09 * k, 1);
    b.fg.position.set(x - right.x * w / 2, y - right.y * w / 2, z - right.z * w / 2); b.fg.scale.set(Math.max(0.001, w * clamp(frac, 0, 1)), h, 1);
  }
  const puff = (x, z, n, green) => { const y = Terrain.h(x, z); for (let i = 0; i < n; i++) Gfx.emit(x + (Math.random() - 0.5) * 1.4, y + 0.2 + Math.random() * 1.2, z + (Math.random() - 0.5) * 1.4, { life: 1.4 + Math.random() * 1.4, vx: (Math.random() - 0.5) * 0.9, vy: 0.3 + Math.random() * 0.8, vz: (Math.random() - 0.5) * 0.9, s0: 0.5, s1: 2.2, a: 0.4, r: green ? 0.7 : 0.6, g: green ? 1.3 : 0.56, b: green ? 0.6 : 0.5, drag: 0.6, wind: 0.5 }); };

  // -------------------------- Gefallene und Gräber --------------------------
  function markObj(kind) {
    return kind === 'f' ? Models.partMesh(b => {   // ein Toter unterm Leintuch
      b.ball('plain', 0.32, 0, 0.14, 0, { sx: 0.95, sy: 0.5, sz: 2.7, c: 0xb9b3a2, detail: 1 }); b.ball('plain', 0.2, 0, 0.2, 0.86, { sy: 0.8, c: 0xc4bead, detail: 1 });
      b.box('plain', 0.2, 0.08, 0.3, 0, 0.1, -0.9, { c: 0x2a1d14 });
    }) : Models.partMesh(b => {                    // Grabhügel mit Holzkreuz
      b.ball('plain', 0.55, 0, 0, 0, { sx: 0.9, sy: 0.32, sz: 1.7, c: 0x4a3a2a, detail: 1 });
      b.box('wood', 0.09, 1.05, 0.09, 0, 0, -0.95, { c: 0x6b4c30 }); b.box('wood', 0.55, 0.09, 0.09, 0, 0.68, -0.95, { c: 0x6b4c30 });
    });
  }
  function syncMarks(S) {
    const want = new Map(), own = !Sim.kadaver;   // mit Kadaver-Modul zeigt dieses die Toten
    if (own && zs.enabled()) for (const f of S.zombie.fallen) want.set('f' + f.aid, f);
    (S.zombie.graves || []).forEach((g, i) => want.set(`g${i}:${Math.round(g.x)}:${Math.round(g.z)}`, g));
    for (const [k, m] of marks) if (!want.has(k)) { Gfx.scene.remove(m); marks.delete(k); }
    for (const [k, e] of want) if (!marks.has(k)) {
      const m = markObj(k[0]); m.position.set(e.x, Terrain.h(e.x, e.z), e.z); m.rotation.y = (e.x * 7.3 + e.z * 3.1) % TAU;
      Gfx.scene.add(m); marks.set(k, m);
    }
  }

  // --------------------------------- Klänge --------------------------------
  Sound.FX.moan = (k = 1) => {
    const { tone, noise, now } = Sound.kit, t = now(), f = 82 + Math.random() * 38;
    tone('sawtooth', f, t, 0.3, 1.5, 0.07 * k, undefined, { to: f * 0.72, rev: true });
    tone('sine', f * 2.02, t + 0.05, 0.35, 1.3, 0.05 * k, undefined, { to: f * 1.5, rev: true });
    noise(t, 1.4, 'bandpass', 420, 1.2, 0.05 * k, undefined, { to: 260, a: 0.3, rev: true });
  };
  Sound.FX.toll = (k = 1) => { const { tone, now } = Sound.kit, t = now(); for (const [m, a] of [[1, 1], [2, 0.6], [2.4, 0.42], [3, 0.24], [4.2, 0.14]]) tone('sine', 98 * m, t, 0.004, 3.6 / Math.sqrt(m), 0.2 * a * k, undefined, { rev: true }); };
  const toll = n => { for (let i = 0; i < n; i++) setTimeout(() => Sound.play('toll', 0.9), i * 1700); };

  // ------------------------------ Oberfläche -------------------------------
  UI.ext.settings.push({ key: 'zombie', type: 'toggle', label: '☾ Unheimliche Nächte', hint: 'Man erzählt sich, droben am Waldrand liege nicht jeder ruhig im Grab … Gilt für das nächste neu begonnene Endlosspiel. Nichts für schwache Nerven.' });
  Bus.on('settings', (k, v) => { if (k === 'zombie') zs.prefer(!!v); });
  const STATE = { rise: 'Wühlt sich aus der Erde', hunt: 'Wankt auf die Alm zu', dust: 'Zerfällt im Morgenlicht' };
  const SUB = { schlurfer: 'Langsam, aber er kommt immer näher', laeufer: 'Schnell und ausgehungert', senner: 'Ein Brocken – ihn schreckt kein Feuer' };
  UI.ext.sel.zombie = (sel, S) => {
    const u = sel.ref; if (!S.zombies.includes(u)) return null;
    const def = Z.kinds[u.kind], n = Sim.kampf ? Sim.kampf.wehr().length : 0;
    return `<h3>${u.name ? 'Untoter ' + u.name : def.name}</h3><div class="sub">${u.name ? 'War einmal einer von uns' : SUB[u.kind]}</div><div class="status bad">${u.ag ? 'Hat jemanden gewittert' : u.anim === 'claw' ? 'Rüttelt an der Tür' : STATE[u.state] || ''}</div>
      <div class="row"><span>Lebenskraft</span>${UI.bar(Math.ceil(u.hp / u.max * 20) * 5, 'low')}</div>` +
      (n ? `<button class="btn gold wide" data-act="zAttack">Alle Wehrleute: angreifen!</button>` : `<div class="hint">Biete Knechte auf (Bewohner anwählen → „Aufbieten“). Ein brennendes Feuer am Dorfplatz hält die meisten Untoten fern.</div>`);
  };
  UI.ext.act.zAttack = sel => { if (Sim.kampf) zs.attack(Sim.kampf.wehr().map(a => a.id), sel.ref.id); };
  UI.ext.sel.gefallen = (sel, S) => {
    const f = sel.ref; if (!S.zombie.fallen.includes(f)) return null;
    const c = Z.buryCost, can = Object.keys(c).every(k => S.res[k] >= c[k]);
    return `<h3>${f.name}</h3><div class="sub">Gefallen in ${f.night ? 'Nacht ' + f.night : 'den ersten Tagen'}</div><div class="status bad">Liegt unbestattet da</div>
      <button class="btn gold wide" data-act="zBury" ${can ? '' : 'disabled'}>Bestatten (${Object.keys(c).map(k => `${UI.ic(k)} ${c[k]}`).join(' ')})</button>
      <div class="hint">Wer bis zur nächsten Nacht kein Grab hat, steht als Untoter wieder auf.</div>`;
  };
  UI.ext.act.zBury = sel => { if (zs.bury(sel.ref.aid)) { Sound.play('toll', 0.5); UI.select(null); } else Sound.play('error'); };

  function initDom() {
    const host = document.getElementById('hud'); if (!host || hud) return;
    const st = document.createElement('style');
    st.textContent = `#zombie-hud{position:absolute;left:8px;top:var(--top,74px);padding:6px 12px;font-size:14px;line-height:1.3;color:#cfe8c2;cursor:default}
      #zombie-hud.alarm{color:#d7ffc4;border-color:#3f6a35;box-shadow:0 0 18px rgba(110,220,90,.25)}#zombie-hud.over{color:#ffd9c9;cursor:pointer}
      .m-defeat .z-n{font-size:54px;line-height:1.1;color:#d7ffc4;text-shadow:0 0 22px rgba(110,220,90,.45)}.m-defeat .z-b{opacity:.8;font-size:13px;margin:6px 0 12px}
      @media (max-height:520px){#zombie-hud{font-size:12.5px;padding:4px 9px}}`;
    document.head.appendChild(st);
    hud = document.createElement('div'); hud.id = 'zombie-hud'; hud.className = 'wood hidden';
    hud.addEventListener('click', () => { if (Sim.S.zombie && Sim.S.zombie.over && zs.enabled()) showEnd(); });
    host.appendChild(hud);
  }
  function updateDom(S) {
    if (!hud) return;
    const objectives = document.getElementById('objectives'), txt = objectives && !objectives.classList.contains('hidden') ? '' : zs.status();
    if (txt !== lastTxt) { lastTxt = txt; hud.textContent = txt ? '☠ ' + txt : ''; hud.classList.toggle('hidden', !txt); hud.title = txt ? `Bestwert: ${nights(Math.max(best(), S.zombie.best || 0))}` : ''; }
    hud.classList.toggle('alarm', S.zombie.phase === 'night' && !S.zombie.over); hud.classList.toggle('over', !!S.zombie.over);
  }
  function showEnd() {
    const s = Sim.S.zombie, G = Game; saveBest(s.survived);
    UI.select(null);
    UI.openModal('defeat', `<h2>Die Alm ist gefallen</h2><div class="z-n">${s.survived}</div><p style="line-height:1.45">${s.survived === 1 ? 'Nacht' : 'Nächte'} hat die Alm überstanden.<br>In Nacht ${s.night} stand niemand mehr.</p>
      <div class="z-b">Bestwert: ${nights(Math.max(best(), s.survived))}</div>
      <button class="btn gold wide" data-z="again">Neu beginnen</button><button class="btn wide" data-z="menu">Zum Hauptmenü</button>`);
    document.getElementById('modal-box').onclick = e => {
      const b = e.target.closest('[data-z]'); if (!b) return;
      Sound.play('click'); UI.closeModal();
      if (b.dataset.z === 'again') G.startMission('endlos'); else G.startMenu();
    };
  }

  // ------------------------------ Szenenobjekte ----------------------------
  Gfx.hooks.reset.push(S => {
    if (!ready) {
      eyeGeo = new THREE.SphereGeometry(0.032, 6, 4);
      eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 3.2, 0.9) }); eyeMatRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.0, 0.4) });
      ready = true;
    }
    for (const o of zObj.values()) Gfx.scene.remove(o.root); zObj.clear();
    for (const m of marks.values()) Gfx.scene.remove(m); marks.clear();
    for (const u of S.zombies || []) figure(u);
    initDom(); lastTxt = null; endShown = false; syncT = 0; moanT = 5;
    if (zs.enabled() && S.zombie.night === 0 && S.t < 2) setTimeout(() => { if (Sim.S === S) UI.toast('☾ Unheimliche Nächte: Tagsüber gehört die Alm dir. Nachts hält ein Feuer am Dorfplatz fern, was aus dem Wald kommt – und wer fällt, will begraben sein.', 'warn'); }, 4500);
  });
  Gfx.hooks.update.push((S, dt, night) => {
    if (!ready || !S.zombies || !S.zombie) return;
    if (!hooked) hookInput();
    frame++; barN = 0;
    uiT -= dt; if (uiT <= 0) { uiT = 0.25; updateDom(S); }
    syncT -= dt; if (syncT <= 0) { syncT = 0.5; syncMarks(S); }
    const on = zs.enabled(), s = S.zombie;
    if (on && s.over && !endShown && !UI.modal) { endShown = true; setTimeout(() => { if (Sim.S === S && !UI.modal) showEnd(); }, 2200); }
    // grünlicher Bodennebel in den Nächten des Modus (um den Blickpunkt verteilt)
    if ((on && s.phase === 'night' && !s.over) || S.zombies.length) {
      fogT += dt * (S.zombies.length ? 16 : 9);
      const C = Gfx.Cam, R = clamp(C.dist * 0.9, 22, 60);
      while (fogT >= 1) {
        fogT -= 1;
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * R, x = C.x + Math.sin(a) * r, z = C.z + Math.cos(a) * r;
        Gfx.emit(x, Terrain.h(x, z) + 0.25 + Math.random() * 0.5, z, { life: 5 + Math.random() * 4, vx: (Math.random() - 0.5) * 0.5, vy: 0.03, vz: (Math.random() - 0.5) * 0.5, s0: 2.2, s1: 6 + Math.random() * 3, a: 0.13, r: 0.8, g: 1.7, b: 0.75, wind: 0.25 });
      }
    } else fogT = 0;
    if (!S.zombies.length && !zObj.size) { for (let i = 0; i < bars.length; i++) bars[i].bg.visible = bars[i].fg.visible = false; return; }
    right.setFromMatrixColumn(Gfx.camera.matrixWorld, 0);
    const big = clamp(Gfx.Cam.dist / 45, 1, 2.6);
    for (const u of S.zombies) {
      const o = zObj.get(u.id) || figure(u); o.seen = frame;
      Gfx.place(o.root, u.x, u.z, u.hd, dt, false);
      animate(o, u, dt);
      if (u.state === 'rise') {   // aus der Erde wühlen
        const p = o.rise0 ? clamp(1 - u.t / o.rise0, 0, 1) : 1;
        o.root.position.y -= (1 - p) * 2.1 * o.sc / 1.22; o.body.rotation.x = 0.5 * (1 - p) + 0.24;
        if (Math.random() < dt * 5) Gfx.dust(u.x, Terrain.h(u.x, u.z) + 0.1, u.z, 1, 1.1);
      } else if (u.state === 'dust') {   // im Tageslicht zerfallen
        o.dust += dt; const k = clamp(1 - o.dust / 2.6, 0.05, 1);
        o.root.scale.set(o.sc, o.sc * k, o.sc);
        if (Math.random() < dt * 9) puff(u.x, u.z, 1, false);
      }
      if (u.hp < u.max && u.state !== 'dust') bar(u.x, o.root.position.y + 2.6 * (o.sc / 1.22) * big ** 0.5, u.z, u.hp / u.max, big);
    }
    for (const [id, o] of zObj) {
      if (o.dying >= 0) {
        o.dying += dt; o.root.rotation.z = Math.min(1, o.dying / 0.4) * 1.5;
        if (o.dying > 3) o.root.position.y -= dt * 0.4;
        if (o.dying > 6) { Gfx.scene.remove(o.root); zObj.delete(id); }
      } else if (o.seen !== frame) { Gfx.scene.remove(o.root); zObj.delete(id); }
    }
    for (let i = barN; i < bars.length; i++) bars[i].bg.visible = bars[i].fg.visible = false;
    if (S.zombies.length) { moanT -= dt; if (moanT <= 0) { moanT = 3.5 + Math.random() * 6; const u = pick(S.zombies); Sound.playAt('moan', u.x, u.z, 260); } }
  });
  Gfx.hooks.pick.push((ray, test, sphereT, big) => {
    const S = Sim.S; if (!S.zombies) return;
    for (const u of S.zombies) if (u.state !== 'dust') test(sphereT(ray, u.x, Terrain.h(u.x, u.z) + 1.1, u.z, 1.15 * big) - 3, 'zombie', u);
    if (!Sim.kadaver && zs.enabled()) for (const f of S.zombie.fallen) test(sphereT(ray, f.x, Terrain.h(f.x, f.z) + 0.4, f.z, 1.1 * big) - 3, 'gefallen', f);
  });

  // ------------------------------- Ereignisse ------------------------------
  Bus.on('zombie:dusk', () => { if (ready) toll(1); });
  Bus.on('zombie:night', () => { if (ready) { toll(3); setTimeout(() => Sound.play('moan', 0.8), 2600); } });
  Bus.on('zombie:dawn', (n, surv) => { saveBest(surv); if (ready) Sound.play('goal'); });
  Bus.on('zombie:over', surv => { saveBest(surv); if (ready) toll(5); });
  Bus.on('zombie:add', u => { if (ready) { Gfx.dust(u.x, Terrain.h(u.x, u.z) + 0.2, u.z, 6, 1.6); Sound.playAt('moan', u.x, u.z, 160); } });
  Bus.on('zombie:risen', u => { if (ready) puff(u.x, u.z, 8, true); });
  Bus.on('zombie:dead', u => { const o = zObj.get(u.id); if (o) o.dying = 0; if (ready) { Gfx.setHover(null); Sound.playAt('hit', u.x, u.z, 200); puff(u.x, u.z, 4, true); } });
  Bus.on('zombie:gone', u => { if (ready) { puff(u.x, u.z, 9, false); Gfx.setHover(null); } });
  Bus.on('zombie:buried', f => { if (ready) Gfx.dust(f.x, Terrain.h(f.x, f.z) + 0.3, f.z, 8, 1.5); });

  // -------------------------------- Eingabe --------------------------------
  // Vor die Befehle des Kampfmoduls gehängt: mit ausgewählten Wehrleuten gilt ein Rechtsklick/Antippen auf einen Untoten als Angriff
  function hookInput() {
    let G; try { G = Game; } catch (e) { return; }   // Game entsteht erst nach dieser Datei
    if (!G || !G.hooks) return;
    hooked = true;
    const sel = () => { const s = UI.selection; return s && s.kind === 'wehr' ? s.ref.ids : []; };
    G.hooks.rclick.unshift((sx, sy) => { const ids = sel(); if (!ids.length) return false; const h = Gfx.pick(sx, sy); if (!h || h.kind !== 'zombie') return false; zs.attack(ids, h.ref.id); Sound.play('open'); return true; });
    G.hooks.click.unshift((sx, sy, hit, touch) => { const ids = sel(); if (!touch || !ids.length || !hit || hit.kind !== 'zombie') return false; zs.attack(ids, hit.ref.id); Sound.play('open'); return true; });
  }

  return { best, showEnd };
})();
