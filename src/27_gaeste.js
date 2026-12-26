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
//             state: 'walk' | 'eat' | 'rest' | 'away' (am Berg: mit g.kl sichtbar auf dem Gipfelanstieg, sonst nicht zu sehen) | 'sleep'
//             g.kl = { ph: 'seil' (wartet am Einstieg aufs Anseilen) | 'auf' | 'oben' | 'ab', d (Meter ab dem Einstieg entlang Terrain.routes.gipfel),
//                      D (Ziel: der Gipfel bzw. der Fuß des ersten ungesicherten Felsabschnitts), top (1 = D ist der Gipfel), slot (Platz am Seil:
//                      1 = hinter dem Führer; 0 = geht frei), r (Gipfelrast, s), ok (war am Ziel), um (Grund der Umkehr), halt (sitzt fest, s),
//                      irr (verläuft sich ab dieser Strecke), h (Heimweg vom Einstieg, s), wo (Platz beim Warten) } – nur Zahlen: Speichern/Laden mitten im Anstieg
//             g.seil (am Seil eines Führers), g.top (1 = stand am Gipfel, 0 = kam nicht bis hinauf), g.morgen (1 = steigt erst morgen früh auf,
//                      2 = ist nach der Nacht aufgebrochen, 3 = zurück), g.heim (zügig auf dem Rückweg vom Berg)
//             goal:  'einkehr' | 'gipfel' (will zum Hausberg und übernachtet) | 'durch' (Durchwanderer, bringt nichts ein)
//             g.asleep / g.inside (Schutz vor dem Gewitter) = nicht sichtbar; g.cos = nur Belebung (Titelbild)
//             g.wt (wartet im Gehen noch so viele Sekunden, z. B. am Sammelpunkt g.wx/g.wz auf den Bergführer), g.wn (danach Weg neu suchen)
//           S.inn = { on, rep, t, today, last, total, day, serve: { ware: false = gesperrt }, warned, sonst: { today, last } }
//             on: null = Zustrom nur im Endlosspiel, true/false = von der Mission geschaltet
//           b.kasse = { today, last } am Gasthaus: dessen eigener Anteil an S.inn.today/last (fehlt, solange dort nichts einging)
//           S.inn.sonst = was in S.inn.today/last an keinem Haus hängt (Feste, die Kasse abgerissener Häuser) – es gilt stets:
//             Summe der b.kasse + S.inn.sonst = S.inn (heute wie gestern)
//
// API  Sim.gaeste:
//   list()                Wanderer (Feld S.guests)
//   reputation()          Ruf 0…100;  setReputation(v)
//   spawn(n, opt)         Gruppe aus n Wanderern erzeugen → Feld der Gäste. opt: { goal: 'einkehr'|'gipfel'|'durch',
//                         arrived: true (sitzen sofort im Gasthaus), cosmetic: true (ohne jede Wirkung),
//                         stur: true (Gipfelgeher, der gleich nach dem Essen losgeht, auch wenn der Tag für die Tour nicht mehr reicht) }
//   beds(b?)              { cap, used, free, rest } der Alm (rest = davon belegt in Häusern, die gerade keine Betten vergeben: used − rest
//                         liegen in den cap Betten der offenen Häuser); mit Haus dessen eigene { cap, used, free, zu } (zu: vergibt keine, cap 0)
//   income(b?)            { today, yesterday, total } in Talern; mit Haus nur dessen eigene Kasse { today, yesterday }
//   sonstiges()           { today, yesterday }: der Teil von income(), der an keinem Haus hängt (Feste, abgerissene Häuser)
//   kassiere(n, b?)       n Taler in die Kasse der Alm buchen – in die des Gasthauses b, ohne Haus unter „Sonstiges“ (die Taler selbst
//                         schreibt der Aufrufer gut: 2f_gaudi.js für Eintritt und Zeche, 2i_schmuggel.js für Kaffee und Tabak am Tisch)
//   enable(on)            zufälligen Zustrom schalten (true/false; null = Vorgabe: nur im Endlosspiel);  enabled()
//   rate()                erwartete Wandergruppen je Tag unter den jetzigen Bedingungen (0 = es kommt niemand)
//   menu()                [{ res, price, on, stock, dish }] – was ausgeschenkt werden kann;  price(res)
//   setServe(res, on), serves(res)   Ausschank je Ware freigeben oder sperren
//   dishes()              Gerichte auf der Karte: alle Waren mit RES.x.dish = true (Almküche, 28_hof.js) – das Beste, was es gibt
//   demand()              Gerichte, nach denen gerade Gäste fragen und die knapp sind ([Ware, …], knappste zuerst) – danach
//                         richtet sich die Köchin der Almküche; leer, wenn kein Gast da oder unterwegs ist
//   MENU                  die ganze Karte (wächst um Gerichte, sobald ein Modul welche kennzeichnet)
//   seatOf(b, i), open(b), guestsAt(id), goalText(g)
//   steig(g)              Gast auf dem Gipfelanstieg: { ph, d, len, frac (0…1 des Wegs zu seinem Ziel), slot, halt (sitzt fest), top, x, z } oder null
//   steigPos(d)           Punkt des Gipfelanstiegs d Meter über dem Einstieg → [x, z, Richtung bergauf] (für den Bergführer vor seiner Seilschaft)
//   seilschaft(gäste, ab?) seilt Gäste am Berg an (Plätze 1, 2, … hinter dem Führer; g.seil): die am Einstieg Wartenden steigen gemeinsam auf,
//                         mit ab = true steigen sie am Seil ab (Bergung) → Anzahl
//   umkehr(g, grund)      Gast (und wer mit ihm am Seil geht) kehrt um: 'wetter' | 'nacht' | 'zu' | 'fuehrer' | 'bergung' | … → bool
//   halt(g, sek, anteil?) Gast am Berg sitzt fest (hat sich verstiegen; ab dem Anteil des Anstiegs, sonst sofort) – nach sek steigt er allein ab
//   tourZeit(g)           geschätzte Dauer der Gipfeltour vom Gasthaus und zurück (s)
//   warte(g, sek, x?, z?, status?)  ein gehender Gast wartet (am Sammelpunkt x/z) – nach sek geht er allein weiter; sek = 0 hebt das Warten auf
//   aufbruch(gäste)       gemeinsamer Aufbruch zum Einstieg: der Erste voraus, die anderen auf demselben Weg in kurzem Abstand dahinter → Anzahl
//   voraus(g, m)          Punkt m Meter voraus auf dem Weg eines gehenden Gastes ([x, z]) – dort geht der Bergführer vor seiner Gruppe
//   absage(g, status?)    ein Gipfelgeher im Aufbruch bleibt doch im Gasthaus (Wetter) · wartet(g)
//   addMenu(ware, getränk?)   weitere Ware auf die Karte setzen (z. B. Schnaps aus 2f_gaudi.js); mods: Faktoren auf den Zustrom (mods.push(S => zahl))
//   spawn(n, { stay: nächte, rich: faktor })   Sommerfrischler: bleiben mehrere Nächte (g.stay), zahlen je Nacht bedPrice × rich; jeden Morgen kommt
//                         Bus 'guest:morning' (g) – wer sie verwöhnt oder vergrault, ändert ihre Stimmung mit mood(g, änderung)
// Bus:  guest:add (g) · guest:arrived (g, gasthaus) · guest:paid (g, taler, 'bewirtung'|'bett') · guest:hungry (g)
//       guest:nobed (g) · guest:rated (g, rufÄnderung) · guest:left (g) · guest:rep (ruf)
//       guest:steig (g) – steigt in den Gipfelanstieg ein · guest:summit (g, amGipfel) – oben angekommen · guest:umkehr (g, grund)
// Gipfelgeher (goal 'gipfel') gehen den Anstieg wirklich: vom Gasthaus zum Einstieg (Joch bzw. Nordrand), von dort sichtbar über
//   Terrain.routes.gipfel hinauf, kurze Rast am Gipfel, wieder herunter und zurück ins Gasthaus. Die Regeln des Steigs gelten: Felsabschnitte
//   ohne Klettersteig sind zu (Gletscherkarten: Sim.berg weist die Gäste schon unten ab; Alm: Rast unter den Schrofen statt am Gipfel),
//   bei Gewitter, Wettersturz und vor der Nacht wird umgekehrt (dann gilt der Gipfel als nicht erreicht). Reicht der Tag für die Tour nicht
//   mehr, bleiben sie über Nacht und brechen in aller Früh auf. Geführte (g.gf, 2h_schafe.js) warten am Einstieg aufs Anseilen.
// Statistik:  earned.gaeste, guests.arrived, guests.served, guests.nights, guests.happy, guests.unhappy, ausgeschenkt.<ware>
// Missionen:  mission.gaeste = true schaltet den Zustrom ein, mission.start.ruf setzt den Anfangsruf.
// ---------------------------------------------------------------------------
BUILDINGS.wirtshaus = { name: 'Berggasthaus', size: [11, 9], h: 6.5, cost: { bretter: 30 }, buildTime: 14, worker: 'Wirt', look: 'knecht', beds: 4, seats: 8, terrace: 0.3,
  desc: 'Wanderer kehren ein und zahlen gut für Käse, Milch und Sirup von der Alm – am besten für frisch Gekochtes aus der Almküche. Vier Betten für Übernachtungsgäste. Braucht einen Wirt – und Vorräte.' };
