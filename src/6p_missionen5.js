// ---------------------------------------------------------------------------
// MISSIONEN der Kampagne V „Unsichere Zeiten“ – das Finale. Steuerung: 70_tutorial.js, Spielteil: 2j_krise.js (Sim.krise),
// Muster: 6c_missionen.js und 6m_missionen2.js.
//
//   schlechtesjahr  Das schlechte Jahr   Jahrgang und Vorzeichen, Vorratsspeicher, Notreserve, Dörren, Winterbericht · teurer Händler, erste Bettler
//   seuche          Die Seuche           Fieber, Medizin aus dem Speicher, Wegsperre und Entsendung, Viehseuche, Tote und Friedhof · die Bitte der Schwaiger
//   soldaten        Soldaten im Tal      Abgabe, Einquartierung, Aushebung – liefern, verhandeln, verstecken, widersetzen
//   palisaden       Palisaden            Ring mit Tor, Wachturm, Streife, Alarmplan · Marodeure und – je nach Vorgeschichte – Soldaten
//   nachbar         Der Nachbar          Boten, Tausch, Hilfe, Streit, Bündnis · ein Hof geht unter, Flüchtlinge, gemeinsamer Überfall
//   harterwinter    Der harte Winter     Schneelast, Wege, Brennholz, Heu, Wölfe, kein Händler · die Startaufstellung folgt aus den Missionen davor
//   wasbleibt       Was bleibt           ein letztes Frühjahr, drei Entscheidungen – und das Ende nach Sim.krise.ende()
//
// Alle sieben spielen auf Vronis Heimalm, Jahre nach „Speck und Gaudi“: Das Gasthaus ist zu, die Bachalm aufgegeben, der Sepp alt geworden.
// Sein Enkel Lenz ist der erste der Knechte. Ereignisse kommen ausschließlich aus dem Drehbuch; Schwierigkeit überall 'normal'.
//
// ENTSCHEIDUNGEN: Was das Krisen-Modul selbst fragt (Forderung, Bettler, Flüchtlinge, Streit), beantwortet der Spieler in dessen Fenster.
// Eigene Fragen der Missionen stehen in FRAGEN; die Aktion { do: 'frage', id } stellt sie (S.flags.k5frage), die Zielart { type: 'frage', q: id }
// wartet auf die Antwort (S.flags['k5w_' + id]). Im Browser öffnet sich dazu UI.entscheid, ohne Browser antwortet Sim.k5.antwort(id, wahl).
//
// FORTSCHRITT über die Missionen hinweg: Sim.krise.fortschritt (Speicher 'almsim.krise.v1'). Neben den Bilanzen der Missionen (abschluss) liegt
// dort unter .k5 die Vorgeschichte, aus der spätere Missionen ihre Startaufstellung ableiten:
//   { rel (Obrigkeit), nb: { id: { rel, bund, tot } }, leute (Knechte am Ende der letzten Mission), graeber: [{ name, m }], fort: [{ name, m }],
//     rekrut (Name des Eingezogenen), bettler ('gegeben' | 'arbeit' | 'fort' | 'marodeure'), allein (Bündnis bewusst abgelehnt), gast (aufgenommene Flüchtlinge) }
// Fehlt ein Eintrag (Mission einzeln gestartet), gilt die Vorgabe VORGABE – ein mittlerer Verlauf.
//
// Missionszustand in S.flags (alles mit Vorsatz k5): k5frage (offene Frage), k5w_<id> (Antwort), k5bettler, k5ford (Ausgang der letzten Forderung),
//   k5fordN (Zahl der beantworteten Forderungen), k5flucht, k5weg (Saumpfad frei), k5tote / k5fort (Namen), k5hunger (Sekunden mit leerem Tisch),
//   k5rueck / k5rueckT (Rückfall in „Die Seuche“ ausgelöst / fällig), k5nacht (übersprungene Nacht), k5ende (Id des erreichten Endes), k5start (Bestand zu Beginn eines Schritts)
// Öffentlich (für Drehbücher und Tests): Sim.k5 = { IDS, frage(), antworten(id), antwort(id, wahl), vorgeschichte(), merken(patch), abspann() }
// ---------------------------------------------------------------------------
PORTRAITS.hauptmann = 'Hauptmann von Rechberg'; PORTRAITS.notburga = 'Witwe Notburga vom Sonnberg';

