// ---------------------------------------------------------------------------
// KRISE (Logik) – „Unsichere Zeiten“: Jahrgänge (gutes Jahr, Missernte, Dürre, harter Winter) mit Vorzeichen, Vorratsspeicher mit
// Notreserve und Dörren, Winterbericht, Schneelast und Schneeräumen, Requirierung/Einquartierung/Aushebung durch die Obrigkeit,
// Nachbaralmen mit Boten, Tausch, Hilfe, Bündnis und Flüchtlingen, Bettler und Marodeure, Alarmplan, Kennzahlen und mehrere Enden.
// Kein DOM, kein three.js – Darstellung und Bedienung stehen in 6l_krise_view.js.
//
// GRUNDSATZ: Jahrgänge, Obrigkeit und Nachbarn sind nur aktiv, wenn sie eingeschaltet wurden – Sim.krise.enable({ jahre, obrigkeit,
// nachbarn }), in Missionen über mission.krise (true | { jahre: true | 'art' | ['art', …], obrigkeit, nachbarn, rel }), im Endlosspiel
// über die Option „Unsichere Zeiten“ im Startdialog. Ohne Einschalten liefert faktor() immer 1 und nichts geschieht von selbst.
// Die direkten Auslöser (setJahr, fordere, not, bettler) schalten ihren Teil bei Bedarf selbst ein. Der Vorratsspeicher ist ein
// gewöhnliches Gebäude und funktioniert immer. Zufall (Jahrgänge, Forderungen, Bettler, Nachbarschicksale) nur bei S.mode === 'endless'.
//
// Öffentliche API – Sim.krise:
//   enable(opt) / active()             einschalten (true = alles, false = alles aus) · { jahre, obrigkeit, nachbarn }
//   jahr()                             { art, n, name, text, tageWinter } des laufenden Jahrgangs · setJahr(art, naechste?) setzt ihn fest
//   faktor(key)                        zentraler Ertragsfaktor (1 = unverändert): 'milch' | 'heu' | 'holunder' | 'fisch' | 'wild' | 'kauf' |
//                                      'verkauf' | 'markt' | 'heizen' | 'wege' | 'brand' | 'bettler' – Daten in BALANCE.krise.jahre[art].f
//   vorzeichen()                       [{ text, zu: 'winter' | 'jahr' | 'jetzt', tag }] – was die Leute an Zeichen gesehen haben
//   winterbericht()                    { leute, vieh, winter (Tage), tage (so lange reicht alles), essen/heu/holz: { vorrat, proTag, tage, reicht },
//                                        reicht, ampel: 'gruen' | 'gelb' | 'rot', text }
//   speicher(id?)                      { n, cap, used, frei, lager: { ware: n }, soll: { ware: n } } (ein gemeinsamer Bestand aller Speicher)
//   einlagern(ware, n)                 n > 0 einlagern, n < 0 auslagern → tatsächlich bewegte Menge
//   reserve(ware, soll)                Sollbestand: Der Speicher füllt sich aus Überschüssen selbst bis dahin auf (0 = aus)
//   schaufeln(id | 'all')              Dach abschaufeln (Auftrag) · wegeRaeumen() Wege freischaufeln · raeumen(an) von selbst räumen
//   schnee()                           { wege 0…1, daecher: [{ id, last }], auto }
//   schneien(dach, wege)               Neuschnee auf einen Schlag (Missionen): Last 0…1 auf alle Dächer, Schnee 0…1 auf die Wege → Zahl der Dächer
//   obrigkeit(delta?, grund?)          Beziehung −100…+100 ändern (wirkt immer) bzw. abfragen → { rel, haltung, schutz (Tage) }
//   fordere(opt)                       Requirierungstrupp schicken. opt: { art: 'abgabe' | 'quartier' | 'aushebung', liste, frist, n, tage, sofort }
//   forderung()                        die laufende Forderung ({ art, st: 'kommt' | 'da' | 'sucht' | 'quartier' | 'geht', liste, frist (s), … }) oder null
//   liefern(bewohnerId?) / verhandeln() / verstecken() / widersetzen()   die vier Antworten → { ok, text, … }
//   nachbarn() / nachbar(id)           [{ id, name, wer, rel, haltung, not, bund, tot, bitte, bietet, braucht, schuld, guthaben, bote }]
//   stelle(nachbar, { rel, not, bund, tot })   Lage eines Nachbarn festlegen (Startaufstellung einer Mission, ohne Meldungen)
//   bote(nachbar, anliegen, opt)       Boten schicken. anliegen: 'tausch' { gib: { ware: n }, nimm: ware } | 'hilfe' { gib } | 'bitte' { was: 'essen' |
//                                      'heu' | 'holz' } | 'wehr' | 'buendnis' | 'beistand' (ihnen bei einem Überfall helfen) | 'aufnahme' (unsere Flüchtlinge).
//                                      opt.wer = Bewohner-Id. → true/false. Antwort kommt mit dem Boten zurück (Bus 'krise:bote'; der Bus reicht höchstens drei Argumente durch).
//   buendnis(nachbar?)                 besteht ein Bündnis? (ohne Angabe: Liste der Verbündeten) · verbuendete(nachbar, n) ruft Kämpfer sofort
//   streit(nachbar) / schlichten(wahl) Streit um die Weidegrenze auslösen / beilegen ('nachgeben' | 'teilen' | 'hart')
//   not(nachbar, wert = 1)             Notlage setzen (ab 1 geht der Hof unter → Flüchtlinge)
//   fluechtlinge() / aufnehmen(n?) / abweisen()
//   bettler(n, opt) / bettelzug() / almosen('geben' | 'arbeit' | 'weg')
//   alarmplan(an?)                     { an, ring } – bei Sturmläuten kommt das Vieh in den Stall; ring = Palisade schließt das Almhaus ein
//   kennzahlen(opt) / ende(opt)        Lage und Gewissen · eine der Schlussvarianten { id, titel, text, grund: [...], kennzahlen }
//   merke(key, wert)                   eigene Kennzahl einer Mission (z. B. 'aufgegeben')
//   fortschritt                        { store, lesen(), schreiben(o), abschluss(missionsId) } – missionsübergreifender Speicher
//                                      ('almsim.krise.v1'; store = { get, set } setzt die Ansicht auf localStorage, sonst nur im Arbeitsspeicher)
//   figuren()                          Züge auf der Alm (Soldaten, Bettler, Flüchtlinge) für die Darstellung
//
// Bus-Ereignisse: krise:on · krise:jahr (jahr, vorher) · krise:omen (zeichen) · krise:bericht (bericht) · krise:schneelast (b, stufe 1 = Warnung,
//   2 = Schaden) · krise:dach (b, a) · krise:speicher (ware, n) · krise:reserve (ware, n) · krise:frage (art: 'forderung' | 'fluechtlinge' |
//   'bettler' | 'streit' | 'bitte', daten) · krise:forderung (f, was: 'kommt' | 'da' | 'geliefert' | 'verhandelt' | 'gefunden' | 'nichts' |
//   'widerstand' | 'gepfaendet' | 'quartier' | 'ende') · krise:obrigkeit (rel, delta, grund) · krise:bote (a, nachbarId, ergebnis = { ok, text, bekommt, anliegen }) ·
//   krise:bund (nachbarId, an) · krise:untergang (nachbarId) · krise:fluechtlinge (was, n) · krise:bettler (was, n) · krise:trommel
// Zustand: S.krise = { on, jahr: { art, n }, next, plan, omen, schnee, ext, lager, soll, ob: { rel, schutz, tag }, ford, quart, fort, zug,
//   nb: { id: { rel, not, bund, tot, bitte, schuld, guthaben } }, ruf, flucht, bettel, streit, alarmplan, versteck, wald, bil: { … } };
//   an Gebäuden b.schnee (Schneelast 0…1), b.raeum (Auftrag), b.krAlarm; an Bewohnern a.gast (verbündeter Kämpfer eines Nachbarn),
//   a.duty.k = 'dach' | 'weg' | 'bote' | 'heimzug'; Waren doerrobst, doerrfleisch; Feindarten marodeur (und soldat, falls noch nicht da).
// Statistik (Sim.stat): krise.geliefert, krise.gepfaendet, krise.widersetzt, krise.versteckt, krise.entdeckt, krise.geholfen, krise.abgewiesen,
//   krise.aufgenommen, krise.gegeben, krise.boten, krise.tausch, krise.daecher, krise.dachschaden, krise.reserve, krise.maeuse, krise.buendnis
// ---------------------------------------------------------------------------
RES.doerrobst = { name: 'Dörrobst', group: 'nahrung', use: 'Haltbare Notnahrung für den Winter.', from: 'Vorratsspeicher (gedörrter Holunder).' };
RES.doerrfleisch = { name: 'Dörrfleisch', group: 'nahrung', use: 'Haltbare Notnahrung – verdirbt nicht.', from: 'Vorratsspeicher (gedörrtes Wild und Fisch).' };
for (const k of ['doerrobst', 'doerrfleisch']) if (!RES_ORDER.includes(k)) RES_ORDER.push(k);
FOOD.push(['doerrobst', 2], ['doerrfleisch', 3]);
BALANCE.prices.doerrobst = 3; BALANCE.prices.doerrfleisch = 5;
if (RES.heu) RES.heu.platz = 0.5;   // Heu liegt locker: zählt im Speicher nur halb

// Der Platzhalter „Lager“ der Gesamtvision wird zum Vorratsspeicher
delete BUILDINGS.lager;
BUILDINGS.speicher = { name: 'Vorratsspeicher', size: [6, 6], h: 5.6, cost: { bretter: 14 }, buildTime: 12, cat: 'nahrung', worker: 'Vorratsmeister', look: 'knecht', maxWorkers: 1, plaetze: 60,
  levels: [{ name: 'Großer Vorratsspeicher', cost: { bretter: 16, taler: 20 }, time: 12, plaetze: 120 }],
  desc: 'Auf Steinpfeilern, trocken und verschlossen: Was hier liegt, verdirbt nicht, bleibt vor Mäusen, Hochwasser und Plünderern sicher und wird erst im Hunger angerührt. Ein Vorratsmeister dörrt Holunder und Fleisch zu haltbarer Notnahrung.' };
if (!BUILD_ORDER.includes('speicher')) BUILD_ORDER.push('speicher');
// Stichpunkt für die Ausbaustufe (Infofenster, Almanach – 29_einbauten.js)
if (Sim.ausbau && Sim.ausbau.PERKS) Sim.ausbau.PERKS.plaetze = (neu, alt) => `${neu} statt ${alt} Lagerplätze`;

BALANCE.krise = {
  // Jahrgänge: w = Gewicht im Endlosspiel (hart = true: mit Sim.diff('krise') gewichtet), f = Faktoren (Zahl oder { jahreszeit: zahl }),
  // not = Notlage der Nachbarn je Tag, winter = harter Winter (frueh/laenger in Tagen, last = Schneelast je Tag, wege = Schnee auf den Wegen je Tag,
  // sperre = Frühlingstage ohne Händler), omen = Vorzeichen im Herbst davor, jetzt = Zeichen im Jahr selbst
  jahre: {
    gut: { name: 'Gutes Jahr', w: 3, text: 'Sonne und Regen zur rechten Zeit: Gras, Heu und Holunder gedeihen.',
      f: { milch: 1.15, heu: 1.25, holunder: 1.3, fisch: 1.2, wild: 1.2, kauf: 0.9, bettler: 0.1 }, not: -0.05,
      omen: 'Die Ameisen bauen hoch, und der Sepp sagt, die Lärchen treiben heuer früh: Das wird ein gutes Jahr.', jetzt: 'Ein gutes Jahr: Das Gras steht hoch wie selten.' },
    normal: { name: 'Gewöhnliches Jahr', w: 4, text: 'Ein Jahr wie die meisten.', f: { bettler: 0.25 }, not: { winter: 0.02, fruehling: -0.02, sommer: -0.03, herbst: -0.02 } },
    schlecht: { name: 'Missernte', w: 2, hart: true, text: 'Nasser, kalter Sommer: wenig Gras, wenig Milch und Heu, der Holunder fault, Fisch und Wild sind knapp – und der Händler verlangt mehr.',
      f: { milch: 0.6, heu: 0.55, holunder: 0.35, fisch: 0.6, wild: 0.6, kauf: 1.6, verkauf: 1.1, markt: 0.7, bettler: 1 }, not: 0.04,
      omen: 'Der Hundertjährige Kalender verheißt ein nasses, kaltes Jahr – und die Mäuse ziehen schon in die Häuser. Leg Vorräte an, solange es geht!',
      jetzt: 'Es regnet und regnet, das Gras bleibt kurz und sauer: ein schlechtes Jahr. Die Kühe geben wenig, das Heu wird knapp.' },
    duerre: { name: 'Dürrejahr', w: 1.5, hart: true, text: 'Der Bach fällt, die Weiden verdorren, jeder Funke kann ein Dach kosten.',
      f: { milch: { sommer: 0.6, herbst: 0.8 }, heu: { sommer: 0.5, herbst: 0.75 }, holunder: { sommer: 0.5, herbst: 0.7 }, fisch: { sommer: 0.3, herbst: 0.5 }, brand: { sommer: 3, herbst: 1.5 }, kauf: 1.3, bettler: 0.6 },
      not: { sommer: 0.05, herbst: 0.04, winter: 0.02 },
      omen: 'Kaum Schnee auf dem Hausberg, und die Quelle am Hang rinnt dünn: Der nächste Sommer wird trocken.', jetzt: 'Seit Wochen kein Regen: Der Bach fällt, die Weiden werden braun. Gib acht aufs Feuer!' },
    hart: { name: 'Jahr des harten Winters', w: 1.5, hart: true, text: 'Der Winter kommt früh, bleibt lang und bringt tiefen Schnee: Dächer räumen, Wege schaufeln, viel Brennholz.',
      f: { heizen: { winter: 1.35 }, bettler: { herbst: 0.6 } }, not: { winter: 0.08, herbst: 0.01 },
      winter: { frueh: 1, laenger: 2, last: 0.42, wege: 0.5, sperre: 2, wolf: true },
      omen: 'Die Schwalben ziehen früh, die Zwiebeln haben sieben Häute, und die Gämsen stehen schon tief am Hang: Der Winter wird hart und lang. Brennholz, Heu und Essen einlagern!' },
  },
  speicher: { freiTage: 1, freiBretter: 10, zerstoert: 0.5 },   // so viele Tagesrationen bleiben beim selbsttätigen Einlagern frei; Verlust, wenn ein Speicher zerstört wird
  doerr: { zeit: 9, fleisch: ['wildbret', 'forelle'] },
  maeuse: 0.035,           // Anteil des offen liegenden Proviants/Mehls, den die Mäuse je Herbst- und Wintertag holen
  bericht: { puffer: 1.1, knapp: 0.75 },
  schnee: { warn: 0.6, schaden: 0.14, takt: 45, zeit: 14, rutsch: 0.3 },   // Warnschwelle, Schaden je Takt (s) bei voller Last, Arbeit für ein volles Dach (s)
  wege: { brems: 0.55, zeit: 18, schub: 0.34 },                             // tiefer Schnee bremst alle Wege um diesen Anteil; ein Arbeitsgang räumt „schub“
  ford: { anteil: 0.25, max: 24, waren: ['bergkaese', 'kaese', 'speck', 'schinken', 'proviant', 'heu', 'doerrfleisch', 'wolle', 'sirup'], frist: 360, suche: 20, fund: 0.4, strafe: 30,
          schutz: 8, verhandeln: 0.45, nachlass: 0.6, loskauf: 40, n: 4, verstT: 70, verst: 3, heimkehr: 0.65, fortTage: [5, 9], abstand: [9, 16], abTag: 8, quartier: [3, 3] },
  bote: { last: 14, zeit: 150 },
  bund: { zeit: 45, pause: 400, bleib: 40, max: 600 },
  // Nachbaralmen: wo = Richtung (Winkel, 0 = Süden/Tal), zaeh = Widerstandskraft, geiz = Aufschlag beim Tausch, bund = nötige Beziehung fürs Bündnis,
  // gibt = nötige Beziehung, damit sie in der Not aushelfen, wehr = Kämpfer, die sie schicken können
  nachbarn: {
    moar: { name: 'Moarhof', wer: 'Großbauer Kajetan', art: 'der geizige Großbauer', wo: -1.75, rel0: -8, zaeh: 1.7, leute: 7, wehr: 3, geiz: 1.5, bund: 50, gibt: 35,
      bietet: ['heu', 'proviant', 'bretter'], braucht: ['bergkaese', 'sirup', 'taler'],
      ja: 'Na guat. Aber g\'schenkt is des ned!', nein: 'Jeder schaut auf seins. Pfiat di.' },
    sonnberg: { name: 'Sonnberg', wer: 'Witwe Notburga', art: 'die Witwe vom Sonnberg', wo: 1.6, rel0: 15, zaeh: 0.8, leute: 3, wehr: 1, geiz: 1, bund: 30, gibt: 5,
      bietet: ['proviant', 'medizin', 'doerrobst'], braucht: ['bretter', 'heu', 'kaese'],
      ja: 'Vergelt\'s Gott! Wo ma teilt, langt\'s für alle.', nein: 'I hätt\'s gern geb\'n – aber i hab selber nix mehr.' },
    schwaig: { name: 'Schwaighof', wer: 'die Schwaiger', art: 'die Schwaiger mit den vielen Kindern', wo: -2.7, rel0: 5, zaeh: 0.7, leute: 9, wehr: 2, geiz: 0.9, bund: 30, gibt: 15,
      bietet: ['kaese', 'heu', 'milch'], braucht: ['proviant', 'bretter', 'medizin'],
      ja: 'Freilich! Bei uns hockt eh allweil oaner mehr am Tisch.', nein: 'Neun Mäuler, und d\'Truch\'n is laar – mir kenna ned.' },
  },
  nb: { bitteAb: 0.5, bitteTage: 2, flucht: 0.5, streit: 0.05, beistand: 0.04 },
  flucht: { frist: 300, rache: 0.35 },
  bettel: { frist: 200, gabe: 3, arbeitEssen: 2, arbeit: 80, lohn: 3, bleibt: 0.25, wut: 0.7, raub: 6, chance: 0.22 },
  wolfN: 3,
  // Schlussvarianten („Was bleibt“): die erste, deren Bedingung zutrifft. k = Sim.krise.kennzahlen()
  enden: [
    { id: 'davon', titel: 'Über die Berge davon', text: 'Die Alm ist nicht zu halten. Mit dem, was auf einen Rücken passt, ziehen die Letzten über den Pass – irgendwo wird es einen Sommer geben.',
      wenn: k => k.aufgegeben > 0 || k.leute <= 2, grund: k => [k.aufgegeben ? 'Die Alm wurde aufgegeben.' : `Nur ${k.leute} ${k.leute === 1 ? 'Mensch ist' : 'Menschen sind'} geblieben.`] },
    { id: 'kapelle', titel: 'Nur die Kapelle blieb', text: 'Wo Stall und Stuben standen, liegt Asche und Schnee. Das Glöcklein der Kapelle läutet noch – für die, die nicht mehr da sind.',
      wenn: k => k.verloren > k.leute || (k.ruinen >= 3 && k.ruinen * 2 >= k.gebaeude), grund: k => [`${k.verloren} Verlorene bei ${k.leute} Überlebenden.`, `${k.ruinen} von ${k.gebaeude} Häusern liegen in Trümmern.`] },
    { id: 'fahne', titel: 'Unter fremder Fahne', text: 'Die Alm steht, die Kammern sind nicht leer – aber über dem Tor hängt der Schutzbrief der Obrigkeit, und wer ihn gab, kann ihn nehmen.',
      wenn: k => k.obrigkeit >= 20 && k.geliefert + k.einquartiert >= 2 && k.widersetzt === 0, grund: k => [`${k.geliefert}-mal geliefert, ${k.einquartiert}-mal Soldaten im Haus, nie widersetzt.`, `Beziehung zur Obrigkeit: ${k.obrigkeit > 0 ? '+' : ''}${Math.round(k.obrigkeit)}.`] },
    { id: 'talschaft', titel: 'Die Talschaft hält zusammen', text: 'Kein Hof hat den Winter allein überstanden – und keiner musste es. Wenn jetzt die Sturmglocke geht, läuft das halbe Tal.',
      wenn: k => k.buendnisse >= 2 && k.geholfen >= 2, grund: k => [`${k.buendnisse} Bündnisse, ${k.geholfen}-mal Nachbarn geholfen.`, k.aufgenommen ? `${k.aufgenommen} Flüchtlinge aufgenommen.` : 'Die Nachbarhöfe stehen noch.'] },
    { id: 'frei', titel: 'Freie Leut auf freiem Grund', text: 'Sie haben nichts hergegeben, was sie nicht hergeben wollten. Der Preis war hoch – aber auf dieser Alm befiehlt niemand von drunten.',
      wenn: k => k.widersetzt >= 1 && k.obrigkeit < 0 && k.leute >= 4, grund: k => [`${k.widersetzt}-mal der Requirierung widersetzt.`, `${k.verloren} ${k.verloren === 1 ? 'Verlorener' : 'Verlorene'}.`] },
    { id: 'offen', titel: 'Ein offenes Haus', text: 'Wer anklopfte, bekam Suppe und ein Dach. Die Vorräte wurden dünn, die Stuben eng – und die Alm reicher, als sie je war.',
      wenn: k => k.aufgenommen + k.gegeben >= 4 && k.gewissen >= 15, grund: k => [`${k.aufgenommen} Flüchtlinge aufgenommen, ${k.gegeben} Bettlern gegeben.`, 'Niemand wurde hartherzig fortgeschickt.'] },
    { id: 'allein', titel: 'Die Alm steht – allein', text: 'Die Kammern sind voll, die Dächer dicht, das Tor ist zu. Die Alm hat alles überstanden. Drüben am Sonnberg brennt kein Licht mehr.',
      wenn: () => true, grund: k => [`${k.leute} Leute, Vorräte für ${k.vorratTage} Tage.`, k.abgewiesen ? `${k.abgewiesen} Bittende abgewiesen.` : 'Hilfe wurde weder erbeten noch gegeben.'] },
  ],
};

