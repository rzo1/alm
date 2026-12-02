// ---------------------------------------------------------------------------
// ENTF (Bedienung): Taste Entf (Delete) tötet bzw. zerstört, was gerade ausgewählt ist – auch alle Wehrleute einer Mehrfachauswahl.
// Logik und Ausnahmen (Vroni und Sepp gehen nur zu Boden, feste Bauten werden zur Ruine): 2k_entf.js (Sim.entf).
// Gesperrt, solange ein Dialog, ein Fenster, die Zwischensequenz oder das Bauen läuft und wenn ein Eingabefeld den Fokus hat.
// ---------------------------------------------------------------------------
const EntfView = (() => {
  // Ort der Auswahl für Staub und Klang (bei mehreren Wehrleuten: der erste)
  function spot(sel) {
    const r = sel.ref;
    if (sel.kind === 'wehr') { const a = r.ids.map(id => Sim.getA(id)).find(Boolean); return a ? [a.x, a.z] : null; }
    return r && typeof r.x === 'number' && typeof r.z === 'number' && Math.abs(r.x) < 1e4 ? [r.x, r.z] : null;
  }
  window.addEventListener('keydown', e => {
    if (e.key !== 'Delete' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    let G; try { G = Game; } catch (err) { return; }   // Game entsteht erst nach dieser Datei
    if (!G || G.state !== 'game' || G.placing || UI.modal || UI.dialogOpen() || document.body.classList.contains('cine')) return;
    const sel = UI.selection; if (!sel) return;
    e.preventDefault();
    const at = spot(sel), r = Sim.entf.kill(sel);
    if (!r.n) { Sound.play('error'); if (r.why) UI.toast(r.why); return; }
    if (at) { Gfx.dust(at[0], Terrain.h(at[0], at[1]) + 0.5, at[1], 10, 1.5); Sound.playAt('hit', at[0], at[1], 200); }
    UI.select(null);
  });
  return { spot };
})();
