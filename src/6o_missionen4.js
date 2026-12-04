// ---------------------------------------------------------------------------
// MISSIONEN der Kampagne IV „Schmugglerwaren“. Steuerung: 70_tutorial.js, Muster: 6c_missionen.js / 6m_missionen2.js, Spielteil: 2i_schmuggel.js.
//
//   grenze       Die Grenze          Kraxenkammer, Schwärzerbuch, Kundschafter, Ausguck, der erste Gang · die Streife und ihr Sichtkegel
//   salz         Salz bei Nacht      Tausch statt Taler, der Hehler, Mond und Nebel, abwerfen oder rennen · Vollmond, ein Knecht im Arrest, satter Salzmarkt
//   versteck     Das Versteck        Verdacht, Almkreuz, doppelter Boden, Felsnische, Etappen · Zeuge, Finanzer in Zivil, die erste Hausdurchsuchung
//   doppelspiel  Doppeltes Spiel     Hinhalten, Schmieren, Konkurrenz · WAHL: verraten, schmieren oder List (Lockvogel) – je mit eigener Folge; eine Falle
//   bande        Die Bande           Helfer aus dem Tal, Ablenkung, Verräter · WAHL: schleichen oder durchbrechen – nach dem Gefecht die Warnung des Militärs
//   zoellner     Der Zöllner         Oberaufseher Griesbacher · WAHL: kaufen, bloßstellen (Versetzung) oder den Posten ausheben – dann kommt der Soldatentrupp
//   ueberberge   Über alle Berge     Hochgebirge, der letzte Coup über das Schafjoch, Wettersturz · DREI SCHLÜSSE: reinwaschen, kämpfen oder fortgehen
//
// Schauplatz der Missionen 1–6 ist Vronis Alm, wie die Kampagne II sie hinterlässt (bekannte, geprüfte Bauplätze; Gasthaus für den Finanzer in Zivil und
// den Ausschank unter der Hand, Kapelle als Treffpunkt des Hehlers) – die Grenze läuft dort als Bogen am Nordrand. Die Schlussmission spielt auf der
// Jochalm im Hochgebirge (mission.map), wo der Pass der Übergang ist. Schwierigkeit überall 'normal'; Ereignisse kommen aus dem Drehbuch
// (Sim.schmuggel.trigger/raid/milFrist …), der Dienstplan der Streifen läuft dazu wie im freien Spiel.
//
// Missionszustand in S.flags (Vorsatz k4): k4tausch, k4helfer, k4dunkel (Gang bei schlechter Sicht), k4depot (Gang in die Felsnische), k4etappe (aus der Nische
//   geholt), k4lock (gefilzte Lockvögel), k4ablenk, k4razzia (beendete Hausdurchsuchungen), k4fund (davon mit Fund), k4mil (letzte Phase des Militärs),
//   k4posten, k4weg (gewählter Weg: 'verrat' | 'geld' | 'list' | 'gewalt'), k4ende ('rein' | 'bande' | 'fort'), k4falle, k4best (Stand „bestochen“),
//   k4raz (Stand „Razzien ohne Fund“), k4n (Zähler der Wiederholungsrazzia), k4t (Zeitmarke des Drehbuchs), k4warn (Vorwarnung „Ware liegt offen“ je Durchsuchung), k4faehrte (1 = Falschmeldung liegt vor, 2 = Griesbacher ist ihr gefolgt)
// Durchsuchungen, die das Drehbuch als Teil eines Lösungswegs schickt (Falschmeldung beim Zöllner, hingehaltene Razzia und Rache der Brandner im
//   „Doppelten Spiel“), laufen „blind“ (Sim.schmuggel.raid({ blind: true })): Sie finden sicher, was offen liegt, aber kein Versteck – wer sauber spielt,
//   scheitert nicht am Würfel. Alle übrigen Razzien (Griesbachers Antrittsbesuch, „Das Versteck“) würfeln wie im freien Spiel nach Güte des Verstecks.
// Wo sich Wege trennen, sind Einleitung, Zieltext und Abschluss eines Schritts Getter: Sie lesen S.flags.k4weg zur Laufzeit.
// ---------------------------------------------------------------------------
PORTRAITS.griesbacher = 'Oberaufseher Griesbacher';

