// ---------------------------------------------------------------------------
// SAU (Logik): Schweinehaltung, Schlachten, Räucherkammer und Speck – das zweite große Handelsgut der Alm.
// Kein DOM, kein three.js – die Darstellung liegt in 6f_sau_view.js.
//
// Kette:  Sennerei → Molke (fällt bei jedem Laib an) → Saustall (Ferkel mästen) → Schlachten → Fleisch + Schmalz
//         → Räucherkammer (Fleisch + Holz + Zeit) → Speck (haltbar, Brettljause im Gasthaus, Speckknödel in der Almküche).
//
// Entscheidung „Ferkel kaufen": Ferkel sind – wie die Hennen – sofort da (ein Korb Ferkel kommt in der Kraxe herauf). Das geht auch im
//   Winter und ohne Händler, und kein Dutzend Wolfshappen muss einzeln den Saumpfad heraufwandern.
//
// Öffentliche API  Sim.sau:
//   pigs()                           alle Schweine (S.pigs)
//   buyPig(stallId) → bool           Ferkel kaufen (BALANCE.sau.price Taler) · pigBlock(stallId) → '' | Grund
//   addPig(stallId, opt) → Schwein   ohne Kosten einsetzen (Missionen, Tests; null, wenn der Stall voll ist); opt: { kg, sow, st: 'in' | 'out', name }
//   setWeight(id, kg)                Gewicht setzen (Tests, Missionen) · ripe(p) → schlachtreif?
//   slaughter(id | 'ripe', opt) → n  zum Schlachten vormerken (der Sauhirt erledigt es); 'ripe' = alle schlachtreifen außer Muttersauen.
//                                    opt.now = sofort und ohne Sauhirt (Missionen, Tests); unmark(id) nimmt die Vormerkung zurück
//   setAuto(stallId, opt)            Automatik: { on, kg (ab diesem Gewicht), keep (so viele Muttersauen bleiben), cold (nur Herbst/Winter – „Sautanz") }
//   auto(stallId) → { on, kg, keep, cold }
//   setSow(id, an)                   Schwein als Muttersau zurückhalten (wird nicht selbsttätig geschlachtet, wirft Ferkel)
//   setShut(stallId, an)             Schweine einsperren / wieder in den Auslauf lassen
//   feed() → { molke, trog, cap, pigs, perDay, days, mast, stage, stalls: [{ id, trog, cap, pigs, perDay, mast }] }   Futterlage
//   smokehouse(id) → { slots, hams: [0…1], raw, ready, fuel, smoking, paused: '' | 'holz' | 'wind' | 'leer', glut, safe }
//   setSafe(id, an)                  Räucherkammer: bei starkem Wind die Glut abdecken (kein Funkenflug, dafür ruht das Räuchern)
//   spark(id, warn = P.spark.warn)   Funkenflug an einer Räucherkammer auslösen (Missionen): nach der Vorwarnzeit brennt es, wenn niemand drosselt
//   smell(x, z) → 0…1                Geruchsbelastung durch Saustallungen an dieser Stelle
//   sicken(id?) → Schwein | null     Rotlauf ausbrechen lassen · treat(id) → bool (kostet 1 Medizin)
//   litter(sowId) → [Ferkel]         Wurf sofort auslösen (Missionen, Tests; nur soweit Platz ist)
//
// Bus-Ereignisse:
//   'pig:add' (schwein) · 'pig:grown' (schwein – schlachtreif geworden) · 'pig:lost' (schwein, ursache: 'wolf' | 'hunger' | 'krank' | 'abriss' | 'schlachtung')
//   'pig:litter' (sau, ferkel[]) · 'pig:grunt' (schwein) · 'pig:squeal' (schwein) · 'pig:sick' (schwein) · 'pig:cured' (schwein)
//   'slaughter' (schwein, { fleisch, schmalz }, bewohner | null) · 'smoked' (anzahl, gebäude, bewohner) · 'sau:feed' (stufe 0…3)
//   'sau:glut' (gebäude, an) · 'produced' ('molke' | 'fleisch' | 'schmalz' | 'speck', n, …) wie im Kern
//
// Zustand (alles JSON):
//   S.pigs = [{ id, name, stall, x, z, hd, st: 'in' | 'out' | 'home', t, mv, o (außerhalb des Auslaufs), wal (suhlt sich), path?, pi?,
//               kg, h (Hunger 0…1), sow, lit (Tage bis zum nächsten Wurf), mark (zum Schlachten vorgemerkt), sick (Resttage), big (Reife gemeldet), hue }]
//   S.sau  = { clock, stage (Hungerstufe 0…3), told: {}, sickT }
//   Saustall:       b.trog (Futter im Trog), b.mist (0…2), b.shut, b.auto ({ on, kg, keep, cold })
//   Räucherkammer:  b.hams ([Fortschritt 0…1]), b.fuel (Bretter in der Glut), b.safe, b.glut (Sekunden bis zum Brand, 0 = keiner droht)
//   Wohnhäuser:     b.stink (Abzug bei der Unterkunft durch einen nahen Saustall; der Kern zieht ihn in stepNeeds ab)
//   Statistik (Sim.stat): sau.gekauft, sau.ferkel (geboren), sau.max (meiste Schweine zugleich), sau.reif (schlachtreif geworden), sau.geschlachtet, sau.wolf, sau.verendet,
//     fed.molke (verfütterte Molke), sau.reste (verfütterte Abfälle), molke.weg (weggeschüttet), produced.molke/fleisch/schmalz/speck,
//     sold.speck (Kern), sau.holz (verräucherte Bretter), sau.funken (Brände durch Funkenflug)
//
// Kennzeichnungen in den Daten: BUILDINGS.saustall.pigs (Plätze), BUILDINGS.raeucherkammer.smoke (Haken – bewusst nicht „slots": das wäre der Käsekeller
//   des Kerns), SEASONS[k].sauFeed (Futterbedarf je Jahreszeit), Schwierigkeit: Sim.diff('sauFeed').
// ---------------------------------------------------------------------------
RES.molke = { name: 'Molke', perish: 720, group: 'rohstoff', use: 'Hauptfutter der Schweine.', from: 'Fällt in der Sennerei bei jedem Laib Käse an (nur mit Saustall aufgehoben).',
  when: S => (S.res.molke || 0) >= 1 || S.buildings.some(b => b.type === 'saustall') };
