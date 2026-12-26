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
//   eagleState() → null | { x, y, z, h (Höhe über Grund), st: 'circle' | 'dive' }   der Adler als Ziel (im Abflug nicht mehr)
//   hurtEagle(punkte, von) → 'down' | 'fled' | null   Treffer: holt ihn herunter (ab H.eagleHp Punkten) oder vertreibt ihn für lange Zeit
//   scareEagle(von) → bool          Fehlschuss/Lärm: er dreht für dieses Mal ab
//   eagle(opt) → Adler              Adler sofort auslösen; opt: { x, z, warn (Sek. Kreisen vor dem Sturzflug), target (Huhn-Id) }
//   crowd(stall) → { n, ok, lay (Legefaktor 0…1), risk (Pestgefahr je Tag 0…1), pest (Tage, die die Pest noch dauert), quar (Tage Sperre) }
//   pest(stallId)                   Geflügelpest in diesem Stall ausbrechen lassen (Missionen, Tests) → bool
//   recipes()                       Rezeptliste (RECIPES)
//   setRecipe(buildingId, recipe, on)   Rezeptschalter einer Almküche
//   recipeOn(building, recipe) → bool
//   missing(recipe) → [Waren]       was für ein Rezept gerade im Vorrat fehlt
//   wanted(building) → Rezept|null  was die Köchin als Nächstes kocht: zuerst, wonach im Gasthaus gefragt wird (Sim.gaeste.demand()), sonst reihum
//
// Zusammenspiel: Gerichte (RES.x.dish) stehen im Berggasthaus auf der Karte (27_gaeste.js). Die Mahlzeiten der Bewohner meldet der Kern
//   über Bus 'eaten' ({ ware: menge }, bedarf) – daraus entsteht der Stimmungsbonus; was das Gasthaus ausschenkt, zählt nicht mit.
//   Zutaten und Eier werden am nächstgelegenen Almmittelpunkt geholt bzw. abgegeben (Sim.depot). Wölfe (22_kampf.js) reißen frei laufende
//   Hühner, wenn keine Kuh draußen ist; die Hennen flüchten vor ihnen in den Stall.
//
// Bus-Ereignisse:
//   'hen:pest' (stall, 'aus' | 'über' | 'vorbei') – Geflügelpest bricht aus, springt über, ist überstanden
//   'hen:add' (huhn) · 'hen:lost' (huhn, ursache: 'adler' | 'abriss' | 'wolf' | 'pest') · 'hen:cluck' (huhn) · 'hen:wolf' (huhn, wolf)
//   'eagle:warn' (adler) · 'eagle:cry' (adler) · 'eagle:strike' (adler, huhn) · 'eagle:scared' (adler, bewohner) · 'eagle:gone' (hatBeute)
//   'cooked' (rezeptId, gebäude, bewohner) · 'dish:eaten' (anzahl) · 'produced' ('ei' | Gericht, n, bewohner) wie im Kern
//
// Zustand in S (alles JSON):
//   S.hens  = [{ id, stall, x, z, hd, st: 'in' | 'out' | 'home', t, e (Legefortschritt 0…1), mv, tx, tz, path?, pi?, hue }]
//   S.eagle = null | { st: 'circle' | 'dive' | 'leave', x, y, z, hd, t, cx, cz, a, r, age, cryT, tries, hen, want, got }
//   S.eagleT  Sekunden bis zum nächsten zufälligen Adler (läuft nur im Endlosspiel) · S.hofT  Takt fürs Eiersammeln
//   Hühnerstall: b.eggs (Eier im Nest), b.shut (eingesperrt), b.col (Id des Bewohners, der gerade sammelt),
//                b.pest (Tage, die die Geflügelpest noch dauert), b.quar (Tag, bis zu dem der Stall danach gesperrt ist); S.hofEng (Tag der letzten Gedränge-Warnung)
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
// Eier und Eierspeisen sättigen den Markt (Kern: BALANCE.satt): Der Xaver wird im Tal nur eine begrenzte Menge los – wer ihm den
// Korb überfüllt, bekommt für jedes weitere Ei weniger. Sonst wären Hühner Geld ohne Ende.
Object.assign(BALANCE.satt, { ei: { n: 30, min: 0.1 }, schmarrn: { n: 12, min: 0.3 }, kuchen: { n: 10, min: 0.3 }, nocken: { n: 12, min: 0.3 } });
BALANCE.hof = {
  henPrice: 3, eggTime: 75, eggCap: 12, shutLay: 0.25,   // ein frei laufendes Huhn legt alle 75 s ein Ei, eingesperrt nur ein Viertel davon
  henSpeed: 1.1, dusk: 19.5, dawn: 5.5,                  // ab der Dämmerung gehen die Hühner von selbst hinein
  fetchIdle: 2, fetchBusy: 6,                            // ab so vielen Eiern holt sie ein freier Bewohner bzw. notfalls jemand mit Arbeit
  eagleHp: 34, eagleShy: 4,                              // Adler: ab so vielen Schadenspunkten fällt er; nach einem Treffer bleibt er die vierfache Zeit weg
  eagleEvery: [700, 1500], eagleWarn: 14, eagleGuard: 6,  // Adler: Abstand in Sekunden, Vorwarnzeit, Schutzradius eines Bewohners
  dishFest: 6, dishFestMax: 12,                          // Schmankerl auf dem Tisch heben die Stimmung ein wenig
  dishStock: 6,                                          // liegt von einem Gericht so viel im Vorrat, kocht die Köchin es nicht weiter (es verdürbe nur) – außer das Gasthaus fragt danach
  // Gedränge: Zählen im Umkreis crowdR um einen Stall mehr als crowdOk Hennen (alle Ställe zusammen), legt jede schlechter
  // (Faktor (crowdOk / n) ^ crowdPow – mehr Hennen bringen dann insgesamt WENIGER Eier) und die Geflügelpest droht:
  // je Tag pestP je Henne über dem Maß (höchstens pestMax). Die Pest dauert pestDays Tage, rafft je Tag pestKill der Hennen
  // dahin, verdirbt die Eier, springt mit pestSpread auf Nachbarställe über und sperrt den Stall danach pestQuar Tage.
  crowdR: 32, crowdOk: 12, crowdPow: 1.4, pestP: 0.04, pestMax: 0.7, pestDays: 3, pestKill: 0.4, pestSpread: 0.5, pestQuar: 2,
  wolfScare: 16, wolfSnap: 3.2, wolfBite: 0.5,           // Wölfe: ab dieser Nähe flüchten die Hennen in den Stall; so nah schnappt ein Wolf zu (Chance je Sekunde)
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
  // Als Einbau (Hühnersteige an Stall oder Stadel) liegen Leiter und Auslauf an der Vorderwand des Wirtsgebäudes, seitlich neben dem Eingang
  const depth = b => { const h = b.host && Sim.getB(b.host); return h ? BUILDINGS[h.type].size[1] : DEF.size[1]; };
  const ladder = b => b.host ? Sim.localToWorld(b, 2.6, depth(b) / 2 + 0.3) : Sim.localToWorld(b, 0, 1.3);          // Fuß der Hühnerleiter (im Auslauf)
  const gate = b => Sim.localToWorld(b, b.host ? 2.6 : 0, depth(b) / 2 + 1.3);   // vor dem Gatter
  const dusk = () => !S().frozenClock && (S().clock >= H.dusk || S().clock < H.dawn);
  const hensOf = b => S().hens.filter(h => h.stall === b.id);
  const room = b => Sim.prop(b, 'hens') - hensOf(b).length;
  // ------------------------------- Gedränge --------------------------------
  // Hennen aller Ställe im Umkreis (für jeden Stall einmal je zwei Sekunden gezählt)
  let crowdC = new Map(), crowdT = -1e9;
  function crowdN(b) {
    const s = S();
    if (Math.abs(s.t - crowdT) > 2) {
      crowdT = s.t; crowdC = new Map(); const st = s.buildings.filter(q => q.type === 'huehnerstall'), cnt = {};
      for (const h of s.hens) cnt[h.stall] = (cnt[h.stall] || 0) + 1;
      for (const q of st) { let n = 0; for (const o of st) if (dist2(q.x, q.z, o.x, o.z) <= H.crowdR) n += cnt[o.id] || 0; crowdC.set(q.id, n); }
    }
    return crowdC.get(b.id) || 0;
  }
  const layK = n => n > H.crowdOk ? Math.pow(H.crowdOk / n, H.crowdPow) : 1;
  const riskOf = n => clamp((n - H.crowdOk) * H.pestP, 0, H.pestMax);
  function crowd(b) { const n = crowdN(b); return { n, ok: H.crowdOk, lay: b.pest ? 0 : layK(n), risk: riskOf(n), pest: b.pest || 0, quar: Math.max(0, (b.quar || 0) - S().day) }; }
  const stalls = () => S().buildings.filter(q => q.type === 'huehnerstall' && X.done(q));
  function pest(stallId, how) {
    const b = Sim.getB(stallId); if (!b || b.type !== 'huehnerstall' || b.pest || !hensOf(b).length) return false;
    b.pest = H.pestDays; Bus.emit('hen:pest', b, how || 'aus');
    Bus.emit('toast', how === 'über' ? 'Die Geflügelpest ist auf einen weiteren Hühnerstall übergesprungen.' : 'Geflügelpest! Die Hennen sitzen aufgeplustert im Stall – zu viele auf engem Raum. Der Stall legt nicht mehr.', 'warn');
    return true;
  }
  // einmal je Tag: laufende Pest, Übersprung, neue Ausbrüche (nur im Endlosspiel – Missionen bleiben berechenbar), Warnung
  function pestDay() {
    const s = S(), st = stalls(); crowdT = -1e9;
    for (const b of st.filter(q => q.pest > 0)) {
      const hs = hensOf(b), tot = Math.max(1, Math.ceil(hs.length * H.pestKill));
      for (const h of hs.slice(0, tot)) removeHen(h, 'pest');
      b.eggs = 0;
      for (const o of st) if (o !== b && !o.pest && !(o.quar > s.day) && dist2(b.x, b.z, o.x, o.z) <= H.crowdR && Math.random() < H.pestSpread) pest(o.id, 'über');
      if (--b.pest <= 0 || !hensOf(b).length) { delete b.pest; b.quar = s.day + H.pestQuar; Bus.emit('hen:pest', b, 'vorbei'); Bus.emit('toast', `Die Geflügelpest im Hühnerstall ist überstanden – ${hensOf(b).length ? hensOf(b).length + ' Hennen haben überlebt' : 'keine Henne hat überlebt'}. Der Stall muss ${H.pestQuar} Tage auslüften.`, hensOf(b).length ? '' : 'warn'); }
    }
    crowdT = -1e9;
    if (s.mode !== 'endless') return;
    let warn = 0;
    for (const b of st) {
      if (b.pest || !hensOf(b).length) continue;
      const n = crowdN(b); if (n <= H.crowdOk) continue;
      warn = Math.max(warn, n);
      if (!st.some(o => o.pest && dist2(b.x, b.z, o.x, o.z) <= H.crowdR) && Math.random() < riskOf(n)) pest(b.id);
    }
    if (warn && !st.some(q => q.pest) && !(s.day - (s.hofEng || -9) < 3)) { s.hofEng = s.day; Bus.emit('toast', `Im Hühnerhof drängen sich ${warn} Hennen auf engem Raum: Sie hacken aufeinander, legen schlechter – und die Geflügelpest droht. Mehr als ${H.crowdOk} im Umkreis verträgt es nicht.`, 'warn'); }
  }
  Bus.on('newday', () => { if (S() && S().mode !== 'menu' && S().hens) pestDay(); });
  Bus.on('state:new', () => { crowdT = -1e9; });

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
    if (b.pest) return 'Im Stall geht die Geflügelpest um – jetzt keine neuen Hennen.';
    if (b.quar > S().day) return `Der Stall lüftet nach der Geflügelpest aus (noch ${b.quar - S().day} ${b.quar - S().day === 1 ? 'Tag' : 'Tage'}).`;
    if (room(b) <= 0) return `Der Stall ist voll (${Sim.prop(b, 'hens')} Hühner) – ${Sim.nextLevel(b) ? 'baue ihn aus oder ' : ''}baue einen weiteren Hühnerstall.`;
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
    const wantIn = wantInAll || !!b.shut || wolfNear(h, H.wolfScare);
    // Legen: nur am Tag; draußen beim Scharren am besten, eingesperrt deutlich weniger, im Winter kaum
    if (!night && Sim.usable(b) && (b.eggs || 0) < (Sim.prop(b, 'nests') || H.eggCap)) {
      const lay = SEASONS[S().season].lay;
      h.e += dt / H.eggTime * (lay === undefined ? 1 : lay) * (h.st === 'in' ? H.shutLay : 1) * (b.pest ? 0 : layK(crowdN(b)));   // Gedränge und Pest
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
      const p = Sim.localToWorld(b, Math.random() * 9 - 4.5, depth(b) / 2 + 0.9 + Math.random() * 6);
      if (Terrain.inPlay(p[0], p[1]) && !Terrain.isWater(p[0], p[1]) && !X.blocked(p[0], p[1]) && X.los(h.x, h.z, p[0], p[1])) { h.tx = p[0]; h.tz = p[1]; h.mv = true; }
      else h.t = 1;
    } else if (Math.random() < dt * 0.03) Bus.emit('hen:cluck', h);
  }

  // --------------------------------- Wölfe ---------------------------------
  // Das Kampf-Modul kennt Hühner nicht und lässt sich von außen kein Ziel geben: Wölfe jagen Kühe, sonst streifen sie ums Gehöft.
  // Hier (nur über die öffentliche Abfrage Sim.kampf.foes()): Kommt ein Wolf den Hennen nahe, flüchten sie in den Stall; erwischt er
  // eine draußen – und ist keine Kuh auf der Weide, an die er sich halten könnte –, reißt er sie. Ein Bewohner in der Nähe schützt wie beim Adler.
  let wolves = [];
  const wolfNear = (h, r) => { for (const f of wolves) if (dist2(f.x, f.z, h.x, h.z) < r) return f; return null; };
  function stepWolves(dt, s) {
    wolves = Sim.kampf && s.foes && s.foes.length ? Sim.kampf.foes().filter(f => f.kind === 'wolf' && !f.dead && !f.gone && f.state !== 'flee' && f.state !== 'eat') : [];
    if (!wolves.length || s.mode === 'menu') return;
    if (s.cows.some(c => c.state !== 'inStall' && c.state !== 'gone' && c.state !== 'tal')) return;   // die Kuh ist die fettere Beute
    for (let i = s.hens.length - 1; i >= 0; i--) {
      const h = s.hens[i]; if (h.st === 'in') continue;
      const f = wolfNear(h, H.wolfSnap); if (!f || guardOf(h) || Math.random() >= dt * H.wolfBite) continue;
      removeHen(h, 'wolf'); Sim.addStat('hof.wolfHens', 1); Bus.emit('hen:wolf', h, f);
      Bus.emit('toast', 'Ein Wolf hat ein Huhn gerissen! Sperr die Hennen ein, solange das Rudel ums Gehöft streicht.', 'warn');
    }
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
  // endet der Auftrag von außen (X.endDuty: Krankheit, Aufbieten …), gehen die Eier im Korb nicht verloren und das Nest wird wieder frei
  X.DUTY_END.eier = (a, d) => { a.duty = d; endDuty(a); };
  function storeEggs(a, n) {
    S().res.ei += n; Sim.addStat('produced.ei', n); if (a.carry === 'korb') a.carry = null;
    if (a.duty && a.duty.k === 'eier') a.duty.n = 0;
    Bus.emit('produced', 'ei', n, a);
  }
  X.DUTIES.eier = a => {
    const d = a.duty, b = Sim.getB(d.stall);
    if (d.s || !b || !(b.eggs > 0) || X.isNight()) { endDuty(a); return null; }
    d.s = 1;
    // abgeliefert wird in der nächsten Küche oder am nächsten Almmittelpunkt (Almhaus, Almhütte)
    const g = gate(b), store = [X.nearestB('kueche', b.x, b.z), X.depot(b.x, b.z)].filter(Boolean)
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
    if (X.isNight() || X.gewitter()) return;   // die Eier laufen im Gewitter nicht davon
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
  const guardOf = h => S().agents.find(a => !a.asleep && !X.imHaus(a) && !a.arriving && dist2(a.x, a.z, h.x, h.z) < H.eagleGuard);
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
  // Der Adler als Ziel für Schützen (Kampfmodul): kreisend hoch und schnell, im Sturzflug näher
  const eagleState = () => { const e = S().eagle; return e && e.st !== 'leave' ? { x: e.x, y: e.y, z: e.z, h: e.y - Terrain.h(e.x, e.z), st: e.st } : null; };
  function hurtEagle(pts, by) {
    const s = S(), e = s.eagle; if (!e || e.st === 'leave' || !(pts > 0)) return null;
    s.eagleT = Math.max(s.eagleT || 0, H.eagleEvery[1] * H.eagleShy);   // so schnell kommt keiner wieder
    if (pts < H.eagleHp) {
      Bus.emit('eagle:hurt', e, by); leave(e);
      if (s.mode !== 'menu') Bus.emit('toast', `${by && by.name ? by.name + ' hat' : 'Ein Schuss hat'} den Adler gestreift – er dreht ab und lässt sich lange nicht mehr blicken.`, 'good');
      return 'fled';
    }
    s.eagle = null; Sim.addStat('hof.adler', 1);
    Bus.emit('eagle:down', e, by);
    if (s.mode !== 'menu') Bus.emit('toast', `${by && by.name ? by.name + ' hat' : 'Ein Schuss hat'} den Adler vom Himmel geholt!`, 'good');
    return 'down';
  }
  function scareEagle(by) { const e = S().eagle; if (!e || e.st === 'leave') return false; Bus.emit('eagle:scared', e, by || e); leave(e); return true; }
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
        // Hühnerhof (Ausbaustufe, Kennwert cover): die Henne rettet sich oft unters Schutzdach am Auslauf
        const hs = stallOf(h), cov = hs && hs.lvl ? Sim.prop(hs, 'cover') || 0 : 0;
        if (cov && Math.random() < cov) {
          Sim.addStat('hof.gerettet', 1); Bus.emit('eagle:scared', e, h);
          if (S().mode !== 'menu') Bus.emit('toast', 'Der Adler stößt herab – die Henne rettet sich unters Schutzdach.', 'good');
          sendHome(h, hs); leave(e); return;
        }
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
  // Rezepte, deren Gericht es auf dieser Alm noch nicht gibt (RES.x.when – z. B. Speckknödel ohne Räucherkammer), gelten als unbekannt
  const known = id => !RES[id] || !RES[id].when || !!RES[id].when(S());
  const recipeOn = (b, id) => (!b.rec || b.rec[id] !== false) && known(id);
  const missing = r => Object.keys(r.in).filter(k => (S().res[k] || 0) < r.in[k]);
  function setRecipe(buildingId, id, on) {
    const b = Sim.getB(buildingId); if (!b || b.type !== 'kueche' || !RECIPES.some(r => r.id === id)) return false;
    (b.rec || (b.rec = {}))[id] = !!on; return true;
  }
  // Reihum: nach jedem Gericht kommt zuerst das nächste Rezept dran – so frisst kein Rezept dauerhaft die gemeinsamen Zutaten weg
  // Sind Gäste im Berggasthaus (oder im Anstieg), geht vor, wonach dort gefragt wird – die Küche im Gasthaus kocht für die Terrasse.
  function nextRecipe(b) {
    const ask = Sim.gaeste && Sim.gaeste.demand ? Sim.gaeste.demand() : [];
    for (const k of ask) { const r = RECIPES.find(q => q.id === k); if (r && recipeOn(b, r.id) && !missing(r).length) return r; }
    for (let i = 0; i < RECIPES.length; i++) {
      const r = RECIPES[((b.ri || 0) + i) % RECIPES.length];
      if (recipeOn(b, r.id) && !missing(r).length && (S().res[r.id] || 0) < (Sim.prop(b, 'stock') || H.dishStock)) return r;   // nicht auf Halde kochen: Gerichte verderben
    }
    return null;
  }
  X.GEWITTER.kueche = { drin: true };
  X.PLANNERS.kueche = (a, b) => {
    if (a.base === 'knecht' && a.look !== 'koch') { a.look = 'koch'; Bus.emit('agent:look', a); }
    const d = Sim.doorOf(b), r = nextRecipe(b);
    if (!r) {
      const on = RECIPES.filter(q => recipeOn(b, q.id));
      // fehlen nur die Eier, holt die Köchin sie selbst aus dem Nest
      if (on.some(q => q.in.ei) && !a.duty && !X.gewitter()) {
        const st = S().buildings.find(q => q.type === 'huehnerstall' && q.prog >= 1 && q.eggs > 0 && !q.col);
        if (st) { sendCollector(st, a); const p = X.DUTIES.eier(a); if (p) return p; }
      }
      if (dist2(a.x, a.z, d[0], d[1]) > 2.5) return [X.go(d[0], d[1], 'Geht zur Almküche')];
      const miss = [...new Set(on.flatMap(missing))].map(k => RES[k].name);
      return [X.wait(3, !on.length ? 'Kein Rezept erlaubt' : miss.length ? 'Wartet auf Zutaten: ' + miss.join(', ') : 'Die Speis ist voll – gekocht wird wieder, wenn gegessen ist')];
    }
    const store = X.depot(b.x, b.z), sd = store ? Sim.doorOf(store) : d;   // Zutaten liegen am nächsten Almmittelpunkt (ist die Küche dort eingebaut: im Haus)
    return [X.go(sd[0], sd[1], 'Holt Zutaten'), X.act('cookTake', { r: r.id, b: b.id }), X.go(d[0], d[1], 'Trägt die Zutaten in die Küche'),
      X.anim('work', r.time, r.verb, { busy: b.id, fx: b.x, fz: b.z, snd: 'stir' }), X.act('cookDone', { r: r.id, b: b.id })];
  };
  X.ACTIONS.cookTake = (a, st) => {
    const r = RECIPES.find(q => q.id === st.r), b = Sim.getB(st.b);
    if (!r || !b || !recipeOn(b, r.id) || missing(r).length) { a.plan = [X.wait(2, 'Wartet auf Zutaten')]; return; }
    for (const k in r.in) S().res[k] -= r.in[k];
    if (r.in.milch) X.trimMilk();   // die Milch in den Ställen kann nie mehr sein als der Gesamtvorrat
    a.carry = 'korb'; b.ri = (RECIPES.indexOf(r) + 1) % RECIPES.length;
    b.pot = { r: r.id, by: a.id };   // Zutaten sind aus dem Vorrat genommen – wird die Köchin weggerufen, gehen sie zurück (stepPots)
  };
  X.ACTIONS.cookDone = (a, st) => {
    const r = RECIPES.find(q => q.id === st.r), b = Sim.getB(st.b); a.carry = null; if (b) delete b.pot; if (!r) return;
    S().res[r.id] = (S().res[r.id] || 0) + r.n; Sim.addStat('produced.' + r.id, r.n); Sim.addStat('cooked', r.n);
    Bus.emit('produced', r.id, r.n, a); Bus.emit('cooked', r.id, b, a);
  };

  // Schmankerl heben die Stimmung: Der Kern meldet jede Mahlzeit der Bewohner (Bus 'eaten': { ware: menge }, Bedarf in Nährwert).
  // Gezählt wird nur, was wirklich gegessen wurde – nicht, was das Gasthaus ausschenkt, der Händler kauft oder verdirbt.
  Bus.on('eaten', (ate, need) => {
    const s = S(); let n = 0, nutr = 0;
    for (const k in ate) if (RES[k] && RES[k].dish) { n += ate[k]; nutr += ate[k] * (FOOD.find(f => f[0] === k) || [k, 0])[1]; }
    if (!n || !s) return;
    s.festBoost = Math.max(s.festBoost, Math.min(H.dishFestMax, s.festBoost + H.dishFest * Math.min(1, nutr / (need || 1))));
    Sim.addStat('eaten.dish', n); Bus.emit('dish:eaten', n);
  });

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
  // Geholte Zutaten, die nicht mehr verkocht werden (Köchin aufgeboten, krank, umgekommen, Plan verworfen), kommen zurück in den Vorrat
  let potT = 0;
  function stepPots(s) {
    for (const b of s.buildings) {
      if (!b.pot) continue;
      const a = Sim.getA(b.pot.by);
      if (a && a.plan.some(st => st.f === 'cookDone' && st.b === b.id)) continue;
      const r = RECIPES.find(q => q.id === b.pot.r); delete b.pot;
      if (r) for (const k in r.in) s.res[k] = (s.res[k] || 0) + r.in[k];
      if (a && a.carry === 'korb') a.carry = null;
    }
  }
  Sim.hooks.update.push((dt, s) => {
    potT -= dt; if (potT <= 0) { potT = 1; stepPots(s); }
    if (s.hens.length) {
      stepWolves(dt, s);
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

  // Wölfe: frei laufende Hennen sind Ausweichbeute, wenn kein Vieh zu holen ist (Öffnung Sim.kampf.lures)
  if (Sim.kampf && Sim.kampf.lures) Sim.kampf.lures.push(s => (s.hens || []).filter(h => h.st === 'out' && !guardOf(h)).map(h => ({ x: h.x, z: h.z, kind: 'huhn',
    take: f => { if (!s.hens.includes(h) || h.st === 'in') return false; removeHen(h, 'wolf'); Sim.addStat('hof.wolfHens', 1); Bus.emit('hen:wolf', h, f); return true; } })));
  Sim.hof = { crowd, pest, hens: () => S().hens, buyHen, henBlock, addHen, setShut, eagle, eagleState, hurtEagle, scareEagle, recipes: () => RECIPES.filter(r => known(r.id)), setRecipe, recipeOn, missing, wanted: nextRecipe, RECIPES };
})();