(() => {
  const M = Sim.schmuggel, K4 = ['grenze', 'salz', 'versteck', 'doppelspiel', 'bande', 'zoellner', 'ueberberge'];
  const mine = S => !!S && S.mode === 'tutorial' && K4.includes(S.mission) && !!S.flags;
  const sw = k => Sim.stat('schmuggel.' + k);
  const brought = () => M.WAREN.reduce((n, k) => n + sw('ware.' + k), 0);
  const sold = () => M.WAREN.reduce((n, k) => n + sw('verkauft.' + k), 0);
  const offen = S => M.WAREN.reduce((n, k) => n + Math.floor(S.res[k] || 0), 0);
  const cnt = (v, n) => `${Math.min(Math.floor(v), n)} / ${n}`;
  const toast = (text, kind) => Bus.emit('toast', text, kind);
  const MIL_AUS = ['abgesagt', 'abgewehrt', 'stillgehalten', 'abgezogen'];

  // ------------------------------ Was die Missionen mitschreiben ------------------------------
  Bus.on('schmuggel:run', r => {
    const S = Sim.S; if (!mine(S) || !r) return;
    if (r.art !== 'gang') return;
    if (Object.keys(r.zahl.res).length) S.flags.k4tausch = true;
    if (r.hn > 0) S.flags.k4helfer = true;
    if (M.lage().sicht < 12) S.flags.k4dunkel = true;
  });
  Bus.on('schmuggel:home', r => {
    const S = Sim.S; if (!mine(S) || !r) return;
    const got = Object.keys(r.heim || {}).some(k => r.heim[k] > 0), zb = r.ziel && Sim.getB(r.ziel);
    if (r.art === 'gang' && got && zb && BUILDINGS[zb.type].depot) S.flags.k4depot = true;
    if (r.art === 'holen' && got) S.flags.k4etappe = true;
    if (r.art === 'lock') {
      S.flags.k4ablenk = true;
      // Mission „Doppeltes Spiel“: Wer die Streife eine leere Kraxe filzen lässt, macht sie im Tal zum Gespött (höchstens zweimal)
      if (S.mission === 'doppelspiel' && r.m.some(m => m.kontr) && (S.flags.k4lock || 0) < 2) {
        S.flags.k4lock = (S.flags.k4lock || 0) + 1; M.addSuspicion(-12, 'list');
        toast('Die Streife hat eine leere Kraxe gefilzt – und im Tal lacht man über die Finanzer. Der Verdacht sinkt.', 'good');
      }
    }
  });
  Bus.on('schmuggel:raidEnd', (rz, found) => {
    const S = Sim.S; if (!mine(S)) return; S.flags.k4razzia = (S.flags.k4razzia || 0) + 1; if (found) S.flags.k4fund = (S.flags.k4fund || 0) + 1;
    // „Der Zöllner“, Weg List: Der falsche Tipp ist verpufft, weil etwas offen lag – sagen, woran es lag und wie es weitergeht
    if (found && S.mission === 'zoellner' && rz && rz.blind && !S.flags.k4weg) toast('Griesbacher hat etwas gefunden – weil es offen im Lager lag oder ein Gang mitten in die Durchsuchung hineinlief. Der Tipp war umsonst. In zwei Tagen hört er dir noch einmal zu; oder du nimmst einen der anderen Wege.', 'warn');
  });
  Bus.on('schmuggel:militaer', phase => { const S = Sim.S; if (mine(S)) S.flags.k4mil = phase; });
  Bus.on('schmuggel:posten', () => { const S = Sim.S; if (mine(S)) S.flags.k4posten = true; });

  // „Hier weiterspielen“ nach einem Sieg: Die Obrigkeit ist nicht versöhnt, aber sie rückt nicht am nächsten Morgen an. Der Blutzoll sinkt auf
  // höchstens 3 (klingt ohne neues Gefecht in drei Tagen ab), die Eskalation beginnt wieder beim kleinen Trupp und ruht vier Tage, eine laufende
  // Frist oder Hausdurchsuchung ist erledigt, der Verdacht liegt höchstens bei 45, und das Almrecht bekommt eine frische Weste.
  Sim.hooks.endless.push(S => {
    const s = S.schmuggel; if (!s || !s.on || !K4.includes(S.mission)) return;
    M.setBlood(Math.min(M.blood(), 3));
    if (s.mil.st !== 'da') { s.mil.st = 'ruhe'; s.mil.t = 0; }
    s.mil.stufe = 0; s.mil.ruheBis = Math.max(s.mil.ruheBis || 0, S.day + 4);
    if (s.razzia && s.razzia.st === 'warn') s.razzia = null;
    if (s.verdacht > 45) M.addSuspicion(45 - s.verdacht, 'neubeginn');
    s.vorstrafen = Math.min(s.vorstrafen, 1); s.almrecht = true; s.verrat = null;
    if (s.bande) s.bande.rache = 0;
  });

  // ------------------------------ Startaufstellungen ------------------------------
  const HOME = [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 },
    { type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'holzfaeller', x: -42, z: -4, rot: 1 }, { type: 'weide', x: 30, z: -24, rot: 0 }, { type: 'stall', x: 28, z: -8, rot: 0 },
    { type: 'sennerei', x: 13, z: 1, rot: 0 }, { type: 'kaesekeller', x: 2, z: -30, rot: 0 }, { type: 'sudhuette', x: 17, z: 20, rot: 3 }, { type: 'feuerstelle', x: -4, z: -18, rot: 0 },
    { type: 'weide', x: 44, z: 2, rot: 0 }, { type: 'stall', x: 28, z: 9, rot: 0 }, { type: 'huehnerstall', x: -20, z: 4, rot: 0 }, { type: 'wetterhahn', x: 18, z: -8, rot: 0 }];
  const EAST = [{ type: 'bruecke', x: 55, z: 38, rot: 0 }, { type: 'almhuette', x: 72, z: 34, rot: 0 }, { type: 'sudhuette', x: 66, z: 26, rot: 0 }, { type: 'jagdhuette', x: 78, z: 20, rot: 0 }, { type: 'wirtshaus', x: 74, z: 50, rot: 0 }];
  const ALM = HOME.concat(EAST, [{ type: 'tanzboden', x: 0, z: 14, rot: 0 }]);   // ohne Saustall: Die Schweine sind nach dem Hageljahr verkauft – so bleibt auf der Heimalm ein Bauplatz frei (Wachturm)
  const KAMMER = { type: 'kraxenkammer', x: -30, z: -20, rot: 0 };   // zwischen Kapelle und Holzfällerhütte: unauffällig, nah am Wald und am Gamssteig
  const KREUZ = { type: 'versteck_kreuz', x: -22, z: -34, rot: 0 };  // ein Wegkreuz am Pfad zur Kapelle
  const TURM = { type: 'wachturm', x: 2, z: 30, rot: 0 };            // am Saumweg unterhalb des Almhauses (wie in „Schnaps und Schulden“)
  // Die Jochalm der Schlussmission (Hochgebirge, mittlere Karte): Sepps alte Hochalm unter dem Schafjoch – klein gehalten (ein Wohnhaus, zwölf Leute,
  // sechs Kühe, Hühner), damit sie sich nach dem Sieg im Endlosspiel auch ohne Gasthaus selbst trägt
  const JOCH = [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 }, { type: 'wohnhuette', x: 9, z: -19, rot: 0 },
    { type: 'huehnerstall', x: -20, z: 4, rot: 0 }, { type: 'holzfaeller', x: -42, z: -4, rot: 1 }, { type: 'sennerei', x: 13, z: 1, rot: 0 }, { type: 'kaesekeller', x: 2, z: -30, rot: 0 },
    { type: 'feuerstelle', x: -4, z: -18, rot: 0 }, { type: 'weide', x: -13, z: 24, rot: 0 }, { type: 'stall', x: -35, z: 26, rot: 0 }, { type: 'kraxenkammer', x: 10, z: -36, rot: 0 },
    { type: 'versteck_kreuz', x: -21, z: -36, rot: 0 }];
  const TURM_JOCH = [10, 28];                                         // am Saumweg unterhalb des Almhauses
  const PEOPLE = [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }, { name: 'Sepp', look: 'sepp', x: -1, z: 5 }];
  const CAM = { x: -14, z: -8, dist: 86, az: 0.35 };
  const UNLOCK = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette', 'feuerstelle', 'fischer', 'huehnerstall', 'kueche', 'wetterhahn',
    'bruecke', 'almhuette', 'jagdhuette', 'wirtshaus', 'lager_gaeste', 'raeucherkammer', 'tanzboden', 'brennerei'];
  const UNLOCK_WEHR = UNLOCK.concat(['waffenkammer', 'wachturm', 'palisade', 'tor']);

  // Richtet die Alm fertig her: o = { lvl, annex: [[wirt, typ]], knechte, stall2, hens, bauten (Schmuggelbauten in der Bauleiste), nische (Felsnische am Steig),
  //   lager: { verstecktyp: { ware: n } } (aus dem offenen Vorrat ins Versteck), kund (Tage, die der Ausguck noch gilt), rivalen, wehr }
  function prep(S, o) {
    const X = Sim.X;
    if (Sim.wald && S.map.land !== 'hochgebirge') Sim.wald.clearing(72, 34, 24);
    for (const t in o.lvl || {}) for (const b of S.buildings) if (b.type === t) b.lvl = o.lvl[t];
    for (const [host, type] of o.annex || []) {
      const h = S.buildings.find(b => b.type === host); if (!h) continue;
      const b = { id: S.nextId++, type, x: h.x, z: h.z, rot: h.rot, prog: 1, worker: null, host: h.id };
      if (BUILDINGS[type].slots) b.slots = [];
      S.buildings.push(b); Bus.emit('building:add', b);
    }
    for (let i = 0; i < (o.knechte || 0); i++) {
      const h = Sim.housing().free[0]; if (!h) break;
      const d = Sim.doorOf(h);
      X.addAgent({ name: X.freshName(NAMES.knecht, S.agents.map(a => a.name), NAMES.hof), look: 'knecht', x: d[0] + (i % 3) - 1, z: d[1] + 1 + (i % 2), home: h.id });
    }
    const st = S.buildings.filter(b => b.type === 'stall');
    if (o.stall2 && st[1]) for (const c of S.cows.slice(-o.stall2)) { c.stall = st[1].id; const p = X.pasturePoint(c); c.x = p[0]; c.z = p[1]; }
    const hs = S.buildings.find(b => b.type === 'huehnerstall');
    if (hs && o.hens && Sim.hof) for (let i = 0; i < o.hens; i++) Sim.hof.addHen(hs.id);
    if (Sim.gaeste) for (const k of ['schnaps', 'speck']) Sim.gaeste.setServe(k, false);   // Tauschware bleibt im Keller
    if (Sim.gaudi && S.gaudi) S.gaudi.stufe = 2;
    // --- Schmuggel ---
    if (o.bauten) for (const t of ['kraxenkammer', 'versteck_kreuz']) if (!S.unlocked.includes(t)) S.unlocked.push(t);
    if (o.nische) nische(o.nische);
    for (const t in o.lager || {}) { const b = S.buildings.find(q => q.type === t); if (b) for (const k in o.lager[t]) M.hide(b.id, k, o.lager[t][k]); }
    if (o.kund && S.schmuggel.on) S.schmuggel.kund = S.day + o.kund;
    if (o.rivalen) { M.trigger('konkurrenz'); if (S.schmuggel.bande) S.schmuggel.bande.name = 'die Brandner Buam'; }
    if (o.wehr) S.flags.wehr = true;
    X.assignJobs();
  }
  // Felsnische am Steig (wie Sim.schmuggel.dig, aber sofort fertig und kostenlos)
  function nische(pfadId) {
    const p = M.paths().find(q => q.id === pfadId); if (!p) return null;
    const r0 = Math.hypot(p.x, p.z);
    for (const d of [16, 20, 13, 24, 28, 32, 36]) for (const da of [0, 0.06, -0.06, 0.12, -0.12, 0.2, -0.2]) {
      const x = Math.round(Math.sin(p.a + da) * (r0 - d)), z = Math.round(-Math.cos(p.a + da) * (r0 - d));
      if (Sim.canPlace('versteck_nische', x, z, 0, { ignoreAlm: true }).ok) return Sim.place('versteck_nische', x, z, 0, { free: true, instant: true });
    }
    return null;
  }
  const BASE = { lvl: { wohnhuette: 2, almhaus: 2, almhuette: 1 }, annex: [['almhaus', 'kueche'], ['almhaus', 'raeucherkammer'], ['almhaus', 'brennerei']], stall2: 4, hens: 5, knechte: 14 };
  const BODEN = ['heustadel', 'versteck_boden'], KELLER = ['kaesekeller', 'versteck_keller'], WAFFEN = ['wohnhuette', 'waffenkammer'];
  const withAnnex = (...more) => Object.assign({}, BASE, { annex: BASE.annex.concat(more) });
  const first = type => Sim.S.buildings.find(b => b.type === type && b.prog >= 1);
  const NIGHT_TO_MORNING = { do: 'clock', to: 7.5, when: [19.5, 5], nextDay: true, fade: true, text: 'Am nächsten Morgen …' };
  const toEvening = to => ({ do: 'clock', to, when: [5, to], fade: true, text: 'Als es dunkel wird …' });
  const call = fn => ({ do: 'call', fn });
  const treff = () => { const p = M.treffpunkt(); return { x: p[0], z: p[1], h: 5 }; };
  const steig = id => () => { const p = M.paths().find(q => q.id === id); return p && { x: p.x, z: p.z, h: 6 }; };
  const stashHas = type => !!Sim.S.buildings.find(b => b.type === type && b.prog >= 1);
  const pending = () => { const st = M.status(); return !!st && !!st.razzia; };
  const unterwegs = () => M.runs().some(r => r.art !== 'lock');   // ein Gang (oder eine Etappe) ist draußen und kann mit Ware heimkommen
  // Niederlagen (für alle Missionen gleich und nicht kleinlich): Almrecht verwirkt · fast alle im Arrest oder tot
  const lostRight = { test: S => !!S.schmuggel && S.schmuggel.almrecht === false, text: 'Dreimal haben die Finanzer Schmuggelware im Haus gefunden. Der Bezirkshauptmann zieht das Almrecht ein – im Frühjahr treibt ein anderer sein Vieh herauf.' };
  const lostCrew = { test: S => S.agents.filter(a => a.base !== 'vroni' && !(a.duty && a.duty.k === 'schwarz' && a.duty.role === 'arrest')).length < 4,
    text: 'Die einen sitzen im Tal im Arrest, die andern liegen auf dem Friedhof. Mit den paar Leuten, die bleiben, lässt sich keine Alm mehr führen – geschweige denn eine Kraxe tragen.' };
  const FAIL = [lostRight, lostCrew];
  const stats = S => [['kraxe', brought(), 'Stück Ware herübergebracht'], ['pop', sw('gaenge'), 'Gänge über die Grenze'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse'], ['salz', Math.round(M.suspicion()), 'Verdacht (von 100)']];
  const BUCH = '[data-act="swBuch"],[data-s="buch"]';

  // ================================ 1 · Die Grenze ================================
  MISSIONS.grenze = {
    id: 'grenze', campaign: 'schmuggel', title: 'Die Grenze', season: 'herbst', diff: 'normal', gaeste: true, schmuggel: true, tradeGoals: {},
    start: { clock: 7.5, weather: 'cloudy', ration: 1, camera: CAM, ruf: 58,
      res: { taler: 70, bretter: 30, proviant: 380, bergkaese: 6, sirup: 6, speck: 5, schnaps: 3, mehl: 10, ei: 4 },
      buildings: ALM, agents: PEOPLE, cows: 10, unlocked: UNLOCK },
    setup: S => { prep(S, BASE); M.setHouse('salz', false); },   // das erste Salz geht ganz an den Xaver
    fail: FAIL,
    steps: [
      { id: 'kammer', chapter: 1, title: 'I hätt da was, Vroni',
        unlock: ['kraxenkammer'],
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'vroni', text: 'Der Hagel hat im Tal die halbe Ernte erschlagen, Sepp – unsere Schweine haben wir schon verkaufen müssen. Und jetzt verdoppeln sie die Salzsteuer. Ohne Salz kein Käse. Wovon sollen die Leute leben?' },
          { who: 'xaver', text: 'I hätt da was, Vroni … Drent überm Grat kost as Salz an Pfifferling. Kaffee, Tabak – ois da, ois billig. Und dei Alm liegt akkurat an da Grenz. Ma müassat\'s bloß umatrag\'n.' },
          { who: 'sepp', text: 'Schwärzen! Auf meine alt\'n Tag. Vroni, wenn s\' uns derwisch\'n, is as Almrecht hin. I sag\'s bloß, dass i\'s g\'sagt hab.' },
          { who: 'xaver', text: 'Geh, Sepp – dei Großvater hat aa ned bloß Kaas trag\'n. Baut\'s an Schupfa für d\'Krax\'n, hint bei da Kapell\'n. Schaut aus wia nix, und drin liegt as Schwärzerbuch.' },
        ],
        goals: [
          { id: 'b', type: 'built', b: 'kraxenkammer', n: 1, text: 'Baue eine Kraxenkammer – unauffällig am Waldrand bei der Kapelle (Bauleiste: Gäste)', hl: '[data-build="kraxenkammer"]', mark: [KAMMER.x, KAMMER.z] },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'sepp', text: 'A Schupfa voller Krax\'n und Strick. Wenn wer fragt: Des is fürs Heu. Und jetzt? Über d\'Grenz geht koa Weg, den a Finanzer ned kennt – auf\'m Papier.' }],
      },
      { id: 'steig', chapter: 2, title: 'Der Gamssteig',
        intro: [
          { who: 'sepp', text: 'Aber i kenn d\'Wänd seit sechzg Jahr. Im West\'n, wo da Wald bis an Grat aufigeht, da is amoi a Gamssteig g\'wen. Schick oan aufi, der\'n suacht und si\'n merkt.' },
          { who: 'vroni', text: 'Das Schwärzerbuch liegt in der Kammer. Dort steht jeder Steig, den wir kennen – und dort schicken wir die Leute los.' },
        ],
        goals: [
          { id: 'k', type: 'fn', test: S => M.paths().some(p => p.known) || S.agents.some(a => a.duty && a.duty.k === 'schwarz' && a.duty.role === 'kund'),
            text: 'Schlag das Schwärzerbuch auf (Kraxenkammer anwählen oder Taste K) und schick einen Kundschafter los', textTouch: 'Schlag das Schwärzerbuch auf (Kraxenkammer antippen) und schick einen Kundschafter los',
            hl: BUCH + ',[data-s^="scout:"]', mark: 'building:kraxenkammer' },
          { id: 'p', type: 'fn', test: () => M.paths().some(p => p.known), text: 'Warte, bis er einen Steig über die Grenze gefunden hat', after: 'k',
            mark: S => { const a = S.agents.find(q => q.duty && q.duty.k === 'schwarz' && q.duty.role === 'kund'); return a && { x: a.x, z: a.z, h: 4.5 }; } },
        ],
        outro: [{ who: 'sepp', text: 'Er hat\'n g\'fund\'n. Guat deckt is er, da Steig – aber deckt san d\'Finanzer aa. De geh\'n eahna Rund\'n wia a Uhrwerk. Bloß: wann?' }],
      },
      { id: 'streife', chapter: 3, title: 'Die Finanzer',
        onStart: [call(() => { M.trigger('streife'); }), call(() => { const p = M.border().post; Gfx.Cam.set({ x: p.x, z: p.z - 20, dist: 70 }); })],
        intro: [
          { who: 'sepp', text: 'Da, schau owi zum Schlagbaum: A Streif ruckt aus. Was a Finanzer vor si hat, des siagt er – bei Tag weit, bei Nacht kaum über sei Latern\' naus. Was hinter eahm is, ned.' },
          { who: 'sepp', text: 'Leg oan auf d\'Lauer, hoch über\'m Post\'n. Der zählt mit, wann s\' ausrucka und wo s\' steh\'n bleib\'n. Danach steht\'s im Büachl – und mir wiss\'n, wann da Steig frei is.' },
        ],
        timers: [{ id: 'kegel', at: 50, do: [{ do: 'toast', text: 'Am Steig bleibt die Streife stehen und schaut sich um – ihr Blick wandert wie ein Kegel hin und her. Wer mit voller Kraxe hineinläuft, hört „Halt! Zollwache!“.' }] }],
        goals: [
          { id: 'a', type: 'fn', test: S => M.patrols().known || S.agents.some(a => a.duty && a.duty.k === 'schwarz' && a.duty.role === 'ausguck'),
            text: 'Stell einen Ausguck (Schwärzerbuch → Gänge → „Ausguck stellen“)', hl: BUCH + ',[data-s="watch"]', mark: 'building:kraxenkammer' },
          { id: 'r', type: 'fn', test: () => M.patrols().known, text: 'Warte, bis der Ausguck die Runden der Finanzer kennt (er braucht eine gute Weile)', after: 'a',
            mark: S => { const a = S.agents.find(q => q.duty && q.duty.k === 'schwarz' && q.duty.role === 'ausguck'); return a && { x: a.x, z: a.z, h: 4.5 }; } },
        ],
        outro: [{ who: 'vroni', text: 'Jetzt stehen ihre Zeiten im Schwärzerbuch, Sepp. Eine feste Streife auf die Nacht – und eine, die kommt, wann sie mag. Auf die müssen wir selber schauen.' }],
      },
      { id: 'gang', chapter: 4, title: 'Die erste Partie',
        intro: [
          { who: 'xaver', text: 'Zwoa Buam, zwölf Pfund Salz. Drent zahlst zwoa Taler fürs Pfund, herent kriagst sechse. Mehr ois sechs Pfund tragt oana ned – da Berg is steil, und laff\'n muaß er aa no kenna.' },
          { who: 'sepp', text: 'Wart, bis d\'Streif wieder am Post\'n is, Vroni. Aufi geht\'s mit laare Krax\'n, da tuat eahna koana was. Hoam geht\'s mit voll\'n – und da derf s\' koana seh\'n.' },
        ],
        goals: [
          { id: 'g', type: 'stat', key: 'schmuggel.gaenge', n: 1, text: 'Plane einen Gang mit 2 Trägern und 12 Salz und schick ihn los, wenn keine Streife unterwegs ist (Schwärzerbuch → Gang planen)', hl: BUCH + ',[data-s="n:1"],[data-s="w_salz:1"],[data-s="los"]', mark: 'building:kraxenkammer' },
          { id: 's', type: 'stat', key: 'schmuggel.ware.salz', n: 12, text: 'Bring 12 Salz über die Grenze heim', mark: steig('w') },
        ],
        outro: [{ who: 'sepp', text: 'Zwölf Pfund. I hab s\' zählt, wia s\' ausm Wald kemma san, und koana hat g\'fehlt. Mei Herz, Vroni. Des is nix mehr für an alt\'n Mo.' }],
      },
      { id: 'xaver', chapter: 5, title: 'Unter der Hand',
        onStart: [NIGHT_TO_MORNING, { do: 'trader' }],
        intro: [
          { who: 'xaver', text: 'Da bin i wieder – mit Mehl und Proviant fürs Aug vom G\'setz. Mei Knecht, da Wastl, nimmt as Salz derweil hint am Muli entgeg\'n. Zahlt werd bar, g\'redt werd nix.' },
          { who: 'vroni', text: 'Was offen im Vorrat liegt, findet jede Durchsuchung, Xaver. Je schneller es aus dem Haus ist, desto besser schlafe ich.' },
        ],
        goals: [
          { id: 'v', type: 'stat', key: 'schmuggel.verkauft.salz', n: 10, text: 'Verkaufe 10 Salz unter der Hand, solange der Händler da ist (Schwärzerbuch → Ware & Hehler)', hl: BUCH + ',[data-s="tab:ware"],[data-s^="sell:salz"]', mark: 'trader' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [
          { who: 'xaver', text: 'Sauber, Vroni. As Salz geht no heit an d\'Senner im Tal – und de frag\'n ned, über wecham Berg des kemma is. Nächste Woch brauch i as Dreifache.' },
          { who: 'sepp', text: 'As Dreifache. Hab i\'s ned g\'sagt? Mit\'m kloana Finger fangt\'s o.' },
          { who: 'vroni', text: 'Den Leuten im Tal fehlt das Salz, Sepp, nicht dem Kaiser. Und jetzt kennen wir einen Weg.' },
        ],
      },
    ],
    victory: { title: 'Über die Grenze', text: 'Ein Schupfen voller Kraxen, ein vergessener Gamssteig und zwölf Pfund Salz, die kein Finanzer gesehen hat. Im Tal salzen sie heuer ihren Käse mit Vronis Salz – und der Xaver hat schon wieder so einen Blick.',
      stats },
  };

  // ================================ 2 · Salz bei Nacht ============================
  const SALZ = 30, KAFFEE = 8;
  MISSIONS.salz = {
    id: 'salz', campaign: 'schmuggel', title: 'Salz bei Nacht', season: 'herbst', diff: 'normal', gaeste: true, schmuggel: true, schmuggelOpt: { verdacht: 8, bekannt: ['w'] }, tradeGoals: {},
    deadline: { day: 3, clock: 18, label: 'Liefertermin', text: 'Der dritte Abend ist da, und das Salz liegt nicht beim Xaver. Die Metzger im Tal haben ihr Fleisch mit teurem Steuersalz eingelegt – und der Xaver sucht sich einen anderen Berg.' },
    start: { clock: 7.5, weather: 'clear', ration: 1, camera: CAM, ruf: 58,
      res: { taler: 45, bretter: 30, proviant: 380, bergkaese: 10, sirup: 6, speck: 8, schnaps: 4, mehl: 10, ei: 4 },
      buildings: ALM.concat([KAMMER]), agents: PEOPLE, cows: 10, unlocked: UNLOCK },
    setup: S => { prep(S, Object.assign({ bauten: true, kund: 4 }, BASE)); for (const k of ['salz', 'kaffee', 'tabak']) M.setHouse(k, false); },   // die bestellte Ware gehört dem Xaver: nichts in den Käsekessel, nichts unter die Budel
    fail: FAIL,
    steps: [
      { id: 'tausch', chapter: 1, title: 'Käse gegen Salz',
        intro: [
          { who: 'xaver', text: `Vroni, jetzt gilt\'s: D\'Metzger im Tal leg\'n ei für\'n Winter. ${SALZ} Pfund Salz brauch i und ${KAFFEE} Pfund Bohnenkaffee fürn Postwirt – bis zum dritt\'n Abend.` },
          { who: 'vroni', text: 'Dreißig Pfund! Und in der Kasse liegen keine fünfzig Taler, Xaver. Der Hagel hat auch bei uns das Heu erschlagen.' },
          { who: 'sepp', text: 'Brauchst koa Geld, Madl. Drent san s\' ganz narrisch auf unsern Bergkaas, auf Speck und Schnaps – de zahl\'n dafür mehr ois da Xaver. Gib de Träger an Kaas mit statt Taler.' },
        ],
        goals: [
          { id: 't', type: 'flag', key: 'k4tausch', text: 'Plane einen Gang und bezahle mit Tauschware (Gang planen → „Tausch: Bergkäse +“)', hl: BUCH + ',[data-s^="t_"]', mark: 'building:kraxenkammer' },
          { id: 's', type: 'stat', key: 'schmuggel.ware.salz', n: 12, text: 'Bring die ersten 12 Salz heim' },
        ],
        outro: [{ who: 'sepp', text: 'Zwoa Loab Kaas für zwölf Pfund Salz. Wenn des mei Vater no derlebt hätt … Auf d\'Nacht kimmt oana, der\'s uns abnimmt. Horch auf\'s Käuzl.' }],
      },
      { id: 'hehler', chapter: 2, title: 'Das Käuzchen ruft',
        onStart: [toEvening(21.2), call(() => { M.fenceCome(480); })],
        intro: [
          { who: 'sepp', text: 'Dreimoi hat\'s g\'ruafa. Des is koa Vogel, Vroni – des is da Hehler. Er wart im Finstern bei da Kapell\'n, zahlt bar und sagt koan Nama. Lang bleibt er ned.' },
          { who: 'xaver', text: 'Oans muaßt wiss\'n: Je mehra Salz auf oamoi daherkimmt, desto weniger zahlt er fürs Pfund. Da Markt is glei satt – und erholt si erst über Tag.' },
        ],
        goals: [
          { id: 'v', type: 'stat', key: 'schmuggel.verkauft.salz', n: 12, text: 'Verkaufe dem Hehler bei der Kapelle 12 Salz (Schwärzerbuch → Ware & Hehler)', hl: BUCH + ',[data-s="tab:ware"],[data-s^="sell:salz"]', mark: treff },
        ],
        outro: [{ who: 'sepp', text: 'Hast g\'seh\'n, wia da Preis g\'falln is? Beim letzt\'n Pfund hat er bloß no an Schmarrn zahlt. – Und jetzt schau aufi, Madl. Schau da den Himmel o.' }],
      },
      { id: 'vollmond', chapter: 3, title: 'Vollmond',
        onStart: [{ do: 'weather', type: 'rain', dur: 420, then: 'cloudy', thenDur: 4000 },
          call(S => { const a = S.agents.find(q => M.canCarry(q) && !q.job && q.base !== 'sepp') || S.agents.find(q => M.canCarry(q) && q.base !== 'sepp'); if (a) M.arrest(a.id, 2, `${a.name} ist auf eigene Faust gegangen – bei Vollmond, quer über die Wiese. Die Streife hat ihn gestellt: zwei Tage Arrest im Tal.`); })],
        intro: [
          { who: 'sepp', text: 'Vollmond – taghell is\'s am Grat. Und oana von de Buam hat\'s ned derwart\'n kenna: alloa los, mitt\'n über d\'Wies. Jetzt hockt er im Tal im Arrest, und d\'Krax\'n hat da Finanzer.' },
          { who: 'vroni', text: 'In zwei Tagen ist er wieder da, sagt der Xaver. Aber der Termin wartet nicht – und bei dem Mond sieht uns die Streife von weitem.' },
          { who: 'sepp', text: 'Drum wart ma auf\'s Wetter. Es ziagt zua, und ausm Grab\'n steigt da Nebel. Im Büachl steht, wia weit a Finanzer grad siagt: Unter zwölf Meter, dann geh\'n ma.' },
        ],
        timers: [{ id: 'nebel', at: 12, do: [call(() => { M.trigger('nebel'); }), { do: 'toast', text: 'Aus dem Graben steigt dichter Nebel. Jetzt sieht ein Finanzer kaum über seine Laterne hinaus.', kind: 'good' }] }],
        goals: [
          { id: 'd', type: 'flag', key: 'k4dunkel', text: 'Schick einen Gang los, während die Sicht der Finanzer unter 12 m liegt – Nebel, Regen, finstere Nacht (Schwärzerbuch → Gänge, erste Zeile)', hl: BUCH + ',.sw-lage', mark: 'building:kraxenkammer' },
          { id: 's', type: 'stat', key: 'schmuggel.ware.salz', n: SALZ, text: `Bring insgesamt ${SALZ} Salz herüber` },
        ],
        outro: [{ who: 'sepp', text: 'Wia d\'Geister san s\' ausm Nebel kemma. Aber merk da: Bei so am Wetter is da Steig glatt. Da liegt schnell oana drunt – mitsamt da Krax\'n.' }],
      },
      { id: 'kaffee', chapter: 4, title: 'Bohnenkaffee',
        onStart: [NIGHT_TO_MORNING, { do: 'weather', type: 'cloudy', dur: 4000 }, call(() => { M.trigger('streife'); })],
        intro: [
          { who: 'xaver', text: 'Salz is jetzt gnua im Tal, Vroni – mehra drückt bloß an Preis. Aber Bohnenkaffee! Fünf Taler drent, vierzehne herent. Da Postwirt wart scho drauf.' },
          { who: 'sepp', text: 'Kaffee is hoaße War – wenn s\' den find\'n, schau\'n s\' doppelt so bös. Und sag de Buam vorher, was gilt, wenn oana „Halt!“ schreit: Krax\'n weg und laff\'n. Dann is d\'War hin, aber koana sitzt.' },
          { who: 'sepp', text: 'Renna mit da voll\'n Krax\'n ko ma aa. Dann schiaß\'n s\' – und wen s\' derwisch\'n, der zahlt Straf und hockt drei Tag. I tät\'s ned.' },
        ],
        goals: [
          { id: 'k', type: 'stat', key: 'schmuggel.ware.kaffee', n: KAFFEE, text: `Bring ${KAFFEE} Bohnenkaffee herüber – erst, wenn die Streife wieder am Posten ist`, hl: BUCH + ',[data-s="w_kaffee:1"],[data-s^="alarm:"]', mark: 'building:kraxenkammer' },
        ],
        outro: [{ who: 'vroni', text: 'Riech einmal, Sepp. So hat es bei der Großmutter am Sonntag gerochen. Ein Pfund behalte ich – nein. Nein, das geht alles zum Xaver.' }],
      },
      { id: 'liefern', chapter: 5, title: 'Der dritte Abend',
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'xaver', text: `Da san ma. Da Wastl steht hint beim Muli: ${SALZ} Pfund Salz und ${KAFFEE} Pfund Kaffee, dann san ma quitt. Was d\' auf d\'Nacht scho an Hehler geb\'n hast, des zählt mit.` },
        ],
        goals: [
          { id: 's', type: 'stat', key: 'schmuggel.verkauft.salz', n: SALZ, text: `Verkaufe insgesamt ${SALZ} Salz (Schwärzerbuch → Ware & Hehler)`, hl: BUCH + ',[data-s="tab:ware"],[data-s^="sell:salz"]', mark: 'trader' },
          { id: 'k', type: 'stat', key: 'schmuggel.verkauft.kaffee', n: KAFFEE, text: `Verkaufe ${KAFFEE} Bohnenkaffee`, hl: BUCH + ',[data-s="tab:ware"],[data-s^="sell:kaffee"]', mark: 'trader' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [
          { who: 'xaver', text: 'Dreißg Pfund und da Kaffee dazua. Vroni, im Tal hoaßt\'s scho, auf da Hochalm gibt\'s a Salzquell\'n. I hab g\'sagt: freili – glei neb\'m Hollerbusch!' },
          { who: 'sepp', text: 'Wenn s\' im Tal red\'n, hört\'s da Finanzer aa. Des g\'fallt ma ned, Xaver. Des g\'fallt ma gar ned.' },
        ],
      },
    ],
    victory: { title: 'Salz bei Nacht', text: 'Käse hinüber, Salz herüber – bei Nebel, wenn der Finanzer kaum über seine Laterne hinaussieht. Einer hat es auf eigene Faust versucht und sitzt dafür im Tal. Die Metzger aber haben ihr Salz, und der Postwirt schenkt wieder echten Bohnenkaffee aus.',
      stats: S => [['salz', sw('verkauft.salz'), 'Pfund Salz geliefert'], ['kaffee', sw('verkauft.kaffee'), 'Pfund Kaffee geliefert'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse'], ['pop', sw('erwischt'), 'im Arrest gelandet']] },
  };

  // ================================ 3 · Das Versteck ==============================
  MISSIONS.versteck = {
    id: 'versteck', campaign: 'schmuggel', title: 'Das Versteck', season: 'herbst', diff: 'normal', gaeste: true, schmuggel: true, schmuggelOpt: { verdacht: 36, bekannt: ['w'] }, tradeGoals: {},
    start: { clock: 7.5, weather: 'clear', ration: 1, camera: CAM, ruf: 58,
      res: { taler: 140, bretter: 40, proviant: 380, bergkaese: 8, sirup: 6, speck: 6, schnaps: 4, mehl: 10, ei: 4, salz: 6, kaffee: 8, tabak: 6 },
      buildings: ALM.concat([KAMMER]), agents: PEOPLE, cows: 10, unlocked: UNLOCK },
    setup: S => prep(S, Object.assign({ bauten: true, kund: 4 }, BASE)),
    fail: FAIL,
    steps: [
      { id: 'kreuz', chapter: 1, title: 'Ein frommes Wegkreuz',
        unlock: ['versteck_kreuz'],
        intro: [
          { who: 'sepp', text: 'Im Tal red\'n s\', Vroni. „Man redt“ – so fangt\'s o. Und bei uns liegt da Kaffee im Vorrat neb\'m Mehl. Wenn da oana d\'Tür aufmacht, hat er uns.' },
          { who: 'vroni', text: 'Dann muss die Ware dorthin, wo keiner sucht. Ein Wegkreuz am Pfad zur Kapelle – wer schaut einem Herrgott unter den Sockel?' },
          { who: 'sepp', text: 'Und im Heustadel ziag ma an zwoat\'n Bod\'n ei. Unterm Heu is Platz für mehr, ois a Finanzer moant. Des geht übers Büachl: Verstecke.' },
        ],
        goals: [
          { id: 'k', type: 'built', b: 'versteck_kreuz', n: 1, text: 'Baue ein Almkreuz mit hohlem Fuß (Bauleiste: Gäste)', hl: '[data-build="versteck_kreuz"]', mark: [KREUZ.x, KREUZ.z] },
          { id: 'b', type: 'fn', test: () => stashHas('versteck_boden'), text: 'Zieh im Heustadel einen doppelten Boden ein (Schwärzerbuch → Verstecke → „Einbauen“)', hl: BUCH + ',[data-s="tab:verstecke"],[data-s^="bau:versteck_boden"]', mark: 'building:heustadel' },
        ],
        outro: [{ who: 'sepp', text: 'Acht Pfund unterm Herrgott, dreißge unterm Heu. Jetzt muaß\'s bloß no eini, bevor …' }],
      },
      { id: 'zeuge', chapter: 2, title: 'Zwei, die zu viel sehen',
        onStart: [{ do: 'guests', n: 2, opt: { goal: 'einkehr' } }, call(() => { M.addSuspicion(8, 'zeuge'); M.trigger('zollgast'); })],
        intro: [
          { who: 'vroni', text: 'Sepp! Der Wanderer von gestern – der hat unsere Träger mit den vollen Kraxen aus dem Wald kommen sehen. Und unten beim Postwirt hat er es jedem erzählt.' },
          { who: 'sepp', text: 'Und im Gasthaus hockt seit heit oana am Ecktisch, der trinkt bloß a Wasser und schaut auf jed\'n Handgriff. Des is koa Wanderer. Des is a Finanzer in Zivil.' },
          { who: 'sepp', text: 'Solang der da hockt, geht nix über d\'Budel – koa Kaffee, koa Tabak. Und was offen umanandliegt, kimmt weg. Jetzt glei.' },
        ],
        goals: [
          { id: 'h', type: 'fn', test: () => { const h = M.house(); return !h.kaffee && !h.tabak; }, text: 'Schenk im Gasthaus nichts mehr unter der Budel aus (Ware & Hehler → Kaffee und Tabak: „nicht“)', hl: BUCH + ',[data-s="tab:ware"],[data-s="haus_kaffee:0"],[data-s="haus_tabak:0"]', mark: 'building:wirtshaus' },
          { id: 'v', type: 'fn', test: S => [offen(S) === 0, `${offen(S)} Stück offen`], text: 'Schaff alle offene Ware in die Verstecke (Verstecke → „hinein“)', hl: BUCH + ',[data-s="tab:verstecke"],[data-s^="hide:"]', mark: 'building:versteck_kreuz' },
        ],
        outro: [{ who: 'sepp', text: 'Er hat zahlt und is ganga. Aber so oana geht ned hoam, Vroni. Der geht zum Post\'n – und schreibt.' }],
      },
      { id: 'razzia', chapter: 3, title: 'Hausdurchsuchung',
        onStart: [call(S => { const v = M.suspicion(); if (v < 52) M.addSuspicion(52 - v, 'anzeige'); S.flags.k4n = 0; M.raid({ warn: 150, q: 0.4 }); }),
          { do: 'give', res: { tabak: 6, kaffee: 4 } }, { do: 'toast', text: 'Ausgerechnet jetzt kommen zwei Träger vom Gamssteig heim: 6 Tabak und 4 Kaffee liegen offen im Vorrat.', kind: 'warn' }],
        intro: [
          { who: 'xaver', text: 'Vroni! Da Briafträger hat\'s zwitschert: D\'Finanzer kemman zur Hausdurchsuchung aufi – heit no! Und i siag grad zwoa von deine Buam mit volle Krax\'n ausm Wald kemma …' },
          { who: 'sepp', text: 'Was offen liegt, find\'n s\' g\'wiss. Was im Versteck liegt, fast nia. Eini damit! Und wenn d\'Zeit ned glangt: Im Büachl unter „Verdacht“ kost an Zöllner hinhalt\'n – oamoi, mit am Kruag Schnaps.' },
        ],
        // Finden sie doch etwas (es bleibt ein Rest Zufall), kommen sie nach einer Weile wieder – bis eine Durchsuchung leer ausgeht oder das Almrecht dahin ist
        tick: S => { const f = S.flags; if ((f.k4fund || 0) > (f.k4n || 0) && !pending() && sw('razzien') < 1) { f.k4n = f.k4fund; M.raid({ warn: 130, q: 0.4 }); toast('Wer einmal fündig wird, kommt wieder: Die Zollwache hat sich für eine zweite Durchsuchung angesagt.', 'warn'); } },
        goals: [
          { id: 'v', type: 'fn', test: S => [offen(S) === 0 || sw('razzien') >= 1, `${offen(S)} Stück offen`], text: 'Versteck die frische Ware, bevor die Zollwache da ist', hl: BUCH + ',[data-s="tab:verstecke"],[data-s^="hide:"],[data-s="hinhalten"]', mark: 'building:heustadel' },
          { id: 'r', type: 'stat', key: 'schmuggel.razzien', n: 1, text: 'Überstehe eine Hausdurchsuchung, ohne dass etwas gefunden wird', mark: S => { const z = (S.zoll || []).find(q => q.rz); return z && { x: z.x, z: z.z, h: 5 }; } },
        ],
        outro: [
          { who: 'sepp', text: 'As ganze Heu ham s\' umdraht und an Kaaskeller ausg\'ramt. G\'fund\'n ham s\' an Kaas. Lange G\'sichter, Vroni – so lang hab i scho lang koane mehr g\'seh\'n.' },
          { who: 'vroni', text: 'Aber sie kommen wieder. Und was im Haus liegt, liegt im Haus. Es müsste ein Versteck geben, das gar nicht auf der Alm ist …' },
        ],
      },
      { id: 'nische', chapter: 4, title: 'Die Felsnische',
        intro: [
          { who: 'sepp', text: 'Gibt\'s. Am Gamssteig, a Stückl herent von da Grenz, liegt a Felsplatt\'n über am Loch. Da legt ma d\'War ab – und holt s\' erst, wenn d\'Luft rein is. A Etapp\'n hoaßt ma des.' },
          { who: 'sepp', text: 'Bis da aufi kimmt koa Hausdurchsuchung. Bloß d\'Streif schaut manchmoi nach, wenn s\' am Steig steht. Lang liegen lass\'n derfst nix.' },
        ],
        // Hebt die Streife die Nische aus, bevor die Ware geholt ist, ist das Lehrgeld gezahlt – die Mission geht weiter
        tick: S => { const f = S.flags, b = first('versteck_nische'); if (f.k4depot && !f.k4etappe && !f.k4aus && b && !M.stash(b.id).used && !M.runs().some(r => r.art === 'holen')) { f.k4aus = true; toast('Lehrgeld: Die Ware aus der Nische ist verloren. Beim nächsten Mal holst du sie in der ersten ruhigen Stunde – und nur, wenn keine Streife am Steig steht.', 'warn'); } },
        goals: [
          { id: 'n', type: 'fn', test: () => stashHas('versteck_nische'), text: 'Lege am Gamssteig eine Felsnische an (Schwärzerbuch → Verstecke → „Anlegen“)', hl: BUCH + ',[data-s="tab:verstecke"],[data-s^="dig:"]', mark: steig('w') },
          { id: 'd', type: 'flag', key: 'k4depot', text: 'Schick einen Gang, der seine Ware in der Felsnische ablegt (Gang planen → Wohin mit der Ware: Felsnische)', hl: BUCH + ',[data-s^="ziel:"]', after: 'n' },
          { id: 'e', type: 'fn', test: S => !!S.flags.k4etappe || !!S.flags.k4aus, text: 'Hol die Ware aus der Nische, wenn keine Streife unterwegs ist (Verstecke → „Träger holen die Ware“)', hl: BUCH + ',[data-s="tab:verstecke"],[data-s^="holen:"]', after: 'd' },
        ],
        outro: [{ who: 'vroni', text: 'Erst in die Nische, dann in einer ruhigen Stunde unter das Heu. So kommt uns keine volle Kraxe mehr über die offene Wiese.' }],
      },
      { id: 'liefern', chapter: 5, title: 'Weiterliefern',
        onStart: [toEvening(21.2), call(() => { M.fenceCome(540); })],
        tick: S => { if (Sim.isNight() && !M.fence().da) { M.fenceCome(300); toast('Ein Käuzchen ruft dreimal: Der Hehler wartet wieder bei der Kapelle.', 'good'); } },   // er kommt jede Nacht wieder, bis die Partie beisammen ist
        intro: [
          { who: 'sepp', text: 'As Käuzl. Er traut si wieder aufi – aber bloß no bei da Nacht, seit d\'Finanzer uns im Aug ham. Hol d\'War ausm Heu und unterm Herrgott vor.' },
          { who: 'xaver', text: 'Vierazwanzg Stückl nimmt er, hat er g\'sagt, Salz, Kaffee, Tabak, wia\'s kimmt. Aber ned ois vom Gleich\'n – sunst druckt er wieder an Preis.' },
        ],
        goals: [
          { id: 's', type: 'fn', test: () => [sold() >= 24, cnt(sold(), 24)], text: 'Verkaufe dem Hehler 24 Stück Ware – er nimmt sie auch direkt aus den Verstecken (Ware & Hehler)', hl: BUCH + ',[data-s="tab:ware"],[data-s^="sell:"]', mark: treff },
        ],
        outro: [
          { who: 'sepp', text: 'Haus durchsuacht, nix g\'fund\'n, und as G\'schäft geht weiter. Vroni, i sag\'s ungern – aber du hast a Talent für des.' },
          { who: 'vroni', text: 'Kein Talent, Sepp. Ein Wegkreuz, einen Heuboden und ein Loch im Fels. Und Leute im Tal, die uns nicht verraten – noch nicht.' },
        ],
      },
    ],
    victory: { title: 'Nichts gefunden', text: 'Die Finanzer haben das Heu gewendet und den Keller ausgeräumt – und sind mit langen Gesichtern abgezogen. Unter dem Almkreuz, unter dem Heuboden und in der Felsnische am Gamssteig liegt, was sie gesucht haben.',
      stats: S => [['kraxe', sold(), 'Stück Ware verkauft'], ['pop', sw('razzien'), 'Durchsuchungen ohne Fund'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse'], ['salz', Math.round(M.suspicion()), 'Verdacht (von 100)']] },
  };

  // ================================ 4 · Doppeltes Spiel ===========================
  const TABAK = 14, SACH = 6, RUHE = 45, ZIEL = 50;
  const WEG4 = {
    verrat: {
      intro: [{ who: 'xaver', text: 'Vroni, d\'Brandner san wieder frei – oana hat g\'redt und is dafür auskemma. Und der woaß, wo dei War liegt. Da Briafträger sagt: D\'Finanzer kemman, und de wiss\'n genau, wo s\' hilanga müass\'n.' },
        { who: 'sepp', text: 'Verrat\'n und verrat\'n werd\'n, des is oa Paar Stiefel. Ramm des Versteck aus, des s\' kenna – ois in a anders, g\'schwind!' }],
      text: 'Die Brandner haben verraten, wo deine Ware liegt: Räum das verratene Versteck (Verstecke → „heraus“, dann in ein anderes „hinein“) und überstehe die Durchsuchung – die Finanzer greifen nur dorthin und nach dem, was offen liegt',
      outro: [{ who: 'sepp', text: 'Guat is ganga. Aber im Tal schaug\'n s\' uns jetzt anders o, Vroni. Wer oan verpfeift, dem tragt so schnell koana mehr a Krax\'n.' }] },
    geld: {
      intro: [{ who: 'xaver', text: 'Schlechte Post, Vroni: Dei Finanzer hat\'s seine Kamerad\'n derzählt. Jetzt steht er wieder da und halt d\'Hand auf – vierzg Taler, „damit er si ned verredt“.' },
        { who: 'sepp', text: 'Wer oamoi schmiert, schmiert allweil. Zahl, oder er red\'t – a jed\'s kost was.' }],
      text: 'Der Finanzer hält wieder die Hand auf: Steck ihm 40 Taler Schweigegeld zu (Verdacht → Schmieren) – sonst redet er',
      outro: [{ who: 'sepp', text: 'A Brunn\'n ohne Bod\'n is des. Aber guat – heit schaut er no weg.' }] },
    list: {
      intro: [{ who: 'sepp', text: 'Koan verrat\'n, koan g\'schmiert, und d\'Finanzer san d\'G\'schicht vom Tal. Vroni, des hätt da Großvater ned besser kenna.' },
        { who: 'vroni', text: 'Es hat Zeit gekostet, Sepp. Aber niemand hat etwas gegen uns in der Hand – und so soll es bleiben.' }],
      text: 'Kein Verrat, kein Schmiergeld: Niemand hat etwas gegen dich in der Hand',
      outro: [{ who: 'sepp', text: 'So, und jetzt aufpasst – a sauberer Tag is no koa sauberer Abend.' }] },
  };
  const weg4 = () => WEG4[Sim.S.flags.k4weg] || WEG4.list;
  MISSIONS.doppelspiel = {
    id: 'doppelspiel', campaign: 'schmuggel', title: 'Doppeltes Spiel', season: 'herbst', diff: 'normal', gaeste: true, schmuggel: true, schmuggelOpt: { verdacht: 62, bekannt: ['w', 'o'], ruf: 30 }, tradeGoals: {},
    deadline: { day: 4, clock: 18, label: 'Der Herr aus der Stadt', text: 'Der vierte Abend ist um. Der Herr aus der Stadt hat seinen Tabak anderswo bekommen – und der Xaver steht mit leeren Händen und einem dummen Gesicht am Bahnhof.' },
    start: { clock: 7.5, weather: 'clear', ration: 1, camera: CAM, ruf: 58,
      res: { taler: 260, bretter: 30, proviant: 380, bergkaese: 10, sirup: 6, speck: 8, schnaps: 5, mehl: 10, ei: 4, tabak: 6, kaffee: 2 },
      buildings: ALM.concat([KAMMER, KREUZ]), agents: PEOPLE, cows: 10, unlocked: UNLOCK },
    setup: S => { prep(S, Object.assign({ bauten: true, kund: 5, nische: 'w', rivalen: true }, withAnnex(BODEN, KELLER))); M.setHouse('kaffee', false); M.setHouse('tabak', false); },
    fail: FAIL,
    steps: [
      { id: 'visier', chapter: 1, title: 'Im Visier',
        intro: [
          { who: 'xaver', text: `Vroni, a Herr aus da Stadt – an ganz a Feiner – will ${TABAK} Pfund Tabak und ${SACH} Büchs\'n Saccharin. Bis zum viert\'n Abend. Zahl\'n tuat er wia a Fürst.` },
          { who: 'sepp', text: 'Saccharin! Des is as Hoaßeste, was\'s gibt. Und d\'Finanzer ham uns eh scho im Visier – weil d\'Brandner Buam dieselb\'n Steig geh\'n wia mir und si dabei o\'stell\'n wia d\'Ochs\'n.' },
          { who: 'xaver', text: 'Drum sagt da Hehler: Solang da Verdacht über fuchzge steht, langt er nix o. Erst muaß a Ruah her, Vroni. Wia – des is dei Sach.' },
        ],
        goals: [
          { id: 'v', type: 'fn', test: S => [offen(S) === 0, `${offen(S)} Stück offen`], text: 'Erst einmal: Schaff die offene Ware in die Verstecke (Schwärzerbuch → Verstecke)', hl: BUCH + ',[data-s="tab:verstecke"],[data-s^="hide:"]', mark: 'building:kraxenkammer' },
        ],
        outro: [{ who: 'sepp', text: 'Koa Minut\'n z\'früah. Da Briafträger winkt scho vom Saumweg aufi.' }],
      },
      { id: 'hinhalten', chapter: 2, title: 'Ein Krug Schnaps',
        onStart: [call(() => { M.raid({ warn: 100, q: 0.4 }); })],
        intro: [
          { who: 'sepp', text: 'Hausdurchsuchung, scho wieder. Aber heit pressiert\'s ned: Mit am Kruag Schnaps und vui G\'red lasst si a Zöllner an halb\'n Tag hinhalt\'n. Oamoi geht des.' },
          { who: 'vroni', text: 'Ein halber Tag, in dem wir wissen, wann sie kommen. Und finden sie nichts, stehen sie im Tal als die Dummen da.' },
        ],
        goals: [
          { id: 'h', type: 'fn', test: S => { const st = M.status(); return (st.razzia && st.razzia.hin) || !st.razzia; }, text: 'Halte den Zöllner hin (Schwärzerbuch → Verdacht → „Den Zöllner hinhalten“)', hl: BUCH + ',[data-s="tab:verdacht"],[data-s="hinhalten"]', mark: 'building:kraxenkammer' },
        ],
        // Wer hinhält, weiß nicht nur, wann sie kommen: Mit schwerem Kopf klopft keiner Böden ab. Die verschobene Durchsuchung findet nur, was offen liegt.
        onComplete: [call(() => { if (pending() && M.raid({ blind: true })) toast('Hingehalten: Wenn die Finanzer am Abend kommen, suchen sie nur noch obenhin. Was im Versteck liegt, ist sicher – was offen im Lager liegt, finden sie.', 'good'); })],
        outro: [{ who: 'sepp', text: 'Bis auf d\'Nacht hamma a Ruah vor eahna – und mit dem Schnaps im Schädl klopft koana mehr an Bod\'n ab. Bloß offen derf nix lieg\'n. Und jetzt, Vroni: Wia kriag\'n ma den Verdacht owi?' }],
      },
      { id: 'wahl', chapter: 3, title: 'Drei Wege',
        onStart: [call(S => { S.flags.k4best = sw('bestochen'); })],
        intro: [
          { who: 'xaver', text: 'Am g\'schwindest\'n: A Wink an Post\'n, wo d\'Brandner heit Nacht geh\'n. Dann san de weg, und d\'Finanzer ham eahna Freid. Vergess\'n tuat da des im Tal koana – und d\'Brandner aa ned.' },
          { who: 'sepp', text: 'Oder schmier\'n. A Finanzer verdient an Dreck, der nimmt gern. Kost di an Hauf\'n Geld – und wer oamoi nimmt, der kimmt wieder.' },
          { who: 'vroni', text: 'Oder wir halten sie zum Narren: ein Lockvogel mit leerer Kraxe, den sie am Steig filzen – und eine Durchsuchung, die nichts findet. Das dauert bis in die Nacht. Aber es kostet nichts als Geduld.' },
        ],
        timers: [{ id: 'streife', at: 18, do: [call(S => { if (!S.zoll.some(z => !z.rz)) M.trigger('streife'); }), { do: 'toast', text: 'Eine Streife rückt vom Posten aus – erst zum Gamssteig, dann zur Wolfsschlucht.' }] }],
        goals: [
          { id: 'w', type: 'fn', test: () => [M.suspicion() < RUHE, `Verdacht ${Math.ceil(M.suspicion())}`],
            text: `Drück den Verdacht unter ${RUHE}: die Brandner verraten (Bande) · schmieren (Verdacht) · oder mit List – Lockvogel filzen lassen (Gänge) und die Durchsuchung ins Leere laufen lassen`,
            hl: BUCH + ',[data-s="tab:bande"],[data-s="tab:verdacht"],[data-s="rival:verraten"],[data-s^="bribe:"],[data-s^="lock:"]', mark: 'building:kraxenkammer' },
        ],
        onComplete: [call(S => { const b = S.schmuggel.bande; S.flags.k4weg = b && b.st === 'weg' ? 'verrat' : sw('bestochen') > (S.flags.k4best || 0) ? 'geld' : 'list'; if (b) b.rache = 0; })],
        outro: [{ who: 'xaver', text: 'Es werd staader um d\'Alm. Jetzt aber: Tabak und Saccharin, Vroni. Da Herr aus da Stadt wart ned gern.' }],
      },
      { id: 'auftrag', chapter: 4, title: 'Tabak und Saccharin',
        intro: [
          { who: 'sepp', text: 'Vierzehn Pfund Tabak, sechs Büchs\'n Saccharin. As Saccharin wiegt nix – zwoa Büchs\'n auf oa Pfund – aber jede Büchs\'n treibt an Verdacht wia zwoa Sack Salz.' },
          { who: 'vroni', text: 'Dann in zwei Partien, über die Nische, und nichts bleibt offen liegen. Und wer „Halt!“ hört, wirft ab.' },
        ],
        goals: [
          { id: 't', type: 'stat', key: 'schmuggel.ware.tabak', n: TABAK, text: `Bring ${TABAK} Tabak herüber` },
          { id: 's', type: 'stat', key: 'schmuggel.ware.saccharin', n: SACH, text: `Bring ${SACH} Saccharin herüber` },
        ],
        outro: [{ who: 'sepp', text: 'Ois herent. Und koa Finanzer weit und breit. Des is ma z\'staad, Vroni.' }],
      },
      { id: 'folgen', chapter: 5, title: 'Was man sät',
        onStart: [{ do: 'clock', to: 9, when: [18.5, 9], nextDay: true, fade: true, text: 'Am nächsten Vormittag …' },
          call(S => { const f = S.flags; f.k4best = sw('bestochen'); f.k4raz = f.k4razzia || 0; f.k4t = S.t; f.k4falle = 0;
            if (f.k4weg === 'verrat') { if (pending()) S.schmuggel.razzia = null; M.trigger('rache'); M.raid({ blind: true }); } })],   // sie wissen, wo sie hinlangen müssen – und suchen nur dort (und nach Offenem)
        get intro() { return weg4().intro; },
        tick: S => {
          const f = S.flags, dt = S.t - (f.k4t || 0);
          // Schweigegeld: wer nicht zahlt, über den wird geredet
          if (f.k4weg === 'geld' && !f.k4geredet && dt > 150 && sw('bestochen') < (f.k4best || 0) + 40) { f.k4geredet = true; M.addSuspicion(12, 'schweigegeld'); toast('Der Finanzer hat sein Geld nicht bekommen – und am Posten geredet. Der Verdacht steigt.', 'warn'); }
          // Die Falle: Ein „Hehler“ am helllichten Tag ist ein Finanzer in Zivil
          if (!f.k4falle && dt > 25) { f.k4falle = 1; f.k4verk = sold(); M.fenceCome(110); toast('Am helllichten Tag ruft bei der Kapelle ein Käuzchen. Der Hehler? Der Sepp kratzt sich am Kopf: „Bei Tag hat der no nia pfiffa …“', 'warn'); }
          else if (f.k4falle === 1) {
            const tr = S.trader && S.trader.state === 'waiting';
            if (sold() > (f.k4verk || 0) && !tr) { f.k4falle = 2; S.schmuggel.hehler.da = 0; M.addSuspicion(14, 'falle'); toast('Eine Falle! Der „Hehler“ zieht eine Dienstmarke aus der Joppe: ein Finanzer in Zivil. Die Ware ist weg, der Name notiert – der Verdacht steigt kräftig.', 'warn'); }
            else if (!M.fence().da || dt > 140) { f.k4falle = 2; toast('Der Fremde bei der Kapelle wartet vergeblich und steigt ab – unter der Joppe blitzt ein Dienstknopf. Wer am Tag pfeift, ist kein Kauz.', 'good'); }
          }
        },
        goals: [
          { id: 'f', type: 'fn', get text() { return weg4().text; },
            test: S => { const f = S.flags; return f.k4weg === 'verrat' ? (f.k4razzia || 0) > (f.k4raz || 0) : f.k4weg === 'geld' ? !!f.k4geredet || sw('bestochen') >= (f.k4best || 0) + 40 : true; },
            hl: BUCH + ',[data-s="tab:verstecke"],[data-s="tab:verdacht"],[data-s^="take:"],[data-s^="bribe:"]',
            mark: S => { const rz = S.schmuggel.razzia, b = rz && rz.tip && Sim.getB(rz.tip); return b ? { x: b.x, z: b.z, h: 7 } : null; } },
          { id: 'k', type: 'fn', test: S => S.flags.k4falle === 2, text: 'Ein Käuzchen am helllichten Tag? Überleg dir gut, wem du da etwas verkaufst – der echte Hehler kommt nur nachts oder mit dem Händler', mark: treff },
        ],
        get outro() { return weg4().outro; },
      },
      { id: 'liefern', chapter: 6, title: 'Der Herr aus der Stadt',
        onStart: [toEvening(21.2), call(() => { M.fenceCome(600); })],
        intro: [
          { who: 'xaver', text: 'Jetzt is\'s da echte – dreimoi g\'ruafa, bei da Nacht, wia si\'s g\'hört. Tabak und Saccharin, Vroni, und da Herr aus da Stadt is z\'fried\'n.' },
          { who: 'sepp', text: `Aber denk dro: Hoaße War treibt an Verdacht, aa beim Verkaffa. Über ${ZIEL} derf er ned steh\'n, wenn ois drunt is – sunst hamma morg\'n wieder d\'Finanzer im Haus.` },
        ],
        goals: [
          { id: 't', type: 'stat', key: 'schmuggel.verkauft.tabak', n: TABAK, text: `Verkaufe dem Hehler ${TABAK} Tabak`, hl: BUCH + ',[data-s="tab:ware"],[data-s^="sell:tabak"]', mark: treff },
          { id: 's', type: 'stat', key: 'schmuggel.verkauft.saccharin', n: SACH, text: `Verkaufe ${SACH} Saccharin`, hl: BUCH + ',[data-s="tab:ware"],[data-s^="sell:saccharin"]', mark: treff },
          { id: 'v', type: 'fn', test: () => [sw('verkauft.tabak') >= TABAK && sw('verkauft.saccharin') >= SACH && M.suspicion() < ZIEL, `Verdacht ${Math.ceil(M.suspicion())}`], text: `Halte den Verdacht dabei unter ${ZIEL} (notfalls schmieren oder eine Nacht stillhalten)`, hl: BUCH + ',[data-s="tab:verdacht"]' },
        ],
        outro: [
          { who: 'xaver', text: 'Da Herr aus da Stadt lasst dank\'n – und fragt, ob\'s des aa zentnerweis gibt. I hab g\'sagt: Für a Zentner brauch ma mehra Buckl.' },
          { who: 'sepp', text: 'Mehra Buckl, mehra Mäuler. Und a jed\'s Maul ko red\'n. Aber auf mi hört ja koana.' },
        ],
      },
    ],
    victory: { title: 'Doppeltes Spiel',
      get text() { const w = Sim.S.flags.k4weg; return (w === 'verrat' ? 'Ein Wink an den Posten, und die Brandner Buam saßen fest – der Verdacht war weg, die Rache kam postwendend, und im Tal wird Vroni das so schnell keiner vergessen.' : w === 'geld' ? 'Taler in die richtige Hand, und der Finanzer sah woandershin – bis er wieder die Hand aufhielt. Ruhe lässt sich kaufen, aber nur auf Raten.' : 'Eine leere Kraxe für die Streife, eine Durchsuchung ins Leere: Vroni hat die Finanzer zum Gespött des Tals gemacht, ohne jemanden zu verraten oder zu schmieren.') + ' Der Herr aus der Stadt hat seinen Tabak und sein Saccharin – und die Falle bei der Kapelle hat ein anderer gestellt bekommen.'; },
      stats: S => [['tabak', sw('verkauft.tabak'), 'Pfund Tabak geliefert'], ['saccharin', sw('verkauft.saccharin'), 'Büchsen Saccharin geliefert'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse'], ['salz', Math.round(M.suspicion()), 'Verdacht (von 100)']] },
  };

  // ================================ 5 · Die Bande =================================
  const B1 = 20, B2 = 44, B3 = 68, BVERK = 56;
  const WEG5 = {
    gewalt: {
      intro: [{ who: 'xaver', text: 'Vroni, im Tal is da Teife los. G\'schoss\'n is word\'n am Gamssteig, auf Finanzer! Da Bezirkshauptmann hat ans Militär telegrafiert – a Trupp Gebirgsjäger steht marschbereit.' },
        { who: 'sepp', text: 'I hab\'s g\'sagt. I sag\'s ned no amoi. No is Zeit: Sühnegeld in d\'Witwenkass, oder oana nimmt\'s auf si und geht ins Loch. Oder mir sperr\'n d\'Gewehr weg und lass\'n s\' d\'Alm durchsuacha – wer stillhalt, den vergess\'n s\'.' }],
      text: 'Das Militär rückt aus: Zahl Sühnegeld oder stell einen Schuldigen (Schwärzerbuch → Verdacht) – oder halte still, wenn die Soldaten die Alm durchkämmen (niemanden aufbieten)',
      outro: [{ who: 'sepp', text: 'Vorbei. Für diesmoi. Aber de ham jetzt unsern Nama im Büachl steh\'n, Vroni – und des Büachl hat koan doppelt\'n Bod\'n.' }] },
    list: {
      intro: [{ who: 'xaver', text: 'Achtasechzg Stückl, und koa Schuss is g\'falln. Vroni, d\'Finanzer steh\'n am Gamssteig und zähl\'n d\'Baam – und mir san längst durch.' },
        { who: 'sepp', text: 'So g\'hört si\'s. A Schwärzer, den koana siagt, braucht koa Gewehr. Jetzt aba naus mit da War, bevor do no oana kimmt.' }],
      text: 'Kein Schuss ist gefallen – das Militär bleibt im Tal',
      outro: [{ who: 'sepp', text: 'Sauber. Koa Bluat, koa Soldat. So hätt\'s da Großvater aa g\'macht.' }] },
  };
  const weg5 = () => WEG5[Sim.S.flags.k4weg] || WEG5.list;
  MISSIONS.bande = {
    id: 'bande', campaign: 'schmuggel', title: 'Die Bande', season: 'sommer', diff: 'normal', gaeste: true, schmuggel: true, schmuggelOpt: { verdacht: 28, bekannt: ['w', 'o'], ruf: 50, helfer: 2 }, tradeGoals: {},
    deadline: { day: 5, clock: 18, label: 'Viehmarkt', text: 'Der Viehmarkt ist vorbei, die Fuhrleute sind fort – und Vronis Ware liegt noch drüben oder im Heu. Ein ganzer Wagen voll, hat der Xaver versprochen. Jetzt glaubt ihm im Tal keiner mehr ein Wort.' },
    start: { clock: 7.5, weather: 'clear', ration: 1, camera: CAM, ruf: 58,
      res: { taler: 320, bretter: 40, proviant: 380, bergkaese: 12, sirup: 6, speck: 8, schnaps: 6, mehl: 10, ei: 4, gewehr: 4, munition: 48 },
      buildings: ALM.concat([KAMMER, KREUZ]), agents: PEOPLE, cows: 10, unlocked: UNLOCK_WEHR },
    setup: S => prep(S, Object.assign({ bauten: true, kund: 6, nische: 'w', wehr: true }, withAnnex(BODEN, KELLER, WAFFEN))),
    fail: FAIL,
    steps: [
      { id: 'helfer', chapter: 1, title: 'Burschen aus dem Tal',
        intro: [
          { who: 'xaver', text: `Vroni, jetzt werd\'s groß: Zum Viehmarkt in fünf Tag kemman d\'Fuhrleut aus\'m Unterland. An ganz\'n Wag\'n nehman s\' mit – ${B3} Stückl, Kaffee, Tabak, Salz, was d\' hast.` },
          { who: 'vroni', text: 'Achtundsechzig! Das sind zwölf volle Kraxen. So viele Leute kann ich der Alm nicht wegnehmen, Xaver – wer melkt denn dann?' },
          { who: 'xaver', text: 'Brauchst ned. Es hat si umag\'sproch\'n, dass ma bei dir was verdient: Zwoa Bursch\'n ausm Tal trag\'n mit, für an Fünftel vom Gwinn. De wart\'n scho hinterm Schupfa.' },
        ],
        goals: [
          { id: 'h', type: 'flag', key: 'k4helfer', text: 'Plane einen Gang mit Helfern aus dem Tal (Gang planen → „Helfer aus dem Tal +“)', hl: BUCH + ',[data-s="helfer:1"]', mark: 'building:kraxenkammer' },
          { id: 'w', type: 'fn', test: () => [brought() >= B1, cnt(brought(), B1)], text: `Bring die ersten ${B1} Stück herüber` },
        ],
        outro: [{ who: 'sepp', text: 'Trag\'n kenna s\', de zwoa. Aber seit mir zu fünft und sechst über d\'Wies ziag\'n, geht d\'Streif doppelt so oft. De san ned blöd, Vroni.' }],
      },
      { id: 'ablenkung', chapter: 2, title: 'Lärm auf der Alm',
        onStart: [call(S => { if (!S.zoll.some(z => !z.rz)) M.trigger('streife'); })],
        intro: [
          { who: 'sepp', text: 'Dann schaug\'n ma, dass s\' woanders hischaug\'n. A Fest auf da Alm, mit Musi und G\'schroa – da kemman d\'Finanzer von selber daher und spitz\'n d\'Ohr\'n. Derweil is da Steig frei.' },
          { who: 'vroni', text: 'Oder ein Lockvogel: einer mit leerer Kraxe an der Wolfsschlucht, recht auffällig. Bis sie den gefilzt haben, sind die andern am Gamssteig durch.' },
        ],
        tick: S => { if (!S.flags.k4ablenk && S.schmuggel.ablenkT > S.t) S.flags.k4ablenk = true; },
        goals: [
          { id: 'a', type: 'flag', key: 'k4ablenk', text: 'Lenk die Streifen ab: „Fest auf der Alm“, „Feuer am Hang“ oder ein Lockvogel am anderen Steig (Schwärzerbuch → Gänge)', hl: BUCH + ',[data-s^="ablenk:"],[data-s^="lock:"]', mark: 'building:kraxenkammer' },
          { id: 'w', type: 'fn', test: () => [brought() >= B2, cnt(brought(), B2)], text: `Bring insgesamt ${B2} Stück herüber` },
        ],
        outro: [{ who: 'sepp', text: 'Vieravierzge. Aber oana von de Talbuam, da Lenz … Der fragt mi heit scho as dritte Moi, wo ma\'s hilegn. Und gestern is er beim Post\'n drunt g\'seh\'n word\'n.' }],
      },
      { id: 'verraeter', chapter: 3, title: 'Der Lenz fragt zu viel',
        onStart: [call(() => { M.trigger('verraeter'); })],
        intro: [
          { who: 'vroni', text: 'Beim Posten? Der Lenz? Sepp, der hat drei kleine Geschwister daheim und keinen Vater mehr. Der braucht das Geld.' },
          { who: 'sepp', text: 'Eb\'n drum, Madl. D\'Finanzer zahl\'n aa – für an Tipp. I sag ned, dass er\'s tuat. I sag: In zwoa Tag woaß er, wo ois liegt. Schick s\' hoam, alle zwoa, mit eahnam Anteil. Dann muaß koana lüag\'n.' },
        ],
        goals: [
          { id: 'v', type: 'fn', test: () => !M.status().verrat, text: 'Einer der Talleute fragt zu viel: Schick die Helfer heim (Schwärzerbuch → Bande → „Helfer heimschicken“) – sonst plaudert er in zwei Tagen', hl: BUCH + ',[data-s="tab:bande"],[data-s="heim"]', mark: 'building:kraxenkammer' },
        ],
        outro: [{ who: 'sepp', text: 'Da Lenz hat g\'woant, wia er ganga is. Vielleicht hab i eahm Unrecht do. Aber besser a Bua woant, ois d\'Alm is hin.' }],
      },
      { id: 'wahl', chapter: 4, title: 'Schleichen oder durchbrechen',
        onStart: [call(S => { S.flags.k4t = S.t - 60; })],
        intro: [
          { who: 'xaver', text: `Vierazwanzg Stückl fehl\'n no, und jetzt steht bald zu jeder Stund a Streif am Steig. D\'Fuhrleut wart\'n ned, Vroni.` },
          { who: 'sepp', text: 'Schleich\'n geht allweil no: Lockvogel, Nebel, da andere Steig, a Etapp\'n über d\'Nisch\'n. Dauert – und kost manchmoi a Krax\'n.' },
          { who: 'xaver', text: 'Oder ihr gebt\'s de Träger a Bedeckung mit: drei, vier Mo mit\'m Gwehr. Wenn dann oana „Halt!“ schreit, bleibt d\'Krax\'n drob\'n. Vier Gwehr hätt i eich scho bracht.' },
          { who: 'sepp', text: 'De ham Karabiner, Xaver, de schiaß\'n weiter und g\'schwinder ois unsere Büchs\'n. Aus da Deckung vielleicht. Und wer auf an Finanzer schiaßt, den hol\'n d\'Soldat\'n. Aber bitte. I bin bloß da Knecht.' },
        ],
        // Die Zollwache steht jetzt dicht: Kaum ist eine Streife daheim, rückt die nächste aus
        tick: S => { const f = S.flags; if (!S.zoll.some(z => !z.rz) && !S.foes.length && !M.status().frei && S.t - (f.k4t || 0) > 75) { f.k4t = S.t; M.trigger('streife'); } else if (S.zoll.some(z => !z.rz)) f.k4t = S.t; },
        goals: [
          { id: 'w', type: 'fn', test: () => [brought() >= B3, cnt(brought(), B3)],
            text: `Bring die letzten Stück herüber, bis ${B3} beisammen sind – schleichend (Lockvogel, Ablenkung, anderer Steig) oder mit bewaffneter Bedeckung („durchbrechen“, oder die Streife angreifen)`,
            hl: BUCH + ',[data-s="bed:1"],[data-s^="modus:"],[data-s^="lock:"]', mark: 'building:kraxenkammer' },
        ],
        onComplete: [call(S => { S.flags.k4weg = sw('gefechte') > 0 ? 'gewalt' : 'list'; S.flags.k4mil = ''; if (S.flags.k4weg === 'gewalt') M.milFrist(210); })],
        outro: [{ who: 'vroni', text: 'Achtundsechzig. Alles unter dem Heu, unter dem Herrgott und im Keller. Jetzt müssen die Fuhrleute nur noch kommen.' }],
      },
      { id: 'abrechnung', chapter: 5, title: 'Die Rechnung',
        onStart: [NIGHT_TO_MORNING, { do: 'trader' }, call(() => { M.fenceCome(900); })],
        get intro() { return weg5().intro; },
        // Wer die Sache bereinigt hat, muss nicht bis zum Ende der Frist warten
        tick: S => { const m = M.military(); if (S.flags.k4weg === 'gewalt' && m.st === 'frist' && M.blood() < 1 && m.t - S.t > 4) M.milFrist(3, { still: true }); },
        goals: [
          { id: 'm', type: 'fn', get text() { return weg5().text; }, test: S => S.flags.k4weg !== 'gewalt' || MIL_AUS.includes(S.flags.k4mil),
            hl: BUCH + ',[data-s="tab:verdacht"],[data-s="suehne"],[data-s="ausliefern"]', mark: S => { const f = S.foes.find(q => q.kind === 'soldat'); return f ? { x: f.x, z: f.z, h: 5 } : null; } },
          { id: 's', type: 'fn', test: () => [sold() >= BVERK, cnt(sold(), BVERK)], text: `Verkaufe ${BVERK} Stück an die Fuhrleute (der Hehler wartet beim Händler – Schwärzerbuch → Ware & Hehler)`, hl: BUCH + ',[data-s="tab:ware"],[data-s^="sell:"]', mark: 'trader' },
        ],
        onComplete: [{ do: 'traderGo' }],
        get outro() { return weg5().outro.concat([{ who: 'xaver', text: 'Da Wag\'n is voll, d\'Fuhrleut san furt. Vroni – so vui Geld hat de Alm no nia g\'seh\'n. Bloß: Am Post\'n drunt ziagt jetzt a Neuer ei. A ganz a Scharfer, hoaßt\'s.' }]); },
      },
    ],
    victory: { title: 'Die Bande',
      get text() { return 'Achtundsechzig Stück in einer Woche, Helfer aus dem Tal, ein Lockvogel für die Streife – und einer, der zu viel gefragt hat. ' + (Sim.S.flags.k4weg === 'gewalt' ? 'Am Steig ist geschossen worden. Die Ware kam durch, aber seither kennt man Vronis Namen auch beim Militär – und Blut wäscht kein Sühnegeld ganz ab.' : 'Geschossen hat niemand: Die Finanzer haben am Gamssteig Bäume gezählt, während die Kraxen an ihnen vorbeigingen.'); },
      stats: S => [['kraxe', brought(), 'Stück Ware herübergebracht'], ['pop', sw('gaenge'), 'Gänge über die Grenze'], ['gewehr', sw('gefechte'), 'Gefechte mit der Zollwache'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse']] },
  };

  // ================================ 6 · Der Zöllner ===============================
  const KAUF = 150, SCHWEIG = 30, ERNTE = 24, EVERK = 30;
  const WEG6 = {
    gewalt: {
      intro: [{ who: 'xaver', text: 'Da Post\'n brennt, da Griesbacher is mit\'m Verband um an Schädl ins Tal owi – und drunt blas\'n s\' zum Sammeln. A Trupp Gebirgsjäger, Vroni. Mit Militärkarabiner. De kemman heit no.' },
        { who: 'sepp', text: 'Jetzt hamma\'s. Auf da frei\'n Wies schiaß\'n de uns z\'samm wia d\'Has\'n. A Wachturm muaß her, drunt am Saumweg, und a Palisad\'n, wenn d\'Brettl glanga – aus da Deckung san mir de Bessern.' },
        { who: 'vroni', text: 'Oder wir sperren die Gewehre weg, Sepp, und lassen sie suchen. Wer nicht schießt, auf den schießen sie nicht. Es ist unsere Alm – so oder so.' }],
      a: 'Rüste dich für den Soldatentrupp: Baue einen Wachturm (Bauleiste: Wehr) und biete Leute auf – oder halte still und biete niemanden auf',
      m: 'Wehre den Soldatentrupp ab – oder lass ihn die Alm durchkämmen, ohne dass ein Schuss fällt',
      outro: [{ who: 'sepp', text: 'Sie san weg. Und da Post\'n is laar – a paar Tag g\'hört d\'Grenz uns. Aber de kemman wieder, Vroni, und dann san\'s mehra. So was vergisst a Kaiser ned.' }] },
    list: {
      intro: [{ who: 'griesbacher', text: 'Man versetzt mich. Nach Galizien. „Wegen übertriebenen Diensteifers und Belästigung unbescholtener Almleute.“ Ich weiß, wem ich das verdanke, Frau Wirtin. Beweisen kann ich es nicht.' },
        { who: 'sepp', text: 'Pfiat di, Herr Oberaufseher. – Der Neue is a Junger ausm Flachland, Vroni, der kennt koan Steig und koan Menschen. Zoag eahm a brave Alm: Kaas verkaffa, freundli griaß\'n.' }],
      a: 'Zeig dem neuen Aufseher eine brave Alm: Verkaufe dem Händler 6 Laib Bergkäse',
      m: 'Kein Blut, kein Militär: Der neue Aufseher tritt seinen Dienst an',
      outro: [{ who: 'vroni', text: 'Er hat den Hut gezogen und einen Käse gekauft, Sepp. Einen ganzen Laib. Ich glaube, mit dem lässt sich leben.' }] },
    geld: {
      intro: [{ who: 'griesbacher', text: 'Wir verstehen uns, Frau Wirtin. Ich sehe, was ich sehen will – und was ich sehen will, hat seinen Preis. Dreißig Taler die Woche. Die erste Woche beginnt heute.' },
        { who: 'sepp', text: 'A Blutegel in Uniform. Aber a satter Egel beißt ned. Zahl\'n ma halt – billiger ois a Hausdurchsuchung is er allweil.' }],
      a: `Zahl dem Griesbacher sein erstes Schweigegeld: ${SCHWEIG} Taler (Schwärzerbuch → Verdacht → Schmieren)`,
      m: 'Kein Blut, kein Militär: Der Griesbacher schaut woandershin',
      outro: [{ who: 'sepp', text: 'Jetzt g\'hört er uns – oder mir eahm. So genau woaß ma des bei so oam nia.' }] },
  };
  const weg6 = () => WEG6[Sim.S.flags.k4weg] || WEG6.list;
  const milDone = S => MIL_AUS.includes(S.flags.k4mil);
  MISSIONS.zoellner = {
    id: 'zoellner', campaign: 'schmuggel', title: 'Der Zöllner', season: 'sommer', diff: 'normal', gaeste: true, schmuggel: true, schmuggelOpt: { verdacht: 80, bekannt: ['w', 'o'], ruf: 40 }, tradeGoals: {},
    start: { clock: 7.5, weather: 'clear', ration: 1, camera: CAM, ruf: 58,
      res: { taler: 380, bretter: 60, proviant: 380, bergkaese: 12, sirup: 6, speck: 8, schnaps: 6, mehl: 10, ei: 4, gewehr: 6, munition: 90, kaffee: 12, tabak: 8, saccharin: 4 },
      buildings: ALM.concat([KAMMER, KREUZ]), agents: PEOPLE, cows: 10, unlocked: UNLOCK_WEHR },
    setup: S => { prep(S, Object.assign({ bauten: true, kund: 6, nische: 'w', wehr: true, lager: { versteck_boden: { kaffee: 8, tabak: 8 } } }, withAnnex(BODEN, KELLER, WAFFEN))); },
    fail: FAIL,
    steps: [
      { id: 'quartier', chapter: 1, title: 'Der Neue am Posten',
        onStart: [call(() => { const p = M.border().post; Gfx.Cam.set({ x: p.x, z: p.z - 22, dist: 64 }); M.raid({ warn: 120, streng: true, q: 0.4 }); })],
        intro: [
          { who: 'griesbacher', text: 'Finanzwach-Oberaufseher Griesbacher. Man hat mich hierher versetzt, weil an dieser Grenze mehr Salz über den Berg geht als durchs Zollamt. Das hört jetzt auf.' },
          { who: 'griesbacher', text: 'Ich wohne ab heute am Posten. Und ich beginne, wie ich überall beginne: mit einer Hausdurchsuchung. Der gründlichen Art, Frau Wirtin. In einer Stunde.' },
          { who: 'sepp', text: 'Der moant\'s ernst, Vroni. A strenge Durchsuchung – da schaug\'n s\' in jed\'s Loch, aa in d\'Nisch\'n am Steig. Was no offen liegt: eini damit, am best\'n unter\'n Herrgott!' },
        ],
        goals: [
          { id: 'v', type: 'fn', test: S => [offen(S) === 0 || (S.flags.k4razzia || 0) >= 1, `${offen(S)} Stück offen`], text: 'Versteck die offene Ware, bevor Griesbacher mit seinen Leuten kommt (Schwärzerbuch → Verstecke)', hl: BUCH + ',[data-s="tab:verstecke"],[data-s^="hide:"]', mark: 'building:kraxenkammer' },
          { id: 'r', type: 'fn', test: S => (S.flags.k4razzia || 0) >= 1, text: 'Überstehe Griesbachers Hausdurchsuchung', mark: S => { const z = (S.zoll || []).find(q => q.rz); return z && { x: z.x, z: z.z, h: 5 }; } },
        ],
        outro: [{ who: 'sepp', text: 'Fünf Mo, zwoa Stund, jed\'s Brettl umdraht. Und beim Geh\'n hat er g\'sagt: „Auf Wiedersehen.“ Der hat des so g\'moant, Vroni.' }],
      },
      { id: 'gast', chapter: 2, title: 'Ein Stammgast',
        onStart: [{ do: 'guests', n: 1, opt: { goal: 'einkehr' }, name: 'Oberaufseher Griesbacher' }, call(() => { M.trigger('zollgast'); M.setHouse('kaffee', true); })],
        intro: [
          { who: 'vroni', text: 'Jetzt sitzt er auch noch jeden Abend bei uns im Gasthaus, Sepp. Am Ecktisch, mit einem Viertel Roten, und schaut der Kellnerin auf die Finger.' },
          { who: 'xaver', text: 'Und mir schaugt er am Schlagbaum in jed\'n Sack. Mit mir kimmt da Hehler nimmer aufi – bloß no bei da Nacht. So is koa G\'schäft z\'macha, Vroni. Der Mo muaß weg.' },
        ],
        goals: [
          { id: 'h', type: 'fn', test: () => { const h = M.house(); return !h.kaffee && !h.tabak; }, text: 'Solange Griesbacher im Gasthaus sitzt: nichts unter der Budel ausschenken (Ware & Hehler → Kaffee und Tabak: „nicht“)', hl: BUCH + ',[data-s="tab:ware"],[data-s="haus_kaffee:0"],[data-s="haus_tabak:0"]', mark: 'building:wirtshaus' },
        ],
        outro: [{ who: 'sepp', text: 'Der Mo muaß weg, sagt da Xaver. Leicht g\'sagt. Bloß wia?' }],
      },
      { id: 'wahl', chapter: 3, title: 'Wie wird man einen Zöllner los?',
        onStart: [call(S => { S.flags.k4best = sw('bestochen'); S.flags.k4raz = sw('razzien'); S.flags.k4tipp = S.schmuggel.spitzel || 0; })],
        intro: [
          { who: 'xaver', text: `Kaffa. A jeder hat sein Preis, aa a Oberaufseher – und seit er am Post\'n wohnt, kimmt ma leicht an eahm hi. ${KAUF} Taler, schätz i, in a paar Portiona. Dann g\'hört er dir. Oder du eahm.` },
          { who: 'vroni', text: 'Oder wir stellen ihn bloß. Ein falscher Tipp, „bei der Vroni liegt ein Zentner Tabak“ – er stellt die Alm auf den Kopf und findet nichts. Zum zweiten Mal. Einen solchen Eiferer versetzt man.' },
          { who: 'sepp', text: 'Dann aber sauber, Madl: koa Stückl offen im Lager, koa Krax\'n unterwegs. Der suacht an Zentner Tabak, der klopft koane Böd\'n ab – was versteckt is, bleibt versteckt. Was offen liegt, des find\'t er. Und zuahör\'n tuat er uns bloß, solang mir im Visier san.' },
          { who: 'sepp', text: 'Und oan Weg gibt\'s no, den sag i ned gern: Sechs Gwehr liegen in da Kammer. Wenn da Post\'n aushob\'n is, is aa da Griesbacher weg. Aber dann, Madl, kimmt as Militär. G\'wiss.' },
        ],
        // Der falsche Tipp: Griesbacher rückt sofort zur strengen Durchsuchung an
        // Er jagt dem „Zentner Tabak“ nach (blind: true): Verstecke bleiben unentdeckt, offene Ware findet er sicher – kein Würfel entscheidet.
        tick: S => {
          const f = S.flags;
          if ((S.schmuggel.spitzel || 0) !== (f.k4tipp || 0)) { f.k4tipp = S.schmuggel.spitzel || 0; f.k4faehrte = 1; }
          // steigt der Trupp der letzten Durchsuchung gerade erst ab, wartet der Tipp, bis er im Tal ist – er verfällt nicht
          if (f.k4faehrte === 1) {
            if (M.raid({ warn: 90, streng: true, blind: true })) {
              f.k4faehrte = 2;
              toast('Griesbacher hat angebissen: Er glaubt dem Tipp und rückt mit fünf Mann zur Durchsuchung an. Er sucht einen Zentner Tabak – Verstecke klopft er nicht ab. Aber nichts darf offen liegen!', 'warn');
              const n = offen(S), g = unterwegs();
              if (n > 0) toast(`Achtung: ${n} Stück Ware liegen noch offen im Lager – ab in die Verstecke, bevor Griesbacher im Haus steht!`, 'warn');
              if (g) toast('Achtung: Ein Gang ist noch unterwegs. Kommt er mit Ware heim, während durchsucht wird, läuft er Griesbacher in die Arme – brich ihn ab oder lass die Ware gleich in ein Versteck tragen.', 'warn');
            }
          }
          // einmal je Durchsuchung, wenn die Finanzer schon heraufsteigen und noch immer etwas offen liegt
          const rz = M.status().razzia;
          if (rz && rz.st === 'kommt' && f.k4warn !== sw('razzien') + sw('funde') + 1 && offen(S) > 0) { f.k4warn = sw('razzien') + sw('funde') + 1; toast(`Die Finanzer sind schon am Saumweg, und ${offen(S)} Stück liegen offen im Lager! Verstecken – sonst war der Tipp umsonst.`, 'warn'); }
        },
        goals: [
          { id: 'w', type: 'fn',
            test: S => {
              const f = S.flags, b = sw('bestochen') - (f.k4best || 0), n = offen(S), q = M.status().razzia, rz = !!q && q.st !== 'ab';
              const lage = rz ? (n > 0 ? `Durchsuchung: ${n} Stück offen!` : unterwegs() ? 'Durchsuchung: ein Gang ist unterwegs!' : 'Durchsuchung: alles versteckt') : b > 0 ? `${Math.min(b, KAUF)} / ${KAUF} Taler` : n > 0 ? `${n} Stück offen` : '';
              return [b >= KAUF || sw('razzien') > (f.k4raz || 0) || !!f.k4posten, lage];
            },
            text: `Werde den Griesbacher los: ${KAUF} Taler Schmiergeld (Verdacht → Schmieren) · ein falscher Tipp und eine Durchsuchung ohne Fund (Verdacht → „Falschmeldung liefern“, solange die Alm im Visier ist; dabei darf nichts offen liegen und kein Gang unterwegs sein – Verstecktes findet er nicht) · oder Wehrleute aufbieten und den Grenzposten ausheben (Posten anwählen)`,
            hl: BUCH + ',[data-s="tab:verdacht"],[data-s^="bribe:"],[data-s="spitzel"],[data-s="sturm"],[data-act="swStorm"],[data-act="kMuster"]', mark: () => { const p = M.border().post; return { x: p.x, z: p.z, h: 7 }; } },
        ],
        onComplete: [call(S => {
          const f = S.flags; f.k4weg = f.k4posten ? 'gewalt' : sw('bestochen') - (f.k4best || 0) >= KAUF ? 'geld' : 'list'; f.k4mil = ''; f.k4best = sw('bestochen'); f.k4kaese = Sim.stat('sold.bergkaese');
          const v = M.suspicion();
          if (f.k4weg === 'list' && v > 32) M.addSuspicion(32 - v, 'versetzt');
          if (f.k4weg === 'geld' && v > 45) M.addSuspicion(45 - v, 'gekauft');
          if (f.k4weg === 'gewalt') { M.setBlood(Math.min(M.blood(), 7.5)); M.milFrist(300); }   // ein Soldatentrupp, kein Halbzug – und er kommt noch heute
        })],
        outro: [{ who: 'sepp', text: 'G\'scheh\'n is g\'scheh\'n. Jetzt schaug\'n ma, was nachkimmt.' }],
      },
      { id: 'folgen', chapter: 4, title: 'Was nachkommt',
        unlock: ['wachturm', 'palisade', 'tor'],
        onStart: [{ do: 'trader' }],
        get intro() { return weg6().intro; },
        tick: S => {
          const f = S.flags, m = M.military(); if (f.k4weg !== 'gewalt') return;
          // steht der Turm (oder ist die Sache bereinigt), wartet niemand die ganze Frist ab
          if (m.st === 'frist' && m.t - S.t > 45 && (Sim.builtOf('wachturm').length > 0 || M.blood() < 1)) { M.milFrist(M.blood() < 1 ? 3 : 45, { still: true }); if (M.blood() >= 1) toast('Der Ausguck meldet Staub am Saumweg: Die Soldaten sind früher dran als gedacht!', 'warn'); }
        },
        goals: [
          { id: 'a', type: 'fn', get text() { return weg6().a; },
            test: S => { const f = S.flags; return f.k4weg === 'gewalt' ? Sim.builtOf('wachturm').length > 0 || milDone(S) || M.military().st === 'da' : f.k4weg === 'geld' ? [sw('bestochen') >= (f.k4best || 0) + SCHWEIG, cnt(sw('bestochen') - (f.k4best || 0), SCHWEIG)] : [Sim.stat('sold.bergkaese') >= (f.k4kaese || 0) + 6, cnt(Sim.stat('sold.bergkaese') - (f.k4kaese || 0), 6)]; },
            hl: '[data-build="wachturm"],#trade-btn,[data-s^="bribe:"]', mark: S => S.flags.k4weg === 'gewalt' ? { x: TURM.x, z: TURM.z, h: 9 } : S.trader ? { x: S.trader.x, z: S.trader.z, h: 5 } : null },
          { id: 'm', type: 'fn', get text() { return weg6().m; }, test: S => S.flags.k4weg !== 'gewalt' || milDone(S), mark: S => { const q = S.foes.find(x => x.kind === 'soldat'); return q ? { x: q.x, z: q.z, h: 5 } : null; } },
        ],
        get outro() { return weg6().outro; },
      },
      { id: 'ernte', chapter: 5, title: 'Freie Bahn',
        onStart: [call(() => { M.fenceCome(1200); M.setHouse('kaffee', true); M.setHouse('tabak', true); })],
        intro: [
          { who: 'xaver', text: `Da Griesbacher is weg vom Fenster, Vroni, und da Hehler wart scho. Jetzt hol ma nach, was liegenblieb\'n is: ${ERNTE} Stückl umatrag\'n, ${EVERK} verkaffa.` },
          { who: 'sepp', text: 'Solang\'s geht, geht\'s. I schaug derweil nach de Küah – oana muaß auf dera Alm ja no was Ehrlich\'s arbat\'n.' },
        ],
        goals: [
          { id: 'w', type: 'fn', test: () => [brought() >= ERNTE, cnt(brought(), ERNTE)], text: `Bring ${ERNTE} Stück Ware herüber` },
          { id: 's', type: 'fn', test: () => [sold() >= EVERK, cnt(sold(), EVERK)], text: `Verkaufe ${EVERK} Stück (Hehler bei der Kapelle oder mit dem Händler)`, hl: BUCH + ',[data-s="tab:ware"],[data-s^="sell:"]', mark: treff },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [
          { who: 'xaver', text: 'So a Woch hamma no nia g\'habt, Vroni. Aber oans muaß i da sag\'n: Im Bezirksamt red\'n s\' von deiner Alm. Ned vom Kaas.' },
          { who: 'vroni', text: 'Ich weiß, Xaver. Lang geht das nicht mehr gut. Einmal noch – ein großes Mal – und dann muss Schluss sein. So oder so.' },
        ],
      },
    ],
    victory: { title: 'Der Zöllner',
      get text() { const w = Sim.S.flags.k4weg; return w === 'gewalt' ? 'Der Grenzposten ist ausgehoben, Griesbacher mit verbundenem Kopf im Tal – und der Soldatentrupp, der ihn rächen sollte, ist wieder abgerückt. Für ein paar Tage gehört die Grenze der Bande. Aber im Bezirksamt liegt jetzt ein Akt mit Vronis Namen, und er ist rot unterstrichen.' : w === 'geld' ? 'Hundertfünfzig Taler, in Portionen: Oberaufseher Griesbacher sieht seither nur noch, was er sehen will. Billig ist er nicht, und satt wird er nie – aber wer zahlt, hat seine Ruhe. Vorerst.' : 'Ein falscher Tipp, eine Alm voller Käse und ein Oberaufseher, der zum zweiten Mal nichts findet: Griesbacher ist nach Galizien versetzt, „wegen übertriebenen Diensteifers“. Sein Nachfolger kauft bei Vroni einen Laib Bergkäse und zieht den Hut.'; },
      stats: S => [['kraxe', brought(), 'Stück Ware herübergebracht'], ['taler', sw('bestochen'), 'Taler Schmiergeld'], ['gewehr', Sim.stat('kampf.zoellner') + Sim.stat('kampf.soldat'), 'gefallene Uniformierte'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse']] },
  };

  // ================================ 7 · Über alle Berge ===========================
  const COUP1 = 12, COUP = 36, KASSE = 420, EXPED = 8;   // EXPED: Stärke der Strafexpedition – auf die kleine Jochalm zugeschnitten (im freien Spiel wären es elf Mann)
  const ENDE = {
    rein: 'Das Sühnegeld liegt in der Witwenkasse, im Haus findet sich nichts als Käse, und die Strafexpedition bleibt im Tal. Vroni hat das Schwärzerbuch in der Glut der Feuerstelle verbrannt. Die Alm ist reingewaschen – so rein, wie eine Alm an der Grenze eben sein kann.',
    bande: 'Die Strafexpedition ist am Wachturm und an den Gewehren der Almleute gescheitert. Die Grenze gehört der Bande – für jetzt. Im Tal nennt man Vroni seither die Jochwirtin und zieht den Hut ein wenig tiefer. Und im Bezirksamt rechnet man aus, wie viele Soldaten man beim nächsten Mal braucht.',
    fort: 'Als die Soldaten die Jochalm durchkämmen, finden sie kalte Herde und leere Ställe. Vroni, der Sepp und die Leute sind mit dem Gewinn des letzten Gangs über das Schafjoch – über alle Berge. Im Frühjahr, wenn der Akt verstaubt ist, treibt jemand wieder Vieh herauf. Es heißt, sie sehe der Vroni ähnlich.',
  };
  MISSIONS.ueberberge = {
    id: 'ueberberge', campaign: 'schmuggel', title: 'Über alle Berge', season: 'sommer', diff: 'normal', schmuggel: true, schmuggelOpt: { verdacht: 82, bekannt: 'alle', ruf: 40 }, tradeGoals: {},
    map: { size: 'mittel', land: 'hochgebirge' },
    start: { clock: 7.5, weather: 'clear', ration: 1, camera: { x: -8, z: -14, dist: 92, az: 0.3 },
      // bergzeug: Wer übers Schafjoch geht, nimmt Seil und Steigeisen mit (2g_hochgebirge.js) – ohne wäre jeder Gang über den Pass riskanter (Sim.berg.gefahr())
      res: { taler: 150, bretter: 60, proviant: 380, bergkaese: 14, sirup: 4, speck: 8, schnaps: 6, mehl: 10, gewehr: 8, munition: 120, bergzeug: 4 },
      buildings: JOCH, agents: PEOPLE, cows: 6, unlocked: UNLOCK_WEHR.filter(t => !['tanzboden', 'bruecke', 'almhuette', 'wirtshaus', 'lager_gaeste', 'fischer'].includes(t)) },
    setup: S => {
      prep(S, { lvl: { wohnhuette: 2, almhaus: 1 }, annex: [['almhaus', 'kueche'], BODEN, KELLER, WAFFEN], knechte: 10, hens: 5, bauten: true, kund: 6, wehr: true });
      M.setBlood(6); M.milFrist(1e6, { stufe: 2, still: true });   // die Strafexpedition ist beschlossen – wann sie ausrückt, bestimmt das Drehbuch
    },
    fail: FAIL,
    steps: [
      { id: 'aufgeflogen', chapter: 1, title: 'Aufgeflogen',
        onStart: [call(S => { S.flags.k4t = S.t; })],
        intro: [
          { who: 'xaver', text: 'Aus is, Vroni. Im Bezirksamt liegt a Akt, so dick wia a Brotloab: da Post\'n, d\'Schüss am Steig, as Saccharin. In zwoa Tag ruckt a Strafexpedition aus – acht Mo und a Leutnant.' },
          { who: 'vroni', text: 'Darum sind wir herauf auf deine alte Jochalm, Sepp. Hier ist die Grenze kein Waldsteig mehr, sondern das Schafjoch – und drüben wartet die größte Partie, die wir je getragen haben.' },
          { who: 'sepp', text: 'Übers Joch geht\'s durch\'n Gletscherbruch, Madl. Spalt\'n, so tiaf wia da Kirchturm. Wer da einifallt, den muaß oana mit\'m Seil hol\'n – drum schick nia alle auf oamoi. Und schau aufs Wetter.' },
          { who: 'xaver', text: 'Oan letzt\'n Coup, Vroni. Mit dem Geld kost da an Fried\'n kaffa, di wehr\'n oder verschwind\'n. Aber z\'erst muaß d\'War umi.' },
        ],
        goals: [
          { id: 'g', type: 'fn', test: () => [brought() >= COUP1, cnt(brought(), COUP1)], text: `Schick die erste Partie über das Schafjoch: ${COUP1} Stück (Schwärzerbuch → Steig „Über den Pass“ – Saccharin und Tabak bringen am meisten)`, hl: BUCH + ',[data-s="pfad:pass"]', mark: steig('pass') },
        ],
        outro: [{ who: 'sepp', text: 'Durch san s\'. Aber schau zum Joch aufi, Vroni: Da Himmel werd gelb, und d\'Schaf drent am Hang druck\'n si z\'samm. Des kenn i.' }],
      },
      { id: 'wettersturz', chapter: 2, title: 'Wettersturz',
        onStart: [call(() => { Sim.berg.wettersturz({ warn: 75, dur: 110 }); })],
        intro: [
          { who: 'sepp', text: 'A Wettersturz! In oaner Stund is drob\'n Winter – Schneetreib\'n, dass d\' d\'eigne Hand ned siagst, und as Joch is zua. Wer jetzt no drob\'n is, den find\'n ma im Fruahjahr.' },
          { who: 'sepp', text: 'Brich ab, was unterwegs is, und schick koan mehr aufi, bis\'s vorbei is. D\'War lauft uns ned davo. D\'Leut scho.' },
        ],
        goals: [
          { id: 'w', type: 'fn', test: () => Sim.stat('berg.wetterstuerze') >= 1 && !Sim.berg.storm(), text: 'Überstehe den Wettersturz: Schick niemanden über den Pass, solange er tobt (laufende Gänge im Schwärzerbuch: „Abbrechen“)', hl: BUCH + ',[data-s^="abbruch:"]' },
          { id: 'l', type: 'fn', test: () => !Sim.berg.falls().length, text: 'Wer in eine Spalte gestürzt ist, wird geborgen (die Leute rücken von selbst mit dem Seil aus)', mark: () => { const f = Sim.berg.falls()[0]; return f ? { x: f.x, z: f.z, h: 5 } : null; }, after: 'w' },
        ],
        // Der Wettersturz hat auch den Grenzposten eingeschneit: Bis übermorgen rückt keine Streife aus (S.schmuggel.frei)
        onComplete: [call(S => { S.schmuggel.frei = Math.max(S.schmuggel.frei || 0, S.day + 2); }), { do: 'toast', text: 'Der Grenzposten ist eingeschneit: Die Finanzer schaufeln sich frei – vorerst rückt keine Streife aus.', kind: 'good' }],
        outro: [{ who: 'vroni', text: 'Es reißt auf. Alle sind da, Sepp – durchgezählt, zweimal. Und unten am Posten schaufeln sie Schnee: Jetzt holen wir den Rest.' }],
      },
      { id: 'coup', chapter: 3, title: 'Der letzte Coup',
        intro: [
          { who: 'xaver', text: `No ${COUP - COUP1} Stückl lieg\'n drent, Vroni. Und da Hehler kimmt heit selber aufi – solang d\'Finanzer Schnee schaufeln, traut er si aa am Tag. Er wart bei da Kapell\'n, bis ois beinand is.` },
          { who: 'vroni', text: `${KASSE} Taler müssen in die Kasse, Sepp. Was wir damit tun – das überlege ich mir, wenn ich sie habe.` },
        ],
        timers: [{ id: 'hehler', at: 5, do: [call(() => { M.fenceCome(3000); })] }],
        goals: [
          { id: 'c', type: 'fn', test: () => [brought() >= COUP, cnt(brought(), COUP)], text: `Bring insgesamt ${COUP} Stück über das Schafjoch`, mark: steig('pass') },
          { id: 'k', type: 'res', key: 'taler', n: KASSE, text: `Mach die Ware zu Geld: ${KASSE} Taler in der Kasse (Schwärzerbuch → Ware & Hehler)`, hl: BUCH + ',[data-s="tab:ware"],[data-s^="sell:"]', mark: treff },
        ],
        outro: [{ who: 'xaver', text: 'Des is as meiste Geld, des i je auf oam Hauf\'n g\'seh\'n hab. Und des Letzte, Vroni: Drunt blas\'n s\' zum Abmarsch. Morg\'n in da Friah san s\' da.' }],
      },
      { id: 'entscheidung', chapter: 4, title: 'Was aus der Alm wird',
        unlock: ['wachturm', 'palisade', 'tor'],
        onStart: [call(S => { S.flags.k4mil = ''; if (M.blood() < 6) M.setBlood(6); M.milFrist(260, { stufe: 2, n: EXPED }); })],
        intro: [
          { who: 'vroni', text: 'Drei Wege, Sepp. Der erste: Ich zahle. Sühnegeld für die Witwenkasse, bis kein Blut mehr an unserem Namen klebt – dann bleibt die Expedition im Tal, und die Alm bleibt uns.' },
          { who: 'sepp', text: 'Da zwoate: Mir bleib\'n und wehr\'n uns. Acht Gwehr, a Wachturm an Saumweg hibaut, und aufa kemman s\' oana hinter\'m andern. Acht Mo mit Karabiner … schee werd des ned. Aber ob\'n san mir.' },
          { who: 'xaver', text: 'Und da dritte: Ihr geht\'s. As Geld in Rucksack, d\'Gwehr in Brunn\'n, und wenn d\'Soldat\'n kemman, rührt si koa Hand. Sollen s\' a laare Alm durchsuacha. Über alle Berg, Vroni – und im Fruahjahr schaug\'n ma weiter.' },
        ],
        tick: S => { const m = M.military(); if (m.st === 'frist' && M.blood() < 1 && m.t - S.t > 4) M.milFrist(3, { stufe: 2, n: EXPED, still: true }); },
        goals: [
          { id: 'e', type: 'fn', test: S => { const m = M.military(); return [MIL_AUS.includes(S.flags.k4mil), m.st === 'frist' ? `Blutzoll ${M.blood()}` : '']; },
            text: 'Entscheide, was aus der Alm wird: Sühnegeld zahlen, bis der Blutzoll getilgt ist (Schwärzerbuch → Verdacht) · die Strafexpedition abwehren (Wehrleute, Wachturm, Palisade) · oder stillhalten: niemanden aufbieten, keinen Wachturm besetzen',
            hl: BUCH + ',[data-s="tab:verdacht"],[data-s="suehne"],[data-s="ausliefern"],[data-act="kMuster"]', mark: S => { const q = S.foes.find(x => x.kind === 'soldat'); return q ? { x: q.x, z: q.z, h: 5 } : { x: TURM_JOCH[0], z: TURM_JOCH[1], h: 9 }; } },
        ],
        // Xavers Abschied: ein Muli voll Vorrat (damit trägt auch „Hier weiterspielen“ auf der kargen Jochalm)
        onComplete: [call(S => { const p = S.flags.k4mil; S.flags.k4ende = p === 'abgesagt' ? 'rein' : p === 'abgewehrt' ? 'bande' : 'fort'; }),
          { do: 'give', res: { proviant: 220 } }, { do: 'toast', text: 'Der Xaver lässt ein Muli voll Mehl, Speck und Dörrobst da – „für alle Fälle“ (+220 Proviant).', kind: 'good' }],
        outro: [
          { who: 'sepp', text: 'So. Jetzt is\'s, wia\'s is. I hab mei Lebtag g\'moant, a Alm is Kaas und Küah und a Herrgott am Weg. Dass unter dem Herrgott amoi Tabak liegt, hätt i ned denkt.' },
          { who: 'vroni', text: 'Den Leuten im Tal hat das Salz gefehlt, Sepp. Damit hat es angefangen. Wo es aufgehört hat – das sollen andere sagen.' },
          { who: 'xaver', text: 'I sag da, wo\'s aufhört: nirgends. Drunt im Tal werd as Brot teurer, d\'Soldat\'n bleib\'n im Land, und koana woaß, was da Herbst bringt. Unsichere Zeit\'n, Vroni. Da braucht ma Leut wia di.' },
        ],
      },
    ],
    victory: { title: 'Über alle Berge',
      get text() { return 'Der letzte Coup ist über das Schafjoch gegangen, durch Gletscherbruch und Wettersturz. ' + (ENDE[Sim.S.flags.k4ende] || ENDE.fort); },
      outlook: 'Du hast die Kampagne <b>„Schmugglerwaren“</b> gemeistert! Das Finale steht bevor: In <b>„Unsichere Zeiten“</b> kommen Missernten, Seuchen und Soldaten ins Tal – und die Alm muss zeigen, was sie aushält. Bis dahin gehört sie dir.',
      stats: S => [['kraxe', brought(), 'Stück über das Schafjoch'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse'], ['gewehr', Sim.stat('kampf.soldat'), 'gefallene Soldaten'], ['pop', S.agents.length, 'Leute auf der Alm']] },
  };
})();
