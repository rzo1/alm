// ---------------------------------------------------------------------------
// BRUCHHOLZ (Notnagel gegen die Pleite): Steht keine benutzbare Holzfällerhütte (auch keine im Bau) und reichen die Bretter
// für keine neue, sammelt ein Bewohner am Waldrand Bruchholz – ein Brett je Gang, deutlich langsamer als ein Holzknecht.
// So lässt sich immer wieder eine Holzfällerhütte bauen (oder reparieren), auch ohne Taler und ohne Händler.
// Eigener kleiner Sonderauftrag (a.duty = { k: 'bruchholz' }), unabhängig von der Holzfäller-Logik im Kern.
//
//   Sim.bruchholz.need()     true, solange gesammelt werden muss
//   Sim.bruchholz.who()      der Sammler oder null
// Daten: BALANCE.bruchholz · Statistik: 'bruchholz' · Merker: S.flags.bruchholz (Erklärung kam schon)
// ---------------------------------------------------------------------------
BALANCE.bruchholz = { time: 16, n: 1, check: 3 };   // Sammeldauer je Gang (s), Bretter je Gang, Prüftakt (s)

Sim.bruchholz = (() => {
  const X = Sim.X, B = BALANCE.bruchholz;
  let tick = 0;
  const cost = () => (BUILDINGS.holzfaeller.cost || {}).bretter || 4;
  const need = () => {
    const S = Sim.S;
    return !!S && S.mode !== 'menu' && S.unlocked.includes('holzfaeller') && S.res.bretter < cost() &&
      !S.buildings.some(b => b.type === 'holzfaeller' && (b.prog < 1 || Sim.usable(b)));
  };
  const who = () => Sim.S.agents.find(a => a.duty && a.duty.k === 'bruchholz') || null;
  const fit = a => !a.duty && !a.arriving && !a.asleep && !(a.sick > 0) && !(a.hp < 0.5);
  // Der nächste stehende Baum am Rand der Alm (vom Lager aus gesehen); ohne Bäume ein Fleck abseits der Hütten
  function spot(home) {
    const S = Sim.S; let best = null, bd = 1e9;
    for (let i = 0; i < World.playTreeCount; i++) {
      if (S.trees[i] !== undefined) continue;
      const t = World.trees[i], d = dist2(t.x, t.z, home.x, home.z);
      if (d < bd) { bd = d; best = t; }
    }
    if (!best) return [home.x - 24, home.z - 6, home.x - 26, home.z - 6];
    const ang = Math.atan2(home.x - best.x, home.z - best.z);
    return [best.x + Math.sin(ang) * 1.6, best.z + Math.cos(ang) * 1.6, best.x, best.z];
  }
  X.DUTIES.bruchholz = a => {
    const S = Sim.S;
    if (!need() || X.isNight()) { X.endDuty(a, 'fertig'); return null; }
    const home = X.depot(a.x, a.z) || S.buildings[0]; if (!home) { X.endDuty(a, 'fertig'); return null; }
    if (X.gewitter()) return X.schutz(a);
    const p = spot(home), d = Sim.doorOf(home);
    return [X.go(p[0], p[1], 'Geht Bruchholz sammeln'), X.anim('gather', B.time, 'Sammelt Bruchholz am Waldrand', { fx: p[2], fz: p[3], snd: 'rustle' }),
      X.act('bruchTake'), X.go(d[0], d[1], 'Trägt Bruchholz heim'), X.act('bruchStore')];
  };
  X.GEWITTER_DIENST.bruchholz = 'leer';
  X.DUTY_END.bruchholz = a => { if (a.carry === 'korb') a.carry = null; if (a.plan.some(st => st.f === 'bruchTake' || st.f === 'bruchStore')) a.plan = []; };
  X.ACTIONS.bruchTake = a => { a.carry = 'korb'; };
  X.ACTIONS.bruchStore = a => {
    const S = Sim.S; if (a.carry !== 'korb') return;
    a.carry = null; S.res.bretter = (S.res.bretter || 0) + B.n; Sim.addStat('bruchholz', B.n);
    Bus.emit('produced', 'bretter', B.n, a);
    if (!need()) { X.endDuty(a, 'fertig'); a.plan = []; if (S.mode !== 'menu') Bus.emit('toast', 'Genug Bruchholz beisammen: Es reicht wieder für eine Holzfällerhütte.', 'good'); }
  };
  Sim.hooks.update.push((dt, S) => {
    tick -= dt; if (tick > 0) return; tick = B.check;
    if (!need() || X.isNight() || X.gewitter() || who()) return;
    // zuerst, wer keine Stelle hat (Vroni zuletzt); notfalls unterbricht einer seine Arbeit – die Stelle behält er
    const c = S.agents.filter(fit); if (!c.length) return;
    const rank = a => (a.job ? 2 : 0) + (a.base === 'vroni' ? 1 : 0);
    const a = c.sort((p, q) => rank(p) - rank(q))[0];
    X.releaseHolds(a); a.plan = []; a.carry = null; a.duty = { k: 'bruchholz' };
    if (!S.flags.bruchholz) { S.flags.bruchholz = true; Bus.emit('toast', `Kein Holz und keine Holzfällerhütte: ${a.name} sammelt Bruchholz am Waldrand. Das geht langsam – bau mit den ersten ${cost()} Brettern wieder eine Holzfällerhütte.`, 'warn'); }
  });
  Bus.on('state:new', () => { tick = 0; });
  return { need, who };
})();
