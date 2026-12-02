// ---------------------------------------------------------------------------
// SCHWIERIGKEITSGRAD (Logik): Friedlich · Normal · Hart.
// Kein DOM, kein three.js – Auswahl vor dem Endlosspiel in 60_ui.js (openEndless), Anzeige und Wechsel im laufenden Spiel
// in 6d_schwierigkeit_view.js (Almhaus-Infofenster).
//
// Der Grad steht im Spielstand: S.diff = 'friedlich' | 'normal' | 'hart' (alte Stände → 'normal'; das Tutorial und das Titelbild
// laufen fest auf 'sanft'). Missionen legen ihn mit mission.diff fest, das Endlosspiel reicht die Wahl des Spielers durch.
// Alle Stellschrauben sind Daten: BALANCE.diff[grad] = { schlüssel: zahl }. Die Module lesen sie ausschließlich über
//   Sim.diff(schlüssel)   → Zahl aus BALANCE.diff[S.diff], 1 wenn der Schlüssel (oder der Grad) unbekannt ist   (steht im Kern, 20_sim.js)
// und setzen sie dort ein, wo sie ihre Zufallsraten und Verbräuche bestimmen. Ein neues Modul braucht also nur einen neuen
// Schlüssel in den drei Datensätzen unten (fehlt er, gilt 1 = unverändert).
//
// Schlüssel (Faktoren, wenn nicht anders vermerkt; 0 = kommt nie vor)
//   grace       Schonfrist zu Spielbeginn (Überfälle und Katastrophen)                         22_kampf.js, 23_ereignisse.js
//   raids       Häufigkeit zufälliger Überfälle (Abstand = BALANCE.kampf.interval / raids)      22_kampf.js
//   raidSize    Größe der Trupps
//   thieves, soldiers   Gewicht von Viehdieben bzw. Söldnern beim Auswürfeln der Überfallart
//   wolfKills   ANZAHL: so viele Kühe reißt ein Rudel höchstens, dann frisst es und zieht ab
//   wolfDusk    WAHRSCHEINLICHKEIT, dass ein Rudel schon in der Dämmerung kommt (vor dem Abendtrieb) statt erst in der Nacht
//   wolves      Schaden eines Wolfsbisses am Vieh
//   thiefCows   ANZAHL: so viele Diebe eines Trupps haben es höchstens aufs Vieh abgesehen (die übrigen aufs Almhaus)
//   events      Chancen der Katastrophen (Hochwasser, Mure/Lawine, Steinschlag, Blitz, Funkenflug, Brücke, Händler bleibt aus)   23_ereignisse.js
//   plague      Chancen, dass Fieber oder Viehseuche von selbst ausbrechen                      23_ereignisse.js
//   corpse      Folgen liegengelassener Kadaver (Ansteckung, angelockte Wölfe)                  25_kadaver.js
//   spoil       Tempo des Verderbs · hay  Heubedarf je Kuh im Winter                            2a_jahr.js
//   heat        Brennholzbedarf im Winter (Abstand der Heizrunden = BALANCE.heatInterval / heat)  20_sim.js
//   eagle       Häufigkeit des Adlers über dem Hühnerhof                                        28_hof.js
//   sauFeed     Futterbedarf der Schweine (Rotlauf folgt „plague“, Funkenflug der Räucherkammer „events“)   2e_sau.js
//   schafe      Verluste der Schafherde (Streuner, Spalten/Steinschlag/Wettersturz beim Trieb), verstiegene Wanderer   2h_schafe.js
//   zoll        Schärfe der Zollwache: Verdachtszuwachs, Razzien, Stärke von Streifen und Soldaten  2i_schmuggel.js
//   krise       Gewicht der schlechten Jahrgänge, Häufigkeit von Forderungen und Bettlern · fordern  Höhe der Requirierung   2j_krise.js
// Der Zombie-Modus (2b_zombie.js) bremst Überfälle und Katastrophen, indem er deren laufende Zähler streckt – das verträgt sich
// mit den Faktoren hier, weil diese nur beim Auswürfeln (Chance) bzw. beim Neusetzen eines Zählers (Abstand) wirken.
//
// Öffentliche API  Sim.schwierigkeit
//   list()            [{ id, name, desc }] der wählbaren Grade, von leicht nach schwer
//   get()             aktueller Grad (Schlüssel) · info(id?) → { id, name, desc } (auch für 'sanft')
//   set(id)           Grad im laufenden Spiel wechseln → true/false. Beim Wechsel auf einen Grad ohne Überfälle zieht ab, was gerade angreift.
//   harder(a, b)      true, wenn a schwerer ist als b (für die Rückfrage vor dem Hochstellen)
// Bus: 'diff' (neu, alt)
// ---------------------------------------------------------------------------
BALANCE.diffOrder = ['friedlich', 'normal', 'hart'];
BALANCE.diff = {
  friedlich: { name: 'Friedlich', desc: 'Aufbauen ohne Druck: keine Überfälle, keine Katastrophen und Seuchen von selbst, nichts verdirbt. Winter, Brennholz und Heu bleiben – aber mild.',
    grace: 1, raids: 0, raidSize: 1, thieves: 0, soldiers: 0, wolfKills: 1, wolfDusk: 0, wolves: 0.5, thiefCows: 1,
    events: 0, plague: 0, corpse: 0, spoil: 0, hay: 0.5, heat: 0.5, eagle: 0, sauFeed: 0.75, krise: 0, fordern: 0.6, berg: 0.5 },   // berg: Wetterstürze, Steinschlag und Lawinen des Hochgebirges, Frost am Vieh (2g_hochgebirge.js)
  normal: { name: 'Normal', desc: 'Fordernd, aber gerecht: Wölfe, Diebe und Unwetter kommen – wer abends eintreibt, ein Feuer schürt und ein paar Wehrleute stellt, kommt gut durch.',
    grace: 1.5, raids: 0.7, raidSize: 0.8, thieves: 0.6, soldiers: 0.7, wolfKills: 1, wolfDusk: 0.5, wolves: 0.5, thiefCows: 1,
    events: 0.7, plague: 0.35, corpse: 1, spoil: 1, hay: 1, heat: 1, eagle: 1, sauFeed: 1, krise: 1, fordern: 1, berg: 1 },
  hart: { name: 'Hart', desc: 'Für Hartgesottene: Rudel jagen schon in der Dämmerung und reißen, bis sie satt sind, Diebe kommen zu mehreren, Seuchen und Unwetter häufen sich.',
    grace: 1, raids: 1.1, raidSize: 1, thieves: 1, soldiers: 1, wolfKills: 99, wolfDusk: 1, wolves: 1, thiefCows: 99,
    events: 1.2, plague: 1.2, corpse: 1.3, spoil: 1.2, hay: 1.15, heat: 1.25, eagle: 1.3, sauFeed: 1.2, krise: 1.5, fordern: 1.3, berg: 1.4 },
};
// Tutorial und Titelbild: dort passiert ohnehin nichts von selbst; mild wie „Friedlich“
BALANCE.diff.sanft = Object.assign({}, BALANCE.diff.friedlich, { name: 'Sanft', desc: 'Lernspiel: Es passiert nur, was die Aufgabe verlangt.', hidden: true });
// Modul schmuggel (2i_schmuggel.js): zoll = Schärfe der Zollwache (Verdachtszuwachs, Razzien, Stärke von Streifen und Soldatentrupps)
Object.assign(BALANCE.diff.friedlich, { zoll: 0.6 }); Object.assign(BALANCE.diff.normal, { zoll: 1 }); Object.assign(BALANCE.diff.hart, { zoll: 1.3 }); BALANCE.diff.sanft.zoll = 0.6;

