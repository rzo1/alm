// ---------------------------------------------------------------------------
// KOMFORT (Logik): Wetterglocke, Wetterhahn, abendliches Eintreiben, Dorfplatz mit Feuerstelle.
//
// Öffentliche API – Sim.komfort:
//   ringAll(on)        Wetterglocke: ruft die Kühe ALLER Ställe in den Stall (true) bzw. lässt sie wieder aus (false).
//                      Gilt als Handbefehl (setzt b.shelter über Sim.setShelter). Liefert die Zahl der betroffenen Ställe.
//   ringState()        { stalls, cows, in, canIn, canOut } – Ställe mit Kühen, Kühe gesamt, davon im Stall/auf dem Weg dorthin, was die Glocke gerade bewirken kann
//   hasVane()          steht ein benutzbarer Wetterhahn?
//   autoIn(stallId)    hält der Hirte die Kühe dieses Stalls gerade selbsttätig drin? → '' | 'wetter' | 'nacht' (| Anlass eines anderen Moduls, z. B. 'winter')
//   reasons            Liste weiterer Anlässe fürs Eintreiben: reasons.push((S, stall) => '' | 'anlass') – gilt auch für Ställe ohne Hirten
//   fireLit()          brennt irgendwo ein Feuer?
//   fires()            [{ id, x, z }] aller brennenden Feuerstellen (hält z. B. Wölfe fern)
//   setFire(id, on)    Schalter einer Feuerstelle (aus = spart Holz)
//   gathering()        Zahl der Bewohner, die gerade am Feuer sitzen oder dorthin unterwegs sind
//   seatOf(b, platz)   Weltkoordinaten eines Platzes am Feuer; BENCH = Maße der Bänke (für das Modell)
//
// Bus-Ereignisse:
//   'komfort:ring' (on, n)            Wetterglocke geläutet
//   'komfort:auto' (stall, on, grund) Hirte treibt selbsttätig ein/aus, grund = 'wetter' | 'nacht'
//   'fire:lit' (b) / 'fire:out' (b, grund)   Feuerstelle entzündet / erloschen ('tag' | 'holz' | 'aus')
//
// Zustand (alles JSON):
//   S.komfort = { clock, wx }         letzte Uhrzeit (für den Holzverbrauch), Wetterhahn hat gerade eingetrieben
//   Stall:       b.auto ('' | 'wetter' | 'nacht'), b.autoOff (Spieler hat das selbsttätige Eintreiben bis zum Ende des Anlasses aufgehoben)
//                b.shelter bleibt allein der Handbefehl des Spielers und wird hier nie selbsttätig verändert.
//   Feuerstelle: b.on (Schalter), b.lit (brennt – Absprache mit den anderen Modulen), b.fuel (Rest des gerade brennenden Bretts, 0…1), b.dry (kein Holz gemeldet)
//   Bewohner:    a.duty = { k: 'feuer', f: Gebäude-Id, s: Platz } während der Runde am Feuer
// ---------------------------------------------------------------------------
BUILDINGS.wetterhahn = { name: 'Wetterhahn', size: [2, 2], h: 6, cost: { bretter: 3 }, buildTime: 4,
  desc: 'Ein hoher Pfahl mit einem Gockel aus Blech. Dreht er sich ins Gewitter, treiben die Hirten ihre Kühe von selbst in den Stall und lassen sie danach wieder aus.' };
BUILDINGS.feuerstelle = { name: 'Dorfplatz mit Feuerstelle', size: [7, 7], h: 2.2, cost: { bretter: 6 }, buildTime: 6, open: true,
  desc: 'Bänke rund ums Feuer. Nachts brennt es (kostet ein paar Bretter), die Leute sitzen vor dem Schlafengehen beisammen – das hebt die Stimmung.' };
BUILD_ORDER.push('wetterhahn', 'feuerstelle');

