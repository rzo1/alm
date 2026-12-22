# ALMSIMULATOR

Wirtschaftssimulation in den Alpen im Stil klassischer Aufbauspiele – als **eine einzige, eigenständige `index.html`** mit three.js (WebGL).
Alle Modelle, Texturen, Animationen, Klänge und die Musik entstehen prozedural im Code; es gibt keine externen Assets.
Die Herkunft der Grafikdaten und ihre bearbeitbaren Quellen stehen in [ASSET_PROVENANCE.md](ASSET_PROVENANCE.md).

Die Darstellung verbindet fein gekörnte Lärchen-, Kalkstein- und Schindelmaterialien mit modellierten Dachkanten,
Zimmermannsarbeit und bepflanzten Balkonen. Figuren tragen angepasste Westen, gefaltete Röcke und geschnürte Lederstiefel.
Geformte Gesichter haben eingelassene Augen, modellierte Lider, Haarsträhnen und Bärte. Ellbogen, greifende Hände
und bewegliche Knie folgen den Arbeitsposen. Zusammenhängende Hautnetze mit gewichteten Gelenken verbinden
Hals, Schultern und Gliedmaßen. Vieh und Wild haben eigene Körperformen, Fellzeichnung,
Wolle, Ohren, Hörner und gespaltene Hufe; Hund und Wolf nutzen ein gemeinsames animiertes Grundgerüst.
Die Oberfläche ist in dunklem Grün und Messing gehalten. Alle Details bleiben Bestandteil der Offline-Datei.

[Vorher/Nachher-Vergleich](art/reviews/original-assets/comparison.html) · [Figuren und Tiere](art/reviews/original-assets/reference-sheet.png) · [Bewegungsposen](art/reviews/original-assets/poses-sheet.png)

[Neuer Charaktervergleich](art/reviews/characters/comparison.html) · [Porträts](art/reviews/characters/portrait-sheet.png) · [Arbeitsposen](art/reviews/characters/poses-sheet.png)

**Spielen:** https://rzo1.github.io/alm/ (oder `index.html` lokal im Browser öffnen)

## Stand

Spielbar sind die Kampagnen I **„Käse und Holunder“** und II **„Speck und Gaudi“** (je fünf Missionen zu etwa 20 bis 40 Minuten) und das Endlosspiel.

Kampagne I „Käse und Holunder“:

| Mission | Neu | Ziel | Bedrohung |
|---|---|---|---|
| 1 **Die verlassene Alm** (Tutorial) | Bauen, Kühe, Käse, Sirup, Bedürfnisse, Feierabend am Feuer, Wetterglocke, Wehrleute aufbieten und befehligen | 10 Bergkäse und 5 Sirup verkaufen | Gewitter, ein einzelner Wolf |
| 2 **Der erste Almsommer** | Ausbauen statt neu bauen, Gebäudegrenze der Alm, Fischer, Hühner und Küche, Wetterhahn | zwei Ställe, zehn Kühe, Vorräte für den Herbst | Hochwasser, Wolfsrudel |
| 3 **Holunderblüte** | Brücke und zweite Alm, Jagd, Medizin, Reparaturen, Berggasthaus | 80 Flaschen Sirup bis zum Abend des vierten Tages | Fieber, Brand |
| 4 **Schnaps und Schulden** | Wachturm, Waffenkammer und Gewehre, Einnahmen aus Handel und Gasthaus | 1400 Taler Schulden in drei Raten abzahlen | Viehdiebe, Mure |
| 5 **Der große Markttag** | alles zusammen, Herbst und früher Winter | Lieferung fürs Tal zusammenbringen und bis zum Markttag schützen | Söldnerüberfall, Wintereinbruch |

Kampagne II „Speck und Gaudi“ (wird frei, sobald Kampagne I gemeistert ist):

| Mission | Neu | Ziel | Bedrohung |
|---|---|---|---|
| 1 **Sauwetter** | Saustall, Ferkel, Molke als Futter, mehr Personal in der Sennerei, Waldmast | eine kleine Herde durch den Regensommer bringen und drei Schweine schlachtreif mästen | Dauerregen, Hochwasser, saure Molke, Rotlauf |
| 2 **Rauch überm Dach** | Schlachten, Räucherkammer als Einbau, Speck, Arbeitsgebiet der Holzknechte | 24 Seiten Speck bis zum Abend des dritten Tages | Brennholzmangel, Funkenflug, Speckdiebe |
| 3 **Der Wirt von der Hochalm** | Brettljause, Stallgeruch und Standort, Speckknödel und Schweinsbraten, Ruf-Stufen, Sommerfrischler | Ruf 60 und 750 Taler Wirtskasse bis zum Saisonschluss | ein Reiseschriftsteller, dessen Urteil zählt, und der Konkurrent im Tal |
| 4 **Musikantenstadl** | Tanzboden, Brennerei und Schnaps, Feierabendmusik, Tanzabend, Kater | ein gelungenes Fest feiern und trotzdem 18 Flaschen Schnaps und 14 Seiten Speck liefern | die Kapelle sagt ab, Gewitter am Festabend, Katzenjammer am Liefertag |
| 5 **Das größte Almfest** | alles zusammen: die Almkirchweih | ein rauschendes Fest (Wertung 80) mit großer Kapelle und 16 Talgästen, Ruf „Weitum berühmt“ | Wölfe am Saustall, Fieber, Diebe |

