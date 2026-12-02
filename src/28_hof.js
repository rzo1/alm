// ---------------------------------------------------------------------------
// HOF: Hühnerstall mit Hühnern und Eiern, Adler als Naturereignis, Almküche mit Rezepten.
// Reine Spiellogik (kein DOM, kein three.js) – die Darstellung liegt in 69_hof_view.js.
//
// Öffentliche API  Sim.hof:
//   hens()                          alle Hühner (S.hens)
//   buyHen(stallId) → bool          Huhn kaufen (BALANCE.hof.henPrice Taler); es ist sofort da – ein Korb Hennen kommt nicht
//                                   einzeln den Saumpfad herauf, und so geht es auch im Winter und ohne Händler
//   henBlock(stallId) → text        warum gerade kein Huhn gekauft werden kann ('' = Kauf möglich)
//   addHen(stallId) → Huhn          Huhn ohne Kosten und Prüfung einsetzen (Missionen, Tests)
//   setShut(stallId, on)            Hühner einsperren / wieder herauslassen (im Stall sind sie vor dem Adler sicher)
//   eagle(opt) → Adler              Adler sofort auslösen; opt: { x, z, warn (Sek. Kreisen vor dem Sturzflug), target (Huhn-Id) }
//   recipes()                       Rezeptliste (RECIPES)
//   setRecipe(buildingId, recipe, on)   Rezeptschalter einer Almküche
//   recipeOn(building, recipe) → bool
//   missing(recipe) → [Waren]       was für ein Rezept gerade im Vorrat fehlt
//
// Bus-Ereignisse:
//   'hen:add' (huhn) · 'hen:lost' (huhn, ursache: 'adler' | 'abriss') · 'hen:cluck' (huhn)
//   'eagle:warn' (adler) · 'eagle:cry' (adler) · 'eagle:strike' (adler, huhn) · 'eagle:scared' (adler, bewohner) · 'eagle:gone' (hatBeute)
//   'cooked' (rezeptId, gebäude, bewohner) · 'dish:eaten' (anzahl) · 'produced' ('ei' | Gericht, n, bewohner) wie im Kern
//
// Zustand in S (alles JSON):
//   S.hens  = [{ id, stall, x, z, hd, st: 'in' | 'out' | 'home', t, e (Legefortschritt 0…1), mv, tx, tz, path?, pi?, hue }]
//   S.eagle = null | { st: 'circle' | 'dive' | 'leave', x, y, z, hd, t, cx, cz, a, r, age, cryT, tries, hen, want, got }
//   S.eagleT  Sekunden bis zum nächsten zufälligen Adler (läuft nur im Endlosspiel) · S.hofT  Takt fürs Eiersammeln
//   Hühnerstall: b.eggs (Eier im Nest), b.shut (eingesperrt), b.col (Id des Bewohners, der gerade sammelt)
//   Almküche:    b.rec ({ rezept: false } = abgeschaltet; fehlt = alles erlaubt), b.ri (Zeiger fürs Reihum)
//   Eiersammeln läuft als Sonderauftrag a.duty = { k: 'eier', stall, s, n }
//
// Kennzeichnungen an Waren: RES.x.perish = Sekunden (verderblich – den Verderb selbst baut der Kern später),
//   RES.x.dish = true (eignet sich zum Bewirten im Gasthaus). Am Gebäude: BUILDINGS.huehnerstall.small = true (Kleinbau).
// ---------------------------------------------------------------------------
RES.ei = { name: 'Eier', perish: 2160 };
RES.mehl = { name: 'Mehl' };
RES.schmarrn = { name: 'Kaiserschmarrn', perish: 720, dish: true };
RES.kuchen = { name: 'Hollerkuchen', perish: 1440, dish: true };
RES.nocken = { name: 'Kasnocken', perish: 720, dish: true };
RES_ORDER.push('ei', 'mehl', 'schmarrn', 'kuchen', 'nocken');
// Gerichte sättigen deutlich mehr als ihre Zutaten zusammen (Eier 1, Milch 1, Jungkäse 2, Sirup 1; Mehl ist roh nicht essbar)
FOOD.push(['ei', 1], ['schmarrn', 6], ['kuchen', 9], ['nocken', 5]);
Object.assign(BALANCE.prices, { ei: 2, schmarrn: 10, kuchen: 20, nocken: 10 });
BALANCE.buy.mehl = 2;
BALANCE.hof = {
  henPrice: 3, eggTime: 75, eggCap: 12, shutLay: 0.25,   // ein frei laufendes Huhn legt alle 75 s ein Ei, eingesperrt nur ein Viertel davon
  henSpeed: 1.1, dusk: 19.5, dawn: 5.5,                  // ab der Dämmerung gehen die Hühner von selbst hinein
  fetchIdle: 2, fetchBusy: 6,                            // ab so vielen Eiern holt sie ein freier Bewohner bzw. notfalls jemand mit Arbeit
  eagleEvery: [300, 700], eagleWarn: 14, eagleGuard: 6,  // Adler: Abstand in Sekunden, Vorwarnzeit, Schutzradius eines Bewohners
  dishFest: 6, dishFestMax: 12,                          // Schmankerl auf dem Tisch heben die Stimmung ein wenig
};
// Legeleistung je Jahreszeit (im Winter kaum)
SEASONS.fruehling.lay = 1; SEASONS.sommer.lay = 1; SEASONS.herbst.lay = 0.7; SEASONS.winter.lay = 0.12;

