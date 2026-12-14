// ---------------------------------------------------------------------------
// HOF – DARSTELLUNG: Modelle für Hühnerstall und Almküche, Hühner (eine gemeinsame
// Geometrie, ein Zeichenaufruf für alle), Adler, Symbole, Klänge und Infofenster.
// Die Logik dazu steht in 28_hof.js.
// ---------------------------------------------------------------------------
(() => {
  // -------------------------------- Gebäude --------------------------------
  Models.B.huehnerstall = (b, hAt) => {
    // Stelzenhäuschen hinten, davor der eingezäunte Auslauf mit offenem Gatter
    b.at(0, 0, -1.15, 0, () => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', 0.16, 3.4, 0.16, sx * 1.05, -2.7, sz * 0.72, { c: 0x4a3524 });
      b.box('wood', 2.7, 0.12, 2.0, 0, 0.62, 0, { c: 0x5a4330 });
      const r = b.house({ w: 2.5, d: 1.8, h: 1.1, y: 0.74, pitch: 0.75, ov: 0.35, wc: 0x9a6a3e, rc: 0x7a3f33, gc: 0x8a5d38 });
      b.box('plain', 0.5, 0.55, 0.06, 0, 0.76, 0.9, { c: 0x17110c });                        // Schlupfloch
      b.box('wood', 0.62, 0.07, 0.1, 0, 1.33, 0.92, { c: 0x4a3524 });
      b.window(0.82, 1.42, 0.9, 0, { w: 0.34, h: 0.34, frame: 0x4a3524 });
      // Legenest an der Seite mit Klappdeckel
      b.box('wood', 0.55, 0.5, 1.2, 1.52, 0.8, 0, { c: 0x86593a }); b.add('roof', new THREE.BoxGeometry(0.72, 0.07, 1.34), { x: 1.56, y: 1.36, z: 0, rz: -0.35, c: 0x7a3f33 });
      b.stones(2, 2.2, 1.6, r.roofAt, 21);
      // Hühnerleiter
      const fy = hAt(0, 1.2);
      b.beam('wood', [0, 0.74, 0.92], [0, fy + 0.03, 2.4], 0.34, { c: 0x7d6044, t2: 0.05 });
      for (let i = 1; i < 6; i++) { const t = i / 6; b.box('wood', 0.36, 0.05, 0.06, 0, lerp(0.74, fy + 0.03, t) + 0.01, lerp(0.92, 2.4, t), { c: 0x4a3524 }); }
    });
    const pts = [[-0.8, 2.3], [-2.3, 2.3], [-2.3, 1.0], [-2.3, -0.3], [-1.3, -0.3], null, [1.3, -0.3], [2.3, -0.3], [2.3, 1.0], [2.3, 2.3], [0.8, 2.3]];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]; if (!p) continue;
      const y = hAt(p[0], p[1]);
      b.cyl('wood', 0.06, 0.07, 1.3, p[0], y - 0.3, p[1], { c: 0x6b5138, seg: 6 });
      const q = pts[i + 1]; if (!q) continue;
      const y2 = hAt(q[0], q[1]);
      for (const hh of [0.25, 0.55, 0.85]) b.beam('wood', [p[0], y + hh, p[1]], [q[0], y2 + hh, q[1]], 0.05, { c: hh > 0.6 ? 0x8a6c4c : 0x7a5f43, t2: 0.03 });
    }
    // offenes Gatter, Futtertrog, Tränke, Stroh
    b.at(0.8, hAt(0.8, 2.3), 2.3, 1.9, () => { for (const hh of [0.25, 0.55, 0.85]) b.box('wood', 1.4, 0.05, 0.03, 0.7, hh, 0, { c: 0x8a6c4c }); b.beam('wood', [0.05, 0.25, 0], [1.35, 0.85, 0], 0.05, { c: 0x7a5f43, t2: 0.03 }); });
    const ty = hAt(-1.5, 1.3);
    b.box('wood', 0.9, 0.14, 0.3, -1.5, ty, 1.3, { c: 0x5a4330, ry: 0.3 }); b.box('plain', 0.8, 0.03, 0.2, -1.5, ty + 0.13, 1.3, { c: 0xd9b45a, ry: 0.3 });
    b.cyl('metal', 0.2, 0.24, 0.12, 1.55, hAt(1.55, 0.6), 0.6, { c: 0x9a9da2, seg: 10 }); b.cyl('plain', 0.17, 0.17, 0.02, 1.55, hAt(1.55, 0.6) + 0.11, 0.6, { c: 0x4d7f94, seg: 10 });
    b.ball('plain', 0.5, 1.5, hAt(1.5, 1.7) + 0.02, 1.7, { sy: 0.3, c: 0xcdb056, detail: 1 });
  };
  Models.B.kueche = b => {
    b.box('stone', 6.7, 2.8, 2.6, 0, -2.6, 1.6, { c: 0x8f8a80 });   // gepflasterter Vorplatz
    b.at(-0.7, 0, -0.9, 0, () => {
      b.base(5.2, 3.9, 0.5);
      const r = b.house({ w: 5.0, d: 3.7, h: 2.3, y: 0.5, pitch: 1.5, ov: 0.8, wall: 'plaster', wc: 0xf1eadc, rc: 0x6e4a3a, gmat: 'wood', gc: 0x7a5536 });
      b.box('wood', 5.04, 0.2, 3.74, 0, 2.2, 0, { c: 0x5a3e28 });
      b.door(-1.4, 0.5, 1.85, 0, { h: 1.8, w: 0.9, c: 0x4f6b4a });
      b.window(0.9, 1.7, 1.85, 0, { shutter: 0x2f6b3f, flowers: 0xf2c230 });
      b.window(2.5, 1.7, 0, Math.PI / 2, { shutter: 0x2f6b3f }); b.window(-2.5, 1.7, 0.2, -Math.PI / 2, { shutter: 0x2f6b3f, flowers: 0xd12a2a });
      b.window(0, 3.3, 1.87, 0, { w: 0.6, h: 0.6 });
      // breiter Küchenkamin
      b.box('stone', 0.95, 2.4, 0.8, 1.5, r.roofAt(1.5) - 0.7, -0.7, { c: 0xa49e94 }); b.box('stone', 1.15, 0.16, 1.0, 1.5, r.roofAt(1.5) + 1.7, -0.7, { c: 0x7d776f });
      b.ud.smoke.push(b.point(1.5, r.roofAt(1.5) + 2.1, -0.7).toArray().concat(1.5));
      b.stones(4, 5, 3.5, r.roofAt, 17);
      b.woodpile(-2.75, 0.5, -0.6, Math.PI / 2, 6, 0.5);
    });
    // gemauerter Backofen mit Kuppel und Brotschieber
    b.at(2.25, 0.2, 1.7, -0.25, () => {
      b.box('stone', 1.9, 0.75, 1.8, 0, 0, 0, { c: 0x9c978d });
      b.ball('plaster', 0.9, 0, 0.75, -0.05, { sy: 0.82, c: 0xe9dfcc, detail: 2 });
      b.box('stone', 0.86, 0.62, 0.2, 0, 0.75, 0.78, { c: 0x857f76 }); b.box('plain', 0.6, 0.42, 0.06, 0, 0.78, 0.87, { c: 0x120d09 });
      b.box('fire', 0.46, 0.16, 0.05, 0, 0.8, 0.89);
      b.box('stone', 0.34, 1.1, 0.34, 0, 1.3, -0.6, { c: 0xa49e94 }); b.box('stone', 0.46, 0.1, 0.46, 0, 2.4, -0.6, { c: 0x7d776f });
      b.ud.smoke.push(b.point(0, 2.65, -0.6).toArray().concat(0.9));
      b.beam('wood', [1.15, 0, 0.7], [1.05, 1.9, 0.2], 0.05, { c: 0x7d6044 }); b.box('wood', 0.34, 0.4, 0.04, 1.04, 1.85, 0.18, { c: 0x9a7a52, rz: 0.05 });
    });
    // Tisch mit Kuchen, Schmarrnpfanne und Eierkorb
    b.at(-0.1, 0.2, 2.1, 0.1, () => {
      b.box('wood', 1.7, 0.08, 0.8, 0, 0.85, 0, { c: 0x7d6044 }); for (const x of [-0.75, 0.75]) for (const z of [-0.3, 0.3]) b.box('wood', 0.08, 0.85, 0.08, x, 0, z, { c: 0x5a4330 });
      b.cyl('plain', 0.24, 0.26, 0.16, -0.5, 0.93, 0, { c: 0xc98f4a, seg: 12 }); b.cyl('plain', 0.2, 0.24, 0.05, -0.5, 1.09, 0, { c: 0x5b1f55, seg: 12 });
      b.cyl('metal', 0.26, 0.22, 0.06, 0.1, 0.93, 0.05, { c: 0x2a2a2c, seg: 12 }); b.cyl('plain', 0.22, 0.22, 0.04, 0.1, 0.97, 0.05, { c: 0xe6c268, seg: 10 }); b.box('metal', 0.05, 0.03, 0.4, 0.1, 0.95, 0.45, { c: 0x2a2a2c });
      b.cyl('plain', 0.17, 0.13, 0.14, 0.6, 0.93, -0.05, { c: 0xa9844e, seg: 9 });
      for (const [x, z] of [[0.55, -0.08], [0.66, -0.02], [0.6, 0.03]]) b.ball('plain', 0.055, x, 1.08, z, { sy: 1.25, c: 0xf3ead8, detail: 0 });
    });
    b.barrel(-2.9, 0.2, 2.3, 0.8); b.box('plain', 0.6, 0.75, 0.45, -2.2, 0.2, 2.45, { c: 0xe8dfc8, ry: 0.2 }); b.box('plain', 0.3, 0.12, 0.3, -2.2, 0.95, 2.45, { c: 0xd8cdb2, ry: 0.2 });   // Mehlsack
  };
  Models.LOOKS.koch = () => ({ shirt: 0xf6f3ec, vest: 0, pants: 0x3f3a40, hair: 0x4a3222, sock: 0xe6dfcf, hat: 0xf6f3ec });

  // --------------------------------- Hühner --------------------------------
  // Ein InstancedMesh für alle Hennen: sehr wenige Dreiecke, eine Geometrie, ein Material, ein Zeichenaufruf.
  const HEN_COL = [0xf4eee2, 0xb5743e, 0x6a5a50].map(c => new THREE.Color(c));
  let henMesh = null, henGeo = null, henCap = 0, eagleObj = null;
  const henView = new Map(), dummy = new THREE.Object3D(); dummy.rotation.order = 'YXZ'; dummy.scale.setScalar(1.35);   // etwas überzeichnet, damit sie im Almgras nicht verschwinden
  function henGeometry() {
    const b = new Models.MB();
    const E=Organic.ellipsoid,skin=Organic.sculpt('hen-body',[E([0,.33,-.035],[.15,.16,.22]),E([0,.39,.105],[.115,.17,.13]),E([0,.49,.18],[.065,.14,.07]),E([0,.605,.23],[.065,.075,.074])],{step:.017,blend:.04});
    b.add('plain',skin,{c:0xe9dfca});
    for(const side of [-1,1]){
      b.soft('plain',.045,.20,.32,side*.142,.245,-.07,{c:0xd3c5aa,rx:-.28});
      for(let k=0;k<5;k++)b.soft('plain',.025,.04,.23,side*(.167-k*.006),.26+k*.025,-.13+k*.016,{c:k%2?0xb7aa8f:0xd5c8ae,rx:-.3});
      b.limb('plain',[side*.07,.20,.02],[side*.07,.025,.05],.016,.01,{c:0xb89952});
      for(let k=-1;k<=1;k++)b.curve('plain',[[side*.07,.025,.05],[side*.07+k*.025,.018,.10],[side*.07+k*.04,.008,.14]],[.009,.004],{c:0xb89952});
      b.eye(side*.062,.607,.252,side,.31,0x473b20);
    }
    for(let k=-2;k<=2;k++)b.soft('plain',.055,.27,.055,k*.025,.36,-.30,{c:k%2?0x9b947e:0xc9bea5,rx:-.6,rz:-k*.12});
    for(let k=0;k<4;k++)b.soft('plain',.028,.05+k%2*.016,.042,0,.635,.16+k*.034,{c:0xa64a3b});
    b.add('plain',new THREE.ConeGeometry(.035,.10,8),{y:.594,z:.327,rx:Math.PI/2,c:0xbda05a});
    b.soft('plain',.037,.067,.04,0,.51,.28,{c:0xa64a3b});
    return b.build().children[0].geometry;
  }
  function makeHens(cap) {
    if (henMesh) { Gfx.scene.remove(henMesh); henMesh.dispose(); }
    henGeo = henGeo || henGeometry(); henCap = cap;
    henMesh = new THREE.InstancedMesh(henGeo, Models.M.plain, cap);
    henMesh.castShadow = true; henMesh.receiveShadow = true; henMesh.frustumCulled = false; henMesh.count = 0;
    for (let i = 0; i < cap; i++) henMesh.setColorAt(i, HEN_COL[0]);
    Gfx.scene.add(henMesh);
  }
  function updateHens(S, dt) {
    const T = GfxCore.U.uTime.value, k = Math.min(1, dt * 8);
    if (S.hens.length > henCap) makeHens(Math.max(32, S.hens.length * 2));
    let n = 0;
    for (const h of S.hens) {
      if (h.st === 'in') continue;
      let v = henView.get(h.id); if (!v) { v = { ry: h.hd, ph: (h.id * 0.37) % 1, tr: 0 }; henView.set(h.id, v); }
      v.ry = angLerp(v.ry, h.hd, k);
      let pitch = 0, y = Terrain.h(h.x, h.z);
      if (h.mv) { const s = T * (h.st === 'home' ? 22 : 13) + h.id; y += Math.abs(Math.sin(s)) * 0.035; pitch = Math.sin(s * 2) * 0.07; v.tr -= dt; if (v.tr <= 0) { v.tr = 1.2; GfxWorld.trample(h.x, h.z); } }
      else { const p = (T * 0.45 + v.ph) % 1; if (p < 0.45) pitch = Math.abs(Math.sin(p / 0.45 * Math.PI * 3)) * 0.85; }   // picken und scharren
      dummy.position.set(h.x, y, h.z); dummy.rotation.set(pitch, v.ry, 0); dummy.updateMatrix();
      henMesh.setMatrixAt(n, dummy.matrix); henMesh.setColorAt(n, HEN_COL[h.hue % 3]); n++;
    }
    if (henMesh.count || n) { henMesh.count = n; henMesh.instanceMatrix.needsUpdate = true; henMesh.instanceColor.needsUpdate = true; }
  }

  // --------------------------------- Adler ---------------------------------
  function makeEagle() {
    const root = new THREE.Group(); root.rotation.order = 'YXZ';
    root.add(Models.partMesh(b => {
      b.soft('plain',.43,.39,1.15,0,-.18,0,{c:0x544736});
      b.soft('plain',.27,.28,.35,0,-.01,.57,{c:0x98805a});
      b.curve('plain',[[0,.10,.72],[0,.08,.91],[0,-.02,.92]],[.05,.04,.004],{c:0xbba16c});
      for(const side of [-1,1]){
        b.eye(side*.12,.10,.65,side,.7,0xa48a4a);
        b.limb('plain',[side*.10,-.1,.07],[side*.12,-.36,.15],.04,.02,{c:0xa18b57});
        for(let k=-1;k<=1;k++)b.curve('plain',[[side*.12,-.34,.16],[side*.12+k*.045,-.38,.26],[side*.12+k*.055,-.44,.27]],[.012,.01,.002],{c:0x534a34});
      }
      for(let k=-3;k<=3;k++)b.soft('plain',.12,.035,.68,k*.07,-.04,-.78,{c:k%2?0x74654d:0x4c4233,ry:-k*.09});
    }));
    const wing = side => {
      const g = Models.partMesh(b => {
        b.loft('plain',[[0,.075,.34],[.35,.065,.37],[.85,.042,.29],[1.30,.025,.18],[1.62,.005,.045]],0,0,0,{c:0x5c4d39,rz:-side*Math.PI/2,seg:12});
        for(let k=0;k<10;k++)b.soft('plain',.16,.035,.48-k*.012,side*(.18+k*.12),-.02,-.31+k*.015,{c:k%2?0x79684e:0x63533f,ry:side*.25});
        for(let k=0;k<6;k++)b.soft('plain',.72-k*.035,.032,.13,side*(1.55+k*.045),-.015,.16-k*.12,{c:k%2?0x40382c:0x4d4332,ry:-side*(.06+k*.17)});
      });
      g.position.set(side*.18,.06,.10);root.add(g);return g;
    };
    const wl = wing(-1), wr = wing(1);
    const prey = new THREE.Mesh(henGeo || (henGeo = henGeometry()), Models.M.plain); prey.position.set(0, -0.75, 0.1); prey.rotation.x = 0.5; prey.scale.setScalar(0.75); prey.visible = false; root.add(prey);
    root.scale.setScalar(0.72); root.visible = false; Gfx.scene.add(root);
    return { root, wl, wr, prey, px: 0, py: 0, pz: 0, has: false };
  }
  function updateEagle(S, dt) {
    const e = S.eagle, o = eagleObj;
    if (!e) { o.root.visible = false; o.has = false; return; }
    const T = GfxCore.U.uTime.value;
    if (!o.has) { o.has = true; o.px = e.x; o.py = e.y; o.pz = e.z; o.root.rotation.set(0, e.hd, 0); }
    const dx = e.x - o.px, dy = e.y - o.py, dz = e.z - o.pz; o.px = e.x; o.py = e.y; o.pz = e.z;
    const k = Math.min(1, dt * 5), r = o.root.rotation;
    let pitch = Math.hypot(dx, dz) > 1e-4 ? clamp(Math.atan2(-dy, Math.hypot(dx, dz)), -0.7, 1.1) : r.x, roll = 0, flap;
    if (e.st === 'circle') { roll = -0.38; flap = 0.14 + Math.sin(T * 1.3) * 0.05; }          // Gleitflug, leicht in die Kurve gelegt
    else if (e.st === 'dive') flap = -0.25 + Math.sin(T * 30) * 0.03;                          // Flügel angelegt
    else flap = Math.sin(T * 7.5) * 0.65;                                                      // kräftiger Flügelschlag beim Abflug
    o.root.visible = true; o.root.position.set(e.x, e.y, e.z);
    r.y = angLerp(r.y, e.hd, Math.min(1, dt * 6)); r.x = lerp(r.x, pitch, k); r.z = lerp(r.z, roll, k);
    o.wl.rotation.z = lerp(o.wl.rotation.z, -flap, Math.min(1, dt * 12)); o.wr.rotation.z = lerp(o.wr.rotation.z, flap, Math.min(1, dt * 12));
    const sweep = e.st === 'dive' ? 0.9 : 0; o.wl.rotation.y = lerp(o.wl.rotation.y, -sweep, k); o.wr.rotation.y = lerp(o.wr.rotation.y, sweep, k);
    o.prey.visible = !!e.got;
  }
  const feathers = (x, z, n) => { const y = Terrain.h(x, z) + 0.5; for (let i = 0; i < n; i++) Gfx.emit(x, y, z, { life: 1.6 + Math.random() * 1.4, vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2.2, vz: (Math.random() - 0.5) * 3, s0: 0.22, s1: 0.14, a: 0.95, r: 0.96, g: 0.93, b: 0.86, drag: 1.6, wind: 0.6 }); };

  Gfx.hooks.reset.push(S => {
    if (!henMesh) makeHens(32);
    if (!eagleObj) eagleObj = makeEagle();
    henView.clear(); henMesh.count = 0; eagleObj.root.visible = false; eagleObj.has = false;
  });
  Gfx.hooks.update.push((S, dt) => { if (!henMesh || !S.hens) return; updateHens(S, dt); updateEagle(S, dt); });
  Bus.on('hen:lost', h => henView.delete(h.id));
  Bus.on('eagle:strike', (e, h) => { feathers(h.x, h.z, 14); Sound.playAt('cluck', h.x, h.z, 160, 1); });
  Bus.on('hen:wolf', h => { feathers(h.x, h.z, 14); Sound.playAt('cluck', h.x, h.z, 160, 1); });
  // Abgeschossen: der Adler trudelt herab, Federn stieben
  let fall = null;
  Bus.on('eagle:down', e => {
    if (!eagleObj) return;
    fall = { x: e.x, y: e.y, z: e.z, vy: 0, sp: 0 };
    for (let i = 0; i < 16; i++) Gfx.emit(e.x, e.y, e.z, { life: 2.5 + Math.random() * 2, vx: (Math.random() - 0.5) * 4, vy: Math.random() * 2, vz: (Math.random() - 0.5) * 4, s0: 0.25, s1: 0.16, a: 0.95, r: 0.42, g: 0.3, b: 0.2, drag: 1.5, grav: 0.25 });
    Sound.playAt('eagle', e.x, e.z, 420);
  });
  Bus.on('eagle:hurt', e => { for (let i = 0; i < 6; i++) Gfx.emit(e.x, e.y, e.z, { life: 2 + Math.random() * 2, vx: (Math.random() - 0.5) * 3, vy: Math.random(), vz: (Math.random() - 0.5) * 3, s0: 0.22, s1: 0.14, a: 0.95, r: 0.42, g: 0.3, b: 0.2, drag: 1.5, grav: 0.25 }); });
  Gfx.hooks.update.push((S, dt) => {
    if (!fall || !eagleObj || S.eagle) { fall = null; return; }
    const o = eagleObj, g = Terrain.h(fall.x, fall.z) + 0.3;
    fall.vy += 14 * dt; fall.y = Math.max(g, fall.y - fall.vy * dt); fall.sp += dt;
    o.root.visible = true; o.root.position.set(fall.x, fall.y, fall.z);
    if (fall.y > g) { o.root.rotation.x += dt * 5; o.root.rotation.z += dt * 7; o.wl.rotation.z = -1.1; o.wr.rotation.z = 0.4; }
    else { if (!fall.hit) { fall.hit = fall.sp; feathers(fall.x, fall.z, 18); Gfx.dust(fall.x, g, fall.z, 6, 1.2); } if (fall.sp - fall.hit > 12) { o.root.visible = false; fall = null; } }
  });
  Gfx.hooks.pick.push((ray, test, sphereT, big) => { const e = Sim.S.eagle; if (e && e.st !== 'leave') test(sphereT(ray, e.x, e.y, e.z, 2.6 * big) - 3, 'eagle', e); });
  Bus.on('eagle:scared', (e, a) => { Sound.playAt('cluck', a.x, a.z, 140, 1); });

  // --------------------------------- Klänge --------------------------------
  // Gackern: kurze, näselnde Stöße – als Alarm (b) schneller und mit dem typischen „ba-GAACK“
  Sound.FX.cluck = (k = 1, alarm) => {
    const { tone, now, sfx } = Sound.kit, t = now(), n = alarm ? 6 : 2 + Math.floor(Math.random() * 3), base = 430 + Math.random() * 90;
    for (let i = 0; i < n; i++) { const tt = t + i * (alarm ? 0.11 : 0.16) + Math.random() * 0.03; tone('sawtooth', base * 0.5, tt, 0.004, 0.06, 0.045 * k, sfx, { to: base * 0.62 }); tone('triangle', base, tt, 0.004, 0.07, 0.11 * k, sfx, { to: base * 1.25 }); }
    const te = t + n * (alarm ? 0.11 : 0.16) + 0.03;
    tone('triangle', base * 1.3, te, 0.01, 0.26, 0.14 * k, sfx, { to: base * 1.9, glide: 0.09 }); tone('sawtooth', base * 0.65, te, 0.01, 0.24, 0.05 * k, sfx, { to: base * 0.95, glide: 0.09 });
  };
  // Adlerschrei: hoher, abfallender Pfiff, zwei- bis dreimal, mit Hall von den Wänden
  Sound.FX.eagle = (k = 1) => {
    const { tone, now, sfx } = Sound.kit, t = now();
    for (let i = 0; i < 3; i++) {
      const tt = t + i * 0.42, f = 3100 - i * 160;
      tone('sine', f, tt, 0.03, 0.34, 0.11 * k, sfx, { to: f * 0.62, glide: 0.3, rev: true });
      tone('sawtooth', f * 0.995, tt, 0.03, 0.3, 0.022 * k, sfx, { to: f * 0.6, glide: 0.3, rev: true });
    }
  };
  Bus.on('hen:cluck', h => Sound.playAt('cluck', h.x, h.z, 75));
  Bus.on('eagle:cry', e => Sound.playAt('eagle', e.x, e.z, 420));

  // -------------------------------- Symbole --------------------------------
  const egg = (g, x, y, s, rot) => { g.save(); g.translate(x, y); g.rotate(rot); const gr = g.createRadialGradient(-s * 0.3, -s * 0.5, s * 0.1, 0, 0, s * 1.4); gr.addColorStop(0, '#fffaf0'); gr.addColorStop(0.7, '#ecd9b8'); gr.addColorStop(1, '#b89868'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -s * 1.3); g.bezierCurveTo(s * 0.95, -s * 1.2, s * 1.1, s * 1.0, 0, s); g.bezierCurveTo(-s * 1.1, s * 1.0, -s * 0.95, -s * 1.2, 0, -s * 1.3); g.fill(); g.strokeStyle = 'rgba(90,60,25,.75)'; g.lineWidth = 1.5; g.stroke(); g.restore(); };
  Object.assign(Icons.D, {
    ei(g) { egg(g, 21, 38, 13, -0.3); egg(g, 43, 36, 14, 0.25); egg(g, 32, 24, 11, 0.05); },
    mehl(g) {
      g.fillStyle = '#e9dfc6'; g.beginPath(); g.moveTo(14, 58); g.quadraticCurveTo(8, 34, 22, 22); g.lineTo(42, 22); g.quadraticCurveTo(56, 34, 50, 58); g.closePath(); g.fill(); g.strokeStyle = '#8a7650'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#d6c9a8'; g.beginPath(); g.moveTo(22, 22); g.lineTo(17, 8); g.lineTo(32, 13); g.lineTo(47, 8); g.lineTo(42, 22); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = '#8a5a2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(21, 21); g.lineTo(43, 21); g.stroke();
      g.strokeStyle = '#b8862e'; g.lineWidth = 2; g.beginPath(); g.moveTo(32, 52); g.lineTo(32, 32); g.stroke(); g.fillStyle = '#d9a83a';
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { g.beginPath(); g.ellipse(32 + s * 5, 34 + i * 5, 4.2, 2.2, s * 0.8, 0, TAU); g.fill(); }
    },
    schmarrn(g) {
      g.fillStyle = '#2a2a2e'; g.fillRect(44, 28, 20, 6); g.beginPath(); g.ellipse(28, 38, 25, 16, 0, 0, TAU); g.fill();
      g.fillStyle = '#4a4a50'; g.beginPath(); g.ellipse(28, 35, 22, 12.5, 0, 0, TAU); g.fill();
      const r = mulberry32(5);
      for (let i = 0; i < 13; i++) { const a = r() * TAU, d = r() * 14, x = 28 + Math.cos(a) * d, y = 34 + Math.sin(a) * d * 0.55; g.save(); g.translate(x, y); g.rotate(r() * 3); g.fillStyle = ['#f0cc6a', '#e2b04a', '#c98a34'][i % 3]; g.fillRect(-5, -3.5, 10, 7); g.strokeStyle = 'rgba(110,60,15,.6)'; g.lineWidth = 1; g.strokeRect(-5, -3.5, 10, 7); g.restore(); }
      g.fillStyle = 'rgba(255,255,255,.95)'; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(12 + r() * 32, 27 + r() * 14, 0.7 + r() * 0.9, 0, TAU); g.fill(); }
    },
    kuchen(g) {
      g.fillStyle = '#b9772f'; g.beginPath(); g.moveTo(8, 50); g.lineTo(8, 34); g.quadraticCurveTo(32, 14, 56, 34); g.lineTo(56, 50); g.quadraticCurveTo(32, 60, 8, 50); g.fill(); g.strokeStyle = '#6b3d12'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#e9c27a'; g.beginPath(); g.moveTo(8, 34); g.quadraticCurveTo(32, 14, 56, 34); g.quadraticCurveTo(32, 46, 8, 34); g.fill(); g.stroke();
      g.fillStyle = '#5b1f6a'; g.beginPath(); g.moveTo(14, 33); g.quadraticCurveTo(32, 19, 50, 33); g.quadraticCurveTo(32, 41, 14, 33); g.fill();
      g.fillStyle = '#8f4aa6'; for (const [x, y] of [[24, 30], [32, 27], [40, 31], [31, 34]]) { g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fill(); }
      g.strokeStyle = 'rgba(107,61,18,.55)'; g.lineWidth = 1.5; for (const x of [18, 32, 46]) { g.beginPath(); g.moveTo(x, 42); g.lineTo(x, 53); g.stroke(); }
    },
    nocken(g) {
      g.fillStyle = '#7a4a2a'; g.beginPath(); g.moveTo(6, 32); g.quadraticCurveTo(10, 58, 32, 58); g.quadraticCurveTo(54, 58, 58, 32); g.closePath(); g.fill(); g.strokeStyle = '#3d2412'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#5a3319'; g.beginPath(); g.ellipse(32, 32, 26, 9, 0, 0, TAU); g.fill();
      for (const [x, y, s] of [[19, 30, 8], [32, 27, 9], [45, 30, 8], [26, 33, 7], [39, 34, 7]]) { const gr = g.createRadialGradient(x - 2, y - 3, 1, x, y, s); gr.addColorStop(0, '#fff2b8'); gr.addColorStop(1, '#d9a83a'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, s, s * 0.72, 0, 0, TAU); g.fill(); }
      g.fillStyle = '#4f8a2c'; for (const [x, y] of [[22, 27], [30, 23], [36, 30], [44, 26], [27, 31], [40, 33]]) g.fillRect(x, y, 3.5, 1.8);
    },
    huhn(g) {
      g.fillStyle = '#f4eee2'; g.strokeStyle = '#6b5a45'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(10, 22); g.quadraticCurveTo(16, 34, 24, 34); g.quadraticCurveTo(36, 30, 40, 18); g.quadraticCurveTo(50, 14, 51, 24); g.quadraticCurveTo(52, 46, 34, 50); g.quadraticCurveTo(14, 50, 10, 22); g.fill(); g.stroke();
      g.fillStyle = '#d8322a'; g.beginPath(); g.arc(42, 13, 3.5, 0, TAU); g.arc(47, 12, 3.5, 0, TAU); g.fill(); g.beginPath(); g.ellipse(50, 30, 2.4, 4, 0, 0, TAU); g.fill();
      g.fillStyle = '#e9a52a'; g.beginPath(); g.moveTo(51, 20); g.lineTo(60, 24); g.lineTo(51, 26); g.closePath(); g.fill();
      g.fillStyle = '#1d1612'; g.beginPath(); g.arc(46, 20, 1.6, 0, TAU); g.fill();
      g.strokeStyle = '#e0a030'; g.lineWidth = 2.5; for (const x of [28, 36]) { g.beginPath(); g.moveTo(x, 50); g.lineTo(x, 59); g.lineTo(x + 5, 59); g.stroke(); }
    },
  });

  // ------------------------------- Infofenster -----------------------------
  const ic = UI.ic;
  UI.ext.info.huehnerstall = (b, S) => {
    const hens = S.hens.filter(h => h.stall === b.id), out = hens.filter(h => h.st !== 'in').length, block = Sim.hof.henBlock(b.id), cap = Sim.prop(b, 'hens');
    let h = `<div class="row"><span>${ic('huhn')} Hühner</span><b>${hens.length} / ${cap}</b></div>`;
    if (hens.length) h += `<div class="status">${b.shut ? 'Eingesperrt – sicher vor dem Adler, aber sie legen weniger.' : out ? `${out} ${out === 1 ? 'scharrt' : 'scharren'} draußen` : 'Alle im Stall'}</div>`;
    h += `<div class="row"><span>${ic('ei')} Eier im Nest</span><b>${b.eggs || 0} / ${Sim.prop(b, 'nests') || BALANCE.hof.eggCap}</b></div>`;
    // Gedränge und Geflügelpest
    const cr = Sim.hof.crowd(b), HB = BALANCE.hof;
    if (cr.pest) h += `<div class="status bad">Geflügelpest – noch ${cr.pest} ${cr.pest === 1 ? 'Tag' : 'Tage'}. Der Stall legt nicht, jeden Tag verenden Hennen.</div>`;
    else if (cr.quar) h += `<div class="status">Lüftet nach der Geflügelpest aus (noch ${cr.quar} ${cr.quar === 1 ? 'Tag' : 'Tage'}).</div>`;
    if (cr.n > cr.ok && !cr.pest) h += `<div class="row"><span>Gedränge</span><b class="bad">${cr.n} Hennen im Umkreis</b></div><div class="status bad">Zu viele auf engem Raum (verträglich: ${cr.ok} im Umkreis von ${HB.crowdR} m): Legeleistung ${Math.round(cr.lay * 100)} %, Pestgefahr ${Math.round(cr.risk * 100)} % je Tag.</div>`;
    else if (hens.length && !cr.pest) h += `<div class="row sm"><span>Hennen im Umkreis</span><b>${cr.n} / ${cr.ok}</b></div>`;
    if (S.eagle) h += `<div class="status bad">Ein Adler ist über der Alm!</div>`;
    h += `<button class="btn gold wide" data-act="buyhen" ${block ? 'disabled' : ''}>Huhn kaufen (${ic('taler')} ${BALANCE.hof.henPrice})</button>`;
    if (block) h += `<div class="status bad">${block}</div>`;
    if (hens.length) h += `<button class="btn wide" data-act="henshut">${b.shut ? 'Hühner herauslassen' : 'Hühner einsperren'}</button>`;
    return h + `<div class="hint">Die Eier holt jemand ab, sobald er Zeit hat. Im Winter legen die Hennen kaum. Kreist ein Adler, hilft Einsperren – oder ein Bewohner, der bei den Hühnern steht. Vor Wölfen flüchten die Hennen von selbst in den Stall.</div>`;
  };
  UI.ext.act.buyhen = sel => { if (Sim.hof.buyHen(sel.ref.id)) Sound.play('cluck', 0.9); else Sound.play('error'); };
  UI.ext.act.henshut = sel => { Sim.hof.setShut(sel.ref.id, !sel.ref.shut); Sound.play('cluck', 0.7, !sel.ref.shut ? 0 : 1); };
  UI.ext.info.kueche = (b, S) => {
    let h = '';
    for (const r of Sim.hof.recipes()) {
      const on = Sim.hof.recipeOn(b, r.id), miss = Sim.hof.missing(r);
      h += `<div class="row"><span>${ic(r.id)} ${RES[r.id].name}</span><div class="seg"><button class="${on ? 'on' : ''}" data-act="rec_${r.id}">${on ? 'wird gekocht' : 'aus'}</button></div></div>
        <div class="row sm"><span>${Object.keys(r.in).map(k => `<span${miss.includes(k) ? ' class="bad"' : ''} title="${RES[k].name}">${r.in[k]} ${ic(k)}</span>`).join(' ')}</span><b>Vorrat ${Math.floor(S.res[r.id])}</b></div>`;
    }
    return h + `<div class="hint">Die Köchin kocht reihum, wofür alle Zutaten da sind – sind Gäste im Berggasthaus, zuerst das, wonach dort gefragt wird. Auf Halde kocht sie nicht (höchstens ${BALANCE.hof.dishStock} je Gericht) – Gekochtes verdirbt. ${ic('mehl')} Mehl bringt der Händler mit. Gerichte sättigen viel besser als ihre Zutaten und heben die Stimmung.</div>`;
  };
  for (const r of Sim.hof.RECIPES) UI.ext.act['rec_' + r.id] = sel => Sim.hof.setRecipe(sel.ref.id, r.id, !Sim.hof.recipeOn(sel.ref, r.id));
})();
