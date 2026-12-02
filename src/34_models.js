// ---------------------------------------------------------------------------
// RENDERING – MODELLE: alle Gebäude, Figuren und Tiere werden per Code erzeugt
// ---------------------------------------------------------------------------
const Models = (() => {
  let M = null;
  const colCache = {};
  const C = hex => colCache[hex] || (colCache[hex] = new THREE.Color(hex));

  function initMaterials() {
    // PBR: Farbkarte (mit Fugenschatten), Normalenkarte, Rauheit und Verdeckung aus derselben prozeduralen Höhe;
    // die Flächenfarbe kommt weiter aus den Eckenfarben (Parameter c im Baukasten). Bei Regen werden alle Flächen nass.
    const std = (name, rough, ns, tint) => {
      const t = Tex.pbr(name), orm = Tex.tex(t.orm, false);
      const m = new THREE.MeshStandardMaterial({ map: Tex.tex(t.map), normalMap: Tex.tex(t.normal, false), normalScale: new THREE.Vector2(ns, ns),
        roughnessMap: orm, aoMap: orm, aoMapIntensity: 0.9, vertexColors: true, roughness: rough, color: tint });
      return Tex.weather(m, true);
    };
    M = {
      wood: std('wood', 1.0, 1.0, 0xeae4dc), stone: std('stone', 1.0, 1.15, 0xf2f0ea), roof: std('shingle', 1.0, 1.1, 0xe6e2dc), plaster: std('plaster', 1.0, 0.6, 0xffffff),
      plain: Tex.weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })),
      metal: Tex.weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.75 })),
      window: new THREE.MeshStandardMaterial({ color: 0x1b222c, emissive: 0xffb04a, emissiveIntensity: 0, roughness: 0.2 }),
      fire: new THREE.MeshStandardMaterial({ color: 0x2a0d00, emissive: 0xff6a1a, emissiveIntensity: 2.6 }),
      ghostOk: new THREE.MeshBasicMaterial({ color: 0x8cff8c, transparent: true, opacity: 0.5, depthWrite: false }),
      ghostBad: new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.5, depthWrite: false }),
    };
    return M;
  }

  // ----------------------------- Modell-Baukasten --------------------------
  class MB {
    constructor() { this.parts = {}; this.stack = [new THREE.Matrix4()]; this.ud = { smoke: [] }; }
    get top() { return this.stack[this.stack.length - 1]; }
    at(x, y, z, ry, fn) {
      const m = new THREE.Matrix4().makeRotationY(ry || 0).setPosition(x, y, z);
      this.stack.push(this.top.clone().multiply(m)); fn(); this.stack.pop(); return this;
    }
    point(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.top); }
    add(mat, geo, o = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      const m = new THREE.Matrix4().compose(new THREE.Vector3(o.x || 0, o.y || 0, o.z || 0),
        o.q || new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), new THREE.Vector3(o.sx || 1, o.sy || 1, o.sz || 1));
      g.applyMatrix4(this.top.clone().multiply(m));
      const part = this.parts[mat] || (this.parts[mat] = { pos: [], nor: [], uv: [], col: [] });
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = C(o.c === undefined ? 0xffffff : o.c), s = 0.39, gr = this.grime && mat !== 'fire' && mat !== 'window';
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
        // Gebäude: zum Boden hin dunkler (Spritzwasser, Schmutz, weniger Himmelslicht), oben von der Sonne gebleicht
        const k = gr ? 0.74 + 0.30 * clamp((y + 0.3) / 3.2, 0, 1) : 1;
        part.pos.push(x, y, z); part.nor.push(nx, ny, nz); part.col.push(c.r * k, c.g * k, c.b * k);
        if (o.keepUV) part.uv.push(u.getX(i), u.getY(i));
        else if (Math.abs(ny) > 0.75) part.uv.push(x * s, z * s);
        else if (Math.abs(nx) > Math.abs(nz)) part.uv.push(z * s, y * s);
        else part.uv.push(x * s, y * s);
      }
      return this;
    }
    // Quader: x/z = Mitte, y = Unterkante
    box(mat, w, h, d, x, y, z, o = {}) { return this.add(mat, new THREE.BoxGeometry(w, h, d), Object.assign({ x, y: y + h / 2, z }, o)); }
    cyl(mat, rt, rb, h, x, y, z, o = {}) { return this.add(mat, new THREE.CylinderGeometry(rt, rb, h, o.seg || 10), Object.assign({ x, y: y + h / 2, z }, o)); }
    ball(mat, r, x, y, z, o = {}) { return this.add(mat, new THREE.IcosahedronGeometry(r, o.detail === undefined ? 1 : o.detail), Object.assign({ x, y, z }, o)); }
    // Balken zwischen zwei Punkten
    beam(mat, a, b, t, o = {}) {
      const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va), len = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      const mid = va.add(vb).multiplyScalar(0.5);
      return this.add(mat, new THREE.BoxGeometry(t, len, o.t2 || t), Object.assign({ x: mid.x, y: mid.y, z: mid.z, q }, o));
    }
    // Satteldach: First entlang z, Breite w (inkl. Überstand), Firsthöhe h über y
    roof(mat, w, d, h, y, o = {}) {
      const L = Math.hypot(w / 2, h) + 0.12, ang = Math.atan2(h, w / 2), th = o.th || 0.2;
      this.at(o.x || 0, y, o.z || 0, o.ry || 0, () => {
        for (const sgn of [1, -1]) {
          const g = new THREE.BoxGeometry(L, th, d).toNonIndexed(), p = g.attributes.position, u = g.attributes.uv;
          for (let i = 0; i < p.count; i++) u.setXY(i, p.getZ(i) * 0.39, p.getX(i) * 0.39 * sgn);
          g.translate(sgn * (L / 2 - 0.06), 0, 0);
          this.add(mat, g, { y: h + th * 0.3, rz: -sgn * ang, c: o.c, keepUV: true });
        }
        this.box('wood', 0.22, 0.2, d + 0.1, 0, h + 0.12, 0, { c: o.ridge || 0x4a3524 });
      });
      return this;
    }
    gable(mat, w, h, y, z, o = {}) {
      const g = new THREE.BufferGeometry(), a = w / 2;
      g.setAttribute('position', new THREE.Float32BufferAttribute([-a, 0, 0, a, 0, 0, 0, h, 0, a, 0, 0, -a, 0, 0, 0, h, 0], 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
      return this.add(mat, g, Object.assign({ y, z }, o));
    }
    // Wände + passendes Dach mit Giebeln. Liefert Maße für Anbauten.
    house(o) {
      const { w, d, h, y = 0, pitch = 1.5, ov = 0.9, wall = 'wood', wc = 0x7a5536, rc = 0x6a5f55, gmat } = o;
      this.box(wall, w, h, d, 0, y, 0, { c: wc });
      const rw = w + ov * 2, rh = pitch * (rw / w), ry = y + h - (rh - pitch);
      this.gable(gmat || wall, w, pitch, y + h, d / 2 - 0.02, { c: o.gc || wc }); this.gable(gmat || wall, w, pitch, y + h, -d / 2 + 0.02, { c: o.gc || wc });
      this.roof('roof', rw, d + ov * 2, rh, ry, { c: rc });
      // Pfetten unterm Dachüberstand
      for (const sx of [-1, 1]) this.box('wood', 0.2, 0.22, d + ov * 2 - 0.2, sx * (w / 2 - 0.1), y + h - 0.12, 0, { c: 0x4a3524 });
      return { top: y + h, ridge: y + h + pitch, roofAt: x => ry + rh * (1 - Math.abs(x) / (rw / 2)) + 0.22 };
    }
    stones(n, w, d, roofAt, seed) {
      const r = mulberry32(seed);
      for (let i = 0; i < n; i++) { const x = (r() - 0.5) * w, z = (r() - 0.5) * d; this.ball('stone', 0.2 + r() * 0.12, x, roofAt(x) + 0.08, z, { sy: 0.6, c: 0x9a958c, detail: 0, ry: r() * 3 }); }
    }
    window(x, y, z, ry, o = {}) {
      const w = o.w || 0.8, h = o.h || 0.9;
      this.at(x, y, z, ry, () => {
        this.box('plain', w + 0.18, h + 0.18, 0.1, 0, -0.09, 0.02, { c: o.frame || 0xe9e2cf });
        this.box('window', w, h, 0.06, 0, 0, 0.07);
        this.box('plain', 0.05, h, 0.03, 0, 0, 0.11, { c: o.frame || 0xe9e2cf }); this.box('plain', w, 0.05, 0.03, 0, h / 2 - 0.025, 0.11, { c: o.frame || 0xe9e2cf });
        if (o.shutter) for (const s of [-1, 1]) this.box('plain', w / 2, h + 0.1, 0.06, s * (w * 0.75 + 0.1), -0.05, 0.05, { c: o.shutter });
        if (o.flowers) {
          this.box('wood', w + 0.3, 0.2, 0.26, 0, -0.34, 0.2, { c: 0x4d3623 });
          const r = mulberry32(Math.floor((x + 9) * 31 + z * 7 + y * 3));
          for (let i = 0; i < 7; i++) this.ball('plain', 0.11 + r() * 0.05, (i / 6 - 0.5) * w * 1.1, -0.08 + r() * 0.08, 0.22 + r() * 0.08, { c: r() < 0.75 ? o.flowers : 0x3d7a2c, detail: 0 });
        }
      });
    }
    door(x, y, z, ry, o = {}) {
      const w = o.w || 1.0, h = o.h || 1.9;
      this.at(x, y, z, ry, () => {
        this.box('wood', w + 0.24, h + 0.14, 0.12, 0, 0, 0.02, { c: 0x3b2a1c });
        this.box('wood', w, h, 0.08, 0, 0, 0.08, { c: o.c || 0x5c3d24 });
        this.box('metal', 0.07, 0.07, 0.08, w * 0.32, h * 0.5, 0.13, { c: 0x2a2a2c });
        if (o.cross) { this.beam('wood', [-w / 2, 0.1, 0.13], [w / 2, h - 0.1, 0.13], 0.1, { c: 0x3b2a1c, t2: 0.04 }); this.beam('wood', [w / 2, 0.1, 0.13], [-w / 2, h - 0.1, 0.13], 0.1, { c: 0x3b2a1c, t2: 0.04 }); }
      });
    }
    chimney(x, y, z, h, o = {}) {
      this.box('stone', 0.62, h, 0.62, x, y, z, { c: 0xa49e94 }); this.box('stone', 0.8, 0.14, 0.8, x, y + h, z, { c: 0x7d776f });
      this.ud.smoke.push(this.point(x, y + h + 0.25, z).toArray().concat(o.rate || 1));
    }
    balcony(w, y, z, o = {}) {
      this.box('wood', w, 0.12, 1.0, 0, y, z + 0.45, { c: 0x5a3e28 });
      this.box('wood', w, 0.09, 0.09, 0, y + 0.85, z + 0.92, { c: 0x4a3323 });
      for (let i = 0; i <= Math.round(w / 0.32); i++) this.box('wood', 0.09, 0.8, 0.05, -w / 2 + i * (w / Math.round(w / 0.32)), y + 0.1, z + 0.92, { c: 0x6b4a2f });
      if (o.flowers) { const r = mulberry32(7 + Math.floor(w * 10)); for (let i = 0; i < w * 4.5; i++) this.ball('plain', 0.14 + r() * 0.06, -w / 2 + 0.15 + r() * (w - 0.3), y + 0.95 + r() * 0.1, z + 1.02 + r() * 0.1, { c: r() < 0.72 ? o.flowers : (r() < 0.5 ? 0x3d7a2c : 0xf06a8a), detail: 0 }); }
    }
    woodpile(x, y, z, ry, n, len) {
      this.at(x, y, z, ry, () => {
        const r = mulberry32(n * 13);
        for (let row = 0; row < 4; row++) for (let i = 0; i < n - row % 2; i++)
          this.cyl('wood', 0.13, 0.13, len, (i - n / 2 + 0.5 + (row % 2) * 0.5) * 0.27, 0.13 + row * 0.24 - len / 2, 0, { rx: Math.PI / 2, seg: 6, c: r() < 0.5 ? 0x8a6a48 : 0x6b4c30, y: 0.13 + row * 0.24 });
      });
    }
    barrel(x, y, z, s = 1) {
      this.cyl('wood', 0.3 * s, 0.3 * s, 0.75 * s, x, y, z, { c: 0x7a5636, seg: 10 }); this.cyl('metal', 0.315 * s, 0.315 * s, 0.05, x, y + 0.14 * s, z, { c: 0x3a3a3c }); this.cyl('metal', 0.315 * s, 0.315 * s, 0.05, x, y + 0.58 * s, z, { c: 0x3a3a3c });
    }
    milkcan(x, y, z) { this.cyl('metal', 0.16, 0.19, 0.5, x, y, z, { c: 0xb9bcc0 }); this.cyl('metal', 0.09, 0.16, 0.14, x, y + 0.5, z, { c: 0xb9bcc0 }); this.cyl('metal', 0.11, 0.11, 0.04, x, y + 0.64, z, { c: 0x9a9da2 }); }
    base(w, d, h) { this.box('stone', w, 2.6 + h, d, 0, -2.6, 0, { c: 0x9c978d }); }
    build(cast = true) {
      const g = new THREE.Group();
      for (const k in this.parts) {
        const p = this.parts[k], geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
        const mesh = new THREE.Mesh(geo, M[k]); mesh.castShadow = cast; mesh.receiveShadow = true; g.add(mesh);
      }
      g.userData = this.ud; return g;
    }
  }

  // -------------------------------- Gebäude --------------------------------
  const B = {
    almhaus(b) {
      b.base(10, 8, 0.9);
      const r = b.house({ w: 9.4, d: 7.4, h: 2.5, y: 0.9, pitch: 1.9, ov: 1.1, wc: 0x7b6955, rc: 0x62594f, gc: 0x6f5d4b });
      b.stones(9, 9, 7, r.roofAt, 3);
      b.door(0.2, 0.9, 3.7, 0, { c: 0x4b3625 });
      b.window(-2.8, 2.25, 3.7, 0, { shutter: 0x4f6b4a, flowers: 0xc8232c }); b.window(3.1, 2.25, 3.7, 0, { shutter: 0x4f6b4a });
      b.window(0, 4.1, 3.72, 0, { w: 0.7, h: 0.7 });
      b.window(4.7, 2.25, 0.5, Math.PI / 2, { shutter: 0x4f6b4a }); b.window(-4.7, 2.25, -1, -Math.PI / 2, { shutter: 0x4f6b4a });
      b.balcony(7.6, 3.35, 3.7, {});
      b.box('stone', 2.2, 0.3, 1.1, 0.2, 0.6, 4.4, { c: 0x8f8a80 }); b.box('stone', 2.6, 0.3, 0.9, 0.2, 0.3, 5.0, { c: 0x8f8a80 });
      b.chimney(2.6, r.roofAt(2.6) - 0.5, -1.5, 1.7, { rate: 0.7 });
      b.woodpile(-4.95, 0.9, 1.2, Math.PI / 2, 7, 0.5);
      // Lagerplatz: Fässer, Kisten, Milchkannen
      b.barrel(-3.9, 0, 4.7); b.barrel(-4.6, 0, 4.9, 0.85); b.box('wood', 0.8, 0.6, 0.8, -3.2, 0, 5.1, { c: 0x8a6a45, ry: 0.3 }); b.box('wood', 0.7, 0.5, 0.7, -3.3, 0.6, 5.05, { c: 0x77583a, ry: -0.2 });
      b.milkcan(3.6, 0, 4.6); b.milkcan(4.05, 0, 4.85);
      b.box('wood', 2.0, 0.08, 0.4, 3.2, 1.35, 4.05, { c: 0x5a3e28 }); b.box('wood', 0.1, 0.45, 0.4, 2.4, 0.9, 4.05, { c: 0x4a3323 }); b.box('wood', 0.1, 0.45, 0.4, 4.0, 0.9, 4.05, { c: 0x4a3323 });
    },
    kapelle(b) {
      b.base(4.4, 6.2, 0.4);
      const w = 4, d = 5.6, h = 3.4;
      b.box('plaster', w, h, d, 0, 0.4, 0, { c: 0xf4efe4 });
      const pitch = 2.7, ov = 0.45, rw = w + ov * 2, rh = pitch * rw / w, ry = 0.4 + h - (rh - pitch);
      b.gable('plaster', w, pitch, 0.4 + h, d / 2 - 0.02, { c: 0xf4efe4 }); b.gable('plaster', w, pitch, 0.4 + h, -d / 2 + 0.02, { c: 0xf4efe4 });
      b.roof('roof', rw, d + ov * 2, rh, ry, { c: 0x4d423a });
      // Dachreiter mit Glocke und Kreuz
      b.box('wood', 1.05, 1.5, 1.05, 0, 0.4 + h + pitch - 0.5, d / 2 - 1.0, { c: 0x5a4330 });
      b.box('plain', 0.5, 0.6, 1.1, 0, 0.4 + h + pitch + 0.2, d / 2 - 1.0, { c: 0x16130f }); b.box('plain', 1.1, 0.6, 0.5, 0, 0.4 + h + pitch + 0.2, d / 2 - 1.0, { c: 0x16130f });
      b.ball('metal', 0.2, 0, 0.4 + h + pitch + 0.45, d / 2 - 1.0, { c: 0xc9a23a, detail: 1 });
      b.add('roof', new THREE.ConeGeometry(1.0, 2.2, 4), { x: 0, y: 0.4 + h + pitch + 2.1, z: d / 2 - 1.0, ry: Math.PI / 4, c: 0x4d423a });
      b.box('metal', 0.07, 0.9, 0.07, 0, 0.4 + h + pitch + 3.1, d / 2 - 1.0, { c: 0xd8b24a }); b.box('metal', 0.5, 0.07, 0.07, 0, 0.4 + h + pitch + 3.65, d / 2 - 1.0, { c: 0xd8b24a });
      // Portal & Fenster
      b.box('wood', 1.1, 1.9, 0.12, 0, 0.4, d / 2 + 0.03, { c: 0x4a3121 }); b.cyl('wood', 0.55, 0.55, 0.12, 0, 2.3 - 0.06, d / 2 + 0.03, { rx: Math.PI / 2, c: 0x4a3121, seg: 14, y: 2.3 });
      b.cyl('window', 0.36, 0.36, 0.08, 0, 0, d / 2 + 0.03, { rx: Math.PI / 2, y: 4.3, seg: 12 });
      for (const s of [-1, 1]) for (const z of [-1.2, 0.8]) { b.box('window', 0.08, 1.4, 0.5, s * (w / 2 + 0.01), 1.6, z); b.cyl('window', 0.25, 0.25, 0.08, s * (w / 2 + 0.01), 0, z, { rz: Math.PI / 2, y: 3.0, seg: 10 }); }
      b.cyl('plaster', 1.5, 1.5, h - 0.4, 0, 0.4, -d / 2, { c: 0xf4efe4, seg: 10 }); b.add('roof', new THREE.ConeGeometry(1.75, 1.2, 10), { y: 0.4 + h + 0.2, z: -d / 2, c: 0x4d423a });
      b.box('stone', 1.8, 0.2, 0.8, 0, 0.2, d / 2 + 0.5, { c: 0x8f8a80 });
    },
    heustadel(b) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('stone', 0.8, 3.3, 0.8, sx * 2.3, -2.6, sz * 1.8, { c: 0x9c978d });
      b.box('wood', 5.6, 0.25, 4.6, 0, 0.7, 0, { c: 0x4a3524 });
      const r = b.house({ w: 5.4, d: 4.4, h: 2.0, y: 0.95, pitch: 1.5, ov: 0.8, wc: 0x5f4a38, rc: 0x5d544b });
      for (let i = 0; i < 5; i++) { b.box('plain', 5.44, 0.07, 4.44, 0, 1.25 + i * 0.36, 0, { c: 0x1d1610 }); }
      b.box('plain', 1.6, 1.3, 0.1, 0, 1.3, 2.21, { c: 0xc9ab52 }); b.box('plain', 1.9, 1.0, 0.5, 0, 0.95, 2.3, { c: 0xd2b45c });
      b.stones(4, 5, 4, r.roofAt, 9);
      b.beam('wood', [-0.6, -0.1, 4.0], [-0.6, 0.85, 2.4], 0.14, { c: 0x5a4330 }); b.beam('wood', [0.6, -0.1, 4.0], [0.6, 0.85, 2.4], 0.14, { c: 0x5a4330 });
      for (let i = 0; i < 5; i++) b.box('wood', 1.5, 0.06, 0.3, 0, 0.05 + i * 0.19, 3.75 - i * 0.32, { c: 0x6b4c30 });
    },
    holzfaeller(b) {
      b.at(-0.9, 0, -0.7, 0, () => {
        b.base(3.9, 3.2, 0.35);
        const r = b.house({ w: 3.7, d: 3.0, h: 2.1, y: 0.35, pitch: 1.1, ov: 0.6, wc: 0x7d5a3a, rc: 0x5f564d });
        b.door(0.6, 0.35, 1.5, 0, { h: 1.75, w: 0.9 }); b.window(-0.9, 1.4, 1.5, 0, { w: 0.6, h: 0.6 });
        b.chimney(-1.0, r.roofAt(-1.0) - 0.4, -0.6, 1.1, { rate: 0.5 });
      });
      // Unterstand mit Brettern
      for (const z of [-1.9, 0.6]) { b.box('wood', 0.16, 2.2, 0.16, 2.6, -0.3, z, { c: 0x5a4330 }); }
      b.add('roof', new THREE.BoxGeometry(2.2, 0.14, 3.4), { x: 1.9, y: 2.0, z: -0.65, rz: -0.22, c: 0x5f564d });
      for (let i = 0; i < 5; i++) b.box('wood', 0.9, 0.09, 2.3, 1.9, 0.1 + i * 0.1, -0.7, { c: i % 2 ? 0xc79a5e : 0xb98c52, ry: (i % 2) * 0.05 });
      // Sägebock, Hackstock, Stämme
      b.at(0.3, 0, 1.6, 0, () => {
        for (const x of [-0.6, 0.6]) { b.beam('wood', [x, 0, -0.35], [x, 0.9, 0.3], 0.1, { c: 0x6b4c30 }); b.beam('wood', [x, 0, 0.35], [x, 0.9, -0.3], 0.1, { c: 0x6b4c30 }); }
        b.cyl('wood', 0.17, 0.17, 1.9, 0, 0, 0, { rz: Math.PI / 2, y: 0.78, c: 0x7a5a3c, seg: 8 });
      });
      b.cyl('wood', 0.35, 0.4, 0.5, -2.2, 0, 1.9, { c: 0x8a6a48, seg: 9 });
      b.beam('wood', [-2.2, 0.5, 1.9], [-1.7, 1.15, 1.75], 0.06, { c: 0x6b4c30 }); b.box('metal', 0.06, 0.26, 0.2, -2.15, 0.5, 1.9, { c: 0x6a6d72, rz: 0.6 });
      b.at(-2.4, 0, -0.2, 0, () => { for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) b.cyl('wood', 0.2, 0.2, 2.6, 0, 0, 0, { rx: Math.PI / 2, x: (i - (2 - row) / 2) * 0.42, y: 0.2 + row * 0.36, c: 0x6a4a30, seg: 8 }); });
      b.woodpile(2.75, 0, 1.6, Math.PI / 2, 5, 0.5);
    },
    wohnhuette(b) {
      b.base(6.6, 5.4, 0.7);
      const r = b.house({ w: 6.2, d: 5.0, h: 2.4, y: 0.7, pitch: 1.6, ov: 0.95, wc: 0x8a5d38, rc: 0x66594e, gc: 0x7c5231 });
      b.door(-1.4, 0.7, 2.5, 0); b.window(1.3, 2.0, 2.5, 0, { shutter: 0x2f6b3f, flowers: 0xd12a2a });
      b.window(0, 3.75, 2.52, 0, { w: 0.65, h: 0.7, shutter: 0x2f6b3f });
      b.window(3.1, 2.0, 0, Math.PI / 2, { shutter: 0x2f6b3f, flowers: 0xd12a2a }); b.window(-3.1, 2.0, 0.3, -Math.PI / 2, { shutter: 0x2f6b3f }); b.window(0.8, 2.0, -2.5, Math.PI, { shutter: 0x2f6b3f });
      b.balcony(5.2, 3.1, 2.5, { flowers: 0xd12a2a });
      b.chimney(1.6, r.roofAt(1.6) - 0.45, -1.0, 1.5, { rate: 1 });
      b.stones(5, 6, 5, r.roofAt, 5);
      b.box('stone', 1.6, 0.35, 0.9, -1.4, 0.35, 3.0, { c: 0x8f8a80 }); b.box('stone', 1.9, 0.35, 0.7, -1.4, 0, 3.6, { c: 0x8f8a80 });
      b.box('wood', 1.6, 0.08, 0.4, 1.4, 1.15, 2.8, { c: 0x5a3e28 }); b.box('wood', 0.1, 0.45, 0.4, 0.75, 0.7, 2.8, { c: 0x4a3323 }); b.box('wood', 0.1, 0.45, 0.4, 2.05, 0.7, 2.8, { c: 0x4a3323 });
      b.woodpile(-3.35, 0.7, -0.6, Math.PI / 2, 6, 0.5);
    },
    weide(b, hAt) {
      const W = 18, D = 14, pts = [], hx = W / 2 - 0.4, hz = D / 2 - 0.4;
      const side = (x0, z0, x1, z1, n) => { for (let i = 0; i < n; i++) pts.push([lerp(x0, x1, i / n), lerp(z0, z1, i / n)]); };
      side(-hx, hz, -hx, -hz, 6); side(-hx, -hz, hx, -hz, 8); side(hx, -hz, hx, hz, 6); side(hx, hz, 1.6, hz, 3); pts.push([1.6, hz], null, [-1.6, hz]); side(-1.6, hz, -hx, hz, 3); pts.push([-hx, hz]);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i]; if (!p) continue;
        const y = hAt(p[0], p[1]);
        b.cyl('wood', 0.09, 0.11, 1.5, p[0], y - 0.25, p[1], { c: 0x6b5138, seg: 6 });
        const q = pts[i + 1]; if (!q) continue;
        const y2 = hAt(q[0], q[1]);
        for (const hh of [0.5, 0.95]) b.beam('wood', [p[0], y + hh, p[1]], [q[0], y2 + hh, q[1]], 0.1, { c: hh > 0.6 ? 0x7d6044 : 0x6f553c, t2: 0.06 });
      }
      // offenes Gatter
      const gy = hAt(-1.6, hz);
      b.at(-1.6, gy, hz, -1.9, () => { for (const hh of [0.4, 0.7, 1.0]) b.box('wood', 2.6, 0.08, 0.05, 1.3, hh, 0, { c: 0x7d6044 }); b.beam('wood', [0.1, 0.4, 0], [2.5, 1.0, 0], 0.07, { c: 0x6f553c, t2: 0.05 }); b.box('wood', 0.09, 0.8, 0.07, 2.55, 0.3, 0, { c: 0x6b5138 }); });
      // Tränke und Salzleckstein
      const ty = hAt(5.5, -3.5);
      b.at(5.5, ty, -3.5, 0.3, () => { b.box('wood', 2.6, 0.5, 0.8, 0, 0.1, 0, { c: 0x5a4330 }); b.box('plain', 2.4, 0.06, 0.6, 0, 0.56, 0, { c: 0x4d7f94 }); for (const x of [-1.1, 1.1]) b.box('wood', 0.15, 0.3, 0.9, x, -0.15, 0, { c: 0x4a3524 }); });
      const sy = hAt(-5.5, 2.5);
      b.cyl('wood', 0.1, 0.1, 0.9, -5.5, sy - 0.2, 2.5, { c: 0x5a4330, seg: 6 }); b.box('plain', 0.3, 0.25, 0.3, -5.5, sy + 0.7, 2.5, { c: 0xe6e0d6 });
    },
    stall(b) {
      b.base(9.6, 6.6, 0.3);
      b.box('stone', 9.4, 2.3, 6.4, 0, 0.3, 0, { c: 0xa7a298 });
      const r = b.house({ w: 9.8, d: 6.8, h: 1.5, y: 2.6, pitch: 1.9, ov: 1.0, wc: 0x6f4d32, rc: 0x62574d, gc: 0x6f4d32 });
      for (let i = 0; i < 4; i++) b.box('plain', 9.84, 0.06, 6.84, 0, 2.85 + i * 0.36, 0, { c: 0x1d1610 });
      b.door(0, 0.3, 3.2, 0, { w: 2.4, h: 2.1, cross: true, c: 0x5c3d24 });
      b.window(-3.2, 1.6, 3.2, 0, { w: 0.7, h: 0.6, frame: 0x4a3524 }); b.window(3.2, 1.6, 3.2, 0, { w: 0.7, h: 0.6, frame: 0x4a3524 });
      for (const z of [-1.6, 1.4]) { b.window(4.7, 1.6, z, Math.PI / 2, { w: 0.7, h: 0.6, frame: 0x4a3524 }); b.window(-4.7, 1.6, z, -Math.PI / 2, { w: 0.7, h: 0.6, frame: 0x4a3524 }); }
      // Heuluke im Giebel
      b.box('wood', 1.5, 1.3, 0.08, 0, 4.15, 3.42, { c: 0x2c2018 }); b.box('plain', 1.3, 0.8, 0.3, 0, 4.15, 3.45, { c: 0xd2b45c });
      b.beam('wood', [0, 5.6, 3.3], [0, 5.6, 4.5], 0.14, { c: 0x4a3524 });
      // Laterne, Mistgabel, Heuballen, Trog
      b.box('metal', 0.2, 0.3, 0.2, 1.6, 2.1, 3.35, { c: 0x2a2a2c }); b.box('window', 0.15, 0.2, 0.15, 1.6, 2.12, 3.38);
      b.beam('wood', [-1.9, 0, 3.6], [-1.75, 1.7, 3.3], 0.05, { c: 0x7d6044 });
      b.box('plain', 1.1, 0.7, 0.8, -3.9, 0, 3.9, { c: 0xcdb056, ry: 0.2 }); b.box('plain', 1.0, 0.6, 0.7, -3.8, 0.7, 3.85, { c: 0xd6ba62, ry: -0.15 });
      b.box('wood', 2.2, 0.45, 0.7, 3.6, 0, 3.9, { c: 0x5a4330 });
      b.ball('plain', 0.9, 5.3, 0.05, -2.2, { sy: 0.45, c: 0x4a3a22, detail: 1 });
      b.stones(7, 9, 6, r.roofAt, 11);
    },
    sennerei(b) {
      b.at(0, 0, -0.9, 0, () => {
        b.base(6.2, 3.8, 0.5);
        b.box('stone', 6.0, 1.1, 3.6, 0, 0.5, 0, { c: 0xa7a298 });
        const r = b.house({ w: 6.0, d: 3.6, h: 1.5, y: 1.6, pitch: 1.5, ov: 0.8, wc: 0x86593a, rc: 0x64584e });
        b.door(-1.9, 0.5, 1.8, 0, { h: 1.8, w: 0.9 }); b.window(1.9, 1.9, 1.8, 0, { shutter: 0x8c2f25, flowers: 0xf2c230 }); b.window(3.0, 1.9, 0, Math.PI / 2, { shutter: 0x8c2f25 }); b.window(-3.0, 1.9, 0, -Math.PI / 2, { shutter: 0x8c2f25 });
        b.chimney(2.0, r.roofAt(2.0) - 0.5, -0.4, 2.0, { rate: 1.6 });
        b.stones(4, 6, 3.4, r.roofAt, 4);
      });
      // Vordach mit Kupferkessel über dem Feuer
      for (const x of [-2.9, 2.9]) b.box('wood', 0.18, 2.6, 0.18, x, -0.2, 2.5, { c: 0x5a4330 });
      b.add('roof', new THREE.BoxGeometry(6.6, 0.16, 2.6), { x: 0, y: 2.62, z: 1.75, rx: 0.2, c: 0x64584e });
      b.box('stone', 6.2, 0.25, 2.2, 0, 0, 1.75, { c: 0x8f8a80 });
      b.at(0, 0.25, 1.9, 0, () => {
        for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; b.ball('stone', 0.2, Math.cos(a) * 0.55, 0.1, Math.sin(a) * 0.55, { c: 0x77726a, detail: 0 }); }
        b.ball('fire', 0.22, 0, 0.15, 0, { detail: 0, sy: 0.6 }); b.ball('fire', 0.13, 0.15, 0.2, 0.1, { detail: 0 });
        b.add('metal', new THREE.SphereGeometry(0.62, 14, 8, 0, TAU, Math.PI / 2, Math.PI / 2), { y: 1.05, c: 0xc17a3a }); b.cyl('metal', 0.64, 0.62, 0.08, 0, 1.02, 0, { c: 0xd08a45, seg: 14 });
        b.cyl('plain', 0.57, 0.57, 0.02, 0, 1.03, 0, { c: 0xf4f0e2, seg: 14 });
        b.beam('wood', [-0.95, 0, -0.3], [0, 2.1, 0], 0.09, { c: 0x4a3524 }); b.beam('wood', [0.95, 0, -0.3], [0, 2.1, 0], 0.09, { c: 0x4a3524 }); b.beam('wood', [0, 0, 0.9], [0, 2.1, 0], 0.09, { c: 0x4a3524 });
        b.box('metal', 0.03, 1.0, 0.03, 0, 1.1, 0, { c: 0x2a2a2c });
        b.ud.smoke.push(b.point(0, 1.2, 0).toArray().concat(0.5));
      });
      b.milkcan(-2.3, 0.25, 2.3); b.milkcan(-1.9, 0.25, 2.55); b.milkcan(-2.5, 0.25, 2.7);
      b.box('wood', 1.5, 0.07, 0.5, 2.0, 1.15, 1.3, { c: 0x6b4c30 }); b.box('wood', 0.08, 0.9, 0.5, 1.35, 0.25, 1.3, { c: 0x5a4330 }); b.box('wood', 0.08, 0.9, 0.5, 2.65, 0.25, 1.3, { c: 0x5a4330 });
      for (const x of [1.65, 2.3]) b.cyl('plain', 0.24, 0.24, 0.15, x, 1.22, 1.3, { c: 0xf0dc8a, seg: 12 });
    },
    kaesekeller(b) {
      // Erdhügel mit Steinfront
      b.ball('plain', 3.4, 0, -0.2, -0.6, { sy: 0.62, sz: 1.05, c: 0x466a22, detail: 2 });
      b.box('stone', 6.4, 3.9, 0.7, 0, -0.9, 2.1, { c: 0xa7a298 }); b.box('stone', 6.8, 0.3, 0.9, 0, 3.0, 2.1, { c: 0x8a857c });
      for (const s of [-1, 1]) b.box('stone', 0.7, 2.6, 2.4, s * 3.05, -0.9, 1.1, { c: 0x9c978d });
      b.box('wood', 1.5, 1.9, 0.14, 0, 0, 2.48, { c: 0x3b2a1c }); b.cyl('wood', 0.75, 0.75, 0.14, 0, 0, 2.48, { rx: Math.PI / 2, y: 1.9, c: 0x3b2a1c, seg: 14 });
      b.box('wood', 1.3, 1.85, 0.1, 0, 0, 2.54, { c: 0x5c3d24 }); b.cyl('wood', 0.65, 0.65, 0.1, 0, 0, 2.54, { rx: Math.PI / 2, y: 1.85, c: 0x5c3d24, seg: 14 });
      for (const y of [0.5, 1.5]) b.box('metal', 1.3, 0.08, 0.03, 0, y, 2.6, { c: 0x2a2a2c });
      b.cyl('stone', 0.25, 0.3, 0.9, 1.4, 1.75, -0.6, { c: 0x8a857c, seg: 8 });
      // Reiferegal unterm Vordach – die Laibe setzt die Engine je nach Reifegrad ein
      b.ud.cheese = [];
      for (const s of [-1, 1]) {
        b.at(s * 2.25, 0, 2.95, 0, () => {
          for (const x of [-0.75, 0.75]) b.box('wood', 0.09, 1.75, 0.5, x, 0, 0, { c: 0x5a4330 });
          for (const y of [0.45, 1.05]) { b.box('wood', 1.6, 0.06, 0.55, 0, y, 0, { c: 0x7d6044 }); for (const x of [-0.37, 0.37]) b.ud.cheese.push(b.point(x, y + 0.06, 0).toArray()); }
          b.add('roof', new THREE.BoxGeometry(1.9, 0.1, 0.9), { y: 1.85, z: 0.05, rx: 0.25, c: 0x64584e });
        });
      }
      b.box('stone', 2.0, 0.2, 0.9, 0, -0.05, 3.0, { c: 0x8f8a80 });
    },
    sudhuette(b) {
      b.at(-0.8, 0, -0.8, 0, () => {
        b.base(4.0, 3.0, 0.4);
        const r = b.house({ w: 3.8, d: 2.8, h: 2.1, y: 0.4, pitch: 1.2, ov: 0.6, wc: 0x80603f, rc: 0x5f564d });
        b.door(-0.8, 0.4, 1.4, 0, { h: 1.75, w: 0.85 }); b.window(0.9, 1.5, 1.4, 0, { w: 0.6, h: 0.6, shutter: 0x5a3a78, flowers: 0xe9e4f2 });
        b.window(1.9, 1.5, 0, Math.PI / 2, { w: 0.6, h: 0.6, shutter: 0x5a3a78 });
      });
      // gemauerter Herd mit Sudkessel
      b.at(0.2, 0, 1.5, 0, () => {
        b.box('stone', 1.5, 0.8, 1.1, 0, 0, 0, { c: 0x9c978d }); b.box('fire', 0.5, 0.3, 0.1, 0, 0.2, 0.52);
        b.cyl('metal', 0.5, 0.42, 0.55, 0, 0.8, 0, { c: 0x2c2c30, seg: 12 }); b.cyl('plain', 0.45, 0.45, 0.02, 0, 1.33, 0, { c: 0x4a1d4f, seg: 12 });
        b.box('stone', 0.4, 2.0, 0.4, -0.5, 0.8, -0.35, { c: 0xa49e94 });
        b.ud.smoke.push(b.point(-0.5, 3.0, -0.35).toArray().concat(1.1)); b.ud.smoke.push(b.point(0, 1.5, 0).toArray().concat(0.4));
      });
      // Tisch mit Flaschen, Körbe voller Dolden
      b.at(2.1, 0, 1.2, 0.15, () => {
        b.box('wood', 1.5, 0.08, 0.8, 0, 0.85, 0, { c: 0x7d6044 }); for (const x of [-0.65, 0.65]) for (const z of [-0.3, 0.3]) b.box('wood', 0.08, 0.85, 0.08, x, 0, z, { c: 0x5a4330 });
        for (let i = 0; i < 5; i++) { const x = -0.55 + i * 0.27, z = (i % 2) * 0.2 - 0.1; b.cyl('plain', 0.07, 0.08, 0.26, x, 0.93, z, { c: 0x5b1f55, seg: 8 }); b.cyl('plain', 0.03, 0.05, 0.12, x, 1.19, z, { c: 0x5b1f55, seg: 6 }); b.cyl('plain', 0.03, 0.03, 0.04, x, 1.31, z, { c: 0xc9a66b, seg: 6 }); }
      });
      for (const [x, z] of [[2.5, 2.2], [1.7, 2.3]]) { b.cyl('plain', 0.32, 0.25, 0.3, x, 0, z, { c: 0xa9844e, seg: 10 }); b.ball('plain', 0.27, x, 0.3, z, { sy: 0.5, c: 0x2d1438, detail: 1 }); }
      b.woodpile(-2.85, 0, 1.2, Math.PI / 2, 5, 0.5);
    },
  };
  const LOOKS = {};   // zusätzliche Figuren-Aussehen: LOOKS.name = rnd => ({ shirt, vest, pants, hair, sock, hat, beard, cape })
  function building(type, hAt) {
    const b = new MB(); b.grime = true; (B[type] || B.heustadel)(b, hAt || (() => 0));
    return b.build();
  }

  // -------------------------------- Figuren --------------------------------
  const SKIN = 0xe2b08c;
  function partMesh(fn) { const b = new MB(); fn(b); const g = b.build(); return g; }
  function human(look, seed = 0) {
    const r = mulberry32(seed * 97 + 5), female = look === 'vroni';
    const L = {
      vroni: { shirt: 0xf3eee3, vest: 0xa3242b, pants: 0x2f5d8a, hair: 0xd9ae45, sock: 0xf1ece0 },
      sepp: { shirt: 0xeee8da, vest: 0x4f5b3b, pants: 0x4a3828, hair: 0xcfcfca, sock: 0xe6dfcf, hat: 0x38543b, beard: 0xd6d6d0 },
      knecht: { shirt: [0xe9e4d8, 0x90a9c6, 0xb8554a, 0xd9c79a][Math.floor(r() * 4)], vest: 0, pants: 0x5a4330, hair: [0x4a3222, 0x2b2019, 0x8a5a2e][Math.floor(r() * 3)], sock: 0xe6dfcf, hat: r() < 0.6 ? 0x3d3027 : 0 },
      hirte: { shirt: 0x545b4b, vest: 0, pants: 0x3d3329, hair: 0x4a3222, sock: 0x6b6558, hat: 0x2b2722, cape: 0x4f5747 },
      haendler: { shirt: 0x2f4d80, vest: 0x24365a, pants: 0x2a2a30, hair: 0x2b2019, sock: 0x2a2a30, hat: 0x1d1d22, beard: 0x3a2a1f },
    }[look] || (LOOKS[look] && LOOKS[look](r)) || {};
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const leg = sx => { const g = partMesh(b => {
      b.box('plain', 0.17, 0.42, 0.19, 0, -0.42, 0, { c: L.pants }); b.box('plain', 0.14, 0.34, 0.15, 0, -0.76, 0, { c: L.sock }); b.box('plain', 0.17, 0.1, 0.27, 0, -0.84, 0.04, { c: 0x2a1d14 });
    }); g.position.set(sx * 0.11, 0.84, 0); root.add(g); return g; };
    const arm = sx => { const g = partMesh(b => {
      b.box('plain', 0.12, 0.5, 0.13, 0, -0.5, 0, { c: L.shirt }); b.ball('plain', 0.07, 0, -0.56, 0, { c: SKIN, detail: 0 });
    }); g.position.set(sx * 0.28, 1.32, 0); body.add(g); return g; };
    const legL = leg(-1), legR = leg(1), armL = arm(-1), armR = arm(1);
    body.add(partMesh(b => {
      b.box('plain', 0.44, 0.52, 0.25, 0, 0.82, 0, { c: L.shirt });
      if (L.vest) { b.box('plain', 0.46, 0.4, 0.27, 0, 0.84, 0, { c: L.vest }); b.box('plain', 0.14, 0.4, 0.28, 0, 0.92, 0, { c: L.shirt }); }
      else { for (const s of [-1, 1]) b.box('plain', 0.05, 0.5, 0.27, s * 0.12, 0.83, 0, { c: 0x3a2a1c }); }
      b.box('plain', 0.46, 0.08, 0.27, 0, 0.8, 0, { c: 0x2a1d14 });
      if (female) {
        b.add('plain', new THREE.CylinderGeometry(0.2, 0.36, 0.62, 10), { y: 0.56, c: L.pants });
        b.box('plain', 0.3, 0.55, 0.03, 0, 0.3, 0.3, { c: 0xf1ece0, rx: -0.2 });
        b.box('plain', 0.3, 0.14, 0.27, 0, 1.2, 0, { c: L.shirt });
      } else b.box('plain', 0.44, 0.22, 0.25, 0, 0.62, 0, { c: L.pants });
      if (L.cape) b.add('plain', new THREE.CylinderGeometry(0.2, 0.42, 0.95, 9), { y: 0.95, c: L.cape });
      if (look === 'haendler') { b.box('wood', 0.5, 0.8, 0.3, 0, 0.8, -0.3, { c: 0x8a6a45 }); b.box('plain', 0.46, 0.2, 0.3, 0, 1.6, -0.3, { c: 0xb8554a }); b.box('plain', 0.4, 0.25, 0.25, 0, 1.8, -0.3, { c: 0xd9c79a }); }
    }));
    const head = partMesh(b => {
      b.cyl('plain', 0.06, 0.07, 0.08, 0, 0, 0, { c: SKIN, seg: 6 });
      b.ball('plain', 0.165, 0, 0.21, 0, { c: SKIN, detail: 1 });
      b.box('plain', 0.04, 0.05, 0.05, 0, 0.19, 0.16, { c: 0xd49a78 });
      for (const s of [-1, 1]) b.box('plain', 0.03, 0.03, 0.02, s * 0.06, 0.25, 0.15, { c: 0x1d1612 });
      b.ball('plain', 0.172, 0, 0.245, -0.03, { c: L.hair, detail: 1, sy: 0.9 });
      if (female) { for (const s of [-1, 1]) { b.cyl('plain', 0.04, 0.03, 0.34, s * 0.15, -0.08, 0.02, { c: L.hair, seg: 6 }); b.ball('plain', 0.04, s * 0.15, -0.1, 0.02, { c: 0xa3242b, detail: 0 }); } b.ball('plain', 0.06, 0, 0.36, -0.08, { c: L.hair, detail: 0 }); }
      if (L.beard) b.ball('plain', 0.12, 0, 0.12, 0.08, { c: L.beard, detail: 1, sy: 1.1, sz: 0.8 });
      if (L.hat) {
        const wide = look === 'hirte' ? 0.34 : 0.27;
        b.cyl('plain', wide, wide, 0.03, 0, 0.33, 0, { c: L.hat, seg: 12 }); b.cyl('plain', 0.13, 0.17, look === 'haendler' ? 0.24 : 0.15, 0, 0.35, 0, { c: L.hat, seg: 10 });
        if (look === 'sepp') { b.box('plain', 0.02, 0.2, 0.06, 0.14, 0.4, -0.02, { c: 0xe8e4d8, rz: -0.3 }); b.cyl('plain', 0.172, 0.172, 0.04, 0, 0.36, 0, { c: 0xb8862e, seg: 10 }); }
      }
    }); head.position.y = 1.34; body.add(head);
    // Werkzeuge & Traglasten
    const props = {};
    const prop = (name, parent, fn, x, y, z) => { const g = partMesh(fn); g.position.set(x, y, z); g.visible = false; parent.add(g); props[name] = g; };
    prop('axe', armR, b => { b.box('wood', 0.04, 0.04, 0.75, 0, -0.02, 0.3, { c: 0x7d6044 }); b.box('metal', 0.04, 0.24, 0.14, 0, -0.14, 0.62, { c: 0x8a8d92 }); }, 0, -0.56, 0);
    prop('saw', armR, b => { b.box('metal', 0.02, 0.12, 0.8, 0, -0.06, 0.4, { c: 0x9a9da2 }); b.box('wood', 0.04, 0.16, 0.1, 0, -0.08, 0, { c: 0x5a4330 }); }, 0, -0.56, 0);
    prop('ladle', armR, b => { b.box('wood', 0.04, 0.9, 0.04, 0, -0.9, 0.05, { c: 0x7d6044 }); }, 0, -0.56, 0);
    prop('staff', armR, b => { b.cyl('wood', 0.025, 0.03, 1.7, 0, -0.9, 0.06, { c: 0x6b4c30, seg: 6 }); }, 0, -0.56, 0);
    prop('milch', body, b => { b.cyl('metal', 0.14, 0.16, 0.36, 0, 0, 0, { c: 0xb9bcc0 }); b.cyl('metal', 0.08, 0.14, 0.1, 0, 0.36, 0, { c: 0xb9bcc0 }); }, 0, 0.82, 0.36);
    prop('kaese', body, b => { b.cyl('plain', 0.24, 0.24, 0.13, 0, 0, 0, { c: 0xf0dc8a, seg: 12 }); }, 0, 0.98, 0.38);
    prop('korb', body, b => { b.cyl('plain', 0.2, 0.15, 0.2, 0, 0, 0, { c: 0xa9844e, seg: 9 }); b.ball('plain', 0.18, 0, 0.2, 0, { sy: 0.5, c: 0x2d1438, detail: 1 }); }, 0, 0.9, 0.38);
    prop('stamm', body, b => { b.cyl('wood', 0.12, 0.13, 1.7, 0, 0, 0, { rx: Math.PI / 2, y: 0, c: 0x6a4a30, seg: 7 }); }, 0.26, 1.5, 0);
    if (look === 'hirte') props.staff.visible = true;
    root.scale.setScalar(1.22);
    return { root, body, legL, legR, armL, armR, head, props, look, t: r() * 10, lastCarry: null };
  }
  function animateHuman(h, anim, dt, carry, speed) {
    h.t += dt * (anim === 'walk' || anim === 'carry' ? speed : 1);
    const t = h.t, P = h.props;
    let lL = 0, lR = 0, aL = 0, aR = 0, aLz = 0.06, aRz = -0.06, by = 0, lean = 0, hx = 0, hy = 0;
    let tool = h.look === 'hirte' ? 'staff' : null;
    switch (anim) {
      case 'walk': case 'carry': { const s = Math.sin(t * 9.5); lL = s * 0.6; lR = -s * 0.6; aL = -s * 0.5; aR = s * 0.5; by = Math.abs(Math.cos(t * 9.5)) * 0.035; lean = 0.05;
        if (carry === 'stamm') { aR = -2.7; aRz = 0.1; } else if (carry) { aL = -1.15; aR = -1.15; aLz = -0.25; aRz = 0.25; }
        else if (tool) { aR = -0.5 + s * 0.12; }
        break; }
      case 'chop': { const p = (t * 1.05) % 1; const sw = p < 0.62 ? lerp(-0.7, -2.9, smooth(0, 0.62, p)) : p < 0.74 ? lerp(-2.9, -0.55, (p - 0.62) / 0.12) : -0.55 - (p - 0.74) * 0.5;
        aL = sw; aR = sw; aLz = -0.25; aRz = 0.25; lean = p > 0.62 ? 0.3 : 0.05; lL = 0.25; lR = -0.25; tool = 'axe'; break; }
      case 'saw': { const s = Math.sin(t * 7.5); aR = -1.15 + s * 0.4; aL = -0.9; aLz = -0.2; lean = 0.28 + s * 0.04; lL = 0.3; lR = -0.2; tool = 'saw'; break; }
      case 'milk': { const s = Math.sin(t * 9); by = -0.4; lL = -1.35; lR = -1.35; aL = -0.75 + s * 0.22; aR = -0.75 - s * 0.22; lean = 0.25; hx = 0.25; tool = null; break; }
      case 'work': { aR = -1.25 + Math.sin(t * 3.6) * 0.22; aRz = Math.cos(t * 3.6) * 0.35; aL = -0.3; lean = 0.14; hx = 0.2; tool = 'ladle'; break; }
      case 'gather': { const s = Math.sin(t * 4.5); aL = -2.1 + s * 0.5; aR = -2.1 - s * 0.5; hx = -0.3; by = Math.max(0, s) * 0.03; tool = null; break; }
      case 'cheer': { const s = Math.sin(t * 8); aL = -2.8; aR = -2.8; aLz = -0.3 + s * 0.25; aRz = 0.3 - s * 0.25; by = Math.abs(s) * 0.08; tool = null; break; }
      default: { aL = Math.sin(t * 1.4) * 0.05; aR = -aL; hy = Math.sin(t * 0.45) * 0.45; by = Math.sin(t * 1.4) * 0.006; if (tool) aR = -0.45; }
    }
    const k = Math.min(1, dt * 14);
    h.legL.rotation.x = lerp(h.legL.rotation.x, lL, k); h.legR.rotation.x = lerp(h.legR.rotation.x, lR, k);
    h.armL.rotation.x = lerp(h.armL.rotation.x, aL, k); h.armR.rotation.x = lerp(h.armR.rotation.x, aR, k);
    h.armL.rotation.z = lerp(h.armL.rotation.z, aLz, k); h.armR.rotation.z = lerp(h.armR.rotation.z, aRz, k);
    h.body.position.y = lerp(h.body.position.y, by, k); h.body.rotation.x = lerp(h.body.rotation.x, lean, k);
    h.head.rotation.x = lerp(h.head.rotation.x, hx, k); h.head.rotation.y = lerp(h.head.rotation.y, hy, k);
    for (const n of ['axe', 'saw', 'ladle', 'staff']) P[n].visible = tool === n;
    if (carry !== h.lastCarry) { h.lastCarry = carry; for (const n of ['milch', 'kaese', 'korb', 'stamm']) P[n].visible = carry === n; }
  }

  // --------------------------------- Tiere ---------------------------------
  function quadruped(kind, hue = 0) {
    const cow = kind === 'cow';
    const coat = cow ? [0x8a5230, 0xa3683a, 0x6a4028][hue % 3] : 0x75614d, white = 0xf1ebe0, dark = cow ? 0x3a2a20 : 0x3d3026;
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const LH = cow ? 0.72 : 0.85, BY = LH + (cow ? 0.42 : 0.36), BL = cow ? 0.95 : 0.85;
    body.add(partMesh(b => {
      b.ball('plain', 0.5, 0, BY, 0, { sx: cow ? 0.98 : 0.8, sy: cow ? 0.92 : 0.8, sz: BL * 2, c: coat, detail: 2 });
      if (cow) {
        const r = mulberry32(hue * 7 + 3);
        b.ball('plain', 0.4, 0, BY - 0.18, 0.1, { sx: 1.0, sy: 0.75, sz: 1.9, c: white, detail: 1 });
        for (let i = 0; i < 4; i++) { const sd = i % 2 ? 1 : -1; b.ball('plain', 0.2 + r() * 0.12, sd * (0.3 + r() * 0.08), BY + (r() - 0.35) * 0.3, (r() - 0.5) * 1.3, { sx: 0.75, sy: 1.1 + r() * 0.5, sz: 1.2 + r() * 0.6, c: white, detail: 1 }); }
        b.ball('plain', 0.17, 0, LH + 0.02, -0.5, { c: 0xe8a9a0, detail: 1 });
        b.ball('plain', 0.2, 0, BY + 0.38, 0.62, { sx: 0.9, sy: 0.6, sz: 1.2, c: coat, detail: 1 });
      } else {
        b.box('plain', 0.86, 0.08, 0.9, 0, BY + 0.36, -0.05, { c: 0x8c2f25 });
        for (const s of [-1, 1]) { b.box('wood', 0.3, 0.5, 0.7, s * 0.52, BY - 0.1, -0.05, { c: 0x8a6a45 }); b.ball('plain', 0.24, s * 0.5, BY + 0.5, -0.1, { sy: 0.8, c: 0xcbb98f, detail: 1 }); }
        b.cyl('plain', 0.14, 0.14, 0.9, 0, 0, 0, { rz: Math.PI / 2, y: BY + 0.62, z: 0.25, c: 0x5a6b8a, seg: 8 });
        b.box('plain', 0.07, 0.3, 0.5, 0, BY + 0.3, 0.7, { c: dark });
      }
    }));
    const leg = (sx, z, front) => { const g = partMesh(b => {
      b.box('plain', 0.15, LH * 0.55, 0.17, 0, -LH * 0.55, 0, { c: coat }); b.box('plain', 0.12, LH * 0.38, 0.13, 0, -LH * 0.93, 0, { c: cow ? white : coat }); b.box('plain', 0.14, 0.08, 0.16, 0, -LH, 0, { c: dark });
    }); g.position.set(sx * (cow ? 0.27 : 0.22), LH, z); root.add(g); return g; };
    const legs = [leg(-1, BL * 0.72, 1), leg(1, BL * 0.72, 1), leg(-1, -BL * 0.72, 0), leg(1, -BL * 0.72, 0)];
    const head = partMesh(b => {
      b.ball('plain', 0.2, 0, 0.1, 0.25, { sx: 1.0, sy: 1.0, sz: 1.6, c: coat, detail: 1 });
      b.ball('plain', 0.2, 0, 0.02, 0.55, { sx: 0.85, sy: 0.85, sz: 1.2, c: cow ? white : coat, detail: 1 });
      b.ball('plain', 0.13, 0, -0.03, 0.78, { sx: 1.1, sy: 0.9, sz: 0.8, c: cow ? 0xe8b0a6 : dark, detail: 1 });
      for (const s of [-1, 1]) {
        b.box('plain', 0.03, 0.04, 0.03, s * 0.15, 0.12, 0.52, { c: 0x16110d });
        if (cow) { b.add('plain', new THREE.ConeGeometry(0.04, 0.22, 6), { x: s * 0.2, y: 0.3, z: 0.28, rz: -s * 0.9, c: 0xe6dcc8 }); b.ball('plain', 0.08, s * 0.25, 0.14, 0.24, { sx: 1.3, sy: 0.5, c: coat, detail: 0 }); }
        else b.box('plain', 0.07, 0.3, 0.05, s * 0.1, 0.25, 0.2, { c: coat, rz: -s * 0.2 });
      }
      if (cow) { b.box('plain', 0.3, 0.06, 0.08, 0, -0.16, 0.2, { c: 0x5a3e28 }); b.cyl('metal', 0.07, 0.11, 0.16, 0, -0.34, 0.2, { c: 0xc9a23a, seg: 8 }); }
    }); head.position.set(0, BY + 0.3, BL * 0.82); body.add(head);
    const tail = partMesh(b => { b.box('plain', 0.04, 0.6, 0.04, 0, -0.6, 0, { c: coat }); b.ball('plain', 0.06, 0, -0.64, 0, { c: dark, detail: 0, sy: 1.6 }); });
    tail.position.set(0, BY + 0.3, -BL * 0.98); body.add(tail);
    root.scale.setScalar(cow ? 1.12 : 1.1);
    return { root, body, legs, head, tail, t: Math.random() * 10 };
  }
  function animateQuad(q, anim, dt, speed) {
    q.t += dt * (anim === 'walk' || anim === 'run' ? speed : 1);
    const t = q.t, k = Math.min(1, dt * 8);
    let amp = 0, f = 0, hx = 0.12, hy = 0, by = 0;
    if (anim === 'walk') { amp = 0.42; f = 5.5; hx = 0.15 + Math.sin(t * 5.5) * 0.04; }
    else if (anim === 'run') { amp = 0.8; f = 11; hx = -0.1; by = Math.abs(Math.sin(t * 11)) * 0.07; }
    else if (anim === 'graze') { hx = 1.02 + Math.sin(t * 5) * 0.07; hy = Math.sin(t * 0.7) * 0.25; }
    else { hx = 0.1; hy = Math.sin(t * 0.5) * 0.5; }
    const s = Math.sin(t * f) * amp;
    q.legs[0].rotation.x = lerp(q.legs[0].rotation.x, s, k); q.legs[3].rotation.x = lerp(q.legs[3].rotation.x, s, k);
    q.legs[1].rotation.x = lerp(q.legs[1].rotation.x, -s, k); q.legs[2].rotation.x = lerp(q.legs[2].rotation.x, -s, k);
    q.head.rotation.x = lerp(q.head.rotation.x, hx, k * 0.5); q.head.rotation.y = lerp(q.head.rotation.y, hy, k * 0.5);
    q.tail.rotation.z = Math.sin(t * 2.3) * 0.35; q.tail.rotation.x = 0.15 + Math.sin(t * 1.7) * 0.1;
    q.body.position.y = by;
  }

  // ------------------------------ Kleinteile -------------------------------
  function bush(seed) {
    const r = mulberry32(seed * 31 + 7), b = new MB(), umbels = [];
    for (let i = 0; i < 4; i++) b.beam('wood', [0, 0, 0], [(r() - 0.5) * 1.6, 1.6 + r() * 0.8, (r() - 0.5) * 1.6], 0.09, { c: 0x5a4a38 });
    for (let i = 0; i < 9; i++) { const a = r() * TAU, d = r() * 1.15; b.ball('plain', 0.75 + r() * 0.45, Math.cos(a) * d, 1.5 + r() * 1.1, Math.sin(a) * d, { c: [0x35602c, 0x2c5226, 0x437534][i % 3], detail: 1, sy: 0.8 }); }
    const g = b.build();
    for (let i = 0; i < BALANCE.bushMax * 3; i++) {
      const a = r() * TAU, d = 0.9 + r() * 0.6, u = partMesh(m => {
        m.ball('plain', 0.26, 0, 0, 0, { sy: 0.42, c: 0x24102e, detail: 1 }); for (let k = 0; k < 5; k++) m.ball('plain', 0.07, (r() - 0.5) * 0.36, 0.06, (r() - 0.5) * 0.36, { c: 0x3a1a4a, detail: 0 });
      });
      u.position.set(Math.cos(a) * d, 1.5 + r() * 1.3, Math.sin(a) * d); g.add(u); umbels.push(u);
    }
    return { g, umbels };
  }
  function cheeseWheel() { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 14), new THREE.MeshStandardMaterial({ color: 0xf2e6b0, roughness: 0.6 })); m.castShadow = true; return m; }
  function ghost(type, hAt) {
    const g = building(type, hAt);
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.material = M.ghostOk; o.renderOrder = 5; } });
    return g;
  }
  return { initMaterials, building, human, animateHuman, quadruped, animateQuad, bush, cheeseWheel, ghost, MB, B, LOOKS, C, partMesh, get M() { return M; } };
})();