BUILDINGS.lager_gaeste = { name: 'Matratzenlager', size: [6, 5], h: 4, cost: { bretter: 12 }, buildTime: 8, beds: 6, small: true,
  desc: 'Sechs einfache Schlafplätze für Wanderer. Gehört zum Berggasthaus – ohne Wirt wird kein Platz vergeben.' };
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
  summitShare: 0.35, summitUntil: 13, awayTime: 70,   // wer bis 13 Uhr oben ist, kann noch auf den Hausberg; awayTime = Dauer am Berg auf kurzen Anstiegen (die Rast füllt auf)
  // Gipfelanstieg: Tempo der Gipfelgeher (Bergschritt, auch am Seil), Mindestrast am Gipfel (s), Abstand am Seil und vor dem Kreuz (m), so lange
  // warten Geführte am Einstieg aufs Anseilen (s), so viele Stunden vor Feierabend will man zurück sein, so weit abseits sitzt ein Verstiegener (m)
  climb: 3.6, gipfelRast: 15, seilGap: 1.6, kreuzGap: 2.6, seilWait: 90, backBy: 0.5, abseits: 2.5,
  marschGap: 1.8,            // Abstand der Geführten hintereinander auf dem Weg zum Einstieg (m)
  lateFrom: 15.5, bedtime: 20.3, wakeFrom: 6,
  choice: 3, choiceRich: 6,  // ab so vielen verschiedenen Waren im Ausschank gilt die Karte als reichhaltig bzw. als üppig (halber Bonus obendrauf)
  mood: { full: 25, half: 10, nothing: -30, unserved: -30, choice: 8, dish: 10, bed: 12, noBed: -35, chapel: 5, fire: 8, summit: 5, shelter: 5, trouble: -25, closed: -15 },
  repGain: 0.012, repDrop: 0.04, repWin: 1, repLoss: 2.5,   // Ruf-Änderung je Gast = (Stimmung − 50) × repGain (Ärger wiegt schwerer: × repDrop), begrenzt
  standing: 6,               // Stehplätze auf der Terrasse zusätzlich zu den Sitzplätzen
  menuHikers: 3,             // Wanderer im Titelbild (nur Belebung)
};
NAMES.wanderer = ['Alois', 'Bärbel', 'Christa', 'Dieter', 'Erika', 'Fritz', 'Gerda', 'Heinz', 'Inge', 'Jakob', 'Karin', 'Ludwig', 'Monika', 'Norbert', 'Ottilie', 'Paul', 'Rosa', 'Sigi', 'Theres', 'Ulli', 'Vroni M.', 'Werner', 'Xaverl', 'Zita'];
NAMES.wanderer.push('Amalie', 'Emanuel', 'Esther', 'Gabriel', 'Miriam', 'Samuel');
NAMES.wandrerin = ['Bärbel', 'Christa', 'Erika', 'Gerda', 'Inge', 'Karin', 'Monika', 'Ottilie', 'Rosa', 'Theres', 'Vroni M.', 'Zita', 'Amalie', 'Esther', 'Miriam'];   // die Frauen darunter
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
  // Ohne Haus: alle Betten der Alm zusammen; mit Haus: nur dessen eigene (fürs Infofenster). Ein Haus, das gerade keine Betten
  // vergibt (Gasthaus ohne Wirt, Lager ohne offenes Gasthaus), zählt wie in der Summe mit 0 Betten und meldet zu: true –
  // used kann dann trotzdem > 0 sein: schon gebuchte Betten bleiben belegt. Für die Alm heißt das: used zählt alle gebuchten Betten,
  // rest davon die in geschlossenen Häusern – sie belegen keines der cap Betten (sonst stünde „8 / 4“ da), frei sind die der offenen Häuser
  function beds(b) {
    const S = st(), offen = bedHouses(), belegt = h => S.guests.filter(g => g.bed === h.id).length;
    if (b) { const zu = !offen.includes(b), cap = zu ? 0 : Sim.prop(b, 'beds') || 0, used = belegt(b); return { cap, used, free: Math.max(0, cap - used), zu }; }
    let cap = 0, free = 0, da = 0;
    for (const h of offen) { const c = Sim.prop(h, 'beds'), u = belegt(h); cap += c; da += u; free += Math.max(0, c - u); }
    const used = S.guests.filter(g => g.bed).length;
    return { cap, used, free, rest: used - da };
  }
  // Wer hat noch ein Bett frei? own = das Gasthaus des Gastes: Dort schläft er am liebsten, dann im Matratzenlager unter dessen Dach,
  // dann in den übrigen Lagern und erst zuletzt in einem anderen Gasthaus (samt dessen Einbau) – sonst jeweils in Baureihenfolge.
  // Ob er überhaupt ein Bett bekommt, ändert die Reihenfolge nicht.
  function freeBed(except, own) {
    const S = st(), id = own ? own.id : 0;
    const rank = b => !id ? 0 : b.id === id ? 0 : b.host === id ? 1 : isInn(b) || isInn(Sim.getB(b.host)) ? 3 : 2;
    return bedHouses(except).filter(b => S.guests.filter(g => g.bed === b.id).length < Sim.prop(b, 'beds')).sort((p, q) => rank(p) - rank(q))[0] || null;
  }

  // -------------------------------- Wege -----------------------------------
  let north = null;
  Bus.on('map:build', () => { north = null; steigC = null; });   // der Nordrand wandert mit der Kartengröße
  // Gipfelanstieg ab dem Einstieg (Hochgebirge/Bergalm: das Joch, Alm: der Nordrand) – Punkte und Längen; die Regeln liefert Sim.berg
  let steigC = null;
  function steig() {
    if (steigC !== null) return steigC || null;
    const r = Sim.berg && Terrain.routes ? Terrain.routes.gipfel : null;
    if (!r || !r.pts || r.pts.length < 2) { steigC = false; return null; }
    const n0 = r.n0 || 0, pts = r.pts.slice(n0), cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist2(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
    steigC = pts.length < 2 ? false : { segs: r.segs, n0, pts, cum, len: cum[cum.length - 1] };
    return steigC || null;
  }
  function steigPos(d, o) {
    const C = steig(), c = C.cum, P = C.pts, n = P.length; d = clamp(d, 0, C.len);
    let i = 1; while (i < n - 1 && c[i] < d) i++;
    const t = (d - c[i - 1]) / (c[i] - c[i - 1] || 1);
    o[0] = lerp(P[i - 1][0], P[i][0], t); o[1] = lerp(P[i - 1][1], P[i][1], t); o[2] = Math.atan2(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    return o;
  }
  // Wie weit ist der Anstieg gangbar? Bis knapp vors Gipfelkreuz – oder nur bis an den Fuß des ersten Felsabschnitts ohne Klettersteig
  const steigZu = () => (Sim.berg.sperre ? Sim.berg.sperre() : null);
  function steigZiel() {
    const C = steig(), q = steigZu(), s = q && C.segs.find(e => e.id === q.id);
    return s ? C.cum[clamp(s.a - C.n0, 0, C.cum.length - 1)] : Math.max(0, C.len - G.kreuzGap);
  }
  const gipfelName = () => (Terrain.summit && Terrain.summit.name) || 'Hausberg';
  const unwetter = S => S.weather.type === 'storm' || !!(Sim.berg && Sim.berg.storm && Sim.berg.storm());
  const P3 = [0, 0, 0];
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
  // Gipfelgeher gehen zum Einstieg des Gipfelanstiegs (auf der Alm liegt er am Nordrand, sonst am Joch)
  const summitPath = g => { const C = steig(); return (C && Sim.berg.pathTo && Sim.berg.pathTo(g.x, g.z, 'gipfel', C.n0)) || northPath(g); };
  // Geschätzte Dauer der Tour vom Gasthaus auf den Gipfel und zurück (s) – und ob sie heute noch vor dem Feierabend zu schaffen ist
  // (gemessen am wirklichen Weg zum Einstieg; sek enthält die Rast am Gipfel und etwas Zeit fürs Anseilen)
  function tourPlan(g) {
    const C = steig(), path = summitPath(g), D = C ? steigZiel() : 0; let L = 0, x = g.x, z = g.z;
    for (const p of path) { L += dist2(x, z, p[0], p[1]); x = p[0]; z = p[1]; }
    return { path, L, sek: 2 * (L + D) / G.climb + Math.max(G.gipfelRast, G.awayTime - 2 * D / G.climb) + 15 };
  }
  const schafft = (g, S) => { const p = tourPlan(g); return S.frozenClock || S.clock + p.sek / BALANCE.dayLength * 24 <= Sim.nightFrom() - G.backBy ? p : null; };
  function trailDown(x, z) {
    // wer schon auf dem Saumpfad ist, dreht an Ort und Stelle um
    const onTrail = z > 18 && Math.abs(x - Terrain.pathX(z)) < 5, p = onTrail ? [] : Sim.findPath(x, z, Terrain.pathX(20), 20);
    for (let q = onTrail ? Math.floor(z / 5) * 5 + 5 : 25; q <= X.VALLEY.z + 2; q += 5) p.push([Terrain.pathX(q), q]);
    if (!p.length) p.push([Terrain.pathX(X.VALLEY.z + 2), X.VALLEY.z + 2]);
    return p;
  }
  function go(g, path, then, status) { g.state = 'walk'; g.path = path; g.pi = 0; g.then = then; g.anim = 'walk'; g.sit = 0; if (status) g.status = status; wartFrei(g); }
  // Warten im Gehen (g.wt = Sekunden): Der Gast bleibt stehen bzw. stellt sich an den Sammelpunkt (g.wx/g.wz) – so sammelt der Bergführer seine
  // Gäste am Gasthaus (2h_schafe.js). Läuft die Zeit ab, geht er allein weiter; g.wn = der Weg wird danach vom Standort aus neu gesucht.
  function wartFrei(g) { delete g.wt; delete g.wx; delete g.wz; delete g.wn; }
  function warte(g, sek, x, z, status) {
    if (!g || g.state !== 'walk') return false;
    if (!(sek > 0)) { if (g.wt > 0) wartEnde(g); return true; }
    g.wt = +sek; g.wn = 1; if (x !== undefined) { g.wx = +x.toFixed(2); g.wz = +z.toFixed(2); } if (status) g.status = status;
    return true;
  }
  function wartEnde(g) {
    const neu = g.wn; wartFrei(g); g.anim = 'walk';
    if (neu && g.then === 'exitN' && g.goal === 'gipfel') { const p = tourPlan(g); g.path = p.path; g.pi = 0; g.sh = +(p.L / G.climb).toFixed(1); g.status = `Steigt zum ${gipfelName()} auf`; }
    else if (neu) { const l = g.path[g.path.length - 1]; if (l) { g.path = Sim.findPath(g.x, g.z, l[0], l[1]); g.pi = 0; } }
  }
  // Gemeinsamer Aufbruch: Der Erste geht seinen Weg zum Einstieg, die anderen folgen auf demselben Weg in kurzem Abstand (G.marschGap) → Anzahl
  function aufbruch(gs) {
    const l = gs.filter(g => g && g.state === 'walk' && g.then === 'exitN'); if (!l.length) return 0;
    const lead = l[0]; wartFrei(lead);
    const p = tourPlan(lead), sh = +(p.L / G.climb).toFixed(1);
    lead.path = p.path; lead.pi = 0; lead.sh = sh; lead.anim = 'walk'; lead.status = `Bricht mit dem Bergführer zum ${gipfelName()} auf`;
    for (let i = 1; i < l.length; i++) {
      const g = l[i]; wartFrei(g);
      g.path = [[lead.x, lead.z]].concat(p.path.map(q => [q[0], q[1]])); g.pi = 0; g.sh = sh; g.wt = +(i * G.marschGap / Math.max(G.speed, G.climb)).toFixed(2);
      g.status = `Bricht mit dem Bergführer zum ${gipfelName()} auf`;
    }
    return l.length;
  }
  // Punkt m Meter voraus auf dem Weg eines gehenden Gastes → [x, z] (am Wegende: der letzte Punkt) oder null
  function voraus(g, m) {
    if (!g || g.state !== 'walk' || !g.path) return null;
    let x = g.x, z = g.z;
    for (let i = g.pi; i < g.path.length && m > 0; i++) {
      const q = g.path[i], d = dist2(x, z, q[0], q[1]);
      if (d >= m) { const t = m / d; return [lerp(x, q[0], t), lerp(z, q[1], t)]; }
      m -= d; x = q[0]; z = q[1];
    }
    return [x, z];
  }
  // geradewegs zurück ins Gasthaus (ohne den Umweg über den Steig, den heim() vom Joch herunter nimmt)
  function zurueck(g, status) {
    const b = (isInn(Sim.getB(g.inn)) && Sim.usable(Sim.getB(g.inn)) && Sim.getB(g.inn)) || pickInn();
    if (b) { toInn(g, b); g.status = status; } else leave(g, 'Findet kein Gasthaus – steigt wieder ab');
  }
  // Die Tour fällt aus (Wetter): Der Gast bleibt heute im Gasthaus
  function absage(g, status) {
    if (!g || g.state !== 'walk' || g.then !== 'exitN') return false;
    g.goal = 'einkehr'; zurueck(g, status || 'Bleibt bei dem Wetter lieber im Gasthaus');
    return true;
  }
  // via: Wegstück, das zuerst gegangen wird (der Steig vom Joch herunter) – von seinem Ende geht es wie gewohnt zum Haus
  function toInn(g, b, trail, via) {
    const i = freeSeat(b), d = Sim.doorOf(b), o = via && via.length ? via[via.length - 1] : [g.x, g.z];
    g.inn = b.id; g.seat = i;
    const p = trail ? X.trailFromValley(d[0], d[1]) : (via || []).concat(Sim.findPath(o[0], o[1], d[0], d[1]));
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
    g.seat = null; g.bed = null; g.inn = null; g.inside = false; g.asleep = false; delete g.heim;
    rate(g);
    go(g, trailDown(g.x, g.z), 'exitS', status || 'Steigt ins Tal ab'); g.run = !!hurry;
  }
  function remove(g) {
    const S = st(), i = S.guests.indexOf(g);
    if (i >= 0) S.guests.splice(i, 1);
    Bus.emit('guest:left', g);
  }
  // Neben der Kasse der Alm (S.inn) führt jedes Gasthaus seine eigene (b.kasse); was an keinem Haus hängt, steht unter S.inn.sonst
  function kassiere(n, b) {
    const I = st().inn; I.today += n; I.total += n;
    (isInn(b) ? b.kasse || (b.kasse = { today: 0, last: 0 }) : I.sonst).today += n;
  }
  // Speis und Trank ans Haus, in dem der Gast sitzt, das Bettgeld ans Haus mit dem Bett (ein eingebautes Matratzenlager gehört zum Gasthaus,
  // unter dessen Dach es liegt) – aus einem anderen Matratzenlager ans Gasthaus des Gastes
  function pay(g, n, what) {
    const S = st(), bed = what === 'bett' ? Sim.getB(g.bed) : null, h = bed && bed.host ? Sim.getB(bed.host) : bed;
    S.res.taler += n; g.paid += n; kassiere(n, isInn(h) ? h : Sim.getB(g.inn));
    Sim.addStat('earned.gaeste', n);
    Bus.emit('guest:paid', g, n, what);
  }
  function book(g, except) {
    const b = freeBed(except, b0(g));
    if (!b) {
      mood(g, G.mood.noBed); Bus.emit('guest:nobed', g);
      warnOnce('bed', 'Im Berggasthaus ist kein Bett mehr frei – Wanderer steigen enttäuscht wieder ab. Ein Matratzenlager schafft Platz.');
      return false;
    }
    g.bed = b.id; mood(g, G.mood.bed); pay(g, Math.round(G.bedPrice * (g.rich || 1)), 'bett');
    return true;
  }
  function evening(g) { g.state = 'rest'; g.evening = true; g.t = 0; g.anim = 'idle'; g.status = g.stay ? 'Genießt die Sommerfrische' : 'Genießt den Abend auf der Alm'; }
  function toSummit(g, p) {
    p = p || tourPlan(g);
    g.seat = null; g.sh = +(p.L / G.climb).toFixed(1);   // so lange dauert der Heimweg vom Einstieg (für die Umkehr vor der Nacht)
    go(g, p.path, 'exitN', `Steigt zum ${gipfelName()} auf`);
  }
  // ---------------------------- Gipfelanstieg ------------------------------
  // Am Einstieg: Der Gast steigt in den Anstieg ein (g.kl); Geführte warten dort, bis der Bergführer sie anseilt
  function einstieg(g) {
    const C = steig(); if (!C) return;   // ohne Gipfelanstieg bleibt es beim alten: eine Weile fort
    const S = st(), D = steigZiel(), top = !steigZu();
    const frei = S.guests.filter(q => q !== g && q.kl && !q.seil && q.kl.ph !== 'ab').length;   // wer schon oben steht: Platz lassen
    g.kl = { ph: g.gf ? 'seil' : 'auf', d: 0, D: Math.max(0, D - frei * 1.2), top: top ? 1 : 0, slot: 0, t: g.gf ? G.seilWait : 0, c: Math.random(),
      r: +Math.max(G.gipfelRast, g.t - 2 * D / G.climb).toFixed(1), h: g.sh || 0 };
    // wer am Einstieg aufs Anseilen wartet, stellt sich neben die anderen (nicht alle auf denselben Fleck)
    if (g.gf) g.kl.wo = [0, 0.9, -0.9, 1.8, -1.8][S.guests.filter(q => q !== g && q.kl && q.kl.ph === 'seil').length % 5];
    delete g.sh;
    g.anim = g.gf ? 'idle' : 'walk'; g.status = g.gf ? 'Wartet am Einstieg auf den Bergführer' : top ? `Steigt auf den ${gipfelName()}` : `Steigt zum ${gipfelName()} auf, so weit es ohne Klettersteig geht`;
    Bus.emit('guest:steig', g);
  }
  const UMKEHR = { wetter: 'Kehrt vor dem Unwetter um', nacht: 'Kehrt um – es wird bald Nacht', zu: 'Kehrt um – der Klettersteig ist nicht mehr gangbar', fuehrer: 'Steigt ohne Bergführer wieder ab',
    bergung: 'Steigt am Seil des Bergführers ab', verstiegen: 'Kämpft sich allein vom Berg herunter' };
  const UMKEHR_MELDUNG = { wetter: 'Das Wetter schlägt um: Die Gipfelgeher kehren um und steigen ab.', nacht: 'Es wird bald Nacht: Die Gipfelgeher kehren um, ehe sie oben waren.',
    zu: 'Der Klettersteig ist nicht mehr gangbar – die Gipfelgeher steigen wieder ab.' };
  function umkehr(g, why) {
    const S = st(), k = g.kl; if (!k) return false;
    if (why === 'fuehrer' && g.seil) { delete g.seil; k.slot = 0; if (k.ph === 'ab') g.status = UMKEHR.fuehrer; }   // der Führer ist fort: weiter ohne Seil
    if (k.ph === 'ab') return false;
    // wer am selben Seil geht, kehrt im selben Augenblick um (die Abstände bleiben)
    for (const q of g.seil && g.gf ? S.guests.filter(e => e.kl && e.seil && e.gf === g.gf && e.kl.ph !== 'ab') : [g]) {
      const e = q.kl; e.ph = 'ab'; e.um = why; delete e.halt; delete e.irr; q.anim = 'walk'; q.status = UMKEHR[why] || 'Steigt wieder ab';
      Bus.emit('guest:umkehr', q, why);
    }
    if (UMKEHR_MELDUNG[why] && !k.ok) warnOnce('um_' + why, UMKEHR_MELDUNG[why]);
    return true;
  }
  function halt(g, sec, frac) {
    const k = g.kl; if (!k || k.ph === 'seil' || g.seil) return false;
    const at = frac && k.ph === 'auf' ? k.D * frac : 0;
    if (at > k.d) k.irr = [+at.toFixed(1), sec]; else { k.halt = sec; g.anim = 'idle'; g.status = 'Hat sich verstiegen – ruft um Hilfe'; }
    return true;
  }
  function seilschaft(gs, ab) {
    if (!steig()) return 0;
    const l = gs.filter(g => g.kl), Z = steigZiel(), top = !steigZu(); let s = 0, r = 1e9;
    for (const g of l) r = Math.min(r, g.kl.r);
    for (const g of l) {
      const k = g.kl; k.slot = ++s; g.seil = 1; delete k.halt; delete k.irr;
      if (ab) { k.ph = 'ab'; k.um = k.um || 'bergung'; g.anim = 'walk'; g.status = UMKEHR.bergung; continue; }
      k.ph = 'auf'; k.d = -(s - 1) * G.seilGap; k.D = Math.max(0, Z - s * G.seilGap); k.top = top ? 1 : 0; k.r = r; k.t = 0;
      g.anim = 'walk'; g.status = `Steigt am Seil des Bergführers auf den ${gipfelName()}`;
    }
    return l.length;
  }
  // Umkehren? Unwetter, drohende Nacht (der Heimweg muss vor dem Feierabend zu schaffen sein) oder ein verfallener Klettersteig
  function kehrt(g, k, S) {
    if (unwetter(S)) return 'wetter';
    if (!S.frozenClock && (X.isNight() || S.clock + (Math.max(0, k.d) / G.climb + (k.h || 0)) / BALANCE.dayLength * 24 >= Sim.nightFrom())) return 'nacht';
    return k.ph !== 'oben' && k.top && steigZu() ? 'zu' : '';
  }
  // Zurück am Einstieg: ins Gasthaus (oder, wenn es keines mehr gibt, ins Tal)
  function heim(g) {
    const b = (isInn(Sim.getB(g.inn)) && Sim.usable(Sim.getB(g.inn)) && Sim.getB(g.inn)) || pickInn();
    // vom Joch über den markierten Steig hinunter, nicht querfeldein über den Gletscher
    const via = b && Terrain.pass && Sim.berg && Sim.berg.pathTo ? Sim.berg.pathTo(g.x, g.z, 'gipfel', 0) : null;
    if (b) { toInn(g, b, false, via); g.status = `Kommt vom ${gipfelName()} zurück`; g.heim = 1; } else leave(g, `Kommt vom ${gipfelName()} und steigt ab`);
  }
  function steigEnde(g) {
    const k = g.kl; delete g.kl; delete g.seil;
    if (k.ok) { g.summited = true; mood(g, G.mood.summit); if (!k.top) g.top = 0; }
    else { g.goal = 'einkehr'; g.top = 0; }   // umgekehrt, ehe er oben war: für heute ist es genug
    heim(g);
  }
  function stepSteig(g, k, dt, S) {
    k.c -= dt;
    if (k.c <= 0) { k.c = 1; if (k.ph !== 'ab' && !(k.halt > 0)) { const why = kehrt(g, k, S); if (why) umkehr(g, why); } }
    if (k.halt > 0) { k.halt -= dt; g.anim = 'idle'; if (k.halt <= 0) { delete k.halt; umkehr(g, 'verstiegen'); } }
    else if (k.ph === 'seil') { g.anim = 'idle'; k.t -= dt; if (k.t <= 0 || !g.gf) { k.ph = 'auf'; g.anim = 'walk'; g.status = `Steigt auf den ${gipfelName()}`; } }   // niemand seilt an: geht allein
    else if (k.ph === 'auf') {
      g.anim = k.d < 0 ? 'idle' : 'walk'; k.d += G.climb * dt;
      if (k.irr && k.d >= k.irr[0]) { k.halt = k.irr[1]; delete k.irr; g.status = 'Hat sich verstiegen – ruft um Hilfe'; }
      else if (k.d >= k.D) {
        k.d = k.D; k.ph = 'oben'; k.t = k.r; k.ok = 1; g.anim = 'idle';
        if (k.top) g.top = 1;
        g.status = k.top ? `Steht am Gipfel (${gipfelName()}) und schaut ins Land` : 'Rastet unter den Felsen – ohne Klettersteig geht es nicht weiter';
        Bus.emit('guest:summit', g, !!k.top);
      }
    } else if (k.ph === 'oben') { g.anim = 'idle'; k.t -= dt; if (k.t <= 0) { k.ph = 'ab'; g.anim = 'walk'; g.status = g.seil ? 'Steigt am Seil des Bergführers ab' : `Steigt vom ${gipfelName()} ab`; } }
    else { g.anim = 'walk'; k.d -= G.climb * dt; if (k.d <= 0) { steigPos(0, P3); g.x = P3[0]; g.z = P3[1]; steigEnde(g); return; } }
    steigPos(Math.max(0, k.d), P3);
    const off = k.halt > 0 ? G.abseits : k.ph === 'seil' || k.d < 0 ? k.wo || 0 : 0;   // wer sich verstiegen hat, sitzt abseits des Steigs; Wartende stehen nebeneinander
    g.x = P3[0] + Math.cos(P3[2]) * off; g.z = P3[1] - Math.sin(P3[2]) * off;
    g.hd = k.ph === 'ab' ? P3[2] + Math.PI : k.ph === 'oben' || k.halt > 0 ? Math.atan2(-g.x, -g.z) : P3[2];
  }
  // Nach dem Essen: Gipfel, Bett oder Abstieg
  function afterMeal(g) {
    const S = st();
    if (g.goal === 'gipfel' && !g.summited) {
      if (S.clock > G.summitUntil + 1.5 || S.weather.type === 'brewing' || unwetter(S)) g.goal = 'einkehr';   // zu spät oder zu gefährlich
      else {
        if (!g.bed && !book(g)) { leave(g, 'Kein Bett frei – steigt wieder ab'); return; }
        const p = g.stur ? tourPlan(g) : schafft(g, S); if (p) { toSummit(g, p); return; }
        // der Weg ist weit: heute reicht der Tag nicht mehr – über Nacht bleiben und in aller Früh aufbrechen
        g.morgen = 1; evening(g); g.status = `Will morgen in aller Früh auf den ${gipfelName()}`; return;
      }
    }
    if (g.morgen === 2) { g.morgen = 3; g.bed = null; }   // die Nacht ist abgewohnt: wer früh genug zurück ist, steigt ab – sonst wird neu gebucht
    if (g.bed) { evening(g); return; }
    if (g.stay) { if (book(g)) evening(g); else leave(g, 'Kein Zimmer frei – reist wieder ab'); return; }   // Sommerfrischler nehmen gleich ein Zimmer
    if (S.clock >= G.lateFrom || S.clock < 5) {
      if (book(g)) evening(g); else leave(g, 'Kein Bett frei – steigt wieder ab');
      return;
    }
    g.state = 'rest'; g.evening = false; g.t = G.restTime * (0.6 + 0.8 * Math.random()); g.anim = 'idle'; g.status = 'Rastet und schaut ins Tal';
  }
  const b0 = g => (g.inn && Sim.getB(g.inn)) || null;
  // Ring ohne Tor: Steht der Gast am Ende seines Wegs vor einer Wand, statt am Ziel zu sein? (Das Ziel je Wegart; geprüft wird die Lage, nicht
  // der Weg – so gilt es auch nach dem Laden.)
  function vorWand(g) {
    if (!X.wallCount || !X.wallCount()) return false;
    if (g.then === 'inn') { const b = b0(g); if (!b) return false; const d = Sim.doorOf(b); return X.wandTrennt(g.x, g.z, d[0], d[1]); }
    if (g.then === 'exitS') return g.z < X.VALLEY.z - 8 && X.wandTrennt(g.x, g.z, Terrain.pathX(X.VALLEY.z - 6), X.VALLEY.z - 6);
    if (g.then === 'exitN') { const C = steig(), n = C ? C.pts[0] : northExit(); return dist2(g.x, g.z, n[0], n[1]) > 6 && X.wandTrennt(g.x, g.z, n[0], n[1]); }
    return !!(g.path && g.path.cut);
  }
  // … dann kehrt er um (Rufverlust wie vor einem geschlossenen Gasthaus); wer eingeschlossen ist, wartet auf der Alm, bis es ein Tor gibt
  function wandUmkehr(g) {
    const S = st(), real = !g.cos && g.goal !== 'durch';
    if (g.then === 'exitS') {   // eingeschlossen: kommt nicht mehr ins Tal
      if (!g.fest) { g.fest = 1; if (real) { mood(g, G.mood.closed); warnOnce('fest', 'Wanderer sind auf der Alm eingeschlossen: Der Ring hat kein Tor – sie kommen nicht mehr ins Tal.'); } }
      g.state = 'rest'; g.evening = false; g.t = 20; g.anim = 'idle'; g.sit = 0; g.seat = null; g.status = 'Eingeschlossen – wartet auf ein Tor in der Palisade';
      Bus.emit('wand:halt', g, 'gast'); return;
    }
    if (g.then === 'exitN') {   // kommt nicht aus dem Ring hinaus zum Berg
      Bus.emit('wand:halt', g, 'gast');
      if (!real) { leave(g, 'Kommt nicht weiter – kehrt um'); return; }
      g.goal = 'einkehr'; if (g.gf) delete g.gf;
      warnOnce('wandN', `Gipfelgeher kommen nicht hinaus zum ${gipfelName()}: Der Ring hat kein Tor.`);
      zurueck(g, 'Kommt nicht durch die Palisade – bleibt im Gasthaus'); return;
    }
    // auf dem Weg herein (Gasthaus, Rundgang): vor der Wand umkehren
    Bus.emit('wand:halt', g, 'gast');
    if (real && !g.fest) { g.fest = 1; mood(g, G.mood.closed); Sim.addStat('guests.abgewiesen', 1); warnOnce('wand', 'Wanderer stehen vor der Palisade und kehren um: Der Ring hat kein Tor – ohne Tor kommt kein Gast herein.'); }
    leave(g, 'Steht vor der Palisade – kehrt um');
  }
  const ARRIVE = {
    inn(g) {
      const S = st(), b = Sim.getB(g.inn);
      if (!isInn(b) || !Sim.usable(b)) { const o = pickInn(); if (o) toInn(g, o); else if (g.cos || g.goal === 'durch') toLook(g); else { mood(g, G.mood.closed); leave(g, 'Findet kein Gasthaus – steigt wieder ab'); } return; }
      g.state = 'eat'; g.served = false; g.t = G.patience; g.anim = 'idle'; g.status = g.meals ? 'Hat Durst nach dem Gipfel' : 'Wartet auf die Brotzeit'; delete g.heim;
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
      if (g.goal !== 'gipfel') { heim(g); return; }   // unterwegs umgestimmt (der Klettersteig ist verfallen): zurück zum Gasthaus
      g.state = 'away'; g.t = G.awayTime * (0.8 + 0.4 * Math.random()); g.status = `Ist auf dem ${gipfelName()} unterwegs`;
      einstieg(g);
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
        if (g.wt > 0) {   // wartet am Sammelpunkt auf den Bergführer bzw. lässt dem Vordermann den Vortritt
          g.wt -= dt;
          if (g.wx !== undefined && dist2(g.x, g.z, g.wx, g.wz) > 0.25) { const pi = g.pi; g.pi = 0; g.anim = 'walk'; X.follow(g, [[g.wx, g.wz]], G.speed, dt); g.pi = pi; }
          else { g.anim = 'idle'; if (g.wx !== undefined && b0(g)) g.hd = Math.atan2(g.x - b0(g).x, g.z - b0(g).z); }
          if (g.wt <= 0) wartEnde(g);
          break;
        }
        g.anim = 'walk';
        // Gipfelgeher gehen im Bergschritt (zum Einstieg und von dort zurück ins Gasthaus)
        if (X.follow(g, g.path, (g.goal === 'gipfel' && g.then === 'exitN') || (g.heim && g.then === 'inn') ? Math.max(G.speed, G.climb) : G.speed * (g.run ? 1.7 : 1), dt)) { if (vorWand(g)) wandUmkehr(g); else ARRIVE[g.then](g); }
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
            g.state = 'sleep'; g.asleep = true; g.seat = null; g.sit = 0; g.x = d[0]; g.z = d[1]; g.anim = 'idle'; g.wake = g.morgen === 1 ? G.wakeFrom - 0.5 + Math.random() * 0.3 : G.wakeFrom + Math.random() * 1.2; g.status = 'Schläft im ' + BUILDINGS[h.type].name;   // Gipfelgeher stehen früh auf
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
        if (g.kl) { stepSteig(g, g.kl, dt, S); break; }   // sichtbar auf dem Gipfelanstieg
        // ohne Anstieg (alte Spielstände, Verunglückte in der Spalte): eine Weile fort, dann von dort zurück, wo er zuletzt war
        g.t -= dt;
        if (g.t > 0 || storm) break;   // bei Gewitter wartet man oben in einer Felsnische
        g.summited = true; mood(g, G.mood.summit);
        heim(g);
        break;
      }
      case 'sleep':
        if (S.frozenClock || !(S.clock >= g.wake && S.clock < 12)) break;
        if (g.morgen === 1) {   // gestern war es zu spät für den Gipfel: jetzt geht es los
          g.morgen = 2;
          const p = g.goal === 'gipfel' && !g.summited && S.weather.type !== 'brewing' && !unwetter(S) ? schafft(g, S) : null;
          if (p) { g.asleep = false; toSummit(g, p); g.status = `Bricht in aller Früh zum ${gipfelName()} auf`; break; }
          if (g.goal === 'gipfel' && !g.summited) { g.goal = 'einkehr'; if (!unwetter(S)) warnOnce('weit', `Vom Gasthaus auf den ${gipfelName()} und zurück ist es an einem Tag nicht zu schaffen – die Gipfelgeher reisen ab. Ein Gasthaus weiter oben am Berg verkürzt den Weg.`); }
        }
        // Sommerfrischler (g.stay = Nächte) bleiben: Frühstück im Gasthaus, den Tag über auf der Terrasse, am Abend wieder ins Bett
        if (g.stay > 1 && Sim.getB(g.bed) && pickInn()) {
          g.stay--; g.asleep = false; g.meals = 0; g.evening = false; Bus.emit('guest:morning', g);
          if (g.mood < 25) { leave(g, 'Hat genug von dieser Sommerfrische – reist vorzeitig ab'); break; }
          // Frühstück im Haus mit dem Bett (Matratzenlager: das Gasthaus, unter dessen Dach es liegt, sonst das bisherige) – nur wenn dort
          // kein Wirt mehr ist, im leersten anderen
          const bett = Sim.getB(g.bed), haus = isInn(bett) ? bett : (bett.host && Sim.getB(bett.host)) || b0(g);
          pay(g, Math.round(G.bedPrice * (g.rich || 1)), 'bett'); toInn(g, open(haus) ? haus : pickInn()); g.status = 'Geht zum Frühstück';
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
      Object.assign(g, Leute.gast(g.v, g.name));
      if (opt.stay > 0 && b) { g.stay = opt.stay; g.rich = opt.rich || 1; g.goal = 'einkehr'; }
      if (opt.stur) g.stur = 1;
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
    t: G.interval * 0.4, today: 0, last: 0, total: 0, day: 1, serve: { bergkaese: false }, warned: {}, sonst: { today: 0, last: 0 } });
  Sim.hooks.newGame.push((S, mission) => { S.guests = []; S.inn = freshInn(mission); troubleT = 0; trouble = false; });
  Sim.hooks.migrate.push(S => {
    if (!Array.isArray(S.guests)) S.guests = [];
    if (!S.inn) { S.inn = freshInn(null); S.inn.day = S.day; }
    if (!S.inn.serve) S.inn.serve = { bergkaese: false };
    if (!S.inn.warned) S.inn.warned = {};
    // alter Spielstand: Was die Kasse der Alm mehr zeigt als die Häuser zusammen, kam von Festen oder aus der Zeit vor den Hauskassen
    if (!S.inn.sonst) {
      const rest = (k, q) => Math.max(0, (S.inn[k] || 0) - S.buildings.reduce((n, b) => n + (b.kasse ? b.kasse[q] || 0 : 0), 0));
      S.inn.sonst = { today: rest('today', 'today'), last: rest('last', 'last') };
    }
  });
  let troubleT = 0, trouble = false;
  Sim.hooks.update.push((dt, S) => {
    const I = S.inn; if (!I) return;
    if (I.day !== S.day) {
      I.day = S.day; I.last = I.today; I.today = 0; I.warned = {};
      I.sonst.last = I.sonst.today; I.sonst.today = 0;
      for (const b of S.buildings) if (b.kasse) { b.kasse.last = b.kasse.today; b.kasse.today = 0; }
    }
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
    if (b.kasse) { S.inn.sonst.today += b.kasse.today; S.inn.sonst.last += b.kasse.last; }   // die Kasse des Hauses bleibt in der Summe der Alm
    for (const g of S.guests.slice()) {
      const hadBed = g.bed === b.id, here = g.inn === b.id;
      if (!hadBed && !here) continue;
      if (hadBed) g.bed = null;
      if (here) { g.inn = null; g.seat = null; g.sit = 0; }
      if (g.state === 'away') continue;                    // merkt es erst bei der Rückkehr
      if (g.inside || g.asleep) { g.x = d[0]; g.z = d[1]; g.inside = false; }
      const other = here ? pickInn(b) : null;
      if (g.state === 'sleep') {
        const nb = freeBed(b, b0(g));
        if (nb) { g.bed = nb.id; const nd = Sim.doorOf(nb); g.x = nd[0]; g.z = nd[1]; continue; }   // zieht mitten in der Nacht um
        mood(g, G.mood.noBed); leave(g, 'Steht ohne Bett da – steigt in der Nacht ab');
      } else if (here && other && open(other)) toInn(g, other);
      else if (here) { mood(g, G.mood.closed); leave(g, 'Das Gasthaus ist weg – steigt wieder ab'); }
      else if (hadBed) { const nb = freeBed(b, b0(g)); if (nb) g.bed = nb.id; else { mood(g, G.mood.noBed); if (g.state !== 'walk') leave(g, 'Steht ohne Bett da – steigt wieder ab'); } }
    }
  });

  Sim.gaeste = {
    list: () => st().guests,
    reputation: () => st().inn.rep,
    setReputation(v) { st().inn.rep = clamp(v, 0, 100); Bus.emit('guest:rep', st().inn.rep); },
    spawn, beds, kassiere,
    sonstiges: () => ({ today: st().inn.sonst.today, yesterday: st().inn.sonst.last }),
    // ohne Haus die ganze Alm (samt Festen und Schmuggel), mit Haus nur dessen eigene Kasse (alte Spielstände: noch keine)
    income: b => b ? { today: b.kasse ? b.kasse.today : 0, yesterday: b.kasse ? b.kasse.last : 0 } : { today: st().inn.today, yesterday: st().inn.last, total: st().inn.total },
    enable(on) { st().inn.on = on === null || on === undefined ? null : !!on; },
    enabled: () => active(st()),
    rate: () => factor() * (G.to - G.from) / 24 * BALANCE.dayLength / G.interval,
    menu: () => syncMenu().filter(k => RES[k] && avail(k)).map(k => ({ res: k, price: price(k), on: serves(k), stock: Math.floor(st().res[k] || 0), dish: isDish(k) })),
    dishes: () => { syncMenu(); return DISHES.slice(); }, demand,
    price, serves,
    setServe(res, on) { st().inn.serve[res] = !!on; },
    seatOf, open, guestsAt, addMenu, mods: MODS, mood,
    steig: g => { const k = g && g.kl; return k ? { ph: k.ph, d: k.d, len: k.D, frac: k.D > 0 ? clamp(k.d / k.D, 0, 1) : 1, slot: k.slot || 0, halt: k.halt > 0, top: !!k.top, x: g.x, z: g.z } : null; },
    steigPos: d => (steig() ? steigPos(d, [0, 0, 0]) : null), seilschaft, umkehr, halt, tourZeit: g => tourPlan(g).sek,
    warte, aufbruch, voraus, absage, wartet: g => !!g && g.state === 'walk' && g.wt > 0,
    goalText: g => g.stay ? `Sommerfrische – bleibt noch ${g.stay} ${g.stay === 1 ? 'Nacht' : 'Nächte'}` : g.cos || g.goal === 'durch' ? 'Wandert nur durch' : g.goal === 'gipfel' ? (g.summited ? `War auf dem ${gipfelName()}${g.top === 0 ? ' unterwegs' : ''}, bleibt über Nacht` : g.morgen === 1 ? `Will morgen früh auf den ${gipfelName()}` : `Will auf den ${gipfelName()} und über Nacht bleiben`) : g.bed ? 'Bleibt über Nacht' : 'Will einkehren und wieder absteigen',
    get MENU() { return syncMenu(); },
  };
})();
