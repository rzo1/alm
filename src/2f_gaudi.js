// ---------------------------------------------------------------------------
// GAUDI (Logik): Musikanten, Almfeste, Schnaps – und die Kehrseite davon (Kampagne II „Speck und Gaudi“).
// Kein DOM, kein three.js – Modelle, Figuren, Klang und Fenster stehen in 6g_gaudi_view.js, die Festmusik in 50_audio.js.
//
// Feste sind planbare Ereignisse: Der Spieler setzt am Tanzboden oder am Berggasthaus ein Fest an (heute Abend oder in einigen
// Tagen). Am Nachmittag wird aufgebaut, am Abend gefeiert (über die Nachtruhe hinaus – Sonderauftrag 'fest'), am Morgen danach
// abgebaut. Die Tafel kommt aus dem gemeinsamen Vorrat, Musik machen Bewohner mit Talent und/oder Musikanten aus dem Tal,
// Gäste aus dem Tal zahlen Eintritt und Zeche. Bewertet wird nach Tafel, Musik, Trunk, Feuer, Wetter und Stimmung (0…100);
// ein gelungenes Fest hebt den Ruf (27_gaeste.js) und das Bedürfnis „Feiern“, ein blamables schadet dem Ruf.
// Die Kehrseite: Kater am nächsten Tag (S.gaudi.kater je Bewohner), Gewöhnung (S.gaudi.gewohnt) und – bei gehäuften Festen –
// Schlendrian (S.gaudi.schlendrian): Die Arbeitsleistung S.workSpeed wird in jedem Schritt ANTEILIG gedrückt, nie überschrieben.
// Von selbst geschieht nichts: kein Fest, keine Musik ohne Auftrag des Spielers (auch nicht im Tutorial oder Titelbild) – einzige
// Ausnahme sind Sommerfrischler, die wie die Wanderer nur kommen, wenn der Zustrom der Gäste läuft (Sim.gaeste.enabled()).
//
// Öffentliche API  Sim.gaudi
//   plan(art, opt)        Fest ansetzen → Fest oder null. art: 'tanz' | 'kirchweih' | 'sautanz' (Daten: BALANCE.gaudi.feste).
//                         opt: { in: Tage ab heute (0 = heute Abend) | day: Spieltag, tafel: 0…2 (Brotzeit/Ordentlich/Festtafel),
//                                schnaps: bool, musi: Zahl der Musikanten aus dem Tal (0…4, kosten Taler) }
//   block(art, opt)       warum sich das Fest gerade nicht ansetzen lässt ('' = geht)
//   preview(art, opt)     { name, heads, gaeste, tafel: { take, q, essen, trinken, kinds }, schnaps, holz, kosten, wetter, band, score } – Vorschau fürs Fenster
//   cancel()              angesetztes oder laufendes Fest absagen → true/false (vor dem Aufbau gibt es das Geld der Musikanten zurück)
//   fest()                laufendes bzw. angesetztes Fest (mit phase: 'geplant' | 'aufbau' | 'fest' | 'abbau') oder null
//   start(art, opt)       Fest SOFORT beginnen (Tests, Missionen): ohne Aufbau, Talgäste sind gleich da. opt wie plan, dazu
//                         { gaeste: n (statt der errechneten Zahl), dauer: Spielstunden }. art 'abend' = Feierabendmusik
//   finish()              laufendes Fest sofort regulär beenden und werten → Ergebnis oder null
//   kater(agentId?)       Kater eines Bewohners 0…1 bzw. Mittel über alle;  setKater(v, agentId?)  setzen (ohne Id: allen)
//   moral()               { faktor (auf die Arbeitsleistung, 1 = ungetrübt), wert (0…100), kater, schlendrian, gewohnt, tief (niedrigster Wert bisher) }
//   setGewohnt(v)         Gewöhnung setzen (Tests, Missionen) · resetMoral() merkt den Tiefstwert neu
//   talent(a)             Instrument eines Bewohners ('harmonika' | 'klarinette' | 'hackbrett' | 'tuba' | 'gstanzl') oder null – aus dem Namen abgeleitet
//   musicians()           { talente: [{ id, name, inst }], tal: [Musikanten aus dem Tal], spielen: [Instrumente, die gerade erklingen], on: bool }
//   band()                Instrumente, die gerade spielen (für Klang und Bewertung)
//   hire(n)               n Musikanten aus dem Tal für heute Abend verpflichten → Anzahl (0 = geht nicht); hireCost(n), hireBlock()
//   setEvening(id, an)    Feierabendmusik am Tanzboden: Bewohner mit Talent spielen abends von selbst auf (b.musi)
//   milestone()           { stufe (0…n), def (Datensatz der erreichten Stufe oder null), next (nächste Stufe oder null), ruf }
//   venue()               { b, k: 'boden' | 'wirt' | 'stube' } – wo gerade gefeiert würde (Winter: Stubenmusi) – oder null
//   leut()                Leute aus dem Tal (S.gaudi.leut): Musikanten und Festgäste, keine Bewohner
//   spot(fest, art, i)    [x, z, modus] eines Platzes (für die Darstellung);  stats()  { feste, gelungen, best, last, einnahmen, gaeste, schnaps }
//   outlook()             { now, hours, then, text, sure } – Wetteraussicht (genau nur mit Wetterhahn)
//
// Bus:  fest:verschoben (neuerPlan, grund) – Gefahr vor dem Fest oder in seiner ersten Stunde: einen Tag später statt abgesagt
// Bus:  fest:plan (fest) · fest:aufbau (fest) · fest:start (fest) · fest:end (fest, ergebnis) · fest:cancel (fest, grund) · fest:abbau (fest)
//       musik:on (instrumente, fest) · musik:off () · kater (bewohner[], mittel) · ruf:stufe (stufe, datensatz | null, vorher)
//       gaudi:leut (eintrag) · gaudi:paid (eintrag, taler) · gaudi:schlendrian (an)
//       ergebnis = { art, name, score, note: 'rauschend' | 'gelungen' | 'maessig' | 'blamabel' | 'verregnet' | 'abgebrochen', grund, ruf, kasse, gaeste, teile }
// Statistik (Sim.stat):  gaudi.feste, gaudi.feste.<art>, gaudi.gelungen (Bewertung ≥ 58, auch die rauschenden), gaudi.rauschend, gaudi.blamabel, gaudi.abgebrochen, gaudi.verregnet,
//       gaudi.note.<note> (Feste je Wertung), gaudi.best (höchste Bewertung), gaudi.gaeste, earned.fest, gaudi.ausgaben, gaudi.musikanten, gaudi.kater, gaudi.abende, gaudi.stufe,
//       gaudi.frischler, produced.schnaps, ausgeschenkt.schnaps (Gasthaus), gaudi.schnaps (bei Festen getrunken)
//
// Zustand (JSON):  S.gaudi = { clock, plan, fest, leut: [], kater: { id: 0…1 }, gewohnt, schlendrian, stufe, best, tief, last, grossS, grossDay, dran: { id: letzter Abend im Gasthaus },
//                              night, hired, laut (Tag, an dem es spät laut war), musik (Tag mit Unterhaltung), fr (Zähler Sommerfrischler), seq }
//                    freude = Festfreude (Punkte Zufriedenheit, klingt über Tage ab)
//   Fest:      { id, art, day, von, dauer, phase, b (Ort), vk, opt, paid, h (Spielstunden seit Beginn), acc, tafel, schn, holz, kasse, kamen, mus }
//   Bewohner:  a.duty = { k: 'fest', r: 'aufbau' | 'abbau' | 'musi' | 'gast' | 'hocker', s: Platz, h, late } · a.duty = { k: 'kater', h }
//   Tanzboden: b.musi (Feierabendmusik an) · Ware „schnaps“ · Schwierigkeit: Sim.diff('kater'), Sim.diff('gaudi') (Gewöhnung)
// Abgesprochen mit dem Modul „sau“: dessen Waren (fleisch, speck, schmalz, wurst) kommen auf die Festtafel, sobald es sie gibt.
// ---------------------------------------------------------------------------
RES.schnaps = { name: 'Schnaps', group: 'handel', use: 'Teure Handelsware; im Gasthaus und bei Festen sehr gefragt – hebt die Stimmung, aber auch den Kater. Sättigt nicht.', from: 'Brennerei (aus Holundersirup und Brennholz).' };
if (!RES_ORDER.includes('schnaps')) RES_ORDER.push('schnaps');
BALANCE.prices.schnaps = 26;
if (BALANCE.gaeste) BALANCE.gaeste.prices.schnaps = 36;

BUILDINGS.tanzboden = { name: 'Tanzboden mit Musikpavillon', size: [12, 9], h: 4.6, cost: { bretter: 18 }, buildTime: 10, open: true, small: true, cat: 'gaeste',
  desc: 'Bretterboden mit überdachtem Podium für die Musikanten. Hier setzt du Feste an: Tanzabend, Almkirchweih, Sautanz. Feste bringen Ruf, Gäste und Taler – aber wer zu oft feiert, dem bleibt die Arbeit liegen.' };
BUILDINGS.brennerei = { name: 'Brennerei', size: [6, 5], h: 4.5, cost: { bretter: 12, taler: 25 }, buildTime: 10, worker: 'Brenner', look: 'knecht', cat: 'handwerk',
  annexOf: ['wirtshaus', 'almhaus', 'almhuette'].filter(t => BUILDINGS[t] && !BUILDINGS[t].future),
  desc: 'In der Kupferblase wird aus Holundersirup über dem Holzfeuer Schnaps gebrannt – haltbar, teuer und bei Gästen wie bei Festen begehrt. Lässt sich auch ins Gasthaus oder Almhaus einbauen.' };
BUILD_ORDER.push('tanzboden', 'brennerei');

