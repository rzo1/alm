// Drehbücher der Kampagne III „Schafe und Gletscher“ (src/6n_missionen3.js) – werden von tools/missionbot.mjs nachgeladen.
// Wie dort gilt: Jeder Bot benutzt nur sein Argument A (makeApi) – er läuft auch als Quelltext im Browser (tools/play-mission.mjs).
export const BOTS = {
  pass(A) {
    const S = A.S, Sim = A.Sim, id = A.stepId(); if (!id) return;
    const fold = A.built('schaeferei')[0];
    A.repairAll();
    if (id === 'schaeferei') { if (A.trader() && !S.tut.done.h) A.buyTo('bretter', 22); if (S.tut.done.h) A.need('schaeferei', 1, 7, -32); }
    if (id === 'holen' && fold && !Sim.schafe.trieb.status() && !Sim.stat('schafe.trieb')) Sim.schafe.trieb.start({ von: fold.id, ziel: 'pass', zweck: 'holen', helfer: 1 });
    if (id === 'streuner' && fold && Sim.staffOf(fold) < 2) Sim.setStaff(fold.id, 2);
    if (id === 'wettersturz' && fold) { const over = Sim.stat('berg.wetterstuerze') > 0 && !Sim.berg.storm(); if (!!fold.keep === over) Sim.schafe.keep(fold.id, !over); }
    if (id === 'sommer') {
      if (fold && S.sheep.length < 12) Sim.schafe.buy(fold.id, 12 - S.sheep.length);
      if (A.trader()) { if (!S.tut.done.h) A.buyTo('bretter', 14); if (!S.tut.done.p) A.buyTo('proviant', 80); }
    }
  },

  wolle(A) {
    const S = A.S, Sim = A.Sim, id = A.stepId(); if (!id) return;
    const fold = A.built('schaeferei')[0], web = A.built('webstube')[0];
    A.repairAll();
    if (A.trader() && S.res.proviant < 50) A.buyTo('proviant', 90);
    if (fold && Sim.staffOf(fold) < 2) Sim.setStaff(fold.id, 2);
    if (id !== 'schur') { A.annex('almhaus', 'webstube'); if (web && Sim.staffOf(web) < 2) Sim.setStaff(web.id, 2); }
    if (id === 'hahn') { A.need('wetterhahn', 1, 18, -8); if (A.trader() && !S.tut.done.h && A.any('wetterhahn').length) A.buyTo('bretter', 16); }
    // vor jedem Wettersturz in den Pferch, danach wieder hinaus
    if (fold) { const storm = !!Sim.berg.storm(); if (!!fold.keep !== storm) Sim.schafe.keep(fold.id, storm); }
    if (id === 'liefern' && A.trader()) A.sell('loden');
  },

  hirtenhund(A) {
    const S = A.S, Sim = A.Sim, K = Sim.kampf, id = A.stepId(); if (!id) return;
    const fold = A.built('schaeferei')[0];
    A.repairAll();
    if (A.trader() && S.res.proviant < 60) A.buyTo('proviant', 110);
    const attack = () => { const w = K.wehr(); if (!w.length || !S.foes.length) return; let best = null, bd = 1e9; for (const f of S.foes) { const d = Math.hypot(f.x - w[0].x, f.z - w[0].z); if (d < bd) { bd = d; best = f; } } const ids = w.filter(a => !(a.duty.mode === 'attack' && a.duty.foe === best.id)).map(a => a.id); if (ids.length) K.order(ids, { attack: best.id }); };
    if (id === 'hund' && fold && !S.dogs.length) Sim.schafe.buyDog(fold.id);
    if (id === 'herde' && fold && S.sheep.length < 22) Sim.schafe.buy(fold.id, 22 - S.sheep.length);
    if (id === 'anschlagen') A.defend(2);
    if (id === 'streife') {
      if (K.wehr().length < 2 && !Sim.stat('kampf.streifen')) { for (const a of S.agents) if (K.wehr().length < 2 && !a.job && !a.duty && a.base === 'knecht') K.muster(a.id); }
      else if (!Sim.stat('kampf.streifen')) K.patrol.preset('alm', K.wehr().map(a => a.id));
      if (K.threat()) { if (K.wehr().length < 4) K.muster('all'); attack(); }
    }
    if (id === 'unwetter') { if (fold && !S.schafe.cars.length && S.sheep.length < 20) Sim.schafe.buy(fold.id, 20 - S.sheep.length); }
    if (id === 'wolfszeit') {
      const over = Sim.stat('kampf.ueberfaelle') >= 5 && !S.foes.length && !K.pending();
      if (fold && !!fold.keep === over) Sim.schafe.keep(fold.id, !over);
      if (!over) { if (K.wehr().length < 4) K.muster('all'); attack(); }
      else { if (K.wehr().length) K.dismiss('all'); if (A.trader()) for (const k of ['fell', 'loden', 'wolle']) A.sell(k); if (fold && !S.schafe.cars.length && S.sheep.length < 20) Sim.schafe.buy(fold.id, 20 - S.sheep.length); }
    }
  },

  steinschlag(A) {
    const S = A.S, Sim = A.Sim, B = Sim.berg, id = A.stepId(); if (!id) return;
    A.repairAll();
    if (A.trader() && S.res.proviant < 60) A.buyTo('proviant', 110);
    // Sicherung bauen oder ausbessern; fehlt Material und der Händler ist da, wird nachgekauft
    const sec = (seg, art) => {
      const s = B.segments().find(q => q.id === seg); if (!s || s.job || (s.arten[art] || 0) >= 0.99) return;
      const o = B.options(seg).find(q => q.art === art); if (!o) return;
      if (o.ok) B.secure(seg, art); else if (A.trader()) for (const k in o.cost) if ((S.res[k] || 0) < o.cost[k]) Sim.buy(k, Math.ceil(o.cost[k] - (S.res[k] || 0)));
    };
    if (id === 'fuehrer') { const k = S.agents.find(a => a.name === 'Korbinian'); if (k && !Sim.schafe.guide()) Sim.schafe.setGuide(k.id); }
    if (id === 'stangen') sec('vorfeld', 'stangen');
    if (id === 'stege') { if (A.trader() && !S.tut.done.e) A.buyTo('eisen', 2); else { sec('zunge', 'steg'); sec('bruch', 'steg'); } }
    if (id === 'rinne') { if (A.trader() && !S.tut.done.e) A.buyTo('eisen', 3); else sec('joch', 'seil'); }
    // Klettersteig auf den Eiskogel: erst die Felsstufe, dann der Grat (vorher lässt sich der Grat gar nicht sichern)
    if (id === 'klettersteig') { if (A.trader() && !S.tut.done.e) A.buyTo('eisen', 6); else { sec('wand', 'seil'); if (S.tut.done.w) sec('grat', 'seil'); } }
    if (id === 'lahner') { sec('firn', 'verbau'); for (const q of ['vorfeld', 'zunge', 'bruch', 'joch']) if (B.segments().find(s => s.id === q).sicher < 0.3) sec(q, 'stangen'); }
  },

  trieb(A) {
    const S = A.S, Sim = A.Sim, B = Sim.berg, T = Sim.schafe.trieb, id = A.stepId(); if (!id) return;
    const fold = A.built('schaeferei')[0];
    A.repairAll();
    if (id === 'schur') { if (A.trader()) { A.sell('wolle'); A.sell('loden'); if (!S.tut.done.h) A.buyTo('bretter', 44); } return; }
    if (id === 'ruesten') {
      A.need('unterstand', 1, 22, -54);
      const s = B.segments().find(q => q.id === 'bruch'), o = B.options('bruch').find(q => q.art === 'steg');
      if (A.trader() && !S.tut.done.e) A.buyTo('eisen', 1);
      else if (s && !s.job && !(s.arten.steg >= 0.99) && o) { if (o.ok) B.secure('bruch', 'steg'); else if (A.trader()) for (const k in o.cost) if ((S.res[k] || 0) < o.cost[k]) Sim.buy(k, Math.ceil(o.cost[k] - (S.res[k] || 0))); }
      return;
    }
    const t = T.status();
    if (t && t.decision) T.decide('warten');
    if (!t && fold && Sim.stat('sold.schafe') < 22 && id !== 'woelfe' && id !== 'heim') {
      const adults = S.sheep.filter(q => !(q.lamb > 0)).length;
      if (adults + Sim.stat('sold.schafe') < 22 && !S.schafe.cars.length) Sim.schafe.buy(fold.id, 22 - adults - Sim.stat('sold.schafe'));
      else if (!S.schafe.cars.length && (T.plan({ von: fold.id, ziel: 'pass', zweck: 'verkauf', helfer: 2 }).fuehrer || !S.schafe.guide)) T.start({ von: fold.id, ziel: 'pass', zweck: 'verkauf', helfer: 2 });   // erst, wenn Korbinian vom Steigbau zurück ist
    }
    if (id === 'woelfe') A.defend(2);
  },

  eis(A) {
    const S = A.S, Sim = A.Sim, B = Sim.berg, id = A.stepId(); if (!id) return;
    const fold = A.built('schaeferei')[0], k = B.kreuz();
    A.repairAll();
    if (A.trader()) { A.sell('loden'); A.sell('wolle'); }
    if (id === 'stiften') {
      // Eisen fürs Kreuz und fürs Seil am Grat, ein Bergzeug für den dritten Träger; dann das Seil ausbessern (sonst ist der Klettersteig zu) und stiften
      if (A.trader() && !S.tut.done.e) A.buyTo('eisen', 5);
      if (A.trader() && !S.tut.done.bz) A.buyTo('bergzeug', 2);
      const s = B.segments().find(q => q.id === 'grat'), o = B.options('grat').find(q => q.art === 'seil');
      if (S.tut.done.e && s && !s.job && (s.arten.seil || 0) < 0.99 && o && o.ok) B.secure('grat', 'seil');
      if (S.tut.done.e && k.st === 0 && (s.job || s.arten.seil >= 0.99)) B.kreuzStart();
    }
    if (id === 'tragen' && A.trader()) { if (!S.tut.done.h) A.buyTo('bretter', 70); if (!S.tut.done.p) A.buyTo('proviant', 240); }
    if (fold) { const storm = !!B.storm(); if (!!fold.keep !== storm) Sim.schafe.keep(fold.id, storm); }
    if (id === 'vorboten' && S.tut.done.l) { const s = B.segments().find(q => q.id === 'firn'), o = B.options('firn').find(q => q.art === 'verbau'); if (s && !s.job && (s.arten.verbau || 0) < 0.9 && o && o.ok) B.secure('firn', 'verbau'); }
    if (fold && !S.schafe.cars.length && S.sheep.length < 12 && S.season !== 'winter') Sim.schafe.buy(fold.id, 12 - S.sheep.length);
    if (id === 'weihe' && k.st === 4) B.kreuzWeihe();
  },
};
