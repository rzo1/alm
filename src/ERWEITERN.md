# Erweitern ohne Umbau

Neue Spielteile kommen als **eigene Dateien** in `src/` dazu. `build.mjs` hängt alle `src/*.js` in Namensreihenfolge
aneinander (ein gemeinsamer Funktionsrumpf – alle `const` der früheren Dateien sind sichtbar).

| Präfix | Inhalt | darf benutzen |
|---|---|---|
| `21_`–`29_` | Spiellogik + Daten eines Moduls. **Kein DOM, kein three.js**, Zustand nur als JSON in `Sim.S` | `Sim`, `Sim.X`, `Bus`, `Terrain`, `World`, Daten aus `10_data.js` |
| `62_`–`69_` | Darstellung eines Moduls: Modelle, Szene, Oberfläche, Klang | zusätzlich `Models`, `Gfx`, `GfxWorld`, `UI`, `Icons`, `Sound`, `Tutorial` (erst zur Laufzeit, s. u.) |

Dateien `62_`–`69_` werden **vor** `70_tutorial.js` und `80_main.js` ausgeführt: `Tutorial` und `Game` gibt es beim Laden noch
nicht, in Funktionen/Callbacks (zur Laufzeit) aber schon. Initialisierung, die die Szene braucht, gehört in `Gfx.hooks.reset`.

## Daten (in der eigenen `2x_`-Datei)

```js
RES.forelle = { name: 'Forelle' }; RES_ORDER.push('forelle');       // Ware (Startwert 0, alte Spielstände werden ergänzt)
FOOD.push(['forelle', 2]);                                          // essbar: [Ware, Nährwert]
BALANCE.prices.forelle = 5;                                         // beim Händler verkaufbar
BALANCE.buy.gewehr = 25;                                            // beim Händler kaufbar
BUILDINGS.fischer = { name: '…', size: [6, 5], h: 4, cost: { bretter: 8 }, buildTime: 8, worker: 'Fischer', look: 'knecht', desc: '…' };
BUILD_ORDER.push('fischer');                                        // erscheint in der Bauleiste, sobald in S.unlocked
```

## Spiellogik – `Sim.hooks` und `Sim.X`

- `Sim.hooks.newGame.push((S, mission) => …)` – eigene Felder in `S` anlegen (z. B. `S.wolves = []`).
- `Sim.hooks.migrate.push(S => …)` – fehlende Felder in geladenen Ständen ergänzen. Läuft bei **jedem** Laden, muss mehrfach aufrufbar sein.
- `Sim.hooks.update.push((dt, S) => …)` – jeder Simulationsschritt.
- `Sim.hooks.demolish.push((b, destroyed) => …)` – kurz bevor ein Gebäude verschwindet.
- `Sim.hooks.heat.push((bedarf, S) => bedarf)` / `Sim.hooks.faith.push(S => 0…100)` – Brennholzbedarf je Haus und Heizrunde ändern bzw. eine
  Glaubensquelle melden, die kein Gebäude ist (Beispiel `2g_hochgebirge.js`).
- `Sim.hooks.endless.push(S => …)` – Übergang einer gewonnenen Mission ins Endlosspiel (`Sim.goEndless()`): Was das Modul nur im Endlosspiel
  führt, richtet es hier ein (Beispiel `2a_jahr.js`: Heu für den ersten Winter; beginnt das Endlosspiel im Winter, zieht ein Teil der Herde ins Tal).
- **Absicherung** (`Guard` in `00_core.js`): `Sim.hooks.update`, `Gfx.hooks.update/reset/pick` und alle Bus-Empfänger sind abgesichert – wirft ein
  Haken, laufen die übrigen weiter, nach `Guard.LIMIT` Würfen wird er abgeschaltet, der Spieler bekommt eine Meldung mit Modulnamen (Bus `guard`).
  In Tests und im Dauerlauf ist `Guard.strict = true` gesetzt: Dort fliegt jeder Fehler wie gewohnt durch (`boot(…, { guard: true })` schaltet die Absicherung ein).
- `Sim.hooks.canPlace.push((typ, x, z, rot, rect) => 'Grund' | { ok, why } | undefined)` – Platzierungsregel: ein Text verbietet den Bauplatz (erscheint in der Bauleiste), `{ ok: true }` erlaubt ihn endgültig (z. B. Brücke im Bach), `undefined`/`null` überlässt es der Standardprüfung.
  `Sim.hooks.placeNote.push((typ, x, z, rot) => 'Hinweis' | undefined)` – Hinweis zu einem **erlaubten** Bauplatz (`canPlace(...).note`, erscheint in der Platzierleiste; z. B. der Ertrag eines Steinbruchs an dieser Stelle).
  `Sim.canPlace(typ, x, z, rot, opt)` reicht `opt` als sechstes Argument an die Hooks durch; `{ ignoreAlm: true }` prüft ohne die Alm-Regeln (Einzugsgebiet, Gebäudegrenze, Brücke) – für Tests und Missionsaufbau.
- Almen (`26_almen.js`): Gebaut wird nur im Einzugsgebiet einer Alm, je Alm höchstens `BALANCE.alm.main` Hauptgebäude. Kleinbauten, die nicht mitzählen sollen, bekommen `BUILDINGS.x.small = true`;
  `BUILDINGS.x.remote = true` (Außenposten, z. B. der Steinbruch am Fels) darf zusätzlich außerhalb des Einzugsradius stehen und gehört dann zur nächstgelegenen Alm. Abfragen über `Sim.almen` (`list()`, `of(x, z)`, `count(id)`, `bridged()`, `canFound()`).
- `Sim.hooks.market.push(S => false | undefined)` – Markttag im Endlosspiel: liefert ein Haken `false`, kommt der Händler an diesem Markttag nicht
  (der nächste Termin `S.nextMarket` ist dann schon gesetzt; wer ihn vorziehen will, setzt `S.nextMarket = S.day + 1`).
- `Sim.X.PLANNERS[typ] = (a, b) => [Schritte]` – Arbeitsablauf für den Arbeiter eines Gebäudes mit `worker`.
  Schritte: `X.go(x, z, 'Status')`, `X.anim('work'|'chop'|'saw'|'milk'|'gather', sek, 'Status', { fx, fz, snd, busy })`, `X.wait(sek, 'Status')`, `X.act('name', {…})`.
- `Sim.X.ACTIONS.name = (a, st) => …` – eigene Aktionen; `deliver` (`{ res, n }`) und `take` gibt es schon.
- `Sim.X.DUTIES.k = a => [Schritte] | null` – Sonderauftrag. Ist `a.duty = { k, … }` gesetzt, geht er normaler Arbeit **und der Nachtruhe** vor
  und der Bewohner bekommt keine neue Stelle. Aufheben mit `a.duty = null`. Vor dem Setzen ggf. `X.freeAgent(a)` (gibt Stelle und Vormerkungen frei) und `a.plan = []`.
  **Fremde Aufträge nie einfach überschreiben:** Wer einem Bewohner einen Auftrag gibt oder ihn entfernt, obwohl er schon einen (fremden) haben kann
  (Krankheit, Abwanderung, Tod, Aufbieten), ruft vorher `X.endDuty(a, grund)`. Das Modul des alten Auftrags räumt in `X.DUTY_END.k = (a, auftrag, grund) => …`
  auf (Gewehr zurück ins Lager, Turm verlassen, Vormerkung am Kadaver/Nest lösen, Getragenes ablegen).
- Kühe verschwinden nur über `Sim.removeCow(kuhOderId, grund)` (räumt die Pläne der Bewohner, die sie gerade melken); Meldung und Bus-Ereignis macht das
  aufrufende Modul. Eine Kuh mit `c.thief` (wird von einem Dieb weggetrieben) darf kein Modul umlenken – weder Glocke noch Abendtrieb noch Almabtrieb.
- Bruchholz (`2d_bruchholz.js`): Ohne benutzbare Holzfällerhütte und ohne Bretter für eine neue sammelt ein Bewohner langsam Holz (`a.duty.k = 'bruchholz'`).
- Gebäudeschaden: `Sim.damage(id, anteil, ursache)` (0…1; unter 0.5 steht der Betrieb still, bei 0 zerstört → `building:destroyed`),
  `Sim.repair(id)`, `Sim.hpOf(b)`, `Sim.usable(b)`. Die Oberfläche zeigt Zustand und „Reparieren“ schon an.
  `Sim.repairCost(b)` rechnet aus den Baukosten samt Stufen; Waren mit `RES.x.repair = false` (Stein) werden dabei **nie** fällig – wer Stein als
  Kosten einführt, kann so keine Reparatur-Sackgasse bauen (bliebe nichts übrig, kostet die Reparatur ein Brett).
- Wege: `Sim.findPath(ax, az, bx, bz)`, `X.follow(e, path, speed, dt)` (braucht `e.pi`), `X.blocked(x, z)`, `X.trailFromValley(tx, tz)`; Tal-Eingang `X.VALLEY`.
- Gewitter: `Sim.X.GEWITTER[typ] = { ruht, drin, s }` – `ruht` (true oder `(a, b) => bool`): Arbeit im Freien, der Arbeiter wartet drinnen (`Sim.X.schutz(a)`); `drin`: wer nur wartet, wartet im Haus. Einzelne Schritte im Freien: `{ draussen: 1 }`. Ohne Eintrag läuft die Arbeit weiter. Sonderaufträge laufen weiter, außer `Sim.X.GEWITTER_DIENST[k] = 'leer' | 'immer'` – dann liefert der Planer bei `Sim.X.gewitter()` selbst `schutz(a)`. `Sim.imHaus(a)`: unsichtbar wie Schlafende, aber wach.
- Nachtarbeit: `Sim.X.NIGHT[typ] = (a, b) => true|false` – liefert der Haken `true`, plant der Arbeiter dieses Gebäudes auch nachts wie am Tag (Jäger bei Wolfsalarm).
- Lagerstelle: `Sim.depot(x, z)` (auch `X.depot`) liefert den nächstgelegenen fertigen Almmittelpunkt (`BUILDINGS.x.almCenter`, das eigene Bachufer geht vor). Wer Ware „aus dem Lager“ holt
  oder Leute irgendwo unterbringt, nimmt diese Stelle statt fest das Almhaus – die Waren selbst bleiben ein gemeinsamer Vorrat.
- Mahlzeiten: `Bus.on('eaten', (gegessen, bedarf) => …)` – der Kern meldet jede Mahlzeit der Bewohner als `{ ware: menge }` (Bedarf in Nährwert). Nur was hier steht, wurde gegessen
  (nicht verkauft, ausgeschenkt oder verdorben).
- Markttag-Anzeige: `Sim.hooks.marketSkip.push(S => anzahl)` – so viele kommende Markttage fallen sicher aus (z. B. Wegsperre); `Sim.marketIn()` rechnet sie ein.
- Einbauten (`b.host`): `Sim.usable(b)` ist für einen Einbau nur wahr, solange auch sein Wirtsgebäude benutzbar ist.
- **Kennwerte eines Gebäudes immer über `Sim.prop(b, 'kennwert')` lesen**, nie direkt aus `BUILDINGS.typ.kennwert` – sonst greifen weder Ausbaustufen
  noch die Größe als Einbau (siehe „Ausbaustufen und Einbauten“).
- Gasthaus-Karte: Waren mit `RES.x.dish = true` (und einem Händlerpreis) stehen von selbst als Gericht auf der Karte des Berggasthauses (`Sim.gaeste.menu()`, Preis × `BALANCE.gaeste.dishMarkup`);
  `Sim.gaeste.demand()` nennt, wonach gerade gefragt wird.
- Jagd- und Fangzeiten: `SEASONS[k].hunt` / `.fish` (Anteil der vollen Zeit, nur bei laufendem Jahr), `SEASONS[k].ice` (Bach zugefroren); Abfrage `Sim.nahrung.season()`.
- Neue Leute: `X.addAgent({ ...X.freshPerson(), x, z })`. `freshPerson` liefert Name, `g` (`f` Magd, `m` Knecht) und `haut` (fehlt = hell, 1 braun, 2 dunkel) ohne Zufallszahl der Simulation; fehlt `g`, ist es jemand aus einem alten Spielstand (Knecht, Aussehen wie bisher). Bezeichnungen über `Leute.beruf(typ, a)`, `Leute.stand(a)`, `Leute.frau(a)` (`10_data.js`); neue Berufe mit `Leute.FRAU.typ = …` bzw. `Leute.MANN.typ = …`. Wer fortgeht und wiederkommt, behält sein Aussehen mit `Leute.merk(a)`. Bilder: `node tools/probe-vielfalt.mjs <ordner> low|medium|high`.
- Sonst: `X.isNight()`, `X.nearestB(typ, x, z)`, `Sim.builtOf(typ)`, `X.addAgent`, `X.freshName`, `Sim.addStat/stat`.
- Jahreslauf (`2a_jahr.js`, greift nur bei `S.seasons`): Arbeitszeit je Jahreszeit `Sim.nightFrom()/nightTo()` (`SEASONS[k].nightFrom/nightTo`);
  verderbliche Ware kennzeichnen mit `RES.x.perish = Sekunden` (720 = ein Spieltag); Heulager `BUILDINGS.x.hay = Menge`; Hilfskraft, die ein Modul
  selbst einteilt, `BUILDINGS.x.hand = 'Name'`; Preise je Jahreszeit `SEASONS[k].sell/.buy = { ware: faktor }` (Einkauf über `Sim.buyPrice(ware)`);
  weitere Anlässe fürs Eintreiben der Kühe `Sim.komfort.reasons.push((S, stall) => '' | 'anlass')`. Abfragen und Auslöser über `Sim.jahr`.
  Dateien `2a_…`/`6a_…` sortieren nach `29_…`/`69_…` (weitere Module: `2b_`, `6b_` …).
