// ---------------------------------------------------------------------------
// ALMEN: Siedlungseinheiten mit Mittelpunkt, Einzugsradius und Gebäudegrenze; Brücke und zweite Alm.
//
// Jede Alm hat einen Mittelpunkt (Heimalm: das feste Almhaus, weitere Almen: eine gebaute „Almhütte“), einen
// Einzugsradius und eine Höchstzahl an Hauptgebäuden und Weiden (BALANCE.alm). Gebaut wird nur im Einzugsgebiet
// einer Alm; jenseits des Bachs erst, wenn eine Brücke steht und dort mit einer Almhütte eine zweite Alm
// gegründet ist. Waren bleiben ein gemeinsamer Vorrat (kein Transport zwischen den Almen) – aber jeder Almmittelpunkt ist
// Lagerstelle: Sennerin, Köchin und Eiersammler holen und bringen am nächstgelegenen (Sim.depot(x, z) im Kern, das eigene Bachufer
// geht vor), Bewohner ohne Bett schlafen dort. Der Händler steht am Almhaus (Sim.MARKET); gehandelt wird auch vom Fenster der Almhütte aus.
//
// Zustand (JSON in Sim.S):
//   S.almen = [{ id, name, x, z, hut, site, founded, est }]   hut = Gebäude-ID des Mittelpunkts (null = Almhütte
//             verloren, die Alm ruht), site = Standort (SITES), founded = Mittelpunkt steht fertig, est = war schon
//             einmal gegründet
//   b.alm   = ID der Alm, zu der das Gebäude gehört (jedes Gebäude, auch Brücken und feste Gebäude)
//
// Öffentliche API – Sim.almen:
//   list()            alle Almen als Ansicht { id, name, x, z, radius, site, hut, founded, home, main, mainMax,
//                     pastures, pastureMax, small, full }
//   of(x, z)          zuständige Alm (Ansicht wie oben) oder null: gleicher Standort (Bachufer) und im Einzugsradius
//   count(almId)      { main, pastures, small } – Gebäude im Bau zählen mit
//   bridged()         gibt es eine fertige, benutzbare Brücke? bridgedOver('bach' | 'wald'): … über diesen Bachlauf?
//   canFound()        kann jetzt eine weitere Alm gegründet werden (freier, erreichbarer Standort)?
//   foundHint()       '' oder der Grund, warum gerade keine Alm gegründet werden kann
//   kindOf(typ)       'haupt' | 'weide' | 'klein' | 'fest' – wie ein Gebäudetyp gegen die Grenzen zählt
//   siteOf(x, z)      Standort (Eintrag aus SITES) oder null
//                     Die Standorte hängen an der aktiven Karte: klein = 'west' | 'ost'; mittel zusätzlich 'hoch' (Hochleger über der
//                     Geländestufe, ohne Brücke gründbar); groß zusätzlich 'wald' (Waldalm jenseits des Waldbachs) und zwei Almen am Ostufer.
//   deckY(x, z)       Höhe des Brückenbelags an dieser Stelle oder null (für die Darstellung von Leuten und Vieh)
//   SITES, SMALL, NAMES, DECK, ARCH   Daten: Standorte, Liste der Kleinbauten (erweiterbar), Almnamen, Belaghöhe über Ufer, Wölbung
// Kleinbauten zählen nicht mit: BUILDINGS.x.small = true setzen (oder den Typ in Sim.almen.SMALL eintragen).
// Außenposten: BUILDINGS.x.remote = true darf auch außerhalb des Einzugsradius stehen (am eigenen Ufer bzw. jenseits einer Brücke) und
// wird der nächstgelegenen Alm zugeschlagen – gedacht für Kleinbauten, die an einen Ort gebunden sind (Steinbruch am Fels).
// Platzierung ohne Alm-Regeln prüfen (Tests, Missionsaufbau): Sim.canPlace(typ, x, z, rot, { ignoreAlm: true }).
//
// Bus-Ereignisse: 'alm:founded' (alm, zumErstenMal), 'alm:orphaned' (alm), 'alm:bridge' (offen: true/false)
// ---------------------------------------------------------------------------
BALANCE.alm = {
  main: 8, pastures: 2,    // Höchstzahl Hauptgebäude und Weiden je Alm
  radius: 60,              // Einzugsradius um den Mittelpunkt (m)
  wade: 4,                 // Aufpreis fürs Waten im Wegegitter, sobald es eine Brücke gibt (ohne Brücke: 1 wie bisher)
};
BUILDINGS.bruecke = { name: 'Brücke', size: [14, 4], h: 3.2, cost: { bretter: 10 }, buildTime: 10, open: true, small: true,
  desc: 'Ein Holzsteg über den Bergbach. Leute und Vieh kommen trockenen Fußes hinüber – und am anderen Ufer lässt sich eine zweite Alm gründen.' };