(() => {
  const K = Sim.krise, IDS = ['schlechtesjahr', 'seuche', 'soldaten', 'palisaden', 'nachbar', 'harterwinter', 'wasbleibt'];
  const aktiv = () => { const S = Sim.S; return !!S && S.mode === 'tutorial' && IDS.includes(S.mission); };
  const sag = (t, kind) => Bus.emit('toast', t, kind);

  // ------------------------------ Vorgeschichte ------------------------------
  const VORGABE = { rel: 0, nb: { sonnberg: { rel: 34, bund: true }, schwaig: { rel: 16 }, moar: { rel: -8 } }, leute: 8, graeber: [], fort: [], rekrut: '', bettler: 'arbeit', allein: false, gast: 0 };
  function vorgeschichte() {
    const o = K.fortschritt.lesen(), v = o.k5 && typeof o.k5 === 'object' ? o.k5 : {}, out = JSON.parse(JSON.stringify(VORGABE));
    out.neu = !o.k5;   // ohne Vorgeschichte: Mission einzeln gestartet
    for (const k in v) if (v[k] !== undefined && v[k] !== null) out[k] = v[k];
    for (const k in VORGABE.nb) if (!out.nb[k]) out.nb[k] = Object.assign({}, VORGABE.nb[k]);
    return out;
  }
  function merken(patch) { const o = K.fortschritt.lesen(); o.k5 = Object.assign(o.k5 && typeof o.k5 === 'object' ? o.k5 : {}, patch); K.fortschritt.schreiben(o); return o.k5; }
  // Beim Sieg: Bilanz der Mission und Vorgeschichte festhalten
  function abschluss(S) {
    const v = vorgeschichte(), m = S.mission, on = K.an(), p = {};
    K.fortschritt.abschluss(m);
    p.graeber = v.graeber.filter(g => g.m !== m).concat((S.flags.k5tote || []).map(name => ({ name, m })));
    p.fort = v.fort.filter(g => g.m !== m).concat((S.flags.k5fort || []).map(name => ({ name, m })));
    p.leute = S.agents.filter(a => !a.gast && !a.arriving && a.base !== 'vroni' && a.base !== 'sepp').length;
    if (on.obrigkeit) p.rel = Math.round(K.obrigkeit().rel);
    if (on.nachbarn) { p.nb = Object.assign({}, v.nb); for (const n of K.nachbarn()) p.nb[n.id] = { rel: Math.round(n.rel), bund: !!n.bund, tot: !!n.tot }; }
    if (S.flags.k5bettler) p.bettler = S.flags.k5bettler;
    if (S.flags.k5rekrut) { p.rekrut = S.flags.k5rekrut; p.rekrutW = S.flags.k5rekrutW || null; }
    if (S.flags.k5w_bund) p.allein = S.flags.k5w_bund === 'allein';
    if (Sim.stat('krise.aufgenommen')) p.gast = (v.gast || 0) + Sim.stat('krise.aufgenommen');
    merken(p);
  }
  MISSION_EXT.act.abschluss = () => abschluss(Sim.S);

  // Mitschrift für die Missionen: Was das Krisen-Modul meldet, landet in S.flags
  const push = (key, name) => { const S = Sim.S; if (!aktiv() || !name) return; S.flags[key] = (S.flags[key] || []).concat([name]); };
  Bus.on('agent:died', a => { if (!a.gast) push('k5tote', a.name); });
  Bus.on('agent:dead', a => { if (!a.gast) push('k5tote', a.name); });
  Bus.on('agent:left', a => { if (!a.gast) push('k5fort', a.name); });
  Bus.on('krise:bettler', was => { if (aktiv() && was !== 'kommt' && !Sim.S.flags.k5bettler) Sim.S.flags.k5bettler = was; });
  Bus.on('krise:fluechtlinge', was => { if (aktiv() && was !== 'kommt') Sim.S.flags.k5flucht = was; });
  Bus.on('dispatch:back', () => { if (aktiv()) Sim.S.flags.k5weg = true; });
  Bus.on('krise:bote', () => { if (aktiv()) Sim.S.flags.k5botez = (Sim.S.flags.k5botez || 0) + 1; });
  Bus.on('krise:forderung', (f, was) => {
    if (!aktiv()) return; const S = Sim.S;
    if (['geliefert', 'gefunden', 'nichts', 'widerstand', 'gepfaendet', 'ende'].includes(was)) { S.flags.k5ford = was; S.flags.k5fordN = (S.flags.k5fordN || 0) + 1; }
    if (f.art === 'aushebung' && (was === 'geliefert' || was === 'gefunden' || was === 'gepfaendet')) { const l = S.krise.fort[S.krise.fort.length - 1]; if (l) { S.flags.k5rekrut = l.name; S.flags.k5rekrutW = { g: l.g, haut: l.haut, v: l.v }; } }
  });

  // ------------------------------- Eigene Fragen ------------------------------
  // FRAGEN.id = { titel, wer, text | S => text, antworten: [{ id, label, hint, gold, aus: S => bool, tun: S => false | void }] }
  const FRAGEN = {};
  const txt = (v, S) => typeof v === 'function' ? v(S) : v;
  function antwort(id, wahl) {
    const S = Sim.S, q = FRAGEN[id]; if (!q || S.flags.k5frage !== id) return false;
    const a = q.antworten.find(x => x.id === wahl); if (!a || (a.aus && a.aus(S))) return false;
    if (a.tun && a.tun(S) === false) return false;
    S.flags.k5frage = null; S.flags['k5w_' + id] = wahl;
    return true;
  }
  MISSION_EXT.act.frage = a => { const S = Sim.S; if (FRAGEN[a.id] && !S.flags['k5w_' + a.id]) S.flags.k5frage = a.id; };
  MISSION_EXT.check.frage = (g, S) => [!!S.flags['k5w_' + g.q]];
  let offen = null;   // im Browser: Frage, deren Fenster gerade offen ist
  function zeigeFrage(S) {
    if (typeof UI === 'undefined' || !UI.entscheid) return;
    const id = S.flags.k5frage || null;
    if (offen && offen !== id) { if (UI.modal === 'entscheid') UI.closeModal(); offen = null; }
    if (offen && UI.modal !== 'entscheid') offen = null;
    if (!id || offen || UI.modal || UI.dialogOpen() || !FRAGEN[id]) return;
    const q = FRAGEN[id]; offen = id;
    UI.entscheid({ titel: q.titel, wer: txt(q.wer, S), text: txt(q.text, S), schliessen: false,
      antworten: q.antworten.map(a => ({ label: a.label, hint: txt(a.hint, S), gold: a.gold, aus: !!(a.aus && a.aus(S)), tun: () => antwort(id, a.id) ? null : { ok: false, text: 'Das geht gerade nicht.' } })) });
  }

  // --------------------------------- Zeit ------------------------------------
  // Nacht überspringen wie die Uhr des Kerns: Tag und Jahreslauf rücken mit (Tutorial.ACT.clock kennt den Jahreslauf nicht)
  function morgen(a) {
    const to = a.to === undefined ? 7 : a.to, tok = Sim.S;
    const go = () => {
      const S = Sim.S; if (S !== tok) return;
      if (to < S.clock) {
        S.day++;
        if (S.seasons && ++S.seasonDay >= SEASONS[S.season].days) Sim.jahr.setSeason(SEASON_ORDER[(SEASON_ORDER.indexOf(S.season) + 1) % 4], 0);
        Bus.emit('newday', S.day);
      }
      S.clock = to; if (a.text !== '') UI.toast(a.text || 'Am nächsten Morgen …');
      if (a.then) a.then(S);
    };
    if (a.fade !== false && Gfx.Cam) { Gfx.Cam.tfade = 0; Tutorial.delay(() => { go(); Gfx.Cam.tfade = 1; }, 650); } else go();
  }
  MISSION_EXT.act.morgen = a => { const S = Sim.S, c = S.clock; if (a.when && !(a.when[0] <= a.when[1] ? c >= a.when[0] && c < a.when[1] : c >= a.when[0] || c < a.when[1])) return; morgen(a); };
  const ruhig = S => !(Sim.kampf && (Sim.kampf.threat() || Sim.kampf.pending())) && !S.krise.verst && !(K.forderung() && K.forderung().st !== 'quartier') && !K.bettelzug() && !K.fluechtlinge() && !S.flags.k5frage;
  // läuft in jedem Bild der Zielphase: Fragen zeigen, Herbst anhalten (halt), ruhige Nächte überspringen (nacht), Hunger mitzählen
  function takt(S, m) {
    zeigeFrage(S);
    S.immT = Math.max(S.immT, 20);   // in solchen Zeiten zieht niemand von selbst auf die Alm
    if (m.halt && S.season === m.halt[0] && S.seasonDay > m.halt[1]) S.seasonDay = m.halt[1];
    if (S.fed < 0.5 && S.flags.k5fedT !== undefined) S.flags.k5hunger = (S.flags.k5hunger || 0) + Math.max(0, Math.min(1, S.t - S.flags.k5fedT));
    S.flags.k5fedT = S.t;
    if (m.nacht && Sim.isNight() && ruhig(S)) {
      const from = Sim.nightFrom() + 0.6, nid = S.clock >= 12 ? S.day : S.day - 1;
      if ((S.clock >= from || S.clock < 4) && S.flags.k5nacht !== nid) { S.flags.k5nacht = nid; morgen({ to: 7 }); }
    }
  }
  // Schritte einer Mission: jeder bekommt den Takt (und behält seinen eigenen tick)
  const schritte = (m, list) => list.map(st => { const own = st.tick; st.tick = S => { takt(S, m); if (own) own(S); }; return st; });

  // ------------------------------ Startaufstellungen ------------------------------
  const HOME = [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 },
    { type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'holzfaeller', x: -42, z: -4, rot: 1 }, { type: 'weide', x: 30, z: -24, rot: 0 }, { type: 'stall', x: 28, z: -8, rot: 0 },
    { type: 'sennerei', x: 13, z: 1, rot: 0 }, { type: 'kaesekeller', x: 2, z: -30, rot: 0 }, { type: 'feuerstelle', x: -4, z: -18, rot: 0 },
    { type: 'weide', x: 44, z: 2, rot: 0 }, { type: 'stall', x: 28, z: 9, rot: 0 }, { type: 'huehnerstall', x: -20, z: 4, rot: 0 }, { type: 'wetterhahn', x: 18, z: -8, rot: 0 }];
  const SP = { type: 'speicher', x: -24, z: -14, rot: 0 }, TURM = { type: 'wachturm', x: 8, z: 18, rot: 0 };
  const HOF = HOME.concat([SP]), FEST = HOF.concat([TURM]);
  const RING = { l: 5, r: 7, t: 5, b: 9 };                       // Abstand der Palisade vom Almhaus (links, rechts, hinten, vorn)
  const PEOPLE = [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }, { name: 'Sepp', look: 'sepp', x: -1, z: 5 }];
  const CAM = { x: -4, z: 2, dist: 80, az: 0.35 };
  const UNLOCK = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'feuerstelle', 'huehnerstall', 'kueche', 'wetterhahn', 'kammer', 'waffenkammer'];
  const UNLOCK_SP = UNLOCK.concat(['speicher']), UNLOCK_WEHR = UNLOCK_SP.concat(['palisade', 'tor', 'wachturm']);
  const first = type => Sim.S.buildings.find(b => b.type === type && b.prog >= 1);
  const almhaus = () => Sim.S.buildings.find(b => b.type === 'almhaus');
  function ringRect() { const a = almhaus(), r = Sim.rectOf('almhaus', a.x, a.z, a.rot); return { x0: r.x0 - RING.l, x1: r.x1 + RING.r, z0: r.z0 - RING.t, z1: r.z1 + RING.b }; }
  function baueRing(opt) {
    const q = ringRect(), kf = Sim.kampf, S = Sim.S;
    for (const [a, b, c, d] of [[q.x0, q.z0, q.x1, q.z0], [q.x1, q.z0, q.x1, q.z1], [q.x1, q.z1, q.x0, q.z1], [q.x0, q.z1, q.x0, q.z0]]) kf.buildLine('palisade', a, b, c, d, opt);
    const d = Sim.doorOf(almhaus()), w = S.buildings.filter(b => b.type === 'palisade' && b.z > q.z1 - 1.5).sort((p, r) => Math.abs(p.x - d[0]) - Math.abs(r.x - d[0]))[0];
    if (w) { Sim.demolish(w.id); Sim.place('tor', w.x, w.z, 0, opt); }
  }
  // Richtet die Alm her: o = { knechte, lager: { ware: n }, soll: { ware: n }, ring, gewehre, rel, nb: { id: { rel, not, bund, tot } }, hunger (Hunger hat Folgen) }
  function prep(S, o) {
    const X = Sim.X;
    for (const b of S.buildings) if (b.type === 'wohnhuette' || b.type === 'almhaus') b.lvl = 2;
    for (const type of ['kueche', 'waffenkammer']) {
      const h = almhaus(), b = { id: S.nextId++, type, x: h.x, z: h.z, rot: h.rot, prog: 1, worker: null, host: h.id };
      if (BUILDINGS[type].slots) b.slots = [];
      S.buildings.push(b); Bus.emit('building:add', b);
    }
    for (let i = 0; i < (o.knechte || 0); i++) {
      const h = Sim.housing().free[0]; if (!h) break;
      const d = Sim.doorOf(h);
      X.addAgent({ ...(i === 0 && o.lenz !== false ? { name: 'Lenz', look: 'knecht' } : X.freshPerson(S.agents.map(a => a.name).concat(['Lenz']))), x: d[0] + (i % 3) - 1, z: d[1] + 1 + (i % 2), home: h.id });
    }
    const st = S.buildings.filter(b => b.type === 'stall');
    if (st[1]) for (const c of S.cows.slice(-Math.floor(S.cows.length / 2))) { c.stall = st[1].id; const p = X.pasturePoint(c); c.x = p[0]; c.z = p[1]; }
    const hs = S.buildings.find(b => b.type === 'huehnerstall');
    if (hs && Sim.hof) for (let i = 0; i < 4; i++) Sim.hof.addHen(hs.id);
    const sp = S.buildings.find(b => b.type === 'speicher');
    if (sp) { if (o.spLvl) sp.lvl = o.spLvl; Sim.setStaff(sp.id, 1); for (const k in o.lager || {}) { S.res[k] = (S.res[k] || 0) + o.lager[k]; K.einlagern(k, o.lager[k]); } for (const k in o.soll || {}) K.reserve(k, o.soll[k]); }
    if (o.ring) baueRing({ free: true, instant: true, ignoreAlm: true });
    if (o.gewehre) { S.res.gewehr = o.gewehre; S.res.munition = o.gewehre * 10; }
    for (const b of S.buildings) if (b.type === 'wachturm') Sim.kampf.setSturm(b.id, true);
    if (typeof o.rel === 'number') K.obrigkeit(o.rel - K.obrigkeit().rel, 'vorgeschichte');
    for (const id in o.nb || {}) K.stelle(id, o.nb[id]);
    if (o.hunger && Sim.events) Sim.events.trigger('famine', { spoil: false });
    S.flags.wehr = true;
    X.assignJobs();
  }
  const lager = k => K.speicher().lager[k] || 0;
  const hab = (S, k) => Math.floor(S.res[k] || 0) + lager(k);                                   // im Besitz: offen und im Speicher
  const naehr = o => FOOD.reduce((s, f) => s + Math.floor(o[f[0]] || 0) * f[1], 0);
  const herde = S => S.cows.length + (Sim.jahr ? Sim.jahr.inValley().length : 0);
  const leute = S => S.agents.filter(a => !a.gast && !a.arriving).length;
  const feindfrei = S => !S.foes.length && !Sim.kampf.pending() && !S.krise.verst;
  const damaged = S => { const b = S.buildings.find(b => Sim.hpOf(b) < 1 && !BUILDINGS[b.type].wall); return b && { x: b.x, z: b.z, h: (BUILDINGS[b.type].h || 4) + 3 }; };
  // „Repariere …“ ohne Sackgasse: erfüllt, wenn nichts mehr beschädigt ist – oder wenn sich das Übrige mit dem, was da ist, gar nicht bezahlen lässt
  const flick = (min = 1) => S => {
    const l = S.buildings.filter(b => b.prog >= 1 && Sim.hpOf(b) < min), zahlbar = l.filter(b => { const c = Sim.repairCost(b); return Object.keys(c).every(k => (S.res[k] || 0) >= c[k]); });
    return [!l.length || (!zahlbar.length && S.t - (S.tut.t0 || 0) > 20), l.length ? `${l.length} beschädigt` : ''];
  };
  const zugMark = g => S => { const f = S.krise.zug.find(q => q.g === g); return f && { x: f.x, z: f.z, h: 4.5 }; };
  const lostHerd = { test: S => S.t > 5 && herde(S) < 2, text: 'Von der Herde ist kaum etwas übrig. Ohne Kühe keine Milch, ohne Milch kein Käse – die Alm ernährt niemanden mehr.' };
  const lostFolk = n => ({ test: S => S.t > 5 && leute(S) < n, text: 'Die Stuben sind leer geworden. Wer noch gehen kann, ist ins Tal gezogen – mit den paar Händen, die bleiben, lässt sich die Alm nicht halten.' });
  const toMorning = { do: 'morgen', to: 7.5, when: [19, 5.5] };
  const wehrZiele = (text, mark) => [
    { id: 'auf', type: 'fn', test: S => Sim.kampf.wehr().length >= 3 || (Sim.stat('kampf.ueberfaelle') >= (S.flags.k5raid || 0) + 1 && feindfrei(S)), text: 'Biete mindestens drei Leute auf (Kapelle → Sturm läuten, oder Bewohner anwählen → „Aufbieten“)', hl: '[data-act="kAlarm"],[data-act="kMuster"]', mark: 'building:kapelle' },
    { id: 'weg', type: 'fn', test: S => Sim.stat('kampf.ueberfaelle') >= (S.flags.k5raid || 0) + 1 && feindfrei(S), text, mark: mark || 'foe' },
    { id: 'heim', type: 'fn', test: S => Sim.stat('kampf.ueberfaelle') >= (S.flags.k5raid || 0) + 1 && feindfrei(S) && !Sim.kampf.wehr().some(a => !a.gast && !(a.duty && a.duty.pat)), text: 'Schick die Leute zurück an die Arbeit („Alle Wehrleute“ → „Zurück an die Arbeit“)', hl: '#kampf-all', after: 'weg' }];
  const merkRaid = { do: 'call', fn: S => { S.flags.k5raid = Sim.stat('kampf.ueberfaelle'); } };
  // Verbrauch übersprungener Wintertage (Essen, Heu, Brennholz) – damit der Winterbericht ehrlich bleibt
  function zehre(S, tage) {
    const wb = K.winterbericht(), order = FOOD.slice().sort((a, b) => (BALANCE.prices[a[0]] || 0) / a[1] - (BALANCE.prices[b[0]] || 0) / b[1]);
    let need = wb.essen.proTag * tage;
    for (const src of ['res', 'lager']) for (const [k, v] of order) {
      if (need <= 0) break;
      const have = src === 'res' ? Math.floor(S.res[k] || 0) : lager(k), t = Math.min(have, Math.ceil(need / v)); if (t <= 0) continue;
      if (src === 'lager') K.einlagern(k, -t);
      S.res[k] -= t; need -= t * v;
    }
    for (const [k, n] of [['heu', wb.heu.proTag * tage], ['bretter', wb.holz.proTag * tage]]) {
      let rest = Math.ceil(n); const a = Math.min(rest, Math.floor(S.res[k] || 0)); S.res[k] -= a; rest -= a;
      if (rest > 0) { const b = Math.min(rest, lager(k)); if (b > 0) { K.einlagern(k, -b); S.res[k] -= b; } }
    }
  }
  const ic = (k, n, t) => [k, n, t];

  // ============================ 1 · Das schlechte Jahr ============================
  const ESSEN1 = 40, HEU1 = 20, DOERR1 = 3, HUNGER = 150;
  const doerr = S => hab(S, 'doerrobst') + hab(S, 'doerrfleisch');
  const winterRest = S => S.season === 'winter' ? Math.max(0, Math.ceil(SEASONS.winter.days - S.seasonDay + (S.krise.ext || 0) - S.clock / 24 - 0.02)) : 0;
  const hungerFail = { test: S => (S.flags.k5hunger || 0) > HUNGER * 2, text: 'Der Tisch ist seit Tagen leer. Mägde und Knechte schnüren ihre Bündel, einer nach dem andern – eine Alm, die ihre Leute nicht satt bekommt, ist keine mehr.' };
  MISSIONS.schlechtesjahr = {
    id: 'schlechtesjahr', campaign: 'krise', title: 'Das schlechte Jahr', season: 'herbst', seasons: true, diff: 'normal', krise: { jahre: ['schlecht', 'normal'] }, tradeGoals: {},
    halt: ['herbst', 2], nacht: true,
    start: {
      clock: 7.5, weather: 'rain', ration: 1, camera: CAM,
      res: { taler: 210, bretter: 30, proviant: 95, bergkaese: 6, kaese: 4, heu: 58, mehl: 6, ei: 4, medizin: 1 },
      buildings: HOME, agents: PEOPLE, cows: 7, unlocked: UNLOCK,
    },
    setup: S => { S.seasonDay = 2; prep(S, { knechte: 8, gewehre: 2, hunger: true }); Sim.setWeather('rain', 300, 'cloudy', 4000); },
    fail: [lostHerd, lostFolk(6), hungerFail],
    steps: [],
    victory: { title: 'Durch den Winter gebracht', text: 'Ein Sommer, der keiner war, ein Händler, der das Dreifache verlangt, Mäuse im Mehl – und trotzdem ist im Frühjahr noch jemand da, der die Stalltür aufmacht. Die Alm hat gelernt, was eine eiserne Reserve wert ist.',
      stats: S => [ic('pop', leute(S), 'Leute haben den Winter überstanden'), ic('milch', herde(S), 'Kühe im Stall und im Tal'), ic('proviant', Sim.stat('krise.reserve'), 'Portionen aus der Notreserve'), ic('taler', Math.floor((S.flags.k5hunger || 0) / 45), 'Mahlzeiten mit leerem Tisch')] },
  };
  MISSIONS.schlechtesjahr.steps = schritte(MISSIONS.schlechtesjahr, [
    { id: 'zeichen', chapter: 1, title: 'Der Hundertjährige Kalender',
      unlock: ['speicher'],
      intro: [
        { who: 'vroni', text: 'Es regnet seit Wochen, Sepp. Das Gras steht nicht, es liegt. Die Kühe geben die halbe Milch, und der Stadel ist zu Michaeli noch nicht einmal voll.' },
        { who: 'sepp', text: 'I hab\'s kemma seh\'n, Madl. D\'Mäus ziag\'n scho im Summa in d\'Häuser. So a Jahr hab i z\'letzt als Bua derlebt – und des vergiss i meiner Lebtag ned.' },
        { who: 'sepp', text: 'Mei Kreuz macht nimmer mit, aber mei Kopf woaß no, was ma damals \'baut ham: an Speicher auf Stoabeiner. Da kimmt koa Maus eini, da verdirbt nix, und koa Dieb find\'t\'s.' },
        { who: 'vroni', text: 'Dann bauen wir einen, bevor der Winter da ist. Der Lenz soll dir die Balken tragen, Sepp – du sagst nur, wohin.' },
      ],
      goals: [
        { id: 'b', type: 'built', b: 'speicher', n: 1, text: 'Baue einen Vorratsspeicher (Bauleiste: Nahrung)', hl: '[data-build="speicher"]', mark: [SP.x, SP.z] },
        { id: 'w', type: 'fn', test: () => Sim.builtOf('speicher').some(b => Sim.crewOf(b).length >= 1), text: 'Teile einen Vorratsmeister ein (Vorratsspeicher anwählen → Personal „+“)', mark: 'building:speicher', hl: '[data-act="staff+"]', after: 'b' },
      ],
      outro: [{ who: 'sepp', text: 'So g\'hört si des. Und jetzt schau links auf d\'Leist\'n „Lage“: Da steht, wia lang\'s langt – Ess\'n, Heu und Holz, gegen an Winter g\'rechnet. Rot hoaßt: Es langt ned.' }],
    },
    { id: 'reserve', chapter: 2, title: 'Die eiserne Reserve',
      intro: [
        { who: 'sepp', text: 'Was im Speicher liegt, rührt koana o, solang no was auf\'m Tisch steht. Erst wenn d\'Kammer laar is, brecha d\'Leut d\'Reserve o. Des is da ganze Witz dro.' },
        { who: 'sepp', text: 'Heu g\'hört aa eini: Im Speicher braucht\'s bloß an halb\'n Platz, und im Stadel is wieder Luft für des, was da Mahder no z\'sammkratzt.' },
        { who: 'vroni', text: 'Und der Vorratsmeister dörrt, was der Holunder noch hergibt. Dörrobst hält, bis wir es brauchen – Sirup kauft in so einem Jahr ohnehin keiner.' },
      ],
      goals: [
        { id: 'e', type: 'fn', test: () => { const v = naehr(K.speicher().lager); return [v >= ESSEN1, `${Math.min(v, ESSEN1)} / ${ESSEN1}`]; }, text: `Lagere Essen für ${ESSEN1} Nährwert ein (Vorratsspeicher anwählen → „+5“)`, mark: 'building:speicher', hl: '[data-act="krIn_proviant"]' },
        { id: 'h', type: 'fn', test: () => { const v = lager('heu'); return [v >= HEU1, `${Math.min(v, HEU1)} / ${HEU1}`]; }, text: `Lagere ${HEU1} Heu ein – dann hat der Stadel wieder Platz`, mark: 'building:speicher', hl: '[data-act="krIn_heu"]' },
        { id: 'd', type: 'fn', test: S => { const v = doerr(S); return [v >= DOERR1, `${Math.min(v, DOERR1)} / ${DOERR1}`]; }, text: `Warte, bis der Vorratsmeister ${DOERR1} Portionen gedörrt hat` },
      ],
      outro: [{ who: 'vroni', text: 'Es riecht nach Rauch und Holunder. Ein Anfang, Sepp. Aber satt macht das noch keine zehn Leute über drei Wintertage.' }],
    },
    { id: 'haendler', chapter: 3, title: 'Teures Brot',
      onStart: [{ do: 'trader' }],
      intro: [
        { who: 'xaver', text: 'Griaß eich. Schaut\'s ned so – i mach d\'Preis ned. Im Tal is d\'Ernt\' verfault, für a Sackl Mehl raufa s\' am Markt. Was i hab, kost\' heuer mehr ois as Anderthalbfache.' },
        { who: 'vroni', text: 'Mehr als das Anderthalbfache! Xaver, davon leert sich die Kasse, bevor die Kammer voll ist.' },
        { who: 'xaver', text: 'Dafür zahl i für dein Kaas aa mehra. Überleg da\'s guat, was d\' hergibst: Kaas macht satt. Taler ned.' },
        { who: 'sepp', text: 'Kaffa, dörr\'n – oder an Riem enger schnall\'n: Mit karge Rationen langt ois doppelt so lang. Aber d\'Leut merka si des, Vroni.' },
      ],
      goals: [
        { id: 'e', type: 'fn', test: () => { const w = K.winterbericht(); return [w.essen.reicht, `reicht ${Math.floor(w.essen.tage * 10) / 10} von ${Math.ceil(w.winter * 11) / 10} Tagen`]; },
          text: 'Bring das Essen im Winterbericht auf Grün (Leiste „Lage“): beim Händler kaufen, dörren – oder die Rationen kürzen', mark: 'trader', hl: '#trade-btn' },
      ],
      outro: [{ who: 'xaver', text: 'I bleib no bis morg\'n, mei Muli lahmt. Aber sperr dei Tür zua, Vroni: Am Saumpfad san mir heit Leut begegnet, de ham nix mehr z\'verlier\'n.' }],
    },
    { id: 'bettler', chapter: 4, title: 'Hunger im Tal',
      onStart: [merkRaid, { do: 'call', fn: () => { K.bettler(3); } }],
      intro: [
        { who: 'sepp', text: 'Da kemman s\' scho. Drei G\'stalt\'n, dürr wia Zaunsteck\'n. Bettelleut ausm Tal – vor am Jahr san des no Tagwerker g\'wen mit am Dach überm Kopf.' },
        { who: 'vroni', text: 'Wir haben selber kaum genug, Sepp.' },
        { who: 'sepp', text: 'I sag da ned, was d\' doa sollst. Gib eahna was, lass s\' dafür Holz hacka, oder schick s\' weiter. Bloß oans: A Hungriger, den ma wegjagt, kimmt manchmal wieder. Und ned zum Bitt\'n.' },
      ],
      goals: [
        { id: 'b', type: 'fn', test: S => !!S.flags.k5bettler, text: 'Entscheide, was mit den Bettlern geschieht (Leiste „Lage“ oder einen Bettler anwählen)', mark: zugMark('bettel'), hl: '[data-kr="bettler"]' },
        { id: 'r', type: 'fn', test: S => !!S.flags.k5bettler && !K.bettelzug() && feindfrei(S) && !Sim.kampf.wehr().length, text: 'Warte, bis wieder Ruhe auf der Alm ist (kommt es zum Äußersten: Leute aufbieten und danach heimschicken)', mark: 'foe', after: 'b' },
      ],
      outro: [{ who: 'sepp', get text() { const w = Sim.S.flags.k5bettler; return w === 'gegeben' ? 'Sie san weiterzog\'n, satt für oan Tag. Mehra hamma ned doa kenna. Aber des hamma do.' : w === 'arbeit' ? 'G\'hackt ham s\' wia d\'Wild\'n, für a Schüssel Supp\'n. A ehrlicher Handel – wenn ma\'s so nenna mog.' : w === 'marodeure' ? 'Jetzt woaßt, wia Hunger ausschaugt, wenn er nimmer bitt\'. I mach koan an Vorwurf, Madl. I sag bloß: So schaugt er aus.' : 'Furt san s\'. Koana hat si umdraht. I woaß ned, was mir liaba g\'wen waar.'; } }],
    },
    { id: 'bericht', chapter: 5, title: 'Der Winterbericht',
      intro: [
        { who: 'sepp', text: 'Lang halt des Wetter nimmer, i spür\'s in de Knia. Bevor da Schnee kimmt, muaß da Bericht grün sei: Ess\'n, Heu und Brennholz für drei Tag – und a Handbreit drüber.' },
        { who: 'vroni', text: 'Sieben Kühe fressen im Winter mehr Heu, als der Stadel fasst. Was im Speicher liegt, zählt mit – also weiter einlagern, damit der Mahder Platz hat.' },
      ],
      goals: [
        { id: 'g', type: 'fn', test: () => { const w = K.winterbericht(), eng = [['essen', 'Essen'], ['heu', 'Heu'], ['holz', 'Brennholz']].filter(q => !w[q[0]].reicht).map(q => q[1]); return [w.reicht, eng.length ? 'knapp: ' + eng.join(', ') : '']; },
          text: 'Bring den Winterbericht ganz auf Grün: Essen, Heu und Brennholz reichen für den Winter (Leiste „Lage“)', hl: '#krise-hud' },
      ],
      onComplete: [{ do: 'traderGo' }],
      outro: [
        { who: 'sepp', text: 'Grün. Des hoaßt ned, dass\'s leicht werd, Madl. Des hoaßt bloß: Mir ham do, was ma doa kenna.' },
        { who: 'xaver', text: 'I pack\'s. Wenn da Pfad zua is, seht\'s mi vorm Frühjahr nimmer. Pfiat eich Gott – und des moan i heuer so, wia i\'s sag.' },
      ],
    },
    { id: 'winter', chapter: 6, title: 'Schnee',
      onStart: [{ do: 'morgen', to: 7, text: 'Über Nacht ist es still geworden. Dann schneit es, tagelang …', then: S => { Sim.jahr.setSeason('winter', 1); zehre(S, 1); Sim.setWeather('cloudy', 4000); S.flags.k5hunger = 0; } }, merkRaid],
      intro: [
        { who: 'vroni', text: 'Der Pfad ist zu. Kein Händler, kein Bote, nichts. Jetzt haben wir nur noch, was in Kammer, Stadel und Speicher liegt.' },
        { who: 'sepp', text: 'Und d\'Mäus, vergiss d\'Mäus ned – de fress\'n mit, was offen umanandliegt. Schau jed\'n Tag auf\'n Bericht. Wenn\'s eng werd: Riem enger, bevor da Tisch laar is, ned danach.' },
      ],
      timers: [{ id: 'wolf', when: S => S.season === 'winter' && S.seasonDay >= 2 && S.clock >= 16.5 && S.clock < 18, do: [{ do: 'spawn', kind: 'wolf', n: 2, opt: { warn: 30 } }, { do: 'dialog', lines: [{ who: 'sepp', text: 'Hörst as? D\'Wölf. Da Hunger treibt s\' aus\'m Wald bis an d\'Stalltür. Läut Sturm – a Wolf, der an Knecht mit da Gabel sieht, überlegt si\'s.' }] }] }],
      goals: [
        { id: 'f', type: 'fn', test: S => [S.season === 'fruehling', S.season === 'winter' ? `noch ${winterRest(S)} ${winterRest(S) === 1 ? 'Tag' : 'Tage'}` : ''], text: 'Überstehe den Winter, bis der Saumpfad wieder frei ist' },
        { id: 'h', type: 'fn', test: S => [S.season === 'fruehling' && (S.flags.k5hunger || 0) <= HUNGER, (S.flags.k5hunger || 0) > 5 ? `${Math.floor((S.flags.k5hunger || 0) / 45)} Mahlzeiten ausgefallen` : 'alle satt'], text: 'Ohne Hunger: Der Tisch darf nicht länger als drei Mahlzeiten leer bleiben' },
        { id: 'w', type: 'fn', test: S => S.season === 'fruehling' && feindfrei(S), text: 'Halte die Wölfe vom Stall fern (Sturm läuten; im Winterstall ist das Vieh sicher)', mark: 'foe' },
      ],
      onComplete: [{ do: 'call', fn: () => { if (Sim.kampf.wehr().length) Sim.kampf.dismiss('all'); } }, { do: 'give', res: { proviant: 40 } }, { do: 'toast', text: 'Der Saumpfad ist frei: Der Xaver bringt als Erstes einen Sack Saatkartoffeln und Mehl herauf (+40 Proviant).', kind: 'good' }, { do: 'abschluss' }],
      outro: [
        { who: 'sepp', text: 'Hörst as tropf\'n, Vroni? Des is da Schnee vom Dach. Mir san durch. Alle mitanand.' },
        { who: 'vroni', text: 'Diesmal, Sepp. Aber der Xaver sagt, im Tal liegen sie krank in den Stuben. Und was im Tal umgeht, bleibt nicht im Tal.' },
      ],
    },
  ]);

  // ================================ 2 · Die Seuche ================================
  const lenz = S => S.agents.find(a => a.name === 'Lenz');
  const kranke = () => Sim.events.sick().length;
  const seucheDa = S => Sim.stat('ev.plague') > 0;
  const gesund = S => seucheDa(S) && !kranke() && !Sim.events.active('plague').length;
  const viehVorbei = () => Sim.stat('ev.cattlePlague') > 0 && !Sim.events.active('cattlePlague').length;
  const tote = S => (S.flags.k5tote || []).length;
  // Fortschrittszeile zur Pflege: Wer ist in Gefahr, und wie lange noch?
  const pflege = S => {
    let worst = null; for (const a of Sim.events.sick()) { const c = Sim.events.care(a); if (c && c.sev && !c.safe && (!worst || c.left < worst.c.left)) worst = { a, c }; }
    if (!worst) return Sim.events.sick().some(a => a.sev) ? 'Schwerkranke: üppige Kost halten!' : '';
    const t = Math.max(0, Math.ceil(worst.c.left));
    return `${worst.a.name}: ${worst.c.sev === 2 ? 'braucht Medizin' : 'braucht Medizin oder üppige Kost'} – noch ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  };
  const bote = (id, anl, opt) => K.bote(id, anl, opt) ? undefined : false;
  FRAGEN.schwaig = {
    titel: 'Der Bub vom Schwaighof', wer: 'Ein Kind, barfuß, außer Atem',
    text: '„D\'Muatta schickt mi. Bei uns lieg\'n fünfe im Fieber, und d\'Kloane kriagt schier koa Luft mehr. Habts a Medizin? Und a weng was zum Ess\'n – es kocht ja koana mehr.“',
    antworten: [
      { id: 'alles', label: 'Medizin und Essen schicken', hint: '2 Medizin und 12 Proviant. Jemand von der Alm trägt es hinüber – und was drüben hilft, fehlt hier: Flackert das Fieber noch einmal auf, muss neue Medizin her.', gold: true, aus: S => S.res.medizin < 2 || S.res.proviant < 12, tun: () => bote('schwaig', 'hilfe', { gib: { medizin: 2, proviant: 12 } }) },
      { id: 'essen', label: 'Nur Essen schicken', hint: '12 Proviant. Die Medizin bleibt bei den eigenen Kranken.', aus: S => S.res.proviant < 12, tun: () => bote('schwaig', 'hilfe', { gib: { proviant: 12 } }) },
      { id: 'nichts', label: '„Mir ham selber Kranke.“', hint: 'Der Bub geht mit leeren Händen heim. Am Schwaighof wird man es nicht vergessen.' },
    ],
  };
  MISSIONS.seuche = {
    id: 'seuche', campaign: 'krise', title: 'Die Seuche', season: 'fruehling', diff: 'normal', krise: { nachbarn: ['sonnberg', 'schwaig'] }, tradeGoals: {},
    start: {
      clock: 7.5, weather: 'cloudy', ration: 1, camera: CAM,
      res: { taler: 55, bretter: 34, proviant: 130, bergkaese: 3, kaese: 3, heu: 24, mehl: 6, ei: 4 },
      buildings: HOF, agents: PEOPLE, cows: 7, unlocked: UNLOCK_SP,
    },
    setup: S => prep(S, { knechte: 8, gewehre: 2, lager: { medizin: 2, proviant: 30, doerrobst: 8 } }),
    fail: [lostHerd, lostFolk(6), { test: S => tote(S) >= 4, text: 'Vier frische Gräber hinter der Kapelle. Wer noch auf den Beinen ist, packt und geht – auf dieser Alm, sagen sie im Tal, wohnt jetzt das Fieber.' }],
    steps: [],
    victory: { title: 'Das Fieber ist vorüber', text: 'Es hat gedauert, bis in den Stuben wieder gelacht wurde. Der Saumpfad ist frei, das Vieh steht wieder auf der Weide – und hinter der Kapelle weiß jeder, wie viele Kreuze dazugekommen sind.',
      stats: S => [ic('pop', leute(S), 'Leute sind am Leben'), ic('medizin', tote(S), tote(S) === 1 ? 'Grab hinter der Kapelle' : 'Gräber hinter der Kapelle'), ic('milch', S.cows.length, 'Kühe haben die Seuche überstanden'), ic('proviant', Sim.stat('krise.geholfen'), 'Bitten der Nachbarn erfüllt')] },
  };
  MISSIONS.seuche.steps = schritte(MISSIONS.seuche, [
    { id: 'fieber', chapter: 1, title: 'Das Fieber',
      intro: [
        { who: 'sepp', text: 'Da Xaver hat gestern g\'huast\' wia a alter Hund, und heit in da Fruah steht da Lenz ned auf. Glüahhoaß is er, Vroni. Mei Bua.' },
        { who: 'vroni', text: 'Das Talfieber. Sepp, setz dich hin – du hilfst ihm nicht, wenn du selber umfällst. Im Speicher liegen noch zwei Fläschchen Medizin, die holen wir heraus.' },
        { who: 'sepp', text: 'Und kochts was G\'scheits! A Kranker mit laarm Mag\'n steht nimmer auf. Üppig auftisch\'n, solang oana liegt – des is jetzt koa Verschwendung.' },
        { who: 'vroni', text: 'Merk dir\'s, Sepp: Wen es schwer erwischt, den bringt nur Medizin durch – oder üppige Kost, vom ersten bis zum letzten Fiebertag. Bei normaler Kost bleiben einem Schwerkranken keine drei Stunden.' },
      ],
      timers: [{ id: 'f1', at: 3, do: [{ do: 'event', ev: 'plague', warn: 0, n: 2, severe: false }, { do: 'call', fn: S => { const a = lenz(S) || S.agents.find(q => q.base === 'knecht' && !(q.sick > 0)); if (a) Sim.events.trigger('plague', { warn: 0, ids: [a.id], severe: true }); } }] }],
      goals: [
        { id: 'r', type: 'ration', n: 2, text: 'Stelle auf üppige Rationen um (Almhaus anwählen → Rationen) – Schwerkranke überstehen das Fieber nur mit Medizin oder durchgehend üppiger Kost', mark: 'building:almhaus', hl: '[data-act="ration2"]' },
        { id: 'm', type: 'fn', test: S => [seucheDa(S) && (S.agents.some(a => a.med) || !kranke()), pflege(S)], text: 'Hole die Medizin aus dem Vorratsspeicher (anwählen → „−5“ bei der Medizin) – die schwersten Fälle bekommen sie von selbst zuerst', mark: 'building:speicher', hl: '[data-act="krOut_medizin"]' },
      ],
      outro: [{ who: 'vroni', text: 'Zwei Fläschchen für drei Kranke. Und der Xaver müsste längst wieder heroben sein mit Nachschub … Sepp, da stimmt etwas nicht.' }],
    },
    { id: 'sperre', chapter: 2, title: 'Abgeschnitten',
      onStart: [{ do: 'event', ev: 'blockade', warn: 0, reason: 0, markets: 3 }],
      intro: [
        { who: 'sepp', text: 'A Mur\'n hat an Saumpfad verschütt\'. Koa Händler, koa Medizin, koa Mehl – und im Tal schaufelt koana, de lieg\'n ja selber alle.' },
        { who: 'sepp', text: 'Oana von uns muaß owi und den Weg frei macha. Der fehlt dann an halb\'n Tag bei da Arbeit – aber sunst hock\'n ma da herob\'n wia d\'Maus in da Fall\'n.' },
        { who: 'vroni', text: 'Und wenn es schneller gehen muss: Die Notburga vom Sonnberg kennt sich mit Kräutern aus. Für ein Bündel Bretter gibt sie Medizin – ein Bote geht über die Lage zu ihr.' },
      ],
      timers: [{ id: 'f3', after: 's', do: [{ do: 'event', ev: 'plague', warn: 25, n: 2, severe: false }] }],
      goals: [
        { id: 's', type: 'fn', test: S => !!S.flags.k5weg || !!(Sim.events.blockade() || {}).sent, text: 'Schicke einen Knecht oder eine Magd ins Tal, um den Saumpfad frei zu machen (Almhaus anwählen)', mark: 'building:almhaus', hl: '[data-ev="send"]' },
        { id: 'w', type: 'fn', test: S => [!!S.flags.k5weg, pflege(S)], text: 'Halte durch, bis der Weg frei ist – das Fieber greift weiter um sich (üppige Kost bringt Schwerkranke durch; Medizin tauscht die Notburga gegen Bretter)', after: 's' },
      ],
      onComplete: [{ do: 'trader' }],
      outro: [{ who: 'xaver', text: 'Da bin i, grad no. Drunt lieg\'n s\' reihenweis. Medizin hab i, aber billig is s\' ned – und, Vroni: Bei meim Muli hat\'s aa scho o\'g\'fangt. As Viech kriagt\'s aa.' }],
    },
    { id: 'vieh', chapter: 3, title: 'Die Seuche im Stall',
      timers: [{ id: 'v1', at: 3, do: [{ do: 'event', ev: 'cattlePlague', warn: 0, n: 1, severe: false }, { do: 'event', ev: 'cattlePlague', warn: 0, n: 1, severe: true }] }],
      intro: [
        { who: 'sepp', text: 'Zwoa Küah steh\'n mit hängade Köpf im Eck und rühr\'n koa Heu o. Wenn de bei de andern bleib\'n, liegt in drei Tag da ganze Stall.' },
        { who: 'sepp', text: 'Absondern, glei. Und dann muaßt di entscheid\'n, Madl: A Flascherl Medizin für a Kuah – oder für an Mensch\'n. Für alle langt\'s ned. A schwer kranke Kuah ohne Medizin verreckt; schlacht\'st as vorher, gibt s\' wenigstens no a Fleisch.' },
      ],
      goals: [
        { id: 'i', type: 'fn', test: () => Sim.stat('ev.cattlePlague') > 0 && Sim.events.sickCows().every(c => c.iso), text: 'Sondere die kranken Kühe ab (Stall anwählen → „Absondern“)', mark: 'building:stall', hl: '[data-ev^="iso:"]' },
        { id: 'v', type: 'fn', test: () => [viehVorbei(), Sim.events.sickCows().length ? `${Sim.events.sickCows().length} krank` : ''], text: 'Überstehe die Viehseuche: Medizin geben, notschlachten – oder abwarten', mark: 'building:stall', hl: '[data-ev^="treat:"],[data-ev^="cull:"]' },
      ],
      outro: [{ who: 'vroni', text: 'Der Stall ist ausgeräuchert, die Tröge sind gescheuert. Sepp – da kommt ein Kind den Hang herauf. Ganz allein.' }],
    },
    { id: 'bitte', chapter: 4, title: 'Die Bitte',
      onStart: [{ do: 'call', fn: () => { K.not('schwaig', 0.6); } }, { do: 'frage', id: 'schwaig' }],
      intro: [
        { who: 'sepp', text: 'Des is da Jüngste von de Schwaiger. Neun Leut hock\'n da drent auf oam Haufa – wenn da as Fieber eini kimmt, bleibt koana verschont.' },
        { who: 'vroni', text: 'Und wir haben selber noch Kranke im Haus. Jedes Fläschchen, das über den Berg geht, fehlt hier. Jedes, das hierbleibt, fehlt dort.' },
      ],
      goals: [
        { id: 'q', type: 'frage', q: 'schwaig', text: 'Entscheide, was der Bub vom Schwaighof mit heimnimmt' },
        { id: 'g', type: 'fn', test: S => [!!S.flags.k5rueck && gesund(S), pflege(S) || (kranke() ? `${kranke()} krank` : '')], text: 'Pflege die eigenen Kranken gesund (Medizin, üppige Rationen) – bei Lebensgefahr hilft nur Medizin: beim Xaver kaufen oder bei der Notburga tauschen', mark: S => { const a = Sim.events.sick().find(q => q.sev); return a ? { x: a.x, z: a.z, h: 4 } : null; }, after: 'q' },
      ],
      // Der Rückfall: Kurz nachdem der Bub fort ist, flackert das Fieber noch einmal auf – ein Fall, den nur Medizin rettet. Wer ein Fläschchen behalten
      // hat (oder gleich eines nachkauft – der Xaver steht noch da), verliert niemanden; wer alles weggegeben hat und nicht nachkaufen kann, zahlt dafür.
      tick: S => {
        const f = S.flags; if (!f.k5w_schwaig || f.k5rueck) return;
        if (!f.k5rueckT) { f.k5rueckT = S.t + 25; return; }
        if (S.t < f.k5rueckT) return;
        f.k5rueck = 1;
        const a = S.agents.find(q => q.base === 'knecht' && !q.gast && !q.arriving && !q.duty && !(q.sick > 0) && q.name !== 'Lenz') || S.agents.find(q => q.base === 'knecht' && !q.gast && !q.arriving && !(q.sick > 0) && !(q.duty && (q.duty.k === 'bote' || q.duty.k === 'wegbau')));
        if (!a) return;
        const med = Math.floor(S.res.medizin || 0);
        Sim.events.trigger('plague', { warn: 0, ids: [a.id], severe: 2 });
        Bus.emit('toast', med >= 1 ? `Das Fieber flackert noch einmal auf: ${a.name} liegt im hohen Fieber. Gut, dass noch Medizin im Haus ist.` : `Das Fieber flackert noch einmal auf: ${a.name} liegt im hohen Fieber, und im Haus ist kein Tropfen Medizin mehr. Der Xaver hat welche (12 Taler), die Notburga tauscht sie gegen Bretter – aber es eilt!`, med >= 1 ? 'good' : 'warn');
      },
      outro: [{ who: 'sepp', get text() { const w = Sim.S.flags.k5w_schwaig; return w === 'alles' ? 'Er is g\'rennt, als hätt er Flügel. Ob\'s drent no reicht, woaß da Herrgott. Aber mir ham\'s eahna ned verwehrt.' : w === 'essen' ? 'A Sackl Mehl hat er trag\'n, da Bua, und z\'ruckg\'schaut hat er zwoamoi. Wega da Medizin. I hab weggschaut.' : 'Er hat ned bettelt und ned g\'woant. Bloß g\'nickt und is ganga. Des vergiss i schwerer, ois wenn er g\'schrian hätt.'; } }],
    },
    { id: 'danach', chapter: 5, title: 'Hinter der Kapelle',
      onStart: [{ do: 'traderGo' }],
      intro: [
        { who: 'vroni', get text() { const n = tote(Sim.S); return n ? `Es ist vorbei, Sepp. Aber ${n === 1 ? 'einer ist' : n + ' sind'} nicht mehr aufgestanden. Die Toten müssen unter die Erde, bevor wir an irgendetwas anderes denken.` : 'Es ist vorbei, Sepp. Alle sind wieder auf den Beinen – ich mag es noch gar nicht glauben. Hinter der Kapelle ist kein neues Kreuz dazugekommen.'; } },
        { who: 'sepp', text: 'Stell wieder auf normale Kost um, Vroni – d\'Kammer is ned unendlich. Und lass d\'Leut a Stund in d\'Kapell\'n. Des brauch\'n s\' jetzt mehra ois an Speck.' },
      ],
      goals: [
        { id: 't', type: 'fn', test: () => !Sim.kadaver.list().some(c => c.kind === 'mensch'), text: 'Lass die Toten zur Kapelle tragen und begraben (Leichnam anwählen → „Vorrangig wegräumen“)', mark: S => { const c = Sim.kadaver.list().find(q => q.kind === 'mensch'); return c && { x: c.x, z: c.z, h: 3 }; } },
        { id: 'r', type: 'fn', test: S => S.ration === 1, text: 'Stelle wieder auf normale Rationen um (Almhaus anwählen)', mark: 'building:almhaus', hl: '[data-act="ration1"]' },
        { id: 'b', type: 'fn', test: S => !S.agents.some(a => a.duty && (a.duty.k === 'bote' || a.duty.k === 'wegbau')), text: 'Warte, bis alle Boten zurück sind' },
      ],
      onComplete: [{ do: 'give', res: { proviant: 30 } }, { do: 'toast', text: 'Der Xaver lässt einen Sack Mehl da: „Zahl\'s, wenn\'s wieder geht.“ (+30 Proviant)', kind: 'good' }, { do: 'abschluss' }],
      outro: [
        { who: 'sepp', get text() { return lenz(Sim.S) ? 'Da Lenz sitzt wieder auf da Hausbank und schnitzt. Dünn is er wor\'n. Aber er schnitzt.' : 'I hab eahm no as Schnitzmesser in d\'Hand g\'legt. Des hat er mög\'n, da Lenz. – Lass guat sei, Vroni. I mog ned red\'n.'; } },
        { who: 'vroni', text: 'Der Xaver sagt, im Tal werben sie Soldaten. Der Landesherr braucht Leute, Vieh und Käse – und wo er nicht bekommt, was er will, da nimmt er es sich.' },
      ],
    },
  ]);

  // ============================== 3 · Soldaten im Tal =============================
  const fordN = S => S.flags.k5fordN || 0;
  const fordStand = S => { const f = K.forderung(); return f ? f.st : ''; };
  // Ziele zu einer Forderung: n = die wievielte der Mission; erst antworten, dann abwarten (oder ausfechten), bis der Trupp fort ist
  const fordZiele = (n, text, text2) => [
    { id: 'a', type: 'fn', test: S => fordN(S) >= n || ['sucht', 'quartier', 'geht'].includes(fordStand(S)), text, mark: zugMark('trupp'), hl: '[data-kr="forderung"]' },
    { id: 'z', type: 'fn', test: S => fordN(S) >= n && !K.forderung() && feindfrei(S) && !Sim.kampf.wehr().some(a => !a.gast && !(a.duty && a.duty.pat)),
      text: text2 || 'Warte, bis der Trupp abgezogen ist (nach einem Gefecht: Leute zurück an die Arbeit schicken)', mark: S => (S.foes[0] ? { x: S.foes[0].x, z: S.foes[0].z, h: 4 } : zugMark('trupp')(S)), after: 'a' }];
  const fordWort = { geliefert: /*t*/'gegeben', nichts: /*t*/'versteckt', gefunden: /*t*/'erwischt', widerstand: /*t*/'gewehrt', gepfaendet: /*t*/'gepfändet', ende: /*t*/'beherbergt' };
  const ESSEN3 = 170;
  MISSIONS.soldaten = {
    id: 'soldaten', campaign: 'krise', title: 'Soldaten im Tal', season: 'sommer', diff: 'normal', krise: { obrigkeit: true }, tradeGoals: {}, nacht: true,
    start: {
      clock: 8, weather: 'clear', ration: 1, camera: CAM,
      res: { taler: 130, bretter: 40, proviant: 150, bergkaese: 14, kaese: 6, heu: 36, mehl: 8, ei: 6, medizin: 1 },
      buildings: HOF, agents: PEOPLE, cows: 8, unlocked: UNLOCK_SP,
    },
    setup: S => { const v = vorgeschichte(); prep(S, { knechte: Math.max(6, Math.min(8, v.neu ? 8 : v.leute)), gewehre: 3, rel: 0, lager: { proviant: 40, doerrobst: 10 } }); },
    fail: [lostHerd, lostFolk(5)],
    steps: [],
    victory: { title: 'Sie sind abgezogen', text: 'Dreimal sind die Trommeln den Saumpfad heraufgekommen, dreimal hat die Alm eine Antwort geben müssen. Was es gekostet hat, steht in der Kammer, im Stall und in den Stuben – und was es wert war, wird sich zeigen.',
      stats: S => [ic('pop', leute(S), 'Leute sind auf der Alm geblieben'), ic('milch', S.cows.length, 'Kühe im Stall'), ic('taler', Sim.stat('krise.geliefert'), 'Forderungen erfüllt'), ic('gewehr', Sim.stat('krise.widersetzt') + Sim.stat('krise.versteckt') + Sim.stat('krise.entdeckt'), '-mal versteckt oder widersetzt')] },
  };
  MISSIONS.soldaten.steps = schritte(MISSIONS.soldaten, [
    { id: 'trommeln', chapter: 1, title: 'Trommeln am Saumpfad',
      onStart: [merkRaid, { do: 'call', fn: () => { K.fordere({ art: 'abgabe', frist: 420 }); } }],
      intro: [
        { who: 'sepp', text: 'Hörst as, Vroni? Trommeln. Des is koa Kirchweih. Da Landesherr führt Kriag, und sei Heer frisst as Land kahl – jetzt san s\' bei uns.' },
        { who: 'hauptmann', text: 'Hauptmann von Rechberg, im Namen des Landesherrn. Die Truppe braucht Verpflegung. Ich lasse zählen, was hier liegt, und nehme, was der Armee zusteht. Sie haben Bedenkzeit – nicht viel.' },
        { who: 'sepp', text: 'Vier Weg\' gibt\'s, Madl, und koana is umasunst. Gibst her, kriagst an Schutzbrief. Handelst, lasst er vielleicht nach. Versteckst as – dann bet, dass s\' nix find\'n.' },
        { who: 'sepp', text: 'Und da vierte Weg … dene eahnane Karabiner trag\'n weiter ois unsere Büchs\'n, und hinter dene vier kemman no mehra. I sag\'s bloß, damit\'st as woaßt.' },
      ],
      goals: fordZiele(1, 'Gib dem Hauptmann eine Antwort: liefern, verhandeln, verstecken – oder dich widersetzen (Leiste „Lage“)'),
      outro: [{ who: 'sepp', get text() { const w = Sim.S.flags.k5ford; return w === 'geliefert' ? 'Furt san s\', mit unserm Kaas auf\'m Buckl. Dafür hängt a Zettl mit am Siegel an da Tür. Ob der was wert is, wiss\'n ma, wenn da Nächste kimmt.' : w === 'nichts' ? 'Nix ham s\' g\'fund\'n. I hab g\'schwitzt wia a Ross. Des geht oamoi guat, Vroni, vielleicht zwoamoi.' : w === 'gefunden' ? 'G\'fund\'n ham s\' ois, und g\'straft ham s\' uns obendrei. Jetzt steh\'n ma auf seiner List\'n – und ned auf da guat\'n.' : w === 'widerstand' ? 'Jetzt is\'s g\'scheh\'n. Mir ham auf Soldat\'n vom Landesherrn g\'schoss\'n. Des vergisst der ned, Vroni. Der ned.' : 'Z\'lang g\'wart\'. Sie ham si selber bedient – und an Schutzbrief gibt\'s für sowas ned.'; } }],
    },
    { id: 'quartier', chapter: 2, title: 'Einquartierung',
      onStart: [toMorning, merkRaid, { do: 'call', fn: () => { K.fordere({ art: 'quartier', n: 4, tage: 1, frist: 360 }); } }],
      intro: [
        { who: 'vroni', text: 'Schon wieder Trommeln, Sepp. Sie waren doch gerade erst da!' },
        { who: 'hauptmann', text: 'Meine Leute brauchen ein Dach und eine warme Mahlzeit. Vier Mann, bis morgen. Betten und Kost stellt die Alm. Das ist keine Bitte.' },
        { who: 'sepp', text: 'Vier Esser mehra, und unsere Buam lieg\'n derweil im Heu. Aber: A Soldat, der bei dir am Tisch g\'hockt is, zünd\'t da ned so leicht as Dach o. Überleg da\'s.' },
      ],
      goals: [fordZiele(2, 'Gib dem Hauptmann eine Antwort: Quartier geben, verhandeln – oder dich widersetzen')[0]],
      outro: [{ who: 'vroni', get text() { return fordStand(Sim.S) === 'quartier' ? 'Sie sitzen in meiner Stube und löffeln unsere Suppe. Einer hat sich bedankt, Sepp. Ein ganz junger – jünger als der Lenz.' : Sim.S.flags.k5ford === 'widerstand' ? 'Sie haben angelegt, Sepp. Auf unserem eigenen Hof.' : 'Er hat mit sich reden lassen. Diesmal.'; } }],
    },
    { id: 'gaeste', chapter: 3, title: 'Fremde am Tisch',
      intro: [{ who: 'sepp', get text() { return fordStand(Sim.S) === 'quartier' ? 'Lass s\' ess\'n und schlafa, und schau, dass d\'Kammer ned laar werd: Kriag\'n de nix, nehman s\' si\'s aus da Kass\'. Morg\'n san s\' furt.' : 'Koa Soldat schlaft heit unter unserm Dach. Schau, dass ois wieder sei Ordnung hat, bevor da Nächste aufikimmt – und der kimmt.'; } }],
      goals: [fordZiele(2, '', 'Überstehe die Einquartierung, bis die Soldaten abziehen (sie essen mit – halte die Kammer gefüllt)')[1]].map(g => { delete g.after; return g; }),
      outro: [{ who: 'sepp', text: 'So. Da Hof g\'hört wieder uns. Bloß – hast g\'seh\'n, wia der Hauptmann unsere Buam o\'g\'schaut hat? Wia a Viehhändler am Markt.' }],
    },
    { id: 'aushebung', chapter: 4, title: 'Der Werbetrupp',
      onStart: [toMorning, merkRaid, { do: 'call', fn: () => { K.fordere({ art: 'aushebung', n: 3, frist: 400 }); } }],
      intro: [
        { who: 'hauptmann', text: 'Das Regiment hat Lücken. Ich brauche einen gesunden Menschen von diesem Hof. Er bekommt Rock, Sold und Brot – und wenn Gott will, sehen Sie ihn wieder.' },
        { who: 'sepp', text: 'An Lenz schaugt er o. Mein Bua. Vroni, i bin z\'alt, mi nimmt er ned – i hab\'n g\'fragt.' },
        { who: 'vroni', text: 'Wir können jemanden stellen. Wir können uns loskaufen, wenn der Hauptmann sich darauf einlässt. Wir können die Leute im Heu verstecken. Oder …' },
        { who: 'sepp', text: 'Sag\'s ned. I woaß, was „oder“ hoaßt. Was\'d aa machst, Madl: I trag\'s mit.' },
      ],
      goals: fordZiele(3, 'Gib dem Werbeoffizier eine Antwort: einen Knecht oder eine Magd stellen, loskaufen, verstecken – oder dich widersetzen'),
      outro: [{ who: 'sepp', get text() { const S = Sim.S, w = S.flags.k5ford, r = S.flags.k5rekrut; return r && Leute.ausName(r) === 'f' ? `D\'${r} is mit eahna owi. Umdraht hat sa si no, am Gatter. Da Lenz hat ihr sei Jopp\'n nachtrag\'n.` : r ? `Da ${r} is mit eahna owi. Umdraht hat er si no, am Gatter. ${r === 'Lenz' ? 'Mei Bua. I hab eahm mei Messer mitgeb\'n.' : 'Da Lenz hat eahm sei Jopp\'n nachtrag\'n.'}` : w === 'widerstand' ? 'Koana von uns tragt eahnan Rock. Aber frag mi ned, was des kost\' hat – und no kost\'n werd.' : 'Alle san no da. Alle. I zähl s\' heit auf d\'Nacht dreimoi durch, des sag i da.'; } }],
    },
    { id: 'versprengte', chapter: 5, title: 'Versprengte',
      onStart: [{ do: 'clock', to: 17.5, when: [5, 17.5], fade: true, text: 'Am Abend …' }, merkRaid],
      intro: [
        { who: 'sepp', text: 'Wo a Heer durchziagt, bleibt allweil was z\'ruck: Ausreißer, Troßknecht, G\'sindel mit am Prügel. Viere kemman an Saumpfad aufi, und de frag\'n ned nach am Zettl.' },
        { who: 'sepp', get text() { return K.schutz() > 0 ? 'Aber schau: Mir ham an Schutzbrief vom Hauptmann an da Tür. Wer den o\'rührt, den hängt er auf – des wiss\'n de. Vielleicht langt des.' : 'An Schutzbrief hamma koan. Also: Sturm läut\'n, Küah eini, und wer a Gabel halt\'n ko, stellt si vors Almhaus.'; } },
      ],
      timers: [{ id: 'zug', at: 3, do: [{ do: 'spawn', kind: 'marodeur', n: 4, opt: { warn: 35, from: 'pfad' } }, { do: 'flag', key: 'k5zug' }] }],
      goals: [
        { id: 'weg', type: 'fn', test: S => !!S.flags.k5zug && S.t - S.tut.t0 > 12 && feindfrei(S), text: 'Überstehe die Versprengten: Der Schutzbrief hält sie fern – sonst Sturm läuten und sie vertreiben', mark: 'foe', hl: '[data-act="kAlarm"]' },
        { id: 'heim', type: 'fn', test: S => !!S.flags.k5zug && feindfrei(S) && !Sim.kampf.wehr().some(a => !a.gast && !(a.duty && a.duty.pat)), text: 'Gib Entwarnung: Die Leute kehren an die Arbeit zurück', hl: '#kampf-all', after: 'weg' },
      ],
      outro: [{ who: 'vroni', get text() { return Sim.stat('kampf.ueberfaelle') > (Sim.S.flags.k5raid || 0) ? 'Sie sind fort. Das waren keine Soldaten mehr, Sepp, und noch keine Räuber. Das waren Leute, die übrig geblieben sind.' : 'Sie haben das Siegel gesehen und sind umgekehrt. Ein Stück Papier, Sepp – und heute Nacht ist es mehr wert gewesen als jedes Gewehr.'; } }],
    },
    { id: 'danach', chapter: 6, title: 'Was sie dagelassen haben',
      onStart: [{ do: 'trader' }],
      intro: [
        { who: 'xaver', text: 'I hab g\'wart\', bis d\'Trommeln furt war\'n. Im Tal schaugt\'s wüst aus: Wer geb\'n hat, hat nix mehr. Wer ned geb\'n hat, dem ham s\' as Dach o\'zund\'n. Sucht\'s eich aus, was besser is.' },
        { who: 'vroni', text: 'Wir zählen zusammen, was geblieben ist, flicken, was kaputt ist – und füllen die Kammer, bevor der Nächste kommt, der etwas will.' },
      ],
      goals: [
        { id: 'r', type: 'fn', test: flick(), text: 'Repariere, was beschädigt wurde (Gebäude anwählen → „Reparieren“)', mark: damaged, hl: '[data-act="repair"]' },
        { id: 'e', type: 'fn', test: S => { const v = naehr(S.res) + naehr(K.speicher().lager); return [v >= ESSEN3, `${Math.min(v, ESSEN3)} / ${ESSEN3}`]; }, text: `Fülle die Kammer wieder auf: Essen für ${ESSEN3} Nährwert (Händler, Sennerei, Speicher)`, mark: 'trader', hl: '#trade-btn' },
      ],
      onComplete: [{ do: 'traderGo' }, { do: 'abschluss' }],
      outro: [
        { who: 'sepp', get text() { const n = Sim.stat('krise.geliefert'), w = Sim.stat('krise.widersetzt'); return w ? 'Mir ham uns g\'wehrt. Jetzt brauch ma a Wand um an Hof, Vroni, und zwar bald. De kemman wieder – und ned zum Red\'n.' : n >= 2 ? 'Brav war\'n ma. An Schutzbrief hamma, und d\'halbe Kammer ham s\'. I woaß ned, ob des a guater Tausch war. Aber mir leb\'n.' : 'Durchg\'schlängelt hamma uns. Aber im Tal ziag\'n jetzt de umanand, de koa Hauptmann mehr im Zaum halt. Gegen de hilft koa Red\'n – da hilft bloß a Wand.'; } },
        { who: 'vroni', text: 'Eine Palisade, Sepp. Und ein Turm, von dem man sie kommen sieht. Dafür brauchen wir Holz – viel Holz.' },
      ],
    },
  ]);

  // ================================= 4 · Palisaden ================================
  const KAHL = [-66, -6];                                           // der kahl geschlagene Hang hinter der Holzfällerhütte
  const waende = S => S.buildings.filter(b => b.type === 'palisade' && b.prog >= 1).length;
  const ringZu = S => Sim.builtOf('tor').length >= 1 && K.alarmplan().ring && !S.buildings.some(b => (b.type === 'palisade' || b.type === 'tor') && b.prog < 1) && Sim.kampf.enclosed().n === 0;
  const turmOk = () => Sim.builtOf('wachturm').some(b => b.worker);
  const toEvening = to => ({ do: 'clock', to, when: [5, to], fade: true, text: 'Am Abend …' });
  MISSIONS.palisaden = {
    id: 'palisaden', campaign: 'krise', title: 'Palisaden', season: 'herbst', diff: 'normal', krise: { jahre: ['schlecht'], obrigkeit: true }, tradeGoals: {}, nacht: true,
    start: {
      clock: 7.5, weather: 'cloudy', ration: 1, camera: CAM,
      res: { taler: 70, bretter: 8, proviant: 160, bergkaese: 8, kaese: 5, heu: 40, mehl: 8, ei: 6, medizin: 1 },
      buildings: HOF, agents: PEOPLE, cows: 7, unlocked: UNLOCK_SP,
    },
    setup: S => {
      const v = vorgeschichte();
      prep(S, { knechte: Math.max(6, Math.min(8, v.neu ? 8 : v.leute)), gewehre: 3, rel: v.rel, lager: { proviant: 40, doerrobst: 10 } });
      S.flags.k5straf = v.rel <= -25;   // wer sich widersetzt hat, bekommt keine Forderung mehr, sondern eine Strafexpedition
      const h = S.buildings.find(b => b.type === 'holzfaeller');
      if (Sim.wald && h) { Sim.wald.clearing(KAHL[0], KAHL[1], 50); Sim.wald.setArea(h.id, KAHL[0], KAHL[1]); }
    },
    fail: [lostHerd, lostFolk(5)],
    steps: [],
    victory: { title: 'Die Wand steht', text: 'Zugespitzte Stämme rund ums Almhaus, ein Tor, das sich schließen lässt, und ein Turm, von dem man den Saumpfad bis ins Tal hinunter sieht. Die Alm ist kein offenes Haus mehr. Ob das ein Gewinn ist, darüber reden sie abends in der Stube nicht.',
      stats: S => [ic('bretter', waende(S), 'Wandstücke Palisade'), ic('pop', leute(S), 'Leute hinter der Wand'), ic('gewehr', Sim.stat('kampf.vertrieben') + Sim.stat('kampf.marodeur') + Sim.stat('kampf.soldat'), 'Angreifer vertrieben oder gefallen'), ic('proviant', Sim.stat('kampf.geraubt'), 'Stück geraubt')] },
  };
  MISSIONS.palisaden.steps = schritte(MISSIONS.palisaden, [
    { id: 'holz', chapter: 1, title: 'Holz für eine Wand',
      unlock: ['palisade', 'tor', 'wachturm'],
      onStart: [{ do: 'focus', x: -52, z: -4, dist: 66 }],
      intro: [
        { who: 'sepp', text: 'A Wand ums Almhaus, a Tor, a Turm: Des san guate achtzg Brettl. Und woaßt, was mir ham? An kahl\'n Hang. Den ham ma im letzt\'n Winter verhoazt.' },
        { who: 'sepp', text: 'Weis de Holzknecht a neu\'s G\'biet zua. Aber ned den Bannwald ob da Kapell\'n, Madl! Der halt uns seit hundert Jahr d\'Lahn vom Dach. Den hat mei Großvater scho ned o\'g\'rührt.' },
        { who: 'vroni', text: 'Und ein zweiter Mann an die Säge. Der fehlt dann in der Sennerei – aber Käse hält keine Plünderer auf.' },
      ],
      goals: [
        { id: 'a', type: 'fn', test: () => { const h = first('holzfaeller'); return !h || !Sim.wald || Sim.wald.info(h.id).trees >= 8; }, text: 'Weise der Holzfällerhütte ein neues Arbeitsgebiet zu (anwählen → „Arbeitsgebiet“)', mark: 'building:holzfaeller', hl: '[data-act="waldArea"],[data-act="waldReset"]' },
        { id: 's', type: 'fn', test: () => Sim.builtOf('holzfaeller').some(b => Sim.crewOf(b).length >= 2), text: 'Stelle einen zweiten Holzknecht ein (Holzfällerhütte anwählen → Personal „+“)', mark: 'building:holzfaeller', hl: '[data-act="staff+"]' },
      ],
      outro: [{ who: 'sepp', text: 'D\'Sag singt. Jetzt zeig i da, wo d\'Wand hi\'g\'hört: rund ums Almhaus, eng, dass ma s\' aa halt\'n ko. D\'Ställ und da Speicher bleib\'n draußd – ins Almhaus woll\'n s\', an d\'Kammer.' }],
    },
    { id: 'ring', chapter: 2, title: 'Der Ring',
      onStart: [{ do: 'trader' }, { do: 'focus', x: -7, z: 0, dist: 58 }],
      intro: [
        { who: 'xaver', text: 'Brettl hab i dabei, aber fragt\'s ned, was s\' kost\'n: Im Tal baut a jeder, der no zwoa Händ hat, an Zaun um sei Sach. Fünf Taler as Stück.' },
        { who: 'sepp', text: 'Ziag d\'Wand in oaner Lini\', Stück an Stück, und lass koa Loch – a Marodeur find\'t a jed\'s. Vorn, zum Saumpfad hi, kimmt as Tor eini: Da gengan mir durch und as Viech, aber koa Fremder.' },
      ],
      goals: [
        { id: 'p', type: 'fn', test: S => { const v = waende(S); return [v >= 36, `${Math.min(v, 36)} / 36`]; }, text: 'Baue die Palisade rund ums Almhaus (Bauleiste: Wehr – mit gedrückter Maustaste eine Linie ziehen)', hl: '[data-build="palisade"]', mark: () => { const q = ringRect(); return { x: q.x0, z: q.z1, h: 6 }; } },
        { id: 't', type: 'fn', test: S => ringZu(S), text: 'Schließe den Ring mit einem Tor (ein Wandstück abreißen, Tor hineinsetzen) – die Lage zeigt, ob er dicht ist', hl: '[data-build="tor"]', mark: () => { const q = ringRect(), d = Sim.doorOf(almhaus()); return { x: d[0], z: q.z1, h: 6 }; } },
      ],
      onComplete: [{ do: 'traderGo' }],
      outro: [{ who: 'vroni', text: 'Jetzt sieht die Alm aus wie eine Festung. Die Kinder vom Schwaighof haben früher bei uns im Hof gespielt, Sepp. Durch dieses Tor kommen sie nicht mehr einfach herein.' }],
    },
    { id: 'turm', chapter: 3, title: 'Der Wachturm',
      onStart: [{ do: 'focus', x: TURM.x, z: TURM.z, dist: 58 }],
      intro: [
        { who: 'sepp', text: 'A Wand halt auf, aber s\' sieht nix. Vors Tor g\'hört a Turm: Der Wächter sieht s\' kemma, lang bevor s\' da san, und schiaßt von ob\'n weiter ois a jeder herunt.' },
        { who: 'sepp', text: 'Und sag eahm, er soll Sturm läut\'n, wenn er was sieht. Dann rennt a jeder, der a Gabel halt\'n ko – und as Viech kimmt von selber in Stall. Des is da Alarmplan.' },
      ],
      goals: [
        { id: 'b', type: 'built', b: 'wachturm', n: 1, text: 'Baue einen Wachturm vor dem Tor (Bauleiste: Wehr)', hl: '[data-build="wachturm"]', mark: [TURM.x, TURM.z] },
        { id: 'w', type: 'fn', test: () => turmOk(), text: 'Warte, bis ein Turmwächter seinen Posten bezieht', mark: 'building:wachturm', after: 'b' },
        { id: 's', type: 'fn', test: () => Sim.builtOf('wachturm').some(b => b.sturm), text: 'Lass den Turm bei Gefahr selbst Sturm läuten (Wachturm anwählen)', mark: 'building:wachturm', hl: '[data-act="kSturmOn"]', after: 'b' },
        { id: 'u', type: 'lvl', b: 'wachturm', lvl: 1, text: 'Baue ihn zum Hohen Wachturm aus – er sieht weiter und warnt früher (anwählen → „Ausbauen“)', mark: 'building:wachturm', hl: '[data-act="upgrade"]', after: 'b' },
      ],
      outro: [{ who: 'sepp', text: 'Guat steht er. I waar gern selber aufi – aber mit meine Knia kimm i nimmer über d\'dritte Spross\'n. Soll da Lenz schau\'n. Der hat d\'Aug\'n vo seiner Großmuatta.' }],
    },
    { id: 'streife', chapter: 4, title: 'Streife',
      intro: [
        { who: 'sepp', text: 'Oans no: Zwoa Mo, de außen an da Wand entlang gengan, bei Tag und Nacht. A Streif\'n sieht, was da Turm ned sieht – a Loch im Zaun, a Feuerl im Wald, a G\'stalt hinterm Stadel.' },
        { who: 'vroni', text: 'Zwei Leute auf Streife, einer auf dem Turm, zwei an der Säge. Das sind fünf, die nicht melken und nicht mähen, Sepp.' },
        { who: 'sepp', text: 'So is\'s. Sicherheit frisst Händ. Des muaßt selber abwäg\'n – i sag da bloß, was\'s gibt.' },
      ],
      goals: [
        { id: 'p', type: 'fn', test: () => Sim.kampf.patrol.list().length >= 1, text: 'Richte eine Streife an der Palisade ein (Bewohner aufbieten → „Streife“ → „An der Palisade“)', mark: 'agent:sepp', hl: '[data-act="kMuster"],[data-act="kPatrol"]' },
      ],
      outro: [{ who: 'sepp', text: 'Jetzt soll\'n s\' kemma. – Na. Des nimm i z\'ruck. Kemma soll\'n s\' ned. Aber wenn s\' kemman, san ma g\'richt.' }],
    },
    { id: 'marodeure', chapter: 5, title: 'Die Hungrigen',
      onStart: [toEvening(18), merkRaid],
      intro: [
        { who: 'sepp', text: 'Da Turm läut\'! Fünfe, sechse am Saumpfad, mit Prügel und Sens\'n. Des san koane Soldat\'n, Vroni – des san Bauern, dene ma ois g\'nomma hat. Jetzt nehman s\' selber.' },
        { who: 'vroni', text: 'Tor zu, Vieh in den Stall. Was offen in der Kammer liegt, wollen sie – an den Speicher kommen sie nicht. Sepp, müssen wir auf die schießen?' },
        { who: 'sepp', text: 'Müass\'n ned. A g\'schlossene Wand halt s\' auf, und irgendwann geb\'n s\' auf. Oder du jagst as davo. Dei Entscheidung, Madl. I zähl derweil unsere Leut.' },
      ],
      timers: [{ id: 'zug', at: 3, do: [{ do: 'spawn', kind: 'marodeur', n: 5, opt: { warn: 40, from: 'pfad' } }] }],
      goals: [
        { id: 'weg', type: 'fn', test: S => Sim.stat('kampf.ueberfaelle') >= (S.flags.k5raid || 0) + 1 && feindfrei(S), text: 'Überstehe den Marodeurzug: hinter der geschlossenen Palisade aussitzen – oder aufbieten und vertreiben', mark: 'foe' },
        { id: 'heim', type: 'fn', test: S => Sim.stat('kampf.ueberfaelle') >= (S.flags.k5raid || 0) + 1 && feindfrei(S) && !Sim.kampf.wehr().some(a => !a.gast && !(a.duty && a.duty.pat)), text: 'Gib Entwarnung: Wer nicht auf Streife geht, kehrt an die Arbeit zurück', hl: '#kampf-all', after: 'weg' },
      ],
      outro: [{ who: 'sepp', get text() { return Sim.stat('kampf.geraubt') ? 'Furt san s\' – und a Trumm aus da Kammer mit eahna. Sei\'s drum. De ham Kinder dahoam, de seit Tag nix g\'ess\'n ham.' : 'Abzog\'n san s\', mit laare Händ. Oana hat zum Tor aufig\'schaut, bevor er ganga is. Den Blick vergiss i ned so g\'schwind.'; } }],
    },
    { id: 'soldaten', chapter: 6, title: 'Die Rechnung',
      onStart: [toMorning, merkRaid, { do: 'call', fn: S => { S.flags.k5fordN = 0; if (S.flags.k5straf) Sim.kampf.spawn('soldat', 4, { warn: 50, from: 'pfad' }); else K.fordere({ art: 'abgabe', frist: 420 }); } }],
      intro: [
        { who: 'sepp', get text() { return Sim.S.flags.k5straf ? 'Trommeln. Aber diesmoi ohne Offizier mit am Zettl. De kemman ned zum Zähl\'n, Vroni – de kemman weg\'n dem, was mir do ham. A Strafkommando.' : 'Trommeln, scho wieder. Da Hauptmann. Und er schaugt si unsere Wand o, als waar s\' a Beleidigung.'; } },
        { who: 'hauptmann', get text() { return Sim.S.flags.k5straf ? 'Wer auf Soldaten des Landesherrn schießt, hat sein Recht verwirkt. Öffnen Sie das Tor – oder wir öffnen es selbst.' : 'Eine Palisade. Gegen wen, Wirtin? Gegen Gesindel, hoffe ich. Die Truppe braucht Verpflegung, wie gehabt. Ich warte vor dem Tor.'; } },
        { who: 'sepp', get text() { return Sim.S.flags.k5straf ? 'Eahnane Karabiner trag\'n weiter ois unsere Büchs\'n. Bleibts hinter da Wand, lassts an Turm arbeit\'n – und wer koa G\'wehr hat, bleibt drin. Ewig bleib\'n de ned.' : 'Dei Wand hilft da geg\'n an Hauptmann nix, wennst as ned drauf o\'kemma lasst. Liefern, red\'n, versteck\'n – oder Tor zua. Du woaßt, was a jed\'s kost\'.'; } },
      ],
      goals: [
        { id: 'a', type: 'fn', test: S => S.flags.k5straf ? Sim.stat('kampf.ueberfaelle') >= (S.flags.k5raid || 0) + 1 : fordN(S) >= 1 || ['sucht', 'geht'].includes(fordStand(S)),
          get text() { return Sim.S.flags.k5straf ? 'Das Strafkommando rückt an: Tor zu, Leute aufbieten, in Deckung bleiben' : 'Gib dem Hauptmann eine Antwort: liefern, verhandeln, verstecken – oder das Tor verschlossen halten und dich widersetzen'; }, mark: S => (S.foes[0] ? { x: S.foes[0].x, z: S.foes[0].z, h: 4 } : zugMark('trupp')(S)), hl: '[data-kr="forderung"]' },
        { id: 'z', type: 'fn', test: S => (S.flags.k5straf ? Sim.stat('kampf.ueberfaelle') >= (S.flags.k5raid || 0) + 1 : fordN(S) >= 1) && !K.forderung() && feindfrei(S) && !Sim.kampf.wehr().some(a => !a.gast && !(a.duty && a.duty.pat)),
          text: 'Halte durch, bis die Soldaten abgezogen sind – dann Entwarnung geben', mark: 'foe', after: 'a' },
        { id: 'r', type: 'fn', test: flick(), text: 'Repariere, was beschädigt wurde (auch die Palisade)', mark: damaged, hl: '[data-act="repair"]', after: 'z' },
      ],
      onComplete: [{ do: 'give', res: { proviant: 30 } }, { do: 'toast', text: 'Vom Sonnberg kommt ein Korb herüber: Brot, Dörrobst, ein Zettel – „Mir ham eicha Glock\'n g\'hört.“ (+30 Proviant)', kind: 'good' }, { do: 'abschluss' }],
      outro: [
        { who: 'sepp', get text() { const S = Sim.S; return Sim.stat('krise.widersetzt') || S.flags.k5straf ? 'G\'halt\'n hat s\', d\'Wand. Aber alloa halt\'n mir des koan Winter durch, Vroni. Wer si mit\'m Landesherrn o\'legt, braucht Nachbarn, de zu eahm steh\'n.' : 'D\'Wand steht, und mir leb\'n. Aber hast as g\'hört? Vom Sonnberg ham s\' unser Sturmglock\'n g\'hört – und koana is kemma. Weil koana g\'wusst hat, ob er derf.'; } },
        { who: 'vroni', text: 'Dann wird es Zeit, dass wir hinübergehen. Zur Notburga, zu den Schwaigern – sogar zum Moarbauern, wenn es sein muss.' },
      ],
    },
  ]);

  // ================================ 5 · Der Nachbar ================================
  const NBD = BALANCE.krise.nachbarn;
  const nbStart = (v, extra) => { const o = {}; for (const id in NBD) { const n = v.nb[id] || {}; o[id] = Object.assign({ rel: Math.max(-30, Math.min(typeof n.rel === 'number' ? n.rel : NBD[id].rel0, NBD[id].bund - 8)), bund: false }, (extra || {})[id]); } return o; };
  const boteFort = S => S.agents.some(a => a.duty && a.duty.k === 'bote');
  const buende = () => K.buendnis().length;
  const gewehre = S => Math.floor(S.res.gewehr || 0) + S.agents.filter(a => a.duty && a.duty.arm === 'gewehr').length;
  const fallHof = S => S.flags.k5w_not === 'nichts' ? 'schwaig' : 'moar';
  FRAGEN.not = {
    titel: 'Die Not der Schwaiger', wer: 'Die Schwaigerin, das Jüngste auf dem Arm',
    text: '„Mir ham as Saatkorn g\'ess\'n. Neun Mäuler, und d\'Truch\'n is laar. I bitt ned gern, Vroni. Aber i bitt.“ – Jede Hilfe kostet jetzt: Was über den Berg geht, fehlt im eigenen Winter.',
    antworten: [
      { id: 'viel', label: 'Essen und Medizin schicken', hint: '10 Proviant und 2 Medizin – das vergisst der Schwaighof nicht.', gold: true, aus: S => S.res.medizin < 2 || S.res.proviant < 10, tun: () => bote('schwaig', 'hilfe', { gib: { medizin: 2, proviant: 10 } }) },
      { id: 'essen', label: 'Einen Sack Proviant schicken', hint: '14 Proviant. Es hilft über die nächsten Tage.', aus: S => S.res.proviant < 14, tun: () => bote('schwaig', 'hilfe', { gib: { proviant: 14 } }) },
      { id: 'nichts', label: '„Jeder schaut auf seins.“', hint: 'Die Kammer bleibt voll. Ob der Schwaighof den Herbst übersteht, weiß niemand.' },
    ],
  };
  FRAGEN.bund = {
    titel: 'Allein oder gemeinsam', wer: 'Sepp, auf der Hausbank',
    text: '„A Bündnis hoaßt: Geht drent d\'Sturmglock\'n, renna mir. Geht s\' bei uns, renna de. Des kost\' Leut, wenn\'s drauf o\'kimmt, und vorher G\'schenk, bis s\' uns trau\'n. Alloa samma niemand was schuldig – und koana uns.“',
    antworten: [
      { id: 'bund', label: 'Das Bündnis suchen', hint: 'Erst helfen, bis das Vertrauen reicht, dann einen Boten mit dem Angebot schicken (Lage → Nachbarn).', gold: true },
      { id: 'allein', label: 'Für sich bleiben', hint: 'Niemand kommt zu Hilfe, niemand ruft um Hilfe. Dann müssen Wand, Turm und Gewehre reichen.' },
    ],
  };
  FRAGEN.beistand = {
    titel: 'Die Glocke vom Sonnberg', wer: 'Sturmläuten, weit weg',
    text: 'Am Sonnberg sind Plünderer am Hof. Ein Knecht oder eine Magd könnte hinüberlaufen und beistehen – wer geht, ist eine gute Weile fort und kann verwundet werden. Geht niemand, bleibt die Notburga allein.',
    antworten: [
      { id: 'schicken', label: 'Jemanden hinüberschicken', hint: 'Das vergisst man am Sonnberg nicht. Aber dann fehlt hier jemand, wenn es ernst wird.', gold: true, tun: () => bote('sonnberg', 'beistand') },
      { id: 'bleiben', label: 'Die Glocke überhören', hint: 'Alle Hände bleiben auf der Alm. Am Sonnberg wird man wissen, wer nicht gekommen ist.',
        tun: () => { const n = K.nachbar('sonnberg'); if (!n || n.tot) return; const rel = n.rel - 15, ab = n.bund && rel < n.bundAb - 10; K.stelle('sonnberg', { rel, bund: ab ? false : n.bund }); if (ab) sag('Witwe Notburga kündigt das Bündnis auf – ihr seid nicht gekommen, als die Glocke ging.', 'warn'); } },
    ],
  };
  MISSIONS.nachbar = {
    id: 'nachbar', campaign: 'krise', title: 'Der Nachbar', season: 'sommer', diff: 'normal', krise: { nachbarn: true }, tradeGoals: {}, nacht: true,
    start: {
      clock: 7.5, weather: 'clear', ration: 1, camera: CAM,
      res: { taler: 110, bretter: 46, proviant: 180, bergkaese: 10, kaese: 8, heu: 44, mehl: 8, ei: 6, medizin: 3 },
      buildings: FEST, agents: PEOPLE, cows: 7, unlocked: UNLOCK_WEHR,
    },
    setup: S => { const v = vorgeschichte(); prep(S, { knechte: Math.max(6, Math.min(8, v.neu ? 8 : v.leute)), gewehre: 3, ring: true, rel: v.rel, lager: { proviant: 40, doerrobst: 10, gewehr: 2 }, nb: nbStart(v, { sonnberg: { not: 0.45 }, schwaig: { not: 0.45 }, moar: { not: 0.15 } }) }); },
    fail: [lostHerd, lostFolk(5)],
    steps: [],
    victory: { title: 'Über den Zaun hinweg', text: 'Ein Hof im Tal ist nur noch ein schwarzer Fleck am Hang. Die anderen stehen – und zwischen ihnen gehen wieder Boten hin und her, mit Bündeln oder mit leeren Händen. Was die Alm den Nachbarn ist, hat sie in diesem Sommer selbst entschieden.',
      stats: S => [ic('pop', buende(), buende() === 1 ? 'Bündnis geschlossen' : 'Bündnisse geschlossen'), ic('proviant', Sim.stat('krise.geholfen'), '-mal Nachbarn geholfen'), ic('milch', Sim.stat('krise.aufgenommen'), 'Flüchtlinge aufgenommen'), ic('taler', Sim.stat('krise.abgewiesen'), 'Bittende abgewiesen')] },
  };
  MISSIONS.nachbar.steps = schritte(MISSIONS.nachbar, [
    { id: 'bote', chapter: 1, title: 'Über den Berg',
      intro: [
        { who: 'vroni', text: 'Der Xaver kommt nicht mehr, Sepp. Sie sagen, er liegt krank in Brixlegg – oder der Hauptmann hat seine Mulis genommen. So oder so: Wir sind auf uns gestellt.' },
        { who: 'sepp', text: 'Auf uns und auf de drent. Am Sonnberg hockt d\'Notburga, a Witwe mit zwoa Dirndl – de hat Kräuter und Dörrobst, aber koa Holz für\'n Winter. Schick ihr an Bot\'n mit am Bündl Brettl.' },
        { who: 'sepp', text: 'Tausch\'n oder schenk\'n, des is dei Sach. G\'schenkt bringt koa War\', aber Vertrau\'n. A Bot braucht a paar Stund, und i geh nimmer – meine Haxn trag\'n mi grad no bis zur Kapell\'n.' },
      ],
      goals: [
        { id: 'b', type: 'stat', key: 'krise.boten', n: 1, text: 'Schicke einen Boten zum Sonnberg: tauschen oder helfen (Leiste „Lage“ → Nachbarn)', hl: '#krise-hud' },
        { id: 'z', type: 'fn', test: S => (S.flags.k5botez || 0) >= 1, text: 'Warte, bis der Bote mit der Antwort zurück ist – das dauert ein paar Stunden', mark: S => { const a = S.agents.find(q => q.duty && q.duty.k === 'bote' && !q.asleep); return a && { x: a.x, z: a.z, h: 4.5 }; }, after: 'b' },
      ],
      outro: [{ who: 'notburga', text: 'Vergelt\'s Gott, Vroni – des hat dei Bot ausricht\'n soll\'n, und i sag\'s da selber, wenn i wieder geh\'n ko. Aber schau zu de Schwaiger umi. Da is\'s ärger ois bei mir.' }],
    },
    { id: 'not', chapter: 2, title: 'Die Not der Schwaiger',
      onStart: [{ do: 'call', fn: () => { K.not('schwaig', 0.6); } }, { do: 'frage', id: 'not' }],
      intro: [
        { who: 'sepp', text: 'D\'Schwaigerin steht am Tor. Z\'Fuaß über\'n Berg, mit\'m Kloana am Arm. De bitt\' ned leicht, Vroni – de hat no nia um was bitt\'.' },
        { who: 'vroni', text: 'Wir haben die Kammer für unseren eigenen Winter gefüllt. Alles, was ich ihr gebe, nehme ich unseren Leuten weg. Und alles, was ich ihr nicht gebe …' },
      ],
      goals: [{ id: 'q', type: 'frage', q: 'not', text: 'Entscheide, was die Schwaigerin mit heimnimmt' }],
      outro: [{ who: 'sepp', get text() { const w = Sim.S.flags.k5w_not; return w === 'nichts' ? 'Sie hat „Vergelt\'s Gott“ g\'sagt. Für nix. Des is mir durch und durch ganga.' : 'Oans von unsere Leut tragt\'s ihr umi. Sie is hinterdrei ganga wia oane, de wieder Bod\'n unter de Fiaß hat.'; } }],
    },
    { id: 'streit', chapter: 3, title: 'Der Grenzstein',
      onStart: [{ do: 'call', fn: () => { K.streit('moar'); } }],
      intro: [
        { who: 'sepp', text: 'Und jetzt da Moarbauer. Da Kajetan hat an voll\'n Stadel, zwanzg Küah und a Herz wia a Geldkatz\'n: zuag\'schnürt. Er sagt, unsere Küah fress\'n auf seim Grund.' },
        { who: 'sepp', text: 'Recht hat er ned. Aber er hat siebn Leut und drei G\'wehr, und irgendwann brauch ma\'n vielleicht. Gibst nach, kost\'s Heu. Setzt an Grenzstoa, kost\'s Taler. Bleibst hart, kost\'s nix – heit.' },
      ],
      goals: [{ id: 's', type: 'fn', test: S => !S.krise.streit, text: 'Lege den Streit um die Weidegrenze bei: nachgeben, Grenzstein setzen – oder hart bleiben (Leiste „Lage“)', hl: '[data-kr="streit"]' }],
      outro: [{ who: 'vroni', text: 'Geizig ist er. Aber dumm ist er nicht, der Kajetan: Er weiß genau, dass in diesen Zeiten jeder jeden noch brauchen wird.' }],
    },
    { id: 'bund', chapter: 4, title: 'Handschlag',
      onStart: [{ do: 'frage', id: 'bund' }],
      intro: [
        { who: 'sepp', text: 'Im Tal hoaßt\'s, a ganze Rott\'n Landsknecht ziagt von Hof zu Hof. Zwanzg Mo, ohne Herrn. A Wand halt de ned ewig auf.' },
        { who: 'vroni', text: 'Dann stellt sich die Frage, die ich seit dem Frühjahr vor mir herschiebe: Stehen wir das allein durch – oder mit den anderen?' },
      ],
      goals: [
        { id: 'q', type: 'frage', q: 'bund', text: 'Entscheide: ein Bündnis suchen – oder bewusst allein bleiben' },
        { id: 'b', type: 'fn', test: S => S.flags.k5w_bund === 'allein' ? [gewehre(S) >= 4, `${Math.min(gewehre(S), 4)} / 4 Gewehre`] : [buende() >= 1, boteFort(S) ? 'ein Bote ist unterwegs' : ''],
          get text() { return Sim.S.flags.k5w_bund === 'allein' ? 'Allein heißt: selber rüsten. Bring vier Gewehre in die Waffenkammer (der Moarbauer tauscht nicht – aber im Speicher liegen noch zwei)' : 'Schließe ein Bündnis: erst helfen, bis das Vertrauen reicht (Sonnberg und Schwaighof ab 30), dann den Boten mit dem Angebot schicken'; }, hl: '#krise-hud', after: 'q' },
      ],
      outro: [{ who: 'sepp', get text() { return Sim.S.flags.k5w_bund === 'allein' ? 'Guat. Dann san ma alloa. I hab mei Lebtag alloa g\'arbeit\', i ko des. Bloß – wenn drent a Glock\'n geht, Vroni, dann stopf i ma d\'Ohr\'n zua. Anders halt i\'s ned aus.' : 'A Handschlag. Koa Papier, koa Siegel – bloß a Hand. Mei Vater hat g\'sagt: Des is as Oanzige, was in schlechte Zeit\'n no was gilt.'; } }],
    },
    { id: 'beistand', chapter: 5, title: 'Die Glocke vom Sonnberg',
      onStart: [{ do: 'frage', id: 'beistand' }],
      intro: [
        { who: 'sepp', text: 'Staad! Hörst as? Des is ned unser Glock\'n. Des is d\'Notburga drent am Sonnberg – de läut\' Sturm. A Witwe, zwoa Dirndl und a alter Knecht geg\'n a Handvoll Plünderer.' },
        { who: 'vroni', text: 'Wenn ich einen hinüberschicke, fehlt er hier – stundenlang, und vielleicht kommt er blutig zurück. Und die Rotte aus dem Tal kann jeden Tag vor unserem Tor stehen.' },
      ],
      goals: [{ id: 'q', type: 'frage', q: 'beistand', text: 'Entscheide: jemanden zum Sonnberg schicken – oder die Glocke überhören' }],
      outro: [{ who: 'sepp', get text() { return Sim.S.flags.k5w_beistand === 'schicken' ? 'Er rennt scho. Guat so. Wer woaß, wann mir selber läut\'n – und wer dann rennt.' : 'Jetzt hat s\' aufg\'hört z\'läut\'n. I woaß ned, ob des guat is oder schlecht. I woaß\'s wirklich ned.'; } }],
    },
    { id: 'untergang', chapter: 6, title: 'Rauch am Hang',
      onStart: [toMorning, { do: 'call', fn: S => { S.flags.k5flucht = null; K.not(fallHof(S), 1); } }],
      intro: [
        { who: 'sepp', get text() { return fallHof(Sim.S) === 'schwaig' ? 'Am Schwaighof raucht koa Kamin mehr. Sie ham\'s ned derpackt, Vroni. Sie kemman über\'n Berg – d\'Schwaigerin, d\'Kinder, da Alte am Stock.' : 'Rauch überm Moarhof, schwarz und dick! De Landsknecht ham an Kajetan überfall\'n. Sei voller Stadel brennt – und seine Leut renna um eahna Leb\'n. Zu uns.'; } },
        { who: 'vroni', get text() { return fallHof(Sim.S) === 'schwaig' ? 'Die, denen wir nichts gegeben haben. Jetzt stehen sie vor unserem Tor.' : 'Die Leute von dem Mann, der uns um jeden Grashalm verklagt hat. Jetzt stehen sie vor unserem Tor.'; } },
        { who: 'sepp', text: 'Bett\'n hamma wenig. Mäuler hamma gnua. Nimmst as auf, werd\'s eng und knapp. Schickst as weiter – dann woaßt, wohi s\' gengan. Nirgends hi.' },
      ],
      goals: [
        { id: 'f', type: 'fn', test: S => !!S.flags.k5flucht && S.flags.k5flucht !== 'kommt', text: 'Entscheide, was mit den Flüchtlingen geschieht: aufnehmen, zu einem Nachbarn weiterschicken – oder abweisen (Leiste „Lage“)', mark: zugMark('flucht'), hl: '[data-kr="fluechtlinge"]' },
      ],
      outro: [{ who: 'sepp', get text() { const w = Sim.S.flags.k5flucht; return w === 'aufgenommen' ? 'Jetzt hock\'n s\' in unserer Stub\'n und trau\'n si ned, was z\'sag\'n. Gib eahna a Arbeit, Vroni. A Mensch, der was z\'doa hat, fangt wieder o z\'leb\'n.' : w === 'weiter' ? 'Drent nehman s\' as auf. Guat. Ned bei uns – aber aa ned auf da Straß\'.' : 'Sie san ganga. Ohne a Wort. I hab eahna nachg\'schaut, bis da Wald s\' g\'schluckt hat.'; } }],
    },
    { id: 'ueberfall', chapter: 7, title: 'Die Sturmglocke',
      onStart: [toEvening(17.5), merkRaid],
      intro: [
        { who: 'sepp', text: 'Jetzt kemman s\' zu uns. De Rott\'n vom Tal, fünf Mo vorn dro. De ham scho an Hof o\'zund\'n – de bleib\'n ned vorm Tor steh\'n und rütteln.' },
        { who: 'sepp', get text() { return buende() ? 'Läut Sturm, Vroni! Wenn unser Glock\'n geht, renna de von drent los. Halt d\'Wand, bis s\' da san – dann san mir mehra ois de.' : 'Läut Sturm. Kemma werd koana – mir ham\'s so woll\'n. Wand, Turm, G\'wehr: Des muaß jetzt langa.'; } },
      ],
      timers: [{ id: 'rotte', at: 3, do: [{ do: 'spawn', kind: 'soeldner', n: 5, opt: { warn: 45, from: 'pfad' } }] }],
      goals: [
        { id: 'weg', type: 'fn', test: S => Sim.stat('kampf.ueberfaelle') >= (S.flags.k5raid || 0) + 1 && feindfrei(S), text: 'Bestehe den Überfall der Landsknechte (Sturm läuten – Verbündete kommen von selbst)', mark: 'foe', hl: '[data-act="kAlarm"]' },
        { id: 'heim', type: 'fn', test: S => Sim.stat('kampf.ueberfaelle') >= (S.flags.k5raid || 0) + 1 && feindfrei(S) && !Sim.kampf.wehr().some(a => !a.gast && !(a.duty && a.duty.pat)), text: 'Gib Entwarnung: Die Leute kehren an die Arbeit zurück, die Helfer gehen heim', hl: '#kampf-all', after: 'weg' },
        { id: 'r', type: 'fn', test: flick(), text: 'Repariere, was beschädigt wurde', mark: damaged, hl: '[data-act="repair"]', after: 'weg' },
      ],
      onComplete: [{ do: 'give', res: { proviant: 30, heu: 10 } }, { do: 'toast', text: 'Die Landsknechte haben auf der Flucht ihren Karren stehen lassen: Mehl, Speck, ein paar Bund Heu (+30 Proviant, +10 Heu).', kind: 'good' }, { do: 'abschluss' }],
      outro: [
        { who: 'sepp', get text() { return buende() ? 'Hast as g\'seh\'n? Wia de vom Sonnberg über d\'Wies\'n g\'rennt san, mit Sens\'n und Dreschflegl? Des vergiss i nimmer. Des nimm i mit ins Grab, und zwar gern.' : 'G\'halt\'n hamma. Alloa. I woaß ned, ob i stolz sei soll oder ob\'s mi friert.'; } },
        { who: 'vroni', text: 'Die Schwalben sind fort, Sepp. Mitten im August. Und die Zwiebeln, sagst du, haben heuer sieben Häute.' },
        { who: 'sepp', text: 'Siebn Häut\'. Des hoaßt: Da Winter, der jetzt kimmt, is oana, von dem ma no de Enkel verzählt. Wenn ma Enkel hat.' },
      ],
    },
  ]);

  // =============================== 6 · Der harte Winter ===============================
  // Die Startaufstellung folgt aus der Vorgeschichte: Leute (Verluste, Aufgenommene), Vorräte (was geliefert, verschenkt, gepfändet wurde),
  // Nachbarn (Beziehung, Bündnisse, untergegangene Höfe). Einzeln gestartet gilt VORGABE.
  const summe = key => { const o = K.fortschritt.lesen().missionen; let n = 0; for (const id in o) if (id !== 'harterwinter' && id !== 'wasbleibt') n += o[id][key] || 0; return n; };
  function winterStart() {
    const v = vorgeschichte(), geg = summe('geliefert') + summe('gepfaendet') + summe('entdeckt'), geh = summe('geholfen'), gab = Math.ceil(summe('gegeben') / 3);
    const knechte = Math.max(5, Math.min(10, v.neu ? 8 : v.leute));
    return { v, knechte, proviant: Math.max(120, 215 - 12 * geg - 8 * geh - 6 * gab + (v.allein ? 15 : 0)) + (knechte - 8) * 22, heu: Math.max(18, 34 - 3 * geg), bretter: 34, lagerHeu: 40 };
  }
  const startLeute = S => S.flags.k5leute0 || 0;
  const winterNb = S => K.nachbarn().filter(n => !n.tot).sort((a, b) => b.rel - a.rel)[0] || null;
  FRAGEN.winternot = {
    titel: 'Ein Bote im Schneesturm', wer: S => { const n = winterNb(S); return n ? `Ein Knecht vom ${n.name}, halb erfroren` : 'Ein Fremder'; },
    text: S => { const n = winterNb(S); return `„${n ? n.wer : 'Drent'} schickt mi. Uns is as Dach vom Stadel ei\'brocha, as Heu is nass, und z\'ess\'n hamma no für zwoa Tag. Wenn\'s ihr was entbehr\'n kennts …“ – Der Winter dauert auch hier noch an. Was jetzt hinausgeht, fehlt bis zum Frühjahr.`; },
    antworten: [
      { id: 'teilen', label: 'Essen mitgeben', hint: '12 Proviant aus der eigenen Kammer. Der Bote trägt es durch den Schnee.', gold: true, aus: S => S.res.proviant < 12 || !winterNb(S), tun: S => bote(winterNb(S).id, 'hilfe', { gib: { proviant: 12 } }) },
      { id: 'heu', label: 'Heu mitgeben', hint: '10 Bund Heu. Das eigene Vieh steht dafür einen halben Tag früher vor dem leeren Barren.', aus: S => S.res.heu < 10 || !winterNb(S), tun: S => bote(winterNb(S).id, 'hilfe', { gib: { heu: 10 } }) },
      { id: 'nichts', label: '„Mir ham selber nix.“', hint: 'Er trinkt eine Schale Milch und geht zurück in den Sturm.' },
    ],
  };
  MISSIONS.harterwinter = {
    id: 'harterwinter', campaign: 'krise', title: 'Der harte Winter', season: 'winter', seasons: true, diff: 'normal', krise: { jahre: ['hart', 'normal'], nachbarn: true }, tradeGoals: {}, nacht: true,
    start: {
      clock: 7.5, weather: 'cloudy', ration: 1, camera: CAM,
      res: { taler: 60, bergkaese: 9, kaese: 6, mehl: 8, ei: 4, medizin: 1 },
      buildings: FEST, agents: PEOPLE, cows: 7, unlocked: UNLOCK_WEHR,
    },
    setup: S => {
      const w = winterStart(), v = w.v, nb = {};
      for (const id in NBD) { const n = v.nb[id] || {}; nb[id] = { rel: typeof n.rel === 'number' ? n.rel : NBD[id].rel0, bund: !!n.bund, tot: !!n.tot, not: 0.4 }; }
      S.res.proviant = w.proviant; S.res.heu = w.heu; S.res.bretter = w.bretter;
      prep(S, { knechte: w.knechte, lenz: !v.graeber.concat(v.fort).some(g => g.name === 'Lenz') && v.rekrut !== 'Lenz', gewehre: 3, ring: true, spLvl: 1, rel: v.rel, hunger: true, lager: { proviant: 40, doerrobst: 12, heu: w.lagerHeu }, nb });
      Sim.jahr.setSeason('winter', 1);   // der Winter ist schon da: noch vier Tage (drei Wintertage, zwei davon gehen in die Verlängerung)
      S.flags.k5leute0 = leute(S);
    },
    fail: [{ test: S => S.t > 5 && herde(S) < 3, text: 'Der Stall ist still geworden. Ohne Heu hat das Vieh den Winter nicht überstanden – und ohne Vieh gibt es im Frühjahr keine Alm mehr, auf die man es treiben könnte.' },
      { test: S => S.t > 5 && leute(S) < Math.max(4, startLeute(S) - 3), text: 'Zu viele sind nicht mehr da: erfroren, verhungert, davongezogen durch den Schnee. Die Übrigen sitzen um einen kalten Ofen und reden vom Tal.' }, hungerFail],
    steps: [],
    victory: { title: 'Der Schnee geht', text: 'Vier Tage, die wie vierzig waren: Dächer, die ächzten, Wege, die es nicht mehr gab, Wölfe an der Stalltür und kein Händler weit und breit. Was die Alm in den Jahren davor aufgebaut oder versäumt hat – in diesem Winter hat alles gezählt.',
      stats: S => [ic('pop', leute(S), `von ${startLeute(S)} Leuten haben das Frühjahr erreicht`), ic('milch', herde(S), 'Kühe im Stall'), ic('bretter', Sim.stat('krise.daecher'), 'Dächer abgeschaufelt'), ic('proviant', Sim.stat('krise.reserve'), 'Portionen aus der Notreserve')] },
  };
  MISSIONS.harterwinter.steps = schritte(MISSIONS.harterwinter, [
    { id: 'schnee', chapter: 1, title: 'Sieben Häute',
      onStart: [{ do: 'call', fn: () => { K.schneien(0.72, 0.75); } }],
      intro: [
        { who: 'sepp', text: 'I hab\'s da g\'sagt: D\'Schwalb\'n san im August furt, d\'Zwiebel ham siebn Häut\'. Jetzt liegt da Schnee bis zur Dachrinn\', und es schneit weiter. Vier Tag no, wenn i mi ned verrechn\'.' },
        { who: 'vroni', text: 'Die Balken ächzen, Sepp. Und zum Stall braucht man eine Viertelstunde, wo sonst zwanzig Schritte reichen.' },
        { who: 'sepp', text: 'Dächer abschaufeln, bevor s\' brecha, und d\'Weg\' frei. Des is jetzt jed\'n Tag as Erste. Schau in d\'Lage – da ko ma\'s aa so ei\'stell\'n, dass d\'Leut von selber räuma. Bloß fehl\'n s\' dann woanders.' },
      ],
      goals: [
        { id: 'd', type: 'stat', key: 'krise.daecher', n: 5, text: 'Lass 5 Dächer abschaufeln (Leiste „Lage“ → Schnee → „Alle abschaufeln“, oder ein Gebäude anwählen)', hl: '#krise-hud,[data-act="krDach"]' },
        { id: 'w', type: 'fn', test: () => K.schnee().wege <= 0.3, text: 'Lass die Wege freischaufeln (Leiste „Lage“ → Schnee)', hl: '#krise-hud' },
      ],
      outro: [{ who: 'sepp', text: 'So. Und morg\'n wieder. Des is da Winter, Madl: Koa oanzige Arbeit bleibt do.' }],
    },
    { id: 'vorrat', chapter: 2, title: 'Holz und Heu',
      intro: [
        { who: 'vroni', text: 'In so einer Kälte verheizen wir ein Drittel mehr als sonst. Und der Stadel war im Herbst nicht voll – die Kühe stehen vier Tage im Stall und fressen jeden Tag ihre Bündel.' },
        { who: 'sepp', get text() { const n = K.nachbarn().filter(q => !q.tot && (q.bund || q.rel >= 30)).length; return n ? 'Schau auf\'n Winterbericht. Und wenn\'s ned langt: Jetzt zoagt si, was a Nachbar wert is. Wem mir g\'holfa ham, der schlagt uns a Bitt\' ned ab – schick an Bot\'n.' : 'Schau auf\'n Winterbericht. Bitt\'n kenna ma koan – mir ham uns koane Freind g\'macht. Also: Holz macha, Riem enger, und wenn\'s gar ned geht, a Kuah weniger.'; } },
      ],
      goals: [
        { id: 'h', type: 'fn', test: () => { const w = K.winterbericht(); return [w.holz.reicht, `reicht ${Math.floor(w.holz.tage * 10) / 10} von ${Math.ceil(w.winter * 11) / 10} Tagen`]; }, text: 'Bring das Brennholz im Winterbericht auf Grün (Holzknechte arbeiten auch im Schnee – ein zweiter hilft)', mark: 'building:holzfaeller', hl: '[data-act="staff+"]' },
        { id: 'e', type: 'fn', test: S => { const w = K.winterbericht(); return [w.essen.stufe >= 1 && w.heu.stufe >= 1 || S.season !== 'winter', (w.essen.stufe < 1 ? 'Essen zu knapp ' : '') + (w.heu.stufe < 1 ? 'Heu zu knapp' : '')]; }, text: 'Essen und Heu dürfen nicht auf Rot stehen: Nachbarn bitten (Lage → Nachbarn → „Bitten“), Rationen kürzen, Heu aus dem Speicher' },
      ],
      outro: [{ who: 'sepp', text: 'Des langt – wenn nix dazwischenkimmt. Aber im Winter kimmt allweil was dazwisch\'n.' }],
    },
    { id: 'woelfe', chapter: 3, title: 'Hungrige Wölfe',
      onStart: [{ do: 'clock', to: 16.2, when: [7, 16.2], fade: true, text: 'Gegen Abend …' }, merkRaid],
      intro: [
        { who: 'sepp', text: 'Spuren ums Haus, so groß wia mei Hand. Im Wald find\'n s\' nix mehr, jetzt kemman s\' zu uns. A ganz\'s Rudel, und de fürcht\'n si vor nix mehr.' },
        { who: 'vroni', text: 'Das Vieh steht im Stall, das ist sicher. Aber wer abends noch zum Holzholen geht …' },
      ],
      timers: [{ id: 'rudel', at: 3, do: [{ do: 'spawn', kind: 'wolf', n: 4, opt: { warn: 30 } }] }],
      goals: wehrZiele('Vertreibe das Wolfsrudel'),
      outro: [{ who: 'sepp', text: 'Furt san s\'. Da Lenz hätt oan fast mit da Gabel derwischt – „fast“, hab i g\'sagt, Bua, lass des an Jung\'n. I bin z\'alt für des. I bin für vui z\'alt wor\'n, heuer.' }],
    },
    { id: 'sturm', chapter: 4, title: 'Der Schneesturm',
      onStart: [toMorning, { do: 'call', fn: S => { K.schneien(0.6, 0.6); Sim.setWeather('storm', 120, 'cloudy', 4000); const n = winterNb(S); if (n) K.not(n.id, 0.7); } }, { do: 'frage', id: 'winternot' }],
      intro: [
        { who: 'vroni', text: 'Über Nacht noch einmal ein halber Meter. Und draußen steht jemand im Sturm – Sepp, da klopft einer!' },
        { who: 'sepp', text: 'Lass\'n eina, um Gott\'s wuin. Bei dem Wetter jagt ma koan Hund vor d\'Tür. Was er wui, des kenna ma uns dann no überleg\'n.' },
      ],
      goals: [
        { id: 'q', type: 'frage', q: 'winternot', text: 'Entscheide, ob der Bote etwas mitbekommt' },
        { id: 'd', type: 'fn', test: () => !K.schnee().daecher.some(d => d.last >= 0.6), text: 'Schaufle die Dächer frei, bevor die Balken brechen', hl: '#krise-hud,[data-act="krDach"]' },
        { id: 'r', type: 'fn', test: flick(0.5), text: 'Flicke eingebrochene Dächer (Gebäude anwählen → „Reparieren“)', mark: damaged, hl: '[data-act="repair"]' },
      ],
      outro: [{ who: 'sepp', get text() { const w = Sim.S.flags.k5w_winternot; return w === 'nichts' ? 'Er hat ned g\'schimpft. Er hat si bedankt für d\'Milli und is ganga. I wünsch eahm, dass er hoamfind\'t.' : 'Er hat\'s auf\'n Buckl g\'nomma und is in Sturm aussi. Wenn der o\'kimmt, ham mir drent fürs Leb\'n was guat.'; } }],
    },
    { id: 'fruehjahr', chapter: 5, title: 'Bis der Bach wieder rinnt',
      onStart: [{ do: 'call', fn: S => { S.flags.k5tag0 = S.day; } }, merkRaid],
      timers: [
        { id: 'sepp', when: S => S.season === 'winter' && S.day >= S.flags.k5tag0 + 1 && S.clock >= 9 && S.clock < 15, do: [{ do: 'dialog', lines: [{ who: 'vroni', text: 'Der Sepp hustet seit gestern, und heute bleibt er auf der Ofenbank sitzen. „Geht scho“, sagt er. Er hat mir zum ersten Mal nicht gesagt, was ich tun soll.' }] }] },
        { id: 'rudel', when: S => S.season === 'winter' && S.day >= S.flags.k5tag0 + 1 && S.clock >= 16.3 && S.clock < 17.5, do: [{ do: 'spawn', kind: 'wolf', n: 3, opt: { warn: 30 } }] },
        { id: 'neuschnee', when: S => S.season === 'winter' && S.day >= S.flags.k5tag0 + 2 && S.clock >= 8 && S.clock < 14, do: [{ do: 'call', fn: () => { K.schneien(0.55, 0.5); } }, { do: 'toast', text: 'Noch einmal Neuschnee, schwer und nass: Die Dächer biegen sich. Abschaufeln!', kind: 'warn' }] },
      ],
      intro: [
        { who: 'vroni', text: 'Die Tage werden länger. Ich zähle jeden Morgen die Leute und jeden Abend die Bündel im Stadel. Wir sind fast durch, Sepp.' },
        { who: 'sepp', text: '„Fast“ is as g\'fährlichste Wort, des i kenn. Schau auf d\'Dächer, schau auf\'n Bericht – und heiz ei. A Stub\'n, in der\'s warm is, halt d\'Leut beinand.' },
      ],
      goals: [
        { id: 'f', type: 'fn', test: S => [S.season === 'fruehling', S.season === 'winter' ? `noch ${winterRest(S)} ${winterRest(S) === 1 ? 'Tag' : 'Tage'}` : ''], text: 'Erreiche das Frühjahr' },
        { id: 'l', type: 'fn', test: S => [S.season === 'fruehling' && feindfrei(S), `${leute(S)} von ${startLeute(S)} Leuten, ${herde(S)} Kühe`], text: 'Bring die Leute und den Kern der Herde durch (Dächer, Brennholz, Essen, Heu im Blick behalten)' },
      ],
      onComplete: [{ do: 'call', fn: () => { if (Sim.kampf.wehr().length) Sim.kampf.dismiss('all'); } }, { do: 'give', res: { proviant: 50, heu: 20 } }, { do: 'toast', text: 'Der Saumpfad taut auf. Aus dem Tal kommt der erste Karren seit dem Herbst herauf – Mehl, Saatgut, Heu (+50 Proviant, +20 Heu).', kind: 'good' }, { do: 'abschluss' }],
      outro: [
        { who: 'vroni', text: 'Hörst du das, Sepp? Der Bach. Er rinnt wieder.' },
        { who: 'sepp', get text() { const S = Sim.S, n = startLeute(S) - leute(S); return n <= 0 ? 'Alle san no da. Alle, Madl. I hab ned glaubt, dass i des no amoi sag\'n derf.' : `${n === 1 ? 'Oana fehlt' : n + ' fehl\'n'}. I woaß, wo a jeder g\'sess\'n is am Tisch. Aber de andern leb\'n – und des is ned nix. Des is fast ois.`; } },
        { who: 'sepp', text: 'Und jetzt, Vroni … jetzt muaßt da überleg\'n, was aus dem ois werd\'n soll. I ko da dabei nimmer lang helfa.' },
      ],
    },
  ]);

  // ================================= 7 · Was bleibt =================================
  const ENDEN = BALANCE.krise.enden;
  const lebende = () => K.nachbarn().filter(n => !n.tot);
  FRAGEN.talschaft = {
    titel: 'Der Talschaftsbrief', wer: 'Witwe Notburga, für die Höfe',
    text: S => { const l = lebende(); return l.length ? `„Mir Höf, de no steh\'n, woll\'n z\'sammhalt\'n: oa Glock\'n, oa Kass\' für d\'Not, oa Wort geg\'n außen. ${l.map(n => n.name).join(', ')} – und ihr, wenn\'s woits. Wer unterschreibt, teilt Saatgut und steht ei für de andern.“` : '„Es is koana mehr da, mit dem ma was ausmacha kannt.“ Die Höfe ringsum sind verlassen.'; },
    antworten: [
      { id: 'ja', label: 'Unterschreiben und Saatgut teilen', hint: 'Boten gehen zu allen Höfen, die noch stehen (je 10 Proviant). Wo das Vertrauen reicht, gilt von nun an der Handschlag.', gold: true, aus: S => !lebende().length || S.res.proviant < 10 * lebende().length,
        tun: S => { let n = 0; for (const q of lebende()) if (K.bote(q.id, 'hilfe', { gib: { proviant: 10 } })) n++; return n ? undefined : false; } },
      { id: 'nein', label: 'Für sich bleiben', hint: 'Die Alm ist niemandem verpflichtet. Die anderen werden es ohne sie versuchen.' },
    ],
  };
  FRAGEN.bleiben = {
    titel: 'Bleiben oder gehen', wer: 'Vroni, am Gatter',
    text: 'Der Saumpfad ist frei, zum ersten Mal seit Monaten. Jenseits des Passes, sagen sie, gibt es Täler, in denen kein Hauptmann trommelt und kein Hof gebrannt hat. Die Alm steht noch. Aber sie ist nicht mehr die Alm, auf die Vroni einst gekommen ist.',
    antworten: [
      { id: 'bleiben', label: 'Bleiben', hint: 'Die Kühe auftreiben, die Dächer flicken, weitermachen – mit allem, was war.', gold: true },
      { id: 'gehen', label: 'Über die Berge gehen', hint: 'Mitnehmen, was auf einen Rücken passt. Die Alm bleibt zurück.', tun: () => { K.merke('aufgegeben', 1); } },
    ],
  };
  // das beim letzten Schritt festgehaltene Ende (S.flags.k5ende) – sonst das, was der Verlauf gerade ergibt
  const endeJetzt = () => { const S = Sim.S, E = ENDEN.find(e => e.id === (S && S.flags.k5ende)); if (!E) return K.ende(); const k = K.kennzahlen(); return { id: E.id, titel: E.titel, text: E.text, grund: E.grund ? E.grund(k).filter(Boolean) : [], kennzahlen: k }; };
  // Rückblick: Namen der Gräber, Zahl der Geretteten, was man gab und was man nahm
  function rueckblick() {
    const v = vorgeschichte(), S = Sim.S, k = K.kennzahlen(), tot = v.graeber.map(g => g.name).concat(S.flags.k5tote || []), out = [];
    out.push(tot.length ? `Hinter der Kapelle liegen ${tot.join(', ')}.` : 'Hinter der Kapelle ist in all der Zeit kein neues Kreuz dazugekommen.');
    if (v.fort.length) out.push(`Fortgezogen ${v.fort.length === 1 ? 'ist' : 'sind'} ${v.fort.map(g => g.name).join(', ')}.`);
    out.push(`Gerettet: ${k.aufgenommen} ${k.aufgenommen === 1 ? 'Flüchtling' : 'Flüchtlinge'} aufgenommen, ${k.gegeben} ${k.gegeben === 1 ? 'Bettler' : 'Bettlern'} gegeben, ${k.geholfen}-mal Nachbarn geholfen.`);
    out.push(`Genommen: ${k.abgewiesen} Bittende abgewiesen. Der Obrigkeit ${k.geliefert}-mal geliefert, ${k.widersetzt}-mal widersetzt.`);
    return out;
  }
  function abspann() {
    const e = endeJetzt(), r = rueckblick(), k = e.kennzahlen;
    return { id: e.id, title: e.titel, text: `${e.text}</p><p class="v-next" style="margin:6px 0">${e.grund.join(' ')}</p><p style="font-size:14px;opacity:.9">${r.map(esc).join('<br>')}`,
      outlook: 'Du hast den <b>ALMSIMULATOR</b> durchgespielt – von der verlassenen Alm bis durch die unsicheren Zeiten. Sieben Enden hat diese Geschichte; dieses ist deines. Die Alm gehört dir.',
      stats: () => [ic('pop', k.leute, 'Leute auf der Alm'), ic('milch', k.vieh, 'Kühe'), ic('proviant', k.geholfen + k.gegeben + k.aufgenommen, '-mal gegeben, geholfen, aufgenommen'), ic('medizin', k.verloren, k.verloren === 1 ? 'Verlorener' : 'Verlorene')] };
  }
  MISSIONS.wasbleibt = {
    id: 'wasbleibt', campaign: 'krise', title: 'Was bleibt', season: 'fruehling', diff: 'normal', krise: { jahre: ['normal'], obrigkeit: true, nachbarn: true }, tradeGoals: {}, nacht: true,
    start: {
      clock: 8, weather: 'clear', ration: 1, camera: CAM,
      res: { taler: 80, bretter: 40, proviant: 150, bergkaese: 8, kaese: 5, heu: 20, mehl: 8, ei: 4, medizin: 1 },
      buildings: FEST, agents: PEOPLE, cows: 6, unlocked: UNLOCK_WEHR,
    },
    setup: S => {
      const v = vorgeschichte(), nb = {};
      for (const id in NBD) { const n = v.nb[id] || {}; nb[id] = { rel: typeof n.rel === 'number' ? n.rel : NBD[id].rel0, bund: !!n.bund, tot: !!n.tot, not: 0.3 }; }
      prep(S, { knechte: Math.max(2, Math.min(10, v.neu ? 8 : v.leute)), lenz: !v.graeber.concat(v.fort).some(g => g.name === 'Lenz') && v.rekrut !== 'Lenz', gewehre: 3, ring: true, rel: v.rel, lager: { proviant: 30, doerrobst: 6 }, nb });
      // die Gräber der Kampagne stehen hinter der Kapelle; der Winter hat Spuren an den Dächern gelassen
      const kap = S.buildings.find(b => b.type === 'kapelle');
      for (const g of v.graeber) { const c = Sim.kadaver.add('mensch', kap.x + 4, kap.z + 6, { name: g.name, g: Leute.ausName(g.name), cause: 'krise' }); if (c) Sim.kadaver.bury(c.id); }
      if (S.kadaver) S.kadaver.trauer = 0;
      for (const t of ['stall', 'heustadel']) { const b = S.buildings.find(q => q.type === t); if (b) Sim.damage(b.id, 0.3, 'schnee'); }
      S.flags.k5heim = v.rekrut && v.rel > -25 ? v.rekrut : ''; S.flags.k5heimW = v.rekrutW || null;
    },
    fail: [lostFolk(2)],
    steps: [],
    get victory() { return abspann(); },
  };
  MISSIONS.wasbleibt.steps = schritte(MISSIONS.wasbleibt, [
    { id: 'tauwetter', chapter: 1, title: 'Tauwetter',
      intro: [
        { who: 'vroni', text: 'Der Schnee geht, und darunter kommt alles wieder heraus: der Zaun, der Brunnen, die Kreuze hinter der Kapelle. Ich bin heute früh hinübergegangen, Sepp.' },
        { who: 'sepp', get text() { const v = vorgeschichte(), n = v.graeber.length; return n ? `I aa. ${v.graeber.map(g => g.name).slice(0, 4).join(', ')}${n > 4 ? ' und de andern' : ''} – i hab a jed\'n g\'kennt, seit er as erste Moi a Sens\'n g\'halt\'n hat. I hätt vor eahna geh\'n soll\'n. So g\'hört si des.` : 'I aa. Koa neu\'s Kreuz in dene Jahr\'. Woaßt, wia selten des is, Madl? I hab drei so Zeit\'n derlebt, und des is as erste Moi.'; } },
        { who: 'vroni', get text() { const k = K.kennzahlen(); return `Ich habe mitgezählt, all die Zeit. ${k.aufgenommen + k.gegeben + k.geholfen}-mal haben wir gegeben, geholfen oder jemanden hereingelassen. ${k.abgewiesen}-mal haben wir die Tür zugemacht. Ich weiß bei keinem Mal sicher, ob es richtig war.`; } },
        { who: 'sepp', text: 'Des woaß ma nia. Ma woaß bloß, was dabei rauskemma is. Flick as Dach, Vroni – da Winter hat\'s ei\'druckt. Und dann schau ma, wer heuer no an Saumpfad aufikimmt.' },
      ],
      timers: [{ id: 'heim', at: 20, when: S => !!S.flags.k5heim, do: [{ do: 'call', fn: S => {
        const h = Sim.housing().free[0] || almhaus(), d = Sim.doorOf(h), X = Sim.X;
        const w = S.flags.k5heimW || {}, doppelt = S.agents.some(q => q.name === S.flags.k5heim);
        const a = X.addAgent({ ...w, name: !doppelt ? S.flags.k5heim : S.flags.k5heim + (Leute.frau(w) ? ' die Jüngere' : ' der Jüngere'), look: 'knecht', x: Terrain.pathX(X.VALLEY.z), z: X.VALLEY.z, home: h.id });
        a.arriving = true; a.plan = [Object.assign(X.go(d[0], d[1], 'Kehrt vom Regiment heim'), { trail: true }), X.act('arrive')];
        sag(`${a.name} ist vom Regiment entlassen und steigt den Saumpfad herauf – im zerschlissenen Rock, aber auf eigenen Beinen!`, 'good');
      } }] }],
      goals: [
        { id: 'r', type: 'fn', test: flick(), text: 'Repariere die Winterschäden (Gebäude anwählen → „Reparieren“)', mark: damaged, hl: '[data-act="repair"]' },
      ],
      outro: [{ who: 'sepp', text: 'Trommeln, Vroni. No oamoi. I glaub, des is as letzte Moi, dass i de hör – so oder so.' }],
    },
    { id: 'hauptmann', chapter: 2, title: 'Die Huldigung',
      onStart: [merkRaid, { do: 'call', fn: S => { S.flags.k5fordN = 0; K.fordere({ art: 'abgabe', liste: { taler: 25, bergkaese: 4 }, frist: 420 }); } }],
      intro: [
        { who: 'hauptmann', text: 'Der Krieg ist aus, Wirtin. Das Land hat einen neuen Herrn, und der will wissen, auf wen er zählen kann. Eine Huldigungssteuer – fünfundzwanzig Taler, vier Laib Käse – und Ihr Name steht auf der richtigen Liste.' },
        { who: 'vroni', text: 'Und wenn mein Name auf keiner Liste stehen will?' },
        { who: 'hauptmann', text: 'Dann steht er auf der anderen. Ich habe es mir nicht ausgesucht, Wirtin. Ich überbringe nur.' },
        { who: 'sepp', text: 'Des is jetzt ned bloß Kaas und Taler, Madl. Des is de Frag, wem d\'Alm g\'hört, wenn i nimmer bin. Zahl, red, versteck – oder sag eahm, er soll geh\'n. Du woaßt, was dann kimmt.' },
      ],
      goals: fordZiele(1, 'Gib dem Hauptmann die letzte Antwort: liefern, verhandeln, verstecken – oder dich widersetzen (Leiste „Lage“)'),
      outro: [{ who: 'sepp', get text() { const w = Sim.S.flags.k5ford; return w === 'geliefert' ? 'Jetzt steh\'n ma auf seiner List\'n. Ruah hamma – und an Herrn. Des oane kriagt ma ned ohne as andere.' : w === 'widerstand' ? 'Jetzt woaß er\'s, und da neue Herr woaß\'s aa: Da herob\'n is no wer, der „na“ sagt. Hoff ma, dass eahm da Weg z\'weit is.' : 'Abzog\'n is er, und koana woaß, auf welcher List\'n mir jetzt steh\'n. Vielleicht is des as Beste, was ma kriag\'n kenna.'; } }],
    },
    { id: 'talschaft', chapter: 3, title: 'Der Talschaftsbrief',
      onStart: [{ do: 'frage', id: 'talschaft' }],
      intro: [
        { who: 'notburga', get text() { return lebende().length ? 'Griaß di, Vroni. I bin selber kemma, des letzte Stückl ham mi deine Leut trag\'n. Mir Höf, de no steh\'n, ham was ausg\'macht – und i wui wiss\'n, ob d\'Alm dabei is.' : 'Griaß di, Vroni. I bin de Letzte von drent. Moarhof, Schwaighof – ois laar. I woit bloß, dass\'d as von mir hörst und ned vom Wind.'; } },
        { who: 'sepp', text: 'A Brief mit siebn Kreuzl drunter, weil koana schreib\'n ko. Aber a jed\'s Kreuzl is a Hof, der no steht. Überleg da guat, ob unsers dabei sei soll.' },
      ],
      goals: [
        { id: 'q', type: 'frage', q: 'talschaft', text: 'Entscheide, ob die Alm den Talschaftsbrief unterschreibt' },
        { id: 'b', type: 'fn', test: S => !boteFort(S), text: 'Warte, bis die Boten von den Höfen zurück sind', after: 'q' },
      ],
      onComplete: [{ do: 'call', fn: S => { if (S.flags.k5w_talschaft !== 'ja') return; for (const n of lebende()) if (!n.bund && n.rel >= n.bundAb - 12) { K.stelle(n.id, { rel: Math.max(n.rel, n.bundAb), bund: true }); sag(`Handschlag mit dem ${n.name}: Der Talschaftsbrief gilt.`, 'good'); } } }],
      outro: [{ who: 'notburga', get text() { return Sim.S.flags.k5w_talschaft === 'ja' ? 'Vergelt\'s Gott, Vroni. Jetzt san ma wieder a Tal und ned bloß a paar Dächer am Hang.' : 'I versteh\'s. Ned gern, aber i versteh\'s. Pfiat di, Vroni – d\'Tür am Sonnberg bleibt für di offen, des woaßt.'; } }],
    },
    { id: 'bleiben', chapter: 4, title: 'Was bleibt',
      onStart: [{ do: 'clock', to: 18.5, when: [5, 18.5], fade: true, text: 'Am Abend, auf der Hausbank …' }, { do: 'frage', id: 'bleiben' }],
      intro: [
        { who: 'sepp', text: 'Hock di her, Madl. I hab mei Lebtag auf dera Bank g\'sess\'n, und heit sag i da was, was i no koam g\'sagt hab: I geh nimmer owi. Ned im Herbst und ned im Frühjahr. I bleib da herob\'n, bis ma mi tragt.' },
        { who: 'vroni', text: 'Sepp …' },
        { who: 'sepp', text: 'Staad. Du bist jung. Du muaßt ned bleib\'n, bloß weil a alter Knecht ned geh\'n ko. Über\'m Pass gibt\'s Wies\'n, de koan Hauptmann kenna. Bleib oder geh – aber entscheid\'s für di, ned für mi.' },
      ],
      goals: [{ id: 'q', type: 'frage', q: 'bleiben', text: 'Entscheide: bleiben – oder über die Berge gehen' }],
      onComplete: [{ do: 'call', fn: S => { const e = K.ende(); S.flags.k5ende = e ? e.id : 'allein'; } }, { do: 'abschluss' }],
      outro: [
        { who: 'vroni', get text() { return Sim.S.flags.k5w_bleiben === 'gehen' ? 'Ich gehe, Sepp. Nicht weil ich die Alm nicht mehr mag. Sondern weil ich sie so in Erinnerung behalten will, wie sie war, bevor das alles kam.' : 'Ich bleibe, Sepp. Wo soll ich denn hin? Hier weiß ich bei jedem Brett, wer es gesägt hat – und bei jedem Kreuz, wer darunter liegt.'; } },
        { who: 'sepp', get text() { return Sim.S.flags.k5w_bleiben === 'gehen' ? 'Dann geh mit Gott, Madl. Und schau di ned um – i schau da nach, des langt für uns zwoa.' : 'Dann werd\'s wieder a Summa, Madl. Ned wia früher. Aber a Summa.'; } },
      ],
    },
  ]);

  Sim.k5 = { IDS, FRAGEN, frage: () => (Sim.S && Sim.S.flags.k5frage) || null, antworten: id => (FRAGEN[id] ? FRAGEN[id].antworten.filter(a => !(a.aus && a.aus(Sim.S))).map(a => a.id) : []), antwort, vorgeschichte, merken, VORGABE, abspann, rueckblick, winterStart,
    ring: () => Object.assign(ringRect(), { door: Sim.doorOf(almhaus())[0] }) };
})();
