// ---------------------------------------------------------------------------
// SPIELDATEN: Waren, Gebäude, Wetter, Jahreszeiten, Kampagnen und Missionen.
// Missionen sind rein datengetrieben (Startbedingungen, Schritte, Ziele, Dialoge,
// Aktionen) – neue Kampagnen kommen ohne Umbau der Engine hinzu.
// ---------------------------------------------------------------------------
const RES = {
  taler:     { name: 'Taler' },
  bretter:   { name: 'Bretter' },
  proviant:  { name: 'Proviant' },
  milch:     { name: 'Milch' },
  kaese:     { name: 'Jungkäse' },
  bergkaese: { name: 'Bergkäse (gereift)' },
  holunder:  { name: 'Holunder' },
  sirup:     { name: 'Holundersirup' },
};
const RES_ORDER = ['taler', 'bretter', 'proviant', 'milch', 'kaese', 'bergkaese', 'holunder', 'sirup'];

const BUILDINGS = {
  // levels: Ausbaustufen (überschreiben Werte des Grundgebäudes; nennt dessen desc eine Zahl, die sich ändert, bringt die Stufe eine eigene desc mit); annexSlots: so viele Betriebe lassen sich einbauen (siehe annexOf)
  // Jede Stufe: name, cost, time (Umbauzeit in Sekunden) und die Kennwerte, die sie ändert – gelesen wird immer über Sim.prop(b, 'wert').
  // Was eine Stufe bringt, zeigt das Infofenster aus diesen Kennwerten (Sim.ausbau.perks, 29_einbauten.js); notes = zusätzliche Stichpunkte.
  almhaus:     { name: 'Altes Almhaus', size: [10, 8], h: 6.5, fixed: true, housing: 2, comfort: 60, annexSlots: 1,
                 levels: [{ name: 'Ausgebautes Almhaus', cost: { bretter: 18, taler: 30 }, time: 14, housing: 4, comfort: 80, annexSlots: 2 },
                          { name: 'Stattlicher Almhof', cost: { bretter: 30, taler: 80 }, time: 20, housing: 6, comfort: 100, annexSlots: 3 }],
                 desc: 'Großvaters Almhaus. Verwittert, aber standhaft – Lager, Vorratskammer und Handelsplatz der Alm.' },
  kapelle:     { name: 'Bergkapelle', size: [5, 7], h: 9, fixed: true, faith: 80,
                 levels: [{ name: 'Bergkirche', cost: { bretter: 30, taler: 80 }, time: 24, faith: 95, annexSlots: 1, notes: ['Turm mit Uhr und zweiter Glocke'] }],
                 desc: 'Die kleine Kapelle auf dem Hügel. Ihr Glöcklein gibt den Bewohnern Zuversicht.' },
  heustadel:   { name: 'Heustadel', size: [6, 5], h: 4.5, fixed: true, annexSlots: 1,
                 desc: 'Ein alter Stadel voll duftendem Bergheu.' },
  holzfaeller: { name: 'Holzfällerhütte', size: [6, 5], h: 4, cost: { bretter: 4 }, buildTime: 7, worker: 'Holzknecht', look: 'knecht', maxWorkers: 3,   // maxWorkers: so viele Leute lassen sich dem Betrieb zuteilen
                 // Sägewerk: am Bach treibt ein Wasserrad das Gatter (speed darf wie jeder Kennwert eine Funktion des Gebäudes sein)
                 levels: [{ name: 'Sägewerk', cost: { bretter: 24, taler: 30 }, time: 16, boards: 4, speed: b => Sim.ausbau.nearWater(b) ? 2 : 1.4, maxWorkers: 4, annexSlots: 1,
                            notes: ['Sägegatter: sägt 40 % schneller – am Bach mit Wasserrad doppelt so schnell'] }],
                 desc: 'Der Holzknecht fällt Bäume in der Umgebung und sägt sie zu Brettern. Am besten nah am Wald bauen.' },
  wohnhuette:  { name: 'Wohnhütte', size: [7, 6], h: 5.5, cost: { bretter: 8 }, buildTime: 9, housing: 2, comfort: 100,
                 // annexNoise: Ein Betrieb im Wohnhaus stört (Lärm, Rauch) – je Einbau sinkt die Wohnlichkeit um so viele Punkte (× BUILDINGS.einbau.noise)
                 levels: [{ name: 'Wohnhaus', cost: { bretter: 12 }, time: 10, housing: 4, annexSlots: 1, annexNoise: 8, desc: 'Bietet mehr Knechten und Mägden Platz als die einfache Wohnhütte. Neue Bewohner steigen aus dem Tal herauf.' }, { name: 'Großes Wohnhaus', cost: { bretter: 20, taler: 25 }, time: 14, housing: 6, annexSlots: 2 }],
                 desc: 'Bietet Platz für zwei Knechte oder Mägde. Neue Bewohner steigen aus dem Tal herauf.' },
  weide:       { name: 'Weide', size: [18, 14], h: 1.5, cost: { bretter: 6 }, buildTime: 5, open: true,
                 levels: [{ name: 'Weide mit Unterstand', cost: { bretter: 10 }, time: 8, milk: 1.15, calm: true }],
                 desc: 'Eingezäunte Almwiese. Hier grasen die Kühe und geben Milch.' },
  stall:       { name: 'Kuhstall', size: [10, 7], h: 6, cost: { bretter: 10 }, buildTime: 10, worker: 'Hirte', look: 'hirte', cows: 6, maxWorkers: 2,
                 levels: [{ name: 'Großer Kuhstall', cost: { bretter: 16, taler: 20 }, time: 12, cows: 9, annexSlots: 1 },
                          { name: 'Stallhof mit Heuboden', cost: { bretter: 26, taler: 50 }, time: 16, cows: 12, hay: 20, staff: 2, maxWorkers: 3, annexSlots: 2 }],
                 desc: 'Heimat der Kühe. Der Hirte melkt die Tiere und bringt die Milch in den Stall.' },
  // annexOf: lässt sich statt als eigenes Gebäude auch in diese Gebäude einbauen (zählt dann nicht als Gebäude der Alm)
  sennerei:    { name: 'Sennerei', size: [7, 6], h: 5.5, cost: { bretter: 12 }, buildTime: 10, worker: 'Sennerin', look: 'knecht', maxWorkers: 2, annexOf: ['almhaus'], annexSlots: 1,
                 levels: [{ name: 'Große Sennerei', cost: { bretter: 16, taler: 30 }, time: 12, batch: 2, maxWorkers: 3, notes: ['Großer Kessel: zwei Laibe je Arbeitsgang'] }],
                 desc: 'Im Kupferkessel wird aus zwei Kannen Milch ein Laib Käse. Kurze Wege zum Stall sparen Zeit.' },
  kaesekeller: { name: 'Käsekeller', size: [7, 7], h: 4, cost: { bretter: 10 }, buildTime: 9, slots: 8, annexOf: ['almhaus'], annexSlots: 1,
                 levels: [{ name: 'Tiefer Käsekeller', cost: { bretter: 14, taler: 25 }, time: 12, slots: 14, ripen: 1.25, annexSlots: 2, desc: 'Im tiefen Keller reift Jungkäse schneller zu würzigem Bergkäse heran. Fasst deutlich mehr Laibe als der einfache Käsekeller.' }],
                 desc: 'Im kühlen Keller reift Jungkäse zu würzigem Bergkäse heran. Fasst acht Laibe.' },
  sudhuette:   { name: 'Sudhütte', size: [6, 5], h: 4.5, cost: { bretter: 8 }, buildTime: 8, worker: 'Sirupkocher', look: 'knecht', maxWorkers: 2,
                 levels: [{ name: 'Sudhaus', cost: { bretter: 12, taler: 20 }, time: 10, batch: 2, maxWorkers: 3, notes: ['Zweiter Kessel: zwei Körbe Holunder und zwei Flaschen Sirup je Gang'] }],
                 desc: 'Hier werden Holunderdolden von den Sträuchern geerntet und zu Sirup verkocht.' },
  // Gesamtvision – in späteren Kampagnen freigeschaltet
  raeucherkammer: { name: 'Räucherkammer', future: true },   // das Sägewerk ist die Ausbaustufe der Holzfällerhütte
  brennerei: { name: 'Brennerei', future: true }, wirtshaus: { name: 'Wirtshaus', future: true },
  markt: { name: 'Markt', future: true }, lager: { name: 'Lager', future: true }, wachturm: { name: 'Wachturm', future: true },
};
// Was gegessen wird: [Ware, Nährwert je Stück]. Alles Essbare, das die Alm selbst erzeugt, zählt mit – gegessen wird
// zuerst das, was beim Händler am wenigsten einbrächte (Proviant, Milch …), der teure Bergkäse zuletzt.
const FOOD = [['proviant', 1], ['milch', 1], ['kaese', 2], ['bergkaese', 3], ['sirup', 1]];
const BUILD_ORDER = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette'];

