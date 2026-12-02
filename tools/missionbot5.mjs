// Drehbücher der Kampagne V „Unsichere Zeiten“ (src/6p_missionen5.js). Wird von tools/missionbot.mjs nachgeladen.
//
// Entscheidungsprofile: Die Missionen dieser Kampagne lassen dem Spieler die Wahl – der Bot spielt sie nach einem Profil durch.
//   ALM.profil = 'hilfsbereit' (Vorgabe) | 'gehorsam' | 'widerstaendig' | 'eigennuetzig' | 'barmherzig'; ALM.gehen = true verlässt am Ende die Alm.
//   Ohne Browser setzt der Test g.profil, im Browser tools/play-mission.mjs <id> <ordner> <stufe> <profil>.
//   hilfsbereit    gibt Bettlern, hilft den Nachbarn, schließt Bündnisse, nimmt Flüchtlinge auf; versteckt vor der Obrigkeit  → „Die Talschaft hält zusammen“
//   gehorsam       liefert, gibt Quartier, stellt den Rekruten; lässt Bettler arbeiten, hilft kaum                           → „Unter fremder Fahne“
//   widerstaendig  widersetzt sich der Obrigkeit, schließt ein Bündnis zur Wehr                                              → „Freie Leut auf freiem Grund“
//   eigennuetzig   schickt alle fort, versteckt, bleibt allein                                                               → „Die Alm steht – allein“
//   barmherzig     gibt und nimmt auf, bleibt aber ohne Bündnis und der Obrigkeit fern                                       → „Ein offenes Haus“
//
// Alle sieben Missionen teilen sich EIN Drehbuch (drehbuch). Weil tools/play-mission.mjs nur den Quelltext der einen Bot-Funktion in die
// Seite gibt, wird es unten in jede Missionsfunktion eingebettet – drehbuch darf deshalb nur sein Argument benutzen.
function drehbuch(A) {
  const S = A.S, Sim = A.Sim, K = Sim.krise, kf = Sim.kampf, m = S.mission, id = A.stepId(); if (!id) return;
  const P = A.ALM.profil || 'hilfsbereit', gut = P === 'hilfsbereit' || P === 'barmherzig';
  const lager = k => K.speicher().lager[k] || 0;
  const wb = () => K.winterbericht();
  const frei = () => K.speicher().frei;
  // ---- Entscheidungen des Krisen-Moduls ----
  const f = K.forderung();
  if (f && f.st === 'da') {
    if (P === 'gehorsam') { if (!K.liefern().ok) { if (!f.verh) K.verhandeln(); else if (f.frist < 30) K.verstecken(); } }
    else if (P === 'widerstaendig') { if ((S.flags.k5fordN || 0) >= (m === 'soldaten' ? 2 : 0)) K.widersetzen(); else if (!K.liefern().ok && !f.verh) K.verhandeln(); }
    else if (f.art === 'quartier') K.liefern();
    else K.verstecken();
  }
  const b = K.bettelzug();
  if (b && b.st === 'da') { const w = gut ? 'geben' : P === 'eigennuetzig' ? 'weg' : 'arbeit'; if (!K.almosen(w).ok) K.almosen('weg'); }
  const fl = K.fluechtlinge();
  if (fl && fl.st === 'da') { if (gut || P === 'widerstaendig') K.aufnehmen(); else K.abweisen(); }
  if (S.krise.streit) K.schlichten(gut ? 'nachgeben' : P === 'eigennuetzig' ? 'hart' : 'teilen');
  // ---- eigene Fragen der Missionen ----
  const q = Sim.k5.frage();
  if (q) {
    const WAHL = {
      schwaig: { hilfsbereit: 'alles', barmherzig: 'alles', gehorsam: 'essen', widerstaendig: 'essen', eigennuetzig: 'nichts' },
      bund: { hilfsbereit: 'bund', widerstaendig: 'bund', gehorsam: 'bund', barmherzig: 'allein', eigennuetzig: 'allein' },
      not: { hilfsbereit: 'viel', barmherzig: 'viel', gehorsam: 'essen', widerstaendig: 'essen', eigennuetzig: 'nichts' },
      talschaft: { hilfsbereit: 'ja', widerstaendig: 'nein', gehorsam: 'nein', barmherzig: 'nein', eigennuetzig: 'nein' },
      beistand: { hilfsbereit: 'schicken', barmherzig: 'schicken', widerstaendig: 'schicken', gehorsam: 'bleiben', eigennuetzig: 'bleiben' },
      winternot: { hilfsbereit: 'teilen', barmherzig: 'teilen', gehorsam: 'nichts', widerstaendig: 'nichts', eigennuetzig: 'nichts' },
      bleiben: {},
    };
    const ok = Sim.k5.antworten(q), want = q === 'bleiben' ? (A.ALM.gehen ? 'gehen' : 'bleiben') : (WAHL[q] || {})[P];
    Sim.k5.antwort(q, ok.includes(want) ? want : ok[ok.length - 1]);
  }
  // ---- immer ----
  A.repairAll();
  const gefahr = kf.threat() || kf.pending() || !!S.krise.verst;
  // Soldaten: Ihre Karabiner tragen weiter – hinter der Palisade in Deckung bleiben und den Turm arbeiten lassen (A.ALM.taktik = 'ausfall' erzwingt den Ausfall)
  const soldaten = S.foes.some(fo => fo.kind === 'soldat') || (kf.pending() && kf.pending().kind === 'soldat') || !!S.krise.verst;
  if (gefahr && soldaten && A.any('tor').length && A.ALM.taktik !== 'ausfall') {
    A.shelter();
    for (const t of A.built('wachturm')) if (t.sturm) kf.setSturm(t.id, false);
    if (kf.alarmed()) kf.allClear();
    const w = kf.wehr().filter(a => !a.gast); if (w.length) kf.dismiss('all');
  }
  else if (gefahr) { A.shelter(); if (!kf.alarmed()) kf.alarm(); const w = kf.wehr(); if (w.length && S.foes.length) { let best = null, bd = 1e9; for (const fo of S.foes) { const d = Math.hypot(fo.x + 8, fo.z + 3); if (d < bd) { bd = d; best = fo; } } if (bd < 60) kf.order(w.map(a => a.id), { attack: best.id }); } }
  else if (A.built('wachturm').some(t => !t.sturm) && id !== 'turm') { for (const t of A.built('wachturm')) kf.setSturm(t.id, true); }
  else if (kf.alarmed()) { kf.allClear(); if (S.season !== 'winter') Sim.komfort.ringAll(false); }
  else if (kf.wehr().some(a => !a.gast && !(a.duty && a.duty.pat))) kf.dismiss(kf.wehr().filter(a => !a.gast && !(a.duty && a.duty.pat)).map(a => a.id)[0]);
  // Händler: Essen nachkaufen, solange der Winterbericht nicht grün ist und Geld da ist
  const kaufEssen = (keep) => { let n = 0; while (A.trader() && !wb().essen.reicht && S.res.taler >= (keep || 0) + 12 && n++ < 60) if (!Sim.buy('proviant', 4)) break; };

  if (m === 'schlechtesjahr') {
    const sp = A.built('speicher')[0];
    if (id === 'zeichen') { A.need('speicher', 1, -24, -14); if (sp && !Sim.crewOf(sp).length) Sim.setStaff(sp.id, 1); }
    if (sp && id !== 'zeichen' && id !== 'winter') {
      if (lager('proviant') < 40) K.einlagern('proviant', 40 - lager('proviant'));
      const hay = Sim.jahr.hay(); if (S.res.heu > hay.cap - 8 && frei() >= 5) K.einlagern('heu', 10);
      if (id === 'reserve' && lager('heu') < 20) K.einlagern('heu', 20 - lager('heu'));
      for (const k of ['doerrobst', 'doerrfleisch']) if (S.res[k] >= 1 && frei() >= 1) K.einlagern(k, Math.floor(S.res[k]));
    }
    if (id === 'haendler' || id === 'bericht') { if (A.trader() && S.res.bergkaese >= 1 && S.res.taler < 40) A.sell('bergkaese'); kaufEssen(0); }
  }

  if (m === 'seuche') {
    const E = Sim.events, sick = E.sick();
    Sim.setRation(sick.length && id !== 'danach' ? 2 : 1);
    if (lager('medizin') && sick.some(a => !a.med)) K.einlagern('medizin', -5);
    if (id === 'sperre') { const e = E.blockade(); if (e && !e.sent && !e.cleared) E.dispatch(); }
    const brauch = (P === 'hilfsbereit' || P === 'barmherzig') && !S.flags.k5w_schwaig ? 2 : 0;   // für die Schwaiger zurücklegen
    if (A.trader()) {
      if (S.res.bergkaese >= 1) A.sell('bergkaese');
      const want = sick.filter(a => !a.med).length + E.sickCows().filter(c => c.sev).length + brauch;
      while (S.res.medizin < want && S.res.taler >= 12 && Sim.buy('medizin', 1));
    }
    for (const c of E.sickCows()) { if (!c.iso) E.isolate(c.id, true); if (c.sev) { if (S.res.medizin > brauch && !sick.some(a => !a.med)) E.treatCow(c.id); else if (c.crisis > 120) E.cull(c.id); } }
    for (const c of Sim.kadaver.list()) if (c.kind === 'mensch' && !c.prio) Sim.kadaver.prioritize(c.id);
  }

  if (m === 'soldaten' && id === 'danach' && A.trader()) { if (S.res.bergkaese > 6) A.sell('bergkaese', 6); A.buyTo('proviant', 140); }

  // Palisadenring ums Almhaus: Linien ziehen, soweit die Bretter reichen; zuletzt ein Wandstück vor der Haustür durch das Tor ersetzen
  const ring = () => {
    const q = Sim.k5.ring(), walls = () => S.buildings.filter(w => w.type === 'palisade');
    if (A.any('tor').length) return true;
    if (A.trader() && S.res.bretter < 14 && S.res.taler >= 30) Sim.buy('bretter', Math.min(10, Math.floor(S.res.taler / 6)));
    let short = 0;
    for (const [a, b2, c, d] of [[q.x0, q.z0, q.x1, q.z0], [q.x1, q.z0, q.x1, q.z1], [q.x1, q.z1, q.x0, q.z1], [q.x0, q.z1, q.x0, q.z0]]) short += kf.buildLine('palisade', a, b2, c, d).short;
    if (short || walls().some(w => w.prog < 1) || S.res.bretter < 5) return false;
    const w = walls().filter(p => p.z > q.z1 - 1.5).sort((p, r) => Math.abs(p.x - q.door) - Math.abs(r.x - q.door))[0];
    if (w) { Sim.demolish(w.id); Sim.place('tor', w.x, w.z, 0); }
    return false;
  };
  if (m === 'palisaden') {
    const h = A.built('holzfaeller')[0];
    if (h && h.area) Sim.wald.clearArea(h.id);
    if (h && Sim.staffOf(h) < 2 && id !== 'marodeure' && id !== 'soldaten') Sim.setStaff(h.id, 2);
    if (A.trader() && S.res.proviant < 60) A.buyTo('proviant', 80);
    if (id === 'ring') ring();
    if (id === 'turm') { A.need('wachturm', 1, 8, 18); A.upgrade('wachturm'); for (const t of A.built('wachturm')) if (!t.sturm) kf.setSturm(t.id, true); }
    if (id === 'streife' && !kf.patrol.list().length) { const c = S.agents.filter(a => a.base === 'knecht' && !a.duty && !a.gast && !(a.sick > 0)).sort((a, b2) => (a.job ? 1 : 0) - (b2.job ? 1 : 0)).slice(0, 2).map(a => a.id); if (c.length) kf.patrol.preset('palisade', c); }
  }

  // Nachbarn: schenken, bis das Vertrauen reicht, dann das Bündnis anbieten (je Hof ist nur ein Bote zugleich unterwegs)
  const werben = ids => {
    for (const nid of ids) {
      const n = K.nachbar(nid); if (!n || n.tot || n.bund || n.bote) continue;
      if (n.rel >= n.bundAb) { K.bote(nid, 'buendnis'); continue; }
      const gabe = nid === 'sonnberg' ? (S.res.bretter >= 20 ? { bretter: 14 } : null) : S.res.medizin >= 2 && S.res.proviant >= 30 ? { medizin: 2, proviant: 10 } : S.res.proviant >= 40 ? { proviant: 14 } : null;
      if (gabe) K.bote(nid, 'hilfe', { gib: gabe });
    }
  };
  if (m === 'nachbar') {
    const will = S.flags.k5w_bund === 'bund';
    if (id === 'bote' && !Sim.stat('krise.boten')) { if (P === 'eigennuetzig' || P === 'barmherzig') K.bote('sonnberg', 'tausch', { gib: { bretter: 12 }, nimm: 'medizin' }); else K.bote('sonnberg', 'hilfe', { gib: { bretter: 14 } }); }
    if (id === 'bund' && will) werben(P === 'hilfsbereit' ? ['sonnberg', 'schwaig'] : ['sonnberg']);
    if (id === 'bund' && S.flags.k5w_bund === 'allein' && lager('gewehr')) K.einlagern('gewehr', -5);
    if (P === 'hilfsbereit' && will && id !== 'bund' && id !== 'ueberfall') werben(['sonnberg', 'schwaig']);
  }

  if (m === 'harterwinter') {
    if (!K.schnee().auto) K.raeumen(true);
    if (K.schnee().daecher.some(d => !d.auftrag && d.last > 0.3)) K.schaufeln('all');
    if (K.schnee().wege > 0.3 && !K.schnee().wegAuftrag) K.wegeRaeumen();
    const h = A.built('holzfaeller')[0], w = wb();
    if (h) Sim.setStaff(h.id, w.holz.reicht ? 1 : 2);
    if (lager('heu') && S.res.heu < 6) K.einlagern('heu', -10);
    // wird es eng: erst die Nachbarn bitten (wer geholfen hat, bekommt), dann den Riemen enger schnallen
    if (S.season === 'winter' && (w.heu.stufe < 1 || w.essen.stufe < 1)) {
      const n = K.nachbarn().filter(q => !q.tot && !q.bote && (q.bund || q.rel >= 30)).sort((a, b2) => b2.rel - a.rel)[0];
      if (n && (S.flags.botBitte || 0) < 3 && K.bote(n.id, 'bitte', { was: w.heu.stufe < 1 ? 'heu' : 'essen' })) S.flags.botBitte = (S.flags.botBitte || 0) + 1;
    }
    Sim.setRation(S.season === 'winter' && w.essen.stufe < 1 ? 0 : 1);
  }
  if (m === 'wasbleibt' && id === 'talschaft' && P === 'hilfsbereit') werben(['sonnberg', 'schwaig', 'moar']);
}

// Bettet das Drehbuch in je eine Funktion mit dem Namen der Mission ein (ihr Quelltext ist für sich lauffähig)
export const BOTS = {};
for (const id of ['schlechtesjahr', 'seuche', 'soldaten', 'palisaden', 'nachbar', 'harterwinter', 'wasbleibt']) BOTS[id] = (0, eval)(`({ ${id}(A) { return (${drehbuch.toString()})(A); } })`)[id];
