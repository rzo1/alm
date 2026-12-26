// ---------------------------------------------------------------------------
// SAUMZUG (Logik): Warentransport über Bannwald und Geländestufe auf der Bergalm. Kein DOM, kein three.js – Darstellung in
// 6u_saumzug_view.js, Fenster „Erschließung · Steig und Gipfel“ in 6i_hochgebirge_view.js.
//
// Gilt NUR auf der Bergalm (Terrain.floors.length > 0; dort gibt es S.saum). Auf „Alm“ und „Hochgebirge“ und in allen Missionen
// (keine spielt auf der Bergalm) legt das Modul keinen Zustand an, verbraucht keinen Zufall und greift in nichts ein.
//
// Entwurf – zwei Lagerorte, ein Weg:
//   · Der Vorrat bleibt EIN Konto (S.res): Bezahlt wird wie bisher beim Bestellen, alle Kostenprüfungen und Fenster gelten unverändert.
//     Neu ist nur der ORT der Baustoffe. Was oberhalb der Geländestufe (Terrain.region 'hoch' und 'kar') verbaut wird, muss vorher
//     hinaufgetragen sein: Jede Bestellung oben – Neubau, Einbau, Ausbaustufe, Reparatur, Sicherung am Steig – wird zu einer LIEFERUNG
//     (b.mat bzw. S.berg.seg[id].job.mat = { need, got }). Der Bau schreitet nur so weit voran, wie Material da ist (b.wartet hält den
//     Kern an); ein Ausbau, eine Reparatur und ein Bautrupp am Steig beginnen erst, wenn alles oben liegt.
//   · Träger (Sonderauftrag a.duty.k = 'saum', höchstens S.saum.n) laden am Almmittelpunkt der Heimalm auf, tragen die Last sichtbar über
//     den Steig (Abschnitte „Bannwald“ und „Geländestufe“ der Route 'pass') hinauf und laden an der Baustelle bzw. am Lager ab. Traglast je
//     Gang: BALANCE.saum.last (Bretter 4, Eisen 3, Stein 2). Über die Stufe kommt eine Last erst, wenn der Hochleger offen ist
//     (Sim.berg.offen('hochleger'): Stufen und Leitern); das Material für die Stufen selbst wird an den Stufenfuß getragen.
//   · Lager am Hochleger (S.saum.lager): Baustoffe, die schon oben liegen – an der Almhütte des Hochlegers, vorher am Stapelplatz am
//     Stufenkopf. Es ist der Teil des gemeinsamen Vorrats, der oben liegt (zählt in S.res mit). Mit einem SOLLBESTAND (S.saum.soll,
//     wirksam, sobald oben eine Almhütte steht) tragen die Träger auf Vorrat hinauf; neue Bestellungen oben bedienen sich zuerst daraus
//     und beginnen dann sofort. Vom Lager zur Baustelle ist es nah – das geht ohne Träger.
//   · Einfache Regeln, bewusst: (1) Hinunter wird nichts getragen. Was oben erzeugt wird (Milch, Käse, Wolle, Stein aus einem Bruch am
//     Geröll), landet wie bisher im gemeinsamen Vorrat; Nahrung, Taler und Werkzeug bleiben ortlos. (2) Braucht die Alm unten mehr, als
//     unten liegt, geht das stillschweigend zulasten des Lagers oben (lager ≤ S.res). (3) Eine Last ist nur der Auftrag ihres Trägers
//     (a.duty.load): Stürzt er, flieht er, wird er abgezogen oder stirbt er, bleibt sie liegen und zählt wieder als „unten“ – nichts geht
//     verloren, nichts kann „in der Luft“ hängen. (4) Das Gipfelkreuz bleibt, wie es war (eigene Balkenträger, 2g_hochgebirge.js).
//   · Bannwald mit Last: Wer etwas trägt (Saumzug, Kreuzbalken), kommt im dichten Bannwald kaum voran – BALANCE.saum.wald statt
//     BALANCE.wald.slow (das bleibt für alle anderen und überall sonst unverändert). Die Schneise macht den Weg frei, Stufen und Leitern
//     machen ihn schnell (Sim.berg.speed). Wächst die Schneise wieder zu, bleibt der Hochleger offen – aber jeder Gang dauert länger
//     (weg() nennt die Zeiten, das Fenster zeigt sie). Im Winter geht es mit Last langsamer (BALANCE.saum.winter). Vieh lässt sich nur
//     durch eine freie Schneise auftreiben (2g_hochgebirge.js, auftrieb()).
//   · Nachtruhe: Nachts wird nicht aufgeladen; eine begonnene Last wird noch abgeliefert. Wettersturz: Niemand trägt über die Stufe –
//     wer mit Last unterwegs ist, wartet unter der Stufe ab. Überfall (Sim.kampf.threat()): keine neuen Gänge.
//
// Öffentliche API – Sim.saum (auf anderen Landschaften: aktiv() === false, stand() === null, Setzer tun nichts):
//   aktiv()                 gilt der Saumzug in diesem Spiel?
//   stand()                 { lager: { ware: n }, soll: { ware: n }, sollAn (oben steht eine Almhütte), unterwegs: { ware: n },
//                             traeger: [{ id, name, res, n, to }], n (gewünschte Träger), max, offen: [{ key, name, fehlt: { ware: n }, seit }],
//                             platz: { x, z, name }, lade: { x, z }, weg: weg() }
//   weg()                   { leer, voll (Sekunden Ladeplatz → Stufenkopf ohne/mit Last), frei (dasselbe bei freier Schneise mit heilen Stufen),
//                             dichte 0…1, schneise, stufen, offen } – geschätzt aus Walddichte und Sicherung entlang des Steigs
//   setSoll(ware, n)        Sollbestand im Lager oben (0 … BALANCE.saum.sollMax) → gesetzter Wert
//   setTraeger(n)           so viele Leute tragen höchstens gleichzeitig (0 = der Saumzug ruht) → gesetzter Wert
//   fehlt(b)                { ware: n } – was einer Baustelle/einem Ausbau/einer Reparatur oben noch fehlt, oder null
//   text(b)                 'Wartet auf Material (3 Bretter fehlen)' oder '' (für Fenster)
//   segFehlt(segId)         dasselbe für die Sicherung eines Abschnitts
//   sicherung(segId, cost)  (für 2g_hochgebirge.js) macht aus einer bezahlten Sicherung eine Lieferung
//   WAREN                   Baustoffe mit Sollbestand: ['bretter', 'eisen', 'stein']
// Bus: 'saum:bestellt' (key), 'saum:lieferung' (ware, n, ziel), 'saum:fertig' (key) – key/ziel: 'b:<Gebäude-Id>' | 'seg:<Abschnitt>' | 'lager'
// Statistik: saum.gaenge, saum.getragen, saum.bestellt
// Zustand: S.saum = { v: 1, lager: { ware: n }, soll: { ware: n }, n, told: {}, tT, neu? }; b.mat = { need, got, t, up?, rep? } und
//   b.wartet (hält Bau/Ausbau im Kern an) an Gebäuden oben; S.berg.seg[id].job.mat an Sicherungen; a.duty = { k: 'saum', load: { res, n } | null, to }.
// Alte Spielstände (S.saum fehlt): Was oben schon im Bau ist, hat kein b.mat und wird wie früher fertig. Steht am Hochleger schon eine
//   Almhütte, liegt im Lager ein Anfangsbestand (BALANCE.saum.gift, höchstens was im Vorrat ist). Mehrfach aufrufbar.
// ---------------------------------------------------------------------------
BALANCE.saum = {
  last: { bretter: 4, eisen: 3, stein: 2 }, lastStd: 3,   // Traglast je Gang (Stück); lastStd für alles Übrige
  traeger: 2, traegerMax: 4,                               // so viele tragen gleichzeitig (Vorgabe, Höchstzahl)
  soll: { bretter: 8, eisen: 0, stein: 0 }, sollMax: 40, sollStep: 4,   // Sollbestand im Lager oben (Vorgabe), Grenze, Schritt der Knöpfe
  laden: 4, abladen: 3,                                    // Sekunden zum Schnüren und zum Abladen
  wald: 0.15,                                              // Gehtempo mit Last im dichten Bannwald (Anteil; ohne Last gilt BALANCE.wald.slow)
  winter: 0.8,                                             // Gehtempo mit Last am verschneiten Steig im Winter
  gift: { bretter: 12, eisen: 2 },                         // Anfangsbestand im Lager für alte Spielstände mit besiedeltem Hochleger
  frist: 2,                                                // Tage: so lange darf eine Lieferung höchstens offen sein, wenn getragen werden kann (Dauerlauf)
};

