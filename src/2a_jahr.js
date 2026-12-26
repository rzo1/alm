// ---------------------------------------------------------------------------
// JAHR (Logik): Realismus rund um den Jahreslauf – Heu und Winterfütterung, Almabtrieb und -auftrieb,
// Verderb frischer Ware, Holunder mit Jahreslauf, Preise nach Jahreszeit. Die Darstellung liegt in 6a_jahr_view.js.
// Die Tageslänge je Jahreszeit steht im Kern (SEASONS[k].nightFrom/nightTo, Sim.nightFrom()/nightTo()).
//
// GRUNDSATZ: Alles hier greift nur, wenn das Jahr läuft (S.seasons === true – Endlosspiel und Missionen mit
// seasons: true). Im Tutorial und im Titelbild gibt es weder Verderb noch Heu-Zwang, noch einen Mahder.
//
// Öffentliche API – Sim.jahr:
//   active()                läuft das Jahr (gelten die Regeln)?
//   hay()                   { n, cap, cows, perDay, days, winterNeed } – Heu im Stadel, Fassungsvermögen, Kühe auf der Alm,
//                           Bedarf je Wintertag, Reichweite in Tagen (Infinity ohne Kühe), Bedarf für einen ganzen Winter
//   setMow(gebäudeId, an)   Mahd an einem Heustadel/Heuschober ein- oder ausschalten (aus = der Knecht wird frei)
//   hungry()                Kühe, die gerade hungern (c.hunger > 0)
//   abtriebBlock()          warum gerade kein Almabtrieb möglich ist ('' = möglich)
//   abtrieb()               Almabtrieb: alle Kühe ziehen geschmückt ins Tal und überwintern dort → Anzahl (0 = nicht möglich)
//   auftrieb()              Almauftrieb: die Kühe im Tal kommen zurück (im Frühling von selbst) → Anzahl
//   inValley()              die im Tal überwinternden Kühe [{ id, name, hue, stall }]
//   spoilage()              [{ res, n, perish, age, left, lost }] je verderblicher Ware mit Vorrat: Haltbarkeit und mittleres Alter
//                           (Sekunden Spielzeit, 720 = ein Tag), left = Spielstunden bis zum Verderb (0 = verdirbt gerade), lost = bisher verdorben
//   setSeason(k, tag = 0)   Jahreszeit sofort setzen (Tests, Missionen) – löst das Bus-Ereignis 'season' aus
//   sun()                   [Tagwerksbeginn, Feierabend] der laufenden Jahreszeit in Stunden
//
// Bus-Ereignisse:
//   'jahr:mahder' (bewohner, gebäude)   ein Knecht wurde als Mahder eingeteilt
//   'produced' ('heu', n, bewohner)     wie im Kern
//   'jahr:hay' (stufe)                  1 = Heu ist aus (keine Milch), 2 = die Kühe magern ab, 0 = wieder versorgt
//   'cow:died' (kuh, 'hunger')          eine Kuh ist verhungert (kommt, BEVOR sie aus S.cows verschwindet)
//   'jahr:abtrieb' (anzahl) · 'cow:left' (kuh) (im Tal angekommen) · 'jahr:auftrieb' (anzahl, kalb | null)
//   'spoiled' (ware, anzahl)            Ware ist verdorben
//
// Zustand (alles JSON):
//   S.res.heu                     Heu (gemeinsamer Vorrat aller Stadel, höchstens hay().cap)
//   S.jahr = { clock, age: {ware: Sek.}, seen: {ware: Bestand}, rot: {ware: Bruchteil}, told: {ware: true}, lost: {ware: n heute},
//              tal: [Kühe im Tal], stage (Hungerstufe 0…2), low (Warnung „Heu geht zur Neige“ schon gegeben) }
//   Heustadel/Heuschober: b.worker (Mahder – teilt dieses Modul selbst ein, erst wenn alle anderen Stellen besetzt sind), b.mow (false = Mahd aus)
//   Kuh: c.hunger (0 = satt … 1 = verhungert; fehlt = satt), c.abtrieb (true = zieht gerade ins Tal; Zustand 'path' mit next 'tal')
//
// Kennzeichnungen in den Daten: RES.x.perish = Haltbarkeit in Sekunden (720 = ein Spieltag); BUILDINGS.x.hay = Fassungsvermögen an Heu,
//   BUILDINGS.x.hand = Bezeichnung der Hilfskraft (wird nicht vom Kern zugeteilt); SEASONS[k].spoil (Tempo des Verderbs),
//   .holler (Ertrag der Holundersträucher), .sell / .buy ({ Ware: Preisfaktor } beim Händler).
// ---------------------------------------------------------------------------
RES.heu = { name: 'Heu' }; RES_ORDER.push('heu');
// Haltbarkeit: frische Milch etwa einen Tag, Fisch zwei, Wild drei (Eier und Gerichte kennzeichnet das Hof-Modul selbst).
// Käse, Bergkäse, Sirup, Proviant und Mehl halten.
RES.milch.perish = 720;
if (RES.forelle) RES.forelle.perish = 1440;
if (RES.wildbret) RES.wildbret.perish = 2160;

