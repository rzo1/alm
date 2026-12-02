# ALMSIMULATOR

Wirtschaftssimulation in den Alpen im Stil klassischer Aufbauspiele – als **eine einzige, eigenständige `index.html`** mit three.js (WebGL).
Alle Modelle, Texturen, Animationen, Klänge und die Musik entstehen prozedural im Code; es gibt keine externen Assets.

**Spielen:** https://rzo1.github.io/alm/ (oder `index.html` lokal im Browser öffnen)

## Stand

Spielbar ist der Prototyp: das Tutorial **„Die verlassene Alm“** (erste Mission der Kampagne „Käse und Holunder“) mit anschließendem Endlosspiel.
Die Kampagnen „Speck und Gaudi“, „Schafe und Gletscher“, „Schmugglerwaren“ und „Unsichere Zeiten“ sind im Hauptmenü als „Demnächst“ sichtbar.

## Steuerung

| Aktion | Maus / Tastatur | Touch |
|---|---|---|
| Ansicht verschieben | linke Maustaste ziehen, `W A S D` / Pfeiltasten | ein Finger ziehen |
| Zoomen | Mausrad, `+` / `-` | zwei Finger spreizen |
| Drehen / Neigen | rechte Maustaste ziehen, `Q` / `E` | zwei Finger drehen |
| Bauen | Gebäude in der Bauleiste wählen, klicken; `R` dreht, Rechtsklick / `Esc` bricht ab | tippen, dann „Bauen“ |
| Geschwindigkeit | Leertaste (Pause), `1` `2` `3` | Knöpfe oben rechts |
| Speichern | automatisch, `Strg+S` | automatisch |
| Wehrleute aufbieten | Bewohner anklicken → „Aufbieten“ (oder Waffenkammer → „Alle aufbieten“) | ebenso |
| Sturm läuten / Entwarnung | Knopf „Sturm läuten“ unten links oder `L`: weckt alle Wehrfähigen und bietet sie auf – auch nachts, auch ohne Waffenkammer; noch einmal = Entwarnung. Einzeln (auch Schlafende): „Wehr-Übersicht“ | Knopf „Sturm läuten“ |
| Palisade ziehen | „Palisade“ wählen, mit gedrückter linker Maustaste eine Linie ziehen (Klick = ein Stück); Tor nicht vergessen | Stück für Stück antippen, „Bauen“ |
| Schwierigkeit | vor dem Endlosspiel wählen (Friedlich · Normal · Hart); später im Infofenster des Almhauses ändern | ebenso |
| Wehrleute auswählen | anklicken; `Umschalt`+Klick nimmt dazu; Auswahlrahmen mit `Umschalt`+Ziehen oder Ziehen ab einem Wehrmann; `G` = alle | antippen; Knopf „Alle Wehrleute“ |
| Wehrleute befehligen | Rechtsklick auf Boden = hingehen, auf Feind = angreifen; `H` = Stellung halten; `Esc` hebt die Auswahl auf | Ziel (Boden oder Feind) antippen |

## Aufbau

Der Quelltext liegt getrennt nach Zuständigkeit in `src/` und wird von `build.mjs` zu `index.html` zusammengesetzt (three.js r160 aus `vendor/` wird eingebettet):

| Datei | Inhalt |
|---|---|
| `00_core.js`, `05_terrain.js`, `06_world.js` | Mathe, Rauschen, Ereignisbus; Höhenfunktion; Bäume, Felsen, Sträucher |
| `10_data.js` | Waren, Gebäude, Wetter, Jahreszeiten, **Kampagnen und datengetriebene Missionen** |
| `20_sim.js` | Spiellogik ohne Grafik/DOM (Zustand ist reines JSON → Speichern/Laden) |
| `30_gfx_core.js` – `36_gfx.js` | Renderer, Himmel, Tag/Nacht, Post-Processing, Landschaft, Modelle, Szene |
| `50_audio.js` | Web-Audio: Atmosphäre, Glocken, Jodler, Ländler |
| `60_ui.js`, `style.css` | Oberfläche |
| `70_tutorial.js` | Missionssteuerung (arbeitet die Missionsdaten ab) |
| `80_main.js` | Spielablauf, Eingabe, Speichern, Hauptschleife |

```sh
node build.mjs                      # index.html neu bauen
node --test "tools/test/*.test.mjs" # Logiktests (Regressionen, fester Zufalls-Seed)
node tools/simtest.mjs              # Spiellogik headless durchspielen
cd tools && npm i && cd ..          # einmalig für die Browser-Tests (nutzt installiertes Chrome)
node tools/play.mjs /tmp/shots      # Tutorial im Browser automatisch durchspielen (Screenshots)
```

Eine neue Mission ist ein weiterer Eintrag in `MISSIONS` (Startbedingungen, Schritte mit Dialogen, Zielen, Freischaltungen und Aktionen) plus ein Verweis in `CAMPAIGNS`.
