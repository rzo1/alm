// ---------------------------------------------------------------------------
// JAHR (Darstellung): Heuschober, Mahder mit Sense und Heubündel, Heuhaufen am Stadel (wächst mit dem Vorrat),
// geschmückte Kühe beim Almabtrieb, magere Kühe im Hungerwinter, Symbol und Klänge, Infofenster
// (Heustadel, Kuhstall, Almhaus, Sudhütte) und die Tagwerk-Anzeige neben der Uhr.
// Logik und öffentliche API: 2a_jahr.js (Sim.jahr). Ohne Jahreslauf (Tutorial) bleibt alles, wie es war.
// ---------------------------------------------------------------------------
(() => {
  const Y = Sim.jahr, HAY = 0xd2b45c, HAY2 = 0xc9ab52;

  // --------------------------------- Modelle ---------------------------------
  Models.B.heuschober = b => {
    b.base(5.2, 4.0, 0.4);
    const r = b.house({ w: 5.0, d: 3.8, h: 2.1, y: 0.4, pitch: 1.8, ov: 0.9, wc: 0x6b5340, rc: 0x5d544b });
    for (let i = 0; i < 4; i++) b.box('plain', 5.04, 0.06, 3.84, 0, 0.82 + i * 0.42, 0, { c: 0x1d1610 });       // Fugen der Blockwand
    b.box('plain', 1.9, 1.6, 0.1, 0, 0.42, 1.91, { c: HAY2 }); b.box('plain', 2.2, 0.75, 0.55, 0, 0.4, 2.0, { c: HAY });   // offenes Tor, das Heu quillt heraus
    b.box('wood', 0.14, 1.75, 0.14, -1.05, 0.4, 1.95, { c: 0x4a3524 }); b.box('wood', 0.14, 1.75, 0.14, 1.05, 0.4, 1.95, { c: 0x4a3524 }); b.box('wood', 2.3, 0.14, 0.14, 0, 2.1, 1.95, { c: 0x4a3524 });
    b.box('wood', 1.0, 0.8, 0.08, 0, 2.75, 1.92, { c: 0x2c2018 }); b.box('plain', 0.8, 0.55, 0.2, 0, 2.8, 1.93, { c: HAY });   // Heuluke im Giebel
    b.stones(4, 4.6, 3.4, r.roofAt, 13);
    // Heugabel und Rechen an der Wand
    b.beam('wood', [2.2, 0.4, 2.05], [2.0, 2.2, 1.95], 0.05, { c: 0x7d6044 });
    for (const dx of [-0.1, 0, 0.1]) b.beam('metal', [2.0 + dx, 2.2, 1.95], [1.98 + dx * 1.4, 2.55, 1.93], 0.025, { c: 0x6a6d72 });
    b.beam('wood', [-2.2, 0.4, 2.05], [-2.0, 2.3, 1.95], 0.05, { c: 0x7d6044 }); b.box('wood', 0.6, 0.05, 0.05, -2.0, 2.3, 1.95, { c: 0x7d6044 });
  };
  const part = fn => Models.partMesh(fn);
  // Sense (in der rechten Hand) und Heubündel (vor der Brust) – werden einer Figur erst angehängt, wenn sie mäht
  function gear(h) {
    if (h.jahr) return h.jahr;
    const sense = part(b => {
      b.cyl('wood', 0.022, 0.026, 1.4, 0, -1.25, 0.02, { c: 0x7d6044, seg: 6 });
      b.box('wood', 0.2, 0.04, 0.04, -0.08, -0.55, 0.02, { c: 0x5a4330 });
      b.box('metal', 0.8, 0.02, 0.11, -0.38, -1.26, 0.06, { c: 0xb9bcc0, ry: -0.2 });
    });
    sense.position.set(0, -0.56, 0); sense.visible = false; Models.hold(h,'R',sense);
    const heu = part(b => {
      b.ball('plain', 0.34, 0, 0, 0, { sx: 1.25, sy: 0.8, c: HAY, detail: 1 }); b.ball('plain', 0.24, 0.12, 0.2, -0.05, { c: HAY2, detail: 1 });
      b.box('plain', 0.9, 0.04, 0.5, 0, 0, 0, { c: 0x6b4c30 });
    });
    heu.position.set(0, 1.0, 0.42); heu.visible = false; h.body.add(heu);
    return (h.jahr = { sense, heu, k: 0, tr: 0 });
  }
  // Heuhaufen neben jedem Stadel: wächst und schrumpft mit dem gemeinsamen Vorrat
  const piles = new Map();
  function pileOf(b) {
    let o = piles.get(b.id); if (o) return o;
    const g = part(m => {
      m.ball('plain', 1, 0, 0.45, 0, { sy: 0.95, c: HAY, detail: 2 }); m.ball('plain', 0.62, 0.35, 0.95, 0.1, { c: HAY2, detail: 1 }); m.ball('plain', 0.5, -0.5, 0.25, 0.4, { sy: 0.7, c: HAY2, detail: 1 });
    });
    const pole = part(m => { m.cyl('wood', 0.05, 0.07, 2.6, 0, -0.2, 0, { c: 0x5a4330, seg: 6 }); for (const y of [0.7, 1.3, 1.9]) m.box('wood', 0.9, 0.05, 0.05, 0, y, 0, { c: 0x6b4c30, ry: y * 2 }); });
    const p = Sim.localToWorld(b, 2.25, 3.5), y = Terrain.h(p[0], p[1]);
    g.position.set(p[0], y, p[1]); pole.position.set(p[0], y, p[1]); g.scale.setScalar(0.01);
    Gfx.scene.add(g, pole);
    o = { g, pole, s: 0 }; piles.set(b.id, o); return o;
  }
  function dropPile(id) { const o = piles.get(id); if (o) { Gfx.drop(o.g); Gfx.drop(o.pole); piles.delete(id); } }
  // Kopfschmuck für den Almabtrieb: Tannenbuschen mit Blumenkranz und Bändern
  const FLOWERS = [0xd12a2a, 0xf2c230, 0xf4f1e6, 0x3f6fc4, 0xe46a9c];
  function crown() {
    const g = part(b => {
      b.add('plain', new THREE.ConeGeometry(0.17, 0.5, 7), { x: 0, y: 0.62, z: 0.3, c: 0x2f6b3f });
      b.add('plain', new THREE.ConeGeometry(0.22, 0.3, 7), { x: 0, y: 0.45, z: 0.3, c: 0x27592f });
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; b.ball('plain', 0.07, Math.sin(a) * 0.22, 0.34 + (i % 2) * 0.03, 0.3 + Math.cos(a) * 0.2, { c: FLOWERS[i % FLOWERS.length], detail: 0 }); }
      b.ball('plain', 0.06, 0, 0.9, 0.3, { c: 0xf2c230, detail: 0 });
      for (const s of [-1, 1]) b.box('plain', 0.05, 0.45, 0.02, s * 0.24, -0.1, 0.3, { c: s > 0 ? 0xd12a2a : 0xf4f1e6, rz: s * 0.25 });
    });
    return g;
  }

  Gfx.hooks.reset.push(() => { for (const id of Array.from(piles.keys())) dropPile(id); });
  Bus.on('building:remove', b => dropPile(b.id));
  Gfx.hooks.update.push((S, dt) => {
    if (!S.jahr) return;
    const time = GfxCore.U.uTime.value, on = Y.active();
    // Heuhaufen
    if (on || piles.size) {
      const h = on ? Y.hay() : null, fill = h && h.cap ? clamp(h.n / h.cap, 0, 1) : 0;
      for (const b of S.buildings) {
        if (!BUILDINGS[b.type].hay || b.prog < 1) continue;
        if (!on && !piles.has(b.id)) continue;
        const o = pileOf(b), want = fill > 0.01 ? 0.45 + 1.0 * Math.sqrt(fill) : 0.01;
        o.s = lerp(o.s || want, want, Math.min(1, dt * 1.5)); o.g.scale.set(o.s, o.s * (0.75 + 0.35 * fill), o.s); o.g.visible = o.s > 0.05; o.pole.visible = on;
      }
    }
    // Mahder: Sense schwingen, Heu tragen
    for (const a of S.agents) {
      const h = Gfx.agentObj(a.id); if (!h) continue;
      const mow = a.anim === 'mow', carry = a.carry === 'heu';
      if (!mow && !carry && !h.jahr) continue;
      const G = gear(h);
      G.sense.visible = mow; G.heu.visible = carry;
      G.k = clamp(G.k + (mow ? dt * 4 : -dt * 5), 0, 1);
      if (G.k > 0) {
        const s = Math.sin(time * 3.4 + a.id), k = G.k;
        h.body.rotation.y = s * 0.6 * k; h.body.rotation.x = lerp(h.body.rotation.x, 0.3, k);
        h.armR.rotation.x = lerp(h.armR.rotation.x, -0.85, k); h.armL.rotation.x = lerp(h.armL.rotation.x, -1.05, k);
        h.armR.rotation.z = lerp(h.armR.rotation.z, 0.1, k); h.armL.rotation.z = lerp(h.armL.rotation.z, -0.55, k);
        h.legL.rotation.x = lerp(h.legL.rotation.x, 0.28, k); h.legR.rotation.x = lerp(h.legR.rotation.x, -0.28, k);
        if (mow) {
          G.tr -= dt;
          if (G.tr <= 0) {
            G.tr = 0.5;
            const fx = a.x + Math.sin(a.hd) * 1.3 + (Math.random() - 0.5) * 1.6, fz = a.z + Math.cos(a.hd) * 1.3 + (Math.random() - 0.5) * 1.6, fy = Terrain.h(fx, fz);
            GfxWorld.trample(fx, fz);
            for (let i = 0; i < 4; i++) Gfx.emit(fx, fy + 0.25, fz, { life: 0.7 + Math.random() * 0.5, vx: (Math.random() - 0.5) * 2.2, vy: 1 + Math.random() * 1.4, vz: (Math.random() - 0.5) * 2.2, s0: 0.14, s1: 0.08, a: 0.9, r: 0.55, g: 0.7, b: 0.25, drag: 1.2, wind: 0.5 });
          }
        }
      } else if (h.body.rotation.y) h.body.rotation.y = 0;
    }
    // Kühe: Schmuck beim Almabtrieb, eingefallene Flanken bei Hunger
    for (const c of S.cows) {
      const q = Gfx.cowObj(c.id); if (!q) continue;
      if (c.abtrieb && !q.jahrKranz) { q.jahrKranz = crown(); q.head.add(q.jahrKranz); }
      if (q.jahrKranz) q.jahrKranz.visible = !!c.abtrieb;
      const thin = 1 - 0.24 * clamp(c.hunger || 0, 0, 1);
      if (q.body.scale.x !== thin) q.body.scale.x = thin;
    }
  });

  // --------------------------------- Klänge ----------------------------------
  Sound.FX.sense = (k = 1) => {
    const { noise, now } = Sound.kit, t = now();
    noise(t, 0.34, 'bandpass', 2600, 1.2, 0.16 * k, undefined, { to: 5200, a: 0.12 });
    noise(t + 0.42, 0.12, 'highpass', 4200, 0.7, 0.05 * k);
  };
  Bus.on('jahr:abtrieb', () => { for (let i = 0; i < 4; i++) setTimeout(() => Sound.play('bell', 0.8, 480 + i * 90), i * 260); });
  Bus.on('jahr:auftrieb', () => { for (let i = 0; i < 3; i++) setTimeout(() => Sound.play('bell', 0.7, 560 + i * 80), i * 300); });
  Bus.on('cow:died', (c, why) => { if (why === 'hunger') Sound.playAt('moo', c.x, c.z, 200); });

  // --------------------------------- Symbol ----------------------------------
  Icons.D.heu = g => {
    const gr = g.createRadialGradient(26, 26, 4, 32, 40, 30); gr.addColorStop(0, '#f6e39a'); gr.addColorStop(0.6, '#d9b54e'); gr.addColorStop(1, '#9a7420');
    g.fillStyle = gr; g.beginPath(); g.moveTo(5, 54); g.quadraticCurveTo(8, 16, 32, 12); g.quadraticCurveTo(56, 16, 59, 54); g.closePath(); g.fill();
    g.strokeStyle = '#7a5a14'; g.lineWidth = 2; g.stroke();
    g.strokeStyle = 'rgba(122,90,20,.7)'; g.lineWidth = 1.5;
    for (const [x0, y0, x1, y1] of [[14, 50, 22, 26], [24, 52, 28, 22], [34, 52, 36, 20], [44, 52, 42, 26], [52, 50, 48, 32], [10, 44, 4, 36], [54, 44, 61, 37], [30, 14, 26, 6], [36, 14, 41, 7]]) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
    g.strokeStyle = '#8a5a2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(8, 40); g.quadraticCurveTo(32, 48, 56, 40); g.stroke();
  };

  // ------------------------------- Infofenster --------------------------------
  const ic = UI.ic;
  const chain = (type, fn) => { const prev = UI.ext.info[type]; UI.ext.info[type] = (b, S) => (prev ? prev(b, S) || '' : '') + (fn(b, S) || ''); };
  const hhmm = t => `${String(Math.floor(t)).padStart(2, '0')}:${String(Math.round((t % 1) * 60)).padStart(2, '0')}`;
  const span = h => h >= 36 ? `etwa ${Math.round(h / 24)} Tagen` : h >= 20 ? 'etwa einem Tag' : h >= 1.5 ? `etwa ${Math.round(h)} Std.` : 'einer Stunde';
  const days = d => d === Infinity ? '' : d < 0.4 ? 'weniger als einen halben Tag' : d < 1.5 ? 'etwa einen Tag' : `etwa ${Math.round(d)} Tage`;
  const hayInfo = (b, S) => {
    if (!Y.active()) return '';
    const h = Y.hay(), w = b.worker && Sim.getA(b.worker), mow = b.mow !== false, win = S.season === 'winter';
    let s = `<div class="row"><span>${ic('heu')} Heu</span><b>${Math.floor(h.n)} / ${h.cap}</b></div><div class="row">${UI.bar(h.cap ? h.n / h.cap * 100 : 0, h.cows && h.n < h.winterNeed ? 'low' : '')}</div>`;
    s += `<div class="row"><span>Mahd</span><div class="seg"><button class="${mow ? 'on' : ''}" data-act="jahrmow1">An</button><button class="${mow ? '' : 'on'}" data-act="jahrmow0">Aus</button></div></div>`;
    s += w ? `<div class="row"><span>${BUILDINGS[b.type].hand}</span><b>${esc(w.name)}</b></div><div class="status">${esc(w.status)}</div>`
      : `<div class="status">${!mow ? 'Die Mahd ruht – hier wird kein Knecht gebraucht.' : win ? 'Im Winter ruht die Mahd.' : 'Kein Knecht frei – gemäht wird erst, wenn alle anderen Stellen besetzt sind.'}</div>`;
    if (h.cows) s += `<div class="row"><span>Winterbedarf (${h.cows} ${h.cows === 1 ? 'Kuh' : 'Kühe'})</span><b class="${h.n < h.winterNeed ? 'bad' : ''}">${Math.ceil(h.winterNeed)} Heu</b></div>`;
    if (h.cows && win) s += `<div class="status${h.days < 1 ? ' bad' : ''}">${h.n >= 1 ? `Das Heu reicht noch ${days(h.days)}.` : 'Kein Heu mehr – die Kühe hungern!'}</div>`;
    return s + `<div class="hint">Von Frühling bis Herbst wird bei trockenem Wetter gemäht. Im Winter stehen die Kühe im Stall und fressen ${BALANCE.jahr.hayPerCowDay} Heu je Tier und Tag – ohne Heu keine Milch, und nach etwa ${BALANCE.jahr.starveDays} Tagen verenden sie.</div>`;
  };
  chain('heustadel', hayInfo); chain('heuschober', hayInfo);
  UI.ext.act.jahrmow1 = sel => Y.setMow(sel.ref.id, true);
  UI.ext.act.jahrmow0 = sel => Y.setMow(sel.ref.id, false);
  chain('stall', (b, S) => {
    if (!Y.active()) return '';
    const h = Y.hay(), mine = S.cows.filter(c => c.stall === b.id), tal = Y.inValley(), trek = S.cows.filter(c => c.abtrieb).length;
    let s = '';
    if (S.season === 'winter' && mine.length) {
      const hungry = mine.filter(c => c.hunger > 0);
      s += `<div class="status${h.n < 1 ? ' bad' : ''}">Winter: Die Kühe stehen im Stall und fressen Heu. ${h.n >= 1 ? `${ic('heu')} ${Math.floor(h.n)} – reicht noch ${days(h.days)}.` : 'Der Stadel ist leer!'}</div>`;
      if (hungry.length) s += `<div class="status bad">${hungry.length === 1 ? hungry[0].name + ' hungert' : hungry.length + ' Kühe hungern'}${hungry.some(c => c.hunger >= 0.5) ? ' und magert ab – ohne Heu verendet das Vieh bald!' : ' und geben keine Milch.'}</div>` +
        hungry.map(c => `<div class="row sm"><span>${esc(c.name)}: Hunger</span>${UI.bar(c.hunger * 100, 'low')}</div>`).join('');
    }
    if (trek) s += `<div class="status">Almabtrieb: ${trek} ${trek === 1 ? 'Kuh ist' : 'Kühe sind'} unterwegs ins Tal.</div>`;
    if (tal.length) s += `<div class="row"><span>Im Tal über den Winter</span><b>${tal.length} ${tal.length === 1 ? 'Kuh' : 'Kühe'}</b></div>` +
      (S.season === 'winter' ? '<div class="hint">Im Frühling, wenn der Saumpfad frei ist, kommen sie von selbst zurück.</div>' : '<button class="btn wide" data-act="jahrauftrieb">Almauftrieb: Kühe heraufholen</button>');
    if (S.season === 'herbst' && !trek && S.cows.length) {
      const block = Y.abtriebBlock();
      s += `<button class="btn wide" data-act="jahrabtrieb" ${block ? 'disabled' : ''} title="${block}">Almabtrieb: alle Kühe ins Tal geben (${UI.ic('taler')} ${Y.abtriebCost()})</button>
        <div class="hint">Für den Winter brauchen deine ${h.cows} Kühe etwa ${Math.ceil(h.winterNeed)} ${ic('heu')} Heu (im Stadel: ${Math.floor(h.n)}). Im Tal kosten sie nichts, geben aber auch keine Milch – im Frühling kehren sie zurück.</div>`;
    }
    return s;
  });
  UI.ext.act.jahrabtrieb = () => {
    const h = Y.hay();
    UI.confirm('Almabtrieb', `Alle ${h.cows} Kühe ziehen geschmückt ins Tal und überwintern dort. Der Talbauer verlangt ${Y.abtriebCost()} Taler Kostgeld (${BALANCE.jahr.abtriebCost} je Kuh). Bis zum Frühling gibt es keine Milch – dafür brauchst du kein Heu.`, 'Ins Tal treiben', () => { if (!Y.abtrieb()) Sound.play('error'); UI.refresh(); });
  };
  UI.ext.act.jahrauftrieb = () => { if (!Y.auftrieb()) Sound.play('error'); };
  const PRICE_HINT = { fruehling: 'Nach dem Winter zahlt der Händler mehr für Käse.', herbst: 'Im Herbst sind Proviant und Mehl beim Händler teurer; Sirup bringt mehr.' };
  chain('almhaus', (b, S) => {
    if (!Y.active()) return '';
    const sun = Y.sun(), list = Y.spoilage();
    let s = `<div class="row"><span>Tagwerk im ${SEASONS[S.season].name}</span><b>${hhmm(sun[0])} – ${hhmm(sun[1])} Uhr</b></div>`;
    const bald = list.filter(e => e.left <= 12);   // was heute noch verdirbt, steht immer da; die ganze Liste klappt auf
    s += bald.map(e => `<div class="row sm"><span>${ic(e.res)} ${RES[e.res].name}</span><b class="bad">${e.left <= 0 ? 'verdirbt gerade!' : 'verdirbt in ' + span(e.left)}</b></div>`).join('');
    s += UI.seiten.klapp('verderb', `Verderbliches im Vorrat <small>${list.length} ${list.length === 1 ? 'Ware' : 'Waren'}</small>`, list.map(e => `<div class="row sm"><span>${ic(e.res)} ${RES[e.res].name}</span><b class="${e.left <= 0 ? 'bad' : ''}">${e.left <= 0 ? 'verdirbt gerade!' : 'verdirbt in ' + span(e.left)}</b></div>`).join(''));
    s += `<div class="hint">Frisches verdirbt: Milch nach etwa einem Tag, Eier, Fisch und Wild nach zwei bis drei Tagen${S.season === 'winter' ? ' – in der Winterkälte hält alles dreimal so lang' : ''}. Käse, Sirup, Proviant und Mehl halten. ${PRICE_HINT[S.season] || ''}</div>`;
    return UI.seite('jahr', s);
  });
  const HOLLER = { fruehling: 'Der Holunder blüht – gute Ernte.', sommer: 'Hochsommer: Die Blüte ist vorbei, die Beeren sind noch grün – die Sträucher geben wenig her.', herbst: 'Die Beeren sind reif – beste Erntezeit.', winter: 'Im Winter wächst nichts nach.' };
  chain('sudhuette', (b, S) => Y.active() ? `<div class="hint">${HOLLER[S.season]}</div>` : '');

  // ------------------------- Tagwerk-Anzeige neben der Uhr ----------------------
  let sunEl = null, sunTxt = '', sunT = 0;
  Gfx.hooks.update.push((S, dt) => {
    sunT -= dt; if (sunT > 0) return; sunT = 0.5;
    if (!sunEl) {
      const clock = document.querySelector('#clock'); if (!clock) return;
      sunEl = document.createElement('small'); sunEl.id = 'jahr-sun'; sunEl.style.whiteSpace = 'nowrap'; sunEl.title = 'Tagwerk: von früh bis Feierabend – im Sommer lang, im Winter kurz';
      clock.appendChild(sunEl);
    }
    const txt = S.jahr && Y.active() && S.mode !== 'menu' ? `☀ ${hhmm(Y.sun()[0])}–${hhmm(Y.sun()[1])}` : '';
    if (txt !== sunTxt) { sunTxt = txt; sunEl.textContent = txt; sunEl.style.display = txt ? '' : 'none'; }
  });
})();
