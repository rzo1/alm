// ---------------------------------------------------------------------------
// GÄSTE: Berggasthaus, Matratzenlager, Wanderer und der Ruf der Alm (reine Logik).
//
// Wanderer steigen den Saumpfad herauf, kehren im Berggasthaus ein (der Wirt bringt ihnen, was die Alm hergibt –
// aus dem gemeinsamen Vorrat, zu deutlich besseren Preisen als beim Händler), manche steigen weiter zum Hausberg
// und übernachten. Zufriedene Gäste heben den Ruf der Alm, enttäuschte senken ihn; der Ruf bestimmt den Zustrom.
// Wanderer sind keine Bewohner: Sie liegen in S.guests (nicht S.agents), essen nicht aus der Vorratskammer mit
// und zählen nicht zur Bevölkerung.
//
// Zustand:  S.guests = [{ id, grp, name, from, v, x, z, hd, anim, state, goal, mood, paid, meals, inn, seat, sit, bed, status, … }]
//             state: 'walk' | 'eat' | 'rest' | 'away' (am Hausberg, nicht auf der Spielfläche) | 'sleep'
//             goal:  'einkehr' | 'gipfel' (will zum Hausberg und übernachtet) | 'durch' (Durchwanderer, bringt nichts ein)
//             g.asleep / g.inside (Schutz vor dem Gewitter) = nicht sichtbar; g.cos = nur Belebung (Titelbild)
//           S.inn = { on, rep, t, today, last, total, day, serve: { ware: false = gesperrt }, warned }
//             on: null = Zustrom nur im Endlosspiel, true/false = von der Mission geschaltet
//
// API  Sim.gaeste:
//   list()                Wanderer (Feld S.guests)
//   reputation()          Ruf 0…100;  setReputation(v)
//   spawn(n, opt)         Gruppe aus n Wanderern erzeugen → Feld der Gäste. opt: { goal: 'einkehr'|'gipfel'|'durch',
//                         arrived: true (sitzen sofort im Gasthaus), cosmetic: true (ohne jede Wirkung) }
//   beds()                { cap, used, free }
//   income()              { today, yesterday, total } in Talern
//   enable(on)            zufälligen Zustrom schalten (true/false; null = Vorgabe: nur im Endlosspiel);  enabled()
//   rate()                erwartete Wandergruppen je Tag unter den jetzigen Bedingungen (0 = es kommt niemand)
//   menu()                [{ res, price, on, stock, dish }] – was ausgeschenkt werden kann;  price(res)
//   setServe(res, on), serves(res)   Ausschank je Ware freigeben oder sperren
//   dishes()              Gerichte auf der Karte: alle Waren mit RES.x.dish = true (Almküche, 28_hof.js) – das Beste, was es gibt
//   demand()              Gerichte, nach denen gerade Gäste fragen und die knapp sind ([Ware, …], knappste zuerst) – danach
//                         richtet sich die Köchin der Almküche; leer, wenn kein Gast da oder unterwegs ist
//   MENU                  die ganze Karte (wächst um Gerichte, sobald ein Modul welche kennzeichnet)
//   seatOf(b, i), open(b), guestsAt(id), goalText(g)
//   kill(g)               Gast sofort entfernen (Sim.entf, Taste Entf) → bool; meldet guest:left
//   addMenu(ware, getränk?)   weitere Ware auf die Karte setzen (z. B. Schnaps aus 2f_gaudi.js); mods: Faktoren auf den Zustrom (mods.push(S => zahl))
//   spawn(n, { stay: nächte, rich: faktor })   Sommerfrischler: bleiben mehrere Nächte (g.stay), zahlen je Nacht bedPrice × rich; jeden Morgen kommt
//                         Bus 'guest:morning' (g) – wer sie verwöhnt oder vergrault, ändert ihre Stimmung mit mood(g, änderung)
// Bus:  guest:add (g) · guest:arrived (g, gasthaus) · guest:paid (g, taler, 'bewirtung'|'bett') · guest:hungry (g)
//       guest:nobed (g) · guest:rated (g, rufÄnderung) · guest:left (g) · guest:rep (ruf)
// Statistik:  earned.gaeste, guests.arrived, guests.served, guests.nights, guests.happy, guests.unhappy, ausgeschenkt.<ware>
// Missionen:  mission.gaeste = true schaltet den Zustrom ein, mission.start.ruf setzt den Anfangsruf.
// ---------------------------------------------------------------------------
BUILDINGS.wirtshaus = { name: 'Berggasthaus', size: [11, 9], h: 6.5, cost: { bretter: 30 }, buildTime: 14, worker: 'Wirt', look: 'knecht', beds: 4, seats: 8, terrace: 0.3,
  desc: 'Wanderer kehren ein und zahlen gut für Käse, Milch und Sirup von der Alm – am besten für frisch Gekochtes aus der Almküche. Vier Betten für Übernachtungsgäste. Braucht einen Wirt – und Vorräte.' };
