// ---------------------------------------------------------------------------
// RENDERING – KERN: Renderer, Grafikstufen, Himmel, Tag/Nacht, Licht,
// Umgebungskarte aus dem eigenen Himmel, Post-Processing (Umgebungsverdeckung, Kontaktschatten, Lichtstrahlen, Fenster- und Feuerschein,
// Wolkenschatten, Höhen-/Volumennebel, Bloom, Tiefenunschärfe, Farbkorrektur, FXAA, Schärfung)
// ---------------------------------------------------------------------------
// det = Detailgrad der Shader: 0 = schlank (wie die frühere Fassung, Bäume ohne Alpha-Test), 1 = Detailnormalen am Boden, Wolkenschatten,
// 2 = zusätzlich volle Himmelsqualität. tree = Detailstufe der Nadelbäume in der Nähe (0 = fein … 2 = grob), ab treeFar Metern
// Abstand eine Stufe gröber, ab dem 2,7-Fachen zwei; blades = Halme je Grasbüschel; rock = fein unterteilte Felsen; msaa = Abtastungen je Bildpunkt. Teure Effekte hängen an ao/dof/bloom/fxaa/det – „Niedrig“ bleibt billig.
const QUALITY = {
  low:    { name: 'Niedrig', px: 1,    shadow: 1024, grass: 9000,  grassW: 90,  flowers: 1200, trees: 0.4, ao: 0, dof: 0, bloom: 0, fxaa: 0, rain: 1200, det: 0, tree: 2, treeFar: 0,   blades: 6, rock: 0, msaa: 0 },
  medium: { name: 'Mittel',  px: 1,    shadow: 2048, grass: 26000, grassW: 120, flowers: 3500, trees: 0.7, ao: 0, dof: 0, bloom: 1, fxaa: 1, rain: 2500, det: 1, tree: 1, treeFar: 20,  blades: 6, rock: 0, msaa: 0 },
  high:   { name: 'Hoch',    px: 1.5,  shadow: 2048, grass: 52000, grassW: 150, flowers: 6500, trees: 1,   ao: 1, dof: 1, bloom: 1, fxaa: 1, rain: 4000, det: 2, tree: 1, treeFar: 40,  blades: 7, rock: 0, msaa: 0 },
  ultra:  { name: 'Ultra',   px: 2,    shadow: 4096, grass: 90000, grassW: 170, flowers: 11000, trees: 1,  ao: 1, dof: 1, bloom: 1, fxaa: 1, rain: 6000, det: 2, tree: 0, treeFar: 110, blades: 8, rock: 1, msaa: 2 },
};

const GLSL_NOISE = `
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+vec2(17.3,9.1); a*=.5; } return s; }
`;
// Wolkendecke: dieselbe Funktion für den Himmel und für die Wolkenschatten am Boden (uv = Welt-xz in Wolkenhöhe)
const CLOUD_H = 700, CLOUD_S = 0.55 / CLOUD_H;
const GLSL_CLOUD = `
#ifndef SKY_HI
#define SKY_HI 0
#endif
#ifndef CL_OCT
#define CL_OCT 5
#endif
float fbmc(vec2 p){ float a=.5,s=0.; for(int i=0;i<CL_OCT;i++){ s+=a*vnoise(p); p=p*2.03+vec2(17.3,9.1); a*=.5; } return s; }
#ifdef CL_FAST
float cloudN(vec2 uv){ return fbmc(uv*1.6); }
#else
float cloudN(vec2 uv){ vec2 w = vec2(vnoise(uv*0.7+3.1), vnoise(uv*0.7+7.7))-0.5; return fbmc(uv*1.6 + w*0.55); }
#endif
`;

// Weiche Sonnenschatten mit wachsendem Halbschatten (ab „Hoch“): Am Fuß einer Hütte ist die Kante scharf, am Schatten eines Wipfels weich.
// Der Zweig hängt an shadowRadius – 0 (Niedrig/Mittel) nimmt den bisherigen 3×3-Filter von three.js. shadowRadius = Halbschatten in uv je
// Tiefeneinheit der Schattenkarte (setzt updateEnvironment aus Ausschnitt und Bewölkung). Nur Materialien mit ALM_WEICHSCHATTEN
// (das Gelände, auf dem man Halbschatten sieht) rechnen ihn; Häuser, Figuren, Halme und Nadeln bleiben beim 3×3-Filter – das spart viel.
{
  const C = THREE.ShaderChunk, key = 'shadowmap_pars_fragment', soft = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', vsm = '#elif defined( SHADOWMAP_TYPE_VSM )';
  const src = C[key], iS = src.indexOf(soft, src.indexOf('float getShadow(')), iV = src.indexOf(vsm, iS);
  if (iS > 0 && iV > 0) C[key] = (src.slice(0, iS) + soft + `
      #ifdef ALM_WEICHSCHATTEN
      float almK = shadowRadius*clamp( 2.2 - 0.02/gl_FragCoord.w, 0.0, 1.0 );   // ab 60 m schmaler, ab 110 m Kamerabstand der einfache Filter
      if ( almK > 0.0 ) shadow = almSoftShadow( shadowMap, 1.0 / shadowMapSize, almK, shadowCoord.xyz ); else
      #endif
      {`
    + src.slice(iS + soft.length, iV) + '}\n' + src.slice(iV)).replace('float getShadow(', `
    int shadowMapN( vec2 tx ) { return tx.x > 0.0004 ? 7 : 10; }   // 2048er-Karte (Hoch) 7 Proben, 4096er (Ultra) 10
    float almSoftShadow( sampler2D sm, vec2 tx, float k, vec3 c ) {
      float a = fract( 52.9829189*fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) )*6.2831853;
      vec2 r0 = vec2( cos( a ), sin( a ) ), d = r0; float smax = max( k*0.02, tx.x*3.0 ), zb = 0.0, nb = 0.0;
      int ns = shadowMapN( tx ), nz = ns/2; for ( int i = 0; i < nz; i ++ ) {          // Abstand der Verdecker schätzen
        float z = unpackRGBAToDepth( texture2D( sm, c.xy + d*smax*sqrt( ( float( i ) + 0.35 )/float( nz ) ) ) );
        if ( z < c.z ) { zb += z; nb += 1.0; }
        d = mat2( -0.7373688, 0.6754903, -0.6754903, -0.7373688 )*d;
      }
      if ( nb < 0.5 ) return 1.0;
      if ( nb > float( nz ) - 0.5 ) return 0.0;   // ringsum verdeckt: Kernschatten, der engere Filter fände auch nichts anderes
      float rad = clamp( ( c.z - zb/nb )*k, tx.x*1.3, smax ), s = 0.0; d = r0;
      for ( int i = 0; i < ns; i ++ ) {
        s += step( c.z, unpackRGBAToDepth( texture2D( sm, c.xy + d*rad*sqrt( ( float( i ) + 0.5 )/float( ns ) ) ) ) );
        d = mat2( -0.7373688, 0.6754903, -0.6754903, -0.7373688 )*d;
      }
      return s/float( ns );
    }
    float getShadow(`);
  // Die Umgebungskarte liefert nur Glanz (Metall, Glas, nasse Flächen); das Himmelslicht auf matten Flächen kommt für alle Materialien,
  // auch Gras und Laub (Lambert), gleich aus dem Halbkugellicht – sonst wären Häuser heller ausgeleuchtet als die Wiese davor.
  const env = 'envmap_physical_pars_fragment';
  C[env] = C[env].replace('vec3 getIBLIrradiance( const in vec3 normal ) {', 'vec3 getIBLIrradiance( const in vec3 normal ) {\n\t\treturn vec3( 0.0 );');
}

