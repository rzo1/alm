// Drehbücher der Kampagne IV „Schmugglerwaren“ (wird von tools/missionbot.mjs nachgeladen).
// Wo eine Mission mehrere Lösungswege hat, wählt die Umgebungsvariable ALM_WEG den Weg des Bots:
//   doppelspiel   list (Vorgabe) | verrat | geld
//   bande         list (Vorgabe) | gewalt
//   zoellner      list (Vorgabe) | geld | gewalt
//   ueberberge    list (Vorgabe: Sühnegeld, „reingewaschen“) | gewalt (Strafexpedition abwehren) | flucht (stillhalten)
// z. B.  ALM_WEG=gewalt node tools/missionsim.mjs zoellner   ·   ALM_WEG=gewalt node tools/play-mission.mjs zoellner <ordner> low
// In den Tests setzt man globalThis.ALM_WEG. Für den Browser (play-mission gibt den Quelltext des Bots in die Seite) trägt toString()
// die Helfer und den gewählten Weg mit – deshalb dürfen HELFER und die Drehbücher nur ihre Argumente benutzen.
const wegNow = () => (globalThis.ALM_WEG || (typeof process !== 'undefined' && process.env && process.env.ALM_WEG) || 'list');

// H = Handgriffe eines Schwärzers, wie sie ein Spieler über Schwärzerbuch und Auswahl hat
const HELFER = (A, WEG) => {
  const Sim = A.Sim, M = Sim.schmuggel, K = Sim.kampf, S = A.S;
  const sw = k => Sim.stat('schmuggel.' + k);
  const H = {
    weg: WEG, M, K, sw,
    brought: () => M.WAREN.reduce((n, k) => n + sw('ware.' + k), 0),
    sold: () => M.WAREN.reduce((n, k) => n + sw('verkauft.' + k), 0),
    streifen: () => S.zoll.filter(z => !z.rz && !z.lead),
    running: art => M.runs().some(r => !art || r.art === art),
    // Sekunden, bis die Uhr die Stunde h zeigt (nachts läuft sie schneller)
    secTo(h) { let c = S.clock, t = 0; for (let i = 0; i < 200 && (h - c + 24) % 24 > 0.13; i++) { t += (c >= 21 || c < 5 ? 30 / 2.6 : 30) * 0.25; c = (c + 0.25) % 24; } return t; },
    // Schätzung wie mit Ausguck und Blick auf die Karte: Steht eine Streife am Steig, wenn die Träger mit Ware herüberkommen?
    safe(pid, holen) {
      if (M.status().frei) return true;
      const p = M.paths().find(q => q.id === pid), hub = M.hub(); if (!p || !hub) return false;
      const d = Sim.doorOf(hub), t0 = 12 + Math.hypot(p.x - d[0], p.z - d[1]) / 2.6, lo = holen ? t0 - 8 : t0 + 45, hi = holen ? t0 + 45 : t0 + 110;
      const hits = (x, z, wps, t) => { for (const w of wps) { t += Math.hypot(w[0] - x, w[1] - z) * 1.25 / 2.6; if (w[2] === pid && t - 14 < hi && t + 60 > lo) return true; t += 22; x = w[0]; z = w[1]; } return false; };
      for (const z of H.streifen()) {
        if (z.st === 'jagd' || z.st === 'sichern' || z.st === 'kontrolle' || z.st === 'neugier') return false;
        const rest = (z.wp || []).slice(z.wi).map(w => [w[0], w[1], w[3]]);
        if (z.st === 'schau') { if (rest.length && rest[0][2] === pid && z.t + 14 > lo) return false; if (hits(z.x, z.z, rest.slice(1), z.t)) return false; }
        else if (hits(z.x, z.z, rest, 0)) return false;
      }
      const post = M.border().post;
      for (const dd of S.schmuggel.dienste) {
        if (S.zoll.some(z => z.d === dd.id)) continue;
        const t = H.secTo(dd.um); if (t > hi) continue;
        const wps = dd.order.map(id => { const q = M.paths().find(x => x.id === id); return [q.x, q.z, id]; });
        if (hits(post.x, post.z, wps, t)) return false;
      }
      return true;
    },
    // Einen Gang schicken, wenn keiner läuft: ware = { sorte: n }; o = { pfad, max (Träger), helfer, ziel, wild (ohne Blick auf die Streifen), bedeckung, modus }
    gang(ware, o) {
      o = o || {};
      if (H.running('gang')) return null;
      const known = M.paths().filter(p => p.known).map(p => p.id), order = o.pfad ? [o.pfad] : ['w', 'o', 'n', 'pass'].filter(id => known.includes(id));
      const pid = order.find(id => o.wild || H.safe(id)); if (!pid) return null;
      const free = S.agents.filter(a => M.canCarry(a) && a.base !== 'sepp'), hn = Math.min(o.helfer || 0, M.status().helfer);
      let load = 0; const w = {}; for (const k in ware) if (ware[k] > 0) { w[k] = ware[k]; load += ware[k] * (k === 'saccharin' ? 0.5 : 1); }
      let n = Math.min(o.max || 4, free.length - (o.bedeckung || 0), Math.ceil((load - hn * 6) / 6)); if (n < 1 && !hn) return null; n = Math.max(n, hn ? 0 : 1);
      // passt nicht alles auf die Kraxen, bleibt der Rest für den nächsten Gang
      let cap = (n + hn) * 6; for (const k of Object.keys(w)) { const last = k === 'saccharin' ? 0.5 : 1, fit = Math.min(w[k], Math.floor(cap / last + 1e-6)); if (fit > 0) { w[k] = fit; cap -= fit * last; } else delete w[k]; }
      if (!Object.keys(w).length) return null;
      const tausch = {}; let kost = 0; for (const k in w) kost += w[k] * M.cost(k);
      if (o.tausch || S.res.taler < kost + 25) for (const k of M.tauschWaren()) tausch[k] = Math.max(0, Math.floor(S.res[k] || 0) - (k === 'bergkaese' ? 2 : 0));
      const bed = o.bedeckung ? K.wehr().slice(0, o.bedeckung).map(a => a.id) : undefined;
      return M.send({ pfad: pid, traeger: free.slice(0, n).map(a => a.id), helfer: hn, ware: w, tausch, ziel: o.ziel || 0, modus: o.modus, alarm: 'abwerfen', bedeckung: bed });
    },
    // Was zu einem Ziel von n Stück noch fehlt, in dieser Mischung holen (mix = { sorte: anteil })
    holen(n, mix, o) {
      const pending = M.runs().filter(r => r.art === 'gang').reduce((s, r) => s + Object.keys(r.ware).reduce((q, k) => q + r.ware[k], 0), 0), need = n - H.brought() - pending; if (need <= 0) return null;
      const keys = Object.keys(mix), sum = keys.reduce((s, k) => s + mix[k], 0), w = {}; let left = need;
      keys.forEach((k, i) => { const q = i === keys.length - 1 ? left : Math.min(left, Math.round(need * mix[k] / sum)); w[k] = q; left -= q; });
      return H.gang(w, o);
    },
    stashes: () => M.stashes().filter(s => s.fertig && !s.fern).sort((p, q) => q.guete - p.guete),
    hideAll(skip) { for (const k of M.WAREN) for (const s of H.stashes()) if (s.id !== skip && S.res[k] >= 1) M.hide(s.id, k, 99); },
    offen: () => M.WAREN.reduce((n, k) => n + Math.floor(S.res[k] || 0), 0),
    sell(keys, max) { if (!M.fence().da) return 0; let n = 0; for (const k of keys || M.WAREN) { const q = Math.min(M.vorrat(k), max === undefined ? 999 : max - n); if (q > 0) n += M.sellFence(k, q); } return n; },
    // Wehr: n Leute aufbieten (nie Träger, nie der Sepp) · auf den nächsten Feind hetzen · entlassen
    muster(n) { for (const a of S.agents) { if (K.wehr().length >= n) break; if (K.eligible(a) && !a.duty && a.base !== 'sepp') K.muster(a.id); } return K.wehr().length; },
    fight() { const w = K.wehr(); if (!w.length || !S.foes.length) return false; const cx = w.reduce((s, a) => s + a.x, 0) / w.length, cz = w.reduce((s, a) => s + a.z, 0) / w.length; let best = null, bd = 1e9; for (const f of S.foes) { const d = Math.hypot(f.x - cx, f.z - cz); if (d < bd) { bd = d; best = f; } } K.order(w.map(a => a.id), { attack: best.id }); return true; },
    heim() { if (K.wehr().length && !S.foes.length) K.dismiss('all'); },
    // Abwehr aus der Stellung: geschlossen am Sammelpunkt (beim Wachturm) warten und erst feuern, wenn der Feind heran ist
    stellung(n, x, z, nah) {
      H.muster(n); const w = K.wehr(); if (!w.length) return;
      const near = S.foes.some(f => Math.hypot(f.x - x, f.z - z) < (nah || 42));
      if (near) H.fight(); else if (w.some(a => Math.hypot(a.x - x, a.z - z) > 9 && !(a.duty.mode === 'move'))) K.order(w.map(a => a.id), { move: [x, z] });
    },
  };
  return H;
};