BUILDINGS.lager_gaeste = { name: 'Matratzenlager', size: [6, 5], h: 4, cost: { bretter: 12 }, buildTime: 8, beds: 6, small: true,
  desc: 'Sechs einfache Schlafplätze für Wanderer. Gehört zum Berggasthaus – ohne Wirt bleibt es leer.' };
BUILD_ORDER.push('wirtshaus', 'lager_gaeste');

BALANCE.gaeste = {
  from: 7.5, to: 15.5,       // in dieser Zeit brechen Wanderer im Tal auf
  interval: 48,              // Sekunden zwischen zwei Gruppen bei Zustrom 1 (→ 5 Gruppen je Tag)
  season: { fruehling: 0.55, sommer: 1, herbst: 0.6, winter: 0 },
  weather: { clear: 1, cloudy: 0.8, rain: 0.25, brewing: 0.1, storm: 0 },
  noInn: 0.25,               // ohne Gasthaus kommen nur vereinzelt Durchwanderer
  repMin: 0.3, repMax: 1.6,  // Zustrom bei Ruf 0 bzw. 100
  repStart: 35,
  group: [0.45, 0.8],        // Anteil Einzelwanderer, bis hierher Paare, darüber zu dritt
  speed: 2.7,
  markup: 1.6,               // Aufschlag auf den Händlerpreis für Waren ohne eigenen Gasthauspreis
  dishMarkup: 2,             // … und für Gerichte aus der Almküche (RES.x.dish): frisch gekocht ist am meisten wert
  dishShare: 0.75,           // so oft bestellt ein Gast ein Gericht, wenn eines auf der Karte steht (sonst Käse, Fisch, Wild)
  prices: { milch: 3, sirup: 13, kaese: 10, bergkaese: 28 },
  bedPrice: 10,
  patience: 60, serveTime: 2.5, eatTime: 32, restTime: 16,
  summitShare: 0.35, summitUntil: 13, awayTime: 70,   // wer bis 13 Uhr oben ist, kann noch auf den Hausberg
  lateFrom: 15.5, bedtime: 20.3, wakeFrom: 6,
  choice: 3, choiceRich: 6,  // ab so vielen verschiedenen Waren im Ausschank gilt die Karte als reichhaltig bzw. als üppig (halber Bonus obendrauf)
  mood: { full: 25, half: 10, nothing: -30, unserved: -30, choice: 8, dish: 10, bed: 12, noBed: -35, chapel: 5, fire: 8, summit: 5, shelter: 5, trouble: -25, closed: -15 },
  repGain: 0.012, repDrop: 0.04, repWin: 1, repLoss: 2.5,   // Ruf-Änderung je Gast = (Stimmung − 50) × repGain (Ärger wiegt schwerer: × repDrop), begrenzt
  standing: 6,               // Stehplätze auf der Terrasse zusätzlich zu den Sitzplätzen
  menuHikers: 3,             // Wanderer im Titelbild (nur Belebung)
};
NAMES.wanderer = ['Alois', 'Bärbel', 'Christa', 'Dieter', 'Erika', 'Fritz', 'Gerda', 'Heinz', 'Inge', 'Jakob', 'Karin', 'Ludwig', 'Monika', 'Norbert', 'Ottilie', 'Paul', 'Rosa', 'Sigi', 'Theres', 'Ulli', 'Vroni M.', 'Werner', 'Xaverl', 'Zita'];
NAMES.orte = ['Rosenheim', 'Tölz', 'Kufstein', 'Garmisch', 'Mittenwald', 'München', 'Innsbruck', 'Lenggries', 'Schliersee', 'Salzburg', 'Augsburg', 'Reutte'];