BALANCE.gaudi = {
  verschH: 1, verschMax: 3,   // Gefahr in der ersten Stunde verschiebt ein Fest auf morgen (höchstens so oft), statt es zu sprengen
  talent: 0.4,               // Anteil der Knechte mit einem Instrument (Vroni singt, Sepp spielt Ziehharmonika)
  spieler: 3,                // von je so vielen Feiernden spielt höchstens einer auf (die anderen wollen tanzen) – mehr Musik kommt aus dem Tal
  instr: { harmonika: 'Ziehharmonika', klarinette: 'Klarinette', hackbrett: 'Hackbrett', tuba: 'Tuba', gstanzl: 'Gstanzlgesang' },
  band: [0, 11, 18, 23, 27, 30],   // Punkte für Musik nach Zahl der verschiedenen Instrumente (doppelte zählen halb)
  // von = Beginn (Uhr), dauer/aufbau in Spielstunden, gaeste = Talgäste bei Ruf 50, ruf = größte Rufänderung, boost = „Feiern“ (S.festBoost),
  // gewohnt = Gewicht für die Gewöhnung, kater = Grundkater, helfer = Leute für Auf- und Abbau
  feste: {
    tanz:      { name: 'Tanzabend', winter: 'Stubenmusi', von: 19.5, dauer: 4, aufbau: 1.5, gaeste: 5, eintritt: 4, holz: 2, ruf: 3, boost: 45, gewohnt: 1, kater: 0.1, helfer: 2 },
    kirchweih: { name: 'Almkirchweih', von: 18, dauer: 6.5, aufbau: 2.5, gaeste: 13, eintritt: 8, holz: 5, ruf: 8, boost: 60, gewohnt: 1.4, kater: 0.15, helfer: 3, gross: true },
    sautanz:   { name: 'Sautanz', von: 18, dauer: 6, aufbau: 2.5, gaeste: 9, eintritt: 6, holz: 4, ruf: 6, boost: 55, gewohnt: 1.2, kater: 0.15, helfer: 3, season: 'herbst', fleisch: 4, bonus: 8 },
    abend:     { name: 'Feierabendmusik', dauer: 1.75, aufbau: 0, gaeste: 0, eintritt: 0, holz: 0, ruf: 0, boost: 50, gewohnt: 0.45, kater: 0, helfer: 0, intern: true },
  },
  freude: 16, freudeTage: 4, // Festfreude: so viele Punkte Zufriedenheit bringt ein rauschendes Fest, über so viele Tage klingt sie ab
  planMax: 5,                // so viele Tage im Voraus lässt sich ein Fest ansetzen
  tafel: [{ name: 'Brotzeit', essen: 1, trinken: 0.4, f: 0.55 }, { name: 'Ordentlich', essen: 1.6, trinken: 0.7, f: 0.8 }, { name: 'Festtafel', essen: 2.4, trinken: 1, f: 1 }],
  // Was auf die Tafel kommt: Ware → [Wert je Stück, ab welcher Tafel]. Waren anderer Module zählen, sobald es sie gibt.
  speisen: { proviant: [0.5, 0], ei: [0.5, 0], kaese: [1.5, 0], schmalz: [1, 0], forelle: [2, 1], wildbret: [2.5, 1], fleisch: [2, 1], wurst: [2.5, 1], nocken: [3, 1], schmarrn: [3, 1], bergkaese: [3, 2], speck: [3.5, 2], kuchen: [4, 2], knoedel: [3.5, 1], braten: [4.5, 2] },
  getraenke: { milch: [0.5, 0], sirup: [2, 1] },
  anteil: 0.6,               // höchstens dieser Teil eines Vorrats wandert auf die Tafel
  schnapsJe: 0.25,           // Flaschen je Kopf für „reichlich Schnaps“
  winter: 0.5,               // Stubenmusi im Winter: halbe Wirkung, keine Talgäste
  wirt: 0.75,                // Fest am Gasthaus ohne Tanzboden
  ohneWirt: 0.5, zeche: 0.6, // ohne Gasthaus kommen weniger Talgäste und lassen weniger da
  score: { tafel: 38, trunk: 5, schnaps: 7, feuer: 5, wetter: 10, laune: 5, regen: -10, trauer: 15 },
  noten: [[80, 'rauschend'], [58, 'gelungen'], [35, 'maessig'], [0, 'blamabel']],
  zecheJe: [6, 20, 12],       // Zeche eines Talgasts: Grundbetrag + × Tafelgüte + × Schnapsanteil
  festZulauf: 1.35,          // am Festtag steigen auch mehr Wanderer herauf
  // Kater: Grundkater des Fests + je Stunde über katerFrei Stunden nach Feierabend + Schnaps − gutes Essen
  katerSpaet: 0.15, katerFrei: 2.5, katerSchnaps: 0.35, katerEssen: 0.2, katerAb: 0.2, ausschlafen: 1.75, katerDauer: 540, katerArbeit: 0.4,
  // Gewöhnung: jedes Fest zählt mit seinem Gewicht, je Spieltag klingt gewohntAb ab. Über gewohntFrei beginnt der Schlendrian.
  gewohntAb: 0.33, gewohntMax: 5, gewohntFrei: 2, gewohntVoll: 3.4, abnutz: 0.5, satt: 0.35,
  schlendrianArbeit: 0.18, schlendrianSat: 8, schlendrianTempo: 1 / 900, festSchwund: 0.03,
  hocker: 0.3, hockerBis: 2, hockerKater: 0.3,
  musiPreis: 14, musiMax: 4, musiSpeed: 2.7,
  brenn: { sirup: 2, holz: 1, time: 22, n: 1, beeren: 9, beerenZeit: 34, keep: 2 },   // Vogelbeeren (nur im Herbst): sammeln statt Sirup, brennt länger
  frischler: { rate: 0.7, stay: [2, 3], rich: 2, max: 4, season: ['sommer'], from: 9, to: 13, laerm: -14, musik: 10, fad: -5, stall: -10, stallDist: 34, ohneGericht: -8, lautAb: 22.5, lautNah: 280 },
  // Ruf-Stufen: ab = Ruf, zurück geht es erst 8 Punkte darunter. gaeste = Zustrom der Wanderer, preise = Verkaufspreise beim Händler,
  // musi = Preis der Musikanten, festgaeste = Talgäste bei Festen, frischler = Sommerfrischler kommen
  stufen: [
    { ab: 50, id: 'bekannt', name: 'Bekannt im Tal', gaeste: 1.15, preise: 1, musi: 1, festgaeste: 1.1, frischler: true, text: 'Es steigen mehr Wanderer herauf, und im Sommer quartieren sich Sommerfrischler ein.' },
    { ab: 75, id: 'ausflug', name: 'Ausflugsziel', gaeste: 1.3, preise: 1.1, musi: 0.75, festgaeste: 1.25, frischler: true, text: 'Der Händler zahlt besser, Musikanten spielen billiger auf.' },
    { ab: 90, id: 'beruehmt', name: 'Weitum berühmt', gaeste: 1.5, preise: 1.2, musi: 0.5, festgaeste: 1.5, frischler: true, text: 'Zu den Festen strömt das halbe Tal, und der Händler reißt sich um die Ware.' },
  ],
  stufeZurueck: 8,
  stallTypen: ['saustall', 'schweinestall', 'sauenstall', 'schweinekoben', 'koben'],   // was Sommerfrischler in der Nase stört (Modul sau)
};
// Schwierigkeit: kater = Stärke des Katers, gaudi = Tempo der Gewöhnung (Sim.diff liefert 1, wo nichts steht)
if (BALANCE.diff) for (const [k, v] of [['friedlich', [0.6, 0.6]], ['sanft', [0.6, 0.6]], ['normal', [1, 1]], ['hart', [1.2, 1.2]]]) if (BALANCE.diff[k]) Object.assign(BALANCE.diff[k], { kater: v[0], gaudi: v[1] });
NAMES.musikant = ['Bartl', 'Kilian', 'Wolferl', 'Sepperl', 'Lois', 'Hartl', 'Nazl', 'Poldi', 'Rudl', 'Stoffl'];

