// ---------------------------------------------------------------------------
// KAMPF (Logik): Wehrleute, Waffenkammer, Wachturm, Wölfe, Viehdiebe, Söldner.
// Kein DOM, kein three.js – Darstellung und Bedienung stehen in 63_kampf_view.js.
//
// Öffentliche API  Sim.kampf
//   spawn(kind, n, opt)   Feinde sofort erscheinen lassen. kind: 'wolf' | 'dieb' | 'soeldner'.
//                         opt: { x, z }      genauer Ort (sonst Waldrand bzw. Saumpfad)
//                              { from }      'wald' | 'pfad' – Herkunft und Fluchtweg
//                              { warn: s }   erst nach s Sekunden Vorwarnung erscheinen (liefert dann [])
//                              { goal }      nur Diebe: 'cow' | 'loot'
//                              { res }       nur Diebe: diese Ware zuerst stehlen, wenn sie vorrätig ist (Missionen – z. B. 'speck')
//                              { quiet }     ohne Meldung
//                         Liefert die neuen Feinde (Einträge aus S.foes).
//   muster(id | 'all')    Bewohner aufbieten (Vroni nie, Neuankömmlinge nicht). Liefert die Anzahl.
//   dismiss(id | 'all')   „Zurück an die Arbeit“. Liefert die Anzahl.
//   order(ids, befehl)    befehl: { move: [x, z] } | { attack: foeId } | { hold: true } | { eagle: true } (auf den Adler schießen). Liefert die Anzahl der Empfänger.
//   lures                 Lockziele für Wölfe: lures.push(S => [{ x, z, kind: 'aas' | 'huhn', take(wolf) → bool }]). Aas zieht ein Rudel an – es frisst
//                         und zieht satt ab; kleine Beute ('huhn') nehmen Wölfe, wenn kein Vieh zu holen ist. take() meldet der Gegenseite den Zugriff.
//   shootEagle(a)         ein Schütze (Gewehr mit Munition, Turmwächter, Jäger) feuert auf den Adler des Hof-Moduls → 'down' | 'fled' | 'miss' | null
//   foes()                S.foes
//   threat()              true, solange Feinde auf der Alm sind
//   pending()             angekündigter, noch nicht eingetroffener Überfall ({ kind, n, t }) oder null
//   wehr()                alle aufgebotenen Bewohner
//   isWehr(a), hpOf(a), weaponOf(a)   Abfragen (weaponOf liefert den Schlüssel aus BALANCE.kampf.weapons)
//   hurtAgent(a, punkte, ursache), hurtFoe(f, punkte, vonAgent)   Schaden von außen (Missionen, andere Module)
//   nearFire(x, z)        brennende Feuerstelle, in deren Schutzkreis der Punkt liegt (oder null)
//   sight(ax, az, bx, bz, augenhöhe?, eigenesGebäude?)   freie Schussbahn? Gebäude verdecken sie (Palisaden, Kleinbauten und offene Anlagen nicht)
//   cover(ax, az, bx, bz, vonFeind?)                     Faktor auf die Trefferchance: Bäume in der Schussbahn (und die Palisade vor den eigenen Leuten)
//   hiding()              Bewohner, die vor Feinden fliehen oder sich im Haus verstecken (a.duty.k === 'flucht')
//   alarm()               Sturmläuten: weckt und bietet alle Wehrfähigen auf (auch nachts, auch ohne Waffenkammer). Liefert die Anzahl.
//   allClear()            Entwarnung: entlässt alle (nachts gehen sie wieder schlafen) · alarmed() läuft der Alarm?
//   setSturm(turmId, an)  Wachturm läutet bei Gefahr selbst Sturm und gibt danach Entwarnung (b.sturm)
//   roster()              [{ id, name, state, can, weapon, hp }] aller Wehrfähigen (state: 'wehr' | 'schlaeft' | 'arbeitet' | 'frei' | …)
//   jobOf(a)              { type, name } der Stelle eines Bewohners (bei Wehrleuten die Stelle vor dem Aufgebot) oder null
//   wallLine(x0, z0, x1, z1)        Rasterpunkte einer lückenlosen Wandlinie [[x, z], …]
//   buildLine(typ, x0, z0, x1, z1)  setzt die Linie, soweit Platz und Bretter reichen → { placed, blocked, short }
//   enclosed()            { n, buildings, agents, cows } – was hinter Wänden ohne Tor vom Saumpfad abgeschnitten ist · locked() = es ist etwas abgeschnitten
//   gateBlock(wandId) / toGate(wandId)   ein Wandstück zum Tor umbauen ('' = möglich bzw. das neue Tor | null); kostet ein Tor
//                         Ring ohne Tor: Niemand außer den Feinden geht durch die Wand (20_sim.js) – gewarnt wird beim Schließen und dann alle
//                         BALANCE.kampf.lockWarn Sekunden; Bus kampf:locked (enclosed()) / kampf:unlocked / kampf:togate (tor)
//   patrol                Streifen (Patrouillen): set, preset, assign, update, clear, list, of … – siehe den Abschnitt STREIFEN am Dateiende
//   warners               zusätzliche Vorwarnzeit zufälliger Überfälle: warners.push(art => sekunden)
//   kinds                 Register der Feindarten (siehe unten) · ai  Werkzeuge für eigene Arten (moveTo, fight, attacker, nearestAgent, exitPath …)
//
// Feindarten als Register: Eine Art besteht aus Daten in BALANCE.kampf.foes[kind] (name, plural, akk, sub, states, text, hp, dmg, range, cd, speed,
//   flee, ai: 'wolf' | 'dieb' | 'soeldner' = Verhalten einer eingebauten Art, via: 'wald' | 'pfad' | 'any', scares (Zivilisten fliehen),
//   wall: 'stop' | 'gap' | 'break' (Verhalten an der Palisade), size: [von, bis], für die Ansicht model/look/weapon) und – wenn sie ein eigenes
//   Verhalten braucht – einem Eintrag Sim.kampf.kinds[kind] = { step(f, dt, S, def, pack), init?(f, i, opt), size?(S), pack?(p, dt, nacht) }.
//   Zufällig überfällt eine Art die Alm, sobald sie ein Gewicht in BALANCE.kampf.chance hat. Unbekannte Arten (z. B. aus einem Spielstand
//   mit einem inzwischen fehlenden Modul) laufen mit den Vorgabewerten BALANCE.kampf.unknown weiter – nichts stürzt ab.
//
// Palisade: BUILDINGS.palisade (Wandstück, rastet im 2-m-Raster ein, stößt lückenlos an Nachbarn) und BUILDINGS.tor (eigene Leute und Vieh gehen
//   durch, Feinde nicht). Wölfe überwinden keine Wand, Diebe suchen eine Lücke, Söldner hacken sich durch (Sim.damage am Wandstück).
//
// Bus-Ereignisse
//   raid:warn (kind, sekunden)   Vorwarnung          raid:start (kind, n, feinde)   Feinde sind da
//   raid:over (kind, rudel)      ein Trupp ist erledigt/abgezogen (rudel: { n, lost, … })
//   foe:add (f) · foe:hurt (f) · foe:dead (f) · foe:gone (f – geflohen/entkommen)
//   agent:hurt (a, ursache) · agent:dead (a, ursache, stelle = { type, name } | null) · agent:down (a) · agent:up (a)
//   kampf:hide (a) · kampf:safe (a)   ein Bewohner flieht vor Feinden ins Haus / kommt wieder heraus
//   kampf:alarm (an, anzahl, vomTurm) · kampf:towerAlarm (art, läutetSelbst)   Sturmläuten / Entwarnung; der Wachturm meldet Gefahr
//   kampf:locked (was)                eine Wand ohne Tor schneidet Gebäude, Leute oder Vieh ab
//   cow:hurt (c) · cow:dead (c, ursache) · cow:stolen (c) · cow:panic (c)
//   kampf:muster (a) · kampf:dismiss (a) · kampf:order (agenten, befehl) · kampf:arm (a)
//   kampf:shot (von, auf, treffer) · kampf:hit (von, auf) · kampf:loot (f, beute) · kampf:brand (f, gebäude)
//
// Zustand (alles JSON in Sim.S)
//   S.foes  = [{ id, kind, x, z, hd, hp, max, state: 'come'|'main'|'eat'|'drive'|'loot'|'flee', anim, cd, pack, via, hx, hz, … }]
//   S.kampf = { next, kind, pending, packs: { id: { kind, n, lost, t, flee } }, packId }
//   Bewohner: a.hp (fehlt = gesund, 1 = voll), a.duty = { k: 'wehr', mode: 'guard'|'move'|'attack', x, z, foe, arm, melee, cd }
//             bzw. { k: 'down', t, back } (Vroni/Sepp am Boden) bzw. { k: 'turm', b } (Turmwächter); a.onTower = [x, z] (Standplatz am Fuß)
//             bzw. { k: 'flucht', b, t, in } (flieht ins Haus b / versteckt sich dort; die Stelle a.job bleibt erhalten)
//   Kühe:     c.hp (fehlt = gesund), c.thief (Id des Diebs, der sie wegtreibt)
//   Statistik (Sim.stat): kampf.wolf / kampf.dieb / kampf.soeldner (erlegt), kampf.vertrieben, kampf.gefallen,
//             kampf.kuhGerissen, kampf.kuhGestohlen, kampf.geraubt, kampf.ueberfaelle
//
// Zufällige Überfälle gibt es nur im Endlosspiel (S.mode === 'endless') und erst nach der Schonfrist BALANCE.kampf.grace.
// ---------------------------------------------------------------------------
RES.gewehr = { name: 'Gewehr' }; RES.munition = { name: 'Munition' };
for (const k of ['gewehr', 'munition']) if (!RES_ORDER.includes(k)) RES_ORDER.push(k);
BALANCE.buy.gewehr = 25; BALANCE.buy.munition = 1;

BALANCE.kampf = {
  grace: 1500,                   // Schonfrist im Endlosspiel in Sekunden, bevor der erste Überfall kommen kann
  interval: [1300, 2300],        // Abstand zwischen zwei Überfällen (Sekunden, von – bis)
  afterEvent: 240,               // Atempause nach einer Katastrophe (Hochwasser, Brand, Seuche …), bevor ein Überfall kommen kann
  chance: { wolf: 5, dieb: 3, soeldner: 1 },   // Gewichte der Überfallarten
  soeldnerFromDay: 12,           // Söldner frühestens ab diesem Spieltag
  warn: { wolf: 12, dieb: 0, soeldner: 25 },   // Vorwarnzeit in Sekunden
  towerWarn: 30,                 // zusätzliche Vorwarnzeit mit besetztem Wachturm
  hpAgent: 100,                  // Lebenspunkte eines Bewohners (a.hp ist der Anteil davon)
  heal: 1 / 240, healHome: 4,    // Erholung je Sekunde; Faktor im Schlaf zu Hause (nachts zusätzlich × 1,5)
  downTime: 45,                  // so lange liegen Vroni und Sepp am Boden
  guardRadius: 14, leash: 24,    // Wachmodus: Angriff auf Feinde in diesem Umkreis; Nahkämpfer verfolgen höchstens so weit vom Posten
  runSpeed: 4.6,
  fireRadius: 20,                // Wölfe meiden brennende Feuerstellen in diesem Umkreis
  panicRadius: 14, cowBite: 0.2, eatTime: 22, wolfStay: 150,   // nach einem Riss frisst das Rudel; ist es satt (ein Riss je zwei Wölfe), zieht es ab
  scare: 8, lootTime: 5,         // Diebe fliehen, wenn ein Wehrmann so nah ist
  raidTime: 75, plunder: 0.35,   // Söldner: Dauer des Überfalls, Anteil der geraubten Taler
  buildDmg: 0.04, buildCd: 2, razeTo: 0.6, igniteChance: 0.1,
  wallDmg: 0.13,                 // Schaden je Hieb an Palisade und Tor (ein Söldner braucht rund 16 Sekunden für ein Wandstück)
  // Zivilisten: fliehen vor Feinden in diesem Umkreis ins Haus und bleiben, bis so lange Ruhe war; in die Enge getrieben wehren sie sich schwach
  civil: { radius: 13, calm: 6, dmg: 3, cd: 1.5, range: 1.9, stand: 5 },
  treeCover: 0.8, coverMin: 0.4, treeNear: 0.9, wallCover: 0.6, towerEye: 6.5,   // Deckung: Faktor je Baum in der Schussbahn; Schüsse der Feinde über die Palisade
  eagle: { range: 38, circle: 0.14, dive: 0.4, cd: 4, hunterCd: 6 },   // Adler: Schussweite, Trefferchance kreisend / im Sturzflug, Pause der Schützen
  lureRange: 70, henEat: 5,      // so weit wittert ein Rudel Aas und Hühner; so lange frisst ein Wolf an einem Huhn
  lineMax: 60,                   // längste Wandlinie in einem Zug
  lockWarn: 240,                 // Ring ohne Tor: so oft (s) wird daran erinnert, solange etwas abgeschnitten ist
  weakSeek: 12, weakGain: 0.6,   // vor einer Steinmauer: schwächere Stelle in diesem Umkreis suchen, wenn sie höchstens diesen Anteil der Zeit kostet
  weapons: {
    knueppel: { name: 'Knüppel', dmg: 9, range: 1.8, cd: 1.1 },
    gabel:    { name: 'Mistgabel', dmg: 12, range: 2.3, cd: 1.3 },
    axt:      { name: 'Axt', dmg: 15, range: 1.8, cd: 1.4 },
    gewehr:   { name: 'Gewehr', dmg: 34, range: 26, cd: 3.2, ranged: true },
    turm:     { name: 'Stutzen', dmg: 34, range: 40, cd: 3.0, ranged: true },
    steine:   { name: 'Steine', dmg: 5, range: 15, cd: 2.2, ranged: true, free: true },
  },
  foes: {
    wolf:     { name: 'Wolf', plural: ['Wolf', 'Wölfe'], akk: 'einen Wolf', hp: 40, dmg: 6, range: 1.9, cd: 1.2, speed: 6.2, flee: 0.35,
                ai: 'wolf', via: 'wald', night: true, beast: true, fearsFire: true, scares: true, wall: 'stop', model: 'wolf', kills: 'von den Wölfen getötet worden',
                sub: 'Hungriger Räuber aus dem Bergwald', states: { come: 'Schleicht heran', main: 'Auf der Jagd', eat: 'Frisst an seinem Riss', flee: 'Flieht in den Wald' },
                text: { warn: 'Wolfsgeheul im Wald – ein Rudel schleicht heran! Kühe in den Stall, Feuer schüren!', start: 'Wölfe auf der Alm! Biete deine Leute auf und bring die Kühe in den Stall.',
                        dead: 'Das Wolfsrudel ist erlegt.', gone: 'Die Wölfe sind in den Wald zurückgewichen.' } },
    dieb:     { name: 'Viehdieb', plural: ['Viehdieb', 'Viehdiebe'], hp: 55, dmg: 7, range: 1.8, cd: 1.3, speed: 4.0, fleeK: 1.3,
                ai: 'dieb', via: 'any', shy: true, wall: 'gap', look: 'dieb', weapon: 'knueppel',
                sub: 'Hat es auf Vieh und Vorräte abgesehen', states: { come: 'Schleicht den Saumpfad herauf', main: 'Sucht nach Beute', drive: 'Treibt eine Kuh davon', loot: 'Räumt das Almhaus aus', flee: 'Macht sich aus dem Staub' },
                text: { warn: 'Zwielichtige Gestalten nähern sich der Alm – Viehdiebe!', start: 'Viehdiebe schleichen um die Alm!', dead: 'Die Viehdiebe sind gestellt.', gone: 'Die Viehdiebe sind abgezogen.' } },
    soeldner: { name: 'Söldner', plural: ['Söldner', 'Söldner'], hp: 110, dmg: 14, range: 1.9, cd: 1.4, speed: 3.4, flee: 0.25, aggro: 8, gun: { dmg: 16, range: 18, cd: 5, hit: 0.5 },
                ai: 'soeldner', via: 'pfad', scares: true, wall: 'break', look: 'soeldner', weapon: 'saebel', fromDay: 12,
                sub: 'Marodierender Landsknecht', states: { come: 'Zieht den Saumpfad herauf', main: 'Plündert und brandschatzt', loot: 'Plündert das Almhaus', wall: 'Hackt sich durch die Palisade', flee: 'Zieht ab' },
                text: { warn: 'Waffengeklirr vom Saumpfad – Söldner ziehen herauf! Biete deine Leute auf!', start: 'Söldner überfallen die Alm!', dead: 'Die Söldner sind geschlagen!', gone: 'Die Söldner ziehen ab.' } },
  },
  // Vorgabewerte für Feindarten, die niemand angemeldet hat (sicherer Rückfall statt Absturz)
  unknown: { name: 'Eindringling', plural: ['Eindringling', 'Eindringlinge'], hp: 60, dmg: 8, range: 1.9, cd: 1.4, speed: 3.6, flee: 0.3, aggro: 8, ai: 'soeldner', via: 'pfad', scares: true, wall: 'break',
             look: 'dieb', weapon: 'knueppel', sub: 'Ungebetener Gast', states: { come: 'Nähert sich', main: 'Treibt sein Unwesen', flee: 'Zieht ab' },
             text: { warn: 'Fremde nähern sich der Alm!', start: 'Eindringlinge auf der Alm!', dead: 'Die Eindringlinge sind geschlagen.', gone: 'Die Eindringlinge sind abgezogen.' } },
};

