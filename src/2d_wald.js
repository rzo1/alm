// ---------------------------------------------------------------------------
// WALD UND RODUNG: Arbeitsgebiet der Holzfällerhütte, Rodung von Bauplätzen, „bleibt Wiese“.
// (Dass dichter Wald bremst – Wegkosten und Gehgeschwindigkeit –, steckt im Kern: Waldraster in 20_sim.js.)
//
// Arbeitsgebiet: Einer Holzfällerhütte lässt sich ein Kreis (BALANCE.wald.radius) zuweisen, höchstens BALANCE.wald.maxDist von
//   der Hütte entfernt. Ohne Zuweisung fällen die Holzknechte wie bisher rund um die Hütte (BALANCE.wald.hutRange). Mit Zuweisung
//   fällen sie nur dort; ist das Gebiet kahl, WARTEN sie (Meldung „Arbeitsgebiet ist gerodet“) und fällen nicht wieder um die Hütte:
//   Wer ein Gebiet zuweist, will den übrigen Wald (Schutzwald, Kulisse vor der Alm) gerade schonen – wächst das Gebiet nach, geht es
//   von selbst weiter. Alle Holzknechte einer Hütte teilen sich das Gebiet.
//   „Roden – bleibt Wiese“ (keep): Im Gebiet gefällte Bäume wachsen nicht nach (S.trees[i] = -2). Erst wenn der Schalter
//   ausdrücklich ausgeschaltet wird, forstet die Fläche des Gebiets wieder auf. Beim Verschieben des Gebiets (und nach dem
//   Aufheben, b.waldKeep) behält die Hütte ihre Einstellung; schon gerodete Wiese bleibt dabei unberührt.
// Rodung: Stehen Bäume auf einem Bauplatz, markiert der Kern sie beim Platzieren (b.rod = { n, left: [Baum-Indizes], t }) statt sie
//   zu löschen; der Bau beginnt erst, wenn sie gefällt sind (b.prog bleibt 0, der Platz ist so lange begehbar). Markierte Bäume gehen
//   für alle Holzknechte in Reichweite (BALANCE.wald.reach) vor – auch vor ihrem Arbeitsgebiet – und bringen normal Bretter. Ist kein
//   besetzter Holzfäller in Reichweite, roden die Bauleute selbst: alle BALANCE.wald.selfClear Sekunden ein Baum, ohne Bretter. Als
//   Sicherung gegen Hänger fällt auch sonst spätestens alle BALANCE.wald.stall Sekunden ein Baum. Kostenlos und sofort gesetzte
//   Gebäude (Startaufstellung, Missionen, Tests) räumen wie bisher sofort. Abriss gibt die Markierungen frei.
//
// Zustand (JSON in Sim.S): b.area = { x, z, keep, done, told } und b.waldKeep (gemerkter Schalter ohne Gebiet) an Holzfällerhütten; b.rod = { n, left, t } an Bauplätzen;
//   S.trees[i] = -2 heißt „gerodet, bleibt Wiese“ (neben -1 = unter einem Gebäude geräumt, > 0 = wächst nach).
//   Alte Spielstände haben weder Arbeitsgebiete noch Markierungen – nichts zu ergänzen.
//
// Öffentliche API – Sim.wald:
//   setArea(hütteId, x, z)   Arbeitsgebiet setzen → { ok, why }
//   clearArea(hütteId)       Zuweisung aufheben (die Holzknechte fällen wieder um die Hütte)
//   setKeep(hütteId, an)     „bleibt Wiese“ ein/aus
//   areaCheck(hütteId, x, z) → { ok, why } ohne zu setzen (für die Vorschau)
//   info(hütteId)            { area: { x, z, r, keep, done } | null, trees, total, marked, protect: [Gebäudenamen] } – stehende Bäume im
//                            Gebiet (bzw. um die Hütte), markierte Bäume in Reichweite, Gebäude, deren Schutzwald im Gebiet steht
//   site(gebäudeId)          { n, left } eines Bauplatzes in Rodung oder null
//   marks(gebäudeId?)        Indizes der markierten Bäume (aller oder eines Bauplatzes); markOf(baum) → Gebäude-Id | undefined
//   density(x, z)            Walddichte 0…1 an einer Stelle; trees(x, z, r) → Zahl stehender Bäume im Umkreis
//   clearing(x, z, r)        Lichtung anlegen (Missionsaufbau): die Bäume im Umkreis verschwinden und bleiben weg → Anzahl
// Bus: 'wald:area' (hütte), 'wald:marks' (), 'wald:cleared' (gebäude – Bauplatz ist frei), 'wald:done' (hütte – Arbeitsgebiet kahl)
// ---------------------------------------------------------------------------
BALANCE.wald = {
  radius: 22,       // Radius des Arbeitsgebiets (m)
  maxDist: 90,      // so weit darf sein Mittelpunkt von der Hütte entfernt liegen
  hutRange: 70,     // ohne Arbeitsgebiet: Umkreis der Hütte, in dem gefällt wird
  reach: 90,        // markierte Bäume (Bauplätze) in diesem Umkreis der Hütte gehen vor
  slow: 0.6,        // Gehgeschwindigkeit im dichten Wald (Anteil; Vieh noch langsamer)
  cost: 0.9,        // Aufpreis der Wegsuche im dichten Wald (etwas mehr, als der Wald wirklich bremst: Wiese und Schneisen werden bevorzugt)
  selfClear: 40,    // Sekunden je Baum, wenn die Bauleute selbst roden (kein Holzknecht in Reichweite) – ohne Bretter
  stall: 75,        // Sicherung: spätestens nach so vielen Sekunden ohne Fortschritt fällt ein Baum von selbst
};