// Feindarten: Marodeure (hungrig, schwach, scheitern an der Palisade) – und der Soldat mit Dienstkarabiner, falls ihn das Schmuggel-Modul
// (2i_schmuggel.js) nicht schon angelegt hat: den Gewehren der Alm überlegen, Munition unbegrenzt. Es gibt genau eine Art Soldat.
if (BALANCE.kampf) {
  BALANCE.kampf.foes.marodeur = { name: 'Marodeur', plural: ['Marodeur', 'Marodeure'], hp: 60, dmg: 8, range: 1.8, cd: 1.4, speed: 3.7, flee: 0.45, aggro: 5,
    ai: 'soeldner', via: 'pfad', scares: true, wall: 'gap', look: 'marodeur', weapon: 'knueppel',
    sub: 'Ausgehungerter Plünderer', states: { come: 'Kommt den Saumpfad herauf', main: 'Sucht nach Essbarem', loot: 'Räumt die Vorratskammer aus', flee: 'Macht sich davon' },
    text: { warn: 'Abgerissene Gestalten kommen den Saumpfad herauf – Marodeure!', start: 'Marodeure auf der Alm! Sie wollen an die Vorräte.', dead: 'Die Marodeure sind geschlagen.', gone: 'Die Marodeure sind abgezogen.' } };
  if (!BALANCE.kampf.weapons.karabiner) BALANCE.kampf.weapons.karabiner = { name: 'Dienstkarabiner', dmg: 44, range: 32, cd: 2.6, ranged: true, noAmmo: true };
  if (!BALANCE.kampf.foes.soldat) BALANCE.kampf.foes.soldat = { name: 'Soldat', plural: ['Soldat', 'Soldaten'], hp: 120, dmg: 14, range: 1.9, cd: 1.3, speed: 3.5, flee: 0.2, aggro: 10,
    gun: { dmg: 30, range: 30, cd: 3.4, hit: 0.7 },   // Dienstkarabiner: weiter, genauer und härter als das Gewehr der Alm (26 m), nie ohne Munition
    ai: 'soeldner', via: 'pfad', scares: true, wall: 'break', look: 'soldat', weapon: 'saebel',
    sub: 'Soldat der Obrigkeit mit Dienstkarabiner', states: { come: 'Marschiert den Saumpfad herauf', main: 'Vollstreckt den Befehl', loot: 'Beschlagnahmt die Vorräte', wall: 'Bricht die Palisade auf', flee: 'Zieht sich zurück' },
    text: { warn: 'Trommeln vom Saumpfad – Soldaten rücken an!', start: 'Soldaten greifen die Alm an! Bleib in Deckung – ihre Karabiner tragen weiter als eure Gewehre.', dead: 'Die Soldaten sind geschlagen.', gone: 'Die Soldaten ziehen sich zurück.' } };
}