const BALANCE = {
  dayLength: 720,          // Sekunden pro Spieltag bei 1×
  nightFrom: 21, nightTo: 5, // Feierabend: dazwischen wird geschlafen statt gearbeitet
  nightSpeed: 2.6,         // Nächte vergehen schneller
  walkSpeed: 3.6, cowSpeed: 1.5,
  boardsPerTree: 3, treeRegrow: 240,
  milkTime: 34, milkMax: 2, cowPrice: 10,
  milkPerCheese: 2, cheeseTime: 18, ripenTime: 200,   // Käsen dauert, Reifen erst recht (läuft auch nachts weiter)
  berriesPerTrip: 2, bushMax: 4, bushRegrow: 28,
  eatInterval: 45, eatPerHead: 0.4, rations: [0.5, 1, 2], rationNames: ['Karg', 'Normal', 'Üppig'], rationFood: [55, 85, 100],
  immigration: 14,
  heatInterval: 90,        // Sekunden zwischen zwei Heizrunden (nur in Jahreszeiten mit heat > 0)
  marketEvery: 3, marketFrom: 8, marketTo: 17,   // Markttag: alle drei Tage, der Händler bleibt von morgens bis zum Abend
  prices: { bergkaese: 18, sirup: 8, kaese: 6, milch: 1, bretter: 1 },
  buy: { proviant: 2, bretter: 3 },
};

const WEATHER = {
  clear:   { name: 'Sonnig',        cover: 0.18, rain: 0,   dark: 0,    wind: 0.6 },
  cloudy:  { name: 'Bewölkt',       cover: 0.62, rain: 0,   dark: 0.2,  wind: 0.9 },
  rain:    { name: 'Regen',         cover: 0.9,  rain: 0.6, dark: 0.45, wind: 1.1 },
  brewing: { name: 'Gewitter zieht auf', cover: 0.85, rain: 0, dark: 0.6, wind: 1.5 },
  storm:   { name: 'Gewitter',      cover: 1.0,  rain: 1.0, dark: 0.85, wind: 2.2 },
};
// Jahreszeiten: Im Endlosspiel (und in Missionen mit seasons: true) läuft das Jahr durch; days = Länge in Spieltagen.
// Im Winter ist der Saumpfad verschneit (trader: false) – dann kommt kein Händler, die Alm lebt von ihren Vorräten.
// work = Arbeitstempo, grow = Nachwachsen von Holunder und Bäumen, heat = Brennholz (Bretter) je bewohntem Haus und Heizrunde.
// nightFrom/nightTo = Feierabend und Tagwerksbeginn dieser Jahreszeit (gilt nur bei laufendem Jahr, sonst BALANCE.nightFrom/nightTo).
const SEASONS = {
  fruehling: { name: 'Frühling', grass: [0.9, 1.1, 0.8], snowLine: 190, milk: 0.9, days: 4, trader: true, work: 1, grow: 1, heat: 0, nightFrom: 21, nightTo: 5 },
  sommer:    { name: 'Sommer',   grass: [1, 1, 1],       snowLine: 205, milk: 1.0, days: 6, trader: true, work: 1, grow: 1, heat: 0, nightFrom: 21.5, nightTo: 4.5 },
  herbst:    { name: 'Herbst',   grass: [1.25, 0.95, 0.6], snowLine: 200, milk: 0.8, days: 4, trader: true, work: 0.95, grow: 0.6, heat: 0, nightFrom: 20, nightTo: 5.5 },
  winter:    { name: 'Winter',   grass: [1.6, 1.7, 1.9], snowLine: 20,  milk: 0.4, days: 3, trader: false, work: 0.7, grow: 0, heat: 1, nightFrom: 18.5, nightTo: 7 },
};
const SEASON_ORDER = ['fruehling', 'sommer', 'herbst', 'winter'];

