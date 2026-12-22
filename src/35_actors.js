// Original animal anatomy, sculpted from explicit dimensions. All coordinates,
// coat markings, rigs and detail meshes are authored in this repository.
// Maße in Metern vor der Gesamtskalierung; +z = vorn, y = 0 Boden. Beinfolge: vorn links, vorn rechts, hinten links, hinten rechts.
const Actors = (() => {
  const E = Organic.ellipsoid, S = Organic.segment, chain = Organic.chain, V = (x, y, z) => new THREE.Vector3(x, y, z), mixC = new THREE.Color();
  const bone = (parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent.add(b); return b; };
  // weiches Wertrauschen im Raum für Fellzeichnung und Tönung
  const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967295; };
  const noise = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let u = x - X, v = y - Y, w = z - Z; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
    const f = k => lerp(lerp(h3(X, Y, Z + k), h3(X + 1, Y, Z + k), u), lerp(h3(X, Y + 1, Z + k), h3(X + 1, Y + 1, Z + k), u), v); return lerp(f(0), f(1), w);
  };
  const mix = (...a) => { mixC.set(a[0]); for (let i = 1; i < a.length; i += 2) mixC.lerp(Models.C(a[i]), clamp(a[i + 1], 0, 1)); return mixC; };

  // ------------------------------ Kleinteile --------------------------------
  // Ohrmuschel: Ansatz p, Richtung d, Öffnung n; außen Fell, innen helle Haut. fall = hängt zur Spitze hin über
  function ear(K, bn, p, d, n, len, width, o) {
    const P = V(...p), D = V(...d).normalize(), N = V(...n); N.addScaledVector(D, -N.dot(D)).normalize(); const X = V(0, 0, 0).crossVectors(D, N).normalize();
    const g = Organic.sheet(10, 8, (u, v) => {
      const s = u * 2 - 1, w = width * Math.pow(Math.sin(Math.PI * Math.min(.985, v * (o.spitz || .84) + .15)), o.form || .85), q = P.clone().addScaledVector(D, len * v).addScaledVector(X, s * w).addScaledVector(N, (o.cup === undefined ? .55 : o.cup) * w * s * s);
      q.y -= (o.fall || 0) * v * v; q.addScaledVector(N, (o.vor || 0) * v * v); return q;
    }, .007);
    K.add(g, { bone: bn, himmel: .8, stoffAt: (x, y, z, a, b, c) => a * N.x + b * N.y + c * N.z > .15 ? [.35, .8, 0, 1] : [.95, .9, 0, 1], colorAt: (x, y, z, a, b, c) => mix(a * N.x + b * N.y + c * N.z > .15 ? o.innen : o.c), len: o.len || 0 });
  }
  // Auge: dunkle, spiegelnde Kugel unter einem oberen und unteren Lid
  function eye(K, bn, x, y, z, r, o = {}) {
    for (const s of [-1, 1]) {
      const out = V(s * (o.seit === undefined ? .86 : o.seit), .10, o.vorn === undefined ? .5 : o.vorn).normalize(), c = V(s * x, y, z), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), out), M = new THREE.Matrix4().compose(c, q, V(1, 1, 1));
      K.add(new THREE.SphereGeometry(r, 14, 10), { bone: bn, matrix: M, stoff: 'auge', colorAt: (a, b, d) => { const t = out.x * (a - c.x) + out.y * (b - c.y) + out.z * (d - c.z); return mix(o.iris || 0x2a1a10, 0x070504, t > r * .82 ? 1 : 0); } });
      const lid = (y0, y1, w) => { const pts = []; for (let i = 0; i <= 8; i++) { const a = lerp(-1.25, 1.25, i / 8); pts.push(V(Math.sin(a) * r * w, lerp(y0, y1, Math.cos(a)) * r, Math.cos(a) * r * .92 + r * .12)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, r * .27, 6); };
      K.add(lid(.1, .92, 1.12), { bone: bn, matrix: M, stoff: 'skin', color: o.lid || 0x2a211b }); K.add(lid(-.1, -.86, 1.08), { bone: bn, matrix: M, stoff: 'skin', color: o.lid || 0x2a211b });
    }
  }
  // Gespaltene Klaue: zwei schmale, nach vorn spitz zulaufende Schalen mit Spalt, dahinter Afterklauen
  function claws(K, bn, x, z, w, h, len, c, after) {
    for (const s of [-1, 1]) {
      const g = Organic.sheet(4, 12, (u, v) => { const a = u * TAU, front = Math.cos(a), k = lerp(1, .72, v), sx = Math.sin(a) * w * .245 * k; return V(x + s * w * .27 + sx - (front > 0 ? s * front * w * .06 : 0), lerp(0, h * (front > 0 ? 1 : .75), v), z + (front > 0 ? front * len * .55 * lerp(1, .55, v) : front * len * .38) + v * -len * .10); });
     
      K.add(g, { bone: bn, stoff: 'horn', colorAt: (X, y) => mix(c, 0xb0a084, y < h * .16 ? .25 : 0) });
      if (after) K.add(new THREE.SphereGeometry(w * .13, 8, 6), { bone: bn, matrix: new THREE.Matrix4().makeTranslation(x + s * w * .24, h * 1.55, z - len * .42), stoff: 'horn', color: c });
    }
  }
  const hoof = (K, bn, x, z, w, h, len, c) => { const g = Organic.sheet(4, 16, (u, v) => { const a = -u * TAU, f = Math.cos(a); return V(x + Math.sin(a) * w * .5 * lerp(1, .82, v), lerp(0, h, v), z + f * len * .5 * lerp(1, .74, v) - v * len * .12); }); K.add(g, { bone: bn, stoff: 'horn', color: c }); };
  // Haarbüschel aus schmalen, gebogenen Strähnen
  function tuft(K, bn, n, at, o) {
    const r = mulberry32(o.seed || 5);
    for (let i = 0; i < n; i++) {
      const [p, d, len] = at(i / n, r), A = V(...p), D = V(...d), side = V(D.z, 0, -D.x).add(V(.001, 0, 0)).normalize().applyAxisAngle(D.clone().normalize(), r() * 3), w = (o.w || .012) * (.7 + r() * .6), fall = o.fall === undefined ? .3 : o.fall;
      const g = Organic.sheet(4, 2, (u, v) => A.clone().addScaledVector(D, len * v).addScaledVector(side, (u - .5) * 2 * w * (1 - v * v * .92)).add(V(0, -fall * len * v * v, 0)), .004, 1), k = .8 + r() * .35;
      K.add(g, { bone: bn, weight: o.weight, stoff: 'hair', colorAt: () => mix(o.c).multiplyScalar(k) });
    }
  }

  // ------------------------------- Bauformen --------------------------------
  // Jede Art liefert Skelettpunkte (Beine: Hüfte, Knie/Sprunggelenk, Fessel), Anatomie-Volumen, Farben und Kleinteile.
  const legLine = (s, pts, r, up, lo, ft, k) => {   // pts: Ellbogen/Knie oben → Gelenk → Fessel → Kronrand, r: Dicken
    const P = pts.map(p => [s * p[0], p[1], p[2]]);
    return [S(P[0], P[1], r[0], r[1], up, { k }), E(P[1], [r[1] * 1.06, r[1] * 1.35, r[1] * 1.16], lo, 0, 0, { k }), S(P[1], P[2], r[2], r[3], lo, { k }), E(P[2], [r[3] * 1.16, r[3] * 1.2, r[3] * 1.3], ft, 0, 0, { k }), S(P[2], P[3], r[3], r[4], ft, { k })];
  };
  const KINDS = {
    cow(seed) {
      const hue = seed % 3, vary = Math.floor(seed / 3) % 4, ox = vary * 7.7 + hue * 3.1;
      const coat = [0x7a4425, 0x53291a, 0x776b5d][hue], dark = [0x5c301b, 0x381a10, 0x4a4038][hue], horn = 0xcfc3a2;
      const fleck = [
        (x, y, z) => { const n = noise(x * 2.1 + ox, y * 1.9 + ox, z * 1.9) + .30 * noise(x * 6 + ox, y * 6, z * 6 + ox); return clamp(.5 + (n - .70) * 2.6 + smooth(.55, .30, y) * .8 + smooth(1.02, 1.16, z - Math.abs(x) * .7) * 1.0 + smooth(.74, .60, y) * .5, 0, 1); },              // Fleckvieh: Decke in Platten, Kopf und Beine weiß
        (x, y, z) => { const n = (noise(x * 5 + ox, y * 5, z * 5) - .5) * .35; return z > .62 ? 0 : clamp(Math.max(smooth(.15, .035, Math.abs(x) + n * .3) * smooth(1.1, 1.3, y) * smooth(.52, .3, z), smooth(.76, .62, y + n * .5) * smooth(.60, .77, y + .12) * smooth(.5, .2, z + n), smooth(-.70, -.80, z + n * .3 - Math.abs(x) * .1) * smooth(.55, .7, y), z < -.3 ? smooth(.07, 0, Math.abs(y - .74 + n * .2)) * .9 : 0), 0, 1); },   // Pinzgauer: weißer Aalstrich, Bauch und Schenkelband
        () => 0,                                                                                        // Grauvieh: ohne Flecken, dunkler Vorderkörper, Mehlmaul
      ][hue];
      return {
        scale: 1.12, size: 1.25, headAt: [0, 1.23, .64], poll: [0, 1.47, 1.0], jaw: [0, 1.34, 1.08], ears: [[.115, 1.475, .985]], cells: [.052, .12], uvY: 1.1, wide: 1,
        tail: [[0, 1.355, -.86], [0, 1.08, -.93], [0, .74, -.915]],
        front: { x: .185, hip: [1.0, .42], knee: [.49, .445], foot: [.175, .43], hoof: .47 }, rear: { x: .195, hip: [1.03, -.56], knee: [.55, -.745], foot: [.175, -.70], hoof: -.655 },
        blend: .075, grid: [.023, [[-9, .032], [.6, .027], [1.1, .02]], [[-9, .033], [.86, .018]]],
        shapes(id) {
          const L = [E([0, 1.06, .20], [.255, .345, .40], 0), E([0, 1.00, -.17], [.315, .335, .43], 0), E([0, 1.12, -.58], [.225, .22, .27], 0), ...chain([[0, 1.33, .34], [0, 1.315, 0], [0, 1.335, -.50], [0, 1.33, -.80]], [.075, .062, .07, .05], 0),
            E([0, 1.14, .55], [.155, .28, .20], 0, .3), E([0, .77, .44], [.13, .14, .22], 0), E([0, 1.31, .80], [.112, .20, .21], 1, .55), E([0, 1.325, .60], [.085, .12, .24], 0, .15, 0, { k: .12 }),
            E([0, .96, .69], [.024, .22, .13], 0, .4, 0, { k: .06 }), E([0, 1.11, .86], [.022, .15, .12], 1, .6, 0, { k: .06 }),        // Wamme
            E([0, 1.465, 1.035], [.108, .098, .115], id.poll), E([0, 1.42, 1.11], [.104, .085, .10], id.poll), S([0, 1.40, 1.15], [0, 1.255, 1.345], .083, .070, id.poll, { k: .05 }), E([0, 1.33, 1.10], [.070, .115, .105], id.poll, .3),
            E([0, 1.212, 1.392], [.098, .068, .070], id.poll, .45, 0, { k: .04 }), S([0, 1.26, 1.15], [0, 1.155, 1.36], .056, .050, id.jaw, { k: .035 }), E([0, .72, -.47], [.135, .125, .18], 0, -.15, 0, { k: .04 })];
          for (const s of [-1, 1]) L.push(E([s * .165, 1.262, -.43], [.062, .038, .085], 0, 0, 0, { k: .14 }), E([s * .10, 1.225, -.80], [.055, .055, .06], 0, 0, 0, { k: .10 }), E([s * .175, 1.08, .36], [.085, .25, .15], 0, .15), E([s * .095, 1.432, 1.11], [.034, .036, .046], id.poll, 0, 0, { k: .03 }));
          return L;
        },
        front_(s, u, l, f) { return [E([s * .185, .86, .42], [.078, .17, .115], u), ...legLine(s, [[.185, .80, .42], [.185, .49, .445], [.185, .175, .43], [.185, .08, .455]], [.076, .052, .044, .037, .043], u, l, f, .03)]; },
        rear_(s, u, l, f) { return [E([s * .165, 1.0, -.60], [.115, .25, .20], u, -.1), E([s * .19, .82, -.51], [.082, .15, .125], u), ...legLine(s, [[.195, .80, -.53], [.198, .55, -.735], [.196, .175, -.70], [.196, .08, -.67]], [.085, .05, .047, .038, .043], u, l, f, .03), E([s * .198, .585, -.782], [.032, .05, .036], l, 0, 0, { k: .03 })]; },
        fleck, color(x, y, z) {
          const n = noise(x * 9, y * 9, z * 5) - .5; let c;
          if (hue === 2) c = mix(coat, 0x2e2722, smooth(.45, .95, z) * .62 + smooth(.95, .55, y) * .45, 0x9c8f7e, smooth(.10, 0, Math.abs(x)) * smooth(1.2, 1.32, y) * .55 + smooth(.8, .64, y) * smooth(.4, .2, Math.abs(x)) * smooth(.4, .1, Math.abs(z)) * .6, 0xcfc4b0, smooth(.115, .075, Math.hypot(y - 1.27, z - 1.29)) * .9);
          else c = mix(coat, dark, smooth(.05, .3, n) * .5 + smooth(.8, 1.1, z) * .2 + smooth(.7, .4, y) * .35);
          c.multiplyScalar(1 + n * .22);
          c.lerp(Models.C(hue === 2 ? 0x2c2624 : 0xa8786a), smooth(1.345, 1.385, z + (1.21 - y) * .45) * (y < 1.29 ? 1 : 0));                         // Flotzmaul
          c.lerp(Models.C(0xc08d7c), smooth(.85, .72, y) * smooth(1.35, 1.0, Math.hypot(x / .145, (y - .72) / .135, (z + .47) / .19)));   // Euter
          return c;
        },
        stoff(x, y, z) { if (z > 1.36 && y < 1.285 && z + (1.21 - y) * .45 > 1.375) return [.05, .24, 0, 1]; if (y < .84 && Math.hypot(x / .145, (y - .72) / .135, (z + .47) / .19) < 1.15) return [.1, .6, 0, 1]; return y < .74 || z > 1.0 ? [.63, .84, 0, 1] : [.65, .84, 0, 0]; },
        fleckOff: (x, y, z) => z + (1.21 - y) * .45 > 1.36 || y < .84 && Math.hypot(x / .145, (y - .72) / .135, (z + .47) / .19) < 1.12,
        details(K, id) {
          const nose = hue === 2 ? 0x181312 : 0x5b3630;
          eye(K, id.poll, .113, 1.437, 1.128, .021, { lid: hue === 2 ? 0x1c1614 : 0x4a2c20 });
          for (const s of [-1, 1]) {
            ear(K, id.ears[s < 0 ? 0 : 1], [s * .115, 1.478, .99], [s, .06, -.12], [s * .12, -.25, 1], .215, .062, { c: hue ? dark : coat, innen: 0xa88470, fall: .035 });
            const hornG = (() => { const path = new THREE.CatmullRomCurve3([V(s * .075, 1.525, .995), V(s * .165, 1.575, 1.0), V(s * .245, 1.655, 1.045), V(s * .255, 1.775, 1.09)]), g = new THREE.TubeGeometry(path, 14, 1, 9, false), p = g.attributes.position; for (let j = 0; j <= 14; j++) { const c = path.getPointAt(j / 14), t = j / 14, r = lerp(.034, .004, Math.pow(t, 1.15)) * (1 + (t < .3 ? .05 * Math.sin(t * 90) : 0)); for (let i = 0; i <= 9; i++) { const k = j * 10 + i; p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r); } } g.computeVertexNormals(); return g; })();
            K.add(hornG, { bone: id.poll, stoff: 'horn', colorAt: (x, y) => mix(horn, 0x2c2620, smooth(1.655, 1.745, y), 0x8a7a5c, smooth(1.60, 1.53, y) * .6) });
            const no = new THREE.SphereGeometry(1, 9, 7); K.add(no, { bone: id.poll, matrix: new THREE.Matrix4().compose(V(s * .052, 1.243, 1.447), new THREE.Quaternion().setFromEuler(new THREE.Euler(-.5, s * .5, s * .6)), V(.021, .012, .010)), stoff: 'nass', color: 0x1c0f0d });
            for (const z of [-.545, -.40]) K.mb(0, b => b.loft('skin', [[0, .010, .010], [.02, .014, .014], [.07, .015, .015], [.085, .012, .012]], s * .062, .545, z, { c: 0xb27e6e, seg: 7 }));
          }
          K.mb(id.poll, b => b.curve('skin', [[-.085, -.297, .345], [-.05, -.312, .415], [0, -.316, .442], [.05, -.312, .415], [.085, -.297, .345]], [.004, .006, .004], { c: nose }));
          tuft(K, id.poll, 34, (t, r) => [[(r() - .5) * .13, 1.545 + r() * .012, 1.0 + r() * .06], [(r() - .5) * .9, .10 + r() * .25, .9], .06 + r() * .05], { c: hue ? dark : 0xb09a74, w: .008, fall: 1.1, seed: 3 });
          tuft(K, id.tail[2], 26, (t, r) => { const a = t * 17; return [[Math.sin(a) * .012, .80 - r() * .12, -.918 + Math.cos(a) * .012], [Math.sin(a) * .16, -1, Math.cos(a) * .14], .26 + r() * .16]; }, { c: hue === 0 ? 0xd8c9ab : 0x2a201a, w: .016, fall: 0, seed: 9 });
          // Glocke am breiten, bestickten Lederriemen
          const band = (u, v) => { const a = u * TAU, ca = Math.cos(a), sa = Math.sin(a), y = 1.225 + ca * .222 - (ca < 0 ? .035 : 0), w = (v - .5) * .062; return V(sa * (.136 + .012 * -ca), y - w * .5, .765 - ca * .135 + w * .9 + (ca < 0 ? .03 * ca * ca : 0)); };
          K.add(Organic.sheet(2, 30, (u, v) => band(1 - u, v), .012), { bone: 1, stoff: 'leather', color: 0x3a2415 });
          for (const v of [.18, .82]) K.add(Organic.sheet(1, 30, (u, w) => { const p = band(1 - u, v + (w - .5) * .12), a = (1 - u) * TAU; p.x += Math.sin(a) * .004; p.y += Math.cos(a) * .004; return p; }, .004), { bone: 1, stoff: 'cloth', color: hue === 1 ? 0xb9a678 : 0x8c2f26 });
          K.mb(id.glocke, b => { b.loft('metal', [[-.185, .068, .060], [-.178, .071, .062], [-.10, .060, .050], [-.02, .046, .036], [-.004, .030, .022], [0, .001, .001]], 0, 0, 0, { c: 0x8f7038, seg: 16 }); b.loft('metal', [[-.186, .071, .062], [-.172, .075, .066], [-.160, .070, .061]], 0, 0, 0, { c: 0xa98a48, seg: 16 }); b.ball('metal', .018, 0, -.185, 0, { c: 0x4a4038 }); b.curve('metal', [[-.022, -.004, 0], [-.018, .026, 0], [.018, .026, 0], [.022, -.004, 0]], [.006, .006], { c: 0x6a5a3a }); });
        },
        glocke: [0, .945, .845],
        hoof(K, bn, s, front) { const f = front ? this.front : this.rear; claws(K, bn, s * f.x, f.hoof, .125, .085, .145, hue ? 0x2b2622 : 0x5a4c3a, true); },
      };
    },
    donkey() {
      const coat = 0x6e655b, pale = 0xb9ad98;
      return {
        scale: 1.1, size: 1.1, headAt: [0, 1.18, .50], poll: [0, 1.60, .80], jaw: [0, 1.46, .86], ears: [[.062, 1.70, .755]], cells: [.05, .12], uvY: 1.05,
        tail: [[0, 1.20, -.74], [0, .96, -.80], [0, .66, -.795]],
        front: { x: .145, hip: [.90, .36], knee: [.47, .375], foot: [.155, .355], hoof: .395 }, rear: { x: .15, hip: [.95, -.50], knee: [.53, -.665], foot: [.155, -.615], hoof: -.575 },
        blend: .065, grid: [.021, [[-9, .032], [.8, .027], [1.2, .02]], [[-9, .031], [.68, .018]]],
        shapes(id) {
          const L = [E([0, .97, .16], [.20, .285, .33], 0), E([0, .95, -.16], [.235, .27, .36], 0), E([0, 1.03, -.49], [.185, .205, .25], 0), ...chain([[0, 1.215, .28], [0, 1.18, 0], [0, 1.205, -.45]], [.055, .05, .055], 0),
            E([0, 1.08, .43], [.12, .24, .17], 0, .35), E([0, 1.30, .58], [.095, .23, .15], 1, .55), E([0, 1.46, .70], [.078, .14, .115], 1, .5),
            E([0, 1.60, .815], [.082, .092, .105], id.poll), S([0, 1.555, .87], [0, 1.34, 1.045], .078, .057, id.poll, { k: .045 }), E([0, 1.475, .87], [.055, .125, .10], id.poll, .4), E([0, 1.30, 1.085], [.064, .058, .066], id.poll, .5, 0, { k: .035 }), S([0, 1.40, .93], [0, 1.262, 1.045], .046, .038, id.jaw, { k: .03 })];
          for (const s of [-1, 1]) L.push(E([s * .13, .99, .30], [.07, .22, .13], 0, .15), E([s * .073, 1.575, .885], [.028, .032, .040], id.poll, 0, 0, { k: .025 }));
          return L;
        },
        front_(s, u, l, f) { return [E([s * .143, .78, .355], [.062, .15, .095], u), ...legLine(s, [[.145, .72, .36], [.145, .47, .375], [.145, .155, .355], [.145, .075, .38]], [.058, .042, .034, .029, .036], u, l, f, .03)]; },
        rear_(s, u, l, f) { return [E([s * .125, .92, -.52], [.095, .22, .17], u, -.1), E([s * .145, .76, -.44], [.066, .13, .105], u), ...legLine(s, [[.148, .74, -.46], [.15, .53, -.655], [.15, .155, -.615], [.15, .075, -.59]], [.068, .042, .037, .030, .036], u, l, f, .03), E([s * .15, .56, -.695], [.026, .045, .03], l, 0, 0, { k: .03 })]; },
        color(x, y, z) {
          const n = noise(x * 9, y * 9, z * 5) - .5, stripe = Math.max(smooth(.030, .012, Math.abs(x)) * (z < .35 && y > 1.1 ? 1 : 0), smooth(.034, .016, Math.abs(z - .27 + (1.2 - y) * .05)) * smooth(.72, .84, y) * (y > .8 ? 1 : 0));
          const c = mix(coat, pale, smooth(.80, .69, y) * smooth(.22, .1, Math.abs(x)) * .9 + smooth(1.0, 1.045, z) + (z > .8 ? smooth(.062, .04, Math.hypot(y - 1.575, z - .90)) * .85 : 0), 0x2c2520, stripe * .8);
          if (y < .5) c.lerp(Models.C(0x4a423a), .25 + .25 * smooth(.08, .0, Math.abs(y % .11 - .05)));
          return c.multiplyScalar(1 + n * .2);
        },
        stoff: (x, y, z) => z > 1.11 && y < 1.32 ? [.2, .45, 0, 1] : [.72, .92, 0, y < .72 || z > .55 ? 1 : 0], len: (x, y, z) => z > 1.0 ? 0 : .012,
        details(K, id) {
          eye(K, id.poll, .090, 1.585, .905, .018, { lid: 0x2c2420 });
          for (const s of [-1, 1]) {
            ear(K, id.ears[s < 0 ? 0 : 1], [s * .055, 1.675, .765], [s * .20, 1, -.12], [s * .35, .0, 1], .30, .046, { c: 0x544b42, innen: 0xb7a893, spitz: .86, cup: .8 });
            K.add(new THREE.SphereGeometry(1, 9, 7), { bone: id.poll, matrix: new THREE.Matrix4().compose(V(s * .037, 1.318, 1.137), new THREE.Quaternion().setFromEuler(new THREE.Euler(-.4, s * .7, s * .3)), V(.013, .018, .008)), stoff: 'nass', color: 0x1a1412 });
          }
          K.mb(id.poll, b => b.curve('skin', [[-.048, -.325, .265], [0, -.338, .320], [.048, -.325, .265]], [.003, .005, .003], { c: 0x3a302b }));
          tuft(K, 1, 44, (t, r) => { const z = lerp(.33, .755, t), y = 1.215 + .455 * Math.pow(t, 1.05) + .05 * Math.sin(t * Math.PI); return [[(r() - .5) * .02, y - .02, z - .015], [(r() - .5) * .3, .85, -.42], .095 + r() * .03]; }, { c: 0x2a221c, w: .016, fall: .15, seed: 4 });
          tuft(K, id.poll, 9, (t, r) => [[(r() - .5) * .05, 1.69, .80], [(r() - .5) * .5, .1, 1], .08 + r() * .04], { c: 0x2a221c, w: .012, fall: .8, seed: 6 });
          tuft(K, id.tail[2], 18, (t, r) => { const a = t * 15; return [[Math.sin(a) * .01, .70 - r() * .1, -.797 + Math.cos(a) * .01], [Math.sin(a) * .13, -1, Math.cos(a) * .11], .22 + r() * .12]; }, { c: 0x2a221c, w: .013, fall: 0, seed: 9 });
          // Saumsattel: Filzdecke, Holzkisten mit Riemen, Säcke, Bauchgurt und Halfter
          K.add(Organic.sheet(10, 18, (u, v) => { const a = (u - .5) * 2.5; return V(Math.sin(a) * .262, .93 + Math.cos(a) * .30 + .006 * Math.sin(v * 40 + u * 9), lerp(-.42, .24, 1 - v)); }, .014), { bone: 0, stoff: 'cloth', colorAt: (x, y, z) => mix(0x7a3b2c, 0xc3ad7c, Math.abs(Math.abs(z + .09) - .28) < .014 ? 1 : 0) });
          K.mb(0, b => {
            for (const s of [-1, 1]) {
              b.box('timber', .20, .34, .52, s * .355, .84, -.10, { c: 0x7d6446 });
              for (let k = 0; k < 4; k++) b.box('timber', .018, .070, .53, s * .462, .85 + k * .084, -.10, { c: k % 2 ? 0x8a704e : 0x735b3e });
              for (const z of [-.28, .08]) { b.box('leather', .222, .36, .035, s * .36, .83, z, { c: 0x3b291a }); b.box('metal', .012, .035, .045, s * .476, 1.02, z, { c: 0xa08a58 }); }
              b.loft('cloth', [[-.25, .02, .02], [-.235, .09, .07], [-.10, .115, .095], [.10, .118, .09], [.235, .085, .07], [.26, .025, .025], [.30, .04, .035]], s * .30, 1.275, -.10, { rx: Math.PI / 2, c: 0xb3a27e, seg: 14 });
            }
            b.beam('timber', [-.30, 1.20, .10], [.30, 1.20, .10], .045, { c: 0x5a4430 }); b.beam('timber', [-.30, 1.20, -.32], [.30, 1.20, -.32], .045, { c: 0x5a4430 });
            b.curve('leather', [[-.25, 1.12, .20], [-.245, .85, .21], [0, .672, .22], [.245, .85, .21], [.25, 1.12, .20]], [.018, .018], { c: 0x3b291a });
          });
          const ring = (y, z, rx, ry, rz, t) => { const p = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * TAU; p.push([Math.sin(a) * rx, y - 1.60 + Math.cos(a) * ry, z - .80 + Math.cos(a) * rz]); } K.mb(id.poll, b => b.curve('leather', p, [t, t], { c: 0x4a2f1c })); };
          ring(1.40, .985, .067, .060, .075, .008); ring(1.53, .81, .087, .135, -.05, .008);
        },
        hoof(K, bn, s, front) { const f = front ? this.front : this.rear; hoof(K, bn, s * f.x, f.hoof, .088, .082, .115, 0x2c2621); },
      };
    },
    canine(seed, dog) {
      const v = seed % 3, coat = dog ? 0x2b2725 : [0x6b6458, 0x7a6d5a, 0x57534e][v], pale = dog ? 0xd9d0bf : [0xbfb39c, 0xc4b08e, 0xa8a196][v], tan = dog ? 0x8a4f24 : 0x86684a, fl = dog ? .046 : .046;
      return {
        scale: dog ? 1.02 : 1.16, size: .9, headAt: [0, .84, .36], poll: [0, 1.03, .60], jaw: [0, 1.0, .68], ears: [dog ? [.075, 1.10, .60] : [.052, 1.105, .60]], cells: [.036, .085], uvY: .7,
        tail: dog ? [[0, .76, -.50], [0, .72, -.66], [0, .80, -.80]] : [[0, .76, -.49], [0, .60, -.61], [0, .42, -.68]],
        front: { x: .092, hip: [.66, .235], knee: [.255, .245], foot: [.085, .25], hoof: .285 }, rear: { x: .098, hip: [.69, -.36], knee: [.275, -.475], foot: [.085, -.435], hoof: -.40 },
        blend: .05, grid: [.0155, [[-9, .022], [.95, .016]], [[-9, .024], [.52, .0145]]], fur: fl,
        shapes(id) {
          const w = dog ? 1.1 : 1, L = [E([0, .66, .21], [.118 * w, .185, .185], 0), E([0, .685, .03], [.125 * w, .155, .26], 0), E([0, .71, -.22], [.10 * w, .115, .21], 0), E([0, .715, -.37], [.105 * w, .12, .135], 0), ...chain([[0, .815, .20], [0, .80, -.05], [0, .805, -.34]], [.045, .038, .045], 0),
            E([0, .80, .36], [.118 * w, .175, .15], 0, .5), E([0, .92, .48], [.108 * w, .145, .125], 1, .6), E([0, .73, .36], [.085, .12, .09], 0),
            E([0, 1.045, .635], [.082 * w, .076, .095], id.poll), E([0, 1.01, .60], [.098 * w, .078, .075], id.poll), E([0, 1.065, .70], [.056, .042, .06], id.poll, .2),
            S([0, 1.028, .735], [0, 1.003, .868], dog ? .050 : .046, dog ? .040 : .033, id.poll, { k: .03 }), S([0, .985, .70], [0, .965, .835], .036, dog ? .029 : .024, id.jaw, { k: .018 })];
          const t = this.tail; L.push(...chain([t[0], t[1], t[2]], dog ? [.035, .055, .058] : [.034, .056, .062], id.tail[0]).map((s, i) => { s.bone = id.tail[i]; return s; }), S(t[2], dog ? [0, .90, -.84] : [0, .27, -.70], .058, .018, id.tail[2]));
          for (const s of [-1, 1]) L.push(E([s * .075, .70, .22], [.052, .15, .10], 0, .2));
          return L;
        },
        front_(s, u, l, f) { return [E([s * .09, .55, .22], [.048, .13, .068], u), ...legLine(s, [[.092, .52, .215], [.092, .255, .245], [.092, .095, .245], [.092, .055, .265]], [.044, .031, .028, .027, .030], u, l, f, .025), E([s * .092, .036, .292], [.038, .032, .056], f, 0, 0, { k: .02 })]; },
        rear_(s, u, l, f) { return [E([s * .088, .60, -.355], [.060, .155, .115], u, -.1), E([s * .094, .47, -.30], [.046, .10, .075], u), ...legLine(s, [[.096, .45, -.31], [.098, .275, -.465], [.098, .095, -.435], [.098, .055, -.415]], [.047, .029, .027, .026, .029], u, l, f, .025), E([s * .098, .036, -.388], [.036, .031, .054], f, 0, 0, { k: .02 })]; },
        color(x, y, z) {
          const n = noise(x * 11, y * 11, z * 7) - .5, ax = Math.abs(x); let c;
          if (dog) {   // dreifarbiger Hirtenhund: schwarzer Mantel, Brand an Beinen und Backen, weiße Brust, Blesse und Pfoten
            c = mix(coat, tan, Math.max(smooth(.50, .40, y) * smooth(.055, .075, ax), z > .66 && y < 1.02 ? smooth(.03, .05, ax) * .9 : 0, Math.hypot(ax - .036, y - 1.103, z - .705) < .017 ? 1 : 0), pale, Math.max(smooth(.18, .30, z) * smooth(.93, .80, y + ax * 1.2) * (y > .5 ? 1 : .0) * smooth(.09, .05, ax), smooth(.15, .09, y), z > .64 ? smooth(.026, .012, ax - smooth(.76, .86, z) * .03) : 0));
          } else {      // Wolf: dunkler Sattel, helle Unterseite, Backen und Beine, rötlicher Anflug hinter den Ohren
            c = mix(coat, 0x35302b, smooth(.74, .84, y + n * .1) * smooth(.45, .2, z) * .75 + (z < -.55 ? smooth(.42, .30, y) * .9 : 0), 0x3a342d, z > .60 && y > 1.0 ? smooth(.035, .0, Math.abs(ax - .02)) * .45 + smooth(.03, .012, Math.hypot(ax - .05, (y - 1.052) * 1.3, z - .737)) * .7 : 0, tan, smooth(.3, .5, z) * smooth(.75, .95, y) * .35 + smooth(.5, .3, y) * .25, pale, Math.max(smooth(.62, .52, y) * smooth(.12, .06, ax) * .7, smooth(.42, .25, y) * .75, z > .62 ? smooth(1.025, .99, y + ax * .25) * .95 : smooth(.86, .74, y) * smooth(.35, .45, z) * .7));
          }
          return c.multiplyScalar(1 + n * (dog ? .15 : .42));
        },
        stoff: (x, y, z) => [1, .9, 0, y < .55 && z > -.6 || z > .40 ? 1 : 0],
        len: (x, y, z) => (z > .70 ? .08 : z > .54 && y > .96 ? .22 : z > .50 ? .7 : y < .42 && z > -.55 ? lerp(.08, .5, smooth(.2, .42, y)) : z > .28 || z < -.52 ? 1 : .72) * fl,
        details(K, id) {
          eye(K, id.poll, .050, 1.052, .737, .0115, { iris: dog ? 0x3b2110 : 0x8a5c1c, lid: 0x0e0b0a, seit: .7, vorn: .7 });
          K.add(new THREE.SphereGeometry(1, 12, 9), { bone: id.poll, matrix: new THREE.Matrix4().compose(V(0, 1.012, dog ? .909 : .900), new THREE.Quaternion(), V(.022, .017, .017)), stoff: 'nass', color: 0x0d0b0b });
          K.mb(id.poll, b => { for (const s of [-1, 1]) b.curve('skin', [[0, -.045, .300], [s * .022, -.056, .27], [s * .036, -.060, .20], [s * .044, -.064, .14]], [.003, .0045, .003], { c: 0x120e0d }); });
          for (const s of [-1, 1]) {
            if (dog) ear(K, id.ears[s < 0 ? 0 : 1], [s * .066, 1.092, .605], [s * .85, .22, .15], [s * .25, -.3, 1], .125, .046, { c: 0x171514, innen: 0x5a4438, fall: .10, cup: .3, len: .02 });
            else ear(K, id.ears[s < 0 ? 0 : 1], [s * .050, 1.085, .605], [s * .22, 1, -.06], [s * .35, 0, 1], .115, .043, { c: mix(coat, tan, .3).getHex(), innen: 0xb8a68e, spitz: .85, form: .8, cup: .8, len: .012 });
            // Krallen und Zehenballen
            for (const [ft, z, x] of [[id.legs[s < 0 ? 0 : 1][2], .285, .092], [id.legs[s < 0 ? 2 : 3][2], -.395, .098]]) for (let k = -1; k <= 2; k++) { const px = s * x + (k - .5) * .019, pz = z + .056 - Math.abs(k - .5) * .010; K.add(new THREE.SphereGeometry(1, 8, 6), { bone: ft, matrix: new THREE.Matrix4().compose(V(px, .024, pz), new THREE.Quaternion(), V(.0125, .020, .019)), stoff: [1, .9, 0, 1], colorAt: (a, b, c) => mix(this.color(px, .05, z)) }); K.add(new THREE.ConeGeometry(.0045, .022, 5), { bone: ft, matrix: new THREE.Matrix4().makeRotationX(1.9).setPosition(px, .014, pz + .022), stoff: 'horn', color: 0x1a1614 }); }
          }
          if (dog) { K.mb(1, b => { const p = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU; p.push([Math.sin(a) * .122, .045 + Math.cos(a) * .135, .085 - Math.cos(a) * .085]); } b.curve('leather', p, [.012, .012], { c: 0x3a2012 }); b.ball('metal', .014, 0, -.10, .19, { c: 0xa08848 }); }); }
        },
        hoof() {},
      };
    },
    deer(seed, gams) {
      const v = seed % 3, coat = gams ? 0x4a3524 : [0x7c4a26, 0x8a5229, 0x6e4224][v], pale = gams ? 0xc6b28e : 0xcdb692, t = gams ? 1.25 : 1, dy = gams ? -.17 : -.085, dz = gams ? .03 : .05, Y = v => v + dy, Z = v => v + dz;   // Y/Z: Kopfhöhe je Art
      return {
        scale: gams ? 1.0 : 1.04, size: .9, headAt: [0, 1.0, .34], poll: [0, Y(1.36), Z(.56)], jaw: [0, Y(1.33), Z(.62)], ears: [[.048, Y(1.41), Z(.535)]], cells: [.036, .085], uvY: .9, wild: true,
        tail: [[0, 1.02, -.485], [0, .96, -.51], [0, .90, -.515]],
        front: { x: .078, hip: [.74, .215], knee: [.405, .225], foot: [.12, .215], hoof: .24 }, rear: { x: .082, hip: [.80, -.335], knee: [.43, -.445], foot: [.12, -.40], hoof: -.375 },
        blend: .05, grid: [.0145, [[-9, .024], [1.08, .015]], [[-9, .022], [.48, .0135]]], fur: gams ? .02 : 0,
        shapes(id) {
          const L = [E([0, .885, .17], [.105 * t, .185, .19], 0), E([0, .905, -.06], [.122 * t, .158, .27], 0), E([0, .945, -.32], [.107 * t, .150, .165], 0), ...chain([[0, 1.03, .20], [0, 1.025, -.05], [0, 1.055, -.32]], [.038, .034, .036], 0),
            E([0, .97, .31], [.082 * t, .16, .115], 0, .45), S([0, 1.02, .34], [0, Y(1.27), Z(.505)], .088 * t, .055 * t, 1), S([0, .97, .37], [0, Y(1.24), Z(.52)], .058 * t, .044 * t, 1),
            E([0, Y(1.365), Z(.565)], [.056, .058, .076], id.poll), E([0, Y(1.335), Z(.59)], [.046, .056, .062], id.poll), S([0, Y(1.35), Z(.625)], [0, Y(1.293), Z(.742)], .043, .0265, id.poll, { k: .025 }), S([0, Y(1.305), Z(.62)], [0, Y(1.272), Z(.72)], .026, .019, id.jaw, { k: .015 }), S([0, 1.02, -.46], [0, .95, -.505], .022, .018, id.tail[0], { k: .02 })];
          for (const s of [-1, 1]) L.push(E([s * .072 * t, .90, .19], [.042, .15, .085], 0, .2), E([s * .042, Y(1.372), Z(.625)], [.018, .020, .026], id.poll, 0, 0, { k: .02 }));
          return L;
        },
        front_(s, u, l, f) { return [E([s * .076, .70, .20], [.036 * t, .125, .058], u), ...legLine(s, [[.078, .65, .205], [.078, .405, .225], [.078, .12, .215], [.078, .06, .232]], [.034 * t, .022 * t, .018 * t, .015 * t, .019 * t], u, l, f, .02)]; },
        rear_(s, u, l, f) { return [E([s * .072, .80, -.335], [.060 * t, .17, .118], u, -.1), E([s * .080, .665, -.27], [.040 * t, .10, .07], u), ...legLine(s, [[.081, .645, -.28], [.082, .43, -.435], [.082, .12, -.40], [.082, .06, -.385]], [.038 * t, .022 * t, .020 * t, .016 * t, .019 * t], u, l, f, .02), E([s * .082, .455, -.462], [.014, .028, .018], l, 0, 0, { k: .015 })]; },
        color(x, y, z) {
          const hy = y - dy, hz = z - dz;
          const n = noise(x * 13, y * 13, z * 8) - .5, ax = Math.abs(x);
          const c = mix(coat, 0x2b1c12, gams ? Math.max(smooth(.62, .40, y) * .8, smooth(.05, .02, ax) * smooth(1.0, 1.05, y) * .8, z > .3 && z < .56 ? .25 : 0) : smooth(.5, .2, y) * .15, pale, Math.max(smooth(.79, .72, y) * smooth(.085, .045, ax) * .85, gams ? 0 : smooth(-.40, -.445, z + n * .02) * smooth(.72, .80, y), hz > .5 ? smooth(1.305, 1.275, hy) : 0));
          if (gams && hz > .5) c.lerp(Models.C(pale), .85).lerp(Models.C(0x1c120c), smooth(.024, .010, Math.abs(ax - lerp(.050, .022, smooth(.60, .75, hz)))) * smooth(1.27, 1.30, hy));     // Zügel
          if (!gams && hz > .62) c.lerp(Models.C(0x5a4636), smooth(.66, .72, hz) * smooth(1.28, 1.30, hy) * .8);
          return c.multiplyScalar(1 + n * .28);
        },
        stoff: (x, y, z) => [gams ? .9 : .66, .88, 0, y < .72 || z > .28 ? 1 : 0], len: (x, y, z) => gams ? (z > .5 || y < .6 ? .003 : Math.abs(x) < .04 && y > 1 ? .035 : .016) : 0,
        details(K, id) {
          eye(K, id.poll, .0475, Y(1.375), Z(.632), .0145, { lid: 0x1a120d, seit: .9, vorn: .4 });
          K.add(new THREE.SphereGeometry(1, 12, 9), { bone: id.poll, matrix: new THREE.Matrix4().compose(V(0, Y(1.297), Z(.764)), new THREE.Quaternion(), V(.019, .014, .012)), stoff: 'nass', color: 0x100c0b });
          K.mb(id.poll, b => { for (const s of [-1, 1]) b.curve('skin', [[0, -.082, .203], [s * .020, -.083, .175], [s * .031, -.075, .12]], [.002, .003, .002], { c: 0x2a1a12 }); });
          for (const s of [-1, 1]) {
            ear(K, id.ears[s < 0 ? 0 : 1], [s * .042, Y(1.402), Z(.54)], [s * .72, .85, -.18], [s * .45, 0, 1], gams ? .125 : .155, gams ? .030 : .040, { c: gams ? 0x3a291c : coat, innen: 0xd2c2a6, cup: .8, spitz: .86 });
            if (gams) K.mb(id.poll, b => b.curve('horn', [[s * .024, .045, -.005], [s * .032, .15, .012], [s * .040, .245, .008], [s * .046, .285, -.035], [s * .049, .262, -.078], [s * .050, .225, -.088]], [.0125, .011, .009, .007, .005, .0015], { c: 0x1d1916 }));
            else if (v) {   // Bock: geperlte Rosen, Vorder- und Rücksprosse
              K.mb(id.poll, b => { const H = 0x5a4632, T = 0xb8a88a; b.ball('horn', .016, s * .026, .052, -.012, { c: H, smooth: true, sy: .7 }); b.curve('horn', [[s * .026, .05, -.012], [s * .038, .13, -.018], [s * .058, .20, -.012], [s * .066, .275, -.045]], [.0125, .011, .008, .0015], { c: H }); b.curve('horn', [[s * .044, .15, -.016], [s * .055, .19, .025], [s * .058, .225, .045]], [.008, .006, .0012], { c: T }); b.curve('horn', [[s * .060, .21, -.018], [s * .072, .235, -.05], [s * .078, .262, -.085]], [.007, .005, .0012], { c: T }); for (let k = 0; k < 7; k++) b.ball('horn', .0045, s * (.030 + k * .0022) + Math.sin(k * 2.4) * .010, .062 + k * .012, -.012 + Math.cos(k * 2.4) * .010, { c: H, detail: 0 }); });
            }
          }
          if (gams) tuft(K, 0, 22, (t, r) => [[(r() - .5) * .02, 1.055 + r() * .015, lerp(.20, -.30, t)], [(r() - .5) * .5, .6, -.7], .045 + r() * .03], { c: 0x20150e, w: .010, fall: .3, seed: 5 });
          else tuft(K, 0, 0, () => 0, { c: pale });
        },
        hoof(K, bn, s, front) { const f = front ? this.front : this.rear; claws(K, bn, s * f.x, f.hoof, .052 * t, .045, .072 * t, 0x1d1814, !gams); },
      };
    },
  };
  const spec = (kind, seed) => kind === 'cow' ? KINDS.cow(seed) : kind === 'donkey' || kind === 'mule' ? KINDS.donkey() : kind === 'dog' || kind === 'wolf' ? KINDS.canine(seed, kind === 'dog') : KINDS.deer(seed, kind === 'gams');

  function animal(kind, seed = 0) {
    if (kind === 'mule') kind = 'donkey';
    const D = spec(kind, seed), root = new THREE.Group(), body = bone(root, 0, 0, 0), sub = (a, b) => a.map((v, i) => v - b[i]);
    root.rotation.order = 'YXZ';
    const head = bone(body, ...D.headAt), poll = bone(head, ...sub(D.poll, D.headAt)), jaw = bone(poll, ...sub(D.jaw, D.poll)), ears = [-1, 1].map(s => { const e = D.ears[0]; return bone(poll, s * e[0], e[1] - D.poll[1], e[2] - D.poll[2]); });
    const tail = bone(body, ...D.tail[0]), tail2 = bone(tail, ...sub(D.tail[1], D.tail[0])), tail3 = bone(tail2, ...sub(D.tail[2], D.tail[1])), glocke = D.glocke ? bone(head, ...sub(D.glocke, D.headAt)) : null;
    const bones = [body, head, poll, jaw, ...ears, tail, tail2, tail3]; if (glocke) bones.push(glocke);
    const legs = [], id = { poll: 2, jaw: 3, ears: [4, 5], tail: [6, 7, 8], glocke: 9, legs: [] };
    for (const [s, front] of [[-1, true], [1, true], [-1, false], [1, false]]) {
      const L = front ? D.front : D.rear, upper = bone(body, s * L.x, ...L.hip), lower = bone(upper, 0, L.knee[0] - L.hip[0], L.knee[1] - L.hip[1]), foot = bone(lower, 0, L.foot[0] - L.knee[0], L.foot[1] - L.knee[1]);
      upper.userData.knee = lower; upper.userData.foot = foot; upper.userData.front = front; legs.push(upper); id.legs.push([bones.length, bones.length + 1, bones.length + 2]); bones.push(upper, lower, foot);
    }
    root.updateMatrixWorld(true);
    const variant = kind === 'cow' ? seed % 12 : kind === 'donkey' || kind === 'dog' || kind === 'gams' ? 0 : seed % 3;
    const geos = Organic.memo('tier-' + kind + '-' + variant, () => {
      const form = Organic.sculpt('tier-form-' + kind, [...D.shapes(id), ...id.legs.flatMap((l, i) => D[i < 2 ? 'front_' : 'rear_'](i % 2 ? 1 : -1, ...l))], { grid: D.grid, blend: D.blend, uvY: D.uvY, ao: .85 });
      const K = new Organic.Koerper(bones);
      K.add(form, { colorAt: (x, y, z) => D.color(x, y, z), stoffAt: D.stoff, len: D.len, fleck: D.fleck && ((x, y, z) => D.fleckOff && D.fleckOff(x, y, z) ? 0 : D.fleck(x, y, z)) });
      if (kind === 'cow' || kind === 'donkey') {   // Schweif: dünne Rute über drei Knochen
        const T = D.tail, path = new THREE.CatmullRomCurve3([V(0, T[0][1] - .01, T[0][2] + .05), V(...T[0]), V(0, lerp(T[0][1], T[1][1], .4), T[1][2] - .01), V(...T[1]), V(...T[2])]), g = new THREE.TubeGeometry(path, 16, .019, 7), col = D.color(0, 1.2, -.6).clone();
        K.add(g, { colorAt: (x, y) => mixC.copy(col).lerp(Models.C(0x2a201a), smooth(T[2][1] + .15, T[2][1], y) * .6), stoff: [1, .9, 0, 1], bone: 0, weight: (x, y) => y > T[1][1] ? [6, 7, smooth(T[1][1] + .1, T[1][1], y) * .5] : [7, 8, smooth(T[1][1] - .02, T[2][1] + .02, y)] });
      }
      D.details(K, id); id.legs.forEach((l, i) => D.hoof(K, l[2], i % 2 ? 1 : -1, i < 2));
      const fine = K.build(), out = [fine, Organic.coarse(fine, D.cells[0]), Organic.coarse(fine, D.cells[1])];
      out.pelz = D.fur ? Organic.pelz(Organic.coarse(fine, D.fur > .03 ? .026 : .024), GfxCore.qname === 'ultra' ? 12 : 9) : null; return out;
    });
    const lod = Organic.stage(root, bones, geos, { pelz: geos.pelz, size: D.size }); root.scale.setScalar(D.scale);
    return { root, body, legs, head, poll, jaw, ears, tail, tails: [tail, tail2, tail3], glocke, lod, kind, wild: !!D.wild, t: seed * .73 % 60, quad: true, skinned: true, flick: 0, dead: 0, look: { y: 0, x: 0, t: 0 }, gang: 0, rnd: mulberry32(seed * 131 + 17) };
  }

  // ------------------------------ Bewegung ----------------------------------
  // Fußungsfolge: Schritt im Viertakt (hinten links, vorn links, hinten rechts, vorn rechts), Galopp mit Sprungphase. Ein Bein stemmt sich
  // während der Stützphase gleichmäßig nach hinten und schwingt dann gebeugt vor. Dazu Atem, Ohren, Schweif, Wiederkäuen, Blicke.
  const SCHRITT = [.25, .75, 0, .5], GALOPP = [.55, .68, .02, .12];
  function animate(q, anim, dt, speed = 1) {
    if (!(dt > 0)) { if (q.haltung) return; dt = .1; }   // Pause: Haltung einfrieren (wer erst während der Pause dazukommt, nimmt einmal seine Haltung ein)
    q.haltung = true;
    dt = Math.min(dt, .1); q.t += dt * (anim === 'walk' || anim === 'run' ? speed : 1);
    const t = q.t, k = 1 - Math.exp(-dt * 9), soft = 1 - Math.exp(-dt * 3.2), L = q.look, run = anim === 'run', walk = anim === 'walk', graze = anim === 'graze', canine = q.kind === 'dog' || q.kind === 'wolf', big = q.kind === 'cow' || q.kind === 'donkey';
    const w = q.weg = lerp(q.weg || 0, walk || run ? 1 : 0, 1 - Math.exp(-dt * 7));
    const rate = run ? (big ? 1.55 : 2.1) : big ? .86 : 1.15; if (walk || run) q.gang = (q.gang + dt * rate * speed) % 1;
    const amp = run ? .62 : big ? .33 : .36, hub = run ? 1.15 : .85, duty = run ? .38 : .64;
    q.legs.forEach((leg, i) => {
      const p = (q.gang + (run ? GALOPP : SCHRITT)[i]) % 1, st = p < duty, s = st ? p / duty : (p - duty) / (1 - duty), front = leg.userData.front;
      let hip = st ? lerp(-amp, amp, s) : lerp(amp, -amp, s * s * (3 - 2 * s)), bend = st ? 0 : Math.sin(Math.PI * Math.min(1, s * 1.25)) * hub, foot = st ? (s > .8 ? (s - .8) * 1.6 : 0) : Math.sin(Math.PI * s) * .55;
      hip *= w; bend *= w; foot *= w;
      if (!walk && !run && anim !== 'dead') {   // Stand: Tiere entlasten abwechselnd ein Hinterbein
        const r = i === 2 ? smooth(.55, .8, Math.sin(t * .13 + i)) : i === 3 ? smooth(.55, .8, Math.sin(t * .13 + 3.6)) : 0;
        if (!graze) { hip -= r * .16; bend += r * .30; foot += r * .30; } else if (i < 2) hip += (i ? -.13 : .15);
      }
      if (anim === 'sit' || anim === 'lie') { const lie = anim === 'lie'; hip = front ? (lie ? -1.25 : .50) : lie ? -1.1 : .05; bend = front ? (lie ? -.25 : 0) : lie ? .42 : 1.15; foot = front ? (lie ? -.1 : 0) : .1; }
      if (anim === 'dead') { hip = front ? -.25 + i * .2 : .2; bend = .35; foot = .2; }
      const kn = leg.userData.knee;
      leg.rotation.x = lerp(leg.rotation.x, hip, k); kn.rotation.x = lerp(kn.rotation.x, bend * (front ? 1 : -1), k); leg.userData.foot.rotation.x = lerp(leg.userData.foot.rotation.x, front ? foot * .9 : foot * 1.1, k);
    });
    // Blicke: das Tier sucht sich alle paar Sekunden ein neues Ziel und hält es
    L.t -= dt; if (L.t <= 0) { L.t = (q.wild ? 1.2 : 2.6) + q.rnd() * 4; L.y = (q.rnd() - .5) * (graze ? .5 : 1.15); L.x = (q.rnd() - .5) * .16; }
    let hx = .04 + L.x, hy = L.y, px = -.02;
    const nod = Math.sin(q.gang * TAU * 2) * w;
    if (walk) { hx = (big ? .13 : .05) + nod * .045; hy *= .3; px = -.05; }
    else if (run) { hx = (canine ? .22 : -.02) + nod * .06; hy = 0; px = canine ? -.15 : -.05; }
    else if (graze) { hx = ({ cow: 1.12, donkey: 1.38, dog: .8, wolf: .72 }[q.kind] || 1.55) + Math.sin(t * 1.1) * .03; hy *= .6; px = -.18 + Math.max(0, Math.sin(t * 3.4)) * -.10; }
    else if (anim === 'dead') { hx = .9; hy = .3; px = .2; }
    else if (q.wild) hx -= .10;
    q.head.rotation.x = lerp(q.head.rotation.x, hx, soft); q.head.rotation.y = lerp(q.head.rotation.y, hy * .6, soft); q.poll.rotation.x = lerp(q.poll.rotation.x, px, soft); q.poll.rotation.y = lerp(q.poll.rotation.y, hy * .4, soft); q.poll.rotation.z = lerp(q.poll.rotation.z, hy * .12, soft);
    // Kiefer: beim Weiden rupfen, im Stand mahlend wiederkäuen (Hunde hecheln nach dem Lauf)
    const chew = anim === 'dead' ? 0 : graze ? 1 : big && !walk && !run ? smooth(-.2, .1, Math.sin(t * .21)) : 0;
    q.jaw.rotation.x = canine ? lerp(q.jaw.rotation.x, run || anim === 'bite' ? .34 : anim === 'dead' ? .2 : .06 + .05 * Math.sin(t * 9) * (q.kind === 'dog' ? 1 : 0), k) : chew * (.05 + .05 * Math.sin(t * 7.5)); q.jaw.rotation.y = canine ? 0 : chew * .10 * Math.cos(t * 7.5);
    q.ears.forEach((e, i) => { const s = i ? 1 : -1, f = Math.pow(Math.max(0, Math.sin(t * (1.1 + i * .17) + i * 2.3)), 24); e.rotation.y = lerp(e.rotation.y, -s * hy * .5, soft) + s * f * .35 * Math.sin(t * 26); e.rotation.x = run ? -.45 : -f * .25; e.rotation.z = -s * (run ? .35 : graze ? .12 : 0); });
    // Schweif: gemächliches Pendeln, ab und zu ein Schlag gegen die Fliegen; hintere Glieder folgen verzögert
    const [a, b, c] = q.tails, hit = big ? Math.pow(Math.max(0, Math.sin(t * .47)), 10) : 0;
    if (q.wild) { a.rotation.x = run ? -1.2 : .1 - Math.pow(Math.max(0, Math.sin(t * 2.6)), 20) * .7; a.rotation.z = Math.sin(t * 13) * .15 * Math.pow(Math.max(0, Math.sin(t * .9)), 12); }
    else { const f = big ? 1.5 : q.kind === 'dog' ? 7 : 1.8, A = big ? .09 + hit * .42 : q.kind === 'dog' ? .32 : .10; a.rotation.z = Math.sin(t * f) * A; b.rotation.z = Math.sin(t * f - .8) * A * 1.1; c.rotation.z = Math.sin(t * f - 1.6) * A * 1.25; a.rotation.x = run ? -.75 : .02 + w * .05; b.rotation.x = run ? -.25 : 0; c.rotation.x = 0; }
    if (q.glocke) { q.glocke.rotation.x = -q.head.rotation.x - q.body.rotation.x + nod * .22; q.glocke.rotation.z = Math.sin(t * 5.2) * (.05 + w * .10); }
    q.body.position.y = (run ? Math.abs(Math.sin(q.gang * TAU)) * (big ? .05 : .085) : Math.abs(nod) * -.012 * (big ? 1 : .6)) + (graze || anim === 'dead' ? 0 : Math.sin(t * 1.6) * .003); q.body.rotation.x = run ? Math.sin(q.gang * TAU + .6) * (big ? .045 : .085) : 0; q.body.rotation.z = Math.sin(q.gang * TAU) * .018 * w * (run ? .3 : 1);
  }
  // ------------------------------- Herdentiere -------------------------------
  // Schwein, Schaf und Henne laufen als InstancedMesh (Organic.Herde). Ergebnis: { geos: [fein, grob], shell }
  const worley = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let b = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const a = X + i, c = Y + j, d = Z + k, u = a + h3(a, c, d) - x, v = c + h3(a + 57, c, d) - y, w = d + h3(a, c + 91, d) - z, q = u * u + v * v + w * w; if (q < b) b = q; } return Math.sqrt(b); };
  const farm = (kind, shorn = false) => Organic.memo('hof-' + kind + '-' + shorn, () => kind === 'pig' ? pig() : kind === 'hen' ? hen() : sheep(shorn));
  function pig() {
    const herde = [null, { y: .40, z: .34, takt: 0 }, { y: .40, z: .34, takt: .5 }, { y: .42, z: -.44, takt: .5 }, { y: .42, z: -.44, takt: 0 }, { y: .50, z: .46, kopf: true }], K = new Organic.Koerper([], herde), H = 5;
    const L = [E([0, .535, .20], [.205, .235, .30], 0), E([0, .515, -.12], [.225, .235, .36], 0), E([0, .555, -.44], [.195, .215, .22], 0), E([0, .50, .42], [.165, .195, .20], 0),
      E([0, .51, .60], [.135, .145, .15], H), E([0, .55, .66], [.105, .085, .10], H), E([0, .42, .60], [.125, .095, .13], H), S([0, .50, .70], [0, .428, .865], .088, .060, H, { k: .045 }), S([0, .40, .66], [0, .365, .81], .058, .036, H, { k: .03 }), E([0, .425, .885], [.062, .056, .026], H, -.1, 0, { k: .015 })];
    for (const [i, s, f] of [[1, -1, 1], [2, 1, 1], [3, -1, 0], [4, 1, 0]]) {
      const x = s * (f ? .125 : .13), z = f ? .34 : -.46;
      L.push(E([x, f ? .40 : .43, z], [f ? .078 : .10, f ? .17 : .20, f ? .115 : .16], i, f ? 0 : -.15), S([x, .30, z + (f ? 0 : .02)], [x, .175, z + (f ? .005 : -.04)], f ? .056 : .060, .038, i, { k: .03 }), S([x, .175, z + (f ? .005 : -.04)], [x, .06, z + (f ? .02 : -.01)], .036, .034, i, { k: .03 }));
      claws(K, i, x, z + (f ? .035 : .005), .078, .052, .09, 0x4a3a30, true);
    }
    for (const s of [-1, 1]) L.push(E([s * .072, .555, .70], [.026, .024, .032], H, 0, 0, { k: .02 }));
    const form = Organic.sculpt('hof-schwein', L, { grid: [.0215, .023, [[-9, .028], [.55, .018]]], blend: .055, ao: .8 });
    const col = (x, y, z) => { const n = noise(x * 7, y * 7, z * 7) - .5, m = noise(x * 3.1 + 4, y * 3.1, z * 3.1); return mix(0xba8a76, 0xa8624f, smooth(.80, .89, z) * .75 + smooth(.2, .1, y) * .35, 0x6b4c3a, smooth(.46, .16, y + (m - .5) * .5) * .75 + smooth(.55, .72, m) * .32 + smooth(.62, .74, y) * .16).multiplyScalar(1 + n * .16); };
    K.add(form, { colorAt: col, stoffAt: (x, y, z) => z > .875 ? [.05, .28, 0, 1] : [.56, .72, 0, y < .3 || z > .62 ? 1 : 0], len: (x, y, z) => z > .72 || y < .36 ? 0 : y > .66 && Math.abs(x) < .08 ? .030 : .012 });
    eye(K, H, .083, .553, .716, .0125, { iris: 0x4a3324, lid: 0x8a5a4c, seit: .8, vorn: .7 });
    for (const s of [-1, 1]) {
      ear(K, H, [s * .078, .610, .60], [s * .42, .30, .85], [s * .35, -1, .25], .185, .068, { c: 0xc08f7c, innen: 0xb0705f, fall: .085, cup: .35, spitz: .82 });
      K.add(new THREE.SphereGeometry(1, 9, 7), { bone: H, matrix: new THREE.Matrix4().compose(V(s * .022, .428, .907), new THREE.Quaternion(), V(.0095, .014, .007)), stoff: [0, .5, 0, 1], color: 0x4a201a });
    }
    K.mb(H, b => { b.curve('skin', [[-.082, .425, .70], [-.052, .385, .80], [-.028, .374, .855], [.028, .374, .855], [.052, .385, .80], [.082, .425, .70]], [.002, .004, .004, .002], { c: 0x7a463c }); const r = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU; r.push([Math.sin(a) * .058, .426 + Math.cos(a) * .052, .897]); } b.curve('skin', r, [.007, .007], { c: 0xc4806f }); });
    K.mb(0, b => { b.curve('skin', [[0, .62, -.63], [.02, .645, -.675], [.052, .625, -.70], [.045, .580, -.705], [.008, .585, -.715], [.012, .625, -.735], [.045, .635, -.74]], [.017, .013, .009, .004], { c: 0xc08f7c }); for (const s of [-1, 1]) for (const z of [.10, -.05, -.20]) b.ball('skin', .012, s * .055, .285, z, { c: 0xb87a6a }); });
    tuft(K, 0, 40, (t, r) => { const z = lerp(.44, -.30, t); return [[(r() - .5) * .05, .69 + (z < .15 ? .055 : .015 + (.44 - z) * .12) - Math.max(0, -z) * .02, z], [(r() - .5) * .6, .7, -.8], .040 + r() * .03]; }, { c: 0xa98a72, w: .005, fall: .3, seed: 8 });
    const fine = K.build(); return { geos: [fine, Organic.coarse(fine, .05)], shell: null };
  }
  function sheep(shorn) {
    const herde = [null, { y: .42, z: .24, takt: 0 }, { y: .42, z: .24, takt: .5 }, { y: .44, z: -.33, takt: .5 }, { y: .44, z: -.33, takt: 0 }, { y: .68, z: .30, kopf: true }], K = new Organic.Koerper([], herde), H = 5, w = shorn ? .80 : 1;
    const L = [E([0, .60, .10], [.205 * w, .215 * w, .27], 0), E([0, .59, -.14], [.225 * w, .215 * w, .29], 0), E([0, .605, -.32], [.195 * w, .20 * w, .18], 0), E([0, .665, .29], [.135 * w, .185 * w, .15], H, .5), S([0, .70, .34], [0, .835, .455], .115 * w, .088 * w, H),
      E([0, .885, .505], [.062, .066, .078], H, 0, 0, { k: .03 }), S([0, .872, .545], [0, .785, .685], .054, .038, H, { k: .025 }), E([0, .845, .625], [.034, .038, .055], H, .55, 0, { k: .02 }), E([0, .775, .70], [.036, .032, .030], H, .4, 0, { k: .02 }), S([0, .815, .55], [0, .752, .672], .036, .024, H, { k: .02 })];
    for (const [i, s, f] of [[1, -1, 1], [2, 1, 1], [3, -1, 0], [4, 1, 0]]) {
      const x = s * (f ? .105 : .115), z = f ? .23 : -.33;
      L.push(E([x, .42, z], [(f ? .068 : .082) * w, f ? .14 : .165, (f ? .09 : .125) * w], i, f ? 0 : -.15), S([x, .32, z + (f ? 0 : .02)], [x, .21, z + (f ? .008 : -.045)], .040, .0245, i, { k: .025 }), S([x, .21, z + (f ? .008 : -.045)], [x, .055, z + (f ? .012 : -.012)], .021, .021, i, { k: .02 }));
      claws(K, i, x, z + (f ? .028 : .004), .054, .044, .068, 0x2e2822, false);
    }
    for (const s of [-1, 1]) L.push(E([s * .048, .893, .568], [.018, .019, .024], H, 0, 0, { k: .015 }));
    const wo = (x, y, z) => shorn ? smooth(.52, .42, z + (y - .84) * .3) * smooth(.24, .32, y) * .5 : smooth(.545, .47, z + (y - .88) * .35) * smooth(.21, .27, y);
    const locke = (x, y, z) => { const q = (y - .6) * 3; return clamp(1.05 - worley(x * 15 + noise(x * 9, y * 9, z * 9), y * 15 + q * .1, z * 15), 0, 1); };
    const form = Organic.sculpt('hof-schaf-' + shorn, L, { grid: [[[-9, .0185]], [[-9, .02], [.72, .016]], [[-9, .021], [.45, .0145]]], blend: .055, ao: .8, push: shorn ? null : (x, y, z) => { const a = wo(x, y, z); return a > .02 ? a * (locke(x, y, z) * .040 - .012 + (noise(x * 5, y * 5, z * 5) - .5) * .035) : 0; } });
    K.add(form, { colorAt: (x, y, z) => { const a = wo(x, y, z), n = noise(x * 9, y * 9, z * 9) - .5, face = shorn ? .75 : 1; return mix(0xbdb29c, 0x97876e, (shorn ? .1 : (1 - locke(x, y, z)) * .5) + smooth(.45, .3, y) * .5 * a, 0xb9a88f, (1 - smooth(.02, .25, a)) * face).multiplyScalar(1 + n * .18); },
      stoffAt: (x, y, z) => { const a = wo(x, y, z); return [a > .06 && !shorn ? 1 : shorn ? .62 : .8, .95, 0, z > .45 || y < .35 ? 1 : 0]; }, len: (x, y, z) => shorn ? 0 : wo(x, y, z) * .030 });
    eye(K, H, .0545, .897, .588, .0115, { iris: 0x9a7434, lid: 0x5a4a3a, seit: .95, vorn: .35 });
    for (const s of [-1, 1]) {
      ear(K, H, [s * .052, .905, .515], [s * .8, -.42, .12], [s * .25, .1, 1], .150, .036, { c: 0xb09c82, innen: 0xb78d7c, fall: .055, cup: 1.1, spitz: .86 });        // eingerollte Hängeohren
      K.add(new THREE.SphereGeometry(1, 8, 6), { bone: H, matrix: new THREE.Matrix4().compose(V(s * .015, .783, .7275), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s * .4, s * .7)), V(.009, .005, .005)), stoff: 'nass', color: 0x2a1c18 });
    }
    K.mb(H, b => { b.curve('skin', [[-.034, .755, .675], [-.014, .752, .722], [0, .756, .729], [.014, .752, .722], [.034, .755, .675]], [.002, .003, .002], { c: 0x4a352c }); b.curve('skin', [[0, .772, .732], [0, .758, .731]], [.002, .002], { c: 0x4a352c }); });
    K.mb(0, b => b.loft('fur', [[-.20, .012, .010], [-.17, .030, .022], [-.08, .034, .026], [0, .030, .026], [.03, .010, .010]], 0, .66, -.485, { c: 0xc4b8a0, rx: .14, seg: 9 }));
    const fine = K.build(), mid = Organic.coarse(fine, .034); return { geos: [fine, Organic.coarse(fine, .055)], shell: shorn ? null : Organic.pelz(mid, 7, true) };
  }
  // Henne: Rumpf mit Halsbehang, gefächerte Schwingen und Stoß aus einzelnen Federn, gezackter Kamm, Kehllappen
  function hen() {
    const herde = [null, { y: .22, z: -.01, takt: 0 }, { y: .22, z: -.01, takt: .5 }, null, null, { y: .40, z: .10, kopf: true }], K = new Organic.Koerper([], herde), H = 5;
    const L = [E([0, .325, -.02], [.105, .115, .165], 0, .18), E([0, .30, .06], [.098, .115, .115], 0), E([0, .37, -.14], [.062, .066, .11], 0, .5), S([0, .37, .10], [0, .53, .165], .075, .036, H), E([0, .565, .178], [.036, .038, .044], H, 0, 0, { k: .02 })];
    for (const [i, s] of [[1, -1], [2, 1]]) {
      L.push(E([s * .052, .225, .0], [.034, .060, .046], i, 0, 0, { k: .03 }));
      K.mb(0, () => {}); const g = [[.052, .185, .0], [.052, .11, -.012], [.052, .02, .008]].map(p => [s * p[0], p[1], p[2]]);
      const leg = new Models.MB(); leg.curve('horn', g, [.0125, .0085, .009], { c: 0xb98f3a }); for (const [dx, dz] of [[0, .085], [-.045, .07], [.045, .07], [0, -.05]]) leg.curve('horn', [[s * .052, .02, .008], [s * .052 + dx * .5, .020, .008 + dz * .5], [s * .052 + dx, .006, .008 + dz]], [.008, .006, .003], { c: 0xb98f3a });
      const P = leg.parts.horn.core, q = new THREE.BufferGeometry(); for (const [k, d] of [['position', P.pos], ['normal', P.nor], ['color', P.col]]) q.setAttribute(k, new THREE.Float32BufferAttribute(d, 3)); K.add(q, { bone: i, stoff: 'horn' });
    }
    const form = Organic.sculpt('hof-henne', L, { step: .0125, blend: .035, ao: .7 }), schuppe = (x, y, z) => { const a = Math.atan2(x, y - .33), u = z * 26 + (y > .42 ? y * 20 : 0), v = a * 7 + (Math.floor(u) % 2) * .5; return (u - Math.floor(u)) * (1 - Math.abs(v - Math.floor(v) - .5) * .8); };
    K.add(form, { colorAt: (x, y, z) => mix(0xb99c78, 0x8c6a48, schuppe(x, y, z) * .55, 0xc9a878, smooth(.42, .52, y) * .5, 0xb23a2c, z > .195 && y > .53 ? .7 : 0), stoff: [.6, .72, 0, 1] });
    const feather = (bn, p, d, n, len, w, c, bend = 0) => { const P = V(...p), D = V(...d).normalize(), N = V(...n); N.addScaledVector(D, -N.dot(D)).normalize(); const X = V(0, 0, 0).crossVectors(D, N); K.add(Organic.sheet(5, 2, (u, v) => { const s = u * 2 - 1, ww = w * Math.pow(Math.sin(Math.PI * (v * .72 + .20)), .6); return P.clone().addScaledVector(D, len * v).addScaledVector(X, s * ww).addScaledVector(N, -.25 * ww * s * s + bend * v * v); }, .003, 1), { bone: bn, stoff: [.72, .62, 0, 1], colorAt: (x, y, z) => { const t = Math.hypot(x - P.x, y - P.y, z - P.z) / len; return mix(c, 0x4a3320, smooth(.72, .98, t) * .75); } }); };
    for (const s of [-1, 1]) {
      for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - (row === 3 ? 1 : 0); i++) { const t = i / 5; feather(0, [s * (.106 + .012 * Math.sin(t * 3) + row * .003 - t * .006), .400 - row * .030 - t * .016, .075 - t * .105 - row * .012], [s * -.04, -.24 - row * .05, -1], [s, .25, 0], .075 + row * .022, .024, [0xc0a27c, 0xb08e66, 0xa07c56, 0x8a6644][row]); }
      for (let i = 0; i < 5; i++) feather(0, [s * (.014 + i * .003), .40, -.195], [s * (.10 + i * .16), 1 - i * .11, -.62 - i * .07], [s, 0, .2], .19 - i * .012, .030, i % 2 ? 0x8c6845 : 0x7a5838, -.02);
      for (let i = 0; i < 20; i++) { const a = -.2 + (i % 10) * .34, hi = i < 10 ? 0 : 1; feather(H, [s * Math.sin(a) * (.050 - hi * .010), .472 + hi * .052 - (i % 3) * .018, .135 + hi * .02 + Math.cos(a) * (.046 - hi * .010)], [s * Math.sin(a) * .5, -1, Math.cos(a) * .35 - .12], [s * Math.sin(a), .3, Math.cos(a)], .085, .017, i % 2 ? 0xc4a070 : 0xb28c5c); }
      eye(K, H, .0325, .572, .196, .0088, { iris: 0x9a4a14, lid: 0x7a3428, seit: 1, vorn: .15 });
      const lap = Organic.sheet(5, 4, (u, v) => { const w = .015 * Math.sin(Math.PI * (v * .8 + .15)); return V(s * (.010 + .004 * v), .537 - v * .048, .208 + (u - .5) * 2 * w); }, .006); K.add(lap, { bone: H, stoff: [.1, .5, 0, 1], color: 0xb0281e });
    }
    const kamm = Organic.sheet(3, 24, (u, v) => { const z = .125 + u * .105, zack = .5 + .5 * Math.abs(Math.sin(u * Math.PI * 4.5)); return V(.006 * Math.sin(u * 9), .594 + v * (.018 + .034 * zack * Math.sin(Math.PI * Math.min(1, u * .9 + .1))), z - v * .012); }, .008); K.add(kamm, { bone: H, stoff: [.1, .5, 0, 1], color: 0xb8291f });
    K.mb(H, b => { b.curve('horn', [[0, .568, .212], [0, .566, .235], [0, .553, .256]], [.0145, .010, .0015], { c: 0xc79a3e }); b.curve('horn', [[0, .556, .212], [0, .549, .238]], [.010, .002], { c: 0xb0852e }); });
    const fine = K.build(); return { geos: [fine, Organic.coarse(fine, .030)], shell: null };
  }
  return { animal, animate, farm, ear, eye, claws, tuft, noise, mix, KINDS };
})();
