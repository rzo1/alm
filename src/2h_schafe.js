// ---------------------------------------------------------------------------
// SCHAFE (Logik): Schäferei mit frei weidender Herde, Wolle und Loden, Hirtenhund, Bergführer und der Schaftrieb
// über den Pass bzw. ins Tal. Kein DOM, kein three.js – die Darstellung liegt in 6j_schafe_view.js.
//
// Alles funktioniert auf der gewöhnlichen Alm (Schafe als weiteres Vieh, Trieb ins Tal über den Saumpfad). Das Hochgebirge
// (05_terrain.js / 2g_hochgebirge.js eines anderen Moduls) wird nur defensiv abgefragt: Terrain.map.land, Terrain.ice(x, z),
// Terrain.pass, Terrain.route('pass'), Sim.berg.danger(x, z) / passOpen(), Bus 'berg:wettersturz'.
//
// Öffentliche API  Sim.schafe
//   flock(id?)              Herde einer Schäferei: { id, n, adults, lambs, out, pen, strays, ready (schurreif), cap, mode, why, dog, shepherd, x, z }
//                           – ohne id: Liste aller Herden. mode: 'graze' | 'home' | 'pen' | 'out'
//   buy(schaefereiId, n)    n Schafe kaufen (BALANCE.schafe.price je Tier); sie steigen als Trupp den Saumpfad herauf → gekaufte Anzahl
//   buyBlock(id, n)         warum gerade kein Kauf möglich ist ('' = möglich)
//   sell(id, n)             n ausgewachsene Schafe dem wartenden Händler verkaufen → Anzahl · slaughter(id, n) → Anzahl (Fleisch bzw. Proviant)
//   shear(id?)              Schur sofort (Missionen, Tests): alle schurreifen Tiere (einer oder aller Herden) → Wolle
//   shearSeason()           darf gerade geschoren werden? (läuft das Jahr: Frühsommer und Herbst; sonst immer)
//   keep(id, an)            Herde im Pferch halten / wieder ausweiden lassen
//   dog(id)                 Hund (über seine Id oder die seiner Schäferei) oder null · dogs() alle
//   buyDog(schaefereiId)    Hirtenhund kaufen (einer je Schäferei) → Hund | null · dogBlock(id) Hinderungsgrund
//   dogMode(id, 'herde' | 'hof')   Befehl an den Hund
//   guide()                 der Bergführer (Bewohner) oder null · setGuide(bewohnerId | null) → bool · guideBlock(id)
//   tour()                  laufende Führung/Bergung ({ st: 'sammeln' (holt seine Gäste am Gasthaus ab; sie warten dort auf ihn) | 'auf' (gemeinsamer
//                           Anmarsch zum Einstieg: er voraus, die Gäste in kurzem Abstand dahinter) | 'seil' (seilt am Einstieg an, wartet auf Nachzügler) |
//                           'oben' (Seilschaft am Berg: Aufstieg, Gipfel, Abstieg) | 'bergung' (s: 1 = versorgt den Verstiegenen, 2 = bringt ihn
//                           am Seil herunter), … }) oder null. Der Führer geht seinen Gästen voraus zum Einstieg des Gipfelanstiegs, seilt sie
//                           dort an (Sim.gaeste.seilschaft) und geht dann sichtbar vor ihnen über den Steig – hinauf wie hinunter eine Seillänge
//                           über dem ersten Gast (im Abstieg sichert er von oben). Bis zu BALANCE.schafe.guide.max Gäste an einem Seil.
//                           Nach der Tour geht er hinter seinen Gästen zurück zum Gasthaus (S.schafe.hz; tour() ist dann wieder null).
//                           Ungeführte gehen einzeln. Hund: dog:alarm kommt je Gefahr (Art und Trupp) einmal, nicht wiederholt (d.am).
//   accident(gastId?)       ein Wanderer am Berg versteigt sich (Missionen, Tests) → Gast | null · lostGuests() Verstiegene
//   trieb.plan(opt)         Trieb durchrechnen, ohne ihn zu beginnen → { ok, why, von, ziel, zweck, n, len, dauer (Sek.), stunden, crew, hund, fuehrer,
//                           preis, erloes, risiko: 'gering' | 'mittel' | 'hoch', warn: [Hinweise] }
//                           opt: { von: schaefereiId, ziel: 'pass' | 'tal', zweck: 'verkauf' | 'weide' (Sommerweide jenseits des Passes) |
//                                  'winter' (Winterquartier im Tal) | 'holen' (Herde von drüben/unten zurückholen, mit kauf: n zusätzlich kaufen),
//                                  n (Zahl der Tiere, Vorgabe alle), helfer (0…2 freie Bewohner), hund, fuehrer (false = bleiben daheim) }
//   trieb.start(opt)        Trieb beginnen → Trieb | null · trieb.abort() umkehren → bool · trieb.status() → null | { phase, frac, n, lost, eta,
//                           decision (offene Entscheidung), secured, … } · trieb.decide('umkehr' | 'warten' | 'weiter') bei Wettersturz
//   away()                  Herden auf der Sommerweide / im Winterquartier [{ f, n, wo: 'pass' | 'tal', zweck, day }]
//   secured(x, z)           für das Bergmodul: Ist an dieser Stelle jemand am Steig gesichert (Trieb mit Führer oder Hund, Führung)?
//   rescueFactor()          Faktor auf die Dauer einer Bergung (Hund und Bergführer verkürzen sie)
//   janker()                { n (Bewohner mit Lodenjanker), pop, on } · setJanker(an) Ausgabe von Lodenjankern schalten
//   add(n, opt)             Schafe ohne Kosten einsetzen (opt: { f: schaefereiId, x, z, wool: 0…1, lamb: true }) → Schafe
//   lose(n, grund, opt)     n Schafe gehen verloren (opt: { f }) → Anzahl · lambs(id?) Lämmer setzen (wie im Frühjahr) → Anzahl
//   scatter(id, n, weit)    n Tiere versprengen (Streuner) · wettersturz(sek) den eigenen Unwetterzähler setzen (ohne Bergmodul)
//
// Bus-Ereignisse
//   sheep:add (schaf) · sheep:lost (schaf, grund: 'wolf' | 'dieb' | 'verlaufen' | 'spalte' | 'stein' | 'wetter' | 'hunger' | 'seuche' | 'abriss' | …)
//   sheep:stray (schaf) · sheep:back (schaf, durch: 'hund' | 'schaefer') · sheep:bleat (schaf) · shorn (schaf, wolle, bewohner) · lambs (schäferei, n)
//   dog:add (hund) · dog:alarm (hund, art, feind) · dog:bite (hund, feind) · dog:hurt (hund) · dog:bark (hund) · shepherd:whistle (bewohner)
//   trieb:start (trieb) · trieb:progress (trieb, anteil 0…1) · trieb:arrive (trieb) · trieb:decide (trieb) · trieb:loss (trieb, grund, schaf)
//   trieb:end (ergebnis: { ok, abbruch, ziel, zweck, n0, n, sold, lost, why: { grund: n }, taler, hund, fuehrer, dauer })
//   guide:set (bewohner | null) · guide:tour (gäste, taler) · guide:accident (gast) · guide:rescue (gast, bewohner) · janker (bewohner)
//
// Zustand (alles JSON)
//   S.sheep = [{ id, f (Schäferei), c (Trupp/Trieb, dem es folgt; 0 = Herde), x, z, hd, st: 'g' (bei der Herde) | 's' (Streuner) | 'd' (von einem
//                Dieb getrieben), in (steht im Pferch), mv (0 steht/grast, 1 geht, 2 läuft), t, ox, oz, w (Wolle 0…1), lamb (Sek. bis ausgewachsen), hue }]
//   S.dogs  = [{ id, name, f, x, z, hd, anim, hp (0…1), mode: 'herde' | 'hof', st: 'idle' | 'fetch' | 'fight' | 'rest', tr (Trieb), status }]
//   S.schafe = { guide (Bewohner-Id), tour, trieb, away: [], last (Ergebnis des letzten Triebs), cars: [ankommende Trupps], sturz (Sek. Unwetter),
//                alarm (Sek.), lostG: [verstiegene Gäste], janker (Schalter), heat (Bruchteil gesparter Bretter), burned, heatT }
//   Schäferei: b.fl = { m, x, z, hd, path, pi, t, sT, hu, why }, b.keep · Webstube: b.loom = { by } · Bewohner: a.loden (trägt einen Janker),
//   a.roped (am Seil des Führers), a.duty = { k: 'fuehrer' } (Bergführer) bzw. { k: 'trieb' } (zieht mit der Herde)
//   Gäste (S.guests): g.gf (Id der Führung), g.gs (war am Seil – nur dann wird gezahlt), g.pd (bezahlt bzw. geborgen), g.aw (war am Berg),
//   g.tk (einer Führung zugeteilt), g.vs (1 = verstiegen, 2 = geborgen, 3 = allein heruntergekommen)
//   Statistik (Sim.stat): produced.wolle, produced.loden, schafe.geschoren, schafe.lost, schafe.lost.<grund>, schafe.laemmer, schafe.gekauft,
//     sold.schafe, schafe.trieb (gelungene Triebe), schafe.triebClean (ohne Verluste), schafe.triebLost, earned.trieb, schafe.gefuehrt (Wanderer),
//     earned.fuehrer, schafe.gerettet, schafe.verstiegen, schafe.janker, schafe.holz (gesparte Bretter), schafe.hundAlarm, schafe.hundBiss, schafe.max
// ---------------------------------------------------------------------------
RES.wolle = { name: 'Wolle', group: 'rohstoff', use: 'Wird in der Spinn- und Webstube zu Loden.', from: 'Schur der Schafe im Frühsommer und im Herbst (Schäferei).' };
RES.loden = { name: 'Loden', group: 'handel', use: 'Wertvolle, haltbare Handelsware – und ein Janker je Bewohner hält warm.', from: 'Spinn- und Webstube.' };
RES_ORDER.push('wolle', 'loden');
Object.assign(BALANCE.prices, { wolle: 3, loden: 18 });
NAMES.hund = ['Bello', 'Hasso', 'Greif', 'Wolferl', 'Bärli', 'Rex', 'Tasso', 'Strolch', 'Luxl', 'Senta', 'Flocki', 'Zamperl'];

BALANCE.schafe = {
  price: 10, sell: 6, meat: 2,           // Kauf je Schaf, Erlös beim Händler, Fleisch/Proviant beim Schlachten
  cap: 30,                               // Plätze je Schäferei
  range: 46, spread: 7, spreadDog: 4.5,  // Weidegang im Umkreis; so weit streut die Herde (mit Hund enger)
  speed: 1.2, run: 3.2, moveEvery: [35, 70],
  maxSlope: 0.85,                        // Schafe weiden auch im Steilen (Kühe brauchen eine ebene, eingezäunte Weide)
  woolTime: 5040, woolPerShear: 4, shearTime: 4, shearBatch: 3,   // Wolle wächst in sieben Tagen nach (reicht für zwei Schuren im Jahr); je Schur vier Bündel
  lambShare: 0.4, lambGrow: 1440,        // Lämmer je Mutterschaf im Frühjahr; nach zwei Tagen ausgewachsen
  hayPerDay: 0.4, starveDays: 1.5,       // Heu je Schaf und Wintertag (eine Kuh braucht BALANCE.jahr.hayPerCowDay); ohne Heu verendet in einer Herde von fünf Tieren alle anderthalb Tage eines (größere Herden entsprechend schneller)
  strayEvery: 170, strayDog: 0.25, strayLost: 620, strayNear: [16, 28], strayFar: [28, 55],
  wolfSnap: 3, wolfBite: 0.45, wolfPanic: 16, guard: 5,
  thiefGrab: 8, thiefMax: 3,
  plague: 0.12,                          // Anteil der Herde, den eine Viehseuche kostet
  weave: { wolle: 2, time: 18 },         // Webstube: zwei Bündel Wolle → ein Ballen Loden
  janker: { heat: 0.3, warm: 0.5 },      // mit Lodenjankern: Abschlag aufs Brennholz, und wer friert, friert nur halb
  dog: { price: 20, speed: 6.5, sense: 55, fight: 28, dmg: 8, cd: 1.1, hurt: 0.06, low: 0.3, fit: 0.7, heal: 1 / 220, guard: 12, drive: 1.35, calm: 30 },
  // sammeln = so lange wartet der Führer am Einstieg auf Nachzügler (s), max = Gäste an einem Seil, irr = ein Einzelgänger verläuft sich nach
  // diesem Anteil des Anstiegs
  guide: { fee: 8, rep: 1.5, mood: 12, accident: 0.12, lost: 220, rescue: 60, repLoss: 5, wait: 180, sammeln: 30, max: 4, irr: 0.35,
    // Sammeln am Gasthaus: treff = so lange wartet der Führer dort mindestens (s), treffMax = so lange
    // warten die Gäste höchstens auf ihn, vor/hinter = sein Abstand vor der Gruppe im Anmarsch bzw. hinter ihr auf dem Heimweg (m), nah = nur in
    // diesem Umkreis geht er im Gleichschritt mit (sonst seinen eigenen Weg), eile = Faktor aufs Tempo der Gäste, mit dem er aufschließt
    // seilZeit = so lange dauert das Anseilen am Einstieg mindestens (s)
    // gruppe = so lange wartet er auf Tischnachbarn derselben Gruppe, die noch essen (s; die Zeit beginnt mit jedem, der dazukommt, neu)
    treff: 4, treffMax: 100, seilZeit: 3, gruppe: 75, vor: 2.4, hinter: 2.2, nah: 16, eile: 1.6 },
  trieb: {
    speed: 1.25, dog: 1.25, guide: 1.12, helper: 0.05, empty: 1.5, bad: 0.6, night: 0.7,   // Tempo (m/s) und Faktoren
    gather: 25, deal: 20, tal: 110, decide: 25,                                            // Sekunden: Sammeln, Übergabe am Pass, Markt im Tal, Bedenkzeit
    passPrice: 13, talPrice: 9, buyPrice: 7, winterFee: 1, weideLambs: 0.2,               // Taler je Schaf jenseits des Jochs / am Markt im Tal
    crev: 0.05, crevOff: 1, rock: 0.02, storm: 0.035, stray: 0.004, wolf: 0.3,             // Verluste je Sekunde (× Gefahr der Stelle) bzw. Chance je Trieb
    secure: 0.08, whiteout: 3, shelter: 45, frost: 6, frostEvery: 10, rockHurt: 18,
  },
};
BUILDINGS.schaeferei = { name: 'Schäferei', size: [11, 9], h: 4.6, cost: { bretter: 10 }, buildTime: 10, worker: 'Schäfer', look: 'hirte', maxWorkers: 2, cat: 'vieh', sheep: BALANCE.schafe.cap,
  desc: 'Schäferhütte mit Pferch. Die Herde weidet frei auf den Bergwiesen ringsum – auch im Steilen, ganz ohne Zaun. Der Schäfer hütet, schert im Frühsommer und im Herbst und führt den Trieb an.' };
BUILDINGS.webstube = { name: 'Spinn- und Webstube', size: [7, 6], h: 5.2, cost: { bretter: 12 }, buildTime: 10, worker: 'Weberin', look: 'knecht', maxWorkers: 2, cat: 'handwerk', annexOf: ['almhaus', 'almhuette'],
  desc: 'Am Spinnrad und am Webstuhl wird aus Wolle dichter Loden – haltbar, beim Händler begehrt und als Janker ein Schutz gegen die Kälte.' };
BUILDINGS.unterstand = { name: 'Unterstand', size: [5, 4], h: 2.8, cost: { bretter: 4 }, buildTime: 5, small: true, cat: 'vieh',
  desc: 'Ein offenes Schutzdach am Steig. Zieht beim Trieb ein Wettersturz auf, warten Hirten und Herde hier ohne Verluste ab.' };
BUILD_ORDER.push('schaeferei', 'webstube', 'unterstand');