- Schwierigkeitsgrad (`2c_schwierigkeit.js`): `S.diff` = `'friedlich' | 'normal' | 'hart'`; Stellschrauben als Daten in `BALANCE.diff[grad]`. Module lesen sie nur über
  `Sim.diff('schlüssel')` (Zahl, **1 wenn unbekannt**) und setzen den Faktor dort ein, wo sie Zufallsraten oder Verbräuche bestimmen; 0 heißt „kommt nie vor“.
  Neuer Schlüssel = je eine Zahl in den drei Datensätzen. Missionen legen den Grad mit `mission.diff` fest. Wechsel im Spiel: `Sim.schwierigkeit.set(grad)`, Bus `diff`.
- Feindarten (`22_kampf.js`): Daten in `BALANCE.kampf.foes.art = { name, plural, akk, sub, states, text, hp, dmg, range, cd, speed, flee, ai: 'wolf'|'dieb'|'soeldner', via, scares, wall, size, model/look/weapon }`,
  eigenes Verhalten über `Sim.kampf.kinds.art = { step(f, dt, S, def, pack), init?, size?, pack? }` (Werkzeuge in `Sim.kampf.ai`), zufällige Überfälle über ein Gewicht in `BALANCE.kampf.chance.art`,
  eigenes Modell über `KampfView.models.name = seed => …`. Unbekannte Arten laufen mit `BALANCE.kampf.unknown` weiter.
- Wände: `BUILDINGS.x.wall = true` sperrt alle Wege, `gate: true` nur die der Feinde, `grid: true` rastet im 2-m-Wegegitter ein, `line: true` lässt sich in der Bauleiste als Linie ziehen.
  **Niemand außer den Feinden geht durch ein Wandstück** – auch nicht, wenn ein Ring kein Tor hat: `Sim.findPath` endet dann vor der Wand an der
  Stelle, die dem Ziel am nächsten liegt (`weg.cut === true`; mit `strict` weiterhin `null`), und `X.follow` (ohne `raw`) hält vor jedem Wandstück an
  (kürzt den Weg, `weg.cut`, und meldet „angekommen“). Wer am Wegende etwas tut, das nur am Ziel Sinn hat (einziehen, abliefern, verschwinden), fragt
  `X.wandTrennt(x, z, zielX, zielZ)` – das gilt auch nach dem Laden, wenn `weg.cut` verloren ist. Der Kern macht das für Bewohner (bleiben an der Wand
  stehen, Status „Kommt nicht durch“, Plan und Vormerkungen fallen), Kühe (`X.cowHalt`: grasen auf ihrer Seite weiter) und den Händler (wartet draußen
  vor der Wand bzw. eingeschlossen auf ein Tor), `27_gaeste.js` für Wanderer (kehren um, Rufverlust). Läufer ohne `follow` (Hund, Schafe) fragen
  `X.wandVor(x0, z0, x1, z1)` vor jedem Schritt, `X.inWand(x, z)` nennt Stellen in einem Wandstück. Feinde nehmen `X.pathRaw` (wie früher: ohne Weg
  die Luftlinie) und `follow(…, raw = true)`. Bus `wand:halt (wesen, 'bewohner' | 'kuh' | 'haendler' | 'gast')`; Warnungen und „Hier ein Tor
  einsetzen“: `Sim.kampf.locked()`, `gateBlock(wandId)`, `toGate(wandId)`, Bus `kampf:locked` / `kampf:unlocked` / `kampf:togate`.
  Wege der Feinde: `X.pathFoe(ax, az, bx, bz)` (`null` = nicht erreichbar), `X.pathOpen` (ohne Wände – zum Durchbrechen), `X.wallAt(x, z)`, `X.blockedFoe`, `X.wallCount()`, `X.snap(v)`.
- Tod eines Bewohners: `agent:dead (a, ursache, stelle)` (Kampf) und `agent:died (a, ursache, stelle)` (Fieber) – `stelle = { type, name } | null` ist die letzte Arbeitsstelle (beim Ereignis ist `a.job` schon frei).
- Meldungen an den Spieler: `Bus.emit('toast', text, 'warn'|'good'|undefined)`. Eigene Ereignisse frei über `Bus.emit/on`.
- **Zufällige Ereignisse nur bei `S.mode === 'endless'`.** Für Missionen und Tests braucht jedes Ereignis einen direkten Auslöser
  als Funktion (z. B. `Sim.events.trigger('flood')`), anzuhängen über `Sim.name = { … }`.
- `S.mode`: `'tutorial'` (Mission läuft), `'endless'`, `'menu'` (Titelbild – dort passiert nichts Schlimmes).

## „Was ist neu“ – `Neuigkeiten` (`6x_neuigkeiten.js`)

Band oben rechts im Hauptmenü mit Fenster. Bei jeder Veröffentlichung, die man im Spiel bemerkt: oben in `LISTE` einen Tag mit Punkten `[Symbol, Titel, Text]` ergänzen, kurz und aus Sicht der Spieler. Das Band leuchtet dann, bis das Fenster einmal offen war.

## Forschung – `Sim.forschung` (`2o_forschung.js`, Fenster `6v_forschung_view.js`)

Nur im Endlosspiel; in Missionen liefern alle Abfragen den neutralen Wert (Faktor 1, Zuschlag 0). Daten in `BALANCE.forschung`: `max` (24 Ränge zusammen),
`tore` (nötige Ränge im Zweig je Reihe), Kosten, `gebuehr` fürs Verlernen und `liste` mit `je` (Wirkung je Rang), `syn` (Synergien `{ andere: Zuschlag je Rang }`) und `cap` (Obergrenze).
- Wirkung einbauen: `Sim.X.faktor('milch' | 'reife' | 'bau' | 'wege' | 'preis' | 'kaese' | 'treffer' | 'heilung' | 'wand' | 'schaden' | 'erz' | 'grubenholz' | 'schmiede' | 'unglueck')` malnehmen bzw. `Sim.X.plus('cows' | 'comfort' | 'haupt' | 'gewitter' | 'silber' | 'gold')` addieren.
  Heu, Brennholz, Verderb und Berggefahr stecken schon in `Sim.diff('hay' | 'heat' | 'spoil' | 'berg')`; mehr Kühe und Wohnlichkeit in `Sim.prop`.
- Neue Forschung = ein Eintrag in `liste` (freier Platz `reihe`/`spalte`), ihr Schlüssel in `FAKTOR`, `DIFF` oder `PLUS`, dazu Symbol (`BILD`) und Wortlaut (`EFF`) in der Ansicht. Ein Zweig hat 16 Ränge (vier Zweige: 64), vergeben werden höchstens `max` – `forschung.test.mjs` prüft das.
- Verkaufspreise immer über `Sim.priceNow` / `Sim.sellValue` bzw. `Sim.X.preis(ware)` lesen, nicht aus `S.trader.prices` – sonst fehlen Marktrecht und Siegel.
- `BUILDINGS.x.single = true`: als Einbau nur einmal möglich. Bus: `forschung:start (id)`, `forschung:done (id, rang)`, `forschung:reset (zweig | null, anzahl)`.

## Bergwerk und Schmiede – `Sim.bergwerk` (`2p_bergwerk.js`, Ansicht `6w_bergwerk_view.js`)

Nur im Endlosspiel und erst mit der Forschung `schuerf`; Standort über `Sim.stein.site` (Geröll oder Felsblöcke, keine Lesesteine). Daten in `BALANCE.bergwerk`.
- Neue Waren `erz`, `glocke`, `silber`, `gold` erscheinen erst, wenn ein Bergwerk oder eine Schmiede steht (`RES.x.when`), und erst dann nennt der Händler einen Preis (`RES.x.markt(S)`; ohne `markt` hat jede Ware aus `BALANCE.prices` immer einen). `BALANCE.satt` bremst den Verkauf.
- Zustand je Bergwerk in `b.bw`: `ader` (Stück bis zur Erschöpfung), `tiefe` (vorgetriebene Strecken), `vor` (laufender Vortrieb), `un` (Unglück). `S.bergregal` zählt Silber und Gold für die Abgabe.
- `info(b)` für Anzeigen, `vortrieb(id)`, `ware(id, 'eisen' | 'glocke')`, `unglueck(id, 'einsturz' | 'wasser' | 'wetter')` löst ein Unglück direkt aus (Tests, Bilder). Zufällig geschieht es nur, wenn Zufallsereignisse an sind.
- Wer im Stollen ist, trägt `drin` am Planschritt (`Sim.imHaus`) und wird nicht gezeichnet. Bus: `bergwerk:unglueck (b, art, opfer)`, `bergwerk:gerettet (b, a)`, `bergwerk:taub (b)`, `bergwerk:vortrieb (b, tiefe)`.

## Ausbaustufen und Einbauten – `Sim.ausbau` (`29_einbauten.js`), Kern `Sim.prop/upgrade/addAnnex`

Ausbauen ist der Weg, auf wenig Platz mehr zu leisten: Stufen und Einbauten zählen nicht gegen die Gebäudegrenze der Alm.

**Eine Ausbaustufe für das eigene Gebäude = eine Zeile Daten plus ein Modell:**

```js
BUILDINGS.saustall.levels = [{ name: 'Großer Saustall', cost: { bretter: 16, taler: 20 }, time: 12, pigs: 9, notes: ['Suhle'] }];   // im eigenen Modul
Models.LV.saustall = [(b, hAt, opt) => { … }];                 // Modell der Stufe im selben Grundriss (opt.ref = das Gebäude, fehlt im Vorschaubild)
Sim.ausbau.PERKS.pigs = (neu, alt) => `${neu} statt ${alt} Schweine`;   // Wortlaut des Stichpunkts im Infofenster (sonst bleibt der Kennwert stumm)
```

und überall im Modul `Sim.prop(b, 'pigs')` statt `BUILDINGS.saustall.pigs`. Mehr braucht es nicht: Knopf, Kosten, Umbauzeit, Gerüst, Modelltausch,
Speichern/Laden, Reparaturkosten (Baukosten samt Stufen, `Sim.worth`), Almanach und das ▲ in der Bauleiste kommen von selbst.
- Der Betrieb läuft während des Umbaus weiter (`b.up` = Restzeit); danach `b.lvl + 1`, Bus `building:upgraded`. Alte Stände: Stufe 0.
- **Stufen nur anhängen**, nie umsortieren (Spielstände merken sich `b.lvl`). Eine Stufe mit `when: (S, b) => bool` gibt es erst, wenn die Funktion wahr
  liefert (`Sim.nextLevel` liefert sonst `null`, Knopf und ▲ fehlen) – so stören neue Stufen keine frühere Mission (Beispiel: Steinmauer, `2m_stein.js`).
- Kennwerte, die der Kern für **jedes** Gebäude versteht: `speed` (Faktor auf alle Arbeitsschritte mit `busy: b.id`), `maxWorkers`, `staff` (Kopfzahl ohne
  eigene Zuteilung), `tough` (Faktor auf jeden Schaden über `Sim.damage`), `housing`, `comfort`, `faith`, `hay`, `annexSlots`, `annexNoise`.
  Ein Kennwert darf eine Funktion des Gebäudes sein (`speed: b => Sim.ausbau.nearWater(b) ? 2 : 1.4`).
- `Sim.ausbau.perks(typ, stufe)` liefert die Stichpunkte („9 statt 6 Kühe · Heuboden für 20 Heu“) aus den Daten; `notes` hängt freie Stichpunkte an.

**Einbauten** (Betrieb im Haus statt eigenes Gebäude): Was sich plausibel unter ein Dach bringen lässt, ist einbaubar.
- Anmelden: `annexOf: [wirtstypen]` am eigenen Datensatz oder `Sim.ausbau.into(typ, wirte, { noise, size })` – die Tabelle `ANNEX` in `29_einbauten.js`
  merkt Typen auch per Namen vor (fehlende werden übersprungen und greifen, sobald ihr Modul geladen ist; `wire()` läuft bei Spielstart und Laden).
