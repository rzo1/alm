// ---------------------------------------------------------------------------
// KAMPF (Logik): Wehrleute, Waffenkammer, Wachturm, Wölfe, Viehdiebe, Söldner.
// Kein DOM, kein three.js – Darstellung und Bedienung stehen in 63_kampf_view.js.
//
// Öffentliche API  Sim.kampf
//   spawn(kind, n, opt)   Feinde sofort erscheinen lassen. kind: 'wolf' | 'dieb' | 'soeldner'.
//                         opt: { x, z }      genauer Ort (sonst Waldrand bzw. Saumpfad)
//                              { from }      'wald' | 'pfad' – Herkunft und Fluchtweg
//                              { warn: s }   erst nach s Sekunden Vorwarnung erscheinen (liefert dann [])
//                              { goal }      nur Diebe: 'cow' | 'loot'
//                              { quiet }     ohne Meldung
//                         Liefert die neuen Feinde (Einträge aus S.foes).
//   muster(id | 'all')    Bewohner aufbieten (Vroni nie, Neuankömmlinge nicht). Liefert die Anzahl.
//   dismiss(id | 'all')   „Zurück an die Arbeit“. Liefert die Anzahl.
//   order(ids, befehl)    befehl: { move: [x, z] } | { attack: foeId } | { hold: true }. Liefert die Anzahl der Empfänger.
//   foes()                S.foes
//   threat()              true, solange Feinde auf der Alm sind
//   pending()             angekündigter, noch nicht eingetroffener Überfall ({ kind, n, t }) oder null
//   wehr()                alle aufgebotenen Bewohner
//   isWehr(a), hpOf(a), weaponOf(a)   Abfragen (weaponOf liefert den Schlüssel aus BALANCE.kampf.weapons)
//   hurtAgent(a, punkte, ursache), hurtFoe(f, punkte, vonAgent)   Schaden von außen (Missionen, andere Module)
//   nearFire(x, z)        brennende Feuerstelle, in deren Schutzkreis der Punkt liegt (oder null)
//
// Bus-Ereignisse
//   raid:warn (kind, sekunden)   Vorwarnung          raid:start (kind, n, feinde)   Feinde sind da
//   raid:over (kind, rudel)      ein Trupp ist erledigt/abgezogen (rudel: { n, lost, … })
//   foe:add (f) · foe:hurt (f) · foe:dead (f) · foe:gone (f – geflohen/entkommen)
//   agent:hurt (a, ursache) · agent:dead (a, ursache) · agent:down (a) · agent:up (a)
//   cow:hurt (c) · cow:dead (c, ursache) · cow:stolen (c) · cow:panic (c)
//   kampf:muster (a) · kampf:dismiss (a) · kampf:order (agenten, befehl) · kampf:arm (a)
//   kampf:shot (von, auf, treffer) · kampf:hit (von, auf) · kampf:loot (f, beute) · kampf:brand (f, gebäude)
//
// Zustand (alles JSON in Sim.S)
//   S.foes  = [{ id, kind, x, z, hd, hp, max, state: 'come'|'main'|'eat'|'drive'|'loot'|'flee', anim, cd, pack, via, hx, hz, … }]
//   S.kampf = { next, kind, pending, packs: { id: { kind, n, lost, t, flee } }, packId }
//   Bewohner: a.hp (fehlt = gesund, 1 = voll), a.duty = { k: 'wehr', mode: 'guard'|'move'|'attack', x, z, foe, arm, melee, cd }
//             bzw. { k: 'down', t, back } (Vroni/Sepp am Boden) bzw. { k: 'turm', b } (Turmwächter); a.onTower = [x, z] (Standplatz am Fuß)
//   Kühe:     c.hp (fehlt = gesund), c.thief (Id des Diebs, der sie wegtreibt)
//   Statistik (Sim.stat): kampf.wolf / kampf.dieb / kampf.soeldner (erlegt), kampf.vertrieben, kampf.gefallen,
//             kampf.kuhGerissen, kampf.kuhGestohlen, kampf.geraubt, kampf.ueberfaelle
//
// Zufällige Überfälle gibt es nur im Endlosspiel (S.mode === 'endless') und erst nach der Schonfrist BALANCE.kampf.grace.
// ---------------------------------------------------------------------------
RES.gewehr = { name: 'Gewehr' }; RES.munition = { name: 'Munition' };
for (const k of ['gewehr', 'munition']) if (!RES_ORDER.includes(k)) RES_ORDER.push(k);
BALANCE.buy.gewehr = 25; BALANCE.buy.munition = 1;

BALANCE.kampf = {
  grace: 1500,                   // Schonfrist im Endlosspiel in Sekunden, bevor der erste Überfall kommen kann
  interval: [1300, 2300],        // Abstand zwischen zwei Überfällen (Sekunden, von – bis)
  afterEvent: 240,               // Atempause nach einer Katastrophe (Hochwasser, Brand, Seuche …), bevor ein Überfall kommen kann
  chance: { wolf: 5, dieb: 3, soeldner: 1 },   // Gewichte der Überfallarten
  soeldnerFromDay: 12,           // Söldner frühestens ab diesem Spieltag
  warn: { wolf: 12, dieb: 0, soeldner: 25 },   // Vorwarnzeit in Sekunden
  towerWarn: 30,                 // zusätzliche Vorwarnzeit mit besetztem Wachturm
  hpAgent: 100,                  // Lebenspunkte eines Bewohners (a.hp ist der Anteil davon)
  heal: 1 / 240, healHome: 4,    // Erholung je Sekunde; Faktor im Schlaf zu Hause (nachts zusätzlich × 1,5)
  downTime: 45,                  // so lange liegen Vroni und Sepp am Boden
  guardRadius: 14, leash: 24,    // Wachmodus: Angriff auf Feinde in diesem Umkreis; Nahkämpfer verfolgen höchstens so weit vom Posten
  runSpeed: 4.6,
  fireRadius: 20,                // Wölfe meiden brennende Feuerstellen in diesem Umkreis
  panicRadius: 14, cowBite: 0.2, eatTime: 22, wolfStay: 150,   // nach einem Riss frisst das Rudel; ist es satt (ein Riss je zwei Wölfe), zieht es ab
  scare: 8, lootTime: 5,         // Diebe fliehen, wenn ein Wehrmann so nah ist
  raidTime: 75, plunder: 0.35,   // Söldner: Dauer des Überfalls, Anteil der geraubten Taler
  buildDmg: 0.04, buildCd: 2, razeTo: 0.6, igniteChance: 0.1,
  weapons: {
    knueppel: { name: 'Knüppel', dmg: 9, range: 1.8, cd: 1.1 },
    gabel:    { name: 'Mistgabel', dmg: 12, range: 2.3, cd: 1.3 },
    axt:      { name: 'Axt', dmg: 15, range: 1.8, cd: 1.4 },
    gewehr:   { name: 'Gewehr', dmg: 34, range: 26, cd: 3.2, ranged: true },
    turm:     { name: 'Stutzen', dmg: 34, range: 40, cd: 3.0, ranged: true },
    steine:   { name: 'Steine', dmg: 5, range: 15, cd: 2.2, ranged: true, free: true },
  },
  foes: {
    wolf:     { name: 'Wolf', hp: 40, dmg: 6, range: 1.9, cd: 1.2, speed: 6.2, flee: 0.35 },
    dieb:     { name: 'Viehdieb', hp: 55, dmg: 7, range: 1.8, cd: 1.3, speed: 4.0, fleeK: 1.3 },
    soeldner: { name: 'Söldner', hp: 110, dmg: 14, range: 1.9, cd: 1.4, speed: 3.4, flee: 0.25, aggro: 8, gun: { dmg: 16, range: 18, cd: 5, hit: 0.5 } },
  },
};

