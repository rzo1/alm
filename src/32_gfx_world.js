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
    stone: { S: [512, 512, 1024, 2048], m: 5.13, d: 0.075, rep: 0.5, ao: 1.5, src: `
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
    wood: { S: [512, 512, 1024, 2048], m: 5.13, d: 0.03, rep: 0.5, ao: 1.3, src: `
      #define ROWS 22
      #define WOODPL
` + WOOD_SRC },
    // Balken und schmale Teile: dieselbe Faser ohne Bretterfugen
    timber: { S: [512, 512, 1024, 2048], m: 5.13, d: 0.022, rep: 0.5, ao: 1.1, src: `
      #define ROWS 16
` + WOOD_SRC },
    // Handgespaltene Lärchenschindeln: v läuft zur Traufe; unterschiedlich lange, schräge, gerissene Brettchen
    shingle: { S: [512, 512, 1024, 2048], m: 5.13, d: 0.055, rep: 0.5, ao: 1.7, src: `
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
  return { mk, tex, tileNoise, noiseTex, wood, pbr, bakeAll, weather };
})();

// Grundfarbe der Almwiese – gemeinsam für Boden und Halme, damit beides zu einer Fläche verschmilzt
const GLSL_MEADOW = `
vec3 meadowCol(float n1, float n2, float n4){
  vec3 g = mix(vec3(0.036,0.078,0.018), vec3(0.085,0.135,0.030), n1);
  g = mix(g, vec3(0.150,0.152,0.050), smoothstep(0.45,0.9,n2)*0.42);
  g = mix(g, vec3(0.028,0.068,0.026), smoothstep(0.55,0.25,n4)*0.3);
  g = mix(g, vec3(0.026,0.082,0.024), smoothstep(0.48,0.18,n2)*0.42);                       // feuchte, sattgrüne Mulden
  g = mix(g, vec3(0.128,0.118,0.040), smoothstep(0.55,0.85,n1)*smoothstep(0.35,0.65,n2)*0.30); // magere, falbe Rücken
  return mix(vec3(dot(g, vec3(0.25,0.65,0.10))), g, 0.80)*vec3(1.05,0.93,1.0);              // gedeckt wie echte Bergwiesen – das helle Licht bringt die Leuchtkraft
}
// Fahrweg: zwischen den Radspuren bleibt eine Grasnarbe stehen (nur auf dem Karrenweg ins Tal; Verlauf wie Terrain.pathX)
float pathX(float z){ return -5. + 9.*sin(z*0.028 + 1.) + 3.*sin(z*0.07); }
float pathMask(vec2 p, float r){ float x = p.x - pathX(p.y); return r*(1. - 0.72*exp(-x*x*7.)*smoothstep(17., 24., p.y)); }`;