Object.assign(BUILDINGS.heustadel, { hay: 60, hand: 'Mahder' });
BUILDINGS.heuschober = { name: 'Heuschober', size: [6, 5], h: 4.2, cost: { bretter: 8 }, buildTime: 8, hay: 60, hand: 'Mahder',
  desc: 'Ein zweiter Stadel fürs Bergheu samt eigenem Mahder. Jeder Schober fasst Heu für sechs Kühe über einen Winter.' };
// Ausbaustufe: mehr Fassung auf demselben Platz und Platz für einen zweiten Einbau (z. B. Schlafboden = Kammer, Hühnersteige)
BUILDINGS.heuschober.annexSlots = 1;
BUILDINGS.heuschober.levels = [{ name: 'Großer Heuschober', cost: { bretter: 10, taler: 10 }, time: 8, hay: 100, annexSlots: 2,
  desc: 'Ein großer Stadel fürs Bergheu samt eigenem Mahder. Fasst deutlich mehr Heu als ein einfacher Schober.' }];
BUILD_ORDER.push('heuschober');

BALANCE.jahr = {
  hayPerTrip: 1, mowTime: 8, mowNear: 9, mowFar: 26,   // ein Gang auf die Bergwiese bringt ein Bündel Heu (ein Mahder schafft rund 20 am Tag)
  hayStart: 20,                                        // so viel liegt zu Spielbeginn schon im Stadel
  hayPerCowDay: 3,                                     // Heu je Kuh und Wintertag
  starveDays: 2, recoverDays: 1,                       // ohne Heu verendet eine Kuh nach etwa zwei Tagen; satt erholt sie sich in einem
  calfMin: 2, festAbtrieb: 45, abtriebCost: 6,                         // ab so vielen Kühen im Tal gibt es im Frühling ein Kalb dazu; Feststimmung beim Abtrieb
  rotSpan: 0.5,                                        // überlagerte Ware schwindet mit dieser Zeitkonstante (Anteil der Haltbarkeit)
};
// Verderb: im Winter hält die Kälte alles etwa dreimal so lang frisch
SEASONS.fruehling.spoil = 1; SEASONS.sommer.spoil = 1; SEASONS.herbst.spoil = 0.8; SEASONS.winter.spoil = 0.33;
// Holunder: Blüte im Frühling, im Hochsommer wenig, ab dem Herbst die Beeren (wirkt zusätzlich zu SEASONS[k].grow)
SEASONS.fruehling.holler = 1; SEASONS.sommer.holler = 0.45; SEASONS.herbst.holler = 1.7; SEASONS.winter.holler = 1;
// Preise: nach dem Winter sind die Keller im Tal leer (Käse teurer), im Herbst deckt sich jeder ein (Proviant und Mehl teurer)
SEASONS.fruehling.sell = { kaese: 1.25, bergkaese: 1.2 };
SEASONS.sommer.sell = { ei: 0.9 };
SEASONS.herbst.sell = { sirup: 1.15, wildbret: 1.15 };
SEASONS.herbst.buy = { proviant: 1.5, mehl: 1.5 };