Kampagne III „Schafe und Gletscher“ (wird frei, sobald Kampagne II gemeistert ist; spielt auf der Jochalm, Landschaft „Hochgebirge“):

| Mission | Neu | Ziel | Bedrohung |
|---|---|---|---|
| 1 **Über den Pass** | die Jochalm, Schäferei, der markierte Steig, ein erster Trieb | die gekaufte Herde vom Schafjoch holen und zwölf Schafe über den Sommer bringen | Streuner am Gletscherrand, kein Bauholz (Bretter vom Xaver), der erste Wettersturz |
| 2 **Wolle und Wetter** | Schur, Webstube als Einbau, Loden und Lodenjanker, Wetterhahn | alle Leute mit Janker ausstatten und 12 Ballen Loden bis zum Abend des dritten Tages liefern | zwei Wetterstürze mitten im Sommer, Brennholz |
| 3 **Der Hirtenhund** | Hirtenhund (Streuner holen, Anschlagen, Wolf stellen), Streife der Wehrleute | die Herde auf 22 Schafe bringen und mit mindestens 20 durch die Wolfszeit halten | ein Gewitter versprengt die Herde, ein Rudel kommt dreimal |
| 4 **Steinschlag** | Bergführer, Wegsicherung in fünf Abschnitten (Stangen, Stege, Drahtseil, Lawinenverbau), Klettersteig durch Felsstufe und Gipfelgrat, Bergzeug, Führung und Bergung | den Steig zum Schafjoch sichern, den Klettersteig auf den Eiskogel bauen und drei zahlende Gäste auf den Gipfel und heil zurückbringen | Steinschlag in der Jochrinne, ein Einzelgänger versteigt sich |
| 5 **Der lange Trieb** | Unterstand, der große Trieb übers Joch mit Hund, Führer und Helfern, Entscheidung im Wettersturz | 22 Schafe zum Viehmarkt am Joch bringen und heil heimkehren – bis zum dritten Abend | Wettersturz auf halbem Weg, Neuschnee auf den Spalten, Wölfe am Rückweg |
| 6 **Im ewigen Eis** | Klettersteig ausbessern, Bergzeug für die Träger, Gipfelkreuz in Etappen: zimmern, tragen, aufrichten, weihen | das Kreuz auf dem Eiskogel weihen, bevor der Winter am fünften Tag das Joch schließt, und Herde und Leute durchbringen | früher Wintereinbruch, Lawine, Blitzschlag ins halbfertige Kreuz, knappe Vorräte |
Kampagne IV „Schmugglerwaren“ (Grenzgebiet; in drei Missionen führen mehrere Wege zum Ziel – List, Geld oder Gewalt – je mit eigener Folge):

| Mission | Neu | Ziel | Bedrohung |
|---|---|---|---|
| 1 **Die Grenze** | Kraxenkammer und Schwärzerbuch, Kundschafter, Ausguck, der erste Gang | einen Steig finden, 12 Salz herüberbringen und unter der Hand verkaufen | die Streife und ihr Sichtkegel |
| 2 **Salz bei Nacht** | Tausch statt Taler, der Hehler, Mond, Nebel und Sicht, abwerfen oder rennen | 30 Salz und 8 Kaffee bis zum Abend des dritten Tages | Vollmond, ein Knecht im Arrest, satter Salzmarkt |
| 3 **Das Versteck** | Verdacht, Almkreuz, doppelter Boden, Felsnische und Etappen | eine Hausdurchsuchung ohne Fund überstehen und 24 Stück weiterliefern | ein Zeuge, ein Finanzer in Zivil, Durchsuchung unter Zeitdruck |
| 4 **Doppeltes Spiel** | Hinhalten, Schmieren, Konkurrenzbande, Lockvogel | den Verdacht drücken – verraten, schmieren oder mit List – und 14 Tabak und 6 Saccharin liefern | Rache der Verratenen, Schweigegeld, eine Falle am helllichten Tag |
| 5 **Die Bande** | Helfer aus dem Tal, Ablenkung, bewaffnete Bedeckung | 68 Stück in fünf Tagen – schleichend oder im Durchbruch | ein Verräter, dichte Streifen, nach dem Gefecht die Warnung des Militärs |
| 6 **Der Zöllner** | Oberaufseher Griesbacher, Sturm auf den Posten, Wachturm und Palisade | den Zöllner loswerden: kaufen, bloßstellen oder vertreiben | strenge Durchsuchungen, bei Gewalt ein Soldatentrupp mit Karabinern |
| 7 **Über alle Berge** | Jochalm im Hochgebirge, der Pass als Übergang | ein letzter Coup über das Schafjoch – und die Entscheidung: reinwaschen, kämpfen oder fortgehen | Wettersturz, Gletscherspalten, die Strafexpedition |

Kampagne V „Unsichere Zeiten“ – das Finale (`src/6p_missionen5.js`; Entscheidungen werden über die Missionen hinweg gemerkt, Speicher `almsim.krise.v1`):

