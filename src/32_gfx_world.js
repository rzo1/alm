// ---------------------------------------------------------------------------
// RENDERING – WELT: prozedurale Texturen (PBR: Farbe, Normalen, Rauheit, Verdeckung), Gelände, Bach, Gras, Blumen, Wald, Felsen
// ---------------------------------------------------------------------------
const Tex = (() => {
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };
  function tex(c, srgb = true) {
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  // kachelbares Wertrauschen (perY ≠ period ergibt gestreckte Strukturen, z. B. Holzfasern)
  function tileNoise(size, period, seed, oct, perY) {
    const out = new Float32Array(size * size), rnd = mulberry32(seed);
    let amp = 1, tot = 0, per = period, pey = perY || period;
    for (let o = 0; o < oct; o++) {
      const lat = new Float32Array(per * pey); for (let i = 0; i < lat.length; i++) lat[i] = rnd();
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const fx = x / size * per, fy = y / size * pey, ix = Math.floor(fx), iy = Math.floor(fy);
        let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const a = lat[(iy % pey) * per + ix % per], b = lat[(iy % pey) * per + (ix + 1) % per], c = lat[((iy + 1) % pey) * per + ix % per], d = lat[((iy + 1) % pey) * per + (ix + 1) % per];
        out[y * size + x] += amp * lerp(lerp(a, b, u), lerp(c, d, u), v);
      }
      tot += amp; amp *= 0.5; per *= 2; pey *= 2;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  }
  function noiseTex() {
    const S = 256, c = mk(S), g = c.getContext('2d'), im = g.createImageData(S, S);
    const a = tileNoise(S, 4, 11, 5), b = tileNoise(S, 8, 23, 5), d = tileNoise(S, 32, 37, 3);
    const st = v => clamp((v - 0.5) * 1.9 + 0.5, 0, 1) * 255;
    for (let i = 0; i < S * S; i++) { im.data[i * 4] = st(a[i]); im.data[i * 4 + 1] = st(b[i]); im.data[i * 4 + 2] = st(d[i]); im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); return tex(c, false);
  }
  // --- einfache Farbtexturen (weiterhin von der Oberfläche benutzt) ---
  function wood() {
    const S = 256, c = mk(S), g = c.getContext('2d'), r = mulberry32(5);
    g.fillStyle = '#d8d0c4'; g.fillRect(0, 0, S, S);
    for (let row = 0; row < 8; row++) {
      const y = row * 32, v = 200 + r() * 45;
      g.fillStyle = `rgb(${v},${v - 6},${v - 14})`; g.fillRect(0, y, S, 32);
      for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,40,20' : '255,250,240'},${0.05 + r() * 0.12})`; g.fillRect(r() * S, y + 2 + r() * 28, 30 + r() * 120, 1 + r() * 1.5); }
      if (r() < 0.7) { const kx = r() * S, ky = y + 10 + r() * 12; g.fillStyle = 'rgba(70,45,25,0.45)'; g.beginPath(); g.ellipse(kx, ky, 5, 3, 0, 0, TAU); g.fill(); }
      const gr = g.createLinearGradient(0, y, 0, y + 32); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.25, 'rgba(255,255,255,0)'); gr.addColorStop(0.8, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = gr; g.fillRect(0, y, S, 32);
    }
    return c;
  }
  // --- PBR-Texturen aus der Grafikkarte: je Oberfläche beschreibt eine GLSL-Funktion surf() Farbe, Höhe und Rauheit einer Kachel.
  //     Daraus entstehen ZWEI gepackte Karten:  map = Farbe (sRGB, Fugenverdeckung eingebacken) + Höhe im Alphakanal,
  //     normal = Normale x/y (R, G) + Rauheit (B) + Verdeckung (A). Die Normale-z rechnet der Shader (siehe std() in 34_models.js).
  //     Gerechnet wird erst mit der gewählten Grafikstufe (bakeAll) – darum kosten auch 2048er-Kacheln beim Start fast nichts.
  const SURF_LIB = `
    precision highp float; precision highp int;
    varying vec2 vUv; uniform float uMode; uniform sampler2D tR;
    // Zufall aus einer 256er-Tabelle statt gerechneter Streuwerte: hält das Übersetzen der Shader kurz
    vec3 h3(ivec2 c, int s){ return texelFetch(tR, (c + ivec2(s*37 + (c.y>>8)*19, s*91 + (c.x>>8)*57)) & 255, 0).rgb; }
    ivec2 wr(ivec2 c, ivec2 n){ return ((c%n)+n)%n; }
    // kachelbares Gradientenrauschen, n = Zellen je Kachel; Ergebnis etwa −1 … 1
    float gn(vec2 p, ivec2 n, int s){ vec2 q = p*vec2(n), i = floor(q), f = q-i; ivec2 c = ivec2(i); vec2 u = f*f*f*(f*(f*6.-15.)+10.);
      #define GG(o) dot(h3(wr(c+ivec2(o), n), s).xy*2.-1., f-vec2(o))
      return 1.7*mix(mix(GG(vec2(0,0)), GG(vec2(1,0)), u.x), mix(GG(vec2(0,1)), GG(vec2(1,1)), u.x), u.y); }
    float fb(vec2 p, ivec2 n, int s, int o){ float a = 0.55, r = 0.; for (int i = 0; i < o; i++) { r += a*gn(p, n, s+i); n *= 2; a *= 0.5; } return r; }
    float S(float a, float b, float x){ return smoothstep(a, b, x); }
    // Zellen mit kantiger Metrik (Steine, Splitter): x = Fugenabstand, yz = Lage im Stein, w = Zelle; id = Zellnummer
    vec4 cells(vec2 p, ivec2 n, int s, float jit, float pw, out ivec2 id){
      vec2 q = p*vec2(n), i = floor(q); float a = 9., b = 9., c3 = 9.; vec2 loc = vec2(0.); id = ivec2(0);
      for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
        ivec2 c = ivec2(i)+ivec2(x, y), w = wr(c, n); vec3 r = h3(w, s), r2 = h3(w, s+7);
        vec2 d = q-vec2(c)-0.5-(r.xy-0.5)*jit - vec2(float(w.y&1)*0.5, 0.); float t = (r2.y-0.5)*0.35; d = mat2(cos(t), sin(t), -sin(t), cos(t))*d;
        vec2 e = abs(d)*mix(vec2(1.0, 1.0), vec2(0.78, 1.18), r2.x); float l = pow(pow(e.x, pw)+pow(e.y, pw), 1./pw) - (r.z-0.5)*0.22;
        if (l < a) { c3 = b; b = a; a = l; loc = d; id = w; } else if (l < b) { c3 = b; b = l; } else if (l < c3) c3 = l;
      }
      float e1 = b-a, e2 = c3-a; return vec4(min(e1, mix(e1, e2, 0.35)), loc, a); }
  `;
  const WOOD_SRC = `
    float bandY(int k){ return float(k) + (h3(ivec2(0, wr(ivec2(0, k), ivec2(1, ROWS)).y), 3).x-0.5)*0.5; }
    void surf(vec2 p, out vec3 c, out float h, out float r){
      float y = p.y*float(ROWS) + gn(p, ivec2(6, ROWS), 5)*0.035, edge = 1., ly, u = p.x; int k = int(floor(y)); 
      if (y < bandY(k)) k--; else if (y >= bandY(k+1)) k++;
      float lo = bandY(k), hi = bandY(k+1); ly = (y-lo)/(hi-lo); int row = wr(ivec2(0, k), ivec2(1, ROWS)).y; vec3 R = h3(ivec2(1, row), 7), R2 = h3(ivec2(2, row), 8);
      int bd = 0; float nail = 0.;
      #ifdef WOODPL
        // zwei Stöße je Bohlenreihe und Kachel, daneben je zwei Nägel
        float t = fract(u - R.x), sp = 0.40 + R.y*0.2, jd = min(min(t, 1.-t), abs(t-sp)); bd = t < sp ? 1 : 0;
        edge = min(S(0.0, 0.055, min(ly, 1.-ly)*(hi-lo)), S(0.0003, 0.0011, jd));
        nail = S(0.0014, 0.0008, length(vec2(jd-0.007, min(abs(ly-0.25), abs(ly-0.75))*(hi-lo)/float(ROWS))));
        vec3 B = h3(ivec2(3+bd, row), 9); R = fract(R+B); R2 = fract(R2+B.zxy);
      #endif
      // Äste lenken die Jahrringe um
      float g = (ly-0.5)*(0.75+R.y*0.9) + (R.z-0.5)*1.3, kn = 0., kr = 0.;
      for (int i = 0; i < 3; i++) { vec3 K = h3(ivec2(20+i+bd*5, row), 10); float kx = fract(u-K.x+0.5)-0.5, ky = ly-0.15-K.y*0.7, rs = 0.0022+0.0055*K.z*K.z;
        vec2 e = vec2(kx/rs, ky*(hi-lo)/float(ROWS)/(rs*0.75)); float l = length(e+gn(p, ivec2(150), 13)*0.22), on = step(0.30, K.z);
        g += on*sign(ky)*0.16*(0.4+K.z)*exp(-e.x*e.x*0.045-e.y*e.y*0.10); float q = on*S(1.15, 0.75, l); if (q > kn) { kn = q; kr = l; } }
      float fib = fb(p, ivec2(16, 420), 31, 3), fin = gn(p, ivec2(40, 900), 35), cloud = fb(p, ivec2(5, 7), 41, 4);
      float wob = fb(p, ivec2(5, ROWS*2), 21, 4), v = g + wob*0.16; float ring = fract(v*(9.+R.x*9.) + fib*0.10); ring = S(0., 0.72, ring)*S(1., 0.86, ring);
      // Trockenrisse folgen der Faser
      float ca = gn(vec2(p.x, p.y+wob*0.002), ivec2(7, 130), 51), crack = S(0.030, 0.006, abs(ca))*S(0.12, 0.42, gn(p, ivec2(9, 44), 55)+R2.x*0.25-0.1);
      crack = max(crack, kn*S(0.10, 0.02, abs(fract((kr+v*0.4)*1.7)-0.5))*0.6);
      h = 0.62 + (R.x-0.5)*0.20 - ring*0.045 + fib*0.075 + fin*0.035 + gn(p, ivec2(26, ROWS), 61)*0.06 + kn*0.07 - crack*0.35; h = mix(0.05, h, edge); h -= nail*0.12;
      vec3 honey = mix(vec3(0.90,0.80,0.68), vec3(0.80,0.67,0.54), R.z), grau = mix(vec3(0.80,0.785,0.76), vec3(0.69,0.68,0.67), R2.y);
      c = mix(honey, grau, clamp(0.30 + cloud*0.55 + (R2.z-0.5)*0.7, 0., 1.)); c *= 0.92 + 0.28*R2.x;
      c *= mix(vec3(1.05), vec3(0.76,0.69,0.62), ring*0.55); c *= 1. + fib*0.26 + fin*0.10;
      c = mix(c, vec3(0.42,0.29,0.19)*(0.85+0.35*S(0.3, 0.9, fract(kr*2.6))), kn*0.72); c *= 1.-crack*0.55; c *= mix(0.30, 1., edge);
      c = mix(c, vec3(0.27,0.25,0.24), nail*0.85);
      #ifdef WOODPL
        c *= 1. + 0.10*S(0.75, 0.97, ly)*edge - 0.14*S(0.22, 0.0, ly); // oben ausgeblichene, unten dunkle Kante
      #endif
      r = 0.80 + fib*0.12 + ring*0.05 + crack*0.1; 
    }`;
  // S = Kachelgröße je Stufe [niedrig, mittel, hoch, ultra], m = Kantenlänge der Kachel in Metern, d = Reliefhöhe in Metern (0…1 in h),
  // rep = Wiederholung gegenüber den Baukasten-UV (0,39 je Meter); ao = Stärke der Fugenverdeckung
  const SURFACES = {
    // Lesesteinmauer: lagig gesetzte, unregelmäßige Bruchsteine, Zwickel in den Lücken, zurückliegender Kalkmörtel
    stone: { S: [512, 1024, 2048, 2048], m: 5.13, d: 0.075, rep: 0.5, ao: 1.5, src: `
      void surf(vec2 p, out vec3 c, out float h, out float r){
        float w1 = fb(p, ivec2(9), 11, 3), w2 = fb(p, ivec2(9), 21, 3), grain = fb(p, ivec2(150), 31, 3), mid = fb(p, ivec2(34), 41, 4);
        vec2 q = p + vec2(w1, w2)*0.012 + vec2(gn(p, ivec2(60), 51), gn(p, ivec2(60), 52))*0.0016;
        ivec2 id, i2; vec4 A = cells(q, ivec2(13, 22), 3, 0.72, 3.2, id); vec3 k = h3(id, 61), k2 = h3(id, 62);
        float gap = 0.055 + 0.05*S(-0.3, 0.5, w1) + mid*0.02, body = S(gap, gap+0.15+0.10*k.y, A.x);
        vec4 Z = cells(q+0.013, ivec2(52, 80), 5, 0.8, 2.6, i2); vec3 z = h3(i2, 63);
        float zw = S(0.09, 0.3, Z.x)*S(0.0, 0.03, gap+0.045-A.x)*step(0.42, z.x)*S(-0.1, 0.25, w2+0.15);
        // Bruchflächen: je Stein leicht verkippt, mit Spaltkanten und ausgeschlagenen Ecken
        float ledge = abs(fract(dot(A.yz, normalize(k.xy-0.5+0.01))*2.2 + mid*0.55 + k.z)-0.5), chip = S(0.25, 0.7, fb(p, ivec2(26), 71, 3)*1.6);
        float face = 0.60 + 0.24*k.z + dot(A.yz, k2.xy-0.5)*0.42 + mid*0.16 + (ledge-0.25)*0.12 - chip*0.10 + grain*0.045;
        float mort = 0.20 + mid*0.07 + grain*0.07 + S(0.5, 0.0, abs(w2))*0.02;
        h = mix(mort, face, body); h = max(h, mix(mort, 0.42+z.y*0.12+grain*0.05, zw));
        // Farben: grauer Kalk, warmer Dolomit, vereinzelt Rost und dunkler Schiefer
        vec3 lime = mix(vec3(0.70,0.705,0.70), vec3(0.79,0.765,0.71), k.x);
        lime = mix(lime, vec3(0.74,0.65,0.53), S(0.80, 0.95, k2.z)*0.75); lime = mix(lime, vec3(0.50,0.53,0.56), S(0.80, 0.9, k2.y)*0.8);
        lime *= 0.95 + 0.25*k.y; lime *= 1. + mid*0.26 + grain*0.16; lime = mix(lime, vec3(0.90,0.885,0.84), S(0.16, 0.05, abs(gn(q*1.0+k2.xy*0., ivec2(11, 17), 81)+mid*0.35))*S(0.55, 0.8, k2.x)*0.30);
        lime = mix(lime, vec3(0.72,0.56,0.38), S(0.12, 0.55, fb(p, ivec2(17), 83, 3))*0.28*k.z);
        float lich = S(0.30, 0.42, fb(p, ivec2(40), 91, 3)+w2*0.35); lime = mix(lime, vec3(0.86,0.86,0.80), lich*0.45*body);
        vec3 mo = vec3(0.76,0.725,0.66)*(0.88 + mid*0.22 + grain*0.30);
        c = mix(mo, lime, S(0.15, 0.7, body)); c = mix(c, mix(vec3(0.60,0.60,0.60), vec3(0.74,0.69,0.61), z.z)*(0.95+grain*0.2), zw);
        c *= 1. - 0.30*S(0.09, 0.0, abs(A.x-gap-0.015))*(1.-zw);
        r = mix(0.98, 0.80+0.10*k.x+grain*0.08, body);
      }` },
    // Bretterwand/Blockbalken: ungleich breite, gestoßene Lärchenbohlen, Fladermaserung um Äste, Trockenrisse
    wood: { S: [512, 1024, 2048, 2048], m: 5.13, d: 0.03, rep: 0.5, ao: 1.3, src: `
      #define ROWS 22
      #define WOODPL
` + WOOD_SRC },
    // Balken und schmale Teile: dieselbe Faser ohne Bretterfugen
    timber: { S: [512, 512, 1024, 2048], m: 5.13, d: 0.022, rep: 0.5, ao: 1.1, src: `
      #define ROWS 16
` + WOOD_SRC },
    // Handgespaltene Lärchenschindeln: v läuft zur Traufe; unterschiedlich lange, schräge, gerissene Brettchen
    shingle: { S: [512, 1024, 2048, 2048], m: 5.13, d: 0.055, rep: 0.5, ao: 1.7, src: `
      #define RN 26
      #define CN 38
      float edgeAt(int r, int k){ return float(k) + (h3(wr(ivec2(k, r), ivec2(CN, RN)), 3).x-0.5)*0.72; }
      // liefert Schindel der Reihe r an Stelle x: xy = Abstand zu den Seiten, z = Unterkante, id
      vec3 shin(float x, int r, float ly, out ivec2 id){
        float q = x*float(CN) + h3(ivec2(0, wr(ivec2(0, r), ivec2(1, RN)).y), 5).x*0.9 + (ly-0.5)*0.0; int k = int(floor(q));
        if (q < edgeAt(r, k)) k--; else if (q >= edgeAt(r, k+1)) k++;
        id = wr(ivec2(k, r), ivec2(CN, RN)); vec3 h = h3(id, 9); float a = q-edgeAt(r, k), b = edgeAt(r, k+1)-q;
        float sl = (h.x-0.5)*0.16*(ly-0.4); return vec3(a+sl, b-sl*0.7, 0.93 + 0.30*h.y*h.y*h.y + (h.x-0.5)*0.09*(a-b) + (h.z>0.86?-0.13:0.)); }
      void surf(vec2 p, out vec3 c, out float h, out float r){
        float wx = gn(p, ivec2(18, 9), 11)*0.0009, y = p.y*float(RN), fr = fract(y); int row = int(floor(y)); ivec2 id;
        float fib = fb(p, ivec2(420, 14), 21, 3), fin = gn(p, ivec2(900, 60), 25), cloud = fb(p, ivec2(7), 31, 4), rag = gn(p, ivec2(330, 3), 41)*0.05 + gn(p, ivec2(120, 5), 42)*0.035;
        // obere Reihe überdeckt die untere, solange ihre Unterkante noch nicht erreicht ist
        vec3 s = shin(p.x+wx, row-1, fr+1., id); float ly = fr+1.;
        float over = s.z + rag - ly; if (over < 0.) { s = shin(p.x+wx, row, fr, id); ly = fr; over = s.z + rag - ly;
          if (over < 0.) { s = shin(p.x+wx, row+1, fr-1., id); ly = max(fr-1., -0.1); over = 1.; } }
        vec3 k = h3(id, 51), k2 = h3(id, 52); float e = min(s.x, s.y), gap = S(0.012, 0.07+0.03*k.x, e);
        float x0 = s.x/(s.x+s.y), crack = k.y > 0.55 ? S(0.022, 0.004, abs(x0-0.25-k.z*0.5+fib*0.03+gn(p, ivec2(60, 40), 61)*0.03))*S(0.45-0.3*k2.x, 0.75, ly) : 0.;
        float cup = (x0-0.5)*(k.x-0.5)*0.22 + (x0-0.5)*(x0-0.5)*(k2.x-0.4)*0.5;
        h = 0.18 + 0.52*clamp(ly, 0., 1.25) + k.z*0.12 + cup + fib*0.075 + fin*0.02; h = mix(0.12, h, gap); h -= crack*0.22;
        float sha = S(-0.02, 0.24+0.1*k2.z, ly);
        vec3 grey = mix(vec3(0.70,0.695,0.68), vec3(0.80,0.775,0.735), k.x), warm = mix(vec3(0.76,0.63,0.49), vec3(0.62,0.50,0.40), k2.x);
        c = mix(grey, warm, clamp(S(0.45, 1.0, k.z)*0.8 + (1.-S(0.05, 0.5, ly))*0.45 + cloud*0.25, 0., 1.));
        c *= 0.88 + 0.32*k2.y; c *= 1. + fib*0.42 + fin*0.12; c *= mix(0.42, 1., gap)*mix(0.50, 1., sha)*(1.-crack*0.6);
        c = mix(c, c*vec3(0.62,0.60,0.60), S(0.05, 0.5, cloud+k.x*0.3-0.1)*0.45);
        c *= 1. + 0.20*S(0.10, 0.0, over)*gap; r = 0.86 + fib*0.12 + k.x*0.06;
      }` },
    // Kalkputz: aufgezogene, verriebene Fläche mit Korn, Kellenschlag, Haarrissen und Ausbesserungen
    plaster: { S: [512, 512, 1024, 1024], m: 5.13, d: 0.02, rep: 0.5, ao: 0.9, src: `
      void surf(vec2 p, out vec3 c, out float h, out float r){
        float tro = fb(p+vec2(fb(p, ivec2(5), 3, 2))*0.03, ivec2(16, 22), 11, 4), grain = fb(p, ivec2(170), 21, 2), cl = fb(p, ivec2(4), 31, 5);
        float pit = S(0.62, 0.85, gn(p, ivec2(150), 41)*1.2), cr = S(0.012, 0.002, abs(fb(p, ivec2(5), 51, 5)))*S(0.05, 0.35, fb(p, ivec2(4), 61, 2));
        h = 0.55 + tro*0.42 + grain*0.20 - pit*0.18 - cr*0.35;
        float patch_ = S(0.22, 0.27, fb(p, ivec2(4), 71, 3)); h += patch_*0.06;
        c = mix(vec3(0.905,0.895,0.875), vec3(0.95,0.945,0.93), S(-0.3, 0.3, cl+tro*0.3)); c = mix(c, vec3(0.86,0.83,0.77), S(0.05, 0.5, fb(p, ivec2(6), 81, 4))*0.5);
        c *= 1. + grain*0.07 + tro*0.05 - pit*0.05 - cr*0.22 + patch_*0.025; r = 0.93 - tro*0.06;
      }` },
    // Gewachsener Fels: Bankung, Klüfte und Abbruchkanten
    rock: { S: [512, 512, 1024, 1024], m: 5.13, d: 0.16, rep: 0.5, ao: 1.3, src: `
      void surf(vec2 p, out vec3 c, out float h, out float r){
        vec2 w = vec2(fb(p, ivec2(4), 3, 4), fb(p, ivec2(4), 5, 4)); ivec2 id, i2;
        vec4 A = cells(p+w*0.05, ivec2(6, 11), 13, 0.9, 2.2, id), B = cells(p+w*0.035, ivec2(19, 31), 17, 0.9, 1.8, i2); vec3 k = h3(id, 21), k2 = h3(i2, 22);
        float g = fb(p, ivec2(60), 31, 5), cl = fb(p, ivec2(7), 41, 5);
        h = 0.5 + (k.z-0.5)*0.34 + dot(A.yz, k.xy-0.5)*0.55 + (k2.z-0.5)*0.12 + dot(B.yz, k2.xy-0.5)*0.28 + g*0.16 + cl*0.12;
        float cr = S(0.05, 0.0, A.x)*S(-0.25, 0.3, cl+0.1), c2 = S(0.05, 0.0, B.x)*S(0.05, 0.4, w.x+0.15); h -= cr*0.22 + c2*0.10;
        c = mix(vec3(0.80,0.80,0.79), vec3(0.93,0.905,0.86), S(-0.4, 0.4, cl)+(k.x-0.5)*0.3); c *= 0.92 + 0.13*k2.y + g*0.26;
        c = mix(c, vec3(0.80,0.67,0.50), S(0.15, 0.55, fb(p+w*0.02, ivec2(9, 5), 51, 4))*0.45); c = mix(c, vec3(0.50,0.52,0.52), S(0.2, 0.6, fb(p, ivec2(16, 5), 61, 4))*0.45);
        c *= 1. - cr*0.40 - c2*0.25; r = 0.88 + g*0.12;
      }` },
    // Handgewebtes Leinen/Loden: Kette und Schuss mit ungleich dicken Fäden
    cloth: { S: [256, 256, 512, 512], m: 0.64, d: 0.0016, rep: 4, ao: 0.5, src: `
      void surf(vec2 p, out vec3 c, out float h, out float r){
        vec2 q = p*64. + vec2(gn(p, ivec2(9), 3), gn(p, ivec2(9), 4))*0.35, i = floor(q), f = q-i-0.5; ivec2 ic = wr(ivec2(i), ivec2(64)); bool warp = ((ic.x+ic.y)&1) == 0;
        float th = warp ? h3(ivec2(ic.x, 0), 11).x : h3(ivec2(0, ic.y), 12).x, a = warp ? f.x : f.y, b = warp ? f.y : f.x;
        float fz = fb(p, ivec2(80), 21, 2), wide = 0.40 + 0.10*th, d = clamp(1.-a*a/(wide*wide), 0., 1.);
        h = 0.25 + 0.6*sqrt(d)*(1.-b*b*1.3) + fz*0.10; float slub = fb(p, ivec2(6), 31, 3);
        c = vec3(0.935 + (th-0.5)*0.09 + slub*0.06 + fz*0.05)*(0.86 + 0.14*S(0.2, 0.7, h)); r = 0.95;
      }` },
    // Kurzhaar: überlappende Strähnen in Strichrichtung
    fur: { S: [256, 256, 512, 512], m: 0.21, d: 0.0032, rep: 12, ao: 0.6, src: `
      void surf(vec2 p, out vec3 c, out float h, out float r){
        float w = gn(p, ivec2(5, 4), 3)*0.03 + gn(p, ivec2(11, 7), 4)*0.012; vec2 q = vec2(p.x+w, p.y);
        float a = gn(q, ivec2(90, 9), 11), b = gn(q, ivec2(170, 16), 12), d = gn(q, ivec2(44, 7), 13), t = fb(p, ivec2(8), 21, 3);
        h = 0.5 + a*0.22 + b*0.16 + d*0.2 + t*0.1; c = vec3(0.93 + a*0.07 + b*0.07 + d*0.06 + t*0.07); r = 0.93 - d*0.1;
      }` },
    // Wolle: weiche, unregelmäßige Büschel mit feiner Kräuselung, ohne harte Umrisse
    wool: { S: [256, 256, 512, 512], m: 0.64, d: 0.022, rep: 4, ao: 0.6, src: `
      void surf(vec2 p, out vec3 c, out float h, out float r){
        vec2 q = p + vec2(fb(p, ivec2(12), 3, 2), fb(p, ivec2(12), 4, 2))*0.035;
        float a = 1.-abs(gn(q, ivec2(20), 7))*1.5, b = 1.-abs(gn(q+a*0.004, ivec2(44), 9))*1.5, f = gn(p+vec2(b, a)*0.006, ivec2(100), 11), t = fb(p, ivec2(6), 31, 3);
        float puff = a*0.5 + b*0.35; h = 0.30 + puff*0.42 + f*0.09 + t*0.10;
        c = mix(vec3(0.88,0.855,0.81), vec3(0.985,0.975,0.955), S(0.0, 0.7, puff))*(0.98 + f*0.035 + t*0.06); r = 0.98;
      }` },
    // Metall: h = Beulen und Hammerschläge, Farbe = Schliff/Flecken, Rauheit trägt Politur gegen Patina
    metal: { S: [256, 256, 512, 512], m: 0.86, d: 0.0018, rep: 3, ao: 0.3, src: `
      void surf(vec2 p, out vec3 c, out float h, out float r){
        ivec2 id; vec4 A = cells(p, ivec2(26), 3, 0.95, 2.0, id); float dent = A.w, pat = fb(p, ivec2(5), 11, 5), sc = S(0.75, 1.1, gn(p, ivec2(9, 230), 21)*1.5)+S(0.75, 1.1, gn(p+p.yx*vec2(1., 0.), ivec2(160, 7), 22)*1.5);
        float g = fb(p, ivec2(90), 31, 3); h = 0.45 + dent*dent*0.8 + pat*0.10 + g*0.05 - sc*0.10;
        float ox = S(-0.35, 0.65, pat + g*0.2); c = vec3(0.96 - ox*0.20 + g*0.07 + sc*0.04); r = clamp(0.40 + ox*0.40 + g*0.12 - sc*0.08, 0., 1.);
      }` },
  };
  const PASS_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  // Auswertung: aus Höhe/Farbe/Rauheit die zwei gepackten Karten (uMode 0 = Farbe + Höhe, 1 = Normale + Rauheit + Verdeckung)
  const PACK_FS = `precision highp float; varying vec2 vUv; uniform sampler2D tA, tB; uniform float uMode, uSize, uSlope, uAO, uM;
    float H(vec2 o){ return texture2D(tA, vUv+o).a; }
    void main(){ vec4 A = texture2D(tA, vUv); float t = 1./uSize, occ = 0.;
      for (int i = 0; i < 12; i++) { float a = float(i)*2.399963, l = (0.006 + 0.035*fract(float(i)*0.618))/uM; occ += clamp(H(vec2(cos(a), sin(a))*max(l, t*1.5)) - A.a, -0.05, 0.6); }
      float ao = clamp(1. - occ/12.*uAO*2.2, 0.25, 1.);
      if (uMode < 0.5) { vec3 c = clamp(A.rgb*(0.45+0.55*ao), 0., 1.); gl_FragColor = vec4(mix(c/12.92, pow((c+0.055)/1.055, vec3(2.4)), step(0.04045, c)), clamp(A.a, 0., 1.)); return; }
      vec2 d = vec2(H(vec2(t, 0.))-H(vec2(-t, 0.)), H(vec2(0., t))-H(vec2(0., -t)))*uSlope;
      vec3 n = normalize(vec3(-d, 1.)); gl_FragColor = vec4(n.xy*0.5+0.5, clamp(texture2D(tB, vUv).r, 0., 1.), ao); }`;
  const pbrCache = {}, LEVEL = ['low', 'medium', 'high', 'ultra'], ANISO = [4, 4, 8, 16];
  let baked = -1;
  // Karten einer Oberfläche: { map, normal, rep, m, d }; bis zum ersten bakeAll() noch leer. Für fremde Shader: Packung siehe oben.
  function pbr(name) {
    if (pbrCache[name]) return pbrCache[name];
    const D = SURFACES[name], rt = srgb => { const r = new THREE.WebGLRenderTarget(4, 4, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      generateMipmaps: true, depthBuffer: false, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace }); r.texture.repeat.set(D.rep, D.rep); return r; };
    const a = rt(true), b = rt(false), P = pbrCache[name] = { map: a.texture, normal: b.texture, rep: D.rep, m: D.m, d: D.d, a, b, size: 0 };
    if (baked >= 0) bakeAll(LEVEL[baked]);
    return P;
  }
  // Alle benutzten Oberflächen in der Auflösung der Grafikstufe rechnen; beim Herunterschalten bleiben die größeren Karten stehen.
  function bakeAll(level, force) {
    const L = Math.max(0, LEVEL.indexOf(level)), R = GfxCore.renderer; baked = L; if (!R) return;
    const todo = Object.keys(pbrCache).filter(n => { const P = pbrCache[n]; P.map.anisotropy = P.normal.anisotropy = Math.min(ANISO[L], R.capabilities.getMaxAnisotropy()); return force || P.size < SURFACES[n].S[L]; });
    if (!todo.length) return;
    const full = R.extensions.has('EXT_color_buffer_float'), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene(), cam = new THREE.Camera(), old = R.getRenderTarget(), tone = R.toneMapping;
    quad.frustumCulled = false; sc.add(quad); R.toneMapping = THREE.NoToneMapping;
    const draw = (m, rt) => { quad.material = m; R.setRenderTarget(rt); R.render(sc, cam); };
    const pack = new THREE.ShaderMaterial({ vertexShader: PASS_VS, fragmentShader: PACK_FS, depthTest: false, depthWrite: false, uniforms: { tA: { value: null }, tB: { value: null }, uMode: { value: 0 }, uSize: { value: 1 }, uSlope: { value: 1 }, uAO: { value: 1 }, uM: { value: 1 } } });
    const work = {}, rr = mulberry32(4711), rnd = new THREE.DataTexture(Uint8Array.from({ length: 262144 }, () => rr() * 256), 256, 256); rnd.needsUpdate = true;
    // Erst alle Programme anstoßen (der Treiber übersetzt sie nebeneinander), dann zeichnen
    const jobs = todo.map(n => {
      const D = SURFACES[n], P = pbrCache[n], size = P.size = Math.max(P.size, Math.min(D.S[L], R.capabilities.maxTextureSize));
      const tmp = work[size] || (work[size] = [full ? THREE.FloatType : THREE.HalfFloatType, THREE.UnsignedByteType].map(type => new THREE.WebGLRenderTarget(size, size, { type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false })));
      const m = new THREE.ShaderMaterial({ vertexShader: PASS_VS, depthTest: false, depthWrite: false, uniforms: { uMode: { value: 0 }, tR: { value: rnd } },
        fragmentShader: SURF_LIB + D.src + '\nvoid main(){ vec3 c; float h, r; surf(vUv, c, h, r); gl_FragColor = uMode < 0.5 ? vec4(c, h) : vec4(r); }' });
      quad.material = m; R.setRenderTarget(tmp[0]); R.compile(sc, cam); return { D, P, size, tmp, m };
    });
    for (const { D, P, size, tmp, m } of jobs) {
      draw(m, tmp[0]); m.uniforms.uMode.value = 1; draw(m, tmp[1]); m.dispose();
      const u = pack.uniforms; u.tA.value = tmp[0].texture; u.tB.value = tmp[1].texture; u.uSize.value = size; u.uSlope.value = D.d * size / D.m * 0.5; u.uAO.value = D.ao; u.uM.value = D.m;
      P.a.setSize(size, size); P.b.setSize(size, size); u.uMode.value = 0; draw(pack, P.a); u.uMode.value = 1; draw(pack, P.b);
    }
    for (const k in work) work[k].forEach(t => t.dispose()); pack.dispose(); rnd.dispose(); quad.geometry.dispose();
    R.setRenderTarget(old); R.toneMapping = tone;
  }

  // Nadelzweig von oben (mit Durchsicht) + Rindenstreifen am unteren Rand – eine Textur für den ganzen Nadelbaum
  function branch() {
    const S = 256, c = mk(S), g = c.getContext('2d'), r = mulberry32(41), CX = 128, BY = 226, TY = 10;
    g.lineCap = 'round';
    // Trieb: dunkler Kern, darüber kurze Nadeln in wechselnden Grüntönen – zwischen den Trieben bleibt Luft
    const twig = (x0, y0, x1, y1, w) => {
      const len = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0), n = Math.max(3, Math.floor(len / 1.7));
      g.strokeStyle = 'rgb(24,40,22)'; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.lineWidth = 1.5;
      for (let i = 0; i < n; i++) for (const sd of [-1, 1]) {
        const t = (i + r()) / n, px = lerp(x0, x1, t), py = lerp(y0, y1, t), a = ang + sd * (0.65 + r() * 0.75), l = (3.2 + w * (0.7 + r() * 0.9)) * (1 - t * 0.3);
        const v = r(); g.strokeStyle = `rgb(${44 + v * 60 | 0},${84 + v * 66 | 0},${38 + v * 36 | 0})`;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke();
      }
    };
    for (let y = BY - 2; y > TY + 14; y -= 13.5) {
      const s = (BY - y) / (BY - TY), hw = 120 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.24 + 0.76 * s)), 0.8);
      for (const sd of [-1, 1]) {
        if (r() < 0.12) continue;
        const l = hw * (0.5 + r() * 0.58), y0 = y + (r() - 0.5) * 9, ex = CX + sd * l * 0.84, ey = y0 - l * 0.54 + (r() - 0.5) * 8;
        twig(CX, y0, ex, ey, 3.6);
        if (l > 54) for (const f of [0.42, 0.7]) { const bx = lerp(CX, ex, f), by = lerp(y0, ey, f), sl = l * (0.3 - f * 0.14); twig(bx, by, bx + sd * sl * 0.25, by - sl, 3); }
      }
    }
    twig(CX, BY, CX, TY, 4.5);
    { const sh = g.createLinearGradient(CX - 60, 0, CX + 60, 0); sh.addColorStop(0, 'rgba(10,20,10,0)'); sh.addColorStop(0.5, 'rgba(10,20,10,0.5)'); sh.addColorStop(1, 'rgba(10,20,10,0)');
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = sh; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'; }
    // Farbe unter die durchsichtigen Ränder legen (sonst dunkle Säume beim Verkleinern), Rindenstreifen deckend
    const im = g.getImageData(0, 0, S, S), d = im.data, br = mulberry32(9);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const p = (y * S + x) * 4, a = d[p + 3] / 255;
      if (y >= 236) { const v = 0.75 + br() * 0.4 + (x % 7 === 0 ? -0.25 : 0), bark = x < 128; d[p] = (bark ? 98 : 46) * v; d[p + 1] = (bark ? 78 : 74) * v; d[p + 2] = (bark ? 60 : 40) * v; d[p + 3] = 255; continue; }   // links Rinde, rechts dichtes Nadelgrün
      const k = Math.min(1, a * 1.4); d[p] = lerp(40, d[p], k); d[p + 1] = lerp(66, d[p + 1], k); d[p + 2] = lerp(34, d[p + 2], k);
    }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  // Nässe bei Regen für Standard-Materialien: dunkler, glatter, mit Himmelsglanz – auf nach oben weisenden Flächen am stärksten.
  // snowy: im Winter liegt auf nach oben weisenden Flächen Schnee (Dächer, Mauerkronen, Holzstapel, Felsen); 2 = auch auf Böschungen.
  function weather(m, snowy) {
    const U = GfxCore.U;
    m.onBeforeCompile = sh => {
      sh.uniforms.uWet = U.uWet; sh.uniforms.uSkyRefl = U.uSkyRefl; sh.uniforms.uSnowAmt = U.uSnowAmt;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUpW;')
        .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvUpW = dot(viewMatrix[1].xyz, transformedNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUpW; uniform float uWet, uSnowAmt; uniform vec3 uSkyRefl; float wWet;\n#define SN_LO ' + (snowy === 2 ? '-0.25' : '0.45') + '\n#define SN_HI ' + (snowy === 2 ? '0.3' : '0.8') + '\n')
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          wWet = uWet*(0.22 + 0.78*smoothstep(-0.1, 0.7, vUpW));
          diffuseColor.rgb *= 1. - 0.4*wWet; roughnessFactor = mix(roughnessFactor, 0.2, wWet*0.85);
          ${snowy ? '{ float sn = uSnowAmt*smoothstep(SN_LO, SN_HI, vUpW); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80,0.86,0.94), sn*0.93); roughnessFactor = mix(roughnessFactor, 0.6, sn); }' : ''}`)
        .replace('#include <opaque_fragment>', `{ float fr = 0.04 + 0.96*pow(1.-saturate(dot(normal, normalize(vViewPosition))), 5.); outgoingLight += uSkyRefl*wWet*fr*0.7; }
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'alm-wx' + (+snowy || 0);
    return m;
  }
  return { mk, tex, tileNoise, noiseTex, wood, pbr, bakeAll, branch, weather };
})();