- Wirtsgebäude: `annexSlots` am Datensatz bzw. an der Stufe (wächst mit dem Ausbau: Wohnhaus 0/1/2, Almhaus 1/2/3, Gasthaus 1/2/3, Stall 0/1/2 …).
- Grenzen, damit es eine Entscheidung bleibt – alles Daten am Einbau-Typ: `annex: { kennwert: wert }` = Größe als Einbau (gilt, bis das Wirtsgebäude voll
  ausgebaut ist; `annexFixed: true` = bleibt immer klein), `annexCost` (Kostenfaktor, sonst 1,25), `noise` (Störfaktor × `annexNoise` des Wohnhauses →
  `Sim.comfortOf(haus)`), `annexFrom: { wirt: stufe }` (erst ab dieser Stufe), `annexOnly: true` (gibt es nur als Einbau: nicht in der Bauleiste,
  `Sim.place` lehnt ab), `unlockWith: 'typ'` (gilt als freigeschaltet mit einem anderen Gebäude). Einbauten lassen sich nicht ausbauen und teilen das
  Schicksal des Hauses. Abfragen: `Sim.annexBlock(wirtId, typ)` (Grund oder ''), `Sim.annexCost(typ)`, `Sim.annexOptions(b)`,
  `Sim.ausbau.annexNotes(typ, wirt)` (Stichpunkte vor dem Einbau), `hosts(typ)`, `guests(typ, stufe)`.
- Ein Einbau ist ein normaler Gebäudeeintrag mit `b.host` (Ort und Eingang = Wirtsgebäude, `Sim.doorOf`). Module, die Orte am eigenen Gebäude berechnen
  (Auslauf, Sitzplätze) oder `Gfx.buildingObj(b.id)` benutzen, müssen damit rechnen, dass es für einen Einbau kein eigenes Szenenobjekt gibt.
- Wohnen unter fremdem Dach: Einbauten mit `housing` (die `kammer`) sind Wohnstätten wie jede andere; das Wirtsgebäude bestimmt über `roomComfort`
  (Zuschlag/Abzug), `roomHeat` (Anteil Brennholz) und `roomWarn` (Sekunden Vorwarnung bei Nacht), wie es sich dort lebt. Wer eine Stelle antritt, zieht
  in ein freies Bett im selben Haus (`X.liveIn`, Bus `agent:moved`); wer sein Dach verliert, nimmt das nächste freie Bett (`X.rehome`).

## Karte – `Terrain`, `World` (wählbare Größe)

- Die Karte ist nicht fest: `Sim.newGame(mission)` baut die Karte `mission.map` (`'klein'` = Vorgabe, `'mittel'`, `'gross'` oder `{ size, seed }`),
  `Sim.load` die des Spielstands (`S.map = { size, seed }`, alte Stände → klein) – jeweils **bevor** der Zustand benutzt wird. Der Dialog vor dem
  Endlosspiel reicht die Wahl als `startMission('endlos', { season, map })` durch. Tutorial, Kampagne und Titelbild spielen auf „klein“.
- **Nichts von der Karte beim Laden der Datei festhalten.** `Terrain.PLAY_R`, `Terrain.HALF`, `Terrain.playZ` (Südgrenze), `Terrain.valleyZ`,
  `X.VALLEY.z`, `World.trees/rocks/bushes/playTreeCount`, `X.navWater`, `Sim.almen.SITES` gelten für die aktive Karte und werden bei Bedarf abgefragt.
  Wer aus Gelände oder Welt etwas vorberechnet (Raster, Abschnitte, Zwischenspeicher, Szenenobjekte), baut es bei `Bus.on('map:build', karte => …)`
  neu – das Ereignis kommt nach dem Geländeaufbau, die Empfänger laufen in Dateireihenfolge (Welt → Wegegitter → Module → Darstellung), und zwar
  **vor** `newGame`-/`migrate`-Haken und vor `state:new`. Feste Koordinaten nur nahe der Heimalm verwenden; Kartenrand = `Terrain.PLAY_R`.
- Geografie: `Terrain.streams` (Bachläufe `{ id, name, x(z), y(z) }`, der Bergbach zuerst; auf „Groß“ zusätzlich der Waldbach), `Terrain.streamNear(x, z)`,
  `Terrain.region(x, z)` (`'west' | 'ost' | 'hoch' | 'wald'`), `Terrain.spots` (Almböden je Landschaftsteil), `Terrain.terrace` (z der Geländestufe).
  Neue Größen: Eintrag in `Terrain.SIZES` (Spielradius so wählen, dass `R − 102` durch 16 teilbar ist – das Bergpanorama schließt dann fugenlos an),
  Holunderplätze in `World.BUSH_SPOTS`. Karte „klein“ ist durch Prüfsummen festgeschrieben (`tools/test/karte.test.mjs`).
- Darstellung: `GfxWorld` baut Maske, Gelände, Bach, Wald und Felsen bei `map:build` neu und gibt die alten Geometrien frei; Shader rechnen mit
  `uMapW`/`uMapH` (Kantenlänge/halbe Kantenlänge des Detailgitters) statt fester 256 m.

## Landschaftsart und Hochgebirge – `Terrain` (`05_terrain.js`), `Sim.berg` (`2g_hochgebirge.js`)

- **Landschaftsart**: `mission.map = { size, seed?, land: 'alm' | 'hochgebirge' }` (eine bloße Größe wie `'mittel'` bleibt Alm). Sie steht in
  `Terrain.map.land` und im Spielstand `S.map.land` (alte Stände → `'alm'`); `Terrain.LANDS` nennt Name, Hinweis und erlaubte Größen
  (Hochgebirge: mittel, groß – „klein“ wird zu „mittel“; Bergalm: nur groß, siehe unten). Der Dialog vor dem Endlosspiel reicht die Wahl als `onStart({ …, map, land })` durch.
- **Niemand muss nach der Landschaft fragen** – diese Abfragen gibt es immer, auf der Alm mit Leerwerten: `Terrain.ice(x, z)` (Eis 0…1),
  `Terrain.scree(x, z)` (Geröllfeld 0…1, kein Baugrund), `Terrain.pass` (`{ x, z, name }` | `null`), `Terrain.route('pass' | 'gipfel')`
  (Wegpunkte; `[]` ohne Pass), `Terrain.routes` (mit Abschnitten `segs: [{ id, name, gefahr, a, b }]`), `Terrain.onRoute(x, z, breite)`,
  `Terrain.summit` (`{ x, z, y, name }` – auch auf der Alm: Vorgipfel des Hausbergs), `Terrain.crevasses` (`[{ x, z, r, len, rot }]`),
  `Terrain.lakes`, `Terrain.chutes` / `Terrain.slides` (Steinschlagrinnen, Lawinenstriche: `{ id, name, x, z, dx, dz, len, w }`),
  `Terrain.ways` (Almwege), `Terrain.treeline`, `Terrain.glacier` (`{ zG, zP, zS, cx(z), w(z) }` | `null`). Bachläufe können eine Quelle haben
  (`stream.from` = z des Gletschertors: nördlich davon kein Wasser) und trüb sein (`stream.milky`). Baumarten: `World.TREES[t.type]`
  (`{ name, wood }` – 2 = Zirbe, 3 = Latsche mit wenig Holz).
- **Kern-Haken** (neu): `Sim.hooks.heat.push((bedarf, S) => bedarf)` ändert das Brennholz je bewohntem Haus und Heizrunde (ersetzt
  `SEASONS[k].heat` – so heizt das Hochgebirge schon im Frühling und Herbst, ein Wettersturz überall); `Sim.hooks.faith.push(S => 0…100)`
  meldet eine Glaubensquelle, die kein Gebäude ist (Gipfelkreuz).
- **`Sim.berg`** (vollständige Liste im Kopf von `2g_hochgebirge.js`):
  - Gefahr eines Ortes: `crevasseAt(x, z)`, `danger(x, z)` → `{ ice, crevasse, rockfall, avalanche }` (0…1), `risk(x, z)` (Unfall je Sekunde,
    berücksichtigt Steig, Sicherung, Neuschnee, Nebel), `speed(x, z)` (Tempofaktor gesicherter Abschnitte).
  - **Eigene Läufer** (Herde, Träger, Schmuggler): `check(e, dt, opt)` würfelt für `e = { x, z }` und liefert `null` oder
    `{ kind: 'sturz' | 'verletzt' | 'verirrt', seg, crevasse }`; wer am Seil eines Führers geht, bekommt `e.seil = true` (oder `opt.roped`).
    Ebenso sicher ist, wen das Schafe-Modul als gesichert meldet (`a.roped`, `Sim.schafe.secured(x, z)`); `danger(x, z)` nennt auf dem Steig die
    Gefahr des Abschnitts abzüglich seiner Sicherung (Verlustrate für Herden). Was das Modul daraus macht, meldet es mit `report(art, wesen, x, z, verloren)` (Bus `berg:fall`, Statistik). Bewohner, Kühe und Wanderer
    behandelt `Sim.berg` selbst. Weg über den Steig: `pathTo(x, z, 'pass' | 'gipfel', wegpunkt?)`.
  - Wetter: `wettersturz({ warn, dur })`, `storm()`, `endStorm()`, `snow()` / `setSnow(v)`, `passOpen()`, `cold()` (Kälte fürs Vieh 0…1).
    Die Wetterlage heißt `WEATHER.wettersturz` (`S.weather.type`); wer Wetterlagen aufzählt, sollte unbekannte wie „bewölkt“ behandeln.
  - Verunglückte: `falls()`, `rescue(fallId?, helferId?)`, `autoRescue(an)`.
  - Wegsicherung: `segments()` → `[{ id, name, route, von, bis, mitte, gefahr, sicher, zustand, arten, job, klettern, offen, steil }]`, `options(segId)`, `secure(segId, art)`
    (Arten und Kosten in `BALANCE.berg.secure` – neue Art = ein Datensatz mit `for: [gefahren]`), `winter()`, `hit(x, z)`.
  - **Gipfel, Klettersteig, Bergzeug:** `Terrain.summit` ist ein eigener Berg abseits des Jochs (Hochgebirge/Bergalm: der Eiskogel, höchster
    Punkt im Umkreis von 300 m); `Terrain.routes.gipfel` führt über den Passsteig ans Joch und von dort in Kehren hinauf (`n0` = Index, an dem
    der Anstieg beginnt; Wegsteigung ≤ 1,12). Abschnitte mit `klettern: true` (`wand`, `grat`; Alm: `schrofen`, `grat`) sind ohne die
    Sicherung `seil` (Zustand ≥ `BALANCE.berg.zeug.seil`) für alle gesperrt: `offen('gipfel')`, `offen(segId)`, `sperre()` → `{ id, name, text }`.
    Wer einen eigenen Läufer auf den Gipfel schicken will, fragt `offen('gipfel')` und nimmt `pathTo(x, z, 'gipfel')`.
    Ware `bergzeug` (ein Stück je Person, geliehen, nicht verbraucht): Bewohner nehmen und geben es von selbst (`a.zeug`); `zeug()` →
    `{ vorrat, unterwegs, gesamt, fuehrer }`. Eigene Läufer geben `check(e, dt, { zeug: true | false })` an bzw. setzen `e.zeug`; ohne Angabe
    zählt, ob Bergzeug greifbar ist. `danger()` und `gefahr()` (Faktor für Gänge übers Joch) werden ohne Bergzeug größer. Missionen legen
    `start.res.bergzeug` an und schreiben vorbereitete Klettersteige nach `S.berg.seg.wand.s.seil` / `.grat.s.seil`.
    Die Kamera darf die Spielfläche im Streifen `Terrain.view` (Joch → Gipfel) verlassen (`Cam.clampTargets` in `36_gfx.js`).
  - Gipfelkreuz: `kreuz()` → `{ st, stage, progress, balken, von, hp, buch, fix }`, `kreuzStart()`, `kreuzWeihe()`, `kreuzHit(schaden)`, `kreuzRepair()`.
    Für Missionsziele: `Tutorial.CHECK.fn` mit `Sim.berg.kreuz().st === 5` oder die Statistik `berg.kreuz`, `berg.gipfel`, `berg.gesichert`,
    `berg.gerettet`, `berg.stuerze`, `berg.tote`, `berg.wetterstuerze`, `berg.abgewiesen`, `berg.zeugVerloren`, `earned.leihzeug`.
  - Karten-Gefahren: `hazard('rockfall' | 'avalanche', id?)` löst an einer Rinne/einem Lahner aus (über `Sim.events`), `guard(lahnerId)` = Schutz
    durch `lawinenverbau` (Kleinbau).
  - Bus: `berg:warnung (zustand)` (ein Wettersturz zieht auf), `berg:wettersturz ({ phase: 'run', t, dur }, 'start')` beim Losbrechen und
    `berg:wettersturz ({ phase: 'end', over: true }, 'end')` am Ende, `berg:fall (fall, wesen)`, `berg:rescued`, `berg:tot`, `berg:pass (offen)`,
    `berg:secured (segId, art)`, `berg:decay`, `berg:kreuz (kreuz())`, `berg:weihe (kreuz())` – an `berg:weihe` kann ein Fest-Modul eine Bergmesse hängen.
  - Zustand: `S.berg`; an Bewohnern `a.duty.k = 'spalte' | 'bergung' | 'steigbau' | 'kreuz'`, `a.seilT`; an Kühen `c.kraft` (fehlt = 1).
    Schwierigkeit: Schlüssel `berg` in `BALANCE.diff`. Neue Waren `eisen` und `bergzeug`, Bauverbote auf Eis und Geröll über `Sim.hooks.canPlace`.
