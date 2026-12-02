// ---------------------------------------------------------------------------
// MISSIONEN der Kampagne I „Käse und Holunder“ (2–5). Das Tutorial steht in 10_data.js, die Steuerung in 70_tutorial.js.
//
//   sommer    Der erste Almsommer    Ausbauen statt neu bauen, Gebäudegrenze, Fischer, Hühner und Küche, Wetterhahn · Hochwasser, Wolfsrudel
//   bluete    Holunderblüte          Brücke und zweite Alm, Jagd, Fieber, Brand und Reparatur, Gasthaus · Großauftrag mit Stichtag
//   schulden  Schnaps und Schulden   Schulden in drei Raten, Wachturm, Waffenkammer und Gewehre · Viehdiebe, Mure
//   markttag  Der große Markttag     alles zusammen · Söldnerüberfall, früher Wintereinbruch, Lieferung zum Stichtag
//
// Jede Mission beginnt auf einer vorbereiteten Alm: start.buildings/knechte/cows wie im Kern, den Rest (Ausbaustufen, Einbauten,
// weitere Knechte, Kühe im zweiten Stall, Hühner) richtet mission.setup(S) her – der Haken unten ruft es am Ende von Sim.newGame.
// Diese Datei kennt kein DOM: Funktionen in den Missionsdaten laufen erst zur Laufzeit (dann gibt es UI, Gfx und Tutorial).
// ---------------------------------------------------------------------------
Sim.hooks.newGame.push((S, mission) => { S.tut.v = 2; if (mission && mission.setup) mission.setup(S); });
// Spielstände des Tutorials aus der Zeit vor den Kapiteln „Feierabend“ und „Der Wolf“: die Schrittnummern haben sich verschoben
Sim.hooks.migrate.push(S => {
  if (!S.tut || S.tut.v) return;
  if (S.mission === 'tutorial') { if (S.tut.step >= 10) S.tut.step += 3; else if (S.tut.step >= 8) S.tut.step += 2; }
  S.tut.v = 2;
});

