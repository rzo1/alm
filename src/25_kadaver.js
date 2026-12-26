// ---------------------------------------------------------------------------
// KADAVER (Logik): Wer stirbt, bleibt liegen. Tote Bewohner werden zur Kapelle getragen und dort
// begraben (Friedhof), Tierkadaver und tote Feinde am Waldrand verscharrt. Liegenlassen hat Folgen:
// Trauer, Verwesung, Seuchengefahr, Wölfe. Kein DOM, kein three.js – Darstellung: 66_kadaver_view.js.
//
// Das Modul hängt sich an die Todesmeldungen der anderen Module:
//   agent:dead (Kampf) · agent:died (Fieber) · foe:dead (Wolf, Dieb, Söldner) · cow:dead (Riss) · cow:died (Seuche, Notschlachtung).
//   Hühner (hen:lost) hinterlassen nichts.
//
// Öffentliche API  Sim.kadaver
//   list()                 alle Liegenden (S.corpses): { id, kind: 'mensch'|'feind'|'kuh'|'wolf'|'sau', sub, name, title, x, z, hd, age, day,
//                          cause, rot, tainted, by, carried, prio, … } – age in Spielstunden, rot = verwest, by = Id des Bewohners, der ihn holt
//   graves()               alle Gräber (S.graves): { id, name, title, day, x, z, rot, text }
//   add(kind, x, z, opt)   legt einen Leichnam/Kadaver hin. opt: { name, title, sub: 'dieb'|'soeldner', cause, look, hue, seed,
//                          age (Stunden), tainted (verseucht), loot: [{ res, n }], gun }. Liefert den Eintrag (im Titelbild null).
//   bury(id)               sofort beisetzen/verscharren – mit Grab, Trauer, Beute (für Missionen). Liefert true/false.
//   clear(id)              gleichbedeutend mit bury(id)
//   remove(id)             spurlos entfernen (kein Grab, keine Beute) – z. B. wenn ein Unbestatteter wieder aufsteht. Liefert den Eintrag oder null.
//   prioritize(id)         „Vorrangig wegräumen“: der nächste Bewohner lässt seine Arbeit liegen (nachts und bei Gefahr trotzdem nicht)
//   label(c)               Anzeigename („Leichnam von Hias“, „Kadaver von Liesl“, „Wolfskadaver“, „Toter Söldner“)
//   block()                warum gerade nicht geräumt wird: 'nacht' | 'gefahr' | null
//   malus()                aktueller Abzug von der Zufriedenheit (Unbestattete + Verwesendes + Trauer)
//   risk()                 { plague, cattle } Seuchengefahr je Spielstunde, { wolf } Chance, dass heute Nacht Wölfe kommen (0, wenn nichts verwest)
//   active()               ob Verwesung Folgen hat (Endlosspiel oder allow(true))
//   allow(an)              Folgen (Seuche, Wölfe) auch in einer Mission zulassen/abschalten
//
// Bus-Ereignisse
//   corpse:add (c) · corpse:rot (c) · corpse:pickup (c, a) · corpse:drop (c) · corpse:cleared (c, wie, beute, a)
//                    wie: 'grab' | 'verscharrt' | 'zerfall' | 'entfernt'
//   grave:add (grab, a) · loot (c, [{ res, n }], a)
//
// Zustand (JSON in Sim.S)
//   S.corpses = [ … ], S.graves = [ … ], S.kadaver = { trauer, night, folgen }
//   Bewohner: a.beruf (letzter Beruf, für die Grabinschrift), a.duty = { k: 'kadaver', c: id }, a.carry = 'kadaver'
//   Ware „fell“ (Wolfsfell, beim Händler verkaufbar)
//   Statistik: kadaver.graeber, kadaver.verscharrt, kadaver.zerfallen, kadaver.seuche, kadaver.woelfe
// ---------------------------------------------------------------------------
RES.fell = { name: 'Wolfsfell' }; if (!RES_ORDER.includes('fell')) RES_ORDER.push('fell');
BALANCE.prices.fell = 9;
BALANCE.kadaver = {
  quiet: 120,                // tote Feinde ohne Beute: höchstens eine Meldung „verscharrt“ in so vielen Sekunden (nach einem Gefecht liegen viele)
  warnAt: 16, rotAfter: 24, boneAfter: 96,   // Spielstunden: Warnung, Verwesung beginnt, Zerfall zu Knochen
  meat: 3, meatHours: 6,                     // Proviant von einer frisch gerissenen Kuh, wenn sie so rasch geborgen wird
  pickTime: 2.5, graveTime: 9, digTime: 6,   // Sekunden: aufladen, Grab ausheben, verscharren
  calm: 8,                                   // so lange nach einer Gefahr (Feinde, Feuer) wartet man ab, bevor wieder geräumt wird
  sat: { mensch: 9, menschMax: 27, rot: 2, rotMax: 8, burial: 6, lost: 12, trauerMax: 18, fade: 6 / 300 },   // Abzüge in Prozentpunkten; fade je Sekunde
  plague: 0.05, cattle: 0.07,                // Ansteckungschance je Spielstunde und verwesendem Kadaver (steigt mit der Liegezeit)
  radius: 16, cowRadius: 18,                 // Umkreis, in dem Leute bzw. Vieh gefährdet sind
  wolfChance: 0.3, wolves: [2, 3],           // je verwesendem Kadaver und Nacht; Größe des Rudels
  lure: [10, 18],                            // so weit vom Kadaver entfernt taucht das angelockte Rudel auf (m)
  loot: { dieb: { taler: [3, 8] }, soeldner: { taler: [8, 20], gewehr: 0.2, gewehrGun: 0.6, munition: 0.5, munitionN: [3, 8] } },
  graveRow: 4, graveGap: 1.8,                // Friedhof: Gräber je Reihe, Abstand
};

