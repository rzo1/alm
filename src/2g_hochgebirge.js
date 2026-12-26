// ---------------------------------------------------------------------------
// HOCHGEBIRGE (Logik): Gefahren der Landschaft „Hochgebirge“ (Terrain.map.land) – Gletscherspalten mit Bergung, Wettersturz,
// Steinschlagrinnen und Lawinenstriche, längere Heizzeit – dazu Wegsicherung der Steige, Klettersteig, Bergzeug und das Gipfelkreuz (auch
// auf der Alm: dort führt der Gipfelanstieg vom Nordrand auf einen Vorgipfel des Hausbergs). Kein DOM, kein three.js; Zustand in Sim.S.berg.
// Die Karte selbst (Gletscher, Spaltenzonen, Steig, Rinnen, Lahner, Gipfel) liefert 05_terrain.js. Darstellung: 6i_hochgebirge_view.js.
//
// Öffentliche API – Sim.berg (auf der Alm liefern die Abfragen Leerwerte; niemand muss nach der Landschaft fragen):
//   crevasseAt(x, z)        Spaltenzone an dieser Stelle ({ x, z, r, len, rot }) oder null
//   danger(x, z)            { ice, crevasse, rockfall, avalanche } je 0…1 – Gefahr des Ortes für eine Herde oder einen Trupp: Spaltenzone abseits
//                           des Steigs 1, sonst auf dem Eis 0,15; AUF dem Steig in Spaltenabschnitten BALANCE.berg.herd.crev (mit Neuschnee bis 1),
//                           Steinschlag nahe einer Rinne, Lawine nahe einem Lahner (× Neuschnee) – auf dem Steig jeweils × (1 − Sicherung)
//   risk(x, z, e?)          Unfallwahrscheinlichkeit je Sekunde für jemanden, der dort geht (berücksichtigt Steig, Sicherung, Neuschnee,
//                           Nebel, Nässe; mit e = { zeug }: ob er Bergzeug trägt – ohne ist es auf dem Eis ein Vielfaches);
//                           speed(x, z) = Tempofaktor ≥ 1 auf gesicherten Abschnitten (für eigene Läufer anderer Module)
//   check(e, dt, opt)       würfelt für einen fremden Läufer e ({ x, z }; Schaf, Träger …): null oder { kind: 'sturz' | 'verletzt' |
//                           'verirrt', seg, crevasse }. Wer am Seil eines Führers geht, setzt e.seil = true (oder opt.roped) → nie ein Unfall.
//                           Bergzeug: e.zeug bzw. opt.zeug (wahr/falsch); fehlt die Angabe, zählt, ob Bergzeug greifbar ist (Vorrat, Träger in der Nähe).
//   report(kind, ref, x, z, lost)   meldet einen Sturz, den ein anderes Modul selbst abwickelt (Bus 'berg:fall', Statistik)
//   falls()                 Verunglückte, die auf Bergung warten: [{ id, kind: 'agent' | 'gast', ref, x, z, t (Sekunden bis zum Erfrieren), helper }]
//   rescue(fallId?, helferId?)   schickt einen Bewohner mit Seil los (ohne Angaben: nächster Fall, nächster freier Bewohner) → Helfer | null
//                           (im Spiel rückt von selbst jemand aus; autoRescue(false) schaltet das ab)
//   wettersturz(opt)        löst einen Wettersturz aus; opt { warn: Sekunden Vorwarnung (0 = sofort), dur: Dauer } → Zustand
//   storm()                 laufender Wettersturz { phase: 'warn' | 'run', t, dur } oder null;  endStorm() beendet ihn
//   snow()                  Neuschneelage 0…1;  setSnow(v)
//   passOpen()              ist der Übergang (Terrain.pass) begehbar? (kein Wettersturz, nicht tief verschneit, kein Winter; Alm: false)
//   cold()                  Kältebelastung 0…1 für Vieh im Freien (1 während eines Wettersturzes)
//   pathTo(x, z, route, i?) Weg von (x, z) über den Steig 'pass' | 'gipfel' bis zum Wegpunkt i (Vorgabe: Ende) oder null ohne Steig
//   segments()              Abschnitte der Steige: [{ id, name, route, von: [x, z], bis: [x, z], mitte, gefahr, sicher 0…1, zustand 0…1,
//                           arten: { art: zustand }, job: { art, left 0…1 } | null, klettern (Felsabschnitt: nur als Klettersteig gangbar),
//                           offen (gangbar: kein Kletterabschnitt oder Drahtseil ≥ BALANCE.berg.zeug.seil), steil (größte Wegsteigung) }]
//   options(segId)          mögliche Sicherungen: [{ art, name, cost, ok, why, zustand, repair }]
//   secure(segId, art)      Sicherung bauen oder ausbessern (kostet Material, ein Bautrupp steigt auf) → { ok, why }
//   winter() / hit(x, z, k) Verfall anwenden (Winter bzw. Lawine/Steinschlag an einer Stelle) – läuft sonst von selbst
//   kreuz()                 Gipfelkreuz: { st 0…5, stage: 'kein' | 'zimmern' | 'tragen' | 'aufrichten' | 'weihe' | 'steht', progress 0…1,
//                           balken, von, hp, buch (Einträge im Gipfelbuch), fix (wird ausgebessert), x, z, y, name }
//   kreuzStart() / kreuzWeihe() / kreuzHit(schaden) / kreuzRepair()   Vorhaben beginnen, Weihe sofort halten, Blitzschaden, Ausbessern
//                           (kreuzHit während des Aufrichtens – Stufe 3 – wirft die Arbeit um den Anteil „schaden“ zurück)
//   erschlossen()           Erschließung der Stockwerke (Bergalm; auf den anderen Landschaften nur Joch/Gipfel): [{ id: 'alm' | 'hochleger' | 'joch' |
//                           'gipfel', name, zustand ('unerschlossen' | 'schneise' | 'steig' | 'besiedelt' | 'markiert' | 'gesichert' | 'im Bau' | 'kreuz'),
//                           stufe 0…3, hinweis (nächster sinnvoller Schritt) }];  Gipfel: 0 unerschlossen · 1 'klettersteig' (alle Felsabschnitte
//                           tragen ihr Drahtseil) · 2 'im Bau' · 3 'kreuz'; dazu offen (Anstieg gangbar?).
//   offen(id)               ist das Stockwerk nutzbar? 'hochleger': Schneise + Stufen · 'gipfel': der ganze Anstieg ist gangbar (Klettersteig) ·
//                           Abschnitts-Id ('wand', 'grat', …): dieser Abschnitt ist gangbar.  sperre() → { id, name, text } des ersten gesperrten
//                           Kletterabschnitts oder null
//   zeug()                  Bergzeug: { vorrat, unterwegs (ausgeliehen), gesamt, fuehrer (der Bergführer hat eigenes) }
//   gefahr()                Faktor ≥ 1 für Gänge fremder Module über das Joch (2i_schmuggel.js): BALANCE.berg.zeug.schmuggel, wenn kein Bergzeug da ist
//   soemmerung()            Bergalm: { oben, unten (Kühe je Stockwerk), platzOben, platzUnten, bonus (Milchzuschlag der Sommerweide, 0 = gerade keiner) }
//   auftrieb() / abtrieb()  Kühe von den Ställen unten in die am Hochleger umstellen bzw. zurück (Niederleger – Hochleger) → Anzahl
//                           (hinauf nur durch eine freie Schneise: schneiseFrei(); herunter immer)
//   schneiseFrei()          Bergalm: Ist der Steig durch Bannwald und Geländestufe frei von dichtem Wald? (andere Landschaften: true)
//   X                       Innenleben für 2n_saumzug.js (Träger über den Steig): segById, pathTo, pathDown, walk, stormy, tell, dichte, onMountain
//   hazard(kind, id?)       lässt an einer Rinne ('rockfall') bzw. einem Lahner ('avalanche') der Karte etwas abgehen (über Sim.events)
//   guard(slideId)          Schutz eines Lawinenstrichs 0…1 durch Lawinenverbau
// Bus-Ereignisse: 'berg:warnung' (zustand { phase: 'warn', t, dur }) – ein Wettersturz zieht auf · 'berg:wettersturz' ({ phase: 'run', t, dur }, 'start')
//   beim Losbrechen und ({ phase: 'end', over: true }, 'end') am Ende (so versteht es auch 2h_schafe.js: { dur } = Beginn, phase 'end' = vorbei) · 'berg:fall' (fall { kind, ref, x, z, lost, what }, wesen) ·
//   'berg:rescued' (fall, helfer) · 'berg:tot' (fall) · 'berg:pass' (offen) · 'berg:secured' (segId, art) · 'berg:decay' (segId, art, zustand) ·
//   'berg:kreuz' (kreuz()) · 'berg:weihe' (kreuz()) · 'berg:snow' wird nicht gesendet (Sim.berg.snow() abfragen)
// Zustand: S.berg = { snow, ws, falls, nextId, seg: { id: { s: { art: zustand }, job } }, kreuz: { st, t, up, hp, buch, fix, tag }, open, auto,
//   told: { schlüssel: Zeitpunkt, bis zu dem eine Meldung nicht wiederholt wird }, zeugV (Stand der Bergzeug-Migration), aus (ausgeliehene
//   Stücke – verschwindet ein Träger von der Alm, kehrt sein Bergzeug in den Vorrat zurück), … };  S.res.bergzeug;
//   a.zeug (1 = geliehen, 2 = eigenes), a.duty.zg (der Auftrag braucht das Bergzeug noch); Gäste: g.bz (Gipfelzeit schon verlängert)
//   Bewohner: a.duty.k = 'spalte' (liegt in der Spalte) | 'bergung' | 'steigbau' | 'kreuz', a.seilT (bis zu diesem Zeitpunkt S.t am Seil);
//   Kühe: c.kraft (fehlt = 1)
// Statistik: berg.stuerze, berg.gerettet, berg.tote, berg.vieh, berg.wetterstuerze, berg.gesichert, berg.gipfel (Besteigungen), berg.kreuz,
//   berg.abgewiesen (Gipfelgeher, die mangels Klettersteig unten blieben), berg.zeugVerloren, earned.leihzeug
// Zusammenspiel mit 2h_schafe.js (alles defensiv): Wer am Seil des Führers geht (a.roped, Sim.schafe.secured(x, z)), stürzt nicht; Hund und Führer
//   verkürzen die Bergung (Sim.schafe.rescueFactor()); der Bergführer wird für Bergung, Bautrupp und Gipfelkreuz als Erster geholt, solange er
//   weder führt noch mit dem Trieb zieht – sein Auftrag 'fuehrer' ruht so lange (a.duty.back) und lebt danach wieder auf. Für den Trieb nennt
//   danger(x, z) AUF dem Steig die Gefahr des Abschnitts (Spalten mit Neuschnee, Steinschlag) abzüglich der Sicherung.
// Bergalm (land: 'bergalm'): Der Steig beginnt unten an der Alm – Abschnitt 'bannwald' (Gefahr 'wald': seine „Sicherung“ ist die Schneise,
//   die die Holzknechte schlagen) und 'stufe' (Gefahr 'stufe': Stufen und Leitern). Über der Stufe (Terrain.region 'hoch') darf erst gebaut
//   werden, wenn Schneise und Stufen stehen; der Wettersturz gilt nur oberhalb von Terrain.highZ (unten regnet es). Gesicherte Abschnitte
//   (Saumzug, 2n_saumzug.js: Das Material einer Sicherung muss erst hinaufgetragen sein – job.mat, segments()[i].job.wartet; der Bautrupp wartet so lange.)
//   gehen sich für Bewohner wirklich schneller (BALANCE.berg.secure.x.fast). Bus 'berg:erschlossen' (id, zustand); Statistik berg.erschlossen.
// Klettersteig und Bergzeug (BALANCE.berg.zeug):
//   · Der Gipfel ist ein eigener Berg abseits des Jochs; der Anstieg führt vom Joch in Kehren durch Felsstufe ('wand'), Rinne und Grat. Die
//     Felsabschnitte (Terrain: klettern – 'wand' und 'grat', auf der Alm 'schrofen' und 'grat') sind OHNE „Drahtseil und Klammern“ (Zustand
//     ≥ zeug.seil) für alle gesperrt: Kreuzträger, Aufrichten, Ausbessern und Weihe warten mit einer Meldung, der Bautrupp darf nur in den
//     Abschnitt, den er selbst sichert (also von unten nach oben). Verfällt das Seil, ist wieder zu – wer oben ist, steigt noch ab.
//   · Ware „bergzeug“ (Seil, Steigeisen, Pickel): ein Stück je Person, wird nicht verbraucht. Wer nördlich des ersten Spaltenabschnitts
//     bzw. im Fels unterwegs ist, nimmt sich eines aus dem Vorrat (a.zeug = 1) und gibt es nach der Rückkehr zurück; der Bergführer hat
//     eigenes (a.zeug = 2, zählt nicht). Ohne: im Fels geht niemand (Trupps und Träger werden gar nicht erst losgeschickt), auf dem
//     Gletscher droht auch AUF dem Steig der Spaltensturz (zeug.spalte je Sekunde, übrige Spaltengefahr × zeug.crev) und es geht langsamer
//     (zeug.slow). Bei einem Spaltensturz bleibt es mit Wahrscheinlichkeit zeug.lose im Eis.
//   · Andere Module: 2h_schafe.js – danger().crevasse × zeug.herd, wenn am Trupp kein Bergzeug greifbar ist; geführte Wanderer gehen mit
//     Leihzeug des Führers (Bus 'guide:tour' → zeug.leih Taler Aufschlag je Gast, Statistik earned.leihzeug). 27_gaeste.js – Gipfelgeher auf
//     Gletscherkarten bleiben ohne Klettersteig beim Gasthaus (Ziel wird 'einkehr'); mit ihm gehen sie den Anstieg sichtbar (g.kl, am Seil
//     des Führers g.seil) – der Eintrag ins Gipfelbuch fällt, sobald sie oben stehen (g.top). zeug.gipfelZeit gilt nur noch für Gäste alter
//     Spielstände, die ohne g.kl „fort“ sind.
//     2i_schmuggel.js – gefahr(). Auf der Alm werden Gäste zum Hausberg nicht abgewiesen: ohne Klettersteig steigen sie bis unter die Schrofen.
//   · Alte Spielstände (S.berg.zeugV fehlt): zeug.gift Bergzeug, wenn schon ein Steig gesichert oder ein Kreuz begonnen war; steht das Kreuz
//     oder ist es im Bau, bekommen die Felsabschnitte ihr Drahtseil geschenkt.
// Daten: BALANCE.berg; neue Waren „eisen“ und „bergzeug“; Kleinbau „lawinenverbau“; Wetterlage WEATHER.wettersturz; Kern-Haken Sim.hooks.heat / .faith.
// ---------------------------------------------------------------------------
RES.eisen = { name: 'Eisenzeug', group: 'rohstoff', use: 'Drahtseile, Klammern und Beschläge für Steige und Gipfelkreuz', from: 'Händler' }; RES_ORDER.push('eisen');
BALANCE.buy.eisen = 6;
RES.bergzeug = { name: 'Bergzeug', group: 'ausruestung', use: 'Seil, Steigeisen und Pickel – ein Stück je Person für Gletscher und Fels; wird nicht verbraucht, nur ausgeliehen', from: 'Händler' }; RES_ORDER.push('bergzeug');
BALANCE.buy.bergzeug = 10;
WEATHER.wettersturz = { name: 'Wettersturz', cover: 1, rain: 0, dark: 0.5, wind: 2.3, snow: 1, fog: 1 };
if (BALANCE.gaeste && BALANCE.gaeste.weather) BALANCE.gaeste.weather.wettersturz = 0;   // bei Wettersturz steigt kein Wanderer auf
BUILDINGS.lawinenverbau = { name: 'Lawinenverbau', size: [9, 3], h: 2.4, cost: { bretter: 8 }, buildTime: 10, open: true, small: true, cat: 'wehr',
  desc: 'Schneerechen aus Stämmen quer zum Hang. In einem Lawinenstrich gebaut, bremst er Lawinen und Muren – zwei davon halten sie ganz auf.' };