(() => {
  const X = Sim.X, J = BALANCE.jahr;
  const on = S => !!S.seasons;
  const winter = S => on(S) && S.season === 'winter';
  const isHay = b => !!Sim.prop(b, 'hay');
  const hayCap = S => { let c = 0; for (const b of S.buildings) if (b.prog >= 1) c += Sim.prop(b, 'hay') || 0; return c; };
  const warn = (S, text, kind) => { if (S.mode !== 'menu') Bus.emit('toast', text, kind); };
  let tick = 0, accDt = 0, accDh = 0, openAge = 0;
  Bus.on('state:new', () => { tick = 0; accDt = 0; accDh = 0; openAge = 0; });

  // ----------------------------------- Heu -----------------------------------
  const EATERS = [];   // weitere Heufresser anderer Module (z. B. Schafe): S => Heubedarf je Wintertag – sie verbrauchen ihr Heu selbst, hay() rechnet sie ein
  function hay() {
    const S = Sim.S, cows = S.cows.length, perDay = cows * J.hayPerCowDay * Sim.diff('hay') + EATERS.reduce((s, f) => s + (f(S) || 0), 0);
    return { n: S.res.heu || 0, cap: hayCap(S), cows, perDay, days: perDay ? (S.res.heu || 0) / perDay : Infinity, winterNeed: perDay * SEASONS.winter.days };
  }
  // Freie Wiese in der Nähe des Stadels (auch auf den Weiden wird gemäht)
  function meadow(b) {
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * TAU, r = J.mowNear + Math.random() * (J.mowFar - J.mowNear), x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r;
      if (!Terrain.inPlay(x, z) || Terrain.isWater(x, z) || X.blocked(x, z) || Terrain.slope(x, z) > 0.45) continue;
      if (World.bushes.some(q => dist2(q.x, q.z, x, z) < 3)) continue;
      return [x, z, a];
    }
    return null;
  }
  function mowPlan(a, b) {
    const S = Sim.S, d = Sim.doorOf(b), name = BUILDINGS[b.type].name;
    const idle = s => dist2(a.x, a.z, d[0], d[1]) > 3 ? [X.go(d[0], d[1], 'Geht zum ' + name)] : [X.wait(4, s)];
    if (S.res.heu > hayCap(S) - 1) return idle('Der Stadel ist voll bis unters Dach');
    if (S.weather.rain > 0.3) return idle('Wartet auf trockenes Wetter – nasses Gras gibt kein Heu');
    if (S.season === 'winter' && on(S)) return idle('Im Winter gibt es nichts zu mähen');
    const p = meadow(b); if (!p) return idle('Findet keine freie Wiese');
    return [X.go(p[0], p[1], 'Geht auf die Bergwiese'),
      X.anim('mow', J.mowTime, 'Mäht die Bergwiese', { fx: p[0] + Math.sin(p[2]) * 3, fz: p[1] + Math.cos(p[2]) * 3, snd: 'sense' }),
      X.act('hayTake'), X.go(d[0], d[1], 'Trägt Heu zum ' + name), X.act('hayStore', { n: J.hayPerTrip })];
  }
  X.PLANNERS.heustadel = mowPlan; X.PLANNERS.heuschober = mowPlan;
  X.GEWITTER.heustadel = X.GEWITTER.heuschober = { ruht: true };
  X.ACTIONS.hayTake = a => { a.carry = 'heu'; };
  X.ACTIONS.hayStore = (a, st) => {
    const S = Sim.S, n = Math.max(0, Math.min(st.n * (Sim.krise ? Sim.krise.faktor('heu') : 1), hayCap(S) - S.res.heu)); a.carry = null;   // Jahrgang (2j_krise.js)
    if (n <= 0) return;
    S.res.heu += n; Sim.addStat('produced.heu', n); Bus.emit('produced', 'heu', n, a);
  };
  // Der Mahder ist eine Hilfskraft: Er wird erst eingeteilt, wenn alle anderen Stellen besetzt sind, und gibt seine Sense
  // wieder ab, sobald anderswo jemand fehlt. Im Winter (und ohne Jahreslauf) ruht die Mahd.
  const eligible = (S, b) => b.type !== 'sennerei' || !S.agents.some(q => q.base === 'vroni' && !q.job);   // wie im Kern: am Kessel steht zuerst Vroni
  function stepMowers(S) {
    const want = on(S) && S.season !== 'winter';
    const free = S.agents.filter(a => !a.job && !a.arriving && !a.duty && a.base !== 'vroni' && !(a.sick > 0) && !(a.hp < 0.5));
    let open = false;
    for (const b of S.buildings) if (BUILDINGS[b.type].worker && Sim.usable(b) && !(b.worker && Sim.getA(b.worker)) && eligible(S, b)) { open = true; break; }
    openAge = open && free.length ? openAge + 1 : 0;   // bleibt eine Stelle trotz freier Leute offen, ist sie für sie nicht gedacht
    for (const b of S.buildings) {
      if (!BUILDINGS[b.type].hand) continue;
      const w = b.worker && Sim.getA(b.worker), ok = want && Sim.usable(b) && b.mow !== false;
      if (w) { if (!ok || (open && !free.length)) { X.freeAgent(w); open = false; } continue; }
      b.worker = null;
      if (!ok || !free.length || (open && openAge < 4)) continue;
      let best = 0; for (let i = 1; i < free.length; i++) if (dist2(free[i].x, free[i].z, b.x, b.z) < dist2(free[best].x, free[best].z, b.x, b.z)) best = i;
      const a = free.splice(best, 1)[0];
      a.job = b.id; b.worker = a.id; a.plan = []; X.releaseHolds(a);
      Bus.emit('jahr:mahder', a, b);
      // nur beim ersten Mal melden – der Mahder springt ein und aus, sooft anderswo jemand fehlt
      if (S.t > 1 && !S.jahr.told.mahder) { S.jahr.told.mahder = 1; warn(S, `${a.name} arbeitet jetzt: ${Leute.beruf(b.type, a)} (${BUILDINGS[b.type].name}) – als Aushilfe, solange anderswo niemand fehlt.`); }
    }
    if (S.res.heu > hayCap(S)) S.res.heu = hayCap(S);
  }
  function setMow(id, onOff) { const b = Sim.getB(id); if (!b || !BUILDINGS[b.type].hand) return false; b.mow = !!onOff; tick = 0; return true; }

  // ------------------------- Winter: Stall, Heu, Hunger ------------------------
  // Im Winter hält jeder Stall seine Kühe drin – als dritter Anlass neben Gewitter und Nacht (gilt auch ohne Hirten).
  if (Sim.komfort && Sim.komfort.reasons) Sim.komfort.reasons.push(S => winter(S) ? 'winter' : '');
  // Der Spieler kann sie im Winter nicht auf die verschneite Weide lassen
  Bus.on('cow:bellring', b => {
    const S = Sim.S; if (!S || !S.jahr || !winter(S) || b.shelter) return;
    b.autoOff = false;
    if (S.cows.some(c => c.stall === b.id)) warn(S, 'Im Winter bleibt das Vieh im Stall – auf der Weide liegt Schnee.');
  });
  // Im Winterstall füttert und melkt der Hirte drinnen
  const stallPlan = X.PLANNERS.stall;
  X.PLANNERS.stall = (a, b) => {
    const S = Sim.S;
    if (!winter(S)) return stallPlan(a, b);
    const d = Sim.doorOf(b);
    if (dist2(a.x, a.z, d[0], d[1]) > 2) return [X.go(d[0], d[1], 'Geht zum Stall')];
    let cow = null;
    for (const c of S.cows) if (c.stall === b.id && c.state === 'inStall' && c.milk >= 1 && (!cow || c.milk > cow.milk)) cow = c;
    if (cow) return [X.anim('idle', 3.2, 'Melkt ' + cow.name + ' im Stall', { busy: b.id, snd: 'milk' }), X.act('takeMilk', { cow: cow.id }), X.act('deliver', { res: 'milch', n: 1, at: b.id })];
    return [X.wait(3, S.cows.some(c => c.stall === b.id) ? (S.res.heu >= 1 ? 'Füttert die Kühe mit Heu' : 'Im Stadel ist kein Heu mehr!') : 'Wartet auf Kühe')];
  };
  const starveRate = c => 0.8 + ((c.id * 7) % 5) * 0.1;   // nicht alle Tiere halten gleich lang durch
  function die(S, c) {
    Bus.emit('cow:died', c, 'hunger');
    Sim.removeCow(c, 'verhungert');
    Sim.addStat('jahr.starved', 1);
    warn(S, `${c.name} ist im Winterstall verhungert.`, 'warn');
  }
  function stepHerd(S, dt, dh) {
    const Y = S.jahr, day = dh / 24;
    if (!winter(S)) {
      for (const c of S.cows) if (c.hunger > 0) c.hunger = Math.max(0, c.hunger - day / J.recoverDays);
      if (Y.stage) { Y.stage = 0; Bus.emit('jahr:hay', 0); }
      Y.low = false; return;
    }
    const night = X.isNight(), need = J.hayPerCowDay * day * Sim.diff('hay');
    let unfed = 0, worst = 0;
    for (const c of S.cows.slice()) {
      if (c.abtrieb) continue;
      if (S.res.heu >= need) {
        S.res.heu -= need;
        if (c.hunger > 0) c.hunger = Math.max(0, c.hunger - day / J.recoverDays);
        // mit Heu geben sie auch im Stall etwas Milch (im Kern wächst das Euter nur auf der Weide)
        if (c.state === 'inStall' && !night && !(c.hunger > 0.3)) c.milk = Math.min(BALANCE.milkMax, c.milk + dt / BALANCE.milkTime * SEASONS.winter.milk);
      } else {
        unfed++; c.hunger = (c.hunger || 0) + day / J.starveDays * starveRate(c);
        if (c.hunger >= 1) { die(S, c); continue; }
      }
      worst = Math.max(worst, c.hunger || 0);
    }
    if (S.res.heu < 1e-6) S.res.heu = 0;
    const cows = S.cows.length;
    if (unfed && Y.stage < 1) { Y.stage = 1; Bus.emit('jahr:hay', 1); warn(S, 'Das Heu ist aus! Die Kühe im Stall hungern und geben keine Milch mehr.', 'warn'); }
    if (worst >= 0.5 && Y.stage < 2) { Y.stage = 2; Bus.emit('jahr:hay', 2); warn(S, 'Die Kühe magern ab – ohne Heu verenden sie bald!', 'warn'); }
    if (!unfed && worst < 0.1 && Y.stage) { Y.stage = 0; Bus.emit('jahr:hay', 0); }
    const rest = SEASONS.winter.days - S.seasonDay - S.clock / 24;   // Wintertage, die noch kommen
    if (cows && !unfed && !Y.low && S.res.heu < cows * J.hayPerCowDay * Sim.diff('hay') * Math.min(1, rest - 0.1)) { Y.low = true; warn(S, 'Das Heu geht zur Neige – es reicht nicht einmal mehr für einen Tag.', 'warn'); }
  }

  // ------------------------- Almabtrieb und Almauftrieb ------------------------
  const trailTop = () => [Terrain.pathX(18), 18];
  function sendDown(S, c) {
    if (c.state === 'inStall') { const st = c.stall && Sim.getB(c.stall); if (st) { const d = Sim.doorOf(st); c.x = d[0]; c.z = d[1]; } }
    const top = trailTop(), path = Sim.findPath(c.x, c.z, top[0], top[1]);
    for (let z = 23; z < X.VALLEY.z; z += 5) path.push([Terrain.pathX(z), z]);
    path.push([Terrain.pathX(X.VALLEY.z), X.VALLEY.z]);
    c.path = path; c.pi = 0; c.state = 'path'; c.next = 'tal'; c.hurry = false; c.hold = null; c.moving = false; c.abtrieb = true;
  }
  function abtriebBlock() {
    const S = Sim.S;
    if (!on(S)) return 'Ohne Jahreslauf bleibt das Vieh auf der Alm.';
    if (S.cows.some(c => c.abtrieb)) return 'Die Herde ist schon unterwegs ins Tal.';
    if (!S.cows.length) return 'Es sind keine Kühe auf der Alm.';
    if (S.season === 'winter') return 'Der Saumpfad ist verschneit – jetzt kommt kein Tier mehr ins Tal.';
    if (S.season !== 'herbst') return 'Der Almabtrieb ist im Herbst.';
    if (S.res.taler < abtriebCost()) return `Das Winterquartier im Tal kostet ${abtriebCost()} Taler (${J.abtriebCost} je Kuh) – so viel ist nicht in der Kasse.`;
    return '';
  }
  // Der Talbauer nimmt die Herde über den Winter nicht umsonst: Kostgeld je Kuh
  const abtriebCost = () => Sim.S.cows.filter(c => !c.abtrieb).length * J.abtriebCost;
  function abtrieb() {
    const S = Sim.S; if (abtriebBlock()) return 0;
    const cost = abtriebCost(); S.res.taler -= cost; Sim.addStat('jahr.kostgeld', cost);
    for (const c of S.cows) if (!c.thief) sendDown(S, c);   // was ein Dieb gerade wegtreibt, zieht nicht mit
    for (const b of S.buildings) if (b.type === 'stall' && b.worker) { const w = Sim.getA(b.worker); if (w) { X.releaseHolds(w); w.plan = []; w.carry = null; } }
    S.festBoost = Math.max(S.festBoost, J.festAbtrieb);
    Sim.addStat('jahr.abtrieb', 1);
    warn(S, `Almabtrieb! ${S.cows.length} geschmückte ${S.cows.length === 1 ? 'Kuh zieht' : 'Kühe ziehen'} ins Tal – die ganze Alm feiert. Im Frühling kommen sie wieder.`, 'good');
    Bus.emit('jahr:abtrieb', S.cows.length);
    return S.cows.length;
  }
  function stepTrek(S) {
    let moving = false, arrived = false;
    for (let i = S.cows.length - 1; i >= 0; i--) {
      const c = S.cows[i]; if (!c.abtrieb) continue;
      if (c.state === 'tal') {
        Sim.removeCow(c, 'tal'); arrived = true;
        S.jahr.tal.push({ id: c.id, name: c.name, hue: c.hue, stall: c.stall });
        Bus.emit('cow:left', c);
      } else { moving = true; if (!c.thief && (c.state !== 'path' || c.next !== 'tal')) sendDown(S, c); }   // unterwegs umgelenkt (Abendtrieb, Glocke): weiter ins Tal
    }
    if (arrived && !moving) warn(S, 'Die Herde ist wohlbehalten im Tal angekommen und überwintert dort.');
  }
  const stallRoom = (S, b) => Sim.prop(b, 'cows') - S.cows.filter(c => c.stall === b.id).length;
  function comeUp(S, o, i) {
    const st = o.stall && Sim.getB(o.stall), home = st && st.type === 'stall' && stallRoom(S, st) > 0 ? st : S.buildings.find(b => b.type === 'stall' && b.prog >= 1 && stallRoom(S, b) > 0);
    const c = { id: o.id, name: o.name, x: Terrain.pathX(X.VALLEY.z) + Math.random() * 2, z: X.VALLEY.z + i * 2.5, hd: Math.PI, state: 'path', next: 'graze', anim: 'walk',
      milk: 0, t: 3, stall: home ? home.id : null, hold: null, pi: 0, hue: o.hue || 0 };
    const tp = X.pasturePoint(c); c.path = X.trailFromValley(tp[0], tp[1]);
    S.cows.push(c); Bus.emit('cow:add', c); return c;
  }
  function auftrieb() {
    const S = Sim.S, Y = S.jahr, list = Y.tal; if (!list.length || winter(S)) return 0;
    Y.tal = [];
    // Der Kern hält den Tal-Kühen ihren Stallplatz frei (cowBlock). Wer seinen Stall noch hat, kommt zuerst dran –
    // sonst nähme ihm eine Kuh, deren Stall inzwischen fehlt, den Platz weg.
    const hasStall = o => { const b = o.stall && Sim.getB(o.stall); return b && b.type === 'stall' ? 0 : 1; };
    list.sort((p, q) => hasStall(p) - hasStall(q));
    list.forEach((o, i) => comeUp(S, o, i));
    // Lohn fürs gute Überwintern: ein Kalb, wenn im Stall noch Platz ist
    let calf = null;
    if (list.length >= J.calfMin && S.buildings.some(b => b.type === 'stall' && b.prog >= 1 && stallRoom(S, b) > 0)) {
      calf = comeUp(S, { id: S.nextId++, name: X.freshName(NAMES.cow, S.cows.map(c => c.name)), hue: Math.floor(Math.random() * 3), stall: null }, list.length);
      Sim.addStat('jahr.calves', 1);
    }
    warn(S, `Almauftrieb! ${list.length} ${list.length === 1 ? 'Kuh kehrt' : 'Kühe kehren'} aus dem Tal zurück${calf ? ` – und mit ihnen ein Jungtier: ${calf.name}` : ''}.`, 'good');
    Bus.emit('jahr:auftrieb', list.length, calf);
    return list.length;
  }

  // ---------------------------------- Verderb ----------------------------------
  // Je Ware wird nur das mittlere Alter des Vorrats geführt: Zugänge sind frisch und verjüngen den Bestand, Abgänge ändern das
  // Alter nicht. Wer laufend verarbeitet, bleibt so weit unter der Haltbarkeit; ein gehorteter Vorrat altert darüber hinaus
  // und schwindet dann stetig (das Älteste zuerst).
  const perishables = () => RES_ORDER.filter(k => RES[k].perish > 0);
  const hoursLeft = (S, k) => Math.max(0, (RES[k].perish - (S.jahr.age[k] || 0)) / (SEASONS[S.season].spoil || 1) / (Sim.diff('spoil') || 1) / BALANCE.dayLength * 24);
  function stepSpoil(S, dh) {
    const Y = S.jahr, dAge = dh / 24 * BALANCE.dayLength * (SEASONS[S.season].spoil === undefined ? 1 : SEASONS[S.season].spoil) * Sim.diff('spoil');
    for (const k of perishables()) {
      const n = S.res[k] || 0, seen = Y.seen[k] || 0, P = RES[k].perish;
      if (n < 1) { Y.age[k] = 0; Y.rot[k] = 0; Y.seen[k] = n; continue; }
      let age = Y.age[k] || 0;
      if (n > seen) age *= seen / n;
      age += dAge;
      if (age > P) {
        Y.rot[k] = (Y.rot[k] || 0) + n * dAge / (P * J.rotSpan); age = P;
        const lose = Math.min(Math.floor(Y.rot[k]), Math.floor(n));
        if (lose >= 1) {
          Y.rot[k] -= lose; S.res[k] -= lose; Y.lost[k] = (Y.lost[k] || 0) + lose;
          Sim.addStat('spoiled.' + k, lose); Bus.emit('spoiled', k, lose);
          if (k === 'milch') X.trimMilk();
          if (!Y.told[k]) {
            Y.told[k] = true; Y.lost[k] -= lose;
            warn(S, `${lose} ${RES[k].name} ${lose === 1 ? 'ist' : 'sind'} verdorben! Frisches hält nur ${shelf(P)} – verarbeite, iss oder verkaufe es rechtzeitig.`, 'warn');
          }
        }
      }
      Y.age[k] = age; Y.seen[k] = S.res[k];
    }
  }
  const shelf = P => { const d = P / BALANCE.dayLength; return d <= 1 ? 'etwa einen Tag' : `etwa ${Math.round(d)} Tage`; };
  function spoilage() {
    const S = Sim.S; if (!on(S) || Sim.diff('spoil') <= 0) return [];   // auf „Friedlich“ verdirbt nichts
    return perishables().filter(k => S.res[k] >= 1).map(k => ({ res: k, n: Math.floor(S.res[k]), perish: RES[k].perish, age: S.jahr.age[k] || 0, left: hoursLeft(S, k), lost: Sim.stat('spoiled.' + k) }));
  }
  Bus.on('newday', () => {
    const S = Sim.S; if (!S || !S.jahr) return;
    const L = S.jahr.lost, ks = Object.keys(L).filter(k => L[k] > 0);
    if (ks.length) warn(S, 'Verdorben seit gestern: ' + ks.map(k => `${L[k]} ${RES[k].name}`).join(', ') + '.', 'warn');
    S.jahr.lost = {};
  });

  // ------------------------------ Jahreszeiten ---------------------------------
  Bus.on('season', (now, was) => {
    const S = Sim.S; if (!S || !S.jahr || !on(S)) return;
    const h = hay();
    if (now === 'fruehling' && S.jahr.tal.length) auftrieb();
    else if (now === 'herbst' && h.cows) {
      const text = `Herbst: Im Stadel liegen ${Math.floor(h.n)} Heu, über den Winter brauchen deine ${h.cows} Kühe etwa ${Math.ceil(h.winterNeed)}.`;
      if (h.n < h.winterNeed) warn(S, text + ' Lass weiter mähen – oder gib das Vieh beim Almabtrieb ins Tal (Kuhstall anwählen).', 'warn');
      else warn(S, text + ' Das reicht – oder du gibst das Vieh beim Almabtrieb ins Tal (Kuhstall anwählen).');
    }
    else if (now === 'winter' && h.cows) {
      if (h.n < h.winterNeed) warn(S, `Die Kühe stehen jetzt im Stall. Das Heu reicht nur für etwa ${h.days < 1 ? 'einen halben Tag' : Math.floor(h.days) + (Math.floor(h.days) === 1 ? ' Tag' : ' Tage')} – danach hungern sie!`, 'warn');
      else warn(S, 'Die Kühe stehen jetzt im Stall und fressen Heu. Mit Heu geben sie auch im Winter etwas Milch.');
    }
  });
  function setSeason(k, day = 0) {
    const S = Sim.S; if (!SEASONS[k]) return false;
    const was = S.season; S.season = k; S.seasonDay = day; tick = 0;
    Bus.emit('season', k, was); return true;
  }

  // --------------------------------- Zustand -----------------------------------
  function init(S, fresh) {
    const old = !S.jahr;
    if (old) S.jahr = { clock: S.clock };
    const Y = S.jahr;
    for (const k of ['age', 'seen', 'rot', 'told', 'lost']) if (!Y[k] || typeof Y[k] !== 'object') Y[k] = {};
    if (!Array.isArray(Y.tal)) Y.tal = [];
    if (Y.stage === undefined) Y.stage = 0;
    if (Y.low === undefined) Y.low = false;
    if (S.res.heu === undefined) S.res.heu = 0;
    if (old) {
      // Vorräte gelten zu Beginn als frisch
      for (const k of perishables()) Y.seen[k] = S.res[k] || 0;
      // Der alte Stadel ist nicht leer: zu Spielbeginn ein Grundstock, in alten Ständen genug für den ersten Winter
      if (on(S) && S.res.heu <= 0) S.res.heu = Math.min(hayCap(S), fresh ? J.hayStart : J.hayStart + S.cows.length * J.hayPerCowDay * SEASONS.winter.days);
    }
    if (S.trader && S.trader.prices.heu !== undefined) delete S.trader.prices.heu;
  }
  Sim.hooks.newGame.push(S => init(S, true));
  Sim.hooks.migrate.push(S => init(S, false));
  // Übergang ins Endlosspiel (nach einer Mission lief das Jahr nicht, im Stadel liegt nichts): Heu wie bei alten Ständen – der Grundstock
  // und der Bedarf des ersten Winters, soweit die Lager reichen. Beginnt das Endlosspiel im Winter (nach „Der große Markttag“), fängt der
  // Winter erst an, und was das Heu nicht ernährt, nimmt der Händler mit ins Winterquartier im Tal (kommt beim Almauftrieb zurück).
  Sim.hooks.endless.push(S => {
    init(S, false);
    const Y = S.jahr, perCow = J.hayPerCowDay * Sim.diff('hay'), W = SEASONS.winter.days;
    Y.clock = S.clock; Y.stage = 0; Y.low = false; tick = 0;
    for (const k of perishables()) { Y.seen[k] = S.res[k] || 0; Y.age[k] = 0; Y.rot[k] = 0; }   // Vorräte gelten zu Beginn als frisch
    const want = Math.min(hayCap(S), J.hayStart + S.cows.length * perCow * W);
    if (S.res.heu < want) S.res.heu = want;
    if (S.season !== 'winter') return;
    S.seasonDay = 0;
    const keep = perCow > 0 ? Math.floor(S.res.heu / (perCow * W) + 1e-9) : S.cows.length, go = S.cows.filter(c => !c.thief).slice(keep);
    for (const c of go) { Sim.removeCow(c, 'tal'); Y.tal.push({ id: c.id, name: c.name, hue: c.hue, stall: c.stall }); Bus.emit('cow:left', c); }
    if (go.length) Sim.addStat('jahr.abtrieb', 1);
    warn(S, `Der Winter ist da. ${go.length ? `Das Heu im Stadel reicht für ${S.cows.length} ${S.cows.length === 1 ? 'Kuh' : 'Kühe'} – die übrigen ${go.length} nimmt der Xaver mit ins Winterquartier im Tal, im Frühling kommen sie wieder. ` : ''}Jedes bewohnte Haus braucht jetzt Brennholz: Halte Bretter vorrätig!`, 'warn');
  });
  Sim.hooks.update.push((dt, S) => {
    const Y = S.jahr;
    let dh = S.frozenClock ? 0 : S.clock - Y.clock; if (dh < 0) dh += 24; if (dh > 0.5) dh = 0; Y.clock = S.clock;
    stepTrek(S);
    if (!on(S)) { accDt = accDh = 0; return; }
    // Holunder: Ertrag je Jahreszeit (der Kern lässt mit SEASONS[k].grow nachwachsen, hier kommt der Zu- oder Abschlag dazu)
    const f = (SEASONS[S.season].holler === undefined ? 1 : SEASONS[S.season].holler) - 1, grow = SEASONS[S.season].grow === undefined ? 1 : SEASONS[S.season].grow;
    if (f && grow) for (const b of S.bushes) if (b.n < BALANCE.bushMax) b.t = Math.max(0, b.t + dt * grow * f);
    accDt += dt; accDh += dh; tick -= dt;
    if (tick > 0) return;
    tick = 1;
    stepMowers(S); stepHerd(S, accDt, accDh); stepSpoil(S, accDh);
    accDt = accDh = 0;
  });

  Sim.jahr = { active: () => on(Sim.S), hay, setMow, abtriebCost, hungry: () => Sim.S.cows.filter(c => c.hunger > 0), abtrieb, abtriebBlock, auftrieb, inValley: () => Sim.S.jahr.tal,
    spoilage, setSeason, eaters: EATERS, sun: () => [Sim.nightTo(), Sim.nightFrom()] };
})();
