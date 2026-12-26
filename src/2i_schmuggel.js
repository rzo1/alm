// ---------------------------------------------------------------------------
// SCHMUGGEL (Logik) – Kampagne IV „Schmugglerwaren“: Grenze, Schwärzerpfade, Träger mit Kraxe, Zöllner („Finanzer“),
// Verdacht, Razzien, Verstecke, Hehler, die Bande – und der bewaffnete Weg: Gefechte mit der Zollwache rufen Soldaten.
// Kein DOM, kein three.js – Darstellung und Bedienung stehen in 6k_schmuggel_view.js.
//
// DAS MODUL IST NUR AKTIV, WENN ES EINGESCHALTET IST: Sim.schmuggel.enable(true) – in Missionen über mission.schmuggel = true
// (Zusätze: mission.schmuggelOpt = { verdacht, bekannt: [pfadId …] | 'alle', helfer, ruf }), im Endlosspiel über den Startdialog
// (startMission('endlos', { schmuggel: true })) oder Xavers Vorschlag. Ohne Einschalten gibt es keine Grenze, keine Zöllner, und
// die Waren/Gebäude dieses Moduls stehen weder in RES_ORDER noch in BUILD_ORDER (BUILDINGS.x.future = true): Vorratsfenster,
// Bauleiste, Almanach, Tutorial und die Kampagnen I/II bleiben unberührt.
// Immer vorhanden (auch für andere Module, z. B. 2j_krise.js): die Feindarten 'zoellner' und 'soldat' im Register des Kampfmoduls
// (Sim.kampf.spawn('soldat', n, opt)) und die Dienstwaffen BALANCE.kampf.weapons.karabiner / karabiner_m – stärker als das Gewehr der
// Wehrleute und ohne Munitionsverbrauch. Beide Einträge sind nicht aufzählbar angelegt, damit die Tabellen des Almanachs („Wehr“)
// sie nicht von selbst zeigen.
//
// Öffentliche API  Sim.schmuggel
//   enable(an, opt) · active()          ein-/ausschalten (legt Grenze, Pfade, Dienstplan an) · läuft das Modul?
//   border()                            { r, von, bis, pts: [[x, z] …], post: { x, z, aus } } – Grenzlinie (Bogen am Nord-/Seitenrand) und Grenzposten
//   paths()                             [{ id, name, x, z, known, deck (Walddeckung 0…1), depot (Versteck-Id | 0) }]
//   scout(pfadId, bewohnerId?)          Kundschafter sucht den Steig → Bewohner | false;  reveal(pfadId | 'alle') deckt ohne Gang auf
//   watch(bewohnerId?)                  Ausguck: beobachtet die Runden der Finanzer → Bewohner | false (danach patrols().known)
//   patrols()                           { known, bis, dienste: [{ id, um, fest, order, eta: { pfadId: stunde } }], unterwegs: S.zoll }
//   plan(opt) → { ok, why, run }        Gang planen: { pfad, traeger: [ids] | anzahl, helfer: n, ware: { ware: n }, tausch: { ware: n },
//                                         ziel: verstecksId, modus: 'schleichen' | 'durchbrechen', alarm: 'abwerfen' | 'halten',
//                                         bedeckung: [ids] | anzahl, um: stunde }
//   go(runId) · send(opt)               losschicken (send = plan + go) → run | null
//   abort(runId) · order(runId, o)      abbrechen · Befehl unterwegs: { alarm: 'abwerfen' | 'halten', modus, abwerfen: true }
//   fetch(verstecksId, opt)             Etappe: Ware aus einem Depot holen ({ traeger, ziel })
//   decoy(pfadId, bewohnerId?)          Lockvogel mit leerer Kraxe auf einem anderen Pfad
//   distract(art)                       'fest' | 'feuer': Lärm auf der Alm lockt die Streifen ab → true/false
//   runs() · log()                      laufende Gänge · die letzten abgeschlossenen
//   lage() · risk(opt) · sichtweite()   Nacht, Mond, Nebel, Wetter · geschätztes Risiko 0…1 eines Gangs · Sichtweite der Finanzer jetzt
//   suspicion() · level() · addSuspicion(n, grund)   Verdacht 0…100 · Stufe 0…3
//   bribe(taler) · stall() · informant()             bestechen · Razzia hinhalten · doppeltes Spiel (Falschmeldung)
//   stashes() · stash(id) · hide(id, ware, n) · take(id, ware, n) · buildStash(typ, wirtId) · dig(pfadId)   Verstecke
//   raid(opt)                           Razzia auslösen: { warn: s, streng, tip: verstecksId, sofort: true (ohne Figuren, liefert das Ergebnis) }
//                                       blind: true – die Finanzer suchen nur nach offener Ware (und im verratenen Versteck `tip`): gute Verstecke halten
//                                       sicher, wer schlampt, wird gefunden. Läuft schon eine Razzia, wird diese „blind“ (für Missionen: Falschmeldung, Hinhalten)
//   fence() · fenceCome(sek) · sellFence(ware, n) · price(ware) · cost(ware)   Hehler
//   setHouse(ware, an) · house()        Gasthaus-Ausschank unter der Hand / Eigenverbrauch (Salz in der Käserei, Kaffee für die Leute)
//   attack(zollId, wehrIds?)            Angriffsbefehl: Die Streife wird zum Gegner (S.zoll → S.foes) → Feinde
//   stormPost()                         Grenzposten ausheben (Besatzung tritt als Gegner an)
//   military() · blood()                { st, t, stufe, ruheBis, n } der Eskalation · Blutzoll
//   atone(taler?) · surrender(bewohnerId)   Sühnegeld · einen „Schuldigen“ ausliefern
//   setBlood(n) · milFrist(sek, opt) · arrest(bewohnerId, tage, text)   Auslöser für Missionen: Blutzoll setzen · Frist bis zum Ausrücken
//                                       neu stellen ({ stufe, n, still }) · einen Bewohner im Tal festsetzen
//   rival(wahl) · dismissHelpers() · trigger(id)   Bande: 'verraten' | 'partner' · Helfer heimschicken · Ereignis auslösen
//                                       (trigger: 'helfer' | 'konkurrenz' | 'verraeter' | 'rache' | 'zollgast' | 'hehler' | 'nebel' | 'streife' | 'militaer')
//   status()                            Zusammenfassung für die Oberfläche
// Bus:  schmuggel:enable (an) · :scouted (pfad) · :observed · :run (gang) · :alarm (gang, zöllner) · :drop (gang) · :caught (wer, gang, { ware, strafe })
//       :released (bewohner) · :home (gang, ertrag) · :lost (gang) · :raid (razzia) · :found (ware, wo) · :raidEnd (razzia, gefunden) · :suspicion (stufe, wert)
//       :fence (da) · :gefecht (feinde, grund) · :militaer (phase, info) · :posten (ausgehoben) · :almrecht · :event (id) · :signal (art, x, z)
// Statistik (Sim.stat): schmuggel.gaenge, schmuggel.ware.<sorte>, schmuggel.verkauft.<sorte>, schmuggel.gewinn, schmuggel.erwischt,
//       schmuggel.abgeworfen, schmuggel.razzien (überstanden), schmuggel.funde, schmuggel.gefechte, schmuggel.kommandos (geschlagen),
//       schmuggel.bestochen – dazu vom Kampfmodul kampf.zoellner / kampf.soldat (gefallen)
// Zustand:  S.schmuggel = { on, verdacht, stufe, ruf, pfade, dienste, kund, runs, runId, log, lager: { gebäudeId: { ware: n } }, glut, hehler,
//             razzia, vorstrafen, almrecht, asservat, posten: { aus }, blut, mil: { st, t, stufe, ruheBis }, frei, helfer, bande, verrat, haus, … }
//           S.zoll = [{ id, gr, lead, x, z, hd, anim, st, wp, wi, … }]  friedliche Streifen und Razzia-Trupps (keine S.foes!)
//           Bewohner: a.duty = { k: 'schwarz', role: 'traeger' | 'kund' | 'ausguck' | 'lock' | 'arrest', … } – die Stelle (a.job) bleibt erhalten
// ---------------------------------------------------------------------------
RES.salz = { name: 'Salz', group: 'schwarz', use: 'Schmuggelware. Die Käserei braucht es: jeder achte Laib gerät doppelt.', from: 'Von drüben – über die Schwärzerpfade.' };
RES.kaffee = { name: 'Bohnenkaffee', group: 'schwarz', use: 'Schmuggelware. Im Gasthaus begehrt; den eigenen Leuten hebt er die Laune.', from: 'Von drüben – über die Schwärzerpfade.' };
RES.tabak = { name: 'Tabak', group: 'schwarz', use: 'Schmuggelware. Geht im Gasthaus unter der Hand und beim Hehler.', from: 'Von drüben – über die Schwärzerpfade.' };
RES.saccharin = { name: 'Saccharin', group: 'schwarz', use: 'Schmuggelware: klein, leicht, sündteuer – und brandheiß.', from: 'Von drüben – über die Schwärzerpfade.' };

BUILDINGS.kraxenkammer = { name: 'Kraxenkammer', size: [5, 4], h: 3.6, cost: { bretter: 8 }, buildTime: 8, small: true, cat: 'gaeste', future: true,
  desc: 'Ein unscheinbarer Schupfen voller Kraxen, Stricke und Bergstecken. Von hier brechen die Träger auf – und hier liegt das Schwärzerbuch.' };
BUILDINGS.versteck_kreuz = { name: 'Almkreuz', size: [3, 3], h: 4.6, cost: { bretter: 5 }, buildTime: 6, small: true, cat: 'gaeste', future: true, versteck: { cap: 8, guete: 0.92 },
  desc: 'Ein frommes Wegkreuz. Dass sein Fuß hohl ist, weiß nur, wer es gezimmert hat.' };
BUILDINGS.versteck_nische = { name: 'Felsnische', size: [3, 3], h: 1.8, cost: { bretter: 2 }, buildTime: 5, small: true, cat: 'gaeste', future: true, versteck: { cap: 16, guete: 0.75 }, depot: true,
  desc: 'Ein Hohlraum unter einer Felsplatte nahe am Steig – Zwischenlager für eine Etappe. Die Streife schaut selten nach, aber sie schaut.' };
BUILDINGS.versteck_boden = { name: 'Doppelter Boden', size: [3, 3], h: 1, cost: { bretter: 6 }, buildTime: 6, cat: 'gaeste', future: true, innen: true, annexOf: ['heustadel', 'heuschober', 'stall'], versteck: { cap: 30, guete: 0.85 },
  desc: 'Unter dem Heu liegt ein zweiter Bretterboden. Dazwischen ist Platz für mehr, als ein Finanzer vermutet.' };
BUILDINGS.versteck_keller = { name: 'Hohlraum im Keller', size: [3, 3], h: 1, cost: { bretter: 5 }, buildTime: 6, cat: 'gaeste', future: true, innen: true, annexOf: ['kaesekeller'], versteck: { cap: 20, guete: 0.9 },
  desc: 'Hinter dem untersten Käsebrett lässt sich ein Stein herausnehmen. Es riecht dort nach Käse – und nach sonst nichts.' };

BALANCE.schmuggel = {
  // Waren: Einkauf drüben, Richtpreis herüben, Last je Stück (Traglast), „Hitze“ (wie sehr sie den Verdacht treibt), Sättigung des Markts
  waren: {
    salz:      { drueben: 2, hueben: 6,  last: 1,   heiss: 0.6, markt: 36 },
    kaffee:    { drueben: 5, hueben: 14, last: 1,   heiss: 1,   markt: 20 },
    tabak:     { drueben: 6, hueben: 16, last: 1,   heiss: 1.1, markt: 16 },
    saccharin: { drueben: 12, hueben: 30, last: 0.5, heiss: 2.2, markt: 8 },
  },
  traglast: 6,               // Last je Träger
  tausch: { waren: ['bergkaese', 'speck', 'schnaps', 'loden', 'sirup'], faktor: 1.15 },   // drüben zahlt man für Alm-Erzeugnisse gut (× Händlerpreis)
  preis: { min: 0.45, max: 1.15, abbau: 0.55 },   // Markt: Preisfaktor von max (leerer Markt) bis min (gesättigt); so viel der Sättigung bleibt je Tag
  drueben: 70, lastTempo: 0.85, sammelZeit: 150, kundZeit: 18, ausguck: 200, kundTage: 5, lockZeit: 110,
  mond: { len: 8, off: 3 },  // Mondlauf in Tagen; Tag mit (tag + off) % len === 0 ist Neumond
  // Sicht der Finanzer: Weite am Tag, Faktor bei Nacht (× 0,55 … 1,45 je nach Mond), Wetter, Nebel, Deckung im Wald, halber Sichtkegel, Hörweite
  sicht: { weit: 38, nacht: 0.3, wetter: { clear: 1, cloudy: 0.85, rain: 0.6, brewing: 0.7, storm: 0.45 }, nebel: 0.5, wald: 0.65, kegel: 1.05, hoer: 6, hund: 13, laterne: 8 },
  zoll: { speed: 2.6, jagd: 4.1, rast: 22, anruf: 3, verlier: 12, jagdWeit: 70, kontrolle: 28, sichern: 9, depotFund: 0.3 },
  dienst: { zeiten: [22.5, 13, 4.5, 17.5, 9, 1], basis: 2 },   // Dienste je Tag: basis + Stufe (jeder zweite mit wechselnder Runde)
  // Verdacht: Zuwächse und Abbau
  v: { gang: 2.5, heim: 1.5, gesehen: 3, zeuge: 1.5, abwurf: 7, erwischt: 14, entkommen: 5, verkauf: 0.012, gast: 0.35, zollgast: 6, fund: 18, sauber: 12, gefecht: 30,
       reich: 400, reichJe: 250, reichMax: 4, ruhe: 5, tarnung: 2.5, laerm: 2, depot: 9 },
  stufen: [25, 50, 75], stufenNamen: ['Kein Verdacht', 'Man redet', 'Im Visier', 'Der Zöllner sitzt im Tal'],
  bestechung: { je: 0.22, gier: 0.2, stationiert: 1.5, pech: 0.05 },   // Verdacht je Taler; jede Gabe verteuert die nächste; mit festem Zöllner wirkt sie besser
  strafe: { fix: 15, wert: 1.2 }, arrest: [2, 3],                          // Strafe = fix + Warenwert × wert; Arrest in Tagen
  razzia: { warn: 150, n: 3, jeHaus: 4, max: 12, radius: 75, q: 0.5, streng: 0.9, strafe: 30, zufall: 110, abStufe: 2 },
  almrecht: 3,               // so viele Razzien mit Fund, dann ist das Almrecht verwirkt
  hehler: { alle: 2, von: 22, bis: 3, treff: 240, mitHaendler: true },
  gast: { preis: { kaffee: 20, tabak: 22 }, anteil: 0.45, ruf: 0.15 },
  eigen: { salzJe: 8, kaffeeJe: 6, kaffeeFest: 6 },
  ablenkung: { fest: { name: 'Fest auf der Alm', cost: { proviant: 8 }, dauer: 100 }, feuer: { name: 'Feuer am Hang', cost: { bretter: 4 }, dauer: 80 } },
  berg: { basis: 0.02, nacht: 2, wetter: { rain: 2, brewing: 1.5, storm: 4 }, winter: 2, neumond: 1.5, schaden: 25 },
  bande: { rufGang: 3, rufErwischt: 8, helferJe: 22, helferMax: 3, lohn: 0.2, verratFrist: 2, konkurrenz: 1.5, partner: 40, verratMinus: 20,
           chance: { konkurrenz: 0.12, verraeter: 0.1, zollgast: 0.15 }, namen: ['die Zillertaler', 'die Schwarzen vom Joch', 'die Brandner Buam', 'die Loferer'] },
  spitzel: { minus: 18, ruf: 6, auffliegen: 3, pause: 2, sperre: 4 },
  // Der bewaffnete Weg: Gefechte mit der Zollwache
  kampf: { ueberrascht: 4.5, verst: 55, verstN: 2, nacht: 0.6, fliehend: 0.5, beute: { gewehr: 0.6, munition: [3, 8] } },
  posten: { besatzung: 3, aus: 4 },
  blut: { gefecht: 1, wund: 0.5, tot: 2, posten: 2, abkling: 1 },   // Blutzoll: je Gefecht, je verwundetem / gefallenem Uniformierten; Abbau je ruhigem Tag
  // Eskalation: Wer Zöllner angreift, ruft Soldaten. frist = Sekunden von der Warnung bis zum Ausrücken, trommel = Vorwarnung am Saumweg
  // Stärke eines Trupps = Grundstärke der Stufe + Blutzoll × jeBlut (höchstens blutMax), mal Schwierigkeit; turmSchaden = Schaden je Treffer am Wachturm, der auf sie schießt
  mil: { frist: 900, trommel: 35, ruhe: 3, frei: 3, pause: 3, jeBlut: 0.15, blutMax: 4, maxN: 14, blutStufe: [8, 16], turmSchaden: 0.04, stillhalten: 0.4, suehne: 25, ausliefern: 5, haft: 4, jeHaus: 4, brand: 0.12, festnahmen: 2,
         stufen: [{ n: 4, name: 'Soldatentrupp' }, { n: 7, name: 'Halbzug Gebirgsjäger' }, { n: 10, name: 'Strafexpedition', straf: true }] },
  krise: { gefecht: 12, tot: 8 },   // Beziehung zur Obrigkeit (Modul krise, falls vorhanden)
};
// Schwierigkeitsgrad: Schlüssel „zoll“ (Schärfe der Zollwache: Verdacht, Razzien, Truppstärke) steht in 2c_schwierigkeit.js