BUILD_ORDER.push('lawinenverbau');
BALANCE.berg = {
  // Brennholz je bewohntem Haus und Heizrunde nach Landschaft (ersetzt SEASONS[k].heat); wsHeat gilt während eines Wettersturzes überall
  heat: { hochgebirge: { fruehling: 0.5, sommer: 0, herbst: 0.6, winter: 1.5 } }, wsHeat: 1,
  regrow: { hochgebirge: 5 },   // so viel langsamer wächst ein gefällter Baum nach (Faktor auf BALANCE.treeRegrow) – Krummholz braucht Jahre
  check: 0.5,              // Prüftakt der Unfälle (s)
  // Spalten: Sturzwahrscheinlichkeit je Sekunde in einer Spaltenzone / sonst auf dem Eis abseits des Steigs; Neuschnee verdeckt (× 1 + snowK · Schnee);
  // freeze = Frist bis zum Erfrieren (s), rescue = Dauer der Bergung am Seil, cowLost = so oft ist ein gestürztes Tier verloren
  fall: { zone: 0.05, ice: 0.0025, snowK: 2, routeW: 3.5, freeze: 300, rescue: 14, cowLost: 0.8, hurt: 35, ruf: 8 },
  // Gefahr je Abschnittsart auf dem Steig (je Sekunde, vor Abzug der Sicherung): p = immer, snow = × Neuschneelage, fog = bei Nebel, wet = Faktor bei Nässe/Schnee
  seg: {
    wald:        { name: 'Bannwald', p: 0, kind: 'verirrt', text: 'Dichter Wald ohne Weg – erst eine Schneise der Holzknechte macht ihn gangbar' },
    stufe:       { name: 'Steilstufe', p: 0.006, wet: 2.5, kind: 'verletzt', text: 'Steile, rutschige Rampe über die Geländestufe – ohne Stufen und Leitern gefährlich, für Vieh und Lasten kein Weg' },
    geroell:     { name: 'Geröll', p: 0, fog: 0.004, kind: 'verirrt', text: 'Im Nebel verliert man den Steig' },
    spalten:     { name: 'Spalten', p: 0, snow: 0.006, fog: 0.003, kind: 'sturz', text: 'Neuschnee verdeckt die Spalten neben dem Steig' },
    lawine:      { name: 'Lawinenstrich', p: 0, snow: 0.004, kind: 'sturz', text: 'Nach Neuschnee gehen Schneebretter ab' },
    steinschlag: { name: 'Steinschlag', p: 0.0012, wet: 2, kind: 'verletzt', text: 'Aus der Rinne kommen Steine' },
    fels:        { name: 'Felsstufe', p: 0.0008, wet: 5, kind: 'verletzt', text: 'Ausgesetzte Kletterei, bei Nässe heikel' },
  },
  // Sicherungen: für welche Gefahr, Material, Arbeit (s), Wirkung 0…1 (mehrere Arten ergänzen sich), Verfall je Winter
  secure: {
    stufen:  { name: 'Stufen und Leitern', for: ['stufe'], cost: { bretter: 16, eisen: 2 }, work: 260, s: 0.92, decay: 0.12, fast: 0.8, desc: 'Holzstufen, Leitern und ein Handlauf: Erst damit kommen Vieh und Lasten über die Stufe – der Hochleger ist erschlossen.' },
    stangen: { name: 'Stangen und Steinmänner', for: ['geroell', 'spalten', 'lawine', 'steinschlag', 'fels'], cost: { bretter: 2 }, work: 60, s: 0.35, decay: 0.35, desc: 'Der Steig bleibt bei Nebel und Neuschnee auffindbar.' },
    seil:    { name: 'Drahtseil und Klammern', for: ['fels', 'steinschlag'], cost: { bretter: 2, eisen: 3 }, work: 150, s: 0.7, decay: 0.2, desc: 'Halt an Felsstufen und in der Rinne.' },
    steg:    { name: 'Leitern und Stege', for: ['spalten'], cost: { bretter: 6, eisen: 1 }, work: 180, s: 0.75, decay: 0.4, desc: 'Sicher über die Spalten, auch wenn Schnee sie verdeckt.' },
    verbau:  { name: 'Lawinenverbau am Steig', for: ['lawine', 'steinschlag'], cost: { bretter: 10 }, work: 240, s: 0.65, decay: 0.25, desc: 'Schneerechen und Fangmauern über dem Steig.' },
    biwak:   { name: 'Biwakschachtel', for: ['geroell', 'spalten', 'lawine', 'steinschlag', 'fels'], cost: { bretter: 12, eisen: 1 }, work: 300, s: 0.1, decay: 0.15, shelter: true, desc: 'Unterstand auf halbem Weg: Schutz bei Wettersturz.' },
  },
  herd: { crev: 0.2 },
  // Sommerweide am Hochleger (Bergalm): Milchzuschlag für Kühe, die oben grasen, in diesen Jahreszeiten
  alp: { milk: 0.35, seasons: ['fruehling', 'sommer'] },
  schneise: 0.35,        // Bergalm: liegt die mittlere Walddichte am Steig durch den Bannwald darunter, gilt die Schneise als geschlagen   // danger().crevasse auf einem ungesicherten Spaltenabschnitt des Steigs ohne Neuschnee (eine Herde geht breiter als ein Mensch)
  guideRescue: 0.7,      // birgt der Bergführer selbst, geht es so viel schneller (wie Sim.schafe.rescueFactor für den Führer)
  // Klettersteig und Bergzeug: seil = ab diesem Zustand von „Drahtseil und Klammern“ ist ein Felsabschnitt (Terrain: klettern) gangbar;
  // fels = Gehtempo im Klettersteig bergauf (abwärts geht es am Seil so flott wie sonst); ohne Bergzeug auf dem Gletscher: slow = Tempo, spalte = Sturzgefahr je Sekunde AUF dem Steig in
  // Spaltenabschnitten, crev = Faktor auf jede Spaltengefahr; lose = so oft bleibt das Bergzeug bei einem Spaltensturz im Eis;
  // herd / schmuggel = Faktor auf die Gefahr für Trieb und Schwärzer, wenn kein Bergzeug da ist; leih = Aufschlag je geführtem Wanderer
  // (Leihzeug); gift = Geschenk an alte Spielstände mit Steig oder Kreuz; gipfelZeit = so viel länger bleiben Gipfelgeher aus (s)
  zeug: { seil: 0.5, fels: 0.8, slow: 0.6, spalte: 0.003, crev: 3, lose: 0.35, herd: 1.5, schmuggel: 1.5, leih: 3, gift: 3, gipfelZeit: 60 },
  crew: 2, hitDecay: 0.5, fast: 0.3, guideK: 1.5,   // Bautrupp, Schaden durch Lawine/Steinschlag, Tempogewinn gesicherter Abschnitte, Arbeitstempo des Bergführers
  // Wettersturz: Vorwarnung (s), Dauer von–bis (s), Chance je Spieltag nach Jahreszeit (nur Hochgebirge, nur Endlosspiel), Neuschnee je Sekunde,
  // Abtauen je Sekunde, Kraftverlust des Viehs im Freien je Sekunde, ab dieser Neuschneelage ist der Pass zu, Faktor auf die Lawinengefahr
  ws: { warn: 40, dur: [240, 900], chance: { fruehling: 0.3, sommer: 0.2, herbst: 0.35, winter: 0 }, gap: 1400, snowUp: 1 / 150,
        melt: { fruehling: 1 / 500, sommer: 1 / 320, herbst: 1 / 600, winter: 0 }, cold: 1 / 420, recover: 1 / 300, passSnow: 0.6, avaK: 3 },
  // Steinschlag an den Rinnen und Lawinen an den Lahnern der Karte: Chance je Spieltag (nur Hochgebirge, nur Endlosspiel)
  // melt = Gletscherschmelze: an heißen, klaren Sommernachmittagen schwillt der Gletscherbach an (Chance je Spieltag, Pegel 0…1)
  hazard: { check: 15, rockfall: 0.5, avalanche: 0.3, near: 26, melt: 0.25, meltLevel: 0.6, meltFrom: 13, meltTo: 18 },
  // Gipfelkreuz: Material, Zimmern (s Arbeit), Balken (Traglasten), Träger, Aufrichten (s Arbeit), Wirkung, Blitzschlag
  // (der Weg auf den Eiskogel ist weit: vier schwere Traglasten für drei Träger – eine Seilschaft und ein Nachzügler)
  kreuz: { cost: { bretter: 12, eisen: 2 }, zimmern: 120, balken: 4, traeger: 3, aufrichten: 300, faith: 95, ruf: 10, fest: 40,
           blitz: 0.04, dmg: 0.4, fix: { bretter: 3, eisen: 1 }, fixWork: 90, gipfelShare: 0.3 },
};