- Darstellung: `GfxWorld.WU.uLand` / `uLandTex` (Eis, Spaltenrisse, Geröll, Firn), `uFresh` (Neuschnee 0…1, legt sich auch auf Dächer und Bäume),
  `GfxCore.env.fog` (zusätzlicher Nebel 0…1 – setzt, wer Nebel braucht). Wetter nach dem Ort (Bergalm im Wettersturz): `GfxCore.env.hiZ` (z der Grenze oder `null`), `hiW` (halbe Breite des Übergangs), `fogHi` (Nebel 0…1 nördlich davon), `hiK` (0…1: dort Schnee statt Regen), `hiY`/`hiR` (Geländehöhe am Kameraziel, größte Sichtweite – Regen und Schnee richten sich nach dem Boden, vor dem sie im Bild stehen). Auswahl-Arten `'steig'` und `'kreuz'`, `BergView.open(segId?)`.

## Bergalm – Stockwerke und Erschließung (`land: 'bergalm'`, `05_terrain.js`, `2g_hochgebirge.js`)

- Dritte Landschaftsart: `mission.map = { size: 'gross', land: 'bergalm' }` (es gibt nur diese Größe). Alm unten wie gewohnt (Startgebäude an
  den üblichen Stellen), darüber Bannwald und Geländestufe, Hochleger, Gletscher, Joch und Gipfel. Die Kenngrößen stehen in `Terrain.LANDS.bergalm`
  (`R` Spielradius nach Norden, `south` Ausdehnung nach Süden, `xw` halbe Breite, `snow` Schneegrenze je Jahreszeit).
- **Die Spielfläche ist kein Kreis mehr:** `Terrain.inPlay(x, z)` ist maßgeblich (`|x| < Terrain.xLimit`, `z < Terrain.playZ`); `Terrain.valleyZ` liegt
  hier näher als `PLAY_R + 26`. Wer bisher nur `Math.hypot(x, z) < Terrain.PLAY_R` prüft, landet schlimmstenfalls auf gesperrten Zellen – für neue
  Stellen `Terrain.inPlay` bzw. `X.blocked` nehmen.
- Stockwerke: `Terrain.floor(x, z)` → `'tal' | 'alm' | 'bannwald' | 'hochleger' | 'gletscher' | 'joch'`, `Terrain.floors` (Liste mit Blickpunkt je
  Stockwerk; auf den anderen Landschaften leer), `Terrain.region(x, z)` → `'west' | 'ost'` (Alm samt Bannwald), `'hoch'` (Hochleger, Standort einer
  zweiten Alm ohne Brücke), `'kar'` (Gletscher und Joch – kein Baugrund). `Terrain.highZ` = z, nördlich dessen das Hochgebirgswetter gilt
  (sonst `null`): Der Wettersturz setzt hier die Wetterlage `rain` und wirkt nur oben (`Sim.berg.storm()` fragen, nicht `S.weather.type`).
- Steig: `Terrain.route('pass')` beginnt am oberen Rand der Alm; Abschnitte `bannwald` (Gefahr `'wald'` – seine „Sicherung“ ist die Walddichte,
  also die Schneise der Holzknechte; `options()` ist leer), `stufe` (Gefahr `'stufe'`, Sicherung `stufen`), `hochleger`, danach wie im Hochgebirge.
  Die Geländestufe ist im Wegegitter gesperrt, außer an der Rampe des Steigs.
- Erschließung: `Sim.berg.erschlossen()` → `[{ id: 'alm' | 'hochleger' | 'joch' | 'gipfel', name, zustand, stufe 0…3, hinweis }]`
  (Hochleger: unerschlossen → schneise → steig → besiedelt; Joch: unerschlossen → begonnen → markiert → gesichert; Gipfel: unerschlossen →
  klettersteig → im Bau → kreuz, dazu `offen`),
  `Sim.berg.offen('hochleger')`. Solange der Hochleger nicht offen ist, verbietet der `canPlace`-Haken dort jeden Bau (außer mit
  `{ ignoreAlm: true }` – Missionsaufbau), und Sicherungen oberhalb der Stufe sowie das Gipfelkreuz sind gesperrt. Bus `berg:erschlossen (id, zustand)`;
  Statistik `berg.erschlossen` (Summe der Stufen), `berg.stockwerk.<id>` (0…3) – als Missionsziel z. B. `{ type: 'stat', key: 'berg.stockwerk.hochleger', n: 3 }`.
  Für Missionsaufbau: `Sim.wald.clearing(x, z, r)` schlägt die Schneise, `S.berg.seg.stufe = { s: { stufen: 1 }, job: null }` setzt die Stufen.
- Niederleger – Hochleger: `Sim.berg.soemmerung()` (`{ oben, unten, platzOben, platzUnten, bonus }`), `auftrieb()` / `abtrieb()` stellen Kühe über
  `Sim.moveCow` zwischen den Ställen unten und denen in der Region `'hoch'` um; Kühe, die im Frühling/Sommer oben grasen, geben
  `BALANCE.berg.alp.milk` mehr Milch. Bus `berg:soemmerung (hinauf, anzahl)`, Statistik `berg.auftrieb` / `berg.abtrieb`.
- Tempo: Bewohner gehen auf gesicherten Abschnitten wirklich schneller (`BALANCE.berg.secure.x.fast`, sonst `BALANCE.berg.fast × Sicherung`);
  für eigene Läufer liefert `Sim.berg.speed(x, z)` denselben Faktor.
- Darstellung: `GfxWorld.WU.uLand` ist hier 2, `uFreshY` die Höhe, ab der Neuschnee liegt; Nebel und Schneetreiben richten sich danach, ob die
  Kamera über `Terrain.highZ` schaut. `BergView.jump(stockwerkId)` setzt die Kamera auf ein Stockwerk (Sprungleiste im Fenster „Steig und Gipfel“).

## Saumzug – Warentransport über die Geländestufe (`Sim.saum`, `2n_saumzug.js`, `6u_saumzug_view.js`; nur Bergalm)

- Gilt nur, wo es Stockwerke gibt (`Terrain.floors.length`): Dort – und nur dort – gibt es `S.saum`. Auf „Alm“, „Hochgebirge“ und in allen
  Missionen legt das Modul nichts an und greift in nichts ein (`Sim.saum.aktiv() === false`, `stand() === null`).
- Der Vorrat bleibt **ein Konto** (`S.res`): bezahlt wird beim Bestellen wie überall, keine Kostenprüfung ändert sich. Neu ist der Ort der
  Baustoffe: Was über der Stufe verbaut wird (`Terrain.region` `'hoch'`/`'kar'`), wird zur **Lieferung** – `b.mat = { need, got, t, up?, rep? }`
  an Neubau, Einbau, Ausbau (`up`) und Reparatur (`rep`), `S.berg.seg[id].job.mat` an Sicherungen. Träger (`a.duty = { k: 'saum', load:
  { res, n } | null, to }`, höchstens `S.saum.n`) laden am Almmittelpunkt unten auf und tragen über die Route `'pass'` hinauf; `b.wartet`
  hält Bau und Ausbau im Kern an (`20_sim.js`, zwei Stellen in `update`). Wer ein eigenes Vorhaben oben mit Material versorgen will,
  gibt ihm ein `mat` nach diesem Muster oder ruft `Sim.saum.sicherung(segId, kosten)`.
- **Lager oben** `S.saum.lager` (Almhütte am Hochleger, vorher Stapelplatz am Stufenkopf) ist der Teil des Vorrats, der schon oben liegt
  (zählt in `S.res` mit, nie mehr als `S.res`); `S.saum.soll` lässt auf Vorrat tragen. Eine Last existiert nur als Auftrag ihres Trägers
  (`a.duty.load`) – endet der Auftrag (Sturz, `endDuty`, Tod), zählt sie wieder als „unten“.
- API: `aktiv()`, `stand()` (`{ lager, soll, sollAn, unterwegs, traeger, n, max, offen: [{ key, name, fehlt, seit }], platz, lade, weg }`),
  `weg()` (`{ leer, voll, frei, dichte, schneise, stufen, offen }` – Wegzeiten Ladeplatz → Stufenkopf), `setSoll(ware, n)`, `setTraeger(n)`,
  `fehlt(b)`, `text(b)` („Wartet auf Material (3 Bretter fehlen)“), `segFehlt(segId)`, `WAREN`. Bus `saum:bestellt (key)`,
  `saum:lieferung (ware, n, ziel)`, `saum:fertig (key)`; Statistik `saum.gaenge`, `saum.getragen`, `saum.bestellt`. Kennwerte `BALANCE.saum`
  (Traglast je Ware, Trägerzahl, Soll, Tempo mit Last im Bannwald `wald`, im Winter `winter`).
- Tempo mit Last: `BALANCE.wald.slow/cost` gelten unverändert für alle. Nur wer auf der Bergalm nördlich des Steig-Einstiegs eine Last trägt
  (`a.duty.load`: Saumzug, Kreuzbalken), wird im dichten Wald auf `BALANCE.saum.wald` zurückgenommen (wie `hurry()` in `2g_hochgebirge.js`).
  `Sim.berg.schneiseFrei()` sagt, ob die Schneise frei ist – `auftrieb()` verlangt sie. `Sim.berg.X` reicht dem Saumzug die Wegfunktionen des
  Steigs (`segById`, `pathTo`, `pathDown`, `walk`, `stormy`, `tell`, `dichte`).
- Oberfläche: `SaumView.block(S)` (Block im Fenster „Erschließung · Steig und Gipfel“ und in der Almhütte am Hochleger). Der Hinweis an
  Baustellen hängt an `Sim.prop(b, 'desc')` – `60_ui.js` hat für Gebäude im Bau keinen Erweiterungspunkt.
- Alte Stände (kein `S.saum`): laufende Baustellen oben haben kein `b.mat` und werden wie früher fertig; steht oben schon eine Almhütte,
  bekommt das Lager `BALANCE.saum.gift` als Anfangsbestand. Prüfung: `tools/test/saumzug.test.mjs` (Alt-Stand `fixtures/stand-vor-saumzug.json`),
  `tools/probe-saumzug.mjs`, Invarianten in `tools/dauerlauf.mjs` (`saumCheck`) und `tools/chaos.mjs`.

## Wald und Rodung – `Sim.wald` (`2d_wald.js`), Waldraster im Kern

- **Dichter Wald bremst** – zentral in den Kern-Wegfunktionen: `Sim.findPath` rechnet Waldzellen teurer (`BALANCE.wald.cost`), die Glättung kürzt nicht
  durch mehr Wald ab als der gefundene Weg, und `X.follow(e, weg, tempo, dt, wald = 1)` bremst im dichten Wald auf `BALANCE.wald.slow` (Vieh: `wald = 1.4`).
  Wer eigene Läufer über `findPath`/`follow` bewegt, bekommt das von selbst. Abfragen: `X.forestAt(x, z)` (Dichte 0…1), `X.treesIn(x0, z0, x1, z1)`,
  `X.treesNear(x, z, r)` (Indizes stehender Bäume), `X.lineForest(ax, az, bx, bz)` (Waldmeter einer Luftlinie, −1 = versperrt), `X.treeUp(i)`.
  Das Raster folgt `S.trees` über die Bus-Ereignisse `tree:fell` / `tree:clear` / `tree:regrow` – **wer `S.trees[i]` ändert, meldet eines davon**.
- Baumzustand `S.trees[i]`: fehlt = steht, `> 0` = wächst nach (Sekunden), `-1` = unter einem Gebäude geräumt, `-2` = gerodet, bleibt Wiese.
- **Rodung von Bauplätzen**: `Sim.place` markiert stehende Bäume auf dem Platz (`b.rod = { n, left, t }`), der Bau beginnt erst danach; `{ instant: true }`
  räumt wie bisher sofort. `Sim.canPlace` liefert dann zusätzlich `note` (Hinweis ohne Verbot) und `trees`. Wer in Tests/Skripten nach `Sim.place` auf
  die Fertigstellung wartet, wartet auf `b.prog >= 1` statt auf eine feste Zeit.
- Arbeitsgebiet der Holzfällerhütte, „bleibt Wiese“, Lichtung für Missionen (`Sim.wald.clearing(x, z, r)`), Bus `wald:area` / `wald:marks` /
  `wald:cleared` / `wald:done`: Kopf von `2d_wald.js`. Der Planer des Holzknechts bleibt `X.PLANNERS.holzfaeller` (darf weiter umhüllt werden).

## Schweine und Speck – `Sim.sau` (`2e_sau.js`, vollständige Liste im Dateikopf)

- Kette: Sennerei → `molke` (fällt über Bus `produced ('kaese', n)` an; ohne Saustall wird sie weggeschüttet) → `saustall` (`S.pigs`, einzeln simuliert:
  `kg`, Hunger `h`, `sow`, `mark`, `sick`) → `fleisch` + `schmalz` → `raeucherkammer` (`b.hams`, `b.fuel`; bewusst nicht `b.slots` – das ist der Käsekeller
  des Kerns) → `speck`. Rezepte `knoedel`, `braten` hängen sich an `RECIPES` der Almküche.
- Abfragen/Auslöser für Missionen und Tests: `pigs()`, `pigsOf(stallId)`, `addPig(stallId, { kg, sow, st })`, `setWeight(id, kg)`, `buyPig`, `slaughter(id | 'ripe', { now })`,
  `setAuto(stallId, { on, kg, keep, cold })`, `setSow`, `setShut`, `feed()` (Futterlage, Hungerstufe), `smokehouse(id)`, `setSafe(id, an)`, `spark(id, vorwarnzeit)`
  (Funkenflug → `Sim.events.ignite`), `sicken(id?)` / `treat(id)` (Rotlauf), `litter(sauId)`, `smell(x, z)`.
