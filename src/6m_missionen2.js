// ---------------------------------------------------------------------------
// MISSIONEN der Kampagne II „Speck und Gaudi“. Steuerung: 70_tutorial.js, Muster: 6c_missionen.js (Kampagne I).
//
//   sauwetter   Sauwetter                 Saustall, Ferkel, Molke als Futter, Waldmast · Dauerregen, Hochwasser, saure Molke, Rotlauf
//   rauch       Rauch überm Dach          Schlachten, Räucherkammer (Einbau), Speck, Brennholz und Arbeitsgebiet · Funkenflug, Speckdiebe, Lieferfrist
//   wirt        Der Wirt von der Hochalm  Brettljause, Stallgeruch und Standort, Speckknödel und Schweinsbraten, Ruf-Stufen · Kritiker, Konkurrent im Tal
//   musikanten  Musikantenstadl           Tanzboden, Brennerei, Feierabendmusik, Tanzabend · Absage der Kapelle, Gewitter, Kater am Liefertag
//   almfest     Das größte Almfest        die große Almkirchweih · Wölfe, Fieber, Diebe – und ein Fest, von dem das Tal noch lange redet
//
// Alle fünf spielen auf Vronis Alm, wie die Kampagne I sie hinterlässt (Heimalm mit sieben Hauptgebäuden, Brücke, Bachalm mit Gasthaus);
// der Saustall steht ab der zweiten Mission am Waldrand im Westen der Heimalm. Schwierigkeit überall 'normal', Ereignisse kommen
// ausschließlich aus dem Drehbuch. Diese Datei kennt kein DOM; die Bots dazu stehen in tools/missionbot.mjs.
//
// Missionszustand in S.flags (alles mit Vorsatz k2): k2sau (die Schweine sind geliefert), k2molke (Stand „verfütterte Molke“ beim Umkippen),
//   k2rotlauf, k2holz (Stand „Bretter gewonnen“), k2funken, k2kritiker (Gast-Id), k2urteil (seine Stimmung bei der Abreise), k2konkurrent,
//   k2sturm (Tag des Gewitters)
// ---------------------------------------------------------------------------
PORTRAITS.alois = 'Kapellmeister Alois'; PORTRAITS.federl = 'Dr. Federl, Reiseschriftsteller';
// Der Konkurrent im Tal (Mission „wirt“) zieht einen Teil der Wanderer ab; der Kritiker hinterlässt sein Urteil in S.flags.k2urteil
if (Sim.gaeste && Sim.gaeste.mods) Sim.gaeste.mods.push(S => S.flags && S.flags.k2konkurrent ? 0.7 : 1);
for (const ev of ['guest:rated', 'guest:left']) Bus.on(ev, g => { const S = Sim.S; if (S && S.flags && g && S.flags.k2kritiker === g.id && S.flags.k2urteil === undefined) S.flags.k2urteil = Math.round(g.mood); });