const GfxWorld = (() => {
  const U = GfxCore.U;
  let scene, noiseT, heightT, maskC, maskG, maskT, maskBase, maskDirty = false, maskTimer = 0;
  let terrainMat, grass, flowers, water, treeMeshes = [], treeIndex = [], rockMeshes = [], nearTrees = [], nearSet = new Set(), treeScale = [], decoMeshes = [], decoItems = [], blocked = [], terrainInner, terrainOuter, terrainRing, drawnH = (x, z) => Terrain.h(x, z);
  const WU = { uNoiseTex: { value: null }, uHeightTex: { value: null }, uMaskTex: { value: null }, uCenter: { value: new THREE.Vector2() }, uGW: { value: 150 }, uGSt: { value: 0 }, uGFar: { value: 0 }, uGWide: { value: 1 }, uGFade: { value: 0 },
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
    uDRock: { value: null }, uDGrav: { value: null }, uDTurf: { value: null },   // Detailtexturen (Natur.detailTextures, ab „Hoch“)
    uNearCut: { value: 0 },                                                      // Äste näher als dieser Abstand zur Kamera werden ausgeblendet (m)
    uDeco: { value: new THREE.Vector4(0, 0, 40, 0) },                            // Unterwuchs: Mitte x/z, Reichweite, Anteil 0…1
    uLeafT: { value: new THREE.Color(1, 1, 1) }, uBloom: { value: 1 },           // Laub der Farne und Zwergsträucher je Jahreszeit, Blüte
    uWet: U.uWet, uSkyRefl: U.uSkyRefl, uTime: U.uTime, uSnowAmt: U.uSnowAmt };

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
      dirt = Math.max(dirt, (1 - smooth(3.2, 8.6, dist2(x, z, 2, 9) + n * 3 + Terrain.noise.n2(x * 0.17 + 5, z * 0.17) * 2.6)) * 0.85);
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
    const def = BUILDINGS[b.type], r = Sim.rectOf(b.type, b.x, b.z, b.rot); blocked.push([r.x0 - 1.4, r.x1 + 1.4, r.z0 - 1.4, r.z1 + 1.4]); decoAt = null;   // Unterwuchs weicht dem Gebäude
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
    blocked = []; decoAt = null; for (const b of buildings) stampBuilding(b);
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
        varying vec3 vWP; varying vec3 vWN; uniform sampler2D uNoiseTex, uMaskTex, uLandTex, uBackTex, uDRock, uDGrav, uDTurf; uniform float uSnowS, uWet, uMapW, uMapH, uLand, uTL, uFresh, uFreshY, uTime, uSnowAmt; uniform vec3 uSkyRefl, uSeasonT; float tRough, tHgt, tSky;
        ${GLSL_MEADOW}
        vec3 bumpN(vec3 sp, vec3 N, float h){
          vec3 sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1);
          vec3 grad = sign(det)*(dFdx(h)*r1 + dFdy(h)*r2);
          return normalize(abs(det)*N - grad);
        }
        #ifdef T_HI
        // Detailtexturen: RG Neigung, B Höhe, A Tönung. tG sammelt die Neigung in Weltrichtungen; die Normale wird erst am Schluss gekippt.
        vec3 tG;
        #ifdef T_GRAD
        vec4 det(sampler2D t, vec2 p, vec2 dx, vec2 dy, float s){ return textureGrad(t, p*s, dx*s, dy*s); }
        #else
        // „Hoch“: Verkleinerungsstufe einmal je Abfrage aus der Bildpunktgröße – ohne anisotrope Filterung, dafür viel billiger
        vec4 det(sampler2D t, vec2 p, vec2 dx, vec2 dy, float s){ return textureLod(t, p*s, 0.25*log2(max(dot(dx,dx)*dot(dy,dy), 1e-20)) + log2(s*1024.) - 0.35); }
        #endif
        vec2 slp(vec4 a){ return a.rg*2. - 1.; }
        vec2 rockTri(vec3 p, vec3 dx, vec3 dy, vec3 w, float s, inout vec3 g, float k){
          vec2 r = vec2(0.);
          if (w.x > 0.02) { vec4 a = det(uDRock, p.zy, dx.zy, dy.zy, s); r += w.x*a.ba; g += w.x*k*vec3(0., a.g*2.-1., a.r*2.-1.); }
          if (w.z > 0.02) { vec4 a = det(uDRock, p.xy + 3.7, dx.xy, dy.xy, s); r += w.z*a.ba; g += w.z*k*vec3(a.rg*2.-1., 0.); }
          if (w.y > 0.02) { vec4 a = det(uDRock, p.xz + 9.1, dx.xz, dy.xz, s); r += w.y*(s < 0.1 ? mix(vec2(0.55), a.ba, 0.4) : a.ba); g += w.y*k*(s < 0.1 ? 0.4 : 1.)*vec3(a.r*2.-1., 0., a.g*2.-1.); }   // von oben gesehen gibt es keine Bänke
          return r;
        }
        #endif
        vec3 terrainAlbedo(vec3 wp, vec3 n){
          float n1 = texture2D(uNoiseTex, wp.xz*0.0037).r, n2 = texture2D(uNoiseTex, wp.xz*0.021).g, n3 = texture2D(uNoiseTex, wp.xz*0.13).b;
          float n4 = texture2D(uNoiseTex, wp.xz*0.0009+0.3).g;
          #ifdef T_DETAIL
          vec3 fine = texture2D(uNoiseTex, wp.xz*0.61+0.17).rgb; float n5 = fine.b, n6 = fine.g;
          #else
          float n5 = n3, n6 = n2;
          #endif
          float slope = 1.-n.y;
          vec3 wdx = dFdx(wp), wdy = dFdy(wp); float foot = max(length(wdx.xz), length(wdy.xz));   // Meter je Bildpunkt
          #ifdef T_HI
          tG = vec3(0.);
          vec4 tf = det(uDTurf, wp.xz, wdx.xz, wdy.xz, 0.27), tf2 = det(uDTurf, mat2(0.8,0.6,-0.6,0.8)*wp.xz, mat2(0.8,0.6,-0.6,0.8)*wdx.xz, mat2(0.8,0.6,-0.6,0.8)*wdy.xz, 0.071);
          vec4 gv = vec4(0.5), gv2 = gv, mk0 = texture2D(uMaskTex, wp.xz/uMapW+0.5);
          float fanN = slope > 0.03 ? texture2D(uNoiseTex, wp.xz*0.0061 + 0.13).g*0.7 + n2*0.32 + smoothstep(0.10, 0.30, slope)*0.22 : 0.;
          bool gvl = fanN > 0.55 || mk0.g > 0.01 || uLand > 0.5;                          // Geröll nur dort abtasten, wo es vorkommt (Hang, Ufer, Hochgebirge)
          if (gvl) { gv = det(uDGrav, wp.xz, wdx.xz, wdy.xz, 0.31); gv2 = det(uDGrav, wp.zx, wdx.zx, wdy.zx, 0.067); }
          float ste = smoothstep(0.17, 0.21, slope);
          if (ste > 0.) {   // steile Böschungen: Narbe und Geröll von der Seite projizieren, sonst zögen sie Schlieren
            bool xz = n.z*n.z > n.x*n.x; vec2 q = xz ? wp.xy : wp.zy, qx = xz ? wdx.xy : wdx.zy, qy = xz ? wdy.xy : wdy.zy;
            tf = mix(tf, det(uDTurf, q, qx, qy, 0.27), ste); if (gvl) gv = mix(gv, det(uDGrav, q, qx, qy, 0.31), ste); tf2 = mix(tf2, det(uDTurf, q, qx, qy, 0.071), ste);
          }
          float nahK = smoothstep(0.024, 0.010, sqrt(length(wdx.xz)*length(wdy.xz)))*(1.-ste);
          if (nahK > 0.) {   // dicht vor der Kamera: feinere Lage aus kurzen Halmen, sonst verschwimmt die Narbe
            mat2 nr = mat2(0.36,0.93,-0.93,0.36); vec4 tn = det(uDTurf, nr*wp.xz, nr*wdx.xz, nr*wdy.xz, 1.13); vec2 ns = slp(tn);
            tf.a = clamp(mix(tf.a, 0.5 + (tf.a-0.5)*0.55 + (tn.a-0.5)*1.15, nahK), 0., 1.); tf.rg = clamp(mix(tf.rg, 0.5 + (tf.rg-0.5)*0.45 + (ns*nr)*0.55, nahK), 0., 1.); }
          n5 = clamp((tf.a-0.5)*1.9 + 0.5, 0., 1.); n6 = clamp((tf2.a-0.5)*2.2 + 0.5, 0., 1.);
          #elif defined(T_DETAIL)
          { float f = smoothstep(0.55, 0.10, foot); n5 = mix(0.5, n5, f); n3 = mix(0.5, n3, 0.35 + 0.65*f); }                     // Körnung unter Bildpunktgröße ausblenden statt flimmern
          #endif
          float farN = max(smoothstep(0.25, 1.4, foot), smoothstep(260., 620., length(vViewPosition)));
          if (uLand > 0.5) {
            // Steilwände: Von oben projiziert zöge sich die Körnung zu senkrechten Schlieren – dort von der Seite projizieren (zwei Ebenen, nach der Normalen gemischt)
            float stp = smoothstep(0.42, 0.68, slope), wz = n.z*n.z/max(n.x*n.x + n.z*n.z, 1e-4);
            vec2 sa = vec2(wp.z, wp.y*0.8), sb = vec2(wp.x, wp.y*0.8);
            vec3 sd = mix(texture2D(uNoiseTex, sa*0.13).rgb, texture2D(uNoiseTex, sb*0.13 + 0.37).rgb, wz);
            n3 = mix(n3, sd.b, stp);
            #ifdef T_HI
            #elif defined(T_DETAIL)
            vec3 sf = mix(texture2D(uNoiseTex, sa*0.61 + 0.17).rgb, texture2D(uNoiseTex, sb*0.61 + 0.71).rgb, wz);
            n5 = mix(n5, sf.b, stp); n6 = mix(n6, sf.g, stp);
            #else
            n5 = n3;
            #endif
          }
          // Wiese: Grundfarbe wie die Halme, darüber fleckige Körnung (Halmschatten)
          #ifdef T_HI
          vec3 g = meadowCol(n1, n2, n4) * uSeasonT * (0.06 + 1.18*tf.a + 0.62*tf2.a*(0.7+0.6*n3)) * mix(vec3(1.), vec3(1.12,0.97,0.80), smoothstep(0.55,0.8,tf2.b)*0.5);
          tG.xz += slp(tf)*0.75 + slp(tf2)*0.35;
          #elif defined(T_DETAIL)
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
          #ifdef T_HI
          vec3 rkG = vec3(0.);
          rockM = 0.;
          if (slope + (n2-0.5)*0.16 > 0.125 || wp.y > 110.) {
            // Fels: gebankter Kalk aus drei Maßstäben (Handstück 8 m, Wandstufe 43 m, Bergflanke 260 m), jede Ebene von der Seite projiziert, zu der sie zeigt
            vec3 w = pow(abs(n), vec3(11.)); w /= w.x+w.y+w.z;
            vec2 r1 = rockTri(wp, wdx, wdy, w, 0.125, rkG, 0.95), r2 = rockTri(wp + vec3(0., n1*9., 0.), wdx, wdy, w, 0.023, rkG, 1.05);
            float farK = smoothstep(60., 220., length(vViewPosition)); vec2 r3 = vec2(0.5);
            if (farK > 0.) { vec3 g3 = vec3(0.); r3 = rockTri(wp + vec3(0., n2*22., 0.), wdx, wdy, w, 0.0038, g3, 1.15); rkG += g3*farK; r3 = mix(vec2(0.5), r3, farK); }
            rockM = smoothstep(0.24, 0.36, slope + (n2-0.5)*0.16 + (r2.x-0.5)*0.20 + (r1.x-0.5)*0.09 + (r3.x-0.5)*0.16);
            rockM = max(rockM, smoothstep(140., 205., wp.y + n1*50. + (r2.x-0.5)*50. + (r3.x-0.5)*60.));
            float hz = n.z*n.z > n.x*n.x ? wp.x : wp.z;
            float bandT = texture2D(uNoiseTex, vec2(wp.y*0.021 + n1*0.9, n4*0.7)).g, run = textureGrad(uNoiseTex, vec2(hz*0.085 + n1*0.5, wp.y*0.006), vec2(0.004), vec2(0.004)).g;
            float tone = clamp(0.44 + (r1.y-0.5)*0.95 + (r2.y-0.5)*0.85 + (r3.y-0.5)*0.7 + (bandT-0.5)*0.34, 0., 1.);
            rock = mix(vec3(0.075,0.073,0.071), vec3(0.285,0.270,0.243), tone);
            rock = mix(rock, rock*mix(vec3(0.90,0.98,1.08), vec3(1.16,1.0,0.80), smoothstep(0.35,0.7,bandT)), 0.45);
            rock *= mix(0.55, 1.06, smoothstep(0.16, 0.52, r1.x)) * mix(0.62, 1.08, smoothstep(0.2, 0.62, r2.x));                       // Fugen und Rücksprünge liegen im Schatten
            rock *= 1. - 0.17*smoothstep(0.56, 0.80, run + (r2.y-0.5)*0.2)*smoothstep(0.3, 0.55, slope);                                // dunkle Wasserstreifen
            rock = mix(rock, vec3(0.095,0.115,0.045)*(0.6+0.8*tf.a), smoothstep(0.62,0.78,tf2.a + (r1.x-0.5)*0.4)*smoothstep(0.62,0.3,slope)*0.6*smoothstep(uSnowS, uSnowS-60., wp.y));   // Moos und Rasen auf Absätzen
          }
          #endif
          // Geröll und offene Erde am Übergang von der Wiese zum Fels
          #ifdef T_HI
          // Schuttfächer am Wandfuß: Zungen aus Geröll, die in der Fallrichtung ausfransen
          float fan = smoothstep(0.55, 0.72, fanN)*smoothstep(0.07, 0.17, slope + (gv2.b-0.5)*0.08);
          vec3 debris = mix(vec3(0.095,0.089,0.081), vec3(0.265,0.253,0.228), gv.a*0.55 + gv2.a*0.45)*(0.55+0.65*smoothstep(0.1,0.6,gv.b));
          float debM = smoothstep(0.35, 0.65, fan + (gv.b-0.4)*0.5)*(1.-smoothstep(uMapH*4., uMapH*9., length(wp.xz))*0.5);
          g = mix(g, debris, debM); tG = mix(tG, vec3(slp(gv).x + slp(gv2).x, 0., slp(gv).y + slp(gv2).y)*0.6, debM);
          float scree = 0.;
          tG = mix(tG, rkG, rockM);
          #else
          float scree = smoothstep(0.09, 0.2, slope + (n3-0.5)*0.1)*(1.-rockM);
          #endif
          g = mix(g, mix(vec3(0.13,0.10,0.065), vec3(0.27,0.26,0.24), step(0.55, n5))*(0.6+0.7*n3), scree*0.6*smoothstep(0.35, 0.6, n6));
          vec3 col = mix(g, rock, rockM);
          tRough = mix(0.97, 0.86, rockM); tHgt = mix(hG, n3*0.55 + n5*0.2 + strata*0.3, rockM); tSky = 0.;
          #ifdef T_HI
          tHgt = 0.;
          #endif
          vec2 muv = wp.xz/uMapW+0.5;
          if (muv.x > 0. && muv.x < 1. && muv.y > 0. && muv.y < 1.) {
            vec4 m = texture2D(uMaskTex, muv);
            // Waldboden: Nadelstreu
            #ifdef T_HI
            { float lit = smoothstep(0.15, 0.6, m.b + (n2-0.5)*0.5 + (tf2.a-0.5)*0.4)*(1.-rockM)*0.9*(uLand > 0.5 ? smoothstep(0.10, 0.05, slope) : 1.);   // im Hochgebirge meint die Maske am Hang „kein Gras“, nicht Waldboden
              vec3 fl = mix(vec3(0.075,0.050,0.028), vec3(0.034,0.050,0.019)*uSeasonT, smoothstep(0.42, 0.62, n2*0.5 + tf2.b*0.5))*(0.35 + 1.25*tf.a);
              col = mix(col, fl, lit); }
            m.r = pathMask(wp.xz, m.r);
            #else
            col = mix(col, mix(vec3(0.05,0.042,0.026), vec3(0.03,0.055,0.022), n2)*(0.6+0.9*n3), clamp(m.b,0.,1.)*(1.-rockM)*0.8);
            #endif
            // Erde und Trampelpfade: ausgefranster Rand, hellere Steinchen
            float dm = smoothstep(0.30, 0.62, m.r*1.15 + (n3-0.5)*0.42 + (n5-0.5)*0.22);
            #ifdef T_HI
            dm = smoothstep(0.34, 0.66, m.r*1.12 + (n2-0.5)*0.75*(1.-smoothstep(0.75,1.,m.r)) + (n3-0.5)*0.30 + (tf.b-0.5)*0.55);
            float wear = smoothstep(0.45, 0.95, m.r + (n2-0.5)*0.3); vec4 gd = m.r > 0.01 ? det(uDGrav, wp.xz, wdx.xz, wdy.xz, 0.83) : vec4(0.5); float peb = smoothstep(0.40, 0.50, gd.b + (n2-0.5)*0.42 + (tf2.b-0.5)*0.35 - 0.05*wear);
            #elif defined(T_DETAIL)
            float peb = smoothstep(0.84, 0.93, n5)*step(0.55, n6);
            #else
            float peb = 0.;
            #endif
            vec3 dirt = mix(vec3(0.080,0.055,0.034), vec3(0.175,0.128,0.082), n3*0.55+n2*0.45) * (0.84+0.32*n5);
            #ifdef T_HI
            float rx = wp.x - pathX(wp.z), rut = exp(-pow((abs(rx)-0.95)*3.6, 2.))*smoothstep(14., 20., wp.z)*step(abs(rx), 3.)*step(wp.z, 1000.);
            dirt = mix(vec3(0.090,0.062,0.038), vec3(0.205,0.158,0.108), clamp(n3*0.35 + n2*0.35 + (tf2.a-0.5)*0.9 + 0.15, 0., 1.))*(0.72 + 0.55*tf.b)*(1. - 0.30*rut)*(0.9 + 0.2*wear);
            dirt = mix(dirt, mix(vec3(0.105,0.094,0.078), vec3(0.245,0.222,0.188), gd.a)*(0.6+0.6*gd.b), peb*0.75);
            tG.xz = mix(tG.xz, slp(gd)*mix(0.12, 0.6, peb) + slp(tf)*0.35 + slp(tf2)*0.3, dm); tG.x += dm*rut*(abs(rx)-0.95)*sign(rx)*2.2;
            #else
            dirt = mix(dirt, vec3(0.21,0.20,0.18), peb);
            #endif
            #ifdef T_HI
            if (nahK > 0. && m.r > 0.01) { vec4 gn = det(uDGrav, wp.zx, wdx.zx, wdy.zx, 2.3); dirt *= mix(1., 0.50 + 1.0*gn.a, nahK*(1.-peb*0.6)); tG.xz += slp(gn).yx*0.45*nahK*dm; }   // Sand und feiner Splitt
            #endif
            col = mix(col, dirt, dm); tRough = mix(tRough, 0.94, dm);
            #ifdef T_HI
            tHgt *= 1.-dm;      // das Relief steckt schon in tG; Bildschirm-Ableitungen gäben an Steinkanten schwarze Klötzchen
            #else
            tHgt = mix(tHgt, n3*0.06 + n5*0.02, dm);
            #endif
            // Pfützen bei Regen
            float pud = uWet > 0.01 ? smoothstep(0.3, 0.8, m.r)*min(uWet*1.6, 1.)*smoothstep(0.2, 0.05, slope) : 0.;
            if (pud > 0.) {   // stehendes Wasser: glatter Spiegel mit nassem, dunklem Saum; Steinchen ragen nur am Rand heraus, Tropfen ziehen feine Ringe
              float pn = texture2D(uNoiseTex, wp.xz*0.055+0.4).g + (n3-0.5)*0.05, rim = pud*smoothstep(0.44, 0.52, pn); pud *= smoothstep(0.50, 0.575, pn);
              col *= 1. - 0.35*rim; col = mix(col, vec3(dot(col, vec3(0.33)))*vec3(0.42,0.38,0.32), pud*0.85); tRough = mix(tRough, 0.10, pud); tHgt *= 1.-pud; tSky = pud*1.25;
              #ifdef T_HI
              tG *= 1.-pud;
              float rk = pud*smoothstep(0.05, 0.015, foot)*smoothstep(0.55, 0.9, uWet);
              if (rk > 0.) for (int i = 0; i < 2; i++) { vec2 rp = wp.xz*(i == 0 ? 2.3 : 3.1) + float(i)*7.7, ri = floor(rp); float rh = fract(sin(dot(ri, vec2(12.99,78.23)))*43758.5), rt = uTime*(0.9 + 0.5*rh) + rh*9.; vec2 ro = fract(rp) - 0.5 - (vec2(fract(rh*17. + floor(rt)*0.37), fract(rh*31. + floor(rt)*0.71)) - 0.5)*0.45;
                float rr = length(ro), q = rr - fract(rt)*0.42; tG.xz += ro/max(rr, 0.02)*sin(q*55.)*exp(-q*q*420.)*(1.-fract(rt))*0.30*rk; }
              #endif
            }
            // Bachbett: Kies
            vec3 bed = mix(vec3(0.085,0.085,0.08), vec3(0.34,0.33,0.31), smoothstep(0.3, 0.75, n5)) * (0.55+0.8*n3);
            #ifdef T_HI
            { // Ufer: Steine in mehreren Größen, zum Wasser hin nass und dunkel, nach außen ein ausgefranster Übergang in die Wiese
              float bm = smoothstep(0.22, 0.58, m.g + (gv.b-0.42)*0.55 + (n2-0.5)*0.35)*smoothstep(0.01, 0.06, m.g), wt = smoothstep(0.62, 0.98, m.g + (n3-0.5)*0.12), id = fract(gv.a*7.3);
              bed = mix(vec3(0.085,0.082,0.075), vec3(0.30,0.29,0.265), gv.a)*mix(vec3(1.), mix(vec3(1.14,1.0,0.84), vec3(0.86,0.98,1.08), id), 0.55)*(0.42 + 0.75*smoothstep(0.05, 0.6, gv.b));
              bed = mix(bed, bed*vec3(0.36,0.37,0.34), wt); bed = mix(bed, vec3(0.045,0.065,0.026), wt*smoothstep(0.55, 0.8, tf2.a)*0.5);
              col = mix(col, bed, bm); tRough = mix(tRough, mix(0.86, 0.22, wt), bm); tSky = max(tSky, bm*wt*0.28);
              tG = mix(tG, vec3(slp(gv).x, 0., slp(gv).y)*0.95 + vec3(slp(gv2).x, 0., slp(gv2).y)*0.4, bm); }
            #else
            col = mix(col, bed, m.g); tRough = mix(tRough, 0.4, m.g); tHgt = mix(tHgt, n5*0.14, m.g);
            #endif
            if (uLand > 0.5) {
              // Hochgebirge: Blankeis mit Schuttbändern, Firn, Spalten (dunkle Risse mit blauem Schimmer), Geröll und Schneeflecken
              vec4 L = texture2D(uLandTex, muv);
              float im = smoothstep(0.2, 0.55, L.r + (n3-0.5)*0.22);
              float band = texture2D(uNoiseTex, vec2(wp.x*0.006 + n1*0.4, wp.z*0.05)).r;
              vec3 ice = mix(vec3(0.10,0.25,0.36), vec3(0.36,0.56,0.66), n2*0.55+n5*0.45);
              ice = mix(ice, vec3(0.085,0.09,0.085), smoothstep(0.56,0.76,band)*0.55*(1.-L.a)); ice = mix(vec3(dot(ice, vec3(0.3,0.6,0.1))), ice, 0.50)*mix(0.46, 1., uSnowAmt);
              float alb = mix(0.40, 0.95, uSnowAmt), dust = n2*0.5 + n3*0.3 + band*0.35;     // alter Firn ist grau und staubig; frisch und weiß nur im Winter
              ice = mix(ice, vec3(0.90,0.94,0.985)*alb*(0.80 + 0.32*dust)*mix(vec3(1.), vec3(0.88,0.80,0.68), smoothstep(0.55, 0.85, dust)*(1.-uSnowAmt)*0.6), L.a);
              col = mix(col, ice, im); tRough = mix(tRough, mix(0.2, 0.62, L.a), im); tHgt = mix(tHgt, n5*0.12 + band*0.1, im); tSky = max(tSky, im*(1.-L.a)*0.55);
              float sm = smoothstep(0.3, 0.62, L.b + (n3-0.5)*0.3 + (n2-0.5)*0.2);
              #ifdef T_HI
              sm = smoothstep(0.42, 0.58, L.b + (n2-0.5)*0.55 + (n3-0.5)*0.25 + (gv.b-0.42)*0.75*(1.-farN) + (gv2.b-0.42)*0.55)*smoothstep(0.03, 0.16, L.b);   // am Rand liegen einzelne Steine im Gras
              #endif
              vec3 scr = mix(vec3(0.075,0.072,0.068), vec3(0.20,0.195,0.18), n2*0.5+n6*0.5) * (0.7+0.5*n3);
              scr = mix(scr, scr*vec3(1.12,1.0,0.86), n1);
              #ifdef T_HI
              { // Geröll in drei Maßstäben: Kies, Brocken, Blockfelder; feuchte und flechtige Zonen, dazwischen Rasenflecken – aus der Höhe trägt das Grobe das Bild
                vec4 gv3 = det(uDGrav, mat2(0.83,0.56,-0.56,0.83)*wp.xz, mat2(0.83,0.56,-0.56,0.83)*wdx.xz, mat2(0.83,0.56,-0.56,0.83)*wdy.xz, 0.0213);
                float fk = 1.-farN*0.75, big = smoothstep(0.50, 0.66, gv3.b)*smoothstep(0.35, 0.6, n1*0.4 + n2*0.6), tn = 0.5 + (gv.a-0.5)*0.55*fk + (gv2.a-0.5)*0.55 + (gv3.a-0.5)*0.75;
                scr = mix(vec3(0.068,0.064,0.058), vec3(0.200,0.188,0.166), clamp(tn, 0., 1.))*mix(1., 0.52 + 0.72*smoothstep(0.1, 0.6, gv.b), fk)*(0.62 + 0.58*smoothstep(0.12, 0.6, gv2.b))*(0.72 + 0.42*smoothstep(0.1, 0.55, gv3.b));
                scr *= mix(vec3(0.86,0.92,0.98), vec3(1.16,1.02,0.84), smoothstep(0.3, 0.7, n1*0.5 + n2*0.5)); scr *= 1. + 0.35*big;
                scr = mix(scr, scr*vec3(0.62,0.68,0.46), smoothstep(0.52, 0.72, n2*0.6 + n4*0.3 + (gv3.a-0.5)*0.4)*0.75);
                sm *= 1. - 0.85*smoothstep(0.60, 0.70, n2*0.65 + n3*0.2 + (0.5-gv3.b)*0.5)*smoothstep(1.02, 0.7, L.b); }
              sm *= 1.-rockM*0.88; tG = mix(tG, vec3(slp(gv).x + slp(gv2).x, 0., slp(gv).y + slp(gv2).y)*0.7*(1.-farN*0.6), sm); tG *= (1.-im)*(1.-smoothstep(0.35, 0.6, L.a)*0.9);
              #endif
              col = mix(col, scr, sm*(1.-rockM*0.6)); tRough = mix(tRough, 0.9, sm);
              #ifndef T_HI
              tHgt = mix(tHgt, n3*0.5 + n5*0.3, sm);
              #endif
              float cv = L.g*(1.-0.8*uFresh);
              col = mix(col, vec3(0.055,0.19,0.27), smoothstep(0.08, 0.4, cv)*0.7); col = mix(col, vec3(0.004,0.02,0.045), smoothstep(0.4, 0.8, cv));
              float sp = smoothstep(0.35, 0.6, L.a + (n3-0.5)*0.3)*(1.-im);
              float spE = smoothstep(0.12, 0.5, L.a + (n3-0.5)*0.35)*(1.-im); col = mix(col, col*vec3(0.62,0.58,0.52), spE*(1.-uSnowAmt)*0.8);     // nasser, platt gedrückter Saum, wo der Fleck schon abgetaut ist
              col = mix(col, vec3(0.88,0.92,0.97)*alb*(0.74 + 0.30*n2 + 0.16*n3)*mix(vec3(0.74,0.66,0.55), vec3(1.), max(uSnowAmt, smoothstep(0.42, 0.85, L.a + (n2-0.5)*0.5))), sp); tRough = mix(tRough, 0.6, sp); tHgt *= 1.-sp*0.8;
            }
          }
          if (uFresh > 0.01) {     // Neuschnee (Wettersturz): dünne Decke auf allem, was nicht steil ist
            float fs = uFresh*smoothstep(0.75, 0.3, slope)*smoothstep(0.25, 0.6, uFresh + n3*0.5)*smoothstep(uFreshY-5., uFreshY+7., wp.y + (n2-0.5)*6.);
            col = mix(col, vec3(0.86,0.90,0.96), fs*0.92); tRough = mix(tRough, 0.6, fs); tHgt *= 1.-fs*0.8;
          }
          float snowAlt = smoothstep(uSnowS-12., uSnowS+26., wp.y + (n1-0.5)*90. + (n2-0.5)*26.), snow = snowAlt * smoothstep(0.82, 0.5, slope);
          vec3 sc = mix(vec3(0.86,0.92,1.0), vec3(0.62,0.80,0.93), smoothstep(0.55,0.9,n2)*smoothstep(0.25,0.05,slope));   // Gletschereis
          #ifdef T_HI
          // Schneereste: im Sommer bleiben unterhalb der Schneegrenze Flecken in schattigen Rinnen liegen
          snow = max(snow, smoothstep(uSnowS-95., uSnowS-20., wp.y)*smoothstep(0.60, 0.68, texture2D(uNoiseTex, wp.xz*0.0083 + 0.4).g*0.72 + (1.-n2)*0.3 + n.x*0.10 - n.z*0.06)*smoothstep(0.55, 0.30, slope));
          #endif
          float back = 0., backIn = 0.;
          if (uLand > 0.5) {
            // Hochgebirge/Bergalm: Schnee hält nur, wo es nicht zu steil ist – in den Felsbändern (folgen den Höhenlinien) nur auf Absätzen;
            // an Flanken ist er blau verschattet, auf Rücken vom Wind verharscht. Das gibt dem Gipfel und der Kulisse dahinter Kontur.
            back = smoothstep(uMapH-8., uMapH+40., max(abs(wp.x), abs(wp.z)));
            col *= mix(1., (0.50 + 0.62*smoothstep(0.25, 0.75, n1) + 0.42*smoothstep(0.35, 0.7, texture2D(uNoiseTex, vec2(wp.y*0.0052 + n4*0.5, (wp.x+wp.z)*0.0017)).g)), farN*back); col = mix(col, col*vec3(1.12,1.02,0.86), farN*back);   // ferne Wände: Bänder und Pfeiler in warmem Grau
            float n2k = mix(n2, 0.5, farN*0.7);
            float sl = slope + (n3-0.5)*0.10*(1.-farN) + (n2k-0.5)*0.10 + (n1-0.5)*0.16*farN;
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
            sc *= (0.93 + 0.07*n3)*mix(0.70, 1., uSnowAmt); sc = mix(sc, vec3(dot(sc, vec3(0.3,0.6,0.1)))*vec3(0.97,1.0,1.05), 0.5*(1.-uSnowAmt));
          }
          col = mix(col, sc, snow);
          #ifdef T_HI
          tG *= 1.-0.6*snow;   // Schnee deckt die Narbe zu
          #endif
          tRough = mix(tRough, 0.55, snow); tHgt *= 1.-snow*0.85;
          #ifdef T_HI
          tG *= 1.-0.55*farN*step(0.5, uLand);   // ferne Wände: ruhige Flächen statt flirrender Körnung
          tG *= (1.-snow*0.86)*(1.-0.8*uFresh);
          #endif
          #ifdef T_DETAIL
          tHgt *= smoothstep(0.55, 0.08, foot);
          #endif
          if (back + backIn > 0.) {
            // Kulisse: gröberes Relief aus dem Rauschen (Rippen, Mulden) und eine Dunststaffelung nach der Entfernung
            #ifndef T_HI
            tHgt += max(back, backIn*snowAlt)*(n2*2.2 + n1*7.);
            #endif
            col = mix(col, vec3(0.44,0.49,0.57), back*smoothstep(uMapH, uMapH+420., max(abs(wp.x), abs(wp.z)))*0.32);
          }
          col *= 1. - uWet*0.32*(1.-snow); tRough = mix(tRough, 0.45, uWet*(1.-snow)); tSky = max(tSky, uWet*0.1*(1.-snow));
          return col;
        }`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = terrainAlbedo(vWP, normalize(vWN));')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = tRough;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef T_DETAIL\nnormal = bumpN(-vViewPosition, normal, tHgt*1.6);\n#endif\n#ifdef T_HI\n{ vec3 wn = normalize(vWN); normal = normalize(normal - (viewMatrix*vec4(tG - wn*dot(tG, wn), 0.)).xyz); }\n#endif')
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
    const inner = terrainInner = new THREE.Mesh(g1, terrainMat); inner.receiveShadow = true; inner.renderOrder = 1;   // nach Halmen, Bäumen und Häusern: was sie verdecken, muss der teure Bodenshader nicht rechnen
    scene.add(inner);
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
      terrainRing = new THREE.Mesh(g3, terrainMat); terrainRing.receiveShadow = true; terrainRing.renderOrder = 1; scene.add(terrainRing);
    }
    // äußeres Bergpanorama
    const SEG = 176, EXT = 1408, g2 = new THREE.PlaneGeometry(EXT * 2, EXT * 2, SEG, SEG); g2.rotateX(-Math.PI / 2);
    const p2 = g2.attributes.position, inside = new Uint8Array(p2.count);
    for (let i = 0; i < p2.count; i++) {
      const x = p2.getX(i), z = p2.getZ(i), m = Math.max(Math.abs(x), Math.abs(z));
      inside[i] = m < HO - 0.1 ? 1 : 0;
      let y = Terrain.raw(x, z);
      if (Terrain.glacier && m > HO + 40) {   // Bergkarten: Grate, Scharten und Schultern in drei Größen brechen die gleichförmigen Kegel der Fernkulisse (nur Darstellung, oberhalb des Waldes)
        const N = Terrain.noise, k = smooth(HO + 40, HO + 260, m) * smooth(Terrain.treeline + 12, Terrain.treeline + 120, y), q = f => Math.abs(N.n2(x * f + 31, z * f - 17));
        if (k > 0) y += k * ((0.20 - q(0.0042)) * 170 + (0.20 - q(0.0105)) * 90 + (0.2 - q(0.023)) * 46 - 0.30 * Math.max(0, y - 190));
      }
      p2.setY(i, y - (inside[i] ? 5 : 0));
    }
    const idx = g2.index.array, keep = [];
    for (let i = 0; i < idx.length; i += 3) if (!(inside[idx[i]] && inside[idx[i + 1]] && inside[idx[i + 2]])) keep.push(idx[i], idx[i + 1], idx[i + 2]);
    g2.setIndex(keep); g2.computeVertexNormals();
    // Höhe der gezeichneten Fläche: Das Netz der Ferne ist gröber als das Gelände – Felsen und Bäume dort müssen auf dem Netz stehen, sonst schweben sie
    const V2 = SEG + 1, at2 = (i, j) => p2.getY(j * V2 + i);
    drawnH = (x, z) => {
      if (Math.max(Math.abs(x), Math.abs(z)) <= HO + (RING ? 0 : 0.01)) return Terrain.h(x, z);
      const gx = clamp((x + EXT) / EXT_CELL, 0, SEG - 0.001), gz = clamp((z + EXT) / EXT_CELL, 0, SEG - 0.001), i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, b = at2(i, j + 1), d = at2(i + 1, j);
      if (u + v < 1) { const a = at2(i, j); return a + u * (d - a) + v * (b - a); }
      const c = at2(i + 1, j + 1); return c + (1 - u) * (b - c) + (1 - v) * (d - c);
    };
    const outer = terrainOuter = new THREE.Mesh(g2, terrainMat); outer.receiveShadow = true; outer.renderOrder = 1; scene.add(outer);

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
    const pos = [], uv = [], fall = [], depth = [], wuv = [], idx = [], R = Terrain.PLAY_R, X = [-1, -0.8, -0.62, -0.4, 0, 0.4, 0.62, 0.8, 1], C = X.length, W = 3.6;
    let n = 0;
    // Strömung um die Bachsteine: je Bachlauf 16 Bildpunkte quer (8 m), 4 je Meter längs – R Schaum am Stein und im Kehrwasser, G Nähe zum Stein
    const Z0 = -(R + 50), ZL = R * 2 + 190, NS = Terrain.streams.length, TW = 16 * NS, TH = ZL * 4 | 0, wk = new Uint8Array(TW * TH * 4);
    Terrain.streams.forEach((st, si) => { for (const q of World.rocks) {
      if (q.z < Z0 || q.z > Z0 + ZL || Math.abs(q.x - st.x(q.z)) > 4 + q.s) continue;
      const y = Terrain.h(q.x, q.z) + q.s * 0.45, over = smooth(-0.15, 0.12, y - st.y(q.z)), ox = q.x - st.x(q.z), rr = q.s * 0.95, j0 = Math.floor((q.z - Z0 - rr - 0.6) * 4), j1 = Math.ceil((q.z - Z0 + rr * 3 + 2.2) * 4);
      for (let j = Math.max(0, j0); j < Math.min(TH, j1); j++) for (let i = 0; i < 16; i++) {
        const dx = (i + 0.5) / 2 - 4 - ox, dz = j / 4 + Z0 - q.z, d = Math.hypot(dx, dz) - rr, o = (j * TW + si * 16 + i) * 4;
        const wake = dz > 0 ? (1 - smooth(rr * 0.4, rr * 1.15 + dz * 0.12, Math.abs(dx))) * (1 - smooth(rr, rr * 3 + 2, dz)) * 0.75 : 0, ring = 1 - smooth(0.05, dz < 0 ? 0.6 : 0.4, d);
        wk[o] = Math.max(wk[o], Math.max(ring, wake) * (0.35 + 0.65 * over) * 255); wk[o + 1] = Math.max(wk[o + 1], ring * 255);
      } } });
    const wakeT = new THREE.DataTexture(wk, TW, TH, THREE.RGBAFormat); wakeT.minFilter = wakeT.magFilter = THREE.LinearFilter; wakeT.needsUpdate = true;
    // ein Band je Bachlauf der aktiven Karte (klein: nur der Bergbach, z von -150 bis 236); die Tiefe kommt aus dem Gelände – die Uferlinie entsteht von selbst
    Terrain.streams.forEach((st, si) => {
      let first = true;
      for (let z = st.from === undefined ? -(R + 48) : st.from + 0.5; z <= R + 134; z += 1.5) {
        const x = st.x(z), y = st.y(z), sl = (st.y(z - 2) - st.y(z + 2)) / 4, fs = smooth(0.38, 0.95, sl), f = clamp((sl - 0.035) * 14, 0, 1) + fs;   // über 1: freier Fall, das Band löst sich vom Fels
        for (let c = 0; c < C; c++) { const px = x + X[c] * W, g = Terrain.h(px, z), yy = fs > 0 ? Math.max(y, lerp(y, g + 0.45, fs)) : y; pos.push(px, yy, z); uv.push(X[c], z); fall.push(f); depth.push(yy - g); wuv.push((si * 16 + clamp(X[c] * W * 2 + 8, 0.6, 15.4)) / TW, (z - Z0) * 4 / TH); }
        if (!first) for (let c = 0; c < C - 1; c++) { const a = (n - 1) * C + c; idx.push(a, a + C, a + 1, a + 1, a + C, a + C + 1); }
        first = false; n++;
      }
    });
    const g = new THREE.BufferGeometry();
    for (const [k, a, w] of [['position', pos, 3], ['uv', uv, 2], ['aFall', fall, 1], ['aDepth', depth, 1], ['aWake', wuv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, w)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uSunCol: U.uSunCol, uAmbCol: U.uAmbCol, uSunDir: U.uSunDir, uSkyRefl: U.uSkyRefl, uNoiseTex: WU.uNoiseTex, uWake: { value: wakeT }, uMilk: { value: Terrain.streams[0].milky ? 1 : 0 } },   // uMilk: Gletschermilch (trüb, graugrün)
      vertexShader: `attribute float aFall, aDepth; attribute vec2 aWake; varying vec2 vUv, vWk; varying vec3 vWP; varying float vFall, vDep;
        void main(){ vUv = uv; vWk = aWake; vFall = aFall; vDep = aDepth; vWP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      // Wellen als Summe gerichteter Sinuswellen mit analytischer Ableitung (bandbegrenzt), dazu treibende Kräuselung und Schaum aus der
      // Rauschtextur in zwei versetzten Phasen (kein Ziehen, keine Streifen); was kleiner als ein Bildpunkt wird, blendet weich aus.
      fragmentShader: `varying vec2 vUv, vWk; varying vec3 vWP; varying float vFall, vDep; uniform sampler2D uNoiseTex, uWake; uniform float uTime, uMilk; uniform vec3 uSunCol, uAmbCol, uSunDir, uSkyRefl;
        vec3 wv(vec2 p, vec2 d, float f, float sp, float a){ float ph = dot(d, p)*f - uTime*sp; return vec3(d*f*cos(ph), sin(ph))*a; }
        vec3 flow(vec2 p, float s, vec2 v){ float t = uTime*0.45, a = fract(t), b = fract(t+0.5);
          return mix(texture2D(uNoiseTex, (p - v*a)*s + floor(t)*0.37).rgb, texture2D(uNoiseTex, (p - v*b)*s + floor(t+0.5)*0.53 + 0.19).rgb, abs(a*2.-1.)); }
        void main(){
          float d = vDep, sf = clamp(vFall-1., 0., 1.), fall1 = min(vFall, 1.); if (d < 0.) discard;
          float px = max(fwidth(vWP.x), fwidth(vWP.z)), fine = smoothstep(0.16, 0.03, px), mid = smoothstep(0.7, 0.15, px);
          vec4 wk = texture2D(uWake, vWk); float ax = abs(vUv.x), sp = (1. + fall1*0.8)*mix(1., 0.45, smoothstep(0.25, 0.65, ax));
          vec2 p = vec2(vUv.x*3.6, vUv.y), vel = vec2(0., 2.1*sp);
          vec3 n1 = flow(p, 0.105, vel), n2 = flow(p + 3.3, 0.36, vel*0.9);
          p += (n1.rg - 0.5)*1.6;
          vec3 w = wv(p, vec2(0.45, 1.0), 1.3, 2.9*1.15, 0.13*mid) + wv(p, vec2(-0.75, 0.8), 2.3, 4.2*1.15, 0.09*mid) + wv(p, vec2(0.95, 0.6), 4.1, 5.4*1.15, 0.05*fine) + wv(p, vec2(-1.0, 0.35), 6.7, 7.6*1.15, 0.03*fine);
          // (Wellenphasen laufen überall gleich schnell – sonst zögen sie sich mit der Zeit zu Linien längs der Strömung auseinander)
          float rough = 0.55 + fall1*0.9 + wk.r*0.9;
          vec3 N = normalize(vec3(-(w.x*0.6 + (n2.r-0.5)*0.42)*rough, 1., -(w.y*0.6 + (n2.b-0.5)*0.42)*rough)), V = normalize(cameraPosition - vWP);
          float F = min(0.025 + 0.975*pow(1.-max(dot(N,V),0.), 5.), 0.75);
          vec3 R = reflect(-V, N), lit = (uAmbCol + uSunCol*0.6)*0.318;
          // Wasserkörper: im Flachen klar (der Kies scheint durch), mit der Tiefe grünlich-blau; schräger Blick = längerer Weg durchs Wasser
          float path = max(d, 0.)*(1. + 1.1*(1.-max(V.y, 0.))), deep = 1.-exp(-path*3.0);
          vec3 body = mix(vec3(0.080,0.100,0.066), vec3(0.024,0.046,0.040), smoothstep(0.1, 0.85, deep))*lit*(0.85 + 0.35*n1.g);
          float turb = 1.-exp(-path*2.3);
          if (uMilk > 0.5) { body = mix(vec3(0.19,0.23,0.21), vec3(0.20,0.29,0.285), deep)*lit*(0.75+0.5*n1.g); turb = 1.-exp(-path*11.); }
          vec3 refl = mix(vec3(0.030,0.050,0.032)*lit, uSkyRefl*vec3(0.80,0.86,0.80)*(0.65+0.4*R.y), smoothstep(0.15, 0.80, R.y + (n1.r-0.5)*0.45));
          float spec = pow(max(dot(R,uSunDir),0.), mix(60., 260., fine));
          // Schaum: an Steinen und im Kehrwasser, auf Schwellen, als feiner Saum am Ufer – immer aufgerissen, nie als geschlossene Fläche
          float br = (n2.g-0.5)*0.55 + (n2.b-0.5)*0.35 + (n1.b-0.5)*0.40 + 0.36;
          float amt = wk.r*0.92 + smoothstep(0.12, 0.9, fall1)*(0.15 + 0.55*smoothstep(0.45, 0.7, n1.r)) + smoothstep(0.10, 0.0, d)*0.35 + smoothstep(0.62, 0.8, n1.r)*0.12;
          float foam = smoothstep(0.92 - amt*0.62, 1.22 - amt*0.62, br + amt*0.25);
          vec3 col = mix(body, refl, F) + uSunCol*spec*mix(0.25, 1.5, fine)*(1.-foam);
          col = mix(col, vec3(0.62,0.66,0.68)*lit*(0.72 + 0.4*n2.b), foam*0.92);
          float alpha = max(mix(0.10, 0.94, turb) + F*0.75, foam*0.92)*smoothstep(0.0, 0.035, d)*smoothstep(1., 0.93, ax);
          if (sf > 0.) {   // Wasserfall: senkrecht gezogene weiße Strähnen in zwei Geschwindigkeiten, Gischt; die Ränder zerfasern in den Fels
            float hy = vWP.y, e1 = texture2D(uNoiseTex, vec2(p.x*0.16 + 0.3, hy*0.012 + uTime*0.050)).g, e2 = texture2D(uNoiseTex, vec2(p.x*0.52, hy*0.021 + uTime*0.085)).b, e3 = texture2D(uNoiseTex, vec2(p.x*0.07 + 0.6, hy*0.05 + uTime*0.03)).r;
            float str = e1*0.55 + e2*0.45, wd = 1. - smoothstep(0.30, 0.86, ax + (str-0.5)*0.9 + (e3-0.5)*0.35), body2 = smoothstep(0.30, 0.62, str + wd*0.22);
            vec3 wc = mix(vec3(0.34,0.40,0.42), vec3(0.80,0.84,0.86), body2)*lit*(0.70 + 0.35*e3);
            col = mix(col, wc, sf); alpha = mix(alpha, wd*(0.45 + 0.55*body2), sf);
          }
          gl_FragColor = vec4(col, clamp(alpha, 0., 1.));
        }`,
    });
    m.addEventListener('dispose', () => wakeT.dispose());
    water = new THREE.Mesh(g, m); water.renderOrder = 2; scene.add(water);
    buildLakes();
  }
  // Bergseen: stiller Spiegel, türkis vom Gletscherschliff, am Ufer klar
  let lakeMeshes = [], lakeMat = null;
  function buildLakes() {
    for (const l of lakeMeshes) { scene.remove(l); l.geometry.dispose(); } lakeMeshes = [];
    for (const l of Terrain.lakes) {
      lakeMat = lakeMat || new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uNoiseTex: WU.uNoiseTex, uSunCol: U.uSunCol, uAmbCol: U.uAmbCol, uSunDir: U.uSunDir, uSkyRefl: U.uSkyRefl },
        vertexShader: 'varying vec2 vUv; varying vec3 vWP; void main(){ vUv = uv; vWP = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vWP,1.); }',
        fragmentShader: `varying vec2 vUv; varying vec3 vWP; uniform float uTime; uniform sampler2D uNoiseTex; uniform vec3 uSunCol, uAmbCol, uSunDir, uSkyRefl;
          void main(){
            float r = length(vUv-0.5)*2.; vec2 p = vWP.xz;
            float px = max(fwidth(p.x), fwidth(p.y)), k = smoothstep(1.2, 0.2, px);
            vec3 q1 = texture2D(uNoiseTex, p*0.045 + uTime*vec2(0.006,0.004)).rgb, q2 = texture2D(uNoiseTex, p*0.17 - uTime*vec2(0.009,-0.007)).rgb;
            vec2 w = (vec2(q1.r+q2.g, q1.g+q2.b) - 1.)*mix(0.05, 0.16, k)*(0.35 + 0.9*smoothstep(0.4, 0.7, q1.b));
            vec3 N = normalize(vec3(w.x, 1., w.y)), V = normalize(cameraPosition - vWP), R = reflect(-V, N);
            float F = min(0.03 + 0.97*pow(1.-max(dot(N,V),0.), 5.), 0.75);
            vec3 lit = (uAmbCol + uSunCol*0.6)*0.318;
            vec3 body = mix(vec3(0.10,0.30,0.30), vec3(0.015,0.11,0.15), smoothstep(1.0, 0.25, r))*lit;
            vec3 col = mix(body, uSkyRefl*(0.75+0.5*R.y), F) + uSunCol*pow(max(dot(R,uSunDir),0.), 120.)*0.9;
            gl_FragColor = vec4(col, max(mix(0.12, 0.93, smoothstep(0.98, 0.66, r)), F) * smoothstep(1.0, 0.95, r));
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
    uniform sampler2D uHeightTex, uMaskTex, uNoiseTex; uniform vec2 uCenter; uniform sampler2D uLandTex; uniform float uLand; uniform float uGW, uGSt, uGFade, uTime, uWind, uGFar, uGWide, uSnowS, uFlower, uMapW, uMapH, uFresh, uFreshY; uniform vec3 uSeasonT;
    varying float vTip;
    vec2 gW; float gSc, gH; vec3 gN;
    ${GLSL_MEADOW}`;
  // Arten: grass (ganze Wiese), near (feine Halme im Nahfenster), flower (Blumen), stalk (Rispen und Ähren im Nahfenster)
  function grassSetup(kind) {
    const blade = kind === 'grass' || kind === 'near', near = kind === 'near' || kind === 'stalk';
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
      // Halme weichen Weg, Ufer und Waldschatten einzeln (jeder an seiner eigenen Schwelle) – das ergibt ausgefranste Ränder und Büschel mitten im Weg
      float dr = pathMask(gW, msk.r), rn = fract(aOff.w*17.31 + aOff.z*2.13), bare = max(dr*${blade ? '1.0' : '1.5'}, max(msk.g*1.35, msk.b*${blade ? '0.95' : '1.5'}));
      if (uLand > 0.5) { vec4 ld = texture2D(uLandTex, huv); bare = max(max(dr*${blade ? '1.0' : '1.5'}, msk.g*1.35), smoothstep(0.17, 0.27, 1.-gN.y)); bare = max(bare, max(ld.r, max(ld.b*1.1, smoothstep(0.22, 0.45, ld.a)))); }   // Hochgebirge: kein Halm auf Eis, Geröll, Schneeflecken und Fels – Rasenböschungen bleiben bewachsen
      float keep = smoothstep(bare - 0.06, bare + 0.10, 0.08 + rn*0.80)*(1. - 0.55*clamp(bare, 0., 1.))*inb;
      float gust = sin(dot(gW, vec2(0.05,0.03))-uTime*0.6)*0.5+0.5;
      float snw = max(smoothstep(uSnowS-12., uSnowS+26., gH + (nl-0.5)*90. + (nz-0.5)*26.), uFresh*0.9*smoothstep(uFreshY-5., uFreshY+7., gH));
      edge *= 1.-uGFade;     // dieselbe Schneedecke wie am Boden (und Neuschnee)
      ${blade
        ? `gSc = aOff.w*edge*keep*(${near ? '0.62+0.95*nz*nz' : '0.6+0.75*nz'})*(1.+uGFar*0.7)*(1.-0.72*snw);
           vec3 mc = meadowCol(nl, nz, texture2D(uNoiseTex, gW*0.0009+0.3).g)*uSeasonT; float t = uv.y;
           // jedes Büschel hat seinen Ton: gelbgrün bis blaugrün, einzelne dürre Halme; Büschelgruppen über die feine Rauschebene
           mc *= mix(vec3(0.78,0.96,1.10), vec3(1.26,1.06,0.72), aCol.z*0.6 + 0.4*texture2D(uNoiseTex, gW*0.13).b);
           vec3 tipC = mix(mc*2.1 + vec3(0.010,0.014,0.0), vec3(0.235,0.205,0.095), step(0.88, aCol.y)*0.62 + uv.x*uv.x*0.16);
           vColor.rgb = mix(mc*0.5, tipC, t*(0.45+0.55*t)) * (0.8+0.4*aCol.x) * (0.88+0.24*uv.x) * (1.+gust*uWind*0.14*t);
           vColor.rgb = mix(vColor.rgb, vec3(0.42,0.40,0.30)*(0.6+0.6*t), snw*0.8);
           vTip = t;`
        : `${kind === 'stalk' ? 'float fpatch = smoothstep(0.42, 0.62, nz + (rn-0.5)*0.3);' : `// Jede Art wächst in eigenen Teppichen: innen dicht, am Rand einzeln auslaufend; dazwischen bleibt Wiese frei
           float sd = dot(aCol, vec3(3.1, 7.7, 5.3)), pn = texture2D(uNoiseTex, gW*0.0121 + sd).g*0.72 + texture2D(uNoiseTex, gW*0.047 + sd*1.7).g*0.30;
           float fpatch = smoothstep(0., 0.08, smoothstep(0.46, 0.66, pn)*smoothstep(0.26, 0.52, texture2D(uNoiseTex, gW*0.0085 + 0.71).g) - fract(aOff.w*41.7 + aOff.z*3.3)*0.92);`}
           gSc = aOff.w*edge*keep*fpatch*(1.+uGFar*0.45)*(1.-snw)*step(fract(aOff.z*7.31), uFlower);
           vColor.rgb *= uv.x < 0.5 ? ${kind === 'stalk' ? 'mix(vec3(0.07,0.13,0.035), aCol, uv.y)' : 'vec3(0.075,0.150,0.040)'} : (uv.x < 1.5 ? aCol*(0.82 + 0.3*fract(aOff.z*5.7)) : vec3(0.80,0.50,0.05));
           vTip = uv.x < 0.5 ? 0.3 : 0.8;`}
    }`;
  }
  const grassBegin = kind => `
    float cr = cos(aOff.z), sr = sin(aOff.z);
    vec3 lp = ${kind === 'grass' || kind === 'near' ? 'position + normal*uGWide' : kind === 'stalk' ? 'position' : 'position*(1.+(uGWide-1.)*0.17)'};
    vec3 transformed = vec3(lp.x*cr+lp.z*sr, lp.y, -lp.x*sr+lp.z*cr)*gSc;
    transformed += vec3(gW.x, gH, gW.y);
    { float hf = min(uv.y*uv.y, 1.);
      float w1 = sin(gW.x*0.35+uTime*1.7+gW.y*0.2), w2 = sin(gW.x*0.11-uTime*0.9+gW.y*0.17+w1*0.5);
      float gust = sin(dot(gW, vec2(0.05,0.03))-uTime*0.6)*0.5+0.5;
      transformed.xz += vec2(1.,0.4)*(w1*0.04+w2*0.08+gust*0.15)*uWind*hf*gSc; }`;
  const NU = { uGW: { value: 44 }, uGWide: { value: 1 }, uGSt: { value: 0 }, uGFar: { value: 0 }, uGFade: { value: 1 }, uCenter: { value: new THREE.Vector2() } };   // eigenes Fenster der Nahwiese
  function grassMaterial(kind) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.customProgramCacheKey = () => 'alm5-' + kind;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, WU, { uTime: U.uTime, uWind: U.uWind }, kind === 'near' || kind === 'stalk' ? NU : {});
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
  // Nahwiese: schmale, gebogene Halme aus zwei Gliedern (gemeinsame Ecken), Längen und Neigung stark gestreut
  function fineTuft(nb) {
    const pos = [], side = [], col = [], uv = [], ix = [], r = mulberry32(78);
    for (let b = 0; b < nb; b++) {
      const a = b / nb * TAU + r() * 1.2, rad = 0.03 + r() * 0.20, h = 0.17 + r() * r() * 0.42, w = 0.0075 + r() * 0.0065, lean = h * (0.15 + r() * 0.75), la = a + (r() - 0.5) * 2.2, dx = Math.cos(la), dz = Math.sin(la), cx = Math.cos(a) * rad, cz = Math.sin(a) * rad, v = r(), o = pos.length / 3;
      for (const [t, wf] of [[0, 0.8], [0.42, 1], [0.76, 0.66]]) for (const sg of [-1, 1]) { pos.push(cx + dx * lean * t * t, h * t * (1 - 0.14 * t * lean / h), cz + dz * lean * t * t); side.push(-dz * w * sg * wf, 0, dx * w * sg * wf); col.push(1, 1, 1); uv.push(v, t); }
      pos.push(cx + dx * lean, h * (1 - 0.14 * lean / h), cz + dz * lean); side.push(0, 0, 0); col.push(1, 1, 1); uv.push(v, 1);
      ix.push(o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 5, o + 2, o + 5, o + 4, o + 4, o + 5, o + 6);
    }
    return attrGeo(pos, side, col, uv, ix);
  }
  function attrGeo(pos, nor, col, uv, ix) {
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['color', col, 3], ['uv', uv, 2], ['normal', nor || pos.map((v, i) => i % 3 === 1 ? 1 : 0), 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    if (ix) g.setIndex(ix); return g;
  }
  // Blumenbüschel: drei Blüten in verschiedener Höhe, sechs schmale Blütenblätter mit gewölbter Schale, ein paar Grundblätter (uv.x: 0 = Grün, 1 = Blütenblatt, 2 = Mitte)
  function flowerGeometry() {
    const pos = [], col = [], uv = [], q = mulberry32(21), V = (x, y, z, kind, t, c = 1) => { pos.push(x, y, z); col.push(c, c, c); uv.push(kind, t); };
    for (let f = 0; f < 3; f++) {
      const a = f / 3 * TAU + q(), bx = Math.cos(a) * 0.03, bz = Math.sin(a) * 0.03, d = 0.05 + q() * 0.13, x = Math.cos(a) * d, z = Math.sin(a) * d, h = [0.36, 0.28, 0.22][f] + q() * 0.05, s = 0.0055, r = [0.058, 0.050, 0.044][f], tx = Math.cos(a) * 0.35, tz = Math.sin(a) * 0.35;
      V(bx - s, 0, bz, 0, 0); V(bx + s, 0, bz + s, 0, 0); V(x + s, h, z, 0, 0.8); V(bx - s, 0, bz, 0, 0); V(x + s, h, z, 0, 0.8); V(x - s, h, z, 0, 0.8);
      const P = (an, rr, up) => { const px = Math.cos(an) * rr, pz = Math.sin(an) * rr; return [x + px, h + up - (px * tx + pz * tz), z + pz]; };
      for (let i = 0; i < 6; i++) { const m = i / 6 * TAU + q() * 0.3; V(x, h, z, 1, 1, 0.72); V(...P(m + 0.44, r, 0.012), 1, 1, 1.05); V(...P(m - 0.44, r, 0.012), 1, 1, 0.94); }
      for (let i = 0; i < 3; i++) { const m = i / 3 * TAU; V(x, h + 0.016, z, 2, 1); V(...P(m + 2.1, r * 0.34, 0.009), 2, 1, 0.8); V(...P(m, r * 0.34, 0.009), 2, 1, 0.8); }
    }
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4, c = Math.cos(a), z = Math.sin(a), l = 0.10 + q() * 0.07; V(-z * 0.014, 0.01, c * 0.014, 0, 0); V(z * 0.014, 0.01, -c * 0.014, 0, 0); V(c * l, 0.08 + q() * 0.06, z * l, 0, 0.5, 1.3); }
    return attrGeo(pos, null, col, uv);
  }
  // Blühende Gräser: hohe, dünne Halme mit lockerer Ähre
  function stalkGeometry() {
    const pos = [], col = [], uv = [], q = mulberry32(22), V = (x, y, z, kind, t, c = 1) => { pos.push(x, y, z); col.push(c, c, c); uv.push(kind, t); };
    for (let f = 0; f < 4; f++) {
      const a = f / 4 * TAU + q(), h = 0.52 + q() * 0.30, d = 0.06 + q() * 0.16, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.0045, nx = -Math.sin(a), nz = Math.cos(a);
      V(-nx * s, 0, -nz * s, 0, 0); V(nx * s, 0, nz * s, 0, 0); V(x, h, z, 0, 1);
      for (let k = 0; k < 3; k++) { const y0 = h - 0.05 + k * 0.035, w = 0.013 - k * 0.003, e = 1 + 0.05 * k, sx = k % 2 ? -1 : 1; V(x * e - nx * w * sx, y0 + 0.012, z * e - nz * w * sx, 1, 1, 0.85); V(x * e + nx * w * 0.6 * sx, y0, z * e + nz * w * 0.6 * sx, 1, 1, 0.8); V(x * (e + 0.08), y0 + 0.062, z * (e + 0.08), 1, 1, 1.15); }
    }
    return attrGeo(pos, null, col, uv);
  }
  // Nahbereich ab „Hoch“: feine Halme und Rispen rund um den Blickpunkt, ausgestaltete Bäume nahe der Kamera, Unterwuchs (Reichweite in m)
  const NEAR = { high: { grass: 11500, W: 31, stalks: 1500, blades: 6, trees: 36, R: 36, deco: 36 }, ultra: { grass: 34000, W: 42, stalks: 3000, blades: 7, trees: 64, R: 50, deco: 46 } };
  let grassMat, flowerMat, flowerG, nearMat, stalkMat, stalkG, nearGrass = null; const tuftG = {}, fineG = {};
  function buildGrass(q) {
    if (grass) { scene.remove(grass); grass.geometry.dispose(); scene.remove(flowers); flowers.geometry.dispose(); }
    for (const m of nearGrass || []) { scene.remove(m); m.geometry.dispose(); } nearGrass = null;
    grassMat = grassMat || grassMaterial('grass'); flowerMat = flowerMat || grassMaterial('flower');
    const nb = q.blades, nr = NEAR[GfxCore.qname];            // Halme je Büschel – „Niedrig“/„Mittel“ wie bisher 6, „Hoch“ 7, „Ultra“ 8
    tuftG[nb] = tuftG[nb] || tuftGeometry(nb); flowerG = flowerG || flowerGeometry();
    WU.uGW.value = q.grassW;
    const tone = (c, o, r) => { c[o] = r(); c[o + 1] = r(); c[o + 2] = r(); };
    grass = new THREE.Mesh(instanced(tuftG[nb], q.grass, q.grassW, 5, tone), grassMat);
    // Almblumen: Hahnenfuß, Margerite, Glockenblume, Rotklee, Arnika, Thymian – gedeckte Farben, in der Menge gestaffelt
    const FC = [[0.93, 0.74, 0.13], [0.90, 0.89, 0.83], [0.34, 0.38, 0.78], [0.74, 0.36, 0.52], [0.92, 0.55, 0.14], [0.56, 0.38, 0.70]].map(c => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace));
    flowers = new THREE.Mesh(instanced(flowerG, q.flowers * (q.det > 1 ? 3 : 2), q.grassW, 9, (c, o, r) => { const f = FC[Math.floor(Math.pow(r(), 1.5) * FC.length)]; c[o] = f.r; c[o + 1] = f.g; c[o + 2] = f.b; }), flowerMat);
    if (nr) {
      nearMat = nearMat || grassMaterial('near'); stalkMat = stalkMat || grassMaterial('stalk'); stalkG = stalkG || stalkGeometry(); fineG[nr.blades] = fineG[nr.blades] || fineTuft(nr.blades);
      NU.uGW.value = nr.W;
      nearGrass = [new THREE.Mesh(instanced(fineG[nr.blades], nr.grass, nr.W, 15, tone), nearMat),
        new THREE.Mesh(instanced(stalkG, nr.stalks, nr.W, 19, (c, o, r) => { const v = r(), w = 0.75 + r() * 0.5; c[o] = lerp(0.26, 0.20, v) * w; c[o + 1] = lerp(0.21, 0.11, v) * w; c[o + 2] = lerp(0.10, 0.085, v) * w; }), stalkMat)];
    }
    for (const m of [grass, flowers, ...(nearGrass || [])]) { m.frustumCulled = false; m.receiveShadow = true; scene.add(m); }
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
    const cLow = new THREE.Color().setRGB(...(type ? [0.034, 0.060, 0.018] : [0.010, 0.022, 0.012])), cHigh = new THREE.Color().setRGB(...(type ? [0.105, 0.158, 0.050] : [0.033, 0.056, 0.027]));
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
  const WIND_SWAY = `#include <begin_vertex>
    #ifdef USE_INSTANCING
    { float ph = instanceMatrix[3].x*0.21 + instanceMatrix[3].z*0.17; float sw = transformed.y*transformed.y*0.0022*uWind;
      transformed.x += (sin(uTime*1.1+ph) + 0.4*sin(uTime*2.7+ph*1.7))*sw; transformed.z += cos(uTime*0.9+ph)*sw*0.6; }
    #endif`;
  // Unterwuchs blendet zum Rand seiner Reichweite aus (wächst aus dem Boden, statt zu erscheinen)
  const DECO_FADE = `\n#ifdef USE_INSTANCING\ntransformed *= uDeco.w*smoothstep(uDeco.z, uDeco.z*0.78, distance(instanceMatrix[3].xz, uDeco.xy));\n#endif`;
  // Gibt Bäume und Felsen der vorigen Karte frei (Instanzdaten, Geometrien der Detailstufen, Materialien)
  function disposeForest() {
    const geos = new Set(), mats = new Set();
    for (const m of treeMeshes.concat(rockMeshes, nearTrees, decoMeshes)) {
      scene.remove(m); const d = m.userData;
      for (const g of [m.geometry, d.cone, d.card].concat(d.lods || [])) if (g) geos.add(g);
      for (const x of [m.material, m.customDepthMaterial, d.depth].concat(d.mats || [])) if (x) mats.add(x);
      m.dispose();
    }
    for (const g of geos) g.dispose(); for (const x of mats) { if (x.map) x.map.dispose(); x.dispose(); }
    treeMeshes = []; treeIndex = []; rockMeshes = []; nearTrees = []; decoMeshes = []; decoItems = []; nearSet = new Set();
  }
  // Dargestellte Baumart: Echte Lärchen sind im Bestand selten – nur etwa jede vierte der dafür vorgesehenen; die übrigen erscheinen als
  // Fichten und bleiben das ganze Jahr grün. Die Weltdaten (World.trees) bleiben unberührt.
  let treeArt = [];
  function buildForest() {
    disposeForest(); treeArt = World.trees.map((t, i) => t.type === 1 && i * 0.7548777 % 1 > 0.26 ? 0 : t.type);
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
    // Bäume auf der Alm: Astkarten mit Durchsicht; beidseitig gleich beleuchtet, leichter Lichtdurchschein. deco = Jungwuchs, Stümpfe, Totholz
    const atlas = [Natur.branchAtlas(false), Natur.branchAtlas(true)];
    const mkCard = (larch, deco) => { const cardMat = new THREE.MeshLambertMaterial({ map: atlas[+larch], alphaTest: 0.3, vertexColors: true, side: THREE.DoubleSide });
    cardMat.customProgramCacheKey = () => 'alm-conifer2' + (larch ? '-l' : '') + (deco ? '-d' : '');
    cardMat.onBeforeCompile = sh => {
      sway(sh, larch); sh.uniforms.uNearCut = WU.uNearCut;
      if (deco) { sh.uniforms.uDeco = WU.uDeco; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uDeco;').replace('#include <begin_vertex>', '#include <begin_vertex>' + DECO_FADE); }
      // Verkleinerungsstufen mitteln die Deckung weg – je gröber die Stufe, desto mehr Deckung zurückgeben, sonst würden ferne Bäume kahl
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          { vec2 tx = dFdx(vMapUv)*1024., ty = dFdy(vMapUv)*1024.; diffuseColor.a *= 1. + 0.17*max(0., 0.5*log2(max(max(dot(tx,tx), dot(ty,ty)), 1e-6))); }`)
        // Nadelgrün: matter und dunkler als die Wiese. Äste dicht vor der Kamera lösen sich auf, statt das Bild zu füllen
        .replace('#include <color_fragment>', `#include <color_fragment>
          { float lg = dot(diffuseColor.rgb, vec3(0.25,0.65,0.10)); diffuseColor.rgb = mix(lg*vec3(0.92,1.0,0.84), diffuseColor.rgb, 0.62)*${larch ? '0.62' : '0.88'};
            float nk = length(vViewPosition)/max(uNearCut, 0.1); if (nk < 1. && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715)))) > smoothstep(0.86, 1., nk)) discard; }`)
        .replace('#include <common>', '#include <common>\nuniform float uNearCut;')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          { float bl = pow(max(dot(normalize(vViewPosition), -directionalLights[0].direction), 0.), 3.); reflectedLight.directDiffuse *= 1. + bl*0.8;
            // im Schatten und im Gegenlicht: Himmels- und Wiesenlicht zwischen den Zweigen, etwas Sonne scheint durch das Nadelkleid
            reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse*1.6 + diffuseColor.rgb*directionalLights[0].color*0.080; }
          #endif`);
    }; return cardMat; };
    const cardMat = mkCard(false), cardLarch = mkCard(true);
    const cardDepth = atlas.map(map => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.3 }));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), ic = new THREE.Color(), rc = mulberry32(88);
    // Die Bäume der Alm liegen in Kacheln (Fichten 3 × 3, die selteneren Lärchen 2 × 2 – wenige Zeichenaufrufe): was Kamera und Schattenkamera nicht sehen, wird gar nicht erst gezeichnet.
    // Größere Karten: Die Bäume einer Kachel stehen in gemischter Reihenfolge, damit sich ferne Kacheln auf „Niedrig“/„Mittel“
    // gleichmäßig ausdünnen lassen (treeLod). Die Karte „klein“ bleibt, wie sie war.
    const thin = Terrain.map.size !== 'klein', mix = mulberry32(4242);
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(mix() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
    const make = (type, list, far, lods, cone, card) => {
      const lm = type === 1, fm = lm ? farLarch : farMat, cm = lm ? cardLarch : cardMat;
      const mesh = new THREE.InstancedMesh(far ? cone : lods[1], far ? fm : cm, list.length);
      mesh.castShadow = true; mesh.receiveShadow = true;
      list.forEach((ti, k) => {
        const t = World.trees[ti]; treeIndex[ti] = { mesh, k }; mesh.setMatrixAt(k, treeMatrix(ti, 1, m4));
        // jeder Baum etwas anders: heller/dunkler, gelblicher/bläulicher; dazu Gruppen im Bestand (Mischwald in der Ferne)
        const v = 0.80 + rc() * 0.42, w = rc(), gr = Terrain.noise.n2(t.x * 0.013 + 3, t.z * 0.013) * 0.5 + Terrain.noise.n2(t.x * 0.05, t.z * 0.05 + 9) * 0.3 + (w - 0.5) * 0.7, y = clamp(gr, -0.5, 0.6);
        mesh.setColorAt(k, ic.setRGB(v * (1 + y * 0.26), v * (1 + y * 0.09), v * (1 - y * 0.22)));
      });
      mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 3;
      mesh.userData = { far, total: list.length, lods, type, cone, thin, mats: [fm, cm], depth: cardDepth[+lm], card: far ? card : null };
      treeMeshes.push(mesh); scene.add(mesh);
    };
    // Baumarten 2 (Zirbe) und 3 (Latsche) gibt es nur im Hochgebirge: gedrungene bzw. flach am Boden liegende Abwandlungen der Fichte
    const VAR = { 2: [1.12, 0.74], 3: [1.5, 0.23] }, vary = (g, v) => { g.scale(v[0], v[1], v[0]); return g; };
    for (let type = 0; type < 4; type++) {
      if (type > 1 && !treeArt.includes(type)) continue;
      const v = VAR[type], bt0 = v ? 0 : type;
      const lods = [1, 2, 3].map(l => Natur.conifer(bt0, l)), nearG = Natur.conifer(bt0, 0), cone = treeGeometry(bt0), tiles = [], farList = [], MH = Terrain.HALF, CH = Math.round((type ? 2 : 3) * MH / 128), cell = MH * 2 / CH;
      if (v) { for (const g of lods) vary(g, v); vary(cone, v); vary(nearG, v); }
      World.trees.forEach((t, i) => {
        if (treeArt[i] !== type) return;
        if (i >= World.playTreeCount) { farList.push(i); return; }
        const k = clamp(Math.floor((t.x + MH) / cell), 0, CH - 1) + clamp(Math.floor((t.z + MH) / cell), 0, CH - 1) * CH;
        (tiles[k] || (tiles[k] = [])).push(i);
      });
      for (const list of tiles) if (list) make(type, thin ? shuffle(list) : list, false, lods, cone);
      // Kulisse in zwölf Sektoren: was hinter der Kamera steht, wird nicht gezeichnet
      const sec = []; for (const i of farList) { const t = World.trees[i], k = Math.floor((Math.atan2(t.z, t.x) / TAU + 0.5) * 11.999); (sec[k] || (sec[k] = [])).push(i); }
      for (const list of sec) if (list) make(type, list, true, null, cone, lods[2]);
      const nm = new THREE.InstancedMesh(nearG, type === 1 ? cardLarch : cardMat, 64); nm.customDepthMaterial = cardDepth[+(type === 1)]; nm.castShadow = nm.receiveShadow = true; nm.frustumCulled = false; nm.count = 0; nm.visible = false; nm.setColorAt(0, ic.set(0xffffff)); nm.userData.type = type;
      nearTrees.push(nm); scene.add(nm);
    }
    buildRocks(); buildDeco(mkCard(false, true), mkCard(true, true), cardDepth);
  }
  // Felsen: drei Spielarten aus ebenen Bruchflächen; ab „Hoch“ mit feiner Felsstruktur, Moos und Flechten (Farbe und Relief aus der Felstextur, von drei Seiten projiziert)
  let rockMat = null;
  function rockMaterial(deco) {
    const m = Tex.weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })), wx = m.onBeforeCompile;
    m.onBeforeCompile = sh => {
      wx(sh); Object.assign(sh.uniforms, { uDRock: WU.uDRock, uNoiseTex: WU.uNoiseTex, uDeco: WU.uDeco });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP, vRN; uniform vec4 uDeco;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>${deco ? DECO_FADE : ''}
          #ifdef USE_INSTANCING
          vRP = (instanceMatrix*vec4(transformed, 1.)).xyz; vRN = normalize(mat3(instanceMatrix)*objectNormal);
          #else
          vRP = transformed; vRN = objectNormal;
          #endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP, vRN; uniform sampler2D uDRock, uNoiseTex; vec3 rG;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          #ifdef T_HI
          { vec3 n = normalize(vRN), w = pow(abs(n), vec3(8.)); w /= w.x+w.y+w.z;
            vec4 a = texture2D(uDRock, vRP.zy*0.31), b = texture2D(uDRock, vRP.xy*0.31+3.7), c = texture2D(uDRock, vRP.xz*0.31+9.1), a2 = texture2D(uDRock, vRP.zy*0.09), b2 = texture2D(uDRock, vRP.xy*0.09+3.7);
            rG = (w.x*vec3(0., a.g*2.-1., a.r*2.-1.) + w.z*vec3(b.rg*2.-1., 0.) + w.y*vec3(c.r*2.-1., 0., c.g*2.-1.))*0.8 + (w.x*vec3(0., a2.g*2.-1., a2.r*2.-1.) + w.z*vec3(b2.rg*2.-1., 0.))*0.6;
            vec2 r = w.x*a.ba + w.z*b.ba + w.y*c.ba; float t2 = (w.x+w.y*0.5)*a2.a + (w.z+w.y*0.5)*b2.a, nz = texture2D(uNoiseTex, vRP.xz*0.11 + vRP.y*0.07).g, nf = texture2D(uNoiseTex, vRP.xz*0.45 + vRP.y*0.31).b;
            float grn = smoothstep(0., 0.045, diffuseColor.g*0.93 - diffuseColor.r*0.9);       // Mooskappen aus der Eckenfarbe
            vec3 k = mix(vec3(0.105,0.102,0.097), vec3(0.40,0.38,0.34), clamp(0.46 + (r.y-0.5)*1.1 + (t2-0.5)*0.9 + (nz-0.5)*0.35, 0., 1.))*mix(0.5, 1.06, smoothstep(0.12, 0.5, r.x));
            k = mix(k, k*vec3(1.12,1.,0.84), nz);
            k = mix(k, vec3(0.42,0.43,0.36), smoothstep(0.70, 0.80, nf)*smoothstep(0.45,0.6,nz)*0.55); k = mix(k, vec3(0.36,0.22,0.055), smoothstep(0.80, 0.88, texture2D(uNoiseTex, vRP.xz*0.6 + vRP.y*0.5 + 0.3).b)*smoothstep(0.55,0.4,nz)*0.6);   // Landkarten- und Gelbflechten
            float ms = smoothstep(0.42, 0.62, grn*0.75 + (nz-0.5)*0.8 + (r.x-0.5)*0.35)*smoothstep(0.1, 0.55, n.y); k = mix(k, mix(vec3(0.045,0.066,0.018), vec3(0.105,0.135,0.036), nf), ms); rG *= 1.-ms*0.65;
            diffuseColor.rgb = k; }
          #endif`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          #ifdef T_HI
          { vec3 wn = normalize(vRN); normal = normalize(normal - (viewMatrix*vec4(rG - wn*dot(rG, wn), 0.)).xyz); }
          #endif`);
    };
    m.defines = Object.assign({}, m.defines); m.customProgramCacheKey = () => 'alm-fels' + (deco ? '-d' : ''); return m;
  }
  function buildRocks() {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(); rockMat = rockMaterial(false);
    for (let v = 0; v < 3; v++) {
      const list = World.rocks.filter((r, i) => i % 3 === v), lods = [1, 2, 4].map(d => Natur.rock(d, v)), mesh = new THREE.InstancedMesh(lods[1], rockMat, list.length);
      list.forEach((r, i) => { m4.compose(p.set(r.x, drawnH(r.x, r.z) - r.s * (0.15 + 0.5 * smooth(0.45, 1.1, Terrain.slope(r.x, r.z))), r.z), q.setFromEuler(e.set(r.tilt, r.rot, r.tilt * 0.5)), s.set(r.s, r.s * 0.8, r.s * 1.2)); mesh.setMatrixAt(i, m4); });
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.lods = lods; rockMeshes.push(mesh); scene.add(mesh);
    }
  }

  // ------------------------------- Unterwuchs --------------------------------
  // Rein darstellende Zutaten am Waldrand und am Bach: Farne, Zwergsträucher, Jungwuchs, Stümpfe, Totholz, Ufersteine. Eigener Zufall (die Welt
  // bleibt unberührt); nie auf Wegen, im Wasser oder unter Gebäuden. Die ganze Karte ist nur eine Liste – gezeichnet wird, was nahe am Blickpunkt steht.
  const DECO = [['fern', 260], ['shrub', 260], ['young', 90], ['stump', 40], ['log', 24], ['pebble', 420], ['larchling', 50]];
  function buildDeco(barkMat, larchMat, depth) {
    const r = mulberry32(90210 + Terrain.map.seed), R = Terrain.PLAY_R + 14, N = Terrain.noise, tl = Terrain.treeline || 150, hg = !!Terrain.glacier; decoItems = DECO.map(() => []);
    const ok = (x, z) => Math.hypot(x, z) < R && Terrain.slope(x, z) < 0.75 && !Terrain.isWater(x, z) && Math.abs(x - Terrain.streamX(z)) > 3.6 && !(z > 4 && Math.abs(x - Terrain.pathX(z)) < 3.4) && !Terrain.onRoute(x, z, 3.5) && !(hg && (Terrain.ice(x, z) > 0 || Terrain.scree(x, z) > 0.5));
    const add = (k, x, z, s, tone) => { if (ok(x, z)) decoItems[k].push({ x, z, s, rot: r() * TAU, tone, tilt: 0, y: Terrain.h(x, z) }); };
    for (let i = 0; i < World.playTreeCount; i++) {
      const t = World.trees[i], high = hg && Terrain.h(t.x, t.z) > tl - 12, at = d => { const a = r() * TAU, q = d * (0.6 + r() * 0.8); return [t.x + Math.cos(a) * q, t.z + Math.sin(a) * q]; }, wet = N.n2(t.x * 0.05 + 20, t.z * 0.05);
      const nf = wet > -0.1 && !high ? Math.floor(r() * 3.4) : 0, ns = wet < 0.15 || high ? Math.floor(r() * 3.2) : r() < 0.3 ? 1 : 0;
      for (let k = 0; k < nf; k++) { const p = at(1.7); add(0, p[0], p[1], 0.75 + r() * 0.75, r()); }
      for (let k = 0; k < ns; k++) { const p = at(2.1); add(1, p[0], p[1], 0.7 + r() * 0.9, r()); }
      if (r() < 0.20 && !high) { const p = at(2.6), l = treeArt[i] === 1; add(l ? 6 : 2, p[0], p[1], 0.11 + r() * r() * 0.20, r()); }
      if (r() < 0.045) { const p = at(2.3); add(3, p[0], p[1], 0.8 + r() * 0.7, r()); }
      if (r() < 0.022 && !high) { const p = at(2.8); add(4, p[0], p[1], 0.7 + r() * 0.6, r()); }
    }
    for (const st of Terrain.streams) for (let z = Math.max(-R, st.from === undefined ? -R : st.from + 2); z < R; z += 0.30) {
      const sd = r() < 0.5 ? -1 : 1, x = st.x(z) + sd * (1.7 + r() * r() * 3.0); if (Math.hypot(x, z) > R || Terrain.onRoute(x, z, 2.5)) continue;
      decoItems[5].push({ x, z, s: 0.07 + r() * r() * 0.26, rot: r() * TAU, tone: r(), tilt: (r() - 0.5) * 0.8, y: Terrain.h(x, z) });
    }
    // Laub und Zwergsträucher: Eckenfarbe = Helligkeit, Instanzfarbe = Art, uLeafT = Jahreszeit; Blüten (uv.x > 0,5) in der Farbe der Alpenrose
    const leaf = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); leaf.customProgramCacheKey = () => 'alm-laub';
    leaf.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uTime: U.uTime, uWind: U.uWind, uSnowAmt: U.uSnowAmt, uDeco: WU.uDeco, uLeafT: WU.uLeafT, uBloom: WU.uBloom });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind, uBloom; uniform vec4 uDeco; uniform vec3 uLeafT; varying float vUpL;').replace('#include <begin_vertex>', WIND_SWAY.replace('0.0022', '0.06') + DECO_FADE)
        .replace('#include <color_vertex>', `#include <color_vertex>
          { float bl = step(0.5, uv.x)*step(uv.y, 1.5)*uBloom*step(0.10, instanceColor.b/max(instanceColor.g, 1e-3) - 0.42); vColor.rgb = mix(vColor.rgb*uLeafT, color*vec3(0.42,0.055,0.12), bl); }`)
        .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvUpL = dot(viewMatrix[1].xyz, normalize(transformedNormal));');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnowAmt; varying float vUpL;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80,0.86,0.94), uSnowAmt*smoothstep(0.35, 0.8, vUpL)*0.85);')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          { float bl = pow(max(dot(normalize(vViewPosition), -directionalLights[0].direction), 0.), 3.); reflectedLight.directDiffuse *= 1. + bl*1.4; }
          #endif`);
    };
    const stone = rockMaterial(true), geo = { fern: Natur.fern, shrub: Natur.shrub, young: () => Natur.conifer(0, 1), larchling: () => Natur.conifer(1, 2), stump: Natur.stump, log: Natur.log, pebble: () => Natur.rock(1, 1) };
    DECO.forEach(([k, cap], i) => {
      const mat = k === 'fern' || k === 'shrub' ? leaf : k === 'pebble' ? stone : k === 'larchling' ? larchMat : barkMat, m = new THREE.InstancedMesh(geo[k](), mat, cap);
      if (mat === barkMat || mat === larchMat) { m.customDepthMaterial = depth[+(mat === larchMat)]; m.castShadow = true; }
      m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; m.userData.kind = k; m.setColorAt(0, new THREE.Color(1, 1, 1)); decoMeshes.push(m); scene.add(m);
    });
    decoAt = null;
  }
  let decoAt = null;
  const isBlocked = (x, z) => { for (const b of blocked) if (x > b[0] && x < b[1] && z > b[2] && z < b[3]) return true; return false; };
  function fillDeco(cx, cz, rad) {
    if (decoAt && Math.hypot(cx - decoAt[0], cz - decoAt[1]) < 2 && rad === decoAt[2]) return; decoAt = [cx, cz, rad];
    const c = new THREE.Color(), R2 = (rad + 2) * (rad + 2);
    decoMeshes.forEach((m, i) => {
      const cap = DECO[i][1]; let hit = decoItems[i].filter(d => (d.x - cx) * (d.x - cx) + (d.z - cz) * (d.z - cz) < R2 && !isBlocked(d.x, d.z));
      if (hit.length > cap) hit = hit.sort((a, b) => dist2(a.x, a.z, cx, cz) - dist2(b.x, b.z, cx, cz)).slice(0, cap);
      hit.forEach((d, k) => {
        const kind = m.userData.kind, s = d.s;
        m.setMatrixAt(k, _m.compose(_p.set(d.x, d.y + (kind === 'pebble' ? s * 0.12 : -0.02), d.z), _q.setFromEuler(_e.set(d.tilt, d.rot, d.tilt * 0.6)), _s.set(s, s * (kind === 'pebble' ? 0.75 : 1), s)));
        const v = 0.75 + d.tone * 0.5;
        if (kind === 'fern') c.setRGB(0.085 * v, 0.165 * v, 0.036 * v); else if (kind === 'shrub') d.tone > 0.62 ? c.setRGB(0.050 * v, 0.095 * v, 0.055 * v) : c.setRGB(0.075 * v, 0.125 * v, 0.036 * v); else c.setRGB(v, v, v);
        m.setColorAt(k, c);
      });
      m.count = hit.length; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    });
  }
  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
  // Lage eines Baums: aus seiner Nummer abgeleitete, rein darstellende Streuung von Höhe, Breite und Neigung
  function treeMatrix(i, k, out) {
    const t = World.trees[i], a = i * 0.61803 % 1, b = i * 0.37139 % 1, w = t.s * (0.92 + b * 0.18) * k;
    return out.compose(_p.set(t.x, drawnH(t.x, t.z) - 0.15, t.z), _q.setFromEuler(_e.set((a - 0.5) * 0.05, t.rot, (b - 0.5) * 0.05)), _s.set(w, t.s * (0.86 + a * 0.32) * k, w));
  }
  function putTree(i) {
    const ti = treeIndex[i]; if (!ti) return;
    ti.mesh.setMatrixAt(ti.k, treeMatrix(i, nearSet.has(i) ? 0 : treeScale[i] === undefined ? 1 : treeScale[i], _m)); ti.mesh.instanceMatrix.needsUpdate = true;
  }
  function setTree(i, scale) {
    if (!treeIndex[i]) return; treeScale[i] = scale;
    if (nearSet.has(i)) nearDirty = true; putTree(i);
  }
  // Bäume nahe der Kamera zeichnet ein eigenes Netz mit gefalteten, hängenden Ästen; im Bestand sind sie so lange ausgeblendet
  let nearDirty = false;
  function updateNear() {
    const nr = GfxCore.quality.det > 1 && NEAR[GfxCore.qname], cp = GfxCore.camera.position, hit = [];
    if (nr) for (let i = 0; i < World.trees.length; i++) {
      const t = World.trees[i], dx = t.x - cp.x, dz = t.z - cp.z, d = dx * dx + dz * dz; if (d > nr.R * nr.R || !treeIndex[i] || treeScale[i] === 0) continue;
      const dy = Terrain.h(t.x, t.z) + 4 - cp.y, q = d + dy * dy * 0.6; if (q < nr.R * nr.R) hit.push([q, i]);
    }
    if (hit.length > (nr ? nr.trees : 0)) { hit.sort((a, b) => a[0] - b[0]); hit.length = nr.trees; }
    const next = new Set(hit.map(h => h[1])); let same = next.size === nearSet.size && !nearDirty; if (same) for (const i of next) if (!nearSet.has(i)) { same = false; break; }
    if (same) return;
    const old = nearSet; nearSet = next; nearDirty = false;
    for (const i of old) if (!next.has(i)) putTree(i); for (const i of next) if (!old.has(i)) putTree(i);
    const c = new THREE.Color();
    for (const m of nearTrees) {
      let k = 0; for (const i of next) { if (treeArt[i] !== m.userData.type) continue; const ti = treeIndex[i];
        m.setMatrixAt(k, treeMatrix(i, treeScale[i] === undefined ? 1 : treeScale[i], _m)); ti.mesh.getColorAt(ti.k, c); m.setColorAt(k++, c); }
      m.count = k; m.visible = k > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    }
  }
  function treeClone(i) {              // für die Fall-Animation
    const ti = treeIndex[i], near = nearSet.has(i) && nearTrees.find(m => m.userData.type === treeArt[i]), src = near || ti.mesh;
    const m = new THREE.Mesh(src.geometry, src.material); m.castShadow = true; if (src.customDepthMaterial) m.customDepthMaterial = src.customDepthMaterial;
    treeMatrix(i, 1, _m).decompose(m.position, m.quaternion, m.scale); return m;
  }
  function syncTrees(S) {
    for (let i = 0; i < World.playTreeCount; i++) setTree(i, S.trees[i] === undefined ? 1 : S.trees[i] === -1 ? 0 : 0.0001);
  }
  // Astkarten je Baum im Bestand: 76 / 40 / 20 (Nahbäume 128, siehe updateNear). Jede Baumkachel wählt ihre Stufe nach dem Abstand zur Kamera – in der Totalen
  // sind die feinen Zweige ohnehin kleiner als ein Bildpunkt.
  let lodT = 0;
  function treeLod() {
    const q = GfxCore.quality, cp = GfxCore.camera.position;
    for (const m of treeMeshes) {
      const d = m.userData; if (!d.lods) continue; const far = Math.min(q.treeFar, 60);
      const dist = cp.distanceTo(m.boundingSphere.center) - m.boundingSphere.radius, g = q.det ? d.lods[(dist > far ? 1 : 0) + (dist > far * 2.7 ? 1 : 0)] : d.cone;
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
      const cards = d.far ? q.det > 1 : q.det > 0;   // ab „Hoch“ trägt auch die Kulisse Astkarten (weniger Dreiecke als die Kegel, gleicher Umriss wie der nahe Wald)
      m.material = d.mats[cards ? 1 : 0]; m.customDepthMaterial = cards ? d.depth : undefined; if (d.far) m.geometry = cards ? d.card : d.cone;
    }
    for (const m of rockMeshes) m.geometry = m.userData.lods[q.det > 1 ? 1 + q.rock : 0];
    for (const m of [rockMat, decoMeshes[5] && decoMeshes[5].material]) if (m) { if (q.det > 1) m.defines.T_HI = 1; else delete m.defines.T_HI; m.needsUpdate = true; }
    if (q.det) terrainMat.defines.T_DETAIL = 1; else delete terrainMat.defines.T_DETAIL;
    if (q.det > 1) { const D = Natur.detailTextures(GfxCore.renderer); WU.uDRock.value = D[0].texture; WU.uDGrav.value = D[1].texture; WU.uDTurf.value = D[2].texture; terrainMat.defines.T_HI = terrainMat.defines.ALM_WEICHSCHATTEN = 1; } else { delete terrainMat.defines.T_HI; delete terrainMat.defines.ALM_WEICHSCHATTEN; }
    if (GfxCore.qname === 'ultra') terrainMat.defines.T_GRAD = 1; else delete terrainMat.defines.T_GRAD;
    terrainMat.needsUpdate = true;
    if (q.det < 2) for (const m of decoMeshes) m.visible = false;
    decoAt = null; nearDirty = true; lodT = 0; treeLod();
  }
  // Kartenwechsel ('map:build'): Maske, Gelände, Bach, Wald und Felsen der neuen Karte aufbauen, die alten freigeben.
  // Gras und Blumen hängen nur an der Kamera (Höhen- und Maskentextur kommen über die Uniforms) und bleiben stehen.
  function rebuildMap() {
    if (!scene) return;
    treeScale = []; blocked = []; buildMask(); buildTerrain(); buildWater(); buildForest();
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
  const MEADOW = { fruehling: [0.88, 1.12, 0.8], sommer: [1, 1, 1], herbst: [1.62, 0.97, 0.58], winter: [0.95, 0.74, 0.5] },
    // Lärchennadeln: [r, g, b je Helligkeit, Anteil] – im Frühling hellgrün, im Herbst goldgelb, im Winter kahl (graubraunes Geäst)
    LARCH = { fruehling: [0.62, 1.12, 0.36, 0.7], sommer: [0.62, 1.12, 0.36, 0], herbst: [1.95, 1.28, 0.30, 0.92], winter: [0.9, 0.72, 0.5, 1] }, FLOWER = { fruehling: 1, sommer: 1, herbst: 0.22, winter: 0 };
  const LEAF = { fruehling: [1.25, 1.2, 0.9], sommer: [1, 1, 1], herbst: [3.4, 1.05, 0.75], winter: [2.0, 0.8, 0.9] };   // Farne braun, Heidelbeeren rot
  let seasonNow = '', seasonSnap = true;
  function applySeason(dt) {
    const S = Sim.S, sn = S && SEASONS[S.season] ? S.season : 'sommer', def = SEASONS[sn], k = seasonSnap ? 1 : Math.min(1, dt * 0.12), t = WU.uSeasonT.value;
    seasonNow = sn;
    { const lc = LARCH[sn] || LARCH.sommer, u = WU.uLarch.value, kc = u.w < 0.02 ? 1 : k; u.x = lerp(u.x, lc[0], kc); u.y = lerp(u.y, lc[1], kc); u.z = lerp(u.z, lc[2], kc); u.w = lerp(u.w, lc[3], k); }
    const g = MEADOW[sn] || def.grass || [1, 1, 1], hk = WU.uLand.value === 1 ? [1.12, 0.9, 0.7] : [1, 1, 1];   // Hochgebirge: kurzes, falbes Gras
    t.r = lerp(t.r, g[0] * hk[0], k); t.g = lerp(t.g, g[1] * hk[1], k); t.b = lerp(t.b, g[2] * hk[2], k);
    { const l = LEAF[sn] || LEAF.sommer, u = WU.uLeafT.value; u.r = lerp(u.r, l[0], k); u.g = lerp(u.g, l[1], k); u.b = lerp(u.b, l[2], k); WU.uBloom.value = lerp(WU.uBloom.value, sn === 'sommer' || sn === 'fruehling' ? 1 : 0, k); }
    WU.uFlower.value = lerp(WU.uFlower.value, FLOWER[sn] === undefined ? 1 : FLOWER[sn], k);
    // im Hochgebirge liegt die Schneegrenze auch im Sommer tief: die Grate ringsum bleiben weiß
    // Bergalm: eigene Schneegrenze je Jahreszeit (Terrain.LANDS.x.snow) – im Herbst liegt oben schon Schnee, unten ist es noch grün
    const ls = Terrain.LANDS[Terrain.map.land].snow, line = ls && ls[sn] !== undefined ? ls[sn] : WU.uLand.value === 1 ? Math.min(WU.uSnow.value, 138) : WU.uSnow.value;
    WU.uSnowS.value = lerp(WU.uSnowS.value, line, k);
    if (ls) U.uSnowAmt.value = lerp(U.uSnowAmt.value, smooth(120, 45, WU.uSnow.value), k);   // Schnee auf Dächern und Bäumen richtet sich nach der Jahreszeit im Tal
    else U.uSnowAmt.value = Math.max(smooth(120, 45, WU.uSnowS.value), WU.uFresh.value * 0.85);   // Neuschnee liegt auch auf Dächern und Bäumen
    seasonSnap = false;
  }
  let decoOn = false;
  const GS_LOG = Math.log(1.25);   // Stufenfaktor des Grasfensters – im Shader als exp2(Stufe · 0,32193) (siehe grassSetup)
  function update(dt, focus, wet, camDist) {
    applySeason(dt);
    WU.uCenter.value.set(focus.x, focus.z); WU.uGFar.value = clamp((camDist - 40) / 110, 0, 1) * 0.9;
    WU.uGWide.value = clamp(camDist / 17, 1.15, 6); WU.uNearCut.value = clamp(camDist * 0.26, 2, 7);
    // Totale auf größeren Karten (Kamera weiter weg als auf „klein“ möglich): das Grasfenster wächst mit, statt als Fleck zu enden.
    // Weder stufenlos für alle Halme (dann wanderte bei jedem Zoomschritt die ganze Wiese) noch in festen Stufen für alle zugleich
    // (dann setzten sich an jeder Schwelle alle Halme und Blumen schlagartig neu): uGSt ist die gleitende Stufe, und jeder Halm wechselt
    // im Shader an seinem eigenen Punkt der Zoomstrecke in die nächste Fensterstufe – ausgeblendet, nie sichtbar springend.
    // Ohne Zustand: dieselbe Entfernung ergibt immer dasselbe Bild, gleich aus welcher Richtung gezoomt wurde.
    WU.uGSt.value = Math.max(0, Math.log(camDist / 165) / GS_LOG);
    U.uWet.value = lerp(U.uWet.value, wet, Math.min(1, dt * 0.2));
    // Nahwiese und Unterwuchs: Fenster zwischen Blickpunkt und Kamera, beim Herauszoomen schrumpfen sie weg, bevor sie abgeschaltet werden
    const nr = GfxCore.quality.det > 1 && NEAR[GfxCore.qname];
    if (nr) {
      const cp = GfxCore.camera.position, dx = cp.x - focus.x, dz = cp.z - focus.z, dl = Math.hypot(dx, dz) || 1, sh = Math.min(dl * 0.45, nr.W * 0.24), cx = focus.x + dx / dl * sh, cz = focus.z + dz / dl * sh;
      NU.uCenter.value.set(cx, cz); NU.uGWide.value = clamp(camDist / 15, 1, 2.6); NU.uGFade.value = smooth(38, 60, camDist);
      if (nearGrass) for (const m of nearGrass) m.visible = camDist < 60;
      WU.uDeco.value.set(focus.x, focus.z, nr.deco, 1 - smooth(70, 95, camDist)); decoOn = camDist < 95;
    } else decoOn = false;
    lodT -= dt; if (lodT <= 0) { lodT = 0.3; treeLod(); updateNear(); if (decoOn) fillDeco(focus.x, focus.z, nr.deco); else if (decoAt) { decoAt = null; for (const m of decoMeshes) m.visible = false; } }
    maskTimer -= dt;
    if (maskDirty && maskTimer <= 0) { maskT.needsUpdate = true; maskDirty = false; maskTimer = 0.4; }
  }
  return { init, update, stampBuilding, rebuildMask, trample, setTree, treeClone, syncTrees, pushGeo, toGeo, WU };
})();
