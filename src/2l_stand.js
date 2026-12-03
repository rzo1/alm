// ---------------------------------------------------------------------------
// STAND ALS DATEI: Spielstand samt Kampagnen-Fortschritt in eine Datei packen und wieder auspacken (Offline-Kopie, Umzug auf ein
// anderes Gerät). Nur das Datenformat und seine Prüfung – kein DOM; Herunterladen, Dateiauswahl und Laden sitzen in 80_main.js.
//
// Datei (JSON): { app: 'almsimulator', format: 1, version: Build, at: Zeitstempel,
//                 save: { v, at, sim, cam } | null,      – der Spielstand, wie er im Browser liegt (sim = Sim.S)
//                 progress: { tutorialDone, done: {} },  – gemeisterte Missionen
//                 krise: … | null }                      – missionsübergreifender Fortschritt der Kampagne V
//
// Sim.stand.pack({ save, progress, krise, version }) → Text
// Sim.stand.unpack(text) → { ok: true, data } | { ok: false, why }   – prüft Größe, JSON, Kennung, Format und den Stand in groben Zügen;
//                          ob er sich wirklich laden lässt (Migration), entscheidet erst Sim.load – das ist atomar.
// Sim.stand.name(save, datum?) → Dateiname
// Eine Datei ist fremde Eingabe: Es wird nichts ausgeführt, nur gelesen; unbekannte Felder der Hülle werden verworfen.
// ---------------------------------------------------------------------------
Sim.stand = (() => {
  const APP = 'almsimulator', FORMAT = 1, MAX = 12 * 1024 * 1024;   // Stände liegen bei einigen hundert Kilobyte
  const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  function pack(o) {
    return JSON.stringify({ app: APP, format: FORMAT, version: String(o.version || ''), at: o.at || Date.now(),
      save: o.save || null, progress: o.progress || { tutorialDone: false, done: {} }, krise: o.krise === undefined ? null : o.krise });
  }
  function checkSave(s) {
    if (!obj(s) || !obj(s.sim)) return 'Die Datei enthält keinen Spielstand.';
    const S = s.sim;
    if (!obj(S.res) || !Array.isArray(S.buildings) || !Array.isArray(S.agents)) return 'Der Spielstand in der Datei ist unvollständig.';
    if (S.v !== undefined && typeof S.v !== 'number') return 'Der Spielstand in der Datei ist beschädigt.';
    if ((S.v || 1) > Sim.SAVE_VERSION) return 'Der Spielstand stammt aus einer neueren Spielversion – bitte das Spiel aktualisieren.';
    return '';
  }
  function unpack(text) {
    const no = why => ({ ok: false, why });
    if (typeof text !== 'string' || !text.trim()) return no('Die Datei ist leer.');
    if (text.length > MAX) return no('Die Datei ist zu groß für einen Spielstand.');
    let d; try { d = JSON.parse(text); } catch (e) { return no('Die Datei ist kein gültiger Spielstand (kein JSON).'); }
    if (!obj(d)) return no('Die Datei ist kein Spielstand.');
    // auch der rohe Stand aus dem Browserspeicher ({ v, at, sim, cam }) wird angenommen
    if (d.app === undefined && obj(d.sim)) d = { app: APP, format: FORMAT, save: d };
    if (d.app !== APP) return no('Die Datei stammt nicht aus dem Almsimulator.');
    if (typeof d.format !== 'number' || d.format > FORMAT) return no('Die Datei stammt aus einer neueren Spielversion – bitte das Spiel aktualisieren.');
    const out = { version: typeof d.version === 'string' ? d.version.slice(0, 60) : '', at: typeof d.at === 'number' ? d.at : 0, save: null, progress: { tutorialDone: false, done: {} }, krise: null };
    if (d.save !== null && d.save !== undefined) {
      const why = checkSave(d.save); if (why) return no(why);
      const c = obj(d.save.cam) ? d.save.cam : {}, num = (v, f) => (typeof v === 'number' && isFinite(v) ? v : f);
      out.save = { v: d.save.sim.v || 1, at: num(d.save.at, 0), sim: d.save.sim, cam: { x: num(c.x, 0), z: num(c.z, 0), dist: num(c.dist, 70), az: num(c.az, 0) } };
    }
    if (obj(d.progress)) {
      out.progress.tutorialDone = d.progress.tutorialDone === true;
      if (obj(d.progress.done)) for (const k of Object.keys(d.progress.done).slice(0, 500)) if (/^[a-z][a-z0-9]{0,39}$/.test(k) && d.progress.done[k] === true) out.progress.done[k] = true;
    }
    if (obj(d.krise)) out.krise = d.krise;
    if (!out.save && !Object.keys(out.progress.done).length && !out.progress.tutorialDone && !out.krise) return no('Die Datei enthält weder Spielstand noch Fortschritt.');
    return { ok: true, data: out };
  }
  function name(save, date) {
    const S = save && save.sim, d = date || new Date(), p = n => String(n).padStart(2, '0');
    const tag = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    const was = S ? `${String(S.mode === 'endless' ? 'endlos' : S.mission || 'spiel').replace(/[^a-z0-9]/gi, '')}-tag${Math.floor(S.day) || 1}` : 'fortschritt';
    return `almsimulator-${was}-${tag}.json`;
  }
  return { pack, unpack, name, APP, FORMAT, MAX };
})();
