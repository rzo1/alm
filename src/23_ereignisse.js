// ---------------------------------------------------------------------------
// EREIGNISSE (Logik): Hochwasser, Lawine/Mure, Feuer mit Eimerkette, Krankheit,
// Viehseuche und Hunger. Kein DOM, kein three.js – der Zustand liegt in Sim.S
// (S.ev, b.fire, a.sick, c.sick …). Darstellung: 64_ereignisse_view.js.
//
// Jedes Ereignis ist ein Datensatz in DEFS: Aufbau (setup), Vorwarnung (warn +
// warnText), Beginn (start), Verlauf (step → true = vorbei) und Ende (end).
//
// Öffentliche API – Sim.events:
//   trigger(name, opt)   löst ein Ereignis aus; name: 'flood' | 'avalanche' | 'rockfall' | 'fire' | 'bridge' | 'plague' | 'cattlePlague' |
//                        'famine' | 'blockade'.
//                        opt.warn = Vorwarnzeit in s (0 = sofort; Vorgabe je Ereignis aus BALANCE.events), dazu je Ereignis:
//                        flood { level 0…1 } · avalanche { id | x, z, power } · fire { id, cause, strength } ·
//                        plague { n, ids, severe: false | true | 2 } · cattlePlague { n, ids, severe } · famine { spoil (Vorgabe true), stage 1…3 } ·
//                        rockfall { id | cow | x, z, power } (Steinschlag) · bridge { id, power 0…1, cause } (Sturm reißt an der Brücke) ·
//                        blockade { reason: Index in REASONS, markets } (Händler bleibt aus).
//                        Liefert das Ereignis ({ id, k, phase: 'warn'|'run', t, x, z, … }) oder null, wenn es hier nicht geht
//                        (keine Kühe; avalanche ohne id/x/z, wenn kein Gebäude unter einem Steilhang steht).
//   ignite(gebäudeId, ursache)   steckt ein Gebäude in Brand (b.fire > 0 = Stärke 0…1) → true/false
//   extinguish(gebäudeId)        löscht sofort (für Missionen)
//   active(k?) / is(k)           laufende Ereignisse (Kopien mit name/text) bzw. „läuft k gerade?“
//   burning() / sick() / sickCows() / hunger()   Abfragen für Missionsziele (hunger → { stage 0…3, t, meals })
//   care(bewohner | id)          Pflegezustand eines Kranken: { sev 0|1|2, med, left (s bis zum Tod bei jetziger Kost; Infinity = keine Gefahr),
//                                rest (s bis zur Genesung), safe (kommt bei jetziger Kost durch), text } oder null. Regel: Schwere Fälle sterben nicht
//                                nach Würfel – Medizin rettet sofort (schwere Fälle bekommen sie zuerst), durchgehend üppige Kost rettet Stufe 1,
//                                normale/karge nie; Stufe 2 („Lebensgefahr“, nur trigger('plague', { severe: 2 })) rettet nur Medizin.
//   hazard(gebäudeId)            Lawinengefahr: { risk 0…1, trees, forest 0…1 (Schutzwald) }
//   flooded(x, z, level = 1)     Wassertiefe an dieser Stelle bei Hochwasser (0 = trocken); floodLevel() = aktueller Pegel 0…1
//   shore(gebäudeId)             Uferverbau gegen Hochwasser (kostet BALANCE.events.flood.shoreCost) → b.shore = true
//   isolate(kuhId, an) / cull(kuhId) / treatCow(kuhId)   Viehseuche: absondern, notschlachten, Medizin geben
//   dispatch(bewohnerId?)        Händler bleibt aus: einen Knecht (ohne Angabe den nächsten freien) ins Tal schicken, der den Weg frei macht
//   blockade()                   die laufende Sperre ({ reason, fix, cost, left, sent, … }) oder null; REASONS = Liste der Gründe
//   busy()                       läuft oder droht gerade eine Katastrophe? (darauf nimmt das Kampfmodul Rücksicht)
//   random(an)                   zufällige Ereignisse für diesen Spielstand ab-/anschalten
// Bus-Ereignisse: event:warn (e) · event:start (e) · event:end (e) · fire:start (b, ursache) · fire:douse (b, a) ·
//   fire:out (b, 'crew'|'rain'|'burnt'|'destroyed'|'script') · avalanche:hit (e, schaden) · flood:loss (verluste) ·
//   agent:sick (a) · agent:cured (a) · agent:died (a, ursache) · agent:left (a) · agent:remove (a) ·
//   cow:sick (c) · cow:cured (c) · cow:died (c, ursache) · cow:hurt (c) · hunger:stage (stufe) · rockfall:hit (e, getroffene) ·
//   bridge:hit (b, schaden, zerstört) · trader:blocked (e) · dispatch:start (a, e) · dispatch:back (a, e)
// Neue Felder: S.ev { list, nextId, cool, chk, hunger, stage, … } · b.fire, b.soot, b.soaked, b.shore · a.sick, a.sev, a.crisis, a.med,
//   a.immune, a.duty.k = 'loeschen'|'krank'|'leave'|'wegbau' · c.sick, c.sev, c.crisis, c.iso, c.immune · Ware „medizin“.
// Statistik (Sim.stat): ev.fire, ev.fire.out, ev.flood, ev.avalanche, ev.plague, ev.cattlePlague, ev.deaths, ev.left, ev.cowsLost
// Zufällig treten Ereignisse nur im Endlosspiel auf (Schonfrist, nie zwei Katastrophen zugleich, nicht während eines Überfalls)
// – siehe BALANCE.events. Die Jahreszeit prägt die Gefahren (BALANCE.events.season): Schneeschmelze und Lawinen im Frühling,
// Gewitterbrände im Sommer, Lawinen statt Muren im Winter.
// ---------------------------------------------------------------------------
RES.medizin = { name: 'Medizin' }; RES_ORDER.push('medizin');
BALANCE.buy.medizin = 12;
BALANCE.events = {
  grace: 900,              // Schonfrist im Endlosspiel (s), bevor überhaupt etwas passiert
  gap: [540, 1080],       // Ruhe nach einer Katastrophe (s, von–bis)
  check: 15,               // so oft (s) wird gewürfelt
  // Wahrscheinlichkeiten: je Gewitter (flood, lightning), je windiger Minute (sparks), je Spieltag (avalanche, cattle), je Händlerbesuch (plague)
  // (Markttag); dazu je Frühlingstag (melt = Schneeschmelze), je Spieltag (rockfall), je Gewitter (gale = Sturm an der Brücke), je Markttag (blockade)
  chance: { flood: 0.4, lightning: 0.35, sparks: 0.3, avalanche: 0.3, cattle: 0.12, plague: 0.15, melt: 0.3, rockfall: 0.35, gale: 0.3, blockade: 0.12 },
  // Die Jahreszeit prägt die Gefahren: Faktor auf die Chancen (fehlt = 1)
  season: {
    fruehling: { flood: 1.5, melt: 1, lightning: 0.6, sparks: 0.8, avalanche: 1.4, rockfall: 1.5 },
    sommer:    { flood: 1, melt: 0, lightning: 1.5, sparks: 1.5, avalanche: 0.8, rockfall: 1 },
    herbst:    { flood: 1, melt: 0, lightning: 0.6, sparks: 1, avalanche: 1, rockfall: 1 },
    winter:    { flood: 0, melt: 0, lightning: 0, sparks: 0.6, avalanche: 1.5, rockfall: 0.5, gale: 1.3 },
  },
  snow: ['winter', 'fruehling'],   // in diesen Jahreszeiten geht statt der Mure eine Lawine ab
  afterRaid: 240,          // Ruhe nach einem Überfall (s), bevor wieder eine Katastrophe kommen kann
  rockfall: { warn: 6, risk: 0.2, run: 30, speed: 14, settle: 3, radius: 5, dmg: 0.22, hurt: 35, cow: 0.5, gapK: 0.35 },
  bridge: { warn: 15, gale: [0.45, 0.75], flood: 0.6, wind: 1.8, gapK: 0.5 },
  blockade: { markets: 3, away: 200, fromMarket: 3, pause: 3 },   // Sperre in Markttagen; Arbeit im Tal (s); frühestens ab dem n-ten Markttag; Markttage Pause danach
  flood: { warn: 40, rise: 14, hold: 34, fall: 22, reach: 16, height: 1.9, slope: 0.06, dmg: 0.011, depth: 0.8, shoreK: 0.25, shoreCost: { bretter: 4 }, loss: 0.3 },
  avalanche: { warn: 28, scan: 90, steep: 0.45, near: 10, far: 35, width: 7, forest: 6, forestK: 1, dmg: 0.7, radius: 8, speed: 9, settle: 6 },
  fire: { start: 0.3, grow: 0.012, burn: 0.0125, rainK: 1.5, spread: 0.03, spreadDist: 9, spreadMin: 0.45, soak: 45,
          bucket: 0.12, crew: 5, callRange: 55, windMin: 1.4, sparkDist: 14, strikeDist: 7 },
  plague: { warn: 30, dur: 240, medK: 4, hungerK: 0.3, rationK: [0.8, 1, 1.3], house: 0.03, close: 0.02, near: 5, contagious: 150,
            // Schwere Fälle sterben nicht mehr nach Würfel, sondern nach Pflege: Die „Krise“ (a.crisis) läuft je Sekunde um crisisK[Ration] weiter
            // (Hunger zählt wie karge Kost), bei crisisEnd ist es vorbei. Medizin beendet sie sofort; sonst muss das Fieber vorher abklingen.
            // Folge: normale/karge Kost reicht für einen schweren Fall nie, durchgehend üppige immer. Stufe 2 („Lebensgefahr“, nur per Auslöser
            // trigger('plague', { severe: 2 })) läuft auch bei üppiger Kost mit vollem Tempo – da hilft nur noch Medizin.
            severe: 0.2, crisisWarn: 40, crisisEnd: 130, crisisK: [1.3, 1, 0.5], immune: 900 },
  cattle: { warn: 20, dur: 300, spread: 0.012, severe: 0.25, crisisWarn: 60, crisisEnd: 170, meat: 4, immune: 900 },
  hunger: { warnMeals: 4, work: [1, 0.6, 0.45, 0.35], leaveWarn: 60, leaveAt: 240, leaveEvery: 120, sickAt: 540, sickEvery: 90, recover: 2 },
};