| Mission | Neu | Ziel | Würze |
|---|---|---|---|
| 1 **Das schlechte Jahr** | Jahrgang und Vorzeichen, Vorratsspeicher, Notreserve, Dörren, Winterbericht | den Winterbericht auf Grün bringen und den Winter ohne Hunger überstehen | teurer Händler, Mäuse, die ersten Bettler (geben, arbeiten lassen, wegschicken) |
| 2 **Die Seuche** | Fieber, Medizin aus dem Speicher, Wegsperre und Entsendung, Viehseuche, Friedhof | die Seuche mit höchstens drei Gräbern überstehen | zu wenig Medizin für Mensch und Vieh – und der Bub vom Schwaighof bittet um beides |
| 3 **Soldaten im Tal** | Abgabe, Einquartierung, Aushebung: liefern, verhandeln, verstecken, widersetzen | drei Forderungen überstehen, ohne dass die Alm ausblutet | Schutzbrief gegen Versprengte, ein eingezogener Knecht, die Versuchung zum Widerstand |
| 4 **Palisaden** | Ring mit Tor, Wachturm und Ausbau, Sturmläuten, Streife, Alarmplan | die Alm befestigen und einen Marodeurzug aussitzen oder vertreiben | knappes Holz, fehlende Hände – und je nach Vorgeschichte eine Forderung oder ein Strafkommando |
| 5 **Der Nachbar** | Boten, Tausch, Hilfe, Streit um die Weidegrenze, Bündnis, Beistand, Flüchtlinge | ein Bündnis schließen oder bewusst allein bleiben und den Überfall der Landsknechte bestehen | die Not der Schwaiger, der geizige Moarbauer, ein Hof geht unter |
| 6 **Der harte Winter** | Schneelast, Wege räumen, Brennholz, Heu, hungrige Wölfe, kein Händler | mit den Leuten und dem Kern der Herde das Frühjahr erreichen | Vorräte, Leute und Nachbarn zu Beginn folgen aus den Missionen 1–5 |
| 7 **Was bleibt** | ein letztes Frühjahr: Huldigungssteuer, Talschaftsbrief, Bleiben oder Gehen | drei letzte Entscheidungen – danach eines von sieben Enden (`Sim.krise.ende()`) mit Rückblick | die Gräber hinter der Kapelle, die Geretteten, was man gab und was man nahm |
Eine Mission wird frei, sobald die vorige gemeistert ist (`?alle` an der Adresse schaltet zum Testen alle frei). Nach jedem Sieg lässt sich
auf derselben Alm im Endlosspiel weiterspielen. Auf der Jochalm richtet der Händler beim Übergang ein Lager ein (dort wächst weder
Nahrung noch Holz). Kampagnen ohne Missionen sind im Hauptmenü als „Demnächst“ sichtbar.

### Spielstand als Datei

Der Spielstand liegt im Browser (`localStorage`). Über „Als Datei sichern“ (Pausenmenü, Hauptmenü unten) lädt man eine Offline-Kopie herunter:
Spielstand, gemeisterte Missionen und der Fortschritt der Kampagne V in einer JSON-Datei. „Aus Datei laden“ (oder die Datei aufs Fenster
ziehen) spielt sie wieder ein – auch in einem anderen Browser oder auf einem anderen Gerät. Vor dem Ersetzen wird gefragt, der ersetzte
Stand bleibt als Sicherung im Browser liegen, und eine kaputte oder fremde Datei lässt den laufenden Stand unberührt. Format und Prüfung:
`src/2l_stand.js`; Tests `tools/test/stand.test.mjs`, im Browser `node tools/probe-stand.mjs <ordner>`.

### Entwicklermenü

Mit dem Adress-Parameter `?dev` erscheint unten links der Knopf „DEV“ (Taste F9), und im Hauptmenü sind alle Missionen wählbar.
Das Menü schaltet alle Kampagnen frei (oder löscht den Fortschritt), startet jede Mission, springt zu jedem Schritt, erfüllt den
laufenden Schritt, löst Sieg und Niederlage aus, füllt Vorräte auf und spult die Zeit vor. Für Missionen mit mehreren Wegen oder
Enden lässt sich die Variante vorwählen. Direkteinstieg über die Adresse:

| Adresse | Wirkung |
|---|---|
| `index.html?dev` | Entwicklermenü offen, alles wählbar |
| `index.html?dev&mission=zoellner&schritt=3&weg=gewalt` | Mission starten, Weg setzen, zum dritten Schritt springen (`schritt` = Nummer oder Kennung) |
| `index.html?dev&ende=talschaft` | ein Ende direkt zeigen – Kampagne V: `davon`, `kapelle`, `fahne`, `talschaft`, `frei`, `offen`, `allein`; Kampagne IV: `rein`, `bande`, `fort` |

Springen überspringt, was frühere Schritte auf der Alm angerichtet hätten; der Stand passt dann nicht unbedingt zur Geschichte.
Geprüft wird das Menü mit `node tools/probe-dev.mjs <bildordner>`.

### Was im Spiel steckt