// Grundfarbe der Almwiese – gemeinsam für Boden und Halme, damit beides zu einer Fläche verschmilzt
const GLSL_MEADOW = `
vec3 meadowCol(float n1, float n2, float n4){
  vec3 g = mix(vec3(0.036,0.078,0.018), vec3(0.085,0.135,0.030), n1);
  g = mix(g, vec3(0.150,0.152,0.050), smoothstep(0.45,0.85,n2)*0.5);
  g = mix(g, vec3(0.028,0.068,0.026), smoothstep(0.55,0.25,n4)*0.3);
  return g;
}`;

const GfxWorld = (() => {
  const U = GfxCore.U;
  let scene, noiseT, heightT, maskC, maskG, maskT, maskBase, maskDirty = false, maskTimer = 0;
  let terrainMat, grass, flowers, water, treeMeshes = [], treeIndex = [], rockMesh, terrainInner, terrainOuter, terrainRing;
  const WU = { uNoiseTex: { value: null }, uHeightTex: { value: null }, uMaskTex: { value: null }, uCenter: { value: new THREE.Vector2() }, uGW: { value: 150 }, uGSt: { value: 0 }, uGFar: { value: 0 }, uGWide: { value: 1 },
    uSnow: { value: 205 },                                                                 // Ziel-Schneegrenze (setzt die Fassade je Jahreszeit)
    uSnowS: { value: 205 }, uSeasonT: { value: new THREE.Color(1, 1, 1) }, uFlower: { value: 1 }, uLarch: { value: new THREE.Vector4(1, 1, 1, 0) },  // weich nachgeführt: Schneegrenze, Wiesentönung, Blütenanteil
    uMapW: { value: 256 }, uMapH: { value: 128 },                                         // Kantenlänge / halbe Kantenlänge des Detailgitters der aktiven Karte (m)
    // Landschaftsart: uLand = 1 im Hochgebirge, uLandTex = R Eis · G Spaltenrisse · B Geröll · A Firn/Schneeflecken (2 Bildpunkte je Meter),
    // uTL = Obergrenze des Bergwalds an den fernen Hängen, uFresh = Neuschnee 0…1 (Wettersturz; setzt 6i_hochgebirge_view.js)
    uLand: { value: 0 }, uLandTex: { value: null }, uTL: { value: 120 }, uFresh: { value: 0 },
    // uBackTex (Hochgebirge/Bergalm, 1 Bildpunkt je 4 m): R = Kulisse innerhalb des Detailgitters (außerhalb der Spielfläche: Relief, Felsinseln
    // im Schnee wie im Panorama), G = Abbruchkante dort (der Schnee weicht unregelmäßig von der Kante zurück)
    uBackTex: { value: null },
    uFreshY: { value: -1000 },   // Neuschnee liegt erst ab dieser Höhe (Bergalm: nur über der Stufe; sonst überall); uLand = 2 auf der Bergalm
    uWet: U.uWet, uSkyRefl: U.uSkyRefl };

  // ------------------------------ Bodenmaske -------------------------------
  // R = Erde/Trampelpfad, G = Wasser/Bachbett, B = kein Gras (Fels, Waldboden)
  // Auflösung 2 Bildpunkte je Meter über das Detailgitter der aktiven Karte (klein: 512 für 256 m)
  let MS = 512, MW = 256; const m2c = v => (v / MW + 0.5) * MS;
  function buildMask() {
    if (maskT) maskT.dispose();
    MW = Terrain.HALF * 2; MS = MW * 2; WU.uMapW.value = MW; WU.uMapH.value = Terrain.HALF;
    const streams = Terrain.streams, pathEnd = Terrain.PLAY_R + 148;
    const hgl = !!Terrain.glacier, ways = Terrain.ways, lakes = Terrain.lakes, src = streams[0].from, steig = Terrain.route('pass');
    const sgd = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
    maskC = Tex.mk(MS); maskG = maskC.getContext('2d', { willReadFrequently: true });
    const im = maskG.createImageData(MS, MS), d = im.data;
    for (let j = 0; j < MS; j++) for (let i = 0; i < MS; i++) {
      const x = (i + 0.5) / MS * MW - MW / 2, z = (j + 0.5) / MS * MW - MW / 2, o = (j * MS + i) * 4;
      const n = Terrain.noise.n2(x * 0.4, z * 0.4) * 0.6;
      let dirt = 0;
      if (z > 6 && z < pathEnd) dirt = (1 - smooth(0.9, 2.3, Math.abs(x - Terrain.pathX(z)) + n)) * smooth(6, 12, z);
      dirt = Math.max(dirt, (1 - smooth(4, 8.5, dist2(x, z, 2, 9) + n * 3)) * 0.85);
      let sd = Math.abs(x - Terrain.streamX(z));
      for (let k = 1; k < streams.length; k++) sd = Math.min(sd, Math.abs(x - streams[k].x(z)));
      let wet = 1 - smooth(2.2, 4.2, sd + n);
      let rock = smooth(0.42, 0.62, Terrain.slope(x, z) + n * 0.1);
      if (hgl) {     // Hochgebirge: Almwege und Steig als Trittspur, Bach erst ab dem Gletschertor, Seeufer, kein Gras auf Eis und Geröll
        if (z < src) wet = 0;
        for (const l of lakes) wet = Math.max(wet, 1 - smooth(l.r - 0.5, l.r + 2.5, dist2(x, z, l.x, l.z) + n));
        for (const w of ways) dirt = Math.max(dirt, (1 - smooth(0.6, 1.9, sgd(x, z, w[0], w[1], w[2], w[3]) + n)) * 0.8);
        const ice = Terrain.ice(x, z);
        if (ice < 0.3 && Terrain.onRoute(x, z, 3)) for (let k = 1; k < steig.length; k++) dirt = Math.max(dirt, (1 - smooth(0.5, 1.6, sgd(x, z, steig[k - 1][0], steig[k - 1][1], steig[k][0], steig[k][1]) + n)) * 0.75);
        rock = Math.max(rock, Terrain.scree(x, z) * 0.95, smooth(0.05, 0.3, ice));
      }
      d[o] = dirt * 255; d[o + 1] = wet * 255; d[o + 2] = rock * 255; d[o + 3] = 255;
    }
    maskG.putImageData(im, 0, 0);
    maskG.globalCompositeOperation = 'lighter';
    // Gipfelanstieg als Trittspur (der Teil jenseits des Passsteigs: Kehren durch den Fels bis zum Gipfel)
    { const gr = Terrain.routes.gipfel, n0 = gr.n0 || 0; maskG.strokeStyle = 'rgba(200,0,0,0.9)'; maskG.lineWidth = 1.5 * MS / MW; maskG.lineCap = maskG.lineJoin = 'round';
      maskG.beginPath(); for (let k = n0; k < gr.pts.length; k++) maskG[k === n0 ? 'moveTo' : 'lineTo'](m2c(gr.pts[k][0]), m2c(gr.pts[k][1])); maskG.stroke(); }
    for (let i = 0; i < World.playTreeCount + 600 && i < World.trees.length; i++) {
      const t = World.trees[i]; if (Math.abs(t.x) > MW / 2 - 1 || Math.abs(t.z) > MW / 2 - 1) continue;
      const cx = m2c(t.x), cy = m2c(t.z), r = 3.4 * t.s * MS / MW, g = maskG.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(0,0,255,0.75)'); g.addColorStop(1, 'rgba(0,0,255,0)');
      maskG.fillStyle = g; maskG.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    maskBase = maskG.getImageData(0, 0, MS, MS);
    maskT = new THREE.CanvasTexture(maskC); maskT.flipY = false; maskT.colorSpace = THREE.NoColorSpace;
    maskT.minFilter = THREE.LinearFilter; maskT.generateMipmaps = false;
    WU.uMaskTex.value = maskT;
    buildLand();
  }
  // Landschaftstextur des Hochgebirges: Eis, Spaltenrisse, Geröll (auch Steinschlagrinnen), Firn und Schneeflecken (auch Lawinenstriche).
  // Auf der Alm eine leere 1×1-Textur – der Shader rechnet dann nichts davon ein.
  let landT = null, landZero = null, backT = null;
  function buildLand() {
    if (landT && landT !== landZero) landT.dispose();
    const hgl = !!Terrain.glacier, hz = Terrain.highZ;
    WU.uLand.value = hgl ? (hz !== null ? 2 : 1) : 0; WU.uTL.value = Terrain.treeline - 30;
    WU.uFreshY.value = hz !== null ? Terrain.treeline - 8 : -1000;
    if (backT) backT.dispose(); backT = null;
    if (!hgl) { landZero = landZero || new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat); landZero.needsUpdate = true; landT = WU.uLandTex.value = WU.uBackTex.value = landZero; return; }
    {   // Kulissenanteil und Abbruchkanten außerhalb der Spielfläche (nur gelesen aus dem Gelände – die Geländedaten bleiben, wie sie sind)
      const BS = MW / 4, b = new Uint8Array(BS * BS * 4), R = Terrain.PLAY_R, xw = Terrain.xLimit, pz = Terrain.playZ;
      for (let j = 0; j < BS; j++) for (let i = 0; i < BS; i++) {
        const x = (i + 0.5) / BS * MW - MW / 2, z = (j + 0.5) / BS * MW - MW / 2, out = smooth(6, 30, Math.max(Math.hypot(x, z) - R, Math.abs(x) - xw, z - pz));
        if (out <= 0) continue;
        const h = Terrain.h(x, z); let lo = h, e = 0;   // e: 1 unmittelbar an einer Kante (≥ 8 m Abbruch), läuft über 30 m ins Flache aus
        for (const r of [6, 12, 18, 24, 30]) { for (let a = 0; a < 8; a++) lo = Math.min(lo, Terrain.h(x + Math.cos(a * Math.PI / 4) * r, z + Math.sin(a * Math.PI / 4) * r)); e = Math.max(e, smooth(8, 16, h - lo) * (1 - (r - 6) / 30)); }
        const flat = smooth(0.6, 0.3, Math.max(Math.abs(Terrain.h(x + 3, z) - Terrain.h(x - 3, z)), Math.abs(Terrain.h(x, z + 3) - Terrain.h(x, z - 3))) / 6);   // nur auf ebenen Flächen – ein Hang ist keine Kante
        b[(j * BS + i) * 4] = out * 255; b[(j * BS + i) * 4 + 1] = out * e * flat * 255;
      }
      backT = new THREE.DataTexture(b, BS, BS, THREE.RGBAFormat); backT.minFilter = backT.magFilter = THREE.LinearFilter; backT.needsUpdate = true; WU.uBackTex.value = backT;
    }
    const d = new Uint8Array(MS * MS * 4), N = Terrain.noise, G = Terrain.glacier, strips = (l, x, z, soft) => { let m = 0; for (const q of l) { const t = clamp((x - q.x) * -q.dx + (z - q.z) * -q.dz, -4, q.len), dd = Math.hypot(x - (q.x - q.dx * t), z - (q.z - q.dz * t)), w = q.w * (0.35 + 0.65 * (1 - Math.max(0, t) / q.len)); m = Math.max(m, (1 - smooth(w * 0.5, w * 0.5 + soft, dd)) * (1 - smooth(q.len * 0.7, q.len, t))); } return m; };
    for (let j = 0; j < MS; j++) for (let i = 0; i < MS; i++) {
      const x = (i + 0.5) / MS * MW - MW / 2, z = (j + 0.5) / MS * MW - MW / 2, o = (j * MS + i) * 4;
      const ice = Terrain.ice(x, z), n = N.fbm(x * 0.05 + 77, z * 0.05 + 3, 2);
      let firn = 0, scree = Terrain.scree(x, z);
      if (ice > 0) { const t = (G.zG - z) / (G.zG - G.zP); firn = smooth(0.45, 0.8, t + n * 0.5) * ice; }
      else if (z < G.zS + 60 && (hz === null || z < hz - 6)) firn = smooth(0.2, 0.32, n) * smooth(G.zS + 60, G.zS + 10, z) * smooth(0.6, 0.2, Terrain.slope(x, z)) * (1 - scree * 0.5) * 0.9;
      scree = Math.max(scree, strips(Terrain.chutes, x, z, 3) * (0.75 + n));
      firn = Math.max(firn, strips(Terrain.slides, x, z, 5) * (0.55 + n * 0.8) * (ice > 0.3 ? 1 : 0.75));
      d[o] = ice * 255; d[o + 1] = Terrain.crack(x, z) * 255; d[o + 2] = clamp(scree, 0, 1) * 255; d[o + 3] = clamp(firn, 0, 1) * 255;
    }
    landT = new THREE.DataTexture(d, MS, MS, THREE.RGBAFormat); landT.minFilter = landT.magFilter = THREE.LinearFilter; landT.needsUpdate = true;
    WU.uLandTex.value = landT;
  }
  function dirtBlob(x, z, r, a) {
    const cx = m2c(x), cy = m2c(z), rr = r * MS / MW, g = maskG.createRadialGradient(cx, cy, rr * 0.3, cx, cy, rr);
    g.addColorStop(0, `rgba(255,0,0,${a})`); g.addColorStop(1, 'rgba(255,0,0,0)');
    maskG.fillStyle = g; maskG.fillRect(cx - rr, cy - rr, rr * 2, rr * 2); maskDirty = true;
  }
  function stampBuilding(b) {
    const def = BUILDINGS[b.type], r = Sim.rectOf(b.type, b.x, b.z, b.rot);
    if (def.open) {                      // Weide: leicht abgegrast, Erde am Gatter
      const d = Sim.doorOf(b); dirtBlob(d[0], d[1], 3.2, 0.55);
      maskG.fillStyle = 'rgba(70,0,0,1)'; maskG.fillRect(m2c(r.x0), m2c(r.z0), (r.x1 - r.x0) * 2, (r.z1 - r.z0) * 2);
    } else {
      maskG.fillStyle = 'rgba(255,0,0,1)'; maskG.fillRect(m2c(r.x0 - 0.3), m2c(r.z0 - 0.3), (r.x1 - r.x0 + 0.6) * 2, (r.z1 - r.z0 + 0.6) * 2);
      const steps = 10;
      for (let i = 0; i <= steps; i++) { const t = i / steps; dirtBlob(lerp(r.x0, r.x1, t), r.z0, 2.2, 0.35); dirtBlob(lerp(r.x0, r.x1, t), r.z1, 2.2, 0.35); dirtBlob(r.x0, lerp(r.z0, r.z1, t), 2.2, 0.35); dirtBlob(r.x1, lerp(r.z0, r.z1, t), 2.2, 0.35); }
      const d = Sim.doorOf(b); dirtBlob(d[0], d[1], 3.4, 0.8);
    }
    maskDirty = true;
  }
  function rebuildMask(buildings) {
    maskG.globalCompositeOperation = 'source-over'; maskG.putImageData(maskBase, 0, 0); maskG.globalCompositeOperation = 'lighter';
    for (const b of buildings) stampBuilding(b);
    maskDirty = true;
  }
  const trample = (x, z) => dirtBlob(x, z, 1.1, 0.035);

  // -------------------------------- Gelände --------------------------------
  // Schichten nach Neigung, Höhe und Bodenmaske: Wiese, Geröll, Fels (Bänderung, Risse, Flechten), Waldboden, Erde mit
  // Steinchen und ausgefranstem Rand, Bachkies, Schnee/Gletscher. Ab „Mittel“ (T_DETAIL) zusätzlich feine Körnung und
  // Detailnormalen aus dem Höhenwert; bei Regen Pfützen mit Himmelsglanz.
  function buildTerrain() {
    if (terrainMat) return buildTerrainGeo();
    terrainMat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
    terrainMat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, WU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix*vec4(transformed,1.)).xyz; vWN = normalize(mat3(modelMatrix)*objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWP; varying vec3 vWN; uniform sampler2D uNoiseTex, uMaskTex, uLandTex, uBackTex; uniform float uSnowS, uWet, uMapW, uMapH, uLand, uTL, uFresh, uFreshY; uniform vec3 uSkyRefl, uSeasonT; float tRough, tHgt, tSky;
        ${GLSL_MEADOW}
        vec3 bumpN(vec3 sp, vec3 N, float h){
          vec3 sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1);
          vec3 grad = sign(det)*(dFdx(h)*r1 + dFdy(h)*r2);
          return normalize(abs(det)*N - grad);
        }
        vec3 terrainAlbedo(vec3 wp, vec3 n){
          float n1 = texture2D(uNoiseTex, wp.xz*0.0037).r, n2 = texture2D(uNoiseTex, wp.xz*0.021).g, n3 = texture2D(uNoiseTex, wp.xz*0.13).b;
          float n4 = texture2D(uNoiseTex, wp.xz*0.0009+0.3).g;
          #ifdef T_DETAIL
          vec3 fine = texture2D(uNoiseTex, wp.xz*0.61+0.17).rgb; float n5 = fine.b, n6 = fine.g;
          #else
          float n5 = n3, n6 = n2;
          #endif
          float slope = 1.-n.y;
          if (uLand > 0.5) {
            // Steilwände: Von oben projiziert zöge sich die Körnung zu senkrechten Schlieren – dort von der Seite projizieren (zwei Ebenen, nach der Normalen gemischt)
            float stp = smoothstep(0.42, 0.68, slope), wz = n.z*n.z/max(n.x*n.x + n.z*n.z, 1e-4);
            vec2 sa = vec2(wp.z, wp.y*0.8), sb = vec2(wp.x, wp.y*0.8);
            vec3 sd = mix(texture2D(uNoiseTex, sa*0.13).rgb, texture2D(uNoiseTex, sb*0.13 + 0.37).rgb, wz);
            n3 = mix(n3, sd.b, stp);
            #ifdef T_DETAIL
            vec3 sf = mix(texture2D(uNoiseTex, sa*0.61 + 0.17).rgb, texture2D(uNoiseTex, sb*0.61 + 0.71).rgb, wz);
            n5 = mix(n5, sf.b, stp); n6 = mix(n6, sf.g, stp);
            #else
            n5 = n3;
            #endif
          }
          // Wiese: Grundfarbe wie die Halme, darüber fleckige Körnung (Halmschatten)
          #ifdef T_DETAIL
          vec3 g = meadowCol(n1, n2, n4) * uSeasonT * (0.56 + 0.40*n3 + 0.42*n5*n5);
          #else
          vec3 g = meadowCol(n1, n2, n4) * uSeasonT * (0.74 + 0.42*n3);
          #endif
          float hG = n3*0.07 + n5*0.05;
          // Talboden: helle Mähwiesen und Felder
          float valley = smoothstep(-40., -85., wp.y);
          g = mix(g, mix(vec3(0.115,0.20,0.045), vec3(0.27,0.26,0.10), step(0.55, fract(n4*7.))) * (0.8+0.3*n3), valley*0.8);
          // Bergwald färbt die fernen Hänge dunkel
          float forest = smoothstep(0.42,0.6,n4+n2*0.2) * smoothstep(uTL+50.,uTL,wp.y) * smoothstep(-70.,-40.,wp.y) * smoothstep(uMapH-8.,uMapH+7.,max(abs(wp.x),abs(wp.z)));
          g = mix(g, vec3(0.022,0.05,0.024)*(0.7+0.6*n3), forest*0.85);
          // Fels: Kalkgrau mit Bänderung, warm verwitterten Partien, Rissen und Flechten
          float strata = texture2D(uNoiseTex, vec2(wp.y*0.013 + n1*0.6, n4)).g;
          vec3 rock = mix(vec3(0.105,0.102,0.098), vec3(0.33,0.32,0.295), n2*0.6+n6*0.4) * (0.6+0.62*n3) * (0.7+0.6*strata);
          rock = mix(rock, rock*vec3(1.13,1.0,0.85), n1);
          rock *= 1. - smoothstep(0.045, 0.0, abs(n3-0.5))*0.5*step(0.45, n6);
          rock = mix(rock, vec3(0.085,0.11,0.04), smoothstep(0.6,0.82,n5)*smoothstep(0.8,0.3,slope)*0.45);
          float rockM = smoothstep(0.22, 0.42, slope + (n2-0.5)*0.22 + (n3-0.5)*0.07);
          rockM = max(rockM, smoothstep(140., 205., wp.y + n1*50.));
          // Geröll und offene Erde am Übergang von der Wiese zum Fels
          float scree = smoothstep(0.09, 0.2, slope + (n3-0.5)*0.1)*(1.-rockM);
          g = mix(g, mix(vec3(0.13,0.10,0.065), vec3(0.27,0.26,0.24), step(0.55, n5))*(0.6+0.7*n3), scree*0.6*smoothstep(0.35, 0.6, n6));
          vec3 col = mix(g, rock, rockM);
          tRough = mix(0.97, 0.86, rockM); tHgt = mix(hG, n3*0.55 + n5*0.2 + strata*0.3, rockM); tSky = 0.;
          vec2 muv = wp.xz/uMapW+0.5;
          if (muv.x > 0. && muv.x < 1. && muv.y > 0. && muv.y < 1.) {
            vec4 m = texture2D(uMaskTex, muv);
            // Waldboden: Nadelstreu
            col = mix(col, mix(vec3(0.05,0.042,0.026), vec3(0.03,0.055,0.022), n2)*(0.6+0.9*n3), clamp(m.b,0.,1.)*(1.-rockM)*0.8);
            // Erde und Trampelpfade: ausgefranster Rand, hellere Steinchen
            float dm = smoothstep(0.30, 0.62, m.r*1.15 + (n3-0.5)*0.42 + (n5-0.5)*0.22);
            #ifdef T_DETAIL
            float peb = smoothstep(0.84, 0.93, n5)*step(0.55, n6);
            #else
            float peb = 0.;
            #endif
            vec3 dirt = mix(vec3(0.080,0.055,0.034), vec3(0.175,0.128,0.082), n3*0.55+n2*0.45) * (0.84+0.32*n5);
            dirt = mix(dirt, vec3(0.21,0.20,0.18), peb);
            col = mix(col, dirt, dm); tHgt = mix(tHgt, n3*0.06 + n5*0.025 + peb*0.03, dm); tRough = mix(tRough, 0.94, dm);
            // Pfützen bei Regen
            float pud = uWet > 0.01 ? smoothstep(0.3, 0.8, m.r)*min(uWet*1.6, 1.)*smoothstep(0.50, 0.58, texture2D(uNoiseTex, wp.xz*0.055+0.4).g + (n3-0.5)*0.06)*smoothstep(0.2, 0.05, slope) : 0.;
            col = mix(col, col*0.4, pud); tRough = mix(tRough, 0.12, pud); tHgt *= 1.-pud; tSky = pud*1.8;
            // Bachbett: Kies
            vec3 bed = mix(vec3(0.085,0.085,0.08), vec3(0.34,0.33,0.31), smoothstep(0.3, 0.75, n5)) * (0.55+0.8*n3);
            col = mix(col, bed, m.g); tRough = mix(tRough, 0.4, m.g); tHgt = mix(tHgt, n5*0.14, m.g);
            if (uLand > 0.5) {
              // Hochgebirge: Blankeis mit Schuttbändern, Firn, Spalten (dunkle Risse mit blauem Schimmer), Geröll und Schneeflecken
              vec4 L = texture2D(uLandTex, muv);
              float im = smoothstep(0.2, 0.55, L.r + (n3-0.5)*0.22);
              float band = texture2D(uNoiseTex, vec2(wp.x*0.006 + n1*0.4, wp.z*0.05)).r;
              vec3 ice = mix(vec3(0.10,0.25,0.36), vec3(0.36,0.56,0.66), n2*0.55+n5*0.45);
              ice = mix(ice, vec3(0.085,0.09,0.085), smoothstep(0.56,0.76,band)*0.55*(1.-L.a));
              ice = mix(ice, vec3(0.88,0.93,0.985), L.a);
              col = mix(col, ice, im); tRough = mix(tRough, mix(0.2, 0.62, L.a), im); tHgt = mix(tHgt, n5*0.12 + band*0.1, im); tSky = max(tSky, im*(1.-L.a)*0.55);
              float sm = smoothstep(0.3, 0.62, L.b + (n3-0.5)*0.3 + (n2-0.5)*0.2);
              vec3 scr = mix(vec3(0.075,0.072,0.068), vec3(0.20,0.195,0.18), n2*0.5+n6*0.5) * (0.7+0.5*n3);
              scr = mix(scr, scr*vec3(1.12,1.0,0.86), n1);
              col = mix(col, scr, sm*(1.-rockM*0.6)); tRough = mix(tRough, 0.9, sm); tHgt = mix(tHgt, n3*0.5 + n5*0.3, sm);
              float cv = L.g*(1.-0.8*uFresh);
              col = mix(col, vec3(0.06,0.30,0.50), smoothstep(0.08, 0.4, cv)*0.85); col = mix(col, vec3(0.004,0.02,0.045), smoothstep(0.4, 0.8, cv));
              float sp = smoothstep(0.35, 0.6, L.a + (n3-0.5)*0.3)*(1.-im);
              col = mix(col, vec3(0.84,0.90,0.97), sp); tRough = mix(tRough, 0.6, sp); tHgt *= 1.-sp*0.8;
            }
          }
          if (uFresh > 0.01) {     // Neuschnee (Wettersturz): dünne Decke auf allem, was nicht steil ist
            float fs = uFresh*smoothstep(0.75, 0.3, slope)*smoothstep(0.25, 0.6, uFresh + n3*0.5)*smoothstep(uFreshY-5., uFreshY+7., wp.y + (n2-0.5)*6.);
            col = mix(col, vec3(0.86,0.90,0.96), fs*0.92); tRough = mix(tRough, 0.6, fs); tHgt *= 1.-fs*0.8;
          }
          float snowAlt = smoothstep(uSnowS-12., uSnowS+26., wp.y + (n1-0.5)*90. + (n2-0.5)*26.), snow = snowAlt * smoothstep(0.82, 0.5, slope);
          vec3 sc = mix(vec3(0.86,0.92,1.0), vec3(0.62,0.80,0.93), smoothstep(0.55,0.9,n2)*smoothstep(0.25,0.05,slope));   // Gletschereis
          float back = 0., backIn = 0.;
          if (uLand > 0.5) {
            // Hochgebirge/Bergalm: Schnee hält nur, wo es nicht zu steil ist – in den Felsbändern (folgen den Höhenlinien) nur auf Absätzen;
            // an Flanken ist er blau verschattet, auf Rücken vom Wind verharscht. Das gibt dem Gipfel und der Kulisse dahinter Kontur.
            back = smoothstep(uMapH-8., uMapH+40., max(abs(wp.x), abs(wp.z)));
            float sl = slope + (n3-0.5)*0.10 + (n2-0.5)*0.10;
            float fb = smoothstep(0.50, 0.66, texture2D(uNoiseTex, vec2(wp.y*0.017 + n1*0.5, n4*0.6 + 0.21)).r);
            float hold = mix(smoothstep(0.60, 0.36, sl), smoothstep(0.34, 0.15, sl), fb);
            // Kulisse innerhalb des Detailgitters (Schneeflächen jenseits der Spielfläche, z. B. hinter dem Gipfel der Bergalm): dieselbe Gliederung
            vec2 bk = texture2D(uBackTex, muv).rg;   // (am Rand des Gitters setzt sich der Randwert fort – kein Sprung zum Zwischenring)
            backIn = bk.r; float bb = max(back, backIn);
            // abgeblasene Rücken und Felsinseln in der flachen Kulisse
            hold *= 1. - bb*smoothstep(0.56, 0.68, n1*0.55 + n2*0.45)*smoothstep(0.02, 0.10, slope + n3*0.05)*0.85;
            // an Abbruchkanten weicht der Schnee in Buchten zurück – die schnurgerade Kante einer Geländestufe wird so gebrochen
            hold *= 1. - smoothstep(0.40, 0.60, bk.g + texture2D(uNoiseTex, wp.xz*0.011 + 0.31).r*0.75 + n3*0.25 - 0.5)*smoothstep(0., 0.15, bk.g)*smoothstep(0.22, 0.10, slope);   // (nur im Flachen – am Gipfel selbst entscheidet die Steilheit)
            snow = snowAlt*hold;
            // Mulden und Windgangeln: großflächige blaugraue Schattierung, damit die Fläche nicht ausbrennt (wirkt auch ohne Detailnormalen)
            sc = mix(sc, vec3(0.55,0.66,0.86), backIn*smoothstep(0.38, 0.62, texture2D(uNoiseTex, wp.xz*0.0037 + 0.63).g*0.7 + n2*0.3)*0.55);
            sc = mix(sc, vec3(0.66,0.76,0.92), smoothstep(0.08, 0.45, slope)*0.55);
            sc = mix(sc, vec3(0.74,0.82,0.93), smoothstep(0.45, 0.75, n4*0.55 + n2*0.45)*0.45);
            sc *= 0.93 + 0.07*n3;
          }
          col = mix(col, sc, snow);
          tRough = mix(tRough, 0.55, snow); tHgt *= 1.-snow*0.85;
          if (back + backIn > 0.) {
            // Kulisse: gröberes Relief aus dem Rauschen (Rippen, Mulden) und eine Dunststaffelung nach der Entfernung
            tHgt += max(back, backIn*snowAlt)*(n2*2.2 + n1*7.);
            col = mix(col, vec3(0.42,0.52,0.70), back*smoothstep(uMapH, uMapH+420., max(abs(wp.x), abs(wp.z)))*0.32);
          }
          col *= 1. - uWet*0.32*(1.-snow); tRough = mix(tRough, 0.45, uWet*(1.-snow)); tSky = max(tSky, uWet*0.1*(1.-snow));
          return col;
        }`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = terrainAlbedo(vWP, normalize(vWN));')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = tRough;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef T_DETAIL\nnormal = bumpN(-vViewPosition, normal, tHgt*1.6);\n#endif')
        .replace('#include <opaque_fragment>', `if (tSky > 0.) { float fr = 0.04 + 0.96*pow(1.-saturate(dot(normal, normalize(vViewPosition))), 5.); outgoingLight += uSkyRefl*tSky*fr; }
          #include <opaque_fragment>`);
    };
    buildTerrainGeo();
  }
  // Geländenetze und Höhentextur der aktiven Karte (bei Kartenwechsel neu; die alten Geometrien werden freigegeben)
  function buildTerrainGeo() {
    for (const m of [terrainInner, terrainOuter, terrainRing]) if (m) { scene.remove(m); m.geometry.dispose(); }
    terrainRing = null;
    if (heightT) heightT.dispose();
    // inneres Detailgitter
    const EXT_CELL = 16;   // Maschenweite des Panoramas (EXT * 2 / SEG)
    const H = Terrain.HALF, g1 = new THREE.PlaneGeometry(H * 2, H * 2, H * 2, H * 2); g1.rotateX(-Math.PI / 2);
    const p1 = g1.attributes.position;
    for (let i = 0; i < p1.count; i++) p1.setY(i, Terrain.h(p1.getX(i), p1.getZ(i)));
    g1.computeVertexNormals();
    const inner = terrainInner = new THREE.Mesh(g1, terrainMat); inner.receiveShadow = true; scene.add(inner);
    // Zwischenring (Hochgebirge, Bergalm): Die Kamera darf dort über den Rand des Detailgitters hinaus zum Gipfel – ein 4-m-Netz von
    // RING m Breite ums Detailgitter ersetzt in diesem Gürtel die 16-m-Maschen des Panoramas. Innen liegt es auf den Randpunkten des
    // Detailgitters (eine abgesenkte Reihe darunter als Schürze), außen läuft es über drei Reihen auf die Panorama-Maschen zu (fugenlos).
    const RING = Terrain.glacier ? 128 : 0, HO = H + RING;
    if (RING) {
      const RS = 4, n = HO * 2 / RS, V = n + 1, pos = new Float32Array(V * V * 3), nor = new Float32Array(V * V * 3), use = new Uint8Array(V * V), ix = [], C = EXT_CELL;
      const coarse = (x, z) => { const x0 = Math.floor(x / C) * C, z0 = Math.floor(z / C) * C, u = (x - x0) / C, v = (z - z0) / C; return lerp(lerp(Terrain.raw(x0, z0), Terrain.raw(x0 + C, z0), u), lerp(Terrain.raw(x0, z0 + C), Terrain.raw(x0 + C, z0 + C), u), v); };
      const hgt = (x, z) => { const m = Math.max(Math.abs(x), Math.abs(z)), w = clamp((m - (HO - 12)) / 12, 0, 1); return w > 0 ? lerp(Terrain.raw(x, z), coarse(x, z), w) : Terrain.raw(x, z); };
      for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
        const x = i * RS - HO, z = j * RS - HO, m = Math.max(Math.abs(x), Math.abs(z)), o = (j * V + i) * 3;
        pos[o] = x; pos[o + 2] = z; nor[o + 1] = 1;
        if (m < H - RS - 0.1) continue;
        use[j * V + i] = m < H - 0.1 ? 1 : 2;
        if (m < H + 0.1) { pos[o + 1] = Terrain.h(x, z) - (m < H - 0.1 ? 3 : 0); const e = 1, dx = Terrain.h(x - e, z) - Terrain.h(x + e, z), dz = Terrain.h(x, z - e) - Terrain.h(x, z + e), l = Math.hypot(dx, 2 * e, dz); nor[o] = dx / l; nor[o + 1] = 2 * e / l; nor[o + 2] = dz / l; }
        else { pos[o + 1] = hgt(x, z); const e = 2, dx = hgt(x - e, z) - hgt(x + e, z), dz = hgt(x, z - e) - hgt(x, z + e), l = Math.hypot(dx, 2 * e, dz); nor[o] = dx / l; nor[o + 1] = 2 * e / l; nor[o + 2] = dz / l; }
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = j * V + i, b = a + 1, c = a + V, d = c + 1;
        if (!use[a] || !use[b] || !use[c] || !use[d] || (use[a] === 1 && use[b] === 1 && use[c] === 1 && use[d] === 1)) continue;
        ix.push(a, c, b, b, c, d);
      }
      const g3 = new THREE.BufferGeometry(); g3.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g3.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g3.setIndex(ix);
      terrainRing = new THREE.Mesh(g3, terrainMat); terrainRing.receiveShadow = true; scene.add(terrainRing);
    }
    // äußeres Bergpanorama
    const SEG = 176, EXT = 1408, g2 = new THREE.PlaneGeometry(EXT * 2, EXT * 2, SEG, SEG); g2.rotateX(-Math.PI / 2);
    const p2 = g2.attributes.position, inside = new Uint8Array(p2.count);
    for (let i = 0; i < p2.count; i++) {
      const x = p2.getX(i), z = p2.getZ(i), m = Math.max(Math.abs(x), Math.abs(z));
      inside[i] = m < HO - 0.1 ? 1 : 0;
      p2.setY(i, Terrain.raw(x, z) - (inside[i] ? 5 : 0));
    }
    const idx = g2.index.array, keep = [];
    for (let i = 0; i < idx.length; i += 3) if (!(inside[idx[i]] && inside[idx[i + 1]] && inside[idx[i + 2]])) keep.push(idx[i], idx[i + 1], idx[i + 2]);
    g2.setIndex(keep); g2.computeVertexNormals();
    const outer = terrainOuter = new THREE.Mesh(g2, terrainMat); outer.receiveShadow = true; scene.add(outer);

    // Höhentextur für Gras
    const G = H * 2 + 1, data = new Uint16Array(G * G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) data[j * G + i] = THREE.DataUtils.toHalfFloat(Terrain.h(i - H, j - H));
    heightT = new THREE.DataTexture(data, G, G, THREE.RedFormat, THREE.HalfFloatType);
    heightT.minFilter = heightT.magFilter = THREE.LinearFilter; heightT.needsUpdate = true;
    WU.uHeightTex.value = heightT;
  }

  // --------------------------------- Bach ----------------------------------
  // Fließendes Wasser: Wellennormalen aus wanderndem Rauschen, Himmelsspiegelung nach Fresnel, Sonnenglitzern,
  // am Ufer flach und klar (der Kies scheint durch), in der Mitte tiefer; Schaum in Stromschnellen und an den Rändern.
  function buildWater() {
    if (water) { scene.remove(water); water.geometry.dispose(); water.material.dispose(); }
    const pos = [], uv = [], fall = [], idx = [], R = Terrain.PLAY_R;
    let n = 0;
    // ein Band je Bachlauf der aktiven Karte (klein: nur der Bergbach, z von -150 bis 236)
    for (const st of Terrain.streams) {
      let first = true;
      for (let z = st.from === undefined ? -(R + 48) : st.from + 0.5; z <= R + 134; z += 1.5) {
        const x = st.x(z), y = st.y(z), w = 3.1, f = clamp(((st.y(z - 2) - st.y(z + 2)) / 4 - 0.035) * 14, 0, 1);
        pos.push(x - w, y, z, x + w, y, z); uv.push(-1, z, 1, z); fall.push(f, f);
        if (!first) { const a = (n - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
        first = false; n++;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aFall', new THREE.Float32BufferAttribute(fall, 1)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uSunCol: U.uSunCol, uAmbCol: U.uAmbCol, uSunDir: U.uSunDir, uSkyRefl: U.uSkyRefl, uMilk: { value: Terrain.streams[0].milky ? 1 : 0 } },   // uMilk: Gletschermilch (trüb, graugrün)
      vertexShader: `attribute float aFall; varying vec2 vUv; varying vec3 vWP; varying float vFall;
        void main(){ vUv = uv; vFall = aFall; vWP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      // Wellen als Summe gerichteter Sinuswellen mit analytischer Ableitung: bandbegrenzt, ohne das Gitter des Wertrauschens
      // (das aus der Ferne als Schachbrett heller Blöcke erschien). Feine Wellen, Glitzern und Schaumkörnung werden nach der
      // Größe eines Bildpunkts auf dem Wasser (fwidth) weich ausgeblendet statt zu flimmern.
      fragmentShader: `varying vec2 vUv; varying vec3 vWP; varying float vFall; uniform float uTime, uMilk; uniform vec3 uSunCol, uAmbCol, uSunDir, uSkyRefl; ${GLSL_NOISE}
        vec3 wv(vec2 p, vec2 d, float f, float sp, float a){ float ph = dot(d, p)*f - uTime*sp; return vec3(d*f*cos(ph), sin(ph))*a; }
        float sn(vec2 p){ return vnoise(p)*0.6 + vnoise(mat2(0.8,-0.6,0.6,0.8)*p*1.93 + 7.1)*0.4; }
        void main(){
          float ax = abs(vUv.x), sp = 1. + vFall*1.3;
          float px = max(fwidth(vUv.y), fwidth(vUv.x)*3.1);                      // Meter je Bildpunkt
          float fine = smoothstep(0.30, 0.05, px), mid = smoothstep(0.9, 0.2, px);
          vec2 p = vec2(vUv.x*3.1, vUv.y);
          p += (vec2(sn(p*0.21 + 3.), sn(p*0.21 + 11.)) - 0.5)*2.2;               // grobe Verwirbelung
          vec3 w = wv(p, vec2(0.30, 1.0), 1.15, 2.6*sp, 0.30*mid) + wv(p, vec2(-0.55, 1.0), 1.9, 3.5*sp, 0.20*mid)
                 + wv(p, vec2(0.95, 0.7), 3.1, 4.4*sp, 0.11*fine) + wv(p, vec2(-1.0, 0.45), 4.7, 5.6*sp, 0.07*fine) + wv(p, vec2(0.15, 1.0), 7.3, 8.2*sp, 0.04*fine*fine);
          float h0 = 0.5 + w.z*0.7;
          float ns = mix(0.2, 0.38, fine); vec3 N = normalize(vec3(-w.x*ns, 1., -w.y*ns));
          vec3 V = normalize(cameraPosition - vWP);
          float F = min(0.03 + 0.97*pow(1.-max(dot(N,V),0.), 5.), 0.7);
          vec3 R = reflect(-V, N);
          vec3 lit = (uAmbCol + uSunCol*0.6)*0.318;
          float deep = smoothstep(1.0, 0.2, ax);
          vec3 body = mix(vec3(0.10,0.13,0.10), vec3(0.020,0.075,0.070), deep)*lit*(0.85+0.2*h0);
          if (uMilk > 0.5) body = mix(vec3(0.30,0.34,0.31), vec3(0.36,0.45,0.43), deep)*lit*(0.8+0.3*h0);
          // Spiegelung: flach über dem Wasser die dunklen Ufer und Bäume, steiler der Himmel
          vec3 refl = mix(vec3(0.035,0.055,0.035)*lit, uSkyRefl*(0.75+0.5*R.y), smoothstep(0.08, 0.55, R.y + (h0-0.5)*0.2));
          vec3 col = mix(body, refl, F) + uSunCol*pow(max(dot(R,uSunDir),0.), mix(36., 160., fine))*mix(0.3, 1.2, fine);
          // Schaum: schmale Fäden entlang der Strömung (in Stromschnellen mehr), dazu ein Saum am Ufer
          float fl = vUv.y*0.5 - uTime*1.5*sp;
          float f1 = sn(vec2(vUv.x*2.6+1.7, fl)), f2 = mix(0.5, sn(vec2(vUv.x*7., fl*3.1+3.)), mid);
          float foam = smoothstep(0.86-vFall*0.22, 1.0, 1.-abs(f1*2.-1.))*smoothstep(0.3, 0.7, f2)*0.85;
          foam += smoothstep(0.78, 1.0, ax + (f2-0.5)*0.4)*0.5;
          foam = clamp(foam, 0., 1.);
          col = mix(col, vec3(0.88,0.92,0.94)*lit, foam*0.85);
          float alpha = max(mix(0.30, 0.86, deep) + F*0.5 + uMilk*0.4, foam*0.9) * smoothstep(1., 0.8, ax);
          gl_FragColor = vec4(col, clamp(alpha, 0., 1.));
        }`,
    });
    water = new THREE.Mesh(g, m); water.renderOrder = 2; scene.add(water);
    buildLakes();
  }
  // Bergseen: stiller Spiegel, türkis vom Gletscherschliff, am Ufer klar
  let lakeMeshes = [], lakeMat = null;
  function buildLakes() {
    for (const l of lakeMeshes) { scene.remove(l); l.geometry.dispose(); } lakeMeshes = [];
    for (const l of Terrain.lakes) {
      lakeMat = lakeMat || new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uSunCol: U.uSunCol, uAmbCol: U.uAmbCol, uSunDir: U.uSunDir, uSkyRefl: U.uSkyRefl },
        vertexShader: 'varying vec2 vUv; varying vec3 vWP; void main(){ vUv = uv; vWP = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vWP,1.); }',
        fragmentShader: `varying vec2 vUv; varying vec3 vWP; uniform float uTime; uniform vec3 uSunCol, uAmbCol, uSunDir, uSkyRefl;
          void main(){
            float r = length(vUv-0.5)*2.; vec2 p = vWP.xz;
            vec2 w = vec2(sin(p.x*1.3+uTime*0.9)+sin(p.y*2.1-uTime*0.7), sin(p.y*1.7+uTime*0.8)+sin(p.x*2.6+uTime*0.6))*0.03;
            vec3 N = normalize(vec3(w.x, 1., w.y)), V = normalize(cameraPosition - vWP), R = reflect(-V, N);
            float F = min(0.03 + 0.97*pow(1.-max(dot(N,V),0.), 5.), 0.75);
            vec3 lit = (uAmbCol + uSunCol*0.6)*0.318;
            vec3 body = mix(vec3(0.10,0.30,0.30), vec3(0.015,0.11,0.15), smoothstep(1.0, 0.25, r))*lit;
            vec3 col = mix(body, uSkyRefl*(0.75+0.5*R.y), F) + uSunCol*pow(max(dot(R,uSunDir),0.), 120.)*0.9;
            gl_FragColor = vec4(col, mix(0.55, 0.93, smoothstep(1.0, 0.7, r)) * smoothstep(1.0, 0.97, r));
          }` });
      const g = new THREE.CircleGeometry(l.r + 1.5, 40); g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, lakeMat); m.position.set(l.x, l.y, l.z); m.renderOrder = 2; scene.add(m); lakeMeshes.push(m);
    }
  }

  // ----------------------------- Gras & Blumen -----------------------------
  // Halme: schmal in der Nähe, mit der Kameraentfernung breiter (uGWide), damit die Wiese in der Totalen geschlossen bleibt.
  // Farbe aus der Wiesen-Grundfarbe (unten dunkel = Selbstverschattung, Spitzen heller), Geländenormale für die Beleuchtung,
  // Böen als wandernde Glanzwellen, Lichtdurchschein im Gegenlicht.
  const GRASS_HEAD = `
    attribute vec4 aOff; attribute vec3 aCol;
    uniform sampler2D uHeightTex, uMaskTex, uNoiseTex; uniform vec2 uCenter; uniform float uGW, uGSt, uTime, uWind, uGFar, uGWide, uSnowS, uFlower, uMapW, uMapH, uFresh, uFreshY; uniform vec3 uSeasonT;
    varying float vTip;
    vec2 gW; float gSc, gH; vec3 gN;
    ${GLSL_MEADOW}`;
  function grassSetup(kind) {
    return `
    #include <color_vertex>
    // Grasfenster in der Totalen (uGSt, siehe update): Jeder Halm gehört zu einer Fensterstufe (×1,25 je Stufe) und wechselt sie an seinem
    // eigenen Punkt der Zoomstrecke – dabei schrumpft er auf null und wächst an der neuen Stelle wieder heran. Bis 165 m (uGSt = 0) Stufe 0.
    float gT = uGSt + fract(aOff.z*3.77 + aOff.w*5.31)*0.86, gL = floor(gT), gF = gT - gL, gS = exp2(gL*0.32193), gWd = uGW*gS;
    float gSwap = (gL > 0.5 ? smoothstep(0., 0.1, gF) : 1.)*(1. - smoothstep(0.9, 1., gF));
    gW = aOff.xy*gS + gWd*floor((uCenter-aOff.xy*gS)/gWd + 0.5);
    {
      vec2 huv = gW/uMapW+0.5; vec4 msk = texture2D(uMaskTex, huv);
      gH = texture2D(uHeightTex, huv).r;
      gN = normalize(vec3(gH - texture2D(uHeightTex, huv+vec2(1./uMapW,0.)).r, 1., gH - texture2D(uHeightTex, huv+vec2(0.,1./uMapW)).r));
      float edge = (1.-smoothstep(0.36, 0.5, max(abs(gW.x-uCenter.x), abs(gW.y-uCenter.y))/gWd))*gSwap;
      float inb = step(abs(gW.x),uMapH-2.)*step(abs(gW.y),uMapH-2.);
      float nz = texture2D(uNoiseTex, gW*0.021).g, nl = texture2D(uNoiseTex, gW*0.0037).r;
      float keep = clamp(1.-max(msk.r*${kind === 'grass' ? '1.25' : '2.5'}, max(msk.g*2.5, msk.b*1.25)), 0., 1.);
      float gust = sin(dot(gW, vec2(0.05,0.03))-uTime*0.6)*0.5+0.5;
      float snw = max(smoothstep(uSnowS-12., uSnowS+26., gH + (nl-0.5)*90. + (nz-0.5)*26.), uFresh*0.9*smoothstep(uFreshY-5., uFreshY+7., gH));     // dieselbe Schneedecke wie am Boden (und Neuschnee)
      ${kind === 'grass'
        ? `gSc = aOff.w*edge*inb*keep*(0.6+0.75*nz)*(1.+uGFar*0.7)*(1.-0.72*snw);
           vec3 mc = meadowCol(nl, nz, texture2D(uNoiseTex, gW*0.0009+0.3).g)*uSeasonT; float t = uv.y;
           vec3 tipC = mix(mc*2.1 + vec3(0.010,0.014,0.0), vec3(0.20,0.185,0.085), step(0.86, aCol.y)*0.55 + aCol.z*0.14);
           vColor.rgb = mix(mc*0.5, tipC, t*(0.45+0.55*t)) * (0.8+0.4*aCol.x) * (0.88+0.24*uv.x) * (1.+gust*uWind*0.14*t);
           vColor.rgb = mix(vColor.rgb, vec3(0.42,0.40,0.30)*(0.6+0.6*t), snw*0.8);
           vTip = t;`
        : `float fpatch = smoothstep(0.50, 0.62, texture2D(uNoiseTex, gW*0.0045 + aCol.b*0.61).r*0.75 + nz*0.3); gSc = aOff.w*edge*inb*keep*fpatch*(1.+uGFar*0.8)*(1.-snw)*step(fract(aOff.z*7.31), uFlower);
           vColor.rgb *= uv.x < 0.5 ? vec3(0.10,0.17,0.05) : (uv.x < 1.5 ? aCol : vec3(0.95,0.72,0.12));
           vTip = uv.x < 0.5 ? 0.3 : 0.8;`}
    }`;
  }
  const grassBegin = kind => `
    float cr = cos(aOff.z), sr = sin(aOff.z);
    vec3 lp = ${kind === 'grass' ? 'position + normal*uGWide' : 'position*(1.+(uGWide-1.)*0.2)'};
    vec3 transformed = vec3(lp.x*cr+lp.z*sr, lp.y, -lp.x*sr+lp.z*cr)*gSc;
    transformed += vec3(gW.x, gH, gW.y);
    { float hf = min(uv.y*uv.y, 1.);
      float w1 = sin(gW.x*0.35+uTime*1.7+gW.y*0.2), w2 = sin(gW.x*0.11-uTime*0.9+gW.y*0.17+w1*0.5);
      float gust = sin(dot(gW, vec2(0.05,0.03))-uTime*0.6)*0.5+0.5;
      transformed.xz += vec2(1.,0.4)*(w1*0.04+w2*0.08+gust*0.15)*uWind*hf*gSc; }`;
  function grassMaterial(kind) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.customProgramCacheKey = () => 'alm4-' + kind;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, WU, { uTime: U.uTime, uWind: U.uWind });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + GRASS_HEAD)
        .replace('#include <color_vertex>', grassSetup(kind))
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = gN;')
        .replace('#include <begin_vertex>', grassBegin(kind));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTip;')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          { float bl = pow(max(dot(normalize(vViewPosition), -directionalLights[0].direction), 0.), 3.); reflectedLight.directDiffuse *= 1. + bl*vTip*1.5; }
          #endif`);
    };
    return m;
  }
  function instanced(base, count, W, seed, colFn) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
    const off = new Float32Array(count * 4), col = new Float32Array(count * 3), r = mulberry32(seed);
    for (let i = 0; i < count; i++) {
      off[i * 4] = (r() - 0.5) * W; off[i * 4 + 1] = (r() - 0.5) * W; off[i * 4 + 2] = r() * TAU; off[i * 4 + 3] = 0.7 + r() * 0.7;
      colFn(col, i * 3, r);
    }
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); g.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
    g.instanceCount = count; return g;
  }
  // Büschel aus nb gebogenen Halmen. „normal“ trägt hier den seitlichen Versatz der Halmkante (wird im Shader mit uGWide skaliert).
  function tuftGeometry(nb) {
    const pos = [], side = [], col = [], uv = [], r = mulberry32(77);
    for (let b = 0; b < nb; b++) {
      const a = b / nb * TAU + r() * 0.9, rad = b === 0 ? 0.03 : 0.1 + r() * 0.42, h = 0.3 + r() * 0.36, w = 0.017 + r() * 0.012, lean = 0.08 + r() * 0.3, v = r();
      const cx = Math.cos(a) * rad, cz = Math.sin(a) * rad, la = a + (r() - 0.5) * 2.6, dx = Math.cos(la), dz = Math.sin(la), px = -dz * w, pz = dx * w;
      const P = (sg, wf, t) => { pos.push(cx + dx * lean * t * t, h * t, cz + dz * lean * t * t); side.push(px * sg * wf, 0, pz * sg * wf); col.push(1, 1, 1); uv.push(v, t); };
      P(-1, 1, 0); P(1, 1, 0); P(-1, 0.75, 0.5);
      P(1, 1, 0); P(1, 0.75, 0.5); P(-1, 0.75, 0.5);
      P(-1, 0.75, 0.5); P(1, 0.75, 0.5); P(0, 0, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(side, 3));
    return g;
  }
  function flowerGeometry() {
    // Stängel + flache Blütenrosette (uv.x: 0 = Stängel, 1 = Blütenblatt, 2 = Blütenmitte)
    const pos = [], col = [], uv = [];
    const V = (x, y, z, kind, t) => { pos.push(x, y, z); col.push(1, 1, 1); uv.push(kind, t); };
    const h = 0.42, s = 0.011, r = 0.13;
    for (const [ax, az] of [[s, 0], [0, s]]) { V(-ax, 0, -az, 0, 0); V(ax, 0, az, 0, 0); V(ax, h, az, 0, 0.8); V(-ax, 0, -az, 0, 0); V(ax, h, az, 0, 0.8); V(-ax, h, -az, 0, 0.8); }
    for (let i = 0; i < 6; i++) {
      const a0 = i / 6 * TAU, a1 = (i + 0.72) / 6 * TAU, am = (i + 0.36) / 6 * TAU;
      V(0, h, 0, 1, 1); V(Math.cos(a0) * r * 0.55, h + 0.03, Math.sin(a0) * r * 0.55, 1, 1); V(Math.cos(am) * r, h + 0.04, Math.sin(am) * r, 1, 1);
      V(0, h, 0, 1, 1); V(Math.cos(am) * r, h + 0.04, Math.sin(am) * r, 1, 1); V(Math.cos(a1) * r * 0.55, h + 0.03, Math.sin(a1) * r * 0.55, 1, 1);
      const b0 = i / 6 * TAU, b1 = (i + 1) / 6 * TAU, c = 0.028;
      V(0, h + 0.045, 0, 2, 1); V(Math.cos(b0) * c, h + 0.035, Math.sin(b0) * c, 2, 1); V(Math.cos(b1) * c, h + 0.035, Math.sin(b1) * c, 2, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0).map((v, i) => i % 3 === 1 ? 1 : 0), 3));
    return g;
  }
  let grassMat, flowerMat, flowerG; const tuftG = {};
  function buildGrass(q) {
    if (grass) { scene.remove(grass); grass.geometry.dispose(); scene.remove(flowers); flowers.geometry.dispose(); }
    grassMat = grassMat || grassMaterial('grass'); flowerMat = flowerMat || grassMaterial('flower');
    const nb = q.blades;            // Halme je Büschel – „Niedrig“/„Mittel“ wie bisher 6, „Hoch“ 7, „Ultra“ 8
    tuftG[nb] = tuftG[nb] || tuftGeometry(nb); flowerG = flowerG || flowerGeometry();
    WU.uGW.value = q.grassW;
    grass = new THREE.Mesh(instanced(tuftG[nb], q.grass, q.grassW, 5, (c, o, r) => { c[o] = r(); c[o + 1] = r(); c[o + 2] = r(); }), grassMat);
    // Almblumen: Arnika/Hahnenfuß, Margerite, Enzian, Alpenrose, Glockenblume
    const FC = [[0.98, 0.80, 0.10], [0.96, 0.95, 0.90], [0.20, 0.27, 0.85], [0.86, 0.34, 0.50], [0.98, 0.58, 0.12], [0.55, 0.32, 0.78]].map(c => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace));
    flowers = new THREE.Mesh(instanced(flowerG, q.flowers * 4, q.grassW, 9, (c, o, r) => { const f = FC[Math.floor(r() * r() * FC.length)]; c[o] = f.r; c[o + 1] = f.g; c[o + 2] = f.b; }), flowerMat);
    for (const m of [grass, flowers]) { m.frustumCulled = false; m.receiveShadow = true; scene.add(m); }
  }

  // ------------------------------ Wald & Fels ------------------------------
  function pushGeo(arr, geo, m4, colFn) {
    const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(m4);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { arr.pos.push(p.getX(i), p.getY(i), p.getZ(i)); arr.nor.push(n.getX(i), n.getY(i), n.getZ(i)); const c = colFn(p.getX(i), p.getY(i), p.getZ(i)); arr.col.push(c.r, c.g, c.b); }
  }
  function toGeo(arr) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(arr.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(arr.col, 3));
    return g;
  }
  // Fernbäume (Kulisse am Hang): geschichtete Kegel – aus der Entfernung eine ruhige, geschlossene Silhouette
  function treeGeometry(type) {
    const arr = { pos: [], nor: [], col: [] }, r = mulberry32(type ? 31 : 17), m = new THREE.Matrix4(), tmp = new THREE.Color();
    const bark = new THREE.Color(type ? 0x4a382b : 0x33261c);
    const trunkH = type ? 8.4 : 3.2;
    pushGeo(arr, new THREE.CylinderGeometry(type ? 0.07 : 0.14, type ? 0.24 : 0.3, trunkH, 6), m.makeTranslation(0, trunkH / 2, 0), () => bark);
    const layers = type ? 6 : 7, y0 = type ? 2.3 : 1.2, top = type ? 9.2 : 9.0;
    const cLow = new THREE.Color().setRGB(...(type ? [0.030, 0.062, 0.012] : [0.006, 0.020, 0.008])), cHigh = new THREE.Color().setRGB(...(type ? [0.105, 0.175, 0.040] : [0.026, 0.066, 0.022]));
    for (let i = 0; i < layers; i++) {
      const t = i / (layers - 1), y = lerp(y0, top - 1.6, t), rad = lerp(type ? 1.55 : 2.25, 0.5, Math.pow(t, 0.85)) * (0.9 + r() * 0.2), h = lerp(2.6, 1.7, t) * (type ? 0.8 : 1);
      const NS = 10, cone = new THREE.ConeGeometry(rad, h, NS, 1, true);
      const cp = cone.attributes.position, jit = []; for (let k = 0; k <= NS; k++) jit.push(k % 2 ? 0.58 + r() * 0.12 : 1.02 + r() * (type ? 0.4 : 0.22)); jit[NS] = jit[0];
      for (let k = 0; k < cp.count; k++) { const yy = cp.getY(k); if (yy < h / 2 - 0.01) { const ai = Math.round((Math.atan2(cp.getX(k), cp.getZ(k)) / TAU + 1) * NS) % NS, f = jit[ai], low = yy < -h / 2 + 0.01; cp.setX(k, cp.getX(k) * (low ? f : lerp(1, f, 0.5))); cp.setZ(k, cp.getZ(k) * (low ? f : lerp(1, f, 0.5))); if (low) cp.setY(k, yy - (f > 0.9 ? 0.42 : 0.05)); } }
      cone.computeVertexNormals();
      const shade = 0.75 + r() * 0.4;
      pushGeo(arr, cone, m.makeRotationY(r() * TAU).setPosition((r() - 0.5) * 0.15, y + h / 2, (r() - 0.5) * 0.15), (x, yy) => tmp.copy(cLow).lerp(cHigh, clamp((yy - y) / h * 0.85 + t * 0.25, 0, 1)).multiplyScalar(shade).clone());
    }
    return toGeo(arr);
  }
  // Nadelbaum aus Astkarten: hängende Äste mit Zweigtextur, spiralig um den Stamm gesetzt (Fichte = 0, Lärche = 1). lod 0/1/2 = 112/76/34 Äste (Stufe „Niedrig“ nimmt stattdessen die Kegelbäume);
  // ein dunkler, gezackter Kern gibt dem Baum Masse, die Astkarten ragen daraus hervor und zeichnen den gefiederten Umriss.
  function conifer(type, lod) {
    const r = mulberry32((type ? 31 : 17) + lod * 5), pos = [], nor = [], col = [], uv = [];
    const H = type ? 9.0 : 9.6, R = type ? 2.0 : 2.45, tint = type ? [0.63, 0.69, 0.38] : [0.40, 0.49, 0.41];
    const V = (x, y, z, nx, ny, nz, u, v, s) => { const l = 1 / Math.hypot(nx, ny, nz); pos.push(x, y, z); nor.push(nx * l, ny * l, nz * l); uv.push(u, v); col.push(tint[0] * s, tint[1] * s, tint[2] * s); };
    const quad = (a, b, c, d) => { for (const v of [a, b, c, b, d, c]) V(...v); };
    // Stamm
    const seg = lod === 0 ? 8 : 6, r0 = type ? 0.2 : 0.25, bk = type ? [1.0, 1.0, 1.9] : [1.6, 1.3, 1.25];
    for (let s = 0; s < seg; s++) {
      const a0 = s / seg * TAU, a1 = (s + 1) / seg * TAU, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), u0 = 0.08 + 0.34 * s / seg, u1 = 0.08 + 0.34 * (s + 1) / seg;
      const B = (c, sn, y, rr, u) => { pos.push(c * rr, y, sn * rr); nor.push(c, 0.1, sn); uv.push(u, 0.035); col.push(bk[0] * 0.8, bk[1] * 0.8, bk[2] * 0.8); };
      B(c0, s0, 0, r0, u0); B(c0, s0, H * 0.97, 0.03, u0); B(c1, s1, 0, r0, u1); B(c0, s0, H * 0.97, 0.03, u0); B(c1, s1, H * 0.97, 0.03, u1); B(c1, s1, 0, r0, u1);
    }
    // Kern: gestapelte, gezackte Kegel in dunklem Nadelgrün
    const y0 = type ? 2.3 : 1.2, V0 = 0.125, NC = lod === 2 ? 4 : 6, NS = lod === 2 ? 6 : 8;
    for (let i = 0; i < NC; i++) {
      const t = i / (NC - 1), h = lerp(3.1, 2.0, t) * (type ? 0.85 : 1), yb = lerp(y0 + 0.1, H - 0.4 - h, t), rad = lerp(R * (type ? 0.35 : 0.44) * (lod === 2 ? 1.16 : 1), 0.3, Math.pow(t, 0.85)), rot = r() * TAU, sh = (type ? 0.5 : 0.62) * (0.85 + r() * 0.3) * lerp(0.8, 1.1, t);
      const P = k => { const a = rot + k / NS * TAU, f = (k % 2 ? 0.66 : 1.08) * rad; return [Math.cos(a) * f, yb - (k % 2 ? 0 : 0.34), Math.sin(a) * f, Math.cos(a), 0.55, Math.sin(a), 0.75, 0.035, sh * 0.6]; };
      for (let k = 0; k < NS; k++) { const am = rot + (k + 0.5) / NS * TAU; V(...P(k)); V(...P(k + 1)); V(0, yb + h, 0, Math.cos(am), 0.9, Math.sin(am), 0.75, 0.035, sh); }
    }
    // Äste: goldener Winkel statt Quirlen (keine „Teller“), unten lang und hängend, zum Wipfel kurz und aufstrebend
    const NB = Math.round([112, 76, 34][lod] * (type ? 0.75 : 1));
    for (let i = 0; i < NB; i++) {
      const t = Math.pow(i / (NB - 1), 0.92), y = lerp(y0, H - 0.25, t) + (r() - 0.5) * 0.2;
      const l = (R * Math.pow(1 - t, 0.82) * (0.72 + 0.28 * smooth(-0.02, 0.14, t)) + 0.32) * (0.8 + r() * 0.4), w = l * [0.35, 0.40, 0.48][lod] * (1 + t * 0.35);
      const a = i * 2.39996 + (r() - 0.5) * 0.7, ca = Math.cos(a), sa = Math.sin(a);
      const a1 = lerp(type ? 0.05 : -0.1, 0.75, t * t) + (r() - 0.5) * 0.16, a2 = lerp(type ? -0.3 : -0.46, -0.1, t) + (r() - 0.5) * 0.14;
      const sh = (0.78 + r() * 0.44) * lerp(0.7, 1.15, t), rows = [];
      for (const s of [0, 0.5, 1]) {
        const out = 0.04 + l * s * (1 - 0.12 * t), yy = y + l * (a1 * s + a2 * s * s), ws = w * (s === 0 ? 0.5 : 1), dip = s === 0 ? 0 : w * 0.2, c = sh * lerp(0.42, 1.0, s), ny = 0.9 - s * 0.3, nr = 0.3 + s * 0.55;
        rows.push([[ca * out + sa * ws, yy - dip, sa * out - ca * ws, ca * nr + sa * 0.35, ny, sa * nr - ca * 0.35, 0, lerp(V0, 0.985, s), c],
          [ca * out - sa * ws, yy - dip, sa * out + ca * ws, ca * nr - sa * 0.35, ny, sa * nr + ca * 0.35, 1, lerp(V0, 0.985, s), c]]);
      }
      quad(rows[0][0], rows[0][1], rows[1][0], rows[1][1]); quad(rows[1][0], rows[1][1], rows[2][0], rows[2][1]);
      // Zweite, steilere Zweigfläche: Volumen auch aus flachem Blickwinkel, kein geschlossener Kegel.
      if (lod < 2 && i % 2 === 0) {
        const crossed = rows.map(row => row.map(v => { const p = v.slice(), side = (v[0] * sa - v[2] * ca); p[0] -= sa * side * 0.65; p[2] += ca * side * 0.65; p[1] += side * 0.8; return p; }));
        quad(crossed[0][0], crossed[0][1], crossed[1][0], crossed[1][1]); quad(crossed[1][0], crossed[1][1], crossed[2][0], crossed[2][1]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }
  const WIND_SWAY = `#include <begin_vertex>
    #ifdef USE_INSTANCING
    { float ph = instanceMatrix[3].x*0.21 + instanceMatrix[3].z*0.17; float sw = transformed.y*transformed.y*0.0022*uWind;
      transformed.x += (sin(uTime*1.1+ph) + 0.4*sin(uTime*2.7+ph*1.7))*sw; transformed.z += cos(uTime*0.9+ph)*sw*0.6; }
    #endif`;
  // Gibt Bäume und Felsen der vorigen Karte frei (Instanzdaten, Geometrien der Detailstufen, Materialien)
  function disposeForest() {
    const geos = new Set(), mats = new Set();
    for (const m of treeMeshes.concat(rockMesh ? [rockMesh] : [])) {
      scene.remove(m); const d = m.userData;
      for (const g of [m.geometry, d.cone].concat(d.lods || [])) if (g) geos.add(g);
      for (const x of [m.material, m.customDepthMaterial, d.depth].concat(d.mats || [])) if (x) mats.add(x);
      m.dispose();
    }
    for (const g of geos) g.dispose(); for (const x of mats) { if (x.map) x.map.dispose(); x.dispose(); }
    treeMeshes = []; treeIndex = []; rockMesh = null;
  }
  function buildForest() {
    disposeForest();
    // larch: Die Nadeln der Lärche (alles Grüne – Stamm und Rinde bleiben) nehmen die Farbe der Jahreszeit an: uLarch.rgb je Helligkeit, .a = Anteil.
    // Ein bloßes Einfärben über die Instanzfarbe reicht nicht – die Zweigtextur ist selbst grün, mehr als Olivgrün käme dabei nicht heraus.
    const sway = (sh, larch) => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind; sh.uniforms.uSnowAmt = U.uSnowAmt; if (larch) sh.uniforms.uLarch = WU.uLarch;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind;').replace('#include <begin_vertex>', WIND_SWAY);
      // Winter: Schnee auf allem, was nach oben weist – das dunkle Innere bleibt grün
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnowAmt;' + (larch ? ' uniform vec4 uLarch;' : ''))
        .replace('#include <color_fragment>', `#include <color_fragment>
          ${larch ? '{ vec3 dc = diffuseColor.rgb; float nd = smoothstep(0.08, 0.3, (dc.g - max(dc.r, dc.b))/max(dc.g, 1e-4)); diffuseColor.rgb = mix(dc, dc.g*uLarch.rgb, nd*uLarch.a); }' : ''}
          if (uSnowAmt > 0.01) { float up = dot(normalize(vNormal), viewMatrix[1].xyz);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80,0.86,0.94), uSnowAmt*smoothstep(0.3, 0.8, up)*smoothstep(0.012, 0.05, diffuseColor.g)*0.88); }`);
    };
    // Kulissenbäume
    const mkFar = larch => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
      m.onBeforeCompile = sh => sway(sh, larch); m.customProgramCacheKey = () => 'alm-fartree' + (larch ? '-l' : ''); return m; };
    const farMat = mkFar(false), farLarch = mkFar(true);
    // Bäume auf der Alm: Astkarten mit Durchsicht; beidseitig gleich beleuchtet, leichter Lichtdurchschein
    const bt = Tex.branch();
    const mkCard = larch => { const cardMat = new THREE.MeshLambertMaterial({ map: bt, alphaTest: 0.24, vertexColors: true, side: THREE.DoubleSide });
    cardMat.customProgramCacheKey = () => 'alm-conifer' + (larch ? '-l' : '');
    cardMat.onBeforeCompile = sh => {
      sway(sh, larch);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          { float bl = pow(max(dot(normalize(vViewPosition), -directionalLights[0].direction), 0.), 3.); reflectedLight.directDiffuse *= 1. + bl*0.9; }
          #endif`);
    }; return cardMat; };
    const cardMat = mkCard(false), cardLarch = mkCard(true);
    const cardDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: bt, alphaTest: 0.24 });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), ic = new THREE.Color(), rc = mulberry32(88);
    // Die Bäume der Alm liegen in Kacheln (Fichten 3 × 3, die selteneren Lärchen 2 × 2 – wenige Zeichenaufrufe): was Kamera und Schattenkamera nicht sehen, wird gar nicht erst gezeichnet.
    // Größere Karten: Die Bäume einer Kachel stehen in gemischter Reihenfolge, damit sich ferne Kacheln auf „Niedrig“/„Mittel“
    // gleichmäßig ausdünnen lassen (treeLod). Die Karte „klein“ bleibt, wie sie war.
    const thin = Terrain.map.size !== 'klein', mix = mulberry32(4242);
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(mix() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
    const make = (type, list, far, lods, cone) => {
      const lm = type === 1, fm = lm ? farLarch : farMat, cm = lm ? cardLarch : cardMat;
      const mesh = new THREE.InstancedMesh(far ? cone : lods[1], far ? fm : cm, list.length);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = !far;
      list.forEach((ti, k) => {
        const t = World.trees[ti]; treeIndex[ti] = { mesh, k };
        m4.compose(p.set(t.x, Terrain.h(t.x, t.z) - 0.15, t.z), q.setFromEuler(e.set(0, t.rot, 0)), s.set(t.s, t.s * (0.9 + (ti % 7) * 0.04), t.s));
        mesh.setMatrixAt(k, m4);
        const v = 0.8 + rc() * 0.42, w = rc();                       // jeder Baum etwas anders: heller/dunkler, gelblicher/bläulicher
        mesh.setColorAt(k, ic.setRGB(v * (0.92 + w * 0.2), v, v * (1.08 - w * 0.22)));
      });
      if (!far) { mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 3; }
      mesh.userData = { far, total: list.length, lods, type, cone, thin, mats: far ? null : [fm, cm], depth: far ? null : cardDepth };
      treeMeshes.push(mesh); scene.add(mesh);
    };
    // Baumarten 2 (Zirbe) und 3 (Latsche) gibt es nur im Hochgebirge: gedrungene bzw. flach am Boden liegende Abwandlungen der Fichte
    const VAR = { 2: [1.12, 0.74], 3: [1.5, 0.23] }, vary = (g, v) => { g.scale(v[0], v[1], v[0]); return g; };
    for (let type = 0; type < 4; type++) {
      if (type > 1 && !World.trees.some(t => t.type === type)) continue;
      const v = VAR[type], bt0 = v ? 0 : type;
      const lods = [conifer(bt0, 0), conifer(bt0, 1), conifer(bt0, 2)], cone = treeGeometry(bt0), tiles = [], farList = [], MH = Terrain.HALF, CH = Math.round((type ? 2 : 3) * MH / 128), cell = MH * 2 / CH;
      if (v) { for (const g of lods) vary(g, v); vary(cone, v); }
      World.trees.forEach((t, i) => {
        if (t.type !== type) return;
        if (i >= World.playTreeCount) { farList.push(i); return; }
        const k = clamp(Math.floor((t.x + MH) / cell), 0, CH - 1) + clamp(Math.floor((t.z + MH) / cell), 0, CH - 1) * CH;
        (tiles[k] || (tiles[k] = [])).push(i);
      });
      for (const list of tiles) if (list) make(type, thin ? shuffle(list) : list, false, lods, cone);
      make(type, farList, true, null, cone);
    }
    // Felsen: unregelmäßig verformt, halb kantig/halb glatt schattiert, oben bemoost
    const rockGeo = detail => {
    const rg = new THREE.IcosahedronGeometry(1, detail), rp = rg.attributes.position, N = Terrain.noise, cols = [], acc = {}, fn = [];
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i);
      const f = 0.82 + 0.34 * N.n2(x * 1.1 + y * 0.8 + 3, z * 1.1 - y * 0.6) + 0.14 * N.n2(x * 2.9 + 7, z * 2.9 + y * 2.1);
      rp.setXYZ(i, x * f, Math.max(y * f * 0.78, -0.5), z * f);
    }
    rg.computeVertexNormals();
    const rn = rg.attributes.normal, key = i => rp.getX(i).toFixed(3) + rp.getY(i).toFixed(3) + rp.getZ(i).toFixed(3);
    for (let i = 0; i < rp.count; i++) { const a = acc[key(i)] || (acc[key(i)] = [0, 0, 0]); a[0] += rn.getX(i); a[1] += rn.getY(i); a[2] += rn.getZ(i); fn.push(rn.getX(i), rn.getY(i), rn.getZ(i)); }
    for (let i = 0; i < rp.count; i++) {
      const a = acc[key(i)], l = 1 / Math.hypot(a[0], a[1], a[2]), nx = lerp(fn[i * 3], a[0] * l, 0.7), ny = lerp(fn[i * 3 + 1], a[1] * l, 0.7), nz = lerp(fn[i * 3 + 2], a[2] * l, 0.7), nl = 1 / Math.hypot(nx, ny, nz);
      rn.setXYZ(i, nx * nl, ny * nl, nz * nl);
      const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), v = 0.2 + 0.1 * N.n2(x * 2.3, z * 2.3 + y * 1.7) + 0.05 * N.n2(x * 6, z * 6 + y * 5), moss = smooth(0.3, 0.75, a[1] * l + 0.5 * N.n2(x * 1.7 + 9, z * 1.7)) * 0.55;
      cols.push(lerp(v * 1.03, 0.075, moss), lerp(v, 0.105, moss), lerp(v * 0.95, 0.04, moss) * (y < -0.2 ? 0.7 : 1));
    }
    rg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); return rg; };
    const rgs = [rockGeo(1), rockGeo(2)];
    rockMesh = new THREE.InstancedMesh(rgs[1], Tex.weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })), World.rocks.length);
    World.rocks.forEach((r, i) => { m4.compose(p.set(r.x, Terrain.h(r.x, r.z) - r.s * 0.15, r.z), q.setFromEuler(e.set(r.tilt, r.rot, r.tilt * 0.5)), s.set(r.s, r.s * 0.8, r.s * 1.2)); rockMesh.setMatrixAt(i, m4); });
    rockMesh.castShadow = true; rockMesh.receiveShadow = true; rockMesh.frustumCulled = false; rockMesh.userData.lods = rgs; scene.add(rockMesh);
  }
  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
  function setTree(i, scale) {
    const ti = treeIndex[i], t = World.trees[i]; if (!ti) return;
    _m.compose(_p.set(t.x, Terrain.h(t.x, t.z) - 0.15, t.z), _q.setFromEuler(_e.set(0, t.rot, 0)), _s.set(t.s * scale, t.s * scale, t.s * scale));
    ti.mesh.setMatrixAt(ti.k, _m); ti.mesh.instanceMatrix.needsUpdate = true;
  }
  function treeClone(i) {              // für die Fall-Animation
    const ti = treeIndex[i], t = World.trees[i];
    const m = new THREE.Mesh(ti.mesh.geometry, ti.mesh.material); m.castShadow = true; if (ti.mesh.customDepthMaterial) m.customDepthMaterial = ti.mesh.customDepthMaterial;
    m.position.set(t.x, Terrain.h(t.x, t.z) - 0.15, t.z); m.rotation.y = t.rot; m.scale.setScalar(t.s); return m;
  }
  function syncTrees(S) {
    for (let i = 0; i < World.playTreeCount; i++) setTree(i, S.trees[i] === undefined ? 1 : S.trees[i] === -1 ? 0 : 0.0001);
  }
  // Astkarten je Baum: 80 / 48 / 22. Jede Baumkachel wählt ihre Stufe nach dem Abstand zur Kamera – in der Totalen
  // sind die feinen Zweige ohnehin kleiner als ein Bildpunkt.
  let lodT = 0;
  function treeLod() {
    const q = GfxCore.quality, cp = GfxCore.camera.position;
    for (const m of treeMeshes) {
      const d = m.userData; if (!d.lods) continue;
      const dist = cp.distanceTo(m.boundingSphere.center) - m.boundingSphere.radius, g = q.det ? d.lods[Math.min(2, q.tree + (q.treeFar && dist > q.treeFar ? 1 : 0) + (q.treeFar && dist > q.treeFar * 2.7 ? 1 : 0))] : d.cone;
      if (m.geometry !== g) m.geometry = g;
      // Dichte in der Ferne (nur größere Karten, nur Stufen mit ausgedünnter Kulisse): weit entfernte Kacheln zeichnen einen Teil ihrer Bäume
      if (d.thin) m.count = dist > 150 ? Math.ceil(d.total * Math.max(q.trees, 0.5)) : d.total;
    }
  }
  // „Niedrig“: auch die Bäume der Alm als geschichtete Kegel ohne Durchsicht – Alpha-Test ist gerade auf Mobil-Grafikchips teuer,
  // und die Stufe darf nicht langsamer sein als früher. Ab „Mittel“ Astkarten mit durchscheinender Zweigtextur.
  function applyQuality(q) { applyWorldQuality(q); buildGrass(q); }
  function applyWorldQuality(q) {
    for (const m of treeMeshes) {
      const d = m.userData; m.count = d.far ? Math.floor(d.total * q.trees) : d.total;
      if (d.mats) { m.material = d.mats[q.det ? 1 : 0]; m.customDepthMaterial = q.det ? d.depth : undefined; }
    }
    rockMesh.geometry = rockMesh.userData.lods[q.rock];
    if (q.det) terrainMat.defines.T_DETAIL = 1; else delete terrainMat.defines.T_DETAIL;
    terrainMat.needsUpdate = true;
    lodT = 0; treeLod();
  }
  // Kartenwechsel ('map:build'): Maske, Gelände, Bach, Wald und Felsen der neuen Karte aufbauen, die alten freigeben.
  // Gras und Blumen hängen nur an der Kamera (Höhen- und Maskentextur kommen über die Uniforms) und bleiben stehen.
  function rebuildMap() {
    if (!scene) return;
    buildMask(); buildTerrain(); buildWater(); buildForest();
    applyWorldQuality(GfxCore.quality);
    seasonNow = ''; seasonSnap = true; maskDirty = false;
  }

  function init(sc) {
    scene = sc;
    noiseT = Tex.noiseTex(); WU.uNoiseTex.value = noiseT;
    buildMask(); buildTerrain(); buildWater(); buildForest();
    Bus.on('quality', applyQuality);
    Bus.on('map:build', rebuildMap);
    Bus.on('state:new', () => { seasonSnap = true; });      // neuer/geladener Spielstand: Jahreszeit sofort, ohne Überblendung
  }
  // Jahreszeit: Wiese färbt sich (Frühling frisch, Herbst gelb), Blumen blühen nur im Frühling und Sommer, die Lärchen werden
  // im Herbst golden und stehen im Winter kahl; die Schneegrenze sinkt und steigt allmählich statt zu springen.
  const MEADOW = { fruehling: [0.88, 1.12, 0.8], sommer: [1, 1, 1], herbst: [1.75, 0.95, 0.5], winter: [0.95, 0.74, 0.5] },
    // Lärchennadeln: [r, g, b je Helligkeit, Anteil] – im Frühling hellgrün, im Herbst goldgelb, im Winter kahl (graubraunes Geäst)
    LARCH = { fruehling: [0.55, 1.2, 0.25, 0.8], sommer: [0.55, 1.2, 0.25, 0], herbst: [2.4, 1.75, 0.22, 1], winter: [0.9, 0.72, 0.5, 1] }, FLOWER = { fruehling: 1, sommer: 1, herbst: 0.22, winter: 0 };
  let seasonNow = '', seasonSnap = true;
  function applySeason(dt) {
    const S = Sim.S, sn = S && SEASONS[S.season] ? S.season : 'sommer', def = SEASONS[sn], k = seasonSnap ? 1 : Math.min(1, dt * 0.12), t = WU.uSeasonT.value;
    seasonNow = sn;
    { const lc = LARCH[sn] || LARCH.sommer, u = WU.uLarch.value, kc = u.w < 0.02 ? 1 : k; u.x = lerp(u.x, lc[0], kc); u.y = lerp(u.y, lc[1], kc); u.z = lerp(u.z, lc[2], kc); u.w = lerp(u.w, lc[3], k); }
    const g = MEADOW[sn] || def.grass || [1, 1, 1], hk = WU.uLand.value === 1 ? [1.12, 0.9, 0.7] : [1, 1, 1];   // Hochgebirge: kurzes, falbes Gras
    t.r = lerp(t.r, g[0] * hk[0], k); t.g = lerp(t.g, g[1] * hk[1], k); t.b = lerp(t.b, g[2] * hk[2], k);
    WU.uFlower.value = lerp(WU.uFlower.value, FLOWER[sn] === undefined ? 1 : FLOWER[sn], k);
    // im Hochgebirge liegt die Schneegrenze auch im Sommer tief: die Grate ringsum bleiben weiß
    // Bergalm: eigene Schneegrenze je Jahreszeit (Terrain.LANDS.x.snow) – im Herbst liegt oben schon Schnee, unten ist es noch grün
    const ls = Terrain.LANDS[Terrain.map.land].snow, line = ls && ls[sn] !== undefined ? ls[sn] : WU.uLand.value === 1 ? Math.min(WU.uSnow.value, 138) : WU.uSnow.value;
    WU.uSnowS.value = lerp(WU.uSnowS.value, line, k);
    if (ls) U.uSnowAmt.value = lerp(U.uSnowAmt.value, smooth(120, 45, WU.uSnow.value), k);   // Schnee auf Dächern und Bäumen richtet sich nach der Jahreszeit im Tal
    else U.uSnowAmt.value = Math.max(smooth(120, 45, WU.uSnowS.value), WU.uFresh.value * 0.85);   // Neuschnee liegt auch auf Dächern und Bäumen
    seasonSnap = false;
  }
  const GS_LOG = Math.log(1.25);   // Stufenfaktor des Grasfensters – im Shader als exp2(Stufe · 0,32193) (siehe grassSetup)
  function update(dt, focus, wet, camDist) {
    applySeason(dt);
    WU.uCenter.value.set(focus.x, focus.z); WU.uGFar.value = clamp((camDist - 40) / 110, 0, 1) * 0.9;
    WU.uGWide.value = clamp(camDist / 15, 1.15, 6);
    // Totale auf größeren Karten (Kamera weiter weg als auf „klein“ möglich): das Grasfenster wächst mit, statt als Fleck zu enden.
    // Weder stufenlos für alle Halme (dann wanderte bei jedem Zoomschritt die ganze Wiese) noch in festen Stufen für alle zugleich
    // (dann setzten sich an jeder Schwelle alle Halme und Blumen schlagartig neu): uGSt ist die gleitende Stufe, und jeder Halm wechselt
    // im Shader an seinem eigenen Punkt der Zoomstrecke in die nächste Fensterstufe – ausgeblendet, nie sichtbar springend.
    // Ohne Zustand: dieselbe Entfernung ergibt immer dasselbe Bild, gleich aus welcher Richtung gezoomt wurde.
    WU.uGSt.value = Math.max(0, Math.log(camDist / 165) / GS_LOG);
    U.uWet.value = lerp(U.uWet.value, wet, Math.min(1, dt * 0.2));
    lodT -= dt; if (lodT <= 0) { lodT = 0.3; treeLod(); }
    maskTimer -= dt;
    if (maskDirty && maskTimer <= 0) { maskT.needsUpdate = true; maskDirty = false; maskTimer = 0.4; }
  }
  return { init, update, stampBuilding, rebuildMask, trample, setTree, treeClone, syncTrees, pushGeo, toGeo, WU };
})();
