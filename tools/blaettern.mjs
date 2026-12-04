// Hilfe für Prüfskripte mit echten Klicks: Volle Fenster haben Reiter, Seiten zum Blättern und Klappabschnitte (src/5b_seiten.js).
// Ein Knopf kann deshalb im Fenster stehen, ohne gerade sichtbar zu sein – im Spiel blättert die Hervorhebung der Mission dorthin
// oder der Spieler mit einem Klick. blaettern(page) lässt page.click und page.tap vorher von selbst zur richtigen Seite wechseln.
//   import { blaettern } from './blaettern.mjs';   …   blaettern(page);
export function blaettern(page) {
  const zeige = s => typeof s !== 'string' ? null : page.evaluate(s => { try { window.ALM.UI.zeige(s); } catch (e) { /* noch kein Spiel geladen oder kein gültiger CSS-Selektor */ } }, s).catch(() => {});
  for (const name of ['click', 'tap']) {
    const raw = page[name].bind(page);
    page[name] = async (s, o) => { await zeige(s); return raw(s, o); };
  }
  return page;
}