(() => {
  const X = Sim.X, W = BALANCE.saum, WAREN = ['bretter', 'eisen', 'stein'];
  const CARRY = { bretter: 'stamm' };   // Traglast am Träger (sonst der Korb)
  const st = () => Sim.S && Sim.S.saum;
  const aktiv = () => !!st() && Terrain.floors.length > 0 && Sim.S.mode !== 'menu' && !!Sim.berg && !!Sim.S.berg;
  const BX = () => Sim.berg.X;
  const oben = (x, z) => { const r = Terrain.region(x, z); return r === 'hoch' || r === 'kar'; };
  const last = k => W.last[k] || W.lastStd;
  const stoff = c => { const o = {}; for (const k in c || {}) if (k !== 'taler' && c[k] > 0) o[k] = c[k]; return o; };
  const sum = o => { let n = 0; for (const k in o) n += o[k]; return n; };
  const nameOf = k => (RES[k] && RES[k].name) || k;

  // ------------------------------- Orte ------------------------------------
  const stufe = () => BX().segById('stufe');
  const lagerHut = () => Sim.S.buildings.find(b => BUILDINGS[b.type].almCenter && b.prog >= 1 && Terrain.region(b.x, b.z) === 'hoch') || null;
  // Lager oben: die Almhütte am Hochleger, vorher ein Stapelplatz am Stufenkopf
  function platz() {
    const h = lagerHut(); if (h) { const d = Sim.doorOf(h); return { x: d[0], z: d[1], name: 'Lager am Hochleger', hut: h.id }; }
    const q = stufe(), p = q.pts[q.def.b]; return { x: p[0] + 2.5, z: p[1] - 2, name: 'Stapelplatz am Stufenkopf', hut: 0 };
  }
  // Ladeplatz unten: der Almmittelpunkt der Heimalm, der dem Einstieg in den Steig am nächsten liegt
  function ladeplatz() {
    const S = Sim.S, p0 = Terrain.routes.pass.pts[0]; let best = null, bd = 1e9;
    for (const b of S.buildings) { if (b.prog < 1 || !BUILDINGS[b.type].almCenter || oben(b.x, b.z)) continue; const d = dist2(b.x, b.z, p0[0], p0[1]); if (d < bd) { bd = d; best = b; } }
    if (!best) best = S.buildings.find(b => b.prog >= 1 && !oben(b.x, b.z));
    return best ? Sim.doorOf(best) : [p0[0], p0[1] + 6];
  }
  const fuss = () => { const q = stufe(); return q.pts[q.def.a]; };
  // Wohin eine Last getragen wird: [x, z, nurBisZumStufenfuß, Text]
  function zielOrt(to) {
    if (to === 'seg:stufe') { const p = fuss(); return [p[0], p[1], true, 'an den Fuß der Geländestufe']; }
    if (to && to.startsWith('b:')) { const b = Sim.getB(+to.slice(2)); if (b && b.mat && Terrain.region(b.x, b.z) === 'hoch') { const d = Sim.doorOf(b); return [d[0], d[1], false, `zur Baustelle (${Sim.prop(b, 'name')})`]; } }
    const p = platz(); return [p.x, p.z, false, p.hut ? 'ins Lager am Hochleger' : 'zum Stapelplatz am Stufenkopf'];
  }
  function wegHinauf(a, z) {
    const q = stufe(), top = q.pts[q.def.b];
    if (z[2]) return BX().pathTo(a.x, a.z, 'pass', q.def.a);
    if (a.z < top[1] + 2) return Sim.findPath(a.x, a.z, z[0], z[1]);   // schon über der Stufe
    return BX().pathTo(a.x, a.z, 'pass', q.def.b).concat(Sim.findPath(top[0], top[1], z[0], z[1]));
  }

  // ----------------------------- Lieferungen -------------------------------
  const fehltIn = m => { const o = {}; for (const k in m.need) { const n = m.need[k] - (m.got[k] || 0); if (n > 0) o[k] = n; } return o; };
  // offene Lieferungen, dringendste zuerst: die Stufen (sie öffnen alles Weitere), dann nach Alter
  function auftraege() {
    const S = Sim.S, out = [], sj = S.berg.seg;
    for (const id in sj) { const j = sj[id] && sj[id].job; if (j && j.mat) out.push({ key: 'seg:' + id, mat: j.mat, seg: id, fuss: id === 'stufe' }); }
    for (const b of S.buildings) if (b.mat) out.push({ key: 'b:' + b.id, mat: b.mat, b });
    return out.sort((p, q) => (q.fuss ? 1 : 0) - (p.fuss ? 1 : 0) || (p.mat.t || 0) - (q.mat.t || 0));
  }
  const traegerL = () => Sim.S.agents.filter(a => a.duty && a.duty.k === 'saum');
  function unterwegs() { const o = {}; for (const a of traegerL()) { const l = a.duty.load; if (l) o[l.res] = (o[l.res] || 0) + l.n; } return o; }
  function fertig(o) {
    const S = Sim.S;
    if (o.seg) { delete S.berg.seg[o.seg].job.mat; S.berg.crewT = 0; }
    else {
      const b = o.b, rep = b.mat.rep; delete b.mat; delete b.wartet;
      if (rep) { delete b.hp; S.jobT = 0; Bus.emit('building:repaired', b); }
    }
    Bus.emit('saum:fertig', o.key);
  }
  // Was im Lager oben liegt, geht an die offenen Lieferungen (pref: die, an deren Baustelle gerade abgeladen wurde, zuerst)
  function verteilen(pref) {
    const M = st(), l = auftraege(); if (pref) l.sort((p, q) => (q.key === pref ? 1 : 0) - (p.key === pref ? 1 : 0));
    for (const o of l) {
      const f = fehltIn(o.mat);
      for (const k in f) { const n = Math.min(f[k], M.lager[k] || 0); if (n > 0) { M.lager[k] -= n; o.mat.got[k] = (o.mat.got[k] || 0) + n; } }
      if (!sum(fehltIn(o.mat))) fertig(o);
    }
  }
  function neu(key) {
    const M = st(); Sim.addStat('saum.bestellt', 1); verteilen(key); M.tT = 0; Bus.emit('saum:bestellt', key);
    if (!M.told.erst && auftraege().length) { M.told.erst = 1; Bus.emit('toast', 'Über der Geländestufe muss das Material erst hinauf: Träger laden am Almhaus auf und tragen es über den Steig. Stand und Sollbestand zeigt „Erschließung · Steig und Gipfel“.'); }
  }
  const mat = (need, extra) => Object.assign({ need, got: {}, t: +Sim.S.t.toFixed(1) }, extra);
  // Neubau und Einbau oben
  Bus.on('building:add', b => {
    if (!aktiv() || !Sim.S.buildings.includes(b) || b.prog >= 1 || b.mat || !oben(b.x, b.z)) return;
    const need = stoff(b.host ? Sim.annexCost(b.type) : BUILDINGS[b.type].cost); if (!sum(need)) return;
    b.mat = mat(need); b.wartet = 1; neu('b:' + b.id);
  });
  // Ausbaustufe oben: beginnt erst, wenn alles da ist
  Bus.on('building:upgrading', b => {
    if (!aktiv() || b.mat || !oben(b.x, b.z)) return;
    const lv = Sim.nextLevel(b), need = stoff(lv && lv.cost); if (!sum(need)) return;
    b.mat = mat(need, { up: 1 }); b.wartet = 1; neu('b:' + b.id);
  });
  // Sicherung am Steig (2g_hochgebirge.js ruft das nach dem Bezahlen): der Bautrupp rückt erst aus, wenn das Material oben liegt
  function sicherung(id, cost) {
    if (!aktiv()) return false;
    const s = Sim.S.berg.seg[id], need = stoff(cost); if (!s || !s.job || s.job.mat || !sum(need)) return false;
    s.job.mat = mat(need); neu('seg:' + id); return true;
  }
  // Reparatur oben: aus dem Lager sofort, sonst bezahlt und als Lieferung – ausgebessert ist, sobald das Material oben liegt
  const repair0 = Sim.repair;
  Sim.repair = id => {
    const b = Sim.getB(id);
    if (!aktiv() || !b || !oben(b.x, b.z) || Sim.hpOf(b) >= 1) return repair0(id);
    if (b.mat) return b.mat.rep ? false : repair0(id);   // Material ist schon bestellt · im Bau/Ausbau: wie bisher
    const S = Sim.S, M = st(), c = Sim.repairCost(b), need = stoff(c);
    if (!Object.keys(c).every(k => (S.res[k] || 0) >= c[k])) return false;
    if (Object.keys(need).every(k => (M.lager[k] || 0) >= need[k])) { if (!repair0(id)) return false; for (const k in need) M.lager[k] -= need[k]; return true; }
    for (const k in c) S.res[k] -= c[k];
    b.mat = mat(need, { rep: 1 }); neu('b:' + b.id);
    return true;
  };
  // Bau und Ausbau anhalten, solange Material fehlt: ein Neubau wächst mit dem, was da ist; Ausbau und Reparatur warten auf alles
  function halten(S) {
    for (const b of S.buildings) {
      const m = b.mat;
      if (!m) { if (b.wartet) delete b.wartet; continue; }
      if (m.rep) { if (Sim.hpOf(b) >= 1) delete b.mat; continue; }
      if (m.up ? !b.up : b.prog >= 1) { delete b.mat; delete b.wartet; continue; }   // anderweitig fertig geworden oder abgebrochen
      if (m.up) { b.wartet = 1; continue; }
      const f = sum(m.got) / sum(m.need);
      if (b.prog + 0.02 >= Math.min(f, 0.97)) b.wartet = 1; else delete b.wartet;
    }
  }

  // -------------------------------- Träger ---------------------------------
  const gefahr = () => !!(Sim.kampf && Sim.kampf.threat && Sim.S.foes && Sim.kampf.threat());
  // Was als Nächstes hinaufmuss: [{ res, n, to, eilt }] – Lieferungen vor dem Sollbestand
  function bedarf() {
    const S = Sim.S, M = st(), offen = Sim.berg.offen('hochleger'), T = unterwegs(), C = {}, ziel = {};
    for (const o of auftraege()) { if (!offen && !o.fuss) continue; const f = fehltIn(o.mat); for (const k in f) { C[k] = (C[k] || 0) + f[k]; if (!ziel[k]) ziel[k] = o.key; } }
    const vorrat = offen && !!lagerHut(), keys = new Set(Object.keys(C)), out = [];
    if (vorrat) for (const k of WAREN) if (M.soll[k] > 0) keys.add(k);
    for (const k of keys) {
      const c = C[k] || 0, t = T[k] || 0, l = M.lager[k] || 0, frei = Math.max(0, Math.floor(S.res[k] || 0) - l);
      const n = c + Math.min(vorrat ? Math.max(0, (M.soll[k] || 0) - l) : 0, frei) - t;
      if (n >= 1) out.push({ res: k, n, to: c > t ? ziel[k] : 'lager', eilt: c > t });
    }
    return out.sort((p, q) => (q.eilt ? 1 : 0) - (p.eilt ? 1 : 0) || q.n / last(q.res) - p.n / last(p.res));
  }
  const ende = a => { a.duty = null; a.carry = null; };
  X.GEWITTER_DIENST.saum = 'immer';   // die Last merkt sich der Auftrag
  X.DUTIES.saum = a => {
    const d = a.duty;
    if (!aktiv()) { ende(a); return null; }
    if (d.load) {
      const z = zielOrt(d.to);
      if (dist2(a.x, a.z, z[0], z[1]) <= 3) return [X.anim('work', W.abladen, 'Lädt die Traglast ab', { fx: z[0], fz: z[1] - 1.5 }), X.act('saumAb')];
      if (!z[2] && BX().stormy() && a.z > fuss()[1] - 1) return [X.wait(5, 'Wartet mit der Last unter der Stufe den Wettersturz ab')];
      a.carry = CARRY[d.load.res] || 'korb';
      if (X.gewitter()) return BX().abwarten(a, 'pass');
      return BX().walk(wegHinauf(a, z), `Trägt ${d.load.n} ${nameOf(d.load.res)} ${z[3]}`);
    }
    a.carry = null;
    if (X.isNight() || gefahr()) { ende(a); return null; }
    if (X.gewitter()) return BX().abwarten(a, 'pass');
    const storm = BX().stormy(), j = bedarf().find(q => !storm || q.to === 'seg:stufe');
    if (!j) { ende(a); return null; }
    const L = ladeplatz();
    if (dist2(a.x, a.z, L[0], L[1]) > 3) return a.z < fuss()[1] + 6 ? BX().walk(BX().pathDown(a.x, a.z, 'pass', L[0], L[1]), 'Steigt ab und holt die nächste Traglast') : [X.go(L[0], L[1], 'Holt eine Traglast für den Hochleger')];
    return [X.anim('work', W.laden, `Schnürt eine Traglast (${nameOf(j.res)})`, { fx: L[0], fz: L[1] - 2 }), X.act('saumAuf')];
  };
  X.DUTY_END.saum = a => { a.carry = null; };   // die Last bleibt liegen (zählt wieder als „unten“)
  X.ACTIONS.saumAuf = a => {
    const d = a.duty; if (!d || d.k !== 'saum' || d.load) return;
    const storm = BX().stormy(), j = bedarf().find(q => !storm || q.to === 'seg:stufe'); if (!j) return;
    d.load = { res: j.res, n: Math.min(last(j.res), Math.floor(j.n)) }; d.to = j.to; a.carry = CARRY[j.res] || 'korb';
  };
  X.ACTIONS.saumAb = a => {
    const d = a.duty, M = st(); if (!d || d.k !== 'saum' || !d.load || !M) return;
    const l = d.load; d.load = null; a.carry = null;
    M.lager[l.res] = (M.lager[l.res] || 0) + l.n; Sim.addStat('saum.gaenge', 1); Sim.addStat('saum.getragen', l.n);
    verteilen(d.to); Bus.emit('saum:lieferung', l.res, l.n, d.to);
  };
  // Leute einteilen: zuerst wer keine Stelle hat, dann die Nächsten am Ladeplatz (Vroni zuletzt)
  function einteilen(S, M) {
    const jobs = bedarf(), have = traegerL().length;
    if (!jobs.length) {
      if (!Sim.berg.offen('hochleger') && auftraege().some(o => !o.fuss)) BX().tell('saum:zu', 'Die Träger warten: Über die Geländestufe kommt keine Last, solange „Stufen und Leitern“ fehlen oder verfallen sind.');
      return;
    }
    if (X.isNight() || gefahr() || X.gewitter() || !(M.n > 0)) return;
    const storm = BX().stormy(); let gaenge = 0;
    for (const j of jobs) if (!storm || j.to === 'seg:stufe') gaenge += Math.ceil(j.n / last(j.res));
    const want = Math.min(M.n, gaenge); if (have >= want) return;
    const L = ladeplatz(), score = a => (a.job ? 400 : 0) + (a.base === 'vroni' ? 800 : 0) + dist2(a.x, a.z, L[0], L[1]);
    const cand = S.agents.filter(a => !a.duty && !a.arriving && !a.asleep && !(a.sick > 0) && !(a.hp < 0.5)).sort((p, q) => score(p) - score(q));
    for (const a of cand.slice(0, want - have)) { X.releaseHolds(a); a.carry = null; a.plan = []; a.duty = { k: 'saum', load: null, to: '' }; }
    if (!have && !cand.length && jobs.some(j => j.eilt)) BX().tell('saum:leute', 'Für den Saumzug zum Hochleger ist niemand frei – das Material bleibt unten liegen.');
  }
  // Mit Last im Bannwald: Der Schritt des Kerns (und der Zuschlag gesicherter Abschnitte) wird auf das Lasttempo zurückgenommen
  function tempo(dt, S) {
    const z0 = Terrain.routes.pass.pts[0][1] + 4, f0 = (0.85 + S.workSpeed * 0.15) * (Sim.krise ? Sim.krise.faktor('wege') : 1);
    for (const a of S.agents) {
      if (!a.duty || !a.duty.load || a.z > z0 || !a.plan.length || a.plan[0].k !== 'go' || !a.plan[0].path) continue;
      const fo = X.forestAt(a.x, a.z), wi = S.season === 'winter' && a.duty.k === 'saum' ? W.winter : 1; if (!fo && wi === 1) continue;
      const kc = Math.max(0.3, 1 - fo * (1 - BALANCE.wald.slow)), kl = (1 - fo * (1 - W.wald)) * wi, k = Sim.berg.speed(a.x, a.z);
      const back = BALANCE.walkSpeed * (kc * (f0 + (k > 1.01 ? k - 1 : 0)) - f0 * kl * k) * dt;
      if (back > 0) { a.x -= Math.sin(a.hd) * back; a.z -= Math.cos(a.hd) * back; }
    }
  }
  // Wegzeit Ladeplatz → Stufenkopf, geschätzt aus Walddichte und Sicherung entlang des Steigs (ohne Last, mit Last, bei freier Schneise)
  function weg() {
    if (!aktiv()) return null;
    const S = Sim.S, q = stufe(), w = BX().segById('bannwald'), pts = q.pts, L = ladeplatz(), v = BALANCE.walkSpeed, K = BALANCE.berg;
    const zu = dist2(L[0], L[1], pts[0][0], pts[0][1]) / v; let leer = zu, voll = zu, frei = zu, ds = 0, n = 0;
    const s = S.berg.seg.stufe, steps = !!s && s.s.stufen >= 0.5;
    for (let i = 0; i < q.def.b; i++) for (const t of [0.25, 0.75]) {
      const x = lerp(pts[i][0], pts[i + 1][0], t), z = lerp(pts[i][1], pts[i + 1][1], t), len = dist2(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) / 2;
      const fo = X.forestAt(x, z), k = Sim.berg.speed(x, z); ds += fo; n++;
      leer += len / (v * Math.max(0.3, 1 - fo * (1 - BALANCE.wald.slow)) * k); voll += len / (v * (1 - fo * (1 - W.wald)) * k);
      frei += len / (v * (i >= q.def.a ? 1 + K.secure.stufen.fast : 1));
    }
    const wi = S.season === 'winter' ? W.winter : 1;
    return { leer: +leer.toFixed(1), voll: +(voll / wi).toFixed(1), frei: +(frei / wi).toFixed(1), dichte: +(ds / n).toFixed(2),
      schneise: BX().dichte(w) < K.schneise && BX().dichte(q) < K.schneise, stufen: steps, offen: Sim.berg.offen('hochleger') };
  }

  // ------------------------------- Abfragen --------------------------------
  const keyName = o => o.seg ? `${BX().segById(o.seg).def.name}: ${BALANCE.berg.secure[Sim.S.berg.seg[o.seg].job.art].name}` : Sim.prop(o.b, 'name') + (o.mat.up ? ' (Ausbau)' : o.mat.rep ? ' (Reparatur)' : '');
  function stand() {
    if (!aktiv()) return null;
    const S = Sim.S, M = st(), p = platz(), L = ladeplatz();
    return { lager: Object.assign({}, M.lager), soll: Object.assign({}, M.soll), sollAn: !!p.hut, unterwegs: unterwegs(), n: M.n, max: W.traegerMax,
      traeger: traegerL().map(a => ({ id: a.id, name: a.name, res: a.duty.load ? a.duty.load.res : null, n: a.duty.load ? a.duty.load.n : 0, to: a.duty.to || '' })),
      offen: auftraege().map(o => ({ key: o.key, name: keyName(o), fehlt: fehltIn(o.mat), seit: +(S.t - (o.mat.t || 0)).toFixed(0) })),
      platz: { x: p.x, z: p.z, name: p.name }, lade: { x: L[0], z: L[1] }, weg: weg() };
  }
  const fehltText = f => { const k = Object.keys(f); return k.length ? `Wartet auf Material (${k.map(q => `${f[q]} ${nameOf(q)}`).join(', ')} ${sum(f) === 1 ? 'fehlt' : 'fehlen'})` : ''; };
  const fehlt = b => b && b.mat && aktiv() ? fehltIn(b.mat) : null;
  const segFehlt = id => { const s = aktiv() && Sim.S.berg.seg[id]; return s && s.job && s.job.mat ? fehltIn(s.job.mat) : null; };
  function setSoll(k, n) { const M = st(); if (!aktiv() || !WAREN.includes(k)) return 0; M.soll[k] = clamp(Math.round(n) || 0, 0, W.sollMax); M.tT = 0; return M.soll[k]; }
  function setTraeger(n) {
    const M = st(); if (!aktiv()) return 0; M.n = clamp(Math.round(n) || 0, 0, W.traegerMax); M.tT = 0;
    const l = traegerL().filter(a => !a.duty.load); while (traegerL().length > M.n && l.length) { const a = l.pop(); ende(a); a.plan = []; }   // wer gerade nichts trägt, hört auf
    return M.n;
  }

  // ------------------------- Spielstart und alte Stände --------------------
  const fresh = () => ({ v: 1, lager: {}, soll: Object.assign({}, W.soll), n: W.traeger, told: {}, tT: 0 });
  Sim.hooks.newGame.push(S => { if (Terrain.floors.length) S.saum = fresh(); });
  Sim.hooks.migrate.push(S => {
    if (!Terrain.floors.length) return;
    const f = fresh();
    if (!S.saum || typeof S.saum !== 'object') {
      // Stand von vor dem Saumzug: Was oben im Bau ist, wird wie früher fertig (kein b.mat). Ist der Hochleger schon besiedelt,
      // liegt im Lager oben ein Anfangsbestand – der Teil des Vorrats, der „schon immer“ oben war.
      S.saum = f; S.saum.told.erst = 1;
      if (S.buildings.some(b => BUILDINGS[b.type] && BUILDINGS[b.type].almCenter && b.prog >= 1 && Terrain.region(b.x, b.z) === 'hoch')) {
        for (const k in W.gift) { const n = Math.min(W.gift[k], Math.floor(S.res[k] || 0)); if (n > 0) S.saum.lager[k] = n; S.saum.soll[k] = Math.max(S.saum.soll[k] || 0, W.gift[k]); }
        S.saum.neu = 1;
      }
    }
    const M = S.saum;
    for (const k in f) if (M[k] === undefined || (typeof f[k] === 'object' && (!M[k] || typeof M[k] !== 'object'))) M[k] = f[k];
    for (const o of [M.lager, M.soll]) for (const k in o) if (!(o[k] >= 0) || !RES[k]) delete o[k];
    if (!(M.n >= 0)) M.n = W.traeger;
    const ok = m => m && typeof m === 'object' && m.need && typeof m.need === 'object' && m.got && typeof m.got === 'object';
    for (const b of S.buildings) { if (b.mat && !ok(b.mat)) delete b.mat; if (b.wartet && !b.mat) delete b.wartet; }
    if (S.berg && S.berg.seg) for (const id in S.berg.seg) { const j = S.berg.seg[id] && S.berg.seg[id].job; if (j && j.mat && !ok(j.mat)) delete j.mat; }
    for (const a of S.agents) if (a.duty && a.duty.k === 'saum' && a.duty.load && !(a.duty.load.n > 0 && RES[a.duty.load.res])) a.duty.load = null;
  });
  Sim.hooks.update.push((dt, S) => {
    const M = S.saum; if (!M || !aktiv()) return;
    halten(S); tempo(dt, S);
    M.tT -= dt; if (M.tT > 0) return; M.tT = 1.5;
    if (M.neu) { delete M.neu; Bus.emit('toast', 'Neu auf der Bergalm: Baustoffe für den Hochleger werden über den Steig hinaufgetragen. Im Lager oben liegt ein Anfangsbestand; laufende Baustellen werden wie gewohnt fertig. Mehr unter „Erschließung · Steig und Gipfel“.'); }
    for (const k in M.lager) { const max = Math.max(0, Math.floor(S.res[k] || 0)); if (M.lager[k] > max) M.lager[k] = max; }   // unten verbraucht, was oben lag
    // Wettersturz: Wer mit Last noch unter der Stufe ist, bleibt stehen (wer schon in der Stufe steckt, steigt zu Ende)
    if (BX().stormy()) for (const a of traegerL()) if (a.duty.load && a.duty.to !== 'seg:stufe' && a.z > fuss()[1] - 1 && a.plan.length && a.plan[0].k === 'go') a.plan = [];
    verteilen(); einteilen(S, M);
  });

  Sim.saum = { aktiv, stand, weg, setSoll, setTraeger, fehlt, segFehlt, text: b => { const f = fehlt(b); return f ? fehltText(f) : ''; }, fehltText, sicherung, WAREN };
})();