BUILDINGS.almhuette = { name: 'Almhütte', size: [8, 6], h: 5.5, cost: { bretter: 16 }, buildTime: 14, housing: 2, comfort: 90, almCenter: true,
  desc: 'Mittelpunkt einer neuen Alm: Stube für zwei Leute, Lager und Handelsplatz. In ihrem Umkreis darf wieder gebaut werden.' };
// Ausbau statt Neubau: Die Almhütte lässt sich aufstocken und nimmt wie das Almhaus Betriebe als Einbau auf
Object.assign(BUILDINGS.almhuette, { annexSlots: 1, levels: [{ name: 'Ausgebaute Almhütte', cost: { bretter: 16, taler: 20 }, time: 12, housing: 4, annexSlots: 2,
  desc: 'Mittelpunkt dieser Alm: Stuben für mehr Leute, Lager und Handelsplatz. In ihrem Umkreis darf wieder gebaut werden.' }] });
for (const t of ['sennerei', 'kaesekeller']) if (BUILDINGS[t].annexOf && !BUILDINGS[t].annexOf.includes('almhuette')) BUILDINGS[t].annexOf.push('almhuette');
BUILD_ORDER.push('bruecke', 'almhuette');
BUILDINGS.almhaus.almCenter = true;
BUILDINGS.weide.pasture = true;

