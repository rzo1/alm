// ---------------------------------------------------------------------------
// MISSIONSSTEUERUNG: arbeitet die datengetriebenen Schritte einer Mission ab
// (Dialoge, Ziele, Freischaltungen, Hervorhebungen, Aktionen, Zeitgeber, Stichtag).
//
// Aufbau einer Mission (MISSIONS.x, siehe 10_data.js und 6c_missionen.js):
//   steps: [{ id, chapter, title, intro, outro, unlock, onStart, onComplete, goals, timers, tick: S => …, fail }]
//     goals:  [{ id, type, text, textTouch?, hl?, mark?, after? , … }]   type = Schlüssel aus CHECK
//             mark: [x, z] | 'trader' | 'agent' | 'agent:sepp' | 'foe' | 'building:typ' | S => ({ x, z, h })
//     timers: [{ id, at?: Sekunden seit Beginn der Zielphase, after?: Ziel-Id, when?: S => bool, do: [Aktionen] }]
//             – jeder Zeitgeber feuert genau einmal (auch über Speichern/Laden hinweg)
//   deadline: { day, clock, label, text }   Stichtag: läuft als Zeile in der Aufgabenliste mit, danach ist die Mission verloren
//   fail:     [{ test: S => bool, text }]    Niederlage (zusätzlich je Schritt möglich)
//   setup:    S => …                         baut die Startaufstellung fertig (läuft am Ende von Sim.newGame, siehe 6c_missionen.js)
//   tradeGoals: { ware: n }                  Zielmarken im Handelsfenster
// Zustand (JSON, in Sim.S.tut): step, phase ('intro'|'goals'|'outro'), done {zielId}, t0 (S.t bei Beginn der Zielphase),
//   fired {zeitgeberId}, started/completed (Schritt, dessen onStart/onComplete schon gelaufen ist – kein Doppellauf nach dem Laden)
// ---------------------------------------------------------------------------
const Tutorial = (() => {
  let M = null, waiting = false, total = 1, token = 0, tipT = 10, tipped = {}, lastDone = 0;
  const stalls = () => Sim.S.buildings.filter(b => b.type === 'stall' && b.prog >= 1);
  // Uhr stellen: { to, when: [von, bis] (nur wenn die Uhr darin liegt), unless: [von, bis] (nur wenn nicht), nextDay (darf über Mitternacht), fade, text }
  const inSpan = (c, s) => s[0] <= s[1] ? c >= s[0] && c < s[1] : c >= s[0] || c < s[1];
  function setClock(a) {
    const S = Sim.S;
    if ((a.when && !inSpan(S.clock, a.when)) || (a.unless && inSpan(S.clock, a.unless))) return;
    if (a.to < S.clock && !a.nextDay) return;
    const go = () => { const S = Sim.S; if (a.to < S.clock) { S.day++; Bus.emit('newday', S.day); } S.clock = a.to; if (a.text) UI.toast(a.text); };
    if (a.fade && Gfx.Cam) { const tok = token; Gfx.Cam.tfade = 0; api.delay(() => { if (tok === token) go(); Gfx.Cam.tfade = 1; }, 650); } else go();
  }
  const ACT = {
    weather: a => Sim.setWeather(a.type, a.dur, a.then, a.thenDur),
    trader: () => Sim.spawnTrader(),
    // Der Händler bricht auf (in Missionen bleibt er sonst, bis man ihn fortschickt)
    traderGo: () => { const t = Sim.S.trader; if (t && t.state === 'waiting') { t.state = 'leaving'; t.path = t.path.slice().reverse(); t.pi = 0; UI.toast('Der Händler zieht wieder ins Tal.'); } },
    focus: a => Gfx.Cam.set({ x: a.x, z: a.z, dist: a.dist }),
    give: a => { for (const k in a.res) Sim.S.res[k] = Math.max(0, (Sim.S.res[k] || 0) + a.res[k]); },
    toast: a => UI.toast(a.text, a.kind),
    unlock: a => { for (const u of a.b) if (!Sim.S.unlocked.includes(u)) Sim.S.unlocked.push(u); UI.setBuildList(Sim.S.unlocked); },
    flag: a => { Sim.S.flags[a.key] = a.value === undefined ? true : a.value; },
    clock: setClock,
    call: a => a.fn(Sim.S),            // beliebige Aktion aus den Missionsdaten, z. B. S => Sim.kampf.spawn('wolf', 3)
    // Zwischenruf mitten im Schritt (hält das Spiel nicht an); ist gerade ein Gespräch offen, wird er zur Meldung
    dialog: a => { if (!UI.dialogOpen()) UI.dialog(a.lines); else for (const l of a.lines) UI.toast(`${PORTRAITS[l.who]}: ${l.text}`); },
    spawn: a => Sim.kampf && Sim.kampf.spawn(a.kind, a.n, a.opt),
    event: a => Sim.events && Sim.events.trigger(a.ev, a),
    season: a => { const S = Sim.S, was = S.season; if (was === a.to) return; S.season = a.to; S.seasonDay = 0; Bus.emit('season', a.to, was); },
    // Kühe nach einem Handbefehl wieder freigeben: tagsüber auf die Weide, nachts bleibt es beim Abendtrieb des Hirten
    cowsOut: () => { const night = Sim.isNight(); for (const b of stalls()) if (b.shelter) { if (night && b.auto) b.shelter = false; else Sim.setShelter(b.id, false); } },
    // Kampagne II: Schweine in den ersten Saustall mit Platz setzen ({ kg: [gewichte], sow? }) · Gäste erzeugen ({ n, opt, name?, flag? – merkt die Id in S.flags[flag] })
    pigs: a => { if (!Sim.sau) return; for (const kg of a.kg) { const b = Sim.builtOf('saustall').find(q => Sim.sau.room(q.id) > 0); if (b) Sim.sau.addPig(b.id, { kg, sow: !!a.sow }); } },
    guests: a => { if (!Sim.gaeste) return; const l = Sim.gaeste.spawn(a.n || 1, a.opt || {}); if (l[0] && a.name) l[0].name = a.name; if (a.flag) Sim.S.flags[a.flag] = l[0] ? l[0].id : -1; },
  };
  const act = list => { for (const a of list || []) ACT[a.do](a); };
  const cnt = (v, n) => `${Math.min(v, n)} / ${n}`;
  const CHECK = {
    flag: (g, S) => [!!S.flags[g.key]],
    built: (g, S) => { const v = Sim.builtOf(g.b).length; return [v >= g.n, g.n > 1 ? cnt(v, g.n) : '']; },
    stat: (g, S) => { const v = Math.min(g.n, Sim.stat(g.key)); return [v >= g.n, `${v} / ${g.n}`]; },
    cows: (g, S) => [S.cows.length >= g.n, `${Math.min(S.cows.length, g.n)} / ${g.n}`],
    sat: (g, S) => [S.sat >= g.n, `${S.sat.toFixed(0)} %`],
    ration: (g, S) => [S.ration >= g.n],
    // manual: nur der Handbefehl des Spielers zählt (Wetterglocke oder Stall-Knopf), nicht der Abendtrieb des Hirten
    sheltered: (g, S) => [Sim.cowsSheltered() && (!g.manual || stalls().every(b => b.shelter || !S.cows.some(c => c.stall === b.id)))],
    grazing: (g, S) => [Sim.cowsGrazing() && !S.buildings.some(b => b.shelter)],
    weather: (g, S) => [g.is.includes(S.weather.type)],
    res: (g, S) => { const v = Math.min(g.n, Math.floor(S.res[g.key] || 0)); return [v >= g.n, `${v} / ${g.n}`]; },
    pop: (g, S) => { const v = S.agents.filter(a => !a.arriving).length; return [v >= g.n, `${Math.min(v, g.n)} / ${g.n}`]; },
    day: (g, S) => [S.day > g.n || (S.day === g.n && S.clock >= (g.clock || 0)), `Tag ${S.day} / ${g.n}`],
    fn: (g, S) => { const r = g.test(S); return Array.isArray(r) ? r : [!!r]; },   // frei programmiertes Ziel: test(S) → erfüllt | [erfüllt, 'Fortschritt']
    // Sekunden seit Beginn der Zielphase dieses Schritts
    time: (g, S) => { const v = S.t - (S.tut.t0 || 0); return [v >= g.sec, `noch ${Math.max(0, Math.ceil(g.sec - v))} s`]; },
    // Ausbaustufe: n Gebäude des Typs b haben mindestens Stufe lvl
    lvl: (g, S) => { const n = g.n || 1, v = Sim.builtOf(g.b).filter(b => (b.lvl || 0) >= g.lvl).length; return [v >= n, n > 1 ? cnt(v, n) : '']; },
    // Wehrleute: mindestens n aufgeboten bzw. (max) höchstens so viele
    wehr: (g, S) => { const v = Sim.kampf ? Sim.kampf.wehr().length : 0; return g.max !== undefined ? [v <= g.max] : [v >= g.n, g.n > 1 ? cnt(v, g.n) : '']; },
    // Der n-te Überfall ist da gewesen und kein Feind mehr auf der Alm
    noFoes: (g, S) => [!!Sim.kampf && Sim.stat('kampf.ueberfaelle') >= (g.n || 1) && !S.foes.length && !Sim.kampf.pending()],
    repaired: (g, S) => { const v = S.buildings.filter(b => Sim.hpOf(b) < (g.min || 1)).length; return [v === 0, v ? `${v} beschädigt` : '']; },
    almen: (g, S) => [!!Sim.almen && Sim.almen.list().filter(a => a.founded).length >= g.n],
    // Ereignisse (das Ereignis-Modul bringt zusätzlich evOver, fireOut und healthy mit): Ereignis ev ist ausgelöst und vorbei /
    // es hat gebrannt und brennt nicht mehr / niemand ist krank
    evDone: g => [!!Sim.events && Sim.stat('ev.' + g.ev) > 0 && !Sim.events.active(g.ev).length],
    fireGone: () => [!!Sim.events && Sim.stat('ev.fire') > 0 && !Sim.events.burning().length],
    allWell: () => [!!Sim.events && Sim.stat('ev.plague') > 0 && !Sim.events.sick().length && !Sim.events.active('plague').length],
    // Kampagne II: Schweine im Stall · Ruf der Alm · Arbeitsmoral in Prozent (Kater, Schlendrian) · das letzte Fest der Art art ist vorbei und kam auf min Punkte
    pigs: (g, S) => { const v = (S.pigs || []).length; return [v >= g.n, cnt(v, g.n)]; },
    ruf: (g, S) => { const v = Sim.gaeste ? Math.floor(Sim.gaeste.reputation()) : 0; return [v >= g.n, `Ruf ${Math.min(v, g.n)} / ${g.n}`]; },
    moral: g => { const v = Sim.gaudi ? Sim.gaudi.moral().wert : 100; return [v >= g.n, `${v} %`]; },
    fest: (g, S) => { const l = S.gaudi && S.gaudi.last, f = S.gaudi && S.gaudi.fest, run = !!f && f.phase === 'fest' && f.art !== 'abend'; return [!!l && !run && (!g.art || l.art === g.art) && l.score >= (g.min || 0), run ? 'das Fest läuft' : l && (!g.art || l.art === g.art) ? `Wertung ${l.score}` : '']; },
  };
  function markFn(m) {
    if (!m) return null;
    if (typeof m === 'function') return () => m(Sim.S);
    if (Array.isArray(m)) return () => ({ x: m[0], z: m[1] });
    if (m === 'trader') return () => Sim.S.trader && { x: Sim.S.trader.x, z: Sim.S.trader.z, h: 5 };
    if (m === 'agent') return () => { const a = Sim.S.agents.find(a => !a.asleep && !Sim.imHaus(a)) || Sim.S.agents[0]; return a && { x: a.x, z: a.z, h: 4.5 }; };
    if (m === 'foe') return () => { const f = (Sim.S.foes || [])[0]; return f && { x: f.x, z: f.z, h: 4 }; };
    const [kind, type] = m.split(':');
    if (kind === 'agent') return () => { const a = Sim.S.agents.find(a => a.base === type); return a && { x: a.x, z: a.z, h: 4.5 }; };
    return () => { const b = Sim.S.buildings.find(b => b.type === type && !b.host) || Sim.S.buildings.find(b => b.type === type); return b && { x: b.x, z: b.z, h: BUILDINGS[type].h + 3 }; };
  }
  const tut = () => { const t = Sim.S.tut; if (!t.fired) t.fired = {}; if (t.t0 === undefined) t.t0 = Sim.S.t; return t; };
  function start(mission) {
    M = mission; waiting = false; token++; tipped = {}; lastDone = -1; total = Math.max(...M.steps.map(s => s.chapter));
    // Eine verlorene Mission bleibt verloren: Der Stand merkt sich die Niederlage (S.tut.lost) und zeigt sie nach dem Laden wieder
    const lost = Sim.S.tut && Sim.S.tut.lost; if (lost) { const m = M; stop(); Bus.emit('tutorial:lost', lost, m); return; }
    enter();
  }
  function stop() { M = null; token++; UI.setObjectives(null); UI.highlight(null); Gfx.setMarker(null); }
  function enter() {
    const S = Sim.S, T = tut(), st = M.steps[T.step];
    if (!st) { M = null; UI.setObjectives(null); Bus.emit('tutorial:won'); return; }
    for (const u of st.unlock || []) if (!S.unlocked.includes(u)) S.unlocked.push(u);
    UI.setBuildList(S.unlocked); lastDone = -1;
    if (T.phase === 'intro') {
      waiting = true; UI.setObjectives(null);
      if (T.started !== T.step) { T.started = T.step; T.fired = {}; act(st.onStart); }
      const tok = token;
      UI.dialog(st.intro, () => { if (tok !== token) return; waiting = false; T.phase = 'goals'; T.t0 = S.t; Bus.emit('autosave'); });
    } else T.phase = 'goals';
  }
  // Stichtag der Mission: Zeile in der Aufgabenliste und Niederlage, wenn er verstreicht
  function deadlineView(S) {
    const d = M.deadline; if (!d) return null;
    const h = Math.max(0, (d.day - S.day) * 24 + (d.clock || 0) - S.clock), days = Math.floor(h / 24), hrs = Math.floor(h - days * 24);
    return { info: true, done: false, locked: false, text: `${d.label || 'Stichtag'}: Tag ${d.day}, ${d.clock || 0} Uhr`, prog: days ? `noch ${days} ${days === 1 ? 'Tag' : 'Tage'} ${hrs} Std.` : h >= 1 ? `noch ${hrs} Std.` : 'gleich!' };
  }
  const deadlineOver = S => !!M.deadline && (S.day > M.deadline.day || (S.day === M.deadline.day && S.clock >= (M.deadline.clock || 0)));
  function update(dt, placing) {
    if (!M || waiting) return;
    const S = Sim.S; if (S.mode !== 'tutorial') return;
    const T = tut(), st = M.steps[T.step]; if (!st) return;
    // Niederlage: Stichtag, Bedingungen der Mission und des laufenden Schritts ({ test: S => bool, text })
    if (deadlineOver(S)) { const m = M, f = { text: M.deadline.text }; T.lost = { text: f.text }; stop(); Bus.emit('tutorial:lost', f, m); return; }
    for (const f of (M.fail || []).concat(st.fail || [])) if (f.test(S)) { const m = M; T.lost = { text: f.text || '' }; stop(); Bus.emit('tutorial:lost', f, m); return; }
    if (st.tick) st.tick(S);   // läuft in jedem Bild der Zielphase (z. B. Schonung im Tutorial)
    // Zeitgeber des Schritts
    const tm = S.t - T.t0;
    for (const t of st.timers || []) {
      if (T.fired[t.id] || (t.at !== undefined && tm < t.at) || (t.after && !T.done[t.after]) || (t.when && !t.when(S))) continue;
      T.fired[t.id] = true; act(t.do);
    }
    let nDone = 0;
    const view = st.goals.map(g => {
      const locked = !!g.after && !T.done[g.after];
      let prog = '';
      if (!T.done[g.id] && !locked) { const r = CHECK[g.type](g, S); if (r[0]) T.done[g.id] = true; prog = r[1] || ''; }
      const done = !!T.done[g.id]; if (done) nDone++;
      return { g, done, locked, prog: done ? '' : prog, text: (IS_TOUCH && g.textTouch) || g.text };
    });
    if (lastDone >= 0 && nDone > lastDone && nDone < view.length) Sound.play('goal');
    lastDone = nDone;
    const dl = deadlineView(S);
    UI.setObjectives(st, total, dl ? view.concat(dl) : view);
    const cur = view.find(v => !v.done && !v.locked);
    UI.highlight(cur && cur.g.hl && !placing ? cur.g.hl : null);
    Gfx.setMarker(cur && !placing ? markFn(cur.g.mark) : null);
    if (nDone === view.length) {
      waiting = true; T.phase = 'outro'; Sound.play('step'); UI.highlight(null); Gfx.setMarker(null);
      if (T.completed !== T.step) { T.completed = T.step; act(st.onComplete); }
      const tok = token;
      api.delay(() => {
        if (tok !== token) return;
        UI.dialog(st.outro, () => { if (tok !== token) return; T.step++; T.phase = 'intro'; T.done = {}; T.fired = {}; waiting = false; enter(); });
      }, 1100);
    }
    // Hinweis, wenn einem Betrieb der Arbeiter fehlt
    tipT -= dt;
    if (tipT <= 0) {
      tipT = 6;
      for (const b of S.buildings) {
        const d = BUILDINGS[b.type];
        if (d.worker && b.prog >= 1 && !b.worker && Sim.usable(b)) { tipped[b.id] = (tipped[b.id] || 0) + 1; if (tipped[b.id] === 2 && Sim.housing().free.length === 0 && !S.agents.some(a => a.arriving || (!a.job && !a.duty && a.base !== 'vroni'))) UI.toast(`${d.name}: Es fehlt ein Arbeiter. Baue eine Wohnhütte oder baue ein Haus aus!`, 'warn'); }
      }
    }
  }
  // CHECK/ACT: eigene Zielarten und Aktionen ergänzen (Tutorial.CHECK.art = (g, S) => [erfüllt, 'Fortschritt'])
  // delay: Tests ersetzen es durch den sofortigen Aufruf
  Object.assign(CHECK, MISSION_EXT.check); Object.assign(ACT, MISSION_EXT.act);   // Beiträge der Missionsdateien (6?_missionen*.js)
  // Entwicklermenü (?dev): zu einem Schritt springen (i = Anzahl der Schritte → Sieg), den laufenden Schritt erfüllen, Niederlage auslösen.
  // Springen überspringt, was frühere Schritte auf der Alm angerichtet hätten – der Stand passt dann nicht unbedingt zur Geschichte.
  function jump(i) {
    if (!M) return false; const T = tut();
    token++; waiting = false; T.step = Math.max(0, Math.min(M.steps.length, i)); T.phase = 'intro'; T.done = {}; T.fired = {}; delete T.started; delete T.completed;
    for (let n = 0; n < 60 && UI.dialogOpen(); n++) UI.nextDialog();
    enter(); return true;
  }
  function finishStep() { if (!M || waiting) return false; const T = tut(), st = M.steps[T.step]; if (!st) return false; for (const g of st.goals) T.done[g.id] = true; return true; }
  function lose(text) { if (!M) return false; const m = M, f = { text: text || 'Niederlage aus dem Entwicklermenü.' }; tut().lost = { text: f.text }; stop(); Bus.emit('tutorial:lost', f, m); return true; }
  const api = { start, stop, update, CHECK, ACT, jump, finishStep, lose, delay: (fn, ms) => setTimeout(fn, ms), get active() { return !!M; }, get mission() { return M; } };
  return api;
})();
