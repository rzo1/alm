// ---------------------------------------------------------------------------
// WALD UND RODUNG – DARSTELLUNG: Arbeitsgebiet der Holzfällerhütte (Infofenster, Zuweisen per Klick auf die Karte, Ring am
// Boden), Kennzeichnung der zum Roden markierten Bäume, Almanach-Seite. Logik: 2d_wald.js (Sim.wald), Waldraster: 20_sim.js.
//
// Zuweisen: Im Infofenster „Arbeitsgebiet festlegen“ → der nächste Klick (Touch: Antippen) auf die Karte setzt den Mittelpunkt.
// Abbruch mit Esc, Rechtsklick oder dem Knopf im Hinweisbalken. Solange zugewiesen wird, folgt ein Vorschau-Ring dem Mauszeiger
// (rot = zu weit von der Hütte). Der Ring des gesetzten Gebiets ist sichtbar, solange die Hütte ausgewählt ist.
// Für Prüfskripte: WaldView.assigning (Hütten-Id | 0), WaldView.begin(hütteId), WaldView.cancel().
// ---------------------------------------------------------------------------
const WaldView = (() => {
  const W = BALANCE.wald;
  let assign = 0, hooked = false, bar = null, mouse = null;
  const hutSel = () => { const s = UI.selection; return s && s.kind === 'building' && s.ref && s.ref.type === 'holzfaeller' && Sim.S && Sim.S.buildings.includes(s.ref) ? s.ref : null; };

  // ------------------------------ Infofenster ------------------------------
  UI.ext.info.holzfaeller = (b, S) => {
    const i = Sim.wald.info(b.id); if (!i) return '';
    const ar = i.area;
    let h = ar
      ? `<div class="row"><span>Arbeitsgebiet</span><b>${i.trees} von ${i.total} Bäumen stehen</b></div>${UI.bar(i.total ? i.trees / i.total * 100 : 0)}
         <div class="row sm"><span>Roden – bleibt Wiese</span><div class="seg"><button class="${ar.keep ? '' : 'on'}" data-act="waldKeep0" title="Gefällte Bäume wachsen nach">Wächst nach</button><button class="${ar.keep ? 'on' : ''}" data-act="waldKeep1" title="Die Fläche bleibt frei">Bleibt Wiese</button></div></div>`
      : `<div class="row"><span>Arbeitsgebiet</span><b>rund um die Hütte</b></div><div class="row sm"><span>Bäume im Umkreis von ${W.hutRange} m</span><b>${i.trees}</b></div>`;
    if (ar && ar.done) h += '<div class="status">Das Arbeitsgebiet ist gerodet – die Holzknechte warten.</div>';
    if (i.marked) h += `<div class="status">${i.marked === 1 ? 'Ein Baum ist' : i.marked + ' Bäume sind'} für Bauplätze markiert – die gehen vor.</div>`;
    if (i.protect.length) h += `<div class="status bad">Achtung, Schutzwald: Im Gebiet stehen Bäume, die ${i.protect.slice(0, 3).join(', ')}${i.protect.length > 3 ? ' …' : ''} vor Muren und Lawinen schützen.</div>`;
    h += `<div class="row"><button class="btn gold" style="flex:1" data-act="waldArea">${assign === b.id ? 'Klick auf die Karte …' : ar ? 'Gebiet verlegen' : 'Arbeitsgebiet festlegen'}</button>${ar ? '<button class="btn" style="flex:1" data-act="waldReset">Zurücksetzen</button>' : ''}</div>
      <div class="hint">${ar ? `Die Holzknechte fällen nur im Kreis (${W.radius} m). ${ar.keep ? 'Was sie fällen, bleibt Wiese.' : 'Was sie fällen, wächst nach.'}` : `Ohne Zuweisung fällen sie den nächsten Baum bei der Hütte. Ein Arbeitsgebiet (höchstens ${W.maxDist} m entfernt) schlägt gezielt eine Lichtung oder Schneise.`}</div>`;
    return h;
  };
  UI.ext.act.waldArea = sel => { if (assign === sel.ref.id) cancel(); else begin(sel.ref.id); };
  UI.ext.act.waldReset = sel => { cancel(); Sim.wald.clearArea(sel.ref.id); Sound.play('click'); UI.refresh(); };
  UI.ext.act.waldKeep0 = sel => { Sim.wald.setKeep(sel.ref.id, false); UI.refresh(); };
  UI.ext.act.waldKeep1 = sel => { Sim.wald.setKeep(sel.ref.id, true); UI.refresh(); };

  // ------------------------------- Zuweisen --------------------------------
  function showBar(on) {
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'wald-bar';
      bar.style.cssText = 'position:fixed;left:50%;top:74px;transform:translateX(-50%);z-index:7;display:none;align-items:center;gap:10px;padding:8px 14px;border-radius:10px;background:rgba(38,26,16,.92);border:2px solid #b98a3c;color:#f6ead2;font-weight:600;font-size:15px;box-shadow:0 4px 14px rgba(0,0,0,.45);max-width:92vw';
      bar.innerHTML = `<span>${IS_TOUCH ? 'Tippe' : 'Klicke'} auf die Stelle, an der gefällt werden soll</span><button class="btn" style="margin:0;padding:5px 12px">Abbrechen</button>`;
      bar.addEventListener('pointerdown', e => e.stopPropagation());
      bar.querySelector('button').addEventListener('click', () => { cancel(); Sound.play('click'); });
      document.body.appendChild(bar);
    }
    bar.style.display = on ? 'flex' : 'none';
  }
  function begin(id) { if (!Sim.wald.info(id)) return; assign = id; mouse = null; showBar(true); UI.refresh(); }
  function cancel() { if (!assign) return; assign = 0; showBar(false); if (UI.refresh) UI.refresh(); }
  function hook() {
    hooked = true;
    Game.hooks.click.push((sx, sy) => {
      if (!assign) return false;
      const g = Gfx.groundAt(sx, sy); if (!g) return true;
      const r = Sim.wald.setArea(assign, g.x, g.z);
      if (!r.ok) { Sound.play('error'); UI.toast(r.why, 'warn'); mouse = [sx, sy]; return true; }   // Modus bleibt an: gleich noch einmal versuchen
      Sound.play('click'); const b = Sim.getB(assign), i = Sim.wald.info(assign);
      UI.toast(i.trees ? `Arbeitsgebiet festgelegt: ${i.trees} Bäume.` : 'Arbeitsgebiet festgelegt – dort steht gerade kein Baum.', i.trees ? 'good' : undefined);
      cancel(); if (b) UI.select({ kind: 'building', ref: b });
      return true;
    });
    Game.hooks.rclick.push(() => { if (!assign) return false; cancel(); return true; });
    Game.canvas.addEventListener('pointermove', e => { if (assign && e.pointerType === 'mouse') mouse = [e.clientX, e.clientY]; });
    window.addEventListener('keydown', e => { if (assign && e.key === 'Escape') { cancel(); e.stopImmediatePropagation(); } }, true);
  }

  // ---------------------------------- Ring ---------------------------------
  let ringMat = null, ringBad = null, areaRing = null, areaKey = '', prevRing = null, prevKey = '';
  function ringMesh(cx, cz, R, mat) {
    const N = 96, pos = [];
    const pt = (ang, r) => { const x = cx + Math.sin(ang) * r, z = cz + Math.cos(ang) * r; return [x, Terrain.h(x, z) + 0.45, z]; };
    for (let i = 0; i < N; i++) {
      if (i % 3 === 2) continue;   // gestrichelt
      const a0 = i / N * TAU, a1 = (i + 1) / N * TAU, p0 = pt(a0, R - 0.3), p1 = pt(a0, R + 0.3), p2 = pt(a1, R - 0.3), p3 = pt(a1, R + 0.3);
      pos.push(...p0, ...p1, ...p2, ...p2, ...p1, ...p3);
    }
    // Kreuz in der Mitte
    for (const [dx, dz] of [[1, 0], [0, 1]]) { const a = [cx - dx * 1.6 - dz * 0.2, 0, cz - dz * 1.6 - dx * 0.2], b = [cx + dx * 1.6 - dz * 0.2, 0, cz + dz * 1.6 - dx * 0.2], c = [cx - dx * 1.6 + dz * 0.2, 0, cz - dz * 1.6 + dx * 0.2], d = [cx + dx * 1.6 + dz * 0.2, 0, cz + dz * 1.6 + dx * 0.2]; for (const p of [a, b, c, c, b, d]) pos.push(p[0], Terrain.h(p[0], p[2]) + 0.5, p[2]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 7; Gfx.scene.add(m); return m;
  }
  const drop = m => { if (m) { Gfx.scene.remove(m); m.geometry.dispose(); } return null; };

  // --------------------------- markierte Bäume -----------------------------
  // Ein heller Ring um den Stamm und ein kleiner Wimpel über dem Wipfel (von oben sieht man den Stamm nicht) – eigene Instanzen,
  // die Baumkacheln bleiben unberührt.
  const MAX = 600; let bands = null, flags = null, marksDirty = true;
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  function buildMarks() {
    const mk = (geo, col) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }), MAX); m.count = 0; m.frustumCulled = false; m.renderOrder = 4; Gfx.scene.add(m); return m; };
    bands = mk(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 10, 1, true), new THREE.Color(1.35, 0.5, 0.08));
    flags = mk(new THREE.OctahedronGeometry(0.55, 0), new THREE.Color(1.5, 0.62, 0.1));
  }
  function syncMarks() {
    marksDirty = false;
    if (!bands) buildMarks();
    const idx = Sim.S && Sim.wald ? Sim.wald.marks() : []; let n = 0;
    for (const i of idx) {
      if (n >= MAX) break; const t = World.trees[i], y = Terrain.h(t.x, t.z);
      bands.setMatrixAt(n, m4.compose(v3.set(t.x, y + 1.0 * t.s, t.z), q4.identity(), s3.set(t.s, 1, t.s)));
      flags.setMatrixAt(n, m4.compose(v3.set(t.x, y + 10.4 * t.s, t.z), q4.identity(), s3.set(1, 1.5, 1)));
      n++;
    }
    bands.count = flags.count = n; bands.instanceMatrix.needsUpdate = flags.instanceMatrix.needsUpdate = true;
  }
  Bus.on('wald:marks', () => { marksDirty = true; });
  Bus.on('wald:area', () => { areaKey = ''; if (UI.refresh && hutSel()) UI.refresh(); });
  Bus.on('wald:cleared', () => { if (UI.refresh) UI.refresh(); });
  Bus.on('map:build', () => { marksDirty = true; areaKey = prevKey = ''; });

  Gfx.hooks.reset.push(() => { assign = 0; if (bar) showBar(false); areaRing = drop(areaRing); prevRing = drop(prevRing); areaKey = prevKey = ''; marksDirty = true; });
  Gfx.hooks.update.push((S, dt) => {
    if (!hooked) { try { if (Game && Game.hooks) hook(); } catch (e) { /* Game entsteht erst nach dem ersten Bild */ } }
    if (marksDirty) syncMarks();
    if (flags && flags.count) { const k = 1 + Math.sin(GfxCore.U.uTime.value * 3) * 0.12; flags.material.color.setRGB(1.5 * k, 0.62 * k, 0.1); }
    if (!ringMat) { const mk = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8, depthWrite: false, depthTest: false, side: THREE.DoubleSide }); ringMat = mk(new THREE.Color(1.3, 0.75, 0.2)); ringBad = mk(new THREE.Color(1.3, 0.25, 0.15)); }
    // Ring des gesetzten Gebiets: solange die Hütte ausgewählt ist (oder gerade zugewiesen wird)
    const b = assign ? Sim.getB(assign) : hutSel();
    if (assign && !b) cancel();
    const key = b && b.area ? `${b.id}:${b.area.x}:${b.area.z}` : '';
    if (key !== areaKey) { areaKey = key; areaRing = drop(areaRing); if (key) areaRing = ringMesh(b.area.x, b.area.z, W.radius, ringMat); }
    // Vorschau unter dem Mauszeiger
    let pk = '';
    if (assign && mouse) { const g = Gfx.groundAt(mouse[0], mouse[1]); if (g) pk = `${Math.round(g.x)}:${Math.round(g.z)}:${Sim.wald.areaCheck(assign, g.x, g.z).ok ? 1 : 0}`; }
    if (pk !== prevKey) { prevKey = pk; prevRing = drop(prevRing); if (pk) { const p = pk.split(':'); prevRing = ringMesh(+p[0], +p[1], W.radius, p[2] === '1' ? ringMat : ringBad); } }
  });

  // -------------------------------- Almanach -------------------------------
  UI.ext.almanach.push({ id: 'wald', title: 'Wald und Rodung', html: () => {
    const F = typeof Almanach !== 'undefined' ? Almanach.fmt : null, pct = v => Math.round(v * 100) + ' %', sek = s => F ? F.sek(s) : s + ' s';
    return `<h3>Wald und Rodung</h3>
      <p>Der Wald ist Rohstoff, Hindernis und Schutz zugleich. Wo die Bäume dicht stehen, kommen Leute nur mit etwa ${pct(W.slow)} ihrer Geschwindigkeit voran, das Vieh noch langsamer – auch Wölfe, Diebe und Wanderer. Wer einen Weg sucht, meidet den Wald, wenn die Wiese, der Saumpfad oder eine geschlagene Schneise schneller ist.</p>
      <h4>Arbeitsgebiet der Holzfällerhütte</h4>
      <p>Ohne Auftrag fällen die Holzknechte den nächsten Baum im Umkreis von ${W.hutRange} m um ihre Hütte. Im Fenster der Hütte legst du mit <b>„Arbeitsgebiet festlegen“</b> und einem Klick auf die Karte einen Kreis von ${W.radius} m fest (höchstens ${W.maxDist} m von der Hütte): Dann fällen sie nur dort – auch jenseits einer Brücke. Ist das Gebiet kahl, warten sie; den übrigen Wald rühren sie nicht an. <b>„Zurücksetzen“</b> hebt den Auftrag auf.</p>
      <p>Gefällte Bäume wachsen nach ${sek(BALANCE.treeRegrow)} nach. Mit <b>„Bleibt Wiese“</b> bleibt die gerodete Fläche frei – so entsteht eine Lichtung für eine neue Alm oder eine Schneise zur Brücke.</p>
      <h4>Bauen im Wald</h4>
      <p>Stehen Bäume auf einem Bauplatz, werden sie markiert (heller Ring am Stamm, Wimpel über dem Wipfel) und zuerst gefällt; erst dann beginnt der Bau. Holzknechte im Umkreis von ${W.reach} m ihrer Hütte roden solche Plätze vor aller anderen Arbeit und bringen dafür wie immer ${BALANCE.boardsPerTree} Bretter je Baum. Ist kein Holzknecht in Reichweite, greifen die Bauleute selbst zur Axt: langsam (ein Baum in ${sek(W.selfClear)}) und ohne Bretter. Die Bauvorschau sagt vorher, wie viele Bäume fallen müssen.</p>
      <h4>Schutzwald</h4>
      <p>Bäume am Hang über einem Gebäude bremsen Muren und Lawinen. Liegt solcher Schutzwald in einem Arbeitsgebiet, warnt das Fenster der Holzfällerhütte – dort lieber nicht roden oder zumindest nachwachsen lassen.</p>`;
  } });

  return { begin, cancel, get assigning() { return assign; } };
})();
