// ---------------------------------------------------------------------------
// UNHEIMLICHE NÄCHTE (Logik) – Easter Egg „Zombie Survival“.
// Kein DOM, kein three.js – Darstellung, Klang und Bedienung stehen in 6b_zombie_view.js.
//
// Tagsüber ist die Alm wie immer. Jede Nacht steigen Untote aus dem Wald und vom Friedhof bei der Kapelle,
// von Nacht zu Nacht mehr und zähere. Sie jagen, wer noch draußen ist, rütteln an den Häusern (unter 50 %
// Zustand ist ein Haus aufgebrochen – dann sind auch die Schlafenden nicht mehr sicher), scheuen brennende
// Feuerstellen (nur der Untote Senner nicht – ihn bremst der Feuerschein bloß) und zerfallen im Morgengrauen. Wer fällt, steht in der nächsten Nacht als Untoter wieder auf,
// wenn er nicht bestattet wurde. Verloren ist, wenn niemand mehr steht (alle Knechte tot, Vroni und Sepp am Boden).
//
// Die Untoten liegen in einem eigenen Zustand (S.zombies) mit eigener kleiner KI. Vom Kampfmodul (22_kampf.js)
// wird nur die öffentliche API benutzt: hurtAgent, die Waffen aus BALANCE.kampf.weapons und die Sonderaufträge
// 'wehr' / 'turm' – Wehrleute und Turmwächter greifen Untote hier im Modul an (gleiche Waffen, gleiche Abklingzeit a.duty.cd).
//
// Öffentliche API  Sim.zombie
//   enabled()             läuft der Modus in diesem Spielstand? (nur im Endlosspiel)
//   enable(an)            Modus für den laufenden Spielstand setzen (Tests, Missionen)
//   prefer(an)            Schalter aus den Einstellungen: gilt für das NÄCHSTE neu begonnene Endlosspiel
//   night()               Nummer der laufenden bzw. zuletzt begonnenen Nacht (0 = noch keine)
//   survived()            Zahl der überstandenen Nächte            best()   Bestwert dieses Spielstands
//   isOver()              ist die Alm gefallen?
//   list()                S.zombies
//   wave(n, opt)          Untote sofort erscheinen lassen (auch außerhalb des Modus, nie im Titelbild). opt: { x, z } genauer Ort,
//                         { from: 'wald' | 'friedhof' }, { kind: 'schlurfer' | 'laeufer' | 'senner' }, { night: k } Mischung wie in Nacht k,
//                         { day: true } zerfallen nicht im Tageslicht, { quiet } ohne Meldung. Liefert die neuen Untoten.
//   waveSize(k)           Größe der Welle in Nacht k
//   hurt(z, punkte, von)  Schaden an einem Untoten
//   attack(ids, zId)      aufgebotene Wehrleute auf einen Untoten ansetzen. Liefert die Anzahl.
//   fallen()              Gefallene, die noch unbestattet daliegen ([{ aid, name, x, z, night }])
//   bury(aid)             Gefallenen bestatten (kostet BALANCE.zombie.buryCost) → true/false. Mit Kadaver-Modul (Sim.kadaver)
//                         entscheidet stattdessen dessen Liste: wer dort nicht mehr liegt, gilt als bestattet.
//   nearFire(x, z)        brennende Feuerstelle, deren Schein die Untoten hier fernhält (oder null)
//   status()              Zeile für die Anzeige, z. B. „Nacht 4 – 17 Untote“ ('' = Modus aus)
//
// Bus-Ereignisse
//   zombie:dusk (kommendeNacht)        Vorwarnung in der Dämmerung
//   zombie:night (nacht, anzahl)       die Nacht beginnt, anzahl = Größe der Welle
//   zombie:dawn (nacht, überstanden)   Morgengrauen, die Nacht ist überstanden
//   zombie:risen (z, gefallener)       ein Gefallener steht wieder auf
//   zombie:over (überstanden, nacht)   die Alm ist gefallen
//   zombie:add (z) · zombie:hurt (z) · zombie:dead (z) · zombie:gone (z – zerfallen) · zombie:fallen (eintrag) · zombie:buried (eintrag)
//   Treffer und Schüsse laufen über die Ereignisse des Kampfmoduls: kampf:hit (von, auf) · kampf:shot (von, auf, treffer)
//
// Zustand (alles JSON in Sim.S)
//   S.zombies = [{ id, kind, x, z, hd, hp, max, state: 'rise'|'hunt'|'dust', anim, cd, t, ag, b, name, risen, day, … }]
//   S.zombie  = { on, night, survived, best, phase: 'day'|'night', nt, pulse, queue: [Art, …], fallen: [], graves: [{ x, z, name }], over, warnDay }
//   Wehrleute: a.duty.zt (Ziel-Untoter), a.duty.zp (Posten, auf den er danach zurückkehrt), a.duty.zf (vom Spieler befohlen), a.duty.zr (Posten, solange er dorthin zurückläuft)
//   Statistik (Sim.stat): zombie.erlegt, zombie.gefallen, zombie.auferstanden, zombie.bestattet
// ---------------------------------------------------------------------------
BALANCE.zombie = {
  duskWarn: 19.5,                // Uhrzeit der Vorwarnung („Die Sonne sinkt …“)
  base: 3, perNight: 2, max: 36, // Größe der Welle: base + perNight × (Nacht − 1), höchstens max
  pulses: [[0, 0.5], [22, 0.3], [44, 0.2]],   // Schübe je Nacht: [Sekunden nach Einbruch der Nacht, Anteil der Welle]
  graveShare: 0.35,              // Anteil, der vom Friedhof bei der Kapelle kommt (sonst aus dem Wald)
  spawnR: [40, 58],              // Abstand der Waldrand-Punkte vom Almhaus
  runnerFrom: 3, runnerShare: 0.12, runnerMax: 0.45,   // Läufer ab dieser Nacht; Anteil wächst je Nacht
  sennerFrom: 5, sennerEvery: 3, // Untoter Senner ab dieser Nacht, alle … Nächte einer mehr
  riseTime: 3.5,                 // so lange wühlen sie sich aus der Erde
  aggro: 17,                     // in diesem Umkreis wittern sie Bewohner
  fireRadius: 13,                // Schein einer brennenden Feuerstelle, den sie nicht betreten
  breach: 0.5, razeTo: 0.3, buildCd: 2,   // Haus unter „breach“ ist aufgebrochen; tiefer als „razeTo“ rütteln sie es nicht
  raidSlow: 0.6, eventSlow: 0.5, // im Modus laufen die Uhren für Überfälle und Katastrophen um diesen Anteil langsamer
  buryCost: { bretter: 1 },      // ein Kreuz fürs Grab
  kinds: {
    schlurfer: { name: 'Schlurfer', hp: 45, dmg: 8, range: 1.8, cd: 1.5, speed: 1.9, bdmg: 0.004 },
    laeufer:   { name: 'Läufer', hp: 30, dmg: 6, range: 1.8, cd: 1.0, speed: 4.3, bdmg: 0.003 },
    senner:    { name: 'Untoter Senner', hp: 220, dmg: 20, range: 2.1, cd: 2.0, speed: 1.6, bdmg: 0.02, fearless: 0.5 },   // scheut kein Feuer, wird im Schein nur langsamer
  },
};