const NAMES = {
  knecht: ['Hias', 'Girgl', 'Wastl', 'Toni', 'Lenz', 'Flori', 'Korbi', 'Naz', 'Bertl', 'Schorsch', 'Vinz', 'Luck', 'Kaspar', 'Blasi', 'Ferdl', 'Gustl', 'Hansl', 'Jackl', 'Loisl', 'Maxl',
    'Michl', 'Peter', 'Quirin', 'Rupert', 'Simmerl', 'Steffl', 'Thomerl', 'Veit', 'Wiggerl', 'Xare', 'Anderl', 'Bene', 'Christl', 'Done', 'Franzl', 'Jörgl', 'Marti', 'Pauli', 'Sixt', 'Zacherl'],
  magd: ['Leni', 'Afra', 'Marei', 'Nanni', 'Kuni', 'Thekla', 'Evi', 'Sofie', 'Hedi', 'Loni', 'Agnes', 'Babette', 'Centa', 'Luise', 'Moidl', 'Paula', 'Regina', 'Annerl', 'Martha', 'Josefa',
    'Emmi', 'Franziska', 'Genovev', 'Hanni', 'Johanna', 'Klara', 'Lisbeth', 'Magdalena', 'Philomena', 'Sabine', 'Stina', 'Theresia', 'Viktoria', 'Walburga', 'Elis', 'Rosina', 'Barbara', 'Judith', 'Kreszenz', 'Anna'],
  hof: ['vom Moarhof', 'vom Bachlehen', 'vom Sonnberg', 'vom Kreuzbichl', 'vom Hinteregg', 'vom Oberlehen', 'vom Steinach', 'vom Waldhäusl'],
  cow: ['Liesl', 'Resi', 'Zenzi', 'Burgl', 'Mirl', 'Gretl', 'Alma', 'Bella', 'Berta', 'Blümle', 'Bless', 'Cilli', 'Dirndl', 'Edelweiß', 'Fanny', 'Flecki', 'Gundl', 'Heidi', 'Kathl', 'Lotte',
    'Mariandl', 'Nannerl', 'Olga', 'Rosl', 'Scheckl', 'Stern', 'Traudl', 'Urschl', 'Vevi', 'Walli'],
};

// Magd und Knecht: gleiche Arbeit, gleicher Lohn, alle Berufe – für die Spielregeln sind beide base 'knecht'. Dazu kommt je Person
//   g: 'f' | 'm'   Magd oder Knecht (fehlt bei Leuten aus älteren Spielständen: Knecht)
//   haut: 1 | 2    brauner bzw. dunkler Hautton (fehlt: hell); das genaue Aussehen leitet die Darstellung aus der Id ab
// Beides wird beim Anwerben einmal festgelegt und steht im Spielstand. Math.random wird dafür nicht bemüht, sonst liefe die Simulation anders.
const Leute = (() => {
  const HAUT = { je: 9, dunkel: 0.55 };   // von so vielen hat eine Person einen braunen oder dunklen Hautton; Anteil der dunklen darunter
  // Berufe je Gebäudetyp, wo die Bezeichnung in BUILDINGS (worker/hand) nur auf eine Seite passt; Module tragen eigene nach (Leute.FRAU.typ = …)
  const FRAU = { holzfaeller: 'Holzfällerin', stall: 'Hirtin', sudhuette: 'Sirupköchin', wachturm: 'Turmwächterin', fischer: 'Fischerin', jagdhuette: 'Jägerin', wirtshaus: 'Wirtin', saustall: 'Sauhirtin', raeucherkammer: 'Selcherin',
    brennerei: 'Brennerin', schaeferei: 'Schäferin', speicher: 'Vorratsmeisterin', heustadel: 'Mahderin', heuschober: 'Mahderin' };
  const MANN = { sennerei: 'Senner', kueche: 'Koch', webstube: 'Weber' };
  const wurf = (n, salz) => mulberry32(Math.imul(n + 1, 2654435761) + salz | 0)();   // fester Wert zu einer Zahl
  const frau = a => !!a && (a.g === 'f' || a.base === 'vroni');
  // Gezogen wird ohne Zurücklegen: von je zwei Neuen ist eine Magd, von je neun hat eine Person einen dunkleren Hautton – so bleibt auch eine kleine Alm gemischt.
  function los(S) {
    const z = S.leute || (S.leute = { n: 0, g: '', offen: true }), h = S.nextId, i = z.n % HAUT.je; z.n++;
    const g = z.g ? (z.g === 'f' ? 'm' : 'f') : wurf(h, 11) < 0.5 ? 'f' : 'm'; z.g = z.g ? '' : g;
    if (!i) z.offen = true;
    let haut = 0; if (z.offen && wurf(h, 23) < 1 / (HAUT.je - i)) { z.offen = false; haut = wurf(h, 37) < HAUT.dunkel ? 2 : 1; }
    return { g, haut };
  }
  const ausName = name => NAMES.magd.includes(String(name).split(' ')[0]) ? 'f' : 'm';
  // Gäste und Festbesucher: v = ihre Zufallszahl fürs Aussehen; das Geschlecht folgt dem Namen
  const gast = (v, name) => { const o = { g: NAMES.wandrerin.includes(name) ? 'f' : 'm' }; if (wurf(v, 41) < 1 / HAUT.je) o.haut = wurf(v, 53) < HAUT.dunkel ? 2 : 1; return o; };
  const beruf = (typ, a) => { const d = BUILDINGS[typ]; return d ? (frau(a) ? FRAU[typ] : MANN[typ]) || d.worker || d.hand || '' : ''; };
  const stand = a => a.base === 'vroni' ? 'Sennerin' : a.base === 'sepp' ? 'Altknecht' : frau(a) ? 'Magd' : 'Knecht';
  const merk = a => { const o = { g: a.g, haut: a.haut, v: a.v || a.id }; if (!o.g) delete o.g; if (!o.haut) delete o.haut; return o; };   // was von einer Person bleibt, wenn sie die Alm verlässt
  return { HAUT, FRAU, MANN, los, frau, ausName, gast, beruf, stand, merk };
})();

const PORTRAITS = { sepp: 'Sepp', vroni: 'Vroni', xaver: 'Händler Xaver' };