(() => {
  const X = Sim.X, CFG = BALANCE.alm, DECK = 0.3, ARCH = 0.4;   // Belag: so hoch über den Ufern, in der Mitte leicht gewölbt
  // Standorte: Wo Almen liegen können. „needs“ nennt, was den Standort erst erschließt.
  // Die Liste richtet sich nach der aktiven Karte (Terrain.region): klein = West- und Ostufer; größere Karten kennen zusätzlich den
  // Hochleger über der Geländestufe im Norden und (groß) den Waldboden jenseits des Waldbachs. „stream“ = Bachlauf, den die Brücke
  // überspannen muss; „alm“ = fester Name der Alm an diesem Standort; Terrain.spots[id] nennt die Almböden (Lichtungen) dazu.
  const SITES = [];
  function buildSites() {
    const big = Terrain.map.size !== 'klein', has = id => (x, z) => Terrain.region(x, z) === id;
    SITES.length = 0;
    if (big && Terrain.streams.length > 1) SITES.push({ id: 'wald', name: 'Waldboden', has: has('wald'), almen: 1, needs: 'bruecke', stream: 'wald', alm: 'Waldalm' });
    if (big && Terrain.terrace !== null) SITES.push({ id: 'hoch', name: 'Hochleger', has: has('hoch'), almen: 1, alm: 'Hochleger' });
    SITES.push({ id: 'west', name: 'Westufer', has: has('west'), almen: 1 },
      { id: 'ost', name: 'Ostufer', has: has('ost'), almen: (Terrain.spots.ost || [0]).length, needs: 'bruecke', stream: 'bach' });
  }
  buildSites();
  const SMALL = ['bruecke', 'feuerstelle', 'wetterhahn', 'palisade'];   // Kleinbauten anderer Module, falls dort das Kennzeichen fehlt
  const NAMES_ALM = ['Bachalm', 'Hochleger', 'Sonnalm', 'Niederleger', 'Hinteralm', 'Steinalm', 'Waldalm'];
  const def = t => BUILDINGS[t] || {};
  const kindOf = t => { const d = def(t); return d.fixed || d.almCenter ? 'fest' : d.pasture ? 'weide' : d.small || SMALL.includes(t) ? 'klein' : 'haupt'; };
  const siteOf = (x, z) => SITES.find(s => s.has(x, z)) || null;
  const no = why => ({ ok: false, why });

  // ------------------------------ Zugehörigkeit ----------------------------
  function nameFor(S, b) {
    const used = S.almen.map(a => a.name);
    if (def(b.type).fixed && !used.includes('Heimalm')) return 'Heimalm';
    // Standorte mit festem Namen (Hochleger, Waldalm) behalten ihn; die übrigen Almen bekommen keinen dieser Namen
    const site = siteOf(b.x, b.z);
    if (site && site.alm && !used.includes(site.alm)) return site.alm;
    return X.freshName(NAMES_ALM, used.concat(SITES.filter(q => q.alm).map(q => q.alm)));
  }
  // Mittelpunkt b bekommt seine Alm (eine ruhende Alm am selben Standort lebt dabei wieder auf)
  function adopt(S, b, live) {
    const site = siteOf(b.x, b.z), sid = site ? site.id : null;
    let a = S.almen.find(q => !q.hut && q.site === sid);
    if (a) { a.hut = b.id; a.x = b.x; a.z = b.z; }
    else { a = { id: 'alm' + b.id, name: nameFor(S, b), x: b.x, z: b.z, hut: b.id, site: sid, founded: false, est: false }; S.almen.push(a); }
    a.founded = !live && b.prog >= 1; if (a.founded) a.est = true;
    b.alm = a.id;
    return a;
  }
  // Zuständige Alm für eine Stelle: gleicher Standort, im Radius, Mittelpunkt vorhanden
  function ofRaw(S, x, z) {
    const site = siteOf(x, z); let best = null, bd = CFG.radius;
    if (site) for (const a of S.almen) { if (!a.hut || a.site !== site.id) continue; const d = dist2(a.x, a.z, x, z); if (d <= bd) { bd = d; best = a; } }
    return best;
  }
  // Nächstgelegener Mittelpunkt (für kostenlos gesetzte Gebäude und alte Spielstände), bevorzugt am selben Ufer
  function nearest(S, x, z) {
    const site = siteOf(x, z); let best = null, bd = 1e9;
    for (const a of S.almen) { const d = dist2(a.x, a.z, x, z) + (site && a.site === site.id ? 0 : 1e4); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  // Bringt S.almen und b.alm in Ordnung – beliebig oft aufrufbar (Spielstart, Laden, jedes neue oder entfernte Gebäude)
  function sync(S) {
    if (!S.almen) S.almen = [];
    for (const b of S.buildings) if (def(b.type).almCenter && !S.almen.some(a => a.hut === b.id)) adopt(S, b, false);
    for (const a of S.almen) if (a.hut && !S.buildings.some(b => b.id === a.hut)) { a.hut = null; a.founded = false; }
    for (const b of S.buildings) {
      if (S.almen.some(a => a.id === b.alm)) continue;
      const a = ofRaw(S, b.x, b.z) || nearest(S, b.x, b.z);
      b.alm = a ? a.id : null;
    }
    S.almen = S.almen.filter(a => a.hut || S.buildings.some(b => b.alm === a.id));
  }
  function count(id) {
    const n = { main: 0, pastures: 0, small: 0 };
    for (const b of Sim.S.buildings) { if (b.alm !== id || b.host) continue; const k = kindOf(b.type);   /* Einbauten (b.host) zählen nicht */ if (k === 'haupt') n.main++; else if (k === 'weide') n.pastures++; else if (k === 'klein') n.small++; }
    return n;
  }
  function view(a) {
    const n = count(a.id), hut = a.hut && Sim.getB(a.hut);
    return { id: a.id, name: a.name, x: a.x, z: a.z, radius: CFG.radius, site: a.site, hut: a.hut, founded: a.founded, home: !!(hut && def(hut.type).fixed),
      main: n.main, mainMax: CFG.main, pastures: n.pastures, pastureMax: CFG.pastures, small: n.small, full: n.main >= CFG.main };
  }
  const list = () => (Sim.S.almen || []).map(view);
  const of = (x, z) => { const a = Sim.S.almen && ofRaw(Sim.S, x, z); return a ? view(a) : null; };
  const bridged = () => Sim.S.buildings.some(b => b.type === 'bruecke' && Sim.usable(b));
  // Brücke über einen bestimmten Bachlauf ('bach' = Bergbach, 'wald' = Waldbach)
  const bridgedOver = id => Sim.S.buildings.some(b => b.type === 'bruecke' && Sim.usable(b) && Terrain.streamNear(b.x, b.z).id === id);
  const open = site => !site.needs || bridgedOver(site.stream || 'bach');
  const room = site => Sim.S.almen.filter(a => a.site === site.id && a.hut).length < site.almen;
  const canFound = () => SITES.some(s => open(s) && room(s));
  const foundHint = () => canFound() ? '' : SITES.some(s => room(s)) ? 'Erst eine Brücke über den Bach bauen' : 'Es gibt keinen freien Standort für eine weitere Alm';

  // --------------------------------- Brücke --------------------------------
  // Liegt entlang ihrer lokalen x-Achse: beide Enden trocken auf verschiedenen Ufern, dazwischen der Bach.
  function bridgeCheck(x, z, rot, r) {
    const L = BUILDINGS.bruecke.size[0], stream = Terrain.streamNear(x, z), off = p => p[0] - stream.x(p[1]);
    // 0 = spannt den Bach sauber, sonst der Grund
    const span = rt => {
      const fake = { type: 'bruecke', x, z, rot: rt }, P = lx => Sim.localToWorld(fake, lx, 0), A = P(-L / 2), B = P(L / 2);
      let wet = false;
      for (let i = 0; i <= 28 && !wet; i++) { const p = P(lerp(-L / 2, L / 2, i / 28)); wet = Terrain.isWater(p[0], p[1]); }
      if (!wet) return 'Die Brücke muss den Bach überspannen';
      if (off(A) * off(B) > 0) return 'Die Brücke muss von Ufer zu Ufer reichen';
      for (const lx of [-L / 2, -L / 2 + 1.5, L / 2 - 1.5, L / 2]) if (Math.abs(off(P(lx))) < 3.2) return 'Beide Enden müssen am Ufer aufliegen – mittiger über den Bach';
      return 0;
    };
    const A = Sim.localToWorld({ x, z, rot }, -L / 2, 0), B = Sim.localToWorld({ x, z, rot }, L / 2, 0);
    for (const p of [A, B]) if (!Terrain.inPlay(p[0], p[1]) || Math.hypot(p[0], p[1]) > Terrain.PLAY_R - 4) return no('Zu weit draußen');
    const bad = span(rot);
    if (bad) return no(span(rot + 1) === 0 ? 'Die Brücke liegt längs zum Bach – drehen (R)' : bad);
    if (Terrain.slope(A[0], A[1]) > 0.55 || Terrain.slope(B[0], B[1]) > 0.55) return no('Ufer zu steil');
    if (Math.abs(Terrain.h(A[0], A[1]) - Terrain.h(B[0], B[1])) > 2.5) return no('Ufer zu ungleich hoch');
    for (const b of Sim.S.buildings) {
      const o = Sim.rectOf(b.type, b.x, b.z, b.rot), m = 1.2;
      if (r.x0 < o.x1 + m && r.x1 > o.x0 - m && r.z0 < o.z1 + m && r.z1 > o.z0 - m) return no('Zu nah an einem Gebäude');
      const d = Sim.doorOf(b);
      if (d[0] > r.x0 - 1 && d[0] < r.x1 + 1 && d[1] > r.z0 - 1 && d[1] < r.z1 + 1) return no('Versperrt einen Eingang');
    }
    for (const b of World.bushes) if (b.x > r.x0 - 1 && b.x < r.x1 + 1 && b.z > r.z0 - 1 && b.z < r.z1 + 1) return no('Hier wächst Holunder');
    return { ok: true, why: '' };
  }

  // Fertige Brücken (Zwischenspeicher für Wege und Darstellung) und der Aufpreis fürs Waten im Wegegitter
  let spans = [], sig = -1, baseWater = null;
  function bridgeSig(S) {
    let h = 7;
    for (const b of S.buildings) if (b.type === 'bruecke' && b.prog >= 1) h = (h * 31 + b.id * 8 + b.rot * 2 + (Sim.usable(b) ? 1 : 0) + Math.round(b.x * 3 + b.z * 7)) | 0;
    return h;
  }
  function ensureWater(S) {
    const s = bridgeSig(S); if (s === sig) return;
    sig = s;
    const W = X.navWater, L = BUILDINGS.bruecke.size[0], D = BUILDINGS.bruecke.size[1];
    if (!baseWater) { baseWater = new Uint8Array(W.length); for (let c = 0; c < W.length; c++) baseWater[c] = Terrain.isWater(X.cellX(c), X.cellZ(c)) ? 1 : 0; }
    spans = [];
    for (const b of S.buildings) {
      if (b.type !== 'bruecke' || b.prog < 1) continue;
      const a = b.rot * Math.PI / 2, A = Sim.localToWorld(b, -L / 2, 0), B = Sim.localToWorld(b, L / 2, 0);
      spans.push({ x: b.x, z: b.z, c: Math.cos(a), s: Math.sin(a), ya: Terrain.h(A[0], A[1]) + DECK, yb: Terrain.h(B[0], B[1]) + DECK, ok: Sim.usable(b) });
    }
    const any = spans.some(p => p.ok);
    const before = W.slice();
    for (let c = 0; c < W.length; c++) W[c] = baseWater[c] ? (any ? CFG.wade : 1) : 0;
    // unter dem Belag ist der Weg trocken
    for (const p of spans) {
      if (!p.ok) continue;
      const R = L / 2 + 2;
      for (let z = p.z - R; z <= p.z + R; z += X.CELL) for (let x = p.x - R; x <= p.x + R; x += X.CELL) {
        const c = X.cellOf(x, z); if (c < 0) continue;
        const dx = X.cellX(c) - p.x, dz = X.cellZ(c) - p.z, lx = dx * p.c - dz * p.s, lz = dx * p.s + dz * p.c;
        if (Math.abs(lx) <= L / 2 + 0.5 && Math.abs(lz) <= D / 2 + 0.3) W[c] = 0;
      }
    }
    // Wege nur dann neu suchen, wenn sich am Wasser wirklich etwas geändert hat (sonst bleibt ein geladener Stand unverändert)
    let changed = false; for (let c = 0; c < W.length; c++) if (W[c] !== before[c]) { changed = true; break; }
    if (changed) for (const a of S.agents) if (a.plan.length && a.plan[0].k === 'go') a.plan[0].path = null;
  }
  function deckY(x, z) {
    if (!spans.length) return null;
    const L = BUILDINGS.bruecke.size[0], D = BUILDINGS.bruecke.size[1];
    for (const p of spans) {
      const dx = x - p.x, dz = z - p.z, lx = dx * p.c - dz * p.s, lz = dx * p.s + dz * p.c;
      if (Math.abs(lx) <= L / 2 && Math.abs(lz) <= D / 2 - 0.3) return Math.max(lerp(p.ya, p.yb, (lx + L / 2) / L) + ARCH * (1 - 4 * lx * lx / (L * L)), Terrain.h(x, z));
    }
    return null;
  }

  // ----------------------------- Platzierungsregeln ------------------------
  function fullHint(S, a) {
    const other = S.almen.find(o => o !== a && o.hut && o.founded && count(o.id).main < CFG.main);
    if (other) return `auf der ${other.name} ist noch Platz`;
    const free = SITES.find(s => !s.needs && room(s));
    if (free) return `gründe mit einer Almhütte eine weitere Alm (${free.name})`;
    if (canFound()) return 'gründe jenseits der Brücke mit einer Almhütte eine zweite Alm';
    if (SITES.some(s => room(s))) return 'baue eine Brücke und gründe drüben eine zweite Alm';
    return 'reiß zuerst etwas ab';
  }
  Sim.hooks.canPlace.push((type, x, z, rot, r, opt) => {
    if (type === 'bruecke') return bridgeCheck(x, z, rot, r);
    const S = Sim.S;
    if ((opt && opt.ignoreAlm) || !S.almen || !S.almen.length) return undefined;
    const site = siteOf(x, z); if (!site) return undefined;
    if (!open(site)) return no(site.stream === 'wald' ? 'Jenseits des Waldbachs – erst eine Brücke bauen' : 'Jenseits des Bachs – erst eine Brücke bauen');
    const here = S.almen.filter(a => a.site === site.id);
    if (def(type).almCenter) {
      const a = here.find(q => q.hut);
      if (a && !room(site)) return no(`Hier liegt schon die ${a.name} – eine neue Alm braucht einen eigenen Standort${SITES.some(s => s !== site && room(s)) ? ' jenseits des Bachs' : ''}`);
      const near = here.find(q => q.hut && dist2(q.x, q.z, x, z) < CFG.radius);   // mehrere Almen an einem Standort (große Karte): mit Abstand
      if (near) return no(`Zu nah an der ${near.name} – eine weitere Alm braucht ihren eigenen Boden`);
      return undefined;
    }
    const a = ofRaw(S, x, z);
    if (!a) {
      if (def(type).remote) return undefined;   // Außenposten (Steinbruch am Fels): darf außerhalb des Einzugsgebiets stehen, gehört zur nächsten Alm
      const lost = here.find(q => !q.hut), act = here.find(q => q.hut);
      if (act) return no(`Zu weit weg – außerhalb der ${act.name}`);
      if (lost) return no(`Die ${lost.name} hat keine Almhütte mehr – zuerst wieder eine bauen`);
      return no('Hier gibt es noch keine Alm – zuerst eine Almhütte bauen');
    }
    if (!a.founded) return no('Die Almhütte ist noch im Bau');
    const k = kindOf(type), n = count(a.id);
    if (k === 'haupt' && n.main >= CFG.main) return no(`${a.name} ist voll (${n.main} von ${CFG.main} Hauptgebäuden) – ${fullHint(S, a)}`);
    if (k === 'weide' && n.pastures >= CFG.pastures) return no(`${a.name} hat schon ${n.pastures} Weiden – mehr trägt eine Alm nicht`);
    return undefined;
  });

  // ------------------------------- Ereignisse ------------------------------
  const quiet = S => S.mode === 'menu' || !(S.t > 0);   // Titelbild und Missionsaufbau: keine Meldungen
  Bus.on('building:add', b => {
    const S = Sim.S; if (!S || !S.buildings.includes(b)) return;
    if (!S.almen) S.almen = [];
    if (def(b.type).almCenter && !S.almen.some(a => a.hut === b.id)) adopt(S, b, true);
    sync(S);
  });
  Bus.on('building:done', b => {
    const S = Sim.S; if (!S || !S.almen) return;
    if (def(b.type).almCenter) {
      const a = S.almen.find(q => q.hut === b.id); if (!a || a.founded) return;
      const first = !a.est; a.founded = a.est = true;
      Bus.emit('alm:founded', a, first);
      if (!quiet(S) && !def(b.type).fixed) Bus.emit('toast', first ? `Die ${a.name} ist gegründet! In ihrem Umkreis darfst du wieder bauen – ${CFG.main} Hauptgebäude und ${CFG.pastures} Weiden.` : `Die ${a.name} hat wieder eine Almhütte.`, 'good');
    } else if (b.type === 'bruecke') {
      ensureWater(S); Bus.emit('alm:bridge', true);
      if (!quiet(S) && canFound()) Bus.emit('toast', 'Die Brücke steht! Am anderen Ufer kannst du jetzt mit einer Almhütte eine zweite Alm gründen.', 'good');
    }
  });
  Bus.on('building:remove', b => {
    const S = Sim.S; if (!S || !S.almen) return;
    const a = def(b.type).almCenter && S.almen.find(q => q.hut === b.id);
    sync(S);
    if (a && S.almen.includes(a)) { Bus.emit('alm:orphaned', a); if (!quiet(S)) Bus.emit('toast', `Die ${a.name} hat keine Almhütte mehr. Ihre Gebäude bleiben – Neues gibt es dort erst wieder mit einer Almhütte.`, 'warn'); }
    if (b.type === 'bruecke') {
      ensureWater(S);
      if (!bridged()) { Bus.emit('alm:bridge', false); if (!quiet(S) && S.buildings.some(q => SITES.some(s => s.needs && s.has(q.x, q.z)))) Bus.emit('toast', 'Ohne Brücke lässt sich jenseits des Bachs nichts Neues bauen.', 'warn'); }
    }
  });
  // Kartenwechsel: Standorte und Wasserzellen gehören zur Karte
  Bus.on('map:build', () => { buildSites(); baseWater = null; spans = []; sig = -1; });
  Sim.hooks.newGame.push(S => { sync(S); sig = -1; ensureWater(S); });
  Sim.hooks.migrate.push(S => {
    sync(S); sig = -1; ensureWater(S);
    if (S.mode === 'endless' && Array.isArray(S.unlocked)) for (const t of ['bruecke', 'almhuette']) if (!S.unlocked.includes(t)) S.unlocked.push(t);
  });
  // Brücken können auch beschädigt, repariert oder mit einem zurückgenommenen Spielstand verschwunden sein
  Sim.hooks.update.push((dt, S) => ensureWater(S));

  Sim.almen = { list, of, count, bridged, bridgedOver, canFound, foundHint, kindOf, siteOf, deckY, SITES, SMALL, NAMES: NAMES_ALM, DECK, ARCH };
})();
