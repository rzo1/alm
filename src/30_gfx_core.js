// ---------------------------------------------------------------------------
// RENDERING – KERN: Renderer, Grafikstufen, Himmel, Tag/Nacht, Licht,
// Post-Processing (SSAO, Höhen-/Volumennebel, Bloom, Tiefenunschärfe, Farbkorrektur, FXAA)
// ---------------------------------------------------------------------------
const QUALITY = {
  low:    { name: 'Niedrig', px: 1,    shadow: 1024, grass: 9000,  grassW: 90,  flowers: 1200, trees: 0.4, ao: 0, dof: 0, bloom: 0, fxaa: 0, rain: 1200 },
  medium: { name: 'Mittel',  px: 1,    shadow: 2048, grass: 26000, grassW: 120, flowers: 3500, trees: 0.7, ao: 0, dof: 0, bloom: 1, fxaa: 1, rain: 2500 },
  high:   { name: 'Hoch',    px: 1.5,  shadow: 2048, grass: 52000, grassW: 150, flowers: 6500, trees: 1,   ao: 1, dof: 1, bloom: 1, fxaa: 1, rain: 4000 },
  ultra:  { name: 'Ultra',   px: 2,    shadow: 4096, grass: 90000, grassW: 170, flowers: 11000, trees: 1,  ao: 1, dof: 1, bloom: 1, fxaa: 1, rain: 6000 },
};

const GLSL_NOISE = `
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+vec2(17.3,9.1); a*=.5; } return s; }
`;