// when(S): „gibt es auf dieser Alm“ – vorher fehlt die Ware im Vorratsfenster, auf der Karte des Gasthauses und unter den Rezepten der Küche
const sauHas = (S, k, ...types) => (S.res[k] || 0) >= 1 || S.buildings.some(b => types.includes(b.type));
RES.fleisch = { name: 'Frischfleisch', perish: 540, group: 'nahrung', use: 'Wird zu Speck geräuchert, gebraten oder frisch gegessen – verdirbt rasch.', from: 'Schlachtung im Saustall.', when: S => sauHas(S, 'fleisch', 'saustall', 'raeucherkammer') };
RES.schmalz = { name: 'Schmalz', group: 'nahrung', use: 'Haltbares Fett: zum Essen und für den Schweinsbraten.', from: 'Schlachtung im Saustall.', when: S => sauHas(S, 'schmalz', 'saustall') };
RES.speck = { name: 'Speck', dish: true, group: 'nahrung', when: S => sauHas(S, 'speck', 'raeucherkammer'), use: 'Haltbar, nahrhaft, teuer – Brettljause im Gasthaus, Zutat für Speckknödel.', from: 'Räucherkammer (Fleisch, Holz und Zeit).' };
RES.knoedel = { name: 'Speckknödel', perish: 1080, dish: true, group: 'nahrung', when: S => sauHas(S, 'knoedel', 'raeucherkammer') || S.res.speck >= 1, use: 'Sehr nahrhaft, hebt die Stimmung, gut für Gäste.', from: 'Almküche (Speck, Mehl, Ei).' };
RES.braten = { name: 'Schweinsbraten', perish: 720, dish: true, group: 'nahrung', when: S => sauHas(S, 'braten', 'saustall') || S.res.fleisch >= 1, use: 'Das Festessen der Alm – macht aus Frischfleisch etwas, das einen Tag länger hält.', from: 'Almküche (Frischfleisch, Schmalz).' };
RES_ORDER.push('molke', 'fleisch', 'schmalz', 'speck', 'knoedel', 'braten');
FOOD.push(['fleisch', 3], ['schmalz', 2], ['speck', 5], ['knoedel', 8], ['braten', 11]);
Object.assign(BALANCE.prices, { fleisch: 5, schmalz: 4, speck: 18, knoedel: 13, braten: 14 });
// Almküche: Rezepte (28_hof.js – RECIPES steht dort; die Köchin kocht reihum, die Schalter liegen am Küchenfenster).
// Ein Rezept gilt erst als bekannt, wenn es sein Gericht auf dieser Alm gibt (RES.x.when)
if (typeof RECIPES !== 'undefined') RECIPES.push(
  { id: 'knoedel', n: 2, in: { speck: 1, mehl: 1, ei: 1 }, time: 12, verb: 'Dreht Speckknödel' },
  { id: 'braten', n: 1, in: { fleisch: 2, schmalz: 1 }, time: 16, verb: 'Brät einen Schweinsbraten' });
if (BALANCE.gaeste) BALANCE.gaeste.prices.speck = 28;   // Brettljause im Berggasthaus
// Preise je Jahreszeit: nach dem Winter ist Speck im Tal knapp, im Sommer will kaum einer Frischfleisch
SEASONS.fruehling.sell = Object.assign(SEASONS.fruehling.sell || {}, { speck: 1.15 }); SEASONS.sommer.sell = Object.assign(SEASONS.sommer.sell || {}, { fleisch: 0.8 });
SEASONS.fruehling.sauFeed = 1; SEASONS.sommer.sauFeed = 1; SEASONS.herbst.sauFeed = 1; SEASONS.winter.sauFeed = 1.35;   // im Winter brauchen sie mehr

BALANCE.sau = {
  price: 8,                                  // Taler je Ferkel
  kgBorn: 10, kgStart: 20, kgRipe: 90, kgMax: 130,   // Gewicht: frisch geworfen, gekauftes Ferkel, schlachtreif, ausgewachsen
  growPerDay: 24,                            // Zunahme in kg je Spieltag bei vollem Trog (Ferkel → schlachtreif in rund drei Tagen)
  feedPerDay: 2.6, feedSmall: 0.4,           // Futtereinheiten je ausgewachsener Sau und Spieltag; ein Ferkel braucht davon 40 %
  trog: 10, trip: 4,                         // Fassungsvermögen des Trogs; so viel Molke trägt der Sauhirt je Gang
  molkePerCheese: 1, molkeCap: 14,           // Molke je Laib Käse; so viel hebt man je Saustall höchstens auf (der Rest wird weggeschüttet)
  scraps: 0.5, spoiled: 0.5,                 // Futter je gekochtem Gericht (Küchenabfälle) und je verdorbenem Stück Vorrat
  mast: { season: 'herbst', share: 0.6, radius: 30, trees: 12 },   // Waldmast: im Herbst deckt naher Wald diesen Anteil des Futters
  starveDays: 5, recoverDays: 1.5, thinAt: 0.3, losePerDay: 7, kgMin: 8,   // Hunger: erst nach etwa fünf Tagen ohne Futter verendet ein Tier
  mistPerDay: 0.2, mistSlow: 0.2, muckTime: 5,          // Mist je Schwein und Tag (ab 1 mistet der Sauhirt aus); voller Mist bremst die Mast
  fleischPerKg: 1 / 12, schmalzPerKg: 1 / 50, slaughterTime: 9, sautanz: 14,   // Ausbeute, Dauer, Feststimmung beim Sautanz (Herbst/Winter)
  auto: { on: false, kg: 100, keep: 1, cold: false }, autoMeat: 4,   // die Automatik wartet, solange so viel Frischfleisch unverarbeitet liegt
  sowKg: 85, litterEvery: [1.2, 2], litter: [2, 4],     // Muttersau: alle ein bis zwei Tage ein Wurf von zwei bis vier Ferkeln (soweit Platz ist)
  speed: 1.0, dusk: 19.5, dawn: 5.5, wolfScare: 6, wolfKg: 45,     // erst wenn der Wolf so nah ist, drängen die Schweine in den Koben; er reißt nur Ferkel und Läufer unter 45 kg
  smokeTime: 300, fuelTime: 90, fuelMax: 4, hang: 8, woodKeep: 4,    // Räuchern: Sekunden je Seite, ein Brett glimmt 90 s, Nachlegen bis vier Bretter
  spark: { wind: 1.4, chance: 0.05, warn: 45 },         // Funkenflug: ab dieser Windstärke, Chance je windiger Minute (Endlosspiel), Vorwarnzeit
  stinkR: 22, stinkComfort: 22, stinkGuest: 12,         // Geruch: Reichweite, größter Abzug bei der Unterkunft, größter Abzug bei der Laune eines Gastes
  sick: { perDay: 0.05, days: 2, spread: 0.5, die: 0.3, lose: 4, immune: 6 },   // Rotlauf: Chance je Tag (ab drei Tieren), Dauer, Ansteckung je Tag, Sterberisiko
};
NAMES.sau = ['Berta', 'Wutzi', 'Rosa', 'Borstl', 'Schnuffi', 'Zenta', 'Mirzl', 'Specki', 'Fanni', 'Grunzl', 'Ringl', 'Susi', 'Hansi', 'Nandl', 'Rüssl', 'Kathi', 'Bärbl', 'Schorschl', 'Dicke', 'Lotti',
  'Wamperl', 'Trüffl', 'Evi', 'Poldi', 'Quirl', 'Moidl', 'Sefferl', 'Burgi', 'Hexl', 'Flori'];

BUILDINGS.saustall = { name: 'Saustall', size: [10, 8], h: 4.6, cost: { bretter: 12 }, buildTime: 10, worker: 'Sauhirt', look: 'knecht', pigs: 6, cat: 'vieh',
  desc: 'Koben mit Auslauf und Suhle. Schweine fressen, was auf der Alm abfällt – vor allem Molke aus der Sennerei. Der Sauhirt füttert, mistet aus und schlachtet. Riecht: besser mit Abstand zu Wohnhäusern und Gasthaus bauen.' };
BUILDINGS.raeucherkammer = { name: 'Räucherkammer', size: [5, 5], h: 5.6, cost: { bretter: 10 }, buildTime: 9, worker: 'Selcher', look: 'knecht', smoke: 8, cat: 'nahrung', annexOf: ['almhaus', 'wirtshaus'],
  desc: 'Der Selcher hängt Frischfleisch in den kalten Rauch. Nach geduldigem Räuchern wird daraus haltbarer Speck. Braucht laufend Holz – und Vorsicht bei Wind: Funken fliegen weit.' };