// ---- Dienstwaffen und Feindarten (immer angemeldet, auch ohne eingeschaltetes Modul) ----
if (BALANCE.kampf) {
  const hid = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: false, writable: true, configurable: true });
  // Dem Gewehr der Wehrleute (dmg 34, 26 m, 3,2 s, braucht Munition) überlegen: weiter, genauer, schneller – und nie leer (free)
  hid(BALANCE.kampf.weapons, 'karabiner', { name: 'Dienstkarabiner', dmg: 36, range: 34, cd: 2.7, hit: 0.72, ranged: true, free: true });
  hid(BALANCE.kampf.weapons, 'karabiner_m', { name: 'Militärkarabiner', dmg: 40, range: 38, cd: 2.3, hit: 0.78, ranged: true, free: true });
  hid(BALANCE.kampf.foes, 'zoellner', { name: 'Zöllner', plural: ['Zöllner', 'Zöllner'], akk: 'einen Zöllner', hp: 66, dmg: 9, range: 1.9, cd: 1.3, speed: 3.8, flee: 0.3, aggro: 30, calm: 26,
    gun: BALANCE.kampf.weapons.karabiner, ai: 'zoellner', via: 'pfad', wall: 'stop', look: 'zoellner', weapon: 'gewehr', kills: 'von der Zollwache erschossen worden',
    sub: 'Grenzwächter mit Dienstkarabiner', states: { come: 'Rückt an', main: 'Im Gefecht', flee: 'Zieht sich zum Posten zurück' },
    text: { warn: 'Die Zollwache rückt an!', start: 'Gefecht mit der Zollwache!', dead: 'Die Streife ist aufgerieben.', gone: 'Die Zöllner ziehen sich zurück.' } });
  hid(BALANCE.kampf.foes, 'soldat', { name: 'Soldat', plural: ['Soldat', 'Soldaten'], akk: 'einen Soldaten', hp: 95, dmg: 13, range: 1.9, cd: 1.3, speed: 3.5, flee: 0.15, aggro: 34, search: 4,
    gun: BALANCE.kampf.weapons.karabiner_m, ai: 'soldat', via: 'pfad', scares: true, wall: 'break', look: 'soldat', weapon: 'gewehr', kills: 'von den Soldaten erschossen worden',
    sub: 'Gebirgsjäger im Dienst der Obrigkeit', states: { come: 'Marschiert den Saumweg herauf', main: 'Durchkämmt die Alm', wall: 'Bricht durch die Palisade', flee: 'Rückt ab' },
    text: { warn: 'Trommeln vom Saumweg – Soldaten rücken an!', start: 'Soldaten auf der Alm!', dead: 'Der Trupp ist geschlagen.', gone: 'Die Soldaten rücken ab.' } });
}