(() => {
  // ------------------------------ Startaufstellungen ------------------------------
  const HOME = [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 },
    { type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'holzfaeller', x: -42, z: -4, rot: 1 }, { type: 'weide', x: 30, z: -24, rot: 0 }, { type: 'stall', x: 28, z: -8, rot: 0 },
    { type: 'sennerei', x: 13, z: 1, rot: 0 }, { type: 'kaesekeller', x: 2, z: -30, rot: 0 }, { type: 'sudhuette', x: 17, z: 20, rot: 3 }, { type: 'feuerstelle', x: -4, z: -18, rot: 0 },
    { type: 'weide', x: 44, z: 2, rot: 0 }, { type: 'stall', x: 28, z: 9, rot: 0 }, { type: 'huehnerstall', x: -20, z: 4, rot: 0 }, { type: 'wetterhahn', x: 18, z: -8, rot: 0 }];
  const EAST = [{ type: 'bruecke', x: 55, z: 38, rot: 0 }, { type: 'almhuette', x: 72, z: 34, rot: 0 }, { type: 'sudhuette', x: 66, z: 26, rot: 0 }, { type: 'jagdhuette', x: 78, z: 20, rot: 0 }, { type: 'wirtshaus', x: 74, z: 50, rot: 0 }];
  const ALM = HOME.concat(EAST);
  const SAU = { type: 'saustall', x: -50, z: 30, rot: 0 };          // am Waldrand im Westen: weit weg von Stuben und Gasthaus, Eichen für die Waldmast
  const SAU_ALT = { type: 'saustall', x: 88, z: 46, rot: 0 };       // Mission „wirt“: der eilig hingestellte Stall gleich hinterm Gasthaus
  const BODEN = { type: 'tanzboden', x: 0, z: 14, rot: 0 };
  const KAHL = [-66, -6];                                           // Mission „rauch“: der kahl geschlagene Hang hinter der Holzfällerhütte
  const PEOPLE = [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }, { name: 'Sepp', look: 'sepp', x: -1, z: 5 }];
  const CAM = { x: 22, z: 12, dist: 84, az: 0.35 }, CAM_W = { x: -24, z: 12, dist: 76, az: 0.35 };
  const UNLOCK = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette', 'feuerstelle', 'fischer', 'huehnerstall', 'kueche', 'wetterhahn',
    'bruecke', 'almhuette', 'jagdhuette', 'wirtshaus', 'lager_gaeste'];
  const UNLOCK_SAU = UNLOCK.concat(['saustall']), UNLOCK_SELCH = UNLOCK_SAU.concat(['raeucherkammer']), UNLOCK_GAUDI = UNLOCK_SELCH.concat(['tanzboden', 'brennerei']);

  // Richtet die Alm fertig her: o = { lvl, annex: [[wirt, typ]], knechte, stall2, hens, pigs: [kg | [kg, 'sau']], hams: [Fortschritt], serve: { ware: bool }, rec: { rezept: bool } }
  function prep(S, o) {
    const X = Sim.X;
    if (Sim.wald) Sim.wald.clearing(72, 34, 24);   // die alte Lichtung am Ostufer (siehe Mission „Holunderblüte“)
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
    const sty = S.buildings.find(b => b.type === 'saustall');
    if (sty && Sim.sau) { for (const p of o.pigs || []) Sim.sau.addPig(sty.id, Array.isArray(p) ? { kg: p[0], sow: true } : { kg: p }); sty.trog = BALANCE.sau.trog; S.res.molke = Math.max(S.res.molke || 0, 6); }
    const rk = S.buildings.find(b => b.type === 'raeucherkammer');
    if (rk && o.hams) { rk.hams = o.hams.slice(); rk.fuel = 3; }
    if (Sim.gaeste) for (const k in o.serve || {}) Sim.gaeste.setServe(k, o.serve[k]);
    const ku = S.buildings.find(b => b.type === 'kueche');
    if (ku && Sim.hof) for (const r in o.rec || {}) Sim.hof.setRecipe(ku.id, r, o.rec[r]);
    X.assignJobs();
  }
  const BASE = { lvl: { wohnhuette: 2, almhaus: 1 }, annex: [['almhaus', 'kueche']], stall2: 4, hens: 5 };
  const first = type => Sim.S.buildings.find(b => b.type === type && b.prog >= 1);
  const damaged = S => { const b = S.buildings.find(b => Sim.hpOf(b) < 1); return b && { x: b.x, z: b.z, h: (BUILDINGS[b.type].h || 4) + 3 }; };
  const NIGHT_TO_MORNING = { do: 'clock', to: 7.5, when: [20.3, 5], nextDay: true, fade: true, text: 'Am nächsten Morgen …' };
  const toEvening = to => ({ do: 'clock', to, when: [5, to], fade: true, text: 'Am Abend …' });
  const lostHerd = { test: S => S.cows.length < 2, text: 'Von der Herde ist kaum etwas übrig. Ohne Kühe keine Milch, ohne Milch keine Molke – und ohne Molke keine Sau.' };
  const lostPigs = { test: S => !!S.flags.k2sau && S.pigs.length === 0, text: 'Der Saustall ist leer: Kein einziges Schwein hat überlebt. Der Xaver nimmt seinen Korb und geht – aus dem Speck wird nichts.' };
  const stys = () => Sim.builtOf('saustall');
  const inn = () => first('wirtshaus');
  const smokes = () => Sim.builtOf('raeucherkammer');
  const hanging = () => smokes().reduce((n, b) => n + Sim.sau.smokehouse(b.id).hams.length, 0);
  const festOf = art => { const f = Sim.gaudi && Sim.gaudi.fest(); return f && f.art === art ? f : null; };
  const gerichte = S => ['knoedel', 'braten', 'kuchen', 'schmarrn', 'nocken'].reduce((n, k) => n + Math.floor(S.res[k] || 0), 0);
  const wehrSteps = (n, text) => [
    { id: 'auf', type: 'wehr', n, text: `Biete mindestens ${n === 2 ? 'zwei' : 'drei'} Leute auf (Bewohner anwählen → „Aufbieten“)`, hl: '[data-act="kMuster"]', mark: 'agent:sepp' },
    { id: 'weg', type: 'noFoes', text, mark: 'foe', after: 'auf' },
    { id: 'heim', type: 'wehr', max: 0, text: 'Schick die Leute zurück an die Arbeit („Alle Wehrleute“ → „Zurück an die Arbeit“)', hl: '#kampf-all', after: 'weg' }];

  // ================================ 1 · Sauwetter =================================
  MISSIONS.sauwetter = {
    id: 'sauwetter', campaign: 'speck', title: 'Sauwetter', season: 'sommer', diff: 'normal', gaeste: true, tradeGoals: {},
    start: {
      clock: 7.5, weather: 'cloudy', ration: 1, camera: CAM_W, ruf: 45,
      res: { taler: 150, bretter: 44, proviant: 150, bergkaese: 5, sirup: 6, mehl: 10, ei: 4 },
      buildings: ALM, agents: PEOPLE, cows: 10, unlocked: UNLOCK,
    },
    setup: S => prep(S, Object.assign({ knechte: 10 }, BASE)),
    fail: [lostHerd, lostPigs],
    steps: [
      { id: 'stall', chapter: 1, title: 'Ein Korb voll Ferkel',
        unlock: ['saustall'],
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'vroni', text: 'Käse im Keller, Sirup im Tal, Gäste im Haus – Sepp, die Alm läuft. Und jeden Tag schütten wir eimerweise Molke in den Bach. Das ist doch eine Sünde!' },
          { who: 'xaver', text: 'Dei Molk\'n, Vroni, de is bares Geld: I hab vier Läufer und an Korb Fackerl dabei. Was a Sau frisst, werd Speck – und für an Almspeck zahl\'n s\' im Tal, was d\' willst.' },
          { who: 'sepp', text: 'Säu auf da Alm! Na servus. Aber wenn scho, dann g\'scheit: An Saustall bau ma an Waldrand im West\'n. Der stinkt nämlich – weit weg von de Stub\'n und vom Gasthaus!' },
        ],
        goals: [
          { id: 'b', type: 'built', b: 'saustall', n: 1, text: 'Baue einen Saustall am Waldrand – mit Abstand zu Wohnhäusern und Gasthaus (Bauleiste: Vieh)', hl: '[data-build="saustall"]', mark: [SAU.x, SAU.z] },
          { id: 'w', type: 'fn', test: () => stys().some(b => b.worker), text: 'Warte, bis ein Knecht als Sauhirt antritt', after: 'b' },
        ],
        onComplete: [{ do: 'pigs', kg: [66, 63, 60, 57] }, { do: 'flag', key: 'k2sau' }, { do: 'give', res: { molke: 6 } }, { do: 'toast', text: 'Der Xaver treibt vier Läufer in den neuen Koben.', kind: 'good' }],
        outro: [{ who: 'xaver', text: 'Vier Läufer, guat im Fuada – de Rosa, de Berta und wia s\' alle hoaß\'n. De san scho halbert auf\'m Weg zum Speck. Fackerl hätt i aa no, acht Taler as Stück!' }],
      },
      { id: 'molke', chapter: 2, title: 'Molke in den Trog',
        intro: [
          { who: 'sepp', text: 'A Sau frisst, was abfallt: Molk\'n aus da Sennerei, Kuchlabfäll, und was im Keller verdirbt. Da Sauhirt tragt\'s in Trog – je mehra Kaas, desto mehra Molk\'n.' },
          { who: 'vroni', text: 'Und schau, wie sie sich in der Suhle wälzen! Sechs passen in den Stall, Sepp. Zwei Ferkel nehm ich dem Xaver noch ab.' },
        ],
        goals: [
          { id: 'f', type: 'stat', key: 'sau.gekauft', n: 2, text: 'Kaufe 2 Ferkel (Saustall anwählen → „Ferkel kaufen“)', mark: 'building:saustall', hl: '[data-act="buypig"]' },
          { id: 'm', type: 'stat', key: 'fed.molke', n: 8, text: 'Verfüttere 8 Kannen Molke (fällt in der Sennerei bei jedem Laib Käse an)' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'sepp', text: 'De schmatz\'n, dass ma\'s bis zur Kapell\'n hört. Aber schau zum Hausberg, Vroni – des g\'fallt ma gar ned.' }],
      },
      { id: 'regen', chapter: 3, title: 'Sauwetter',
        onStart: [{ do: 'weather', type: 'rain', dur: 4000 }, { do: 'event', ev: 'flood', warn: 75, level: 0.5 }, { do: 'focus', x: 64, z: 42, dist: 60 }],
        intro: [
          { who: 'sepp', text: 'Jetzt schütt\'s wia aus Kübeln – und des hört so schnell ned auf. A Sauwetter! D\'Säu bleib\'n im Kob\'n, da Wanderer bleibt im Tal, und da Bach steigt.' },
          { who: 'sepp', text: 'Drent am Ostufer steh\'n as Gasthaus und d\'Almhütt\'n nah am Wasser. Verbau as Ufer, bevor da Bach kimmt: vier Brettl je Bau, de san guat o\'g\'legt. D\'Bruck\'n flick ma danach.' },
        ],
        goals: [
          { id: 'g', type: 'fn', test: () => { const b = inn(); return !b || !!b.shore || (Sim.stat('ev.flood') > 0 && !Sim.events.active('flood').length); },
            text: 'Sichere das Berggasthaus: anwählen → „Ufer verbauen“', mark: 'building:wirtshaus', hl: '[data-ev^="shore:"]' },
          { id: 'u', type: 'fn', test: () => { const b = first('almhuette'); return !b || !!b.shore || (Sim.stat('ev.flood') > 0 && !Sim.events.active('flood').length); },
            text: 'Sichere auch die Almhütte am Ostufer', mark: 'building:almhuette', hl: '[data-ev^="shore:"]' },
          { id: 'f', type: 'evDone', ev: 'flood', text: 'Überstehe das Hochwasser' },
          { id: 'r', type: 'repaired', text: 'Repariere, was das Wasser beschädigt hat (Gebäude anwählen → „Reparieren“)', mark: damaged, hl: '[data-act="repair"]', after: 'f' },
        ],
        outro: [{ who: 'vroni', text: 'Das Wasser geht zurück, aber der Regen bleibt. Alles ist klamm, Sepp – sogar das Brot schimmelt in der Kammer.' }],
      },
      { id: 'futter', chapter: 4, title: 'Saure Molke',
        onStart: [{ do: 'call', fn: S => { S.flags.k2molke = Sim.stat('fed.molke'); S.res.molke = 0; for (const b of stys()) b.trog = 0; } }, { do: 'toast', text: 'Im feuchtwarmen Wetter ist die Molke umgekippt – der Trog ist leer.', kind: 'warn' }],
        intro: [
          { who: 'sepp', text: 'Pfui Deifi! D\'Molk\'n is sauer wor\'n bei dem Dampf, de frisst koa Sau mehr. Da Trog is laar, und sechs Mäuler schrei\'n.' },
          { who: 'sepp', text: 'Frische Molk\'n muaß her, und zwar g\'schwind: Stell a zwoate Sennerin an Kessel – klick d\'Sennerei o und gib ihr mehra Personal. Mehra Kaas, mehra Molk\'n.' },
          { who: 'vroni', text: 'Und was in der Küche abfällt, kommt auch in den Trog. Ein paar Tage halten sie schon aus – aber wachsen tut eine hungrige Sau nicht.' },
        ],
        goals: [
          { id: 'p', type: 'fn', test: () => Sim.builtOf('sennerei').some(b => Sim.crewOf(b).length >= 2), text: 'Stelle eine zweite Sennerin ein (Sennerei anwählen → Personal „+“)', mark: 'building:sennerei', hl: '[data-act="staff+"]' },
          { id: 'm', type: 'fn', test: S => { const v = Math.floor(Sim.stat('fed.molke') - (S.flags.k2molke || 0)); return [v >= 8, `${Math.min(v, 8)} / 8`]; }, text: 'Bring frische Molke in den Trog: 8 Kannen' },
        ],
        outro: [{ who: 'sepp', text: 'So, de fress\'n wieder. Bloß d\'Berta, de steht im Eck und rührt nix o … Des schaugt ma ned guat aus.' }],
      },
      { id: 'rotlauf', chapter: 5, title: 'Rotlauf',
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'xaver', text: 'Sakra, is des a Dreck! Da Saumpfad is oa oanzige Rutschbahn, mei Muli steckt bis zum Bauch im Batz. Zwoa Tag hab i braucht statt oan!' },
          { who: 'sepp', text: 'Guat, dass d\' da bist, Xaver. Schau da de Sau o: rote Fleck\'n, hoaß wia a Ofa. Des is da Rotlauf – der kimmt bei so am nass\'n Stall.' },
          { who: 'xaver', text: 'Rotlauf steckt o, Vroni. Wart\'st zua, liegt da ganze Stall – und oane verreckt da g\'wiss. A Flascherl Medizin, zwölf Taler, und d\'Sau steht morg\'n wieder am Trog.' },
        ],
        timers: [{ id: 'krank', at: 5, do: [{ do: 'call', fn: S => { if (S.pigs.length) Sim.sau.sicken(); S.flags.k2rotlauf = true; } }] }],
        goals: [
          { id: 'm', type: 'fn', test: S => S.res.medizin >= 1 || (!!S.flags.k2rotlauf && !S.pigs.some(p => p.sick > 0)), text: 'Kaufe Medizin beim Händler', mark: 'trader', hl: '#trade-btn' },
          { id: 'g', type: 'fn', test: S => !!S.flags.k2rotlauf && !S.pigs.some(p => p.sick > 0), text: 'Heile das kranke Schwein (Saustall anwählen → „Medizin geben“)', mark: 'building:saustall', hl: '[data-act="sautreat"],[data-act="pigTreat"]' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'sepp', text: 'Sie frisst wieder! Merk da des, Vroni: A sauberer Stall und a Flascherl Medizin im Kast\'n – dann ko da Rotlauf kemma.' }],
      },
      { id: 'herbst', chapter: 6, title: 'Eicheln und Bucheckern',
        onStart: [{ do: 'clock', to: 7, nextDay: true, fade: true, text: 'Endlich zieht der Regen ab – es wird Herbst …' }, { do: 'season', to: 'herbst' }, { do: 'weather', type: 'clear', dur: 4000 }],
        intro: [
          { who: 'vroni', text: 'Sonne! Sepp, ich hab schon gar nicht mehr gewusst, wie der Hausberg ausschaut. Und die Lärchen werden gelb.' },
          { who: 'sepp', text: 'Herbst is, Madl – und des is d\'beste Zeit für a Sau. Steht da Stall am Wald, treibt s\' da Sauhirt unter d\'Baam: Eichl\'n und Buachecker\'n, des spart mehr ois den halbert\'n Trog.' },
          { who: 'sepp', text: 'Bei neunzg Kilo is a Sau schlachtreif. Schau am Stall nach, wia schwar s\' san. A Muattasau lasst ma leb\'n – de bringt da neue Fackerl.' },
        ],
        goals: [
          { id: 'r', type: 'stat', key: 'sau.reif', n: 3, text: 'Mäste 3 Schweine schlachtreif (90 kg – das Gewicht zeigt der Saustall)', mark: 'building:saustall' },
          { id: 'h', type: 'pigs', n: 5, text: 'Halte mindestens 5 Schweine' },
        ],
        outro: [
          { who: 'sepp', text: 'Schau s\' da o, Vroni: rund wia a Fassl, und koa oanzige is uns im Reg\'n dersoffa. Jetzt fehlt bloß no oans …' },
          { who: 'xaver', text: '… a Selch! Wenn\'s koit werd, kimm i wieder – und dann will i Speck seh\'n, Vroni. Speck!' },
        ],
      },
    ],
    victory: { title: 'Durch den Regen gebracht', text: 'Ein Sommer zum Davonschwimmen: Hochwasser am Bach, saure Molke, Rotlauf im Stall. Und doch stehen im Herbst fette Schweine am Waldrand – aus Vronis Molke ist etwas geworden.',
      stats: S => [['pop', S.pigs.length, 'Schweine im Stall'], ['speck', Sim.stat('sau.reif'), 'davon schlachtreif gemästet'], ['milch', Math.floor(Sim.stat('fed.molke')), 'Kannen Molke verfüttert'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse']] },
  };

  // ============================== 2 · Rauch überm Dach ============================
  const SPECK = 24;
  MISSIONS.rauch = {
    id: 'rauch', campaign: 'speck', title: 'Rauch überm Dach', season: 'herbst', diff: 'normal', gaeste: true, tradeGoals: { speck: SPECK },
    deadline: { day: 3, clock: 18, label: 'Liefertermin', text: 'Der dritte Abend ist da, und die vierundzwanzig Seiten Speck hängen nicht beisammen. Der Xaver kauft seinen Speck jetzt beim Metzger im Tal – und der lacht sich ins Fäustchen.' },
    start: {
      clock: 7.5, weather: 'clear', ration: 1, camera: CAM_W, ruf: 48,
      res: { taler: 110, bretter: 20, proviant: 150, bergkaese: 5, sirup: 6, mehl: 10, ei: 4, medizin: 1 },
      buildings: ALM.concat([SAU]), agents: PEOPLE, cows: 10, unlocked: UNLOCK_SAU,
    },
    setup: S => {
      prep(S, Object.assign({ knechte: 11, pigs: [112, 104, 97, 84, 78, [118]], serve: { speck: false }, rec: { braten: false, knoedel: false } }, BASE));
      // der Hang hinter der Holzfällerhütte ist kahl – und genau dort liegt noch das Arbeitsgebiet der Holzknechte
      const h = S.buildings.find(b => b.type === 'holzfaeller');
      if (Sim.wald && h) { Sim.wald.clearing(KAHL[0], KAHL[1], BALANCE.wald.radius + 2); Sim.wald.setArea(h.id, KAHL[0], KAHL[1]); }
    },
    fail: [lostHerd],
    steps: [
      { id: 'schlachten', chapter: 1, title: 'Schlachttag',
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'xaver', text: `Kalt is wor\'n, Vroni – Schlachtzeit! Im Tal richt\'n s\' d\'Wintervorrät, und i hab ${SPECK} Seit\'n Almspeck versproch\'n. Am dritt\'n Tag auf d\'Nacht hol i s\' ab.` },
          { who: 'vroni', text: 'Vierundzwanzig Seiten! Und wir haben noch nicht einmal eine Räucherkammer, Xaver. Bis die beisammen sind, kommt mir kein Speck in die Küche und keiner ins Gasthaus.' },
          { who: 'sepp', text: 'Oans nach\'m andern. Z\'erst muaß d\'Sau dro glaub\'n: Drei san schlachtreif. Sag\'s am Sauhirt – und d\'Muattasau, de lasst ma in Ruah, de wirft uns neue Fackerl.' },
        ],
        goals: [
          { id: 's', type: 'stat', key: 'sau.geschlachtet', n: 2, text: 'Lass 2 Schweine schlachten (Saustall anwählen → „Alle schlachtreifen schlachten“)', mark: 'building:saustall', hl: '[data-act="sauripe"]' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'sepp', text: 'Sauber g\'macht. A Sau gibt a Trumm Fleisch und a Haferl Schmalz – aber as Frischfleisch halt ned ewig. In Rauch muaß\'s!' }],
      },
      { id: 'selch', chapter: 2, title: 'Die Selchkammer',
        unlock: ['raeucherkammer'],
        intro: [
          { who: 'sepp', text: 'D\'Alm is voll, a neue Hütt\'n geht nimmer. Aber a Selchkammer passt unters Dach vom Almhaus: Klick\'s o und bau s\' ei. Acht Seit\'n hänga an de Hak\'n.' },
          { who: 'sepp', text: 'Da Selcher legt Buach\'nscheitl nach und hängt as Fleisch in koit\'n Rauch. Des dauert – a guater Speck lasst si ned hetz\'n.' },
        ],
        goals: [
          { id: 'b', type: 'built', b: 'raeucherkammer', n: 1, text: 'Baue eine Räucherkammer ins Almhaus ein (Almhaus anwählen → „Einbauen“)', mark: 'building:almhaus', hl: '[data-act="annex:raeucherkammer"]' },
          { id: 'h', type: 'fn', test: () => { const v = hanging() + Sim.stat('produced.speck'); return [v >= 6, `${Math.min(v, 6)} / 6`]; }, text: 'Warte, bis der Selcher 6 Seiten Fleisch in den Rauch gehängt hat', after: 'b' },
        ],
        outro: [{ who: 'vroni', text: 'Riechst du das, Sepp? Buchenrauch überm Dach. Jetzt riecht die Alm nach Winter.' }],
      },
      { id: 'holz', chapter: 3, title: 'Buchenscheite',
        onStart: [{ do: 'call', fn: S => { S.flags.k2holz = Sim.stat('produced.bretter'); } }, { do: 'focus', x: -52, z: -2, dist: 64 }],
        intro: [
          { who: 'sepp', text: 'D\'Selch frisst Holz wia a Sau Molk\'n – und da Holzstoß schmilzt. Woaßt, warum? D\'Holzknecht steh\'n umanand: Eahna Arbeitsg\'biet am Hang is ratzekahl!' },
          { who: 'sepp', text: 'Klick d\'Holzfällerhütt\'n o und weis eahna a neu\'s G\'biet zua – drunt beim Saustall steht no gnua Wald. Aber lass was steh\'n: D\'Säu brauch\'n d\'Baam für d\'Waldmast.' },
        ],
        goals: [
          { id: 'a', type: 'fn', test: () => { const h = first('holzfaeller'); return !h || !Sim.wald || Sim.wald.info(h.id).trees >= 8; }, text: 'Weise der Holzfällerhütte ein neues Arbeitsgebiet zu (anwählen → „Arbeitsgebiet“)', mark: 'building:holzfaeller', hl: '[data-act="waldArea"],[data-act="waldReset"]' },
          { id: 'w', type: 'fn', test: S => { const v = Sim.stat('produced.bretter') - (S.flags.k2holz || 0); return [v >= 9, `${Math.min(v, 9)} / 9`]; }, text: 'Gewinne 9 Bretter Brennholz', after: 'a' },
        ],
        outro: [{ who: 'sepp', text: 'D\'Sag singt wieder. Hörst, wia da Wind auffrischt? Des is da Föhn – und der mog koa offene Gluat.' }],
      },
      { id: 'funken', chapter: 4, title: 'Funkenflug',
        onStart: [{ do: 'weather', type: 'brewing', dur: 110, then: 'cloudy', thenDur: 4000 }],
        intro: [
          { who: 'sepp', text: 'Da Föhn fahrt in Kamin! Wenn der in d\'Gluat blast, fliag\'n d\'Funk\'n bis aufs Schindeldach – und dann brennt uns as Almhaus samt\'m Speck.' },
          { who: 'sepp', text: 'Klick d\'Selchkammer o und deck d\'Gluat ab. Dann ruht as Räuchern, bis da Wind nachlasst – aber as Dach bleibt ganz.' },
        ],
        timers: [{ id: 'funken', at: 5, do: [{ do: 'call', fn: S => { const b = smokes()[0]; if (b && !b.safe) Sim.sau.spark(b.id, 55); S.flags.k2funken = true; } }] }],
        goals: [
          { id: 'g', type: 'fn', test: S => !!S.flags.k2funken && !smokes().some(b => Sim.sau.smokehouse(b.id).glut > 0) && !Sim.events.burning().length,
            text: 'Decke die Glut ab (Räucherkammer anwählen → Glut abdecken: „Ja“)', mark: 'building:raeucherkammer', hl: '[data-act="smokeSafe1"]' },
          { id: 'r', type: 'repaired', text: 'Repariere, was das Feuer beschädigt hat (Gebäude anwählen → „Reparieren“)', mark: damaged, hl: '[data-act="repair"]', after: 'g' },
          { id: 'w', type: 'weather', is: ['clear', 'cloudy', 'rain'], text: 'Warte, bis der Föhn nachlässt – dann raucht es von selbst weiter' },
        ],
        outro: [{ who: 'vroni', text: 'Der Wind legt sich. Und der Speck hängt noch – ein Glück, Sepp! Aber mir ist, als hätt ich am Waldrand wen gesehen …' }],
      },
      { id: 'dieb', chapter: 5, title: 'Der Speckdieb',
        onStart: [toEvening(19.4), { do: 'flag', key: 'wehr' }],
        intro: [
          { who: 'sepp', text: 'So a Rauch ziagt weit, Vroni – den riacht ma bis ins Tal owi. Und wo\'s nach Speck riacht, san d\'Langfinger ned weit. Zwoa G\'stalt\'n schleich\'n an Saumpfad aufi!' },
          { who: 'sepp', text: 'Biet d\'Leut auf und stell s\' vors Almhaus. Derwisch\'n s\' an Speck, san s\' furt damit – stellst as vorher, lass\'n s\' ois fall\'n.' },
        ],
        timers: [{ id: 'diebe', at: 4, do: [{ do: 'spawn', kind: 'dieb', n: 2, opt: { warn: 32, goal: 'loot', res: 'speck' } }] }],
        goals: wehrSteps(2, 'Vertreibe die Speckdiebe'),
        onComplete: [{ do: 'cowsOut' }],
        outro: [{ who: 'sepp', text: 'De lass\'n si nimmer blick\'n. Speck vom Metzger im Tal hätt\'n s\' kaffa kenna – aber unser\'n woll\'n s\' stehl\'n. Des sagt ois, Vroni.' }],
      },
      { id: 'liefern', chapter: 6, title: 'Vierundzwanzig Seiten',
        onStart: [NIGHT_TO_MORNING, { do: 'trader' }],
        intro: [
          { who: 'xaver', text: `Da bin i, Vroni, und d\'Muli san laar. ${SPECK} Seit\'n – i wart herunt beim Almhaus, bis da letzte vom Hak\'n is. Aber ned länger ois bis zum dritt\'n Abend!` },
          { who: 'sepp', text: 'Acht Seit\'n fasst oa Kammer. Wenn\'s pressiert: A zwoate passt ins Gasthaus oder in d\'Almhütt\'n. Und schau, dass no gnua Säu schlachtreif san!' },
        ],
        goals: [
          { id: 's', type: 'stat', key: 'sold.speck', n: SPECK, text: `Verkaufe dem Händler ${SPECK} Seiten Speck`, mark: 'trader', hl: '#trade-btn' },
        ],
        outro: [
          { who: 'xaver', text: 'Zwoarazwanzg, dreiazwanzg, vierazwanzg! Und wia der riacht … Vroni, da Metzger im Tal ko z\'sammpack\'n.' },
          { who: 'vroni', text: 'Wenn der Speck den Leuten im Tal so schmeckt, Sepp – dann schmeckt er den Wanderern bei uns heroben erst recht.' },
        ],
      },
    ],
    victory: { title: 'Rauch überm Dach', text: 'Vierundzwanzig Seiten Almspeck ziehen auf den Mulis ins Tal. Der Föhn hat das Dach nicht erwischt, die Diebe sind mit leeren Händen davon – und über dem Almhaus steht eine dünne blaue Fahne aus Buchenrauch.',
      stats: S => [['speck', Sim.stat('sold.speck'), 'Seiten Speck geliefert'], ['pop', Sim.stat('sau.geschlachtet'), 'Schweine geschlachtet'], ['bretter', Sim.stat('sau.holz'), 'Bretter verräuchert'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse']] },
  };

  // ========================== 3 · Der Wirt von der Hochalm ========================
  const RUF1 = 50, RUF2 = 60, KASSE1 = 300, KASSE2 = 750, FERN = 36;
  const styOk = b => { const w = inn(); return !w || dist2(b.x, b.z, w.x, w.z) >= FERN; };
  MISSIONS.wirt = {
    id: 'wirt', campaign: 'speck', title: 'Der Wirt von der Hochalm', season: 'sommer', diff: 'normal', gaeste: true, tradeGoals: {},
    deadline: { day: 4, clock: 18, label: 'Saisonschluss', text: 'Die Saison ist um, und im Tal redet man vom „Talblick“ – nicht von Vronis Gasthaus. Im nächsten Sommer bleiben die Wanderer gleich unten beim Brennerwirt.' },
    start: {
      clock: 7.5, weather: 'clear', ration: 1, camera: { x: 60, z: 34, dist: 80, az: 0.35 }, ruf: 46,
      res: { taler: 120, bretter: 40, proviant: 150, bergkaese: 6, sirup: 8, mehl: 12, ei: 6, speck: 12, fleisch: 4, schmalz: 4, medizin: 1 },
      buildings: ALM.concat([SAU_ALT]), agents: PEOPLE, cows: 10, unlocked: UNLOCK_SELCH,
    },
    setup: S => { if (Sim.wald) Sim.wald.clearing(SAU_ALT.x, SAU_ALT.z, 12); prep(S, Object.assign({ knechte: 12, pigs: [108, 99, 82, 60, [116]], hams: [0.5, 0.5, 0.5, 0.5], serve: { speck: false } }, BASE, { annex: [['almhaus', 'kueche'], ['almhaus', 'raeucherkammer']] })); },
    fail: [lostHerd],
    steps: [
      { id: 'jause', chapter: 1, title: 'Brettljause',
        onStart: [{ do: 'guests', n: 2, opt: { goal: 'einkehr' } }],
        timers: [{ id: 'gruppe', after: 'a', do: [{ do: 'guests', n: 3, opt: { goal: 'einkehr' } }] }],
        intro: [
          { who: 'vroni', text: 'Der Speck vom Herbst ist eine Wucht, Sepp. Aber im Gasthaus gibt es noch immer nur Käse und Milch – weil der Speck bisher ganz dem Xaver gehört hat.' },
          { who: 'sepp', text: 'Dann gib\'n frei! A Brettljaus\'n mit Almspeck – dafür zahlt a Wanderer achtazwanzg Taler. Klick as Gasthaus o und schenk\'n aus.' },
        ],
        goals: [
          { id: 'a', type: 'fn', test: () => !!Sim.gaeste && Sim.gaeste.serves('speck'), text: 'Gib den Speck im Ausschank frei (Berggasthaus anwählen)', mark: 'building:wirtshaus', hl: '[data-act="ausschank_speck"]' },
          { id: 'j', type: 'stat', key: 'guests.served', n: 4, text: 'Bewirte 4 Gäste – die Brettljause steht jetzt auf der Karte', after: 'a' },
        ],
        outro: [{ who: 'sepp', text: 'G\'schmeckt hat\'s eahna. Aber hast g\'seh\'n, wia d\'Frau d\'Nas\'n g\'rümpft hat? Und i woaß aa, warum …' }],
      },
      { id: 'geruch', chapter: 2, title: 'Es stinkt zum Himmel',
        unlock: ['saustall'],
        onStart: [{ do: 'focus', x: SAU.x + 14, z: SAU.z - 6, dist: 70 }],
        intro: [
          { who: 'sepp', text: 'Da Saustall! Im Frühjahr hamma\'n g\'schwind hinters Gasthaus g\'stellt, weil\'s da eben war. Jetzt sitzt da Gast auf da Terrass\'n und hat d\'Sau in da Nas\'n.' },
          { who: 'vroni', text: 'Wer schlecht riecht, isst schlecht – und erzählt es im Tal. Der Stall muss weg, Sepp. An den Waldrand im Westen, wo er niemanden stört.' },
          { who: 'sepp', text: 'Bau z\'erst den neu\'n, dann reiß den alt\'n ab: D\'Säu laff\'n von selber umi. Und ned z\'nah an d\'Stub\'n – unsere Leut ham aa a Nas\'n.' },
        ],
        goals: [
          { id: 'n', type: 'fn', test: () => stys().some(styOk), text: 'Baue einen neuen Saustall am Waldrand der Heimalm – weit weg vom Gasthaus', hl: '[data-build="saustall"]', mark: [SAU.x, SAU.z] },
          { id: 'x', type: 'fn', test: S => !S.buildings.some(b => b.type === 'saustall' && !styOk(b)), text: 'Reiße den alten Saustall ab (anwählen → „Abreißen“ – die Schweine ziehen von selbst um)',
            mark: S => { const b = S.buildings.find(b => b.type === 'saustall' && !styOk(b)); return b && { x: b.x, z: b.z, h: 8 }; }, hl: '[data-act="demolish"]', after: 'n' },
        ],
        outro: [{ who: 'vroni', text: 'Jetzt riecht es am Gasthaus wieder nach Heu und Holunder. So soll es sein.' }],
      },
      { id: 'kueche', chapter: 3, title: 'Knödel und Braten',
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'vroni', text: 'Eine Brettljause ist recht, aber ein Wirtshaus braucht eine Küche. Speckknödel aus Speck, Mehl und Ei – und ein Schweinsbraten aus Frischfleisch und Schmalz.' },
          { who: 'sepp', text: 'Für\'n Brat\'n muaß a Sau her, zwoa san schlachtreif. Mehl hat da Xaver. Und sag da Köchin, was s\' lass\'n soll – sunst bacht s\' bloß Kuacha.' },
        ],
        goals: [
          { id: 'f', type: 'stat', key: 'sau.geschlachtet', n: 1, text: 'Lass ein Schwein schlachten (Saustall anwählen)', mark: 'building:saustall', hl: '[data-act="sauripe"]' },
          { id: 'k', type: 'stat', key: 'produced.knoedel', n: 4, text: 'Koche 4 Speckknödel (Speck, Mehl, Ei)' },
          { id: 'b', type: 'stat', key: 'produced.braten', n: 2, text: 'Brate 2 Schweinsbraten (Frischfleisch, Schmalz)' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'sepp', text: 'Mei, Vroni. Wenn i den Brat\'n riach, woaß i wieder, warum i ned ins Tal owi zog\'n bin.' }],
      },
      { id: 'bekannt', chapter: 4, title: 'Bekannt im Tal',
        intro: [
          { who: 'vroni', text: 'Jeder zufriedene Gast erzählt unten von uns, Sepp. Wenn der Ruf gut genug ist, kommen sogar Sommerfrischler aus der Stadt – die bleiben tagelang und zahlen gut.' },
          { who: 'sepp', text: 'Stadtleut! De woll\'n a warm\'s Ess\'n, a Ruah bei da Nacht und koan Saustall vorm Fenster. Schau am Gasthaus nach, was auf da Kart\'n steht – je mehra, desto liaba.' },
        ],
        goals: [
          { id: 'r', type: 'ruf', n: RUF1, text: `Bringe den Ruf der Alm auf ${RUF1} – „Bekannt im Tal“ (Berggasthaus anwählen)`, mark: 'building:wirtshaus' },
          { id: 'e', type: 'stat', key: 'earned.gaeste', n: KASSE1, text: `Nimm im Gasthaus ${KASSE1} Taler ein` },
        ],
        onComplete: [{ do: 'guests', n: 2, opt: { stay: 2, rich: 2, goal: 'einkehr' } }, { do: 'toast', text: 'Ein Ehepaar aus der Stadt quartiert sich zur Sommerfrische ein.', kind: 'good' }],
        outro: [{ who: 'sepp', text: 'Da schau her: a Herr mit Strohhuat und a Gnädige mit Sonnenschirm. De ersten Sommerfrischler auf dera Alm – und glei dahinter kimmt no oana daher.' }],
      },
      { id: 'kritiker', chapter: 5, title: 'Der Herr mit dem Notizbuch',
        onStart: [{ do: 'clock', to: 8.5, when: [15.5, 7], nextDay: true, fade: true, text: 'Am nächsten Morgen …' }, { do: 'weather', type: 'clear', dur: 600 },
          { do: 'guests', n: 1, opt: { goal: 'einkehr' }, name: 'Dr. Federl', flag: 'k2kritiker' }, { do: 'call', fn: S => { if (S.flags.k2kritiker === -1) S.flags.k2urteil = 50; } }],
        intro: [
          { who: 'federl', text: 'Gestatten, Doktor Federl. Ich verfasse den „Wegweiser durch die Bergwelt“ – man liest mich von München bis Wien. Man sagte mir, hier oben gebe es einen Speck.' },
          { who: 'federl', text: 'Ich nehme, was die Karte hergibt, und schreibe, was ich finde: ob aufgetragen wird, ob gekocht wird, und wonach die Luft riecht. Lassen Sie sich nicht stören.' },
          { who: 'sepp', text: 'Der schreibt ois auf, Vroni! Schau, dass Knödel und Brat\'n im Haus san und da Wirt auf Zack is. Was der schreibt, liest as ganze Land.' },
        ],
        timers: [{ id: 'urteil', when: S => S.flags.k2urteil !== undefined, do: [{ do: 'call', fn: S => {
          const m = S.flags.k2urteil, d = m >= 75 ? 6 : m >= 55 ? 3 : -5;
          Sim.gaeste.setReputation(Sim.gaeste.reputation() + d);
          Bus.emit('toast', m >= 75 ? 'Dr. Federl klappt sein Notizbuch zu: „Vorzüglich. Davon wird man lesen!“ (Ruf +6)' : m >= 55 ? 'Dr. Federl nickt: „Ordentlich. Ein Abstecher lohnt sich.“ (Ruf +3)' : 'Dr. Federl rümpft die Nase: „Nun ja. Man hat schon besser gegessen.“ (Ruf −5)', d > 0 ? 'good' : 'warn');
        } }] }],
        goals: [
          { id: 'k', type: 'fn', test: S => S.flags.k2urteil !== undefined, text: 'Bewirte den Reiseschriftsteller: Gerichte auf der Karte, flinke Bedienung, kein Stallgeruch',
            mark: S => { const g = (S.guests || []).find(g => g.id === S.flags.k2kritiker); return g && !g.asleep ? { x: g.x, z: g.z, h: 4.5 } : null; } },
        ],
        outro: [{ who: 'vroni', text: 'Er hat aufgegessen bis zum letzten Krümel, Sepp – und drei Seiten vollgeschrieben. Was auch immer drinsteht: Lesen werden es viele.' }],
      },
      { id: 'konkurrent', chapter: 6, title: 'Der Talblick',
        onStart: [{ do: 'flag', key: 'k2konkurrent' }, { do: 'trader' }],
        intro: [
          { who: 'xaver', text: 'Vroni, da Brennerwirt gibt koa Ruah: Unt am Saumpfad hat er a Wirtschaft aufg\'macht, „Zum Talblick“. Freibier fürn erst\'n Krug – und wer da hockt, steigt nimmer aufi.' },
          { who: 'sepp', text: 'Da Brennerwirt, scho wieder! Aber Freibier macht koan satt. Mir ham an Speck, an Brat\'n und an Hausberg vor da Tür.' },
          { who: 'vroni', text: `Dann zeigen wir es ihm bis zum Saisonschluss: Ruf ${RUF2} und ${KASSE2} Taler in der Wirtskasse. Ein Matratzenlager mehr schadet auch nicht – wer bleibt, zahlt.` },
        ],
        goals: [
          { id: 'r', type: 'ruf', n: RUF2, text: `Bringe den Ruf der Alm auf ${RUF2}`, mark: 'building:wirtshaus' },
          { id: 'e', type: 'stat', key: 'earned.gaeste', n: KASSE2, text: `Nimm im Gasthaus insgesamt ${KASSE2} Taler ein` },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [
          { who: 'xaver', text: 'Woaßt, was i g\'hört hab? Beim „Talblick“ hock\'n s\' und frag\'n, wia ma zur Vroni aufikimmt. Da Brennerwirt schamt vor Wuat!' },
          { who: 'sepp', text: 'A Wirtin bist wor\'n, Vroni. Jetzt fehlt da Stub\'n bloß no oans – aber des sag i ned, sunst machst as.' },
          { who: 'vroni', text: 'Musik, Sepp. Du meinst Musik.' },
        ],
      },
    ],
    victory: { title: 'Die Wirtin von der Hochalm', text: 'Brettljause, Speckknödel und Schweinsbraten, ein Stall, der niemandem in die Nase steigt, und ein Reiseschriftsteller mit vollem Notizbuch: Vronis Gasthaus ist im ganzen Tal ein Begriff – Freibier hin oder her.',
      stats: S => [['pop', Sim.stat('guests.served'), 'Gäste bewirtet'], ['taler', Sim.stat('earned.gaeste'), 'Taler im Gasthaus eingenommen'], ['speck', Sim.stat('ausgeschenkt.speck'), 'Brettljausen aufgetragen'], ['bergkaese', Math.floor(Sim.gaeste.reputation()), 'Ruf der Alm']] },
  };

  // ============================== 4 · Musikantenstadl =============================
  const ORDER = { schnaps: 18, speck: 14 }, NOTE = 58, MORAL = 90;
  MISSIONS.musikanten = {
    id: 'musikanten', campaign: 'speck', title: 'Musikantenstadl', season: 'sommer', diff: 'normal', gaeste: true, tradeGoals: ORDER,
    deadline: { day: 4, clock: 12, label: 'Liefertermin', text: 'Der vierte Mittag ist da – und die Lieferung nicht. „A Fest is schee“, sagt der Sepp leise, „aber d\'Küah melkt koa Blasmusi.“ Der Xaver zieht mit leeren Körben ab.' },
    start: {
      clock: 7.5, weather: 'clear', ration: 1, camera: CAM, ruf: 56,
      res: { taler: 170, bretter: 48, proviant: 160, bergkaese: 8, sirup: 14, mehl: 12, ei: 6, speck: 5, fleisch: 2, schmalz: 4, knoedel: 2, medizin: 1 },
      buildings: ALM.concat([SAU]), agents: PEOPLE, cows: 10, unlocked: UNLOCK_SELCH,
    },
    setup: S => { prep(S, Object.assign({ knechte: 13, pigs: [106, 98, 80, 66, [118]], hams: [0.4, 0.4, 0.4, 0.4], serve: { schnaps: false } }, BASE, { lvl: { wohnhuette: 2, almhaus: 2 }, annex: [['almhaus', 'kueche'], ['almhaus', 'raeucherkammer']] })); if (S.gaudi) S.gaudi.stufe = 1; },
    fail: [lostHerd],
    steps: [
      { id: 'tanzboden', chapter: 1, title: 'Ein Boden zum Tanzen',
        unlock: ['tanzboden', 'brennerei'],
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'alois', text: 'Griaß eich! I bin da Alois, Kapellmoasta vo da Talmusi. A Wirtshaus mit so am Speck – und koa Tanzbod\'n? Vroni, des is ja a Sünd! Bau oan, und mir spuin auf.' },
          { who: 'xaver', text: `Tanz\'n kennt\'s, wenn d\'War\' g\'richt is: ${ORDER.schnaps} Flaschl Hollerbrand und ${ORDER.speck} Seit\'n Speck brauch i, am viert\'n Tag z\'Mittag. Schnaps brennt ma aus Sirup – a Brennblas\'n passt ins Almhaus.` },
          { who: 'sepp', text: 'A Fest is schee – aber d\'Küah melkt koa Blasmusi. Wer bis in d\'Nacht tanzt und sauft, steht in da Fruah mit am Brummschädl im Stall. Vergiss mir d\'Arbeit ned, Madl!' },
          { who: 'vroni', text: 'Beides, Sepp: erst die Arbeit, dann das Vergnügen. Der Schnaps bleibt im Gasthaus gesperrt, bis der Xaver seinen hat.' },
        ],
        goals: [
          { id: 't', type: 'built', b: 'tanzboden', n: 1, text: 'Baue einen Tanzboden auf ebenem Grund beim Almhaus (Bauleiste: Gäste – ein Kleinbau)', hl: '[data-build="tanzboden"]', mark: [BODEN.x, BODEN.z] },
          { id: 'b', type: 'built', b: 'brennerei', n: 1, text: 'Baue eine Brennerei ins Almhaus ein (Almhaus anwählen → „Einbauen“)', mark: 'building:almhaus', hl: '[data-act="annex:brennerei"]' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'alois', text: 'Des is a Bod\'n! Da hat d\'Tuba Platz und d\'Tänzer aa. Morg\'n kimm i wieder – horch derweil, wer von deine Leut a Musi im Bluat hat.' }],
      },
      { id: 'schnaps', chapter: 2, title: 'Hollerbrand und Hausmusik',
        intro: [
          { who: 'sepp', text: 'Da Brenner macht aus zwoa Flaschl Sirup und am Scheitl Holz oa Flaschl Schnaps. Des dauert – fang glei o.' },
          { who: 'sepp', text: 'Und d\'Musi: Fast a jeder Zwoate von de Buam ko a Instrument. I spui Ziach, d\'Vroni singt Gstanzl. Schalt am Tanzbod\'n d\'Feierabendmusi ei, dann hörst as heit auf d\'Nacht.' },
        ],
        goals: [
          { id: 's', type: 'stat', key: 'produced.schnaps', n: 5, text: 'Brenne die ersten 5 Flaschen Schnaps' },
          { id: 'm', type: 'fn', test: () => Sim.builtOf('tanzboden').some(b => b.musi), text: 'Schalte am Tanzboden die Feierabendmusik ein', mark: 'building:tanzboden', hl: '[data-act="gdAbend1"]' },
          { id: 'z', type: 'fn', test: S => [S.day > 1 || S.clock >= 16, `${Math.floor(S.clock)} Uhr`], text: 'Bis zum späten Nachmittag (16 Uhr) wird gearbeitet – Sirup kochen, brennen, räuchern' },
        ],
        outro: [{ who: 'vroni', text: 'Der erste Hollerbrand – der wärmt bis in die Zehen. Und jetzt bin ich gespannt auf heute Abend!' }],
      },
      { id: 'feierabend', chapter: 3, title: 'Feierabendmusik',
        onStart: [toEvening(20.6)],
        intro: [{ who: 'sepp', text: 'So, d\'Arbeit is do. Jetzt pack i d\'Ziach aus – und wer mog, kimmt zum Tanzbod\'n umi. A Stünderl, ned länger!' }],
        // Ist es schon Nacht, wenn der Schritt beginnt, hat die Alm den Übergang verpasst – dann fangen die Musikanten jetzt an
        timers: [{ id: 'musi', at: 2, when: S => Sim.isNight() && !Sim.stat('gaudi.abende') && !(S.gaudi.fest && S.gaudi.fest.phase === 'fest'), do: [{ do: 'call', fn: () => { for (const b of Sim.builtOf('tanzboden')) Sim.gaudi.setEvening(b.id, true); Sim.gaudi.start('abend'); } }] }],
        goals: [
          { id: 'a', type: 'stat', key: 'gaudi.abende', n: 1, text: 'Erlebe die erste Feierabendmusik am Tanzboden (ab 21 Uhr)', mark: 'building:tanzboden' },
          { id: 'e', type: 'fn', test: S => Sim.stat('gaudi.abende') > 0 && !(S.gaudi.fest && S.gaudi.fest.phase === 'fest'), text: 'Hör zu, bis die Musikanten einpacken', after: 'a' },
        ],
        outro: [{ who: 'sepp', text: 'Schee war\'s. So a Stünderl Musi hebt d\'Stimmung und kost\' nix. Bloß jed\'n Abend derfst as ned mach\'n – sunst g\'wöhnan si d\'Leut dro und woll\'n allweil mehra.' }],
      },
      { id: 'kapelle', chapter: 4, title: 'Die Kapelle aus dem Tal',
        onStart: [NIGHT_TO_MORNING, { do: 'weather', type: 'clear', dur: 600 }, { do: 'call', fn: S => { S.flags.k2sturm = S.day; } }],
        intro: [
          { who: 'alois', text: 'Guat Morg\'n! Heit auf d\'Nacht is Tanz, des is ausg\'macht. Setz\'n am Tanzbod\'n o – und b\'stell glei zwoa von meine Musikant\'n dazua, vierzehn Taler da Mo.' },
          { who: 'alois', text: 'Bei am Tanzabend kemman Leut ausm Tal und zahl\'n Eintritt. Je voller d\'Tafel und je mehra Instrument, desto besser werd g\'redt – und desto mehra bleibt in da Kass\'.' },
          { who: 'sepp', text: 'Schau da im Fenster o, was auf d\'Tafel kimmt, bevor\'st zuasagst. Und mit\'m Schnaps tat i spar\'n: Der g\'hört am Xaver – und macht an Kater.' },
        ],
        goals: [
          { id: 'p', type: 'fn', test: () => !!festOf('tanz'), text: 'Setze am Tanzboden einen Tanzabend für heute an (Art, Tafel, Musikanten wählen → „ansetzen“)', mark: 'building:tanzboden', hl: '[data-act="gdPlan"]' },
          { id: 'z', type: 'fn', test: S => [S.day > S.flags.k2sturm || S.clock >= 14, `${Math.floor(S.clock)} Uhr`], text: 'Bis zum Nachmittag (14 Uhr) gehört der Tag der Arbeit: Brennerei und Selch laufen für den Xaver' },
        ],
        outro: [{ who: 'alois', text: 'Ausg\'macht! Um halbe achte geht\'s los. I steig owi und hol d\'Buam.' }],
      },
      { id: 'gewitter', chapter: 5, title: 'Der Gockel dreht sich',
        onStart: [{ do: 'clock', to: 14.5, when: [5, 14.5], fade: true, text: 'Am Nachmittag …' },
          // Die Kapelle sagt ab: das angesetzte Fest bleibt, aber ohne die Musikanten aus dem Tal (ihr Lohn kommt zurück)
          { do: 'call', fn: S => {
            const f = festOf('tanz'); if (!f || f.phase !== 'geplant' || !(f.opt.musi > 0)) return;
            const o = { day: f.day, tafel: f.opt.tafel, schnaps: f.opt.schnaps, musi: 0 }; Sim.gaudi.cancel(); Sim.gaudi.plan('tanz', o);
          } },
          { do: 'weather', type: 'brewing', dur: 150, then: 'storm', thenDur: 260 }],
        intro: [
          { who: 'alois', text: 'Vroni, a Unglück: Da Tubist is vom Heubod\'n g\'fall\'n, und ohne Tuba spuit mei Kapell\'n ned. Dei Geld kriagst z\'ruck – heit kimmt koana von uns aufi. Morg\'n schick i da zwoa von de Junga, wennst mogst.' },
          { who: 'sepp', text: 'Des is no ned ois. Schau zum Wetterhahn: Der draht si ins Gwitter! Wenn\'s am Abend kracht, schwimmt da Tanzbod\'n, d\'Gäst renna davo – und im Tal lacha s\' über uns.' },
          { who: 'sepp', text: 'Sag ab und setz den Tanz auf morg\'n o. A verschob\'ns Fest is koa Schand\' – a versoffa\'s scho.' },
        ],
        goals: [
          { id: 'v', type: 'fn', test: S => { const f = festOf('tanz'); return !!f && f.day > S.flags.k2sturm; }, text: 'Verschiebe den Tanzabend: am Tanzboden „Fest absagen“ und für morgen neu ansetzen',
            mark: 'building:tanzboden', hl: '[data-act="gdCancel"],[data-act="gdPlan"]' },
        ],
        outro: [{ who: 'vroni', text: 'Hör dir das an – es schüttet und blitzt. Sepp, dein Gockel aus Blech hat uns den Abend gerettet.' }],
      },
      { id: 'arbeit', chapter: 6, title: 'Erst die Arbeit',
        onStart: [{ do: 'clock', to: 6.5, when: [12, 5], nextDay: true, fade: true, text: 'Am nächsten Morgen …' }, { do: 'weather', type: 'clear', dur: 4000 }],
        intro: [
          { who: 'sepp', text: 'Heit auf d\'Nacht werd tanzt, morg\'n z\'Mittag kimmt da Xaver. Was bis heit Abend ned im Keller liegt, muaßt morg\'n in da Fruah mit verkaterte Leut z\'sammkratz\'n.' },
          { who: 'vroni', text: 'Dann richten wir heute so viel her, wie geht. Und was aufs Fest kommt, zeigt mir die Vorschau am Tanzboden – die Festtafel nimmt sich auch vom Speck.' },
        ],
        goals: [
          { id: 's', type: 'res', key: 'schnaps', n: 14, text: 'Lege 14 Flaschen Schnaps zurück' },
          { id: 'k', type: 'res', key: 'speck', n: 11, text: 'Lege 11 Seiten Speck zurück' },
          { id: 'p', type: 'fn', test: S => !!festOf('tanz') || Sim.stat('gaudi.feste.tanz') > 0, text: 'Der Tanzabend ist angesetzt (Tanzboden anwählen)', mark: 'building:tanzboden', hl: '[data-act="gdPlan"]' },
        ],
        outro: [{ who: 'sepp', text: 'Brav. Jetzt derfst von mir aus tanz\'n, Madl.' }],
      },
      { id: 'tanzabend', chapter: 7, title: 'Der Tanzabend',
        onStart: [{ do: 'clock', to: 17, when: [5, 17], fade: true, text: 'Am späten Nachmittag …' }],
        intro: [
          { who: 'vroni', text: 'Die Bänke stehen, die Lampions hängen, und vom Saumpfad hört man schon Lachen. Sepp, zieh dein gutes Gilet an!' },
          { who: 'sepp', text: 'Des hab i scho o. – Ab hundert Punkt\' waar\'s a Wunder, ab achtafuchzg is a g\'lungen\'s Fest. Drunter red\'n s\' im Tal schlecht über uns.' },
        ],
        goals: [
          { id: 'b', type: 'stat', key: 'gaudi.feste.tanz', n: 1, text: 'Der Tanzabend beginnt um halb acht (ist keiner angesetzt: Tanzboden anwählen)', mark: 'building:tanzboden' },
          { id: 'g', type: 'fest', art: 'tanz', min: NOTE, text: `Feiere ein gelungenes Fest: Wertung mindestens ${NOTE}`, after: 'b' },
        ],
        outro: [{ who: 'alois', text: 'I war bloß zum Zuahör\'n da – aber Reschpekt! Deine Leut spuin, dass da Bod\'n wackelt. Des nächste Mal bring i d\'ganze Kapell\'n mit, Tuba hin oder her.' }],
      },
      { id: 'liefertag', chapter: 8, title: 'Katzenjammer',
        onStart: [{ do: 'clock', to: 6, when: [17, 6], nextDay: true, fade: true, text: 'Am Morgen danach …' }, { do: 'trader' }],
        intro: [
          { who: 'sepp', text: 'Auf geht\'s, ihr Schlafhaub\'n! … Schau s\' da o, Vroni: da oa find\'t sein Huat ned, da ander\' sei Bett ned. Des is da Kater – der vergeht bis Mittag, aber bis dahin geht ois langsam.' },
          { who: 'xaver', text: `Guat Morg\'n, guat Morg\'n – ned so laut, gell? ${ORDER.schnaps} Flaschl Schnaps und ${ORDER.speck} Seit\'n Speck, Vroni. Z\'Mittag muaß i wieder owi.` },
        ],
        goals: [
          { id: 's', type: 'stat', key: 'sold.schnaps', n: ORDER.schnaps, text: `Verkaufe dem Händler ${ORDER.schnaps} Flaschen Schnaps`, mark: 'trader', hl: '#trade-btn' },
          { id: 'k', type: 'stat', key: 'sold.speck', n: ORDER.speck, text: `Verkaufe ${ORDER.speck} Seiten Speck` },
          { id: 'm', type: 'moral', n: MORAL, text: `Bring die Leute wieder auf Trab: Arbeitsmoral mindestens ${MORAL} %` },
        ],
        outro: [
          { who: 'xaver', text: 'Ois beinand – und an Hollerbrand hast, Vroni, der brennt oam d\'Sorg\'n weg. So g\'fallt ma des: z\'erst g\'feiert, dann g\'liefert.' },
          { who: 'sepp', text: 'Andersrum, Xaver. Z\'erst g\'arbeit\', dann g\'feiert. Aber i gib\'s zua: Schee war\'s.' },
          { who: 'vroni', text: 'Und im Herbst, Sepp, ist Kirchweih. Da machen wir ein Fest, von dem das Tal noch lange redet.' },
        ],
      },
    ],
    victory: { title: 'Getanzt und geliefert', text: 'Die Kapelle hat abgesagt, das Gewitter den ersten Abend verhagelt – und doch hat die Alm getanzt, bis der Boden wackelte. Am Morgen danach stand trotz Brummschädel die Lieferung bereit. So geht Gaudi.',
      stats: S => [['pop', Sim.stat('gaudi.best'), 'Punkte für den Tanzabend'], ['schnaps', Sim.stat('sold.schnaps'), 'Flaschen Schnaps geliefert'], ['speck', Sim.stat('sold.speck'), 'Seiten Speck geliefert'], ['taler', Sim.stat('earned.fest'), 'Taler Festeinnahmen']] },
  };

  // ============================ 5 · Das größte Almfest ============================
  const FEST = 80, TALGAESTE = 16, RUF3 = 90, KAPELLE = 5;
  // „gefeiert“ heißt: zu Ende gefeiert (oder verregnet). Ein Fest, das Diebe, Feuer oder Fieber gesprengt haben, zählt nicht – es wird
  // nachgeholt (2f_gaudi.js verschiebt es bzw. gibt die Jahreszeit wieder frei), und der Stichtag rückt mit (S.flags.k2versch, Issue 11).
  const GESPRENGT = { ueberfall: 1, brand: 1, seuche: 1 };
  const kirchweihDone = S => { const l = S.gaudi && S.gaudi.last, f = S.gaudi && S.gaudi.fest; return !!l && l.art === 'kirchweih' && !GESPRENGT[l.grund] && !(f && f.phase === 'fest' && f.art === 'kirchweih'); };
  const nachholen = (S, f) => {
    if (!S || S.mode !== 'tutorial' || S.mission !== 'almfest' || !f || f.art !== 'kirchweih') return;
    S.flags.k2versch = Math.min(3, (S.flags.k2versch || 0) + 1);
    Bus.emit('toast', 'Sepp: „Nacha feiern ma hoid morg\'n – d\'Kirchweih laft uns ned davo!“ Der Kirchweihsonntag wird nachgeholt, der Stichtag rückt einen Tag weiter.', 'good');
  };
  Bus.on('fest:verschoben', f => nachholen(Sim.S, f));
  Bus.on('fest:end', (f, res) => { if (res && GESPRENGT[res.grund]) nachholen(Sim.S, f); });
  MISSIONS.almfest = {
    id: 'almfest', campaign: 'speck', title: 'Das größte Almfest', season: 'herbst', diff: 'normal', gaeste: true, tradeGoals: {},
    deadline: { get day() { return 4 + ((Sim.S && Sim.S.flags && Sim.S.flags.k2versch) || 0); }, clock: 12, label: 'Kirchweih', text: 'Der Kirchweihsonntag ist vorüber, und auf der Alm ist kein Fest gefeiert worden, von dem man reden könnte. Im Tal zuckt man die Achseln: „Viel Rauch, wenig Speck.“' },
    start: {
      clock: 7.5, weather: 'clear', ration: 1, camera: CAM, ruf: 85,
      res: { taler: 240, bretter: 50, proviant: 170, bergkaese: 8, sirup: 14, mehl: 14, ei: 8, speck: 8, fleisch: 4, schmalz: 5, schnaps: 4, knoedel: 2, wildbret: 3, medizin: 0 },
      buildings: ALM.concat([SAU, BODEN]), agents: PEOPLE, cows: 10, unlocked: UNLOCK_GAUDI,
    },
    setup: S => { prep(S, Object.assign({ knechte: 14, pigs: [110, 102, 95, 74, [120]], hams: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5] }, BASE, { lvl: { wohnhuette: 2, almhaus: 2, almhuette: 1 }, annex: [['almhaus', 'kueche'], ['almhaus', 'raeucherkammer'], ['almhaus', 'brennerei']] })); S.flags.wehr = true; if (S.gaudi) S.gaudi.stufe = 2; },
    fail: [lostHerd, { test: S => kirchweihDone(S) && S.gaudi.last.score < FEST, text: 'Die Kirchweih ist gefeiert – aber ein rauschendes Fest war es nicht. Die Gäste steigen höflich ab, und im Tal redet schon morgen keiner mehr davon.' }],
    steps: [
      { id: 'ansage', chapter: 1, title: 'Die Einladung',
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'vroni', text: 'Übermorgen ist Kirchweihsonntag, Sepp. Und ich will, dass heuer das ganze Tal zu uns heraufkommt: Speck, Käse, Braten, Hollerbrand, eine große Kapelle – das größte Almfest, das es je gab!' },
          { who: 'alois', text: 'D\'Tuba is wieder g\'flickt, Vroni! Vier Mo bring i mit, und mit deine eigna Leut san ma a Kapell\'n, wia s\' as Tal no ned g\'hört hat. Setz d\'Kirchweih o, dann gilt\'s.' },
          { who: 'sepp', text: 'A rauschend\'s Fest braucht an voll\'n Tisch für alle: unsere Leut und a zwanzg Gäst ausm Tal dazua. Schau da d\'Vorschau am Tanzbod\'n o – de sagt da, was no fehlt.' },
        ],
        goals: [
          { id: 'p', type: 'fn', test: S => !!festOf('kirchweih') || Sim.stat('gaudi.feste.kirchweih') > 0, text: 'Setze am Tanzboden die Almkirchweih für übermorgen an – Festtafel, Schnaps, vier Musikanten', mark: 'building:tanzboden', hl: '[data-act="gdPlan"]' },
        ],
        outro: [{ who: 'xaver', text: 'I sag\'s im Tal weiter, Vroni – de kemman alle! Und was eich für d\'Tafel fehlt, des hab i dabei: Mehl, Proviant, a Medizin für alle Fäll.' }],
      },
      { id: 'vorrat', chapter: 2, title: 'Küche, Keller, Selch',
        intro: [
          { who: 'vroni', text: 'Auf die Festtafel kommt nur das Beste – aber höchstens gut die Hälfte von jedem Vorrat. Also brauchen wir von allem reichlich.' },
          { who: 'sepp', text: 'Speck aus da Selch, Bergkaas ausm Keller, Schnaps aus da Blas\'n, Sirup für de, de koan mög\'n – und d\'Köchin soll koch\'n, was\'s Zeug halt. Im Gasthaus sperr ma derweil zua, was aufs Fest g\'hört.' },
        ],
        goals: [
          { id: 's', type: 'res', key: 'speck', n: 14, text: 'Speck: 14 Seiten' },
          { id: 'k', type: 'res', key: 'bergkaese', n: 10, text: 'Bergkäse: 10 Laibe' },
          { id: 'n', type: 'res', key: 'schnaps', n: 8, text: 'Schnaps: 8 Flaschen' },
          { id: 'h', type: 'res', key: 'sirup', n: 12, text: 'Holundersirup: 12 Flaschen' },
          { id: 'g', type: 'fn', test: S => { const v = gerichte(S); return [v >= 8, `${Math.min(v, 8)} / 8`]; }, text: 'Gekochtes aus der Almküche: 8 Gerichte (Knödel, Braten, Kuchen …)' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'sepp', text: 'Da Keller is voll, d\'Selch hängt voll. Aber so a Duft ziagt ned bloß Gäst o, Vroni – horch amoi zum Wald umi …' }],
      },
      { id: 'woelfe', chapter: 3, title: 'Ferkelräuber',
        onStart: [toEvening(18.8), { do: 'focus', x: SAU.x + 10, z: SAU.z - 4, dist: 66 }],
        intro: [
          { who: 'sepp', text: 'Wölf! A Rudel streicht um an Saustall. An a ausg\'wachsene Sau trau\'n s\' si ned – aber d\'Fackerl und d\'Läufer hol\'n s\' da ausm Auslauf wia nix.' },
          { who: 'sepp', text: 'Sperr d\'Säu in Kob\'n, läut d\'Küah eini und biet d\'Leut auf. Drin im Stall is a jed\'s Viech sicher.' },
        ],
        timers: [{ id: 'rudel', at: 4, do: [{ do: 'spawn', kind: 'wolf', n: 3, opt: { warn: 35 } }] }],
        goals: [
          { id: 'zu', type: 'fn', test: () => stys().every(b => b.shut) || (Sim.stat('kampf.ueberfaelle') >= 1 && !Sim.S.foes.length && !Sim.kampf.pending()), text: 'Sperr die Schweine ein (Saustall anwählen → „Schweine einsperren“)', mark: 'building:saustall', hl: '[data-act="saushut"]' },
          { id: 'in', type: 'sheltered', text: 'Bring die Kühe in den Stall (Wetterglocke an der Kapelle)', mark: 'building:kapelle', hl: '[data-act="kfringin"]' },
        ].concat(wehrSteps(3, 'Vertreibe das Wolfsrudel')),
        onComplete: [{ do: 'cowsOut' }, { do: 'call', fn: () => { for (const b of stys()) Sim.sau.setShut(b.id, false); } }, { do: 'toast', text: 'Die Schweine dürfen wieder in den Auslauf.' }],
        outro: [{ who: 'sepp', text: 'Furt san s\', und koa Fackerl fehlt. De Festsau hätt\'n s\' uns fast vom Spieß g\'fress\'n, de Luader!' }],
      },
      { id: 'fieber', chapter: 4, title: 'Fieber vor dem Fest',
        onStart: [NIGHT_TO_MORNING, { do: 'trader' }, { do: 'weather', type: 'rain', dur: 150, then: 'cloudy', thenDur: 300 }],
        intro: [
          { who: 'xaver', text: 'A Sauwetter is des wieder! Und as Schlimmste: Im Tal geht as Herbstfieber um. Zwoa von deine Buam ham gestern beim Kramer g\'holfa – de schau\'n ma heit gar ned guat aus.' },
          { who: 'sepp', text: 'Wenn as Fieber umgeht, feiert koa Mensch, Vroni – da kimmt koana aufi, und mir derfat\'n gar ned aufsperr\'n. Bis morg\'n Nachmittag müass\'n alle wieder auf de Fiaß sei!' },
          { who: 'vroni', text: 'Medizin vom Xaver, üppige Rationen, und wer krank ist, bleibt im Bett. Der Regen zieht bis morgen ab – sagt der Gockel.' },
        ],
        timers: [{ id: 'fieber', at: 8, do: [{ do: 'event', ev: 'plague', warn: 18, n: 2, severe: false }] }],
        goals: [
          { id: 'm', type: 'fn', test: S => S.res.medizin >= 1 || S.agents.some(a => a.med) || (Sim.stat('ev.plague') > 0 && !Sim.events.sick().length && !Sim.events.active('plague').length),
            text: 'Kaufe Medizin beim Händler (das Fieber steckt an – lieber ein paar Fläschchen mehr)', mark: 'trader', hl: '#trade-btn' },
          { id: 'g', type: 'allWell', text: 'Pflege die Kranken gesund (Medizin und üppige Rationen helfen)' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'vroni', text: 'Alle wieder gesund – und der Himmel reißt auf. Jetzt darf nichts mehr dazwischenkommen, Sepp.' }],
      },
      { id: 'diebe', chapter: 5, title: 'Langfinger',
        onStart: [toEvening(18.6), { do: 'weather', type: 'clear', dur: 4000 }],
        intro: [
          { who: 'sepp', text: 'Sag i\'s ned? A voller Keller vor da Kirchweih – des spricht si rum. Drei Viehdiab am Saumpfad! De oan woll\'n d\'Küah, de andern an Schnaps fürs Fest.' },
          { who: 'sepp', text: 'Küah eini, Leut aufbiet\'n, vors Almhaus stell\'n. Was s\' uns heit stehl\'n, fehlt morg\'n auf da Tafel!' },
        ],
        timers: [{ id: 'diebe', at: 4, do: [{ do: 'spawn', kind: 'dieb', n: 3, opt: { warn: 32, res: 'schnaps' } }] }],
        goals: [{ id: 'in', type: 'sheltered', text: 'Bring die Kühe in den Stall (Wetterglocke an der Kapelle)', mark: 'building:kapelle', hl: '[data-act="kfringin"]' }].concat(wehrSteps(3, 'Vertreibe die Diebe')),
        onComplete: [{ do: 'cowsOut' }],
        outro: [{ who: 'sepp', text: 'So. Wölf, Fieber, Diab – jetzt hamma ois durch. Morg\'n werd g\'feiert, und wenn da Hausberg ei\'fallt!' }],
      },
      { id: 'kirchweih', chapter: 6, title: 'Kirchweih',
        onStart: [{ do: 'clock', to: 11, when: [18, 11], nextDay: true, fade: true, text: 'Kirchweihsonntag …' }, { do: 'weather', type: 'clear', dur: 4000 }],
        intro: [
          { who: 'vroni', text: 'Kirchweihsonntag! Die Glocke läutet, der Tanzboden ist gekehrt, und vom Tal herauf zieht schon der erste Rauch von den Böllern. Sepp, ich bin so aufgeregt.' },
          { who: 'sepp', text: 'Schau no amoi am Tanzbod\'n nach, ob ois stimmt: Tafel, Schnaps, Musi. Um drei werd aufbaut, um sechse geht\'s los – und dann, Madl, lass\'n ma\'s kracha.' },
        ],
        timers: [{ id: 'boeller', when: S => { const f = S.gaudi.fest; return !!f && f.art === 'kirchweih' && f.phase === 'fest' && f.h > 2.2; }, do: [{ do: 'toast', text: 'Böllerschüsse vom Hausberg! Es blitzt und kracht, dass die Kühe im Stall die Ohren anlegen – die Schützen aus dem Tal lassen die Kirchweih hochleben.', kind: 'good' }] }],
        goals: [
          { id: 'b', type: 'stat', key: 'gaudi.feste.kirchweih', n: 1, text: 'Die Almkirchweih beginnt um 18 Uhr (ist keine angesetzt: Tanzboden anwählen)', mark: 'building:tanzboden' },
          { id: 'g', type: 'stat', key: 'gaudi.gaeste', n: TALGAESTE, text: `Begrüße ${TALGAESTE} Gäste aus dem Tal` },
          { id: 'k', type: 'fn', test: () => { const v = new Set(Sim.gaudi.band()).size; return [v >= KAPELLE, `${Math.min(v, KAPELLE)} / ${KAPELLE}`]; }, text: `Große Kapelle: ${KAPELLE} verschiedene Instrumente spielen zugleich auf`, after: 'b' },
          { id: 'w', type: 'fest', art: 'kirchweih', min: FEST, text: `Feiere ein rauschendes Fest: Wertung mindestens ${FEST}`, after: 'b' },
          { id: 'r', type: 'ruf', n: RUF3, text: `Ruf ${RUF3}: Die Alm ist „Weitum berühmt“`, after: 'w' },
        ],
        // Die Festtafel hat die Vorratskammer geleert – die Gäste lassen ihre Kirchweihgaben da (damit trägt auch „Hier weiterspielen“ in den Winter)
        onComplete: [{ do: 'give', res: { proviant: 160 } }, { do: 'toast', text: 'Kirchweihgaben: Die Gäste aus dem Tal lassen Körbe voll Brot, Mehl und Dörrobst da (+160 Proviant).', kind: 'good' }],
        outro: [
          { who: 'alois', text: 'Vroni, i spui seit dreißg Jahr auf jeder Kirchweih im Tal. Aber so oane – so oane hab i no ned derlebt. D\'Tuba hat g\'woant vor Freid!' },
          { who: 'xaver', text: 'Drunt red\'n s\' von nix anderm mehr: vom Speck, vom Brat\'n, vom Hollerbrand. I kimm mit\'m Liefern nimmer nach – und i beschwer mi ned!' },
          { who: 'sepp', text: 'A Fest is schee – aber d\'Küah melkt koa Blasmusi. Hab i g\'sagt. Stimmt aa. Aber heit, Madl … heit melk i s\' mit da Ziach in da Hand.' },
          { who: 'vroni', text: 'Käse und Holunder, Speck und Gaudi. Und droben, Sepp, hinterm Hausberg, wo das Eis nie schmilzt – da soll es Weiden geben, auf die noch kein Schaf den Fuß gesetzt hat.' },
        ],
      },
    ],
    victory: { title: 'Das größte Almfest', text: 'Die Tafel hat sich gebogen, die Kapelle hat gespielt, bis die Sterne verblassten, und das halbe Tal hat auf Vronis Tanzboden getanzt. Wölfe, Fieber und Diebe sind vergessen – von dieser Kirchweih erzählt man sich noch in zwanzig Jahren.',
      outlook: 'Du hast die Kampagne <b>„Speck und Gaudi“</b> gemeistert! Weiter geht es hoch hinauf: In <b>„Schafe und Gletscher“</b> zieht Vroni mit einer Herde über den Pass. Bis dahin gehört die Alm dir.',
      stats: S => [['pop', Sim.stat('gaudi.best'), 'Punkte für die Almkirchweih'], ['speck', Sim.stat('gaudi.gaeste'), 'Gäste aus dem Tal'], ['taler', Sim.stat('earned.fest'), 'Taler Festeinnahmen'], ['bergkaese', Math.floor(Sim.gaeste.reputation()), 'Ruf der Alm']] },
  };
})();
