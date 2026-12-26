// ---------------------------------------------------------------------------
// AUSBAU UND EINBAUTEN: Ausbaustufen der Betriebe aus den Modulen 21–28 und die Zuordnung, welcher Betrieb sich statt als
// eigenes Gebäude in welches Haus einbauen lässt (Mehrzweckgebäude – spart Bauplätze der Alm).
//
// So bekommt ein Gebäude eine Ausbaustufe (ein Datensatz plus ein Modell, siehe src/ERWEITERN.md „Ausbaustufen und Einbauten“):
//   BUILDINGS.x.levels = [{ name, cost, time, <kennwert>: neuerWert, …, notes: ['Stichpunkt'], desc: 'Text' }]   – im eigenen Modul oder unten in LEVELS
//   Models.LV.x = [(b, hAt, opt) => …]                                                              – Modell der Stufe im selben Grundriss
//   und überall, wo das Modul den Kennwert liest: Sim.prop(gebäude, 'kennwert') statt BUILDINGS.x.kennwert.
// Allgemeine Kennwerte, die der Kern schon versteht (jedes Gebäude, jede Stufe):
//   speed (Faktor auf alle Arbeitsschritte im Betrieb), maxWorkers, staff (Kopfzahl ohne eigene Zuteilung), tough (Faktor auf jeden Schaden),
//   annexSlots, annexNoise, housing, comfort, faith, hay (Heufassung, 2a_jahr.js). Ein Kennwert darf eine Funktion des Gebäudes sein.
//
// Öffentliche API  Sim.ausbau
//   perks(typ, stufe)       Stichpunkte, was Stufe „stufe“ (0 = erste Ausbaustufe) gegenüber dem Stand davor bringt – aus den Daten erzeugt
//   PERKS.kennwert = (neu, alt, typ) => 'Text' | ''   Wortlaut je Kennwert; Module tragen ihre eigenen ein (unbekannte Kennwerte bleiben stumm)
//   upgradable(typ)         hat das Gebäude Ausbaustufen?
//   hosts(typ)              Wirtsgebäude eines Einbaus als [{ type, lvl, name }] (lvl = ab dieser Stufe hat der Wirt Platz)
//   guests(typ, stufe?)     Betriebe, die sich in dieses Gebäude einbauen lassen (ab der genannten Stufe; ohne Angabe: irgendwann)
//   into(typ, wirte, opt)   Einbau anmelden (auch von Modulen, die nach dieser Datei laden); opt.noise = Störfaktor im Wohnhaus,
//                           opt.size = { kennwert: wert } Größe als Einbau (BUILDINGS.x.annex) – gilt, bis das Wirtsgebäude voll ausgebaut ist
//   annexNotes(typ, wirt)   Stichpunkte vor dem Einbau („6 statt 8 Reifeplätze“, „kostet etwas mehr“, „zählt nicht als Gebäude der Alm“)
// Kosten eines Einbaus: Sim.annexCost(typ) (Baukosten × BUILDINGS.x.annexCost, sonst × 1,25); Ablehnungsgrund: Sim.annexBlock(wirtId, typ).
//   nightWarn()             zusätzliche Vorwarnzeit bei Nacht, wenn jemand in einer Kammer im Stall schläft (22_kampf.js rechnet sie ein)
//   nearWater(b)            steht das Gebäude nah genug an einem Bach für ein Wasserrad?
//   wire()                  Zuordnung erneut anwenden (läuft von selbst bei Spielstart und beim Laden – für Module, die später laden)
// ---------------------------------------------------------------------------
// Wohnen und Wirtschaften unter einem Dach (Einhof): Die Kammer gibt es nur als Einbau (annexOnly) – in Stall, Stadel, Sennerei, Sägewerk, Gasthaus.
// Wie wohnlich sie ist, bestimmt das Wirtsgebäude: BUILDINGS.wirt.roomComfort (Zuschlag/Abzug), roomHeat (Anteil Brennholz), roomWarn (s Vorwarnung bei Nacht).
BUILDINGS.kammer = { name: 'Knechtkammer', size: [4, 3], h: 3, cost: { bretter: 6 }, buildTime: 6, housing: 2, comfort: 70, annexOnly: true, annexCost: 1, unlockWith: 'wohnhuette', noise: 0, cat: 'wohnen',
  desc: 'Eine Schlafkammer für zwei unter fremdem Dach – im Stall, überm Heu, in der Sennerei oder im Gasthaus. Wer dort arbeitet, zieht ein und hat keinen Arbeitsweg. Nicht so wohnlich wie ein Wohnhaus.' };
