// ---------------------------------------------------------------------------
// SPIELABLAUF: Start, Hauptmenü, Eingabe (Maus, Tastatur, Touch), Bauen,
// Speichern/Laden, Spielgeschwindigkeit, Abschluss-Sequenz, Hauptschleife
// ---------------------------------------------------------------------------
const Game = (() => {
  const LS = { backup: 'almsim.save.backup', save: 'almsim.save.v1', settings: 'almsim.settings.v1', progress: 'almsim.progress.v1' };
  const canvas = document.getElementById('view'), Cam = Gfx.Cam;
  let state = 'boot', speed = 1, lastSpeed = 1, placing = null, saveT = 30, clockTween = null, audioStarted = false;
  // Handy und Tablet starten auf „Mittel“ (Bildzeit und Texturspeicher); eine gespeicherte Wahl geht vor
  let settings = { quality: IS_TOUCH && matchMedia('(pointer: coarse)').matches ? 'medium' : 'high', master: 0.8, music: 0.6, sfx: 0.8, auto: true }, progress = { tutorialDone: false, done: {} };
  // Absicherung: simBad = Sim.update hat geworfen (kein automatisches Speichern mehr über den guten Stand), simErr = Würfe in Folge, simHalt = angehalten
  let simBad = false, simErr = 0, simHalt = false, guardTold = 0;
  const ALL = new URLSearchParams(location.search).has('alle') || new URLSearchParams(location.search).has('dev');   // ?alle schaltet zum Testen alle vorhandenen Missionen frei
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* egal */ } } };
  const hasSave = () => { try { return !!localStorage.getItem(LS.save); } catch (e) { return false; } };

  // -------------------------------- Start ----------------------------------
  async function boot() {
    const fill = document.getElementById('boot-fill'), text = document.getElementById('boot-text');
    const step = async (p, t) => { fill.style.width = p + '%'; text.textContent = t; await new Promise(r => setTimeout(r, 40)); };
    Object.assign(settings, store.get(LS.settings) || {}); Object.assign(progress, store.get(LS.progress) || {}); if (!progress.done) progress.done = {}; if (progress.tutorialDone) progress.done.tutorial = true;
    const q = new URLSearchParams(location.search).get('q'); if (QUALITY[q]) settings.quality = q;
    await step(10, 'Berge werden aufgefaltet …');
    Gfx.init(canvas);
    await step(55, 'Wälder wachsen, Gras sprießt …');
    Gfx.resize(innerWidth, innerHeight); Gfx.setQuality(settings.quality);
    await step(75, 'Hütten werden gezimmert …');
    UI.init(); bindInput(); bindBus();
    for (const k in settings) Bus.emit('settings', k, settings[k]);   // Module erfahren ihre gespeicherten Schalter (UI.ext.settings)
    Sound.setVolume(settings);
    await step(90, 'Die Kühe werden aufgetrieben …');
    startMenu(true);
    requestAnimationFrame(frame);
    await step(100, 'Griaß di auf der Alm!');
    const b = document.getElementById('boot'); b.style.opacity = 0; b.style.pointerEvents = 'none'; setTimeout(() => b.remove(), 950);
  }
  function startAudio() { if (audioStarted) { Sound.init(); return; } audioStarted = true; Sound.init(); Sound.setVolume(settings); Sound.setMusic(true); }
  function startMenu(first, after) {
    const go = () => {
      Tutorial.stop(); UI.reset(); cancelPlacing(); UI.cinematic(false); simBad = simHalt = false; simErr = 0; guardTold = 0;
      Sim.newGame(MISSIONS.menu);
      Cam.cine = null; Cam.orbit = { speed: 0.035, pitch: 0.2 }; Cam.set({ x: 6, z: -8, dist: 78, az: 0.9, tilt: 0 }, true); Cam.lift = Cam.tlift = 15;
      UI.showMenu(hasSave(), progress, ALL); state = 'menu'; speed = 1; Cam.tfade = 1;
      if (after) after();
    };
    if (first) { Cam.fade = 0; go(); } else transition(go);
  }
  function transition(fn) { Cam.tfade = 0; setTimeout(() => { fn(); Cam.tfade = 1; }, 650); }
  // Neue Endlosspiele beginnen mit schönem Wetter; ohne Frist bliebe es für immer dabei (weder Regen noch Gewitter). Hilft auch älteren Spielständen.
  function wetterUhr() { const S = Sim.S, w = S.weather; if (S.mode === 'endless' && !w.then && w.t > 1e6) w.t = 200; }
  function enterGame() { wetterUhr(); simBad = simHalt = false; simErr = 0; guardTold = 0; Cam.orbit = null; Cam.cine = null; Cam.lift = Cam.tlift = 0; UI.hideMenu(); UI.showHUD(true); state = 'game'; speed = 1; saveT = 30; UI.setBuildList(Sim.S.unlocked); }
  const startTutorial = () => startMission('tutorial');
  function startMission(id, opt) {
    let m = MISSIONS[id]; if (!m || id === 'menu') return;
    if (opt) m = Object.assign({}, m, opt);   // z. B. gewählte Jahreszeit im Endlosspiel
    transition(() => {
      UI.reset();
      Sim.newGame(m); Cam.orbit = null; Cam.set(Object.assign({ tilt: 0 }, m.start.camera), true);
      if (Sim.S.mode === 'endless') unlockAll(Sim.S);
      enterGame();
      if (m.steps.length) Tutorial.start(m);
      else UI.toast('Endlosspiel: Die Alm gehört dir. Die Jahreszeiten ziehen durchs Land, alle drei Tage ist Markttag – nur im Winter nicht.', 'good');
    });
  }
  // onFail (Import aus Datei): eigener Umgang mit einem nicht ladbaren Stand statt des Beiseitelegens
  function continueGame(onFail) {
    const d = store.get(LS.save); if (!d || !d.sim) { UI.toast('Kein Spielstand gefunden.'); return; }
    transition(() => {
      UI.reset();
      try { Sim.load(d.sim); } catch (e) {
        if (onFail) { onFail(e); return; }
        // Nicht übernehmbarer Stand: beiseitelegen statt bei jedem Start erneut daran zu scheitern
        // (als Dialog im Hauptmenü, der bleibt, bis er bestätigt ist – eine Meldung ginge beim Wechsel ins Menü sofort wieder verloren)
        store.set(LS.backup, d); store.del(LS.save);
        startMenu(false, () => UI.notice('Spielstand nicht ladbar', `Der gespeicherte Spielstand passt nicht zu dieser Version (${e.message}). Er wurde beiseitegelegt und nicht gelöscht – bitte beginne ein neues Spiel.`));
        return;
      }
      Cam.orbit = null; Cam.set(Object.assign({ tilt: 0 }, d.cam), true); enterGame();
      if (Sim.S.mode === 'tutorial' && MISSIONS[Sim.S.mission]) Tutorial.start(MISSIONS[Sim.S.mission]);
      UI.toast('Spielstand geladen.');
    });
  }
  function save(manual) {
    if (state !== 'game' || !Sim.S || Sim.S.mode === 'menu') return;
    // Nach einem Fehler in der Simulation bleibt der Stand von vor dem Fehler erhalten: gespeichert wird dann nur noch auf ausdrücklichen Wunsch
    if (simBad && !manual) return;
    const ok = store.set(LS.save, { v: Sim.SAVE_VERSION, at: Date.now(), sim: Sim.S, cam: { x: Cam.tx, z: Cam.tz, dist: Cam.tdist, az: Cam.taz } });
    if (manual) UI.toast(ok ? 'Spiel gespeichert.' : 'Speichern nicht möglich (Browserspeicher gesperrt).', ok ? 'good' : 'warn');
  }

  // --------------------------- Stand als Datei -----------------------------
  // Offline-Kopie: Spielstand, gemeisterte Missionen und der Fortschritt der Kampagne V in einer Datei (Format: 2l_stand.js)
  const KRISE_KEY = 'almsim.krise.v1';
  function exportSave() {
    if (state === 'game') save();   // den laufenden Stand zuerst festhalten
    const sv = store.get(LS.save), text = Sim.stand.pack({ save: sv && sv.sim ? sv : null, progress, krise: store.get(KRISE_KEY), version: typeof VERSION !== 'undefined' ? VERSION : '' });
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a');
      a.href = url; a.download = Sim.stand.name(sv); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      UI.toast(sv ? 'Spielstand als Datei gesichert.' : 'Fortschritt als Datei gesichert (kein laufender Spielstand).', 'good');
    } catch (e) { UI.toast('Sichern als Datei ist in diesem Browser nicht möglich.', 'warn'); }
    return text;
  }
  // Übernimmt den Inhalt einer Datei: erst prüfen, dann nachfragen, dann laden – scheitert das Laden, bleibt alles beim Alten
  function importSave(text) {
    const r = Sim.stand.unpack(text);
    if (!r.ok) { UI.notice('Datei nicht ladbar', r.why + ' Dein Spielstand im Browser ist unverändert.'); return false; }
    if (state === 'game') save();   // die Sicherung des ersetzten Stands soll der Stand von jetzt sein, nicht der von der letzten Minute
    const d = r.data, prev = store.get(LS.save), prevProg = JSON.parse(JSON.stringify(progress)), prevKrise = store.get(KRISE_KEY);
    const takeProgress = () => {
      for (const k in d.progress.done) progress.done[k] = true; if (d.progress.tutorialDone) { progress.tutorialDone = true; progress.done.tutorial = true; }
      store.set(LS.progress, progress); if (d.krise) store.set(KRISE_KEY, d.krise);
    };
    const go = () => {
      if (!d.save) { takeProgress(); UI.toast('Fortschritt aus der Datei übernommen.', 'good'); if (state === 'menu') startMenu(); return; }
      if (prev) store.set(LS.backup, prev);   // der bisherige Stand bleibt als Sicherung liegen
      if (!store.set(LS.save, d.save)) { UI.notice('Datei nicht ladbar', 'Der Browserspeicher ist gesperrt oder voll. Dein Spielstand ist unverändert.'); return; }
      takeProgress(); Tutorial.stop(); cancelPlacing(); UI.closeModal();
      continueGame(e => {
        // zurück auf den Stand von vorher: Spielstand, Fortschritt, Kampagne V
        if (prev) store.set(LS.save, prev); else store.del(LS.save);
        progress = prevProg; store.set(LS.progress, progress); if (prevKrise) store.set(KRISE_KEY, prevKrise); else store.del(KRISE_KEY);
        startMenu(false, () => UI.notice('Datei nicht ladbar', `Der Spielstand aus der Datei passt nicht zu dieser Version (${e.message}). Dein bisheriger Spielstand ist unverändert.`));
      });
    };
    const S = d.save && d.save.sim, was = S ? `${S.mode === 'endless' ? 'Endlosspiel' : 'Mission „' + ((MISSIONS[S.mission] || {}).title || S.mission) + '“'}, Tag ${Math.floor(S.day) || 1}` : 'nur Fortschritt';
    if (d.save && (prev || state === 'game')) UI.confirm('Spielstand aus Datei laden?', `In der Datei: ${esc(was)}. Dein jetziger Spielstand wird ersetzt (er bleibt als Sicherung im Browser liegen).`, 'Laden', go); else go();
    return true;
  }
  // Dateiauswahl öffnen; gelesen wird nur lokal im Browser
  function pickSave() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.style.display = 'none';
    inp.onchange = () => { const f = inp.files && inp.files[0]; inp.remove(); if (f) readSaveFile(f); };
    document.body.appendChild(inp); inp.click();
  }
  function readSaveFile(f) {
    if (f.size > Sim.stand.MAX) { UI.notice('Datei nicht ladbar', 'Die Datei ist zu groß für einen Spielstand. Dein Spielstand im Browser ist unverändert.'); return; }
    const rd = new FileReader(); rd.onload = () => importSave(String(rd.result || '')); rd.onerror = () => UI.notice('Datei nicht ladbar', 'Die Datei ließ sich nicht lesen.'); rd.readAsText(f);
  }

  // --------------------------- Abschluss-Sequenz ---------------------------
  let outroT = [];   // Klänge, die im Abspann noch kommen
  function skipOutro() { if (state !== 'cine' || !Cam.cine) return; Cam.cine.t = Cam.cine.dur; outroT.forEach(clearTimeout); outroT = []; }   // springt ans Ende der Fahrt, das nächste Bild zeigt den Sieg
  function outro(fast) {   // fast === true (Entwicklermenü): ohne Kamerafahrt gleich zum Sieg-Bildschirm
    state = 'cine'; cancelPlacing(); UI.select(null); UI.cinematic(true, fast === true ? null : skipOutro); speed = 1;
    const S = Sim.S; S.celebrate = true; Sim.setWeather('clear'); S.frozenClock = true;
    const fwd = ((20.2 - S.clock) % 24 + 24) % 24; clockTween = { to: 20.2, dir: fwd <= 15 ? 1 : -1 };
    const M = MISSIONS[S.mission] || MISSIONS.tutorial;
    progress.done[M.id] = true; if (M.id === 'tutorial') progress.tutorialDone = true; store.set(LS.progress, progress);
    let cx = 0, cz = 0, n = 0; for (const b of S.buildings) { cx += b.x; cz += b.z; n++; } cx /= n; cz /= n;
    const a = Cam.az;
    Cam.cine = { t: 0, dur: fast === true ? 0.4 : 34, keys: [
      { x: Cam.x, z: Cam.z, dist: Cam.dist, az: a, pitch: Cam.pitch },
      { x: cx - 6, z: cz + 8, dist: 30, az: a + 0.9, pitch: 0.2 },
      { x: cx + 10, z: cz - 6, dist: 40, az: a + 2.0, pitch: 0.16 },
      { x: cx + 4, z: cz + 2, dist: 58, az: a + 3.2, pitch: 0.2 },
      { x: cx, z: cz, dist: 84, az: a + 4.3, pitch: 0.24 },
      { x: cx, z: cz - 4, dist: 118, az: a + 5.0, pitch: 0.3 },
    ], onDone: () => {
      UI.cinematic(true); Cam.orbit = { speed: 0.03, pitch: 0.3 }; Cam.taz = Cam.az;
      const n = nextMission(M.id);
      UI.victory(M.victory, M.victory.stats ? M.victory.stats(S) : [['bergkaese', Sim.stat('sold.bergkaese'), 'Laibe Bergkäse verkauft'], ['sirup', Sim.stat('sold.sirup'), 'Flaschen Sirup verkauft'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse'], ['pop', S.day, 'Tage auf der Alm']], n && n.title);
    } };
    Cam.dofBoost = 0.12; Cam.tlift = 7;
    setTimeout(() => Sound.play('fanfare'), 600); if (fast === true) return; outroT = [setTimeout(() => Sound.play('yodel'), 5200), setTimeout(() => Sound.play('chapel'), 14000)];
  }
  // Die auf id folgende, bereits vorhandene Mission derselben Kampagne
  function nextMission(id) {
    for (let k = 0; k < CAMPAIGNS.length; k++) {
      const c = CAMPAIGNS[k], i = c.missions.findIndex(m => m.id === id); if (i < 0) continue;
      // nach der letzten Mission geht es mit der ersten der nächsten Kampagne weiter, sofern es sie schon gibt
      const n = c.missions[i + 1] || (CAMPAIGNS[k + 1] && CAMPAIGNS[k + 1].missions[0]);
      return n && n.id && MISSIONS[n.id] ? n : null;
    }
    return null;
  }
  // Im Endlosspiel steht alles Baubare zur Verfügung
  const unlockAll = () => Sim.unlockAll();
  function afterVictory(choice) {
    const S = Sim.S; S.celebrate = false; S.frozenClock = false; Cam.dofBoost = 0; clockTween = null;
    if (choice === 'next') {
      const n = nextMission(S.mission); UI.cinematic(false); store.del(LS.save); Tutorial.stop();
      if (n) startMission(n.id); else startMenu();
    } else if (choice === 'endless') {
      Sim.goEndless(); unlockAll(S); if (S.trader) S.trader.t = 120; Sim.setWeather('clear', 200);
      Cam.orbit = null; Cam.tlift = 0; Cam.set({ dist: 70, tilt: 0 }); UI.cinematic(false); state = 'game'; Tutorial.stop(); UI.setBuildList(S.unlocked);
      UI.toast('Endlosspiel: Die Alm gehört dir. Die Jahreszeiten ziehen durchs Land, alle drei Tage ist Markttag – nur im Winter nicht.', 'good'); save();
    } else { Sim.goEndless(); unlockAll(S); state = 'game'; save(); startMenu(); }
  }

  // --------------------------------- Bauen ---------------------------------
  function startPlacing(type) {
    if (state !== 'game') return;
    if (placing && placing.type === type) { cancelPlacing(); return; }
    UI.select(null);
    placing = { type, rot: 0, x: snapP(type, Cam.x), z: snapP(type, Cam.z), ok: false, why: '', touched: !IS_TOUCH };
    updateGhost(); UI.setPlacing(type, placing.why, placing.note);
  }
  const snapP = (type, v) => BUILDINGS[type].grid ? Sim.X.snap(v) : Math.round(v);   // Rasterbauten (Palisade) rasten in der Gitterzelle ein
  function cancelPlacing() { if (!placing) return; placing = null; Gfx.setGhost(null); if (Sim.S) UI.setPlacing(null); }
  function updateGhost() {
    const p = placing, r = Sim.canPlace(p.type, p.x, p.z, p.rot), aff = Sim.canAfford(p.type);
    p.ok = r.ok && aff; const why = !aff ? 'Zu wenig Bretter' : r.why, note = p.ok && r.note ? r.note : '';   // note: Hinweis ohne Verbot (z. B. Bauplatz im Wald)
    if (why !== p.why || note !== (p.note || '')) { p.why = why; p.note = note; UI.setPlacing(p.type, why, note); }
    Gfx.setGhost(p.type, p.x, p.z, p.rot, p.ok);
  }
  function movePlacing(sx, sy) { const g = Gfx.groundAt(sx, sy); if (g && placing) { placing.x = snapP(placing.type, g.x); placing.z = snapP(placing.type, g.z); placing.touched = true; updateGhost(); } }
  function confirmPlacing(keep) {
    const p = placing; if (!p) return;
    updateGhost();
    if (!p.ok) { Sound.play('error'); UI.toast(p.why || 'Hier kann nicht gebaut werden.', 'warn'); return; }
    const b = Sim.place(p.type, p.x, p.z, p.rot);
    if (BUILDINGS[p.type].line) keep = true;   // Wandstücke setzt man in Serie
    if (b) { if (!keep || !Sim.canAfford(p.type)) cancelPlacing(); else updateGhost(); }
  }

  // -------------------------------- Eingabe --------------------------------
  const keys = new Set(), ptrs = new Map();
  let drag = null, pinch = null, panAcc = 0, zoomAcc = 0, rotAcc = 0;
  const flag = (k) => { if (Sim.S && state === 'game') Sim.S.flags[k] = true; };
  function panBy(dx, dy) {
    const k = Cam.dist * 2 * Math.tan(19 * Math.PI / 180) / innerHeight, c = Math.cos(Cam.az), s = Math.sin(Cam.az), f = 1 / Math.max(0.35, Math.sin(Cam.pitch));
    Cam.tx += (-c * dx - s * dy * f) * k; Cam.tz += (s * dx - c * dy * f) * k;
    panAcc += Math.abs(dx) + Math.abs(dy); if (panAcc > 160) flag('camPan');
  }
  function rotBy(d, tilt) { Cam.taz += d; Cam.ttilt += tilt || 0; rotAcc += Math.abs(d); if (rotAcc > (IS_TOUCH ? 0.2 : 0.5)) flag('camRot'); }
  function zoomBy(f) { Cam.tdist *= f; zoomAcc += Math.abs(Math.log(f)); if (zoomAcc > (IS_TOUCH ? 0.25 : 0.45)) flag('camZoom'); }
  // Erweiterungspunkte: click(sx, sy, hit, touch) → true, wenn der Klick verarbeitet ist; rclick(sx, sy) → true, wenn der Rechtsklick
  // (ohne Ziehen) ein Befehl war; drag(pointerdown-Ereignis) → { move(x, y), end(x, y), cancel() }, wenn das Modul das Ziehen übernimmt
  const HOOKS = { click: [], rclick: [], drag: [] };
  function onClick(sx, sy, touch) {
    if (!placing && HOOKS.click.length) { const h = Gfx.pick(sx, sy); if (HOOKS.click.some(f => f(sx, sy, h, touch))) return; }
    if (placing) { if (touch) movePlacing(sx, sy); else { movePlacing(sx, sy); confirmPlacing(keys.has('shift')); } return; }
    const hit = Gfx.pick(sx, sy);
    if (!hit) { UI.select(null); return; }
    Sound.play('click');
    if (hit.kind === 'trader' && hit.ref.state === 'waiting') { UI.select(null); UI.openTrade(); return; }
    if (hit.kind === 'cow') Sound.play('moo', 0.5);
    UI.select(hit);
  }
  function bindInput() {
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => {
      startAudio(); canvas.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
      if (state !== 'game') return;
      if (ptrs.size === 1) { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, btn: e.button, moved: false, touch: e.pointerType === 'touch', own: null }; if (!placing || BUILDINGS[placing.type].line) for (const f of HOOKS.drag) if ((drag.own = f(e))) break; }   // Linienbauten (Palisade) lassen sich ziehen
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; if (drag) { drag.moved = true; if (drag.own) { drag.own.cancel(); drag.own = null; } } }
    });
    canvas.addEventListener('pointermove', e => {
      const p = ptrs.get(e.pointerId);
      if (state !== 'game') return;
      if (!p) { if (e.pointerType === 'mouse') { if (placing) movePlacing(e.clientX, e.clientY); else { const h = Gfx.pick(e.clientX, e.clientY); Gfx.setHover(h); canvas.style.cursor = h ? 'pointer' : 'default'; } } return; }
      p.x = e.clientX; p.y = e.clientY;
      if (ptrs.size === 2 && pinch) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), an = Math.atan2(b.y - a.y, b.x - a.x), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        if (pinch.d > 10 && d > 10) zoomBy(pinch.d / d);
        let da = an - pinch.a; if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU; rotBy(-da);
        panBy(cx - pinch.cx, cy - pinch.cy);
        pinch = { d, a: an, cx, cy };
      } else if (drag && ptrs.size === 1) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > (drag.touch ? 10 : 5)) drag.moved = true;
        if (drag.moved) { if (drag.own) drag.own.move(e.clientX, e.clientY); else if (drag.btn === 0) panBy(dx, dy); else rotBy(-dx * 0.006, dy * 0.004); }
        drag.x = e.clientX; drag.y = e.clientY;
      }
    });
    const up = e => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId); pinch = null;
      if (state === 'game' && drag && ptrs.size === 0) {
        if (!drag.moved) { if (drag.btn === 0) onClick(e.clientX, e.clientY, drag.touch); else if (drag.btn === 2) { if (placing) cancelPlacing(); else if (!HOOKS.rclick.some(f => f(e.clientX, e.clientY))) UI.select(null); } }
        else if (drag.own && e.type === 'pointerup') { drag.own.end(e.clientX, e.clientY); drag.own = null; }
      }
      if (drag && drag.own && (ptrs.size === 0 || state !== 'game')) { drag.own.cancel(); drag.own = null; }
      if (ptrs.size === 0) drag = null; else if (drag) drag.moved = true;
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => { e.preventDefault(); if (state === 'game') zoomBy(Math.exp(clamp(e.deltaY, -240, 240) * 0.0016)); }, { passive: false });
    window.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase(); keys.add(k); startAudio();
      if (state === 'cine' && Cam.cine && (k === 'escape' || k === ' ' || k === 'enter')) { e.preventDefault(); if (!e.repeat) skipOutro(); return; }
      if (k === ' ') { e.preventDefault(); if (UI.dialogOpen()) UI.nextDialog(); else if (state === 'game' && !UI.modal) setSpeed(speed ? 0 : (lastSpeed || 1)); }
      if (k === 'enter' && UI.dialogOpen()) UI.nextDialog();
      if (state !== 'game') return;
      if (k === 'escape') { if (UI.modal) { if (!(UI.modal === 'victory' || (UI.modal === 'defeat' && Sim.S.tut && Sim.S.tut.lost))) UI.closeModal(); }   /* Sieg und Niederlage verlangen eine Entscheidung */ else if (placing) cancelPlacing(); else if (UI.selection) UI.select(null); else UI.openPause(); }
      if (UI.modal) return;
      if (k === '1' || k === '2' || k === '3') setSpeed(+k);
      if (k === 'r' && placing) { placing.rot = (placing.rot + 1) % 4; updateGhost(); Sound.play('click'); }
      if (k === 'b' && Sim.S.unlocked.length && !placing) startPlacing(BUILD_ORDER.find(t => Sim.S.unlocked.includes(t)));
      if (k === 'f' && !e.ctrlKey && !e.metaKey) toggleFullscreen();
      if (k === 'f5' || (k === 's' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); save(true); }
    });
    window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { keys.clear(); });
    if (!fsEl.requestFullscreen && !fsEl.webkitRequestFullscreen) document.body.classList.add('fs-none');
    window.addEventListener('orientationchange', () => setTimeout(() => window.dispatchEvent(new Event('resize')), 300));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => window.dispatchEvent(new Event('resize')));
    document.addEventListener('gesturestart', e => e.preventDefault());
    // Zoomgeste auf dem Trackpad (kommt als Rad mit ctrlKey): Über Menü und Fenstern vergrößerte sie sonst die ganze Seite, Titel und Karten ragten aus dem Bild.
    // Ist die Seite doch einmal vergrößert, bleibt der Weg zurück offen. Strg/⌘ und +/− gehen weiterhin.
    window.addEventListener('wheel', e => { if (e.ctrlKey && !(e.deltaY > 0 && window.visualViewport && window.visualViewport.scale > 1.01)) e.preventDefault(); }, { passive: false, capture: true });
    const layout = () => { Gfx.resize(innerWidth, innerHeight); const tb = document.getElementById('topbar'); document.documentElement.style.setProperty('--top', ((tb && tb.offsetHeight) || 50) + 16 + 'px'); };
    window.addEventListener('resize', layout); setInterval(layout.bind(null), 1500);
    // touchend/click/pointerup sind auf Mobilgeräten die Gesten, die Ton freigeben – pointerdown allein reicht dort nicht
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click']) window.addEventListener(ev, startAudio, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && audioStarted) Sound.init(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
    window.addEventListener('beforeunload', () => save());
  }
  function keyControls(dt) {
    if (state !== 'game' || UI.modal) return;
    let dx = 0, dy = 0;
    if (keys.has('a') || keys.has('arrowleft')) dx += 1; if (keys.has('d') || keys.has('arrowright')) dx -= 1;
    if (keys.has('w') || keys.has('arrowup')) dy += 1; if (keys.has('s') || keys.has('arrowdown')) dy -= 1;
    if (dx || dy) panBy(dx * dt * 900, dy * dt * 700);
    if (keys.has('q')) rotBy(dt * 1.6); if (keys.has('e')) rotBy(-dt * 1.6);
    if (keys.has('+') || keys.has('=')) zoomBy(Math.exp(-dt * 1.4)); if (keys.has('-')) zoomBy(Math.exp(dt * 1.4));
  }
  function setSpeed(s) { if (s) lastSpeed = s; speed = s; Sound.play('click'); }

  // Vollbild: Standard-API, auf iPad-Safari mit webkit-Präfix; iPhone-Safari kennt keines (Knopf wird dort ausgeblendet)
  const fsEl = document.documentElement;
  function toggleFullscreen() {
    const d = document, on = d.fullscreenElement || d.webkitFullscreenElement;
    try { const r = on ? (d.exitFullscreen || d.webkitExitFullscreen).call(d) : (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl); if (r && r.catch) r.catch(() => {}); } catch (e) { /* nicht verfügbar */ }
  }
  function bindBus() {
    // Spielstand-Datei aufs Fenster ziehen (Hauptmenü oder laufendes Spiel)
    window.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    window.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (!f) return; e.preventDefault(); if ((state === 'menu' || state === 'game') && /\.json$/i.test(f.name)) readSaveFile(f); });
    Bus.on('ui:menu', m => {
      startAudio();
      if (m === 'fullscreen') { toggleFullscreen(); return; }
      if (m === 'start') { const go = () => { store.del(LS.save); startTutorial(); }; if (hasSave()) UI.confirm('Neues Tutorial starten?', 'Dein gespeicherter Spielstand wird dabei überschrieben.', 'Neu beginnen', go); else go(); }
      else if (m.startsWith('mission:')) { const id = m.slice(8), go = () => { store.del(LS.save); startMission(id); }; if (hasSave()) UI.confirm('Mission starten?', 'Dein gespeicherter Spielstand wird dabei überschrieben.', 'Mission starten', go); else go(); }
      else if (m === 'endless') UI.openEndless(hasSave(), o => { store.del(LS.save); startMission('endlos', o); });
      else if (m === 'continue') continueGame();
      else if (m === 'export') exportSave();
      else if (m === 'import') pickSave();
      else if (m === 'settings') openSettings();
    });
    Bus.on('ui:speed', setSpeed);
    Bus.on('ui:pause', () => { if (state === 'game') UI.openPause(); });
    Bus.on('ui:pausemenu', p => { if (p === 'fullscreen') toggleFullscreen(); else if (p === 'save') save(true); else if (p === 'export') exportSave(); else if (p === 'import') pickSave(); else if (p === 'settings') openSettings(() => UI.openPause()); else if (p === 'menu') { save(); startMenu(); } });
    Bus.on('ui:lang', l => { save(); I18n.set(l); });   // Sprache steht beim Laden fest: sichern, dann Seite neu laden
    Bus.on('ui:build', startPlacing);
    Bus.on('ui:place', a => { if (!placing) return; if (a === 'rot') { placing.rot = (placing.rot + 1) % 4; updateGhost(); } else if (a === 'ok') { if (!placing.touched) UI.toast('Tippe zuerst auf die Stelle, an der gebaut werden soll.'); else confirmPlacing(false); } else cancelPlacing(); });
    Bus.on('ui:victory', afterVictory);
    Bus.on('tutorial:won', () => outro(dev.fast));
    Bus.on('tutorial:lost', (f, m) => { cancelPlacing(); UI.select(null); Sound.play('error'); UI.defeat('Mission gescheitert', f.text || 'Die Alm ist verloren.'); });
    Bus.on('ui:defeat', c => { const id = Sim.S.mission; store.del(LS.save); if (c === 'retry') startMission(id); else startMenu(); });
    Bus.on('autosave', () => save());
    Bus.on('guard', onGuard);
    Bus.on('agent:arrived', a => UI.toast(Leute.frau(a) ? `Magd ${a.name} ist eingezogen.` : `Knecht ${a.name} ist eingezogen.`, 'good'));
    Bus.on('agent:job', (a, b) => { if (Sim.S.mode !== 'menu' && Sim.S.t > 1) UI.toast(`${a.name} arbeitet jetzt: ${Leute.beruf(b.type, a)} (${BUILDINGS[b.type].name}).`); });
    Bus.on('trader:arrived', () => { if (Sim.S.mode !== 'menu') { UI.toast('Händler Xaver ist am Almhaus angekommen!', 'good'); Sound.play('bell', 0.8, 700); } });
    Bus.on('weather', t => { if (state !== 'game') return; if (t === 'brewing') UI.toast('Dunkle Wolken ziehen auf – ein Gewitter naht!', 'warn'); else if (t === 'storm') UI.toast('Das Gewitter ist da!', 'warn'); });
    Bus.on('building:done', b => { if (state === 'game' && Sim.S.t > 1 && !BUILDINGS[b.type].wall) UI.toast(`${BUILDINGS[b.type].name} ist fertig.`, 'good'); });
  }
  function openSettings(back) {
    UI.openSettings(settings, k => { if (k === 'quality') { settings.auto = false; Gfx.setQuality(settings.quality); } else Sound.setVolume(settings); store.set(LS.settings, settings); Bus.emit('settings', k, settings[k]); }, back);
  }

  // Ein Modul (oder die Simulation) hat geworfen: Der Spieler erfährt es einmal je Stelle, die Konsole behält den Stack (Guard in 00_core.js)
  function onGuard(g) {
    if (state !== 'game' && state !== 'cine') return;
    if (g.where === 'Sim.update') { if (g.n === 1) UI.toast(`Fehler in der Simulation (${g.msg}). Der Spielstand von vor dem Fehler bleibt erhalten – es wird nicht mehr automatisch gespeichert.`, 'warn'); return; }
    if (guardTold >= 4 && !g.off) return; guardTold++;
    const wer = g.mod ? `im Modul „${g.mod}“` : `in ${g.where}`;
    UI.toast(g.off ? `Wiederholter Fehler ${wer}: Dieser Teil wurde abgeschaltet, das Spiel läuft ohne ihn weiter (${g.msg}).` : `Fehler ${wer} (${g.msg}) – das Spiel läuft weiter.`, 'warn');
  }
  function simFail(e) {
    simBad = true; simErr++;
    Guard.fail('Sim.update', Sim.update, e, false);
    if (simErr >= 3 && !simHalt) {
      simHalt = true;
      UI.notice('Simulation angehalten', `Die Simulation ist wiederholt auf einen Fehler gelaufen (${(e && e.message) || e}) und wurde angehalten. Der Spielstand von vor dem Fehler bleibt erhalten: Über Pause → Hauptmenü → „Fortsetzen“ lädst du ihn neu.`);
    }
  }
  // ----------------------------- Hauptschleife -----------------------------
  let last = performance.now(), fpsT = 0, fpsN = 0, fpsWarm = 4, hamT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const S = Sim.S; if (!S) return;
    const paused = state === 'game' && (UI.modal === 'pause' || UI.modal === 'settings' || UI.modal === 'trade' || UI.modal === 'defeat' || UI.modal === 'almanach' || UI.modal === 'feedback');
    const sp = state === 'game' ? (paused ? 0 : speed) : 1;
    if (sp > 0 && !simHalt) { const simDt = dt * sp, n = Math.ceil(simDt / (1 / 30)); try { for (let i = 0; i < n; i++) Sim.update(simDt / n); simErr = 0; } catch (e) { simFail(e); } }
    keyControls(dt);
    if (state === 'game') {
      Guard.call('Tutorial.update', Tutorial.update, dt, !!placing);
      if (placing && Math.random() < dt * 4) updateGhost();
      saveT -= dt; if (saveT <= 0) { saveT = 30; save(); }
    }
    if (clockTween) { const d = ((clockTween.to - S.clock) * clockTween.dir % 24 + 24) % 24; if (d < 0.08 || d > 23.9) { S.clock = clockTween.to; clockTween = null; } else S.clock = ((S.clock + clockTween.dir * Math.min(d, dt * 2.6)) % 24 + 24) % 24; }
    // Hammerschläge: je Baustelle wie bisher, zusammen aber höchstens etwa acht je Sekunde – eine Palisadenlinie hat Dutzende Baustellen zugleich
    hamT -= dt;
    if (hamT <= 0) { let site = null, ns = 0; for (const b of S.buildings) if (b.prog < 1 && Math.random() < 1 / ++ns) site = b; if (site && Math.random() < dt * 3.2 * Math.max(sp, 0) * ns) { hamT = 0.12; Sound.playAt('hammer', site.x, site.z, 130); } }
    // jeder Teil für sich abgesichert: Ein Fehler in Darstellung, Klang oder Oberfläche friert das Bild nicht ein
    Guard.call('Gfx.update', Gfx.update, dt, S, sp === 0 || simHalt); Guard.call('Sound.update', Sound.update, dt, S, Cam); Guard.call('UI.update', UI.update, dt, S, speed); Guard.call('Gfx.render', Gfx.render);
    // Grafikstufe bei schwacher Leistung einmalig automatisch senken
    if (fpsWarm > 0) fpsWarm -= dt; else { fpsT += dt; fpsN++; if (fpsT > 4) { const fps = fpsN / fpsT; fpsT = fpsN = 0;
      if (settings.auto && fps < 27 && !document.hidden) { const order = Object.keys(QUALITY), i = order.indexOf(settings.quality); if (i > 0) { settings.quality = order[i - 1]; Gfx.setQuality(settings.quality); store.set(LS.settings, settings); fpsWarm = 3; if (state === 'game') UI.toast(`Grafikstufe automatisch auf „${QUALITY[settings.quality].name}“ gesenkt.`); } } } }
  }
  boot();
  // Für das Entwicklermenü (6r_dev.js): Fortschritt aller Kampagnen setzen oder löschen, Sieg ohne Kamerafahrt
  const dev = {
    unlockAll() { for (const c of CAMPAIGNS) for (const m of c.missions) if (m.id && MISSIONS[m.id]) progress.done[m.id] = true; progress.tutorialDone = true; store.set(LS.progress, progress); },
    resetProgress() { progress = { tutorialDone: false, done: {} }; store.del(LS.progress); },
    done: () => Object.assign({}, progress.done),
    win: () => outro(true), fast: false,   // fast: auch der reguläre Sieg kommt ohne Kamerafahrt
  };
  return { exportSave, importSave, dev, startMission, hooks: HOOKS, canvas, get speed() { return speed; }, get state() { return state; }, startTutorial, startMenu, save, setSpeed, get simBad() { return simBad; }, get simHalt() { return simHalt; }, startPlacing, confirmPlacing, outro, get placing() { return placing; } };
})();
window.ALM = { Game, Sim, Gfx, UI, Tutorial, Sound, Terrain, World, MISSIONS, BUILDINGS, BALANCE, Bus, Almanach, WaldView, Motive };