BUILDINGS.huehnerstall = { name: 'Hühnerstall', size: [5, 5], h: 3.2, cost: { bretter: 5 }, buildTime: 6, small: true, hens: 6,
  desc: 'Ein kleiner Stall mit Hühnerleiter und Auslauf. Die Hennen scharren tagsüber draußen und legen Eier, abends gehen sie von selbst hinein.' };
BUILDINGS.kueche = { name: 'Almküche', size: [7, 6], h: 5.5, cost: { bretter: 12 }, buildTime: 10, worker: 'Köchin', look: 'knecht',
  desc: 'Am Herd und im Backofen entstehen aus Eiern, Milch und Mehl Kaiserschmarrn, Kuchen und Kasnocken – nahrhaft und beim Händler begehrt.' };
BUILD_ORDER.push('huehnerstall', 'kueche');

// Rezepte der Almküche: id = erzeugte Ware. Der Kuchen nimmt Holundersirup statt roher Dolden, weil rohe Dolden im Kern
// nie im Vorrat liegen bleiben (der Sirupkocher verarbeitet jede Ernte sofort).
const RECIPES = [
  { id: 'schmarrn', n: 1, in: { ei: 2, milch: 1, mehl: 1 }, time: 12, verb: 'Bäckt Kaiserschmarrn' },
  { id: 'kuchen', n: 1, in: { ei: 2, mehl: 1, milch: 1, sirup: 1 }, time: 16, verb: 'Bäckt Hollerkuchen' },
  { id: 'nocken', n: 1, in: { kaese: 1, mehl: 1 }, time: 10, verb: 'Kocht Kasnocken' },
];

