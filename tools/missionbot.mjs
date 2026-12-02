// Drehbücher der Missionen: je Mission ein „Bot“, der – alle paar Sekunden aufgerufen – am Spielzustand abliest, was im
// laufenden Schritt zu tun ist, und es über die öffentlichen Schnittstellen erledigt. Dieselben Funktionen laufen
//   – ohne Browser in den Logiktests (tools/test/kampagne.test.mjs, tools/missionsim.mjs) und
//   – im Browser (tools/play-mission.mjs; dort werden makeApi und der Bot als Quelltext in die Seite gegeben).
// Deshalb: makeApi und die Bots dürfen nur ihr Argument benutzen (keine Importe, keine äußeren Variablen).

// A = Zugriff für die Bots. ALM = { Sim, Terrain, MISSIONS, Game? }; im Browser wird über Game.startPlacing/confirmPlacing gebaut.
export function makeApi(ALM, browser) {
  const Sim = ALM.Sim;
  const A = {
    Sim, ALM, browser: !!browser,
    get S() { return Sim.S; },
    // Id des laufenden Schritts – nur während der Zielphase (sonst null: Gespräch läuft)
    stepId() { const S = Sim.S, m = ALM.MISSIONS[S.mission], st = m && m.steps[S.tut.step]; return st && S.tut.phase === 'goals' ? st.id : null; },
    built: t => Sim.builtOf(t),
    any: t => Sim.S.buildings.filter(b => b.type === t),
    find(type, cx, cz, rots) {
      for (let r = 0; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.3) for (const rot of rots || [0]) {
        const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r);
        if (Sim.canPlace(type, x, z, rot).ok) return [x, z, rot];
      }
      return null;
    },
    build(type, cx, cz, rots) {
      if (!Sim.S.unlocked.includes(type) || !Sim.canAfford(type)) return false;
      const p = A.find(type, cx, cz, rots); if (!p) return false;
      if (!browser) return !!Sim.place(type, p[0], p[1], p[2]);
      const G = ALM.Game; if (G.placing) G.startPlacing(G.placing.type);   // offenen Baumodus schließen
      G.startPlacing(type); const pl = G.placing; if (!pl) return false;
      pl.x = p[0]; pl.z = p[1]; pl.rot = p[2]; pl.touched = true; G.confirmPlacing(false);
      if (G.placing) { G.startPlacing(type); return false; }
      return true;
    },
    // baut, bis es n Stück gibt (im Bau zählt mit)
    need(type, n, cx, cz, rots) { return A.any(type).length >= n || (A.build(type, cx, cz, rots), false); },
    trader: () => !!Sim.S.trader && Sim.S.trader.state === 'waiting',
    sell(res, keep) { const n = Math.floor(Sim.S.res[res] || 0) - (keep || 0); return n > 0 ? Sim.sell(res, n) : 0; },
    buyTo(res, n) { const d = Math.ceil(n - (Sim.S.res[res] || 0)); return d > 0 ? Sim.buy(res, d) : 0; },
    cows(n) { for (const st of Sim.builtOf('stall')) while (Sim.S.cows.length < n && !Sim.cowBlock(st.id)) Sim.buyCow(st.id); },
    upgrade(type) { const b = Sim.builtOf(type)[0]; if (b && !b.lvl && !b.up) Sim.upgrade(b.id); },
    annex(host, type) { const h = Sim.builtOf(host)[0]; if (h && !A.any(type).length) Sim.addAnnex(h.id, type); },
    repairAll() { for (const b of Sim.S.buildings.slice()) if (b.prog >= 1 && Sim.hpOf(b) < 1 && !(b.fire > 0)) Sim.repair(b.id); },
    // Wehr: alle aufbieten und auf den nächsten Feind hetzen; ist die Gefahr vorbei, wieder entlassen
    defend(min) {
      const K = Sim.kampf, S = Sim.S;
      if (K.threat() || K.pending()) {
        if (K.wehr().length < (min || 3)) K.muster('all');
        const w = K.wehr(); if (!w.length || !S.foes.length) return;
        const cx = w.reduce((s, a) => s + a.x, 0) / w.length, cz = w.reduce((s, a) => s + a.z, 0) / w.length;
        let best = null, bd = 1e9; for (const f of S.foes) { const d = Math.hypot(f.x - cx, f.z - cz); if (d < bd) { bd = d; best = f; } }
        // nur wer noch nicht auf diesen Feind angesetzt ist: Jeder Angriffsbefehl setzt die Schlagpause neu – wer ihn ständig wiederholt, schlägt nie zu
        const ids = w.filter(a => !(a.duty.mode === 'attack' && a.duty.foe === best.id)).map(a => a.id); if (ids.length) K.order(ids, { attack: best.id });
      } else if (K.wehr().length && Sim.stat('kampf.ueberfaelle') > 0) K.dismiss('all');
    },
    shelter() { if (!Sim.cowsSheltered()) Sim.komfort.ringAll(true); },
  };
  return A;
}