const GfxCore = (() => {
  let renderer, scene, camera, quality = QUALITY.high, qname = 'high';
  let W = 1, H = 1;
  const U = {            // gemeinsam genutzte Uniforms (Wind, Zeit, Sonne …)
    uTime: { value: 0 }, uAssetDetail: { value: 1 }, uWind: { value: 0.6 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
    uAmbCol: { value: new THREE.Color(0.5, 0.6, 0.7) }, uNight: { value: 0 },
    uWet: { value: 0 },                                    // Nässe 0…1 (Regen, geglättet): Flächen werden dunkler und glänzender
    uSkyRefl: { value: new THREE.Color(0.5, 0.6, 0.7) },   // Himmelsfarbe für billige Spiegelungen (Bach, Pfützen, nasse Dächer)
    uSnowAmt: { value: 0 },                                // Winter 0…1: Schnee auf Dächern, Bäumen und Felsen
  };
  // env.fog = zusätzlicher Nebel 0…1 (setzen Module, z. B. Wettersturz); im Hochgebirge ist die Luft klarer, der Himmel tiefer blau
  const env = { sunDir: new THREE.Vector3(), elev: 1, night: 0, flash: 0, fogCol: new THREE.Color(), zen: new THREE.Color(), hor: new THREE.Color(), exposure: 1, fog: 0, fogHi: 0, hiK: 0, hiZ: null, hiW: 24, hiY: 0, hiR: 200 };   // fogHi/hiK/hiZ/hiW: Wetter nach dem Ort (Bergalm) – Nebel 0…1 und Anteil Schnee statt Regen nördlich von z = hiZ, Übergang ± hiW; hiY/hiR = Geländehöhe am Kameraziel und größte Sichtweite dafür (Regen/Schnee richten sich nach dem Boden, vor dem sie im Bild stehen)
  let sun, hemi, sky, skyMat;
  // --- Post ---
  let rtScene, rtAO, rtAO2, rtComp, rtLDR, bloomRT = [], quadScene, quadCam, quad;
  let mAO, mAOBlur, mResolve, mDown, mUp, mFinal, mFXAA, mCopy;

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
      side: THREE.BackSide, depthWrite: false, defines: { CL_OCT: 5, SKY_HI: 1 },
      uniforms: { uTime: U.uTime, uSunDir: U.uSunDir, uSunPos: { value: new THREE.Vector3(0, 1, 0) }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
        uCover: { value: 0.2 }, uDark: { value: 0 }, uNight: U.uNight, uCloudLit: { value: new THREE.Color() }, uCloudShade: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
        uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uFlash: { value: 0 }, uCloudOff: { value: new THREE.Vector2() } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }`,
      fragmentShader: `
        uniform float uTime,uCover,uDark,uNight,uFlash; uniform vec3 uSunDir,uSunPos,uMoonDir,uZen,uHor,uSunCol,uCloudLit,uCloudShade,uGlow; uniform vec2 uCloudOff; varying vec3 vDir;
        ${GLSL_NOISE} ${GLSL_CLOUD}
        void main(){
          vec3 d = normalize(vDir); float y = max(d.y, 0.);
          float sd = dot(d, uSunPos), sdp = max(sd, 0.);
          // Verlauf: am Horizont hell und milchig (lange Luftwege), zum Zenit tief – gegenüber der Sonne etwas dunkler
          vec3 col = mix(uHor, uZen, 1.-exp(-y*2.9));
          col *= 0.9 + 0.16*sd*(1.-y);
          // Vorwärtsstreuung um die Sonne (Henyey-Greenstein) und Abendrot am Horizont
          float mie = 0.4224/pow(1.5776-1.52*sd, 1.5);
          col += uSunCol*(mie*0.016 + pow(sdp, 6.)*0.10)*(1.-uDark);
          col += uGlow*(pow(sdp, 2.5)*0.85 + 0.15)*exp(-y*mix(9., 4.5, sdp));
          // Gegendämmerung: gegenüber der untergehenden Sonne steht über dem Erdschatten ein rosa Band
          col += uGlow*vec3(0.55,0.42,0.75)*max(-sd, 0.)*exp(-pow((y-0.16)*9., 2.))*0.28;
          col += uSunCol*smoothstep(0.99935, 0.99975, sd)*28.*(1.-uDark);
          // Sterne, Milchstraße & Mond
          if (uNight > 0.01) {
            vec2 sp = d.xz/(abs(d.y)+0.35)*175.; vec2 si = floor(sp); float h = hash12(si), h2 = hash12(si+7.3);
            float st = step(0.98, h)*smoothstep(0.22+0.2*h2, 0.02, length(fract(sp)-.5-(vec2(h2, fract(h*91.))-.5)*0.5))*(0.55+0.45*sin(uTime*(1.5+h2*2.)+h*90.))*(0.25+h2*h2*1.4);
            float mw = exp(-pow(dot(d, vec3(0.42,0.38,0.82))*3.2, 2.));
            col += mix(vec3(1.,0.86,0.7), vec3(0.75,0.87,1.), h2)*st*uNight*1.7*smoothstep(0.,0.2,d.y)*uNight*uNight;
            col += vec3(0.5,0.58,0.8)*mw*(0.25+0.75*fbm(d.xz*9.+d.y*5.))*0.035*uNight*smoothstep(0.,0.25,d.y);
            float md = dot(d, uMoonDir);
            float disc = smoothstep(0.99905, 0.9994, md);
            col += vec3(0.92,0.95,1.05)*(disc*(1.5+0.9*vnoise(d.xy*70.)+0.5*vnoise(d.zy*190.)) + pow(max(md,0.),350.)*0.22 + pow(max(md,0.),30.)*0.035)*uNight;
          }
          // Wolken: Schicht in fester Höhe, an der Welt verankert (passt zu den Wolkenschatten am Boden)
          float dy = d.y + 0.06;
          if (dy > 0.) {
            vec2 uv = d.xz/dy*0.55 + uCloudOff;
            #if SKY_HI > 0
            float ci = fbmc(uv*vec2(0.35, 1.5) + 11.3);
            col = mix(col, mix(uCloudLit, uHor, 0.35), smoothstep(0.5, 0.85, ci)*0.3*(1.-uCover)*smoothstep(0.04, 0.3, dy));
            #endif
            float n = cloudN(uv), n2 = cloudN(uv + normalize(uSunDir.xz+1e-4)*0.07);
            #if SKY_HI > 0
            n -= (vnoise(uv*13.)-0.5)*0.07 + (vnoise(uv*29.)-0.5)*0.035;
            #endif
            float thr = mix(0.78, 0.22, uCover);
            float dens = smoothstep(thr, thr+0.26, n) * smoothstep(0.0, 0.16, dy);
            float core = smoothstep(thr+0.12, thr+0.5, n);
            #if SKY_HI > 1
            // zweite Lichtprobe weiter zur Sonne hin: große Ballen werfen Schatten auf sich selbst; feine Struktur gibt quellende Ränder
            float n3 = cloudN(uv + normalize(uSunDir.xz+1e-4)*0.2);
            float shade = clamp(0.5 + (n-n2)*4.2 + (n-n3)*1.7, 0., 1.);
            shade = shade*shade*(3.-2.*shade)*(1.-core*0.5) + (1.-core)*(1.-smoothstep(thr+0.05, thr+0.22, n))*0.35;
            #else
            float shade = clamp(0.55 + (n-n2)*5.5, 0., 1.) * (1.-core*0.42);
            #endif
            vec3 cc = mix(uCloudShade, uCloudLit, clamp(shade, 0., 1.)*(1.-uDark*0.75));
            cc += uSunCol * (pow(sdp, 10.)*0.45 + pow(sdp, 60.)*1.2) * (1.-dens) * (1.-uDark);   // Silberrand vor der Sonne
            cc += uGlow*(0.25 + sdp*0.9)*(1.-core*0.6)*0.5;                                        // Abendrot von unten
            cc += vec3(0.8,0.85,1.)*uFlash*2.5*smoothstep(0.3,0.9,n);
            cc = mix(cc, uHor, smoothstep(0.34, 0.02, dy)*0.55);
            col = mix(col, cc, dens*0.97);
          }
          col = mix(col, uHor, smoothstep(0.12, -0.02, d.y)*0.9);
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), skyMat);
    sky.frustumCulled = false; sky.renderOrder = 2;   // zuletzt unter den deckenden Netzen, auf der fernsten Tiefe: nur wo wirklich Himmel ist, wird gerechnet
    scene.add(sky);

    initPost(); initEnvMap();
    Bus.on('state:new', () => { daySnap = true; });   // neuer/geladener Spielstand: Sonnenlauf sofort passend
    return { renderer, scene, camera };
  }

  // ------------------------------ Post-Processing --------------------------
  const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
  const DEPTH_FN = `
    uniform sampler2D tDepth; uniform mat4 uProjInv;
    vec3 viewPos(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 p = uProjInv*vec4(uv*2.-1., d*2.-1., 1.); return p.xyz/p.w; }`;
  const NL_MAX = 24, glow = { p: [], n: [], c: [], t: 0, list: [], geo: new WeakMap() };
  for (let i = 0; i < NL_MAX; i++) { glow.p.push(new THREE.Vector4()); glow.n.push(new THREE.Vector4()); glow.c.push(new THREE.Vector3()); }
  function initPost() {
    quadScene = new THREE.Scene(); quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); quad.frustumCulled = false; quadScene.add(quad);
    const sm = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });

    // Halbe Auflösung, ab „Hoch“: R Umgebungsverdeckung · G Kontaktschatten (kurzer Strahl zur Sonne im Tiefenbild) · B besonnter Anteil des
    // Sehstrahls (Lichtstrahlen, aus der Schattenkarte) · A Entfernung (für das kantentreue Glätten). Rauschmuster: Interleaved Gradient Noise –
    // es mittelt sich im 4×4-Fenster des Glättens fast vollständig weg.
    mAO = sm(`
      #include <packing>
      varying vec2 vUv; uniform vec2 uRes, uDTexel; uniform float uProjY, uShaftK, uContactK; uniform vec3 uSunV; uniform mat4 uProj, uV2S; uniform sampler2D tShadow; ${DEPTH_FN}
      // immer auf Bildpunktmitten auswerten: sonst passen Tiefe und Lage nicht zusammen und flache Flächen bekommen Streifen
      vec3 posAt(vec2 uv){ return viewPos((floor(uv/uDTexel)+0.5)*uDTexel); }
      void main(){
        // Die Mitte eines halb aufgelösten Bildpunkts liegt genau auf der Grenze zweier Tiefenwerte: fest auf den linken unteren legen,
        // sonst entscheidet der Rundungsfehler und ganze Zeilen bekommen eine falsche Normale (waagrechte Bänder)
        vec2 u0 = (floor(vUv/uDTexel - 0.25)+0.5)*uDTexel;
        vec3 p = posAt(u0); float dist = -p.z;
        float ign = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float ao = 1., contact = 1., shaft = 1.;
        if (dist < 900.) {
          // Flächennormale aus dem jeweils näheren Nachbarn: keine falschen Normalen (Säume) an Kanten
          vec3 xl = posAt(u0 - vec2(uDTexel.x, 0.)), xr = posAt(u0 + vec2(uDTexel.x, 0.)), yl = posAt(u0 - vec2(0., uDTexel.y)), yr = posAt(u0 + vec2(0., uDTexel.y));
          vec3 dx = abs(xl.z-p.z) < abs(xr.z-p.z) ? p-xl : xr-p, dy = abs(yl.z-p.z) < abs(yr.z-p.z) ? p-yl : yr-p;
          vec3 n = normalize(cross(dx, dy));
          // zwei Reichweiten in einer Spirale: innen feine Fugen (Dachtraufe, Zaunfuß), außen Hauswand und Waldrand
          float occ = 0., wsum = 0., R = 2.6, rs = min(R*uProjY*0.5/dist, 0.22), a = ign*6.2831853;
          for (int i=0;i<AO_N;i++){
            float r = (float(i)+0.35+0.5*fract(ign*7.31))/float(AO_N); r *= r; a += 2.3999632;
            vec2 o = vec2(cos(a)*uRes.y/uRes.x, sin(a))*(r*rs + 0.0012);
            vec3 v = posAt(u0+o)-p; float dv = dot(v,v), rr = mix(0.6, R, r);
            float w = 1.-r*0.35;
            occ += w*max(0., dot(n, v)*inversesqrt(dv+1e-4) - 0.10 - dist*0.0006)*clamp(1.35 - dv/(rr*rr)*0.9, 0., 1.); wsum += w;
          }
          ao = clamp(1. - occ/wsum*2.3, 0., 1.);
          if (uContactK > 0. && dist < 160. && dot(n, uSunV) > 0.05) {
            float len = clamp(dist*0.022, 0.35, 1.8), th = 0.10 + len*0.45; vec3 st = uSunV*len/8., q = p + n*(0.012 + dist*0.0012) + st*(0.2+0.8*ign);
            for (int i=0;i<8;i++){
              vec4 c = uProj*vec4(q,1.); vec2 suv = c.xy/c.w*0.5+0.5; float dz = posAt(suv).z - q.z;
              if (dz > 0.01 + dist*0.0008 && dz < th) { contact = float(i)/8.*0.5; break; }
              q += st;
            }
          }
        }
        if (uShaftK > 0.) {
          vec3 e = p*(min(dist, 170.)/dist), a0 = (uV2S*vec4(0.,0.,0.,1.)).xyz, a1 = (uV2S*vec4(e,1.)).xyz; float s = 0.;
          for (int i=0;i<SH_N;i++){ vec3 c = mix(a0, a1, (float(i)+ign)/float(SH_N));
            bool inside = all(greaterThan(c.xy, vec2(0.))) && all(lessThan(c.xy, vec2(1.))) && c.z < 1.;
            s += inside ? step(c.z - 0.0006, unpackRGBAToDepth(texture2D(tShadow, c.xy))) : 0.8; }
          shaft = s/float(SH_N);
        }
        gl_FragColor = vec4(ao, contact, shaft, min(dist, 4000.));
      }`, { tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uDTexel: { value: new THREE.Vector2() }, uProjY: { value: 1 }, uShaftK: { value: 0 }, uContactK: { value: 0 },
        uSunV: { value: new THREE.Vector3() }, uProj: { value: new THREE.Matrix4() }, uV2S: { value: new THREE.Matrix4() }, tShadow: { value: null } });
    mAOBlur = sm(`
      varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uTexel;
      void main(){
        float z = texture2D(tColor, vUv).a, w = 0.; vec3 s = vec3(0.);
        for (int y=0;y<4;y++) for (int x=0;x<4;x++){
          vec4 t = texture2D(tColor, vUv + (vec2(float(x),float(y))-2.)*uTexel);
          float k = exp(-abs(t.a-z)/(0.12+z*0.012))+1e-4; s += t.rgb*k; w += k;
        }
        gl_FragColor = vec4(s/w, z);
      }`, { tColor: { value: null }, uTexel: { value: new THREE.Vector2() } });

    // Auflösen: AO + Wolkenschatten + Dunst (Luftperspektive) + Höhen-/Talnebel mit Lichtstreuung
    mResolve = sm(`
      varying vec2 vUv; uniform sampler2D tColor, tAO; uniform vec2 uAOTexel, uCloudOff; uniform float uAO, uTime, uFogDens, uMist, uRain, uCover, uCloudSh, uShaft, uContact; uniform vec3 uHiFog, uAmbE, uFogGlow;
      uniform mat4 uCamWorld; uniform vec3 uCamPos, uFogCol, uFogFar, uSunDir, uSunCol; ${DEPTH_FN} ${GLSL_NOISE} ${GLSL_CLOUD}
      #ifdef HQ
      uniform vec4 uLP[NL], uLN[NL]; uniform vec3 uLC[NL]; uniform int uLNum; uniform vec2 uDTexel;
      vec4 aoAt(vec2 uv, float z){       // kantentreu aus der halben Auflösung hochrechnen
        vec2 st = uv/uAOTexel - 0.5, f = fract(st), b = (floor(st)+0.5)*uAOTexel; vec4 s = vec4(0.); float w = 0.;
        for (int i=0;i<4;i++){ vec2 o = vec2(mod(float(i),2.), floor(float(i)*0.5)); vec4 t = texture2D(tAO, b + o*uAOTexel);
          vec2 m = mix(1.-f, f, o); float k = (m.x*m.y+0.02)*(exp(-abs(t.a-z)/(0.08+z*0.01))+1e-4); s += t*k; w += k; }
        return s/w;
      }
      // Schein der Fenster (halbräumlich vor der Wand) und Feuerstellen auf Boden, Wände und Figuren. Das Bild enthält schon beleuchtete
      // Farben: die Eigenfarbe der Fläche wird aus dem bekannten Himmelslicht zurückgerechnet.
      vec3 glowLight(vec3 wp, vec3 n, vec3 col){
        vec3 e = vec3(0.);
        for (int i=0;i<NL;i++){ if (i >= uLNum) break;
          vec3 v = uLP[i].xyz - wp; float d2 = dot(v,v), r2 = uLP[i].w*uLP[i].w; if (d2 > r2) continue;
          vec3 l = v*inversesqrt(d2+1e-3); float top = uLN[i].w > 0.5 ? 0.4 : 1.9, win = (1.-d2/r2)*(1.-smoothstep(top, top+1.3, -v.y));   // nach oben hält das Dach den Schein auf
          float face = uLN[i].w > 0.5 ? smoothstep(-0.04, 0.55, dot(-l, uLN[i].xyz)) : 1.;
          e += uLC[i]*(win*win*face*max(dot(n,l)*0.8+0.2, 0.)/(d2+uLN[i].w*1.6+1.1)); }
        return e*min(col/uAmbE, vec3(0.75));
      }
      #endif
      void main(){
        vec3 col = texture2D(tColor, vUv).rgb;
        float d = texture2D(tDepth, vUv).x; float shaft = 1., warm = 0.;
        if (d < 0.99999) {
          vec3 vp = viewPos(vUv); vec3 wp = (uCamWorld*vec4(vp,1.)).xyz;
          vec3 ray = wp - uCamPos; float dist = length(ray); vec3 rd = ray/dist;
          #ifdef HQ
          vec4 occ = aoAt(vUv, -vp.z); shaft = occ.b;
          // Verdeckung nimmt vor allem Himmelslicht: besonnte (helle) Flächen dunkeln weniger ab, und in Fugen bleibt die Farbe der Umgebung
          float sunlit = smoothstep(0.10, 0.55, max(col.r, max(col.g, col.b)));
          vec3 aoC = pow(vec3(occ.r), mix(vec3(1.05,1.0,0.92), vec3(0.6), sunlit)*uAO);
          vec3 lit = uLNum > 0 ? glowLight(wp, normalize(cross(dFdx(wp), dFdy(wp))), col) : vec3(0.);
          col = col*aoC*mix(1., occ.g, uContact) + lit*mix(1., occ.r, 0.6);
          warm = clamp(2.*max(lit.r, lit.g)/(max(col.r, col.g)+1e-4), 0., 1.);   // Anteil Feuerschein (Alpha): bleibt beim Nachtsehen farbig
          #endif
          #ifdef CLOUD_SH
          if (uCloudSh > 0.001) {       // Wolkenschatten wandern über die Alm
            vec2 cuv = (wp.xz + uSunDir.xz/max(uSunDir.y, 0.22)*${CLOUD_H.toFixed(1)})*${CLOUD_S.toFixed(7)} + uCloudOff;
            float thr = mix(0.78, 0.22, uCover);
            col *= 1. - smoothstep(thr-0.02, thr+0.26, cloudN(cuv))*uCloudSh*vec3(1.06,1.0,0.86);   // im Wolkenschatten bleibt das blaue Himmelslicht
          }
          #endif
          // Dunst mit der Entfernung – in der Ferne bläulicher und heller (Luftperspektive)
          // Nebel nur über der Stufe (Bergalm im Wettersturz): zählt der Anteil des Sehstrahls, der nördlich von uHiFog.y verläuft – weicher Rand
          float hf = uHiFog.x > 0. ? uHiFog.x*clamp((uHiFog.y - min(uCamPos.z, wp.z))/max(abs(wp.z - uCamPos.z), uHiFog.z), 0., 1.) : 0.;
          float haze = 1. - exp(-dist*(uFogDens + hf*0.011));
          // Talnebel: exponentiell mit der Höhe abnehmende Dichte, analytisch entlang des Sehstrahls integriert
          float b = 0.055, y0 = -62.;
          float k = rd.y*b; k = abs(k) < 1e-4 ? 1e-4 : k;
          float mist = (uMist + hf*0.2) * exp(-(uCamPos.y-y0)*b) * (1. - exp(-dist*k))/k;
          float nz = fbm(wp.xz*0.006 + vec2(uTime*0.012, uTime*0.004));
          mist *= 0.55 + 0.9*nz;
          // Luftperspektive: kurzwelliges Licht wird stärker gestreut – Blau legt sich zuerst über die Ferne, Rot bleibt am längsten klar
          vec3 T = pow(vec3(1.-haze), mix(vec3(0.74,0.95,1.2), vec3(1.), clamp(uRain + hf*20., 0., 1.)))*exp(-mist);
          float sd = max(dot(rd, uSunDir), 0.), sc = pow(sd, 6.);
          vec3 fc = mix(uFogCol, uFogFar, 1.-exp(-dist*0.0016)) + uSunCol*sc*0.16 + uFogGlow*(0.2+0.8*sd*sd);
          col = col*T + fc*(1.-T);
          #ifdef HQ
          col += uSunCol*uShaft*max(shaft-0.12, 0.)*(1.-exp(-min(dist,170.)*0.011))*(0.22+1.5*pow(sd, 3.));
          #endif
        }
        gl_FragColor = vec4(col, warm);
      }`, { tColor: { value: null }, tAO: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        uCamPos: { value: new THREE.Vector3() }, uFogCol: { value: new THREE.Color() }, uFogFar: { value: new THREE.Color() }, uSunDir: U.uSunDir, uSunCol: { value: new THREE.Color() },
        uAOTexel: { value: new THREE.Vector2() }, uAO: { value: 1 }, uTime: U.uTime, uShaft: { value: 0 }, uContact: { value: 0 }, uAmbE: { value: new THREE.Color(1, 1, 1) }, uFogGlow: { value: new THREE.Color() }, uFogDens: { value: 0.0006 }, uMist: { value: 0.02 }, uRain: { value: 0 }, uHiFog: { value: new THREE.Vector3() },
        uCloudOff: { value: new THREE.Vector2() }, uCover: { value: 0.2 }, uCloudSh: { value: 0 },
        uLP: { value: glow.p }, uLN: { value: glow.n }, uLC: { value: glow.c }, uLNum: { value: 0 }, uDTexel: { value: new THREE.Vector2() } });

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
      varying vec2 vUv; uniform sampler2D tColor, tBloom; uniform vec2 uTexel; uniform float uNightK, uBloom, uDof, uFocus, uFocusRange, uExposure, uSat, uVig, uTime, uFlash, uFade;
      uniform vec3 uTint; ${DEPTH_FN} ${GLSL_NOISE}
      float coc(vec2 uv){ float z = -viewPos(uv).z; return clamp((abs(z-uFocus)-uFocusRange)/(uFocusRange*2.2), 0., 1.); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0., 1.); }
      void main(){
        vec4 src = texture2D(tColor, vUv); vec3 col = src.rgb; float warm = src.a;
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
        vec3 bl = texture2D(tBloom, vUv).rgb*uBloom; col += bl;
        col += vec3(0.75,0.82,1.)*uFlash;
        col *= uExposure;
        // Nachtsehen: Dunkle Stellen verlieren Farbe und kippen ins Blaue, Fenster und Feuer bleiben warm
        float l0 = dot(col, vec3(0.2126,0.7152,0.0722)); warm = clamp(warm + (bl.r-bl.b)*uExposure*3./(l0+0.01), 0., 1.);
        col = mix(col, vec3(0.62,0.86,1.42)*l0, uNightK*(1.-smoothstep(0.04, 0.32, l0))*(1.-warm)*0.62);
        // Filmisch: sehr helle, gesättigte Töne laufen ins Weiße statt ins Bunte (wie Filmmaterial), dann ACES
        col = mix(col, vec3(l0), smoothstep(0.8, 5., l0)*0.45*(1.-0.8*uNightK));
        col = aces(col*0.94);
        // Farbkorrektur: Dynamik statt Sättigung (matte Töne gewinnen, kräftige bleiben), warme Lichter / kühle Schatten, sanfter Kontrast
        float l = dot(col, vec3(0.2126,0.7152,0.0722)), cs = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
        col = max(mix(vec3(l), col, uSat + 0.14*(1.-smoothstep(0.05, 0.45, cs))), 0.);
        col *= mix(vec3(0.97,1.0,1.045), uTint, smoothstep(0.06, 0.6, l));
        col = mix(col, col*col*(3.-2.*col), 0.26);
        vec2 q = vUv-0.5; col *= 1. - dot(q,q)*uVig;
        col = pow(col, vec3(1./2.2));
        col += (hash12(gl_FragCoord.xy + fract(uTime)*91.7)-0.5)/255.*1.5;
        gl_FragColor = vec4(col*uFade, 1.);
      }`, { tColor: { value: null }, tBloom: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() },
        uBloom: { value: 0.5 }, uDof: { value: 1 }, uFocus: { value: 50 }, uFocusRange: { value: 20 }, uExposure: { value: 1 }, uSat: { value: 1.0 }, uVig: { value: 0.26 }, uNightK: { value: 0 },
        uTime: U.uTime, uTint: { value: new THREE.Color(1.035, 1.0, 0.95) }, uFlash: { value: 0 }, uFade: { value: 1 } });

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
        vec3 c = (lB < lMin || lB > lMax) ? a : b;
        #ifdef SHARP
        // Schärfen nur dort, wo keine harte Kante liegt (dort hat die Glättung Vorrang) – holt Gras, Schindeln und Fell zurück
        vec3 nb = (texture2D(tColor, vUv+uTexel*vec2(1.,0.)).rgb + texture2D(tColor, vUv-uTexel*vec2(1.,0.)).rgb + texture2D(tColor, vUv+uTexel*vec2(0.,1.)).rgb + texture2D(tColor, vUv-uTexel*vec2(0.,1.)).rgb)*0.25;
        c = clamp(c + clamp(c-nb, -0.05, 0.05)*0.55*(1.-smoothstep(0.18, 0.5, lMax-lMin)), 0., 1.);
        #endif
        gl_FragColor = vec4(c, 1.);
      }`, { tColor: { value: null }, uTexel: { value: new THREE.Vector2() } });
    mCopy = sm(`varying vec2 vUv; uniform sampler2D tColor; void main(){ gl_FragColor = texture2D(tColor, vUv); }`, { tColor: { value: null } });
  }
  // Umgebungskarte: der eigene Himmel (schlanke Fassung ohne Sonnenscheibe) samt Wiesenboden wird klein in einen Würfel gerendert und je
  // Rauheit gefiltert. Erneuert nur, wenn sich das Licht merklich geändert hat (updateEnvMap) – nicht je Bild.
  const envM = { sig: null, t: 0, scene: null, cube: null, cam: null, pm: null, rt: null, mat: null };
  function initEnvMap() {
    envM.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { uZen: skyMat.uniforms.uZen, uHor: skyMat.uniforms.uHor, uGlow: skyMat.uniforms.uGlow, uSunCol: skyMat.uniforms.uSunCol, uSunPos: skyMat.uniforms.uSunPos, uCloudLit: skyMat.uniforms.uCloudLit, uCover: skyMat.uniforms.uCover, uGnd: { value: new THREE.Color() } },
      vertexShader: skyMat.vertexShader,
      fragmentShader: `uniform vec3 uZen,uHor,uGlow,uSunCol,uSunPos,uCloudLit,uGnd; uniform float uCover; varying vec3 vDir; ${GLSL_NOISE}
        void main(){ vec3 d = normalize(vDir); float y = max(d.y, 0.), sd = max(dot(d, uSunPos), 0.);
          vec3 col = mix(uHor, uZen, 1.-exp(-y*2.9)) + uSunCol*(pow(sd, 6.)*0.10 + pow(sd, 90.)*1.5)*(1.-uCover*0.8) + uGlow*(pow(sd, 2.5)*0.85+0.15)*exp(-y*6.);
          col = mix(col, uCloudLit, smoothstep(0.75-uCover*0.5, 1.05-uCover*0.5, fbm(d.xz/(y+0.12)*0.9))*0.7*smoothstep(0.02, 0.2, d.y));
          float hill = 0.10 + 0.10*vnoise(d.xz/length(d.xz+1e-4)*3.);           // dunkler Waldrand und Berge ringsum
          col = mix(mix(uGnd, uHor*0.35 + uGnd*0.4, smoothstep(-0.25, 0.05, d.y)), col, smoothstep(hill-0.03, hill+0.03, d.y));
          gl_FragColor = vec4(col, 1.); }` });
    envM.scene = new THREE.Scene(); const m = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), envM.mat); m.frustumCulled = false; envM.scene.add(m);
    envM.cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter });
    envM.cam = new THREE.CubeCamera(0.1, 50, envM.cube); envM.pm = new THREE.PMREMGenerator(renderer);
  }
  // Nur Metall, Glas und Wasser spiegeln die Umgebungskarte – für Holz, Stein und Tuch wäre sie unsichtbar, kostete aber in jedem Bildpunkt
  function setEnv(t) {
    envM.on = !!t; const M = typeof Models !== 'undefined' && Models.M; if (!M) { envM.on = false; return; }
    for (const k of ['metal', 'window', 'water']) if (M[k] && M[k].envMap !== t) { M[k].envMap = t; M[k].needsUpdate = true; }
  }
  function updateEnvMap(dt) {
    if (!quality.ao) { if (envM.on) setEnv(null); return; }
    envM.t -= dt; const u = envM.mat.uniforms, z = u.uZen.value, h = u.uHor.value, s = u.uSunPos.value;
    const sig = [z.r * 2, z.g * 2, z.b * 2, h.r, h.g, h.b, s.x * 0.7, s.y, u.uCover.value * 0.6];
    if (envM.on && (envM.t > 0 || !sig.some((v, i) => Math.abs(v - envM.sig[i]) > 0.03 + 0.05 * Math.abs(v)))) return;
    envM.t = 1.5; envM.sig = sig;
    u.uGnd.value.setRGB(0.055, 0.085, 0.028).lerp(cB.setRGB(0.8, 0.86, 0.94), U.uSnowAmt.value * 0.85).multiply(cC.copy(U.uAmbCol.value).add(cA.copy(U.uSunCol.value).multiplyScalar(0.6)).multiplyScalar(0.318));
    const rt = renderer.getRenderTarget(); envM.cam.update(renderer, envM.scene); envM.rt = envM.pm.fromCubemap(envM.cube.texture, envM.rt); renderer.setRenderTarget(rt);
    setEnv(envM.rt.texture);
  }
  // Lichtquellen für den Fenster- und Feuerschein: Lage aus den Netzen mit den Materialien „window“ und „fire“ ablesen (je Geometrie einmal),
  // die nächsten am Blickpunkt an den Auflösungs-Shader geben. Keine echten Punktlichter – sie kosteten in jedem Material Rechenzeit.
  function lampsOf(mesh, kind) {
    const g = mesh.geometry; let L = glow.geo.get(g); if (L) return L;
    L = []; glow.geo.set(g, L); const P = g.attributes.position, ix = g.index, n = ix ? ix.count : P.count, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3(), m = new THREE.Vector3();
    const at = (v, i) => v.fromBufferAttribute(P, ix ? ix.getX(i) : i);
    for (let i = 0; i + 2 < n && i < 9000; i += 3) {
      at(a, i); at(b, i + 1); at(c, i + 2); m.copy(a).add(b).add(c).divideScalar(3); nn.subVectors(b, a).cross(c.sub(a)); const ar = nn.length() * 0.5; if (ar < 1e-5) continue; nn.normalize();
      if (kind && Math.abs(nn.y) > 0.6) continue;
      let q = L.find(q => q.c.distanceToSquared(m) < (kind ? 1.2 : 2.5) && (!kind || q.n.dot(nn) > 0.8));
      if (!q) { if (L.length > 40) break; q = { c: m.clone(), n: nn.clone(), s: new THREE.Vector3(), w: 0, kind }; L.push(q); }
      q.s.addScaledVector(m, ar); q.w += ar; q.c.copy(q.s).divideScalar(q.w);
    }
    if (kind) {   // Laibungen, Kanten und die Innenseite der Scheiben weglassen (Ursprung = Mitte des Gebäudes)
      const top = Math.max(0, ...L.map(q => q.w)), out = L.filter(q => q.w > top * 0.25 && !L.some(o => o !== q && o.n.dot(q.n) < -0.8 && o.c.distanceToSquared(q.c) < 0.3 && o.c.dot(o.n) > q.c.dot(q.n)));
      L.length = 0; L.push(...out);
    }
    return L;
  }
  function updateGlow(dt, focus) {
    const u = mResolve.uniforms, M = quality.ao && typeof Models !== 'undefined' && Models.M; if (!M || !M.window) { u.uLNum.value = 0; return; }
    const win = clamp(M.window.emissiveIntensity / 1.9, 0, 1), amb = U.uAmbCol.value, dim = 1 - smooth(0.3, 1.05, amb.g + U.uSunCol.value.g * 0.4);   // bei Tag überstrahlt das Himmelslicht den Schein
    if ((glow.t -= dt) <= 0) {
      glow.t = 0.7; glow.list.length = 0;
      scene.traverseVisible(o => { if (!o.isMesh || o.isInstancedMesh || (o.material !== M.window && o.material !== M.fire)) return;
        const kind = o.material === M.window ? 1 : 0; for (const q of lampsOf(o, kind)) { const p = q.c.clone().applyMatrix4(o.matrixWorld), n = q.n.clone().transformDirection(o.matrixWorld);
          if (kind) p.addScaledVector(n, 0.12); else p.y += 0.35;
          glow.list.push({ p, n, kind, k: kind ? clamp(Math.sqrt(q.w), 0.5, 1.5) : 1, d: p.distanceToSquared(focus) - (kind ? 0 : 200) }); } });
      glow.list.sort((a, b) => a.d - b.d);
    }
    const NL = mResolve.defines.NL || 0, t = U.uTime.value, wins = win * dim > 0.02, fk = Math.max(dim, 0.4); let N = 0;
    for (const q of glow.list) { if (N >= NL) break; if (q.kind && !wins) continue; const i = N++;   // am Tag nur die Feuer (unter dem Vordach ist es dunkel genug)
      glow.p[i].set(q.p.x, q.p.y, q.p.z, q.kind ? 9 : 11); glow.n[i].set(q.n.x, q.n.y, q.n.z, q.kind);
      if (q.kind) glow.c[i].set(1.0, 0.56, 0.20).multiplyScalar(15 * win * q.k * dim); else glow.c[i].set(1.0, 0.40, 0.10).multiplyScalar((3.4 + 0.5 * Math.sin(t * 11 + i) + 0.4 * Math.sin(t * 17.3 + i * 2)) * fk); }
    u.uLNum.value = N; u.uAmbE.value.setRGB(amb.r, amb.g, amb.b).multiplyScalar(0.318).add(cA.copy(U.uSunCol.value).multiplyScalar(0.1)).addScalar(0.004);
  }
  function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); }

  function resize(w, h) {
    W = w; H = h;
    const px = Math.min(window.devicePixelRatio || 1, quality.px);
    renderer.setPixelRatio(px); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const pw = Math.max(2, Math.floor(w * px)), ph = Math.max(2, Math.floor(h * px));
    [rtScene, rtAO, rtAO2, rtComp, rtLDR, ...bloomRT].forEach(r => r && r.dispose());
    const hf = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    // Kantenglättung: auf „Ultra“ zweifaches MSAA für Dachkanten, Zäune und Halme, danach FXAA; „Hoch“ verlässt sich auf FXAA
    rtScene = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples: quality.msaa });
    rtScene.depthTexture = new THREE.DepthTexture(pw, ph, THREE.UnsignedIntType);
    rtScene.depthTexture.minFilter = rtScene.depthTexture.magFilter = THREE.NearestFilter;
    const aw = quality.ao ? pw >> 1 : 2, ah = quality.ao ? ph >> 1 : 2, nf = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
    rtAO = new THREE.WebGLRenderTarget(aw, ah, nf); rtAO2 = new THREE.WebGLRenderTarget(aw, ah, nf);
    rtComp = new THREE.WebGLRenderTarget(pw, ph, hf);
    rtLDR = new THREE.WebGLRenderTarget(pw, ph, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    bloomRT = [];
    for (let i = 0; i < 5; i++) {
      const bw = Math.max(2, pw >> (i + 1)), bh = Math.max(2, ph >> (i + 1));
      bloomRT.push(new THREE.WebGLRenderTarget(bw, bh, hf), new THREE.WebGLRenderTarget(bw, bh, hf));
    }
  }
  function setQuality(name) {
    qname = QUALITY[name] ? name : 'high'; quality = QUALITY[qname]; U.uAssetDetail.value = quality.det;
    sun.shadow.mapSize.set(quality.shadow, quality.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    // Shader-Varianten: auf „Niedrig“ so schlank wie zuvor (weniger Oktaven, keine Wolkenschatten)
    skyMat.defines = quality.det ? { CL_OCT: 5, SKY_HI: quality.det } : { CL_OCT: 5, CL_FAST: 1 }; skyMat.needsUpdate = true;
    mResolve.defines = quality.det ? { CL_OCT: 3, CLOUD_SH: 1 } : {}; mResolve.needsUpdate = true;
    if (quality.ao) { mResolve.defines.HQ = 1; mResolve.defines.NL = quality.det > 1 && quality.px >= 2 ? NL_MAX : 10; }
    mAO.defines = quality.px >= 2 ? { AO_N: 14, SH_N: 12 } : { AO_N: 8, SH_N: 5 }; mAO.needsUpdate = true;
    mFXAA.defines = quality.ao ? { SHARP: 1 } : {}; mFXAA.needsUpdate = true;
    resize(W, H);
    Bus.emit('quality', quality);
  }

  // --------------------------- Tageszeit & Wetter --------------------------
  const cA = new THREE.Color(), cB = new THREE.Color(), cC = new THREE.Color(), moonDir = new THREE.Vector3();
  const vR = new THREE.Vector3(), vU = new THREE.Vector3(), vY = new THREE.Vector3(0, 1, 0);
  const mix3 = (out, a, b, t) => out.setRGB(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
  // Sonnenauf-/-untergang und höchster Sonnenstand; folgen bei laufendem Jahr weich der Jahreszeit (Sim.nightTo()/nightFrom())
  let dayRise = 5, daySet = 21, dayEl = 1.02, daySnap = true;
  // Lichtstimmung je Jahreszeit (weich überblendet): [Sonnenfarbe r, g, b, Farbstich der Lichter r, g, b] – der Herbst hat warmes, goldenes Licht
  const SEASON_LIGHT = { fruehling: [1, 1, 0.99, 1.03, 1.005, 0.955], sommer: [1, 1, 1, 1.035, 1.0, 0.95], herbst: [1.03, 0.95, 0.80, 1.07, 1.0, 0.89], winter: [1, 1, 1, 1.035, 1.0, 0.95] };
  const seasL = SEASON_LIGHT.sommer.slice(), ldir = new THREE.Vector3();
  // Himmel und Licht nach dem Sinus der Sonnenhöhe: Mondnacht → blaue Stunde → Sonnenuntergang → goldene Stunde → Tag.
  // [Höhe, Zenit rgb, Horizont rgb, Glühen am Sonnenrand rgb, Stärke des Himmelslichts, Belichtung]
  const SKY = [
    [-0.42, 0.011, 0.024, 0.070,  0.028, 0.055, 0.125,  0, 0, 0,             2.7,  2.35],
    [-0.22, 0.020, 0.048, 0.150,  0.060, 0.115, 0.260,  0.03, 0.02, 0.04,    2.9,  2.55],
    [-0.12, 0.040, 0.100, 0.310,  0.150, 0.230, 0.440,  0.30, 0.12, 0.10,    3.1, 2.55],
    [-0.05, 0.075, 0.170, 0.470,  0.290, 0.340, 0.530,  0.80, 0.28, 0.14,    2.7, 2.25],
    [0.03,  0.110, 0.215, 0.540,  0.640, 0.520, 0.480,  1.00, 0.38, 0.11,    1.85, 1.52],
    [0.14,  0.120, 0.265, 0.650,  0.720, 0.670, 0.620,  0.55, 0.25, 0.08,    1.50, 1.42],
    [0.34,  0.100, 0.265, 0.710,  0.580, 0.710, 0.880,  0.08, 0.05, 0.02,    1.45, 1.43],
    [0.60,  0.085, 0.250, 0.730,  0.500, 0.700, 0.960,  0, 0, 0,             1.42, 1.44]], skyK = SKY[0].slice();
  function skyAt(sy) {
    let i = 1; while (i < SKY.length - 1 && sy > SKY[i][0]) i++;
    const a = SKY[i - 1], b = SKY[i], t = smooth(0, 1, clamp((sy - a[0]) / (b[0] - a[0]), 0, 1)); for (let k = 0; k < a.length; k++) skyK[k] = lerp(a[k], b[k], t);
    return skyK;
  }
  function updateEnvironment(clock, weather, focus, camDist, dt) {
    // Sonnenstand: Aufgang im Osten, Untergang im Westen, mittags im Süden. Ohne Jahreslauf fest 5–21 Uhr; läuft das Jahr,
    // gelten die Zeiten der Jahreszeit – im Winter ist der Bogen kürzer und flacher (26° statt 58° Mittagshöhe).
    const St = Sim.S, yr = St && St.seasons, tr = yr ? Sim.nightTo() : 5, ts = yr ? Sim.nightFrom() : 21;
    const te = yr ? clamp(0.45 + (ts - tr - 11.5) * 0.1036, 0.4, 1.08) : 1.02, kd = daySnap ? 1 : Math.min(1, dt * 0.15);
    dayRise = lerp(dayRise, tr, kd); daySet = lerp(daySet, ts, kd); dayEl = lerp(dayEl, te, kd); daySnap = false;
    const dayLen = daySet - dayRise, nightLen = 24 - dayLen, dayT = (clock - dayRise) / dayLen;
    let s, a;
    if (dayT >= 0 && dayT <= 1) { a = dayT * Math.PI; s = Math.sin(a); }
    else { const nt = clock < dayRise ? (clock + 24 - daySet) / nightLen : (clock - daySet) / nightLen; a = Math.PI + nt * Math.PI; s = -Math.sin(nt * Math.PI) * 0.7; }
    const el = s * dayEl;                                    // Höhenwinkel (rad)
    env.sunDir.set(Math.cos(a) * Math.cos(el), Math.sin(el), (0.3 + 0.55 * Math.abs(Math.sin(a))) * Math.cos(el)).normalize();
    const sy = env.sunDir.y;
    // day = Tageshimmel (hell, sobald die Sonne über dem Horizont steht), golden = Dämmerungsfarben, low = tiefe Sonne (Streiflicht)
    const day = smooth(-0.16, 0.14, sy), golden = smooth(-0.14, 0.02, sy) * (1 - smooth(0.1, 0.42, sy)), low = (1 - smooth(0.1, 0.6, sy)) * (1 - 0.75 * U.uSnowAmt.value);   // auf Schnee zurückhaltend, sonst blendet der Winter
    const sl = SEASON_LIGHT[St && St.season] || SEASON_LIGHT.sommer; for (let i = 0; i < 6; i++) seasL[i] = lerp(seasL[i], sl[i], kd);
    const night = 1 - smooth(-0.22, 0.02, sy);
    const cover = smooth(0.35, 1, weather.cover), dark = weather.dark;
    env.night = night; env.elev = sy;
    env.flash = Math.max(0, env.flash - dt * 4.5);

    // Licht: am Horizont rot, in den Stunden danach golden (langer Weg durch die Luft), mittags fast weiß
    const sunCol = mix3(cA, [1.0, 0.47, 0.20], [1.0, 0.80, 0.56], smooth(0.0, 0.26, sy)).lerp(cB.setRGB(1.0, 0.955, 0.87), smooth(0.15, 0.5, sy));
    sunCol.r *= seasL[0]; sunCol.g *= seasL[1]; sunCol.b *= seasL[2];
    // Streiflicht: Bei tiefer Sonne träfe kaum Licht auf die flache Wiese (Lambert) – Morgen und Abend wären grau. Deshalb ist das
    // Licht dann kräftiger und fällt etwas steiler ein, als die Sonnenscheibe am Himmel steht (die Schatten bleiben lang, aber die Alm leuchtet).
    let sunInt = 5.2 * smooth(-0.05, 0.12, sy) * (1 + 0.45 * low) * (1 - 0.88 * cover * (0.4 + 0.6 * dark)) * (1 - dark * 0.5);
    const moonInt = 1.5 * (1 - smooth(-0.24, -0.08, sy)) * (1 - 0.7 * cover);
    const useMoon = sy < -0.05;
    moonDir.set(-env.sunDir.x * 0.6, Math.max(0.45, -env.sunDir.y), 0.5).normalize();
    ldir.copy(env.sunDir); ldir.y = sy + 0.2 * (1 - smooth(0, 0.45, sy)); ldir.normalize();
    const ld = useMoon ? moonDir : ldir;
    if (useMoon) { sun.color.setRGB(0.50, 0.68, 1.0); sun.intensity = moonInt; } else { sun.color.copy(sunCol); sun.intensity = sunInt; }
    // Schattenkamera: Ausschnitt in Stufen, Mittelpunkt aufs Texelraster gerundet – so flimmern die Schattenkanten beim Schwenken nicht
    const sz = clamp(Math.ceil(camDist * 0.95 / 4) * 4, 34, 70 + Terrain.PLAY_R);   // klein: 172; wächst mit der Karte (Totale)
    const texel = 2 * sz / quality.shadow;
    vR.crossVectors(vY, ld).normalize(); vU.crossVectors(ld, vR);
    const fr = focus.dot(vR), fu = focus.dot(vU);
    sun.target.position.copy(focus).addScaledVector(vR, Math.round(fr / texel) * texel - fr).addScaledVector(vU, Math.round(fu / texel) * texel - fu);
    sun.position.copy(sun.target.position).addScaledVector(ld, 420);
    const sc = sun.shadow.camera;
    if (sc.right !== sz) { sc.left = -sz; sc.right = sz; sc.top = sz; sc.bottom = -sz; sc.near = 50; sc.far = 900; sc.updateProjectionMatrix(); }
    // Halbschatten: am klaren Tag schmal, unter Schleierwolken und im Mondlicht breiter. Versatz nur so groß wie nötig – sonst lösen sich die Schatten vom Fuß.
    if (quality.ao) { sun.shadow.radius = 850 * (0.03 + 0.05 * cover + (useMoon ? 0.02 : 0)) / (2 * sz); sun.shadow.normalBias = 0.05 + texel * 1.6; }
    else { sun.shadow.radius = 0; sun.shadow.normalBias = 0.35; }
    U.uSunDir.value.copy(ld);
    skyMat.uniforms.uMoonDir.value.copy(moonDir);

    // Himmel
    const high = Terrain.map.land === 'hochgebirge';
    const K = skyAt(sy), zen = env.zen.setRGB(K[1], K[2], K[3]), hor = env.hor.setRGB(K[4], K[5], K[6]);
    if (high) { zen.lerp(cB.setRGB(0.07, 0.20, 0.60), day * 0.5); hor.lerp(cB.setRGB(0.48, 0.66, 0.90), day * (1 - golden) * 0.6); }
    const lum = lerp(0.05, 0.62, day);
    cC.setRGB(lum * 0.68, lum * 0.76, lum * 0.87); zen.lerp(cC, cover * (0.5 + dark * 0.45)); hor.lerp(cC, cover * (0.5 + dark * 0.45));
    zen.multiplyScalar(1 - dark * 0.55); hor.multiplyScalar(1 - dark * 0.5);
    const su = skyMat.uniforms;
    su.uSunPos.value.copy(env.sunDir);
    su.uZen.value.copy(zen); su.uHor.value.copy(hor); su.uSunCol.value.copy(sunCol).multiplyScalar(smooth(-0.08, 0.1, sy) * 2.2);
    su.uGlow.value.setRGB(K[7], K[8], K[9]).multiplyScalar(0.62 * (1 - cover * 0.7) * (1 - dark));
    su.uCover.value = weather.cover; su.uDark.value = dark; su.uFlash.value = env.flash;
    su.uCloudLit.value.copy(sunCol).multiplyScalar(1.5 * smooth(-0.04, 0.2, sy)).lerp(hor, 0.3); su.uCloudLit.value.add(cB.setRGB(0.03, 0.045, 0.075).multiplyScalar(night));
    su.uCloudShade.value.copy(zen).lerp(hor, 0.5).multiplyScalar(0.72);
    U.uNight.value = night;
    // Umgebungslicht
    // Himmelslicht: oben kühl vom Zenit, unten warmgrün zurückgeworfenes Sonnenlicht der Wiese (im Winter hell vom Schnee)
    hemi.color.copy(zen).lerp(hor, 0.42); { const g = hemi.color.g * 1.02; hemi.color.lerp(cB.setRGB(g, g, g), 0.25 * smooth(0, 0.2, sy)); } hemi.color.multiplyScalar(1.1); if (Terrain.glacier) { const g = hemi.color.g; hemi.color.lerp(cB.setRGB(g * 0.92, g, g * 1.08), 0.75 * day); }
    hemi.color.lerp(cB.setRGB(0.80, 0.66, 0.56), low * day * (1 - cover) * 0.22);   // tiefe Sonne: ein Teil des Streulichts ist warm
    const bounce = Math.max(ldir.y, 0) * (useMoon ? 0 : sunInt);
    hemi.groundColor.setRGB(0.10, 0.115, 0.045).lerp(cB.setRGB(0.75, 0.80, 0.88), U.uSnowAmt.value * 0.7).multiply(cB.copy(sunCol).multiplyScalar(bounce * 0.95).add(cC.copy(hemi.color).multiplyScalar(1.5)));
    hemi.intensity = K[10] + cover * 0.55 + env.flash * 6;
    U.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity);
    U.uAmbCol.value.copy(hemi.color).multiplyScalar(hemi.intensity);
    U.uSkyRefl.value.copy(zen).lerp(hor, 0.55).addScalar(env.flash * 0.5);
    U.uWind.value = weather.wind;
    // Wolkenzug (an der Welt verankert) und Wolkenschatten
    const ru = mResolve.uniforms, t = U.uTime.value;
    ru.uCloudOff.value.set(t * 0.006, t * 0.0025);
    su.uCloudOff.value.set(t * 0.006 + camera.position.x * CLOUD_S, t * 0.0025 + camera.position.z * CLOUD_S);
    ru.uCover.value = weather.cover;
    ru.uCloudSh.value = 0.52 * (useMoon ? 0.35 * (1 - smooth(-0.16, -0.05, sy)) : smooth(0.0, 0.16, sy)) * (1 - smooth(0.6, 0.97, weather.cover)) * (1 - dark);
    // Nebel
    // Dunstfarbe: der Himmel dahinter, zum Zenit hin gezogen (bläuliche Ferne); das Abendrot kommt nur auf der Sonnenseite dazu
    env.fogCol.copy(zen).lerp(hor, 0.5 + 0.25 * cover); { const g = env.fogCol.g * 0.92; env.fogCol.lerp(cB.setRGB(g, g, g), 0.3 * day); } ru.uFogCol.value.copy(env.fogCol).multiplyScalar(0.88);
    ru.uFogFar.value.copy(zen).lerp(hor, 0.62 + 0.2 * cover).multiplyScalar(1.02); for (const c of [ru.uFogCol.value, ru.uFogFar.value]) { const g = c.g * 0.98; c.lerp(cB.setRGB(g * 0.93, g, g * 1.10), (Terrain.glacier ? 0.85 : 0.5) * day); }   // Dunst graublau statt himmelblau, vor allem vor den großen Wänden der Bergkarten
    ru.uFogGlow.value.copy(su.uGlow.value).multiplyScalar(0.55);
    ru.uSunCol.value.copy(sunCol).multiplyScalar(sunInt);
    ru.uFogDens.value = (0.00036 * (1 - 0.25 * golden) + weather.rain * 0.0008 + dark * 0.0002) * (high ? 0.7 : 1) + env.fog * 0.011;
    // Talnebel: am frühen Morgen steht er im Tal und zwischen den Bäumen, tagsüber löst er sich auf, abends kommt ein Hauch zurück
    const dawn = (clock < 12 ? 1 : 0.35) * smooth(-0.25, 0.02, sy) * (1 - smooth(0.12, 0.45, sy)) * (1 - 0.6 * cover);
    ru.uMist.value = 0.005 + dawn * 0.035 + night * 0.006 + weather.rain * 0.011 + env.fog * 0.2;
    ru.uRain.value = Math.max(weather.rain, env.fog);
    // Lichtstrahlen: sichtbar bei tiefer Sonne und Morgendunst, mittags kaum
    env.shaft = useMoon ? 0 : (0.005 + 0.015 * low * day + 0.030 * dawn) * (1 - cover * 0.8) * (1 - dark) * smooth(-0.03, 0.08, sy) * (1 - 0.5 * U.uSnowAmt.value);
    env.contact = (useMoon ? 0.25 : 0.5 * smooth(0, 0.12, sy)) * (1 - cover * 0.85);
    ru.uHiFog.value.set(env.hiZ === null ? 0 : env.fogHi, env.hiZ || 0, env.hiW * 2);
    env.exposure = K[11] * (1 + dark * 0.12 + cover * 0.08) * (1 - (0.14 + 0.26 * smooth(-0.05, 0.15, sy)) * U.uSnowAmt.value);   // Belichtung zieht mit der Dämmerung nach
    mFinal.uniforms.uNightK.value = 1 - smooth(-0.14, 0.0, sy);
    mFinal.uniforms.uTint.value.setRGB(seasL[3], seasL[4], seasL[5]);
    sky.position.copy(camera.position);
    updateEnvMap(dt); updateGlow(dt, focus);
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
      const au = mAO.uniforms, sh = sun.shadow;
      au.uRes.value.set(rtAO.width, rtAO.height); au.uDTexel.value.set(1 / rtScene.width, 1 / rtScene.height); au.uProjY.value = camera.projectionMatrix.elements[5]; au.uProj.value.copy(camera.projectionMatrix);
      au.uSunV.value.copy(U.uSunDir.value).transformDirection(camera.matrixWorldInverse); au.uContactK.value = env.contact;
      au.uShaftK.value = sh.map ? env.shaft : 0; if (sh.map) { au.tShadow.value = sh.map.texture; au.uV2S.value.multiplyMatrices(sh.matrix, camera.matrixWorld); }
      pass(mAO, rtAO);
      mAOBlur.uniforms.tColor.value = rtAO.texture; mAOBlur.uniforms.uTexel.value.set(1 / rtAO.width, 1 / rtAO.height); pass(mAOBlur, rtAO2);
    }
    const ru = mResolve.uniforms;
    ru.tColor.value = rtScene.texture; ru.tDepth.value = rtScene.depthTexture; ru.tAO.value = rtAO2.texture; ru.uAO.value = 0.9; ru.uShaft.value = sun.shadow.map ? env.shaft : 0; ru.uContact.value = env.contact;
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
    fu.tColor.value = rtComp.texture; fu.tBloom.value = bloomTex; fu.uBloom.value = q.bloom ? 0.26 : 0; fu.tDepth.value = rtScene.depthTexture; fu.uProjInv.value.copy(pInv);
    // Tiefenunschärfe nur dezent – starke Unschärfe lässt die Alm wie ein Spielzeugmodell wirken
    fu.uTexel.value.set(1 / rtComp.width, 1 / rtComp.height); fu.uDof.value = q.dof ? dofAmount * 0.30 : 0; fu.uFocus.value = focusDist; fu.uFocusRange.value = Math.max(8, focusDist * 0.5);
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
