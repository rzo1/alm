# Herkunft der Grafik-Assets

Stand: 14. Dezember 2026. Für diese Überarbeitung wurden keine Modelle, Scans,
Fototexturen oder Animationsdateien von Drittanbietern ins Projekt übernommen.
Die zuvor untersuchten Download-Kandidaten wurden nicht in den Spiel-Build eingebunden.

| Bestandteil | Herkunft und bearbeitbare Quelle |
|---|---|
| Organische Oberflächen und Hautgewichte | Neu im Projekt implementiertes Oberflächennetz aus mathematischen Körpern; `src/33_organic.js`. Keine importierten Meshes oder externen Meshing-Tabellen. |
| Kühe, Esel, Hunde, Wölfe, Rehe und Gämsen | Eigene anatomische Maße, Fellfarben, Skelettdefinitionen und Details in `src/35_actors.js`; Lauf-, Fress- und Fluchtbewegungen in `src/34_models.js` und `src/65_nahrung_view.js`. |
| Schweine, Schafe und Hennen | Eigene Körperformen in `src/35_actors.js` und `src/69_hof_view.js`; Instanzdarstellung in den jeweiligen Tiermodulen. |
| Menschen | Eigene Gesichtsflächen mit modellierten Lidern, Ohren, Haaren und Bärten, angepasste Kleidung und Stiefel in `src/35_characters.js`; Farbvarianten und Werkzeuge in `src/34_models.js`. Ellbogen, Handgelenke, Griffverformung und Rockgewichte entstehen im Projektcode. |
| Haut-, Haar-, Leder- und Augentexturen | Mathematisch und per Canvas erzeugte Poren, Strähnen, Narbung und Iriszeichnung in `src/35_characters.js`; keine Fotografien, Scans oder heruntergeladenen Texturkarten. |
| Gebäude, Bäume, Materialien | Prozedurale Geometrie und Texturerzeugung in den vorhandenen Projektmodulen, insbesondere `src/32_gfx_world.js` und `src/34_models.js`. |
| Vergleichsbilder | Browser-Renderings der Projektmodelle durch `tools/probe-assets.mjs` und `tools/probe-characters.mjs`; keine Konzeptbilder oder fotografischen Vorlagen. |

Die Modell- und Texturdaten entstehen beim Ausführen des Projektcodes. `node build.mjs`
bündelt diesen Code weiterhin in die eigenständige `index.html`; es gibt keinen
Modell-Download zur Laufzeit. Änderungen an Tierformen und Gesichtern müssen anhand
der tatsächlichen Renderings und Bewegungsposen geprüft werden.

Die vorhandene Renderer-Bibliothek `vendor/three.min.js` ist weiterhin eine separate
Software-Abhängigkeit mit eigener MIT-Lizenzkennzeichnung im Dateikopf. Dieses
Herkunftsverzeichnis legt keine neue Lizenz für das Gesamtprojekt fest.