// ------------------------- Was im Weg steht (Wegsuche) ---------------------
// Alles in Gebäudekoordinaten [x0, x1, z0, z1], am Modell nachgemessen (34_models.js und die Ansichten der Module) – wer dort etwas umstellt, zieht hier nach.
// VORBAU: feste Teile, die über den Grundriss (size) hinausragen: Stufen, Laubenpfosten, Fässer, Trog, Miste. Höchstens 1,2 m vor der Front –
// der Platz vor der Tür (Sim.doorOf: 1,5 m davor) bleibt frei. Module ergänzen ihre Gebäude selbst (VORBAU.x = …). Was keine 0,3 m übersteht, fehlt hier: So viel Abstand hält ohnehin jeder.
const VORBAU = {
  almhaus: [[-5.1, 4.4, 4, 5.2], [-5, -2.6, 4, 5.55]], kapelle: [[-1.45, 1.45, -4.45, -3.5]], heustadel: [[-0.75, 0.75, 2.5, 3.7]],
  holzfaeller: [[-3.4, -2.6, -2.5, 2.5]], wohnhuette: [[-3.2, 3.2, 3, 3.5], [-2.4, -0.4, 3, 4.1]], stall: [[-4.6, 4.75, 3.5, 4.65], [5, 6.4, -3.15, -0.9]],
  wirtshaus: [[-1.3, 1.3, 4.5, 5.25]], waffenkammer: [[-2.25, 2.2, 2.5, 3.07]], jagdhuette: [[1.8, 2.6, 2.5, 3.3]], almhuette: [[-3.8, 3.9, 3, 3.9]],
  speicher: [[-0.5, 0.5, 3, 4.1], [3, 3.56, -1.35, 0.55]], kraxenkammer: [[-2.9, 2.9, -2.36, 2.36]],
};
// HINDERNIS: was in einem umzäunten Gelände herumsteht, je Ausbaustufe. Beim Unterstand gehört der Winkel bis zum Zaun dazu (da passt keine Kuh durch).
// trink: Stellen am Trog [x, z, Blick auf x, z] – dort stehen die Kühe beim Saufen.
const HINDERNIS = {
  weide: [
    { r: [[4.1, 6.9, -4.3, -2.7], [-5.7, -5.3, 2.3, 2.7]], trink: [[5.4, -1.64, 4.88, -3.31], [6.64, -2.02, 6.12, -3.69], [4.98, -5.17, 5.5, -3.5]] },
    { r: [[4.1, 6.9, -4.3, -2.7], [-5.7, -5.3, 2.3, 2.7], [-8.6, -2.85, -6.6, -2.85], [0.75, 4.15, -5.3, -3.9]], trink: [[5.4, -1.64, 4.88, -3.31], [6.64, -2.02, 6.12, -3.69], [3.02, -2.72, 3.29, -4.5], [1.64, -2.92, 1.91, -4.7]] },
  ],
};
// Plätze der Einbauten am Wirtsgebäude: wirtstyp[:stufe] = [[x, z, Drehung], …] – siehe 34_models.js (ANNEX_SLOTS)
const EINBAU_PLATZ = {
  almhaus: [[4.8, -1.2, Math.PI / 2], [-4.8, -1.9, -Math.PI / 2], [0.5, -3.8, Math.PI]],
  almhuette: [[-3.6, -0.9, -Math.PI / 2], [0.4, -2.6, Math.PI]],
  wirtshaus: [[4.95, -2.5, Math.PI / 2], [-4.95, -2.5, -Math.PI / 2], [0, -4.32, Math.PI]],
  heustadel: [[2.75, -0.3, Math.PI / 2]],
  sennerei: [[0, -2.72, Math.PI]],
  heuschober: [[2.55, -0.2, Math.PI / 2], [-2.55, -0.2, -Math.PI / 2]],
  kaesekeller: [[3.42, 1.0, Math.PI / 2], [-3.42, 1.0, -Math.PI / 2]], 'kaesekeller:1': [[3.5, 1.0, Math.PI / 2], [-3.5, 1.0, -Math.PI / 2]],
  'holzfaeller:1': [[-1.25, -2.32, Math.PI]],        // Rückwand der Hütte (Werkstatt, Rüstkammer)
  'kapelle:1': [[-2.02, -0.9, -Math.PI / 2]],
  'stall:1': [[-4.75, -0.2, -Math.PI / 2]],
  // Wohnhaus: Rückwand (kein Balkon, kein Holzstoß); Großes Wohnhaus: Rückwand links und rechts – die Lauben an Front und Seiten bleiben frei
  'wohnhuette:1': [[0.3, -2.6, Math.PI]],
  'wohnhuette:2': [[1.55, -2.6, Math.PI], [-1.55, -2.6, Math.PI]],
  'stall:2': [[-4.75, -0.2, -Math.PI / 2], [0, -3.25, Math.PI]],   // Stallsennerei an der linken Traufseite, zweiter Platz an der Rückwand
  'wachturm:1': [[0, -1.3, Math.PI]],               // Rüstkammer an der Rückseite des Turms
  'wachturm:2': [[0, -1.52, Math.PI]],
};

// ------------------------------- Missionen ---------------------------------
// Hier steht das Tutorial (Mission 1) samt Endlosspiel und Titelbild; die Missionen 2–5 der Kampagne I liegen in 6c_missionen.js.
// Aufbau der Missionsdaten: siehe Kopf von 70_tutorial.js.
const MISSIONS = {};
// Zielarten und Aktionen, die Missionsdateien (6?_missionen*.js) beisteuern: MISSION_EXT.check.art = (g, S) => [erfüllt, 'Fortschritt'],
// MISSION_EXT.act.name = a => … – die Missionssteuerung (70_tutorial.js) übernimmt sie beim Start.
const MISSION_EXT = { check: {}, act: {} };

