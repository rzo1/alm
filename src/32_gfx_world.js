// ---------------------------------------------------------------------------
// RENDERING – WELT: prozedurale Texturen, Gelände, Bach, Gras, Blumen, Wald, Felsen
// ---------------------------------------------------------------------------
const Tex = (() => {
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };
  function tex(c, srgb = true) {
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  // kachelbares Wertrauschen
  function tileNoise(size, period, seed, oct) {
    const out = new Float32Array(size * size), rnd = mulberry32(seed);
    let amp = 1, tot = 0, per = period;
    for (let o = 0; o < oct; o++) {
      const lat = new Float32Array(per * per); for (let i = 0; i < lat.length; i++) lat[i] = rnd();
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const fx = x / size * per, fy = y / size * per, ix = Math.floor(fx), iy = Math.floor(fy);
        let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const a = lat[(iy % per) * per + ix % per], b = lat[(iy % per) * per + (ix + 1) % per], c = lat[((iy + 1) % per) * per + ix % per], d = lat[((iy + 1) % per) * per + (ix + 1) % per];
        out[y * size + x] += amp * lerp(lerp(a, b, u), lerp(c, d, u), v);
      }
      tot += amp; amp *= 0.5; per *= 2;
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
  function stone() {
    const S = 256, c = mk(S), g = c.getContext('2d'), r = mulberry32(8);
    g.fillStyle = '#5d5a55'; g.fillRect(0, 0, S, S);
    for (let row = 0; row < 6; row++) {
      let x = -r() * 40; const y = row * 43, h = 43;
      while (x < S) {
        const w = 36 + r() * 50, v = 175 + r() * 70;
        g.fillStyle = `rgb(${v},${v - 3},${v - 9})`;
        g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, h - 4, 9); g.fill();
        if (x + w > S) { g.beginPath(); g.roundRect(x + 2 - S, y + 2, w - 4, h - 4, 9); g.fill(); }
        for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.1})`; g.fillRect(x + 4 + r() * (w - 12), y + 4 + r() * (h - 12), 3 + r() * 10, 2 + r() * 5); }
        x += w;
      }
    }
    return c;
  }
  function shingle() {
    const S = 256, c = mk(S), g = c.getContext('2d'), r = mulberry32(3);
    g.fillStyle = '#6a625a'; g.fillRect(0, 0, S, S);
    for (let row = 0; row < 8; row++) {
      const y = row * 32, off = (row % 2) * 16;
      for (let i = -1; i < 8; i++) {
        const x = i * 32 + off + (r() - 0.5) * 3, v = 170 + r() * 80;
        g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.fillRect(x + 1, y, 30, 32);
        if (x + 32 > S) g.fillRect(x + 1 - S, y, 30, 32);
        g.fillStyle = 'rgba(0,0,0,0.12)'; for (let k = 0; k < 3; k++) g.fillRect(x + 3 + r() * 24, y, 1, 32);
      }
      const gr = g.createLinearGradient(0, y, 0, y + 32); gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(0.18, 'rgba(0,0,0,0)'); gr.addColorStop(0.85, 'rgba(255,255,255,0.08)'); gr.addColorStop(1, 'rgba(255,255,255,0.2)');
      g.fillStyle = gr; g.fillRect(0, y, S, 32);
    }
    return c;
  }
  function plaster() {
    const S = 128, c = mk(S), g = c.getContext('2d'), r = mulberry32(13);
    g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '90,80,60' : '255,255,255'},${r() * 0.08})`; g.fillRect(r() * S, r() * S, 1 + r() * 5, 1 + r() * 4); }
    return c;
  }
  return { mk, tex, noiseTex, wood, stone, shingle, plaster };
})();