if (BUILDINGS.almhuette) BUILDINGS.raeucherkammer.annexOf.push('almhuette');
BUILD_ORDER.push('saustall', 'raeucherkammer');

(() => {
  const X = Sim.X, P = BALANCE.sau, DEF = BUILDINGS.saustall, HX = DEF.size[0] / 2, HZ = DEF.size[1] / 2;
  const S = () => Sim.S;
  const warn = (text, kind) => { if (S().mode !== 'menu') Bus.emit('toast', text, kind); };
  const isSty = b => !!b && b.type === 'saustall';
  const isSmoke = b => !!b && b.type === 'raeucherkammer';
  const stallOf = p => Sim.getB(p.stall);
  const pigsOf = b => S().pigs.filter(p => p.stall === b.id);
  const room = b => DEF.pigs - pigsOf(b).length;
  const stys = () => S().buildings.filter(b => isSty(b) && b.prog >= 1);
  const rnd = r => r[0] + Math.random() * (r[1] - r[0]);
  const ripe = p => p.kg >= P.kgRipe;
  const winter = s => !!s.seasons && s.season === 'winter';
  const dusk = () => !S().frozenClock && (S().clock >= P.dusk || S().clock < P.dawn);
  // Orte am Stall (Gebäudekoordinaten: Koben hinten, Auslauf vorn)
  const PEN = { x0: -4.1, x1: 4.1, z0: 0.6, z1: 3.3 }, DOOR = [-2.4, 0.5], GATE_IN = [0, 3.4], GATE_OUT = [0, HZ + 1.3], MUD = [2.5, 2.0], TROUGH = [-3.1, 2.9];
  const W = (b, p) => Sim.localToWorld(b, p[0], p[1]);
  // Der Trog im Auslauf (am Modell gemessen): Niemand liegt darin, und der Weg führt daran vorbei
  const TROG = [X.rectO([-4.25, -1.95, 2.9, 3.6])], imPferch = q => q[0] > PEN.x0 - 0.1 && q[0] < PEN.x1 + 0.1 && q[1] > PEN.z0 - 0.1 && q[1] < GATE_IN[1] + 0.1;
  const penSpot = b => { const q = X.heraus(TROG, [lerp(PEN.x0, PEN.x1, Math.random()), lerp(PEN.z0, PEN.z1, Math.random())], 0.7, imPferch); return W(b, q); };
  const penWeg = (p, b, q) => (X.eckenweg(TROG, X.toLocal(b, p.x, p.z), X.toLocal(b, q[0], q[1]), 0.5, imPferch) || []).map(e => W(b, e)).concat([q]);
  const mudSpot = b => Sim.localToWorld(b, MUD[0] + Math.random() * 1.2 - 0.6, MUD[1] + Math.random() * 0.9 - 0.45);

  // ------------------------------ Schweine ---------------------------------
  function addPig(stallId, opt = {}) {
    const b = Sim.getB(stallId), s = S(); if (!isSty(b) || room(b) <= 0) return null;
    const inside = opt.st === 'in', at = inside ? W(b, DOOR) : penSpot(b);
    const p = { id: s.nextId++, name: opt.name || X.freshName(NAMES.sau, s.pigs.map(q => q.name)), stall: b.id, x: at[0], z: at[1], hd: Math.random() * TAU, st: inside ? 'in' : 'out',
      t: Math.random() * 4, mv: false, o: false, wal: false, kg: opt.kg === undefined ? P.kgStart : opt.kg, h: 0, sow: false, mark: false, hue: Math.floor(Math.random() * 3) };
    if (ripe(p)) p.big = true;
    s.pigs.push(p);
    if (opt.sow) setSow(p.id, true);
    if (s.pigs.length > Sim.stat('sau.max')) Sim.addStat('sau.max', s.pigs.length - Sim.stat('sau.max'));
    Bus.emit('pig:add', p); return p;
  }
  function pigBlock(stallId) {
    const b = Sim.getB(stallId);
    if (!isSty(b) || !X.done(b)) return 'Der Saustall ist noch nicht fertig.';
    if (room(b) <= 0) return `Der Stall ist voll (${DEF.pigs} Schweine) – schlachte oder baue einen weiteren Saustall.`;
    if (S().res.taler < P.price) return `Zu wenig Taler (${Math.floor(S().res.taler)} von ${P.price}).`;
    return '';
  }
  function buyPig(stallId) {
    if (pigBlock(stallId)) return false;
    S().res.taler -= P.price; Sim.addStat('sau.gekauft', 1);
    return !!addPig(stallId);
  }
  const getPig = id => S().pigs.find(p => p.id === id) || null;
  function removePig(p, cause) {
    const s = S(), i = s.pigs.indexOf(p); if (i < 0) return false;
    s.pigs.splice(i, 1);
    for (const a of s.agents) if (a.plan.some(st => st.pig === p.id)) a.plan = [];
    Bus.emit('pig:lost', p, cause); return true;
  }
  function setWeight(id, kg) {
    const p = getPig(id); if (!p) return false;
    p.kg = clamp(kg, P.kgMin, P.kgMax); grownCheck(p); return true;
  }
  function grownCheck(p) {
    if (ripe(p) && !p.big) { p.big = true; Sim.addStat('sau.reif', 1); Bus.emit('pig:grown', p); }
    else if (!ripe(p) && p.big && p.kg < P.kgRipe - 8) p.big = false;
  }
  function setSow(id, on) {
    const p = getPig(id); if (!p) return false;
    p.sow = !!on; if (p.sow) { p.mark = false; if (p.lit === undefined) p.lit = rnd(P.litterEvery); }
    return true;
  }
  function setShut(stallId, on) { const b = Sim.getB(stallId); if (isSty(b)) b.shut = !!on; }

  // Bewegung: tagsüber im Auslauf (wühlen, suhlen, dösen), im Herbst bei Waldmast auch draußen vor dem Gatter
  function sendHome(p, b) {
    p.path = (p.o ? [W(b, GATE_OUT), W(b, GATE_IN)] : []).concat([W(b, DOOR)]);
    p.pi = 0; p.st = 'home'; p.mv = true; p.wal = false;
  }
  function wander(p, b, s) {
    const mast = mastOn(s, b) && !b.shut;
    if (p.o) {
      const q = mast && Math.random() < 0.7 ? outSpot(b) : null;
      if (q) { p.path = [q]; } else { p.path = [W(b, GATE_OUT), W(b, GATE_IN), penSpot(b)]; p.back = true; }
    } else {
      const q = mast && Math.random() < 0.4 ? outSpot(b) : null;
      if (q) { p.path = penWeg(p, b, W(b, GATE_IN)).concat([W(b, GATE_OUT), q]); p.o = true; }
      else if (s.season !== 'winter' && Math.random() < 0.3) { p.path = penWeg(p, b, mudSpot(b)); p.mud = true; }
      else p.path = penWeg(p, b, penSpot(b));
    }
    p.pi = 0; p.mv = true; p.wal = false;
  }
  function outSpot(b) {
    const g = W(b, GATE_OUT);
    for (let i = 0; i < 6; i++) {
      const q = Sim.localToWorld(b, Math.random() * 16 - 8, HZ + 2.5 + Math.random() * 9);
      if (Terrain.inPlay(q[0], q[1]) && !Terrain.isWater(q[0], q[1]) && !X.blocked(q[0], q[1]) && X.los(g[0], g[1], q[0], q[1])) return q;
    }
    return null;
  }
  function stepPig(p, dt, s, inAll) {
    const b = stallOf(p); if (!b) return;
    const fire = b.fire > 0, wantIn = !fire && (inAll || !!b.shut || !!wolfNear(p));
    if (p.st === 'in') {
      if (wantIn) return;
      p.t -= dt; if (p.t > 0 && !fire) return;
      const d = W(b, DOOR); p.x = d[0]; p.z = d[1]; p.st = 'out'; p.o = false; p.path = [penSpot(b)]; p.pi = 0; p.mv = true;
      return;
    }
    if (p.st === 'home') {
      if (!p.path || X.follow(p, p.path, P.speed * 1.8, dt)) { delete p.path; delete p.pi; p.st = 'in'; p.mv = false; p.o = false; p.back = false; p.t = 1 + Math.random() * 4; }
      return;
    }
    if (wantIn) { sendHome(p, b); return; }
    if (p.mv) {
      if (!p.path || X.follow(p, p.path, P.speed * (p.kg < 45 ? 1.4 : 1), dt)) {
        p.mv = false; delete p.path; delete p.pi; p.t = 4 + Math.random() * 10;
        if (p.back) { p.back = false; p.o = false; }
        if (p.mud) { p.mud = false; p.wal = true; p.t += 6; }
      }
      return;
    }
    p.t -= dt;
    if (p.t <= 0) wander(p, b, s);
    else if (Math.random() < dt * 0.035) Bus.emit('pig:grunt', p);
  }

  // --------------------------------- Wölfe ---------------------------------
  // Wölfe holen Ferkel und Läufer aus dem Auslauf (Öffnung Sim.kampf.lures – kleine Beute, nur wenn kein Vieh auf der Weide steht).
  // Große Sauen sind ihnen zu wehrhaft, und im Koben ist jedes Tier sicher. Kommt ein Wolf nahe, drängen die Schweine hinein.
  let wolves = [];
  const wolfNear = p => { for (const f of wolves) if (dist2(f.x, f.z, p.x, p.z) < P.wolfScare) return f; return null; };
  const guardOf = p => S().agents.find(a => !a.asleep && !X.imHaus(a) && !a.arriving && dist2(a.x, a.z, p.x, p.z) < 5);
  // Der Auslauf liegt im (für Wege gesperrten) Grundriss: Der Wolf schnappt das Ferkel durch den Zaun – sein Ziel ist der Punkt außen am Gatter
  function fencePoint(p, b) {
    if (p.o) return [p.x, p.z];
    const a = -b.rot * Math.PI / 2, c = Math.cos(a), sn = Math.sin(a), dx = p.x - b.x, dz = p.z - b.z, lx = dx * c + dz * sn;
    return Sim.localToWorld(b, clamp(lx, -HX + 0.5, HX - 0.5), HZ + 1.1);
  }
  function wolfTake(p, f) {
    const s = S(); if (!s.pigs.includes(p) || p.st === 'in') return false;
    removePig(p, 'wolf'); Sim.addStat('sau.wolf', 1); Bus.emit('pig:squeal', p);
    warn(`Ein Wolf hat ${p.kg < 45 ? 'ein Ferkel' : 'ein Schwein'} aus dem Auslauf gerissen! Sperr die Schweine ein, solange das Rudel ums Gehöft streicht.`, 'warn');
    return true;
  }
  if (Sim.kampf && Sim.kampf.lures) Sim.kampf.lures.push(s => (s.pigs || []).filter(p => p.st !== 'in' && p.kg < P.wolfKg && !guardOf(p)).map(p => {
    const b = stallOf(p), q = b ? fencePoint(p, b) : [p.x, p.z];
    return { x: q[0], z: q[1], kind: 'ferkel', take: f => wolfTake(p, f) };
  }));

  // -------------------------------- Futter ---------------------------------
  // Molke: fällt bei jedem Laib Käse an (der Kern meldet ihn über Bus 'produced'). Ohne Saustall wird sie einfach weggeschüttet –
  // das Tutorial und jede Alm ohne Schweine merken davon nichts.
  Bus.on('produced', (res, n) => {
    const s = S(); if (res !== 'kaese' || !s || !s.pigs) return;
    const m = n * P.molkePerCheese, cap = stys().length * P.molkeCap, add = Math.max(0, Math.min(m, cap - (s.res.molke || 0)));
    if (add > 0) { s.res.molke = (s.res.molke || 0) + add; Sim.addStat('produced.molke', add); }
    if (m - add > 0) Sim.addStat('molke.weg', m - add);
  });
  // Reste in den Trog des Stalls, der am wenigsten hat
  function scraps(n) {
    const list = stys().filter(b => pigsOf(b).length); if (!list.length || !(n > 0)) return 0;
    const b = list.sort((p, q) => (p.trog || 0) - (q.trog || 0))[0], add = Math.min(n, P.trog - (b.trog || 0));
    if (add <= 0) return 0;
    b.trog = (b.trog || 0) + add; Sim.addStat('sau.reste', add); return add;
  }
  // Verdorbenes geht an die Schweine statt auf den Mist (saure Molke nicht – die war ohnehin für sie gedacht), Küchenabfälle ebenso
  Bus.on('spoiled', (k, n) => { if (S() && S().pigs && k !== 'molke') scraps(n * P.spoiled); });
  Bus.on('cooked', () => { if (S() && S().pigs) scraps(P.scraps); });

  // Waldmast: im Herbst fressen die Schweine unter den Bäumen, wenn genug Wald beim Stall steht (je Stall alle paar Sekunden neu gezählt)
  const mastCache = new Map();
  function forestNear(b) {
    let c = mastCache.get(b.id);
    if (!c || S().t - c.t > 6 || S().t < c.t) { c = { t: S().t, n: X.treesNear(b.x, b.z, P.mast.radius).length }; mastCache.set(b.id, c); }
    return c.n;
  }
  const mastOn = (s, b) => s.season === P.mast.season && !X.isNight() && s.weather.rain < 0.5 && forestNear(b) >= P.mast.trees;
  const feedFactor = s => (SEASONS[s.season].sauFeed || 1) * Sim.diff('sauFeed');
  const needOf = p => P.feedPerDay * (P.feedSmall + (1 - P.feedSmall) * clamp((p.kg - P.kgBorn) / (P.kgRipe - P.kgBorn), 0, 1));
  function feed() {
    const s = S(), f = feedFactor(s); let trog = 0, cap = 0, perDay = 0, mast = false;
    const stalls = stys().map(b => {
      const pigs = pigsOf(b), m = mastOn(s, b) && !b.shut, pd = pigs.reduce((n, p) => n + needOf(p), 0) * f * (m ? 1 - P.mast.share : 1);
      trog += b.trog || 0; cap += P.trog; perDay += pd; mast = mast || m;
      return { id: b.id, trog: b.trog || 0, cap: P.trog, pigs: pigs.length, perDay: pd, mast: m };
    });
    const molke = Math.floor(s.res.molke || 0);
    return { molke, trog, cap, pigs: s.pigs.length, perDay, days: perDay ? (trog + molke) / perDay : Infinity, mast, stage: s.sau.stage, stalls };
  }
  function die(p, cause) {
    const b = stallOf(p);
    if (!p.o && b) { const d = Sim.localToWorld(b, GATE_OUT[0] + (p.id % 5 - 2) * 0.7, GATE_OUT[1] + 0.4); p.x = d[0]; p.z = d[1]; }   // vors Gatter gezogen: der Auslauf ist für Wege gesperrt
    removePig(p, cause); Sim.addStat('sau.verendet', 1);
    if (Sim.kadaver) Sim.kadaver.add('sau', p.x, p.z, { name: p.name, hue: p.hue, seed: p.id, hd: p.hd, cause: cause === 'krank' ? 'plague' : 'hunger', tainted: cause === 'krank', kg: p.kg });
    warn(cause === 'krank' ? `${p.name} ist am Rotlauf verendet.` : `${p.name} ist im Saustall verhungert.`, 'warn');
  }
  // Mast, Hunger, Mist, Würfe – einmal je Sekunde, gerechnet in Spieltagen (dd)
  function stepHerd(s, dd) {
    if (!(dd > 0)) return;
    const f = feedFactor(s); let worst = 0, unfed = false;
    for (const b of s.buildings) {
      if (!isSty(b) || b.prog < 1) continue;
      const pigs = pigsOf(b); if (!pigs.length) { if (b.mist > 0) b.mist = Math.max(0, b.mist - dd * 0.5); continue; }
      const mast = mastOn(s, b) && !b.shut ? P.mast.share : 0;
      let need = 0; for (const p of pigs) need += needOf(p) * f * dd * (1 - mast);
      const got = Math.min(need, b.trog || 0), share = need > 0 ? got / need : 1, fed = mast + (1 - mast) * share;   // fed = Anteil des Bedarfs, der gedeckt ist
      b.trog = Math.max(0, (b.trog || 0) - got); if (b.trog < 1e-6) b.trog = 0;
      b.mist = Math.min(2, (b.mist || 0) + pigs.length * P.mistPerDay * dd);
      const slow = 1 - P.mistSlow * clamp(b.mist - 1, 0, 1);
      for (const p of pigs) {
        if (p.sick > 0) continue;   // Krankheit: stepSick
        if (fed < 0.5) p.h = Math.min(1, (p.h || 0) + dd / P.starveDays * (1 - fed) * (0.85 + ((p.id * 7) % 5) * 0.075));
        else if (p.h > 0) p.h = Math.max(0, p.h - dd / P.recoverDays * fed);
        if (p.h >= 1) { die(p, 'hunger'); continue; }
        if (p.h > P.thinAt) p.kg = Math.max(P.kgMin, p.kg - P.losePerDay * dd);
        else if (p.kg < P.kgMax) p.kg = Math.min(P.kgMax, p.kg + P.growPerDay * dd * fed * slow * (p.kg > P.kgRipe ? 0.45 : 1));
        grownCheck(p);
        worst = Math.max(worst, p.h || 0);
        if (p.sow && p.kg >= P.sowKg && p.h < P.thinAt) {
          p.lit = (p.lit === undefined ? rnd(P.litterEvery) : p.lit) - dd;
          if (p.lit <= 0) { if (room(b) > 0) litter(p.id); else { p.lit = 0; tell('wurf', `${p.name} würde werfen – aber im Saustall ist kein Platz für Ferkel.`); } }
        }
      }
      if (fed < 0.5) unfed = true;
    }
    // Warnungen mit Vorlauf: leerer Trog → die Tiere magern ab → sie verenden bald
    const Y = s.sau, stage = worst >= 0.75 ? 3 : worst > P.thinAt ? 2 : unfed && worst > 0.06 ? 1 : worst < 0.03 && !unfed ? 0 : Math.min(Y.stage, 1);
    if (stage !== Y.stage) {
      if (stage > Y.stage) warn(stage === 1 ? 'Der Sautrog ist leer! Die Schweine wachsen nicht mehr – sie brauchen Molke aus der Sennerei, Küchenabfälle oder im Herbst den Wald.'
        : stage === 2 ? 'Die Schweine hungern und magern ab. Ohne Futter verenden sie in ein paar Tagen – füttern oder schlachten!'
        : 'Die Schweine sind am Verhungern! Schlachte sie, bevor sie verenden.', 'warn');
      Y.stage = stage; Bus.emit('sau:feed', stage);
    }
  }
  // Hinweise höchstens einmal am Tag je Anlass (once: nur ein einziges Mal)
  function tell(key, text, kind, once) { const Y = S().sau; if (Y.told[key] === S().day || Y.told[key] === -1) return; Y.told[key] = once ? -1 : S().day; warn(text, kind === undefined ? 'warn' : kind || undefined); }
  function litter(sowId) {
    const p = getPig(sowId), b = p && stallOf(p); if (!p || !b) return [];
    const want = Math.round(rnd(P.litter)), n = Math.min(room(b), want), out = [];
    p.lit = rnd(P.litterEvery) * Math.max(0.3, n / want);   // fiel der Wurf aus Platzmangel klein aus, kommt der nächste früher
    for (let i = 0; i < n; i++) { const q = addPig(b.id, { kg: P.kgBorn, st: p.st === 'in' ? 'in' : 'out' }); if (q) { if (p.st !== 'in') { q.x = p.x + Math.random() - 0.5; q.z = p.z + Math.random() - 0.5; } out.push(q); } }
    if (out.length) { Sim.addStat('sau.ferkel', out.length); Bus.emit('pig:litter', p, out); warn(`${p.name} hat ${out.length === 1 ? 'ein Ferkel' : out.length + ' Ferkel'} geworfen!`, 'good'); }
    return out;
  }

  // ------------------------------- Rotlauf ---------------------------------
  // Eine kleine eigene Krankheit (die Viehseuche des Ereignis-Moduls ist fest auf Kühe gebaut): Ein krankes Schwein frisst nicht, nimmt ab und
  // lässt sich nicht schlachten; nach zwei Tagen ist es durch – oder verendet. Medizin heilt sofort. Von selbst nur im Endlosspiel.
  function sicken(id) {
    const s = S(), list = s.pigs.filter(p => !(p.sick > 0) && !(p.immune > 0)), p = id ? getPig(id) : list[Math.floor(Math.random() * list.length)];
    if (!p || p.sick > 0 || p.immune > 0) return null;
    p.sick = P.sick.days; p.mark = false; Bus.emit('pig:sick', p);
    tell('rotlauf', `${p.name} hat den Rotlauf! Kranke Schweine stecken die anderen im Stall an – gib Medizin (Saustall anwählen) oder warte es ab.`);
    return p;
  }
  function treat(id) {
    const p = getPig(id), s = S(); if (!p || !(p.sick > 0) || !(s.res.medizin >= 1)) return false;
    s.res.medizin -= 1; cure(p); return true;
  }
  function cure(p) { delete p.sick; p.immune = P.sick.immune; Bus.emit('pig:cured', p); }
  function stepSick(s, dd) {
    if (!(dd > 0)) return;
    for (const p of s.pigs.slice()) {
      if (p.immune > 0) { p.immune -= dd; if (p.immune <= 0) delete p.immune; }
      if (!(p.sick > 0)) continue;
      p.kg = Math.max(P.kgMin, p.kg - P.sick.lose * dd); p.sick -= dd;
      if (Math.random() < P.sick.spread * dd) { const o = s.pigs.find(q => q.stall === p.stall && q !== p && !(q.sick > 0) && !(q.immune > 0)); if (o) { o.sick = P.sick.days; o.mark = false; Bus.emit('pig:sick', o); } }
      if (p.sick <= 0) { if (Math.random() < P.sick.die * (p.kg < 40 ? 1.5 : 1)) die(p, 'krank'); else cure(p); }
    }
    if (s.mode !== 'endless' || s.pigs.length < 3) return;
    if (Sim.events && Sim.events.busy && Sim.events.busy()) return;
    const dirty = s.buildings.some(b => isSty(b) && b.mist >= 1.5) ? 2 : 1;
    if (!s.pigs.some(p => p.sick > 0) && Math.random() < P.sick.perDay * dd * dirty * Sim.diff('plague')) sicken();
  }

  // ------------------------------ Schlachten -------------------------------
  const autoOf = b => Object.assign({}, P.auto, b.auto || {});
  function setAuto(stallId, opt) {
    const b = Sim.getB(stallId); if (!isSty(b)) return false;
    const a = autoOf(b), o = opt || {};
    if (o.on !== undefined) a.on = !!o.on;
    if (o.kg !== undefined) a.kg = clamp(Math.round(o.kg), 40, P.kgMax);
    if (o.keep !== undefined) a.keep = clamp(Math.round(o.keep), 0, DEF.pigs);
    if (o.cold !== undefined) a.cold = !!o.cold;
    b.auto = a; return true;
  }
  const coldSeason = s => s.season === 'herbst' || s.season === 'winter';
  const yieldOf = p => ({ fleisch: Math.max(1, Math.round(p.kg * P.fleischPerKg)), schmalz: Math.round(p.kg * P.schmalzPerKg) });
  // Welches Schwein dieses Stalls als nächstes geschlachtet wird: Vorgemerkte zuerst, dann die Automatik (hält Muttersauen zurück)
  function nextVictim(b) {
    const s = S(), pigs = pigsOf(b).filter(p => !(p.sick > 0));
    const m = pigs.filter(p => p.mark).sort((p, q) => q.kg - p.kg)[0]; if (m) return m;
    const a = autoOf(b); if (!a.on || (a.cold && !coldSeason(s)) || (s.res.fleisch || 0) >= P.autoMeat) return null;
    // fehlen Muttersauen, bleiben die schwersten reifen Tiere als solche zurück
    let sows = pigsOf(b).filter(p => p.sow).length;
    const cand = pigs.filter(p => !p.sow && p.kg >= Math.min(a.kg, P.kgMax - 1)).sort((p, q) => q.kg - p.kg);
    while (sows < a.keep && cand.length) { setSow(cand.shift().id, true); sows++; }
    return cand[0] || null;
  }
  function butcher(p, a) {
    const s = S(), y = yieldOf(p);
    if (!removePig(p, 'schlachtung')) return null;
    s.res.fleisch = (s.res.fleisch || 0) + y.fleisch; s.res.schmalz = (s.res.schmalz || 0) + y.schmalz;
    Sim.addStat('produced.fleisch', y.fleisch); if (y.schmalz) Sim.addStat('produced.schmalz', y.schmalz); Sim.addStat('sau.geschlachtet', 1);
    Bus.emit('produced', 'fleisch', y.fleisch, a || p); if (y.schmalz) Bus.emit('produced', 'schmalz', y.schmalz, a || p);
    if (coldSeason(s) && s.seasons) s.festBoost = Math.max(s.festBoost, P.sautanz);   // Sautanz: Schlachtfest in der kalten Zeit
    Bus.emit('slaughter', p, y, a || null);
    if (!coldSeason(s) && s.seasons) tell('sommerfleisch', 'Geschlachtet! In der warmen Jahreszeit verdirbt Frischfleisch schnell – gleich räuchern, braten oder verkaufen.', '', true);
    return y;
  }
  function slaughter(ref, opt = {}) {
    const s = S(); let list;
    if (ref === 'ripe') list = s.pigs.filter(p => ripe(p) && !p.sow && !(p.sick > 0));
    else { const p = getPig(ref); list = p && !(p.sick > 0) ? [p] : []; }
    if (opt.now) { let n = 0; for (const p of list) if (butcher(p, null)) n++; return n; }
    for (const p of list) p.mark = true;
    return list.length;
  }
  const unmark = id => { const p = getPig(id); if (p) p.mark = false; return !!p; };

  // ------------------------------- Sauhirt ---------------------------------
  X.GEWITTER.saustall = X.GEWITTER.raeucherkammer = { drin: true };   // das Vieh will auch bei Gewitter versorgt sein
  X.PLANNERS.saustall = (a, b) => {
    if (a.base === 'knecht' && a.look !== 'sauhirt') { a.look = 'sauhirt'; Bus.emit('agent:look', a); }
    const s = S(), d = Sim.doorOf(b), pigs = pigsOf(b), g = W(b, GATE_OUT);
    const near = dist2(a.x, a.z, d[0], d[1]) < 3;
    if (!pigs.length) return near ? [X.wait(4, 'Wartet auf Ferkel')] : [X.go(d[0], d[1], 'Geht zum Saustall')];
    const v = nextVictim(b);
    if (v) return [X.go(g[0], g[1], 'Holt ' + v.name + ' aus dem Koben'), X.anim('work', P.slaughterTime, 'Schlachtet ' + v.name, { busy: b.id, fx: b.x, fz: b.z, pig: v.id }), X.act('sauSlaughter', { pig: v.id, b: b.id })];
    // Füttern: Molke holen, wo sie anfällt (nächste Sennerei), sonst an der Lagerstelle
    if ((b.trog || 0) <= P.trog - 2 && (s.res.molke || 0) >= 1) {
      const src = X.nearestB('sennerei', b.x, b.z) || X.depot(b.x, b.z), sd = src ? Sim.doorOf(src) : d, t = W(b, GATE_OUT);
      return [X.go(sd[0], sd[1], 'Holt Molke'), X.act('carry', { what: 'milch' }), X.go(t[0], t[1], 'Trägt Molke zum Saustall'),
        X.anim('gather', 2.5, 'Füllt den Trog', { busy: b.id, fx: b.x, fz: b.z }), X.act('sauFeed', { b: b.id })];
    }
    if ((b.mist || 0) >= 1) return [X.go(g[0], g[1], 'Geht zum Koben'), X.anim('work', P.muckTime, 'Mistet aus', { busy: b.id, fx: b.x, fz: b.z }), X.act('sauMuck', { b: b.id })];
    const wantIn = dusk() || s.weather.rain > 0.5 || winter(s) || b.shut;
    if (wantIn && pigs.some(p => p.st === 'out')) return [X.go(g[0], g[1], 'Treibt die Schweine in den Koben'), X.wait(2, 'Treibt die Schweine in den Koben')];
    if (!near) return [X.go(d[0] + Math.random() * 2 - 1, d[1], 'Geht zum Saustall')];
    return [X.wait(3 + Math.random() * 3, (b.trog || 0) < 1 ? (pigs.some(p => mastOn(s, b)) ? 'Hütet die Schweine bei der Waldmast' : 'Der Trog ist leer – wartet auf Molke') : 'Schaut nach den Schweinen')];
  };
  X.ACTIONS.sauFeed = (a, st) => {
    const s = S(), b = Sim.getB(st.b); a.carry = null; if (!isSty(b)) return;
    const n = Math.min(P.trip, Math.floor(s.res.molke || 0), Math.floor(P.trog - (b.trog || 0) + 0.999));
    if (n <= 0) return;
    s.res.molke -= n; b.trog = Math.min(P.trog, (b.trog || 0) + n); Sim.addStat('fed.molke', n);
  };
  X.ACTIONS.sauMuck = (a, st) => { const b = Sim.getB(st.b); if (isSty(b)) b.mist = 0; };
  X.ACTIONS.sauSlaughter = (a, st) => {
    const p = getPig(st.pig); if (!p || p.sick > 0) return;
    Bus.emit('pig:squeal', p); butcher(p, a);
  };

  // ----------------------------- Räucherkammer -----------------------------
  const SM = BUILDINGS.raeucherkammer;
  const hamsOf = b => b.hams || (b.hams = []);
  const windy = s => s.weather.wind >= P.spark.wind;
  // Brennholz: Ohne besetzte Holzfällerhütte bleiben die Bretter für eine neue liegen (wie beim Heizen im Kern)
  function woodFree(s) {
    const cutter = s.buildings.some(b => b.type === 'holzfaeller' && Sim.usable(b) && b.worker);
    return Math.floor(s.res.bretter || 0) - (cutter ? 0 : Math.max(P.woodKeep, (BUILDINGS.holzfaeller.cost || {}).bretter || 0));
  }
  function smokeState(b) {
    const s = S(), hams = hamsOf(b), raw = hams.filter(h => h < 1).length;
    const paused = !raw ? 'leer' : !(b.fuel > 0) ? 'holz' : b.safe && windy(s) ? 'wind' : '';
    return { slots: SM.smoke, hams: hams.slice(), raw, ready: hams.length - raw, fuel: b.fuel || 0, smoking: Sim.usable(b) && !paused, paused, glut: b.glut || 0, safe: !!b.safe };
  }
  function smokehouse(id) { const b = Sim.getB(id); return isSmoke(b) ? smokeState(b) : null; }
  function setSafe(id, on) { const b = Sim.getB(id); if (!isSmoke(b)) return false; b.safe = !!on; return true; }
  function burn(b, s) {
    b.glut = 0; Bus.emit('sau:glut', b, false);
    const id = b.host || b.id;
    if (Sim.events && Sim.events.ignite && Sim.events.ignite(id, 'selchen')) { Sim.addStat('sau.funken', 1); warn('Funken aus der Räucherkammer haben das Dach erwischt!', 'warn'); return true; }
    return false;
  }
  function spark(id, lead) {
    const b = Sim.getB(id), s = S(); if (!isSmoke(b) || b.prog < 1) return false;
    const t = lead === undefined ? P.spark.warn : lead;
    if (t <= 0) return burn(b, s);
    b.glut = t; b.forced = true; Bus.emit('sau:glut', b, true);
    warn('Der Wind fährt in die Räucherkammer – Funken stieben aus dem Rauchabzug! Deck die Glut ab (Räucherkammer anwählen), sonst brennt bald das Dach.', 'warn');
    return true;
  }
  function stepSmoke(b, dt, s, tick) {
    const hams = hamsOf(b), st = smokeState(b);
    if (st.smoking) {
      for (let i = 0; i < hams.length; i++) if (hams[i] < 1) hams[i] = Math.min(1, hams[i] + dt / P.smokeTime);
      b.fuel = Math.max(0, (b.fuel || 0) - dt / P.fuelTime);
      b.busyT = 0.6; const h = b.host && Sim.getB(b.host); if (h) h.busyT = 0.6;   // es raucht sichtbar (auch nachts)
    }
    // Funkenflug: droht nur, solange es bei starkem Wind raucht. Abdecken (b.safe), Regen oder nachlassender Wind wenden ihn ab.
    if (b.glut > 0) {
      const off = b.safe || !st.smoking && !b.forced || s.weather.rain > 0.5 || (!b.forced && !windy(s));
      if (off) { b.glut = 0; b.forced = false; Bus.emit('sau:glut', b, false); warn(b.safe ? 'Die Glut in der Räucherkammer ist abgedeckt – kein Funke fliegt mehr.' : 'Der Funkenflug an der Räucherkammer hat sich gelegt.', 'good'); }
      else { b.glut -= dt; if (b.glut <= 0) { b.forced = false; burn(b, s); } }
    } else if (tick && st.smoking && windy(s) && s.mode === 'endless' && !(b.fire > 0) && Math.random() < P.spark.chance / 60 * Sim.diff('events')
      && !(Sim.events && Sim.events.busy && Sim.events.busy())) { spark(b.id); b.forced = false; }
  }
  X.PLANNERS.raeucherkammer = (a, b) => {
    if (a.base === 'knecht' && a.look !== 'selcher') { a.look = 'selcher'; Bus.emit('agent:look', a); }
    const s = S(), d = Sim.doorOf(b), dep = X.depot(b.x, b.z), sd = dep ? Sim.doorOf(dep) : d, st = smokeState(b), far = dist2(sd[0], sd[1], d[0], d[1]) > 3;
    const walk = (to, text) => far || dist2(a.x, a.z, to[0], to[1]) > 2.5 ? [X.go(to[0], to[1], text)] : [];
    if (st.ready) return walk(d, 'Geht zur Räucherkammer').concat([X.anim('work', 3, 'Nimmt den fertigen Speck vom Haken', { busy: b.id, fx: b.x, fz: b.z }), X.act('smokeTake', { b: b.id })]);
    const free = SM.smoke - st.hams.length, meat = Math.floor(s.res.fleisch || 0);
    if ((st.raw || (free > 0 && meat >= 1)) && st.fuel < 0.5) {
      if (woodFree(s) >= 1) return walk(sd, 'Holt Holz zum Räuchern').concat([X.act('carry', { what: 'stamm' })], walk(d, 'Trägt Holz zur Räucherkammer'), [X.anim('work', 2, 'Legt Buchenscheite nach', { busy: b.id, fx: b.x, fz: b.z }), X.act('smokeFuel', { b: b.id })]);
      return walk(d, 'Geht zur Räucherkammer').concat([X.wait(3, 'Kein Holz zum Räuchern!')]);
    }
    if (free > 0 && meat >= 1) return walk(sd, 'Holt Frischfleisch').concat([X.act('carry', { what: 'korb' })], walk(d, 'Trägt Fleisch zur Räucherkammer'), [X.anim('work', 4, 'Hängt Fleisch in den Rauch', { busy: b.id, fx: b.x, fz: b.z }), X.act('smokeHang', { b: b.id })]);
    if (X.gewitter() && dist2(a.x, a.z, d[0], d[1]) <= 2.5) return [X.wait(3, st.paused === 'wind' ? 'Glut abgedeckt – wartet, bis der Wind nachlässt' : st.raw ? 'Hütet die Glut' : 'Wartet auf Frischfleisch')];
    return walk(d, 'Geht zur Räucherkammer').concat([X.wait(3, st.paused === 'wind' ? 'Glut abgedeckt – wartet, bis der Wind nachlässt' : st.raw ? 'Hütet die Glut' : 'Wartet auf Frischfleisch')]);
  };
  X.ACTIONS.smokeFuel = (a, st) => {
    const s = S(), b = Sim.getB(st.b); a.carry = null; if (!isSmoke(b)) return;
    const n = Math.min(woodFree(s), Math.max(1, P.fuelMax - Math.ceil(b.fuel || 0))); if (n < 1) return;
    s.res.bretter -= n; b.fuel = (b.fuel || 0) + n; Sim.addStat('burned.bretter', n); Sim.addStat('sau.holz', n);
  };
  X.ACTIONS.smokeHang = (a, st) => {
    const s = S(), b = Sim.getB(st.b); a.carry = null; if (!isSmoke(b)) return;
    const hams = hamsOf(b), n = Math.min(SM.smoke - hams.length, Math.floor(s.res.fleisch || 0), P.hang);
    for (let i = 0; i < n; i++) hams.push(0);
    if (n > 0) s.res.fleisch -= n;
  };
  X.ACTIONS.smokeTake = (a, st) => {
    const s = S(), b = Sim.getB(st.b); if (!isSmoke(b)) return;
    const hams = hamsOf(b); let n = 0;
    for (let i = hams.length - 1; i >= 0; i--) if (hams[i] >= 1) { hams.splice(i, 1); n++; }
    if (!n) return;
    s.res.speck = (s.res.speck || 0) + n; Sim.addStat('produced.speck', n);
    Bus.emit('produced', 'speck', n, a); Bus.emit('smoked', n, b, a);
  };

  // -------------------------------- Geruch ---------------------------------
  // Ein belegter Saustall riecht: Wohnhäuser in der Nähe verlieren an Unterkunftswert (b.stink, der Kern zieht es ab), Gäste eines nahen
  // Gasthauses kommen schlechter gelaunt an. Der Abstand zählt (linear bis P.stinkR), ein voller und ungemisteter Stall riecht stärker.
  function smell(x, z, skip) {
    let v = 0;
    for (const b of S().buildings) {
      if (!isSty(b) || b.prog < 1 || b === skip) continue;
      const n = pigsOf(b).length; if (!n) continue;
      const d = dist2(b.x, b.z, x, z); if (d >= P.stinkR) continue;
      v = Math.max(v, (1 - d / P.stinkR) * (0.5 + 0.5 * n / DEF.pigs) * (0.8 + 0.2 * Math.min(2, b.mist || 0) / 2));
    }
    return clamp(v, 0, 1);
  }
  function stepSmell(s) {
    const any = s.pigs.length > 0;
    for (const b of s.buildings) {
      if (!Sim.prop(b, 'housing')) { continue; }
      const v = any && b.prog >= 1 ? Math.round(smell(b.x, b.z) * P.stinkComfort) : 0;
      if (v > 0) { if (!b.stink && s.agents.some(a => a.home === b.id)) tell('stink' + b.id, `Der Saustall stinkt bis in die Stube: „${Sim.prop(b, 'name')}“ leidet unter dem Geruch (Unterkunft −${v}). Abstand halten oder ausmisten lassen.`, 'warn', true); b.stink = v; }
      else if (b.stink) delete b.stink;
    }
  }
  Bus.on('guest:arrived', (g, b) => {
    const s = S(); if (!s || !s.pigs || !s.pigs.length || !g || !b) return;
    const v = smell(b.x, b.z); if (v <= 0.05) return;
    g.mood = clamp((g.mood || 0) - v * P.stinkGuest, 0, 100); Sim.addStat('sau.nase', 1);
    tell('gast', 'Die Gäste rümpfen die Nase: Der Saustall steht zu nah am Berggasthaus – das drückt die Laune und den Ruf.');
  });

  // ------------------------------ Einhängen --------------------------------
  const init = s => {
    if (!Array.isArray(s.pigs)) s.pigs = [];
    if (!s.sau || typeof s.sau !== 'object') s.sau = { clock: s.clock, stage: 0, told: {} };
    if (!s.sau.told) s.sau.told = {};
    if (s.sau.stage === undefined) s.sau.stage = 0;
    for (const k of ['molke', 'fleisch', 'schmalz', 'speck', 'knoedel', 'braten']) if (s.res[k] === undefined) s.res[k] = 0;
    if (s.trader) for (const k of ['fleisch', 'schmalz', 'speck', 'knoedel', 'braten']) if (s.trader.prices[k] === undefined) s.trader.prices[k] = BALANCE.prices[k];
    for (const p of s.pigs) if (!Sim.getB(p.stall)) p.stall = (s.buildings.find(b => isSty(b)) || {}).id;
    s.pigs = s.pigs.filter(p => p.stall);
    mastCache.clear(); tick = 0; accDt = 0; accDd = 0; wolves = [];
  };
  Sim.hooks.newGame.push(init);
  Sim.hooks.migrate.push(init);
  let tick = 0, accDt = 0, accDd = 0, smellT = 0;
  Sim.hooks.update.push((dt, s) => {
    const Y = s.sau;
    let dh = s.frozenClock ? 0 : s.clock - Y.clock; if (dh < 0) dh += 24; if (dh > 0.5) dh = 0; Y.clock = s.clock;
    accDt += dt; accDd += dh / 24; tick -= dt;
    const slow = tick <= 0; if (slow) tick = 1;
    for (const b of s.buildings) if (b.type === 'raeucherkammer' && b.prog >= 1) stepSmoke(b, dt, s, slow);
    if (s.pigs.length) {
      if (slow) wolves = Sim.kampf && s.foes && s.foes.length ? s.foes.filter(f => f.kind === 'wolf' && !f.dead && !f.gone && f.state !== 'flee' && f.state !== 'eat') : [];
      const inAll = dusk() || s.weather.rain > 0.5 || winter(s);
      for (let i = s.pigs.length - 1; i >= 0; i--) stepPig(s.pigs[i], dt, s, inAll);
    }
    if (!slow) return;
    if (s.pigs.length && s.mode !== 'menu') { stepHerd(s, accDd); stepSick(s, accDd); }
    else if (Y.stage) { Y.stage = 0; Bus.emit('sau:feed', 0); }
    accDt = 0; accDd = 0;
    // Molke hält sich nur, solange es einen Saustall gibt
    if (s.res.molke > 0 && !stys().length) { Sim.addStat('molke.weg', s.res.molke); s.res.molke = 0; }
    smellT -= 1; if (smellT <= 0) { smellT = 4; stepSmell(s); }
  });
  Sim.hooks.demolish.push((b, destroyed) => {
    const s = S();
    if (isSmoke(b)) {
      // was am Haken hängt, kommt beim geordneten Abriss zurück in den Vorrat (fertiger Speck als Speck, der Rest als Fleisch)
      if (!destroyed) for (const h of hamsOf(b)) { const k = h >= 1 ? 'speck' : 'fleisch'; s.res[k] = (s.res[k] || 0) + 1; }
      b.hams = []; b.glut = 0;
      return;
    }
    if (Sim.prop(b, 'housing')) delete b.stink;
    if (!isSty(b)) return;
    mastCache.delete(b.id);
    // die Schweine ziehen in einen anderen Stall mit freiem Platz; für den Rest ist kein Koben mehr da
    let lost = 0;
    for (const p of pigsOf(b)) {
      let best = null, bd = 1e9;
      for (const o of s.buildings) if (o !== b && isSty(o) && o.prog >= 1 && room(o) > 0) { const d = dist2(o.x, o.z, p.x, p.z); if (d < bd) { bd = d; best = o; } }
      if (!best) { removePig(p, 'abriss'); lost++; continue; }
      p.stall = best.id; p.mark = false;
      const d = W(best, DOOR); p.x = d[0]; p.z = d[1]; p.st = 'in'; p.mv = false; p.o = false; p.wal = false; delete p.path; delete p.pi; p.t = 2;
    }
    if (lost) warn(`${lost} ${lost === 1 ? 'Schwein ist' : 'Schweine sind'} ohne Stall davongelaufen.`, 'warn');
  });

  Sim.sau = { pigs: () => S().pigs, pigsOf: id => { const b = Sim.getB(id); return b ? pigsOf(b) : []; }, buyPig, pigBlock, addPig, setWeight, ripe, slaughter, unmark, setAuto, auto: id => { const b = Sim.getB(id); return isSty(b) ? autoOf(b) : null; },
    setSow, setShut, feed, smokehouse, setSafe, spark, smell, sicken, treat, litter, yieldOf, room: id => { const b = Sim.getB(id); return isSty(b) ? room(b) : 0; },
    SPOTS: { PEN, DOOR, GATE_IN, GATE_OUT, MUD, TROUGH } };
})();
