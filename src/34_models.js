// ---------------------------------------------------------------------------
// RENDERING – MODELLE: alle Gebäude, Figuren und Tiere werden per Code erzeugt
// ---------------------------------------------------------------------------
const Models = (() => {
  let M = null;
  const colCache = {};
  const C = hex => colCache[hex] || (colCache[hex] = new THREE.Color(hex));

  function initMaterials() {
    // PBR aus zwei gepackten Karten (Tex.pbr): map = Farbe + Höhe (Alpha), normalMap = Normale x/y + Rauheit (B) + Verdeckung (A);
    // die Flächenfarbe kommt weiter aus den Eckenfarben (Parameter c im Baukasten). Bei Regen werden alle Flächen nass.
    // Shadervarianten je Grafikstufe: ALM_DET 0 = nur Karten, 1 = großflächige Alterung, 2 = Moos, Flechten, Wasserläufe, Spiegelung; ALM_POM = Parallaxe (nur Ultra).
    const tuned = [];
    const variant = m => { const d = GfxCore.quality.det, pom = GfxCore.qname === 'ultra' && m.userData.pom; m.defines.ALM_DET = d; if (pom) m.defines.ALM_POM = ''; else delete m.defines.ALM_POM; m.needsUpdate = true; };
    const pbrMaterial = (name, o) => {
      const t = Tex.pbr(name), world = o.world !== false, m = Tex.weather(new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, normalScale: new THREE.Vector2(o.ns, o.ns), vertexColors: true, roughness: o.rough || 1, metalness: o.metal || 0, color: o.tint || 0xffffff }), o.snowy);
      const weatherShader = m.onBeforeCompile; m.userData.pom = !!o.pom;
      m.onBeforeCompile = sh => {
        weatherShader(sh);
        // Verankerung in Weltmetern: bricht die Wiederholung der Kachel und lässt Moos und Wasserläufe über Bauteile hinweg laufen.
        if (world) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAssetPos, vAssetN;').replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 ap = vec4(position, 1.); vec3 an = normal;
            #ifdef USE_INSTANCING
              ap = instanceMatrix*ap; an = mat3(instanceMatrix)*an;
            #endif
            vAssetPos = (modelMatrix*ap).xyz; vAssetN = mat3(modelMatrix)*an; }`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (world ? 'varying vec3 vAssetPos, vAssetN;\n' : '') + GLSL_NOISE + 'float almRough;\n')
          .replace('#include <map_fragment>', `vec2 sUv = vMapUv;
            #ifdef ALM_POM
              vec2 gx = dFdx(vMapUv), gy = dFdy(vMapUv); vec3 pN = normalize(vNormal), pV = normalize(vViewPosition); mat3 pT = getTangentFrame(-vViewPosition, pN, vMapUv);
              float pf = ${(t.d / t.m * (o.pom || 0)).toFixed(5)}*(1. - smoothstep(16., 30., vViewPosition.z));
              if (pf > 0.0003) { // Relief abtasten: Steine und Schindeln verdecken einander bei flachem Blick
                vec2 st = -vec2(dot(pV, pT[0]), dot(pV, pT[1]))/max(dot(pV, pN), 0.42)*pf/12.; float lay = 0., dh = 0., ph = 1.-textureGrad(map, sUv, gx, gy).a;
                for (int i = 0; i < 12; i++) { if (lay >= ph) break; dh = ph-lay; sUv += st; lay += 1./12.; ph = 1.-textureGrad(map, sUv, gx, gy).a; }
                float af = lay-ph; sUv -= st*clamp(af/max(af+dh, 1e-4), 0., 1.); }
              vec4 sT = textureGrad(map, sUv, gx, gy), sN = textureGrad(normalMap, sUv, gx, gy);
            #else
              vec4 sT = texture2D(map, sUv), sN = texture2D(normalMap, sUv);
            #endif
            almRough = sN.b; diffuseColor.rgb *= sT.rgb;`)
          .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.color || ''))
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness*almRough;')
          .replace('#include <normal_fragment_maps>', 'vec3 mapN = vec3(sN.rg*2.-1., 0.); mapN.z = sqrt(max(1.-dot(mapN.xy, mapN.xy), 0.04)); mapN.xy *= normalScale; normal = normalize(tbn*mapN);')
          .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(1., sN.a, 0.9)' + (name === 'timber' || name === 'wood' ? '*(1.6 - 0.6*uSnowAmt)' : '') + '; reflectedLight.directDiffuse *= mix(1., sN.a, 0.25);')
          .replace('#include <opaque_fragment>', (o.light || '') + '\n#include <opaque_fragment>');
      };
      m.customProgramCacheKey = () => 'alm-surface-v2-' + name + (o.key || ''); tuned.push(m); return m;
    };
    // Himmel, Horizont und dunkler Boden als gerechnete Umgebung – Metall und Glas spiegeln ohne Umgebungskarte. Erwartet Rau (0…1) und Farbe.
    const ENV = (f0, k) => `{ vec3 eV = normalize(vViewPosition), eR = (vec4(reflect(-eV, normal), 0.)*viewMatrix).xyz; float eB = 0.10 + roughnessFactor*0.75, eF = pow(1.-saturate(dot(normal, eV)), 5.);
        vec3 eS = mix(vec3(0.13,0.15,0.09), mix(vec3(1.35,1.3,1.22), vec3(0.72,0.86,1.08), smoothstep(0.05, 0.75, eR.y)), smoothstep(-eB, eB, eR.y - 0.06));
        vec3 eC = ${f0}; outgoingLight += uSkyRefl*eS*(eC + (max(vec3(1.-roughnessFactor), eC)-eC)*eF)*${k}; }`;
    const AGE = `
      #if ALM_DET > 0
        float age = vnoise(vAssetPos.xz*0.48 + vAssetPos.y*0.31), fleck = vnoise((vAssetPos.xz + vAssetPos.y)*9.); vec3 aN = normalize(vAssetN);
        float lum = dot(diffuseColor.rgb, vec3(0.3,0.6,0.1)); diffuseColor.rgb *= 0.84 + age*0.30 + (fleck-0.5)*0.12;
      #endif
      #if ALM_DET > 1
        float wallK = 1.-abs(aN.y), shade = clamp(0.5 - aN.z*0.5, 0., 1.), along = dot(vAssetPos.xz, vec2(-aN.z, aN.x)), broad = vnoise(vAssetPos.xz*0.13 + vAssetPos.y*0.21 + 7.);
        float run = vnoise(vec2(along*3.1, vAssetPos.y*0.33))*0.65 + vnoise(vec2(along*9.7+5., vAssetPos.y*0.7))*0.35;
      #endif`;
    const WOOD_AGE = AGE + `
      #if ALM_DET > 0
        // Wetterseite silbergrau, Sonnenseite honig- bis schwarzbraun verbrannt
        float silver = smoothstep(0.50, 0.85, age);
        #if ALM_DET > 1
          silver = clamp(smoothstep(0.42, 0.85, age*0.6 + broad*0.4)*0.6 + shade*wallK*0.30 + max(aN.y, 0.)*0.35, 0., 0.85);
          float burnt = smoothstep(0.35, 0.8, broad)*(1.-shade)*wallK; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum), 0.15)*mix(vec3(1.10,1.08,1.05), vec3(0.98,0.80,0.64), burnt*0.75);
          diffuseColor.rgb *= 1. - 0.30*smoothstep(0.55, 0.85, run)*wallK;
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, lum*vec3(1.22,1.17,1.10), silver*0.55);
      #endif`;
    const STONE_AGE = AGE + `
      #if ALM_DET > 1
        // Moos sitzt in Fugen und auf Simsen, vor allem im Schatten; dunkle Feuchte läuft darunter aus
        float damp = clamp(shade*0.55 + max(aN.y, 0.)*0.35 + broad*0.75 - 0.35, 0., 1.), joint = smoothstep(0.58, 0.30, sT.a);
        diffuseColor.rgb *= mix(vec3(1.09,1.05,0.99), vec3(0.80,0.82,0.82), smoothstep(0.35, 0.8, broad*0.6 + run*0.4*wallK));
        float mo = smoothstep(0.34, 0.62, damp*(0.45 + 0.55*fleck) + joint*0.42 - 0.22 + age*0.12)*max(joint, smoothstep(0.62, 0.95, damp)*0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.040,0.050,0.018), vec3(0.100,0.108,0.036), fleck), mo*0.72);
      #endif`;
    const ROOF_AGE = AGE + `
      #if ALM_DET > 1
        float clump = vnoise(vAssetPos.xz*2.7 + vAssetPos.y*1.3), fine = vnoise(vAssetPos.xz*31.);
        diffuseColor.rgb = mix(diffuseColor.rgb, lum*vec3(1.30,1.27,1.22), smoothstep(0.45, 0.85, broad)*0.5);                      // ausgeblichene Bahnen
        diffuseColor.rgb *= 1. - 0.22*smoothstep(0.55, 0.85, run);
        float lich = smoothstep(0.60, 0.74, fleck*0.55 + clump*0.45)*smoothstep(0.45, 0.70, fine); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25,0.27,0.20), lich*0.42);
        // Moospolster: beginnen in den Fugen unter den Schindelkanten, dicht nur in feuchten Schattenzonen
        float mk = clump*0.42 + age*0.42 + broad*0.30 + shade*0.22 + (0.5-sT.a)*0.42 + (fine-0.5)*0.20, mo = smoothstep(0.76, 0.96, mk);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.030,0.036,0.014), vec3(0.095,0.098,0.034), clamp(fine*0.6 + fleck*0.3 + (mk-0.8), 0., 1.)), mo*0.55);
      #elif ALM_DET > 0
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10,0.115,0.05), smoothstep(0.64, 0.80, age)*smoothstep(0.58, 0.76, fleck)*0.35);
      #endif`;
    const PLASTER_AGE = AGE + `
      #if ALM_DET > 1
        float dirt = smoothstep(0.42, 0.80, run)*wallK; diffuseColor.rgb *= mix(vec3(1.), vec3(0.74,0.72,0.66), dirt*0.55);
        diffuseColor.rgb *= mix(vec3(1.03,1.01,0.98), vec3(0.88,0.87,0.84), smoothstep(0.45, 0.85, broad)); diffuseColor.rgb = mix(diffuseColor.rgb, lum*vec3(0.80,0.86,0.66), smoothstep(0.55, 0.9, shade*0.6+age*0.45)*0.22);
      #endif`;
    const ROCK_AGE = AGE + `
      #if ALM_DET > 1
        float clump = vnoise(vAssetPos.xz*2.1 + vAssetPos.y*1.7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33,0.33,0.24), smoothstep(0.62, 0.78, fleck*0.5+clump*0.5)*0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.045,0.062,0.018), vec3(0.12,0.14,0.04), fleck), smoothstep(0.62, 0.80, clump*0.4 + max(aN.y, 0.)*0.30 + shade*0.15 + (0.6-sT.a)*0.4)*0.75);
      #endif`;
    // Flaum: Streiflicht in Fell, Wolle und Tuch
    const FUZZ = k => `
      #if ALM_DET > 1
        { float fz = 1.-saturate(dot(normal, normalize(vViewPosition))); outgoingLight += diffuseColor.rgb*(uSkyRefl*0.55 + reflectedLight.directDiffuse*0.6)*fz*fz*fz*${k}; }
      #endif`;
    // Metall: Eisen mit Rostanflug, Zinn und Blech mit Schlieren, Kupfer/Messing (an der Farbe erkannt) blank mit Anlauffarben
    const METAL = `
      float cu = smoothstep(1.7, 2.6, vColor.r/max(vColor.b, 0.004))*smoothstep(0.12, 0.25, vColor.r), iron = 1.-smoothstep(0.03, 0.10, vColor.g);
      #if ALM_DET > 1
        float pat = smoothstep(0.42, 0.78, almRough); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.55,1.30,1.15), cu*(1.-pat));
        vec3 tarn = 0.55 + 0.45*cos(6.283*(vec3(0.0,0.24,0.48) + almRough*2.1)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*(0.55 + tarn*0.9), cu*smoothstep(0.42, 0.75, almRough)*0.40);
        diffuseColor.rgb += iron*mix(vec3(0.022,0.023,0.026), vec3(0.075,0.034,0.014), pat*0.8);
        almRough = mix(almRough, almRough*0.62, cu);
      #else
        almRough = 0.45; diffuseColor.rgb += iron*0.018;
      #endif`;
    // Laub: beidseitig gleich beleuchtet, etwas Lichtdurchschein, bewegt sich leicht im Wind
    const leafMaterial = () => {
      const m = Tex.weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }), true), wx = m.onBeforeCompile;
      m.onBeforeCompile = sh => {
        wx(sh); sh.uniforms.uTime = GfxCore.U.uTime; sh.uniforms.uWind = GfxCore.U.uWind;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            { vec3 wp = (modelMatrix*vec4(position,1.)).xyz; float am = 0.022*uWind*clamp(position.y*0.5, 0., 1.);
              transformed += am*vec3(sin(uTime*1.9+wp.x*2.3+wp.y*1.7), 0.6*sin(uTime*2.7+wp.z*2.9), cos(uTime*1.6+wp.z*2.1+wp.y)); }`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
          .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
            #if NUM_DIR_LIGHTS > 0
            { float bl = pow(max(dot(normalize(vViewPosition), -directionalLights[0].direction), 0.), 3.); reflectedLight.directDiffuse *= 1. + bl*0.8; }
            #endif`);
      };
      m.customProgramCacheKey = () => 'alm-leaf'; return m;
    };
    // Fensterglas: leicht welliges altes Glas, spiegelt Himmel und Horizont; nachts leuchtet es ungleichmäßig warm
    const glassMaterial = () => {
      const m = new THREE.MeshStandardMaterial({ color: 0x2b383c, emissive: 0xffb04a, emissiveIntensity: 0, roughness: 0.12, metalness: 0.1 });
      m.onBeforeCompile = sh => {
        sh.uniforms.uSkyRefl = GfxCore.U.uSkyRefl;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAssetPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvAssetPos = (modelMatrix*vec4(position,1.)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAssetPos; uniform vec3 uSkyRefl;\n' + GLSL_NOISE)
          .replace('#include <normal_fragment_maps>', `
            #if ALM_DET > 1
              { vec2 gq = vec2(vAssetPos.x + vAssetPos.z, vAssetPos.y)*3.7; normal = normalize(normal + (vec3(vnoise(gq), vnoise(gq+19.), 0.5)-0.5)*0.10); }
            #endif`)
          .replace('#include <emissivemap_fragment>', `
            #if ALM_DET > 0
              totalEmissiveRadiance *= 0.55 + 0.75*vnoise(vec2(vAssetPos.x + vAssetPos.z, vAssetPos.y)*1.9);
            #endif`)
          .replace('#include <opaque_fragment>', ENV('vec3(0.07)', '0.9*(0.55 + 0.7*vnoise(vec2(eR.x*2.3 + eR.z*3.1, eR.y*5.)))') + '\n#include <opaque_fragment>');
      };
      m.customProgramCacheKey = () => 'alm-glass'; tuned.push(m); return m;
    };
    // Bewachsene Böschung: fleckige Narbe statt einer glatten grünen Fläche
    const groundMaterial = () => {
      const m = Tex.weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 2), wx = m.onBeforeCompile;
      m.onBeforeCompile = sh => {
        wx(sh); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAssetPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvAssetPos = (modelMatrix*vec4(position,1.)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAssetPos;\n' + GLSL_NOISE).replace('#include <color_fragment>', `#include <color_fragment>
          { vec2 q = vAssetPos.xz + vAssetPos.y*vec2(0.7,-0.4); float a = vnoise(q*1.7), b = vnoise(q*vec2(19.,9.)), c = vnoise(q*vec2(47.,61.)); diffuseColor.rgb *= 0.12 + 0.32*a + 0.38*b + 0.38*c; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085,0.062,0.036), smoothstep(0.62, 0.85, a*0.5 + b*0.5)*0.6); }`);
      };
      m.customProgramCacheKey = () => 'alm-ground'; return m;
    };
    // Heu und Stroh: drei Lagen wirrer Halme, im Raum des Bauteils verankert; was kleiner als ein Bildpunkt wird, blendet aus
    const hayMaterial = () => {
      const m = Tex.weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }), true), wx = m.onBeforeCompile;
      m.onBeforeCompile = sh => {
        wx(sh); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHeuP, vHeuN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeuP = position; vHeuN = normal;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHeuP, vHeuN;\n' + GLSL_NOISE + `
          float halme(vec2 q, float a, float f){ vec2 w = q + (vec2(vnoise(q*3.1 + a*7.), vnoise(q*3.1 + 9. + a*5.))-0.5)*0.22; float c = cos(a), s = sin(a); return vnoise(vec2(c*w.x + s*w.y, 0.)*5. + vec2(a*13., (c*w.y - s*w.x)*f)); }`)
          .replace('#include <color_fragment>', `#include <color_fragment>
            { vec3 n = abs(normalize(vHeuN)); vec2 q = n.y > max(n.x, n.z) ? vHeuP.xz : n.x > n.z ? vHeuP.zy : vHeuP.xy; float px = max(length(dFdx(q)), length(dFdy(q)));
              float h1 = halme(q, 0.5, 58.), h2 = halme(q, 1.9, 74.), h3 = halme(q, 2.8, 66.), s = max(h1, max(h2, h3)*0.94), k = smoothstep(0.028, 0.006, px), b = vnoise(q*2.6);
              float d = mix(0.92, 0.28 + 1.05*smoothstep(0.42, 0.95, s), k); diffuseColor.rgb *= d*(0.80 + 0.38*b); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.12,1.04,0.84), h2*k*0.6); }`);
      };
      m.customProgramCacheKey = () => 'alm-heu'; return m;
    };
    M = {
      hay: hayMaterial(),
      wood: pbrMaterial('wood', { ns: 1.0, snowy: true, color: WOOD_AGE, pom: 0.8 }), timber: pbrMaterial('timber', { ns: 0.8, snowy: true, color: WOOD_AGE }),
      stone: pbrMaterial('stone', { ns: 1.0, snowy: true, color: STONE_AGE, pom: 1 }), roof: pbrMaterial('shingle', { ns: 1.1, snowy: true, color: ROOF_AGE, pom: 0.9 }),
      plaster: pbrMaterial('plaster', { ns: 1.0, snowy: true, color: PLASTER_AGE }),
      plain: Tex.weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })),
      skin: Characters.materials().skin, hair: Characters.materials().hair, leather: Characters.materials().leather, felt: Characters.materials().felt,
      cloth: pbrMaterial('cloth', { ns: 0.6, world: false, light: FUZZ('0.5') }),
      fur: pbrMaterial('fur', { ns: 0.35, world: false, light: FUZZ('0.8') }), wool: pbrMaterial('wool', { ns: 0.6, world: false, light: FUZZ('0.9') }),
      hide: pbrMaterial('fur', { ns: 0.30, world: false, light: FUZZ('0.6'), key: '-hide' }),
      rock: pbrMaterial('rock', { ns: 1.2, tint: 0xf6f4f0, snowy: true, color: ROCK_AGE }),     // gewachsener Fels und Bruchstein ohne Mauerfugen: im Winter liegt Schnee auf Bänken und Blöcken
      ground: groundMaterial(),   // bewachsener Boden am Gebäude (Erdhügel): im Winter verschneit
      leaf: leafMaterial(),
      metal: pbrMaterial('metal', { ns: 0.6, world: false, metal: 0.85, color: METAL, light: ENV('material.specularColor', '0.72') }),
      kfvane: pbrMaterial('metal', { ns: 0.6, world: false, metal: 0.85, color: METAL, light: ENV('material.specularColor', '0.72') }),   // drehbarer Teil des Wetterhahns: gleiches Metall, eigenes Netz (62_komfort_view.js)
      window: glassMaterial(),
      fire: new THREE.MeshStandardMaterial({ color: 0x2a0d00, emissive: 0xff6a1a, emissiveIntensity: 2.6 }),
      ghostOk: new THREE.MeshBasicMaterial({ color: 0x8cff8c, transparent: true, opacity: 0.5, depthWrite: false }),
      ghostBad: new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.5, depthWrite: false }),
    };
    // Fellzeichnung liegt auf der Haut und folgt den animierten Körperteilen.
    const hideWeather = M.hide.onBeforeCompile;
    M.hide.onBeforeCompile = sh => {
      hideWeather(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHide;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHide = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHide;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float coatNoise = vnoise(vHide.xz*3.4 + vec2(vHide.y*2.7, vHide.y*1.3) + vColor.r*4.);
          float white = smoothstep(0.54, 0.59, coatNoise);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78,0.74,0.65), white);
          diffuseColor.rgb *= 0.94 + vnoise(vHide.xz*120. + vHide.y*15.)*0.06;`);
    };
    // Karten und Shadervarianten folgen der Grafikstufe; nach einem verlorenen Grafikkontext werden die Karten neu gerechnet.
    Bus.on('quality', () => { tuned.forEach(variant); Tex.bakeAll(GfxCore.qname); });
    GfxCore.renderer.domElement.addEventListener('webglcontextrestored', () => Tex.bakeAll(GfxCore.qname, true));
    return M;
  }

  // ----------------------------- Modell-Baukasten --------------------------
  const HEU = {}; for (const [a, c] of [[0xd2b45c, 0x9c8a63], [0xcdb056, 0x94825c], [0xd6ba62, 0xa39169], [0xc9ab52, 0x8d7b56], [0xb89c4a, 0x827250], [0xd2bb72, 0xa1906c], [0xbfa45a, 0x907f5b], [0xd9b45a, 0x9c8a63], [0xa8935a, 0x85754f], [0xa8955a, 0x8f7e59]]) HEU[a] = c;   // Heu und Stroh: stumpfes Beige statt Zitronengelb
  class MB {
    constructor() { this.parts = {}; this.stack = [new THREE.Matrix4()]; this.ud = { smoke: [] }; this.recs = []; }
    get top() { return this.stack[this.stack.length - 1]; }
    at(x, y, z, ry, fn) {
      const m = new THREE.Matrix4().makeRotationY(ry || 0).setPosition(x, y, z);
      this.stack.push(this.top.clone().multiply(m)); fn(); this.stack.pop(); return this;
    }
    // Puffer je Material und Detailstufe: far = nur fern, core = immer, mid = nah und mittel, fine = nur ganz nah (Zeichenbereiche siehe build, 34b_bau.js)
    buf(mat) { const p = this.parts[mat] || (this.parts[mat] = {}), t = this.tier || 'core'; return p[t] || (p[t] = { pos: [], nor: [], uv: [], col: [] }); }
    point(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.top); }
    add(mat, geo, o = {}) {
      if (mat === 'plain' && HEU[o.c] !== undefined) { o = Object.assign({}, o, { c: HEU[o.c] }); if (GfxCore.quality.det > 1) mat = 'hay'; }
      const g = geo.index ? geo.toNonIndexed() : geo;
      const m = new THREE.Matrix4().compose(new THREE.Vector3(o.x || 0, o.y || 0, o.z || 0),
        o.q || new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), new THREE.Vector3(o.sx || 1, o.sy || 1, o.sz || 1));
      // Holzfaser läuft entlang der längsten Achse des Bauteils (Pfosten, Streben, Rundhölzer), nicht quer dazu
      let fa = null; const W = this.top.clone().multiply(m);
      if (mat === 'timber' && !o.keepUV) {
        g.computeBoundingBox(); const e = W.elements, b = g.boundingBox, L = [0, 1, 2].map(i => (b.max.getComponent(i) - b.min.getComponent(i)) * Math.hypot(e[i * 4], e[i * 4 + 1], e[i * 4 + 2])), i = L.indexOf(Math.max(...L)), q = Math.hypot(e[i * 4], e[i * 4 + 1], e[i * 4 + 2]);
        if (L[i] > 1.4 * Math.max(L[(i + 1) % 3], L[(i + 2) % 3])) fa = [e[i * 4] / q, e[i * 4 + 1] / q, e[i * 4 + 2] / q];
      }
      g.applyMatrix4(W);
      const part = this.buf(mat);
      const rec = { mat, p: part, i0: part.pos.length / 3, n: g.attributes.position.count, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }; if (this.tier !== 'mid' && this.tier !== 'fine') this.recs.push(rec);
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = C(o.c === undefined ? 0xffffff : o.c), s = 0.39, gr = this.grime && mat !== 'fire' && mat !== 'window';
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
        if (x < rec.lo[0]) rec.lo[0] = x; if (y < rec.lo[1]) rec.lo[1] = y; if (z < rec.lo[2]) rec.lo[2] = z; if (x > rec.hi[0]) rec.hi[0] = x; if (y > rec.hi[1]) rec.hi[1] = y; if (z > rec.hi[2]) rec.hi[2] = z;
        // Gebäude: zum Boden hin dunkler (Spritzwasser, Schmutz, weniger Himmelslicht), oben von der Sonne gebleicht
        const k = gr ? 0.74 + 0.30 * clamp((y + 0.3) / 3.2, 0, 1) : 1;
        const tint = o.colorAt ? o.colorAt(x,y,z) : c;
        part.pos.push(x, y, z); part.nor.push(nx, ny, nz); part.col.push(tint.r * k, tint.g * k, tint.b * k);
        if (o.keepUV) part.uv.push(u.getX(i), u.getY(i));
        else if (fa) {
          const X = ny * fa[2] - nz * fa[1], Y = nz * fa[0] - nx * fa[2], Z = nx * fa[1] - ny * fa[0];
          part.uv.push((x * fa[0] + y * fa[1] + z * fa[2]) * s, (x * X + y * Y + z * Z) * s + x * 0.03 + z * 0.05);
        }
        else if (Math.abs(ny) > 0.75) part.uv.push(x * s, z * s);
        else if (Math.abs(nx) > Math.abs(nz)) part.uv.push(z * s, y * s);
        else part.uv.push(x * s, y * s);
      }
      return this;
    }
    // Quader: x/z = Mitte, y = Unterkante
    box(mat, w, h, d, x, y, z, o = {}) { if (mat === 'wood' && [w, h, d].filter(v => v < 0.32).length >= 2) mat = 'timber'; return this.add(mat, new THREE.BoxGeometry(w, h, d), Object.assign({ x, y: y + h / 2, z }, o)); }
    cyl(mat, rt, rb, h, x, y, z, o = {}) { return this.add(mat === 'wood' ? 'timber' : mat, new THREE.CylinderGeometry(rt, rb, h, o.seg || 10), Object.assign({ x, y: y + h / 2, z }, o)); }
    ball(mat, r, x, y, z, o = {}) { return this.add(mat, o.smooth ? new THREE.SphereGeometry(r, 12, 8) : new THREE.IcosahedronGeometry(r, o.detail === undefined ? 1 : o.detail), Object.assign({ x, y, z }, o)); }
    // Glatte organische Formen für Figuren; y bleibt wie bei box die Unterkante.
    soft(mat, w, h, d, x, y, z, o = {}) {
      return this.add(mat, new THREE.SphereGeometry(1, 18, 12), Object.assign({ x, y: y + h / 2, z, sx: w / 2, sy: h / 2, sz: d / 2 }, o));
    }
    // Anatomische Volumen: elliptische Querschnitte mit verschobenem Schwerpunkt.
    loft(mat, rings, x, y, z, o = {}) {
      const n = o.seg || 12, pos = [], uv = [], idx = [];
      // Zusätzliche Querschnitte glätten die Silhouette; kurze Bänder behalten gerade Kanten.
      if(rings.length>3){const source=rings, out=[];
        for(let j=0;j<source.length-1;j++)for(let k=0;k<3;k++){
          const t=k/3,a=source[Math.max(0,j-1)],b=source[j],c=source[j+1],d=source[Math.min(source.length-1,j+2)],r=[lerp(b[0],c[0],t)];
          for(let q=1;q<4;q++){const p0=a[q]||0,p1=b[q]||0,p2=c[q]||0,p3=d[q]||0,v=.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t);r[q]=q<3?Math.max(.001,v):v;}out.push(r);
        }out.push(source[source.length-1]);rings=out;
      }
      rings.forEach((r, j) => { for (let k = 0; k <= n; k++) { const a = k / n * TAU;
        pos.push(Math.cos(a) * r[1], r[0], Math.sin(a) * r[2] + (r[3] || 0)); uv.push(k / n, j / (rings.length - 1));
        if (j && k < n) { const v = j * (n + 1) + k; idx.push(v, v + 1, v - n - 1, v + 1, v - n, v - n - 1); }
      } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      // Die UV-Naht teilt die Eckpunkte, aber nicht die Oberflächennormale.
      const normals=g.attributes.normal;
      for(let j=0;j<rings.length;j++){const a=j*(n+1),b=a+n,v=new THREE.Vector3(normals.getX(a)+normals.getX(b),normals.getY(a)+normals.getY(b),normals.getZ(a)+normals.getZ(b)).normalize();normals.setXYZ(a,v.x,v.y,v.z);normals.setXYZ(b,v.x,v.y,v.z);}
      return this.add(mat, g, Object.assign({ x, y, z }, o));
    }
    limb(mat, from, to, r0, r1, o = {}) {
      const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      const c = a.add(b).multiplyScalar(0.5);
      return this.add(mat, new THREE.CylinderGeometry(r1, r0, d.length(), 10), Object.assign({ x: c.x, y: c.y, z: c.z, q }, o));
    }
    curve(mat, points, radii, o = {}) {
      const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), steps = Math.max(8, points.length * 4), sides = 6;
      const g = new THREE.TubeGeometry(path, steps, 1, sides, false), p = g.attributes.position;
      for (let j = 0; j <= steps; j++) { const t = j / steps, c = path.getPointAt(t), f = t * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(f)), r = lerp(radii[k], radii[k + 1], f - k);
        for (let i = 0; i <= sides; i++) { const v = j * (sides + 1) + i; p.setXYZ(v, c.x + (p.getX(v) - c.x) * r, c.y + (p.getY(v) - c.y) * r, c.z + (p.getZ(v) - c.z) * r); }
      }
      g.computeVertexNormals(); return this.add(mat, g, o);
    }
    hoof(x, y, z, w, h, d, color = 0x39362f) {
      for (const side of [-1, 1]) this.soft('plain', w * 0.46, h, d, x + side * w * 0.255, y, z, { c: color });
    }
    eye(x, y, z, side, scale = 1, iris = 0x332b20) {
      this.soft('plain', 0.018 * scale, 0.045 * scale, 0.065 * scale, x, y, z, { c: 0x29251f, ry: side * 0.25 });
      this.soft('plain', 0.021 * scale, 0.028 * scale, 0.038 * scale, x + side * 0.008 * scale, y + 0.006 * scale, z + 0.008 * scale, { c: iris });
      this.ball('plain', 0.006 * scale, x + side * 0.019 * scale, y + 0.026 * scale, z + 0.018 * scale, { c: 0xe7ddc5, smooth: true });
    }
    // Hängegeranien: runde Blätter und Blütendolden aus einzelnen Blütenblättern, alles flache Karten im Laubmaterial
    blossoms(x, y, z, width, color, seed) { Bau.geranien(this, x, y, z, width, color, seed); }
    // Balken zwischen zwei Punkten
    beam(mat, a, b, t, o = {}) {
      const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va), len = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      const mid = va.add(vb).multiplyScalar(0.5);
      return this.add(mat === 'wood' ? 'timber' : mat, new THREE.BoxGeometry(t, len, o.t2 || t), Object.assign({ x: mid.x, y: mid.y, z: mid.z, q }, o));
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
        this.box('timber', 0.26, 0.2, d + 0.16, 0, h + 0.12, 0, { c: o.ridge || 0x675747 });
        // Sichtbare Stirnbretter und Sparren geben dem Dach eine echte Silhouette.
        for (const sign of [-1, 1]) {
          for (const end of [-1, 1]) this.beam('timber', [0, h + 0.08, end * (d / 2 + 0.035)], [sign * w / 2, 0.04, end * (d / 2 + 0.035)], 0.14, { c: 0x79614b, t2: 0.16 });
          this.box('timber', 0.13, 0.19, d + 0.12, sign * w / 2, -0.07, 0, { c: 0x574839 });
          const nr = Math.max(2, Math.ceil(d / 1.25));
          for (let i = 0; i <= nr; i++) { const z = -d / 2 + i * d / nr;
            this.beam('timber', [sign * (w / 2 - 0.7), h * 1.4 / w - 0.16, z], [sign * (w / 2 + 0.06), -0.16, z], 0.12, { c: 0x685340 }); }
          // Dünne Überlappungskanten, in ein Mesh gebacken; keine Einzelobjekte pro Schindel.
          const rows = Math.max(2, Math.floor(L / 0.4));
          for (let row = 1; row < rows; row++) { const t = row / rows, xx = sign * w / 2 * t, yy = h * (1 - t) + th * 0.3 + th / (2 * Math.cos(ang)) + 0.025;
            this.box('roof', 0.055, 0.035, d, xx, yy, 0, { c: o.c || 0x6a5f55, rz: -sign * ang }); }
        }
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
      // Zimmermannsarbeit: Eckständer, Fußschwelle, Giebelbinder und Holznägel.
      for (const sx of [-1, 1]) {
        this.box('timber', 0.24, 0.24, d + ov * 2 - 0.2, sx * (w / 2 - 0.1), y + h - 0.16, 0, { c: 0x584635 });
        for (const sz of [-1, 1]) {
          this.box('timber', 0.22, h, 0.22, sx * (w / 2 - 0.07), y, sz * (d / 2 - 0.07), { c: 0x66513d });
          this.beam('timber', [sx * (w / 2 - 0.1), y + h - 0.65, sz * (d / 2 + 0.04)], [sx * (w / 2 - 0.65), y + h - 0.1, sz * (d / 2 + 0.04)], 0.12, { c: 0x796048 });
        }
      }
      for (const sz of [-1, 1]) {
        const z = sz * (d / 2 + 0.035);
        this.box('timber', w, 0.16, 0.13, 0, y + 0.04, z, { c: 0x594634 });
        this.box('timber', w, 0.16, 0.13, 0, y + h - 0.1, z, { c: 0x715b43 });
        this.beam('timber', [-w / 2, y + h, z], [0, y + h + pitch - 0.06, z], 0.12, { c: 0x806a50 });
        this.beam('timber', [w / 2, y + h, z], [0, y + h + pitch - 0.06, z], 0.12, { c: 0x806a50 });
      }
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
        this.box('stone', w + 0.32, 0.10, 0.27, 0, -0.13, 0.10, { c: 0xc3b9a2 });
        this.box('timber', w + 0.25, 0.09, 0.16, 0, h + 0.07, 0.06, { c: o.frame || 0xd5cab1 });
        if (o.shutter) for (const side of [-1, 1]) {
          const sx = side * (w * 0.75 + 0.1), sw = w / 2;
          this.box('timber', sw, h + 0.1, 0.07, sx, -0.05, 0.05, { c: o.shutter });
          for (let k = 1; k < 5; k++) this.box('timber', sw - 0.04, 0.045, 0.045, sx, k * h / 5, 0.10, { c: o.shutter, rx: -0.2 });
          for (const yy of [0.08, h - 0.1]) this.box('metal', sw * 0.7, 0.035, 0.025, sx - side * sw * 0.08, yy, 0.13, { c: 0x49483e });
        }
        if (o.flowers) {
          this.box('timber', w + 0.3, 0.2, 0.3, 0, -0.34, 0.2, { c: 0x68513b });
          this.box('plain', w + 0.22, 0.025, 0.22, 0, -0.15, 0.2, { c: 0x302a1c });
          this.blossoms(0, -0.06, 0.22, w + 0.12, o.flowers, Math.floor((x + 9) * 31 + z * 7 + y * 3));
        }
      });
    }
    door(x, y, z, ry, o = {}) {
      const w = o.w || 1.0, h = o.h || 1.9;
      this.at(x, y, z, ry, () => {
        this.box('wood', w + 0.24, h + 0.14, 0.12, 0, 0, 0.02, { c: 0x3b2a1c });
        this.box('wood', w, h, 0.08, 0, 0, 0.08, { c: o.c || 0x5c3d24 });
        this.box('metal', 0.07, 0.07, 0.08, w * 0.32, h * 0.5, 0.13, { c: 0x2a2a2c });
        for (let i = 1; i < 5; i++) this.box('timber', 0.015, h - 0.08, 0.015, -w / 2 + w * i / 5, 0.04, 0.13, { c: 0x3e3024 });
        for (const yy of [0.25, h - 0.28]) {
          this.box('metal', w * 0.75, 0.065, 0.035, -w * 0.06, yy, 0.15, { c: 0x41413a });
          for (const xx of [-0.32, 0.22]) this.ball('metal', 0.027, w * xx, yy + 0.03, 0.18, { c: 0x8c8269, detail: 0 });
        }
        this.box('stone', w + 0.3, 0.09, 0.34, 0, -0.04, 0.1, { c: 0xa39a86 });
        if (o.cross) { this.beam('wood', [-w / 2, 0.1, 0.13], [w / 2, h - 0.1, 0.13], 0.1, { c: 0x3b2a1c, t2: 0.04 }); this.beam('wood', [w / 2, 0.1, 0.13], [-w / 2, h - 0.1, 0.13], 0.1, { c: 0x3b2a1c, t2: 0.04 }); }
      });
    }
    chimney(x, y, z, h, o = {}) {
      this.box('stone', 0.62, h, 0.62, x, y, z, { c: 0xa49e94 }); this.box('stone', 0.8, 0.14, 0.8, x, y + h, z, { c: 0x918a7c }); this.box('plain', 0.43, 0.015, 0.43, x, y + h + 0.145, z, { c: 0x272621 });
      this.ud.smoke.push(this.point(x, y + h + 0.25, z).toArray().concat(o.rate || 1));
    }
    balcony(w, y, z, o = {}) {
      this.box('wood', w, 0.12, 1.0, 0, y, z + 0.45, { c: 0x5a3e28 });
      this.box('wood', w, 0.09, 0.09, 0, y + 0.85, z + 0.92, { c: 0x4a3323 });
      for (let i = 0; i <= Math.round(w / 0.32); i++) this.box('wood', 0.09, 0.8, 0.05, -w / 2 + i * (w / Math.round(w / 0.32)), y + 0.1, z + 0.92, { c: 0x6b4a2f });
      if (o.flowers) {
        const n = Math.max(1, Math.floor(w / 2.2)), pw = Math.min(1.7, w / n - 0.3);
        for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * w / n;
          this.box('timber', pw, 0.23, 0.28, x, y + 0.65, z + 1.0, { c: 0x68513b });
          this.box('plain', pw - 0.08, 0.025, 0.2, x, y + 0.88, z + 1.0, { c: 0x302a1c });
          this.blossoms(x, y + 0.98, z + 1.0, pw, o.flowers, 7 + i * 19);
        }
      }
      for (const x of [-w * 0.36, w * 0.36]) this.beam('timber', [x, y - 0.42, z + 0.02], [x, y - 0.03, z + 0.85], 0.12, { c: 0x6b5440 });
    }
    woodpile(x, y, z, ry, n, len) {
      this.at(x, y, z, ry, () => {
        const r = mulberry32(n * 13);
        for (let row = 0; row < 4; row++) for (let i = 0; i < n - row % 2; i++)
          this.cyl('wood', 0.13, 0.13, len, (i - n / 2 + 0.5 + (row % 2) * 0.5) * 0.27, 0.13 + row * 0.24 - len / 2, 0, { rx: Math.PI / 2, seg: 6, c: r() < 0.5 ? 0x8a6a48 : 0x6b4c30, y: 0.13 + row * 0.24 });
      });
    }
    barrel(x, y, z, s = 1) {
      const profile = [[0, 0], [0.27, 0], [0.31, 0.1], [0.35, 0.38], [0.31, 0.67], [0.27, 0.75], [0, 0.75]].map(p => new THREE.Vector2(p[0] * s, p[1] * s));
      this.add('timber', new THREE.LatheGeometry(profile, 14), { x, y, z, c: 0x96744d });
      for (const yy of [0.12, 0.6]) this.cyl('metal', 0.325 * s, 0.325 * s, 0.045 * s, x, y + yy * s, z, { c: 0x555449, seg: 14 });
      this.cyl('timber', 0.26 * s, 0.26 * s, 0.025 * s, x, y + 0.75 * s, z, { c: 0xab8960, seg: 14 });
    }
    milkcan(x, y, z) { this.cyl('metal', 0.16, 0.19, 0.5, x, y, z, { c: 0xb9bcc0 }); this.cyl('metal', 0.09, 0.16, 0.14, x, y + 0.5, z, { c: 0xb9bcc0 }); this.cyl('metal', 0.11, 0.11, 0.04, x, y + 0.64, z, { c: 0x9a9da2 }); }
    base(w, d, h) { this.box('stone', w, 2.6 + h, d, 0, -2.6, 0, { c: 0x9c978d }); }
    build(cast = true) {
      const g = new THREE.Group();
      for (const k in this.parts) {
        const T = ['far', 'core', 'mid', 'fine'].map(t => this.parts[k][t]), geo = new THREE.BufferGeometry(), p = {};
        if (!T[0] && !T[2] && !T[3]) Object.assign(p, T[1]);
        else for (const a of ['pos', 'nor', 'uv', 'col']) { const w = a === 'uv' ? 2 : 3, f = new Float32Array(T.reduce((n, t) => n + (t ? t.pos.length / 3 * w : 0), 0)); let i = 0; for (const t of T) if (t) { f.set(t[a], i); i += t[a].length; } p[a] = f; }
        geo.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
        const mesh = new THREE.Mesh(geo, M[k.split('#')[0]]); mesh.castShadow = cast; mesh.receiveShadow = true; g.add(mesh);
        if (this.det) Bau.mesh(mesh, T.map(t => t ? t.pos.length / 3 : 0));
        if (k.endsWith('#fix')) mesh.userData.fix = 1;       // Stützmauer: wird beim Hochziehen des Rohbaus nicht mitgestaucht
      }
      g.userData = this.ud; return g;
    }
    // ---- Hanglage: nichts darf schweben -------------------------------------------------------------------------------
    // Ein Gebäude steht auf der Höhe seiner höchsten Grundriss-Ecke; hAt(x, z) ist das Gelände darunter (≤ 0 an der Talseite).
    // settle() sorgt nach dem Modellieren zentral dafür, dass alles Bodenkontakt hat – auch bei Modellen der Module:
    //  • geschlossene Gebäude, deren Modell hAt nicht selbst benutzt: eine Stützmauer (Terrasse) unter allem, was am Boden steht;
    //  • offene Gebäude und Modelle, die sich selbst ans Gelände legen: Teile ohne Halt werden nach unten bis zum Boden verlängert.
    static support(recs, groundAt, tol = 0.15) {
      const ok = recs.map(r => { let g = -1e9; for (const [x, z] of [[r.lo[0], r.lo[2]], [r.hi[0], r.lo[2]], [r.lo[0], r.hi[2]], [r.hi[0], r.hi[2]], [(r.lo[0] + r.hi[0]) / 2, (r.lo[2] + r.hi[2]) / 2]]) g = Math.max(g, groundAt(x, z)); return r.lo[1] <= g + 0.25; });
      const touch = (a, b) => a.lo[0] <= b.hi[0] + tol && a.hi[0] >= b.lo[0] - tol && a.lo[1] <= b.hi[1] + tol && a.hi[1] >= b.lo[1] - tol && a.lo[2] <= b.hi[2] + tol && a.hi[2] >= b.lo[2] - tol;
      const spread = () => { for (let ch = true; ch;) { ch = false; for (let i = 0; i < recs.length; i++) if (!ok[i]) for (let j = 0; j < recs.length; j++) if (ok[j] && touch(recs[i], recs[j])) { ok[i] = ch = true; break; } } };
      spread(); return { ok, spread };
    }
    settle(hAt, o = {}) {
      const R = this.recs, low = R.filter(r => r.lo[1] <= 0.35 && r.hi[1] > -3.5); if (!low.length) return;
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      const grow = (ax, az, bx, bz) => { x0 = Math.min(x0, ax); x1 = Math.max(x1, bx); z0 = Math.min(z0, az); z1 = Math.max(z1, bz); };
      for (const r of low) grow(r.lo[0], r.lo[2], r.hi[0], r.hi[2]);
      for (const q of o.pads || []) grow(q[0], q[1], q[2], q[3]);
      x0 -= 0.25; x1 += 0.25; z0 -= 0.25; z1 += 0.25;
      let lo = 0; const nx = Math.ceil((x1 - x0) / 1.2), nz = Math.ceil((z1 - z0) / 1.2);
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) lo = Math.min(lo, hAt(lerp(x0, x1, i / nx), lerp(z0, z1, j / nz)));
      if (lo > -0.14) return;                                    // ebener Bauplatz: nichts zu tun
      if (o.terrace) {
        if (this.det) { this.bank(hAt, x0, x1, z0, z1, -0.07, lo); this.terrace = { x0, x1, z0, z1, top: -0.03 }; return; }
        const bot = lo - 0.5, top = -0.07;
        this.stack.push(new THREE.Matrix4());
        this.box('stone#fix', x1 - x0, top - bot, z1 - z0, (x0 + x1) / 2, bot, (z0 + z1) / 2, { c: 0x8f8a80 });
        this.box('stone#fix', x1 - x0 - 0.1, 0.05, z1 - z0 - 0.1, (x0 + x1) / 2, top - 0.01, (z0 + z1) / 2, { c: 0x5a4d40 });
        this.stack.pop();
        this.terrace = { x0, x1, z0, z1, top: top + 0.04 };
        return;
      }
      const S = MB.support(R, hAt), ok = S.ok;
      R.map((r, i) => i).filter(i => !ok[i] && R[i].lo[1] <= 0.6).sort((a, b) => R[a].lo[1] - R[b].lo[1]).forEach(i => {
        if (ok[i]) return;
        const r = R[i], yb = r.lo[1] + 0.08;
        for (const { p: { pos: P }, i0, n } of [r].concat(r.alt || [])) for (let k = i0; k < i0 + n; k++) if (P[k * 3 + 1] <= yb) { P[k * 3 + 1] = Math.min(P[k * 3 + 1], hAt(P[k * 3], P[k * 3 + 2]) - 0.12); r.lo[1] = Math.min(r.lo[1], P[k * 3 + 1]); }
        ok[i] = true; S.spread();
      });
    }
    // Prüfung: Teile ohne Bodenkontakt und ohne Auflage auf einem gestützten Teil → [{ mat, x, y, z, gap }]
    floating(hAt, extra = []) {
      const R = this.recs.concat(extra), t = this.terrace;
      const gAt = (x, z) => { const g = hAt(x, z); return t && x >= t.x0 && x <= t.x1 && z >= t.z0 && z <= t.z1 ? Math.max(g, t.top) : g; };
      const ok = MB.support(R, gAt).ok, out = [];
      R.forEach((r, i) => { if (!ok[i]) { const x = (r.lo[0] + r.hi[0]) / 2, z = (r.lo[2] + r.hi[2]) / 2; out.push({ mat: r.mat, x: +x.toFixed(2), y: +r.lo[1].toFixed(2), z: +z.toFixed(2), gap: +(r.lo[1] - gAt(x, z)).toFixed(2) }); } });
      return out;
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
      b.balcony(5.6, 3.08, 3.7, {});
      almStufen(b);
      b.chimney(2.6, r.roofAt(2.6) - 0.5, -1.5, 1.7, { rate: 0.7 });
      b.woodpile(-4.95, 0.9, 1.2, Math.PI / 2, 7, 0.5);
      // Lagerplatz: Fässer, Kisten, Milchkannen
      b.barrel(-3.9, 0, 4.7); b.barrel(-4.6, 0, 4.9, 0.85); b.box('wood', 0.8, 0.6, 0.8, -3.2, 0, 5.1, { c: 0x8a6a45, ry: 0.3 }); b.box('wood', 0.7, 0.5, 0.7, -3.3, 0.6, 5.05, { c: 0x77583a, ry: -0.2 });
      b.milkcan(3.6, 0, 4.6); b.milkcan(4.05, 0, 4.85); almLeben(b, 3.7);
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
      b.cyl('window', 0.36, 0.36, 0.08, 0, 0, d / 2 + 0.03, { rx: Math.PI / 2, y: 4.3, seg: 12 }); b.rosette(0, 4.3, d / 2, 0.36);
      for (const s of [-1, 1]) for (const z of [-1.2, 0.8]) { b.box('window', 0.08, 1.4, 0.5, s * (w / 2 + 0.01), 1.6, z); b.cyl('window', 0.25, 0.25, 0.08, s * (w / 2 + 0.01), 0, z, { rz: Math.PI / 2, y: 3.0, seg: 10 }); b.kirchenfenster(s * w / 2, 1.6, z, s * Math.PI / 2, 0.5, 1.4); }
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
      b.balcony(3.7, 2.74, 2.5, { flowers: 0xd12a2a });
      b.chimney(1.6, r.roofAt(1.6) - 0.45, -1.0, 1.5, { rate: 1 });
      b.stones(5, 6, 5, r.roofAt, 5);
      b.box('stone', 1.6, 0.35, 0.9, -1.4, 0.35, 3.0, { c: 0x8f8a80 }); b.box('stone', 1.9, 0.35, 0.7, -1.4, 0, 3.6, { c: 0x8f8a80 });
      b.box('wood', 1.6, 0.08, 0.4, 1.4, 1.15, 2.8, { c: 0x5a3e28 }); b.box('wood', 0.1, 0.45, 0.4, 0.75, 0.7, 2.8, { c: 0x4a3323 }); b.box('wood', 0.1, 0.45, 0.4, 2.05, 0.7, 2.8, { c: 0x4a3323 });
      b.woodpile(-3.35, 0.7, -0.6, Math.PI / 2, 6, 0.5); b.wandlaterne(-0.65, 1.95, 2.55, 0); b.geraet(-2.75, 0.7, 2.52, 'rechen');
    },
    weide(b, hAt) {
      const W = 18, D = 14, pts = [], hx = W / 2 - 0.4, hz = D / 2 - 0.4;
      const side = (x0, z0, x1, z1, n) => { for (let i = 0; i < n; i++) pts.push([lerp(x0, x1, i / n), lerp(z0, z1, i / n)]); };
      side(-hx, hz, -hx, -hz, 6); side(-hx, -hz, hx, -hz, 8); side(hx, -hz, hx, hz, 6); side(hx, hz, 1.6, hz, 3); pts.push([1.6, hz], null, [-1.6, hz]); side(-1.6, hz, -hx, hz, 3); pts.push([-hx, hz]);
      b.fence(pts, hAt, { h: 1.5, sink: 0.25, rails: [0.5, 0.95], r0: 0.09, r1: 0.11, t: 0.1, t2: 0.06, c: 0x6f553c, cu: 0x7d6044, cp: 0x6b5138 });
      // offenes Gatter
      const gy = hAt(-1.6, hz);
      b.at(-1.6, gy, hz, -1.9, () => { for (const hh of [0.4, 0.7, 1.0]) b.box('wood', 2.6, 0.08, 0.05, 1.3, hh, 0, { c: 0x7d6044 }); b.beam('wood', [0.1, 0.4, 0], [2.5, 1.0, 0], 0.07, { c: 0x6f553c, t2: 0.05 }); b.box('wood', 0.09, 0.8, 0.07, 2.55, 0.3, 0, { c: 0x6b5138 }); });
      // Tränke und Salzleckstein
      const ty = hAt(5.5, -3.5);
      // Der Trog liegt satt auf zwei breiten Schwellen, die in den Boden reichen (auch am Hang kein Spalt darunter), mit hellem Rand um das
      // Wasser: aus flachem Blickwinkel stand er sonst als dunkler Kasten mit blauer Fläche „in der Luft“ – über allem, was davor vorbeilief.
      // Die Wasserfläche nimmt im Winter Schnee an ('ground'): sonst bliebe ein kräftig blauer Fleck im Schneebild.
      b.at(5.5, ty, -3.5, 0.3, () => { if (b.det) { b.pair(() => b.box('wood', 2.6, 0.5, 0.8, 0, 0.02, 0, { c: 0x5a4330 }), () => { b.trog(2.7, 0.55, 0.85, 0x7a6148, 'wasser'); for (const x of [-1.05, 1.05]) b.box('wood', 0.2, 0.55, 1.0, x, -0.5, 0, { c: 0x4a3524 }); b.cyl('wood', 0.09, 0.11, 1.75, 1.75, -0.4, 0, { c: 0x6b5138, seg: 7 }); b.beam('wood', [1.75, 1.1, 0], [1.12, 0.98, 0], 0.09, { c: 0x5a4330 }); b.box('water', 0.03, 0.5, 0.03, 1.13, 0.46, 0, {}); }); return; } b.box('wood', 2.6, 0.5, 0.8, 0, 0.02, 0, { c: 0x5a4330 }); b.box('wood', 2.7, 0.07, 0.9, 0, 0.47, 0, { c: 0x7d6044 }); b.box('ground', 2.4, 0.06, 0.6, 0, 0.5, 0, { c: 0x4d7f94 }); for (const x of [-1.05, 1.05]) b.box('wood', 0.28, 0.6, 1.0, x, -0.45, 0, { c: 0x4a3524 }); });
      const sy = hAt(-5.5, 2.5);
      b.cyl('wood', 0.1, 0.1, 0.9, -5.5, sy - 0.2, 2.5, { c: 0x5a4330, seg: 6 }); if (b.det) b.pair(() => b.box('plain', 0.3, 0.25, 0.3, -5.5, sy + 0.7, 2.5, { c: 0xc9bdb0 }), () => {      // Pfosten mit Holzteller, darauf ein ausgeleckter, rötlich geäderter Salzstein
        b.cyl('wood', 0.24, 0.22, 0.05, -5.5, sy + 0.69, 2.5, { c: 0x6b5138, seg: 10 }); const g = new THREE.IcosahedronGeometry(0.19, 3), p = g.attributes.position, t = new THREE.Color(), A = C(0xc4b4a6), D = C(0xa67f70);
        for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 0.19, y = p.getY(i) / 0.19, z = p.getZ(i) / 0.19, f = 1 - 0.22 * Math.exp(-((x - 0.7) ** 2 + (y - 0.45) ** 2) * 5) - 0.18 * Math.exp(-((z + 0.6) ** 2 + (y - 0.6) ** 2) * 6) + 0.05 * Math.sin(x * 5 + z * 4) + 0.03 * Math.sin(y * 11 + x * 3); p.setXYZ(i, x * 0.2 * f, Math.max(y, -0.75) * 0.17 * f, z * 0.175 * f); } g.computeVertexNormals();
        b.add('plain', g, { x: -5.5, y: sy + 0.86, z: 2.5, ry: 0.6, colorAt: (x, y, z) => t.copy(A).lerp(D, smooth(0.2, 0.9, Math.sin(y * 46 + x * 9 + z * 7)) * 0.55) });
      }); else b.box('plain', 0.3, 0.25, 0.3, -5.5, sy + 0.7, 2.5, { c: 0xc9bdb0 });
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
      if (b.det) b.pair(() => b.box('wood', 2.2, 0.45, 0.7, 3.6, 0, 3.9, { c: 0x5a4330 }), () => b.at(3.6, 0, 3.9, 0, () => b.trog(2.2, 0.48, 0.7, 0x6f5842, 'wasser'))); else b.box('wood', 2.2, 0.45, 0.7, 3.6, 0, 3.9, { c: 0x5a4330 });
      b.geraet(-2.35, 0.0, 3.3, 'schaufel'); b.geraet(2.1, 0, 3.3, 'rechen');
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
      for (const x of [1.65, 2.3]) b.cyl('plain', 0.24, 0.24, 0.15, x, 1.22, 1.3, { c: 0xf0dc8a, seg: 12 }); b.butterfass(-1.2, 0.25, 1.25);
    },
    kaesekeller(b) {
      // Erdhügel mit Steinfront
      b.ball('ground', 3.4, 0, -0.2, -0.85, { sy: 0.62, sz: 0.93, c: 0x4c6029, detail: b.det ? 4 : 2 }); wiese(b, 3.4, -0.2, -0.85, 0.62, 0.93);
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
        b.cyl('metal', 0.5, 0.42, 0.55, 0, 0.8, 0, { c: 0x2c2c30, seg: 12 }); b.cyl('plain', 0.45, 0.45, 0.02, 0, 1.345, 0, { c: 0x35163c, seg: 18 });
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
  // Gras auf dem Erdhügel des Käsekellers
  function wiese(b, R, y, z, sy, sz) { b.nur(() => { const r = mulberry32(17); for (let i = 0; i < 150; i++) { const a = r() * TAU, u = 0.12 + r() * 0.88, q = Math.sqrt(1 - u * u); if (z + Math.sin(a) * q * R * sz > 1.7) continue; b.tuft(Math.cos(a) * q * R, y + u * R * sy - 0.05, z + Math.sin(a) * q * R * sz, 0.2 + r() * 0.24, 6); } }); }
  const LOOKS = {};   // zusätzliche Figuren-Aussehen: LOOKS.name = rnd => ({ shirt, vest, pants, hair, sock, hat, beard, cape })

  // ----------------------------- Ausbaustufen ------------------------------
  // LV.typ = [Modell der 1. Ausbaustufe, Modell der 2. …] – gleiche Signatur wie B.typ, gleicher Grundriss wie das Grundgebäude.
  // Mehrstöckiges Haus: Sockel, gemauertes Erdgeschoss, Blockbau darüber, Dach. Liefert die Maße für Fenster, Balkone, Kamine.
  function haus(b, o) {
    const { w, d, base = 0.6, g = 2.3, u = 2.2, pitch = 1.8, ov = 1.0, sock = 0.4, gm = 'plaster', gc = 0xece5d6, wc, rc, gcol } = o;
    b.base(w + sock, d + sock, base);
    b.box(gm, w, g, d, 0, base, 0, { c: gc });
    const r = b.house({ w: w + 0.14, d: d + 0.14, h: u, y: base + g, pitch, ov, wc, rc, gc: gcol });
    b.box('wood', w + 0.34, 0.2, d + 0.34, 0, base + g - 0.1, 0, { c: 0x4a3524 });        // Gurtbalken zwischen den Geschossen
    return Object.assign(r, { G: base, U: base + g, F: d / 2 + 0.08, X: w / 2 + 0.08 });
  }
  // Balkon an einer Seitenwand (sx = ±1)
  const sideBalcony = (b, sx, len, y, x, o) => b.at(0, 0, 0, sx * Math.PI / 2, () => b.balcony(len, y, x, o));
  // Laube: Pfosten, die den Balkon tragen
  const porch = (b, w, y0, y1, z, n, c = 0x4a3524) => { for (let i = 0; i < n; i++) b.box('wood', 0.2, y1 - y0, 0.2, -w / 2 + 0.1 + i * (w - 0.2) / (n - 1), y0, z, { c }); };
  // Glockentürmchen auf dem First
  function turret(b, x, y, z) {
    b.box('wood', 1.0, 0.5, 1.0, x, y - 0.2, z, { c: 0x5a4330 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', 0.14, 1.15, 0.14, x + sx * 0.4, y + 0.3, z + sz * 0.4, { c: 0x4a3524 });
    b.box('wood', 1.05, 0.12, 1.05, x, y + 1.4, z, { c: 0x4a3524 });
    b.add('roof', new THREE.ConeGeometry(0.95, 1.5, 4), { x, y: y + 2.25, z, ry: Math.PI / 4, c: 0x5a5148 });
    b.box('metal', 0.04, 0.3, 0.04, x, y + 1.1, z, { c: 0x2a2a2c }); b.cyl('metal', 0.13, 0.3, 0.42, x, y + 0.7, z, { c: 0xc9a23a, seg: 10 });
    b.box('metal', 0.05, 0.7, 0.05, x, y + 3.0, z, { c: 0xd8b24a }); b.ball('metal', 0.1, x, y + 3.75, z, { c: 0xd8b24a, detail: 1 });
  }
  const LV = {
    wohnhuette: [
      b => {   // Wohnhaus: gemauertes Erdgeschoss, Obergeschoss im Blockbau, Balkon mit Geranien
        const r = haus(b, { w: 6.2, d: 5.0, base: 0.6, g: 2.2, u: 2.0, pitch: 1.7, ov: 1.0, wc: 0x8a5d38, rc: 0x66594e, gcol: 0x7c5231 }), S = { shutter: 0x2f6b3f }, SF = { shutter: 0x2f6b3f, flowers: 0xd12a2a };
        b.door(-1.4, r.G, r.F, 0); b.window(1.3, r.G + 0.95, r.F, 0, SF);
        for (const x of [-1.6, 1.6]) b.window(x, r.U + 0.8, r.F + 0.02, 0, S);
        b.window(0, r.top + 0.3, r.F + 0.04, 0, { w: 0.6, h: 0.6, shutter: 0x2f6b3f });
        for (const sx of [-1, 1]) { b.window(sx * r.X, r.G + 0.95, 0.4 * sx, sx * Math.PI / 2, S); b.window(sx * r.X, r.U + 0.8, -0.3 * sx, sx * Math.PI / 2, SF); }
        b.window(-1.9, r.G + 0.95, -r.F, Math.PI, S); b.window(-1.2, r.U + 0.8, -r.F, Math.PI, S);   // rechts hinten bleibt die Wand frei für den Einbau
        b.balcony(5.6, r.U - 0.05, 2.5, { flowers: 0xd12a2a });
        b.chimney(1.6, r.roofAt(1.6) - 0.45, -1.0, 1.6, { rate: 1 });
        b.stones(5, 6, 5, r.roofAt, 5);
        b.box('stone', 1.6, 0.3, 0.9, -1.4, 0.3, 3.0, { c: 0x8f8a80 }); b.box('stone', 1.9, 0.3, 0.7, -1.4, 0, 3.6, { c: 0x8f8a80 });
        b.box('wood', 1.6, 0.08, 0.4, 1.4, 1.05, 2.8, { c: 0x5a3e28 }); b.box('wood', 0.1, 0.45, 0.4, 0.75, 0.6, 2.8, { c: 0x4a3323 }); b.box('wood', 0.1, 0.45, 0.4, 2.05, 0.6, 2.8, { c: 0x4a3323 });
        b.woodpile(-3.4, 0.6, -0.6, Math.PI / 2, 7, 0.5); b.wandlaterne(-0.6, 1.95, 2.58, 0); b.geraet(-2.75, 0.6, 2.56, 'schaufel');
      },
      b => {   // Großes Wohnhaus: zwei volle Geschosse und Dachstube, umlaufender Balkon auf Laubenpfosten, Giebelbalkon, zwei Kamine
        const r = haus(b, { w: 6.2, d: 5.0, base: 0.6, g: 2.3, u: 2.5, pitch: 2.1, ov: 1.2, wc: 0x86593a, rc: 0x5f554b, gcol: 0x77502f }), S = { shutter: 0x2f6b3f }, SF = { shutter: 0x2f6b3f, flowers: 0xd12a2a };
        b.door(-1.4, r.G, r.F, 0, { c: 0x4f6b4a }); b.window(1.3, r.G + 0.95, r.F, 0, SF);
        for (const x of [-1.9, 0, 1.9]) b.window(x, r.U + 0.95, r.F + 0.02, 0, { w: 0.7, h: 0.85, shutter: 0x2f6b3f });
        b.window(0, r.top + 0.5, r.F + 0.04, 0, { w: 0.7, h: 0.75, shutter: 0x2f6b3f });
        for (const sx of [-1, 1]) { b.window(sx * r.X, r.G + 0.95, 0.5 * sx, sx * Math.PI / 2, S); for (const z of [-1.2, 1.1]) b.window(sx * r.X, r.U + 0.95, z, sx * Math.PI / 2, { w: 0.7, h: 0.85, shutter: 0x2f6b3f }); }
        b.window(0.15, r.U + 0.95, -r.F, Math.PI, { w: 0.7, h: 0.85 });   // die Rückwand im Erdgeschoss gehört den beiden Einbauten
        b.balcony(6.4, r.U - 0.05, 2.5, { flowers: 0xd12a2a });
        for (const sx of [-1, 1]) sideBalcony(b, sx, 4.2, r.U - 0.05, 3.1, { flowers: 0xd12a2a });
        porch(b, 6.3, 0, r.U - 0.05, 3.4, 4);
        b.balcony(2.6, r.top + 0.05, 2.55, { flowers: 0xf2c230 });
        b.chimney(1.7, r.roofAt(1.7) - 0.45, -1.0, 1.8, { rate: 1 }); b.chimney(-1.6, r.roofAt(-1.6) - 0.45, 0.6, 1.5, { rate: 0.7 });
        b.stones(6, 6, 5, r.roofAt, 5);
        b.box('stone', 1.6, 0.3, 0.9, -1.4, 0.3, 3.0, { c: 0x8f8a80 }); b.box('stone', 1.9, 0.3, 0.7, -1.4, 0, 3.75, { c: 0x8f8a80 });
        b.box('wood', 1.6, 0.08, 0.4, 1.4, 1.05, 2.8, { c: 0x5a3e28 }); b.box('wood', 0.1, 0.45, 0.4, 0.75, 0.6, 2.8, { c: 0x4a3323 }); b.box('wood', 0.1, 0.45, 0.4, 2.05, 0.6, 2.8, { c: 0x4a3323 });
        b.woodpile(-3.4, 0.6, -1.4, Math.PI / 2, 5, 0.5); b.wandlaterne(-0.6, 1.95, 2.58, 0); b.geraet(-2.75, 0.6, 2.56, 'schaufel');
      }],
    almhaus: [
      b => {   // Ausgebautes Almhaus: verputztes Erdgeschoss, neues Obergeschoss, langer Balkon mit Geranien, zweiter Kamin
        const r = haus(b, { w: 9.4, d: 7.4, base: 0.9, g: 2.4, u: 2.1, pitch: 2.0, ov: 1.15, sock: 0.6, wc: 0x7b6955, rc: 0x62594f, gcol: 0x6f5d4b }), S = { shutter: 0x4f6b4a }, SF = { shutter: 0x4f6b4a, flowers: 0xc8232c };
        b.door(0.2, r.G, r.F, 0, { c: 0x4b3625 }); b.window(-2.8, r.G + 1.0, r.F, 0, SF); b.window(3.1, r.G + 1.0, r.F, 0, SF);
        for (const x of [-3.0, 0, 3.0]) b.window(x, r.U + 0.8, r.F + 0.02, 0, S);
        b.window(0, r.top + 0.4, r.F + 0.04, 0, { w: 0.7, h: 0.7, shutter: 0x4f6b4a });
        for (const sx of [-1, 1]) { b.window(sx * r.X, r.G + 1.0, 2.0, sx * Math.PI / 2, S); for (const z of [-1.6, 1.4]) b.window(sx * r.X, r.U + 0.8, z, sx * Math.PI / 2, S); }
        b.balcony(8.6, r.U - 0.05, 3.7, { flowers: 0xc8232c });
        b.chimney(2.6, r.roofAt(2.6) - 0.5, -1.5, 1.8, { rate: 0.8 }); b.chimney(-2.4, r.roofAt(-2.4) - 0.5, 0.8, 1.5, { rate: 0.5 });
        b.stones(9, 9, 7, r.roofAt, 3);
        almProps(b);
      },
      b => {   // Stattlicher Almhof: zwei hohe Geschosse, umlaufender Balkon auf Laubenpfosten, Giebelbalkon, Glockentürmchen, Fahne
        const r = haus(b, { w: 9.4, d: 7.4, base: 0.9, g: 2.5, u: 2.6, pitch: 2.35, ov: 1.3, sock: 0.6, gc: 0xf2ecdf, wc: 0x7a5a40, rc: 0x5a5148, gcol: 0x6d4f37 }), S = { shutter: 0x4f6b4a }, SF = { shutter: 0x4f6b4a, flowers: 0xc8232c };
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('stone', 0.5, 2.5, 0.5, sx * 4.52, 0.9, sz * 3.52, { c: 0xb5afa3 });      // Eckquader
        b.door(0.2, r.G, r.F, 0, { w: 1.2, h: 2.0, c: 0x4f6b4a }); b.window(-2.8, r.G + 1.0, r.F, 0, SF); b.window(3.1, r.G + 1.0, r.F, 0, SF);
        for (const x of [-3.3, -1.1, 1.1, 3.3]) b.window(x, r.U + 1.0, r.F + 0.02, 0, { w: 0.75, h: 0.9, shutter: 0x4f6b4a });
        for (const x of [-1.2, 1.2]) b.window(x, r.top + 0.55, r.F + 0.04, 0, { w: 0.65, h: 0.75, shutter: 0x4f6b4a });
        for (const sx of [-1, 1]) { b.window(sx * r.X, r.G + 1.0, 2.2, sx * Math.PI / 2, S); for (const z of [-2.2, 0, 2.2]) b.window(sx * r.X, r.U + 1.0, z, sx * Math.PI / 2, { w: 0.75, h: 0.9, shutter: 0x4f6b4a }); }
        for (const x of [-2.5, 2.5]) b.window(x, r.U + 1.0, -r.F, Math.PI, S);
        b.balcony(9.7, r.U - 0.05, 3.7, { flowers: 0xc8232c });
        for (const sx of [-1, 1]) sideBalcony(b, sx, 6.4, r.U - 0.05, 4.7, { flowers: 0xc8232c });
        porch(b, 9.6, 0, r.U - 0.05, 4.6, 5);
        b.balcony(4.2, r.top + 0.1, 3.75, { flowers: 0xf2c230 });
        b.chimney(2.9, r.roofAt(2.9) - 0.5, -1.6, 1.9, { rate: 0.9 }); b.chimney(-2.8, r.roofAt(-2.8) - 0.5, 0.9, 1.6, { rate: 0.6 });
        turret(b, 0, r.ridge + 0.2, -0.6);
        b.cyl('wood', 0.06, 0.08, 8.6, -5.25, -0.4, 4.25, { c: 0xd9d2c0, seg: 6 });
        b.box('plain', 1.5, 0.42, 0.04, -4.45, 7.5, 4.25, { c: 0xf4f1e8 }); b.box('plain', 1.5, 0.42, 0.04, -4.45, 7.08, 4.25, { c: 0x3f77b8 });
        b.stones(9, 9, 7, r.roofAt, 3);
        almProps(b);
      }],
    almhuette: [
      b => {   // Ausgebaute Almhütte: volles Obergeschoss, Balkon mit gelben Blumen, Almglocke, Fahne
        const r = haus(b, { w: 7.0, d: 5.0, base: 0.6, g: 2.2, u: 1.95, pitch: 1.85, ov: 1.05, gc: 0xe9e2d2, wc: 0x8f6a45, rc: 0x5a5148, gcol: 0x835f3d }), S = { shutter: 0xa3242b }, SF = { shutter: 0xa3242b, flowers: 0xf2c230 };
        b.door(1.7, r.G, r.F, 0, { h: 1.85, c: 0x4b3625 }); b.window(-1.3, r.G + 0.95, r.F, 0, SF);
        for (const x of [-2.0, 0, 2.0]) b.window(x, r.U + 0.75, r.F + 0.02, 0, { w: 0.7, h: 0.8, shutter: 0xa3242b });
        b.window(0, r.top + 0.35, r.F + 0.04, 0, { w: 0.6, h: 0.6, shutter: 0xa3242b });
        for (const sx of [-1, 1]) { b.window(sx * r.X, r.G + 0.95, 1.2, sx * Math.PI / 2, S); b.window(sx * r.X, r.U + 0.75, 0, sx * Math.PI / 2, SF); }
        b.window(-1, r.G + 0.95, -r.F, Math.PI, S); b.window(1.2, r.U + 0.75, -r.F, Math.PI, S);
        b.balcony(6.4, r.U - 0.05, 2.5, { flowers: 0xf2c230 });
        b.chimney(-1.9, r.roofAt(-1.9) - 0.45, -0.8, 1.6, { rate: 0.8 }); b.chimney(2.0, r.roofAt(2.0) - 0.45, 0.4, 1.3, { rate: 0.5 });
        b.stones(5, 6.4, 4.6, r.roofAt, 21);
        b.box('stone', 1.7, 0.3, 0.8, 1.7, 0.3, 2.95, { c: 0x8f8a80 }); b.box('stone', 2.0, 0.3, 0.7, 1.7, 0, 3.5, { c: 0x8f8a80 });
        b.beam('wood', [0, r.ridge - 0.25, 2.3], [0, r.ridge - 0.25, 3.85], 0.16, { c: 0x4a3524 });
        b.box('metal', 0.04, 0.3, 0.04, 0, r.ridge - 0.6, 3.6, { c: 0x2a2a2c }); b.cyl('metal', 0.14, 0.3, 0.42, 0, r.ridge - 1.0, 3.6, { c: 0xc9a23a, seg: 10 });
        b.cyl('wood', 0.05, 0.07, 8.4, -3.75, -0.4, 3.75, { c: 0xd9d2c0, seg: 6 });
        b.box('plain', 1.3, 0.36, 0.04, -3.05, 7.24, 3.75, { c: 0xf4f1e8 }); b.box('plain', 1.3, 0.36, 0.04, -3.05, 6.88, 3.75, { c: 0x3f77b8 });
        b.barrel(-2.9, 0, 3.4); b.barrel(-2.25, 0, 3.6, 0.85); b.milkcan(0.2, 0, 3.3); b.milkcan(-0.25, 0, 3.5);
        b.box('wood', 0.8, 0.6, 0.8, 3.4, 0, 3.4, { c: 0x8a6a45, ry: 0.3 });
        b.woodpile(3.72, 0.6, -0.7, Math.PI / 2, 6, 0.5);
      }],
  };
  // ------------------- Ausbaustufen der Betriebe (gleicher Grundriss, eigenes Modell je Stufe) -------------------
  // Bausteine, die mehrere Stufenmodelle teilen
  const HAYC = 0xd2b45c, DARK = 0x4a3524, MID = 0x5a4330, LITE = 0x7d6044;
  // Lüftungsreiter auf dem First (First entlang z)
  const ridgeVent = (b, y, z) => { b.box('wood', 0.9, 0.55, 1.3, 0, y - 0.15, z, { c: MID }); for (const sz of [-1, 1]) b.box('plain', 0.7, 0.3, 0.04, 0, y + 0.02, z + sz * 0.66, { c: 0x17110c }); b.roof('roof', 1.5, 1.7, 0.45, y + 0.38, { z, c: 0x5a5148 }); };
  // Aufzugbalken im Giebel mit Rolle, Seil und Last
  function hoist(b, y, z, load) {
    b.beam('wood', [0, y, z - 0.6], [0, y, z + 1.15], 0.16, { c: DARK }); b.cyl('metal', 0.12, 0.12, 0.08, 0, 0, 0, { rz: Math.PI / 2, x: 0, y: y - 0.2, z: z + 0.95, c: 0x2a2a2c, seg: 8 });
    if (load) { b.box('plain', 0.03, load, 0.03, 0, y - 0.2 - load, z + 0.95, { c: 0x8a7a5a }); b.box('plain', 0.75, 0.5, 0.6, 0, y - 0.7 - load, z + 0.95, { c: HAYC, ry: 0.3 }); }
  }
  // Fass-/Käseregal: Bretter zwischen zwei Wangen, liefert die Auflagepunkte
  function rack(b, x, z, w, levels, pts) {
    b.at(x, 0, z, 0, () => {
      const top = levels[levels.length - 1] + 0.75;
      for (const sx of [-1, 1]) b.box('wood', 0.09, top, 0.5, sx * (w / 2 - 0.05), 0, 0, { c: MID });
      for (const y of levels) { b.box('wood', w, 0.06, 0.55, 0, y, 0, { c: LITE }); for (let i = 0; i < Math.round(w / 0.75); i++) pts.push(b.point(-w / 2 + 0.42 + i * 0.74, y + 0.06, 0).toArray()); }
      b.add('roof', new THREE.BoxGeometry(w + 0.3, 0.1, 0.9), { y: top + 0.1, z: 0.05, rx: 0.25, c: 0x64584e });
    });
  }
  // Kupferkessel über dem Feuer am Dreibein
  function kettle(b, x, y, z, s) {
    b.at(x, y, z, 0, () => {
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; b.ball('stone', 0.2 * s, Math.cos(a) * 0.55 * s, 0.1, Math.sin(a) * 0.55 * s, { c: 0x77726a, detail: 0 }); }
      b.ball('fire', 0.22 * s, 0, 0.15, 0, { detail: 0, sy: 0.6 }); b.ball('fire', 0.13 * s, 0.15, 0.2, 0.1, { detail: 0 });
      b.add('metal', new THREE.SphereGeometry(0.62 * s, 14, 8, 0, TAU, Math.PI / 2, Math.PI / 2), { y: 1.05 * s, c: 0xc17a3a }); b.cyl('metal', 0.64 * s, 0.62 * s, 0.08, 0, 1.02 * s, 0, { c: 0xd08a45, seg: 14 });
      b.cyl('plain', 0.57 * s, 0.57 * s, 0.02, 0, 1.02 * s + 0.066, 0, { c: 0xf4f0e2, seg: 14 });
      for (const [px, pz] of [[-0.95, -0.3], [0.95, -0.3], [0, 0.9]]) b.beam('wood', [px * s, 0, pz * s], [0, 2.1 * s, 0], 0.09, { c: DARK });
      b.box('metal', 0.03, 1.0 * s, 0.03, 0, 1.1 * s, 0, { c: 0x2a2a2c });
      b.ud.smoke.push(b.point(0, 1.2 * s, 0).toArray().concat(0.5));
    });
  }
  // ---- Kuhstall: Stufe 1 höherer Heuboden, Stufe 2 Stallhof mit Laube, zwei Toren, Heuaufzug und zwei Lüftungsreitern ----
  function stallLv(b, lv) {
    const G = lv === 2 ? 2.7 : 2.5, U = lv === 2 ? 2.7 : 2.1, P = lv === 2 ? 2.3 : 2.05, y1 = 0.3 + G, F = { w: 0.7, h: 0.6, frame: DARK };
    b.base(9.6, 6.6, 0.3);
    b.box(lv === 2 ? 'plaster' : 'stone', 9.4, G, 6.4, 0, 0.3, 0, { c: lv === 2 ? 0xe9e2d2 : 0xa7a298 });
    if (lv === 2) { b.box('stone', 9.5, 0.7, 6.5, 0, 0.3, 0, { c: 0x9c978d }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('stone', 0.5, G, 0.5, sx * 4.5, 0.3, sz * 3.0, { c: 0xb0aa9e }); }
    const r = b.house({ w: 9.8, d: 6.8, h: U, y: y1, pitch: P, ov: 1.0, wc: 0x6f4d32, rc: lv === 2 ? 0x5a5148 : 0x62574d, gc: 0x6f4d32 });
    for (let y = y1 + 0.28; y < y1 + U - 0.1; y += 0.36) b.box('plain', 9.84, 0.06, 6.84, 0, y, 0, { c: 0x1d1610 });
    if (lv === 2) { for (const x of [-2.4, 2.4]) b.door(x, 0.3, 3.2, 0, { w: 2.0, h: 2.1, cross: true, c: 0x5c3d24 }); b.window(0, 1.6, 3.2, 0, F); for (const x of [-4.1, 4.1]) b.window(x, 1.6, 3.2, 0, F); }
    else { b.door(0, 0.3, 3.2, 0, { w: 2.6, h: 2.2, cross: true, c: 0x5c3d24 }); for (const x of [-3.5, -2.2, 2.2, 3.5]) b.window(x, 1.6, 3.2, 0, F); }
    b.window(-4.7, 1.6, 2.3, -Math.PI / 2, F);      // links und (Stufe 2) hinten in der Mitte bleibt die Wand frei für die Einbauten
    for (const z of [-2.0, 0, 2.0]) b.window(4.7, 1.6, z, Math.PI / 2, F);
    for (const x of lv === 2 ? [-3.4, 3.4] : [-3, 0, 3]) b.window(x, 1.6, -3.2, Math.PI, F);
    // Heuluke im Giebel mit Aufzugbalken
    const hy = y1 + U - 0.75;
    b.box('wood', 2.0, 1.6, 0.08, 0, hy, 3.42, { c: 0x2c2018 }); b.box('plain', 1.8, 0.9, 0.12, 0, hy, 3.44, { c: 0xb89c4a });
    for (const sx of [-1, 1]) b.box('wood', 0.95, 1.5, 0.06, sx * 1.5, hy + 0.05, 3.46, { c: 0x5c3d24 });
    hoist(b, r.ridge - 0.35, 3.3, lv === 2 ? 1.1 : 0);
    ridgeVent(b, r.ridge + 0.2, lv === 2 ? -1.7 : 0); if (lv === 2) ridgeVent(b, r.ridge + 0.2, 1.3);
    if (lv === 2) {   // Laube vor dem Stall: Pultdach auf Pfosten, darunter Trog und Milchkannen
      for (const x of [-4.4, 0, 4.4]) b.box('wood', 0.18, y1 - 0.15, 0.18, x, -0.2, 4.55, { c: MID });
      b.box('wood', 9.2, 0.16, 0.16, 0, y1 - 0.4, 4.55, { c: DARK });
      b.add('roof', new THREE.BoxGeometry(9.6, 0.14, 1.75), { x: 0, y: y1 - 0.05, z: 4.05, rx: 0.3, c: 0x5a5148 });
      b.milkcan(0.5, 0, 3.75); b.milkcan(-0.45, 0, 3.8); b.milkcan(0.05, 0, 4.1);
      b.box('metal', 0.03, 0.9, 0.03, 0, r.ridge + 1.05, -1.7, { c: 0x2a2a2c }); b.box('metal', 0.5, 0.26, 0.03, 0.1, r.ridge + 1.75, -1.7, { c: 0xc9a23a });   // Wetterfahne
    }
    b.box('metal', 0.2, 0.3, 0.2, lv === 2 ? 3.6 : 1.7, 2.2, 3.35, { c: 0x2a2a2c }); b.box('window', 0.15, 0.2, 0.15, lv === 2 ? 3.6 : 1.7, 2.22, 3.38);
    b.beam('wood', [-4.15, 0, 3.7], [-4.0, 1.7, 3.3], 0.05, { c: LITE });
    b.box('plain', 1.1, 0.7, 0.8, -3.6, 0, 3.95, { c: 0xcdb056, ry: 0.2 }); b.box('plain', 1.0, 0.6, 0.7, -3.5, 0.7, 3.9, { c: 0xd6ba62, ry: -0.15 }); if (lv === 2) b.box('plain', 1.1, 0.7, 0.8, -2.4, 0, 4.0, { c: 0xd6ba62, ry: -0.1 });
    if (b.det) b.pair(() => b.box('wood', 2.4, 0.45, 0.7, 3.3, 0, 3.95, { c: MID }), () => b.at(3.3, 0, 3.95, 0, () => b.trog(2.4, 0.48, 0.7, 0x6f5842, 'wasser'))); else b.box('wood', 2.4, 0.45, 0.7, 3.3, 0, 3.95, { c: MID });
    b.ball('plain', lv === 2 ? 1.15 : 1.0, 5.3, 0.05, -2.0, { sy: 0.45, c: 0x4a3a22, detail: 1 });
    b.stones(7, 9, 6, r.roofAt, 11);
  }
  // ---- Wachturm: P = Höhe der Plattform; Stufe 1 hoher Holzturm mit verschaltem Sockel, Stufe 2 gemauerter Schaft mit Wehrgang und Signalfeuer ----
  function turmTop(b, P, o = {}) {
    const R = o.r || 1.4, W = R * 2 + 0.5;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.beam('wood', [sx * R, P, sz * R], [sx * R, P + 2.15, sz * R], 0.12, { c: MID });
    for (let i = 0; i < 4; i++) b.at(0, 0, 0, i * Math.PI / 2, () => { b.box('wood', W, 0.1, 0.1, 0, P + 1.0, R + 0.15, { c: 0x4a3323 }); b.box('wood', W - 0.1, 0.55, 0.06, 0, P + 0.18, R + 0.15, { c: 0x7d5a3a }); });
    b.box('wood', W, 0.18, W, 0, P, 0, { c: 0x6b4c30 });
    b.add('roof', new THREE.ConeGeometry(R * 1.96, o.cone || 1.3, 4), { y: P + 2.15 + (o.cone || 1.3) / 2, ry: Math.PI / 4, c: o.rc || 0x5a514a });
    const ty = P + 2.15 + (o.cone || 1.3);
    b.box('wood', 0.14, 0.9, 0.14, 0, ty - 0.2, 0, { c: DARK }); b.box('plain', 0.6, 0.36, 0.03, 0.36, ty + 0.3, 0, { c: 0xa3242b });
    b.ball('metal', 0.2, R - 0.45, P + 1.8, R - 0.45, { c: 0xc9a23a, sy: 1.1 }); b.box('metal', 0.03, 0.3, 0.03, R - 0.45, P + 1.95, R - 0.45, { c: 0x2a2a2c });
  }
  function ladder(b, y0, y1, z0, z1) {
    for (const x of [-0.3, 0.3]) b.beam('wood', [x, y0, z0], [x, y1 + 0.2, z1], 0.07, { c: 0x6b4c30 });
    const n = Math.round((y1 - y0) / 0.45); for (let i = 1; i <= n; i++) { const t = i / (n + 0.6); b.box('wood', 0.6, 0.05, 0.05, 0, lerp(y0, y1, t), lerp(z0, z1, t), { c: LITE }); }
  }
  // ---- Gasthaus: Stufe 1 aufgestockt mit drei Tischen, Stufe 2 Berghotel mit Bettenstock, Veranda (Pergola) und vier Tischen ----
  function gasthausLv(b, lv) {
    const TY = (BUILDINGS.wirtshaus || {}).terrace || 0.3, hotel = lv === 2, S = { shutter: 0x2f6b3f }, SF = { shutter: 0x2f6b3f, flowers: 0xd12a2a };
    const G = hotel ? 2.5 : 2.4, U = hotel ? 2.5 : 2.3, U2 = hotel ? 2.1 : 0, yU = 0.4 + G;
    b.at(0, 0, -2.5, 0, () => {
      b.base(10.2, 3.8, 0.4);
      b.box('plaster', 9.8, G + (hotel ? U : 0), 3.6, 0, 0.4, 0, { c: hotel ? 0xf4eee0 : 0xf2ecdf });
      if (hotel) { b.box('stone', 9.9, 0.6, 3.7, 0, 0.4, 0, { c: 0xa8a297 }); b.box('wood', 10.0, 0.18, 3.8, 0, yU - 0.09, 0, { c: DARK }); }
      const yW = hotel ? yU + U : yU, hW = hotel ? U2 : U;
      const r = b.house({ w: 10.0, d: 3.8, h: hW, y: yW, pitch: hotel ? 2.3 : 2.2, ov: 1.1, wc: 0x7a5234, rc: hotel ? 0x554c44 : 0x5f554b, gc: 0x70492d });
      b.door(0, 0.4, 1.8, 0, { w: 1.3, h: 2.05, c: 0x4f6b4a });
      for (const x of [-3.3, 3.3]) b.window(x, 1.35, 1.8, 0, { w: 1.0, h: 0.95, shutter: 0x2f6b3f, flowers: 0xd12a2a });
      const rows = hotel ? [[yU + 0.85, 1.82], [yW + 0.6, 1.92]] : [[yU + 0.75, 1.92]];
      for (const [y, z] of rows) for (const x of hotel ? [-3.9, -1.95, 0, 1.95, 3.9] : [-3.4, -1.15, 1.15, 3.4]) b.window(x, y, z, 0, { w: 0.7, h: 0.85, shutter: 0x2f6b3f });
      b.window(0, r.top + 0.35, 1.93, 0, { w: 0.7, h: 0.7, shutter: 0x2f6b3f });
      for (const sx of [-1, 1]) { b.window(sx * 4.92, 1.35, 0.6, sx * Math.PI / 2, S); for (const [y] of rows) b.window(sx * (y > yW ? 5.02 : hotel ? 4.92 : 5.02), y, 0, sx * Math.PI / 2, { w: 0.7, h: 0.85, shutter: 0x2f6b3f }); }
      for (const x of [-3, 0, 3]) b.window(x, yU + 0.8, -(hotel ? 1.82 : 1.92), Math.PI, S);
      b.balcony(9.2, yU - 0.03, 1.9, { flowers: 0xd12a2a });
      if (hotel) b.balcony(9.6, yW - 0.03, 1.9, { flowers: 0xf2c230 });
      b.balcony(3.2, r.top + 0.05, 1.95, { flowers: 0xd12a2a });
      b.chimney(3.0, r.roofAt(3.0) - 0.5, -0.5, 1.8, { rate: 1.3 }); b.chimney(-2.8, r.roofAt(-2.8) - 0.5, 0.3, 1.5, { rate: 0.8 });
      if (hotel) { turret(b, 0, r.ridge + 0.2, -0.2); b.box('plain', 3.0, 0.5, 0.06, 0, yU - 0.62, 1.86, { c: 0x3b2a1c }); b.box('plain', 2.8, 0.36, 0.07, 0, yU - 0.55, 1.87, { c: 0xdcb44c }); }
      b.stones(8, 9.5, 3.6, r.roofAt, 17);
      // Wirtshausschild am schmiedeeisernen Ausleger
      b.beam('metal', [-1.55, 2.5, 1.85], [-1.55, 2.5, 3.35], 0.07, { c: 0x26262a }); b.beam('metal', [-1.55, 2.05, 1.85], [-1.55, 2.5, 2.7], 0.05, { c: 0x26262a });
      for (const z of [2.85, 3.25]) b.box('metal', 0.03, 0.22, 0.03, -1.55, 2.26, z, { c: 0x26262a });
      b.box('plain', 0.08, 0.62, 0.74, -1.55, 1.64, 3.05, { c: 0x3b2a1c }); b.box('plain', 0.1, 0.5, 0.62, -1.55, 1.7, 3.05, { c: 0xdcb44c });
    });
    // Terrasse: Steinsockel, Dielen, Geländer mit Blumenkästen, Stufen
    b.box('stone', 11, 2.55 + TY, 5.2, 0, -2.6, 1.9, { c: 0x9c978d });
    b.box('wood', 10.8, 0.06, 5.0, 0, TY - 0.06, 1.9, { c: 0x9a7650 });
    b.box('stone', 2.6, 2.6 + TY * 0.5, 0.8, 0, -2.6, 4.85, { c: 0x8f8a80 });
    const ph = hotel ? 2.75 : 0.95, post = (x, z, h = 0.95) => b.box('wood', h > 1 ? 0.16 : 0.12, h, h > 1 ? 0.16 : 0.12, x, TY, z, { c: 0x5a3e28 });
    for (const s of [-1, 1]) {
      for (const x of [1.4, 3.35, 5.3]) post(s * x, 4.35, x === 3.35 ? 0.95 : ph);
      for (const z of [-0.5, 1.9]) post(s * 5.3, z, z > 0 ? ph : 0.95);
      for (const y of [0.45, 0.9]) { b.box('wood', 3.9, 0.08, 0.07, s * 3.35, TY + y, 4.35, { c: 0x6b4a2f }); b.box('wood', 0.07, 0.08, 4.85, s * 5.3, TY + y, 1.92, { c: 0x6b4a2f }); }
      b.box('wood', 3.4, 0.2, 0.26, s * 3.35, TY + 0.98, 4.35, { c: 0x4d3623 });
      if (b.det) b.blossoms(s * 3.35, TY + 1.17, 4.35, 3.3, s > 0 ? 0xd12a2a : 0xe0566a, s > 0 ? 5 : 9); else { const r = mulberry32(s > 0 ? 5 : 9);
      for (let i = 0; i < 12; i++) b.ball('plain', 0.12 + r() * 0.05, s * (1.8 + i * 0.28), TY + 1.22 + r() * 0.08, 4.33 + (r() - 0.5) * 0.12, { c: r() < 0.7 ? 0xd12a2a : r() < 0.5 ? 0x3d7a2c : 0xf2c230, detail: 0 }); }
    }
    if (hotel) {   // Veranda: Pergola über der Terrasse, mit Wein bewachsen – die Gäste bleiben sichtbar
      const y = TY + ph;
      b.box('wood', 10.9, 0.16, 0.16, 0, y, 4.35, { c: DARK }); for (const s of [-1, 1]) b.box('wood', 0.16, 0.16, 2.6, s * 5.3, y, 3.12, { c: DARK });
      const r = mulberry32(31);
      for (let i = 0; i < 9; i++) { const x = -5.2 + i * 1.3; b.beam('wood', [x, y + 0.5, -0.55], [x, y + 0.14, 4.6], 0.1, { c: MID, t2: 0.14 }); for (let k = 0; k < 3; k++) b.laub(0.2 + r() * 0.12, x + (r() - 0.5) * 0.3, y + 0.34 - k * 0.08 + r() * 0.1, 0.6 + k * 1.5 + r() * 0.7, { sy: 0.55, c: r() < 0.8 ? 0x3d6a2c : 0x6a2a4a, n: 26, s: 0.13, cs: [0x4f7a34, 0x3d6a2c, 0x668c3e, 0x5b3a4a] }); }
    }
    // Tische mit Bänken (Lage wie die Sitzplätze der Logik: 27_gaeste.js TABLES)
    const T = hotel ? [-3.9, -1.3, 1.3, 3.9] : [-3.5, 0, 3.5], k = hotel ? 0.8 : 1;
    for (const tx of T) b.at(tx, TY, 2.1, 0, () => {
      b.box('wood', 2.3 * k, 0.07, 0.76, 0, 0.72, 0, { c: 0x8a6a45 });
      for (const x of [-0.9, 0.9]) b.box('wood', 0.1, 0.72, 0.6, x * k, 0, 0, { c: MID });
      for (const z of [-0.8, 0.8]) { b.box('wood', 2.3 * k, 0.06, 0.3, 0, 0.42, z, { c: LITE }); for (const x of [-0.95, 0.95]) b.box('wood', 0.08, 0.42, 0.26, x * k, 0, z, { c: MID }); }
      for (const [x, z] of [[-0.7, -0.2], [0.55, 0.22], [0.1, -0.25]]) { b.cyl('plain', 0.06, 0.065, 0.15, x * k, 0.79, z, { c: 0xb9b4a8, seg: 8 }); b.box('plain', 0.03, 0.08, 0.02, x * k + 0.08, 0.82, z, { c: 0xb9b4a8 }); }
      b.cyl('wood', 0.2, 0.2, 0.03, -0.15, 0.79, 0.14, { c: 0x6b4c30, seg: 10 }); b.cyl('plain', 0.13, 0.13, 0.08, -0.15, 0.82, 0.14, { c: 0xf0c95a, seg: 10 });
      if (hotel) b.box('plain', 1.5, 0.02, 0.5, 0, 0.79, 0, { c: 0xf4f1e8 });
    });
    b.barrel(4.7, TY, -0.25); b.barrel(4.2, TY, -0.45, 0.8);
    b.box('wood', 0.12, 2.3, 0.12, -5.3, TY, 4.35, { c: 0x4a3323 }); b.box('metal', 0.26, 0.34, 0.26, -5.3, TY + 2.3, 4.35, { c: 0x2a2a2c }); b.box('window', 0.2, 0.24, 0.2, -5.3, TY + 2.35, 4.35);
    if (hotel) { b.box('metal', 0.26, 0.34, 0.26, 5.3, TY + ph + 0.16, 4.35, { c: 0x2a2a2c }); b.box('window', 0.2, 0.24, 0.2, 5.3, TY + ph + 0.21, 4.35); }
  }
  // Laubbaum (Dorflinde): Stamm, Äste, Krone aus Kugeln
  function linde(b, x, y, z) {
    const r = mulberry32(77);
    b.cyl('wood', 0.2, 0.32, 3.3, x, y - 0.3, z, { c: 0x5a4a38, seg: 8 });
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.4; b.beam('wood', [x, y + 2.4, z], [x + Math.sin(a) * 1.3, y + 3.9 + r() * 0.5, z + Math.cos(a) * 1.3], 0.13, { c: 0x5a4a38 }); }
    for (let i = 0; i < 13; i++) { const a = r() * TAU, d = r() * 1.5; b.laub(1.0 + r() * 0.55, x + Math.sin(a) * d, y + 4.2 + r() * 1.6, z + Math.cos(a) * d, { sy: 0.82, c: [0x4f6e34, 0x46622d, 0x5a783a][i % 3], detail: 1, n: 640, s: 0.13, cs: [0x4f6e34, 0x46622d, 0x5d7a3a, 0x6b8642] }); }
  }
  Object.assign(LV, {
    stall: [b => stallLv(b, 1), b => stallLv(b, 2)],
    // Sägewerk: Hütte, offene Sägehalle mit Gatter und Blockwagen; am Bach treibt ein Wasserrad das Gatter, sonst ein Schwungrad von Hand
    holzfaeller: [(b, hAt, o) => {
      const wet = !!(o && o.ref && Sim.ausbau && Sim.ausbau.nearWater(o.ref));
      b.at(-1.25, 0, -0.9, 0, () => {
        b.base(3.3, 3.0, 0.35);
        const r = b.house({ w: 3.1, d: 2.8, h: 2.3, y: 0.35, pitch: 1.2, ov: 0.55, wc: 0x7d5a3a, rc: 0x5f564d });
        b.door(0.5, 0.35, 1.4, 0, { h: 1.8, w: 0.9 }); b.window(-0.8, 1.5, 1.4, 0, { w: 0.6, h: 0.6, shutter: 0x6a4a2c }); b.window(-1.55, 1.5, -0.2, -Math.PI / 2, { w: 0.6, h: 0.6 });
        b.chimney(-0.8, r.roofAt(-0.8) - 0.4, -0.6, 1.2, { rate: 0.5 });
      });
      // Sägehalle: Satteldach auf sechs Pfosten
      const hx = 1.55, hz = -0.55;
      for (const sx of [-1, 1]) for (const z of [-2.2, -0.55, 1.1]) b.box('wood', 0.17, 2.9, 0.17, hx + sx * 1.15, -0.3, z, { c: MID });
      for (const sx of [-1, 1]) b.box('wood', 0.16, 0.18, 3.7, hx + sx * 1.15, 2.5, hz, { c: DARK });
      for (const z of [-2.2, 1.1]) { b.box('wood', 2.5, 0.14, 0.14, hx, 2.55, z, { c: DARK }); b.gable('wood', 2.5, 0.85, 2.68, z, { x: hx, c: 0x7d5a3a }); }
      b.roof('roof', 3.3, 4.3, 1.1, 2.45, { x: hx, z: hz, c: 0x5f564d });
      // Blockwagen auf Schienen mit Stamm, davor das Sägegatter
      for (const sx of [-1, 1]) b.box('wood', 0.1, 0.12, 3.5, hx + sx * 0.4, 0.3, hz, { c: DARK });
      for (const z of [-2.0, -0.9, 0.2, 1.0]) b.box('wood', 1.2, 0.3, 0.14, hx, 0, z, { c: MID });
      b.box('wood', 1.0, 0.14, 1.9, hx, 0.42, hz - 0.5, { c: LITE });
      b.cyl('wood', 0.24, 0.26, 2.3, 0, 0, 0, { rx: Math.PI / 2, x: hx, y: 0.82, z: hz - 0.45, c: 0x7a5a3c, seg: 9 });
      for (const sx of [-1, 1]) b.box('wood', 0.16, 2.2, 0.2, hx + sx * 0.62, 0, 0.55, { c: DARK });
      b.box('wood', 1.4, 0.16, 0.2, hx, 2.05, 0.55, { c: DARK }); b.box('wood', 1.05, 0.1, 0.12, hx, 0.5, 0.55, { c: MID }); b.box('wood', 1.05, 0.1, 0.12, hx, 1.85, 0.55, { c: MID });
      for (const dx of [-0.16, 0.16]) b.box('metal', 0.025, 1.3, 0.12, hx + dx, 0.58, 0.55, { c: 0x9a9da2 });
      for (const z of [1.15, 2.05]) b.box('wood', 0.7, 0.62, 0.1, hx, 0, z, { c: MID });
      for (let i = 0; i < 4; i++) b.box('wood', 0.5, 0.06, 1.5, hx + 0.02 * (i % 2), 0.62 + i * 0.07, 1.6, { c: i % 2 ? 0xc79a5e : 0xb98c52 });
      // Antrieb an der Außenseite: Wasserrad mit Gerinne oder Schwungrad mit Kurbel
      const ax = 3.05;
      b.cyl('wood', 0.09, 0.09, 1.3, 0, 0, 0, { rz: Math.PI / 2, x: ax - 0.45, y: 1.35, z: 0.55, c: DARK, seg: 6 });
      if (wet) {
        for (const dx of [-0.2, 0.2]) b.add('wood', new THREE.TorusGeometry(1.25, 0.07, 5, 18), { x: ax + dx, y: 1.35, z: 0.55, ry: Math.PI / 2, c: MID });
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; b.at(ax, 1.35, 0.55, 0, () => { b.add('wood', new THREE.BoxGeometry(0.46, 0.36, 0.05), { y: Math.cos(a) * 1.22, z: Math.sin(a) * 1.22, rx: a, c: i % 2 ? 0x6b5138 : 0x5a4330 }); if (i < 6) b.add('wood', new THREE.BoxGeometry(0.07, 2.4, 0.07), { rx: a, c: DARK }); }); }
        for (const z of [-2.3, -0.9]) { b.box('wood', 0.12, 3.2, 0.12, ax - 0.2, -0.3, z, { c: MID }); b.box('wood', 0.12, 3.2, 0.12, ax + 0.2, -0.3, z, { c: MID }); }
        b.beam('wood', [ax, 2.95, -2.7], [ax, 2.72, 0.5], 0.09, { c: LITE, t2: 0.5 }); for (const dx of [-0.24, 0.24]) b.beam('wood', [ax + dx, 3.1, -2.7], [ax + dx, 2.87, 0.5], 0.3, { c: MID, t2: 0.05 });
        b.beam('plain', [ax, 3.02, -2.7], [ax, 2.79, 0.45], 0.05, { c: 0x6fa3b8, t2: 0.4 }); b.box('plain', 0.36, 1.4, 0.06, ax, 1.4, 0.62, { c: 0x8fb9c9 });
      } else {
        b.add('wood', new THREE.TorusGeometry(0.75, 0.08, 5, 14), { x: ax, y: 1.35, z: 0.55, ry: Math.PI / 2, c: MID });
        for (let i = 0; i < 3; i++) b.at(ax, 1.35, 0.55, 0, () => b.add('wood', new THREE.BoxGeometry(0.07, 1.5, 0.07), { rx: i / 3 * Math.PI, c: DARK }));
        b.box('metal', 0.3, 0.06, 0.06, ax + 0.2, 1.9, 0.55, { c: 0x2a2a2c }); b.box('wood', 0.07, 0.07, 0.34, ax + 0.34, 1.9, 0.7, { c: LITE });
        for (const z of [0.1, 1.0]) b.box('wood', 0.14, 1.5, 0.14, ax - 0.25, -0.3, z, { c: MID });
      }
      // Stämme, Bretterstapel, Hackstock
      b.at(-2.2, 0, 1.75, 0.2, () => { for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) b.cyl('wood', 0.2, 0.2, 2.2, 0, 0, 0, { rz: Math.PI / 2, z: (i - (2 - row) / 2) * 0.42, y: 0.2 + row * 0.36, c: 0x6a4a30, seg: 8 }); });
      for (let i = 0; i < 7; i++) b.box('wood', 2.0, 0.08, 0.85, -0.6, 0.05 + i * 0.09, 1.55, { c: i % 2 ? 0xc79a5e : 0xb98c52, ry: (i % 2) * 0.04 });
      b.woodpile(-2.95, 0, -0.9, Math.PI / 2, 5, 0.5);
    }],
    // Große Sennerei: höheres Haus mit zwei Kaminen, breites Vordach, großer Kessel am Schwenkgalgen, Käsepresse, volles Reifebrett
    sennerei: [b => {
      b.at(0, 0, -0.9, 0, () => {
        b.base(6.2, 3.8, 0.5);
        b.box('stone', 6.0, 1.3, 3.6, 0, 0.5, 0, { c: 0xa7a298 });
        const r = b.house({ w: 6.0, d: 3.6, h: 2.2, y: 1.8, pitch: 1.6, ov: 0.85, wc: 0x86593a, rc: 0x5f554b });
        b.door(-1.9, 0.5, 1.8, 0, { h: 1.85, w: 0.95 }); b.window(1.9, 1.3, 1.8, 0, { w: 0.7, h: 0.6, frame: DARK });
        for (const x of [-1.9, 0, 1.9]) b.window(x, 2.9, 1.82, 0, { shutter: 0x8c2f25, flowers: x ? 0xf2c230 : 0 });
        for (const sx of [-1, 1]) b.window(sx * 3.0, 2.9, 0, sx * Math.PI / 2, { shutter: 0x8c2f25 });
        b.window(0, 4.45, 1.83, 0, { w: 0.55, h: 0.55 });
        b.chimney(2.0, r.roofAt(2.0) - 0.5, -0.4, 2.1, { rate: 1.6 }); b.chimney(-1.9, r.roofAt(-1.9) - 0.5, 0.3, 1.6, { rate: 0.9 });
        b.stones(5, 6, 3.4, r.roofAt, 4);
      });
      for (const x of [-3.05, 0, 3.05]) b.box('wood', 0.2, 3.05, 0.2, x, -0.2, 2.6, { c: MID });
      b.box('wood', 6.4, 0.16, 0.16, 0, 2.75, 2.6, { c: DARK });
      b.add('roof', new THREE.BoxGeometry(6.9, 0.16, 2.9), { x: 0, y: 3.12, z: 1.72, rx: 0.24, c: 0x5f554b });
      b.box('stone', 6.4, 0.25, 2.4, 0, 0, 1.8, { c: 0x8f8a80 });
      kettle(b, 0.95, 0.25, 1.95, 1.3);
      b.box('wood', 0.16, 2.6, 0.16, 2.45, 0.25, 1.2, { c: DARK }); b.beam('wood', [2.45, 2.7, 1.2], [1.0, 2.7, 1.9], 0.12, { c: DARK }); b.beam('wood', [2.45, 1.7, 1.2], [1.7, 2.65, 1.55], 0.09, { c: MID });   // Schwenkgalgen
      // Käsepresse mit Steingewicht
      b.at(-1.55, 0.25, 2.2, 0, () => { b.box('wood', 1.1, 0.5, 0.8, 0, 0, 0, { c: MID }); b.cyl('wood', 0.3, 0.3, 0.22, 0, 0.5, 0, { c: 0x8a6a45, seg: 12 }); b.cyl('plain', 0.26, 0.26, 0.1, 0, 0.72, 0, { c: 0xf0dc8a, seg: 12 }); b.beam('wood', [-0.7, 0.75, 0], [1.1, 1.25, 0], 0.1, { c: DARK }); b.ball('stone', 0.22, 1.0, 0.9, 0, { c: 0x8a857c, detail: 0 }); b.box('wood', 0.12, 1.0, 0.12, -0.72, 0, 0, { c: DARK }); });
      b.milkcan(-2.75, 0.25, 2.5); b.milkcan(-2.4, 0.25, 2.75); b.milkcan(-2.85, 0.25, 2.9); b.milkcan(2.8, 0.25, 2.6);
      b.box('wood', 1.9, 0.07, 0.5, -0.9, 1.15, 1.25, { c: 0x6b4c30 }); b.box('wood', 0.08, 0.9, 0.5, -1.75, 0.25, 1.25, { c: MID }); b.box('wood', 0.08, 0.9, 0.5, -0.05, 0.25, 1.25, { c: MID });
      b.butterfass(0.2, 0.25, 1.25);
      for (const x of [-1.5, -0.9, -0.3]) b.cyl('plain', 0.24, 0.24, 0.15, x, 1.22, 1.25, { c: 0xf0dc8a, seg: 12 });
    }],
    // Tiefer Käsekeller: höhere Steinfront mit zwei Bogentüren (oberer Keller, Abgang in den tiefen), Lüftungsschächte, drei Reiferegale
    kaesekeller: [b => {
      b.ball('ground', 3.45, 0, 0.1, -0.85, { sy: 0.72, sz: 0.93, c: 0x4c6029, detail: b.det ? 4 : 2 }); wiese(b, 3.45, 0.1, -0.85, 0.72, 0.93);
      b.box('stone', 6.6, 4.7, 0.7, 0, -0.9, 2.1, { c: 0xa7a298 }); b.box('stone', 7.0, 0.3, 0.95, 0, 3.8, 2.1, { c: 0x8a857c });
      for (const s of [-1, 1]) b.box('stone', 0.75, 3.2, 2.5, s * 3.1, -0.9, 1.1, { c: 0x9c978d });
      const tor = (x, w, h) => { b.box('wood', w + 0.2, h, 0.14, x, 0, 2.48, { c: 0x3b2a1c }); b.cyl('wood', w / 2 + 0.1, w / 2 + 0.1, 0.14, x, 0, 2.48, { rx: Math.PI / 2, y: h, c: 0x3b2a1c, seg: 14 });
        b.box('wood', w, h - 0.05, 0.1, x, 0, 2.54, { c: 0x5c3d24 }); b.cyl('wood', w / 2, w / 2, 0.1, x, 0, 2.54, { rx: Math.PI / 2, y: h - 0.05, c: 0x5c3d24, seg: 14 }); for (const y of [0.45, h - 0.4]) b.box('metal', w, 0.08, 0.03, x, y, 2.6, { c: 0x2a2a2c }); };
      tor(-0.95, 1.3, 1.85); tor(1.05, 1.0, 1.2);
      b.box('stone', 1.5, 0.5, 1.0, 1.05, -0.3, 3.0, { c: 0x77726a }); b.box('plain', 1.1, 0.02, 0.7, 1.05, 0.2, 3.0, { c: 0x14100c });      // Abgang in den tiefen Keller
      for (let i = 0; i < 3; i++) b.box('stone', 1.1, 0.14, 0.24, 1.05, 0.03 - i * 0.12, 3.2 - i * 0.22, { c: 0x8f8a80 });
      b.box('plain', 0.7, 0.5, 0.06, 0.05, 2.75, 2.47, { c: 0x17110c }); for (const dx of [-0.2, 0, 0.2]) b.box('metal', 0.04, 0.5, 0.04, 0.05 + dx, 2.75, 2.5, { c: 0x2a2a2c });      // vergittertes Kellerfenster
      for (const [x, z, h] of [[1.5, -0.7, 1.1], [-1.3, -1.2, 0.9], [0.1, -2.3, 0.8]]) { b.cyl('stone', 0.25, 0.3, h + 0.6, x, 1.9, z, { c: 0x8a857c, seg: 8 }); b.add('roof', new THREE.ConeGeometry(0.42, 0.35, 8), { x, y: 2.65 + h, z, c: 0x5d544b }); }
      b.ud.cheese = [];
      rack(b, -2.45, 3.0, 1.6, [0.45, 1.05, 1.65], b.ud.cheese); rack(b, 2.6, 3.0, 1.6, [0.45, 1.05, 1.65], b.ud.cheese);
      b.at(0.05, 0, 2.85, 0, () => { for (const y of [0.5]) { b.box('wood', 0.7, 0.06, 0.5, 0, y, 0, { c: LITE }); b.box('wood', 0.08, y, 0.45, -0.3, 0, 0, { c: MID }); b.box('wood', 0.08, y, 0.45, 0.3, 0, 0, { c: MID }); } });
      b.ud.cheese.push(b.point(-0.12, 0.56, 2.85).toArray(), b.point(0.22, 0.56, 2.85).toArray());
      b.box('stone', 2.0, 0.2, 0.9, -0.95, -0.05, 3.0, { c: 0x8f8a80 });
    }],
    // Sudhaus: höhere Hütte, überdachte Sudküche mit gemauertem Doppelherd, zwei Kesseln und hohem Kamin
    sudhuette: [b => {
      b.at(-0.9, 0, -0.9, 0, () => {
        b.base(4.0, 3.0, 0.4);
        const r = b.house({ w: 3.8, d: 2.8, h: 2.6, y: 0.4, pitch: 1.3, ov: 0.6, wc: 0x80603f, rc: 0x5f564d });
        b.door(-0.8, 0.4, 1.4, 0, { h: 1.8, w: 0.85 }); b.window(0.9, 1.6, 1.4, 0, { w: 0.6, h: 0.6, shutter: 0x5a3a78, flowers: 0xe9e4f2 });
        b.window(1.9, 1.6, 0, Math.PI / 2, { w: 0.6, h: 0.6, shutter: 0x5a3a78 }); b.window(0, 3.35, 1.42, 0, { w: 0.5, h: 0.5 });
        b.stones(3, 3.4, 2.4, r.roofAt, 8);
      });
      // Sudküche: Pultdach auf vier Pfosten vor der Hütte
      for (const x of [-0.75, 2.75]) { b.box('wood', 0.16, 2.9, 0.16, x, -0.3, 2.3, { c: MID }); }
      b.box('wood', 3.7, 0.14, 0.14, 1.0, 2.5, 2.3, { c: DARK });
      b.add('roof', new THREE.BoxGeometry(4.0, 0.14, 2.2), { x: 1.0, y: 2.82, z: 1.5, rx: 0.3, c: 0x5f564d });
      b.at(0.75, 0, 1.4, 0, () => {
        b.box('stone', 2.7, 0.85, 1.1, 0, 0, 0, { c: 0x9c978d });
        for (const x of [-0.7, 0.7]) { b.box('fire', 0.5, 0.3, 0.1, x, 0.22, 0.52); b.cyl('metal', 0.5, 0.42, 0.55, x, 0.85, 0, { c: 0x2c2c30, seg: 12 }); b.cyl('plain', 0.45, 0.45, 0.02, x, 1.395, 0, { c: 0x35163c, seg: 18 }); b.ud.smoke.push(b.point(x, 1.55, 0).toArray().concat(0.4)); }
        b.box('stone', 0.5, 3.6, 0.45, 0, 0.85, -0.38, { c: 0xa49e94 }); b.box('stone', 0.66, 0.14, 0.6, 0, 4.45, -0.38, { c: 0x7d776f });
        b.ud.smoke.push(b.point(0, 4.8, -0.38).toArray().concat(1.4));
        b.beam('wood', [1.2, 0.85, 0.1], [1.5, 2.1, -0.2], 0.05, { c: LITE });
      });
      // Flaschenregal an der Hüttenwand, Körbe voller Dolden
      b.at(2.5, 0, -0.9, 0, () => {
        for (const z of [-1.0, 1.0]) b.box('wood', 0.4, 1.9, 0.08, 0, 0, z, { c: MID });
        for (const y of [0.5, 1.1, 1.7]) { b.box('wood', 0.45, 0.06, 2.0, 0, y, 0, { c: LITE }); for (let i = 0; i < 6; i++) { const z = -0.8 + i * 0.32; b.cyl('plain', 0.07, 0.08, 0.26, 0, y + 0.06, z, { c: 0x5b1f55, seg: 8 }); b.cyl('plain', 0.03, 0.05, 0.12, 0, y + 0.32, z, { c: 0x5b1f55, seg: 6 }); } }
        b.add('roof', new THREE.BoxGeometry(0.9, 0.08, 2.4), { y: 2.25, rz: -0.25, c: 0x5f564d });
      });
      for (const [x, z] of [[-2.2, 2.1], [-1.5, 2.3], [-2.35, 1.4]]) { b.cyl('plain', 0.32, 0.25, 0.3, x, 0, z, { c: 0xa9844e, seg: 10 }); b.ball('plain', 0.27, x, 0.3, z, { sy: 0.5, c: 0x2d1438, detail: 1 }); }
      b.woodpile(-2.9, 0, -0.6, Math.PI / 2, 5, 0.5);
    }],
    // Weide mit Unterstand (Pultdach auf Pfosten, Heuraufe) und Brunnentrog mit laufendem Wasser
    weide: [(b, hAt) => {
      B.weide(b, hAt);
      const ux = -5.2, uz = -4.4, uy = Math.max(hAt(ux - 2.2, uz - 1.4), hAt(ux + 2.2, uz - 1.4), hAt(ux - 2.2, uz + 1.4), hAt(ux + 2.2, uz + 1.4));
      for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) { const x = ux + sx * 2.2, z = uz + sz * 1.4, g = hAt(x, z) - 0.3; b.cyl('wood', 0.11, 0.13, uy + (sz < 0 ? 2.0 : 2.7) - g, x, g, z, { c: MID, seg: 6 }); }
      b.add('roof', new THREE.BoxGeometry(5.3, 0.14, 3.7), { x: ux, y: uy + 2.45, z: uz, rx: 0.245, c: 0x62574d });
      for (const sx of [-1, 1]) b.beam('wood', [ux + sx * 2.2, uy + 2.0, uz - 1.4], [ux + sx * 2.2, uy + 2.7, uz + 1.4], 0.12, { c: DARK });
      for (const hh of [0.7, 1.4]) b.box('wood', 4.5, 0.09, 0.06, ux, uy + hh - 0.1, uz - 1.4, { c: LITE });                 // Wetterseite verbrettert
      b.box('wood', 4.4, 1.5, 0.05, ux, uy + 0.35, uz - 1.44, { c: 0x6f553c });
      b.at(ux, hAt(ux, uz - 0.7), uz - 0.7, 0, () => { for (const x of [-1.2, 1.2]) { b.beam('wood', [x, -0.2, -0.3], [x, 1.0, 0.25], 0.08, { c: DARK }); b.beam('wood', [x, -0.2, 0.3], [x, 1.0, -0.25], 0.08, { c: DARK }); } b.box('plain', 2.5, 0.5, 0.5, 0, 0.45, 0, { c: HAYC }); });
      const tx = 2.6, tz = -4.6, ty = hAt(tx, tz);
      b.at(tx, ty, tz, -0.15, () => { if (b.det) b.pair(() => b.box('stone', 3.0, 0.75, 0.95, 0, -0.2, 0, { c: 0x9c978d }), () => b.at(0, -0.2, 0, 0, () => b.trog(3.0, 0.75, 0.95, 0x9c978d, 'wasser', 1))); else { b.box('stone', 3.0, 0.75, 0.95, 0, -0.2, 0, { c: 0x9c978d }); b.box('plain', 2.7, 0.05, 0.66, 0, 0.5, 0, { c: 0x4d7f94 }); } b.cyl('wood', 0.1, 0.12, 1.9, -1.75, -0.3, 0, { c: MID, seg: 6 }); b.beam('wood', [-1.75, 1.2, 0], [-1.25, 1.1, 0], 0.07, { c: DARK }); b.box(b.det ? 'water' : 'plain', 0.04, 0.6, 0.04, -1.25, 0.5, 0, { c: 0x9fc6d6 }); });
    }],
    // Hühnerhof: der Auslauf bekommt ein Schutzdach auf Pfosten, dazu ein zweites Legenest und eine Sitzstange
    huehnerstall: [(b, hAt) => {
      B.huehnerstall(b, hAt);
      const top = 2.05;
      for (const [x, z] of [[-2.3, 2.3], [2.3, 2.3], [-2.3, -0.3], [2.3, -0.3]]) { const g = hAt(x, z) - 0.3; b.cyl('wood', 0.07, 0.08, top + (z > 0 ? -0.25 : 0.2) - g, x, g, z, { c: 0x6b5138, seg: 6 }); }
      for (const x of [-2.3, 2.3]) b.beam('wood', [x, top + 0.2, -0.3], [x, top - 0.25, 2.3], 0.08, { c: DARK });
      for (const x of [-1.9, 1.9]) b.add('roof', new THREE.BoxGeometry(1.5, 0.07, 3.1), { x, y: top + 0.03, z: 1.0, rx: 0.172, c: 0x7a3f33 });
      for (let i = 0; i < 6; i++) { const z = -0.2 + i * 0.5, y = top + 0.19 - (z + 0.3) * 0.173; b.box('wood', 4.7, 0.04, 0.05, 0, y, z, { c: 0x8a6c4c }); }       // Lattenrost als Greifvogelschutz über der Mitte
      b.at(0, 0, -1.15, 0, () => { b.box('wood', 0.55, 0.5, 1.2, -1.52, 0.8, 0, { c: 0x86593a }); b.add('roof', new THREE.BoxGeometry(0.72, 0.07, 1.34), { x: -1.56, y: 1.36, z: 0, rz: 0.35, c: 0x7a3f33 }); });
      const sy = hAt(-1.4, 0.3);
      for (const z of [0.0, 0.7]) b.cyl('wood', 0.04, 0.05, 0.75, -1.4, sy - 0.2, z, { c: 0x6b5138, seg: 5 }); b.box('wood', 0.05, 0.05, 0.9, -1.4, sy + 0.5, 0.35, { c: 0x8a6c4c });
    }],
    wachturm: [
      b => {   // Hoher Wachturm: gut sieben Meter bis zur Plattform, Sockelgeschoss verschalt, zwei Ringe Andreaskreuze
        const P = 7.3, w = y => lerp(1.4, 1.17, y / P);
        b.base(3.0, 3.0, 0.3);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.beam('wood', [sx * w(0.3), 0.3, sz * w(0.3)], [sx * w(P), P, sz * w(P)], 0.22, { c: MID });
        b.box('wood', 2.56, 2.4, 2.56, 0, 0.3, 0, { c: 0x7d5a3a }); for (let i = 0; i < 6; i++) b.box('plain', 2.6, 0.05, 2.6, 0, 0.6 + i * 0.36, 0, { c: 0x1d1610 });
        b.door(0.75, 0.3, 1.28, 0, { w: 0.8, h: 1.7 }); b.window(-1.28, 1.5, 0, -Math.PI / 2, { w: 0.45, h: 0.45, frame: DARK });
        for (let i = 0; i < 4; i++) b.at(0, 0, 0, i * Math.PI / 2, () => {
          const a = w(2.8), c = w(5.0), e = w(7.1);
          b.box('wood', a * 2 + 0.2, 0.14, 0.14, 0, 2.75, a, { c: DARK }); b.box('wood', c * 2 + 0.2, 0.12, 0.12, 0, 5.0, c, { c: DARK });
          b.beam('wood', [-a, 2.9, a], [c, 4.95, c], 0.1, { c: 0x6b4c30 }); b.beam('wood', [a, 2.9, a], [-c, 4.95, c], 0.1, { c: 0x6b4c30 });
          b.beam('wood', [-c, 5.1, c], [e, 7.15, e], 0.1, { c: 0x6b4c30 });
        });
        turmTop(b, P);
        ladder(b, 0, 2.75, 2.2, 1.5); b.box('wood', 0.9, 0.08, 0.5, 0, 2.78, 1.6, { c: 0x6b4c30 }); ladder(b, 2.8, P, 1.62, 1.72);
      },
      b => {   // Gemauerter Wachturm: Steinschaft mit Eckquadern und Schießscharten, auskragender Wehrgang, Signalfeuer im Eisenkorb
        const P = 8.1;
        b.base(3.3, 3.3, 0.3);
        b.box('stone', 3.0, 5.4, 3.0, 0, 0.3, 0, { c: 0xa7a298 }); b.box('stone', 2.7, P - 5.7, 2.7, 0, 5.7, 0, { c: 0xb0aa9e }); b.box('stone', 3.12, 0.16, 3.12, 0, 5.62, 0, { c: 0x8a857c });
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 6; i++) b.box('stone', 0.42 + (i % 2) * 0.14, 0.42, 0.42 + ((i + 1) % 2) * 0.14, sx * 1.4, 0.4 + i * 0.86, sz * 1.4, { c: 0x8f8a80 });
        b.box('wood', 1.0, 1.75, 0.12, 0, 0.3, 1.5, { c: 0x3b2a1c }); b.cyl('wood', 0.5, 0.5, 0.12, 0, 0, 1.5, { rx: Math.PI / 2, y: 2.05, c: 0x3b2a1c, seg: 12 });
        b.box('wood', 0.84, 1.7, 0.1, 0, 0.3, 1.54, { c: 0x5c3d24 }); for (const y of [0.7, 1.6]) b.box('metal', 0.84, 0.07, 0.03, 0, y, 1.6, { c: 0x2a2a2c });
        b.box('stone', 1.5, 0.3, 0.7, 0, 0, 1.9, { c: 0x8f8a80 });
        for (let i = 0; i < 4; i++) b.at(0, 0, 0, i * Math.PI / 2, () => {
          for (const [y, zz] of [[3.6, 1.5], [6.4, 1.35]]) b.box('plain', 0.14, 0.75, 0.06, i ? 0 : 0.6, y, zz, { c: 0x14100c });
          for (const x of [-1.35, 0, 1.35]) b.beam('wood', [x, P - 1.1, 1.35], [x, P - 0.05, 1.85], 0.14, { c: DARK });
        });
        turmTop(b, P, { r: 1.55, cone: 1.9, rc: 0x4d423a });
        // Signalfeuer: Eisenkorb an einem Ausleger über der Brüstung
        b.beam('metal', [1.4, P + 1.1, -1.4], [2.25, P + 1.5, -2.25], 0.07, { c: 0x26262a }); b.beam('metal', [1.55, P + 0.3, -1.55], [2.15, P + 1.4, -2.15], 0.05, { c: 0x26262a });
        b.cyl('metal', 0.3, 0.2, 0.34, 2.25, P + 1.5, -2.25, { c: 0x2a2a2c, seg: 8 }); b.ball('fire', 0.24, 2.25, P + 1.92, -2.25, { detail: 0, sy: 1.3 }); b.ball('fire', 0.14, 2.3, P + 2.18, -2.2, { detail: 0 });
        b.ud.smoke.push(b.point(2.25, P + 2.4, -2.25).toArray().concat(0.5));
      }],
    // Fischerhütte mit Reusen: Reusengestell, Fischkasten im Wasser, Kescher
    fischer: [(b, hAt, o) => {
      B.fischer(b, hAt, o);
      const cone = (x, y, z, rz) => { b.cyl('plain', 0.1, 0.26, 0.75, 0, 0, 0, { x, y, z, rz, c: 0xa9844e, seg: 8 }); b.cyl('plain', 0.27, 0.27, 0.04, 0, 0, 0, { x: x + Math.sin(rz) * 0.36, y: y - Math.cos(rz) * 0.36, z, rz, c: 0x8a6a3e, seg: 8 }); };
      b.at(-1.3, 0, 2.05, 0, () => {
        for (const x of [-1.0, 1.0]) { b.box('wood', 0.12, 2.0, 0.12, x, -0.2, 0, { c: MID }); b.beam('wood', [x, 0, 0], [x, 0.8, 0.45], 0.07, { c: DARK }); }
        b.box('wood', 2.3, 0.09, 0.09, 0, 1.75, 0, { c: 0x6b4c30 });
        for (const x of [-0.7, 0, 0.7]) { b.box('plain', 0.02, 0.35, 0.02, x, 1.42, 0, { c: 0x3a3026 }); cone(x, 1.05, 0, 0); }
      });
      cone(-2.4, 0.27, 0.6, Math.PI / 2); cone(-2.45, 0.27, 0.05, Math.PI / 2 + 0.3);
      b.at(2.55, 0, 2.2, 0.2, () => { b.box('wood', 0.9, 0.5, 0.6, 0, 0, 0, { c: 0x5a4f40 }); b.box('wood', 0.96, 0.06, 0.66, 0, 0.5, 0, { c: 0x7b6c56, rz: 0.12 }); b.box('metal', 0.1, 0.1, 0.03, 0, 0.3, 0.31, { c: 0x2a2a2c }); });   // Fischkasten
      b.beam('wood', [0.35, 0.35, 1.0], [0.6, 2.4, 0.78], 0.04, { c: 0x8a6a45 }); b.add('plain', new THREE.TorusGeometry(0.22, 0.025, 4, 10), { x: 0.63, y: 2.58, z: 0.76, c: 0x4d5f55 });   // Kescher
    }],
    // Jagdhaus: Hochsitz mit Leiter und Zerwirkraum (Anbau mit Fleischhaken)
    jagdhuette: [(b, hAt, o) => {
      B.jagdhuette(b, hAt, o);
      b.at(2.2, 0, 2.0, 0, () => {
        const P = 3.3;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.beam('wood', [sx * 0.65, -0.2, sz * 0.5], [sx * 0.5, P, sz * 0.42], 0.12, { c: DARK });
        for (const sz of [-1, 1]) { b.beam('wood', [-0.62, 0.3, sz * 0.5], [0.54, 1.7, sz * 0.46], 0.06, { c: MID }); b.beam('wood', [0.58, 1.8, sz * 0.46], [-0.5, 3.2, sz * 0.42], 0.06, { c: MID }); }
        b.box('wood', 1.3, 0.1, 1.1, 0, P, 0, { c: 0x6b4c30 });
        for (const [x, z, w, d] of [[0, -0.5, 1.2, 0.05], [-0.6, 0, 0.05, 1.0], [0.6, 0, 0.05, 1.0]]) b.box('wood', w, 0.95, d, x, P + 0.1, z, { c: 0x5f422a });
        b.box('wood', 1.2, 0.45, 0.05, 0, P + 0.1, 0.5, { c: 0x5f422a });
        for (const sx of [-1, 1]) b.box('wood', 0.07, 0.75, 0.07, sx * 0.57, P + 1.0, 0.48, { c: DARK });
        b.add('roof', new THREE.BoxGeometry(1.6, 0.09, 1.5), { y: P + 1.75, rx: 0.2, c: 0x4c4a3f });
        ladder(b, 0, P - 0.05, 1.25, 0.58);
      });
      b.at(2.25, 0, -1.9, 0, () => {
        b.box('stone', 1.5, 0.3, 1.2, 0, -0.1, 0, { c: 0x9c978d });
        b.box('wood', 1.4, 1.9, 1.1, 0, 0.2, 0, { c: 0x5f422a }); b.add('roof', new THREE.BoxGeometry(1.8, 0.1, 1.5), { y: 2.3, rz: -0.28, c: 0x4c4a3f });
        b.box('wood', 0.7, 1.5, 0.06, 0, 0.2, 0.56, { c: 0x3d5233 }); b.box('plain', 0.4, 0.3, 0.05, 0.72, 1.3, 0, { c: 0x17110c });
        for (const x of [-0.45, 0.1]) { b.box('metal', 0.03, 0.25, 0.03, x, 1.75, 0.68, { c: 0x2a2a2c }); b.ball('plain', 0.13, x, 1.5, 0.68, { sy: 1.8, c: 0x9a4a3a, detail: 0 }); }
        b.box('wood', 1.2, 0.06, 0.06, -0.15, 1.98, 0.68, { c: DARK });
      });
    }],
    // Große Almküche: zweites Geschoss, zwei Kamine, Backofen mit Vordach, langer Tisch
    kueche: [b => {
      b.box('stone', 6.7, 2.8, 2.6, 0, -2.6, 1.6, { c: 0x8f8a80 });
      b.at(-0.7, 0, -0.9, 0, () => {
        b.base(5.2, 3.9, 0.5);
        b.box('plaster', 5.0, 2.3, 3.7, 0, 0.5, 0, { c: 0xf1eadc });
        const r = b.house({ w: 5.1, d: 3.8, h: 1.9, y: 2.8, pitch: 1.6, ov: 0.85, wc: 0x7a5536, rc: 0x6e4a3a, gc: 0x70492d });
        b.box('wood', 5.2, 0.2, 3.9, 0, 2.7, 0, { c: 0x5a3e28 });
        b.door(-1.4, 0.5, 1.85, 0, { h: 1.85, w: 0.95, c: 0x4f6b4a }); b.window(0.9, 1.7, 1.85, 0, { shutter: 0x2f6b3f, flowers: 0xf2c230 });
        for (const x of [-1.4, 0.9]) b.window(x, 3.6, 1.92, 0, { w: 0.7, h: 0.75, shutter: 0x2f6b3f, flowers: x < 0 ? 0xd12a2a : 0 });
        b.window(2.5, 1.7, 0, Math.PI / 2, { shutter: 0x2f6b3f }); b.window(-2.5, 1.7, 0.2, -Math.PI / 2, { shutter: 0x2f6b3f, flowers: 0xd12a2a }); b.window(2.57, 3.6, 0, Math.PI / 2, { w: 0.7, h: 0.75, shutter: 0x2f6b3f });
        b.window(0, 5.0, 1.93, 0, { w: 0.55, h: 0.55 });
        b.box('stone', 0.95, 2.6, 0.8, 1.5, r.roofAt(1.5) - 0.7, -0.7, { c: 0xa49e94 }); b.box('stone', 1.15, 0.16, 1.0, 1.5, r.roofAt(1.5) + 1.9, -0.7, { c: 0x7d776f });
        b.ud.smoke.push(b.point(1.5, r.roofAt(1.5) + 2.3, -0.7).toArray().concat(1.5));
        b.chimney(-1.4, r.roofAt(-1.4) - 0.45, 0.5, 1.5, { rate: 0.8 });
        b.stones(4, 5, 3.5, r.roofAt, 17);
        b.woodpile(-2.75, 0.5, -0.6, Math.PI / 2, 7, 0.5);
      });
      // gemauerter Doppelbackofen unter einem Vordach
      b.at(2.3, 0.2, 1.75, -0.2, () => {
        b.box('stone', 2.0, 0.75, 1.9, 0, 0, 0, { c: 0x9c978d });
        b.ball('plaster', 0.95, 0, 0.75, -0.05, { sy: 0.85, c: 0xe9dfcc, detail: 2 });
        b.box('stone', 0.9, 0.62, 0.2, 0, 0.75, 0.8, { c: 0x857f76 }); b.box('plain', 0.62, 0.42, 0.06, 0, 0.78, 0.9, { c: 0x120d09 }); b.box('fire', 0.48, 0.16, 0.05, 0, 0.8, 0.92);
        b.box('stone', 0.36, 1.7, 0.36, 0, 1.3, -0.65, { c: 0xa49e94 }); b.box('stone', 0.48, 0.1, 0.48, 0, 3.0, -0.65, { c: 0x7d776f });
        b.ud.smoke.push(b.point(0, 3.25, -0.65).toArray().concat(0.9));
        for (const x of [-1.05, 1.05]) b.box('wood', 0.13, 2.3, 0.13, x, -0.2, 1.05, { c: MID });
        b.add('roof', new THREE.BoxGeometry(2.6, 0.1, 1.9), { y: 2.3, z: 0.35, rx: 0.3, c: 0x6e4a3a });
        b.beam('wood', [1.25, 0, 0.8], [1.15, 1.9, 0.3], 0.05, { c: LITE }); b.box('wood', 0.34, 0.4, 0.04, 1.14, 1.85, 0.28, { c: 0x9a7a52, rz: 0.05 });
      });
      // langer Tisch mit Kuchen, Pfannen und Broten
      b.at(-0.5, 0.2, 2.15, 0.05, () => {
        b.box('wood', 2.5, 0.08, 0.85, 0, 0.85, 0, { c: LITE }); for (const x of [-1.15, 1.15]) for (const z of [-0.32, 0.32]) b.box('wood', 0.08, 0.85, 0.08, x, 0, z, { c: MID });
        b.cyl('plain', 0.24, 0.26, 0.16, -0.9, 0.93, 0, { c: 0xc98f4a, seg: 12 }); b.cyl('plain', 0.2, 0.24, 0.05, -0.9, 1.09, 0, { c: 0x5b1f55, seg: 12 });
        for (const x of [-0.3, 0.3]) { b.cyl('metal', 0.26, 0.22, 0.06, x, 0.93, 0.05, { c: 0x2a2a2c, seg: 12 }); b.cyl('plain', 0.22, 0.22, 0.04, x, 0.97, 0.05, { c: 0xe6c268, seg: 10 }); }
        for (const [x, z] of [[0.8, -0.15], [1.0, 0.12]]) b.ball('plain', 0.17, x, 1.0, z, { sy: 0.6, sx: 1.4, c: 0xb9793a, detail: 1 });
      });
      b.barrel(-2.95, 0.2, 2.35, 0.8); b.box('plain', 0.6, 0.75, 0.45, 0.95, 0.2, 2.6, { c: 0xe8dfc8, ry: 0.2 }); b.box('plain', 0.3, 0.12, 0.3, 0.95, 0.95, 2.6, { c: 0xd8cdb2, ry: 0.2 });
    }],
    wirtshaus: [b => gasthausLv(b, 1), b => gasthausLv(b, 2)],
    // Großer Heuschober: zwei Böden hoch, Aufzugbalken, obere Luke, Heumandln vor dem Tor
    heuschober: [b => {
      b.base(5.2, 4.0, 0.4);
      const r = b.house({ w: 5.0, d: 3.8, h: 3.2, y: 0.4, pitch: 1.9, ov: 0.95, wc: 0x6b5340, rc: 0x5d544b });
      for (let i = 0; i < 7; i++) b.box('plain', 5.04, 0.06, 3.84, 0, 0.82 + i * 0.42, 0, { c: 0x1d1610 });
      b.box('plain', 2.1, 1.7, 0.1, 0, 0.42, 1.91, { c: 0xc9ab52 }); b.box('plain', 2.4, 0.8, 0.6, 0, 0.4, 2.0, { c: HAYC });
      for (const x of [-1.15, 1.15]) b.box('wood', 0.14, 1.85, 0.14, x, 0.4, 1.95, { c: DARK }); b.box('wood', 2.5, 0.14, 0.14, 0, 2.2, 1.95, { c: DARK });
      b.box('wood', 1.5, 1.0, 0.08, 0, 2.55, 1.92, { c: 0x2c2018 }); b.box('plain', 1.3, 0.7, 0.3, 0, 2.58, 1.95, { c: HAYC });
      for (const sx of [-1, 1]) b.box('wood', 0.7, 0.95, 0.06, sx * 1.12, 2.58, 1.96, { c: 0x5c4634 });
      b.box('wood', 0.8, 0.6, 0.08, 0, 4.0, 1.92, { c: 0x2c2018 }); b.box('plain', 0.62, 0.4, 0.16, 0, 4.02, 1.93, { c: HAYC });
      hoist(b, r.ridge - 0.3, 1.9, 1.2);
      b.stones(4, 4.6, 3.4, r.roofAt, 13);
      b.beam('wood', [2.3, 0.4, 2.05], [2.1, 2.3, 1.95], 0.05, { c: LITE }); for (const dx of [-0.1, 0, 0.1]) b.beam('metal', [2.1 + dx, 2.3, 1.95], [2.08 + dx * 1.4, 2.65, 1.93], 0.025, { c: 0x6a6d72 });
      ladder(b, 0.4, 2.45, 2.75, 2.0);
      for (const x of [-2.45, 2.45]) { b.cyl('wood', 0.05, 0.06, 2.1, x, -0.3, 2.15, { c: MID, seg: 5 }); b.add('plain', new THREE.ConeGeometry(0.55, 1.5, 8), { x, y: 0.85, z: 2.15, c: x < 0 ? HAYC : 0xc9ab52 }); }
    }],
    // Dorfplatz mit Linde: gepflasterter Platz, gemauerte Feuerstelle, Bänke mit Lehne, drei kurze Bänke dazwischen, Laternen
    feuerstelle: [(b, hAt) => {
      const KB = (Sim.komfort && Sim.komfort.BENCH) || { r: 2.7, r2: 3.05 }, y0 = hAt(0, 0), rnd = mulberry32(19);
      for (let ring = 1; ring <= 4; ring++) { const n = ring * 7, rr = 0.55 + ring * 0.68; for (let i = 0; i < n; i++) { const a = (i + (ring % 2) * 0.5) / n * TAU, x = Math.sin(a) * rr, z = Math.cos(a) * rr; b.box('stone', 0.5 + rnd() * 0.16, 0.14, 0.5 + rnd() * 0.12, x, hAt(x, z) - 0.09, z, { ry: a, c: [0x9c978d, 0x8a857c, 0xa7a298][i % 3] }); } }
      b.cyl('stone', 1.02, 1.1, 0.34, 0, y0 - 0.05, 0, { c: 0x8a857c, seg: 12 }); b.cyl('plain', 0.82, 0.82, 0.04, 0, y0 + 0.28, 0, { c: 0x2b2622, seg: 12 });
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; b.beam('wood', [Math.sin(a) * 0.62, y0 + 0.3, Math.cos(a) * 0.62], [Math.sin(a + 2.6) * 0.1, y0 + 1.2, Math.cos(a + 2.6) * 0.1], 0.15, { c: i % 2 ? 0x3a2a1e : DARK }); }
      b.ball('plain', 0.45, 0, y0 + 0.3, 0, { sy: 0.3, c: 0x1c1815, detail: 1 });
      const bench = (a, rr, w) => { const x = Math.sin(a) * rr, z = Math.cos(a) * rr; b.at(x, hAt(x, z), z, a, () => {
        b.box('wood', w, 0.12, 0.46, 0, 0.36, 0, { c: 0x8a6a48 }); for (const sx of [-1, 1]) { b.box('stone', 0.2, 0.7, 0.44, sx * (w / 2 - 0.2), -0.3, 0, { c: 0x8f8a80 }); b.box('wood', 0.08, 0.6, 0.08, sx * (w / 2 - 0.2), 0.4, 0.24, { c: MID }); }
        b.box('wood', w, 0.22, 0.05, 0, 0.72, 0.25, { c: 0x7d5a3a }); }); };
      for (let i = 0; i < 4; i++) bench(Math.PI / 4 + i * Math.PI / 2, KB.r, 2.1);
      for (let i = 1; i < 4; i++) bench(i * Math.PI / 2, KB.r2 || 3.05, 1.25);
      linde(b, -3.05, hAt(-3.05, -3.05), -3.05);
      b.woodpile(-3.1, hAt(-3.1, 2.6), 2.6, Math.PI / 2, 6, 0.5);
      for (const sx of [-1, 1]) { const px = sx * 1.7, pz = 3.25, py = hAt(px, pz); b.cyl('wood', 0.07, 0.09, 2.5, px, py - 0.2, pz, { c: DARK, seg: 6 }); b.box('metal', 0.26, 0.32, 0.26, px, py + 2.3, pz, { c: 0x2a2a2c }); b.box('window', 0.2, 0.22, 0.2, px, py + 2.35, pz); }
    }],
    // Bergkirche: Langhaus wie die Kapelle, davor ein Turm mit Uhr, Schallfenstern für zwei Glocken und Spitzhelm
    kapelle: [b => {
      const w = 4, d = 4.4, h = 3.7, zc = -0.75, Y = 0.4, WH = 0xf4efe4, RC = 0x4d423a;
      b.base(4.4, 6.2, 0.4);
      b.at(0, 0, zc, 0, () => {
        b.box('plaster', w, h, d, 0, Y, 0, { c: WH });
        const pitch = 2.7, ov = 0.45, rw = w + ov * 2, rh = pitch * rw / w, ry = Y + h - (rh - pitch);
        b.gable('plaster', w, pitch, Y + h, d / 2 - 0.02, { c: WH }); b.gable('plaster', w, pitch, Y + h, -d / 2 + 0.02, { c: WH });
        b.roof('roof', rw, d + ov * 2, rh, ry, { c: RC });
        for (const s of [-1, 1]) for (const z of [-1.0, 0.7]) { b.box('window', 0.08, 1.6, 0.5, s * (w / 2 + 0.01), 1.6, z); b.cyl('window', 0.25, 0.25, 0.08, s * (w / 2 + 0.01), 0, z, { rz: Math.PI / 2, y: 3.2, seg: 10 }); b.kirchenfenster(s * w / 2, 1.6, z, s * Math.PI / 2, 0.5, 1.6); }
        b.cyl('plaster', 1.5, 1.5, h - 0.4, 0, Y, -d / 2, { c: WH, seg: 10 }); b.add('roof', new THREE.ConeGeometry(1.75, 1.3, 10), { y: Y + h + 0.25, z: -d / 2, c: RC });
        b.box('metal', 0.06, 0.6, 0.06, 0, Y + h + pitch + 0.2, -d / 2 + 0.3, { c: 0xd8b24a }); b.box('metal', 0.36, 0.06, 0.06, 0, Y + h + pitch + 0.55, -d / 2 + 0.3, { c: 0xd8b24a });
      });
      // Turm
      const tz = 2.05, T = 2.1, TH = 9.2;
      b.box('plaster', T, TH, T, 0, Y, tz, { c: WH });
      for (const y of [Y + 4.4, Y + 6.5]) b.box('stone', T + 0.14, 0.14, T + 0.14, 0, y, tz, { c: 0xb5afa3 });
      b.box('wood', 1.1, 1.9, 0.12, 0, Y, tz + T / 2 + 0.02, { c: 0x4a3121 }); b.cyl('wood', 0.55, 0.55, 0.12, 0, 0, tz + T / 2 + 0.02, { rx: Math.PI / 2, y: 2.3, c: 0x4a3121, seg: 14 });
      b.cyl('window', 0.3, 0.3, 0.08, 0, 0, tz + T / 2 + 0.02, { rx: Math.PI / 2, y: 3.7, seg: 12 }); b.rosette(0, 3.7, tz + T / 2, 0.3);
      for (let i = 0; i < 4; i++) b.at(0, 0, tz, i * Math.PI / 2, () => {
        if (i !== 2) { b.cyl('plain', 0.62, 0.62, 0.06, 0, 0, T / 2 + 0.02, { rx: Math.PI / 2, y: Y + 5.5, c: 0x23262c, seg: 16 }); b.cyl('plain', 0.52, 0.52, 0.07, 0, 0, T / 2 + 0.03, { rx: Math.PI / 2, y: Y + 5.5, c: 0xf1ece0, seg: 16 });
          b.box('metal', 0.05, 0.4, 0.03, 0, Y + 5.5, T / 2 + 0.08, { c: 0x1d1d22 }); b.box('metal', 0.3, 0.05, 0.03, 0.13, Y + 5.48, T / 2 + 0.08, { c: 0x1d1d22 }); }
        for (const x of [-0.42, 0.42]) { b.box('plain', 0.5, 1.2, 0.06, x, Y + 7.1, T / 2 + 0.01, { c: 0x16130f }); b.cyl('plain', 0.25, 0.25, 0.06, x, 0, T / 2 + 0.01, { rx: Math.PI / 2, y: Y + 8.3, c: 0x16130f, seg: 10 }); for (let k = 0; k < 3; k++) b.box('wood', 0.5, 0.05, 0.1, x, Y + 7.3 + k * 0.32, T / 2 + 0.05, { c: 0x5a4330, rx: 0.5 }); }
      });
      for (const x of [-0.42, 0.42]) b.cyl('metal', 0.14, 0.3, 0.4, x, Y + 7.5, tz + T / 2 - 0.25, { c: 0xc9a23a, seg: 10 });
      b.box('stone', T + 0.3, 0.2, T + 0.3, 0, Y + TH, tz, { c: 0xb5afa3 });
      b.add('roof', new THREE.ConeGeometry(1.75, 1.1, 4), { y: Y + TH + 0.75, z: tz, ry: Math.PI / 4, c: RC });
      b.add('roof', new THREE.ConeGeometry(0.95, 3.4, 4), { y: Y + TH + 2.7, z: tz, ry: Math.PI / 4, c: RC });
      b.ball('metal', 0.2, 0, Y + TH + 4.45, tz, { c: 0xc9a23a, detail: 1 });
      b.box('metal', 0.07, 0.95, 0.07, 0, Y + TH + 4.6, tz, { c: 0xd8b24a }); b.box('metal', 0.52, 0.07, 0.07, 0, Y + TH + 5.15, tz, { c: 0xd8b24a });
      b.box('stone', 1.8, 0.2, 0.5, 0, 0.2, tz + T / 2 + 0.2, { c: 0x8f8a80 });
    }],
    // Steinbrücke: drei Bögen auf gemauerten Pfeilern mit Eisbrechern, gepflasterte Fahrbahn, Brüstung – gleiche Belaghöhe wie der Holzsteg
    bruecke: [(b, hAt) => {
      const L = BUILDINGS.bruecke.size[0], W = 3, D = Sim.almen ? Sim.almen.DECK : 0.3, AR = Sim.almen ? Sim.almen.ARCH : 0.4, ya = hAt(-L / 2, 0) + D, yb = hAt(L / 2, 0) + D;
      const top = x => lerp(ya, yb, (x + L / 2) / L) + AR * (1 - 4 * x * x / (L * L));
      const piers = [-L / 2 + 0.55, -2.4, 2.4, L / 2 - 0.55];
      for (const s of [-1, 1]) {
        const x = s * (L / 2 - 0.55), y = top(s * L / 2);
        b.box('stone', 1.5, 2.6, W + 0.8, x, y - 2.7, 0, { c: 0x9c978d });
        const gx = s * (L / 2 + 1.5); b.beam('stone', [s * L / 2, y - 0.08, 0], [gx, hAt(gx, 0) - 0.06, 0], 0.16, { c: 0x8f8a80, t2: W });
      }
      for (const x of [-2.4, 2.4]) {
        const g = Math.min(hAt(x, -1.4), hAt(x, 1.4), hAt(x, 0)) - 0.9, hh = top(x) - 0.3 - g;
        b.box('stone', 1.1, hh, W + 0.5, x, g, 0, { c: 0xa7a298 });
        for (const sz of [-1, 1]) b.box('stone', 0.78, hh * 0.8, 0.78, x, g, sz * (W / 2 + 0.25), { ry: Math.PI / 4, c: 0x9c978d });
      }
      const P = 28;
      for (let i = 0; i < P; i++) {
        const x = -L / 2 + (i + 0.5) * L / P, sl = Math.atan2(top(x + 0.3) - top(x - 0.3), 0.6);
        let k = 0; while (k < 2 && x > piers[k + 1]) k++;
        const u = clamp((x - piers[k]) / (piers[k + 1] - piers[k]), 0, 1), th = 0.42 + 1.25 * Math.pow(1 - Math.sin(Math.PI * u), 1.6);
        b.box('stone', L / P + 0.02, th, W - 0.1, x, top(x) - th - 0.08, 0, { rz: sl, c: i % 2 ? 0xa39d92 : 0x9c978d });
        b.box('stone', L / P - 0.04, 0.1, W - 0.5, x, top(x) - 0.1, 0, { rz: sl, c: i % 3 === 0 ? 0x8a857c : i % 3 === 1 ? 0x7d776f : 0x878279 });
        for (const z of [-W / 2 + 0.12, W / 2 - 0.12]) { b.box('stone', L / P + 0.02, 0.85, 0.26, x, top(x) - 0.1, z, { rz: sl, c: 0xb0aa9e }); if (i % 4 === 1) b.box('stone', 0.36, 0.16, 0.36, x, top(x) + 0.75, z, { c: 0x8a857c }); }
      }
      for (const s of [-1, 1]) for (const z of [-W / 2 + 0.12, W / 2 - 0.12]) { const x = s * (L / 2 - 0.2); b.box('stone', 0.44, 1.4, 0.44, x, top(x) - 0.15, z, { c: 0x8f8a80 }); b.ball('stone', 0.24, x, top(x) + 1.38, z, { c: 0xa7a298, detail: 1 }); }
    }],
  });
  // Hausrat an der Front: Butterfass, Laterne, Sense und Rechen
  function almLeben(b, z) { b.butterfass(1.75, 0.9, z + 0.42); b.wandlaterne(-0.62, 2.35, z + 0.04, 0); b.geraet(-4.35, 0.9, z + 0.02, 'sense'); b.geraet(-3.85, 0.9, z + 0.02, 'rechen'); }
  // Lager und Handelsplatz vor dem Almhaus (alle Stufen): Stufen, Fässer, Kisten, Milchkannen, Bank, Holzstoß
  // Freitreppe: drei Trittplatten auf einem durchgemauerten Unterbau, der bis in den Boden reicht
  function almStufen(b) {
    b.box('stone', 2.1, 1.0, 1.0, 0.2, -0.4, 4.35, { c: 0x857f74 }); b.box('stone', 2.5, 0.7, 1.6, 0.2, -0.4, 4.6, { c: 0x857f74 }); b.box('stone', 2.9, 0.4, 2.1, 0.2, -0.4, 4.75, { c: 0x857f74 });
    b.box('stone', 2.2, 0.3, 1.1, 0.2, 0.6, 4.4, { c: 0x8f8a80 }); b.box('stone', 2.6, 0.3, 0.9, 0.2, 0.3, 5.0, { c: 0x8f8a80 }); b.box('stone', 3.0, 0.3, 0.6, 0.2, 0, 5.6, { c: 0x8f8a80 });
  }
  function almProps(b) {
    almStufen(b);
    b.woodpile(-4.95, 0.9, 1.2, Math.PI / 2, 7, 0.5);
    b.barrel(-3.9, 0, 4.7); b.barrel(-4.6, 0, 4.9, 0.85); b.box('wood', 0.8, 0.6, 0.8, -3.2, 0, 5.1, { c: 0x8a6a45, ry: 0.3 }); b.box('wood', 0.7, 0.5, 0.7, -3.3, 0.6, 5.05, { c: 0x77583a, ry: -0.2 });
    b.milkcan(3.6, 0, 4.6); b.milkcan(4.05, 0, 4.85); almLeben(b, 3.74);
    b.box('wood', 2.0, 0.08, 0.4, 3.2, 1.35, 4.05, { c: 0x5a3e28 }); b.box('wood', 0.1, 0.45, 0.4, 2.4, 0.9, 4.05, { c: 0x4a3323 }); b.box('wood', 0.1, 0.45, 0.4, 4.0, 0.9, 4.05, { c: 0x4a3323 });
  }

  // ------------------------------- Einbauten -------------------------------
  // Einbauten (Gebäude mit b.host) haben kein eigenes Modell – am Wirtsgebäude zeigt ein kleiner Anbau, was eingebaut ist.
  // ANNEX.typ = (b, platz, hAt) => …  zeichnet im Platz-Koordinatensystem: Ursprung am Boden an der Hauswand, x entlang der Wand,
  // +z von der Wand weg; höchstens etwa 2,9 m breit und 1,3 m tief. Rauchpunkte über b.ud.smoke, Reifeplätze über b.ud.cheese.
  // ANNEX_SLOTS.wirtstyp = [[x, z, Drehung], …] – feste Plätze in Gebäudekoordinaten, je Einbau einer (überdecken sich nicht).
  // Hat eine Ausbaustufe andere Wände (Lauben, Vorbauten), bekommt sie eigene Plätze: ANNEX_SLOTS['wirtstyp:stufe'] (gilt auch für höhere Stufen).
  const ANNEX_SLOTS = {
    almhaus: [[4.8, -1.2, Math.PI / 2], [-4.8, -1.9, -Math.PI / 2], [0.5, -3.8, Math.PI]],
    almhuette: [[-3.6, -0.9, -Math.PI / 2], [0.4, -2.6, Math.PI]],
    wirtshaus: [[4.95, -2.5, Math.PI / 2], [-4.95, -2.5, -Math.PI / 2], [0, -4.32, Math.PI]],
    heustadel: [[2.75, -0.3, Math.PI / 2]],
    sennerei: [[0, -2.72, Math.PI]],
    heuschober: [[2.55, -0.2, Math.PI / 2], [-2.55, -0.2, -Math.PI / 2]],
    kaesekeller: [[3.42, 1.0, Math.PI / 2], [-3.42, 1.0, -Math.PI / 2]], 'kaesekeller:1': [[3.5, 1.0, Math.PI / 2], [-3.5, 1.0, -Math.PI / 2]],
    'holzfaeller:1': [[-1.25, -2.32, Math.PI]],        // Rückwand der Hütte (Werkstatt, Rüstkammer)
    'kapelle:1': [[-2.02, -0.9, -Math.PI / 2]],
    'stall:1': [[-4.75, -0.2, -Math.PI / 2]],
    // Wohnhaus: Rückwand (kein Balkon, kein Holzstoß); Großes Wohnhaus: Rückwand links und rechts – die Lauben an Front und Seiten bleiben frei
    'wohnhuette:1': [[0.3, -2.6, Math.PI]],
    'wohnhuette:2': [[1.55, -2.6, Math.PI], [-1.55, -2.6, Math.PI]],
    'stall:2': [[-4.75, -0.2, -Math.PI / 2], [0, -3.25, Math.PI]],   // Stallsennerei an der linken Traufseite, zweiter Platz an der Rückwand
    'wachturm:1': [[0, -1.3, Math.PI]],               // Rüstkammer an der Rückseite des Turms
    'wachturm:2': [[0, -1.52, Math.PI]],
  };
  const slotsOf = (type, lvl) => { for (let l = lvl || 0; l > 0; l--) if (ANNEX_SLOTS[type + ':' + l]) return ANNEX_SLOTS[type + ':' + l]; return ANNEX_SLOTS[type] || []; };
  const ANNEX = {
    // Kellerabgang: gemauerter Vorbau mit Bogentür, daneben das Reifebrett mit Käselaiben
    kaesekeller(b) {
      b.box('stone', 1.9, 4.2, 1.1, -0.45, -2.6, 0.55, { c: 0xa7a298 });
      b.add('roof', new THREE.BoxGeometry(2.25, 0.14, 1.5), { x: -0.45, y: 1.8, z: 0.62, rx: 0.28, c: 0x5d544b });
      b.box('wood', 1.0, 1.0, 0.1, -0.45, 0, 1.12, { c: 0x3b2a1c }); b.cyl('wood', 0.5, 0.5, 0.1, -0.45, 0, 1.12, { rx: Math.PI / 2, y: 1.0, c: 0x3b2a1c, seg: 12 });
      b.box('wood', 0.84, 0.98, 0.08, -0.45, 0, 1.17, { c: 0x5c3d24 }); b.cyl('wood', 0.42, 0.42, 0.08, -0.45, 0, 1.17, { rx: Math.PI / 2, y: 0.98, c: 0x5c3d24, seg: 12 });
      for (const y of [0.3, 0.85]) b.box('metal', 0.84, 0.06, 0.03, -0.45, y, 1.22, { c: 0x2a2a2c });
      b.box('stone', 1.3, 0.2, 0.6, -0.45, -0.1, 1.5, { c: 0x8f8a80 });
      for (const x of [0.75, 1.45]) b.box('wood', 0.08, 1.45, 0.45, x, -0.1, 0.3, { c: 0x5a4330 });
      b.ud.cheese = [];
      for (const y of [0.45, 0.95]) { b.box('wood', 0.8, 0.05, 0.5, 1.1, y, 0.3, { c: 0x7d6044 }); b.ud.cheese.push(b.point(0.93, y + 0.1, 0.3).toArray(), b.point(1.27, y + 0.1, 0.3).toArray()); }
      b.add('roof', new THREE.BoxGeometry(1.0, 0.08, 0.75), { x: 1.1, y: 1.45, z: 0.36, rx: 0.25, c: 0x64584e });
      b.cyl('plain', 0.17, 0.17, 0.1, 1.1, 1.0, 0.42, { c: 0xe0c060, seg: 10, rx: Math.PI / 2 - 0.3, y: 1.14 });      // ein Laib lehnt immer am Brett
    },
    // Sennerei: Vordach mit Kupferkessel über dem Feuer, zweiter Kamin an der Hauswand
    sennerei(b) {
      for (const x of [-1.25, 1.25]) b.box('wood', 0.15, 2.5, 0.15, x, -0.4, 1.15, { c: 0x5a4330 });
      b.add('roof', new THREE.BoxGeometry(3.0, 0.14, 1.7), { y: 2.3, z: 0.62, rx: 0.26, c: 0x64584e });
      b.box('stone', 2.7, 0.3, 1.3, 0, -0.2, 0.65, { c: 0x8f8a80 });
      b.at(0.3, 0.1, 0.7, 0, () => {
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; b.ball('stone', 0.15, Math.cos(a) * 0.42, 0.08, Math.sin(a) * 0.42, { c: 0x77726a, detail: 0 }); }
        b.ball('fire', 0.17, 0, 0.12, 0, { detail: 0, sy: 0.6 });
        b.add('metal', new THREE.SphereGeometry(0.46, 12, 7, 0, TAU, Math.PI / 2, Math.PI / 2), { y: 0.86, c: 0xc17a3a }); b.cyl('metal', 0.48, 0.46, 0.07, 0, 0.83, 0, { c: 0xd08a45, seg: 12 });
        b.cyl('plain', 0.42, 0.42, 0.02, 0, 0.85, 0, { c: 0xf4f0e2, seg: 12 });
        for (const [x, z] of [[-0.7, -0.25], [0.7, -0.25], [0, 0.4]]) b.beam('wood', [x, 0, z], [0, 1.75, 0], 0.07, { c: 0x4a3524 });
        b.box('metal', 0.03, 0.85, 0.03, 0, 0.9, 0, { c: 0x2a2a2c });
        b.ud.smoke.push(b.point(0, 1.1, 0).toArray().concat(0.4));
      });
      b.box('stone', 0.5, 5.6, 0.46, -1.0, -0.4, 0.23, { c: 0xa49e94 }); b.box('stone', 0.66, 0.14, 0.62, -1.0, 5.2, 0.23, { c: 0x7d776f });
      b.ud.smoke.push(b.point(-1.0, 5.5, 0.23).toArray().concat(1.2));
      b.milkcan(-0.55, 0.1, 0.95); b.milkcan(1.0, 0.1, 0.3);
    },
    // Küche: gemauerter Backofen mit Kuppel und Kamin, Brotschieber, Holzstoß
    kueche(b) {
      b.box('stone', 1.55, 3.5, 1.15, -0.5, -2.6, 0.58, { c: 0xb0a595 });
      b.ball('plaster', 0.74, -0.5, 0.88, 0.58, { sy: 0.78, sz: 0.76, c: 0xe6dccb, detail: 2 });
      b.box('stone', 0.6, 0.46, 0.1, -0.5, 0.9, 1.1, { c: 0x8a857c }); b.box('fire', 0.4, 0.3, 0.06, -0.5, 0.94, 1.15);
      b.box('stone', 0.44, 4.2, 0.42, -0.5, 0.9, 0.22, { c: 0xa49e94 }); b.box('stone', 0.6, 0.14, 0.58, -0.5, 5.1, 0.22, { c: 0x7d776f });
      b.ud.smoke.push(b.point(-0.5, 5.4, 0.22).toArray().concat(1.0));
      b.beam('wood', [0.45, 0, 1.0], [0.3, 1.9, 0.12], 0.05, { c: 0x7d6044 }); b.box('wood', 0.34, 0.03, 0.4, 0.46, 0.02, 1.1, { c: 0x8a6a45 });
      b.woodpile(1.15, 0, 0.3, 0, 4, 0.55);
    },
    // Waffenkammer: Gewehrständer, Schild an der Wand, Fahne
    waffenkammer(b) {
      for (const x of [-0.75, 0.75]) b.box('wood', 0.09, 1.25, 0.34, x, -0.1, 0.22, { c: 0x4a3524 });
      for (const y of [0.2, 1.0]) b.box('wood', 1.6, 0.08, 0.3, 0, y, 0.22, { c: 0x5a4330 });
      for (const x of [-0.45, -0.15, 0.15, 0.45]) { b.beam('wood', [x, 0.28, 0.32], [x, 1.25, 0.14], 0.07, { c: 0x6b4426 }); b.beam('metal', [x, 1.2, 0.15], [x, 1.85, 0.05], 0.04, { c: 0x3a3c40 }); }
      b.cyl('plain', 0.44, 0.44, 0.06, 1.35, 0, 0.06, { rx: Math.PI / 2, y: 1.7, c: 0xa3242b, seg: 14 }); b.cyl('plain', 0.28, 0.28, 0.07, 1.35, 0, 0.07, { rx: Math.PI / 2, y: 1.7, c: 0xf1ece0, seg: 12 });
      b.ball('metal', 0.1, 1.35, 1.7, 0.12, { c: 0x8a8d92, detail: 1 });
      b.beam('wood', [-1.3, 1.5, 0.05], [-1.3, 2.9, 1.25], 0.07, { c: 0x5a4330 });                    // Fahnenstange schräg von der Wand (bleibt unter dem Balkon)
      b.box('plain', 0.04, 0.6, 0.3, -1.3, 2.0, 0.95, { c: 0xa3242b }); b.box('plain', 0.04, 0.6, 0.3, -1.3, 2.0, 0.65, { c: 0xf1ece0 });
    },
  };
  Object.assign(ANNEX, {
    // Sudkessel: gemauerter Herd mit schwarzem Kessel, Kamin an der Wand, Körbe voller Dolden
    sudhuette(b) {
      b.box('stone', 1.5, 3.4, 1.0, -0.45, -2.6, 0.52, { c: 0x9c978d }); b.box('fire', 0.5, 0.28, 0.08, -0.45, 0.2, 1.02);
      b.cyl('metal', 0.46, 0.4, 0.5, -0.45, 0.8, 0.55, { c: 0x2c2c30, seg: 12 }); b.cyl('plain', 0.41, 0.41, 0.02, -0.45, 1.295, 0.55, { c: 0x35163c, seg: 18 });
      b.box('stone', 0.42, 4.3, 0.4, -0.95, 0.8, 0.21, { c: 0xa49e94 }); b.box('stone', 0.58, 0.14, 0.56, -0.95, 5.1, 0.21, { c: 0x7d776f });
      b.ud.smoke.push(b.point(-0.95, 5.4, 0.21).toArray().concat(1.0)); b.ud.smoke.push(b.point(-0.45, 1.5, 0.55).toArray().concat(0.3));
      for (const [x, z] of [[0.8, 0.45], [1.25, 0.8]]) { b.cyl('plain', 0.3, 0.24, 0.3, x, -0.1, z, { c: 0xa9844e, seg: 10 }); b.ball('plain', 0.25, x, 0.2, z, { sy: 0.5, c: 0x2d1438, detail: 1 }); }
      for (let i = 0; i < 4; i++) { b.cyl('plain', 0.06, 0.07, 0.24, 0.55 + i * 0.22, 1.36, 0.14, { c: 0x5b1f55, seg: 7 }); } b.box('wood', 1.0, 0.06, 0.26, 0.88, 1.3, 0.14, { c: 0x7d6044 });
    },
    // Hühnersteige: Häuschen auf Konsolen an der Wand, Leiter, Legenest, ein Stück Zaun
    huehnerstall(b) {
      for (const x of [-0.8, 0.5]) b.beam('wood', [x, 0.5, 0.02], [x, 1.25, 0.75], 0.09, { c: 0x4a3524 });
      b.box('wood', 1.7, 0.1, 0.95, -0.15, 1.25, 0.5, { c: 0x5a4330 }); b.box('wood', 1.5, 0.85, 0.8, -0.15, 1.35, 0.45, { c: 0x9a6a3e });
      b.add('roof', new THREE.BoxGeometry(1.8, 0.08, 1.15), { x: -0.15, y: 2.32, z: 0.5, rx: 0.3, c: 0x7a3f33 });
      b.box('plain', 0.36, 0.4, 0.05, -0.15, 1.36, 0.86, { c: 0x17110c });
      b.beam('wood', [-0.15, 1.33, 0.9], [-0.15, -0.05, 1.3], 0.3, { c: 0x7d6044, t2: 0.04 });
      b.box('wood', 0.5, 0.42, 0.55, 0.98, 1.36, 0.42, { c: 0x86593a });
      for (const x of [0.8, 1.4]) b.cyl('wood', 0.05, 0.06, 1.0, x, -0.3, 1.2, { c: 0x6b5138, seg: 5 }); for (const y of [0.25, 0.55]) b.box('wood', 0.7, 0.05, 0.03, 1.1, y, 1.2, { c: 0x8a6c4c });
      b.ball('plain', 0.4, 0.9, -0.02, 0.55, { sy: 0.3, c: 0xcdb056, detail: 1 });
    },
    // Matratzenlager: Außenstiege zur Dachluke, Schild mit Bett, gelüftete Decken
    lager_gaeste(b) {
      b.beam('wood', [-1.2, -0.1, 0.5], [0.3, 2.3, 0.5], 0.09, { c: 0x5a4330, t2: 0.7 });
      for (let i = 0; i < 6; i++) b.box('wood', 0.3, 0.05, 0.72, -1.05 + i * 0.25, 0.25 + i * 0.37, 0.5, { c: 0x8a6a45 });
      b.box('wood', 0.9, 0.08, 0.8, 0.75, 2.3, 0.45, { c: 0x6b4c30 }); for (const x of [0.4, 1.15]) b.box('wood', 0.1, 2.7, 0.1, x, -0.3, 0.8, { c: 0x4a3524 });
      b.box('wood', 0.8, 1.5, 0.06, 0.75, 2.38, 0.04, { c: 0x4f6b4a });
      b.box('wood', 0.9, 0.07, 0.07, 0.75, 3.15, 0.82, { c: 0x4a3524 }); for (const x of [0.4, 1.15]) b.box('wood', 0.07, 0.8, 0.07, x, 2.38, 0.82, { c: 0x4a3524 });
      b.box('plain', 0.5, 0.5, 0.05, 0.6, 2.75, 0.86, { c: 0xb8322a }); b.box('plain', 0.3, 0.45, 0.05, 1.0, 2.8, 0.86, { c: 0x3f6a9a });
      b.box('plain', 0.7, 0.4, 0.05, -0.9, 2.4, 0.04, { c: 0xeee6cf }); b.box('plain', 0.44, 0.07, 0.06, -0.9, 2.5, 0.05, { c: 0x5a3e28 }); b.box('plain', 0.07, 0.18, 0.06, -1.1, 2.5, 0.05, { c: 0x5a3e28 }); b.box('plain', 0.26, 0.07, 0.06, -0.82, 2.57, 0.05, { c: 0xb8322a });
    },
    // Knechtkammer: kleiner Anbau mit Pultdach, Fenster (nachts Licht), Tür und Kamin; an Stadel und Schober als Schlafboden-Erker mit Stiege
    kammer(b, platz) {
      const loft = platz && (platz.host === 'heustadel' || platz.host === 'heuschober'), y = loft ? 1.75 : 0;
      if (loft) { for (const x of [-1.15, 1.15]) b.box('wood', 0.14, 2.3, 0.14, x, -0.4, 1.0, { c: 0x4a3524 }); b.box('wood', 2.6, 0.12, 1.2, 0, y - 0.12, 0.6, { c: 0x5a4330 });
        b.beam('wood', [-1.9, -0.1, 0.55], [-1.3, y, 0.55], 0.08, { c: 0x5a4330, t2: 0.6 }); for (let i = 0; i < 4; i++) b.box('wood', 0.26, 0.05, 0.62, -1.82 + i * 0.16, 0.25 + i * 0.4, 0.55, { c: 0x8a6a45 }); }
      else b.box('stone', 2.7, 2.9, 1.25, 0, -2.6, 0.62, { c: 0x9c978d });
      b.box('wood', 2.5, 1.95, 1.1, 0, y + (loft ? 0 : 0.3), 0.55, { c: 0x86593a });
      for (let i = 0; i < 4; i++) b.box('plain', 2.54, 0.05, 1.14, 0, y + 0.55 + i * 0.4, 0.55, { c: 0x1d1610 });
      b.add('roof', new THREE.BoxGeometry(2.95, 0.12, 1.75), { y: y + (loft ? 2.2 : 2.5), z: 0.66, rx: 0.3, c: 0x62574d });
      b.window(0.55, y + (loft ? 1.0 : 1.3), 1.1, 0, { w: 0.6, h: 0.6, shutter: 0x2f6b3f, flowers: loft ? 0 : 0xd12a2a });
      if (!loft) { b.door(-0.65, 0.3, 1.1, 0, { w: 0.7, h: 1.6 }); b.box('stone', 0.9, 0.3, 0.4, -0.65, 0, 1.3, { c: 0x8f8a80 }); }
      b.window(loft ? -0.6 : 1.25, y + (loft ? 1.0 : 1.3), loft ? 1.1 : 0.55, loft ? 0 : Math.PI / 2, { w: 0.5, h: 0.5, frame: 0x4a3524 });
      b.box('stone', 0.36, loft ? 1.5 : 2.2, 0.36, 1.0, y + (loft ? 1.7 : 2.0), 0.3, { c: 0xa49e94 }); b.box('stone', 0.5, 0.12, 0.5, 1.0, y + (loft ? 3.2 : 4.2), 0.3, { c: 0x7d776f });
      b.ud.smoke.push(b.point(1.0, y + (loft ? 3.5 : 4.5), 0.3).toArray().concat(0.6));
    },
    // Stallteil im Wohnhaus (Einhof): Stalltor mit Klappe, Futtertrog, Mistgabel, Strohballen, Glocke
    stall(b) {
      b.box('stone', 2.8, 2.85, 0.5, 0, -2.6, 0.25, { c: 0xa7a298 });
      b.box('wood', 1.7, 1.9, 0.1, -0.3, 0.2, 0.5, { c: 0x3b2a1c }); b.box('wood', 1.5, 0.95, 0.08, -0.3, 0.25, 0.55, { c: 0x5c3d24 }); b.box('plain', 1.5, 0.8, 0.04, -0.3, 1.22, 0.5, { c: 0x17110c });
      b.beam('wood', [-1.05, 0.3, 0.6], [0.45, 1.15, 0.6], 0.09, { c: 0x3b2a1c, t2: 0.04 });
      b.add('roof', new THREE.BoxGeometry(2.6, 0.1, 1.1), { x: -0.2, y: 2.35, z: 0.55, rx: 0.3, c: 0x62574d }); for (const x of [-1.3, 0.9]) b.beam('wood', [x, 1.7, 0.05], [x, 2.25, 0.95], 0.08, { c: 0x4a3524 });
      b.box('wood', 1.2, 0.4, 0.5, 0.75, -0.1, 1.0, { c: 0x5a4330 }); b.box('plain', 1.0, 0.06, 0.34, 0.75, 0.28, 1.0, { c: 0xd2b45c });
      b.box('plain', 0.8, 0.55, 0.6, -1.0, -0.1, 1.0, { c: 0xcdb056, ry: 0.2 });
      b.beam('wood', [1.3, -0.1, 0.5], [1.2, 1.6, 0.1], 0.05, { c: 0x7d6044 });
      b.box('metal', 0.03, 0.25, 0.03, 0.9, 2.0, 0.2, { c: 0x2a2a2c }); b.cyl('metal', 0.08, 0.14, 0.2, 0.9, 1.8, 0.2, { c: 0xc9a23a, seg: 8 });
    },
    // Jagdkammer: Geweih an der Wand, Wildgalgen, aufgespanntes Fell
    jagdhuette(b) {
      b.box('wood', 0.36, 0.42, 0.05, -0.9, 1.9, 0.03, { c: 0x3b2a1c }); b.ball('plain', 0.1, -0.9, 2.12, 0.08, { sy: 1.2, c: 0xe8e0cc, detail: 1 });
      for (const q of [-1, 1]) { b.beam('plain', [-0.9 + q * 0.05, 2.2, 0.08], [-0.9 + q * 0.36, 2.62, 0.16], 0.05, { c: 0xdccfae }); b.beam('plain', [-0.9 + q * 0.36, 2.62, 0.16], [-0.9 + q * 0.3, 2.98, 0.12], 0.04, { c: 0xdccfae }); b.beam('plain', [-0.9 + q * 0.2, 2.42, 0.12], [-0.9 + q * 0.2, 2.68, 0.3], 0.035, { c: 0xdccfae }); }
      for (const x of [0.1, 1.3]) b.box('wood', 0.12, 2.5, 0.12, x, -0.3, 0.75, { c: 0x4a3524 });
      b.box('wood', 1.4, 0.11, 0.11, 0.7, 2.1, 0.75, { c: 0x5a4330 });
      b.ball('plain', 0.22, 0.5, 1.3, 0.75, { sy: 2.2, sx: 0.85, c: 0x9a6238, detail: 1 }); for (const q of [-1, 1]) b.box('plain', 0.05, 0.45, 0.05, 0.5 + q * 0.08, 1.68, 0.75, { c: 0x7a4c2a });
      b.box('plain', 0.6, 0.8, 0.03, 0.95, 1.2, 0.05, { c: 0x8a5c36 }); b.box('plain', 0.42, 0.6, 0.035, 0.95, 1.3, 0.06, { c: 0xa3764a });
      b.cyl('wood', 0.3, 0.34, 0.45, -0.9, -0.1, 0.7, { c: 0x8a6a48, seg: 9 });
    },
  });
  // Rückfall für unbekannte Einbautypen: Zunftschild am schmiedeeisernen Ausleger
  function annexSign(b) {
    b.beam('metal', [0, 2.6, 0], [0, 2.6, 1.0], 0.07, { c: 0x26262a }); b.beam('metal', [0, 2.15, 0], [0, 2.6, 0.6], 0.05, { c: 0x26262a });
    b.box('plain', 0.08, 0.6, 0.72, 0, 1.78, 0.62, { c: 0x3b2a1c }); b.box('plain', 0.1, 0.48, 0.6, 0, 1.84, 0.62, { c: 0xdcb44c });
  }
  // Einbau noch im Bau: Gerüststangen mit Laufbrett
  function annexFrame(b) {
    for (const x of [-1.1, 1.1]) { b.cyl('wood', 0.06, 0.07, 3.2, x, -0.4, 1.05, { c: 0xb89a6a, seg: 6 }); b.beam('wood', [x, 1.5, 1.05], [x, 1.5, 0], 0.07, { c: 0xb89a6a }); }
    b.box('wood', 2.5, 0.06, 0.5, 0, 1.55, 0.6, { c: 0xc7a878 }); b.beam('wood', [-1.1, 0.1, 1.05], [1.1, 1.5, 1.05], 0.06, { c: 0xb89a6a }); b.box('wood', 2.4, 0.07, 0.07, 0, 2.5, 1.05, { c: 0xb89a6a });
  }
  // Baugerüst um ein Gebäude (während eines Umbaus)
  function scaffold(type, hAt = () => 0) {
    const def = BUILDINGS[type], w = def.size[0] + 0.5, d = def.size[1] + 0.5, H = def.h + 1.0, b = new MB(), c = 0xb89a6a;
    const nx = Math.max(2, Math.round(w / 2.6)), nz = Math.max(2, Math.round(d / 2.6));
    const pole = (x, z) => { const y = Math.min(0, hAt(x, z)) - 0.4; b.cyl('wood', 0.06, 0.07, H - y, x, y, z, { c, seg: 6 }); };
    for (const sz of [-1, 1]) for (let i = 0; i <= nx; i++) pole(-w / 2 + i * w / nx, sz * d / 2);
    for (const sx of [-1, 1]) for (let i = 1; i < nz; i++) pole(sx * w / 2, -d / 2 + i * d / nz);
    for (let y = 2.1; y < H; y += 2.1) {
      for (const sz of [-1, 1]) { b.box('wood', w + 0.3, 0.08, 0.08, 0, y, sz * d / 2, { c }); b.box('wood', w, 0.05, 0.5, 0, y + 0.08, sz * (d / 2 - 0.28), { c: 0xc7a878 }); }
      for (const sx of [-1, 1]) { b.box('wood', 0.08, 0.08, d + 0.3, sx * w / 2, y, 0, { c }); b.box('wood', 0.5, 0.05, d, sx * (w / 2 - 0.28), y + 0.08, 0, { c: 0xc7a878 }); }
    }
    for (const sz of [-1, 1]) b.beam('wood', [-w / 2, 0.1, sz * d / 2], [-w / 2 + w / nx, 2.1, sz * d / 2], 0.06, { c });
    b.beam('wood', [w / 2, 0.1, -d / 2], [w / 2, 2.1, -d / 2 + d / nz], 0.06, { c });
    b.beam('wood', [w / 2 + 0.5, 0, d / 2 - 1.2], [w / 2, 2.15, d / 2 - 0.4], 0.07, { c, t2: 0.3 });      // Leiter
    b.settle(hAt);
    return b.build();
  }

  // Plätze der Einbauten als Rechtecke in Gebäudekoordinaten (die Stützmauer reicht auch unter leere Plätze)
  const annexSlots = (type, lvl) => slotsOf(type, lvl).concat((() => { const sz = (BUILDINGS[type] || { size: [6, 5] }).size; return [[sz[0] / 2 - 0.3, 0, Math.PI / 2], [-sz[0] / 2 + 0.3, 0, -Math.PI / 2], [0, -sz[1] / 2 + 0.3, Math.PI]]; })());
  const slotPads = (type, lvl) => slotsOf(type, lvl).map(s => { const c = Math.cos(s[2]), sn = Math.sin(s[2]), xs = [], zs = []; for (const [lx, lz] of [[-1.7, 0], [1.7, 0], [-1.7, 1.75], [1.7, 1.75]]) { xs.push(s[0] + lx * c + lz * sn); zs.push(s[1] - lx * sn + lz * c); } return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; });
  // opt.lvl = Ausbaustufe (0 = Grundgebäude). Module rufen wie bisher mit zwei Argumenten auf. opt.raw: ohne Hangausgleich (nur für die Prüfung).
  // opt.ref = das Gebäude selbst (fehlt bei Vorschaubildern) – für Stufen, deren Aussehen vom Standort abhängt (Wasserrad am Bach).
  function model(type, hAt, opt) {
    const o = opt || {}, lv = LV[type], fn = (o.lvl > 0 && lv && lv[Math.min(o.lvl, lv.length) - 1]) || B[type] || B.heustadel, h = hAt || (() => 0);
    const b = new MB(); b.grime = true; b.det = !o.raw && Bau.on(o); let used = false, ref = false;
    const def = BUILDINGS[type] || {}, gAt = (x, z) => { used = true; return h(x, z); };
    if (b.det) b.start(type, def.open ? h : null);
    fn(b, gAt, Object.defineProperty(Object.assign({}, o), 'ref', { get() { ref = true; return o.ref; } }));
    if (b.det) b.finish(used || def.open ? h : null);
    b.same = !used && !ref && !def.open; b.pads = slotPads(type, o.lvl);                        // sieht überall gleich aus: Geometrie darf geteilt werden
    if (hAt && !o.raw) b.settle(h, { terrace: !def.open && !used, pads: slotPads(type, o.lvl) });
    return b;
  }
  const building = (type, hAt, opt) => Bau.on(opt || {}) && opt ? Bau.cached(type, hAt, opt, model) : model(type, hAt, opt).build();
  function annexModels(hostType, list, hAt, lvl) {
    const slots = annexSlots(hostType, lvl);
    return list.map((q, i) => {
      const s = slots[i % slots.length], b = new MB(), platz = { x: s[0], z: s[1], ry: s[2], i, host: hostType }; b.grime = true; if ((b.det = Bau.on({}))) b.start(q.type, hAt);
      b.at(s[0], 0, s[1], s[2], () => { if (!q.done) annexFrame(b); else if (ANNEX[q.type]) ANNEX[q.type](b, platz, hAt || (() => 0)); else annexSign(b); });
      if (b.det) b.finish(hAt);
      return b;
    });
  }
  // Anbauteile eines Wirtsgebäudes: list = [{ type, done }] in fester Reihenfolge → je Einbau eine Gruppe (userData.smoke/cheese in Gebäudekoordinaten)
  const annexes = (hostType, list, hAt, lvl) => annexModels(hostType, list, hAt, lvl).map(b => b.build());
  // Prüfung „schwebt etwas?": Modell samt Einbauten gegen das Gelände hAt → Liste der Teile ohne Halt (leer = gut)
  function floaters(type, hAt, opt = {}) {
    const b = model(type, hAt, opt), extra = [];
    for (const a of annexModels(type, (opt.annex || []).map(t => ({ type: t, done: true })), hAt, opt.lvl)) extra.push(...a.recs);
    return b.floating(hAt, extra);
  }

  // -------------------------------- Figuren --------------------------------
  const SKIN = 0xe2b08c;
  function partMesh(fn) { const b = new MB(); fn(b); const g = b.build(); return g; }
  // Menschen mit festgelegtem Geschlecht (wer.g, dazu wer.haut: 1 braun, 2 dunkel – siehe Leute in 10_data.js): Haut, Haar und bei Mägden Mieder und Rock
  // hängen nur an der Person, nicht am Beruf; Berufskleidung (Farben, Hut, Umhang) tragen alle gleich. Ohne wer.g bleibt alles wie bei älteren Spielständen.
  const TON = [null, [0xaf7b55, 0xa06e4b, 0xba885f], [0x84604a, 0x72503d, 0x916a51]], HAAR = [[0x4a3222, 0x2b2019, 0x8a5a2e, 0x6b4526, 0xa9834a], [0x1d1512, 0x2a1d16], [0x17120f, 0x1f1815]];
  const MIEDER = [0x2f5a48, 0x34506e, 0x6e3448, 0x6a4a2c, 0x4a4468, 0x7a3a2a], ROCK = [0x3e4f5e, 0x5a4636, 0x4c5540, 0x63414a, 0x3c3a48];
  function tracht(look, L, wer, seed) {
    const r = mulberry32(seed * 131 + 77), q = [r(), r(), r(), r(), r(), r()], w = (list, x) => list[Math.floor(x * list.length)], hc = C(L.hair || 0), grau = Math.min(hc.r, hc.g, hc.b) > .26;
    if (!grau) L.hair = w(HAAR[wer.haut || 0], q[0]);   // graues Haar älterer Gäste bleibt
    if (L.beard && !grau) L.beard = L.hair;
    if (wer.g !== 'f') return L;
    L.beard = 0; if (look === 'wanderer') return L;
    if (!L.vest) L.vest = w(MIEDER, q[1]);
    if (look !== 'festgast') L.pants = w(ROCK, q[2]);
    if (look === 'festgast' && L.hat) L.hat = 0;
    if (look === 'knecht') { L.shirt = w([0xf0ebdf, 0xe9e0cc, 0xd8e0e4], q[3]); L.sock = 0xe6dfcf; L.hat = q[4] < .30 ? 0xc2a566 : 0; L.tuch = !L.hat && !wer.haut && q[4] < .62 ? w([0xa8493c, 0x4a6a8a, 0xd9cfb4, 0x5d7a4a], q[5]) : 0; }   // Strohhut, Kopftuch oder bloßes Haar
    return L;
  }
  function human(look, seed = 0, skinOverride, wer) {
    const r = mulberry32(seed * 97 + 5); if (!wer || !wer.g) wer = null;
    const L = {
      vroni: { shirt: 0xf3eee3, vest: 0x8e3439, pants: 0x3e596c, hair: 0xb3945c, sock: 0xf1ece0 },
      sepp: { shirt: 0xeee8da, vest: 0x4f5b3b, pants: 0x4a3828, hair: 0xcfcfca, sock: 0xe6dfcf, hat: 0x38543b, beard: 0xd6d6d0 },
      knecht: { shirt: [0xe9e4d8, 0x90a9c6, 0xb8554a, 0xd9c79a][Math.floor(r() * 4)], vest: 0, pants: 0x5a4330, hair: [0x4a3222, 0x2b2019, 0x8a5a2e][Math.floor(r() * 3)], sock: 0xe6dfcf, hat: r() < 0.6 ? 0x3d3027 : 0 },
      hirte: { shirt: 0x545b4b, vest: 0, pants: 0x3d3329, hair: 0x4a3222, sock: 0x6b6558, hat: 0x2b2722, cape: 0x4f5747 },
      haendler: { shirt: 0x2f4d80, vest: 0x24365a, pants: 0x2a2a30, hair: 0x2b2019, sock: 0x2a2a30, hat: 0x1d1d22, beard: 0x3a2a1f },
    }[look] || (LOOKS[look] && LOOKS[look](r)) || {};
    if (wer) tracht(look, L, wer, seed);
    const skin = skinOverride !== undefined ? skinOverride : wer && wer.haut ? TON[wer.haut][Math.floor(mulberry32(seed * 57 + 9)() * 3)] : [0xd9ad8b, 0xc99a78, 0xe2b999, 0xc39170][seed % 4];
    const h = Characters.build(look, seed, L, skin, wer), { root, body, legL, legR, armL, armR, head } = h;
    // Werkzeuge & Traglasten
    const props = {};
    const prop = (name, parent, fn, x, y, z) => { const g = partMesh(fn); g.position.set(x, y, z); g.visible = false; if(parent.userData.hand){g.userData.held=true;g.position.y+=.515;g.position.z-=.028;parent.userData.hand.add(g);}else parent.add(g); props[name] = g; };
    prop('axe', armR, b => { b.box('wood', 0.026, 0.034, 0.74, 0, -0.02, 0.285, { c: 0x9a7850 }); b.loft('plain', [[-0.098, 0.0062, 0.046], [-0.062, 0.010, 0.036], [-0.022, 0.0165, 0.026], [0.020, 0.018, 0.025], [0.036, 0.015, 0.022]], 0, -0.02, 0.615, { c: 0x55565a }); b.loft('plain', [[-0.118, 0.0012, 0.053], [-0.096, 0.0066, 0.0465]], 0, -0.02, 0.615, { c: 0xa6a8a8 }); }, 0, -0.56, 0);
    prop('saw', armR, b => { b.box('metal', 0.02, 0.12, 0.8, 0, -0.06, 0.4, { c: 0x9a9da2 }); b.box('wood', 0.04, 0.16, 0.1, 0, -0.08, 0, { c: 0x5a4330 }); }, 0, -0.56, 0);
    prop('ladle', armR, b => { b.box('wood', 0.04, 0.9, 0.04, 0, -0.9, 0.05, { c: 0x7d6044 }); }, 0, -0.56, 0);
    prop('staff', armR, b => { b.cyl('wood', 0.016, 0.019, 1.7, 0, -0.9, 0.06, { c: 0x6b4c30, seg: 6 }); }, 0, -0.56, 0);
    prop('milch', body, b => { b.cyl('metal', 0.14, 0.16, 0.36, 0, 0, 0, { c: 0xb9bcc0 }); b.cyl('metal', 0.08, 0.14, 0.1, 0, 0.36, 0, { c: 0xb9bcc0 }); }, 0, 0.82, 0.36);
    prop('kaese', body, b => { b.cyl('plain', 0.24, 0.24, 0.13, 0, 0, 0, { c: 0xf0dc8a, seg: 12 }); }, 0, 0.98, 0.38);
    prop('korb', body, b => { b.cyl('plain', 0.2, 0.15, 0.2, 0, 0, 0, { c: 0xa9844e, seg: 9 }); b.ball('plain', 0.18, 0, 0.2, 0, { sy: 0.5, c: 0x2d1438, detail: 1 }); }, 0, 0.9, 0.38);
    prop('stamm', body, b => { b.cyl('wood', 0.12, 0.13, 1.7, 0, 0, 0, { rx: Math.PI / 2, y: 0, c: 0x6a4a30, seg: 7 }); }, 0.26, 1.5, 0);
    if (look === 'hirte') props.staff.visible = true;
    root.scale.setScalar(1.22);
    return Object.assign(h, { props, look, t: r() * 10, lastCarry: null });
  }
  function hold(h,side,item){return Characters.hold(h,side,item);}
  function animateHuman(h, anim, dt, carry, speed) { Characters.animate(h, anim, dt, carry, speed); }

  // --------------------------------- Tiere ---------------------------------
  function quadruped(kind, hue = 0) { return Actors.animal(kind, hue); }
  function canine(kind, seed = 0) { return Actors.animal(kind, seed); }
  function animateQuad(q, anim, dt, speed) { Actors.animate(q, anim, dt, speed); }

  // ------------------------------ Kleinteile -------------------------------
  // Holunderstrauch: bogige Äste aus einem Wurzelstock, Fiederblätter (fünf gefaltete Blättchen) über einer buckligen Krone,
  // darunter ein dunkler Kern gegen Durchblicke. Je Laubpunkt merkt sich userData.tone den Farbton (Herbstfärbung in 36_gfx.js).
  function bush(seed) {
    const r = mulberry32(seed * 31 + 7), b = new MB(), umbels = [], V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
    const lob = [0, 1, 2].map(() => r() * TAU), CY = 1.55;
    // Kronenrand in Richtung (Winkel a, Höhe v = -1 … 1): unregelmäßig gebuckelt, unten schmaler
    const rim = (a, v) => {
      const k = 1 + 0.13 * Math.sin(a * 2 + lob[0]) + 0.10 * Math.sin(a * 3 + lob[1] + v * 2) + 0.07 * Math.sin(a * 5 + lob[2] - v * 3), h = Math.sqrt(Math.max(0, 1 - v * v));
      const w = (v < 0 ? 1.62 - 0.35 * v * v : 1.62) * k * h;
      return V(Math.cos(a) * w, CY + v * (v < 0 ? 1.12 : 1.5 * (0.9 + 0.1 * k)), Math.sin(a) * w);
    };
    // Äste: je Trieb ein Bogen, der sich verjüngt, mit Seitenzweigen
    const limb = (p, q, ra, rb) => { const d = q.clone().sub(p), l = d.length(), m = p.clone().add(q).multiplyScalar(0.5);
      b.add('timber', new THREE.CylinderGeometry(rb, ra, l * 1.04, 5, 1), { x: m.x, y: m.y, z: m.z, q: new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), c: 0x6b5b48 }); };
    const N = 7;
    for (let i = 0; i < N; i++) {
      const a = i / N * TAU + r() * 0.6, tip = rim(a, 0.15 + r() * 0.75).multiplyScalar(0.92), p0 = V(Math.cos(a) * 0.16, -0.15, Math.sin(a) * 0.16), bend = V(tip.x * 0.32, tip.y * 0.72, tip.z * 0.32);
      const at = t => p0.clone().multiplyScalar((1 - t) * (1 - t)).add(bend.clone().multiplyScalar(2 * t * (1 - t))).add(tip.clone().multiplyScalar(t * t)), ra = 0.075 + r() * 0.03;
      for (let k = 0; k < 4; k++) limb(at(k / 4), at((k + 1) / 4), ra * (1 - k * 0.21), ra * (1 - (k + 1) * 0.21));
      for (let k = 0; k < 5; k++) { const t = 0.4 + k * 0.13, o = at(t), e = rim(a + (r() - 0.5) * 1.7, r() * 1.1 - 0.2).multiplyScalar(0.9); e.lerp(o, 0.25); limb(o, e, ra * 0.38, 0.012); }
    }
    const g = b.build();
    // Laub
    const pos = [], nor = [], col = [], uv = [], tone = [], greens = [0x44672a, 0x395924, 0x55762f, 0x304e20].map(C);
    const vert = (p, n, c, k, t) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); col.push(c.r * k, c.g * k, c.b * k); uv.push(0, 0); tone.push(t); };
    const core = new THREE.IcosahedronGeometry(1, 2), cp = core.attributes.position;
    for (let i = 0; i < cp.count; i++) { const d = V(cp.getX(i), cp.getY(i), cp.getZ(i)), q = rim(Math.atan2(d.z, d.x), clamp(d.y, -0.999, 0.999)); q.y = CY + (q.y - CY) * 0.62; q.x *= 0.6; q.z *= 0.6; vert(q, d, greens[3], 0.3, 3); }
    core.dispose();
    const leaflet = (o, dir, up, len, wid, n, c, k, t) => {
      // spitz-eiförmig: je Hälfte (zur Mittelrippe gefaltet) breiteste Stelle bei einem Drittel, dann lang zugespitzt
      const side = V(0, 0, 0).crossVectors(dir, up).normalize(), pt = (f, w, h) => o.clone().addScaledVector(dir, len * f).addScaledVector(side, w).addScaledVector(up, len * h), tip = pt(1, 0, -0.2);
      for (const sg of [1, -1]) {
        const e1 = pt(0.3, sg * wid, 0.09), e2 = pt(0.66, sg * wid * 0.72, 0.03), nn = n.clone().addScaledVector(side, -sg * 0.3).normalize();
        const tri = (p, kp, q, kq, w, kw) => { vert(p, nn, c, k * kp, t); if (sg > 0) { vert(q, nn, c, k * kq, t); vert(w, nn, c, k * kw, t); } else { vert(w, nn, c, k * kw, t); vert(q, nn, c, k * kq, t); } };
        tri(o, 0.72, e1, 1.02, e2, 1.08); tri(o, 0.72, e2, 1.08, tip, 1.16);
      }
    };
    const NL = 470;
    for (let i = 0; i < NL; i++) {
      const v = 1 - 1.72 * Math.pow((i + 0.5) / NL, 1.12), a = i * 2.39996 + r() * 0.5, deep = i % 3 ? r() * 0.12 : 0.16 + r() * 0.16, base = rim(a, v), out = base.clone().sub(V(0, CY, 0)).normalize();
      base.sub(V(0, CY, 0)).multiplyScalar(0.98 - deep).add(V(0, CY, 0));
      // Blattstiel zeigt nach außen und hängt etwas über
      const dir = out.clone().add(V((r() - 0.5) * 1.3, 0.25 - r() * 1.0 - 0.3 * Math.max(0, v), (r() - 0.5) * 1.3)).normalize(), side = V(0, 0, 0).crossVectors(dir, UP).normalize(), up = V(0, 0, 0).crossVectors(side, dir).normalize();
      const n = up.clone().multiplyScalar(0.55).add(out).normalize(), t = Math.floor(r() * 4), c = greens[t], sz = 0.85 + r() * 0.4;
      const k = (0.62 + 0.42 * clamp((base.y - 0.5) / 2.4, 0, 1)) * (1 - deep * 1.7) * (0.88 + r() * 0.26);
      for (const [f, sg, l] of [[0.10, 1, 0.24], [0.10, -1, 0.24], [0.25, 1, 0.26], [0.25, -1, 0.26], [0.34, 0, 0.31]]) {
        const o = base.clone().addScaledVector(dir, f * sz), d = dir.clone().addScaledVector(side, sg * 1.15).normalize();
        leaflet(o, d, up, l * sz, 0.078 * sz, n, c, k, t);
      }
    }
    const geo = new THREE.BufferGeometry();
    for (const [n, d, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) geo.setAttribute(n, new THREE.Float32BufferAttribute(d, k));
    const leaf = new THREE.Mesh(geo, M.leaf); leaf.castShadow = leaf.receiveShadow = true; leaf.userData.tone = Uint8Array.from(tone); g.add(leaf);
    // Reife Dolden: rote Doldenstiele, daran flache Teller aus einzelnen Beeren; sie hängen am Kronenrand
    for (let i = 0; i < BALANCE.bushMax * 3; i++) {
      const a = i * 2.39996 + lob[0] + r() * 0.5, v = -0.3 + 0.95 * ((i * 5) % 12) / 11, R = rim(a, v), out = V(R.x, 0, R.z).normalize();
      const u = partMesh(m => {
        const hub = [0, 0.02, 0]; m.beam('plain', [0, 0.05, -0.3], hub, 0.018, { c: 0x5a2c30 });
        for (let k = 0; k < 5; k++) { const w = k / 5 * TAU + r() * 0.5; m.beam('plain', hub, [Math.cos(w) * 0.17, -0.07, Math.sin(w) * 0.17], 0.012, { c: 0x6e2a36 }); }
        for (let k = 0; k < 24; k++) { const w = k * 2.39996, d = 0.25 * Math.sqrt((k + 0.4) / 24); m.ball('plain', 0.042 + r() * 0.014, Math.cos(w) * d, -0.03 - d * d * 1.3 + (r() - 0.5) * 0.05, Math.sin(w) * d, { c: [0x1c0f28, 0x2a1438, 0x150b1e][k % 3], detail: 0 }); }
      });
      u.position.copy(R).addScaledVector(out, 0.24); u.rotation.set(0.75, Math.atan2(out.x, out.z), 0, 'YXZ'); u.scale.setScalar(1.05 + r() * 0.3);
      g.add(u); umbels.push(u);
    }
    return { g, umbels };
  }
  function cheeseWheel() { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 14), new THREE.MeshStandardMaterial({ color: 0xf2e6b0, roughness: 0.6 })); m.castShadow = true; return m; }
  function ghost(type, hAt) {
    const g = building(type, hAt, { plain: true });       // Baugeist: schlichte Formen, sonst überlagern sich die durchsichtigen Teile
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.material = M.ghostOk; o.renderOrder = 5; } });
    return g;
  }
  return { initMaterials, building, human, hold, animateHuman, quadruped, canine, animateQuad, bush, cheeseWheel, ghost, MB, B, LV, ANNEX, ANNEX_SLOTS, annexes, scaffold, floaters, LOOKS, C, partMesh, get M() { return M; } };
})();