BALANCE.fireBoardsPerHour = 0.4;   // Holzverbrauch je Spielstunde – macht rund drei Bretter pro Nacht (21–5 Uhr)
BALANCE.fireGatherUntil = 22.75;   // bis dahin sitzen die Leute am Feuer, dann geht es ins Bett
BALANCE.fireGatherDist = 45;       // wer weiter weg ist, geht gleich schlafen
BALANCE.fireFest = 35;             // so weit hebt ein brennendes Feuer das Bedürfnis „Feiern“ (S.festBoost)
BALANCE.fireFestRate = 0.6;        // … je Sekunde

(() => {
  const X = Sim.X;
  let tick = 0;
  const cowsOf = (S, b) => S.cows.filter(c => c.stall === b.id);
  const herder = b => (b.worker && Sim.getA(b.worker)) || null;
  const hasVane = () => Sim.S.buildings.some(b => b.type === 'wetterhahn' && Sim.usable(b));
  const stormy = S => S.weather.type === 'brewing' || S.weather.type === 'storm';
  // Anlass, aus dem der Hirte dieses Stalls die Kühe von selbst drin hält ('' = keiner)
  // Weitere Anlässe anderer Module (z. B. 'winter' aus dem Jahreslauf): (S, stall) => '' | Anlass – gelten auch ohne Hirten
  const REASONS = [];
  function reason(S, b, vane) {
    for (const f of REASONS) { const r = f(S, b); if (r) return r; }
    if (!Sim.usable(b) || !herder(b)) return '';
    if (vane && stormy(S)) return 'wetter';
    return X.isNight() ? 'nacht' : '';
  }
  function calmHerder(b) { const w = herder(b); if (w) { X.releaseHolds(w); w.plan = []; w.carry = null; } }
  function driveIn(S, b) {
    // eine Kuh in der Hand eines Diebs (c.thief) folgt dem Hirten nicht – sie ist erst gerettet, wenn der Dieb gestellt ist oder aufgibt
    for (const c of S.cows) if (c.stall === b.id && !c.thief && c.state !== 'inStall' && !(c.state === 'path' && c.next === 'inStall')) X.driveToStall(c, b);
    calmHerder(b);
  }
  function letOut(S, b) {
    const d = Sim.doorOf(b);
    for (const c of S.cows) {
      if (c.stall !== b.id || !(c.state === 'inStall' || c.next === 'inStall')) continue;
      if (c.state === 'inStall') { c.x = d[0]; c.z = d[1]; }
      const p = X.pasturePoint(c); c.path = Sim.findPath(c.x, c.z, p[0], p[1]); c.pi = 0; c.state = 'path'; c.next = 'graze'; c.hurry = false;
    }
    calmHerder(b);
  }

  // ------------------- Wetterhahn und abendliches Eintreiben -----------------
  function stepStalls(S) {
    const K = S.komfort, vane = hasVane(), wx = vane && stormy(S);
    let wxIn = 0, wxOut = 0;
    for (const b of S.buildings) {
      if (b.type !== 'stall' || b.prog < 1) continue;
      const why = reason(S, b, vane);
      if (!why) {
        if (b.auto) { if (!b.shelter) { letOut(S, b); if (b.auto === 'wetter') wxOut++; Bus.emit('komfort:auto', b, false, b.auto); } b.auto = ''; }
        b.autoOff = false; continue;
      }
      if (b.autoOff) continue;
      if (!b.auto) {
        if (!S.cows.some(c => c.stall === b.id)) continue;
        b.auto = why;
        if (!b.shelter) { driveIn(S, b); if (why === 'wetter') wxIn++; Bus.emit('komfort:auto', b, true, why); }
        if (why === 'nacht' && !S.flags.komfortNacht && S.mode !== 'menu') { S.flags.komfortNacht = true; Bus.emit('toast', 'Feierabend: Die Hirten treiben die Kühe über Nacht in den Stall.'); }
      } else {
        b.auto = why;   // geht ein Gewitter in die Nacht über (oder umgekehrt), bleiben die Kühe einfach drin
        // Nachzügler (frisch gekauft, zugelaufen, nach einer Panik) holt der Hirte nach
        if (!b.shelter) for (const c of S.cows) if (c.stall === b.id && c.state === 'graze' && !c.thief) X.driveToStall(c, b);
      }
    }
    if (wxIn && !K.wx && S.mode !== 'menu') { K.wx = true; Bus.emit('toast', 'Der Wetterhahn dreht sich – ein Gewitter zieht auf! Die Hirten treiben die Kühe in den Stall.', 'good'); }
    if (K.wx && !wx) {
      K.wx = false;
      if (S.mode !== 'menu') Bus.emit('toast', wxOut ? 'Das Gewitter ist vorüber – die Hirten lassen die Kühe wieder auf die Weide.' : 'Das Gewitter ist vorüber. Die Kühe bleiben vorerst im Stall.');
    }
  }
  // Handbefehle am Stall (auch über die Wetterglocke): b.shelter gehört dem Spieler. Hebt er das Einsperren auf, während der Hirte
  // die Kühe von sich aus drin halten würde, bleiben sie bis zum Ende dieses Anlasses draußen.
  Bus.on('cow:bellring', b => {
    const S = Sim.S; if (!S || !S.komfort || b.shelter) return;
    b.auto = '';
    if (reason(S, b, hasVane())) b.autoOff = true;
  });
  // Solange der Hirte die Kühe von sich aus drin hält, wacht er am Stall (statt auf der leeren Weide zu hüten)
  const stallPlan = X.PLANNERS.stall;
  X.PLANNERS.stall = (a, b) => {
    if (!b.auto || b.shelter) return stallPlan(a, b);
    const d = Sim.doorOf(b);
    return dist2(a.x, a.z, d[0], d[1]) > 2 ? [X.go(d[0], d[1], 'Treibt die Kühe in den Stall')] : [X.wait(2, 'Wacht bei den Kühen im Stall')];
  };

  // ------------------------------ Wetterglocke -------------------------------
  function ringAll(on) {
    const S = Sim.S; let n = 0;
    for (const b of S.buildings.slice()) {
      if (b.type !== 'stall' || b.prog < 1) continue;
      if (on) { if (!b.shelter && S.cows.some(c => c.stall === b.id)) { Sim.setShelter(b.id, true); n++; } }
      else if (b.shelter) { Sim.setShelter(b.id, false); n++; }
      else if (b.auto) { letOut(S, b); Bus.emit('komfort:auto', b, false, b.auto); b.auto = ''; b.autoOff = true; n++; }
    }
    Bus.emit('komfort:ring', !!on, n);
    return n;
  }
  function ringState() {
    const S = Sim.S, r = { stalls: 0, cows: 0, in: 0, canIn: false, canOut: false };
    for (const b of S.buildings) {
      if (b.type !== 'stall' || b.prog < 1) continue;
      const cs = cowsOf(S, b);
      if (b.shelter || b.auto) r.canOut = true;
      if (!cs.length) continue;
      if (!b.shelter) r.canIn = true;
      r.stalls++; r.cows += cs.length; r.in += cs.filter(c => c.state === 'inStall' || (c.next === 'inStall' && c.state === 'path')).length;
    }
    return r;
  }

  // ------------------------------- Feuerstelle -------------------------------
  const fires = () => Sim.S.buildings.filter(b => b.type === 'feuerstelle' && b.lit === true).map(b => ({ id: b.id, x: b.x, z: b.z }));
  const fireLit = () => Sim.S.buildings.some(b => b.type === 'feuerstelle' && b.lit === true);
  function setFire(id, on) {
    const b = Sim.getB(id); if (!b || b.type !== 'feuerstelle') return false;
    b.on = !!on; b.dry = false;
    if (!on && b.lit) { b.lit = false; Bus.emit('fire:out', b, 'aus'); }
    return true;
  }
  const takeBoard = S => { if (S.res.bretter < 1) return false; S.res.bretter -= 1; Sim.addStat('burned.bretter', 1); return true; };
  function stepFires(dt, dh, S) {
    const night = X.isNight(); let any = false, fest = BALANCE.fireFest;
    for (const b of S.buildings) {
      if (b.type !== 'feuerstelle' || b.prog < 1) continue;
      const want = night && b.on !== false && Sim.usable(b);
      if (!night) b.dry = false;
      if (!want) { if (b.lit) { b.lit = false; Bus.emit('fire:out', b, night ? 'aus' : 'tag'); } continue; }
      if (!b.lit) {
        if (!(b.fuel > 0)) {
          if (!takeBoard(S)) {
            if (!b.dry) { b.dry = true; Bus.emit('toast', 'Am Dorfplatz bleibt es dunkel – für das Feuer fehlen Bretter.', 'warn'); }
            continue;
          }
          b.fuel = 1;
        }
        b.lit = true; b.dry = false; Bus.emit('fire:lit', b);
      }
      b.fuel -= dh * BALANCE.fireBoardsPerHour;
      while (b.fuel <= 0) {
        if (takeBoard(S)) b.fuel += 1;
        else { b.fuel = 0; b.lit = false; b.dry = true; Bus.emit('fire:out', b, 'holz'); Bus.emit('toast', 'Das Feuer am Dorfplatz ist ausgegangen – die Bretter sind aufgebraucht.', 'warn'); break; }
      }
      if (b.lit) { any = true; if (b.lvl) fest = Math.max(fest, Sim.prop(b, 'fest') || 0); }   // Dorfplatz mit Linde (Ausbaustufe): mehr Feierlaune
    }
    // ein brennendes Feuer hebt die Stimmung (mehrere Feuer zählen nicht doppelt, größere Feste anderer Module bleiben unberührt)
    if (any && S.festBoost < fest) S.festBoost = Math.min(fest, S.festBoost + BALANCE.fireFestRate * dt);
  }
  // Vor dem Schlafengehen ans Feuer: ein Sonderauftrag, der erst NACH Feierabend beginnt (der Arbeitstag wird nicht kürzer)
  // und von selbst endet – danach greift die normale Nachtruhe.
  const gatherTime = S => X.isNight() && S.clock >= Sim.nightFrom() && S.clock < Sim.nightFrom() + BALANCE.fireGatherUntil - BALANCE.nightFrom;   // Feierabend folgt der Jahreszeit
  // Sitzplätze: vier Bänke mit je drei Plätzen im Kreis ums Feuer (dieselben Maße nutzt das Modell); wer keinen Platz findet, steht dazwischen
  const BENCH = { r: 2.7, gap: 0.62, seats: 12, r2: 3.05 };
  function seatOf(b, s) {
    let ang, r = BENCH.r, off = 0; const more = (Sim.prop(b, 'seats') || BENCH.seats) - BENCH.seats;
    if (s < BENCH.seats) { ang = Math.PI / 4 + Math.floor(s / 3) * Math.PI / 2; off = (s % 3 - 1) * BENCH.gap; }
    else if (s < BENCH.seats + more) { const k = s - BENCH.seats; ang = (k >> 1) * Math.PI / 2 + Math.PI / 2; r = BENCH.r2; off = (k % 2 - 0.5) * BENCH.gap * 1.3; }   // Ausbaustufe: kurze Bänke zwischen den langen (hinten und an den Seiten)
    else { const k = s - BENCH.seats - more; ang = (k % 4) * Math.PI / 2 + ((k >> 2) % 3 - 1) * 0.36; r = 3.1; }
    return Sim.localToWorld(b, Math.sin(ang) * r + Math.cos(ang) * off, Math.cos(ang) * r - Math.sin(ang) * off);
  }
  X.DUTIES.feuer = a => {
    const S = Sim.S, b = Sim.getB(a.duty.f);
    if (!b || b.lit !== true || !gatherTime(S) || X.gewitter()) { a.duty = null; return null; }
    const s = seatOf(b, a.duty.s || 0);
    if (dist2(a.x, a.z, s[0], s[1]) > 0.6) {
      // nicht mitten durchs Feuer: führt der gerade Weg über die Feuerstelle, geht es außen herum
      const dx = s[0] - a.x, dz = s[1] - a.z, t = ((b.x - a.x) * dx + (b.z - a.z) * dz) / (dx * dx + dz * dz), plan = [];
      if (t > 0 && t < 1) {
        let nx = a.x + dx * t - b.x, nz = a.z + dz * t - b.z, d = Math.hypot(nx, nz);
        if (d < 1.5) { if (d < 0.05) { nx = -dz; nz = dx; d = Math.hypot(nx, nz); } plan.push(X.go(b.x + nx / d * 2, b.z + nz / d * 2, 'Geht zum Feuer am Dorfplatz')); }
      }
      plan.push(X.go(s[0], s[1], 'Geht zum Feuer am Dorfplatz'));
      return plan;
    }
    return [X.anim('idle', 2.5, a.duty.s < (Sim.prop(b, 'seats') || BENCH.seats) ? 'Sitzt am Feuer' : 'Steht am Feuer', { fx: b.x, fz: b.z })];
  };
  function gather(S) {
    if (!gatherTime(S) || X.gewitter()) return;   // bei Gewitter gehen alle gleich ins Haus
    if (Sim.kampf && (Sim.kampf.threat() || Sim.kampf.pending())) return;   // während eines Überfalls setzt sich niemand ans Feuer
    const lit = S.buildings.filter(b => b.type === 'feuerstelle' && b.lit === true); if (!lit.length) return;
    for (const a of S.agents) {
      if (a.duty || a.asleep || a.arriving || a.sick > 0 || a.hp < 0.5) continue;
      let best = null, bd = BALANCE.fireGatherDist;
      for (const b of lit) { const d = dist2(a.x, a.z, b.x, b.z); if (d < bd) { bd = d; best = b; } }
      if (!best) continue;
      let s = 0; while (S.agents.some(q => q.duty && q.duty.k === 'feuer' && q.duty.f === best.id && q.duty.s === s)) s++;
      a.duty = { k: 'feuer', f: best.id, s };
    }
  }
  const gathering = () => Sim.S.agents.filter(a => a.duty && a.duty.k === 'feuer').length;

  // --------------------------------- Zustand ---------------------------------
  const initB = b => {
    if (b.type === 'stall') { if (b.auto === undefined) b.auto = ''; if (b.autoOff === undefined) b.autoOff = false; }
    if (b.type === 'feuerstelle') { if (b.on === undefined) b.on = true; if (b.lit === undefined) b.lit = false; if (b.fuel === undefined) b.fuel = 0; }
  };
  const initS = S => { if (!S.komfort) S.komfort = { clock: S.clock, wx: false }; for (const b of S.buildings) initB(b); };
  Bus.on('building:add', initB);
  Sim.hooks.newGame.push(initS);
  Sim.hooks.migrate.push(initS);
  Sim.hooks.demolish.push(b => { if (b.type === 'feuerstelle' && b.lit) { b.lit = false; Bus.emit('fire:out', b, 'aus'); } });
  Sim.hooks.update.push((dt, S) => {
    const K = S.komfort;
    // verstrichene Spielstunden (Nächte laufen schneller); Sprünge der Uhr zählen nicht als Brenndauer
    let dh = S.frozenClock ? 0 : S.clock - K.clock; if (dh < 0) dh += 24; if (dh > 0.5) dh = 0; K.clock = S.clock;
    stepFires(dt, dh, S);
    tick -= dt;
    if (tick <= 0) { tick = 0.5; stepStalls(S); gather(S); }
  });

  Sim.komfort = { ringAll, ringState, hasVane, autoIn: id => { const b = Sim.getB(id); return (b && !b.autoOff && b.auto) || ''; }, fireLit, fires, setFire, gathering, seatOf, BENCH, reasons: REASONS };
})();