- Bus: `pig:add`, `pig:grown` (schlachtreif), `pig:lost (schwein, 'wolf' | 'hunger' | 'krank' | 'abriss' | 'schlachtung')`, `pig:litter`, `slaughter (schwein, { fleisch, schmalz }, bewohner)`,
  `smoked (n, gebäude, bewohner)`, `sau:feed (stufe 0…3)`, `sau:glut (gebäude, an)`. Statistik: `sau.max` (meiste Schweine zugleich), `sau.gekauft`, `sau.ferkel`,
  `sau.geschlachtet`, `fed.molke`, `sau.reste`, `produced.molke|fleisch|schmalz|speck`, `sold.speck`, `sau.holz`, `sau.wolf`, `sau.verendet`.
- **Waren, die es erst später gibt:** `RES.x.when = S => bool` („gibt es auf dieser Alm“). Solange die Funktion `false` liefert, fehlt die Ware im Vorratsfenster,
  auf der Karte des Gasthauses (`Sim.gaeste.menu()/demand()`) und – als Gericht – unter den Rezepten der Almküche (`Sim.hof.recipes()`, `recipeOn`).
  So stören Waren einer späteren Kampagne frühere Missionen nicht.
- Geruch: `b.stink` (Punkte) an Wohnhäusern zieht der Kern in `stepNeeds` vom Wohnwert ab – gesetzt wird es nur von `2e_sau.js` (Abstand zum belegten Saustall).
- Wölfe: kleine Beute über `Sim.kampf.lures` (`kind: 'ferkel'`); weil der Auslauf im (für Wege gesperrten) Grundriss liegt, nennt das Modul dem Wolf den Punkt außen am Zaun.
  Kadaver verendeter Schweine: `Sim.kadaver.add('sau', x, z, { name, kg, tainted })`.
- Darstellung (`6f_sau_view.js`): alle Schweine in einem `InstancedMesh` (Größe aus dem Gewicht), Speckseiten an den Hakenplätzen `b.ud.speck` des Modells bzw. Anbauteils,
  Funken am Punkt `b.ud.vent`; `SauView.pig(farbe)` liefert ein einzelnes Schwein (Kadaver).

## Ereignisse – `Sim.events` (`23_ereignisse.js`, vollständige Liste im Dateikopf)

- Auslösen (Missionen, Tests, andere Module): `Sim.events.trigger(name, opt)` mit `'flood' | 'avalanche' | 'rockfall' | 'fire' | 'bridge' |
  'plague' | 'cattlePlague' | 'famine' | 'blockade'`; `opt.warn` = Vorwarnzeit in Sekunden (0 = sofort). Liefert das Ereignis oder `null`.
  Brand legen: `Sim.events.ignite(gebäudeId, ursache)` (`b.fire > 0` = brennt), löschen: `extinguish(id)`.
- Abfragen: `active(k?)` (laufende Ereignisse mit `name`, `text`, `phase: 'warn'|'run'`, Ort `x/z`), `is(k)`, `busy()` (Katastrophe läuft oder droht –
  eigene Zufallsgefahren sollten dann warten), `burning()`, `sick()`, `care(bewohner)` (Pflegezustand: schwere Fälle sterben nach Pflege statt nach Würfel – Medizin rettet sofort und geht zuerst an sie, durchgehend üppige Kost rettet Stufe 1, `trigger('plague', { severe: 2 })` = Lebensgefahr, da hilft nur Medizin), `sickCows()`, `hunger()`, `hazard(id)`, `flooded(x, z)`, `blockade()`.
- Spieleraktionen: `shore(id)` (Uferverbau), `isolate/cull/treatCow(kuhId)`, `dispatch(bewohnerId?)` (Knecht ins Tal schicken, wenn der Händler ausbleibt).
- Bus: `event:warn` / `event:start` / `event:end` (Ereignis), `fire:start` / `fire:douse` / `fire:out`, `avalanche:hit`, `rockfall:hit`, `bridge:hit`,
  `flood:loss`, `agent:sick|cured|died|left`, `cow:sick|cured|died`, `trader:blocked`, `dispatch:start|back`, `hunger:stage`.
- Zustand: `S.ev`, an Gebäuden `b.fire`, `b.soot`, `b.shore`; an Bewohnern `a.sick`, Sonderaufträge `a.duty.k = 'loeschen' | 'krank' | 'leave' | 'wegbau'`; an Kühen `c.sick`, `c.iso`.
- Zufall nur im Endlosspiel: Schonfrist, nie zwei Katastrophen zugleich, nicht während eines Überfalls (`Sim.kampf.threat()/pending()`); Häufigkeiten in
  `BALANCE.events.chance`, Einfluss der Jahreszeit in `BALANCE.events.season`. Für Missionen: `Tutorial.ACT.event { ev, … }`,
  `Tutorial.CHECK.evOver { ev }`, `fireOut { n }`, `healthy`, `traderFree`.

## Feste, Musik und Arbeitsmoral – `Sim.gaudi` (`2f_gaudi.js`, vollständige Liste im Dateikopf)

- Feste: `plan(art, { in | day, tafel: 0…2, schnaps, musi })` setzt an (`block(art, opt)` nennt den Hinderungsgrund, `preview(art, opt)` die Vorschau),
  `start(art, opt)` beginnt sofort (Missionen, Tests; `opt.gaeste`, `opt.dauer`), `finish()` wertet sofort, `cancel()` sagt ab, `fest()` liefert das
  laufende/angesetzte Fest mit `phase: 'geplant' | 'aufbau' | 'fest' | 'abbau'`. Festarten sind Daten: `BALANCE.gaudi.feste.art = { name, von, dauer,
  aufbau, gaeste, eintritt, holz, ruf, boost, gewohnt, kater, helfer, gross?, season?, fleisch? }`. Was auf die Tafel kommt, steht in
  `BALANCE.gaudi.speisen` / `.getraenke` (`ware: [Wert, ab Tafelstufe]`) – neue Waren eines Moduls dort eintragen.
- Kehrseite: `kater(id?)`, `setKater(v, id?)`, `moral()` → `{ faktor, wert, kater, schlendrian, gewohnt, tief }`, `setGewohnt(v)`. Das Modul drückt
  `S.workSpeed` in jedem Schritt anteilig – wer selbst an der Arbeitsleistung dreht, multipliziert ebenfalls nur.
- Musik: `talent(a)`, `band()` (was gerade erklingt), `musicians()`, `hire(n)`; Leute aus dem Tal liegen in `S.gaudi.leut` (keine Bewohner).
  Klang: `Sound.setBand({ on, instr, x, z })` in `50_audio.js` spielt Polka/Boarischer/Zwiefacher in der gemeldeten Besetzung, laut am Ort der Kapelle.
- Ruf-Stufen als Daten in `BALANCE.gaudi.stufen` (`ab`, `gaeste`, `preise`, `musi`, `festgaeste`, `frischler`); Abfrage `milestone()`.
- Bus: `fest:plan` / `fest:aufbau` / `fest:start` / `fest:end (fest, ergebnis)` / `fest:cancel` / `fest:abbau`, `musik:on` / `musik:off`, `kater`, `ruf:stufe`.
  Statistik für Missionsziele (`type: 'stat'`): `gaudi.feste`, `gaudi.gelungen`, `gaudi.best` (höchste Bewertung), `gaudi.gaeste`, `earned.fest`,
  `produced.schnaps`, `gaudi.stufe`; Arbeitsmoral über `Sim.gaudi.moral().wert` bzw. `.tief` (mit `type: 'fn'`).
- Sonderaufträge `a.duty.k = 'fest'` (Rollen `aufbau | abbau | musi | gast | hocker`) und `'kater'` – beide räumen über `X.DUTY_END` auf; bei
  Sturmläuten (`kampf:alarm`) werden Feiernde und Katerschläfer geweckt und aufgeboten.
- Gasthaus (`27_gaeste.js`): `Sim.gaeste.addMenu(ware, getränk?)` setzt eine Ware auf die Karte, `Sim.gaeste.mods.push(S => faktor)` verändert den Zustrom,
  `spawn(n, { stay: nächte, rich: faktor })` erzeugt Sommerfrischler (Bus `guest:morning (g)` an jedem Morgen ihres Aufenthalts, `Sim.gaeste.mood(g, ±)`).
- Schwierigkeit: Schlüssel `kater` (Stärke des Katers) und `gaudi` (Tempo der Gewöhnung) – eingetragen in `2f_gaudi.js`, gelesen über `Sim.diff`.
- Gäste warten im Gehen: `Sim.gaeste.warte(g, sek, x?, z?, status?)` (am Sammelpunkt; danach geht der Gast allein weiter), `aufbruch(gäste)` (gemeinsam
  zum Einstieg, der Erste voraus), `voraus(g, m)` (Punkt auf seinem Weg), `absage(g)`, `wartet(g)` – Zustand `g.wt`/`g.wx`/`g.wz` (nur Zahlen).
- Gipfelgeher (`27_gaeste.js`, Issue #1): Gäste mit `goal: 'gipfel'` gehen den Gipfelanstieg sichtbar. Am Einstieg (`Terrain.routes.gipfel`, Index `n0`:
  Joch bzw. Nordrand) werden sie `state: 'away'` **mit** `g.kl = { ph: 'seil' | 'auf' | 'oben' | 'ab', d, D, top, slot, … }` (nur Zahlen; `d` = Meter über
  dem Einstieg). `'away'` ohne `g.kl` gibt es nur noch für alte Spielstände und für Verunglückte in der Spalte. Abfragen/Auslöser: `Sim.gaeste.steig(g)`,
  `steigPos(d)`, `seilschaft(gäste, ab?)` (anseilen: `g.seil`, Plätze hinter dem Führer), `umkehr(g, grund)`, `halt(g, sek, anteil?)` (sitzt fest),
  `tourZeit(g)`; `spawn(n, { stur: true })` = bricht auf, auch wenn der Tag nicht mehr reicht. Bus `guest:steig (g)`, `guest:summit (g, amGipfel)`,
  `guest:umkehr (g, grund)`. Regeln: ohne Klettersteig nur bis an den Fuß des ersten Felsabschnitts (Gletscherkarten: `Sim.berg` weist schon unten ab);
  Umkehr bei Gewitter/Wettersturz, vor der Nacht und wenn der Klettersteig verfällt; reicht der Tag nicht, bleiben sie über Nacht (`g.morgen`) und gehen
  in aller Früh. `g.top = 1` heißt „stand am Gipfel“ (Gipfelbuch), `g.summited` weiterhin „zurück vom Berg“. Wer eigene Figuren auf den Anstieg
  schickt, nimmt `Sim.berg.pathTo(x, z, 'gipfel', i)` (die Punkte jenseits der Spielfläche liegen außerhalb des Wegegitters).
## Schafe, Hund, Bergführer, Trieb – `Sim.schafe` (`2h_schafe.js`, vollständige Liste im Dateikopf)

- Zustand: `S.sheep` (einzelne Tiere, günstig simuliert: jedes läuft nur seinem Bezugspunkt nach – Herde `s.f`, Trupp/Trieb `s.c`), `S.dogs`, `S.schafe`
  (`guide`, `tour`, `trieb`, `away`, `last`, `sturz` …); an Bewohnern `a.loden` (Lodenjanker), `a.roped` (am Seil des Führers),
  Sonderaufträge `a.duty.k = 'fuehrer'` (dauerhaft – schläft nachts trotzdem) und `'trieb'`.
- Abfragen und Auslöser: `flock(id?)`, `buy/sell/slaughter`, `shear()`, `keep(id, an)`, `dog(id)`, `buyDog/addDog/dogMode`, `guide()`, `setGuide(id | null)`,
  `accident(gastId?)`, `trieb.plan(opt) / start(opt) / abort() / decide('umkehr' | 'warten' | 'weiter') / status() / last()`, `away()`, `add(n, opt)`,
  `lose(n, grund)`, `lambs()`, `scatter(id, n, weit)`, `wettersturz(sek)`. Missionsstart: `mission.start.sheep = n` und `.dog = true` setzen eine Herde
  an die erste Schäferei der Startaufstellung.
- Bus: `sheep:add`, `sheep:lost (schaf, grund)`, `sheep:stray/back`, `shorn`, `lambs`, `dog:add/alarm/bite/hurt`, `trieb:start/progress/arrive/decide/loss/end (ergebnis)`,
  `guide:set/tour/accident/rescue`, `janker`. Statistik für Missionsziele: `produced.wolle`, `produced.loden`, `schafe.max`, `schafe.trieb`, `schafe.trieb.pass`,
  `schafe.triebClean`, `schafe.triebLost`, `earned.trieb`, `sold.schafe`, `schafe.gefuehrt`, `earned.fuehrer`, `schafe.gerettet`, `schafe.janker`; das Ergebnis des
  letzten Triebs (`{ ok, abbruch, sold, lost, why, taler … }`) liegt in `S.schafe.last`.