- **Endlosspiel** direkt aus dem Menü, mit Wahl von Jahreszeit, Kartengröße (Klein, Mittel, Groß mit bis zu fünf Almen) und Schwierigkeit (Friedlich, Normal, Hart).
- **Almen:** höchstens 8 Hauptgebäude und 2 Weiden je Alm; Wohnhäuser, Almhaus und Almhütte lassen sich ausbauen, Betriebe wie Sennerei, Käsekeller, Küche oder Waffenkammer ins Haus einbauen. Weitere Almen gründet man jenseits einer Brücke.
- **Wirtschaft:** Milch, Käse, Bergkäse, Holunder und Sirup, Fischen, Jagd, Hühner und Eier, Küche mit Kaiserschmarrn, Kuchen und Kasnocken, Berggasthaus für Wanderer; Betrieben lässt sich mehr Personal zuteilen.
- **Ausbauen und Einbauen:** Fast jedes Gebäude hat Ausbaustufen mit eigenem Modell und eigenem Nutzen (Kuhstall 6 → 9 → 12 Kühe mit Heuboden, Sägewerk mit Wasserrad am Bach, gemauerter Wachturm mit Signalfeuer, Berghotel, Bergkirche, Steinbrücke …) – das Infofenster nennt vorab, was die Stufe bringt. Betriebe lassen sich in Häuser einbauen (Küche, Keller, Sudkessel, Waffenkammer, Hühnersteige, Matratzenlager, Jagdkammer, Räucherkammer, Brennerei, Webstube … in Almhaus, Wohnhaus, Gasthaus, Stall, Stadel, Keller, Sägewerk, Turm): etwas kleiner und teurer, dafür ohne Bauplatz. Mit der Knechtkammer wohnen Leute im Stall oder überm Heu, und der Stattliche Almhof wird zum Einhof mit Stallteil, Sennerei und Keller unter einem Dach. So passt eine ganze Wirtschaft in die acht Hauptgebäude einer Alm.
- **Schweine und Speck:** Saustall mit einzeln simulierten Schweinen (Ferkel → Mastsau, Muttersau mit Würfen), gefüttert mit Molke aus der Sennerei, Küchenabfällen, Verdorbenem und im Herbst vom Wald; Schlachten von Hand oder per Automatik, Räucherkammer (auch als Einbau) macht aus Frischfleisch und Holz haltbaren Speck – Brettljause im Gasthaus, Speckknödel und Schweinsbraten in der Küche.
- **Jahr:** Tag und Nacht mit Feierabend, vier Jahreszeiten mit eigener Tageslänge, Markttag alle drei Tage (im Winter keiner), Brennholz, Heu und Winterfütterung, Almabtrieb, Verderb frischer Waren.
- **Wald:** Arbeitsgebiete für Holzknechte, Rodung vor dem Bauen im Wald, dichter Wald bremst, Schutzwald gegen Muren.
- **Gefahren:** Gewitter, Hochwasser, Mure und Lawine, Steinschlag, Feuer mit Löschtrupp, Krankheit und Viehseuche, Hunger, ausbleibender Händler (ein Knecht kann den Weg freiräumen), Adler.
- **Wehr:** Knechte aufbieten (mit Gewehr oder mit Axt, Mistgabel, Knüppel), auswählen und befehligen; Wölfe, Viehdiebe, Söldner; Wachturm, Palisade und Tor, Sturmläuten.
- **Stein und Mauern:** Stein ist ein Baustoff, keine Handelsware (der Händler verkauft ihn, nimmt aber keinen zurück; Reparaturen kosten nie Stein). Der **Steinbruch** mit bis zu zwei Steinbrechern ist ein Kleinbau – er zählt nicht gegen die 8 Hauptgebäude der Alm und darf auch außerhalb des Einzugsgebiets am Fels stehen. Ergiebig am Geröllfeld (Hochgebirge, Hochleger der Bergalm), mäßig an Felsblöcken, karg mit Lesesteinen aus der Wiese (nur auf der gewöhnlichen Alm; ruht im Winter); die Bauvorschau nennt den Ertrag oder den Grund, warum es nicht geht. Palisade und Tor lassen sich zu **Steinmauer und Steintor** ausbauen – einzeln, als gerader Abschnitt oder als ganzer Ring auf einen Klick, Stück für Stück und soweit das Material reicht. Stein hält rund siebenmal so lange stand wie Holz; Söldner suchen sich deshalb die schwächste Stelle in Reichweite. Bestehende Baukosten und alte Spielstände bleiben unberührt; in den Kampagnen I–V gibt es Stein nicht (freigeschaltet über `steinbruch`, im Endlosspiel von selbst).
- **Gaudi:** Tanzboden mit Musikpavillon, planbare Feste (Tanzabend, Almkirchweih, Sautanz, im Winter Stubenmusi) mit Tafel aus dem Vorrat, Musikanten aus den eigenen Reihen oder aus dem Tal, eigener Festmusik (Polka, Boarischer, Zwiefacher) und Gästen aus dem Tal; Brennerei und Schnaps; Ruf-Stufen und Sommerfrischler – und die Kehrseite: Kater, Gewöhnung und Schlendrian drücken die Arbeitsmoral.
- **Tote** bleiben liegen, bis sie auf dem Friedhof bei der Kapelle bestattet oder verscharrt sind.
- **Schafe:** Schäferei mit frei weidender Herde (keine Weide nötig), Schur im Frühsommer und Herbst, Spinn- und Webstube für Loden (ein Lodenjanker je Bewohner spart Brennholz), Hirtenhund mit Namen und Befehlen, Bergführer für Wanderer (er seilt seine Gäste am Joch an und führt sie als sichtbare Seilschaft über den Klettersteig auf den Gipfel und zurück) – und der Schaftrieb über den Pass oder ins Tal mit Unterstand, Wettersturz-Entscheidung, Sommerweide und Winterquartier.
- **Grenzgebiet (Schmuggel)** – nur wenn eingeschaltet (Schalter im Startdialog des Endlosspiels, später Xavers Vorschlag, in Missionen `mission.schmuggel`): Grenzlinie mit Schwärzerpfaden und Grenzposten, Träger mit Kraxe holen Salz, Kaffee, Tabak und Saccharin von drüben; Zöllner auf Streife mit Sichtkegel, Kundschafter und Ausguck, Lockvogel; Verdacht in vier Stufen, Hausdurchsuchungen, Verstecke (doppelter Boden, Hohlraum im Keller, Almkreuz, Felsnische am Steig), Hehler, Bestechung, doppeltes Spiel, Helfer und Konkurrenz. Zöllner lassen sich auch bekämpfen (Bedeckung, Hinterhalt, Sturm auf den Posten) – das ruft Soldaten bis zur Strafexpedition. Bedienung im **Schwärzerbuch** (Kraxenkammer, Taste `K`).
- **Unsichere Zeiten** (Option im Endlosspiel ab „Normal“, Grundlage der Kampagne V): Jahrgänge mit Vorzeichen (gutes Jahr, Missernte, Dürre, harter Winter mit Schneelast und zugeschneiten Wegen), Vorratsspeicher mit Notreserve und Dörren, Winterbericht mit Ampel, Requirierung, Einquartierung und Aushebung durch die Obrigkeit (liefern, verhandeln, verstecken, widersetzen), drei Nachbaralmen mit Boten, Tausch, Hilfe, Bündnis und Flüchtlingen, Bettler und Marodeure, Alarmplan – und mehrere Enden (`Sim.krise.ende()`).
- **Hochgebirge:** zweite Landschaft neben der Alm (im Dialog vor dem Endlosspiel: „Landschaft: Alm · Hochgebirge“, Karten Mittel und Groß) – eine karge Hochalm über der Baumgrenze mit Felsriegeln und Geröll, Gletscher mit Spaltenzonen, Gletscherbach, Bergsee und einem Joch am Kartenrand, über das ein markierter Steig führt. Holz ist knapp (Zirben und Latschen statt Wald), geheizt wird länger. Gefahren: Sturz in die Spalte abseits des Steigs (mit **Bergung** am Seil), **Wettersturz** mit Nebel, Schneetreiben und Neuschnee, Steinschlagrinnen und Lawinenstriche (Lawinenverbau schützt).
- **Bergalm:** dritte Landschaft – Alm und Hochgebirge in Stockwerken auf einer Karte, die höher ist als breit: Tal, Alm, Bannwald mit Geländestufe (Wasserfall), Hochleger mit Bergsee, Gletscher, Joch und Gipfel. Der Weg hinauf will erschlossen sein: Holzknechte schlagen die Schneise, ein Bautrupp setzt Stufen und Leitern, erst dann lässt sich am Hochleger eine zweite Alm gründen (Schäferei, Sommerweide mit Auf- und Abtrieb), der Steig zum Joch sichern und das Gipfelkreuz bauen. Wettersturz und Schneegrenze richten sich nach der Höhe. Das Fenster „Erschließung · Steig und Gipfel“ (Bergkapelle) zeigt den Stand, den nächsten Schritt und springt von Stockwerk zu Stockwerk.
- **Saumzug (nur Bergalm):** Was über der Geländestufe verbaut wird – Neubau, Einbau, Ausbau, Reparatur, Sicherungen am Steig –, muss erst hinauf. Träger laden am Almhaus auf (4 Bretter, 3 Eisenzeug oder 2 Stein je Gang) und tragen die Last sichtbar durch Schneise und über die Stufen; die Baustelle wächst nur mit dem, was oben liegt („Wartet auf Material (3 Bretter fehlen)“). Im dichten Bannwald kommt ein Lastträger kaum voran – die Schneise lohnt sich, und wächst sie wieder zu, dauert jeder Gang ein Mehrfaches (Vieh geht dann gar nicht mehr hinauf). Mit einer Almhütte am Hochleger gibt es ein Lager mit einstellbarem Sollbestand; das Fenster „Erschließung · Steig und Gipfel“ zeigt Bestand, Soll, Träger und offene Lieferungen. Der Vorrat bleibt ein Konto, hinunter wird nichts getragen. Auf „Alm“, „Hochgebirge“ und in den Missionen ändert sich nichts.
- **Wegsicherung und Gipfelkreuz** (auf allen Landschaften): Die Steige bestehen aus Abschnitten, die ein Bautrupp mit Stangen, Drahtseil, Stegen, Verbau oder einer Biwakschachtel sichert – Winter, Lawinen und Steinschlag setzen den Sicherungen zu. Auf dem Gipfel lässt sich in Etappen ein Kreuz errichten (zimmern, hinauftragen, aufrichten, weihen); es hebt Glaube und Ruf und zieht Gipfelgeher an. Zugang: Abschnitt am Steig anklicken oder „Steig und Gipfel“ in der Bergkapelle.
- **Gipfel, Klettersteig und Bergzeug:** Der Eiskogel (Hochgebirge, Bergalm) ist ein eigener Berg, gut 140 m vom Joch abgerückt und der höchste Punkt weit und breit; die Karte lässt sich über den Rand der Spielfläche hinaus bis zum Gipfel schieben („Springe zu: Joch · Anstieg · Gipfel“). Der Anstieg führt vom Joch in Kehren durch Felsstufe, Rinne und Grat. Die **Felsabschnitte sind eine echte Sperre**: Erst „Drahtseil und Klammern“ machen sie zum Klettersteig – vorher kommt niemand hinauf, kein Träger, kein Bautrupp, kein Wanderer; verfällt das Seil, ist wieder zu. Reihenfolge also: Steig markieren → Wand sichern → Grat sichern → Kreuz. Dazu braucht es **Bergzeug** (Seil, Steigeisen, Pickel – beim Händler): ein Stück je Person, geliehen aus dem Vorrat und nach der Rückkehr zurückgegeben. Ohne Bergzeug steigt niemand in den Fels, und auf dem Gletscher geht es nur langsam und mit Spaltengefahr auch am Steig; bei einem Sturz kann es im Eis bleiben. Der Bergführer hat eigenes, seine Gäste gehen mit Leihzeug (Aufschlag auf den Führerlohn).
- Im Spiel erklärt der **Almanach** (`F1`) alle Regeln mit den aktuellen Zahlen.

