// ---------------------------------------------------------------------------
// MISSIONSSTEUERUNG: arbeitet die datengetriebenen Schritte einer Mission ab
// (Dialoge, Ziele, Freischaltungen, Hervorhebungen, Aktionen).
// ---------------------------------------------------------------------------
const Tutorial = (() => {
  let M = null, waiting = false, total = 1, token = 0, tipT = 10, tipped = {}, lastDone = 0;
  const ACT = {
    weather: a => Sim.setWeather(a.type, a.dur, a.then, a.thenDur),
    trader: () => Sim.spawnTrader(),
    focus: a => Gfx.Cam.set({ x: a.x, z: a.z, dist: a.dist }),
    give: a => { for (const k in a.res) Sim.S.res[k] += a.res[k]; },
    toast: a => UI.toast(a.text, a.kind),
    unlock: a => { for (const u of a.b) if (!Sim.S.unlocked.includes(u)) Sim.S.unlocked.push(u); UI.setBuildList(Sim.S.unlocked); },
    flag: a => { Sim.S.flags[a.key] = a.value === undefined ? true : a.value; },
    clock: a => { Sim.S.clock = a.to; },
    call: a => a.fn(Sim.S),            // beliebige Aktion aus den Missionsdaten, z. B. S => Sim.kampf.spawn('wolf', 3)
  };
  const act = list => { for (const a of list || []) ACT[a.do](a); };
  const CHECK = {
    flag: (g, S) => [!!S.flags[g.key]],
    built: (g, S) => [Sim.builtOf(g.b).length >= g.n],
    stat: (g, S) => { const v = Math.min(g.n, Sim.stat(g.key)); return [v >= g.n, `${v} / ${g.n}`]; },
    cows: (g, S) => [S.cows.length >= g.n, `${Math.min(S.cows.length, g.n)} / ${g.n}`],
    sat: (g, S) => [S.sat >= g.n, `${S.sat.toFixed(0)} %`],
    ration: (g, S) => [S.ration >= g.n],
    sheltered: () => [Sim.cowsSheltered()],
    grazing: (g, S) => [Sim.cowsGrazing() && !S.buildings.some(b => b.shelter)],
    weather: (g, S) => [g.is.includes(S.weather.type)],
    res: (g, S) => { const v = Math.min(g.n, Math.floor(S.res[g.key] || 0)); return [v >= g.n, `${v} / ${g.n}`]; },
    pop: (g, S) => { const v = S.agents.filter(a => !a.arriving).length; return [v >= g.n, `${Math.min(v, g.n)} / ${g.n}`]; },
    day: (g, S) => [S.day >= g.n, `Tag ${S.day} / ${g.n}`],
    fn: (g, S) => { const r = g.test(S); return Array.isArray(r) ? r : [!!r]; },   // frei programmiertes Ziel: test(S) → erfüllt | [erfüllt, 'Fortschritt']
  };
  function markFn(m) {
    if (!m) return null;
    if (Array.isArray(m)) return () => ({ x: m[0], z: m[1] });
    if (m === 'trader') return () => Sim.S.trader && { x: Sim.S.trader.x, z: Sim.S.trader.z, h: 5 };
    if (m === 'agent') return () => { const a = Sim.S.agents.find(a => !a.asleep) || Sim.S.agents[0]; return a && { x: a.x, z: a.z, h: 4.5 }; };
    const type = m.split(':')[1];
    return () => { const b = Sim.S.buildings.find(b => b.type === type); return b && { x: b.x, z: b.z, h: BUILDINGS[type].h + 3 }; };
  }
  function start(mission) { M = mission; waiting = false; token++; tipped = {}; lastDone = -1; total = Math.max(...M.steps.map(s => s.chapter)); enter(); }
  function stop() { M = null; token++; UI.setObjectives(null); UI.highlight(null); Gfx.setMarker(null); }
  function enter() {
    const S = Sim.S, st = M.steps[S.tut.step];
    if (!st) { M = null; UI.setObjectives(null); Bus.emit('tutorial:won'); return; }
    for (const u of st.unlock || []) if (!S.unlocked.includes(u)) S.unlocked.push(u);
    UI.setBuildList(S.unlocked); lastDone = -1;
    if (S.tut.phase === 'intro') {
      waiting = true; act(st.onStart); UI.setObjectives(null);
      const tok = token;
      UI.dialog(st.intro, () => { if (tok !== token) return; waiting = false; S.tut.phase = 'goals'; Bus.emit('autosave'); });
    } else S.tut.phase = 'goals';
  }
  function update(dt, placing) {
    if (!M || waiting) return;
    const S = Sim.S; if (S.mode !== 'tutorial') return;
    const st = M.steps[S.tut.step]; if (!st) return;
    // Niederlage: Bedingungen der Mission und des laufenden Schritts ({ test: S => bool, text })
    for (const f of (M.fail || []).concat(st.fail || [])) if (f.test(S)) { const m = M; stop(); Bus.emit('tutorial:lost', f, m); return; }
    let nDone = 0;
    const view = st.goals.map(g => {
      const locked = !!g.after && !S.tut.done[g.after];
      let prog = '';
      if (!S.tut.done[g.id] && !locked) { const r = CHECK[g.type](g, S); if (r[0]) S.tut.done[g.id] = true; prog = r[1] || ''; }
      const done = !!S.tut.done[g.id]; if (done) nDone++;
      return { g, done, locked, prog: done ? '' : prog, text: (IS_TOUCH && g.textTouch) || g.text };
    });
    if (lastDone >= 0 && nDone > lastDone && nDone < view.length) Sound.play('goal');
    lastDone = nDone;
    UI.setObjectives(st, total, view);
    const cur = view.find(v => !v.done && !v.locked);
    UI.highlight(cur && cur.g.hl && !placing ? cur.g.hl : null);
    Gfx.setMarker(cur && !placing ? markFn(cur.g.mark) : null);
    if (nDone === view.length) {
      waiting = true; S.tut.phase = 'outro'; Sound.play('step'); UI.highlight(null); Gfx.setMarker(null); act(st.onComplete);
      const tok = token;
      setTimeout(() => {
        if (tok !== token) return;
        UI.dialog(st.outro, () => { if (tok !== token) return; S.tut.step++; S.tut.phase = 'intro'; S.tut.done = {}; waiting = false; enter(); });
      }, 1100);
    }
    // Hinweis, wenn einem Betrieb der Arbeiter fehlt
    tipT -= dt;
    if (tipT <= 0) {
      tipT = 6;
      for (const b of S.buildings) {
        const d = BUILDINGS[b.type];
        if (d.worker && b.prog >= 1 && !b.worker) { tipped[b.id] = (tipped[b.id] || 0) + 1; if (tipped[b.id] === 2 && Sim.housing().free.length === 0) UI.toast(`${d.name}: Es fehlt ein Arbeiter. Baue eine weitere Wohnhütte!`, 'warn'); }
      }
    }
  }
  // CHECK/ACT: eigene Zielarten und Aktionen ergänzen (Tutorial.CHECK.art = (g, S) => [erfüllt, 'Fortschritt'])
  return { start, stop, update, CHECK, ACT, get active() { return !!M; } };
})();