Sim.schwierigkeit = (() => {
  const D = BALANCE.diff, ORDER = BALANCE.diffOrder;
  const info = id => { const k = id || Sim.S.diff, d = D[k] || D.normal; return { id: D[k] ? k : 'normal', name: d.name, desc: d.desc }; };
  const valid = id => !!D[id];
  Sim.hooks.newGame.push((S, mission) => {
    if (!mission.diff && (S.mode === 'menu' || mission.id === 'tutorial')) S.diff = 'sanft';
    if (!valid(S.diff)) S.diff = 'normal';
  });
  Sim.hooks.migrate.push(S => { if (!valid(S.diff)) S.diff = 'normal'; });
  // Geht eine Mission ins Endlosspiel über, endet der Schonstand des Lernspiels
  Sim.hooks.update.push((dt, S) => { if (S.mode === 'endless' && D[S.diff] && D[S.diff].hidden) S.diff = 'normal'; });
  function set(id) {
    const S = Sim.S; if (!S || !valid(id)) return false;
    const was = S.diff; if (was === id) return true;
    S.diff = id;
    // Grad ohne Überfälle: Angekündigtes bleibt aus, wer schon da ist, zieht ab
    if (!(D[id].raids > 0) && S.kampf) { S.kampf.pending = null; S.kampf.kind = null; for (const k in S.kampf.packs || {}) S.kampf.packs[k].flee = true; }
    Bus.emit('diff', id, was);
    Bus.emit('toast', `Schwierigkeit: ${D[id].name}.`, ORDER.indexOf(id) < ORDER.indexOf(was) ? 'good' : undefined);
    return true;
  }
  return { list: () => ORDER.map(info), get: () => Sim.S.diff, info, set, harder: (a, b) => ORDER.indexOf(a) > ORDER.indexOf(b) };
})();
// Schafe (2h_schafe.js): schafe = Verluste der Herde (Streuner, Spalten, Steinschlag, Wettersturz beim Trieb, verstiegene Wanderer)
for (const [g, v] of [['friedlich', 0.4], ['sanft', 0.4], ['normal', 1], ['hart', 1.4]]) BALANCE.diff[g].schafe = v;