## Steuerung

| Aktion | Maus / Tastatur | Touch |
|---|---|---|
| Ansicht verschieben | linke Maustaste ziehen, `W A S D` / Pfeiltasten | ein Finger ziehen |
| Zoomen | Mausrad, `+` / `-` | zwei Finger spreizen |
| Drehen / Neigen | rechte Maustaste ziehen, `Q` / `E` | zwei Finger drehen |
| Bauen | Gebäude in der Bauleiste wählen, klicken; `R` dreht, Rechtsklick / `Esc` bricht ab | tippen, dann „Bauen“ |
| Geschwindigkeit | Leertaste (Pause), `1` `2` `3` | Knöpfe oben rechts |
| Speichern | automatisch, `Strg+S` | automatisch |
| Vorrat · Meldungen · Almanach | `V` · `M` · `F1`; `Tab` wechselt die Kategorie der Bauleiste | Knöpfe oben |
| Wehrleute aufbieten | Bewohner anklicken → „Aufbieten“ (oder Waffenkammer → „Alle aufbieten“) | ebenso |
| Sturm läuten / Entwarnung | Knopf „Sturm läuten“ unten links oder `L`: weckt alle Wehrfähigen und bietet sie auf – auch nachts, auch ohne Waffenkammer; noch einmal = Entwarnung. Einzeln (auch Schlafende): „Wehr-Übersicht“ | Knopf „Sturm läuten“ |
| Streife (Patrouille) | Wehrleute auswählen, `P` oder „Streife festlegen“, Wegpunkte anklicken; Rechtsklick / Doppelklick / „Fertig“ schließt ab, `Esc` bricht ab. Fertige Wege und Dienstplan im Auswahlfenster und in der Wehr-Übersicht | Wegpunkte antippen, „Fertig“ |
| Palisade ziehen | „Palisade“ wählen, mit gedrückter linker Maustaste eine Linie ziehen (Klick = ein Stück); Tor nicht vergessen | Stück für Stück antippen, „Bauen“ |
| Schwierigkeit | vor dem Endlosspiel wählen (Friedlich · Normal · Hart); später im Infofenster des Almhauses ändern | ebenso |
| Wehrleute auswählen | anklicken; `Umschalt`+Klick nimmt dazu; Auswahlrahmen mit `Umschalt`+Ziehen oder Ziehen ab einem Wehrmann; `G` = alle | antippen; Knopf „Alle Wehrleute“ |
| Wehrleute befehligen | Rechtsklick auf Boden = hingehen, auf Feind = angreifen; `H` = Stellung halten; `Esc` hebt die Auswahl auf | Ziel (Boden oder Feind) antippen |