export const BOTS = {
  tutorial(A) {
    const S = A.S, Sim = A.Sim, id = A.stepId(); if (!id) return;
    if (id === 'kamera') { S.flags.camPan = S.flags.camZoom = S.flags.camRot = true; }
    if (id === 'holz') A.need('holzfaeller', 1, -36, -6);
    if (id === 'wohnen') A.need('wohnhuette', 1, 10, -16);
    if (id === 'kuehe') { if (A.need('weide', 1, 30, -22) && A.need('stall', 1, 26, -6)) A.cows(3); }
    if (id === 'sennerei') A.need('sennerei', 1, 12, 2);
    if (id === 'keller') A.need('kaesekeller', 1, -2, -24);
    if (id === 'holunder') A.need('sudhuette', 1, 22, 22);
    if (id === 'beduerfnisse') { S.flags.inspectedResident = true; if (S.ration < 1) Sim.setRation(1); }
    if (id === 'feuer') A.need('feuerstelle', 1, -4, -18);
    if (id === 'gewitter') A.shelter();
    if (id === 'gewitter2' && ['clear', 'cloudy'].includes(S.weather.type)) Sim.komfort.ringAll(false);
    if (id === 'wolf') {
      A.shelter();
      const sepp = S.agents.find(a => a.base === 'sepp');
      if (S.flags.wolfDa && S.foes.length) { if (!Sim.kampf.wehr().length) Sim.kampf.muster(sepp.id); Sim.kampf.order([sepp.id], { attack: S.foes[0].id }); }
      else if (S.flags.wolfDa) { if (!S.tut.done.auf) Sim.kampf.muster(sepp.id); else Sim.kampf.dismiss('all'); }
    }
    if (id === 'markt' && A.trader()) { A.sell('bergkaese'); A.sell('sirup'); }
  },

  sommer(A) {
    const S = A.S, Sim = A.Sim, id = A.stepId(); if (!id) return;
    A.repairAll();
    if (id === 'ausbau') A.upgrade('wohnhuette');
    if (id === 'stall2') { if (A.need('stall', 2, 28, 9)) { A.cows(8); A.need('weide', 2, 44, 2); } }
    if (id === 'fischer') A.need('fischer', 1, 48, 18, [0, 1, 2, 3]);
    if (id === 'kueche') {
      A.need('huehnerstall', 1, -20, 4);
      const hs = A.built('huehnerstall')[0]; if (hs) while (S.hens.length < 4 && Sim.hof.buyHen(hs.id));
      A.upgrade('almhaus'); A.annex('almhaus', 'kueche');
      if (A.trader() && S.res.mehl < 4 && Sim.stat('cooked') < 2) A.buyTo('mehl', 6);
    }
    if (id === 'hahn') { A.need('wetterhahn', 1, 18, -8); A.cows(10); }
    if (id === 'hochwasser') for (const f of A.built('fischer')) if (!f.shore) Sim.events.shore(f.id);
    if (id === 'woelfe') { A.shelter(); A.defend(3); }
    if (id === 'herbst') {
      A.cows(10);
      if (A.trader()) { A.sell('sirup'); A.sell('bergkaese', 8); A.sell('schmarrn'); A.sell('kuchen'); A.sell('nocken'); if (S.cows.length >= 10) A.buyTo('proviant', 62); }
    }
  },

  bluete(A) {
    const S = A.S, Sim = A.Sim, id = A.stepId(); if (!id) return;
    A.repairAll();
    const ku = A.built('kueche')[0]; if (ku && Sim.hof.recipeOn(ku, 'kuchen')) Sim.hof.setRecipe(ku.id, 'kuchen', false);
    if (A.trader()) { A.sell('sirup'); A.sell('bergkaese', 2); if (S.res.proviant < 30) A.buyTo('proviant', 50); }
    if (id === 'auftrag') A.need('bruecke', 1, 55, 38, [0, 1]);
    if (id === 'ostalm') { if (A.need('almhuette', 1, 72, 34, [0, 1, 2, 3]) && A.built('almhuette').length) A.need('sudhuette', 2, 66, 26, [0, 1, 2, 3]); }
    if (id === 'jagd') A.need('jagdhuette', 1, 78, 20, [0, 1, 2, 3]);
    if (id === 'fieber') { if (A.trader() && S.res.medizin < 1 && (Sim.events.sick().some(a => !a.med) || !S.tut.done.m)) A.buyTo('medizin', 2); Sim.setRation(Sim.events.sick().length ? 2 : 1); }
    if (id === 'gasthaus') { A.need('wirtshaus', 1, 74, 50, [0, 1, 2, 3]); if (Sim.gaeste.serves('sirup')) Sim.gaeste.setServe('sirup', false); }
  },

  schulden(A) {
    const S = A.S, Sim = A.Sim, id = A.stepId(); if (!id) return;
    A.repairAll();
    if (A.trader()) { for (const k of ['bergkaese', 'sirup', 'wildbret', 'kuchen', 'schmarrn', 'nocken']) A.sell(k); if (S.res.proviant < 30) A.buyTo('proviant', 50); }
    if (id === 'wacht') {
      A.need('wachturm', 1, 2, 30); A.annex('almhaus', 'waffenkammer');
      if (A.trader() && A.any('waffenkammer').length) { const g = Math.floor(S.res.gewehr) + S.agents.filter(a => a.duty && a.duty.arm === 'gewehr').length; if (g < 2) Sim.buy('gewehr', 2 - g); A.buyTo('munition', 12); }
    }
    if (id === 'diebe') { A.shelter(); A.defend(3); }
  },

  markttag(A) {
    const S = A.S, Sim = A.Sim, id = A.stepId(); if (!id) return;
    A.repairAll();
    // Käse und Sirup gehören dem Markt: in der Küche nur noch Schmarrn, im Gasthaus nichts von der Lieferung
    const ku = A.built('kueche')[0]; if (ku) for (const r of ['kuchen', 'nocken']) if (Sim.hof.recipeOn(ku, r)) Sim.hof.setRecipe(ku.id, r, false);
    for (const k of ['bergkaese', 'sirup', 'wildbret']) if (Sim.gaeste.serves(k)) Sim.gaeste.setServe(k, false);
    if (A.trader() && S.res.proviant < 90) A.buyTo('proviant', 120);
    if (id === 'ruesten' && A.trader()) { const g = Math.floor(S.res.gewehr) + S.agents.filter(a => a.duty && a.duty.arm === 'gewehr').length; if (g < 4) Sim.buy('gewehr', 4 - g); A.buyTo('munition', 34); }
    if (id === 'ueberfall') { A.shelter(); A.defend(6); }
    if (id === 'markttag' && A.trader()) for (const k of ['bergkaese', 'sirup', 'wildbret']) A.sell(k);
  },

  // ------------------------------ Kampagne II „Speck und Gaudi“ ------------------------------
  sauwetter(A) {
    const S = A.S, Sim = A.Sim, id = A.stepId(); if (!id) return;
    A.repairAll();
    if (A.trader()) { A.sell('sirup'); A.sell('bergkaese', 2); if (S.res.proviant < 40) A.buyTo('proviant', 70); }
    if (id === 'stall') A.need('saustall', 1, -50, 30, [0, 1, 2, 3]);
    if (id === 'molke') for (const b of A.built('saustall')) while (Sim.stat('sau.gekauft') < 2 && Sim.sau.buyPig(b.id));
    if (id === 'regen') for (const t of ['wirtshaus', 'almhuette']) for (const b of A.built(t)) if (!b.shore) Sim.events.shore(b.id);
    if (id === 'futter') for (const b of A.built('sennerei')) if (Sim.staffOf(b) < 2) Sim.setStaff(b.id, 2);
    if (id === 'rotlauf') {
      const sick = S.pigs.filter(p => p.sick > 0);
      if (A.trader() && S.res.medizin < 1 && (sick.length || !S.tut.done.m)) A.buyTo('medizin', 1);
      for (const p of sick) Sim.sau.treat(p.id);
    }
    if (id === 'herbst') for (const b of A.built('saustall')) while (S.pigs.length < 5 && Sim.sau.buyPig(b.id));
  },

  rauch(A) {
    const S = A.S, Sim = A.Sim, id = A.stepId(); if (!id) return;
    A.repairAll();
    if (A.trader() && S.res.proviant < 40) A.buyTo('proviant', 70);
    // geschlachtet wird, solange für die Lieferung noch Fleisch fehlt
    const hams = A.built('raeucherkammer').reduce((n, b) => n + Sim.sau.smokehouse(b.id).hams.length, 0);
    if (Sim.stat('sold.speck') + S.res.speck + hams + S.res.fleisch < 27) Sim.sau.slaughter('ripe');
    if (id !== 'schlachten') {
      A.annex('almhaus', 'raeucherkammer');
      const w = A.built('wirtshaus')[0];   // eine zweite Kammer im Gasthaus verdoppelt den Durchsatz
      if (id === 'liefern' && w && A.any('raeucherkammer').length < 2) Sim.addAnnex(w.id, 'raeucherkammer');
    }
    if (id === 'holz') { const h = A.built('holzfaeller')[0]; if (h && h.area) Sim.wald.clearArea(h.id); }
    if (id === 'funken') for (const b of A.built('raeucherkammer')) if (!b.safe) Sim.sau.setSafe(b.id, true);
    if (id === 'dieb') { A.shelter(); A.defend(3); }
    if (id === 'liefern' && A.trader()) A.sell('speck');
  },

  wirt(A) {
    const S = A.S, Sim = A.Sim, id = A.stepId(); if (!id) return;
    A.repairAll();
    if (A.trader()) { if (S.res.proviant < 40) A.buyTo('proviant', 70); if (S.res.mehl < 6) A.buyTo('mehl', 12); }
    const inn = A.built('wirtshaus')[0], far = b => !inn || Math.hypot(b.x - inn.x, b.z - inn.z) >= 36;
    if (id === 'jause' && !Sim.gaeste.serves('speck')) Sim.gaeste.setServe('speck', true);
    if (id === 'geruch') {
      if (!A.any('saustall').some(far)) A.build('saustall', -50, 30, [0, 1, 2, 3]);
      else if (A.built('saustall').some(far)) for (const b of A.any('saustall')) if (!far(b)) Sim.demolish(b.id);
    }
    if (id !== 'jause' && id !== 'geruch') {
      if (S.res.fleisch < 4) Sim.sau.slaughter('ripe');
      const ku = A.built('kueche')[0]; if (ku) for (const r of ['kuchen', 'nocken']) if (Sim.hof.recipeOn(ku, r)) Sim.hof.setRecipe(ku.id, r, false);
      for (const b of A.built('saustall')) while (S.pigs.length < 4 && Sim.sau.buyPig(b.id));
    }
    if (id === 'konkurrent') A.need('lager_gaeste', 1, 84, 56, [0, 1, 2, 3]);
  },

  musikanten(A) {
    const S = A.S, Sim = A.Sim, G = Sim.gaudi, id = A.stepId(); if (!id) return;
    A.repairAll();
    if (A.trader() && S.res.proviant < 40) A.buyTo('proviant', 70);
    // Speck und Schnaps gehören dem Xaver: nichts davon ins Gasthaus
    for (const k of ['speck', 'schnaps']) if (Sim.gaeste.serves(k)) Sim.gaeste.setServe(k, false);
    if (S.res.fleisch < 4) Sim.sau.slaughter('ripe');
    const tanz = () => { const f = G.fest(); return f && f.art === 'tanz' ? f : null; };
    if (id === 'tanzboden') { A.need('tanzboden', 1, 0, 14, [0, 1]); A.annex('almhaus', 'brennerei'); }
    if (id === 'schnaps') for (const b of A.built('tanzboden')) if (!b.musi) G.setEvening(b.id, true);
    if (id === 'feierabend' && Sim.stat('gaudi.abende') > 0) for (const b of A.built('tanzboden')) if (b.musi) G.setEvening(b.id, false);   // ein Abend genügt
    if (id === 'kapelle' && !tanz()) G.plan('tanz', { in: 0, tafel: 1, schnaps: false, musi: 2 });
    if (id === 'gewitter') { const f = tanz(); if (f && f.day <= S.flags.k2sturm) G.cancel(); if (!tanz()) G.plan('tanz', { in: 1, tafel: 1, schnaps: false, musi: 2 }); }
    if ((id === 'arbeit' || id === 'tanzabend') && !tanz() && !Sim.stat('gaudi.feste.tanz')) G.plan('tanz', { in: 0, tafel: 1, schnaps: false, musi: 2 });
    if (id === 'liefertag' && A.trader()) { A.sell('schnaps'); A.sell('speck'); }
  },

  almfest(A) {
    const S = A.S, Sim = A.Sim, G = Sim.gaudi, id = A.stepId(); if (!id) return;
    A.repairAll();
    if (A.trader()) { if (S.res.proviant < 50) A.buyTo('proviant', 90); if (S.res.mehl < 8) A.buyTo('mehl', 14); }
    // was aufs Fest gehört, bleibt im Gasthaus gesperrt
    for (const k of ['speck', 'bergkaese', 'schnaps', 'sirup', 'knoedel', 'braten', 'kuchen']) if (Sim.gaeste.serves(k)) Sim.gaeste.setServe(k, false);
    if (S.res.fleisch < 6) Sim.sau.slaughter('ripe');
    const kw = () => { const f = G.fest(); return f && f.art === 'kirchweih' ? f : null; };
    if (!kw() && !Sim.stat('gaudi.feste.kirchweih')) G.plan('kirchweih', { day: Math.max(3, S.day), tafel: 2, schnaps: true, musi: 4 });
    if (id === 'woelfe') { for (const b of A.built('saustall')) if (!b.shut) Sim.sau.setShut(b.id, true); A.shelter(); A.defend(3); }
    if (id === 'fieber') { if (A.trader() && S.res.medizin < 1 && (Sim.events.sick().some(a => !a.med) || !S.tut.done.m)) A.buyTo('medizin', 2); Sim.setRation(Sim.events.sick().length ? 2 : 1); }
    else if (S.ration > 1) Sim.setRation(1);   // üppig nur, solange jemand krank ist
    if (id === 'diebe') { A.shelter(); A.defend(4); }
  },
};