- Hochgebirge (nur defensiv abgefragt, auf der gewöhnlichen Alm geht der Trieb über den Saumpfad ins Tal): `Terrain.route('pass')`, `Terrain.pass`,
  `Terrain.ice`, `Terrain.map.land`, `Sim.berg.danger(x, z)` (`crevasse`/`rockfall` 0…1 = Verlustrate am Ort), `passOpen()`, `snow()`, Bus `berg:wettersturz`
  (`{ dur }` | Sekunden | `false` = vorbei). Für das Bergmodul: `Sim.schafe.secured(x, z)` (Trupp mit Führer oder Hund am Steig, Führung), `a.roped`,
  `Sim.schafe.rescueFactor()` (Hund und Führer verkürzen eine Bergung).
- Führung als Seilschaft (Issue #1): `tour().st` = `'sammeln'` (der Führer holt seine Gäste am Gasthaus ab: Wer aufbrechen will, wartet am
  Sammelpunkt vor der Tür – `Sim.gaeste.warte` –, bis er da ist; auf Tischnachbarn, die noch essen, wartet er bis `guide.gruppe` s) → `'auf'`
  (gemeinsamer Anmarsch: `Sim.gaeste.aufbruch` schickt die Gäste hintereinander auf denselben Weg, `stepMarsch` hält den Führer `guide.vor` m vor dem
  Ersten; `a.roped` – wer mit ihm geht, ist auf dem Gletscher sicher) → `'seil'` (seilt am Einstieg an, mindestens `guide.seilZeit` s) → `'oben'` (Seilschaft am Berg bis zurück am Einstieg; den Platz des Führers eine Seillänge über dem ersten Gast setzt `stepSeil` in jedem
  Schritt) bzw. `'bergung'` (`s: 1` versorgt den Verstiegenen, `s: 2` bringt ihn am Seil herunter). Bis `guide.max` Gäste an einem Seil; gezahlt wird
  unten (`guide:tour`), bei einer Bergung nichts. Fällt der Führer aus (Auftrag beendet, fortgezogen, tot), endet die Führung: Angeseilte kehren um
  (`Sim.gaeste.umkehr(g, 'fuehrer')`), am Einstieg oder am Gasthaus Wartende gehen allein. Nach der Tour begleitet er die Gäste zurück zum Gasthaus
  (`S.schafe.hz` = Id der letzten Tour, `stepHeim`: hinter dem Letzten; `tour()` ist dann schon wieder `null`). Ungeführte gehen wie bisher einzeln.
  Zieht beim Sammeln Wetter auf, sagt er ab (`Sim.gaeste.absage`). Darstellung des Seils: `6j_schafe_view.js` (`updateRope`).
- Heu: weitere Heufresser melden ihren Bedarf je Wintertag mit `Sim.jahr.eaters.push(S => menge)` (Vorschau `Sim.jahr.hay()`); verbraucht wird im eigenen Modul.
## Schmuggel – `Sim.schmuggel` (`2i_schmuggel.js`, vollständige Liste im Dateikopf)

- **Nur aktiv, wenn eingeschaltet:** `Sim.schmuggel.enable(true)`, in Missionen `mission.schmuggel = true` (dazu `mission.schmuggelOpt = { verdacht, bekannt: [pfadId] | 'alle', helfer, ruf }`),
  im Endlosspiel `startMission('endlos', { schmuggel: true })`. Ausgeschaltet stehen die Waren (`salz`, `kaffee`, `tabak`, `saccharin`) nicht in `RES_ORDER`, die Gebäude
  (`kraxenkammer`, `versteck_*`) nicht in `BUILD_ORDER` und tragen `future: true` – wer über `RES`/`BUILDINGS` läuft, prüft wie üblich `future` bzw. nimmt `RES_ORDER`.
  Freischalten in Missionen: `unlock: ['kraxenkammer', 'versteck_kreuz']`; Einbau-Verstecke und Felsnischen entstehen über `buildStash(typ, wirtId)` / `dig(pfadId)`.
- Auslöser und Abfragen für Missionen: `reveal(pfadId | 'alle')`, `scout`, `watch`, `send({ pfad, traeger, ware, tausch, ziel, modus, alarm, bedeckung, um })`, `abort`, `order`, `fetch`, `decoy`, `distract`,
  `addSuspicion(n)`, `suspicion()`, `level()`, `raid({ warn, streng, tip, sofort, blind })` (`blind`: findet nur offene Ware und das verratene Versteck – für Durchsuchungen, die zu einem Lösungsweg gehören und nicht am Würfel hängen sollen), `fenceCome(sek)`, `sellFence`, `bribe`, `stall`, `informant`, `attack(zollId, wehrIds)`, `stormPost()`,
  `military()`, `blood()`, `atone()`, `surrender(id)`, `setBlood(n)`, `milFrist(sek, { stufe, n, still })` (Frist bis zum Ausrücken des Militärs stellen), `arrest(bewohnerId, tage, text)`, `trigger('helfer' | 'konkurrenz' | 'verraeter' | 'rache' | 'zollgast' | 'hehler' | 'nebel' | 'streife' | 'militaer')`, `status()`.
- Bus: `schmuggel:enable | scouted | observed | run | alarm | drop | caught | released | home (gang, ertrag) | lost | raid | found (ware, wo) | raidEnd (razzia, gefunden) | suspicion (stufe, wert) |`
  `fence | gefecht (feinde, grund) | militaer (phase, info) | posten | almrecht | event | signal`. Phasen des Militärs: `warnung → trommel → da → stillgehalten | abgezogen | abgewehrt`, sonst `abgesagt`.
- Statistik für Missionsziele (`type: 'stat'`): `schmuggel.gaenge`, `schmuggel.heimgebracht`, `schmuggel.ware.<sorte>`, `schmuggel.verkauft.<sorte>`, `schmuggel.gewinn`, `schmuggel.erwischt`,
  `schmuggel.abgeworfen`, `schmuggel.razzien` (überstanden), `schmuggel.funde`, `schmuggel.gefechte`, `schmuggel.kommandos`, `kampf.zoellner`, `kampf.soldat`. Niederlage-Hebel: `S.schmuggel.almrecht === false` (Bus `schmuggel:almrecht`).
- Zustand: `S.schmuggel` (Verdacht, Pfade, Dienstplan, Gänge, Verstecke `lager`, Hehler, Razzia, Blutzoll `blut`, Eskalation `mil`), `S.zoll` (friedliche Streifen und Razzia-Trupps – **keine** `S.foes`),
  Bewohner `a.duty = { k: 'schwarz', role: 'traeger' | 'kund' | 'ausguck' | 'lock' | 'arrest' }` (die Stelle `a.job` bleibt erhalten; `a.asleep` = drüben bzw. im Arrest), getragen wird `a.carry = 'kraxe'`.
- **Gefecht:** Ein Angriffsbefehl (`attack`), eine Bedeckung im Modus „durchbrechen“ oder der Sturm auf den Posten nimmt die Streife aus `S.zoll` und stellt sie als Feindart `zoellner` in `S.foes`.
  Die Feindarten `zoellner` und `soldat` und die Waffen `BALANCE.kampf.weapons.karabiner` / `karabiner_m` (stärker als `gewehr`, `free: true` = ohne Munition) sind **immer** angemeldet – auch ohne
  eingeschaltetes Modul: `Sim.kampf.spawn('soldat', n, { from: 'pfad' })` liefert einen Trupp, der die Alm durchkämmt, Bewaffnete bekämpft und wieder abrückt (`pack.straf = true` macht ihn zur
  Strafexpedition). Beide Einträge sind nicht aufzählbar (`Object.keys(BALANCE.kampf.foes)` zeigt sie nicht), damit Tabellen und Zufallslisten anderer Module sie nicht von selbst aufnehmen.
- Schwierigkeit: Schlüssel `zoll` (Verdachtszuwachs, Razzien, Truppstärke). Stellschrauben: `BALANCE.schmuggel` (Waren, Sicht, Verdacht, Razzia, `blut`, `mil`). Zahlen prüfen: `node tools/schmuggel-bilanz.mjs`.
- Darstellung (`6k_schmuggel_view.js`): Schwärzerbuch `SchmuggelView.open(reiter)`, Auswahl-Arten `zoll`, `posten`, `hehler`, Warengruppe „Schmuggelware“, Almanach-Seite `schwaerzen` (nur bei aktivem Modul),
  Klänge `kauz`, `pfiff`, `halt`, `trommel`, Aussehen `Models.LOOKS.zoellner | soldat | hehler | talbursch`.

## Darstellung

- Gebäudemodell: `Models.B.typ = (b, hAt) => { b.base(…); b.house({…}); … }` (Baukasten `MB` in `34_models.js`, Beispiele dort).
- Ausbaustufen: `Models.LV.typ = [b => …, b => …]` – je Stufe ein eigenes Modell im selben Grundriss (gleiche Signatur wie `Models.B.typ`).
  `Models.building(typ, hAt, { lvl, ref })` wählt es aus (`ref` = das Gebäude, für Stufen, deren Aussehen vom Standort abhängt); fehlt ein Eintrag, bleibt das Grundmodell. Beim Abschluss des Umbaus tauscht `36_gfx.js`
  die Meshes in der bestehenden Gruppe `Gfx.buildingObj(id).g` aus (eigene, dort angehängte Teile bleiben), während `b.up > 0` steht ein Gerüst.
- Einbauten: `Models.ANNEX.typ = (b, platz, hAt) => …` zeichnet das Anbauteil eines Einbaus im Platz-Koordinatensystem (Ursprung am Boden an der
  Hauswand, x entlang der Wand, +z von der Wand weg, höchstens etwa 2,9 m breit und 1,3 m tief; Rauch über `b.ud.smoke`, Reifeplätze über `b.ud.cheese`).
  Plätze je Wirtsgebäude: `Models.ANNEX_SLOTS.wirtstyp = [[x, z, Drehung], …]` (Reihenfolge = Reihenfolge der Einbauten; fehlen Plätze, werden
  Seiten- und Rückwand benutzt); hat eine Ausbaustufe andere Wände, eigene Plätze unter `ANNEX_SLOTS['wirtstyp:stufe']` (gilt auch für höhere Stufen).
  `platz.host` nennt dem Anbauteil den Wirtstyp. Unbekannte Einbautypen bekommen ein Zunftschild, Einbauten im Bau ein Gerüst.
- Wege um Gebäude: Was ein Modell über seinen Grundriss hinausragen lässt (Stufen, Bank, Vordach-Pfosten), steht als `VORBAU.typ = [[x0, x1, z0, z1], …]`
  in `10_data.js` (oder im eigenen Modul), Tröge und Unterstände auf der Weide je Stufe in `HINDERNIS.weide`, die Plätze der Einbauten in `EINBAU_PLATZ`
  (= `Models.ANNEX_SLOTS`). Leute und Vieh gehen darum herum. Wer ein Modell ändert, misst dort nach. Trittflächen, auf denen Figuren stehen dürfen:
  `b.ud.tritt = [[x0, x1, z0, z1, Höhe], …]`; `Gfx.boden(x, z)` liefert die Höhe samt Hangterrasse und Brückenbelag – für jede Figur benutzen, nicht `Terrain.h`.
- Gefahr mit Musik ankündigen: `Motive.spiele('gewitter' | 'katastrophe' | 'wolf' | 'bande')` (`51_motive.js`). Neue Feindarten bekommen ihr Motiv über `raid:warn`/`raid:start` von selbst (`beast: true` → Wölfe, sonst Bande).
- `Sim.X.anim('work', …, { art })` sagt, wie gearbeitet wird: `hand` (Vorgabe), `hammer`, `gabel`, `hoch`, `zug`, `eimer`, `ruf`. Klopfgeräusche (`snd: 'chop' | 'meissel' | 'amboss'`) ergeben von selbst `hammer`.
- Wird an einem Betrieb in einem Kessel gerührt, steht er in `RUEHR` (`10_data.js`): Mitte, Höhe des Suds und Platz davor je Ausbaustufe. `Sim.X.ruehrplatz(b)`
  liefert das in Weltkoordinaten; die Darstellung stellt die Person dorthin und führt den Stock im Sud. Dampf nie unter einem Dach aufsteigen lassen (`rauchfang` in `34_models.js`).