## Aufbau

Der Quelltext liegt getrennt nach Zuständigkeit in `src/` und wird von `build.mjs` zu `index.html` zusammengesetzt (three.js r160 aus `vendor/` wird eingebettet):

| Datei | Inhalt |
|---|---|
| `00_core.js`, `05_terrain.js`, `06_world.js` | Mathe, Rauschen, Ereignisbus; Höhenfunktion, Kartengrößen (Klein/Mittel/Groß) und Landschaftsarten (Alm, Hochgebirge mit Gletscher, Steig und Joch) – im Endlosspiel wählbar; Bäume, Felsen, Sträucher |
| `2g_hochgebirge.js`, `6i_hochgebirge_view.js` | Hochgebirge: Spalten und Bergung, Wettersturz, Rinnen und Lahner, Heizen, Wegsicherung der Steige, Klettersteig und Bergzeug, Gipfelkreuz (`Sim.berg`); Darstellung, Fenster „Steig und Gipfel“, Almanach-Seite |
| `10_data.js` | Waren, Gebäude, Wetter, Jahreszeiten, **Kampagnen und datengetriebene Missionen** |
| `20_sim.js` | Spiellogik ohne Grafik/DOM (Zustand ist reines JSON → Speichern/Laden) |
| `30_gfx_core.js` – `36_gfx.js` | Renderer, Himmel, Tag/Nacht, Post-Processing; prozedurale PBR-Texturen, Gelände, Bach, Gras, Wald (Jahreszeiten, Nässe, Schnee); Modelle, Szene |
| `33_organic.js`, `35_actors.js`, `35_characters.js` | Eigene organische Netze und Hautgewichte; Tieranatomie und Fellzeichnung; Gesichter, Kleidung, Hände und Skelette der Figuren |
| `50_audio.js` | Web-Audio: Atmosphäre, Glocken, Jodler, Ländler |
| `60_ui.js`, `style.css` | Oberfläche |
| `5b_seiten.js` | Bausteine gegen volle Fenster: Reiter, Blättern („Seite 1 / 3“), Klappabschnitte, Seiten im Infofenster, einheitliche Scrollbalken – geprüft mit `node tools/probe-menues.mjs <ordner>` (Desktop, Notebook, Handy hoch, iPad, Handy quer) |
| `21_`–`2d_` (Logik) und `61_`–`6e_` (Darstellung) | Module: Komfort, Kampf, Ereignisse, Nahrung, Kadaver, Almen, Gäste, Hof, Jahr, Schwierigkeit, Wald, Almanach – Aufbau und Erweiterungspunkte in `src/ERWEITERN.md` |
| `2m_stein.js`, `6t_stein_view.js` | Stein: Ware, Steinbruch (Standort und Ertrag nach Gestein, Steinbrecher), Steinmauer und Steintor als Ausbaustufe von Palisade und Tor, Ausbau je Abschnitt/Ring (`Sim.stein`); Modelle, gemeinsam gezeichnete Mauer, Infofenster, Almanach-Seite |
| `2j_krise.js`, `6l_krise_view.js` | Krise („Unsichere Zeiten“): Jahrgänge, Vorratsspeicher, Winterbericht, Obrigkeit, Nachbarn, Bettler und Marodeure, Enden; Leiste und Fenster „Lage“, Entscheidungsfenster `UI.entscheid` |
| `6c_missionen.js` | Missionen 2–5 der Kampagne I (Daten: Startaufstellung, Schritte, Dialoge, Ziele, Zeitgeber) |
| `6m_missionen2.js` | die fünf Missionen der Kampagne II „Speck und Gaudi“ |
| `6n_missionen3.js` | die sechs Missionen der Kampagne III „Schafe und Gletscher“ (Jochalm im Hochgebirge) |
| `70_tutorial.js` | Missionssteuerung (arbeitet die Missionsdaten ab; Aufbau der Daten im Dateikopf) |
| `80_main.js` | Spielablauf, Eingabe, Speichern, Hauptschleife |

