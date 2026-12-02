// ---------------------------------------------------------------------------
// ENTF (Logik): Ausgewähltes sofort töten bzw. zerstören – Bewohner, Wehrleute (auch mehrere), Vieh, Feinde, Wild, Gäste, Gebäude.
// Kein DOM, kein three.js – die Taste Entf sitzt in 6s_entf_view.js.
//
// Öffentliche API  Sim.entf
//   kill(auswahl)        auswahl = { kind, ref } wie UI.selection → { n, why }: n = Anzahl erledigt, why = Grund, wenn nichts ging
//   can(auswahl)         true, wenn es für diese Art einen Eintrag gibt (sagt nichts über den Erfolg)
//   kinds                Register: kinds[art] = (ref, S) => true (erledigt) | Zahl (so viele erledigt) | Text (Grund, warum nicht) | false
//                        Eigene Arten meldet ein Modul hier an: Sim.entf.kinds.meinding = (ref, S) => …
//
// Was bleibt, wie es ist:
//   Vroni und Sepp sterben auch hier nie – sie gehen zu Boden wie im Kampf (das Spiel braucht sie).
//   Almhaus, Kapelle und Stadel (BUILDINGS.x.fixed) bleiben als Ruine stehen, wie wenn sie im Spiel zerstört werden.
//   Händler, Hehler, Sträucher, Kadaver, Gräber, Steig und Gipfelkreuz lassen sich nicht beseitigen.
//
// Ursache 'entf' in den Ereignissen: agent:dead, cow:dead, pig:lost, building:destroyed (Feinde und Untote sterben wie im Kampf: foe:dead, zombie:dead).
// ---------------------------------------------------------------------------
Sim.entf = (() => {
  const CAUSE = 'entf';
  const toast = (t, k) => Bus.emit('toast', t, k);
  const has = (list, x) => Array.isArray(list) && list.includes(x);
  const pull = (list, x) => { const i = Array.isArray(list) ? list.indexOf(x) : -1; if (i < 0) return false; list.splice(i, 1); return true; };

  function killAgent(a, S) {
    if (!has(S.agents, a)) return false;
    const K = Sim.kampf;
    if (a.base === 'vroni' || a.base === 'sepp') {   // die beiden sterben nie: zu Boden wie im Kampf
      if (a.duty && a.duty.k === 'down') return `${a.name} liegt schon am Boden.`;
      K.hurtAgent(a, 1e6, CAUSE);
      return true;
    }
    return K.killAgent(a, CAUSE, `${a.name} ist tot.`);
  }

  const KINDS = {
    agent: killAgent,
    wehr: (ref, S) => { let n = 0, why = ''; for (const id of ref.ids.slice()) { const a = Sim.getA(id), r = a ? killAgent(a, S) : false; if (r === true) n++; else if (typeof r === 'string') why = r; } return n || why || false; },
    cow: (c, S) => {
      if (!has(S.cows, c)) return false;
      Sim.removeCow(c, CAUSE); Sim.addStat('entf.kuh', 1);
      Bus.emit('cow:dead', c, CAUSE);   // Kadaver bleibt liegen (25_kadaver.js)
      toast(`${c.name} ist tot.`, 'warn');
      return true;
    },
    foe: (f, S) => { const K = Sim.kampf; if (!has(S.foes, f) || !K.ai.alive(f)) return false; K.hurtFoe(f, f.hp + 1); return !!f.dead; },   // stirbt im nächsten Schritt wie im Kampf (foe:dead, Kadaver)
    eagle: () => Sim.hof && Sim.hof.hurtEagle ? Sim.hof.hurtEagle(Infinity) === 'down' : false,
    game: g => Sim.nahrung && Sim.nahrung.killGame ? Sim.nahrung.killGame(g) : false,
    zombie: (u, S) => { const Z = Sim.zombie; if (!Z || !has(S.zombies, u) || u.dead || u.state === 'dust') return false; Z.hurt(u, u.hp + 1); return !!u.dead; },
    guest: g => Sim.gaeste && Sim.gaeste.kill ? Sim.gaeste.kill(g) : false,
    sau: p => Sim.sau && Sim.sau.kill ? Sim.sau.kill(p) : false,
    dog: d => Sim.schafe && Sim.schafe.killDog ? Sim.schafe.killDog(d) : false,
    gdleut: (l, S) => !!S.gaudi && pull(S.gaudi.leut, l),   // Musikanten und Festgäste aus dem Tal
    zoll: (z, S) => pull(S.zoll, z),                        // Nebenleute ohne Streifenführer gehen von selbst zum Posten zurück
    krise: (f, S) => !!S.krise && pull(S.krise.zug, f),    // Flüchtlinge, Bettler, Soldaten am Rand der Alm
    building: (b, S) => {
      if (!has(S.buildings, b)) return false;
      const name = Sim.prop(b, 'name');
      if (BUILDINGS[b.type].fixed && !b.host) {
        if (Sim.hpOf(b) <= 0.05) return `${name} liegt schon in Trümmern.`;
        Sim.damage(b.id, 1e9, CAUSE);   // feste Bauten bleiben als Ruine stehen
        toast(`${name} liegt in Trümmern.`, 'warn');
        return true;
      }
      if (!Sim.damage(b.id, 1e9, CAUSE) || has(S.buildings, b)) Sim.demolish(b.id, true);   // zerstört, ohne Bretter zurück
      toast(`${name} ist zerstört.`, 'warn');
      return !has(S.buildings, b);
    },
  };
  const NOPE = { trader: 'Den Händler braucht die Alm noch.', hehler: 'Den Hehler braucht man noch.' };

  function kill(sel) {
    const S = Sim.S;
    if (!S || !sel || !sel.kind || S.mode === 'menu') return { n: 0, why: '' };
    const f = KINDS[sel.kind];
    if (!f) return { n: 0, why: NOPE[sel.kind] || 'Das lässt sich nicht beseitigen.' };
    const r = f(sel.ref, S);
    const n = r === true ? 1 : typeof r === 'number' ? r : 0;
    if (n) Sim.addStat('entf', n);
    return { n, why: typeof r === 'string' ? r : '' };
  }

  return { kill, can: sel => !!sel && !!KINDS[sel.kind], kinds: KINDS };
})();