(() => {
  const X = Sim.X, E = BALANCE.events, WIND = [0.93, 0.36];   // Windrichtung wie bei Rauch und Regen
  const toast = (t, k) => Bus.emit('toast', t, k);
  const find = k => Sim.S.ev.list.find(e => e.k === k);
  const bname = b => BUILDINGS[b.type].name;
  const core = a => a.base === 'vroni' || a.base === 'sepp';   // Vroni und Sepp gehen nie fort und sterben nie
  const burns = b => !b.host && !BUILDINGS[b.type].open && !BUILDINGS[b.type].fireproof && b.type !== 'feuerstelle';
  const gap = () => E.gap[0] + Math.random() * (E.gap[1] - E.gap[0]);
  const rectDist = (b, x, z) => { const r = Sim.rectOf(b.type, b.x, b.z, b.rot); return Math.hypot(Math.max(0, r.x0 - x, x - r.x1), Math.max(0, r.z0 - z, z - r.z1)); };
  const rectGap = (a, b) => { const p = Sim.rectOf(a.type, a.x, a.z, a.rot), q = Sim.rectOf(b.type, b.x, b.z, b.rot); return Math.hypot(Math.max(0, p.x0 - q.x1, q.x0 - p.x1), Math.max(0, p.z0 - q.z1, q.z0 - p.z1)); };
  const list = (arr, max = 3) => arr.length <= max ? arr.join(', ') : arr.slice(0, max).join(', ') + ` und ${arr.length - max} weitere`;

  function removeAgent(a) {
    const S = Sim.S, i = S.agents.indexOf(a); if (i < 0) return;
    X.endDuty(a, 'fort'); X.freeAgent(a); S.agents.splice(i, 1); Bus.emit('agent:remove', a);
  }

  // ------------------------------ Lebenszyklus -----------------------------
  function begin(k, opt = {}) {
    const S = Sim.S, D = DEFS[k], e = { id: S.ev.nextId++, k, phase: 'warn', t: 0, age: 0, acc: 0, x: 0, z: 0 };
    if (D.setup && D.setup(e, opt, S) === false) return null;
    e.t = opt.warn !== undefined ? opt.warn : (D.warn ? D.warn() : 0);
    S.ev.list.push(e); Sim.addStat('ev.' + k, 1);
    if (e.t > 0) { if (D.warnText) toast(D.warnText(e, S), 'warn'); Bus.emit('event:warn', e); } else launch(e);
    return e;
  }
  function launch(e) { const D = DEFS[e.k]; e.phase = 'run'; e.age = 0; e.t = 0; e.acc = 0; if (D.start) D.start(e, Sim.S); Bus.emit('event:start', e); }
  function finish(e) {
    const S = Sim.S, D = DEFS[e.k], i = S.ev.list.indexOf(e); if (i < 0) return;
    S.ev.list.splice(i, 1); if (D.end) D.end(e, S);
    if (D.major) S.ev.cool = Math.max(S.ev.cool, gap() * (D.gapK ? D.gapK() : 1));
    Bus.emit('event:end', e);
  }
  const busy = () => Sim.S.ev.list.some(e => DEFS[e.k].major || (e.k === 'famine' && e.phase === 'run'));
  const raid = () => !!(Sim.kampf && (Sim.kampf.threat() || Sim.kampf.pending()));   // Überfall läuft oder ist angekündigt
  const sf = (S, k) => { const t = E.season[S.season]; return t && t[k] !== undefined ? t[k] : 1; };
  const snowy = S => E.snow.includes(S.season);

  // ------------------------------- Hochwasser ------------------------------
  // Wassertiefe an einer Stelle beim Pegel lvl (0…1): das Wasser steigt im Bachbett und breitet sich auf tiefem Ufergelände aus
  function flooded(x, z, lvl = 1) {
    if (lvl <= 0 || Math.hypot(x, z) > Terrain.PLAY_R + 148 || z < Terrain.streams[0].from) return 0;   // oberhalb der Quelle (Gletschertor) gibt es kein Hochwasser
    const d = Math.abs(x - Terrain.streamX(z));
    if (d > 2.4 + lvl * E.flood.reach) return 0;
    return Math.max(0, Terrain.waterY(z) + lvl * E.flood.height - d * E.flood.slope - Terrain.h(x, z));
  }
  function floodDepth(b, lvl) {
    const r = Sim.rectOf(b.type, b.x, b.z, b.rot);
    return Math.max(flooded(b.x, b.z, lvl), flooded(r.x0, r.z0, lvl), flooded(r.x1, r.z0, lvl), flooded(r.x0, r.z1, lvl), flooded(r.x1, r.z1, lvl));
  }
  // Was das Wasser aus überfluteten Gebäuden mitnimmt
  const LOOT = { almhaus: ['proviant', 'kaese', 'sirup', 'holunder'], lager: ['proviant', 'kaese', 'bergkaese', 'sirup', 'bretter'], sennerei: ['kaese'], sudhuette: ['holunder', 'sirup'], holzfaeller: ['bretter'], saegewerk: ['bretter'] };
  function floodLoss(e, S) {
    const lost = {}, add = (k, n) => { if (n > 0) lost[k] = (lost[k] || 0) + n; };
    for (const b of S.buildings) {
      if (b.prog < 1 || !(floodDepth(b, e.lvl) > 0)) continue;
      const k = E.flood.loss * (b.shore ? E.flood.shoreK : 1);
      for (const r of LOOT[b.type] || []) { const n = Math.floor((S.res[r] || 0) * k); if (n > 0) { S.res[r] -= n; add(r, n); } }
      if (b.slots && b.slots.length) { const n = Math.ceil(b.slots.length * k); b.slots.splice(0, n); add('kaese', n); }
      if (b.milk >= 1) { const n = Math.min(Math.ceil(b.milk * k), Math.floor(S.res.milch)); b.milk -= n; S.res.milch -= n; add('milch', n); }
    }
    const keys = Object.keys(lost); if (!keys.length) return;
    toast('Das Wasser hat Vorräte fortgerissen: ' + keys.map(r => `${lost[r]} ${RES[r].name}`).join(', ') + '.', 'warn');
    Bus.emit('flood:loss', lost);
  }

  // Brücken trifft die Flutwelle am Höchststand: eine heile wird schwer beschädigt, eine angeschlagene weggerissen
  function hitBridge(b, dmg, cause) {
    const S = Sim.S, id = b.id; Sim.damage(id, dmg, cause);
    const gone = !Sim.getB(id), what = cause === 'flood' ? 'Das Hochwasser' : 'Der Sturm';
    toast(gone ? `${what} hat die Brücke fortgerissen! Was am anderen Ufer steht, bleibt – Neues gibt es dort erst wieder mit einer Brücke.`
      : Sim.usable(b) ? `${what} hat die Brücke beschädigt – bessere sie aus, bevor das nächste Unwetter kommt.` : `${what} hat die Brücke schwer beschädigt: Sie trägt nicht mehr. Repariere sie!`, 'warn');
    Bus.emit('bridge:hit', b, dmg, gone);
    return gone;
  }
  function floodBridges(e, S) {
    for (const b of S.buildings.slice()) if (b.type === 'bruecke' && b.prog >= 1) hitBridge(b, E.bridge.flood * e.max * (b.shore ? E.flood.shoreK : 1), 'flood');
  }

  // ------------------------------ Lawine / Mure ----------------------------
  // Sturzbahn: vom Gebäude dem steilsten Anstieg nach bergauf. Gefährdet ist, wer unterhalb eines Steilhangs steht.
  const hazCache = {}; let hazN = 0;
  Bus.on('map:build', () => { hazN = 0; for (const k in hazCache) delete hazCache[k]; });   // die Sturzbahnen gehören zum Gelände der Karte
  function slopePath(x, z) {
    const key = Math.round(x) + '|' + Math.round(z); if (hazCache[key]) return hazCache[key];
    if (++hazN > 5000) { hazN = 0; for (const k in hazCache) delete hazCache[k]; }
    const A = E.avalanche, pts = [[x, z]], h0 = Terrain.h(x, z);
    let px = x, pz = z, maxS = 0, d0 = -1, rel = 0;
    for (let d = 3; d <= A.scan; d += 3) {
      const gx = Terrain.h(px + 2, pz) - Terrain.h(px - 2, pz), gz = Terrain.h(px, pz + 2) - Terrain.h(px, pz - 2), g = Math.hypot(gx, gz);
      if (g < 0.12) break;
      px += gx / g * 3; pz += gz / g * 3; pts.push([px, pz]);
      const s = Terrain.slope(px, pz);
      if (s >= A.steep) { if (d0 < 0) d0 = d; if (d - d0 <= 36) rel = pts.length - 1; }
      maxS = Math.max(maxS, s);
    }
    const top = pts[rel], gain = Terrain.h(top[0], top[1]) - h0;
    const risk = d0 < 0 ? 0 : clamp((maxS - A.steep) / 0.4 + 0.35, 0, 1) * clamp(1 - (d0 - A.near) / A.far, 0, 1) * clamp(gain / 10, 0, 1);
    return hazCache[key] = { risk, path: pts.slice(0, rel + 1).reverse(), gain };
  }
  // Stehende Bäume in der Sturzbahn (Schutzwald). Kulissenbäume außerhalb der Spielfläche stehen immer.
  function forestOn(path) {
    const S = Sim.S, W = E.avalanche.width, out = [];
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const p of path) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    World.trees.forEach((t, i) => {
      if (t.x < x0 - W || t.x > x1 + W || t.z < z0 - W || t.z > z1 + W) return;
      if (i < World.playTreeCount && S.trees[i] !== undefined) return;
      for (let k = 1; k < path.length - 1; k++) if (dist2(t.x, t.z, path[k][0], path[k][1]) < W) { out.push(i); return; }
    });
    return out;
  }
  function hazard(id) {
    const b = Sim.getB(id); if (!b) return null;
    const h = slopePath(b.x, b.z), idx = h.risk > 0 ? forestOn(h.path) : [], trees = idx.length;   // idx: die Schutzwald-Bäume selbst (Modul Wald warnt beim Roden)
    return { risk: h.risk, trees, forest: h.risk > 0 ? shelter(trees, h.path) : 0, idx };
  }
  // Schutzwirkung 0…1: dichter Wald = E.avalanche.forest Bäume je 10 m Sturzbahn
  const shelter = (trees, path) => clamp(trees / Math.max(1, (path.length - 1) * 0.3 * E.avalanche.forest), 0, 1);
  const slideName = (S, e) => (e ? e.snow : snowy(S)) ? 'Lawine' : 'Mure';

  // --------------------------------- Feuer ---------------------------------
  function ignite(id, cause, strength) {
    const S = Sim.S, b = Sim.getB(id);
    if (!b || b.fire > 0 || !burns(b)) return false;
    b.fire = clamp(strength || E.fire.start, 0.05, 1); delete b.soaked;
    Bus.emit('fire:start', b, cause || 'unbekannt');
    toast(`Feuer! ${bname(b)} brennt${cause === 'blitz' ? ' – der Blitz hat eingeschlagen' : cause === 'funken' ? ' – Funkenflug von der Feuerstelle' : cause === 'spread' ? ' – das Feuer ist übergesprungen' : cause === 'brandstiftung' ? ' – Brandstiftung' : ''}! Die Leute holen Wasser vom Bach.`, 'warn');
    const e = find('fire'); if (e) { if (e.phase === 'warn') launch(e); } else begin('fire', { warn: 0 });
    recruit(S);
    return true;
  }
  function putOut(b, how) {
    const S = Sim.S; if (!(b.fire > 0)) return false;
    delete b.fire; b.soaked = S.t + E.fire.soak;
    for (const a of S.agents) if (a.duty && a.duty.k === 'loeschen' && a.duty.b === b.id) { a.duty = null; a.plan = []; if (a.carry === 'eimer') a.carry = null; a.status = 'Das Feuer ist aus'; }
    if (how === 'crew') { Sim.addStat('ev.fire.out', 1); toast(`Geschafft – die Eimerkette hat das Feuer gelöscht (${bname(b)}).`, 'good'); }
    else if (how === 'rain') toast(`Der Regen hat das Feuer gelöscht (${bname(b)}).`, 'good');
    else if (how === 'burnt') toast(`${bname(b)} ist ausgebrannt.`, 'warn');
    Bus.emit('fire:out', b, how);
    return true;
  }
  // Nächste begehbare Uferstelle (auf der Seite des Gebäudes)
  function bankPoint(x, z) {
    let best = null, bd = 1e9;
    const st = Terrain.streamNear(x, z);   // der nächstgelegene Bachlauf (große Karte: auch der Waldbach)
    for (let zz = Math.max(-(Terrain.PLAY_R - 2), z - 70); zz <= Math.min(Terrain.PLAY_R + 2, z + 70); zz += 2) {
      const sx = st.x(zz), px = sx + (x < sx ? -3.3 : 3.3);
      if (!Terrain.inPlay(px, zz) || X.blocked(px, zz)) continue;
      const d = dist2(x, z, px, zz); if (d < bd) { bd = d; best = [px, zz, sx]; }
    }
    return best;
  }
  function recruit(S) {
    const F = E.fire;
    for (const b of S.buildings) {
      if (!(b.fire > 0)) continue;
      let n = S.agents.filter(a => a.duty && a.duty.k === 'loeschen' && a.duty.b === b.id).length;
      if (n >= F.crew) continue;
      const cand = S.agents.filter(a => !a.duty && !a.arriving && !(a.sick > 0) && (!a.job || dist2(a.x, a.z, b.x, b.z) < F.callRange))
        .sort((p, q) => dist2(p.x, p.z, b.x, b.z) - dist2(q.x, q.z, b.x, b.z));
      for (const a of cand) {
        if (n >= F.crew) break;
        X.releaseHolds(a); a.plan = []; a.carry = null; a.asleep = false; a.duty = { k: 'loeschen', b: b.id }; n++;
      }
    }
  }
  X.DUTIES.loeschen = a => {
    const b = Sim.getB(a.duty.b);
    if (!b || !(b.fire > 0)) { a.duty = null; if (a.carry === 'eimer') a.carry = null; return null; }
    const w = bankPoint(b.x, b.z), s = BUILDINGS[b.type].size, r = Math.hypot(s[0], s[1]) / 2 + 1.3;
    const from = w || [a.x, a.z], dx = from[0] - b.x, dz = from[1] - b.z, d = Math.hypot(dx, dz) || 1;
    const fx = b.x + dx / d * r + Math.random() * 2 - 1, fz = b.z + dz / d * r + Math.random() * 2 - 1;
    if (!w) return [X.go(fx, fz, 'Eilt zum Feuer'), X.anim('chop', 3, 'Schlägt die Flammen aus', { fx: b.x, fz: b.z }), X.act('evDouse', { b: b.id, pow: 0.35 })];
    const plan = [];
    if (a.carry !== 'eimer') plan.push(X.go(w[0] + Math.random() - 0.5, w[1] + Math.random() * 3 - 1.5, 'Eimerkette: läuft zum Bach'), X.anim('gather', 1.2, 'Eimerkette: schöpft Wasser', { fx: w[2], fz: w[1] }), X.act('carry', { what: 'eimer' }));
    plan.push(X.go(fx, fz, 'Eimerkette: trägt Wasser zum Feuer'), X.anim('work', 0.7, 'Eimerkette: löscht', { fx: b.x, fz: b.z }), X.act('evDouse', { b: b.id }));
    return plan;
  };
  X.ACTIONS.evDouse = (a, st) => {
    const b = Sim.getB(st.b); a.carry = null;
    if (!b || !(b.fire > 0)) return;
    b.fire -= E.fire.bucket * (st.pow || 1); Bus.emit('fire:douse', b, a);
    if (b.fire <= 0.02) { b.fire = 0.001; putOut(b, 'crew'); }   // der letzte Eimer zählt: nicht dem Regen zuschreiben
  };
  function spread(b, S) {
    const F = E.fire, w = S.weather;
    if (b.fire < F.spreadMin) return;
    for (const o of S.buildings) {
      if (o === b || o.fire > 0 || !burns(o) || S.t < o.soaked) continue;
      const g = rectGap(b, o), dx = o.x - b.x, dz = o.z - b.z, d = Math.hypot(dx, dz) || 1;
      const range = F.spreadDist * (1 + 0.35 * w.wind * Math.max(0, (dx * WIND[0] + dz * WIND[1]) / d));
      if (g >= range) continue;
      if (Math.random() < F.spread * b.fire * (1 - g / range) * (1 - Math.min(1, w.rain * 1.3)) * (0.6 + 0.4 * w.wind)) ignite(o.id, 'spread');
    }
  }

  // ------------------------------- Krankheit -------------------------------
  function infect(a, o = {}) {
    const S = Sim.S, P = E.plague;
    if (!a || a.sick > 0 || a.arriving || (!o.force && S.t < a.immune)) return false;
    if (a.duty && a.duty.k === 'wegbau' && a.duty.st === 'work') return false;   // arbeitet gerade im Tal: Das Fieber auf der Alm erreicht ihn dort nicht
    a.sick = P.dur * (0.8 + Math.random() * 0.4); a.sickAge = 0; a.crisis = 0; a.med = false;
    a.sev = !core(a) && (o.severe !== undefined ? !!o.severe : Math.random() < P.severe * (S.fed < 0.5 ? 2 : 1)) ? (o.severe === 2 ? 2 : 1) : 0;
    const jb = a.job && Sim.getB(a.job); if (jb) a.wasJob = jb.type; else delete a.wasJob;   // die Stelle wird jetzt frei – für agent:died merken
    X.endDuty(a, 'krank');   // fremder Auftrag (Wehr, Turm, Eier …) endet sauber: das Gewehr geht zurück, Vormerkungen werden frei
    X.freeAgent(a); a.duty = { k: 'krank' }; a.plan = []; a.status = 'Fühlt sich krank';
    if (!find('plague')) begin('plague', { warn: 0, n: 0 });
    Bus.emit('agent:sick', a);
    return true;
  }
  function cure(a) {
    delete a.sick; delete a.sev; delete a.crisis; delete a.med; delete a.sickAge; delete a.wasJob; a.immune = Sim.S.t + E.plague.immune;
    if (a.duty && a.duty.k === 'krank') a.duty = null;
    a.asleep = false; a.plan = []; a.status = 'Ist wieder gesund';
    Bus.emit('agent:cured', a);
  }
  X.DUTIES.krank = a => {
    if (!(a.sick > 0)) { a.duty = null; return null; }
    const home = (a.home && Sim.getB(a.home)) || Sim.depot(a.x, a.z), d = home ? Sim.doorOf(home) : [a.x, a.z];
    if (dist2(a.x, a.z, d[0], d[1]) > 1.5) return [X.go(d[0], d[1], 'Schleppt sich krank nach Hause')];
    return [X.act('evBed'), X.wait(3, a.sev === 2 ? 'Liegt in Lebensgefahr im Bett' : a.sev ? 'Liegt schwer krank im Bett' : 'Liegt krank im Bett')];
  };
  X.ACTIONS.evBed = a => { a.asleep = true; a.anim = 'idle'; };   // wer im Bett liegt, ist im Haus (wie nachts)
  // Pflegezustand eines Kranken: Wie schnell läuft die Krise, wie lange bleibt noch, kommt er bei der jetzigen Kost durch?
  const crisisRate = (a, S) => { const k = S.fed < 0.5 ? E.plague.crisisK[0] : E.plague.crisisK[S.ration]; return a.sev === 2 ? Math.max(1, k) : k; };
  const healRate = (a, S) => (a.med ? E.plague.medK : 1) * (S.fed < 0.5 ? E.plague.hungerK : E.plague.rationK[S.ration]);
  const mmss = t => { t = Math.max(0, Math.ceil(t)); return t >= 90 ? `${Math.round(t / 60)} Minuten` : `${Math.ceil(t / 5) * 5} Sekunden`; };
  function care(a) {
    const S = Sim.S; if (!a || !(a.sick > 0)) return null;
    const rest = a.sick / healRate(a, S);   // so lange dauert das Fieber noch
    if (!a.sev) return { sev: 0, med: !!a.med, left: Infinity, rest, safe: true, text: a.med ? 'Krank – hat Medizin bekommen und erholt sich schnell.' : 'Krank – Medizin und üppige Kost bringen ihn schneller auf die Beine.' };
    const left = (E.plague.crisisEnd - (a.crisis || 0)) / crisisRate(a, S), safe = rest < left;
    const text = a.sev === 2 ? `Lebensgefahr – jetzt hilft nur noch Medizin (noch etwa ${mmss(left)})`
      : safe ? 'Schwer krank – mit durchgehend üppiger Kost kommt er durch; Medizin hilft sofort.'
      : `Schwer krank – braucht Medizin oder üppige Kost (sonst noch etwa ${mmss(left)})`;
    return { sev: a.sev, med: false, left, rest, safe, text };
  }
  function stepPlague(S) {      // einmal je Sekunde
    const P = E.plague; let n = 0;
    // Medizin gezielt: erst die schweren Fälle (der bedrohlichste zuerst), dann die leichten
    if (S.res.medizin >= 1) {
      const need = S.agents.filter(a => a.sick > 0 && !a.med).sort((p, q) => (q.sev || 0) - (p.sev || 0) || (q.sev ? (q.crisis || 0) - (p.crisis || 0) : 0));
      for (const a of need) { if (!(S.res.medizin >= 1)) break; const schwer = !!a.sev; S.res.medizin -= 1; a.med = true; a.sev = 0; toast(schwer ? `${a.name} bekommt Medizin – das Schlimmste ist überstanden.` : `${a.name} bekommt Medizin und erholt sich schneller.`, 'good'); }
    }
    for (const a of S.agents.slice()) {
      if (!(a.sick > 0)) continue;
      a.sickAge = (a.sickAge || 0) + 1;
      if (a.sev) {
        const c0 = a.crisis || 0, rate = crisisRate(a, S);
        if (c0 === 0) { const c = care(a); toast(a.sev === 2 ? `${a.name} liegt im hohen Fieber – Lebensgefahr! Jetzt hilft nur noch Medizin: Es bleiben etwa ${mmss(c.left)}.` : c.safe ? `${a.name} ist schwer krank. Mit üppiger Kost kommt ${a.name} durch – aber nur, solange sie üppig bleibt. Medizin hilft sofort.` : `${a.name} ist schwer krank! Ohne Medizin oder üppige Kost bleiben etwa ${mmss(c.left)}.`, 'warn'); }
        a.crisis = c0 + rate;
        if (c0 < P.crisisWarn && a.crisis >= P.crisisWarn) { const c = care(a); if (!c.safe) toast(`${a.name} geht es sehr schlecht! Ohne Medizin${a.sev === 2 ? '' : ' oder üppige Kost'} ist es in etwa ${mmss(c.left)} vorbei.`, 'warn'); }
        if (a.crisis >= P.crisisEnd) {
          toast(`${a.name} ist am Fieber gestorben.`, 'warn'); Sim.addStat('ev.deaths', 1); Bus.emit('agent:died', a, 'plague', a.wasJob ? { type: a.wasJob, name: Leute.beruf(a.wasJob, a) } : null); removeAgent(a); continue;
        }
      }
      a.sick -= healRate(a, S);
      if (a.sick <= 0) { cure(a); toast(`${a.name} ist wieder gesund.`, 'good'); continue; }
      n++;
      if (a.sickAge > P.contagious) continue;
      for (const q of S.agents) {
        if (q === a || q.sick > 0 || q.arriving || S.t < q.immune) continue;
        const p = (a.home && q.home === a.home ? P.house : 0) + (!a.asleep && !q.asleep && dist2(a.x, a.z, q.x, q.z) < P.near ? P.close : 0);
        if (p > 0 && Math.random() < p && infect(q)) toast(`${q.name} hat sich angesteckt und ist krank.`, 'warn');
      }
    }
    return n;
  }

  // ------------------------------- Viehseuche ------------------------------
  const getC = id => Sim.S.cows.find(c => c.id === id);
  function infectCow(c, o = {}) {
    const S = Sim.S, C = E.cattle;
    if (!c || c.sick > 0 || (!o.force && S.t < c.immune)) return false;
    c.sick = C.dur * (0.8 + Math.random() * 0.4); c.crisis = 0; c.milk = 0;
    c.sev = (o.severe !== undefined ? !!o.severe : Math.random() < C.severe) ? 1 : 0;
    if (!find('cattlePlague')) begin('cattlePlague', { warn: 0, n: 0 });
    Bus.emit('cow:sick', c);
    return true;
  }
  function cureCow(c) { delete c.sick; delete c.sev; delete c.crisis; delete c.iso; c.immune = Sim.S.t + E.cattle.immune; Bus.emit('cow:cured', c); }
  function removeCow(c, cause) {
    const S = Sim.S, i = S.cows.indexOf(c); if (i < 0) return;
    Sim.removeCow(c, cause); Sim.addStat('ev.cowsLost', 1); Bus.emit('cow:died', c, cause);
  }
  function stepCattle(S) {      // einmal je Sekunde
    const C = E.cattle; let n = 0;
    for (const c of S.cows.slice()) {
      if (!(c.sick > 0)) continue;
      c.milk = 0;
      if (c.sev) {
        c.crisis = (c.crisis || 0) + 1;
        if (c.crisis === C.crisisWarn) toast(`${c.name} ist schwer krank. Gib ihr Medizin oder sondere sie ab – sonst verendet sie und steckt die anderen an.`, 'warn');
        if (c.crisis >= C.crisisEnd) { toast(`${c.name} ist an der Seuche verendet.`, 'warn'); removeCow(c, 'plague'); continue; }
      } else {
        c.sick -= 1;
        if (c.sick <= 0) { cureCow(c); toast(`${c.name} ist wieder gesund.`, 'good'); continue; }
      }
      n++;
      if (c.iso || !c.stall) continue;
      for (const q of S.cows) if (q !== c && q.stall === c.stall && !q.iso && !(q.sick > 0) && !(S.t < q.immune) && Math.random() < C.spread && infectCow(q)) toast(`${q.name} hat sich im Stall angesteckt.`, 'warn');
    }
    return n;
  }
  function isolate(id, on) { const c = getC(id); if (!c) return false; c.iso = on === undefined ? !c.iso : !!on; if (!c.iso) delete c.iso; return true; }
  function cull(id) {
    const S = Sim.S, c = getC(id); if (!c) return false;
    S.res.proviant += E.cattle.meat; removeCow(c, 'cull');
    toast(`${c.name} wurde notgeschlachtet (+${E.cattle.meat} Proviant).`);
    return true;
  }
  function treatCow(id) {
    const S = Sim.S, c = getC(id); if (!c || !(c.sick > 0) || !(S.res.medizin >= 1)) return false;
    S.res.medizin -= 1; c.sev = 0; c.sick = Math.min(c.sick, 10);
    return true;
  }

  // --------------------------------- Hunger --------------------------------
  function meals(S) {
    const pop = S.agents.filter(a => !a.arriving).length || 1, need = pop * BALANCE.eatPerHead * BALANCE.rations[S.ration];
    let food = 0; for (const [k, v] of FOOD) food += Math.floor(S.res[k] || 0) * v;
    return food / need;
  }
  const mealText = m => { const n = Math.max(1, Math.round(m)); return n === 1 ? 'eine Mahlzeit' : n + ' Mahlzeiten'; };
  X.DUTY_END.loeschen = a => { if (a.carry === 'eimer') a.carry = null; };
  X.DUTY_END.leave = a => { if (a.carry === 'buendel') a.carry = null; };
  X.DUTY_END.wegbau = a => { if (a.carry === 'werkzeug') a.carry = null; };
  X.DUTIES.leave = a => [X.go(Terrain.pathX(20), 20, 'Verlässt hungrig die Alm'), X.act('evTrail')];
  X.ACTIONS.evTrail = a => {    // den Saumpfad hinunter ins Tal
    const pts = []; for (let z = 25; z <= X.VALLEY.z; z += 5) pts.push([Terrain.pathX(z), z]);
    const l = pts[pts.length - 1];
    a.plan = [Object.assign(X.go(l[0], l[1], 'Zieht ins Tal hinab'), { path: pts }), X.act('evGone')]; a.pi = 0;
  };
  X.ACTIONS.evGone = a => { Sim.addStat('ev.left', 1); toast(`${a.name} hat die Alm verlassen.`, 'warn'); Bus.emit('agent:left', a); removeAgent(a); };
  function stepHunger(dt, S) {
    const H = E.hunger, ev = S.ev;
    if (S.mode !== 'endless' && !ev.famineOn) return;
    const hungry = S.fed < 0.5, m = meals(S);
    let e = find('famine');
    ev.hunger = hungry ? ev.hunger + dt : Math.max(0, ev.hunger - dt * H.recover);
    const stage = !hungry ? 0 : ev.hunger >= H.sickAt ? 3 : ev.hunger >= H.leaveAt ? 2 : 1;
    if (ev.hunger > 0) S.immT = Math.max(S.immT, BALANCE.immigration);   // wo gehungert wird, zieht niemand zu
    if (hungry) {
      S.workSpeed *= H.work[stage];
      if (!e) e = begin('famine', { warn: 0 }); else if (e.phase === 'warn') launch(e);
      if (!ev.leaveSaid && stage === 1 && ev.hunger >= H.leaveAt - H.leaveWarn && S.agents.some(a => !core(a))) { ev.leaveSaid = true; toast('Mägde und Knechte schnüren schon ihre Bündel! Wenn nicht gleich Essen auf den Tisch kommt, ziehen die Ersten ins Tal.', 'warn'); }
    } else if (e && e.phase === 'run') {
      if (ev.hunger <= 0) { finish(e); e = null; }     // erst wenn sich die Leute erholt haben, ist die Not vorbei
    } else if (m < H.warnMeals) {
      if (!e) { e = begin('famine', { warn: 1e9 }); if (e) toast(`Die Vorräte gehen zur Neige – das Essen reicht nur noch für etwa ${mealText(m)}. Kauf Proviant beim Händler oder sorge für Milch und Käse!`, 'warn'); }
    } else if (e && m >= H.warnMeals + 2) { finish(e); e = null; }
    if (e) e.left = m;
    if (stage !== ev.stage) {
      const up = stage > ev.stage; ev.stage = stage; Bus.emit('hunger:stage', stage);
      if (up && stage === 2) { ev.leaveT = 0; }
      if (up && stage === 3) { ev.sickT = 0; toast('Der Hunger macht die Leute krank! Jetzt geht es ums Überleben.', 'warn'); }
      if (stage === 0) {
        ev.leaveSaid = false;
        for (const a of S.agents) if (a.duty && a.duty.k === 'leave' && a.z < 22) { a.duty = null; a.plan = []; a.carry = null; toast(`${a.name} kehrt um – es gibt wieder zu essen.`, 'good'); }
      }
    }
    if (stage >= 2) {
      ev.leaveT -= dt;
      if (ev.leaveT <= 0) {
        ev.leaveT = H.leaveEvery;
        const c = S.agents.filter(a => !core(a) && !a.arriving && !(a.duty && (a.duty.k === 'leave' || a.duty.k === 'wegbau')) && !(a.sick > 0));
        if (c.length) { const a = pick(c); X.endDuty(a, 'abwanderung'); X.freeAgent(a); a.duty = { k: 'leave' }; a.plan = []; a.asleep = false; a.carry = 'buendel'; toast(`${a.name} hat genug vom Hungern und zieht ins Tal.`, 'warn'); }
      }
    }
    if (stage >= 3) {
      ev.sickT -= dt;
      if (ev.sickT <= 0) {
        ev.sickT = H.sickEvery;
        const c = S.agents.filter(a => !a.arriving && !(a.sick > 0) && !(a.duty && a.duty.k === 'leave'));
        if (c.length) { const a = pick(c); if (infect(a, { force: true })) toast(`${a.name} ist vom Hunger geschwächt und krank geworden.`, 'warn'); }
      }
    }
  }

  // ---------------------- Händler bleibt aus / Entsendung ------------------
  // fix: Ein entsandter Knecht kann den Grund beheben (cost = Material dafür); sonst hilft nur warten (markets = Dauer in Markttagen)
  const REASONS = [
    { text: 'Der Saumpfad ist von einer Mure verschüttet', fix: true, cost: {}, job: 'Schaufelt im Tal den Saumpfad frei', w: 3 },
    { text: 'Der Steg im Tal ist weggespült', fix: true, cost: { bretter: 6 }, job: 'Zimmert im Tal einen neuen Steg', w: 2 },
    { text: 'Umgestürzte Bäume versperren den Saumpfad', fix: true, cost: {}, job: 'Sägt im Tal den Saumpfad frei', w: 2 },
    { text: 'Das Muli des Händlers lahmt', fix: false, markets: 1, w: 2 },
    { text: 'Im Tal tobt ein Unwetter', fix: false, markets: 1, w: 2 },
    { text: 'Im Tal ist Kirchweih, der Händler feiert mit', fix: false, markets: 1, w: 1 },
  ];
  const affordable = c => Object.keys(c || {}).every(k => (Sim.S.res[k] || 0) >= c[k]);
  const trailDown = () => { const pts = []; for (let z = 25; z <= X.VALLEY.z; z += 5) pts.push([Terrain.pathX(z), z]); return pts; };
  // Wer sich entsenden lässt: gesund, ohne Sonderauftrag, nicht Vroni oder Sepp
  const canSend = a => !!a && !core(a) && !a.duty && !a.arriving && !(a.sick > 0) && !(a.hp < 0.5);
  function dispatch(agentId) {
    const S = Sim.S, e = find('blockade'); if (!e || e.sent || e.cleared) return false;
    const R = REASONS[e.r]; if (!R.fix || !affordable(R.cost)) return false;
    let a = agentId ? Sim.getA(agentId) : null;
    if (!agentId) { let bd = 1e9; for (const q of S.agents) { if (!canSend(q)) continue; const d = dist2(q.x, q.z, Terrain.pathX(20), 20) + (q.job ? 500 : 0); if (d < bd) { bd = d; a = q; } } }
    if (!canSend(a)) return false;
    for (const k in R.cost) S.res[k] -= R.cost[k];
    X.freeAgent(a); a.duty = { k: 'wegbau', st: 'down' }; a.plan = []; a.asleep = false; a.carry = 'werkzeug';
    e.sent = a.id; e.wt = E.blockade.away;
    toast(`${a.name} zieht mit Schaufel und Säge ins Tal, um den Weg für den Händler frei zu machen.`, 'good');
    Bus.emit('dispatch:start', a, e);
    return true;
  }
  X.DUTIES.wegbau = a => {
    const d = a.duty;
    if (d.st === 'down') return [X.go(Terrain.pathX(20), 20, 'Zieht mit Werkzeug ins Tal'), X.act('evDown')];
    if (d.st === 'work') { const e = find('blockade'); return [X.act('evBed'), X.wait(2, e ? REASONS[e.r].job : 'Arbeitet im Tal')]; }
    const home = (a.home && Sim.getB(a.home)) || Sim.depot(0, 0), p = home ? Sim.doorOf(home) : [Terrain.pathX(20), 20];
    return [Object.assign(X.go(p[0], p[1], 'Kommt aus dem Tal zurück'), { trail: true }), X.act('evBack')];
  };
  X.ACTIONS.evDown = a => { const pts = trailDown(), l = pts[pts.length - 1]; a.plan = [Object.assign(X.go(l[0], l[1], 'Steigt ins Tal hinab'), { path: pts }), X.act('evValley')]; a.pi = 0; };
  X.ACTIONS.evValley = a => { if (a.duty && a.duty.k === 'wegbau') a.duty.st = 'work'; };
  X.ACTIONS.evBack = a => {
    const S = Sim.S, e = find('blockade');
    a.duty = null; a.carry = null; a.status = 'Ist aus dem Tal zurück';
    if (!e || e.sent !== a.id) return;
    e.cleared = 1; e.sent = null;
    const open = SEASONS[S.season].trader !== false;
    if (S.nextMarket === undefined || S.nextMarket > S.day + 1) S.nextMarket = S.day + 1;
    toast(`${a.name} ist zurück: Der Weg ist frei! ${open ? 'Morgen kommt der Händler außer der Reihe.' : 'Sobald der Schnee weg ist, kommt der Händler wieder.'}`, 'good');
    Bus.emit('dispatch:back', a, e);
  };
  // Markttag (Haken des Kerns): false = der Händler kommt nicht
  Sim.hooks.market.push(S => {
    const ev = S.ev; if (!ev) return;
    ev.mk = (ev.mk || 0) + 1;
    let e = find('blockade');
    if (!e && !ev.off && ev.mk >= E.blockade.fromMarket && ev.mk - (ev.mkLast || -99) > E.blockade.pause && Math.random() < E.chance.blockade * Sim.diff('events')) e = begin('blockade', { warn: 0 });
    if (!e || e.cleared || e.left <= 0) return;
    e.left--; e.until = S.day + 1; ev.mkLast = ev.mk;
    if (e.told) toast(`Markttag – aber der Händler bleibt weiter aus: ${REASONS[e.r].text}.`, 'warn');
    e.told = 1; Bus.emit('trader:blocked', e);
    return false;
  });

  // ------------------------------ Ereignisdaten ----------------------------
  const DEFS = {
    flood: {
      name: () => 'Hochwasser', major: true, warn: () => E.flood.warn,
      setup(e, o, S) {
        e.max = clamp(o.level || 1, 0.2, 1.5); e.lvl = 0; e.lost = false; e.hit = 0; if (o.melt) e.melt = 1;
        let best = null, bd = 0;
        for (const b of S.buildings) { const d = floodDepth(b, e.max); if (d > bd) { bd = d; best = b; } }
        const alm = S.buildings.find(b => b.type === 'almhaus'), z = best ? best.z : alm ? alm.z : 0;
        e.x = best ? best.x : Terrain.streamX(z); e.z = z; e.n = S.buildings.filter(b => floodDepth(b, e.max) > 0).length;
      },
      warnText: e => `${e.melt ? 'Schneeschmelze! Der Bach schwillt bedrohlich an' : 'Der Bach schwillt bedrohlich an'} – Hochwasser droht! ${e.n ? (e.n === 1 ? 'Ein Gebäude am Ufer ist' : e.n + ' Gebäude am Ufer sind') + ' in Gefahr (Uferverbau schützt).' : 'Am Ufer steht zum Glück nichts.'}`,
      start() { toast('Hochwasser! Der Bach tritt über die Ufer.', 'warn'); },
      text: e => e.phase === 'warn' ? `Der Bach steigt – noch ${Math.ceil(e.t)} s` : e.lvl >= e.max * 0.98 ? 'Der Bach ist über die Ufer getreten' : e.age < E.flood.rise ? 'Das Wasser steigt' : 'Das Wasser geht zurück',
      step(e, dt, S) {
        const F = E.flood, a = e.age;
        e.lvl = e.max * (a < F.rise ? a / F.rise : a < F.rise + F.hold ? 1 : Math.max(0, 1 - (a - F.rise - F.hold) / F.fall));
        e.acc += dt;
        if (e.acc >= 1) {
          e.acc -= 1;
          for (const b of S.buildings.slice()) {
            if (b.host) continue;
            const d = floodDepth(b, e.lvl); if (d <= 0) continue;
            if (!b.evWet) { b.evWet = 1; e.hit++; }
            if (b.type !== 'bruecke') Sim.damage(b.id, F.dmg * clamp(d / F.depth, 0.25, 1) * (b.shore ? F.shoreK : 1) * (BUILDINGS[b.type].open ? 0.4 : 1), 'flood');
          }
          if (!e.lost && e.lvl >= e.max * 0.98) { e.lost = true; floodLoss(e, S); floodBridges(e, S); }
        }
        return a >= F.rise + F.hold + F.fall;
      },
      end(e, S) {
        for (const b of S.buildings) delete b.evWet;
        toast(e.hit ? `Das Hochwasser geht zurück. ${e.hit === 1 ? 'Ein Gebäude wurde' : e.hit + ' Gebäude wurden'} beschädigt – sieh nach und repariere.` : 'Das Hochwasser geht zurück – nichts passiert.', e.hit ? undefined : 'good');
      },
    },
    avalanche: {
      name: (e, S) => slideName(S, e), major: true, warn: () => E.avalanche.warn,
      setup(e, o, S) {
        let b = o.id ? Sim.getB(o.id) : null, x = o.x, z = o.z;
        if (!b && x === undefined) {
          let br = 0;
          for (const q of S.buildings) { if (q.host) continue; const h = slopePath(q.x, q.z), r = h.risk * (1.2 - shelter(forestOn(h.path).length, h.path)); if (h.risk > 0.25 && r > br) { br = r; b = q; } }
          if (!b) return false;
        }
        if (b) { x = b.x; z = b.z; e.tid = b.id; }
        let path = slopePath(x, z).path;
        if (path.length < 6) {     // kein Hang darüber (Auslöser für Missionen): die Mure kommt vom Rand der Alm her
          const r = Math.hypot(x, z), dx = r > 5 ? x / r : 0, dz = r > 5 ? z / r : -1; path = [];
          for (let d = 45; d >= 0; d -= 3) path.push([x + dx * d, z + dz * d]);
        }
        e.path = path.map(p => [+p[0].toFixed(1), +p[1].toFixed(1)]); e.len = (path.length - 1) * 3; e.x = x; e.z = z; e.p = 0; e.power = o.power || 1; e.done = false; e.snow = o.snow !== undefined ? !!o.snow : snowy(S);
        e.trees = forestOn(e.path).length;
      },
      warnText: (e, S) => { const b = Sim.getB(e.tid); return `Es grollt am Berg${b ? ' über: ' + bname(b) : ''}! Eine ${slideName(S, e)} droht${shelter(e.trees, e.path) >= 1 ? ' – der Schutzwald darüber steht dicht.' : e.trees ? ' – der Schutzwald darüber ist licht.' : ' – und kein Schutzwald hält sie auf.'}`; },
      start(e, S) {
        const A = E.avalanche, idx = forestOn(e.path), prot = shelter(idx.length, e.path);
        e.trees = idx.length; e.prot = prot; e.dmgK = e.power * Math.max(0, 1 - A.forestK * prot);
        for (const i of idx) if (i < World.playTreeCount && Math.random() < (prot >= 1 ? 0.3 : 0.6)) { S.trees[i] = BALANCE.treeRegrow * 2; delete S.holds[i]; Bus.emit('tree:clear', i); }
        toast(`Die ${slideName(S, e)} geht ab!`, 'warn');
      },
      text: (e, S) => e.phase === 'warn' ? `Es grollt am Hang – noch ${Math.ceil(e.t)} s · Schutzwald ${Math.round(shelter(e.trees, e.path) * 100)} %` : e.done ? 'Der Staub legt sich' : `Die ${slideName(S, e)} donnert zu Tal`,
      step(e, dt, S) {
        const A = E.avalanche;
        e.p = Math.min(1, e.age * A.speed / e.len);
        if (e.p >= 1 && !e.done) {
          e.done = true; let total = 0; const names = [];
          if (e.dmgK > 0.02) for (const b of S.buildings.slice()) {
            if (b.host || !S.buildings.includes(b)) continue;
            const d = rectDist(b, e.x, e.z); if (d > A.radius) continue;
            const dmg = A.dmg * e.dmgK * (b.id === e.tid ? 1 : 0.6 * (1 - d / A.radius) + 0.2);
            names.push(bname(b)); total += dmg; Sim.damage(b.id, dmg, 'avalanche');
          }
          e.total = total; Bus.emit('avalanche:hit', e, total);
          if (!names.length) toast(e.prot >= 1 ? `Der Schutzwald hat die ${slideName(S, e)} aufgehalten!` : `Die ${slideName(S, e)} hat nichts getroffen.`, 'good');
          else toast(`Die ${slideName(S, e)} hat getroffen: ${list(names)}.${e.prot > 0.3 ? ' Der Schutzwald hat Schlimmeres verhindert.' : e.trees < 3 ? ' Ohne Schutzwald am Hang trifft sie mit voller Wucht.' : ''}`, 'warn');
        }
        return e.age > e.len / A.speed + A.settle;
      },
    },
    fire: {
      name: () => 'Feuer', major: true,
      text(e, S) { const n = S.buildings.filter(b => b.fire > 0).length, h = S.agents.filter(a => a.duty && a.duty.k === 'loeschen').length; return `${n === 1 ? 'Ein Gebäude brennt' : n + ' Gebäude brennen'} · ${h ? h + ' in der Eimerkette' : 'niemand löscht!'}`; },
      step(e, dt, S) {
        const F = E.fire; e.acc += dt;
        const tick = e.acc >= 1; if (tick) e.acc -= 1;
        let n = 0, best = 0;
        for (const b of S.buildings.slice()) {
          if (!(b.fire > 0)) continue;
          b.fire = Math.min(1, b.fire + dt * F.grow * (1 - S.weather.rain * F.rainK));
          if (b.fire <= 0.02) { putOut(b, S.weather.rain > 0.2 ? 'rain' : 'crew'); continue; }
          if (tick) {
            b.soot = 1; Sim.damage(b.id, F.burn * b.fire, 'fire');
            if (!S.buildings.includes(b)) continue;
            if (BUILDINGS[b.type].fixed && Sim.hpOf(b) <= 0.06) { putOut(b, 'burnt'); continue; }
            spread(b, S);
          }
          n++; if (b.fire > best) { best = b.fire; e.x = b.x; e.z = b.z; e.bid = b.id; }
        }
        if (tick) recruit(S);
        return n === 0;
      },
      end(e, S) { for (const a of S.agents) if (a.duty && a.duty.k === 'loeschen') { a.duty = null; a.plan = []; if (a.carry === 'eimer') a.carry = null; } },
    },
    plague: {
      name: () => 'Fieber', major: true, warn: () => E.plague.warn,
      setup(e, o, S) { e.n = o.n === undefined ? 1 + (Math.random() < 0.4 ? 1 : 0) : o.n; e.ids = o.ids || null; if (o.severe !== undefined) e.sev = o.severe === 2 ? 2 : !!o.severe; const alm = S.buildings.find(b => b.type === 'almhaus') || S.buildings[0]; if (alm) { e.x = alm.x; e.z = alm.z; } },
      warnText: () => 'Der Händler hustet und erzählt, im Tal gehe ein Fieber um. Wer Medizin im Haus hat, ist jetzt gut dran.',
      start(e, S) {
        let c = e.ids ? e.ids.map(Sim.getA).filter(Boolean) : S.agents.filter(a => !a.arriving && !(a.sick > 0) && !(a.duty && a.duty.k === 'leave'));
        const names = [];
        for (let i = 0; i < (e.ids ? c.length : e.n) && c.length; i++) { const a = e.ids ? c[i] : pick(c); if (!e.ids) c = c.filter(q => q !== a); if (infect(a, { severe: e.sev, force: true })) names.push(a.name); }
        if (names.length) toast(`Das Fieber ist auf der Alm: ${list(names)} ${names.length === 1 ? 'ist' : 'sind'} krank und ${names.length === 1 ? 'liegt' : 'liegen'} im Bett. Gutes Essen und Medizin helfen.`, 'warn');
      },
      text(e, S) { if (e.phase === 'warn') return 'Im Tal geht ein Fieber um'; const s = S.agents.filter(a => a.sick > 0); return `${s.length === 1 ? s[0].name + ' ist krank' : s.length + ' Kranke'}${s.some(a => a.sev && !care(a).safe) ? ' · Lebensgefahr!' : s.some(a => a.sev) ? ' · schwer krank' : ''}`; },
      step(e, dt, S) {
        e.acc += dt; if (e.acc < 1) return false; e.acc -= 1;
        const n = stepPlague(S), s = S.agents.find(a => a.sick > 0), h = s && s.home && Sim.getB(s.home);
        if (h) { e.x = h.x; e.z = h.z; }
        return n === 0;
      },
      end(e, S) { if (S.agents.length) toast('Das Fieber ist überstanden.', 'good'); },
    },
    cattlePlague: {
      name: () => 'Viehseuche', major: true, warn: () => E.cattle.warn,
      setup(e, o, S) { if (!S.cows.length) return false; e.n = o.n === undefined ? 1 : o.n; e.ids = o.ids || null; if (o.severe !== undefined) e.sev = !!o.severe; const c = S.cows[0]; e.x = c.x; e.z = c.z; },
      warnText: () => 'Im Tal geht eine Viehseuche um – achte auf deine Kühe! Kranke Tiere sofort absondern.',
      start(e, S) {
        let c = e.ids ? e.ids.map(getC).filter(Boolean) : S.cows.filter(q => !(q.sick > 0));
        const names = [];
        for (let i = 0; i < (e.ids ? c.length : e.n) && c.length; i++) { const q = e.ids ? c[i] : pick(c); if (!e.ids) c = c.filter(r => r !== q); if (infectCow(q, { severe: e.sev, force: true })) names.push(q.name); }
        if (names.length) toast(`Viehseuche! ${list(names)} ${names.length === 1 ? 'ist' : 'sind'} krank und ${names.length === 1 ? 'gibt' : 'geben'} keine Milch. Absondern, Medizin geben oder notschlachten (Stall anwählen).`, 'warn');
      },
      text(e, S) { if (e.phase === 'warn') return 'Im Tal geht eine Seuche um'; const s = S.cows.filter(c => c.sick > 0); return `${s.length === 1 ? s[0].name + ' ist krank' : s.length + ' kranke Kühe'}${s.some(c => !c.iso) ? '' : ' · abgesondert'}`; },
      step(e, dt, S) {
        for (const c of S.cows) {
          if (c.sick > 0) c.milk = 0;
          if (c.iso && c.state === 'graze') { c.state = 'wait'; c.t = 3; c.moving = false; }   // abgesonderte Kühe bleiben angebunden stehen
        }
        e.acc += dt; if (e.acc < 1) return false; e.acc -= 1;
        const n = stepCattle(S), s = S.cows.find(c => c.sick > 0); if (s) { e.x = s.x; e.z = s.z; }
        return n === 0;
      },
      end(e, S) { for (const c of S.cows) delete c.iso; if (S.cows.length) toast('Die Viehseuche ist überstanden.', 'good'); },
    },
    rockfall: {
      name: () => 'Steinschlag', major: true, gapK: () => E.rockfall.gapK, warn: () => E.rockfall.warn,
      setup(e, o, S) {
        const R = E.rockfall, b = o.id ? Sim.getB(o.id) : null, cow = o.cow ? getC(o.cow) : null;
        let x = o.x, z = o.z;
        if (b) { x = b.x; z = b.z; e.what = bname(b); } else if (cow) { x = cow.x; z = cow.z; e.what = 'der Weide'; }
        else if (x === undefined) {     // irgendein Ziel unter einer Felswand: Gebäude, Vieh auf der Weide, Leute auf dem Weg
          const c = [];
          for (const q of S.buildings) if (!q.host && slopePath(q.x, q.z).risk > R.risk) c.push([q.x, q.z, bname(q)]);
          for (const q of S.cows) if (q.state !== 'inStall' && slopePath(q.x, q.z).risk > R.risk) c.push([q.x, q.z, 'der Weide']);
          for (const q of S.agents) if (!q.asleep && !X.imHaus(q) && !q.arriving && Terrain.inPlay(q.x, q.z) && slopePath(q.x, q.z).risk > R.risk) c.push([q.x, q.z, 'dem Weg']);
          if (!c.length) return false;
          const t = pick(c); x = t[0]; z = t[1]; e.what = t[2];
        }
        let path = slopePath(x, z).path;
        if (path.length < 4) { const r = Math.hypot(x, z), dx = r > 5 ? x / r : 0, dz = r > 5 ? z / r : -1; path = []; for (let d = R.run; d >= 0; d -= 3) path.push([x + dx * d, z + dz * d]); }
        path = path.slice(-Math.round(R.run / 3) - 1);
        e.path = path.map(q => [+q[0].toFixed(1), +q[1].toFixed(1)]); e.len = Math.max(3, (path.length - 1) * 3); e.x = x; e.z = z; e.p = 0; e.done = false; e.power = o.power || 1; e.dmgK = 0.4;
      },
      warnText: e => `Steinschlag! Über ${e.what || 'der Alm'} lösen sich Felsbrocken – weg da!`,
      start(e, S) {     // wer es merkt, rennt (nur wer gerade nichts Dringenderes tut)
        for (const a of S.agents) {
          if (a.asleep || X.imHaus(a) || a.duty || a.arriving || dist2(a.x, a.z, e.x, e.z) > E.rockfall.radius + 2 || Math.random() < 0.4) continue;
          const dx = a.x - e.x, dz = a.z - e.z, d = Math.hypot(dx, dz) || 1; X.releaseHolds(a); a.carry = null;
          a.plan = [X.go(a.x + dx / d * 11, a.z + dz / d * 11, 'Rennt vor dem Steinschlag davon')];
        }
      },
      text: e => e.phase === 'warn' ? `Felsbrocken lösen sich über ${e.what || 'der Alm'}` : e.done ? 'Der Staub legt sich' : 'Steine poltern herab',
      step(e, dt, S) {
        const R = E.rockfall;
        e.p = Math.min(1, e.age * R.speed / e.len);
        if (e.p >= 1 && !e.done) {
          e.done = true; const hit = [];
          for (const b of S.buildings.slice()) {
            if (b.host || !S.buildings.includes(b) || rectDist(b, e.x, e.z) > R.radius - 1) continue;
            hit.push(bname(b)); Sim.damage(b.id, R.dmg * e.power * (BUILDINGS[b.type].open ? 0.5 : 1), 'rockfall');
          }
          for (const c of S.cows.slice()) {
            if (c.state === 'inStall' || dist2(c.x, c.z, e.x, e.z) > R.radius) continue;
            c.hp = (c.hp === undefined ? 1 : c.hp) - R.cow * e.power; Bus.emit('cow:hurt', c);
            if (c.hp <= 0) { hit.push(c.name + ' (erschlagen)'); removeCow(c, 'rockfall'); }
            else { hit.push(c.name + ' (verletzt)'); if (c.state === 'graze' || c.state === 'wait') { c.state = 'panic'; c.t = 6; c.path = [[c.x, c.z]]; c.pi = 0; c.hold = null; } }
          }
          for (const a of S.agents.slice()) {
            if (a.asleep || X.imHaus(a) || a.arriving || dist2(a.x, a.z, e.x, e.z) > R.radius) continue;
            // verletzt, aber nie tödlich: Lebenspunkte verwaltet das Kampfmodul (heilt mit der Zeit)
            const hpNow = a.hp === undefined ? 1 : a.hp, pts = Math.min(R.hurt * e.power, (hpNow - 0.15) * 100);
            if (pts <= 0) continue;
            if (Sim.kampf && Sim.kampf.hurtAgent) Sim.kampf.hurtAgent(a, pts, 'steinschlag'); else Bus.emit('agent:hurt', a, 'steinschlag');
            hit.push(a.name + ' (verletzt)');
          }
          e.hits = hit.length; Bus.emit('rockfall:hit', e, hit);
          toast(hit.length ? `Der Steinschlag hat getroffen: ${list(hit, 4)}.` : 'Der Steinschlag ist niedergegangen – zum Glück hat er niemanden getroffen.', hit.length ? 'warn' : 'good');
        }
        return e.age > e.len / R.speed + R.settle;
      },
    },
    bridge: {
      name: () => 'Sturm an der Brücke', major: true, gapK: () => E.bridge.gapK, warn: () => E.bridge.warn,
      setup(e, o, S) {
        const c = S.buildings.filter(b => b.type === 'bruecke' && b.prog >= 1), b = o.id ? Sim.getB(o.id) : c.length ? pick(c) : null;
        if (!b) return false;
        e.tid = b.id; e.x = b.x; e.z = b.z; if (o.power !== undefined) e.power = o.power; e.cause = o.cause === 'flood' ? 'flood' : 'storm';
      },
      warnText: () => 'Sturmböen rütteln an der Brücke! Ist sie nicht gut in Schuss, reißt es sie fort.',
      start(e) { const b = Sim.getB(e.tid); if (b) hitBridge(b, e.power !== undefined ? e.power : lerp(E.bridge.gale[0], E.bridge.gale[1], Math.random()), e.cause); },
      text: e => e.phase === 'warn' ? `Böen rütteln am Steg – noch ${Math.ceil(e.t)} s` : 'Der Sturm zerrt an der Brücke',
      step: e => e.age > 4,
    },
    blockade: {
      name: () => 'Händler bleibt aus',
      setup(e, o, S) {
        let r = o.reason;
        if (!(r >= 0 && r < REASONS.length)) { let t = Math.random() * REASONS.reduce((q, x) => q + x.w, 0); r = 0; for (let i = 0; i < REASONS.length; i++) { t -= REASONS[i].w; if (t < 0) { r = i; break; } } }
        e.r = r; e.left = o.markets || REASONS[r].markets || E.blockade.markets; e.sent = null; e.wt = 0; e.until = 0;
        const alm = S.buildings.find(b => b.type === 'almhaus') || S.buildings[0]; if (alm) { e.x = alm.x; e.z = alm.z; }
      },
      start(e) {
        const R = REASONS[e.r], c = Object.keys(R.cost || {}).map(k => `${R.cost[k]} ${RES[k].name}`).join(', ');
        toast(`Der Händler bleibt aus: ${R.text}. ${R.fix ? `Schick einen Knecht oder eine Magd ins Tal, um das zu richten (Gefahren-Fenster oder Almhaus${c ? ', kostet ' + c : ''}) – sonst fallen ${e.left === 1 ? 'der nächste Markttag' : 'die nächsten ' + e.left + ' Markttage'} aus.` : 'Da hilft nur warten.'}`, 'warn');
      },
      text(e, S) {
        const R = REASONS[e.r], a = e.sent && Sim.getA(e.sent);
        if (a && a.duty) return a.duty.st === 'work' ? `${a.name} macht den Weg frei – noch ${Math.ceil(e.wt)} s` : a.duty.st === 'down' ? `${a.name} ist unterwegs ins Tal` : `${a.name} kommt zurück – der Weg ist frei`;
        return `${R.text} · ${e.left > 0 ? (e.left === 1 ? 'der nächste Markttag fällt aus' : `${e.left} Markttage fallen aus`) : 'bald wieder frei'}`;
      },
      step(e, dt, S) {
        const a = e.sent && Sim.getA(e.sent), on = !!a && !!a.duty && a.duty.k === 'wegbau';
        // Im Winter kommt ohnehin kein Händler: Bis zum Frühling ist jeder Grund behoben – die Sperre zählt keine Frühjahrsmärkte mehr
        if (S.seasons && SEASONS[S.season].trader === false && e.left > 0 && !e.sent) { e.left = 0; e.until = 0; e.snow = 1; }
        if (e.sent && !on) {      // der Entsandte ist ausgefallen (krank geworden, umgekommen …)
          e.sent = null;
          if (e.fixed) { e.cleared = 1; if (S.nextMarket > S.day + 1) S.nextMarket = S.day + 1; toast('Der Weg ins Tal ist frei – der Händler kommt bald wieder.', 'good'); }
          else toast('Wer entsandt war, ist nicht bis ins Tal gekommen – der Weg bleibt versperrt.', 'warn');
        }
        if (on && a.duty.st === 'work') {
          e.wt -= dt;
          if (e.wt <= 0) { e.fixed = 1; a.duty.st = 'up'; a.asleep = false; a.plan = []; a.x = Terrain.pathX(X.VALLEY.z); a.z = X.VALLEY.z; }
        }
        return !!e.cleared || (!e.sent && e.left <= 0 && S.day >= e.until);
      },
      end(e) { if (e.snow) toast('Die Wegsperre im Tal hat sich über den Winter erledigt – im Frühling kommt der Händler wieder.'); else if (!e.cleared) toast('Der Weg ins Tal ist wieder frei – zum nächsten Markttag kommt der Händler.', 'good'); },
    },
    famine: {
      name: e => e.phase === 'warn' ? 'Vorräte knapp' : 'Hunger', manual: true,
      setup(e, o, S) { const alm = S.buildings.find(b => b.type === 'almhaus') || S.buildings[0]; if (alm) { e.x = alm.x; e.z = alm.z; } },
      start() { toast('Hunger! Mit leerem Magen geht die Arbeit nur noch schleppend. Kommt nicht bald Essen auf den Tisch, ziehen Mägde und Knechte ins Tal ab.', 'warn'); },
      text(e, S) { if (e.phase === 'warn') return `Essen für etwa ${mealText(e.left || 0)}`; const st = S.ev.stage, H = E.hunger; return st >= 3 ? 'Die Leute werden krank' : st === 2 ? 'Mägde und Knechte wandern ab' : S.fed < 0.5 ? `Arbeit schleppend · Abwanderung in ${Math.max(0, Math.ceil(H.leaveAt - S.ev.hunger))} s` : 'Es gibt wieder zu essen – die Leute erholen sich'; },
      end(e) { if (e.phase === 'run') toast('Es gibt wieder genug zu essen – der Hunger ist überstanden.', 'good'); },
    },
  };

  // ------------------------------ Auslöser ---------------------------------
  function trigger(name, opt = {}) {
    const S = Sim.S; if (!S || !DEFS[name]) return null;
    if (name === 'fire') {
      let b = opt.id && Sim.getB(opt.id);
      if (!b) { const c = S.buildings.filter(q => burns(q) && !(q.fire > 0) && q.prog >= 1); if (!c.length) return null; b = pick(c.filter(q => BUILDINGS[q.type].worker).length ? c.filter(q => BUILDINGS[q.type].worker) : c); }
      if (opt.cause === 'blitz') { striking = true; Bus.emit('lightning', b.x, b.z); striking = false; }
      return ignite(b.id, opt.cause || 'unbekannt', opt.strength) ? find('fire') : null;
    }
    if (name === 'famine') {
      S.ev.famineOn = true;
      if (opt.spoil !== false) { for (const [k] of FOOD) S.res[k] = 0; for (const b of S.buildings) if (b.milk) b.milk = 0; S.fed = 0; toast('Die Vorräte sind verdorben – es ist nichts mehr zu essen da!', 'warn'); }
      if (opt.stage) { const H = E.hunger; S.fed = 0; S.ev.hunger = Math.max(S.ev.hunger, opt.stage >= 3 ? H.sickAt : opt.stage >= 2 ? H.leaveAt : 0); }
      stepHunger(0, S);
      return find('famine') || null;
    }
    const old = find(name);
    if (old) { if (name === 'plague' || name === 'cattlePlague') { if (old.phase === 'run') { const e = Object.assign({}, old); DEFS[name].setup(e, opt, S); DEFS[name].start(e, S); } } return old; }
    return begin(name, opt);
  }
  // Zufall: nur im Endlosspiel, nach der Schonfrist und nie während eine andere Katastrophe läuft
  let striking = false;
  const quiet = S => S.mode !== 'endless' || S.ev.off || S.ev.cool > 0 || busy() || raid() || Sim.diff('events') <= 0;
  function randomEvents(dt, S) {
    const ev = S.ev;
    if (S.mode !== 'endless' || ev.off) return;
    ev.cool -= dt; ev.chk -= dt;
    if (ev.chk > 0) return; ev.chk = E.check;
    if (ev.cool > 0 || busy() || raid()) return;
    const C = E.chance, w = S.weather, f = k => sf(S, k), day = BALANCE.dayLength, roll = (p, k) => Math.random() < p * E.check * Sim.diff(k || 'events');   // Schwierigkeitsgrad: Faktor auf alle Chancen
    if (w.type === 'storm') {
      if (roll(C.flood / 45 * f('flood')) && trigger('flood')) return;
      if (roll(C.lightning / 45 * f('lightning')) && trigger('fire', { cause: 'blitz', strength: 0.4 })) return;
      if (w.wind >= E.bridge.wind && roll(C.gale / 45 * f('gale')) && trigger('bridge')) return;
    }
    if (f('melt') > 0 && w.type !== 'storm' && roll(C.melt / day * f('melt')) && trigger('flood', { melt: true })) return;   // Schneeschmelze
    if (w.wind >= E.fire.windMin && w.rain < 0.3 && roll(C.sparks / 60 * f('sparks'))) {
      for (const fs of S.buildings) {
        if (fs.type !== 'feuerstelle' || fs.lit !== true) continue;
        let best = null, bd = E.fire.sparkDist;
        for (const b of S.buildings) if (burns(b) && !(b.fire > 0) && b.prog >= 1) { const d = rectGap(fs, b); if (d < bd) { bd = d; best = b; } }
        if (best && ignite(best.id, 'funken')) return;
      }
    }
    // Muren gehen vor allem bei Regen ab, Lawinen (Winter, Frühling) auch so – und beide dort, wo der Schutzwald fehlt
    let slide = 0; for (const b of S.buildings) { if (b.host) continue; const h = slopePath(b.x, b.z); if (h.risk > 0.25) slide = Math.max(slide, h.risk * (1 - 0.8 * shelter(forestOn(h.path).length, h.path))); }
    if (slide > 0 && roll(C.avalanche / day * f('avalanche') * (snowy(S) ? 1.5 : w.rain > 0.3 ? 3 : 0.6) * slide) && trigger('avalanche')) return;
    if (roll(C.rockfall / day * f('rockfall')) && trigger('rockfall')) return;
    if (S.cows.length >= 2 && roll(C.cattle / day, 'plague')) trigger('cattlePlague');
  }
  Bus.on('raid:over', () => { const S = Sim.S; if (S && S.ev) S.ev.cool = Math.max(S.ev.cool, E.afterRaid); });
  Bus.on('trader:arrived', () => { const S = Sim.S; if (S && S.ev && !quiet(S) && Math.random() < E.chance.plague * Sim.diff('plague')) trigger('plague'); });
  Bus.on('lightning', (x, z) => {     // ein echter Einschlag direkt neben einem Gebäude
    const S = Sim.S; if (striking || !S || !S.ev || quiet(S) || sf(S, 'lightning') <= 0) return;
    let best = null, bd = E.fire.strikeDist;
    for (const b of S.buildings) if (burns(b)) { const d = rectDist(b, x, z); if (d < bd) { bd = d; best = b; } }
    if (best) ignite(best.id, 'blitz', 0.4);
  });

  Bus.on('building:repaired', b => { delete b.soot; });   // Ruß verschwindet mit der Reparatur

  // ------------------------------ Einbindung -------------------------------
  const fresh = () => ({ list: [], nextId: 1, cool: E.grace * Sim.diff('grace'), chk: E.check, hunger: 0, stage: 0, leaveT: 0, sickT: 0 });
  Sim.hooks.newGame.push(S => { S.ev = fresh(); });
  Sim.hooks.migrate.push(S => {
    const f = fresh(); if (!S.ev || typeof S.ev !== 'object') S.ev = f;
    for (const k in f) if (S.ev[k] === undefined) S.ev[k] = f[k];
    S.ev.list = S.ev.list.filter(e => e && DEFS[e.k]);
  });
  Sim.hooks.update.push((dt, S) => {
    if (!S.ev || S.mode === 'menu') return;     // im Titelbild passiert nie etwas
    const l = S.ev.list;
    for (let i = l.length - 1; i >= 0; i--) {
      const e = l[i], D = DEFS[e.k]; if (D.manual) continue;
      if (e.phase === 'warn') { e.t -= dt; if (e.t <= 0) launch(e); }
      else { e.age += dt; if (D.step(e, dt, S)) finish(e); }
    }
    stepHunger(dt, S);
    randomEvents(dt, S);
  });
  Sim.hooks.demolish.push((b, destroyed) => {
    if (!(b.fire > 0)) return;
    if (destroyed) toast(`${bname(b)} ist bis auf die Grundmauern niedergebrannt.`, 'warn');
    for (const a of Sim.S.agents) if (a.duty && a.duty.k === 'loeschen' && a.duty.b === b.id) { a.duty = null; a.plan = []; if (a.carry === 'eimer') a.carry = null; }
    Bus.emit('fire:out', b, 'destroyed');
  });

  const info = e => { const S = Sim.S, D = DEFS[e.k]; return Object.assign({}, e, { name: D.name(e, S), text: D.text ? D.text(e, S) : '' }); };
  Sim.events = {
    trigger, ignite: (id, cause) => ignite(id, cause || 'brandstiftung'),
    extinguish: id => { const b = Sim.getB(id); return !!b && putOut(b, 'script'); },
    active: k => Sim.S && Sim.S.ev ? Sim.S.ev.list.filter(e => !k || e.k === k).map(info) : [],
    is: k => !!(Sim.S && Sim.S.ev && Sim.S.ev.list.some(e => e.k === k && e.phase === 'run')),
    burning: () => Sim.S.buildings.filter(b => b.fire > 0),
    sick: () => Sim.S.agents.filter(a => a.sick > 0), care: id => care(typeof id === 'object' ? id : Sim.getA(id)),
    sickCows: () => Sim.S.cows.filter(c => c.sick > 0),
    hunger: () => ({ stage: Sim.S.ev.stage, t: Sim.S.ev.hunger, meals: meals(Sim.S) }),
    hazard, flooded,
    floodLevel: () => { const e = Sim.S && Sim.S.ev && find('flood'); return e && e.phase === 'run' ? e.lvl : 0; },
    shore(id) {
      const S = Sim.S, b = Sim.getB(id), c = E.flood.shoreCost; if (!b || b.shore) return false;
      if (!Object.keys(c).every(k => (S.res[k] || 0) >= c[k])) return false;
      for (const k in c) S.res[k] -= c[k]; b.shore = true; Bus.emit('building:shored', b); return true;
    },
    isolate, cull, treatCow, dispatch, canSend, REASONS,
    blockade: () => { const e = Sim.S && Sim.S.ev && find('blockade'); return e ? Object.assign({}, e, REASONS[e.r], { reason: e.r }) : null; },
    busy: () => !!(Sim.S && Sim.S.ev) && busy(),
    random(on) { Sim.S.ev.off = !on; },
    DEFS,
  };
})();