BUILDINGS.waffenkammer = { name: 'Waffenkammer', size: [6, 5], h: 4.5, cost: { bretter: 14 }, buildTime: 10,
  desc: 'Hier lagern Gewehre und Munition. Wer aufgeboten wird, holt sich ein Gewehr – sonst zieht er mit Axt, Mistgabel oder Knüppel los.' };
BUILDINGS.wachturm = { name: 'Wachturm', size: [4, 4], h: 8, cost: { bretter: 12 }, buildTime: 12, worker: 'Turmwächter', look: 'knecht',
  desc: 'Der Turmwächter sieht Gefahr früher kommen und schießt von oben weit ins Land. Ohne Munition wirft er Steine.' };
for (const k of ['waffenkammer', 'wachturm']) if (!BUILD_ORDER.includes(k)) BUILD_ORDER.push(k);

Sim.kampf = (() => {
  const X = Sim.X, K = BALANCE.kampf, W = K.weapons;
  let slowT = 0, fireList = [];
  const hpA = a => a.hp === undefined ? 1 : a.hp;
  const isWehr = a => !!a && !!a.duty && a.duty.k === 'wehr';
  const isDown = a => !!a.duty && a.duty.k === 'down';
  const canTarget = a => !a.asleep && !a.onTower && !isDown(a);
  const alive = f => !!f && !f.dead && !f.gone;
  const getFoe = id => { const f = Sim.S.foes.find(f => f.id === id); return alive(f) ? f : null; };
  const hasArmory = () => Sim.S.buildings.some(b => b.type === 'waffenkammer' && Sim.usable(b));
  const towerManned = () => Sim.S.agents.some(a => a.onTower);
  const refreshFires = () => { fireList = Sim.S.buildings.filter(b => b.type === 'feuerstelle' && b.prog >= 1 && b.lit === true); };
  const nearFire = (x, z) => { for (const b of fireList) if (dist2(b.x, b.z, x, z) < K.fireRadius) return b; return null; };
  const face = (e, x, z) => { e.hd = Math.atan2(x - e.x, z - e.z); };
  const toast = (t, kind) => Bus.emit('toast', t, kind);
  const weaponOf = a => !isWehr(a) ? null : a.duty.arm === 'gewehr' && Sim.S.res.munition >= 1 ? 'gewehr' : a.duty.melee;

  // ------------------------------- Bewegung --------------------------------
  // m hält den Wegspeicher (bei Feinden der Feind selbst, bei Wehrleuten der Sonderauftrag)
  function moveTo(e, m, x, z, speed, dt) {
    m.rp = (m.rp || 0) - dt;
    if (!m.path || m.rp <= 0 || dist2(m.gx, m.gz, x, z) > 2.5) { m.path = Sim.findPath(e.x, e.z, x, z); m.gx = x; m.gz = z; m.rp = 3 + Math.random() * 2; e.pi = 0; }
    return X.follow(e, m.path, speed, dt);
  }
  const TOP = 20;   // oberes Ende des Saumpfads
  function trailDown(fromZ) { const p = []; for (let z = TOP + 5; z < X.VALLEY.z; z += 5) if (z > fromZ + 1) p.push([Terrain.pathX(z), z]); p.push([Terrain.pathX(X.VALLEY.z), X.VALLEY.z]); return p; }
  function trailUp(off) { const p = []; for (let z = X.VALLEY.z - 5; z > TOP - 1; z -= 5) p.push([Terrain.pathX(z) + off, z]); return p; }
  function edgePoint(ang) {
    for (let k = 0; k < 24; k++) {
      const a = ang + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26;
      for (let r = Terrain.PLAY_R - 3; r > 50; r -= 3) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (Terrain.inPlay(x, z) && !Terrain.isWater(x, z) && !X.blocked(x, z)) return [x, z]; }
    }
    return [0, 60];
  }
  function exitPath(e) {
    if (e.via === 'pfad') return e.z > TOP + 2 ? trailDown(e.z) : Sim.findPath(e.x, e.z, Terrain.pathX(TOP), TOP).concat(trailDown(TOP));
    return Sim.findPath(e.x, e.z, e.hx, e.hz);
  }
  function nearestAgent(x, z, r, ok) {
    let best = null, bd = r;
    for (const a of Sim.S.agents) { if (!canTarget(a) || (ok && !ok(a))) continue; const d = dist2(a.x, a.z, x, z); if (d < bd) { bd = d; best = a; } }
    return best;
  }

  // -------------------------------- Schaden --------------------------------
  function leaveTower(a) { if (a.onTower) { a.x = a.onTower[0]; a.z = a.onTower[1]; delete a.onTower; } }
  function hurtAgent(a, pts, cause) {
    const S = Sim.S; if (!a || !S.agents.includes(a) || isDown(a) || !(pts > 0)) return;
    a.hp = hpA(a) - pts / K.hpAgent;
    Bus.emit('agent:hurt', a, cause);
    if (a.hp > 0) return;
    if (a.base === 'vroni' || a.base === 'sepp') {   // die beiden sterben nie: sie gehen zu Boden und erholen sich
      const back = isWehr(a) ? a.duty : null;
      a.duty = null; leaveTower(a); X.freeAgent(a);
      a.hp = 0.02; a.asleep = false; a.anim = 'idle'; a.status = 'Liegt verwundet am Boden';
      a.duty = { k: 'down', t: K.downTime, back }; a.plan = [];
      Bus.emit('agent:down', a, cause); toast(`${a.name} ist verwundet zu Boden gegangen!`, 'warn');
      return;
    }
    a.duty = null; leaveTower(a); X.freeAgent(a);   // Stelle, Vormerkungen und – über a.home – das Bett werden frei
    S.agents.splice(S.agents.indexOf(a), 1); S.jobT = 0;
    Sim.addStat('kampf.gefallen', 1);
    Bus.emit('agent:dead', a, cause);
    toast(`${a.name} ist ${cause === 'wolf' ? 'von den Wölfen getötet worden' : 'im Kampf gefallen'}.`, 'warn');
  }
  function hurtFoe(f, pts, by) {
    if (!alive(f) || !(pts > 0)) return;
    f.hp -= pts; if (by && by.id) f.ag = by.id;
    Bus.emit('foe:hurt', f);
    if (f.hp <= 0) { f.hp = 0; f.dead = true; }
  }
  const dropPlans = c => { for (const a of Sim.S.agents) if (a.plan.some(st => st.cow === c.id)) { a.plan = []; a.carry = null; } };
  function panic(c) {
    if (c.state !== 'panic') Bus.emit('cow:panic', c);
    c.state = 'panic'; c.t = 6; c.path = [[c.x, c.z]]; c.pi = 0; c.hold = null;
  }
  function hurtCow(c, frac, f) {
    const S = Sim.S;
    c.hp = (c.hp === undefined ? 1 : c.hp) - frac;
    Bus.emit('cow:hurt', c);
    if (c.hp > 0) { if (c.state === 'graze' || c.state === 'wait' || c.state === 'panic') panic(c); return; }
    dropPlans(c); S.cows.splice(S.cows.indexOf(c), 1);
    Sim.addStat('kampf.kuhGerissen', 1);
    Bus.emit('cow:dead', c, f ? f.kind : 'wolf');
    toast(`Die Wölfe haben ${c.name} gerissen!`, 'warn');
    if (!f) return;
    const p = S.kampf.packs[f.pack]; if (p) p.kills = (p.kills || 0) + 1;
    for (const q of S.foes) if (q.kind === 'wolf' && alive(q) && q.state !== 'flee' && (q === f || (q.pack === f.pack && dist2(q.x, q.z, c.x, c.z) < 9))) { q.state = 'eat'; q.t = K.eatTime * (0.8 + Math.random() * 0.4); q.cow = null; }
  }
  function releaseCow(c) {
    c.thief = null;
    if (c.next !== 'gone' && c.state !== 'gone') return;
    const p = X.pasturePoint(c); c.path = Sim.findPath(c.x, c.z, p[0], p[1]); c.pi = 0; c.state = 'path'; c.next = 'graze'; c.hurry = false;
  }
  const dropCow = f => { for (const c of Sim.S.cows) if (c.thief === f.id) releaseCow(c); };

  // ------------------------------ Aufbieten --------------------------------
  function meleeFor(a) {
    const b = a.job && Sim.getB(a.job);
    if (b && b.type === 'holzfaeller') return 'axt';
    if ((b && b.type === 'stall') || a.look === 'hirte') return 'gabel';
    return 'knueppel';
  }
  const eligible = a => !!a && !a.arriving && a.base !== 'vroni' && !isDown(a) && !isWehr(a);
  function muster(who) {
    const S = Sim.S; let n = 0;
    const list = who === 'all' ? S.agents.filter(a => eligible(a) && !a.duty) : [Sim.getA(who)].filter(a => eligible(a) && (!a.duty || a.duty.k === 'turm'));
    for (const a of list) {
      const melee = meleeFor(a);
      a.duty = null; leaveTower(a); X.freeAgent(a);
      let arm = melee;
      if (hasArmory() && S.res.gewehr >= 1) { S.res.gewehr -= 1; arm = 'gewehr'; }
      a.asleep = false; a.plan = []; a.status = 'Hält Wache';
      a.duty = { k: 'wehr', mode: 'guard', x: a.x, z: a.z, foe: null, arm, melee, cd: 0 };
      n++; Bus.emit('kampf:muster', a);
    }
    if (n) S.jobT = 0;
    return n;
  }
  function dismiss(who) {
    const S = Sim.S; let n = 0;
    const list = who === 'all' ? S.agents.filter(isWehr) : [Sim.getA(who)].filter(isWehr);
    for (const a of list) {
      if (a.duty.arm === 'gewehr') S.res.gewehr += 1;
      a.duty = null; a.plan = []; a.anim = 'idle'; a.status = 'Ohne Arbeit';
      n++; Bus.emit('kampf:dismiss', a);
    }
    if (n) S.jobT = 0;
    return n;
  }
  function order(ids, o) {
    const list = (Array.isArray(ids) ? ids : [ids]).map(id => Sim.getA(id)).filter(isWehr);
    if (!list.length || !o) return 0;
    if (o.attack !== undefined) {
      const f = getFoe(o.attack); if (!f) return 0;
      for (const a of list) { const d = a.duty; d.mode = 'attack'; d.foe = f.id; d.path = null; d.cd = Math.max(d.cd || 0, 0.4); }
    } else if (o.move) {
      const cols = Math.ceil(Math.sqrt(list.length)), rows = Math.ceil(list.length / cols), s = 1.9;
      list.forEach((a, i) => { const d = a.duty; d.mode = 'move'; d.foe = null; d.path = null; d.x = o.move[0] + (i % cols - (cols - 1) / 2) * s; d.z = o.move[1] + (Math.floor(i / cols) - (rows - 1) / 2) * s; });
    } else if (o.hold) {
      for (const a of list) { const d = a.duty; d.mode = 'guard'; d.foe = null; d.path = null; d.x = a.x; d.z = a.z; }
    } else return 0;
    Bus.emit('kampf:order', list, o);
    return list.length;
  }

  // Der Sonderauftrag friert den normalen Ablauf ein ({ k: 'wehr' } kennt stepAgent nicht) – bewegt wird im Takt dieses Moduls.
  X.DUTIES.wehr = () => [{ k: 'wehr' }];
  X.DUTIES.down = () => [{ k: 'wehr' }];
  X.DUTIES.turm = a => {
    const b = Sim.getB(a.duty.b);
    if (!b || a.job !== b.id || !Sim.usable(b)) { a.duty = null; leaveTower(a); return null; }
    if (a.onTower) return [X.wait(2)];
    const d = Sim.doorOf(b);
    return [X.go(d[0], d[1], 'Steigt auf den Wachturm'), X.act('turmAuf', { b: b.id })];
  };
  X.ACTIONS.turmAuf = (a, st) => { const b = Sim.getB(st.b); if (b && a.duty && a.duty.k === 'turm') { a.onTower = [a.x, a.z]; a.x = b.x; a.z = b.z; a.status = 'Hält Ausschau'; } };
  X.PLANNERS.wachturm = (a, b) => { const d = Sim.doorOf(b); return dist2(a.x, a.z, d[0], d[1]) > 2 ? [X.go(d[0], d[1], 'Geht zum Wachturm')] : [X.wait(1, 'Hält Ausschau')]; };

  const hitChance = (d, range) => lerp(0.9, 0.55, clamp(d / range, 0, 1));
  function nearestFoe(x, z, r, ok) {
    let best = null, bd = r;
    for (const f of Sim.S.foes) { if (!alive(f) || (ok && !ok(f))) continue; const d = dist2(f.x, f.z, x, z); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  function shoot(a, d, f, w, dist) {
    const S = Sim.S;
    if (!w.free) S.res.munition = Math.max(0, S.res.munition - 1);
    d.cd = w.cd;
    const hit = Math.random() < hitChance(dist, w.range);
    Bus.emit('kampf:shot', a, f, hit);
    if (hit) hurtFoe(f, w.dmg, a);
  }
  function stepWehr(a, dt, S) {
    const d = a.duty; d.cd = Math.max(0, (d.cd || 0) - dt);
    const gun = d.arm === 'gewehr' && S.res.munition >= 1, mw = W[d.melee] || W.knueppel;
    if (d.mode === 'move') {
      a.anim = 'walk'; a.status = 'Rückt vor';
      if (moveTo(a, d, d.x, d.z, K.runSpeed, dt)) { d.mode = 'guard'; d.path = null; a.anim = 'idle'; }
      return;
    }
    let f = null;
    if (d.mode === 'attack') { f = getFoe(d.foe); if (!f) { d.mode = 'guard'; d.foe = null; d.x = a.x; d.z = a.z; d.path = null; } }
    if (!f) {
      // Wachmodus: selbst verteidigen und Feinde in der Nähe angreifen (Nahkämpfer laufen Fliehenden nicht nach)
      f = d.auto && getFoe(d.auto);
      const r = gun ? W.gewehr.range : K.guardRadius;
      if (f && (dist2(f.x, f.z, a.x, a.z) > r + 3 || dist2(f.x, f.z, d.x, d.z) > K.leash + r)) f = null;
      if (!f) f = nearestFoe(a.x, a.z, r, q => gun || ((q.state !== 'flee' || dist2(q.x, q.z, a.x, a.z) < 4) && dist2(q.x, q.z, d.x, d.z) < K.leash));
      if (f && d.auto !== f.id) d.cd = Math.max(d.cd, 0.5);
      d.auto = f ? f.id : null;
    }
    if (f) {
      const dist = dist2(a.x, a.z, f.x, f.z), name = K.foes[f.kind].name, ranged = gun && dist > mw.range;
      const w = ranged ? W.gewehr : mw;
      if (dist <= w.range) {
        face(a, f.x, f.z);
        if (ranged) { a.anim = 'aim'; a.status = `Schießt auf ${f.kind === 'wolf' ? 'einen Wolf' : 'einen ' + name}`; if (d.cd <= 0) shoot(a, d, f, w, dist); }
        else { a.anim = 'chop'; a.status = `Kämpft gegen ${f.kind === 'wolf' ? 'einen Wolf' : 'einen ' + name}`; if (d.cd <= 0) { d.cd = w.cd; Bus.emit('kampf:hit', a, f); hurtFoe(f, w.dmg, a); } }
      } else if (d.mode === 'attack' || !gun) { moveTo(a, d, f.x, f.z, K.runSpeed, dt); a.anim = 'walk'; a.status = 'Greift an'; }
      else { face(a, f.x, f.z); a.anim = 'aim'; a.status = 'Legt an'; }
      return;
    }
    if (dist2(a.x, a.z, d.x, d.z) > 1.2) { moveTo(a, d, d.x, d.z, BALANCE.walkSpeed, dt); a.anim = 'walk'; a.status = 'Kehrt auf den Posten zurück'; }
    else { a.anim = 'idle'; a.status = d.arm === 'gewehr' && !gun ? 'Hält Wache (keine Munition!)' : 'Hält Wache'; d.path = null; }
  }
  function stepTurm(a, dt, S) {
    const d = a.duty, b = Sim.getB(d.b);
    if (!b || a.job !== b.id || !Sim.usable(b)) { a.duty = null; leaveTower(a); a.plan = []; return; }
    d.cd = Math.max(0, (d.cd || 0) - dt);
    const w = S.res.munition >= 1 ? W.turm : W.steine;
    const f = S.foes.length ? nearestFoe(a.x, a.z, w.range) : null;
    if (!f) { a.status = 'Hält Ausschau'; return; }
    face(a, f.x, f.z); a.anim = 'aim'; a.status = w.free ? 'Wirft Steine vom Turm' : 'Schießt vom Turm';
    if (d.cd <= 0) shoot(a, d, f, w, dist2(a.x, a.z, f.x, f.z) * 0.8);
  }

  // -------------------------------- Feinde ---------------------------------
  function spawn(kind, n, opt) {
    const S = Sim.S, def = K.foes[kind]; opt = opt || {};
    if (!def || !(n > 0)) return [];
    if (opt.warn > 0) { S.kampf.pending = { kind, n, t: opt.warn, from: opt.from || null, x: opt.x, z: opt.z, goal: opt.goal || null }; announce(kind, opt.warn); return []; }
    const via = opt.from || (kind === 'wolf' ? 'wald' : kind === 'soeldner' ? 'pfad' : Math.random() < 0.5 ? 'pfad' : 'wald');
    const here = opt.x !== undefined, pack = S.kampf.packId++, out = [];
    const base = here ? [opt.x, opt.z] : edgePoint(Math.random() * TAU);
    const home = here ? edgePoint(Math.atan2(opt.x, opt.z)) : base;
    for (let i = 0; i < n; i++) {
      const f = { id: S.nextId++, kind, x: 0, z: 0, hd: 0, hp: def.hp, max: def.hp, state: 'main', anim: 'idle', cd: 1 + Math.random(), pack, via, hx: home[0], hz: home[1], pi: 0, ox: (i % 3 - 1) * 1.2 };
      if (!here && via === 'pfad') {
        f.x = Terrain.pathX(X.VALLEY.z) + (i % 2 ? 0.9 : -0.9); f.z = X.VALLEY.z + Math.floor(i / 2) * 2.4; f.hd = Math.PI;
        f.state = 'come'; f.in = trailUp(i % 2 ? 0.9 : -0.9);
      } else {
        const a = Math.random() * TAU, r = i ? 1.5 + Math.random() * 3 : 0;
        f.x = base[0] + Math.sin(a) * r; f.z = base[1] + Math.cos(a) * r;
        if (X.blocked(f.x, f.z)) { f.x = base[0]; f.z = base[1]; }
        f.hd = Math.atan2(-f.x, -f.z);
      }
      if (kind === 'soeldner') { f.gun = i % 3 === 2; if (i === 0) f.role = 'plunder'; }
      if (kind === 'dieb') f.want = opt.goal || (i % 2 ? 'loot' : 'cow');
      S.foes.push(f); out.push(f); Bus.emit('foe:add', f);
    }
    S.kampf.packs[pack] = { kind, n, lost: 0, t: 0 };
    Sim.addStat('kampf.ueberfaelle', 1);
    Bus.emit('raid:start', kind, n, out);
    if (!opt.quiet) toast(kind === 'wolf' ? 'Wölfe auf der Alm! Biete die Knechte auf und bring die Kühe in den Stall.' : kind === 'dieb' ? 'Viehdiebe schleichen um die Alm!' : 'Söldner überfallen die Alm!', 'warn');
    return out;
  }
  function announce(kind, lead) {
    const tw = towerManned() ? 'Der Turmwächter schlägt Alarm: ' : '';
    toast(kind === 'wolf' ? `${tw}Wolfsgeheul im Wald – ein Rudel schleicht heran! Kühe in den Stall, Feuer schüren!`
      : kind === 'dieb' ? `${tw}Zwielichtige Gestalten nähern sich der Alm – Viehdiebe!`
      : `${tw}Waffengeklirr vom Saumpfad – Söldner ziehen herauf! Biete die Knechte auf!`, 'warn');
    Bus.emit('raid:warn', kind, lead);
  }
  function attacker(f, r) {
    if (!f.ag) return null;
    const a = Sim.getA(f.ag);
    if (!a) { f.ag = null; return null; }
    return canTarget(a) && dist2(a.x, a.z, f.x, f.z) <= r ? a : null;
  }
  function fight(f, a, dt, def, moveAnim) {
    const d = dist2(f.x, f.z, a.x, a.z), g = f.gun && def.gun;
    if (g && d <= g.range && d > 3) {
      face(f, a.x, a.z); f.anim = 'aim';
      if (f.cd <= 0) { f.cd = g.cd; const hit = Math.random() < g.hit; Bus.emit('kampf:shot', f, a, hit); if (hit) hurtAgent(a, g.dmg, f.kind); }
    } else if (d > def.range) { moveTo(f, f, a.x, a.z, def.speed, dt); f.anim = moveAnim; }
    else {
      face(f, a.x, a.z); f.anim = f.kind === 'wolf' ? 'bite' : 'chop';
      if (f.cd <= 0) { f.cd = def.cd; Bus.emit('kampf:hit', f, a); hurtAgent(a, def.dmg, f.kind); }
    }
  }
  function takeLoot(f, S, plunder) {
    const loot = [];
    if (plunder) { const n = Math.floor(S.res.taler * K.plunder); if (n > 0) { S.res.taler -= n; loot.push({ res: 'taler', n }); } }
    const goods = Object.keys(BALANCE.prices).filter(k => k !== 'milch' && S.res[k] >= 1).sort((a, b) => BALANCE.prices[b] - BALANCE.prices[a]);
    if (goods.length) { const k = goods[0], n = Math.min(Math.floor(S.res[k]), plunder ? 10 : 3 + Math.floor(Math.random() * 4)); S.res[k] -= n; loot.push({ res: k, n }); }
    else if (!plunder) { const n = Math.min(Math.floor(S.res.taler), 8 + Math.floor(Math.random() * 10)); if (n > 0) { S.res.taler -= n; loot.push({ res: 'taler', n }); } }
    if (!loot.length) return;
    f.loot = (f.loot || []).concat(loot);
    Bus.emit('kampf:loot', f, loot);
    toast(`${plunder ? 'Die Söldner plündern das Almhaus' : 'Ein Dieb hat das Almhaus bestohlen'}: ${loot.map(l => `${l.n} ${RES[l.res].name}`).join(', ')} – stell ihn, bevor er entkommt!`, 'warn');
  }
  const cowOk = c => c.state !== 'inStall' && c.state !== 'gone' && !nearFire(c.x, c.z);

  function stepWolf(f, dt, S, def, pack) {
    if (f.state === 'eat') { f.anim = 'bite'; f.t -= dt; if (f.t <= 0 || attacker(f, 9)) { f.state = 'main'; if (f.t <= 0 && pack.kills >= Math.max(1, Math.floor(pack.n / 2))) pack.flee = true; } return; }
    let a = attacker(f, 9);
    if (a && nearFire(a.x, a.z)) a = null;
    if (!a) {
      let c = f.cow && S.cows.find(q => q.id === f.cow);
      if (c && !cowOk(c)) c = null;
      if (!c) { let bd = 1e9; for (const q of S.cows) if (cowOk(q)) { const d = dist2(q.x, q.z, f.x, f.z); if (d < bd) { bd = d; c = q; } } }
      f.cow = c ? c.id : null;
      if (c) {
        if (dist2(c.x, c.z, f.x, f.z) > def.range) { moveTo(f, f, c.x, c.z, def.speed, dt); f.anim = 'run'; }
        else { face(f, c.x, c.z); f.anim = 'bite'; if (f.cd <= 0) { f.cd = def.cd; Bus.emit('kampf:hit', f, c); hurtCow(c, K.cowBite, f); } }
        return;
      }
      a = nearestAgent(f.x, f.z, 14, q => !nearFire(q.x, q.z));
    }
    if (a) { fight(f, a, dt, def, 'run'); return; }
    // nichts zu holen: ums Gehöft streichen
    f.wt = (f.wt || 0) - dt;
    if (!f.wp || f.wt <= 0 || dist2(f.x, f.z, f.wp[0], f.wp[1]) < 2) {
      const c = X.nearestB('stall', f.x, f.z) || X.nearestB('almhaus', f.x, f.z) || { x: 0, z: 0 };
      f.wp = [f.x, f.z]; f.wt = 5 + Math.random() * 6;
      for (let i = 0; i < 8; i++) { const an = Math.random() * TAU, r = 20 + Math.random() * 22, x = c.x + Math.sin(an) * r, z = c.z + Math.cos(an) * r; if (Terrain.inPlay(x, z) && !X.blocked(x, z) && !nearFire(x, z)) { f.wp = [x, z]; break; } }
    }
    f.anim = moveTo(f, f, f.wp[0], f.wp[1], def.speed * 0.45, dt) ? 'idle' : 'walk';
  }
  function stepDieb(f, dt, S, def) {
    if (f.state === 'drive') {
      const c = S.cows.find(q => q.id === f.cow);
      if (!c || c.thief !== f.id || c.next !== 'gone') { f.cow = null; f.state = 'flee'; f.out = null; return; }
      const bx = c.x - Math.sin(c.hd) * 1.9, bz = c.z - Math.cos(c.hd) * 1.9;
      if (dist2(f.x, f.z, bx, bz) > 0.7) { moveTo(f, f, bx, bz, def.speed, dt); f.anim = 'walk'; } else { f.anim = 'idle'; face(f, c.x, c.z); }
      return;
    }
    if (f.state === 'loot') { f.anim = 'gather'; f.t -= dt; if (f.t <= 0) { takeLoot(f, S, false); f.state = 'flee'; f.out = null; } return; }
    if (!f.goal) {
      let c = null, bd = 1e9;
      if (f.want !== 'loot') for (const q of S.cows) if (q.state !== 'inStall' && q.state !== 'gone' && !q.thief) { const d = dist2(q.x, q.z, f.x, f.z); if (d < bd) { bd = d; c = q; } }
      if (c) { f.goal = 'cow'; f.cow = c.id; }
      else if (X.nearestB('almhaus', f.x, f.z) && !f.loot) { f.goal = 'loot'; f.want = 'loot'; }
      else { f.state = 'flee'; f.out = null; return; }
    }
    if (f.goal === 'cow') {
      const c = S.cows.find(q => q.id === f.cow);
      if (!c || c.state === 'inStall' || c.state === 'gone' || (c.thief && c.thief !== f.id)) { f.goal = null; f.cow = null; f.want = f.tried ? 'loot' : f.want; f.tried = true; return; }
      if (dist2(c.x, c.z, f.x, f.z) > 2.3) { moveTo(f, f, c.x, c.z, def.speed, dt); f.anim = 'walk'; return; }
      dropPlans(c); c.thief = f.id; c.hold = null; c.moving = false;
      c.path = exitPath({ x: c.x, z: c.z, via: f.via, hx: f.hx, hz: f.hz }); c.pi = 0; c.state = 'path'; c.next = 'gone'; c.hurry = false;
      f.state = 'drive'; f.path = null;
      toast(`Ein Viehdieb treibt ${c.name} davon!`, 'warn');
      return;
    }
    const alm = X.nearestB('almhaus', f.x, f.z);
    if (!alm) { f.state = 'flee'; f.out = null; return; }
    const d = Sim.doorOf(alm);
    if (dist2(f.x, f.z, d[0] + f.ox, d[1]) > 1.6) { moveTo(f, f, d[0] + f.ox, d[1], def.speed, dt); f.anim = 'walk'; }
    else { f.state = 'loot'; f.t = K.lootTime; face(f, alm.x, alm.z); }
  }
  function stepSoeldner(f, dt, S, def, pack) {
    pack.on = true;
    const a = attacker(f, 32) || nearestAgent(f.x, f.z, def.aggro);
    if (a) { fight(f, a, dt, def, 'walk'); return; }
    if (f.state === 'loot') { f.anim = 'gather'; f.t -= dt; if (f.t <= 0) { takeLoot(f, S, true); f.state = 'main'; f.role = null; } return; }
    if (f.role === 'plunder') {
      const alm = X.nearestB('almhaus', f.x, f.z);
      if (alm) {
        const d = Sim.doorOf(alm);
        if (dist2(f.x, f.z, d[0], d[1]) > 1.6) { moveTo(f, f, d[0], d[1], def.speed, dt); f.anim = 'walk'; } else { f.state = 'loot'; f.t = K.lootTime; face(f, alm.x, alm.z); }
        return;
      }
      f.role = null;
    }
    let b = f.b && Sim.getB(f.b);
    if (b && Sim.hpOf(b) <= K.razeTo) b = null;
    if (!b) {
      let bd = 1e9;
      for (const q of S.buildings) { if (q.prog < 1 || BUILDINGS[q.type].open || Sim.hpOf(q) <= K.razeTo) continue; const dd = dist2(q.x, q.z, f.x, f.z); if (dd < bd) { bd = dd; b = q; } }
      f.b = b ? b.id : null; f.fire = !!b && Math.random() < K.igniteChance;
    }
    if (!b) { const q = nearestAgent(f.x, f.z, 400); if (q) fight(f, q, dt, def, 'walk'); else pack.flee = true; return; }
    const d = Sim.doorOf(b);
    if (dist2(f.x, f.z, d[0] + f.ox, d[1]) > 2) { moveTo(f, f, d[0] + f.ox, d[1], def.speed, dt); f.anim = 'walk'; return; }
    face(f, b.x, b.z); f.anim = 'chop';
    if (f.fire) { f.fire = false; Bus.emit('kampf:brand', f, b); if (Sim.events && Sim.events.ignite) Sim.events.ignite(b.id); }
    if (f.cd <= 0) { f.cd = K.buildCd; Bus.emit('kampf:hit', f, b); Sim.damage(b.id, K.buildDmg, 'soeldner'); }
  }
  function stepFoe(f, dt, S) {
    const def = K.foes[f.kind], pack = S.kampf.packs[f.pack] || {};
    f.cd = Math.max(0, (f.cd || 0) - dt);
    if (f.state === 'come') {
      f.anim = 'walk';
      if (X.follow(f, f.in, def.speed * 1.15, dt) || f.hp < f.max) { f.state = 'main'; f.in = null; f.path = null; f.pi = 0; }
      else return;
    }
    if (f.state !== 'flee') {
      let flee = !!pack.flee || (def.flee && f.hp < f.max * def.flee);
      if (f.kind === 'dieb' && !flee) flee = f.hp < f.max || Sim.S.agents.some(a => isWehr(a) && dist2(a.x, a.z, f.x, f.z) < K.scare);
      if (flee) { dropCow(f); f.state = 'flee'; f.out = null; f.cow = null; }
    }
    if (f.state === 'flee') {
      if (!f.out) { f.out = exitPath(f); f.pi = 0; }
      f.anim = f.kind === 'wolf' ? 'run' : 'walk';
      if (X.follow(f, f.out, def.speed * (def.fleeK || 1), dt)) f.gone = true;
      return;
    }
    if (f.kind === 'wolf') {
      stepWolf(f, dt, S, def, pack);
      const fb = nearFire(f.x, f.z);   // Wölfe scheuen das Feuer: am Rand des Lichtkreises entlangdrücken
      if (fb) {
        const dx = f.x - fb.x, dz = f.z - fb.z, d = Math.hypot(dx, dz) || 1, push = Math.min(K.fireRadius - d, 9 * dt);
        f.side = f.side || (Math.random() < 0.5 ? -1 : 1);
        f.x += dx / d * push - dz / d * f.side * def.speed * 0.8 * dt; f.z += dz / d * push + dx / d * f.side * def.speed * 0.8 * dt;
        f.path = null; f.anim = 'run';
      }
    } else if (f.kind === 'dieb') stepDieb(f, dt, S, def);
    else stepSoeldner(f, dt, S, def, pack);
  }

  // Kämpfer stehen nicht ineinander: sanft auseinanderschieben (nie in Gebäude hinein)
  function spread(list, r) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]; let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d < 0.01) { const an = (i * 2.4 + j) % TAU; dx = Math.sin(an); dz = Math.cos(an); } else { dx /= d; dz /= d; }
      const p = (r - d) * 0.25;
      if (!X.blocked(a.x - dx * p, a.z - dz * p)) { a.x -= dx * p; a.z -= dz * p; }
      if (!X.blocked(b.x + dx * p, b.z + dz * p)) { b.x += dx * p; b.z += dz * p; }
    }
  }

  // --------------------------------- Takt ----------------------------------
  const fresh = () => ({ next: K.grace, kind: null, pending: null, packs: {}, packId: 1 });
  Sim.hooks.newGame.push(S => { S.foes = []; S.kampf = fresh(); });
  Sim.hooks.migrate.push(S => {
    if (!Array.isArray(S.foes)) S.foes = [];
    if (!S.kampf || typeof S.kampf !== 'object') S.kampf = fresh();
    const k = S.kampf, f = fresh();
    for (const key in f) if (k[key] === undefined) k[key] = f[key];
  });
  function rollKind(S) {
    const c = K.chance; let r = Math.random() * (c.wolf + c.dieb + c.soeldner);
    if ((r -= c.wolf) < 0) return 'wolf';
    if ((r -= c.dieb) < 0 || S.day < K.soeldnerFromDay) return 'dieb';
    return 'soeldner';
  }
  function raidSize(kind, S) {
    if (kind === 'wolf') return 2 + Math.floor(Math.random() * 2) + Math.min(2, Math.floor(S.cows.length / 6));
    if (kind === 'dieb') return 1 + Math.floor(Math.random() * 3);
    return clamp(3 + Math.floor(S.agents.length / 5), 3, 8);
  }
  function update(dt, S) {
    const k = S.kampf; if (!k || !S.foes) return;
    // Zufällige Überfälle: nur im Endlosspiel, nach der Schonfrist, nie zwei zugleich
    if (S.mode === 'endless' && !k.pending && !S.foes.length) {
      // kein Überfall, solange eine Katastrophe des Ereignismoduls läuft oder droht – und danach erst eine Atempause
      if (Sim.events && Sim.events.busy && Sim.events.busy()) k.next = Math.max(k.next, K.afterEvent);
      k.next -= dt;
      if (k.next <= 0) {
        if (!k.kind) k.kind = rollKind(S);
        // Das Rudel kommt in der Abenddämmerung – bevor die Hirten das Vieh um 21 Uhr eintreiben – oder nachts
        if (k.kind !== 'wolf' || X.isNight() || S.clock >= 18.5) {
          const kind = k.kind, lead = K.warn[kind] + (towerManned() ? K.towerWarn : 0);
          k.kind = null; k.next = lerp(K.interval[0], K.interval[1], Math.random());
          spawn(kind, raidSize(kind, S), { warn: lead });
        }
      }
    }
    if (k.pending) { k.pending.t -= dt; if (k.pending.t <= 0) { const p = k.pending; k.pending = null; spawn(p.kind, p.n, { from: p.from || undefined, x: p.x === null ? undefined : p.x, z: p.z === null ? undefined : p.z, goal: p.goal || undefined }); } }

    const night = X.isNight();
    slowT -= dt;
    const slow = slowT <= 0; if (slow) slowT = 0.5;
    if (slow) {
      for (const b of S.buildings) {   // Turmwächter: Dienst rund um die Uhr
        if (b.type !== 'wachturm' || !b.worker || !Sim.usable(b)) continue;
        const a = Sim.getA(b.worker);
        if (a && !a.duty && !a.arriving) { a.duty = { k: 'turm', b: b.id, cd: 0 }; a.plan = []; a.asleep = false; }
      }
      if (S.res.gewehr >= 1 && hasArmory()) for (const a of S.agents) {   // Gewehre nachträglich ausgeben
        if (S.res.gewehr < 1) break;
        if (isWehr(a) && a.duty.arm !== 'gewehr') { S.res.gewehr -= 1; a.duty.arm = 'gewehr'; Bus.emit('kampf:arm', a); }
      }
    }
    for (let i = S.agents.length - 1; i >= 0; i--) {
      const a = S.agents[i], d = a.duty;
      if (d && d.k === 'wehr') stepWehr(a, dt, S);
      else if (d && d.k === 'down') {
        d.t -= dt; a.anim = 'idle'; a.status = 'Liegt verwundet am Boden'; a.hp = Math.min(0.4, hpA(a) + dt * 0.4 / K.downTime);
        if (d.t <= 0) {
          a.duty = d.back || null; a.plan = []; a.status = 'Rappelt sich wieder auf';
          if (a.duty) { a.duty.mode = 'guard'; a.duty.x = a.x; a.duty.z = a.z; a.duty.path = null; }
          Bus.emit('agent:up', a);
        }
        continue;
      } else if (a.onTower) { if (d && d.k === 'turm') stepTurm(a, dt, S); else leaveTower(a); }
      if (a.plan.length && a.plan[0].k === 'wehr' && !(a.duty && (a.duty.k === 'wehr' || a.duty.k === 'down'))) a.plan = [];
      if (a.hp !== undefined) {   // Erholung: im Schlaf zu Hause und nachts schneller
        a.hp += dt * K.heal * (a.asleep ? K.healHome : 1) * (night ? 1.5 : 1);
        if (a.hp >= 1) delete a.hp;
      }
    }
    for (const c of S.cows) if (c.hp !== undefined) { c.hp += dt / 150; if (c.hp >= 1) delete c.hp; }
    if (!S.foes.length) return;

    refreshFires();
    for (const id in k.packs) {
      const p = k.packs[id]; p.t += dt;
      if (p.kind === 'wolf') { if (night) p.night = true; else if (p.night || p.t > K.wolfStay) p.flee = true; if (p.lost >= Math.ceil(p.n / 2)) p.flee = true; }
      else if (p.kind === 'soeldner') { if (p.on) p.rt = (p.rt || 0) + dt; if (p.rt > K.raidTime || p.lost >= Math.ceil(p.n * 0.6)) p.flee = true; }
      else if (p.t > 300) p.flee = true;
    }
    for (let i = 0; i < S.foes.length; i++) { const f = S.foes[i]; if (alive(f)) stepFoe(f, dt, S); }
    spread(S.foes.filter(f => alive(f) && f.state !== 'come' && f.state !== 'flee'), 0.95);
    spread(S.agents.filter(a => isWehr(a) && a.duty.mode !== 'move' && a.anim !== 'idle'), 0.9);
    if (slow) for (const c of S.cows) {   // Kühe geraten in Panik, wenn Wölfe nahe sind (am Feuer bleiben sie ruhig)
      if ((c.state !== 'graze' && c.state !== 'wait') || nearFire(c.x, c.z)) continue;
      if (S.foes.some(f => f.kind === 'wolf' && f.state !== 'flee' && dist2(f.x, f.z, c.x, c.z) < K.panicRadius)) panic(c);
    }
    // gestohlene Kühe, die den Kartenrand erreicht haben
    for (let i = S.cows.length - 1; i >= 0; i--) {
      const c = S.cows[i];
      if (c.state === 'gone') {
        const f = S.foes.find(q => q.id === c.thief); if (f) f.gone = true;
        S.cows.splice(i, 1); Sim.addStat('kampf.kuhGestohlen', 1);
        Bus.emit('cow:stolen', c); toast(`${c.name} ist gestohlen worden!`, 'warn');
      } else if (c.thief && !getFoe(c.thief)) releaseCow(c);
    }
    // Gefallene und Entkommene austragen
    for (let i = S.foes.length - 1; i >= 0; i--) {
      const f = S.foes[i]; if (alive(f)) continue;
      S.foes.splice(i, 1); dropCow(f);
      const p = k.packs[f.pack];
      if (f.dead) {
        if (p) p.lost++;
        if (f.loot) { for (const l of f.loot) S.res[l.res] = (S.res[l.res] || 0) + l.n; toast(`Beute zurückerobert: ${f.loot.map(l => `${l.n} ${RES[l.res].name}`).join(', ')}.`, 'good'); }
        Sim.addStat('kampf.' + f.kind, 1); Bus.emit('foe:dead', f);
      } else {
        if (f.loot) Sim.addStat('kampf.geraubt', f.loot.reduce((s, l) => s + l.n, 0));
        if (p) p.gone = (p.gone || 0) + 1;
        Sim.addStat('kampf.vertrieben', 1); Bus.emit('foe:gone', f);
      }
      if (p && !S.foes.some(q => q.pack === f.pack)) {
        delete k.packs[f.pack];
        Bus.emit('raid:over', p.kind, p);
        const all = p.lost >= p.n;
        toast(p.kind === 'wolf' ? (all ? 'Das Wolfsrudel ist erlegt.' : 'Die Wölfe sind in den Wald zurückgewichen.')
          : p.kind === 'dieb' ? (all ? 'Die Viehdiebe sind gestellt.' : 'Die Viehdiebe sind abgezogen.')
          : (all ? 'Die Söldner sind geschlagen!' : 'Die Söldner ziehen ab.'), all ? 'good' : undefined);
      }
    }
  }
  Sim.hooks.update.push(update);

  return { spawn, muster, dismiss, order, foes: () => Sim.S.foes, threat: () => Sim.S.foes.length > 0, pending: () => Sim.S.kampf.pending,
    wehr: () => Sim.S.agents.filter(isWehr), isWehr, hpOf: hpA, weaponOf, meleeFor, eligible, hurtAgent, hurtFoe, hasArmory, towerManned,
    nearFire: (x, z) => { refreshFires(); return nearFire(x, z); } };
})();