Sim.schmuggel = (() => {
  const X = Sim.X, C = BALANCE.schmuggel, WAREN = Object.keys(C.waren);
  const BAUTEN = ['kraxenkammer', 'versteck_kreuz', 'versteck_nische', 'versteck_boden', 'versteck_keller'], LEISTE = ['kraxenkammer', 'versteck_kreuz'];
  const st = () => Sim.S, M = () => Sim.S.schmuggel, rnd = () => Math.random();
  const on = () => !!(Sim.S && Sim.S.schmuggel && Sim.S.schmuggel.on);
  const toast = (t, kind) => Bus.emit('toast', t, kind);
  const zf = () => Math.max(0.3, Sim.diff('zoll'));
  const wname = k => RES[k] ? RES[k].name : k;
  const wlist = o => Object.keys(o).filter(k => o[k] > 0).map(k => `${o[k]} ${wname(k)}`).join(', ');
  const sumW = o => { let s = 0; for (const k in o) s += o[k] * (C.waren[k] ? C.waren[k].last : 1); return s; };
  const anyW = o => Object.keys(o || {}).some(k => o[k] > 0);
  const stat = (k, n) => Sim.addStat('schmuggel.' + k, n === undefined ? 1 : n);

  // Waren und Gebäude nur führen, solange das Modul läuft (Vorratsfenster, Bauleiste, Almanach lesen RES_ORDER/BUILD_ORDER/future)
  function sync(an) {
    const set = (arr, k, want) => { const i = arr.indexOf(k); if (want && i < 0) arr.push(k); if (!want && i >= 0) arr.splice(i, 1); };
    for (const k of WAREN) set(RES_ORDER, k, an);
    for (const t of BAUTEN) { set(BUILD_ORDER, t, an && LEISTE.includes(t)); if (an) delete BUILDINGS[t].future; else BUILDINGS[t].future = true; }
  }

  // ------------------------------ Lage, Mond, Sicht ------------------------
  const moon = day => (1 - Math.cos(TAU * (((day + C.mond.off) % C.mond.len) / C.mond.len))) / 2;   // 0 = Neumond, 1 = Vollmond
  const moonName = day => { const p = (day + C.mond.off) % C.mond.len, n = C.mond.len; return p === 0 ? 'Neumond' : p === n / 2 ? 'Vollmond' : p < n / 2 ? 'zunehmender Mond' : 'abnehmender Mond'; };
  function nebel() {
    const S = st(), s = S.schmuggel;
    if (s && s.nebel > S.t) return true;
    return (S.weather.type === 'cloudy' || S.weather.type === 'rain') && (S.clock < 8 || S.clock >= 20);
  }
  const nightAt = h => h >= Sim.nightFrom() || h < Sim.nightTo();
  // Sichtweite der Finanzer in Metern (ohne Deckung): opt.nacht / opt.nebel / opt.wetter überschreiben die jetzige Lage
  function sichtweite(opt) {
    const S = st(), o = opt || {}, night = o.nacht === undefined ? X.isNight() : o.nacht, wx = o.wetter || S.weather.type, fog = o.nebel === undefined ? nebel() : o.nebel;
    const m = o.mond === undefined ? moon(S.day) : o.mond;
    let r = C.sicht.weit * (C.sicht.wetter[wx] === undefined ? 1 : C.sicht.wetter[wx]) * (fog ? C.sicht.nebel : 1);
    if (night) r = Math.max(C.sicht.laterne, r * C.sicht.nacht * (0.55 + 0.9 * m));
    return r;
  }
  // Sieht (oder hört) ein Finanzer an (zx, zz) mit Blick hd die Stelle (tx, tz)?
  function sees(z, tx, tz, loud) {
    const d = dist2(z.x, z.z, tx, tz), hear = (z.hund ? C.sicht.hund : C.sicht.hoer) * (loud ? 1.6 : 1);
    if (d < hear) return true;
    const r = sichtweite() * (1 - C.sicht.wald * X.forestAt(tx, tz));
    if (d > r) return false;
    if (z.st !== 'jagd' && Math.abs(angDiff(Math.atan2(tx - z.x, tz - z.z), z.hd)) > C.sicht.kegel) return false;
    return !Sim.kampf || Sim.kampf.sight(z.x, z.z, tx, tz);
  }
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  // Trefferfaktor der Dienstkarabiner bei Nacht, Nebel und Wetter (gilt auch ohne eingeschaltetes Modul)
  function schussF() {
    const S = st(); let f = X.isNight() ? C.kampf.nacht * (0.7 + 0.5 * moon(S.day)) : 1;
    const w = S.weather.type; f *= w === 'storm' ? 0.6 : w === 'rain' ? 0.8 : 1;
    return f * (nebel() ? 0.7 : 1);
  }
  function lage() {
    const S = st();
    return { nacht: X.isNight(), mond: moon(S.day), mondName: moonName(S.day), nebel: nebel(), wetter: S.weather.type, sicht: sichtweite(), berg: bergRisiko() };
  }
  function bergRisiko(night) {
    const S = st(), B = C.berg; let p = B.basis * (B.wetter[S.weather.type] || 1);
    if (night === undefined ? X.isNight() : night) p *= B.nacht * (moon(S.day) < 0.15 ? B.neumond : 1);
    if (S.season === 'winter') p *= B.winter;
    const g = Sim.berg && typeof Sim.berg.gefahr === 'function' ? Sim.berg.gefahr() : 1;   // Hochgebirge (falls vorhanden)
    return clamp(p * (typeof g === 'number' && g > 0 ? g : 1) * Math.max(0, Sim.diff('events')), 0, 0.6);
  }

  // ------------------------------- Die Grenze ------------------------------
  // Bogen am Nord- und Seitenrand der Spielfläche (Winkel 0 = Norden); der Grenzposten steht unten am Saumweg.
  const VON = -1.75, BIS = 1.75;
  let geo = null;
  Bus.on('map:build', () => { geo = null; });
  const ring = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r];
  function grenze() {
    if (geo) return geo;
    const r = Terrain.PLAY_R - 3, pts = [];
    for (let a = VON; a <= BIS + 1e-6; a += 0.07) { const p = ring(a, r); if (p[1] < Terrain.playZ) pts.push(p); }
    const zp = Math.min(Terrain.playZ, Terrain.PLAY_R) - 18; let post = [Terrain.pathX(zp) + 7, zp];
    for (const dx of [7, -7, 10, -10, 13]) { const x = Terrain.pathX(zp) + dx; if (Terrain.inPlay(x, zp) && !Terrain.isWater(x, zp) && Terrain.slope(x, zp) < 0.5) { post = [x, zp]; break; } }
    return (geo = { r, pts, post });
  }
  const hub = () => st().buildings.find(b => b.type === 'kraxenkammer' && Sim.usable(b)) || null;
  function homeDoor() { const b = hub() || Sim.depot(0, 0); return b ? Sim.doorOf(b) : [0, 10]; }
  function crossing(a) {
    for (let r = Terrain.PLAY_R - 5; r > Terrain.PLAY_R - 19; r -= 2) { const p = ring(a, r); if (Terrain.inPlay(p[0], p[1]) && !Terrain.isWater(p[0], p[1]) && !X.blocked(p[0], p[1])) return p; }
    return null;
  }
  const NAMEN = { w: 'Gamssteig', o: 'Wolfsschlucht', n: 'Jochsteig', pass: 'Über den Pass' };
  function passPoint() {   // Landschaft „Hochgebirge“ (falls vorhanden): der Pass ist ein Übergang
    try {
      let p = Terrain.pass; if (typeof p === 'function') p = p();
      if (Array.isArray(p) && p.length >= 2) p = { x: p[0], z: p[1] };
      if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) return [p.x, p.z];
    } catch (e) { /* unbekannte Form: dann eben kein Pass */ }
    return null;
  }
  function makePaths() {
    const h = homeDoor(), cands = [], out = [];
    for (let a = -1.6; a <= 1.6 + 1e-6; a += 0.08) {
      const p = crossing(a); if (!p) continue;
      let c = 0; for (const d of [0, 8, 16, 24]) { const q = ring(a, Math.hypot(p[0], p[1]) - d); c += X.forestAt(q[0], q[1]); }
      cands.push({ a, p, c: c / 4 });
    }
    const sect = [['w', -1.6, -0.4], ['o', 0.4, 1.6]]; if (Terrain.PLAY_R > 120) sect.push(['n', -0.4, 0.4]);
    for (const [id, lo, hi] of sect) {
      const l = cands.filter(q => q.a >= lo && q.a <= hi).sort((p, q) => q.c - p.c);
      for (const q of l.slice(0, 8)) {
        if (!Sim.findPath(h[0], h[1], q.p[0], q.p[1], true)) continue;
        out.push({ id, name: NAMEN[id], x: q.p[0], z: q.p[1], a: q.a, known: false, deck: Math.round(q.c * 100) / 100 }); break;
      }
    }
    const pp = passPoint();
    if (pp) out.push({ id: 'pass', name: NAMEN.pass, x: pp[0], z: pp[1], a: Math.atan2(pp[0], -pp[1]), known: true, deck: 0, pass: true });
    return out;
  }
  const pathOf = id => (M().pfade || []).find(p => p.id === id) || null;
  function border() {
    if (!on()) return null;
    const g = grenze(), s = M();
    return { r: g.r, von: VON, bis: BIS, pts: g.pts, post: { x: g.post[0], z: g.post[1], aus: postOut() } };
  }
  const postOut = () => { const s = M(); return !!(s.posten && s.posten.aus > st().day); };
  const frei = () => { const s = M(); return postOut() || s.frei > st().day; };   // „Die Grenze gehört der Bande“: keine Streifen, keine Razzien

  // -------------------------------- Zustand --------------------------------
  const fresh = () => ({ on: true, verdacht: 0, stufe: 0, ruf: 0, pfade: [], dienste: [], dienstTag: 0, kund: 0, runs: [], runId: 1, log: [], lager: {}, glut: {}, zgr: 1,
    hehler: { da: 0, next: 0, sperre: 0 }, razzia: null, razzien: 0, vorstrafen: 0, almrecht: true, asservat: {}, posten: { aus: 0, pack: 0 }, blut: 0, gefechte: 0,
    mil: { st: 'ruhe', t: 0, stufe: 0, ruheBis: 0 }, frei: 0, helfer: 0, bande: null, verrat: null, spitzel: 0, spitzelT: 0, gier: 0, hinT: 0, zollgast: 0, nebel: 0,
    haus: { kaffee: true, tabak: true, salz: true, eigenKaffee: false }, salzN: 0, ablenkT: 0, verst: 0, tag: 0, heuteGang: 0, heuteHandel: 0, warn: {} });
  function enable(an, opt) {
    const S = st(); if (!S) return false;
    an = an !== false; opt = opt || {};
    if (!S.schmuggel) S.schmuggel = { on: false };
    if (!Array.isArray(S.zoll)) S.zoll = [];
    if (an === !!S.schmuggel.on) return true;
    if (!an) {
      for (const r of (S.schmuggel.runs || []).slice()) endRun(r, 'aus');
      for (const a of S.agents) if (a.duty && a.duty.k === 'schwarz') X.endDuty(a, 'aus');
      S.zoll.length = 0; S.schmuggel.on = false; sync(false);
      Bus.emit('schmuggel:enable', false); return true;
    }
    const s = S.schmuggel = Object.assign(fresh(), S.schmuggel, { on: true });
    sync(true);
    for (const k of WAREN) if (!(S.res[k] >= 0)) S.res[k] = 0;
    if (!s.pfade.length) s.pfade = makePaths();
    s.tag = S.day; s.hehler.next = S.day + 1;
    if (opt.verdacht) s.verdacht = clamp(opt.verdacht, 0, 100);
    if (opt.ruf) s.ruf = clamp(opt.ruf, 0, 100);
    if (opt.helfer) s.helfer = opt.helfer;
    if (opt.bekannt) for (const p of s.pfade) if (opt.bekannt === 'alle' || opt.bekannt.includes(p.id)) p.known = true;
    s.stufe = stufeOf(s.verdacht);
    dienstplan(true);
    if (S.mode === 'endless') unlock();
    Bus.emit('schmuggel:enable', true);
    if (!opt.quiet && S.mode !== 'menu') toast('Die Alm liegt im Grenzgebiet: Drüben sind Salz, Kaffee, Tabak und Saccharin spottbillig. Bau eine Kraxenkammer – dort liegt das Schwärzerbuch.', 'good');
    return true;
  }
  function unlock() { const S = st(); for (const t of LEISTE) if (!S.unlocked.includes(t)) S.unlocked.push(t); }
  Sim.hooks.newGame.push((S, mission) => {
    S.schmuggel = { on: false }; S.zoll = []; sync(false);
    S.unlocked = S.unlocked.filter(t => !BAUTEN.includes(t));
    if (mission && mission.schmuggel && S.mode !== 'menu') enable(true, Object.assign({ quiet: !!(mission.steps && mission.steps.length) }, mission.schmuggelOpt));
  });
  Sim.hooks.migrate.push(S => {
    if (!S.schmuggel || typeof S.schmuggel !== 'object') S.schmuggel = { on: false };
    if (!Array.isArray(S.zoll)) S.zoll = [];
    const s = S.schmuggel;
    if (s.on) {
      const f = fresh(); for (const k in f) if (s[k] === undefined) s[k] = f[k];
      for (const k in f.mil) if (s.mil[k] === undefined) s.mil[k] = f.mil[k];
      for (const k of WAREN) if (!(S.res[k] >= 0)) S.res[k] = 0;
    } else S.zoll.length = 0;
    sync(!!s.on);
    if (s.on && S.mode === 'endless') unlock();
  });

  // -------------------------------- Verdacht -------------------------------
  const stufeOf = v => C.stufen.filter(t => v >= t).length;
  function addV(n, why) {
    const s = M(); if (!s.on || !n) return s.verdacht;
    s.verdacht = clamp(s.verdacht + (n > 0 ? n * zf() : n), 0, 100);
    const lv = stufeOf(s.verdacht);
    if (lv !== s.stufe) {
      const up = lv > s.stufe; s.stufe = lv; dienstplan();
      Bus.emit('schmuggel:suspicion', lv, s.verdacht);
      if (st().mode !== 'menu') toast(up ? ['', 'Im Tal wird getuschelt: Die Finanzer schicken eine Streife mehr.', 'Die Zollwache hat die Alm im Visier – jetzt drohen Hausdurchsuchungen. Versteck die Ware!', 'Ein Zöllner bezieht fest Quartier am Posten. Der Hehler traut sich nur noch nachts herauf.'][lv]
        : `Es wird ruhiger um die Alm (${C.stufenNamen[lv]}).`, up ? 'warn' : 'good');
    }
    return s.verdacht;
  }

  // ----------------------------- Dienstplan, Streifen ----------------------
  // Jeder Dienst schickt zur Stunde „um“ eine Streife vom Posten los. Feste Dienste gehen immer dieselbe Runde, wechselnde würfeln
  // Stunde und Reihenfolge jeden Tag neu. Wer einen Ausguck stellt, kennt danach die festen Runden (patrols()).
  function dienstplan(first) {
    const S = st(), s = M(), n = Math.min(C.dienst.zeiten.length, C.dienst.basis + s.stufe + (s.blut >= 3 ? 1 : 0));
    const ids = s.pfade.map(p => p.id), was = s.dienste.length;
    s.dienste = [];
    for (let i = 0; i < n; i++) {
      const fest = i % 2 === 0, order = fest ? (i % 4 === 0 ? ids.slice() : ids.slice().reverse()) : shuffle(ids.slice());
      s.dienste.push({ id: i + 1, um: fest ? C.dienst.zeiten[i] : Math.floor(rnd() * 48) / 2, fest, order, last: S.day - (first ? 0 : 1) });
    }
    if (!first && was !== n && s.kund > S.day) { s.kund = 0; if (S.mode !== 'menu') toast('Die Finanzer haben ihre Runden geändert – was der Ausguck wusste, gilt nicht mehr.', 'warn'); }
  }
  function shuffle(l) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; } return l; }
  const streifeN = () => { const s = M(); return clamp(1 + (s.stufe >= 1 ? 1 : 0) + (s.blut >= 5 ? 1 : 0), 1, 3); };
  function inward(p, d) { const r = Math.hypot(p.x, p.z) || 1; return [p.x * (1 - d / r), p.z * (1 - d / r)]; }
  function group(n, x, z, wp, extra) {
    const S = st(), s = M(), gr = s.zgr++, out = [];
    for (let i = 0; i < n; i++) {
      const o = Object.assign({ id: S.nextId++, gr, lead: i ? out[0].id : 0, x: x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.1, z: z + Math.floor(i / 2) * 1.4, hd: Math.PI, anim: 'idle', pi: 0, st: 'geh', wp: i ? null : wp, wi: 0, path: null, t: 0, cd: 0, v: Math.floor(rnd() * 1e6), hund: i === 1 && s.stufe >= 2 }, extra);
      S.zoll.push(o); out.push(o);
    }
    return out;
  }
  function streife(d, n) {
    const g = grenze(), s = M(), wp = [];
    for (const id of d.order) { const p = pathOf(id); if (p) { const q = inward(p, 7); wp.push([q[0], q[1], 'schau', id]); } }
    wp.push([g.post[0], g.post[1], 'heim']);
    return group(n || streifeN(), g.post[0], g.post[1], wp, { d: d.id });
  }
  const leaderOf = gr => st().zoll.find(z => z.gr === gr && !z.lead) || null;
  function dropGroup(gr) { const S = st(); for (let i = S.zoll.length - 1; i >= 0; i--) if (S.zoll[i].gr === gr) S.zoll.splice(i, 1); }
  // Stunden der Uhr nach „sek“ Sekunden Fußweg ab Stunde h (nachts läuft die Uhr schneller)
  const clockAfter = (h, sek) => (h + sek * 24 / BALANCE.dayLength * (nightAt(h) ? BALANCE.nightSpeed : 1)) % 24;
  function patrols() {
    const S = st(), s = M(), known = s.kund > S.day, g = grenze();
    const dienste = s.dienste.map(d => {
      const o = { id: d.id, fest: d.fest, um: known && d.fest ? d.um : null, order: known && d.fest ? d.order.slice() : null, eta: {} };
      if (known && d.fest) { let x = g.post[0], z = g.post[1], t = 0; for (const id of d.order) { const p = pathOf(id); if (!p) continue; t += dist2(x, z, p.x, p.z) * 1.25 / C.zoll.speed; o.eta[id] = clockAfter(d.um, t); t += C.zoll.rast; x = p.x; z = p.z; } }
      return o;
    });
    return { known, bis: s.kund, dienste, unterwegs: S.zoll };
  }
  function resume(z) { z.st = 'geh'; z.path = null; z.tgt = null; z.t = 0; }
  function nextWp(z) { z.wi++; z.path = null; z.st = 'geh'; }
  function moveZ(z, x, zz, speed, dt, repath) {
    z.rp = (z.rp || 0) - dt;
    if (!z.path || (repath && z.rp <= 0)) { z.path = Sim.findPath(z.x, z.z, x, zz); z.pi = 0; z.rp = 1.5; }
    z.anim = 'walk';
    return X.follow(z, z.path, speed, dt);
  }
  function stepZoll(z, dt, S) {
    const s = M(), Z = C.zoll;
    z.cd = Math.max(0, (z.cd || 0) - dt);
    if (z.lead) {   // Nebenmann: hält sich hinter dem Streifenführer
      const l = S.zoll.find(q => q.id === z.lead);
      if (!l) { z.lead = 0; z.wp = [[grenze().post[0], grenze().post[1], 'heim']]; z.wi = 0; z.st = 'geh'; z.path = null; return; }
      const d = dist2(z.x, z.z, l.x, l.z);
      if (d > 2.4) { const k = Math.min(1, (l.st === 'jagd' ? Z.jagd : Z.speed * 1.15) * dt / d); z.x += (l.x - z.x) * k; z.z += (l.z - z.z) * k; z.hd = Math.atan2(l.x - z.x, l.z - z.z); z.anim = 'walk'; }
      else { z.anim = 'idle'; z.hd = angLerp(z.hd, l.hd + 0.5 * Math.sin(S.t * 0.4 + z.id), Math.min(1, dt * 2)); }
      z.st = l.st; return;
    }
    switch (z.st) {
      case 'geh': {
        const w = z.wp && z.wp[z.wi];
        if (!w) { dropGroup(z.gr); return; }
        if (w[2] === 'tal' && !z.path) { z.path = trailDown(z.x, z.z); z.pi = 0; }
        if (!moveZ(z, w[0], w[1], Z.speed, dt)) return;
        if (w[2] === 'schau') { z.st = 'schau'; z.t = Z.rast; z.hd0 = z.hd; z.anim = 'idle'; }
        else if (w[2] === 'haus') { z.st = 'such'; z.t = C.razzia.jeHaus; z.anim = 'idle'; }
        else if (w[2] === 'heim' || w[2] === 'tal') { if (s.razzia && s.razzia.gr === z.gr) s.razzia = null; dropGroup(z.gr); }
        else nextWp(z);
        return;
      }
      case 'schau':
        z.anim = 'idle'; z.t -= dt; z.hd = z.hd0 + Math.sin((Z.rast - z.t) * 0.45) * 1.5;
        if (z.t <= 0) { depotCheck(z); nextWp(z); }
        return;
      case 'such': {
        z.anim = 'idle'; z.t -= dt; if (z.t > 0) return;
        const rz = s.razzia, w = z.wp[z.wi], b = Sim.getB(w[3]);
        if (rz && rz.gr === z.gr && b) durchsuche(b, rz.q, rz);
        nextWp(z);
        if (rz && rz.gr === z.gr && (!z.wp[z.wi] || z.wp[z.wi][2] === 'tal')) razziaEnde(rz);
        return;
      }
      case 'sichern': case 'neugier':
        if (dist2(z.x, z.z, z.sx, z.sz) > 2 && moveZ(z, z.sx, z.sz, Z.speed * 1.2, dt) === false) return;
        z.anim = 'idle'; z.t -= dt; if (z.t <= 0) resume(z);
        return;
      case 'kontrolle': {
        const r = runOf(z.tgt && z.tgt.r), m = r && r.m[z.tgt.i], e = m && m.st === 'ok' ? ent(m) : null;
        if (!e || (r.st !== 'hin' && r.st !== 'warten' && r.st !== 'her')) { resume(z); return; }
        if (dist2(z.x, z.z, e.x, e.z) > 2.6) { m.held = true; moveZ(z, e.x, e.z, Z.jagd, dt, true); z.t = Z.kontrolle; return; }
        z.anim = 'idle'; z.hd = Math.atan2(e.x - z.x, e.z - z.z); m.held = true; z.t -= dt;
        if (z.t <= 0) { m.held = false; m.kontr = true; resume(z); }
        return;
      }
      case 'jagd': {
        const r = runOf(z.tgt && z.tgt.r); let best = null, bd = 1e9;
        if (r) for (const m of r.m) { if (m.st !== 'ok' || !m.hot || m.hid) continue; const e = ent(m); if (!e) continue; const d = dist2(z.x, z.z, e.x, e.z); if (d < bd) { bd = d; best = m; } }
        if (!best) { resume(z); return; }
        const e = ent(best), see = sees(z, e.x, e.z, true);
        z.lost = see ? 0 : (z.lost || 0) + dt; z.ruf = (z.ruf || 0) + dt;
        if (bd > Z.jagdWeit || z.lost > Z.verlier) { addV(C.v.entkommen, 'entkommen'); toast('Die Träger sind der Streife entwischt – aber gesehen hat man sie.', 'good'); r.al = 0; resume(z); return; }
        if (bd < 2.4) { stelle(r, best, z); return; }
        moveZ(z, e.x, e.z, Z.jagd, dt, true);
        const K = Sim.kampf, g = K && BALANCE.kampf.weapons.karabiner;
        if (g && see && z.ruf >= Z.anruf && z.cd <= 0 && bd <= g.range) {   // erst der Anruf, dann wird scharf geschossen – auf Fliehende mit Ware
          z.cd = g.cd; z.hd = Math.atan2(e.x - z.x, e.z - z.z); z.anim = 'aim';
          const hit = rnd() < g.hit * K.cover(z.x, z.z, e.x, e.z, true) * schussF() * C.kampf.fliehend;
          Bus.emit('kampf:shot', z, e, hit);
          if (hit) { if (best.a) { K.hurtAgent(e, g.dmg * 0.6, 'zoellner'); if (Sim.getA(best.a) && K.hpOf(e) < 0.5) stelle(r, best, z); } else stelle(r, best, z); }
        }
        return;
      }
    }
  }
  // Die Streife schaut an ihrem Haltepunkt auch nach Felsnischen in der Nähe
  function depotCheck(z) {
    const S = st(), s = M();
    for (const b of S.buildings) {
      const v = BUILDINGS[b.type].versteck; if (!v || !BUILDINGS[b.type].depot || b.prog < 1 || dist2(b.x, b.z, z.x, z.z) > 34) continue;
      const w = s.lager[b.id]; if (!w || !anyW(w) || rnd() > C.zoll.depotFund * (1 - v.guete) * zf()) continue;
      for (const k in w) if (w[k] > 0) { s.asservat[k] = (s.asservat[k] || 0) + w[k]; Bus.emit('schmuggel:found', k, b); }
      toast(`Die Streife hat die ${BUILDINGS[b.type].name} ausgehoben: ${wlist(w)} beschlagnahmt.`, 'warn');
      s.lager[b.id] = {}; addV(C.v.depot, 'depot'); stat('funde');
    }
  }
  function trailDown(x, z) {
    const top = Math.min(22, Terrain.playZ - 30), p = z > top + 2 && Math.abs(x - Terrain.pathX(z)) < 6 ? [] : Sim.findPath(x, z, Terrain.pathX(top), top);
    for (let q = Math.max(top + 5, Math.floor(z / 5) * 5 + 5); q <= X.VALLEY.z; q += 5) p.push([Terrain.pathX(q), q]);
    if (!p.length) p.push([Terrain.pathX(X.VALLEY.z), X.VALLEY.z]);
    return p;
  }
  const valleyIn = () => { const z = Terrain.playZ - 8; return [Terrain.pathX(z), z]; };   // unterstes Stück des Saumwegs auf der Spielfläche

  // ------------------------------ Kundschaften -----------------------------
  const canCarry = a => !!a && !a.duty && !a.arriving && !(a.sick > 0) && a.base !== 'vroni' && !(a.hp < 0.5);
  function pickAgent(id, x, z) {
    if (id) { const a = Sim.getA(id); return canCarry(a) ? a : null; }
    let best = null, bd = 1e9;
    for (const a of st().agents) { if (!canCarry(a)) continue; const d = dist2(a.x, a.z, x, z) + (a.job ? 300 : 0); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  function beauftrage(a, d) { X.releaseHolds(a); a.plan = []; a.carry = null; a.asleep = false; a.duty = Object.assign({ k: 'schwarz' }, d); }
  function entlasse(a, status) { a.duty = null; a.plan = []; a.carry = null; a.asleep = false; a.anim = 'idle'; a.status = status || 'Ist wieder da'; st().jobT = 0; }
  function scout(pfadId, agentId) {
    if (!on()) return false;
    const p = pathOf(pfadId); if (!p || p.known) return false;
    if (st().agents.some(a => a.duty && a.duty.k === 'schwarz' && a.duty.role === 'kund' && a.duty.pfad === p.id)) return false;
    const h = homeDoor(), a = pickAgent(agentId, h[0], h[1]); if (!a) return false;
    beauftrage(a, { role: 'kund', pfad: p.id, ph: 'geh', x: p.x, z: p.z, t: C.kundZeit });
    return a;
  }
  function reveal(id) { if (!on()) return 0; let n = 0; for (const p of M().pfade) if ((id === 'alle' || p.id === id) && !p.known) { p.known = true; n++; Bus.emit('schmuggel:scouted', p); } return n; }
  function watch(agentId) {
    if (!on()) return false;
    if (st().agents.some(a => a.duty && a.duty.k === 'schwarz' && a.duty.role === 'ausguck')) return false;
    const h = homeDoor(), a = pickAgent(agentId, h[0], h[1]); if (!a) return false;
    // Ausguck: ein Platz auf halbem Weg zur Grenze, von dem aus man den Posten und die Steige im Blick hat
    let spot = [h[0], h[1] - 20];
    for (const r of [0.6, 0.5, 0.7, 0.4]) { const p = ring(0, Terrain.PLAY_R * r); if (!X.blocked(p[0], p[1]) && !Terrain.isWater(p[0], p[1])) { spot = p; break; } }
    beauftrage(a, { role: 'ausguck', ph: 'geh', x: spot[0], z: spot[1], t: C.ausguck });
    return a;
  }
  function stepWalker(a, dt, S) {
    const d = a.duty, s = M();
    if (d.role === 'arrest') {
      if (d.ph !== 'heim') {
        a.asleep = true; a.anim = 'idle'; a.status = d.schuld ? 'Sitzt für die Alm im Arrest' : 'Sitzt im Tal im Arrest';
        if (S.day < d.bis || S.clock < 6) return;
        const v = valleyIn(), hm = (a.home && Sim.getB(a.home)) || Sim.depot(0, 0), p = hm ? Sim.doorOf(hm) : [0, 10];
        a.asleep = false; a.x = v[0]; a.z = v[1]; d.ph = 'heim'; d.x = p[0]; d.z = p[1]; d.path = null;
      }
      a.anim = 'walk'; a.status = 'Kommt aus dem Arrest zurück';
      if (!d.path) { d.path = Sim.findPath(a.x, a.z, d.x, d.z); a.pi = 0; }
      if (X.follow(a, d.path, BALANCE.walkSpeed, dt)) { entlasse(a, 'Ist aus dem Arrest zurück'); toast(`${a.name} ist aus dem Arrest zurück – um eine Erfahrung reicher.`, 'good'); Bus.emit('schmuggel:released', a); }
      return;
    }
    if (d.ph === 'geh') {
      a.anim = 'walk'; a.status = d.role === 'kund' ? 'Sucht einen Steig über die Grenze' : 'Steigt zum Ausguck';
      if (!d.path) { d.path = Sim.findPath(a.x, a.z, d.x, d.z); a.pi = 0; }
      if (X.follow(a, d.path, BALANCE.walkSpeed, dt)) { d.ph = 'da'; d.path = null; }
    } else if (d.ph === 'da') {
      a.anim = 'idle'; a.status = d.role === 'kund' ? 'Prägt sich den Steig ein' : 'Liegt auf Ausguck und zählt die Finanzer';
      d.t -= dt; if (d.t > 0) return;
      if (d.role === 'kund') { const p = pathOf(d.pfad); if (p && !p.known) { p.known = true; toast(`${a.name} hat einen Steig gefunden: ${p.name}${p.deck > 0.5 ? ' – gut gedeckt im Wald' : ''}.`, 'good'); Bus.emit('schmuggel:scouted', p); } }
      else { s.kund = S.day + C.kundTage; toast(`${a.name} kennt jetzt die Runden der Finanzer – im Schwärzerbuch stehen ihre Zeiten.`, 'good'); Bus.emit('schmuggel:observed'); }
      const h = homeDoor(); d.ph = 'heim'; d.x = h[0]; d.z = h[1]; d.path = null;
    } else {
      a.anim = 'walk'; a.status = 'Kommt zurück';
      if (!d.path) { d.path = Sim.findPath(a.x, a.z, d.x, d.z); a.pi = 0; }
      if (X.follow(a, d.path, BALANCE.walkSpeed, dt)) entlasse(a);
    }
  }
  X.DUTIES.schwarz = () => [{ k: 'schwarz' }];   // der Sonderauftrag friert den normalen Ablauf ein – bewegt wird im Takt dieses Moduls
  X.DUTY_END.schwarz = (a, d) => {
    a.carry = null;
    if (a.asleep) { a.asleep = false; if (d.role === 'arrest') { const v = valleyIn(); a.x = v[0]; a.z = v[1]; } }
  };

  // ------------------------------ Schmuggelgänge ---------------------------
  const runOf = id => (M().runs || []).find(r => r.id === id) || null;
  const ent = m => m.a ? Sim.getA(m.a) : m;
  const cost = k => C.waren[k] ? C.waren[k].drueben : 0;
  const glutF = k => { const s = M(), W = C.waren[k]; return clamp(C.preis.max - (s.glut[k] || 0) / W.markt * (C.preis.max - C.preis.min), C.preis.min, C.preis.max); };
  const price = k => C.waren[k] ? Math.max(1, Math.round(C.waren[k].hueben * glutF(k))) : 0;
  const wert = o => { let v = 0; for (const k in o) v += (o[k] || 0) * price(k); return v; };
  const tauschWert = k => C.tausch.waren.includes(k) && RES[k] && BALANCE.prices[k] > 0 ? Math.round(BALANCE.prices[k] * C.tausch.faktor) : 0;
  const tauschWaren = () => C.tausch.waren.filter(k => tauschWert(k) > 0);
  const freeCarriers = () => st().agents.filter(canCarry);
  function resolve(list, n, x, z, skip) {
    if (Array.isArray(list)) return list.map(id => Sim.getA(id)).filter(a => canCarry(a) && !skip.includes(a));
    const out = [], pool = freeCarriers().filter(a => !skip.includes(a)).sort((p, q) => (p.job ? 300 : 0) + dist2(p.x, p.z, x, z) - (q.job ? 300 : 0) - dist2(q.x, q.z, x, z));
    for (let i = 0; i < (n || 0) && i < pool.length; i++) out.push(pool[i]);
    return out;
  }
  function plan(opt) {
    const S = st(), no = why => ({ ok: false, why, run: null });
    if (!on()) return no('Das Modul ist nicht eingeschaltet');
    const s = M(), o = opt || {}, art = o.art || 'gang', h = hub();
    if (!h) return no('Es fehlt eine Kraxenkammer');
    const d = Sim.doorOf(h); let zp, p = null, von = null;
    if (art === 'holen') { von = Sim.getB(o.von); if (!von || !BUILDINGS[von.type].versteck) return no('Dieses Versteck gibt es nicht'); if (!anyW(s.lager[von.id])) return no('Das Depot ist leer'); zp = Sim.doorOf(von); }
    else { p = pathOf(o.pfad); if (!p) return no('Diesen Steig gibt es nicht'); if (!p.known) return no('Der Steig ist noch nicht ausgekundschaftet'); zp = [p.x, p.z]; }
    const tr = resolve(o.traeger, typeof o.traeger === 'number' ? o.traeger : 1, d[0], d[1], []);
    const hn = art === 'gang' ? clamp(o.helfer || 0, 0, s.helfer) : 0;
    if (!tr.length && !hn) return no('Kein Träger frei');
    const bed = Sim.kampf && o.bedeckung ? resolve(o.bedeckung, typeof o.bedeckung === 'number' ? o.bedeckung : 0, d[0], d[1], tr).filter(a => Sim.kampf.eligible(a)) : [];
    const ware = {}, tausch = {}; let taler = 0;
    if (art === 'gang') {
      for (const k of WAREN) { const n = Math.floor((o.ware || {})[k] || 0); if (n > 0) ware[k] = n; }
      if (!anyW(ware)) return no('Keine Ware gewählt');
      if (sumW(ware) > (tr.length + hn) * C.traglast + 1e-6) return no(`Zu schwer: ${tr.length + hn} Träger schaffen ${(tr.length + hn) * C.traglast} Last`);
      let kost = 0, tw = 0; for (const k in ware) kost += ware[k] * cost(k);
      for (const k of tauschWaren()) { const n = Math.min(Math.floor((o.tausch || {})[k] || 0), Math.floor(S.res[k] || 0)); if (n > 0 && tw < kost) { const need = Math.min(n, Math.ceil((kost - tw) / tauschWert(k))); tausch[k] = need; tw += need * tauschWert(k); } }
      taler = Math.max(0, kost - tw);
      if (S.res.taler < taler) return no(`Zu wenig Taler (${taler} gebraucht)`);
    }
    const zielB = o.ziel ? Sim.getB(o.ziel) : null;
    const r = { id: s.runId++, art, st: 'geplant', pfad: p ? p.id : null, von: von ? von.id : 0, ziel: zielB && BUILDINGS[zielB.type].versteck ? zielB.id : 0, ware, zahl: { taler, res: tausch }, kost: 0,
      modus: o.modus === 'durchbrechen' ? 'durchbrechen' : 'schleichen', alarm: o.alarm === 'halten' ? 'halten' : 'abwerfen', um: typeof o.um === 'number' ? o.um : null,
      zp, hp: d, m: [], bed: bed.map(a => a.id), tr: tr.map(a => a.id), hn, t: 0, tag: S.day, al: 0, lost: {} };
    s.runs.push(r);
    return { ok: true, why: '', run: r };
  }
  function go(id) {
    const S = st(), s = M(), r = runOf(id); if (!r || r.st !== 'geplant') return null;
    const tr = r.tr.map(q => Sim.getA(q)).filter(canCarry);
    if (!tr.length && !r.hn) { cancel(r); return null; }
    if (r.art === 'gang') {
      if (S.res.taler < r.zahl.taler || Object.keys(r.zahl.res).some(k => (S.res[k] || 0) < r.zahl.res[k]) || sumW(r.ware) > (tr.length + r.hn) * C.traglast + 1e-6) { cancel(r); return null; }
      S.res.taler -= r.zahl.taler; for (const k in r.zahl.res) S.res[k] -= r.zahl.res[k];
      r.kost = r.zahl.taler + Object.keys(r.zahl.res).reduce((n, k) => n + r.zahl.res[k] * (BALANCE.prices[k] || 0), 0);
    }
    for (const a of tr) { beauftrage(a, { role: r.art === 'lock' ? 'lock' : 'traeger', run: r.id }); r.m.push({ a: a.id, st: 'ok', last: {}, pi: 0 }); }
    for (let i = 0; i < r.hn; i++) r.m.push({ a: 0, st: 'ok', last: {}, pi: 0, x: r.hp[0] + 1 + i, z: r.hp[1] + 1.5, hd: 0, anim: 'idle', name: pick(NAMES.knecht) + ' aus dem Tal', v: Math.floor(rnd() * 1e6), id: S.nextId++ });
    if (Sim.kampf) { const ok = []; for (const q of r.bed) { const a = Sim.getA(q); if (a && Sim.kampf.muster(a.id)) ok.push(q); } r.bed = ok; } else r.bed = [];
    delete r.tr; r.st = 'sammeln'; r.t = 0;
    if (r.art === 'gang') { s.heuteGang++; stat('gaenge'); let heat = 0, n = 0; for (const k in r.ware) { heat += r.ware[k] * C.waren[k].heiss; n += r.ware[k]; } addV(C.v.gang * (0.6 + 0.4 * heat / Math.max(1, n)), 'gang'); }
    Bus.emit('schmuggel:run', r);
    return r;
  }
  function send(opt) { const p = plan(opt); return p.ok ? go(p.run.id) : null; }
  function cancel(r) { const s = M(), i = s.runs.indexOf(r); if (i >= 0) s.runs.splice(i, 1); }
  const active = r => r.m.filter(m => m.st === 'ok' || m.st === 'frei');
  function leg(r, to) {
    const act = active(r), e0 = act.length ? ent(act[0]) : null, t = to === 'hin' ? r.zp : zielDoor(r);
    r.st = to; r.t = 0; r.path = e0 ? Sim.findPath(e0.x, e0.z, t[0], t[1]) : [t];
    act.forEach((m, i) => { const e = ent(m); m.path = null; m.da = false; m.wt = i * 1.3; m.hid = false; e.pi = 0; if (m.a) e.asleep = false; m.hot = to === 'her' && anyW(m.last); });
  }
  function zielDoor(r) { const b = r.ziel && Sim.getB(r.ziel); if (b && b.prog >= 1) return Sim.doorOf(b); const h = hub(); return h ? Sim.doorOf(h) : r.hp; }
  function verlust(r, m) { for (const k in m.last) if (m.last[k] > 0) r.lost[k] = (r.lost[k] || 0) + m.last[k]; m.last = {}; m.hot = false; }
  function stepRun(r, dt, S) {
    if (r.st === 'geplant') { if (r.um !== null && (S.clock - r.um + 24) % 24 < 1) go(r.id); return; }
    // Wer nicht mehr dabei ist (gestorben, krank geworden, aufgeboten …), fällt aus – seine Last ist verloren
    for (const m of r.m) if (m.a && (m.st === 'ok' || m.st === 'frei')) { const a = Sim.getA(m.a); if (!a || !a.duty || a.duty.k !== 'schwarz' || a.duty.run !== r.id) { verlust(r, m); m.st = 'weg'; } }
    const act = active(r);
    if (!act.length) { endRun(r, 'verloren'); return; }
    bedeckung(r, dt, S);
    if (r.al && S.t - r.al > 40 && !S.zoll.some(z => z.st === 'jagd' && z.tgt && z.tgt.r === r.id)) r.al = 0;   // die Gefahr ist vorüber
    const run = !!r.al, base = BALANCE.walkSpeed * (0.85 + S.workSpeed * 0.15);
    switch (r.st) {
      case 'sammeln': {
        let all = true; r.t += dt;
        for (const m of act) {
          const e = ent(m); if (m.da) { e.anim = 'idle'; continue; }
          if (!m.path) { m.path = Sim.findPath(e.x, e.z, r.hp[0] + (rnd() - 0.5) * 2, r.hp[1] + rnd() * 1.5); e.pi = 0; }
          e.anim = 'walk'; if (m.a) e.status = 'Holt die Kraxe aus der Kammer';
          if (X.follow(e, m.path, base, dt)) m.da = true; else all = false;
        }
        if (all || r.t > C.sammelZeit) { for (const m of act) if (!m.da) { const e = ent(m); e.x = r.hp[0]; e.z = r.hp[1]; } leg(r, 'hin'); }
        return;
      }
      case 'hin': case 'her': {
        let all = true;
        for (const m of act) {
          const e = ent(m);
          if (m.a) { e.carry = 'kraxe'; e.duty.hot = !!m.hot; e.status = m.held ? 'Wird von der Streife gefilzt' : r.st === 'hin' ? (r.art === 'holen' ? 'Steigt zum Depot' : r.art === 'lock' ? 'Spielt den Lockvogel' : 'Steigt zur Grenze auf') : m.st === 'frei' ? 'Läuft, was die Füße hergeben' : 'Trägt Ware von drüben heim'; }
          if (m.da) { e.anim = 'idle'; continue; }
          all = false;
          if (m.held) { e.anim = 'idle'; continue; }
          if (m.wt > 0) { m.wt -= dt; e.anim = 'idle'; continue; }
          e.anim = m.a ? 'carry' : 'walk';
          const v = m.st === 'frei' ? base * 1.3 : run ? base * 1.12 : base * (anyW(m.last) ? C.lastTempo : 1);
          if (X.follow(e, r.path, v, dt)) { m.da = true; if (r.st === 'her') ablegen(r, m); }
        }
        if (!all) return;
        if (r.st === 'her') { endRun(r, 'heim'); return; }
        if (r.art === 'holen') { laden(r); leg(r, 'her'); return; }
        if (r.art === 'lock') { r.st = 'warten'; r.t = C.lockZeit; for (const m of act) m.da = false; return; }
        unfall(r);
        r.st = 'drueben'; r.t = C.drueben * (0.8 + 0.4 * rnd());
        for (const m of active(r)) { const e = ent(m); m.hid = true; if (m.a) { e.asleep = true; e.anim = 'idle'; e.status = 'Ist drüben beim Einkaufen'; } }
        return;
      }
      case 'warten':
        r.t -= dt; for (const m of act) { const e = ent(m); e.anim = 'idle'; if (m.a) e.status = m.held ? 'Wird von der Streife gefilzt' : 'Treibt sich auffällig am Steig herum'; }
        if (r.t <= 0 && !act.some(m => m.held)) leg(r, 'her');
        return;
      case 'drueben':
        r.t -= dt; if (r.t > 0) return;
        if (!r.leer) einkauf(r);
        leg(r, 'her'); unfall(r);
        Bus.emit('schmuggel:signal', 'kauz', r.zp[0], r.zp[1]);
        return;
    }
  }
  function einkauf(r) {   // die bestellte Ware auf die Kraxen verteilen
    const act = active(r); let i = 0;
    for (const k of Object.keys(r.ware)) for (let n = r.ware[k]; n > 0; n--) {
      let tries = 0; while (tries < act.length && sumW(act[i % act.length].last) + C.waren[k].last > C.traglast + 1e-6) { i++; tries++; }
      if (tries >= act.length) { r.lost[k] = (r.lost[k] || 0) + n; break; }   // zu wenige Träger übrig: der Rest bleibt drüben
      const m = act[i % act.length]; m.last[k] = (m.last[k] || 0) + 1;
    }
  }
  function laden(r) {
    const s = M(), w = s.lager[r.von] || {};
    for (const m of active(r)) for (const k of Object.keys(w)) while (w[k] > 0 && sumW(m.last) + C.waren[k].last <= C.traglast + 1e-6) { w[k]--; m.last[k] = (m.last[k] || 0) + 1; }
  }
  function ablegen(r, m) {
    const S = st(), s = M(), b = r.ziel && Sim.getB(r.ziel), v = b && b.prog >= 1 ? BUILDINGS[b.type].versteck : null;
    r.heim = r.heim || {};
    for (const k in m.last) {
      let n = m.last[k]; if (!(n > 0)) continue;
      r.heim[k] = (r.heim[k] || 0) + n;
      if (v) { const w = s.lager[b.id] || (s.lager[b.id] = {}), fit = Math.min(n, Math.floor((v.cap - sumW(w) + 1e-6) / C.waren[k].last)); if (fit > 0) { w[k] = (w[k] || 0) + fit; n -= fit; } }
      if (n > 0) { S.res[k] = (S.res[k] || 0) + n; if (v && !s.warn.voll) { s.warn.voll = 1; toast('Das Versteck ist voll – der Rest liegt offen im Vorrat.', 'warn'); } }
    }
    m.last = {}; m.hot = false; if (m.a) { const a = Sim.getA(m.a); if (a) a.carry = null; }
  }
  function unfall(r) {   // Gefahr am Berg: nachts, bei Schlechtwetter und Neumond wächst sie
    const act = active(r); if (!act.length || rnd() > bergRisiko()) return;
    const m = pick(act), e = ent(m);
    if (anyW(m.last)) verlust(r, m);
    if (m.a) { if (Sim.kampf && Sim.kampf.hpOf(e) * BALANCE.kampf.hpAgent > C.berg.schaden + 10) Sim.kampf.hurtAgent(e, C.berg.schaden, 'absturz'); toast(`${e.name} ist am Steig gestürzt – die Kraxe liegt in der Schlucht.`, 'warn'); }
    stat('unfaelle');
  }
  // Bewaffnete Bedeckung: Wehrleute des Kampfmoduls, die der Partie folgen (am Übergang warten sie herüben)
  const escorts = r => r.bed.map(id => Sim.getA(id)).filter(a => a && Sim.kampf && Sim.kampf.isWehr(a));
  function bedeckung(r, dt, S) {
    if (!r.bed.length || !Sim.kampf) return;
    r.bt = (r.bt || 0) - dt; if (r.bt > 0) return; r.bt = 1;
    const bed = escorts(r); r.bed = bed.map(a => a.id);
    if (!bed.length || S.foes.length || (r.st !== 'hin' && r.st !== 'her' && r.st !== 'sammeln')) return;
    const lead = active(r)[0], e = lead && ent(lead); if (!e) return;
    const far = bed.filter(a => dist2(a.x, a.z, e.x, e.z) > 7);
    if (far.length) Sim.kampf.order(far.map(a => a.id), { move: [e.x - Math.sin(e.hd || 0) * 3, e.z - Math.cos(e.hd || 0) * 3] });
  }
  function endRun(r, how) {
    const S = st(), s = M();
    for (const m of r.m) { if (!m.a || (m.st !== 'ok' && m.st !== 'frei')) continue; const a = Sim.getA(m.a); if (a && a.duty && a.duty.k === 'schwarz' && a.duty.run === r.id) entlasse(a, 'Ist vom Gang zurück'); }
    if (Sim.kampf) for (const a of escorts(r)) Sim.kampf.dismiss(a.id);
    cancel(r);
    if (how === 'aus' || how === 'abbruch') return;
    const heim = r.heim || {}, got = anyW(heim);
    let ertrag = 0;
    if (r.art === 'gang') {
      const w = wert(heim); let lohn = 0;
      const hl = r.m.filter(m => !m.a).length; if (hl && got) { lohn = Math.min(Math.floor(S.res.taler), Math.round(w * C.bande.lohn * hl / r.m.length)); S.res.taler -= lohn; }
      ertrag = w - r.kost - lohn; stat('gewinn', -r.kost - lohn);
      for (const k in heim) stat('ware.' + k, heim[k]);
      if (got) { s.ruf = clamp(s.ruf + C.bande.rufGang, 0, 100); addV(C.v.heim, 'heim'); stat('heimgebracht'); }
    }
    const e = { id: r.id, art: r.art, tag: S.day, pfad: r.pfad, heim, lost: r.lost, ertrag, aus: how === 'heim' && (got || r.art !== 'gang') ? 'heim' : how === 'heim' ? 'leer' : 'verloren' };
    s.log.unshift(e); if (s.log.length > 8) s.log.pop();
    if (e.aus === 'verloren') { Bus.emit('schmuggel:lost', r); if (r.art === 'gang') toast('Der Gang ist gescheitert – niemand ist mit Ware heimgekommen.', 'warn'); }
    else {
      Bus.emit('schmuggel:home', r, ertrag);
      if (r.art === 'gang') toast(got ? `Die Träger sind zurück: ${wlist(heim)}${r.ziel ? ' – im Versteck verstaut' : ' – liegt offen im Vorrat'}.` : 'Die Träger sind mit leeren Kraxen zurück.', got ? 'good' : undefined);
      Bus.emit('schmuggel:signal', 'pfiff', r.hp[0], r.hp[1]);
    }
  }
  function abort(id) {
    const S = st(), r = runOf(id); if (!r) return false;
    const refund = () => { if (r.kost || r.zahl.taler) { S.res.taler += r.zahl.taler; for (const k in r.zahl.res) S.res[k] = (S.res[k] || 0) + r.zahl.res[k]; r.kost = 0; r.zahl = { taler: 0, res: {} }; } };
    if (r.st === 'geplant') { cancel(r); return true; }
    if (r.st === 'sammeln') { refund(); endRun(r, 'abbruch'); return true; }
    if (r.st === 'hin' || r.st === 'warten') { refund(); r.leer = true; leg(r, 'her'); return true; }
    if (r.st === 'drueben' && !r.leer) { refund(); r.leer = true; r.t = Math.min(r.t, 5); return true; }
    return false;
  }
  function order(id, o) {
    const r = runOf(id); if (!r || !o) return false;
    if (o.alarm === 'abwerfen' || o.alarm === 'halten') r.alarm = o.alarm;
    if (o.modus === 'schleichen' || o.modus === 'durchbrechen') r.modus = o.modus;
    if (o.abwerfen) abwurf(r, null);
    return true;
  }
  function fetch(von, opt) { return send(Object.assign({}, opt, { art: 'holen', von })); }
  function decoy(pfadId, agentId) { return send({ art: 'lock', pfad: pfadId, traeger: agentId ? [agentId] : 1 }); }

  // ------------------------------ Begegnungen ------------------------------
  function abwurf(r, z) {
    const s = M(); let any = false, x = 0, zz = 0;
    for (const m of active(r)) {
      if (!anyW(m.last)) continue;
      const e = ent(m); if (!e) continue; x = e.x; zz = e.z; any = true;
      for (const k in m.last) if (m.last[k] > 0) { r.lost[k] = (r.lost[k] || 0) + m.last[k]; if (z) s.asservat[k] = (s.asservat[k] || 0) + m.last[k]; stat('abgeworfen', m.last[k]); }
      m.last = {}; m.hot = false; m.st = 'frei'; if (m.a) e.duty.hot = false;
    }
    if (!any) return false;
    Bus.emit('schmuggel:drop', r);
    if (z) { addV(C.v.abwurf, 'abwurf'); const l = leaderOf(z.gr); if (l) { l.st = 'sichern'; l.sx = x; l.sz = zz; l.t = C.zoll.sichern; l.path = null; } }
    toast(z ? 'Die Träger haben die Kraxen abgeworfen und sind gelaufen – die Ware ist verloren, die Leute kommen davon.' : 'Die Träger werfen die Ware ab.', 'warn');
    return true;
  }
  function alarmRun(r, z) {
    const S = st(); if (r.al) return; r.al = S.t;
    Bus.emit('schmuggel:alarm', r, z); Bus.emit('schmuggel:signal', 'halt', z.x, z.z);
    const bed = escorts(r);
    if (r.modus === 'durchbrechen' && bed.length) {   // die Bedeckung nimmt den Kampf auf, die Träger gehen mit der Ware weiter
      toast('„Halt! Zollwache!“ – die Bedeckung legt an, die Träger drücken durch.', 'warn');
      const foes = engage(z.gr, 'durchbruch');
      if (foes.length) Sim.kampf.order(bed.map(a => a.id), { attack: foes[0].id });
      return;
    }
    if (r.alarm === 'abwerfen') { abwurf(r, z); return; }
    toast('„Halt! Zollwache!“ – die Träger rennen mit der Ware. Die Streife ist ihnen auf den Fersen!', 'warn');
    const l = leaderOf(z.gr); if (l) { l.st = 'jagd'; l.tgt = { r: r.id }; l.path = null; l.lost = 0; l.ruf = 0; }
  }
  // Gestellt: Ware beschlagnahmt, Strafe, Arrest – die Stelle des Bewohners bleibt erhalten
  function stelle(r, m, z) {
    const S = st(), s = M(), e = ent(m), ware = Object.assign({}, m.last), w = wert(ware);
    if (!e) { m.st = 'weg'; return; }
    for (const k in ware) if (ware[k] > 0) { s.asservat[k] = (s.asservat[k] || 0) + ware[k]; r.lost[k] = (r.lost[k] || 0) + ware[k]; }
    const strafe = Math.min(Math.floor(S.res.taler), Math.round((C.strafe.fix + w * C.strafe.wert) * zf()));
    S.res.taler -= strafe; m.last = {}; m.hot = false; m.st = 'fest';
    addV(C.v.erwischt, 'erwischt'); s.ruf = clamp(s.ruf - C.bande.rufErwischt, 0, 100); stat('erwischt');
    if (m.a && e) {
      const tage = C.arrest[0] + Math.floor(rnd() * (C.arrest[1] - C.arrest[0] + 1)), v = valleyIn();
      e.duty = { k: 'schwarz', role: 'arrest', bis: S.day + tage }; e.carry = null; e.asleep = true; e.plan = []; e.x = v[0]; e.z = v[1]; e.anim = 'idle';
      toast(`${e.name} ist gestellt worden: ${anyW(ware) ? wlist(ware) + ' beschlagnahmt, ' : ''}${strafe} Taler Strafe, ${tage} Tage Arrest im Tal.`, 'warn');
    } else { s.helfer = Math.max(0, s.helfer - 1); toast(`Einen der Talleute hat die Streife gestellt${anyW(ware) ? ' – ' + wlist(ware) + ' beschlagnahmt' : ''}, ${strafe} Taler Strafe.`, 'warn'); }
    Bus.emit('schmuggel:caught', m.a ? e : m, r, { ware, strafe });
    if (z && !r.m.some(q => q.st === 'ok' && q.hot)) { const l = leaderOf(z.gr); if (l) resume(l); }
  }
  // Wer sieht wen? (alle 0,3 s)
  function schau(S) {
    const s = M();
    for (const r of s.runs) {
      if (r.st !== 'hin' && r.st !== 'her' && r.st !== 'warten') continue;
      for (let i = 0; i < r.m.length; i++) {
        const m = r.m[i]; if ((m.st !== 'ok' && m.st !== 'frei') || m.hid) continue;
        const e = ent(m); if (!e) continue;
        if (m.hot && !r.zeuge) {   // Zeugen: Wanderer und der Händler sehen die vollen Kraxen
          const t = S.trader, g = (S.guests || []).some(q => !q.asleep && !q.inside && q.state !== 'away' && dist2(q.x, q.z, e.x, e.z) < 14);
          if (g || (t && dist2(t.x, t.z, e.x, e.z) < 18)) { r.zeuge = true; addV(C.v.zeuge, 'zeuge'); }
        }
        for (const z of S.zoll) {
          if (z.st === 'such' || !sees(z, e.x, e.z, m.st === 'frei')) continue;
          if (m.hot) { if (!r.al) alarmRun(r, z); }
          else if (r.art === 'lock' && !m.kontr) { const l = leaderOf(z.gr); if (l && (l.st === 'geh' || l.st === 'schau')) { l.st = 'kontrolle'; l.tgt = { r: r.id, i }; l.t = C.zoll.kontrolle; l.path = null; addV(1, 'lockvogel'); } }
          else if (!r.gesehen && r.st === 'hin' && r.art === 'gang') { r.gesehen = true; addV(C.v.gesehen, 'gesehen'); }
          break;
        }
      }
    }
  }
  function distract(art) {
    const S = st(), s = M(), A = C.ablenkung[art]; if (!on() || !A || s.ablenkT > S.t) return false;
    if (!Object.keys(A.cost).every(k => (S.res[k] || 0) >= A.cost[k])) return false;
    for (const k in A.cost) S.res[k] -= A.cost[k];
    s.ablenkT = S.t + A.dauer * 3;
    const alm = Sim.depot(0, 0), ax = alm ? alm.x : 0, az = alm ? alm.z : 0;
    for (const z of S.zoll) if (!z.lead && (z.st === 'geh' || z.st === 'schau') && !(s.razzia && s.razzia.gr === z.gr)) {
      const d = dist2(z.x, z.z, ax, az) || 1, k = Math.max(0, 1 - 45 / d);   // bis auf Rufweite an die Alm heran
      z.st = 'neugier'; z.sx = z.x + (ax - z.x) * k; z.sz = z.z + (az - z.z) * k; z.t = A.dauer; z.path = null;
    }
    if (art === 'fest') S.festBoost = Math.min(60, (S.festBoost || 0) + 10);
    addV(C.v.laerm, 'laerm');
    toast(`${A.name}: Der Lärm zieht die Streifen an – eine Weile schaut keiner auf die Steige.`, 'good');
    return true;
  }

  // -------------------------------- Verstecke ------------------------------
  const isStash = b => !!b && !!BUILDINGS[b.type] && !!BUILDINGS[b.type].versteck;
  // „fern“: Depots am Steig (und alles außerhalb der Almen) – dorthin kommt Ware nur auf der Kraxe, und keine Hausdurchsuchung reicht so weit
  const fern = b => { const S = st(); return !!BUILDINGS[b.type].depot || !S.buildings.some(q => q.prog >= 1 && (BUILDINGS[q.type].almCenter || q.type === 'almhaus') && dist2(q.x, q.z, b.x, b.z) < C.razzia.radius); };
  function stash(id) {
    const b = Sim.getB(id); if (!isStash(b)) return null;
    const s = M(), d = BUILDINGS[b.type], w = s.lager[b.id] || {}, h = b.host && Sim.getB(b.host);
    return { id: b.id, type: b.type, name: d.name, wo: h ? Sim.prop(h, 'name') : d.depot ? 'am Steig' : 'auf der Alm', cap: d.versteck.cap, used: sumW(w), ware: Object.assign({}, w), guete: d.versteck.guete, fern: fern(b), fertig: b.prog >= 1, x: b.x, z: b.z };
  }
  const stashes = () => on() ? st().buildings.filter(isStash).map(b => stash(b.id)) : [];
  function hide(id, k, n) {
    const S = st(), s = M(), b = Sim.getB(id); if (!on() || !isStash(b) || b.prog < 1 || !C.waren[k] || fern(b)) return 0;
    const w = s.lager[b.id] || (s.lager[b.id] = {}), room = Math.floor((BUILDINGS[b.type].versteck.cap - sumW(w) + 1e-6) / C.waren[k].last);
    n = Math.min(Math.floor(n), Math.floor(S.res[k] || 0), room); if (!(n > 0)) return 0;
    S.res[k] -= n; w[k] = (w[k] || 0) + n; return n;
  }
  function take(id, k, n) {
    const S = st(), s = M(), b = Sim.getB(id); if (!on() || !isStash(b) || fern(b)) return 0;
    const w = s.lager[b.id] || {}; n = Math.min(Math.floor(n), w[k] || 0); if (!(n > 0)) return 0;
    w[k] -= n; S.res[k] = (S.res[k] || 0) + n; return n;
  }
  // Einbau-Versteck (doppelter Boden, Hohlraum im Keller): braucht keinen Einbauplatz des Hauses
  function stashOptions(host) {
    const S = st(); if (!on() || !host || host.prog < 1 || host.host) return [];
    return BAUTEN.filter(t => BUILDINGS[t].innen && BUILDINGS[t].annexOf.includes(host.type)).map(t => {
      const has = S.buildings.some(b => b.host === host.id && isStash(b)), ok = !has && Sim.canAfford(t);
      return { type: t, ok, why: has ? 'Hier gibt es schon ein Versteck' : ok ? '' : 'Zu wenig Baumaterial' };
    });
  }
  function buildStash(type, hostId) {
    const S = st(), h = Sim.getB(hostId), o = stashOptions(h).find(q => q.type === type); if (!o || !o.ok) return null;
    const def = BUILDINGS[type]; for (const k in def.cost) S.res[k] -= def.cost[k];
    const b = { id: S.nextId++, type, x: h.x, z: h.z, rot: h.rot, prog: 0, worker: null, host: h.id };
    S.buildings.push(b); Bus.emit('building:add', b);
    return b;
  }
  // Felsnische am Steig: ein Platz ein Stück herüben vom Übergang (außerhalb des Einzugsgebiets der Alm)
  function dig(pfadId) {
    const S = st(), p = on() && pathOf(pfadId), t = 'versteck_nische'; if (!p || !p.known || !Sim.canAfford(t)) return null;
    if (S.buildings.some(b => b.type === t && dist2(b.x, b.z, p.x, p.z) < 40)) return null;
    // am liebsten ein Fleck ohne Bäume (zwischen Felsen); steht dort überall Wald, weicht ein Baum der Nische
    let spot = null;
    for (const d of [16, 20, 13, 24, 28, 32, 36]) for (const da of [0, 0.06, -0.06, 0.12, -0.12, 0.2, -0.2]) {
      if (spot && !spot[2]) break;
      const r = Math.hypot(p.x, p.z) - d, q = ring(p.a + da, r), x = Math.round(q[0]), z = Math.round(q[1]), c = Sim.canPlace(t, x, z, 0, { ignoreAlm: true });
      if (c.ok && (!spot || !c.trees)) spot = [x, z, !!c.trees];
    }
    if (!spot) return null;
    for (const k in BUILDINGS[t].cost) S.res[k] -= BUILDINGS[t].cost[k];
    return Sim.place(t, spot[0], spot[1], 0, { free: true, instant: spot[2] });
  }
  Sim.hooks.demolish.push((b, destroyed) => {
    const S = st(), s = S.schmuggel; if (!s || !s.on || !isStash(b)) return;
    const w = s.lager[b.id]; delete s.lager[b.id];
    if (w && !destroyed && !fern(b)) for (const k in w) S.res[k] = (S.res[k] || 0) + w[k];   // beim Abriss kommt die Ware (offen) in den Vorrat
  });
  Sim.hooks.canPlace.push((type, x, z) => {
    if (!on()) return undefined;
    const g = grenze(); return dist2(x, z, g.post[0], g.post[1]) < 9 ? 'Hier steht der Grenzposten' : undefined;
  });

  // --------------------------------- Razzia --------------------------------
  function nimm(k, n, wo, rz) { rz.fund[k] = (rz.fund[k] || 0) + n; const s = M(); s.asservat[k] = (s.asservat[k] || 0) + n; Bus.emit('schmuggel:found', k, wo); }
  // Durchsucht ein Gebäude: offene Ware (im Lager der Alm) wird sicher gefunden, Verstecke nur mit q × (1 − Güte)
  function durchsuche(b, q, rz) {
    const S = st(), s = M(), d = BUILDINGS[b.type];
    if (d.almCenter || b.type === 'almhaus' || b.type === 'kraxenkammer') for (const k of WAREN) { const v = Math.floor(S.res[k] || 0); if (v > 0) { S.res[k] -= v; nimm(k, v, b, rz); } }
    for (const sb of S.buildings) {
      if (!isStash(sb) || sb.prog < 1) continue;
      const h = sb.host && Sim.getB(sb.host);
      if (sb.id !== b.id && sb.host !== b.id && !(h && h.host === b.id)) continue;
      const w = s.lager[sb.id]; if (!w || !anyW(w)) continue;
      if (rz.blind && rz.tip !== sb.id) continue;   // falsche Fährte / hingehalten: Sie klopfen keine Böden ab – nur Offenes (und das verratene Versteck) fällt ihnen in die Hand
      const p = rz.tip === sb.id ? 1 : clamp(q * (1 - BUILDINGS[sb.type].versteck.guete), 0.02, 0.95);
      if (rnd() >= p) continue;
      for (const k in w) if (w[k] > 0) nimm(k, w[k], sb, rz);
      s.lager[sb.id] = {};
    }
  }
  function razziaListe(rz) {
    const S = st(), alm = Sim.depot(0, 0) || S.buildings[0], out = [];
    for (const b of S.buildings) {
      const d = BUILDINGS[b.type]; if (b.host || b.prog < 1 || d.open || d.wall || d.gate || b === alm) continue;
      if (fern(b) && !(rz.streng && isStash(b)) && rz.tip !== b.id) continue;
      out.push(b);
    }
    const wgt = b => dist2(b.x, b.z, alm.x, alm.z) * (isStash(b) || S.buildings.some(x => x.host === b.id && isStash(x)) ? 0.5 : 1);   // wo etwas zu holen sein könnte, schauen sie eher nach
    out.sort((p, q) => wgt(p) - wgt(q));
    return (alm ? [alm] : []).concat(out.slice(0, C.razzia.max - 1));
  }
  function razziaEnde(rz) {
    const S = st(), s = M(), found = anyW(rz.fund);
    rz.st = 'ab'; s.razzien++;
    if (found) {
      rz.strafe = Math.min(Math.floor(S.res.taler), Math.round((C.razzia.strafe + wert(rz.fund) * C.strafe.wert) * (rz.streng ? 2 : 1) * zf()));
      S.res.taler -= rz.strafe; s.vorstrafen++; addV(C.v.fund, 'fund'); stat('funde');
      toast(`Hausdurchsuchung: ${wlist(rz.fund)} gefunden und beschlagnahmt – ${rz.strafe} Taler Strafe.${s.vorstrafen >= C.almrecht - 1 && s.almrecht ? ' Beim nächsten Mal ist das Almrecht dahin!' : ''}`, 'warn');
      if (s.vorstrafen >= C.almrecht && s.almrecht) { s.almrecht = false; Bus.emit('schmuggel:almrecht', s.vorstrafen); toast('Der Bezirkshauptmann hat genug: Das Almrecht ist verwirkt.', 'warn'); }
    } else { addV(-C.v.sauber, 'sauber'); stat('razzien'); toast('Die Finanzer haben alles durchwühlt und nichts gefunden. Sie ziehen mit langen Gesichtern ab.', 'good'); }
    Bus.emit('schmuggel:raidEnd', rz, found);
    return found;
  }
  function raid(opt) {
    const S = st(), s = M(), o = opt || {};
    if (on() && s.razzia && s.razzia.st !== 'ab' && !o.sofort && o.blind) { s.razzia.blind = true; return s.razzia; }   // ('ab': schon vorbei, der Trupp steigt nur noch ab)
    if (!on() || (s.razzia && !o.sofort)) return null;
    const rz = { st: 'warn', t: o.warn || 0, streng: !!o.streng, q: (o.streng ? C.razzia.streng : C.razzia.q) * (o.q || 1), tip: o.tip || 0, fund: {}, strafe: 0, gr: 0 };
    if (o.blind) rz.blind = true;
    if (o.sofort) { for (const b of razziaListe(rz)) durchsuche(b, rz.q, rz); razziaEnde(rz); return rz; }
    s.razzia = rz;
    if (rz.t > 0 && S.mode !== 'menu') toast('Der Briefträger hat es gezwitschert: Die Zollwache kommt zur Hausdurchsuchung herauf. Schaff die Ware in die Verstecke!', 'warn');
    Bus.emit('schmuggel:raid', rz);
    if (rz.t <= 0) razziaStart(rz);
    return rz;
  }
  function razziaStart(rz) {
    const S = st(), list = razziaListe(rz), wp = list.map(b => { const d = Sim.doorOf(b); return [d[0], d[1], 'haus', b.id]; });
    wp.push([Terrain.pathX(X.VALLEY.z), X.VALLEY.z, 'tal']);
    const n = Math.round((C.razzia.n + (rz.streng ? 2 : 0)) * Math.max(0.7, zf())), g = group(n, Terrain.pathX(X.VALLEY.z), X.VALLEY.z, wp, { rz: true });
    if (wp.length > 1) { g[0].path = X.trailFromValley(wp[0][0], wp[0][1]); g[0].pi = 0; }
    rz.gr = g[0].gr; rz.st = 'kommt';
    if (S.mode !== 'menu') toast('Die Zollwache steigt den Saumweg herauf – Hausdurchsuchung!', 'warn');
    Bus.emit('schmuggel:signal', 'halt', g[0].x, g[0].z);
  }
  function stall() {   // hinhalten: eine angekündigte Razzia um einen halben Tag verschieben (einmal je Razzia)
    const S = st(), s = M(), rz = s.razzia; if (!on() || !rz || rz.st !== 'warn' || rz.hin) return false;
    rz.hin = true; rz.t += BALANCE.dayLength / 2;
    toast('Ein Krug Schnaps, viel Gerede: Der Zöllner lässt sich hinhalten – die Durchsuchung verschiebt sich.', 'good');
    return true;
  }

  // ------------------------------ Hehler und Markt -------------------------
  function fence() {
    const S = st(), s = M(); if (!on()) return { da: false, wo: null, preise: {} };
    const t = S.trader, mit = C.hehler.mitHaendler && t && t.state === 'waiting' && s.stufe < 3 && s.hehler.sperre <= S.day, treff = s.hehler.da > S.t;
    const preise = {}; for (const k of WAREN) preise[k] = price(k);
    const p = treffpunkt();
    return { da: !!(mit || treff), wo: treff ? 'treff' : mit ? 'haendler' : null, x: treff ? p[0] : t ? t.x : 0, z: treff ? p[1] : t ? t.z : 0, bis: s.hehler.da, preise, next: s.hehler.next, sperre: s.hehler.sperre > S.day };
  }
  function treffpunkt() { const k = X.nearestB('kapelle', 0, 0); if (k) { const d = Sim.doorOf(k); return [d[0] + 3, d[1] + 2]; } const h = homeDoor(); return [h[0] - 12, h[1] + 8]; }
  function fenceCome(sek) { const S = st(), s = M(); if (!on()) return false; s.hehler.da = S.t + (sek || C.hehler.treff); Bus.emit('schmuggel:fence', true); Bus.emit('schmuggel:signal', 'kauz', treffpunkt()[0], treffpunkt()[1]); return true; }
  const vorrat = k => { const S = st(), s = M(); let n = Math.floor(S.res[k] || 0); for (const id in s.lager) { const b = Sim.getB(+id); if (b && !fern(b)) n += s.lager[id][k] || 0; } return n; };
  function entnimm(k, n) {   // erst offene Ware, dann aus den Verstecken auf der Alm
    const S = st(), s = M(); let left = n;
    const o = Math.min(left, Math.floor(S.res[k] || 0)); S.res[k] -= o; left -= o;
    for (const id in s.lager) { if (left <= 0) break; const b = Sim.getB(+id); if (!b || fern(b)) continue; const q = Math.min(left, s.lager[id][k] || 0); if (q > 0) { s.lager[id][k] -= q; left -= q; } }
    return n - left;
  }
  function sellFence(k, n) {
    const S = st(), s = M(); if (!on() || !C.waren[k] || !fence().da) return 0;
    n = Math.min(Math.floor(n), vorrat(k)); if (!(n > 0)) return 0;
    let sum = 0, sold = 0;
    for (let i = 0; i < n; i++) { if (!entnimm(k, 1)) break; sum += price(k); s.glut[k] = (s.glut[k] || 0) + 1; sold++; }   // jedes Stück drückt den Preis des nächsten
    S.res.taler += sum; s.heuteHandel += sum;
    stat('verkauft.' + k, sold); stat('gewinn', sum); Sim.addStat('earned', sum);
    addV(sum * C.v.verkauf * C.waren[k].heiss, 'verkauf');
    Bus.emit('sold', k, sold);
    return sold;
  }
  // Gasthaus: Kaffee und Tabak gehen unter der Hand an die Gäste – besser bezahlt als beim Hehler, aber es sieht jemand hin
  Bus.on('guest:paid', (g, n, what) => {
    if (!on() || what !== 'bewirtung' || !g) return;
    const S = st(), s = M(), opts = ['kaffee', 'tabak'].filter(k => s.haus[k] && S.res[k] >= 1);
    if (!opts.length || rnd() > C.gast.anteil) return;
    const k = pick(opts), p = C.gast.preis[k];
    S.res[k] -= 1; S.res.taler += p; stat('verkauft.' + k, 1); stat('gewinn', p); stat('gast', 1); Sim.addStat('earned.gaeste', p);
    if (S.inn) Sim.gaeste.kassiere(p, Sim.getB(g.inn));   // über die Budel des Hauses, in dem der Gast sitzt
    if (Sim.gaeste && Sim.gaeste.setReputation) Sim.gaeste.setReputation(Sim.gaeste.reputation() + C.gast.ruf);
    addV(C.v.gast, 'gast');
    if (s.zollgast > S.t) { s.zollgast = 0; addV(C.v.zollgast, 'zollgast'); toast(`Der stille Gast am Ecktisch hat genau zugesehen, wie der ${wname(k)} über die Budel ging – ein Finanzer in Zivil!`, 'warn'); }
  });
  // Eigene Leute: Salz macht die Käserei ergiebiger (jeder achte Laib gerät doppelt), Kaffee hebt morgens die Laune
  Bus.on('produced', (res, n, at) => {
    if (!on() || (res !== 'kaese' && res !== 'speck') || !at || at.id === undefined) return;
    const S = st(), s = M(); if (!s.haus.salz || !(S.res.salz >= 1)) return;
    s.salzN += n; if (s.salzN < C.eigen.salzJe) return;
    s.salzN = 0; S.res.salz -= 1; S.res[res] = (S.res[res] || 0) + 1; Sim.addStat('produced.' + res, 1); stat('salzbonus', 1);
  });
  function setHouse(k, an) { const s = M(); if (!on() || !(k in s.haus)) return false; s.haus[k] = !!an; return true; }

  // ------------------------- Bestechung, doppeltes Spiel -------------------
  function bribe(n) {
    const S = st(), s = M(); if (!on()) return 0;
    n = Math.min(Math.floor(n), Math.floor(S.res.taler)); if (!(n > 0)) return 0;
    S.res.taler -= n; stat('bestochen', n);
    if (rnd() < C.bestechung.pech * zf() * (s.stufe >= 3 ? 0.5 : 1)) { addV(8, 'bestechung'); toast('Der Finanzer steckt das Geld ein – und schreibt den Namen der Alm in sein Büchl. Der war nicht zu kaufen.', 'warn'); return 0; }
    const d = n * C.bestechung.je * (s.stufe >= 3 ? C.bestechung.stationiert : 1) / (1 + s.gier * C.bestechung.gier);
    s.gier++; addV(-d, 'bestechung');
    toast(`${n} Taler wechseln den Besitzer. Der Finanzer schaut eine Weile woandershin.`, 'good');
    return d;
  }
  function informant() {   // als Spitzel Falschmeldungen über andere Banden liefern
    const S = st(), s = M(); if (!on() || s.stufe < 2 || s.spitzelT > S.day) return false;
    s.spitzel++; s.spitzelT = S.day + C.spitzel.pause; addV(-C.spitzel.minus, 'spitzel'); s.ruf = clamp(s.ruf - C.spitzel.ruf, 0, 100);
    if (s.bande && s.bande.st === 'aktiv') s.bande.st = 'gehetzt';
    if (s.spitzel >= C.spitzel.auffliegen) {
      s.spitzel = 0; s.ruf = clamp(s.ruf - 30, 0, 100); s.helfer = 0; s.hehler.sperre = S.day + C.spitzel.sperre;
      toast('Das doppelte Spiel ist aufgeflogen: Im Tal weiß jeder, wer den Finanzern zuträgt. Die Helfer bleiben weg, der Hehler lässt sich nicht mehr blicken.', 'warn');
    } else toast('Die Finanzer jagen nach deinem Tipp anderen hinterher. Lang geht so ein doppeltes Spiel nicht gut.', 'good');
    return true;
  }

  // -------------------------------- Die Bande ------------------------------
  function reichstes() { const s = M(); let best = 0, bv = 0; for (const id in s.lager) { const v = wert(s.lager[id]); if (v > bv) { bv = v; best = +id; } } return best; }
  const EREIGNISSE = {
    helfer(s) { const n = Math.min(C.bande.helferMax, Math.max(s.helfer + 1, Math.floor(s.ruf / C.bande.helferJe))); if (n <= s.helfer) return false; s.helfer = n; toast(`Es hat sich herumgesprochen: ${n === 1 ? 'Ein Bursch' : n + ' Burschen'} aus dem Tal ${n === 1 ? 'will' : 'wollen'} mittragen – gegen einen Anteil.`, 'good'); return true; },
    konkurrenz(s, S) { if (s.bande && s.bande.st !== 'weg') return false; s.bande = { name: pick(C.bande.namen), st: 'aktiv', seit: S.day }; toast(`Fremde Fußspuren am Steig: ${s.bande.name} gehen dieselben Pfade. Das macht die Finanzer hellhörig.`, 'warn'); return true; },
    verraeter(s, S) { if (!s.helfer || s.verrat) return false; s.verrat = { tag: S.day + C.bande.verratFrist }; toast('Einer der Talleute fragt auffällig oft, wo die Ware liegt – und war gestern beim Posten unten gesehen worden …', 'warn'); return true; },
    rache() { return !!raid({ warn: 60, tip: reichstes() }); },
    zollgast(s, S) { if (!S.buildings.some(b => b.type === 'wirtshaus' && Sim.usable(b))) return false; s.zollgast = S.t + BALANCE.dayLength * 0.4; return true; },
    hehler() { return fenceCome(); },
    nebel(s, S) { s.nebel = S.t + 300; return true; },
    streife(s) { const d = s.dienste[0] || { id: 0, order: s.pfade.map(p => p.id) }; return streife(d).length > 0; },
    militaer(s, S) { s.blut = Math.max(s.blut, C.blut.gefecht); s.mil.st = 'trommel'; s.mil.t = S.t; return true; },
  };
  function trigger(id) { if (!on() || !EREIGNISSE[id]) return false; const ok = EREIGNISSE[id](M(), st()); if (ok) Bus.emit('schmuggel:event', id); return !!ok; }
  function rival(wahl) {
    const S = st(), s = M(), b = s.bande; if (!on() || !b || (b.st !== 'aktiv' && b.st !== 'gehetzt')) return false;
    if (wahl === 'verraten') { b.st = 'weg'; b.rache = S.day + 3; addV(-C.bande.verratMinus, 'verrat'); s.ruf = clamp(s.ruf - 15, 0, 100); toast(`Ein Wink an die Finanzer, und ${b.name} sitzen fest. Vergessen wird man dir das im Tal nicht.`, 'good'); return true; }
    if (wahl === 'partner') { if (S.res.taler < C.bande.partner) return false; S.res.taler -= C.bande.partner; b.st = 'partner'; s.ruf = clamp(s.ruf + 10, 0, 100); const p = s.pfade.find(q => !q.known); if (p) { p.known = true; Bus.emit('schmuggel:scouted', p); } toast(`Handschlag am Steig: ${b.name} teilen die Pfade${p ? ' und zeigen dir den ' + p.name : ''}.`, 'good'); return true; }
    return false;
  }
  function dismissHelpers() { const s = M(); if (!on() || !s.helfer) return false; s.helfer = 0; s.ruf = clamp(s.ruf - 5, 0, 100); if (s.verrat) { s.verrat = null; toast('Die Talleute sind heimgeschickt – auch der mit den vielen Fragen.', 'good'); } return true; }

  // ------------------------- Der bewaffnete Weg: Gefechte ------------------
  const hot = a => !!a.duty && a.duty.k === 'schwarz' && !!a.duty.hot;
  function krise(n) {   // Beziehung zur Obrigkeit (Modul krise, falls vorhanden – Schnittstelle defensiv)
    try { const K = Sim.krise; if (!K) return; const f = K.addRelation || K.changeRelation || K.relate || K.beziehungPlus; if (typeof f === 'function') f.call(K, -n, 'zollwache'); } catch (e) { /* fremdes Modul: nie daran scheitern */ }
  }
  function blutPlus(n, why) {
    const S = st(), s = M(); if (!s.on || !(n > 0)) return;
    s.blut += n; s.blutTag = S.day;
    if (s.mil.st === 'ruhe' && S.day >= s.mil.ruheBis) milWarnung();
  }
  function milWarnung() {
    const S = st(), s = M(), m = s.mil;
    m.st = 'frist'; m.t = S.t + C.mil.frist / zf();
    if (S.mode !== 'menu') toast('Im Tal heißt es, das Militär rückt aus: Wer auf Zöllner schießt, bekommt es mit Soldaten zu tun. Noch ist Zeit – stillhalten, Sühnegeld zahlen oder einen Schuldigen stellen. Oder die Palisade schließen.', 'warn');
    Bus.emit('schmuggel:militaer', 'warnung', { frist: m.t - S.t, blut: s.blut });
  }
  function milStufe() { const s = M(), L = C.mil.stufen; return Math.min(L.length - 1, s.mil.stufe + C.mil.blutStufe.filter(b => s.blut >= b).length); }
  function milN() { const s = M(), L = C.mil.stufen[milStufe()]; return clamp(Math.round((L.n + Math.min(C.mil.blutMax, s.blut * C.mil.jeBlut)) * zf()), 2, C.mil.maxN); }
  function gefecht(why) {
    const S = st(), s = M();
    s.gefechte++; stat('gefechte'); addV(C.v.gefecht, 'gefecht'); krise(C.krise.gefecht);
    if (!postOut() && !(s.verst > S.t)) s.verst = S.t + C.kampf.verst;
    blutPlus(C.blut.gefecht, why);
  }
  // Streife → Gegner: Die Gruppe verschwindet aus S.zoll und tritt als Feindart 'zoellner' im Kampfmodul an (kein doppeltes Dasein)
  function engage(gr, why, opt) {
    const S = st(), s = M(), K = Sim.kampf, list = S.zoll.filter(z => z.gr === gr); if (!K || !list.length) return [];
    const alert = list.some(z => z.st === 'jagd'), o = opt || {};
    dropGroup(gr);
    const foes = K.spawn('zoellner', list.length, { x: list[0].x, z: list[0].z, from: 'pfad', quiet: true });
    foes.forEach((f, i) => { const z = list[i]; f.x = z.x; f.z = z.z; f.hd = z.hd; f.v = z.v; f.cd = o.ueberrascht && !alert ? C.kampf.ueberrascht * (0.8 + 0.4 * rnd()) : 0.8 + rnd(); });
    const p = foes.length && S.kampf.packs[foes[0].pack]; if (p) { p.zw = list[0].rz ? 'razzia' : 'streife'; p.rx = list[0].x; p.rz = list[0].z; }
    if (s.razzia && s.razzia.gr === gr) { s.razzia = null; toast('Die Hausdurchsuchung endet im Gefecht!', 'warn'); }
    gefecht(why);
    Bus.emit('schmuggel:gefecht', foes, why);
    return foes;
  }
  function attack(zollId, ids) {
    const S = st(), K = Sim.kampf; if (!on() || !K) return [];
    const z = S.zoll.find(q => q.id === zollId); if (!z) return [];
    const foes = engage(z.gr, 'angriff', { ueberrascht: true }); if (!foes.length) return [];
    const who = (ids && ids.length ? ids : K.wehr().map(a => a.id));
    if (who.length) K.order(who, { attack: foes[0].id });
    toast('Die Wehrleute eröffnen das Feuer auf die Streife!', 'warn');
    return foes;
  }
  function stormPost() {
    const S = st(), s = M(), K = Sim.kampf; if (!on() || !K || postOut() || S.foes.some(f => f.kind === 'zoellner' && (S.kampf.packs[f.pack] || {}).zw === 'posten')) return [];
    const g = grenze(), n = Math.max(2, Math.round(C.posten.besatzung * zf()) + (s.blut >= 6 ? 1 : 0));
    const foes = K.spawn('zoellner', n, { x: g.post[0], z: g.post[1], from: 'pfad', quiet: true });
    const p = foes.length && S.kampf.packs[foes[0].pack]; if (p) { p.zw = 'posten'; p.rx = g.post[0]; p.rz = g.post[1]; }
    for (const f of foes) f.cd = 1 + rnd() * 1.5;
    gefecht('posten'); blutPlus(C.blut.posten, 'posten');
    toast('Sturm auf den Grenzposten! Die Besatzung greift zu den Karabinern.', 'warn');
    Bus.emit('schmuggel:gefecht', foes, 'posten');
    return foes;
  }
  function feuer(f, a, dt, def) {   // Dienstkarabiner: nie leer; Nacht, Nebel und Deckung senken die Trefferchance
    const K = Sim.kampf, g = def.gun, d = dist2(f.x, f.z, a.x, a.z);
    if (g && d <= g.range && d > def.range && K.sight(f.x, f.z, a.x, a.z)) {
      K.ai.face(f, a.x, a.z); f.anim = 'aim';
      if (f.cd <= 0) { f.cd = g.cd; const hit = rnd() < g.hit * K.cover(f.x, f.z, a.x, a.z, true) * schussF(); Bus.emit('kampf:shot', f, a, hit); if (hit) K.hurtAgent(a, g.dmg, f.kind); }
    } else { const gun = f.gun; f.gun = false; K.ai.fight(f, a, dt, def, 'walk'); f.gun = gun; }   // heran oder Nahkampf mit dem Kolben
  }
  if (Sim.kampf) {
    const K = Sim.kampf, ai = K.ai;
    const armed = a => K.isWehr(a);
    // Zöllner: diszipliniert – kämpfen gegen Angreifer und Bewaffnete, schießen auf Träger, die mit Ware fliehen; ohne Gegner ziehen sie ab
    K.kinds.zoellner = {
      init(f) { f.gun = true; },
      size: () => 2,
      step(f, dt, S, def, pack) {
        const a = ai.attacker(f, def.gun.range + 10) || ai.nearestAgent(f.x, f.z, def.aggro, q => armed(q) || hot(q));
        if (a) { f.calm = 0; feuer(f, a, dt, def); return; }
        f.calm = (f.calm || 0) + dt;
        if (pack.rx !== undefined && f.calm < 45 && dist2(f.x, f.z, pack.rx, pack.rz) > 9) { ai.foeTo(f, pack.rx, pack.rz, def.speed, dt); f.anim = 'walk'; return; }
        f.anim = 'idle';
        if (f.calm > def.calm) pack.flee = true;
      },
      pack(p) { if (p.n > 1 && p.lost >= Math.ceil(p.n * 0.75)) p.flee = true; },
    };
    // Soldaten: rücken geschlossen den Saumweg herauf, durchkämmen Haus für Haus, bekämpfen jeden Bewaffneten. Als Strafexpedition
    // (pack.straf) zünden sie Häuser an und nehmen Leute fest. Funktioniert auch ohne eingeschaltetes Schmuggel-Modul (z. B. für 2j_krise.js).
    K.kinds.soldat = {
      init(f) { f.gun = true; },
      size: S => clamp(3 + Math.floor(S.agents.length / 4), 4, 9),
      step(f, dt, S, def, pack) {
        pack.on = true; pack.done = pack.done || {};
        const a = ai.attacker(f, def.gun.range + 12) || ai.nearestAgent(f.x, f.z, def.aggro, armed);
        if (a) { feuer(f, a, dt, def); return; }
        // Feuer vom Wachturm: Wer von dort getroffen wurde, schießt zurück – auf die Schießscharten (der Turm nimmt Schaden, bis der Wächter ihn räumen muss)
        const sh = f.ag && Sim.getA(f.ag), tb = sh && sh.onTower && sh.duty && sh.duty.k === 'turm' ? Sim.getB(sh.duty.b) : null;
        if (tb && dist2(f.x, f.z, tb.x, tb.z) <= def.gun.range + 6) {
          ai.face(f, tb.x, tb.z); f.anim = 'aim';
          if (f.cd <= 0) { f.cd = def.gun.cd; const hit = rnd() < def.gun.hit * 0.5 * schussF(); Bus.emit('kampf:shot', f, { x: tb.x, z: tb.z }, hit); if (hit) Sim.damage(tb.id, C.mil.turmSchaden, 'soldat'); }
          return;
        }
        if (pack.straf && on() && (pack.fest || 0) < C.mil.festnahmen) {   // Festnahmen: wer unbewaffnet in Reichweite ist
          const c = ai.nearestAgent(f.x, f.z, 2.6, q => !armed(q) && !q.arriving && q.base !== 'vroni' && q.base !== 'sepp' && !(q.duty && q.duty.k === 'schwarz' && q.duty.role === 'arrest'));
          if (c) { pack.fest = (pack.fest || 0) + 1; festnahme(c, C.mil.haft, Leute.frau(c) ? `Soldaten nehmen ${c.name} fest und führen sie ins Tal ab.` : `Soldaten nehmen ${c.name} fest und führen ihn ins Tal ab.`); }
        }
        let b = f.b && Sim.getB(f.b);
        if (!b || pack.done[b.id]) {
          b = null; let bd = 1e9;
          for (const q of S.buildings) { const qd = BUILDINGS[q.type]; if (q.prog < 1 || q.host || qd.open || qd.wall || qd.gate || pack.done[q.id] || q.id === f.noB) continue; const dd = dist2(q.x, q.z, f.x, f.z) + ((q.id * 7 + f.id) % 5) * 6; if (dd < bd) { bd = dd; b = q; } }
          f.b = b ? b.id : null; f.t = def.search || 4;
        }
        if (!b) { pack.flee = true; return; }
        const d = Sim.doorOf(b), r = ai.approach(f, d[0] + f.ox, d[1], 2.2, dt, def);
        if (r === 'nein') { f.noB = b.id; f.b = null; return; }
        if (r !== 'da') return;
        ai.face(f, b.x, b.z); f.anim = 'gather'; f.t -= dt; if (f.t > 0) return;
        pack.done[b.id] = 1; f.b = null;
        if (on()) { const rz = { fund: {}, tip: 0 }; durchsuche(b, C.razzia.streng, rz); if (anyW(rz.fund)) { M().vorstrafen++; toast(`Die Soldaten stellen ${Sim.prop(b, 'name')} auf den Kopf: ${wlist(rz.fund)} beschlagnahmt.`, 'warn'); } }
        if (pack.straf && !BUILDINGS[b.type].fixed && rnd() < C.mil.brand) { Bus.emit('kampf:brand', f, b); if (Sim.events && Sim.events.ignite) Sim.events.ignite(b.id, 'soldat'); else Sim.damage(b.id, 0.3, 'soldat'); }
      },
      pack(p, dt) { p.t2 = (p.t2 || 0) + dt; if (p.lost >= Math.ceil(p.n * 0.6) || p.t2 > 420) p.flee = true; },
    };
    // Verwundete und gefallene Uniformierte: Blutzoll, Beute (Karabiner gehen als gewöhnliche Gewehre in den Vorrat)
    Bus.on('foe:hurt', f => { if (!on() || (f.kind !== 'zoellner' && f.kind !== 'soldat') || f.bz) return; f.bz = 1; const p = st().kampf.packs[f.pack]; if (p) p.hurt = (p.hurt || 0) + 1; blutPlus(C.blut.wund, 'wund'); });
    Bus.on('foe:dead', f => {
      if (!f || (f.kind !== 'zoellner' && f.kind !== 'soldat')) return;
      const S = st(), B = C.kampf.beute, loot = {};
      if (rnd() < B.gewehr) loot.gewehr = 1;
      loot.munition = B.munition[0] + Math.floor(rnd() * (B.munition[1] - B.munition[0] + 1));
      for (const k in loot) if (RES[k]) S.res[k] = (S.res[k] || 0) + loot[k];
      if (!on()) return;
      blutPlus(C.blut.tot, 'tot'); krise(C.krise.tot); addV(6, 'tot');
    });
    Bus.on('raid:over', (kind, p) => {
      if (!on() || !p) return;
      const S = st(), s = M();
      if (p.zw === 'posten') {
        if (p.lost < p.n && !(p.gone >= 1 && p.lost >= 1)) return;   // nur wenn die Besatzung geschlagen ist
        s.posten.aus = S.day + C.posten.aus; s.verst = 0;
        const back = Object.assign({}, s.asservat); s.asservat = {};
        for (const k in back) S.res[k] = (S.res[k] || 0) + back[k];
        for (let i = S.zoll.length - 1; i >= 0; i--) if (!S.zoll[i].rz) S.zoll.splice(i, 1);
        toast(`Der Grenzposten ist ausgehoben! ${C.posten.aus} Tage lang geht keine Streife.${anyW(back) ? ' In der Asservatenkammer lag: ' + wlist(back) + '.' : ''}`, 'good');
        Bus.emit('schmuggel:posten', true);
      } else if (p.zw === 'mil') {
        const beaten = p.lost >= Math.ceil(p.n * 0.6), m = s.mil;
        if (beaten) {   // abgewehrt: Ruhe für eine Weile, die Pfade sind frei – aber die nächste Stufe ist größer
          m.stufe = Math.min(C.mil.stufen.length - 1, m.stufe + 1); m.st = 'ruhe'; m.ruheBis = S.day + C.mil.ruhe; s.frei = S.day + C.mil.frei; stat('kommandos');
          for (let i = S.zoll.length - 1; i >= 0; i--) S.zoll.splice(i, 1); s.razzia = null;
          toast(`Das Kommando ist geschlagen! ${C.mil.frei} Tage lang gehört die Grenze der Bande. Aber im Tal sammeln sie schon mehr Soldaten …`, 'good');
          Bus.emit('schmuggel:militaer', 'abgewehrt', { stufe: m.stufe, ruheBis: m.ruheBis });
        } else {
          const still = !p.lost && !p.hurt;
          if (still) { s.blut = Math.floor(s.blut * C.mil.stillhalten * 10) / 10; m.stufe = Math.max(0, m.stufe - 1); }
          m.st = 'ruhe'; m.ruheBis = S.day + C.mil.pause;
          toast(still ? 'Die Soldaten haben die Alm durchkämmt und rücken ab. Wer stillhält, den vergisst die Obrigkeit mit der Zeit.' : 'Die Soldaten rücken ab – vergessen ist nichts.', still ? 'good' : 'warn');
          Bus.emit('schmuggel:militaer', still ? 'stillgehalten' : 'abgezogen', { stufe: m.stufe, blut: s.blut });
        }
      }
    });
  }
  function festnahme(a, tage, text) {
    const S = st(), v = valleyIn();
    X.endDuty(a, 'arrest'); X.releaseHolds(a);
    a.duty = { k: 'schwarz', role: 'arrest', bis: S.day + tage, schuld: true }; a.plan = []; a.carry = null; a.asleep = true; a.anim = 'idle'; a.x = v[0]; a.z = v[1];
    if (text) toast(text, 'warn');
    Bus.emit('schmuggel:caught', a, null, { ware: {}, strafe: 0 });
  }
  function atone(n) {   // Sühnegeld: senkt den Blutzoll
    const S = st(), s = M(); if (!on() || !(s.blut > 0)) return 0;
    const full = Math.ceil(s.blut * C.mil.suehne); n = Math.min(n === undefined ? full : Math.floor(n), full, Math.floor(S.res.taler)); if (!(n > 0)) return 0;
    S.res.taler -= n; s.blut = Math.max(0, Math.round((s.blut - n / C.mil.suehne) * 10) / 10);
    toast(`${n} Taler Sühnegeld an die Witwen- und Waisenkasse der Zollwache. ${s.blut < 1 ? 'Damit ist die Sache fürs Erste begraben.' : 'Ganz vergessen ist es noch nicht.'}`, 'good');
    return n;
  }
  function surrender(agentId) {   // einen „Schuldigen“ ausliefern: Er sitzt, der Blutzoll sinkt
    const s = M(), a = Sim.getA(agentId); if (!on() || !(s.blut > 0) || !a || a.arriving || a.base === 'vroni' || (a.duty && a.duty.k === 'schwarz' && a.duty.role === 'arrest')) return false;
    for (const r of s.runs) for (const m of r.m) if (m.a === a.id && (m.st === 'ok' || m.st === 'frei')) { verlust(r, m); m.st = 'weg'; }
    festnahme(a, C.mil.haft, `${a.name} nimmt die Schuld auf sich und stellt sich im Tal – ${C.mil.haft} Tage Arrest.`);
    s.blut = Math.max(0, s.blut - C.mil.ausliefern);
    return true;
  }
  // Auslöser für Missionen: Blutzoll setzen · Frist bis zum Ausrücken neu stellen (opt.stufe = Stufe der Eskalation, opt.n = feste Truppstärke, opt.still = ohne Meldung) ·
  // einen Bewohner im Tal festsetzen (z. B. einen, der auf eigene Faust gegangen ist)
  function setBlood(n) { const s = M(); if (!on()) return 0; s.blut = Math.max(0, Math.round(n * 10) / 10); s.blutTag = st().day; return s.blut; }
  function milFrist(sek, opt) {
    const S = st(), s = M(), o = opt || {}; if (!on() || s.mil.st === 'da') return false;
    if (o.stufe !== undefined) s.mil.stufe = clamp(o.stufe, 0, C.mil.stufen.length - 1);
    s.mil.st = 'frist'; s.mil.t = S.t + Math.max(0, sek);
    if (o.n > 0) s.mil.fix = Math.round(o.n); else delete s.mil.fix;
    if (!o.still) Bus.emit('schmuggel:militaer', 'warnung', { frist: s.mil.t - S.t, blut: s.blut });
    return true;
  }
  function arrest(agentId, tage, text) {
    const s = M(), a = Sim.getA(agentId); if (!on() || !a || a.arriving || a.base === 'vroni' || (a.duty && a.duty.k === 'schwarz' && a.duty.role === 'arrest')) return false;
    for (const r of s.runs) for (const m of r.m) if (m.a === a.id && (m.st === 'ok' || m.st === 'frei')) { verlust(r, m); m.st = 'weg'; }
    festnahme(a, tage || C.arrest[0], text); delete a.duty.schuld; stat('erwischt');
    return true;
  }
  function stepMil(S, s) {
    const m = s.mil;
    if (m.st === 'ruhe') { if (s.blut >= 1 && S.day >= m.ruheBis) milWarnung(); return; }
    if (m.st === 'frist') {
      if (S.t < m.t) return;
      if (s.blut < 1) { m.st = 'ruhe'; toast('Das Militär bleibt im Tal: Die Sache ist bereinigt.', 'good'); Bus.emit('schmuggel:militaer', 'abgesagt', {}); return; }
      m.st = 'trommel'; m.t = S.t + C.mil.trommel; m.n = m.fix || milN(); delete m.fix;   // m.fix: vom Drehbuch festgelegte Truppstärke (milFrist)
      toast(`Trommeln vom Saumweg: ${C.mil.stufen[milStufe()].name} – ${m.n} Mann rücken an!`, 'warn');
      Bus.emit('schmuggel:militaer', 'trommel', { n: m.n, stufe: milStufe() }); Bus.emit('schmuggel:signal', 'trommel', Terrain.pathX(X.VALLEY.z - 20), X.VALLEY.z - 20);
      return;
    }
    if (m.st === 'trommel') {
      if (S.t < m.t || !Sim.kampf) return;
      const L = C.mil.stufen[milStufe()], foes = Sim.kampf.spawn('soldat', m.n || milN(), { from: 'pfad', quiet: true });
      const p = foes.length && S.kampf.packs[foes[0].pack]; if (p) { p.zw = 'mil'; p.straf = !!L.straf; }
      m.st = 'da';
      toast(`${L.name}: Soldaten durchkämmen die Alm.${L.straf ? ' Sie kommen, um ein Exempel zu statuieren!' : ''}`, 'warn');
      Bus.emit('schmuggel:militaer', 'da', { n: foes.length, straf: !!L.straf });
      return;
    }
    if (m.st === 'da' && !S.foes.some(f => f.kind === 'soldat')) { m.st = 'ruhe'; m.ruheBis = Math.max(m.ruheBis, S.day + 1); }   // Sicherung (z. B. nach dem Laden eines alten Stands)
  }

  // ---------------------------------- Takt ---------------------------------
  function neuerTag(S, s) {
    s.tag = S.day; s.warn = {};
    for (const k in s.glut) s.glut[k] = Math.round(s.glut[k] * C.preis.abbau * 10) / 10;
    // Verdacht: Wohlstand fällt auf, Unauffälligkeit und ehrlicher Handel beruhigen
    if (S.res.taler > C.v.reich) addV(Math.min(C.v.reichMax, (S.res.taler - C.v.reich) / C.v.reichJe), 'reich');
    if (!s.heuteGang) addV(-C.v.ruhe - (s.heuteHandel === 0 && Sim.stat('earned') > (s.earned || 0) ? C.v.tarnung : 0), 'ruhe');
    s.earned = Sim.stat('earned'); s.heuteGang = 0; s.heuteHandel = 0;
    if (s.bande && s.bande.st === 'aktiv') addV(C.bande.konkurrenz, 'konkurrenz');
    if (s.blut > 0 && (s.blutTag || 0) < S.day - 1) s.blut = Math.max(0, Math.round((s.blut - C.blut.abkling) * 10) / 10);
    for (const d of s.dienste) if (!d.fest) { d.um = Math.floor(rnd() * 48) / 2; shuffle(d.order); }
    if (s.verrat && S.day >= s.verrat.tag) { s.verrat = null; if (s.helfer > 0) { s.helfer--; toast('Einer der Talleute hat geplaudert: Die Finanzer wissen, wo sie suchen müssen!', 'warn'); raid({ warn: 0, tip: reichstes() }); } }
    if (s.bande && s.bande.rache && S.day >= s.bande.rache) { s.bande.rache = 0; if (rnd() < 0.6) { toast(`${s.bande.name} haben nicht vergessen, wer sie verpfiffen hat …`, 'warn'); raid({ warn: 90, tip: reichstes() }); } }
    if (S.mode !== 'endless') return;
    // zufällige Ereignisse nur im Endlosspiel
    if (Math.floor(s.ruf / C.bande.helferJe) > s.helfer && s.helfer < C.bande.helferMax) trigger('helfer');
    if (s.stufe >= C.razzia.abStufe && !s.razzia && !frei() && rnd() < (s.verdacht - 35) / C.razzia.zufall * zf()) raid({ warn: C.razzia.warn, streng: s.stufe >= 3 && rnd() < 0.4 });
    const B = C.bande.chance;
    if (Sim.stat('schmuggel.gaenge') >= 3 && rnd() < B.konkurrenz) trigger('konkurrenz');
    if (s.verdacht >= 40 && rnd() < B.verraeter) trigger('verraeter');
    if (s.verdacht >= 20 && rnd() < B.zollgast * (1 + s.stufe)) trigger('zollgast');
  }
  let lookT = 0;
  Sim.hooks.update.push((dt, S) => {
    const s = S.schmuggel; if (!s || !s.on || S.mode === 'menu') return;
    if (s.tag !== S.day) neuerTag(S, s);
    // Dienste: zur Stunde „um“ rückt eine Streife aus (nicht, solange der Posten ausgehoben ist oder die Grenze der Bande gehört)
    for (const d of s.dienste) {
      const due = d.last !== S.day && (S.clock - d.um + 24) % 24 < 1.2;
      if (due) { d.last = S.day; if (!frei() && !S.zoll.some(z => z.d === d.id)) streife(d); }
    }
    // Hehler: alle paar Nächte am Treffpunkt
    if (S.mode === 'endless' && s.hehler.da <= S.t && S.day >= s.hehler.next && s.hehler.sperre <= S.day && S.clock >= C.hehler.von) { s.hehler.next = S.day + C.hehler.alle; fenceCome(); if (S.mode !== 'menu') toast('Ein Käuzchen ruft dreimal: Der Hehler wartet bei der Kapelle.', 'good'); }
    if (s.hehler.da && s.hehler.da <= S.t) { s.hehler.da = 0; Bus.emit('schmuggel:fence', false); }
    // Kaffee am Morgen für die eigenen Leute
    if (s.haus.eigenKaffee && s.kaffeeTag !== S.day && S.clock >= 6 && S.clock < 9) { s.kaffeeTag = S.day; const n = Math.ceil(S.agents.length / C.eigen.kaffeeJe); if (S.res.kaffee >= n) { S.res.kaffee -= n; S.festBoost = Math.min(60, (S.festBoost || 0) + C.eigen.kaffeeFest); } }
    const rz = s.razzia;
    if (rz && rz.st === 'warn') { rz.t -= dt; if (rz.t <= 0) razziaStart(rz); }
    if (rz && rz.gr && !S.zoll.some(z => z.gr === rz.gr)) s.razzia = null;
    stepMil(S, s);
    // Verstärkung vom Posten, solange ein Gefecht mit der Zollwache läuft
    if (s.verst && S.t >= s.verst) {
      s.verst = 0;
      const fight = Sim.kampf && S.foes.find(f => f.kind === 'zoellner' && !f.dead && f.state !== 'flee');
      if (fight && !postOut()) { const g = grenze(), p0 = S.kampf.packs[fight.pack], foes = Sim.kampf.spawn('zoellner', C.kampf.verstN + (s.blut >= 6 ? 1 : 0), { x: g.post[0], z: g.post[1], from: 'pfad', quiet: true }), p = foes.length && S.kampf.packs[foes[0].pack];
        if (p) { p.zw = 'verst'; p.rx = p0 && p0.rx !== undefined ? p0.rx : fight.x; p.rz = p0 && p0.rz !== undefined ? p0.rz : fight.z; } toast('Verstärkung vom Grenzposten rückt an!', 'warn'); }
    }
    for (const r of s.runs.slice()) stepRun(r, dt, S);
    for (let i = S.agents.length - 1; i >= 0; i--) { const a = S.agents[i], d = a.duty; if (d && d.k === 'schwarz' && d.role !== 'traeger' && d.role !== 'lock') stepWalker(a, dt, S); }
    for (const z of S.zoll.slice()) if (S.zoll.includes(z)) stepZoll(z, dt, S);
    lookT -= dt; if (lookT <= 0) { lookT = 0.3; if (S.zoll.length && s.runs.length) schau(S); }
  });

  // -------------------------------- Abfragen -------------------------------
  // Geschätztes Risiko eines Gangs (0…1) – Faustformel fürs Schwärzerbuch: Sicht, Deckung des Steigs, Zahl der Streifen, Hitze der Ware
  function risk(opt) {
    if (!on()) return 0;
    const S = st(), s = M(), o = opt || {}, p = pathOf(o.pfad) || s.pfade[0] || { deck: 0 };
    const night = o.um === undefined ? (o.nacht === undefined ? X.isNight() : o.nacht) : nightAt(o.um);
    const sw = sichtweite({ nacht: night, nebel: o.nebel, wetter: o.wetter, mond: o.mond });
    let heat = 1, n = 0, hs = 0; for (const k in o.ware || {}) if (C.waren[k]) { hs += o.ware[k] * C.waren[k].heiss; n += o.ware[k]; } if (n) heat = hs / n;
    let r = 0.3 * (sw / C.sicht.weit) * (1 - 0.5 * p.deck) * (1 + 0.3 * (s.dienste.length - C.dienst.basis)) * (0.8 + 0.2 * heat);
    if (frei()) r *= 0.1;
    if (s.kund > S.day && o.um !== undefined) { const pt = patrols(); let nah = false; for (const d of pt.dienste) { const e = d.eta[p.id]; if (e !== undefined && Math.min((e - o.um + 24) % 24, (o.um - e + 24) % 24) < 2) nah = true; } r *= nah ? 1.5 : 0.6; }
    return clamp(r, 0.02, 0.95);
  }
  function status() {
    if (!on()) return null;
    const S = st(), s = M();
    return { verdacht: s.verdacht, stufe: s.stufe, stufenName: C.stufenNamen[s.stufe], ruf: s.ruf, helfer: s.helfer, bande: s.bande, verrat: !!s.verrat, razzia: s.razzia ? { st: s.razzia.st, t: s.razzia.t, hin: !!s.razzia.hin } : null,
      vorstrafen: s.vorstrafen, almrecht: s.almrecht, blut: s.blut, mil: Object.assign({ name: C.mil.stufen[milStufe()].name, staerke: milN(), sek: Math.max(0, s.mil.t - S.t) }, s.mil), frei: frei(), posten: postOut(),
      asservat: Object.assign({}, s.asservat), offen: Object.fromEntries(WAREN.map(k => [k, Math.floor(S.res[k] || 0)])), kammer: !!hub(), zollgast: s.zollgast > S.t, haus: Object.assign({}, s.haus),
      spitzel: s.stufe >= 2 && s.spitzelT <= S.day, suehne: Math.ceil(s.blut * C.mil.suehne) };
  }

  return { enable, active: on, unlock, border, paths: () => on() ? M().pfade.map(p => Object.assign({}, p, { depot: (st().buildings.find(b => b.type === 'versteck_nische' && dist2(b.x, b.z, p.x, p.z) < 40) || { id: 0 }).id })) : [],
    scout, reveal, watch, patrols, plan, go, send, abort, order, fetch, decoy, distract, runs: () => on() ? M().runs : [], log: () => on() ? M().log : [],
    lage, risk, sichtweite, sees, moon, suspicion: () => on() ? M().verdacht : 0, level: () => on() ? M().stufe : 0, addSuspicion: (n, why) => on() ? addV(n, why) : 0,
    bribe, stall, informant, stashes, stash, hide, take, stashOptions, buildStash, dig, raid, fence, fenceCome, sellFence, price, cost, tauschWert, tauschWaren, vorrat,
    setHouse, house: () => on() ? Object.assign({}, M().haus) : {}, attack, stormPost, engage, military: () => on() ? Object.assign({ n: milN(), stufeJetzt: milStufe() }, M().mil) : null, blood: () => on() ? M().blut : 0,
    atone, surrender, setBlood, milFrist, arrest, rival, dismissHelpers, trigger, status, canCarry, hub, treffpunkt, WAREN, BAUTEN, schussF,
    member: ent };
})();
