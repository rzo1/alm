// ---------------------------------------------------------------------------
// GEFAHREN-MOTIVE: drei kurze Musikmotive, die ankündigen, was der Alm droht. Alle in g-Moll, der dunklen Schwester des Ländlers (G-Dur);
// der Ländler macht ihnen Platz (Sound.duck) und kehrt danach zurück. Sie hängen am Musikregler, die Warngeräusche (Glocke, Geheul) an den Geräuschen.
//   unwetter   Gewitter zieht auf, Lawine, Hochwasser, Wettersturz     fallende Linie über Paukenwirbel, Hackbrett-Tremolo
//   wolf       Wölfe                                                    schleichender Bass in Halbtönen, einsame Klarinette mit Tritonus
//   bande      Diebe, Söldner, Soldaten, die Nacht der Untoten          Trommel und Hornruf, endet offen auf der Dominante
// Motive.spiele(anlass)     spielt das Motiv zum Anlass, wenn die Pausen es erlauben → true/false      Motive.NOTEN   Notentext (Beschreibung unten)
// Anlässe: gewitter, katastrophe (beide mit dem Motiv unwetter), wolf, bande. Pausen in Echtzeit-Sekunden: je Anlass PAUSE[anlass]. Ein Gewitter
// hält zusätzlich ALLE Abstand zu jedem anderen Motiv; die übrigen sind dringend und warten nur, bis das laufende Motiv verklungen ist.
// ---------------------------------------------------------------------------
const Motive = (() => {
  // Stimmen: [Tonhöhe (MIDI), Dauer in Schlägen]; 0 = Pause. Die Pauke klingt eine Quinte über der Notiz (36 → G, 31 → D). beat = Sekunden je Schlag, ab = Einsatz nach dem Warngeräusch (s)
  const NOTEN = {
    unwetter: { beat: 0.5, ab: 0.2, len: 9, laut: 1.12,
      horn: [[74, 1.5], [75, 0.5], [74, 1], [72, 1.5], [70, 0.5], [69, 1], [67, 3]], unter: [[70, 1.5], [72, 0.5], [70, 1], [69, 1.5], [67, 0.5], [66, 1], [62, 3]],
      bass: [[43, 3], [38, 3], [31, 3]], tremolo: [[67, 70, 3], [66, 69, 3], [62, 67, 2]], pauke: [[36, 0], [31, 3], [31, 5.5], [36, 6]], wirbel: [2, 1] },
    wolf: { beat: 0.46, ab: 2, len: 9, laut: 1,
      klarinette: [[0, 2], [62, 1], [68, 2], [67, 1], [63, 1], [62, 2]], bass: [[43, 1], [0, 0.5], [43, 0.5], [42, 1], [43, 1], [0, 1], [43, 1], [44, 1], [0, 1], [38, 1]], zupf: true },
    bande: { beat: 0.44, ab: 1.32, len: 9, laut: 1,
      horn: [[62, 0.5], [62, 0.25], [62, 0.25], [67, 1], [70, 0.75], [69, 0.25], [67, 1], [62, 0.5], [62, 0.25], [62, 0.25], [67, 0.5], [69, 0.5], [66, 3]],
      unter: [[0, 1], [62, 1], [67, 0.75], [66, 0.25], [62, 1], [0, 1], [62, 1], [62, 3]], bass: [[43, 1], [38, 1], [43, 1], [38, 1], [43, 1], [43, 1], [38, 3]],
      trommel: [0, 0.5, 0.75, 1, 1.5, 2, 2.5, 2.75, 3, 3.5, 4, 4.5, 4.75, 5, 5.25, 5.5, 5.75, 6] },
  };
  const PAUSE = { gewitter: 240, katastrophe: 60, wolf: 90, bande: 90 }, ALLE = 25, MOTIV = { gewitter: 'unwetter', katastrophe: 'unwetter' };
  let uhr = () => performance.now() / 1000, zuletzt = {}, ende = -1e9;   // ende: wann das letzte Motiv verklungen ist

  const K = () => Sound.kit;
  function klang(g, k = 0.5) { const { ctx, music, hall } = K(); g.connect(music); const h = ctx.createGain(); h.gain.value = k; g.connect(h); h.connect(hall); }
  // Horn: weicher Sägezahn, das Filter öffnet sich mit dem Ansatz
  function horn(m, t, d, p) {
    const { ctx, mtof } = K(), g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime(350, t); f.frequency.linearRampToValueAtTime(1250, t + 0.09); f.frequency.setTargetAtTime(800, t + 0.1, 0.25);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(p, t + 0.05); g.gain.setTargetAtTime(p * 0.75, t + 0.06, 0.2); g.gain.setTargetAtTime(0.0001, t + d * 0.9, 0.06);
    for (const [type, det, k] of [['sawtooth', -5, 1], ['sawtooth', 5, 1], ['triangle', 0, 0.5]]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = mtof(m) * k; o.detune.value = det; o.connect(f); o.start(t); o.stop(t + d + 0.5); }
    f.connect(g); klang(g);
  }
  // Klarinette im tiefen Register: hohles Rechteck, das Vibrato setzt erst auf langen Tönen ein
  function klarinette(m, t, d, p) {
    const { ctx, mtof } = K(), o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), l = ctx.createOscillator(), lg = ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(mtof(m) * 0.985, t); o.frequency.linearRampToValueAtTime(mtof(m), t + 0.07); f.type = 'lowpass'; f.frequency.value = 1150; f.Q.value = 0.9;
    l.frequency.value = 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(d > 0.6 ? 3 : 0, t + d * 0.7); l.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(p, t + 0.07); g.gain.setTargetAtTime(p * 0.8, t + 0.1, 0.2); g.gain.setTargetAtTime(0.0001, t + d * 0.92, 0.07);
    o.connect(f); f.connect(g); klang(g, 0.9); o.start(t); l.start(t); o.stop(t + d + 0.6); l.stop(t + d + 0.6);
  }
  // Tiefe Töne mit kräftigen Teiltönen, damit der Bass auch auf kleinen Lautsprechern ankommt
  const zupf = (m, t, d, p) => { const { ctx, mtof, env } = K(); for (const [k, q, dd] of m < 50 ? [[1, 1, d], [2, 1, d * 0.8], [3, 0.6, d * 0.6]] : [[1, 1, d], [2, 0.35, d * 0.5], [3, 0.12, d * 0.3]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = mtof(m) * k; env(g, t, 0.005, dd, p * q); o.connect(g); klang(g, 0.4); o.start(t); o.stop(t + dd + 0.1); } };
  const pauke = (m, t, p) => { const { ctx, mtof, env, noise, music } = K(), o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(mtof(m) * 1.9, t); o.frequency.exponentialRampToValueAtTime(mtof(m) * 1.5, t + 0.09); env(g, t, 0.004, 0.7, p); o.connect(g); klang(g, 0.5); o.start(t); o.stop(t + 0.9); noise(t, 0.05, 'lowpass', 420, 0.7, p * 0.7, music); };
  const trommel = (t, p) => { const { noise, tone, music } = K(); noise(t, 0.09, 'bandpass', 1900, 0.8, p, music); tone('triangle', 185, t, 0.002, 0.07, p * 0.8, music, { to: 140 }); };
  const reihe = (l, t, beat, f) => { let b = 0; for (const [m, d] of l) { if (m) f(m, t + b * beat, d * beat); b += d; } };

  function setze(name, t0) {
    const N = NOTEN[name], bt = N.beat, L = N.laut;
    if (N.horn) reihe(N.horn, t0, bt, (m, t, d) => horn(m - (name === 'unwetter' ? 12 : 0), t, d, 0.075 * L));
    if (N.unter) reihe(N.unter, t0, bt, (m, t, d) => horn(m - (name === 'unwetter' ? 12 : 0), t, d, 0.045 * L));
    if (N.klarinette) reihe(N.klarinette, t0, bt, (m, t, d) => klarinette(m, t, d, 0.085 * L));
    if (N.bass) reihe(N.bass, t0, bt, (m, t, d) => N.zupf ? zupf(m, t, 0.55, 0.3 * L) : horn(m, t, d, 0.09 * L));
    if (N.tremolo) { let b = 0; for (const [a, c, d] of N.tremolo) { for (let i = 0; i < d * 4; i++) zupf(i % 2 ? c : a, t0 + (b + i / 4) * bt, 0.16, (0.06 + 0.04 * (b + i / 4) / N.len) * L); b += d; } }
    if (N.pauke) for (const [m, b] of N.pauke) pauke(m, t0 + b * bt, 0.24 * L);
    if (N.wirbel) for (let i = 0; i < N.wirbel[1] * 6; i++) pauke(31, t0 + (N.wirbel[0] + i / 6) * bt, (0.08 + 0.025 * i) * L);
    if (N.trommel) N.trommel.forEach(b => trommel(t0 + b * bt, (b % 1 === 0 ? 0.11 : 0.065) * L));
  }
  // Wartezeit in s, bis das Motiv zum Anlass erklingen darf (0 = sofort), oder -1: diesmal nicht
  function warte(anlass) {
    if (!PAUSE[anlass]) return -1;
    const t = uhr(); if (zuletzt[anlass] !== undefined && t - zuletzt[anlass] < PAUSE[anlass]) return -1;
    if (anlass === 'gewitter') return t - ende < ALLE ? -1 : 0;
    return Math.max(0, ende - t);
  }
  function spiele(anlass) {
    const w = warte(anlass); if (w < 0) return false;
    const { ctx, now } = K(); if (!ctx || ctx.state !== 'running') return false;   // ohne Ton zählt es nicht als gespielt
    const name = MOTIV[anlass] || anlass, N = NOTEN[name], ab = Math.max(N.ab, w ? w + 0.4 : 0), dauer = ab + N.len * N.beat + 0.6;
    try { setze(name, now() + ab); Sound.duck(dauer); } catch (e) { return false; /* Audio darf nie das Spiel stören */ }
    zuletzt[anlass] = uhr(); ende = uhr() + dauer; return true;
  }
  function reset() { zuletzt = {}; ende = -1e9; }

  // ------------------------------- Auslöser --------------------------------
  const live = () => !!Sim.S && Sim.S.mode !== 'menu';
  const feind = kind => { const d = Sim.kampf && Sim.kampf.defOf(kind); return d && d.beast ? 'wolf' : 'bande'; };
  const los = name => { if (live()) spiele(name); };
  Bus.on('raid:warn', kind => los(feind(kind))); Bus.on('raid:start', kind => los(feind(kind)));   // mit Vorwarnung schweigt der Beginn (Pause je Motiv)
  Bus.on('kampf:sighting', (a, f) => { if (f) los(feind(f.kind)); });
  Bus.on('schmuggel:militaer', was => { if (was === 'trommel') los('bande'); });
  Bus.on('zombie:night', () => los('bande'));
  Bus.on('weather', w => { if (w === 'storm' || (w === 'brewing' && Sim.S.weather.then === 'storm')) los('gewitter'); });   // brewing ohne storm danach ist Föhn
  Bus.on('event:warn', e => { if (e.k === 'avalanche' || e.k === 'flood') los('katastrophe'); });
  Bus.on('berg:warnung', () => los('katastrophe'));
  Bus.on('state:new', reset);   // neues oder geladenes Spiel: Pausen von vorn
  return { NOTEN, PAUSE, ALLE, spiele, warte, feind, probe: setze, reset, set uhr(f) { uhr = f; } };
})();