BUILD_ORDER.push('kammer');
(() => {
  const ROOM = { stall: { roomComfort: -15, roomHeat: 0.5, roomWarn: 12 }, heustadel: { roomComfort: -10 }, heuschober: { roomComfort: -10 }, sennerei: { roomComfort: 0, roomHeat: 0.75 },
    holzfaeller: { roomComfort: -5 }, wirtshaus: { roomComfort: 10 } };
  // ---- Ausbaustufen der Modul-Gebäude (die des Kerns stehen in 10_data.js, die des Heuschobers in 2a_jahr.js) ----
  const LEVELS = {
    huehnerstall: [{ name: 'Hühnerhof', cost: { bretter: 8, taler: 10 }, time: 8, hens: 10, nests: 20, cover: 0.6 }],
    kueche: [{ name: 'Große Almküche', cost: { bretter: 14, taler: 30 }, time: 12, speed: 1.5, stock: 10 }],
    wachturm: [{ name: 'Hoher Wachturm', cost: { bretter: 14, taler: 15 }, time: 12, reach: 1.25, warn: 45, eye: 9, plat: 7.48, annexSlots: 1 },
               { name: 'Gemauerter Wachturm', cost: { bretter: 18, taler: 60 }, time: 18, reach: 1.4, warn: 60, eye: 10, plat: 8.28, tough: 0.5, maxWorkers: 2, signal: true }],
    fischer: [{ name: 'Fischerhütte mit Reusen', cost: { bretter: 10, taler: 15 }, time: 10, traps: 120 }],
    jagdhuette: [{ name: 'Jagdhaus', cost: { bretter: 12, taler: 25 }, time: 10, meat: 3, notes: ['Hochsitz und Zerwirkraum'] }],
    wirtshaus: [{ name: 'Großes Berggasthaus', cost: { bretter: 30, taler: 60 }, time: 16, beds: 7, seats: 12, annexSlots: 2,
                  desc: 'Wanderer kehren ein und zahlen gut für Käse, Milch und Sirup von der Alm – am besten für frisch Gekochtes aus der Almküche. Mehr Betten für Übernachtungsgäste als im einfachen Gasthaus. Braucht einen Wirt – und Vorräte.' },
                { name: 'Berghotel', cost: { bretter: 45, taler: 150 }, time: 24, beds: 12, seats: 16, maxWorkers: 3, annexSlots: 3, notes: ['Veranda und Bettenstock'] }],
    feuerstelle: [{ name: 'Dorfplatz mit Linde', cost: { bretter: 10, taler: 30 }, time: 10, seats: 18, fest: 50 }],
    bruecke: [{ name: 'Steinbrücke', cost: { bretter: 12, taler: 60 }, time: 18, tough: 0.2,
                desc: 'Eine gemauerte Brücke über den Bergbach. Leute und Vieh kommen trockenen Fußes hinüber – und am anderen Ufer lässt sich eine zweite Alm gründen.' }],
  };
  // ---- Einbauten: Was sich plausibel unter ein Dach bringen lässt, ist einbaubar. [Betrieb, Wirtsgebäude, Störfaktor im Wohnhaus
  //      (1 = annexNoise des Wirts), Größe als Einbau { kennwert: wert } – gilt, bis das Wirtsgebäude voll ausgebaut ist].
  //      Fehlende Typen werden übersprungen und greifen von selbst, sobald ihr Modul geladen ist.
  //      Nicht einbaubar bleibt, was Fläche im Freien braucht oder stört: Weide, Saustall, Tanzboden, Feuerstelle, Palisade, Brücke, Wachturm, Pferch;
  //      die Fischerhütte muss am Bach stehen.
  const HOME = ['wohnhuette'];                     // Wohnhaus und Großes Wohnhaus (die einfache Wohnhütte hat keinen Platz: annexSlots erst ab Stufe 1)
  const ALM = ['almhaus', 'almhuette'];            // Almmittelpunkte
  const BARN = ['heustadel', 'heuschober'];        // Stadel: Geräte- und Vorratskammer, Versteck, Hühnersteige, Schlafboden
  const ANNEX = [
    ['sennerei', ALM.concat(['stall']), 1, { maxWorkers: 1 }],                                   // Stallsennerei; nicht im Wohnhaus (Molke, Dampf, Rauch)
    ['kaesekeller', ALM.concat(['wirtshaus'], HOME), 0.25, { slots: 6, desc: 'Im kühlen Keller unterm Haus reift Jungkäse zu würzigem Bergkäse heran. Fasst etwas weniger Laibe als ein eigener Käsekeller.' }],   // Keller unterm Haus
    ['kueche', ALM.concat(['wirtshaus'], HOME), 1, { maxWorkers: 1 }],                           // Küche im Almhaus, im Gasthaus oder als Stube mit Herd
    ['waffenkammer', ALM.concat(['wachturm', 'holzfaeller'], HOME), 0.5],                        // Gewehrschrank in der Stube, Rüstkammer im Turm oder in der Werkstatt
    ['sudhuette', ALM.concat(['wirtshaus', 'kaesekeller'], HOME), 1, { maxWorkers: 1 }],         // Sudkessel
    ['huehnerstall', ['stall'].concat(ALM, BARN, HOME), 0.25, { hens: 4 }],                      // Hühnersteige an Stall, Stadel oder Haus
    ['kammer', ['stall', 'sennerei', 'holzfaeller', 'wirtshaus'].concat(BARN), 0],               // Knechtkammer: Wohnen unter dem Dach des Betriebs (Käsekeller nicht: zu feucht)
    // Stallteil im Großen Wohnhaus und im Stattlichen Almhof (Einhof): drei Kühe, bleibt immer klein
    ['stall', ALM.slice(0, 1).concat(HOME), 1.5, { cows: 3, maxWorkers: 1 }, { annexFrom: { almhaus: 2, wohnhuette: 2 }, annexFixed: true }],
    ['lager_gaeste', ['wirtshaus', 'almhuette'].concat(BARN, HOME), 0.75, { beds: 4, desc: 'Einfache Schlafplätze für Wanderer unter fremdem Dach. Gehört zum Berggasthaus – ohne Wirt wird kein Platz vergeben.' }],   // Matratzenlager unterm Dach
    ['jagdhuette', ALM.concat(['wirtshaus'], HOME), 0.5, { maxWorkers: 1 }],                     // Jagdkammer
    // Betriebe der Module, die später laden:
    ['raeucherkammer', ALM.concat(['wirtshaus', 'kaesekeller'], HOME), 1.5],                     // Selch im Rauchfang
    ['brennerei', ['almhaus', 'wirtshaus', 'kaesekeller'].concat(HOME), 1.5],                    // Brennkessel im Keller
    ['webstube', ALM.concat(HOME), 0.75],                                                        // Spinn- und Webstube
    ['speicher', ALM.concat(BARN, ['kaesekeller', 'holzfaeller', 'stall', 'kapelle'], HOME), 0.25],   // Vorratskammer
    ['kraxenkammer', BARN.concat(['kaesekeller', 'holzfaeller', 'stall'], HOME), 0.5],           // Schmuggel
    ['versteck', BARN.concat(['kaesekeller', 'holzfaeller', 'stall', 'kapelle'], HOME), 0.25],
  ];
  const real = t => BUILDINGS[t] && !BUILDINGS[t].future;
  function into(type, hosts, opt) {
    const d = BUILDINGS[type]; if (!real(type)) return false;
    d.annexOf = (d.annexOf || []).concat(hosts.filter(h => real(h) && !(d.annexOf || []).includes(h)));
    if (opt && opt.noise !== undefined && d.noise === undefined) d.noise = opt.noise;
    if (opt && opt.size && !d.annex) d.annex = opt.size;
    if (opt && opt.more) for (const k in opt.more) if (d[k] === undefined) d[k] = opt.more[k];
    return true;
  }
  function wire() {
    for (const t in LEVELS) if (real(t) && !BUILDINGS[t].levels) BUILDINGS[t].levels = LEVELS[t];
    for (const [t, hosts, noise, size, more] of ANNEX) into(t, hosts, { noise, size, more });
    for (const t in ROOM) if (real(t)) for (const k in ROOM[t]) if (BUILDINGS[t][k] === undefined) BUILDINGS[t][k] = ROOM[t][k];
    if (real('wirtshaus') && !BUILDINGS.wirtshaus.annexSlots) BUILDINGS.wirtshaus.annexSlots = 1;
    // Mehr Personal: diesen Betrieben lässt sich eine zweite Kraft zuteilen
    for (const t of ['fischer', 'jagdhuette', 'kueche', 'wirtshaus']) if (BUILDINGS[t] && BUILDINGS[t].worker && !BUILDINGS[t].maxWorkers) BUILDINGS[t].maxWorkers = 2;
  }
  wire();
  Sim.hooks.newGame.unshift(wire); Sim.hooks.migrate.unshift(wire);   // Module mit höherer Dateinummer sind erst jetzt geladen

  // ---- Was eine Stufe bringt: Stichpunkte aus den Daten ----
  const pct = v => Math.round(v * 100) + ' %', more = v => '+' + Math.round((v - 1) * 100) + ' %';
  const cmp = (einheit, vorher) => (n, o) => o !== undefined && o !== n ? `${n} statt ${o} ${einheit}` : `${n} ${einheit}${vorher || ''}`;
  const K = () => BALANCE.kampf || {}, W = () => (K().weapons || {}).turm || { range: 0 };
  const PERKS = {
    housing: cmp('Betten'),
    comfort: (n, o) => o !== undefined && n !== o ? `Wohnlichkeit ${n} statt ${o}` : '',
    annexSlots: (n, o) => o ? `${n} statt ${o} Einbauten` : n === 1 ? 'Platz für einen Einbau' : `Platz für ${n} Einbauten`,
    annexNoise: n => `je Einbau ${n} Punkte weniger Wohnlichkeit`,
    cows: cmp('Kühe'),
    hay: (n, o) => o ? `${n} statt ${o} Heu` : `Heuboden für ${n} Heu`,
    staff: n => n === 2 ? 'zweite Kraft ohne eigene Zuteilung' : `${n} Leute ohne eigene Zuteilung`,
    maxWorkers: (n, o) => `bis zu ${n} Arbeitskräfte${o ? ` (statt ${o})` : ''}`,
    speed: n => typeof n === 'number' ? `arbeitet ${more(n).slice(1)} schneller` : '',
    tough: n => n < 1 ? `gemauert: nimmt nur ${pct(n)} des Schadens` : '',
    faith: (n, o) => `Glaube ${n} statt ${o}`,
    boards: (n, o) => `${n} statt ${o || BALANCE.boardsPerTree} Bretter je Baum`,
    milk: n => `Tränke: ${more(n)} Milch`,
    calm: n => n ? 'Unterstand: keine Panik bei Gewitter' : '',
    slots: cmp('Reifeplätze'),
    ripen: n => `reift ${more(n).slice(1)} schneller`,
    hens: cmp('Hennen'),
    nests: (n, o) => `${n} statt ${o || (BALANCE.hof || {}).eggCap || '?'} Nestplätze`,
    cover: n => `Schutzdach: der Adler geht in ${pct(n)} der Fälle leer aus`,
    stock: (n, o) => `kocht bis ${n} statt ${o || (BALANCE.hof || {}).dishStock || '?'} Portionen auf Vorrat`,
    reach: n => `schießt ${Math.round(W().range * n)} statt ${W().range} m weit`,
    warn: (n, o) => `${n} statt ${o || K().towerWarn || 0} s Vorwarnzeit`,
    signal: n => n ? 'Signalfeuer hält nachts die Wölfe fern' : '',
    traps: n => `Reusen: alle ${n} s eine Forelle ohne Arbeit`,
    meat: (n, o) => `${n} statt ${o || (BALANCE.nahrung || {}).meat || '?'} Wildbret je Stück`,
    beds: cmp('Gästebetten'),
    seats: (n, o, t) => t === 'feuerstelle' ? `${n} statt ${o || 12} Sitzplätze am Feuer` : cmp('Sitzplätze')(n, o),
    fest: (n, o) => `Feierlaune bis ${n} statt ${o || BALANCE.fireFest || '?'}`,
  };
  const SKIP = { name: 1, cost: 1, time: 1, notes: 1, desc: 1 };
  // Wert eines Kennwerts vor der Stufe i (Grundgebäude oder die letzte Stufe davor, die ihn setzt)
  function before(d, i, key) { for (let l = i - 1; l >= 0; l--) if (d.levels[l][key] !== undefined) return d.levels[l][key]; return d[key]; }
  function perks(type, i) {
    const d = BUILDINGS[type], lv = d && d.levels && d.levels[i], out = []; if (!lv) return out;
    for (const key in lv) {
      if (SKIP[key] || !PERKS[key]) continue;
      if ((key === 'annexSlots' || key === 'annexNoise') && !guests(type, i + 1).length) continue;   // Platz, für den es (noch) keinen Betrieb gibt, wird nicht beworben
      const o = before(d, i, key), t = PERKS[key](lv[key], typeof o === 'function' ? undefined : o, type);
      if (t) out.push(t);
    }
    if (lv.annexSlots) { const g = guests(type, i + 1).filter(t => !guests(type, i).includes(t)); if (g.length) out.push('nimmt auf: ' + g.map(t => BUILDINGS[t].name).join(', ')); }
    return out.concat(lv.notes || []);
  }
  // Stichpunkte vor dem Einbau: was der Betrieb als Einbau in diesem Haus kann und kostet (host = Wirtsgebäude oder nichts)
  // nur: allein die Vorteile, ohne Kosten und Bauregeln (Infofenster eines fertigen Einbaus)
  function annexNotes(type, host, nur) {
    const d = BUILDINGS[type], out = []; if (!d) return out;
    const full = host && (host.lvl || 0) >= (BUILDINGS[host.type].levels || []).length;
    if (d.annex && !full) for (const key in d.annex) {
      const o = d[key], n = d.annex[key]; if (o === undefined || o === n) continue;
      const t = key === 'maxWorkers' ? (n === 1 ? `ein Arbeitsplatz statt ${o}` : `${n} statt ${o} Arbeitsplätze`) : PERKS[key] ? PERKS[key](n, o, type) : '';
      if (t) out.push(t);
    }
    if (d.annex && !full && out.length && host && BUILDINGS[host.type].levels) out.push('volle Größe im voll ausgebauten Haus');
    if (d.housing) {   // Kammer: Wohnlichkeit und Eigenheiten hängen am Wirtsgebäude
      const w = host ? BUILDINGS[host.type] : {};
      out.push(`${d.housing} Betten, Wohnlichkeit ${d.comfort + (w.roomComfort || 0)}`, 'wer hier arbeitet, zieht ein – kein Arbeitsweg');
      if (w.roomHeat !== undefined && w.roomHeat < 1) out.push(host.type === 'stall' ? `das Vieh wärmt mit: ${pct(w.roomHeat)} Brennholz` : `der Kessel wärmt mit: ${pct(w.roomHeat)} Brennholz`);
      if (w.roomWarn) out.push(`nachts ${w.roomWarn} s frühere Warnung vor Wolf und Dieb`);
    }
    const c = Sim.annexCost(type), dearer = Object.keys(c).some(k => c[k] > d.cost[k]);
    if (dearer && !nur) out.push('kostet als Einbau etwas mehr');
    const an = host ? Sim.prop(host, 'annexNoise') : 0, k = d.noise === undefined ? 1 : d.noise;
    if (an && k) out.push(`−${+(an * k).toFixed(1)} Wohnlichkeit`);
    if (!nur) out.push(d.small ? 'braucht keinen eigenen Bauplatz' : 'zählt nicht als Gebäude der Alm');
    if (d.levels) out.push('kein eigener Ausbau');
    return out;
  }
  const upgradable = type => !!(BUILDINGS[type] && BUILDINGS[type].levels && BUILDINGS[type].levels.length);
  // Ab welcher Stufe hat ein Gebäude Platz für Einbauten (-1 = nie)?
  function slotLevel(type) {
    const d = BUILDINGS[type]; if (!d) return -1; if (d.annexSlots) return 0;
    const i = (d.levels || []).findIndex(l => l.annexSlots); return i < 0 ? -1 : i + 1;
  }
  const lvName = (type, lvl) => lvl > 0 ? BUILDINGS[type].levels[lvl - 1].name : BUILDINGS[type].name;
  const fromLvl = (t, h) => Math.max(slotLevel(h), ((BUILDINGS[t] || {}).annexFrom || {})[h] || 0);   // ab dieser Stufe des Wirts geht der Einbau
  const hosts = type => ((BUILDINGS[type] || {}).annexOf || []).filter(real).filter(h => slotLevel(h) >= 0).map(h => ({ type: h, lvl: fromLvl(type, h) })).map(h => Object.assign(h, { name: lvName(h.type, h.lvl) }));
  function guests(type, lvl) {
    const sl = slotLevel(type); if (sl < 0 || (lvl !== undefined && lvl < sl)) return [];
    return BUILD_ORDER.filter(t => real(t) && (BUILDINGS[t].annexOf || []).includes(type) && (lvl === undefined || lvl >= fromLvl(t, type)));
  }
  // Wer im Stall schläft, schreckt bei nächtlicher Gefahr früher hoch: Vorwarnzeit der besten bewohnten Kammer (BUILDINGS.wirt.roomWarn), nur nachts
  function nightWarn() {
    const S = Sim.S; let t = 0; if (!Sim.isNight()) return 0;
    for (const q of S.buildings) { const w = q.host && q.prog >= 1 && Sim.prop(q, 'housing') ? Sim.getB(q.host) : null, k = w && BUILDINGS[w.type].roomWarn; if (k > t && Sim.usable(w) && S.agents.some(a => a.home === q.id && !a.arriving)) t = k; }
    return t;
  }
  // Wird eine Kammer fertig, ziehen die Leute des Hauses ein (wohnt, wo er arbeitet)
  Bus.on('building:done', q => { if (!q.host || !Sim.prop(q, 'housing')) return; const S = Sim.S; for (const b of S.buildings) if (b.id === q.host || b.host === q.host) for (const a of Sim.crewOf(b)) Sim.X.liveIn(a, b); });
  // Wasserrad: nur, wo ein Bach nah genug vorbeifließt
  const WATER = 13;
  function nearWater(b) {
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; for (const r of [WATER * 0.5, WATER]) if (Terrain.isWater(b.x + Math.sin(a) * r, b.z + Math.cos(a) * r)) return true; }
    return false;
  }
  Sim.ausbau = { nightWarn, perks, PERKS, annexNotes, upgradable, hosts, guests, into, wire, nearWater, slotLevel, LEVELS, ANNEX, WATER };
})();
