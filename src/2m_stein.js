// ---------------------------------------------------------------------------
// STEIN (Logik): Ware „Stein“, Steinbruch mit Steinbrechern, Steinmauer und Steintor als Ausbaustufe von Palisade und Tor,
// Ausbau eines ganzen Abschnitts oder Rings auf einen Klick. Kein DOM, kein three.js – Darstellung in 6t_stein_view.js.
//
// Grundsätze (Issue #3):
//   · Stein kostet nur NEUES: keine bestehende Baukosten- oder Stufenzeile wurde geändert (Steinbrücke und gemauerter Wachturm bleiben
//     bei Brettern und Talern). Reparaturen kosten nie Stein (RES.stein.repair = false, ausgewertet in Sim.repairCost).
//   · Der Steinbruch ist ein Kleinbau (small: true): Er zählt nicht gegen die Gebäudegrenze der Alm – und als Außenposten (remote: true)
//     darf er auch außerhalb des Einzugsgebiets am Fels stehen; er gehört dann zur nächstgelegenen Alm.
//   · Kampagnen bleiben unberührt: Stein, Steinbruch und Steinstufen gibt es, sobald „steinbruch“ freigeschaltet ist – im Endlosspiel
//     von selbst (Sim.unlockAll), in Missionen nur über unlock: ['steinbruch']. Vorher fehlen die Ware im Vorrats- und Handelsfenster
//     und die Stufe am Wandstück (BUILDINGS.x.levels[i].when).
//
// Standort und Ertrag: Gestein im Umkreis BALANCE.stein.radius um den Bruch bestimmt die Ergiebigkeit (0…1):
//   'geroell'  Geröllfeld (Terrain.scree) – ergiebig; der Bruch selbst steht am Rand, im Geröll hält kein Fundament
//   'fels'     Felsblöcke (World.rocks ab BALANCE.stein.rockMin) – mäßig
//   'lese'     nur auf der gewöhnlichen Alm: Lesesteine aus der Wiese – karg, ruht im Winter unter dem Schnee
//   'nichts'   Hochgebirge und Bergalm ohne Geröll und Fels in der Nähe: kein Bauplatz (canPlace nennt den Grund)
// Die Ergiebigkeit teilt die Brechzeit je Block; im Winter läuft der Bruch langsamer (BALANCE.stein.season).
//
// Öffentliche API  Sim.stein
//   on()                    gibt es Stein auf dieser Alm (Endlosspiel oder „steinbruch“ freigeschaltet)?
//   site(x, z)              Standort prüfen → { art, q, text, spots: [[x, z], …], rocks, share }
//   yieldOf(b)              Ertrag eines Steinbruchs → { art, q, f (mit Jahreszeit), name, text, proTag (Blöcke je Kopf und Tag, grob) }
//   stone(b)                ist das Wandstück/Tor gemauert?
//   ring(id)                alle zusammenhängenden Wandstücke und Tore (Reihenfolge: vom gewählten Stück aus nach außen)
//   section(id)             der gerade Abschnitt durch das gewählte Stück (bis zur nächsten Ecke oder Lücke)
//   plan(id, art)           art: 'stueck' | 'abschnitt' | 'ring' → { n, stein, busy, todo, cost, can, canCost, fehlt }
//   ausbau(id, art)         baut aus, soweit das Material reicht – vom gewählten Stück aus, Stück für Stück → { started, short, cost }
//   breachTime(b, n?)       Sekunden, die n Feinde (Vorgabe 1) für das Wandstück brauchen (Holz gegen Stein)
// Bus: 'stein:ausbau' (stücke, art). Statistik: produced.stein (über die Kern-Aktion deliver), stein.gemauert (fertige Steinstücke).
// Zustand: S.stein = { v: 1 } (Marke der Migration); gemauert = b.lvl >= 1 an palisade/tor, im Bau = b.up (wie jeder Ausbau des Kerns –
//   wartende Stücke eines Rings tragen ein längeres b.up, so wächst die Mauer Stück für Stück).
// ---------------------------------------------------------------------------
RES.stein = { name: 'Stein', group: 'rohstoff', repair: false,   // repair: false = wird bei Reparaturen nie fällig (Sim.repairCost)
  use: 'Baustoff für Steinmauer und Steintor. Verdirbt nicht; Reparaturen brauchen nie Stein.', from: 'Steinbruch; beim Händler zu kaufen (er nimmt keinen zurück).',
  when: S => Sim.stein.on() || S.res.stein > 0 };