MISSIONS.tutorial = {
  id: 'tutorial', campaign: 'kaese', title: 'Die verlassene Alm', season: 'sommer', tradeGoals: { bergkaese: 10, sirup: 5 },
  start: {
    clock: 7.5, weather: 'clear',
    res: { taler: 60, bretter: 12, proviant: 80 },   // reicht auch für die Kapitel Feierabend und Wolf
    buildings: [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 }],
    agents: [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }, { name: 'Sepp', look: 'sepp', x: -1, z: 5 }],
    ration: 0, camera: { x: -4, z: 2, dist: 58, az: 0.35 },
  },
  steps: [
    { id: 'kamera', chapter: 1, title: 'Die Alm erkunden',
      intro: [
        { who: 'sepp', text: 'Ja mei, d\'Vroni! Griaß di! Guat, dass d\' endlich da bist. I bin da Sepp – i hab scho deim Großvater g\'holfen, Gott hab ihn selig.' },
        { who: 'vroni', text: 'Griaß di, Sepp. Die Alm schaut ja arg mitgenommen aus … Ob wir das wirklich schaffen?' },
        { who: 'sepp', text: 'Freilich schaff ma des! Mit a bisserl Fleiß steht d\'Alm bald wieder da wia früher. Aber z\'erst schaust di amoi g\'scheit um, Madl.' },
      ],
      goals: [
        { id: 'pan', type: 'flag', key: 'camPan', text: 'Verschiebe die Ansicht (W A S D / Pfeiltasten oder mit gedrückter linker Maustaste ziehen)', textTouch: 'Verschiebe die Ansicht (mit einem Finger ziehen)' },
        { id: 'zoom', type: 'flag', key: 'camZoom', text: 'Zoome heran und heraus (Mausrad)', textTouch: 'Zoome mit zwei Fingern' },
        { id: 'rot', type: 'flag', key: 'camRot', text: 'Drehe die Ansicht (rechte Maustaste ziehen oder Q / E)', textTouch: 'Drehe die Ansicht (zwei Finger drehen)' },
      ],
      outro: [{ who: 'sepp', text: 'Schee is, gell? Der Hausberg, der Bach, die Wiesn … Und jetzt pack ma\'s o!' }],
    },
    { id: 'holz', chapter: 2, title: 'Holz für die Alm',
      unlock: ['holzfaeller'],
      intro: [
        { who: 'sepp', text: 'Ohne Holz geht auf da Alm gar nix. Bau a Holzfällerhütt\'n drent am Waldrand – dann schneid i dir Bretter, so vui\'st brauchst.' },
        { who: 'sepp', text: 'Unt in da Bauleist\'n findst d\'Hütt\'n. Mit R drahst as, mit am Klick steht\'s.' },
      ],
      goals: [
        { id: 'b', type: 'built', b: 'holzfaeller', n: 1, text: 'Baue eine Holzfällerhütte am Waldrand', hl: '[data-build="holzfaeller"]', mark: [-36, -6] },
        { id: 'w', type: 'stat', key: 'produced.bretter', n: 6, text: 'Gewinne 6 Bretter' },
      ],
      outro: [{ who: 'sepp', text: 'Na schau, es geht ja no! A bisserl zwickt\'s im Kreiz, aber d\'Sag lauft wia g\'schmiert.' }],
    },
    { id: 'wohnen', chapter: 3, title: 'Ein Dach überm Kopf',
      unlock: ['wohnhuette'],
      intro: [{ who: 'sepp', text: 'Mir zwoa alloa dapacken des ned. Bau a Wohnhütt\'n – dann kimmt a Knecht oder a Magd aus\'m Tal aufi und hilft uns.' }],
      goals: [
        { id: 'b', type: 'built', b: 'wohnhuette', n: 1, text: 'Baue eine Wohnhütte', hl: '[data-build="wohnhuette"]' },
        { id: 'p', type: 'stat', key: 'arrived', n: 1, text: 'Warte, bis ein Knecht oder eine Magd einzieht' },
      ],
      outro: [{ who: 'sepp', text: 'Fleißige Händ san des, des siehg i glei. Und wo a Bett frei is, kimmt bald no wer nach.' }],
    },
    { id: 'kuehe', chapter: 4, title: 'Kühe auf die Alm',
      unlock: ['weide', 'stall'],
      intro: [
        { who: 'sepp', text: 'Jetzt brauch ma des Wichtigste: d\'Küah! Zäun a Weide ei und bau an Stall glei daneb\'n.' },
        { who: 'sepp', text: 'Wenn da Stall steht, klickst\'n o und holst drei Küah vom Tal aufi. Oans von de Leut macht dann an Hirten.' },
        { who: 'sepp', text: 'Und wennst as ned derwarten kannst: Klick a Kuah o und melk\'s selber – a Kandl gibt\'s, sobald\'s Euter voll is.' },
      ],
      goals: [
        { id: 'w', type: 'built', b: 'weide', n: 1, text: 'Lege eine Weide an', hl: '[data-build="weide"]' },
        { id: 's', type: 'built', b: 'stall', n: 1, text: 'Baue einen Kuhstall neben der Weide', hl: '[data-build="stall"]' },
        { id: 'c', type: 'cows', n: 3, text: 'Hole drei Kühe (Stall anwählen → „Kuh holen“)', mark: 'building:stall', hl: '[data-act="buycow"]' },
        { id: 'm', type: 'stat', key: 'produced.milch', n: 3, text: 'Lass die Kühe grasen und gewinne 3 Kannen Milch (Tipp: Kuh anklicken → „Selber melken“)', textTouch: 'Lass die Kühe grasen und gewinne 3 Kannen Milch (Tipp: Kuh antippen → „Selber melken“)' },
      ],
      outro: [{ who: 'sepp', text: 'Hörst es, d\'Glock\'n? Jetzt is\'s wieder a richtige Alm! D\'Liesl, d\'Resi und d\'Zenzi – brave Viecher.' }],
    },
    { id: 'sennerei', chapter: 5, title: 'Aus Milch wird Käse',
      unlock: ['sennerei'],
      intro: [{ who: 'sepp', text: 'Aus da Milli mach ma jetzt an Kaas. Bau a Sennerei, am besten nah beim Stall – am Kessel stehst natürlich du selber, Vroni!' },
              { who: 'vroni', text: 'Das hat mir der Großvater noch beigebracht: zwei Kannen Milch, ein Laib Käse. Und rühren, rühren, rühren!' }],
      goals: [
        { id: 'b', type: 'built', b: 'sennerei', n: 1, text: 'Baue eine Sennerei', hl: '[data-build="sennerei"]' },
        { id: 'k', type: 'stat', key: 'produced.kaese', n: 2, text: 'Stelle 2 Laibe Jungkäse her' },
      ],
      outro: [{ who: 'sepp', text: 'Mmh, der riacht scho guat! Aber a junger Kaas is no nix B\'sonders …' }],
    },
    { id: 'keller', chapter: 6, title: 'Gut Ding will Weile haben',
      unlock: ['kaesekeller'],
      intro: [{ who: 'sepp', text: 'A g\'scheiter Bergkaas muaß reifen! Bau an Kaaskeller – was drin liegt, wird mit da Zeit würzig, und da Händler zahlt des Dreifache dafür.' }],
      goals: [
        { id: 'b', type: 'built', b: 'kaesekeller', n: 1, text: 'Baue einen Käsekeller', hl: '[data-build="kaesekeller"]' },
        { id: 'r', type: 'stat', key: 'produced.bergkaese', n: 1, text: 'Lass einen Laib reifen (Fortschritt: Käsekeller anwählen)', mark: 'building:kaesekeller' },
      ],
      outro: [{ who: 'vroni', text: 'Goldgelb und würzig – genau wie beim Großvater!' }],
    },
    { id: 'holunder', chapter: 7, title: 'Holunder am Bach',
      unlock: ['sudhuette'],
      onStart: [{ do: 'focus', x: 29, z: 30, dist: 46 }],
      intro: [{ who: 'sepp', text: 'Siehgst de Hollerstaud\'n drunt am Bach? Aus de Beer\'n koch ma an Sirup – der geht im Tal weg wia de warma Semmeln.' },
              { who: 'sepp', text: 'Bau a Sudhütt\'n in da Näh. Wenn no wer frei is, brockt der d\'Dolden und stellt si an Kessel.' }],
      goals: [
        { id: 'b', type: 'built', b: 'sudhuette', n: 1, text: 'Baue eine Sudhütte nahe den Holundersträuchern', hl: '[data-build="sudhuette"]', mark: [29, 30] },
        { id: 'h', type: 'stat', key: 'harvested.holunder', n: 4, text: 'Ernte 4 Körbe Holunder' },
        { id: 's', type: 'stat', key: 'produced.sirup', n: 1, text: 'Koche eine Flasche Holundersirup' },
      ],
      outro: [{ who: 'sepp', text: 'Süaß und guat! Aber oans derfst nia vergessen, Vroni …' }],
    },
    { id: 'beduerfnisse', chapter: 8, title: 'Zufriedene Leut, fleißige Leut',
      intro: [{ who: 'sepp', text: '… a Knecht mit laarem Mag\'n arbeit\' schlecht! Dei Großvater war a Sparfuchs – d\'Rationen san allweil no auf „karg“ g\'stellt.' },
              { who: 'sepp', text: 'Klick amoi oan von de Leut o. Da siehgst, wia\'s eahm geht: Essen, Unterkunft, Glaube und Feiern. Je z\'friedener, desto g\'schwinder geht d\'Arbeit.' }],
      goals: [
        { id: 'c', type: 'flag', key: 'inspectedResident', text: 'Wähle einen Bewohner an und sieh dir seine Bedürfnisse an', mark: 'agent' },
        { id: 'r', type: 'ration', n: 1, text: 'Stelle die Rationen mindestens auf „Normal“', hl: '[data-act="ration1"]' },
        { id: 's', type: 'sat', n: 70, text: 'Erreiche 70 % Zufriedenheit' },
      ],
      outro: [{ who: 'sepp', text: 'So g\'fallt ma des! Aber schau auf\'n Proviant – wenn der gar is, essen d\'Leut Milli und Kaas. Beim Händler kriagst an Nachschub.' }],
    },
    // Feierabend: Nachtruhe und Feuerstelle. Damit niemand auf den Abend warten muss, stellt der erste Schritt die Uhr vor.
    { id: 'feuer', chapter: 9, title: 'Feierabend',
      unlock: ['feuerstelle'],
      intro: [{ who: 'sepp', text: 'Schaffa is recht – aber um neune auf d\'Nacht is Schluss. Da leg\'n si d\'Leut aufs Ohr, und d\'Küah treibt da Hirt von selber in Stall.' },
              { who: 'sepp', text: 'Vorm Schlafa\'geh hockt ma gern no beinand. Bau an Dorfplatz mit a Feuerstell\' – des hebt d\'Stimmung, und koa Wolf traut si ans Feuer hi.' }],
      goals: [
        { id: 'b', type: 'built', b: 'feuerstelle', n: 1, text: 'Baue einen Dorfplatz mit Feuerstelle (nicht zu weit von den Hütten)', hl: '[data-build="feuerstelle"]' },
      ],
      onComplete: [{ do: 'give', res: { bretter: 3 } }, { do: 'clock', to: 20.6, unless: [20.6, 22.2], nextDay: true, fade: true, text: 'Der Tag geht zu Ende …' }],
      outro: [{ who: 'sepp', text: 'Sauber! A paar Scheitl hab i scho herg\'richt. Jetzt wart ma, bis\'s dunkel werd …' }],
    },
    { id: 'feierabend', chapter: 9, title: 'Am Feuer',
      intro: [{ who: 'vroni', text: 'Schau, Sepp – die Sonne geht schon hinterm Hausberg unter. So still wird\'s auf einmal.' }],
      // Sind die Bretter gerade verbaut, legt Sepp nach – sonst bliebe es bis zur nächsten Nacht dunkel
      timers: [{ id: 'holz', when: S => Sim.isNight() && S.res.bretter < 2, do: [{ do: 'give', res: { bretter: 3 } }, { do: 'toast', text: 'Sepp legt ein paar Scheite nach.' }] }],
      goals: [
        { id: 'f', type: 'fn', test: S => { const lit = !!Sim.komfort && Sim.komfort.fireLit(), n = lit ? S.agents.filter(a => a.duty && a.duty.k === 'feuer' && ['Sitzt am Feuer', 'Steht am Feuer'].includes(a.status)).length : 0; return [lit && (n >= 1 || S.clock >= 22 || S.clock < 5), lit ? `${n} am Feuer` : '']; },
          text: 'Warte auf den Feierabend: Um 21 Uhr brennt das Feuer, und die Leute setzen sich dazu', mark: 'building:feuerstelle' },
      ],
      outro: [{ who: 'sepp', text: 'So g\'hört si des: tagsüber fleißig, auf d\'Nacht g\'miatlich. A Nacht am Feuer kost\' drei Brettl – wennst sparn muaßt, schaltst as am Dorfplatz aus.' }],
    },
    // Das Gewitter soll am Tag kommen: Abends und nachts stehen die Kühe ohnehin im Stall (Abendtrieb), dann springt die Uhr auf den Morgen.
    { id: 'gewitter', chapter: 10, title: 'Ein Gewitter zieht auf',
      onStart: [{ do: 'clock', to: 8, when: [17, 6.5], nextDay: true, fade: true, text: 'Am nächsten Morgen …' }, { do: 'weather', type: 'brewing', dur: 75, then: 'storm', thenDur: 42 }],
      intro: [{ who: 'sepp', text: 'Oha – schau zum Hausberg aufi, da braut si was z\'samm! A Gwitter! D\'Küah müaßn sofort in Stall, sunst rennan\'s uns no davon!' },
              { who: 'sepp', text: 'Lauf zur Kapelln und läut d\'Wetterglock\'n – de hört a jeder Hirt, und d\'Viecher san im Nu im Stall. Am Stall selber geht\'s aa, aber bloß für den oan.' }],
      goals: [
        { id: 'in', type: 'sheltered', manual: true, text: 'Bringe alle Kühe in den Stall (Kapelle anwählen → „Alle in den Stall“)', mark: 'building:kapelle', hl: '[data-act="kfringin"]' },
      ],
      onComplete: [{ do: 'weather', type: 'storm', dur: 40 }],
    },
    { id: 'gewitter2', chapter: 10, title: 'Blitz und Donner',
      intro: [{ who: 'sepp', text: 'Grad no derwischt! Jetzt kann\'s kracha, wia\'s mog. Wart ma, bis\'s vorbei is.' }],
      goals: [
        { id: 'over', type: 'weather', is: ['clear', 'cloudy'], text: 'Warte das Gewitter ab' },
        { id: 'out', type: 'grazing', text: 'Lass die Kühe danach wieder auf die Weide (Kapelle → „Alle auf die Weide“)', mark: 'building:kapelle', hl: '[data-act="kfringout"]', after: 'over' },
      ],
      outro: [{ who: 'sepp', text: 'Vorbei is\'s. Und wia guat d\'Luft jetzt riacht! Nach am Gwitter schmeckt\'s Gras de Küah doppelt so guat.' }],
    },
    // Der Wolf: Aufbieten, Auswählen, Hinschicken. Ein einzelnes, angeschlagenes Tier; es kommt erst, wenn die Kühe im Stall stehen,
    // und solange der Schritt läuft, kommt niemand ernsthaft zu Schaden (tick).
    { id: 'wolf', chapter: 11, title: 'Der Wolf',
      onStart: [{ do: 'clock', to: 19, unless: [18.5, 20.3], nextDay: true, fade: true, text: 'Es wird Abend …' }, { do: 'flag', key: 'wehr' }],
      intro: [{ who: 'sepp', text: 'Pst, Vroni! Hörst des Heulen drent am Waldrand? A Wolf schleicht um d\'Weid\'! Z\'erst d\'Küah in Stall – läut d\'Wetterglock\'n!' },
              { who: 'sepp', text: 'Dann biet\'st mi auf: Klick mi o und sag „Aufbieten“. A G\'wehr hamma ned, aber mei Axt duat\'s aa – d\'Leut nehman Mistgabel und Knüppel.' },
              { who: 'sepp', text: 'Wer aufbot\'n is, den schickst hi, wo\'st\'n brauchst: Rechtsklick auf d\'Wies\'n – oder glei auf\'n Wolf, des hoaßt: Drauf!' }],
      timers: [{ id: 'wolf', after: 'in', do: [{ do: 'call', fn: S => {
        if (!Sim.kampf) { S.flags.wolfDa = true; return; }
        // ein freier Fleck gut 25 m hinter dem Stall, vom Almhaus aus gesehen
        const st = Sim.builtOf('stall')[0] || { x: 20, z: -10 }, alm = S.buildings.find(b => b.type === 'almhaus') || { x: 0, z: 0 };
        const a0 = Math.atan2(st.x - alm.x, st.z - alm.z); let p = null;
        for (let k = 0; k < 16 && !p; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35, x = st.x + Math.sin(a) * 26, z = st.z + Math.cos(a) * 26; if (Terrain.inPlay(x, z) && !Terrain.isWater(x, z) && !Sim.X.blocked(x, z)) p = [x, z]; }
        const f = Sim.kampf.spawn('wolf', 1, p ? { x: p[0], z: p[1], quiet: true } : { quiet: true })[0];
        if (f) f.hp = Math.min(f.hp, 26);
        S.flags.wolfDa = true; Bus.emit('toast', 'Der Wolf streicht um den Stall! Biete Sepp auf.', 'warn');
      } }] }],
      tick: S => { for (const a of S.agents) if (a.hp < 0.5) a.hp = 0.5; for (const c of S.cows) if (c.hp < 0.5) c.hp = 0.5; },
      goals: [
        { id: 'in', type: 'sheltered', text: 'Läute die Wetterglocke: alle Kühe in den Stall (Kapelle anwählen)', mark: 'building:kapelle', hl: '[data-act="kfringin"]' },
        { id: 'auf', type: 'wehr', n: 1, text: 'Biete Sepp auf (Sepp anklicken → „Aufbieten“)', textTouch: 'Biete Sepp auf (Sepp antippen → „Aufbieten“)', mark: 'agent:sepp', hl: '[data-act="kMuster"]', after: 'in' },
        { id: 'weg', type: 'fn', test: S => !!S.flags.wolfDa && !(S.foes || []).length, after: 'auf', mark: 'foe',
          text: 'Vertreibe den Wolf: Wehrmann anklicken, dann Rechtsklick auf die Wiese (hingehen) oder auf den Wolf (angreifen)',
          textTouch: 'Vertreibe den Wolf: Wehrmann antippen, dann die Wiese (hingehen) oder den Wolf (angreifen) antippen' },
        { id: 'heim', type: 'wehr', max: 0, text: 'Entlasse die Wehrleute („Zurück an die Arbeit“)', hl: '[data-act="kDismissSel"],[data-act="kDismiss"]', mark: 'agent:sepp', after: 'weg' },
      ],
      onComplete: [{ do: 'cowsOut' }],
      outro: [{ who: 'sepp', text: 'Der kimmt so schnell nimmer! Merk da des, Vroni: Wer aufbot\'n is, arbeit\' ned – drum schick d\'Leut glei wieder hoam. Und a Feuer am Dorfplatz halt d\'Wölf von selber fern.' }],
    },
    { id: 'markt', chapter: 12, title: 'Markttag',
      onStart: [{ do: 'clock', to: 7.5, when: [19, 5], nextDay: true, fade: true, text: 'Am nächsten Morgen …' }, { do: 'trader' }, { do: 'focus', x: 2, z: 16, dist: 52 }],
      intro: [{ who: 'sepp', text: 'Heit is Markttag! Da Händler Xaver kimmt mit seim Muli an Saumpfad aufi.' },
              { who: 'sepp', text: 'Verkauf eahm zehn Loab g\'reiften Bergkaas und fünf Flaschl Hollersirup – dann hamma\'s g\'schafft, Vroni!' },
              { who: 'sepp', text: 'Und wennst Brettl übrig host: de nimmt er aa, an Taler fürs Stück. Reich werst davon ned, aber Kloavieh macht aa Mist.' }],
      goals: [
        { id: 'a', type: 'flag', key: 'traderArrived', text: 'Warte auf den Händler am Almhaus' },
        { id: 'k', type: 'stat', key: 'sold.bergkaese', n: 10, text: 'Verkaufe 10 Laibe gereiften Bergkäse (Händler anklicken)', mark: 'trader', after: 'a' },
        { id: 's', type: 'stat', key: 'sold.sirup', n: 5, text: 'Verkaufe 5 Flaschen Holundersirup', after: 'a' },
      ],
      outro: [
        { who: 'xaver', text: 'So an Bergkaas hab i seit Jahren nimmer kriagt! Vroni, i kimm jede Woch – des sag i dir.' },
        { who: 'sepp', text: 'Dei Großvater waar stolz auf di, Madl. D\'Alm lebt wieder!' },
        { who: 'vroni', text: 'Dank dir, Sepp. Ohne dich hätt ich das nie geschafft. Und das ist erst der Anfang …' },
      ],
    },
  ],
  victory: { title: 'Die Alm lebt wieder!', text: 'Du hast das Tutorial gemeistert. Vronis Alm ist erwacht – Käse reift im Keller, der Holunder duftet, und im Tal spricht man schon von ihrem Bergkäse.' },
};

