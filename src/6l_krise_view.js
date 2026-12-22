// ---------------------------------------------------------------------------
// KRISE (Darstellung und Bedienung): Vorratsspeicher, Figuren der Züge (Soldaten mit Trommler und Offizier, Bettler, Flüchtlinge
// mit Bündeln), Aussehen von Marodeuren und Nachbarn, Symbole, Trommel, die angedockte Leiste „Lage“, das Fenster „Lage“
// (Jahrgang und Vorzeichen, Winterbericht, Schnee, Obrigkeit, Nachbarn, offene Entscheidungen), das wiederverwendbare
// Entscheidungsfenster UI.entscheid, Zusätze in den Infofenstern (Almhaus, Speicher, Schneelast) und die Almanach-Seite „Notzeiten“.
// Logik und öffentliche API: 2j_krise.js (Sim.krise). Ohne eingeschaltete Krise bleibt die Oberfläche, wie sie war.
//
//   UI.entscheid({ titel, text, wer, antworten: [{ label, hint, gold, aus, tun: () => ergebnis }], schliessen })   Entscheidung mit zwei bis vier
//       Antworten; „tun“ darf { ok, text } liefern (bei ok === false erscheint der Text als Meldung). KriseView.lage() öffnet das Fenster „Lage“.
// ---------------------------------------------------------------------------
const KriseView = (() => {
  const K = Sim.krise, B = BALANCE.krise, ic = UI.ic;
  if (!K) return {};
  const part = fn => Models.partMesh(fn);

  // --------------------------------- Modelle ---------------------------------
  // Speicher auf Steinpfeilern (Mäuseplatten!), ringsum ein Umgang, darunter Fässer
  const speicher = big => b => {
    const w = big ? 5.0 : 4.4, d = big ? 4.6 : 4.0, y = 1.25;
    b.box('stone', w + 0.6, 0.25, d + 0.6, 0, -0.1, 0, { c: 0x8f8a80 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.box('stone', 0.55, y - 0.15, 0.55, sx * (w / 2 - 0.3), 0, sz * (d / 2 - 0.3), { c: 0xa29d93 }); b.box('stone', 0.95, 0.12, 0.95, sx * (w / 2 - 0.3), y - 0.15, sz * (d / 2 - 0.3), { c: 0x7d786f }); }
    b.box('wood', w + 0.9, 0.16, d + 0.9, 0, y, 0, { c: 0x5a4330 });
    const r = b.house({ w, d, h: big ? 2.5 : 2.1, y: y + 0.16, pitch: 1.5, ov: 0.9, wc: 0x6e4f33, rc: 0x554c44, gc: 0x62452c });
    for (let i = 0; i < 4; i++) b.box('plain', w + 0.04, 0.05, d + 0.04, 0, y + 0.55 + i * 0.45, 0, { c: 0x241a12 });
    b.door(0, y + 0.16, d / 2, 0, { w: 1.0, h: 1.6, cross: true, c: 0x3d2b1c });
    for (const yy of [y + 0.6, y + 1.3]) b.box('metal', 1.06, 0.07, 0.04, 0, yy, d / 2 + 0.14, { c: 0x2a2a2c });
    b.box('metal', 0.16, 0.2, 0.08, 0.38, y + 0.95, d / 2 + 0.16, { c: 0x8a6a2a });   // Vorhängeschloss
    for (const sx of [-1, 1]) for (const x of [-w / 2 - 0.35, w / 2 + 0.35]) b.box('wood', 0.09, 0.8, 0.09, x, y + 0.16, sx * (d / 2 + 0.35), { c: 0x4a3524 });
    b.box('wood', w + 0.8, 0.07, 0.07, 0, y + 0.95, d / 2 + 0.38, { c: 0x4a3524 }); b.box('wood', w + 0.8, 0.07, 0.07, 0, y + 0.95, -d / 2 - 0.38, { c: 0x4a3524 });
    for (let i = 0; i < 5; i++) b.box('wood', 0.9, 0.07, 0.3, 0, i * 0.25, d / 2 + 1.55 - i * 0.24, { c: 0x6b4c30 });   // Stiege
    for (const sx of [-0.42, 0.42]) b.beam('wood', [sx, -0.15, d / 2 + 1.72], [sx, 1.24, d / 2 + 0.42], 0.08, { c: 0x5a4330, t2: 0.2 });   // Treppenwangen
    b.window(0, y + (big ? 3.1 : 2.75), d / 2 + 0.02, 0, { w: 0.5, h: 0.45 });
    b.barrel(-1.2, 0, 0.3, 0.85); b.barrel(-0.5, 0, -0.6, 0.8); b.box('wood', 0.8, 0.5, 0.7, 0.9, 0, 0, { c: 0x77583a, ry: 0.3 });
    // Dörrgestell mit aufgefädelten Früchten an der Seite
    b.at(w / 2 + 1.0, 0, -0.4, 0, () => {
      for (const z of [-0.9, 0.9]) b.box('wood', 0.08, 1.7, 0.08, 0, 0, z, { c: 0x5a4330 });
      for (const yy of [0.7, 1.15, 1.6]) { b.box('wood', 0.05, 0.05, 1.9, 0, yy, 0, { c: 0x6b4c30 }); for (let i = 0; i < 6; i++) b.ball('plain', 0.07, 0, yy - 0.12, -0.7 + i * 0.28, { c: i % 2 ? 0x5b1f55 : 0x8a3a22, detail: 0 }); }
    });
    b.stones(4, w, d, r.roofAt, 31);
  };
  Models.B.speicher = speicher(false);
  Models.LV.speicher = [speicher(true)];

  const U = 0x2f4a7a, U2 = 0x24365a;
  if (!Models.LOOKS.soldat) Models.LOOKS.soldat = r => ({ shirt: U, vest: U2, pants: 0xd9d4c4, hair: 0x2b2019, sock: 0x1d1d22, hat: 0x1d1d22, beard: r() < 0.4 ? 0x3a2a1f : 0 });
  Models.LOOKS.offizier = () => ({ shirt: U, vest: 0x8c2f25, pants: 0xe6e0d0, hair: 0x6a6a66, sock: 0x1d1d22, hat: 0x1d1d22, beard: 0x8a8a84, cape: U2 });
  Models.LOOKS.marodeur = r => ({ shirt: [0x6a6052, 0x5a5348, 0x73654e][Math.floor(r() * 3)], vest: 0, pants: 0x3f382e, hair: 0x2b2019, sock: 0x5a5348, hat: r() < 0.5 ? 0x33302a : 0, beard: r() < 0.7 ? 0x3a2a1f : 0, cape: r() < 0.4 ? 0x4a453b : 0 });
  Models.LOOKS.bettler = r => ({ shirt: [0x7d7260, 0x6b6456, 0x857a66][Math.floor(r() * 3)], vest: 0, pants: 0x4a4236, hair: [0x8a8a84, 0x4a3222][Math.floor(r() * 2)], sock: 0x6b6456, hat: r() < 0.4 ? 0x4a453b : 0, beard: r() < 0.5 ? 0x8a8a84 : 0, cape: r() < 0.5 ? 0x5a5348 : 0 });
  Models.LOOKS.fluechtling = r => ({ shirt: [0xb9ad92, 0x8a9aa8, 0xa3856a][Math.floor(r() * 3)], vest: r() < 0.5 ? 0x5a4a3a : 0, pants: 0x4a3f33, hair: [0x4a3222, 0x2b2019, 0xb08a4a][Math.floor(r() * 3)], sock: 0xd9d2c0, hat: r() < 0.5 ? 0x3d3027 : 0, cape: r() < 0.3 ? 0x6a5a48 : 0 });
  Models.LOOKS.nachbar = r => ({ shirt: 0xe6dfcf, vest: [0x3f5a3a, 0x6a3a2a, 0x3a4a5a][Math.floor(r() * 3)], pants: 0x3a2f24, hair: 0x4a3222, sock: 0xe6dfcf, hat: 0x2f3a2a, beard: r() < 0.5 ? 0x4a3222 : 0 });
  const LOOK = { soldat: 'soldat', trommler: 'soldat', offizier: 'offizier', bettler: 'bettler', fluechtling: 'fluechtling', kind: 'fluechtling' };

  // Figuren der Züge: je Figur ein Menschenmodell mit Requisit (Trommel, Karabiner, Bündel)
  const figs = new Map(); let frame = 0, drumT = 0;
  function addFig(f) {
    const o = Models.human(LOOK[f.art] || 'bettler', f.id * 7 + 3);
    if (f.art === 'trommler') {
      o.body.add(part(b => { b.cyl('plain', 0.24, 0.24, 0.3, 0, 0, 0, { rx: Math.PI / 2 - 0.35, y: 0.78, z: 0.34, c: 0xb8862e, seg: 12 }); b.cyl('plain', 0.245, 0.245, 0.04, 0, 0, 0, { rx: Math.PI / 2 - 0.35, y: 0.83, z: 0.48, c: 0xf1ece0, seg: 12 }); b.box('plain', 0.05, 0.5, 0.02, -0.12, 0.9, 0.14, { c: 0xf1ece0, rz: 0.5 }); }));
    } else if (f.art === 'soldat') {
      const g = part(b => { b.box('wood', 0.05, 0.09, 0.6, 0, -0.06, 0.12, { c: 0x4a2f1c }); b.cyl('metal', 0.018, 0.018, 0.85, 0, 0, 0, { rx: Math.PI / 2, y: 0.01, z: 0.66, c: 0x2a2c30, seg: 6 }); b.box('metal', 0.015, 0.03, 0.3, 0, 0.02, 1.2, { c: 0xc9ccd0 }); });
      g.position.set(0, -0.56, 0); g.rotation.x = -1.35; Models.hold(o,'R',g);
    } else if (f.art === 'offizier') {
      const g = part(b => { b.box('metal', 0.02, 0.05, 0.7, 0, 0, -0.3, { c: 0xb9bcc0 }); b.box('metal', 0.14, 0.04, 0.03, 0, 0, 0.05, { c: 0xd8b24a }); }); g.position.set(-0.26, 0.72, 0); g.rotation.x = 0.9; o.body.add(g);
      o.head.add(part(b => { b.box('plain', 0.03, 0.22, 0.03, 0.1, 0.48, 0, { c: 0xf1ece0, rz: -0.2 }); }));
    } else {
      o.body.add(part(b => { b.ball('plain', 0.26, 0, 1.05, -0.3, { c: f.art === 'bettler' ? 0x6b6456 : 0xb8554a, detail: 1, sy: 0.9 }); b.box('plain', 0.05, 0.5, 0.3, 0.12, 0.95, -0.05, { c: 0x4a3524 }); }));
      if (f.art === 'kind') o.root.scale.multiplyScalar(0.72);
    }
    o.root.position.set(f.x, Terrain.h(f.x, f.z), f.z); o.root.rotation.y = f.hd; o.seen = frame;
    Gfx.scene.add(o.root); figs.set(f.id, o); return o;
  }
  Gfx.hooks.reset.push(() => { for (const o of figs.values()) Gfx.drop(o.root); figs.clear(); initDom(); lazy(); hudHTML = ''; });
  Gfx.hooks.update.push((S, dt) => {
    const Y = S.krise; if (!Y) return;
    frame++;
    let march = null;
    for (const f of Y.zug) {
      const o = figs.get(f.id) || addFig(f); o.seen = frame;
      Gfx.place(o.root, f.x, f.z, f.hd, dt);
      Models.animateHuman(o, f.anim === 'gather' ? 'gather' : f.anim, dt, null, 1);
      if (f.art === 'trommler' && f.path) { march = f; o.armL.rotation.x = -0.9 + Math.sin(o.t * 12) * 0.35; o.armR.rotation.x = -0.9 - Math.sin(o.t * 12) * 0.35; }
    }
    if (figs.size > Y.zug.length) for (const [id, o] of figs) if (o.seen !== frame) { Gfx.drop(o.root); figs.delete(id); }
    if (march) { drumT -= dt; if (drumT <= 0) { drumT = 2.6; Sound.playAt('trommel', march.x, march.z, 190); } }
    updateHud(S, dt);
  });
  Gfx.hooks.pick.push((ray, test, sphereT) => { const S = Sim.S, Y = S && S.krise; if (Y) for (const f of Y.zug) test(sphereT(ray, f.x, Terrain.h(f.x, f.z) + 1.1, f.z, 1.1) - 3, 'krise', f); });
  const GRP = { trupp: 'Trupp der Obrigkeit', bettel: 'Bettler aus dem Tal', flucht: 'Flüchtlinge' }, ART = { soldat: 'Soldat mit Dienstkarabiner', trommler: 'Trommler', offizier: 'Offizier', bettler: 'Bettler', fluechtling: 'Flüchtling', kind: 'Flüchtlingskind' };
  UI.ext.sel.krise = (sel, S) => {
    const f = sel.ref; if (!S.krise || !S.krise.zug.includes(f)) return null;
    const open = pending(S).find(p => p.g === f.g);
    return `<h3>${ART[f.art] || 'Fremder'}</h3><div class="sub">${GRP[f.g] || ''}</div><div class="status">${f.path ? (f.weg ? 'Zieht ab' : 'Kommt auf die Alm zu') : f.anim === 'chop' ? 'Hackt Holz für eine Mahlzeit' : f.anim === 'gather' ? 'Durchsucht die Alm' : 'Wartet vor dem Almhaus'}</div>` +
      (open ? `<button class="btn gold wide" data-act="krFrage_${open.art}">${open.knopf}</button>` : '') + `<button class="btn wide" data-act="krLage">Lage ansehen</button>`;
  };

  // ---------------------------------- Klänge ---------------------------------
  Sound.FX.trommel = (k = 1) => {
    const { tone, noise, now } = Sound.kit, t = now();
    for (const [d, g] of [[0, 1], [0.32, 0.6], [0.48, 0.6], [0.64, 1], [0.96, 0.7], [1.28, 1], [1.44, 0.5], [1.52, 0.5], [1.6, 0.9]]) {
      tone('sine', 165, t + d, 0.002, 0.16, 0.32 * g * k, undefined, { to: 92 });
      noise(t + d, 0.07, 'bandpass', 1900, 1.4, 0.22 * g * k);
    }
  };
  Bus.on('krise:trommel', () => { Sound.play('trommel', 0.9); drumT = 3; });
  Bus.on('krise:schneelast', (b, st) => { if (st === 2) Sound.playAt('hit', b.x, b.z, 160); });

  // --------------------------------- Symbole ---------------------------------
  Icons.D.doerrobst = g => {
    g.strokeStyle = '#6b4a22'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(6, 12); g.quadraticCurveTo(32, 22, 58, 12); g.stroke();
    for (const [x, y, c] of [[14, 24, '#6a2a5a'], [26, 28, '#8a3a22'], [38, 28, '#6a2a5a'], [50, 24, '#8a3a22'], [20, 42, '#8a3a22'], [32, 46, '#6a2a5a'], [44, 42, '#8a3a22']]) {
      const gr = g.createRadialGradient(x - 2, y - 2, 1, x, y, 8); gr.addColorStop(0, c === '#6a2a5a' ? '#a05a90' : '#c9703a'); gr.addColorStop(1, c);
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, 7, 5.5, 0.3, 0, TAU); g.fill(); g.strokeStyle = 'rgba(40,15,20,.7)'; g.lineWidth = 1.2; g.stroke();
      g.beginPath(); g.moveTo(x - 3, y - 1); g.lineTo(x + 3, y + 1); g.stroke();
    }
  };
  Icons.D.doerrfleisch = g => {
    g.strokeStyle = '#6b4a22'; g.lineWidth = 3; g.beginPath(); g.moveTo(6, 10); g.lineTo(58, 10); g.stroke();
    for (const x of [16, 32, 48]) {
      g.strokeStyle = '#3a2a1c'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 18); g.stroke();
      const gr = g.createLinearGradient(x - 7, 0, x + 7, 0); gr.addColorStop(0, '#5a1f18'); gr.addColorStop(0.5, '#9a3a2a'); gr.addColorStop(1, '#4a1812');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - 6, 18); g.quadraticCurveTo(x - 9, 38, x - 4, 56); g.lineTo(x + 5, 54); g.quadraticCurveTo(x + 9, 36, x + 6, 18); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(240,220,200,.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 2, 24); g.quadraticCurveTo(x + 2, 36, x - 1, 50); g.stroke();
    }
  };
  // Lage: Schild mit Sturmglocke
  Icons.D.lage = g => {
    g.fillStyle = '#6a2a22'; g.beginPath(); g.moveTo(10, 8); g.lineTo(54, 8); g.lineTo(54, 34); g.quadraticCurveTo(54, 52, 32, 60); g.quadraticCurveTo(10, 52, 10, 34); g.closePath(); g.fill(); g.strokeStyle = '#2a0e0a'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#e2b54a'; g.beginPath(); g.moveTo(22, 40); g.quadraticCurveTo(22, 20, 32, 18); g.quadraticCurveTo(42, 20, 42, 40); g.lineTo(46, 44); g.lineTo(18, 44); g.closePath(); g.fill(); g.beginPath(); g.arc(32, 48, 3.5, 0, TAU); g.fill();
  };
  Icons.D.speicher = g => {
    g.fillStyle = '#9c978d'; for (const x of [12, 44]) g.fillRect(x, 44, 8, 14);
    g.fillStyle = '#8a5d38'; g.fillRect(8, 26, 48, 20); g.strokeStyle = '#3a2616'; g.lineWidth = 2; g.strokeRect(8, 26, 48, 20);
    g.fillStyle = '#5d544b'; g.beginPath(); g.moveTo(2, 28); g.lineTo(32, 6); g.lineTo(62, 28); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#3d2b1c'; g.fillRect(26, 30, 12, 16);
  };

  // ---------------------------- Entscheidungsfenster ----------------------------
  // Kurzer Dialog mit zwei bis vier Antworten; auch von Missionen nutzbar (UI.entscheid)
  let offen = '';   // Art der Frage, die das offene Entscheidungsfenster stellt (schließt sich, wenn sie sich erledigt hat)
  function entscheid(o) {
    const list = (o.antworten || []).slice(0, 4); offen = o.frage || '';
    UI.openModal('entscheid', `${o.schliessen === false ? '' : '<button class="close" title="Später entscheiden">✕</button>'}<h2>${esc(o.titel)}</h2>${o.wer ? `<div class="kr-wer">${esc(o.wer)}</div>` : ''}<p class="kr-text">${o.html || esc(o.text || '')}</p>` +
      list.map((a, i) => `<button class="btn wide kr-ant ${a.gold ? 'gold' : ''}" data-a="${i}" ${a.aus ? 'disabled' : ''}><b>${esc(a.label)}</b>${a.hint ? `<small>${esc(a.hint)}</small>` : ''}</button>`).join(''));
    Sound.play('open');
    document.getElementById('modal-box').onclick = e => {
      if (e.target.closest('.close')) { Sound.play('click'); UI.closeModal(); if (o.zurueck) o.zurueck(); return; }
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      Sound.play('click'); UI.closeModal();
      const a = list[+b.dataset.a], r = a.tun ? a.tun() : null;
      if (r && r.ok === false && r.text) { UI.toast(r.text, 'warn'); Sound.play('error'); }
      if (o.danach) o.danach(r);
    };
  }
  UI.entscheid = entscheid; UI.lage = () => lage();
  const cnt = (L, S) => Object.keys(L).map(k => `${L[k]} ${k === 'kuh' ? (L[k] === 1 ? 'Kuh' : 'Kühe') : RES[k].name}`).join(', ');
  const mmss = s => { s = Math.max(0, Math.round(s)); const h = s / BALANCE.dayLength * 24; return h >= 1.5 ? `${Math.round(h)} Std.` : `${Math.max(1, Math.round(h * 60))} Min.`; };
  // Die Fragen des Moduls
  const FRAGE = {
    forderung() {
      const f = K.forderung(); if (!f || f.st !== 'da') return false;
      const ob = K.obrigkeit(), verh = f.verh ? 'Der Offizier hört nicht mehr zu.' : `Aufschub und Nachlass – ${ob.rel >= 25 ? 'gute' : ob.rel >= -10 ? 'mäßige' : 'schlechte'} Aussichten.`;
      const hart = { label: 'Sich widersetzen', hint: 'Die Soldaten greifen an – mit Karabinern, die weiter tragen als eure Gewehre. Verstärkung folgt, die Beziehung ist dahin.', tun: () => K.widersetzen() };
      if (f.art === 'quartier') return entscheid({ frage: 'forderung', titel: 'Einquartierung', wer: 'Der Offizier', text: `„Quartier für ${f.n} Mann, ${f.tage} Tage. Betten und Kost stellt die Alm.“ Solange sie da sind, essen sie mit, und niemand zieht zu. Frist: ${mmss(f.frist)}.`,
        antworten: [{ label: 'Quartier geben', hint: `${f.n} Esser mehr für ${f.tage} Tage – dafür bessert sich die Beziehung.`, gold: true, tun: () => K.liefern() }, { label: 'Verhandeln', hint: verh, aus: f.verh, tun: () => K.verhandeln() }, hart] }), true;
      if (f.art === 'aushebung') return entscheid({ frage: 'forderung', titel: 'Aushebung', wer: 'Der Werbeoffizier', text: `„Das Regiment braucht Leute. Einen Knecht – freiwillig oder nicht.“ Vroni und Sepp nehmen sie nicht. Frist: ${mmss(f.frist)}.`,
        antworten: [{ label: 'Einen Knecht stellen', hint: 'Er zieht mit ins Tal. Vielleicht kommt er wieder.', tun: () => K.liefern() }, { label: 'Verhandeln', hint: f.verh ? verh : `Loskaufen für ${B.ford.loskauf} Taler – wenn er mit sich reden lässt.`, aus: f.verh, tun: () => K.verhandeln() },
          { label: 'Die Knechte verstecken', hint: 'Im Heu, im Wald – finden sie einen, nehmen sie ihn mit, und es setzt Strafe.', tun: () => K.verstecken() }, hart] }), true;
      const S = Sim.S, miss = Object.keys(f.liste).filter(k => (k === 'kuh' ? S.cows.length : Math.floor(S.res[k] || 0) + (K.speicher().lager[k] || 0)) < f.liste[k]);
      return entscheid({ frage: 'forderung', titel: 'Requirierung', wer: 'Der Offizier', text: `„Im Namen der Obrigkeit: ${cnt(f.liste)}.“ Frist: ${mmss(f.frist)} – danach nehmen sie sich, was sie finden.`,
        antworten: [{ label: 'Liefern', hint: miss.length ? 'Es fehlt: ' + miss.map(k => k === 'kuh' ? 'Vieh' : RES[k].name).join(', ') + '.' : `Schmerzt – bringt aber einen Schutzbrief: ${B.ford.schutz} Tage Ruhe vor Plünderern.`, gold: !miss.length, aus: !!miss.length, tun: () => K.liefern() },
          { label: 'Verhandeln', hint: verh, aus: f.verh, tun: () => K.verhandeln() },
          { label: 'Verstecken: „Mir ham nix!“', hint: 'Vorräte ins Versteck, Vieh in den Wald. Finden sie es, ist alles weg – und Strafe obendrauf.', tun: () => K.verstecken() }, hart] }), true;
    },
    fluechtlinge() {
      const f = K.fluechtlinge(); if (!f || f.st !== 'da') return false;
      const nb = K.nachbarn().filter(n => !n.tot).sort((a, b) => b.rel - a.rel)[0], A = [{ label: `Alle ${f.n} aufnehmen`, hint: f.betten >= f.n ? 'Mehr Hände – und mehr Mäuler.' : `${f.betten ? 'Nur ' + f.betten : 'Kein'} Bett${f.betten > 1 ? 'en' : ''} frei: Es wird eng, wer kein Bett hat, ist unzufrieden.`, gold: true, tun: () => K.aufnehmen() }];
      if (f.betten > 0 && f.betten < f.n) A.push({ label: `${f.betten} aufnehmen`, hint: 'So viele, wie Betten frei sind. Die anderen ziehen weiter.', tun: () => K.aufnehmen(f.betten) });
      if (nb) A.push({ label: `Boten zum ${nb.name} schicken`, hint: 'Vielleicht nimmt der Nachbar sie auf. Bis der Bote zurück ist, warten sie.', tun: () => K.bote(nb.id, 'aufnahme') ? null : { ok: false, text: 'Es ist kein Bote frei.' } });
      A.push({ label: 'Abweisen', hint: 'Sie ziehen weiter. Die Nachbarn werden davon hören – und das Gewissen auch.', tun: () => K.abweisen() });
      return entscheid({ frage: 'fluechtlinge', titel: 'Flüchtlinge', wer: `Leute vom ${f.name}`, text: `„Mir ham alles verlor\'n. Habts an Platz für uns?“ – ${f.n} Menschen mit ihren Bündeln stehen vor dem Almhaus.`, antworten: A }), true;
    },
    bettler() {
      const b = K.bettelzug(); if (!b || b.st !== 'da') return false;
      return entscheid({ frage: 'bettler', titel: 'Bettler', wer: 'Ein hagerer Mann', text: `„A Stückl Brot, um Gott\'s Lohn …“ – ${b.n} Bettler aus dem Tal bitten um Essen.${K.faktor('bettler') >= 0.6 ? ' In ihren Augen steht mehr als Hunger.' : ''}`,
        antworten: [{ label: 'Essen geben', hint: `${b.n * B.bettel.gabe} Essen aus dem offenen Lager.`, gold: true, tun: () => K.almosen('geben') }, { label: 'Für Essen arbeiten lassen', hint: `${b.n * B.bettel.arbeitEssen} Essen – dafür hacken sie ${b.n * B.bettel.lohn} Bretter.`, tun: () => K.almosen('arbeit') },
          { label: 'Wegschicken', hint: K.faktor('bettler') >= 0.6 ? 'In Notzeiten werden aus Bettlern leicht Plünderer.' : 'Sie ziehen mit leeren Händen weiter.', tun: () => K.almosen('weg') }] }), true;
    },
    streit() {
      const s = Sim.S.krise.streit, n = s && K.nachbar(s.nb); if (!n) return false;
      return entscheid({ frage: 'streit', titel: 'Streit um die Weidegrenze', wer: n.wer, text: '„Eure Küah fressn mei Gras! Des lass i ma ned g\'falln.“', antworten: [{ label: 'Nachgeben', hint: 'Heu als Entschädigung – die Beziehung bessert sich.', tun: () => K.schlichten('nachgeben') }, { label: 'Grenzstein setzen', hint: '10 Taler für den Feldmesser, und Ruhe ist.', gold: true, tun: () => K.schlichten('teilen') }, { label: 'Hart bleiben', hint: 'Kostet nichts – außer Wohlwollen, vielleicht das Bündnis.', tun: () => K.schlichten('hart') }] }), true;
    },
  };
  for (const k in FRAGE) UI.ext.act['krFrage_' + k] = () => { if (!FRAGE[k]()) UI.toast('Das hat sich erledigt.'); };
  // Was gerade auf eine Antwort wartet: [{ art, g, text, frist, knopf }]
  function pending(S) {
    const Y = S.krise, out = []; if (!Y) return out;
    const f = K.forderung(); if (f && f.st === 'da') out.push({ art: 'forderung', g: 'trupp', text: f.art === 'quartier' ? 'Soldaten verlangen Quartier' : f.art === 'aushebung' ? 'Werbetrupp verlangt einen Knecht' : 'Requirierung', frist: f.frist, knopf: 'Entscheiden' });
    const fl = K.fluechtlinge(); if (fl && fl.st === 'da') out.push({ art: 'fluechtlinge', g: 'flucht', text: `${fl.n} Flüchtlinge warten`, frist: fl.frist, knopf: 'Entscheiden' });
    const b = K.bettelzug(); if (b && b.st === 'da') out.push({ art: 'bettler', g: 'bettel', text: `${b.n} Bettler bitten um Essen`, frist: b.frist, knopf: 'Entscheiden' });
    if (Y.streit) out.push({ art: 'streit', text: 'Streit um die Weidegrenze', frist: 0, knopf: 'Schlichten' });
    return out;
  }
  Bus.on('krise:frage', art => {
    hudHTML = '';
    if (typeof Game === 'undefined' || Game.state !== 'game' || UI.modal || UI.dialogOpen() || !FRAGE[art]) return;
    FRAGE[art]();
  });

  // ------------------------------ Angedockte Leiste ------------------------------
  let hud = null, hudHTML = '', hudT = 0;
  const AMP = { gruen: '#6fbf5a', gelb: '#e8c84a', rot: '#e0583a' };
  function initDom() {
    const host = document.getElementById('hud'); if (!host || hud) return;
    const st = document.createElement('style');
    st.textContent = `#krise-hud{padding:5px 7px;display:flex;flex-direction:column;gap:4px;width:min(250px,calc(100vw - 16px));font-size:13.5px}
      #krise-hud .kr-row{display:flex;align-items:center;gap:7px;min-height:34px;padding:2px 6px 2px 3px;border-radius:6px;cursor:pointer;background:rgba(0,0,0,.18);border:0;color:inherit;font:inherit;text-align:left;width:100%}
      #krise-hud .kr-row:hover{background:rgba(255,255,255,.1)}#krise-hud .kr-row.warn{background:rgba(160,50,30,.45)}#krise-hud .kr-row b{flex:1;min-width:0;font-weight:600;line-height:1.15}#krise-hud .kr-row small{opacity:.85;white-space:nowrap}
      .kr-dot{display:inline-block;width:13px;height:13px;border-radius:50%;border:2px solid rgba(0,0,0,.55);flex:none;vertical-align:-2px}
      #modal-box.m-lage{width:min(760px,100%)}#modal-box.m-entscheid{width:min(500px,100%)}
      .kr-wer{text-align:center;color:var(--gold);font-size:13px;letter-spacing:.12em;text-transform:uppercase;margin:-4px 0 6px}.kr-text{line-height:1.45;margin:0 0 10px;text-align:center}
      .kr-ant{display:flex;flex-direction:column;align-items:center;gap:2px;height:auto;padding:8px 12px;white-space:normal}.kr-ant b,.kr-ant small{display:block;width:100%}.kr-ant small{font-weight:400;font-size:12.5px;opacity:.85;line-height:1.3;margin-top:2px}
      .kr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(215px,1fr));gap:8px}.kr-card{background:rgba(0,0,0,.2);border-radius:8px;padding:8px 10px}.kr-card h5{margin:0;font-size:15.5px;color:#fff3d2}.kr-card .sub{font-size:12.5px;opacity:.8;margin-bottom:4px}
      .kr-card .btn{padding:4px 9px;min-height:32px;font-size:13px;margin:3px 3px 0 0}.kr-btns{display:flex;flex-wrap:wrap}.kr-om{font-style:italic;font-size:13.5px;line-height:1.4;margin:4px 0;padding-left:10px;border-left:3px solid rgba(242,201,76,.5)}
      .kr-st{display:flex;align-items:center;gap:6px;margin:2px 0;font-size:13.5px}.kr-st span{flex:1;min-width:0}.kr-st .btn{padding:2px 8px;min-height:30px;min-width:38px;font-size:13px}
      @media (max-width:820px),(max-height:520px){#krise-hud{width:auto;max-width:46vw;padding:4px 5px;font-size:12.5px}#krise-hud .kr-row small{display:none}}`;
    document.head.appendChild(st);
    hud = document.createElement('div'); hud.id = 'krise-hud'; hud.className = 'wood panel hidden';
    host.appendChild(hud); UI.dock(hud, 'dock-left');
    hud.addEventListener('click', e => { const b = e.target.closest('[data-kr]'); if (!b) return; Sound.play('click'); const k = b.dataset.kr; if (k === 'lage') lage(); else if (FRAGE[k]) FRAGE[k](); });
  }
  function updateHud(S, dt) {
    hudT -= Gfx.uiDt; if (hudT > 0 || !hud) return; hudT = 0.5;
    const on = K.active() && S.mode !== 'menu' && typeof Game !== 'undefined' && Game.state === 'game';
    let h = '';
    if (on) {
      const wb = K.winterbericht(), j = K.jahr(), p = pending(S);
      h = `<button class="kr-row" data-kr="lage" title="Lage: Jahrgang, Winterbericht, Obrigkeit, Nachbarn">${ic('lage')}<b>Lage${j.aktiv ? ' · ' + j.name : ''}</b><i class="kr-dot" style="background:${AMP[wb.ampel]}" title="Winterbericht: ${wb.ampel === 'gruen' ? 'die Vorräte reichen' : wb.ampel === 'gelb' ? 'es wird knapp' : 'die Vorräte reichen nicht'}"></i></button>` +
        p.map(q => `<button class="kr-row warn" data-kr="${q.art}"><b>${q.text}</b><small>${q.frist ? mmss(q.frist) : ''}</small></button>`).join('');
    }
    if (h !== hudHTML) { hudHTML = h; hud.innerHTML = h; hud.classList.toggle('hidden', !h); }
    if (UI.modal === 'entscheid' && offen && !pending(S).some(q => q.art === offen)) { offen = ''; UI.closeModal(); }
    if (UI.modal === 'lage') { const n = lageHTML(S); if (n !== lageLast) { lageLast = n; const box = document.getElementById('modal-box'), y = box.scrollTop; box.innerHTML = n; box.scrollTop = y; } }
  }

  // -------------------------------- Fenster „Lage“ --------------------------------
  let lageLast = '';
  const dot = a => `<i class="kr-dot" style="background:${AMP[a]}"></i>`;
  const tage = t => t === Infinity ? 'den ganzen Winter' : t < 0.5 ? 'weniger als einen halben Tag' : `${t < 10 ? Math.round(t * 10) / 10 : Math.round(t)} ${t === 1 ? 'Tag' : 'Tage'}`.replace('.', ',');
  function lageHTML(S) {
    const Y = S.krise, on = K.an(), j = K.jahr(), wb = K.winterbericht(), sn = K.schnee(), om = K.vorzeichen(), p = pending(S), ap = K.alarmplan();
    let h = `<button class="close">✕</button><h2>Lage</h2>`;
    if (p.length) h += `<h4>Zu entscheiden</h4>` + p.map(q => `<div class="row"><span><b>${q.text}</b>${q.frist ? ` – noch ${mmss(q.frist)}` : ''}</span><button class="btn gold" data-l="frage:${q.art}">${q.knopf}</button></div>`).join('');
    const kopf = h; h = '';   // Reiter: Jahr & Winter · Obrigkeit & Nachbarn · Verteidigung
    if (on.jahre) {
      h += `<h4>Das Jahr</h4><div class="row"><span><b>${j.name}</b> (${j.n}. Jahr)</span><b>${SEASONS[S.season].name}</b></div><div class="hint" style="margin-top:2px">${j.text}</div>` + om.map(z => `<div class="kr-om">${esc(z.text)}</div>`).join('');
      if (!om.length) h += `<div class="hint">Noch hat niemand Zeichen gesehen. Im Herbst zeigt sich, was der Winter und das nächste Jahr bringen.</div>`;
    }
    const st = (name, o, unit) => `<div class="row sm"><span>${dot(['rot', 'gelb', 'gruen'][o.stufe])} ${name}: ${Math.floor(o.vorrat)} ${unit}</span><b class="${o.stufe ? '' : 'bad'}">${o.proTag > 0 ? 'reicht ' + tage(o.tage) : 'kein Bedarf'}</b></div>`;
    h += `<h4>Winterbericht</h4><div class="row"><span>${dot(wb.ampel)} ${wb.text}</span></div>${st('Essen', wb.essen, 'Nährwert')}${st('Heu', wb.heu, 'Bündel')}${st('Brennholz', wb.holz, 'Bretter')}`;
    const sp = K.speicher(); if (sp.n) h += `<div class="row sm"><span>${ic('speicher')} Im Vorratsspeicher (mitgerechnet)</span><b>${Math.round(sp.used)} / ${sp.cap}</b></div>`;
    else h += `<div class="hint">Ein Vorratsspeicher schützt vor Verderb, Mäusen, Hochwasser und Plünderern – und hält eine Notreserve zurück.</div>`;
    if (sn.wege > 0.05 || sn.daecher.length) {
      const worst = sn.daecher.reduce((m, d) => Math.max(m, d.last), 0);
      h += `<h4>Schnee</h4><div class="row"><span>Wege zugeschneit</span>${UI.bar(sn.wege * 100, sn.wege > 0.6 ? 'low' : '')}<button class="btn" data-l="wege" ${sn.wege > 0.05 && !sn.wegAuftrag ? '' : 'disabled'}>${sn.wegAuftrag ? 'Wird geräumt' : 'Freischaufeln'}</button></div>
        <div class="row"><span>Schneelast auf ${sn.daecher.length} Dächern (höchste)</span>${UI.bar(worst * 100, worst > 0.6 ? 'low' : '')}<button class="btn" data-l="daecher" ${sn.daecher.some(d => !d.auftrag) ? '' : 'disabled'}>Alle abschaufeln</button></div>
        <div class="row"><span>Von selbst räumen (bindet Leute)</span><div class="seg"><button class="${sn.auto ? '' : 'on'}" data-l="auto:0">Aus</button><button class="${sn.auto ? 'on' : ''}" data-l="auto:1">An</button></div></div>`;
    }
    const t1 = h; h = '';
    if (on.obrigkeit || Y.ford || Y.ob.rel) {
      const ob = K.obrigkeit(), f = K.forderung();
      h += `<h4>Obrigkeit</h4><div class="row"><span>Beziehung: <b>${ob.haltung}</b> (${ob.rel > 0 ? '+' : ''}${Math.round(ob.rel)})</span>${UI.bar((ob.rel + 100) / 2, ob.rel < -10 ? 'low' : '')}</div>`;
      if (ob.schutz) h += `<div class="row sm"><span>Schutzbrief</span><b>noch ${ob.schutz} ${ob.schutz === 1 ? 'Tag' : 'Tage'} Ruhe vor Plünderern</b></div>`;
      if (f) h += `<div class="status">${f.st === 'kommt' ? 'Ein Trupp steigt den Saumpfad herauf.' : f.st === 'da' ? (f.liste ? 'Gefordert: ' + cnt(f.liste) + '.' : 'Der Trupp wartet auf Antwort.') : f.st === 'sucht' ? 'Die Soldaten durchsuchen die Alm …' : f.st === 'quartier' ? `${f.n} Soldaten liegen im Quartier und essen mit.` : 'Der Trupp zieht ab.'}</div>`;
      if (Y.fort.length) h += `<div class="row sm"><span>Beim Regiment</span><b>${Y.fort.map(o => esc(o.name)).join(', ')}</b></div>`;
    }
    const nb = K.nachbarn();
    if (nb.length) h += `<h4>Nachbarn</h4><div class="kr-grid">` + nb.map(n => {
      let s = `<div class="kr-card"><h5>${n.name}${n.bund ? ' · verbündet' : ''}</h5><div class="sub">${n.wer} – ${n.art}</div>`;
      if (n.tot) return s + `<div class="status bad">Der Hof ist aufgegeben.</div></div>`;
      s += `<div class="row sm" style="margin-left:0"><span>${n.haltung} (${n.rel > 0 ? '+' : ''}${Math.round(n.rel)})</span><b class="${n.not >= 0.5 ? 'bad' : ''}">${n.notText}</b></div>`;
      if (n.bitte) s += `<div class="status bad">Bittet um ${n.bitte.was === 'wehr' ? 'Beistand gegen Plünderer' : n.bitte.n + ' ' + (n.bitte.was === 'heu' ? 'Heu' : 'Essen')} (bis Tag ${n.bitte.bis}).</div>`;
      if (n.schuld > 0) s += `<div class="row sm" style="margin-left:0"><span>Du stehst in der Schuld</span><b>${Math.round(n.schuld)}</b></div>`;
      s += `<div class="sub">Bietet: ${n.bietet.map(k => RES[k].name).join(', ') || '–'} · Braucht: ${n.braucht.map(k => RES[k].name).join(', ') || '–'}</div>`;
      if (n.bote) return s + `<div class="status">${esc(n.bote)} ist als Bote unterwegs.</div></div>`;
      return s + `<div class="kr-btns"><button class="btn" data-l="nb:tausch:${n.id}">Tauschen</button><button class="btn" data-l="nb:hilfe:${n.id}">${n.bitte && n.bitte.was === 'wehr' ? 'Beistehen' : 'Helfen'}</button><button class="btn" data-l="nb:bitte:${n.id}">Bitten</button>${n.bund ? '' : `<button class="btn" data-l="nb:bund:${n.id}">Bündnis</button>`}</div></div>`;
    }).join('') + `</div><div class="hint">Ein Bote braucht einige Stunden hin und zurück und trägt höchstens ${B.bote.last} Stück. Verbündete kommen, wenn die Sturmglocke geht.</div>`;
    const t2 = h; h = '';
    h += `<h4>Verteidigung</h4><div class="row"><span>Alarmplan: bei Sturmläuten Vieh in den Stall</span><div class="seg"><button class="${ap.an ? '' : 'on'}" data-l="plan:0">Aus</button><button class="${ap.an ? 'on' : ''}" data-l="plan:1">An</button></div></div>
      <div class="status${ap.ring ? '' : ' bad'}">${ap.ring ? 'Die Palisade schließt das Almhaus ein – Plünderer müssen erst durchs Tor.' : 'Keine geschlossene Palisade ums Almhaus: Marodeure kommen ungehindert an die Vorräte.'}</div>`;
    const k = K.kennzahlen();
    h += `<h4>Was bleibt</h4><div class="hint" style="margin-top:2px">Geholfen ${k.geholfen} · gegeben ${k.gegeben} · aufgenommen ${k.aufgenommen} · abgewiesen ${k.abgewiesen} · geliefert ${k.geliefert} · widersetzt ${k.widersetzt} · verloren ${k.verloren} · Bündnisse ${k.buendnisse}</div>`;
    return kopf + UI.seiten.reiter('lage', [{ id: 'jahr', titel: 'Jahr & Winter', html: t1 }, { id: 'nachbarn', titel: 'Obrigkeit & Nachbarn', html: t2 }, { id: 'wehr', titel: 'Verteidigung', html: h }]);
  }
  function lage() {
    const S = Sim.S; if (!S || !S.krise) return;
    lageLast = lageHTML(S); UI.openModal('lage', lageLast); Sound.play('open');
    document.getElementById('modal-box').onclick = e => {
      if (e.target.closest('.close')) { Sound.play('click'); UI.closeModal(); return; }
      const b = e.target.closest('[data-l]'); if (!b || b.disabled) return;
      Sound.play('click');
      const [a, x, id] = b.dataset.l.split(':');
      if (a === 'frage') { UI.closeModal(); if (!FRAGE[x]()) lage(); return; }
      if (a === 'nb') { UI.closeModal(); nbFrage(x, id); return; }
      if (a === 'wege') K.wegeRaeumen(); else if (a === 'daecher') K.schaufeln('all'); else if (a === 'auto') K.raeumen(x === '1'); else if (a === 'plan') K.alarmplan(x === '1');
      lageLast = lageHTML(Sim.S); document.getElementById('modal-box').innerHTML = lageLast;
    };
  }
  UI.ext.act.krLage = () => lage();
  // Anliegen an einen Nachbarn: je ein kurzes Entscheidungsfenster
  const send = (id, anl, opt) => () => K.bote(id, anl, opt) ? null : { ok: false, text: 'Der Bote kann nicht los: Niemand ist frei (Vroni und Sepp gehen nicht), oder die Ware fehlt.' };
  const pack = k => k === 'taler' ? 30 : Math.min(12, Math.floor(B.bote.last / ((RES[k] && RES[k].platz) || 1)));
  function nbFrage(was, id) {
    const S = Sim.S, n = K.nachbar(id); if (!n || n.tot) return;
    const have = k => Math.floor(S.res[k] || 0) >= pack(k), back = { zurueck: lage, danach: () => {} };
    if (was === 'tausch') {
      const give = n.braucht.filter(have).slice(0, 3);
      if (!give.length) return entscheid(Object.assign({ titel: `Tausch mit dem ${n.name}`, wer: n.wer, text: `Der ${n.name} braucht ${n.braucht.map(k => RES[k].name).join(', ')} – davon liegt nicht genug im offenen Lager.`, antworten: [{ label: 'Zurück', tun: lage }] }, back));
      return entscheid(Object.assign({ titel: `Tausch mit dem ${n.name}`, wer: n.wer, text: 'Was soll der Bote mitnehmen?', antworten: give.map(k => ({ label: `${pack(k)} ${RES[k].name}`, tun: () => entscheid(Object.assign({ titel: `Tausch mit dem ${n.name}`, wer: n.wer, text: `Für ${pack(k)} ${RES[k].name} – was soll er zurückbringen?${n.id === 'moar' ? ' Der Großbauer rechnet knapp.' : ''}`,
        antworten: n.bietet.slice(0, 4).map(q => ({ label: RES[q].name, tun: send(id, 'tausch', { gib: { [k]: pack(k) }, nimm: q }) })) }, back)) })) }, back));
    }
    if (was === 'hilfe') {
      if (n.bitte && n.bitte.was === 'wehr') return entscheid(Object.assign({ titel: `Beistand für den ${n.name}`, wer: n.wer, text: 'Drüben sind Plünderer am Hof. Ein Knecht läuft hinüber und hilft – er ist eine Weile fort und kann verwundet werden.', antworten: [{ label: 'Einen Knecht schicken', gold: true, tun: send(id, 'beistand') }, { label: 'Nicht jetzt', tun: lage }] }, back));
      const list = ['proviant', 'heu', 'bretter', 'doerrfleisch', 'kaese'].filter(k => RES[k] && have(k)).slice(0, 3);
      return entscheid(Object.assign({ titel: `Hilfe für den ${n.name}`, wer: n.wer, text: n.bitte ? `Der ${n.name} bittet um ${n.bitte.n} ${n.bitte.was === 'heu' ? 'Heu' : 'Essen'}. Hilfe kostet jetzt – und zahlt sich aus, wenn du selber in Not bist.` : 'Was soll der Bote hinüberbringen? Geschenkt, nicht getauscht.',
        antworten: list.length ? list.map(k => ({ label: `${pack(k)} ${RES[k].name} schicken`, gold: !!n.bitte && (n.bitte.was === 'heu') === (k === 'heu'), tun: send(id, 'hilfe', { gib: { [k]: pack(k) } }) })) : [{ label: 'Wir haben selber nichts', tun: lage }] }, back));
    }
    if (was === 'bitte') return entscheid(Object.assign({ titel: `Bitte an den ${n.name}`, wer: n.wer, text: 'Worum soll der Bote bitten? Wer hilft, merkt es sich – und du stehst in seiner Schuld.', antworten: [{ label: 'Essen', tun: send(id, 'bitte', { was: 'essen' }) }, { label: 'Heu', tun: send(id, 'bitte', { was: 'heu' }) }, { label: 'Brennholz', tun: send(id, 'bitte', { was: 'holz' }) }, { label: 'Wehrleute zur Verteidigung', tun: send(id, 'wehr') }] }, back));
    if (was === 'bund') return entscheid(Object.assign({ titel: `Bündnis mit dem ${n.name}`, wer: n.wer, text: `Gegenseitiger Beistand: Geht hier oder drüben die Sturmglocke, kommt der andere zu Hilfe. ${n.rel >= n.bundAb ? 'Das Vertrauen ist da.' : `Dafür fehlt noch Vertrauen (Beziehung ${Math.round(n.rel)}, nötig ${n.bundAb}) – hilf erst, wenn drüben Not ist.`}`,
      antworten: [{ label: 'Boten mit dem Angebot schicken', gold: n.rel >= n.bundAb, tun: send(id, 'buendnis') }, { label: 'Noch nicht', tun: lage }] }, back));
  }
  // Bitten der Nachbarn kommen als Meldung; das Fenster öffnet sich nicht von selbst (die Leiste „Lage“ zeigt sie)

  // -------------------------------- Infofenster --------------------------------
  const chain = (type, fn) => { const prev = UI.ext.info[type]; UI.ext.info[type] = (b, S) => (prev ? prev(b, S) || '' : '') + (fn(b, S) || ''); };
  chain('almhaus', (b, S) => {
    if (!K.active()) return '';
    const wb = K.winterbericht(), j = K.jahr();
    return UI.seite('jahr', `<div class="row"><span>${dot(wb.ampel)} Winterbericht</span><b class="${wb.ampel === 'rot' ? 'bad' : ''}">${wb.ampel === 'gruen' ? 'Vorräte reichen' : wb.ampel === 'gelb' ? 'wird knapp' : 'reicht nicht'}</b></div><div class="hint" style="margin-top:2px">${wb.text}${j.aktiv ? ' ' + j.name + '.' : ''}</div><button class="btn wide" data-act="krLage">${ic('lage')} Lage</button>`);
  });
  chain('speicher', (b, S) => {
    const sp = K.speicher(), keys = RES_ORDER.filter(k => K.storable(k) && ((sp.lager[k] || 0) > 0 || Math.floor(S.res[k] || 0) >= 1 || sp.soll[k]));
    let s = `<div class="row"><span>Eingelagert</span><b>${Math.round(sp.used)} / ${sp.cap}</b></div><div class="row">${UI.bar(sp.cap ? sp.used / sp.cap * 100 : 0)}</div>`;
    s += UI.seiten.liste('speicher', keys.map(k => `<div class="kr-st">${ic(k)}<span>${RES[k].name}: <b>${sp.lager[k] || 0}</b> <small>(offen ${Math.floor(S.res[k] || 0)}${sp.soll[k] ? ', Soll ' + sp.soll[k] : ''})</small></span><button class="btn" data-act="krOut_${k}" ${sp.lager[k] ? '' : 'disabled'} title="5 auslagern">−5</button><button class="btn" data-act="krIn_${k}" ${Math.floor(S.res[k] || 0) >= 1 && sp.frei >= 1 ? '' : 'disabled'} title="5 einlagern">+5</button><button class="btn" data-act="krSoll_${k}" title="Sollbestand: füllt sich aus Überschüssen selbst auf (0 → 10 → 20 → 40 → aus)">Soll</button></div>`), [6, 5, 4]);
    if (!keys.length) s += `<div class="status">Noch liegt nichts da, was sich einlagern ließe.</div>`;
    return UI.seite('lager', s + UI.seiten.klapp('speicher-hilfe', 'So arbeitet der Speicher', `<div class="hint" style="margin-top:0">Im Speicher verdirbt nichts; Mäuse, Hochwasser und Plünderer kommen nicht heran. Gegessen, verheizt und verfüttert wird daraus erst, wenn das offene Lager leer ist. Der Vorratsmeister dörrt Holunder zu ${RES.doerrobst.name} und Wild oder Fisch zu ${RES.doerrfleisch.name} – beides hält unbegrenzt. Frische Milch lässt sich nicht einlagern.</div>`));
  });
  const snowInfo = (b, S) => !(b.schnee > 0.05) ? '' : `<div class="row"><span>Schneelast</span>${UI.bar(b.schnee * 100, b.schnee >= B.schnee.warn ? 'low' : '')}</div>${b.schnee >= B.schnee.warn ? '<div class="status bad">Die Balken ächzen – bei voller Last bricht das Dach ein.</div>' : ''}<button class="btn wide" data-act="krDach" ${b.raeum ? 'disabled' : ''}>${b.raeum ? 'Wird abgeschaufelt …' : 'Dach abschaufeln'}</button>`;
  UI.ext.act.krDach = sel => { K.schaufeln(sel.ref.id); };
  const SOLL = [0, 10, 20, 40];
  const chained = {};
  // Erst wenn alle Module geladen sind: Schneelast an jedem Gebäudetyp, Knöpfe je Ware
  function lazy() {
    for (const t in BUILDINGS) if (!chained[t] && !BUILDINGS[t].open && !BUILDINGS[t].wall && !BUILDINGS[t].gate) { chained[t] = 1; chain(t, snowInfo); }
    for (const k of RES_ORDER) if (!UI.ext.act['krIn_' + k]) {
      UI.ext.act['krIn_' + k] = () => { if (!K.einlagern(k, 5)) Sound.play('error'); };
      UI.ext.act['krOut_' + k] = () => { if (!K.einlagern(k, -5)) Sound.play('error'); };
      UI.ext.act['krSoll_' + k] = () => { const cur = K.speicher().soll[k] || 0; K.reserve(k, SOLL[(SOLL.indexOf(cur) + 1) % SOLL.length] || 0); };
    }
  }
  UI.ext.agent.push(a => a.gast && B.nachbarn[a.gast] ? `<div class="status">Helfer vom ${B.nachbarn[a.gast].name} – geht heim, sobald Ruhe ist.</div>` : a.fluechtling && B.nachbarn[a.fluechtling] ? `<div class="hint">Kam als Flüchtling vom ${B.nachbarn[a.fluechtling].name}.</div>` : '');

  // --------------------------------- Almanach ---------------------------------
  UI.ext.almanach.push({ id: 'notzeiten', title: 'Notzeiten', html: () => {
    const f = Almanach.fmt, J = B.jahre, pc = v => v === undefined ? '–' : typeof v === 'number' ? Math.round(v * 100) + ' %' : Object.keys(v).map(s => `${SEASONS[s].name} ${Math.round(v[s] * 100)} %`).join(', ');
    const sold = BALANCE.kampf && BALANCE.kampf.foes.soldat, gew = BALANCE.kampf && BALANCE.kampf.weapons.gewehr;
    return `<h3>Unsichere Zeiten</h3><p>Kein Jahr ist wie das andere. Jahrgänge, Obrigkeit und Nachbarn gibt es nur, wenn „Unsichere Zeiten“ eingeschaltet ist (im Endlosspiel ab „Normal“ wählbar, in der Kampagne V immer). Die Leiste <b>Lage</b> links zeigt, was ansteht.</p>
      <h3>Jahrgänge</h3>` + f.tabelle(['Jahrgang', 'Milch', 'Heu', 'Holunder', 'Einkauf', 'Besonderes'], Object.keys(J).map(k => [`<b>${J[k].name}</b>`, pc((J[k].f || {}).milch), pc((J[k].f || {}).heu), pc((J[k].f || {}).holunder), pc((J[k].f || {}).kauf), J[k].winter ? `Winter ${J[k].winter.frueh} Tag früher und ${J[k].winter.laenger} Tage länger, Schneelast, Brennholz ${pc(J[k].f.heizen)}` : (J[k].f || {}).brand ? 'Brandgefahr, der Bach fällt' : (J[k].f || {}).markt ? 'Händler bleibt öfter aus' : '']))
      + `<p>Im Herbst geben <b>Vorzeichen</b> Bescheid: früh ziehende Schwalben künden den harten Winter, der Hundertjährige Kalender das nasse Jahr. Dann ist Zeit, Vorräte anzulegen.</p>` + f.zitat('Wer im Herbst ned sammelt, braucht im Winter ned suacha.', 'Sepp')
      + `<h3>Vorratsspeicher</h3><p>${BUILDINGS.speicher.desc} Er fasst ${BUILDINGS.speicher.plaetze} Plätze, ausgebaut ${BUILDINGS.speicher.levels[0].plaetze} (Heu zählt halb). Mäuse holen sich im Herbst und Winter täglich etwa ${Math.round(B.maeuse * 100)} % des offen liegenden Proviants und Mehls. Der <b>Winterbericht</b> (Almhaus, Fenster „Lage“) rechnet Essen, Heu und Brennholz gegen die Länge des Winters – Grün heißt: Es reicht mit ${Math.round((B.bericht.puffer - 1) * 100)} % Puffer.</p>
      <h3>Harter Winter</h3>` + f.liste([`Schnee sammelt sich auf den Dächern. Ab ${Math.round(B.schnee.warn * 100)} % kommt die Warnung, bei voller Last nimmt das Haus Schaden, bis das Dach einbricht. „Dach abschaufeln“ ist Arbeit für einen Knecht.`, `Zugeschneite Wege bremsen jeden Gang um bis zu ${Math.round(B.wege.brems * 100)} % – freischaufeln lassen.`, 'Der Händler bleibt im Frühling länger aus, und die Wölfe kommen bis an die Häuser.'])
      + `<h3>Soldaten im Tal</h3><p>Ein Trupp der Obrigkeit fordert Abgaben, Quartier oder einen Rekruten. Vier Antworten:</p>` + f.liste([`<b>Liefern</b> – Verlust, dafür ein Schutzbrief: ${B.ford.schutz} Tage kommen weder Diebe noch Söldner noch Marodeure.`, '<b>Verhandeln</b> – einmal je Forderung; je besser die Beziehung (und je mehr Verbündete), desto eher gibt es Nachlass und Aufschub.', `<b>Verstecken</b> – die Soldaten durchsuchen die Alm. Finden sie etwas, ist das Versteckte weg, dazu ${B.ford.strafe} Taler Strafe.`, `<b>Widersetzen</b> – der Trupp greift an, Verstärkung folgt.${sold && sold.gun && gew ? ` Ihre Dienstkarabiner tragen ${sold.gun.range} m (euer Gewehr: ${gew.range} m), treffen besser und brauchen keine Munition zu sparen: Deckung, Palisade, Wachturm, Überzahl und Verbündete entscheiden, nicht das offene Feuergefecht.` : ''}`])
      + `<h3>Nachbarn</h3>` + f.tabelle(['Hof', 'Wer', 'Bietet', 'Braucht', 'Bündnis ab'], Object.keys(B.nachbarn).map(id => { const n = B.nachbarn[id]; return [`<b>${n.name}</b>`, `${n.wer}, ${n.art}`, n.bietet.filter(k => RES[k]).map(k => RES[k].name).join(', '), n.braucht.filter(k => RES[k]).map(k => RES[k].name).join(', '), 'Beziehung ' + n.bund]; }))
      + `<p>Ein Bote (nie Vroni oder Sepp) trägt bis zu ${B.bote.last} Stück hinüber und bringt die Antwort nach etwa ${f.sek(B.bote.zeit * 2)} zurück: Tausch ohne Händler, Hilfe, Bitten, Bündnis. Hilfe hebt die Beziehung – doppelt, wenn drüben Not ist. Verbündete kommen bei Sturmläuten und Überfällen von selbst. Geht ein Hof unter, stehen seine Leute als <b>Flüchtlinge</b> vor der Tür.</p>
      <h3>Bettler und Marodeure</h3><p>Bettler bitten erst: geben (${B.bettel.gabe} Essen je Kopf), für Essen Holz hacken lassen oder wegschicken. In schlechten Jahren werden aus Abgewiesenen Marodeure. Sie plündern nur das offene Lager – und scheitern an einer geschlossenen Palisade mit Tor.</p>
      <h3>Was bleibt</h3><p>Wie die Zeit endet, hängt davon ab, wie die Alm durch sie gegangen ist:</p>` + f.liste(B.enden.map(e => `<b>${e.titel}</b>`));
  } });

  // Missionsübergreifender Fortschritt im Browserspeicher
  K.fortschritt.store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* gesperrt: bleibt im Arbeitsspeicher der Sitzung */ } } };

  return { lage, entscheid, frage: k => !!FRAGE[k] && FRAGE[k](), pending: () => pending(Sim.S) };
})();