- Materialien: zusätzlich `ground` für bewachsenen Boden am Gebäude (Erdhügel; im Winter verschneit, `plain` bleibt schneefrei).
- Materialien: `wood`, `stone`, `roof`, `plaster` sind PBR-Materialien aus zwei gepackten Karten
  (`Tex.pbr(name)`: `map` = Farbe + Höhe im Alphakanal, `normal` = Normale x/y + Rauheit + Verdeckung; Muster als GLSL in `SURFACES`, Auflösung je Grafikstufe);
  die Flächenfarbe kommt wie bisher aus `c`. Alle Baukasten-Materialien werden bei Regen nass, die vier genannten tragen im Winter Schnee.
  Eigene `MeshStandardMaterial` bekommen dasselbe mit `Tex.weather(material, schnee)`. Gemeinsame Shader-Uniforms liegen in `GfxCore.U`
  (`uTime`, `uWind`, `uSunDir`, `uSunCol`, `uAmbCol`, `uNight`, `uWet` = Nässe 0…1, `uSnowAmt` = Winter 0…1, `uSkyRefl` = Himmelsfarbe für Spiegelungen).
  Ab „Hoch“ spiegeln `M.metal`, `M.window` und `M.water` eine Umgebungskarte aus dem eigenen Himmel (`setEnv` in `30_gfx_core.js`): Sie liefert nur Glanz, das Himmelslicht
  kommt aus dem Halbkugellicht. Netze mit `Models.M.window`/`Models.M.fire` leuchten dort von selbst auf ihre Umgebung (Fenster- und Feuerschein im
  Auflösungs-Shader, die nächsten 24, auf „Hoch“ 10) – dafür sind keine Punktlichter nötig. Himmelsfarben, Lichtstärke und Belichtung je Sonnenhöhe: Tabelle `SKY` in `30_gfx_core.js`.
  Der wachsende Halbschatten gilt nur für Materialien mit `defines.ALM_WEICHSCHATTEN` (Gelände). Baukasten-Puffer liegen je Detailstufe: `b.parts[mat].core/far/mid/fine`.
  Teure Effekte an die Grafikstufe hängen (`GfxCore.quality`, Felder in `QUALITY`; neu aufbauen bei `Bus.on('quality', q => …)`).
- Detail-Baukasten: `soft(mat, w, h, d, x, y, z, opt)` für glatte Körper (y = Unterkante),
  `loft(mat, ringe, x, y, z, opt)` für Querschnitte `[höhe, radiusX, radiusZ, versatzZ]`,
  `limb(mat, von, bis, radiusUnten, radiusOben, opt)` und `curve(mat, punkte, radien, opt)` für Gliedmaßen und gebogene Details.
  `colorAt(x,y,z)` kann Körperfarben weich über die Oberfläche verteilen.
  `hoof` und `eye` bleiben bei `plain`, damit die Instanznetze von Schweinen, Schafen und Hühnern jeweils ein Material behalten.
  `timber` zeigt Holzfasern ohne Bretterfugen, `cloth` Stoff ohne Winterschnee; `hide` ist ein optionales Fleckenmaterial.
  `fur` und `wool` ergänzen feine Fellfasern und Wollkräusel mit kachelbaren PBR-Karten; Schafe bleiben Instanznetze.
  Großflächige Materialalterung hängt an `GfxCore.U.uAssetDetail` und entfällt auf „Niedrig“.
  `Models.canine('dog' | 'wolf', seed)` liefert dasselbe animierte Grundgerüst wie `quadruped`.
  Organische Hautnetze entstehen in `33_organic.js` aus eigenen Volumendefinitionen in `35_actors.js` (Tiere)
  und `35_characters.js` (Menschen). Das Figurenmodul erzeugt außerdem Gesichter, Haare, Kleidung und eigene Materialtexturen.
  `Organic.sculpt(key, shapes, opt)` hält die Geometrie im Cache; der Schlüssel muss Form und Farbpalette eindeutig benennen.
  Farben, Oberfläche (`aStoff`: Haar/Gewebe, Rauheit, Metall, Strichrichtung) und Kleinteile trägt `new Organic.Koerper(knochen)` zusammen
  (`add` für Flächen, `mb(knochen, b => …)` für Baukastenteile); `build()` liefert EIN Netz, `Organic.coarse(netz, zellgröße)` die Fernstufen,
  `Organic.stage(root, knochen, [fein, mittel, grob], { pelz })` zeigt sie nach Kameraabstand und Grafikstufe (ein Zeichenaufruf je Wesen).
  Herden ohne Skelett laufen über `Organic.Herde` (InstancedMesh; Schritt, Kopfneigung und -drehung je Tier per `put`).
  Jedes Wesen hat ein eigenes Skelett; gleiche Geometrien werden geteilt. Die bisherigen Handles `body`, `head`, `legs`,
  `armL`/`armR` bleiben verwendbar; bei Vierbeinern und Menschen liegen Knie unter `leg.userData.knee`.
  Menschen haben Ellbogen unter `arm.userData.elbow` und Handgelenke als `h.handL`/`h.handR`.
  `Models.hold(h, 'L' | 'R', objekt)` hängt Werkzeug ans Handgelenk und rechnet bisherige Schulterkoordinaten
  einmalig um (`y += .515`, `z -= .028`). Direkt in Handkoordinaten definierte Objekte mit `h.handR.add(objekt)`
  anhängen und für die Griffanimation `objekt.userData.held = true` setzen. Die Finger krümmen sich über den Knochen `hand.userData.finger`;
  Tragen und Holzhacken nutzen eine Zweigelenk-Lösung für die Arme, Röcke folgen den Beinen über Hautgewichte.
  Die Bindepose hält die Ärmel vom Rumpf getrennt, damit keine Hautbrücken entstehen.
  `tools/probe-assets.mjs` prüft Geometrie, Bindepose, normalisierte Hautgewichte und verformte Eckpunkte und rendert Referenz- und Bewegungstafeln;
  zusätzliche Test-Exporte existieren nur in seiner Browserantwort, nicht in der ausgelieferten HTML-Datei.
  `tools/probe-characters.mjs` rendert Porträts, ganze Figuren und Arbeitsposen, prüft Handgelenk-Anbindungen
  und verformte Eckpunkte einschließlich der Hände. `tools/compare-characters.mjs` erzeugt einen direkten Vorher/Nachher-Vergleich.
- Figuren-Aussehen: `Models.LOOKS.name = rnd => ({ shirt, vest, pants, hair, sock, hat, beard, cape })`; Wechsel über `a.look = '…'; Bus.emit('agent:look', a)`.
- Eigene Szenenobjekte: `Gfx.hooks.reset.push(S => …)` (alles neu aufbauen), `Gfx.hooks.update.push((S, dt, night) => …)`,
  `Gfx.hooks.pick.push((ray, test, sphereT, big) => test(sphereT(ray, x, y, z, radius) - 3, 'art', ref))`.
  **Entfernen immer mit `Gfx.drop(objekt)`** statt `scene.remove(…)`: Es nimmt das Objekt aus der Szene und gibt seine Geometrien frei (sonst bleiben die
  Puffer in der Grafikkarte liegen). Geometrien, die sich mehrere Objekte teilen (ein Vorrat, eine gemeinsame Form), vorher mit `Gfx.share(geo)` kennzeichnen.
  `Gfx.drop` gibt außerdem die Knochentexturen der entfernten Skelette frei; gemeinsam genutzte Hautgeometrie bleibt erhalten.
  Zugriff: `Gfx.scene`, `Gfx.camera`, `Gfx.buildingObj(id)` (`.g` = Gruppe, `.y0`), `Gfx.agentObj(id)`, `Gfx.cowObj(id)`, Partikel `Gfx.emit/smoke/dust`.
  Lebens- und Zustandsbalken über Figuren nie selbst bauen: im eigenen `Gfx.hooks.update` je Bild `Gfx.bar(x, scheitelhöhe, z, anteil, Gfx.BAR.own | foe | cow | undead)`
  aufrufen – einheitliche Größe am Bildschirm, zur Kamera gedreht, hinter Bäumen nur als blasser Schatten.
- Namen und Statuszeilen stammen aus dem Spielstand: in HTML-Vorlagen immer `${esc(a.name)}` (Helfer `esc` aus `00_core.js`); Meldungen (`UI.toast`) sind reiner Text.
- Oberfläche: `UI.ext.info.typ = (b, S) => html` (Zusatz im Gebäudefenster), `UI.ext.bau.push((b, S) => html)` (Zusatz gleich unter der Beschreibung, in **jedem** Zustand – auch auf der Baustelle, wo `ext.info` nicht gefragt wird; z. B. „Wartet auf Material“), `UI.ext.sel.art = (sel, S) => html|null` (eigene Auswahl-Art),
  `UI.ext.act.name = (sel, S) => …` (Klick auf `data-act="name"`), `UI.ext.agent.push((a, S) => html)`, `UI.ext.cow.push((c, S) => html)` (Zusatz im Kuhfenster). Helfer `UI.ic(ware)`, `UI.bar(prozent)`, `UI.toast`, `UI.openModal`.
- Einstellungen: `UI.ext.settings.push({ key, label, hint, type: 'toggle' })` – zusätzlicher Schalter ganz unten im Einstellungsdialog. Der Wert liegt in den
  gespeicherten Einstellungen (`almsim.settings.v1`); Module erfahren ihn beim Start und bei jeder Änderung über `Bus.on('settings', (key, wert) => …)`.
- Bauleiste und Vorratsfenster (`61_oberflaeche_daten.js`): Ab acht freigeschalteten Gebäuden ordnet die Bauleiste nach Kategorien. Neue Gebäude bekommen
  `BUILDINGS.x.cat = 'wohnen' | 'vieh' | 'nahrung' | 'handwerk' | 'gaeste' | 'wehr'`, neue Waren `RES.x.group = 'handel' | 'nahrung' | 'rohstoff' | 'ausruestung'`
  und `RES.x.use` / `RES.x.from` (wofür, woher) – ohne Angabe landen sie unter „Sonstiges“ und bleiben sichtbar. Oben in der Leiste stehen nur die Kernwaren.
- Almanach (`6d_almanach.js`): eigene Seite mit `UI.ext.almanach.push({ id, title, html: S => '<h3>…</h3><p>…</p>' })`; Zahlen aus den Daten nehmen,
  Bausteine in `Almanach.fmt` (`sek`, `uhr`, `kosten`, `tabelle`, `zitat`, `liste`). Gebäude und Waren erscheinen dort von selbst.
- Eigene Leisten: nicht frei über die Karte legen, sondern andocken – `UI.dock(element, 'dock-left' | 'dock-top')` (linke Spalte unten bzw. oben unter der
  Leiste; die Bereiche stapeln und weichen einander aus). Meldungen über `UI.toast` landen zusätzlich im Protokoll (`UI.log`).
- **Volle Fenster entzerren – `Seiten` (`5b_seiten.js`, auch als `UI.seiten`)**: Reines Markup, das nachträglich belebt wird; der Zustand (Reiter, Seite, auf/zu)
  hängt am Schlüssel und übersteht jedes Neuzeichnen. Kein Modul muss dafür seine Klick-Behandlung ändern.
  - Infofenster eines Gebäudes: Beiträge mit `UI.seite('ausbau', html)` einer Seite zuordnen (dritter Parameter = eigener Titel, z. B. `UI.seite('musik', html, 'Musik')`).
    Bekannte Seiten in Anzeigereihenfolge: `Seiten.TITEL` (`betrieb` – alles ohne Kennzeichen –, `leute`, `vieh`, `karte`, `fest`, `lager`, `wehr`, `alm`, `jahr`, `lage`,
    `ausbau`, `einbauten`); eigene Kennungen stehen vor „Ausbau“. Solange das Fenster in die verfügbare Höhe passt, bleibt es einseitig; erst wenn es scrollen müsste, werden
    daraus Reiter (bis zur nächsten Auswahl), der gewählte Reiter bleibt je Gebäudetyp erhalten, Erklärtexte (`.hint`) überlanger Seiten klappen unter „Gut zu wissen“ ein, und reicht auch das nicht, schrumpft die Beschreibung auf zwei Zeilen (Klick zeigt sie ganz).
  - Reiter in eigenen Fenstern: `Seiten.reiter('schluessel', [{ id, titel, html, n? }])` (leere Seiten entfallen; `n` = Zähler am Reiter).
  - Lange gleichartige Listen: `Seiten.liste('schluessel', [zeileHtml, …], [groß, mittel, klein, flach])` → „‹ Seite 1 / 3 ›“. Die Zahlen sind Einträge je Seite für
    Desktop / Notebook und iPad quer / Handy hoch / Handy quer (`Seiten.format()`; ohne vierte Zahl gilt quer die Hälfte von „klein“); die letzte Seite behält
    die Höhe einer vollen. Ein einzelner überzähliger Eintrag bekommt keine eigene Seite (die Blätterzeile wäre so hoch wie er).
  - Selten Gebrauchtes: `Seiten.klapp('schluessel', 'Titel <small>Zusatz</small>', html, offen?)`.
  - Bedienung kommt von selbst: Klick/Tipp, **Bild auf/ab** blättert (im Dialog wechseln **←/→** die Reiter bzw. blättern), **Wischen** auf Touch.
  - Missions-Hervorhebungen (`hl`) finden ihr Ziel auch auf einer anderen Seite: Es wird einmal von selbst dorthin geblättert, danach zeigt der Pfeil auf den
    Reiter bzw. die Blätterknöpfe. Prüfskripte, die mit echten Klicks arbeiten, binden `blaettern(page)` aus `tools/blaettern.mjs` ein (ruft vor jedem
    Klick `ALM.UI.zeige(selektor)` auf); `Seiten.zu(element)` sagt, ob etwas in einem zugeklappten Abschnitt steckt.
  - Scrollen: Scrollbalken sind einheitlich gestaltet (`style.css`, Abschnitt „Scrollbalken“), auf Touch unsichtbar; wo ein Bereich weitergeht, liegt unten ein
    weicher Verlauf. Eigene Scrollbereiche bekommen ihn mit dem Attribut `data-scroll`. Regeln: nie ein Scrollbereich im anderen, nie waagrecht scrollen
    (umbrechen oder blättern), kein Fenster höher als der Bildschirm – `node tools/probe-menues.mjs <ordner>` prüft das in fünf Formaten
    (Desktop, Notebook, Handy hoch, iPad quer, Handy quer). Auf dem Handy im Querformat bleibt das Infofenster einseitig (zu niedrig für eine Reiterleiste).
