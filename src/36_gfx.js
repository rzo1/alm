// ---------------------------------------------------------------------------
// RENDERING – FASSADE: verbindet Spielzustand und Szene (Gebäude, Figuren, Tiere,
// Partikel, Regen, Blitze, Kamera, Auswahl, Bauvorschau, Vorschaubilder)
// ---------------------------------------------------------------------------
const Gfx = (() => {
  let scene, camera, renderer;
  const bObj = new Map(), aObj = new Map(), cObj = new Map(), bushObj = [];
  let traderObj = null, muleObj = null, mule = null;
  const falling = [], bolts = [];
  let sel = null, hover = null;
  const v3 = new THREE.Vector3(), v3b = new THREE.Vector3();
  // Erweiterungspunkte: reset(S) nach Laden/Neustart, update(S, dt, night) je Bild, pick(ray, test, sphereT, big) für eigene anklickbare Dinge
  const HOOKS = { reset: Guard.list(), update: Guard.list(), pick: Guard.list() };   // abgesichert: ein Fehler in einem Modul hält die übrigen nicht auf
  // Szenenobjekt entfernen und seine Geometrien freigeben (scene.remove allein lässt die Puffer in der Grafikkarte liegen).
  // Geometrien, die sich mehrere Objekte teilen, kennzeichnet ihr Besitzer mit share(geo) – sie bleiben erhalten. Materialien bleiben
  // unberührt (sie werden durchweg geteilt).
  const share = geo => { if (geo) geo.userData.shared = true; return geo; };
  function drop(obj) {
    if (!obj) return;
    if (obj.parent) obj.parent.remove(obj);
    const skeletons = new Set();
    obj.traverse(c => { const g = c.geometry; if (g && !g.userData.shared) g.dispose(); if (c.skeleton) skeletons.add(c.skeleton); });
    for (const skeleton of skeletons) skeleton.dispose();
  }

  // ------------------------------- Kamera ----------------------------------
  const Cam = {
    x: 0, z: 0, dist: 60, az: 0.35, tilt: 0, tx: 0, tz: 0, tdist: 60, taz: 0.35, ttilt: 0, cine: null, orbit: null, lift: 0, tlift: 0, pitch: 0.7, fade: 1, tfade: 1, dofBoost: 0,
    set(o, snap) {
      if (o.x !== undefined) this.tx = o.x; if (o.z !== undefined) this.tz = o.z; if (o.dist !== undefined) this.tdist = o.dist; if (o.az !== undefined) this.taz = o.az; if (o.tilt !== undefined) this.ttilt = o.tilt;
      if (snap) { this.x = this.tx; this.z = this.tz; this.dist = this.tdist; this.az = this.taz; this.tilt = this.ttilt; }
    },
    clampTargets() {
      const r = Math.hypot(this.tx, this.tz), max = Terrain.PLAY_R - 2;
      if (r > max) {   // außerhalb der Spielfläche nur im Streifen des Gipfelanstiegs (Terrain.view): sonst zurück an den nächstgelegenen Rand
        const v = Terrain.view, cx = this.tx * max / r, cz = this.tz * max / r; let ok = false, px = cx, pz = cz;
        if (v) {
          const dx = v.bx - v.ax, dz = v.bz - v.az, t = clamp(((this.tx - v.ax) * dx + (this.tz - v.az) * dz) / (dx * dx + dz * dz || 1), 0, 1), qx = v.ax + dx * t, qz = v.az + dz * t, d = Math.hypot(this.tx - qx, this.tz - qz);
          if (d <= v.r) ok = true; else if (d - v.r < r - max) { px = qx + (this.tx - qx) * v.r / d; pz = qz + (this.tz - qz) * v.r / d; }
        }
        if (!ok) { this.tx = px; this.tz = pz; }
      }
      this.tdist = clamp(this.tdist, 14, 63 + Terrain.PLAY_R);   // klein: 165; größere Karten lassen sich weiter überblicken this.ttilt = clamp(this.ttilt, -0.3, 0.3);
    },
    update(dt) {
      let px, py, pz, lx, ly, lz;
      if (this.cine) {
        const c = this.cine; c.t += dt;
        const u = clamp(c.t / c.dur, 0, 1) * (c.keys.length - 1), i = Math.min(c.keys.length - 2, Math.floor(u)), f = u - i;
        const k = (j) => c.keys[clamp(j, 0, c.keys.length - 1)];
        const cr = (p) => { const a = k(i - 1)[p], b = k(i)[p], cc = k(i + 1)[p], d = k(i + 2)[p]; return 0.5 * ((2 * b) + (-a + cc) * f + (2 * a - 5 * b + 4 * cc - d) * f * f + (-a + 3 * b - 3 * cc + d) * f * f * f); };
        this.x = this.tx = cr('x'); this.z = this.tz = cr('z'); this.dist = this.tdist = cr('dist'); this.az = this.taz = cr('az'); this.pitch = cr('pitch');
        if (c.t >= c.dur && !c.loop) { const cb = c.onDone; this.cine = null; if (cb) cb(); }
        else if (c.t >= c.dur) c.t = 0;
      } else {
        this.clampTargets();
        const k = 1 - Math.exp(-dt * 9);
        this.x = lerp(this.x, this.tx, k); this.z = lerp(this.z, this.tz, k); this.dist = lerp(this.dist, this.tdist, k); this.az = lerp(this.az, this.taz, k); this.tilt = lerp(this.tilt, this.ttilt, k);
        this.pitch = clamp(lerp(0.44, 0.98, smooth(16, 150, this.dist)) + this.tilt, 0.2, 1.3);
        if (this.orbit) { this.taz += this.orbit.speed * dt; this.az = this.taz; this.pitch = this.orbit.pitch; }
      }
      const fy = Terrain.h(this.x, this.z) + 1.0, cp = Math.cos(this.pitch);
      px = this.x + Math.sin(this.az) * cp * this.dist; pz = this.z + Math.cos(this.az) * cp * this.dist; py = fy + Math.sin(this.pitch) * this.dist;
      py = Math.max(py, Terrain.h(px, pz) + 2.5);
      this.lift = lerp(this.lift, this.tlift, Math.min(1, dt * 1.5));
      camera.position.set(px, py, pz); camera.lookAt(this.x, fy + this.lift, this.z);
      this.fade = lerp(this.fade, this.tfade, Math.min(1, dt * 2.2));
    },
    focus() { return v3.set(this.x, Terrain.h(this.x, this.z), this.z); },
  };

  let uiDt = 0, uiZeit = 0, still = false;   // Echtzeit seit dem letzten Bild, ihre Summe, Spiel pausiert (siehe update)
  // ------------------------------ Partikel ---------------------------------
  const PN = 1100, P = { pos: new Float32Array(PN * 3), size: new Float32Array(PN), alpha: new Float32Array(PN), col: new Float32Array(PN * 3), data: [], next: 0 };
  let pMesh, rainMesh, rainMat;
  function initParticles() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P.pos, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(P.size, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(P.alpha, 1)); g.setAttribute('aCol', new THREE.BufferAttribute(P.col, 3));
    for (let i = 0; i < PN; i++) P.data.push({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, a: 0 });
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uScale: { value: 500 }, uMaxPx: { value: 300 }, uSunCol: GfxCore.U.uSunCol, uAmbCol: GfxCore.U.uAmbCol },
      vertexShader: `attribute float aSize, aAlpha; attribute vec3 aCol; varying float vA; varying vec3 vC; uniform float uScale, uMaxPx;
        // Nahe der Kamera würde ein Rauchballen zur bildfüllenden Fläche: die Größe am Bildschirm ist gedeckelt (uMaxPx), und große Ballen
        // dünnen zur Kamera hin aus (ab 12 m, bei 2,5 m unsichtbar) – kleine Teilchen (Späne, Funken) bleiben, wie sie sind.
        void main(){ vC = aCol; vec4 mv = modelViewMatrix*vec4(position,1.); float d = max(1., -mv.z), ps = max(aSize, 0.001)*uScale/d, lim = min(ps, uMaxPx);
          vA = aAlpha*mix(1., smoothstep(2.5, 12., d), smoothstep(0.9, 2.2, aSize))*(lim/ps); gl_PointSize = lim; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying float vA; varying vec3 vC; uniform vec3 uSunCol, uAmbCol;
        void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5, 0.12, d)*vA; if (a < 0.004) discard;
          gl_FragColor = vec4(vC*(uAmbCol*0.20 + uSunCol*0.16), a); }`,
    });
    pMesh = new THREE.Points(g, m); pMesh.frustumCulled = false; pMesh.renderOrder = 4; scene.add(pMesh);
  }
  function emit(x, y, z, o) {
    const i = P.next; P.next = (P.next + 1) % PN; const d = P.data[i];
    d.life = d.max = o.life; d.vx = o.vx || 0; d.vy = o.vy || 0; d.vz = o.vz || 0; d.s0 = o.s0; d.s1 = o.s1; d.a = o.a; d.drag = o.drag || 0; d.wind = o.wind || 0; d.grav = o.grav || 0; d.wach = still;
    P.pos[i * 3] = x; P.pos[i * 3 + 1] = y; P.pos[i * 3 + 2] = z; P.col[i * 3] = o.r; P.col[i * 3 + 1] = o.g; P.col[i * 3 + 2] = o.b;
  }
  const smoke = (x, y, z, k = 1) => emit(x + (Math.random() - 0.5) * 0.15, y, z + (Math.random() - 0.5) * 0.15, { life: 4.5 + Math.random() * 2.5, vx: (Math.random() - 0.5) * 0.2, vy: 0.9 + Math.random() * 0.5, vz: (Math.random() - 0.5) * 0.2, s0: 0.5, s1: 2.6 + Math.random() * 1.6, a: 0.34 * k, r: 0.8, g: 0.8, b: 0.82, wind: 1 });
  function dust(x, y, z, n = 6, spread = 1.5) {
    for (let i = 0; i < n; i++) emit(x + (Math.random() - 0.5) * spread, y + Math.random() * 0.4, z + (Math.random() - 0.5) * spread, { life: 1 + Math.random() * 0.9, vx: (Math.random() - 0.5) * 1.6, vy: 0.5 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 1.6, s0: 0.5, s1: 1.9, a: 0.42, r: 0.62, g: 0.52, b: 0.4, drag: 1.5 });
  }
  function chips(x, y, z) { for (let i = 0; i < 5; i++) emit(x, y, z, { life: 0.6 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2, vz: (Math.random() - 0.5) * 3, s0: 0.16, s1: 0.1, a: 1, r: 0.9, g: 0.72, b: 0.45, drag: 0.5, grav: 1 }); }
  // Bei Pause (dt = 0) steht auch Rauch in der Luft. Was erst während der Pause entsteht (Staub beim Setzen oder Abreißen), läuft in Echtzeit (d.wach).
  function updateParticles(weltDt, wind) {
    for (let i = 0; i < PN; i++) {
      const d = P.data[i]; if (d.life <= 0) { if (P.alpha[i] !== 0) P.alpha[i] = 0; continue; }
      const dt = d.wach ? uiDt : weltDt; d.life -= dt; const t = 1 - d.life / d.max;
      if (d.grav) d.vy -= 9 * dt;
      if (d.drag) { const f = Math.max(0, 1 - d.drag * dt); d.vx *= f; d.vy *= f; d.vz *= f; }
      P.pos[i * 3] += (d.vx + d.wind * wind * 0.9 * t) * dt; P.pos[i * 3 + 1] += d.vy * dt; P.pos[i * 3 + 2] += (d.vz + d.wind * wind * 0.35 * t) * dt;
      P.size[i] = lerp(d.s0, d.s1, t); P.alpha[i] = d.a * Math.min(1, t * 6) * (1 - t) * (1 - t);
    }
    const a = pMesh.geometry.attributes; a.position.needsUpdate = a.aSize.needsUpdate = a.aAlpha.needsUpdate = a.aCol.needsUpdate = true;
    pMesh.material.uniforms.uScale.value = renderer.domElement.height * camera.projectionMatrix.elements[5] * 0.5; pMesh.material.uniforms.uMaxPx.value = renderer.domElement.height * 0.2;
  }
  // ----------------------------- Lebensbalken ------------------------------
  // Eine Anzeige für alle (Feinde, Wehrleute und Verwundete, Vieh, Untote): Module rufen in ihrem Gfx.hooks.update je Bild
  // Gfx.bar(x, y, z, anteil, Gfx.BAR.art) – y ist die Scheitelhöhe der Figur. Der Balken steht knapp darüber, ist immer zur Kamera
  // gedreht und am Bildschirm etwa gleich groß (nah höchstens 56, in der Totalen 14 Bildpunkte breit) statt mit der Figur zu wachsen.
  // Aufbau von außen nach innen: heller Saum (nachts gedämpft), deckend dunkler Grund, farbige Füllung von links.
  // Er wird wie die Figur verdeckt; hinter Bäumen und Wänden bleibt nur ein blasser Schatten des Balkens stehen.
  const BAR = { own: new THREE.Color(0.3, 0.95, 0.25), foe: new THREE.Color(1.0, 0.13, 0.09), cow: new THREE.Color(1.1, 0.85, 0.2), undead: new THREE.Color(0.55, 1.1, 0.35) };
  const bars = [], barR = new THREE.Vector3(), barF = new THREE.Vector3(), barRim = new THREE.Color(); let barN = 0, barPx = 500;
  function barsBegin() { barN = 0; camera.updateMatrixWorld(); barR.setFromMatrixColumn(camera.matrixWorld, 0); camera.getWorldDirection(barF); barPx = innerHeight * camera.projectionMatrix.elements[5] * 0.5; barRim.setScalar(0.92 - 0.5 * clamp(GfxCore.env.night || 0, 0, 1)); barRim.b *= 0.86; }
  function barsEnd() { for (let i = barN; i < bars.length; i++) if (bars[i].bg.visible) bars[i].rim.visible = bars[i].bg.visible = bars[i].fg.visible = bars[i].gh.visible = false; }
  function bar(x, y, z, frac, col) {
    const cp = camera.position, dx = cp.x - x, dy = cp.y - y, dz = cp.z - z, depth = -(dx * barF.x + dy * barF.y + dz * barF.z);
    if (depth < 2) return;                                   // hinter oder unmittelbar vor der Kamera
    let b = bars[barN];
    if (!b) {
      const mk = (o, ro) => { const s = new THREE.Sprite(new THREE.SpriteMaterial(Object.assign({ transparent: true, depthWrite: false, fog: false }, o))); s.renderOrder = ro; scene.add(s); return s; };
      // Heller Saum um einen deckend dunklen Grund: der leere Teil des Balkens bleibt vor dunklem Wald (Saum) wie auf Schnee (Grund) lesbar.
      // Der Grund ist deckend – halb durchsichtig schlug gleißender Schnee durch und ließ ihn zu blassem Graublau werden.
      b = bars[barN] = { rim: mk({ color: 0xffffff, opacity: 0.85 }, 8.5), bg: mk({ color: 0x0d0907 }, 9), fg: mk({ color: 0xffffff }, 10), gh: mk({ color: 0xffffff, opacity: 0.3, depthFunc: THREE.GreaterDepth }, 9) };
      b.fg.center.set(0, 0.5); b.gh.center.set(0, 0.5);
    }
    barN++;
    const ppu = barPx / depth, wpx = clamp(1.1 * ppu, 14, 56), w = wpx / ppu, h = clamp(wpx * 0.11, 2.5, 5.5) / ppu, e = 2 / ppu, f = Math.max(0.02, clamp(frac, 0, 1));
    const pull = Math.min(0.7, depth * 0.3) / Math.hypot(dx, dy, dz);      // ein Stück zur Kamera: der Balken steckt nicht im eigenen Hut oder in der Wand daneben
    x += dx * pull; y += dy * pull + h * 0.5 + 5 / ppu; z += dz * pull;
    b.rim.visible = b.bg.visible = b.fg.visible = b.gh.visible = true;
    b.rim.position.set(x, y, z); b.rim.scale.set(w + e * 2, h + e * 2, 1); b.rim.material.color.copy(barRim);
    b.bg.position.set(x, y, z); b.bg.scale.set(w + e, h + e, 1);
    b.fg.position.set(x - barR.x * w / 2, y - barR.y * w / 2, z - barR.z * w / 2); b.fg.scale.set(w * f, h, 1); b.fg.material.color.copy(col);
    b.gh.position.copy(b.fg.position); b.gh.scale.copy(b.fg.scale); b.gh.material.color.copy(col);
  }
  function buildRain(q) {
    if (rainMesh) { scene.remove(rainMesh); rainMesh.geometry.dispose(); }
    const n = q.rain, base = new Float32Array(n * 2 * 3), end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); for (let k = 0; k < 2; k++) { base.set([x, y, z], (i * 2 + k) * 3); end[i * 2 + k] = k; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(base, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    rainMat = rainMat || new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: GfxCore.U.uTime, uC: { value: new THREE.Vector3() }, uRain: { value: 0 }, uAmbCol: GfxCore.U.uAmbCol, uWind: GfxCore.U.uWind, uHi: { value: new THREE.Vector4() }, uHiR: { value: 200 } },
      vertexShader: `attribute float aEnd; uniform float uTime, uRain, uWind; uniform vec3 uC; uniform vec4 uHi; uniform float uHiR; varying float vA;
        void main(){ vec3 b = position; vec3 p; float sp = 46. + b.x*14.;
          p.y = mod(b.y*70. - uTime*sp, 70.) - 28.;
          p.xz = mod(b.xz*100. + vec2(uTime*uWind*5., uTime*uWind*2.) - uC.xz, 100.) - 50.;
          vec3 w = uC + p; w += aEnd*vec3(0.12*uWind, -1.5, 0.05*uWind);
          vA = step(fract(b.z*17.37 + b.x*3.1), uRain) * (0.35 + 0.3*b.y);
          if (uHi.z > 0.) {   // Bergalm im Wettersturz: über der Stufe fällt Schnee statt Regen. Maßgeblich ist der Boden, vor dem der Streifen im Bild steht
            vec3 d = w - cameraPosition; float t = clamp(d.y < -1e-3 ? (uHi.w - cameraPosition.y)/d.y : 1e4, 1., uHiR/max(length(d), 1.));   // (Sehstrahl bis zur Höhe des Kameraziels) – der Regen setzt erst talwärts des Schneebands ein
            vA *= 1. - uHi.z*(1. - smoothstep(uHi.x, uHi.x + 2.*uHi.y, cameraPosition.z + d.z*t)); }
          gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); }`,
      fragmentShader: `varying float vA; uniform vec3 uAmbCol; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(vec3(0.75,0.82,0.95)*(uAmbCol*0.8+0.12), vA); }`,
    });
    rainMesh = new THREE.LineSegments(g, rainMat); rainMesh.frustumCulled = false; rainMesh.renderOrder = 6; scene.add(rainMesh);
  }
  function lightning(x, z) {
    const y0 = Terrain.h(x, z), pts = [], top = y0 + 300, dx = (Math.random() - 0.5) * 120, dz = (Math.random() - 0.5) * 60, n = 16;
    for (let i = 0; i <= n; i++) { const t = i / n, j = Math.sin(t * Math.PI) * 14; pts.push(new THREE.Vector3(x + dx * (1 - t) + (Math.random() - 0.5) * j, lerp(top, y0, t), z + dz * (1 - t) + (Math.random() - 0.5) * j)); }
    const pos = [], idx = [];
    const ribbon = (list, w) => { for (const off of [[1, 0], [0, 1]]) { const b = pos.length / 3; list.forEach((p, i) => { pos.push(p.x - off[0] * w, p.y, p.z - off[1] * w, p.x + off[0] * w, p.y, p.z + off[1] * w); if (i) { const a = b + (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }); } };
    ribbon(pts, 0.9);
    for (let k = 0; k < 2; k++) { const s = 4 + Math.floor(Math.random() * 7), br = [pts[s].clone()], dir = new THREE.Vector3(Math.random() - 0.5, -0.5, Math.random() - 0.5).multiplyScalar(20); for (let i = 1; i < 6; i++) br.push(br[i - 1].clone().add(dir).add(new THREE.Vector3((Math.random() - 0.5) * 9, 0, (Math.random() - 0.5) * 9))); ribbon(br, 0.4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 10, 14), side: THREE.DoubleSide, transparent: true })); m.frustumCulled = false;
    scene.add(m); bolts.push({ m, t: 0.28 }); GfxCore.lightningFlash();
    dust(x, y0 + 0.5, z, 12, 3);
  }

  // ------------------------- Hilfsobjekte (Ringe, Marker) ------------------
  let selRing, hoverRing, marker, markerRing, markerFn = null, ghost = null, ghostType = null, ghostKey = '';
  function initHelpers() {
    const ringMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide });
    const rg = new THREE.RingGeometry(0.94, 1.0, 56); rg.rotateX(-Math.PI / 2);
    selRing = new THREE.Mesh(rg, ringMat(new THREE.Color(1.15, 0.85, 0.25), 0.9)); hoverRing = new THREE.Mesh(rg, ringMat(new THREE.Color(1.0, 0.95, 0.8), 0.45));
    for (const r of [selRing, hoverRing]) { r.visible = false; r.renderOrder = 8; scene.add(r); }
    marker = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.2, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.05, 0.2) })); cone.rotation.x = Math.PI; cone.position.y = 1.1;
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6, 0.5), cone.material); stem.position.y = 3.0; marker.add(cone, stem);
    markerRing = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.0, 40).rotateX(-Math.PI / 2), ringMat(new THREE.Color(1.3, 0.95, 0.25), 0.8)); markerRing.renderOrder = 8;
    marker.visible = markerRing.visible = false; scene.add(marker, markerRing);
  }
  const setMarker = fn => { markerFn = typeof fn === 'function' ? fn : fn ? () => fn : null; };
  function setGhost(type, x, z, rot, ok) {
    if (!type) { if (ghost) { drop(ghost); ghost = null; ghostType = null; } return; }
    const key = BUILDINGS[type].open ? `${x}|${z}|${rot}` : type;
    if (ghostType !== type || key !== ghostKey) {
      if (ghost) drop(ghost);
      const fake = { type, x, z, rot }, y0 = baseY(fake);
      ghost = Models.ghost(type, (lx, lz) => { const w = Sim.localToWorld(fake, lx, lz); return Terrain.h(w[0], w[1]) - y0; });
      ghostType = type; ghostKey = key; scene.add(ghost);
    }
    const fake = { type, x, z, rot };
    ghost.position.set(x, baseY(fake), z); ghost.rotation.y = rot * Math.PI / 2;
    const mat = ok ? Models.M.ghostOk : Models.M.ghostBad;
    ghost.traverse(o => { if (o.isMesh) o.material = mat; });
  }

  // ------------------------------- Entities --------------------------------
  function baseY(b) {
    if (BUILDINGS[b.type].open) return Terrain.h(b.x, b.z);
    const r = Sim.rectOf(b.type, b.x, b.z, b.rot);
    return Math.max(Terrain.h(r.x0, r.z0), Terrain.h(r.x1, r.z0), Terrain.h(r.x0, r.z1), Terrain.h(r.x1, r.z1), Terrain.h(b.x, b.z)) - 0.1;
  }
  // Modell passend zur Ausbaustufe in die Gruppe o.g setzen. Die Gruppe selbst bleibt bestehen – andere Module hängen eigene
  // Teile daran und merken sich das Objekt o.
  function setModel(o) {
    const b = o.b, g = o.g;
    for (const c of g.children.slice()) if (c.userData.mdl) drop(c);
    for (const w of o.wheels) drop(w); o.wheels = [];
    const m = Models.building(b.type, o.hAt, { lvl: b.lvl || 0, ref: b });
    o.fix = []; o.reveal = !m.children.some(c => c.userData.fix) && (!!BUILDINGS[b.type].open || m.children.some(c => { c.geometry.computeBoundingBox(); return c.geometry.boundingBox.min.y < -0.7; }));
    for (const c of m.children.slice()) { c.userData.mdl = 1; if (c.userData.fix) o.fix.push(c); g.add(c); }
    g.userData.terrace = g.userData.tritt = undefined; Object.assign(g.userData, m.userData); o.smoke0 = m.userData.smoke || []; o.lvl = b.lvl || 0;
    if (!m.userData.cheese) delete g.userData.cheese;
    if (g.userData.cheese) for (const p of g.userData.cheese) { const w = Models.cheeseWheel(); w.position.fromArray(p); w.visible = false; g.add(w); o.wheels.push(w); }
    setAnnexes(o);
  }
  // Einbauten (Gebäude mit b.host) als Anbauteile am Wirtsgebäude: fester Platz je Einbau, im Bau ein Gerüst
  function setAnnexes(o, skipId) {
    const g = o.g; for (const a of o.annex || []) drop(a);
    o.annex = []; o.aw = [];
    const list = Sim.S ? Sim.S.buildings.filter(q => q.host === o.b.id && q.id !== skipId) : [];
    let sm = o.smoke0;
    if (list.length) Models.annexes(o.b.type, list.map(q => ({ type: q.type, done: q.prog >= 1 })), o.hAt, o.b.lvl || 0).forEach((p, i) => {
      p.traverse(c => { if (c.isMesh) c.userData.mdl = 1; });
      if (p.userData.smoke && p.userData.smoke.length) sm = sm.concat(p.userData.smoke);
      for (const pt of p.userData.cheese || []) { const w = Models.cheeseWheel(); w.scale.setScalar(0.55); w.position.fromArray(pt); w.visible = false; p.add(w); o.aw.push({ w, q: list[i], k: o.aw.filter(e => e.q === list[i]).length }); }
      g.add(p); o.annex.push(p);
    });
    g.userData.smoke = sm;
  }
  // Rohbau: geschlossene Gebäude wachsen in die Höhe (die Stützmauer am Hang bleibt dabei stehen); Gebäude, die dem Gelände folgen
  // (Weide, Dorfplatz, Brücke …), entstehen Stück für Stück – beides, ohne dass am Hang etwas in der Luft hängt.
  function grow(o, k) {
    const g = o.g;
    if (o.reveal) { g.scale.y = 1; for (const c of g.children) if (c.userData.mdl && c.geometry) { if (c.userData.lod) { Bau.reveal(c, k); continue; } const n = c.geometry.attributes.position.count; c.geometry.setDrawRange(0, k >= 1 ? Infinity : Math.floor(n * k / 3) * 3); } }
    else { g.scale.y = Math.max(0.03, k); for (const c of o.fix) c.scale.y = 1 / g.scale.y; }
  }
  function addBuilding(b) {
    if (b.host) { const h = bObj.get(b.host); if (h) setAnnexes(h); return; }   // Einbauten haben kein eigenes Modell, sondern ein Anbauteil am Wirtsgebäude
    const y0 = baseY(b), g = new THREE.Group();
    g.position.set(b.x, y0, b.z); g.rotation.y = b.rot * Math.PI / 2;
    const o = { g, b, y0, done: b.prog >= 1, pop: 0, smokeT: Math.random(), wheels: [], hAt: (lx, lz) => { const w = Sim.localToWorld(b, lx, lz); return Terrain.h(w[0], w[1]) - y0; } };
    setModel(o);
    grow(o, o.done ? 1 : 0);
    scene.add(g); bObj.set(b.id, o); GfxWorld.stampBuilding(b);
  }
  function addAgent(a) { const h = Models.human(a.look, a.v || a.id, undefined, a); h.root.position.set(a.x, Terrain.h(a.x, a.z), a.z); h.tr = 0; scene.add(h.root); aObj.set(a.id, h); }
  function addCow(c) { const q = Models.quadruped('cow', (c.hue || 0) % 3 + 3 * c.id); scene.add(q.root); cObj.set(c.id, q); }
  function clearAll() {
    for (const o of bObj.values()) drop(o.g); bObj.clear();
    for (const o of aObj.values()) drop(o.root); aObj.clear();
    for (const o of cObj.values()) drop(o.root); cObj.clear();
    for (const f of falling) scene.remove(f.m); falling.length = 0;
    removeTrader(); setGhost(null); setMarker(null); selRing.visible = hoverRing.visible = false; sel = hover = null;
    for (const d of P.data) d.life = 0;
  }
  function removeTrader() { if (traderObj) { drop(traderObj.root); drop(muleObj.root); traderObj = muleObj = mule = null; } }
  function addTrader(t) { removeTrader(); traderObj = Models.human('haendler', 99); muleObj = Models.quadruped('mule'); mule = { x: t.x, z: t.z + 3, hd: t.hd }; scene.add(traderObj.root, muleObj.root); }
  function reset(S) {
    clearAll();
    GfxWorld.rebuildMask([]); GfxWorld.syncTrees(S);
    for (const b of S.buildings) addBuilding(b);
    for (const a of S.agents) addAgent(a);
    for (const c of S.cows) addCow(c);
    if (S.trader) addTrader(S.trader);
    Guard.run(HOOKS.reset, 'Gfx.hooks.reset', S);
  }
  // Boden unter einer Figur: das Gelände – oder die aufgemauerte Terrasse eines Hauses am Hang und die Stufen vor der Tür (Figuren steigen hinauf
  // statt bis zum Bauch darin zu stecken). Am Rand der Terrasse auf gut einem halben Meter ansteigend.
  function boden(x, z) {
    let y = Terrain.h(x, z);
    for (const o of bObj.values()) {
      const t = o.g.userData.terrace, T = o.g.userData.tritt, b = o.b; if ((!t && !T) || b.prog < 1 || Math.abs(x - b.x) > 11 || Math.abs(z - b.z) > 11) continue;
      const p = Sim.X.toLocal(b, x, z);
      if (t) { const d = Math.hypot(Math.max(0, t.x0 - p[0], p[0] - t.x1), Math.max(0, t.z0 - p[1], p[1] - t.z1)); if (d < 0.6) y = Math.max(y, lerp(o.y0 + t.top, y, d / 0.6)); }
      if (T) for (const s of T) if (p[0] > s[0] && p[0] < s[1] && p[1] > s[2] && p[1] < s[3]) y = Math.max(y, o.y0 + s[4]);
    }
    return y;
  }
  function place(obj, x, z, hd, dt, lean) {
    const ziel = boden(x, z), y0 = obj.position.y, nah = Math.abs(obj.position.x - x) + Math.abs(obj.position.z - z) < 2 && Math.abs(ziel - y0) < 3;
    const y = nah && ziel > Terrain.h(x, z) + 0.05 ? lerp(y0, ziel, Math.min(1, dt * 9)) : ziel;   // Stufen weich nehmen
    obj.position.set(x, y, z);
    obj.rotation.y = angLerp(obj.rotation.y, hd, Math.min(1, dt * 9));
    if (lean) { const e = 0.9, s = Math.sin(obj.rotation.y), c = Math.cos(obj.rotation.y); obj.rotation.x = lerp(obj.rotation.x, -Math.atan2(Terrain.h(x + s * e, z + c * e) - Terrain.h(x - s * e, z - c * e), 2 * e), Math.min(1, dt * 6)); }
  }
  const pale = new THREE.Color(0xf4ecc4), ripe = new THREE.Color(0xd9962a);
  let tintBushes = null, bushSeason = 'sommer';
  function updateEntities(S, dt, night) {
    if (tintBushes && S.season !== bushSeason && SEASONS[S.season]) tintBushes(S.season);
    for (const o of bObj.values()) {
      const b = o.b; Bau.lod(o.g, camera);
      if (b.prog < 1) {
        grow(o, 0.03 + 0.97 * smooth(0, 1, b.prog));
        if (Math.random() < dt * 9) { const r = Sim.rectOf(b.type, b.x, b.z, b.rot); dust(lerp(r.x0, r.x1, Math.random()), o.y0 + 0.2, lerp(r.z0, r.z1, Math.random()), 1, 0.5); }
      } else {
        if (!o.done) { o.done = true; o.pop = 1; const r = Sim.rectOf(b.type, b.x, b.z, b.rot); for (let i = 0; i < 14; i++) dust(lerp(r.x0, r.x1, Math.random()), o.y0 + 0.3, lerp(r.z0, r.z1, Math.random()), 1, 0.6); }
        o.pop = Math.max(0, o.pop - uiDt * 2.5); grow(o, 1 + Math.sin(o.pop * Math.PI) * 0.06);
        if ((b.lvl || 0) !== o.lvl) setModel(o);                                   // Ausbaustufe geändert (z. B. geladen): Modell tauschen
        if (b.up > 0) {                                                            // Umbau: Gerüst ums Haus, etwas Staub
          if (!o.scaf) { o.scaf = Models.scaffold(b.type, o.hAt); o.scaf.traverse(c => { c.castShadow = false; }); o.g.add(o.scaf); }
          o.scaf.visible = true;
          if (Math.random() < dt * 4) { const r = Sim.rectOf(b.type, b.x, b.z, b.rot); dust(lerp(r.x0, r.x1, Math.random()), o.y0 + 1 + Math.random() * 3, lerp(r.z0, r.z1, Math.random()), 1, 0.5); }
        } else if (o.scaf) o.scaf.visible = false;
        for (const e of o.aw) { const s = e.q.slots && e.q.slots[e.k]; e.w.visible = s !== undefined; if (e.w.visible) e.w.material.color.copy(pale).lerp(ripe, s); }
        const sm = o.g.userData.smoke;
        if (sm.length) {
          const busy = b.busyT > 0, evening = night > 0.2 || S.clock < 8 || S.clock > 18;
          o.smokeT -= dt * (busy ? 2.4 : evening || b.type === 'sennerei' || b.type === 'sudhuette' ? 1 : 0.35);
          if (o.smokeT <= 0) { o.smokeT = 0.16; for (const p of sm) if (Math.random() < p[3] * 0.6) { v3.set(p[0], p[1], p[2]); o.g.localToWorld(v3); smoke(v3.x, v3.y, v3.z, busy ? 1.2 : 0.8); } }
        }
        for (let i = 0; i < o.wheels.length; i++) { const w = o.wheels[i], s = b.slots && b.slots[i]; w.visible = s !== undefined; if (w.visible) { w.material.color.copy(pale).lerp(ripe, s); w.scale.setScalar(0.85 + 0.2 * s); } }
      }
    }
    for (const a of S.agents) {
      let h = aObj.get(a.id); if (!h) { addAgent(a); h = aObj.get(a.id); }
      if (h.look !== a.look) { drop(h.root); aObj.delete(a.id); addAgent(a); h = aObj.get(a.id); }
      h.root.visible = !(a.asleep || Sim.imHaus(a));   // wer schläft oder das Gewitter abwartet, ist im Haus
      if (!h.root.visible) continue;
      place(h.root, a.x, a.z, a.hd, dt);
      Models.animateHuman(h, a.anim, dt, a.carry, S.workSpeed);
      if (a.anim === 'walk' || a.anim === 'carry') { h.tr -= dt; if (h.tr <= 0) { h.tr = 0.45; GfxWorld.trample(a.x, a.z); } }
      if (a.anim === 'chop' && (h.t * 1.05) % 1 > 0.7 && (h.t * 1.05) % 1 < 0.7 + dt * 1.2) { const st = a.plan[0]; if (st && st.fx !== undefined) chips(st.fx, Terrain.h(st.fx, st.fz) + 1, st.fz); }
    }
    for (const [id, h] of aObj) if (!S.agents.some(a => a.id === id)) { drop(h.root); aObj.delete(id); }
    for (const c of S.cows) {
      let q = cObj.get(c.id); if (!q) { addCow(c); q = cObj.get(c.id); }
      q.root.visible = c.state !== 'inStall';
      if (!q.root.visible) continue;
      place(q.root, c.x, c.z, c.hd, dt, true);
      Models.animateQuad(q, c.state === 'graze' && !c.moving ? c.anim : c.anim, dt, 1);
    }
    for (const [id, q] of cObj) if (!S.cows.some(c => c.id === id)) { drop(q.root); cObj.delete(id); }
    const t = S.trader;
    if (t && !traderObj) addTrader(t);
    if (!t && traderObj) removeTrader();
    if (t) {
      place(traderObj.root, t.x, t.z, t.hd, dt); Models.animateHuman(traderObj, t.anim, dt, null, 1);
      const dx = t.x - mule.x, dz = t.z - mule.z, d = Math.hypot(dx, dz);
      let moving = false;
      if (d > 2.7) { const s = Math.min(d - 2.7, 3.4 * dt); mule.x += dx / d * s; mule.z += dz / d * s; mule.hd = Math.atan2(dx, dz); moving = s > 0.001; }
      place(muleObj.root, mule.x, mule.z, mule.hd, dt, true); Models.animateQuad(muleObj, moving ? 'walk' : 'idle', dt, 1);
    }
    // Holunderdolden sind Einzelteile: aus großer Entfernung (nur wenige Bildpunkte) werden sie nicht gezeichnet – auf großen Karten sonst Hunderte Zeichenaufrufe
    const cp = camera.position;
    S.bushes.forEach((b, i) => { const o = bushObj[i]; if (!o) return; const p = o.g.position, n = (p.x - cp.x) ** 2 + (p.y - cp.y) ** 2 + (p.z - cp.z) ** 2 > 200 * 200 ? 0 : b.n; if (o.n !== n) { o.n = n; o.umbels.forEach((u, k) => u.visible = k < n * (o.per || 3)); } });
    Models.M.window.emissiveIntensity = lerp(Models.M.window.emissiveIntensity, night > 0.15 || S.weather.dark > 0.5 ? 1.9 : 0, Math.min(1, dt * 1.5));
    Models.M.fire.emissiveIntensity = 2.2 + Math.sin(GfxCore.U.uTime.value * 11) * 0.5 + Math.sin(GfxCore.U.uTime.value * 17.3) * 0.3;
  }
  function updateFx(weltDt) {
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i], dt = f.wach ? uiDt : weltDt; f.t += dt;
      if (f.t < 1.4) { const k = Math.pow(f.t / 1.4, 2.4); f.m.quaternion.setFromAxisAngle(f.axis, k * 1.5).multiply(f.q0); }
      else if (!f.hit) { f.hit = true; dust(f.m.position.x + f.dir.x * 4, f.m.position.y + 0.3, f.m.position.z + f.dir.z * 4, 12, 5); Bus.emit('tree:hit', f.m.position.x, f.m.position.z); }
      if (f.t > 1.4) { f.m.scale.multiplyScalar(Math.max(0, 1 - dt * 1.6)); }
      if (f.t > 3.2) { scene.remove(f.m); falling.splice(i, 1); }
    }
    for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.t -= uiDt; b.m.material.opacity = b.t > 0.2 ? 1 : (Math.random() < 0.5 ? 0.25 : 1) * clamp(b.t / 0.2, 0, 1); if (b.t <= 0) { scene.remove(b.m); b.m.geometry.dispose(); bolts.splice(i, 1); } }
    uiZeit += uiDt; const time = uiZeit;   // der Zeiger der Einführung hüpft auch bei Pause
    if (markerFn) {
      const p = markerFn();
      if (p) { marker.visible = markerRing.visible = true; const y = Terrain.h(p.x, p.z);
        marker.position.set(p.x, y + (p.h || 5.5) + Math.abs(Math.sin(time * 3)) * 1.4, p.z); marker.rotation.y = time * 2; marker.scale.setScalar(clamp(Cam.dist / 55, 0.7, 2.2));
        markerRing.position.set(p.x, y + 0.4, p.z); markerRing.scale.setScalar(1 + (time * 0.9 % 1) * 1.2); markerRing.material.opacity = 0.9 * (1 - (time * 0.9 % 1)); }
      else marker.visible = markerRing.visible = false;
    } else marker.visible = markerRing.visible = false;
  }

  // ------------------------------ Auswahl ----------------------------------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function rayFrom(sx, sy) { ndc.set(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.ray; }
  function groundAt(sx, sy) { const r = rayFrom(sx, sy); return Terrain.raycast(r.origin.x, r.origin.y, r.origin.z, r.direction.x, r.direction.y, r.direction.z); }
  function sphereT(r, cx, cy, cz, rad) {
    const ox = r.origin.x - cx, oy = r.origin.y - cy, oz = r.origin.z - cz, b = ox * r.direction.x + oy * r.direction.y + oz * r.direction.z, c = ox * ox + oy * oy + oz * oz - rad * rad, d = b * b - c;
    return d < 0 ? -1 : -b - Math.sqrt(d);
  }
  function pick(sx, sy) {
    const S = Sim.S, r = rayFrom(sx, sy), g = Terrain.raycast(r.origin.x, r.origin.y, r.origin.z, r.direction.x, r.direction.y, r.direction.z);
    let best = null, bt = g ? g.t + 1.5 : 1e9;
    const test = (t, kind, ref) => { if (t > 0 && t < bt) { bt = t; best = { kind, ref }; } };
    const big = clamp(Cam.dist / 45, 1, 2.4);
    for (const a of S.agents) if (!a.asleep && !Sim.imHaus(a)) test(sphereT(r, a.x, Terrain.h(a.x, a.z) + 1.1, a.z, 1.0 * big) - 3, 'agent', a);
    for (const c of S.cows) if (c.state !== 'inStall') test(sphereT(r, c.x, Terrain.h(c.x, c.z) + 1.0, c.z, 1.3 * big) - 3, 'cow', c);
    if (S.trader) { test(sphereT(r, S.trader.x, Terrain.h(S.trader.x, S.trader.z) + 1.1, S.trader.z, 1.2 * big) - 3, 'trader', S.trader); if (mule) test(sphereT(r, mule.x, Terrain.h(mule.x, mule.z) + 1.1, mule.z, 1.4 * big) - 3, 'trader', S.trader); }
    World.bushes.forEach((b, i) => test(sphereT(r, b.x, Terrain.h(b.x, b.z) + 1.7, b.z, 1.9), 'bush', i));
    Guard.run(HOOKS.pick, 'Gfx.hooks.pick', r, test, sphereT, big);
    for (const b of S.buildings) {
      const rc = Sim.rectOf(b.type, b.x, b.z, b.rot), o = bObj.get(b.id); if (!o) continue;
      const lo = [rc.x0, o.y0 - 1, rc.z0], hi = [rc.x1, o.y0 + BUILDINGS[b.type].h, rc.z1], or = [r.origin.x, r.origin.y, r.origin.z], di = [r.direction.x, r.direction.y, r.direction.z];
      let t0 = 0, t1 = 1e9;
      for (let k = 0; k < 3; k++) { const inv = 1 / di[k]; let a = (lo[k] - or[k]) * inv, bb = (hi[k] - or[k]) * inv; if (a > bb) { const t = a; a = bb; bb = t; } t0 = Math.max(t0, a); t1 = Math.min(t1, bb); }
      if (t0 <= t1) test(t0, 'building', b);
    }
    return best;
  }
  function ringOn(ring, sel) {
    if (!sel) { ring.visible = false; return; }
    const S = Sim.S; let x, z, rad;
    if (sel.kind === 'building') { if (!S.buildings.includes(sel.ref)) { ring.visible = false; return; } const s = BUILDINGS[sel.ref.type].size; x = sel.ref.x; z = sel.ref.z; rad = Math.hypot(s[0], s[1]) * 0.56; }
    else if (sel.kind === 'bush') { const b = World.bushes[sel.ref]; x = b.x; z = b.z; rad = 2.4; }
    else { x = sel.ref.x; z = sel.ref.z; rad = sel.kind === 'cow' ? 1.7 : 1.1; if (sel.kind === 'cow' && sel.ref.state === 'inStall') { ring.visible = false; return; } }
    ring.visible = true; ring.position.set(x, Terrain.h(x, z) + 0.35, z); ring.scale.setScalar(rad);
  }
  function toScreen(x, y, z) {
    v3b.set(x, y, z).project(camera);
    return { x: (v3b.x * 0.5 + 0.5) * innerWidth, y: (-v3b.y * 0.5 + 0.5) * innerHeight, ok: v3b.z < 1 && v3b.z > -1 };
  }

  // ---------------------------- Vorschaubilder -----------------------------
  function thumbnail(type) {
    const S = 224, rt = new THREE.WebGLRenderTarget(S, S), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
    const g = Models.building(type, () => 0), size = BUILDINGS[type].size, R = Math.max(size[0], size[1], BUILDINGS[type].h * 1.3);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.78, R * 0.78, 0.3, 40), new THREE.MeshStandardMaterial({ color: 0x555c43, roughness: 1 })); disc.position.y = -0.2;
    sc.add(disc, g, new THREE.HemisphereLight(0xdfe9ff, 0x5a5238, 1.6)); const dl = new THREE.DirectionalLight(0xfff0d8, 3.2); dl.position.set(-6, 10, 8); sc.add(dl);
    cam.position.set(R * 1.1, R * 1.0, R * 1.5); cam.lookAt(0, BUILDINGS[type].h * 0.3, 0);
    const oc = renderer.getClearColor(new THREE.Color()).clone(), oa = renderer.getClearAlpha(), wet = GfxCore.U.uWet.value, snw = GfxCore.U.uSnowAmt.value;
    GfxCore.U.uWet.value = GfxCore.U.uSnowAmt.value = 0;            // Vorschaubilder immer trocken und schneefrei
    renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, cam);
    GfxCore.U.uWet.value = wet; GfxCore.U.uSnowAmt.value = snw;
    const px = new Uint8Array(S * S * 4); renderer.readRenderTargetPixels(rt, 0, 0, S, S, px);
    renderer.setRenderTarget(null); renderer.setClearColor(oc, oa); rt.dispose();
    const c = Tex.mk(S), ctx = c.getContext('2d'), im = ctx.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const s = ((S - 1 - y) * S + x) * 4, d = (y * S + x) * 4;
      for (let k = 0; k < 3; k++) { const v = px[s + k] / 255 * 1.6; im.data[d + k] = Math.pow(v / (1 + v * 0.35), 1 / 2.2) * 255; }
      im.data[d + 3] = px[s + 3];
    }
    ctx.putImageData(im, 0, 0);
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); disc.geometry.dispose(); disc.material.dispose();
    return c.toDataURL();
  }

  // --------------------------------- API -----------------------------------
  function init(canvas) {
    const r = GfxCore.init(canvas); renderer = r.renderer; scene = r.scene; camera = r.camera;
    Models.initMaterials(); GfxWorld.init(scene); initParticles(); initHelpers();
    // Holundersträucher der aktiven Karte (bei Kartenwechsel neu, die alten Geometrien werden freigegeben)
    // Je Reifestufe (drei Dolden) ein Netz statt drei: gleiche Ansicht, ein Drittel der Zeichenaufrufe – größere Karten haben viele Sträucher.
    const m4 = new THREE.Matrix4();
    const mergeUmbels = o => {
      const out = [];
      for (let l = 0; l < o.umbels.length; l += 3) {
        const part = o.umbels.slice(l, l + 3), src = [];
        for (const u of part) { u.updateMatrix(); u.traverse(m => { if (m.isMesh) { m.updateMatrix(); src.push([m, u]); } }); }
        const first = src[0] && src[0][0], names = first && Object.keys(first.geometry.attributes);
        if (!first || src.some(([m, u]) => m.material !== first.material || m.parent !== u || Object.keys(m.geometry.attributes).join() !== names.join())) return;   // unerwarteter Aufbau: alles lassen, wie es ist
        const data = {}; for (const n of names) data[n] = [];
        const geos = src.map(([m, u]) => { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(m4.multiplyMatrices(u.matrix, m.matrix)); return g; });
        for (const g of geos) { for (const n of names) { const a = g.attributes[n].array; for (let k = 0; k < a.length; k++) data[n].push(a[k]); } g.dispose(); }
        const geo = new THREE.BufferGeometry(); for (const n of names) geo.setAttribute(n, new THREE.Float32BufferAttribute(data[n], first.geometry.attributes[n].itemSize));
        const mesh = new THREE.Mesh(geo, first.material); mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow; out.push(mesh);
      }
      for (const u of o.umbels) { o.g.remove(u); u.traverse(m => { if (m.geometry) m.geometry.dispose(); }); }
      for (const m of out) o.g.add(m);
      o.umbels = out; o.per = 1;
    };
    const buildBushes = () => {
      for (const o of bushObj) { scene.remove(o.g); o.g.traverse(m => { if (m.geometry) m.geometry.dispose(); }); }
      bushObj.length = 0;
      World.bushes.forEach((b, i) => { const o = Models.bush(i); mergeUmbels(o); o.g.position.set(b.x, Terrain.h(b.x, b.z) - 0.1, b.z); o.g.rotation.y = b.rot; o.g.scale.setScalar(b.s); o.n = -1; scene.add(o.g); bushObj.push(o); });
    };
    buildBushes(); Bus.on('map:build', buildBushes);
    // Laub der Holundersträucher je Jahreszeit: im Frühling hell, im Herbst gelb bis rostrot (jeder Strauch und jedes Blatt etwas anders),
    // im Winter kahl: nur die Äste. Umgefärbt werden die Eckenfarben des Laubnetzes – nur beim Wechsel der Jahreszeit, nicht je Bild.
    const LEAF = { fruehling: [[1.25, 1.3, 0.9]], sommer: [[1, 1, 1]], herbst: [[8.5, 1.9, 0.9], [7.0, 1.05, 0.7], [5.2, 1.75, 0.8], [9.5, 2.3, 1.0]] };
    tintBushes = sn => {
      const L = LEAF[sn] || LEAF.sommer;
      bushObj.forEach((o, i) => { for (const m of o.g.children) {
        const tone = m.userData.tone; if (!tone) continue;
        m.visible = sn !== 'winter';
        const c = m.geometry.attributes.color, a = c.array, b = m.userData.leaf || (m.userData.leaf = Float32Array.from(a));
        // jedes Fiederblatt trägt seinen Farbton (0–3): daraus und aus der Nummer des Strauchs die Herbstfarbe wählen
        for (let k = 0; k < a.length; k += 3) { const f = L[(tone[k / 3] + i) % L.length]; a[k] = b[k] * f[0]; a[k + 1] = b[k + 1] * f[1]; a[k + 2] = b[k + 2] * f[2]; }
        c.needsUpdate = true;
      } });
      bushSeason = sn;
    };
    Bus.on('map:build', () => { bushSeason = ''; });
    Bus.on('quality', buildRain);
    Bus.on('state:new', reset);
    Bus.on('state:new', S => { GfxWorld.WU.uSnow.value = SEASONS[S.season].snowLine; });
    Bus.on('season', s => { GfxWorld.WU.uSnow.value = SEASONS[s].snowLine; });
    Bus.on('building:add', b => { if (!bObj.has(b.id)) addBuilding(b); });
    Bus.on('building:done', b => { const h = b.host && bObj.get(b.host); if (h) { setAnnexes(h); dust(h.b.x, h.y0 + 1, h.b.z, 10, 5); } });
    Bus.on('building:remove', b => { const h = b.host && bObj.get(b.host); if (h) setAnnexes(h, b.id); const o = bObj.get(b.id); if (o) { drop(o.g); bObj.delete(b.id); dust(b.x, o.y0 + 1, b.z, 24, 6); } GfxWorld.rebuildMask(Sim.S.buildings); });
    Bus.on('building:upgraded', b => { const o = bObj.get(b.id); if (o) { setModel(o); o.pop = 1; dust(b.x, o.y0 + 1, b.z, 18, 5); } });   // neues Modell der Ausbaustufe
    Bus.on('agent:add', a => { if (!aObj.has(a.id)) addAgent(a); });
    Bus.on('cow:add', c => { if (!cObj.has(c.id)) addCow(c); });
    Bus.on('trader:spawn', addTrader);
    Bus.on('tree:clear', i => GfxWorld.setTree(i, 0));
    Bus.on('tree:regrow', i => GfxWorld.setTree(i, 1));
    Bus.on('tree:fell', i => {
      const m = GfxWorld.treeClone(i), t = World.trees[i]; GfxWorld.setTree(i, 0.0001);
      const a = Math.random() * TAU, dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      scene.add(m); falling.push({ m, t: 0, q0: m.quaternion.clone(), axis: new THREE.Vector3(dir.z, 0, -dir.x), dir, hit: false, wach: still });
    });
    Bus.on('lightning', lightning);
  }
  // steht = Spiel pausiert: Kamera, Licht und Anzeigen laufen in Echtzeit weiter, die Welt steht still (dt = 0 für Figuren, Tiere, Rauch, Wasser, Wind).
  // Auch die Module bekommen in Gfx.hooks.update dann dt = 0; was bei Pause weiterlaufen muss (Anzeigen, Nachführen von Bauten), zählt mit Gfx.uiDt.
  function update(echtDt, S, steht) {
    uiDt = echtDt; still = !!steht; let dt = echtDt;
    if (!still) GfxCore.U.uTime.value += dt;
    Cam.update(dt);
    const focus = Cam.focus();
    GfxCore.updateEnvironment(S.clock, S.weather, focus, Cam.dist, dt);
    GfxWorld.update(dt, focus, S.weather.rain, Cam.dist);
    if (still) dt = 0;
    updateEntities(S, dt, GfxCore.env.night);
    barsBegin();
    Guard.run(HOOKS.update, 'Gfx.hooks.update', S, dt, GfxCore.env.night);
    barsEnd();
    updateFx(dt); updateParticles(dt, S.weather.wind);
    ringOn(selRing, sel); ringOn(hoverRing, hover && (!sel || hover.ref !== sel.ref) ? hover : null);
    if (rainMat) { rainMat.uniforms.uRain.value = S.weather.rain; camera.getWorldDirection(v3b); rainMat.uniforms.uC.value.copy(camera.position).addScaledVector(v3b, 38); rainMesh.visible = S.weather.rain > 0.01; const e = GfxCore.env; rainMat.uniforms.uHi.value.set(e.hiZ || 0, e.hiW, e.hiZ === null ? 0 : e.hiK, e.hiY); rainMat.uniforms.uHiR.value = e.hiR; }
  }
  function render() { GfxCore.render(Cam.dist, clamp(smooth(75, 20, Cam.dist) * 0.9 + 0.12 + Cam.dofBoost, 0, 1.4), Cam.fade); }
  return { init, update, get uiDt() { return uiDt; }, render, Cam, pick, groundAt, toScreen, setGhost, setMarker, thumbnail, dust, smoke, emit, chips, bar, BAR, place, boden, drop, share, hooks: HOOKS,
    remodel(id) { const o = bObj.get(id); if (o) setModel(o); },   // Modell neu aufbauen, wenn sich sein Aussehen ohne Stufenwechsel ändert (Schadensstufe von Tor und Mauer)
    get scene() { return scene; }, get camera() { return camera; }, buildingObj: id => bObj.get(id), agentObj: id => aObj.get(id), cowObj: id => cObj.get(id),
    // Prüfung für tools/probe-gfx.mjs: Teile des Gebäudes (samt Einbauten) ohne Bodenkontakt; raw = ohne Hangausgleich
    floaters(id, raw) { const o = bObj.get(id); return o ? Models.floaters(o.b.type, o.hAt, { lvl: o.b.lvl || 0, ref: o.b, raw, annex: Sim.S.buildings.filter(q => q.host === id && q.prog >= 1).map(q => q.type) }) : null; },
    info() { const i = renderer.info; return { calls: i.render.calls, tris: i.render.triangles, geo: i.memory.geometries, tex: i.memory.textures }; }, setSelection(s) { sel = s; }, setHover(h) { hover = h; }, get selection() { return sel; },
    resize: (w, h) => GfxCore.resize(w, h), setQuality: n => GfxCore.setQuality(n) };
})();
