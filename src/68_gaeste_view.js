// ---------------------------------------------------------------------------
// GÄSTE – DARSTELLUNG: Berggasthaus mit Terrasse, Matratzenlager, Wanderer als Figuren,
// Infofenster (Gäste, Betten, Ruf, Einnahmen, Ausschank-Schalter), „+ Taler“-Einblendung.
// Logik und Zustand: 27_gaeste.js (Sim.gaeste, S.guests, S.inn).
// ---------------------------------------------------------------------------
(() => {
  const TY = BUILDINGS.wirtshaus.terrace;   // Höhe der Terrasse über der Gebäudebasis

  // ------------------------------- Modelle ---------------------------------
  Models.B.wirtshaus = b => {
    // Haus (hinten im Grundriss): gemauertes Erdgeschoss, Holz darüber, Giebel zur Terrasse
    b.at(0, 0, -2.5, 0, () => {
      b.base(10.2, 3.8, 0.4);
      b.box('plaster', 9.8, 2.3, 3.6, 0, 0.4, 0, { c: 0xf2ecdf });
      const r = b.house({ w: 10.0, d: 3.8, h: 1.6, y: 2.7, pitch: 2.1, ov: 1.0, wc: 0x7a5234, rc: 0x5f554b, gc: 0x70492d });
      b.door(0, 0.4, 1.8, 0, { w: 1.2, h: 2.0, c: 0x4f6b4a });
      for (const x of [-3.3, 3.3]) b.window(x, 1.3, 1.8, 0, { w: 1.0, h: 0.9, shutter: 0x2f6b3f, flowers: 0xd12a2a });
      for (const x of [-3.0, 0, 3.0]) b.window(x, 3.15, 1.92, 0, { w: 0.7, h: 0.75, shutter: 0x2f6b3f });
      b.window(0, 4.75, 1.93, 0, { w: 0.6, h: 0.6 });
      b.window(4.92, 1.3, 0, Math.PI / 2, { shutter: 0x2f6b3f }); b.window(-4.92, 1.3, 0, -Math.PI / 2, { shutter: 0x2f6b3f });
      b.window(5.02, 3.15, 0, Math.PI / 2, { w: 0.7, h: 0.75, shutter: 0x2f6b3f }); b.window(-5.02, 3.15, 0, -Math.PI / 2, { w: 0.7, h: 0.75, shutter: 0x2f6b3f });
      b.balcony(8.6, 2.72, 1.9, { flowers: 0xd12a2a });
      b.chimney(3.0, r.roofAt(3.0) - 0.5, -0.5, 1.7, { rate: 1.3 });
      b.stones(8, 9.5, 3.6, r.roofAt, 17);
      // Wirtshausschild am schmiedeeisernen Ausleger
      b.beam('metal', [-1.55, 2.5, 1.85], [-1.55, 2.5, 3.35], 0.07, { c: 0x26262a }); b.beam('metal', [-1.55, 2.05, 1.85], [-1.55, 2.5, 2.7], 0.05, { c: 0x26262a });
      for (const z of [2.85, 3.25]) b.box('metal', 0.03, 0.22, 0.03, -1.55, 2.26, z, { c: 0x26262a });
      b.box('plain', 0.08, 0.62, 0.74, -1.55, 1.64, 3.05, { c: 0x3b2a1c }); b.box('plain', 0.1, 0.5, 0.62, -1.55, 1.7, 3.05, { c: 0xdcb44c });
      b.cyl('plain', 0.17, 0.17, 0.12, 0, 0, 0, { rz: Math.PI / 2, x: -1.55, y: 1.95, z: 3.05, c: 0x2f6b3f, seg: 10 }); b.cyl('plain', 0.09, 0.09, 0.13, 0, 0, 0, { rz: Math.PI / 2, x: -1.55, y: 1.95, z: 3.05, c: 0xf1e7cf, seg: 8 });
      b.woodpile(-5.15, 0.4, -0.4, Math.PI / 2, 7, 0.5);
    });
    // Terrasse: Steinsockel, Dielen, Geländer mit Blumenkästen, Stufen
    b.box('stone', 11, 2.55 + TY, 5.2, 0, -2.6, 1.9, { c: 0x9c978d });
    b.box('wood', 10.8, 0.06, 5.0, 0, TY - 0.06, 1.9, { c: 0x9a7650 });
    b.box('stone', 2.6, 2.6 + TY * 0.5, 0.8, 0, -2.6, 4.85, { c: 0x8f8a80 });
    const post = (x, z) => b.box('wood', 0.12, 0.95, 0.12, x, TY, z, { c: 0x5a3e28 });
    for (const s of [-1, 1]) {
      for (const x of [1.4, 3.35, 5.3]) post(s * x, 4.35);
      for (const z of [-0.5, 1.9]) post(s * 5.3, z);
      for (const y of [0.45, 0.9]) { b.box('wood', 3.9, 0.08, 0.07, s * 3.35, TY + y, 4.35, { c: 0x6b4a2f }); b.box('wood', 0.07, 0.08, 4.85, s * 5.3, TY + y, 1.92, { c: 0x6b4a2f }); }
      b.box('wood', 3.4, 0.2, 0.26, s * 3.35, TY + 0.98, 4.35, { c: 0x4d3623 });
      if (b.det) b.blossoms(s * 3.35, TY + 1.17, 4.35, 3.3, s > 0 ? 0xd12a2a : 0xe0566a, s > 0 ? 5 : 9); else { const r = mulberry32(s > 0 ? 5 : 9);
      for (let i = 0; i < 12; i++) b.ball('plain', 0.12 + r() * 0.05, s * (1.8 + i * 0.28), TY + 1.22 + r() * 0.08, 4.33 + (r() - 0.5) * 0.12, { c: r() < 0.7 ? 0xd12a2a : r() < 0.5 ? 0x3d7a2c : 0xf2c230, detail: 0 }); }
    }
    // zwei Tische mit Bänken, gedeckt mit Krügen, Käsebrett und Sirupflasche
    for (const tx of [-3.1, 3.1]) b.at(tx, TY, 2.1, 0, () => {
      b.box('wood', 2.3, 0.07, 0.76, 0, 0.72, 0, { c: 0x8a6a45 });
      for (const x of [-0.9, 0.9]) b.box('wood', 0.1, 0.72, 0.6, x, 0, 0, { c: 0x5a4330 });
      for (const z of [-0.8, 0.8]) { b.box('wood', 2.3, 0.06, 0.3, 0, 0.42, z, { c: 0x7d6044 }); for (const x of [-0.95, 0.95]) b.box('wood', 0.08, 0.42, 0.26, x, 0, z, { c: 0x5a4330 }); }
      for (const [x, z] of [[-0.7, -0.2], [0.55, 0.22], [0.1, -0.25]]) { b.cyl('plain', 0.06, 0.065, 0.15, x, 0.79, z, { c: 0xb9b4a8, seg: 8 }); b.box('plain', 0.03, 0.08, 0.02, x + 0.08, 0.82, z, { c: 0xb9b4a8 }); }
      b.cyl('wood', 0.2, 0.2, 0.03, -0.15, 0.79, 0.14, { c: 0x6b4c30, seg: 10 }); b.cyl('plain', 0.13, 0.13, 0.08, -0.15, 0.82, 0.14, { c: 0xf0c95a, seg: 10 });
      b.cyl('plain', 0.045, 0.05, 0.2, 0.8, 0.79, -0.15, { c: 0x5b1f55, seg: 7 }); b.cyl('plain', 0.02, 0.03, 0.09, 0.8, 0.99, -0.15, { c: 0x5b1f55, seg: 6 });
    });
    // Speisetafel, Fass, Laterne
    b.at(1.75, TY, 3.75, -0.5, () => { b.beam('wood', [-0.3, 0, 0.25], [-0.3, 1.05, 0], 0.06, { c: 0x4a3323 }); b.beam('wood', [0.3, 0, 0.25], [0.3, 1.05, 0], 0.06, { c: 0x4a3323 });
      b.add('plain', new THREE.BoxGeometry(0.7, 0.8, 0.04), { y: 0.62, z: 0.12, rx: -0.23, c: 0x1f2a22 });
      for (let i = 0; i < 4; i++) b.add('plain', new THREE.BoxGeometry(0.42 - (i % 2) * 0.1, 0.03, 0.01), { y: 0.86 - i * 0.14, z: 0.09 + i * 0.033, rx: -0.23, c: 0xeee8d6 }); });
    b.barrel(4.6, TY, 0.1); b.barrel(4.0, TY, -0.2, 0.8);
    b.box('wood', 0.12, 2.3, 0.12, -5.3, TY, 4.35, { c: 0x4a3323 }); b.box('metal', 0.26, 0.34, 0.26, -5.3, TY + 2.3, 4.35, { c: 0x2a2a2c }); b.box('window', 0.2, 0.24, 0.2, -5.3, TY + 2.35, 4.35);
  };
  Models.B.lager_gaeste = b => {
    b.base(5.6, 4.4, 0.4);
    const r = b.house({ w: 5.2, d: 4.0, h: 1.9, y: 0.4, pitch: 1.3, ov: 0.7, wc: 0x86623f, rc: 0x62574d, gc: 0x7a5836 });
    b.door(-1.2, 0.4, 2.0, 0, { h: 1.75, w: 0.9, c: 0x4f6b4a }); b.window(1.2, 1.35, 2.0, 0, { w: 0.8, h: 0.65, shutter: 0x2f6b3f });
    b.window(2.6, 1.35, -0.2, Math.PI / 2, { w: 0.7, h: 0.6, shutter: 0x2f6b3f }); b.window(-2.6, 1.35, -0.2, -Math.PI / 2, { w: 0.7, h: 0.6, shutter: 0x2f6b3f });
    b.stones(4, 5, 3.8, r.roofAt, 21);
    // Luke im Giebel: Strohsäcke und Decken
    b.box('wood', 1.3, 0.75, 0.08, 0, 2.4, 2.0, { c: 0x2c2018 }); b.box('plain', 1.1, 0.3, 0.2, 0, 2.42, 2.0, { c: 0xd9c79a }); b.box('plain', 0.5, 0.2, 0.22, -0.25, 2.72, 2.0, { c: 0xb8322a }); b.box('plain', 0.45, 0.18, 0.22, 0.3, 2.72, 2.0, { c: 0x3f6a9a });
    // Schild mit Bett über der Tür
    b.box('plain', 0.8, 0.42, 0.05, -1.2, 2.3, 2.04, { c: 0xeee6cf }); b.box('plain', 0.5, 0.07, 0.06, -1.2, 2.42, 2.05, { c: 0x5a3e28 }); b.box('plain', 0.07, 0.2, 0.06, -1.43, 2.42, 2.05, { c: 0x5a3e28 }); b.box('plain', 0.3, 0.07, 0.06, -1.1, 2.49, 2.05, { c: 0xb8322a });
    // Wäscheleine mit gelüfteten Decken, Bank mit Rucksack
    for (const z of [-1.7, 1.9]) b.box('wood', 0.1, 2.0, 0.1, 2.85, -0.3, z, { c: 0x5a4330 });
    b.box('plain', 0.02, 0.02, 3.6, 2.85, 1.62, 0.1, { c: 0x2a2a2c });
    [[0xb8322a, -1.1], [0xe9e4d8, -0.3], [0x3f6a9a, 0.5], [0xd9a441, 1.3]].forEach(([c, z], i) => b.det ? b.pair(() => b.box('plain', 0.05, 0.75 - (i % 2) * 0.15, 0.62, 2.85, 0.88 + (i % 2) * 0.15, z, { c }), () => b.at(2.85, 1.64, z, Math.PI / 2, () => b.tuch(0.68, 0.76 - (i % 2) * 0.15, c))) : b.box('plain', 0.05, 0.75 - (i % 2) * 0.15, 0.62, 2.85, 0.88 + (i % 2) * 0.15, z, { c }));
    b.box('wood', 1.4, 0.07, 0.36, 1.2, 0.85, 2.32, { c: 0x6b4c30 }); for (const x of [0.6, 1.8]) b.box('wood', 0.08, 0.45, 0.32, x, 0.4, 2.32, { c: 0x5a4330 });
    b.box('plain', 0.34, 0.42, 0.24, 1.55, 0.92, 2.32, { c: 0x2f6b4a, ry: 0.2 }); b.cyl('plain', 0.09, 0.09, 0.4, 0, 0, 0, { rz: Math.PI / 2, x: 1.55, y: 1.42, z: 2.32, c: 0x8a7a5a, seg: 8 });
    b.woodpile(-2.85, 0.4, -0.3, Math.PI / 2, 5, 0.5);
  };

  // ------------------------------- Wanderer --------------------------------
  const JACKETS = [0xd23b2e, 0x2e7fd2, 0xe8a21c, 0x2fa36b, 0x8a4fc7, 0xe86a9a, 0x1fa3a8, 0xf06a2a];
  const PACKS = [0x2f6b4a, 0x8a2f25, 0x3a4a6a, 0x7a5a2a, 0x4a4a4a];
  Models.LOOKS.wanderer = r => ({
    shirt: JACKETS[Math.floor(r() * JACKETS.length)], vest: 0, pants: [0x3a3f4a, 0x5a4a3a, 0x70644a, 0x2f3a2f][Math.floor(r() * 4)],
    hair: [0x4a3222, 0x2b2019, 0x8a5a2e, 0xc9a23a, 0x9a9a94][Math.floor(r() * 5)], sock: r() < 0.6 ? 0xb8322a : 0xe6dfcf,
    hat: r() < 0.65 ? [0x6b6f52, 0x8a7a5a, 0x3f4a3a, 0xe9e2cf][Math.floor(r() * 4)] : 0, beard: r() < 0.2 ? 0x4a3222 : 0,
  });
  const objs = new Map();   // Gast-ID → { h, y, stick }
  function add(g) {
    const h = Models.human('wanderer', g.v % 9973, undefined, g), c = PACKS[g.v % PACKS.length];
    // Rucksack mit Deckenrolle
    h.body.add(Models.partMesh(b => {
      b.box('plain', 0.34, 0.44, 0.2, 0, 0.86, -0.23, { c }); b.box('plain', 0.24, 0.2, 0.07, 0, 0.9, -0.36, { c: 0x2a2a2c });
      b.cyl('plain', 0.08, 0.08, 0.42, 0, 0, 0, { rz: Math.PI / 2, y: 1.37, z: -0.22, c: 0x9a8a62, seg: 8 });
    }));
    let stick = null;
    if (g.v % 3 !== 1) { stick = Models.partMesh(b => b.cyl('wood', 0.02, 0.026, 1.35, 0, -0.95, 0.07, { c: 0x6b4c30, seg: 6 })); stick.position.set(0, -0.56, 0); Models.hold(h,'R',stick); }
    const o = { h, y: null, stick };
    Gfx.scene.add(h.root); objs.set(g.id, o);
    return o;
  }
  // Lage im Grundriss eines Gasthauses: liefert die Terrassenhöhe, wenn (x, z) auf Terrasse oder Stufen liegt
  function terraceY(b, x, z) {
    const o = Gfx.buildingObj(b.id); if (!o || b.prog < 1) return -1e9;
    const a = b.rot * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), dx = x - b.x, dz = z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
    return Math.abs(lx) < 5.5 && lz > -0.8 && lz < 4.6 ? o.y0 + TY : Math.abs(lx) < 1.4 && lz >= 4.6 && lz < 5.3 ? o.y0 + TY * 0.5 : -1e9;
  }
  Gfx.hooks.reset.push(() => { for (const o of objs.values()) Gfx.drop(o.h.root); objs.clear(); });
  Gfx.hooks.update.push((S, dt) => {
    const list = S.guests || [];
    for (const g of list) {
      const o = objs.get(g.id) || add(g), h = o.h;
      h.root.visible = !(g.asleep || g.inside || (g.state === 'away' && !g.kl));   // am Gipfelanstieg (g.kl) sieht man sie – auch jenseits der Spielfläche
      if (!h.root.visible) { o.y = null; continue; }
      const inn = g.inn && Sim.getB(g.inn), sit = g.sit && g.state !== 'walk';
      const y = Math.max(Gfx.boden(g.x, g.z), inn ? terraceY(inn, g.x, g.z) : -1e9) - (sit ? 0.47 : 0);
      o.y = o.y === null || g.kl ? y : lerp(o.y, y, Math.min(1, dt * 9));   // am steilen Gipfelanstieg ohne Nachziehen: sonst sänken sie bergauf in den Fels
      h.root.position.set(g.x, o.y, g.z);
      h.root.rotation.y = angLerp(h.root.rotation.y, g.hd, Math.min(1, dt * 9));
      const walking = g.state === 'walk' || (!!g.kl && g.anim === 'walk');
      Models.animateHuman(h, walking ? 'walk' : 'idle', dt, null, g.run ? 1.5 : 0.85);
      if (o.stick) o.stick.visible = walking;
      if (walking && o.stick) h.armR.rotation.x = -0.45 + Math.sin(h.t * 9.5) * 0.25;
      if (sit) { h.legL.rotation.x = h.legR.rotation.x = -1.5; h.body.rotation.x = 0.04; }
      if (g.anim === 'eat' && !walking) { const s = Math.sin(h.t * 2.4 + g.id); h.armR.rotation.x = s > 0.2 ? -1.9 : -0.9; h.armL.rotation.x = -0.7; h.head.rotation.y = 0; h.head.rotation.x = s > 0.2 ? -0.1 : 0.2; }
    }
    if (objs.size > list.length) for (const [id, o] of objs) if (!list.some(g => g.id === id)) { Gfx.drop(o.h.root); objs.delete(id); }
    // der Wirt steht auf der Terrasse, nicht im Sockel
    for (const b of S.buildings) {
      if (b.type !== 'wirtshaus' || !b.worker) continue;
      const a = Sim.getA(b.worker), h = a && Gfx.agentObj(a.id); if (!h || !h.root.visible) continue;
      const y = terraceY(b, a.x, a.z); if (y > h.root.position.y) h.root.position.y = y;
    }
  });
  Gfx.hooks.pick.push((ray, test, sphereT, big) => {
    const S = Sim.S; if (!S.guests) return;
    for (const g of S.guests) { const o = objs.get(g.id); if (o && o.h.root.visible) test(sphereT(ray, g.x, o.h.root.position.y + 1.1, g.z, 1.0 * big) - 3, 'guest', g); }
  });

  // ------------------------------ Oberfläche -------------------------------
  const short = k => RES[k].name.replace(/ \(.*/, '');
  function inflowText(S) {
    const G = Sim.gaeste, r = G.rate();
    if (!G.enabled()) return 'noch ist die Alm im Tal unbekannt';
    if (SEASONS[S.season].trader === false) return 'Winter – der Saumpfad ist verschneit';
    if (S.weather.type === 'storm') return 'Gewitter – niemand steigt auf';
    if (r <= 0) return Sim.isNight() || S.clock >= BALANCE.gaeste.to ? 'heute bricht niemand mehr auf' : 'am Vormittag kommen die ersten';
    return (r < 2 ? 'spärlich' : r < 4.5 ? 'mäßig' : r < 6.5 ? /*t*/'rege' : 'in Scharen') + ` (etwa ${Math.max(1, Math.round(r))} ${Math.round(r) > 1 ? 'Gruppen' : 'Gruppe'} am Tag)`;
  }
  const repText = v => v < 15 ? /*t*/'verrufen' : v < 35 ? 'kaum bekannt' : v < 55 ? 'man kennt sie' : v < 75 ? /*t*/'beliebt' : v < 92 ? 'weitum gerühmt' : 'berühmt';
  UI.ext.info.wirtshaus = (b, S) => {
    if (!S.inn) return '';
    // Gäste, Betten und Einnahmen dieses einen Hauses; die Summe der Alm steht klein darunter, sobald sie davon abweicht
    // (ein Haus ohne Wirt zählt hier wie dort mit 0 Betten und sagt statt einer Zahl, dass es geschlossen ist – auch die Alm, wenn kein
    // Haus mehr offen ist: nie „3 / 0“). Betten, die in geschlossenen Häusern noch belegt sind (all.rest), zählen nicht gegen die der
    // offenen (nie „8 / 4“): Sie stehen in einer eigenen Zeile, soweit sie nicht schon die Zeile dieses Hauses nennt.
    // Ein Matratzenlager unterm Dach dieses Hauses hat seine eigene Zeile: Sein Bettgeld geht in die Kasse des Hauses, seine Belegung gehört dazu.
    // Was die Alm mehr einnimmt als ihre Häuser (Feste), weist die Zeile darunter aus.
    const G = Sim.gaeste, bd = G.beds(b), all = G.beds(), da = all.used - all.rest, lager = Sim.annexesOf(b).filter(q => q.type === 'lager_gaeste').map(q => G.beds(q)), lCap = lager.reduce((n, l) => n + l.cap, 0), lUsed = lager.reduce((n, l) => n + l.used, 0), zuHier = [bd, ...lager].reduce((n, l) => n + (l.zu ? l.used : 0), 0), inc = G.income(b), sum = G.income(), so = G.sonstiges(), here = G.guestsAt(b.id).length, coming = S.guests.filter(g => g.inn === b.id && g.state === 'walk').length, away = S.guests.filter(g => g.inn === b.id && g.state === 'away').length;
    return `<div class="row"><span>Gäste am Haus</span><b>${here}${coming ? ` <small>+ ${coming} unterwegs</small>` : ''}${away ? ` <small>· ${away} am Berg</small>` : ''}</b></div>
      ${bd.zu ? `<div class="row"><span>Betten</span><b>${bd.used ? `noch ${bd.used} belegt · ` : ''}geschlossen</b></div><div class="row sm"><span>${Sim.usable(b) ? 'Kein Wirt im Haus – ohne ihn werden keine Betten vergeben' : 'Das Haus ist nicht nutzbar'}</span></div>` : `<div class="row"><span>Betten belegt</span><b>${bd.used} / ${bd.cap}</b></div>`}${lCap || lUsed ? `<div class="row sm"><span>dazu im eingebauten Matratzenlager</span><b>${lCap ? `${lUsed} / ${lCap}` : `noch ${lUsed} belegt`}</b></div>` : ''}${all.cap ? `${all.cap !== bd.cap || da !== bd.used ? `<div class="row sm"><span>auf der ganzen Alm</span><b>${da} / ${all.cap}</b></div>` : ''}${all.rest > zuHier ? `<div class="row sm"><span>in geschlossenen Häusern</span><b>noch ${all.rest} belegt</b></div>` : ''}` : all.used !== bd.used + lUsed ? `<div class="row sm"><span>Alm: kein Haus offen</span><b>noch ${all.used} belegt</b></div>` : ''}
      <div class="row"><span>Ruf der Alm</span>${UI.bar(S.inn.rep, S.inn.rep < 25 ? 'low' : '')}</div><div class="row sm"><span>${repText(S.inn.rep)}</span><b>${S.inn.rep.toFixed(0)} / 100</b></div>
      <div class="row"><span>${UI.ic('taler')} Heute eingenommen</span><b>${inc.today}</b></div><div class="row sm"><span>gestern</span><b>${inc.yesterday}</b></div>${sum.today !== inc.today || sum.yesterday !== inc.yesterday ? `<div class="row sm" title="Alle Gasthäuser zusammen, dazu Feste und Sonstiges"><span>auf der ganzen Alm</span><b>${sum.today} · gestern ${sum.yesterday}</b></div>${so.today || so.yesterday ? `<div class="row sm" title="Eintritt und Zeche bei Festen und was sonst an keinem Gasthaus hängt (etwa die Kasse eines abgerissenen Hauses)"><span>davon Feste u. a.</span><b>${so.today} · gestern ${so.yesterday}</b></div>` : ''}` : ''}
      <div class="row"><span>Zustrom</span></div><div class="status">${inflowText(S)}</div>
      ${UI.seite('karte', `<div class="row big"><span>Ausschank</span><small>Vorrat · Preis</small></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px">${G.menu().map(m => `<div class="seg"><button style="flex:1;padding:5px 6px;white-space:nowrap${m.on ? '' : ';opacity:.6'}" class="${m.on ? 'on' : ''}" data-act="ausschank_${m.res}" title="${short(m.res)}: ${m.on ? 'wird ausgeschenkt – zum Sperren klicken' : 'gesperrt – zum Freigeben klicken'}">${m.on ? '✔' : '✕'} ${UI.ic(m.res)} ${m.stock} · ${m.price} T</button></div>`).join('')}</div>
      <div class="row sm"><span>${G.menu().filter(m => !m.on).map(m => short(m.res)).join(', ') || 'Alles'} ${G.menu().some(m => !m.on) ? 'gesperrt' : 'freigegeben'}</span></div>
      <div class="hint">Jeder Gast bestellt eine Speise und ein Getränk aus dem Vorrat der Alm – zu besseren Preisen als beim Händler (Bergkäse ${G.price('bergkaese')} statt ${BALANCE.prices.bergkaese}). Ein Bett kostet ${BALANCE.gaeste.bedPrice} Taler. Am liebsten ist ihnen frisch Gekochtes aus der Almküche – es bringt am meisten ein, und die Köchin kocht vor, wonach gefragt wird. Zufriedene Gäste mehren den Ruf, und der lockt mehr Wanderer herauf.</div>`)}`;
  };
  UI.ext.info.lager_gaeste = (b, S) => {
    if (!S.inn) return '';
    const n = S.guests.filter(g => g.bed === b.id).length, ok = S.buildings.some(q => Sim.gaeste.open(q));
    return `<div class="row"><span>Schlafplätze belegt</span><b>${n} / ${Sim.prop(b, 'beds')}</b></div>${ok ? '' : `<div class="status bad">${n ? `Kein Berggasthaus mit Wirt – es kommen keine neuen Gäste, noch ${n} belegt.` : 'Ohne Berggasthaus mit Wirt bleibt das Lager leer.'}</div>`}<div class="hint">Bergsteiger und späte Gäste zahlen ${BALANCE.gaeste.bedPrice} Taler für die Nacht.</div>`;
  };
  for (const k of Sim.gaeste.MENU) UI.ext.act['ausschank_' + k] = () => Sim.gaeste.setServe(k, !Sim.gaeste.serves(k));
  UI.ext.sel.guest = (sel, S) => {
    const g = sel.ref; if (!S.guests || !S.guests.includes(g) || (g.state === 'away' && !g.kl)) return null;
    const plain = g.cos || g.goal === 'durch';
    return `<h3>${esc(g.name)}</h3><div class="sub">${plain ? 'Wanderer' : 'Gast'} aus ${g.from}</div><div class="status">${g.status || 'Ist unterwegs'}</div>
      <div class="row"><span>Vorhaben</span><b style="text-align:right">${Sim.gaeste.goalText(g)}</b></div>
      ${plain ? '' : `<div class="row"><span>Stimmung</span>${UI.bar(g.mood, g.mood < 40 ? 'low' : '')}</div><div class="row"><span>${UI.ic('taler')} Dagelassen</span><b>${g.paid}</b></div>`}
      <div class="hint">${plain ? 'Durchwanderer bringen nichts ein. Ein Berggasthaus lädt sie zur Einkehr.' : 'Gut bewirtete Gäste erzählen im Tal von der Alm – enttäuschte auch.'}</div>`;
  };
  Bus.on('guest:paid', (g, n) => { if (Sim.S.mode === 'menu') return; UI.floater(`+${n} ${UI.ic('taler')}`, g.x, g.z); Sound.playAt('coin', g.x, g.z, 120); });
})();
