// ---------------------------------------------------------------------------
// BAUDETAILS – Feinschicht über dem Modell-Baukasten (34_models.js), nur auf „Hoch“ und „Ultra“.
// Die Gebäude werden weiter mit box/house/roof/window … beschrieben. Ist b.det gesetzt, zeichnet jeder Baustein zweierlei:
//   far  = die schlichte Form (wie auf „Niedrig“/„Mittel“), sichtbar nur aus der Ferne
//   mid/fine = ausgearbeitete Zimmermannsarbeit: Blockwände mit Vorstößen, Laibungen, Einzelschindeln, Bruchstein, gefaste Kanten
// Alle Stufen liegen hintereinander im selben Netz; umgeschaltet wird nur der Zeichenbereich – ohne zusätzliche Zeichenaufrufe.
// Wände, Giebel und Öffnungen werden gesammelt und erst in finish() gebaut, damit Fenster und Türen echte Löcher bekommen.
// ---------------------------------------------------------------------------
const Bau = (() => {
  const MB = Models.MB, P = MB.prototype, C = Models.C, S = 0.39, PI = Math.PI, L = {};
  for (const k of ['box', 'cyl', 'ball', 'add', 'beam', 'roof', 'gable', 'house', 'stones', 'window', 'door', 'chimney', 'balcony', 'woodpile', 'barrel', 'milkcan']) L[k] = P[k];
  const HAY = new Set([0xd2b45c, 0xcdb056, 0xd6ba62, 0xc9ab52, 0xb89c4a, 0xd2bb72, 0xbfa45a, 0xd9b45a, 0xa8935a]), WATER = new Set([0x4d7f94, 0x5d7f95, 0x6fa3b8]), FUGE = new Set([0x1d1610, 0x241a12, 0x120d09]);
  const CHEESE = new Set([0xf0dc8a, 0xe0c060, 0xf0c95a]), BELL = 0xc9a23a;
  let Q = { det: 0, far: 92, near: 40 };
  const on = o => Q.det >= 2 && !o.plain;
  const mat4 = p => new THREE.Matrix4().compose(new THREE.Vector3(p.x || 0, p.y || 0, p.z || 0), p.q || new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ')), new THREE.Vector3(p.sx || 1, p.sy || 1, p.sz || 1));
  const shift = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), turn = (a, x, y, z) => new THREE.Matrix4().makeRotationY(a).setPosition(x || 0, y || 0, z || 0);

  // ------------------------------ Grundformen -------------------------------
  Object.assign(P, {
    start(type, h) { let s = 7; for (const ch of String(type)) s = (s * 31 + ch.charCodeAt(0)) | 0; this.rnd = mulberry32(Math.abs(s)); this.walls = []; this.gables = []; this.opens = []; this.gnd = h; this.rund = false; },
    push(M, fn) { this.stack.push(this.top.clone().multiply(M)); fn(); this.stack.pop(); return this; },
    // Teile einer Stufe zeichnen; innerhalb von fn arbeiten alle Bausteine schlicht
    step(t, fn) { if (t === 'far' && this.nah) return []; const a = this.tier, d = this.det, i = this.recs.length; this.tier = t; this.det = false; fn(); this.tier = a; this.det = d; return this.recs.slice(i); },
    // Beiwerk, das es nur in der Nähe gibt (Werkzeug, Laternen, Wäsche)
    nur(fn) { if (!this.det) return this; const t = this.tier; this.tier = 'mid'; this.nah = true; fn(); this.nah = false; this.tier = t; return this; },
    // schlichte Form für die Ferne, ausgearbeitete für die Nähe; settle() zieht beide gemeinsam bis zum Boden
    pair(far, near) {
      const R = this.step('far', far), n0 = {}; for (const k in this.parts) n0[k] = this.parts[k].mid ? this.parts[k].mid.pos.length / 3 : 0;
      this.step('mid', near);
      if (R[0]) { R[0].alt = []; for (const k in this.parts) { const m = this.parts[k].mid, a = n0[k] || 0; if (m && m.pos.length / 3 > a) R[0].alt.push({ p: m, i0: a, n: m.pos.length / 3 - a }); } }
      return this;
    },
    // Dreieck oder Viereck. o.cen: Punkt innerhalb des Körpers (richtet die Fläche nach außen), o.f: Helligkeit (Zahl oder je Ecke),
    // o.g: Faserrichtung (0/1/2) mit Versatz o.u/o.v, o.uv: eigene Koordinaten, o.nn: eigene Normalen je Ecke
    face(mat, pts, c, o = {}) {
      const B = this.buf(mat), e = this.top.elements, n = pts.length, col = typeof c === 'number' ? C(c) : c;
      let [a, b, d] = pts, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      if (n === 4) { const q = pts[3]; ux = d[0] - a[0]; uy = d[1] - a[1]; uz = d[2] - a[2]; vx = q[0] - b[0]; vy = q[1] - b[1]; vz = q[2] - b[2]; }
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return this; nx /= l; ny /= l; nz /= l;
      let flip = false; if (o.cen && nx * (a[0] - o.cen[0]) + ny * (a[1] - o.cen[1]) + nz * (a[2] - o.cen[2]) < 0) { flip = true; nx = -nx; ny = -ny; nz = -nz; }
      if (this.flach && ny > 0.35 && ny < 0.94) { ny = 0.36; const q = Math.hypot(nx, nz) || 1, k = 0.933 / q; nx *= k; nz *= k; }   // Fasen an Wänden: kein Schneestreifen auf jeder Kante
      const N = (x, y, z) => { const X = e[0] * x + e[4] * y + e[8] * z, Y = e[1] * x + e[5] * y + e[9] * z, Z = e[2] * x + e[6] * y + e[10] * z, q = 1 / Math.hypot(X, Y, Z); return [X * q, Y * q, Z * q]; };
      const wn = N(nx, ny, nz), idx = n === 3 ? (flip ? [0, 2, 1] : [0, 1, 2]) : flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3], gr = this.grime && mat !== 'fire' && mat !== 'window';
      for (const i of idx) {
        const p = pts[i], x = e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12], y = e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13], z = e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14];
        B.pos.push(x, y, z); const m = o.nn ? N(...o.nn[i]) : wn; B.nor.push(m[0], m[1], m[2]);
        if (o.uv) B.uv.push(o.uv[i][0], o.uv[i][1]);
        else if (o.g !== undefined) B.uv.push(p[o.g] * S + (o.u || 0), (p[0] + p[1] + p[2] - p[o.g]) * S + (o.v || 0));
        else if (Math.abs(wn[1]) > 0.75) B.uv.push(x * S, z * S); else if (Math.abs(wn[0]) > Math.abs(wn[2])) B.uv.push(z * S, y * S); else B.uv.push(x * S, y * S);
        const k = (gr ? 0.74 + 0.30 * clamp((y + 0.3) / 3.2, 0, 1) : 1) * (o.f === undefined ? 1 : typeof o.f === 'number' ? o.f : o.f[i]);
        B.col.push(col.r * k, col.g * k, col.b * k);
      }
      return this;
    },
    // Balken/Brett um den Ursprung: Längskanten gefast, Faser längs
    bar(mat, w, h, d, c, o = {}) {
      const H = [w / 2, h / 2, d / 2], a = o.a !== undefined ? o.a : H[0] >= H[1] && H[0] >= H[2] ? 0 : H[1] >= H[2] ? 1 : 2, b = (a + 1) % 3, e = (a + 2) % 3, r = this.rnd;
      const k = Math.min(o.ch || 0.022, Math.min(H[b], H[e]) * 0.42), f = (o.f || 1) * (0.93 + r() * 0.14), A = H[a], u = r() * 3, v = r() * 3, cen = [0, 0, 0];
      const R = [[H[b] - k, H[e]], [k - H[b], H[e]], [-H[b], H[e] - k], [-H[b], k - H[e]], [k - H[b], -H[e]], [H[b] - k, -H[e]], [H[b], k - H[e]], [H[b], H[e] - k]];
      const pt = (q, s) => { const p = [0, 0, 0]; p[a] = s; p[b] = q[0]; p[e] = q[1]; return p; };
      for (let i = 0; i < 8; i++) { if (o.skip && o.skip.includes(i)) continue; const q = R[i], n = R[(i + 1) % 8]; this.face(mat, [pt(q, -A), pt(n, -A), pt(n, A), pt(q, A)], c, { cen, g: a, u, v, f: i % 2 ? f * 1.06 : f }); }
      if (o.ends !== false) for (const s of [-A, A]) for (const [i, j, m, n] of [[0, 1, 2, 3], [3, 4, 7, 0], [4, 5, 6, 7]]) this.face(mat, [pt(R[i], s), pt(R[j], s), pt(R[m], s), pt(R[n], s)], c, { cen, f: f * (o.ef || 1.12), u, v, g: b });
      return this;
    },
    // Leiste: Quader ohne Fase und ohne Rückseite (−z) – für alles Kleine an Fenstern, Läden und Türen
    slat(mat, x, y, z, w, h, d, c, f = 1) {
      const a = w / 2, b = h / 2, e = d / 2, g = w > h ? 0 : 1, r = this.rnd, o = { cen: [x, y, z], g, u: r() * 3, v: r() * 3 }, F = f * (0.94 + r() * 0.12), Q = (n, k) => this.face(mat, n.map(v => [x + v[0] * a, y + v[1] * b, z + v[2] * e]), c, Object.assign({ f: F * k }, o));
      Q([[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], 1); if (d > 0.012) { Q([[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], 1.1); Q([[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1]], 0.7); Q([[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]], 0.85); Q([[1, -1, 1], [1, 1, 1], [1, 1, -1], [1, -1, -1]], 0.85); }
      return this;
    },
    // Balken zwischen zwei Punkten (Querschnitt t × t2)
    span(mat, p, q, t, t2, c, o) {
      const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), d = b.clone().sub(a), len = d.length(); if (len < 1e-4) return this;
      return this.push(mat4({ q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2 }), () => this.bar(mat, t, len, t2 || t, c, Object.assign({ a: 1 }, o)));
    },
    // Quader mit gebrochenen Kanten rundum (Steine, Kisten); jit = unregelmäßige Ecken
    cbox(mat, w, h, d, c, o = {}) {
      const H = [w / 2, h / 2, d / 2], r = this.rnd, k = Math.min(o.ch || 0.03, Math.min(...H) * 0.45), J = o.jit || 0, cen = [0, 0, 0], f = (o.f || 1) * (0.9 + r() * 0.2), jt = [];
      for (let i = 0; i < 8; i++) jt.push([(r() - 0.5) * J, (r() - 0.5) * J, (r() - 0.5) * J]);
      const pt = (s, ax) => { const j = jt[(s[0] > 0 ? 1 : 0) + (s[1] > 0 ? 2 : 0) + (s[2] > 0 ? 4 : 0)]; return [0, 1, 2].map(i => s[i] * (H[i] - (i === ax ? 0 : k)) + j[i]); };
      for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, e = (a + 2) % 3, sg = (x, y, z) => { const s = [0, 0, 0]; s[a] = x; s[b] = y; s[e] = z; return s; };
        for (const s of [-1, 1]) { if (o.top === false && a === 1 && s < 0) continue; this.face(mat, [pt(sg(s, -1, -1), a), pt(sg(s, 1, -1), a), pt(sg(s, 1, 1), a), pt(sg(s, -1, 1), a)], c, { cen, f }); }
        for (const y of [-1, 1]) for (const z of [-1, 1]) this.face(mat, [pt(sg(-1, y, z), b), pt(sg(1, y, z), b), pt(sg(1, y, z), e), pt(sg(-1, y, z), e)], c, { cen, f: f * 1.05 });
      }
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const s = [x, y, z]; this.face(mat, [pt(s, 0), pt(s, 1), pt(s, 2)], c, { cen, f }); }
      return this;
    },
    // gewachsener Stein: verbeulter Brocken mit kantigen Flächen
    rock(r, x, y, z, o = {}) {
      const g = new THREE.IcosahedronGeometry(1, o.detail === undefined ? 1 : o.detail), p = g.attributes.position, sd = this.rnd() * 90;
      for (let i = 0; i < p.count; i++) { const q = Math.sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7 + sd) * 43758.5, f = 0.84 + 0.3 * (q - Math.floor(q)); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); }
      g.computeVertexNormals();
      return L.add.call(this, o.mat || 'rock', g, { x, y, z, sx: r * (o.sx || 1), sy: r * (o.sy || 0.7), sz: r * (o.sz || 1), ry: o.ry === undefined ? this.rnd() * 6 : o.ry, c: o.c });
    },
    // Grasbüschel: gebogene Halme aus zwei Dreiecken
    tuft(x, y, z, s, n, key = 'leaf') {
      const r = this.rnd, G = [0x5d7a35, 0x6f8a3e, 0x4c682c, 0x8a9350];
      for (let i = 0; i < n; i++) {
        const a = r() * TAU, l = s * (0.6 + r() * 0.7), w = 0.014 + r() * 0.012, bx = x + Math.cos(a) * s * 0.25 * r(), bz = z + Math.sin(a) * s * 0.25 * r(), dx = Math.cos(a), dz = Math.sin(a), px = -dz * w, pz = dx * w, c = G[Math.floor(r() * 4)];
        const m = [bx + dx * l * 0.22, y + l * 0.62, bz + dz * l * 0.22], t = [bx + dx * l * 0.62, y + l * (0.85 + r() * 0.15), bz + dz * l * 0.62], U = [dx * 0.3, 1, dz * 0.3], nn = [U, U, U, U];
        this.face(key, [[bx - px, y, bz - pz], [bx + px, y, bz + pz], [m[0] + px * 0.8, m[1], m[2] + pz * 0.8], [m[0] - px * 0.8, m[1], m[2] - pz * 0.8]], c, { nn, f: [0.6, 0.6, 1, 1] });
        this.face(key, [[m[0] - px * 0.8, m[1], m[2] - pz * 0.8], [m[0] + px * 0.8, m[1], m[2] + pz * 0.8], t], c, { nn, f: [1, 1, 1.2] });
      }
    },
    // abstehende Halme auf Heu und Stroh
    straws(n, at) {
      const r = this.rnd, K = [0xc6b58c, 0x9b8860, 0xb39f76, 0x7f7050];
      for (let i = 0; i < n; i++) {
        const [p, q] = at(), l = 0.10 + r() * 0.2, d = [q[0] * 0.5 + (r() - 0.5) * 1.6, q[1] * 0.5 + (r() - 0.6) * 1.1, q[2] * 0.5 + (r() - 0.5) * 1.6], m = l / (Math.hypot(...d) || 1), w = 0.008 + r() * 0.006;
        const s = Math.abs(d[1]) * m > l * 0.8 ? [w, 0, 0] : [-d[2] * m / l * w, w * 0.6, d[0] * m / l * w];
        this.face('leaf', [[p[0] - s[0], p[1] - s[1], p[2] - s[2]], [p[0] + s[0], p[1] + s[1], p[2] + s[2]], [p[0] + d[0] * m, p[1] + d[1] * m, p[2] + d[2] * m]], K[Math.floor(r() * 4)], { nn: [q, q, q], f: [0.75, 0.75, 1.1] });
      }
    },
  });
  P.rnd = mulberry32(11);
  const jig = (r, k) => 1 + (r() - 0.5) * k;
  const lathe = (pts, seg = 14) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);

  // ------------------------------- Schindeln --------------------------------
  // pt(s, t, q): s = Weg vom First hangabwärts, t = Höhe über der Schalung, q = quer. Jede Schindel: Deckfläche und Stirnkante.
  const shade = new THREE.Color(), GREY = new THREE.Color(0x8d8a84), WARM = new THREE.Color(0x6e5238);
  function shingles(b, pt, SL, q0, q1, c, k = 1, over = 0.1) {
    const r = b.rnd, E = Math.min(0.36 * k, Math.max(0.13, SL / 3)), n = Math.max(2, Math.ceil((SL + over) / E)), base = C(c), mat = 'timber';
    for (let i = 0; i < n; i++) {
      const s1 = SL + over - i * E; if (s1 < 0.04) break;
      for (let q = q0 - r() * 0.1; q < q1;) {
        const w = Math.min((0.19 + r() * 0.2) * k, q1 - q + 0.02), a = Math.max(q0, q), e = Math.min(q1, q + w - 0.006); q += w; if (e - a < 0.02) continue;
        const sB = s1 + (r() - 0.5) * (i ? 0.055 : 0.13) * k, sH = Math.max(0, s1 - E * 1.18), tB = 0.052 + r() * 0.022, tl = (r() - 0.5) * 0.012, tH = 0.012, f = 0.86 + r() * 0.42, u = r() * 5, v = r() * 5, bow = (r() - 0.5) * 0.02;
        const m = r(); shade.copy(base); if (m > 0.55) shade.lerp(GREY, (m - 0.55) * 0.75); else if (m < 0.18) shade.lerp(WARM, 0.35);
        b.face(mat, [pt(sH, tH, a), pt(sB, tB + tl, a), pt(sB + bow, tB - tl, e), pt(sH, tH, e)], shade, { cen: pt((sH + sB) / 2, -1, (a + e) / 2), uv: [[sH * S + u, a * S + v], [sB * S + u, a * S + v], [sB * S + u, e * S + v], [sH * S + u, e * S + v]], f: [f * 0.6, f * 1.05, f * 1.05, f * 0.6] });
        b.face(mat, [pt(sB, tB + tl, a), pt(sB - 0.004, tB - 0.048, a), pt(sB + bow - 0.004, tB - 0.048, e), pt(sB + bow, tB - tl, e)], shade, { cen: pt(sH, 0, (a + e) / 2), f: f * 0.55 });
      }
    }
  }
  // ausgesägtes Windbrett entlang der Dachschräge
  function barge(b, pt, q, dir, SL, c, plain, s0 = 0) {
    const N = Math.max(4, Math.round((SL - s0) / (plain ? 0.6 : 0.105))), low = s => plain ? -0.09 : -0.075 - 0.05 * Math.abs(Math.sin((s - s0) / 0.21 * PI)), f = 0.95 + b.rnd() * 0.1;
    for (let i = 0; i < N; i++) { const a = lerp(s0, SL + 0.07, i / N), e = lerp(s0, SL + 0.07, (i + 1) / N), T = 0.115;
      for (const d of [1, -1]) { const z = q + dir * (d > 0 ? 0.045 : 0), mid = pt((a + e) / 2, 0, q + dir * 0.022); b.face('timber', [pt(a, T, z), pt(e, T, z), pt(e, low(e), z), pt(a, low(a), z)], c, { cen: mid, uv: [[a * S, T * S], [e * S, T * S], [e * S, low(e) * S], [a * S, low(a) * S]], f: f * (d > 0 ? 1 : 0.7) }); }
      b.face('timber', [pt(a, low(a), q), pt(e, low(e), q), pt(e, low(e), q + dir * 0.045), pt(a, low(a), q + dir * 0.045)], c, { cen: pt((a + e) / 2, T, q + dir * 0.02), f: f * 0.6 });
    }
    b.face('timber', [pt(s0, 0.115, q), pt(SL + 0.07, 0.115, q), pt(SL + 0.07, 0.115, q + dir * 0.045), pt(s0, 0.115, q + dir * 0.045)], c, { cen: pt(SL / 2, 0, q), f: f * 1.1 });
  }
  // Satteldach in der Nähe: Schalung, Schindelreihen, Sparren, Pfetten, Windbretter, Holzrinne, Firstbretter
  function roofNear(b, w, d, h, o) {
    const a = w / 2, SL = Math.hypot(a, h), small = w < 2.4, steep = h / a > 1, c = o.c || 0x6a5f55, r = b.rnd, WOOD = 0x6d543d, z0 = -d / 2 - 0.02, z1 = d / 2 + 0.02, T0 = small ? 0.03 : 0.1;
    for (const g of [1, -1]) {
      const ux = g * a / SL, uy = -h / SL, nx = g * h / SL, ny = a / SL, pt = (s, t, z) => [ux * s + nx * (t + T0), h + uy * s + ny * (t + T0), z];
      b.face('timber', [pt(-(T0 - 0.05) * h / a, -0.05, z0), pt(SL, -0.05, z0), pt(SL, -0.05, z1), pt(-(T0 - 0.05) * h / a, -0.05, z1)], 0x57452f, { cen: pt(SL / 2, 1, 0), uv: [[z0 * S, 0], [z0 * S, SL * S], [z1 * S, SL * S], [z1 * S, 0]] });
      b.face('timber', [pt(-T0 * h / a, 0.005, z0), pt(SL + 0.03, 0.005, z0), pt(SL + 0.03, 0.005, z1), pt(-T0 * h / a, 0.005, z1)], c, { cen: pt(SL / 2, -1, 0), f: 0.4 });
      shingles(b, pt, SL, z0, z1, c, small ? 0.62 : clamp(Math.sqrt(SL * d) / 6.4, 1, 1.22));
      if (!small) {
        const nr = Math.max(2, Math.round(d / 0.92)), in0 = Math.max(0.2, SL - 1.35);
        for (let i = 0; i <= nr; i++) { const z = -d / 2 + 0.12 + i * (d - 0.24) / nr; b.span('timber', pt(in0, -0.12, z), pt(SL + 0.02, -0.12, z), 0.105, 0.14, WOOD); }
        for (const s of steep ? [SL * 0.84] : [SL * 0.46, SL * 0.8]) { const p = pt(s, -0.3, 0); b.push(shift(p[0], p[1], 0), () => b.bar('timber', 0.17, 0.2, d - 0.1, 0x5f4a36, { ef: 1.35 })); }
      }
      for (const e of [-1, 1]) barge(b, pt, e * (d / 2 + 0.03 + (g > 0 ? 0.004 : 0)), e, SL, 0x7f6548, small || steep, !small && !steep ? -0.2 : 0);
      if (w > 4.6 && d > 2.8 && !steep) {   // Rinne aus einem halben Stamm, auf Haken
        const y = h + uy * (SL + 0.13) + 0.0, x = ux * (SL + 0.13) + g * 0.02, R = 0.085, zA = -d / 2 + 0.05, zB = d / 2 + 0.34, U = i => [Math.cos(PI + i * PI / 4), Math.sin(PI + i * PI / 4)];
        for (let i = 0; i < 4; i++) { const p = U(i), q = U(i + 1); for (const [k, f] of [[R, 0.9], [R * 0.74, 0.5]]) { const cen = k === R ? [x, y, 0] : [x, y - 9, 0]; b.face('timber', [[x + p[0] * k, y + p[1] * k, zA], [x + q[0] * k, y + q[1] * k, zA], [x + q[0] * k, y + q[1] * k, zB], [x + p[0] * k, y + p[1] * k, zB]], 0x75624c, { cen, g: 2, f }); }
          for (const zz of [zA, zB]) b.face('timber', [[x + p[0] * R, y + p[1] * R, zz], [x + q[0] * R, y + q[1] * R, zz], [x + q[0] * R * 0.74, y + q[1] * R * 0.74, zz], [x + p[0] * R * 0.74, y + p[1] * R * 0.74, zz]], 0xa08660, { cen: [x, y, 0] }); }
        for (const s of [-1, 1]) b.face('timber', [[x + s * R, y, zA], [x + s * R * 0.74, y, zA], [x + s * R * 0.74, y, zB], [x + s * R, y, zB]], 0x94795a, { cen: [x, y - 1, 0], g: 2 });
        const nh = Math.max(2, Math.round(d / 1.7)); for (let i = 0; i <= nh; i++) { const z = -d / 2 + 0.3 + i * (d - 0.6) / nh; b.span('timber', [x - g * 0.22, y + 0.03, z], [x + g * 0.1, y - 0.11, z], 0.045, 0.05, 0x5a4632); }
      }
      // Firstbretter: die Wetterseite steht über
      const e = small ? 0.12 : 0.24, up = g > 0 ? -0.045 : 0; let z = z0 - 0.05; while (z < z1 + 0.04) { const n = Math.min(z1 + 0.06, z + 2.1 + r() * 0.9), f = jig(r, 0.2);
        b.face('timber', [pt(up, 0.105, z), pt(e, 0.075, z), pt(e, 0.075, n - 0.01), pt(up, 0.105, n - 0.01)], 0x6f5e4c, { cen: pt(0.1, -1, 0), g: 2, f, u: r() * 3 }); b.face('timber', [pt(e, 0.075, z), pt(e, 0.035, z), pt(e, 0.035, n), pt(e, 0.075, n)], 0x6f5e4c, { cen: pt(0, 0, z), g: 2, f: f * 0.6 }); z = n; }
      if (g > 0) for (const zz of [z0 - 0.05, z1 + 0.06]) b.face('timber', [pt(up, 0.105, zz), pt(e, 0.075, zz), pt(e, 0.02, zz), pt(0, 0, zz)], 0x8a7050, { cen: [0, h, 0] });
    }
    if (!small) b.push(shift(0, h - 0.24, 0), () => b.bar('timber', 0.18, 0.22, d - 0.02, 0x5f4a36, { ef: 1.35 }));
  }
  P.roof = function (mat, w, d, h, y, o = {}) {
    if (!this.det || mat.includes('#')) return L.roof.call(this, mat, w, d, h, y, o);
    this.step('far', () => L.roof.call(this, mat, w, d, h, y, o));
    this.step('mid', () => this.at(o.x || 0, y, o.z || 0, o.ry || 0, () => roofNear(this, w, d, h, o))); return this;
  };
  // Pultdächer (Quader) und Turmhelme (Kegel) kommen über add('roof', …)
  function shed(b, W, H, D, c) {
    const e = b.top.elements, alongZ = Math.abs(e[9]) >= Math.abs(e[1]), sg = alongZ ? (e[9] > 0 ? -1 : 1) : (e[1] > 0 ? -1 : 1), SL = alongZ ? D : W, q = alongZ ? W : D, top = H * 0.1;
    const pt = alongZ ? (s, t, k) => [k, top + t, sg * (s - SL / 2)] : (s, t, k) => [sg * (s - SL / 2), top + t, k], big = q > 1.4;
    b.push(shift(0, top - 0.03, 0), () => b.bar('timber', W, 0.05, D, 0x5c4933, { a: alongZ ? 0 : 2, ch: 0.004 }));
    shingles(b, pt, SL, -q / 2 - 0.02, q / 2 + 0.02, c, Math.min(1, 0.45 + SL * 0.3), 0.07);
    for (const s of [-1, 1]) barge(b, pt, s * (q / 2 + 0.01), s, SL, 0x7a6045, true);
    if (big) { const n = Math.max(2, Math.round(q / 0.8)); for (let i = 0; i <= n; i++) { const k = -q / 2 + 0.12 + i * (q - 0.24) / n; b.span('timber', pt(0.05, -0.11, k), pt(SL + 0.02, -0.11, k), 0.075, 0.09, 0x654f39); } }
    const p = pt(0.03, 0.05, 0); b.push(shift(...p), () => b.bar('timber', alongZ ? q + 0.08 : 0.14, 0.035, alongZ ? 0.14 : q + 0.08, 0x6f5e4c));
  }
  function helm(b, R, H, seg, c) {
    const A = [0, H / 2, 0], cen = [0, -H / 2, 0];
    for (let k = 0; k < seg; k++) {
      const p = [k, k + 1].map(i => [Math.sin(i / seg * TAU) * R, -H / 2, Math.cos(i / seg * TAU) * R]), M = p[0].map((v, i) => (v + p[1][i]) / 2), W = Math.hypot(p[0][0] - p[1][0], p[0][2] - p[1][2]), SL = Math.hypot(M[0], M[2], H), out = [M[0] * H / SL / Math.hypot(M[0], M[2]), Math.hypot(M[0], M[2]) / SL, M[2] * H / SL / Math.hypot(M[0], M[2])];
      const q = p[1].map((v, i) => (v - p[0][i]) / W), pt = (s, t, u) => { const f = s / SL; return [0, 1, 2].map(i => lerp(A[i], M[i], f) + out[i] * t + q[i] * u); };
      b.face('timber', [A, p[0], p[1]], c, { cen, f: 0.45 }); b.face('timber', [p[0], p[1], [0, -H / 2, 0]], 0x57452f, { cen: A });
      const r = b.rnd, E = Math.min(0.34, SL / 4), base = C(c);
      for (let s1 = SL + 0.07; s1 > 0.1; s1 -= E) {
        const s0 = Math.max(0, s1 - E * 1.15), hw = s => W / 2 * s / SL, n = Math.max(1, Math.round(hw(s1) * 2 / 0.25));
        for (let i = 0; i < n; i++) { const a = -1 + 2 * i / n, e = -1 + 2 * (i + 1) / n - 0.012, f = 0.86 + r() * 0.4, sB = s1 + (r() - 0.5) * 0.05, t = 0.05 + r() * 0.015, u = r() * 5, m = r(); shade.copy(base); if (m > 0.55) shade.lerp(GREY, (m - 0.55) * 0.75);
          b.face('timber', [pt(s0, 0.01, hw(s0) * a), pt(sB, t, hw(sB) * a), pt(sB, t, hw(sB) * e), pt(s0, 0.01, hw(s0) * e)], shade, { cen, f: [f * 0.62, f, f, f * 0.62], uv: [[s0 * S + u, 0], [sB * S + u, 0], [sB * S + u, 0.1], [s0 * S + u, 0.1]] });
          b.face('timber', [pt(sB, t, hw(sB) * a), pt(sB, 0, hw(sB) * a), pt(sB, 0, hw(sB) * e), pt(sB, t, hw(sB) * e)], shade, { cen: pt(0, 0, 0), f: f * 0.55 }); }
      }
      if (seg < 7) b.span('timber', p[0].map((v, i) => v * 1.01 + (i === 1 ? 0.03 : 0)), [0, H / 2 + 0.02, 0], 0.075, 0.075, 0x6f5e4c);   // Gratbrett
    }
  }
  P.add = function (mat, geo, o = {}) {
    if (this.det && mat === 'plain' && HAY.has(o.c) && geo instanceof THREE.ConeGeometry) return this.pair(() => L.add.call(this, mat, geo, o), () => {      // Heumandl
      const { radius: R, height: H } = geo.parameters, g = new THREE.ConeGeometry(R, H, 14, 7), p = g.attributes.position, r = this.rnd;
      for (let i = 0; i < p.count; i++) { const u = 0.5 - p.getY(i) / H, a = Math.atan2(p.getZ(i), p.getX(i)), f = (0.75 + 0.55 * Math.sin(u * PI * 0.8)) * (1 + 0.1 * Math.sin(a * 5 + u * 9) + 0.08 * Math.sin(a * 11 - u * 17)); p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f); } g.computeVertexNormals();
      const t = new THREE.Color(); L.add.call(this, 'hay', g, Object.assign({}, o, { colorAt: (x, y, z) => heufarbe(t, x, y, z) }));
      this.straws(170, () => { const u = Math.sqrt(r()), a = r() * TAU, q = R * u * 1.12; return [[(o.x || 0) + Math.cos(a) * q, (o.y || 0) + H * (0.5 - u), (o.z || 0) + Math.sin(a) * q], [Math.cos(a), -0.4, Math.sin(a)]]; }); });
    if (this.det && mat === 'roof') {
      const g = geo.parameters;
      if (geo instanceof THREE.BoxGeometry && g.width > 0.5 && g.depth > 0.5) return this.pair(() => L.add.call(this, mat, geo, o), () => this.push(mat4(o), () => shed(this, g.width, g.height, g.depth, o.c || 0x64584e)));
      if (geo instanceof THREE.ConeGeometry) return this.pair(() => L.add.call(this, mat, geo, o), () => this.push(mat4(o), () => helm(this, g.radius, g.height, g.radialSegments, o.c || 0x5a514a)));
    }
    return L.add.call(this, mat, geo, o);
  };

  // --------------------------------- Quader ---------------------------------
  function planks(b, w, h, d, c, up, o = {}) {      // Bretterfläche: up = Laufrichtung der Bretter (0/1/2), Dicke ist die kleinste Seite
    const D = [w, h, d], th = D.indexOf(Math.min(...D)), ax = 3 - th - up, n = Math.max(1, Math.round(D[ax] / (o.pw || 0.2))), s = D[ax] / n;
    for (let i = 0; i < n; i++) { const q = [0, 0, 0], e = D.slice(); q[ax] = -D[ax] / 2 + (i + 0.5) * s; q[th] = (b.rnd() - 0.5) * Math.min(0.014, D[th] * 0.2); e[ax] = s - 0.008; e[up] -= b.rnd() * (o.rag || 0); b.push(shift(...q), () => b.bar('timber', e[0], e[1], e[2], c, { a: up, ch: 0.012, f: 0.9 + b.rnd() * 0.2 })); }
  }
  const STEIN = [[1.0, 1.0, 1.0], [1.06, 1.02, 0.94], [0.93, 0.95, 0.98], [0.86, 0.85, 0.83], [1.1, 1.08, 1.03], [0.97, 0.93, 0.86]], cs = new THREE.Color();
  const steinfarbe = (b, c, k = 0.24) => { const t = STEIN[Math.floor(b.rnd() * 6)], f = jig(b.rnd, k); return cs.copy(C(c)).multiplyScalar(f).setRGB(cs.r * t[0], cs.g * t[1], cs.b * t[2]).clone(); };
  function flags(b, w, h, d, c, o) {                // Trittsteine und Platten: aus einzelnen Stücken gelegt
    const cell = w * d > 24 ? 1.25 : 0.8, nx = Math.max(1, Math.round(w / cell)), nz = Math.max(1, Math.round(d / cell));
    for (let j = 0; j < nz; j++) { let x = -w / 2; for (let i = 0; i < nx; i++) { const e = i === nx - 1 ? w / 2 : -w / 2 + (i + 1 + (b.rnd() - 0.5) * 0.5) * w / nx; b.push(shift((x + e) / 2, (b.rnd() - 0.5) * 0.025, -d / 2 + (j + 0.5) * d / nz), () => b.cbox('rock', e - x - 0.012, h, d / nz - 0.012, steinfarbe(b, c), { ch: 0.03, jit: 0.025 })); x = e; } }
  }
  function pier(b, w, h, d, c, y0) {                // Pfeiler und Kamine: Schicht um Schicht gemauert; y0 = Höhe der Unterkante im Modell
    const from = Math.max(-h / 2, -h / 2 + (-1.1 - y0)), n = Math.max(2, Math.round((h / 2 - from) / (b.grob || 0.27))), s = (h / 2 - from) / n;
    if (from > -h / 2 + 0.01) b.push(shift(0, (from - h / 2) / 2, 0), () => b.cbox('rock', w, from + h / 2, d, c));
    for (let i = 0; i < n; i++) { const y = from + (i + 0.5) * s, k = (b.rnd() - 0.5) * 0.03;
      if (w > 0.42 && d > 0.42) { const t = i % 2, a = t ? w : d, q = (b.rnd() * 0.3 + 0.35) * a; for (const [l, m] of [[q, -a / 2 + q / 2], [a - q, a / 2 - (a - q) / 2]]) b.push(shift(t ? m : 0, y, t ? 0 : m), () => b.cbox('rock', t ? l - 0.008 : w + k, s - 0.01, t ? d + k : l - 0.008, steinfarbe(b, c), { ch: 0.022, jit: 0.014 })); }
      else b.push(shift(0, y, 0), () => b.cbox('rock', w + k, s - 0.008, d + k, steinfarbe(b, c), { ch: 0.02, jit: 0.012 })); }
  }
  const STROH = [0x93805a, 0x5f5136, 0xb3a07a].map(C), heufarbe = (t, x, y, z) => { const q = Math.abs(Math.sin(x * 41.3 + y * 67.1 + z * 53.9) * 437.5) % 1; return t.copy(STROH[0]).lerp(STROH[q < 0.5 ? 1 : 2], Math.abs(q - 0.5) * 1.3); };
  function heu(b, w, h, d, c, y0) {                 // loses Heu, rund gesetzt, mit abstehenden Halmen
    const g = new THREE.BoxGeometry(w, h, d, 7, 5, 6), p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2], sd = b.rnd() * 50, flat = Math.min(w, h, d) < 0.06;
    if (!flat) for (let i = 0; i < p.count; i++) {
      const u = [p.getX(i) / H[0], p.getY(i) / H[1], p.getZ(i) / H[2]], l = Math.hypot(...u), k = lerp(1, 1.16 / Math.max(l, 0.01), l > 1.05 ? (d < 0.4 ? 0.22 : 0.62) : 0), q = Math.sin(u[0] * 9 + sd) * Math.sin(u[1] * 8 + sd * 1.7) * Math.sin(u[2] * 10 + sd * 0.6) * 0.11 + 1 + (Math.abs(Math.sin(u[0] * 71 + u[1] * 47 + u[2] * 59) * 91) % 1 - 0.5) * 0.09, lo = u[1] < -0.9 ? 1.05 : 1;
      p.setXYZ(i, u[0] * H[0] * k * q * lo, u[1] * H[1] * (u[1] < 0 ? 1 : k * q), u[2] * H[2] * k * q * lo);
      const m = [n.getX(i) * 0.5 + u[0] * 0.7, n.getY(i) * 0.5 + u[1] * 0.7 + 0.1, n.getZ(i) * 0.5 + u[2] * 0.7], z = 1 / Math.hypot(...m); n.setXYZ(i, m[0] * z, m[1] * z, m[2] * z);
    }
    const t = new THREE.Color();
    L.add.call(b, 'hay', g, { colorAt: (x, y, z) => heufarbe(t, x, y, z) });
    const area = 2 * (w * h + h * d) + w * d, R = b.rnd;
    b.straws(Math.min(230, Math.round(area * 52)), () => { const f = R(), sx = R() < 0.5 ? -1 : 1; let q, m; if (f < 0.34) { q = [(R() - 0.5) * 1.8, R() * 1.9 - 0.95, sx * 0.93]; m = [0, 0.2, sx]; } else if (f < 0.62) { q = [sx * 0.93, R() * 1.9 - 0.95, (R() - 0.5) * 1.8]; m = [sx, 0.2, 0]; } else { q = [(R() - 0.5) * 1.7, 0.93, (R() - 0.5) * 1.7]; m = [0, 1, 0]; } return [[q[0] * H[0], q[1] * H[1], q[2] * H[2]], m]; });
  }
  // Glut: dunkle Scheite, dazwischen glühende Brocken – unregelmäßig, nie eine geschlossene leuchtende Fläche
  function glut(b, x, y, z, w, h, dt) {
    const r = b.rnd, n = Math.max(5, Math.round(w / 0.065));
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1, k = h * (0.16 + r() * 0.12) * (1.15 - 0.5 * u * u); b.rock(k, x + u * w * 0.42, y + k * 0.5, z + (r() - 0.5) * dt, { mat: i % 3 === 1 ? 'plain' : 'fire', c: 0x17110d, sy: 0.75, detail: 0 }); }
    for (const e of [-1, 1]) b.span('timber', [x - e * w * 0.36, y + h * 0.10, z + dt * 0.3 * e], [x + e * w * 0.26, y + h * 0.52, z - dt * 0.3 * e], h * 0.15, h * 0.15, 0x241a14);
    for (let i = 0; i < 4; i++) { const u = (i + 0.5) / 4 * 2 - 1, l = h * (0.34 + r() * 0.34) * (1.1 - 0.5 * u * u); L.add.call(b, 'fire', new THREE.ConeGeometry(l * 0.20, l, 5), { x: x + u * w * 0.3, y: y + h * 0.2 + l / 2, z: z + (r() - 0.5) * dt, rz: (r() - 0.5) * 0.5 }); }
  }
  function laterne(b, w, h) {
    const I = 0x2b2a28, q = w / 2 - 0.012; for (const x of [-q, q]) for (const z of [-q, q]) b.push(shift(x, 0, z), () => b.bar('metal', 0.022, h, 0.022, I));
    b.push(shift(0, -h / 2 + 0.015, 0), () => b.bar('metal', w + 0.04, 0.03, w + 0.04, I)); b.push(shift(0, h / 2 - 0.01, 0), () => b.bar('metal', w + 0.07, 0.03, w + 0.07, I));
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, e = a + PI / 2, R = (w + 0.06) * 0.707; b.face('metal', [[Math.cos(a) * R, h / 2, Math.sin(a) * R], [Math.cos(e) * R, h / 2, Math.sin(e) * R], [Math.cos(e) * 0.03, h / 2 + 0.13, Math.sin(e) * 0.03], [Math.cos(a) * 0.03, h / 2 + 0.13, Math.sin(a) * 0.03]], I, { cen: [0, 0, 0] }); }
    for (let i = 0; i < 4; i++) b.push(turn(i * PI / 2), () => b.push(shift(0, 0, q), () => b.bar('metal', w, 0.012, 0.012, I)));
    b.push(shift(0, h / 2 + 0.16, 0), () => L.add.call(b, 'metal', new THREE.TorusGeometry(0.035, 0.008, 4, 10), { c: I }));
  }
  P.box = function (mat, w, h, d, x, y, z, o = {}) {
    const plain = () => L.box.call(this, mat, w, h, d, x, y, z, o); if (!this.det || mat.includes('#')) return plain();
    const c = o.c === undefined ? 0xffffff : o.c, p = Object.assign({ x, y: y + h / 2, z }, o), rot = o.rx || o.ry || o.rz || o.q, mn = Math.min(w, h, d), mx = Math.max(w, h, d), near = fn => this.pair(plain, () => this.push(mat4(p), fn)), yb = this.top.elements[13] + p.y - h / 2;
    if (mat === 'plain' || mat === 'ground') {
      if (HAY.has(c) && !rot && d < 0.32 && h > 0.35 && w > 0.5) {   // Heu hinter einer Luke oder im offenen Tor: keine Platte, sondern ein Berg in der Öffnung
        const M = this.top.clone().multiply(mat4({ x, y, z })), I = new THREE.Matrix4(), q = this.opens.find(q => { if (!q.luke) return false; const e = I.copy(q.M).invert().multiply(M).elements; return Math.abs(e[12]) < q.w / 2 && Math.abs(e[14]) < 0.2 && e[13] > -0.3 && e[13] < q.h; });
        this.step('far', plain); if (q) { q.heu = clamp((h + 0.12) / q.h, 0.3, 0.8); return this; }
        if (d < 0.16) { this.opens.push({ M, w, h, o: {}, luke: true, heu: 0.86, out: 0, hit: false }); return this; }
      }
      if (HAY.has(c) && mx > 0.25) return this.pair(() => L.box.call(this, mat, w, h, d, x, y, z, Object.assign({}, o, { c: 0xa8955a })), () => this.push(mat4(p), () => heu(this, w, h, d, c, yb)));
      if (WATER.has(c)) return L.box.call(this, 'water', w, h, d, x, y, z, o);
      if (FUGE.has(c) && w > 2 && d > 1 && h < 0.09) { this.rund = true; this.step('far', plain); return this; }
      return plain();
    }
    if (mat === 'fire' && !rot && d <= 0.12 && w > 0.3) {     // Feuerloch: gemauerte Nische mit Sturz, darin Glut auf Scheiten
      if (h < 0.24) return this.pair(plain, () => glut(this, x, y, z, w, h, 0.05));
      this.step('far', plain); this.opens.push({ M: this.top.clone().multiply(mat4({ x, y, z })), w, h: h + 0.06, o: {}, feuer: true, out: 0, hit: false }); return this;
    }
    if (mat === 'metal') return w === d && w > 0.17 && w < 0.3 && h > 0.27 && h < 0.4 ? near(() => laterne(this, w, h)) : plain();
    if (mat === 'plaster' || mat === 'stone' || mat === 'wood') {
      if (!rot && h > (mat === 'wood' ? 0.8 : 0.48) && Math.max(w, d) > 1.4 && mn > 0.45 && Math.min(w, d) > 0.45) { this.step('far', plain); this.walls.push({ F: this.top.clone().multiply(mat4(p)), w, h, d, mat, c, yb }); return this; }
    }
    if (mat === 'stone') {
      if (h > 0.85 && w < 1.7 && d < 1.7) return near(() => pier(this, w, h, d, c, yb));
      if (h <= 0.5 && Math.max(w, d) > 0.95) return near(() => flags(this, w, h, d, c, o));
      return mn > 0.07 ? near(() => this.cbox('rock', w, h, d, steinfarbe(this, c, 0.12), { ch: 0.028, jit: mn * 0.06 })) : plain();
    }
    if (mat === 'wood' && c === 0x2c2018 && !rot && d <= 0.08 && w > 0.7 && h > 0.5 && h < 2) {      // dunkle Luke im Giebel: echte Öffnung statt aufgesetzter Platte
      this.step('far', plain); this.opens.push({ M: this.top.clone().multiply(mat4({ x, y, z })), w: w - 0.06, h, o: {}, luke: true, heu: 0, out: 0, hit: false }); return this;
    }
    if (mat === 'wood' || mat === 'timber') {
      const D = [w, h, d].sort((a, b) => a - b);
      if (D[1] > 0.55 && D[0] < 0.42) return near(() => planks(this, w, h, d, c, h === mn ? ((w >= d) === (Math.min(w, d) < 1.1 || Math.max(w, d) < 2.2) ? 0 : 2) : 1));
      if (D[0] > 0.3 && D[2] < 1.3) return near(() => kiste(this, w, h, d, c));
      return mn > 0.034 ? near(() => this.bar('timber', w, h, d, c)) : plain();
    }
    return plain();
  };
  function kiste(b, w, h, d, c) {                   // Kiste: Bretter, Eckleisten, Deckelleisten
    const f = 0.8; b.bar('timber', w - 0.05, h - 0.04, d - 0.05, c, { f: 0.5, ch: 0.01 }); const n = Math.max(2, Math.round(h / 0.17));
    for (let i = 0; i < n; i++) { const y = -h / 2 + (i + 0.5) * h / n, s = h / n - 0.012; for (const z of [-1, 1]) b.push(shift(0, y, z * (d / 2 - 0.02)), () => b.bar('timber', w - 0.02, s, 0.03, c, { a: 0, ch: 0.008 })); for (const x of [-1, 1]) b.push(shift(x * (w / 2 - 0.02), y, 0), () => b.bar('timber', 0.03, s, d - 0.02, c, { a: 2, ch: 0.008 })); }
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.push(shift(x * (w / 2 - 0.05), 0, z * (d / 2 + 0.005)), () => b.bar('timber', 0.08, h, 0.03, c, { f }));
    b.push(shift(0, h / 2, 0), () => planks(b, w + 0.02, 0.03, d + 0.02, c, 0, { pw: 0.16 }));
  }
  P.beam = function (mat, a, b, t, o = {}) {
    const plain = () => L.beam.call(this, this.det && mat === 'stone' ? 'rock' : mat, a, b, t, o); if (!this.det || mat.includes('#') || t < 0.045 && (o.t2 || t) < 0.06) return plain();
    if (mat !== 'wood' && mat !== 'timber') return plain();
    if ((o.t2 || t) > 1) return plain();
    return this.pair(plain, () => this.span('timber', a, b, t, o.t2, o.c === undefined ? 0xffffff : o.c));
  };
  // Faser längs statt quer (gilt für alle Stufen: runde Hölzer, Stämme, Pfosten)
  P.cyl = function (mat, rt, rb, h, x, y, z, o = {}) {
    const wood = mat === 'wood' || mat === 'timber';
    if (this.det && mat === 'metal' && o.c === BELL && rb > rt * 1.5) { const H = h; return this.pair(() => L.cyl.call(this, mat, rt, rb, h, x, y, z, o), () => L.add.call(this, 'metal', lathe([[rb * 0.86, -H * 0.42], [rb * 1.08, -H / 2], [rb * 0.98, -H * 0.4], [rb * 0.74, -H * 0.12], [rb * 0.62, H * 0.2], [rb * 0.5, H * 0.38], [rb * 0.22, H * 0.48], [0.001, H / 2]], 16), Object.assign({ x, y: y + h / 2, z }, o, { c: 0xb8903c }))); }
    if (this.det && mat === 'plain' && CHEESE.has(o.c) && rt === rb && h < 0.2) return this.pair(() => L.cyl.call(this, mat, rt, rb, h, x, y, z, o), () => L.add.call(this, 'plain', lathe([[0.001, -h / 2], [rt * 0.92, -h / 2], [rt * 1.03, -h * 0.3], [rt * 1.05, 0], [rt * 1.03, h * 0.3], [rt * 0.9, h / 2], [0.001, h / 2]], 18), Object.assign({ x, y: y + h / 2, z }, o, { c: 0xd9bd72 })));
    if (this.det && mat === 'plain' && WATER.has(o.c)) return L.cyl.call(this, 'water', rt, rb, h, x, y, z, o);
    if (!wood) return L.cyl.call(this, mat, rt, rb, h, x, y, z, o);
    const g = new THREE.CylinderGeometry(rt, rb, h, o.seg || 10), u = g.attributes.uv, n = g.attributes.normal, off = Math.abs(x * 1.7 + z * 2.3) % 1;
    for (let i = 0; i < u.count; i++) if (Math.abs(n.getY(i)) < 0.9) u.setXY(i, u.getY(i) * h * S + off, u.getX(i) * Math.max(0.12, rb * 2.4)); else u.setXY(i, u.getX(i) * rb, u.getY(i) * rb);
    const p = Object.assign({ x, y: y + h / 2, z, keepUV: true }, o);
    if (this.det && h < 0.2 && rb > 0.35 && o.rx) return this.pair(() => L.add.call(this, 'timber', g, p), () => this.push(mat4({ x: p.x, y: p.y, z: p.z }), () => bogen(this, rb, h, o.c)));
    if (!this.det || h < 0.1 || rb < 0.14 || rb > 0.6 || h > 6) return L.add.call(this, 'timber', g, p);
    // Rundholz: Schnittflächen mit Jahresringen, Rinde außen
    return this.pair(() => L.add.call(this, 'timber', g, p), () => this.push(mat4(p), () => stamm(this, rt, rb, h, o.c, Math.max(9, o.seg || 9))));
  };
  // Bogenkopf einer Tür: Bretter bis zum Rund, bei Stöcken darüber ein Kranz aus Keilsteinen
  function bogen(b, R, d, c) {
    const n = Math.max(5, Math.round(R * 2 / 0.16)), top = x => Math.sqrt(Math.max(0, R * R - x * x)), z = d / 2 + 0.004;
    for (let i = 0; i < n; i++) { const x0 = -R + i * 2 * R / n, x1 = x0 + 2 * R / n, m = (x0 + x1) / 2, f = 0.88 + b.rnd() * 0.22, g = 0.005; b.face('timber', [[x0 + g, 0, z], [x1 - g, 0, z], [x1 - g, top(x1), z], [m, top(m), z]], c, { g: 1, f }); b.face('timber', [[x0 + g, 0, z], [m, top(m), z], [x0 + g, top(x0), z]], c, { g: 1, f }); }
    b.face('timber', [[-R, 0, z - 0.003], [R, 0, z - 0.003], [R * 0.7, R * 0.7, z - 0.003], [-R * 0.7, R * 0.7, z - 0.003]], 0x120d09);
    if (c === 0x3b2a1c || c === 0x4a3121) { const k = 9; for (let i = 0; i < k; i++) { const a = PI * (i + 0.5) / k, q = i === 4 ? 0.3 : 0.23; b.push(mat4({ x: Math.cos(a) * (R + q / 2 - 0.02), y: Math.sin(a) * (R + q / 2 - 0.02), z: 0.01, rz: a - PI / 2 }), () => b.cbox('rock', PI * (R + 0.1) / k - 0.012, q, d + 0.08 + (i === 4 ? 0.04 : 0), steinfarbe(b, 0xb3ab9b, 0.16), { ch: 0.02, jit: 0.012 })); } }
  }
  function stamm(b, rt, rb, h, c, n) {
    const r = b.rnd, k = Array.from({ length: n }, () => 0.94 + r() * 0.12), f = Array.from({ length: n }, () => 0.78 + r() * 0.4), u = r() * 4, A = i => i / n * TAU, q = (i, R, y) => [Math.cos(A(i)) * R * k[i % n], y, Math.sin(A(i)) * R * k[i % n]];
    for (let i = 0; i < n; i++) {
      const N = [i, i, i + 1, i + 1].map(j => [Math.cos(A(j)), 0, Math.sin(A(j))]);
      b.face('timber', [q(i, rb, -h / 2), q(i, rt, h / 2), q(i + 1, rt, h / 2), q(i + 1, rb, -h / 2)], c, { cen: [0, 0, 0], nn: N, f: f[i], uv: [[u, i * 0.05], [u + h * S, i * 0.05], [u + h * S, i * 0.05 + 0.05], [u, i * 0.05 + 0.05]] });
      for (const s of [-1, 1]) { const R = s < 0 ? rb : rt, y = s * h / 2; for (const [a, e, cc] of [[1, 0.88, 0x5b4632], [0.88, 0.52, 0xb08d5f], [0.52, 0.2, 0xc7a673], [0.2, 0, 0x9a7648]]) { const P4 = [q(i, R * a, y), q(i + 1, R * a, y), q(i + 1, R * e, y), q(i, R * e, y)]; b.face('timber', e ? P4 : P4.slice(0, 3), cc, { cen: [0, 0, 0], f: 0.95 }); } }
    }
  }
  P.ball = function (mat, r, x, y, z, o = {}) {
    const plain = () => L.ball.call(this, mat, r, x, y, z, o); if (!this.det) return plain();
    if (mat === 'fire') return this.pair(plain, () => { const R = this.rnd; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + R(), e = r * (i ? 0.62 : 0), l = r * (1.4 + R() * 1.5), q = r * 0.42; L.add.call(this, 'fire', new THREE.ConeGeometry(q, l, 5), { x: x + Math.cos(a) * e, y: y + l * 0.32, z: z + Math.sin(a) * e, rx: Math.sin(a) * -0.3, rz: Math.cos(a) * 0.3 }); } });
    if (mat === 'plain' && o.c === 0x4a3a22) return this.pair(plain, () => { const R = this.rnd; for (let i = 0; i < 9; i++) { const a = i * 2.4, e = r * 0.62 * Math.sqrt(i / 9), k = r * (0.62 - i * 0.03); this.rock(k, x + Math.cos(a) * e, y + r * 0.18 * (1 - i / 9), z + Math.sin(a) * e, { mat: 'ground', c: [0x4a3a22, 0x57452a, 0x3d301d][i % 3], sy: 0.6 }); } this.straws(110, () => { const a = R() * TAU, q = Math.sqrt(R()); return [[x + Math.cos(a) * q * r, y + (1 - q * q) * r * 0.55 + 0.02, z + Math.sin(a) * q * r], [Math.cos(a) * q, 0.8, Math.sin(a) * q]]; }); });
    if (mat === 'stone') return this.pair(plain, () => this.rock(r * 1.04, x, y, z, { sx: o.sx, sy: o.sy || 0.9, sz: o.sz, ry: o.ry, c: o.c, detail: 1 }));
    if (mat === 'plain' && HAY.has(o.c)) { plain(); const R = this.rnd, sy = o.sy || 1; this.step('mid', () => this.straws(Math.round(70 + r * 90), () => { const a = R() * TAU, u = R(), s = Math.sqrt(1 - u * u); return [[x + Math.cos(a) * s * r * (o.sx || 1), y + u * r * sy, z + Math.sin(a) * s * r * (o.sz || 1)], [Math.cos(a) * s, u + 0.3, Math.sin(a) * s]]; })); return this; }
    return plain();
  };

  // ---------------------------------- Haus ----------------------------------
  P.gable = function (mat, w, h, y, z, o = {}) {
    if (!this.det || o.rx || o.ry || o.rz) return L.gable.call(this, mat, w, h, y, z, o);
    this.step('far', () => L.gable.call(this, mat, w, h, y, z, o));
    this.gables.push({ F: this.top.clone().multiply(turn(z < 0 ? PI : 0, o.x || 0, y, z)), w, h, mat, c: o.c === undefined ? 0xffffff : o.c }); return this;
  };
  P.house = function (o) {
    if (!this.det) return L.house.call(this, o);
    const { w, d, h, y = 0, pitch = 1.5, ov = 0.9, wall = 'wood', wc = 0x7a5536, rc = 0x6a5f55, gmat } = o; let res;
    this.step('far', () => { res = L.house.call(this, o); });
    this.walls.push({ F: this.top.clone().multiply(shift(0, y + h / 2, 0)), w, h, d, mat: wall, c: wc, yb: this.top.elements[13] + y, haus: true });
    for (const s of [1, -1]) this.gables.push({ F: this.top.clone().multiply(turn(s < 0 ? PI : 0, 0, y + h, s * (d / 2 - 0.02))), w: w, h: pitch, mat: gmat || wall, c: o.gc || wc });
    const rw = w + ov * 2, rh = pitch * (rw / w);
    this.step('mid', () => {
      this.at(0, y + h - (rh - pitch), 0, 0, () => roofNear(this, rw, d + ov * 2, rh, { c: rc }));
      // Fußpfetten auf der Wandkrone, vorn auf Kopfbügen
      for (const s of [-1, 1]) {
        this.push(shift(s * (w / 2 - 0.05), y + h - 0.04, 0), () => this.bar('timber', 0.2, 0.22, d + ov * 2 - 0.16, 0x614b37, { ef: 1.35 }));
        if (ov > 0.55) for (const e of [-1, 1]) this.span('timber', [s * (w / 2 - 0.05), y + h - 0.72, e * (d / 2 + 0.05)], [s * (w / 2 - 0.05), y + h - 0.24, e * (d / 2 + ov * 0.62)], 0.11, 0.13, 0x6b533c);
      }
      if (pitch > 1 && ov > 0.55) for (const e of [-1, 1]) this.span('timber', [0, y + h + pitch - 0.95, e * (d / 2 + 0.05)], [0, y + h + pitch - 0.40, e * (d / 2 + ov * 0.60)], 0.11, 0.13, 0x6b533c);
    });
    return res;
  };
  // Öffnungen einer Wandebene: F = Wandrahmen (x längs, y hoch, z nach außen)
  function holes(b, F, x0, x1, y0, y1, bulge) {
    const inv = F.clone().invert(), out = [], M = new THREE.Matrix4();
    for (const q of b.opens) {
      const e = M.multiplyMatrices(inv, q.M).elements; if (e[10] < 0.95 || Math.abs(e[14]) > 0.17) continue;
      const a = e[12] - q.w / 2, c = e[12] + q.w / 2, lo = e[13], hi = lo + q.h; if (c < x0 || a > x1 || hi < y0 + 0.02 || lo > y1) continue;
      const cut = Math.min(hi, y1) - Math.max(lo, y0); if (cut > 0.5 * q.h || (cut > 0.05 && q.hit)) q.hit = true;
      if (lo > y0 - 0.5 || cut > 0) { q.out = Math.max(q.out, -e[14] + bulge); }
      out.push([a, c, lo, hi]);
    }
    return out;
  }
  const free = (a, b, H) => { let R = [[a, b]]; for (const [p, q] of H) R = R.flatMap(([x, y]) => q <= x || p >= y ? [[x, y]] : [[x, p], [q, y]].filter(s => s[1] - s[0] > 0.03)); return R; };
  // Putz- oder Rückfläche mit Löchern und Laibungen; xl/xr = Grenzen je Höhe (Rechteck oder Giebeldreieck)
  function panel(b, mat, y0, y1, xl, xr, H, c, z, D, fy, cuts = []) {
    const ys = [y0, y1, ...cuts]; for (const h of H) for (const y of [h[2], h[3]]) if (y > y0 && y < y1) ys.push(y); ys.sort((p, q) => p - q);
    for (let i = 0; i + 1 < ys.length; i++) { const a = ys[i], e = ys[i + 1], m = (a + e) / 2; if (e - a < 1e-4) continue;
      const hs = H.filter(h => h[2] < m && h[3] > m).sort((p, q) => p[0] - q[0]), L0 = [xl(a), xl(e)], R0 = [xr(a), xr(e)]; let l = L0;
      for (const h of hs.concat([null])) { const r = h ? [h[0], h[0]] : R0; if (r[0] - l[0] > 0.002 || r[1] - l[1] > 0.002) { const P4 = [[l[0], a, z], [r[0], a, z], [r[1], e, z], [l[1], e, z]]; b.face(mat, r[1] - l[1] < 0.002 ? P4.slice(0, 3) : P4, c, { f: [fy(a), fy(a), fy(e), fy(e)] }); } if (h) l = [h[1], h[1]]; } }
    if (D) for (const [p, q, a, e] of H) { const m = [(p + q) / 2, (a + e) / 2, z]; for (const [u, v] of [[[p, a], [p, e]], [[q, a], [q, e]], [[p, a], [q, a]], [[p, e], [q, e]]]) { const f = [u[0], u[1], z - D / 2], cen = [2 * f[0] - m[0], 2 * f[1] - m[1], m[2]]; b.face(mat, [[u[0], u[1], z], [v[0], v[1], z], [v[0], v[1], z - D], [u[0], u[1], z - D]], c, { cen: [f[0] + (f[0] - m[0]) * 3, f[1] + (f[1] - m[1]) * 3, f[2]].map((k, i) => i === 2 ? k : u[i] === v[i] ? k : (u[i] + v[i]) / 2), f: 0.8 }); } }
  }
  const HINTEN = [], INNEN = [3, 4, 5];
  // eine Seite Blockwand: Kanthölzer (oder Rundlinge), an Öffnungen unterbrochen, an den Ecken abwechselnd vorgestoßen
  function logs(b, Ls, H, y0, y1, c, half, ext, xl) {
    const n = Math.max(2, Math.round((y1 - y0) / 0.235)), ch = (y1 - y0) / n, T = 0.17, r = b.rnd, base = C(c), t = new THREE.Color();
    const cuts = []; if (half) { cuts.push([y0, y0 + ch / 2]); for (let k = 0; k < n - 1; k++) cuts.push([y0 + (k + 0.5) * ch, y0 + (k + 1.5) * ch]); cuts.push([y1 - ch / 2, y1]); } else for (let k = 0; k < n; k++) cuts.push([y0 + k * ch, y0 + (k + 1) * ch]);
    cuts.forEach(([a, e], k) => {
      const X = xl ? xl(e) - 0.02 : Ls / 2, x = ext * (0.88 + r() * 0.24); if (X < 0.1) return;
      t.copy(base).multiplyScalar(jig(r, 0.2)); if (r() < 0.35) t.lerp(GREY, 0.14);
      const put = (p, q, lo, hi) => { if (q - p < 0.04 || hi - lo < 0.025) return; b.push(shift((p + q) / 2, (lo + hi) / 2, 0.035 - T / 2 + (r() - 0.5) * 0.012), () => b.bar('timber', q - p, hi - lo - 0.004, T, t, { a: 0, ch: b.rund ? 0.075 : 0.03, ef: 1.25, skip: ext > 0.1 ? HINTEN : INNEN, ends: ext > 0 })); };
      const hs = H.filter(h => h[3] > a + 0.01 && h[2] < e - 0.01);
      for (const [p, q] of free(-X - (xl ? 0 : x), X + (xl ? 0 : x), hs)) put(p, q, a, e);
      for (const h of hs) { if (h[2] > a) put(h[0], h[1], a, h[2]); if (h[3] < e) put(h[0], h[1], h[3], e); }
      if (xl) for (const s of [-1, 1]) if (!hs.some(h => s < 0 ? h[0] < -X : h[1] > X)) { const x0 = s * (X - 0.01), x1 = s * (xl(a) + 0.03); b.face('timber', [[x0, a + 0.004, 0.028], [x1, a + 0.004, 0.028], [x0, e, 0.028]], t, { g: 0, u: k * 0.37, v: k * 0.2, cen: [0, 0, -9] }); }   // Balkenkopf nach der Dachneigung geschnitten
    });
  }
  // Bruchsteinmauer: Schichten wechselnder Höhe, jeder Stein einzeln; Eckquader greifen um die Ecke
  function stones(b, w, rows) {
    const { W, D, c, mos } = w;
    return (Ls, H, side) => {
      const r = b.rnd, o = { f: 0.8 };
      rows.forEach(([a, e], k) => {
        const qa = (k + side) % 2 ? 0.52 : 0.28, X = Ls / 2 - Math.min(qa, Ls * 0.3), hs = H.filter(h => h[3] > a + 0.04 && h[2] < e - 0.04), big = e - a > 0.3 ? 1.25 : 1;
        for (const [p, q] of free(-X, X, hs)) for (let x = p; x < q - 0.01;) {
          let l = (0.26 + r() * 0.42) * big; if (q - x - l < 0.2) l = q - x; const x1 = x + l, j = 0.012, z = 0.012 + r() * 0.03, B = 0.035, J = () => (r() - 0.5) * 0.03, col = steinfarbe(b, c); if (mos && r() < 0.18) col.lerp(C(0x55603a), 0.35);
          const O = [[x + j, a + j], [x1 - j, a + j], [x1 - j, e - j], [x + j, e - j]].map(v => [v[0] + J() * 0.4, v[1] + J() * 0.4, -0.03]), I = [[x + j + B, a + j + B], [x1 - j - B, a + j + B], [x1 - j - B, e - j - B], [x + j + B, e - j - B]].map(v => [v[0] + J(), v[1] + J(), z + J() * 0.3]);
          b.face('rock', I, col); for (let i = 0; i < 4; i++) { const n = (i + 1) % 4; b.face('rock', [O[i], O[n], I[n], I[i]], col, { f: 0.93 }); } x = x1;
        }
      });
    };
  }
  function buildWall(b, w) {
    const { F, h } = w, sides = [[0, w.w, w.d], [PI, w.w, w.d], [PI / 2, w.d, w.w], [-PI / 2, w.d, w.w]], y0 = -h / 2, y1 = h / 2, fd = fd => F.clone().multiply(turn(fd[0])).multiply(shift(0, 0, fd[2] / 2));
    const ground = w.yb < -0.3;
    if (w.mat === 'stone') {
      const lo = Math.max(y0, -((w.yb + h / 2)) + (b.gnd ? -1.25 : -0.4)), rows = []; let y = lo; while (y < y1 - 0.02) { let s = ground ? 0.25 + b.rnd() * 0.13 : 0.2 + b.rnd() * 0.13; if (y1 - y - s < 0.17) s = y1 - y; rows.push([y, y + s]); y += s; }
      const put = stones(b, { c: w.c, mos: ground }, rows);
      sides.forEach((s, i) => { const f = fd(s), H = holes(b, f, -s[1] / 2, s[1] / 2, y0, y1, 0.02); b.push(f, () => { panel(b, 'rock', y0, y1, () => -s[1] / 2, () => s[1] / 2, H, 0x847b6c, -0.022, 0.15, () => 0.72); put(s[1], H, i < 2 ? 0 : 1); }); });
      b.push(F, () => {
        rows.forEach(([a, e], k) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const A = Math.min(k % 2 ? 0.52 : 0.28, w.w * 0.3), B = Math.min(k % 2 ? 0.28 : 0.52, w.d * 0.3); b.push(shift(sx * (w.w / 2 - A / 2 + 0.03), (a + e) / 2, sz * (w.d / 2 - B / 2 + 0.03)), () => b.cbox('rock', A, e - a - 0.012, B, steinfarbe(b, w.c, 0.14), { ch: 0.03, jit: 0.022, f: 1.06 })); } });
        b.face('rock', [[-w.w / 2, y1 - 0.004, -w.d / 2], [w.w / 2, y1 - 0.004, -w.d / 2], [w.w / 2, y1 - 0.004, w.d / 2], [-w.w / 2, y1 - 0.004, w.d / 2]], w.c, { cen: [0, 0, 0], f: 0.86 });
      });
    } else if (w.mat === 'wood') sides.forEach((s, i) => { const f = fd(s), H = holes(b, f, -s[1] / 2, s[1] / 2, y0, y1, 0.035); b.push(f, () => logs(b, s[1], H, y0, y1, w.c, i > 1, w.haus && Math.min(w.w, w.d) > 2.4 ? 0.2 : 0.055)); });
    else {   // Putz: weiche Ecken, nach unten Spritzwasser, um die Öffnungen eine gemalte Faschung
      const E = 0.05, fy = y => { const q = y + w.yb + h / 2; return 0.8 + 0.2 * clamp((q - 0.4) / 0.9, 0, 1); }, cut = [y0 + 0.35, y0 + 0.9].filter(y => y < y1 - 0.1);
      sides.forEach(s => { const f = fd(s), X = s[1] / 2 - E, H = holes(b, f, -s[1] / 2, s[1] / 2, y0, y1, 0); b.push(f, () => {
        panel(b, 'plaster', y0, y1, () => -X, () => X, H, w.c, 0, 0.17, fy, cut); b.face('plaster', [[X, y0, 0], [X + E, y0, -E], [X + E, y1, -E], [X, y1, 0]], w.c, { nn: [[0, 0, 1], [1, 0, 0], [1, 0, 0], [0, 0, 1]], f: [fy(y0), fy(y0), 1, 1] });
        for (const [p, q, a, e] of H) if (e - a < 1.5) { const m = 0.13; for (const [x0, x1, u, v] of [[p - m, p, a - m, e + m], [q, q + m, a - m, e + m], [p, q, e, e + m], [p, q, a - m, a]]) b.face('plaster', [[x0, u, 0.006], [x1, u, 0.006], [x1, v, 0.006], [x0, v, 0.006]], 0xc9ad7c, { f: 0.95 }); } }); });
    }
    if (ground) b.foot = (b.foot || []).concat(w);
  }
  function buildGable(b, g) {
    const { w, h } = g, a = w / 2, xl = y => a * (1 - y / h), H = holes(b, g.F, -a, a, 0, h, g.mat === 'wood' ? 0.07 : 0);
    b.push(g.F, () => {
      if (g.mat === 'stone' || g.mat === 'plaster') return panel(b, g.mat === 'stone' ? 'rock' : 'plaster', 0, h, y => -xl(y), xl, H, g.c, 0.02, 0.15, () => 1);
      if (b.rund || h < 1) return b.push(shift(0, 0, 0.02), () => { logs(b, w, H, 0, h, g.c, false, 0, xl); const k = 1 + 0.07 / h; panel(b, 'timber', 0, h * k, y => -xl(y / k) * k, y => xl(y / k) * k, H, C(g.c).clone().multiplyScalar(0.62), -0.03, 0, () => 1); });
      // senkrechte Deckelschalung, unten spitz ausgesägt über die Wandkrone gezogen
      const n = Math.max(6, Math.round(w / 0.21)), s = w / n, r = b.rnd, t = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const lap = i % 2, x0 = -a + i * s - (lap ? 0.018 : 0.004), x1 = -a + (i + 1) * s + (lap ? 0.018 : 0.004), z = lap ? 0.092 : 0.068, m = (x0 + x1) / 2, top = x => Math.max(0, h * (1 - Math.min(1, Math.abs(x) / a))), v = r() * 4, u = r() * 4; t.copy(C(g.c)).multiplyScalar(jig(r, 0.22)); if (r() < 0.3) t.lerp(GREY, 0.16);
        const hs = H.filter(q => q[0] < x1 - 0.02 && q[1] > x0 + 0.02), segs = free(-0.1, 9, hs.map(q => [q[2], q[3]]));
        const P1 = [x0, x1]; for (const [lo, hi] of segs) {
          const T = P1.map(x => Math.min(hi, top(x))); if (Math.max(...T) - lo < 0.02) continue; const o = { g: 1, u, v };
          b.face('timber', [[x0, lo, z], [x1, lo, z], [x1, Math.max(lo, T[1]), z], [x0, Math.max(lo, T[0]), z]], t, o);
          if (lo < 0) b.face('timber', [[x0, lo, z], [m, lo - 0.085, z], [x1, lo, z]], t, o);
          if (lap) for (const [x, k, q] of [[x0, -1, T[0]], [x1, 1, T[1]]]) if (q > lo) b.face('timber', [[x, lo, z], [x, q, z], [x, q, z - 0.03], [x, lo, z - 0.03]], t, { cen: [m, 0, z], f: 0.7 });
        }
      }
      b.push(shift(0, 0, -0.03), () => b.face('timber', [[-a - 0.07 * a / h, 0, 0], [a + 0.07 * a / h, 0, 0], [0, h + 0.07, 0]], 0x2a2018));
    });
  }

  // ----------------------------- Fenster und Türen ----------------------------
  P.window = function (x, y, z, ry, o = {}) {
    if (!this.det) return L.window.call(this, x, y, z, ry, o);
    this.step('far', () => L.window.call(this, x, y, z, ry, Object.assign({}, o, { flowers: 0 })));
    this.opens.push({ M: this.top.clone().multiply(turn(ry, x, y, z)), w: o.w || 0.8, h: o.h || 0.9, o, out: 0, hit: false });
    if (o.flowers) this.at(x, y, z, ry, () => { const w = o.w || 0.8; this.box('timber', w + 0.3, 0.2, 0.26, 0, -0.36, 0.24, { c: 0x68513b }); L.box.call(this, 'plain', w + 0.22, 0.02, 0.18, 0, -0.17, 0.24, { c: 0x302a1c }); this.blossoms(0, -0.12, 0.26, w + 0.2, o.flowers, Math.floor((x + 9) * 31 + z * 7 + y * 3)); });
  };
  P.door = function (x, y, z, ry, o = {}) {
    if (!this.det) return L.door.call(this, x, y, z, ry, o);
    this.step('far', () => L.door.call(this, x, y, z, ry, o));
    this.opens.push({ M: this.top.clone().multiply(turn(ry, x, y, z)), w: o.w || 1, h: o.h || 1.9, o, out: 0, hit: false, tuer: true });
  };
  // Langband mit Rautenspitze und Nägeln
  const strap = (b, x, y, z, l, s) => { b.slat('metal', x + s * l / 2, y, z, l, 0.05, 0.014, 0x35332f); b.push(mat4({ x: x + s * (l + 0.02), y, z, rz: PI / 4 }), () => b.slat('metal', 0, 0, 0, 0.075, 0.075, 0.012, 0x35332f)); for (const f of [0.15, 0.5, 0.85]) b.slat('metal', x + s * l * f, y, z + 0.01, 0.022, 0.022, 0.011, 0x57534a); };
  function heart(b, x, y, z, s, c) { const q = [[0, -1], [0.55, -0.35], [0.95, 0.25], [0.85, 0.7], [0.45, 0.85], [0, 0.45]]; for (const m of [-1, 1]) for (let i = 1; i + 1 < q.length; i++) { const T = [q[0], q[i], q[i + 1]].map(p => [x + m * p[0] * s, y + p[1] * s, z]); b.face('plain', T, c, { cen: [x, y, z - 1] }); } }
  const VORHANG = new THREE.Color(20, 10.5, 8);      // mal Glasfarbe = heller Stoff; ab Rot > 2 weiß der Glas-Shader, dass es Vorhang ist (siehe scheiben)
  function buildOpen(b, q) {
    const { w, h, o } = q, D = q.hit ? 0.085 : -0.03, Z = q.hit ? q.out : 0.02, FR = o.frame || 0xe4dcc7, dunkel = (C(FR).r + C(FR).g) < 0.5, HOLZ = 0x5b4632, piece = (m, x, y, z, a, e, d, c, k) => b.push(shift(x, y, z), () => b.bar(m, a, e, d, c, k));
    if (q.feuer) return b.push(q.M, () => {
      const zb = q.hit ? -0.24 : 0.02, zf = q.hit ? q.out : 0.16, cen = [0, h / 2, 9], R = b.rnd, S = 0x7d776d, T = Math.max(0.12, zf - (q.hit ? -0.03 : 0)), zm = zf + 0.015 - T / 2;
      b.face('plain', [[-w / 2 - 0.06, -0.03, zb], [w / 2 + 0.06, -0.03, zb], [w / 2 + 0.06, h + 0.06, zb], [-w / 2 - 0.06, h + 0.06, zb]], 0x0d0a08);
      for (const e of [-1, 1]) b.face('plain', [[e * w / 2, 0, zb], [e * w / 2, 0, zf], [e * w / 2, h, zf], [e * w / 2, h, zb]], 0x1a1410, { cen: [e * 9, 0, 0] });
      b.face('plain', [[-w / 2, 0.012, zb], [w / 2, 0.012, zb], [w / 2, 0.012, zf], [-w / 2, 0.012, zf]], 0x211a15, { cen: [0, -9, 0] });
      for (const e of [-1, 1]) for (let i = 0; i < 2; i++) b.push(shift(e * (w / 2 + 0.055), h * (i + 0.5) / 2, zm), () => b.cbox('rock', 0.13 + R() * 0.03, h / 2 - 0.008, T, steinfarbe(b, S), { ch: 0.02, jit: 0.012 }));
      b.push(shift(0, h + 0.07, zm + 0.01), () => b.cbox('rock', w + 0.34, 0.15, T + 0.03, steinfarbe(b, S, 0.1), { ch: 0.028, jit: 0.018 })); b.push(shift(0, -0.03, zf + 0.03), () => b.cbox('rock', w + 0.26, 0.06, 0.2, steinfarbe(b, S, 0.1), { ch: 0.02, jit: 0.01 }));
      glut(b, 0, 0.015, q.hit ? -0.08 : 0.08, w * 0.94, h * 0.72, q.hit ? 0.12 : 0.05);
    });
    if (q.luke) return b.push(q.M, () => {
      // Heuluke: dunkler Boden dahinter, das Heu liegt als Haufen zurückgesetzt in der Öffnung und fällt nach vorn ab
      const J = 0.11, T = 0.5, zb = q.hit ? -T : 0, dk = 0x120d09, rn = b.rnd, sd = rn() * 40, W = w / 2;
      const F = (p, cen) => b.face('plain', p, dk, { cen }); F([[-W, 0, zb], [W, 0, zb], [W, h, zb], [-W, h, zb]], [0, 0, zb - 1]);
      if (q.hit) { for (const e of [-1, 1]) F([[e * W, 0, zb], [e * W, 0, Z - 0.02], [e * W, h, Z - 0.02], [e * W, h, zb]], [e * 9, 0, 0]); F([[-W, h, zb], [W, h, zb], [W, h, Z - 0.02], [-W, h, Z - 0.02]], [0, 9, 0]); }
      for (const e of [-1, 1]) piece('timber', e * (W + J / 2 - 0.02), h / 2, Z - 0.02, J, h + 0.02, 0.15, HOLZ); piece('timber', 0, h + J / 2, Z - 0.015, w + J * 2 + 0.1, J, 0.17, HOLZ); piece('timber', 0, -0.045, Z + 0.01, w + J * 2 + 0.06, 0.09, 0.2, HOLZ);
      if (!q.heu) return; const nx = Math.max(6, Math.round(w / 0.13)), ny = 7, D = q.hit ? T - 0.06 : 0.1, z0 = q.hit ? -0.03 : 0.08, top = u => h * q.heu * (0.86 + 0.16 * Math.sin(u * 3.1 + sd) + 0.07 * Math.sin(u * 9 + sd * 2) - 0.12 * u * u);
      const pt = (i, j) => { const u = i / nx * 2 - 1, v = j / ny, k = Math.sin(i * 2.3 + j * 1.7 + sd) * 0.5 + Math.sin(i * 5.1 - j * 3.3 + sd) * 0.5; return [u * W, Math.min(h - 0.02, top(u) * Math.sin(v * 1.571) + k * 0.018 * (j ? 1 : 0)), z0 - D * (1 - Math.cos(v * 1.571)) + k * 0.03 + (rn() - 0.5) * 0.012]; }, G = [], t = new THREE.Color();
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) G.push(pt(i, j)); const g = new THREE.BufferGeometry(), ix = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(G.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(G.length * 2), 2)); g.setIndex(ix); g.computeVertexNormals(); L.add.call(b, 'hay', g, { colorAt: (x, y, z) => heufarbe(t, x, y, z) });
      b.straws(Math.round(w * h * 95), () => { const p = G[Math.floor(rn() * G.length)]; return [[clamp(p[0] + (rn() - 0.5) * 0.1, -W + 0.04, W - 0.04), p[1], p[2] + 0.01], [0, 0.5, 0.8]]; });
      b.straws(Math.round(w * 26), () => [[(rn() * 2 - 1) * W * 0.94, 0.01, Z + 0.02 + rn() * 0.05], [0, -0.5, 0.7]]);
    });
    b.push(q.M, () => {
      if (q.tuer) {
        const c = o.c || 0x5c3d24, gr = w > 1.7, n = Math.max(3, Math.round(w / 0.17)), s = w / n, lz = -D + 0.03, J = gr ? 0.17 : 0.13;
        for (const e of [-1, 1]) piece('timber', e * (w / 2 + J / 2 - 0.02), h / 2, Z - 0.02, J, h + 0.02, 0.11 + D * 0.5, HOLZ);
        piece('timber', 0, h + J / 2, Z - 0.01, w + J * 2 + 0.12, J + 0.03, 0.14 + D * 0.5, HOLZ); piece('timber', 0, h + J + 0.045, Z + 0.03, w + J * 2 + 0.24, 0.045, 0.2, 0x6d553f);
        b.face('plain', [[-w / 2, 0, lz - 0.03], [w / 2, 0, lz - 0.03], [w / 2, h, lz - 0.03], [-w / 2, h, lz - 0.03]], 0x17110c);
        const mitte = gr ? 0.012 : 0;
        for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * s; b.slat('timber', x, h / 2 + 0.01, lz + (i % 2) * 0.006, s - 0.01 - (gr && Math.abs(x) < s ? mitte : 0), h - 0.03, 0.04, c, 0.88 + b.rnd() * 0.22); }
        const z = lz + 0.035, B = (x0, x1) => { for (const y of [0.24, h - 0.28]) piece('timber', (x0 + x1) / 2, y, z, x1 - x0, 0.13, 0.035, c, { f: 0.72 }); if (o.cross) b.span('timber', [x0 + 0.06, 0.32, z], [x1 - 0.06, h - 0.36, z], 0.11, 0.03, c, { f: 0.72 }); };
        if (gr) { B(-w / 2 + 0.03, -0.02); B(0.02, w / 2 - 0.03); for (const e of [-1, 1]) for (const y of [0.24, h - 0.28]) strap(b, e * (w / 2 - 0.01), y, z + 0.024, w * 0.34, -e); piece('timber', 0, h * 0.52, z + 0.03, w * 0.55, 0.09, 0.05, HOLZ); }
        else { B(-w / 2 + 0.04, w / 2 - 0.04); for (const y of [0.24, h - 0.28]) strap(b, -w / 2 + 0.01, y, z + 0.024, w * 0.6, 1); if (!o.cross && w > 0.85) heart(b, 0, h * 0.72, lz + 0.03, 0.075, 0x17110c); }
        const hx = gr ? 0.12 : w * 0.36; piece('metal', hx, h * 0.5, z, 0.06, 0.2, 0.012, 0x3b3933); L.add.call(b, 'metal', new THREE.TorusGeometry(0.045, 0.01, 5, 12), { x: hx, y: h * 0.48, z: z + 0.025, rx: 0.15, c: 0x6d6658 });
        b.push(shift(0, 0.0, 0.08), () => b.cbox('rock', w + 0.26, 0.09, 0.42, 0x9a9184, { ch: 0.025, jit: 0.02 }));
        return;
      }
      // Fenster: Glas tief in der Laibung, Stock, Sprossen, Vorhänge, Sims, Läden mit Herz
      const gz = -D + 0.012, K = Math.min(0.055, w * 0.09); b.face('window', [[-w / 2, 0, gz], [w / 2, 0, gz], [w / 2, h, gz], [-w / 2, h, gz]], 0xffffff);
      for (const e of [-1, 1]) b.slat('timber', e * (w / 2 - K / 2), h / 2, gz + 0.025, K, h, 0.05, FR); for (const y of [K / 2, h - K / 2]) b.slat('timber', 0, y, gz + 0.024, w - K, K, 0.048, FR);
      b.slat('timber', 0, h / 2, gz + 0.02, K * 0.8, h - K, 0.034, FR); if (h > 0.55) for (const y of w > 0.65 ? [h * 0.35, h * 0.67] : [h * 0.5]) b.slat('timber', 0, y, gz + 0.02, w - K, 0.022, 0.01, FR);
      if (o.shutter && w > 0.55) for (const e of [-1, 1]) { const u = e * (w / 2 - K); let px = e * 0.03, py = h - K; for (let i = 1; i <= 3; i++) { const t = i / 3, nx = e * lerp(0.03, w / 2 - K, t * t), ny = lerp(h - K, h * 0.12, t); b.face('window', [[u, py, gz + 0.004], [px, py, gz + 0.004], [nx, ny, gz + 0.004], [u, ny, gz + 0.004]], VORHANG, { cen: [0, 0, -9] }); px = nx; py = ny; } }
      const J = 0.085, ST = dunkel ? HOLZ : 0x6b533c, dz = 0.09 + Math.max(0, D) * 0.4;
      for (const e of [-1, 1]) b.slat('timber', e * (w / 2 + J / 2 - 0.012), h / 2, Z - 0.025, J, h + 0.06, dz, ST);
      b.slat('timber', 0, h + J / 2, Z - 0.02, w + J * 2 + 0.06, J + 0.02, dz + 0.02, ST); b.slat('timber', 0, h + J + 0.03, Z + 0.035, w + J * 2 + 0.16, 0.035, 0.15, ST, 1.1);
      piece('timber', 0, -0.035, Z + 0.03, w + J * 2 + 0.1, 0.06, 0.2, ST, { f: 1.12 });
      if (o.shutter) for (const e of [-1, 1]) {
        const sw = w / 2 + 0.03, sx = e * (w / 2 + J + sw / 2 + 0.01), sz = Z + 0.035, m = Math.max(2, Math.round(sw / 0.16)), H = h + 0.04;
        for (let i = 0; i < m; i++) b.slat('timber', sx - sw / 2 + (i + 0.5) * sw / m, h / 2, sz, sw / m - 0.008, H, 0.028, o.shutter);
        for (const y of [h * 0.16, h * 0.84]) b.slat('timber', sx, y, sz + 0.025, sw - 0.02, 0.065, 0.022, o.shutter, 1.15);
        b.push(mat4({ x: sx, y: h * 0.5, z: sz + 0.024, rz: -e * Math.atan2(sw - 0.1, h * 0.6) }), () => b.slat('timber', 0, 0, 0, 0.05, Math.hypot(sw - 0.1, h * 0.6), 0.02, o.shutter, 1.1));
        b.tier = 'fine'; for (const y of [h * 0.16, h * 0.84]) b.slat('metal', sx - e * sw * 0.2, y, sz + 0.04, sw * 0.62, 0.028, 0.01, 0x35332f); if (h > 0.6) heart(b, sx, h * 0.68, sz + 0.0365, 0.042, 0x1a1712); b.tier = 'mid';
      }
    });
  }

  // ----------------------------- Balkon, Kamin, Kleinzeug -----------------------------
  const BAL = [[0, 0.5], [0.12, 0.5], [0.24, 0.26], [0.38, 0.5], [0.52, 0.5], [0.66, 0.22], [0.82, 0.5], [1, 0.5]];
  function gelaender(b, len, h, c) {                // ausgesägte Balkonbretter entlang x, Unterkante y = 0
    const n = Math.max(1, Math.round(len / 0.205)), s = len / n, r = b.rnd, t = new THREE.Color();
    for (let i = 0; i < n; i++) { const x = -len / 2 + (i + 0.5) * s, u = r() * 3, v = r() * 3; t.copy(C(c)).multiplyScalar(jig(r, 0.24)); for (let k = 0; k + 1 < BAL.length; k++) { const [a, p] = BAL[k], [e, q] = BAL[k + 1], W = s * 0.965; for (const z of [0.016, -0.016]) { b.tier = z > 0 ? 'mid' : 'fine'; b.face('timber', [[x - p * W, a * h, z], [x + p * W, a * h, z], [x + q * W, e * h, z], [x - q * W, e * h, z]], t, { cen: [x, a * h, 0], g: 1, u, v, f: z > 0 ? 1 : 0.7 }); } } b.tier = 'mid'; }
  }
  P.balcony = function (w, y, z, o = {}) {
    if (!this.det) return L.balcony.call(this, w, y, z, o);
    const T = 0.95, c = 0x86623f, D = 0x543d29;
    this.pair(() => L.balcony.call(this, w, y, z, { flowers: 0 }), () => {
      const put = (x, yy, zz, a, h, d, cc, k) => this.push(shift(x, yy, zz), () => this.bar('timber', a, h, d, cc, k));
      this.push(shift(0, y + 0.1, z + T / 2), () => planks(this, w, 0.045, T, 0x7a5d41, 0, { pw: 0.19 }));
      const n = Math.max(2, Math.round(w / 1.15)); for (let i = 0; i <= n; i++) put(-w / 2 + 0.1 + i * (w - 0.2) / n, y + 0.005, z + T / 2 + 0.05, 0.12, 0.15, T + 0.16, D, { ef: 1.4 });
      put(0, y + 0.06, z + T - 0.02, w + 0.1, 0.2, 0.08, 0x6a4f36); put(0, y + 0.25, z + T - 0.02, w, 0.07, 0.07, D); put(0, y + 0.97, z + T - 0.01, w + 0.14, 0.07, 0.15, 0x6a4f36);
      const np = Math.max(1, Math.round(w / 2.4)); for (let i = 0; i <= np; i++) { const x = -w / 2 + 0.05 + i * (w - 0.1) / np; put(x, y + 0.55, z + T - 0.03, 0.1, 0.92, 0.1, D); }
      this.push(shift(0, y + 0.27, z + T + 0.012), () => gelaender(this, w - 0.04, 0.67, c));
      for (const s of [-1, 1]) { put(s * (w / 2 - 0.04), y + 0.97, z + T / 2, 0.1, 0.06, T, 0x6a4f36); put(s * (w / 2 - 0.04), y + 0.25, z + T / 2, 0.06, 0.06, T, D); this.push(turn(s * PI / 2, s * (w / 2 - 0.02), y + 0.27, z + T / 2 - 0.05), () => gelaender(this, T - 0.12, 0.67, c)); }
      for (const x of [-w * 0.36, w * 0.36]) this.span('timber', [x, y - 0.55, z + 0.03], [x, y - 0.04, z + 0.78], 0.11, 0.13, 0x6b5440);
    });
    if (o.flowers) { const n = Math.max(1, Math.floor(w / 2.2)), pw = Math.min(1.9, w / n - 0.2); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * w / n; this.box('timber', pw, 0.2, 0.24, x, y + 0.72, z + T + 0.17, { c: 0x5f4a35 }); L.box.call(this, 'plain', pw - 0.08, 0.02, 0.18, x, y + 0.91, z + T + 0.17, { c: 0x302a1c }); this.blossoms(x, y + 0.95, z + T + 0.2, pw, o.flowers, 7 + i * 19); } }
  };
  P.chimney = function (x, y, z, h, o = {}) {
    if (!this.det) return L.chimney.call(this, x, y, z, h, o);
    this.pair(() => L.chimney.call(this, x, y, z, h, o), () => {
      this.push(shift(x, y + h / 2, z), () => pier(this, 0.64, h, 0.64, 0xa49e94, 9));
      this.push(shift(x, y + h + 0.05, z), () => this.cbox('rock', 0.84, 0.1, 0.84, 0x8f887b, { jit: 0.02 })); this.push(shift(x, y + h + 0.102, z), () => this.face('plain', [[-0.2, 0, -0.2], [-0.2, 0, 0.2], [0.2, 0, 0.2], [0.2, 0, -0.2]], 0x15130f));
      for (const a of [-1, 1]) for (const e of [-1, 1]) this.push(shift(x + a * 0.27, y + h + 0.21, z + e * 0.27), () => this.cbox('rock', 0.15, 0.22, 0.15, 0x9a9388, { jit: 0.02 }));
      this.push(mat4({ x, y: y + h + 0.36, z, rz: 0.03 }), () => this.cbox('rock', 0.92, 0.075, 0.92, 0x7f796e, { jit: 0.04 })); this.rock(0.13, x + 0.1, y + h + 0.45, z - 0.06, { c: 0x969084, sy: 0.6 });
      this.push(shift(x, y + 0.35, z), () => { for (const s of [-1, 1]) this.face('metal', [[-0.4, s * 0.0, 0.34], [0.4, 0, 0.34], [0.4, 0.16, 0.33], [-0.4, 0.16, 0.33]], 0x55534d); });
    });
  };
  P.stones = function (n, w, d, roofAt, seed) {
    if (!this.det) return L.stones.call(this, n, w, d, roofAt, seed);
    this.pair(() => L.stones.call(this, n, w, d, roofAt, seed), () => {     // Schwerstangen mit aufgelegten Steinen
      const r = mulberry32(seed);
      for (const s of [-1, 1]) for (const f of w > 4 ? [0.2, 0.42] : [0.32]) { const x = s * w * f, y = roofAt(x) + 0.03, Z = d / 2 + 0.55, N = Math.max(3, Math.round(d / 1.05));
        this.span('timber', [x, y, -Z + r() * 0.3], [x, y, Z - r() * 0.3], 0.085, 0.085, 0x7c7061, { ch: 0.03 });
        for (let i = 0; i < N; i++) if (r() < 0.8) { const q = 0.13 + r() * 0.1, zz = -d / 2 + (i + 0.2 + r() * 0.6) * d / N; this.rock(q, x - s * 0.13, roofAt(x - s * 0.13) + 0.06, zz, { sx: 1.15, sy: 0.62, c: [0x9a958c, 0x8a867e, 0xa6a094][i % 3], detail: q > 0.19 ? 1 : 0 }); } }
    });
  };
  P.woodpile = function (x, y, z, ry, n, len) {
    if (!this.det) return L.woodpile.call(this, x, y, z, ry, n, len);
    this.pair(() => L.woodpile.call(this, x, y, z, ry, n, len), () => this.at(x, y, z, ry, () => {
      const r = this.rnd, W = n * 0.27, m = Math.round(W / 0.185), rows = 6, sc = W / m, BARK = [0x5b4634, 0x4c3b2d, 0x6d5845], SPL = [0xa9855a, 0xb8935f, 0x9a7850, 0xc4a06c];
      for (let j = 0; j < rows; j++) for (let i = 0; i < m - j % 2; i++) {
        const cx = -W / 2 + (i + 0.5 + (j % 2) * 0.5) * sc, cy = 0.09 + j * 0.155, k = r() < 0.45 ? 6 : 3 + Math.floor(r() * 2), a0 = r() * TAU, R = sc * (k === 3 ? 0.6 : 0.53), l = len * (0.9 + r() * 0.16), dz = (r() - 0.5) * 0.05, V = Array.from({ length: k }, (_, q) => [cx + Math.cos(a0 + q / k * TAU) * R * (0.88 + r() * 0.24), cy + Math.sin(a0 + q / k * TAU) * R * (0.88 + r() * 0.24)]), cs = SPL[Math.floor(r() * 4)], cen = [cx, cy, dz];
        for (let q = 0; q < k; q++) { const p = V[q], e = V[(q + 1) % k], bark = k === 6 || q === 0; this.face('timber', [[p[0], p[1], dz - l / 2], [e[0], e[1], dz - l / 2], [e[0], e[1], dz + l / 2], [p[0], p[1], dz + l / 2]], bark ? BARK[q % 3] : cs, { cen, g: 2, u: r() * 3, f: bark ? 1 : 0.85 }); for (const s of [-1, 1]) this.face('timber', [[p[0], p[1], dz + s * l / 2], [e[0], e[1], dz + s * l / 2], [cx, cy, dz + s * l / 2]], cs, { cen, f: [0.8, 0.8, 1.15] }); }
      }
      for (const s of [-1, 1]) this.span('timber', [s * (W / 2 + 0.05), -0.02, 0], [s * (W / 2 + 0.09), 1.08, 0], 0.07, 0.07, 0x5d4935);
    }));
  };
  P.barrel = function (x, y, z, s = 1) {
    if (!this.det) return L.barrel.call(this, x, y, z, s);
    this.pair(() => L.barrel.call(this, x, y, z, s), () => this.push(mat4({ x, y, z, sx: s, sy: s, sz: s }), () => {
      const Rr = [[0, 0.265], [0.12, 0.305], [0.38, 0.35], [0.64, 0.305], [0.76, 0.265]], n = 15, r = this.rnd, pt = (a, R, h) => [Math.cos(a) * R, h, Math.sin(a) * R], t = new THREE.Color();
      for (let i = 0; i < n; i++) { const a = i / n * TAU, e = (i + 0.95) / n * TAU, f = jig(r, 0.3), v = r() * 3; for (let k = 0; k < 4; k++) { const [h0, r0] = Rr[k], [h1, r1] = Rr[k + 1]; this.face('timber', [pt(a, r0, h0), pt(e, r0, h0), pt(e, r1, h1), pt(a, r1, h1)], 0x96744d, { cen: [0, 0.38, 0], f, uv: [[h0 * S, v], [h0 * S, v + 0.03], [h1 * S, v + 0.03], [h1 * S, v]], nn: [a, e, e, a].map(q => [Math.cos(q), (0.38 - (h0 + h1) / 2) * -0.4, Math.sin(q)]) }); } const q = (i + 1) / n * TAU; this.face('timber', [pt(a, 0.265, 0.76), pt(q, 0.265, 0.76), pt(q, 0.235, 0.76), pt(a, 0.235, 0.76)], 0xa9875b, { cen: [0, 0, 0] }); this.face('timber', [pt(a, 0.236, 0.725), pt(q, 0.236, 0.725), [0, 0.725, 0]], 0xa5835a, { cen: [0, 0, 0], g: 0, f: 0.8 }); }
      for (const [h, R] of [[0.07, 0.293], [0.2, 0.333], [0.55, 0.334], [0.69, 0.294]]) for (let i = 0; i < n; i++) { const a = i / n * TAU, e = (i + 1) / n * TAU; this.face('metal', [pt(a, R, h - 0.022), pt(e, R, h - 0.022), pt(e, R, h + 0.022), pt(a, R, h + 0.022)], 0x4d4a43, { cen: [0, h, 0], nn: [a, e, e, a].map(q => [Math.cos(q), 0, Math.sin(q)]) }); }
    }));
  };
  P.milkcan = function (x, y, z) {
    if (!this.det) return L.milkcan.call(this, x, y, z);
    this.pair(() => L.milkcan.call(this, x, y, z), () => {
      L.add.call(this, 'metal', lathe([[0.001, 0], [0.18, 0], [0.19, 0.012], [0.185, 0.035], [0.178, 0.05], [0.178, 0.38], [0.184, 0.39], [0.184, 0.41], [0.172, 0.43], [0.13, 0.5], [0.105, 0.53], [0.105, 0.58], [0.13, 0.6], [0.135, 0.615], [0.125, 0.63], [0.07, 0.645], [0.001, 0.65]], 16), { x, y, z, c: 0xb4b7ba });
      const a = this.rnd() * 3; for (const s of [0, PI]) L.add.call(this, 'metal', new THREE.TorusGeometry(0.055, 0.011, 5, 10, PI * 1.1), { x: x + Math.cos(a + s) * 0.155, y: y + 0.46, z: z - Math.sin(a + s) * 0.155, ry: a + s, rz: -PI / 2 + 0.3, c: 0x8d9094 });
      L.add.call(this, 'metal', new THREE.TorusGeometry(0.05, 0.01, 5, 10, PI), { x, y: y + 0.645, z, ry: a, c: 0x8d9094 });
    });
  };
  // Zaun entlang der Punkte (null = Lücke): Stangen ungleich lang und leicht schief, Pfosten nicht im Lot
  P.fence = function (pts, hAt, o) {
    const { h, rails, r0, r1, t, t2, c, cu, cp, seg = 6, split } = o, R = this.rnd;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]; if (!p || (o.einzel && i)) continue; const y = hAt(p[0], p[1]), post = () => this.cyl('wood', r0, r1, h, p[0], y - (o.sink || 0.3), p[1], { c: cp, seg }), q = pts[i + 1];
      if (this.det) { const lx = (R() - 0.5) * 0.09, lz = (R() - 0.5) * 0.09, e = h * (0.94 + R() * 0.16) - 0.3; this.pair(post, () => { const m = Math.hypot(lx, e, lz), M = mat4({ q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(lx / m, e / m, lz / m)), x: p[0] + lx * 0.3, y: y + e / 2 - 0.15, z: p[1] + lz * 0.3 }); this.push(M, () => stamm(this, r0, r1, m + 0.3, cp, 7)); }); } else post();
      if (!q) continue; const y2 = hAt(q[0], q[1]), len = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / len, dz = (q[1] - p[1]) / len;
      if (len < 0.01) continue;
      rails.forEach((hh, k) => { const col = k === rails.length - 1 ? cu : c, far = () => this.beam('wood', [p[0], y + hh, p[1]], [q[0], y2 + hh, q[1]], t, { c: col, t2 });
        if (!this.det) return far();
        this.pair(far, () => { const s = (i + k) % 2 ? 1 : -1, a = 0.12 + R() * 0.14, e = 0.12 + R() * 0.14, w = s * (r0 + t * 0.3), j = () => (R() - 0.5) * 0.09; this.limb('timber', [p[0] - dx * a + dz * w, y + hh + j(), p[1] - dz * a - dx * w], [q[0] + dx * e + dz * w, y2 + hh + j(), q[1] + dz * e - dx * w], t * (0.62 + R() * 0.16), t * (0.44 + R() * 0.12), { c: col, seg: 6 }); }); });
    }
  };
  // Laub als Blattwolke; auf den schlichten Stufen eine Kugel
  P.laub = function (R, x, y, z, o = {}) {
    const K = o.cs || [0x4d7f34, 0x3f6e2c, 0x5a8c3c, 0x6a9a44], sy = o.sy || 1;
    if (!this.det) return L.ball.call(this, 'plain', R, x, y, z, { sy, c: o.c || K[0], detail: o.detail || 0 });
    const r = this.rnd, n = o.n || 60, s = o.s || 0.12;
    if (R > 0.6) { const g = new THREE.IcosahedronGeometry(R * 0.74, 2), p = g.attributes.position, kc = new THREE.Color(), k0 = C(0x1f3018), k1 = C(0x3a5226); for (let i = 0; i < p.count; i++) { const f = 0.94 + 0.10 * Math.sin(p.getX(i) * 7 + x * 9) * Math.sin(p.getY(i) * 8 + p.getZ(i) * 6 + z * 5); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } L.add.call(this, 'leaf', g, { x, y, z, sy, colorAt: (X, Y) => kc.copy(k0).lerp(k1, clamp((Y - y) / R * 0.6 + 0.4, 0, 1)) }); }
    for (let i = 0; i < n; i++) { const u = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - u * u), d = [Math.cos(a) * q, u, Math.sin(a) * q], k = R * (0.78 + r() * 0.3), p = [x + d[0] * k, y + d[1] * k * sy, z + d[2] * k], e = [r() - 0.5, r() - 0.6, r() - 0.5], m = Math.hypot(...e), D = e.map(v => v / m * s * (0.7 + r() * 0.6)), W = [D[2] * 0.6, 0, -D[0] * 0.6], N = [d[0], d[1] * 0.6 + 0.5, d[2]];
      this.face('leaf', [p.map((v, j) => v - D[j]), p.map((v, j) => v + W[j] + (j === 1 ? s * 0.15 : 0)), p.map((v, j) => v + D[j]), p.map((v, j) => v - W[j] + (j === 1 ? s * 0.15 : 0))], K[Math.floor(r() * K.length)], { nn: [N, N, N, N], f: 0.72 + 0.4 * (u * 0.5 + 0.5) + r() * 0.12 }); }
    return this;
  };
  // Trog aus einem ausgehöhlten Stamm bzw. aus Bohlen, gefüllt mit Wasser, Molke oder Heu; Oberkante Füllung bei y + h − 0.05
  P.trog = function (w, h, d, c, fill, mat) {
    const t = 0.075, put = (x, y, z, a, b, e) => this.push(shift(x, y, z), () => mat ? this.cbox('rock', a, b, e, c, { ch: 0.03, jit: 0.02 }) : this.bar('timber', a, b, e, c, { ef: 1.3 }));
    for (const s of [-1, 1]) { if (mat) put(0, h / 2, s * (d / 2 - t), w, h, t * 2); else { put(0, h * 0.28, s * (d / 2 - t * 0.9), w, h * 0.5, t); put(0, h * 0.77, s * (d / 2 - t * 0.5), w + 0.06, h * 0.46, t); } put(s * (w / 2 - (mat ? t : t * 1.6)), h / 2 - 0.02, 0, mat ? t * 2 : t, h - 0.02, d - t); }
    if (typeof fill === 'number') this.face('plain', [[-w / 2 + t, h - 0.07, -d / 2 + t], [w / 2 - t, h - 0.07, -d / 2 + t], [w / 2 - t, h - 0.07, d / 2 - t], [-w / 2 + t, h - 0.07, d / 2 - t]], fill, { cen: [0, 0, 0] });
    else this.face('water', [[-w / 2 + t, h - 0.07, -d / 2 + t], [w / 2 - t, h - 0.07, -d / 2 + t], [w / 2 - t, h - 0.07, d / 2 - t], [-w / 2 + t, h - 0.07, d / 2 - t]], 0xffffff, { cen: [0, 0, 0] });
  };
  // Lache: unregelmäßiger Fleck, in der Mitte Wasser
  P.lache = function (x, y, z, rx, rz, c, nass) {
    const r = this.rnd, n = 22, k = Array.from({ length: n }, (_, i) => 0.86 + 0.12 * Math.sin(i * 1.7) + r() * 0.14), pt = (i, f, h) => [x + Math.cos(i / n * TAU) * rx * f * k[i % n], y + h, z + Math.sin(i / n * TAU) * rz * f * k[i % n]], up = [0, 1, 0];
    for (const [a, b, ha, hb, f] of [[1, 0.8, -0.03, 0.05, 1.15], [0.8, 0.55, 0.05, 0.03, 1], [0.55, 0, 0.03, 0.02, 0.75]]) for (let i = 0; i < n; i++) { const P4 = [pt(i, a, ha), pt(i + 1, a, ha), pt(i + 1, b, hb), pt(i, b, hb)], q = f * (0.85 + r() * 0.3); this.face('ground', b ? P4 : P4.slice(0, 3), c, { cen: [x, y - 9, z], f: q, nn: [up, up, up, up] }); }
    if (nass) for (let i = 0; i < n; i++) this.face('water', [pt(i, nass, 0.045), pt(i + 1, nass, 0.045), [x, y + 0.045, z]], 0xffffff, { cen: [x, y - 9, z] });
  };
  // Tuch auf der Leine: gefältelt, unten bewegt (hängt an der Oberkante bei y = 0, breit entlang x)
  P.tuch = function (w, h, c) {
    const n = 9, r = this.rnd() * 6, z = (u, v) => Math.sin(u * 13 + r) * 0.035 * v + Math.sin(u * 5 + r * 2) * 0.05 * v, sag = u => -Math.sin(u * PI) * 0.03, p = (u, v) => [(u - 0.5) * w, sag(u) - v * h, z(u, v)];
    for (const s of [1, -1]) for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = i / n, b = (i + 1) / n, v = j / 3, e = (j + 1) / 3, P4 = [p(a, v), p(b, v), p(b, e), p(a, e)].map(q => [q[0], q[1], q[2] + s * 0.006]), m = p((a + b) / 2, (v + e) / 2); this.face('plain', P4, c, { cen: [m[0], m[1], m[2] - s], f: 0.92 + 0.14 * Math.cos((a + b) / 2 * 13 + r) }); }
  };
  // Hausrat rund um die Tür
  P.butterfass = function (x, y, z, s = 1) { this.nur(() => this.push(mat4({ x, y, z, sx: s, sy: s, sz: s }), () => { const n = 12, r = this.rnd, pt = (i, R, h) => [Math.cos(i / n * TAU) * R, h, Math.sin(i / n * TAU) * R];
    for (let i = 0; i < n; i++) this.face('timber', [pt(i, 0.19, 0), pt(i + 1, 0.19, 0), pt(i + 1, 0.135, 0.72), pt(i, 0.135, 0.72)], 0xa98458, { cen: [0, 0.3, 0], g: 1, v: r() * 3, f: jig(r, 0.3) }), this.face('timber', [pt(i, 0.15, 0.735), pt(i + 1, 0.15, 0.735), [0, 0.75, 0]], 0x8a6a45, { cen: [0, 0, 0] });
    for (const [h, R] of [[0.06, 0.19], [0.3, 0.172], [0.52, 0.155], [0.69, 0.143]]) for (let i = 0; i < n; i++) this.face('metal', [pt(i, R, h - 0.018), pt(i + 1, R, h - 0.018), pt(i + 1, R - 0.002, h + 0.018), pt(i, R - 0.002, h + 0.018)], 0x55524a, { cen: [0, h, 0] });
    this.span('timber', [0, 0.7, 0], [0.03, 1.25, 0.02], 0.032, 0.032, 0xb89362); this.span('timber', [-0.07, 1.22, 0], [0.12, 1.23, 0.03], 0.035, 0.035, 0xb89362); })); return this; };
  // Gerät an der Wand (Wand = Ebene z = 0, davor +z): Sense, Rechen, Schaufel
  P.geraet = function (x, y, z, art) { this.nur(() => this.at(x, y, z, 0, () => { const H = 0x9a7a50;
    this.span('timber', [0, 0, 0.32], [0.05, art === 'schaufel' ? 1.25 : 1.75, 0.03], 0.034, 0.034, H);
    if (art === 'sense') { for (const h of [0.75, 1.15]) this.span('timber', [0.03, h, 0.2], [0.16, h + 0.05, 0.24], 0.028, 0.028, H); const q = i => [0.05 + 0.75 * i, 1.74 + 0.16 * Math.sin(i * PI * 0.75), 0.03], e = i => 0.075 * Math.sqrt(1 - i); for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + 1) / 6, A = q(a), B = q(b); this.face('metal', [A, B, [B[0], B[1] - e(b), 0.035], [A[0], A[1] - e(a), 0.035]], 0x8d9196, { cen: [0.4, 1.7, -5] }); } }
    else if (art === 'rechen') { this.push(shift(0.05, 1.75, 0.04), () => this.bar('timber', 0.62, 0.045, 0.045, H)); for (let i = 0; i < 9; i++) this.slat('timber', 0.05 - 0.27 + i * 0.0675, 1.81, 0.04, 0.014, 0.1, 0.014, H); }
    else { this.push(mat4({ x: 0.05, y: 1.36, z: 0.03, rx: -0.12 }), () => this.bar('metal', 0.24, 0.3, 0.015, 0x6a6c6e)); } })); return this; };
  P.wandlaterne = function (x, y, z, ry) { this.nur(() => this.at(x, y, z, ry, () => { this.span('metal', [0, 0.2, 0], [0, 0.26, 0.26], 0.022, 0.022, 0x2b2a28); this.span('metal', [0, 0.06, 0], [0, 0.24, 0.17], 0.016, 0.016, 0x2b2a28); this.push(shift(0, -0.02, 0.26), () => laterne(this, 0.15, 0.24)); L.box.call(this, 'window', 0.07, 0.13, 0.07, 0, -0.1, 0.26, {}); })); return this; };
  // Rundbogenfenster und Rosette der Kirche (Wand = Ebene z = 0): tiefe Leibung mit Steinrahmen und Bleisprossen
  P.kirchenfenster = function (x, y, z, ry, w, h) {
    this.nur(() => this.at(x, y, z, ry, () => { const R = w / 2, c = 0xbdb5a4, n = 7; this.step('mid', () => {
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) this.push(shift(s * (R + 0.055), (i + 0.5) * h / 4, 0.03), () => this.cbox('rock', i % 2 ? 0.15 : 0.11, h / 4 - 0.008, 0.16, steinfarbe(this, c, 0.12), { ch: 0.015, jit: 0.008 }));
      for (let i = 0; i < n; i++) { const a = PI * (i + 0.5) / n; this.push(mat4({ x: Math.cos(a) * (R + 0.06), y: h + Math.sin(a) * (R + 0.06), z: 0.03, rz: a - PI / 2 }), () => this.cbox('rock', PI * (R + 0.09) / n - 0.006, 0.13, 0.16, steinfarbe(this, c, 0.12), { ch: 0.015 })); }
      this.push(shift(0, -0.04, 0.07), () => this.cbox('rock', w + 0.3, 0.08, 0.24, c)); this.slat('metal', 0, (h + R) / 2, 0.065, 0.02, h + R * 0.9, 0.012, 0x24221f); for (let i = 1; i < 6; i++) this.slat('metal', 0, i * h / 5, 0.066, w, 0.016, 0.012, 0x24221f); }); })); return this; };
  P.rosette = function (x, y, z, R) { this.nur(() => this.at(x, y, z, 0, () => this.step('mid', () => { const n = 12; for (let i = 0; i < n; i++) { const a = TAU * (i + 0.5) / n; this.push(mat4({ x: Math.cos(a) * (R + 0.05), y: Math.sin(a) * (R + 0.05), z: 0.03, rz: a - PI / 2 }), () => this.cbox('rock', TAU * (R + 0.09) / n - 0.006, 0.13, 0.14, steinfarbe(this, 0xbdb5a4, 0.12), { ch: 0.015 })); } for (let i = 0; i < 3; i++) this.push(mat4({ z: 0.078, rz: i * PI / 3 }), () => this.slat('metal', 0, 0, 0, R * 2, 0.025, 0.014, 0x24221f)); }))); return this; };
  // Hängegeranien: je Büschel runde Blätter und zwei Blütendolden aus Blütenblättern
  function geranien(b, x, y, z, width, color, seed) {
    const r = mulberry32(seed), det = b.det, stufe = b.tier || 'core', T = v => { if (det && stufe === 'core') b.tier = v ? 'core' : 'mid'; }, mat = det || b.tier === 'mid' ? 'leaf' : 'plain', n = Math.max(3, Math.round(width * (det ? 11 : 6))), G = [0x4f6b34, 0x3f5a2b, 0x617d3f, 0x486331], t = new THREE.Color(), hell = C(0xffffff);
    for (let i = 0; i < n; i++) {
      const cx = x + ((i + 0.5) / n - 0.5) * width + (r() - 0.5) * 0.06, hang = r();
      for (let k = 0; k < (det ? 7 : 4); k++) { T(k < 3); const a = r() * TAU, R = 0.055 + r() * 0.04, px = cx + (r() - 0.5) * 0.18, pz = z + (r() - 0.35) * 0.24 + hang * 0.04, py = y + 0.02 + r() * 0.13 - (pz > z + 0.08 ? 0.05 + hang * 0.2 : 0), N = [(r() - 0.5) * 0.9, 0.75, 0.35 + r() * 0.6], c = G[Math.floor(r() * 4)], ca = Math.cos(a) * R, sa = Math.sin(a) * R, dy = -0.45;
        const q = [[ca, sa], [-sa, ca], [-ca, -sa], [sa, -ca]].map(v => [px + v[0], py - v[0] * N[0] * 0.6 + v[1] * dy, pz + v[1]]); b.face(mat, q, c, { cen: [px, py - 1, pz - 0.6], nn: [N, N, N, N], f: [0.8, 1.05, 1.1, 0.9] }); }
      for (let u = 0; u < (det ? 2 : 1); u++) { const px = cx + (r() - 0.5) * 0.14, pz = z + 0.03 + r() * 0.15, py = y + 0.12 + r() * 0.12 - (pz > z + 0.11 ? 0.1 + hang * 0.16 : 0), R = 0.05 + r() * 0.022, m = det ? 7 : 4, f0 = 0.82 + r() * 0.36;
        for (let k = 0; k < m; k++) { T(!u && k < 3); const a = k * 2.4 + r(), e = k ? 0.75 + r() * 0.35 : 0, d = [Math.cos(a) * Math.sin(e), Math.cos(e), Math.sin(a) * Math.sin(e)], c0 = [px + d[0] * R * 0.8, py + d[1] * R * 0.6, pz + d[2] * R * 0.8], s = R * 0.62, U = [-Math.sin(a), 0, Math.cos(a)], W = [d[1] * U[2] - d[2] * U[1], d[2] * U[0] - d[0] * U[2], d[0] * U[1] - d[1] * U[0]]; t.copy(C(color)).lerp(hell, r() < 0.2 ? 0.16 : 0);
          b.face(mat, [[1, 0], [0, 1], [-1, 0], [0, -1]].map(v => [0, 1, 2].map(j => c0[j] + U[j] * v[0] * s + W[j] * v[1] * s)), t, { cen: [px, py, pz], nn: [d, d, d, d], f: [f0 * 1.1, f0, f0 * 0.85, f0] }); } }
    }
    b.tier = stufe;
  }

  // ---------------------------- Boden rund ums Haus ----------------------------
  // Fuß der Grundmauer: Feldsteine und Grasbüschel verwischen die harte Kante zum Boden
  function footing(b, w) {
    const r = b.rnd, ry = Math.atan2(w.F.elements[8], w.F.elements[0]), c = Math.cos(ry), s = Math.sin(ry), ox = w.F.elements[12], oz = w.F.elements[14], G = b.gnd || (() => -0.1);
    const doors = b.opens.filter(q => q.tuer).map(q => [q.M.elements[12] + q.M.elements[8] * 0.6, q.M.elements[14] + q.M.elements[10] * 0.6, q.w]);
    for (const [len, off, a] of [[w.w, w.d / 2, 0], [w.w, w.d / 2, PI], [w.d, w.w / 2, PI / 2], [w.d, w.w / 2, -PI / 2]]) for (let u = -len / 2 - 0.1; u < len / 2 + 0.1; u += 0.2 + r() * 0.34) {
      const e = off + 0.05 + r() * 0.13, lx = Math.cos(a) * u + Math.sin(a) * e, lz = -Math.sin(a) * u + Math.cos(a) * e, x = ox + lx * c + lz * s, z = oz - lx * s + lz * c; if (doors.some(d => Math.hypot(d[0] - x, d[1] - z) < d[2] * 0.6 + 0.7)) continue;
      const y = G(x, z), k = r(); if (k < 0.3) { const q = 0.09 + r() * 0.15; b.rock(q, x, y + q * 0.12, z, { c: [0x8f897d, 0x7d786d, 0xa09a8c][Math.floor(r() * 3)], sy: 0.62, detail: 0 }); } else if (k < 0.88) b.tuft(x, y - 0.04, z, 0.2 + r() * 0.22, 6);
    }
  }
  Object.assign(P, {
    finish(h) {
      this.gnd = h; const d = this.det, st = this.stack; this.det = false; this.tier = 'mid'; this.stack = [new THREE.Matrix4()];
      this.flach = true; for (const w of this.walls) buildWall(this, w);
      for (const g of this.gables) buildGable(this, g); this.flach = false;
      for (const q of this.opens) buildOpen(this, q);
      this.tier = 'fine'; for (const w of this.foot || []) footing(this, w);
      this.tier = 'core'; this.det = d; this.stack = st;
    },
    // Hanglage: statt eines gemauerten Podests eine bewachsene Böschung, wo es hoch wird aus Trockenmauer
    bank(hAt, x0, x1, z0, z1, top, lo) {
      const st = this.stack, r = this.rnd, R = 0.7, ring = [], EARTH = C(0x6a5a45), GRASS = C(0x54682f), t = new THREE.Color(); this.stack = [new THREE.Matrix4()]; const det = this.det, nr = this.recs.length; this.det = false;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, per = (hx + hz) * 4, n = Math.max(24, Math.round(per / 0.55));
      for (let i = 0; i < n; i++) {
        let s = i / n * per, x, z, nx = 0, nz = 0; for (const [l, f] of [[2 * hx, u => [x0 + u, z1, 0, 1]], [2 * hz, u => [x1, z1 - u, 1, 0]], [2 * hx, u => [x1 - u, z0, 0, -1]], [2 * hz, u => [x0, z0 + u, -1, 0]]]) { if (s <= l || f(0)[2] === -1) { [x, z, nx, nz] = f(s); break; } s -= l; }
        const ax = Math.max(0, Math.abs(x - cx) - (hx - R)), az = Math.max(0, Math.abs(z - cz) - (hz - R)); if (ax > 0 && az > 0) { const q = Math.hypot(ax, az), sx = Math.sign(x - cx), sz = Math.sign(z - cz); nx = sx * ax / q; nz = sz * az / q; x = cx + sx * (hx - R) + nx * R; z = cz + sz * (hz - R) + nz * R; }
        const dh = Math.max(0, top - hAt(x + nx * 0.7, z + nz * 0.7)), e = dh > 0.42 ? 0.16 + dh * 0.16 : clamp(dh * 0.95, 0.2, 1.0) * (0.85 + r() * 0.3), ox = x + nx * e, oz = z + nz * e, gy = hAt(ox, oz);
        ring.push({ x, z, nx, nz, dh, ox, oz, y: Math.min(top, gy) - 0.3, gy });
      }
      const P3 = (q, k) => k === 0 ? [q.x - q.nx * 0.5, top - 0.004, q.z - q.nz * 0.5] : k === 1 ? [q.x + q.nx * 0.05, top - Math.min(0.06, q.dh * 0.2), q.z + q.nz * 0.05] : k === 2 ? [lerp(q.x, q.ox, 0.45), lerp(top, q.gy, 0.36), lerp(q.z, q.oz, 0.45)] : [q.ox, q.y, q.oz], K = 'ground#fix';
      const nrm = (q, k) => k === 0 ? [0, 1, 0] : [q.nx * (k === 1 ? 0.5 : 0.9), 0.7, q.nz * (k === 1 ? 0.5 : 0.9)], f = ring.map(() => 0.88 + r() * 0.24);
      // Kuppe: festgetretene Erde, zum Rand hin mit Grasinseln
      const gx = Math.max(3, Math.round((hx * 2 - 0.7) / 0.7)), gz = Math.max(3, Math.round((hz * 2 - 0.7) / 0.7)), V = []; for (let j = 0; j <= gz; j++) for (let i = 0; i <= gx; i++) { const u = i / gx * 2 - 1, v = j / gz * 2 - 1, rim = Math.max(Math.abs(u), Math.abs(v)), x = cx + u * (hx - 0.35), z = cz + v * (hz - 0.35), q = Math.sin(x * 1.7 + 2) * Math.sin(z * 1.3 + x * 0.6) * 0.5 + r() * 0.5; V.push([[x, top + (rim < 1 ? r() * 0.02 : 0), z], EARTH.clone().lerp(GRASS, clamp((rim - 0.72) * 2.2 + q * 0.55 - 0.1, 0, 0.9)).multiplyScalar(0.86 + r() * 0.26)]); }
      const TC = (a, b, c, d) => { const B = this.buf('rock#fix'); for (const k of [a, c, b, b, c, d]) { const [p, col] = V[k]; B.pos.push(p[0], p[1], p[2]); B.nor.push(0, 1, 0); B.uv.push(p[0] * 0.3, p[2] * 0.3); B.col.push(col.r * 0.95, col.g * 0.95, col.b * 0.95); } };
      for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { const a = j * (gx + 1) + i; TC(a, a + 1, a + gx + 1, a + gx + 2); }
      for (let i = 0; i < (hx + hz) * 4; i++) { const u = r() * 2 - 1, v = r() * 2 - 1; if (Math.max(Math.abs(u), Math.abs(v)) < 0.8) continue; if (r() < 0.8) this.tier = 'mid', this.tuft(cx + u * (hx - 0.2), top - 0.03, cz + v * (hz - 0.2), 0.14 + r() * 0.16, 5, 'leaf#fix'); else this.tier = 'mid', this.rock(0.05 + r() * 0.09, cx + u * hx, top, cz + v * hz, { mat: 'rock#fix', c: 0x8d877b, sy: 0.5, detail: 0 }); }
      this.tier = 'core';
      for (let i = 0; i < n; i++) { const p = ring[i], q = ring[(i + 1) % n], fi = f[i], fj = f[(i + 1) % n]; this.tier = 'core';
        for (let k = 0; k < 3; k++) { const erde = p.dh > 0.42 && k; t.copy(EARTH).lerp(GRASS, erde ? 0.12 : [0.4, 0.85, 1][k]); if (erde) t.multiplyScalar(0.7); this.face(erde || !k ? 'rock#fix' : K, [P3(p, k), P3(p, k + 1), P3(q, k + 1), P3(q, k)], t, { cen: [cx, -99, cz], f: [fi, fi, fj, fj], nn: [nrm(p, k), nrm(p, k + 1), nrm(q, k + 1), nrm(q, k)] }); }
        if (p.dh > 0.42) {   // Trockenmauer: leicht geneigte Schichten, im Verband versetzt, oben Decksteine
          this.tier = 'mid'; const w = ring[(i + 2) % n], H = p.dh + 0.12, m = Math.max(2, Math.round(H / 0.27)), tx = p.nz, tz = -p.nx;
          for (let j = 0; j < m; j++) { const last = j === m - 1, off = j % 2 ? 0.5 : 0, A = [0, 1, 2].map(k => k === 1 ? 0 : lerp([p.x, 0, p.z][k], [q.x, 0, q.z][k], off)), B = [0, 1, 2].map(k => k === 1 ? 0 : lerp([q.x, 0, q.z][k], [w.x, 0, w.z][k], off)), mx = (A[0] + B[0]) / 2, mz = (A[2] + B[2]) / 2, y = top - H + (j + 0.5) * H / m, h = H / m - 0.012, out = 0.12 + (1 - (j + 0.5) / m) * p.dh * 0.16 + (r() - 0.5) * 0.05 + (last ? 0.03 : 0), nq = lerp(p.nx, q.nx, 1), nz = q.nz, len = Math.hypot(A[0] + p.nx * out - B[0] - nq * out, A[2] + p.nz * out - B[2] - nz * out) * (0.95 + r() * 0.05);
            this.push(new THREE.Matrix4().makeBasis(new THREE.Vector3(tx, 0, tz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(p.nx, 0, p.nz)).setPosition(mx + p.nx * out, y, mz + p.nz * out), () => {
              const J = () => (r() - 0.5) * 0.05, c = steinfarbe(this, [0x8f897b, 0x7f796c, 0x9a9384][Math.floor(r() * 3)], 0.2), a = len / 2, b = h / 2, k = 0.045, Z = 0.05 + r() * 0.05; if (r() < 0.25) c.lerp(GRASS, 0.3);
              const O = [[-a, -b], [a, -b], [a, b], [-a, b]].map(v => [v[0], v[1] + J() * 0.4, 0]), I = [[-a + k, -b + k], [a - k, -b + k], [a - k, b - k], [-a + k, b - k]].map(v => [v[0] + J(), v[1] + J() * 0.6, Z + J() * 0.4]);
              this.face('rock#fix', I, c); for (let u = 0; u < 4; u++) { const v = (u + 1) % 4; this.face('rock#fix', [O[u], O[v], I[v], I[u]], c, { f: 0.92 }); }
              this.face('rock#fix', [O[3], O[2], [a, b, -0.3], [-a, b, -0.3]], c, { cen: [0, -9, 0], f: 0.95 });
            }); } }
        else if (r() < 0.16) this.tier = 'mid', this.rock(0.12 + r() * 0.12, p.ox, p.gy, p.oz, { mat: 'rock#fix', c: 0x88827a, detail: 0 });
        if (r() < 0.75) { const u = r(); this.tier = 'mid', this.tuft(lerp(p.x, p.ox, u), lerp(top, Math.min(top, p.gy), u) - 0.05, lerp(p.z, p.oz, u), 0.2 + r() * 0.24, 6, 'leaf#fix'); }
      }
      this.tier = 'core'; this.recs.length = nr; this.stack = st; this.det = det;
    },
  });

  // ------------------------------ Stufen umschalten ------------------------------
  // userData.lod = Eckpunkte je Stufe [far, core, mid, fine], userData.T = 0 nah · 1 mittel · 2 fern; der Zeichenbereich gilt je Netz,
  // die Geometrie selbst können sich mehrere gleiche Gebäude teilen
  function range(m) {
    const [f, c, d, e] = m.userData.lod, T = m.userData.T, k = m.userData.k === undefined ? 1 : m.userData.k, cut = n => k >= 1 ? n : Math.floor(n * k / 3) * 3;
    m.userData.r = T === 2 ? [0, cut(f + c)] : [f, cut(c + d + (T ? 0 : e))]; m.userData.s = T === 2 ? m.userData.r : [f, cut(c + d)]; m.visible = m.userData.r[1] > 0;
  }
  function vor() { const r = this.userData.r; this.geometry.setDrawRange(r[0], r[1]); }
  function schatten() { const s = this.userData.s; this.geometry.setDrawRange(s[0], s[1]); }
  function mesh(m, n) {
    Object.assign(m.userData, { lod: n, T: 0 }); m.onBeforeRender = vor; m.onBeforeShadow = schatten; range(m);
    const M = Models.M; if (m.material === M.window || m.material === M.fire || m.material === M.water || m.material === M.metal) m.castShadow = false;
  }
  const lodSet = (m, T) => { if (m.userData.T !== T) { m.userData.T = T; range(m); } };
  function lod(g, cam) {
    const d = Math.hypot(cam.position.x - g.position.x, cam.position.y - g.position.y, cam.position.z - g.position.z), old = g.userData.T || 0, far = Q.far, ruck = old === 2 ? 0.93 : 1, near = Q.near * (old ? 0.92 : 1);
    const T = Q.det < 2 || d > far * ruck ? 2 : d > near ? 1 : 0; g.userData.T = T;
    for (const c of g.children) { if (c.userData.lod) lodSet(c, T); else if (c.isGroup) for (const m of c.children) if (m.userData.lod) lodSet(m, T); }
  }
  const reveal = (m, k) => { if ((m.userData.k === undefined ? 1 : m.userData.k) !== k && !(k >= 1 && m.userData.k >= 1)) { m.userData.k = k; range(m); } };
  // Gleiche Gebäude teilen sich ihre Geometrie; nur die Böschung am Hang entsteht je Standort
  const cache = new Map();
  function cached(type, hAt, opt, model) {
    const key = type + ':' + (opt.lvl || 0), e = cache.get(key);
    if (!e) {
      const b = model(type, hAt, opt), g = b.build();
      if (b.same) { const ms = g.children.filter(m => !m.userData.fix); for (const m of ms) m.geometry.userData.shared = true; cache.set(key, { ms: ms.map(m => [m.geometry, m.material, m.userData.lod, m.castShadow]), ud: Object.assign({}, g.userData), low: b.recs.filter(r => r.lo[1] <= 0.35 && r.hi[1] > -3.5).map(r => ({ lo: r.lo, hi: r.hi })), pads: b.pads }); }
      return g;
    }
    const b = new MB(); b.grime = true; b.det = true; b.start(type, null); b.recs = e.low.slice(); b.settle(hAt, { terrace: true, pads: e.pads });
    const g = b.build(); for (const [geo, mat, n, sh] of e.ms) { const m = new THREE.Mesh(geo, mat); m.castShadow = sh; m.receiveShadow = true; mesh(m, n); g.add(m); }
    g.userData = Object.assign({}, e.ud, { terrace: b.terrace }); return g;
  }
  // einzelnes Bauteil in Nahfassung ohne Fernstufe (Torflügel, Palisadenstamm, Mauerstücke); grob = Höhe der Steinschichten
  function part(fn, grob) {
    if (Q.det < 2) return Models.partMesh(fn);
    const b = new MB(); b.det = b.nah = true; b.grob = grob; b.start('teil', null); fn(b); b.finish(null); b.det = false; return b.build();
  }
  // eigene Kopie, bevor ein einzelnes Gebäude umgefärbt wird (Brandschaden)
  function own(m) { if (!m.geometry.userData.shared) return; const g = m.geometry.clone(); g.userData = {}; m.geometry = g; }
  function wasser() {
    const U = GfxCore.U, m = new THREE.MeshStandardMaterial({ color: 0x33443f, vertexColors: false, roughness: 0.1, metalness: 0 });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uTime: U.uTime, uSkyRefl: U.uSkyRefl, uSnowAmt: U.uSnowAmt });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix*vec4(position,1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uTime, uSnowAmt; uniform vec3 uSkyRefl;')
        .replace('#include <normal_fragment_maps>', `{ vec2 g = 0.05*vec2(sin(vWp.x*17.+vWp.z*9.+uTime*1.7)+sin(vWp.x*31.-vWp.z*23.-uTime*2.3), cos(vWp.z*19.-vWp.x*7.+uTime*1.9)+sin(vWp.z*37.+uTime*2.6)); normal = normalize(normal + mat3(viewMatrix)*vec3(g.x,0.,g.y)*(1.-uSnowAmt)); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66,0.75,0.82), uSnowAmt*0.9); roughnessFactor = mix(roughnessFactor, 0.45, uSnowAmt);')
        .replace('#include <opaque_fragment>', `{ float fr = 0.10 + 0.90*pow(1.-saturate(dot(normal, normalize(vViewPosition))), 4.); outgoingLight += uSkyRefl*fr*0.85; }\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'alm-trog'; return m;
  }
  // Vorhänge liegen im selben Netz wie das Glas und lassen nachts das Licht durch
  function scheiben(m) {
    const glas = m.onBeforeCompile; m.vertexColors = true; m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n{ float vh = step(2., vColor.r); roughnessFactor = mix(roughnessFactor, 0.9, vh); }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float vh = step(2., vColor.r); totalEmissiveRadiance *= 1. - 0.38*vh; }'); glas.call(m, sh); };   // danach das spiegelnde Glas aus 34_models.js
    m.customProgramCacheKey = () => 'alm-scheibe';
  }
  const init = Models.initMaterials; Models.initMaterials = () => { const M = init(); M.water = wasser(); scheiben(M.window); return M; };
  Models.lodSet = lodSet;
  Bus.on('quality', q => {
    const old = Q; if ((q.det >= 2) !== (old.det >= 2)) setTimeout(() => Bus.emit('bau:stufe'), 0); Q = { det: q.det, far: q === QUALITY.ultra ? 120 : 45, near: q === QUALITY.ultra ? 40 : 26 };
    if (q.det >= 2 && old.det < 2 && typeof Sim !== 'undefined' && Sim.S) for (const b of Sim.S.buildings) if (!b.host) Gfx.remodel(b.id);
  });
  // Freistehender Heuhaufen (Halbmesser 1): unregelmäßige Kuppe, unten auslaufend, ab „Hoch“ mit abstehenden Halmen und einem Kranz loser Halme am Boden
  function heuhaufen(b, c) {
    const fein = Q.det >= 2, g = new THREE.IcosahedronGeometry(1, fein ? 5 : 3), p = g.attributes.position, t = new THREE.Color(), r = mulberry32(5);
    const form = (x, y, z) => { const a = Math.atan2(z, x), u = Math.max(y, -0.15), q = Math.hypot(x, z), m = 1 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5 - u * 4) + 0.035 * Math.sin(a * 11 + u * 9), f = q > 1e-4 ? (Math.pow(q, 0.9) * 1.06 + 0.16 * Math.max(0, 0.35 - u)) * m / q : 0; return [x * f, u * (1.30 + 0.10 * Math.sin(x * 4 + z * 3)) + 0.04, z * f]; };
    for (let i = 0; i < p.count; i++) { const v = form(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, v[0], v[1], v[2]); } g.computeVertexNormals();
    if (!fein) return L.add.call(b, 'plain', g, { c });
    const n = g.attributes.normal, acc = {}, key = i => p.getX(i).toFixed(3) + p.getY(i).toFixed(3) + p.getZ(i).toFixed(3); for (let i = 0; i < p.count; i++) { const a = acc[key(i)] || (acc[key(i)] = [0, 0, 0]); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); } for (let i = 0; i < p.count; i++) { const a = acc[key(i)], l = 1 / Math.hypot(...a); n.setXYZ(i, a[0] * l, a[1] * l, a[2] * l); }
    L.add.call(b, 'hay', g, { colorAt: (x, y, z) => heufarbe(t, x, y, z).multiplyScalar(0.62 + 0.42 * clamp(y * 1.4, 0, 1)) }); const old = b.rnd; b.rnd = r;
    b.straws(620, () => { const y = Math.pow(r(), 1.3) * 0.98 - 0.02, a = r() * TAU, q = Math.sqrt(1 - y * y); return [form(Math.cos(a) * q, y, Math.sin(a) * q), [Math.cos(a) * q, y * 0.8 + 0.1, Math.sin(a) * q]]; });
    b.straws(240, () => { const a = r() * TAU, q = 1.05 + r() * r() * 0.5; return [[Math.cos(a) * q, 0.03 + r() * 0.04, Math.sin(a) * q], [Math.cos(a) * 0.4, 0.3, Math.sin(a) * 0.4]]; }); b.rnd = old; return b;
  }
  return { on, part, mesh, lod, reveal, cached, own, geranien, shingles, heuhaufen };
})();
