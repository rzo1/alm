// Original organic meshes. Anatomy is described here/in Models by ellipsoids and
// tapered segments; a welded surface net joins them into one skin.
// No imported meshes, scans, texture photographs or external meshing tables.
//
// Aufbau eines Wesens: Organic.sculpt formt die Haut aus Anatomie-Volumen, Organic.Koerper sammelt Haut und Kleinteile
// (Augen, Hufe, Kleidung …) in EIN gehäutetes Netz mit einem gemeinsamen Material (Organic.material); Organic.Stufen zeigt
// davon je nach Kameraabstand und Grafikstufe das feine, das mittlere oder das grobe Netz. Eine Figur = ein Zeichenaufruf.
const Organic = (() => {
  const cache = new Map(), sat = x => Math.max(0, Math.min(1, x));
  // o: sub = abziehen (Augenhöhle, Nüster, Maulspalte), k = eigener Übergangsradius
  function ellipsoid(center, radius, bone = 0, rx = 0, rz = 0, o = {}) {
    const [cx, cy, cz] = center, [a, b, c] = radius;
    const sx = Math.sin(rx), co = Math.cos(rx), sz = Math.sin(rz), zo = Math.cos(rz);
    // Hüllquader des gedrehten Ellipsoids
    const ex = Math.hypot(a * zo, b * sz * co, c * sz * sx), ey = Math.hypot(a * sz, b * zo * co, c * zo * sx), ez = Math.hypot(b * sx, c * co), e = [ex, ey, ez];
    return { bone, sub: o.sub, k: o.k, lo: center.map((v, i) => v - e[i]), hi: center.map((v, i) => v + e[i]), distance(x, y, z) {
      x -= cx; y -= cy; z -= cz;
      const xx = zo * x + sz * y, yy = -sz * x + zo * y;
      const yy2 = co * yy + sx * z, zz = -sx * yy + co * z;
      const u = xx / a, v = yy2 / b, w = zz / c, k = Math.sqrt(u * u + v * v + w * w);
      if (k < 1e-8) return -Math.min(a, b, c);
      const p = u / a, q = v / b, r = w / c; return k * (k - 1) / Math.sqrt(p * p + q * q + r * r);
    } };
  }
  function segment(a, b, ra, rb, bone = 0, o = {}) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d2 = dx * dx + dy * dy + dz * dz, r = Math.max(ra, rb);
    return { bone, sub: o.sub, k: o.k, lo: a.map((v, i) => Math.min(v, b[i]) - r), hi: a.map((v, i) => Math.max(v, b[i]) + r), distance(x, y, z) {
      x -= a[0]; y -= a[1]; z -= a[2];
      const t = sat((x * dx + y * dy + z * dz) / d2), u = x - dx * t, v = y - dy * t, w = z - dz * t;
      return Math.sqrt(u * u + v * v + w * w) - (ra + (rb - ra) * t);
    } };
  }
  // Linienzug mit wechselnder Dicke
  const chain = (pts, radii, bone = 0, o) => pts.slice(1).map((p, i) => segment(pts[i], p, radii[i], radii[i + 1], bone, o));
  // Unterteilung einer Achse: step = Zahl oder Liste [[ab, Schrittweite], …] (feiner am Kopf, gröber am Rumpf)
  function axis(lo, hi, step) {
    const s = typeof step === 'number' ? [[lo, step]] : step, out = [lo];
    for (let v = lo; v < hi;) { let h = s[0][1]; for (const [from, w] of s) if (v >= from) h = w; v += h; out.push(v); }
    return Float64Array.from(out);
  }
  // opt.step (Zahl) oder opt.grid = [x, y, z] mit eigener Schrittweite je Achse; opt.push(x,y,z,nx,ny,nz) verschiebt Punkte entlang
  // der Normale (Falten, Wollflocken); opt.ao = Stärke der eingerechneten Verschattung in Mulden
  function sculpt(key, shapes, opt = {}) {
    if (cache.has(key)) return cache.get(key);
    const step = opt.step || .035, blend = opt.blend || .065, grid = opt.grid || [step, step, step];
    const solid = shapes.filter(s => !s.sub), cuts = shapes.filter(s => s.sub);
    const lo = [0, 1, 2].map(i => Math.min(...solid.map(s => s.lo[i])) - blend), hi = [0, 1, 2].map(i => Math.max(...solid.map(s => s.hi[i])) + blend);
    const ax = lo.map((v, i) => axis(v, hi[i], grid[i])), [X, Y, Z] = ax, nx = X.length, ny = Y.length, nz = Z.length, plane = nx * ny;
    const nB = 1 + Math.max(...shapes.map(s => s.bone)), order = solid.concat(cuts), widest = Math.max(...ax.map(a => { let m = 0; for (let i = 1; i < a.length; i++) m = Math.max(m, a[i] - a[i - 1]); return m; }));
    // Ein Volumen wirkt nur bis knapp außerhalb seiner Hülle: spart den größten Teil der Abstandsrechnung
    const field = (x, y, z, weights, far = 0) => {
      let d = 1e3;
      if (weights) weights.fill(0);
      for (const s of order) {
        const k = s.k || blend, r = k + far;
        if (x < s.lo[0] - r || x > s.hi[0] + r || y < s.lo[1] - r || y > s.hi[1] + r || z < s.lo[2] - r || z > s.hi[2] + r) continue;
        const v = s.distance(x, y, z);
        if (s.sub) { const h = sat(.5 - .5 * (d + v) / k); d = d + (-v - d) * h + k * h * (1 - h); continue; }
        const h = sat(.5 + .5 * (v - d) / k);
        d = v + (d - v) * h - k * h * (1 - h);
        if (weights) { for (let i = 0; i < nB; i++) weights[i] *= h; weights[s.bone] += 1 - h; }
      }
      return d;
    };
    const samples = new Float32Array(plane * nz).fill(1e3), first = (a, v) => { let i = 0; while (i < a.length && a[i] < v) i++; return i; };
    for (const s of order) {
      const k = s.k || blend, m = k + widest * 2, b = [0, 1, 2].map(i => [first(ax[i], s.lo[i] - m), first(ax[i], s.hi[i] + m)]);
      for (let z = b[2][0]; z < b[2][1]; z++) for (let y = b[1][0]; y < b[1][1]; y++) for (let x = b[0][0]; x < b[0][1]; x++) {
        const i = x + y * nx + z * plane, d = samples[i], v = s.distance(X[x], Y[y], Z[z]);
        if (s.sub) { const h = sat(.5 - .5 * (d + v) / k); samples[i] = d + (-v - d) * h + k * h * (1 - h); }
        else { const h = sat(.5 + .5 * (v - d) / k); samples[i] = v + (d - v) * h - k * h * (1 - h); }
      }
    }
    const pos = [], nor = [], uv = [], indices = [], skinIndex = [], skinWeight = [], col = [], ao = [];
    const weights = new Float64Array(nB), eps = .004, white = new THREE.Color(0xffffff);
    const vertex = (x, y, z) => {
      let gx = field(x + eps, y, z) - field(x - eps, y, z), gy = field(x, y + eps, z) - field(x, y - eps, z), gz = field(x, y, z + eps) - field(x, y, z - eps);
      const len = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= len; gy /= len; gz /= len;
      const i = pos.length / 3; field(x, y, z, weights);
      let shade = 1;
      if (opt.ao) { let occ = 0; for (const [r, w] of [[.05, .5], [.11, .3], [.2, .2]]) occ += w * sat(1 - field(x + gx * r, y + gy * r, z + gz * r, null, .16) / r); shade = 1 - opt.ao * occ; }
      const c = opt.colorAt ? opt.colorAt(x, y, z, gx, gy, gz) : white; col.push(c.r, c.g, c.b); ao.push(shade);
      if (opt.push) { const p = opt.push(x, y, z, gx, gy, gz); x += gx * p; y += gy * p; z += gz * p; }
      pos.push(x, y, z); nor.push(gx, gy, gz);
      // Continuous cylindrical UVs: longitudinal fur direction, no per-face projection jumps.
      uv.push(z * .6, Math.atan2(x, y - (opt.uvY || 0)) / (Math.PI * 2));
      let a = 0, b = -1; for (let j = 1; j < nB; j++) if (weights[j] > weights[a]) a = j;
      const top = [a]; let total = weights[a];
      for (let n = 1; n < 4 && n < nB; n++) { b = -1; for (let j = 0; j < nB; j++) if (!top.includes(j) && (b < 0 || weights[j] > weights[b])) b = j; top.push(b); total += weights[b]; }
      for (let j = 0; j < 4; j++) { skinIndex.push(top[j] || 0); skinWeight.push(top[j] === undefined ? 0 : weights[top[j]] / (total || 1)); }
      if (!total) skinWeight[skinWeight.length - 4] = 1;
      return i;
    };
    const tri = (a, b, c) => {
      const ax = pos[b * 3] - pos[a * 3], ay = pos[b * 3 + 1] - pos[a * 3 + 1], az = pos[b * 3 + 2] - pos[a * 3 + 2];
      const bx = pos[c * 3] - pos[a * 3], by = pos[c * 3 + 1] - pos[a * 3 + 1], bz = pos[c * 3 + 2] - pos[a * 3 + 2];
      const dot = (ay * bz - az * by) * (nor[a * 3] + nor[b * 3] + nor[c * 3]) + (az * bx - ax * bz) * (nor[a * 3 + 1] + nor[b * 3 + 1] + nor[c * 3 + 1]) + (ax * by - ay * bx) * (nor[a * 3 + 2] + nor[b * 3 + 2] + nor[c * 3 + 2]);
      if (Math.abs(dot) > 1e-12) indices.push(a, dot > 0 ? b : c, dot > 0 ? c : b);
    };
    // One vertex per surface cell, averaged from its twelve edge crossings.
    // Quads across sign-changing grid edges share those vertices exactly.
    const offsets = [0, 1, nx, nx + 1, plane, plane + 1, plane + nx, plane + nx + 1];
    const cellVertex = new Int32Array(samples.length).fill(-1);
    const cellEdges = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
    for (let z=0;z<nz-1;z++) for(let y=0;y<ny-1;y++) for(let x=0;x<nx-1;x++) {
      const base=x+y*nx+z*plane; let mask=0;
      for(let i=0;i<8;i++)if(samples[base+offsets[i]]<0)mask|=1<<i;
      if(!mask||mask===255)continue;
      let px=0,py=0,pz=0,n=0;
      for(const [a,b] of cellEdges) {
        if(!!(mask & 1<<a)===!!(mask & 1<<b))continue;
        const t=samples[base+offsets[a]]/(samples[base+offsets[a]]-samples[base+offsets[b]]);
        px+=(a&1)+((b&1)-(a&1))*t;py+=((a>>1)&1)+(((b>>1)&1)-((a>>1)&1))*t;pz+=(a>>2)+((b>>2)-(a>>2))*t;n++;
      }
      cellVertex[base]=vertex(X[x]+px/n*(X[x+1]-X[x]),Y[y]+py/n*(Y[y+1]-Y[y]),Z[z]+pz/n*(Z[z+1]-Z[z]));
    }
    const quad=(a,b,c,d)=>{a=cellVertex[a];b=cellVertex[b];c=cellVertex[c];d=cellVertex[d];if(Math.min(a,b,c,d)<0)return;tri(a,b,c);tri(a,c,d);};
    for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++) {
      const a=x+y*nx+z*plane,inside=samples[a]<0;
      if(inside!==(samples[a+1]<0))quad(a-nx-plane,a-plane,a,a-nx);
      if(inside!==(samples[a+nx]<0))quad(a-1-plane,a-1,a,a-plane);
      if(inside!==(samples[a+plane]<0))quad(a-1-nx,a-nx,a,a-1);
    }
    const geo = new THREE.BufferGeometry();
    for (const [name, data, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3], ['ao', ao, 1], ['skinWeight', skinWeight, 4]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4)); geo.setIndex(indices);
    if (opt.push) geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.userData.shared = true; geo.userData.originalSculpt = key; cache.set(key, geo);
    return geo;
  }

  // ------------------------------ Material ---------------------------------
  // Ein Material für alle Wesen. Je Eckpunkt steht in aStoff: x = Oberfläche (0 glatt, bis 0,5 Gewebe/Leder, 0,5–1 Haar), y = Rauheit,
  // z = Metall, w = Strichrichtung (0 = längs zum Rumpf, 1 = senkrecht: Beine, Haupthaar). Die Haarsträhnen kommen aus einer kleinen, beim Start
  // berechneten Textur (R Strähnen, G Locken, B Korn), dreiseitig auf die Ruhelage projiziert: keine Nähte, folgt der Bewegung.
  const STOFF = { plain: [.18, .8, 0, 1], cloth: [.42, .96, 0, 1], leather: [.30, .58, 0, 1], felt: [.36, .97, 0, 1], skin: [.06, .60, 0, 1], hair: [.92, .62, 0, 1], fur: [.8, .9, 0, 0], metal: [.05, .38, 1, 1],
    timber: [.3, .85, 0, 1], wood: [.3, .85, 0, 1], horn: [.12, .42, 0, 1], nass: [0, .16, 0, 1], auge: [0, .04, 0, 1] };
  let haarT = null; const mats = new Map();
  function haarTex() {
    if (haarT) return haarT;
    const S = 256, c = Tex.mk(S), g = c.getContext('2d'), im = g.createImageData(S, S), a = Tex.tileNoise(S, 40, 811, 2, 4), t = Tex.tileNoise(S, 9, 812, 2, 2), b = Tex.tileNoise(S, 48, 813, 2);
    // Locken: Abstand zu zufällig gesetzten Mitten, je Locke ein kleiner Wirbel
    const N = 11, r = mulberry32(814), px = [], py = []; for (let i = 0; i < N * N; i++) { px.push((i % N + .15 + r() * .7) / N); py.push((Math.floor(i / N) + .15 + r() * .7) / N); }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, u = x / S, v = y / S, cx = Math.floor(u * N), cy = Math.floor(v * N); let best = 9, ang = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const k = (cy + dy + N) % N * N + (cx + dx + N) % N; let ex = u - px[k], ey = v - py[k]; ex -= Math.round(ex); ey -= Math.round(ey); const d = Math.hypot(ex, ey) * N; if (d < best) { best = d; ang = Math.atan2(ey, ex); } }
      const curl = sat(1.05 - best * 1.15) * (.82 + .18 * Math.sin(ang * 1 + best * 13));
      im.data[i * 4] = sat((a[i] - .5) * 1.7 + .5 + (t[i] - .5) * .35) * 255; im.data[i * 4 + 1] = curl * 255; im.data[i * 4 + 2] = sat((b[i] - .5) * 1.6 + .5) * 255; im.data[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0); haarT = Tex.tex(c, false); return haarT;
  }
  const GLSL_HAAR = `
    uniform sampler2D uHaar; uniform float uAssetDetail; varying vec3 vRuhe, vRuheN; varying vec4 vStoff; varying vec2 vFeld;
    vec2 haarUV(vec3 p, vec3 a, float senk){
      vec2 lang = a.x>a.y && a.x>a.z ? vec2(p.y+p.z*0.4, p.z-p.y*0.4) : a.y>a.z ? p.xz : vec2(p.x, p.y);
      vec2 hoch = a.x>a.z ? vec2(p.z, p.y) : vec2(p.x, p.y);
      return (senk>0.5 ? hoch : lang)*3.4;
    }
    vec3 haarTri(vec3 p, vec3 n, float senk){
      vec3 w = pow(abs(n), vec3(4.)); w /= w.x+w.y+w.z;
      return texture2D(uHaar, haarUV(p, vec3(1.,0.,0.), senk)).rgb*w.x + texture2D(uHaar, haarUV(p, vec3(0.,1.,0.), senk)).rgb*w.y + texture2D(uHaar, haarUV(p, vec3(0.,0.,1.), senk)).rgb*w.z;
    }`;
  // Herdentiere (InstancedMesh ohne Skelett): Beine pendeln und der Kopf senkt sich im Eckpunkt-Shader. aGlied = Gewicht (Bein > 0, Kopf < 0),
  // Taktversatz, Drehpunkt y/z; aGang (je Tier) = Takt, Ausschlag, Kopfneigung, Kopfdrehung
  const HERDE_A = ' attribute vec4 aGlied, aGang;';
  const HERDE_N = `{ float w = abs(aGlied.x), a = aGlied.x > 0. ? sin(6.2832*(aGang.x+aGlied.y))*aGang.y*w : aGang.z*w; float c = cos(a), s = sin(a); objectNormal.yz = vec2(c*objectNormal.y - s*objectNormal.z, s*objectNormal.y + c*objectNormal.z); }`;
  const HERDE_P = `{ float w = abs(aGlied.x), a = aGlied.x > 0. ? sin(6.2832*(aGang.x+aGlied.y))*aGang.y*w : aGang.z*w; float c = cos(a), s = sin(a);
    vec2 q = transformed.yz - aGlied.zw; transformed.yz = aGlied.zw + vec2(c*q.x - s*q.y, s*q.x + c*q.y);
    if (aGlied.x > 0.) transformed.y += max(0., -cos(6.2832*(aGang.x+aGlied.y)))*aGang.y*0.16*w;
    else { float b = aGang.w*w, d = transformed.z - aGlied.w; transformed.xz = vec2(cos(b)*transformed.x + sin(b)*d, aGlied.w + cos(b)*d - sin(b)*transformed.x); } }`;
  // o.wolle: Locken statt Strähnen; o.schale: Haarschalen (siehe pelz)
  function material(o = {}) {
    const key = (o.wolle ? 'w' : 'h') + (o.schale ? 's' : '') + (o.herde ? 'i' : ''); if (mats.has(key)) return mats.get(key);
    const m = Tex.weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), false), wx = m.onBeforeCompile, tex = haarTex();
    m.onBeforeCompile = sh => {
      wx(sh); sh.uniforms.uHaar = { value: tex }; sh.uniforms.uAssetDetail = GfxCore.U.uAssetDetail;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
          attribute vec4 aStoff; attribute vec2 aFeld; varying vec4 vStoff; varying vec2 vFeld;${o.herde ? HERDE_A : ''} varying vec3 vRuhe, vRuheN;${o.schale ? ' attribute float aSchale, aLaenge; varying vec2 vSchale;' : ''}`)
        .replace('#include <color_vertex>', `vColor = pow(color, vec3(2.2));   // als Gammawert in 8 Bit abgelegt
          #ifdef USE_INSTANCING_COLOR
            vColor *= mix(vec3(1.), instanceColor, step(0.51, aStoff.x));   // Hufe, Augen und Nase bleiben, wie sie sind
          #endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vStoff = aStoff; vFeld = aFeld; vRuhe = position; vRuheN = normal;
          ${o.schale ? 'vSchale = vec2(aSchale, aLaenge); transformed += (objectNormal + (aStoff.w>0.5 ? vec3(0.,-0.9,-0.15) : vec3(0.,-0.45,-0.75))*aSchale*0.8)*aLaenge*aSchale;' : ''}${o.herde ? HERDE_P : ''}`);
      if (o.herde) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + HERDE_N);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nfloat haarH, haarK;' + (o.schale ? ' varying vec2 vSchale;' : '') + GLSL_HAAR)
        .replace('#include <color_fragment>', `#include <color_fragment>
          haarH = 0.; haarK = clamp(vStoff.x*2. - 1., 0., 1.); float strich = 0.5;
          ${o.schale ? `{ if (vSchale.y < 0.004) discard;
            vec3 q = haarTri(vRuhe*${o.wolle ? '1.04' : '1.6'}, vRuheN, vStoff.w); strich = q.r; float s = q.${o.wolle ? 'g' : 'r'};
            if (s < ${o.wolle ? '0.08 + vSchale.x*0.62' : '0.26 + vSchale.x*0.44'}) discard;
            diffuseColor.rgb *= 0.62 + 0.55*vSchale.x; }` : `
          if (uAssetDetail > 0.5) {
            vec3 q; if (uAssetDetail > 1.5) q = haarTri(vRuhe, vRuheN, vStoff.w); else q = texture2D(uHaar, haarUV(vRuhe, abs(vRuheN), vStoff.w)).rgb;
            strich = q.r; float haar = ${o.wolle ? 'q.g' : 'q.r'}, korn = min(1., vStoff.x*2.)*(1.-step(0.51, vStoff.x));
            diffuseColor.rgb *= mix(1. + (q.b-0.5)*0.16*korn, ${o.wolle ? '0.66 + 0.46*haar' : '0.80 + 0.40*haar'}, haarK);
            haarH = haarK*haar*${o.wolle ? '0.011' : '0.0042'} + korn*q.b*0.0005;
          }`}
          { float f = vFeld.x + (strich-0.5)*0.16, w = 0.03 + fwidth(vFeld.x); vec3 hell = vec3(0.60,0.54,0.44)*(0.80 + 0.40*strich);
            diffuseColor.rgb = mix(diffuseColor.rgb, hell, smoothstep(0.5-w, 0.5+w, f)); }
          diffuseColor.rgb *= mix(1., vFeld.y, 0.55);`)
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vFeld.y;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vStoff.y;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vStoff.z*0.8;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          ${o.schale ? '' : `if (uAssetDetail > 1.5) {   // Strähnen, Gewebe und Poren als feines Relief
            vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition), r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
            float hx = dFdx(haarH), hy = dFdy(haarH); vec3 kipp = (hx*r1 + hy*r2)*0.8*sign(det)/max(abs(det), 1e-14); normal = normalize(normal - kipp*min(1., 0.8/max(length(kipp), 1e-5)));
          }`}`)
        .replace('#include <opaque_fragment>', `{ vec3 vd = normalize(vViewPosition); float kante = pow(1.-saturate(dot(normal, vd)), 3.);
            // Haar, Filz und Tuch streuen am Rand; feuchte Augen und Nasen spiegeln den hellen Himmel
            outgoingLight += diffuseColor.rgb*uSkyRefl*kante*(0.16 + 0.44*haarK)*step(0.5, uAssetDetail);
            float nass = 1.-smoothstep(0.04, 0.26, vStoff.y); nass *= 1.-step(0.5, vStoff.z);
            vec3 refl = reflect(-vd, normal), licht = normalize(viewMatrix[1].xyz + vec3(0.35, 0., 0.55));
            outgoingLight += uSkyRefl*nass*(0.05 + 0.10*max(refl.y, 0.) + 1.5*smoothstep(0.93, 0.975, dot(refl, licht))); }
          #include <opaque_fragment>`);
    };
    // Kantenglättung: schmale Kanten (Ohren, Federn, Säume) decken oft nur einen Teil des Bildpunkts. Ohne „centroid“ würden Farbe und Normale
    // dort über das Dreieck hinaus hochgerechnet – das gibt dunkle Punkte.
    const roh = m.onBeforeCompile, fest = s => s.replace(/varying vec3 (vNormal|vColor)/g, 'centroid varying vec3 $1').replace(/varying vec([24]) (vStoff|vFeld)/g, 'centroid varying vec$1 $2').replace('varying vec3 vRuhe, vRuheN', 'centroid varying vec3 vRuhe, vRuheN');
    m.onBeforeCompile = sh => { roh(sh); for (const k of ['vertexShader', 'fragmentShader']) { const t = k === 'vertexShader' ? 'vertex' : 'fragment'; for (const c of ['normal_pars_', 'color_pars_']) sh[k] = sh[k].replace(`#include <${c}${t}>`, THREE.ShaderChunk[c + t]); sh[k] = fest(sh[k]); } };
    m.customProgramCacheKey = () => 'alm-wesen-' + key;
    // Material.clone übernimmt eigene Shader nicht (gebraucht für dunkel getönte Kadaver)
    m.clone = function () { const c = THREE.MeshStandardMaterial.prototype.clone.call(this); c.onBeforeCompile = this.onBeforeCompile; c.customProgramCacheKey = this.customProgramCacheKey; c.clone = this.clone; return c; };
    mats.set(key, m); return m;
  }

  // ---------------------------- Körper sammeln ------------------------------
  // Alles in Ruhelage des Wesens (Wurzel ohne Drehung); Einzelteile hängen starr an ihrem Knochen oder folgen weight(x,y,z) → [a, b, Anteil b].
  class Koerper {
    constructor(bones, herde) { this.bones = bones; this.herde = herde; this.p = []; this.n = []; this.c = []; this.s = []; this.l = []; this.f = []; this.g = []; this.e = []; this.bi = []; this.bw = []; this.idx = []; }
    id(b) { return typeof b === 'number' ? b : this.bones.indexOf(b); }
    vert(x, y, z, nx, ny, nz, r, g, b, s, l, f, o) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(r, g, b); this.s.push(s[0], s[1], s[2], s[3]); this.l.push(l || 0); this.f.push(f || 0, o === undefined ? 1 : o); this.g.push(0, 0, 0, 0); this.e.push(0); }
    // fleck(x,y,z) 0…1: über 0,5 ist das Fell dort hell (scharfe Fleckengrenze entsteht erst im Shader)
    // o: stoff (Name oder [x,y,z,w]), stoffAt(x,y,z), colorAt(x,y,z,nx,ny,nz), bone, weight, local (Teil in Knochenkoordinaten), len (Haarlänge für Schalen)
    add(geo, o = {}) {
      const a = geo.attributes, base = this.p.length / 3, n = a.position.count, st = typeof o.stoff === 'string' ? STOFF[o.stoff] : o.stoff || STOFF.plain, id = this.id(o.bone || 0);
      const m = o.local ? this.bones[id] ? this.bones[id].matrixWorld.clone() : new THREE.Matrix4() : new THREE.Matrix4(); if (o.matrix) m.multiply(o.matrix);
      const nm = new THREE.Matrix3().getNormalMatrix(m), p = new THREE.Vector3(), q = new THREE.Vector3(), one = [1, 1, 1];
      const flat = o.color !== undefined ? Models.C(o.color) : null;
      for (let i = 0; i < n; i++) {
        p.fromBufferAttribute(a.position, i).applyMatrix4(m); q.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); if (!(q.lengthSq() > .5)) q.set(0, 1, 0);
        const c = o.colorAt ? o.colorAt(p.x, p.y, p.z, q.x, q.y, q.z) : flat, k = a.color && !(o.colorAt && !o.shade) ? [a.color.getX(i), a.color.getY(i), a.color.getZ(i)] : one;
        const s = o.stoffAt ? o.stoffAt(p.x, p.y, p.z, q.x, q.y, q.z) : st, len = typeof o.len === 'function' ? o.len(p.x, p.y, p.z, q.x, q.y, q.z) : o.len, fl = o.fleck ? o.fleck(p.x, p.y, p.z, q.x, q.y, q.z) : 0;
        if (o.himmel) { q.y += o.himmel; q.normalize(); }   // dünne, lichtdurchlässige Teile (Ohren) bekommen immer etwas Himmelslicht
        this.vert(p.x, p.y, p.z, q.x, q.y, q.z, (c ? c.r : 1) * k[0], (c ? c.g : 1) * k[1], (c ? c.b : 1) * k[2], s, len, fl, a.ao ? a.ao.getX(i) : o.ao);
        if (o.klein && o.klein[i]) this.e[this.e.length - 1] = 1;
        if (o.weight) { const w = o.weight(p.x, p.y, p.z); this.bi.push(w[0], w[1], 0, 0); this.bw.push(1 - w[2], w[2], 0, 0); }
        else if (a.skinIndex && o.bone === undefined) for (let j = 0; j < 4; j++) { this.bi.push(a.skinIndex.array[i * 4 + j]); this.bw.push(a.skinWeight.array[i * 4 + j]); }
        else { this.bi.push(id, 0, 0, 0); this.bw.push(1, 0, 0, 0); }
        if (this.herde) {   // Knochengewichte → Pendelgewicht im Shader
          const e = this.bi.length - 4, g = this.g.length - 4; let best = null, w = 0; for (let j = 0; j < 4; j++) { const q = this.herde[this.bi[e + j]]; if (q && this.bw[e + j] > w) { w = this.bw[e + j]; best = q; } }
          if (best) { this.g[g] = best.kopf ? -w : w; this.g[g + 1] = best.takt || 0; this.g[g + 2] = best.y; this.g[g + 3] = best.z; }
        }
      }
      if (geo.index) for (const i of geo.index.array) this.idx.push(base + i); else for (let i = 0; i < n; i++) this.idx.push(base + i);
      return this;
    }
    // Baukasten-Teile (Models.MB): Materialname → Oberfläche
    mb(bone, fn, o = {}) {
      const b = new Models.MB(); fn(b);
      for (const mat in b.parts) {
        const P = b.parts[mat].core; if (!P || !P.pos.length) continue;   // Puffer je Detailstufe (34_models.js); Figuren nutzen nur den Kern
        const g = new THREE.BufferGeometry(); for (const [k, d] of [['position', P.pos], ['normal', P.nor], ['color', P.col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(d, 3));
        // Schnüre, Knöpfe, Mundlinien: nur in der feinen Stufe (vergröbert gäben sie Flecken)
        const klein = new Uint8Array(P.pos.length / 3); if (mat !== 'hair' && mat !== 'horn') for (const q of b.recs) if (q.mat === mat && (d => d[1] < .026 || d[0] < (mat === 'metal' ? .03 : .016))([0, 1, 2].map(j => q.hi[j] - q.lo[j]).sort((a, b) => a - b))) klein.fill(1, q.i0, q.i0 + q.n);
        this.add(g, Object.assign({ bone, stoff: STOFF[mat] ? mat : 'plain', local: true, klein }, o)); g.dispose();
      }
      return this;
    }
    // Punkte zusammenlegen, die in Lage, Normale und Farbe übereinstimmen
    build(shared = true) {
      const n = this.p.length / 3, P = Float32Array.from(this.p), N = Float32Array.from(this.n), C = this.c, size = 1 << Math.ceil(Math.log2(n * 2 + 2)), table = new Int32Array(size).fill(-1), remap = new Uint32Array(n), keep = [];
      const q = (v, s) => Math.round(v * s) | 0;
      for (let i = 0; i < n; i++) {
        const a = q(P[i * 3], 2500), b = q(P[i * 3 + 1], 2500), c = q(P[i * 3 + 2], 2500), d = q(N[i * 3], 14) + 40 * q(N[i * 3 + 1], 14) + 1600 * q(N[i * 3 + 2], 14), e = q(C[i * 3] + C[i * 3 + 1] * 2 + C[i * 3 + 2] * 4, 60) + this.bi[i * 4] * 9000;
        let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791) ^ Math.imul(d, 2654435) ^ Math.imul(e, 97531)) & (size - 1);
        for (;;) {
          const j = table[h]; if (j < 0) { table[h] = i; remap[i] = keep.length; keep.push(i); break; }
          if (Math.abs(P[j * 3] - P[i * 3]) < 4e-4 && Math.abs(P[j * 3 + 1] - P[i * 3 + 1]) < 4e-4 && Math.abs(P[j * 3 + 2] - P[i * 3 + 2]) < 4e-4 && N[j * 3] * N[i * 3] + N[j * 3 + 1] * N[i * 3 + 1] + N[j * 3 + 2] * N[i * 3 + 2] > .985 && Math.abs(C[j * 3] - C[i * 3]) + Math.abs(C[j * 3 + 1] - C[i * 3 + 1]) + Math.abs(C[j * 3 + 2] - C[i * 3 + 2]) < .02 && this.bi[j * 4] === this.bi[i * 4]) { remap[i] = remap[j]; break; }
          h = (h + 1) & (size - 1);
        }
      }
      const m = keep.length, out = { p: new Float32Array(m * 3), n: new Float32Array(m * 3), c: new Uint8Array(m * 3), s: new Uint8Array(m * 4), f: new Uint8Array(m * 2), l: new Float32Array(m), g: this.herde ? new Float32Array(m * 4) : null, bi: new Uint8Array(m * 4), bw: new Float32Array(m * 4) };
      keep.forEach((i, k) => {
        for (let j = 0; j < 3; j++) { out.p[k * 3 + j] = P[i * 3 + j]; out.n[k * 3 + j] = N[i * 3 + j]; out.c[k * 3 + j] = Math.round(sat(C[i * 3 + j] ** (1 / 2.2)) * 255); }
        for (let j = 0; j < 4; j++) { out.s[k * 4 + j] = Math.round(sat(this.s[i * 4 + j]) * 255); out.bi[k * 4 + j] = this.bi[i * 4 + j]; out.bw[k * 4 + j] = this.bw[i * 4 + j]; }
        if (out.g) for (let j = 0; j < 4; j++) out.g[k * 4 + j] = this.g[i * 4 + j];
        out.l[k] = this.l[i]; out.f[k * 2] = Math.round(sat(this.f[i * 2]) * 255); out.f[k * 2 + 1] = Math.round(sat(this.f[i * 2 + 1]) * 255);
      });
      const idx = []; for (let i = 0; i < this.idx.length; i += 3) { const a = remap[this.idx[i]], b = remap[this.idx[i + 1]], c = remap[this.idx[i + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
      const g = pack(out, idx, shared); g.userData.klein = Uint8Array.from(keep, i => this.e[i]); return g;
    }
  }
  function pack(o, idx, shared) {
    const g = new THREE.BufferGeometry(), F = (a, n, norm) => new THREE.BufferAttribute(a, n, norm);
    g.setAttribute('position', F(o.p, 3)); g.setAttribute('normal', F(o.n, 3)); g.setAttribute('color', F(o.c, 3, true)); g.setAttribute('aStoff', F(o.s, 4, true)); g.setAttribute('aFeld', F(o.f, 2, true));
    g.setAttribute('skinIndex', F(o.bi, 4)); g.setAttribute('skinWeight', F(o.bw, 4));
    if (o.g) g.setAttribute('aGlied', F(o.g, 4));
    g.setIndex(F(o.p.length / 3 > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), 1));
    g.userData.laenge = o.l; g.userData.shared = shared; g.computeBoundingSphere(); return g;
  }
  // Vereinfachen durch Rasterzellen: alle Punkte einer Zelle (getrennt nach Blickseite) werden einer, entartete Dreiecke fallen weg
  function coarse(geo, cell, shared = true) {
    const a = geo.attributes, P = a.position.array, N = a.normal.array, C = a.color.array, S = a.aStoff.array, E = a.aFeld.array, G = a.aGlied && a.aGlied.array, I = a.skinIndex.array, W = a.skinWeight.array, L = geo.userData.laenge, n = P.length / 3;
    const map = new Map(), remap = new Uint32Array(n), acc = [];
    for (let i = 0; i < n; i++) {
      const x = Math.floor(P[i * 3] / cell) + 200, y = Math.floor(P[i * 3 + 1] / cell) + 200, z = Math.floor(P[i * 3 + 2] / cell) + 200, key = ((x * 512 + y) * 512 + z) * 4 + (N[i * 3] > 0 ? 1 : 0) + (N[i * 3 + 1] + N[i * 3 + 2] * .6 > 0 ? 2 : 0);
      let k = map.get(key); if (k === undefined) { k = acc.length; map.set(key, k); acc.push({ i, c: 0, top: -9, v: new Float64Array(16), d: [0, 0, 0] }); }
      const o = acc[k]; remap[i] = k; for (let j = 0; j < 3; j++) o.d[j] += N[i * 3 + j];
    }
    // Liegen mehrere Schichten übereinander (Hemd unter Weste, Bein unter Rock), zählt nur die äußerste: sonst mischen sich ihre Farben
    const hoch = i => { const d = acc[remap[i]].d; return P[i * 3] * d[0] + P[i * 3 + 1] * d[1] + P[i * 3 + 2] * d[2]; };
    for (const o of acc) { const l = Math.hypot(...o.d) || 1; o.d = o.d.map(v => v / l); }
    const weg = geo.userData.klein; for (let i = 0; i < n; i++) { if (weg && weg[i]) continue; const o = acc[remap[i]], h = hoch(i); if (h > o.top) { o.top = h; o.i = i; } }
    for (let i = 0; i < n; i++) {
      const o = acc[remap[i]], v = o.v; if (weg && weg[i] || hoch(i) < o.top - Math.min(.007, cell * .2)) continue; o.c++;
      for (let j = 0; j < 3; j++) { v[j] += P[i * 3 + j]; v[3 + j] += N[i * 3 + j]; v[6 + j] += C[i * 3 + j]; } for (let j = 0; j < 4; j++) v[9 + j] += S[i * 4 + j]; v[13] += L ? L[i] : 0; v[14] += E[i * 2]; v[15] += E[i * 2 + 1];
    }
    const m = acc.length, out = { p: new Float32Array(m * 3), n: new Float32Array(m * 3), c: new Uint8Array(m * 3), s: new Uint8Array(m * 4), f: new Uint8Array(m * 2), l: new Float32Array(m), g: G ? new Float32Array(m * 4) : null, bi: new Uint8Array(m * 4), bw: new Float32Array(m * 4) };
    acc.forEach((o, k) => {
      const v = o.v, z = o.c || 1, len = Math.hypot(v[3], v[4], v[5]) || 1;
      for (let j = 0; j < 3; j++) { out.p[k * 3 + j] = v[j] / z; out.n[k * 3 + j] = v[3 + j] / len; out.c[k * 3 + j] = v[6 + j] / z; }
      for (let j = 0; j < 4; j++) { out.s[k * 4 + j] = v[9 + j] / z; out.bi[k * 4 + j] = I[o.i * 4 + j]; out.bw[k * 4 + j] = W[o.i * 4 + j]; }
      if (G) for (let j = 0; j < 4; j++) out.g[k * 4 + j] = G[o.i * 4 + j];
      out.l[k] = v[13] / z; out.f[k * 2] = v[14] / z; out.f[k * 2 + 1] = v[15] / z;
    });
    const fein = geo.userData.klein, src = geo.index.array, idx = [], seen = new Set();
    for (let i = 0; i < src.length; i += 3) {
      if (fein && fein[src[i]]) continue;
      const x = remap[src[i]], y = remap[src[i + 1]], z = remap[src[i + 2]]; if (x === y || y === z || x === z) continue;
      const lo = Math.min(x, y, z), hi = Math.max(x, y, z), key = (lo * m + (x + y + z - lo - hi)) * m + hi; if (seen.has(key)) continue; seen.add(key); idx.push(x, y, z);
    }
    return pack(out, idx, shared);
  }

  // ------------------------------ Haarschalen -------------------------------
  // Mehrere leicht nach außen versetzte Kopien der behaarten Haut, von denen nur einzelne Strähnen stehen bleiben. Für gehäutete Tiere als
  // Instanzen (eine Geometrie, ein Zeichenaufruf), für Herden (InstancedMesh) fest in die Geometrie gebacken.
  function pelz(geo, layers, baked = false) {
    const L = geo.userData.laenge, src = geo.index.array, keep = [];
    for (let i = 0; i < src.length; i += 3) if (L[src[i]] + L[src[i + 1]] + L[src[i + 2]] > .012) keep.push(src[i], src[i + 1], src[i + 2]);
    const g = baked ? new THREE.BufferGeometry() : new THREE.InstancedBufferGeometry(), n = L.length;
    if (!baked) {
      for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
      g.setAttribute('aLaenge', new THREE.BufferAttribute(L, 1)); g.setAttribute('aSchale', new THREE.InstancedBufferAttribute(Float32Array.from({ length: layers }, (_, i) => (i + 1) / layers), 1)); g.instanceCount = layers; g.setIndex(keep);
    } else {
      for (const [k, a] of Object.entries(geo.attributes)) { if (k.startsWith('skin')) continue; const d = new a.array.constructor(a.array.length * layers); for (let s = 0; s < layers; s++) d.set(a.array, s * a.array.length); g.setAttribute(k, new THREE.BufferAttribute(d, a.itemSize, a.normalized)); }
      const len = new Float32Array(n * layers), sh = new Float32Array(n * layers), idx = [];
      for (let s = 0; s < layers; s++) { len.set(L, s * n); sh.fill((s + 1) / layers, s * n, (s + 1) * n); for (const i of keep) idx.push(i + s * n); }
      g.setAttribute('aLaenge', new THREE.BufferAttribute(len, 1)); g.setAttribute('aSchale', new THREE.BufferAttribute(sh, 1)); g.setIndex(idx);
    }
    g.boundingSphere = geo.boundingSphere.clone(); g.userData.shared = true; return g;
  }

  // ------------------------------ Detailstufen ------------------------------
  // Der Renderer ruft update(camera) von selbst auf (isLOD). Grenzen in Metern je Grafikstufe: [fein bis, mittel bis].
  const GRENZEN = { low: [0, 22], medium: [17, 45], high: [27, 62], ultra: [36, 85] };
  const vA = new THREE.Vector3(), vB = new THREE.Vector3();
  class Stufen extends THREE.Object3D {
    constructor(meshes, shell, size = 1) { super(); this.isLOD = true; this.autoUpdate = true; this.meshes = meshes; this.shell = shell; this.size = size; this.level = 0; if (shell) this.add(shell); for (const m of meshes.slice().reverse()) this.add(m); this.show(0, false); }
    show(l, fur) { this.level = l; this.meshes.forEach((m, i) => { m.visible = i === l; }); if (this.shell) this.shell.visible = fur; }
    update(camera) {
      const G = GRENZEN[GfxCore.qname] || GRENZEN.high, d = vA.setFromMatrixPosition(this.matrixWorld).distanceTo(vB.setFromMatrixPosition(camera.matrixWorld)) / this.size, h = l => this.level <= l ? 1.06 : 1;
      const l = d < G[0] * h(0) ? 0 : d < G[1] * h(1) ? 1 : 2;
      this.show(Math.min(l, this.meshes.length - 1), l === 0 && GfxCore.quality.det > 1 && d < G[0] * .8);
    }
  }
  // Netze eines Wesens an ein gemeinsames Skelett hängen. geos = [fein, mittel, grob]
  function stage(root, bones, geos, o = {}) {
    root.updateMatrixWorld(true);
    const skeleton = o.skeleton || new THREE.Skeleton(bones), bound = geos[0].boundingSphere, mk = (g, m) => {
      const s = new THREE.SkinnedMesh(g, m); s.bind(skeleton, new THREE.Matrix4());
      // Feste, großzügige Hülle: Gliedmaßen dürfen über die Ruhelage hinausreichen, trotzdem fällt das Wesen außerhalb des Bildes weg
      s.boundingSphere = new THREE.Sphere(bound.center.clone(), bound.radius * 1.35); s.castShadow = s.receiveShadow = true; return s;
    };
    const mat = material({ wolle: o.wolle }), meshes = geos.map(g => mk(g, mat)); let shell = null;
    if (o.pelz) { shell = mk(o.pelz, material({ schale: true, wolle: o.wolle })); shell.castShadow = false; }
    const lod = new Stufen(meshes, shell, o.size); root.add(lod); return lod;
  }
  // Herde: alle Tiere einer Art in höchstens drei Zeichenaufrufen (nah fein + Haarschalen, fern vereinfacht)
  let herdeTiefe = null;
  function herdeDepth() {
    if (herdeTiefe) return herdeTiefe;
    herdeTiefe = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    herdeTiefe.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + HERDE_A).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + HERDE_P); };
    herdeTiefe.customProgramCacheKey = () => 'alm-herde-tiefe'; return herdeTiefe;
  }
  class Herde {
    // geos = [fein, grob], shell = gebackene Schalen oder null
    constructor(geos, shell, cap, o = {}) {
      this.cap = cap; this.size = o.size || 1; const wolle = o.wolle;
      const mk = (g0, mat) => {
        const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g0.attributes)) g.setAttribute(k, a); g.setIndex(g0.index); g.boundingSphere = g0.boundingSphere.clone(); g.userData.shared = true;
        g.setAttribute('aGang', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
        const m = new THREE.InstancedMesh(g, mat, cap); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.customDepthMaterial = herdeDepth(); m.setColorAt(0, new THREE.Color(1, 1, 1)); return m;
      };
      this.meshes = geos.map(g => mk(g, material({ wolle, herde: true }))); if (shell) { this.shell = mk(shell, material({ wolle, schale: true, herde: true })); this.shell.castShadow = false; }
      this.all = this.shell ? [...this.meshes, this.shell] : this.meshes;
    }
    addTo(scene) { for (const m of this.all) scene.add(m); return this; }
    dispose() { for (const m of this.all) { if (m.parent) m.parent.remove(m); m.dispose(); m.geometry.deleteAttribute('aGang'); } }
    begin() { this.n = this.all.map(() => 0); vB.setFromMatrixPosition(GfxCore.camera.matrixWorld); this.near = (GRENZEN[GfxCore.qname] || GRENZEN.high)[0] * this.size; this.fur = GfxCore.quality.det > 1; return this; }
    set(i, matrix, color, a, b, c, d) { const m = this.all[i], n = this.n[i]++; m.setMatrixAt(n, matrix); m.setColorAt(n, color); m.geometry.attributes.aGang.setXYZW(n, a, b, c, d); }
    put(matrix, color, takt = 0, aus = 0, kopf = 0, dreh = 0) {
      const d = vA.setFromMatrixPosition(matrix).distanceTo(vB), l = d < this.near ? 0 : 1;
      this.set(l, matrix, color, takt, aus, kopf, dreh); if (this.shell && this.fur && d < this.near * .8) this.set(2, matrix, color, takt, aus, kopf, dreh);
    }
    end() { this.all.forEach((m, i) => { const n = this.n[i]; if (!n && !m.count) return; m.count = n; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.geometry.attributes.aGang.needsUpdate = true; }); }
    clear() { for (const m of this.all) m.count = 0; }
  }
  // Gewölbte Fläche aus Zeilen/Spalten: point(u, v) → Vector3, optional doppelseitig mit Dicke
  function sheet(rows, cols, point, thick = 0, duenn = 0) {   // duenn: Rückseite nimmt das Licht der Vorderseite an (Federn, Ohren, Strähnen: 1 = ganz)
    const pos = [], uv = [], idx = [], W = cols + 1, H = rows + 1;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const p = point(i / cols, j / rows); pos.push(p.x, p.y, p.z); uv.push(i / cols, j / rows); if (j && i) { const a = j * W + i; idx.push(a - W - 1, a - W, a, a - W - 1, a, a - 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    if (!thick) return g;
    const n = g.attributes.normal, N = W * H, p2 = pos.slice(), uv2 = uv.concat(uv), nn = Array.from(n.array), i2 = idx.slice();
    for (let k = 0; k < N; k++) { p2.push(pos[k * 3] - n.getX(k) * thick, pos[k * 3 + 1] - n.getY(k) * thick, pos[k * 3 + 2] - n.getZ(k) * thick); { const f = duenn * 1.4 - 1; nn.push(f * n.getX(k), f * n.getY(k), f * n.getZ(k)); } }
    for (let k = 0; k < idx.length; k += 3) i2.push(idx[k] + N, idx[k + 2] + N, idx[k + 1] + N);
    const rim = [...Array(W).keys(), ...Array.from({ length: rows }, (_, j) => (j + 1) * W + cols), ...Array.from({ length: cols }, (_, i) => rows * W + cols - 1 - i), ...Array.from({ length: rows }, (_, j) => (rows - 1 - j) * W)];
    // Kantenpunkte mit eigener Normale: überwiegend wie die nach oben gewandte Seite, damit die dünne Kante aus der Ferne keine dunklen Punkte zeichnet
    const first = p2.length / 3; rim.forEach(a => { const x = a % W, y = Math.floor(a / W), b = clamp(y, 1, Math.max(1, rows - 1)) * W + clamp(x, 1, Math.max(1, cols - 1)); let d = [0, 1, 2].map(j => pos[a * 3 + j] - pos[b * 3 + j]), l = Math.hypot(...d); if (l < 1e-6) { d = [n.getX(a), n.getY(a), n.getZ(a)]; l = 1; } for (const q of [a, a + N]) { p2.push(p2[q * 3], p2[q * 3 + 1], p2[q * 3 + 2]); const e = n.getY(a) < 0 ? -1 : 1; nn.push(d[0] / l * .5 + e * n.getX(a), d[1] / l * .5 + e * n.getY(a), d[2] / l * .5 + e * n.getZ(a)); uv2.push(uv[a * 2], uv[a * 2 + 1]); } });
    for (let k = 0; k + 1 < rim.length; k++) { const a = first + k * 2, b = a + 2; i2.push(a, a + 1, b, b, a + 1, b + 1); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv2, 2)); o.setIndex(i2); g.dispose(); return o;
  }
  const memo = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };
  return { ellipsoid, segment, chain, sculpt, sheet, memo, material, Koerper, coarse, pelz, Stufen, stage, Herde, STOFF };
})();