BUILDINGS.waffenkammer = { name: 'Waffenkammer', size: [6, 5], h: 4.5, cost: { bretter: 14 }, buildTime: 10,
  desc: 'Hier lagern Gewehre und Munition. Wer aufgeboten wird, holt sich ein Gewehr – sonst zieht er mit Axt, Mistgabel oder Knüppel los.' };
BUILDINGS.wachturm = { name: 'Wachturm', size: [4, 4], h: 8, cost: { bretter: 12 }, buildTime: 12, worker: 'Turmwächter', look: 'knecht',
  desc: 'Der Turmwächter sieht Gefahr früher kommen und schießt von oben weit ins Land. Ohne Munition wirft er Steine.' };
// Palisade: wall = sperrt alle Wege, gate = sperrt nur die Feinde, grid = rastet im Wegegitter ein, line = lässt sich als Linie ziehen
BUILDINGS.palisade = { name: 'Palisade', size: [2, 2], h: 2.9, cost: { bretter: 1 }, buildTime: 3, small: true, wall: true, grid: true, line: true, fireproof: true,
  desc: 'Zugespitzte Stämme, dicht an dicht. Wandstücke stoßen lückenlos aneinander – mit gedrückter Maustaste oder dem Finger ziehst du eine ganze Linie. Wölfe kommen nicht hinüber, Diebe suchen eine Lücke, Söldner müssen sich erst durchhacken. Vergiss das Tor nicht!' };
BUILDINGS.tor = { name: 'Palisadentor', size: [2, 2], h: 3.3, cost: { bretter: 5 }, buildTime: 6, small: true, gate: true, grid: true, fireproof: true,
  desc: 'Ein Tor in der Palisade: Deine Leute, das Vieh und der Händler gehen hindurch, Feinde nicht – sie müssen es erst einschlagen.' };
for (const k of ['waffenkammer', 'wachturm', 'palisade', 'tor']) if (!BUILD_ORDER.includes(k)) BUILD_ORDER.push(k);