const GfxCore = (() => {
  let renderer, scene, camera, quality = QUALITY.high, qname = 'high';
  let W = 1, H = 1;
  const U = {            // gemeinsam genutzte Uniforms (Wind, Zeit, Sonne …)
    uTime: { value: 0 }, uWind: { value: 0.6 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
    uAmbCol: { value: new THREE.Color(0.5, 0.6, 0.7) }, uNight: { value: 0 },
  };
  const env = { sunDir: new THREE.Vector3(), elev: 1, night: 0, flash: 0, fogCol: new THREE.Color(), zen: new THREE.Color(), hor: new THREE.Color(), exposure: 1 };
  let sun, hemi, sky, skyMat;
  // --- Post ---
  let rtScene, rtAO, rtComp, rtLDR, bloomRT = [], quadScene, quadCam, quad;
  let mAO, mResolve, mDown, mUp, mFinal, mFXAA, mCopy;

  function init(canvas) {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true;
    renderer.info.autoReset = false;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(38, 1, 1, 5200);

    hemi = new THREE.HemisphereLight(0xbfd6ff, 0x4a5a30, 1); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.35; sun.shadow.radius = 2.5;
    scene.add(sun); scene.add(sun.target);

    // Himmel
    skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { uTime: U.uTime, uSunDir: U.uSunDir, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
        uCover: { value: 0.2 }, uDark: { value: 0 }, uNight: U.uNight, uCloudLit: { value: new THREE.Color() }, uCloudShade: { value: new THREE.Color() },
        uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uFlash: { value: 0 } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }`,
      fragmentShader: `
        uniform float uTime,uCover,uDark,uNight,uFlash; uniform vec3 uSunDir,uMoonDir,uZen,uHor,uSunCol,uCloudLit,uCloudShade; varying vec3 vDir;
        ${GLSL_NOISE}
        void main(){
          vec3 d = normalize(vDir); float y = max(d.y, 0.);
          vec3 col = mix(uHor, uZen, pow(y, 0.48));
          float sd = max(dot(d, uSunDir), 0.);
          col += uSunCol * (pow(sd, 7.)*0.22 + pow(sd, 90.)*0.6) * (1.-uDark);
          col += uSunCol * smoothstep(0.9993, 0.9997, sd) * 30. * (1.-uDark);
          // Sterne & Mond
          if (uNight > 0.01) {
            vec2 sp = d.xz/(abs(d.y)+0.35)*90.; vec2 si = floor(sp); float h = hash12(si);
            float st = step(0.985, h) * smoothstep(0.35, 0.05, length(fract(sp)-.5)) * (0.5+0.5*sin(uTime*2.+h*90.));
            col += vec3(0.9,0.95,1.)*st*uNight*1.6*smoothstep(0.,0.2,d.y);
            float md = dot(d, uMoonDir);
            col += vec3(0.9,0.95,1.1) * (smoothstep(0.9990,0.9994,md)*2.2 + pow(max(md,0.),300.)*0.25) * uNight;
          }
          // Wolken
          float dy = d.y + 0.06;
          if (dy > 0.) {
            vec2 uv = d.xz/dy*0.55 + vec2(uTime*0.006, uTime*0.0025);
            float n = fbm(uv*1.6), n2 = fbm(uv*1.6 + normalize(uSunDir.xz+1e-4)*0.12);
            float thr = mix(0.78, 0.22, uCover);
            float dens = smoothstep(thr, thr+0.28, n) * smoothstep(0.0, 0.16, dy);
            float shade = clamp(0.55 + (n-n2)*3.2, 0., 1.);
            vec3 cc = mix(uCloudShade, uCloudLit, shade*(1.-uDark*0.75));
            cc += uSunCol * pow(sd, 12.) * 0.35 * (1.-dens) * (1.-uDark);
            cc += vec3(0.8,0.85,1.)*uFlash*2.5*smoothstep(0.3,0.9,n);
            col = mix(col, cc, dens*0.96);
          }
          col = mix(col, uHor, smoothstep(0.12, -0.02, d.y)*0.9);
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), skyMat);
    sky.frustumCulled = false; sky.renderOrder = -1000; scene.add(sky);

    initPost();
    return { renderer, scene, camera };
  }

  // ------------------------------ Post-Processing --------------------------
  const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
  const DEPTH_FN = `
    uniform sampler2D tDepth; uniform mat4 uProjInv;
    vec3 viewPos(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 p = uProjInv*vec4(uv*2.-1., d*2.-1., 1.); return p.xyz/p.w; }`;
  function initPost() {
    quadScene = new THREE.Scene(); quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); quad.frustumCulled = false; quadScene.add(quad);
    const sm = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });

    mAO = sm(`
      varying vec2 vUv; uniform vec2 uRes; uniform float uProjY; ${DEPTH_FN} ${GLSL_NOISE}
      void main(){
        vec3 p = viewPos(vUv);
        if (p.z < -900.) { gl_FragColor = vec4(1.); return; }
        vec3 n = normalize(cross(dFdx(p), dFdy(p)));
        float rad = 1.6, rs = rad*uProjY*0.5/(-p.z);
        float ang = hash12(gl_FragCoord.xy)*6.2831, occ = 0.;
        for (int i=0;i<10;i++){
          float fi = float(i); float r = (fi+0.5)/10.; float a = ang + fi*2.39996;
          vec2 o = vec2(cos(a), sin(a))*r*rs; o.x *= uRes.y/uRes.x;
          vec3 q = viewPos(vUv+o); vec3 v = q-p; float dv = dot(v,v);
          occ += max(0., dot(n, v)/sqrt(dv+1e-4) - 0.12) / (1. + dv/(rad*rad)*1.5);
        }
        float ao = clamp(1. - occ/10.*2.1, 0., 1.);
        gl_FragColor = vec4(ao, ao, ao, 1.);
      }`, { tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uProjY: { value: 1 } });

    // Auflösen: AO + Höhen-/Talnebel mit Lichtstreuung
    mResolve = sm(`
      varying vec2 vUv; uniform sampler2D tColor, tAO; uniform vec2 uAOTexel; uniform float uAO, uTime, uFogDens, uMist, uRain;
      uniform mat4 uCamWorld; uniform vec3 uCamPos, uFogCol, uSunDir, uSunCol; ${DEPTH_FN} ${GLSL_NOISE}
      void main(){
        vec3 col = texture2D(tColor, vUv).rgb;
        float d = texture2D(tDepth, vUv).x;
        if (d < 0.99999) {
          if (uAO > 0.) {
            float ao = 0.;
            ao += texture2D(tAO, vUv + uAOTexel*vec2( 1., 1.)).r; ao += texture2D(tAO, vUv + uAOTexel*vec2(-1., 1.)).r;
            ao += texture2D(tAO, vUv + uAOTexel*vec2( 1.,-1.)).r; ao += texture2D(tAO, vUv + uAOTexel*vec2(-1.,-1.)).r;
            col *= mix(1., ao*0.25, uAO);
          }
          vec3 vp = viewPos(vUv); vec3 wp = (uCamWorld*vec4(vp,1.)).xyz;
          vec3 ray = wp - uCamPos; float dist = length(ray); vec3 rd = ray/dist;
          // Dunst mit der Entfernung
          float haze = 1. - exp(-dist*uFogDens);
          // Talnebel: exponentiell mit der Höhe abnehmende Dichte, analytisch entlang des Sehstrahls integriert
          float b = 0.055, y0 = -62.;
          float k = rd.y*b; k = abs(k) < 1e-4 ? 1e-4 : k;
          float mist = uMist * exp(-(uCamPos.y-y0)*b) * (1. - exp(-dist*k))/k;
          float nz = fbm(wp.xz*0.006 + vec2(uTime*0.012, uTime*0.004));
          mist *= 0.55 + 0.9*nz;
          float f = 1. - (1.-haze)*exp(-mist);
          float sc = pow(max(dot(rd, uSunDir), 0.), 6.);
          vec3 fc = uFogCol + uSunCol*sc*0.22;
          col = mix(col, fc, clamp(f, 0., 1.));
        }
        gl_FragColor = vec4(col, 1.);
      }`, { tColor: { value: null }, tAO: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        uCamPos: { value: new THREE.Vector3() }, uFogCol: { value: new THREE.Color() }, uSunDir: U.uSunDir, uSunCol: { value: new THREE.Color() },
        uAOTexel: { value: new THREE.Vector2() }, uAO: { value: 1 }, uTime: U.uTime, uFogDens: { value: 0.0006 }, uMist: { value: 0.02 }, uRain: { value: 0 } });

    mDown = sm(`
      varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uTexel; uniform float uThresh;
      void main(){
        vec3 c = texture2D(tColor, vUv).rgb*4.;
        c += texture2D(tColor, vUv+uTexel*vec2(-1.,-1.)).rgb; c += texture2D(tColor, vUv+uTexel*vec2(1.,-1.)).rgb;
        c += texture2D(tColor, vUv+uTexel*vec2(-1.,1.)).rgb;  c += texture2D(tColor, vUv+uTexel*vec2(1.,1.)).rgb;
        c /= 8.;
        if (uThresh > 0.) { float l = max(c.r, max(c.g, c.b)); c *= max(0., l-uThresh)/max(l, 1e-4); c = min(c, vec3(12.)); }
        gl_FragColor = vec4(c, 1.);
      }`, { tColor: { value: null }, uTexel: { value: new THREE.Vector2() }, uThresh: { value: 0 } });
    mUp = sm(`
      varying vec2 vUv; uniform sampler2D tColor, tAdd; uniform vec2 uTexel;
      void main(){
        vec3 c = texture2D(tColor, vUv+uTexel*vec2(-1.,0.)).rgb + texture2D(tColor, vUv+uTexel*vec2(1.,0.)).rgb
               + texture2D(tColor, vUv+uTexel*vec2(0.,-1.)).rgb + texture2D(tColor, vUv+uTexel*vec2(0.,1.)).rgb;
        c = c*0.125*2. ;
        c += (texture2D(tColor, vUv+uTexel*vec2(-.7,-.7)).rgb + texture2D(tColor, vUv+uTexel*vec2(.7,-.7)).rgb
            + texture2D(tColor, vUv+uTexel*vec2(-.7,.7)).rgb + texture2D(tColor, vUv+uTexel*vec2(.7,.7)).rgb)*0.125*2.;
        gl_FragColor = vec4(c*0.5 + texture2D(tAdd, vUv).rgb, 1.);
      }`, { tColor: { value: null }, tAdd: { value: null }, uTexel: { value: new THREE.Vector2() } });

    mFinal = sm(`
      varying vec2 vUv; uniform sampler2D tColor, tBloom; uniform vec2 uTexel; uniform float uBloom, uDof, uFocus, uFocusRange, uExposure, uSat, uVig, uTime, uFlash, uFade;
      uniform vec3 uTint; ${DEPTH_FN} ${GLSL_NOISE}
      float coc(vec2 uv){ float z = -viewPos(uv).z; return clamp((abs(z-uFocus)-uFocusRange)/(uFocusRange*2.2), 0., 1.); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0., 1.); }
      void main(){
        vec3 col = texture2D(tColor, vUv).rgb;
        if (uDof > 0.) {
          float c0 = coc(vUv);
          if (c0 > 0.01) {
            vec3 acc = col; float wsum = 1.; float a0 = hash12(gl_FragCoord.xy)*6.2831;
            for (int i=0;i<14;i++){
              float fi = float(i)+0.5; float r = sqrt(fi/14.); float a = a0 + fi*2.39996;
              vec2 uv = vUv + vec2(cos(a), sin(a))*r*c0*uDof*uTexel*9.;
              float w = 0.25 + coc(uv);
              acc += texture2D(tColor, uv).rgb*w; wsum += w;
            }
            col = acc/wsum;
          }
        }
        col += texture2D(tBloom, vUv).rgb*uBloom;
        col += vec3(0.75,0.82,1.)*uFlash;
        col *= uExposure;
        col = aces(col);
        // Farbkorrektur: Sättigung, warme Lichter / kühle Schatten, sanfter Kontrast
        float l = dot(col, vec3(0.2126,0.7152,0.0722));
        col = mix(vec3(l), col, uSat);
        col *= mix(vec3(0.96,0.99,1.06), uTint, smoothstep(0.1, 0.8, l));
        col = mix(col, col*col*(3.-2.*col), 0.22);
        vec2 q = vUv-0.5; col *= 1. - dot(q,q)*uVig;
        col = pow(col, vec3(1./2.2));
        col += (hash12(gl_FragCoord.xy + fract(uTime)*91.7)-0.5)/255.*1.5;
        gl_FragColor = vec4(col*uFade, 1.);
      }`, { tColor: { value: null }, tBloom: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() },
        uBloom: { value: 0.5 }, uDof: { value: 1 }, uFocus: { value: 50 }, uFocusRange: { value: 20 }, uExposure: { value: 1 }, uSat: { value: 1.12 }, uVig: { value: 0.55 },
        uTime: U.uTime, uTint: { value: new THREE.Color(1.04, 1.0, 0.94) }, uFlash: { value: 0 }, uFade: { value: 1 } });

    mFXAA = sm(`
      varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uTexel;
      float luma(vec3 c){ return dot(c, vec3(0.299,0.587,0.114)); }
      void main(){
        vec3 rgbM = texture2D(tColor, vUv).rgb;
        float lNW = luma(texture2D(tColor, vUv+uTexel*vec2(-1.,-1.)).rgb), lNE = luma(texture2D(tColor, vUv+uTexel*vec2(1.,-1.)).rgb);
        float lSW = luma(texture2D(tColor, vUv+uTexel*vec2(-1.,1.)).rgb),  lSE = luma(texture2D(tColor, vUv+uTexel*vec2(1.,1.)).rgb);
        float lM = luma(rgbM), lMin = min(lM, min(min(lNW,lNE), min(lSW,lSE))), lMax = max(lM, max(max(lNW,lNE), max(lSW,lSE)));
        vec2 dir = vec2(-((lNW+lNE)-(lSW+lSE)), ((lNW+lSW)-(lNE+lSE)));
        float red = max((lNW+lNE+lSW+lSE)*0.03125, 0.0078125);
        dir = clamp(dir/(min(abs(dir.x),abs(dir.y))+red), -8., 8.)*uTexel;
        vec3 a = 0.5*(texture2D(tColor, vUv+dir*(1./3.-.5)).rgb + texture2D(tColor, vUv+dir*(2./3.-.5)).rgb);
        vec3 b = a*0.5 + 0.25*(texture2D(tColor, vUv+dir*-.5).rgb + texture2D(tColor, vUv+dir*.5).rgb);
        float lB = luma(b);
        gl_FragColor = vec4((lB < lMin || lB > lMax) ? a : b, 1.);
      }`, { tColor: { value: null }, uTexel: { value: new THREE.Vector2() } });
    mCopy = sm(`varying vec2 vUv; uniform sampler2D tColor; void main(){ gl_FragColor = texture2D(tColor, vUv); }`, { tColor: { value: null } });
  }
  function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); }

  function resize(w, h) {
    W = w; H = h;
    const px = Math.min(window.devicePixelRatio || 1, quality.px);
    renderer.setPixelRatio(px); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const pw = Math.max(2, Math.floor(w * px)), ph = Math.max(2, Math.floor(h * px));
    [rtScene, rtAO, rtComp, rtLDR, ...bloomRT].forEach(r => r && r.dispose());
    const hf = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    rtScene = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    rtScene.depthTexture = new THREE.DepthTexture(pw, ph, THREE.UnsignedIntType);
    rtScene.depthTexture.minFilter = rtScene.depthTexture.magFilter = THREE.NearestFilter;
    rtAO = new THREE.WebGLRenderTarget(pw >> 1, ph >> 1, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    rtComp = new THREE.WebGLRenderTarget(pw, ph, hf);
    rtLDR = new THREE.WebGLRenderTarget(pw, ph, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    bloomRT = [];
    for (let i = 0; i < 5; i++) {
      const bw = Math.max(2, pw >> (i + 1)), bh = Math.max(2, ph >> (i + 1));
      bloomRT.push(new THREE.WebGLRenderTarget(bw, bh, hf), new THREE.WebGLRenderTarget(bw, bh, hf));
    }
  }
  function setQuality(name) {
    qname = QUALITY[name] ? name : 'high'; quality = QUALITY[qname];
    sun.shadow.mapSize.set(quality.shadow, quality.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    resize(W, H);
    Bus.emit('quality', quality);
  }

  // --------------------------- Tageszeit & Wetter --------------------------
  const cA = new THREE.Color(), cB = new THREE.Color(), cC = new THREE.Color(), moonDir = new THREE.Vector3();
  const mix3 = (out, a, b, t) => out.setRGB(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
  function updateEnvironment(clock, weather, focus, camDist, dt) {
    // Sonnenstand: Aufgang 5 Uhr (Osten), Untergang 21 Uhr (Westen), mittags im Süden
    const dayT = (clock - 5) / 16;
    let s, a;
    if (dayT >= 0 && dayT <= 1) { a = dayT * Math.PI; s = Math.sin(a); }
    else { const nt = clock < 5 ? (clock + 3) / 8 : (clock - 21) / 8; a = Math.PI + nt * Math.PI; s = -Math.sin(nt * Math.PI) * 0.7; }
    const el = s * 1.02;                                     // Höhenwinkel (rad)
    env.sunDir.set(Math.cos(a) * Math.cos(el), Math.sin(el), (0.3 + 0.55 * Math.abs(Math.sin(a))) * Math.cos(el)).normalize();
    const sy = env.sunDir.y;
    const day = smooth(-0.1, 0.22, sy), golden = smooth(-0.14, 0.02, sy) * (1 - smooth(0.1, 0.42, sy));
    const night = 1 - smooth(-0.22, 0.02, sy);
    const cover = smooth(0.35, 1, weather.cover), dark = weather.dark;
    env.night = night; env.elev = sy;
    env.flash = Math.max(0, env.flash - dt * 4.5);

    // Licht
    const sunCol = mix3(cA, [1.0, 0.40, 0.16], [1.0, 0.95, 0.86], smooth(0.02, 0.5, sy));
    let sunInt = 3.6 * smooth(-0.03, 0.14, sy) * (1 - 0.88 * cover * (0.4 + 0.6 * dark)) * (1 - dark * 0.5);
    const moonInt = 0.62 * (1 - smooth(-0.16, -0.03, sy)) * (1 - 0.7 * cover);
    const useMoon = sy < -0.03;
    moonDir.set(-env.sunDir.x * 0.6, Math.max(0.45, -env.sunDir.y), 0.5).normalize();
    const ld = useMoon ? moonDir : env.sunDir;
    if (useMoon) { sun.color.setRGB(0.55, 0.68, 1.0); sun.intensity = moonInt; } else { sun.color.copy(sunCol); sun.intensity = sunInt; }
    const sz = clamp(camDist * 0.95, 34, 170);
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(ld, 420);
    const sc = sun.shadow.camera;
    if (sc.right !== sz) { sc.left = -sz; sc.right = sz; sc.top = sz; sc.bottom = -sz; sc.near = 50; sc.far = 900; sc.updateProjectionMatrix(); }
    U.uSunDir.value.copy(ld);
    skyMat.uniforms.uMoonDir.value.copy(moonDir);

    // Himmel
    const zen = mix3(env.zen, [0.012, 0.022, 0.06], [0.15, 0.34, 0.80], day);
    const hor = mix3(env.hor, [0.03, 0.05, 0.11], [0.60, 0.76, 0.95], day);
    hor.lerp(cB.setRGB(1.0, 0.50, 0.22), golden * 0.8); zen.lerp(cB.setRGB(0.30, 0.27, 0.52), golden * 0.4);
    const lum = 0.1 + 0.55 * day;
    cC.setRGB(lum * 0.72, lum * 0.76, lum * 0.82); zen.lerp(cC, cover * (0.5 + dark * 0.45)); hor.lerp(cC, cover * (0.5 + dark * 0.45));
    zen.multiplyScalar(1 - dark * 0.55); hor.multiplyScalar(1 - dark * 0.5);
    const su = skyMat.uniforms;
    su.uZen.value.copy(zen); su.uHor.value.copy(hor); su.uSunCol.value.copy(sunCol).multiplyScalar(smooth(-0.08, 0.1, sy) * 2.2);
    su.uCover.value = weather.cover; su.uDark.value = dark; su.uFlash.value = env.flash;
    su.uCloudLit.value.copy(sunCol).multiplyScalar(0.25 + 1.3 * day).lerp(hor, 0.25); su.uCloudLit.value.addScalar(night * 0.05);
    su.uCloudShade.value.copy(zen).lerp(hor, 0.5).multiplyScalar(0.75);
    U.uNight.value = night;
    // Umgebungslicht
    hemi.color.copy(zen).lerp(hor, 0.5).multiplyScalar(1.25).addScalar(0.02 + night * 0.055);
    hemi.groundColor.setRGB(0.20, 0.24, 0.12).multiplyScalar(0.25 + day * 0.9);
    hemi.intensity = 1.25 + cover * 0.5 + env.flash * 6;
    U.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity);
    U.uAmbCol.value.copy(hemi.color).multiplyScalar(hemi.intensity);
    U.uWind.value = weather.wind;
    // Nebel
    env.fogCol.copy(hor).lerp(zen, 0.25);
    const ru = mResolve.uniforms;
    ru.uFogCol.value.copy(env.fogCol); ru.uSunCol.value.copy(sunCol).multiplyScalar(sunInt);
    ru.uFogDens.value = 0.00055 + weather.rain * 0.0013 + dark * 0.0005 + golden * 0.0005;
    ru.uMist.value = 0.012 + golden * 0.012 + night * 0.01 + weather.rain * 0.03;
    env.exposure = 1.0 + night * 0.75 + dark * 0.15;
    sky.position.copy(camera.position);
  }
  function lightningFlash() { env.flash = 1; }

  // ------------------------------- Rendern ---------------------------------
  function render(focusDist, dofAmount, fade) {
    const q = quality;
    camera.updateMatrixWorld();
    renderer.info.reset();
    renderer.setRenderTarget(rtScene); renderer.clear(); renderer.render(scene, camera);
    const pInv = camera.projectionMatrixInverse;
    if (q.ao) {
      mAO.uniforms.tDepth.value = rtScene.depthTexture; mAO.uniforms.uProjInv.value.copy(pInv);
      mAO.uniforms.uRes.value.set(rtAO.width, rtAO.height); mAO.uniforms.uProjY.value = camera.projectionMatrix.elements[5];
      pass(mAO, rtAO);
    }
    const ru = mResolve.uniforms;
    ru.tColor.value = rtScene.texture; ru.tDepth.value = rtScene.depthTexture; ru.tAO.value = rtAO.texture; ru.uAO.value = q.ao ? 0.85 : 0;
    ru.uAOTexel.value.set(1 / rtAO.width, 1 / rtAO.height); ru.uProjInv.value.copy(pInv); ru.uCamWorld.value.copy(camera.matrixWorld); ru.uCamPos.value.copy(camera.position);
    pass(mResolve, rtComp);
    let bloomTex = null;
    if (q.bloom) {
      const n = 5; let src = rtComp;
      for (let i = 0; i < n; i++) {
        const dst = bloomRT[i * 2];
        mDown.uniforms.tColor.value = src.texture; mDown.uniforms.uTexel.value.set(1 / src.width, 1 / src.height); mDown.uniforms.uThresh.value = i === 0 ? 1.0 : 0;
        pass(mDown, dst); src = dst;
      }
      for (let i = n - 2; i >= 0; i--) {
        const dst = bloomRT[i * 2 + 1];
        mUp.uniforms.tColor.value = src.texture; mUp.uniforms.tAdd.value = bloomRT[i * 2].texture; mUp.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        pass(mUp, dst); src = dst;
      }
      bloomTex = src.texture;
    }
    const fu = mFinal.uniforms;
    fu.tColor.value = rtComp.texture; fu.tBloom.value = bloomTex; fu.uBloom.value = q.bloom ? 0.42 : 0; fu.tDepth.value = rtScene.depthTexture; fu.uProjInv.value.copy(pInv);
    fu.uTexel.value.set(1 / rtComp.width, 1 / rtComp.height); fu.uDof.value = q.dof ? dofAmount : 0; fu.uFocus.value = focusDist; fu.uFocusRange.value = Math.max(6, focusDist * 0.42);
    fu.uExposure.value = env.exposure; fu.uFlash.value = env.flash * 0.18; fu.uFade.value = fade;
    if (q.fxaa) {
      pass(mFinal, rtLDR);
      mFXAA.uniforms.tColor.value = rtLDR.texture; mFXAA.uniforms.uTexel.value.set(1 / rtLDR.width, 1 / rtLDR.height);
      pass(mFXAA, null);
    } else pass(mFinal, null);
  }

  return { init, resize, setQuality, updateEnvironment, lightningFlash, render, U, env,
    get renderer() { return renderer; }, get scene() { return scene; }, get camera() { return camera; }, get quality() { return quality; }, get qname() { return qname; }, get sun() { return sun; } };
})();