```sh
node build.mjs                      # index.html neu bauen
node --test "tools/test/*.test.mjs" # Logiktests (Regressionen, fester Zufalls-Seed)
node tools/simtest.mjs              # Spiellogik headless durchspielen
node tools/missionsim.mjs           # alle Missionen ohne Browser durchspielen (Spielzeit je Schritt)
node tools/dauerlauf.mjs            # Endlosspiel über zwei Spieljahre mit allen Modulen, prüft Invarianten (--seed=, --jahre=, --alle, --status)
cd tools && npm i && cd ..          # einmalig für die Browser-Tests (nutzt installiertes Chrome)
node tools/play.mjs /tmp/shots      # Tutorial im Browser automatisch durchspielen (Screenshots)
node tools/play-mission.mjs sommer /tmp/shots   # eine Mission im Browser durchspielen (sommer, bluete, schulden, markttag, sauwetter, rauch, wirt, musikanten, almfest)
node tools/probe-assets.mjs /tmp/assets  # alle Modellstufen/Animationen prüfen, Referenztafel für Figuren und Tiere rendern
node tools/probe-gfx.mjs /tmp/gfx   # Grafik: feste Kamerapositionen, Tageszeiten, Wetter, Jahreszeiten, alle Stufen + Messung
node tools/probe-karte.mjs /tmp/karte high [perf]   # Kartengrößen: Übersicht, Ränder, Almen auf „Groß“, Kartenwechsel, Laden (+ Bildrate)
node tools/probe-wald.mjs /tmp/wald high           # Wald: Arbeitsgebiet per Klick/Touch, Bauplatz im Wald, Markierungen, Ring
node tools/probe-sau.mjs /tmp/sau high             # Schweine: Saustall, Räucherkammer (auch Einbau), Infofenster, Funkenflug, Waldmast (+ Bildrate)
node tools/balance-sau.mjs [tage] [kühe] [jahr]    # Messung: Ertrag von Saustall + Räucherkammer gegen die Käsekette
node tools/probe-schafe.mjs /tmp/schafe high       # Schafe: Schäferei, Herde, Hund, Bergführer, Webstube, Trieb mit Wettersturz
node tools/probe-seilschaft.mjs /tmp/seil high     # Seilschaft: Führer und Gäste im Fels, am Grat und am Gipfelkreuz (Hochgebirge, Bergalm, Alm), Verstiegener und Bergung
node tools/balance-schafe.mjs                      # Zahlen: Schafe + Loden gegen Kühe + Käse, Trieb mit/ohne Hund und Führer
node tools/probe-schmuggel.mjs /tmp/schmuggel high # Schmuggel: Grenze, Schwärzerbuch per Klick/Touch, Gang, Streife, Gefecht, Soldaten, Razzia
node tools/schmuggel-bilanz.mjs                    # Schmuggel in Zahlen: vorsichtig · gierig · mit Gewalt gegenüber dem Käsehandel
node tools/probe-hochgebirge.mjs /tmp/hg high [perf] # Hochgebirge: Landschaft, Sturz und Bergung, Wegsicherung, Wettersturz, Gipfelkreuz, Wechsel Alm ↔ Hochgebirge (+ Bildrate)
node tools/dauerlauf.mjs --land=hochgebirge        # derselbe Dauerlauf auf der Landschaft „Hochgebirge“ (ebenso: node tools/chaos.mjs --land=hochgebirge --map=mittel)
node tools/dauerlauf.mjs --land=bergalm            # Bergalm: der „Spieler“ erschließt die Stockwerke von der Schneise bis zum Gipfelkreuz (Zufallslauf: tools/chaos.mjs --land=bergalm --map=gross)
node tools/probe-stein.mjs /tmp/stein high         # Stein: Steinbruch trotz voller Alm (Vorschau mit Ertrag/Begründung), Steinbrecher, Ring-Ausbau über das Infofenster, Mischzustand, Hochgebirge, Hochformat/Touch
node tools/fixture-stein.mjs /tmp/stand.json       # (nur zur Nachvollziehbarkeit) so entstand der Alt-Stand tools/test/fixtures/stand-vor-stein.json – ein Endlosspiel von vor der Einführung der Ware Stein
node tools/probe-bergalm.mjs /tmp/ba high [perf]   # Bergalm: Stockwerke, Erschließung in Etappen, Schnee und Wetter nach Höhe, Wechsel der Landschaft (+ Bildrate, Wegsuche)
node tools/probe-saumzug.mjs /tmp/saum high        # Saumzug (Bergalm): Träger mit Last in Schneise und Stufen, Lager oben, Fenster mit Beständen, wartende Baustelle (Desktop und Hochformat)
```