(() => {
  const X = Sim.X, K = BALANCE.berg, F = K.fall, ZG = K.zeug;
  const toast = (t, k) => Bus.emit('toast', t, k);
  const hg = () => !!Terrain.glacier, ba = () => Terrain.highZ !== null;   // hg: Karte mit Gletscher (Hochgebirge, Bergalm); ba: Stockwerke
  const st = () => Sim.S && Sim.S.berg, S0 = () => Sim.S;
  const affordable = c => Object.keys(c).every(k => (Sim.S.res[k] || 0) >= c[k]);
  const pay = c => { for (const k in c) Sim.S.res[k] -= c[k]; };
  const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };

  // ------------------------------ Steig und Abschnitte ---------------------
  let SEGS = null;   // Abschnitte der aktiven Karte: [{ id, def, route, pts }]
  Bus.on('map:build', () => { SEGS = null; });
  function segs() {
    if (SEGS) return SEGS;
    SEGS = []; const R = Terrain.routes;
    for (const rn of ['pass', 'gipfel']) { const r = R[rn]; if (r) for (const d of r.segs) if (!SEGS.some(q => q.id === d.id)) SEGS.push({ id: d.id, def: d, route: rn, pts: r.pts }); }
    return SEGS;
  }
  const segById = id => segs().find(q => q.id === id) || null;
  const segMid = q => q.pts[Math.round((q.def.a + q.def.b) / 2)];
  function segNear(x, z, w) {
    let best = null, bd = w;
    for (const q of segs()) for (let i = q.def.a; i < q.def.b; i++) { const d = segD(x, z, q.pts[i], q.pts[i + 1]); if (d < bd) { bd = d; best = q; } }
    return best;
  }
  function nearIdx(pts, x, z) { let bi = 0, bd = 1e9; for (let i = 0; i < pts.length; i++) { const d = dist2(pts[i][0], pts[i][1], x, z); if (d < bd) { bd = d; bi = i; } } return [bi, bd]; }
  const segState = id => { const B = st(); return B.seg[id] || (B.seg[id] = { s: {}, job: null }); };
  // Sicherheit 0…1 eines Abschnitts: die Wirkungen der Sicherungen (× Zustand) ergänzen sich
  // Walddichte 0…1 entlang eines Abschnitts (Bannwald: die Schneise ist seine Sicherung)
  function dichte(q) { let d = 0, n = 0; for (let i = q.def.a; i < q.def.b; i++) for (const t of [0, 0.5]) { d += X.forestAt(lerp(q.pts[i][0], q.pts[i + 1][0], t), lerp(q.pts[i][1], q.pts[i + 1][1], t)); n++; } return n ? d / n : 0; }
  function sicher(q) {
    if (q.def.gefahr === 'wald') return Sim.S ? clamp(1 - dichte(q), 0, 1) : 0;
    const B = st(), s = B && B.seg[q.id]; if (!s) return 0;
    let k = 1; for (const art in s.s) { const d = K.secure[art]; if (d && d.for.includes(q.def.gefahr)) k *= 1 - d.s * s.s[art]; }
    return Math.min(0.95, 1 - k);
  }
  const foggy = () => stormy();
  const wet = S => S.weather.rain > 0.3 || st().snow > 0.25;
  // Unfallwahrscheinlichkeit je Sekunde auf einem Abschnitt des Steigs
  function segRisk(q) {
    const S = Sim.S, g = K.seg[q.def.gefahr]; if (!g) return 0;
    const p = (g.p || 0) * (g.wet && wet(S) ? g.wet : 1) + (g.snow || 0) * (st().snow > 0.15 ? st().snow : 0) + (foggy(S) ? g.fog || 0 : 0);
    return p * (1 - sicher(q));
  }
  function crevasseAt(x, z) { for (const c of Terrain.crevasses) if (dist2(x, z, c.x, c.z) < c.r) return c; return null; }
  // zeug: Hat, wer hier geht, Bergzeug dabei? (ohne: auf dem Gletscher auch AUF dem Steig Spaltengefahr, überall auf dem Eis ein Vielfaches)
  function riskAt(x, z, zeug) {
    const B = st(); if (!B) return null;
    const q = segNear(x, z, F.routeW), ohne = zeug === false;
    if (q) { let p = segRisk(q); if (ohne && q.def.gefahr === 'spalten') p = p * ZG.crev + ZG.spalte; return p > 0 ? { p, kind: K.seg[q.def.gefahr].kind, seg: q.id } : null; }
    if (Terrain.ice(x, z) < 0.3) return null;
    const c = crevasseAt(x, z);
    return { p: (c ? F.zone : F.ice) * (1 + F.snowK * B.snow) * (ohne ? ZG.crev : 1), kind: 'sturz', crevasse: c };
  }
  function danger(x, z) {
    const B = st(), ice = Terrain.ice(x, z), near = (l, k) => { let m = 0; for (const q of l) { const t = clamp((x - q.x) * -q.dx + (z - q.z) * -q.dz, 0, q.len), d = Math.hypot(x - (q.x - q.dx * t), z - (q.z - q.dz * t)); m = Math.max(m, 1 - smooth(q.w * 0.5, q.w * 0.5 + k, d)); } return m; };
    const c = crevasseAt(x, z), q = B ? segNear(x, z, F.routeW + 1.5) : null, free = q ? 1 - sicher(q) : 1, snow = B ? B.snow : 0;
    const ohne = ice > 0.3 && !zeugNah(x, z) ? ZG.herd : 1;   // ein Trupp ohne Seil und Steigeisen tut sich auf dem Eis schwerer
    const crev = Math.min(1, (q ? (q.def.gefahr === 'spalten' ? Math.min(1, K.herd.crev + (1 - K.herd.crev) * snow) * free : 0) : ice > 0.3 ? (c ? 1 : 0.15) : 0) * ohne);
    return { ice, crevasse: crev, rockfall: near(Terrain.chutes, 8) * free, avalanche: near(Terrain.slides, 10) * (0.3 + 0.7 * snow) * free };
  }
  // Weg über einen Steig: von (x, z) zum Wegpunkt i der Route (unterwegs Befindliche gehen am Steig weiter, auch abwärts)
  function pathTo(x, z, rn, i) {
    const r = Terrain.routes[rn]; if (!r || !r.pts.length) return null;
    const pts = r.pts, to = i === undefined ? pts.length - 1 : clamp(i, 0, pts.length - 1), n = nearIdx(pts, x, z), out = [];
    if (n[1] > 10) { for (const p of Sim.findPath(x, z, pts[0][0], pts[0][1])) out.push(p); for (let k = 1; k <= to; k++) out.push(pts[k]); }
    else if (n[0] <= to) for (let k = n[0]; k <= to; k++) out.push(pts[k]);
    else for (let k = n[0]; k >= to; k--) out.push(pts[k]);
    if (!out.length) out.push(pts[to]);
    return out.map(p => [p[0], p[1]]);   // eigene Punkte: die Wege landen im Spielstand und dürfen sich nichts mit der Karte teilen
  }
  // Abstieg: am Steig hinunter zum Einstieg, von dort wie gewohnt zum Ziel
  function pathDown(x, z, rn, tx, tz) {
    const r = Terrain.routes[rn], pts = r ? r.pts : [], n = pts.length ? nearIdx(pts, x, z) : [0, 1e9];
    if (n[1] > 12) return Sim.findPath(x, z, tx, tz);
    const out = []; for (let k = n[0]; k >= 0; k--) out.push([pts[k][0], pts[k][1]]);
    return out.concat(Sim.findPath(pts[0][0], pts[0][1], tx, tz));
  }
  X.ACTIONS.bergPi = a => { a.pi = 0; };
  const walk = (path, s) => [X.act('bergPi'), Object.assign(X.go(path[path.length - 1][0], path[path.length - 1][1], s), { path, berg: 1 })];
  const onMountain = (a, rn) => { const r = Terrain.routes[rn]; if (!r || !r.pts.length) return false; const n = nearIdx(r.pts, a.x, a.z); return n[1] < 14 && n[0] > 0; };

  // ------------------------- Klettersteig und Bergzeug ----------------------
  // Felsabschnitte der Gipfelroute (Terrain: klettern) sind nur mit „Drahtseil und Klammern“ gangbar; sperre(bis) nennt den ersten
  // Kletterabschnitt ohne Klettersteig (bis = Abschnitt, vor dem die Prüfung endet – der Bautrupp darf in „seinen“ Abschnitt einsteigen)
  const klSegs = () => segs().filter(q => q.def.klettern);
  const segOffen = q => { const B = st(), s = B && B.seg[q.id]; return !!s && s.s.seil >= ZG.seil; };
  function sperre(bis) {
    const t = bis ? segById(bis) : null; if (bis && (!t || t.route !== 'gipfel')) return null;
    for (const q of klSegs()) { if (t && q.def.a >= t.def.a) break; if (!segOffen(q)) return q; }
    return null;
  }
  const sperreText = q => `der Abschnitt „${q.def.name}“ ist nicht gesichert – ohne „${K.secure.seil.name}“ kommt dort niemand hinauf`;
  // Bergzeug: ein Stück je Person, aus dem Vorrat geliehen (a.zeug = 1) und nach der Rückkehr zurückgegeben; der Bergführer hat eigenes (2)
  const isGuide = a => { const Y = Sim.S.schafe; return !!Y && Y.guide === a.id; };
  const vorrat = () => Math.floor(Sim.S.res.bergzeug || 0);
  function takeGear(a) {
    if (a.zeug) return true;
    if (isGuide(a)) { a.zeug = 2; return true; }
    if (vorrat() < 1) return false;
    Sim.S.res.bergzeug -= 1; a.zeug = 1; st().aus = (st().aus || 0) + 1; return true;
  }
  function giveGear(a) { if (a.zeug === 1) { Sim.S.res.bergzeug = (Sim.S.res.bergzeug || 0) + 1; st().aus = Math.max(0, (st().aus || 0) - 1); } delete a.zeug; }
  // ein geliehenes Stück ist weg (im Eis geblieben)
  function loseGear(a) { if (a.zeug !== 1) return false; delete a.zeug; st().aus = Math.max(0, (st().aus || 0) - 1); Sim.addStat('berg.zeugVerloren', 1); return true; }
  // Wer mit geliehenem Bergzeug von der Alm verschwindet (fortgezogen, gefallen, entlassen – gleich durch welches Modul), hat es nicht mitgenommen:
  // Fehlen Träger gegenüber der Zahl der ausgeliehenen Stücke, wandern diese zurück in den Vorrat
  function zeugAbgleich(S, B) { const n = S.agents.filter(a => a.zeug === 1).length; if ((B.aus || 0) > n) S.res.bergzeug = (S.res.bergzeug || 0) + B.aus - n; B.aus = n; }
  // Wo braucht man es? Auf dem Gletschereis und am Steig ab dem ersten Spaltenabschnitt (Gletscherkarten) bzw. ab dem ersten
  // Kletterabschnitt des Gipfelanstiegs (Alm) – also nicht schon auf der Wiese neben dem Gletscher
  let ZONE;
  Bus.on('map:build', () => { ZONE = undefined; });
  function zoneOf() {
    if (ZONE !== undefined) return ZONE;
    const r = Terrain.routes.gipfel, d = r.segs.find(q => q.gefahr === 'spalten') || r.segs.find(q => q.klettern); if (!d) return ZONE = null;
    const Z = { ice: d.gefahr === 'spalten', i: d.a, pts: r.pts, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
    for (let i = d.a; i < r.pts.length; i++) { Z.x0 = Math.min(Z.x0, r.pts[i][0]); Z.x1 = Math.max(Z.x1, r.pts[i][0]); Z.z0 = Math.min(Z.z0, r.pts[i][1]); Z.z1 = Math.max(Z.z1, r.pts[i][1]); }
    return ZONE = Z;
  }
  // m = Abstand, um den jemand die Zone schon wieder verlassen haben muss (Hysterese beim Zurückgeben)
  function imBerg(a, m) {
    const Z = zoneOf(); if (!Z) return false;
    if (Z.ice && Terrain.ice(a.x, a.z) > 0.2) return true;
    const w = 8 + (m || 0); if (a.x < Z.x0 - w || a.x > Z.x1 + w || a.z < Z.z0 - w || a.z > Z.z1 + w) return false;
    for (let i = Z.i; i < Z.pts.length; i++) if (dist2(a.x, a.z, Z.pts[i][0], Z.pts[i][1]) < w) return true;
    return false;
  }
  // braucht ein Auftrag an diesem Abschnitt zwingend Bergzeug? (alles ab dem ersten Kletterabschnitt des Gipfelanstiegs)
  const felsJob = q => { const k = klSegs()[0]; return !!k && q.route === 'gipfel' && q.def.a >= k.def.a; };
  // Ist für einen Trupp an dieser Stelle Bergzeug greifbar? (im Vorrat, oder jemand in der Nähe trägt es)
  const zeugNah = (x, z) => vorrat() >= 1 || Sim.S.agents.some(a => a.zeug && dist2(a.x, a.z, x, z) < 16);
  const zeugStand = () => { const S = Sim.S, out = S.agents.filter(a => a.zeug === 1).length; return { vorrat: vorrat(), unterwegs: out, gesamt: vorrat() + out, fuehrer: S.agents.some(isGuide) }; };
  // Meldungen, die sich wiederholen könnten, höchstens alle vier Minuten
  function tell(key, text) { const B = st(), S = Sim.S; if (!B.told) B.told = {}; if (B.told[key] > S.t) return; B.told[key] = +(S.t + 240).toFixed(0); toast(text, 'warn'); }
  const OHNE = 'Kein Bergzeug im Vorrat – ohne Seil, Steigeisen und Pickel steigt niemand in den Fels (der Händler führt es)';

  // ------------------------------- Helfer ----------------------------------
  // Der Bergführer des Schafe-Moduls (S.schafe.guide) – auch während er an uns ausgeliehen ist
  function guide() { const Y = Sim.S.schafe, a = Y && Y.guide ? Sim.getA(Y.guide) : null; return a || null; }
  // … und ob er gerade abkömmlich ist: sein Auftrag 'fuehrer' läuft, aber er führt niemanden und zieht mit keinem Trieb
  const gipfelGast = () => (Sim.S.guests || []).some(g => g.goal === 'gipfel' && !g.summited && !g.cos);   // Wanderer, die geführt werden wollen, gehen vor
  const guideIdle = a => { const Y = Sim.S.schafe; return !!Y && Y.guide === a.id && !!a.duty && a.duty.k === 'fuehrer' && !Y.tour && !(Y.trieb && Y.trieb.crew && Y.trieb.crew.includes(a.id)) && !gipfelGast(); };
  const fit = (a, sleepOk) => (!a.duty || guideIdle(a)) && !a.arriving && (sleepOk || !a.asleep) && !(a.sick > 0) && !(a.hp < 0.5);
  // Auftrag am Berg beenden: ein ausgeliehener Bergführer nimmt seinen Dienst wieder auf
  function release(a) { const b = a.duty && a.duty.back, Y = Sim.S.schafe; a.duty = b && Y && Y.guide === a.id ? b : null; }
  // Die n geeignetsten Bewohner für einen Auftrag am Berg: der Bergführer zuerst, dann Leute ohne Stelle, dann die nächsten
  function pickCrew(x, z, n, sleepOk) {
    const S = Sim.S, g = guide(), l = S.agents.filter(a => fit(a, sleepOk));
    const score = a => (a === g ? -1e6 : 0) + (a.job ? 400 : 0) + (a.base === 'vroni' ? 800 : 0) + dist2(a.x, a.z, x, z);
    return l.sort((p, q) => score(p) - score(q)).slice(0, n);
  }
  function enlist(a, duty) { X.releaseHolds(a); a.carry = null; a.asleep = false; a.plan = []; if (a.duty && a.duty.k === 'fuehrer') duty.back = a.duty; a.duty = duty; }
  const depotDoor = a => { const d = Sim.depot(a.x, a.z) || Sim.S.buildings.find(b => b.prog >= 1); return d ? Sim.doorOf(d) : [a.x, a.z]; };
  // Gewitter: Wer schon am Steig oder oben auf dem Hochleger ist, kauert sich hin und macht danach weiter (niemand steigt bei Blitz über die
  // Stufe ab, nur weil sein Bett im Tal steht); wer noch unten ist, geht unter Dach
  const droben = (x, z) => ['hoch', 'kar'].includes(Terrain.region(x, z));
  function abwarten(a, rn) {
    const p = onMountain(a, rn) ? null : X.schutz(a);
    return !p || (p[0].k === 'go' && droben(a.x, a.z) && !droben(p[0].x, p[0].z)) ? [X.wait(2, 'Kauert in einer Felsnische, bis das Gewitter vorbei ist')] : p;
  }
  X.GEWITTER_DIENST.steigbau = 'leer'; X.GEWITTER_DIENST.kreuz = 'immer';
  // Rückzug bei Wettersturz: ins Biwak (wenn eines am Steig steht und näher liegt), sonst hinunter zum Einstieg
  function retreat(a, rn) {
    const r = Terrain.routes[rn]; if (!r || !onMountain(a, rn)) return [X.wait(4, 'Wartet, bis sich das Wetter bessert')];
    const n = nearIdx(r.pts, a.x, a.z); let bi = -1;
    for (const q of segs()) { const s = st().seg[q.id]; if (!s || !(s.s.biwak >= 0.5) || !r.segs.some(d => d.id === q.id)) continue; const m = Math.round((q.def.a + q.def.b) / 2); if (Math.abs(m - n[0]) < n[0] && (bi < 0 || Math.abs(m - n[0]) < Math.abs(bi - n[0]))) bi = m; }
    if (bi >= 0) return dist2(a.x, a.z, r.pts[bi][0], r.pts[bi][1]) < 3 ? [X.wait(4, 'Wartet den Wettersturz im Biwak ab')] : walk(pathTo(a.x, a.z, rn, bi), 'Flüchtet ins Biwak');
    return walk(pathTo(a.x, a.z, rn, 0), 'Kehrt vor dem Wettersturz um');
  }
  function stormy() { const B = st(); return !!(B && B.ws && B.ws.phase === 'run'); }
  const upper = z => Terrain.highZ === null || z < Terrain.highZ;   // gilt hier das Hochgebirgswetter?

  // ------------------------------- Stürze ----------------------------------
  const MINE = { spalte: 1, bergung: 1, steigbau: 1, kreuz: 1 };
  function report(kind, ref, x, z, lost, what) {
    const f = { kind, ref: ref && ref.id !== undefined ? ref.id : ref, x, z, lost: !!lost, what: what || 'spalte' };
    Sim.addStat('berg.stuerze', 1); Bus.emit('berg:fall', f, ref); return f;
  }
  function fallRec(kind, e, what) {
    const B = st(), f = { id: B.nextId++, kind, ref: e.id, x: +e.x.toFixed(1), z: +e.z.toFixed(1), t: F.freeze, helper: null, what };
    B.falls.push(f); B.resT = 0; Sim.addStat('berg.stuerze', 1); Bus.emit('berg:fall', f, e); return f;
  }
  const WO = { spalte: 'in eine Gletscherspalte gestürzt', lawine: 'von einem Schneebrett verschüttet worden' };
  function fallAgent(a, what) {
    if (a.duty && a.duty.k === 'spalte') return null;
    X.endDuty(a, 'sturz'); X.releaseHolds(a); a.carry = null; a.asleep = false; a.anim = 'idle';
    a.duty = { k: 'spalte' }; a.plan = []; a.status = what === 'lawine' ? 'Liegt unter dem Schnee – ruft um Hilfe' : 'Liegt in der Spalte – ruft um Hilfe';
    const weg = a.zeug === 1 && Math.random() < ZG.lose && loseGear(a);
    toast(`${a.name} ist ${WO[what] || WO.spalte}! Schnell: Jemand muss mit dem Seil hin, sonst erfriert ${a.base === 'vroni' ? 'sie' : 'er'}.${weg ? ' Das Bergzeug ist im Eis geblieben.' : ''}`, 'warn');
    return fallRec('agent', a, what);
  }
  function hurt(a, why) {
    const hp = a.hp === undefined ? 1 : a.hp, pts = Math.min(F.hurt, (hp - 0.2) * 100);
    if (pts > 0) { if (Sim.kampf && Sim.kampf.hurtAgent) Sim.kampf.hurtAgent(a, pts, why); else { a.hp = hp - pts / 100; Bus.emit('agent:hurt', a, why); } }
  }
  function accidentAgent(a, r) {
    if (r.kind === 'sturz') return fallAgent(a, r.seg && segById(r.seg).def.gefahr === 'lawine' ? 'lawine' : 'spalte');
    if (r.kind === 'verletzt') { hurt(a, 'absturz'); a.plan = []; if (a.duty && a.duty.load) { a.duty.load = false; a.carry = null; } toast(`${a.name} ist am Steig ${segById(r.seg).def.gefahr === 'steinschlag' ? 'von einem Stein getroffen worden' : 'abgerutscht'} und verletzt.`, 'warn'); Sim.addStat('berg.verletzt', 1); return null; }
    a.plan = [X.wait(25, 'Hat im Nebel den Steig verloren')]; Sim.addStat('berg.verirrt', 1); return null;
  }
  function fallCow(c) {
    const lost = Math.random() < F.cowLost;
    if (lost) { Sim.removeCow(c, 'spalte'); Sim.addStat('berg.vieh', 1); toast(`${c.name} ist in eine Gletscherspalte gestürzt – das Tier ist verloren.`, 'warn'); Bus.emit('cow:died', c, 'spalte'); }
    else { c.state = 'panic'; c.t = 7; c.path = [[c.x, c.z]]; c.pi = 0; c.hold = null; toast(`${c.name} ist auf dem Eis eingebrochen und hat sich gerade noch herausgearbeitet.`, 'warn'); }
    report('kuh', c, c.x, c.z, lost);
  }
  function fallGuest(g) {
    g.state = 'away'; g.t = 1e9; g.status = 'Liegt in einer Gletscherspalte'; g.berg = 1;
    toast(`Ein Wanderer (${g.name}) ist in eine Gletscherspalte gestürzt! Schick jemanden mit dem Seil.`, 'warn');
    return fallRec('gast', g, 'spalte');
  }
  // am Seil: wer geführt wird (e.seil), wer birgt – und Retter wie Geretteter noch eine Weile beim gemeinsamen Abstieg (e.seilT)
  const roped = e => !!e.seil || !!e.roped || !!(e.duty && e.duty.k === 'bergung') || e.seilT > Sim.S.t || !!(Sim.schafe && Sim.schafe.secured && Sim.S.schafe && Sim.schafe.secured(e.x, e.z));
  const ropeDown = e => { const d = depotDoor(e); e.seilT = +(Sim.S.t + 150).toFixed(1); if (!e.duty) e.plan = [X.go(d[0], d[1], 'Steigt am Seil vom Gletscher ab')]; };
  function check(e, dt, opt) {
    if (!st() || roped(e) || (opt && opt.roped)) return null;
    const r = riskAt(e.x, e.z, opt && opt.zeug !== undefined ? !!opt.zeug : e.zeug !== undefined ? !!e.zeug : zeugNah(e.x, e.z)); return r && Math.random() < r.p * dt ? r : null;
  }
  function checkAll(S, B, dt) {
    const H = hg(), zs = H ? Terrain.route('pass')[0][1] + 6 : 0;
    for (const a of S.agents.slice()) {
      const d = a.duty && a.duty.k;
      if (a.arriving) continue;
      // Bergzeug: wer in den Berg geht, nimmt sich eines aus dem Vorrat; wer wieder heraus ist (und keinen Auftrag oben hat), gibt es zurück
      if (imBerg(a)) { if (!a.zeug) takeGear(a); } else if (a.zeug && !(a.duty && a.duty.zg) && !imBerg(a, 10)) giveGear(a);
      if (d === 'spalte' || roped(a)) continue;
      if (!(H && a.z < zs) && !(d && MINE[d])) continue;
      const r = riskAt(a.x, a.z, !!a.zeug); if (r && Math.random() < r.p * dt) accidentAgent(a, r);
    }
    zeugAbgleich(S, B);
    if (!H) return;
    for (const c of S.cows.slice()) { if (c.z >= zs || c.state === 'inStall' || c.thief) continue; const r = riskAt(c.x, c.z); if (r && r.kind === 'sturz' && Math.random() < r.p * dt) fallCow(c); }
    for (const g of S.guests || []) { if (g.z >= zs || g.state !== 'walk' || g.cos || roped(g) || g.gf) continue; /* g.gf: vom Bergführer geführt */ const r = riskAt(g.x, g.z); if (r && r.kind === 'sturz' && Math.random() < r.p * dt) fallGuest(g); }
  }
  const victim = f => f.kind === 'agent' ? Sim.getA(f.ref) : f.kind === 'gast' ? (Sim.S.guests || []).find(g => g.id === f.ref) : null;
  function dropFall(f) { const B = st(), i = B.falls.indexOf(f); if (i >= 0) B.falls.splice(i, 1); const h = f.helper && Sim.getA(f.helper); if (h && h.duty && h.duty.k === 'bergung' && h.duty.f === f.id) { release(h); h.plan = []; } }
  function stepFalls(dt, S, B) {
    for (const f of B.falls.slice()) {
      const v = victim(f);
      if (!v || (f.kind === 'agent' && !(v.duty && v.duty.k === 'spalte'))) { dropFall(f); continue; }   // nicht mehr da oder anderweitig herausgekommen
      f.t -= dt * (stormy() ? 1.6 : 1);
      if (f.t > 0) continue;
      dropFall(f); f.lost = true; Sim.addStat('berg.tote', 1);
      if (f.kind === 'agent') {
        if (v.base === 'vroni' || v.base === 'sepp') {   // die beiden sterben nie: sie arbeiten sich mit letzter Kraft selbst heraus
          v.duty = null; v.plan = []; v.hp = Math.min(v.hp === undefined ? 1 : v.hp, 0.15);
          toast(`${v.name} hat sich mit letzter Kraft selbst befreit – halb erfroren.`, 'warn'); continue;
        }
        loseGear(v); delete v.zeug;   // sein Bergzeug bleibt mit ihm im Eis
        v.duty = null; X.freeAgent(v); S.agents.splice(S.agents.indexOf(v), 1); S.jobT = 0;
        toast(`${v.name} ist ${f.what === 'lawine' ? 'unter dem Schnee' : 'in der Spalte'} erfroren – niemand kam zu Hilfe.`, 'warn'); Bus.emit('agent:remove', v);
      } else {
        const i = S.guests.indexOf(v); if (i >= 0) S.guests.splice(i, 1);
        Bus.emit('guest:left', v); if (Sim.gaeste) Sim.gaeste.setReputation(Sim.gaeste.reputation() - F.ruf);
        toast('Der Wanderer in der Spalte ist erfroren. Das spricht sich im Tal herum.', 'warn');
      }
      Bus.emit('berg:tot', f);
    }
    // von selbst rückt der nächste freie Bewohner aus
    if (B.auto !== false && B.falls.some(f => !f.helper)) { B.resT -= dt; if (B.resT <= 0) { B.resT = 2; rescue(); } }
  }
  function rescue(fallId, helperId) {
    const B = st(), f = fallId ? B.falls.find(q => q.id === fallId) : B.falls.find(q => !q.helper); if (!f || f.helper) return null;
    let h = helperId ? Sim.getA(helperId) : null;
    if (h && (h.duty || h.arriving || h.id === f.ref)) return null;
    if (!h) h = pickCrew(f.x, f.z, 1, true)[0];
    if (!h) return null;
    enlist(h, { k: 'bergung', f: f.id }); f.helper = h.id;
    toast(`${h.name} eilt mit dem Seil zur Unglücksstelle.`);
    return h;
  }
  X.DUTIES.spalte = () => [X.wait(2)];
  X.DUTIES.bergung = a => {
    const B = st(), f = B.falls.find(q => q.id === a.duty.f); if (!f) { release(a); return null; }
    if (dist2(a.x, a.z, f.x, f.z) > 3.5) {
      const off = !Terrain.inPlay(f.x, f.z), rn = off ? 'gipfel' : 'pass', r = Terrain.routes[rn];
      const p = r ? pathTo(a.x, a.z, rn, nearIdx(r.pts, f.x, f.z)[0]) : Sim.findPath(a.x, a.z, f.x, f.z);
      p.push([f.x + 1.2, f.z + 1.2]);
      return walk(p, 'Eilt mit dem Seil zur Unglücksstelle');
    }
    // Hirtenhund und Bergführer verkürzen die Bergung (birgt der Führer selbst, ruht sein Dienst gerade – dann zählt er hier)
    const k = (Sim.schafe && Sim.schafe.rescueFactor && Sim.S.schafe ? Sim.schafe.rescueFactor() : 1) * (a.duty.back ? K.guideRescue : 1);
    return [X.anim('work', F.rescue * k, 'Lässt das Seil hinab und zieht', { fx: f.x, fz: f.z }), X.act('bergRescue', { fall: f.id })];
  };
  X.DUTY_END.bergung = (a, d) => { const B = st(), f = B && B.falls.find(q => q.id === d.f); if (f && f.helper === a.id) f.helper = null; };
  X.ACTIONS.bergRescue = (a, s) => {
    const B = st(), f = B.falls.find(q => q.id === s.fall); release(a); if (!f) return;
    const v = victim(f); f.helper = null; dropFall(f);
    ropeDown(a);
    if (!v) return;
    Sim.addStat('berg.gerettet', 1);
    if (f.kind === 'agent') { v.duty = null; hurt(v, 'spalte'); if (S0().agents.includes(v) && !v.duty) ropeDown(v); toast(`${a.name} hat ${v.name} ${f.what === 'lawine' ? 'aus dem Schnee gegraben' : 'aus der Spalte gezogen'}!`, 'good'); }
    else { v.t = 0; v.top = 0; v.seilT = a.seilT; v.mood = (v.mood || 0) - 20; delete v.berg;   /* geht am Seil des Retters vom Gletscher (wie ein geretteter Bewohner) */ if (Sim.gaeste) Sim.gaeste.setReputation(Sim.gaeste.reputation() + 3); toast(`${a.name} hat den Wanderer aus der Spalte gezogen. Der erzählt es im Tal weiter.`, 'good'); }
    Bus.emit('berg:rescued', f, a);
  };

  // ------------------------------ Wettersturz ------------------------------
  const vane = () => !!(Sim.komfort && Sim.komfort.hasVane && Sim.komfort.hasVane());
  function wettersturz(opt = {}) {
    const S = Sim.S, B = st(); if (!B) return null;
    if (B.ws) return B.ws;
    const d = K.ws.dur, ws = B.ws = { phase: 'warn', t: opt.warn !== undefined ? opt.warn : K.ws.warn, dur: opt.dur || d[0] + Math.random() * (d[1] - d[0]) };
    Sim.addStat('berg.wetterstuerze', 1);
    if (ws.t > 0) {
      toast(vane() ? 'Der Wetterhahn dreht jäh nach Norden und das Wetterglas fällt: Ein Wettersturz kommt! Vieh in den Stall, Leute vom Berg.' : hg() ? 'Über dem Joch steht eine dunkle Wolkenbank …' : 'Im Norden zieht eine dunkle Wolkenbank auf …', 'warn');
      Bus.emit('berg:warnung', ws);
    } else startWs(S, B);
    return ws;
  }
  function startWs(S, B) {
    const ws = B.ws; ws.phase = 'run'; ws.t = ws.dur; ws.wx = ba() ? 'rain' : 'wettersturz';   // Bergalm: oben Schneetreiben, unten regnet es
    Sim.setWeather(ws.wx, ws.dur + 5, 'cloudy', 70);
    toast(ba() ? 'Wettersturz am Berg! Über der Stufe Schneetreiben und Nebel – wer oben ist, kehrt um, das Vieh am Hochleger friert. Unten regnet es.' : 'Wettersturz! Eisiger Wind, Schneetreiben und Nebel – wer oben ist, kehrt um; Vieh im Freien friert.', 'warn');
    Bus.emit('berg:wettersturz', ws, 'start'); passUpdate(S, B);
  }
  function endWs(S, B, quiet) {
    if (!B.ws) return; const run = B.ws.phase === 'run'; B.wsWx = B.ws.wx; B.ws = null; B.wsGap = K.ws.gap;
    if (run && S.weather.type === (B.wsWx || 'wettersturz')) Sim.setWeather('cloudy', 70);
    if (run && !quiet) toast('Der Wettersturz ist vorüber. Der Neuschnee bleibt noch eine Weile liegen – er verdeckt die Spalten.', 'good');
    Bus.emit('berg:wettersturz', { phase: 'end', over: true }, 'end');
  }
  function stepWs(dt, S, B) {
    const ws = B.ws, W = K.ws;
    if (ws) {
      ws.t -= dt;
      if (ws.phase === 'warn') { if (ws.t <= 0) startWs(S, B); }
      else if (ws.t <= 0 || S.weather.type !== (ws.wx || 'wettersturz')) endWs(S, B);
      else {
        B.snow = Math.min(1, B.snow + dt * W.snowUp);
        for (const c of S.cows.slice()) {
          if (c.state === 'inStall' || !upper(c.z)) continue;
          c.kraft = (c.kraft === undefined ? 1 : c.kraft) - dt * W.cold * Sim.diff('berg'); c.milk = 0;
          if (c.kraft <= 0) { Sim.removeCow(c, 'erfroren'); Sim.addStat('berg.vieh', 1); toast(`${c.name} ist im Wettersturz erfroren.`, 'warn'); Bus.emit('cow:died', c, 'erfroren'); }
          else if (c.kraft < 0.5 && !c.frostTold) { c.frostTold = 1; toast(`${c.name} steht im Schneetreiben und verliert an Kraft – treib das Vieh in den Stall!`, 'warn'); }
        }
      }
    } else if (B.wsGap > 0) B.wsGap -= dt;
    if (!stormy()) {
      if (B.snow > 0) B.snow = Math.max(0, B.snow - dt * (W.melt[S.season] || 0));
      for (const c of S.cows) if (c.kraft !== undefined) { c.kraft += dt * W.recover; if (c.kraft >= 1) { delete c.kraft; delete c.frostTold; } else if (c.kraft < 0.5) c.milk = 0; }
    }
  }
  function passOpen() { const S = Sim.S, B = st(); return !!(B && Terrain.pass) && !stormy() && B.snow < K.ws.passSnow && SEASONS[S.season].trader !== false; }
  function passUpdate(S, B) {
    if (!Terrain.pass) { B.open = false; return; }
    const o = passOpen(); if (o === B.open) return;
    B.open = o; Bus.emit('berg:pass', o);
    toast(o ? `Das ${Terrain.pass.name} ist wieder offen.` : `Das ${Terrain.pass.name} ist zu – ${stormy() ? 'Wettersturz' : B.snow >= K.ws.passSnow ? 'tief verschneit' : 'Winter'}.`, o ? 'good' : 'warn');
  }
  // Brennholz: im Hochgebirge heizt man länger; ein Wettersturz lässt überall die Öfen brennen
  Sim.hooks.heat.push((heat, S) => {
    const t = K.heat[Terrain.map.land]; if (t && t[S.season] !== undefined) heat = t[S.season];
    return S.berg && S.berg.ws && S.berg.ws.phase === 'run' && !ba() ? Math.max(heat, K.wsHeat) : heat;
  });
  // Der Wetterhahn lässt die Hirten auch vor dem Wettersturz von selbst eintreiben
  if (Sim.komfort && Sim.komfort.reasons) Sim.komfort.reasons.push(S => S.berg && S.berg.ws && Sim.komfort.hasVane() ? 'wetter' : '');

  // ------------------- Steinschlagrinnen und Lawinenstriche -----------------
  // Schutz eines Lawinenstrichs: fertige Lawinenverbauten im Strich (je 0,5) und der Verbau am Steig darunter
  function guard(id) {
    const S = Sim.S, q = Terrain.slides.find(s => s.id === id); if (!q) return 0;
    let g = 0;
    for (const b of S.buildings) if (b.type === 'lawinenverbau' && Sim.usable(b)) { const t = (b.x - q.x) * -q.dx + (b.z - q.z) * -q.dz; if (t > -6 && t < q.len + 6 && Math.hypot(b.x - (q.x - q.dx * t), b.z - (q.z - q.dz * t)) < q.w) g += 0.5; }
    const sq = segNear(q.x, q.z, 8), s = sq && st().seg[sq.id]; if (s && s.s.verbau) g += 0.65 * s.s.verbau;
    return Math.min(1, g);
  }
  function hazard(kind, id) {
    if (!Sim.events) return null;
    const l = kind === 'avalanche' ? Terrain.slides : Terrain.chutes, q = id ? l.find(s => s.id === id) : pick(l); if (!q) return null;
    if (kind === 'rockfall') return Sim.events.trigger('rockfall', { x: q.x, z: q.z });
    const g = guard(q.id);
    if (g >= 1) { toast(`Am ${q.name} hat sich ein Schneebrett gelöst – der Lawinenverbau hat es aufgehalten.`, 'good'); for (const b of Sim.S.buildings.slice()) if (b.type === 'lawinenverbau' && dist2(b.x, b.z, q.x - q.dx * q.len / 2, q.z - q.dz * q.len / 2) < q.len) Sim.damage(b.id, 0.15, 'avalanche'); return null; }
    return Sim.events.trigger('avalanche', { x: q.x, z: q.z, power: 1 - g * 0.7, snow: st().snow > 0.2 || K.ws.melt[Sim.S.season] === 0 || Sim.S.season === 'fruehling' });
  }
  function randomHazards(dt, S, B) {
    if (S.mode !== 'endless' || !hg() || (S.ev && S.ev.off)) return;
    B.hz -= dt; if (B.hz > 0) return; B.hz = K.hazard.check;
    const day = BALANCE.dayLength, k = Sim.diff('berg') * Sim.diff('events') * K.hazard.check / day;
    if (!B.ws && !(B.wsGap > 0) && S.t > 600 && Math.random() < (K.ws.chance[S.season] || 0) * Sim.diff('berg') * K.hazard.check / day) { wettersturz(); return; }
    if (!Sim.events || Sim.events.busy() || (S.ev && S.ev.cool > 0)) return;
    const H = K.hazard;
    if (S.season === 'sommer' && S.weather.type === 'clear' && S.clock >= H.meltFrom && S.clock < H.meltTo && Math.random() < H.melt * k * 24 / (H.meltTo - H.meltFrom)) {
      if (Sim.events.trigger('flood', { melt: true, level: H.meltLevel })) toast('Die Hitze frisst am Gletscher: Der Gletscherbach schwillt an!', 'warn');
      return;
    }
    if (Math.random() < K.hazard.rockfall * k) hazard('rockfall');
    else if (Math.random() < K.hazard.avalanche * k * (1 + K.ws.avaK * B.snow)) hazard('avalanche');
  }
  // Bauverbote: kein Fundament auf Eis und Geröll
  Sim.hooks.canPlace.push((type, x, z, rot, r, opt) => {
    if (!hg()) return;
    const def = BUILDINGS[type];
    if (ba() && !(opt && opt.ignoreAlm) && Sim.S && Sim.S.berg) {
      const reg = Terrain.region(x, z);
      if (reg === 'kar' && type !== 'lawinenverbau' && type !== 'unterstand') return 'Im Kar und auf dem Gletscher wird nicht gebaut';
      if (reg === 'hoch' && !offen('hochleger')) return 'Der Hochleger ist noch nicht erschlossen: erst eine Schneise durch den Bannwald und Stufen über die Geländestufe';
    }
    for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) {
      const px = lerp(r.x0, r.x1, i / 2), pz = lerp(r.z0, r.z1, j / 2);
      if (Terrain.ice(px, pz) > 0.05) return 'Auf dem Gletscher lässt sich nicht bauen';
      if (!def.wall && !def.gate && type !== 'lawinenverbau' && type !== 'bruecke' && Terrain.scree(px, pz) > 0.5) return def.pasture ? 'Im Geröll wächst kein Gras' : 'Geröllfeld – hier hält kein Fundament';
    }
  });
  // Hier oben wächst Holz langsam nach
  Bus.on('tree:fell', i => { const S = Sim.S, k = K.regrow[Terrain.map.land]; if (S && k && S.trees[i] > 0 && S.trees[i] <= BALANCE.treeRegrow * 2) S.trees[i] *= k; });
  // Latschen geben wenig Holz (World.TREES[art].wood)
  const baseWood = X.PLANNERS.holzfaeller;
  X.PLANNERS.holzfaeller = (a, b) => {
    const p = baseWood(a, b), f = p && p.find(q => q.k === 'do' && q.f === 'fell'), t = f && World.trees[f.tree], k = t && World.TREES[t.type] ? World.TREES[t.type].wood : 1;
    if (k < 1) for (const q of p) if (q.k === 'do' && q.f === 'deliver' && q.res === 'bretter') q.n = Math.max(1, Math.round(q.n * k));
    return p;
  };

  // ------------------------------ Wegsicherung -----------------------------
  // Bergalm: Über die Stufe kommt Material erst, wenn Schneise und Stufen stehen – vorher lässt sich oben nichts sichern und kein Kreuz bauen
  const OBEN = 'Erst den Steig über die Geländestufe bauen – vorher kommt kein Material hinauf';
  const oben = q => ba() && q.id !== 'stufe' && q.def.gefahr !== 'wald' && !offen('hochleger');
  function options(id) {
    const q = segById(id), B = st(); if (!q || !B || q.def.gefahr === 'wald') return [];
    const s = B.seg[id] || { s: {}, job: null }, out = [];
    for (const art in K.secure) {
      const d = K.secure[art]; if (!d.for.includes(q.def.gefahr)) continue;
      const z = s.s[art], repair = z !== undefined, part = repair ? 1 - z : 1, cost = {};
      for (const k in d.cost) { const n = Math.ceil(d.cost[k] * part - 0.001); if (n > 0) cost[k] = n; }
      if (repair && !Object.keys(cost).length && z < 1) cost.bretter = 1;
      const zu = sperre(q.id), fj = felsJob(q);
      const why = s.job ? 'Hier wird schon gebaut' : repair && z >= 0.999 ? 'In gutem Zustand' : stormy() ? 'Bei Wettersturz steigt niemand auf' : oben(q) ? OBEN : zu ? 'Erst den Weg dorthin sichern: ' + sperreText(zu) : fj && !zeugFrei() ? OHNE : !affordable(cost) ? 'Zu wenig Material' : '';
      out.push({ art, name: d.name, desc: d.desc, cost, ok: !why, why, zustand: repair ? z : null, repair, work: d.work * part });
    }
    return out;
  }
  // Bergzeug für einen neuen Trupp greifbar? (im Vorrat, beim abkömmlichen Bergführer oder schon bei einem Trupp am Berg)
  const zeugFrei = () => vorrat() >= 1 || Sim.S.agents.some(a => a.zeug && (isGuide(a) || (a.duty && MINE[a.duty.k]))) || !!(guide() && !guide().asleep);
  function secure(id, art) {
    const o = options(id).find(q => q.art === art); if (!o) return { ok: false, why: 'Das geht hier nicht' };
    if (!o.ok) return { ok: false, why: o.why };
    pay(o.cost); segState(id).job = { art, t: Math.max(10, o.work), all: Math.max(10, o.work), fix: o.repair };
    if (Sim.saum) Sim.saum.sicherung(id, o.cost);   // Bergalm: Das Material muss erst hinauf (job.mat) – der Bautrupp rückt aus, sobald es oben liegt
    st().crewT = 0; Bus.emit('berg:job', id, art);
    return { ok: true, why: '' };
  }
  function crews(S, B) {
    // Bergführer (2h_schafe.js): Wird er für eine Führung oder einen Trieb gebraucht, geben wir ihn her; hat ihm jemand unseren Auftrag
    // genommen, ohne dass sein Dienst wieder auflebte, nimmt er ihn hier wieder auf
    const Y = S.schafe, g = Y && Y.guide ? Sim.getA(Y.guide) : null;
    if (g && g.duty && g.duty.back && MINE[g.duty.k] && g.duty.k !== 'bergung' && (Y.tour || Y.trieb || (Y.lostG && Y.lostG.length) || gipfelGast()) && !onMountain(g, 'gipfel')) { g.carry = null; release(g); g.plan = []; }
    if (g && !g.duty && !g.arriving && !(g.sick > 0)) g.duty = { k: 'fuehrer' };
    if (stormy() || X.isNight() || X.gewitter()) return;
    for (const q of segs()) {
      const s = B.seg[q.id]; if (!s || !s.job || s.job.mat) continue;   // job.mat: wartet auf Material (2n_saumzug.js)
      const have = S.agents.filter(a => a.duty && a.duty.k === 'steigbau' && a.duty.seg === q.id).length, m = segMid(q);
      if (sperre(q.id)) { tell('bau:' + q.id, `Der Bautrupp für „${q.def.name}“ wartet: ${sperreText(sperre(q.id))}.`); continue; }
      const fj = felsJob(q); let got = have;
      if (have < K.crew) for (const a of pickCrew(m[0], m[1], K.crew - have)) { if (fj && !takeGear(a)) continue; enlist(a, { k: 'steigbau', seg: q.id, zg: fj ? 1 : undefined }); got++; }
      if (fj && !got && !vorrat()) tell('zeug:bau', `Der Bautrupp für „${q.def.name}“ wartet: ${OHNE}.`);
    }
    const kz = B.kreuz, want = kz.fix > 0 || kz.st === 1 ? 1 : kz.st === 2 ? Math.min(K.kreuz.traeger, K.kreuz.balken - kz.up) : kz.st === 3 ? 2 : 0;
    if (want) {
      const have = S.agents.filter(a => a.duty && a.duty.k === 'kreuz').length, d = Sim.depot(0, 0), auf = kz.st !== 1, zu = auf ? sperre() : null; let got = have;
      if (zu) tell('kreuz:zu', `Das Gipfelkreuz wartet: ${sperreText(zu)}.`);
      else if (have < want) for (const a of pickCrew(d ? d.x : 0, d ? d.z : 0, want - have)) { if (auf && !takeGear(a)) continue; enlist(a, { k: 'kreuz', zg: auf ? 1 : undefined }); got++; }
      if (auf && !zu && !got && !vorrat()) tell('zeug:kreuz', `Das Gipfelkreuz wartet: ${OHNE}.`);
    }
  }
  X.DUTIES.steigbau = a => {
    const B = st(), q = segById(a.duty.seg), s = q && B.seg[q.id];
    if (!s || !s.job) { release(a); return onMountain(a, q ? q.route : 'pass') ? walk(pathDown(a.x, a.z, q ? q.route : 'pass', ...depotDoor(a)), 'Steigt vom Berg ab') : null; }
    if (stormy()) return retreat(a, q.route);
    // der Weg hinauf ist (wieder) zu, oder das Bergzeug fehlt: absteigen und warten, bis crews() den Trupp neu zusammenstellt
    if (sperre(q.id) || (felsJob(q) && !takeGear(a))) { release(a); return onMountain(a, q.route) ? walk(pathDown(a.x, a.z, q.route, ...depotDoor(a)), 'Steigt ab – hier geht es nicht weiter') : null; }
    if (felsJob(q)) a.duty.zg = 1;
    // Feierabend: absteigen, dann ist der Auftrag für heute zu Ende (am Morgen stellt crews() den Trupp neu zusammen)
    if (X.isNight()) { if (onMountain(a, q.route)) return walk(pathDown(a.x, a.z, q.route, ...depotDoor(a)), 'Steigt zum Feierabend ab'); release(a); return null; }
    if (X.gewitter()) return abwarten(a, q.route);
    const m = segMid(q), mi = Math.round((q.def.a + q.def.b) / 2);
    if (dist2(a.x, a.z, m[0], m[1]) > 4) return walk(pathTo(a.x, a.z, q.route, mi), `Steigt zum ${q.def.name} auf`);
    return [X.anim('work', 8, `${s.job.fix ? 'Bessert aus' : 'Baut'}: ${K.secure[s.job.art].name}`, { fx: m[0] + 1, fz: m[1], snd: 'chop' }), X.act('bergWork', { seg: q.id })];
  };
  X.ACTIONS.bergWork = (a, step) => {
    const B = st(), s = B.seg[step.seg]; if (!s || !s.job) return;
    s.job.t -= 8 * (guide() === a ? K.guideK : 1);
    if (s.job.t > 0) return;
    const art = s.job.art; s.s[art] = 1; s.job = null; Sim.addStat('berg.gesichert', 1);
    toast(`${segById(step.seg).def.name}: ${K.secure[art].name} ${art === 'biwak' ? 'steht' : 'sind fertig'}.`, 'good'); Bus.emit('berg:secured', step.seg, art);
  };
  // Verfall: k = Anteil des Verfalls der jeweiligen Art (Winter) bzw. fester Schaden (Lawine, Steinschlag)
  function wear(q, amount, byArt) {
    const s = st().seg[q.id]; if (!s) return;
    for (const art in s.s) {
      const z = s.s[art] - (byArt ? K.secure[art].decay * (0.7 + Math.random() * 0.6) : amount);
      if (z <= 0.05) { delete s.s[art]; toast(`${q.def.name}: ${K.secure[art].name} – verfallen.`, 'warn'); Bus.emit('berg:decay', q.id, art, 0); }
      else { s.s[art] = +z.toFixed(3); Bus.emit('berg:decay', q.id, art, s.s[art]); }
    }
  }
  function winter() { if (st()) for (const q of segs()) wear(q, 0, true); }
  function hit(x, z, k) { if (st()) for (const q of segs()) { let d = 1e9; for (let i = q.def.a; i < q.def.b; i++) d = Math.min(d, segD(x, z, q.pts[i], q.pts[i + 1])); if (d < K.hazard.near) wear(q, k === undefined ? K.hitDecay : k, false); } }
  Bus.on('season', (now, was) => {
    const B = st(); if (!B) return;
    if (was === 'winter') winter();
    if (now === 'sommer') { const bad = segments().filter(s => Object.keys(s.arten).length && s.zustand < 0.8); if (bad.length) toast(`Wegschau: ${bad.map(s => s.name).join(', ')} – die Sicherungen haben gelitten und gehören ausgebessert.`, 'warn'); }
  });
  Bus.on('avalanche:hit', e => { if (st()) hit(e.x, e.z); });
  Bus.on('rockfall:hit', e => { if (st()) hit(e.x, e.z, K.hitDecay * 0.6); });
  function segments() {
    const B = st(); if (!B) return [];
    return segs().map(q => {
      const s = B.seg[q.id] || { s: {}, job: null }, zs = Object.values(s.s);
      return { id: q.id, name: q.def.name, route: q.route, von: q.pts[q.def.a], bis: q.pts[q.def.b], mitte: segMid(q), gefahr: q.def.gefahr, sicher: sicher(q), klettern: !!q.def.klettern, steil: q.def.steil || 0, offen: !q.def.klettern || segOffen(q),
        zustand: q.def.gefahr === 'wald' ? sicher(q) : zs.length ? Math.min(...zs) : 1, arten: Object.assign({}, s.s), job: s.job ? { art: s.job.art, left: s.job.t / s.job.all, wartet: !!s.job.mat } : null, risk: segRisk(q) };
    });
  }

  // ------------------------------ Gipfelkreuz ------------------------------
  const STAGES = ['kein', 'zimmern', 'tragen', 'aufrichten', 'weihe', 'steht'], KZ = K.kreuz;
  function kreuz() {
    const B = st(), k = B ? B.kreuz : { st: 0, t: 0, up: 0, hp: 1, buch: 0, fix: 0 }, G = Terrain.summit;
    const p = k.st === 0 ? 0 : k.st === 1 ? 0.2 * (1 - k.t / KZ.zimmern) : k.st === 2 ? 0.2 + 0.5 * k.up / KZ.balken : k.st === 3 ? 0.7 + 0.3 * (1 - k.t / KZ.aufrichten) : 1;
    return { st: k.st, stage: STAGES[k.st], progress: clamp(p, 0, 1), balken: k.up, von: KZ.balken, hp: k.hp, buch: k.buch, fix: k.fix > 0, x: G.x, z: G.z, y: G.y, name: G.name };
  }
  function kreuzStart() {
    const B = st(); if (!B || B.kreuz.st !== 0) return { ok: false, why: 'Das Vorhaben läuft schon' };
    if (ba() && !offen('hochleger')) return { ok: false, why: OBEN };
    if (!affordable(KZ.cost)) return { ok: false, why: 'Zu wenig Material' };
    pay(KZ.cost); B.kreuz.st = 1; B.kreuz.t = KZ.zimmern; B.crewT = 0;
    toast(`Ein Kreuz für den ${Terrain.summit.name}! Zuerst werden die Balken gezimmert.`, 'good'); Bus.emit('berg:kreuz', kreuz());
    return { ok: true, why: '' };
  }
  function kreuzWeihe() {
    const S = Sim.S, B = st(), k = B.kreuz; if (k.st !== 4) return false;
    k.st = 5; k.hp = 1; S.festBoost = Math.min(100, (S.festBoost || 0) + KZ.fest); Sim.addStat('berg.kreuz', 1);
    if (Sim.gaeste) Sim.gaeste.setReputation(Sim.gaeste.reputation() + KZ.ruf);
    const G = Terrain.summit;
    for (const a of S.agents) if (!a.duty && !a.asleep && !a.arriving) { a.hd = Math.atan2(G.x - a.x, G.z - a.z); a.plan = [X.wait(10, 'Schaut hinauf zur Kreuzweihe')]; }
    toast(`Bergmesse am ${G.name}: Das Gipfelkreuz ist geweiht! Die Glocke läutet, alle schauen hinauf.`, 'good');
    Bus.emit('berg:weihe', kreuz()); Bus.emit('berg:kreuz', kreuz());
    return true;
  }
  function kreuzHit(dmg) {
    const k = st().kreuz;
    // Blitz ins halbfertige Kreuz (Missionen): Was schon aufgerichtet war, liegt wieder – ein Teil der Arbeit ist neu zu tun
    if (k.st === 3) { k.t = Math.min(KZ.aufrichten, k.t + (dmg || KZ.dmg) * KZ.aufrichten); toast('Der Blitz hat ins halb aufgerichtete Gipfelkreuz eingeschlagen – der Stamm liegt wieder am Boden. Die Männer fangen noch einmal an.', 'warn'); Bus.emit('berg:kreuz', kreuz()); return true; }
    if (k.st !== 5) return false;
    k.hp = Math.max(0.1, +(k.hp - (dmg || KZ.dmg)).toFixed(2));
    toast(`Der Blitz hat ins Gipfelkreuz eingeschlagen${k.hp < 0.5 ? ' – es hängt schief und gibt keinen Trost mehr, bis es ausgebessert ist' : ''}.`, 'warn'); Bus.emit('berg:kreuz', kreuz());
    return true;
  }
  function kreuzRepair() {
    const B = st(), k = B.kreuz; if (k.st !== 5 || k.hp >= 1 || k.fix > 0) return { ok: false, why: 'Nichts auszubessern' };
    if (stormy()) return { ok: false, why: 'Bei Wettersturz steigt niemand auf' };
    if (!affordable(KZ.fix)) return { ok: false, why: 'Zu wenig Material' };
    pay(KZ.fix); k.fix = KZ.fixWork; B.crewT = 0; return { ok: true, why: '' };
  }
  const loaded = () => Sim.S.agents.filter(a => a.duty && a.duty.k === 'kreuz' && a.duty.load).length;
  X.DUTIES.kreuz = a => {
    const B = st(), k = B.kreuz, d = a.duty, G = Terrain.summit, door = depotDoor(a), top = Terrain.routes.gipfel.pts.length - 1;
    const down = s => onMountain(a, 'gipfel') ? walk(pathDown(a.x, a.z, 'gipfel', door[0], door[1]), s) : null;
    const done = () => { release(a); a.carry = null; return down('Steigt vom Gipfel ab'); };
    const atTop = dist2(a.x, a.z, G.x, G.z) < 4;
    if (k.st === 1) {
      if (X.gewitter()) return X.schutz(a);
      if (dist2(a.x, a.z, door[0], door[1]) > 3) return [X.go(door[0], door[1], 'Geht zum Zimmerplatz')];
      return [X.anim('saw', 10, 'Zimmert die Balken fürs Gipfelkreuz', { snd: 'saw' }), X.act('kreuzWork')];
    }
    if (k.st !== 2 && k.st !== 3 && !(k.fix > 0)) return done();
    if (stormy()) return retreat(a, 'gipfel');
    // ohne Klettersteig oder ohne Bergzeug geht niemand hinauf (wer oben ist, steigt ab); crews() schickt wieder los, sobald es geht
    if (sperre() || !takeGear(a)) { release(a); a.carry = null; return down('Steigt ab – hier geht es nicht weiter'); }
    d.zg = 1;
    if (X.isNight()) { if (onMountain(a, 'gipfel')) return down('Steigt zum Feierabend ab'); release(a); a.carry = null; return null; }
    if (X.gewitter() && !(d.load && atTop)) return abwarten(a, 'gipfel');
    if (k.st === 2) {
      if (!d.load) {
        if (k.up + loaded() >= KZ.balken) return done();
        if (dist2(a.x, a.z, door[0], door[1]) > 3) return onMountain(a, 'gipfel') ? down('Steigt ab und holt den nächsten Balken') : [X.go(door[0], door[1], 'Holt einen Balken')];
        return [X.act('kreuzTake')];
      }
      if (atTop) return [X.act('kreuzDrop')];
      return walk(pathTo(a.x, a.z, 'gipfel', top), `Trägt einen Balken auf den ${G.name}`);
    }
    if (!atTop) return walk(pathTo(a.x, a.z, 'gipfel', top), `Steigt auf den ${G.name}`);
    return [X.anim('work', 10, k.st === 3 ? 'Richtet das Gipfelkreuz auf' : 'Bessert das Gipfelkreuz aus', { fx: G.x + 1, fz: G.z, snd: 'chop' }), X.act('kreuzWork')];
  };
  X.DUTY_END.kreuz = a => { a.carry = null; };
  X.ACTIONS.kreuzTake = a => { if (a.duty && a.duty.k === 'kreuz') { a.duty.load = true; a.carry = 'stamm'; } };
  X.ACTIONS.kreuzDrop = a => {
    const k = st().kreuz; if (!a.duty || !a.duty.load) return;
    a.duty.load = false; a.carry = null; k.up = Math.min(KZ.balken, k.up + 1); k.buch++; Sim.addStat('berg.gipfel', 1);
    if (k.up >= KZ.balken && k.st === 2) { k.st = 3; k.t = KZ.aufrichten; toast('Alle Balken sind oben – jetzt wird das Kreuz aufgerichtet.', 'good'); }
    Bus.emit('berg:kreuz', kreuz());
  };
  X.ACTIONS.kreuzWork = a => {
    const S = Sim.S, k = st().kreuz, w = 10 * (guide() === a ? K.guideK : 1);
    if (k.st === 1) { k.t -= w; if (k.t <= 0) { k.st = 2; k.t = 0; st().crewT = 0; toast(`Die Balken sind gezimmert. Jetzt müssen sie hinauf auf den ${Terrain.summit.name} – ${KZ.balken} Traglasten.`); } }
    else if (k.st === 3) { k.t -= w; if (k.t <= 0) { k.st = 4; k.t = 0; k.tag = S.day; toast('Das Gipfelkreuz steht! Morgen Vormittag ist Kreuzweihe.', 'good'); } }
    else if (k.fix > 0) { k.fix -= w; if (k.fix <= 0) { k.fix = 0; k.hp = 1; toast('Das Gipfelkreuz ist ausgebessert.', 'good'); } }
    Bus.emit('berg:kreuz', kreuz());
  };
  Sim.hooks.faith.push(S => S.berg && S.berg.kreuz.st === 5 && S.berg.kreuz.hp >= 0.5 ? KZ.faith : 0);
  Bus.on('lightning', () => { const S = Sim.S, B = st(); if (B && B.kreuz.st === 5 && S.mode === 'endless' && Math.random() < KZ.blitz * Sim.diff('berg')) kreuzHit(); });
  // Mit Kreuz wollen mehr Wanderer auf den Gipfel; das Gipfelbuch zählt die Besteigungen
  Bus.on('guest:add', g => { const B = st(); if (B && B.kreuz.st === 5 && B.kreuz.hp >= 0.5 && g && g.goal === 'einkehr' && !g.cos && Math.random() < KZ.gipfelShare) g.goal = 'gipfel'; });
  Bus.on('guide:tour', gs => { const S = Sim.S; if (!S || !S.berg || !hg()) return; const n = (gs && gs.length || 1) * ZG.leih; S.res.taler += n; Sim.addStat('earned.leihzeug', n); Sim.addStat('earned', n); });
  Bus.on('agent:remove', a => { if (a && a.zeug === 1 && Sim.S && Sim.S.berg) giveGear(a); else if (a) delete a.zeug; });
  function slowTick(S, B) {
    const k = B.kreuz;
    if (k.st === 4 && S.day > k.tag && S.clock >= 9 && S.clock < 17 && !stormy()) { const zu = sperre(); if (zu) tell('weihe', `Die Kreuzweihe muss warten: ${sperreText(zu)}.`); else kreuzWeihe(); }
    // Gipfelgeher (Gletscherkarten): ohne Klettersteig steigt kein Wanderer auf den Eiskogel – sie bleiben beim Gasthaus; mit ihm sind sie
    // länger unterwegs als früher (der Weg ist weit)
    if (hg()) for (const g of S.guests || []) {
      if (g.cos || g.goal !== 'gipfel' || g.summited) continue;
      if (g.state === 'away') { if (!g.bz && !g.kl) { g.bz = 1; g.t += ZG.gipfelZeit; } continue; }
      const zu = sperre(); if (!zu) continue;
      g.goal = 'einkehr'; Sim.addStat('berg.abgewiesen', 1);
      tell('gast', `Wanderer wollten auf den ${Terrain.summit.name} – aber ${sperreText(zu)}. Sie bleiben beim Gasthaus.`);
    }
    // Gipfelbuch: wer oben am Kreuz steht, trägt sich ein (g.top; alte Spielstände kennen nur g.summited = zurück vom Gipfel)
    if (k.st === 5) for (const g of S.guests || []) if ((g.top === 1 || (g.summited && g.top === undefined)) && !g.buch) { g.buch = 1; k.buch++; Sim.addStat('berg.gipfel', 1); }
    passUpdate(S, B); trackErschlossen(S, B);
  }

  // Tempofaktor an einer Stelle: gesicherte Abschnitte gehen sich schneller (Stufen und Leitern am meisten)
  function speedAt(x, z) {
    const q = st() && segNear(x, z, F.routeW); if (!q) return 1;
    if (q.def.gefahr === 'wald') return 1;   // die Schneise wirkt schon über das Waldraster des Kerns
    const s = st().seg[q.id]; let f = K.fast * sicher(q);
    if (s) for (const art in s.s) if (K.secure[art] && K.secure[art].fast) f = Math.max(f, K.secure[art].fast * s.s[art]);
    return 1 + f;
  }
  // … und zwar wirklich: Bewohner auf einem gesicherten Abschnitt rücken zusätzlich vor (der Kern kennt nur ein Gehtempo)
  // … und im Klettersteig langsamer, ebenso ohne Bergzeug auf dem Gletscher: der Schritt des Kerns wird anteilig zurückgenommen
  function hurry(dt, S) {
    const r = Terrain.routes.pass, z0 = r ? r.pts[0][1] + 4 : 0;
    for (const a of S.agents) {
      if (!a.plan.length || a.plan[0].k !== 'go' || !a.plan[0].path) continue;
      const mine = a.duty && MINE[a.duty.k]; if (!(r && a.z <= z0) && !mine) continue;
      const q = mine || (r && a.z < r.pts[r.pts.length - 1][1] + 12) ? segNear(a.x, a.z, F.routeW) : null;
      const nx = a.plan[0].path[a.pi], auf = !nx || Terrain.h(nx[0], nx[1]) > Terrain.h(a.x, a.z);
      const f = q && q.def.klettern ? (auf ? ZG.fels : 1) : !a.zeug && r && Terrain.ice(a.x, a.z) > 0.3 ? ZG.slow : 1;
      if (f < 1) { const back = BALANCE.walkSpeed * (0.85 + S.workSpeed * 0.15) * dt * (1 - f); a.x -= Math.sin(a.hd) * back; a.z -= Math.cos(a.hd) * back; continue; }
      if (r && a.z <= z0) { const k = speedAt(a.x, a.z); if (k > 1.01) X.follow(a, a.plan[0].path, BALANCE.walkSpeed * (k - 1), dt); }
    }
  }

  // ------------------------------ Erschließung -----------------------------
  // Stockwerke der Bergalm und was der Spieler schon erschlossen hat (auf den anderen Landschaften nur Joch und Gipfel)
  function offen(id) {
    if (id === 'gipfel') return !!st() && !sperre();                        // der ganze Anstieg: alle Kletterabschnitte tragen ihr Drahtseil
    if (id !== 'hochleger') { const q = segById(id); return !q || !q.def.klettern || (!!st() && segOffen(q)); }   // einzelner Abschnitt
    if (!ba()) return true;
    // Einmal erschlossen (B.hl), bleibt der Hochleger es: Wächst die Schneise später wieder zu, wird der Weg nur langsamer –
    // gebaut werden darf oben weiter (sonst sperrt ein verlegtes Holzfäller-Gebiet eine schon besiedelte Alm aus). Die Stufen
    // müssen weiterhin stehen; die lassen sich jederzeit ausbessern.
    const w = segById('bannwald'), t = segById('stufe'), s = st().seg.stufe;
    return !!w && !!t && (!!st().hl || (dichte(w) < K.schneise && dichte(t) < K.schneise)) && !!s && s.s.stufen >= 0.5;
  }
  const schneiseFrei = () => { const w = segById('bannwald'), t = segById('stufe'); return !w || !t || (dichte(w) < K.schneise && dichte(t) < K.schneise); };
  function erschlossen() {
    const B = st(); if (!B) return [];
    const out = [], S = Sim.S;
    if (ba()) {
      out.push({ id: 'alm', name: 'Alm', zustand: 'besiedelt', stufe: 3, hinweis: '' });
      const w = segById('bannwald'), t = segById('stufe'), frei = dichte(w) < K.schneise && dichte(t) < K.schneise, cut = frei || !!B.hl, st2 = B.seg.stufe, steps = !!st2 && st2.s.stufen >= 0.5;
      if (frei && steps && !B.hl) B.hl = 1;   // der Weg ist gebahnt – das bleibt
      const alm = Sim.almen ? Sim.almen.list().some(a => a.site === 'hoch' && a.founded) : S.buildings.some(b => b.prog >= 1 && Terrain.region(b.x, b.z) === 'hoch');
      const n = alm && cut && steps ? 3 : cut && steps ? 2 : cut ? 1 : 0;
      out.push({ id: 'hochleger', name: 'Hochleger', stufe: n, zustand: ['unerschlossen', 'schneise', 'steig', 'besiedelt'][n],
        hinweis: n === 0 ? 'Schlag eine Schneise durch den Bannwald: Arbeitsgebiet einer Holzfällerhütte auf den Steig legen („bleibt Wiese“), zweimal bis über die Stufe.' : n === 1 ? (st2 && st2.job ? 'Der Bautrupp setzt Stufen und Leitern.' : 'Bau Stufen und Leitern über die Geländestufe (Abschnitt „Geländestufe“ am Steig).') : n === 2 ? 'Gründe am Hochleger eine zweite Alm (Almhütte) – Schäferei und Sommerweide warten.' : !frei ? 'Die Schneise wächst wieder zu: Der Steig bleibt begehbar, aber durch den Wald geht es langsamer. Ein Arbeitsgebiet mit „bleibt Wiese“ hält sie offen.' : '' });
    }
    if (Terrain.pass) {
      // gesichert: jeder Abschnitt trägt die Sicherung, die seiner Gefahr entspricht (Geröll: die Markierung genügt)
      const NEED = { spalten: ['steg'], lawine: ['verbau'], steinschlag: ['seil', 'verbau'], fels: ['seil'] };
      const ids = ['vorfeld', 'zunge', 'bruch', 'firn', 'joch'].map(segById).filter(Boolean), mark = ids.every(q => B.seg[q.id] && B.seg[q.id].s.stangen >= 0.5);
      const safe = mark && ids.every(q => !NEED[q.def.gefahr] || NEED[q.def.gefahr].some(a => B.seg[q.id].s[a] >= 0.5));
      const n = safe ? 3 : mark ? 2 : ids.some(q => sicher(q) > 0.05) ? 1 : 0;
      out.push({ id: 'joch', name: 'Gletscher und Joch', stufe: n, zustand: ['unerschlossen', 'begonnen', 'markiert', 'gesichert'][n],
        hinweis: n < 2 ? 'Markiere den Steig über den Gletscher mit Stangen und Steinmännern (jeden Abschnitt bis zum Joch).' : n === 2 ? 'Sichere Spalten, Lahner und Jochsteig: Stege, Lawinenverbau, Drahtseil – und ein Biwak auf halbem Weg.' : '' });
    }
    // Gipfel: erst der Klettersteig (Drahtseil in den Felsabschnitten), dann – mit Bergzeug für die Träger – das Kreuz
    const k = B.kreuz.st, zu = sperre(), n = k === 5 ? 3 : k >= 1 ? 2 : zu ? 0 : 1, zeug = zeugFrei();
    const kl = klSegs().filter(q => !segOffen(q)).map(q => `„${q.def.name}“`).join(' und ');
    out.push({ id: 'gipfel', name: Terrain.summit.name, stufe: n, zustand: ['unerschlossen', 'klettersteig', 'im Bau', 'kreuz'][n], offen: !zu,
      hinweis: n === 3 ? (zu ? `Der Klettersteig ist verfallen (${kl}) – bessere das Drahtseil aus, sonst kommt kein Wanderer mehr hinauf.` : '')
        : zu ? `${n ? 'Das Gipfelkreuz wartet: ' : ''}Sichere ${kl} mit „${K.secure.seil.name}“ – erst der Klettersteig macht den Fels gangbar.`
        : !zeug ? `${n ? 'Das Gipfelkreuz wartet: ' : ''}Kauf Bergzeug beim Händler – ein Stück je Träger (Seil, Steigeisen, Pickel).`
        : n === 1 ? 'Der Klettersteig steht. Stifte ein Gipfelkreuz.' : 'Das Gipfelkreuz ist im Bau.' });
    return out;
  }
  function trackErschlossen(S, B) {
    if (!B.ersch) { B.ersch = {}; for (const e of erschlossen()) B.ersch[e.id] = e.stufe; return; }
    for (const e of erschlossen()) {
      const was = B.ersch[e.id] || 0; if (e.stufe === was) continue;
      B.ersch[e.id] = e.stufe;
      if (e.stufe < was) continue;
      Sim.addStat('berg.erschlossen', e.stufe - was); S.stats['berg.stockwerk.' + e.id] = e.stufe;
      Bus.emit('berg:erschlossen', e.id, e.zustand);
      if (ba() || e.stufe === 3) toast(`${e.name}: ${e.zustand === 'schneise' ? 'Die Schneise durch den Bannwald ist geschlagen' : e.zustand === 'steig' ? 'Der Steig über die Stufe steht – der Hochleger ist erschlossen' : e.zustand === 'besiedelt' ? 'Die Alm am Hochleger ist gegründet' : e.zustand === 'markiert' ? 'Der Steig zum Joch ist markiert' : e.zustand === 'gesichert' ? 'Der Steig zum Joch ist gesichert' : e.zustand === 'kreuz' ? 'Das Gipfelkreuz steht' : e.zustand === 'klettersteig' ? 'Der Klettersteig steht – der Fels ist gangbar' : e.zustand}.`, 'good');
    }
  }

  // --------------------------- Niederleger – Hochleger ----------------------
  const stallHigh = b => b.type === 'stall' && b.prog >= 1 && Terrain.region(b.x, b.z) === 'hoch';
  // freie Plätze eines Stalls – mitgezählt, wer gerade nicht da ist, aber wiederkommt (Winterquartier im Tal, im Wald verstecktes Vieh der Notjahre)
  const stallRoom = b => (Sim.prop(b, 'cows') || BUILDINGS.stall.cows) - Sim.S.cows.filter(c => c.stall === b.id).length - ((Sim.S.jahr && Sim.S.jahr.tal) || []).filter(o => o.stall === b.id).length
    - ((Sim.S.krise && Sim.S.krise.wald) || []).filter(o => o.stall === b.id).length;
  function soemmerung() {
    const S = Sim.S, st2 = S.buildings.filter(b => b.type === 'stall' && b.prog >= 1), hi = st2.filter(stallHigh), lo = st2.filter(b => !stallHigh(b));
    const room = l => l.reduce((s, b) => s + Math.max(0, stallRoom(b)), 0), cnt = l => S.cows.filter(c => l.some(b => b.id === c.stall)).length;
    return { oben: cnt(hi), unten: cnt(lo), platzOben: room(hi), platzUnten: room(lo), bonus: ba() && K.alp.seasons.includes(S.season) ? K.alp.milk : 0 };
  }
  function umstellen(up) {
    const S = Sim.S; if (!ba()) return 0;
    if (up && !offen('hochleger')) return 0;
    // Vieh lässt sich nur durch eine freie Schneise treiben: Ist der Bannwald wieder zugewachsen, bleibt die Herde unten (herunter geht es immer)
    if (up && !schneiseFrei()) { tell('auftrieb', 'Der Bannwald ist wieder zugewachsen – durch den dichten Wald lässt sich kein Vieh auftreiben. Erst die Schneise freischlagen (Arbeitsgebiet einer Holzfällerhütte, „bleibt Wiese“).'); return 0; }
    const to = S.buildings.filter(b => b.type === 'stall' && b.prog >= 1 && stallHigh(b) === up); let n = 0;
    for (const c of S.cows.slice()) {
      const from = c.stall && Sim.getB(c.stall); if (!from || stallHigh(from) === up) continue;
      const t = to.find(b => stallRoom(b) > 0 && (!Sim.moveCowBlock || !Sim.moveCowBlock(c.id, b.id))); if (t && Sim.moveCow(c.id, t.id)) n++;
    }
    if (n) { Sim.addStat(up ? 'berg.auftrieb' : 'berg.abtrieb', n); toast(up ? `Auftrieb: ${n} ${n === 1 ? 'Kuh zieht' : 'Kühe ziehen'} über die Stufe auf den Hochleger.` : `Abtrieb: ${n} ${n === 1 ? 'Kuh kommt' : 'Kühe kommen'} vom Hochleger herunter.`, 'good'); Bus.emit('berg:soemmerung', up, n); }
    return n;
  }
  // die Sommerweide oben gibt mehr Milch
  function alp(dt, S) {
    if (!K.alp.seasons.includes(S.season) || X.isNight()) return;
    const hz = Terrain.highZ, k = dt / BALANCE.milkTime * (SEASONS[S.season].milk || 1) * K.alp.milk;
    for (const c of S.cows) if (c.state === 'graze' && c.z < hz && !(c.kraft < 0.5)) c.milk = Math.min(BALANCE.milkMax, c.milk + k);
  }
  Bus.on('season', now => {
    const S = Sim.S; if (!S || !S.berg || !ba() || S.mode === 'menu') return;
    const so = soemmerung();
    if (now === 'sommer' && so.unten && so.platzOben) toast(`Sommer: Am Hochleger ist die Weide jetzt am besten (+${Math.round(K.alp.milk * 100)} % Milch) – Zeit für den Auftrieb („Steig und Gipfel“).`);
    if (now === 'herbst' && so.oben) toast('Herbst: Oben fällt bald Schnee – hol das Vieh vom Hochleger herunter (Abtrieb).', 'warn');
  });

  // ------------------------------ Einbindung -------------------------------
  const fresh = () => ({ snow: 0, ws: null, wsGap: 600, falls: [], nextId: 1, seg: {}, kreuz: { st: 0, t: 0, up: 0, hp: 1, buch: 0, fix: 0, tag: 0 }, open: false, chk: 0, slow: 0, hz: K.hazard.check, resT: 0, crewT: 0, told: {}, zeugV: 1, aus: 0 });
  Sim.hooks.newGame.push(S => { S.berg = fresh(); S.berg.open = passOpen(); });
  Sim.hooks.migrate.push(S => {
    // Spielstände von vor dem Klettersteig (kein zeugV): Wer schon einen Steig gesichert oder ein Kreuz begonnen hat, bekommt ein paar
    // Bergzeug geschenkt; steht das Kreuz oder ist es im Bau, gilt der Klettersteig als gebaut (sonst wäre das Kreuz entwertet)
    const alt = !!S.berg && typeof S.berg === 'object' && S.berg.zeugV === undefined;
    const f = fresh(); if (!S.berg || typeof S.berg !== 'object') S.berg = f;
    if (S.res.bergzeug === undefined) S.res.bergzeug = 0;
    if (alt) {
      const kz = S.berg.kreuz || {}, steig = Object.keys(S.berg.seg || {}).some(id => Object.keys((S.berg.seg[id] || {}).s || {}).length);
      if (steig || kz.st > 0) S.res.bergzeug += ZG.gift;
      if (kz.st > 0) { if (!S.berg.seg) S.berg.seg = {}; for (const q of klSegs()) { const e = S.berg.seg[q.id] || (S.berg.seg[q.id] = { s: {}, job: null }); if (!e.s) e.s = {}; e.s.seil = Math.max(e.s.seil || 0, 1); } }
    }
    for (const k in f) if (S.berg[k] === undefined) S.berg[k] = f[k];
    for (const k in f.kreuz) if (S.berg.kreuz[k] === undefined) S.berg.kreuz[k] = f.kreuz[k];
    for (const id in S.berg.seg) if (!segById(id)) delete S.berg.seg[id];
    // Stände, in denen der Hochleger schon erschlossen oder bebaut war (vor B.hl): Er bleibt offen, auch wenn die Schneise inzwischen zuwuchs
    if (!S.berg.hl && ((S.berg.ersch && S.berg.ersch.hochleger >= 2) || (Terrain.floors && Terrain.floors.length && S.buildings.some(b => b.prog >= 1 && !b.host && Terrain.region(b.x, b.z) === 'hoch')))) S.berg.hl = 1;
    S.berg.aus = S.agents.filter(a => a.zeug === 1).length;
    if (S.res.eisen === undefined) S.res.eisen = 0;
  });
  Sim.hooks.update.push((dt, S) => {
    const B = S.berg; if (!B || S.mode === 'menu') return;
    stepWs(dt, S, B);
    if (B.falls.length) stepFalls(dt, S, B);
    B.chk -= dt; if (B.chk <= 0) { B.chk += K.check; checkAll(S, B, K.check); }
    hurry(dt, S);
    if (ba()) alp(dt, S);
    B.crewT -= dt; if (B.crewT <= 0) { B.crewT = 1.5; crews(S, B); }
    B.slow -= dt; if (B.slow <= 0) { B.slow = 1; slowTick(S, B); }
    randomHazards(dt, S, B);
  });

  Sim.berg = {
    crevasseAt, danger, risk: (x, z, e) => { const r = riskAt(x, z, e ? !!e.zeug : undefined); return r ? r.p : 0; }, check, report,
    speed: speedAt, erschlossen, offen, soemmerung, auftrieb: () => umstellen(true), abtrieb: () => umstellen(false),
    falls: () => st() ? st().falls.map(f => Object.assign({}, f)) : [], rescue, autoRescue(on) { st().auto = !!on; },
    wettersturz, storm: () => st() && st().ws ? Object.assign({}, st().ws) : null, endStorm() { const B = st(); if (B && B.ws) endWs(Sim.S, B); },
    snow: () => st() ? st().snow : 0, setSnow(v) { st().snow = clamp(v, 0, 1); passUpdate(Sim.S, st()); },
    passOpen, cold: () => stormy() ? 1 : 0, pathTo,
    segments, options, secure, winter, hit,
    kreuz, kreuzStart, kreuzWeihe, kreuzHit, kreuzRepair, hazard, guard, STAGES,
    zeug: zeugStand, sperre: () => { const q = st() ? sperre() : null; return q ? { id: q.id, name: q.def.name, text: sperreText(q) } : null; },
    gefahr: () => st() && Terrain.pass && !zeugFrei() ? ZG.schmuggel : 1,
    schneiseFrei,
    // Innenleben für 2n_saumzug.js (Träger über den Steig)
    X: { segById, pathTo, pathDown, walk, abwarten, stormy, tell, dichte, onMountain },
  };
})();