(() => {
  const X = Sim.X, K = BALANCE.krise, JAHRE = K.jahre, NB = K.nachbarn, kf = Sim.kampf || null;
  const KEY = 'almsim.krise.v1';
  const toast = (t, kind) => { if (Sim.S && Sim.S.mode !== 'menu') Bus.emit('toast', t, kind); };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const core = a => a.base === 'vroni' || a.base === 'sepp';
  const val = (v, season) => typeof v === 'number' ? v : v && v[season] !== undefined ? v[season] : undefined;
  let F = {}, tick = 0, schadT = 0, accTag = 0, accDt = 0, hasStore = true;
  const fresh = () => ({ on: { jahre: false, obrigkeit: false, nachbarn: false }, jahr: { art: 'normal', n: 1 }, next: null, plan: [], omen: [], told: {}, clock: 0,
    schnee: 0, ext: 0, sperre: 0, auto: false, weg: false, lager: {}, soll: {}, ob: { rel: 0, schutz: 0, tag: 0 }, ford: null, quart: null, fort: [], zug: [], zid: 1,
    nb: {}, ruf: [], rufT: 0, flucht: null, bettel: null, streit: null, alarmplan: true, versteck: {}, wald: [], verst: null, bil: {}, rache: 0, vor: {} });
  const any = Y => Y.on.jahre || Y.on.obrigkeit || Y.on.nachbarn;
  const bil = (Y, k, n = 1) => { Y.bil[k] = (Y.bil[k] || 0) + n; };
  const count = (k, n = 1) => { bil(Sim.S.krise, k, n); Sim.addStat('krise.' + k, n); };
  // höchstens max gleichartige Meldungen je Spieltag (viele Dächer, viele Häuser gleichen Namens)
  const daily = (Y, key, max) => { const S = Sim.S; if (Y.vor.tag !== S.day) Y.vor = { tag: S.day, n: {} }; Y.vor.n[key] = (Y.vor.n[key] || 0) + 1; return Y.vor.n[key] <= max; };
  const gewissen = (Y, n) => { Y.bil.gewissen = clamp((Y.bil.gewissen || 0) + n, -100, 100); };

  // ------------------------------- Jahrgänge --------------------------------
  const jahrDef = Y => JAHRE[Y.jahr.art] || JAHRE.normal;
  function calc() {
    const S = Sim.S, Y = S && S.krise; F = {};
    if (!Y) return;
    if (Y.on.jahre) { const f = jahrDef(Y).f || {}; for (const k in f) { const v = val(f[k], S.season); if (v !== undefined) F[k] = v; } }
    if (Y.schnee > 0) F.wege = 1 - K.wege.brems * clamp(Y.schnee, 0, 1);
  }
  const faktor = key => { const v = F[key]; return v === undefined ? 1 : v; };
  Bus.on('state:new', () => { tick = 0; schadT = 0; accTag = accDt = 0; hasStore = true; calc(); });
  function roll() {
    const kf2 = Sim.diff('krise'), keys = Object.keys(JAHRE), w = k => JAHRE[k].w * (JAHRE[k].hart ? kf2 : 1);
    let r = Math.random() * keys.reduce((s, k) => s + Math.max(0, w(k)), 0);
    for (const k of keys) if ((r -= Math.max(0, w(k))) < 0) return k;
    return 'normal';
  }
  function omen(Y, text, zu) {
    const z = { text, zu, tag: Sim.S.day }; Y.omen.push(z); if (Y.omen.length > 6) Y.omen.shift();
    toast(text, zu === 'jetzt' ? undefined : 'warn'); Bus.emit('krise:omen', z);
  }
  function setJahr(art, next) {
    const S = Sim.S, Y = S.krise; if (!JAHRE[art]) return false;
    const was = Y.jahr.art; Y.on.jahre = true;
    Y.jahr = { art, n: Y.jahr.n }; Y.told = {}; Y.omen = [];
    if (next !== undefined) { if (Array.isArray(next)) { Y.plan = next.filter(k => JAHRE[k]); Y.next = Y.plan.shift() || null; } else Y.next = JAHRE[next] ? next : null; }
    calc();
    if (JAHRE[art].jetzt && S.season !== 'winter') omen(Y, JAHRE[art].jetzt, 'jetzt');
    Bus.emit('krise:jahr', jahr(), was);
    return true;
  }
  function jahr() {
    const Y = Sim.S.krise, d = jahrDef(Y);
    return { art: Y.on.jahre ? Y.jahr.art : 'normal', n: Y.jahr.n, name: Y.on.jahre ? d.name : JAHRE.normal.name, text: Y.on.jahre ? d.text : '', tageWinter: SEASONS.winter.days + (Y.on.jahre && d.winter ? d.winter.laenger || 0 : 0), aktiv: !!Y.on.jahre };
  }
  // Jahreswechsel im Frühling; die Zeichen kommen im Sommer/Herbst davor
  function turnYear(S, Y) {
    const was = Y.jahr.art;
    Y.jahr = { art: Y.next && JAHRE[Y.next] ? Y.next : 'normal', n: Y.jahr.n + 1 };
    Y.next = Y.plan.length ? Y.plan.shift() : S.mode === 'endless' ? roll() : null;
    Y.told = {}; Y.omen = []; calc();
    const d = jahrDef(Y); if (d.jetzt) omen(Y, d.jetzt, 'jetzt');
    Bus.emit('krise:jahr', jahr(), was);
  }
  function signs(S, Y) {
    const d = jahrDef(Y), nx = Y.next && JAHRE[Y.next];
    if (d.winter && d.omen && !Y.told.w && ((S.season === 'sommer' && S.seasonDay >= SEASONS.sommer.days - 2) || S.season === 'herbst')) { Y.told.w = 1; omen(Y, d.omen, 'winter'); }
    if (nx && nx.omen && !nx.winter && !Y.told.n && S.season === 'herbst' && S.seasonDay >= 1) { Y.told.n = 1; omen(Y, nx.omen, 'jahr'); }
  }
  const setSeason = (S, k) => { if (Sim.jahr && Sim.jahr.setSeason) Sim.jahr.setSeason(k); else { const was = S.season; S.season = k; S.seasonDay = 0; Bus.emit('season', k, was); } };

  // ---------------------------- Vorratsspeicher ------------------------------
  const platz = k => (RES[k] && RES[k].platz) || 1;
  const stores = S => S.buildings.filter(b => b.type === 'speicher' && b.prog >= 1);
  const capOf = (S, ohne) => stores(S).reduce((s, b) => s + (b === ohne ? 0 : Sim.prop(b, 'plaetze') || 0), 0);
  const usedOf = Y => { let s = 0; for (const k in Y.lager) s += Y.lager[k] * platz(k); return s; };
  const storable = k => !!RES[k] && k !== 'taler' && !(RES[k].perish > 0 && RES[k].perish <= BALANCE.dayLength);
  const foodOf = o => FOOD.reduce((s, f) => s + Math.floor(o[f[0]] || 0) * f[1], 0);
  const worth = f => (BALANCE.prices[f[0]] || 0) / f[1];
  const mouths = S => (S.agents.filter(a => !a.arriving).length || 1);
  const mealNeed = S => mouths(S) * BALANCE.eatPerHead * BALANCE.rations[S.ration];
  // Sekunden, die ein Spieltag dieser Jahreszeit wirklich dauert (nachts läuft die Uhr schneller) – Essen und Heizen laufen nach Sekunden
  function tagSek(S, season) {
    const s = SEASONS[season], nf = (S.seasons && s.nightFrom !== undefined ? s.nightFrom : BALANCE.nightFrom) + 0.5, nt = (S.seasons && s.nightTo !== undefined ? s.nightTo : BALANCE.nightTo) - 0.5;
    const fast = clamp(24 - nf + nt, 0, 24);
    return (24 - fast + fast / BALANCE.nightSpeed) * BALANCE.dayLength / 24;
  }
  function move(S, Y, k, n) {   // n > 0: in den Speicher, n < 0: heraus (ohne Platzprüfung)
    if (n > 0) { S.res[k] -= n; Y.lager[k] = (Y.lager[k] || 0) + n; }
    else if (n < 0) { Y.lager[k] += n; S.res[k] = (S.res[k] || 0) - n; if (Y.lager[k] <= 0) delete Y.lager[k]; }
    if (n) Bus.emit('krise:speicher', k, n);
    return n;
  }
  function einlagern(k, n) {
    const S = Sim.S, Y = S.krise; n = Math.trunc(n || 0);
    if (!storable(k) || !n) return 0;
    if (n > 0) { const free = Math.floor((capOf(S) - usedOf(Y) + 1e-9) / platz(k)); return move(S, Y, k, Math.max(0, Math.min(n, Math.floor(S.res[k] || 0), free))); }
    return move(S, Y, k, -Math.min(-n, Y.lager[k] || 0));
  }
  function reserve(k, soll) {
    const Y = Sim.S.krise; if (!storable(k)) return false;
    soll = Math.max(0, Math.round(soll || 0)); if (soll) Y.soll[k] = soll; else delete Y.soll[k];
    return true;
  }
  const speicher = () => { const S = Sim.S, Y = S.krise, cap = capOf(S), used = usedOf(Y); return { n: stores(S).length, cap, used, frei: Math.max(0, cap - used), lager: Object.assign({}, Y.lager), soll: Object.assign({}, Y.soll) }; };
  const hayDay = S => S.cows.length * ((BALANCE.jahr && BALANCE.jahr.hayPerCowDay) || 0) * Sim.diff('hay');
  // Selbsttätiges Einlagern bis zum Sollbestand – aber nur aus Überschüssen: Essen für freiTage, etwas Bauholz und das Heu des Tages bleiben frei
  function autoFill(S, Y) {
    const cap = capOf(S); if (!cap) return;
    let free = cap - usedOf(Y), spare = foodOf(S.res) - mealNeed(S) * tagSek(S, S.season) / BALANCE.eatInterval * K.speicher.freiTage;
    for (const k in Y.soll) {
      if (free < platz(k)) break;
      const fv = (FOOD.find(f => f[0] === k) || [0, 0])[1];
      let n = Math.min(Y.soll[k] - (Y.lager[k] || 0), Math.floor(S.res[k] || 0) - (k === 'bretter' ? K.speicher.freiBretter : k === 'heu' ? Math.ceil(hayDay(S)) : 0), Math.floor(free / platz(k)));
      if (fv) n = Math.min(n, Math.floor(spare / fv));
      if (n >= 1) { move(S, Y, k, n); free -= n * platz(k); if (fv) spare -= n * fv; }
    }
  }
  // Notreserve: Erst wenn die nächste Mahlzeit nicht mehr zu decken ist, gehen die Leute an den Speicher (ebenso Heu und Brennholz)
  function release(S, Y) {
    if (S.eatT < 1 && foodOf(Y.lager) > 0) {
      let short = mealNeed(S) + quartNeed(S, Y) - foodOf(S.res);
      if (short > 0) {
        for (const f of FOOD.slice().sort((a, b) => worth(a) - worth(b))) {
          const n = Math.min(Y.lager[f[0]] || 0, Math.ceil(short / f[1])); if (n <= 0) continue;
          move(S, Y, f[0], -n); short -= n * f[1]; Sim.addStat('krise.reserve', n); Bus.emit('krise:reserve', f[0], n);
          if (short <= 0) break;
        }
        if (Y.told.resTag !== S.day) { Y.told.resTag = S.day; toast('Die offenen Vorräte sind aufgebraucht – deine Leute brechen die Notreserve im Speicher an.', 'warn'); }
      }
    }
    const heat = SEASONS[S.season].heat || 0;
    if (heat && S.heatT < 1 && Y.lager.bretter > 0) {
      const homes = S.buildings.filter(b => b.prog >= 1 && Sim.prop(b, 'housing') && S.agents.some(a => a.home === b.id && !a.arriving)).length, want = Math.ceil(homes * heat) + holzKeep(S);
      if (Math.floor(S.res.bretter) < want) move(S, Y, 'bretter', -Math.min(Y.lager.bretter, want - Math.floor(S.res.bretter)));
    }
    if (Y.lager.heu > 0 && S.seasons && S.season === 'winter' && S.cows.length && S.res.heu < hayDay(S) * 0.1 + 0.5) move(S, Y, 'heu', -Math.min(Y.lager.heu, Math.max(1, Math.ceil(hayDay(S) * 0.5))));
  }
  const holzKeep = S => S.buildings.some(b => b.type === 'holzfaeller' && Sim.usable(b) && b.worker) ? 0 : ((BUILDINGS.holzfaeller.cost || {}).bretter || 0);
  // Schrumpft der Platz (Abriss, Zerstörung), kommt der Überhang zurück ins offene Lager – bei Zerstörung geht ein Teil verloren
  function shrink(S, Y, cap, lossK) {
    let over = usedOf(Y) - cap;
    for (const k of Object.keys(Y.lager)) {
      if (over <= 1e-9) break;
      const n = Math.min(Y.lager[k], Math.ceil(over / platz(k))), lost = Math.floor(n * (lossK || 0));
      Y.lager[k] -= n; if (Y.lager[k] <= 0) delete Y.lager[k];
      S.res[k] = (S.res[k] || 0) + n - lost; over -= n * platz(k);
    }
  }
  Sim.hooks.demolish.push((b, destroyed) => {
    const S = Sim.S, Y = S.krise; if (!Y) return;
    if (b.type === 'speicher' && b.prog >= 1) { shrink(S, Y, capOf(S, b), destroyed ? K.speicher.zerstoert : 0); if (destroyed && S.mode !== 'menu') toast('Der Vorratsspeicher ist zerstört – ein Teil der Vorräte ist verloren.', 'warn'); }
  });
  Bus.on('building:add', b => { if (b.type === 'speicher' && b.staff === undefined) b.staff = 0; });   // gedörrt wird erst, wenn der Spieler jemanden einteilt
  // Vorratsmeister: dörrt Fleisch aus dem Lager und Holunder, den er selbst pflückt
  X.GEWITTER.speicher = { drin: true };   // nur das Holunderpflücken ruht
  X.PLANNERS.speicher = (a, b) => {
    const S = Sim.S, d = Sim.doorOf(b), fl = K.doerr.fleisch.find(k => RES[k] && S.res[k] >= 1);
    const work = s => X.anim('work', K.doerr.zeit, s, { busy: b.id, fx: b.x, fz: b.z, snd: 'stir' });
    if (fl) { const src = Sim.depot(b.x, b.z), sd = src ? Sim.doorOf(src) : d; return [X.go(sd[0], sd[1], 'Holt ' + RES[fl].name), X.act('take', { res: fl, n: 1 }), X.go(d[0], d[1], 'Trägt ' + RES[fl].name + ' zum Speicher'), work('Hängt Fleisch zum Dörren auf'), X.act('deliver', { res: 'doerrfleisch', n: 1 })]; }
    let best = -1, bd = 90;
    if (!X.gewitter()) S.bushes.forEach((bu, i) => { if (bu.n < BALANCE.berriesPerTrip || bu.hold) return; const w = World.bushes[i], dd = dist2(w.x, w.z, b.x, b.z); if (dd < bd) { bd = dd; best = i; } });
    if (best < 0) return dist2(a.x, a.z, d[0], d[1]) > 2.5 ? [X.go(d[0], d[1], 'Geht zum Vorratsspeicher')] : [X.wait(4, 'Sieht nach den Vorräten')];
    S.bushes[best].hold = a.id;
    const w = World.bushes[best], ang = Math.atan2(d[0] - w.x, d[1] - w.z);
    return [X.go(w.x + Math.sin(ang) * 1.8, w.z + Math.cos(ang) * 1.8, 'Geht zum Holunder'), X.anim('gather', 4, 'Pflückt Holunder zum Dörren', { fx: w.x, fz: w.z, snd: 'rustle', draussen: 1 }), X.act('pick', { bush: best }),
      X.go(d[0], d[1], 'Trägt Holunder zum Speicher'), work('Dörrt Holunder'), X.act('cook'), X.act('deliver', { res: 'doerrobst', n: 1 })];
  };

  // ------------------------------ Winterbericht ------------------------------
  function winterbericht() {
    const S = Sim.S, Y = S.krise, d = jahrDef(Y), inW = S.season === 'winter' && S.seasons;
    const all = SEASONS.winter.days + (Y.on.jahre && d.winter ? d.winter.laenger || 0 : 0);
    const winter = inW ? Math.max(0, SEASONS.winter.days - S.seasonDay - S.clock / 24 + (Y.ext || 0)) : all;
    const sek = tagSek(Object.assign({}, S, { seasons: true }), 'winter'), leute = mouths(S) + (Y.quart ? Y.quart.n : 0), vieh = S.cows.length;
    // Essen: Mahlzeit für Mahlzeit durchgerechnet, wie der Kern isst (das Billigste zuerst, aufgerundet)
    const pot = {}; for (const f of FOOD) pot[f[0]] = Math.floor(S.res[f[0]] || 0) + (Y.lager[f[0]] || 0);
    if (Y.on.jahre && S.seasons) { const m = Math.pow(1 - K.maeuse * Sim.diff('spoil'), Math.ceil(winter)); for (const k of ['proviant', 'mehl']) if (pot[k]) pot[k] = (Y.lager[k] || 0) + Math.floor(Math.floor(S.res[k] || 0) * m); }   // die Mäuse fressen mit
    const order = FOOD.slice().sort((a, b) => worth(a) - worth(b)), need = leute * BALANCE.eatPerHead * BALANCE.rations[S.ration], perDay = sek / BALANCE.eatInterval;
    let meals = 0, first = 0;
    for (; meals < 2000 && need > 0; meals++) { let n = need; for (const [k, v] of order) { const t = Math.min(pot[k], Math.ceil(n / v)); if (t > 0 && n > 0) { pot[k] -= t; n -= t * v; if (!meals) first += t * v; } } if (n > 1e-9) break; }
    const essen = { vorrat: foodOf(S.res) + foodOf(Y.lager), proTag: Math.max(need, first) * perDay, tage: need > 0 ? meals / perDay : Infinity };
    const hd = hayDay(S), heuV = (S.res.heu || 0) + (Y.lager.heu || 0), heu = { vorrat: heuV, proTag: hd, tage: hd > 0 ? heuV / hd : Infinity };
    const homes = S.buildings.filter(b => b.prog >= 1 && Sim.prop(b, 'housing') && S.agents.some(a => a.home === b.id && !a.arriving)).length;
    const hf = Math.max(0.1, Sim.diff('heat')) * (Y.on.jahre ? (val((d.f || {}).heizen, 'winter') || 1) : 1), rounds = sek / (BALANCE.heatInterval / hf);
    const ws = SEASONS.winter, nightH = 24 - (ws.nightFrom !== undefined ? ws.nightFrom : BALANCE.nightFrom) + (ws.nightTo !== undefined ? ws.nightTo : BALANCE.nightTo);
    const fires = S.buildings.filter(b => b.type === 'feuerstelle' && b.prog >= 1 && b.on !== false).length * nightH * (BALANCE.fireBoardsPerHour || 0);
    const hTag = Math.ceil(homes * (ws.heat || 0)) * rounds + fires, holzV = Math.max(0, Math.floor(S.res.bretter || 0) + (Y.lager.bretter || 0) - holzKeep(S));
    const holz = { vorrat: holzV, proTag: hTag, tage: hTag > 0 ? holzV / hTag : Infinity };
    let tage = Infinity, worst = 2;
    for (const o of [essen, heu, holz]) {
      o.reicht = o.tage >= winter * K.bericht.puffer; o.stufe = o.reicht ? 2 : o.tage >= winter * K.bericht.knapp ? 1 : 0;
      tage = Math.min(tage, o.tage); worst = Math.min(worst, o.stufe);
    }
    const t = tage === Infinity ? Math.ceil(winter) : Math.floor(tage);
    return { leute, vieh, winter, tage, essen, heu, holz, reicht: worst === 2, ampel: ['rot', 'gelb', 'gruen'][worst],
      text: `Die Vorräte reichen für ${tage === Infinity ? 'den ganzen Winter' : t + (t === 1 ? ' Tag' : ' Tage')} bei ${leute} ${leute === 1 ? 'Menschen' : 'Leuten'} und ${vieh} Stück Vieh – der Winter dauert ${inW ? 'noch ' : ''}${Math.ceil(winter)} ${Math.ceil(winter) === 1 ? 'Tag' : 'Tage'}.` };
  }
  function report(S, Y) {
    const r = winterbericht(), eng = [['essen', 'Essen'], ['heu', 'Heu'], ['holz', 'Brennholz']].filter(q => !r[q[0]].reicht).map(q => q[1]);
    toast('Winterbericht: ' + r.text + (eng.length ? ` Knapp: ${eng.join(', ')}.` : ' Das langt.'), r.reicht ? 'good' : 'warn');
    Bus.emit('krise:bericht', r);
  }

  // ------------------------- Schneelast und Schneeräumen ---------------------
  const roofed = b => { const d = BUILDINGS[b.type]; return b.prog >= 1 && !b.host && !d.open && !d.wall && !d.gate && !d.noSnow && d.h >= 3 && b.type !== 'bruecke'; };
  const able = a => !a.duty && !a.arriving && !(a.sick > 0) && !(a.hp < 0.5) && !a.gast;
  function nearestAble(S, x, z, ok) {
    let best = null, bd = 1e9;
    for (const a of S.agents) { if (!able(a) || (ok && !ok(a))) continue; const d = dist2(a.x, a.z, x, z) + (a.job ? 60 : 0) + (core(a) ? 30 : 0); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  function setDuty(a, duty) { X.releaseHolds(a); a.plan = []; a.carry = null; a.asleep = false; a.duty = duty; }
  function stepSnow(S, Y, dTag, dt) {
    const d = jahrDef(Y), w = Y.on.jahre && S.seasons && S.season === 'winter' ? d.winter : null;
    if (!w) {
      if (Y.schnee > 0 && S.season !== 'winter') { Y.schnee = Math.max(0, Y.schnee - dTag * 1.5); if (!Y.schnee) Y.weg = false; }
      return;
    }
    Y.schnee = Math.min(1, Y.schnee + dTag * (w.wege || 0));
    if (Y.schnee >= 0.6 && !Y.told.weg) { Y.told.weg = 1; toast('Tiefer Schnee: Die Wege sind zugeschneit, jeder Gang dauert doppelt so lang. Lass die Wege freischaufeln (Fenster „Lage“)!', 'warn'); }
    schadT -= dt; const hit = schadT <= 0; if (hit) schadT = K.schnee.takt;
    for (const b of S.buildings.slice()) {
      if (!roofed(b)) continue;
      const was = b.schnee || 0; b.schnee = Math.min(1, was + dTag * (w.last || 0));
      if (was < K.schnee.warn && b.schnee >= K.schnee.warn) { Bus.emit('krise:schneelast', b, 1); if (Y.told.lastTag !== S.day) { Y.told.lastTag = S.day; toast(`Der Schnee liegt schwer auf den Dächern (${Sim.prop(b, 'name')}) – lass sie abschaufeln, bevor die Balken brechen!`, 'warn'); } }
      if (b.schnee >= 1 && hit) {
        const name = Sim.prop(b, 'name'), hp0 = Sim.hpOf(b);
        Sim.addStat('krise.dachschaden', 1); Bus.emit('krise:schneelast', b, 2);
        Sim.damage(b.id, K.schnee.schaden, 'schnee');
        if (!Sim.getB(b.id)) { if (daily(Y, 'sturz', 3)) toast(`${name} ist unter der Schneelast eingestürzt!`, 'warn'); continue; }
        if (hp0 >= 0.5 && Sim.hpOf(b) < 0.5) { b.schnee = K.schnee.rutsch; if (daily(Y, 'bruch', 3)) toast(`Das Dach von ${name} ist unter der Schneelast eingebrochen!`, 'warn'); }
        else if (!Y.told['d' + b.id]) { Y.told['d' + b.id] = 1; if (daily(Y, 'knack', 2)) toast(`Die Dachbalken von ${name} knacken unter dem Schnee – sofort abschaufeln!`, 'warn'); }
      }
    }
  }
  // Aufträge verteilen (einmal je Sekunde): Dächer mit Auftrag bzw. – bei „von selbst räumen“ – mit schwerer Last, dazu die Wege
  function assignSnow(S, Y) {
    const night = X.isNight(), busy = S.agents.filter(a => a.duty && (a.duty.k === 'dach' || a.duty.k === 'weg')), max = Math.max(1, Math.ceil(S.agents.length / 3));
    let n = busy.length;
    for (const b of S.buildings) {
      if (!(b.schnee > 0.05) || !(b.raeum || (Y.auto && b.schnee >= 0.5))) { if (b.raeum && !(b.schnee > 0.05)) delete b.raeum; continue; }
      if (busy.some(a => a.duty.b === b.id) || n >= max || (night && b.schnee < 0.9)) continue;
      const a = nearestAble(S, b.x, b.z); if (!a) break;
      setDuty(a, { k: 'dach', b: b.id }); busy.push(a); n++;
    }
    if (Y.schnee > 0.05 && (Y.weg || (Y.auto && Y.schnee >= 0.5)) && !night && n < max && !busy.some(a => a.duty.k === 'weg')) {
      const c = Sim.depot(0, 0) || { x: 0, z: 0 }, a = nearestAble(S, c.x, c.z); if (a) setDuty(a, { k: 'weg' });
    } else if (Y.schnee <= 0.05) Y.weg = false;
  }
  X.DUTIES.dach = a => {
    const b = Sim.getB(a.duty.b);
    if (!b || !(b.schnee > 0.05)) { if (b) delete b.raeum; a.duty = null; return null; }
    const d = Sim.doorOf(b);
    return [X.go(d[0], d[1], 'Geht zum Schneeräumen'), X.anim('chop', Math.max(4, K.schnee.zeit * b.schnee), 'Schaufelt das Dach ab', { fx: b.x, fz: b.z, busy: b.id }), X.act('krDach', { b: b.id })];
  };
  X.ACTIONS.krDach = (a, st) => { const b = Sim.getB(st.b); if (b) { delete b.schnee; delete b.raeum; Sim.addStat('krise.daecher', 1); Bus.emit('krise:dach', b, a); } a.duty = null; };
  X.DUTIES.weg = a => {
    const S = Sim.S, Y = S.krise;
    if (!(Y.schnee > 0.05)) { Y.weg = false; a.duty = null; return null; }
    const c = Sim.depot(a.x, a.z), d = c ? Sim.doorOf(c) : [a.x, a.z], an = Math.random() * TAU, r = 5 + Math.random() * 14;
    return [X.go(d[0] + Math.sin(an) * r, d[1] + Math.abs(Math.cos(an)) * r, 'Geht Schnee schaufeln'), X.anim('chop', K.wege.zeit, 'Schaufelt die Wege frei', {}), X.act('krWeg')];
  };
  X.ACTIONS.krWeg = () => { const Y = Sim.S.krise; Y.schnee = Math.max(0, Y.schnee - K.wege.schub); if (Y.schnee <= 0.05) { Y.schnee = 0; Y.weg = false; toast('Die Wege sind freigeschaufelt.', 'good'); } calc(); };
  function schaufeln(id) {
    const S = Sim.S; let n = 0;
    for (const b of S.buildings) if ((id === 'all' || b.id === id) && roofed(b) && b.schnee > 0.05) { b.raeum = true; n++; }
    tick = 0; return n;
  }
  // Neuschnee auf einen Schlag (Missionen, Tests): Last auf alle Dächer und Schnee auf die Wege – wirkt auch ohne laufenden harten Winter
  function schneien(dach, wege) {
    const S = Sim.S, Y = S.krise; let n = 0;
    for (const b of S.buildings) if (roofed(b)) { b.schnee = clamp((b.schnee || 0) + (dach || 0), 0, 1); n++; }
    Y.schnee = clamp(Y.schnee + (wege || 0), 0, 1); tick = 0; calc();
    return n;
  }
  const wegeRaeumen = () => { const Y = Sim.S.krise; if (!(Y.schnee > 0.05)) return false; Y.weg = true; tick = 0; return true; };
  const schnee = () => { const S = Sim.S, Y = S.krise; return { wege: Y.schnee, auto: !!Y.auto, wegAuftrag: !!Y.weg, daecher: S.buildings.filter(b => b.schnee > 0.05).map(b => ({ id: b.id, last: b.schnee, auftrag: !!b.raeum })) }; };

  // ---------------------------------- Züge -----------------------------------
  // Figuren, die keine Bewohner sind: Soldaten, Bettler, Flüchtlinge. { id, g: 'trupp' | 'bettel' | 'flucht', art, x, z, hd, anim, path, pi, weg }
  const spot = () => { const S = Sim.S, c = Sim.depot(0, 0) || S.buildings.find(b => b.type === 'almhaus'), d = c ? Sim.doorOf(c) : Sim.MARKET; return [d[0] + 4, d[1] + 5]; };
  function trailDown(fromZ) { const p = []; for (let z = 25; z < X.VALLEY.z; z += 5) if (z > fromZ + 1) p.push([Terrain.pathX(z), z]); p.push([Terrain.pathX(X.VALLEY.z), X.VALLEY.z]); return p; }
  function rand(ang) {
    for (let k = 0; k < 24; k++) {
      const a = ang + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.2;
      for (let r = Terrain.PLAY_R - 6; r > 40; r -= 3) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (Terrain.inPlay(x, z) && !Terrain.isWater(x, z) && !X.blocked(x, z)) return [x, z]; }
    }
    return [Terrain.pathX(22), 22];
  }
  function zugKommt(Y, g, arts, von, sofort) {
    const z0 = spot(), out = [];
    arts.forEach((art, i) => {
      const tx = z0[0] + (i % 3 - 1) * 1.6, tz = z0[1] + Math.floor(i / 3) * 1.6;
      const f = { id: Y.zid++, g, art, x: tx, z: tz, hd: Math.PI, anim: 'idle', path: null, pi: 0, weg: false };
      if (!sofort) {
        if (von) { f.x = von[0] + (i % 2) * 1.2; f.z = von[1] + Math.floor(i / 2) * 1.2; f.path = Sim.findPath(f.x, f.z, tx, tz); }
        else { f.x = Terrain.pathX(X.VALLEY.z) + (i % 2 ? 0.8 : -0.8); f.z = X.VALLEY.z + Math.floor(i / 2) * 2; f.path = X.trailFromValley(tx, tz); }
        f.anim = 'walk';
      }
      Y.zug.push(f); out.push(f);
    });
    return out;
  }
  function zugGeht(Y, g, nach) {
    for (const f of Y.zug) {
      if (f.g !== g) continue;
      f.weg = true; f.pi = 0; f.anim = 'walk';
      f.path = nach ? Sim.findPath(f.x, f.z, nach[0], nach[1]) : Sim.findPath(f.x, f.z, Terrain.pathX(22), 22).concat(trailDown(22));
    }
  }
  const zugDa = (Y, g) => Y.zug.some(f => f.g === g) && !Y.zug.some(f => f.g === g && f.path);
  const zugWeg = (Y, g) => { Y.zug = Y.zug.filter(f => f.g !== g); };
  function stepZug(Y, dt) {
    for (let i = Y.zug.length - 1; i >= 0; i--) {
      const f = Y.zug[i]; if (!f.path) continue;
      // der Trupp der Obrigkeit lässt sich von keiner Wand umlenken; Bettler und Flüchtlinge gehen durchs Tor und bleiben sonst vor der Wand stehen
      if (X.follow(f, f.path, f.g === 'trupp' ? 3.1 : 2.4, dt, 1, f.g === 'trupp')) { f.path = null; f.anim = f.tun || 'idle'; if (f.weg) Y.zug.splice(i, 1); }
    }
  }

  // -------------------------------- Obrigkeit --------------------------------
  const HALTUNG = [[60, /*t*/'gewogen'], [25, /*t*/'wohlwollend'], [-10, /*t*/'gleichgültig'], [-40, /*t*/'misstrauisch'], [-101, /*t*/'feindselig']];
  const haltung = rel => HALTUNG.find(h => rel >= h[0])[1];
  function obrigkeit(delta, grund) {
    const S = Sim.S, Y = S.krise;
    if (typeof delta === 'number' && delta) {
      Y.ob.rel = clamp(Y.ob.rel + delta, -100, 100);
      Bus.emit('krise:obrigkeit', Y.ob.rel, delta, grund || '');
    }
    return { rel: Y.ob.rel, haltung: haltung(Y.ob.rel), schutz: Math.max(0, Y.ob.schutz - S.day), aktiv: !!Y.on.obrigkeit };
  }
  const hab = (S, Y, k) => k === 'kuh' ? S.cows.filter(c => !c.thief && !c.abtrieb).length : Math.floor(S.res[k] || 0) + (Y.lager[k] || 0);
  function nimm(S, Y, k, n) {   // erst aus dem offenen Lager, dann aus dem Speicher; Kühe ziehen mit dem Trupp ab
    if (k === 'kuh') { let got = 0; for (const c of S.cows.filter(c => !c.thief && !c.abtrieb).slice(0, n)) { Sim.removeCow(c, 'requiriert'); Bus.emit('krise:kuh', c); got++; } return got; }
    const a = Math.min(n, Math.floor(S.res[k] || 0)); S.res[k] -= a;
    const b = Math.min(n - a, Y.lager[k] || 0); if (b > 0) { Y.lager[k] -= b; if (Y.lager[k] <= 0) delete Y.lager[k]; }
    if (k === 'milch') X.trimMilk();
    return a + b;
  }
  function makeListe(S, Y, k) {
    const L = {}, q = K.ford.anteil * Sim.diff('fordern') * clamp(1 - Y.ob.rel / 250, 0.6, 1.4) * (k || 1);
    for (const w of K.ford.waren) if (RES[w] && hab(S, Y, w) >= 4) L[w] = clamp(Math.round(hab(S, Y, w) * q), 1, K.ford.max);
    if (S.res.taler >= 20) L.taler = clamp(Math.round(S.res.taler * q * 0.8), 1, 80);
    if (hab(S, Y, 'kuh') >= 4) L.kuh = Math.max(1, Math.floor(hab(S, Y, 'kuh') * q * 0.6));
    if (!Object.keys(L).length) L.taler = Math.max(1, Math.min(10, Math.floor(S.res.taler)));
    return L;
  }
  const listText = L => Object.keys(L).map(k => `${L[k]} ${k === 'kuh' ? (L[k] === 1 ? 'Kuh' : 'Kühe') : RES[k].name}`).join(', ');
  function fordere(opt) {
    const S = Sim.S, Y = S.krise; opt = opt || {};
    if (Y.ford) return null;
    Y.on.obrigkeit = true;
    const art = ['abgabe', 'quartier', 'aushebung'].includes(opt.art) ? opt.art : 'abgabe', n = clamp(opt.n || K.ford.n, 2, 8);
    const f = Y.ford = { art, st: 'kommt', n, liste: opt.liste ? Object.assign({}, opt.liste) : null, dauer: opt.frist || K.ford.frist, bis: 0, verh: false, tage: opt.tage || K.ford.quartier[1], t: 0 };
    zugKommt(Y, 'trupp', ['offizier', 'trommler'].concat(Array(Math.max(0, n - 2)).fill('soldat')), null, !!opt.sofort);
    toast(art === 'quartier' ? 'Trommeln vom Saumpfad: Soldaten steigen herauf und suchen Quartier.' : art === 'aushebung' ? 'Trommeln vom Saumpfad: Ein Werbetrupp steigt herauf – sie holen Rekruten.' : 'Trommeln vom Saumpfad: Ein Requirierungstrupp steigt herauf. Was offen herumliegt, werden sie zählen.', 'warn');
    Bus.emit('krise:trommel'); Bus.emit('krise:forderung', f, 'kommt');
    if (opt.sofort) arrive(S, Y, f);
    return f;
  }
  function arrive(S, Y, f) {
    f.st = 'da'; f.bis = S.t + f.dauer;
    if (f.art === 'abgabe' && !f.liste) f.liste = makeListe(S, Y);
    toast(f.art === 'abgabe' ? `Der Offizier verliest die Forderung: ${listText(f.liste)}.` : f.art === 'quartier' ? `Der Offizier verlangt Quartier für ${f.n} Mann, ${f.tage} Tage lang – Betten und Kost.` : 'Der Offizier verlangt einen Knecht oder eine Magd für das Regiment.', 'warn');
    Bus.emit('krise:forderung', f, 'da'); Bus.emit('krise:frage', 'forderung', f);
  }
  function leave(S, Y, f, was) {
    f.st = 'geht'; zugGeht(Y, 'trupp');
    Bus.emit('krise:forderung', f, was);
  }
  // Wer sich für den Rock eignet: kein Kernbewohner, gesund, kein Gast
  const recruit = (S, id) => { const a = id && Sim.getA(id); if (a && !core(a) && !a.gast && !a.arriving) return a; const c = S.agents.filter(q => !core(q) && !q.gast && !q.arriving && !(q.sick > 0)); return c.length ? c.sort((p, q) => (p.job ? 1 : 0) - (q.job ? 1 : 0))[0] : null; };
  function removeAgent(a) { const S = Sim.S, i = S.agents.indexOf(a); if (i < 0) return; X.endDuty(a, 'fort'); X.freeAgent(a); S.agents.splice(i, 1); S.jobT = 0; Bus.emit('agent:remove', a); }
  function conscript(S, Y, a) {
    const T = K.ford.fortTage;
    Y.fort.push({ name: a.name, look: a.base, ...Leute.merk(a), tag: S.day + T[0] + Math.floor(Math.random() * (T[1] - T[0] + 1)), heim: Math.random() < K.ford.heimkehr });
    removeAgent(a); bil(Y, 'eingezogen');
  }
  function liefern(agentId) {
    const S = Sim.S, Y = S.krise, f = Y.ford;
    if (!f || f.st !== 'da') return { ok: false, text: 'Es ist niemand da, der etwas fordert.' };
    if (f.art === 'abgabe') {
      const fehlt = {}; for (const k in f.liste) if (hab(S, Y, k) < f.liste[k]) fehlt[k] = f.liste[k] - hab(S, Y, k);
      if (Object.keys(fehlt).length) return { ok: false, fehlt, text: 'Es fehlt: ' + listText(fehlt) + '.' };
      for (const k in f.liste) nimm(S, Y, k, f.liste[k]);
      Y.ob.schutz = S.day + K.ford.schutz; obrigkeit(12, 'geliefert'); count('geliefert');
      toast(`Geliefert: ${listText(f.liste)}. Der Offizier stellt einen Schutzbrief aus – ${K.ford.schutz} Tage Ruhe vor Plünderern, die Wege bleiben offen.`, 'good');
      leave(S, Y, f, 'geliefert'); return { ok: true, schutz: K.ford.schutz, text: 'Geliefert.' };
    }
    if (f.art === 'quartier') {
      f.st = 'quartier'; Y.quart = { n: f.n, bis: S.day + f.tage, hunger: 0 }; for (const q of Y.zug) if (q.g === 'trupp') q.tun = 'idle';
      toast(`${f.n} Soldaten beziehen Quartier: Sie belegen die Betten und essen mit, ${f.tage} Tage lang.`, 'warn');
      Bus.emit('krise:forderung', f, 'quartier'); return { ok: true, text: 'Die Soldaten beziehen Quartier.' };
    }
    const a = recruit(S, agentId); if (!a) return { ok: false, text: 'Es gibt niemanden, den sie nehmen könnten.' };
    const name = a.name; conscript(S, Y, a); obrigkeit(8, 'rekrut'); count('geliefert');
    toast(Leute.frau(a) ? `${name} zieht mit den Soldaten ins Tal. Ob sie wiederkommt, weiß nur der Herrgott.` : `${name} zieht mit den Soldaten ins Tal. Ob er wiederkommt, weiß nur der Herrgott.`, 'warn');
    leave(S, Y, f, 'geliefert'); return { ok: true, wer: name, text: name + ' ist eingezogen.' };
  }
  function verhandeln() {
    const S = Sim.S, Y = S.krise, f = Y.ford;
    if (!f || f.st !== 'da') return { ok: false, text: 'Es ist niemand da, mit dem sich verhandeln ließe.' };
    if (f.verh) return { ok: false, text: 'Der Offizier lässt nicht noch einmal mit sich reden.' };
    f.verh = true;
    const p = clamp(K.ford.verhandeln + Y.ob.rel / 200 + 0.1 * buende(Y).length, 0.05, 0.95);
    if (Math.random() >= p) {
      obrigkeit(-4, 'verhandelt'); f.bis -= f.dauer * 0.25;
      toast('Der Offizier winkt ab: „Befehl ist Befehl.“ Die Frist wird kürzer.', 'warn');
      Bus.emit('krise:forderung', f, 'verhandelt'); return { ok: false, versucht: true, text: 'Abgelehnt – die Frist wird kürzer.' };
    }
    let text;
    if (f.art === 'abgabe') { for (const k in f.liste) { f.liste[k] = Math.floor(f.liste[k] * K.ford.nachlass); if (f.liste[k] < 1) delete f.liste[k]; } if (!Object.keys(f.liste).length) f.liste.taler = 1; text = `Der Offizier lässt mit sich reden: Er begnügt sich mit ${listText(f.liste)} und wartet länger.`; }
    else if (f.art === 'quartier') { f.tage = Math.max(1, f.tage - 1); f.n = Math.max(2, f.n - 1); const i = Y.zug.findIndex(q => q.g === 'trupp' && q.art === 'soldat'); if (i >= 0 && Y.zug.filter(q => q.g === 'trupp').length > f.n) Y.zug.splice(i, 1); text = `Der Offizier lässt mit sich reden: ${f.n} Mann, ${f.tage} ${f.tage === 1 ? 'Tag' : 'Tage'}.`; }
    else { f.art = 'abgabe'; f.liste = { taler: K.ford.loskauf }; text = `Der Offizier lässt mit sich reden: Für ${K.ford.loskauf} Taler Loskaufgeld bleiben alle daheim.`; }
    f.bis += f.dauer * 0.5; toast(text, 'good');
    Bus.emit('krise:forderung', f, 'verhandelt'); return { ok: true, text };
  }
  // „Wir haben nichts!“ – das Geforderte verschwindet im Versteck (Vieh im Wald), der Trupp durchsucht die Alm
  function verstecken() {
    const S = Sim.S, Y = S.krise, f = Y.ford;
    if (!f || f.st !== 'da' || f.art === 'quartier') return { ok: false, text: 'Jetzt lässt sich nichts verstecken.' };
    if (f.art === 'abgabe') for (const k in f.liste) {
      if (k === 'kuh') { for (const c of S.cows.filter(c => !c.thief && !c.abtrieb).slice(0, f.liste.kuh)) { Sim.removeCow(c, 'versteckt'); Y.wald.push({ id: c.id, name: c.name, hue: c.hue || 0, stall: c.stall }); } continue; }
      const n = Math.min(f.liste[k], hab(S, Y, k)); if (n > 0) { nimm(S, Y, k, n); Y.versteck[k] = (Y.versteck[k] || 0) + n; }
    }
    f.st = 'sucht'; f.t = K.ford.suche; for (const q of Y.zug) if (q.g === 'trupp') q.anim = 'gather';
    toast(f.art === 'abgabe' ? '„Mir ham nix!“ – Die Vorräte sind im Versteck, das Vieh im Wald. Die Soldaten durchsuchen die Alm …' : '„Bei uns is koaner, der taugt!“ – Die Leute verstecken sich im Heu. Die Soldaten durchsuchen die Alm …', 'warn');
    return { ok: true, text: 'Versteckt – die Soldaten suchen.' };
  }
  function stash() { try { const s = Sim.schmuggel && typeof Sim.schmuggel.stash === 'function' && Sim.schmuggel.stash(); return Array.isArray(s) ? s.length > 0 : !!s; } catch (e) { return false; } }
  function searchDone(S, Y, f) {
    const base = K.ford.fund, p = base <= 0 ? 0 : base >= 1 ? 1 : clamp(base - Y.ob.rel / 400 - (stash() ? 0.15 : 0) - (stores(S).length ? 0.08 : 0), 0.05, 0.95);
    const found = Math.random() < p;
    for (const q of Y.zug) if (q.g === 'trupp') q.anim = 'idle';
    if (found) {
      const fine = Math.min(Math.floor(S.res.taler), K.ford.strafe); S.res.taler -= fine;
      const got = Object.keys(Y.versteck).map(k => `${Y.versteck[k]} ${RES[k].name}`).concat(Y.wald.length ? [`${Y.wald.length} ${Y.wald.length === 1 ? 'Kuh' : 'Kühe'}`] : []);
      Y.versteck = {}; for (const o of Y.wald) Bus.emit('krise:kuh', o); Y.wald = [];
      let wer = '';
      if (f.art === 'aushebung') { const a = recruit(S); if (a) { wer = a.name; conscript(S, Y, a); } }
      obrigkeit(-20, 'entdeckt'); count('entdeckt');
      toast(`Entdeckt! Die Soldaten finden das Versteck${got.length ? ' und nehmen alles mit: ' + got.join(', ') : ''}${wer ? ` – ${wer} wird aus dem Heu gezerrt und mitgenommen` : ''}. Dazu ${fine} Taler Strafe.`, 'warn');
      leave(S, Y, f, 'gefunden'); return;
    }
    obrigkeit(-2, 'versteckt'); count('versteckt');
    toast('Die Soldaten finden nichts und ziehen fluchend ab. Sobald sie fort sind, kommt alles aus dem Versteck zurück.', 'good');
    leave(S, Y, f, 'nichts');
  }
  function unhide(S, Y) {
    for (const k in Y.versteck) S.res[k] = (S.res[k] || 0) + Y.versteck[k];
    Y.versteck = {};
    for (const o of Y.wald) {
      const st = o.stall && Sim.getB(o.stall), c = { id: o.id, name: o.name, x: 0, z: 0, hd: Math.random() * TAU, state: 'graze', next: 'graze', anim: 'graze', milk: 0, t: 2, stall: st && st.type === 'stall' ? st.id : null, hold: null, pi: 0, hue: o.hue || 0, path: [] };
      const p = X.pasturePoint(c); c.x = p[0]; c.z = p[1]; S.cows.push(c); Bus.emit('cow:add', c);
    }
    Y.wald = [];
  }
  const soldatKind = () => kf && BALANCE.kampf.foes.soldat ? 'soldat' : 'soeldner';
  function widersetzen() {
    const S = Sim.S, Y = S.krise, f = Y.ford;
    if (!f || !['da', 'sucht', 'quartier'].includes(f.st)) return { ok: false, text: 'Es ist niemand da, dem man sich widersetzen könnte.' };
    const lead = Y.zug.find(q => q.g === 'trupp') || { x: spot()[0], z: spot()[1] }, n = Y.zug.filter(q => q.g === 'trupp').length || f.n;
    zugWeg(Y, 'trupp'); Y.ford = null; Y.quart = null; Y.ob.schutz = 0; unhide(S, Y);
    obrigkeit(Math.min(-40, -50 - Y.ob.rel), 'widersetzt'); count('widersetzt');
    toast('„Von uns kriagts ihr nix!“ – Die Soldaten legen an. Ihre Karabiner tragen weiter als eure Gewehre: Deckung, Palisade und Überzahl entscheiden. Verstärkung ist unterwegs!', 'warn');
    if (kf) {
      kf.spawn(soldatKind(), n, { x: lead.x, z: lead.z, from: 'pfad', quiet: true });
      Y.verst = { t: K.ford.verstT, n: Math.max(2, Math.round(K.ford.verst * Sim.diff('raidSize'))) };
      rufeBund(S, Y, 'requirierung');
    } else { const loss = Math.floor(S.res.taler * 0.4); S.res.taler -= loss; }
    Bus.emit('krise:forderung', f, 'widerstand');
    return { ok: true, n, text: 'Widerstand – die Soldaten greifen an.' };
  }
  // Frist verstrichen: Die Soldaten nehmen sich, was sie finden
  function seize(S, Y, f) {
    if (f.art === 'quartier') { liefern(); return; }
    if (f.art === 'aushebung') { const a = recruit(S); if (a) { const name = a.name; conscript(S, Y, a); toast(`Die Frist ist um: Die Soldaten greifen sich ${name} und ziehen ab.`, 'warn'); } }
    else { const got = {}; for (const k in f.liste) { const n = nimm(S, Y, k, Math.min(f.liste[k], hab(S, Y, k))); if (n) got[k] = n; } toast(`Die Frist ist um: Die Soldaten pfänden, was sie finden${Object.keys(got).length ? ' – ' + listText(got) : ''}. Einen Schutzbrief gibt es dafür nicht.`, 'warn'); }
    obrigkeit(-8, 'gepfaendet'); count('gepfaendet');
    leave(S, Y, f, 'gepfaendet');
  }
  const quartNeed = (S, Y) => Y.quart ? Y.quart.n * BALANCE.eatPerHead * BALANCE.rations[S.ration] : 0;
  Bus.on('eaten', () => {   // Einquartierte essen mit
    const S = Sim.S, Y = S && S.krise; if (!Y || !Y.quart) return;
    let need = quartNeed(S, Y);
    for (const [k, v] of FOOD.slice().sort((a, b) => worth(a) - worth(b))) { const t = Math.min(Math.floor(S.res[k] || 0), Math.ceil(need / v)); if (t > 0 && need > 0) { S.res[k] -= t; need -= t * v; } }
    X.trimMilk();
    if (need > 0.01) { Y.quart.hunger++; const t = Math.min(Math.floor(S.res.taler), 2); S.res.taler -= t; if (Y.quart.hunger % 6 === 1) { obrigkeit(-2, 'quartier'); if (daily(Y, 'quart', 2)) toast('Für die einquartierten Soldaten ist nichts mehr zu essen da – sie nehmen sich Taler aus der Kasse und murren.', 'warn'); } }
  });
  function stepFord(S, Y, dt) {
    const f = Y.ford;
    if (f) {
      if (f.st === 'kommt') { if (zugDa(Y, 'trupp')) arrive(S, Y, f); else if (!Y.zug.some(q => q.g === 'trupp')) Y.ford = null; }
      else if (f.st === 'da') { if (S.t >= f.bis) seize(S, Y, f); }
      else if (f.st === 'sucht') { f.t -= dt; if (f.t <= 0) searchDone(S, Y, f); }
      else if (f.st === 'quartier') {
        S.immT = Math.max(S.immT, 5);   // die Betten sind belegt: solange zieht niemand zu
        if (!Y.quart || S.day >= Y.quart.bis) { Y.quart = null; obrigkeit(6, 'quartier'); bil(Y, 'einquartiert'); toast('Die Soldaten brechen auf. Der Offizier tippt an den Hut: „Ordentliches Haus.“', 'good'); leave(S, Y, f, 'ende'); }
      }
      else if (f.st === 'geht' && !Y.zug.some(q => q.g === 'trupp')) { Y.ford = null; unhide(S, Y); Bus.emit('krise:forderung', f, 'fort'); }
    }
    if (Y.verst) {
      Y.verst.t -= dt;
      if (Y.verst.t <= 0) { const n = Y.verst.n; Y.verst = null; if (kf && Sim.diff('raids') >= 0) kf.spawn(soldatKind(), n, { warn: 20, from: 'pfad' }); }
    }
    // Schutzbrief: Viehdiebe, Söldner und Marodeure lassen die Alm in Ruhe (Wölfe können nicht lesen)
    if (Y.ob.schutz > S.day && S.kampf && kf) {
      const k = S.kampf, human = kind => kind && !kf.defOf(kind).beast && kind !== 'soldat' && kind !== 'zoellner';   // Uniformierte kommen im Auftrag, nicht als Gesindel
      if (k.pending && human(k.pending.kind)) { k.pending = null; toast('Ein Trupp Gesindel sieht den Schutzbrief der Obrigkeit am Tor – und kehrt um.', 'good'); }
      if (human(k.kind)) { k.kind = null; k.next = Math.max(k.next, 300); }
    }
    // Eingezogene kehren heim – oder nicht
    for (let i = Y.fort.length - 1; i >= 0; i--) {
      const o = Y.fort[i]; if (S.day < o.tag || !SEASONS[S.season].trader) continue;
      Y.fort.splice(i, 1);
      if (!o.heim) { bil(Y, 'verloren'); toast(Leute.frau(o) ? `Nachricht aus dem Tal: ${o.name} ist beim Regiment geblieben – sie kommt nicht wieder.` : `Nachricht aus dem Tal: ${o.name} ist beim Regiment geblieben – er kommt nicht wieder.`, 'warn'); continue; }
      const home = Sim.housing().free[0] || Sim.depot(0, 0), d = home ? Sim.doorOf(home) : spot();
      const a = X.addAgent({ name: S.agents.some(q => q.name === o.name) ? X.freshName(Leute.frau(o) ? NAMES.magd : NAMES.knecht, S.agents.map(q => q.name), NAMES.hof) : o.name, g: o.g, haut: o.haut, v: o.v, look: o.look === 'vroni' || o.look === 'sepp' ? 'knecht' : o.look || 'knecht', x: Terrain.pathX(X.VALLEY.z), z: X.VALLEY.z, home: home && Sim.prop(home, 'housing') ? home.id : null });
      a.arriving = true; a.plan = [Object.assign(X.go(d[0], d[1], 'Kehrt vom Regiment heim'), { trail: true }), X.act('arrive')];
      toast(`${a.name} ist vom Regiment entlassen und steigt wieder zur Alm herauf!`, 'good');
    }
  }

  // --------------------------------- Nachbarn --------------------------------
  const NHALT = [[60, /*t*/'verbunden'], [30, /*t*/'freundlich'], [5, /*t*/'gutnachbarlich'], [-15, /*t*/'kühl'], [-101, /*t*/'verfeindet']];
  const buende = Y => Object.keys(Y.nb).filter(id => Y.nb[id].bund && !Y.nb[id].tot);
  const wert = k => k === 'taler' ? 1 : BALANCE.buy[k] || BALANCE.prices[k] || 2;
  function initNb(Y, ids) {
    for (const id in NB) { if (ids && !ids.includes(id)) continue; if (!Y.nb[id]) Y.nb[id] = { rel: NB[id].rel0, not: 0.1, bund: false, tot: false, bitte: null, schuld: 0, guthaben: 0 }; }
  }
  function nbRel(Y, id, d) { const n = Y.nb[id]; if (n) n.rel = clamp(n.rel + d, -100, 100); }
  function nachbar(id) {
    const S = Sim.S, Y = S.krise, n = Y.nb[id], D = NB[id]; if (!n || !D) return null;
    const m = S.agents.find(a => a.duty && a.duty.k === 'bote' && a.duty.nb === id);
    return { id, name: D.name, wer: D.wer, art: D.art, rel: n.rel, haltung: n.tot ? /*t*/'verlassen' : NHALT.find(h => n.rel >= h[0])[1], not: n.not, notText: n.tot ? 'Der Hof ist aufgegeben' : n.not >= 0.8 ? 'am Ende' : n.not >= 0.5 ? 'in Not' : n.not >= 0.3 ? /*t*/'knapp' : /*t*/'versorgt',
      bund: n.bund, tot: n.tot, bitte: n.bitte, bietet: D.bietet.filter(k => RES[k]), braucht: D.braucht.filter(k => RES[k]), schuld: n.schuld, guthaben: n.guthaben, bundAb: D.bund, bote: m ? m.name : null };
  }
  const nachbarn = () => Object.keys(Sim.S.krise.nb).map(nachbar).filter(Boolean);
  // Lage eines Nachbarn festlegen – für die Startaufstellung einer Mission (Vorgeschichte aus dem Fortschrittsspeicher): ohne Meldungen und Folgen
  function stelle(id, o) {
    const Y = Sim.S.krise; if (!NB[id]) return null;
    Y.on.nachbarn = true; initNb(Y, [id]); o = o || {};
    const n = Y.nb[id];
    if (typeof o.rel === 'number') n.rel = clamp(o.rel, -100, 100);
    if (typeof o.not === 'number') n.not = clamp(o.not, 0, 0.99);
    if (o.bund !== undefined) n.bund = !!o.bund;
    if (o.tot !== undefined) { n.tot = !!o.tot; if (n.tot) { n.not = 1; n.bund = false; n.bitte = null; } }
    return nachbar(id);
  }
  const canSend = a => !!a && !core(a) && able(a);
  function bote(id, anl, opt) {
    const S = Sim.S, Y = S.krise, n = Y.nb[id], D = NB[id]; opt = opt || {};
    if (!n || !D || n.tot || !['tausch', 'hilfe', 'bitte', 'wehr', 'buendnis', 'beistand', 'aufnahme'].includes(anl)) return false;
    if (S.agents.some(a => a.duty && a.duty.k === 'bote' && a.duty.nb === id)) return false;   // zu diesem Hof ist schon jemand unterwegs
    const gib = {}; let last = 0;
    for (const k in opt.gib || {}) { const m = Math.floor(opt.gib[k]); if (!(m > 0) || !RES[k]) continue; if (Math.floor(S.res[k] || 0) < m) return false; gib[k] = m; last += m * (k === 'taler' ? 0 : platz(k)); }
    if (last > K.bote.last) return false;
    if ((anl === 'tausch' || anl === 'hilfe') && !Object.keys(gib).length) return false;
    if (anl === 'tausch' && !RES[opt.nimm]) return false;
    if (anl === 'aufnahme' && !(Y.flucht && Y.flucht.st === 'da')) return false;
    let a = opt.wer ? Sim.getA(opt.wer) : null;
    if (!opt.wer) { const p = rand(D.wo); a = nearestAble(S, p[0], p[1], q => !core(q)); }
    if (!canSend(a)) return false;
    for (const k in gib) { S.res[k] -= gib[k]; if (k === 'milch') X.trimMilk(); }
    X.freeAgent(a); setDuty(a, { k: 'bote', nb: id, anl, gib, nimm: opt.nimm || null, was: opt.was || null, st: 'hin', t: 0, erg: null });
    a.carry = Object.keys(gib).length ? 'buendel' : null;
    Sim.addStat('krise.boten', 1);
    toast(`${a.name} macht sich als Bote auf den Weg zum ${D.name}.`);
    return true;
  }
  X.DUTIES.bote = a => {
    const d = a.duty, D = NB[d.nb];
    if (!D) { a.duty = null; return null; }
    if (d.st === 'hin') { const p = rand(D.wo); return [X.go(p[0], p[1], 'Geht als Bote zum ' + D.name), X.act('krDort')]; }
    if (d.st === 'dort') return [X.act('krFort'), X.wait(2, 'Ist beim ' + D.name)];
    const c = Sim.depot(0, 0), p = c ? Sim.doorOf(c) : spot();
    return [X.go(p[0], p[1], 'Kommt vom ' + D.name + ' zurück'), X.act('krHeim')];
  };
  X.ACTIONS.krFort = a => { a.asleep = true; a.anim = 'idle'; };   // jenseits des Kartenrands: nicht zu sehen, nicht zu treffen
  X.ACTIONS.krDort = a => {
    const S = Sim.S, Y = S.krise, d = a.duty; if (!d || d.k !== 'bote') return;
    d.st = 'dort'; d.t = K.bote.zeit * (d.anl === 'beistand' ? 2 : 1); a.carry = null;
    d.erg = antwort(S, Y, d, a);
  };
  // Was der Nachbar sagt – entschieden, wenn der Bote ankommt
  function antwort(S, Y, d, a) {
    const n = Y.nb[d.nb], D = NB[d.nb], out = { ok: false, text: '', bekommt: {} };
    if (!n || n.tot) { out.text = `Der ${D.name} ist verlassen.`; out.bekommt = d.gib; d.gib = {}; return out; }
    const v = Object.keys(d.gib).reduce((s, k) => s + d.gib[k] * wert(k) * (D.braucht.includes(k) ? 1 : 0.6), 0), essen = foodOf(d.gib) + (d.gib.heu || 0) * 0.5;
    if (d.anl === 'tausch') {
      const k = d.nimm;
      if (!D.bietet.includes(k) || (n.not >= 0.6 && FOOD.some(f => f[0] === k))) { out.text = `${D.wer}: „${D.nein}“ – ${RES[k].name} gibt der ${D.name} nicht her.`; out.bekommt = d.gib; d.gib = {}; return out; }
      const m = Math.min(K.bote.last * 2, Math.floor(v / (wert(k) * D.geiz * clamp(1 - n.rel / 300, 0.8, 1.2))));
      if (m < 1) { out.text = `${D.wer} schüttelt den Kopf: Dafür gibt es nichts.`; out.bekommt = d.gib; d.gib = {}; return out; }
      out.ok = true; out.bekommt[k] = m; out.text = `Tausch mit dem ${D.name}: ${listText(d.gib)} gegen ${m} ${RES[k].name}.`; nbRel(Y, d.nb, 2); Sim.addStat('krise.tausch', 1);
    } else if (d.anl === 'hilfe') {
      const gain = clamp(v * (n.not >= 0.4 ? 0.6 : 0.3), 2, 30);
      nbRel(Y, d.nb, gain); n.not = Math.max(0, n.not - essen / 60); n.guthaben += v;
      if (n.bitte && n.bitte.was !== 'wehr') { n.bitte = null; nbRel(Y, d.nb, 4); }
      count('geholfen'); gewissen(Y, 4);
      out.ok = true; out.text = `${D.wer}: „${D.ja === NB.moar.ja ? 'Des vergiss i dir ned.' : 'Vergelt\'s Gott!'}“ – der ${D.name} dankt für ${listText(d.gib)}.`;
    } else if (d.anl === 'bitte') {
      const k = d.was === 'heu' ? 'heu' : d.was === 'holz' ? 'bretter' : 'proviant';
      if (n.rel + n.guthaben / 4 < D.gibt || n.not >= 0.75) { out.text = `${D.wer}: „${D.nein}“`; nbRel(Y, d.nb, -1); return out; }
      const m = clamp(Math.round((10 + n.rel / 3 + n.guthaben / 8) * (n.not >= 0.5 ? 0.5 : 1)), 6, 40);   // wem man geholfen hat, der gibt reichlich – ein Knecht trägt mit
      out.ok = true; out.bekommt[k] = m; n.schuld += m * wert(k); n.guthaben = Math.max(0, n.guthaben - m * wert(k)); nbRel(Y, d.nb, -4);
      out.text = `${D.wer}: „${D.ja}“ – der ${D.name} hilft mit ${m} ${RES[k].name} aus.`;
    } else if (d.anl === 'wehr') {
      if (!(n.bund || n.rel >= 30) || n.not >= 0.8) { out.text = `${D.wer}: „${D.nein}“ – vom ${D.name} kommt niemand.`; return out; }
      out.ok = true; out.wehr = D.wehr; nbRel(Y, d.nb, -3); out.text = `${D.wer} schickt ${D.wehr} ${D.wehr === 1 ? 'Mann' : 'Leute'} zur Verteidigung mit.`;
    } else if (d.anl === 'buendnis') {
      if (n.rel < D.bund) { out.text = `${D.wer}: „Mir kennan uns no z\'weng.“ – für ein Bündnis fehlt Vertrauen (Beziehung ${Math.round(n.rel)}, nötig ${D.bund}).`; return out; }
      out.ok = true; n.bund = true; Sim.addStat('krise.buendnis', 1); Bus.emit('krise:bund', d.nb, true);
      out.text = `Handschlag mit dem ${D.name}: Wenn hier oder drüben die Sturmglocke geht, kommt der andere zu Hilfe.`;
    } else if (d.anl === 'beistand') {
      out.ok = true; nbRel(Y, d.nb, 12); n.not = Math.max(0, n.not - 0.1); if (n.bitte && n.bitte.was === 'wehr') n.bitte = null; count('geholfen'); gewissen(Y, 3);
      if (kf && Math.random() < 0.15) { out.wund = true; }
      out.text = `${a.name} hat dem ${D.name} gegen die Plünderer beigestanden${out.wund ? ' – und kommt mit einer Schramme zurück' : ''}.`;
    } else if (d.anl === 'aufnahme') {
      if (n.rel < 15 || n.not >= 0.5) { out.text = `${D.wer}: „${D.nein}“ – der ${D.name} kann niemanden aufnehmen.`; return out; }
      out.ok = true; out.aufnahme = true; out.text = `${D.wer}: „${D.ja}“ – der ${D.name} nimmt die Flüchtlinge auf.`;
    }
    d.gib = {};
    return out;
  }
  X.ACTIONS.krHeim = a => {
    const S = Sim.S, Y = S.krise, d = a.duty; a.carry = null;
    if (!d || d.k !== 'bote') return;
    a.duty = null; a.status = 'Ist als Bote zurück';
    const e = d.erg || { ok: false, text: '', bekommt: {} };
    for (const k in e.bekommt) { S.res[k] = (S.res[k] || 0) + e.bekommt[k]; }
    if (e.wehr) verbuendete(d.nb, e.wehr);
    if (e.wund && kf) kf.hurtAgent(a, 30, 'kampf');
    if (e.aufnahme && Y.flucht && Y.flucht.st === 'da') { const n = Y.flucht.n; zugGeht(Y, 'flucht', rand(NB[d.nb].wo)); Y.flucht.st = 'geht'; gewissen(Y, n); Bus.emit('krise:fluechtlinge', 'weiter', n); }
    if (e.text) toast(e.text, e.ok ? 'good' : undefined);
    e.anliegen = d.anl; Bus.emit('krise:bote', a, d.nb, e);
  };
  X.DUTY_END.bote = (a, d) => { const S = Sim.S; for (const k in d.gib || {}) S.res[k] = (S.res[k] || 0) + d.gib[k]; if (d.erg) for (const k in d.erg.bekommt || {}) S.res[k] = (S.res[k] || 0) + d.erg.bekommt[k]; a.carry = null; a.asleep = false; };
  function stepBoten(S, dt) {
    for (const a of S.agents) { const d = a.duty; if (d && d.k === 'bote' && d.st === 'dort') { d.t -= dt; if (d.t <= 0) { d.st = 'heim'; a.asleep = false; a.plan = []; a.carry = Object.keys((d.erg && d.erg.bekommt) || {}).length ? 'buendel' : null; } } }
  }
  const gefahr = Y => !!(kf && (kf.threat() || kf.pending())) || !!Y.verst;
  // Verbündete Kämpfer: kommen vom Kartenrand, stehen als Wehrleute bei und gehen heim, wenn Ruhe ist
  function verbuendete(id, n) {
    const S = Sim.S, Y = S.krise, D = NB[id]; if (!D || !(n > 0)) return [];
    const p = rand(D.wo), z = spot(), out = [], ernst = gefahr(Y);
    for (let i = 0; i < n; i++) {
      const w = X.freshPerson(S.agents.map(q => q.name.split(' ')[0]), 'nachbar'), a = X.addAgent({ ...w, name: `${w.name} (${D.name})`, x: p[0] + (i % 2) * 1.2, z: p[1] + Math.floor(i / 2) * 1.2 });
      a.gast = id; a.gastT = 0; a.status = ernst ? 'Eilt zu Hilfe' : 'Sieht nach dem Rechten'; out.push(a);
      // aufgeboten wird nur, wenn (noch) Gefahr ist: Wer erst nach der Entwarnung eintrifft, hält nicht wieder Wache, sondern kehrt um (stepGaeste)
      if (kf && ernst) { kf.muster(a.id); kf.order([a.id], { move: [z[0] + i * 1.5 - 2, z[1] + 2] }); }
    }
    toast(ernst ? `${n} ${n === 1 ? 'Mann' : 'Leute'} vom ${D.name} ${n === 1 ? 'eilt' : 'eilen'} zu Hilfe!` : `${n} ${n === 1 ? 'Mann' : 'Leute'} vom ${D.name} ${n === 1 ? 'ist' : 'sind'} herübergekommen – es ist alles ruhig, ${n === 1 ? 'er geht' : 'sie gehen'} wieder heim.`, 'good');
    Bus.emit('krise:hilfe', id, out);
    return out;
  }
  function rufeBund(S, Y, grund) {
    if (S.t < Y.rufT) return 0;
    const ids = buende(Y).filter(id => Y.nb[id].not < 0.8); if (!ids.length) return 0;
    Y.rufT = S.t + K.bund.pause;
    for (const id of ids) Y.ruf.push({ nb: id, t: K.bund.zeit, n: NB[id].wehr });
    toast(`Die Sturmglocke ruft die Verbündeten: ${ids.map(id => NB[id].name).join(' und ')} ${ids.length === 1 ? 'schickt' : 'schicken'} Leute.`, 'good');
    return ids.length;
  }
  X.DUTIES.heimzug = a => { const D = NB[a.gast] || { wo: 0 }, p = rand(D.wo); return [X.go(p[0], p[1], 'Geht heim'), X.act('krAb')]; };
  X.ACTIONS.krAb = a => { removeAgent(a); };
  function stepGaeste(S, Y) {
    const calm = !gefahr(Y);
    for (const a of S.agents.slice()) {
      if (!a.gast) continue;
      a.gastT = (a.gastT || 0) + 1; a.ruhe = calm ? (a.ruhe || 0) + 1 : 0;
      const k = a.duty && a.duty.k;
      if (k === 'heimzug' || k === 'down') continue;
      if (k === 'wehr' && a.ruhe < K.bund.bleib && a.gastT < K.bund.max) continue;
      if (k === 'wehr' && kf) kf.dismiss(a.id); else X.endDuty(a, 'heim');
      X.freeAgent(a); a.duty = { k: 'heimzug' }; a.plan = []; a.asleep = false; a.status = 'Geht heim';
    }
  }
  Bus.on('agent:dead', a => { const S = Sim.S, Y = S && S.krise; if (!Y) return; if (a.gast) { nbRel(Y, a.gast, -10); toast(`Ein Helfer vom ${NB[a.gast] ? NB[a.gast].name : 'Nachbarhof'} ist gefallen – das wird man drüben nicht vergessen.`, 'warn'); } else if (any(Y)) bil(Y, 'verloren'); });
  for (const ev of ['agent:died', 'agent:left']) Bus.on(ev, a => { const Y = Sim.S && Sim.S.krise; if (Y && any(Y) && !a.gast) bil(Y, 'verloren'); });
  Bus.on('raid:start', kind => { const S = Sim.S, Y = S && S.krise; if (Y && Y.on.nachbarn && kf && !kf.defOf(kind).beast && S.mode !== 'menu') rufeBund(S, Y, 'ueberfall'); });
  function streit(id) {
    const Y = Sim.S.krise, n = Y.nb[id]; if (!n || n.tot || Y.streit) return false;
    Y.streit = { nb: id, bis: Sim.S.day + 2 };
    toast(`Streit um die Weidegrenze: ${NB[id].wer} behauptet, eure Kühe grasen auf seinem Grund.`, 'warn');
    Bus.emit('krise:frage', 'streit', Y.streit); return true;
  }
  function schlichten(wahl) {
    const S = Sim.S, Y = S.krise, s = Y.streit; if (!s) return { ok: false, text: 'Es gibt keinen Streit.' };
    const D = NB[s.nb], n = Y.nb[s.nb]; let text;
    if (wahl === 'nachgeben') { const h = Math.min(8, Math.floor(S.res.heu || 0)); if (S.res.heu !== undefined) S.res.heu -= h; nbRel(Y, s.nb, 8); text = `Du gibst nach und schickst ${h} Heu als Entschädigung. ${D.wer} ist zufrieden.`; }
    else if (wahl === 'teilen') { const t = Math.min(10, Math.floor(S.res.taler)); S.res.taler -= t; nbRel(Y, s.nb, 3); text = `Ihr setzt gemeinsam einen Grenzstein – das kostet ${t} Taler für den Feldmesser.`; }
    else { nbRel(Y, s.nb, -15); if (n.bund && n.rel < D.bund - 15) { n.bund = false; Bus.emit('krise:bund', s.nb, false); text = `Du bleibst hart. ${D.wer} kündigt das Bündnis auf.`; } else text = `Du bleibst hart. Am ${D.name} ist man verstimmt.`; }
    Y.streit = null; toast(text); return { ok: true, text };
  }
  function untergang(S, Y, id) {
    const n = Y.nb[id], D = NB[id]; if (!n || n.tot) return false;
    n.tot = true; n.not = 1; n.bitte = null; if (n.bund) { n.bund = false; Bus.emit('krise:bund', id, false); }
    bil(Y, 'nachbarnTot'); Bus.emit('krise:untergang', id);
    if (Y.streit && Y.streit.nb === id) Y.streit = null;
    const m = Math.max(2, Math.ceil(D.leute * K.nb.flucht));
    toast(`Der ${D.name} ist aufgegeben! ${D.wer === 'die Schwaiger' ? 'Die Schwaiger haben' : D.wer + ' hat'} alles verloren.${Y.flucht ? '' : ` ${m} Flüchtlinge mit ihren Bündeln kommen auf die Alm zu.`}`, 'warn');
    if (!Y.flucht) { Y.flucht = { von: id, n: m, st: 'kommt', bis: 0 }; zugKommt(Y, 'flucht', Array(m).fill(0).map((q, i) => i % 3 === 2 ? 'kind' : 'fluechtling'), rand(D.wo)); Bus.emit('krise:fluechtlinge', 'kommt', m); }
    return true;
  }
  function not(id, w) {
    const S = Sim.S, Y = S.krise; Y.on.nachbarn = true; initNb(Y);
    const n = Y.nb[id]; if (!n || n.tot) return false;
    n.not = clamp(w === undefined ? 1 : w, 0, 1);
    if (n.not >= 1) return untergang(S, Y, id);
    if (n.not >= K.nb.bitteAb && !n.bitte) ask(S, Y, id);
    return true;
  }
  function ask(S, Y, id, was) {
    const n = Y.nb[id], D = NB[id];
    was = was || (S.season === 'winter' && Math.random() < 0.5 ? 'heu' : 'essen');
    n.bitte = { was, n: was === 'wehr' ? 1 : 4 + D.leute, bis: S.day + K.nb.bitteTage };
    toast(was === 'wehr' ? `Ein Bub vom ${D.name} kommt gerannt: Plünderer am Hof! ${D.wer} bittet um Beistand.` : `Ein Bub vom ${D.name} bringt Nachricht: ${D.wer} bittet um ${n.bitte.n} ${was === 'heu' ? 'Heu' : 'Essen'} – drüben herrscht Not.`, 'warn');
    Bus.emit('krise:frage', 'bitte', { nb: id, bitte: n.bitte });
  }
  function dayNb(S, Y) {
    const d = jahrDef(Y), base = Y.on.jahre ? val(d.not, S.season) || 0 : 0;
    for (const id in Y.nb) {
      const n = Y.nb[id], D = NB[id]; if (!D || n.tot) continue;
      if (n.bitte && S.day > n.bitte.bis) { nbRel(Y, id, n.bitte.was === 'wehr' ? -15 : -5); gewissen(Y, -2); if (n.bitte.was === 'wehr') { n.not = Math.min(1, n.not + 0.15); if (n.bund && n.rel < D.bund - 10) { n.bund = false; Bus.emit('krise:bund', id, false); toast(`${D.wer} kündigt das Bündnis auf – ihr seid nicht gekommen, als die Glocke ging.`, 'warn'); } } else n.not = Math.min(1.2, n.not + 0.08); n.bitte = null; }
      if (S.mode !== 'endless' && !Y.on.jahre) continue;
      if (Y.on.jahre) n.not = clamp(n.not + (base > 0 ? base / D.zaeh : base) + (S.mode === 'endless' ? (Math.random() - 0.5) * 0.03 : 0), 0, 1.2);
      if (n.not >= 1) { untergang(S, Y, id); continue; }
      if (n.not >= K.nb.bitteAb && !n.bitte && Y.told['b' + id] !== S.day - 1) { Y.told['b' + id] = S.day; ask(S, Y, id); }
      if (S.mode !== 'endless') continue;
      if (n.bund && !Y.streit && Math.random() < K.nb.streit) streit(id);
      else if (n.bund && !n.bitte && Math.random() < K.nb.beistand * Sim.diff('krise')) ask(S, Y, id, 'wehr');
    }
    if (Y.streit && S.day > Y.streit.bis) schlichten('hart');
  }
  // Flüchtlinge
  const fluechtlinge = () => { const Y = Sim.S.krise, f = Y.flucht; return f ? { von: f.von, name: NB[f.von] ? NB[f.von].name : '', n: f.n, st: f.st, frist: Math.max(0, f.bis - Sim.S.t), betten: Math.max(0, Sim.housing().cap - Sim.S.agents.length) } : null; };
  function aufnehmen(n) {
    const S = Sim.S, Y = S.krise, f = Y.flucht; if (!f || f.st !== 'da') return 0;
    n = clamp(n === undefined ? f.n : Math.floor(n), 0, f.n); if (!n) return 0;
    const figs = Y.zug.filter(q => q.g === 'flucht');
    for (let i = 0; i < n; i++) {
      const q = figs[i] || { x: spot()[0], z: spot()[1] }, home = Sim.housing().free[0];
      const a = X.addAgent({ ...X.freshPerson(), x: q.x, z: q.z, home: home ? home.id : null });
      a.status = 'Ist aufgenommen'; a.fluechtling = f.von;
      const j = Y.zug.indexOf(figs[i]); if (j >= 0) Y.zug.splice(j, 1);
    }
    count('aufgenommen', n); gewissen(Y, 4 * n); for (const id in Y.nb) nbRel(Y, id, 3);
    const rest = f.n - n; S.jobT = 0;
    toast(`${n} ${n === 1 ? 'Flüchtling bleibt' : 'Flüchtlinge bleiben'} auf der Alm: mehr Hände – und mehr Mäuler.${Sim.housing().cap < S.agents.length ? ' Es fehlen Betten!' : ''}`, 'good');
    if (rest > 0) { count('abgewiesen', rest); gewissen(Y, -2 * rest); zugGeht(Y, 'flucht'); f.st = 'geht'; f.n = rest; } else { zugWeg(Y, 'flucht'); Y.flucht = null; }
    Bus.emit('krise:fluechtlinge', 'aufgenommen', n);
    return n;
  }
  function abweisen(still) {
    const S = Sim.S, Y = S.krise, f = Y.flucht; if (!f || f.st !== 'da') return false;
    count('abgewiesen', f.n); gewissen(Y, (still ? -2 : -5) * f.n); for (const id in Y.nb) nbRel(Y, id, -4);
    if (faktor('bettler') >= 0.6 && Math.random() < K.flucht.rache) Y.rache = S.day + 2;
    toast(still ? 'Die Flüchtlinge haben lange genug gewartet. Sie ziehen stumm weiter ins Tal.' : 'Du schickst die Flüchtlinge fort. Sie ziehen stumm weiter – und im Tal wird man davon reden.', 'warn');
    zugGeht(Y, 'flucht'); f.st = 'geht';
    Bus.emit('krise:fluechtlinge', 'abgewiesen', f.n);
    return true;
  }
  // Bettler und Marodeure
  function bettler(n, opt) {
    const S = Sim.S, Y = S.krise; if (Y.bettel) return null;
    n = clamp(Math.floor(n || 3), 1, 8);
    Y.bettel = { n, st: 'kommt', bis: 0, t: 0 };
    zugKommt(Y, 'bettel', Array(n).fill('bettler'), null, !!(opt && opt.sofort));
    toast(`${n} abgerissene Gestalten kommen den Saumpfad herauf – Bettler aus dem Tal.`);
    Bus.emit('krise:bettler', 'kommt', n);
    return Y.bettel;
  }
  function eatFrom(S, need) { for (const [k, v] of FOOD.slice().sort((a, b) => worth(a) - worth(b))) { const t = Math.min(Math.floor(S.res[k] || 0), Math.ceil(need / v)); if (t > 0 && need > 0) { S.res[k] -= t; need -= t * v; } } X.trimMilk(); }
  function almosen(wahl) {
    const S = Sim.S, Y = S.krise, b = Y.bettel; if (!b || b.st !== 'da') return { ok: false, text: 'Es bettelt gerade niemand.' };
    if (wahl === 'geben' || wahl === 'arbeit') {
      const need = b.n * (wahl === 'geben' ? K.bettel.gabe : K.bettel.arbeitEssen);
      if (foodOf(S.res) < need) return { ok: false, text: 'Dafür ist nicht genug Essen im offenen Lager.' };
      eatFrom(S, need);
      if (wahl === 'geben') { count('gegeben', b.n); gewissen(Y, 2 * b.n); toast('Die Bettler bekommen Suppe und Brot. „Vergelt\'s Gott!“ – sie ziehen weiter.', 'good'); zugGeht(Y, 'bettel'); b.st = 'geht'; Bus.emit('krise:bettler', 'gegeben', b.n); return { ok: true, text: 'Gegeben.' }; }
      b.st = 'arbeit'; b.t = K.bettel.arbeit; for (const q of Y.zug) if (q.g === 'bettel') q.anim = 'chop';
      count('gegeben', b.n); gewissen(Y, b.n); toast('Die Bettler hacken Holz für eine warme Mahlzeit.'); Bus.emit('krise:bettler', 'arbeit', b.n); return { ok: true, text: 'Sie arbeiten für ihr Essen.' };
    }
    count('abgewiesen', b.n); gewissen(Y, -b.n);
    turnAway(S, Y, b, 1); return { ok: true, text: 'Fortgeschickt.' };
  }
  function turnAway(S, Y, b, k) {
    const mad = kf && Math.random() < K.bettel.wut * Math.min(1, faktor('bettler')) * k && !(Y.ob.schutz > S.day);
    if (mad) {
      const lead = Y.zug.find(q => q.g === 'bettel') || { x: spot()[0], z: spot()[1] };
      zugWeg(Y, 'bettel'); Y.bettel = null;
      toast('Der Hunger macht aus Bettlern Plünderer: Sie greifen nach Knüppeln und gehen auf die Vorratskammer los!', 'warn');
      kf.spawn('marodeur', b.n, { x: lead.x, z: lead.z, from: 'pfad', quiet: true });
      Bus.emit('krise:bettler', 'marodeure', b.n); return;
    }
    toast('Die Bettler ziehen mit leeren Händen weiter.'); zugGeht(Y, 'bettel'); b.st = 'geht'; Bus.emit('krise:bettler', 'fort', b.n);
  }
  function stepGroups(S, Y, dt) {
    const b = Y.bettel;
    if (b) {
      if (b.st === 'kommt') { if (zugDa(Y, 'bettel')) { b.st = 'da'; b.bis = S.t + K.bettel.frist; toast('Die Bettler stehen vor dem Almhaus und bitten um Essen.'); Bus.emit('krise:frage', 'bettler', b); } else if (!Y.zug.some(q => q.g === 'bettel')) Y.bettel = null; }
      else if (b.st === 'da') { if (S.t >= b.bis) { gewissen(Y, -Math.ceil(b.n / 2)); turnAway(S, Y, b, 0.6); } }
      else if (b.st === 'arbeit') {
        b.t -= dt;
        if (b.t <= 0) {
          const n = b.n * K.bettel.lohn; S.res.bretter += n; Sim.addStat('produced.bretter', n);
          let stay = '';
          if (Math.random() < K.bettel.bleibt && Sim.housing().free.length) { const h = Sim.housing().free[0], q = Y.zug.find(z => z.g === 'bettel'), a = X.addAgent({ ...X.freshPerson(), x: q ? q.x : spot()[0], z: q ? q.z : spot()[1], home: h.id }); stay = Leute.frau(a) ? ` ${a.name} bleibt als Magd.` : ` ${a.name} bleibt als Knecht.`; if (q) Y.zug.splice(Y.zug.indexOf(q), 1); S.jobT = 0; }
          toast(`Die Bettler haben ${n} Bretter gehackt und ziehen satt weiter.${stay}`, 'good'); for (const q of Y.zug) if (q.g === 'bettel') q.tun = null;
          zugGeht(Y, 'bettel'); b.st = 'geht';
        }
      }
      else if (!Y.zug.some(q => q.g === 'bettel')) Y.bettel = null;
    }
    const f = Y.flucht;
    if (f) {
      if (f.st === 'kommt') { if (zugDa(Y, 'flucht')) { f.st = 'da'; f.bis = S.t + K.flucht.frist; Bus.emit('krise:frage', 'fluechtlinge', f); } else if (!Y.zug.some(q => q.g === 'flucht')) Y.flucht = null; }
      else if (f.st === 'da') { if (S.t >= f.bis) abweisen(true); }
      else if (!Y.zug.some(q => q.g === 'flucht')) Y.flucht = null;
    }
    for (let i = Y.ruf.length - 1; i >= 0; i--) { const r = Y.ruf[i]; r.t -= dt; if (r.t <= 0) { Y.ruf.splice(i, 1); if (Y.nb[r.nb] && !Y.nb[r.nb].tot) { if (gefahr(Y)) verbuendete(r.nb, r.n); else toast(`Die Leute vom ${NB[r.nb].name} kehren auf halbem Weg um – die Gefahr ist vorüber.`); } } }
  }
  if (kf) {
    // Marodeure: wollen ans Essen im offenen Lager (der Speicher ist sicher), scheitern an einer geschlossenen Palisade und ziehen satt wieder ab
    kf.kinds.marodeur = {
      size: () => 2 + Math.floor(Math.random() * 3),
      step(f, dt, S, def, pack) {
        const ai = kf.ai, a = ai.attacker(f, 20) || ai.nearestAgent(f.x, f.z, def.aggro || 5, q => kf.isWehr(q));
        if (a) { ai.fight(f, a, dt, def, 'walk'); return; }
        if (f.state === 'loot') {
          f.anim = 'gather'; f.t -= dt; if (f.t > 0) return;
          let left = K.bettel.raub; const loot = [];
          for (const [k] of FOOD) { const n = Math.min(left, Math.floor(S.res[k] || 0)); if (n > 0) { S.res[k] -= n; left -= n; loot.push({ res: k, n }); } if (left <= 0) break; }
          X.trimMilk();
          if (loot.length) { f.loot = (f.loot || []).concat(loot); Bus.emit('kampf:loot', f, loot); toast(`Marodeure plündern die Vorratskammer: ${loot.map(l => `${l.n} ${RES[l.res].name}`).join(', ')}. Was im Speicher liegt, finden sie nicht.`, 'warn'); }
          f.state = 'flee'; f.out = null; return;
        }
        const alm = Sim.depot(f.x, f.z); if (!alm) { pack.flee = true; return; }
        const d = Sim.doorOf(alm), r = ai.approach(f, d[0] + (f.ox || 0), d[1], 1.8, dt, def);
        if (r === 'da') { f.state = 'loot'; f.t = 6; ai.face(f, alm.x, alm.z); }
        else if (r === 'nein') { f.anim = 'idle'; pack.zu = (pack.zu || 0) + dt; if (pack.zu > 20 * (pack.n || 1) && !pack.flee) { pack.flee = true; toast('Die Marodeure rütteln vergeblich am Tor – die Palisade hält. Sie ziehen ab.', 'good'); } }
      },
      pack(p) { if (p.t > 240 || p.lost >= Math.ceil(p.n / 2)) p.flee = true; },
    };
    if (!kf.kinds.soldat) kf.kinds.soldat = Object.assign({}, kf.kinds.soeldner, { init(f, i) { f.gun = true; if (i === 0) f.role = 'plunder'; } });   // jeder Soldat führt einen Karabiner
  }

  // -------------------------------- Alarmplan --------------------------------
  function ring() {
    const S = Sim.S; if (!X.wallCount()) return false;
    const c = Sim.depot(0, 0); if (!c) return false;
    const d = Sim.doorOf(c);
    return X.pathFoe(Terrain.pathX(26), 26, d[0], d[1]) === null;
  }
  function alarmplan(an) { const Y = Sim.S.krise; if (an !== undefined) Y.alarmplan = !!an; return { an: !!Y.alarmplan, ring: ring() }; }
  Bus.on('kampf:alarm', on => {
    const S = Sim.S, Y = S && S.krise; if (!Y || !any(Y) || !Y.alarmplan || S.mode === 'menu') return;
    if (on) {
      let n = 0;
      for (const b of S.buildings) if (b.type === 'stall' && b.prog >= 1 && !b.shelter && S.cows.some(c => c.stall === b.id)) { Sim.setShelter(b.id, true); b.krAlarm = true; n++; }
      const r = ring();
      if (n || r) toast(`Alarmplan: ${n ? 'Das Vieh kommt in den Stall' : 'Das Vieh steht schon im Stall'}${r ? ', die Palisade ist geschlossen – wer nicht kämpft, bleibt dahinter.' : '. Die Palisade schließt das Almhaus nicht ein!'}`, r ? 'good' : 'warn');
    } else for (const b of S.buildings) if (b.krAlarm) { delete b.krAlarm; if (b.shelter && !X.isNight() && !(S.seasons && S.season === 'winter') && S.weather.type !== 'storm') Sim.setShelter(b.id, false); }
  });

  // --------------------------- Kennzahlen und Enden ---------------------------
  const SUM = ['verloren', 'geholfen', 'abgewiesen', 'gegeben', 'geliefert', 'gepfaendet', 'widersetzt', 'versteckt', 'entdeckt', 'einquartiert', 'eingezogen', 'aufgenommen', 'nachbarnTot'];
  let mem = null;
  const fortschritt = {
    store: { get: () => mem, set: (k, v) => { mem = v; } },   // wie der Browserspeicher der Ansicht: set(schlüssel, wert)
    lesen() { let o = null; try { o = fortschritt.store.get(KEY); } catch (e) { o = null; } if (!o || typeof o !== 'object') o = {}; if (!o.missionen || typeof o.missionen !== 'object') o.missionen = {}; return o; },
    schreiben(o) { try { fortschritt.store.set(KEY, o); return true; } catch (e) { return false; } },
    // hält die Bilanz der laufenden Mission fest (Missionen rufen das beim Sieg auf)
    abschluss(id) { const o = fortschritt.lesen(), k = kennzahlen({ gesamt: false }); o.missionen[id || Sim.S.mission] = k; o.letzte = id || Sim.S.mission; fortschritt.schreiben(o); return k; },
    loeschen() { fortschritt.schreiben({ missionen: {} }); },
  };
  function kennzahlen(opt) {
    const S = Sim.S, Y = S.krise, B = Y.bil, wb = winterbericht();
    const houses = S.buildings.filter(b => !b.host && !BUILDINGS[b.type].open && !BUILDINGS[b.type].wall && !BUILDINGS[b.type].gate && !BUILDINGS[b.type].small && b.prog >= 1);
    const k = { leute: S.agents.filter(a => !a.gast && !a.arriving).length, vieh: S.cows.length, taler: Math.floor(S.res.taler), gewissen: B.gewissen || 0, obrigkeit: Y.ob.rel,
      buendnisse: buende(Y).length, nachbarn: Object.keys(Y.nb).filter(id => !Y.nb[id].tot).length, schulden: Math.round(Object.keys(Y.nb).reduce((s, id) => s + Y.nb[id].schuld, 0)),
      vorratTage: wb.tage === Infinity ? 99 : Math.floor(wb.tage), ampel: wb.ampel, gebaeude: houses.length, ruinen: houses.filter(b => Sim.hpOf(b) < 0.5).length,
      kapelle: S.buildings.some(b => b.type === 'kapelle' && Sim.hpOf(b) >= 0.5), aufgegeben: B.aufgegeben ? 1 : 0 };
    for (const key of SUM) k[key] = B[key] || 0;
    for (const key in B) if (k[key] === undefined) k[key] = B[key];
    if (!opt || opt.gesamt !== false) {   // Vorgeschichte der Kampagne: Summen der abgeschlossenen Missionen (ohne die laufende)
      const o = fortschritt.lesen();
      for (const id in o.missionen) { if (id === S.mission) continue; const m = o.missionen[id]; for (const key of SUM) k[key] += m[key] || 0; k.gewissen = clamp(k.gewissen + (m.gewissen || 0), -100, 100); }
    }
    return k;
  }
  function ende(opt) {
    const k = kennzahlen(opt);
    for (const e of K.enden) if (e.wenn(k)) return { id: e.id, titel: e.titel, text: e.text, grund: e.grund ? e.grund(k).filter(Boolean) : [], kennzahlen: k };
    return null;
  }
  const merke = (key, w) => { Sim.S.krise.bil[key] = w === undefined ? 1 : w; };

  // ------------------------------- Einschalten -------------------------------
  function enable(opt) {
    const S = Sim.S, Y = S.krise;
    if (opt === false) { Y.on = { jahre: false, obrigkeit: false, nachbarn: false }; calc(); Bus.emit('krise:on', Y.on); return Y.on; }
    if (opt === true || opt === undefined) opt = { jahre: true, obrigkeit: true, nachbarn: true };
    if (opt.jahre !== undefined) {
      Y.on.jahre = !!opt.jahre;
      const list = Array.isArray(opt.jahre) ? opt.jahre.filter(k => JAHRE[k]) : typeof opt.jahre === 'string' && JAHRE[opt.jahre] ? [opt.jahre] : null;
      if (list && list.length) { Y.jahr = { art: list[0], n: Y.jahr.n }; Y.plan = list.slice(1); Y.next = Y.plan.shift() || null; }
      else if (Y.on.jahre && !Y.next && S.mode === 'endless') Y.next = roll();
    }
    if (opt.obrigkeit !== undefined) { Y.on.obrigkeit = !!opt.obrigkeit; if (Y.on.obrigkeit && !Y.ob.tag) Y.ob.tag = S.day + K.ford.abTag + Math.floor(Math.random() * 5); }
    if (opt.nachbarn !== undefined) { Y.on.nachbarn = !!opt.nachbarn; if (Y.on.nachbarn) initNb(Y, Array.isArray(opt.nachbarn) ? opt.nachbarn : null); }
    if (typeof opt.rel === 'number') Y.ob.rel = clamp(opt.rel, -100, 100);
    calc();
    const d = jahrDef(Y); if (Y.on.jahre && d.jetzt && !Y.told.jetzt && S.season !== 'winter') { Y.told.jetzt = 1; omen(Y, d.jetzt, 'jetzt'); }
    Bus.emit('krise:on', Y.on);
    return Y.on;
  }
  Sim.hooks.newGame.push((S, mission) => { S.krise = fresh(); S.krise.clock = S.clock; calc(); if (mission.krise && S.mode !== 'menu') enable(mission.krise === true ? undefined : mission.krise); });
  Sim.hooks.migrate.push(S => {
    const f = fresh();
    if (!S.krise || typeof S.krise !== 'object') { S.krise = f; S.krise.clock = S.clock; }
    const Y = S.krise;
    for (const k in f) if (Y[k] === undefined || Y[k] === null && f[k] !== null) Y[k] = f[k];
    for (const k in f.on) if (Y.on[k] === undefined) Y.on[k] = false;
    for (const k in f.ob) if (typeof Y.ob[k] !== 'number') Y.ob[k] = f.ob[k];
    if (!JAHRE[Y.jahr.art]) Y.jahr.art = 'normal';
    for (const k of Object.keys(Y.lager)) if (!RES[k] || !(Y.lager[k] > 0)) delete Y.lager[k];
    for (const id of Object.keys(Y.nb)) if (!NB[id]) delete Y.nb[id];
    if (S.trader && S.trader.prices) for (const k of ['doerrobst', 'doerrfleisch']) if (S.trader.prices[k] === undefined) S.trader.prices[k] = BALANCE.prices[k];
    calc();
  });

  // ---------------------------------- Takt -----------------------------------
  Sim.hooks.market.push(S => {
    const Y = S.krise; if (!Y || !Y.on.jahre) return;
    if (Y.sperre > 0 && S.season === 'fruehling' && S.seasonDay < Y.sperre && !(Y.ob.schutz > S.day)) { toast('Der Saumpfad liegt noch tief unter Schnee – der Händler bleibt aus.', 'warn'); return false; }
    if (faktor('markt') < 1 && !(Y.ob.schutz > S.day) && Math.random() > faktor('markt')) { toast('Der Händler bleibt heute aus: Im Tal ist selber nichts zu holen.', 'warn'); return false; }
  });
  Bus.on('trader:spawn', t => {
    const S = Sim.S, Y = S && S.krise; if (!Y || !Y.on.jahre || !t) return;
    const kb = faktor('kauf'), vk = faktor('verkauf');
    if (kb !== 1) { t.buy = t.buy || {}; for (const k in BALANCE.buy) t.buy[k] = Math.max(1, Math.round((t.buy[k] || BALANCE.buy[k]) * kb)); }
    if (vk !== 1) for (const k in t.prices) t.prices[k] = Math.max(1, Math.round(t.prices[k] * vk));
  });
  Bus.on('season', (now, was) => {
    const S = Sim.S, Y = S && S.krise; if (!Y) return;
    if (Y.on.jahre) {
      const d = jahrDef(Y);
      if (now === 'fruehling' && was === 'winter') { const sp = d.winter ? d.winter.sperre || 0 : 0; turnYear(S, Y); Y.sperre = sp; for (const b of S.buildings) { delete b.schnee; delete b.raeum; } }
      else if (now === 'winter') { Y.ext = d.winter ? d.winter.laenger || 0 : 0; Y.told.wolf = 0; }
      else if (now === 'sommer') Y.sperre = 0;
      if (now !== 'winter') Y.ext = 0;
      signs(S, Y);
    }
    calc();
    if (any(Y) && S.seasons && (now === 'herbst' || now === 'winter') && S.mode !== 'menu') report(S, Y);
  });
  Bus.on('newday', () => {
    const S = Sim.S, Y = S && S.krise; if (!Y || S.mode === 'menu') return;
    if (Y.on.jahre && S.seasons) {
      const d = jahrDef(Y), w = d.winter;
      // harter Winter: kommt früher und bleibt länger
      if (w && S.season === 'herbst' && w.frueh && S.seasonDay >= SEASONS.herbst.days - w.frueh) { toast('Über Nacht ist der Winter eingebrochen – Wochen zu früh!', 'warn'); setSeason(S, 'winter'); }
      else if (w && S.season === 'winter' && Y.ext > 0 && S.seasonDay >= SEASONS.winter.days - 1) { S.seasonDay--; Y.ext--; if (!Y.told.lang) { Y.told.lang = 1; toast('Der Winter will nicht weichen: Es schneit weiter.', 'warn'); } }
      signs(S, Y);
      if (S.season === 'herbst' && S.seasonDay === SEASONS.herbst.days - 1) report(S, Y);
      // Mäuse gehen an alles, was offen liegt
      if ((S.season === 'herbst' || S.season === 'winter') && Sim.diff('spoil') > 0) {
        let lost = 0; const was = []; for (const k of ['proviant', 'mehl']) { const n = Math.floor((S.res[k] || 0) * K.maeuse * Sim.diff('spoil')); if (n > 0) { S.res[k] -= n; lost += n; was.push(`${n} ${RES[k].name}`); } }
        if (lost) { Sim.addStat('krise.maeuse', lost); if (!Y.told.maus || lost >= 4) { Y.told.maus = 1; toast(`Mäuse im Vorrat! Angefressen: ${was.join(', ')}. Was im Vorratsspeicher liegt, ist vor ihnen sicher.`, 'warn'); } }
      }
      if (S.mode === 'endless') {
        if (faktor('brand') > 1 && Sim.events && !Sim.events.busy() && S.weather.rain < 0.1 && Math.random() < 0.07 * (faktor('brand') - 1) * Sim.diff('krise')) {
          const c = S.buildings.filter(b => b.prog >= 1 && !b.host && !BUILDINGS[b.type].open && !BUILDINGS[b.type].fireproof && !BUILDINGS[b.type].fixed && !(b.fire > 0));
          if (c.length && Sim.events.ignite(pick(c).id, 'duerre')) toast('Die Dürre: Ein Funke genügt, und ein Dach steht in Flammen!', 'warn');
        }
        if (!Y.bettel && !Y.ford && !Y.flucht && SEASONS[S.season].trader && !(Y.ob.schutz > S.day) && S.day >= 5 && Math.random() < K.bettel.chance * faktor('bettler') * Sim.diff('krise')) Y.told.bettel = 1;
      }
    }
    if (Y.rache && S.day >= Y.rache) { Y.rache = 0; if (kf && !(Y.ob.schutz > S.day) && Sim.diff('raids') > 0) kf.spawn('marodeur', 3, { warn: 20, from: 'pfad' }); }
    if (Y.on.nachbarn) dayNb(S, Y);
    if (Y.on.obrigkeit && S.mode === 'endless' && Sim.diff('krise') > 0 && Y.ob.tag && S.day >= Y.ob.tag && SEASONS[S.season].trader) Y.told.ford = 1;
  });
  Sim.hooks.update.push((dt, S) => {
    const Y = S.krise; if (!Y || S.mode === 'menu') return;
    let dh = S.frozenClock ? 0 : S.clock - Y.clock; if (dh < 0) dh += 24; if (dh > 0.5) dh = 0; Y.clock = S.clock;
    const dTag = dh / 24;
    if (Y.zug.length) stepZug(Y, dt);
    stepBoten(S, dt);
    if (hasStore) release(S, Y);
    if (Y.on.jahre) {
      const fh = F.holunder;
      if (fh !== undefined && fh !== 1) { const s = SEASONS[S.season], g = (s.grow === undefined ? 1 : s.grow) * (S.seasons && s.holler !== undefined ? s.holler : 1); if (g) for (const b of S.bushes) if (b.n < BALANCE.bushMax) b.t = Math.max(0, b.t + dt * g * (fh - 1)); }
      if (F.heizen > 1 && (SEASONS[S.season].heat || 0) > 0) S.heatT -= dt * (F.heizen - 1);
    }
    accTag += dTag; accDt += dt;
    if (Y.ford || Y.verst || Y.fort.length || Y.ob.schutz > S.day) stepFord(S, Y, dt);
    if (Y.bettel || Y.flucht || Y.ruf.length) stepGroups(S, Y, dt);
    tick -= dt; if (tick > 0) return; tick = 1;
    if (Y.on.jahre) stepSnow(S, Y, accTag, accDt);
    accTag = accDt = 0; hasStore = stores(S).length > 0 || usedOf(Y) > 0;
    calc();
    if (Object.keys(Y.soll).length) autoFill(S, Y);
    const cap = capOf(S); if (usedOf(Y) > cap + 1e-6) shrink(S, Y, cap, 0);
    if (Y.schnee > 0.05 || S.buildings.some(b => b.schnee > 0.05)) assignSnow(S, Y);
    if (S.agents.some(a => a.gast)) stepGaeste(S, Y);
    const quiet = !(kf && (kf.threat() || kf.pending())) && S.clock >= 8 && S.clock < 15 && !Y.ford && !Y.bettel && !Y.flucht;
    if (Y.told.ford && quiet && S.mode === 'endless') { Y.told.ford = 0; const A = K.ford.abstand; Y.ob.tag = S.day + Math.round((A[0] + Math.random() * (A[1] - A[0])) / Math.max(0.5, Sim.diff('krise'))); const r = Math.random(); fordere({ art: r < 0.6 ? 'abgabe' : r < 0.85 ? 'quartier' : 'aushebung' }); }
    else if (Y.told.bettel && quiet && S.mode === 'endless') { Y.told.bettel = 0; bettler(2 + Math.floor(Math.random() * 3)); }
    // harter Winter: Die Wölfe werden dreist
    const w = Y.on.jahre && jahrDef(Y).winter;
    if (w && w.wolf && S.mode === 'endless' && S.seasons && S.season === 'winter' && !Y.told.wolf && S.seasonDay >= 1 && X.isNight() && kf && Sim.diff('raids') > 0 && !kf.threat() && !kf.pending()) {
      Y.told.wolf = 1; toast('Der Hunger treibt die Wölfe bis an die Häuser.', 'warn'); kf.spawn('wolf', K.wolfN, { warn: 12 });
    }
  });

  Sim.krise = { enable, active: () => { const Y = Sim.S && Sim.S.krise; return !!Y && any(Y); }, an: () => Object.assign({}, Sim.S.krise.on),
    jahr, setJahr, faktor, vorzeichen: () => Sim.S.krise.omen.slice(), winterbericht, tagSek: season => tagSek(Sim.S, season || Sim.S.season),
    speicher, einlagern, reserve, storable, schaufeln, schneien, wegeRaeumen, raeumen: an => { Sim.S.krise.auto = !!an; tick = 0; return !!an; }, schnee,
    obrigkeit, fordere, forderung: () => { const S = Sim.S, f = S.krise.ford; return f ? Object.assign({}, f, { frist: f.st === 'da' ? Math.max(0, f.bis - S.t) : 0 }) : null; },
    liefern, verhandeln, verstecken, widersetzen, schutz: () => Math.max(0, Sim.S.krise.ob.schutz - Sim.S.day),
    nachbarn, nachbar, stelle, bote, canSend, buendnis: id => id ? !!(Sim.S.krise.nb[id] && Sim.S.krise.nb[id].bund && !Sim.S.krise.nb[id].tot) : buende(Sim.S.krise), verbuendete, streit, schlichten, not,
    fluechtlinge, aufnehmen, abweisen: () => abweisen(false), bettler, bettelzug: () => { const b = Sim.S.krise.bettel; return b ? Object.assign({}, b, { frist: b.st === 'da' ? Math.max(0, b.bis - Sim.S.t) : 0 }) : null; }, almosen,
    alarmplan, kennzahlen, ende, merke, fortschritt, figuren: () => Sim.S.krise.zug, KEY };
})();