const SCRIPTS = {
  grenze(A, H) {
    const S = A.S, M = H.M, id = A.stepId(); if (!id) return;
    A.repairAll();
    if (id === 'kammer') A.need('kraxenkammer', 1, -30, -20, [0, 1, 2, 3]);
    if (id === 'steig' && !M.paths().some(p => p.known) && !S.agents.some(a => a.duty && a.duty.role === 'kund')) M.scout('w');
    if (id === 'streife' && !M.patrols().known && !S.agents.some(a => a.duty && a.duty.role === 'ausguck')) M.watch();
    if (id === 'gang') H.holen(12, { salz: 1 });
    if (id === 'xaver') H.sell(['salz']);
  },

  salz(A, H) {
    const S = A.S, M = H.M, id = A.stepId(); if (!id) return;
    A.repairAll();
    if (id === 'tausch') H.holen(12, { salz: 1 }, { tausch: true });
    if (id === 'hehler') H.sell(['salz'], 12);
    if (id === 'vollmond') { if (S.flags.k4dunkel || M.lage().sicht < 12) H.holen(30, { salz: 1 }, { tausch: true, wild: !S.flags.k4dunkel }); }
    if (id === 'kaffee') { if (H.sw('ware.salz') < 30) H.gang({ salz: 30 - H.sw('ware.salz') }, { tausch: true }); else if (H.sw('ware.kaffee') < 8) H.gang({ kaffee: 8 - H.sw('ware.kaffee') }, { tausch: true }); }
    if (id === 'liefern') {
      H.sell(['salz', 'kaffee']);
      // ging unterwegs etwas verloren (Abwurf, Sturz), wird nachgeholt
      const s = 30 - H.sw('verkauft.salz') - M.vorrat('salz'), k = 8 - H.sw('verkauft.kaffee') - M.vorrat('kaffee');
      if (s > 0 || k > 0) H.gang({ salz: Math.max(0, s), kaffee: Math.max(0, k) }, { tausch: true });
    }
  },

  versteck(A, H) {
    const S = A.S, M = H.M, id = A.stepId(); if (!id) return;
    A.repairAll();
    const boden = A.any('versteck_boden')[0], nische = A.built('versteck_nische')[0];
    if (id === 'kreuz') { A.need('versteck_kreuz', 1, -22, -34, [0, 1, 2, 3]); const h = A.built('heustadel')[0]; if (!boden && h) M.buildStash('versteck_boden', h.id); }
    if (id === 'zeuge') { M.setHouse('kaffee', false); M.setHouse('tabak', false); H.hideAll(); }
    if (id === 'razzia') H.hideAll();
    if (id === 'nische') {
      H.hideAll();
      if (!A.any('versteck_nische').length) M.dig('w');
      else if (nische && !S.flags.k4depot) H.gang({ salz: 6, kaffee: 6 }, { pfad: 'w', ziel: nische.id });
      else if (nische && !S.flags.k4etappe && !S.flags.k4aus && !H.running() && H.safe('w', true)) M.fetch(nische.id, { traeger: 2, ziel: boden ? boden.id : 0 });
    }
    if (id === 'liefern') { H.sell(null, 24 - H.sold()); const have = H.sold() + M.WAREN.reduce((n, k) => n + M.vorrat(k), 0); if (have < 24) H.gang({ salz: 24 - have }, { ziel: boden ? boden.id : 0 }); }
  },

  doppelspiel(A, H) {
    const S = A.S, M = H.M, id = A.stepId(), weg = H.weg; if (!id) return;
    A.repairAll();
    const boden = A.built('versteck_boden')[0], f = S.flags;
    if (id === 'visier') H.hideAll();
    if (id === 'hinhalten') { H.hideAll(); M.stall(); }
    if (id === 'wahl') {
      H.hideAll();
      if (weg === 'verrat') M.rival('verraten');
      else if (weg === 'geld') { if (M.suspicion() >= 45) M.bribe(50); }
      else if ((f.k4lock || 0) < 2 && !H.running()) { const z = H.streifen()[0]; if (z && (z.wp || []).slice(z.wi).some(w => w[3] === 'w')) M.decoy('w'); }   // Lockvogel dorthin, wo die Streife gleich steht
    }
    if (id === 'auftrag') {
      H.hideAll();
      const t = 14 - H.sw('ware.tabak'), s = 6 - H.sw('ware.saccharin');
      if (t > 0 || s > 0) H.gang({ tabak: Math.max(0, t), saccharin: Math.max(0, s) }, { ziel: boden ? boden.id : 0 });
    }
    if (id === 'folgen') {
      const rz = S.schmuggel.razzia, tip = rz && rz.tip;
      if (weg === 'verrat' && tip) { for (const k of M.WAREN) M.take(tip, k, 99); H.hideAll(tip); } else H.hideAll();
      if (weg === 'geld' && H.sw('bestochen') < (f.k4best || 0) + 40) M.bribe(40);
      // das Käuzchen am helllichten Tag: nichts verkaufen
    }
    if (id === 'liefern') {
      H.sell(['tabak', 'saccharin']);
      if (H.sw('verkauft.tabak') >= 14 && H.sw('verkauft.saccharin') >= 6 && M.suspicion() >= 50) M.bribe(25);
      // was eine Durchsuchung gekostet hat, wird nachgeholt
      const t = 14 - H.sw('verkauft.tabak') - M.vorrat('tabak'), s = 6 - H.sw('verkauft.saccharin') - M.vorrat('saccharin'); if (t > 0 || s > 0) H.gang({ tabak: Math.max(0, t), saccharin: Math.max(0, s) });
    }
  },

  bande(A, H) {
    const S = A.S, M = H.M, K = H.K, id = A.stepId(), weg = H.weg; if (!id) return;
    A.repairAll();
    const MIX = { salz: 3, kaffee: 2 };
    if (id !== 'abrechnung') H.hideAll();
    if (id === 'helfer') H.holen(20, MIX, { helfer: 2, max: 2 });
    if (id === 'ablenkung') { if (!S.flags.k4ablenk) M.distract('fest'); H.holen(44, MIX, { helfer: 2, max: 2 }); }
    if (id === 'verraeter') M.dismissHelpers();
    if (id === 'wahl') {
      if (weg === 'gewalt' && H.sw('gefechte') < 1) {
        // Bedeckung aufbieten und die Streife stellen, sobald eine ausrückt – danach ist der Steig frei
        H.muster(4);
        const z = H.streifen()[0];
        if (z && K.wehr().length >= 3) {
          const w = K.wehr(), d = Math.hypot(w[0].x - z.x, w[0].z - z.z);
          if (d > 22) K.order(w.map(a => a.id), { move: [z.x, z.z - 12] }); else M.attack(z.id);
        }
      } else if (S.foes.length) H.fight();
      else { if (weg === 'gewalt') H.muster(3); H.holen(68, MIX, weg === 'gewalt' ? { bedeckung: 3, modus: 'durchbrechen', max: 4 } : { max: 4 }); }
    }
    if (id === 'abrechnung') {
      H.heim(); H.sell();
      if (H.brought() < 68 || H.sold() + M.WAREN.reduce((n, k) => n + M.vorrat(k), 0) < 56) H.gang({ salz: 12 }, { max: 2 });
      if (weg === 'gewalt' && M.blood() >= 1 && M.military().st === 'frist' && H.sold() >= 56) { if (S.res.taler >= 25) M.atone(); else { const a = S.agents.find(q => !q.duty && !q.job && q.base !== 'sepp' && q.base !== 'vroni'); if (a) M.surrender(a.id); } }
    }
  },

  zoellner(A, H) {
    const S = A.S, M = H.M, K = H.K, id = A.stepId(), weg = H.weg, f = S.flags; if (!id) return;
    A.repairAll();
    if (id === 'quartier') H.hideAll();
    if (id === 'gast') { H.hideAll(); M.setHouse('kaffee', false); M.setHouse('tabak', false); }
    if (id === 'wahl') {
      H.hideAll();
      const found = (f.k4fund || 0) > 0 && H.sw('razzien') <= (f.k4raz || 0) && !M.status().razzia && (S.schmuggel.spitzel || 0) > 0;   // der Tipp ging schief: dann eben kaufen
      if (weg === 'geld' || (weg === 'list' && found && (f.k4razzia || 0) >= 2)) M.bribe(50);
      else if (weg === 'list') { if (!M.status().razzia && !(S.schmuggel.spitzel > 0)) M.informant(); }
      else if (!f.k4posten) {
        if (S.foes.length) H.fight();
        else { H.muster(6); const p = M.border().post, w = K.wehr(); if (w.length >= 5) { if (w.every(a => Math.hypot(a.x - p.x, a.z - (p.z - 24)) < 12)) M.stormPost(); else K.order(w.map(a => a.id), { move: [p.x + 2, p.z - 24] }); } }
      }
    }
    if (id === 'folgen') {
      if (weg === 'gewalt' && f.k4weg === 'gewalt') {
        A.need('wachturm', 1, 2, 30, [0, 1, 2, 3]);
        const m = M.military();
        if (S.foes.length || m.st === 'trommel' || m.st === 'da' || (m.st === 'frist' && m.t - S.t < 40)) H.stellung(8, 2, 22); else if (['abgewehrt', 'abgezogen', 'stillgehalten', 'abgesagt'].includes(f.k4mil)) H.heim();
      } else if (f.k4weg === 'geld') { if (H.sw('bestochen') < (f.k4best || 0) + 30) M.bribe(30); }
      else if (A.trader() && A.Sim.stat('sold.bergkaese') < (f.k4kaese || 0) + 6) { const n = Math.min(6, Math.floor(S.res.bergkaese)); if (n > 0) A.Sim.sell('bergkaese', n); }
    }
    if (id === 'ernte') { H.heim(); H.hideAll(); H.holen(24, { salz: 1, kaffee: 1 }, { max: 4 }); if (H.brought() >= 24 || M.WAREN.reduce((n, k) => n + M.vorrat(k), 0) > 12) H.sell(null, 30 - H.sold() + 6); }
  },

  ueberberge(A, H) {
    const S = A.S, M = H.M, K = H.K, id = A.stepId(), weg = H.weg; if (!id) return;
    A.repairAll();
    const storm = !!A.Sim.berg.storm(), MIX = { saccharin: 4, tabak: 3, kaffee: 2 };
    if (storm) for (const r of M.runs().slice()) if (r.st === 'geplant' || r.st === 'sammeln' || r.st === 'hin') M.abort(r.id);
    if (id === 'aufgeflogen') H.holen(12, { tabak: 1 }, { pfad: 'pass', tausch: true, max: 2 });
    if (id === 'coup') { if (!storm && !A.Sim.berg.falls().length) H.holen(36, MIX, { pfad: 'pass', tausch: true, max: 3 }); H.sell(); }
    if (id === 'entscheidung') {
      H.sell();
      const m = M.military();
      if (weg === 'gewalt') { A.need('wachturm', 1, 10, 28, [0, 1, 2, 3]); if (S.foes.length || m.st === 'trommel' || m.st === 'da' || (m.st === 'frist' && m.t - S.t < 70)) H.stellung(8, 10, 20); else H.heim(); }
      else if (weg === 'flucht') { if (K.wehr().length) K.dismiss('all'); }
      else if (M.blood() >= 1 && m.st === 'frist') M.atone();
    }
  },
};

// toString() liefert eine in sich geschlossene Methode (Helfer und Weg eingebaut) für tools/play-mission.mjs
export const BOTS = {};
for (const id of Object.keys(SCRIPTS)) {
  const fn = SCRIPTS[id], bot = A => fn(A, HELFER(A, wegNow()));
  bot.toString = () => `${id}(A) { const HELFER = ${HELFER.toString()}; const SCRIPT = { ${fn.toString()} }; return SCRIPT.${id}(A, HELFER(A, ${JSON.stringify(wegNow())})); }`;
  BOTS[id] = bot;
}