(() => {
  const X = Sim.X, W = BALANCE.wald;
  const hut = id => { const b = Sim.getB(id); return b && b.type === 'holzfaeller' ? b : null; };
  const no = why => ({ ok: false, why });

  // ------------------------------ Markierungen -----------------------------
  let markMap = new Map();   // Baum → Gebäude-Id (aus b.rod aller Gebäude; Zwischenspeicher, kein Zustand)
  function remark() {
    const S = Sim.S; markMap = new Map(); if (!S) return;
    for (const b of S.buildings) {
      if (!b.rod) continue;
      b.rod.left = (b.rod.left || []).filter(i => X.treeUp(i));
      if (!b.rod.left.length) { delete b.rod; continue; }
      for (const i of b.rod.left) markMap.set(i, b.id);
    }
    Bus.emit('wald:marks');
  }
  // Ein markierter Baum ist weg (gefällt, von einer Mure gerissen …): Bauplatz nachführen, ist er frei, beginnt der Bau
  function unmark(i) {
    const S = Sim.S, id = markMap.get(i); if (id === undefined) return;
    markMap.delete(i);
    const b = Sim.getB(id);
    if (b && b.rod) {
      b.rod.left = b.rod.left.filter(k => k !== i); b.rod.t = 0;
      if (!b.rod.left.length) {
        delete b.rod; S.jobT = 0;
        X.rebuildNav();
        for (const a of S.agents) if (a.plan.length && a.plan[0].k === 'go') a.plan[0].path = null;
        Bus.emit('wald:cleared', b);
      }
    }
    Bus.emit('wald:marks');
  }
  for (const ev of ['tree:fell', 'tree:clear']) Bus.on(ev, i => { if (markMap.has(i) && Sim.S && !X.treeUp(i)) unmark(i); });
  Sim.hooks.clearSite.push(b => { for (const i of b.rod.left) markMap.set(i, b.id); Bus.emit('wald:marks'); });
  Sim.hooks.demolish.push(b => {
    if (!b.rod) return;
    for (const i of b.rod.left) markMap.delete(i);
    delete b.rod; Bus.emit('wald:marks');
  });
  Sim.hooks.newGame.push(remark);
  Sim.hooks.migrate.push(S => {
    for (const b of S.buildings) if (b.area && !(Number.isFinite(b.area.x) && Number.isFinite(b.area.z))) delete b.area;
    remark();
  });

  // ------------------------------ Arbeitsgebiet ----------------------------
  function areaCheck(id, x, z) {
    const b = hut(id); if (!b) return no('Nur Holzfällerhütten haben ein Arbeitsgebiet');
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Terrain.inPlay(x, z)) return no('Außerhalb der Alm');
    const d = dist2(b.x, b.z, x, z);
    if (d > W.maxDist) return no(`Zu weit von der Hütte (${Math.round(d)} m, höchstens ${W.maxDist} m)`);
    return { ok: true, why: '' };
  }
  // Holzknechte dieser Hütte planen neu (ihre vorgemerkten Bäume werden frei)
  function replan(b) { for (const a of Sim.crewOf(b)) { if (a.carry === 'stamm' || (a.plan[0] && a.plan[0].k === 'anim' && a.plan[0].a === 'saw')) continue; X.releaseHolds(a); a.plan = []; } }
  // Gerodete Wiese (-2) im Gebiet forstet wieder auf, wenn das Gebiet nicht (mehr) „bleibt Wiese“ ist
  function reforest(ar) {
    const S = Sim.S;
    for (const i of X.treesNear(ar.x, ar.z, W.radius, k => S.trees[k] === -2)) S.trees[i] = BALANCE.treeRegrow;
  }
  function setArea(id, x, z) {
    const c = areaCheck(id, x, z); if (!c.ok) return c;
    const b = hut(id);
    // Verschieben ändert den Schalter nicht (eine Schneise braucht mehrere Gebiete hintereinander) und forstet nichts auf:
    // Was „bleibt Wiese“ ist, bleibt es, bis der Schalter ausdrücklich auf „wächst nach“ gestellt wird.
    const keep = b.area ? !!b.area.keep : !!b.waldKeep;
    b.area = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, keep, done: false };
    delete b.waldKeep; replan(b);
    Bus.emit('wald:area', b);
    return c;
  }
  function clearArea(id) { const b = hut(id); if (!b || !b.area) return false; if (b.area.keep) b.waldKeep = true; delete b.area; replan(b); Bus.emit('wald:area', b); return true; }
  function setKeep(id, on) {
    const b = hut(id); if (!b || !b.area) return false;
    b.area.keep = !!on; if (!on) reforest(b.area);
    Bus.emit('wald:area', b); return true;
  }
  const standingIn = b => b.area ? X.treesNear(b.area.x, b.area.z, W.radius) : X.treesNear(b.x, b.z, W.hutRange);
  function info(id) {
    const b = hut(id); if (!b) return null;
    const S = Sim.S, list = standingIn(b), ar = b.area;
    let marked = 0; for (const [i] of markMap) { const t = World.trees[i]; if (dist2(t.x, t.z, b.x, b.z) <= W.reach) marked++; }
    // Schutzwald: Bäume im Gebiet, die in der Sturzbahn über einem bestehenden Gebäude stehen
    const protect = [];
    if (ar && Sim.events && Sim.events.hazard) {
      const mine = new Set(list);
      for (const q of S.buildings) {
        if (q.host || dist2(q.x, q.z, ar.x, ar.z) > W.radius + 100) continue;
        const h = Sim.events.hazard(q.id);
        if (h && h.risk > 0 && h.idx && h.idx.some(i => mine.has(i))) protect.push(Sim.prop(q, 'name'));
      }
    }
    const total = ar ? X.treesNear(ar.x, ar.z, W.radius, () => true).length : list.length;
    return { area: ar ? { x: ar.x, z: ar.z, r: W.radius, keep: !!ar.keep, done: !!ar.done } : null, trees: list.length, total, marked, protect: [...new Set(protect)] };
  }

  // ------------------------------- Holzknecht ------------------------------
  // Reihenfolge: markierte Bäume (Bauplätze) in Reichweite → Arbeitsgebiet → (ohne Gebiet) Umkreis der Hütte
  X.wood.plan = (a, b) => {
    const S = Sim.S, d = Sim.doorOf(b), ar = b.area;
    let best = -1, bd = 1e9, mark = false;
    for (const [i] of markMap) {
      if (S.holds[i] || !X.treeUp(i)) continue;
      const t = World.trees[i], dd = dist2(t.x, t.z, b.x, b.z);
      if (dd <= W.reach && dd < bd) { bd = dd; best = i; mark = true; }
    }
    if (best < 0) {
      const list = standingIn(b);
      for (const i of list) {
        if (S.holds[i] || markMap.has(i)) continue;
        const t = World.trees[i], dd = dist2(t.x, t.z, d[0], d[1]);
        if (dd < bd) { bd = dd; best = i; }
      }
      if (ar) {
        if (!list.length) {
          if (!ar.done) { ar.done = true; Bus.emit('wald:done', b); if (S.mode !== 'menu' && !ar.told) Bus.emit('toast', `Das Arbeitsgebiet der ${Sim.prop(b, 'name')} ist gerodet${ar.keep ? ' – die Fläche bleibt Wiese' : ''}. Weise ein neues Gebiet zu oder setz es zurück.`); ar.told = true; }   // gemeldet wird einmal je Zuweisung, auch wenn das Gebiet nachwächst und wieder kahl wird
        } else ar.done = false;
      }
      if (best < 0) return [X.wait(4, ar ? (list.length ? 'Wartet – die Kollegen sind schon am Werk' : 'Arbeitsgebiet ist gerodet') : 'Findet keinen Baum in der Nähe')];
    }
    S.holds[best] = a.id;
    const t = World.trees[best], ang = Math.atan2(d[0] - t.x, d[1] - t.z);
    return [X.go(t.x + Math.sin(ang) * 1.3, t.z + Math.cos(ang) * 1.3, mark ? 'Geht zum Bauplatz' : 'Geht zum Baum'),
      X.anim('chop', 5, mark ? 'Rodet den Bauplatz' : 'Fällt einen Baum', { fx: t.x, fz: t.z, snd: 'chop' }),
      X.act('fell', { tree: best, keep: !mark && !!(ar && ar.keep) }),
      X.go(d[0], d[1], 'Trägt den Stamm zur Hütte'), X.anim('saw', 3.5, 'Sägt Bretter', { snd: 'saw', busy: b.id, fx: b.x, fz: b.z }),
      X.act('deliver', { res: 'bretter', n: Sim.prop(b, 'boards') || BALANCE.boardsPerTree })];   // Sägewerk (Ausbaustufe): mehr Bretter je Baum
  };
  X.wood.fell = (a, st) => {
    const S = Sim.S, i = st.tree; delete S.holds[i];
    if (!X.treeUp(i)) { a.plan = []; return; }   // inzwischen schon gefallen (Bauleute, Mure, Kollege)
    S.trees[i] = markMap.has(i) ? -1 : st.keep ? -2 : BALANCE.treeRegrow;
    a.carry = 'stamm'; Bus.emit('tree:fell', i);
  };

  // ------------------------- Bauleute roden selbst --------------------------
  Sim.hooks.update.push((dt, S) => {
    if (!markMap.size) return;
    let huts = null;
    for (const b of S.buildings) {
      const r = b.rod; if (!r || !r.left.length) continue;
      r.t = (r.t || 0) + dt;
      if (!huts) huts = S.buildings.filter(h => h.type === 'holzfaeller' && Sim.usable(h) && Sim.crewOf(h).length);
      const helped = huts.some(h => h !== b && dist2(h.x, h.z, b.x, b.z) <= W.reach);
      if (r.t < (helped ? W.stall : W.selfClear)) continue;
      const i = r.left.find(k => !S.holds[k]) ?? r.left[0];
      delete S.holds[i]; S.trees[i] = -1; Bus.emit('tree:fell', i);   // unmark läuft über das Ereignis
      if (markMap.has(i)) unmark(i);
      return;   // je Schritt höchstens ein Baum (die Gebäudeliste kann sich dabei nicht ändern, aber b.rod schon)
    }
  });

  Sim.wald = {
    setArea, clearArea, setKeep, areaCheck, info,
    site: id => { const b = Sim.getB(id); return b && b.rod && b.rod.left.length ? { n: b.rod.n, left: b.rod.left.length } : null; },
    marks: id => id === undefined ? [...markMap.keys()] : [...markMap].filter(m => m[1] === id).map(m => m[0]),
    markOf: i => markMap.get(i),
    density: (x, z) => X.forestAt(x, z), trees: (x, z, r) => X.treesNear(x, z, r).length,
    // Lichtung anlegen (Missionsaufbau): stehende, nicht markierte Bäume im Umkreis verschwinden und wachsen nicht nach → Anzahl
    clearing(x, z, r) { const S = Sim.S; let n = 0; for (const i of X.treesNear(x, z, r)) { if (markMap.has(i)) continue; delete S.holds[i]; S.trees[i] = -2; Bus.emit('tree:clear', i); n++; } return n; },
  };
})();
