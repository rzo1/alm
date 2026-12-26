// Original character surfaces, grooming and cloth construction. All dimensions,
// textures and detail geometry are authored here; no scans or imported models.
// Eine Figur ist EIN gehäutetes Netz (Organic.Koerper) in drei Detailstufen: Kopf, Haar, Hände und Körper sind aus Anatomie-Volumen geformt,
// Kleidung liegt als eigene Flächen mit Dicke und Falten darüber. Maße vor der Gesamtskalierung 1,22; Kopf im eigenen Maßstab 0,78.
const Characters = (() => {
  const E = Organic.ellipsoid, S = Organic.segment, chain = Organic.chain, sheet = Organic.sheet, V = (x, y, z) => new THREE.Vector3(x, y, z), nz = (x, y, z) => Actors.noise(x + 40, y + 40, z + 40) - .5;
  let mats;
  function materials() {
    if(mats)return mats;
    const texture=(size,paint,color=false)=>{const c=document.createElement('canvas');c.width=c.height=size;paint(c.getContext('2d'),size);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;if(color)t.colorSpace=THREE.SRGBColorSpace;return t;};
    const pores=texture(256,(ctx,n)=>{const r=mulberry32(71639),im=ctx.createImageData(n,n);for(let i=0;i<n*n;i++){const v=120+r()*24;im.data.set([v,v,v,255],i*4);}ctx.putImageData(im,0,0);for(let i=0;i<3200;i++){ctx.fillStyle='rgba(25,25,25,0.12)';ctx.beginPath();ctx.ellipse(r()*n,r()*n,.35+r()*.45,.45+r()*.55,0,0,TAU);ctx.fill();}});
    pores.repeat.set(3,3);
    const strands=texture(256,(ctx,n)=>{const r=mulberry32(87342);ctx.fillStyle='#dedede';ctx.fillRect(0,0,n,n);for(let i=0;i<480;i++){const x=r()*n;ctx.strokeStyle=`rgba(50,50,50,${.04+r()*.12})`;ctx.lineWidth=.25+r()*.6;ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+2,80,x-3,170,x+1,n);ctx.stroke();}},true);
    const grain=pores.clone();grain.repeat.set(5,5);grain.needsUpdate=true;
    mats={
      skin:Tex.weather(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65,bumpMap:pores,bumpScale:.00045}),false),
      hair:Tex.weather(new THREE.MeshStandardMaterial({vertexColors:true,map:strands,bumpMap:strands,bumpScale:.0007,roughness:.83,side:THREE.DoubleSide}),false),
      leather:Tex.weather(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.66,bumpMap:grain,bumpScale:.0011}),false),
      felt:Tex.weather(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.94,bumpMap:grain,bumpScale:.0009}),false),
    };
    return mats;
  }

  const LEDER = new Set(['sepp', 'knecht', 'sauhirt', 'fuehrer', 'jaeger', 'festgast', 'musikant', 'nachbar', 'talbursch']), JACKE = new Set(['haendler', 'jaeger', 'zoellner', 'soldat', 'offizier', 'soeldner', 'hehler']), LANG = new Set(['hirte', 'haendler', 'soldat', 'offizier', 'soeldner', 'zoellner', 'dieb', 'hehler', 'marodeur', 'bettler', 'fluechtling', 'wanderer', 'fischer', 'koch', 'schlurfer', 'laeufer', 'senner', 'selcher']), HOSE = new Set(['wanderer', 'fuehrer']);   // HOSE: hier tragen auch Frauen Hosen
  const AX = { m: .180, f: .156 }, ID = { body: 0, pelvis: 1, head: 2, L: [3, 4, 5, 6, 7], R: [8, 9, 10, 11, 12], legL: [13, 14, 15], legR: [16, 17, 18] };
  const GLANZ = [.06, .48, 0, 1];   // dunklere Haut wirft Himmels- und Mondlicht stärker zurück: so bleiben Gesichter auch nachts erkennbar
  // --------------------------------- Person ----------------------------------
  // Aus Aussehen und Zahl der Figur leitet sich alles Persönliche ab: Alter, Statur, Gesicht, Haar- und Barttracht, Ärmel, Haltung
  function person(look, seed, L, skin, wer) {
    if (wer) {   // Magd, Knecht oder Gast mit festgelegtem Geschlecht: Gesicht, Statur und Frisur hängen nur an der Zahl der Figur und bleiben bei jedem Berufswechsel gleich
      const r = mulberry32(seed * 7919 + 1213), q = Array.from({ length: 9 }, r), female = wer.g === 'f', haut = skin === 0x9fb08f || skin === 0xa9ad98 || skin === 0x869a80 ? 0 : wer.haut || 0, hc = Models.C(L.hair || 0x4a3222), grey = Math.min(hc.r, hc.g, hc.b) > .26, rock = female && !HOSE.has(look);
      return { look, L, skin, female, haut, kraus: haut === 2, old: grey, rock, face: Math.floor(q[0] * 5), nase: q[1], statur: look === 'laeufer' || look === 'schlurfer' ? -.6 : female ? q[2] * .8 - .2 : look === 'selcher' || look === 'koch' ? .9 : q[2] * 1.3 - .45, frisur: Math.floor(q[3] * 4), bart: L.beard && !female ? Math.floor(q[4] * 4) : -1, stoppel: !L.beard && !female && q[4] < .5,
        kurz: rock ? !L.cape && q[5] < .65 : !female && (look === 'knecht' || look === 'sauhirt') && q[5] < .6, jacke: !rock && JACKE.has(look), lang: !rock && LANG.has(look), leder: !female && LEDER.has(look), auge: (haut ? [0x6e4220, 0x55331a, 0x7a4d26, 0x4c2c16] : [0x5a3c1e, 0x4a6272, 0x5f6b45, 0x3a2a1a])[Math.floor(q[6] * 4)] };
    }
    const r = mulberry32(seed * 7919 + look.length * 131 + 11), hair = Models.C(L.hair || 0x4a3222), grey = Math.min(hair.r, hair.g, hair.b) > .26;
    const female = look === 'vroni' || (['festgast', 'wanderer', 'fluechtling'].includes(look) && r() < .42), old = look === 'sepp' || look === 'senner' || look === 'offizier' || grey, rock = female && look !== 'wanderer';
    const P = { look, L, skin, female, old, rock, face: Math.floor(r() * 5), nase: r(), statur: look === 'laeufer' || look === 'schlurfer' ? -.6 : female ? r() * .5 - .1 : look === 'selcher' || look === 'koch' || look === 'haendler' ? .9 : r() * 1.3 - .45, frisur: Math.floor(r() * 4), bart: L.beard && !female ? (look === 'sepp' || look === 'senner' ? 3 : Math.floor(r() * 4)) : -1, stoppel: !L.beard && !female && r() < .5,
      kurz: female ? rock : look === 'knecht' || look === 'talbursch' || look === 'sauhirt' ? r() < .6 : false, jacke: JACKE.has(look), lang: !rock && LANG.has(look), leder: !female && LEDER.has(look), auge: [0x5a3c1e, 0x4a6272, 0x5f6b45, 0x3a2a1a][Math.floor(r() * 4)] };
    return P;
  }
  // ---------------------------------- Kopf -----------------------------------
  function headForm(P) {
    const { female: f, old, face } = P, w = (f ? .94 : 1) * [1, .95, 1.05, .98, 1.02][face], jaw = f ? .86 : [1, .92, 1.1, 1.04, .96][face], n = (f ? .82 : 1) * (old ? 1.12 : 1) * (.9 + Math.round(P.nase * 2) * .11), key = `kopf-${f}-${old}-${face}-${Math.round(P.nase * 2)}`;
    const L = [E([0, .280, -.028], [.097 * w, .104, .117], 0), E([0, .290, .030], [.076 * w, .068, .056], 0), E([0, .200, .020], [.078 * w, .098, .078], 0), E([0, .128, .020], [.062 * jaw, .043, .060], 0), E([0, .099, .066], [.025 * jaw, .021, .021], 0, 0, 0, { k: .025 }),
      S([0, -.055, -.010], [0, .12, -.028], f ? .038 : .046, f ? .046 : .056, 0), S([0, .244, .083], [0, .186, .113 + .008 * n], .0085 * n, .0115 * n, 0, { k: .016 }), E([0, .178, .116 + .009 * n], [.0145 * n, .0125 * n, .0145 * n], 0, 0, 0, { k: .012 }),
      E([0, .149, .078], [.033, .024, .020], 0, 0, 0, { k: .02 }), S([-.017, .1530, .0955], [0, .1540, .0985], .0045, .0062, 0, { k: .007 }), S([0, .1540, .0985], [.017, .1530, .0955], .0062, .0045, 0, { k: .007 }), S([-.013, .1375, .0955], [.013, .1375, .0955], f ? .0078 : .0066, f ? .0078 : .0066, 0, { k: .007 })];
    for (const s of [-1, 1]) L.push(E([s * .052 * w, .197, .052], [.030, f ? .027 : .024, .030], 0, 0, 0, { k: .03 }), E([s * .056 * w * jaw, .143, -.002], [.022, .034, .032], 0), E([s * .036, .2625, .078], [.030, .0095, .015], 0, 0, s * (f ? -.12 : -.06), { k: .018 }), E([s * .0135 * n, .1735, .104], [.0085 * n, .0085, .011], 0, 0, 0, { k: .008 }),
      E([s * .100 * w, .208, -.012], [.0095, .031, .0195], 0, .2, -s * .28, { k: .008 }), E([s * .098 * w, .186, -.004], [.008, .012, .010], 0, 0, 0, { k: .008 }), E([s * .1125 * w, .211, -.004], [.0065, .019, .010], 0, .2, -s * .28, { sub: true, k: .007 }), E([s * .049, .241, .108], [.0265, .0165, .036], 0, 0, 0, { sub: true, k: .010 }), E([s * .040, .168, .046], [.030, .034, .032], 0));
    return Organic.sculpt(key, L, { grid: [[[-9, .0085]], [[-9, .018], [.09, .0085], [.27, .012]], [[-9, .014], [.02, .0085]]], blend: .034, ao: .5 });
  }
  function head(K, P) {
    const { L, skin, female: f, old } = P, C = Models.C, form = headForm(P), M = new THREE.Matrix4(), H = ID.head, base = C(skin), tief = P.haut || 0, aus = (hex, k, hell) => C(skin).clone().lerp(C(hex), k).multiplyScalar(hell),   // Röte, Lippen und Schatten dunkler Haut kommen aus dem Hautton selbst
      lipC = tief ? aus(0x8f3b36, f ? .50 : .28, f ? .92 : .78) : C(f ? 0xa2504a : 0x9a5f50), blood = tief ? aus(0x9a3d2a, .38, .95) : C(0xb0523f), dark = tief ? aus(0x20130e, .55, .8) : C(0x5a3a2c), beard = C(L.beard || L.hair || 0x4a3222), c = new THREE.Color(), pale = skin === 0x9fb08f || skin === 0xa9ad98 || skin === 0x869a80;
    const g = (x, y, cx, cy, wx, wy) => Math.exp(-(((x - cx) / wx) ** 2 + ((y - cy) / wy) ** 2));
    const inv = K.bones[H].matrixWorld.clone().invert(), q = V(0, 0, 0);
    K.add(form, { bone: H, local: true, stoff: tief ? GLANZ : 'skin', colorAt(X, Y, Z) {
      q.set(X, Y, Z).applyMatrix4(inv); const x = q.x, y = q.y, ax = Math.abs(x), front = smooth(-.01, .06, q.z); c.copy(base);
      c.lerp(blood, (pale ? .1 : 1) * ((f ? .30 : .20) * g(ax, y, .060, .190, .026, .022) * front + .24 * g(x, y, 0, .176, .020, .014) * front + (ax > .088 && q.z < .03 ? .22 : 0)));
      c.lerp(lipC, (pale ? .2 : f ? .80 : .5) * g(x, y, 0, .1455, .026, .0085) * front);
      c.lerp(dark, .42 * g(ax, y, .049, .243, .030, .014) * front + (P.stoppel ? .30 * smooth(.175, .150, y) * smooth(.06, .09, y) * smooth(-.02, .02, q.z) * (1 - g(x, y, 0, .1455, .03, .01)) : 0));
      if (old) for (const l of [.292, .305, .318]) c.lerp(dark, .16 * g(ax, y, 0, l + .003 * Math.cos(x * 60), .055, .0035) * front);
      if (old) c.lerp(dark, .22 * g(ax, y, .034 + (.18 - y) * .45, .165, .006, .026) * front);
      return c.multiplyScalar(1 + nz(x * 30, y * 30, q.z * 30) * .08);
    } });
    // Augen: Augapfel mit Iris und Pupille, Ober- und Unterlid, Lidstrich, Brauen
    const R = .0178, ringe = [0, .11, .17, .19, .37, .42, .8, 1.3];
    for (const s of [-1, 1]) {
      const cx = s * .049, cy = .2415, cz = .0745, dir = (yaw, el, k = 1) => V(cx + Math.sin(yaw) * Math.cos(el) * R * k, cy + Math.sin(el) * R * k, cz + Math.cos(yaw) * Math.cos(el) * R * k);
      const ball = sheet(7, 16, (u, v) => { const t = ringe[Math.round(v * 7)], a = u * TAU; return V(cx + Math.sin(a) * Math.sin(t) * R, cy + Math.cos(a) * Math.sin(t) * R, cz + Math.cos(t) * R); }), iris = C(P.auge);
      K.add(ball, { bone: H, local: true, stoff: 'auge', colorAt(X, Y, Z) { q.set(X, Y, Z).applyMatrix4(inv); const t = Math.acos(clamp((q.z - cz) / R, -1, 1)); return t < .18 ? c.setRGB(.004, .004, .005) : t < .39 ? c.copy(iris).multiplyScalar(t > .34 ? .35 : 1) : c.setRGB(.62, .57, .50).multiplyScalar(pale ? .6 : 1); } });
      const lid = (e0, e1, k) => sheet(3, 10, (u, v) => { const a = (u - .5) * 2, yaw = a * 1.22 + s * .10, open = Math.sqrt(Math.max(0, 1 - a * a)); return dir(yaw, lerp(e0 * open + (e0 > 0 ? -.10 : -.12), e1, v), k + .10 * v); });
      const up = lid(old ? .30 : f ? .44 : .37, 1.25, 1.10), lo = lid(-.34, -1.25, 1.07); lo.index.array.reverse(); lo.computeVertexNormals();
      for (const [l, k] of [[up, .86], [lo, .92]]) K.add(l, { bone: H, local: true, stoff: 'skin', colorAt: () => c.copy(base).lerp(blood, .22).multiplyScalar(k) });
      const line = [], brow = []; for (let i = 0; i <= 8; i++) { const a = i / 4 - 1, open = Math.sqrt(Math.max(0, 1 - a * a)); line.push(dir(a * 1.2 + s * .10, (old ? .30 : f ? .44 : .37) * open - .10, 1.13).toArray()); }
      for (let i = 0; i <= 5; i++) { const t = i / 5; brow.push([s * lerp(.020, .076, t), .2660 + (f ? .0065 : .0035) * Math.sin(t * 3.0) - t * (old ? .008 : .003) - (P.nase > .7 ? (1 - t) * .005 : 0), .1035 - t * t * .030]); }
      K.mb(H, b => { b.curve('hair', line, f ? [.0010, .0022, .0014] : [.0006, .0012, .0006], { c: 0x1d1512 }); b.curve('hair', brow, f ? [.0020, .0032, .0010] : old ? [.0040, .0060, .0030] : [.0030, .0050, .0016], { c: C(L.hair || 0x3a2a1c).clone().multiplyScalar(old ? .9 : .6).getHex() }); b.ball('nass', .0032, s * .0085, .1685, .1175, { c: 0x3a1a14, detail: 1, sy: .6 }); });
    }
    const mund = []; for (let i = 0; i <= 8; i++) { const x = (i / 8 - .5) * .050; mund.push([x, .1458 + Math.abs(x) * (f ? .10 : .03), .1030 - x * x * 13]); } K.mb(H, b => b.curve('skin', mund, [.0006, .0017, .0006], { c: tief ? 0x2e1510 : 0x4e2620 }));
    hairdo(K, P); if (L.tuch) kopftuch(K, P); if (P.bart >= 0) beardo(K, P); if (L.hat) hat(K, P);
  }
  const strand = (x, y, z) => .5 + .5 * Math.sin(Math.atan2(x, z + .03) * 34 + nz(x * 24, y * 9, z * 24) * 9);
  function mane(K, key, shapes, color, len = .006, kraus = false) {   // kraus: dicht gelocktes Haar ohne Strähnen
    const form = Organic.sculpt(key, shapes, { step: .0098, blend: .022, ao: .6, push: (x, y, z) => kraus ? nz(x * 62, y * 62, z * 62) * .011 : (strand(x, y, z) - .5) * len + nz(x * 22, y * 14, z * 22) * len * 1.5 }), inv = K.bones[ID.head].matrixWorld.clone().invert(), q = V(0, 0, 0), c = new THREE.Color(), base = Models.C(color);
    K.add(form, { bone: ID.head, local: true, stoff: kraus ? 'felt' : 'hair', colorAt(X, Y, Z) { q.set(X, Y, Z).applyMatrix4(inv); if (kraus) return c.copy(base).multiplyScalar(1 + nz(q.x * 90, q.y * 90, q.z * 90) * 1.1); return c.copy(base).multiplyScalar(.70 + .42 * strand(q.x, q.y, q.z) + nz(q.x * 40, q.y * 12, q.z * 40) * .3); } });
  }
  function hairdo(K, P) {
    const { L, female: f, frisur: t, old } = P, c = L.hair || 0x4a3222, H = ID.head, hut = !!L.hat, cut = (y, r = .130) => E([0, y, .100], [.094, r, .104], 0, 0, 0, { sub: true, k: .012 }), nape = y => E([0, y - .15, 0], [.24, .15, .24], 0, 0, 0, { sub: true, k: .012 });
    const ears = [-1, 1].map(s => E([s * .112, .200, .004], [.030, .036, .032], 0, 0, 0, { sub: true, k: .01 }));
    if (P.kraus && !old) {
      const hoch = [.006, .022, .034, .012][t], voll = f && !hut && t === 2 ? .022 : hoch * .55, stirn = cut(f ? .205 : .196, .122);
      mane(K, `haar-k-${f}-${t}-${hut}`, [E([0, .286 + (hut ? 0 : hoch * .4), -.030], [.103 + (hut ? 0 : voll), .107 + (hut ? 0 : hoch), .121 + (hut ? 0 : voll * .8)], 0), E([0, .222, -.080], [.084 + (hut ? 0 : voll * .5), .070, .056], 0), stirn, nape(f ? .165 : .172), ...(hut ? [E([0, .44, 0], [.2, .07, .2], 0, 0, 0, { sub: true, k: .01 })] : []), ...(voll > .02 ? [] : ears)], c, 0, true);
      if (!f) return;
      if (hut || t === 2) return;
    } else if (f) {
      const tuch = !!L.tuch, voll = P.haut === undefined || tuch || hut ? [] : [E([0, .346, .020], [.060, .036, .074], 0)];   // voll: der Scheitel zeigt keine Kopfhaut
      mane(K, 'haar-f-' + (hut ? 'h' : tuch ? 't' : voll.length ? 'v' : 'o'), [...voll, E([0, .282, -.030], [.102, .105, .122], 0), E([0, .215, -.085], [.082, .075, .062], 0), ...(tuch ? [] : [-1, 1]).map(s => E([s * .046, .335, .036], [.058, .040, .062], 0, .3, s * .5)), E([0, .205, .108], [.080, .110, .092], 0, 0, 0, { sub: true, k: .014 }), nape(.165), E([0, .413, .02], [.0025, .026, .13], 0, 0, 0, { sub: true, k: .010 })], c, .005);
    }
    if (f) {
      const zopf = (pts, r, bn = H) => {     // geflochtener Zopf: drei umeinander laufende Stränge
        const path = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), n = Math.max(20, pts.length * 9), dark = Models.C(c);
        for (let k = 0; k < 3; k++) { const q = []; for (let i = 0; i <= n; i++) { const u = i / n, p = path.getPointAt(u), a = u * path.getLength() / r * 1.05 + k * TAU / 3, tn = path.getTangentAt(u), s1 = V(0, 0, 1).cross(tn).normalize(), s2 = tn.clone().cross(s1); p.addScaledVector(s1, Math.sin(a) * r * .62).addScaledVector(s2, Math.sin(a * 2) * r * .30); q.push(p.toArray()); } K.mb(bn, b => b.curve('hair', q, [r * .55, r * .62, r * .55, r * .34], { c: dark.clone().multiplyScalar(.82 + k * .13).getHex() })); }
      };
      if (!hut && !L.tuch && (P.look === 'vroni' ? t % 2 === 0 : t < 2)) { const ring = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * TAU + Math.PI; ring.push([Math.sin(a) * .100, .352 + Math.cos(a) * .012, Math.cos(a) * .110 - .020]); } zopf(ring, .023); }          // Haarkranz
      else if (L.tuch ? t < 2 : t % 2 || hut) for (const s of [-1, 1]) { zopf([[s * .088, .205, -.062], [s * .118, .130, -.050], [s * .122, .030, -.004], [s * .112, -.075, .052], [s * .108, -.135, .075]], .020); K.mb(H, b => { b.loft('cloth', [[-.010, .013, .013], [.010, .013, .013]], s * .1085, -.130, .072, { c: L.vest || 0x8e3439, seg: 9 }); for (const d of [-1, 1]) b.soft('cloth', .030, .018, .010, s * .1085 + d * .016, -.140, .082, { c: L.vest || 0x8e3439, rz: d * .5 }); }); }
      else mane(K, 'haar-dutt', [E([0, .275, -.158], [.047, .043, .040], 0), S([-.03, .262, -.145], [.03, .262, -.145], .02, .02, 0)], c, .006, !!P.kraus);
      return;
    }
    if (old && t === 3 && !hut) { mane(K, 'haar-kranz', [E([0, .235, -.045], [.105, .062, .110], 0), cut(.235, .12), nape(.165), E([0, .36, 0], [.095, .085, .12], 0, 0, 0, { sub: true, k: .015 }), ...ears], c); return; }   // Glatze mit Haarkranz
    const top = [[E([-.030, .372, .030], [.060, .030, .070], 0, .2, .25), E([.045, .355, .045], [.048, .034, .055], 0, .2, -.4)], [E([0, .372, .015], [.075, .036, .090], 0), E([0, .345, .078], [.060, .030, .030], 0, .4)], [E([.035, .365, .055], [.062, .030, .045], 0, .3, -.3), E([-.05, .35, .05], [.04, .034, .05], 0, .2, .5)], [E([0, .36, .02], [.09, .045, .09], 0)]][t];
    mane(K, `haar-m-${t}-${hut}-${old}`, [E([0, .284, -.032], [.104, .108, .122], 0), E([0, .225, -.080], [.085, .070, .055], 0), ...(hut ? [] : top), ...[-1, 1].map(s => E([s * .093, .230, .022], [.012, .040, .016], 0)), cut(old ? .215 : .190, old ? .128 : .120), nape(t === 3 ? .13 : .168), ...(hut ? [E([0, .44, 0], [.2, .07, .2], 0, 0, 0, { sub: true, k: .01 })] : []), ...ears], c, t === 1 ? .012 : .007);
  }
  // Kopftuch: liegt über dem Haar, hinten zum Dreieck gebunden, im Nacken geknotet
  function kopftuch(K, P) {
    const H = ID.head, c = P.L.tuch, form = Organic.sculpt('kopftuch', [E([0, .290, -.032], [.112, .114, .132], 0), E([0, .215, -.092], [.088, .078, .058], 0), S([0, .20, -.135], [0, .10, -.150], .040, .010, 0), E([0, .215, .118], [.120, .122, .096], 0, 0, 0, { sub: true, k: .008 }), E([0, .02, .02], [.24, .15, .15], 0, 0, 0, { sub: true, k: .01 })], { step: .0098, blend: .022, ao: .5, push: (x, y, z) => nz(x * 16, y * 26, z * 16) * .007 });
    K.add(form, { bone: H, local: true, stoff: 'cloth', color: c });
    K.mb(H, b => { b.soft('cloth', .022, .018, .016, 0, .165, -.158, { c }); for (const s of [-1, 1]) b.loft('cloth', [[0, .007, .005], [-.035, .015, .005], [-.075, .003, .003]], s * .012, .162, -.160, { c, rz: s * .55, rx: .15, seg: 8 }); });
  }
  function beardo(K, P) {
    const c = P.L.beard, t = P.bart, mouth = E([0, .1445, .112], [.023, .0085, .030], 0, 0, 0, { sub: true, k: .006 }), up = E([0, .245, .10], [.075, .068, .10], 0, 0, 0, { sub: true, k: .012 });
    const schnauz = [-1, 1].flatMap(s => t === 1 ? chain([[0, .163, .104], [s * .020, .160, .102], [s * .038, .156, .088], [s * .052, .168, .076]], [.0085, .0095, .0060, .0025], 0, { k: .006 }) : chain([[0, .163, .104], [s * .018, .160, .103], [s * .034, .148, .092], [s * .040, .134, .084]], [.0080, .0095, .0075, .004], 0, { k: .006 }));
    const voll = [E([0, .118, .040], [.070, .050, .062], 0), E([0, .098, .068], [.040, .034, .034], 0), ...[-1, 1].map(s => E([s * .078, .172, .012], [.017, .052, .026], 0))];
    if (t === 1) mane(K, 'bart-schnauz', schnauz, c, .003);
    else if (t === 2) mane(K, 'bart-kinn', [...schnauz, E([0, .096, .074], [.026, .030, .026], 0), S([0, .09, .078], [0, .058, .084], .017, .006, 0), mouth], c, .004);
    else mane(K, 'bart-voll-' + t + (P.kraus ? 'k' : ''), [...voll, ...schnauz, ...(t === 3 ? [E([0, .066, .066], [.046, .050, .034], 0), E([0, .025, .070], [.028, .042, .022], 0)] : []), up, mouth], c, .008, !!P.kraus);
  }
  // Drehkörper mit eigener Form je Winkel (Hüte)
  const lathe = (K, prof, o) => K.add(sheet(prof.length - 1, 36, (u, v) => { const p = prof[Math.round(v * (prof.length - 1))], a = Math.PI - u * TAU, s = Math.sin(a), k = Math.cos(a), f = o.form ? o.form(a, p[0], p[1]) : 0; return V(s * p[0] * (o.oval || .90), p[1] + f, k * p[0] * 1.04 - .016 + (p[2] || 0)); }, o.dick || .006), { bone: ID.head, local: true, stoff: o.stoff || 'felt', color: o.c, colorAt: o.colorAt });
  function hat(K, P) {
    const { L, look } = P, c = L.hat, H = ID.head, C = Models.C, band = C(c).clone().multiplyScalar(.45).getHex(), t = Math.floor(P.nase * 97) % 3;
    const krempe = (r0, r1, y, bend, wave) => lathe(K, [[r1, y], [r1 * .93, y + .001], [lerp(r0, r1, .5), y + .002], [r0, y + .004]], { c, dick: .007, form: (a, r) => { const k = clamp((r - r0) / (r1 - r0), 0, 1); return k * k * (bend * Math.abs(Math.sin(a)) - .020 * Math.max(0, Math.cos(a)) + (wave || 0) * Math.sin(a * 3 + P.nase * 6)); } });
    const krone = (r, y, h, taper, dent) => lathe(K, [[r, y], [r * 1.0, y + h * .25], [r * lerp(1, taper, .6), y + h * .65], [r * taper, y + h * .92], [r * taper * .86, y + h], [r * taper * .45, y + h * .985], [.001, y + h * .97]], { c, form: (a, q, yy) => -dent * smooth(r * .95, r * .4, q) - dent * .5 * Math.max(0, Math.cos(a)) * smooth(y + h * .6, y + h, yy) });
    const schnur = (y, r, col, h = .018, stoff = 'cloth') => lathe(K, [[r, y], [r * .995, y + h]], { c: col, stoff, dick: .004 });
    if (look === 'koch') { lathe(K, [[.120, .318], [.121, .375]], { c: 0xf4f1ea, stoff: 'cloth' }); lathe(K, [[.118, .372], [.150, .405], [.155, .44], [.125, .475], [.06, .485], [.001, .486]], { c: 0xf4f1ea, stoff: 'cloth', form: (a, r) => .010 * Math.sin(a * 11) * smooth(.05, .14, r) }); return; }
    if (['soldat', 'offizier', 'zoellner'].includes(look)) {   // Schirmmütze bzw. Tschako mit Messingschild
      const hoch = look === 'zoellner' ? .10 : .155; lathe(K, [[.122, .315], [.120, .36], [look === 'zoellner' ? .142 : .114, .315 + hoch], [.10, .318 + hoch], [.001, .320 + hoch]], { c }); schnur(.318, .125, look === 'offizier' ? 0xb99a4a : band, .026);
      K.add(sheet(4, 14, (u, v) => { const a = (.5 - u) * 2.1, r = .118 + v * .062; return V(Math.sin(a) * r * .92, .326 - v * .030, Math.cos(a) * r * 1.02 - .016); }, .005), { bone: H, local: true, stoff: 'horn', color: 0x14120f }); K.mb(H, b => { b.ball('metal', .017, 0, .375, .108, { c: 0xb08d3e, sz: .4 }); }); return;
    }
    if (look === 'hirte' || look === 'sauhirt' || look === 'fischer' || look === 'bettler' || look === 'wanderer' && t === 1 || look === 'knecht' && P.female) { krempe(.112, .235, .335, -.028, .012); krone(.122, .332, .100, .80, .012); schnur(.340, .125, band, .015, 'leather'); return; }     // breiter Hirtenhut
    if (look === 'haendler' || look === 'selcher' || look === 'hehler' || look === 'senner') { krempe(.112, .190, .337, .012, 0); krone(.121, .333, .140, .92, .004); schnur(.342, .124, 0x3a2f2a, .030); return; }                       // hoher schwarzer Filz
    if (look === 'dieb' || look === 'marodeur' || look === 'schlurfer') { krempe(.112, .195, .333, -.04, .016); krone(.122, .330, .085, .82, .030); return; }                                    // zerdrückter Schlapphut
    // Tiroler Hut: schmale, hinten aufgeschlagene Krempe, gekniffene Krone, Kordel; Feder, Gamsbart oder Blumen
    krempe(.110, .182, .336, .022, 0); krone(.121, .332, .118, .72, .020); const kc = look === 'jaeger' ? 0x5a6b3a : [0x8a2f25, 0xb99a4a, 0x2f4a33][t]; for (let k = 0; k < 3; k++) schnur(.343 + k * .0085, .1235 - k * .0012, k === 1 ? band : kc, .007);
    const local = (x, y, z) => V(x, y, z).applyMatrix4(K.bones[H].matrixWorld).toArray();
    if (look === 'fuehrer' || look === 'jaeger' || look === 'musikant' || look === 'soeldner') Actors.tuft(K, H, 46, (u, r) => { const a = u * 41, k = Math.sqrt(u); return [local(.100, .352, -.075), [Math.sin(a) * .55 * k + .12, 1, Math.cos(a) * .55 * k - .3], .100 + .02 * r()]; }, { c: 0x33241a, w: .0035, fall: 0, seed: 12 });   // Gamsbart
    else { const g = sheet(8, 2, (u, v) => { const w = .017 * Math.sin(Math.PI * (v * .86 + .08)); return V(.112 + v * .030 + v * v * .02 + (u - .5) * 1.2 * w, .352 + v * .150, -.045 - v * .055 + (u - .5) * 1.6 * w); }, .003); K.add(g, { bone: H, local: true, stoff: [.62, .6, 0, 1], colorAt: (x, y) => Actors.mix(look === 'sepp' ? 0xc9c4b2 : [0x6b4a2a, 0x3f5a3a, 0xc9c4b2][t], 0x2a211b, Math.sin(y * 260) > .55 ? .55 : 0) }); }
  }
  // --------------------------------- Rumpf -----------------------------------
  function torso(f) {
    const L = f ? [E([0, .885, -.006], [.150, .105, .104], 0), E([0, 1.03, 0], [.108, .13, .084], 0), E([0, 1.185, -.004], [.130, .145, .094], 0), E([0, 1.205, .052], [.108, .062, .058], 0), S([-.104, 1.332, -.014], [.104, 1.332, -.014], .041, .041, 0), ...[-1, 1].map(s => S([s * .030, 1.395, -.020], [s * .095, 1.346, -.016], .030, .032, 0)), E([0, 1.375, -.018], [.054, .07, .052], 0)]
      : [E([0, .880, -.008], [.146, .105, .102], 0), E([0, 1.02, 0], [.134, .14, .094], 0), E([0, 1.195, -.004], [.156, .160, .106], 0), E([0, 1.265, .040], [.125, .058, .062], 0), S([-.120, 1.336, -.014], [.120, 1.336, -.014], .050, .050, 0), ...[-1, 1].map(s => S([s * .040, 1.405, -.022], [s * .115, 1.350, -.016], .040, .040, 0)), E([0, 1.385, -.020], [.068, .068, .060], 0)];
    return L;
  }
  const memoT = {};
  function torsoPoint(a, y, f, m = .009) {
    const shapes = memoT[f] || (memoT[f] = torso(f)), dx = Math.sin(a), dz = Math.cos(a); let lo = 0, hi = .32;
    for (let i = 0; i < 16; i++) { const t = (lo + hi) * .5; let d = 1e5; for (const s of shapes) { const v = s.distance(dx * t, y, dz * t), h = clamp(.5 + .5 * (v - d) / .045, 0, 1); d = lerp(v, d, h) - .045 * h * (1 - h); } if (d < 0) lo = t; else hi = t; }
    const r = (lo + hi) * .5 + m; return V(dx * r, y, dz * r);
  }
  // Faltenwurf: Züge laufen von den Beugestellen weg (Ellbogen, Taille, Schritt, Knie) und sind dort am tiefsten
  function falten(x, y, z, f, kurz, lang, glatt) {
    const ax = Math.abs(x), axm = f ? AX.f : AX.m, arm = ax > axm + (1.33 - y) * .18 - .02 && y > .86 && ax > .15;
    const zug = (p, k) => { const n = p + nz(x * 5, y * 4, z * 5) * 1.5, t = .5 + .5 * Math.cos(n * TAU); return (Math.pow(t, 1.6) - .4) * k * (.55 + .9 * (nz(x * 7 + 9, y * 6, z * 7) + .5)); };
    if (arm) { if (kurz && (1.355 - y) / .955 > (f ? .13 : .30)) return 0; const tief = .25 + Math.exp(-(((y - 1.085) / .075) ** 2)) + (kurz ? 0 : .8 * Math.exp(-(((y - .925) / .045) ** 2))) + .4 * Math.exp(-(((y - 1.27) / .05) ** 2)); return zug(y * 15 + Math.atan2(z, ax - .22) * .9, .0046 * tief); }
    if (y > .80) return glatt ? 0 : zug(y * 13 + ax * 5 + z * 4, .0075 * (.22 + Math.exp(-(((y - .93) / .085) ** 2)))) + (y > 1.2 ? zug(ax * 14 + y * 9, .003) : 0);
    if (lang) return zug(y * 7 + z * 9 + ax * 7, .0055 * (.35 + .9 * Math.exp(-(((y - .45) / .07) ** 2)) + 1.1 * Math.exp(-(((y - .15) / .06) ** 2)) + .7 * Math.exp(-(((y - .78) / .06) ** 2))));
    return y > .49 ? zug(y * 7 + ax * 10 + z * 7, .0045 * (.5 + Math.exp(-(((y - .79) / .06) ** 2)) + .6 * Math.exp(-(((y - .54) / .04) ** 2)))) : zug(y * 34, .0022 * (.35 + Math.exp(-(((y - .19) / .045) ** 2)))) + .0011 * Math.cos(Math.atan2(ax - .1, z) * 22);
  }
  function koerperForm(P) {
    const { female: f, kurz, lang, rock } = P, glatt = !!P.L.vest;
    return Organic.sculpt(`leib-${f}-${kurz}-${lang}-${rock}-${glatt}`, (() => {
      const L = torso(f).map(s => s), ax = f ? AX.f : AX.m, w = f ? .90 : 1; L[0].bone = ID.pelvis;
      for (const s of [-1, 1]) {
        const [u, l] = s < 0 ? ID.L : ID.R, leg = s < 0 ? ID.legL : ID.legR, at = (d, z = 0) => [s * (ax + Math.sin(.30) * d), 1.355 - Math.cos(.30) * d, z], k = { k: .035 };
        L.push(E(at(.030, -.004), [.047 * w, .056, .051 * w], u, 0, s * .3));
        if (f && kurz) L.push(E(at(.075), [.066, .062, .064], u, 0, s * .3, k), S(at(.12), at(.27, .002), .036, .031, u, k), S(at(.27, .002), at(.50, .026), .033, .0225, l, k));       // Puffärmel, bloßer Unterarm
        else L.push(S(at(.05), at(.20), .047 * w, .046 * w, u, k), S(at(.20), at(.285, .002), .046 * w, .043 * w, u, k), ...(kurz ? [E(at(.262, .002), [.052, .026, .052], u, 0, s * .3, { k: .012 }), S(at(.29, .002), at(.40, .014), .037, .035, l, k), S(at(.40, .014), at(.50, .026), .035, .026, l, k)] : [S(at(.285, .002), at(.42, .016), .045 * w, .043 * w, l, k), E(at(.455, .022), [.047 * w, .040, .046 * w], l, 0, s * .3, k), S(at(.46, .022), at(.505, .027), .040 * w, .034 * w, l, k)]));
        const x = s * .095; if (!rock) L.push(E([x * 1.02, .80, -.012], [.082, .13, .092], leg[0]));
        if (rock) L.push(S([x, .74, 0], [x, .45, 0], .066, .048, leg[0], k), E([x, .34, -.012], [.046, .115, .050], leg[1], 0, 0, k), S([x, .30, -.006], [x, .10, -.004], .036, .031, leg[1], k));
        else if (lang) L.push(S([x, .74, -.004], [x, .45, .008], .078, .062, leg[0], k), S([x, .45, .008], [x, .20, -.004], .061, .054, leg[1], k), E([x, .155, .002], [.058, .045, .064], leg[1], 0, 0, k));
        else L.push(S([x, .74, -.002], [x, .52, .008], .079, .066, leg[0], k), E([x, .515, .008], [.0695, .026, .070], leg[0], 0, 0, { k: .012 }), E([x, .455, .010], [.047, .05, .050], leg[1], 0, 0, k), E([x * 1.02, .335, -.014], [.050, .125, .056], leg[1], 0, 0, k), S([x, .30, -.006], [x, .10, -.004], .039, .036, leg[1], k), E([x, .418, .006], [.0535, .016, .056], leg[1], 0, 0, { k: .010 }));
      }
      return L;
    })(), { grid: [.0185, [[-9, .017]], .017], blend: .040, ao: .75, push: (x, y, z) => falten(x, y, z, f, kurz, lang, glatt) });
  }
  function hand(K, side, P) {
    const f = P.female, w = f ? .88 : 1, id = side < 0 ? ID.L : ID.R, Pm = id[3], Fi = id[4];
    const L = [E([0, -.042, 0], [.033 * w, .040, .0165], 0), E([side * .022 * w, -.036, .007], [.017, .027, .016], 0), S([0, .012, 0], [0, -.02, 0], .023 * w, .026 * w, 0), S([side * .030 * w, -.040, .007], [side * .043 * w, -.068, .020], .0108, .0092, 0, { k: .008 }), S([side * .043 * w, -.068, .020], [side * .040 * w, -.092, .027], .0092, .0072, 0, { k: .006 })];
    for (let i = 0; i < 4; i++) { const x = (-.0255 + i * .017) * w, l = [.036, .045, .042, .030][side > 0 ? 3 - i : i]; L.push(S([x, -.070, .001], [x * 1.03, -.070 - l * .55, .006], .0092, .0085, 1, { k: .004 }), S([x * 1.03, -.070 - l * .55, .006], [x, -.070 - l, .017], .0083, .0068, 1, { k: .004 })); }
    const form = Organic.sculpt(`hand-${side}-${f}`, L, { step: .0068, blend: .010, ao: .6 }), c = new THREE.Color(), base = Models.C(P.skin), rot = P.haut ? Models.C(P.skin).clone().lerp(Models.C(0xc08a68), .55) : Models.C(0xb0523f);
    // Handfläche und Finger sind zwei Knochen; die Haut an den Grundgelenken folgt beiden
    const m = K.bones[Pm].matrixWorld, inv = m.clone().invert(), q = V(0, 0, 0);
    K.add(form, { matrix: m, stoff: P.haut ? GLANZ : 'skin', weight: (x, y, z) => { q.set(x, y, z).applyMatrix4(inv); return [Pm, Fi, Math.abs(q.x) > .031 * w && q.y > -.078 ? 0 : smooth(-.060, -.080, q.y)]; }, colorAt: (x, y, z) => { q.set(x, y, z).applyMatrix4(inv); return c.copy(base).lerp(rot, .16 + .14 * smooth(-.07, -.11, q.y)); } });
  }
  function boot(K, side, P) {
    const leg = side < 0 ? ID.legL : ID.legR, x = side * .095, tx = x + side * .012, form = Organic.sculpt('schuh', [E([0, .062, -.030], [.040, .052, .046], 0), S([0, .060, -.01], [.004, .050, .075], .040, .036, 0), E([.007, .046, .115], [.043, .037, .056], 0), S([0, .08, -.012], [0, .185, -.010], .046, .052, 0, { k: .02 }), E([0, .178, -.010], [.056, .016, .058], 0, 0, 0, { k: .01 })], { step: .0125, blend: .030, ao: .6, push: (X, Y, Z) => { const t = Math.abs((Y * 40 + Z * 14) % 1 - .5); return Y > .06 && Y < .15 ? -t * .002 : 0; } });
    const M = new THREE.Matrix4().makeScale(side, 1, 1).premultiply(new THREE.Matrix4().makeRotationY(side * .14)).premultiply(new THREE.Matrix4().makeTranslation(x, .004, 0)), g = form.clone(); if (side < 0) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
    const lc = P.rock ? 0x2e211a : P.look === 'soldat' || P.look === 'offizier' ? 0x1c1917 : [0x4a3222, 0x3c2a1e, 0x574029][P.face % 3];
    K.add(g, { matrix: M, stoff: 'leather', weight: (X, y) => [leg[2], leg[1], smooth(.09, .14, y)], colorAt: (X, y, z) => Actors.mix(lc, 0x8a6f4e, smooth(.05, .0, y) * .35 + smooth(.10, .15, z) * .16) }); g.dispose();
    // Sohle mit Absatz, Rahmennaht, Haken und Riemen
    const sohle = (z0, z1, w0, w1, y0, y1) => K.add(sheet(2, 20, (u, v) => { const a = u * TAU, z = lerp(z0, z1, .5 + .5 * Math.cos(a)), w = lerp(w0, w1, .5 + .5 * Math.cos(a)); return V(Math.sin(a) * w, v < .4 ? y0 : v < .6 ? y1 : y1 + .002, z).applyMatrix4(M); }), { bone: leg[2], stoff: 'leather', color: 0x1d1814 });
    sohle(-.080, .172, .040, .050, -.004, .020); sohle(-.080, -.018, .043, .043, -.004, .034);
    if (!P.rock) K.mb(leg[2], b => { b.at(0, .004 - .10, 0, side * .14, () => { for (let k = 0; k < 4; k++) { const y = .090 + k * .017, z = .070 - k * .022 + (k > 1 ? .006 : 0); b.beam('cloth', [-.019, y, z], [.019, y + .010, z - .008], .0045, { c: 0xa9977a }); b.beam('cloth', [.019, y, z], [-.019, y + .010, z - .008], .0045, { c: 0xa9977a }); } }); });
  }
  // -------------------------------- Kleidung ---------------------------------
  const armTeil = (x, y, f) => Math.abs(x) > (f ? AX.f : AX.m) + (1.33 - y) * .18 - .02 && y > .86 && Math.abs(x) > .15;
  function leib(K, P) {
    const { L, female: f, kurz, lang, rock } = P, C = Models.C, c = new THREE.Color(), shirt = C(L.shirt), pants = C(L.pants), sock = C(L.sock), arm = P.jacke && L.vest && P.look !== 'soeldner' ? C(L.vest) : shirt, skin = C(P.skin), ax0 = f ? AX.f : AX.m;
    const haut = (x, y, z) => armTeil(x, y, f) ? kurz && (1.355 - y) / .955 > (f ? .125 : .292) + (f ? 0 : .004 * Math.sin(z * 90)) : f && rock && y > 1.288 + Math.abs(x) * .22 && z > -.02 && Math.abs(x) < .088 || y > 1.385 && Math.hypot(x, z + .02) < (f ? .062 : .080);
    K.add(koerperForm(P), {
      stoffAt: (x, y, z) => haut(x, y, z) ? (P.haut ? GLANZ : Organic.STOFF.skin) : armTeil(x, y, f) || y > .845 ? Organic.STOFF.cloth : !lang && !rock && y > .497 && P.leder ? Organic.STOFF.leather : !lang && y < .497 ? [.50, .97, 0, 1] : Organic.STOFF.cloth,
      colorAt: (x, y, z) => { if (haut(x, y, z)) return c.copy(skin); const seit = Math.abs(Math.atan2(x, z)); c.copy(armTeil(x, y, f) || P.jacke && L.vest && y > .73 && seit > .10 + .16 * smooth(1.12, 1.34, y) + .12 && y < 1.375 ? arm : !P.jacke && L.vest && y > .85 && (f ? y < 1.245 : seit > .10 && y < 1.33 - .19 * Math.pow(Math.max(0, Math.cos(seit)), 5) - .10 * Math.pow(Math.sin(seit), 6)) ? C(L.vest) : y > .845 ? shirt : rock || !lang && y < .497 ? sock : pants);
        if (P.leder && !lang && y < .845 && y > .497) c.multiplyScalar(1 + .22 * smooth(.62, .55, y) * smooth(-.02, .06, z) + nz(x * 14, y * 14, z * 14) * .35);             // speckig geriebene Knie
        return c.multiplyScalar(1 + nz(x * 6, y * 6, z * 6) * .16 - (lang ? .25 * smooth(.25, .08, y) : 0)); } });
  }
  const band = (K, pts, w, stoff, color, bone = 0, dick = .004, weight) => { const path = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), n = pts.length * 4; K.add(sheet(n, 2, (u, v) => { const p = path.getPointAt(v), t = path.getTangentAt(v), out = V(p.x * .9, 0, p.z).normalize(), side = V(0, 0, 0).crossVectors(t, out).normalize(); return p.addScaledVector(side, (u - .5) * w); }, dick), { bone, weight, stoff, color }); };
  const auf = (a, y, f, m) => torsoPoint(a, y, f, m).toArray();
  function kleidung(K, P) {
    const { L, female: f, look, leder, lang, rock, jacke } = P, C = Models.C, dunkel = (c, k) => C(c).clone().multiplyScalar(k).getHex(), knopf = look === 'soldat' || look === 'offizier' ? 0xb08d3e : 0xa9a08a, off = L.vest ? .012 : 0;
    // Kragen
    if (!rock) {
      const R = f ? .062 : .080; for (const s of [-1, 1]) K.add(sheet(3, 10, (u, v) => { const a = s * lerp(.12, Math.PI, u), r = R + .004 + v * .018, y = 1.412 - v * (.038 + .022 * smooth(.6, 0, u)) + (v < .1 ? .006 : 0); return V(Math.sin(a) * r, y + .002 + .012 * Math.abs(Math.sin(a)), Math.cos(a) * r * .98 - .016 + v * .010 * Math.cos(a)); }, s > 0 ? -.005 : .005), { bone: 0, stoff: 'cloth', color: jacke && L.vest ? dunkel(L.vest, .6) : L.shirt });
      if (!jacke && (P.nase > .62 || look === 'fuehrer')) { K.mb(0, b => { const p = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * TAU; p.push([Math.sin(a) * (R + .013), 1.390 - .016 * Math.cos(a), Math.cos(a) * (R + .013) - .012]); } b.curve('cloth', p, [.009, .009], { c: [0x9a2f28, 0x3a5a7a, 0xb08a3a][P.face % 3] }); for (const s of [-1, 1]) b.loft('cloth', [[0, .006, .006], [-.03, .016, .006], [-.065, .020, .005], [-.075, .002, .002]], s * .006, 1.375, .066, { c: [0x9a2f28, 0x3a5a7a, 0xb08a3a][P.face % 3], rz: s * .28, rx: -.25, seg: 8 }); }); }
    } else K.mb(0, b => { const p = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * TAU; p.push([Math.sin(a) * .0585, 1.412, Math.cos(a) * .0585 - .022]); } b.curve('cloth', p, [.0065, .0065], { c: 0x1d1a1c }); b.ball('metal', .009, 0, 1.404, .040, { c: 0xb9a05a, smooth: true }); });
    if (jacke && L.vest) {   // Joppe: vorn offen, Revers und Schöße, Knöpfe und Taschenpatten
      const rand = y => .10 + .16 * smooth(1.12, 1.34, y) + .10 * smooth(.95, .72, y), pt = (a, y) => { const p = auf(a, Math.max(y, .87), f, .016 + .018 * smooth(1.02, .87, y) + .006 * smooth(1.15, 1.3, y)), k = 1 + Math.max(0, .87 - y) * .85 + .012 * Math.sin(a * 9) * smooth(.9, .72, y); return V(p[0] * k, y, p[2] * k); };
      const mund = mannschaft => mannschaft; K.add(sheet(20, 46, (u, v) => { const y = lerp(.715, 1.352, v), a = lerp(rand(y), TAU - rand(y), 1 - u); return pt(a, y); }, -.008), { weight: (x, y) => [0, 1, smooth(.90, .76, y) * .8], stoff: 'felt', color: L.vest });
      for (const s of [-1, 1]) {
        K.add(sheet(8, 3, (u, v) => { const y = lerp(1.10, 1.372, v), a = s * lerp(rand(y), rand(y) + .10 + .38 * Math.sin(v * 2.6), u), p = auf(a, Math.min(y, 1.35), f, .024); return V(p[0], y, p[2] + (y > 1.35 ? -.02 : 0)); }, s > 0 ? .005 : -.005), { bone: 0, stoff: 'felt', color: dunkel(L.vest, look === 'jaeger' || look === 'zoellner' ? .55 : .75) });
        K.mb(0, b => { for (let k = 0; k < 4; k++) { const p = pt(s * (rand(.86 + k * .075) + .09), .86 + k * .075); b.ball('metal', .0085, p.x, p.y, p.z + .010, { c: knopf, smooth: true, sz: .5 }); } });
        band(K, [.0, .5, 1].map(t => { const p = pt(s * lerp(.50, 1.10, t), .86); return [p.x * 1.02, .868 - .006 * t, p.z * 1.02]; }), .030, 'felt', dunkel(L.vest, .8), 1);
      }
      if (look === 'soldat' || look === 'offizier' || look === 'soeldner') { band(K, [auf(-.95, 1.33, f, .026), auf(-.35, 1.18, f, .028), auf(.25, 1.02, f, .028), auf(.95, .88, f, .028)], .034, 'leather', look === 'soeldner' ? 0x4a3524 : 0xd8d2c0); }
    } else if (L.vest) {
      const top = a => f ? 1.262 - .030 * Math.pow(Math.max(0, Math.cos(a)), 6) + .02 * smooth(.6, 1.5, Math.abs(Math.sin(a))) : 1.350 - .19 * Math.pow(Math.max(0, Math.cos(a)), 5) - .10 * Math.pow(Math.abs(Math.sin(a)), 6), unten = a => f ? .845 : .835 - .026 * Math.pow(Math.max(0, Math.cos(a * 1 - Math.sign(Math.sin(a)) * .22)), 14);
      const seite = f ? null : (u => .022 + u * (TAU - .044));
      K.add(sheet(16, 54, (u, v) => { const a = f ? -u * TAU : TAU - seite(u), y = lerp(unten(a), top(a), v); return V(...auf(a, y, f, (f ? .010 : .013) + .022 * smooth(1.02, .87, y))); }, -.007), { weight: (x, y) => [0, 1, smooth(.90, .84, y) * .6], stoff: 'felt', colorAt: (x, y, z) => { const a = Math.atan2(x, z), n = Math.abs(a) > .30 && Math.abs(a) < .325 && f; return Actors.mix(L.vest, 0x000000, n ? .45 : 0).multiplyScalar(1 + nz(x * 20, y * 20, z * 20) * .12); } });
      const kante = []; for (let k = 0; k <= 30; k++) { const a = lerp(-Math.PI, Math.PI, k / 30); kante.push(auf(a, top(a) + .002, f, .013)); } K.mb(0, b => b.curve('cloth', kante, [.0035, .0035], { c: f ? 0x2a4030 : dunkel(L.vest, .6) }));
      if (f) {        // Geschnür mit Silberhaken, Trägerbänder
        for (const s of [-1, 1]) { band(K, [auf(s * .62, 1.262, f, .012), [s * .108, 1.345, .062], [s * .118, 1.383, -.012], [s * .105, 1.335, -.082], auf(s * 2.55, 1.255, f, .012)], .034, 'felt', L.vest); K.mb(0, b => { for (let k = 0; k < 6; k++) { const p = auf(s * .22, .905 + k * .058, f, .016); b.ball('metal', .0065, p[0], p[1], p[2], { c: 0xc2bca8, smooth: true, sz: .6 }); } for (let k = 0; k < 5; k++) { const p = auf(s * .22, .905 + k * .058, f, .020), q = auf(-s * .22, .963 + k * .058, f, .020); b.curve('metal', [p, [0, (p[1] + q[1]) / 2, Math.max(p[2], q[2]) + .010], q], [.0022, .0022], { c: 0xb8b2a0 }); } }); }
        for (const s of [-1, 1]) K.mb(0, b => { const p = []; for (let i = 0; i <= 8; i++) { const t = i / 8; p.push([s * lerp(.004, .100, t), 1.292 + .012 * Math.sin(t * 9) + t * .035, lerp(.112, .055, t * t)]); } b.curve('cloth', p, [.008, .006], { c: 0xf4f0e6 }); });        // Rüsche am Ausschnitt
      } else {
        K.mb(0, b => { for (let k = 0; k < 6; k++) { const y = .868 + k * .050, p = auf(.10, y, f, .020); b.ball('metal', .0078, p[0], y, p[2], { c: 0xb3ab94, smooth: true, sz: .5 }); } for (const s of [-1, 1]) { const q = []; for (let k = 0; k < 6; k++) q.push(auf(s * (.46 + k * .075), .945 + k * .0025, f, .015)); b.curve('felt', q, [.0045, .0045], { c: dunkel(L.vest, .7) }); } const kette = []; for (let k = 0; k <= 8; k++) { const p = auf(lerp(.12, .62, k / 8), .948 - Math.sin(k / 8 * Math.PI) * .032, f, .020); kette.push(p); } b.curve('metal', kette, [.0028, .0028], { c: 0xc2a24e }); });
      }
    } else {
      const p = []; for (let k = 0; k < 7; k++) p.push(auf(0, lerp(.86, 1.36, k / 6), f, .004)); band(K, p, .030, 'cloth', dunkel(L.shirt, .93)); K.mb(0, b => { for (let k = 0; k < 6; k++) { const y = .90 + k * .078, q = auf(0, y, f, .010); b.ball('plain', .0055, 0, y, q[2], { c: 0xd8cfb8, detail: 1, sz: .5 }); } });
    }
    if (!f && !L.vest) {    // Hosenträger mit Quersteg, bei der Lederhose bestickt
      const c = leder ? dunkel(L.pants, .82) : 0x4a3524, m = off + .009; for (const s of [-1, 1]) band(K, [auf(s * .62, .84, f, m), auf(s * .56, 1.02, f, m), auf(s * .52, 1.20, f, m), [s * .104, 1.358, .062], [s * .108, 1.398, -.014], [s * .095, 1.350, -.088], auf(s * (Math.PI - .42), 1.12, f, m), auf(s * (Math.PI - .16), .85, f, m)], .032, 'leather', c);
      if (leder && !L.vest) { const st = [-1, -.5, 0, .5, 1].map(t => auf(t * .52, 1.155 - .010 * (1 - t * t), f, m + .003)); band(K, st, .046, 'leather', c); K.mb(0, b => { for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, q = auf(s * .16 + Math.cos(a) * .07, 1.147 + Math.sin(a) * .010, f, m + .008); b.ball('cloth', .0045, q[0], q[1], q[2], { c: 0xc9bd92, detail: 0 }); } }); }
    }
    if (!rock) {
      K.add(sheet(2, 40, (u, v) => V(...auf(-u * TAU, lerp(.822, .858, v), f, .020)), -.006), { bone: 1, stoff: 'leather', color: leder ? dunkel(L.pants, .7) : 0x33251a });
      if (leder && !lang) {   // Hosenlatz, Seitenstickerei, Hirschhornknöpfe
        const latz = (a, y) => auf(a, Math.max(.845, y), f, .013 + (.845 - y) * .02); K.add(sheet(5, 10, (u, v) => { const p = latz(lerp(-.62, .62, u), 1), y = lerp(.735, .838, v); const q = auf(lerp(-.62, .62, u) * lerp(.72, 1, v), Math.max(.80, y), f, .012 + (.80 - Math.min(.80, y)) * .10); return V(q[0], y, q[2]); }, .005), { bone: 1, stoff: 'leather', color: dunkel(L.pants, 1.12) });
        const st = look === 'jaeger' || P.face % 2 ? 0x8fa06a : 0xcabf94; K.mb(1, b => { b.at(0, -.92, 0, 0, () => { for (const s of [-1, 1]) { const z = y => auf(.3, Math.max(.80, y), f, .020)[2] + (.80 - Math.min(.8, y)) * .10; b.curve('cloth', [[s * .070, .826, z(.826)], [s * .040, .800, z(.80)], [s * .055, .772, z(.772)], [s * .018, .752, z(.752)]], [.0024, .0024], { c: st }); b.ball('horn', .0085, s * .066, .828, z(.828), { c: 0xcfc4a6, smooth: true, sz: .5 }); b.ball('horn', .0085, s * .020, .830, z(.83), { c: 0xcfc4a6, smooth: true, sz: .5 }); } }); });
        for (const s of [-1, 1]) { const leg = s < 0 ? ID.legL : ID.legR, hub = K.bones[leg[0]].matrixWorld.clone().invert(), pt = (y, k) => { const r = lerp(.084, .072, (.74 - y) / .22); return V(s * (.095 + r * Math.cos(k)), y, r * Math.sin(k) + .004).applyMatrix4(hub).toArray(); }; K.mb(leg[0], b => { const a = [], c2 = []; for (let i = 0; i <= 8; i++) { const y = lerp(.70, .525, i / 8); a.push(pt(y, .32 + .13 * Math.sin(i * 1.9))); c2.push(pt(y, .32)); } b.curve('cloth', a, [.0018, .0018], { c: st }); b.curve('leather', c2, [.0022, .0022], { c: dunkel(L.pants, .6) }); }); }
      } else { const q = auf(0, .84, f, .020); K.mb(1, b => { b.box('metal', .044, .032, .008, 0, -.096, q[2], { c: 0xa98c50 }); b.box('leather', .026, .016, .010, 0, -.088, q[2] + .001, { c: 0x33251a }); }); }
    }
    if (L.cape) {
      K.add(sheet(16, 34, (u, v) => { const a = lerp(Math.PI * .40, Math.PI * 1.60, 1 - u), y = lerp(.46, 1.365, v), k = 1 - v, r = lerp(.315, .135, Math.pow(v, 1.6)) + .020 * k * Math.sin(a * 7 + nz(u * 4, v * 2, 1) * 3); return V(Math.sin(a) * r * (1 + .10 * Math.sin(v * Math.PI)), y + .008 * Math.sin(a * 5) * k, Math.cos(a) * r * .92 - .022); }, -.008), { weight: (x, y) => [0, 1, 0], stoff: 'felt', colorAt: (x, y, z) => Actors.mix(L.cape, 0x000000, smooth(.7, .46, y) * .25) });
      K.mb(0, b => { const p = []; for (let i = 0; i <= 12; i++) { const a = lerp(-2.6, 2.6, i / 12) + Math.PI; p.push([Math.sin(a) * .098, 1.372 + .012 * Math.cos(a), Math.cos(a) * .088 - .016]); } b.curve('felt', p, [.020, .024, .020], { c: dunkel(L.cape, .85) }); b.ball('metal', .013, 0, 1.352, .082, { c: 0xa98c50, smooth: true, sz: .5 }); });
    }
    if (look === 'haendler') K.mb(0, b => {   // Kraxe
      for (const s of [-1, 1]) b.beam('timber', [s * .17, .70, -.17], [s * .15, 1.50, -.15], .030, { c: 0x6b5236 }); b.box('timber', .40, .50, .22, 0, .84, -.28, { c: 0x7d6446 }); for (let k = 0; k < 4; k++) b.box('timber', .41, .018, .235, 0, .88 + k * .125, -.28, { c: 0x5a4430 });
      b.loft('cloth', [[-.21, .02, .02], [-.19, .09, .08], [0, .12, .105], [.19, .09, .08], [.21, .02, .02]], 0, 1.44, -.28, { rz: Math.PI / 2, c: 0x8a4a3c, seg: 14 }); b.loft('cloth', [[-.15, .02, .02], [-.13, .07, .06], [0, .09, .08], [.13, .07, .06], [.15, .02, .02]], 0, 1.60, -.28, { rz: Math.PI / 2, c: 0xb7a67e, seg: 14 });
    });
    if (rock) kittel(K, P);
  }
  // Dirndlrock mit unregelmäßigen, zum Saum hin tieferen Falten; Schürze mit Schleife. Der Saum folgt den Beinen.
  function kittel(K, P) {
    const { L } = P, fold = (a, t) => (Math.pow(.5 + .5 * Math.sin(a * 15 + nz(Math.sin(a) * 2, t, Math.cos(a) * 2) * 5), 1.5) - .4) * .030 * Math.pow(1 - t, .8) + .012 * Math.sin(a * 3 + 1) * (1 - t);
    const point = (a, y, m = 0) => { const t = clamp((y - .215) / .64, 0, 1), e = Math.pow(1 - t, .82), r = fold(a, t), rx = lerp(.158, .300, e) + r + m, rz = lerp(.124, .255, e) + r + m; return V(Math.sin(a) * rx, y + .012 * Math.sin(a * 2) * (1 - t), Math.cos(a) * rz - .012 * (1 - t)); };
    const weight = (x, y, z) => { const w = (1 - smooth(.62, .85, y)) * (z > 0 ? .90 : .72); return x < 0 ? [1, ID.legL[0], w * smooth(-.02, .14, -x + .04)] : [1, ID.legR[0], w * smooth(-.02, .14, x + .04)]; };
    const c = L.pants, saum = Models.C(c).clone().lerp(Models.C(0xe0d4b8), .55).getHex();
    K.add(sheet(22, 96, (u, v) => point(-u * TAU, lerp(.215, .856, v)), -.007), { weight, stoff: 'cloth', colorAt: (x, y, z) => Actors.mix(c).multiplyScalar(1 + nz(x * 8, y * 4, z * 8) * .18) });
    for (const [y0, y1] of [[.246, .262], [.272, .278]]) K.add(sheet(1, 96, (u, v) => point(-u * TAU, lerp(y0, y1, v), .0035)), { weight, stoff: 'cloth', color: saum });
    const sch = P.look === 'vroni' ? 0xe3dac4 : P.look === 'koch' ? 0xf0ece2 : [0xd9d0ba, 0x7a94a8, 0xb06a5c, 0x8f9a6a, 0x4a3a5a][P.face];
    K.add(sheet(20, 32, (u, v) => { const a = lerp(-.86, .86, u), y = lerp(.262, .852, v); return point(a, y, .007 + .004 * Math.sin(u * 40) * (1 - v)); }, .005), { weight, stoff: 'cloth', colorAt: (x, y, z) => Actors.mix(sch, 0x5a4a42, Math.abs(Math.sin(Math.atan2(x, z) * 26)) > .93 && P.look !== 'vroni' ? .3 : 0) });
    K.add(sheet(2, 48, (u, v) => point(-u * TAU, lerp(.836, .866, v), .010), -.005), { bone: 1, stoff: 'cloth', color: sch });
    K.mb(1, b => b.at(0, -.92, 0, 0, () => { for (const s of [-1, 1]) { b.soft('cloth', .052, .030, .020, .055 + s * .026, .838, .118, { c: sch, rz: s * .35 }); b.loft('cloth', [[0, .006, .004], [-.06, .013, .004], [-.17, .016, .003], [-.175, .002, .002]], .055 + s * .010, .850, .128, { c: sch, rz: s * .10, rx: -.20, seg: 8 }); } b.soft('cloth', .020, .022, .020, .055, .842, .124, { c: sch }); }));
  }
  // ------------------------------- Aufbau -------------------------------------
  // Geometrien gleicher Figuren werden geteilt und gezählt; einige unbenutzte bleiben für die Rückkehr liegen, ältere werden freigegeben
  const pool = new Map();
  function release(key) { const e = pool.get(key); if (!e || --e.refs > 0) return; const idle = [...pool].filter(([, v]) => v.refs <= 0); if (idle.length > 12) { const [k, v] = idle.sort((a, b) => a[1].at - b[1].at)[0]; for (const g of v.geos) { g.userData.shared = false; g.dispose(); } pool.delete(k); } }
  let uhr = 0;
  function build(look, seed, L, skin, wer) {
    const P = person(look, seed, L, skin, wer), f = P.female, ax = f ? AX.f : AX.m, root = new THREE.Group(), mk = (parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent.add(b); return b; };
    const body = mk(root, 0, 0, 0), pelvis = mk(body, 0, .92, 0), head_ = mk(body, 0, 1.388, 0); head_.scale.setScalar(.78);
    const arm = s => { const u = mk(body, s * ax, 1.355, 0); u.rotation.z = s * .30; const l = mk(u, 0, -.28, 0), h = mk(l, 0, -.235, .028), p = mk(h, 0, 0, 0); p.rotation.y = -s * Math.PI / 2; const g = mk(p, 0, -.068, 0); u.userData.elbow = l; u.userData.hand = h; h.userData.finger = g; return [u, l, h, p, g]; };
    const leg = s => { const u = mk(pelvis, s * .095, -.04, 0), l = mk(u, 0, -.43, 0), t = mk(l, 0, -.35, 0); u.userData.knee = l; u.userData.foot = t; return [u, l, t]; };
    const aL = arm(-1), aR = arm(1), lL = leg(-1), lR = leg(1), bones = [body, pelvis, head_, ...aL, ...aR, ...lL, ...lR]; root.updateMatrixWorld(true);
    const key = look + '|' + seed + '|' + skin + '|' + Object.values(L).join() + (wer ? '|' + wer.g + (wer.haut || 0) : ''); let e = pool.get(key);
    if (!e) {
      const K = new Organic.Koerper(bones); leib(K, P); kleidung(K, P); statur(K, P); head(K, P); for (const s of [-1, 1]) { hand(K, s, P); boot(K, s, P); }
      const fine = K.build(); e = { geos: [fine, Organic.coarse(fine, .030), Organic.coarse(fine, .068)], refs: 0 }; pool.set(key, e);
    }
    e.refs++; e.at = ++uhr;
    const skeleton = new THREE.Skeleton(bones), free = skeleton.dispose; let open = true; skeleton.dispose = function () { free.call(skeleton); if (open) { open = false; release(key); } };
    const lod = Organic.stage(root, bones, e.geos, { skeleton, size: .85 }); head_.userData.eyeAnchors = [[-.049, .242, .094], [.049, .242, .094]];
    return { root, body, pelvis, legL: lL[0], legR: lR[0], armL: aL[0], armR: aR[0], handL: aL[2], handR: aR[2], head: head_, lod, person: P };
  }
  // Statur: Bauch, Taille und Schultern der rumpfgebundenen Teile
  function statur(K, P) {
    const s = P.statur; if (Math.abs(s) < .05) return;
    for (let i = 0, n = K.p.length / 3; i < n; i++) { if (K.bi[i * 4] > 1) continue; const y = K.p[i * 3 + 1], z = K.p[i * 3 + 2], b = Math.exp(-(((y - 1.0) / .17) ** 2)), g = 1 + s * .07 * b; K.p[i * 3] *= g; K.p[i * 3 + 2] = z * (1 + s * .06 * b) + (z > 0 ? Math.max(0, s) * .035 * b * smooth(0, .08, z) : 0); }
  }
  // Existing modules position held items in shoulder coordinates. Convert once
  // to the wrist socket so they follow the new elbow without changing their pose.
  function hold(h,side,item) {item.position.y+=.515;item.position.z-=.028;item.userData.held=true;h['arm'+side].userData.hand.add(item);return item;}
  function solveArm(h,side,target,k) {
    const upper=h['arm'+side],lower=upper.userData.elbow,start=upper.position,delta=target.clone().sub(start),length=Math.hypot(.235,.028),distance=clamp(delta.length(),.07,.28+length-.003),direction=delta.normalize();
    const pole=new THREE.Vector3(side==='L'?-1:1,-.28,-.45),bend=pole.addScaledVector(direction,-pole.dot(direction)).normalize();
    const reach=(.28*.28-length*length+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,.28*.28-reach*reach));
    const axisY=direction.clone().multiplyScalar(reach).addScaledVector(bend,height).normalize().negate(),axisX=new THREE.Vector3().crossVectors(direction,bend).normalize(),axisZ=new THREE.Vector3().crossVectors(axisX,axisY).normalize();
    const q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(axisX,axisY,axisZ));upper.quaternion.slerp(q,k);
    const flex=-Math.acos(clamp((distance*distance-.28*.28-length*length)/(2*.28*length),-1,1))+Math.atan2(.028,.235);
    lower.rotation.x=lerp(lower.rotation.x,flex,k);
  }
  // -------------------------------- Bewegung ----------------------------------
  // Module setzen nach animate() gern eigene Arm- und Beinwinkel (zielen, sitzen, angeln). Weichen die Winkel von den zuletzt hier gesetzten ab,
  // hält sich die Grundhaltung zurück: Ellbogen neutral, und wer mit waagrechten Oberschenkeln sitzt, winkelt die Knie ab.
  const ZIEL = { hueften: [.235, .985, .055], rueckenR: [.075, .93, -.165], rueckenL: [-.065, .95, -.170], traegerR: [.095, 1.13, .150], schuerzeL: [-.045, .93, .185], schuerzeR: [.045, .925, .190] }, vA = V(0, 0, 0), qS = new THREE.Quaternion(), qH = new THREE.Quaternion();
  function animate(h, anim, dt, carry, speed) {
    if (!(dt > 0)) { if (h.haltung) return; dt = .1; }   // Pause: Haltung einfrieren (wer erst während der Pause dazukommt, nimmt einmal seine Haltung ein)
    h.haltung = true;
    dt = Math.min(dt, .1); h.t += dt * (anim === 'walk' || anim === 'carry' ? speed : 1);
    const t = h.t, P = h.props, N = h.person, S1 = h.st || (h.st = { r: mulberry32(Math.round(h.t * 1e4)), g: 0, gT: 3 + h.t % 6, lookT: 0, ly: 0, lx: 0, side: h.t % 2 < 1 ? -1 : 1, sideT: 4, stand: 1, fremd: 0, set: null, geste: 0 }), legs = [h.legL, h.legR];
    // Wer hat die Gelenke seit dem letzten Bild verstellt?
    if (S1.set) { const d = Math.abs(h.armL.rotation.x - S1.set[0]) + Math.abs(h.armR.rotation.x - S1.set[1]) + Math.abs(h.armL.rotation.z - S1.set[2]) + Math.abs(h.armR.rotation.z - S1.set[3]); S1.fremd = d > .02 ? 1.2 : Math.max(0, S1.fremd - dt); S1.sitzt = h.legL.rotation.x < -.9 && h.legR.rotation.x < -.9 && Math.abs(h.legL.rotation.x - S1.set[4]) > .05; }
    let lL = 0, lR = 0, kL = .04, kR = .04, fL = 0, fR = 0, aL = 0, aR = 0, aLz = -.09, aRz = .09, eL = -.20, eR = -.20, by = 0, lean = 0, hx = 0, hy = 0, hz = 0, px = 0, py = 0, pz = 0, bz = 0, byaw = 0, spreiz = 0;
    let tool = h.look === 'hirte' ? 'staff' : null; const phi = t * 9.5, walking = anim === 'walk' || anim === 'carry';
    switch (anim) {
      case 'walk': case 'carry': {
        const s = Math.sin(phi), c = Math.cos(phi), last = !!carry, A = last ? .44 : .52;
        // s > 0: linkes Bein hinten. Schwungphase, solange das Bein nach vorn läuft
        const bein = (s, c) => { const schwung = smooth(.15, -.75, c), hip = s * A - .07, knie = .10 + schwung * .80 + .10 * smooth(.2, .9, c) * smooth(.6, -.2, Math.abs(s)), fuss = -(hip + knie) * (1 - schwung) * (s > 0 ? 1 - .75 * smooth(.25, 1, s) : 1) - .18 * smooth(-.55, -1, s) + .22 * schwung * smooth(-.3, .8, s); return [hip, knie, clamp(fuss, -.55, .65)]; };
        [lL, kL, fL] = bein(s, c); [lR, kR, fR] = bein(-s, -c);
        by = .012 * Math.cos(phi * 2) - .014; lean = last ? .09 : .045; py = s * .12; pz = c * .045; px = -c * .012; byaw = -s * .05; bz = -c * .018; hy = s * .03; hz = c * .012;
        aL = -s * .42; aR = s * .42; eL = -.26 - Math.max(0, s) * .34; eR = -.26 - Math.max(0, -s) * .34; aLz = -.07; aRz = .07;
        if (carry === 'stamm') { aR = -2.7; aRz = .1; } else if (carry) { aL = -1.15; aR = -1.15; aLz = -.25; aRz = .25; } else if (tool) { aR = -.5 + s * .12; eR = -.45; } break; }
      case 'chop': { const p = t * 1.05 % 1, sw = p < .62 ? lerp(-.7, -2.9, smooth(0, .62, p)) : p < .74 ? lerp(-2.9, -.55, (p - .62) / .12) : -.55 - (p - .74) * .5; aL = sw; aR = sw; aLz = -.25; aRz = .25; lean = p > .62 ? .30 * smooth(.62, .72, p) : .04 - .10 * smooth(.2, .6, p); lL = .26; lR = -.30; kL = .20; kR = p > .62 ? .38 : .16; fL = -.30; fR = -.05; by = p > .62 ? -.045 : -.012; hx = p > .62 ? .10 : -.10; spreiz = .10; tool = 'axe'; break; }
      case 'saw': { const s = Math.sin(t * 7.5); aR = -1.15 + s * .4; eR = -.45 - s * .30; aL = -.9; eL = -.5; aLz = -.2; lean = .28 + s * .05; lL = .32; lR = -.34; kL = .18; kR = .42; fL = -.35; by = -.035; hx = .1; spreiz = .06; tool = 'saw'; break; }
      case 'milk': { const s = Math.sin(t * 9); by = -.4; lL = -1.35; lR = -1.35; kL = kR = 1.35; fL = fR = 0; spreiz = .22; aL = -.75 + s * .16; aR = -.75 - s * .16; eL = -.65 + s * .15; eR = -.65 - s * .15; lean = .25; hx = .22; hy = .18; tool = null; break; }
      case 'work': { const s = t * 3.6; aR = -1.25 + Math.sin(s) * .22; aRz = Math.cos(s) * .35; eR = -.52; aL = -.38; eL = -.62; lean = .13 + .03 * Math.sin(s); hx = .24; lL = .10; lR = -.12; kR = .14; pz = .03; bz = Math.cos(s) * .02; tool = 'ladle'; break; }
      case 'gather': { const s = Math.sin(t * 4.5); aL = -2.1 + s * .5; aR = -2.1 - s * .5; eL = -.30 - Math.max(0, -s) * .5; eR = -.30 - Math.max(0, s) * .5; hx = -.30; hy = s * .12; by = Math.max(0, s) * .02; kL = .06; tool = null; break; }
      case 'cheer': { const s = Math.sin(t * 8); aL = -2.8; aR = -2.8; aLz = -.3 + s * .25; aRz = .3 - s * .25; eL = eR = -.30 - .15 * s; by = Math.abs(s) * .07; kL = kR = .10 + .25 * (1 - Math.abs(s)); lL = lR = -.05; hx = -.12; tool = null; break; }
      default: {
        // Stand: Gewicht auf einem Bein, Hüfte und Gegenneigung, das andere Knie locker; wechselt alle paar Sekunden
        S1.sideT -= dt; if (S1.sideT < 0) { S1.sideT = 6 + S1.r() * 9; S1.side *= -1; } S1.stand = lerp(S1.stand, S1.side, 1 - Math.exp(-dt * 1.8)); const w = S1.stand, l = Math.max(0, w), r = Math.max(0, -w);   // w > 0: rechtes Bein trägt
        px = w * .022; pz = -w * .060; bz = w * .012; by = Math.sin(t * 1.4) * .0035 - .004; lL = -.13 * l; kL = .04 + .27 * l; fL = -.13 * l; lR = -.13 * r; kR = .04 + .27 * r; fR = -.13 * r; spreiz = .035; hz = -w * .035;
        aL = Math.sin(t * 1.4) * .03 - .02; aR = -aL - .04; eL = -.24; eR = -.28;
        S1.lookT -= dt; if (S1.lookT < 0) { S1.lookT = 1.5 + S1.r() * 4.5; S1.ly = (S1.r() - .5) * 1.1; S1.lx = (S1.r() - .5) * .22; } hy = S1.ly; hx = S1.lx; py = hy * .06;
        if (tool) { aR = -.45; eR = -.5; }
      }
    }
    if (S1.sitzt && !walking) { kL = kR = 1.32; fL = fR = .05; spreiz = .08; lL = h.legL.rotation.x; lR = h.legR.rotation.x; px = pz = 0; }
    const k = 1 - Math.exp(-dt * (walking ? 24 : 11)), weich = 1 - Math.exp(-dt * 4.5), R = h.root, set = (o, a, v, q = k) => { o.rotation[a] = lerp(o.rotation[a], v, q); };
    set(h.legL, 'x', lL - (walking ? 0 : lean)); set(h.legR, 'x', lR - (walking ? 0 : lean)); set(h.legL, 'z', -spreiz - pz * .9); set(h.legR, 'z', spreiz - pz * .9); set(h.legL, 'y', -.09); set(h.legR, 'y', .09);
    set(h.legL.userData.knee, 'x', kL); set(h.legR.userData.knee, 'x', kR); set(h.legL.userData.foot, 'x', fL); set(h.legR.userData.foot, 'x', fR);
    set(h.pelvis, 'y', py); set(h.pelvis, 'z', pz); h.pelvis.position.x = lerp(h.pelvis.position.x, px, k);
    set(h.armL, 'x', aL); set(h.armR, 'x', aR); set(h.armL, 'z', aLz); set(h.armR, 'z', aRz); set(h.armL, 'y', 0); set(h.armR, 'y', 0);
    h.body.position.y = lerp(h.body.position.y, by, k); set(h.body, 'x', lean); set(h.body, 'z', bz, weich); set(h.body, 'y', byaw);
    set(h.head, 'x', hx - (walking ? lean * .6 : 0), weich * 1.2); set(h.head, 'y', hy, weich); set(h.head, 'z', hz, weich);
    // Hände: Griff um Werkzeug und Last, sonst locker gekrümmt
    for (const [side, e] of [['L', eL], ['R', eR]]) { const H = h['hand' + side], holding = H.children.some(o => o.userData.held && o.visible), grip = holding || anim === 'chop' ? 1.65 : carry ? .75 : anim === 'milk' ? 1.1 + .5 * Math.sin(t * 9) * (side === 'L' ? 1 : -1) : .30; set(h['arm' + side].userData.elbow, 'x', S1.fremd ? -.16 : e); set(H.userData.finger, 'x', -grip); }
    if (anim === 'chop') {
      // Beide Fäuste liegen immer am Stiel: Die Bahn führt den Stiel (Lage der rechten Hand, Winkel th um die Querachse), beide Arme lösen sich
      // streng danach auf – ohne Nachlauf, sonst greift die linke Hand beim schnellen Schlag ins Leere.
      S1.hack = Math.min(1, (S1.hack || 0) + dt * 4); const phase = t * 1.05 % 1, lift = phase < .62 ? smooth(0, .62, phase) : 1 - Math.pow(clamp((phase - .62) / .12, 0, 1), 1.6), q = S1.hack;
      const th = lerp(.20, 2.45, lift), wz = lerp(.255, .17, lift) + .10 * Math.sin(lift * Math.PI), wy = lerp(1.10, 1.60, lift), dy = Math.sin(th), dz = Math.cos(th); qS.setFromAxisAngle(vA.set(1, 0, 0), -th);
      for (const [side, x, a] of [['R', .035, 0], ['L', -.025, .13]]) { solveArm(h, side, vA.set(x, wy + dy * a, wz + dz * a), q); const u = h['arm' + side]; h['hand' + side].quaternion.slerp(qH.copy(u.quaternion).multiply(u.userData.elbow.quaternion).invert().multiply(qS), q); }
    } else if (carry && (walking || anim === 'idle')) {
      if (carry === 'stamm') solveArm(h, 'R', V(.25, 1.39, .30), k); else for (const [side, s] of [['L', -1], ['R', 1]]) solveArm(h, side, V(s * .14, carry === 'milch' ? .99 : 1.08, .32), k);
    } else if (anim === 'idle' && !S1.fremd && !S1.sitzt && !tool) {
      // Haltungen im Stand: Arme hängen, Hand in der Hüfte, Hände am Rücken, Daumen im Hosenträger, bei Frauen Hände vor der Schürze
      S1.gT -= dt; if (S1.gT < 0) { S1.gT = 7 + S1.r() * 12; S1.g = Math.floor(S1.r() * 5); S1.geste = 0; } S1.geste = Math.min(1, S1.geste + dt * .9); const q = S1.geste * (1 - Math.exp(-dt * 7)), Z = ZIEL, frei = s => !h['hand' + s].children.some(o => o.userData.held && o.visible), ziel = (s, p) => { if (frei(s)) solveArm(h, s, vA.set(...p), q); };
      if (S1.g === 1) ziel('R', Z.hueften); else if (S1.g === 2) { ziel('R', N.female ? Z.schuerzeR : Z.rueckenR); ziel('L', N.female ? Z.schuerzeL : Z.rueckenL); } else if (S1.g === 3) { if (N.female) { ziel('R', Z.schuerzeR); ziel('L', Z.schuerzeL); } else ziel('R', Z.traegerR); }
    }
    if (anim !== 'chop' && S1.hack > 0) { S1.hack = Math.max(0, S1.hack - dt * 5); for (const s of ['L', 'R']) h['hand' + s].quaternion.slerp(qS.identity(), 1 - S1.hack); }
    if (P.staff.visible) P.staff.quaternion.copy(h.armR.quaternion).multiply(h.armR.userData.elbow.quaternion).invert();
    S1.set = [h.armL.rotation.x, h.armR.rotation.x, h.armL.rotation.z, h.armR.rotation.z, h.legL.rotation.x];
    for (const n of ['axe', 'saw', 'ladle', 'staff']) P[n].visible = tool === n;
    if (carry !== h.lastCarry) { h.lastCarry = carry; for (const n of ['milch', 'kaese', 'korb', 'stamm']) P[n].visible = carry === n; }
  }
  return { materials, build, animate, hold };
})();