const GfxWorld = (() => {
  const U = GfxCore.U;
  let scene, noiseT, heightT, maskC, maskG, maskT, maskBase, maskDirty = false, maskTimer = 0;
  let terrainMat, grass, flowers, water, treeMeshes = [], treeIndex = [], rockMesh;
  const WU = { uNoiseTex: { value: null }, uHeightTex: { value: null }, uMaskTex: { value: null }, uCenter: { value: new THREE.Vector2() }, uGW: { value: 150 }, uGFar: { value: 0 }, uSnow: { value: 205 }, uWet: { value: 0 } };

  // ------------------------------ Bodenmaske -------------------------------
  // R = Erde/Trampelpfad, G = Wasser/Bachbett, B = kein Gras (Fels, Waldboden)
  const MS = 512, m2c = v => (v / 256 + 0.5) * MS;
  function buildMask() {
    maskC = Tex.mk(MS); maskG = maskC.getContext('2d', { willReadFrequently: true });
    const im = maskG.createImageData(MS, MS), d = im.data;
    for (let j = 0; j < MS; j++) for (let i = 0; i < MS; i++) {
      const x = (i + 0.5) / MS * 256 - 128, z = (j + 0.5) / MS * 256 - 128, o = (j * MS + i) * 4;
      const n = Terrain.noise.n2(x * 0.4, z * 0.4) * 0.6;
      let dirt = 0;
      if (z > 6 && z < 250) dirt = (1 - smooth(0.9, 2.3, Math.abs(x - Terrain.pathX(z)) + n)) * smooth(6, 12, z);
      dirt = Math.max(dirt, (1 - smooth(4, 8.5, dist2(x, z, 2, 9) + n * 3)) * 0.85);
      const sd = Math.abs(x - Terrain.streamX(z));
      const wet = 1 - smooth(2.2, 4.2, sd + n);
      const rock = smooth(0.42, 0.62, Terrain.slope(x, z) + n * 0.1);
      d[o] = dirt * 255; d[o + 1] = wet * 255; d[o + 2] = rock * 255; d[o + 3] = 255;
    }
    maskG.putImageData(im, 0, 0);
    maskG.globalCompositeOperation = 'lighter';
    for (let i = 0; i < World.playTreeCount + 600 && i < World.trees.length; i++) {
      const t = World.trees[i]; if (Math.abs(t.x) > 127 || Math.abs(t.z) > 127) continue;
      const cx = m2c(t.x), cy = m2c(t.z), r = 3.4 * t.s * MS / 256, g = maskG.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(0,0,255,0.75)'); g.addColorStop(1, 'rgba(0,0,255,0)');
      maskG.fillStyle = g; maskG.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    maskBase = maskG.getImageData(0, 0, MS, MS);
    maskT = new THREE.CanvasTexture(maskC); maskT.flipY = false; maskT.colorSpace = THREE.NoColorSpace;
    maskT.minFilter = THREE.LinearFilter; maskT.generateMipmaps = false;
    WU.uMaskTex.value = maskT;
  }
  function dirtBlob(x, z, r, a) {
    const cx = m2c(x), cy = m2c(z), rr = r * MS / 256, g = maskG.createRadialGradient(cx, cy, rr * 0.3, cx, cy, rr);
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
  function buildTerrain() {
    terrainMat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
    terrainMat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, WU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix*vec4(transformed,1.)).xyz; vWN = normalize(mat3(modelMatrix)*objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWP; varying vec3 vWN; uniform sampler2D uNoiseTex, uMaskTex; uniform float uSnow, uWet; float tRough;
        vec3 terrainAlbedo(vec3 wp, vec3 n){
          float n1 = texture2D(uNoiseTex, wp.xz*0.0037).r, n2 = texture2D(uNoiseTex, wp.xz*0.021).g, n3 = texture2D(uNoiseTex, wp.xz*0.13).b;
          float n4 = texture2D(uNoiseTex, wp.xz*0.0009+0.3).g;
          vec3 g = mix(vec3(0.075,0.16,0.04), vec3(0.17,0.24,0.06), n1);
          g = mix(g, vec3(0.30,0.31,0.09), smoothstep(0.5,0.85,n2)*0.45);
          g *= 0.72 + 0.55*n3;
          // Talboden: helle Mähwiesen und Felder
          float valley = smoothstep(-40., -85., wp.y);
          g = mix(g, mix(vec3(0.20,0.33,0.07), vec3(0.42,0.40,0.14), step(0.55, fract(n4*7.))) * (0.8+0.3*n3), valley*0.8);
          // Bergwald färbt die fernen Hänge dunkel
          float forest = smoothstep(0.42,0.6,n4+n2*0.2) * smoothstep(170.,120.,wp.y) * smoothstep(-70.,-40.,wp.y) * smoothstep(120.,135.,max(abs(wp.x),abs(wp.z)));
          g = mix(g, vec3(0.035,0.085,0.035)*(0.7+0.6*n3), forest*0.85);
          float slope = 1.-n.y;
          vec3 rock = mix(vec3(0.115,0.11,0.105), vec3(0.29,0.275,0.25), n2) * (0.65+0.7*n3);
          rock *= 0.75 + 0.5*texture2D(uNoiseTex, vec2(wp.y*0.013 + n1*0.6, n4)).g;
          rock = mix(rock, rock*vec3(1.1,1.0,0.88), n1);
          float rockM = smoothstep(0.22, 0.42, slope + (n2-0.5)*0.22);
          rockM = max(rockM, smoothstep(140., 205., wp.y + n1*50.));
          vec3 col = mix(g, rock, rockM);
          tRough = mix(0.96, 0.85, rockM);
          vec2 muv = wp.xz/256.+0.5;
          if (muv.x > 0. && muv.x < 1. && muv.y > 0. && muv.y < 1.) {
            vec4 m = texture2D(uMaskTex, muv);
            col = mix(col, vec3(0.045,0.07,0.03)*(0.7+0.8*n3), clamp(m.b,0.,1.)*(1.-rockM)*0.75);
            col = mix(col, vec3(0.22,0.15,0.085)*(0.7+0.7*n3), clamp(m.r*1.15,0.,1.));
            col = mix(col, vec3(0.16,0.17,0.16)*(0.5+0.9*n3), m.g);
            tRough = mix(tRough, 0.35, m.g);
          }
          float snow = smoothstep(uSnow-12., uSnow+26., wp.y + (n1-0.5)*90. + (n2-0.5)*26.) * smoothstep(0.82, 0.5, slope);
          vec3 sc = mix(vec3(0.86,0.92,1.0), vec3(0.62,0.80,0.93), smoothstep(0.55,0.9,n2)*smoothstep(0.25,0.05,slope));   // Gletschereis
          col = mix(col, sc, snow);
          tRough = mix(tRough, 0.55, snow);
          col *= 1. - uWet*0.3*(1.-snow); tRough = mix(tRough, 0.45, uWet*(1.-snow));
          return col;
        }`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = terrainAlbedo(vWP, normalize(vWN));')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = tRough;');
    };
    // inneres Detailgitter
    const H = Terrain.HALF, g1 = new THREE.PlaneGeometry(H * 2, H * 2, H * 2, H * 2); g1.rotateX(-Math.PI / 2);
    const p1 = g1.attributes.position;
    for (let i = 0; i < p1.count; i++) p1.setY(i, Terrain.h(p1.getX(i), p1.getZ(i)));
    g1.computeVertexNormals();
    const inner = new THREE.Mesh(g1, terrainMat); inner.receiveShadow = true; scene.add(inner);
    // äußeres Bergpanorama
    const SEG = 176, EXT = 1408, g2 = new THREE.PlaneGeometry(EXT * 2, EXT * 2, SEG, SEG); g2.rotateX(-Math.PI / 2);
    const p2 = g2.attributes.position, inside = new Uint8Array(p2.count);
    for (let i = 0; i < p2.count; i++) {
      const x = p2.getX(i), z = p2.getZ(i), m = Math.max(Math.abs(x), Math.abs(z));
      inside[i] = m < H - 0.1 ? 1 : 0;
      p2.setY(i, Terrain.raw(x, z) - (inside[i] ? 5 : 0));
    }
    const idx = g2.index.array, keep = [];
    for (let i = 0; i < idx.length; i += 3) if (!(inside[idx[i]] && inside[idx[i + 1]] && inside[idx[i + 2]])) keep.push(idx[i], idx[i + 1], idx[i + 2]);
    g2.setIndex(keep); g2.computeVertexNormals();
    const outer = new THREE.Mesh(g2, terrainMat); outer.receiveShadow = true; scene.add(outer);

    // Höhentextur für Gras
    const G = H * 2 + 1, data = new Uint16Array(G * G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) data[j * G + i] = THREE.DataUtils.toHalfFloat(Terrain.h(i - H, j - H));
    heightT = new THREE.DataTexture(data, G, G, THREE.RedFormat, THREE.HalfFloatType);
    heightT.minFilter = heightT.magFilter = THREE.LinearFilter; heightT.needsUpdate = true;
    WU.uHeightTex.value = heightT;
  }

  // --------------------------------- Bach ----------------------------------
  function buildWater() {
    const pos = [], uv = [], idx = [];
    let n = 0;
    for (let z = -150; z <= 236; z += 1.5) {
      const x = Terrain.streamX(z), y = Terrain.waterY(z), w = 3.1;
      pos.push(x - w, y, z, x + w, y, z); uv.push(-1, z, 1, z);
      if (n > 0) { const a = (n - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      n++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uSunCol: U.uSunCol, uAmbCol: U.uAmbCol },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform float uTime; uniform vec3 uSunCol, uAmbCol; ${GLSL_NOISE}
        void main(){
          float flow = vUv.y*0.4 - uTime*1.1;
          float n = fbm(vec2(vUv.x*2.2, flow*1.6)), n2 = fbm(vec2(vUv.x*5.+3., flow*4.5));
          vec3 light = uAmbCol*0.5 + uSunCol*0.16;
          vec3 col = mix(vec3(0.03,0.16,0.19), vec3(0.20,0.42,0.42), n) * light;
          float foam = smoothstep(0.58, 0.8, n2) + smoothstep(0.55, 1., abs(vUv.x))*0.55*n2;
          col = mix(col, vec3(0.95)*light*1.1, clamp(foam, 0., 1.)*0.75);
          col += uSunCol*pow(n2, 7.)*0.5;
          gl_FragColor = vec4(col, 0.86*smoothstep(1., 0.72, abs(vUv.x)));
        }`,
    });
    water = new THREE.Mesh(g, m); water.renderOrder = 2; scene.add(water);
  }

  // ----------------------------- Gras & Blumen -----------------------------
  const GRASS_HEAD = `
    attribute vec4 aOff; attribute vec3 aCol;
    uniform sampler2D uHeightTex, uMaskTex, uNoiseTex; uniform vec2 uCenter; uniform float uGW, uTime, uWind, uGFar;
    vec2 gW; float gSc;`;
  function grassSetup(kind) {
    return `
    #include <color_vertex>
    gW = aOff.xy + uGW*floor((uCenter-aOff.xy)/uGW + 0.5);
    {
      vec2 huv = gW/256.+0.5; vec4 msk = texture2D(uMaskTex, huv);
      float edge = 1.-smoothstep(0.36, 0.5, max(abs(gW.x-uCenter.x), abs(gW.y-uCenter.y))/uGW);
      float inb = step(abs(gW.x),126.)*step(abs(gW.y),126.);
      float nz = texture2D(uNoiseTex, gW*0.021).g, nl = texture2D(uNoiseTex, gW*0.0037).r;
      float keep = clamp(1.-max(msk.r*${kind === 'grass' ? '1.25' : '2.5'}, max(msk.g*2.5, msk.b*1.25)), 0., 1.);
      ${kind === 'grass'
        ? 'gSc = aOff.w*edge*inb*keep*(0.7+0.7*nz)*(1.+uGFar); vColor.rgb *= mix(vec3(0.62,0.82,0.50), vec3(1.15,1.08,0.66), nl) * (0.8+0.45*aCol.x);'
        : 'float fpatch = smoothstep(0.50, 0.62, texture2D(uNoiseTex, gW*0.0045 + aCol.b*0.61).r*0.75 + nz*0.3); gSc = aOff.w*edge*inb*keep*fpatch*(1.+uGFar*0.8); vColor.rgb *= uv.x < 0.5 ? vec3(0.3,0.5,0.18) : (uv.x < 1.5 ? aCol : vec3(1.0,0.8,0.15));'}
    }`;
  }
  const GRASS_BEGIN = `
    float cr = cos(aOff.z), sr = sin(aOff.z);
    vec3 transformed = vec3(position.x*cr+position.z*sr, position.y, -position.x*sr+position.z*cr)*gSc;
    transformed += vec3(gW.x, texture2D(uHeightTex, gW/256.+0.5).r, gW.y);
    { float hf = min(uv.y*uv.y, 1.);
      float w1 = sin(gW.x*0.35+uTime*1.7+gW.y*0.2), w2 = sin(gW.x*0.11-uTime*0.9+gW.y*0.17+w1*0.5);
      float gust = sin(dot(gW, vec2(0.05,0.03))-uTime*0.6)*0.5+0.5;
      transformed.xz += vec2(1.,0.4)*(w1*0.05+w2*0.10+gust*0.17)*uWind*hf*gSc; }`;
  function grassMaterial(kind) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.customProgramCacheKey = () => 'alm-' + kind;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, WU, { uTime: U.uTime, uWind: U.uWind });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + GRASS_HEAD)
        .replace('#include <color_vertex>', grassSetup(kind))
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.,1.,0.);')
        .replace('#include <begin_vertex>', GRASS_BEGIN);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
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
  function tuftGeometry() {
    const pos = [], col = [], uv = [], r = mulberry32(77);
    const base = new THREE.Color(0x34501f), tip = new THREE.Color(0x7c9a44);
    for (let b = 0; b < 6; b++) {
      const a = b / 6 * TAU + r() * 0.8, rad = 0.08 + r() * 0.3, h = 0.5 + r() * 0.45, w = 0.075 + r() * 0.04, lean = 0.12 + r() * 0.3;
      const cx = Math.cos(a) * rad, cz = Math.sin(a) * rad, dx = Math.cos(a), dz = Math.sin(a), px = -dz * w, pz = dx * w;
      const P = (ox, oz, y, t) => { pos.push(cx + ox + dx * lean * t * t, y, cz + oz + dz * lean * t * t); const c = base.clone().lerp(tip, t); col.push(c.r, c.g, c.b); uv.push(0, t); };
      P(-px, -pz, 0, 0); P(px, pz, 0, 0); P(-px * 0.6, -pz * 0.6, h * 0.55, 0.55);
      P(px, pz, 0, 0); P(px * 0.6, pz * 0.6, h * 0.55, 0.55); P(-px * 0.6, -pz * 0.6, h * 0.55, 0.55);
      P(-px * 0.6, -pz * 0.6, h * 0.55, 0.55); P(px * 0.6, pz * 0.6, h * 0.55, 0.55); P(0, 0, h, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0).map((v, i) => i % 3 === 1 ? 1 : 0), 3));
    return g;
  }
  function flowerGeometry() {
    // Stängel + flache Blütenrosette (uv.x: 0 = Stängel, 1 = Blütenblatt, 2 = Blütenmitte)
    const pos = [], col = [], uv = [];
    const V = (x, y, z, kind, t) => { pos.push(x, y, z); col.push(1, 1, 1); uv.push(kind, t); };
    const h = 0.62, s = 0.02, r = 0.24;
    for (const [ax, az] of [[s, 0], [0, s]]) { V(-ax, 0, -az, 0, 0); V(ax, 0, az, 0, 0); V(ax, h, az, 0, 0.8); V(-ax, 0, -az, 0, 0); V(ax, h, az, 0, 0.8); V(-ax, h, -az, 0, 0.8); }
    for (let i = 0; i < 6; i++) {
      const a0 = i / 6 * TAU, a1 = (i + 0.72) / 6 * TAU, am = (i + 0.36) / 6 * TAU;
      V(0, h, 0, 1, 1); V(Math.cos(a0) * r * 0.55, h + 0.05, Math.sin(a0) * r * 0.55, 1, 1); V(Math.cos(am) * r, h + 0.07, Math.sin(am) * r, 1, 1);
      V(0, h, 0, 1, 1); V(Math.cos(am) * r, h + 0.07, Math.sin(am) * r, 1, 1); V(Math.cos(a1) * r * 0.55, h + 0.05, Math.sin(a1) * r * 0.55, 1, 1);
      const b0 = i / 6 * TAU, b1 = (i + 1) / 6 * TAU, c = 0.045;
      V(0, h + 0.075, 0, 2, 1); V(Math.cos(b0) * c, h + 0.06, Math.sin(b0) * c, 2, 1); V(Math.cos(b1) * c, h + 0.06, Math.sin(b1) * c, 2, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0).map((v, i) => i % 3 === 1 ? 1 : 0), 3));
    return g;
  }
  let grassMat, flowerMat, tuftG, flowerG;
  function buildGrass(q) {
    if (grass) { scene.remove(grass); grass.geometry.dispose(); scene.remove(flowers); flowers.geometry.dispose(); }
    grassMat = grassMat || grassMaterial('grass'); flowerMat = flowerMat || grassMaterial('flower');
    tuftG = tuftG || tuftGeometry(); flowerG = flowerG || flowerGeometry();
    WU.uGW.value = q.grassW;
    grass = new THREE.Mesh(instanced(tuftG, q.grass, q.grassW, 5, (c, o, r) => { c[o] = r(); c[o + 1] = r(); c[o + 2] = r(); }), grassMat);
    const FC = [[1.0, 0.82, 0.08], [0.98, 0.96, 0.9], [0.25, 0.3, 0.95], [0.95, 0.35, 0.55], [1.0, 0.55, 0.1], [0.6, 0.3, 0.85]].map(c => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace));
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
  function treeGeometry(type) {
    const arr = { pos: [], nor: [], col: [] }, r = mulberry32(type ? 31 : 17), m = new THREE.Matrix4(), tmp = new THREE.Color();
    const bark = new THREE.Color(type ? 0x5a4130 : 0x3d2b1f);
    const trunkH = type ? 8.4 : 3.2;
    pushGeo(arr, new THREE.CylinderGeometry(type ? 0.07 : 0.14, type ? 0.24 : 0.3, trunkH, 6), m.makeTranslation(0, trunkH / 2, 0), () => bark);
    const layers = type ? 6 : 7, y0 = type ? 2.3 : 1.2, top = type ? 9.2 : 9.0;
    const cLow = new THREE.Color(type ? 0x3a5220 : 0x0e2416), cHigh = new THREE.Color(type ? 0x7d9440 : 0x2b5228);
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
  function buildForest() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
          { float ph = instanceMatrix[3].x*0.21 + instanceMatrix[3].z*0.17; float sw = transformed.y*transformed.y*0.0022*uWind;
            transformed.x += (sin(uTime*1.1+ph) + 0.4*sin(uTime*2.7+ph*1.7))*sw; transformed.z += cos(uTime*0.9+ph)*sw*0.6; }
          #endif`);
    };
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let type = 0; type < 2; type++) {
      const list = []; World.trees.forEach((t, i) => { if (t.type === type) list.push(i); });
      const mesh = new THREE.InstancedMesh(treeGeometry(type), mat, list.length);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      list.forEach((ti, k) => {
        const t = World.trees[ti]; treeIndex[ti] = { mesh, k };
        m4.compose(p.set(t.x, Terrain.h(t.x, t.z) - 0.15, t.z), q.setFromEuler(e.set(0, t.rot, 0)), s.set(t.s, t.s * (0.9 + (ti % 7) * 0.04), t.s));
        mesh.setMatrixAt(k, m4);
      });
      mesh.userData.play = list.filter(i => i < World.playTreeCount).length; mesh.userData.total = list.length;
      treeMeshes.push(mesh); scene.add(mesh);
    }
    // Felsen
    const rg = new THREE.IcosahedronGeometry(1, 1), rp = rg.attributes.position, rr = mulberry32(4), cols = [];
    const seen = {};
    for (let i = 0; i < rp.count; i++) {
      const key = rp.getX(i).toFixed(2) + rp.getY(i).toFixed(2) + rp.getZ(i).toFixed(2);
      const f = seen[key] || (seen[key] = 0.72 + rr() * 0.5);
      rp.setXYZ(i, rp.getX(i) * f, rp.getY(i) * f * 0.75, rp.getZ(i) * f);
      const c = 0.26 + rr() * 0.1; cols.push(c * 1.02, c, c * 0.96);
    }
    rg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); rg.computeVertexNormals();
    rockMesh = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), World.rocks.length);
    World.rocks.forEach((r, i) => { m4.compose(p.set(r.x, Terrain.h(r.x, r.z) - r.s * 0.15, r.z), q.setFromEuler(e.set(r.tilt, r.rot, r.tilt * 0.5)), s.set(r.s, r.s * 0.8, r.s * 1.2)); rockMesh.setMatrixAt(i, m4); });
    rockMesh.castShadow = true; rockMesh.receiveShadow = true; rockMesh.frustumCulled = false; scene.add(rockMesh);
  }
  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
  function setTree(i, scale) {
    const ti = treeIndex[i], t = World.trees[i]; if (!ti) return;
    _m.compose(_p.set(t.x, Terrain.h(t.x, t.z) - 0.15, t.z), _q.setFromEuler(_e.set(0, t.rot, 0)), _s.set(t.s * scale, t.s * scale, t.s * scale));
    ti.mesh.setMatrixAt(ti.k, _m); ti.mesh.instanceMatrix.needsUpdate = true;
  }
  function treeClone(i) {              // für die Fall-Animation
    const ti = treeIndex[i], t = World.trees[i];
    const m = new THREE.Mesh(ti.mesh.geometry, ti.mesh.material); m.castShadow = true;
    m.position.set(t.x, Terrain.h(t.x, t.z) - 0.15, t.z); m.rotation.y = t.rot; m.scale.setScalar(t.s); return m;
  }
  function syncTrees(S) {
    for (let i = 0; i < World.playTreeCount; i++) setTree(i, S.trees[i] === undefined ? 1 : S.trees[i] === -1 ? 0 : 0.0001);
  }
  function applyQuality(q) {
    for (const m of treeMeshes) m.count = Math.floor(m.userData.play + (m.userData.total - m.userData.play) * q.trees);
    buildGrass(q);
  }

  function init(sc) {
    scene = sc;
    noiseT = Tex.noiseTex(); WU.uNoiseTex.value = noiseT;
    buildMask(); buildTerrain(); buildWater(); buildForest();
    Bus.on('quality', applyQuality);
  }
  function update(dt, focus, wet, camDist) {
    WU.uCenter.value.set(focus.x, focus.z); WU.uGFar.value = clamp((camDist - 40) / 110, 0, 1) * 0.9;
    WU.uWet.value = lerp(WU.uWet.value, wet, Math.min(1, dt * 0.2));
    maskTimer -= dt;
    if (maskDirty && maskTimer <= 0) { maskT.needsUpdate = true; maskDirty = false; maskTimer = 0.4; }
  }
  return { init, update, stampBuilding, rebuildMask, trample, setTree, treeClone, syncTrees, pushGeo, toGeo, WU };
})();