RES_ORDER.push('stein');
BALANCE.buy.stein = 4;   // der Händler verkauft Stein – als Ausweg; kein Verkaufspreis: nicht verkäuflich und damit auch nichts für Diebe
BALANCE.stein = {
  radius: 18,                    // so weit um den Bruch wird Gestein gesucht und gebrochen (m)
  abstand: 24,                   // Mindestabstand zweier Steinbrüche – sie teilen sich sonst denselben Fels
  breakTime: 30, dress: 4,       // Sekunden je Block bei Ergiebigkeit 1; Behauen am Bruch
  geroell: [0.75, 1], share: 0.3,   // Geröllfeld: Ergiebigkeit von – bis; voll ab diesem Anteil Geröll im Umkreis
  fels: [0.45, 0.7], felsPer: 0.06, rockMin: 0.8,   // Felsblöcke: von – bis, Zuwachs je Meter Blockgröße; kleinere Brocken zählen nicht
  lese: 0.3,                     // Lesesteine aus der Wiese (nur gewöhnliche Alm)
  season: { winter: { bruch: 0.5, lese: 0 } },   // Jahreszeit: Faktor für Bruch (Geröll, Fels) und Lesesteine
  takt: 0.8,                     // Ring-Ausbau: so viele Sekunden später beginnt jeweils das nächste Stück
};
Leute.FRAU.steinbruch = 'Steinbrecherin';
VORBAU.steinbruch = [[-4, 3.8, -4.2, 0]];   // Felswand und Blöcke ragen hinten und seitlich über den Grundriss
BUILDINGS.steinbruch = { name: 'Steinbruch', size: [7, 6], h: 3.6, cost: { bretter: 10 }, buildTime: 10, worker: 'Steinbrecher', look: 'knecht', maxWorkers: 2,
  small: true, remote: true, cat: 'handwerk', noSnow: true,
  desc: 'Steinbrecher brechen Blöcke aus Geröll und Fels und behauen sie am Bruch. Am Geröllfeld ist er ergiebig, an Felsblöcken mäßig – auf der Wiese klauben sie nur Lesesteine. Kleinbau: braucht keinen Platz der Alm und darf auch draußen am Fels stehen.' };
BUILD_ORDER.push('steinbruch');
// Steinmauer und Steintor: Ausbaustufe von Palisade und Tor – der Gebäudetyp bleibt (Ring, Wegegitter, Missionszählung gelten weiter)
BUILDINGS.palisade.levels = (BUILDINGS.palisade.levels || []).concat([{ name: 'Steinmauer', cost: { stein: 2, bretter: 1 }, time: 6, tough: 0.15, wcover: 0.4,
  when: () => Sim.stein.on(), notes: ['Feinde suchen sich lieber eine schwächere Stelle – Holzstücke und das Tor'],
  desc: 'Gemauert aus behauenen Blöcken, mit Zinnen. Hält ein Vielfaches aus; hinter den Zinnen stehen deine Leute besser gedeckt. Wölfe und Diebe kommen nicht hinüber, Söldner suchen sich die schwächste Stelle der Mauer.' }]);
BUILDINGS.tor.levels = (BUILDINGS.tor.levels || []).concat([{ name: 'Steintor', cost: { stein: 4, bretter: 3 }, time: 10, tough: 0.18, wcover: 0.4,
  when: () => Sim.stein.on(), notes: ['Torbogen aus Stein, beschlagene Flügel'],
  desc: 'Ein Torbau aus Stein mit beschlagenen Flügeln: Deine Leute, das Vieh und der Händler gehen hindurch, Feinde müssen es erst einschlagen – und das dauert.' }]);