(() => {
  // ------------------------------ Startaufstellungen ------------------------------
  const CORE = [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 }];
  // Die Alm, wie sie das Tutorial hinterlässt
  const HOME = CORE.concat([{ type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'holzfaeller', x: -42, z: -4, rot: 1 }, { type: 'weide', x: 30, z: -24, rot: 0 }, { type: 'stall', x: 28, z: -8, rot: 0 },
    { type: 'sennerei', x: 13, z: 1, rot: 0 }, { type: 'kaesekeller', x: 2, z: -30, rot: 0 }, { type: 'sudhuette', x: 17, z: 20, rot: 3 }, { type: 'feuerstelle', x: -4, z: -18, rot: 0 }]);
  // … nach dem ersten Almsommer (ohne Fischerhütte: sieben von acht Hauptgebäuden)
  const SUMMER = HOME.concat([{ type: 'weide', x: 44, z: 2, rot: 0 }, { type: 'stall', x: 28, z: 9, rot: 0 }, { type: 'huehnerstall', x: -20, z: 4, rot: 0 }, { type: 'wetterhahn', x: 18, z: -8, rot: 0 }]);
  const FISCHER = { type: 'fischer', x: 48, z: 18, rot: 0 };
  // … mit Brücke und zweiter Alm am Ostufer
  const EAST = [{ type: 'bruecke', x: 55, z: 38, rot: 0 }, { type: 'almhuette', x: 72, z: 34, rot: 0 }, { type: 'sudhuette', x: 66, z: 26, rot: 0 }, { type: 'jagdhuette', x: 78, z: 20, rot: 0 }, { type: 'wirtshaus', x: 74, z: 50, rot: 0 }];
  const TURM = { type: 'wachturm', x: 2, z: 30, rot: 0 };
  const PEOPLE = [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }, { name: 'Sepp', look: 'sepp', x: -1, z: 5 }];
  const CAM = { x: 4, z: 0, dist: 70, az: 0.35 };
  const BASE_UNLOCK = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette', 'feuerstelle'];
  const SUMMER_UNLOCK = BASE_UNLOCK.concat(['fischer', 'huehnerstall', 'kueche', 'wetterhahn']);
  const EAST_UNLOCK = SUMMER_UNLOCK.concat(['bruecke', 'almhuette', 'jagdhuette', 'wirtshaus', 'lager_gaeste']);

  // Richtet eine Startaufstellung fertig her: o = { lvl: { typ: stufe }, annex: [[wirt, typ]], knechte, stall2 (Kühe, die in den zweiten Stall ziehen), hens }
  function prep(S, o) {
    const X = Sim.X;
    for (const t in o.lvl || {}) for (const b of S.buildings) if (b.type === t) b.lvl = o.lvl[t];
    for (const [host, type] of o.annex || []) {
      const h = S.buildings.find(b => b.type === host); if (!h) continue;
      const b = { id: S.nextId++, type, x: h.x, z: h.z, rot: h.rot, prog: 1, worker: null, host: h.id };
      if (BUILDINGS[type].slots) b.slots = [];
      S.buildings.push(b); Bus.emit('building:add', b);
    }
    // Knechte auf die freien Betten verteilen (Almhaus, Wohnhäuser, Almhütte)
    for (let i = 0; i < (o.knechte || 0); i++) {
      const h = Sim.housing().free[0]; if (!h) break;
      const d = Sim.doorOf(h);
      X.addAgent({ name: X.freshName(NAMES.knecht, S.agents.map(a => a.name), NAMES.hof), look: 'knecht', x: d[0] + (i % 3) - 1, z: d[1] + 1 + (i % 2), home: h.id });
    }
    const st = S.buildings.filter(b => b.type === 'stall');
    if (o.stall2 && st[1]) for (const c of S.cows.slice(-o.stall2)) { c.stall = st[1].id; const p = X.pasturePoint(c); c.x = p[0]; c.z = p[1]; }
    const hs = S.buildings.find(b => b.type === 'huehnerstall');
    if (hs && o.hens && Sim.hof) for (let i = 0; i < o.hens; i++) Sim.hof.addHen(hs.id);
    X.assignJobs();
  }
  const first = type => Sim.S.buildings.find(b => b.type === type && b.prog >= 1);
  // Steht das Gebäude so nah am Bach, dass ein Hochwasser es erreicht?
  const floodRisk = b => { const r = Sim.rectOf(b.type, b.x, b.z, b.rot), f = Sim.events.flooded; return Math.max(f(b.x, b.z), f(r.x0, r.z0), f(r.x1, r.z0), f(r.x0, r.z1), f(r.x1, r.z1)) > 0; };
  const damaged = S => { const b = S.buildings.find(b => Sim.hpOf(b) < 1); return b && { x: b.x, z: b.z, h: (BUILDINGS[b.type].h || 4) + 3 }; };
  const guns = S => Math.floor(S.res.gewehr || 0) + S.agents.filter(a => a.duty && a.duty.arm === 'gewehr').length;
  const pay = n => [{ do: 'give', res: { taler: -n } }, { do: 'call', fn: () => Sim.addStat('paid', n) }, { do: 'toast', text: `${n} Taler gehen an den Brennerwirt.`, kind: 'good' }];
  const NIGHT_TO_MORNING = { do: 'clock', to: 7.5, when: [20.3, 5], nextDay: true, fade: true, text: 'Am nächsten Morgen …' };
  const lostHerd = { test: S => S.cows.length < 2, text: 'Von der Herde ist kaum etwas übrig. Ohne Kühe kein Käse – und ohne Käse keine Alm.' };

  // =========================== 2 · Der erste Almsommer ============================
  MISSIONS.sommer = {
    id: 'sommer', campaign: 'kaese', title: 'Der erste Almsommer', season: 'sommer', tradeGoals: {},
    start: {
      clock: 7.5, weather: 'clear', ration: 1, camera: CAM,
      res: { taler: 130, bretter: 22, proviant: 110, bergkaese: 3, sirup: 4 },
      buildings: HOME, agents: PEOPLE, knechte: 2, cows: 4, unlocked: BASE_UNLOCK,
    },
    fail: [lostHerd],
    steps: [
      { id: 'ausbau', chapter: 1, title: 'Enge Stuben',
        intro: [
          { who: 'vroni', text: 'Unser erster ganzer Sommer auf der Alm! Der Xaver will im Herbst jede Woche Käse holen – dafür brauchen wir mehr Kühe und mehr Hände.' },
          { who: 'sepp', text: 'Händ scho – aber wo soin\'s schlafa? Und Obacht, Vroni: A Alm tragt bloß acht Hauptgebäude und zwoa Weid\'n. Der Platz is kostbar!' },
          { who: 'sepp', text: 'Drum bau ma ned neu, sondern aus: Klick d\'Wohnhütt\'n o und mach a Wohnhaus draus. Vier Bett\'n statt zwoa – und koa Fleckerl Wies\'n geht verlor\'n.' },
        ],
        goals: [
          { id: 'up', type: 'lvl', b: 'wohnhuette', lvl: 1, text: 'Baue die Wohnhütte zum Wohnhaus aus (Wohnhütte anwählen → „Ausbauen“)', mark: 'building:wohnhuette', hl: '[data-act="upgrade"]' },
          { id: 'pop', type: 'pop', n: 6, text: 'Warte, bis zwei neue Knechte einziehen', after: 'up' },
        ],
        outro: [{ who: 'sepp', text: 'Zwoa neue Buam, und d\'Alm is koan Schritt enger wor\'n. So g\'fallt ma des!' }],
      },
      { id: 'stall2', chapter: 2, title: 'Der zweite Stall',
        intro: [
          { who: 'sepp', text: 'Sechs Küah fasst a Stall, mehra ned. Für zehne brauch ma an zwoat\'n – und a zwoate Weid\' daneb\'n schadt aa ned.' },
          { who: 'vroni', text: 'Dann sind es schon sieben von acht Gebäuden, Sepp. Viel Luft bleibt uns da nicht.' },
        ],
        goals: [
          { id: 's', type: 'built', b: 'stall', n: 2, text: 'Baue einen zweiten Kuhstall', hl: '[data-build="stall"]' },
          { id: 'c', type: 'cows', n: 8, text: 'Bringe die Herde auf 8 Kühe (Stall anwählen → „Kuh holen“)', hl: '[data-act="buycow"]' },
        ],
        outro: [{ who: 'sepp', text: 'Hörst as? Des is koa Glöckerl mehr, des is a ganz\'s G\'läut!' }],
      },
      { id: 'fischer', chapter: 3, title: 'Forellen aus dem Bergbach',
        unlock: ['fischer'],
        onStart: [{ do: 'focus', x: 44, z: 14, dist: 56 }],
        intro: [
          { who: 'sepp', text: 'Mehra Mäuler, mehra Hunger – da Proviant schmilzt wia da Schnee im Mai. Aber da Bach is voller Forell\'n!' },
          { who: 'sepp', text: 'Bau a Fischerhütt\'n ganz nah ans Wasser. Dann is d\'Alm allerdings voll: acht von acht.' },
        ],
        goals: [
          { id: 'b', type: 'built', b: 'fischer', n: 1, text: 'Baue eine Fischerhütte direkt am Bach', hl: '[data-build="fischer"]', mark: [48, 18] },
          { id: 'f', type: 'stat', key: 'caught.forelle', n: 4, text: 'Fange 4 Forellen' },
        ],
        outro: [{ who: 'vroni', text: 'Frisch aus dem Bach in die Pfanne – das hätt dem Großvater geschmeckt.' }],
      },
      { id: 'kueche', chapter: 4, title: 'Hühner und Küche',
        unlock: ['huehnerstall', 'kueche'],
        onStart: [{ do: 'trader' }, { do: 'focus', x: -6, z: 4, dist: 52 }],
        intro: [
          { who: 'sepp', text: 'Jetzt is d\'Alm voll – und trotzdem geht no was! Kloane Sach\'n wia a Hennastall zähl\'n ned mit, und a Kuchl bau ma oafach ins Almhaus eini.' },
          { who: 'vroni', text: 'Eine Küche! Eier, Milch und Mehl – daraus wird Kaiserschmarrn. Der macht dreimal so satt wie die Zutaten allein.' },
          { who: 'sepp', text: 'Da Xaver is grad herob\'n: Kauf eahm Mehl ab. Und bau\'s Almhaus aus – dann hat d\'Köchin a Bett und für an zwoat\'n Einbau is aa no Platz.' },
        ],
        goals: [
          { id: 'h', type: 'built', b: 'huehnerstall', n: 1, text: 'Baue einen Hühnerstall (Kleinbau – zählt nicht zu den acht Gebäuden)', hl: '[data-build="huehnerstall"]' },
          { id: 'n', type: 'fn', test: S => { const v = S.hens ? S.hens.length : 0; return [v >= 4, `${Math.min(v, 4)} / 4`]; }, text: 'Kaufe 4 Hühner (Hühnerstall anwählen)', mark: 'building:huehnerstall', hl: '[data-act="buyhen"]', after: 'h' },
          { id: 'a', type: 'lvl', b: 'almhaus', lvl: 1, text: 'Baue das Almhaus aus (Almhaus anwählen → „Ausbauen“)', mark: 'building:almhaus', hl: '[data-act="upgrade"]' },
          { id: 'k', type: 'built', b: 'kueche', n: 1, text: 'Baue eine Almküche ins Almhaus ein (Almhaus anwählen → „Einbauen“)', mark: 'building:almhaus', hl: '[data-act="annex:kueche"]' },
          { id: 'm', type: 'fn', test: S => { const v = Math.floor(S.res.mehl || 0); return [v >= 4 || Sim.stat('cooked') > 0, `${Math.min(v, 4)} / 4`]; }, text: 'Kaufe 4 Säcke Mehl beim Händler', mark: 'trader', hl: '#trade-btn' },
          { id: 'c', type: 'stat', key: 'cooked', n: 2, text: 'Koche 2 Schmankerl (Eier, Milch und Mehl müssen vorrätig sein)' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'sepp', text: 'Mmh! Wennst so weiterkochst, Vroni, geht koana von de Buam mehr ins Tal owi.' }],
      },
      { id: 'hahn', chapter: 5, title: 'Der Wetterhahn',
        unlock: ['wetterhahn'],
        intro: [{ who: 'sepp', text: 'Zwoa Ställ und bald zehn Küah – wenn da \'s Wetter umschlagt, rennst di narrisch. Stell an Wetterhahn auf: Draht er si ins Gwitter, treib\'n d\'Hirten von selber ei.' }],
        goals: [
          { id: 'b', type: 'built', b: 'wetterhahn', n: 1, text: 'Stelle einen Wetterhahn auf', hl: '[data-build="wetterhahn"]' },
          { id: 'c', type: 'cows', n: 10, text: 'Bringe die Herde auf 10 Kühe' },
        ],
        outro: [{ who: 'sepp', text: 'A Gockel aus Blech, der mehra vom Wetter versteht als i. Und schau – er draht si scho …' }],
      },
      { id: 'hochwasser', chapter: 6, title: 'Der Bach kommt',
        onStart: [{ do: 'clock', to: 9, when: [16, 6.5], nextDay: true, fade: true, text: 'Am nächsten Morgen …' }, { do: 'weather', type: 'brewing', dur: 45, then: 'storm', thenDur: 80 }, { do: 'event', ev: 'flood', warn: 60, level: 1 }],
        intro: [
          { who: 'sepp', text: 'Kruzitürk\'n, schau da den Himmel o! Des gibt koa Gwitter, des gibt a Sintflut – da Bach geht über d\'Ufer!' },
          { who: 'sepp', text: 'Was am Wasser steht, kriagt nasse Füaß. Wähl d\'Fischerhütt\'n o und verbau as Ufer: vier Brettl, de san guat o\'g\'legt.' },
        ],
        goals: [
          { id: 'u', type: 'fn', test: S => { const f = Sim.builtOf('fischer'); return !f.some(b => floodRisk(b) && !b.shore) || (Sim.stat('ev.flood') > 0 && !Sim.events.active('flood').length); },
            text: 'Sichere die Fischerhütte: anwählen → „Ufer verbauen“', mark: 'building:fischer', hl: '[data-ev^="shore:"]' },
          { id: 'f', type: 'evDone', ev: 'flood', text: 'Überstehe das Hochwasser' },
          { id: 'r', type: 'repaired', text: 'Repariere, was das Wasser beschädigt hat (Gebäude anwählen → „Reparieren“)', mark: damaged, hl: '[data-act="repair"]', after: 'f' },
        ],
        outro: [{ who: 'sepp', text: 'Des war knapp. Aber schau: D\'Küah san von alloa im Stall g\'stand\'n – auf den Gockel is Verlass.' }],
      },
      { id: 'woelfe', chapter: 7, title: 'Wolfsnacht',
        onStart: [{ do: 'clock', to: 19.2, unless: [18.8, 20.2], nextDay: true, fade: true, text: 'Am Abend …' }, { do: 'flag', key: 'wehr' }],
        intro: [
          { who: 'sepp', text: 'Heit is\'s z\'ruhig, Vroni. Koa Vogel, koa Grill\'n … und drent am Waldrand hab i Spur\'n g\'seh\'n. Des is koa oanzelner Wolf – des is a Rudel!' },
          { who: 'sepp', text: 'Du woaßt as no: Küah eini, Leut aufbiet\'n. Und z\'sammbleib\'n! Oana alloa gegen drei Wölf, des geht schlecht aus.' },
        ],
        timers: [{ id: 'rudel', at: 4, do: [{ do: 'spawn', kind: 'wolf', n: 3, opt: { warn: 35 } }] }],
        goals: [
          { id: 'in', type: 'sheltered', text: 'Bring die Kühe in den Stall (Wetterglocke an der Kapelle)', mark: 'building:kapelle', hl: '[data-act="kfringin"]' },
          { id: 'auf', type: 'wehr', n: 3, text: 'Biete mindestens drei Leute auf (Bewohner anwählen → „Aufbieten“)', hl: '[data-act="kMuster"]', mark: 'agent:sepp' },
          { id: 'weg', type: 'noFoes', text: 'Vertreibe das Wolfsrudel', mark: 'foe', after: 'auf' },
          { id: 'heim', type: 'wehr', max: 0, text: 'Schick die Leute zurück an die Arbeit („Alle Wehrleute“ → „Zurück an die Arbeit“)', hl: '#kampf-all', after: 'weg' },
        ],
        onComplete: [{ do: 'cowsOut' }],
        outro: [{ who: 'sepp', text: 'Furt san\'s, de Luader! Auf de Buam is Verlass. Und as Feuer am Dorfplatz lass ma heit Nacht brenna.' }],
      },
      { id: 'herbst', chapter: 8, title: 'Vorräte für den Herbst',
        onStart: [NIGHT_TO_MORNING, { do: 'trader' }],
        intro: [
          { who: 'vroni', text: 'Die Lärchen werden schon gelb, Sepp. Bevor der Herbst kommt, will ich die Vorratskammer voll haben.' },
          { who: 'sepp', text: 'Recht host. Da Xaver is no amoi herob\'n: Verkauf, was z\'vui is, und kauf Proviant. Aber an Bergkaas im Keller, den lasst ma lieg\'n!' },
        ],
        goals: [
          { id: 'c', type: 'cows', n: 10, text: 'Halte 10 Kühe auf der Alm' },
          { id: 'k', type: 'res', key: 'bergkaese', n: 8, text: 'Lege 8 Laibe Bergkäse zurück' },
          { id: 'p', type: 'res', key: 'proviant', n: 60, text: 'Fülle die Vorratskammer: 60 Proviant (beim Händler kaufen)', mark: 'trader' },
          { id: 'b', type: 'res', key: 'bretter', n: 20, text: 'Staple 20 Bretter als Brennholz' },
        ],
        outro: [
          { who: 'sepp', text: 'Zehn Küah, a voller Keller, a volle Kammer. Vroni, des hätt da Großvater in drei Sommer ned g\'schafft.' },
          { who: 'vroni', text: 'Dann soll der Herbst ruhig kommen. Und im Frühjahr, Sepp – da blüht der Holunder.' },
        ],
      },
    ],
    victory: { title: 'Ein Sommer wie gemalt', text: 'Zwei Ställe, eine stattliche Herde, Forellen im Bach und Kaiserschmarrn auf dem Tisch: Vronis Alm steht fest auf eigenen Beinen. Hochwasser und Wölfe haben ihr nichts anhaben können.',
      stats: S => [['pop', S.cows.length, 'Kühe auf der Alm'], ['bergkaese', Math.floor(S.res.bergkaese), 'Laibe Bergkäse im Keller'], ['forelle', Sim.stat('caught.forelle'), 'Forellen gefangen'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse']] },
  };

  // ============================== 3 · Holunderblüte ===============================
  const FLASCHEN = 80;
  MISSIONS.bluete = {
    id: 'bluete', campaign: 'kaese', title: 'Holunderblüte', season: 'fruehling', gaeste: true, tradeGoals: { sirup: FLASCHEN },
    deadline: { day: 4, clock: 18, label: 'Liefertermin', text: 'Der vierte Abend ist da, und die achtzig Flaschen sind nicht beisammen. Der Kurwirt kauft seinen Sirup jetzt anderswo – und der Xaver schüttelt nur den Kopf.' },
    start: {
      clock: 7.5, weather: 'clear', ration: 1, camera: { x: 22, z: 12, dist: 84, az: 0.35 }, ruf: 40,
      res: { taler: 70, bretter: 34, proviant: 90, bergkaese: 4, mehl: 8, forelle: 4 },
      buildings: SUMMER.concat([FISCHER]), agents: PEOPLE, cows: 10, unlocked: SUMMER_UNLOCK,
    },
    // Am Ostufer liegt eine alte Lichtung (das Ufer ist sonst dicht bewaldet, Bauplätze im Wald werden erst gerodet – Modul Wald)
    setup: S => { prep(S, { lvl: { wohnhuette: 1, almhaus: 1 }, annex: [['almhaus', 'kueche']], knechte: 6, stall2: 4, hens: 4 }); if (Sim.wald) Sim.wald.clearing(72, 34, 24); },
    steps: [
      { id: 'auftrag', chapter: 1, title: 'Der Großauftrag',
        unlock: ['bruecke'],
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'xaver', text: 'Vroni, i hab a G\'schäft für di! Da Kurwirt im Tal richt\' d\'Kirchweih aus und braucht achtzg Flaschl Hollersirup. Am viert\'n Tag auf d\'Nacht hol i\'s ab.' },
          { who: 'vroni', text: 'Achtzig Flaschen! Mit einer einzigen Sudhütte schaffen wir das nie, Sepp.' },
          { who: 'sepp', text: 'Und d\'Heimalm is voll bis unters Dach. Aber drent überm Bach, da is Platz gnua. Z\'erst brauch ma a Bruck\'n!' },
          { who: 'sepp', text: 'No was: Sag da Köchin, sie soll koan Hollerkuchen mehr bacha. Der frisst uns an Sirup weg, bevor er im Flaschl is!' },
        ],
        goals: [
          { id: 'b', type: 'built', b: 'bruecke', n: 1, text: 'Baue eine Brücke über den Bach (mit R drehen, bis sie von Ufer zu Ufer reicht)', textTouch: 'Baue eine Brücke über den Bach (drehen, bis sie von Ufer zu Ufer reicht)', hl: '[data-build="bruecke"]', mark: [55, 38] },
          { id: 'k', type: 'fn', test: () => { const ku = Sim.builtOf('kueche')[0]; return !ku || !Sim.hof || !Sim.hof.recipeOn(ku, 'kuchen'); },
            text: 'Schalte in der Almküche den Hollerkuchen ab – er verbraucht Sirup (Almhaus anwählen → Almküche)', mark: 'building:almhaus', hl: '[data-act="rec_kuchen"]' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'sepp', text: 'De hebt! Jetzt kemman Leut und Viech trockenen Fuaß\'s umi.' }],
      },
      { id: 'ostalm', chapter: 2, title: 'Die zweite Alm',
        unlock: ['almhuette'],
        onStart: [{ do: 'focus', x: 66, z: 32, dist: 60 }],
        intro: [
          { who: 'sepp', text: 'Drent is no koa Alm, da derfst nix bau\'n. Stell a Almhütt\'n hi – dann g\'hört da Grund rundum dazua: wieder acht Gebäude und zwoa Weid\'n.' },
          { who: 'sepp', text: 'Und glei daneb\'n a zwoate Sudhütt\'n. Über d\'Bruck\'n san\'s von da aus bloß a paar Schritt zu de Hollerstaud\'n.' },
          { who: 'sepp', text: 'Drent liegt a alte Lichtung, da geht\'s glei. Baust weiter in\'n Wald eini, muaß z\'erst g\'rodet wer\'n: Holzknecht aus da Näh schlag\'n an Bauplatz frei – sunst greif\'n d\'Bauleut selber zur Axt, und des dauert.' },
        ],
        goals: [
          { id: 'a', type: 'almen', n: 2, text: 'Gründe am Ostufer eine zweite Alm: Baue dort eine Almhütte', hl: '[data-build="almhuette"]', mark: [72, 34] },
          { id: 's', type: 'built', b: 'sudhuette', n: 2, text: 'Baue auf der neuen Alm eine zweite Sudhütte', hl: '[data-build="sudhuette"]', mark: [66, 26], after: 'a' },
          { id: 'w', type: 'fn', test: S => Sim.builtOf('sudhuette').filter(b => b.worker).length >= 2, text: 'Warte, bis auch dort ein Sirupkocher am Kessel steht', after: 's' },
        ],
        outro: [{ who: 'vroni', text: 'Zwei Kessel, die um die Wette dampfen. Jetzt riecht die ganze Alm nach Holunder!' }],
      },
      { id: 'jagd', chapter: 3, title: 'Waidmannsheil',
        unlock: ['jagdhuette'],
        intro: [
          { who: 'sepp', text: 'Zehn Leut woll\'n ess\'n, und an Sirup derf ma ned o\'rühr\'n. Im Wald überm Ostufer steht a Haufa Wild – bau a Jagdhütt\'n!' },
          { who: 'sepp', text: 'Da Jager nimmt nia as letzte Stückl. Drum bringt a zwoate Hütt\'n nix: Da Wald gibt bloß her, was nachwachst.' },
        ],
        goals: [
          { id: 'b', type: 'built', b: 'jagdhuette', n: 1, text: 'Baue eine Jagdhütte', hl: '[data-build="jagdhuette"]' },
          { id: 'h', type: 'stat', key: 'hunted', n: 2, text: 'Erlege 2 Stück Wild' },
        ],
        outro: [{ who: 'sepp', text: 'A Rehbrat\'n! Des hat\'s auf dera Alm seit zwanzg Jahr nimmer geb\'n.' }],
      },
      { id: 'fieber', chapter: 4, title: 'Das Fieber',
        onStart: [{ do: 'clock', to: 8, when: [19, 6], nextDay: true, fade: true, text: 'Am nächsten Morgen …' }, { do: 'trader' }],
        intro: [
          { who: 'xaver', text: 'Griaß eich … (hust) … i wollt bloß schau\'n, wia\'s mit meim Sirup steht. Im Tal liegt da halbe Markt mit Fieber im Bett … (hust, hust)' },
          { who: 'sepp', text: 'Bleib ma vom Leib, Xaver! – Vroni, wenn des Fieber aufikimmt, lieg\'n d\'Leut tagelang flach. Kauf eahm Medizin ab, solang er da is.' },
          { who: 'sepp', text: 'Nimm liaba a paar Flascherl mehra: Wer mit am Krank\'n unter oam Dach schlaft, liegt boid selber. Und stell d\'Rationen auf „üppig“ – wer guat isst, is schneller wieder auf de Fiaß.' },
        ],
        timers: [{ id: 'fieber', at: 14, do: [{ do: 'event', ev: 'plague', warn: 22, n: 2, severe: false }] }],
        goals: [
          { id: 'm', type: 'fn', test: S => S.res.medizin >= 1 || S.agents.some(a => a.med) || (Sim.stat('ev.plague') > 0 && !Sim.events.sick().length && !Sim.events.active('plague').length),
            text: 'Kaufe Medizin beim Händler (das Fieber steckt an – ein paar Fläschchen mehr schaden nicht)', mark: 'trader', hl: '#trade-btn' },
          { id: 'g', type: 'allWell', text: 'Pflege die Kranken gesund (Medizin und üppige Rationen helfen)' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'vroni', text: 'Alle wieder auf den Beinen. Die Medizin vom Xaver war jeden Taler wert.' }],
      },
      { id: 'brand', chapter: 5, title: 'Feuer!',
        onStart: [{ do: 'weather', type: 'brewing', dur: 110, then: 'cloudy', thenDur: 60 }],
        intro: [
          { who: 'sepp', text: 'Des g\'fallt ma ned: Wetterleucht\'n überm Hausberg, aber koa Tropf\'n Reg\'n. A trockn\'s Gwitter is as G\'fährlichste – wenn\'s da eischlagt, brennt\'s wia Zunder!' },
          { who: 'sepp', text: 'Wenn\'s brennt, lass d\'Leut laff\'n: De bild\'n von selber a Eimerkett\'n zum Bach. Danach schaust, was z\'flick\'n is.' },
        ],
        timers: [{ id: 'blitz', at: 7, do: [{ do: 'call', fn: S => { const b = first('sudhuette') || first('sennerei'); if (b) Sim.events.trigger('fire', { id: b.id, cause: 'blitz', strength: 0.35 }); else Sim.addStat('ev.fire', 1); } }] }],
        goals: [
          { id: 'f', type: 'fireGone', text: 'Lösche den Brand (die Leute bilden von selbst eine Eimerkette)', mark: S => { const b = S.buildings.find(b => b.fire > 0); return b && { x: b.x, z: b.z, h: 8 }; } },
          { id: 'r', type: 'repaired', text: 'Repariere, was das Feuer beschädigt hat (Gebäude anwählen → „Reparieren“)', mark: damaged, hl: '[data-act="repair"]', after: 'f' },
        ],
        outro: [{ who: 'sepp', text: 'Aus is\'s! Ohne de Buam mit de Eimer hätt ma jetzt an Asch\'nhauf\'n – und koan Kessel mehr fürn Kurwirt.' }],
      },
      { id: 'gasthaus', chapter: 6, title: 'Das Berggasthaus',
        unlock: ['wirtshaus', 'lager_gaeste'],
        intro: [
          { who: 'vroni', text: 'Seit die Brücke steht, kommen immer mehr Wanderer herauf – alle wollen die Holunderblüte sehen. Und alle haben Durst!' },
          { who: 'sepp', text: 'Dann bau eahna a Gasthaus! A Wanderer zahlt fürn Kaas fast as Doppelte vom Xaver. Bloß an Sirup, den sperrst im Ausschank – der g\'hört am Kurwirt!' },
        ],
        goals: [
          { id: 'b', type: 'built', b: 'wirtshaus', n: 1, text: 'Baue ein Berggasthaus auf der neuen Alm', hl: '[data-build="wirtshaus"]', mark: [74, 50] },
          { id: 's', type: 'fn', test: () => !!Sim.gaeste && !Sim.gaeste.serves('sirup'), text: 'Sperre den Holundersirup im Ausschank (Gasthaus anwählen)', mark: 'building:wirtshaus', hl: '[data-act="ausschank_sirup"]', after: 'b' },
        ],
        outro: [{ who: 'sepp', text: 'Da erste Wirt auf dera Alm seit Menscheng\'denk\'n. Prost, Vroni – mit Milli, versteht si!' }],
      },
      { id: 'liefern', chapter: 7, title: 'Achtzig Flaschen',
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'xaver', text: 'So, Vroni, i bin wieder g\'sund und wart herunt beim Almhaus. Achtzg Flaschl – koans weniger, sunst lacht mi da Kurwirt aus!' },
          { who: 'sepp', text: 'Jetzt hoaßt\'s koch\'n, was da Kessel hergibt. Und schau auf d\'Uhr, Madl!' },
        ],
        goals: [
          { id: 's', type: 'stat', key: 'sold.sirup', n: FLASCHEN, text: `Verkaufe dem Händler ${FLASCHEN} Flaschen Holundersirup`, mark: 'trader', hl: '#trade-btn' },
          { id: 'g', type: 'stat', key: 'earned.gaeste', n: 30, text: 'Nimm im Gasthaus 30 Taler von Wanderern ein' },
        ],
        outro: [
          { who: 'xaver', text: 'Achtasiebzg, neunasiebzg, achtzg! Vroni, auf di is Verlass. Da Kurwirt werd Aug\'n mach\'n.' },
          { who: 'vroni', text: 'Und die Wanderer erzählen im Tal von unserer Alm. Sepp, ich glaub, jetzt kennt man uns!' },
        ],
      },
    ],
    victory: { title: 'Achtzig Flaschen für die Kirchweih', text: 'Der Großauftrag ist pünktlich im Tal. Eine Brücke führt über den Bach, am Ostufer dampft ein zweiter Kessel, und im Berggasthaus sitzen die ersten Wanderer – Fieber und Feuer zum Trotz.',
      stats: S => [['sirup', Sim.stat('sold.sirup'), 'Flaschen Sirup geliefert'], ['wildbret', Sim.stat('hunted'), 'Stück Wild erlegt'], ['pop', Sim.stat('guests.served'), 'Wanderer bewirtet'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse']] },
  };

  // =========================== 4 · Schnaps und Schulden ===========================
  const RATEN = [300, 450, 650], SCHULD = RATEN[0] + RATEN[1] + RATEN[2];
  MISSIONS.schulden = {
    id: 'schulden', campaign: 'kaese', title: 'Schnaps und Schulden', season: 'sommer', gaeste: true, tradeGoals: {},
    deadline: { day: 4, clock: 18, label: 'Letzte Rate', text: 'Der vierte Abend ist da, und die Schuld ist nicht bezahlt. Der Brennerwirt lässt den Schuldschein vollstrecken – die Alm gehört jetzt ihm.' },
    start: {
      clock: 7.5, weather: 'clear', ration: 1, camera: { x: 22, z: 12, dist: 84, az: 0.35 }, ruf: 50,
      res: { taler: 40, bretter: 30, proviant: 110, bergkaese: 5, sirup: 6, mehl: 10, wildbret: 2 },
      buildings: SUMMER.concat(EAST), agents: PEOPLE, cows: 10, unlocked: EAST_UNLOCK,
    },
    setup: S => prep(S, { lvl: { wohnhuette: 1, almhaus: 1 }, annex: [['almhaus', 'kueche']], knechte: 8, stall2: 4, hens: 4 }),
    steps: [
      { id: 'schuld', chapter: 1, title: 'Der Schuldschein',
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'xaver', text: 'Vroni, i bring koa guate Post. Da Brennerwirt hat an alt\'n Schuldschein von deim Großvater ausgrab\'n: vierzehnhundert Taler – für Schnaps und an neia Kupferkessel.' },
          { who: 'vroni', text: 'Vierzehnhundert! Und wenn ich nicht zahlen kann?' },
          { who: 'xaver', text: 'Dann g\'hört eahm d\'Alm. In drei Rat\'n mag er\'s: d\'erste glei, d\'letzte am viert\'n Tag auf d\'Nacht. I trag eahm as Geld owi.' },
          { who: 'sepp', text: 'Da Brennerwirt, der Hund! Aber mir zoag\'n eahm, was d\'Alm hergibt. Verkauf, was im Keller liegt, Vroni!' },
        ],
        goals: [{ id: 'r', type: 'res', key: 'taler', n: RATEN[0], text: `Erste Rate: Halte ${RATEN[0]} Taler bereit (verkaufe Käse und Sirup beim Händler)`, mark: 'trader' }],
        onComplete: pay(RATEN[0]),
        outro: [{ who: 'xaver', text: 'Dreihundert – stimmt aufn Kreuzer. Des is a Anfang, Vroni.' }],
      },
      { id: 'wacht', chapter: 2, title: 'Zwielichtige Gestalten',
        unlock: ['wachturm', 'waffenkammer'],
        onStart: [{ do: 'flag', key: 'wehr' }],
        intro: [
          { who: 'xaver', text: 'No was: Im Tal treibt si a Bande Viehdiab um. Zwoa Bauern ham\'s scho d\'Küah vom Anger weg g\'stohl\'n. Pass auf deine auf!' },
          { who: 'sepp', text: 'A Wachturm am Saumpfad, dann seh\'n ma\'s früher kemma. Und a Waff\'nkammer g\'hört her – de passt ins Almhaus eini. G\'wehr und Munition hat da Xaver.' },
          { who: 'vroni', text: 'Gewehre kosten Geld, Sepp. Und das Geld brauchen wir für den Brennerwirt …' },
          { who: 'sepp', text: 'A g\'stohlene Kuah zahlt koane Schuld\'n, Madl.' },
        ],
        goals: [
          { id: 't', type: 'built', b: 'wachturm', n: 1, text: 'Baue einen Wachturm am Saumpfad', hl: '[data-build="wachturm"]', mark: [2, 30] },
          { id: 'w', type: 'built', b: 'waffenkammer', n: 1, text: 'Baue eine Waffenkammer ins Almhaus ein (Almhaus anwählen → „Einbauen“)', mark: 'building:almhaus', hl: '[data-act="annex:waffenkammer"]' },
          { id: 'g', type: 'fn', test: S => { const v = guns(S), m = Math.floor(S.res.munition || 0); return [v >= 2 && m >= 10, `${Math.min(v, 2)} / 2 · ${Math.min(m, 10)} / 10`]; }, text: 'Kaufe 2 Gewehre und 10 Schuss Munition beim Händler', mark: 'trader', hl: '#trade-btn' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'sepp', text: 'So. Jetzt soin\'s kemma, de Luader.' }],
      },
      { id: 'diebe', chapter: 3, title: 'Viehdiebe!',
        intro: [
          { who: 'sepp', text: 'Da Turmwächter winkt! Drei G\'stalt\'n schleich\'n auf d\'Alm zua – des san koane Wanderer.' },
          { who: 'sepp', text: 'Küah in Stall und d\'Leut aufbiet\'n! A Diab, der a G\'wehr siecht, lafft. Aber wennst\'n ned stellst, nimmt er mit, was er trag\'n ko.' },
        ],
        timers: [{ id: 'diebe', at: 5, do: [{ do: 'spawn', kind: 'dieb', n: 3, opt: { warn: 30 } }] }],
        goals: [
          { id: 'auf', type: 'wehr', n: 2, text: 'Biete mindestens zwei Leute auf (Almhaus anwählen → Waffenkammer → „Alle aufbieten“)', mark: 'building:almhaus', hl: '[data-act="kMusterAll"]' },
          { id: 'weg', type: 'noFoes', text: 'Vertreibe die Viehdiebe', mark: 'foe', after: 'auf' },
          { id: 'heim', type: 'wehr', max: 0, text: 'Schick die Leute zurück an die Arbeit („Alle Wehrleute“ → „Zurück an die Arbeit“)', hl: '#kampf-all', after: 'weg' },
        ],
        onComplete: [{ do: 'cowsOut' }],
        outro: [{ who: 'sepp', text: 'Furt san\'s! De lass\'n si so schnell nimmer blick\'n.' }],
      },
      { id: 'rate2', chapter: 4, title: 'Die zweite Rate',
        onStart: [NIGHT_TO_MORNING, { do: 'trader' }],
        intro: [
          { who: 'xaver', text: 'Da Brennerwirt lasst griaß\'n – und frag\'n, wo sei Geld bleibt. Vierhundertfuchzg san fällig.' },
          { who: 'sepp', text: 'Denk ans Gasthaus, Vroni: A Wanderer zahlt fürn Bergkaas achtazwanzg Taler, da Xaver bloß achtzehne. Und mit am Matratz\'nlager bleib\'n mehra über Nacht.' },
        ],
        goals: [{ id: 'r', type: 'res', key: 'taler', n: RATEN[1], text: `Zweite Rate: Halte ${RATEN[1]} Taler bereit (Händler und Gasthaus)`, mark: 'trader' }],
        onComplete: pay(RATEN[1]),
        outro: [{ who: 'xaver', text: 'Vierhundertfuchzg. Vroni, du bist a bessere Wirtin, als dei Großvater a Zahler war.' }],
      },
      { id: 'mure', chapter: 5, title: 'Der Berg kommt',
        onStart: [{ do: 'weather', type: 'rain', dur: 130, then: 'cloudy', thenDur: 60 }],
        intro: [
          { who: 'sepp', text: 'Hörst des Groll\'n? Des is koa Donner. Da Hang hinter da Holzfällerhütt\'n is in Bewegung – i hab z\'vui Baam g\'schlag\'n, i Depp!' },
          { who: 'sepp', text: 'Aufhalt\'n ko ma a Mure ned. Aber wo a Schutzwald steht, kimmt\'s ned weit. Halt a paar Brettl z\'ruck fürs Flick\'n!' },
        ],
        timers: [{ id: 'mure', at: 4, do: [{ do: 'call', fn: S => { const b = first('holzfaeller') || first('wohnhuette') || first('almhaus'); if (!b || !Sim.events.trigger('avalanche', { id: b.id, warn: 40, power: 1 })) Sim.addStat('ev.avalanche', 1); } }] }],
        goals: [
          { id: 'm', type: 'evDone', ev: 'avalanche', text: 'Überstehe die Mure' },
          { id: 'r', type: 'repaired', text: 'Repariere die beschädigten Gebäude (anwählen → „Reparieren“)', mark: damaged, hl: '[data-act="repair"]', after: 'm' },
        ],
        outro: [{ who: 'sepp', text: 'Des merk i ma: Überm Haus bleibt da Wald steh\'n.' }],
      },
      { id: 'rate3', chapter: 6, title: 'Die letzte Rate',
        intro: [
          { who: 'xaver', text: 'Letzte Rat\', Vroni: sechshundertfuchzg Taler bis zum viert\'n Tag auf d\'Nacht. Dann z\'reiß i den Schuldschein vor deine Aug\'n.' },
          { who: 'vroni', text: 'Den Tag vergess ich nie, Xaver. Auf geht\'s, Sepp!' },
        ],
        goals: [{ id: 'r', type: 'res', key: 'taler', n: RATEN[2], text: `Letzte Rate: Halte ${RATEN[2]} Taler bereit`, mark: 'trader' }],
        onComplete: pay(RATEN[2]),
        outro: [
          { who: 'xaver', text: 'Ratsch – und furt is er! Da Brennerwirt werd schau\'n.' },
          { who: 'sepp', text: 'Jetzt g\'hört d\'Alm wirklich dir, Vroni.' },
          { who: 'vroni', text: 'Uns, Sepp. Uns allen.' },
        ],
      },
    ],
    victory: { title: 'Schuldenfrei!', text: `${SCHULD} Taler in vier Tagen – der Schuldschein ist zerrissen. Viehdiebe und eine Mure haben die Alm geprüft, aber Käse, Sirup und ein volles Gasthaus waren stärker als der Brennerwirt.`,
      stats: S => [['taler', Sim.stat('paid'), 'Taler Schulden bezahlt'], ['pop', Sim.stat('guests.served'), 'Wanderer bewirtet'], ['gewehr', Sim.stat('kampf.vertrieben') + Sim.stat('kampf.dieb'), 'Viehdiebe verjagt'], ['bergkaese', Sim.stat('sold.bergkaese') + Sim.stat('ausgeschenkt.bergkaese'), 'Laibe Bergkäse verkauft']] },
  };

  // =========================== 5 · Der große Markttag =============================
  const LIEFERUNG = { bergkaese: 16, sirup: 40, wildbret: 10 };
  MISSIONS.markttag = {
    id: 'markttag', campaign: 'kaese', title: 'Der große Markttag', season: 'herbst', gaeste: true, tradeGoals: LIEFERUNG,
    deadline: { day: 3, clock: 18, label: 'Markttag', text: 'Der Markttag ist vorbei, und die Lieferung war nicht vollständig. Der Xaver zieht mit halb leeren Körben ins Tal – und der Pass schneit hinter ihm zu.' },
    start: {
      clock: 7.5, weather: 'clear', ration: 1, camera: { x: 22, z: 12, dist: 84, az: 0.35 }, ruf: 60,
      res: { taler: 160, bretter: 40, proviant: 130, bergkaese: 4, sirup: 4, mehl: 10, gewehr: 2, munition: 12 },
      buildings: SUMMER.concat(EAST, [TURM]), agents: PEOPLE, cows: 10, unlocked: EAST_UNLOCK.concat(['wachturm', 'waffenkammer']),
    },
    setup: S => { prep(S, { lvl: { wohnhuette: 1, almhaus: 1 }, annex: [['almhaus', 'kueche'], ['almhaus', 'waffenkammer']], knechte: 8, stall2: 4, hens: 4 }); S.flags.wehr = true; },
    steps: [
      { id: 'bestellung', chapter: 1, title: 'Die große Bestellung',
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'xaver', text: `Vroni, jetzt werd\'s ernst: Am Kirta is da große Markttag im Tal, und alle frag\'n nach deim Kaas! I brauch ${LIEFERUNG.bergkaese} Loab Bergkaas, ${LIEFERUNG.sirup} Flaschl Sirup und ${LIEFERUNG.wildbret} Stückl Wildbret.` },
          { who: 'xaver', text: 'Am dritt\'n Tag z\'Mittag hol i\'s mit zwoa Muli ab. Später geht nix mehr – da Pass schneit boid zua.' },
          { who: 'sepp', text: 'Herbst is, Vroni: D\'Küah geb\'n weniger Milli, da Holler wachst langsamer. Fang glei o – und halt de Sach\'n z\'samm, bis er kimmt!' },
          { who: 'vroni', text: 'Dann gibt es in der Küche bis dahin nur Kaiserschmarrn und im Gasthaus nur Milch und Forellen. Käse, Sirup und Wild gehören dem Markt!' },
        ],
        goals: [
          { id: 'k', type: 'res', key: 'bergkaese', n: 8, text: 'Lege die ersten Vorräte an: 8 Laibe Bergkäse' },
          { id: 's', type: 'res', key: 'sirup', n: 8, text: '… und 8 Flaschen Holundersirup' },
        ],
        outro: [{ who: 'sepp', text: 'Da Anfang is g\'macht. Aber da Xaver schaut so g\'spaßig drei …' }],
      },
      { id: 'ruesten', chapter: 2, title: 'Böse Kunde',
        intro: [
          { who: 'xaver', text: 'No was, bevor i geh: Drunt im Tal ziagt a Haufa abdankte Söldner von Hof zu Hof. De nehman, was\'s kriag\'n, und zünd\'n den Rest o.' },
          { who: 'sepp', text: 'Wenn de vom Markttag hör\'n, steh\'n s\' morg\'n auf d\'Nacht bei uns herob\'n. Kauf G\'wehr und Pulver, Vroni – a Söldner halt mehra aus als a Wolf.' },
        ],
        goals: [
          { id: 'g', type: 'fn', test: S => { const v = guns(S), m = Math.floor(S.res.munition || 0); return [v >= 4 && m >= 30, `${Math.min(v, 4)} / 4 · ${Math.min(m, 30)} / 30`]; }, text: 'Rüste auf: 4 Gewehre und 30 Schuss Munition', mark: 'trader', hl: '#trade-btn' },
          { id: 'b', type: 'res', key: 'bretter', n: 15, text: 'Lege 15 Bretter für Reparaturen zurück' },
          { id: 'd', type: 'day', n: 2, clock: 17, text: 'Die Söldner werden am Abend des zweiten Tages erwartet – nutze die Zeit für die Lieferung' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'xaver', text: 'Pfiat eich – und lasst\'s eich ned unterkriag\'n! Übermorg\'n z\'Mittag bin i wieder da.' }],
      },
      { id: 'ueberfall', chapter: 3, title: 'Der Überfall',
        intro: [
          { who: 'sepp', text: 'Da Turmwächter blast ins Horn! Söldner am Saumpfad – fünfe, mit Spieß und Bix\'n!' },
          { who: 'sepp', text: 'Alle Mann aufbiet\'n und vors Almhaus stell\'n – da liegt da Kaas fürn Markt. D\'Schütz\'n nach hint, d\'Knüppel nach vorn!' },
        ],
        timers: [{ id: 'soeldner', at: 3, do: [{ do: 'spawn', kind: 'soeldner', n: 5, opt: { warn: 40 } }] }],
        goals: [
          { id: 'auf', type: 'wehr', n: 4, text: 'Biete mindestens vier Leute auf (Almhaus anwählen → Waffenkammer → „Alle aufbieten“)', mark: 'building:almhaus', hl: '[data-act="kMusterAll"]' },
          { id: 'weg', type: 'noFoes', text: 'Schlage die Söldner zurück', mark: 'foe', after: 'auf' },
          { id: 'heim', type: 'wehr', max: 0, text: 'Schick die Leute zurück an die Arbeit („Alle Wehrleute“ → „Zurück an die Arbeit“)', hl: '#kampf-all', after: 'weg' },
          { id: 'r', type: 'repaired', text: 'Repariere, was die Söldner beschädigt haben', mark: damaged, hl: '[data-act="repair"]', after: 'weg' },
        ],
        onComplete: [{ do: 'cowsOut' }],
        outro: [
          { who: 'sepp', text: 'G\'schlag\'n! De kemman nimmer. Aber schau da deine Händ o, Vroni – de zittern ja.' },
          { who: 'vroni', text: 'Das ist nur die Kälte, Sepp. Merkst du\'s nicht? Es riecht nach Schnee.' },
        ],
      },
      { id: 'winter', chapter: 4, title: 'Wintereinbruch',
        onStart: [{ do: 'clock', to: 6.5, when: [19.5, 5], nextDay: true, fade: true, text: 'In der Nacht fällt Schnee …' }, { do: 'season', to: 'winter' }, { do: 'weather', type: 'cloudy', dur: 200 }],
        intro: [
          { who: 'sepp', text: 'Schnee im Herbst! Des hab i seit vierzg Jahr nimmer derlebt. Jetzt braucht a jed\'s Haus Brennholz, sunst frier\'n d\'Leut – und wer friert, arbeit\' schlecht.' },
          { who: 'sepp', text: 'D\'Küah geb\'n kaum no Milli, und da Holler wachst nimmer nach. Hoff ma, dass da Xaver am Markttag durchkimmt!' },
        ],
        goals: [
          { id: 'b', type: 'res', key: 'bretter', n: 12, text: 'Halte 12 Bretter Brennholz vorrätig' },
          { id: 'd', type: 'day', n: 3, clock: 11, text: 'Halte durch, bis der Händler am Mittag durch den Schnee kommt' },
        ],
        outro: [{ who: 'vroni', text: 'Horch, Sepp – ein Glöckerl auf dem Saumpfad! Das sind dem Xaver seine Mulis!' }],
      },
      { id: 'markttag', chapter: 5, title: 'Der große Markttag',
        onStart: [{ do: 'weather', type: 'clear' }, { do: 'trader' }],
        intro: [
          { who: 'xaver', text: 'Sakra, war des a Plagerei durch den Schnee! Aber a Xaver halt sei Wort. Her mit da War\', Vroni – drunt wart\'n s\' scho!' },
        ],
        goals: [
          { id: 'k', type: 'stat', key: 'sold.bergkaese', n: LIEFERUNG.bergkaese, text: `Verkaufe dem Händler ${LIEFERUNG.bergkaese} Laibe Bergkäse`, mark: 'trader', hl: '#trade-btn' },
          { id: 's', type: 'stat', key: 'sold.sirup', n: LIEFERUNG.sirup, text: `Verkaufe ${LIEFERUNG.sirup} Flaschen Holundersirup` },
          { id: 'w', type: 'stat', key: 'sold.wildbret', n: LIEFERUNG.wildbret, text: `Verkaufe ${LIEFERUNG.wildbret} Stück Wildbret` },
        ],
        outro: [
          { who: 'xaver', text: 'Voll bis obenhi, alle zwoa Muli! So an Markttag hat\'s Tal no ned g\'seh\'n – und überall werd\'s hoaß\'n: vo da Vroni ihra Alm!' },
          { who: 'sepp', text: 'Vom laar\'n Almhaus bis zum groß\'n Markttag. Dei Großvater schaugt jetzt owa und lacht, Madl.' },
          { who: 'vroni', text: 'Dank euch allen. Jetzt soll der Winter kommen – wir sind bereit.' },
        ],
      },
    ],
    victory: { title: 'Der große Markttag', text: 'Die Mulis ziehen schwer beladen ins Tal, während der erste Schnee die Alm zudeckt. Söldner, Kälte und die Zeit selbst haben Vroni nicht aufgehalten: Ihr Bergkäse und ihr Holundersirup sind das Gespräch des ganzen Tals.',
      outlook: 'Du hast die Kampagne <b>„Käse und Holunder“</b> gemeistert! Weiter geht es mit <b>„Speck und Gaudi“</b>: Schweine, Selch und Almfeste – oder du spielst hier auf deiner Alm weiter.',
      stats: S => [['bergkaese', Sim.stat('sold.bergkaese'), 'Laibe Bergkäse geliefert'], ['sirup', Sim.stat('sold.sirup'), 'Flaschen Sirup geliefert'], ['gewehr', Sim.stat('kampf.soeldner') + Sim.stat('kampf.vertrieben'), 'Söldner geschlagen'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse']] },
  };
})();