// Spielt eine Mission ohne Browser bis zum Sieg (oder bis max Sekunden Spielzeit): g = boot(id, seed, { missions: true }) aus dem Test-Harness.
// Liefert { won, lost, t, steps: [[schrittId, sekunden]] }.
// Drehbücher weiterer Kampagnen liegen in eigenen Dateien (tools/missionbot3.mjs …: `export const BOTS = { missionsId(A) { … } }`)
for (const f of ['./missionbot3.mjs', './missionbot4.mjs', './missionbot5.mjs']) {
  try { Object.assign(BOTS, (await import(f)).BOTS); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
}
export function playHeadless(g, id, max = 6000, log) {
  const A = makeApi(g, false), bot = BOTS[id], steps = [];
  let t = 0, last = null, t0 = 0;
  while (t < max && !g.ui.won && !g.ui.lost) {
    bot(A);
    for (let i = 0; i < 60; i++) { g.Sim.update(1 / 30); g.Tutorial.update(1 / 30, false); if (g.ui.won || g.ui.lost) break; }
    t += 2;
    const st = g.MISSIONS[id].steps[g.Sim.S.tut.step], cur = st ? st.id : 'ende';
    if (cur !== last) { if (last) { steps.push([last, t - t0]); if (log) log(`${last.padEnd(14)} ${String(t - t0).padStart(5)} s   Tag ${g.Sim.S.day}, ${g.Sim.S.clock.toFixed(1)} Uhr · ${['taler', 'bretter', 'proviant', 'bergkaese', 'sirup', 'wildbret', 'speck', 'schnaps'].map(k => k.slice(0, 4) + ' ' + Math.floor(g.Sim.S.res[k])).join(' ')} · ${g.Sim.S.agents.length} Leute, ${g.Sim.S.cows.length} Kühe`); } last = cur; t0 = t; }
  }
  if (!g.ui.won && last) steps.push([last + ' (offen)', t - t0]);
  return { won: g.ui.won, lost: g.ui.lost, t, steps };
}