Sim.kadaver = (() => {
  const X = Sim.X, K = BALANCE.kadaver;
  let slowT = 0, hAcc = 0, calmT = 0;
  const toast = (t, kind) => Bus.emit('toast', t, kind);
  const list = () => (Sim.S && Sim.S.corpses) || [];
  const get = id => list().find(c => c.id === id) || null;
  const rnd = r => r[0] + Math.floor(Math.random() * (r[1] - r[0] + 1));
  const FOE = { dieb: 'Viehdieb', soeldner: 'Söldner' };
  let plainT = 0;   // bis dahin wird ein verscharrter Feind ohne Beute nicht noch einmal gemeldet
  const label = c => c.kind === 'mensch' ? `Leichnam von ${c.name}` : c.kind === 'kuh' || c.kind === 'sau' ? `Kadaver von ${c.name}` : c.kind === 'wolf' ? 'Wolfskadaver' : `Toter ${FOE[c.sub] || 'Fremder'}`;
  const der = c => c.kind === 'mensch' ? `Der Leichnam von ${c.name}` : c.kind === 'kuh' || c.kind === 'sau' ? `Der Kadaver von ${c.name}` : c.kind === 'wolf' ? 'Ein Wolfskadaver' : `Ein toter ${FOE[c.sub] || 'Fremder'}`;
  // dasselbe mitten im Satz: Nominativ und Akkusativ (ganze Wendungen statt Textersetzung – die Übersetzung braucht vollständige Texte)
  const derIm = c => c.kind === 'mensch' ? `der Leichnam von ${c.name}` : c.kind === 'kuh' || c.kind === 'sau' ? `der Kadaver von ${c.name}` : c.kind === 'wolf' ? 'ein Wolfskadaver' : `ein toter ${FOE[c.sub] || 'Fremder'}`;
  const den = c => c.kind === 'mensch' ? `den Leichnam von ${c.name}` : c.kind === 'kuh' || c.kind === 'sau' ? `den Kadaver von ${c.name}` : c.kind === 'wolf' ? 'einen Wolfskadaver' : `einen toten ${FOE[c.sub] || 'Fremder'}`;
  // Wo liegt er? (für Meldungen)
  function where(c) {
    let best = null, bd = 16;
    for (const b of Sim.S.buildings) {
      const r = Sim.rectOf(b.type, b.x, b.z, b.rot);
      if (b.type === 'weide' && c.x > r.x0 && c.x < r.x1 && c.z > r.z0 && c.z < r.z1) return 'auf der Weide';
      const d = dist2(b.x, b.z, c.x, c.z); if (d < bd && !b.host) { bd = d; best = b; }
    }
    return best ? `bei „${Sim.prop(best, 'name')}“` : 'draußen auf der Alm';
  }
  const danger = () => !!((Sim.kampf && (Sim.kampf.threat() || Sim.kampf.pending())) || (Sim.events && Sim.events.burning().length));
  const block = () => danger() ? 'gefahr' : X.isNight() ? 'nacht' : null;
  const active = () => { const S = Sim.S; return !!S && S.mode !== 'menu' && (S.mode === 'endless' || !!(S.kadaver && S.kadaver.folgen)); };

  // ------------------------------- Anlegen ---------------------------------
  function add(kind, x, z, opt) {
    const S = Sim.S; opt = opt || {};
    if (!S || !S.corpses || S.mode === 'menu' || !['mensch', 'feind', 'kuh', 'wolf', 'sau'].includes(kind)) return null;
    const c = { id: S.nextId++, kind, sub: opt.sub || null, name: opt.name || (kind === 'wolf' ? 'Wolf' : kind === 'feind' ? FOE[opt.sub] || 'Fremder' : kind === 'kuh' ? 'Kuh' : kind === 'sau' ? 'Schwein' : 'Unbekannt'),
      title: opt.title || (kind === 'mensch' ? Leute.stand(opt) : ''), x, z, hd: opt.hd === undefined ? (S.nextId * 2.4) % TAU : opt.hd, age: opt.age || 0, day: S.day, cause: opt.cause || null,
      look: opt.look || null, hue: opt.hue || 0, seed: opt.seed || S.nextId, tainted: !!opt.tainted, rot: false, warned: false, by: null, carried: false, prio: false };
    if (opt.loot) c.loot = opt.loot.map(l => ({ res: l.res, n: l.n }));
    if (opt.gun) c.gun = true;
    if (opt.g) c.g = opt.g; if (opt.haut) c.haut = opt.haut;
    if (opt.kg) c.kg = opt.kg;   // Schwein: Gewicht (für die Größe des Kadavers)
    if (c.age >= K.rotAfter) { c.rot = true; c.warned = true; } else if (c.age >= K.warnAt) c.warned = true;
    S.corpses.push(c); slowT = 0;
    Bus.emit('corpse:add', c);
    return c;
  }
  Bus.on('agent:job', (a, b) => { if (a && b && BUILDINGS[b.type]) a.beruf = Leute.beruf(b.type, a); });
  const roleOf = a => a.beruf || (['knecht', 'vroni', 'sepp'].includes(a.base) ? Leute.stand(a) : 'Bewohner');
  const fromAgent = (a, cause, tainted, job) => a && add('mensch', a.x, a.z, { name: a.name, title: (job && job.name) || roleOf(a), look: a.base || a.look, seed: a.v || a.id, hd: a.hd, cause, tainted, g: a.g, haut: a.haut });
  Bus.on('agent:dead', (a, cause, job) => fromAgent(a, cause || 'kampf', a.sick > 0, job));   // job = { type, name } der letzten Stelle (drittes Argument des Ereignisses)
  Bus.on('agent:died', (a, cause, job) => fromAgent(a, cause || 'plague', true, job));
  Bus.on('foe:dead', f => { if (f) add(f.kind === 'wolf' ? 'wolf' : 'feind', f.x, f.z, { sub: f.kind === 'wolf' ? null : f.kind, seed: f.id, hd: f.hd, cause: 'kampf', gun: !!f.gun, look: f.kind }); });
  const fromCow = (c, cause) => c && add('kuh', c.x, c.z, { name: c.name, hue: c.hue, seed: c.id, hd: c.hd, cause, tainted: c.sick > 0 || cause === 'plague' });
  Bus.on('cow:dead', (c, cause) => fromCow(c, cause || 'wolf'));
  Bus.on('cow:died', (c, cause) => fromCow(c, cause || 'plague'));

  // ------------------------------ Grabstellen ------------------------------
  const treeNear = (x, z, r) => { const S = Sim.S; for (let i = 0; i < World.trees.length; i++) { const t = World.trees[i]; if (Math.abs(t.x - x) < r && Math.abs(t.z - z) < r && !(i < World.playTreeCount && S.trees[i] !== undefined)) return true; } return false; };
  const spotFree = (x, z) => Terrain.inPlay(x, z) && !Terrain.isWater(x, z) && !X.blocked(x, z) && Terrain.slope(x, z) < 0.5;
  // Nächster freier Platz auf dem Friedhof neben der Kapelle: [x, z, Drehung] – Reihe um Reihe von der Kapelle weg
  function graveSpot() {
    const S = Sim.S, k = S.buildings.find(b => b.type === 'kapelle' && b.prog >= 1); if (!k) return null;
    const s = BUILDINGS.kapelle.size, taken = S.graves.map(g => [g.x, g.z]);
    for (const c of S.corpses) if (c.gx !== undefined) taken.push([c.gx, c.gz]);
    for (const side of [1, -1]) for (let i = 0; i < 48; i++) {
      const row = Math.floor(i / K.graveRow), col = i % K.graveRow;
      const p = Sim.localToWorld(k, side * (s[0] / 2 + 2.4 + row * K.graveGap * 1.15), (col - (K.graveRow - 1) / 2) * K.graveGap - 0.4);
      if (!spotFree(p[0], p[1]) || taken.some(t => dist2(t[0], t[1], p[0], p[1]) < 1.2) || treeNear(p[0], p[1], 1.1)) continue;
      return [+p[0].toFixed(2), +p[1].toFixed(2), k.rot * Math.PI / 2];
    }
    return null;
  }
  // Stelle am Waldrand (beim nächsten Baum), sonst ein Stück abseits
  function edgeSpot(c) {
    const S = Sim.S; let best = null, bd = 60;
    for (let i = 0; i < World.playTreeCount; i++) {
      if (S.trees[i] !== undefined) continue;
      const t = World.trees[i], d = dist2(t.x, t.z, c.x, c.z); if (d >= bd) continue;
      const a = Math.atan2(c.x - t.x, c.z - t.z), x = t.x + Math.sin(a) * 1.7, z = t.z + Math.cos(a) * 1.7;
      if (spotFree(x, z)) { bd = d; best = [x, z]; }
    }
    if (best) return [+best[0].toFixed(2), +best[1].toFixed(2), 0];
    for (let k = 0; k < 12; k++) { const a = k * TAU / 12, x = c.x + Math.sin(a) * 9, z = c.z + Math.cos(a) * 9; if (spotFree(x, z)) return [+x.toFixed(2), +z.toFixed(2), 0]; }
    return [c.x, c.z, 0];
  }
  // Auf Gräbern wird nicht gebaut
  Sim.hooks.canPlace.push((type, x, z, rot, r) => {
    const S = Sim.S; if (!S || !S.graves || !S.graves.length) return undefined;
    for (const g of S.graves) if (g.x > r.x0 - 1 && g.x < r.x1 + 1 && g.z > r.z0 - 1 && g.z < r.z1 + 1) return 'Hier ist der Friedhof';
    return undefined;
  });

  // ------------------------------- Wegräumen -------------------------------
  const mine = st => st.kad !== undefined;
  // Träger lösen (ohne den Kadaver zu entfernen); liegt er auf der Trage, bleibt er an Ort und Stelle liegen
  // Endet der Trageauftrag von außen (Krankheit, Aufbieten, Tod …), bleibt der Kadaver liegen und wird wieder frei
  X.DUTY_END.kadaver = (a, d) => { const c = get(d.c); if (c && c.by === a.id) { a.duty = d; release(c); } else if (a.carry === 'kadaver') a.carry = null; };
  function release(c) {
    const a = c.by && Sim.getA(c.by);
    if (a && a.duty && a.duty.k === 'kadaver' && a.duty.c === c.id) {
      a.duty = null;
      if (a.plan.some(mine)) a.plan = [];
      if (a.carry === 'kadaver') a.carry = null;
      if (c.carried) { c.x = a.x; c.z = a.z; }
    }
    const was = c.carried; c.by = null; c.carried = false; delete c.gx; delete c.gz; delete c.gr;
    if (was) Bus.emit('corpse:drop', c);
  }
  function rollLoot(c) {
    if (c.loot) return c.loot;
    const L = K.loot[c.sub], out = []; if (!L) return out;
    out.push({ res: 'taler', n: rnd(L.taler) });
    if (L.gewehr !== undefined && RES.gewehr && Math.random() < (c.gun ? L.gewehrGun : L.gewehr)) out.push({ res: 'gewehr', n: 1 });
    if (L.munition !== undefined && RES.munition && Math.random() < L.munition) out.push({ res: 'munition', n: rnd(L.munitionN) });
    return out;
  }
  // Endgültig austragen. how: 'grab' (Mensch beigesetzt) | 'verscharrt' | 'zerfall' | 'entfernt'
  function settle(c, how, a) {
    const S = Sim.S, i = S.corpses.indexOf(c); if (i < 0) return false;
    const age = c.picked !== undefined ? c.picked : c.age, spot = c.gx !== undefined ? [c.gx, c.gz, c.gr || 0] : null;
    release(c); S.corpses.splice(i, 1);
    const got = [], who = a ? a.name : 'Man';
    if (how === 'grab' || how === 'verscharrt') {
      if (c.kind === 'mensch') {
        how = 'grab';
        const p = spot || graveSpot() || edgeSpot(c);
        const g = { id: S.nextId++, name: c.name, title: c.title, day: c.day, x: p[0], z: p[1], rot: p[2], at: S.day, text: `Hier ruht ${c.name}, ${c.title}, † Tag ${c.day}` };
        S.graves.push(g); Sim.addStat('kadaver.graeber', 1);
        S.kadaver.trauer = Math.min(K.sat.trauerMax, S.kadaver.trauer + K.sat.burial);
        Bus.emit('grave:add', g, a || null);
        toast(`${c.name} ist ${S.buildings.some(b => b.type === 'kapelle') ? 'bei der Kapelle' : 'am Waldrand'} beigesetzt worden. Die Totenglocke läutet – die Trauer wird vergehen.`);
      } else {
        how = 'verscharrt';
        if (c.kind === 'kuh' && c.cause !== 'cull' && !c.tainted && !c.rot && age <= K.meatHours) got.push({ res: 'proviant', n: K.meat });
        if (c.kind === 'wolf' && !c.rot) got.push({ res: 'fell', n: 1 });
        if (c.kind === 'feind') for (const l of rollLoot(c)) got.push(l);
        for (const l of got) { S.res[l.res] = (S.res[l.res] || 0) + l.n; if (l.res === 'fell') Sim.addStat('produced.fell', l.n); }
        Sim.addStat('kadaver.verscharrt', 1);
        const txt = got.map(l => `${l.n} ${RES[l.res].name}`).join(', ');
        if (got.length) Bus.emit('loot', c, got, a || null);
        // nach einem großen Gefecht liegen viele Tote: ohne Beute wird nicht jeder einzeln gemeldet (höchstens einer je K.quiet Sekunden)
        const stumm = c.kind === 'feind' && !got.length && S.t >= plainT - K.quiet && S.t < plainT; if (c.kind === 'feind' && !got.length && !stumm) plainT = S.t + K.quiet;
        if (!stumm) toast(c.kind === 'kuh' || c.kind === 'sau' ? `${who === 'Man' ? 'Der Kadaver von ' + c.name + ' ist verscharrt' : who + ' hat ' + c.name + ' verscharrt'}${txt ? ` – vom frischen Riss ließ sich noch Fleisch retten (+${txt})` : ''}.`
          : c.kind === 'wolf' ? `Der Wolfskadaver ist verscharrt${txt ? ` (+${txt})` : c.rot ? ' – das Fell war nicht mehr zu gebrauchen' : ''}.`
          : `Der tote ${FOE[c.sub] || 'Fremde'} ist am Waldrand verscharrt${txt ? `. Beute: ${txt}` : ''}.`, got.length ? 'good' : undefined);
      }
    } else if (how === 'zerfall') {
      Sim.addStat('kadaver.zerfallen', 1);
      if (c.kind === 'mensch') { S.kadaver.trauer = Math.min(K.sat.trauerMax, S.kadaver.trauer + K.sat.lost); toast(`Von ${c.name} sind nur Gebeine geblieben – niemand hat den Leichnam zur Kapelle getragen. Das lastet auf den Leuten.`, 'warn'); }
      else toast(`${der(c)} ist zu Knochen zerfallen.`);
    }
    Bus.emit('corpse:cleared', c, how, got, a || null);
    return true;
  }
  X.DUTIES.kadaver = a => {
    const c = get(a.duty.c);
    if (!c || c.by !== a.id) { a.duty = null; if (a.carry === 'kadaver') a.carry = null; return null; }
    const mark = plan => { for (const st of plan) st.kad = c.id; return plan; };
    const human = c.kind === 'mensch', what = human ? c.name : c.kind === 'kuh' ? c.name : c.kind === 'wolf' ? 'den Wolf' : 'den Toten';
    if (!c.carried) {
      if (block()) { release(c); return null; }
      const ang = Math.atan2(a.x - c.x, a.z - c.z);
      return mark([X.go(c.x + Math.sin(ang) * 0.9, c.z + Math.cos(ang) * 0.9, human ? `Geht zu ${c.name} (†)` : 'Geht zum Kadaver'),
        X.anim('gather', K.pickTime, human ? `Bahrt ${c.name} auf` : `Lädt ${what} auf`, { fx: c.x, fz: c.z }), X.act('kadPick', { c: c.id })]);
    }
    if (c.gx === undefined) { const p = (human && graveSpot()) || edgeSpot(c); c.gx = p[0]; c.gz = p[1]; c.gr = p[2]; }
    const chapel = human && Sim.S.buildings.some(b => b.type === 'kapelle' && b.prog >= 1);
    return mark([X.go(c.gx + 0.9, c.gz + 0.3, human ? (chapel ? `Trägt ${c.name} zur Kapelle` : `Trägt ${c.name} zu Grabe`) : `Schleppt ${what} zum Waldrand`),
      X.anim('chop', human ? K.graveTime : K.digTime, human ? `Hebt ein Grab für ${c.name} aus` : `Verscharrt ${what}`, { fx: c.gx, fz: c.gz }), X.act('kadDone', { c: c.id })]);
  };
  X.ACTIONS.kadPick = (a, st) => {
    const c = get(st.c);
    if (!c || c.by !== a.id || !a.duty || a.duty.k !== 'kadaver') { a.plan = []; return; }
    c.carried = true; c.picked = c.age; a.carry = 'kadaver';
    Bus.emit('corpse:pickup', c, a);
  };
  X.ACTIONS.kadDone = (a, st) => {
    const c = get(st.c); a.carry = null;
    if (!c || c.by !== a.id) { if (a.duty && a.duty.k === 'kadaver') a.duty = null; return; }
    settle(c, c.kind === 'mensch' ? 'grab' : 'verscharrt', a);
    a.status = 'Hat seine Pflicht getan';
  };
  const idle = a => !a.duty && !a.arriving && !(a.sick > 0);
  function nearest(c, ok) {
    let best = null, bd = 1e9;
    for (const a of Sim.S.agents) { if (!idle(a) || !ok(a)) continue; const d = dist2(a.x, a.z, c.x, c.z); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  function assign(S) {
    for (const c of S.corpses) {
      if (!c.by) { if (c.carried) c.carried = false; continue; }
      const a = Sim.getA(c.by);
      if (!a || !a.duty || a.duty.k !== 'kadaver' || a.duty.c !== c.id) { if (a && a.carry === 'kadaver') a.carry = null; release(c); }
      else if (c.carried) { c.x = a.x; c.z = a.z; }
    }
    const why = block();
    if (why) {   // bei Gefahr lässt jeder alles fallen; bei Einbruch der Nacht wird nur zu Ende getragen, was schon auf der Trage liegt
      for (const c of S.corpses) if (c.by && (why === 'gefahr' || !c.carried)) release(c);
      if (why === 'gefahr') calmT = K.calm;
      return;
    }
    if (calmT > 0) { calmT -= 1; return; }   // erst wenn die Luft eine Weile rein ist
    const open = S.corpses.filter(c => !c.by && (c.prio || !X.gewitter()));   // im Gewitter geht nur hinaus, wer eigens geschickt wird
    if (!open.length) return;
    const rank = c => (c.prio ? 1000 : 0) + (c.kind === 'mensch' ? 500 : 0) + (c.rot ? 100 : 0) + Math.min(99, c.age);
    open.sort((p, q) => rank(q) - rank(p));
    for (const c of open) {
      // freie Bewohner zuerst; sonst der nächste Arbeiter – er bringt erst seinen Arbeitsgang zu Ende (außer bei Vorrang)
      const a = c.prio ? nearest(c, () => true) : nearest(c, q => !q.job && !q.asleep) || nearest(c, q => !!q.job);
      if (!a) break;
      take(c, a, c.prio || !a.job);
    }
  }
  function take(c, a, now) {
    c.by = a.id; a.duty = { k: 'kadaver', c: c.id };
    if (now) { X.releaseHolds(a); a.plan = []; a.carry = null; a.asleep = false; }
  }
  function prioritize(id) {
    const c = get(id); if (!c) return false;
    c.prio = true; slowT = 0;
    const a = c.by && Sim.getA(c.by);
    if (a && !c.carried && !a.plan.some(mine) && !block()) { X.releaseHolds(a); a.plan = []; a.carry = null; }
    return true;
  }

  // ----------------------------- Folgen: Trauer ----------------------------
  function malus() {
    const S = Sim.S; if (!S || !S.corpses) return 0;
    let m = 0, r = 0;
    for (const c of S.corpses) { if (c.kind === 'mensch') m++; else if (c.rot) r++; }
    return Math.min(K.sat.menschMax, m * K.sat.mensch) + Math.min(K.sat.rotMax, r * K.sat.rot) + S.kadaver.trauer;
  }
  // -------------------------- Folgen: Seuche, Wölfe -------------------------
  const rotK = c => clamp(0.5 + (c.age - K.rotAfter) / 24, 0.5, 2) * (c.tainted ? 2 : 1);   // je länger er liegt, desto gefährlicher
  function risk() {
    const S = Sim.S, out = { plague: 0, cattle: 0, wolf: 0 }; if (!S || !S.corpses) return out;
    let n = 0;
    for (const c of S.corpses) if (c.rot) { n++; out.plague += K.plague * rotK(c); out.cattle += K.cattle * rotK(c); }
    const cf = Sim.diff('corpse');   // Schwierigkeitsgrad: Folgen liegengelassener Kadaver
    out.plague *= cf; out.cattle *= cf; out.wolf = n ? (1 - Math.pow(1 - K.wolfChance, n)) * cf : 0;
    return out;
  }
  function contagion(S, dh) {
    if (!Sim.events || !Sim.events.trigger) return;
    for (const c of S.corpses) {
      if (!c.rot) continue;
      const k = rotK(c) * dh * Sim.diff('corpse');
      if (Math.random() < K.plague * k) {
        const near = S.agents.filter(a => !a.arriving && !a.asleep && !X.imHaus(a) && !(a.sick > 0) && !(S.t < a.immune) && dist2(a.x, a.z, c.x, c.z) < K.radius);
        if (near.length) {
          const a = pick(near);
          toast(`${der(c)} verwest ${where(c)} – ${a.name} hat sich daran das Fieber geholt! Räumt ihn endlich weg.`, 'warn');
          Sim.addStat('kadaver.seuche', 1); Sim.events.trigger('plague', { warn: 0, ids: [a.id] });
        }
      }
      if (Math.random() < K.cattle * k) {
        const near = S.cows.filter(q => !(q.sick > 0) && !(S.t < q.immune) && dist2(q.x, q.z, c.x, c.z) < K.cowRadius);
        if (near.length) {
          const q = pick(near);
          toast(`${der(c)} verwest ${where(c)} – ${q.name} hat sich daran angesteckt! Räumt ihn endlich weg.`, 'warn');
          Sim.addStat('kadaver.seuche', 1); Sim.events.trigger('cattlePlague', { warn: 0, ids: [q.id] });
        }
      }
    }
  }
  // Stelle in Witterungsweite des Kadavers, an der das Rudel aus dem Dunkel tritt: abseits der Häuser, möglichst zum Waldrand hin
  function lureSpot(c) {
    const out = Math.atan2(c.x, c.z);
    for (const r of [K.lure[1], (K.lure[0] + K.lure[1]) / 2, K.lure[0]]) for (const k of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
      const x = c.x + Math.sin(out + k) * r, z = c.z + Math.cos(out + k) * r;
      if (!spotFree(x, z) || Math.hypot(x, z) > Terrain.PLAY_R - 4) continue;
      if (Sim.S.buildings.some(b => !BUILDINGS[b.type].open && dist2(b.x, b.z, x, z) < 9)) continue;
      return [x, z];
    }
    return null;
  }
  function wolves(S) {
    if (!X.isNight()) return;
    const id = S.clock >= BALANCE.nightFrom ? S.day : S.day - 1;
    if (S.kadaver.night === id) return;
    S.kadaver.night = id;   // je Nacht wird einmal gewürfelt
    const r = risk().wolf;
    if (!(r > 0) || !Sim.kampf || Sim.kampf.threat() || Sim.kampf.pending() || Math.random() >= r) return;
    const c = S.corpses.find(q => q.rot);
    toast(`Der Aasgeruch lockt Wölfe an: ${derIm(c)} liegt noch immer ${where(c)}!`, 'warn');
    Sim.addStat('kadaver.woelfe', 1);
    // Das Rudel taucht beim Kadaver auf (Sim.kampf.spawn nimmt einen Ort, aber kein Ziel „Aas“ – danach jagt es wie jedes Rudel)
    const p = lureSpot(c);
    Sim.kampf.spawn('wolf', rnd(K.wolves), Object.assign({ warn: (BALANCE.kampf && BALANCE.kampf.warn.wolf) || 12 }, p ? { x: p[0], z: p[1] } : {}));
  }

  // Wölfe gehen ans Aas (Öffnung Sim.kampf.lures): verwesende Tierkadaver locken das Rudel zum Fressen – danach zieht es satt ab, der Kadaver ist abgenagt
  if (Sim.kampf && Sim.kampf.lures) Sim.kampf.lures.push(S => (S.corpses || []).filter(c => c.rot && !c.carried && c.kind !== 'mensch').map(c => ({ x: c.x, z: c.z, kind: 'aas',
    take: () => { if (!S.corpses.includes(c)) return false; c.gnawed = true; c.age = Math.max(c.age, K.boneAfter - 12); Sim.addStat('kadaver.gefressen', 1); return true; } })));

  // --------------------------------- Takt ----------------------------------
  const fresh = () => ({ trauer: 0, night: 0, folgen: false });
  Sim.hooks.newGame.push(S => { S.corpses = []; S.graves = []; S.kadaver = fresh(); });
  Sim.hooks.migrate.push(S => {
    if (!Array.isArray(S.corpses)) S.corpses = [];
    if (!Array.isArray(S.graves)) S.graves = [];
    const f = fresh(); if (!S.kadaver || typeof S.kadaver !== 'object') S.kadaver = f;
    for (const k in f) if (S.kadaver[k] === undefined) S.kadaver[k] = f[k];
    if (S.trader && S.trader.prices && S.trader.prices.fell === undefined) S.trader.prices.fell = BALANCE.prices.fell;
    for (const a of S.agents) {   // Aufträge, deren Kadaver es nicht mehr gibt
      if (a.duty && a.duty.k === 'kadaver' && !S.corpses.some(c => c.id === a.duty.c && c.by === a.id)) { a.duty = null; if (a.carry === 'kadaver') a.carry = null; if (a.plan && a.plan.some(mine)) a.plan = []; }
    }
  });
  Sim.hooks.update.push((dt, S) => {
    if (!S.corpses || !S.kadaver || S.mode === 'menu') return;   // im Titelbild passiert nichts
    const k = S.kadaver;
    if (k.trauer > 0) k.trauer = Math.max(0, k.trauer - dt * K.sat.fade);
    if (S.corpses.length || k.trauer > 0) {
      const m = malus();
      if (m > 0) { const was = S.sat; S.sat = Math.max(0, S.sat - m); S.workSpeed *= (0.7 + 0.5 * S.sat / 100) / (0.7 + 0.5 * was / 100); }
    }
    if (!S.corpses.length) { hAcc = 0; return; }
    // Liegezeit in Spielstunden – im selben Takt wie die Uhr (nachts schneller)
    const dh = S.frozenClock ? 0 : dt * 24 / BALANCE.dayLength * (S.clock > 21.5 || S.clock < 4.5 ? BALANCE.nightSpeed : 1);
    for (const c of S.corpses) c.age += dh;
    hAcc += dh; slowT -= dt;
    if (slowT > 0) return;
    slowT = 1; const span = hAcc; hAcc = 0;
    for (const a of S.agents) if (a.job && !a.beruf) { const b = Sim.getB(a.job); if (b) a.beruf = Leute.beruf(b.type, a); }
    for (const c of S.corpses.slice()) {
      if (c.age >= K.boneAfter) { settle(c, 'zerfall'); continue; }
      if (!c.warned && c.age >= K.warnAt) {
        c.warned = true;
        toast(`${der(c)} liegt ${S.day > c.day ? 'seit gestern' : 'schon seit Stunden'} ${where(c)} und beginnt bald zu verwesen – das bringt Seuchen und lockt nachts die Wölfe an. Lass ihn wegräumen!`, 'warn');
      }
      if (!c.rot && c.age >= K.rotAfter) {
        c.rot = true; Bus.emit('corpse:rot', c);
        toast(`${der(c)} verwest ${where(c)}! Seuchengefahr für Leute und Vieh in der Nähe – und der Geruch zieht Wölfe an.`, 'warn');
      }
    }
    assign(S);
    if (active()) { contagion(S, span); wolves(S); }
  });

  const bury = id => { const c = get(id); return !!c && settle(c, c.kind === 'mensch' ? 'grab' : 'verscharrt', null); };
  return {
    list, graves: () => (Sim.S && Sim.S.graves) || [], get, add, bury, clear: bury,
    remove(id) { const c = get(id); if (!c) return null; settle(c, 'entfernt', null); return c; },
    prioritize, label, den, block, malus, risk, active,
    allow(on) { Sim.S.kadaver.folgen = !!on; },
  };
})();