- Symbole: `Icons.D.name = g => { … }` (Canvas-2D, 64×64). Jede neue Ware braucht ein Symbol gleichen Namens.
- Klänge: `Sound.FX.name = (a, b) => { … }` mit `Sound.kit` (`tone`, `noise`, `now`), abspielen mit `Sound.play/playAt`.
- Eingabe: `Game.hooks.click.push((sx, sy, hit, touch) => true|false)`; `Game.hooks.rclick.push((sx, sy) => true|false)` (Rechtsklick ohne Ziehen, `true` = war ein Befehl);
  `Game.hooks.drag.push(pointerdownEreignis => null | { move(x, y), end(x, y), cancel() })` (ein Modul übernimmt das Ziehen, z. B. Auswahlrahmen – sonst Karte verschieben/drehen wie gewohnt).
- Missionen: `Tutorial.CHECK.art = (g, S) => [erfüllt, 'Fortschritt']`, `Tutorial.ACT.name = a => …`. Vorhandene Zielarten: `flag`, `built`, `lvl`, `stat`, `res`,
  `cows`, `pop`, `sat`, `ration`, `sheltered` (`manual`), `grazing`, `weather`, `day`, `time`, `wehr`, `noFoes`, `repaired`, `almen`, `evDone`, `fireGone`, `allWell`, `fn`;
  Aktionen: `weather`, `trader`, `traderGo`, `focus`, `give`, `toast`, `dialog`, `unlock`, `flag`, `clock`, `season`, `spawn`, `event`, `cowsOut`, `call`.
  Aufbau der Missionsdaten (Schritte, Zeitgeber, Stichtag, `setup`): Kopf von `70_tutorial.js`; Beispiele in `6c_missionen.js` (Kampagne I) und `6m_missionen2.js` (Kampagne II – dazu die Zielarten `pigs`, `ruf`, `moral`, `fest` und die Aktionen `pigs`, `guests`; Diebe mit Wunschware: `spawn … opt.res`). Neue Missionsdateien laden vor `70_tutorial.js` und stehen in der Liste `MISSION_SRC` in `tools/test/harness.mjs`.

## Tests

`tools/test/<modul>.test.mjs` mit `boot()` aus `tools/test/harness.mjs` (lädt alle `src/[0-2]x_*.js`, fester Zufalls-Seed).
`node --test "tools/test/*.test.mjs"` muss grün sein, ebenso `node tools/simtest.mjs` und – nach `node build.mjs` –
`node tools/play.mjs <ordner> low` (Tutorial im Browser). Missionstests: `boot('missionsId', seed, { missions: true })` lädt zusätzlich
`6c_missionen.js` und `70_tutorial.js` mit Attrappen für Oberfläche und Grafik; `g.tick(sek)` spielt Simulation und Missionssteuerung weiter.

## Stein, Steinbruch, Steinmauer – `Sim.stein` (`2m_stein.js`, `6t_stein_view.js`; vollständige Liste im Dateikopf)

- **Ware** `stein`: beim Händler zu kaufen (`BALANCE.buy.stein`), **kein** Verkaufspreis (nicht verkäuflich, nichts für Diebe), verdirbt nicht,
  `RES.stein.repair = false`. Wer Stein als Kosten verwendet, tut das nur für **Neues** (neue Gebäude, angehängte Stufen) – bestehende Kosten bleiben.
- **Gibt es Stein auf dieser Alm?** `Sim.stein.on()` – im Endlosspiel immer, in Missionen erst mit `unlock: ['steinbruch']` (bzw. `start.unlocked`).
  Vorher fehlen Ware (Vorrats- und Handelsfenster: `RES.stein.when`), Steinbruch und Steinstufen (`levels[i].when`). Die Kampagnen I–V schalten ihn nicht frei.
- **Steinbruch** (`BUILDINGS.steinbruch`, `small` + `remote`, bis zu zwei Steinbrecher): `site(x, z)` → `{ art: 'geroell' | 'fels' | 'lese' | 'nichts', q, text, spots }`,
  `yieldOf(b)` → `{ art, q, f, name, proTag }`. Zahlen in `BALANCE.stein` (Umkreis, Brechzeit, Ergiebigkeit je Gestein, Jahreszeit, Abstand zweier Brüche).
  Im Hochgebirge und auf der Bergalm braucht er Geröll oder Felsblöcke im Umkreis (sonst nennt `canPlace` den Grund), auf der gewöhnlichen Alm geht er überall.
- **Steinmauer/Steintor**: angehängte Stufe von `palisade`/`tor` (Typ bleibt – Ring, Wegegitter, `Sim.kampf.enclosed`, Zählungen gelten weiter). Kennwerte
  `tough` (Kern: Faktor auf jeden Schaden) und `wcover` (Deckung gegen Schüsse der Feinde, `22_kampf.js`). `ring(id)`, `section(id)`,
  `plan(id, 'stueck' | 'abschnitt' | 'ring')` → `{ n, stein, busy, todo, cost, can, canCost, fehlt }`, `ausbau(id, art)` → `{ started, short, cost }` (Teilausbau,
  soweit das Material reicht; wartende Stücke tragen ein längeres `b.up`), `stone(b)`, `breachTime(b, n)`. Bus `stein:ausbau (stücke, art)`; Statistik
  `produced.stein`, `stein.gemauert` – als Missionsziel z. B. `{ type: 'stat', key: 'stein.gemauert', n: 20 }`.
- **Feinde:** Vor einem gemauerten Stück sucht ein Feind mit `wall: 'break'` im Umkreis `BALANCE.kampf.weakSeek` eine schwächere Stelle (Holz, Tor, angeschlagen),
  wenn sie samt Weg höchstens `weakGain` der Zeit kostet. Reine Holzringe verhalten sich wie bisher.
- Darstellung: `63_kampf_view.js` zeichnet die hölzernen Wandstücke, `6t_stein_view.js` die gemauerten (zwei `InstancedMesh`, Arme zu jedem Nachbarn) und den
  wachsenden Stein während des Umbaus; `Models.LV.palisade` / `.tor` sind Einzelmodell bzw. Torbau.

## Krise – `Sim.krise` (`2j_krise.js`, vollständige Liste im Dateikopf)

- **Nur aktiv, wenn eingeschaltet:** `Sim.krise.enable({ jahre, obrigkeit, nachbarn })`; Missionen mit `mission.krise = true | { jahre: 'schlecht' | ['schlecht', 'hart'],
  obrigkeit, nachbarn: true | ['sonnberg'], rel }`; im Endlosspiel die Option „Unsichere Zeiten“ (`startMission('endlos', { krise: true })`). `Sim.krise.active()`.
- **Jahrgang als zentraler Faktor:** `Sim.krise.faktor(key)` (1 = unverändert, ohne Einschalten immer 1) – wie `Sim.diff(key)` dort einsetzen, wo ein Ertrag oder
  Verbrauch entsteht: `'milch'` (Kern, Euter), `'heu'` (`2a_jahr.js`, Mahd), `'fisch'`/`'wild'` (`24_nahrung.js`, Nachwachsen), `'wege'` (Kern, Gehtempo bei tiefem
  Schnee); Holunder, Heizen, Händlerpreise (`'kauf'`/`'verkauf'`) und ausbleibender Händler (`'markt'`) setzt das Modul selbst um. Neue Jahrgänge und Schlüssel sind
  Daten: `BALANCE.krise.jahre.art = { name, w, hart, f: { key: zahl | { jahreszeit: zahl } }, not, winter: { frueh, laenger, last, wege, sperre, wolf }, omen, jetzt }`.
  Festlegen: `setJahr(art, nächste?)`; Abfragen: `jahr()`, `vorzeichen()`, `winterbericht()` (rechnet Essen Mahlzeit für Mahlzeit, Heu und Brennholz gegen die Winterlänge).
- **Vorratsspeicher** (`BUILDINGS.speicher`, ersetzt den Platzhalter `lager`): ein gemeinsamer Bestand `S.krise.lager` außerhalb von `S.res` – deshalb verdirbt dort nichts,
  und Diebe, Söldner, Marodeure, Mäuse und Hochwasser erreichen ihn nicht. `einlagern(ware, ±n)`, `reserve(ware, soll)`, `speicher()`; Platzbedarf je Ware `RES.x.platz`
  (Vorgabe 1, Heu 0,5). Wer Waren „im Besitz“ zählt (Missionsziele), nimmt `S.res[k] + (Sim.krise.speicher().lager[k] || 0)`.
- **Schnee:** `b.schnee` (Schneelast 0…1), `schaufeln(id | 'all')`, `wegeRaeumen()`, `raeumen(an)`; Gebäude ohne Dach kennzeichnen mit `BUILDINGS.x.noSnow = true`.
- **Obrigkeit:** `obrigkeit(delta, grund)` führt die Beziehung (−100…+100) – auch ohne eingeschaltete Requirierung (z. B. Gefechte mit Zöllnern). `fordere({ art:
  'abgabe' | 'quartier' | 'aushebung', liste, frist, n, tage, sofort })`, Antworten `liefern()`, `verhandeln()`, `verstecken()`, `widersetzen()` → `{ ok, text }`;
  `schutz()` = Tage Schutzbrief. Soldaten sind die Feindart `soldat` mit Dienstkarabiner (`BALANCE.kampf.foes.soldat`, wird nur angelegt, wenn sie noch fehlt).
- **Nachbarn:** Daten in `BALANCE.krise.nachbarn.id` (`wo` = Richtung, `bietet`, `braucht`, `geiz`, `bund`, `gibt`, `wehr`, `zaeh`); `bote(id, anliegen, opt)` mit
  `'tausch' | 'hilfe' | 'bitte' | 'wehr' | 'buendnis' | 'beistand' | 'aufnahme'`, `not(id, wert)`, `verbuendete(id, n)`, `fluechtlinge()`/`aufnehmen(n)`/`abweisen()`,
  `bettler(n)`/`almosen(wahl)`, `streit(id)`/`schlichten(wahl)`. Verbündete Kämpfer sind Bewohner mit `a.gast` (zählen nicht als eigene Leute).
- **Enden:** `kennzahlen()` und `ende()` → `{ id, titel, text, grund, kennzahlen }`; Varianten als Daten in `BALANCE.krise.enden` (erste zutreffende gewinnt, `wenn: k => …`).
  Eigene Kennzahlen einer Mission: `merke(key, wert)`. Missionsübergreifend: `fortschritt.abschluss(missionsId)` beim Sieg (Speicher `almsim.krise.v1`).
- Bus (höchstens drei Argumente je Ereignis): `krise:jahr`, `krise:omen`, `krise:bericht`, `krise:schneelast`, `krise:forderung (f, was)`, `krise:frage (art)`,
  `krise:bote (a, nachbarId, ergebnis)`, `krise:bund`, `krise:untergang`, `krise:fluechtlinge`, `krise:bettler`, `krise:obrigkeit`. Statistik: `krise.*` (Dateikopf).
- Oberfläche (`6l_krise_view.js`): `UI.entscheid({ titel, text, wer, antworten: [{ label, hint, gold, aus, tun }] })` – kurzes Entscheidungsfenster mit zwei bis vier
  Antworten, auch für Missionen; `UI.lage()` öffnet das Fenster „Lage“; die Leiste `#krise-hud` hängt in `dock-left`.

## Kampagne V „Unsichere Zeiten“ – `6p_missionen5.js` (Kopfkommentar der Datei)

- **Fragen mit Auswahl in Missionen:** `FRAGEN.id = { titel, wer, text, antworten: [{ id, label, hint, gold, aus: S => bool, tun: S => false | void }] }`, gestellt mit der
  Aktion `{ do: 'frage', id }`, abgewartet mit der Zielart `{ type: 'frage', q: id }`. Die offene Frage liegt in `S.flags.k5frage` (übersteht Speichern/Laden), die Antwort
  in `S.flags['k5w_' + id]`. Im Browser öffnet der Takt des Schritts dazu `UI.entscheid` (ohne „Später“); Drehbücher und Tests antworten mit `Sim.k5.antwort(id, wahl)`.
- **Nacht überspringen mit Jahreslauf:** Aktion `{ do: 'morgen', to, when, text, then }` – rückt wie die Uhr des Kerns Tag, Jahreszeit und `newday` weiter
  (`Tutorial.ACT.clock` kennt den Jahreslauf nicht). Missionen mit `nacht: true` überspringen ruhige Nächte von selbst, `halt: ['herbst', 2]` hält den Herbst an.
- **Vorgeschichte:** `Sim.k5.vorgeschichte()` / `merken(patch)` lesen und schreiben `fortschritt.k5`; die Aktion `{ do: 'abschluss' }` hält beim Sieg Bilanz und Vorgeschichte fest.
- Im Krisen-Modul dazugekommen: `Sim.krise.stelle(nachbar, { rel, not, bund, tot })` (Startaufstellung) und `Sim.krise.schneien(dach, wege)` (Neuschnee auf einen Schlag).