(() => {
  const X = Sim.X, Z = BALANCE.schafe, ZT = Z.trieb, ZD = Z.dog, ZG = Z.guide, DEF = BUILDINGS.schaeferei;
  const st = () => Sim.S;
  const warn = (text, kind) => { if (st().mode !== 'menu') Bus.emit('toast', text, kind); };
  const isFold = b => !!b && b.type === 'schaeferei';
  const folds = () => st().buildings.filter(b => b.type === 'schaeferei' && b.prog >= 1);
  const diff = () => Sim.diff('schafe');
  const ice = (x, z) => (Terrain.ice ? Terrain.ice(x, z) || 0 : 0);
  const highland = () => !!Terrain.map && Terrain.map.land === 'hochgebirge';
  const winter = S => !!S.seasons && S.season === 'winter';
  const stormy = S => S.weather.type === 'storm' || S.weather.type === 'brewing';
  const bad = S => S.schafe.sturz > 0 || S.weather.type === 'storm';
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // Pferch: rechte Hälfte des Grundrisses (Gebäudekoordinaten), Gatter vorn
  const PEN = { x: 2.3, z: -0.2, hw: 2.5, hd: 3.3, gx: 2.3, gz: DEF.size[1] / 2 + 1.6 };
  const gate = b => Sim.localToWorld(b, PEN.gx, PEN.gz);
  const penMid = b => Sim.localToWorld(b, PEN.x, PEN.z);

  // ------------------------------- Herde -----------------------------------
  // Tränke und Heuraufe im Pferch (am Modell gemessen, 6j_schafe_view.js): Die Schafe stehen daneben und laufen darum herum
  const TROG = [X.rectO([0.05, 0.55, 0.95, 2.25]), X.rectO([4.05, 4.65, -2.65, -0.75])], imPferch = q => Math.abs(q[0] - PEN.x) <= PEN.hw + 0.05 && Math.abs(q[1] - PEN.z) <= PEN.hd + 0.05;
  // Hürden des Pferchs (Maße wie im Modell) und das ganze Haus samt Pferch: Die Schafe kommen nur durchs Gatter hinein und hinaus und gehen sonst außen herum
  const HURDE = { x0: PEN.x - PEN.hw - 0.3, x1: PEN.x + PEN.hw + 0.3, z0: PEN.z - PEN.hd - 0.3, z1: PEN.z + PEN.hd + 0.3 }, HOF = { x0: -DEF.size[0] / 2, x1: DEF.size[0] / 2, z0: -DEF.size[1] / 2, z1: DEF.size[1] / 2 };
  const imRechteck = (r, p) => p[0] > r.x0 && p[0] < r.x1 && p[1] > r.z0 && p[1] < r.z1;
  const HOF_R = Math.hypot(DEF.size[0], DEF.size[1]) / 2 + 2, GASSE = 0.6;   // GASSE: halbe Breite, in der ein Schaf durchs Gatter passt
  // Ein Platz im Haus (die Herde steht dicht am Pferch) rückt vor das Haus; null = der Platz ist gut
  function vorsHaus(tx, tz) {
    for (const b of folds()) {
      if (dist2(tx, tz, b.x, b.z) > HOF_R) continue;
      const Q = X.toLocal(b, tx, tz); if (!imRechteck(HOF, Q) || imRechteck(HURDE, Q)) continue;
      return Sim.localToWorld(b, Q[0], Q[1] > -2 ? HOF.z1 + 0.8 : HOF.z0 - 0.8);
    }
    return null;
  }
  // Nächster Punkt auf dem Weg von (x, z) nach (tx, tz), wenn die gerade Linie durch Hürden oder Haus führte; null = der Weg ist frei
  function umPferch(s, tx, tz) {
    for (const b of folds()) {
      const dx = tx - s.x, dz = tz - s.z, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((b.x - s.x) * dx + (b.z - s.z) * dz) / l2)) : 0;
      if (dist2(s.x + dx * t, s.z + dz * t, b.x, b.z) > HOF_R) continue;
      const P = X.toLocal(b, s.x, s.z), Q = X.toLocal(b, tx, tz), iP = imRechteck(HURDE, P), iQ = imRechteck(HURDE, Q), gx = PEN.gx + clamp(s.ox, -1, 1) * 0.4;
      if (iP && iQ) continue;
      const gasse = Math.abs(P[0] - PEN.gx) <= GASSE, vorn = HOF.z1 + 0.8; let W = null;
      if (iP) W = gasse ? [P[0], vorn] : [gx, HURDE.z1 - 0.5];                                   // hinaus: erst vors Gatter, dann gerade durch
      else if (iQ && gasse && P[1] >= HURDE.z1 && P[1] < vorn + 0.6) W = [P[0], HURDE.z1 - 0.6];     // hinein, steht schon vor dem Gatter
      else if (imRechteck(HOF, P)) W = P[1] >= HURDE.z1 ? [P[0], vorn] : P[0] > HURDE.x1 - 0.1 ? [HOF.x1 + 0.6, P[1]] : P[0] < 0 ? [HOF.x0 - 0.6, P[1]] : [P[0], HOF.z0 - 0.6];   // am Haus: erst weg davon
      else { const Z1 = iQ ? [gx, vorn] : Q; W = X.aussenrum(HOF, P, Z1).find(e => Math.hypot(e[0] - P[0], e[1] - P[1]) > 0.25) || (iQ ? Z1 : null); }
      if (W) return Sim.localToWorld(b, W[0], W[1]);
    }
    return null;
  }
  const flk = b => b.fl || (b.fl = (() => { const p = penMid(b); return { m: 'pen', x: p[0], z: p[1], hd: 0, path: null, pi: 0, t: 0, sT: Z.strayEvery, hu: 0, why: '' }; })());
  const sheepOf = id => st().sheep.filter(s => s.f === id);
  const herdOf = id => st().sheep.filter(s => s.f === id && !s.c);
  const dogOf = id => st().dogs.find(d => d.f === id) || null;
  const dogFit = d => !!d && d.st !== 'rest' && d.hp >= ZD.low;
  const getDog = id => st().dogs.find(d => d.id === id) || dogOf(id);
  const onTrieb = a => { const T = st().schafe.trieb; return !!T && T.crew.includes(a.id); };
  const shepherd = b => Sim.crewOf(b).find(a => !a.arriving && !onTrieb(a) && !(a.sick > 0) && !(a.hp < 0.5)) || null;
  const room = b => DEF.sheep - sheepOf(b.id).length - st().schafe.away.filter(o => o.f === b.id).reduce((s, o) => s + o.n, 0);
  const reroll = s => { const a = Math.random() * TAU, r = Math.sqrt(Math.random()); s.ox = Math.sin(a) * r; s.oz = Math.cos(a) * r; };

  function newSheep(b, x, z, o = {}) {
    const S = st(), s = { id: S.nextId++, f: b ? b.id : 0, c: o.c || 0, x, z, hd: Math.random() * TAU, st: 'g', in: false, mv: 0, t: Math.random() * 8, ox: 0, oz: 0,
      w: o.wool === undefined ? Math.random() * 0.6 : o.wool, lamb: o.lamb ? Z.lambGrow : 0, hue: Math.floor(Math.random() * 4) };
    reroll(s); S.sheep.push(s); Bus.emit('sheep:add', s);
    if (S.sheep.length > Sim.stat('schafe.max')) S.stats['schafe.max'] = S.sheep.length;
    return s;
  }
  function removeSheep(s, why, quiet) {
    const S = st(), i = S.sheep.indexOf(s); if (i < 0) return false;
    S.sheep.splice(i, 1);
    if (!quiet) { Sim.addStat('schafe.lost', 1); Sim.addStat('schafe.lost.' + why, 1); Bus.emit('sheep:lost', s, why); }
    return true;
  }
  function add(n, opt = {}) {
    const S = st(), b = (opt.f && Sim.getB(opt.f)) || folds()[0] || null, out = [];
    for (let i = 0; i < n; i++) {
      const fl = b && flk(b), cx = opt.x !== undefined ? opt.x : fl ? fl.x : 0, cz = opt.z !== undefined ? opt.z : fl ? fl.z : 0;
      out.push(newSheep(b, cx + Math.random() * 3 - 1.5, cz + Math.random() * 3 - 1.5, opt));
    }
    return out;
  }
  function lose(n, why, opt = {}) {
    const pool = st().sheep.filter(s => !opt.f || s.f === opt.f); let k = 0;
    while (k < n && pool.length) { const s = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; if (removeSheep(s, why || 'weg')) k++; }
    return k;
  }
  // Kauf: Die Tiere kommen als Trupp den Saumpfad herauf und schließen sich am Pferch der Herde an
  function buyBlock(id, n = 1) {
    const S = st(), b = Sim.getB(id);
    if (!isFold(b) || !X.done(b)) return 'Die Schäferei ist noch nicht fertig.';
    if (winter(S)) return 'Im Winter ist der Saumpfad verschneit – jetzt kommt kein Tier herauf.';
    if (room(b) < n) return room(b) <= 0 ? `Der Pferch ist voll (${DEF.sheep} Schafe) – baue eine weitere Schäferei.` : `Im Pferch ist nur noch Platz für ${room(b)}.`;
    if (S.res.taler < Z.price * n) return `Zu wenig Taler (${Math.floor(S.res.taler)} von ${Z.price * n}).`;
    return '';
  }
  function buy(id, n = 1) {
    const S = st(), b = Sim.getB(id);
    n = Math.max(1, Math.round(n));
    if (isFold(b) && X.done(b) && !winter(S)) n = Math.min(n, room(b), Math.floor(S.res.taler / Z.price));
    if (n <= 0 || buyBlock(id, n)) return 0;
    S.res.taler -= Z.price * n; Sim.addStat('schafe.gekauft', n);
    const g = gate(b), car = { id: S.nextId++, f: b.id, x: Terrain.pathX(X.VALLEY.z), z: X.VALLEY.z, hd: Math.PI, pi: 0, path: X.trailFromValley(g[0], g[1]) };
    S.schafe.cars.push(car);
    for (let i = 0; i < n; i++) newSheep(b, car.x + Math.random() * 2 - 1, car.z + i * 0.8, { c: car.id, wool: Math.random() * 0.5 });
    return n;
  }
  const adultsOf = id => herdOf(id).filter(s => s.st === 'g' && !(s.lamb > 0));
  function sell(id, n = 1) {
    const S = st(), t = S.trader; if (!t || t.state !== 'waiting') return 0;
    const list = adultsOf(id).slice(0, Math.max(0, Math.round(n)));
    for (const s of list) removeSheep(s, 'verkauf', true);
    if (list.length) { const sum = list.length * Z.sell; S.res.taler += sum; Sim.addStat('sold.schafe', list.length); Sim.addStat('earned', sum); Bus.emit('sold', 'schafe', list.length); }
    return list.length;
  }
  function slaughter(id, n = 1) {
    const S = st(), list = adultsOf(id).slice(0, Math.max(0, Math.round(n))), res = RES.fleisch ? 'fleisch' : 'proviant';
    for (const s of list) removeSheep(s, 'schlachtung', true);
    if (list.length) { S.res[res] = (S.res[res] || 0) + list.length * Z.meat; Sim.addStat('produced.' + res, list.length * Z.meat); Sim.addStat('schafe.geschlachtet', list.length); Bus.emit('produced', res, list.length * Z.meat, { x: Sim.getB(id).x, z: Sim.getB(id).z }); }
    return list.length;
  }
  function makeStray(s, far) {
    const r = far ? rnd(Z.strayFar[0], Z.strayFar[1]) : rnd(Z.strayNear[0], Z.strayNear[1]);
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * TAU, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r;
      if (!Terrain.inPlay(x, z) || Terrain.isWater(x, z) || X.blocked(x, z)) continue;
      s.st = 's'; s.sx = x; s.sz = z; s.t = 0; s.in = false; s.hold = 0; Bus.emit('sheep:stray', s); return true;
    }
    return false;
  }
  function scatter(id, n, far) {
    const pool = herdOf(id).filter(s => s.st === 'g' && !s.in); let k = 0;
    while (k < n && pool.length) { if (makeStray(pool.splice(Math.floor(Math.random() * pool.length), 1)[0], far)) k++; else break; }
    return k;
  }
  const backToHerd = (s, by) => { s.st = 'g'; s.t = 0; delete s.sx; delete s.sz; delete s.th; Bus.emit('sheep:back', s, by); };

  // Weideplatz im Umkreis der Schäferei: Bergwiese, darf steil und karg sein – nur nicht Wasser, Eis, dichter Wald oder verbaut
  function pasture(b) {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * TAU, r = rnd(12, Z.range), x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r;
      if (!Terrain.inPlay(x, z) || Terrain.isWater(x, z) || X.blocked(x, z) || Terrain.slope(x, z) > Z.maxSlope || X.forestAt(x, z) > 0.6 || ice(x, z) > 0.3) continue;
      return [x, z];
    }
    return null;
  }
  function goHome(b, fl, why) {
    const g = gate(b), p = penMid(b);
    fl.path = Sim.findPath(fl.x, fl.z, g[0], g[1]).concat([p]); fl.pi = 0; fl.m = 'home'; fl.why = why;
  }
  function goOut(b, fl) {
    const g = gate(b), p = pasture(b) || [g[0], g[1] + 6];
    fl.x = g[0]; fl.z = g[1]; fl.path = Sim.findPath(g[0], g[1], p[0], p[1]); fl.pi = 0; fl.m = 'out'; fl.why = ''; fl.t = rnd(Z.moveEvery[0], Z.moveEvery[1]);
  }
  // Anlass, die Herde im Pferch zu halten ('' = keiner)
  function reason(S, b) {
    if (b.keep) return 'befehl';
    if (winter(S)) return 'winter';
    if (S.schafe.trieb && S.schafe.trieb.f === b.id) return 'trieb';   // solange die Hirten fort sind, bleiben die Daheimgebliebenen im Pferch
    if (stormy(S) || S.schafe.sturz > 0) return 'wetter';
    if (!S.frozenClock && (X.isNight() || S.clock >= Sim.nightFrom() - 0.6)) return 'nacht';
    if (S.schafe.alarm > 0) return 'gefahr';
    return '';
  }
  // Steuerung der Herde (alle halbe Sekunde): heim bei Nacht, Unwetter, Winter, Gefahr – wenn ein Schäfer oder Hund sie treibt
  function control(b, S, step) {
    const fl = flk(b), herd = herdOf(b.id); if (!herd.length) { if (fl.m !== 'pen') { const p = penMid(b); fl.m = 'pen'; fl.x = p[0]; fl.z = p[1]; fl.path = null; } return; }
    const d = dogOf(b.id), dogOk = dogFit(d) && d.mode === 'herde' && !d.tr, why = reason(S, b);
    const can = dogOk || !!shepherd(b) || why === 'befehl' || why === 'winter' || why === 'trieb';
    if (why) {
      if ((fl.m === 'graze' || fl.m === 'out') && can) goHome(b, fl, why); else if (fl.m !== 'graze' && fl.m !== 'out') fl.why = why;
    } else if (fl.m === 'pen' || fl.m === 'home') goOut(b, fl);
    if (fl.m === 'graze' && S.mode !== 'menu') {
      // Streuner: ohne Hund verläuft sich immer wieder ein Tier
      fl.sT -= step * (herd.length / 20) * diff() * (dogOk ? Z.strayDog : 1);
      if (fl.sT <= 0) { fl.sT = Z.strayEvery * rnd(0.6, 1.4); scatter(b.id, 1, false); }
    }
  }
  const ANCH = new Map();   // je Schäferei bzw. Trupp: Bezugspunkt, dem die Tiere folgen (wird jeden Schritt aufgefrischt)
  const anchor = id => { let a = ANCH.get(id); if (!a) { a = { x: 0, z: 0, ux: 1, uz: 0, vx: 0, vz: 1, run: false, pen: false, ok: false }; ANCH.set(id, a); } return a; };
  const circle = (a, x, z, sp, run) => { a.x = x; a.z = z; a.ux = sp; a.uz = 0; a.vx = 0; a.vz = sp; a.run = run; a.pen = false; a.ok = true; };
  function stepFlock(b, dt, S) {
    const fl = flk(b), a = anchor(b.id), d = dogOf(b.id), tight = dogFit(d) && d.mode === 'herde' && !d.tr;
    if (fl.path) {
      const v = fl.m === 'home' ? Z.run * 0.75 * (tight ? ZD.drive : 1) : fl.m === 'out' ? Z.run * 0.6 : Z.speed * 0.8;
      if (X.follow(fl, fl.path, v, dt, 1.4)) { fl.path = null; if (fl.m === 'home') fl.m = 'pen'; else if (fl.m === 'out') fl.m = 'graze'; }
    } else if (fl.m === 'graze') {
      fl.t -= dt;
      if (fl.t <= 0) { fl.t = rnd(Z.moveEvery[0], Z.moveEvery[1]); const p = pasture(b); if (p) { fl.path = Sim.findPath(fl.x, fl.z, p[0], p[1]); fl.pi = 0; } }
    }
    if (fl.m === 'pen') {
      const p = penMid(b), u = Sim.localToWorld(b, PEN.x + PEN.hw, PEN.z), v = Sim.localToWorld(b, PEN.x, PEN.z + PEN.hd);
      a.x = p[0]; a.z = p[1]; a.ux = u[0] - p[0]; a.uz = u[1] - p[1]; a.vx = v[0] - p[0]; a.vz = v[1] - p[1]; a.run = false; a.pen = true; a.ok = true; a.b = b;
    } else circle(a, fl.x, fl.z, fl.m === 'graze' && !fl.path ? (tight ? Z.spreadDog : Z.spread) : 3, fl.m === 'home');
  }
  // Ein Schaf: läuft seinem Bezugspunkt nach (Herde, Trupp, Dieb) – gerade Linie, keine Wegsuche, keine Zuteilungen
  function stepSheep(s, dt, S) {
    if (s.lamb > 0) s.lamb -= dt; else if (s.w < 1) s.w = Math.min(1, s.w + dt / Z.woolTime);
    if (s.hold) { s.ht -= dt; if (s.ht <= 0) s.hold = 0; s.mv = 0; return; }
    let tx, tz, run = false, pen = false;
    if (s.st === 's') { s.t += dt; tx = s.sx; tz = s.sz; }
    else if (s.st === 'd') { const f = S.foes && S.foes.find(q => q.id === s.th); if (!f) { backToHerd(s, 'frei'); makeStray(s, false); return; } tx = f.x + s.ox * 2; tz = f.z + s.oz * 2; run = true; }
    else {
      const a = ANCH.get(s.c || s.f); if (!a || !a.ok) { s.mv = 0; return; }
      tx = a.x + s.ox * a.ux + s.oz * a.vx; tz = a.z + s.ox * a.uz + s.oz * a.vz; run = a.run; pen = a.pen;
      if (pen) {
        const q = X.heraus(TROG, X.toLocal(a.b, tx, tz), 0.45, imPferch), P = X.toLocal(a.b, s.x, s.z), L = (imPferch(P) && X.eckenweg(TROG, P, q, 0.4, imPferch)) || [], z = Sim.localToWorld(a.b, ...(L.find(e => Math.hypot(e[0] - P[0], e[1] - P[1]) > 0.8) || q)); tx = z[0]; tz = z[1];
      }
    }
    // Wer einem Dieb gehört, wird über die Hürde gezerrt; alle anderen nehmen das Gatter
    const frei = s.st === 'd' || pen ? null : vorsHaus(tx, tz); if (frei) { tx = frei[0]; tz = frei[1]; }
    const um = s.st === 'd' ? null : umPferch(s, tx, tz), weit = Math.hypot(tx - s.x, tz - s.z); if (um) { tx = um[0]; tz = um[1]; }
    const dx = tx - s.x, dz = tz - s.z, d2 = dx * dx + dz * dz;
    if (!um && d2 < 0.5) {
      s.mv = 0; s.in = pen;
      if (s.st === 'g') { s.t -= dt; if (s.t <= 0) { s.t = pen ? rnd(10, 30) : rnd(5, 16); reroll(s); if (Math.random() < 0.08) Bus.emit('sheep:bleat', s); } }
      return;
    }
    if (!pen) s.in = false;
    const d = Math.sqrt(d2) || 1e-6, fast = run || weit > 9, v = (fast ? Z.run * (weit > 16 ? 1.3 : 1) : Z.speed) * (s.lamb > 0 ? 1.1 : 1), m = Math.min(d, v * dt);
    if (X.wandVor(s.x, s.z, s.x + dx / d * m, s.z + dz / d * m)) { s.mv = 0; return; }   // kein Schaf geht durch ein Wandstück
    s.x += dx / d * m; s.z += dz / d * m; s.hd = Math.atan2(dx, dz); s.mv = fast ? 2 : 1;
  }
  function flock(id) {
    if (id === undefined) return folds().map(b => flock(b.id));
    const b = Sim.getB(id); if (!isFold(b)) return null;
    const all = sheepOf(b.id), herd = all.filter(s => !s.c), fl = flk(b), d = dogOf(b.id), sh = shepherd(b);
    return { id: b.id, n: all.length, adults: all.filter(s => !(s.lamb > 0)).length, lambs: all.filter(s => s.lamb > 0).length, out: herd.filter(s => !s.in && s.st === 'g').length,
      pen: herd.filter(s => s.in).length, strays: all.filter(s => s.st === 's').length, ready: all.filter(s => s.w >= 1 && !(s.lamb > 0)).length, cap: DEF.sheep, mode: fl.m, why: fl.why,
      dog: d ? d.id : null, shepherd: sh ? sh.id : null, x: fl.x, z: fl.z, away: st().schafe.away.filter(o => o.f === b.id).reduce((s, o) => s + o.n, 0) };
  }
  function lambs(id) {
    let total = 0;
    for (const b of folds()) {
      if (id && b.id !== id) continue;
      const ewes = sheepOf(b.id).filter(s => !(s.lamb > 0) && !s.c).length, n = Math.min(room(b), Math.round(ewes * Z.lambShare * rnd(0.8, 1.2)));
      if (n <= 0) continue;
      const fl = flk(b); for (let i = 0; i < n; i++) newSheep(b, fl.x + Math.random() * 3 - 1.5, fl.z + Math.random() * 3 - 1.5, { lamb: true, wool: 0 });
      total += n; Sim.addStat('schafe.laemmer', n); Bus.emit('lambs', b, n);
    }
    if (total) warn(`Frühjahr im Pferch: ${plural(total, 'Lamm ist', 'Lämmer sind')} zur Welt gekommen.`, 'good');
    return total;
  }

  // -------------------------------- Schur ----------------------------------
  // Läuft das Jahr, wird im Frühsommer (erste Hälfte des Sommers) und im Herbst geschoren; sonst jederzeit
  const shearSeason = () => { const S = st(); return !S.seasons || S.season === 'herbst' || (S.season === 'sommer' && S.seasonDay < SEASONS.sommer.days / 2); };
  function shearOne(s, a) {
    if (!s || s.w < 1 || s.lamb > 0) return 0;
    s.w = 0; s.hold = 0; Sim.addStat('schafe.geschoren', 1); Bus.emit('shorn', s, Z.woolPerShear, a || null);
    return Z.woolPerShear;
  }
  const storeWool = (n, a) => { if (n > 0) { st().res.wolle += n; Sim.addStat('produced.wolle', n); Bus.emit('produced', 'wolle', n, a); } };
  function shear(id) {
    let n = 0; for (const s of st().sheep) if (!id || s.f === id) n += shearOne(s, null);
    storeWool(n, { x: 0, z: 0 }); return n;
  }
  X.ACTIONS.sheepShear = (a, stp) => { const s = st().sheep.find(q => q.id === stp.sheep); if (s && s.hold === a.id) { const n = shearOne(s, a); if (n) { a.wool = (a.wool || 0) + n; a.carry = 'korb'; } } };
  X.ACTIONS.woolStore = a => { storeWool(a.wool || 0, a); delete a.wool; a.carry = null; };
  X.ACTIONS.sheepFetch = (a, stp) => { const s = st().sheep.find(q => q.id === stp.sheep); if (s && s.st === 's' && dist2(s.x, s.z, a.x, a.z) < 6) backToHerd(s, 'schaefer'); };
  X.ACTIONS.whistle = a => Bus.emit('shepherd:whistle', a);
  // Gewitter: Steht die Herde im Pferch, wartet der Schäfer unter Dach; sonst treibt er sie heim (Pferch, Hund und Wetter regelt control)
  X.GEWITTER.schaeferei = { ruht: (a, b) => !a.wool && (!herdOf(b.id).length || flk(b).m === 'pen') };
  X.GEWITTER.webstube = { drin: true };
  X.PLANNERS.schaeferei = (a, b) => {
    const S = st(), fl = flk(b), d = Sim.doorOf(b), herd = herdOf(b.id);
    if (a.wool) return [X.go(d[0], d[1], 'Trägt die Wolle zur Schäferei'), X.act('woolStore')];
    if (!herd.length) return dist2(a.x, a.z, d[0], d[1]) > 3 ? [X.go(d[0], d[1], 'Geht zur Schäferei')] : [X.wait(4, sheepOf(b.id).length ? 'Wartet auf die Herde' : 'Wartet auf Schafe')];
    // Streuner zurückholen (der Hund ist schneller – was er schon anläuft, überlässt ihm der Schäfer)
    const dg = dogOf(b.id);
    let stray = null, bd = 1e9;
    for (const s of herd) if (s.st === 's' && !(dg && dg.tg === s.id)) { const q = dist2(s.x, s.z, a.x, a.z); if (q < bd) { bd = q; stray = s; } }
    if (stray && fl.m !== 'pen') return [X.go(stray.sx === undefined ? stray.x : stray.sx, stray.sz === undefined ? stray.z : stray.sz, 'Sucht ein verlaufenes Schaf'), X.act('whistle'), X.anim('work', 1.5, 'Pfeift das Schaf zurück', { fx: stray.x, fz: stray.z }), X.act('sheepFetch', { sheep: stray.id })];
    if (shearSeason() && !winter(S) && fl.m !== 'home' && fl.m !== 'out') {
      const plan = []; let px = a.x, pz = a.z;
      for (let k = 0; k < Z.shearBatch; k++) {
        let best = null, bq = 1e9;
        for (const s of herd) if (s.w >= 1 && !(s.lamb > 0) && !s.hold && s.st === 'g' && s.mv === 0) { const q = dist2(s.x, s.z, px, pz); if (q < bq) { bq = q; best = s; } }
        if (!best) break;
        best.hold = a.id; best.ht = 60 + k * 30; px = best.x; pz = best.z;
        plan.push(X.go(best.x + 0.9, best.z, 'Geht zur Schur'), X.anim('work', Z.shearTime, 'Schert ein Schaf', { fx: best.x, fz: best.z, snd: 'schere' }), X.act('sheepShear', { sheep: best.id }));
      }
      if (plan.length) return plan.concat([X.go(d[0], d[1], 'Trägt die Wolle zur Schäferei'), X.act('woolStore')]);
    }
    if (fl.m === 'pen' || fl.m === 'home') { const g = gate(b); return dist2(a.x, a.z, g[0], g[1]) > 3 ? [X.go(g[0] + 1.2, g[1] + 0.6, fl.m === 'home' ? 'Treibt die Schafe in den Pferch' : 'Geht zum Pferch')] : [X.wait(3, fl.why === 'winter' ? (S.res.heu >= 1 ? 'Füttert die Schafe mit Heu' : 'Im Stadel ist kein Heu mehr!') : 'Wacht am Pferch')]; }
    const ang = Math.random() * TAU, r = (dogFit(dg) ? Z.spreadDog : Z.spread) + 2, x = fl.x + Math.sin(ang) * r, z = fl.z + Math.cos(ang) * r;
    const plan = [X.go(X.blocked(x, z) ? fl.x : x, X.blocked(x, z) ? fl.z : z, 'Hütet die Schafe'), X.wait(rnd(3, 7), 'Hütet die Schafe')];
    if (Math.random() < 0.15) plan.push(X.act('whistle'));
    return plan;
  };

  // ------------------------------- Webstube --------------------------------
  X.PLANNERS.webstube = (a, b) => {
    const S = st(), d = Sim.doorOf(b), W = Z.weave;
    if (S.res.wolle < W.wolle) return dist2(a.x, a.z, d[0], d[1]) > 2.5 ? [X.go(d[0], d[1], 'Geht zur Webstube')] : [X.wait(3, 'Wartet auf Wolle')];
    const store = folds().sort((p, q) => dist2(p.x, p.z, b.x, b.z) - dist2(q.x, q.z, b.x, b.z))[0] || X.depot(b.x, b.z), sd = store ? Sim.doorOf(store) : d;
    return [X.go(sd[0], sd[1], 'Holt Wolle'), X.act('woolTake', { b: b.id }), X.go(d[0], d[1], 'Trägt die Wolle in die Webstube'),
      X.anim('work', W.time, 'Spinnt und webt Loden', { busy: b.id, fx: b.x, fz: b.z, snd: 'webstuhl' }), X.act('lodenDone', { b: b.id })];
  };
  X.ACTIONS.woolTake = (a, stp) => {
    const S = st(), b = Sim.getB(stp.b);
    if (!b || S.res.wolle < Z.weave.wolle) { a.plan = [X.wait(2, 'Wartet auf Wolle')]; return; }
    S.res.wolle -= Z.weave.wolle; a.carry = 'korb'; b.loom = { by: a.id };
  };
  X.ACTIONS.lodenDone = (a, stp) => {
    const S = st(), b = Sim.getB(stp.b); a.carry = null; if (b) delete b.loom;
    S.res.loden += 1; Sim.addStat('produced.loden', 1); Bus.emit('produced', 'loden', 1, a);
  };
  // Geholte Wolle, die nicht mehr verwebt wird (Weberin aufgeboten, krank, weggerufen), kommt zurück in den Vorrat
  function stepLooms(S) {
    for (const b of S.buildings) {
      if (!b.loom) continue;
      const a = Sim.getA(b.loom.by); if (a && a.plan.some(q => q.f === 'lodenDone' && q.b === b.id)) continue;
      delete b.loom; S.res.wolle += Z.weave.wolle; if (a && a.carry === 'korb') a.carry = null;
    }
  }
  // Lodenjanker: Jeder Bewohner bekommt einmalig ein Stück Loden. Wer einen trägt, friert weniger (Brennholz, kalte Stube) und übersteht
  // einen Wettersturz am Berg ohne Schaden.
  const janker = () => { const S = st(), l = S.agents.filter(a => !a.arriving); return { n: l.filter(a => a.loden).length, pop: l.length, on: S.schafe.janker !== false }; };
  function stepJanker(S) {
    const Y = S.schafe;
    if (Y.janker !== false && S.res.loden >= 1) {
      const a = S.agents.find(q => !q.loden && !q.arriving);
      if (a) {
        S.res.loden -= 1; a.loden = 1; Sim.addStat('schafe.janker', 1); Bus.emit('janker', a);
        if (!S.flags.janker) { S.flags.janker = true; warn(`${a.name} trägt jetzt einen Lodenjanker – der hält warm. Jeder Bewohner bekommt einen, solange Loden da ist.`, 'good'); }
      }
    }
    const j = janker(), share = j.pop ? j.n / j.pop : 0;
    // Brennholz: Der Kern heizt in Runden (S.heatT springt zurück) – ein Teil der verfeuerten Bretter bleibt mit Jankern im Vorrat
    const burned = Sim.stat('burned.bretter');
    if (S.heatT > (Y.heatT || 0) + 1 && burned > (Y.burned || 0) && share > 0) {
      Y.heat = (Y.heat || 0) + (burned - Y.burned) * share * Z.janker.heat;
      const n = Math.floor(Y.heat); if (n > 0) { Y.heat -= n; S.res.bretter += n; Sim.addStat('schafe.holz', n); }
    }
    Y.heatT = S.heatT; Y.burned = burned;
    if (S.warm < 1 && share > 0) S.warm = Math.max(S.warm, share * Z.janker.warm);
  }

  // ------------------------------ Hirtenhund -------------------------------
  function dogBlock(id) {
    const S = st(), b = Sim.getB(id);
    if (!isFold(b) || !X.done(b)) return 'Die Schäferei ist noch nicht fertig.';
    if (dogOf(b.id)) return 'Zu dieser Schäferei gehört schon ein Hund.';
    if (S.res.taler < ZD.price) return `Zu wenig Taler (${Math.floor(S.res.taler)} von ${ZD.price}).`;
    return '';
  }
  function addDog(id, o = {}) {
    const S = st(), b = Sim.getB(id); if (!isFold(b) || dogOf(b.id)) return null;
    const g = gate(b), d = { id: S.nextId++, name: o.name || X.freshName(NAMES.hund, S.dogs.map(q => q.name)), f: b.id, x: g[0] + 1, z: g[1] + 1, hd: 0, anim: 'idle', hp: 1, mode: 'herde', st: 'idle', tg: 0, cd: 0, tr: 0, a: Math.random() * TAU, status: 'Bei der Herde' };
    S.dogs.push(d); Bus.emit('dog:add', d); return d;
  }
  function buyDog(id) { if (dogBlock(id)) return null; st().res.taler -= ZD.price; const d = addDog(id); if (d) warn(`${d.name}, der neue Hirtenhund, gehört jetzt zur Schäferei.`, 'good'); return d; }
  function dogMode(id, mode) { const d = getDog(id); if (!d || (mode !== 'herde' && mode !== 'hof')) return false; d.mode = mode; d.tg = 0; return true; }
  const foesNear = (x, z, r) => { const S = st(); let best = null, bd = r; for (const f of S.foes || []) { if (f.dead || f.gone || f.state === 'flee' || f.kind === 'soeldner') continue; const q = dist2(f.x, f.z, x, z); if (q < bd) { bd = q; best = f; } } return best; };
  // Der Hund schlägt je Gefahr einmal an: Solange er Feinde wittert, bleibt der Alarm stehen (d.al wird aufgefrischt, die Herde bleibt am Pferch),
  // gemeldet wird erst wieder, wenn eine andere Art oder ein anderer Trupp auftaucht. Ein Trupp, der lange auf
  // der Alm steht (Soldaten, die Haus für Haus durchkämmen), löst so keine Meldungsflut aus (d.am = zuletzt gemeldete „art:trupp“).
  function dogAlarm(d, kind, f) {
    const S = st(), key = kind + ':' + ((f && f.pack) || 0);
    if (!(d.al > 0)) d.am = (d.am || []).filter(q => !q.endsWith(':0'));   // nach einer Ruhepause: Einzelgänger ohne Trupp gelten wieder als neu
    d.al = ZD.calm; S.schafe.alarm = Math.max(S.schafe.alarm, ZD.calm);
    const am = d.am || (d.am = []);
    if (am.includes(key)) return;
    am.push(key); if (am.length > 8) am.shift();
    Sim.addStat('schafe.hundAlarm', 1); Bus.emit('dog:alarm', d, kind, f || null);
    const def = BALANCE.kampf && BALANCE.kampf.foes[kind];
    warn(`${d.name} schlägt an – ${def && def.plural ? def.plural[1] : 'Gefahr'} bei der Herde! Die Schafe drängen zum Pferch.`, 'warn');
  }
  function dogMove(d, x, z, v, dt) {
    const dx = x - d.x, dz = z - d.z, q = Math.hypot(dx, dz); if (q < 0.4) { d.anim = 'idle'; return true; }
    const m = Math.min(q, v * dt); let nx = d.x + dx / q * m, nz = d.z + dz / q * m;
    if (X.blocked(nx, nz) && !X.blocked(d.x, d.z)) { nx = d.x - dz / q * m; nz = d.z + dx / q * m; if (X.blocked(nx, nz)) { nx = d.x + dx / q * m; nz = d.z + dz / q * m; } }   // am Hindernis seitlich ausweichen
    if (X.wandVor(d.x, d.z, nx, nz)) { d.anim = 'idle'; return false; }   // vor einem Wandstück bleibt er stehen (Ring ohne Tor)
    d.x = nx; d.z = nz; d.hd = Math.atan2(dx, dz); d.anim = v > 3 ? 'run' : 'walk'; return false;
  }
  function stepDog(d, dt, S) {
    const b = Sim.getB(d.f), Y = S.schafe, T = Y.trieb && Y.trieb.id === d.tr ? Y.trieb : null;
    if (!T) d.tr = 0;
    if (d.al > 0) d.al -= dt;
    if (d.cd > 0) d.cd -= dt;
    const g = b ? gate(b) : [d.x, d.z];
    if (d.st === 'rest') {
      d.hp = Math.min(1, d.hp + ZD.heal * 3 * dt); d.status = 'Erholt sich an der Schäferei';
      if (!T && dogMove(d, g[0] - 1.5, g[1] + 0.5, 2, dt)) d.anim = 'lie';
      else if (T) { d.x = T.x; d.z = T.z; d.anim = 'walk'; }   // verletzt trottet er beim Trieb mit
      if (d.hp >= ZD.fit) { d.st = 'idle'; warn(`${d.name} ist wieder auf den Beinen.`, 'good'); }
      return;
    }
    if (d.hp < 1) d.hp = Math.min(1, d.hp + ZD.heal * dt);
    const fl = b ? flk(b) : null, ax = T ? T.x : d.mode === 'hof' || !fl ? g[0] : fl.x, az = T ? T.z : d.mode === 'hof' || !fl ? g[1] : fl.z;
    // 1. Feinde: anschlagen, sobald er sie wittert; Wölfe und Diebe stellt er
    const f = foesNear(ax, az, ZD.sense);
    if (f) {
      dogAlarm(d, f.kind, f);
      if (dist2(f.x, f.z, ax, az) < (d.mode === 'hof' && !T ? ZD.fight * 0.6 : ZD.fight)) {
        d.st = 'fight'; d.tg = 0; d.status = 'Stellt sich dem Feind';
        if (dist2(f.x, f.z, d.x, d.z) > 1.8) dogMove(d, f.x, f.z, ZD.speed, dt);
        else {
          d.hd = Math.atan2(f.x - d.x, f.z - d.z); d.anim = 'bite';
          if (d.cd <= 0) {
            d.cd = ZD.cd;
            if (Sim.kampf) Sim.kampf.hurtFoe(f, ZD.dmg, null);
            Sim.addStat('schafe.hundBiss', 1); Bus.emit('dog:bite', d, f);
            if (Math.random() < 0.6) { d.hp = Math.max(0.05, d.hp - ZD.hurt * (f.kind === 'wolf' ? 1 : 0.6) * rnd(0.6, 1.4)); Bus.emit('dog:hurt', d); }
            if (d.hp < ZD.low) { d.st = 'rest'; warn(`${d.name} ist verletzt und zieht sich zurück – er braucht Ruhe.`, 'warn'); }
          }
        }
        return;
      }
    }
    if (d.st === 'fight') d.st = 'idle';
    // 2. Streuner der eigenen Herde zurücktreiben
    if (d.mode === 'herde' || T) {
      let s = d.tg && S.sheep.find(q => q.id === d.tg && q.st === 's');
      if (!s) { let bd = 1e9; for (const q of S.sheep) if (q.f === d.f && q.st === 's') { const e = dist2(q.x, q.z, d.x, d.z); if (e < bd) { bd = e; s = q; } } }
      if (s) {
        d.st = 'fetch'; d.tg = s.id; d.status = 'Holt ein verlaufenes Schaf';
        if (dist2(s.x, s.z, d.x, d.z) > 1.6) dogMove(d, s.x, s.z, ZD.speed, dt); else { backToHerd(s, 'hund'); d.tg = 0; Bus.emit('dog:bark', d); }
        return;
      }
    }
    d.st = 'idle'; d.tg = 0;
    // 3. bei der Herde kreisen bzw. am Hof liegen
    if (d.mode === 'hof' && !T) { d.status = 'Wacht am Hof'; if (dogMove(d, g[0] - 1.5, g[1] + 0.5, 2.4, dt)) d.anim = 'sit'; return; }
    const moving = T ? T.phase === 'hin' || T.phase === 'rueck' : fl && (fl.m === 'home' || fl.m === 'out' || !!fl.path);
    d.status = T ? 'Begleitet den Trieb' : fl && fl.m === 'pen' ? 'Wacht am Pferch' : 'Hält die Herde beisammen';
    if (fl && fl.m === 'pen' && !T) { if (dogMove(d, g[0] + 1.5, g[1] + 0.8, 2.4, dt)) d.anim = 'sit'; return; }
    d.a += dt * (moving ? 0.9 : 0.25);
    const r = (moving ? 4 : Z.spreadDog + 2.5), x = ax + Math.sin(d.a) * r, z = az + Math.cos(d.a) * r;
    if (dogMove(d, x, z, moving ? ZD.speed * 0.8 : 2.2, dt)) d.anim = 'idle';
  }
  // Auch die Kühe haben etwas vom Hund: Er treibt beim Eintreiben mit (schneller im Stall) und beruhigt sie nach einer Panik
  function dogCows(dt, S) {
    for (const d of S.dogs) {
      if (!dogFit(d) || d.st !== 'idle' || d.tr) continue;
      for (const c of S.cows) {
        if (dist2(c.x, c.z, d.x, d.z) > 34) continue;
        if (c.state === 'path' && c.next === 'inStall' && !c.thief && c.path) { if (X.follow(c, c.path, BALANCE.cowSpeed, dt, 1.4) && !X.cowHalt(c)) { c.state = 'inStall'; c.hurry = false; c.t = 2; Bus.emit('cow:install', c); } }
        else if (c.state === 'panic') c.t -= dt;
      }
    }
  }

  // ----------------------------- Wölfe und Diebe ---------------------------
  const guarded = (s, S) => {
    for (const d of S.dogs) if (dogFit(d) && dist2(d.x, d.z, s.x, s.z) < ZD.guard) return true;
    for (const a of S.agents) if (!a.asleep && !X.imHaus(a) && !a.arriving && dist2(a.x, a.z, s.x, s.z) < Z.guard && (!Sim.kampf || Sim.kampf.isWehr(a) || (a.job && isFold(Sim.getB(a.job))))) return true;
    return false;
  };
  const exposed = s => !s.in && s.st !== 'd';
  function stepFoes(dt, S) {
    const Y = S.schafe;
    for (const f of S.foes) {
      if (f.dead || f.gone) continue;
      if (f.kind === 'wolf' && f.state !== 'flee' && f.state !== 'eat') {
        for (let i = S.sheep.length - 1; i >= 0; i--) {
          const s = S.sheep[i]; if (!exposed(s) || dist2(s.x, s.z, f.x, f.z) > Z.wolfSnap || Math.random() >= dt * Z.wolfBite || guarded(s, S)) continue;
          wolfTakes(s, f, S); break;
        }
        // ohne Hund merkt es die Herde erst, wenn der Wolf schon da ist: sie stiebt auseinander
        for (const b of folds()) {
          const fl = flk(b); if (fl.m !== 'graze' || fl.pan > 0 || dist2(fl.x, fl.z, f.x, f.z) > Z.wolfPanic) continue;
          fl.pan = 25;
          if (!dogFit(dogOf(b.id))) scatter(b.id, 2 + Math.floor(Math.random() * 2), false);
          if (shepherd(b)) Y.alarm = Math.max(Y.alarm, 25);
        }
      } else if (f.kind === 'dieb' && f.state !== 'flee') {
        // Viehdiebe treiben mit, was unbewacht am Weg steht
        if (S.sheep.some(s => s.th === f.id)) continue;
        let n = 0;
        for (const s of S.sheep) {
          if (n >= Z.thiefMax) break;
          if (!exposed(s) || s.c || dist2(s.x, s.z, f.x, f.z) > Z.thiefGrab || guarded(s, S)) continue;
          s.st = 'd'; s.th = f.id; s.in = false; n++;
        }
        if (n) warn(`Ein Viehdieb treibt ${plural(n, 'Schaf', 'Schafe')} davon! Stell ihn, bevor er entkommt.`, 'warn');
      }
    }
    if (Sim.kampf && Sim.kampf.alarmed && Sim.kampf.alarmed()) Y.alarm = Math.max(Y.alarm, 10);   // Sturmläuten: die Herde wird eingetrieben
  }
  function wolfTakes(s, f, S) {
    const T = S.schafe.trieb;
    if (!removeSheep(s, 'wolf')) return false;
    if (T && s.c === T.id) { T.lost.wolf = (T.lost.wolf || 0) + 1; Bus.emit('trieb:loss', T, 'wolf', s); }
    if (!(S.schafe.wolfT > 0)) { S.schafe.wolfT = 40; warn('Ein Wolf hat ein Schaf gerissen! Ein Hirtenhund hält das Rudel von der Herde fern.', 'warn'); }
    return true;
  }
  Bus.on('foe:gone', f => {
    const S = st(); if (!S || !S.sheep) return; let n = 0;
    for (let i = S.sheep.length - 1; i >= 0; i--) if (S.sheep[i].th === f.id && S.sheep[i].st === 'd') { removeSheep(S.sheep[i], 'dieb'); n++; }
    if (n) warn(`Der Dieb ist mit ${plural(n, 'Schaf', 'Schafen')} entkommen.`, 'warn');
  });
  Bus.on('foe:dead', f => { const S = st(); if (!S || !S.sheep) return; for (const s of S.sheep) if (s.th === f.id && s.st === 'd') { backToHerd(s, 'frei'); makeStray(s, false); } });
  Bus.on('raid:warn', kind => { const S = st(); if (!S || !S.dogs) return; for (const d of S.dogs) if (dogFit(d)) { dogAlarm(d, kind, null); break; } });
  // Wölfe: Schafe sind leichtere Beute als Kühe – was draußen und unbewacht ist, lockt das Rudel (Öffnung Sim.kampf.lures)
  if (Sim.kampf && Sim.kampf.lures) Sim.kampf.lures.push(S => (S.sheep || []).filter(s => exposed(s) && !guarded(s, S)).slice(0, 12).map(s => ({ x: s.x, z: s.z, kind: 'schaf',
    take: f => S.sheep.includes(s) && exposed(s) && wolfTakes(s, f, S) })));
  // Viehseuche: trifft auch die Schafe (ein Teil der Herde verendet)
  Bus.on('event:start', e => {
    const S = st(); if (!S || !S.sheep || !e || (e.k || e.name) !== 'cattlePlague') return;
    let n = 0;
    for (const b of folds()) { const k = Math.min(herdOf(b.id).length, Math.round(herdOf(b.id).length * Z.plague * rnd(0.5, 1.5))); n += lose(k, 'seuche', { f: b.id }); if (k && Sim.kadaver) Sim.kadaver.add('kuh', gate(b)[0], gate(b)[1] + 2, { name: 'einem Schaf', cause: 'plague', tainted: true }); }
    if (n) warn(`Die Seuche hat auch die Schafe erwischt: ${plural(n, 'Tier ist', 'Tiere sind')} verendet.`, 'warn');
  });
  // Unwetter: Eine Herde, die niemand eintreibt, stiebt auseinander
  function panicFlocks(S, share) {
    let n = 0;
    for (const b of folds()) {
      const fl = flk(b); if (fl.m !== 'graze' && fl.m !== 'out') continue;
      const d = dogOf(b.id), herd = herdOf(b.id).filter(s => !s.in);
      n += scatter(b.id, Math.ceil(herd.length * share * (dogFit(d) ? 0.3 : 1) * (shepherd(b) ? 0.6 : 1) * Math.min(1.5, diff())), true);
    }
    return n;
  }
  // Bricht der Schäfer die Schur wegen des Gewitters ab, sind die vorgemerkten Schafe wieder frei (sonst stünden sie bis zu zwei Minuten angewurzelt da)
  Bus.on('weather', type => { const S = st(); if (S && S.sheep && type === 'storm') for (const s of S.sheep) if (s.hold) { const a = Sim.getA(s.hold); if (!a || !a.plan.some(q => q.f === 'sheepShear' && q.sheep === s.id)) s.hold = 0; } });
  Bus.on('weather', type => { const S = st(); if (S && S.sheep && S.sheep.length && type === 'storm' && S.mode !== 'menu') { const n = panicFlocks(S, 0.12); if (n) warn(`Das Gewitter hat ${plural(n, 'Schaf', 'Schafe')} versprengt – Schäfer und Hund müssen sie suchen.`, 'warn'); } });
  // Wettersturz (Bergmodul): Dauer aus dem Ereignis, wenn es eine nennt (opt.dur / opt.t / Zahl); false oder { phase: 'end' } beendet ihn
  function wettersturz(sec) {
    const S = st(), Y = S.schafe, was = Y.sturz > 0;
    Y.sturz = Math.max(0, +sec || 0);
    if (Y.sturz > 0 && !was && S.sheep.length) { const n = panicFlocks(S, 0.2); if (n) warn(`Wettersturz! ${plural(n, 'Schaf hat', 'Schafe haben')} sich im Schneetreiben verlaufen.`, 'warn'); }
  }
  Bus.on('berg:wettersturz', (o, p) => {
    if (!st() || !st().schafe) return;
    if (o === false || (o && (o.phase === 'end' || o.over)) || p === false) { wettersturz(0); return; }
    wettersturz((o && (o.dur || o.t)) || (typeof o === 'number' ? o : 0) || (typeof p === 'number' ? p : 0) || 90);
  });

  // ------------------------------- Bergführer ------------------------------
  const titel = a => Leute.frau(a) ? 'Bergführerin' : 'Bergführer';
  const guide = () => { const S = st(), a = S.schafe.guide && Sim.getA(S.schafe.guide); return a && a.duty && a.duty.k === 'fuehrer' ? a : null; };
  function guideBlock(id) {
    const a = Sim.getA(id);
    if (!a || a.arriving) return 'Diesen Bewohner gibt es nicht.';
    if (a.base === 'vroni') return 'Vroni wird auf der Alm gebraucht.';
    if (a.sick > 0 || a.hp < 0.5) return 'Wer krank oder verletzt ist, führt niemanden über den Berg.';
    if (onTrieb(a)) return 'Er ist gerade mit der Herde unterwegs.';
    if (a.duty && a.duty.k !== 'feuer') return 'Er hat gerade einen anderen Auftrag.';
    return '';
  }
  function setGuide(id) {
    const S = st(), Y = S.schafe, old = guide();
    if (old && (!id || old.id !== id)) { if (onTrieb(old)) return false; X.endDuty(old, 'abgelöst'); }
    if (!id) { Y.guide = null; return true; }
    if (old && old.id === id) return true;
    if (guideBlock(id)) return false;
    const a = Sim.getA(id);
    X.endDuty(a, 'fuehrer'); X.freeAgent(a); a.plan = [];
    a.duty = { k: 'fuehrer' }; Y.guide = a.id; a.status = titel(a);
    if (a.look !== 'fuehrer') { a.look = 'fuehrer'; Bus.emit('agent:look', a); }
    S.jobT = 0; Bus.emit('guide:set', a);
    return true;
  }
  X.DUTY_END.fuehrer = a => {
    const S = st(), Y = S.schafe;
    if (Y.guide === a.id) Y.guide = null;
    if (Y.tour) endTour(S, false);
    if (Y.trieb && Y.trieb.crew.includes(a.id)) { Y.trieb.crew = Y.trieb.crew.filter(q => q !== a.id); if (Y.trieb.guide === a.id) Y.trieb.guide = 0; }
    delete a.roped;
    if (a.look === 'fuehrer') { a.look = a.base; Bus.emit('agent:look', a); }
    Bus.emit('guide:set', null);
  };
  // Gast auf dem Gipfelanstieg (27_gaeste.js): { ph, d, slot, halt, … } oder null
  const stg = g => (Sim.gaeste && Sim.gaeste.steig ? Sim.gaeste.steig(g) : null);
  function endTour(S, paid) {
    const Y = S.schafe, t = Y.tour; Y.tour = null; if (!t) return;
    const a = Y.guide ? Sim.getA(Y.guide) : null; if (a) { delete a.roped; if (a.duty && a.duty.k === 'fuehrer') a.plan = []; }
    Y.hz = paid && t.st === 'oben' ? t.id : 0;   // die Geführten dieser Tour begleitet er noch zurück zum Gasthaus (stepHeim)
    for (const g of S.guests || []) {
      if (g.gf !== t.id) continue;
      delete g.mo;
      if (Sim.gaeste && Sim.gaeste.wartet && Sim.gaeste.wartet(g)) Sim.gaeste.warte(g, 0);   // wer am Gasthaus auf ihn wartet, geht allein los
      // nicht mehr geführt: wer am Einstieg wartet, geht allein los – wer schon am Seil im Berg ist (auch ein Geborgener: g.pd), kehrt um
      // bzw. steigt ohne Seil weiter ab
      if (!g.pd) { if (paid && g.aw && g.gs) { payGuide(S, g); continue; } delete g.gf; }
      const k = stg(g); if (k && k.ph !== 'seil') Sim.gaeste.umkehr(g, 'fuehrer');
    }
  }
  // Sammelpunkt vor dem Gasthaus (dort wartet der Führer ohnehin) und die Plätze der Gäste daneben
  const TREFF = [[-1.3, 1.5], [0.2, 2.1], [1.6, 1.4], [-0.5, 3.2], [1.2, 3.1]];
  function treff(S, t) {
    const b = (t.inn && Sim.getB(t.inn)) || null, d = b ? Sim.doorOf(b) : null;
    if (d) return [d[0] + 2, d[1] + 1];
    const g = S.guests.find(q => q.gf === t.id); return g ? [g.x, g.z] : null;
  }
  const marschierer = (S, t) => S.guests.filter(q => q.gf === t.id && !q.pd && q.state === 'walk' && q.then === 'exitN');
  // Ziel des Führers im Anmarsch: ein Stück vor dem vordersten Gast auf dessen Weg
  function marschZiel(S, t) {
    let lead = null; for (const q of marschierer(S, t)) if (!lead || (q.mo || 99) < (lead.mo || 99)) lead = q;
    return lead && Sim.gaeste.voraus ? Sim.gaeste.voraus(lead, ZG.vor) : null;
  }
  // Im Gleichschritt: höchstens mit dem Tempo der Gäste × eile auf das Ziel zu (kurze Strecken – der Weg der Gäste liegt unmittelbar daneben)
  function zieh(a, x, z, dt, halt) {
    const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz); a.asleep = false;
    if (d <= (halt || 0.05)) { a.anim = 'idle'; return; }
    const m = Math.min(d - (halt || 0), Math.max(BALANCE.gaeste.speed, BALANCE.gaeste.climb) * ZG.eile * dt), nx = a.x + dx / d * m, nz = a.z + dz / d * m;
    if (X.wallAt(nx, nz) && X.blocked(nx, nz) && !(X.wallAt(a.x, a.z) && X.blocked(a.x, a.z))) { a.anim = 'idle'; return; }   // nie durch ein Wandstück
    a.x = nx; a.z = nz; a.hd = Math.atan2(dx, dz); a.anim = 'walk';
  }
  // Anmarsch als Gruppe: Der Führer geht voraus, die Gäste (27_gaeste.js: aufbruch) in kurzem Abstand dahinter
  function stepMarsch(S, t, dt) {
    const a = guide(); if (!a) return;
    const z = marschZiel(S, t);
    if (!z || dist2(a.x, a.z, z[0], z[1]) > ZG.nah) { if (t.m) { t.m = 0; delete a.roped; a.plan = []; } return; }
    if (!t.m) { t.m = 1; a.plan = []; }
    zieh(a, z[0], z[1], dt); a.roped = true;   // wer mit dem Führer geht, ist auf dem Gletscher am Seil sicher (secured())
  }
  // Heimweg als Gruppe: Die Geführten der letzten Tour gehen vom Einstieg zurück zum Gasthaus, der Führer hinter dem Letzten
  const heimGaeste = S => S.guests.filter(q => q.gf === S.schafe.hz && q.state === 'walk' && q.then === 'inn' && q.heim);
  function heimLetzter(S, a) { let best = null, bd = ZG.nah; for (const q of heimGaeste(S)) { const d = dist2(q.x, q.z, a.x, a.z); if (d < bd) { bd = d; best = q; } } return best; }
  function stepHeim(S, dt) {
    const Y = S.schafe, a = guide();
    if (Y.tour || !a || onTrieb(a) || !heimGaeste(S).length) { Y.hz = 0; return; }
    const g = heimLetzter(S, a); if (!g) return;
    if (a.plan.length && a.plan[0].k !== 'wait') a.plan = [];
    zieh(a, g.x, g.z, dt, ZG.hinter);
  }
  function payGuide(S, g) {
    g.pd = 1; S.res.taler += ZG.fee; Sim.addStat('earned.fuehrer', ZG.fee); Sim.addStat('earned', ZG.fee); Sim.addStat('schafe.gefuehrt', 1);
    g.mood = clamp((g.mood || 50) + ZG.mood, 0, 100);
    if (Sim.gaeste) Sim.gaeste.setReputation(Sim.gaeste.reputation() + ZG.rep);
    Bus.emit('guide:tour', [g], ZG.fee);
  }
  const guideFree = S => { const a = guide(); return a && !S.schafe.tour && !onTrieb(a) && !a.asleep && !X.isNight() ? a : null; };
  function accident(id) {
    const S = st(), g = (S.guests || []).find(q => (id ? q.id === id : true) && q.state === 'away' && !q.vs && !q.cos && !q.seil && !(stg(q) && stg(q).ph === 'seil')); if (!g) return null;
    g.vs = 1; g.t = (g.t || 0) + ZG.lost; S.schafe.lostG.push(g.id);
    if (stg(g)) Sim.gaeste.halt(g, ZG.lost, ZG.irr);   // er steigt noch ein Stück, kommt vom Steig ab und sitzt dann sichtbar fest
    Sim.addStat('schafe.verstiegen', 1); Bus.emit('guide:accident', g);
    const w = Leute.frau(g); warn(`${g.name} hat sich am Berg verstiegen! ${guide() ? w ? 'Der Bergführer steigt auf und holt sie.' : 'Der Bergführer steigt auf und holt ihn.' : w ? 'Ohne Bergführer muss sie sich allein durchschlagen – das kostet den Ruf der Alm.' : 'Ohne Bergführer muss er sich allein durchschlagen – das kostet den Ruf der Alm.'}`, 'warn');
    return g;
  }
  // Ein Gipfelgeher bricht auf: Der Führer nimmt mit, wer aufbricht, solange er noch am Gasthaus sammelt (bis ZG.max an einem Seil) – er sammelt
  // seine Gäste dort (st 'sammeln') und bricht mit ihnen gemeinsam auf; ist er schon unterwegs, geht man allein. Liefert true, wenn der Gast mitgeht.
  function anschluss(S, g) {
    const Y = S.schafe;
    if (g.cos || g.tk || g.goal !== 'gipfel' || g.summited || !g.bed || g.state !== 'walk' || g.then !== 'exitN') return false;
    const T = Y.tour, n = T ? S.guests.filter(q => q.gf === T.id).length : 0, t = T && T.st === 'sammeln' && n < ZG.max ? T : null, a = T ? null : guideFree(S);
    if (a) { Y.tour = { id: S.nextId++, st: 'sammeln', grp: g.grp, lead: g.id, t: 0, g: 0, inn: g.inn || 0 }; Y.hz = 0; a.plan = []; }
    if (!t && !a) return false;
    g.gf = Y.tour.id; g.tk = 1;
    const m = treff(S, Y.tour), o = TREFF[n % TREFF.length];
    if (m && Sim.gaeste.warte) Sim.gaeste.warte(g, ZG.treffMax, m[0] + o[0], m[1] + o[1], 'Wartet am Gasthaus auf den Bergführer'); else Y.tour.st = 'auf';
    if (t) { t.g = 0; for (const q of S.guests) if (q.gf === t.id && q !== g && Sim.gaeste.wartet(q)) q.wt = Math.max(q.wt, ZG.sammeln + 20); }   // ein Nachzügler: die Sammelzeit beginnt neu
    return true;
  }
  // Wanderer mit Ziel Gipfel (27_gaeste.js): Der Führer schließt sich an, wenn er frei ist; ohne ihn versteigt sich im Hochgebirge gelegentlich einer
  function stepGuests(S) {
    const Y = S.schafe;
    for (const g of S.guests) {
      if (g.cos) continue;
      anschluss(S, g);
      if (g.state === 'away' && !g.aw) {
        g.aw = 1;
        if (!g.gf && highland() && S.mode === 'endless' && Math.random() < ZG.accident * diff()) accident(g.id);
      }
      if (g.gf && g.aw && g.gs && !g.pd && g.state !== 'away') payGuide(S, g);   // g.gs: war wirklich am Seil (wer schon am Einstieg umkehrt, zahlt nichts)
      if (g.vs === 1 && g.state !== 'away') {   // kam ohne Hilfe zurück: verärgert und erschöpft
        g.vs = 3; g.mood = clamp((g.mood || 50) - 35, 0, 100);
        if (Sim.gaeste) Sim.gaeste.setReputation(Sim.gaeste.reputation() - ZG.repLoss);
        warn(`${g.name} hat sich allein vom Berg heruntergekämpft – im Tal wird man davon erzählen.`, 'warn');
      }
    }
    // Sammeln ohne Wartende (alle haben aufgegeben, der Führer ist verhindert): die Führung ist abgesagt
    if (Y.tour && Y.tour.st === 'sammeln' && !S.guests.some(q => q.gf === Y.tour.id && Sim.gaeste.wartet(q))) endTour(S, false);
    Y.lostG = Y.lostG.filter(id => { const g = S.guests.find(q => q.id === id); return g && g.vs === 1 && g.state === 'away'; });
  }
  const rescueFactor = () => (st().dogs.some(dogFit) ? 0.5 : 1) * (guide() ? 0.7 : 1);
  X.DUTIES.fuehrer = a => {
    const S = st(), Y = S.schafe, T = Y.trieb;
    if (Y.guide !== a.id) { a.duty = null; return null; }
    if (T && T.crew.includes(a.id)) return triebPlan(a);
    const t = Y.tour, berg = (Terrain.summit && Terrain.summit.name) || 'Hausberg';
    if (t && t.st === 'sammeln') {
      // Sammeln am Gasthaus: Wer das Warten aufgegeben hat (oder umgestimmt wurde), gehört nicht mehr dazu
      for (const q of S.guests) if (q.gf === t.id && !(q.state === 'walk' && q.then === 'exitN' && Sim.gaeste.wartet(q))) delete q.gf;
      for (const q of S.guests) anschluss(S, q);   // wer in diesem Augenblick aufgestanden ist, gehört schon dazu (stepGuests läuft nur zweimal je Sekunde)
      const ms = marschierer(S, t), m = treff(S, t);
      if (!ms.length || !m) { endTour(S, false); return [X.wait(1, titel(a))]; }
      if (dist2(a.x, a.z, m[0], m[1]) > 3) return [X.go(m[0], m[1], 'Holt seine Gäste am Gasthaus ab')];
      t.g = (t.g || 0) + 1;
      // Tischnachbarn, die noch essen und auch auf den Gipfel wollen: kurz warten, dann geht es ohne sie los
      const kommt = ms.length < ZG.max && S.guests.some(q => !q.tk && !q.cos && q.goal === 'gipfel' && !q.summited && q.state === 'eat' && ms.some(e => e.grp === q.grp));
      const da = ms.every(q => q.wx === undefined || dist2(q.x, q.z, q.wx, q.wz) < 0.8);   // alle stehen am Sammelpunkt
      for (const q of ms) q.wt = Math.max(q.wt, 10);   // solange er bei ihnen sammelt, läuft niemandem die Geduld ab
      if (t.g < ZG.treff || (!da && t.g < ZG.sammeln) || (kommt && t.g < ZG.gruppe)) return [X.wait(1, kommt ? 'Sammelt seine Gäste am Gasthaus – einer isst noch' : 'Sammelt seine Gäste am Gasthaus')];
      if (S.weather.type === 'storm' || S.weather.type === 'brewing' || (Sim.berg && Sim.berg.storm && Sim.berg.storm())) {   // bei dem Wetter geht er nicht los
        for (const q of ms) { delete q.gf; Sim.gaeste.absage(q); }
        endTour(S, false); warn('Der Bergführer sagt die Gipfeltour ab – das Wetter schlägt um. Die Gäste bleiben im Gasthaus.');
        return [X.wait(2, 'Sagt die Tour ab – das Wetter schlägt um')];
      }
      ms.sort((p, q) => dist2(p.x, p.z, a.x, a.z) - dist2(q.x, q.z, a.x, a.z));
      ms.forEach((q, i) => { q.mo = i + 1; });
      Sim.gaeste.aufbruch(ms); t.st = 'auf'; t.n = ms.length;
      return [X.wait(1, `Bricht mit ${ms.length === 1 ? 'seinem Gast' : 'seinen Gästen'} zum ${berg} auf`)];
    }
    if (t && t.st !== 'bergung') {
      // Gäste dieser Führung: am Berg (state 'away'), noch im Anmarsch zum Einstieg – oder schon wieder unten (dann ist die Führung vorbei)
      let ms = (S.guests || []).filter(q => q.gf === t.id && !q.pd), up = ms.filter(q => q.state === 'away');
      if (t.st === 'oben') {
        if (!up.length) { endTour(S, true); return [X.wait(1, 'Zurück von der Führung')]; }
        const k = stg(up[0]);   // den Platz vor der Seilschaft hält stepSeil
        return [X.wait(1, !k ? 'Führt Wanderer über den Grat' : k.ph === 'oben' ? (k.top ? `Am Gipfel (${berg}) – zeigt den Gästen die Berge ringsum` : 'Rastet mit den Gästen unter den Felsen') : k.ph === 'ab' ? 'Sichert die Seilschaft im Abstieg' : `Führt die Seilschaft auf den ${berg}`)];
      }
      // wer das Warten am Einstieg aufgegeben hat und allein eingestiegen ist, gehört nicht mehr dazu
      for (const q of up) { const k = stg(q); if (k && k.ph !== 'seil' && !q.seil) delete q.gf; }
      ms = ms.filter(q => q.gf === t.id); up = up.filter(q => q.gf === t.id);
      const los = ms.filter(q => q.state === 'walk' && q.then === 'exitN'), wartet = up.filter(q => stg(q));
      if (!up.length && !los.length) { endTour(S, true); return [X.wait(1, titel(a))]; }
      if (up.length && !wartet.length) { t.st = 'oben'; for (const q of up) q.gs = 1; return [X.wait(2, 'Führt Wanderer über den Grat')]; }   // ohne Gipfelanstieg (alter Spielstand): die Gäste sind „fort“
      // Anmarsch als Gruppe: Solange Gäste unterwegs sind und er bei ihnen ist, geht er im Gleichschritt vor ihnen her (stepMarsch)
      if (los.length && t.m) return [X.wait(1, `Führt ${los.length + up.length === 1 ? 'seinen Gast' : 'seine Gäste'} zum Einstieg`)];
      const base = Sim.gaeste.steigPos(BALANCE.gaeste.seilGap);   // sein Platz: eine Seillänge über dem Einstieg, vor den Gästen
      if (!base) return [X.wait(1, 'Führt Wanderer zum Hausberg')];   // kein Gipfelanstieg auf dieser Karte: wie früher mitgehen und unten warten
      if (dist2(a.x, a.z, base[0], base[1]) > 0.6) return zumEinstieg(a, base, wartet.length ? 'Steigt zu seinen Gästen am Einstieg auf' : 'Geht den Gipfelgehern voraus zum Einstieg');
      if (!wartet.length) return [X.wait(1, 'Wartet am Einstieg auf seine Gäste')];
      t.st = 'seil'; t.w = (t.w || 0) + 1;
      if (t.w < ZG.seilZeit || (los.length && t.w < ZG.sammeln)) return [X.wait(1, los.length ? 'Seilt die Gäste an und wartet auf Nachzügler' : 'Seilt seine Gäste an')];
      for (const q of los) delete q.gf;   // Nachzügler gehen allein
      for (const q of wartet) q.gs = 1;
      Sim.gaeste.seilschaft(wartet); t.st = 'oben'; t.n = wartet.length;
      return [X.wait(1, `Führt die Seilschaft auf den ${berg}`)];
    }
    if (t) {
      const g = (S.guests || []).find(q => q.id === t.g && q.state === 'away' && (q.vs === 1 || t.s === 2));
      if (!g) { Y.tour = null; delete a.roped; return [X.wait(1, titel(a))]; }
      if (t.s === 2) return [X.wait(1, `Bringt ${g.name} am Seil herunter`)];   // den Platz über dem Geborgenen hält stepSeil
      const k = stg(g), near = dist2(a.x, a.z, g.x, g.z) <= 3;
      if (!near) return k ? zumGast(a, g, 'Steigt auf, um einen Verstiegenen zu holen') : [X.go(g.x, g.z, 'Steigt auf, um einen Verstiegenen zu holen')];
      if (k && !k.halt) return [X.wait(0.5, `Ruft nach ${g.name}`)];   // der irrt noch weiter – dranbleiben
      if (!t.s) { t.s = 1; if (k) Sim.gaeste.halt(g, ZG.rescue + 30); return [X.anim('work', ZG.rescue * (S.dogs.some(dogFit) ? 0.5 : 1), k ? `Versorgt ${g.name} und seilt an` : `Sucht ${g.name} am Berg`, { fx: g.x, fz: g.z })]; }
      g.vs = 2; g.t = 0; g.mood = clamp((g.mood || 50) - 5, 0, 100);
      Sim.addStat('schafe.gerettet', 1); Bus.emit('guide:rescue', g, a);
      if (Sim.gaeste) Sim.gaeste.setReputation(Sim.gaeste.reputation() + 1);
      if (k) {   // am Seil hinunter: der Geborgene voraus, der Führer sichert von oben (kein Führerlohn: g.pd)
        g.gf = t.id; g.pd = 1; Sim.gaeste.seilschaft([g], true); t.s = 2;
        warn(Leute.frau(g) ? `${a.name} hat ${g.name} gefunden und bringt sie am Seil vom Berg herunter.` : `${a.name} hat ${g.name} gefunden und bringt ihn am Seil vom Berg herunter.`, 'good');
        return [X.wait(1, `Bringt ${g.name} am Seil herunter`)];
      }
      Y.tour = null;
      warn(`${a.name} hat ${g.name} wohlbehalten vom Berg geholt.`, 'good');
      return [X.wait(1, 'Bringt den Verstiegenen zurück')];
    }
    // ein Verstiegener geht vor (vom Joch gleich wieder hinauf, nicht erst heim)
    if (!X.isNight() && Y.lostG.length) { Y.tour = { id: S.nextId++, st: 'bergung', g: Y.lostG[0] }; return [X.wait(0.5, 'Macht sich bereit')]; }
    // nach der Tour: mit den Gästen zurück zum Gasthaus (stepHeim hält ihn hinter dem Letzten)
    if (Y.hz && heimLetzter(S, a)) return [X.wait(1, 'Bringt seine Gäste zurück zum Gasthaus')];
    // ohne Führung noch am Berg (die Gäste sind fort, die Bergung hat sich erledigt): erst über den Steig hinunter
    // – und vom Joch über den markierten Steig heim, nicht querfeldein über den Gletscher
    const R = Terrain.routes && Terrain.routes.gipfel;
    if (R && R.pts.length && Sim.berg && Sim.berg.pathTo && (!Terrain.inPlay(a.x, a.z) || ice(a.x, a.z) > 0.2 || (R.n0 > 0 && dist2(a.x, a.z, R.pts[R.n0][0], R.pts[R.n0][1]) < 8))) {
      let bi = 0, bd = 1e9; for (let i = 0; i < R.pts.length; i++) { const d = dist2(R.pts[i][0], R.pts[i][1], a.x, a.z); if (d < bd) { bd = d; bi = i; } }
      if (bi > 0 && bd < 14) return steigWeg(a, 0, R.pts[0], 'Steigt über den Steig ab');
    }
    if (X.isNight()) return null;   // nachts schläft auch der Bergführer (der Auftrag bleibt)
    if (Y.lostG.length) { Y.tour = { id: S.nextId++, st: 'bergung', g: Y.lostG[0] }; return [X.wait(0.5, 'Macht sich bereit')]; }
    if (X.gewitter()) return X.schutz(a);   // ohne Führung wartet auch er unter Dach
    const home = X.nearestB('wirtshaus', a.x, a.z) || folds()[0] || X.depot(a.x, a.z), d = home ? Sim.doorOf(home) : [a.x, a.z];
    return dist2(a.x, a.z, d[0] + 2, d[1] + 1) > 4 ? [X.go(d[0] + 2, d[1] + 1, titel(a))] : [X.wait(4, home && home.type === 'wirtshaus' ? 'Wartet auf Wanderer' : Leute.frau(a) ? 'Bergführerin – wartet auf Arbeit' : 'Bergführer – wartet auf Arbeit')];
  };

  // Wege des Führers am Gipfelanstieg: über den Steig (Sim.berg.pathTo), weil die Punkte jenseits der Spielfläche außerhalb des Wegegitters liegen
  X.ACTIONS.sfPi = a => { a.pi = 0; };
  const steigWeg = (a, i, ziel, s) => { const p = Sim.berg && Sim.berg.pathTo ? Sim.berg.pathTo(a.x, a.z, 'gipfel', i) : null; if (!p || !p.length) return [X.go(ziel[0], ziel[1], s)]; p.push([ziel[0], ziel[1]]); return [X.act('sfPi'), Object.assign(X.go(ziel[0], ziel[1], s), { path: p })]; };
  const zumEinstieg = (a, base, s) => steigWeg(a, (Terrain.routes && Terrain.routes.gipfel && Terrain.routes.gipfel.n0) || 0, base, s);
  function zumGast(a, g, s) {
    const pts = Terrain.routes.gipfel.pts; let bi = 0, bd = 1e9;
    for (let i = 0; i < pts.length; i++) { const d = dist2(pts[i][0], pts[i][1], g.x, g.z); if (d < bd) { bd = d; bi = i; } }
    return steigWeg(a, bi, [g.x + 0.8, g.z], s);
  }
  // Seilschaft: Der Führer geht eine Seillänge vor dem ersten Gast (im Abstieg über ihm) – jeden Schritt, damit der Abstand hält
  function stepSeil(S, t) {
    const a = S.schafe.guide ? Sim.getA(S.schafe.guide) : null; if (!a || !a.duty || a.duty.k !== 'fuehrer') return;
    let k = null;
    for (const g of S.guests) if (g.gf === t.id && g.seil) { const q = stg(g); if (q && q.slot && (!k || q.slot < k.slot)) k = q; }
    if (!k) return;
    const p = Sim.gaeste.steigPos(Math.max(0, k.d) + k.slot * BALANCE.gaeste.seilGap);
    a.x = p[0]; a.z = p[1]; a.hd = k.ph === 'ab' ? p[2] + Math.PI : k.ph === 'oben' ? Math.atan2(-a.x, -a.z) : p[2];
    a.anim = k.ph === 'oben' ? 'idle' : 'walk'; a.asleep = false; a.roped = true;
  }

  // --------------------------------- Trieb ---------------------------------
  // Der Trieb ist ein Trupp, der an einer festen Route entlangzieht: T.d = zurückgelegte Strecke. Herde, Hirten und Hund folgen dem Trupp;
  // die Route liegt im Spielstand (Speichern/Laden mitten im Trieb), nur die Längentabelle wird bei Bedarf neu berechnet.
  const CUM = new WeakMap();
  function cumOf(T) {
    let c = CUM.get(T.route); if (c) return c;
    c = [0]; for (let i = 1; i < T.route.length; i++) c.push(c[i - 1] + dist2(T.route[i - 1][0], T.route[i - 1][1], T.route[i][0], T.route[i][1]));
    CUM.set(T.route, c); return c;
  }
  function posAt(T, d, out) {
    const c = cumOf(T), R = T.route, n = R.length; d = clamp(d, 0, c[n - 1]);
    let i = 1; while (i < n - 1 && c[i] < d) i++;
    const seg = c[i] - c[i - 1] || 1, t = (d - c[i - 1]) / seg;
    out[0] = lerp(R[i - 1][0], R[i][0], t); out[1] = lerp(R[i - 1][1], R[i][1], t); out[2] = Math.atan2(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]);
    return out;
  }
  const passRoute = () => { const r = Terrain.route ? Terrain.route('pass') : null; return Array.isArray(r) && r.length >= 2 ? r : null; };
  function buildRoute(b, ziel) {
    const g = gate(b); let pts = [[g[0], g[1]]];
    if (ziel === 'pass') {
      let r = passRoute(); if (!r) return null;
      r = r.map(p => [p[0], p[1]]);
      const P = Terrain.pass; if (P && dist2(r[0][0], r[0][1], P.x, P.z) < dist2(r[r.length - 1][0], r[r.length - 1][1], P.x, P.z)) r.reverse();
      pts = pts.concat(Sim.findPath(g[0], g[1], r[0][0], r[0][1]), r.slice(1));
    } else {
      pts = pts.concat(Sim.findPath(g[0], g[1], Terrain.pathX(18), 18));
      for (let z = 23; z < X.VALLEY.z; z += 5) pts.push([Terrain.pathX(z), z]);
      pts.push([Terrain.pathX(X.VALLEY.z), X.VALLEY.z]);
    }
    return pts.filter((p, i) => !i || dist2(p[0], p[1], pts[i - 1][0], pts[i - 1][1]) > 0.05);
  }
  const danger = (x, z) => (Sim.berg && Sim.berg.danger ? Sim.berg.danger(x, z) : null) || { ice: ice(x, z), crevasse: 0, rockfall: 0, avalanche: 0 };
  const speedOf = (S, T, flockN) => ZT.speed * (T.dog ? ZT.dog : 1) * (T.guide ? ZT.guide : 1) * (1 + ZT.helper * Math.max(0, T.crew.length - 1 - (T.guide ? 1 : 0)))
    * (flockN ? 1 : ZT.empty) * (bad(S) ? ZT.bad : 1) * (X.isNight() ? ZT.night : 1);
  const helpersFree = S => S.agents.filter(a => !a.job && !a.duty && !a.arriving && a.base !== 'vroni' && !(a.sick > 0) && !(a.hp < 0.5));
  function plan(opt = {}) {
    const S = st(), Y = S.schafe, out = { ok: false, why: '', warn: [] };
    const b = (opt.von && Sim.getB(opt.von)) || folds().find(q => herdOf(q.id).length) || folds()[0];
    const fail = why => { out.why = why; return out; };
    if (!isFold(b) || !X.done(b)) return fail('Es gibt keine fertige Schäferei.');
    const route0 = passRoute(), ziel = opt.ziel || (route0 ? 'pass' : 'tal'), zweck = opt.zweck || 'verkauf';
    Object.assign(out, { von: b.id, ziel, zweck });
    if (Y.trieb) return fail('Es ist schon ein Trieb unterwegs.');
    if (!Sim.usable(b)) return fail('Die Schäferei ist beschädigt.');
    const crew = Sim.crewOf(b).filter(a => !a.arriving && !(a.sick > 0) && !(a.hp < 0.5) && (!a.duty || a.duty.k === 'feuer' || a.duty.k === 'eier'));
    if (!crew.length) return fail('Ohne Schäfer geht keine Herde auf den Weg.');
    if (ziel === 'pass' && !route0) return fail('Von dieser Alm führt kein Steig über einen Pass – die Herde geht über den Saumpfad ins Tal.');
    if (ziel !== 'pass' && ziel !== 'tal') return fail('Unbekanntes Ziel.');
    if (winter(S)) return fail(ziel === 'pass' ? 'Im Winter ist der Pass verschneit.' : 'Im Winter ist der Saumpfad verschneit.');
    if (ziel === 'pass' && Sim.berg && Sim.berg.passOpen && !Sim.berg.passOpen()) return fail('Der Pass ist gesperrt.');
    if (zweck === 'weide' && (ziel !== 'pass' || (S.seasons && S.season !== 'fruehling' && S.season !== 'sommer'))) return fail(ziel !== 'pass' ? 'Die Sommerweide liegt jenseits des Passes.' : 'Auf die Sommerweide zieht man im Frühling oder Sommer.');
    if (zweck === 'winter' && (ziel !== 'tal' || (S.seasons && S.season !== 'herbst'))) return fail(ziel !== 'tal' ? 'Das Winterquartier liegt im Tal.' : 'Ins Winterquartier zieht die Herde im Herbst.');
    if (!['verkauf', 'weide', 'winter', 'holen'].includes(zweck)) return fail('Unbekannter Zweck.');
    let n = 0, list = [];
    if (zweck === 'holen') {
      const there = Y.away.filter(o => o.wo === ziel).reduce((s, o) => s + o.n, 0), kauf = Math.max(0, Math.round(opt.kauf || 0));
      if (!there && !kauf) return fail(ziel === 'pass' ? 'Jenseits des Passes wartet keine Herde.' : 'Im Tal wartet keine Herde.');
      if (kauf * ZT.buyPrice > S.res.taler) return fail(`Zu wenig Taler für ${kauf} Schafe (${kauf * ZT.buyPrice}).`);
      if (kauf > DEF.sheep - sheepOf(b.id).length - Y.away.reduce((s, o) => s + (o.f === b.id ? o.n : 0), 0)) return fail('Im Pferch ist nicht genug Platz.');
      n = there + kauf; out.kauf = kauf;
    } else {
      list = herdOf(b.id).filter(s => s.st === 'g' && (zweck !== 'verkauf' || !(s.lamb > 0)));
      if (opt.n !== undefined) list = list.slice(0, Math.max(0, Math.round(opt.n)));
      n = list.length;
      if (!n) return fail(zweck === 'verkauf' ? 'Es sind keine ausgewachsenen Schafe bei der Herde.' : 'Es sind keine Schafe bei der Herde.');
      if (zweck === 'winter' && n * ZT.winterFee > S.res.taler) return fail(`Das Winterquartier kostet ${n * ZT.winterFee} Taler.`);
    }
    const route = buildRoute(b, ziel); if (!route || route.length < 2) return fail('Es gibt keinen Weg dorthin.');
    const T0 = { route }, len = cumOf(T0)[route.length - 1];
    const g = opt.fuehrer === false ? null : guide(), gOk = g && !Y.tour && !(g.sick > 0) && !(g.hp < 0.5) ? g : null;
    const dg = opt.hund === false ? null : dogOf(b.id), dOk = dogFit(dg) ? dg : null;
    const helfer = helpersFree(S).filter(a => !gOk || a.id !== gOk.id).slice(0, clamp(Math.round(opt.helfer || 0), 0, 2));
    const all = crew.concat(gOk ? [gOk] : [], helfer);
    const T1 = { dog: dOk ? dOk.id : 0, guide: gOk ? gOk.id : 0, crew: all.map(a => a.id) };
    const v = speedOf(S, T1, zweck === 'holen' ? 0 : n) / (bad(S) ? ZT.bad : 1) / (X.isNight() ? ZT.night : 1), vBack = speedOf(S, T1, zweck === 'holen' ? n : zweck === 'verkauf' ? 0 : 0) / (bad(S) ? ZT.bad : 1) / (X.isNight() ? ZT.night : 1);
    const dauer = ZT.gather + len / v + (ziel === 'tal' ? ZT.tal : ZT.deal) + len / vBack;
    // Gefahr der Strecke: Stichproben entlang der Route
    let risk = 0; const p = [0, 0, 0];
    for (let d = 0; d <= len; d += 12) { posAt(T0, d, p); const q = danger(p[0], p[1]); risk += (q.crevasse || 0) * (dOk || gOk ? ZT.secure * 4 : 1) + (q.rockfall || 0) * (gOk ? 0.5 : 1) + (q.ice || 0) * 0.2; }
    risk = risk * 12 / Math.max(60, len) + (dOk ? 0 : 0.12) + (bad(S) ? 0.5 : 0);
    const preis = ziel === 'pass' ? ZT.passPrice : ZT.talPrice;
    if (!dOk) out.warn.push('Ohne Hirtenhund verläuft sich unterwegs leichter ein Tier.');
    if (ziel === 'pass' && !gOk) out.warn.push('Ohne Bergführer ist der Steig über den Gletscher gefährlich – erst recht bei Nebel und Neuschnee.');
    if (bad(S) || stormy(S)) out.warn.push('Das Wetter ist schlecht – besser abwarten.');
    const back = S.clock + dauer / BALANCE.dayLength * 24;
    if (!S.frozenClock && back > Sim.nightFrom()) out.warn.push('Der Trieb kommt erst nach Einbruch der Nacht zurück.');
    return Object.assign(out, { ok: true, n, len: Math.round(len), dauer: Math.round(dauer), stunden: Math.round(dauer / BALANCE.dayLength * 24 * 10) / 10, crew: all.map(a => a.name), crewIds: T1.crew,
      hund: dOk ? dOk.name : '', hundId: T1.dog, fuehrer: gOk ? gOk.name : '', fuehrerId: T1.guide, preis: zweck === 'verkauf' ? preis : 0, erloes: zweck === 'verkauf' ? n * preis : 0,
      risiko: risk < 0.15 ? /*t*/'gering' : risk < 0.45 ? /*t*/'mittel' : /*t*/'hoch', route, list });
  }
  function start(opt = {}) {
    const S = st(), Y = S.schafe, p = plan(opt); if (!p.ok) return null;
    const b = Sim.getB(p.von), g = gate(b);
    const T = Y.trieb = { id: S.nextId++, f: b.id, ziel: p.ziel, zweck: p.zweck, n0: p.n, kauf: p.kauf || 0, crew: p.crewIds, dog: p.hundId, guide: p.fuehrerId, phase: 'sammeln', route: p.route,
      d: 0, len: cumOf(p)[p.route.length - 1], x: g[0], z: g[1], hd: 0, t: ZT.gather, lost: {}, hurt: 0, dec: null, decided: '', abbruch: false, reached: false, sold: 0, taler: 0, t0: S.t, prog: 0, wolf: false, night: false };
    for (const s of p.list) { s.c = T.id; s.in = false; s.hold = 0; }
    for (const id of T.crew) {
      const a = Sim.getA(id); if (!a) continue;
      if (id !== T.guide) { X.endDuty(a, 'trieb'); X.releaseHolds(a); if (a.wool) { storeWool(a.wool, a); delete a.wool; } a.carry = null; a.duty = { k: 'trieb' }; }
      a.plan = [];
    }
    const d = T.dog && getDog(T.dog); if (d) { d.tr = T.id; d.tg = 0; }
    if (p.zweck === 'winter') { const fee = p.n * ZT.winterFee; S.res.taler -= fee; Sim.addStat('schafe.kostgeld', fee); }
    if (p.kauf) S.res.taler -= p.kauf * ZT.buyPrice;
    Bus.emit('trieb:start', T);
    const wohin = p.ziel === 'pass' ? `über ${Terrain.pass && Terrain.pass.name ? 'das ' + Terrain.pass.name : 'den Pass'}` : 'ins Tal';
    warn(p.zweck === 'holen' ? `${p.crew[0]} bricht auf, die Herde ${p.ziel === 'pass' ? 'vom Pass' : 'aus dem Tal'} zu holen.` : `Der Trieb beginnt: ${plural(p.n, 'Schaf zieht', 'Schafe ziehen')} ${wohin}${p.fuehrer ? ', der Bergführer geht voran' : ''}${p.hund ? `, ${p.hund} hält die Herde beisammen` : ''}.`, 'good');
    return T;
  }
  const triebSheep = (S, T) => S.sheep.filter(s => s.c === T.id);
  function triebLoss(S, T, why) {
    const l = triebSheep(S, T); if (!l.length) return false;
    const s = l[Math.floor(Math.random() * l.length)];
    removeSheep(s, why); T.lost[why] = (T.lost[why] || 0) + 1; Bus.emit('trieb:loss', T, why, s);
    return true;
  }
  const lostSum = T => Object.keys(T.lost).reduce((s, k) => s + T.lost[k], 0);
  const LOSS_TEXT = { spalte: 'Ein Schaf ist in eine Gletscherspalte gestürzt', stein: 'Steinschlag! Ein Schaf wurde erschlagen', wetter: 'Im Schneetreiben ist ein Schaf verloren gegangen', verlaufen: 'Unterwegs hat sich ein Schaf verlaufen' };
  function tellLoss(T, why) { T.told = T.told || {}; if (T.told[why]) return; T.told[why] = 1; warn(LOSS_TEXT[why] + '.', 'warn'); }
  const shelterNear = (S, T) => S.buildings.find(b => b.type === 'unterstand' && Sim.usable(b) && dist2(b.x, b.z, T.x, T.z) < ZT.shelter) || null;
  function secured(x, z) {
    const S = st(), Y = S.schafe, T = Y.trieb;
    if (T && T.phase !== 'sammeln' && dist2(x, z, T.x, T.z) < 16 && (T.guide || (T.dog && dogFit(getDog(T.dog)) && !bad(S)))) return true;
    const a = guide(); return !!a && !!Y.tour && dist2(x, z, a.x, a.z) < 10;
  }
  function decide(k) {
    const S = st(), T = S.schafe.trieb; if (!T || !T.dec || !['umkehr', 'warten', 'weiter'].includes(k)) return false;
    T.dec = null; T.decided = k;
    if (k === 'umkehr') { if (T.phase === 'hin') { T.abbruch = true; T.phase = 'rueck'; } warn('Der Trieb kehrt um.'); }
    else if (k === 'warten') {
      const sh = shelterNear(S, T); T.prev = T.phase; T.phase = 'warten'; T.shelter = sh ? sh.id : 0;
      warn(sh ? 'Hirten und Herde drängen sich unter den Unterstand und warten das Wetter ab.' : 'Die Hirten halten die Herde zusammen und warten im Freien – ein Unterstand am Steig wäre jetzt Gold wert.');
    } else warn('Weiter, komme was wolle!');
    return true;
  }
  function abort() {
    const S = st(), T = S.schafe.trieb; if (!T || T.abbruch) return false;
    if (T.phase === 'sammeln') { T.abbruch = true; finish(S, T); return true; }
    if (T.phase === 'rueck') return false;
    if (T.phase === 'ziel' && T.reached) return false;
    T.abbruch = true; T.dec = null; T.phase = 'rueck'; warn('Der Trieb kehrt um.');
    return true;
  }
  function arrive(S, T) {
    const Y = S.schafe, l = triebSheep(S, T); T.reached = true;
    if (T.zweck === 'verkauf') {
      const price = Math.max(1, Math.round((T.ziel === 'pass' ? ZT.passPrice : ZT.talPrice) * rnd(0.9, 1.1)));
      T.sold = l.length; T.taler = l.length * price;
      for (const s of l) removeSheep(s, 'verkauf', true);
      S.res.taler += T.taler; Sim.addStat('sold.schafe', T.sold); Sim.addStat('earned.trieb', T.taler); Sim.addStat('earned', T.taler);
      warn(T.ziel === 'pass' ? `Am Joch übergeben: Die Bauern von drüben zahlen ${T.taler} Taler für ${plural(T.sold, 'Schaf', 'Schafe')}.` : `Am Markt im Tal: ${plural(T.sold, 'Schaf bringt', 'Schafe bringen')} ${T.taler} Taler.`, 'good');
    } else if (T.zweck === 'weide' || T.zweck === 'winter') {
      const wool = l.reduce((s, q) => s + q.w, 0) / (l.length || 1);
      for (const s of l) removeSheep(s, 'weide', true);
      if (l.length) Y.away.push({ f: T.f, n: l.length, wo: T.ziel, zweck: T.zweck, day: S.day, wool });
      T.sold = l.length;
      warn(T.zweck === 'weide' ? `${plural(l.length, 'Schaf bleibt', 'Schafe bleiben')} auf der Sommerweide jenseits des Passes. Hol sie im Herbst wieder herunter.` : `${plural(l.length, 'Schaf überwintert', 'Schafe überwintern')} im Tal. Hol sie im Frühjahr wieder herauf.`, 'good');
    } else {
      // holen: die Herde von drüben (samt Zuwachs von der Sommerweide) und gekaufte Tiere schließen sich an
      const b = Sim.getB(T.f); let n = 0, born = 0;
      for (const o of Y.away.filter(q => q.wo === T.ziel)) {
        const extra = o.zweck === 'weide' && S.day > o.day ? Math.round(o.n * ZT.weideLambs) : 0;
        for (let i = 0; i < o.n + extra; i++) newSheep(b || null, T.x + Math.random() * 3 - 1.5, T.z + Math.random() * 3 - 1.5, { c: T.id, wool: i < o.n ? (o.zweck === 'weide' ? 1 : o.wool || 0.3) : 0, lamb: i >= o.n });
        n += o.n; born += extra;
      }
      Y.away = Y.away.filter(q => q.wo !== T.ziel);
      for (let i = 0; i < T.kauf; i++) newSheep(b || null, T.x + Math.random() * 3 - 1.5, T.z + Math.random() * 3 - 1.5, { c: T.id });
      if (T.kauf) Sim.addStat('schafe.gekauft', T.kauf);
      if (born) Sim.addStat('schafe.laemmer', born);
      T.got = n + born + T.kauf;
      warn(`${plural(T.got, 'Schaf übernommen', 'Schafe übernommen')}${born ? ` – darunter ${plural(born, 'Lamm', 'Lämmer')} von der Sommerweide` : ''}. Jetzt geht es heim.`, 'good');
    }
    Bus.emit('trieb:arrive', T);
  }
  function finish(S, T) {
    const Y = S.schafe, b = Sim.getB(T.f);
    let back = 0;
    for (const s of S.sheep) if (s.c === T.id) { s.c = 0; back++; if (!b) s.f = 0; }
    for (const id of T.crew) { const a = Sim.getA(id); if (!a) continue; delete a.roped; if (a.duty && a.duty.k === 'trieb') a.duty = null; a.plan = []; }
    const d = T.dog && getDog(T.dog); if (d) d.tr = 0;
    const lost = lostSum(T), ok = T.reached && !T.abbruch;
    if (!T.reached) {   // nie angekommen: Kostgeld und Kaufgeld gehen nicht verloren
      if (T.zweck === 'winter') S.res.taler += T.n0 * ZT.winterFee;
      if (T.kauf) S.res.taler += T.kauf * ZT.buyPrice;
    }
    const res = { ok, abbruch: !!T.abbruch, ziel: T.ziel, zweck: T.zweck, n0: T.n0, n: T.zweck === 'holen' ? back : T.sold, back, sold: T.zweck === 'verkauf' ? T.sold : 0, lost, why: Object.assign({}, T.lost), taler: T.taler,
      hund: !!T.dog, fuehrer: !!T.guide, hurt: T.hurt, dauer: Math.round(S.t - T.t0), day: S.day };
    Y.trieb = null; Y.last = res; ANCH.delete(T.id);
    if (ok) { Sim.addStat('schafe.trieb', 1); Sim.addStat('schafe.trieb.' + T.ziel, 1); if (!lost) Sim.addStat('schafe.triebClean', 1); }
    if (lost) Sim.addStat('schafe.triebLost', lost);
    S.jobT = 0;
    warn(T.abbruch ? `Der Trieb ist abgebrochen – ${back ? plural(back, 'Schaf ist', 'Schafe sind') + ' wieder daheim' : 'die Hirten sind zurück'}${lost ? `, ${lost} verloren` : ''}.`
      : `Die Hirten sind zurück${T.zweck === 'verkauf' ? ` – ${T.taler} Taler in der Kasse` : T.zweck === 'holen' ? ` – mit ${plural(back, 'Schaf', 'Schafen')}` : ''}${lost ? `; ${plural(lost, 'Tier ging', 'Tiere gingen')} unterwegs verloren` : ' – ohne ein einziges Tier zu verlieren'}.`, lost > T.n0 / 4 || T.abbruch ? undefined : 'good');
    Bus.emit('trieb:end', res);
    return res;
  }
  const P3 = [0, 0, 0];
  function stepTrieb(T, dt, S) {
    const Y = S.schafe, b = Sim.getB(T.f), a = anchor(T.id);
    T.crew = T.crew.filter(id => { const q = Sim.getA(id); return q && (id === T.guide ? q.duty && q.duty.k === 'fuehrer' : q.duty && q.duty.k === 'trieb'); });
    if (T.guide && !T.crew.includes(T.guide)) T.guide = 0;
    if (T.dog && !dogFit(getDog(T.dog))) { const d = getDog(T.dog); if (!d) T.dog = 0; }
    const dogOk = T.dog && dogFit(getDog(T.dog)), n = triebSheep(S, T).length, moving = T.phase === 'hin' || T.phase === 'rueck';
    if (!T.crew.length && !T.lone) { T.lone = true; if (T.phase === 'hin' || T.phase === 'sammeln') T.abbruch = true; if (T.phase !== 'rueck') T.phase = T.phase === 'sammeln' ? 'sammeln' : 'rueck'; T.dec = null; warn('Die Herde ist ohne Hirten unterwegs! Sie findet nur mit Verlusten heim.', 'warn'); }
    if (T.phase === 'sammeln') {
      const g = b ? gate(b) : T.route[0]; T.x = g[0]; T.z = g[1]; T.t -= dt;
      const ready = T.crew.every(id => { const q = Sim.getA(id); return dist2(q.x, q.z, g[0], g[1]) < 5; });
      if (T.abbruch) { finish(S, T); return; }
      if (T.t <= 0 || (ready && T.t < ZT.gather - 4)) { T.phase = 'hin'; for (const id of T.crew) { const q = Sim.getA(id); if (q) q.plan = []; } }
      circle(a, T.x, T.z, 2.5, true); return;
    }
    // Wettersturz: der Spieler entscheidet – umkehren, abwarten oder weiter
    const storm = bad(S);
    if (!storm) T.decided = '';
    if (storm && moving && !T.dec && !T.decided && !T.lone) {
      T.dec = { t: ZT.decide }; Bus.emit('trieb:decide', T);
      warn(`${Y.sturz > 0 ? 'Wettersturz' : 'Gewitter'} über dem Trieb! Umkehren, abwarten oder weiterziehen? (Schäferei anwählen)`, 'warn');
    }
    if (T.dec) { T.dec.t -= dt; if (T.dec.t <= 0) decide(T.guide || shelterNear(S, T) ? 'warten' : T.phase === 'hin' && T.d < T.len / 2 ? 'umkehr' : 'warten'); }
    if (T.phase === 'warten' && !storm) { T.phase = T.prev || 'hin'; T.shelter = 0; warn('Das Wetter hat sich verzogen – der Trieb zieht weiter.', 'good'); }
    if (T.phase === 'ziel') { T.t -= dt; if (T.t <= 0) T.phase = 'rueck'; }
    const halt = !!T.dec || T.phase === 'warten' || T.phase === 'ziel';
    if (!halt) {
      const v = speedOf(S, T, n) * (T.lone ? 0.8 : 1);
      if (T.phase === 'hin') { T.d = Math.min(T.len, T.d + v * dt); if (T.d >= T.len) { T.phase = 'ziel'; T.t = T.ziel === 'tal' ? ZT.tal : ZT.deal; arrive(S, T); } }
      else { T.d = Math.max(0, T.d - v * dt); if (T.d <= 0) { finish(S, T); return; } }
      const fr = T.phase === 'rueck' ? 1 - T.d / T.len / 2 : T.d / T.len / 2, step = Math.floor(fr * 10);
      if (step > T.prog) { T.prog = step; Bus.emit('trieb:progress', T, fr); }
    }
    posAt(T, T.d, P3); T.x = P3[0]; T.z = P3[1]; T.hd = T.phase === 'rueck' ? P3[2] + Math.PI : P3[2];
    circle(a, T.x, T.z, halt ? 3.5 : 2.6, !halt);
    // Gefahren unterwegs (nur solange Tiere dabei sind)
    const D = danger(T.x, T.z), sec = !!(T.guide || (dogOk && !storm)), white = storm || (Sim.berg && Sim.berg.snow ? Sim.berg.snow() > 0.7 : false), k = diff() * dt;
    if (n && S.mode !== 'menu') {
      const sheltered = T.phase === 'warten' && T.shelter, f = Math.min(2, n / 15);
      if (!halt) {
        if (D.crevasse > 0 && Math.random() < ZT.crev * D.crevasse * (sec ? ZT.secure : ZT.crevOff) * (white && !T.guide ? ZT.whiteout : 1) * f * k && triebLoss(S, T, 'spalte')) tellLoss(T, 'spalte');
        if (D.rockfall > 0 && Math.random() < ZT.rock * D.rockfall * (T.guide ? 0.5 : 1) * f * k && triebLoss(S, T, 'stein')) {
          tellLoss(T, 'stein');
          if (Sim.kampf && Math.random() < (T.guide ? 0.15 : 0.4) && T.crew.length) { const q = Sim.getA(T.crew[Math.floor(Math.random() * T.crew.length)]); if (q && (q.hp === undefined || q.hp > 0.45)) { Sim.kampf.hurtAgent(q, ZT.rockHurt, 'steinschlag'); T.hurt++; } }
        }
        if (Math.random() < ZT.stray * (dogOk ? Z.strayDog : 1) * (T.lone ? 4 : 1) * (X.isNight() ? 2 : 1) * f * k && triebLoss(S, T, 'verlaufen')) tellLoss(T, 'verlaufen');
      }
      if (storm && !sheltered && Math.random() < ZT.storm * (halt ? 0.15 : 1) * (dogOk ? 0.7 : 1) * (T.guide ? 0.8 : 1) * f * k && triebLoss(S, T, 'wetter')) tellLoss(T, 'wetter');
    }
    // Kälte: Im Wettersturz friert, wer keinen Lodenjanker trägt (unter dem Unterstand nicht)
    if (storm && Y.sturz > 0 && !(T.phase === 'warten' && T.shelter) && Sim.kampf) {
      T.fr = (T.fr || 0) + dt * (halt ? 0.5 : 1);   // wer sich zusammenkauert und wartet, friert langsamer
      if (T.fr >= ZT.frostEvery) { T.fr = 0; for (const id of T.crew) { const q = Sim.getA(id); if (q && !q.loden && (q.hp === undefined || q.hp > 0.5)) { Sim.kampf.hurtAgent(q, ZT.frost * diff(), 'kaelte'); T.hurt++; } } }
    }
    if (!T.night && X.isNight() && !halt) { T.night = true; warn('Die Nacht bricht über dem Trieb herein – im Dunkeln geht es langsam, und leicht verläuft sich ein Tier.', 'warn'); }
    // Wölfe: im Endlosspiel lauert dem Trieb manchmal ein Rudel auf
    if (!T.wolf && S.mode === 'endless' && Sim.kampf && n && T.phase === 'hin' && T.d > T.len * 0.4 && !Sim.kampf.threat()) {
      T.wolf = true;
      if (Math.random() < ZT.wolf * Sim.diff('raids') && Terrain.inPlay(T.x, T.z)) {
        posAt(T, Math.min(T.len, T.d + 30), P3);
        if (!X.blocked(P3[0], P3[1]) && Terrain.inPlay(P3[0], P3[1])) { Sim.kampf.spawn('wolf', 2, { x: P3[0], z: P3[1], quiet: true }); warn('Wölfe lauern dem Trieb auf!', 'warn'); }
      }
    }
    // Hirten und Führer ziehen mit dem Trupp: Führer voran, Schäfer hinter der Herde, Helfer an den Flanken
    const go = !halt, ic = ice(T.x, T.z) > 0.15 || D.crevasse > 0;
    for (let i = 0; i < T.crew.length; i++) {
      const q = Sim.getA(T.crew[i]); if (!q) continue;
      const lead = q.id === T.guide, off = lead ? 6 : i === 0 || (T.guide && i === 1 && T.crew[0] === T.guide) ? -5.5 : (i % 2 ? 2 : -2), dir = T.phase === 'rueck' ? -1 : 1;
      posAt(T, T.d + off * dir, P3);
      const side = lead || off === -5.5 ? 0 : (i % 2 ? 2.4 : -2.4);
      q.x = P3[0] + Math.cos(P3[2]) * side; q.z = P3[1] - Math.sin(P3[2]) * side; q.hd = T.hd; q.asleep = false;
      q.anim = go ? 'walk' : 'idle';
      if (T.guide && ic) q.roped = true; else delete q.roped;
    }
  }
  const triebStatus = () => {
    const S = st(), T = S.schafe.trieb; if (!T) return null;
    const n = triebSheep(S, T).length, v = speedOf(S, T, n) || 1;
    const rest = T.phase === 'sammeln' ? T.t + T.len / v * 2 : T.phase === 'hin' ? (T.len - T.d) / v + T.len / v : T.phase === 'ziel' ? T.t + T.len / v : T.d / v;
    return { phase: T.phase, ziel: T.ziel, zweck: T.zweck, von: T.f, frac: T.phase === 'sammeln' ? 0 : T.phase === 'rueck' ? 1 - T.d / T.len / 2 : T.d / T.len / 2, n, n0: T.n0, lost: lostSum(T), why: T.lost, eta: Math.round(rest),
      decision: T.dec ? { t: T.dec.t, shelter: !!shelterNear(S, T) } : null, secured: secured(T.x, T.z), crew: T.crew.length, hund: !!T.dog, fuehrer: !!T.guide, x: T.x, z: T.z, abbruch: !!T.abbruch, sold: T.sold, taler: T.taler };
  };
  const TEXT = { sammeln: 'Sammelt die Herde am Pferch', hin: 'Treibt die Herde', ziel: 'Verhandelt', rueck: 'Auf dem Heimweg', warten: 'Wartet das Wetter ab' };
  function triebPlan(a) {
    const S = st(), T = S.schafe.trieb;
    if (!T || !T.crew.includes(a.id)) { if (a.duty && a.duty.k === 'trieb') a.duty = null; return null; }
    if (T.phase === 'sammeln') { const b = Sim.getB(T.f), g = b ? gate(b) : T.route[0]; if (dist2(a.x, a.z, g[0], g[1]) > 3.5) return [X.go(g[0] + (a.id % 3) - 1, g[1] + 1.5, 'Geht zum Sammelplatz am Pferch')]; return [X.wait(1, TEXT.sammeln)]; }
    const s = T.dec ? 'Berät sich: umkehren oder abwarten?' : T.phase === 'hin' ? (a.id === T.guide ? 'Führt den Trieb an' : T.ziel === 'pass' ? 'Treibt die Herde zum Pass' : 'Treibt die Herde ins Tal') : T.phase === 'ziel' ? (T.ziel === 'tal' ? 'Am Markt im Tal' : 'Übergibt die Herde am Joch') : TEXT[T.phase];
    return [{ k: 'wait', t: 1.2, s }];
  }
  X.DUTIES.trieb = triebPlan;
  X.DUTY_END.trieb = a => { const T = st().schafe.trieb; delete a.roped; if (T) T.crew = T.crew.filter(q => q !== a.id); };

  // ----------------------------- Winter und Heu ----------------------------
  // Im Winter steht die Herde im Pferch und frisst Heu aus dem gemeinsamen Vorrat (2a_jahr.js) – deutlich weniger als die Kühe.
  function stepWinter(S, dh) {
    if (!winter(S)) { for (const b of folds()) if (b.fl && b.fl.hu > 0) b.fl.hu = Math.max(0, b.fl.hu - dh / 24); S.schafe.hay = 0; return; }
    const day = dh / 24, per = Z.hayPerDay * Sim.diff('hay');
    for (const b of folds()) {
      const n = sheepOf(b.id).length; if (!n) continue;
      const fl = flk(b), need = n * per * day;
      if ((S.res.heu || 0) >= need) { S.res.heu -= need; fl.hu = Math.max(0, fl.hu - day); }
      else {
        fl.hu += day / Z.starveDays * Math.max(1, n / 5);
        if (!S.schafe.hay) { S.schafe.hay = 1; warn('Für die Schafe ist kein Heu mehr da – sie hungern im Pferch!', 'warn'); }
        if (fl.hu >= 1) { fl.hu = 0; if (lose(1, 'hunger', { f: b.id })) { warn('Ein Schaf ist im Winterpferch verhungert.', 'warn'); if (Sim.kadaver) Sim.kadaver.add('kuh', gate(b)[0], gate(b)[1] + 2, { name: 'einem Schaf', cause: 'hunger' }); } }
      }
    }
    if (S.res.heu < 1e-6) S.res.heu = 0;
  }
  // Heubedarf der Schafe je Wintertag – das Jahr-Modul rechnet ihn in seine Vorschau ein (Sim.jahr.eaters)
  if (Sim.jahr && Sim.jahr.eaters) Sim.jahr.eaters.push(S => (S.sheep || []).length * Z.hayPerDay * Sim.diff('hay'));
  Bus.on('season', (now, was) => {
    const S = st(); if (!S || !S.schafe || !S.seasons) return;
    const Y = S.schafe;
    if (now === 'fruehling') { lambs(); if (Y.away.some(o => o.wo === 'tal')) warn('Die Herde im Tal hat gut überwintert – schick den Schäfer, sie heraufzuholen (Schäferei anwählen).'); }
    if (now === 'herbst' && Y.away.some(o => o.wo === 'pass')) warn('Der Sommer ist um: Hol die Herde von der Sommerweide über den Pass zurück, bevor der Winter das Joch sperrt (Schäferei anwählen).', 'warn');
    if (now === 'herbst' && S.sheep.length) warn(`Herbst: Die Schafe sind schurreif. Über den Winter brauchen deine ${S.sheep.length} Schafe etwa ${Math.ceil(S.sheep.length * Z.hayPerDay * Sim.diff('hay') * SEASONS.winter.days)} Heu.`);
    if (now === 'sommer' && S.sheep.length) warn('Frühsommer: Zeit für die Schur – der Schäfer greift zur Schere.');
  });

  // ------------------------------ Einhängen --------------------------------
  const init = S => {
    if (!Array.isArray(S.sheep)) S.sheep = [];
    if (!Array.isArray(S.dogs)) S.dogs = [];
    if (!S.schafe || typeof S.schafe !== 'object') S.schafe = {};
    const Y = S.schafe;
    for (const k of ['away', 'cars', 'lostG']) if (!Array.isArray(Y[k])) Y[k] = [];
    for (const k of ['guide', 'tour', 'trieb', 'last']) if (Y[k] === undefined) Y[k] = null;
    for (const k of ['sturz', 'alarm', 'heat', 'wolfT', 'tick']) if (typeof Y[k] !== 'number') Y[k] = 0;
    if (Y.janker === undefined) Y.janker = true;
    if (typeof Y.clock !== 'number') Y.clock = S.clock;
    if (typeof Y.burned !== 'number') Y.burned = (S.stats && S.stats['burned.bretter']) || 0;
    if (typeof Y.heatT !== 'number') Y.heatT = S.heatT || 0;
    for (const k of ['wolle', 'loden']) { if (S.res[k] === undefined) S.res[k] = 0; if (S.trader && S.trader.prices && S.trader.prices[k] === undefined) S.trader.prices[k] = BALANCE.prices[k]; }
    ANCH.clear();
  };
  Sim.hooks.newGame.push((S, mission) => {
    init(S);
    const m = mission.start || {};
    if (m.sheep) { const b = S.buildings.find(q => q.type === 'schaeferei'); if (b) { flk(b).m = 'graze'; const g = gate(b); b.fl.x = g[0]; b.fl.z = g[1] + 6; add(m.sheep, { f: b.id }); if (m.dog) addDog(b.id); } }
  });
  Sim.hooks.migrate.push(init);
  Bus.on('state:new', () => ANCH.clear());
  Sim.hooks.demolish.push((b, destroyed) => {
    const S = st(); if (!S.sheep) return;
    if (b.type === 'webstube' && b.loom) { S.res.wolle += Z.weave.wolle; delete b.loom; }
    if (b.type !== 'schaeferei') return;
    // Herde und Hund ziehen in eine andere Schäferei mit Platz; für den Rest ist kein Pferch mehr da
    let lost = 0;
    const others = S.buildings.filter(o => o !== b && o.type === 'schaeferei' && o.prog >= 1);
    for (const s of sheepOf(b.id)) {
      const o = others.find(q => room(q) > 0);
      if (o) { s.f = o.id; s.in = false; if (s.st === 'g' && !s.c) { s.x = flk(o).x + Math.random() * 2; s.z = flk(o).z + Math.random() * 2; } } else if (s.c && S.schafe.trieb && s.c === S.schafe.trieb.id) s.f = 0; else { removeSheep(s, 'abriss'); lost++; }
    }
    for (const o of S.schafe.away) if (o.f === b.id) o.f = others[0] ? others[0].id : 0;
    // Trupps, die noch im Anstieg sind, gehen zur neuen Schäferei ihrer Tiere (oder lösen sich auf); ein laufender Trieb kehrt dorthin heim
    S.schafe.cars = S.schafe.cars.filter(c => {
      if (c.f !== b.id) return true;
      const q = S.sheep.find(x => x.c === c.id), o = q && Sim.getB(q.f);
      if (!o) { for (const x of S.sheep) if (x.c === c.id) x.c = 0; ANCH.delete(c.id); return false; }
      const g = gate(o); c.f = o.id; c.path = Sim.findPath(c.x, c.z, g[0], g[1]); c.pi = 0; return true;
    });
    const T = S.schafe.trieb; if (T && T.f === b.id && others[0]) T.f = others[0].id;
    const d = dogOf(b.id); if (d) { const o = others.find(q => !dogOf(q.id)); if (o) d.f = o.id; else { S.dogs.splice(S.dogs.indexOf(d), 1); Bus.emit('dog:gone', d); } }
    ANCH.delete(b.id);
    if (lost) warn(`${plural(lost, 'Schaf ist', 'Schafe sind')} ohne Pferch davongelaufen.`, 'warn');
  });
  function stepCars(dt, S) {
    const Y = S.schafe;
    for (let i = Y.cars.length - 1; i >= 0; i--) {
      const c = Y.cars[i], a = anchor(c.id);
      const done = X.follow(c, c.path, 2.1, dt, 1.4); circle(a, c.x, c.z, 2, true);
      if (!done) continue;
      const b = Sim.getB(c.f);
      for (const s of S.sheep) if (s.c === c.id) { s.c = 0; if (!b) s.f = 0; }
      Y.cars.splice(i, 1); ANCH.delete(c.id);
    }
  }
  // Herrenlose Schafe (Schäferei weg, während sie unterwegs waren) nimmt die nächste Schäferei mit Platz auf; sonst verlaufen sie sich
  function adopt(S) {
    for (let i = S.sheep.length - 1; i >= 0; i--) {
      const s = S.sheep[i]; if (s.f && Sim.getB(s.f)) continue;
      if (s.c) continue;
      const o = folds().find(q => room(q) > 0);
      if (o) { s.f = o.id; s.st = 'g'; } else removeSheep(s, 'verlaufen');
    }
  }
  Sim.hooks.update.push((dt, S) => {
    const Y = S.schafe; if (!Y) return;
    let dh = S.frozenClock ? 0 : S.clock - Y.clock; if (dh < 0) dh += 24; if (dh > 0.5) dh = 0; Y.clock = S.clock;
    Y.tick -= dt;
    const slow = Y.tick <= 0; if (slow) Y.tick = 0.5;
    if (Y.sturz > 0) Y.sturz = Math.max(0, Y.sturz - dt);
    if (Y.alarm > 0) Y.alarm = Math.max(0, Y.alarm - dt);
    if (Y.wolfT > 0) Y.wolfT -= dt;
    if (slow) {
      stepJanker(S); stepLooms(S);
      if (S.guests && (S.guests.length || Y.lostG.length)) stepGuests(S);
      // Führung ohne Führer (gestorben, fortgezogen, Auftrag von anderer Seite genommen): beenden – die Gäste kehren um
      if (Y.tour) { const a = Y.guide ? Sim.getA(Y.guide) : null; if (!a || !a.duty || (a.duty.k !== 'fuehrer' && !(a.duty.back && a.duty.back.k === 'fuehrer'))) endTour(S, false); }
      Y.dh = (Y.dh || 0) + dh; if (Y.dh > 0.02 || !S.sheep.length) { stepWinter(S, Y.dh); Y.dh = 0; }
    } else Y.dh = (Y.dh || 0) + dh;
    if (Y.tour && (Y.tour.st === 'oben' || Y.tour.s === 2) && S.guests) stepSeil(S, Y.tour);
    if (Y.tour && Y.tour.st === 'auf' && S.guests && Sim.gaeste && Sim.gaeste.voraus) stepMarsch(S, Y.tour, dt);
    if (Y.hz && S.guests) stepHeim(S, dt);
    if (!S.sheep.length && !S.dogs.length && !Y.trieb) return;
    if (slow) {
      for (const b of S.buildings) if (b.type === 'schaeferei' && b.prog >= 1) { control(b, S, 0.5); const fl = b.fl; if (fl.pan > 0) fl.pan -= 0.5; }
      adopt(S);
      for (let i = S.sheep.length - 1; i >= 0; i--) { const s = S.sheep[i]; if (s.st === 's' && s.t > Z.strayLost * (highland() ? 1 : 1.5) && S.mode !== 'menu') { removeSheep(s, 'verlaufen'); if (!S.flags.schafWeg) { S.flags.schafWeg = true; warn('Ein verlaufenes Schaf ist nicht wiedergekommen. Der Schäfer – oder ein Hirtenhund – holt Streuner rechtzeitig zurück.', 'warn'); } } }
    }
    for (const b of S.buildings) if (b.type === 'schaeferei' && b.prog >= 1) stepFlock(b, dt, S);
    if (Y.cars.length) stepCars(dt, S);
    if (Y.trieb) stepTrieb(Y.trieb, dt, S);
    for (let i = 0; i < S.sheep.length; i++) stepSheep(S.sheep[i], dt, S);
    for (const d of S.dogs) stepDog(d, dt, S);
    if (S.dogs.length && S.cows.length) dogCows(dt, S);
    if (S.foes && S.foes.length && S.sheep.length) stepFoes(dt, S);
  });

  Sim.schafe = { flock, buy, buyBlock, sell, slaughter, shear, shearSeason, keep: (id, on) => { const b = Sim.getB(id); if (!isFold(b)) return false; b.keep = !!on; st().schafe.tick = 0; return true; },
    dog: getDog, dogs: () => st().dogs, buyDog, addDog, dogBlock, dogMode, guide, setGuide, guideBlock, tour: () => st().schafe.tour, accident, lostGuests: () => st().schafe.lostG.slice(),
    trieb: { plan: opt => { const p = plan(opt); delete p.list; delete p.route; return p; }, start, abort, status: triebStatus, decide, last: () => st().schafe.last },
    away: () => st().schafe.away, secured, rescueFactor, janker, setJanker: on => { st().schafe.janker = !!on; }, add, lose, lambs, scatter, wettersturz, room: id => { const b = Sim.getB(id); return isFold(b) ? room(b) : 0; },
    gate, PEN };
})();