(() => {
  const X = Sim.X, H = BALANCE.hof, DEF = BUILDINGS.huehnerstall;
  const S = () => Sim.S;
  const stallOf = h => Sim.getB(h.stall);
  const ladder = b => Sim.localToWorld(b, 0, 1.3);          // Fuß der Hühnerleiter (im Auslauf)
  const gate = b => Sim.localToWorld(b, 0, DEF.size[1] / 2 + 1.3);   // vor dem Gatter
  const dusk = () => !S().frozenClock && (S().clock >= H.dusk || S().clock < H.dawn);
  const hensOf = b => S().hens.filter(h => h.stall === b.id);
  const room = b => DEF.hens - hensOf(b).length;

  // ------------------------------- Hühner ----------------------------------
  function addHen(stallId) {
    const b = Sim.getB(stallId); if (!b || b.type !== 'huehnerstall') return null;
    const p = gate(b);
    const h = { id: S().nextId++, stall: b.id, x: p[0] + Math.random() * 2 - 1, z: p[1] + Math.random() * 2 - 1, hd: Math.random() * TAU, st: 'out', t: Math.random() * 3, e: Math.random() * 0.5, mv: false, tx: 0, tz: 0, hue: Math.floor(Math.random() * 3) };
    S().hens.push(h); Bus.emit('hen:add', h); return h;
  }
  function henBlock(stallId) {
    const b = Sim.getB(stallId);
    if (!b || b.type !== 'huehnerstall' || !X.done(b)) return 'Der Hühnerstall ist noch nicht fertig.';
    if (room(b) <= 0) return `Der Stall ist voll (${DEF.hens} Hühner) – baue einen weiteren Hühnerstall.`;
    if (S().res.taler < H.henPrice) return `Zu wenig Taler (${Math.floor(S().res.taler)} von ${H.henPrice}).`;
    return '';
  }
  function buyHen(stallId) {
    if (henBlock(stallId)) return false;
    S().res.taler -= H.henPrice;
    return !!addHen(stallId);
  }
  function setShut(stallId, on) { const b = Sim.getB(stallId); if (b && b.type === 'huehnerstall') b.shut = !!on; }
  function sendHome(h, b) {
    const g = gate(b), l = ladder(b);
    h.path = (dist2(h.x, h.z, g[0], g[1]) > 12 ? Sim.findPath(h.x, h.z, g[0], g[1]) : [g]).concat([l]);
    h.pi = 0; h.st = 'home'; h.mv = true;
  }
  function removeHen(h, cause) {
    const i = S().hens.indexOf(h); if (i < 0) return;
    S().hens.splice(i, 1); Bus.emit('hen:lost', h, cause);
  }
  function stepHen(h, dt, night, wantInAll) {
    const b = stallOf(h); if (!b) return;
    const wantIn = wantInAll || !!b.shut;
    // Legen: nur am Tag; draußen beim Scharren am besten, eingesperrt deutlich weniger, im Winter kaum
    if (!night && Sim.usable(b) && (b.eggs || 0) < H.eggCap) {
      const lay = SEASONS[S().season].lay;
      h.e += dt / H.eggTime * (lay === undefined ? 1 : lay) * (h.st === 'in' ? H.shutLay : 1);
      if (h.e >= 1) { h.e = 0; b.eggs = (b.eggs || 0) + 1; Bus.emit('hen:cluck', h); }
    }
    if (h.st === 'in') {
      if (wantIn) return;
      h.t -= dt; if (h.t > 0) return;
      const l = ladder(b), g = gate(b);
      h.x = l[0]; h.z = l[1]; h.st = 'out'; h.mv = true; h.tx = g[0] + Math.random() - 0.5; h.tz = g[1] + Math.random() * 0.6;
      return;
    }
    if (h.st === 'home') {
      if (!h.path || X.follow(h, h.path, H.henSpeed * 2, dt)) { delete h.path; delete h.pi; h.st = 'in'; h.mv = false; h.t = Math.random() * 4; }
      return;
    }
    if (wantIn) { sendHome(h, b); return; }
    if (h.mv) {
      const dx = h.tx - h.x, dz = h.tz - h.z, d = Math.hypot(dx, dz), s = H.henSpeed * dt;
      if (d <= s) { h.x = h.tx; h.z = h.tz; h.mv = false; h.t = 2 + Math.random() * 6; }
      else { h.x += dx / d * s; h.z += dz / d * s; h.hd = Math.atan2(dx, dz); }
      return;
    }
    h.t -= dt;
    if (h.t <= 0) {
      // neues Fleckchen im Auslauf vor dem Stall suchen (gerade Linie, kein Wegenetz nötig)
      const p = Sim.localToWorld(b, Math.random() * 9 - 4.5, DEF.size[1] / 2 + 0.9 + Math.random() * 6);
      if (Terrain.inPlay(p[0], p[1]) && !Terrain.isWater(p[0], p[1]) && !X.blocked(p[0], p[1]) && X.los(h.x, h.z, p[0], p[1])) { h.tx = p[0]; h.tz = p[1]; h.mv = true; }
      else h.t = 1;
    } else if (Math.random() < dt * 0.03) Bus.emit('hen:cluck', h);
  }

  // ----------------------------- Eier einsammeln ---------------------------
  // Kein eigener Arbeiter: Liegen genug Eier im Nest, bekommt ein Bewohner den Sonderauftrag „eier“ – zuerst wer gerade
  // keine Arbeit hat, dann die Köchin, und erst wenn das Nest fast voll ist, der nächstbeste Arbeiter. Der Auftrag greift
  // erst, wenn der laufende Arbeitsgang zu Ende ist (nichts wird fallen gelassen), und endet mit der Ablieferung.
  function endDuty(a) {
    const d = a.duty; if (!d || d.k !== 'eier') return;
    if (d.n > 0) storeEggs(a, d.n);          // unterwegs unterbrochen: die Eier gehen nicht verloren
    const b = Sim.getB(d.stall); if (b && b.col === a.id) b.col = null;
    a.duty = null;
  }
  function storeEggs(a, n) {
    S().res.ei += n; Sim.addStat('produced.ei', n); if (a.carry === 'korb') a.carry = null;
    if (a.duty && a.duty.k === 'eier') a.duty.n = 0;
    Bus.emit('produced', 'ei', n, a);
  }
  X.DUTIES.eier = a => {
    const d = a.duty, b = Sim.getB(d.stall);
    if (d.s || !b || !(b.eggs > 0) || X.isNight()) { endDuty(a); return null; }
    d.s = 1;
    const g = gate(b), store = ['kueche', 'almhaus'].map(t => X.nearestB(t, b.x, b.z)).filter(Boolean)
      .sort((p, q) => dist2(p.x, p.z, b.x, b.z) - dist2(q.x, q.z, b.x, b.z))[0];
    const plan = [X.go(g[0], g[1], 'Geht zum Hühnerstall'), X.anim('gather', 2.5, 'Sammelt Eier ein', { fx: b.x, fz: b.z, snd: 'rustle' }), X.act('eggsTake', { stall: b.id })];
    if (store) { const sd = Sim.doorOf(store); plan.push(X.go(sd[0], sd[1], 'Trägt die Eier heim')); }
    plan.push(X.act('eggsStore'));
    return plan;
  };
  X.ACTIONS.eggsTake = (a, st) => {
    const b = Sim.getB(st.stall), n = b ? b.eggs || 0 : 0; if (!n) return;
    b.eggs = 0;
    if (a.duty && a.duty.k === 'eier') { a.duty.n = n; a.carry = 'korb'; } else storeEggs(a, n);
  };
  X.ACTIONS.eggsStore = a => { if (a.duty && a.duty.k === 'eier' && a.duty.n > 0) storeEggs(a, a.duty.n); a.carry = null; };
  const canFetch = a => !a.arriving && !a.duty && !a.asleep && !(a.sick > 0) && !(a.hp < 0.5);
  function sendCollector(b, a) { a.duty = { k: 'eier', stall: b.id, s: 0, n: 0 }; b.col = a.id; }
  function assignCollectors() {
    if (X.isNight()) return;
    for (const b of S().buildings) {
      if (b.type !== 'huehnerstall' || b.prog < 1) continue;
      if (b.col) { const c = Sim.getA(b.col); if (c && c.duty && c.duty.k === 'eier' && c.duty.stall === b.id) continue; b.col = null; }
      const n = b.eggs || 0; if (n < H.fetchIdle) continue;
      let best = null, bs = 1e9;
      for (const a of S().agents) {
        if (!canFetch(a)) continue;
        const job = a.job && Sim.getB(a.job), cook = job && job.type === 'kueche';
        if (job && !cook && n < H.fetchBusy) continue;
        const score = dist2(a.x, a.z, b.x, b.z) + (!job ? 0 : cook ? 1000 : 2000);
        if (score < bs) { bs = score; best = a; }
      }
      if (best) sendCollector(b, best);
    }
  }

  // -------------------------------- Adler ----------------------------------
  const guardOf = h => S().agents.find(a => !a.asleep && !a.arriving && dist2(a.x, a.z, h.x, h.z) < H.eagleGuard);
  const prey = h => h.st !== 'in' && !guardOf(h);
  function eagle(opt = {}) {
    let cx = opt.x, cz = opt.z;
    if (cx === undefined) {
      // über dem Stall kreisen, vor dem die meisten Hühner frei laufen
      let best = null, bn = 0;
      for (const b of S().buildings) if (b.type === 'huehnerstall') { const n = S().hens.filter(h => h.stall === b.id && h.st !== 'in').length; if (n > bn || !best) { bn = n; best = b; } }
      const p = best ? gate(best) : [0, 0]; cx = p[0]; cz = p[1];
    }
    const a = Math.random() * TAU;
    const e = S().eagle = { st: 'circle', x: cx + Math.sin(a) * 100, y: Terrain.h(cx, cz) + 40, z: cz + Math.cos(a) * 100, hd: 0, t: opt.warn === undefined ? H.eagleWarn : opt.warn,
      cx, cz, a, r: 100, age: 0, cryT: 0, tries: 0, hen: null, want: opt.target || null, got: false };
    Bus.emit('eagle:warn', e);
    if (S().mode !== 'menu') Bus.emit('toast', 'Ein Adler kreist über der Alm! Sperr die Hühner ein oder lass jemanden bei ihnen wachen.', 'warn');
    return e;
  }
  function leave(e) { e.st = 'leave'; e.t = 10; e.hen = null; }
  function stepEagle(e, dt) {
    e.age += dt;
    if (e.st === 'circle') {
      e.r = Math.max(15, e.r - dt * 28); e.a += dt * 9 / e.r;
      const px = e.x, pz = e.z;
      e.x = e.cx + Math.sin(e.a) * e.r; e.z = e.cz + Math.cos(e.a) * e.r; e.hd = Math.atan2(e.x - px, e.z - pz);
      e.y = Terrain.h(e.cx, e.cz) + 18 + (e.r - 15) * 0.25 + Math.sin(e.age * 0.6) * 1.5;   // kommt von hoch oben herein und kreist dann gut sichtbar über den Dächern
      e.cryT -= dt; if (e.cryT <= 0) { e.cryT = 6; Bus.emit('eagle:cry', e); }
      e.t -= dt; if (e.t > 0 || e.r > 15) return;
      const list = S().hens.filter(prey);
      let h = e.want && list.find(q => q.id === e.want);
      if (!h) for (const q of list) if (!h || dist2(q.x, q.z, e.x, e.z) < dist2(h.x, h.z, e.x, e.z)) h = q;
      if (h) { e.st = 'dive'; e.hen = h.id; Bus.emit('eagle:cry', e); }
      else if (++e.tries > 4) leave(e);   // nichts zu holen: nach ein paar Runden zieht er ab
      else e.t = 3;
      return;
    }
    if (e.st === 'dive') {
      const h = S().hens.find(q => q.id === e.hen);
      if (!h || h.st === 'in') { leave(e); return; }
      const g = guardOf(h);
      if (g) {
        Bus.emit('eagle:scared', e, g);
        if (S().mode !== 'menu') Bus.emit('toast', `${g.name} verscheucht den Adler!`, 'good');
        leave(e); return;
      }
      const ty = Terrain.h(h.x, h.z) + 0.4, dx = h.x - e.x, dy = ty - e.y, dz = h.z - e.z, d = Math.hypot(dx, dy, dz), s = 14 * dt;
      if (d <= Math.max(s, 0.8)) {
        e.x = h.x; e.y = ty; e.z = h.z; e.got = true;
        removeHen(h, 'adler'); Bus.emit('eagle:strike', e, h);
        if (S().mode !== 'menu') Bus.emit('toast', 'Der Adler hat ein Huhn geschlagen! Im Stall wären die Hennen sicher gewesen.', 'warn');
        leave(e); return;
      }
      e.x += dx / d * s; e.y += dy / d * s; e.z += dz / d * s; e.hd = Math.atan2(dx, dz);
      return;
    }
    // Abflug: steigt und verschwindet über den Graten
    e.x += Math.sin(e.hd) * 13 * dt; e.z += Math.cos(e.hd) * 13 * dt; e.y += (e.t > 8.5 ? 3 : 7) * dt;
    e.t -= dt; if (e.t <= 0) { S().eagle = null; Bus.emit('eagle:gone', e.got); }
  }

  // ------------------------------- Almküche --------------------------------
  const recipeOn = (b, id) => !b.rec || b.rec[id] !== false;
  const missing = r => Object.keys(r.in).filter(k => (S().res[k] || 0) < r.in[k]);
  function setRecipe(buildingId, id, on) {
    const b = Sim.getB(buildingId); if (!b || b.type !== 'kueche' || !RECIPES.some(r => r.id === id)) return false;
    (b.rec || (b.rec = {}))[id] = !!on; return true;
  }
  // Reihum: nach jedem Gericht kommt zuerst das nächste Rezept dran – so frisst kein Rezept dauerhaft die gemeinsamen Zutaten weg
  function nextRecipe(b) {
    for (let i = 0; i < RECIPES.length; i++) {
      const r = RECIPES[((b.ri || 0) + i) % RECIPES.length];
      if (recipeOn(b, r.id) && !missing(r).length) return r;
    }
    return null;
  }
  X.PLANNERS.kueche = (a, b) => {
    if (a.base === 'knecht' && a.look !== 'koch') { a.look = 'koch'; Bus.emit('agent:look', a); }
    const d = Sim.doorOf(b), r = nextRecipe(b);
    if (!r) {
      const on = RECIPES.filter(q => recipeOn(b, q.id));
      // fehlen nur die Eier, holt die Köchin sie selbst aus dem Nest
      if (on.some(q => q.in.ei) && !a.duty) {
        const st = S().buildings.find(q => q.type === 'huehnerstall' && q.prog >= 1 && q.eggs > 0 && !q.col);
        if (st) { sendCollector(st, a); const p = X.DUTIES.eier(a); if (p) return p; }
      }
      if (dist2(a.x, a.z, d[0], d[1]) > 2.5) return [X.go(d[0], d[1], 'Geht zur Almküche')];
      const miss = [...new Set(on.flatMap(missing))].map(k => RES[k].name);
      return [X.wait(3, on.length ? 'Wartet auf Zutaten: ' + miss.join(', ') : 'Kein Rezept erlaubt')];
    }
    const store = X.nearestB('almhaus', b.x, b.z), sd = store ? Sim.doorOf(store) : d;
    return [X.go(sd[0], sd[1], 'Holt Zutaten'), X.act('cookTake', { r: r.id, b: b.id }), X.go(d[0], d[1], 'Trägt die Zutaten in die Küche'),
      X.anim('work', r.time, r.verb, { busy: b.id, fx: b.x, fz: b.z, snd: 'stir' }), X.act('cookDone', { r: r.id, b: b.id })];
  };
  X.ACTIONS.cookTake = (a, st) => {
    const r = RECIPES.find(q => q.id === st.r), b = Sim.getB(st.b);
    if (!r || !b || !recipeOn(b, r.id) || missing(r).length) { a.plan = [X.wait(2, 'Wartet auf Zutaten')]; return; }
    for (const k in r.in) {
      if (k === 'milch') X.ACTIONS.take(a, { res: 'milch', n: r.in[k] });   // der Kern gleicht dabei die Milch in den Ställen ab
      else S().res[k] -= r.in[k];
    }
    a.carry = 'korb'; b.ri = (RECIPES.indexOf(r) + 1) % RECIPES.length;
  };
  X.ACTIONS.cookDone = (a, st) => {
    const r = RECIPES.find(q => q.id === st.r), b = Sim.getB(st.b); a.carry = null; if (!r) return;
    S().res[r.id] = (S().res[r.id] || 0) + r.n; Sim.addStat('produced.' + r.id, r.n); Sim.addStat('cooked', r.n);
    if (snap) snap[r.id] = (snap[r.id] || 0) + r.n;
    Bus.emit('produced', r.id, r.n, a); Bus.emit('cooked', r.id, b, a);
  };

  // Schmankerl heben die Stimmung: Bei jeder Mahlzeit wird geschaut, wie viele Gerichte vom Tisch verschwunden sind.
  // (Merkzettel nur im Speicher – nach dem Laden zählt schlimmstenfalls eine Mahlzeit nicht mit.)
  const DISHES = RES_ORDER.filter(k => RES[k].dish && FOOD.some(f => f[0] === k));
  let snap = null, lastEat = 0;
  Bus.on('state:new', () => { snap = null; });
  Bus.on('sold', (res, n) => { if (snap && snap[res] !== undefined) snap[res] -= n; });
  function stepDishes() {
    const s = S();
    if (snap && s.eatT > lastEat + 1) {
      let eaten = 0, nutr = 0;
      for (const k of DISHES) { const d = snap[k] - s.res[k]; if (d > 0) { eaten += d; nutr += d * FOOD.find(f => f[0] === k)[1]; } }
      if (eaten > 0) {
        const pop = s.agents.filter(a => !a.arriving).length || 1, need = pop * BALANCE.eatPerHead * BALANCE.rations[s.ration];
        s.festBoost = Math.max(s.festBoost, Math.min(H.dishFestMax, s.festBoost + H.dishFest * Math.min(1, nutr / need)));
        Sim.addStat('eaten.dish', eaten); Bus.emit('dish:eaten', eaten);
      }
    }
    if (!snap) snap = {};
    for (const k of DISHES) snap[k] = s.res[k];
    lastEat = s.eatT;
  }

  // ------------------------------ Einhängen --------------------------------
  const init = s => {
    if (!Array.isArray(s.hens)) s.hens = [];
    if (s.eagle === undefined) s.eagle = null;
    if (s.eagleT === undefined) s.eagleT = H.eagleEvery[0];
    if (s.hofT === undefined) s.hofT = 0;
    if (s.trader) for (const k of ['ei', 'schmarrn', 'kuchen', 'nocken']) if (s.trader.prices[k] === undefined) s.trader.prices[k] = BALANCE.prices[k];
  };
  Sim.hooks.newGame.push(init);
  Sim.hooks.migrate.push(init);
  Sim.hooks.update.push((dt, s) => {
    if (s.hens.length) {
      const night = X.isNight(), wantIn = dusk() || s.weather.rain > 0.5;
      for (let i = s.hens.length - 1; i >= 0; i--) stepHen(s.hens[i], dt, night, wantIn);
      s.hofT -= dt; if (s.hofT <= 0) { s.hofT = 2; assignCollectors(); }
    }
    if (s.eagle) stepEagle(s.eagle, dt);
    else if (s.mode === 'endless' && !s.frozenClock && s.clock > 7 && s.clock < 18 && s.weather.rain < 0.3 && s.hens.some(h => h.st !== 'in')) {
      // von selbst nur im Endlosspiel, bei Tag und trockenem Wetter – und nur, wenn es etwas zu holen gibt
      s.eagleT -= dt;
      if (s.eagleT <= 0) { const ef = Sim.diff('eagle'); s.eagleT = (H.eagleEvery[0] + Math.random() * (H.eagleEvery[1] - H.eagleEvery[0])) / Math.max(0.1, ef); if (ef > 0) eagle(); }
    }
    stepDishes();
  });
  Sim.hooks.demolish.push((b, destroyed) => {
    if (b.type !== 'huehnerstall') return;
    const s = S();
    if (b.col) { const a = Sim.getA(b.col); if (a) { endDuty(a); if (a.plan.some(st => st.f === 'eggsTake')) a.plan = []; } }
    if (!destroyed && b.eggs > 0) { s.res.ei += b.eggs; b.eggs = 0; }
    // die Hennen ziehen in einen anderen Stall mit freiem Platz; für den Rest ist kein Dach mehr da
    let lost = 0;
    for (const h of hensOf(b)) {
      let best = null, bd = 1e9;
      for (const o of s.buildings) if (o !== b && o.type === 'huehnerstall' && o.prog >= 1 && room(o) > 0) { const d = dist2(o.x, o.z, h.x, h.z); if (d < bd) { bd = d; best = o; } }
      if (!best) { removeHen(h, 'abriss'); lost++; continue; }
      h.stall = best.id;
      if (h.st === 'in') { const l = gate(b); h.x = l[0]; h.z = l[1]; }
      sendHome(h, best);
    }
    if (lost && s.mode !== 'menu') Bus.emit('toast', `${lost} ${lost === 1 ? 'Huhn ist' : 'Hühner sind'} ohne Stall davongelaufen.`, 'warn');
    if (s.eagle && s.eagle.hen && !s.hens.some(h => h.id === s.eagle.hen)) leave(s.eagle);
  });

  Sim.hof = { hens: () => S().hens, buyHen, henBlock, addHen, setShut, eagle, recipes: () => RECIPES, setRecipe, recipeOn, missing, RECIPES };
})();