// Freies Spiel ohne Aufgaben: alles ist baubar, das Jahr läuft durch, Markttage, Wetter und Ereignisse kommen von selbst
MISSIONS.endlos = {
  id: 'endlos', title: 'Endlosspiel', season: 'fruehling', mode: 'endless', seasons: true,
  start: {
    clock: 7.5, weather: 'clear',
    res: { taler: 80, bretter: 24, proviant: 70 },
    buildings: [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 }],
    agents: [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }, { name: 'Sepp', look: 'sepp', x: -1, z: 5 }],
    ration: 1, camera: { x: -4, z: 2, dist: 58, az: 0.35 },
  },
  steps: [],
};

// Lebendige Almszene für das Hauptmenü (läuft als normale Simulation ohne Ziele)
MISSIONS.menu = {
  id: 'menu', title: 'Titelbild', season: 'sommer',
  start: {
    clock: 17.6, weather: 'clear', frozenClock: true,
    res: { taler: 100, bretter: 30, proviant: 500, milch: 6 },
    buildings: [
      { type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 },
      { type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'wohnhuette', x: -22, z: -22, rot: 0 }, { type: 'holzfaeller', x: -42, z: -4, rot: 1 },
      { type: 'weide', x: 30, z: -24, rot: 0 }, { type: 'stall', x: 28, z: -8, rot: 0 }, { type: 'sennerei', x: 13, z: 1, rot: 0 },
      { type: 'kaesekeller', x: 2, z: -30, rot: 0 }, { type: 'sudhuette', x: 17, z: 20, rot: 3 },
    ],
    agents: [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }, { name: 'Sepp', look: 'sepp', x: -1, z: 5 }],
    knechte: 4, cows: 5, ration: 2,
  },
  steps: [],
};

