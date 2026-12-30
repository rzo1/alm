// ---------------------------------------------------------------------------
// AUDIO: alles prozedural mit der Web Audio API – Wind, Bach, Regen, Vögel,
// Kuhglocken, Donner, ferner Jodler, Ländler-Melodie und Oberflächentöne.
// Festmusik (Polka, Boarischer, Zwiefacher) für das Gaudi-Modul: Sound.setBand({ on, instr, x, z }) – siehe „Festmusik“ unten.
// ---------------------------------------------------------------------------
const Sound = (() => {
  let ctx = null, master, sfx, amb, music, rev, noiseBuf, fest, song, hall, duckF, duckT = 0;
  let wind, stream, rain, vol = { master: 0.8, music: 0.6, sfx: 0.8 };
  let birdT = 3, yodelT = 40, mooT = 15, musicOn = false, nextBar = 0, bar = 0, musicPause = 0, listener = { x: 0, z: 0, dist: 60 };

  // Mobile Browser geben Ton erst nach einer echten Berührung frei (touchend/click – pointerdown zählt dort nicht) und
  // halten ihn nach Anrufen oder App-Wechseln an (iOS: Zustand „interrupted“). unlock() wird deshalb bei jeder Geste aufgerufen.
  function unlock() {
    if (!ctx) return;
    try {
      if (ctx.state !== 'running') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); }
      const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);   // stummer Anstoß für iOS
    } catch (e) { /* Audio darf nie das Spiel stören */ }
  }
  function init() {
    if (ctx) { unlock(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    // iOS: als Medienwiedergabe anmelden, sonst schaltet der Stummschalter am Gerät das ganze Spiel stumm
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* nicht überall vorhanden */ }
    ctx = new AC();
    master = ctx.createGain(); master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(master);
    sfx = ctx.createGain(); amb = ctx.createGain(); music = ctx.createGain(); for (const g of [sfx, amb, music]) g.connect(comp);
    // Hall (Bergecho) aus Rauschimpuls
    rev = ctx.createConvolver(); const len = ctx.sampleRate * 2.8, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6) * (i < 400 ? i / 400 : 1); }
    rev.buffer = ir; const rg = ctx.createGain(); rg.gain.value = 0.5; rev.connect(rg); rg.connect(comp);
    // Festmusik: eigener Regler (Lautstärke nach Entfernung zum Tanzboden), hängt an der Musiklautstärke und bekommt etwas Hall
    fest = ctx.createGain(); fest.gain.value = 0; duckF = ctx.createGain(); fest.connect(duckF); duckF.connect(music); const fr = ctx.createGain(); fr.gain.value = 0.3; duckF.connect(fr);
    // hall: Hallweg der Musik, folgt dem Musikregler (sonst klänge stumm gestellte Musik als Hall weiter); song: der Ländler, tritt zurück, wenn ein Motiv erklingt (duck)
    hall = ctx.createGain(); hall.connect(rev); fr.connect(hall); song = ctx.createGain(); song.connect(music); song.connect(hall);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const loop = (type, freq, q, to) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(to); s.start(0, Math.random() * 2); return { f, g }; };
    wind = loop('bandpass', 420, 0.6, amb); stream = loop('bandpass', 1100, 0.7, amb); rain = loop('highpass', 1800, 0.4, amb);
    applyVolume(); unlock();
  }
  function applyVolume() { if (!ctx) return; master.gain.value = vol.master; music.gain.value = vol.music * (IS_TOUCH ? 1.7 : 0.9);   /* kleine Handylautsprecher geben die leise Musik sonst kaum wieder */ sfx.gain.value = vol.sfx; amb.gain.value = vol.sfx; hall.gain.value = vol.music / 0.6; }
  // Ländler und Festmusik für d Sekunden zurücknehmen: rasch leise, danach langsam wieder da (Gefahren-Motive, 51_motive.js)
  function duck(d) { const t = now(); duckT = t + d; for (const [g, tief] of [[song.gain, 0.0001], [duckF.gain, 0.25]]) { g.cancelScheduledValues(t); g.setTargetAtTime(tief, t, 0.12); g.setTargetAtTime(1, t + d, 0.5); } }
  function setVolume(v) { Object.assign(vol, v); applyVolume(); }
  const now = () => ctx.currentTime;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  function env(g, t, a, d, peak, sus = 0) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus || 0.0001), t + a + d); }
  function tone(type, freq, t, a, d, peak, dest, opts = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.glide || d));
    if (opts.detune) o.detune.value = opts.detune;
    env(g, t, a, d, peak); o.connect(g); g.connect(dest || sfx); if (opts.rev) g.connect(rev);
    o.start(t); o.stop(t + a + d + 0.05); return o;
  }
  function noise(t, dur, type, freq, q, peak, dest, opts = {}) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    const g = ctx.createGain(); env(g, t, opts.a || 0.005, dur, peak); s.connect(f); f.connect(g); g.connect(dest || sfx); if (opts.rev) g.connect(rev);
    s.start(t, Math.random() * 2); s.stop(t + dur + 0.1);
  }
  // Lautstärke nach Entfernung zum Kamerafokus
  const near = (x, z, range = 90) => { const d = Math.hypot(x - listener.x, z - listener.z) + listener.dist * 0.5; return clamp(1 - d / range, 0, 1) ** 1.6; };

  // ------------------------------ Einzelklänge -----------------------------
  const FX = {
    click() { const t = now(); tone('triangle', 420, t, 0.002, 0.06, 0.25); noise(t, 0.04, 'bandpass', 1800, 2, 0.2); },
    open() { const t = now(); tone('sine', 300, t, 0.005, 0.12, 0.2, sfx, { to: 520 }); },
    error() { const t = now(); tone('square', 160, t, 0.005, 0.16, 0.12); tone('square', 120, t + 0.1, 0.005, 0.2, 0.12); },
    place() { const t = now(); noise(t, 0.18, 'lowpass', 500, 1, 0.7); tone('sine', 110, t, 0.004, 0.2, 0.5, sfx, { to: 55 }); tone('triangle', 660, t + 0.02, 0.003, 0.1, 0.12); },
    hammer(k = 1) { const t = now() + Math.random() * 0.05; noise(t, 0.06, 'bandpass', 1300 + Math.random() * 500, 3, 0.4 * k); tone('triangle', 240 + Math.random() * 60, t, 0.002, 0.07, 0.25 * k); },
    chop(k = 1) { const t = now(); noise(t, 0.09, 'bandpass', 900, 1.5, 0.6 * k); tone('triangle', 170, t, 0.002, 0.1, 0.4 * k, sfx, { to: 90 }); },
    saw(k = 1) { const t = now(); noise(t, 0.3, 'bandpass', 2400, 4, 0.16 * k, sfx, { to: 1500, a: 0.05 }); noise(t + 0.34, 0.28, 'bandpass', 1900, 4, 0.14 * k, sfx, { to: 2600, a: 0.05 }); },
    stir(k = 1) { const t = now(); noise(t, 0.5, 'lowpass', 700, 1, 0.1 * k, sfx, { a: 0.2 }); tone('sine', 300 + Math.random() * 200, t + 0.2, 0.01, 0.12, 0.05 * k, sfx, { to: 700 }); },
    milk(k = 1) { const t = now(); for (let i = 0; i < 3; i++) noise(t + i * 0.28, 0.1, 'bandpass', 3000, 6, 0.12 * k, sfx, { to: 1200 }); },
    rustle(k = 1) { const t = now(); for (let i = 0; i < 4; i++) noise(t + i * 0.13 + Math.random() * 0.05, 0.1, 'highpass', 3500, 0.5, 0.07 * k, sfx, { a: 0.03 }); },
    treefall(k = 1) { const t = now(); noise(t, 0.9, 'lowpass', 900, 0.7, 0.5 * k, sfx, { to: 120, rev: true }); tone('sine', 70, t + 0.05, 0.01, 0.5, 0.5 * k, sfx, { to: 38 }); },
    coin() { const t = now(); for (let i = 0; i < 3; i++) { tone('sine', 2100 + i * 520, t + i * 0.055, 0.002, 0.3, 0.14); tone('sine', (2100 + i * 520) * 1.5, t + i * 0.055, 0.002, 0.18, 0.06); } },
    produce() { const t = now(); tone('triangle', 660, t, 0.004, 0.14, 0.12); tone('triangle', 880, t + 0.08, 0.004, 0.2, 0.12); },
    goal() { const t = now(); [72, 76, 79].forEach((m, i) => tone('triangle', mtof(m), t + i * 0.09, 0.006, 0.4, 0.16, sfx, { rev: true })); },
    step() { const t = now(); [67, 71, 74, 79, 83].forEach((m, i) => { tone('triangle', mtof(m), t + i * 0.11, 0.008, 0.7, 0.16, sfx, { rev: true }); tone('sine', mtof(m + 12), t + i * 0.11, 0.008, 0.5, 0.06, sfx, { rev: true }); }); },
    fanfare() { const t = now(); [[67, 0], [71, 0.18], [74, 0.36], [79, 0.54], [74, 0.9], [79, 1.08], [83, 1.26], [86, 1.5]].forEach(([m, d]) => { for (const dt of [-7, 7]) tone('sawtooth', mtof(m), t + d, 0.02, 0.9, 0.06, sfx, { detune: dt, rev: true }); tone('triangle', mtof(m - 12), t + d, 0.02, 0.9, 0.1, sfx, { rev: true }); }); },
    talk(who) { const t = now(), base = who === 'vroni' ? 330 : who === 'xaver' ? 150 : 185; for (let i = 0; i < 3; i++) tone('triangle', base * (0.9 + Math.random() * 0.4), t + i * 0.07, 0.01, 0.07, 0.07); },
    bell(k = 1, f0) { const t = now(), f = f0 || 620; [[1, 1], [2.76, 0.55], [5.4, 0.3], [8.93, 0.14]].forEach(([m, a]) => tone('sine', f * m, t, 0.002, 1.1 / Math.sqrt(m), 0.2 * a * k, sfx, { rev: true })); tone('triangle', f * 0.5, t, 0.002, 0.25, 0.08 * k); },
    chapel() { const t = now(); for (let i = 0; i < 3; i++) [[1, 1], [2.4, 0.5], [3.9, 0.3], [5.2, 0.18]].forEach(([m, a]) => tone('sine', 392 * m, t + i * 1.3, 0.004, 2.6 / Math.sqrt(m), 0.14 * a, sfx, { rev: true })); },
    moo(k = 1) {
      const t = now(), o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), base = 105 + Math.random() * 25;
      o.type = 'sawtooth'; o.frequency.setValueAtTime(base, t); o.frequency.linearRampToValueAtTime(base * 1.5, t + 0.35); o.frequency.linearRampToValueAtTime(base * 1.35, t + 1.0); o.frequency.linearRampToValueAtTime(base * 0.95, t + 1.4);
      f.type = 'bandpass'; f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(760, t + 0.5); f.frequency.linearRampToValueAtTime(450, t + 1.4); f.Q.value = 2.2;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5 * k, t + 0.2); g.gain.setValueAtTime(0.5 * k, t + 1.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      o.connect(f); f.connect(g); g.connect(sfx); g.connect(rev); o.start(t); o.stop(t + 1.6);
    },
    thunder(k = 1, delay = 0) {
      const t = now() + delay; noise(t, 0.25, 'lowpass', 2500, 0.5, 0.9 * k, sfx, { to: 300, rev: true });
      noise(t + 0.1, 3.8, 'lowpass', 220, 0.6, 1.2 * k, sfx, { to: 50, a: 0.15, rev: true }); noise(t + 0.9, 2.5, 'lowpass', 120, 0.8, 0.8 * k, sfx, { to: 40, a: 0.3, rev: true });
    },
    bird() {
      const t = now(), kind = Math.floor(Math.random() * 3), base = 2400 + Math.random() * 1800, g = 0.035 + Math.random() * 0.03;
      if (kind === 0) for (let i = 0; i < 4 + Math.floor(Math.random() * 4); i++) tone('sine', base * (1 + (i % 2) * 0.18), t + i * 0.09, 0.008, 0.07, g, amb, { to: base * 1.25, glide: 0.05, rev: true });
      else if (kind === 1) for (let i = 0; i < 3; i++) tone('sine', base * 1.3, t + i * 0.22, 0.01, 0.16, g, amb, { to: base * 0.8, rev: true });
      else { tone('sine', base * 0.7, t, 0.02, 0.3, g, amb, { to: base * 1.1, rev: true }); tone('sine', base * 1.1, t + 0.32, 0.01, 0.25, g, amb, { to: base * 0.75, rev: true }); }
    },
    yodel() {
      // „Hol-la-rä-di-ri-a“: Sprünge zwischen Brust- und Kopfstimme, weit weg mit Echo
      const t0 = now(), o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), dl = ctx.createDelay(1), fb = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      const seq = [[55, 0.35], [62, 0.2], [67, 0.2], [71, 0.5], [67, 0.2], [74, 0.6], [71, 0.22], [67, 0.22], [74, 0.22], [79, 0.9], [74, 0.3], [71, 0.3], [67, 1.0]];
      o.type = 'triangle'; o2.type = 'sine'; f.type = 'bandpass'; f.frequency.value = 950; f.Q.value = 0.9;
      lfo.frequency.value = 5.6; lg.gain.value = 5; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
      let t = t0; g.gain.setValueAtTime(0.0001, t);
      for (const [m, d] of seq) { const fr = mtof(m); o.frequency.setTargetAtTime(fr, t, 0.018); o2.frequency.setTargetAtTime(fr * 2, t, 0.018); g.gain.setTargetAtTime(0.06, t, 0.03); g.gain.setTargetAtTime(0.04, t + d * 0.6, 0.08); t += d; }
      g.gain.setTargetAtTime(0.0001, t, 0.2);
      dl.delayTime.value = 0.52; fb.gain.value = 0.42;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(dl); dl.connect(fb); fb.connect(dl); g.connect(rev); dl.connect(rev); dl.connect(amb); g.connect(amb);
      o.start(t0); o2.start(t0); lfo.start(t0); o.stop(t + 3); o2.stop(t + 3); lfo.stop(t + 3);
    },
  };
  function play(name, a, b) { if (!ctx || ctx.state !== 'running') return; try { FX[name](a, b); } catch (e) { /* Audio darf nie das Spiel stören */ } }
  function playAt(name, x, z, range, extra) { const k = near(x, z, range); if (k > 0.02) play(name, k, extra); }

  // ------------------------------ Volksmusik -------------------------------
  // Ruhiger Ländler in G-Dur (3/4): Melodie in Terzen (Harmonika), Bass und Nachschlag (Zither)
  const CH = { G: [43, [59, 62, 67]], D: [38, [57, 60, 66]], C: [36, [55, 60, 64]], D2: [42, [57, 60, 62]] };
  const SONG = [
    ['G', [[67, .5], [71, .5], [74, 1], [79, 1]]], ['G', [[83, 1.5], [79, .5], [74, 1]]], ['D', [[69, .5], [72, .5], [78, 1], [81, 1]]], ['D', [[81, 1.5], [78, .5], [72, 1]]],
    ['D', [[74, .5], [78, .5], [81, 1], [84, 1]]], ['D2', [[84, 1], [81, 1], [78, 1]]], ['G', [[79, .5], [83, .5], [86, 1], [83, 1]]], ['G', [[79, 2], [0, 1]]],
    ['G', [[67, .5], [71, .5], [74, 1], [79, 1]]], ['G', [[83, 1.5], [79, .5], [74, 1]]], ['C', [[76, .5], [79, .5], [84, 1], [88, 1]]], ['C', [[88, 1.5], [84, .5], [79, 1]]],
    ['D', [[86, 1], [84, .5], [81, .5], [78, 1]]], ['D2', [[74, .5], [78, .5], [81, 1], [78, 1]]], ['G', [[79, 1], [74, 1], [71, 1]]], ['G', [[67, 2], [0, 1]]],
    ['C', [[76, 1], [79, 1], [84, 1]]], ['C', [[83, .5], [84, .5], [88, 1], [84, 1]]], ['G', [[74, 1], [79, 1], [83, 1]]], ['G', [[81, .5], [83, .5], [86, 1], [83, 1]]],
    ['D', [[81, 1], [78, 1], [74, 1]]], ['D2', [[72, .5], [74, .5], [78, 1], [81, 1]]], ['G', [[79, 1.5], [83, .5], [86, 1]]], ['G', [[79, 2], [0, 1]]],
  ];
  const SCALE = [0, 2, 4, 5, 7, 9, 11];   // G-Dur relativ zu G
  function thirdBelow(m) { const rel = ((m - 67) % 12 + 12) % 12, oct = Math.floor((m - 67) / 12), i = SCALE.indexOf(rel); if (i < 0) return m - 3; const j = i - 2; return 67 + oct * 12 + (j < 0 ? SCALE[j + 7] - 12 : SCALE[j]); }
  function accordion(m, t, dur, peak, dest) {
    const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2100; f.Q.value = 0.6;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.045); g.gain.setValueAtTime(peak * 0.85, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.06);
    for (const [type, det, oct] of [['sawtooth', -6, 1], ['sawtooth', 7, 1], ['square', 0, 0.5]]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = mtof(m) * oct; o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.1); }
    f.connect(g); if (dest) g.connect(dest); else g.connect(song);
  }
  function pluck(m, t, peak, dur = 0.5, dest) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = mtof(m); env(g, t, 0.004, dur, peak); o.connect(g); if (dest) g.connect(dest); else g.connect(song); o.start(t); o.stop(t + dur + 0.1); const o2 = ctx.createOscillator(), g2 = ctx.createGain(); o2.type = 'sine'; o2.frequency.value = mtof(m) * 2; env(g2, t, 0.003, dur * 0.4, peak * 0.4); o2.connect(g2); g2.connect(dest || song); o2.start(t); o2.stop(t + dur); }
  function scheduleMusic() {
    if (!musicOn || !ctx || festLoud) return;   // spielt am Tanzboden die Kapelle, schweigt der Ländler
    const beat = 60 / 100, t = now();
    if (t < duckT) { nextBar = Math.max(nextBar, duckT); return; }
    if (nextBar < t) nextBar = t + 0.15;
    while (nextBar < t + 0.6) {
      if (musicPause > 0) { musicPause--; nextBar += beat * 3; continue; }
      const [ch, mel] = SONG[bar], c = CH[ch], soft = bar >= 16;
      pluck(c[0] + 12, nextBar, 0.2, 0.7); tone('sine', mtof(c[0]), nextBar, 0.01, 0.6, 0.16, song);
      for (const b of [1, 2]) for (const n of c[1]) pluck(n, nextBar + b * beat, 0.05, 0.3);
      let bt = 0;
      for (const [m, d] of mel) { if (m) { const tt = nextBar + bt * beat, du = d * beat * 0.92; if (soft) { pluck(m, tt, 0.13, du + 0.4); pluck(thirdBelow(m), tt, 0.07, du + 0.3); } else { accordion(m, tt, du, 0.035); accordion(thirdBelow(m), tt, du, 0.022); } } bt += d; }
      nextBar += beat * 3; bar++;
      if (bar >= SONG.length) { bar = 0; musicPause = 10; }
    }
  }
  function setMusic(on) { musicOn = on; if (on) { bar = 0; musicPause = 1; nextBar = 0; } }

  // ------------------------------- Festmusik -------------------------------
  // Spielt am Tanzboden eine Kapelle (2f_gaudi.js), erklingt statt des Ländlers Tanzmusik: Polka, Boarischer und Zwiefacher im Wechsel.
  // Besetzung = die Instrumente, die gerade gespielt werden (band.instr): Die Ziehharmonika führt die Melodie (ab drei Spielern in Terzen),
  // sonst Klarinette, Hackbrett oder der Gstanzlsänger; die Tuba gibt den Bass, Harmonika oder Hackbrett den Nachschlag. Eine einzelne
  // Ziehharmonika klingt dünn, die volle Kapelle satt. Laut ist es nahe am Tanzboden (band.x/z), fern davon verklingt die Musik.
  // Takt: [Akkord, Schläge, [[Ton, Dauer in Schlägen], …]] – beim Zwiefacher wechseln Dreier und Zweier.
  const FEST = [
    { name: 'Polka', bpm: 118, bass: [0, 1], chord: [0.5, 1.5], bars: [
      ['G', 2, [[79, .5], [83, .5], [86, .5], [83, .5]]], ['G', 2, [[79, .5], [74, .5], [71, 1]]], ['D', 2, [[78, .5], [81, .5], [84, .5], [81, .5]]], ['D', 2, [[78, .5], [74, .5], [72, 1]]],
      ['G', 2, [[79, .5], [83, .5], [86, .5], [83, .5]]], ['C', 2, [[88, .5], [84, .5], [79, 1]]], ['D', 2, [[81, .5], [78, .5], [74, .5], [78, .5]]], ['G', 2, [[79, 1], [0, 1]]],
      ['C', 2, [[76, .5], [79, .5], [84, 1]]], ['C', 2, [[83, .5], [84, .5], [88, 1]]], ['G', 2, [[86, .5], [83, .5], [79, 1]]], ['G', 2, [[74, .5], [79, .5], [83, 1]]],
      ['D', 2, [[81, .5], [84, .5], [81, .5], [78, .5]]], ['D', 2, [[74, .5], [78, .5], [81, 1]]], ['G', 2, [[83, .5], [86, .5], [83, .5], [79, .5]]], ['G', 2, [[79, 1], [0, 1]]]] },
    { name: 'Boarischer', bpm: 104, bass: [0, 2], chord: [1, 3], bars: [
      ['G', 4, [[74, .75], [79, .25], [83, 1], [79, .75], [83, .25], [86, 1]]], ['D', 4, [[84, .75], [81, .25], [78, 1], [74, 2]]], ['D', 4, [[72, .75], [74, .25], [78, 1], [81, .75], [84, .25], [81, 1]]], ['G', 4, [[83, .75], [79, .25], [74, 1], [71, 2]]],
      ['G', 4, [[74, .75], [79, .25], [83, 1], [79, .75], [83, .25], [86, 1]]], ['C', 4, [[88, .75], [84, .25], [79, 1], [76, 2]]], ['D', 4, [[78, .75], [81, .25], [84, 1], [81, .75], [78, .25], [74, 1]]], ['G', 4, [[79, 2], [0, 2]]]] },
    { name: 'Zwiefacher', bpm: 152, bass: [0], chord: [1, 2], bars: [
      ['G', 3, [[79, 1], [83, 1], [86, 1]]], ['G', 3, [[83, 1], [79, 2]]], ['D', 2, [[81, 1], [78, 1]]], ['D', 2, [[74, 1], [72, 1]]], ['D', 3, [[72, 1], [78, 1], [81, 1]]], ['D', 3, [[84, 1], [81, 2]]], ['G', 2, [[83, 1], [79, 1]]], ['G', 2, [[79, 2]]],
      ['C', 3, [[76, 1], [79, 1], [84, 1]]], ['C', 3, [[88, 1], [84, 2]]], ['G', 2, [[86, 1], [83, 1]]], ['G', 2, [[79, 1], [74, 1]]], ['D', 3, [[78, 1], [81, 1], [84, 1]]], ['D', 3, [[81, 1], [78, 1], [74, 1]]], ['G', 2, [[79, 1], [83, 1]]], ['G', 2, [[79, 2]]]] },
  ];
  let band = { on: false, instr: [], x: 0, z: 0 }, festLoud = false, fBar = 0, fNext = 0, fPiece = 0, fRep = 0, fPause = 0, fNotes = 0, fGain = 0;
  function setBand(o) { const was = band.on; band = o && o.on ? o : { on: false, instr: [], x: 0, z: 0 }; if (band.on && !was) { fBar = 0; fNext = 0; fRep = 0; fPause = 0; if (o.piece !== undefined) fPiece = o.piece; } if (!band.on) festLoud = false; }
  // Stimmen: Klarinette (gefiltertes Rechteck mit Vibrato), Tuba (tiefer, dumpfer Sägezahn), Gesang (Formant)
  function reed(m, t, dur, peak) { const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), l = ctx.createOscillator(), lg = ctx.createGain(); o.type = 'square'; o.frequency.value = mtof(m); f.type = 'lowpass'; f.frequency.value = 1700; f.Q.value = 1.2; l.frequency.value = 5.5; lg.gain.value = 3; l.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.03); g.gain.setValueAtTime(peak * 0.8, t + dur * 0.75); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.04); o.connect(f); f.connect(g); g.connect(fest); o.start(t); l.start(t); o.stop(t + dur + 0.08); l.stop(t + dur + 0.08); }
  function brass(m, t, dur, peak) { const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(mtof(m) * 0.97, t); o.frequency.linearRampToValueAtTime(mtof(m), t + 0.04); f.type = 'lowpass'; f.frequency.value = 330; f.Q.value = 0.8; env(g, t, 0.025, dur, peak); o.connect(f); f.connect(g); g.connect(fest); o.start(t); o.stop(t + dur + 0.12); }
  function voice(m, t, dur, peak) { const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), l = ctx.createOscillator(), lg = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = mtof(m); f.type = 'bandpass'; f.frequency.value = 880; f.Q.value = 1.1; l.frequency.value = 5.2; lg.gain.value = 4; l.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.06); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.05); o.connect(f); f.connect(g); g.connect(fest); o.start(t); l.start(t); o.stop(t + dur + 0.1); l.stop(t + dur + 0.1); }
  function scheduleFest() {
    if (!ctx || !band.on || !band.instr || !band.instr.length) return;
    try {
      const P = FEST[fPiece % FEST.length], beat = 60 / P.bpm, t = now(), I = band.instr, has = k => I.includes(k), n = I.length;
      const lead = has('harmonika') ? 'harmonika' : has('klarinette') ? 'klarinette' : has('hackbrett') ? 'hackbrett' : has('gstanzl') ? 'gstanzl' : 'tuba';
      if (fNext < t) fNext = t + 0.12;
      while (fNext < t + 0.5) {
        if (fPause > 0) { fPause--; fNext += beat * 2; continue; }
        const [ch, beats, mel] = P.bars[fBar], c = CH[ch], zw = P.name === 'Zwiefacher' && beats === 2;
        // Bass: Tuba – ohne sie zupft das Hackbrett einen leisen Bass, die Harmonika allein lässt ihn weg
        (zw ? [0] : P.bass).forEach((b, i) => { const m = c[0] + (i % 2 ? 7 : 0); if (has('tuba') && lead !== 'tuba') { brass(m, fNext + b * beat, beat * 0.8, 0.3); fNotes++; } else if (has('hackbrett') && lead !== 'hackbrett') { pluck(m + 12, fNext + b * beat, 0.12, 0.5, fest); fNotes++; } });
        // Nachschlag: Hackbrett gezupft, sonst die Harmonika (erst, wenn sie nicht allein ist)
        for (const b of (zw ? [1] : P.chord)) for (const nt of c[1]) { if (has('hackbrett') && lead !== 'hackbrett') { pluck(nt + 12, fNext + b * beat, 0.05, 0.25, fest); fNotes++; } else if (has('harmonika') && n >= 2) { accordion(nt, fNext + b * beat, beat * 0.3, 0.013, fest); fNotes++; } }
        let bt = 0;
        for (const [m, d] of mel) {
          if (m) {
            const tt = fNext + bt * beat, du = d * beat * 0.9;
            if (lead === 'harmonika') { accordion(m, tt, du, 0.045, fest); if (n >= 3) accordion(thirdBelow(m), tt, du, 0.028, fest); }
            else if (lead === 'klarinette') reed(m, tt, du, 0.07);
            else if (lead === 'hackbrett') { pluck(m, tt, 0.16, du + 0.3, fest); pluck(m - 12, tt, 0.07, du + 0.3, fest); }
            else if (lead === 'gstanzl') voice(m - 12, tt, du, 0.1);
            else brass(m - 24, tt, du, 0.3);
            fNotes++;
            if (has('klarinette') && lead !== 'klarinette') { reed(n >= 4 ? m : thirdBelow(m) + 12, tt, du, 0.035); fNotes++; }
            if (has('gstanzl') && lead !== 'gstanzl' && d >= 1) { voice(m - 12, tt, du, 0.06); fNotes++; }
            if (has('hackbrett') && lead !== 'hackbrett' && d <= 0.5 && n >= 4) { pluck(m, tt, 0.05, 0.2, fest); fNotes++; }
          }
          bt += d;
        }
        fNext += beat * beats; fBar++;
        if (fBar >= P.bars.length) { fBar = 0; if (++fRep >= 2) { fRep = 0; fPiece++; fPause = 2; } }
      }
    } catch (e) { /* Audio darf nie das Spiel stören */ }
  }

  // ---------------------------- Atmosphäre je Frame ------------------------
  function update(dt, S, cam) {
    if (!ctx || ctx.state !== 'running') return;
    listener = cam;
    const t = now(), w = S.weather, night = GfxCore.env.night, zoom = clamp(1.25 - cam.dist / 180, 0.35, 1);
    wind.g.gain.setTargetAtTime(0.05 + w.wind * 0.07 + Math.sin(t * 0.31) * 0.02 + Math.sin(t * 0.13) * 0.02, t, 0.5);
    wind.f.frequency.setTargetAtTime(330 + w.wind * 160 + Math.sin(t * 0.21) * 90, t, 0.6);
    const sd = Math.abs(cam.x - Terrain.streamNear(cam.x, cam.z).x(cam.z));
    stream.g.gain.setTargetAtTime(0.07 * clamp(1 - sd / 75, 0, 1) ** 2 * zoom, t, 0.4);
    rain.g.gain.setTargetAtTime(w.rain * 0.3, t, 0.5);
    // Festmusik: laut am Tanzboden, fern davon leise (near rechnet den Abstand der Kamera mit ein)
    fGain = band.on && band.instr && band.instr.length ? near(band.x, band.z, 170) * (band.muffled ? 0.5 : 1) : 0; festLoud = fGain > 0.1;
    fest.gain.setTargetAtTime(fGain * 1.5, t, 0.3);
    scheduleFest(); scheduleMusic();
    birdT -= dt; if (birdT <= 0) { birdT = (2 + Math.random() * 7) * (1 + w.dark * 3); if (night < 0.4 && w.rain < 0.3) play('bird'); }
    yodelT -= dt; if (yodelT <= 0) { yodelT = 70 + Math.random() * 90; if (night < 0.3 && w.dark < 0.3) play('yodel'); }
    mooT -= dt; if (mooT <= 0) { mooT = 14 + Math.random() * 25; const c = S.cows.filter(c => c.state !== 'inStall'); if (c.length) { const cow = pick(c); playAt('moo', cow.x, cow.z, 140); } }
  }
  Bus.on('cow:bell', c => playAt('bell', c.x, c.z, 110, 520 + (c.id % 5) * 70));
  Bus.on('cow:bellring', b => { play('bell', 0.9, 440); setTimeout(() => play('bell', 0.9, 440), 380); setTimeout(() => play('bell', 0.9, 440), 760); });
  Bus.on('worksound', (snd, a) => playAt(snd, a.x, a.z, 100));
  Bus.on('tree:hit', (x, z) => playAt('treefall', x, z, 130));
  Bus.on('lightning', (x, z) => { const d = Math.hypot(x - listener.x, z - listener.z); play('thunder', clamp(1.2 - d / 300, 0.35, 1), d / 340 * 1.2); });
  Bus.on('building:add', b => { if (Sim.S && Sim.S.t > 0.1) play('place'); });
  Bus.on('building:done', b => { if (Sim.S && Sim.S.t > 0.5 && !BUILDINGS[b.type].wall) playAt('produce', b.x, b.z, 200); });   // Wandstücke werden reihenweise fertig: stumm
  Bus.on('sold', () => play('coin')); Bus.on('bought', () => play('coin'));
  // FX: eigene Klänge ergänzen (Sound.FX.name = (a, b) => { … } mit Sound.kit)
  return { init, play, playAt, update, setVolume, setMusic, get ready() { return !!ctx; }, FX,
    // Festmusik: setBand({ on, instr: ['harmonika', …], x, z, muffled, piece }); festInfo() für Prüfungen; festNode = Regler (zum Messen)
    setBand, festInfo: () => ({ on: band.on, instr: (band.instr || []).slice(), piece: FEST[fPiece % FEST.length].name, bar: fBar, notes: fNotes, gain: fGain, laendler: !festLoud }), get festNode() { return fest; }, near, duck, kit: { tone, noise, now, env, mtof, get music() { return music; }, get hall() { return hall; }, get ctx() { return ctx; }, get sfx() { return sfx; } } };
})();