Eine neue Mission ist ein weiterer Eintrag in `MISSIONS` (Startaufstellung, Schritte mit Dialogen, Zielen, Freischaltungen, Aktionen und Zeitgebern, dazu Stichtag und Niederlage-Bedingungen) plus ein Verweis in `CAMPAIGNS` – und ein Drehbuch in `tools/missionbot.mjs`, mit dem Tests und Browser-Skript sie bis zum Sieg durchspielen.

## Trailer aufnehmen

```sh
node build.mjs                                   # index.html aktuell bauen
node tools/trailer.mjs trailer/almsimulator-trailer.mp4 high   # etwa 5 Minuten; braucht ffmpeg (mit libx264 und aac) und das installierte Chrome
node tools/trailer.mjs /tmp/t.mp4 high --stills=/tmp/bilder --only=steig,kreuz   # nur Standbilder einzelner Szenen (zum Einrichten)
```

`tools/trailer.mjs` nimmt einen Trailer von gut 70 Sekunden auf (1920×1080, 30 Bilder/s, H.264 + AAC). Das Spiel läuft dabei nicht in
Echtzeit: Das Skript ersetzt vor dem Laden `performance.now` und `requestAnimationFrame` durch eine eigene Uhr, schaltet sie je Videobild
um genau 1/30 s weiter und reicht das Bild (Szene samt HTML-Titeln) an ffmpeg – das Ergebnis ist ruckelfrei, egal wie schnell der Rechner
ist. Der Ton entsteht in einem zweiten Durchlauf in Echtzeit aus der Musik und den Klängen des Spiels (Mitschnitt über WebAudio), ffmpeg
blendet die Szenen ineinander, legt den Ton darunter und gleicht die Lautheit an. Das Drehbuch steht in `tools/trailer/szenen.mjs`:
je Szene die Welt (Mission oder Endlosspiel), der Aufbau über `window.ALM`, die Kamerafahrt, die Titel – und am Ende der Zeitplan des Tons.
Gipfel, Joch und Steig kommen aus `Terrain.summit`, `Terrain.pass` und `Terrain.routes`; nach Änderungen an der Landschaft einfach neu
aufnehmen. Schalter: `--only=a,b` (nur diese Szenen), `--stills=<ordner>` (Standbilder statt Film), `--no-audio`, `--mbit=12`
(Obergrenze der Datenrate), `--keep` bzw. `--tmp=<ordner>` (Zwischendateien behalten). Der fertige Film gehört nicht ins Repository.

## Übersetzung

Das Spiel gibt es auf Deutsch, Englisch, Französisch, Italienisch und Schweizerdeutsch. Die Sprache folgt dem Browser (`de-CH` → Schweizerdeutsch, unbekannte Sprachen → Englisch), lässt sich unter „Einstellungen“ umstellen und mit `?lang=en` erzwingen.

Der Quelltext bleibt deutsch. `build.mjs` findet die Texte im Syntaxbaum (`tools/i18n-lib.mjs`), ersetzt sie durch `__t(nummer, werte …)` und packt die Kataloge `src/i18n/<sprache>.json` (deutscher Text → Übersetzung) samt Laufzeit `src/i18n/i18n.js` mit in die `index.html`. Fehlt eine Übersetzung, erscheint Englisch bzw. Deutsch.

```sh
node tools/i18n.mjs            # Stand je Sprache: fehlende, veraltete, falsche Einträge
node tools/i18n.mjs offen fr   # was auf Französisch noch fehlt
node tools/probe-i18n.mjs      # Prüfsprache im Browser: zeigt Texte, die am Katalog vorbeigehen
```

- **Neuer Text:** einfach deutsch in den Quelltext schreiben, danach `offen` je Sprache abarbeiten. Begriffe und Ton stehen in `src/i18n/GLOSSAR.md`.
- **Kleingeschriebenes Einzelwort** (`'gering'`) außerhalb einer Schablone sieht aus wie eine Kennung: mit `/*t*/'gering'` als Text markieren.
- **Eigennamen**, die nie übersetzt werden, stehen in `src/i18n/ignore.json`.
- **Neue Sprache:** Katalog anlegen und in `LANGS` in `src/i18n/i18n.js` eintragen.