// ------------------------------- Kampagnen ---------------------------------
const CAMPAIGNS = [
  { id: 'kaese', title: 'Käse und Holunder', color: '#d9a441',
    desc: 'Milchwirtschaft aufbauen, Bergkäse reifen lassen, Holunder zu Sirup kochen, eine zweite Alm gründen und ein Gasthaus führen – trotz Wölfen, Hochwasser und alten Schulden. Höhepunkt: der große Markttag im Tal.',
    missions: [{ id: 'tutorial', title: 'Die verlassene Alm' }, { id: 'sommer', title: 'Der erste Almsommer' }, { id: 'bluete', title: 'Holunderblüte' }, { id: 'schulden', title: 'Schnaps und Schulden' }, { id: 'markttag', title: 'Der große Markttag' }] },
  { id: 'speck', title: 'Speck und Gaudi', color: '#c0563a',
    desc: 'Schweinehaltung, Räucherkammern und Speck. Wirtshaus, Musikanten und Almfeste steigern Ruf und Tourismus – doch zu viel Gaudi senkt die Arbeitsmoral.',
    missions: [{ id: 'sauwetter', title: 'Sauwetter' }, { id: 'rauch', title: 'Rauch überm Dach' }, { id: 'wirt', title: 'Der Wirt von der Hochalm' }, { id: 'musikanten', title: 'Musikantenstadl' }, { id: 'almfest', title: 'Das größte Almfest' }] },
  { id: 'schafe', title: 'Schafe und Gletscher', color: '#7fb4c9',
    desc: 'Hochgebirge: Schafherden über Gletscherpässe treiben, Wolle verarbeiten, Spalten, Steinschlag und Wetterstürzen trotzen. Neu: Bergführer und Hirtenhunde.',
    missions: [{ id: 'pass', title: 'Über den Pass' }, { id: 'wolle', title: 'Wolle und Wetter' }, { id: 'hirtenhund', title: 'Der Hirtenhund' }, { id: 'steinschlag', title: 'Steinschlag' }, { id: 'trieb', title: 'Der lange Trieb' }, { id: 'eis', title: 'Im ewigen Eis' }] },
  { id: 'schmuggel', title: 'Schmugglerwaren', color: '#7a6ca8',
    desc: 'Grenzgebiet: Kaffee, Tabak, Salz und Saccharin über geheime Pfade. Grenzwächter patrouillieren, Verstecke wollen gebaut sein – mit dem Gewinn steigt das Risiko.',
    missions: [{ id: 'grenze', title: 'Die Grenze' }, { id: 'salz', title: 'Salz bei Nacht' }, { id: 'versteck', title: 'Das Versteck' }, { id: 'doppelspiel', title: 'Doppeltes Spiel' }, { id: 'bande', title: 'Die Bande' }, { id: 'zoellner', title: 'Der Zöllner' }, { id: 'ueberberge', title: 'Über alle Berge' }] },
  { id: 'krise', title: 'Unsichere Zeiten', color: '#8a8f86',
    desc: 'Krisenfinale: Missernten, Seuchen, Plünderer, Requirierungen und harte Winter. Vorräte anlegen, Palisaden bauen, Bündnisse schließen – mehrere Enden.',
    missions: [{ id: 'schlechtesjahr', title: 'Das schlechte Jahr' }, { id: 'seuche', title: 'Die Seuche' }, { id: 'soldaten', title: 'Soldaten im Tal' }, { id: 'palisaden', title: 'Palisaden' }, { id: 'nachbar', title: 'Der Nachbar' }, { id: 'harterwinter', title: 'Der harte Winter' }, { id: 'wasbleibt', title: 'Was bleibt' }] },
];