Sim.stein = (() => {
  const X = Sim.X, C = BALANCE.stein, K = BALANCE.kampf;
  const st = () => Sim.S;
  const on = () => { const S = st(); return !!S && (S.mode === 'endless' || (Array.isArray(S.unlocked) && S.unlocked.includes('steinbruch'))); };
  const isBar = b => { const d = b && BUILDINGS[b.type]; return !!(d && (d.wall || d.gate)); };
  const stone = b => isBar(b) && (b.lvl || 0) >= 1;

  // ------------------------------- Standort --------------------------------
  const NAMES = { geroell: 'Geröllfeld', fels: 'Felsblöcke', lese: 'Lesesteine', nichts: 'kein Gestein' };
  const cache = new Map();
  const pct = q => Math.round(q * 100) + ' %';
  function site(x, z) {
    const key = Math.round(x * 2) + '|' + Math.round(z * 2); let s = cache.get(key); if (s) return s;
    const R = C.radius, gs = [], fs = []; let hit = 0, n = 0, sum = 0, rocks = 0;
    for (let i = 1; i <= 3; i++) for (let k = 0; k < 16; k++) {
      const a = k / 16 * TAU + i * 0.2, px = x + Math.sin(a) * R * i / 3, pz = z + Math.cos(a) * R * i / 3; n++;
      if (!Terrain.inPlay(px, pz) || !(Terrain.scree(px, pz) > 0.5)) continue;
      hit++; if (!X.blocked(px, pz) && !Terrain.isWater(px, pz)) gs.push([px, pz]);
    }
    for (const r of World.rocks) {
      if (r.s < C.rockMin || !Terrain.inPlay(r.x, r.z)) continue;
      const d = dist2(r.x, r.z, x, z); if (d > R || d < 0.01) continue;
      rocks++; sum += r.s;
      const m = 0.9 + r.s * 0.5, px = r.x + (x - r.x) / d * m, pz = r.z + (z - r.z) / d * m;   // Standplatz vor dem Block, auf der Seite des Bruchs
      if (!Terrain.isWater(px, pz)) fs.push([px, pz, r.x, r.z]);
    }
    const share = hit / n, qg = gs.length >= 2 ? lerp(C.geroell[0], C.geroell[1], clamp(share / C.share, 0, 1)) : 0;
    const qf = fs.length ? clamp(C.fels[0] + C.felsPer * sum, C.fels[0], C.fels[1]) : 0;
    if (qg > 0 && qg >= qf) s = { art: 'geroell', q: qg, spots: gs, text: `Am Geröllfeld: ergiebiger Bruch (${pct(qg)})` };
    else if (qf > 0) s = { art: 'fels', q: qf, spots: fs, text: `${rocks === 1 ? 'Ein Felsblock' : rocks + ' Felsblöcke'} in der Nähe: mäßiger Ertrag (${pct(qf)})${Terrain.map.land === 'alm' ? '' : ' – am Geröllfeld wäre mehr zu holen'}` };
    else if (Terrain.map.land === 'alm') {
      const ls = []; for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + 0.3, r = 7 + (k % 3) * 4, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (Terrain.inPlay(px, pz) && !Terrain.isWater(px, pz)) ls.push([px, pz]); }
      s = { art: 'lese', q: C.lese, spots: ls, text: `Kein Fels in der Nähe: nur Lesesteine aus der Wiese (${pct(C.lese)}, ruht im Winter) – an Felsblöcken wäre mehr zu holen` };
    } else s = { art: 'nichts', q: 0, spots: [], text: `Kein Gestein in der Nähe – der Steinbruch braucht ein Geröllfeld oder Felsblöcke im Umkreis von ${R} m` };
    s.share = share; s.rocks = rocks; s.name = NAMES[s.art];
    if (cache.size > 4000) cache.clear();
    cache.set(key, s); return s;
  }
  const seasonF = art => { const S = st(), t = S.seasons && C.season[S.season]; return t ? (art === 'lese' ? t.lese : t.bruch) : 1; };
  // Ein Block braucht: Hinweg + Brechen + Rückweg + Behauen. Für die Anzeige grob gerechnet (Wege: einmal der Umkreis hin und zurück).
  function yieldOf(b) {
    const s = site(b.x, b.z), f = s.q * seasonF(s.art), S = st();
    const day = BALANCE.dayLength * clamp(((Sim.nightFrom() - Sim.nightTo() + 24) % 24) / 24, 0.3, 1);   // Arbeitszeit eines Tages in Sekunden (die Nacht vergeht schneller, gearbeitet wird am Tag)
    const trip = f > 0 ? (C.breakTime / f + C.dress) / Math.max(0.3, S.workSpeed || 1) + 2 * C.radius / BALANCE.walkSpeed : Infinity;
    return { art: s.art, q: s.q, f, name: s.name, text: s.text, proTag: f > 0 ? Math.round(day / trip) : 0 };
  }

  // Bauplatz: an Gestein gebunden (außer auf der gewöhnlichen Alm), mit Abstand zum nächsten Steinbruch
  Sim.hooks.canPlace.push((type, x, z) => {
    if (type !== 'steinbruch') return undefined;
    for (const b of st().buildings) if (b.type === 'steinbruch' && dist2(b.x, b.z, x, z) < C.abstand) return 'Zu nah am nächsten Steinbruch – beide brächen denselben Fels';
    const s = site(x, z);
    return s.art === 'nichts' ? s.text : undefined;
  });
  Sim.hooks.placeNote.push((type, x, z) => type === 'steinbruch' ? site(x, z).text : undefined);

  // ----------------------------- Steinbrecher ------------------------------
  // Wie die Holzknechte: hingehen, brechen, Block heimtragen, am Bruch behauen – dann liegt ein Stein im Vorrat.
  X.GEWITTER.steinbruch = { ruht: true };
  X.PLANNERS.steinbruch = (a, b) => {
    const d = Sim.doorOf(b), s = site(b.x, b.z), f = s.q * seasonF(s.art);
    if (!(f > 0)) return dist2(a.x, a.z, d[0], d[1]) > 2.5 ? [X.go(d[0], d[1], 'Geht zum Steinbruch')] : [X.wait(5, s.art === 'lese' ? 'Wartet aufs Frühjahr – unter dem Schnee findet sich kein Lesestein' : 'Findet kein Gestein')];
    const free = s.spots.filter(p => !X.blocked(p[0], p[1]));
    const p = free.length ? free[Math.floor(Math.random() * free.length)] : [d[0], d[1]];
    const lese = s.art === 'lese', fx = p[2] !== undefined ? p[2] : p[0] + (p[0] - b.x) * 0.1, fz = p[3] !== undefined ? p[3] : p[1] + (p[1] - b.z) * 0.1;
    return [X.go(p[0], p[1], lese ? 'Sucht Lesesteine' : 'Geht in den Bruch'),
      X.anim(lese ? 'gather' : 'chop', C.breakTime / f, lese ? 'Klaubt Lesesteine aus der Wiese' : s.art === 'fels' ? 'Spaltet einen Felsblock' : 'Bricht Stein aus dem Geröll', { fx, fz, snd: lese ? 'rustle' : 'pickel' }),
      X.act('carry', { what: 'stein' }), X.go(d[0], d[1], 'Trägt einen Block zum Bruch'),
      X.anim('work', C.dress, 'Behaut den Block', { busy: b.id, fx: b.x, fz: b.z, snd: 'meissel' }), X.act('deliver', { res: 'stein', n: 1 })];
  };

  // ------------------------- Steinmauer: Abschnitt, Ring -------------------
  const at = (x, z) => { const id = X.wallAt(x, z), b = id && Sim.getB(id); return b && isBar(b) ? b : null; };
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // Alle zusammenhängenden Wandstücke und Tore, in der Reihenfolge der Entfernung entlang der Mauer (Breitensuche)
  function ring(id) {
    const b = Sim.getB(id); if (!isBar(b)) return [];
    const out = [b], seen = new Set([b.id]), CL = X.CELL;
    for (let h = 0; h < out.length; h++) for (const [dx, dz] of DIRS) { const q = at(out[h].x + dx * CL, out[h].z + dz * CL); if (q && !seen.has(q.id)) { seen.add(q.id); out.push(q); } }
    return out;
  }
  // Der gerade Abschnitt durch das Stück: die längere der beiden Geraden (Ost–West, Nord–Süd), vom Stück aus abwechselnd nach beiden Seiten
  function section(id) {
    const b = Sim.getB(id); if (!isBar(b)) return [];
    const CL = X.CELL, run = (dx, dz) => { const l = []; for (let k = 1; k < 400; k++) { const q = at(b.x + dx * k * CL, b.z + dz * k * CL); if (!q) break; l.push(q); } return l; };
    const mix = (p, q) => { const o = [b]; for (let i = 0; i < Math.max(p.length, q.length); i++) { if (p[i]) o.push(p[i]); if (q[i]) o.push(q[i]); } return o; };
    const h = mix(run(1, 0), run(-1, 0)), v = mix(run(0, 1), run(0, -1));
    return h.length >= v.length ? h : v;
  }
  const listOf = (id, art) => art === 'ring' ? ring(id) : art === 'abschnitt' ? section(id) : [Sim.getB(id)].filter(isBar);
  const ready = q => q.prog >= 1 && !q.up && !!Sim.nextLevel(q);
  function plan(id, art) {
    const S = st(), l = listOf(id, art), todo = l.filter(ready), have = Object.assign({}, S.res), cost = {}, canCost = {}, fehlt = {}; let can = 0;
    for (const q of todo) {
      const c = Sim.nextLevel(q).cost; for (const k in c) cost[k] = (cost[k] || 0) + c[k];
      if (Object.keys(c).every(k => (have[k] || 0) >= c[k])) { can++; for (const k in c) { have[k] -= c[k]; canCost[k] = (canCost[k] || 0) + c[k]; } }
    }
    for (const k in cost) if (cost[k] > Math.floor(S.res[k] || 0)) fehlt[k] = cost[k] - Math.floor(S.res[k] || 0);
    return { n: l.length, stein: l.filter(stone).length, busy: l.filter(q => q.up > 0).length, todo: todo.length, cost, can, canCost, fehlt };
  }
  // Baut aus, soweit das Material reicht. Bezahlt wird je Stück sofort (Kern: Sim.upgrade); damit die Mauer sichtbar Stück für Stück
  // wächst, wartet jedes weitere Stück C.takt Sekunden länger (b.up) – auch hinter einem Ausbau, der an dieser Mauer schon läuft.
  function ausbau(id, art) {
    const l = listOf(id, art), res = { started: 0, short: 0, cost: {} }, ok = [];
    let wait = 0; for (const q of l) if (q.up > 0) wait = Math.max(wait, q.up - (Sim.nextLevel(q) || { time: 0 }).time + C.takt);
    for (const q of l) {
      if (!ready(q)) continue;
      const c = Sim.nextLevel(q).cost;
      if (!Sim.upgrade(q.id)) { res.short++; continue; }
      q.up += Math.max(0, wait); wait += C.takt; res.started++; ok.push(q);
      for (const k in c) res.cost[k] = (res.cost[k] || 0) + c[k];
    }
    if (ok.length) Bus.emit('stein:ausbau', ok, art || 'stueck');
    return res;
  }
  const breachTime = (b, n) => Sim.hpOf(b) / (K.wallDmg * (Sim.prop(b, 'tough') || 1)) * K.buildCd / Math.max(1, n || 1);
  // Fertig gemauert: ein Wandstück meldet sich nicht einzeln (Kern) – gemeldet wird, wenn an der ganzen Mauer nichts mehr im Bau ist
  Bus.on('building:upgraded', b => {
    if (!stone(b)) return;
    Sim.addStat('stein.gemauert', 1);
    const l = ring(b.id); if (l.some(q => q.up > 0)) return;
    const n = l.filter(stone).length;
    if (st().mode !== 'menu') Bus.emit('toast', l.length === 1 ? `${Sim.prop(b, 'name')} ist fertig gemauert.` : n === l.length ? `Die Mauer ist fertig: alle ${n} Stücke sind aus Stein.` : `Fertig gemauert: ${n} von ${l.length} Stücken der Mauer sind aus Stein.`, 'good');
  });

  // Stichpunkte der Stufe im Infofenster (29_einbauten.js)
  if (Sim.ausbau) Sim.ausbau.PERKS.wcover = n => `Zinnen: Schüsse der Feinde treffen dahinter nur zu ${pct(n)} (Palisade ${pct(K.wallCover)})`;

  // ------------------------- Spielstart und alte Stände --------------------
  Bus.on('map:build', () => cache.clear());
  // Gemauertes kostet Stein statt Taler – aber nur, wo es Stein gibt (on()): In Missionen ohne Steinbruch bleiben die alten
  // Kosten, sonst wären die Stufen dort unbezahlbar. Die Kosten sind deshalb ein Getter an der Stufe; alle Stellen lesen `.cost`.
  // Was schon steht oder im Bau ist, bleibt gültig (bezahlt wird vorab), und Reparaturen kosten nie Stein (RES.stein.repair).
  const STEINSTUFEN = [['bruecke', 0, 20], ['wachturm', 1, 24]];
  for (const [typ, i, n] of STEINSTUFEN) {
    const lv = BUILDINGS[typ] && BUILDINGS[typ].levels && BUILDINGS[typ].levels[i]; if (!lv || !lv.cost) continue;
    const alt = Object.assign({}, lv.cost), neu = Object.assign({}, lv.cost, { stein: n }); delete neu.taler;
    Object.defineProperty(lv, 'cost', { enumerable: true, configurable: true, get: () => Object.assign({}, on() ? neu : alt) });
  }
  Sim.hooks.newGame.push(S => { cache.clear(); S.stein = { v: 1 }; });
  // Stände von vor dem Stein (S.stein fehlt): Die Ware legt der Kern mit 0 an, im Endlosspiel schaltet er den Steinbruch frei. Umzurechnen
  // ist nichts – kein bestehender Bau kostet rückwirkend Stein, Reparaturen und laufende Ausbauten bleiben, wie sie waren. Mehrfach aufrufbar.
  Sim.hooks.migrate.push(S => {
    cache.clear();
    if (!S.stein || typeof S.stein !== 'object') S.stein = { v: 0 };
    if (!(S.stein.v >= 1)) S.stein.v = 1;
    if (!(S.res.stein >= 0)) S.res.stein = 0;
    if (S.mode === 'endless' && Array.isArray(S.unlocked) && !S.unlocked.includes('steinbruch')) S.unlocked.push('steinbruch');
  });

  return { on, site, yieldOf, stone, ring, section, plan, ausbau, breachTime, NAMES };
})();