Sim.zombie = (() => {
  const X = Sim.X, Z = BALANCE.zombie, KINDS = Z.kinds;
  let pref = false, slowT = 0, fireList = [], sleepers = {}, idle = true;
  const alive = z => !!z && !z.dead && !z.gone;
  const toast = (t, kind) => Bus.emit('toast', t, kind);
  const face = (e, x, z) => { e.hd = Math.atan2(x - e.x, z - e.z); };
  const enabled = () => { const S = Sim.S; return !!S && !!S.zombie && S.zombie.on === true && S.mode === 'endless'; };
  const isDown = a => !!a.duty && a.duty.k === 'down';
  const getZ = id => { const z = Sim.S.zombies.find(q => q.id === id); return alive(z) ? z : null; };
  const nights = n => `${n} ${n === 1 ? 'Nacht' : 'Nächte'}`;

  // --------------------------------- Feuer ---------------------------------
  function refreshFires(S) {
    fireList = Sim.komfort && Sim.komfort.fires ? Sim.komfort.fires() : S.buildings.filter(b => b.type === 'feuerstelle' && b.prog >= 1 && b.lit === true);
  }
  const nearFire = (x, z) => { for (const b of fireList) if (dist2(b.x, b.z, x, z) < Z.fireRadius) return b; return null; };
  // Wer wach und draußen ist, kann gejagt werden – am Feuer, auf dem Turm und im Bett nicht
  const canTarget = (a, def) => !!a && !a.arriving && !a.asleep && !X.imHaus(a) && !a.onTower && !isDown(a) && ((def && def.fearless) || !nearFire(a.x, a.z));
  const shelterOf = a => (X.imHaus(a) && Sim.getB(a.plan[0].drin)) || (a.home && Sim.getB(a.home)) || Sim.depot(a.x, a.z);
  function refreshSleepers(S) {
    sleepers = {};
    for (const a of S.agents) if ((a.asleep || X.imHaus(a)) && !isDown(a)) { const b = shelterOf(a); if (b) (sleepers[b.id] || (sleepers[b.id] = [])).push(a); }
  }
  const hurtAgent = (a, pts) => { if (Sim.kampf) Sim.kampf.hurtAgent(a, pts, 'zombie'); };

  // -------------------------------- Bewegung -------------------------------
  function moveTo(e, x, z, speed, dt) {
    e.rp = (e.rp || 0) - dt;
    if (!e.path || e.rp <= 0 || dist2(e.gx, e.gz, x, z) > 2.5) { e.path = X.pathRaw(e.x, e.z, x, z); e.gx = x; e.gz = z; e.rp = 3 + Math.random() * 2; e.pi = 0; }
    return X.follow(e, e.path, speed, dt, 1, true);
  }
  const centre = S => { const b = S.buildings.find(q => q.type === 'almhaus'); return b ? [b.x, b.z] : [0, 0]; };
  const free = (x, z) => Terrain.inPlay(x, z) && !Terrain.isWater(x, z) && !X.blocked(x, z) && !nearFire(x, z);
  function forestPoint(S) {
    const c = centre(S);
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * TAU, r = lerp(Z.spawnR[0], Z.spawnR[1], Math.random()), x = c[0] + Math.sin(a) * r, z = c[1] + Math.cos(a) * r;
      if (free(x, z) && !S.buildings.some(b => dist2(b.x, b.z, x, z) < 14)) return [x, z];
    }
    for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, r = 20 + Math.random() * 40, x = c[0] + Math.sin(a) * r, z = c[1] + Math.cos(a) * r; if (free(x, z)) return [x, z]; }
    return [c[0], c[1] + 30];
  }
  function gravePoint(S) {
    const k = S.buildings.find(b => b.type === 'kapelle' && b.prog >= 1); if (!k) return null;
    for (let i = 0; i < 20; i++) { const a = Math.random() * TAU, r = 6 + Math.random() * 5, x = k.x + Math.sin(a) * r, z = k.z + Math.cos(a) * r; if (free(x, z)) return [x, z]; }
    return null;
  }

  // ------------------------------- Erscheinen ------------------------------
  function spawnOne(S, kind, x, z, extra) {
    const def = KINDS[kind];
    const u = Object.assign({ id: S.nextId++, kind, x, z, hd: Math.random() * TAU, hp: def.hp, max: def.hp, state: 'rise', t: Z.riseTime * (0.6 + Math.random() * 0.8),
      anim: 'rise', cd: 1 + Math.random(), pi: 0, ox: (S.nextId % 3 - 1) * 1.1 }, extra);
    S.zombies.push(u); Bus.emit('zombie:add', u);
    return u;
  }
  // Ein Trupp erscheint um einen Punkt verstreut
  function spawnGroup(S, kinds, opt) {
    const out = [];
    let p = null, left = 0;
    for (const kind of kinds) {
      if (!KINDS[kind]) continue;
      if (opt.x !== undefined) p = [opt.x, opt.z];
      else if (left <= 0) {   // alle paar Untote ein neuer Ort
        const grave = opt.from === 'friedhof' || (opt.from !== 'wald' && Math.random() < Z.graveShare);
        p = (grave && gravePoint(S)) || forestPoint(S); left = 3 + Math.floor(Math.random() * 3);
      }
      left--;
      let x = p[0], z = p[1];
      for (let i = 0; i < 6 && out.length; i++) { const a = Math.random() * TAU, r = 1 + Math.random() * 3.5, tx = p[0] + Math.sin(a) * r, tz = p[1] + Math.cos(a) * r; if (free(tx, tz)) { x = tx; z = tz; break; } }
      out.push(spawnOne(S, kind, x, z, opt.day ? { day: true } : null));
    }
    return out;
  }
  const waveSize = k => clamp(Z.base + Z.perNight * (Math.max(1, k) - 1), 1, Z.max);
  // Mischung der Welle in Nacht k: erst nur Schlurfer, später Läufer, selten ein Untoter Senner
  function plan(k, n) {
    n = n === undefined ? waveSize(k) : n;
    const senner = k >= Z.sennerFrom ? Math.min(n, 1 + Math.floor((k - Z.sennerFrom) / Z.sennerEvery)) : 0;
    const runner = k >= Z.runnerFrom ? Math.min(n - senner, Math.round(n * clamp((k - Z.runnerFrom + 1) * Z.runnerShare, 0, Z.runnerMax))) : 0;
    const out = [];
    for (let i = 0; i < n; i++) out.push(i < senner ? 'senner' : i < senner + runner ? 'laeufer' : 'schlurfer');
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), t = out[i]; out[i] = out[j]; out[j] = t; }
    return out;
  }
  function wave(n, opt) {
    const S = Sim.S; opt = opt || {};
    if (!S || !S.zombies || S.mode === 'menu' || !(n > 0)) return [];
    refreshFires(S);
    const kinds = opt.kind ? Array.from({ length: n }, () => opt.kind) : opt.night ? plan(opt.night, n) : Array.from({ length: n }, () => 'schlurfer');
    const out = spawnGroup(S, kinds, opt);
    if (out.length && !opt.quiet) toast('Untote auf der Alm! Biete deine Leute auf und schür das Feuer.', 'warn');
    // der Turmwächter meldet auch sie – und läutet selbst Sturm, wenn er das darf (wie bei Wölfen, Dieben und Söldnern)
    if (out.length && Sim.kampf && Sim.kampf.towerAlert) Sim.kampf.towerAlert('zombie');
    return out;
  }

  // -------------------------------- Schaden --------------------------------
  function hurt(z, pts, by) {
    if (!alive(z) || !(pts > 0)) return;
    z.hp -= pts;
    if (by && by.id && canTarget(by, KINDS[z.kind])) z.ag = by.id;   // er wendet sich dem zu, der ihn schlägt
    Bus.emit('zombie:hurt', z);
    if (z.hp <= 0) { z.hp = 0; z.dead = true; }
  }

  // ---------------------------------- KI -----------------------------------
  function nearestAgent(S, x, z, r, def) {
    let best = null, bd = r;
    for (const a of S.agents) { if (!canTarget(a, def)) continue; const d = dist2(a.x, a.z, x, z); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  // Nächstes Haus: bewohnte zuerst; leere nur, solange sie nicht schon zerrüttet sind
  function pickHouse(u, S) {
    let best = null, bs = 1e9;
    for (const b of S.buildings) {
      if (b.prog < 1 || b.host || BUILDINGS[b.type].open) continue;
      const occ = !!sleepers[b.id];
      if (!occ && Sim.hpOf(b) <= Z.razeTo) continue;
      const d = Sim.doorOf(b); if (!KINDS[u.kind].fearless && nearFire(d[0], d[1])) continue;
      const s = dist2(d[0], d[1], u.x, u.z) + (occ ? 0 : 45);
      if (s < bs) { bs = s; best = b; }
    }
    u.b = best ? best.id : null;
  }
  function stepZ(u, dt, S) {
    const fb = nearFire(u.x, u.z), speed = KINDS[u.kind].speed * (fb && KINDS[u.kind].fearless || 1);
    const def = KINDS[u.kind];
    u.cd = Math.max(0, (u.cd || 0) - dt);
    if (u.state === 'rise') { u.anim = 'rise'; u.t -= dt; if (u.t <= 0) { u.state = 'hunt'; u.anim = 'idle'; } return; }
    if (u.state === 'dust') { u.anim = 'dust'; u.t -= dt; if (u.t <= 0) u.gone = true; return; }
    u.rt = (u.rt || 0) - dt;
    let a = u.ag ? Sim.getA(u.ag) : null;
    if (a && (!canTarget(a, def) || dist2(a.x, a.z, u.x, u.z) > Z.aggro * 1.6)) a = null;
    if (u.rt <= 0) {
      u.rt = 0.5 + Math.random() * 0.5;
      const n = nearestAgent(S, u.x, u.z, a ? dist2(a.x, a.z, u.x, u.z) - 2 : Z.aggro, def);
      if (n) a = n;
      if (!a) pickHouse(u, S);
    }
    u.ag = a ? a.id : null;
    if (a) {
      if (dist2(a.x, a.z, u.x, u.z) > def.range) { moveTo(u, a.x, a.z, speed, dt); u.anim = 'walk'; }
      else { face(u, a.x, a.z); u.anim = 'claw'; if (u.cd <= 0) { u.cd = def.cd; Bus.emit('kampf:hit', u, a); hurtAgent(a, def.dmg); } }
    } else {
      const b = u.b ? Sim.getB(u.b) : null;
      if (b) {
        const d = Sim.doorOf(b);
        if (dist2(u.x, u.z, d[0] + u.ox, d[1]) > 2.2) { moveTo(u, d[0] + u.ox, d[1], speed, dt); u.anim = 'walk'; }
        else {
          face(u, b.x, b.z); u.anim = 'claw'; u.path = null;
          if (u.cd <= 0) {
            const hp = Sim.hpOf(b), sl = (sleepers[b.id] || []).filter(q => (q.asleep || X.imHaus(q)) && S.agents.includes(q));
            if (hp < Z.breach && sl.length) { u.cd = def.cd; const v = sl[Math.floor(Math.random() * sl.length)]; Bus.emit('kampf:hit', u, v); hurtAgent(v, def.dmg); }
            else if (hp > Z.razeTo) { u.cd = Z.buildCd; Bus.emit('kampf:hit', u, b); Sim.damage(b.id, Math.min(def.bdmg, hp - Z.razeTo + 0.001), 'zombie'); }
            else u.b = null;
          }
        }
      } else {
        // nichts zu holen: ziellos über die Alm schlurfen
        u.wt = (u.wt || 0) - dt;
        if (!u.wp || u.wt <= 0 || dist2(u.x, u.z, u.wp[0], u.wp[1]) < 2) {
          const c = centre(S); u.wp = [u.x, u.z]; u.wt = 6 + Math.random() * 6;
          for (let i = 0; i < 8; i++) { const an = Math.random() * TAU, r = 6 + Math.random() * 22, x = c[0] + Math.sin(an) * r, z = c[1] + Math.cos(an) * r; if (free(x, z)) { u.wp = [x, z]; break; } }
        }
        u.anim = moveTo(u, u.wp[0], u.wp[1], speed * 0.6, dt) ? 'idle' : 'walk';
      }
    }
    // Feuerscheu: am Rand des Lichtkreises entlangdrücken, nie hinein
    const fo = def.fearless ? null : nearFire(u.x, u.z);
    if (fo) {
      const fb = fo, dx = u.x - fb.x, dz = u.z - fb.z, d = Math.hypot(dx, dz) || 1, push = Math.min(Z.fireRadius - d, 7 * dt);
      u.side = u.side || (Math.random() < 0.5 ? -1 : 1);
      const nx = u.x + dx / d * push - dz / d * u.side * def.speed * 0.6 * dt, nz = u.z + dz / d * push + dx / d * u.side * def.speed * 0.6 * dt;
      if (!X.blocked(nx, nz)) { u.x = nx; u.z = nz; } else { u.x += dx / d * push; u.z += dz / d * push; u.side = -u.side; }
      u.path = null; u.anim = 'walk'; u.hd = Math.atan2(-dx, -dz);
    }
  }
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

  // ------------------------- Wehrleute und Turmwächter ---------------------
  function nearestZ(S, x, z, r, ok) {
    let best = null, bd = r;
    for (const u of S.zombies) { if (!alive(u) || u.state === 'dust' || (ok && !ok(u))) continue; const d = dist2(u.x, u.z, x, z); if (d < bd) { bd = d; best = u; } }
    return best;
  }
  function shoot(S, a, d, u, w, dist) {
    if (!w.free) S.res.munition = Math.max(0, S.res.munition - 1);
    d.cd = w.cd;
    const hit = Math.random() < lerp(0.9, 0.55, clamp(dist / w.range, 0, 1));
    Bus.emit('kampf:shot', a, u, hit);
    if (hit) hurt(u, w.dmg, a);
  }
  const clearZ = d => { delete d.zt; delete d.zp; delete d.zf; delete d.zr; };
  function stepWehr(a, d, S, K, W) {
    if (d.mode === 'attack' || d.auto) { delete d.zt; delete d.zf; return; }   // das Kampfmodul hat gerade ein eigenes Ziel
    if (d.mode === 'move' && !d.zt && !d.zr) return;                           // Marschbefehl des Spielers
    if (d.mode === 'guard') delete d.zr;
    const gun = d.arm === 'gewehr' && S.res.munition >= 1, mw = W[d.melee] || W.knueppel, post = d.zp || d.zr || [d.x, d.z];
    let u = d.zt ? getZ(d.zt) : null;
    if (!u) {
      delete d.zt; delete d.zf;
      const r = gun ? W.gewehr.range : K.guardRadius;
      u = nearestZ(S, a.x, a.z, r, q => gun || dist2(q.x, q.z, post[0], post[1]) < K.leash);
    }
    if (!u) {
      if (d.zp) { d.mode = 'move'; d.x = d.zp[0]; d.z = d.zp[1]; d.path = null; d.zr = d.zp; delete d.zp; }   // zurück auf den Posten
      return;
    }
    const dist = dist2(a.x, a.z, u.x, u.z), ranged = gun && dist > mw.range, w = ranged ? W.gewehr : mw;
    if (dist <= w.range) {
      if (d.mode === 'move') { if (!d.zp) d.zp = d.zr || [a.x, a.z]; delete d.zr; d.mode = 'guard'; d.x = a.x; d.z = a.z; d.path = null; }
      d.zt = u.id; face(a, u.x, u.z);
      if (ranged) { a.anim = 'aim'; a.status = 'Schießt auf einen Untoten'; if (d.cd <= 0) shoot(S, a, d, u, w, dist); }
      else { a.anim = 'chop'; a.status = 'Kämpft gegen einen Untoten'; if (d.cd <= 0) { d.cd = w.cd; Bus.emit('kampf:hit', a, u); hurt(u, w.dmg, a); } }
    } else {
      // hinlaufen: der Marsch selbst gehört dem Kampfmodul (mode 'move'), hier wird nur das Ziel nachgeführt
      if (!d.zp) d.zp = d.zr || [d.x, d.z];
      d.zt = u.id; d.mode = 'move'; d.x = u.x; d.z = u.z; delete d.zr;
    }
  }
  function defend(S) {
    if (!Sim.kampf || !BALANCE.kampf) return;
    const K = BALANCE.kampf, W = K.weapons, any = S.zombies.length > 0;
    for (const a of S.agents) {
      const d = a.duty; if (!d) continue;
      if (d.k === 'wehr') { if (any || d.zt || d.zp || d.zr) stepWehr(a, d, S, K, W); }
      else if (d.k === 'turm' && a.onTower && any) {
        const w = S.res.munition >= 1 ? W.turm : W.steine, u = nearestZ(S, a.x, a.z, w.range);
        if (!u) continue;
        face(a, u.x, u.z); a.anim = 'aim'; a.status = w.free ? 'Wirft Steine vom Turm' : 'Schießt vom Turm';
        if (!(d.cd > 0)) shoot(S, a, d, u, w, dist2(a.x, a.z, u.x, u.z) * 0.8);
      }
    }
  }
  function attack(ids, zid) {
    const u = getZ(zid); if (!u || !Sim.kampf) return 0;
    let n = 0;
    for (const id of Array.isArray(ids) ? ids : [ids]) {
      const a = Sim.getA(id); if (!Sim.kampf.isWehr(a)) continue;
      const d = a.duty;
      if (d.mode === 'attack') { d.mode = 'guard'; d.foe = null; }
      if (!d.zp) d.zp = d.zr || [d.x, d.z];
      d.auto = null; d.zt = u.id; d.zf = true; delete d.zr; d.mode = 'move'; d.x = u.x; d.z = u.z; d.path = null; n++;
    }
    return n;
  }
  // Ein Befehl des Spielers hebt die selbsttätige Verfolgung auf
  Bus.on('kampf:order', list => { for (const a of list || []) if (a && a.duty) clearZ(a.duty); });

  // ------------------------------- Gefallene -------------------------------
  function onDeath(a) {
    const S = Sim.S; if (!a || !enabled() || S.zombie.over) return;
    const s = S.zombie; if (s.fallen.some(f => f.aid === a.id)) return;
    const f = { aid: a.id, name: a.name, look: a.base || a.look, g: a.g, x: a.onTower ? a.onTower[0] : a.x, z: a.onTower ? a.onTower[1] : a.z, night: s.night, day: S.day };
    s.fallen.push(f); Sim.addStat('zombie.gefallen', 1);
    Bus.emit('zombie:fallen', f);
  }
  Bus.on('agent:dead', onDeath);   // Kampfmodul
  Bus.on('agent:died', onDeath);   // Krankheit, Hunger (Ereignismodul)
  // Mit Kadaver-Modul entscheidet dessen Liste, ob der Tote noch daliegt
  const kadaver = () => Sim.kadaver && typeof Sim.kadaver.list === 'function' ? (Sim.kadaver.list() || []) : null;
  const kadaverOf = (list, f) => list.find(k => k && (k.agent === f.aid || k.aid === f.aid || k.ref === f.aid || k.of === f.aid || (k.name !== undefined && k.name === f.name)))
    || list.find(k => k && k.agent === undefined && k.aid === undefined && k.name === undefined && Number.isFinite(k.x) && dist2(k.x, k.z, f.x, f.z) < 2.5);
  function raise(S, s) {
    const list = kadaver(), keep = [];
    for (const f of s.fallen) {
      if (f.night >= s.night) { keep.push(f); continue; }   // erst in der Nacht darauf
      let x = f.x, z = f.z;
      if (list) {
        const k = kadaverOf(list, f); if (!k) continue;      // bestattet oder fortgeschafft: er bleibt liegen
        if (Number.isFinite(k.x) && Number.isFinite(k.z)) { x = k.x; z = k.z; }
        if (typeof Sim.kadaver.remove === 'function') Sim.kadaver.remove(k.id);
      }
      const u = spawnOne(S, 'schlurfer', x, z, { name: f.name, risen: true, look: f.look, g: f.g });
      Sim.addStat('zombie.auferstanden', 1);
      Bus.emit('zombie:risen', u, f);
      toast(`${f.name} steht als Untoter wieder auf!`, 'warn');
    }
    s.fallen = keep;
  }
  function fallen() {
    const S = Sim.S, s = S && S.zombie; if (!s) return [];
    const list = kadaver();
    return list ? s.fallen.filter(f => kadaverOf(list, f)) : s.fallen;
  }
  function bury(aid) {
    const S = Sim.S, s = S && S.zombie; if (!s) return false;
    const i = s.fallen.findIndex(f => f.aid === aid); if (i < 0) return false;
    const c = Z.buryCost;
    if (!Object.keys(c).every(k => (S.res[k] || 0) >= c[k])) return false;
    for (const k in c) S.res[k] -= c[k];
    const f = s.fallen.splice(i, 1)[0];
    // Mit Kadaver-Modul liegt der Tote dort als Leichnam: sofort auf dem Friedhof bei der Kapelle beisetzen
    const list = kadaver(), k = list && kadaverOf(list, f);
    if (k && typeof Sim.kadaver.bury === 'function') Sim.kadaver.bury(k.id);
    s.graves.push({ x: f.x, z: f.z, name: f.name }); if (s.graves.length > 40) s.graves.shift();
    Sim.addStat('zombie.bestattet', 1);
    Bus.emit('zombie:buried', f);
    return true;
  }

  // ------------------------------ Nacht und Tag ----------------------------
  function nightfall(S, s) {
    s.phase = 'night'; s.night++; s.nt = 0; s.pulse = 0; s.queue = plan(s.night);
    toast(s.night === 1 ? 'Die erste Nacht bricht an – und im Wald regt sich etwas …' : `Nacht ${s.night}: Die Toten steigen aus der Erde!`, 'warn');
    Bus.emit('zombie:night', s.night, s.queue.length);
    raise(S, s);
  }
  function dawn(S, s) {
    s.phase = 'day'; s.queue = [];
    if (s.over) return;
    s.survived++; s.best = Math.max(s.best || 0, s.survived);
    toast(`Der Morgen graut – ${s.survived === 1 ? 'die erste Nacht ist' : s.survived + ' Nächte sind'} überstanden.`, 'good');
    Bus.emit('zombie:dawn', s.night, s.survived);
  }
  function over(S, s) {
    s.over = true; s.phase = 'day'; s.queue = []; s.best = Math.max(s.best || 0, s.survived);
    for (const u of S.zombies) if (u.state !== 'dust') { u.state = 'dust'; u.t = 4 + Math.random() * 4; }
    toast(`Die Alm ist gefallen. ${s.survived ? nights(s.survived) + ' überstanden.' : 'Schon in der ersten Nacht.'}`, 'warn');
    Bus.emit('zombie:over', s.survived, s.night);
  }
  function update(dt, S) {
    const s = S.zombie; if (!s || !S.zombies || S.mode === 'menu') return;
    const on = enabled() && !s.over, night = X.isNight();
    if (!on && !S.zombies.length && !idle) return;
    idle = !S.zombies.length;
    slowT -= dt;
    const slow = slowT <= 0; if (slow) { slowT = 0.5; refreshFires(S); refreshSleepers(S); }
    if (on) {
      // Überfälle und Katastrophen seltener: deren Uhren laufen im Modus langsamer (nur die Zähler im Spielstand, keine fremden Daten)
      if (S.kampf && S.kampf.next > 0 && !S.kampf.pending && S.foes && !S.foes.length) S.kampf.next += dt * Z.raidSlow;
      if (S.ev && S.ev.cool > 0) S.ev.cool += dt * Z.eventSlow;
      if (!night) {
        if (s.phase === 'night') dawn(S, s);
        if (S.clock >= Z.duskWarn && s.warnDay !== S.day) { s.warnDay = S.day; toast(s.night ? 'Die Sonne sinkt. Verriegelt die Türen.' : 'Die Sonne sinkt. Verriegelt die Türen – und schürt ein Feuer am Dorfplatz: Was nachts aus dem Wald kommt, scheut die Flammen.', 'warn'); Bus.emit('zombie:dusk', s.night + 1); }
      } else {
        if (s.phase !== 'night') nightfall(S, s);
        s.nt += dt;
        while (s.pulse < Z.pulses.length && s.nt >= Z.pulses[s.pulse][0] && s.queue.length) {
          const last = s.pulse === Z.pulses.length - 1, total = waveSize(s.night);
          const n = last ? s.queue.length : Math.min(s.queue.length, Math.max(1, Math.round(total * Z.pulses[s.pulse][1])));
          spawnGroup(S, s.queue.splice(0, n), {}); s.pulse++;
        }
      }
    } else if (s.phase === 'night' && !night) { s.phase = 'day'; s.queue = []; }
    // Tageslicht: sie zerfallen zu Staub
    if (!night) for (const u of S.zombies) if (!u.day && u.state !== 'dust') { u.state = 'dust'; u.t = 0.5 + Math.random() * 2.5; u.path = null; }
    for (let i = 0; i < S.zombies.length; i++) { const u = S.zombies[i]; if (alive(u)) stepZ(u, dt, S); }
    if (S.zombies.length > 1) spread(S.zombies.filter(u => alive(u) && u.state === 'hunt'), 0.95);
    for (let i = S.zombies.length - 1; i >= 0; i--) {
      const u = S.zombies[i]; if (alive(u)) continue;
      S.zombies.splice(i, 1);
      if (u.dead) { Sim.addStat('zombie.erlegt', 1); Bus.emit('zombie:dead', u); } else Bus.emit('zombie:gone', u);
    }
    // Niederlage: niemand steht mehr (Vroni und Sepp sterben nicht – liegen beide am Boden und ist sonst keiner mehr da, ist es aus)
    defend(S);
    if (slow && on && s.phase === 'night' && !S.agents.some(a => !a.arriving && !isDown(a))) over(S, s);
  }
  function status() {
    const S = Sim.S, s = S && S.zombie;
    if (!s || !s.on || S.mode !== 'endless') return '';
    if (s.over) return `Die Alm ist gefallen – ${nights(s.survived)} überstanden`;
    if (s.phase === 'night') { const n = S.zombies.filter(alive).length; return `Nacht ${s.night} – ${n} ${n === 1 ? 'Untoter' : 'Untote'}`; }
    return s.night ? `${nights(s.survived)} überstanden` : 'Die erste Nacht steht bevor';
  }

  const fresh = () => ({ on: false, night: 0, survived: 0, best: 0, phase: 'day', nt: 0, pulse: 0, queue: [], fallen: [], graves: [], over: false, warnDay: 0 });
  // Neu begonnene Endlosspiele übernehmen den Schalter; Tutorial, Missionen und Titelbild nie
  Sim.hooks.newGame.push((S, mission) => {
    S.zombies = []; S.zombie = fresh();
    S.zombie.on = pref && S.mode === 'endless' && !(mission && mission.steps && mission.steps.length);
    slowT = 0; fireList = []; sleepers = {};
  });
  Sim.hooks.migrate.push(S => {
    if (!Array.isArray(S.zombies)) S.zombies = [];
    if (!S.zombie || typeof S.zombie !== 'object') S.zombie = fresh();
    const f = fresh(); for (const k in f) if (S.zombie[k] === undefined) S.zombie[k] = f[k];
    slowT = 0; fireList = []; sleepers = {};
  });
  Sim.hooks.update.push(update);

  return { enabled, enable(on) { const S = Sim.S; if (S && S.zombie) S.zombie.on = !!on; return enabled(); }, prefer(on) { pref = !!on; }, preferred: () => pref,
    night: () => Sim.S.zombie.night, survived: () => Sim.S.zombie.survived, best: () => Sim.S.zombie.best, isOver: () => !!Sim.S.zombie.over,
    list: () => Sim.S.zombies, wave, waveSize, hurt, attack, fallen, bury, status,
    nearFire: (x, z) => { refreshFires(Sim.S); return nearFire(x, z); } };
})();