Sim.kampf = (() => {
  const X = Sim.X, K = BALANCE.kampf, W = K.weapons;
  let slowT = 0, fireList = [], wallDirty = true;
  const hpA = a => a.hp === undefined ? 1 : a.hp;
  const isWehr = a => !!a && !!a.duty && a.duty.k === 'wehr';
  const isDown = a => !!a.duty && a.duty.k === 'down';
  const isHiding = a => !!a && !!a.duty && a.duty.k === 'flucht';
  const canTarget = a => !a.asleep && !X.imHaus(a) && !a.onTower && !isDown(a);
  const alive = f => !!f && !f.dead && !f.gone;
  const getFoe = id => { const f = Sim.S.foes.find(f => f.id === id); return alive(f) ? f : null; };
  const hasArmory = () => Sim.S.buildings.some(b => b.type === 'waffenkammer' && Sim.usable(b));
  const towerManned = () => Sim.S.agents.some(a => a.onTower);
  // Vorwarnzeit des besten besetzten Turms (Ausbaustufen sehen weiter: Kennwert warn)
  const towerLead = () => { let t = 0; for (const a of Sim.S.agents) { const b = a.onTower && a.duty && Sim.getB(a.duty.b); if (b) t = Math.max(t, Sim.prop(b, 'warn') || K.towerWarn); } return t; };
  // Signalfeuer (Ausbaustufe des Wachturms, Kennwert signal): brennt nachts, solange ein Wächter oben steht – Wölfe meiden es wie die Feuerstelle
  const signalLit = b => !!b.lvl && b.type === 'wachturm' && !!Sim.prop(b, 'signal') && Sim.usable(b) && X.isNight() && Sim.crewOf(b).some(a => a.onTower);
  const refreshFires = () => { fireList = Sim.S.buildings.filter(b => (b.type === 'feuerstelle' && b.prog >= 1 && b.lit === true) || signalLit(b)); };
  const nearFire = (x, z) => { for (const b of fireList) if (dist2(b.x, b.z, x, z) < K.fireRadius) return b; return null; };
  const face = (e, x, z) => { e.hd = Math.atan2(x - e.x, z - e.z); };
  const toast = (t, kind) => Bus.emit('toast', t, kind);
  const weaponOf = a => !isWehr(a) ? null : a.duty.arm === 'gewehr' && Sim.S.res.munition >= 1 ? 'gewehr' : a.duty.melee;
  // Feindarten: Daten aus BALANCE.kampf.foes (unbekannt → Vorgabewerte), Verhalten aus dem Register KINDS
  const KINDS = {};
  const defOf = kind => K.foes[kind] || K.unknown;
  const kindOf = kind => KINDS[kind] || KINDS[defOf(kind).ai] || KINDS.soeldner;
  const akk = def => def.akk || 'einen ' + def.name;
  const depotOf = e => (Sim.depot && Sim.depot(e.x, e.z)) || X.nearestB('almhaus', e.x, e.z);   // Lager, das Diebe und Söldner ausräumen: Almhaus oder Almhütte
  const LURES = []; let lureList = [];
  const WARNERS = [];   // zusätzliche Vorwarnzeit zufälliger Überfälle: WARNERS.push(art => sekunden) – es zählt der größte Wert (Streifen)
  const jobOf = a => { const b = a && a.job && Sim.getB(a.job); return b ? { type: b.type, name: Leute.beruf(b.type, a) } : (a && a.duty && (a.duty.was || (a.duty.back && a.duty.back.was))) || null; };

  // ------------------------------- Bewegung --------------------------------
  // m hält den Wegspeicher (bei Feinden der Feind selbst, bei Wehrleuten der Sonderauftrag).
  // foe: Feinde gehen nicht durch Tore; gibt es Wände und keinen Weg, bleibt der Feind stehen und m.stuck ist gesetzt.
  function moveTo(e, m, x, z, speed, dt, foe) {
    m.rp = (m.rp || 0) - dt;
    if (!m.path || m.rp <= 0 || dist2(m.gx, m.gz, x, z) > 2.5) {
      m.gx = x; m.gz = z; m.rp = 3 + Math.random() * 2; e.pi = 0;
      if (foe && X.wallCount()) {
        const p = X.pathFoe(e.x, e.z, x, z); m.stuck = !p; m.path = p || [];
        // Steht der Feind selbst noch außerhalb des Wegegitters (Schlange im Tal), gibt es von dort keine Wegsuche: erst den Saumpfad herauf
        if (!p && X.blocked(e.x, e.z)) { const up = trailUp(0).filter(q => q[1] < e.z - 1).slice(0, 3); if (up.length) { m.path = up; m.stuck = false; m.rp = 1.5; } }
      }
      else { m.path = foe ? X.pathRaw(e.x, e.z, x, z) : Sim.findPath(e.x, e.z, x, z); if (foe) m.stuck = false; }
    }
    if (foe && m.stuck) return false;
    return X.follow(e, m.path, speed, dt, 1, !!foe);
  }
  const foeTo = (f, x, z, speed, dt) => moveTo(f, f, x, z, speed, dt, true);
  const foePath = (ax, az, bx, bz) => (X.wallCount() && X.pathFoe(ax, az, bx, bz)) || X.pathRaw(ax, az, bx, bz);
  const TOP = 20;   // oberes Ende des Saumpfads
  function trailDown(fromZ) { const p = []; for (let z = TOP + 5; z < X.VALLEY.z; z += 5) if (z > fromZ + 1) p.push([Terrain.pathX(z), z]); p.push([Terrain.pathX(X.VALLEY.z), X.VALLEY.z]); return p; }
  function trailUp(off) { const p = []; for (let z = X.VALLEY.z - 5; z > TOP - 1; z -= 5) p.push([Terrain.pathX(z) + off, z]); return p; }
  function edgePoint(ang) {
    for (let k = 0; k < 24; k++) {
      const a = ang + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26;
      for (let r = Terrain.PLAY_R - 3; r > 50; r -= 3) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (Terrain.inPlay(x, z) && !Terrain.isWater(x, z) && !X.blocked(x, z)) return [x, z]; }
    }
    return [0, 60];
  }
  function exitPath(e) {
    if (e.via === 'pfad') return e.z > TOP + 2 ? trailDown(e.z) : foePath(e.x, e.z, Terrain.pathX(TOP), TOP).concat(trailDown(TOP));
    return foePath(e.x, e.z, e.hx, e.hz);
  }
  function nearestAgent(x, z, r, ok) {
    let best = null, bd = r;
    for (const a of Sim.S.agents) { if (!canTarget(a) || (ok && !ok(a))) continue; const d = dist2(a.x, a.z, x, z); if (d < bd) { bd = d; best = a; } }
    return best;
  }

  // ------------------------------ Sichtlinie -------------------------------
  // Häuser verdecken die Schussbahn. Nicht im Weg: offene Anlagen, Palisade und Tor (Schießscharten), Kleines (Wetterhahn), das Turmgerüst.
  const blocksSight = b => { const d = BUILDINGS[b.type]; return !d.open && !b.host && !d.wall && !d.gate && b.type !== 'wachturm' && b.prog >= 1 && Math.min(d.size[0], d.size[1]) >= 4 && d.h >= 3; };
  // eye: Augenhöhe des Schützen über dem Boden (Turm) – von oben geht der Schuss über niedrige Dächer hinweg; skip: Gebäude-Id, die nicht zählt
  function sight(ax, az, bx, bz, eye, skip) {
    const dx = bx - ax, dz = bz - az;
    for (const b of Sim.S.buildings) {
      if (b.id === skip || !blocksSight(b)) continue;
      const s = BUILDINGS[b.type].size, rad = (s[0] + s[1]) * 0.5;
      if (Math.min(ax, bx) > b.x + rad || Math.max(ax, bx) < b.x - rad || Math.min(az, bz) > b.z + rad || Math.max(az, bz) < b.z - rad) continue;
      const r = Sim.rectOf(b.type, b.x, b.z, b.rot);
      let t0 = 0, t1 = 1;
      if (Math.abs(dx) < 1e-9) { if (ax < r.x0 || ax > r.x1) continue; }
      else { let u = (r.x0 - ax) / dx, v = (r.x1 - ax) / dx; if (u > v) { const t = u; u = v; v = t; } t0 = Math.max(t0, u); t1 = Math.min(t1, v); }
      if (Math.abs(dz) < 1e-9) { if (az < r.z0 || az > r.z1) continue; }
      else { let u = (r.z0 - az) / dz, v = (r.z1 - az) / dz; if (u > v) { const t = u; u = v; v = t; } t0 = Math.max(t0, u); t1 = Math.min(t1, v); }
      if (t0 > t1) continue;
      if (eye > 2) { const h = BUILDINGS[b.type].h * 0.8; if (lerp(eye, 1, t0) > h && lerp(eye, 1, t1) > h) continue; }
      return false;
    }
    return true;
  }
  // Deckung: jeder Baum dicht an der Schussbahn senkt die Trefferchance; Feinde treffen über die Palisade hinweg schlechter
  function cover(ax, az, bx, bz, byFoe) {
    const S = Sim.S, dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz || 1, m = K.treeNear;
    const x0 = Math.min(ax, bx) - m, x1 = Math.max(ax, bx) + m, z0 = Math.min(az, bz) - m, z1 = Math.max(az, bz) + m;
    let k = 1;
    for (let i = 0; i < World.trees.length; i++) {
      const t = World.trees[i]; if (t.x < x0 || t.x > x1 || t.z < z0 || t.z > z1 || S.trees[i] !== undefined) continue;
      const u = ((t.x - ax) * dx + (t.z - az) * dz) / len2; if (u < 0 || u > 1) continue;
      if (dist2(ax, az, t.x, t.z) < 2.5) continue;   // am eigenen Baum vorbei lugt der Schütze
      if (dist2(ax + dx * u, az + dz * u, t.x, t.z) < m) k *= K.treeCover;
    }
    if (byFoe && X.wallCount()) { const d = Math.sqrt(len2), n = Math.ceil(d); for (let i = 1; i < n; i++) { const id = X.wallAt(ax + dx * i / n, az + dz * i / n); if (id) { const w = Sim.getB(id); k *= (w && Sim.prop(w, 'wcover')) || K.wallCover; break; } } }   // wcover: Deckung einer Ausbaustufe (Steinmauer mit Zinnen)
    return Math.max(K.coverMin, k);
  }

  // -------------------------------- Schaden --------------------------------
  function leaveTower(a) { if (a.onTower) { a.x = a.onTower[0]; a.z = a.onTower[1]; delete a.onTower; } }
  function hurtAgent(a, pts, cause) {
    const S = Sim.S; if (!a || !S.agents.includes(a) || isDown(a) || !(pts > 0)) return;
    a.hp = hpA(a) - pts / K.hpAgent * (isWehr(a) ? X.faktor('schaden') : 1);   // Landwehr
    Bus.emit('agent:hurt', a, cause);
    if (a.hp > 0) return;
    if (a.base === 'vroni' || a.base === 'sepp') {   // die beiden sterben nie: sie gehen zu Boden und erholen sich
      const back = isWehr(a) ? a.duty : null;
      if (back) a.duty = null; else X.endDuty(a, 'verwundet');   // als Wehrmann behält er Waffe und Posten für später (duty.back)
      leaveTower(a); X.freeAgent(a);
      a.hp = 0.02; a.asleep = false; a.anim = 'idle'; a.status = 'Liegt verwundet am Boden';
      a.duty = { k: 'down', t: K.downTime, back }; a.plan = [];
      Bus.emit('agent:down', a, cause); toast(`${a.name} ist verwundet zu Boden gegangen!`, 'warn');
      return;
    }
    const job = jobOf(a);   // die Stelle merken, bevor sie frei wird (drittes Argument von agent:dead)
    X.endDuty(a, 'tod'); leaveTower(a); X.freeAgent(a);   // Auftrag (das Gewehr geht zurück ins Lager), Stelle, Vormerkungen und – über a.home – das Bett werden frei
    S.agents.splice(S.agents.indexOf(a), 1); S.jobT = 0;
    Sim.addStat('kampf.gefallen', 1);
    Bus.emit('agent:dead', a, cause, job);
    toast(`${a.name} ist ${(K.foes[cause] && K.foes[cause].kills) || 'im Kampf gefallen'}.`, 'warn');
  }
  function hurtFoe(f, pts, by) {
    if (!alive(f) || !(pts > 0)) return;
    f.hp -= pts; if (by && by.id) f.ag = by.id;
    Bus.emit('foe:hurt', f);
    if (f.hp <= 0) { f.hp = 0; f.dead = true; }
  }
  const dropPlans = c => { for (const a of Sim.S.agents) if (a.plan.some(st => st.cow === c.id)) { a.plan = []; a.carry = null; } };
  function panic(c) {
    if (c.state !== 'panic') Bus.emit('cow:panic', c);
    c.state = 'panic'; c.t = 6; c.path = [[c.x, c.z]]; c.pi = 0; c.hold = null;
  }
  // Ein Rudel reißt höchstens so viele Kühe (Schwierigkeitsgrad: wolfKills), dann frisst es und zieht ab
  const killCap = p => Math.min(Sim.diff('wolfKills'), Math.max(1, Math.floor((p.n || 1) / 2)));
  function hurtCow(c, frac, f) {
    const S = Sim.S;
    c.hp = (c.hp === undefined ? 1 : c.hp) - frac;
    Bus.emit('cow:hurt', c);
    if (c.hp > 0) { if (c.state === 'graze' || c.state === 'wait' || c.state === 'panic') panic(c); return; }
    Sim.removeCow(c, 'gerissen');
    Sim.addStat('kampf.kuhGerissen', 1);
    Bus.emit('cow:dead', c, f ? f.kind : 'wolf');
    toast(`Die Wölfe haben ${c.name} gerissen!`, 'warn');
    if (!f) return;
    const p = S.kampf.packs[f.pack]; if (p) p.kills = (p.kills || 0) + 1;
    const sated = !!p && p.kills >= killCap(p);   // satt: das ganze Rudel lässt vom Vieh ab und sammelt sich am Riss
    for (const q of S.foes) if (alive(q) && q.state !== 'flee' && q.pack === f.pack && kindOf(q.kind) === KINDS.wolf && (q === f || sated || dist2(q.x, q.z, c.x, c.z) < 9)) {
      q.cow = null;
      if (q === f || dist2(q.x, q.z, c.x, c.z) < 9) { q.state = 'eat'; q.t = K.eatTime * (0.8 + Math.random() * 0.4); } else { q.kx = c.x; q.kz = c.z; }
    }
  }
  function releaseCow(c) {
    c.thief = null;
    if (c.next !== 'gone' && c.state !== 'gone') return;
    const p = X.pasturePoint(c); c.path = Sim.findPath(c.x, c.z, p[0], p[1]); c.pi = 0; c.state = 'path'; c.next = 'graze'; c.hurry = false;
  }
  const dropCow = f => { for (const c of Sim.S.cows) if (c.thief === f.id) releaseCow(c); };

  // ------------------------------ Aufbieten --------------------------------
  function meleeFor(a) {
    const b = a.job && Sim.getB(a.job);
    if (b && b.type === 'holzfaeller') return 'axt';
    if ((b && b.type === 'stall') || a.look === 'hirte') return 'gabel';
    return 'knueppel';
  }
  const eligible = a => !!a && !a.arriving && a.base !== 'vroni' && !isDown(a) && !isWehr(a);
  function muster(who) {
    const S = Sim.S; let n = 0;
    const list = who === 'all' ? S.agents.filter(a => eligible(a) && (!a.duty || isHiding(a))) : [Sim.getA(who)].filter(a => eligible(a) && (!a.duty || a.duty.k === 'turm' || isHiding(a)));
    for (const a of list) {
      const melee = meleeFor(a), was = jobOf(a);
      X.endDuty(a, 'wehr'); leaveTower(a); X.freeAgent(a);
      let arm = melee;
      if (hasArmory() && S.res.gewehr >= 1) { S.res.gewehr -= 1; arm = 'gewehr'; }
      a.asleep = false; a.plan = []; a.status = 'Hält Wache';
      a.duty = { k: 'wehr', mode: 'guard', x: a.x, z: a.z, foe: null, arm, melee, cd: 0, was };
      n++; Bus.emit('kampf:muster', a);
    }
    if (n) S.jobT = 0;
    return n;
  }
  function dismiss(who) {
    const S = Sim.S; let n = 0;
    const mine = a => isWehr(a) || (!!a && isDown(a) && !!a.duty.back);
    const list = who === 'all' ? S.agents.filter(mine) : [Sim.getA(who)].filter(mine);
    for (const a of list) {
      if (isDown(a)) {   // liegt verwundet am Boden: steht später als Zivilist wieder auf, nicht als Wehrmann
        giveBack(a.duty.back);
        a.duty.back = null; n++; Bus.emit('kampf:dismiss', a); continue;
      }
      X.endDuty(a, 'entlassen'); a.plan = []; a.anim = 'idle'; a.status = 'Ohne Arbeit';
      n++; Bus.emit('kampf:dismiss', a);
    }
    if (n) S.jobT = 0;
    return n;
  }
  // Aufräumen, wenn ein Auftrag dieses Moduls endet – auch durch andere Module (Krankheit, Abwanderung …, siehe X.endDuty):
  // das Gewehr geht zurück ins Lager, der Turmwächter steigt herunter
  const giveBack = d => { if (d && d.arm === 'gewehr') { d.arm = d.melee; Sim.S.res.gewehr = (Sim.S.res.gewehr || 0) + 1; } };
  X.DUTY_END.wehr = (a, d) => giveBack(d);
  X.DUTY_END.down = (a, d) => giveBack(d.back);
  X.DUTY_END.turm = a => leaveTower(a);
  X.DUTY_END.flucht = a => { a.asleep = false; };
  function order(ids, o) {
    const list = (Array.isArray(ids) ? ids : [ids]).map(id => Sim.getA(id)).filter(isWehr);
    if (!list.length || !o) return 0;
    if (o.attack !== undefined) {
      const f = getFoe(o.attack); if (!f) return 0;
      for (const a of list) { const d = a.duty; const neu = d.mode !== 'attack' || d.foe !== f.id; d.mode = 'attack'; d.foe = f.id; d.eagle = false; if (neu) { d.path = null; d.cd = Math.max(d.cd || 0, 0.4); } }   // derselbe Befehl noch einmal: Schlagpause und Weg bleiben, sonst käme bei Dauerklicken niemand zum Schlag
    } else if (o.move) {
      const cols = Math.ceil(Math.sqrt(list.length)), rows = Math.ceil(list.length / cols), s = 1.9;
      list.forEach((a, i) => { const d = a.duty; d.mode = 'move'; d.foe = null; d.eagle = false; d.path = null; d.x = o.move[0] + (i % cols - (cols - 1) / 2) * s; d.z = o.move[1] + (Math.floor(i / cols) - (rows - 1) / 2) * s; });
    } else if (o.eagle) {
      if (!eagleNow()) return 0;
      for (const a of list) { const d = a.duty; d.mode = 'attack'; d.foe = null; d.eagle = true; d.path = null; }
    } else if (o.hold) {
      for (const a of list) { const d = a.duty; d.mode = 'guard'; d.foe = null; d.eagle = false; d.path = null; d.x = a.x; d.z = a.z; }
    } else return 0;
    Bus.emit('kampf:order', list, o);
    return list.length;
  }

  // Der Sonderauftrag friert den normalen Ablauf ein ({ k: 'wehr' } kennt stepAgent nicht) – bewegt wird im Takt dieses Moduls.
  X.DUTIES.wehr = () => [{ k: 'wehr' }];
  X.DUTIES.down = () => [{ k: 'wehr' }];
  X.DUTIES.flucht = () => [{ k: 'wehr' }];
  X.DUTIES.turm = a => {
    const b = Sim.getB(a.duty.b);
    if (!b || a.job !== b.id || !Sim.usable(b)) { X.endDuty(a, 'turm'); return null; }
    if (a.onTower) return [X.wait(2)];
    const d = Sim.doorOf(b);
    return [X.go(d[0], d[1], 'Steigt auf den Wachturm'), X.act('turmAuf', { b: b.id })];
  };
  X.ACTIONS.turmAuf = (a, st) => { const b = Sim.getB(st.b); if (b && a.duty && a.duty.k === 'turm') { a.onTower = [a.x, a.z]; const k = b.worker === a.id ? 0 : 0.7; a.x = b.x + k; a.z = b.z - k; a.status = 'Hält Ausschau'; } };
  X.PLANNERS.wachturm = (a, b) => { const d = Sim.doorOf(b); return dist2(a.x, a.z, d[0], d[1]) > 2 ? [X.go(d[0], d[1], 'Geht zum Wachturm')] : [X.wait(1, 'Hält Ausschau')]; };

  const hitChance = (d, range) => lerp(0.9, 0.55, clamp(d / range, 0, 1));
  function nearestFoe(x, z, r, ok) {
    let best = null, bd = r;
    for (const f of Sim.S.foes) { if (!alive(f) || (ok && !ok(f))) continue; const d = dist2(f.x, f.z, x, z); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  function shoot(a, d, f, w, dist) {
    const S = Sim.S;
    if (!w.free) S.res.munition = Math.max(0, S.res.munition - 1);
    d.cd = w.cd;
    const hit = Math.random() < hitChance(dist, w.range) * cover(a.x, a.z, f.x, f.z) * (d.tired ? 1 - K.patrol.tiredAim * d.tired : 1) * X.faktor('treffer');   // müde Streifengänger treffen schlechter, geübte Schützen besser
    Bus.emit('kampf:shot', a, f, hit);
    if (hit) hurtFoe(f, w.dmg, a);
  }
  // ---- Adler (Hof-Modul): wer ein Gewehr führt, kann ihn herunterholen – hoch und schnell, im Sturzflug leichter zu treffen ----
  const eagleNow = () => (Sim.hof && Sim.hof.eagleState && Sim.hof.eagleState()) || null;
  const eagleNear = (a, e, r) => !!e && Math.hypot(e.x - a.x, e.z - a.z, e.h) <= (r || K.eagle.range);
  // free: der Schuss kostet keine Munition aus dem Vorrat (Jäger). Liefert 'down' | 'fled' | 'miss' | null (kein Adler in Reichweite)
  function shootEagle(a, free) {
    const S = Sim.S, e = eagleNow(); if (!e || !eagleNear(a, e, K.eagle.range * 1.2)) return null;
    if (!free) { if (S.res.munition < 1) return null; S.res.munition -= 1; }
    face(a, e.x, e.z);
    const hit = Math.random() < (e.st === 'dive' ? K.eagle.dive : K.eagle.circle);
    Bus.emit('kampf:shot', a, { x: e.x, z: e.z, y: e.y, eagle: true }, hit);
    if (!hit) { Sim.hof.scareEagle(a); Sim.addStat('kampf.adlerVerscheucht', 1); return 'miss'; }   // der Knall verscheucht ihn zumindest für dieses Mal
    return Sim.hof.hurtEagle(W.gewehr.dmg * (0.55 + Math.random() * 0.9), a);
  }
  // Jäger: schießt von sich aus, wenn der Adler in Reichweite kreist (eigenes Gewehr, keine Munition aus dem Vorrat)
  X.ACTIONS.adlerSchuss = a => { shootEagle(a, true); };
  function huntersVsEagle(S) {
    const e = eagleNow(); if (!e || !Sim.nahrung || !Sim.nahrung.hunters) return;
    for (const a of Sim.nahrung.hunters()) {
      if (a.duty || a.asleep || X.imHaus(a) || a.arriving || a.carry || S.t < (a.adlerT || 0) || !eagleNear(a, e)) continue;
      const st = a.plan[0]; if (st && st.k !== 'go' && st.k !== 'wait') continue;   // nicht mitten im Aufbrechen oder Anlegen
      if (S.game) for (const g of S.game) if (g.hold === a.id) g.hold = null;
      X.releaseHolds(a); a.adlerT = S.t + K.eagle.hunterCd;
      a.plan = [X.anim('aim', 1.4, 'Legt auf den Adler an', { fx: e.x, fz: e.z }), X.act('adlerSchuss')];
    }
  }
  function stepWehr(a, dt, S) {
    const d = a.duty; d.cd = Math.max(0, (d.cd || 0) - dt);
    const gun = d.arm === 'gewehr' && S.res.munition >= 1, mw = W[d.melee] || W.knueppel;
    if (d.mode === 'move') {
      a.anim = 'walk'; a.status = 'Rückt vor';
      if (moveTo(a, d, d.x, d.z, K.runSpeed, dt)) { d.mode = 'guard'; d.path = null; a.anim = 'idle'; }
      return;
    }
    let f = null;
    if (d.mode === 'attack' && d.eagle) {   // Befehl: auf den Adler
      const e = gun && eagleNow();
      if (!e) { d.mode = 'guard'; d.eagle = false; d.x = a.x; d.z = a.z; d.path = null; }
      else if (!eagleNear(a, e)) { moveTo(a, d, e.x, e.z, K.runSpeed, dt); a.anim = 'walk'; a.status = 'Läuft dem Adler nach'; return; }
      else { face(a, e.x, e.z); a.anim = 'aim'; a.status = 'Schießt auf den Adler'; if (d.cd <= 0) { d.cd = K.eagle.cd; shootEagle(a); } return; }
    }
    if (d.mode === 'attack') { f = getFoe(d.foe); if (!f) { d.mode = 'guard'; d.foe = null; d.x = a.x; d.z = a.z; d.path = null; } }
    if (!f) {
      // Wachmodus: selbst verteidigen und Feinde in der Nähe angreifen (Nahkämpfer laufen Fliehenden nicht nach)
      f = d.auto && getFoe(d.auto);
      const r = gun ? W.gewehr.range : K.guardRadius;
      if (f && (dist2(f.x, f.z, a.x, a.z) > r + 3 || dist2(f.x, f.z, d.x, d.z) > K.leash + r)) f = null;
      if (!f && S.foes.length && !(d.scout && !nearestFoe(a.x, a.z, 5))) {   // Späher (Streife) greifen nur an, wenn ihnen ein Feind auf den Leib rückt
        const ok = q => gun || ((q.state !== 'flee' || dist2(q.x, q.z, a.x, a.z) < 4) && dist2(q.x, q.z, d.x, d.z) < K.leash);
        f = (gun && nearestFoe(a.x, a.z, r, q => sight(a.x, a.z, q.x, q.z))) || nearestFoe(a.x, a.z, r, ok);   // Schützen nehmen zuerst, wen sie sehen
      }
      if (f && d.auto !== f.id) d.cd = Math.max(d.cd, 0.5);
      d.auto = f ? f.id : null;
    }
    if (f) {
      const dist = dist2(a.x, a.z, f.x, f.z), name = akk(defOf(f.kind)), ranged = gun && dist > mw.range;
      const w = ranged ? W.gewehr : mw, clear = !ranged || dist > w.range || sight(a.x, a.z, f.x, f.z);
      if (dist <= w.range && clear) {
        face(a, f.x, f.z);
        if (ranged) { a.anim = 'aim'; a.status = `Schießt auf ${name}`; if (d.cd <= 0) shoot(a, d, f, w, dist); }
        else { a.anim = 'chop'; a.status = `Kämpft gegen ${name}`; if (d.cd <= 0) { d.cd = w.cd; Bus.emit('kampf:hit', a, f); hurtFoe(f, w.dmg, a); } }
      } else if (d.mode === 'attack' || !gun) { moveTo(a, d, f.x, f.z, K.runSpeed, dt); a.anim = 'walk'; a.status = clear ? 'Greift an' : 'Sucht freie Schussbahn'; }
      else if (!clear && dist2(a.x, a.z, d.x, d.z) < K.leash) { moveTo(a, d, f.x, f.z, K.runSpeed, dt); a.anim = 'walk'; a.status = 'Sucht freie Schussbahn'; }   // Sicht verdeckt: vorrücken, bis die Bahn frei ist
      else { face(a, f.x, f.z); a.anim = 'aim'; a.status = clear ? 'Legt an' : 'Hat kein freies Schussfeld'; }
      return;
    }
    if (gun) { const e = eagleNow(); if (eagleNear(a, e)) { face(a, e.x, e.z); a.anim = 'aim'; a.status = 'Schießt auf den Adler'; if (d.cd <= 0) { d.cd = K.eagle.cd; shootEagle(a); } return; } }   // kein Feind am Boden: der Adler
    if (dist2(a.x, a.z, d.x, d.z) > 1.2) { moveTo(a, d, d.x, d.z, BALANCE.walkSpeed * (d.tired ? 1 - K.patrol.tiredSlow * d.tired : 1), dt); a.anim = 'walk'; a.status = 'Kehrt auf den Posten zurück'; }
    else { a.anim = 'idle'; a.status = d.arm === 'gewehr' && !gun ? 'Hält Wache (keine Munition!)' : 'Hält Wache'; d.path = null; }
  }
  const REACH = {};   // Waffen des Turms mit der Reichweite einer Ausbaustufe (je Waffe und Faktor einmal angelegt)
  function stepTurm(a, dt, S) {
    const d = a.duty, b = Sim.getB(d.b);
    if (!b || a.job !== b.id || !Sim.usable(b)) { X.endDuty(a, 'turm'); a.plan = []; return; }
    d.cd = Math.max(0, (d.cd || 0) - dt);
    const w0 = S.res.munition >= 1 ? W.turm : W.steine, reach = (b.lvl && Sim.prop(b, 'reach')) || 1, eye = (b.lvl && Sim.prop(b, 'eye')) || K.towerEye;   // höhere Türme schießen weiter
    const w = reach === 1 ? w0 : (REACH[w0.name + reach] || (REACH[w0.name + reach] = Object.assign({}, w0, { range: w0.range * reach })));
    const f = S.foes.length ? nearestFoe(a.x, a.z, w.range, q => sight(a.x, a.z, q.x, q.z, eye, b.id)) : null;   // von oben über niedrige Dächer hinweg
    if (!f) {
      const e = !w.free && eagleNow();
      if (eagleNear(a, e, K.eagle.range * 1.15)) { face(a, e.x, e.z); a.anim = 'aim'; a.status = 'Schießt vom Turm auf den Adler'; if (d.cd <= 0) { d.cd = K.eagle.cd; shootEagle(a); } }
      else a.status = 'Hält Ausschau';
      return;
    }
    face(a, f.x, f.z); a.anim = 'aim'; a.status = w.free ? 'Wirft Steine vom Turm' : 'Schießt vom Turm';
    if (d.cd <= 0) shoot(a, d, f, w, dist2(a.x, a.z, f.x, f.z) * 0.8);
  }

  // ------------------------------ Zivilisten -------------------------------
  // Wer weder aufgeboten noch sonst im Sonderauftrag ist, flieht vor nahen Feinden ins nächste Haus und wartet dort ab.
  const scary = f => alive(f) && f.state !== 'flee' && f.state !== 'come' && !!defOf(f.kind).scares;
  const isRefuge = b => { const d = BUILDINGS[b.type]; return !d.open && !b.host && !d.wall && !d.gate && b.type !== 'wachturm' && b.prog >= 1 && Sim.hpOf(b) > 0.2 && Math.min(d.size[0], d.size[1]) >= 5; };
  function refuge(a, f) {
    let best = null, bd = 1e9;
    for (const b of Sim.S.buildings) {
      if (!isRefuge(b)) continue;
      const p = Sim.doorOf(b); let d = dist2(a.x, a.z, p[0], p[1]);
      if (b.id === a.home) d *= 0.7;                                   // lieber nach Hause
      if (f && dist2(f.x, f.z, p[0], p[1]) < d) d += 30;               // nicht dem Feind in die Arme laufen
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  function startFlight(a, f) {
    const b = refuge(a, f); if (!b) return false;
    X.releaseHolds(a); a.carry = null; a.plan = []; a.asleep = false;
    a.duty = { k: 'flucht', b: b.id, t: K.civil.calm, cd: 0, in: false };
    Bus.emit('kampf:hide', a);
    return true;
  }
  function endFlight(a) {
    a.duty = null; a.asleep = false; a.plan = []; a.anim = 'idle'; a.status = 'Wagt sich wieder hervor';
    Bus.emit('kampf:safe', a);
  }
  function stepFlucht(a, dt, S) {
    const d = a.duty, C = K.civil;
    d.cd = Math.max(0, (d.cd || 0) - dt);
    const f = S.foes.length ? nearestFoe(a.x, a.z, C.radius * 1.5, scary) : null;
    if (f) d.t = C.calm; else d.t -= dt;
    if (d.t <= 0) { endFlight(a); return; }
    let b = Sim.getB(d.b);
    if (!b || !isRefuge(b)) { b = refuge(a, f); if (!b) { endFlight(a); return; } d.b = b.id; d.in = false; d.path = null; a.asleep = false; }
    if (d.in) { a.asleep = true; a.anim = 'idle'; a.status = 'Versteckt sich'; return; }
    const p = Sim.doorOf(b), far = dist2(a.x, a.z, p[0], p[1]);
    if (f && far > C.stand && dist2(a.x, a.z, f.x, f.z) < C.range) {   // gestellt: wehrt sich mit bloßen Händen
      face(a, f.x, f.z); a.anim = 'chop'; a.status = 'Wehrt sich verzweifelt';
      if (d.cd <= 0) { d.cd = C.cd; Bus.emit('kampf:hit', a, f); hurtFoe(f, C.dmg, a); }
      return;
    }
    a.anim = 'walk'; a.status = 'Flieht ins Haus';
    if (far < 1.3 || moveTo(a, d, p[0], p[1], K.runSpeed, dt)) { d.in = true; d.path = null; a.asleep = true; a.anim = 'idle'; a.status = 'Versteckt sich'; }
  }

  // -------------------------------- Feinde ---------------------------------
  function spawn(kind, n, opt) {
    const S = Sim.S, def = K.foes[kind], kd = kindOf(kind); opt = opt || {};
    if (!def || !(n > 0)) return [];
    if (opt.warn > 0) { S.kampf.pending = { kind, n, t: opt.warn, from: opt.from || null, x: opt.x, z: opt.z, goal: opt.goal || null, res: opt.res || null }; announce(kind, opt.warn); return []; }
    const via = opt.from || (def.via === 'any' ? (Math.random() < 0.5 ? 'pfad' : 'wald') : def.via || 'wald');
    const here = opt.x !== undefined, pack = S.kampf.packId++, out = [];
    const base = here ? [opt.x, opt.z] : edgePoint(Math.random() * TAU);
    const home = here ? edgePoint(Math.atan2(opt.x, opt.z)) : base;
    for (let i = 0; i < n; i++) {
      const f = { id: S.nextId++, kind, x: 0, z: 0, hd: 0, hp: def.hp, max: def.hp, state: 'main', anim: 'idle', cd: 1 + Math.random(), pack, via, hx: home[0], hz: home[1], pi: 0, ox: (i % 3 - 1) * 1.2 };
      if (!here && via === 'pfad') {
        f.x = Terrain.pathX(X.VALLEY.z) + (i % 2 ? 0.9 : -0.9); f.z = X.VALLEY.z + Math.floor(i / 2) * 2.4; f.hd = Math.PI;
        f.state = 'come'; f.in = trailUp(i % 2 ? 0.9 : -0.9);
      } else {
        const a = Math.random() * TAU, r = i ? 1.5 + Math.random() * 3 : 0;
        f.x = base[0] + Math.sin(a) * r; f.z = base[1] + Math.cos(a) * r;
        if (X.blocked(f.x, f.z)) { f.x = base[0]; f.z = base[1]; }
        f.hd = Math.atan2(-f.x, -f.z);
      }
      if (kd.init) kd.init(f, i, opt, out);
      S.foes.push(f); out.push(f); Bus.emit('foe:add', f);
    }
    S.kampf.packs[pack] = { kind, n, lost: 0, t: 0 };
    Sim.addStat('kampf.ueberfaelle', 1);
    Bus.emit('raid:start', kind, n, out);
    if (!opt.quiet) toast((def.text && def.text.start) || `${def.name}: Gefahr auf der Alm!`, 'warn');
    towerAlert(kind);
    return out;
  }
  function announce(kind, lead) {
    const def = defOf(kind);
    toast((towerManned() ? 'Der Turmwächter schlägt Alarm: ' : '') + ((def.text && def.text.warn) || `${(def.plural || [def.name, def.name])[1]} nähern sich der Alm!`), 'warn');
    Bus.emit('raid:warn', kind, lead);
    towerAlert(kind);
  }
  function attacker(f, r) {
    if (!f.ag) return null;
    const a = Sim.getA(f.ag);
    if (!a) { f.ag = null; return null; }
    return canTarget(a) && dist2(a.x, a.z, f.x, f.z) <= r ? a : null;
  }
  function fight(f, a, dt, def, moveAnim) {
    const d = dist2(f.x, f.z, a.x, a.z), g = f.gun && def.gun;
    if (g && d <= g.range && d > 3 && sight(f.x, f.z, a.x, a.z)) {   // kein Schuss durch ein Haus: sonst rückt der Schütze vor
      face(f, a.x, a.z); f.anim = 'aim';
      if (f.cd <= 0) { f.cd = g.cd; const hit = Math.random() < g.hit * cover(f.x, f.z, a.x, a.z, true); Bus.emit('kampf:shot', f, a, hit); if (hit) hurtAgent(a, g.dmg, f.kind); }
    } else if (d > def.range) { foeTo(f, a.x, a.z, def.speed, dt); f.anim = moveAnim; if (f.stuck && def.wall === 'break') breach(f, a.x, a.z, dt, def); }
    else {
      face(f, a.x, a.z); f.anim = def.beast ? 'bite' : 'chop';
      if (f.cd <= 0) { f.cd = def.cd; Bus.emit('kampf:hit', f, a); hurtAgent(a, def.dmg, f.kind); }
    }
  }
  // Wie lange ein einzelner Feind für ein Wandstück braucht (Sekunden): Zustand, Hiebe, Zähigkeit der Ausbaustufe
  const breachTime = w => Sim.hpOf(w) / (K.wallDmg * (Sim.prop(w, 'tough') || 1)) * K.buildCd;
  // Schwächere Stelle im Umkreis K.weakSeek um das Wandstück w, die der Feind zu Fuß erreicht und die sich samt Weg deutlich schneller
  // einschlagen lässt (K.weakGain). Liefert { w, x, z } (Standplatz vor dem Stück) oder null. Nur gefragt, wenn w gemauert ist.
  function weakSpot(f, w, def) {
    const base = breachTime(w), C = X.CELL, cand = [];
    for (const q of Sim.S.buildings) {
      if (q === w || q.prog < 1 || !isBar(q)) continue;
      const d = dist2(q.x, q.z, w.x, w.z); if (d > K.weakSeek) continue;
      const t = breachTime(q) + dist2(q.x, q.z, f.x, f.z) / def.speed; if (t < base * K.weakGain) cand.push([t, q]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    for (const [, q] of cand.slice(0, 4)) for (const [dx, dz] of [[C, 0], [-C, 0], [0, C], [0, -C]].sort((a, b) => dist2(q.x + a[0], q.z + a[1], f.x, f.z) - dist2(q.x + b[0], q.z + b[1], f.x, f.z))) {
      const x = q.x + dx, z = q.z + dz; if (X.blockedFoe(x, z)) continue;
      if (dist2(x, z, f.x, f.z) < 1 || X.pathFoe(f.x, f.z, x, z)) return { w: q, x, z };
    }
    return null;
  }
  // Durchbruch: das erste Wandstück auf dem Weg zum Ziel suchen und einschlagen. Liefert true, solange der Feind damit beschäftigt ist.
  function breach(f, tx, tz, dt, def) {
    let w = f.wall && Sim.getB(f.wall);
    if (!w) {
      f.wall = null;
      const p = X.pathOpen(f.x, f.z, tx, tz); if (!p) return false;
      let px = f.x, pz = f.z, sx = f.x, sz = f.z, id = 0;
      for (let k = 0; k < p.length && !id; k++) {
        const q = p[k], n = Math.max(1, Math.ceil(dist2(px, pz, q[0], q[1]) / 0.7));
        for (let i = 1; i <= n; i++) { const x = lerp(px, q[0], i / n), z = lerp(pz, q[1], i / n); id = X.wallAt(x, z); if (id) break; sx = x; sz = z; }
        px = q[0]; pz = q[1];
      }
      w = id && Sim.getB(id); if (!w) return false;
      // Vor einer Mauer aus Stein sieht sich der Feind nach einer schwächeren Stelle um (Holzstück, Tor, schon angeschlagenes Stück)
      if (Sim.prop(w, 'tough') < 1) { const alt = weakSpot(f, w, def); if (alt) { w = alt.w; sx = alt.x; sz = alt.z; } }
      f.wall = w.id; f.wx = sx; f.wz = sz; f.path = null;
    }
    if (dist2(f.x, f.z, w.x, w.z) > 2.6 && dist2(f.x, f.z, f.wx, f.wz) > 0.8) {
      foeTo(f, f.wx, f.wz, def.speed, dt); f.anim = 'walk';
      if (f.stuck) { f.wall = null; f.path = null; return false; }
      return true;
    }
    face(f, w.x, w.z); f.anim = 'chop';
    if (f.cd <= 0) { f.cd = K.buildCd; Bus.emit('kampf:hit', f, w); Sim.damage(w.id, K.wallDmg, f.kind); if (!Sim.getB(w.id)) { f.wall = null; f.path = null; } }
    return true;
  }
  function takeLoot(f, S, plunder, at) {
    const loot = [];
    if (plunder) { const n = Math.floor(S.res.taler * K.plunder); if (n > 0) { S.res.taler -= n; loot.push({ res: 'taler', n }); } }
    const goods = Object.keys(BALANCE.prices).filter(k => k !== 'milch' && S.res[k] >= 1).sort((a, b) => BALANCE.prices[b] - BALANCE.prices[a]);
    if (goods.length) { const k = f.res && goods.includes(f.res) ? f.res : goods[0], n = Math.min(Math.floor(S.res[k]), plunder ? 10 : 3 + Math.floor(Math.random() * 4)); S.res[k] -= n; loot.push({ res: k, n }); }
    else if (!plunder) { const n = Math.min(Math.floor(S.res.taler), 8 + Math.floor(Math.random() * 10)); if (n > 0) { S.res.taler -= n; loot.push({ res: 'taler', n }); } }
    if (!loot.length) return;
    f.loot = (f.loot || []).concat(loot);
    Bus.emit('kampf:loot', f, loot);
    const where = at ? Sim.prop(at, 'name') : 'Almhaus';
    toast(`${plunder ? 'Die Söldner plündern: ' + where : 'Ein Dieb hat das Lager bestohlen (' + where + ')'} – ${loot.map(l => `${l.n} ${RES[l.res].name}`).join(', ')}. Stell ihn, bevor er entkommt!`, 'warn');
  }
  const cowOk = c => c.state !== 'inStall' && c.state !== 'gone' && !nearFire(c.x, c.z);

  // Lockziel eines Wolfs: Aas, wenn es näher liegt als das nächste Vieh; kleine Beute (Hühner) nur, wenn kein Vieh zu holen ist
  function lureFor(f, cowDist) {
    let best = null, bd = K.lureRange;
    for (const l of lureList) {
      if (l.kind !== 'aas' && cowDist < 1e8) continue;
      const d = dist2(l.x, l.z, f.x, f.z); if (d >= bd || (l.kind === 'aas' && d >= cowDist) || nearFire(l.x, l.z)) continue;
      bd = d; best = l;
    }
    return best;
  }
  function stepWolf(f, dt, S, def, pack) {
    const sated = (pack.kills || 0) >= killCap(pack) || !!pack.fed;
    if (f.state === 'eat') { f.anim = 'bite'; f.t -= dt; if (f.t <= 0 || attacker(f, 9)) { f.state = 'main'; if (f.t <= 0 && sated) pack.flee = true; } return; }
    if (f.blockT > 0) f.blockT -= dt;   // hinter der Palisade ist nichts zu holen: eine Weile ums Gehöft streichen
    let a = attacker(f, 9);
    if (a && nearFire(a.x, a.z)) a = null;
    if (!a && !(f.blockT > 0)) {
      let c = !sated && f.cow && S.cows.find(q => q.id === f.cow);
      if (c && !cowOk(c)) c = null;
      if (!c && !sated) { let bd = 1e9; for (const q of S.cows) if (cowOk(q)) { const d = dist2(q.x, q.z, f.x, f.z); if (d < bd) { bd = d; c = q; } } }
      f.cow = c ? c.id : null;
      const l = lureList.length && (!sated || pack.fed) ? lureFor(f, c ? dist2(c.x, c.z, f.x, f.z) : 1e9) : null;
      if (l && (l.kind === 'aas' || !pack.fed)) {
        f.cow = null;
        if (dist2(l.x, l.z, f.x, f.z) > def.range) { foeTo(f, l.x, l.z, def.speed, dt); f.anim = 'run'; if (f.stuck) { f.blockT = 8; f.anim = 'idle'; } }
        else {
          face(f, l.x, l.z); f.anim = 'bite';
          if (l.kind === 'aas') { if (l.take) l.take(f); f.state = 'eat'; f.t = K.eatTime * (0.8 + Math.random() * 0.4); pack.fed = true; }   // am Aas frisst sich das Rudel satt
          else if (f.cd <= 0) { f.cd = def.cd; if (!l.take || l.take(f)) { Bus.emit('kampf:hit', f, l); f.state = 'eat'; f.t = K.henEat; pack.small = (pack.small || 0) + 1; if (pack.small >= pack.n) pack.fed = true; } }
        }
        return;
      }
      if (c) {
        if (dist2(c.x, c.z, f.x, f.z) > def.range) { foeTo(f, c.x, c.z, def.speed, dt); f.anim = 'run'; if (f.stuck) { f.cow = null; f.blockT = 8; f.anim = 'idle'; } }
        else { face(f, c.x, c.z); f.anim = 'bite'; if (f.cd <= 0) { f.cd = def.cd; Bus.emit('kampf:hit', f, c); hurtCow(c, K.cowBite * Sim.diff('wolves'), f); } }
        return;
      }
      if (sated && f.kx !== undefined) {   // satt: zum Riss des Rudels laufen und mitfressen
        if (dist2(f.x, f.z, f.kx, f.kz) > 2.5) { foeTo(f, f.kx, f.kz, def.speed, dt); f.anim = 'run'; if (!f.stuck) return; }
        else { f.state = 'eat'; f.t = K.eatTime * 0.6; return; }
      }
      a = nearestAgent(f.x, f.z, 14, q => !nearFire(q.x, q.z));
    }
    if (a) { fight(f, a, dt, def, 'run'); if (f.stuck) { f.blockT = 8; f.ag = null; f.anim = 'idle'; } return; }
    // nichts zu holen: ums Gehöft streichen
    f.wt = (f.wt || 0) - dt;
    if (!f.wp || f.wt <= 0 || dist2(f.x, f.z, f.wp[0], f.wp[1]) < 2) {
      const c = X.nearestB('stall', f.x, f.z) || X.nearestB('almhaus', f.x, f.z) || { x: 0, z: 0 };
      f.wp = [f.x, f.z]; f.wt = 5 + Math.random() * 6;
      for (let i = 0; i < 8; i++) { const an = Math.random() * TAU, r = 20 + Math.random() * 22, x = c.x + Math.sin(an) * r, z = c.z + Math.cos(an) * r; if (Terrain.inPlay(x, z) && !X.blocked(x, z) && !nearFire(x, z)) { f.wp = [x, z]; break; } }
    }
    f.anim = foeTo(f, f.wp[0], f.wp[1], def.speed * 0.45, dt) ? 'idle' : 'walk';
    if (f.stuck) { f.wt = 0; f.anim = 'idle'; }
  }
  function stepDieb(f, dt, S, def) {
    if (f.state === 'drive') {
      const c = S.cows.find(q => q.id === f.cow);
      if (!c || c.thief !== f.id || c.next !== 'gone') { f.cow = null; f.state = 'flee'; f.out = null; return; }
      const bx = c.x - Math.sin(c.hd) * 1.9, bz = c.z - Math.cos(c.hd) * 1.9;
      if (dist2(f.x, f.z, bx, bz) > 0.7) { foeTo(f, bx, bz, def.speed, dt); f.anim = 'walk'; } else { f.anim = 'idle'; face(f, c.x, c.z); }
      return;
    }
    if (f.state === 'loot') { f.anim = 'gather'; f.t -= dt; if (f.t <= 0) { takeLoot(f, S, false, depotOf(f)); f.state = 'flee'; f.out = null; } return; }
    if (!f.goal) {
      let c = null, bd = 1e9;
      if (f.want !== 'loot') for (const q of S.cows) if (q.state !== 'inStall' && q.state !== 'gone' && !q.thief) { const d = dist2(q.x, q.z, f.x, f.z); if (d < bd) { bd = d; c = q; } }
      if (c) { f.goal = 'cow'; f.cow = c.id; }
      else if (depotOf(f) && !f.loot && !f.noLoot) { f.goal = 'loot'; f.want = 'loot'; }
      else { f.state = 'flee'; f.out = null; return; }
    }
    if (f.goal === 'cow') {
      const c = S.cows.find(q => q.id === f.cow);
      if (!c || c.state === 'inStall' || c.state === 'gone' || (c.thief && c.thief !== f.id)) { f.goal = null; f.cow = null; f.want = f.tried ? 'loot' : f.want; f.tried = true; return; }
      if (dist2(c.x, c.z, f.x, f.z) > 2.3) {
        foeTo(f, c.x, c.z, def.speed, dt); f.anim = 'walk';
        if (f.stuck) { f.goal = null; f.cow = null; f.want = 'loot'; f.path = null; }   // keine Lücke in der Palisade: dann eben das Almhaus
        return;
      }
      dropPlans(c); c.thief = f.id; c.hold = null; c.moving = false;
      c.path = exitPath({ x: c.x, z: c.z, via: f.via, hx: f.hx, hz: f.hz }); c.pi = 0; c.state = 'path'; c.next = 'gone'; c.hurry = false;
      f.state = 'drive'; f.path = null;
      toast(`Ein Viehdieb treibt ${c.name} davon!`, 'warn');
      return;
    }
    const alm = depotOf(f);
    if (!alm) { f.state = 'flee'; f.out = null; return; }
    const d = Sim.doorOf(alm);
    if (dist2(f.x, f.z, d[0] + f.ox, d[1]) > 1.6) { foeTo(f, d[0] + f.ox, d[1], def.speed, dt); f.anim = 'walk'; if (f.stuck) { f.noLoot = true; f.goal = null; f.state = 'flee'; f.out = null; } }
    else { f.state = 'loot'; f.t = K.lootTime; face(f, alm.x, alm.z); }
  }
  // Feind geht auf einen Punkt zu: 'da' | 'weg' (unterwegs oder am Durchbrechen) | 'nein' (nicht zu erreichen)
  function approach(f, x, z, r, dt, def) {
    if (dist2(f.x, f.z, x, z) <= r) return 'da';
    foeTo(f, x, z, def.speed, dt); f.anim = 'walk';
    if (!f.stuck) return 'weg';
    return def.wall === 'break' && breach(f, x, z, dt, def) ? 'weg' : 'nein';
  }
  function stepSoeldner(f, dt, S, def, pack) {
    pack.on = true;
    const a = attacker(f, 32) || nearestAgent(f.x, f.z, def.aggro || 8);
    if (a) { fight(f, a, dt, def, 'walk'); return; }
    if (f.state === 'loot') { f.anim = 'gather'; f.t -= dt; if (f.t <= 0) { takeLoot(f, S, true, depotOf(f)); f.state = 'main'; f.role = null; } return; }
    if (f.role === 'plunder') {
      const alm = depotOf(f);
      if (alm) {
        const d = Sim.doorOf(alm), r = approach(f, d[0], d[1], 1.6, dt, def);
        if (r === 'da') { f.state = 'loot'; f.t = K.lootTime; face(f, alm.x, alm.z); }
        if (r !== 'nein') return;
      }
      f.role = null;
    }
    let b = f.b && Sim.getB(f.b);
    if (b && (b.host || Sim.hpOf(b) <= K.razeTo)) b = null;   // Einbauten sind kein eigenes Ziel – der Schaden am Haus trifft sie mit
    if (!b) {
      let bd = 1e9;
      for (const q of S.buildings) { const qd = BUILDINGS[q.type]; if (q.prog < 1 || q.host || qd.open || qd.wall || qd.gate || q.id === f.noB || Sim.hpOf(q) <= K.razeTo) continue; const dd = dist2(q.x, q.z, f.x, f.z); if (dd < bd) { bd = dd; b = q; } }
      f.b = b ? b.id : null; f.fire = !!b && Math.random() < K.igniteChance;
    }
    if (!b) { const q = nearestAgent(f.x, f.z, 400); if (q) fight(f, q, dt, def, 'walk'); else pack.flee = true; return; }
    const d = Sim.doorOf(b), r = approach(f, d[0] + f.ox, d[1], 2, dt, def);
    if (r === 'nein') { f.noB = b.id; f.b = null; return; }
    if (r !== 'da') return;
    face(f, b.x, b.z); f.anim = 'chop';
    if (f.fire) { f.fire = false; Bus.emit('kampf:brand', f, b); if (Sim.events && Sim.events.ignite) Sim.events.ignite(b.id); }
    if (f.cd <= 0) { f.cd = K.buildCd; Bus.emit('kampf:hit', f, b); Sim.damage(b.id, K.buildDmg, f.kind); }
  }
  // Eingebaute Verhalten. size(S) = Größe eines zufälligen Trupps, init(f, i, opt, bisherige) = Rollen verteilen, pack(p, dt, nacht) = wann der Trupp abzieht
  KINDS.wolf = {
    step: stepWolf,
    size: S => 2 + Math.floor(Math.random() * 2) + Math.min(2, Math.floor(S.cows.length / 6)),
    pack(p, dt, night) {
      if (night) p.night = true; else if (p.night || p.t > K.wolfStay) p.flee = true;
      if (p.lost >= Math.ceil(p.n / 2)) p.flee = true;
      if ((p.kills || 0) >= killCap(p) || p.fed) { p.sat = (p.sat || 0) + dt; if (p.sat > K.eatTime * 1.5) p.flee = true; }   // satt: spätestens jetzt zieht das Rudel ab
    },
  };
  KINDS.dieb = {
    step: stepDieb,
    size: () => 1 + Math.floor(Math.random() * 3),
    // Schwierigkeitsgrad: höchstens thiefCows Diebe eines Trupps gehen aufs Vieh, die übrigen aufs Almhaus
    init(f, i, opt, others) { if (opt.res) f.res = opt.res; f.want = opt.goal || (i % 2 || others.filter(q => q.want === 'cow').length >= Sim.diff('thiefCows') ? 'loot' : 'cow'); },
    pack(p) { if (p.t > 300) p.flee = true; },
  };
  KINDS.soeldner = {
    step: stepSoeldner,
    size: S => clamp(3 + Math.floor(S.agents.length / 5), 3, 8),
    init(f, i) { if (defOf(f.kind).gun) f.gun = i % 3 === 2; if (i === 0) f.role = 'plunder'; },
    pack(p, dt) { if (p.on) p.rt = (p.rt || 0) + dt; if (p.rt > K.raidTime || p.lost >= Math.ceil(p.n * 0.6)) p.flee = true; },
  };
  function stepFoe(f, dt, S) {
    const def = defOf(f.kind), kd = kindOf(f.kind), pack = S.kampf.packs[f.pack] || {};
    f.cd = Math.max(0, (f.cd || 0) - dt);
    if (f.state === 'come') {
      f.anim = 'walk';
      let stop = !f.in || f.hp < f.max;
      if (!stop && X.wallCount()) { const p = f.in[f.pi]; if (p) { const d = dist2(f.x, f.z, p[0], p[1]) || 1, s = Math.min(1.8, d); stop = !!X.wallAt(f.x + (p[0] - f.x) / d * s, f.z + (p[1] - f.z) / d * s); } }   // der Saumpfad ist verbaut (nur echte Wandstücke und Tore – der Talboden vor dem Wegegitter zählt nicht)
      if (stop || X.follow(f, f.in, def.speed * 1.15, dt, 1, true)) { f.state = 'main'; f.in = null; f.path = null; f.pi = 0; }
      else return;
    }
    if (f.state !== 'flee') {
      let flee = !!pack.flee || (def.flee && f.hp < f.max * def.flee);
      if (def.shy && !flee) flee = f.hp < f.max || Sim.S.agents.some(a => isWehr(a) && dist2(a.x, a.z, f.x, f.z) < K.scare);
      if (flee) { dropCow(f); f.state = 'flee'; f.out = null; f.cow = null; f.wall = null; }
    }
    if (f.state === 'flee') {
      if (!f.out) { f.out = exitPath(f); f.pi = 0; }
      f.anim = def.beast ? 'run' : 'walk';
      if (X.follow(f, f.out, def.speed * (def.fleeK || 1), dt, 1, true)) f.gone = true;
      return;
    }
    if (f.wall) {   // mitten im Durchbruch: weiterhacken, solange niemand dem Feind zu Leibe rückt
      if (!attacker(f, 5) && !nearestAgent(f.x, f.z, 3) && breach(f, f.x, f.z, dt, def)) { f.state = 'wall'; return; }
      f.wall = null; f.path = null;
    }
    if (f.state === 'wall') f.state = 'main';
    kd.step(f, dt, S, def, pack);
    if (def.fearsFire) {
      const fb = nearFire(f.x, f.z);   // Wölfe scheuen das Feuer: am Rand des Lichtkreises entlangdrücken
      if (fb) {
        const dx = f.x - fb.x, dz = f.z - fb.z, d = Math.hypot(dx, dz) || 1, push = Math.min(K.fireRadius - d, 9 * dt);
        f.side = f.side || (Math.random() < 0.5 ? -1 : 1);
        const nx = f.x + dx / d * push - dz / d * f.side * def.speed * 0.8 * dt, nz = f.z + dz / d * push + dx / d * f.side * def.speed * 0.8 * dt;
        if (!X.wallCount() || !X.blockedFoe(nx, nz)) { f.x = nx; f.z = nz; }
        f.path = null; f.anim = 'run';
      }
    }
  }

  // Kämpfer stehen nicht ineinander: sanft auseinanderschieben (nie in Gebäude hinein, Feinde nie durch Wand und Tor)
  function spread(list, r, blocked) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]; let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d < 0.01) { const an = (i * 2.4 + j) % TAU; dx = Math.sin(an); dz = Math.cos(an); } else { dx /= d; dz /= d; }
      const p = (r - d) * 0.25;
      if (!blocked(a.x - dx * p, a.z - dz * p)) { a.x -= dx * p; a.z -= dz * p; }
      if (!blocked(b.x + dx * p, b.z + dz * p)) { b.x += dx * p; b.z += dz * p; }
    }
  }

  // ------------------------------- Palisade --------------------------------
  const isBar = b => { const d = BUILDINGS[b.type]; return !!(d && (d.wall || d.gate)); };
  // Schräge Nachbarn, zwischen denen sonst ein Spalt klaffte: Für die Wege ist die Ecke dicht (niemand geht schräg durch), also schließt die Ansicht sie auch
  function wallCorners(b) {
    const C = X.CELL, nb = (dx, dz) => { const id = X.wallAt(b.x + dx * C, b.z + dz * C); return !!id && id !== b.id; };
    return [[1, 1], [1, -1], [-1, 1], [-1, -1]].filter(d => nb(d[0], d[1]) && !nb(d[0], 0) && !nb(0, d[1]));
  }
  // Lückenlose Linie von Rasterpunkt zu Rasterpunkt (Nachbarn teilen immer eine Kante – keine diagonalen Schlupflöcher)
  function wallLine(x0, z0, x1, z1) {
    const C = X.CELL; let x = X.snap(x0), z = X.snap(z0); const ex = X.snap(x1), ez = X.snap(z1);
    const dx = Math.round(Math.abs(ex - x) / C), dz = Math.round(Math.abs(ez - z) / C), sx = ex > x ? C : -C, sz = ez > z ? C : -C, out = [[x, z]];
    let ix = 0, iz = 0;
    while ((ix < dx || iz < dz) && out.length < K.lineMax) {
      if (iz >= dz || (ix < dx && (0.5 + ix) * dz <= (0.5 + iz) * dx)) { x += sx; ix++; } else { z += sz; iz++; }
      out.push([x, z]);
    }
    return out;
  }
  // Setzt die Linie: placed = gebaute Stücke, blocked = Stellen, an denen nicht gebaut werden kann, short = Stücke, für die die Bretter fehlten
  function buildLine(type, x0, z0, x1, z1, opt) {
    const res = { placed: [], blocked: 0, short: 0 };
    if (!BUILDINGS[type] || !BUILDINGS[type].grid) return res;
    for (const [x, z] of wallLine(x0, z0, x1, z1)) {
      if (!Sim.canPlace(type, x, z, 0, opt).ok) { res.blocked++; continue; }
      if (!(opt && opt.free) && !Sim.canAfford(type)) { res.short++; continue; }
      const b = Sim.place(type, x, z, 0, opt); if (b) res.placed.push(b); else res.blocked++;
    }
    return res;
  }
  // Tore richten sich nach den Wandstücken daneben aus (Durchgang quer zur Wand)
  function alignGates(S) {
    for (const g of S.buildings) {
      if (!BUILDINGS[g.type].gate) continue;
      const at = (dx, dz) => { const id = X.wallAt(g.x + dx, g.z + dz), b = id && id !== g.id && Sim.getB(id); return b ? 1 : 0; };
      const ew = at(-X.CELL, 0) + at(X.CELL, 0), ns = at(0, -X.CELL) + at(0, X.CELL), rot = ns > ew ? 1 : ew > ns ? 0 : g.rot & 1;
      if ((g.rot & 1) !== rot) { g.rot = rot; Bus.emit('kampf:gate', g); }
    }
  }
  // Was ist vom Saumpfad aus nicht mehr zu Fuß erreichbar (Wände ohne Tor)?
  function enclosed() {
    const S = Sim.S, out = { n: 0, buildings: [], agents: [], cows: [] };
    if (!X.wallCount()) return out;
    // vom Tal her gesehen: die unterste begehbare Stelle des Saumpfads (ein Ring, der auch das obere Ende des Pfads umschließt, schneidet alles ab).
    // Abgeschnitten ist nur, was eine Wand vom Saumpfad trennt (X.wandTrennt) – nicht, was ohnehin abseits des Wegegitters liegt (Steig, Fels).
    let sz = TOP + 6; for (let z = X.VALLEY.z; z > TOP + 6; z -= 2) if (!X.blocked(Terrain.pathX(z), z)) { sz = z; break; }
    const sx = Terrain.pathX(sz), cut = (x, z) => X.wandTrennt(sx, sz, x, z);
    for (const b of S.buildings) { if (b.host || isBar(b)) continue; const d = BUILDINGS[b.type].open ? [b.x, b.z] : Sim.doorOf(b); if (cut(d[0], d[1])) out.buildings.push(b.id); }
    for (const a of S.agents) if (!a.arriving && !a.onTower && cut(a.x, a.z)) out.agents.push(a.id);
    for (const c of S.cows) if (c.state !== 'inStall' && c.state !== 'gone' && c.next !== 'gone' && cut(c.x, c.z)) out.cows.push(c.id);
    out.n = out.buildings.length + out.agents.length + out.cows.length;
    return out;
  }
  // Ring ohne Tor: Niemand geht durch die Wand (20_sim.js: findPath/follow) – also wird gewarnt, sobald das schließende Stück gesetzt ist, und
  // dann immer wieder (K.lockWarn), solange etwas abgeschnitten ist. S.kampf.locked = abgeschnitten, S.kampf.lockT = nächste Erinnerung.
  const lockText = e => {
    const t = [e.buildings.length ? `${e.buildings.length} Gebäude` : '', e.agents.length ? `${e.agents.length} Bewohner` : '', e.cows.length ? `${e.cows.length} ${e.cows.length === 1 ? 'Kuh' : 'Kühe'}` : ''].filter(Boolean);
    return t.length ? ` (abgeschnitten: ${t.join(', ')})` : '';
  };
  function checkWalls(S) {
    wallDirty = false;
    alignGates(S);
    const e = enclosed(), was = !!S.kampf.locked;
    S.kampf.locked = e.n > 0;
    if (e.n > 0 && !was) {
      S.kampf.lockT = S.t + K.lockWarn;
      Bus.emit('kampf:locked', e);
      if (S.mode !== 'menu') toast(`Der Ring hat kein Tor – niemand kommt hinein oder hinaus${lockText(e)}! Deine Leute bleiben vor der Wand stehen, Vieh, Händler und Gäste kommen nicht durch. Wähle ein Wandstück an und setze dort ein Tor ein.`, 'warn');
    } else if (!e.n && was) {
      Bus.emit('kampf:unlocked');
      if (S.mode !== 'menu') toast('Die Palisade hat wieder einen Durchgang: Leute, Vieh, Händler und Gäste kommen hinein und hinaus.', 'good');
    }
  }
  function remindWalls(S) {
    if (!S.kampf.locked || S.t < (S.kampf.lockT || 0)) return;
    const e = enclosed(); S.kampf.locked = e.n > 0; S.kampf.lockT = S.t + K.lockWarn;
    if (e.n > 0 && S.mode !== 'menu') { Bus.emit('kampf:locked', e); toast(`Der Ring hat noch immer kein Tor – niemand kommt hinein oder hinaus${lockText(e)}. Wähle ein Wandstück an und setze dort ein Tor ein!`, 'warn'); }
  }
  // Ein Wandstück zum Tor umbauen (Infofenster der Palisade: „Hier ein Tor einsetzen“): kostet ein Tor, das Wandstück wird dafür abgetragen.
  // Das Tor ist sofort begehbar (auch als Baustelle) und wird wie jedes Tor fertig gebaut; ein gemauertes Stück wird zum hölzernen Tor.
  function gateBlock(id) {
    const S = Sim.S, b = Sim.getB(id), c = BUILDINGS.tor.cost || {};
    if (!b || !BUILDINGS[b.type].wall) return 'Das ist kein Wandstück.';
    for (const k in c) if ((S.res[k] || 0) < c[k]) return `Zu wenig ${RES[k] ? RES[k].name : k} (${Math.floor(S.res[k] || 0)} von ${c[k]}).`;
    return '';
  }
  function toGate(id) {
    if (gateBlock(id)) return null;
    const S = Sim.S, b = Sim.getB(id), x = b.x, z = b.z, c = BUILDINGS.tor.cost || {}, res = Object.assign({}, S.res);
    if (!Sim.demolish(id)) return null;
    Object.assign(S.res, res);   // kein halber Erlös für das Wandstück: es wird ins Tor verbaut
    const g = Sim.place('tor', x, z, 0, { free: true });
    if (!g) { Sim.place('palisade', x, z, 0, { free: true, instant: true }); return null; }
    for (const k in c) S.res[k] -= c[k];
    wallDirty = true; Bus.emit('kampf:togate', g);
    return g;
  }
  for (const ev of ['building:add', 'building:remove', 'state:new']) Bus.on(ev, b => { if (ev === 'state:new' || (b && BUILDINGS[b.type] && (isBar(b) || X.wallCount()))) wallDirty = true; });

  // ------------------------------ Sturmläuten ------------------------------
  // Alarm: weckt und bietet alle Wehrfähigen auf (auch Schlafende, auch ohne Waffenkammer); Entwarnung schickt alle zurück – nachts ins Bett.
  function alarm(auto) {
    const S = Sim.S, n = muster('all');
    S.kampf.alarm = true; S.kampf.auto = !!auto;
    Bus.emit('kampf:alarm', true, n, !!auto);
    return n;
  }
  function allClear() {
    const S = Sim.S, n = dismiss('all');
    S.kampf.alarm = false; S.kampf.auto = false;
    Bus.emit('kampf:alarm', false, n, false);
    return n;
  }
  const alarmed = () => !!Sim.S.kampf.alarm && Sim.S.agents.some(isWehr);
  // Ein besetzter Wachturm meldet die Gefahr (nachts mit Glocke); steht an einem Turm „selbst Sturm läuten“, bietet er alle auf
  function towerAlert(kind) {
    const S = Sim.S, k = S.kampf;
    if (k.alerted || !towerManned() || S.mode === 'menu') return;
    k.alerted = true;
    const auto = S.buildings.some(b => b.type === 'wachturm' && b.sturm && b.worker && Sim.usable(b) && (Sim.getA(b.worker) || {}).onTower);
    Bus.emit('kampf:towerAlarm', kind, auto);
    if (auto) { const n = alarm(true); if (n) toast(`Der Turmwächter läutet Sturm – ${n} ${n === 1 ? 'Wehrfähiger greift' : 'Wehrfähige greifen'} zu den Waffen!`, 'warn'); }
    else if (X.isNight() && !alarmed()) toast('Der Turmwächter schlägt Alarm, aber die Alm schläft – läute Sturm, um alle zu wecken!', 'warn');
  }
  function setSturm(id, on) { const b = Sim.getB(id); if (!b || b.type !== 'wachturm') return false; b.sturm = !!on; return true; }
  // Übersicht aller Wehrfähigen: state = 'wehr' | 'turm' | 'verwundet' | 'krank' | 'versteckt' | 'schlaeft' | 'arbeitet' | 'frei'; can = lässt sich jetzt aufbieten
  function roster() {
    return Sim.S.agents.filter(a => !a.arriving && a.base !== 'vroni').map(a => {
      const d = a.duty, state = isWehr(a) ? 'wehr' : isDown(a) ? 'verwundet' : a.sick > 0 ? 'krank' : isHiding(a) ? 'versteckt' : d && d.k === 'turm' ? 'turm' : a.asleep ? 'schlaeft' : d ? 'beschaeftigt' : a.job ? 'arbeitet' : 'frei';
      return { id: a.id, name: a.name, state, can: eligible(a) && (!d || d.k === 'turm' || isHiding(a)), weapon: isWehr(a) ? weaponOf(a) : hasArmory() && Sim.S.res.gewehr >= 1 ? 'gewehr' : meleeFor(a), hp: hpA(a) };
    });
  }

  // --------------------------------- Takt ----------------------------------
  const fresh = () => ({ next: K.grace * Sim.diff('grace'), kind: null, pending: null, packs: {}, packId: 1 });
  Sim.hooks.newGame.push(S => { S.foes = []; S.kampf = fresh(); });
  Sim.hooks.migrate.push(S => {
    if (!Array.isArray(S.foes)) S.foes = [];
    if (!S.kampf || typeof S.kampf !== 'object') S.kampf = fresh();
    const k = S.kampf, f = fresh();
    for (const key in f) if (k[key] === undefined) k[key] = f[key];
    for (const q of S.foes) if (!(q.max > 0)) q.max = Math.max(1, q.hp || defOf(q.kind).hp);
  });
  // Welche Art überfällt die Alm? Gewichte aus K.chance (Schwierigkeitsgrad: thieves, soldiers); vor ihrem fromDay tritt der Viehdieb an ihre Stelle
  function rollKind(S) {
    const c = K.chance, w = k => c[k] * (k === 'dieb' ? Sim.diff('thieves') : k === 'soeldner' ? Sim.diff('soldiers') : 1);
    const keys = Object.keys(c).filter(k => K.foes[k] && w(k) > 0);
    if (!keys.length) return 'wolf';
    let r = Math.random() * keys.reduce((s, k) => s + w(k), 0), kind = keys[keys.length - 1];
    for (const k of keys) if ((r -= w(k)) < 0) { kind = k; break; }
    const from = K.foes[kind].fromDay !== undefined ? K.foes[kind].fromDay : kind === 'soeldner' ? K.soeldnerFromDay : 0;
    return S.day < from ? (keys.includes('dieb') ? 'dieb' : keys[0]) : kind;
  }
  function raidSize(kind, S) {
    const def = defOf(kind), kd = KINDS[kind] || (def.size ? null : kindOf(kind));
    const n = kd && kd.size ? kd.size(S) : def.size ? def.size[0] + Math.floor(Math.random() * (def.size[1] - def.size[0] + 1)) : 2;
    return Math.max(1, Math.round(n * Sim.diff('raidSize')));
  }
  function update(dt, S) {
    const k = S.kampf; if (!k || !S.foes) return;
    // Zufällige Überfälle: nur im Endlosspiel, nach der Schonfrist, nie zwei zugleich (Schwierigkeitsgrad: raids = 0 → nie)
    const rf = Sim.diff('raids');
    if (S.mode === 'endless' && rf > 0 && !k.pending && !S.foes.length) {
      // kein Überfall, solange eine Katastrophe des Ereignismoduls läuft oder droht – und danach erst eine Atempause
      if (Sim.events && Sim.events.busy && Sim.events.busy()) k.next = Math.max(k.next, K.afterEvent);
      k.next -= dt;
      if (k.next <= 0) {
        if (!k.kind) {
          k.kind = rollKind(S);
          // Rudel: kommt es schon in der Dämmerung (bevor die Hirten eintreiben) oder erst in der Nacht?
          const wd = Sim.diff('wolfDusk'); k.dusk = !defOf(k.kind).night || wd >= 1 || (wd > 0 && Math.random() < wd);
        }
        const night = X.isNight(), late = night && !(S.clock >= Sim.nightFrom() && S.clock < Sim.nightFrom() + 0.6);
        if (!defOf(k.kind).night || (k.dusk !== false ? night || S.clock >= 18.5 : late)) {
          const kind = k.kind, lead = (K.warn[kind] || 0) + towerLead() + (Sim.ausbau && Sim.ausbau.nightWarn ? Sim.ausbau.nightWarn() : 0) + WARNERS.reduce((m, f) => Math.max(m, f(kind) || 0), 0);   // Streifen entdecken Feinde früher
          k.kind = null; k.next = lerp(K.interval[0], K.interval[1], Math.random()) / rf;
          spawn(kind, raidSize(kind, S), { warn: lead });
        }
      }
    }
    if (k.pending) { k.pending.t -= dt; if (k.pending.t <= 0) { const p = k.pending; k.pending = null; spawn(p.kind, p.n, { from: p.from || undefined, x: p.x === null ? undefined : p.x, z: p.z === null ? undefined : p.z, goal: p.goal || undefined, res: p.res || undefined }); } }

    const night = X.isNight();
    slowT -= dt;
    const slow = slowT <= 0; if (slow) slowT = 0.5;
    if (slow) {
      if (wallDirty) checkWalls(S);
      remindWalls(S);
      if (k.alarm && !S.agents.some(isWehr)) { k.alarm = false; k.auto = false; }
      if (k.alerted && !S.foes.length && !k.pending && !(S.zombies && S.zombies.length)) k.alerted = false;   // auch Untote (2b_zombie.js) halten den Wächter wach
      for (const b of S.buildings) {   // Turmwächter: Dienst rund um die Uhr
        if (b.type !== 'wachturm' || !b.worker || !Sim.usable(b)) continue;
        for (const a of Sim.crewOf(b))   // gemauerter Turm (Ausbaustufe): auch der zweite Schütze steht oben
          if (a && (!a.duty || isHiding(a)) && !a.arriving) { X.endDuty(a, 'turm'); a.duty = { k: 'turm', b: b.id, cd: 0 }; a.plan = []; a.asleep = false; }
      }
      if (S.res.gewehr >= 1 && hasArmory()) for (const a of S.agents) {   // Gewehre nachträglich ausgeben
        if (S.res.gewehr < 1) break;
        if (isWehr(a) && a.duty.arm !== 'gewehr') { S.res.gewehr -= 1; a.duty.arm = 'gewehr'; Bus.emit('kampf:arm', a); }
      }
      // Zivilisten: vor nahen Feinden ins Haus
      const wolfHunters = S.foes.length && Sim.nahrung && Sim.nahrung.wolfAlarm && Sim.nahrung.wolfAlarm() ? Sim.nahrung.hunters() : null;
      huntersVsEagle(S);
      if (S.foes.length && S.foes.some(scary)) for (const a of S.agents) {
        if (a.duty || a.arriving || a.asleep || X.imHaus(a) || a.onTower || (wolfHunters && wolfHunters.includes(a))) continue;   // Jäger im Wolfsalarm stellen sich
        const f = nearestFoe(a.x, a.z, K.civil.radius, scary);
        if (f) startFlight(a, f);
      }
    }
    for (let i = S.agents.length - 1; i >= 0; i--) {
      const a = S.agents[i], d = a.duty;
      if (d && d.k === 'wehr') stepWehr(a, dt, S);
      else if (d && d.k === 'flucht') stepFlucht(a, dt, S);
      else if (d && d.k === 'down') {
        d.t -= dt; a.anim = 'idle'; a.status = 'Liegt verwundet am Boden'; a.hp = Math.min(0.4, hpA(a) + dt * 0.4 / K.downTime);
        if (d.t <= 0) {
          a.duty = d.back || null; a.plan = []; a.status = 'Rappelt sich wieder auf';
          if (a.duty) { a.duty.mode = 'guard'; a.duty.x = a.x; a.duty.z = a.z; a.duty.path = null; }
          Bus.emit('agent:up', a);
        }
        continue;
      } else if (a.onTower) { if (d && d.k === 'turm') stepTurm(a, dt, S); else leaveTower(a); }
      if (a.plan.length && a.plan[0].k === 'wehr' && !(a.duty && (a.duty.k === 'wehr' || a.duty.k === 'down' || a.duty.k === 'flucht'))) a.plan = [];
      if (a.hp !== undefined) {   // Erholung: im Schlaf zu Hause und nachts schneller
        a.hp += dt * K.heal * X.faktor('heilung') * (a.asleep && !isHiding(a) ? K.healHome : 1) * (night ? 1.5 : 1);
        if (a.hp >= 1) delete a.hp;
      }
    }
    for (const c of S.cows) if (c.hp !== undefined) { c.hp += dt / 150; if (c.hp >= 1) delete c.hp; }
    if (!S.foes.length) return;

    refreshFires();
    if (slow) { lureList = []; if (LURES.length && S.foes.some(f => kindOf(f.kind) === KINDS.wolf && f.state !== 'flee')) for (const fn of LURES) { const r = fn(S); if (r && r.length) lureList = lureList.concat(r); } }
    for (const id in k.packs) {
      const p = k.packs[id], kd = kindOf(p.kind); p.t += dt;
      if (kd.pack) kd.pack(p, dt, night); else if (p.t > 300) p.flee = true;
    }
    for (let i = 0; i < S.foes.length; i++) { const f = S.foes[i]; if (alive(f)) stepFoe(f, dt, S); }
    spread(S.foes.filter(f => alive(f) && f.state !== 'come' && f.state !== 'flee'), 0.95, X.wallCount() ? X.blockedFoe : X.blocked);
    spread(S.agents.filter(a => isWehr(a) && a.duty.mode !== 'move' && a.anim !== 'idle'), 0.9, X.blocked);
    if (slow) for (const c of S.cows) {   // Kühe geraten in Panik, wenn Wölfe nahe sind (am Feuer bleiben sie ruhig)
      if ((c.state !== 'graze' && c.state !== 'wait') || nearFire(c.x, c.z)) continue;
      if (S.foes.some(f => defOf(f.kind).beast && f.state !== 'flee' && dist2(f.x, f.z, c.x, c.z) < K.panicRadius)) panic(c);
    }
    // gestohlene Kühe, die den Kartenrand erreicht haben
    for (let i = S.cows.length - 1; i >= 0; i--) {
      const c = S.cows[i];
      if (c.state === 'gone') {
        const f = S.foes.find(q => q.id === c.thief); if (f) f.gone = true;
        Sim.removeCow(c, 'gestohlen'); Sim.addStat('kampf.kuhGestohlen', 1);
        Bus.emit('cow:stolen', c); toast(`${c.name} ist gestohlen worden!`, 'warn');
      } else if (c.thief && !getFoe(c.thief)) releaseCow(c);
    }
    // Gefallene und Entkommene austragen
    for (let i = S.foes.length - 1; i >= 0; i--) {
      const f = S.foes[i]; if (alive(f)) continue;
      S.foes.splice(i, 1); dropCow(f);
      const p = k.packs[f.pack];
      if (f.dead) {
        if (p) p.lost++;
        if (f.loot) { for (const l of f.loot) S.res[l.res] = (S.res[l.res] || 0) + l.n; toast(`Beute zurückerobert: ${f.loot.map(l => `${l.n} ${RES[l.res].name}`).join(', ')}.`, 'good'); }
        Sim.addStat('kampf.' + f.kind, 1); Bus.emit('foe:dead', f);
      } else {
        if (f.loot) Sim.addStat('kampf.geraubt', f.loot.reduce((s, l) => s + l.n, 0));
        if (p) p.gone = (p.gone || 0) + 1;
        Sim.addStat('kampf.vertrieben', 1); Bus.emit('foe:gone', f);
      }
      if (p && !S.foes.some(q => q.pack === f.pack)) {
        delete k.packs[f.pack];
        Bus.emit('raid:over', p.kind, p);
        const all = p.lost >= p.n, tx = defOf(p.kind).text || {};
        toast(all ? tx.dead || 'Die Angreifer sind geschlagen.' : tx.gone || 'Die Angreifer sind abgezogen.', all ? 'good' : undefined);
        if (!S.foes.length && !k.pending) {   // Gefahr vorbei: hat der Turm von selbst Sturm geläutet, gibt er auch Entwarnung
          k.alerted = false;
          if (k.auto && k.alarm) { const n = allClear(); if (n) toast(`Der Turmwächter gibt Entwarnung – ${n === 1 ? 'der Wehrmann geht' : 'die Wehrleute gehen'} zurück ${night ? 'ins Bett' : 'an die Arbeit'}.`, 'good'); }
        }
      }
    }
  }
  Sim.hooks.update.push(update);

  return { spawn, muster, dismiss, order, foes: () => Sim.S.foes, threat: () => Sim.S.foes.length > 0, pending: () => Sim.S.kampf.pending,
    wehr: () => Sim.S.agents.filter(isWehr), isWehr, hpOf: hpA, weaponOf, meleeFor, eligible, hurtAgent, hurtFoe, hasArmory, towerManned,
    nearFire: (x, z) => { refreshFires(); return nearFire(x, z); },
    sight, cover, hiding: () => Sim.S.agents.filter(isHiding), isHiding, jobOf, wallLine, buildLine, wallCorners, enclosed, gateBlock, toGate, locked: () => !!Sim.S.kampf.locked,
    alarm, allClear, alarmed, setSturm, towerAlert, roster, lures: LURES, shootEagle, warners: WARNERS, towerLead, signalLit,
    kinds: KINDS, defOf, ai: { moveTo, foeTo, fight, attacker, nearestAgent, nearestFoe, exitPath, face, breach, approach, canTarget, alive } };
})();

// ---------------------------------------------------------------------------
// STREIFEN (Patrouillen): Aufgebotene gehen einen Streifenweg ab – Wegpunkte der Reihe nach, im Rundgang oder hin und zurück, mit
// kurzem Halt und Umschau an jedem Punkt, bis ein anderer Befehl kommt. Technisch ist die Streife ein wandernder Wachposten: Der
// Sonderauftrag 'wehr' bleibt, nur sein Posten (d.x, d.z) rückt von Wegpunkt zu Wegpunkt – Gefecht, Rückkehr und Waffen regelt das
// Kampfmodul wie bei jedem Wachposten. Wer dienstfrei hat (Schichtplan, Ablösung, Müdigkeit, Wunden), trägt den Auftrag 'ruhe'
// (schläft daheim, auch am Tag; der Wehrauftrag wartet in duty.back) und fehlt so lange bei der Arbeit.
//
// Öffentliche API  Sim.kampf.patrol
//   set(agentIds, punkte, opt)   Streife anlegen oder (opt.id) ändern und die Bewohner zuteilen (wer noch nicht aufgeboten ist, wird es).
//                                punkte: [[x, z], …] (mind. zwei begehbare); opt: { name, loop (Rundgang statt hin und zurück),
//                                shift: 'immer' | 'tag' | 'nacht', scout (Späher: nur melden und beobachten), hold (bei Sturmläuten den
//                                Abschnitt halten statt sich zu sammeln), relief (zwei Schichten lösen sich ab) }. Liefert die Streife oder null.
//   preset(art, agentIds, opt)   vorgefertigter Weg: 'alm' (um die Alm), 'palisade' (außen an der Palisade entlang), 'weide' (zur Weide
//                                und zurück), 'wald' (am Waldrand); route(art, bezugspunkt?) liefert nur die Punkte ({ pts, loop, name } | null)
//   assign(streifenId, agentIds) · update(streifenId, opt) · clear(streifenId | agentIds) (Streife auflösen bzw. Leute herausnehmen)
//   list() · get(id) · of(agent | id) · onDuty(streife) (wer gerade geht) · warn() (Vorwarnzeit in s, die die Streifen gerade bringen)
// Bus: 'kampf:patrol' (streife, 'set' | 'change' | 'clear') · 'kampf:sighting' (bewohner, feind | null = angekündigter Überfall, streife) ·
//      'kampf:found' (bewohner, 'kadaver' | 'vieh' | 'brand', ding, streife)
// Zustand: S.kampf.patrols = [{ id, name, pts, loop, shift, scout, hold, relief, rot, rotH, members: [{ a, i, dir, wait, at, tired, on, forced, wund }] }],
//   S.kampf.patrolId; am Wehrauftrag d.pat (Streifen-Id), d.scout, d.tired (0…1); Ruhe: a.duty = { k: 'ruhe', back: Wehrauftrag, why }
// Statistik für Missionsziele: kampf.streifen (eingerichtet), kampf.sichtungen (Feind von einer Streife entdeckt), kampf.funde
// ---------------------------------------------------------------------------
BALANCE.kampf.patrol = {
  pause: 3, lag: 9,                // Halt und Umschau an jedem Wegpunkt (s); Abstand (s), wenn sich zwei denselben Startpunkt teilen
  sight: 30, sightWood: 0.6,       // so weit sieht/hört eine Streife Feinde; im Wald nur dieser Anteil
  warn: 25, warnFar: 70,           // Vorwarnzeit (s) einer Streife, deren Weg mindestens warnFar Meter von der Alm wegführt (näher: anteilig)
  deter: 16, deterAge: 1.5,        // Wölfe in diesem Umkreis einer Streife verlieren schneller die Geduld (zusätzliche Sekunden je Sekunde)
  thiefScare: 14, thiefQuit: 0.12, // Diebe in diesem Umkreis brechen mit dieser Chance je Sekunde ab
  find: 14, findFire: 34,          // am Weg gefunden: Kadaver und verirrtes Vieh; Brände
  tireHours: 20, restHours: 6,     // ohne Ablösung ist ein Streifengänger nach so vielen Spielstunden erschöpft; so lange braucht die Erholung
  tiredFrom: 0.6, tiredSlow: 0.3, tiredAim: 0.35,   // ab diesem Anteil langsamer und unsicherer (bis zu diesen Abzügen)
  shiftHours: 6,                   // Ablösung: Länge einer Schicht in Spielstunden
  hurt: 0.4, healed: 0.8,          // unter diesem Lebensanteil geht ein Streifengänger heim, ab jenem kommt er wieder
  max: 8, maxPts: 24,
};

Sim.kampf.patrol = (() => {
  const X = Sim.X, K = BALANCE.kampf, P = K.patrol, kf = Sim.kampf;
  const SHIFTS = ['immer', 'tag', 'nacht'], NAMES = { alm: 'Um die Alm', palisade: 'An der Palisade', weide: 'Zur Weide', wald: 'Am Waldrand' };
  let slowT = 0, lastClock = null; const told = new Set();
  const toast = (t, kind) => { if (Sim.S.mode !== 'menu') Bus.emit('toast', t, kind); };
  const all = () => (Sim.S && Sim.S.kampf && Sim.S.kampf.patrols) || [];
  const get = id => all().find(p => p.id === id) || null;
  const resting = a => !!a && !!a.duty && a.duty.k === 'ruhe';
  // der Wehrauftrag eines Bewohners – auch wenn er gerade ruht oder verwundet am Boden liegt
  const wd = a => { const d = a && a.duty; return !d ? null : d.k === 'wehr' ? d : (d.k === 'ruhe' || d.k === 'down') && d.back ? d.back : null; };
  function memberOf(id) { for (const p of all()) { const m = p.members.find(q => q.a === id); if (m) return [p, m]; } return null; }
  const of = a => { const r = a !== undefined && a !== null && memberOf(typeof a === 'object' ? a.id : a); return r ? r[0] : null; };
  const onDuty = p => p.members.filter(m => m.on).map(m => Sim.getA(m.a)).filter(Boolean);
  const okPoint = (x, z) => Terrain.inPlay(x, z) && !Terrain.isWater(x, z) && !X.blocked(x, z);

  // Wegpunkte säubern: auf begehbaren Boden legen, Doppelte und Unerreichbares verwerfen
  function clean(pts) {
    const out = [];
    for (const q of pts || []) {
      let x = +q[0], z = +q[1]; if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      if (!okPoint(x, z)) { const c = X.freeCell(x, z); if (c < 0) continue; x = X.cellX(c); z = X.cellZ(c); if (!okPoint(x, z) || dist2(x, z, +q[0], +q[1]) > 12) continue; }
      const l = out[out.length - 1];
      if (l && (dist2(l[0], l[1], x, z) < 2.5 || !Sim.findPath(l[0], l[1], x, z, true))) continue;
      out.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
      if (out.length >= P.maxPts) break;
    }
    return out;
  }
  // Mehrere Leute verteilen sich über den Umlauf (versetzt), statt im Pulk zu gehen
  function spread(p) {
    const n = p.pts.length, L = p.loop ? n : Math.max(1, 2 * n - 2), k = p.members.length;
    const used = {};   // sind es mehr Leute als Plätze im Umlauf, wartet der Nächste am ersten Punkt etwas länger (lag) – so entsteht Abstand
    p.members.forEach((m, j) => { const pos = Math.floor(j * L / k) % L; if (pos < n) { m.i = pos; m.dir = 1; } else { m.i = 2 * n - 2 - pos; m.dir = -1; } m.at = false; m.wait = 0; m.lag = (used[pos] || 0) * P.lag; used[pos] = (used[pos] || 0) + 1; });
  }
  function unmember(id) {
    for (const p of all()) { const i = p.members.findIndex(m => m.a === id); if (i >= 0) { p.members.splice(i, 1); return p; } }
    return null;
  }
  // Ruhenden wieder in den Wehrdienst holen (der Auftrag lag in duty.back)
  function wake(a) {
    const d = a.duty; if (!d || d.k !== 'ruhe') return;
    a.duty = d.back; a.asleep = false; a.plan = [];
    if (a.duty) { a.duty.mode = 'guard'; a.duty.x = a.x; a.duty.z = a.z; a.duty.path = null; a.duty.auto = null; }
  }
  function leave(a) {   // aus der Streife nehmen, bleibt aber aufgeboten (hält Wache, wo er steht)
    const p = unmember(a.id), d = wd(a);
    wake(a);
    if (d) { d.pat = null; d.scout = false; d.tired = 0; if (a.duty === d) { d.x = a.x; d.z = a.z; d.path = null; } }
    return p;
  }
  function assign(pid, ids) {
    const p = get(pid); if (!p) return 0; let n = 0;
    for (const id of [].concat(ids === undefined || ids === null ? [] : ids)) {
      const a = Sim.getA(id); if (!a) continue;
      if (!wd(a) && !kf.muster(id)) continue;
      const d = wd(a); if (!d) continue;
      if (p.members.some(m => m.a === id)) { n++; continue; }
      unmember(id);
      p.members.push({ a: id, i: 0, dir: 1, wait: 0, at: false, tired: 0, on: !resting(a) });
      d.pat = p.id; d.scout = !!p.scout; d.foe = null; d.eagle = false; if (d.mode !== 'guard') { d.mode = 'guard'; d.path = null; }
      n++;
    }
    if (n) { spread(p); Bus.emit('kampf:patrol', p, 'change'); }
    return n;
  }
  function apply(p, o) {
    if (o.name !== undefined && String(o.name).trim()) p.name = String(o.name).trim().slice(0, 40);
    if (o.loop !== undefined) p.loop = !!o.loop;
    if (SHIFTS.includes(o.shift)) p.shift = o.shift;
    if (o.scout !== undefined) p.scout = !!o.scout;
    if (o.hold !== undefined) p.hold = !!o.hold;
    if (o.relief !== undefined) p.relief = !!o.relief;
    for (const m of p.members) { const d = wd(Sim.getA(m.a)); if (d) d.scout = p.scout; }
  }
  function set(ids, pts, opt = {}) {
    const S = Sim.S, k = S.kampf; if (!k || !k.patrols) return null;
    const route = clean(pts);
    if (route.length < 2) return null;
    let p = opt.id ? get(opt.id) : null;
    if (!p) {
      if (k.patrols.length >= P.max) return null;
      p = { id: (k.patrolId = (k.patrolId || 0) + 1), name: '', pts: route, loop: false, shift: 'immer', scout: false, hold: false, relief: false, rot: 0, rotH: 0, members: [] };
      p.name = 'Streife ' + p.id; k.patrols.push(p); Sim.addStat('kampf.streifen', 1);
    }
    p.pts = route; apply(p, opt);
    assign(p.id, ids);
    spread(p);
    Bus.emit('kampf:patrol', p, 'set');
    return p;
  }
  function update(pid, opt) {
    const p = get(pid); if (!p || !opt) return false;
    const loop = p.loop; apply(p, opt); if (loop !== p.loop) spread(p);
    Bus.emit('kampf:patrol', p, 'change'); return true;
  }
  // clear(Streifen-Id) löst die Streife auf; clear([Bewohner-Ids]) nimmt nur diese Leute heraus. Die Leute bleiben aufgeboten.
  function clear(x) {
    if (Array.isArray(x)) { let n = 0; for (const id of x) { const a = Sim.getA(id), r = memberOf(id); if (!r) continue; if (a) leave(a); else unmember(id); Bus.emit('kampf:patrol', r[0], 'change'); n++; } return n; }
    const p = get(x); if (!p) return 0;
    for (const m of p.members.slice()) { const a = Sim.getA(m.a); if (a) leave(a); }
    const k = Sim.S.kampf; k.patrols.splice(k.patrols.indexOf(p), 1);
    Bus.emit('kampf:patrol', p, 'clear');
    return 1;
  }

  // ----------------------------- vorgefertigte Wege -----------------------------
  function centre(ref) {
    const x = ref ? ref.x : 0, z = ref ? ref.z : 0;
    const alm = Sim.almen && (Sim.almen.of(x, z) || Sim.almen.list().find(q => q.founded !== false) || Sim.almen.list()[0]);
    if (alm) return { x: alm.x, z: alm.z, r: alm.radius || 60 };
    const d = Sim.depot ? Sim.depot(x, z) : X.nearestB('almhaus', x, z);
    return d ? { x: d.x, z: d.z, r: 60 } : { x, z, r: 60 };
  }
  function route(art, ref) {
    const S = Sim.S, c = centre(ref), pts = [];
    let loop = true;
    if (art === 'alm') { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; pts.push([c.x + Math.sin(a) * c.r * 0.8, c.z + Math.cos(a) * c.r * 0.8]); } }
    else if (art === 'wald') {
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * TAU;
        for (let r = 14; r < c.r * 1.4; r += 2) { const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r; if (!Terrain.inPlay(x, z)) break; if (X.forestAt(x, z) > 0) { if (r > 18) pts.push([c.x + Math.sin(a) * (r - 4), c.z + Math.cos(a) * (r - 4)]); break; } }
      }
    } else if (art === 'weide') {
      let w = null, bd = 1e9; for (const b of S.buildings) if (b.type === 'weide' && b.prog >= 1) { const d = dist2(b.x, b.z, c.x, c.z); if (d < bd) { bd = d; w = b; } }
      const home = Sim.depot ? Sim.depot(c.x, c.z) : null; if (!w || !home) return null;
      const r = Sim.rectOf(w.type, w.x, w.z, w.rot), d = Sim.doorOf(home), m = 2.5;
      const cs = [[r.x0 - m, r.z0 - m], [r.x1 + m, r.z0 - m], [r.x1 + m, r.z1 + m], [r.x0 - m, r.z1 + m]].sort((p, q) => dist2(p[0], p[1], d[0], d[1]) - dist2(q[0], q[1], d[0], d[1]));
      pts.push([d[0], d[1] + 2], cs[0], cs[3]); loop = false;
    } else if (art === 'palisade') {
      const ws = S.buildings.filter(b => BUILDINGS[b.type].wall || BUILDINGS[b.type].gate); if (ws.length < 3) return null;
      let cx = 0, cz = 0; for (const b of ws) { cx += b.x / ws.length; cz += b.z / ws.length; }
      const N = 12, far = new Array(N).fill(0);
      for (const b of ws) { const a = (Math.atan2(b.x - cx, b.z - cz) + TAU) % TAU, i = Math.floor(a / TAU * N) % N; far[i] = Math.max(far[i], dist2(b.x, b.z, cx, cz)); }
      const mx = Math.max(...far);
      for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * TAU, r = (far[i] || Math.max(far[(i + 1) % N], far[(i + N - 1) % N]) || mx) + 4.5; pts.push([cx + Math.sin(a) * r, cz + Math.cos(a) * r]); }
    } else return null;
    const out = clean(pts);
    if (out.length < 2) return null;
    if (loop && out.length > 2 && !Sim.findPath(out[out.length - 1][0], out[out.length - 1][1], out[0][0], out[0][1], true)) loop = false;
    return { pts: out, loop, name: NAMES[art] };
  }
  function preset(art, ids, opt = {}) {
    const first = Sim.getA([].concat(ids || [])[0]), r = route(art, first || undefined);
    return r ? set(ids, r.pts, Object.assign({ name: r.name, loop: r.loop }, opt)) : null;
  }

  // ---------------------------------- Ruhe ----------------------------------
  X.DUTIES.ruhe = a => {
    const home = (a.home && Sim.getB(a.home)) || (Sim.depot && Sim.depot(a.x, a.z)), d = home ? Sim.doorOf(home) : [a.x, a.z];
    const wund = a.duty.why === 'wund';
    if (dist2(a.x, a.z, d[0], d[1]) > 1.5) return [X.go(d[0], d[1], wund ? 'Geht verwundet heim' : 'Geht nach der Streife schlafen')];
    return [X.act('kRuhe'), X.wait(3, wund ? 'Erholt sich von seinen Wunden' : a.duty.why === 'muede' ? 'Schläft sich nach der Streife aus' : 'Schläft bis zur nächsten Schicht')];
  };
  X.ACTIONS.kRuhe = a => { a.asleep = true; a.anim = 'idle'; };   // wer im Bett liegt, ist im Haus (wie nachts)
  // Endet der Wehrauftrag (Entlassen, Entwarnung, Krankheit, Tod …), ist auch die Streife für diesen Mann vorbei
  const endWehr = X.DUTY_END.wehr;
  X.DUTY_END.wehr = (a, d, why) => { if (endWehr) endWehr(a, d, why); const p = unmember(a.id); if (p) Bus.emit('kampf:patrol', p, 'change'); };
  X.DUTY_END.ruhe = (a, d, why) => { a.asleep = false; if (d.back) X.DUTY_END.wehr(a, d.back, why); };
  // „Zurück an die Arbeit“ gilt auch für den, der gerade dienstfrei schläft
  const dismiss0 = kf.dismiss;
  function dismissResting(who) {
    const S = Sim.S; let n = 0;
    for (const a of who === 'all' ? S.agents.filter(resting) : [Sim.getA(who)].filter(resting)) { X.endDuty(a, 'entlassen'); a.plan = []; a.status = 'Ohne Arbeit'; n++; Bus.emit('kampf:dismiss', a); }
    if (n) S.jobT = 0;
    return n;
  }
  kf.dismiss = who => dismiss0(who) + dismissResting(who);
  Bus.on('kampf:alarm', on => { if (!on && Sim.S && Sim.S.kampf) dismissResting('all'); });
  // ein anderer Befehl (Marsch, Angriff, Stellung halten) beendet die Streife für die Angesprochenen
  Bus.on('kampf:order', list => { for (const a of list || []) if (a && memberOf(a.id)) { const p = leave(a); if (p) Bus.emit('kampf:patrol', p, 'change'); } });
  for (const ev of ['agent:dead', 'agent:died', 'agent:remove', 'agent:left']) Bus.on(ev, a => { if (a && Sim.S && Sim.S.kampf) { const p = unmember(a.id); if (p) Bus.emit('kampf:patrol', p, 'change'); } });
  Bus.on('state:new', () => { told.clear(); lastClock = null; });

  // --------------------------------- Meldungen ---------------------------------
  const where = (x, z) => { let best = null, bd = 30; for (const b of Sim.S.buildings) { if (b.host || BUILDINGS[b.type].wall || BUILDINGS[b.type].gate) continue; const d = dist2(b.x, b.z, x, z); if (d < bd) { bd = d; best = b; } } return best ? `bei „${Sim.prop(best, 'name')}“` : 'draußen vor der Alm'; };
  function sighting(a, f, p) {
    Sim.addStat('kampf.sichtungen', 1);
    Bus.emit('kampf:sighting', a, f, p);
    if (!f) return;
    const def = kf.defOf(f.kind), n = Sim.S.foes.filter(q => q.pack === f.pack && !q.dead && !q.gone).length;
    toast(`Streife „${p.name}“: ${a.name} meldet ${n === 1 ? akkOf(def) : n + ' ' + (def.plural || [def.name, def.name])[1]} ${where(f.x, f.z)}!${p.scout ? ' Er beobachtet nur.' : ''}`, 'warn');
  }
  const akkOf = def => def.akk || 'einen ' + def.name;
  // Vorwarnzeit, die die gerade gehenden Streifen bringen: je weiter draußen der Weg, desto früher
  function reach(p) {
    let far = 0;
    for (const q of p.pts) { const d = Sim.depot ? Sim.depot(q[0], q[1]) : null; far = Math.max(far, d ? dist2(d.x, d.z, q[0], q[1]) : Math.hypot(q[0], q[1])); }
    return P.warn * clamp((far - 15) / (P.warnFar - 15), 0.15, 1);
  }
  const best = () => { let b = null, bw = 0; for (const p of all()) { if (!p.members.some(m => m.on)) continue; const w = reach(p); if (w > bw) { bw = w; b = p; } } return [b, bw]; };
  const warn = () => best()[1];
  if (kf.warners) kf.warners.push(() => warn());
  Bus.on('raid:warn', kind => {
    if (!Sim.S || !Sim.S.kampf || !Sim.S.kampf.patrols) return;
    const [p, w] = best(); if (!p || !(w > 0)) return;
    const a = onDuty(p)[0]; if (!a) return;
    sighting(a, null, p);
    const def = kf.defOf(kind);
    toast(`Die Streife „${p.name}“ hat ${(def.plural || [def.name, def.name])[1]} schon von Weitem bemerkt – ${Math.round(w)} Sekunden mehr Zeit.`, 'warn');
  });

  // ----------------------------------- Takt -----------------------------------
  Sim.hooks.newGame.push(S => { if (S.kampf) { S.kampf.patrols = []; S.kampf.patrolId = 0; } });
  Sim.hooks.migrate.push(S => {
    const k = S.kampf; if (!k) return;
    if (!Array.isArray(k.patrols)) k.patrols = [];   // alte Stände: keine Streifen
    if (!(k.patrolId >= 0)) k.patrolId = k.patrols.reduce((m, p) => Math.max(m, p.id || 0), 0);
    k.patrols = k.patrols.filter(p => p && Array.isArray(p.pts) && p.pts.length >= 2 && Array.isArray(p.members));
    for (const p of k.patrols) p.members = p.members.filter(m => m && S.agents.some(a => a.id === m.a));
  });
  function slow(S, dt) {
    // Spielstunden seit dem letzten Takt (für Schichten und Müdigkeit)
    let dh = 0;
    if (!S.frozenClock) { if (lastClock !== null) { dh = S.clock - lastClock; if (dh < 0) dh += 24; if (dh > 2) dh = 0; } lastClock = S.clock; }
    const night = X.isNight(), alarm = kf.alarmed(), list = all();
    for (const p of list) {
      const active = p.shift === 'immer' || (p.shift === 'nacht') === night, shifts = p.relief && p.members.length >= 2, rally = alarm && !p.hold;
      if (shifts && active) { p.rotH = (p.rotH || 0) + dh; if (p.rotH >= P.shiftHours) { p.rotH = 0; p.rot = p.rot ? 0 : 1; } }
      for (let j = p.members.length - 1; j >= 0; j--) {
        const m = p.members[j], a = Sim.getA(m.a), d = a && wd(a);
        if (!a || !d || d.pat !== p.id) { p.members.splice(j, 1); Bus.emit('kampf:patrol', p, 'change'); continue; }   // gestorben, krank geworden, entlassen …
        if (a.duty.k === 'down') { m.on = false; continue; }
        const hp = kf.hpOf(a);
        if (hp < P.hurt) m.wund = true; else if (hp >= P.healed) m.wund = false;
        if (m.on) m.tired = Math.min(1, (m.tired || 0) + dh / P.tireHours); else m.tired = Math.max(0, (m.tired || 0) - dh / P.restHours);
        if (m.tired >= 1 && !m.forced) { m.forced = true; toast(`${a.name} ist von der Streife „${p.name}“ erschöpft und legt sich hin – eine Ablösung oder ein Schichtplan (Tag/Nacht) hält die Leute frisch.`, 'warn'); }
        else if (m.forced && m.tired <= 0.15) m.forced = false;
        d.tired = m.tired > P.tiredFrom ? (m.tired - P.tiredFrom) / (1 - P.tiredFrom) : 0;
        const want = !m.wund && (rally || (active && (!shifts || j % 2 === p.rot) && !m.forced));
        if (want && resting(a)) { wake(a); m.on = true; m.at = false; }
        else if (!want && a.duty.k === 'wehr' && (m.wund || !d.auto)) {   // Feierabend der Schicht – nicht mitten im Gefecht (Verwundete schon)
          d.auto = null; d.path = null;
          a.duty = { k: 'ruhe', back: d, why: m.wund ? 'wund' : m.forced ? 'muede' : 'schicht' }; a.plan = []; m.on = false;
        } else m.on = a.duty.k === 'wehr';
      }
    }
    if (!list.length) return;
    // Was die Streifen unterwegs sehen: Feinde (melden, abschrecken), Kadaver, verirrtes Vieh, Brände
    for (const p of list) for (const m of p.members) {
      if (!m.on) continue;
      const a = Sim.getA(m.a); if (!a) continue;
      for (const f of S.foes) {
        if (f.dead || f.gone) continue;
        const dd = dist2(f.x, f.z, a.x, a.z), pack = S.kampf.packs[f.pack], def = kf.defOf(f.kind);
        if (dd < P.sight * (X.forestAt && X.forestAt(f.x, f.z) > 0 ? P.sightWood : 1) && pack && !pack.seen) { pack.seen = true; sighting(a, f, p); }
        if (!pack || f.state === 'flee') continue;
        if (def.fearsFire && dd < P.deter) pack.t += dt * P.deterAge;   // Wölfe verlieren in der Nähe einer Streife schneller die Geduld
        else if (def.shy && dd < P.thiefScare && f.state !== 'drive' && !f.loot && Math.random() < P.thiefQuit * dt) pack.flee = true;
      }
      const find = (key, what, thing, text) => { if (told.has(key)) return; told.add(key); Sim.addStat('kampf.funde', 1); Bus.emit('kampf:found', a, what, thing, p); toast(`Streife „${p.name}“: ${text}`, what === 'brand' ? 'warn' : undefined); };
      if (Sim.kadaver) for (const c of Sim.kadaver.list()) if (!c.carried && dist2(c.x, c.z, a.x, a.z) < P.find) find('k' + c.id, 'kadaver', c, `${a.name} hat ${Sim.kadaver.den(c)} gefunden (${where(c.x, c.z)}).`);
      for (const c of S.cows) if (!c.stall && c.state !== 'gone' && c.next !== 'gone' && dist2(c.x, c.z, a.x, a.z) < P.find) find('c' + c.id, 'vieh', c, `${a.name} hat die herrenlose ${c.name} gefunden (${where(c.x, c.z)}).`);
      for (const b of S.buildings) if (b.fire > 0 && dist2(b.x, b.z, a.x, a.z) < P.findFire) find('f' + b.id + ':' + S.day, 'brand', b, `${a.name} meldet Feuer – „${Sim.prop(b, 'name')}“ brennt!`);
    }
  }
  Sim.hooks.update.push((dt, S) => {
    const k = S.kampf; if (!k || !k.patrols || S.mode === 'menu') return;
    slowT -= dt; if (slowT <= 0) { slow(S, 0.5 - slowT); slowT = 0.5; }
    if (!k.patrols.length) return;
    const night = X.isNight(), alarm = kf.alarmed();
    for (const p of k.patrols) {
      const halt = alarm && !p.hold;   // Sturmgeläut: sammeln und Wache halten, wo man steht
      for (const m of p.members) {
        if (!m.on) continue;
        const a = Sim.getA(m.a), d = a && a.duty; if (!d || d.k !== 'wehr' || d.mode !== 'guard') continue;
        if (halt) { if (!m.halt) { m.halt = true; d.x = a.x; d.z = a.z; d.path = null; } continue; }
        m.halt = false;
        if (m.i >= p.pts.length) m.i = p.pts.length - 1;
        let wp = p.pts[m.i];
        if (p.members.length > 1) {   // jeder hat seinen Platz am Wegpunkt, damit keine zwei auf demselben Fleck stehen
          const j = p.members.indexOf(m), x = wp[0] + Math.sin(j * 2.4) * 1.3, z = wp[1] + Math.cos(j * 2.4) * 1.3;
          if (okPoint(x, z)) wp = [x, z];
        }
        if (d.auto) { m.at = false; d.x = wp[0]; d.z = wp[1]; continue; }   // im Gefecht – danach geht es zurück auf den Weg
        if (p.scout && S.foes.length) {   // Späher: stehen bleiben und beobachten
          const f = kf.ai.nearestFoe(a.x, a.z, P.sight, q => q.state !== 'flee');
          if (f) { d.x = a.x; d.z = a.z; d.path = null; kf.ai.face(a, f.x, f.z); a.anim = 'idle'; a.status = `Beobachtet ${akkOf(kf.defOf(f.kind))}`; m.at = false; continue; }
        }
        if (d.x !== wp[0] || d.z !== wp[1]) { d.x = wp[0]; d.z = wp[1]; }
        if (dist2(a.x, a.z, wp[0], wp[1]) <= 1.3) {
          if (!m.at) { m.at = true; m.wait = P.pause + (m.lag || 0); m.lag = 0; }
          a.status = 'Hält Umschau'; a.hd += dt * 1.2;
          if ((m.wait -= dt) <= 0) {
            m.at = false;
            const n = p.pts.length;
            if (p.loop) m.i = (m.i + 1) % n;
            else { if (m.i + m.dir < 0 || m.i + m.dir >= n) m.dir = -m.dir; m.i = clamp(m.i + m.dir, 0, n - 1); }
          }
        } else a.status = night ? `Geht Streife mit der Laterne („${p.name}“)` : `Geht Streife („${p.name}“)`;
      }
    }
  });

  return { set, preset, route, assign, update, clear, list: all, get, of, onDuty, warn, resting, SHIFTS };
})();