(() => {
  const X = Sim.X, G = BALANCE.gaudi, FESTE = G.feste;
  const st = () => Sim.S;
  const GD = () => Sim.S.gaudi;
  const toast = (t, k) => Bus.emit('toast', t, k);
  const hasGaeste = () => !!Sim.gaeste && !!Sim.S.inn;
  const repOf = S => hasGaeste() ? S.inn.rep : 35;
  if (Sim.gaeste && Sim.gaeste.addMenu) Sim.gaeste.addMenu('schnaps', true);

  // ------------------------------- Talente ---------------------------------
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  // 0…1 aus einem Text, gut durchgemischt: hash allein ordnet Texte, die sich nur am Ende unterscheiden, immer gleich
  const zufall = s => { let h = hash(s); h = Math.imul(h ^ h >>> 16, 0x45d9f3b); h = Math.imul(h ^ h >>> 16, 0x45d9f3b); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const INSTR = Object.keys(G.instr);
  function talent(a) {
    if (!a) return null;
    if (a.base === 'vroni') return 'gstanzl';
    if (a.base === 'sepp') return 'harmonika';
    let h = hash('i' + String(a.name)); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12;
    return (h % 100) < G.talent * 100 ? INSTR[(h >>> 9) % INSTR.length] : null;
  }
  // Stubenmusi: wer „drin“ ist, spielt (die Figur ist im Haus)
  const inStube = a => !!a.asleep && !!a.duty && a.duty.k === 'fest' && a.duty.r === 'musi';
  const playing = a => !!a.duty && a.duty.k === 'fest' && a.duty.r === 'musi' && a.anim === 'musi';
  function band() {
    const S = st(), out = []; if (!S.gaudi) return out;
    for (const a of S.agents) if (playing(a) || inStube(a)) out.push(a.duty.i);
    for (const l of S.gaudi.leut) if (l.k === 'musi' && l.st === 'da' && l.anim === 'musi') out.push(l.inst);
    return out;
  }
  function bandScore(list) {
    const seen = {}; let n = 0;
    for (const i of list) { n += seen[i] ? 0.5 : 1; seen[i] = 1; }
    const lo = Math.min(G.band.length - 1, Math.floor(n)), hi = Math.min(G.band.length - 1, lo + 1);
    return lerp(G.band[lo], G.band[hi], n - Math.floor(n));
  }
  // Wer von den Bewohnern aufspielen würde (jedes Instrument einmal, von je G.spieler Feiernden höchstens einer) – und welches
  // Instrument der nächste Musikant aus dem Tal mitbringt: eines, das noch fehlt
  const eigene = S => { const l = S.agents.filter(a => !a.arriving); return Array.from(new Set(l.map(talent).filter(Boolean))).slice(0, Math.min(6, Math.max(1, Math.floor(l.length / G.spieler)))); };
  const fehlt = (have, i) => INSTR.find(k => !have.includes(k)) || INSTR[i % INSTR.length];

  // --------------------------------- Ort -----------------------------------
  const isWinter = S => S.season === 'winter';
  const trailOpen = S => SEASONS[S.season].trader !== false;
  const innOf = S => S.buildings.find(b => b.type === 'wirtshaus' && Sim.usable(b)) || null;
  function venue() {
    const S = st(), inn = innOf(S);
    if (isWinter(S)) { const h = inn || Sim.depot(0, 0); return h && Sim.usable(h) ? { b: h, k: 'stube' } : null; }
    const tb = S.buildings.find(b => b.type === 'tanzboden' && Sim.usable(b));
    return tb ? { b: tb, k: 'boden' } : inn ? { b: inn, k: 'wirt' } : null;
  }
  // Plätze in Gebäudekoordinaten. art: 'musi' (Podium), 'res' (Bewohner), 'tal' (Talgäste), 'bau' (Helfer). Liefert [x, z, modus, blickX, blickZ]
  const dancing = (f, pair) => !!f.mus && (Math.floor(st().t / 45) + pair) % 3 !== 0;
  function spot(f, art, i) {
    const b = Sim.getB(f.b); if (!b) return null;
    const boden = f.vk === 'boden', oz = boden ? 0 : BUILDINGS[b.type].size[1] / 2 + 6, ox = boden ? 0 : 0;
    const L = (lx, lz, m, fx, fz) => { const p = Sim.localToWorld(b, lx + ox, lz + oz), q = Sim.localToWorld(b, (fx === undefined ? lx : fx) + ox, (fz === undefined ? lz + 3 : fz) + oz); return [p[0], p[1], m, q[0], q[1]]; };
    if (f.vk === 'stube') { const d = Sim.doorOf(b); return [d[0], d[1], 'drin', b.x, b.z]; }
    if (art === 'musi') return L((i % 6 - 2.5) * 1.05, -3.35 + (i >= 6 ? 0.8 : 0), 'musi', (i % 6 - 2.5) * 1.05, 2);
    if (art === 'bau') return L((i % 2 ? 1 : -1) * 4.4, -1 + (i >> 1) * 2.2, 'bau', (i % 2 ? 1 : -1) * 5, -1 + (i >> 1) * 2.2);
    const tal = art === 'tal', pair = i >> 1;
    if (dancing(f, pair) && (!tal || pair < 3)) {
      const p = tal ? 6 + pair % 3 : pair % 6, cx = (p % 3 - 1) * 2.1, cz = -0.9 + Math.floor(p / 3) * 1.7;
      return L(cx + (i & 1 ? 0.42 : -0.42), cz, 'tanz', cx, cz);
    }
    if (i < 10) { const side = tal ? 1 : -1, inner = i & 1, row = i >> 1, tx = side * 5.0; return L(tx + (inner ? -0.55 : 0.55) * side, -2.3 + row * 1.25, 'sitz', tx, -2.3 + row * 1.25); }
    const k = i - 10; return L((tal ? 1 : -1) * (0.8 + (k % 4) * 0.95), 3.9 + (k >> 2) * 0.8, 'steh', (tal ? 1 : -1) * (0.8 + (k % 4) * 0.95), 0);
  }

  // ------------------------------- Vorschau --------------------------------
  const outdoor = f => f.vk !== 'stube';
  const klein = (S, vk) => vk === 'stube' ? G.winter : vk === 'wirt' ? G.wirt : 1;
  function stufeDef(S) { const n = (S.gaudi && S.gaudi.stufe) || 0; return n > 0 ? G.stufen[Math.min(n, G.stufen.length) - 1] : null; }
  const stufeVal = (S, key) => { const d = stufeDef(S); return d && typeof d[key] === 'number' ? d[key] : 1; };
  function guestCount(S, def, vk) {
    if (!def.gaeste || !trailOpen(S) || vk === 'stube') return 0;
    const w = { clear: 1, cloudy: 0.9, rain: 0.5, brewing: 0.3, storm: 0 }[S.weather.type];
    const n = def.gaeste * (0.4 + 1.2 * repOf(S) / 100) * (innOf(S) ? 1 : G.ohneWirt) * (w === undefined ? 1 : w) * stufeVal(S, 'festgaeste') * klein(S, vk) / (1 + G.satt * S.gaudi.gewohnt);
    return Math.max(0, Math.round(n));
  }
  const residents = S => S.agents.filter(a => !a.arriving);
  // Was käme auf den Tisch? Reihum von allem Erlaubten (das Wertvollste zuerst), höchstens G.anteil eines Vorrats.
  function tafelPlan(S, level, heads) {
    const T = G.tafel[clamp(level | 0, 0, 2)], take = {}, out = { take, q: 0, essen: 0, trinken: 0, kinds: 0, need: heads * T.essen, needDrink: heads * T.trinken };
    const fill = (tab, need) => {
      const list = Object.keys(tab).filter(k => RES[k] && tab[k][1] <= level && Math.floor((S.res[k] || 0) * G.anteil) >= 1).sort((p, q) => tab[q][0] - tab[p][0]);
      const left = {}; for (const k of list) left[k] = Math.floor(S.res[k] * G.anteil);
      let got = 0, any = true;
      while (got < need && any) { any = false; for (const k of list) { if (got >= need) break; if (left[k] < 1) continue; left[k]--; take[k] = (take[k] || 0) + 1; got += tab[k][0]; any = true; } }
      return got;
    };
    const e = fill(G.speisen, out.need), kinds = Object.keys(take).length, t = fill(G.getraenke, out.needDrink);
    out.essen = out.need > 0 ? Math.min(1, e / out.need) : 0; out.trinken = out.needDrink > 0 ? Math.min(1, t / out.needDrink) : 0; out.kinds = kinds;
    out.q = clamp(out.essen * T.f + (out.essen > 0 ? Math.min(0.15, Math.max(0, kinds - 2) * 0.05) : 0), 0, 1);
    return out;
  }
  const norm = (art, opt) => { const o = opt || {}; return { tafel: clamp(o.tafel === undefined ? 1 : o.tafel | 0, 0, 2), schnaps: !!o.schnaps, musi: clamp(o.musi | 0, 0, G.musiMax) }; };
  const hireCost = n => Math.max(0, Math.round((n | 0) * G.musiPreis * stufeVal(st(), 'musi')));
  function outlook() {
    const S = st(), w = S.weather, vane = !!Sim.komfort && Sim.komfort.hasVane(), hours = w.t > 1e6 ? 99 : w.t / (BALANCE.dayLength / 24);
    const bad = w.type === 'storm' || w.type === 'brewing' || w.then === 'storm', wet = w.type === 'rain';
    const text = bad ? 'Gewitter – ein Fest im Freien fiele ins Wasser' : wet ? 'Regen – ohne Dach wird das nichts Rechtes' : vane ? (hours > 6 ? 'beständig' : `${WEATHER[w.type].name}, kann in etwa ${Math.max(1, Math.round(hours))} Stunden umschlagen`) : `${WEATHER[w.type].name} – wie es abends wird, weiß nur der Wetterhahn`;
    return { now: w.type, hours, then: w.then, text, sure: vane && hours > 6, bad, wet };
  }
  function preview(art, opt) {
    const S = st(), def = FESTE[art]; if (!def || !S.gaudi) return null;
    const o = norm(art, opt), v = venue(), vk = v ? v.k : 'boden';
    const gaeste = opt && opt.gaeste !== undefined ? opt.gaeste : guestCount(S, def, vk), heads = residents(S).length + gaeste;
    const tafel = def.intern ? { take: {}, q: 0, essen: 0, trinken: 0, kinds: 0 } : tafelPlan(S, o.tafel, heads);
    const sn = o.schnaps && !def.intern ? Math.min(Math.floor(S.res.schnaps || 0), Math.ceil(heads * G.schnapsJe)) : 0;
    const tal = trailOpen(S) && vk !== 'stube' ? o.musi : 0, instr = eigene(S).concat(S.gaudi.leut.filter(l => l.k === 'musi' && l.st !== 'geht').map(l => l.inst));
    for (let i = 0; i < tal; i++) instr.push(fehlt(instr, i));
    return { art, name: isWinter(S) && def.winter ? def.winter : def.name, vk, heads, gaeste, tafel, schnaps: sn, schnapsSoll: Math.ceil(heads * G.schnapsJe), holz: Math.min(def.holz, Math.floor(S.res.bretter)), holzSoll: def.holz,
      kosten: hireCost(tal), musi: tal, band: instr, musik: bandScore(instr), wetter: outlook(), von: def.von, dauer: def.dauer, o };
  }

  // -------------------------------- Planen ---------------------------------
  const danger = S => (Sim.kampf && (Sim.kampf.threat() || Sim.kampf.pending())) || (Sim.zombie && Sim.zombie.enabled() && Sim.zombie.list().length) ? 'Gefahr auf der Alm – jetzt denkt niemand ans Feiern.'
    : S.buildings.some(b => b.fire > 0) ? 'Es brennt – erst löschen, dann feiern.'
    : (Sim.events && Sim.events.is && Sim.events.is('plague')) || S.agents.filter(a => a.sick > 0).length >= 2 ? 'Das Fieber geht um – ein Fest verbietet sich.' : '';
  const dangerArt = S => (Sim.kampf && (Sim.kampf.threat() || Sim.kampf.pending())) || (Sim.zombie && Sim.zombie.enabled() && Sim.zombie.list().length) ? 'ueberfall' : S.buildings.some(b => b.fire > 0) ? 'brand' : 'seuche';   // gleiche Rangfolge wie danger()
  const sameSeason = (S, g) => g.grossS === S.season && g.grossDay !== undefined && S.day - g.grossDay < (S.seasons ? SEASONS[S.season].days : 6);
  const dayOf = (S, opt) => opt && opt.day !== undefined ? opt.day : S.day + clamp((opt && opt.in) | 0, 0, G.planMax);
  function block(art, opt) {
    const S = st(), g = S.gaudi, def = FESTE[art];
    if (!g || S.mode === 'menu') return 'Hier wird nicht gefeiert.';
    if (!def || def.intern) return 'Dieses Fest gibt es nicht.';
    if (g.plan || (g.fest && g.fest.art !== 'abend' && g.fest.phase !== 'abbau')) return 'Es ist schon ein Fest angesetzt.';
    const v = venue(); if (!v) return isWinter(S) ? 'Für die Stubenmusi fehlt eine Stube (Gasthaus oder Almhaus).' : 'Es fehlt ein Tanzboden oder ein Berggasthaus.';
    const d = danger(S); if (d) return d;
    if (isWinter(S) && art !== 'tanz') return 'Im Winter gibt es nur die Stubenmusi im Warmen.';
    if (def.gross && sameSeason(S, g)) return `${def.name} ist nur einmal je Jahreszeit.`;
    if (def.season && S.seasons && S.season !== def.season) return `${def.name} ist im ${SEASONS[def.season].name}.`;
    if (def.fleisch && !(RES.fleisch && (S.res.fleisch || 0) >= def.fleisch)) return RES.fleisch ? `Für den ${def.name} braucht es ${def.fleisch} × ${RES.fleisch.name} – erst schlachten.` : `Für den ${def.name} braucht es Schweine.`;
    const day = dayOf(S, opt);
    if (day < S.day || day > S.day + G.planMax) return 'Dieser Tag lässt sich nicht ansetzen.';
    if (day === S.day && S.clock > def.von - 0.25) return 'Für heute ist es zu spät – setz das Fest für morgen an.';
    const o = norm(art, opt);
    if (o.musi && !trailOpen(S)) return 'Der Saumpfad ist verschneit – aus dem Tal kommt kein Musikant herauf.';
    if (o.musi && S.res.taler < hireCost(o.musi)) return `Die Musikanten verlangen ${hireCost(o.musi)} Taler – so viel ist nicht in der Kasse.`;
    return '';
  }
  function plan(art, opt) {
    const S = st(); if (block(art, opt)) return null;
    const g = S.gaudi, def = FESTE[art], o = norm(art, opt), v = venue(), cost = hireCost(o.musi);
    S.res.taler -= cost; if (cost) Sim.addStat('gaudi.ausgaben', cost);
    g.plan = { id: ++g.seq, art, day: dayOf(S, opt), von: def.von, dauer: def.dauer, phase: 'geplant', b: v.b.id, vk: v.k, opt: o, paid: cost };
    if (def.gross) { g.grossS = S.season; g.grossDay = g.plan.day; }
    Bus.emit('fest:plan', g.plan);
    return g.plan;
  }
  function refund(S, f) { if (f.paid) { S.res.taler += f.paid; Sim.addStat('gaudi.ausgaben', -f.paid); f.paid = 0; } }
  function cancel(why) {
    const S = st(), g = S.gaudi; if (!g) return false;
    if (g.plan) {
      const f = g.plan; g.plan = null; refund(S, f);
      if (FESTE[f.art].gross && g.grossDay === f.day) { g.grossS = null; g.grossDay = undefined; }
      Bus.emit('fest:cancel', f, why || 'abgesagt'); return true;
    }
    const f = g.fest; if (!f || f.phase === 'abbau') return false;
    if (f.phase === 'aufbau') {
      freeAll(S, 'abgesagt'); sendHome(S, true); g.fest = null; if (FESTE[f.art].gross && g.grossDay === f.day) { g.grossS = null; g.grossDay = undefined; }
      Bus.emit('fest:cancel', f, why || 'abgesagt');
      if (f.kamen || g.leut.some(l => l.k === 'gast')) { rufDelta(S, -1.5); toast('Das Fest ist abgesagt – die Gäste aus dem Tal kehren verärgert um.', 'warn'); }
      return true;
    }
    end(S, 'abgebrochen', why || 'abgesagt'); return true;
  }

  // ---------------------------- Leute aus dem Tal ---------------------------
  function trailDown(x, z) {
    const onTrail = z > 18 && Math.abs(x - Terrain.pathX(z)) < 5, p = onTrail ? [] : Sim.findPath(x, z, Terrain.pathX(20), 20);
    for (let q = onTrail ? Math.floor(z / 5) * 5 + 5 : 25; q <= X.VALLEY.z + 2; q += 5) p.push([Terrain.pathX(q), q]);
    if (!p.length) p.push([Terrain.pathX(X.VALLEY.z + 2), X.VALLEY.z + 2]);
    return p;
  }
  function addLeut(S, k, i, o) {
    const g = S.gaudi, used = g.leut.filter(l => l.k === k).map(l => l.s); let s = 0; while (used.includes(s)) s++;
    const l = { id: S.nextId++, k, s, inst: k === 'musi' ? fehlt(eigene(S).concat(g.leut.filter(q => q.k === 'musi').map(q => q.inst)), s) : null, name: pick(k === 'musi' ? NAMES.musikant : NAMES.wanderer || NAMES.musikant), v: Math.floor(Math.random() * 1e6),
      x: Terrain.pathX(X.VALLEY.z) + (i % 2) * 0.9, z: X.VALLEY.z + (i % 4) * 1.6, hd: Math.PI, st: 'wart', w: (o && o.w) || 0, path: null, pi: 0, anim: 'walk', paid: 0, status: 'Steigt den Saumpfad herauf' };
    Object.assign(l, Leute.gast(l.v, l.name));
    if (o && o.at) { l.x = o.at[0]; l.z = o.at[1]; l.st = 'da'; l.anim = 'idle'; }
    g.leut.push(l); Bus.emit('gaudi:leut', l);
    return l;
  }
  function sendHome(S, hurry, only) {
    const g = S.gaudi;
    for (let i = g.leut.length - 1; i >= 0; i--) {
      const l = g.leut[i];
      if (l.st === 'geht' || (only && l.k !== only)) continue;
      if (l.st === 'wart') { g.leut.splice(i, 1); continue; }   // noch gar nicht aufgebrochen
      l.st = 'geht'; l.run = !!hurry; l.anim = 'walk'; l.path = trailDown(l.x, l.z); l.pi = 0; l.status = hurry ? 'Eilt ins Tal' : 'Steigt ins Tal ab';
    }
  }
  function payLeut(S, l, n) {
    n = Math.round(n); if (n <= 0) return;
    S.res.taler += n; l.paid += n; Sim.addStat('earned.fest', n);
    const f = S.gaudi.fest; if (f) f.kasse = (f.kasse || 0) + n;
    if (hasGaeste()) Sim.gaeste.kassiere(n);   // gehört keinem Haus: steht im Gasthaus unter „davon Feste u. a.“
    Bus.emit('gaudi:paid', l, n);
  }
  function stepLeut(dt, S, g) {
    const f = g.fest, live = f && (f.phase === 'fest' || f.phase === 'aufbau') ? f : null;
    for (let i = g.leut.length - 1; i >= 0; i--) {
      const l = g.leut[i];
      if (l.st === 'wart') { l.w -= dt; if (l.w <= 0) { l.st = 'kommt'; l.path = null; } continue; }
      if (l.st === 'geht') { l.anim = 'walk'; if (X.follow(l, l.path, G.musiSpeed * (l.run ? 1.6 : 1), dt)) g.leut.splice(i, 1); continue; }
      const ref = live || (g.hired ? g.hired : null), p = ref && ref.b && Sim.getB(ref.b) ? spot(ref, l.k === 'musi' ? 'musi' : 'tal', l.s) : null;
      if (!p) { if (l.st === 'kommt' && !l.path) { l.path = X.trailFromValley(6, 12); l.pi = 0; } if (l.st === 'da') { l.anim = 'idle'; continue; } }
      if (l.st === 'kommt') {
        if (!l.path) { l.path = X.trailFromValley(p[0], p[1]); l.pi = 0; }
        l.anim = 'walk';
        if (X.follow(l, l.path, G.musiSpeed, dt)) {
          l.st = 'da'; l.path = null; l.anim = 'idle';
          if (l.k === 'gast' && f) { f.kamen = (f.kamen || 0) + 1; Sim.addStat('gaudi.gaeste', 1); payLeut(S, l, FESTE[f.art].eintritt); }
        }
        continue;
      }
      // am Ort: Platz einnehmen, spielen, tanzen, sitzen
      if (dist2(l.x, l.z, p[0], p[1]) > 0.5) { l.anim = 'walk'; l.pi = 0; X.follow(l, [[p[0], p[1]]], G.musiSpeed * 0.8, dt); l.status = 'Sucht sich einen Platz'; continue; }
      l.hd = angLerp(l.hd, Math.atan2(p[3] - l.x, p[4] - l.z), Math.min(1, dt * 6));
      const run = !!live && live.phase === 'fest';
      if (l.k === 'musi') { l.anim = run ? 'musi' : 'idle'; l.status = run ? 'Spielt ' + G.instr[l.inst] : 'Stimmt das Instrument'; }
      else { l.anim = !run ? 'idle' : p[2] === 'tanz' ? 'tanz' : p[2] === 'sitz' ? 'sitz' : 'steh'; l.status = !run ? 'Wartet auf das Fest' : p[2] === 'tanz' ? 'Tanzt' : p[2] === 'sitz' ? 'Sitzt an der Festtafel' : 'Schaut dem Treiben zu'; }
    }
  }
  const hireBlock = n => {
    const S = st(), g = S.gaudi;
    if (!g || S.mode === 'menu') return 'Hier spielt niemand auf.';
    if (!trailOpen(S)) return 'Der Saumpfad ist verschneit – aus dem Tal kommt kein Musikant herauf.';
    if (S.weather.type === 'storm') return 'Bei Gewitter steigt kein Musikant herauf.';
    if (!venue()) return 'Es fehlt ein Tanzboden oder ein Berggasthaus.';
    if (danger(S)) return danger(S);
    if (S.clock >= 21.5 || S.clock < 5) return 'Für heute ist es zu spät.';
    if (g.leut.filter(l => l.k === 'musi' && l.st !== 'geht').length + (n || 1) > G.musiMax) return 'Mehr Musikanten sind im Tal nicht aufzutreiben.';
    if (S.res.taler < hireCost(n || 1)) return `Das kostet ${hireCost(n || 1)} Taler – so viel ist nicht in der Kasse.`;
    return '';
  };
  function spawnMusi(S, n, at) {
    const out = [], v = venue();
    for (let i = 0; i < n; i++) { const l = addLeut(S, 'musi', i, at ? { at: [at[0] + i * 0.8, at[1]] } : { w: i * 1.2 }); out.push(l); }
    if (n) { Sim.addStat('gaudi.musikanten', n); if (!S.gaudi.hired && v) S.gaudi.hired = { b: v.b.id, vk: v.k, day: S.day }; }
    return out;
  }
  function hire(n) {
    const S = st(); n = clamp(n | 0, 1, G.musiMax);
    if (hireBlock(n)) return 0;
    const c = hireCost(n); S.res.taler -= c; Sim.addStat('gaudi.ausgaben', c);
    spawnMusi(S, n);
    return n;
  }

  // ------------------------------ Sonderauftrag -----------------------------
  const can = a => !a.arriving && !a.asleep && !(a.sick > 0) && !(a.hp < 0.5) && (!a.duty || a.duty.k === 'feuer');
  function give(a, d) { X.endDuty(a, 'fest'); X.releaseHolds(a); a.carry = null; a.plan = []; a.duty = Object.assign({ k: 'fest', h: 0, late: 0 }, d); }
  const festler = (S, r) => S.agents.filter(a => a.duty && a.duty.k === 'fest' && (!r || a.duty.r === r));
  function freeAll(S, why, r) { for (const a of festler(S, r)) { if (a.duty.r === 'hocker' && !r) continue; X.endDuty(a, why); a.plan = []; a.anim = 'idle'; a.status = 'Geht heim'; } }
  // Kater entsteht, wenn der Auftrag endet – auch wenn ein anderes Modul ihn beendet (Sturmläuten, Krankheit …)
  X.DUTY_END.fest = (a, d) => {
    a.asleep = false; if (a.carry === 'stamm') a.carry = null;
    const S = st(), g = S.gaudi; if (!g) return;
    let k = 0;
    if (d.r === 'hocker') k = G.hockerKater + (d.sn ? G.katerSchnaps * 0.6 : 0);
    else if ((d.r === 'gast' || d.r === 'musi') && g.fest && d.h > 0.4) {
      const f = g.fest, def = FESTE[f.art];
      k = def.kater + G.katerSpaet * Math.max(0, d.late - G.katerFrei) + G.katerSchnaps * (f.schnQ || 0) - G.katerEssen * ((f.tafel && f.tafel.q) || 0);
    }
    k = clamp(k * Sim.diff('kater'), 0, 1);
    if (k > 0.02) g.kater[a.id] = Math.max(g.kater[a.id] || 0, k);
  };
  X.DUTY_END.kater = a => { a.asleep = false; };
  X.ACTIONS.gaudiRuhe = a => { a.asleep = true; };
  X.ACTIONS.gaudiBau = a => { const f = GD() && GD().fest; if (f && (f.phase === 'aufbau' || f.phase === 'abbau')) f.bau = (f.bau || 0) + 1; a.carry = null; };
  X.DUTIES.fest = a => {
    const S = st(), g = S.gaudi, d = a.duty, f = g && g.fest;
    if (d.r === 'hocker') {
      const b = Sim.getB(d.b); if (!b || d.h >= G.hockerBis || !X.isNight()) { X.endDuty(a, 'heim'); return null; }
      const p = Sim.doorOf(b);
      return dist2(a.x, a.z, p[0], p[1]) > 1.6 ? [X.go(p[0], p[1], 'Kehrt nach Feierabend im Gasthaus ein')] : [X.act('gaudiRuhe'), X.wait(3, 'Bleibt im Gasthaus hängen')];
    }
    if (!f || !Sim.getB(f.b)) { a.duty = null; return null; }
    if (d.r === 'aufbau' || d.r === 'abbau') {
      if (f.phase !== d.r) { a.duty = null; a.carry = null; return null; }
      const dep = Sim.depot(a.x, a.z) || Sim.getB(f.b), dd = Sim.doorOf(dep), p = spot(f, 'bau', d.s) || [dd[0], dd[1]], auf = d.r === 'aufbau';
      const there = [X.go(p[0], p[1], auf ? 'Trägt Bänke zum Fest' : 'Räumt nach dem Fest auf'), X.anim('work', 5, auf ? 'Baut für das Fest auf' : 'Baut die Tafel ab', { fx: p[3], fz: p[4] })];
      return auf ? [X.go(dd[0], dd[1], 'Holt Tische und Bänke'), X.act('carry', { what: 'stamm' })].concat(there, [X.act('gaudiBau')])
        : there.concat([X.act('carry', { what: 'stamm' }), X.go(dd[0], dd[1], 'Trägt die Bänke zurück'), X.act('gaudiBau')]);
    }
    if (f.phase !== 'fest') { a.duty = null; return null; }
    const p = spot(f, d.r === 'musi' ? 'musi' : 'res', d.s);
    if (p[2] === 'drin') return dist2(a.x, a.z, p[0], p[1]) > 1.6 ? [X.go(p[0], p[1], 'Geht zur Stubenmusi')] : [X.act('gaudiRuhe'), X.wait(3, d.r === 'musi' ? 'Spielt in der Stube auf' : 'Feiert in der Stube')];
    if (dist2(a.x, a.z, p[0], p[1]) > 0.7) return [X.go(p[0], p[1], d.r === 'musi' ? 'Geht aufs Podium' : 'Geht zum Fest')];
    if (d.r === 'musi') return [X.anim('musi', 5, 'Spielt ' + G.instr[d.i], { fx: p[3], fz: p[4] })];
    return [X.anim(p[2] === 'tanz' ? 'tanz' : p[2] === 'sitz' ? 'sitz' : 'steh', 4, p[2] === 'tanz' ? 'Tanzt' : p[2] === 'sitz' ? (f.schn ? 'Sitzt beim Schnaps an der Festtafel' : 'Sitzt an der Festtafel') : f.mus ? 'Schaut den Tanzenden zu' : 'Steht herum – es fehlt die Musik', { fx: p[3], fz: p[4] })];
  };
  X.DUTIES.kater = a => {
    const d = a.duty; if (!(d.h > 0) || a.sick > 0) { a.duty = null; return null; }
    const home = (a.home && Sim.getB(a.home)) || Sim.depot(a.x, a.z), p = home ? Sim.doorOf(home) : [a.x, a.z];
    return dist2(a.x, a.z, p[0], p[1]) > 1.6 ? [X.go(p[0], p[1], 'Schleppt sich ins Bett')] : [X.act('gaudiRuhe'), X.wait(4, 'Schläft den Rausch aus')];
  };

  // Wer mitfeiert: alle, die können. Talente spielen auf (höchstens sechs, jedes Instrument möglichst einmal), die übrigen tanzen.
  function join(S, f) {
    const used = festler(S).filter(a => a.duty.r === 'gast').map(a => a.duty.s), mus = festler(S, 'musi');
    const venueB = Sim.getB(f.b), cap = Math.min(6, Math.max(1, Math.floor((used.length + mus.length + S.agents.filter(can).length) / G.spieler)));
    for (const a of S.agents) {
      if (!can(a)) continue;
      if (f.art === 'abend' && venueB && dist2(a.x, a.z, venueB.x, venueB.z) > 70) continue;
      // Der Wirt kommt erst, wenn kein Gast mehr auf seine Brotzeit wartet oder noch im Anstieg ist
      const jb = a.job && Sim.getB(a.job);
      if (jb && jb.type === 'wirtshaus' && S.guests && S.guests.some(q => q.inn === jb.id && !q.cos && (q.state === 'walk' || (q.state === 'eat' && !q.served)))) continue;
      const t = talent(a);
      if (t && mus.length < cap && !mus.some(m => m.duty.i === t)) { let s = 0; while (mus.some(m => m.duty.s === s)) s++; give(a, { r: 'musi', s, i: t }); mus.push(a); continue; }
      let s = 0; while (used.includes(s)) s++; used.push(s);
      give(a, { r: 'gast', s });
    }
  }

  // --------------------------------- Ablauf --------------------------------
  function rufDelta(S, d) { if (!hasGaeste() || !d) return 0; const was = S.inn.rep; Sim.gaeste.setReputation(was + d); return S.inn.rep - was; }
  // Gefahr (Überfall, Brand, Fieber) vor einem Fest oder in seiner ersten Stunde: Es wird auf den nächsten Tag verschoben statt auszufallen
  // oder als „gefeiert“ zu zählen. Was schon aufgetragen war, kommt zurück in die Kammer; die Musikanten bleiben bestellt. Nach
  // G.verschMax Verschiebungen fällt es wie bisher aus. Bus 'fest:verschoben' (neuerPlan, grund).
  function verschieben(S, f, text) {
    const g = S.gaudi, def = FESTE[f.art];
    if (def.intern || (f.versch || 0) >= G.verschMax) return false;
    if (f.phase === 'fest') {
      for (const k in (f.tafel && f.tafel.take) || {}) { S.res[k] = (S.res[k] || 0) + f.tafel.take[k]; Sim.addStat('gaudi.tafel.' + k, -f.tafel.take[k]); }
      if (f.schn) { S.res.schnaps += f.schn; Sim.addStat('gaudi.schnaps', -f.schn); }
      Sim.addStat('gaudi.feste', -1); Sim.addStat('gaudi.feste.' + f.art, -1);
      if (f.mus) { f.mus = false; Bus.emit('musik:off'); }
    }
    if (f.phase === 'fest' || f.phase === 'aufbau') { freeAll(S, 'verschoben'); sendHome(S, true); g.fest = null; }
    g.plan = { id: f.id, art: f.art, day: S.day + 1, von: def.von, dauer: def.dauer, phase: 'geplant', b: f.b, vk: f.vk, opt: f.opt, paid: f.paid || 0, versch: (f.versch || 0) + 1 };
    if (def.gross) { g.grossS = S.season; g.grossDay = g.plan.day; }
    Bus.emit('fest:verschoben', g.plan, text);
    toast(`${def.name}: ${text} Das Fest wird auf morgen verschoben.`, 'warn');
    return true;
  }
  function aufbau(S, g) {
    const f = g.plan, def = FESTE[f.art], v = venue();
    g.plan = null;
    if (!v) { refund(S, f); Bus.emit('fest:cancel', f, 'ort'); toast('Das angesetzte Fest fällt aus – es gibt keinen Ort mehr dafür.', 'warn'); return; }
    const d = danger(S);
    if (d) { if (verschieben(S, f, d)) return; refund(S, f); Bus.emit('fest:cancel', f, 'gefahr'); toast(`Das Fest fällt aus: ${d}`, 'warn'); return; }
    if (S.weather.type === 'storm' && v.k !== 'stube') { refund(S, f); Bus.emit('fest:cancel', f, 'gewitter'); toast('Bei dem Gewitter baut niemand ein Fest auf – es fällt aus.', 'warn'); rufDelta(S, -0.5); return; }
    f.b = v.b.id; f.vk = v.k; f.phase = 'aufbau'; f.bau = 0; f.kamen = 0; f.kasse = 0;
    if (!trailOpen(S) || v.k === 'stube') { refund(S, f); f.opt.musi = 0; }
    g.fest = f;
    f.gaeste = guestCount(S, def, f.vk);
    spawnMusi(S, f.opt.musi); g.hired = null;
    for (let i = 0; i < f.gaeste; i++) addLeut(S, 'gast', i, { w: 4 + i * 2.2 + Math.random() * 6 });
    let n = 0; for (const a of S.agents.filter(can).sort((p, q) => (p.job ? 1 : 0) - (q.job ? 1 : 0))) { if (n >= def.helfer) break; give(a, { r: 'aufbau', s: n++ }); }
    Bus.emit('fest:aufbau', f);
    toast(`${nameOf(S, f)}: Am ${v.k === 'boden' ? 'Tanzboden' : 'Gasthaus'} wird aufgebaut${f.gaeste ? ` – ${f.gaeste} Gäste aus dem Tal machen sich auf den Weg` : ''}.`, 'good');
  }
  const nameOf = (S, f) => (f.vk === 'stube' && FESTE[f.art].winter) || FESTE[f.art].name;
  function begin(S, g, f) {
    const def = FESTE[f.art];
    freeAll(S, 'beginn', 'aufbau');
    f.phase = 'fest'; f.h = 0; f.acc = { t: 0, mus: 0, wet: 0, rain: 0 }; f.mus = false; f.kasse = f.kasse || 0; f.kamen = f.kamen || 0;
    f.laune = S.sat; f.gew = g.gewohnt;
    const heads = residents(S).length + g.leut.filter(l => l.k === 'gast' && l.st !== 'geht').length;
    f.heads = heads;
    if (!def.intern) {
      const t = tafelPlan(S, f.opt.tafel, heads);
      for (const k in t.take) { S.res[k] -= t.take[k]; Sim.addStat('gaudi.tafel.' + k, t.take[k]); }
      if (t.take.milch) X.trimMilk();
      f.tafel = { q: t.q, essen: t.essen, trinken: t.trinken, kinds: t.kinds, take: t.take };
      const soll = Math.max(1, Math.ceil(heads * G.schnapsJe)), sn = f.opt.schnaps ? Math.min(Math.floor(S.res.schnaps || 0), soll) : 0;
      S.res.schnaps -= sn; f.schn = sn; f.schnQ = sn / soll; if (sn) Sim.addStat('gaudi.schnaps', sn);
      const holz = Math.min(def.holz, Math.floor(S.res.bretter)); S.res.bretter -= holz; f.holz = def.holz ? holz / def.holz : 1; if (holz) Sim.addStat('burned.bretter', holz);
      if (def.fleisch && RES.fleisch) { const n = Math.min(def.fleisch, Math.floor(S.res.fleisch || 0)); S.res.fleisch -= n; f.sau = n / def.fleisch; }
    } else { f.tafel = { q: 0, essen: 0, trinken: 0, kinds: 0, take: {} }; f.schn = 0; f.schnQ = 0; f.holz = 0; }
    join(S, f);
    Sim.addStat(def.intern ? 'gaudi.abende' : 'gaudi.feste', 1); if (!def.intern) Sim.addStat('gaudi.feste.' + f.art, 1);
    Bus.emit('fest:start', f);
    if (!def.intern) toast(`${nameOf(S, f)}! ${f.tafel.essen <= 0 ? 'Die Tafel ist leer' : f.tafel.q > 0.7 ? 'Die Tafel biegt sich' : 'Es ist aufgetragen'}${f.schn ? ', der Schnaps macht die Runde' : ''} – ${festler(S, 'musi').length + g.leut.filter(l => l.k === 'musi').length ? 'die Musik spielt auf.' : 'nur Musik gibt es keine.'}`, f.tafel.essen > 0 ? 'good' : 'warn');
  }
  function score(S, f, grund) {
    const def = FESTE[f.art], W = G.score, t = Math.max(0.001, f.acc.t), teile = {};
    teile.tafel = W.tafel * f.tafel.q; teile.musik = f.acc.mus / t;
    teile.trunk = W.trunk * f.tafel.trinken + W.schnaps * f.schnQ;
    teile.feuer = W.feuer * f.holz;
    teile.wetter = outdoor(f) ? W.wetter * f.acc.wet / t + W.regen * f.acc.rain / t : W.wetter * 0.8;
    teile.laune = W.laune * clamp(f.laune / 100, 0, 1) - Math.min(W.trauer, Sim.kadaver ? Sim.kadaver.malus() : 0);
    if (def.bonus) teile.sau = def.bonus * (f.sau || 0);
    let s = 0; for (const k in teile) s += teile[k];
    if (grund === 'gewitter') s = Math.min(s, 15); else if (grund) s = Math.min(s, 30);
    return { s: clamp(Math.round(s), 0, 100), teile };
  }
  // Fest beenden und werten. grund: '' (regulär) | 'gewitter' | 'ueberfall' | 'brand' | 'seuche' | 'abriss' | 'abgesagt'
  function end(S, mode, grund) {   // mode nur zur Lesbarkeit an den Aufrufstellen
    const g = S.gaudi, f = g.fest; if (!f || f.phase !== 'fest') return null;
    const def = FESTE[f.art], sc = score(S, f, grund || '');
    const note = grund === 'gewitter' ? 'verregnet' : grund ? 'abgebrochen' : G.noten.find(n => sc.s >= n[0])[1];
    const guests = g.leut.filter(l => l.k === 'gast' && l.st === 'da');
    // Zeche der Talgäste (bei Abbruch zahlt niemand mehr)
    if (!grund) { const z = G.zecheJe; for (const l of guests) payLeut(S, l, (z[0] + z[1] * f.tafel.q + z[2] * f.schnQ) * (innOf(S) ? 1 : G.zeche) * klein(S, f.vk)); }
    // Wirkung auf die Bewohner: nimmt mit der Gewöhnung ab
    const eff = (def.intern ? clamp(0.5 + sc.teile.musik / 40, 0.5, 1) : 0.35 + 0.65 * sc.s / 100) * klein(S, f.vk) / (1 + G.abnutz * f.gew);
    if (!grund || grund === 'gewitter') S.festBoost = Math.max(S.festBoost, def.boost * eff);
    if (!grund && !def.intern) g.freude = Math.max(g.freude || 0, G.freude * eff);
    // Ruf: nur, wenn es ein Fest war – ohne Talgäste spricht es sich kaum herum
    let ruf = 0;
    if (!def.intern) {
      const k = (sc.s - 45) / 35, heard = (f.kamen || 0) > 0 ? 1 : 0.35;
      ruf = def.ruf * clamp(k, -1, 1.3) * heard * klein(S, f.vk) * (k > 0 ? 1 / (1 + G.satt * f.gew) : 1);
      ruf = rufDelta(S, ruf);
    }
    g.gewohnt = Math.min(G.gewohntMax, g.gewohnt + def.gewohnt * Sim.diff('gaudi') * (grund && grund !== 'gewitter' ? 0.3 : 1));
    g.musik = S.t;
    const res = { art: f.art, name: nameOf(S, f), score: sc.s, note, grund: grund || '', ruf, kasse: f.kasse || 0, gaeste: f.kamen || 0, teile: sc.teile, day: S.day };
    freeAll(S, 'ende');   // setzt den Kater (DUTY_END.fest liest das Fest noch)
    sendHome(S, grund === 'gewitter' || grund === 'ueberfall' || grund === 'brand'); g.hired = null;
    if (f.mus) { f.mus = false; Bus.emit('musik:off'); }
    if (!def.intern) {
      g.last = res; g.best = Math.max(g.best || 0, sc.s); S.stats['gaudi.best'] = g.best;
      Sim.addStat(grund ? (grund === 'gewitter' ? 'gaudi.verregnet' : 'gaudi.abgebrochen') : 'gaudi.note.' + note, 1);
      if (!grund) { if (sc.s >= G.noten[1][0]) Sim.addStat('gaudi.gelungen', 1); if (note === 'rauschend') Sim.addStat('gaudi.rauschend', 1); if (note === 'blamabel') Sim.addStat('gaudi.blamabel', 1); }
      const T = { rauschend: ['Ein rauschendes Fest! Davon redet das Tal noch lange', 'good'], gelungen: ['Ein gelungenes Fest', 'good'], maessig: ['Ein mäßiges Fest – da wäre mehr gegangen', undefined], blamabel: ['Was für eine Blamage – so ein Fest spricht sich herum', 'warn'],
        verregnet: ['Das Fest ist im Gewitter untergegangen', 'warn'], abgebrochen: ['Das Fest ist abgebrochen', 'warn'] }[note];
      toast(`${res.name}: ${T[0]} (Bewertung ${sc.s}${res.kasse ? `, ${res.kasse} Taler eingenommen` : ''}${Math.abs(ruf) >= 0.5 ? `, Ruf ${ruf > 0 ? '+' : '−'}${Math.abs(ruf).toFixed(0)}` : ''}).`, T[1]);
    }
    // ein großes Fest, das Überfall, Brand oder Fieber gesprengt haben, darf in derselben Jahreszeit noch einmal angesetzt werden
    if (def.gross && (grund === 'ueberfall' || grund === 'brand' || grund === 'seuche')) { g.grossS = null; g.grossDay = undefined; }
    if (def.intern || grund === 'abriss' || !Sim.getB(f.b)) g.fest = null; else { f.phase = 'abbau'; f.bau = 0; f.abT = 0; }
    Bus.emit('fest:end', f, res);
    return res;
  }
  function start(art, opt) {
    const S = st(), g = S.gaudi, def = FESTE[art]; if (!g || !def || S.mode === 'menu') return null;
    if (g.fest && g.fest.phase === 'fest') end(S, 'abgebrochen', 'abgesagt');
    if (g.fest) { freeAll(S, 'neu'); g.fest = null; }
    const v = art === 'abend' ? (() => { const tb = S.buildings.find(b => b.type === 'tanzboden' && Sim.usable(b)); return tb ? { b: tb, k: 'boden' } : venue(); })() : venue(); if (!v) return null;
    const o = norm(art, opt), f = { id: ++g.seq, art, day: S.day, von: S.clock, dauer: (opt && opt.dauer) || def.dauer, phase: 'aufbau', b: v.b.id, vk: v.k, opt: o, paid: 0, kamen: 0, kasse: 0, bau: 99 };
    if (g.plan && art !== 'abend') { refund(S, g.plan); g.plan = null; }
    g.fest = f;
    const n = opt && opt.gaeste !== undefined ? opt.gaeste : guestCount(S, def, f.vk);
    if (v.k !== 'stube') {
      for (let i = 0; i < o.musi; i++) { const p = spot(f, 'musi', i); addLeut(S, 'musi', i, { at: p }); }
      for (let i = 0; i < n; i++) { const l = addLeut(S, 'gast', i, { at: spot(f, 'tal', i) }); f.kamen++; Sim.addStat('gaudi.gaeste', 1); payLeut(S, l, def.eintritt); }
    }
    if (def.gross) { g.grossS = S.season; g.grossDay = S.day; }
    begin(S, g, f);
    return f;
  }
  const finish = () => end(st(), '', '');

  // ----------------------------- Kater und Moral ---------------------------
  function meanKater(S) { const g = S.gaudi, l = residents(S); if (!l.length) return 0; let s = 0; for (const a of l) s += g.kater[a.id] || 0; return s / l.length; }
  const faktor = S => (1 - G.katerArbeit * meanKater(S)) * (1 - G.schlendrianArbeit * S.gaudi.schlendrian);
  function moral() {
    const S = st(), g = S.gaudi, f = faktor(S);
    return { faktor: f, wert: Math.round(f * 100), kater: meanKater(S), schlendrian: g.schlendrian, gewohnt: g.gewohnt, tief: Math.round((g.tief === undefined ? 1 : g.tief) * 100) };
  }
  function morning(S, g) {
    const list = [];
    for (const a of S.agents) {
      const k = g.kater[a.id] || 0; if (k < G.katerAb || a.arriving) continue;
      list.push(a);
      if (!a.duty && !(a.sick > 0)) { X.releaseHolds(a); a.plan = []; a.duty = { k: 'kater', h: k * G.ausschlafen }; }
    }
    if (!list.length) return;
    Sim.addStat('gaudi.kater', list.length);
    const worst = list.slice().sort((p, q) => g.kater[q.id] - g.kater[p.id])[0], fem = worst.base === 'vroni';
    toast(list.length === 1 ? `${fem ? 'Die' : 'Der'} ${worst.name} hat einen Brummschädel – heute geht die Arbeit langsam von der Hand.`
      : `${fem ? 'Die' : 'Der'} ${worst.name} hat einen Brummschädel, und ${list.length - 1 === 1 ? 'ein Weiterer schläft' : (list.length - 1) + ' Weitere schlafen'} den Rausch aus – heute geht die Arbeit langsam von der Hand.`, 'warn');
    Bus.emit('kater', list, meanKater(S));
  }
  // Nach Feierabend: Wer den Schlendrian hat, bleibt im Gasthaus hängen
  function evening(S, g) {
    const inn = S.buildings.find(b => b.type === 'wirtshaus' && Sim.usable(b));
    if (inn && g.schlendrian >= G.hocker && !(g.fest && g.fest.phase === 'fest') && !danger(S)) {
      const pool = S.agents.filter(a => can(a) && a.base !== 'vroni'), n = Math.min(pool.length, Math.ceil(g.schlendrian * residents(S).length * 0.3)), names = [];
      // Jeden Abend neu gelost; wer an den letzten beiden Abenden dabei war, kommt erst wieder dran, wenn sonst niemand mehr da ist
      const dran = g.dran || (g.dran = {}), los = a => (S.day - (dran[a.id] || -9) <= 2 ? 2 : 0) + zufall(S.day + '|' + a.name);
      for (const id in dran) if (S.day - dran[id] > 2) delete dran[id];
      for (const a of pool.map(a => [los(a), a]).sort((p, q) => p[0] - q[0]).slice(0, n).map(p => p[1])) {
        dran[a.id] = S.day;
        const sn = (S.res.schnaps || 0) >= 1; if (sn) { S.res.schnaps -= 1; Sim.addStat('gaudi.schnaps', 1); }
        give(a, { r: 'hocker', b: inn.id, sn }); names.push(a.name);
      }
      if (names.length) toast(`${names.length === 1 ? 'Der ' + names[0] + ' bleibt' : names.slice(0, 3).join(', ') + (names.length > 3 ? ' und andere bleiben' : ' bleiben')} nach Feierabend im Gasthaus hängen.`, 'warn');
    }
    // Feierabendmusik: am Tanzboden eingeschaltet – oder es sind bezahlte Musikanten da
    if (g.fest || danger(S) || isWinter(S) || S.weather.type === 'storm' || S.weather.type === 'rain') return;
    const tb = S.buildings.find(b => b.type === 'tanzboden' && Sim.usable(b) && b.musi), paid = g.leut.some(l => l.k === 'musi' && l.st !== 'geht');
    if (!paid && !(tb && S.agents.some(a => can(a) && talent(a) && dist2(a.x, a.z, tb.x, tb.z) < 70))) return;
    start('abend');
  }
  function setKater(v, id) {
    const S = st(), g = S.gaudi; v = clamp(+v || 0, 0, 1);
    for (const a of S.agents) if (id === undefined || a.id === id) { if (v > 0) g.kater[a.id] = v; else delete g.kater[a.id]; }
  }
  function stepMoral(dt, dh, S, g, night) {
    // Kater klingt über den Tag ab (nicht in der Festnacht)
    if (!night) for (const id in g.kater) { g.kater[id] -= dt / G.katerDauer; if (g.kater[id] <= 0) delete g.kater[id]; }
    if (g.gewohnt > 0) g.gewohnt = Math.max(0, g.gewohnt - G.gewohntAb * dt / BALANCE.dayLength);
    const want = clamp((g.gewohnt - G.gewohntFrei) / (G.gewohntVoll - G.gewohntFrei), 0, 1), was = g.schlendrian;
    g.schlendrian = want > was ? Math.min(want, was + dt * G.schlendrianTempo * 2) : Math.max(want, was - dt * G.schlendrianTempo);
    if (was < 0.3 && g.schlendrian >= 0.3 && !g.schl) { g.schl = true; toast('Auf der Alm reißt der Schlendrian ein: Die Leute erwarten Gaudi und bummeln bei der Arbeit. Ein paar Tage ohne Fest bringen sie wieder auf Trab.', 'warn'); Bus.emit('gaudi:schlendrian', true); }
    if (g.schl && g.schlendrian < 0.05) { g.schl = false; toast('Der Schlendrian ist verflogen – es wird wieder ordentlich gearbeitet.', 'good'); Bus.emit('gaudi:schlendrian', false); }
    // Wer Gaudi gewohnt ist, dem wird schneller fad: „Feiern“ sinkt rascher, und ohne Fest drückt es auf die Stimmung
    if (g.gewohnt > 0.5 && S.festBoost > 0) S.festBoost = Math.max(0, S.festBoost - dt * G.festSchwund * g.gewohnt);
    const f = faktor(S);
    // Festfreude: ein gelungenes Fest hebt die Zufriedenheit für ein paar Tage (und damit anteilig die Arbeitsleistung)
    if (g.freude > 0) { g.freude = Math.max(0, g.freude - dt * G.freude / (G.freudeTage * BALANCE.dayLength)); const sw = S.sat; S.sat = Math.min(100, S.sat + g.freude); S.workSpeed *= (0.7 + 0.5 * S.sat / 100) / (0.7 + 0.5 * sw / 100); }
    if (g.schlendrian > 0.01) { const m = g.schlendrian * G.schlendrianSat * (1 - Math.min(1, S.festBoost / 40)); if (m > 0) { const sw = S.sat; S.sat = Math.max(0, S.sat - m); S.workSpeed *= (0.7 + 0.5 * S.sat / 100) / (0.7 + 0.5 * sw / 100); } }
    if (f < 1) S.workSpeed *= f;   // anteilig: der Kern rechnet S.workSpeed in jedem Schritt neu
    if (g.tief === undefined || f < g.tief) g.tief = f;
    // Wehrleute mit Kater kommen langsamer zum Schuss/Schlag (Abklingzeit a.duty.cd aus 22_kampf.js läuft für sie langsamer ab)
    for (const id in g.kater) { const k = g.kater[id]; if (k < G.katerAb) continue; const a = Sim.getA(+id); if (a && a.duty && a.duty.k === 'wehr' && a.duty.cd > 0) a.duty.cd += dt * Math.min(0.6, k * 0.6); }
    for (const a of S.agents) if (a.duty && a.duty.k === 'kater') { a.duty.h -= dh; if (!(a.duty.h > 0)) { X.endDuty(a, 'wach'); a.plan = []; a.status = 'Hat einen Brummschädel'; } }
  }

  // ----------------------------- Ruf und Tourismus --------------------------
  function stepStufe(S, g) {
    if (!hasGaeste()) return;
    const rep = S.inn.rep, was = g.stufe; let n = was;
    while (n < G.stufen.length && rep >= G.stufen[n].ab) n++;
    while (n > 0 && rep < G.stufen[n - 1].ab - G.stufeZurueck) n--;
    if (n === was) return;
    g.stufe = n; const d = stufeDef(S);
    if (n > was) { Sim.addStat('gaudi.stufe', n - was); toast(`Die Alm ist jetzt „${d.name}“ (Ruf ${rep.toFixed(0)}): ${d.text}`, 'good'); }
    else toast(`Der Ruf der Alm hat gelitten – ${d ? `sie gilt nur noch als „${d.name}“` : 'im Tal spricht man kaum noch von ihr'}.`, 'warn');
    Bus.emit('ruf:stufe', n, d, was);
  }
  function milestone() { const S = st(), g = S.gaudi; return { stufe: g.stufe, def: stufeDef(S), next: G.stufen[g.stufe] || null, ruf: repOf(S) }; }
  if (Sim.gaeste && Sim.gaeste.mods) Sim.gaeste.mods.push(S => {
    const g = S.gaudi; if (!g) return 1;
    const f = g.fest || g.plan, today = f && f.art !== 'abend' && f.day === S.day && (f.phase === 'geplant' || f.phase === 'aufbau');
    return stufeVal(S, 'gaeste') * (today ? G.festZulauf : 1);
  });
  // Bessere Preise beim Händler ab der Stufe „Ausflugsziel“
  Bus.on('trader:spawn', t => {
    const S = st(), k = S && S.gaudi ? stufeVal(S, 'preise') : 1;
    if (t && t.prices && t.prices.schnaps === undefined) t.prices.schnaps = BALANCE.prices.schnaps;
    if (k > 1 && t && t.prices && !t.gd) { t.gd = k; for (const r in t.prices) t.prices[r] = Math.max(1, Math.round(t.prices[r] * k)); }
  });
  // Sommerfrischler: bleiben mehrere Nächte, zahlen gut, sind anspruchsvoll
  const stinkt = (S, inn) => S.buildings.some(b => b.prog >= 1 && (G.stallTypen.includes(b.type) || BUILDINGS[b.type].stink) && dist2(b.x, b.z, inn.x, inn.z) < G.frischler.stallDist);
  function stepFrischler(S, g) {
    const F = G.frischler, d = stufeDef(S);
    if (!hasGaeste() || !d || !d.frischler || !Sim.gaeste.enabled() || !F.season.includes(S.season) || S.clock < F.from || S.clock >= F.to) return;
    if (S.weather.type !== 'clear' && S.weather.type !== 'cloudy') return;
    if (Math.random() >= F.rate * 0.5 / ((F.to - F.from) * BALANCE.dayLength / 24)) return;   // Prüfung alle 0,5 s
    const inn = S.buildings.find(b => Sim.gaeste.open(b)); if (!inn || danger(S)) return;
    const n = Math.random() < 0.6 ? 2 : 1;
    if (Sim.gaeste.beds().free < n || S.guests.filter(q => q.stay).length + n > F.max) return;
    const l = Sim.gaeste.spawn(n, { stay: F.stay[0] + (Math.random() < 0.4 ? F.stay[1] - F.stay[0] : 0), rich: F.rich, goal: 'einkehr' });
    if (l.length && l[0].stay) { Sim.addStat('gaudi.frischler', l.length); if (!S.flags.gaudiFrischler) { S.flags.gaudiFrischler = true; toast('Sommerfrischler aus der Stadt quartieren sich im Berggasthaus ein. Sie bleiben ein paar Tage und zahlen gut – wollen aber Ruhe bei Nacht, gutes Essen und etwas Unterhaltung.', 'good'); } }
  }
  Bus.on('guest:morning', q => {
    const S = st(), g = S && S.gaudi; if (!g || !Sim.gaeste || !Sim.gaeste.mood) return;
    const F = G.frischler, inn = Sim.getB(q.bed) || Sim.getB(q.inn);
    if (S.t - g.laut < F.lautNah) Sim.gaeste.mood(q, F.laerm);          // Lärm bis spät in der letzten Nacht
    else if (S.t - g.musik < BALANCE.dayLength) Sim.gaeste.mood(q, F.musik); else Sim.gaeste.mood(q, F.fad);
    if (inn && stinkt(S, inn)) Sim.gaeste.mood(q, F.stall);
    if (!Sim.gaeste.dishes().some(k => (S.res[k] || 0) >= 1 && Sim.gaeste.serves(k))) Sim.gaeste.mood(q, F.ohneGericht);
  });
  // Wanderer, die über Nacht bleiben, freuen sich über Musik am Abend
  function cheerGuests(S, f) { if (!hasGaeste() || !f.mus) return; for (const q of S.guests) if (!q.gdFest && !q.cos && (q.state === 'rest' || q.state === 'eat') && !q.stay) { q.gdFest = f.id; Sim.gaeste.mood(q, 8); } }

  // -------------------------------- Brennerei ------------------------------
  X.ACTIONS.brennNimm = (a, s) => {
    const S = st(), B = G.brenn, keep = S.gaudi ? S.gaudi.keepSirup : B.keep;
    if (S.res.bretter < B.holz || (!s.beeren && S.res.sirup < B.sirup + keep)) { a.plan = [X.wait(2, S.res.bretter < B.holz ? 'Wartet auf Brennholz' : 'Wartet auf Holundersirup')]; a.carry = null; return; }
    S.res.bretter -= B.holz; Sim.addStat('burned.bretter', B.holz);
    if (!s.beeren) S.res.sirup -= B.sirup;
    a.carry = 'korb';
  };
  X.GEWITTER.brennerei = { drin: true };   // nur das Vogelbeerbrocken ruht
  X.PLANNERS.brennerei = (a, b) => {
    const S = st(), B = G.brenn, d = Sim.doorOf(b), keep = S.gaudi ? S.gaudi.keepSirup : B.keep, at = { busy: b.id, fx: b.x, fz: b.z, snd: 'stir' };
    const idle = s => dist2(a.x, a.z, d[0], d[1]) > 2.5 ? [X.go(d[0], d[1], 'Geht zur Brennerei')] : [X.wait(3, s)];
    if (S.res.bretter < B.holz) return idle('Wartet auf Brennholz für die Blase');
    if (S.res.sirup >= B.sirup + keep) {
      const dep = Sim.depot(b.x, b.z), dd = dep && dep.id !== b.host ? Sim.doorOf(dep) : d;
      return [X.go(dd[0], dd[1], 'Holt Sirup und Brennholz'), X.act('brennNimm'), X.go(d[0], d[1], 'Trägt die Maische zur Brennblase'),
        X.anim('work', B.time, 'Brennt Schnaps', at), X.act('deliver', { res: 'schnaps', n: B.n })];
    }
    // Herbst: Vogelbeeren vom nächsten Baum – brennt länger, braucht aber keinen Sirup
    if (S.seasons && S.season === 'herbst' && !X.gewitter()) {
      const i = X.treesNear(b.x, b.z, 45)[0];
      if (i !== undefined) { const t = World.trees[i]; return [X.go(t.x + 1.2, t.z + 0.6, 'Geht Vogelbeeren brocken'), X.anim('gather', B.beeren, 'Brockt Vogelbeeren', { fx: t.x, fz: t.z, snd: 'rustle', draussen: 1 }), X.act('brennNimm', { beeren: true }),
        X.go(d[0], d[1], 'Trägt die Vogelbeeren zur Brennblase'), X.anim('work', B.beerenZeit, 'Brennt Vogelbeerschnaps', at), X.act('deliver', { res: 'schnaps', n: B.n })]; }
    }
    return idle(keep ? `Wartet auf Holundersirup (${keep} bleiben im Vorrat)` : 'Wartet auf Holundersirup');
  };

  // --------------------------------- Zustand -------------------------------
  const fresh = S => ({ clock: S.clock, plan: null, fest: null, leut: [], kater: {}, gewohnt: 0, schlendrian: 0, freude: 0, stufe: 0, best: 0, last: null, night: false, hired: null, laut: -1e9, musik: -1e9, seq: 0, keepSirup: G.brenn.keep });
  Sim.hooks.newGame.push(S => { S.gaudi = fresh(S); tick = 0; });
  Sim.hooks.migrate.push(S => {
    const f = fresh(S); if (!S.gaudi || typeof S.gaudi !== 'object') { S.gaudi = f; S.gaudi.night = false; }
    for (const k in f) if (S.gaudi[k] === undefined) S.gaudi[k] = f[k];
    const g = S.gaudi;
    if (!Array.isArray(g.leut)) g.leut = [];
    if (!g.kater || typeof g.kater !== 'object') g.kater = {};
    if (g.fest && (!FESTE[g.fest.art] || !S.buildings.some(b => b.id === g.fest.b))) g.fest = null;
    if (g.plan && !FESTE[g.plan.art]) g.plan = null;
    if (S.trader && S.trader.prices && S.trader.prices.schnaps === undefined) S.trader.prices.schnaps = BALANCE.prices.schnaps;
    for (const a of S.agents) if (a.duty && a.duty.k === 'fest' && a.duty.r !== 'hocker' && !g.fest) { a.duty = null; a.plan = []; a.asleep = false; }
    tick = 0;
  });
  Sim.hooks.endless.push(S => { if (S.gaudi) S.gaudi.night = X.isNight(); });
  // Der Tanzboden braucht halbwegs ebenen Grund (offene Anlagen dürften sonst am Steilhang stehen)
  Sim.hooks.canPlace.push((type, x, z, rot, r) => {
    if (type !== 'tanzboden') return;
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i <= 3; i++) for (let j = 0; j <= 3; j++) { const px = lerp(r.x0, r.x1, i / 3), pz = lerp(r.z0, r.z1, j / 3); if (!Terrain.inPlay(px, pz)) return; const h = Terrain.h(px, pz); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > 2.4) return 'Der Tanzboden braucht ebenen Grund';
  });
  Sim.hooks.demolish.push(b => {
    const S = st(), g = S.gaudi; if (!g) return;
    if (g.fest && g.fest.b === b.id) {
      const f = g.fest;
      if (f.phase === 'fest') { end(S, 'abgebrochen', 'abriss'); toast('Mitten im Fest ist der Festplatz weg – die Leute gehen kopfschüttelnd heim.', 'warn'); rufDelta(S, -2); }
      else { freeAll(S, 'abriss'); if (f.phase === 'aufbau') { sendHome(S, false); Bus.emit('fest:cancel', f, 'abriss'); } }
      g.fest = null;
    }
    if (g.hired && g.hired.b === b.id) g.hired = null;
    for (const a of S.agents) if (a.duty && a.duty.k === 'fest' && a.duty.r === 'hocker' && a.duty.b === b.id) { X.endDuty(a, 'abriss'); a.plan = []; }
  });
  // Sturmläuten: Wer feiert oder seinen Rausch ausschläft, wird wach und halbwegs nüchtern – und tritt mit an
  Bus.on('kampf:alarm', on => {
    const S = st(), g = S && S.gaudi; if (!on || !g) return;
    const list = S.agents.filter(a => a.duty && (a.duty.k === 'kater' || a.duty.k === 'fest'));
    if (g.fest && g.fest.phase === 'fest') end(S, 'abgebrochen', 'ueberfall');
    for (const a of list) { if (a.duty && (a.duty.k === 'kater' || a.duty.k === 'fest')) { X.endDuty(a, 'alarm'); a.plan = []; } if (!a.duty && Sim.kampf) Sim.kampf.muster(a.id); }
    for (const id in g.kater) g.kater[id] *= 0.6;
  });

  let tick = 0;
  Sim.hooks.update.push((dt, S) => {
    const g = S.gaudi; if (!g || S.mode === 'menu') return;
    let dh = S.frozenClock ? 0 : S.clock - g.clock; if (dh < 0) dh += 24; if (dh > 0.5) dh = 0; g.clock = S.clock;
    const night = X.isNight();
    if (g.leut.length) stepLeut(dt, S, g);
    const f = g.fest;
    if (f && f.phase === 'fest') {
      f.h += dh; f.acc.t += dt;
      f.acc.mus += dt * bandScore(band());
      const w = S.weather.type; f.acc.wet += dt * (w === 'clear' ? 1 : w === 'cloudy' ? 0.85 : w === 'brewing' ? 0.4 : 0); if (w === 'rain' || w === 'storm') f.acc.rain += dt;
      for (const a of S.agents) if (a.duty && a.duty.k === 'fest' && (a.duty.r === 'gast' || a.duty.r === 'musi')) { a.duty.h += dh; if (night) a.duty.late += dh; }
      S.festBoost = Math.max(S.festBoost, Math.min(FESTE[f.art].boost * 0.6 * klein(S, f.vk) / (1 + G.abnutz * f.gew), 30 * f.h));   // schon während des Fests hebt sich die Stimmung
    }
    for (const a of S.agents) if (a.duty && a.duty.k === 'fest' && a.duty.r === 'hocker') a.duty.h += dh;
    stepMoral(dt, dh, S, g, night);
    tick -= dt; if (tick > 0) return; tick = 0.5;
    // Übergänge Tag ↔ Nacht
    if (night !== g.night) { g.night = night; if (night && S.clock >= 12) evening(S, g); else if (!night) morning(S, g); }
    for (const id in g.kater) if (!Sim.getA(+id)) delete g.kater[id];
    // angesetztes Fest: Aufbau beginnt
    const p = g.plan;
    if (p && !g.fest) {
      const def = FESTE[p.art];
      if (S.day > p.day) { g.plan = null; refund(S, p); Bus.emit('fest:cancel', p, 'verpasst'); toast(`${def.name}: Der Tag ist verstrichen – das Fest fällt aus.`, 'warn'); }
      else if (S.day === p.day && S.clock >= p.von - def.aufbau) aufbau(S, g);
    } else if (p && g.fest && g.fest.phase === 'abbau' && S.day === p.day && S.clock >= p.von - FESTE[p.art].aufbau) { freeAll(S, 'neu'); g.fest = null; }
    const cur = g.fest;
    if (cur) {
      const def = FESTE[cur.art];
      if (!Sim.getB(cur.b) || !Sim.usable(Sim.getB(cur.b))) { if (cur.phase === 'fest') { end(S, 'abgebrochen', 'abriss'); toast('Der Festplatz ist nicht mehr zu gebrauchen – das Fest ist aus.', 'warn'); } freeAll(S, 'abriss'); sendHome(S, false); g.fest = null; }
      else if (cur.phase === 'aufbau') {
        const d = danger(S);
        if (d) { if (!verschieben(S, cur, d)) { cancel('gefahr'); toast(`Das Fest fällt aus: ${d}`, 'warn'); } }
        else if (S.clock >= cur.von || S.day > cur.day) begin(S, g, cur);
      } else if (cur.phase === 'fest') {
        const d = danger(S), w = S.weather.type;
        if (d && cur.h < G.verschH && verschieben(S, cur, d)) { /* in der ersten Stunde: verschoben statt abgebrochen */ }
        else if (d) { end(S, 'abgebrochen', dangerArt(S)); if (!def.intern) toast(`Das Fest ist jäh zu Ende: ${d}`, 'warn'); }
        else if (w === 'storm' && outdoor(cur)) end(S, 'verregnet', 'gewitter');
        else if (cur.h >= cur.dauer) end(S, '', '');
        else {
          join(S, cur); cheerGuests(S, cur);
          const on = band().length > 0;
          if (on !== !!cur.mus) { cur.mus = on; if (on) Bus.emit('musik:on', band(), cur); else Bus.emit('musik:off'); }
          if (on) { g.musik = S.t; if (S.clock >= G.frischler.lautAb || S.clock < 5) g.laut = S.t; }
        }
      } else if (cur.phase === 'abbau') {
        // Abbau am Morgen danach: ein paar Leute räumen auf
        if (!night) {
          cur.abT = (cur.abT || 0) + 0.5;
          if (!cur.abOn) { cur.abOn = true; let n = 0; for (const a of S.agents.filter(can).sort((p, q) => (g.kater[p.id] || 0) - (g.kater[q.id] || 0))) { if (n >= def.helfer) break; give(a, { r: 'abbau', s: n++ }); } Bus.emit('fest:abbau', cur); }
          if ((cur.bau || 0) >= def.helfer * 2 || cur.abT > 75) { freeAll(S, 'fertig', 'abbau'); g.fest = null; }
        }
      }
    }
    // bezahlte Musikanten ohne Fest: gehen spät am Abend wieder
    if (!g.fest && g.leut.length && (S.clock >= 23.5 || S.clock < 6 && night || S.weather.type === 'storm')) { sendHome(S, S.weather.type === 'storm'); g.hired = null; }
    if (g.hired && !Sim.getB(g.hired.b)) g.hired = null;
    stepStufe(S, g);
    if (S.guests) stepFrischler(S, g);
  });

  Sim.gaudi = {
    plan, block, preview, cancel: () => cancel('abgesagt'), start, finish, venue, outlook, spot, band, talent, hire, hireCost, hireBlock, milestone, moral, setKater,
    fest: () => { const g = GD(); return !g ? null : g.fest && g.fest.phase !== 'abbau' ? g.fest : g.plan || g.fest; },
    kater: id => { const S = st(); return id === undefined ? meanKater(S) : S.gaudi.kater[id] || 0; },
    setGewohnt(v) { GD().gewohnt = clamp(+v || 0, 0, G.gewohntMax); },
    resetMoral() { GD().tief = faktor(st()); },
    musicians() { const S = st(); return { talente: residents(S).filter(talent).map(a => ({ id: a.id, name: a.name, inst: talent(a) })), tal: S.gaudi.leut.filter(l => l.k === 'musi'), spielen: band(), on: !!(S.gaudi.fest && S.gaudi.fest.mus) }; },
    setEvening(id, on) { const b = Sim.getB(id); if (!b || b.type !== 'tanzboden') return false; b.musi = !!on; return true; },
    setKeepSirup(n) { GD().keepSirup = clamp(Math.round(n), 0, 20); },
    leut: () => GD().leut,
    stats() { const g = GD(); return { feste: Sim.stat('gaudi.feste'), gelungen: Sim.stat('gaudi.gelungen'), best: g.best || 0, last: g.last, einnahmen: Sim.stat('earned.fest'), gaeste: Sim.stat('gaudi.gaeste'), schnaps: Sim.stat('produced.schnaps') }; },
    nameOf: f => nameOf(st(), f), bandScore,
  };
})();