(() => {
  const X = Sim.X, G = BALANCE.gaeste;
  const st = () => Sim.S;
  const FOODS = ['bergkaese', 'kaese', 'forelle', 'wildbret'], DRINKS = ['sirup', 'milch'], MENU = FOODS.concat(DRINKS), DISHES = [];
  // Gerichte kennzeichnet das Hof-Modul (RES.x.dish) – es wird erst nach dieser Datei geladen, darum wird die Karte bei Bedarf ergänzt.
  // Rohe Eier und Mehl kommen nicht auf den Tisch: Eierspeisen gibt es nur gekocht (Kaiserschmarrn, Kuchen).
  function syncMenu() {
    for (const k of RES_ORDER) if (RES[k].dish && !DISHES.includes(k)) { DISHES.push(k); FOODS.unshift(k); MENU.unshift(k); }
    return MENU;
  }
  const MODS = [];   // Faktoren anderer Module auf den Zustrom (Ruf-Stufen, Festtage)
  function addMenu(k, drink) { if (MENU.includes(k)) return; (drink ? DRINKS : FOODS).push(k); MENU.push(k); }
  const isDish = k => !!RES[k] && !!RES[k].dish;
  const price = k => G.prices[k] || Math.max(2, Math.round((BALANCE.prices[k] || 5) * (isDish(k) ? G.dishMarkup : G.markup)));
  // RES.x.when(S): die Ware gibt es auf dieser Alm (noch) nicht – dann steht sie nicht auf der Karte und niemand fragt danach
  const avail = k => !RES[k] || !RES[k].when || !!RES[k].when(st());
  const serves = k => st().inn.serve[k] !== false;
  const offered = k => !!RES[k] && serves(k) && st().res[k] >= 1;
  const isInn = b => !!b && b.type === 'wirtshaus';
  const wirt = b => { const a = b.worker && Sim.getA(b.worker); return a && !a.arriving ? a : null; };
  const open = b => isInn(b) && Sim.usable(b) && !!wirt(b);
  const mood = (g, d) => { g.mood = clamp(g.mood + d, 0, 100); };
  const warnOnce = (key, text, kind) => { const I = st().inn; if (I.warned[key]) return; I.warned[key] = 1; Bus.emit('toast', text, kind || 'warn'); };
  // Milch steht auch in den Ställen: über die Kernaktion entnehmen, damit die Stallbestände mitgekürzt werden
  const takeRes = k => { st().res[k] -= 1; if (k === 'milch') X.trimMilk(); };
  // Wonach gefragt wird: Solange Gäste da oder im Anstieg sind, soll von jedem freigegebenen Gericht genug für die Hungrigen bereitstehen
  function demand() {
    const S = st(); syncMenu();
    if (!DISHES.length || !S.buildings.some(open)) return [];
    const hungry = S.guests.filter(g => !g.cos && g.goal !== 'durch' && g.inn && !g.meals && (g.state === 'walk' || g.state === 'eat')).length;
    if (!hungry) return [];
    return DISHES.filter(k => serves(k) && avail(k) && (S.res[k] || 0) < Math.max(1, Math.ceil(hungry / DISHES.length)))
      .sort((p, q) => (S.res[p] || 0) - (S.res[q] || 0));
  }

  // ------------------------------- Plätze ----------------------------------
  // Terrasse vor dem Haus (im Grundriss): zwei Tische mit je vier Sitzplätzen, dazu Stehplätze am Geländer
  // Ausbaustufen haben mehr Sitzplätze (Kennwert seats, je Tisch vier): TABLES = Lage der Tische je Tischzahl (dieselben Maße nutzt das Modell)
  const TABLES = { 2: [-3.1, 3.1], 3: [-3.5, 0, 3.5], 4: [-3.9, -1.3, 1.3, 3.9] };
  function seatLocal(i, n) {
    if (i < n) { const T = TABLES[n >> 2] || TABLES[2], tx = T[(i >> 2) % T.length], sx = (i & 1 ? 0.55 : -0.55) * (T.length > 3 ? 0.8 : 1), front = i & 2 ? 1 : -1; return [tx + sx, 2.1 + front * 0.8, front > 0 ? Math.PI : 0, 1]; }
    return [[-4.4, 4.4, -2.0, 2.0, -3.2, 3.2][(i - n) % 6], 3.85, 0, 0];
  }
  function seatOf(b, i) {
    const l = seatLocal(i, Sim.prop(b, 'seats')), p = Sim.localToWorld(b, l[0], l[1]);
    return { x: p[0], z: p[1], hd: l[2] + b.rot * Math.PI / 2, sit: l[3] };
  }
  function freeSeat(b) {
    const S = st(), n = Sim.prop(b, 'seats') + G.standing;
    for (let i = 0; i < n; i++) if (!S.guests.some(g => g.inn === b.id && g.seat === i)) return i;
    return null;
  }
  const guestsAt = id => st().guests.filter(g => g.inn === id && (g.state === 'eat' || g.state === 'rest'));
  // Das Gasthaus mit den wenigsten Gästen (auch eines ohne Wirt – das merken die Wanderer erst oben)
  function pickInn(except) {
    let best = null, bn = 1e9;
    for (const b of st().buildings) {
      if (!isInn(b) || b === except || !Sim.usable(b)) continue;
      const n = st().guests.filter(g => g.inn === b.id).length + (open(b) ? 0 : 100);
      if (n < bn) { bn = n; best = b; }
    }
    return best;
  }
  // Betten gibt es nur, wo ein Wirt da ist: im Gasthaus selbst und in den Matratzenlagern dazu
  function bedHouses(except) {
    const S = st(), any = S.buildings.some(b => b !== except && open(b));
    return any ? S.buildings.filter(b => b !== except && BUILDINGS[b.type].beds && Sim.usable(b) && (!isInn(b) || open(b))) : [];
  }
  function beds() {
    const S = st(); let cap = 0;
    for (const b of bedHouses()) cap += Sim.prop(b, 'beds');
    const used = S.guests.filter(g => g.bed).length;
    return { cap, used, free: Math.max(0, cap - used) };
  }
  function freeBed(except) {
    const S = st();
    return bedHouses(except).find(b => S.guests.filter(g => g.bed === b.id).length < Sim.prop(b, 'beds')) || null;
  }

  // -------------------------------- Wege -----------------------------------
  let north = null;
  Bus.on('map:build', () => { north = null; });   // der Nordrand wandert mit der Kartengröße
  // Ausstieg Richtung Hausberg: begehbare Stelle am Nordrand der Spielfläche
  function northExit() {
    if (north) return north;
    if (Terrain.pass) return north = [Terrain.pass.x, Terrain.pass.z + 3];   // Hochgebirge: der Übergang am Joch
    for (let z = -(Terrain.PLAY_R - 3); z < -60 && !north; z += 2) for (const x of [-22, -14, -30, -6, -38, 2, 10, -46]) {
      if (Terrain.inPlay(x, z) && Terrain.slope(x, z) < 0.5 && !Terrain.isWater(x, z)) { north = [x, z]; break; }
    }
    return north || (north = [-20, -70]);
  }
  // Weg zum Nordausstieg: im Hochgebirge über den markierten Steig (Sim.berg), sonst geradewegs
  const northPath = g => { const n = northExit(); return (Sim.berg && Sim.berg.pathTo && Sim.berg.pathTo(g.x, g.z, 'pass')) || Sim.findPath(g.x, g.z, n[0], n[1]); };
  function trailDown(x, z) {
    // wer schon auf dem Saumpfad ist, dreht an Ort und Stelle um
    const onTrail = z > 18 && Math.abs(x - Terrain.pathX(z)) < 5, p = onTrail ? [] : Sim.findPath(x, z, Terrain.pathX(20), 20);
    for (let q = onTrail ? Math.floor(z / 5) * 5 + 5 : 25; q <= X.VALLEY.z + 2; q += 5) p.push([Terrain.pathX(q), q]);
    if (!p.length) p.push([Terrain.pathX(X.VALLEY.z + 2), X.VALLEY.z + 2]);
    return p;
  }
  function go(g, path, then, status) { g.state = 'walk'; g.path = path; g.pi = 0; g.then = then; g.anim = 'walk'; g.sit = 0; if (status) g.status = status; }
  function toInn(g, b, trail) {
    const i = freeSeat(b), d = Sim.doorOf(b);
    g.inn = b.id; g.seat = i;
    const p = trail ? X.trailFromValley(d[0], d[1]) : Sim.findPath(g.x, g.z, d[0], d[1]);
    if (i !== null) { const s = seatOf(b, i); p.push([s.x, s.z]); }
    go(g, p, 'inn', trail ? 'Steigt den Saumpfad herauf' : 'Geht zum Berggasthaus');
  }
  function toLook(g, trail) {
    const x = 6 + Math.random() * 14, z = 6 + Math.random() * 10;
    go(g, trail ? X.trailFromValley(x, z) : Sim.findPath(g.x, g.z, x, z), 'look', trail ? 'Steigt den Saumpfad herauf' : 'Schaut sich auf der Alm um');
  }

  // ------------------------------- Ablauf ----------------------------------
  function rate(g) {
    if (g.cos || g.goal === 'durch' || g.rated) return;
    g.rated = true;
    const I = st().inn, d = clamp((g.mood - 50) * (g.mood < 50 ? G.repDrop : G.repGain), -G.repLoss, G.repWin);
    I.rep = clamp(I.rep + d, 0, 100);
    Sim.addStat(d >= 0 ? 'guests.happy' : 'guests.unhappy', 1);
    Bus.emit('guest:rated', g, d); Bus.emit('guest:rep', I.rep);
  }
  function leave(g, status, hurry) {
    g.seat = null; g.bed = null; g.inn = null; g.inside = false; g.asleep = false;
    rate(g);
    go(g, trailDown(g.x, g.z), 'exitS', status || 'Steigt ins Tal ab'); g.run = !!hurry;
  }
  function remove(g) {
    const S = st(), i = S.guests.indexOf(g);
    if (i >= 0) S.guests.splice(i, 1);
    Bus.emit('guest:left', g);
  }
  function pay(g, n, what) {
    const S = st();
    S.res.taler += n; S.inn.today += n; S.inn.total += n; g.paid += n;
    Sim.addStat('earned.gaeste', n);
    Bus.emit('guest:paid', g, n, what);
  }
  function book(g, except) {
    const b = freeBed(except);
    if (!b) {
      mood(g, G.mood.noBed); Bus.emit('guest:nobed', g);
      warnOnce('bed', 'Im Berggasthaus ist kein Bett mehr frei – Wanderer steigen enttäuscht wieder ab. Ein Matratzenlager schafft Platz.');
      return false;
    }
    g.bed = b.id; mood(g, G.mood.bed); pay(g, Math.round(G.bedPrice * (g.rich || 1)), 'bett');
    return true;
  }
  function evening(g) { g.state = 'rest'; g.evening = true; g.t = 0; g.anim = 'idle'; g.status = g.stay ? 'Genießt die Sommerfrische' : 'Genießt den Abend auf der Alm'; }
  function toSummit(g) {
    const n = northExit();
    g.seat = null;
    go(g, northPath(g), 'exitN', 'Steigt zum Hausberg auf');
  }
  // Nach dem Essen: Gipfel, Bett oder Abstieg
  function afterMeal(g) {
    const S = st();
    if (g.goal === 'gipfel' && !g.summited) {
      if (S.clock > G.summitUntil + 1.5 || S.weather.type === 'storm' || S.weather.type === 'brewing') g.goal = 'einkehr';   // zu spät oder zu gefährlich
      else {
        if (!g.bed && !book(g)) { leave(g, 'Kein Bett frei – steigt wieder ab'); return; }
        toSummit(g); return;
      }
    }
    if (g.bed) { evening(g); return; }
    if (g.stay) { if (book(g)) evening(g); else leave(g, 'Kein Zimmer frei – reist wieder ab'); return; }   // Sommerfrischler nehmen gleich ein Zimmer
    if (S.clock >= G.lateFrom || S.clock < 5) {
      if (book(g)) evening(g); else leave(g, 'Kein Bett frei – steigt wieder ab');
      return;
    }
    g.state = 'rest'; g.evening = false; g.t = G.restTime * (0.6 + 0.8 * Math.random()); g.anim = 'idle'; g.status = 'Rastet und schaut ins Tal';
  }
  const ARRIVE = {
    inn(g) {
      const S = st(), b = Sim.getB(g.inn);
      if (!isInn(b) || !Sim.usable(b)) { const o = pickInn(); if (o) toInn(g, o); else if (g.cos || g.goal === 'durch') toLook(g); else { mood(g, G.mood.closed); leave(g, 'Findet kein Gasthaus – steigt wieder ab'); } return; }
      g.state = 'eat'; g.served = false; g.t = G.patience; g.anim = 'idle'; g.status = g.meals ? 'Hat Durst nach dem Gipfel' : 'Wartet auf die Brotzeit';
      if (g.seat !== null) { const s = seatOf(b, g.seat); g.hd = s.hd; g.sit = s.sit; }
      if (!g.was) {
        g.was = true; Sim.addStat('guests.arrived', 1);
        if (S.buildings.some(q => q.type === 'kapelle' && Sim.usable(q))) mood(g, G.mood.chapel);
        if (g.goal === 'gipfel' && S.clock > G.summitUntil) g.goal = 'einkehr';
        Bus.emit('guest:arrived', g, b);
        if (!S.flags.gaesteDa) { S.flags.gaesteDa = true; Bus.emit('toast', 'Die ersten Wanderer kehren im Berggasthaus ein!', 'good'); }
      }
      if (X.isNight()) { g.served = true; g.t = 0; }   // der Wirt schläft schon
    },
    look(g) { g.state = 'rest'; g.evening = false; g.t = 8 + Math.random() * 12; g.anim = 'idle'; g.status = 'Schaut sich auf der Alm um'; },
    exitN(g) {
      if (g.goal === 'durch' || g.cos) { remove(g); return; }
      g.state = 'away'; g.t = G.awayTime * (0.8 + 0.4 * Math.random()); g.status = 'Ist auf dem Hausberg unterwegs';
    },
    exitS(g) { remove(g); },
  };
  // Der Wirt bringt die Bestellung: eine Speise und ein Getränk aus dem freigegebenen Vorrat
  function serve(g) {
    const S = st();
    g.served = true;
    syncMenu();
    const foods = FOODS.filter(offered), drinks = DRINKS.filter(offered), order = [];
    // Frisch Gekochtes aus der Almküche geht vor Käse, Fisch und Wild
    const hot = foods.filter(isDish), plain = foods.filter(k => !isDish(k));
    if (foods.length && !g.meals) order.push(hot.length && (!plain.length || Math.random() < G.dishShare) ? pick(hot) : pick(plain));
    if (drinks.length) order.push(pick(drinks));
    if (!order.length && foods.length) order.push(pick(foods));
    if (!order.length) {
      mood(g, G.mood.nothing); g.t = 3; g.status = 'Bekommt nichts – die Küche ist leer'; Sim.addStat('guests.hungry', 1);
      Bus.emit('guest:hungry', g);
      warnOnce('food', 'Im Berggasthaus gibt es nichts zu essen und zu trinken – die Wanderer ziehen enttäuscht ab.');
      return 0;
    }
    let sum = 0;
    const kinds = MENU.filter(offered).length;   // Vielfalt der Karte (vor dem Auftragen gezählt), Gerichte zählen mit
    for (const k of order) { takeRes(k); sum += price(k); Sim.addStat('ausgeschenkt.' + k, 1); }
    mood(g, order.length > 1 || g.meals ? G.mood.full : G.mood.half);
    if (kinds >= G.choice) mood(g, G.mood.choice * (kinds >= G.choiceRich ? 1.5 : 1));
    if (order.some(isDish)) { mood(g, G.mood.dish); Sim.addStat('guests.dishes', 1); }
    g.meals++; g.t = G.eatTime * (0.8 + 0.4 * Math.random()); g.anim = 'eat';
    g.status = 'Lässt sich ' + order.map(k => RES[k].name.replace(/ \(.*/, '')).join(' und ') + ' schmecken';
    Sim.addStat('guests.served', 1);
    pay(g, sum, 'bewirtung');
    return sum;
  }
  function stepGuest(g, dt, S, storm, trouble) {
    if (trouble && !g.saw && !g.cos && g.state !== 'away' && g.state !== 'sleep' && g.z < 100) {
      g.saw = true; mood(g, G.mood.trouble);
    }
    switch (g.state) {
      case 'walk':
        g.anim = 'walk';
        if (X.follow(g, g.path, G.speed * (g.run ? 1.7 : 1), dt)) ARRIVE[g.then](g);
        break;
      case 'eat': case 'rest': {
        const b = g.inn && Sim.getB(g.inn);
        if (storm && !b) { leave(g, 'Flieht vor dem Gewitter ins Tal', true); break; }
        const inside = storm && open(b);
        if (inside && !g.inside) { g.status = 'Sucht Schutz im Gasthaus'; if (!g.sheltered) { g.sheltered = true; mood(g, G.mood.shelter); } }
        if (!inside && g.inside) g.status = g.state === 'eat' && !g.served ? 'Wartet auf die Brotzeit' : 'Sitzt wieder auf der Terrasse';
        g.inside = inside;
        if (inside) break;   // drinnen wartet man das Gewitter ab
        if (g.state === 'eat') {
          g.t -= dt;
          if (g.t > 0) break;
          if (!g.served) { mood(g, G.mood.unserved); g.status = 'Wurde nicht bedient'; Sim.addStat('guests.hungry', 1); warnOnce('wirt', 'Im Berggasthaus wartet man vergeblich auf die Bedienung – es fehlt ein Wirt.'); g.served = true; }
          afterMeal(g);
        } else if (g.evening) {
          if (S.clock >= G.bedtime || X.isNight()) {
            if (S.buildings.some(q => q.type === 'feuerstelle' && q.lit)) mood(g, G.mood.fire);
            const h = Sim.getB(g.bed);
            if (!h) { leave(g, 'Findet sein Bett nicht mehr – steigt ab'); break; }
            const d = Sim.doorOf(h);
            g.state = 'sleep'; g.asleep = true; g.seat = null; g.sit = 0; g.x = d[0]; g.z = d[1]; g.anim = 'idle'; g.wake = G.wakeFrom + Math.random() * 1.2; g.status = 'Schläft im ' + BUILDINGS[h.type].name;
            Sim.addStat('guests.nights', 1);
          }
        } else {
          g.t -= dt;
          if (g.t > 0) break;
          if (g.goal === 'durch' || g.cos) { if (Math.random() < 0.5) { go(g, northPath(g), 'exitN', 'Wandert weiter zum Hausberg'); } else leave(g, 'Wandert zurück ins Tal'); }
          else leave(g);
        }
        break;
      }
      case 'away': {
        g.t -= dt;
        if (g.t > 0 || storm) break;   // bei Gewitter wartet man oben in einer Felsnische
        const n = northExit(); g.x = n[0]; g.z = n[1]; g.summited = true; mood(g, G.mood.summit);
        const b = (isInn(Sim.getB(g.inn)) && Sim.usable(Sim.getB(g.inn)) && Sim.getB(g.inn)) || pickInn();
        if (b) { toInn(g, b); g.status = 'Kommt vom Hausberg zurück'; } else leave(g, 'Kommt vom Hausberg und steigt ab');
        break;
      }
      case 'sleep':
        if (S.frozenClock || !(S.clock >= g.wake && S.clock < 12)) break;
        // Sommerfrischler (g.stay = Nächte) bleiben: Frühstück im Gasthaus, den Tag über auf der Terrasse, am Abend wieder ins Bett
        if (g.stay > 1 && Sim.getB(g.bed) && pickInn()) {
          g.stay--; g.asleep = false; g.meals = 0; g.evening = false; Bus.emit('guest:morning', g);
          if (g.mood < 25) { leave(g, 'Hat genug von dieser Sommerfrische – reist vorzeitig ab'); break; }
          pay(g, Math.round(G.bedPrice * (g.rich || 1)), 'bett'); toInn(g, pickInn()); g.status = 'Geht zum Frühstück';
        } else leave(g, 'Steigt nach der Nacht auf der Alm ins Tal ab');
        break;
    }
  }

  // ------------------------------- Zustrom ---------------------------------
  const active = S => S.inn.on === null || S.inn.on === undefined ? S.mode === 'endless' : !!S.inn.on;
  function factor() {
    const S = st();
    if (X.isNight() || S.clock < G.from || S.clock >= G.to || SEASONS[S.season].trader === false) return 0;
    const se = G.season[S.season], w = G.weather[S.weather.type];
    const f = (se === undefined ? 0.6 : se) * (w === undefined ? 1 : w);
    if (!S.buildings.some(b => isInn(b) && Sim.usable(b))) return f * G.noInn;
    let m = 1; for (const h of MODS) { const v = h(S); if (typeof v === 'number') m *= v; }
    return f * m * (G.repMin + (G.repMax - G.repMin) * S.inn.rep / 100);
  }
  function spawn(n, opt = {}) {
    const S = st(), out = [];
    const b = opt.goal === 'durch' || opt.cosmetic ? null : pickInn();
    const goal = !b ? 'durch' : opt.goal || (Math.random() < G.summitShare ? 'gipfel' : 'einkehr');
    const grp = S.nextId, from = pick(NAMES.orte);
    for (let i = 0; i < (n || 1); i++) {
      const g = { id: S.nextId++, grp, name: pick(NAMES.wanderer), from, v: Math.floor(Math.random() * 1e6), x: Terrain.pathX(X.VALLEY.z) + (i % 2) * 0.9, z: X.VALLEY.z + i * 1.7, hd: Math.PI, anim: 'walk',
        state: 'walk', path: [], pi: 0, then: 'look', t: 0, goal, mood: 50, paid: 0, meals: 0, inn: null, seat: null, sit: 0, bed: null, status: '', cos: !!opt.cosmetic };
      if (opt.stay > 0 && b) { g.stay = opt.stay; g.rich = opt.rich || 1; g.goal = 'einkehr'; }
      S.guests.push(g);
      if (b && opt.arrived) {
        g.inn = b.id; g.seat = freeSeat(b);
        const p = g.seat !== null ? seatOf(b, g.seat) : { x: Sim.doorOf(b)[0], z: Sim.doorOf(b)[1] };
        g.x = p.x; g.z = p.z; ARRIVE.inn(g);
      } else if (b) toInn(g, b, true);
      else toLook(g, true);
      Bus.emit('guest:add', g); out.push(g);
    }
    return out;
  }
  const groupSize = () => { const r = Math.random(); return r < G.group[0] ? 1 : r < G.group[1] ? 2 : 3; };
  function inflow(dt, S) {
    const f = factor(); if (f <= 0) return;
    const I = S.inn; I.t -= dt * f; if (I.t > 0) return;
    I.t = G.interval * (0.6 + 0.8 * Math.random());
    let inn = 0; for (const b of S.buildings) if (isInn(b) && Sim.usable(b)) inn += Sim.prop(b, 'seats') + G.standing;   // Plätze aller Gasthäuser (Ausbaustufen fassen mehr)
    if (S.guests.filter(g => g.state !== 'away' && g.state !== 'sleep').length >= (inn || 4)) return;
    spawn(groupSize());
  }
  // Titelbild: ein paar Wanderer als Belebung, ohne Wirkung auf Vorräte, Kasse oder Ruf
  function ambience(dt, S) {
    const I = S.inn; I.t -= dt; if (I.t > 0) return;
    I.t = 14 + Math.random() * 18;
    if (S.guests.length < G.menuHikers) spawn(1 + (Math.random() < 0.4 ? 1 : 0), { cosmetic: true });
  }

  // -------------------------------- Wirt -----------------------------------
  const walkTo = (x, z, s) => ({ k: 'go', x, z, s, path: [[x, z]] });   // kurzer Weg auf der Terrasse (liegt im Grundriss, daher ohne Wegsuche)
  X.ACTIONS.gaestePi = a => { a.pi = 0; };
  X.ACTIONS.bewirten = (a, s) => {
    a.carry = null;
    const g = st().guests.find(q => q.id === s.guest);
    if (g && g.state === 'eat' && !g.served && !g.inside) serve(g);
  };
  X.PLANNERS.wirtshaus = (a, b) => {
    const S = st(), d = Sim.doorOf(b), home = Sim.localToWorld(b, 0.9, 0.5), plan = [];
    if (dist2(a.x, a.z, b.x, b.z) > 8) plan.push(X.go(d[0], d[1], 'Geht zum Gasthaus'));
    const g = S.guests.find(q => q.inn === b.id && q.state === 'eat' && !q.served && !q.inside);
    if (!g) {
      const n = guestsAt(b.id).length;
      plan.push(X.act('gaestePi'), walkTo(home[0], home[1], 'Geht zur Schank'), X.wait(2.5, n ? 'Schaut nach den Gästen' : SEASONS[S.season].trader === false ? 'Wartet auf den Frühling – im Winter kommt niemand herauf' : 'Wartet auf Gäste'));
      return plan;
    }
    const dish = syncMenu() && DISHES.find(offered), food = FOODS.some(offered), any = food || DRINKS.some(offered);
    plan.push(X.act('gaestePi'), walkTo(home[0], home[1], 'Holt die Brotzeit aus der Küche'), X.anim('work', 1.5, 'Richtet die Brotzeit her', { busy: b.id, fx: b.x, fz: b.z }));
    if (any) plan.push(X.act('carry', { what: dish ? 'korb' : food ? 'kaese' : 'milch' }));
    plan.push(X.act('gaestePi'), walkTo(g.x - Math.sin(g.hd) * 0.8, g.z - Math.cos(g.hd) * 0.8, any ? 'Trägt auf' : 'Muss die Gäste vertrösten'),
      X.anim('idle', G.serveTime, 'Bewirtet ' + g.name, { fx: g.x, fz: g.z, busy: b.id }), X.act('bewirten', { guest: g.id }));
    return plan;
  };

  // ------------------------------- Hooks -----------------------------------
  const freshInn = (mission) => ({ on: mission && mission.gaeste !== undefined ? !!mission.gaeste : null, rep: mission && mission.start && mission.start.ruf !== undefined ? mission.start.ruf : G.repStart,
    t: G.interval * 0.4, today: 0, last: 0, total: 0, day: 1, serve: { bergkaese: false }, warned: {} });
  Sim.hooks.newGame.push((S, mission) => { S.guests = []; S.inn = freshInn(mission); troubleT = 0; trouble = false; });
  Sim.hooks.migrate.push(S => {
    if (!Array.isArray(S.guests)) S.guests = [];
    if (!S.inn) { S.inn = freshInn(null); S.inn.day = S.day; }
    if (!S.inn.serve) S.inn.serve = { bergkaese: false };
    if (!S.inn.warned) S.inn.warned = {};
  });
  let troubleT = 0, trouble = false;
  Sim.hooks.update.push((dt, S) => {
    const I = S.inn; if (!I) return;
    if (I.day !== S.day) { I.day = S.day; I.last = I.today; I.today = 0; I.warned = {}; }
    if (S.mode === 'menu') ambience(dt, S); else if (active(S)) inflow(dt, S);
    if (!S.guests.length) return;
    // Brand, Überfall oder Seuche auf der Alm verderben den Gästen den Tag (Module ereignisse/kampf können fehlen)
    troubleT -= dt;
    if (troubleT <= 0) { troubleT = 2; trouble = S.buildings.some(b => b.fire > 0) || (Array.isArray(S.foes) && S.foes.length > 0) || S.agents.some(a => a.sick > 0); }
    const storm = S.weather.type === 'storm';
    for (let i = S.guests.length - 1; i >= 0; i--) { const g = S.guests[i]; if (g) stepGuest(g, dt, S, storm, trouble); }
  });
  // Abriss oder Zerstörung: Gäste an diesem Haus weichen aus oder steigen ab (b steht hier noch in S.buildings)
  Sim.hooks.demolish.push(b => {
    if (!isInn(b) && b.type !== 'lager_gaeste') return;
    const S = st(), d = Sim.doorOf(b);
    for (const g of S.guests.slice()) {
      const hadBed = g.bed === b.id, here = g.inn === b.id;
      if (!hadBed && !here) continue;
      if (hadBed) g.bed = null;
      if (here) { g.inn = null; g.seat = null; g.sit = 0; }
      if (g.state === 'away') continue;                    // merkt es erst bei der Rückkehr
      if (g.inside || g.asleep) { g.x = d[0]; g.z = d[1]; g.inside = false; }
      const other = here ? pickInn(b) : null;
      if (g.state === 'sleep') {
        const nb = freeBed(b);
        if (nb) { g.bed = nb.id; const nd = Sim.doorOf(nb); g.x = nd[0]; g.z = nd[1]; continue; }   // zieht mitten in der Nacht um
        mood(g, G.mood.noBed); leave(g, 'Steht ohne Bett da – steigt in der Nacht ab');
      } else if (here && other && open(other)) toInn(g, other);
      else if (here) { mood(g, G.mood.closed); leave(g, 'Das Gasthaus ist weg – steigt wieder ab'); }
      else if (hadBed) { const nb = freeBed(b); if (nb) g.bed = nb.id; else { mood(g, G.mood.noBed); if (g.state !== 'walk') leave(g, 'Steht ohne Bett da – steigt wieder ab'); } }
    }
  });

  Sim.gaeste = {
    list: () => st().guests,
    reputation: () => st().inn.rep,
    setReputation(v) { st().inn.rep = clamp(v, 0, 100); Bus.emit('guest:rep', st().inn.rep); },
    spawn, beds,
    income: () => ({ today: st().inn.today, yesterday: st().inn.last, total: st().inn.total }),
    enable(on) { st().inn.on = on === null || on === undefined ? null : !!on; },
    enabled: () => active(st()),
    rate: () => factor() * (G.to - G.from) / 24 * BALANCE.dayLength / G.interval,
    menu: () => syncMenu().filter(k => RES[k] && avail(k)).map(k => ({ res: k, price: price(k), on: serves(k), stock: Math.floor(st().res[k] || 0), dish: isDish(k) })),
    dishes: () => { syncMenu(); return DISHES.slice(); }, demand,
    price, serves,
    setServe(res, on) { st().inn.serve[res] = !!on; },
    seatOf, open, guestsAt, addMenu, mods: MODS, mood,
    kill(g) { if (!st().guests.includes(g)) return false; remove(g); return true; },   // Gast sofort entfernen (Sim.entf) – meldet guest:left
    goalText: g => g.stay ? `Sommerfrische – bleibt noch ${g.stay} ${g.stay === 1 ? 'Nacht' : 'Nächte'}` : g.cos || g.goal === 'durch' ? 'Wandert nur durch' : g.goal === 'gipfel' ? (g.summited ? 'War auf dem Hausberg, bleibt über Nacht' : 'Will auf den Hausberg und über Nacht bleiben') : g.bed ? 'Bleibt über Nacht' : 'Will einkehren und wieder absteigen',
    get MENU() { return syncMenu(); },
  };
})();
