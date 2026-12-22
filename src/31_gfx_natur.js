// ---------------------------------------------------------------------------
// RENDERING – NATUR: Bausteine der Landschaft für GfxWorld (32_gfx_world.js)
// Detailtexturen (auf der Grafikkarte berechnet: Fels, Kies, Grasnarbe – je Neigung, Höhe und Tönung, mit Verkleinerungsstufen),
// Zweig- und Rindentexturen, Nadelbäume, Felsbrocken, Farne, Heidelbeeren, Baumstümpfe und Totholz. Alles prozedural.
// ---------------------------------------------------------------------------
const Natur = (() => {
  // ------------------------------ Detailtexturen ------------------------------
  // Kachelbares Rauschen und Zellmuster. Jede Textur entsteht in zwei Durchgängen: erst Höhe (R) und Tönung (G) in halber
  // Gleitkommagenauigkeit, dann Neigung in Metern je Meter (RG), Höhe (B) und Tönung (A) als 8-Bit-Kachel. Weil Neigungen statt
  // fertiger Normalen gespeichert sind, mitteln die Verkleinerungsstufen in der Ferne sauber auf „glatt“ – nichts flimmert.
  const NOISE = `precision highp float; varying vec2 vUv; uniform float uKind;
    float h1(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    vec3 h3(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q, q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
    float pn(vec2 p, vec2 per, float sd){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
      return mix(mix(h1(mod(i,per)+sd), h1(mod(i+vec2(1,0),per)+sd), f.x), mix(h1(mod(i+vec2(0,1),per)+sd), h1(mod(i+vec2(1,1),per)+sd), f.x), f.y); }
    float fbm(vec2 uv, vec2 per, float sd, int oct){ float a = .5, s = 0., t = 0.; for (int o = 0; o < 8; o++) { if (o >= oct) break; s += a*pn(uv*per, per, sd); t += a; a *= .5; per *= 2.; sd += 17.; } return s/t; }
    // Bruchflächen: jede Zelle ist eine eigene, zufällig gekippte Ebene; w = Abstand zur Zellgrenze
    vec4 facet(vec2 p, vec2 per, float sd){ vec2 i = floor(p), f = fract(p); float d1 = 9., d2 = 9.; vec2 c = vec2(0.), r = vec2(0.);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x,y), id = mod(i+g, per); vec3 h = h3(id+sd); vec2 o = g+h.xy*.86+.07-f; float d = dot(o,o); if (d < d1) { d2 = d1; d1 = d; c = id; r = o; } else if (d < d2) d2 = d; }
      vec3 h = h3(c+sd+71.); return vec4(h.x + dot(r, h.yz-.5)*1.3, h.z, h1(c+sd+13.), sqrt(d2)-sqrt(d1)); }`;
  const HEIGHT = NOISE + `
    void main(){ vec2 uv = vUv; float h = 0., t = .5;
      if (uKind < .5) {            // Fels: waagrechte Bänke, darin gekippte Bruchflächen in drei Größen, feine Risse
        vec2 w = vec2(fbm(uv, vec2(5.), 3., 4), fbm(uv, vec2(5.), 9., 4))-.5, q = uv + w*.10;
        float y = q.y*7. + (fbm(uv, vec2(3.,2.), 21., 3)-.5)*1.1, id = mod(floor(y), 7.), fy = fract(y), bench = h1(vec2(id, 5.));
        float ledge = smoothstep(0., .10+.2*h1(vec2(id,8.)), fy)*(1.-.35*smoothstep(.7, 1., fy));
        vec4 a = facet(q*vec2(5.,9.), vec2(5.,9.), 1.), b = facet((q+w*.08)*vec2(13.,22.), vec2(13.,22.), 40.), c = facet((q+w*.05)*vec2(37.,54.), vec2(37.,54.), 90.);
        float g = fbm(uv, vec2(24.), 33., 5), kl = smoothstep(.46, .62, fbm(uv, vec2(9.), 61., 3)), ca = 1.-(1.-smoothstep(0., .03+.05*g, a.w))*kl, cb = 1.-(1.-smoothstep(0., .05, b.w))*(1.-kl*.5)*smoothstep(.4,.6,g);   // Klüfte nur streckenweise offen
        h = bench*.20 + ledge*.20 + a.x*.38 + b.x*.16 + c.x*.08 + (g-.5)*.14 - (1.-ca)*.10 - (1.-cb)*.05;
        t = .5 + (a.z-.5)*.34 + (b.z-.5)*.26 + (c.z-.5)*.24 + (g-.5)*.35 - (1.-ca)*.22 - (1.-cb)*.14 - (1.-ledge)*.22;
      } else if (uKind < 1.5) {    // Kies und Geröll: große, mittlere und feine Steine ineinander
        h = fbm(uv, vec2(48.), 7., 3)*.16; t = .25 + h;
        for (int k = 0; k < 3; k++) { float n = k == 0 ? 52. : k == 1 ? 25. : 11., s = 1./n, keep = k == 0 ? .92 : k == 1 ? .55 : .42; vec2 p = (uv + (vec2(pn(uv*n*2., vec2(n*2.), 4.), pn(uv*n*2., vec2(n*2.), 8.))-.5)*s*.35)*n;
          vec4 a = facet(p, vec2(n), 11.+float(k)*31.); if (a.z > keep) continue;
          float r = smoothstep(.02, .34, a.w), dome = r*(1.-.3*(1.-r)) * (k == 0 ? .30 : k == 1 ? .52 : .84) * (.72+.28*a.y) + (a.x-.5)*.07*r;
          if (dome > h) { h = dome; t = mix(.18, .30 + a.y*.62, smoothstep(.0, .22, a.w)) + (fbm(uv, vec2(90.), 3., 2)-.5)*.2; } }
      } else {                     // Grasnarbe: verfilzte Büschel, kurze Halme in wechselnder Richtung, Moos und Erde dazwischen
        vec2 w = vec2(fbm(uv, vec2(7.), 5., 3), fbm(uv, vec2(7.), 6., 3))-.5; float cl = fbm(uv+w*.05, vec2(22.), 12., 4);
        float s1 = pn((uv+w*.09).xy*vec2(150.,26.), vec2(150.,26.), 3.), s2 = pn((uv.yx+w*.09)*vec2(150.,26.), vec2(150.,26.), 5.), s3 = pn(vec2(uv.x+uv.y, uv.x-uv.y)*vec2(120.,24.)+w*9., vec2(120.,24.), 8.);
        float m = fbm(uv, vec2(9.), 44., 2); float s = mix(mix(s1, s2, smoothstep(.42,.58,m)), s3, smoothstep(.5,.6,cl)*.5);
        h = cl*.55 + s*.42; t = clamp((cl-.5)*1.5+.5, 0., 1.)*.55 + s*.45;
      }
      gl_FragColor = vec4(h, t, 0., 1.); }`;
  const SLOPE = `precision highp float; varying vec2 vUv; uniform sampler2D uH; uniform float uPx, uK;
    void main(){ vec2 c = texture2D(uH, vUv).rg; float l = texture2D(uH, vUv-vec2(uPx,0.)).r, r = texture2D(uH, vUv+vec2(uPx,0.)).r, d = texture2D(uH, vUv-vec2(0.,uPx)).r, u = texture2D(uH, vUv+vec2(0.,uPx)).r;
      gl_FragColor = vec4(clamp(vec2(r-l, u-d)*uK*.5+.5, 0., 1.), clamp(c, 0., 1.)); }`;
  let detail = null;
  // Fels / Kies / Grasnarbe; beim ersten Bedarf (ab „Hoch“), nach einem Verlust des Grafikkontexts erneut
  function detailTextures(R) {
    if (detail) return detail;
    const S = 1024, quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene(), cam = new THREE.Camera(); quad.frustumCulled = false; sc.add(quad);
    const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    const mH = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: HEIGHT, uniforms: { uKind: { value: 0 } }, depthTest: false, depthWrite: false });
    const mS = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: SLOPE, uniforms: { uH: { value: null }, uPx: { value: 1 / S }, uK: { value: 1 } }, depthTest: false, depthWrite: false });
    const wrap = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false };
    const tmp = new THREE.WebGLRenderTarget(S, S, { ...wrap, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    detail = ['rock', 'gravel', 'turf'].map(() => new THREE.WebGLRenderTarget(S, S, { ...wrap, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 }));
    const bake = () => {
      const old = R.getRenderTarget();
      detail.forEach((rt, k) => {
        quad.material = mH; mH.uniforms.uKind.value = k; R.setRenderTarget(tmp); R.render(sc, cam);
        quad.material = mS; mS.uniforms.uH.value = tmp.texture; mS.uniforms.uK.value = [9, 9, 7][k]; R.setRenderTarget(rt); R.render(sc, cam);
      });
      R.setRenderTarget(old);
    };
    bake(); R.domElement.addEventListener('webglcontextrestored', () => setTimeout(bake, 0));
    return detail;
  }

  // ---------------------------- Zweige und Rinde ----------------------------
  // Atlas 1024²: links oben Ast in der Aufsicht (u 0…0,5 · v 0,25…1), rechts daneben herabhängende Zweige (Oberkante = Ansatz),
  // unten Rinde (u 0…0,5 · v 0…0,25), dichtes Nadelgrün (0,5…0,75) und eine Schnittfläche mit Jahresringen (0,75…1).
  const AT = { bough: [0, 0.5, 0.254, 1], hang: [0.5, 1, 0.254, 1], bark: [0.01, 0.49, 0.008, 0.24], mass: [0.52, 0.73, 0.01, 0.24], ring: [0.755, 0.995, 0.004, 0.246] };
  const atlasCache = [];   // einmal berechnet; beim Kartenwechsel gibt GfxWorld nur den Grafikspeicher frei
  const branchAtlas = larch => atlasCache[+larch] || (atlasCache[+larch] = drawAtlas(larch));
  function drawAtlas(larch) {
    const S = 1024, c = Tex.mk(S), g = c.getContext('2d', { willReadFrequently: true }), r = mulberry32(larch ? 411 : 41);
    // Nadeln nach Helligkeit sammeln und je Ton in einem Zug zeichnen
    const NT = 7, paths = Array.from({ length: NT }, () => new Path2D()), tone = v => clamp(Math.floor(v * NT), 0, NT - 1), wood = new Path2D(), stem = new Path2D();
    const COL = larch ? v => `rgb(${58 + v * 84 | 0},${84 + v * 84 | 0},${36 + v * 44 | 0})` : v => `rgb(${24 + v * 74 | 0},${40 + v * 72 | 0},${29 + v * 48 | 0})`;
    const twig = (x0, y0, x1, y1, len0, light, tip) => {
      const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0); wood.moveTo(x0, y0); wood.lineTo(x1, y1);
      if (larch) {          // Lärche: Nadelbüschel an Kurztrieben, dazwischen Luft
        for (let s = 4; s < L; s += 7 + r() * 5) { const px = x0 + Math.cos(a) * s, py = y0 + Math.sin(a) * s; for (let k = 0; k < 11; k++) { const b = r() * TAU, l = 6 + r() * 7; const p = paths[tone(light * 0.55 + r() * 0.5)]; p.moveTo(px, py); p.lineTo(px + Math.cos(b) * l, py + Math.sin(b) * l); } }
        return;
      }
      for (let s = 0; s < L; s += 1.25) for (const sd of [-1, 1]) {
        const t = s / L, px = x0 + Math.cos(a) * s, py = y0 + Math.sin(a) * s, b = a + sd * (0.5 + r() * 0.55), l = len0 * (0.75 + r() * 0.5) * (1 - t * 0.35), p = paths[tone(light * 0.5 + t * tip * 0.35 + r() * 0.3)];
        p.moveTo(px, py); p.lineTo(px + Math.cos(b) * l, py + Math.sin(b) * l);
      }
    };
    // Ast in der Aufsicht: Achse von unten nach oben, wechselständige Seitenzweige mit Zweiglein
    { const CX = 256, BY = 758, TY = 14; stem.moveTo(CX, BY); stem.lineTo(CX, TY + 40);
      for (let y = BY - 20; y > TY + 10; y -= larch ? 21 : 19) {
        const s = (BY - y) / (BY - TY), hw = 236 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.20 + 0.80 * s)), 0.75);
        for (const sd of [-1, 1]) {
          if (r() < 0.07) continue;
          const l = hw * (0.62 + r() * 0.42), k = 0.52 + r() * 0.16, x1 = CX + sd * l, y1 = y - l * k, light = 0.12 + s * 0.35 + r() * 0.55;
          twig(CX, y, x1, y1, 7.5, light, 1);
          for (let f = 0.26; f < 0.95; f += 34 / Math.max(60, l)) for (const q of [-1, 1]) { if (r() < 0.24) continue; const bx = lerp(CX, x1, f), by = lerp(y, y1, f), sl = l * (0.42 - f * 0.26) * (0.7 + r() * 0.5), a = Math.atan2(y1 - y, x1 - CX) + q * (0.6 + r() * 0.25); twig(bx, by, bx + Math.cos(a) * sl, by + Math.sin(a) * sl, 6.6, light + 0.08, 1.2); }
        }
      }
      twig(CX, BY - 60, CX, TY, 10, 0.55, 1); }
    // Hängende Zweige („Vorhang“): Ansatz an der Oberkante, unterschiedlich lang, leicht schräg
    for (let x = 536; x < 1000; x += larch ? 26 : 17) {
      const e = 1 - Math.pow(Math.abs(x - 768) / 256, 3), l = (larch ? 250 : 470) * (0.45 + r() * 0.6) * (0.55 + 0.45 * e), dx = (r() - 0.5) * 36, light = 0.18 + r() * 0.45;
      twig(x, 4, x + dx, 4 + l, 9, light, 1.1);
      for (let f = 0.12; f < 0.86; f += 0.13) { const q = r() < 0.5 ? -1 : 1, bx = x + dx * f, by = 4 + l * f, sl = (24 + r() * 46) * (1 - f * 0.5); twig(bx, by, clamp(bx + q * sl * 0.45, 526, 1012), by + sl, 8, light, 1); }
    }
    g.lineCap = 'round'; g.lineWidth = 2.2; g.strokeStyle = 'rgb(62,46,32)'; g.stroke(wood); g.lineWidth = 7; g.strokeStyle = 'rgb(70,54,40)'; g.stroke(stem);
    g.lineWidth = larch ? 1.2 : 1.25; for (let i = 0; i < NT; i++) { g.strokeStyle = COL(i / (NT - 1)); g.stroke(paths[i]); }
    // Farbe unter die durchsichtigen Ränder legen (sonst dunkle Säume beim Verkleinern); unterer Streifen deckend
    const im = g.getImageData(0, 0, S, S), d = im.data, N1 = Tex.tileNoise(256, 8, 401, 4, 3), N2 = Tex.tileNoise(256, 40, 402, 3, 14), base = larch ? [88, 116, 54] : [42, 66, 38], Y0 = 766, nz = (N, x, y) => N[((y | 0) & 255) * 256 + ((x | 0) & 255)];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const p = (y * S + x) * 4;
      if (y < Y0) { const a = d[p + 3] / 255, k = Math.min(1, a * 1.5); for (let q = 0; q < 3; q++) d[p + q] = lerp(base[q], d[p + q], k); continue; }
      d[p + 3] = 255;
      if (x < 512) {        // Rinde: längliche Schuppen (Fichte rotbraun) bzw. tiefe Längsrisse (Lärche), Flechtenflecken
        const n = nz(N2, x * 0.5, y * (larch ? 0.32 : 0.75)), m = nz(N1, x * 0.5, y * 0.5), crack = smooth(0.52, 0.36, n), v = (0.62 + n * 0.62) * (1 - crack * 0.45), li = smooth(0.60, 0.72, m) * 0.55;
        const b = larch ? [150, 112, 90] : [136, 108, 88]; d[p] = lerp(b[0] * v, 142 * v, li); d[p + 1] = lerp(b[1] * v, 148 * v, li); d[p + 2] = lerp(b[2] * v, 124 * v, li);
      } else if (x < 768) { const n = nz(N2, x * 2.2, y * 1.1), v = 0.45 + n * 0.9; d[p] = base[0] * v; d[p + 1] = base[1] * v; d[p + 2] = base[2] * v; }
      else { const dx = (x - 896) / 124, dy = (y - 895) / 124, a = Math.atan2(dy, dx), q = Math.hypot(dx, dy) * (1 + 0.05 * Math.sin(a * 3 + 1)), ring = 0.5 + 0.5 * Math.sin(q * 62 + nz(N1, x, y) * 5), crack = smooth(0.05, 0.0, Math.abs(Math.sin(a * 2.5 + 0.7)) - 0.02) * smooth(0.1, 0.5, q) * 0.4, v = (0.72 + ring * 0.26 - crack) * (q > 0.93 ? 0.45 : 1); d[p] = 196 * v; d[p + 1] = 158 * v; d[p + 2] = 108 * v; }
    }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }

  // ------------------------------- Netzbauer --------------------------------
  function builder() {
    const pos = [], nor = [], col = [], uv = [];
    const V = (p, n, u, v, c) => { const l = 1 / (Math.hypot(n[0], n[1], n[2]) || 1); pos.push(p[0], p[1], p[2]); nor.push(n[0] * l, n[1] * l, n[2] * l); uv.push(u, v); col.push(c[0], c[1], c[2]); };
    const quad = (a, b, c, d) => { V(...a); V(...b); V(...c); V(...b); V(...d); V(...c); };
    return { V, quad, tri: (a, b, c) => { V(...a); V(...b); V(...c); },
      geo() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; } };
  }
  const mixUv = (R, u, v) => [lerp(R[0], R[1], u), lerp(R[2], R[3], v)];
  // Stamm mit Wurzelanlauf: Ringe von unten nach oben, die Rinde wiederholt sich gespiegelt
  function trunk(B, seg, rings, H, r0, tint, lean) {
    const P = (k, i) => { const t = i / rings, y = H * Math.pow(t, 1.25), a = k / seg * TAU, flare = 1 + 0.85 * Math.exp(-y * 2.6) * (0.75 + 0.45 * Math.sin(a * 3 + 1.3)), rr = lerp(r0, 0.008, Math.pow(t, 0.72)) * flare;
      const [u, v] = mixUv(AT.bark, k / seg, i % 2), s = 0.75 + 0.25 * smooth(0, 1.2, y); return [[Math.cos(a) * rr + lean * t * t, y - (i ? 0 : 0.15), Math.sin(a) * rr], [Math.cos(a), 0.08, Math.sin(a)], u, v, tint.map(x => x * s)]; };
    for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) B.quad(P(k, i), P(k, i + 1), P(k + 1, i), P(k + 1, i + 1));
  }
  // Nadelbaum. lod 0 = Nahbaum (gefaltete, gebogene Äste mit hängenden Zweigen), 1/2 = Bestand, 3 = ferner Bestand. type 0 Fichte, 1 Lärche.
  function conifer(type, lod) {
    const r = mulberry32((type ? 31 : 17) + lod * 5), B = builder(), H = type ? 9.0 : 9.6, R = type ? 2.05 : 2.35, near = lod === 0;
    const tk = [1, 1.12, 1.28, 1.5][lod], tint = (type ? [0.60, 0.66, 0.56] : [0.52, 0.60, 0.58]).map(x => x * tk), y0 = type ? 1.9 : lod < 2 ? 2.45 : 1.6, mul = (s, c = tint) => [c[0] * s, c[1] * s, c[2] * s];
    trunk(B, near ? 10 : 6, near ? 9 : 2, H * 0.985, type ? 0.2 : 0.23, type ? [0.62, 0.62, 0.62] : [0.50, 0.47, 0.46], 0.08);
    // dunkler, gezackter Kern gibt dem Baum Masse (nah nur schmal – dort tragen die Äste)
    const NC = [5, 5, 4, 3][lod], NS = [8, 7, 6, 5][lod], fat = [0.24, 0.40, 0.52, 0.62][lod] * (type ? 0.72 : 1);
    for (let i = 0; i < NC; i++) {
      const t = i / (NC - 1), h = lerp(3.0, 2.0, t) * (NC < 5 ? 1.2 : 1), yb = lerp(y0 + 0.25, H - 0.35 - h, t), rad = lerp(R * fat, 0.22, Math.pow(t, 0.85)), rot = r() * TAU, sh = (type ? 0.52 : 0.54) * (0.85 + r() * 0.3) * lerp(0.8, 1.2, t);
      const P = k => { const a = rot + k / NS * TAU, f = (k % 2 ? 0.62 : 1.1) * rad, [u, v] = mixUv(AT.mass, k % 2, 0); return [[Math.cos(a) * f, yb - (k % 2 ? 0 : 0.36), Math.sin(a) * f], [Math.cos(a), 0.5, Math.sin(a)], u, v, mul(sh * 0.95)]; };
      for (let k = 0; k < NS; k++) { const am = rot + (k + 0.5) / NS * TAU; B.tri(P(k), P(k + 1), [[0, yb + h, 0], [Math.cos(am), 0.9, Math.sin(am)], ...mixUv(AT.mass, 0.5, 1), mul(sh)]); }
    }
    // Äste: goldener Winkel, unten lang und hängend, zum Wipfel kurz und aufstrebend; Längen stark gestreut, einzelne Lücken
    const NB = Math.round((type ? [102, 61, 32, 21] : [176, 96, 46, 28])[lod]), NL = near ? 3 : lod === 1 ? 2 : 1;
    for (let i = 0; i < NB; i++) {
      const t = Math.pow(i / (NB - 1), 0.9), y = lerp(y0, H - 0.3, t) + (r() - 0.5) * 0.46, a = i * 2.39996 + (r() - 0.5) * 0.8, ca = Math.cos(a), sa = Math.sin(a), big = type || i % 3 ? 0.76 + r() * 0.44 : 0.50 + r() * 0.24;   // jeder dritte Ast kurz: Zwischenäste füllen die Lücken am Stamm
      const l = (R * Math.pow(1 - t, 0.80) * (0.70 + 0.30 * smooth(-0.02, 0.16, t)) + 0.30) * big, w = l * [0.36, 0.42, 0.56, 0.74][lod] * (1 + t * 0.4);
      const up = lerp(type ? 0.10 : 0.02, 0.80, t * t) + (r() - 0.5) * 0.18, dn = lerp(type ? -0.34 : -0.64, type ? -0.10 : -0.42, t), lift = type ? 0.10 : 0.30 * (1 - t);   // Fichte: Ast hängt durch, die Spitze hebt sich
      const sh = (0.74 + r() * 0.42) * lerp(0.72, 1.16, t), fold = (type ? 0.24 : 0.62) * w, roll = (r() - 0.5) * 0.9;   // jeder Ast um seine Achse gedreht: keine gleichlaufenden Teller
      const ax = s => [0.03 + l * s * (1 - 0.10 * t), y + l * (up * s + dn * s * s + lift * s * s * s)];
      const row = s => { const [o, yy] = ax(s), c = sh * lerp(type ? 0.42 : 0.60, 1.06, s), f = s < 0.01 ? 0.6 : 1, nr = type ? 0.35 + s * 0.6 : 0.55 + s * 0.55, ny = type ? 0.95 - s * 0.35 : 0.72 - s * 0.22;
        const P = q => { const [u, v] = mixUv(AT.bough, q * 0.5 + 0.5, lerp(0.02, 0.995, s)), e = Math.abs(q); return [[ca * o - sa * w * q * f, yy - fold * e * f + q * w * roll * s, sa * o + ca * w * q * f], [ca * nr - sa * q * 0.45, ny, sa * nr + ca * q * 0.45], u, v, mul(c * (e ? 1 : 0.86))]; };
        return near ? [P(-1), P(0), P(1)] : [P(-1), P(1)]; };
      let q0 = row(0); for (let k = 1; k <= NL; k++) { const q1 = row(k / NL); for (let j = 0; j < q0.length - 1; j++) B.quad(q0[j], q0[j + 1], q1[j], q1[j + 1]); q0 = q1; }
      // Vorhang aus herabhängenden Zweigen unter der Astachse: Tiefe auch aus flachem Blickwinkel
      if (lod < 2 && (near || i % 2 === 0) && t < 0.93) {
        const hang = Math.min(l * (type ? 0.42 : 0.66 * smooth(-0.22, 0.22, t)), 1.10) * (0.75 + r() * 0.5), nk = near ? 2 : 1, tw = (r() - 0.5) * 0.35;
        const P = (s, low) => { const [o, yy] = ax(s), [u, v] = mixUv(AT.hang, s, low ? 0.30 : 0.995); return [[ca * o - sa * tw * (low ? 0.35 : 0), yy - (low ? hang * (0.62 + 0.38 * Math.sin(s * 3)) : 0.03), sa * o + ca * tw * (low ? 0.35 : 0)], [ca * 0.6 - sa * 0.5, 0.55, sa * 0.6 + ca * 0.5], u, v, mul(sh * lerp(type ? 0.42 : 0.62, 0.98, s) * (low ? 0.92 : 0.80))]; };
        for (let k = 0; k < nk; k++) B.quad(P(0.08 + 0.9 * k / nk, 1), P(0.08 + 0.9 * (k + 1) / nk, 1), P(0.08 + 0.9 * k / nk, 0), P(0.08 + 0.9 * (k + 1) / nk, 0));
      }
    }
    // Wipfeltrieb: zwei gekreuzte, aufrechte Zweige
    if (lod < 3) for (const a of [0.4, 0.4 + Math.PI / 2]) { const ca = Math.cos(a), sa = Math.sin(a), w = 0.24, y = H - 0.75, c = mul(1.05), P = (q, v) => { const [uu, vv] = mixUv(AT.bough, q * 0.5 + 0.5, lerp(0.42, 0.995, v)); return [[ca * q * w + 0.08, y + v * 0.95, sa * q * w], [sa * 0.5 + ca * q * 0.6, 0.8, -ca * 0.5 + sa * q * 0.6], uu, vv, c]; }; B.quad(P(-1, 0), P(1, 0), P(-1, 1), P(1, 1)); }
    // dürre, abgestorbene Äste am unteren Stamm
    if (near) for (let i = 0; i < (type ? 9 : 12); i++) {
      const y = 0.55 + r() * (y0 + 0.5), a = r() * TAU, l = 0.35 + r() * 0.9, dy = -0.1 - r() * 0.35, ca = Math.cos(a), sa = Math.sin(a), w = 0.022, [u, v] = mixUv(AT.bark, 0.3, 0.4), c = [0.8, 0.82, 0.86];
      for (const m of [[-sa * w, 0, ca * w], [0, w, 0]]) B.tri([[m[0], y + m[1], m[2]], [ca, 0.6, sa], u, v, c], [[-m[0], y - m[1], -m[2]], [ca, 0.6, sa], u + 0.02, v, c], [[ca * l, y + dy * l, sa * l], [ca, 0.6, sa], u, v + 0.1, c]);
    }
    return B.geo();
  }

  // Baumstumpf und liegender Stamm (Rinden- und Schnittflächen aus dem Zweigatlas)
  function stump() {
    const B = builder(), n = 12, r = mulberry32(6), jag = Array.from({ length: n }, () => (r() - 0.5) * 0.05), P = (k, top) => { const a = k / n * TAU, f = top ? 0.25 : 0.27 + 0.13 * Math.pow(Math.max(0, Math.sin(a * 2.5 + 0.6)), 2), [u, v] = mixUv(AT.bark, k / n, top); return [[Math.cos(a) * f, top ? 0.36 + jag[k % n] : -0.12, Math.sin(a) * f], [Math.cos(a), 0.2, Math.sin(a)], u, v, top ? [0.95, 0.95, 0.95] : [0.6, 0.66, 0.55]]; };
    for (let k = 0; k < n; k++) { B.quad(P(k, 0), P(k, 1), P(k + 1, 0), P(k + 1, 1));
      const E = q => { const a = q / n * TAU, [u, v] = mixUv(AT.ring, 0.5 + Math.cos(a) * 0.49, 0.5 + Math.sin(a) * 0.49); return [[Math.cos(a) * 0.25, 0.36 + jag[q % n], Math.sin(a) * 0.25], [0, 1, 0], u, v, [0.72, 0.74, 0.76]]; };
      B.tri(E(k + 1), E(k), [[0, 0.36, 0], [0, 1, 0], ...mixUv(AT.ring, 0.5, 0.5), [0.72, 0.74, 0.76]]); }
    return B.geo();
  }
  function log() {
    const B = builder(), n = 9, m = 5, L = 3.6, r = mulberry32(8), P = (k, i) => { const a = k / n * TAU, t = i / m, f = lerp(0.2, 0.13, t) * (1 + 0.06 * Math.sin(i * 2.1 + k)), [u, v] = mixUv(AT.bark, k / n, i % 2), mo = smooth(0.2, 0.9, Math.sin(a)) * (0.5 + 0.5 * Math.sin(i * 1.7 + 1)); return [[(t - 0.5) * L, 0.13 + Math.sin(a) * f, Math.cos(a) * f + Math.sin(t * 5) * 0.05], [0, Math.sin(a), Math.cos(a)], u, v, [lerp(0.8, 0.5, mo), lerp(0.8, 0.85, mo), lerp(0.82, 0.38, mo)]]; };
    for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) B.quad(P(k, i), P(k, i + 1), P(k + 1, i), P(k + 1, i + 1));
    for (const e of [0, m]) for (let k = 0; k < n; k++) { const E = q => { const p = P(q, e)[0], a = q / n * TAU; return [p, [e ? 1 : -1, 0, 0], ...mixUv(AT.ring, 0.5 + Math.cos(a) * 0.49, 0.5 + Math.sin(a) * 0.49), [0.7, 0.68, 0.66]]; }; B.tri(E(k), E(k + 1), [[(e ? 0.5 : -0.5) * L, 0.13, Math.sin(e / m * 5) * 0.05], [e ? 1 : -1, 0, 0], ...mixUv(AT.ring, 0.5, 0.5), [0.7, 0.68, 0.66]]); }
    for (let i = 0; i < 7; i++) { const x = (r() - 0.4) * L * 0.8, a = r() * 2.6 + 0.3, l = 0.2 + r() * 0.5, [u, v] = mixUv(AT.bark, 0.3, 0.4), c = [0.75, 0.76, 0.8]; B.tri([[x - 0.025, 0.13, 0], [0, 1, 0.3], u, v, c], [[x + 0.025, 0.13, 0], [0, 1, 0.3], u + 0.02, v, c], [[x + 0.15 * l, 0.13 + Math.sin(a) * l, Math.cos(a) * l], [0, 1, 0.3], u, v + 0.1, c]); }
    return B.geo();
  }
  // Farn: Wedel im Trichter, jedes Fiederpaar eigene Flächen; Eckenfarbe trägt den Verlauf (innen dunkel, Spitzen hell)
  function fern() {
    const B = builder(), r = mulberry32(12);
    for (let f = 0; f < 8; f++) {
      const a = f / 8 * TAU + (r() - 0.5) * 0.5, ca = Math.cos(a), sa = Math.sin(a), L = 0.62 + r() * 0.3, hh = 0.46 + r() * 0.16, sh = 0.8 + r() * 0.4, ax = t => [ca * L * t, hh * Math.sin(t * 2.2) * (1 - 0.12 * t), sa * L * t];
      for (let k = 1; k <= 9; k++) { const t = k / 10, p = ax(t), q = ax(t + 0.085), w = 0.20 * Math.sin(Math.PI * Math.pow(1 - t, 0.72)) + 0.015, c = lerp(0.55, 1.15, t) * sh;
        for (const s of [-1, 1]) B.tri([p, [ca * 0.4, 1, sa * 0.4], 0, t, [c * 0.7, c * 0.7, c * 0.7]], [q, [ca * 0.4, 1, sa * 0.4], 0, t, [c * 0.7, c * 0.7, c * 0.7]], [[p[0] + ca * 0.09 - sa * w * s, p[1] - 0.04, p[2] + sa * 0.09 + ca * w * s], [ca * 0.4 - sa * s * 0.4, 1, sa * 0.4 + ca * s * 0.4], 1, t, [c, c, c]]); }
    }
    return B.geo();
  }
  // Zwergstrauch (Heidelbeere, Alpenrose): flache Kuppel aus vielen kleinen Blättern; uv.x > 0,5 = Blüte oder Beere
  function shrub() {
    const B = builder(), r = mulberry32(14);
    for (let i = 0; i < 74; i++) {
      const a = i * 2.39996, q = Math.sqrt((i + 0.5) / 74), rr = 0.46 * q * (0.85 + r() * 0.3), y = 0.30 * (1 - q * q * 0.75) * (0.7 + r() * 0.5), x = Math.cos(a) * rr, z = Math.sin(a) * rr, b = r() * TAU, l = 0.055 + r() * 0.035, w = l * 0.52, c = lerp(0.55, 1.2, y / 0.36) * (0.75 + r() * 0.5), n = [Math.cos(a) * q * 0.9, 1, Math.sin(a) * q * 0.9], cb = Math.cos(b), sb = Math.sin(b), k = i % 6 === 0 ? 1 : 0;
      B.quad([[x - cb * l, y - 0.03, z - sb * l], n, k, 0, [c, c, c]], [[x - sb * w, y, z + cb * w], n, k, 0.5, [c, c, c]], [[x + sb * w, y, z - cb * w], n, k, 0.5, [c, c, c]], [[x + cb * l, y + 0.03, z + sb * l], n, k, 1, [c, c, c]]);
    }
    return B.geo();
  }

  // ------------------------------ Felsbrocken -------------------------------
  // Eine Kugel, von zufälligen Ebenen beschnitten: ebene Bruchflächen mit scharfen, leicht ausgebrochenen Kanten. var = Spielart.
  function rock(detailN, vari) {
    const g = new THREE.IcosahedronGeometry(1, detailN), p = g.attributes.position, N = Terrain.noise, r = mulberry32(300 + vari * 7), planes = [];
    for (let i = 0; i < 15; i++) { const z = 1 - 2 * (i + 0.5) / 15 + (r() - 0.5) * 0.2, a = i * 2.39996 + r() * 0.9, q = Math.sqrt(Math.max(0, 1 - z * z)); planes.push([Math.cos(a) * q, z, Math.sin(a) * q, 0.70 + r() * 0.24]); }
    const lay = [0.10, 0.02, 0.06][vari % 3];
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l; let f = 1.12;
      for (const q of planes) { const d = x * q[0] + y * q[1] + z * q[2]; if (d > 0.05) f = Math.min(f, q[3] / d); }
      f *= 1 + 0.05 * N.n2(x * 2.1 + y + vari * 9, z * 2.1 - y) + 0.03 * N.n2(x * 6 + 7, z * 6 + y * 5) + lay * (Math.abs(((y * f * 3.1 + 50 + x * 0.4) % 1) - 0.5) - 0.25);   // geschichtete Spielarten tragen feine Bänke
      p.setXYZ(i, x * f, Math.max(y * f * 0.8, -0.5), z * f);
    }
    g.computeVertexNormals();
    const n = g.attributes.normal, acc = {}, cols = [], key = i => p.getX(i).toFixed(3) + p.getY(i).toFixed(3) + p.getZ(i).toFixed(3);
    for (let i = 0; i < p.count; i++) { const a = acc[key(i)] || (acc[key(i)] = [0, 0, 0]); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); }
    for (let i = 0; i < p.count; i++) {
      const a = acc[key(i)], l = 1 / Math.hypot(a[0], a[1], a[2]), k = detailN > 2 ? 0.75 : 0.5, nx = lerp(n.getX(i), a[0] * l, k), ny = lerp(n.getY(i), a[1] * l, k), nz = lerp(n.getZ(i), a[2] * l, k), nl = 1 / Math.hypot(nx, ny, nz);
      n.setXYZ(i, nx * nl, ny * nl, nz * nl);
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), v = 0.21 + 0.07 * N.n2(x * 2.3 + vari, z * 2.3 + y * 1.7) + 0.04 * N.n2(x * 6, z * 6 + y * 5), moss = smooth(0.35, 0.8, a[1] * l + 0.5 * N.n2(x * 1.7 + 9, z * 1.7)) * 0.6, dk = y < -0.15 ? 0.7 : 1;
      cols.push(lerp(v * 1.03, 0.070, moss) * dk, lerp(v, 0.095, moss) * dk, lerp(v * 0.94, 0.032, moss) * dk);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); return g;
  }
  return { detailTextures, branchAtlas, conifer, stump, log, fern, shrub, rock, AT };
})();
