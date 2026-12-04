// Dauerlauf: spielt ein Endlosspiel mit allen Modulen über mehrere Spieljahre (ohne Grafik) und prüft dabei laufend
// Invarianten zwischen den Modulen. Bricht beim ersten Verstoß mit einer klaren Meldung ab (Exit-Code 1).
//
//   node tools/dauerlauf.mjs [--seed=1] [--jahre=2] [--alle] [--ohne-zwang] [--leise] [--dt=0.05]
//     --alle        nicht abbrechen, sondern alle Verstöße sammeln und am Ende auflisten (je Art einmal, mit Anzahl)
//     --ohne-zwang  nur die Zufallsereignisse des Endlosspiels, keine zusätzlich ausgelösten Überfälle/Katastrophen
//     --leise       keine Tageszeilen
//     --status      am Ende auflisten, womit die Bewohner ihre Zeit verbracht haben (Status nach Sekunden), und die häufigsten Meldungen
//     --zombie      mit dem Easter Egg „Unheimliche Nächte“ (2b_zombie.js)
//     --land=hochgebirge   spielt auf der Landschaft „Hochgebirge“ (Karte mittel; 2g_hochgebirge.js) statt auf der Alm
//     --land=bergalm       spielt auf der „Bergalm“ (Stockwerke vom Tal zum Gipfel): Der „Spieler“ erschließt sie nach und nach – Schneise durch
//                          den Bannwald, Stufen über die Geländestufe, Almhütte und Schäferei am Hochleger, Sicherung bis zum Joch, Gipfelkreuz.
//                          Am Ende muss alles erschlossen sein (sonst Verstoß „erschliessung“).
//
// Aufbau: eine ordentlich ausgebaute Heimalm (alle Betriebe, Einbauten in Almhaus und Gasthaus), dazu Brücke und zweite Alm
// am Ostufer, ein Palisadenring mit Tor. Ein einfacher „Spieler“ handelt am Markttag, repariert, bietet bei Überfällen auf, baut am
// zweiten Tag einen Steinbruch (regulär, trotz voller Heimalm) und mauert den Ring nach und nach aus Stein, schickt bei Wegsperre einen
// Knecht ins Tal, treibt im ersten Herbst die Herde ab und speichert/lädt alle paar Tage.
//
// Geprüft wird jede Spielsekunde (siehe check()): Waren (negativ, NaN, unbegrenzt), Bewohner (Plan, Stelle, Sonderaufträge mit
// Höchstdauer, festgelaufene Wege), Kühe, Hühner, Gäste, Feinde, Einbauten (b.host), Kadaver, Milchbestände, Meldungsfluten,
// niemand in einem Wandstück der Palisade –
// und einmal je Spieltag, ob der Spielstand sauberes JSON ist (kein NaN/undefined) und sich laden lässt.
import { readFileSync, readdirSync } from 'node:fs';

const arg = (k, d) => { const a = process.argv.find(q => q.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const flag = k => process.argv.includes('--' + k);
const SEED = +arg('seed', 1), YEARS = +arg('jahre', 2), ALL = flag('alle'), FORCE = !flag('ohne-zwang'), QUIET = flag('leise'), DT = +arg('dt', 0.05);
const LAND = arg('land', 'alm'), HGK = LAND === 'alm' ? 1 : 2;   // im Hochgebirge legt der „Spieler“ größere Vorräte an (kaum Holz, lange Heizzeit, wenig Fisch)

const src = readdirSync(new URL('../src/', import.meta.url)).filter(f => /^[0-2][0-9a-z]_.*\.js$/.test(f)).sort().map(f => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
Math.random = seeded(SEED);
const g = new Function('window', 'navigator', src + '\nGuard.strict = true;\nreturn {Sim,Bus,World,Terrain,MISSIONS,BUILDINGS,BUILD_ORDER,BALANCE,RES,RES_ORDER,FOOD,SEASONS,SEASON_ORDER};')({}, { maxTouchPoints: 0 });
const { Sim, Bus, Terrain, MISSIONS, BUILDINGS, BALANCE, RES_ORDER, SEASONS, SEASON_ORDER } = g;

// ------------------------------- Protokoll ---------------------------------
const toasts = [];            // [t, text]
const found = new Map();      // Art → { n, first, day }
const notes = new Map();      // Auffälligkeiten (kein Abbruch)
let S = null;
const stamp = () => `Tag ${S.day} ${String(Math.floor(S.clock)).padStart(2, '0')}:${String(Math.floor(S.clock % 1 * 60)).padStart(2, '0')} (${SEASONS[S.season].name}, t=${S.t.toFixed(0)})`;
function fail(key, msg, detail) {
  const e = found.get(key);
  if (e) { e.n++; return; }
  found.set(key, { n: 1, first: `${stamp()}: ${msg}`, detail });
  if (ALL) { console.log(`  VERSTOSS [${key}] ${stamp()}: ${msg}`); return; }
  console.error(`\nVERSTOSS [${key}] – ${stamp()}\n  ${msg}`);
  if (detail !== undefined) console.error('  ' + JSON.stringify(detail, (k, v) => k === 'path' ? `[${(v || []).length} Punkte]` : v).slice(0, 1500));
  console.error(`  Wiederholen: node tools/dauerlauf.mjs --seed=${SEED} --jahre=${YEARS}${FORCE ? '' : ' --ohne-zwang'}`);
  console.error('  Letzte Meldungen:\n' + toasts.slice(-6).map(t => `    t=${t[0].toFixed(0)} ${t[1]}`).join('\n'));
  process.exit(1);
}
const note = (key, msg) => { const e = notes.get(key); if (e) e.n++; else notes.set(key, { n: 1, first: `${stamp()}: ${msg}` }); };
const toastN = new Map();   // Meldung (Zahlen und Namen ausgeblendet) → Anzahl im ganzen Lauf
Bus.on('toast', t => { if (!S) return; toasts.push([S.t, String(t)]); const k = String(t).replace(/\d+/g, '#'); toastN.set(k, (toastN.get(k) || 0) + 1); });

// -------------------------------- Aufbau -----------------------------------
Sim.newGame(LAND === 'alm' ? MISSIONS.endlos : Object.assign({}, MISSIONS.endlos, { map: { size: arg('karte', 'mittel'), land: LAND } }));
S = Sim.S;
if (Terrain.map.land !== LAND) throw new Error('unbekannte Landschaft: ' + LAND);
Object.assign(S.res, { taler: 800, bretter: 260, proviant: 300, mehl: 40, gewehr: 3, munition: 80, medizin: 3, eisen: 12 });   // Bergzeug kauft der Berg-Spieler selbst
function spot(type, cx, cz, rot = 0) {
  for (const opt of [undefined, { ignoreAlm: true }]) for (let r = 0; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.3) {
    const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r);
    if (Sim.canPlace(type, x, z, rot, opt).ok) return [x, z];
  }
  throw new Error('kein Platz für ' + type);
}
const put = (type, cx, cz, rot = 0) => { const p = spot(type, cx, cz, rot); const b = Sim.place(type, p[0], p[1], rot, { free: true, instant: true }); if (!b) throw new Error('place ' + type); return b; };
const have = t => !!BUILDINGS[t] && !BUILDINGS[t].future;
// Gebäude werden über ihre Id angesprochen: nach jedem Laden sind die Objekte in S neu
const ref = b => b ? { id: b.id, get b() { return Sim.getB(this.id); } } : { id: 0, b: null };
let alm = S.buildings.find(b => b.type === 'almhaus'); alm.lvl = 2;
for (const [t, x, z] of [['holzfaeller', -40, -6], ['wohnhuette', 9, -19], ['wohnhuette', -22, -22], ['weide', 30, -24], ['stall', 28, -8], ['sudhuette', 17, 20],
  ['fischer', 30, 8], ['jagdhuette', -38, 22], ['wirtshaus', -6, 24], ['lager_gaeste', -20, 30], ['huehnerstall', 4, 12], ['feuerstelle', -14, 10], ['wetterhahn', 0, -12], ['wachturm', 14, -34], ['saustall', 44, 14], ['raeucherkammer', 20, 34], ['tanzboden', -24, 2], ['brennerei', 22, 30]]) if (have(t)) put(t, x, z);
for (const b of S.buildings) if (b.type === 'wohnhuette') b.lvl = 1;
// Schafe (2h_schafe.js): Schäferei, Webstube, Unterstand am Saumpfad – dazu eine Wohnhütte für Schäfer und Weberin
for (const [t, x, z] of [['schaeferei', -16, 44], ['webstube', 24, 36], ['unterstand', 2, 60], ['wohnhuette', -34, 40]]) if (have(t) && Sim.schafe) put(t, x, z);
// Brücke: Stelle und Drehung suchen, an der sie den Bach überspannt
let bridge = null;
if (have('bruecke')) for (let z = -30; z <= 40 && !bridge; z += 2) for (const rot of [0, 1]) {
  const x = Math.round(Terrain.streamX(z));
  if (Sim.canPlace('bruecke', x, z, rot).ok) { bridge = Sim.place('bruecke', x, z, rot, { free: true, instant: true }); break; }
}
let hut = null;
if (bridge && have('almhuette')) {
  hut = put('almhuette', bridge.x + 30, bridge.z); hut.lvl = 1;
  for (const [t, dx, dz] of [['weide', 24, -22], ['stall', 14, -12], ['wohnhuette', 14, 14], ['heuschober', 26, 10], ['holzfaeller', 34, 0]]) if (have(t)) put(t, hut.x + dx, hut.z + dz);
}
// Einbauten (b.host): Sennerei, Käsekeller und Waffenkammer im Almhaus, Küche im Gasthaus, Sennerei in der Almhütte
let inn = S.buildings.find(b => b.type === 'wirtshaus');
for (const [host, t] of [[alm, 'sennerei'], [alm, 'kaesekeller'], [alm, 'waffenkammer'], [inn, 'kueche'], [hut, 'sennerei']]) if (host && have(t) && !Sim.addAnnex(host.id, t)) console.log('  (Einbau nicht möglich:', t, 'in', host.type + ')');
// Ausbau (29_einbauten.js): jedes zweite ausbaubare Gebäude steht auf höchster Stufe; dazu Einbauten in Wohnhaus, Stall, Stadel, Keller, Turm und Gasthaus
{ let k = 0; for (const b of S.buildings) if (!b.host && BUILDINGS[b.type].levels && k++ % 2 === 0) b.lvl = BUILDINGS[b.type].levels.length;
  for (const [ht, t] of [['wohnhuette', 'kueche'], ['wohnhuette', 'waffenkammer'], ['stall', 'huehnerstall'], ['heustadel', 'lager_gaeste'], ['kaesekeller', 'sudhuette'], ['wachturm', 'waffenkammer'], ['wirtshaus', 'jagdhuette']]) {
    const h = S.buildings.find(b => b.type === ht && !b.host && (Sim.prop(b, 'annexSlots') || 0) > Sim.annexesOf(b).length); if (h && have(t)) { S.res.bretter += 30; Sim.addAnnex(h.id, t); } } }
if (flag('zombie') && Sim.zombie) Sim.zombie.enable(true);
// Krise (2j_krise.js): Vorratsspeicher, Jahrgänge, Obrigkeit und Nachbarn laufen mit
if (Sim.krise && have('speicher')) { const sp = put('speicher', -24, 4); Sim.setStaff(sp.id, 1); Sim.krise.enable(); Sim.krise.reserve('proviant', 30); }
// Personal: wo es geht, mehrere Leute je Betrieb (Kollegen in b.crew)
if (Sim.setStaff) for (const b of S.buildings) if (Sim.maxStaff(b) > 1 && (b.type === 'holzfaeller' || b.type === 'stall' || b.type === 'jagdhuette')) Sim.setStaff(b.id, 2);
const stalls = S.buildings.filter(b => b.type === 'stall');
for (const st of stalls) for (let i = 0; i < 4; i++) Sim.buyCow(st.id);
let hs = S.buildings.find(b => b.type === 'huehnerstall'); if (hs && Sim.hof) for (let i = 0; i < 5; i++) Sim.hof.addHen(hs.id);
// Schweine: vier Tiere im Saustall, Schlacht-Automatik mit einer Muttersau; geräuchert wird in der Räucherkammer
const sty0 = S.buildings.find(b => b.type === 'saustall'); if (sty0 && Sim.sau) { for (let i = 0; i < 4; i++) Sim.sau.addPig(sty0.id, { kg: 30 + i * 25 }); Sim.sau.setAuto(sty0.id, { on: true, kg: 100, keep: 1 }); }
const R = { alm: ref(alm), inn: ref(inn), hut: ref(hut), bridge: ref(bridge), hs: ref(hs) };
// Schafe: Herde und Hund an der Schäferei (über die Art gesucht – nach Brand oder Lawine steht dort eine neue)
const fold = () => S.buildings.find(b => b.type === 'schaeferei' && b.prog >= 1);
if (Sim.schafe && fold()) { Sim.schafe.add(14, { f: fold().id }); Sim.schafe.addDog(fold().id); }
const relink = () => { alm = R.alm.b; inn = R.inn.b; hut = R.hut.b; bridge = R.bridge.b; hs = R.hs.b; };
// Stein (2m_stein.js): ein Palisadenring mit Tor – um den Wachturm, sonst um einen freien Fleck der Heimalm. Der „Spieler“ baut später
// einen Steinbruch und mauert den Ring Stück für Stück aus (steinSpieler).
const STEIN = { ring: 0, gestartet: 0, gekauft: 0, art: '', tage: 0 };
if (Sim.stein && Sim.kampf && have('palisade') && have('tor')) {
  const o = { free: true, instant: true, ignoreAlm: true }, key = p => p[0] + '|' + p[1];
  const tw = S.buildings.find(b => b.type === 'wachturm'), cands = tw ? [[tw.x, tw.z]] : [];
  for (let r = 14; r <= 46; r += 8) for (let a = 0; a < 6.28; a += 0.6) cands.push([Math.round(-8 + Math.cos(a) * r), Math.round(-3 + Math.sin(a) * r)]);
  for (const [cx, cz] of cands) {
    const h = 7, x0 = cx - h, x1 = cx + h, z0 = cz - h, z1 = cz + h, pts = new Map();
    for (const [a, b, c, d] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) for (const p of Sim.kampf.wallLine(a, b, c, d)) pts.set(key(p), p);
    const l = [...pts.values()];
    if (!l.every(p => Sim.canPlace('palisade', p[0], p[1], 0, o).ok)) continue;
    // nichts außer dem Turm darf im Ring stehen (sonst sperrt er einen Betrieb ein oder zerschneidet eine Weide)
    if (S.buildings.some(b => b !== tw && !b.host && Math.abs(b.x - cx) < h + 6 && Math.abs(b.z - cz) < h + 6)) continue;
    const walls = l.map(p => Sim.place('palisade', p[0], p[1], 0, o)).filter(Boolean);
    const m = walls.filter(b => Math.abs(b.z - Sim.X.snap(z1)) < 0.1).sort((p, q) => Math.abs(p.x - cx) - Math.abs(q.x - cx))[0];
    Sim.demolish(m.id); const tor = Sim.place('tor', m.x, m.z, 0, o);
    Sim.update(0.05);
    if (tor && walls.length === l.length && !Sim.kampf.enclosed().n) { STEIN.ring = walls.length; break; }
    for (const b of S.buildings.slice()) if (b.type === 'palisade' || b.type === 'tor') Sim.demolish(b.id);
  }
  if (!STEIN.ring) console.log('  (kein Platz für einen Palisadenring gefunden)');
}
// Bauplan: Was Brand, Lawine, Hochwasser oder Söldner zerstören, baut der „Spieler“ am nächsten Morgen wieder auf (samt Einbauten)
const PLAN = S.buildings.filter(b => !BUILDINGS[b.type].fixed).map(b => ({ type: b.type, x: b.x, z: b.z, rot: b.rot, lvl: b.lvl || 0, id: b.id, host: b.host || 0 }));
let rebuilt = 0;
function rebuild() {
  for (const p of PLAN) {
    if (Sim.getB(p.id)) continue;
    let b = null;
    if (p.host) { const h = PLAN.find(q => q.id === p.host) || { id: p.host }; if (Sim.getB(h.id)) { S.res.bretter = Math.max(S.res.bretter, 60); b = Sim.addAnnex(h.id, p.type); } }
    else b = Sim.canPlace(p.type, p.x, p.z, p.rot, { ignoreAlm: true }).ok ? Sim.place(p.type, p.x, p.z, p.rot, { free: true, instant: true }) : (p.type === 'bruecke' ? null : put(p.type, p.x, p.z, p.rot));
    if (!b) continue;
    if (p.lvl) b.lvl = p.lvl;
    for (const q of PLAN) if (q.host === p.id) q.host = b.id;
    for (const k in R) if (R[k].id === p.id) R[k].id = b.id;
    p.id = b.id; rebuilt++;
    if (!QUIET) console.log('  Wiederaufbau: ' + p.type);
  }
  relink();
}
console.log(`Dauerlauf: Seed ${SEED}, ${YEARS} Jahr(e), Landschaft ${Terrain.map.land} (${Terrain.map.size}), ${S.buildings.length} Gebäude (${S.buildings.filter(b => b.host).length} Einbauten), ${S.cows.length} Kühe, Almen: ${Sim.almen ? Sim.almen.list().map(a => a.name).join(', ') : '–'}`);

// ------------------------------ der „Spieler“ ------------------------------
let mustered = false, lastSave = 0, abtriebDone = 0;
function player() {
  const K = Sim.kampf, E = Sim.events;
  if (K) {
    const danger = K.threat() || !!K.pending();
    // aufgeboten werden alle außer den Jägern – die gehen von selbst gegen Wölfe vor und behalten ihre Stelle
    if (danger && !mustered) { const hunters = Sim.nahrung ? Sim.nahrung.hunters().map(a => a.id) : []; for (const a of S.agents.slice()) if (!a.duty && !hunters.includes(a.id)) K.muster(a.id); mustered = true;
      // Streifen: zwei der Aufgebotenen gehen im Wechsel um die Alm, einer als Späher zur Weide (enden mit dem Entlassen)
      if (K.patrol) { const w = K.wehr().map(a => a.id); if (w.length >= 3) { K.patrol.preset('alm', w.slice(0, 2), { relief: true }); K.patrol.preset('weide', w.slice(2, 3), { scout: true }); } } }
    if (!danger && mustered) { K.dismiss('all'); mustered = false; if (K.patrol) { for (const p of K.patrol.list().slice()) { if (p.members.length) note('streife-nach-entlassung', `Streife „${p.name}“ hat nach „alle entlassen“ noch ${p.members.length} Leute`); K.patrol.clear(p.id); } } }
    // Nachzügler: Niemand darf nach „alle entlassen“ von selbst wieder Wache halten. (Früher: Verbündete vom Nachbarhof, die erst nach der Entwarnung
    // eintrafen und trotzdem aufgeboten wurden – 2j_krise.js bietet sie jetzt nur noch bei Gefahr auf.)
    if (!danger && !mustered && K.wehr().length) { note('wehr-nach-entlassung', `${K.wehr().map(a => a.name).join(', ')} hält nach „alle entlassen“ wieder Wache`); K.dismiss('all'); }
  }
  const t = S.trader;
  if (t && t.state === 'waiting') {
    for (const k of ['bergkaese', 'fell', 'kuchen']) Sim.sell(k, 99);
    for (const [k, keep] of [['speck', 8], ['schmalz', 6]]) if (S.res[k] > keep) Sim.sell(k, Math.floor(S.res[k] - keep));
    for (const [k, keep] of [['schnaps', 10], ['sirup', 6], ['kaese', 8], ['forelle', 10], ['wildbret', 10], ['ei', 12], ['bretter', 250], ['heu', 400]]) if (S.res[k] > keep) Sim.sell(k, Math.floor(S.res[k] - keep));
    for (const [k, min, to] of [['proviant', 150 * HGK, 320 * HGK], ['mehl', 10, 30], ['munition', 20, 50], ['medizin', 2, 4], ['bretter', 40 * HGK * 2, 80 * HGK * 2]].map(q => LAND === 'alm' && q[0] === 'bretter' ? ['bretter', 40, 80] : q)) if (BALANCE.buy[k] && S.res[k] < min) Sim.buy(k, to - Math.floor(S.res[k]));
  }
  // Stein (2m_stein.js): beim Händler ein paar Blöcke zukaufen, solange der eigene Bruch noch wenig liefert
  if (Sim.stein && t && t.state === 'waiting' && S.res.stein < 8 && S.res.taler > 250) STEIN.gekauft += Sim.buy('stein', 8);
  if (Sim.stein && S.clock > 8 && S.clock < 8.4 && STEIN.tage !== S.day) { STEIN.tage = S.day; steinSpieler(); }
  if (Math.floor(S.t) % 10 === 0) for (const b of S.buildings) if (Sim.hpOf(b) < 1 && !(b.fire > 0)) {
    if ('stein' in Sim.repairCost(b)) fail('reparatur-stein', `Die Reparatur von „${Sim.prop(b, 'name')}“ verlangt Stein`, Sim.repairCost(b));
    Sim.repair(b.id);
  }
  if (E && E.blockade) { const bl = E.blockade(); if (bl && bl.fix && !bl.sent && !bl.cleared) E.dispatch(); }
  if (E && E.sickCows && S.res.medizin >= 1) for (const c of E.sickCows()) E.treatCow(c.id);
  // im ersten Herbst (letzter Tag) Almabtrieb – die Herde überwintert im Tal und kommt im Frühling zurück
  if (Sim.jahr && S.season === 'herbst' && S.seasonDay === SEASONS.herbst.days - 1 && S.clock > 9 && S.clock < 10 && abtriebDone < year() + 1 && year() === 0) { abtriebDone = year() + 1; const n = Sim.jahr.abtrieb(); if (!QUIET) console.log(`  Almabtrieb: ${n} Kühe`); }
  // Kühe nachkaufen, wenn die Herde geschrumpft ist (auch während sie im Tal steht – der Kern hält die Plätze frei)
  if (Math.floor(S.t) % 60 === 0) for (const st of S.buildings) if (st.type === 'stall' && st.prog >= 1 && S.cows.filter(c => c.stall === st.id).length < 3 && S.res.taler > 100 && !Sim.cowBlock(st.id)) Sim.buyCow(st.id);
  // Schweine: Ferkel nachkaufen, kranke behandeln, nach einem Abriss die Automatik wieder einschalten
  if (Sim.sau && Math.floor(S.t) % 90 === 0) for (const st of S.buildings) if (st.type === 'saustall' && st.prog >= 1) { if (!Sim.sau.auto(st.id).on) Sim.sau.setAuto(st.id, { on: true, kg: 100, keep: 1 }); if (Sim.sau.pigsOf(st.id).length < 4 && S.res.taler > 60 && !Sim.sau.pigBlock(st.id)) Sim.sau.buyPig(st.id); for (const p of Sim.sau.pigsOf(st.id)) if (p.sick > 0 && S.res.medizin >= 2) Sim.sau.treat(p.id); }
  if (hs && Sim.hof && Math.floor(S.t) % 120 === 0 && !Sim.hof.henBlock(hs.id) && S.hens.filter(h => h.stall === hs.id).length < 4) Sim.hof.buyHen(hs.id);
  // Krise: Forderungen reihum beantworten, Flüchtlinge und Bettler abwechselnd behandeln, Schnee räumen, Nachbarn helfen
  const KR = Sim.krise;
  if (KR && KR.active()) {
    const f = KR.forderung(); if (f && f.st === 'da') { const r = [KR.liefern, KR.verhandeln, KR.verstecken, KR.widersetzen][S.day % 4](); if (!r.ok && f.frist < 60) KR.verstecken(); }
    const fl = KR.fluechtlinge(); if (fl && fl.st === 'da') { if (S.day % 2) KR.aufnehmen(Math.max(1, fl.betten)); else KR.abweisen(); }
    const be = KR.bettelzug(); if (be && be.st === 'da') KR.almosen(['geben', 'arbeit', 'weg'][S.day % 3]);
    if (S.krise.streit) KR.schlichten('teilen');
    if (Math.floor(S.t) % 60 === 0) { KR.schaufeln('all'); KR.wegeRaeumen(); for (const n of KR.nachbarn()) if (n.bitte && !n.bote && S.res.proviant > 60) KR.bote(n.id, n.bitte.was === 'wehr' ? 'beistand' : 'hilfe', { gib: { proviant: 10 } }); }
  }
  // Gaudi (2f_gaudi.js): alle vier Tage ein Fest (reihum Tanzabend/Kirchweih, mal mit Schnaps und Musikanten aus dem Tal), dazwischen ab und zu
  // Musikanten für einen Abend; im zweiten Jahr eine Woche lang jeden Abend (Schlendrian, Hocker im Gasthaus)
  const GA = Sim.gaudi;
  if (GA && S.clock > 9 && S.clock < 9.2 && gaudiDay !== S.day) {
    gaudiDay = S.day;
    const binge = year() >= 1 && S.season === 'sommer';
    if (!GA.fest() && (binge || S.day % 4 === 2)) { const art = S.day % 8 === 2 ? 'kirchweih' : 'tanz', opt = { tafel: S.day % 3, schnaps: S.day % 2 === 0, musi: S.day % 3 }; if (!GA.block(art, opt)) GA.plan(art, opt); else if (!GA.block('tanz', {})) GA.plan('tanz', {}); }
    else if (!GA.fest() && S.day % 4 === 0 && !GA.hireBlock(2)) GA.hire(2);
    const tb = S.buildings.find(b => b.type === 'tanzboden'); if (tb) GA.setEvening(tb.id, S.day % 5 === 1);
  }
  // Schafe: nachkaufen, Hund ersetzen, Bergführer bestellen; im Sommer ein Trieb ins Tal, im Herbst ins Winterquartier, im Frühling wieder herauf; bei Wettersturz entscheiden
  if (Sim.schafe && fold() && Math.floor(S.t) % 90 === 0) schafSpieler(fold());
  // Berg (2g_hochgebirge.js): Eisenzeug kaufen, die Steige nach und nach sichern und ausbessern, Gipfelkreuz stiften und pflegen
  const B = Sim.berg;
  if (B && Math.floor(S.t) % 30 === 0) {
    if (t && t.state === 'waiting' && S.res.eisen < 6) Sim.buy('eisen', 8);
    // Reihenfolge wie ein Spieler: Bergzeug kaufen (je Träger eines), den Klettersteig bauen (Drahtseil in den Felsabschnitten, von unten
    // nach oben) – erst wenn der Anstieg gangbar ist, wird das Kreuz gestiftet
    if (t && t.state === 'waiting' && B.zeug().gesamt < 4) Sim.buy('bergzeug', 4 - B.zeug().gesamt);
    const zu = B.sperre();
    if (zu && S.day >= 2 && !B.storm() && !B.segments().some(s => s.job)) { const o = B.options(zu.id).find(q => q.art === 'seil'); if (o && o.ok) B.secure(zu.id, 'seil'); }
    if (S.day >= 3 && B.kreuz().st === 0 && S.res.bretter > 60 && B.offen('gipfel') && B.zeug().gesamt >= 2) B.kreuzStart();
    if (B.kreuz().st === 5 && B.kreuz().hp < 1 && !B.kreuz().fix) B.kreuzRepair();
    if (S.res.bretter > 70 && !B.storm() && !B.segments().some(s => s.job)) { const s = B.segments().find(q => B.options(q.id).some(o => o.ok)); if (s) B.secure(s.id, B.options(s.id).find(o => o.ok).art); }
    if (Terrain.floors.length) erschliessen(B);
    // Saumzug: ab dem zwölften Tag hält der Spieler oben mehr auf Vorrat und stellt einen dritten Träger ab
    if (Sim.saum && Sim.saum.aktiv() && S.day >= 12 && Sim.saum.stand().soll.bretter < 12) { Sim.saum.setSoll('bretter', 12); Sim.saum.setSoll('eisen', 3); Sim.saum.setTraeger(3); }
  }
}
// Bergalm: die Stockwerke von unten nach oben erschließen, wie es ein Spieler täte
// Stein: am zweiten Tag ein Steinbruch am besten Platz im Umkreis der Heimalm – regulär gebaut und bezahlt, auch wenn die Alm voll ist;
// zwei Steinbrecher; jeden Morgen wird der Ring ausgebaut, soweit Stein und Bretter reichen (Teilausbau, Mischzustand über Tage).
function steinSpieler() {
  const ST = Sim.stein;
  let q = S.buildings.find(b => b.type === 'steinbruch');
  if (!q && S.day >= 2) {
    let best = null;
    for (let z = -66; z <= 60; z += 3) for (let x = -66; x <= 52; x += 3) {
      const v = Sim.canPlace('steinbruch', x, z, 0); if (!v.ok || v.trees) continue;
      const s = ST.site(x, z), d = Math.hypot(x + 8, z + 3); if (!best || s.q > best.q || (s.q === best.q && d < best.d)) best = { x, z, q: s.q, d, art: s.art };
    }
    if (!best) { fail('steinbruch-platz', 'Kein Bauplatz für einen Steinbruch im Umkreis der Heimalm'); return; }
    const vor = Sim.almen.list().map(a => a.name + ' ' + a.main + '/' + a.mainMax).join(', ');
    S.res.bretter = Math.max(S.res.bretter, BUILDINGS.steinbruch.cost.bretter + 5);
    q = Sim.place('steinbruch', best.x, best.z, 0);
    if (!q) { fail('steinbruch-bau', `Der Steinbruch lässt sich bei ${best.x}, ${best.z} nicht bauen (Almen: ${vor})`); return; }
    const nach = Sim.almen.list().map(a => a.name + ' ' + a.main + '/' + a.mainMax).join(', ');
    if (vor !== nach) fail('steinbruch-zaehlt', `Der Steinbruch hat die Zählung der Hauptgebäude verändert: ${vor} → ${nach}`);
    if (Sim.almen.kindOf('steinbruch') !== 'klein') fail('steinbruch-zaehlt', 'Der Steinbruch ist kein Kleinbau');
    STEIN.art = best.art; PLAN.push({ type: 'steinbruch', x: q.x, z: q.z, rot: 0, lvl: 0, id: q.id, host: 0 });
    if (!QUIET) console.log(`  Steinbruch bei ${best.x}, ${best.z} (${ST.site(best.x, best.z).name}, Ergiebigkeit ${best.q.toFixed(2)}) – Almen: ${nach}`);
  }
  if (q && q.prog >= 1 && Sim.staffOf(q) < 2) Sim.setStaff(q.id, 2);
  const bar = S.buildings.find(b => b.type === 'tor') || S.buildings.find(b => b.type === 'palisade');
  if (bar && S.res.stein >= 2 && S.res.bretter > 30) { const r = ST.ausbau(bar.id, 'ring'); STEIN.gestartet += r.started; if (r.started && !QUIET) console.log(`  Mauer: ${r.started} Stück im Bau${r.short ? ', für ' + r.short + ' fehlt das Material' : ''}`); }
}
const ERSCH = { cut: 0, area: '', hut: 0, fold: 0, max: {} };
Bus.on('berg:erschlossen', (id, z) => { if (!QUIET) console.log(`  Erschließung: ${id} → ${z} (Tag ${S.day})`); });
function erschliessen(B) {
  const er = B.erschlossen(), ho = er.find(e => e.id === 'hochleger');
  for (const e of er) ERSCH.max[e.id] = Math.max(ERSCH.max[e.id] || 0, e.stufe);
  if (!ho) return;
  if (ho.stufe < 1 && Sim.wald) {   // Schneise: eine eigene Holzfällerhütte unter dem Bannwald, Arbeitsgebiet erst unten, dann auf der Stufe
    let h = Sim.getB(ERSCH.cut);
    if (!h) { h = put('holzfaeller', -12, -44); ERSCH.cut = h.id; ERSCH.area = ''; if (Sim.setStaff) Sim.setStaff(h.id, 3); }
    const seg = B.segments(), want = seg.find(s => s.id === 'bannwald').sicher < 1 - BALANCE.berg.schneise ? '-12|-76' : '-12|-100';
    if (ERSCH.area !== want) { const [x, z] = want.split('|').map(Number), r = Sim.wald.setArea(h.id, x, z); if (r.ok) { Sim.wald.setKeep(h.id, true); ERSCH.area = want; } }
  }
  if (ho.stufe === 2 && !Sim.getB(ERSCH.hut) && S.res.bretter >= 40) {   // zweite Alm am Hochleger
    const sp = Terrain.spots.hoch[0];
    for (let r = 0; r < 20 && !Sim.getB(ERSCH.hut); r += 2) for (let a = 0; a < 6.28; a += 0.4) { const x = Math.round(sp[0] + Math.cos(a) * r), z = Math.round(sp[1] + Math.sin(a) * r); if (Sim.canPlace('almhuette', x, z, 0).ok) { const b = Sim.place('almhuette', x, z, 0); if (b) { ERSCH.hut = b.id; break; } } }
  }
  if (ho.stufe === 3 && !Sim.getB(ERSCH.fold) && have('schaeferei') && Sim.schafe && S.res.bretter >= 40) {   // … mit Schäferei und Wohnhütte
    const hut = Sim.getB(ERSCH.hut) || S.buildings.find(b => b.type === 'almhuette' && Terrain.region(b.x, b.z) === 'hoch');
    if (hut) for (const t of ['schaeferei', 'wohnhuette', 'weide', 'stall']) for (let r = 12; r < 44; r += 3) { let ok = false; for (let a = 0; a < 6.28 && !ok; a += 0.4) { const x = Math.round(hut.x + Math.cos(a) * r), z = Math.round(hut.z + Math.sin(a) * r); if (Sim.canPlace(t, x, z, 0).ok) { const b = Sim.place(t, x, z, 0); if (b) { ok = true; if (t === 'schaeferei') ERSCH.fold = b.id; } } } if (ok) break; }
  }
  // Niederleger – Hochleger: im Sommer hinauf, im Herbst herunter
  if (ho.stufe === 3 && S.clock > 8 && S.clock < 12) { if (S.season === 'sommer' && S.seasonDay >= 1) B.auftrieb(); else if (S.season === 'herbst') B.abtrieb(); }
  const fo = Sim.getB(ERSCH.fold); if (fo && fo.prog >= 1 && fo.worker && Sim.schafe && !ERSCH.sheep) { ERSCH.sheep = 1; Sim.schafe.add(8, { f: fo.id }); }
}
let triebTag = 0, suehneTag = 0;
function schafSpieler(f) {
  const sf = Sim.schafe, n = sf.flock(f.id).n;
  if (n < 8 && S.res.taler > 150) sf.buy(f.id, 4);
  if (!sf.dog(f.id) && S.res.taler > 150) sf.buyDog(f.id);
  if (!sf.guide()) { const a = S.agents.find(q => !q.job && !q.duty && !sf.guideBlock(q.id)); if (a) sf.setGuide(a.id); }
  const st = sf.trieb.status();
  if (st && st.decision) sf.trieb.decide(['warten', 'umkehr', 'weiter'][S.day % 3]);
  if (st || triebTag === S.day || S.clock < 6 || S.clock > 9) return;
  const zweck = sf.away().length ? 'holen' : S.season === 'herbst' && S.seasonDay >= 2 ? 'winter' : S.season === 'sommer' && S.seasonDay === 3 && n > 10 ? 'verkauf' : '';
  if (zweck && sf.trieb.start({ von: f.id, zweck, n: zweck === 'verkauf' ? 5 : undefined, helfer: 1 })) { triebTag = S.day; if (!QUIET) console.log(`  Schaftrieb (${zweck}): ${sf.trieb.status().n0} Schafe`); }
}
let gaudiDay = 0;
const yearLen = SEASON_ORDER.reduce((s, k) => s + SEASONS[k].days, 0);
const year = () => Math.floor((S.day - 1) / yearLen);

// Zusätzlich ausgelöst (zu festen Tagen), damit jede Reibungsfläche sicher drankommt
const FORCED = [
  [2, 10, () => Sim.kampf && Sim.kampf.spawn('wolf', 3, { warn: 10 })],
  [3, 14, () => Sim.events && inn && Sim.events.ignite(inn.id, 'test')],                 // Brand im Gasthaus mit eingebauter Küche
  [4, 11, () => Sim.events && Sim.events.trigger('flood', { warn: 5 })],
  [5, 9, () => Sim.events && Sim.events.trigger('plague', { warn: 0, n: 2 })],
  [6, 13, () => Sim.kampf && Sim.kampf.spawn('dieb', 2, {})],
  [7, 22.5, () => Sim.kampf && Sim.kampf.spawn('wolf', 3, { warn: 8 })],                                               // nächtliches Rudel
  [8, 12, () => Sim.hof && Sim.hof.eagle({ warn: 4 })],
  [9, 10, () => Sim.events && Sim.events.trigger('blockade', {})],
  [10, 15, () => Sim.kampf && Sim.kampf.spawn('soeldner', 4, { warn: 20 })],
  [11, 9, () => Sim.events && Sim.events.trigger('cattlePlague', { warn: 0 })],
  [12, 12, () => Sim.events && alm && Sim.events.ignite(alm.id, 'test')],                                              // Brand im Almhaus mit drei Einbauten
  [13, 10, () => Sim.events && bridge && Sim.events.trigger('bridge', { id: bridge.id, power: 0.7 })],
  [15, 11, () => Sim.events && Sim.events.trigger('avalanche', { x: alm.x + 20, z: alm.z - 20, power: 0.8, warn: 5 })],
  [14, 10, () => Sim.sau && Sim.sau.sicken()],                                                                         // Rotlauf im Saustall
  // Hochgebirge: mitten im Winter ohne Händler, mit wenig Fisch und Wild käme die Alm aus verdorbenen Vorräten tagelang nicht heraus (Meldungsflut) – dort nur die Hungerstufe
  [16, 12, () => Sim.events && Sim.events.trigger('famine', LAND === 'alm' ? {} : { spoil: false, stage: 1 })],
  [18, 11, () => { const rk = S.buildings.find(b => b.type === 'raeucherkammer'); return Sim.sau && rk && Sim.sau.spark(rk.id, 20); }],   // Funkenflug an der Räucherkammer
  [20, 12, () => { const st = S.buildings.find(b => b.type === 'saustall'); return Sim.sau && st && Sim.kampf && (Sim.sau.addPig(st.id, { kg: 12 }), Sim.kampf.spawn('wolf', 2, { warn: 5 })); }],   // Wölfe am Tag: Ferkel im Auslauf
  [19, 10, () => Sim.events && Sim.events.trigger('rockfall', { warn: 3 })],
  [21, 13, () => Sim.kampf && Sim.kampf.spawn('wolf', 4, { warn: 10 })],
  [23, 11, () => Sim.events && hut && Sim.events.ignite(hut.id, 'test')],                 // Brand in der Almhütte (Einbau Sennerei)
  [25, 14, () => Sim.kadaver && Sim.kadaver.add('kuh', alm.x + 14, alm.z + 14, { name: 'Testkuh', age: 30 })],          // verwesender Kadaver → Wölfe in der Nacht
  [27, 10, () => Sim.kampf && Sim.kampf.spawn('soeldner', 3, {})],
  [30, 12, () => Sim.events && Sim.events.trigger('flood', { warn: 5, level: 1 })],
  // Gaudi: Überfall, Gewitter und Brand mitten im Fest, Abriss des Tanzbodens im Fest (der Wiederaufbau stellt ihn am Morgen wieder hin)
  [6, 19.5, () => Sim.gaudi && Sim.kampf && Sim.gaudi.fest() && Sim.kampf.spawn('wolf', 3, {}).length],
  [10, 18, () => Sim.gaudi && Sim.gaudi.fest() && (Sim.setWeather('storm', 60), true)],
  [14, 19, () => Sim.gaudi && Sim.gaudi.start('tanz', { schnaps: true }) && Sim.events && inn && Sim.events.ignite(inn.id, 'test')],
  [18, 19, () => { const tb = S.buildings.find(b => b.type === 'tanzboden'); return Sim.gaudi && tb && Sim.gaudi.start('kirchweih', { tafel: 2, schnaps: true, gaeste: 6 }) && Sim.demolish(tb.id); }],
  [22, 20, () => Sim.gaudi && Sim.kampf && Sim.gaudi.start('tanz', { schnaps: true }) && (Sim.kampf.alarm(), Sim.kampf.allClear(), true)],
  [8, 10, () => Sim.schafe && fold() && (Sim.schafe.scatter(fold().id, 3, true), Sim.schafe.wettersturz(60), true)],             // Schafe: Wettersturz versprengt die Herde
  [14, 11, () => Sim.schafe && Sim.kampf && fold() && Sim.kampf.spawn('wolf', 2, { x: fold().fl.x + 22, z: fold().fl.z, quiet: true }).length],   // Rudel bei der Schafherde
  [18, 11, () => Sim.schafe && Sim.gaeste && Sim.gaeste.spawn(2, { goal: 'gipfel', arrived: true }).length],                    // Wanderer für den Bergführer
  // Modul schmuggel: ab Tag 4 liegt die Alm im Grenzgebiet (der „Spieler“ schickt nachts Träger, siehe schmuggler()); dazu Razzia, Gefecht mit einer Streife (→ Soldaten), Sturm auf den Posten
  [4, 8, () => { const M = Sim.schmuggel; if (!M || !M.enable(true)) return false; put('kraxenkammer', -20, 6); const st = S.buildings.find(b => b.type === 'heustadel'); S.res.bretter += 10; if (st) M.buildStash('versteck_boden', st.id); return M.reveal('alle') > 0; }],
  [9, 11, () => Sim.schmuggel && Sim.schmuggel.active() && !!Sim.schmuggel.raid({ warn: 40 })],
  [14, 10, () => { const M = Sim.schmuggel; if (!M || !M.active() || !M.trigger('streife')) return false; return M.attack(S.zoll[S.zoll.length - 1].id).length > 0; }],
  [24, 9, () => Sim.schmuggel && Sim.schmuggel.active() && Sim.schmuggel.stormPost().length > 0],
  // Krise (2j_krise.js)
  [3, 9, () => Sim.krise && Sim.krise.bettler(3)],
  [5, 12, () => Sim.krise && Sim.krise.fordere({ art: 'abgabe' })],
  [8, 10, () => Sim.krise && Sim.krise.not('schwaig', 0.7)],
  [9, 9, () => Sim.krise && Sim.krise.bote('sonnberg', 'tausch', { gib: { bretter: 10 }, nimm: 'proviant' })],
  [11, 10, () => Sim.krise && Sim.krise.setJahr('hart')],
  [12, 11, () => Sim.krise && Sim.krise.fordere({ art: 'quartier' })],
  [14, 9, () => Sim.krise && Sim.krise.not('moar')],
  [20, 10, () => Sim.krise && Sim.krise.fordere({ art: 'aushebung' })],
  [22, 9, () => Sim.krise && Sim.krise.verbuendete('sonnberg', 2).length],
  [24, 10, () => Sim.krise && Sim.krise.setJahr('schlecht')],
  [26, 12, () => Sim.krise && Sim.krise.fordere({ art: 'abgabe' })],
  [28, 9, () => Sim.krise && Sim.krise.bettler(4)],
  // Berg: Wettersturz (auch auf der Alm), Blitz ins Gipfelkreuz, im Hochgebirge Sturz in die Spalte, Steinschlag an der Rinne, Lawine am Lahner
  [4, 15, () => Sim.berg && Sim.berg.wettersturz({})],
  [6, 10, () => { const c = Terrain.crevasses[0], a = c && S.agents.find(q => !q.duty && !q.arriving && q.base === 'knecht'); if (!a) return false; a.plan = [Sim.X.go(c.x, c.z, 'Verirrt sich auf den Gletscher'), Sim.X.wait(120, 'Steht ratlos zwischen den Spalten')]; return true; }],
  [8, 11, () => Sim.berg && Terrain.chutes.length && Sim.berg.hazard('rockfall')],
  [14, 10, () => Sim.berg && Terrain.slides.length && (Sim.berg.setSnow(0.8), Sim.berg.hazard('avalanche'))],
  [17, 14, () => Sim.berg && Sim.berg.wettersturz({ warn: 0, dur: 500 })],
  [20, 12, () => Sim.berg && Sim.berg.kreuzHit(0.6)],
  [24, 9, () => Sim.berg && (Sim.berg.winter(), true)],
];
// Modul schmuggel: der „Spieler“ schickt jede Nacht eine Partie, versteckt die Ware, verkauft beim Hehler und zahlt Sühnegeld, wenn Blut geflossen ist
let schmNacht = 0;
function schmuggler() {
  const M = Sim.schmuggel; if (!M || !M.active()) return;
  for (const z of S.zoll) if (!Number.isFinite(z.x) || !Number.isFinite(z.z)) fail('zoll-nan', 'Zöllner mit ungültigen Zahlen', z);
  for (const r of M.runs()) for (const m of r.m) if (m.a && (m.st === 'ok' || m.st === 'frei')) { const a = Sim.getA(m.a); if (a && a.duty && a.duty.k === 'schwarz' && a.duty.run !== r.id) fail('gang-fremd', `${a.name} steht in Gang ${r.id}, sein Auftrag gehört zu Gang ${a.duty.run}`); }
  if (!M.suspicion || !(M.suspicion() >= 0 && M.suspicion() <= 100)) fail('verdacht', 'Verdacht außerhalb 0…100: ' + M.suspicion());
  if (Math.floor(S.t) % 5) return;
  if (!M.hub() && S.day > 4) put('kraxenkammer', -20, 6);
  if (S.clock >= 22 && schmNacht !== S.day && !M.runs().length && S.res.taler > 120) { schmNacht = S.day; const st = M.stashes().find(q => q.fertig && !q.fern); M.send({ pfad: S.day % 2 ? 'w' : 'o', traeger: 2, ware: { kaffee: 5, tabak: 4, saccharin: 4 }, ziel: st ? st.id : 0 }); }
  if (M.fence().da) for (const k of M.WAREN) M.sellFence(k, 6);
  if (M.blood() > 0 && S.res.taler > 300 && suehneTag !== S.day) { suehneTag = S.day; M.atone(100); }   // höchstens einmal am Tag
}
const forcedDone = new Set();
function forced() {
  FORCED.forEach(([day, clock, fn], i) => {
    if (forcedDone.has(i) || S.day < day || (S.day === day && S.clock < clock)) return;
    forcedDone.add(i);
    let r; try { r = fn(); } catch (e) { fail('zwang-fehler', `Auslöser ${i} (Tag ${day}) wirft: ${e.message}`, e.stack); }
    if (!QUIET) console.log(`  [Zwang] Tag ${day}: ${fn.toString().replace(/^\(\) => /, '').slice(0, 90)} → ${r ? 'ausgelöst' : 'nicht möglich'}`);
  });
}

// ------------------------------ Invarianten --------------------------------
const COW_STATES = ['path', 'graze', 'wait', 'panic', 'inStall', 'gone', 'tal', 'dead'];
const HEN_STATES = ['in', 'out', 'home'];
const SHEEP_STATES = ['g', 's', 'd'];
const GUEST_STATES = ['walk', 'eat', 'rest', 'away', 'sleep'];
const bergSeit = new Map(), tourSeit = { id: 0, t: 0, leer: 0 };   // Gast-Id → seit wann am Berg; laufende Führung; Führer ohne Führung am Berg
// Höchstdauer eines Sonderauftrags in Spielsekunden (ein Spieltag = 720 s Tag + kurze Nacht)
const DUTY_MAX = { eier: 500, kadaver: 1200, feuer: 900, loeschen: 1200, krank: 4 * 720, leave: 600, wegbau: 2200, down: 300, wehr: 1e9, turm: 1e9, mahd: 1e9, fest: 700, kater: 200, fuehrer: 1e9, trieb: 3600, schwarz: 6 * 720, dach: 600, weg: 600, bote: 1500, heimzug: 900, ruhe: 1e9, spalte: (BALANCE.berg ? BALANCE.berg.fall.freeze : 300) + 60, bergung: 700, steigbau: 4 * 720, kreuz: 8 * 720, saum: 1500 };
const fin = v => typeof v === 'number' && Number.isFinite(v);
const STATUS = flag('status'), statusT = new Map();
const track = new Map();      // Bewohner-Id → { duty, dutyT, step, stepT, empty, pos, posT }
const seen = new Map();       // Gäste/Feinde: Id → erster Zeitpunkt
function badJSON(o, path, out) {
  if (out.length > 5) return;
  if (typeof o === 'number') { if (!Number.isFinite(o)) out.push(path + ' = ' + o); return; }
  if (o === undefined) { return; }   // undefined-Felder lässt JSON einfach weg
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { o.forEach((v, i) => { if (v === undefined) out.push(path + '[' + i + '] = undefined'); else badJSON(v, path + '[' + i + ']', out); }); return; }
  for (const k in o) badJSON(o[k], path + '.' + k, out);
}
const busyMid = new Set(); let mid = false;
// Saumzug (2n_saumzug.js, nur Bergalm): Lieferungen, Lager oben und Lasten bleiben stimmig; keine Baustelle oben wartet länger als
// BALANCE.saum.frist Tage auf Material, das unten liegt und getragen werden könnte; keine Last ohne Träger; nichts davon auf anderen Karten
const saumSeit = new Map();
function saumCheck() {
  const M = S.saum, SZ = Sim.saum;
  if (!Terrain.floors.length) {
    if (M !== undefined || (SZ && SZ.aktiv())) fail('saum-fremd', 'Der Saumzug hat auf dieser Landschaft einen Zustand angelegt');
    for (const b of S.buildings) if (b.mat || b.wartet) fail('saum-fremd', `Gebäude ${b.type}#${b.id} trägt Lieferdaten des Saumzugs`);
    for (const a of S.agents) if (a.duty && a.duty.k === 'saum') fail('saum-fremd', `${a.name} trägt im Saumzug – auf einer Karte ohne Stockwerke`);
    return;
  }
  if (!M || !SZ.aktiv()) { fail('saum-fehlt', 'Auf der Bergalm fehlt der Zustand des Saumzugs (S.saum)'); return; }
  for (const k in M.lager) { const n = M.lager[k]; if (!fin(n) || n < 0 || n !== Math.floor(n)) fail('saum-lager', `Lager oben: ${k} = ${n}`); else if (n > Math.floor(S.res[k] || 0) + BALANCE.saum.traegerMax * 4) fail('saum-lager-mehr', `Im Lager oben liegt mehr ${k} (${n}), als es im Vorrat gibt (${S.res[k]})`); }
  for (const k in M.soll) if (!fin(M.soll[k]) || M.soll[k] < 0 || M.soll[k] > BALANCE.saum.sollMax) fail('saum-soll', `Sollbestand ${k} = ${M.soll[k]}`);
  const st = SZ.stand(), tr = S.agents.filter(a => a.duty && a.duty.k === 'saum');
  if (tr.length > BALANCE.saum.traegerMax) fail('saum-traeger', `${tr.length} Träger gleichzeitig (höchstens ${BALANCE.saum.traegerMax})`);
  for (const a of tr) { const l = a.duty.load; if (l && !(l.n >= 1 && l.n <= (BALANCE.saum.last[l.res] || BALANCE.saum.lastStd) && S.res[l.res] !== undefined)) fail('saum-last', `${a.name} trägt eine unmögliche Last`, l); }
  // keine Last „in der Luft“: Wer keine Traglast (mehr) hat, trägt auch nichts auf der Schulter – und umgekehrt
  for (const a of S.agents) if ((a.carry === 'stamm' || a.carry === 'korb') && a.duty && a.duty.k === 'saum' && !a.duty.load) fail('saum-luft', `${a.name} trägt sichtbar eine Last (${a.carry}), hat aber keine geladen`, { duty: a.duty, plan: a.plan.slice(0, 2) });
  for (const b of S.buildings) {
    if (b.wartet && !b.mat) { if (!seen.has('sw' + b.id)) seen.set('sw' + b.id, S.t); else if (S.t - seen.get('sw' + b.id) > 5) fail('saum-haelt', `${b.type}#${b.id} ist angehalten (b.wartet), obwohl keine Lieferung offen ist`); } else seen.delete('sw' + b.id);
    if (!b.mat) continue;
    if (Terrain.region(b.x, b.z) !== 'hoch' && Terrain.region(b.x, b.z) !== 'kar') fail('saum-unten', `${b.type}#${b.id} wartet unterhalb der Stufe auf eine Lieferung`);
    for (const k in b.mat.got) if (!fin(b.mat.got[k]) || b.mat.got[k] < 0 || b.mat.got[k] > (b.mat.need[k] || 0)) fail('saum-got', `${b.type}#${b.id}: geliefert ${k} ${b.mat.got[k]} von ${b.mat.need[k]}`);
  }
  // Wartezeit je Lieferung: Die Uhr läuft nur, solange getragen werden kann (Stufen stehen bzw. es geht um die Stufen selbst)
  const offen = Sim.berg.offen('hochleger'), keys = new Set();
  for (const o of st.offen) {
    keys.add(o.key);
    if (!offen && o.key !== 'seg:stufe') { saumSeit.delete(o.key); continue; }
    if (!saumSeit.has(o.key)) saumSeit.set(o.key, S.t);
    else if (S.t - saumSeit.get(o.key) > BALANCE.saum.frist * BALANCE.dayLength) fail('saum-wartet', `„${o.name}“ wartet seit ${((S.t - saumSeit.get(o.key)) / BALANCE.dayLength).toFixed(1)} Tagen auf Material, das unten liegt (${JSON.stringify(o.fehlt)}; Träger ${st.traeger.length}/${st.n})`, { offen: st.offen.length, traeger: st.traeger, weg: st.weg });
  }
  for (const k of [...saumSeit.keys()]) if (!keys.has(k)) saumSeit.delete(k);
}
function check() {
  const X = Sim.X, ids = new Set(S.buildings.map(b => b.id)), agentIds = new Set(S.agents.map(a => a.id));
  saumCheck();
  // Waren
  for (const k of RES_ORDER) {
    const v = S.res[k];
    if (!fin(v)) fail('ware-nan:' + k, `Ware ${k} ist ${v}`);
    else if (v < -1e-6) fail('ware-negativ:' + k, `Ware ${k} ist negativ: ${v}`);
    else if (v > (k === 'taler' ? 2e5 : 5000)) fail('ware-unbegrenzt:' + k, `Ware ${k} wächst unbegrenzt: ${v}`);
  }
  for (const k in S.res) if (!RES_ORDER.includes(k)) fail('ware-unbekannt:' + k, `S.res.${k} steht nicht in RES_ORDER`);
  for (const k of ['sat', 'workSpeed', 'fed', 'warm', 'festBoost', 'clock', 't']) if (!fin(S[k])) fail('kern-nan:' + k, `S.${k} ist ${S[k]}`);
  if (S.sat < -0.01 || S.sat > 100.01) fail('sat-bereich', `Zufriedenheit außerhalb 0…100: ${S.sat}`);
  if (!(S.workSpeed > 0.05 && S.workSpeed < 3)) fail('workspeed', `Arbeitstempo unplausibel: ${S.workSpeed}`);
  // Milch: in den Ställen steht nie mehr als im Gesamtvorrat
  const stallMilk = S.buildings.reduce((s, b) => s + (b.type === 'stall' ? b.milk || 0 : 0), 0);
  if (stallMilk > S.res.milch + 1e-6) fail('milch-stall', `In den Ställen steht mehr Milch (${stallMilk}) als im Vorrat (${S.res.milch})`);
  // Gebäude und Einbauten
  for (const b of S.buildings) {
    if (!BUILDINGS[b.type]) fail('gebaeude-typ', `Unbekannter Gebäudetyp ${b.type}`);
    if (!fin(b.x) || !fin(b.z) || !fin(b.prog) || (b.hp !== undefined && !fin(b.hp))) fail('gebaeude-nan', `Gebäude ${b.type}#${b.id} hat ungültige Zahlen`, b);
    if (b.fire !== undefined && !fin(b.fire)) fail('brand-nan', `b.fire von ${b.type}#${b.id} ist ${b.fire}`);
    if (b.worker && !agentIds.has(b.worker)) fail('stelle-verwaist', `${b.type}#${b.id} hat einen Arbeiter (${b.worker}), den es nicht gibt`);
    if (b.worker) { const a = Sim.getA(b.worker); if (a && a.job !== b.id) fail('stelle-einseitig', `${b.type}#${b.id} nennt ${a.name} als Arbeiter, der aber die Stelle ${a.job} hat`); }
    for (const id of b.crew || []) { const a = Sim.getA(id); if (!a || a.job !== b.id) note('kollege-verwaist', `${b.type} führt einen Kollegen (b.crew), der dort nicht (mehr) arbeitet – assignJobs räumt das im nächsten Takt auf`); if (id === b.worker) fail('kollege-doppelt', `${b.type}#${b.id}: derselbe Bewohner ist erster Arbeiter und Kollege`); }
    if ((b.crew || []).length + (b.worker ? 1 : 0) > Math.max(1, Sim.maxStaff ? Sim.maxStaff(b) : 1) && !BUILDINGS[b.type].hand) fail('stelle-ueberbesetzt', `${b.type}#${b.id} hat mehr Leute als Stellen`);
    if (b.host) {
      const h = Sim.getB(b.host);
      if (!h) fail('einbau-verwaist', `Einbau ${b.type}#${b.id} hat kein Wirtsgebäude mehr (host ${b.host})`, b);
      else {
        if (b.x !== h.x || b.z !== h.z) fail('einbau-ort', `Einbau ${b.type}#${b.id} liegt nicht am Ort seines Wirtsgebäudes`);
        if (b.worker && !Sim.usable(h) && S.t - (seen.get('ruine' + b.id) || (seen.set('ruine' + b.id, S.t), S.t)) > 30) fail('einbau-arbeiter-in-ruine:' + b.type, `Im Einbau ${b.type} arbeitet noch jemand, obwohl ${h.type} schwer beschädigt ist`);
        if (Sim.usable(h)) seen.delete('ruine' + b.id);
        if (b.fire > 0 && !(h.fire > 0)) note('einbau-brennt-allein:' + b.type, `Einbau ${b.type} brennt (fire ${b.fire.toFixed(2)}), sein Wirtsgebäude ${h.type} aber nicht`);
        if (Sim.usable(b) && !Sim.usable(h)) fail('einbau-in-ruine:' + b.type + '/' + h.type, `Einbau ${b.type} arbeitet weiter, obwohl sein Wirtsgebäude ${h.type} schwer beschädigt ist (hp ${Sim.hpOf(h).toFixed(2)})`);
      }
    }
    if (b.type === 'huehnerstall' && b.col && !agentIds.has(b.col)) note('eier-col-verwaist', 'Hühnerstall merkt sich einen Sammler, den es nicht mehr gibt (wird beim nächsten Zuteilen bereinigt)');
  }
  // Bewohner
  for (const a of S.agents) {
    if (!fin(a.x) || !fin(a.z) || !fin(a.hd)) fail('bewohner-nan', `${a.name} steht auf ungültigen Koordinaten`, { x: a.x, z: a.z, hd: a.hd, plan: a.plan[0] });
    if (!Array.isArray(a.plan)) fail('bewohner-plan', `${a.name} hat keinen Plan-Stapel`);
    if (a.hp !== undefined && !fin(a.hp)) fail('bewohner-hp', `${a.name}: hp = ${a.hp}`);
    if (a.job) { const b = Sim.getB(a.job); if (!b) note('stelle-weg', `${a.name} hat eine Stelle an einem Gebäude, das es nicht mehr gibt (räumt planAgent auf)`); else if (b.worker !== a.id && !(b.crew || []).includes(a.id)) fail('stelle-doppelt', `${a.name} glaubt, bei ${b.type}#${b.id} zu arbeiten – dort stehen ${b.worker} und ${JSON.stringify(b.crew || [])}`); }
    if (a.home && !ids.has(a.home)) fail('heim-verwaist', `${a.name} wohnt in einem Gebäude, das es nicht mehr gibt`);
    if (a.duty && !X.DUTIES[a.duty.k]) fail('duty-unbekannt:' + a.duty.k, `${a.name} hat den unbekannten Sonderauftrag „${a.duty.k}“`);
    if (STATUS) { const k = (a.job && Sim.getB(a.job) ? Sim.getB(a.job).type : a.duty ? '(' + a.duty.k + ')' : '–') + ': ' + String(a.status).replace(/[A-ZÄÖÜ][a-zäöüß]+ ?(vom [A-Z][a-z]+)?( \d+)?$|\d+/g, '#'); statusT.set(k, (statusT.get(k) || 0) + 1); }
    let tr = track.get(a.id); if (!tr) track.set(a.id, tr = { duty: null, dutyT: 0, step: null, stepT: 0, empty: 0 });
    const dk = a.duty ? a.duty.k : null;
    if (dk !== tr.duty) { tr.duty = dk; tr.dutyT = S.t; }
    else if (dk && S.t - tr.dutyT > (DUTY_MAX[dk] || 1500)) fail('duty-endlos:' + dk, `${a.name} hängt seit ${(S.t - tr.dutyT).toFixed(0)} s im Sonderauftrag „${dk}“ (Status: ${a.status})`, { duty: a.duty, plan: a.plan.slice(0, 3), job: a.job });
    if (dk === 'wehr' && Sim.kampf && !Sim.kampf.threat() && !Sim.kampf.pending() && !mustered && S.t - tr.dutyT > 120) fail('wehr-bleibt', `${a.name} bleibt aufgeboten, obwohl alle (mehrfach) entlassen wurden`);
    const st = a.plan[0];
    if (!st && !busyMid.has(a.id)) { if (++tr.empty >= 8) fail('bewohner-planlos', `${a.name} steht seit ${tr.empty} Prüfungen ohne Plan da (Status: ${a.status}, Stelle ${a.job}, Auftrag ${dk})`, a); }
    else tr.empty = 0;
    const sig = st ? st.k + '|' + (st.x !== undefined ? st.x.toFixed(1) + ',' + st.z.toFixed(1) : '') + '|' + (st.f || '') : '';
    if (sig !== tr.step) { tr.step = sig; tr.stepT = S.t; }
    else if (st && st.k === 'go' && S.t - tr.stepT > 400) fail('weg-endlos', `${a.name} läuft seit ${(S.t - tr.stepT).toFixed(0)} s am selben Wegstück („${a.status}“) – Ziel unerreichbar?`, { x: a.x, z: a.z, ziel: [st.x, st.z], duty: a.duty, job: a.job && Sim.getB(a.job) && Sim.getB(a.job).type });
    else if (st && st.k === 'anim' && S.t - tr.stepT > 400) fail('arbeit-endlos', `${a.name} hängt seit ${(S.t - tr.stepT).toFixed(0)} s in „${a.status}“`, st);
    if (a.carry === 'kadaver' && !(a.duty && a.duty.k === 'kadaver')) fail('trage-ohne-auftrag', `${a.name} trägt einen Kadaver ohne Auftrag`);
  }
  for (const id of track.keys()) if (!agentIds.has(id)) track.delete(id);
  for (const k in S.holds) if (!agentIds.has(S.holds[k])) fail('vormerkung-baum', `Baum ${k} ist für einen Bewohner vorgemerkt, den es nicht mehr gibt`);
  for (const b of S.bushes) if (b.hold && !agentIds.has(b.hold)) fail('vormerkung-strauch', 'Holunderstrauch ist für einen Bewohner vorgemerkt, den es nicht mehr gibt');
  // Kühe
  const perStall = {};
  for (const c of S.cows) {
    if (!COW_STATES.includes(c.state)) fail('kuh-zustand:' + c.state, `${c.name} ist im unbekannten Zustand „${c.state}“`, c);
    if (!fin(c.x) || !fin(c.z) || !fin(c.milk) || (c.hp !== undefined && !fin(c.hp)) || (c.hunger !== undefined && !fin(c.hunger))) fail('kuh-nan', `${c.name} hat ungültige Zahlen`, c);
    if (c.milk < -1e-6 || c.milk > BALANCE.milkMax + 1e-6) fail('kuh-milch', `${c.name}: Milch ${c.milk} außerhalb 0…${BALANCE.milkMax}`);
    if (c.stall) { if (!ids.has(c.stall)) note('kuh-stall-weg', `${c.name} gehört zu einem Stall, den es nicht mehr gibt (adoptStrays räumt auf)`); perStall[c.stall] = (perStall[c.stall] || 0) + 1; }
    if (c.hold && !agentIds.has(c.hold)) fail('kuh-vormerkung', `${c.name} ist für einen Bewohner vorgemerkt, den es nicht mehr gibt`);
    if (c.state === 'path' && (!Array.isArray(c.path) || !c.path.length)) fail('kuh-weg', `${c.name} ist unterwegs, hat aber keinen Weg`, c);
    if (c.thief && !(S.foes || []).some(f => f.id === c.thief)) note('kuh-dieb-weg', `${c.name} wird von einem Dieb getrieben, den es nicht mehr gibt`);
  }
  for (const id in perStall) { const st = Sim.getB(+id), cap = st ? Sim.prop(st, 'cows') : BUILDINGS.stall.cows; if (perStall[id] > cap) fail('stall-ueberfuellt', `Im Stall #${id} stehen ${perStall[id]} Kühe (Platz für ${cap})`); }   // Ausbaustufen fassen mehr
  // Palisade: Niemand außer den Feinden steht je in einem Wandstück (Ring ohne Tor: niemand geht durch die Wand – 20_sim.js, follow/findPath)
  { const X = Sim.X, inW = e => X.inWand(e.x, e.z);
    for (const a of S.agents) if (!a.onTower && inW(a)) fail('in-wand', `${a.name} steht in einem Wandstück („${a.status}“)`, { x: a.x, z: a.z, plan: a.plan[0] });
    for (const c of S.cows) if (c.state !== 'inStall' && inW(c)) fail('in-wand', `Kuh ${c.name} steht in einem Wandstück (Zustand ${c.state})`, { x: c.x, z: c.z });
    for (const q of S.guests || []) if (q.state !== 'away' && !q.asleep && inW(q)) fail('in-wand', `Gast ${q.name} steht in einem Wandstück („${q.status}“)`, { x: q.x, z: q.z });
    if (S.trader && inW(S.trader)) fail('in-wand', 'Der Händler steht in einem Wandstück', { x: S.trader.x, z: S.trader.z });
    for (const q of S.sheep || []) if (inW(q)) fail('in-wand', `Schaf ${q.id} steht in einem Wandstück (Zustand ${q.st})`, { x: q.x, z: q.z });
    for (const q of S.dogs || []) if (inW(q)) fail('in-wand', `Hund ${q.name} steht in einem Wandstück („${q.status}“)`, { x: q.x, z: q.z }); }
  if (S.jahr && Array.isArray(S.jahr.tal)) for (const o of S.jahr.tal) if (S.cows.some(c => c.id === o.id)) fail('kuh-doppelt', `${o.name} steht zugleich im Tal und auf der Alm`);
  // Hühner
  for (const h of S.hens || []) {
    if (!HEN_STATES.includes(h.st)) fail('huhn-zustand', `Huhn im unbekannten Zustand „${h.st}“`, h);
    if (!fin(h.x) || !fin(h.z) || !fin(h.e)) fail('huhn-nan', 'Huhn mit ungültigen Zahlen', h);
    if (!ids.has(h.stall)) fail('huhn-stall', 'Huhn ohne Stall (Stall abgerissen, Huhn geblieben)', h);
  }
  // Schweine und Räucherkammern
  for (const p of S.pigs || []) {
    if (!['in', 'out', 'home'].includes(p.st)) fail('sau-zustand', `Schwein im unbekannten Zustand „${p.st}“`, p);
    if (!fin(p.x) || !fin(p.z) || !fin(p.kg) || !fin(p.h || 0) || p.kg <= 0) fail('sau-nan', 'Schwein mit ungültigen Zahlen', p);
    const st = Sim.getB(p.stall); if (!st || st.type !== 'saustall') fail('sau-stall', 'Schwein ohne Saustall (Stall abgerissen, Schwein geblieben)', p);
  }
  for (const b of S.buildings) {
    if (b.type === 'saustall') { const n = (S.pigs || []).filter(p => p.stall === b.id).length; if (n > BUILDINGS.saustall.pigs) fail('sau-ueberbelegt', `Saustall#${b.id} hat ${n} Schweine`); if (!fin(b.trog || 0) || (b.trog || 0) < 0 || (b.trog || 0) > BALANCE.sau.trog + 1e-6) fail('sau-trog', `Trog von Saustall#${b.id}: ${b.trog}`); }
    if (b.type === 'raeucherkammer') { const h = b.hams || []; if (h.length > BUILDINGS.raeucherkammer.smoke || h.some(x => !fin(x) || x < 0 || x > 1)) fail('speck-haken', `Räucherkammer#${b.id}: Haken ${JSON.stringify(h)}`); if (!fin(b.fuel || 0) || (b.fuel || 0) < 0) fail('speck-glut', `Räucherkammer#${b.id}: Glut ${b.fuel}`); }
  }
  if ((S.res.molke || 0) > 0 && !S.buildings.some(b => b.type === 'saustall')) note('molke-ohne-stall', 'Molke im Vorrat, obwohl kein Saustall steht (wird im nächsten Takt weggeschüttet)');
  // Schafe, Hunde, Trieb
  for (const q of S.sheep || []) {
    if (!SHEEP_STATES.includes(q.st)) fail('schaf-zustand', `Schaf im unbekannten Zustand „${q.st}“`, q);
    if (!fin(q.x) || !fin(q.z) || !fin(q.w) || !fin(q.hd)) fail('schaf-nan', 'Schaf mit ungültigen Zahlen', q);
    if (q.c && !(S.schafe.trieb && S.schafe.trieb.id === q.c) && !S.schafe.cars.some(c => c.id === q.c)) fail('schaf-trupp', 'Schaf folgt einem Trupp, den es nicht mehr gibt', q);
    if (q.st === 'd' && !(S.foes || []).some(f => f.id === q.th)) note('schaf-dieb-weg', 'Schaf wird von einem Dieb getrieben, den es nicht mehr gibt');
  }
  for (const d of S.dogs || []) { if (!fin(d.x) || !fin(d.z) || !fin(d.hp) || d.hp <= 0 || d.hp > 1) fail('hund-nan', `Hund ${d.name} mit ungültigen Zahlen`, d); if (!ids.has(d.f)) fail('hund-ohne-hof', `Hund ${d.name} ohne Schäferei`, d); }
  if (S.schafe) {
    const T = S.schafe.trieb;
    if (T && (!fin(T.d) || !fin(T.x) || !fin(T.z) || T.d < -1 || T.d > T.len + 1)) fail('trieb-nan', 'Trieb mit ungültigen Zahlen', { d: T.d, len: T.len, phase: T.phase });
    if (T && S.t - T.t0 > 4000) fail('trieb-endlos', `Der Trieb ist seit ${(S.t - T.t0).toFixed(0)} s unterwegs (Phase ${T.phase})`, { d: T.d, len: T.len, dec: T.dec, crew: T.crew });
    for (const a of S.agents) { if (a.duty && a.duty.k === 'trieb' && !(T && T.crew.includes(a.id))) fail('trieb-auftrag', `${a.name} hat den Auftrag „trieb“ ohne Trieb`); if (a.roped && !T && !(S.schafe.tour && S.schafe.guide === a.id)) fail('seil-ohne-trieb', `${a.name} hängt am Seil ohne Trieb und ohne Führung`); }
    // Bergzeug: der Vorrat ist nie negativ (geliehen wird nur, was da ist)
    if (!(S.res.bergzeug >= 0)) note('bergzeug-vorrat', `Bergzeug im Vorrat: ${S.res.bergzeug}`);
    if (S.schafe.guide && !(Sim.getA(S.schafe.guide) && Sim.getA(S.schafe.guide).duty && (Sim.getA(S.schafe.guide).duty.k === 'fuehrer' || (Sim.getA(S.schafe.guide).duty.back || {}).k === 'fuehrer'))) note('fuehrer-verweis',   /* duty.back: an Bergung/Bautrupp/Kreuzbau ausgeliehen (2g_hochgebirge.js) */ 'S.schafe.guide zeigt auf jemanden ohne Führer-Auftrag');
  }
  // Seilschaft (Issue #1): kein Gast länger als nötig auf Gipfeltour, jeder am Anstieg steht auf der Route, kein Seil ohne Führung,
  // keine Führung ohne Ende, kein Führer ohne Führung auf dem Berg
  if (S.schafe && S.guests) {
    const R = Terrain.routes.gipfel, GA = BALANCE.gaeste, ZG = BALANCE.schafe.guide, tour = S.schafe.tour; let len = 0;
    for (let i = (R.n0 || 0) + 1; i < R.pts.length; i++) len += Math.hypot(R.pts[i][0] - R.pts[i - 1][0], R.pts[i][1] - R.pts[i - 1][1]);
    const routeD = (x, z) => { let m = 1e9; for (let i = 1; i < R.pts.length; i++) { const a = R.pts[i - 1], b = R.pts[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); } return m; };
    const gang = 2 * len / GA.climb + GA.awayTime * 1.2 + GA.seilWait + 60;   // Aufstieg, Rast, Abstieg, Warten aufs Anseilen
    for (const q of S.guests) {
      if (q.state !== 'away') { bergSeit.delete(q.id); if (q.kl) fail('gast-steig', `Gast ${q.name} hat einen Anstieg (g.kl), ist aber nicht am Berg (Zustand ${q.state})`, q); if (q.seil) fail('gast-seil', `Gast ${q.name} ist unten und hängt noch am Seil`, q); continue; }
      if (!bergSeit.has(q.id)) bergSeit.set(q.id, S.t);
      const dauer = S.t - bergSeit.get(q.id), max = q.kl ? gang + (q.vs ? ZG.lost + ZG.rescue + 120 : 0) : 900;
      if (dauer > max) fail('gast-berg', `Gast ${q.name} ist seit ${dauer.toFixed(0)} s am Berg (höchstens ${max.toFixed(0)} s; ${q.kl ? 'Phase ' + q.kl.ph + ', Strecke ' + q.kl.d.toFixed(0) : 'ohne Anstieg'}, „${q.status}“)`, q);
      if (q.kl) { const d = routeD(q.x, q.z); if (!fin(q.kl.d) || d > (q.kl.halt > 0 ? GA.abseits + 0.6 : q.kl.ph === 'seil' || q.kl.d <= 0 ? 2.4 : 0.5)) fail('gast-route', `Gast ${q.name} steht ${d.toFixed(1)} m neben dem Gipfelanstieg (Phase ${q.kl.ph})`, q); }
      if (q.seil && !(tour && q.gf === tour.id && (tour.st === 'oben' || tour.s === 2))) fail('gast-seil', `Gast ${q.name} hängt am Seil, aber niemand führt (Führung: ${tour ? tour.st : 'keine'})`, q);
    }
    if (tour) { if (tourSeit.id !== tour.id) { tourSeit.id = tour.id; tourSeit.t = S.t; } else if (S.t - tourSeit.t > gang + ZG.lost + ZG.rescue + 1200) fail('tour-endlos', `Die Führung ${tour.st} läuft seit ${(S.t - tourSeit.t).toFixed(0)} s`, tour); } else tourSeit.id = 0;
    const f = S.schafe.guide ? Sim.getA(S.schafe.guide) : null;
    if (f && f.duty && f.duty.k === 'fuehrer' && !tour && !Terrain.inPlay(f.x, f.z) && !(S.schafe.trieb && S.schafe.trieb.crew.includes(f.id))) { if (!tourSeit.leer) tourSeit.leer = S.t; else if (S.t - tourSeit.leer > 240) fail('fuehrer-berg', `Der Bergführer ${f.name} ist seit ${(S.t - tourSeit.leer).toFixed(0)} s ohne Führung jenseits der Spielfläche („${f.status}“)`); } else tourSeit.leer = 0;
  }
  // Gäste
  for (const q of S.guests || []) {
    if (!GUEST_STATES.includes(q.state)) fail('gast-zustand', `Gast im unbekannten Zustand „${q.state}“`, q);
    if (!fin(q.x) || !fin(q.z) || !fin(q.mood) || !fin(q.paid)) fail('gast-nan', 'Gast mit ungültigen Zahlen', q);
    if (q.inn && !ids.has(q.inn) && q.state !== 'away') fail('gast-haus', `Gast ${q.name} hängt an einem Gasthaus, das es nicht mehr gibt (Zustand ${q.state})`, q);
    if (q.bed && !ids.has(q.bed) && q.state !== 'away') fail('gast-bett', `Gast ${q.name} hat ein Bett in einem Haus, das es nicht mehr gibt`, q);
    if (!seen.has(q.id)) seen.set(q.id, S.t); else if (S.t - seen.get(q.id) > 3 * 900) fail('gast-ewig', `Gast ${q.name} ist seit über drei Tagen auf der Alm (Zustand ${q.state}, „${q.status}“)`, q);
  }
  if (S.inn && (!fin(S.inn.rep) || S.inn.rep < 0 || S.inn.rep > 100)) fail('ruf', `Ruf der Alm ungültig: ${S.inn.rep}`);
  // Gaudi: Leute aus dem Tal, Fest, Kater, Schlendrian
  const GS = S.gaudi;
  if (GS) {
    for (const l of GS.leut) {
      if (!fin(l.x) || !fin(l.z) || !fin(l.hd)) fail('gaudi-leut-nan', 'Musikant/Festgast mit ungültigen Zahlen', l);
      if (!['wart', 'kommt', 'da', 'geht'].includes(l.st)) fail('gaudi-leut-zustand', `Musikant/Festgast im unbekannten Zustand „${l.st}“`, l);
      if (!seen.has('gl' + l.id)) seen.set('gl' + l.id, S.t); else if (S.t - seen.get('gl' + l.id) > 900) fail('gaudi-leut-ewig', `${l.k === 'musi' ? 'Musikant' : 'Festgast'} ${l.name} ist seit über 900 s unterwegs (Zustand ${l.st}, „${l.status}“)`, l);
    }
    for (const k in GS.kater) if (!fin(GS.kater[k]) || GS.kater[k] < 0 || GS.kater[k] > 1) fail('gaudi-kater', `Kater außerhalb 0…1: ${GS.kater[k]}`);
    if (!fin(GS.gewohnt) || !fin(GS.schlendrian) || GS.schlendrian < 0 || GS.schlendrian > 1) fail('gaudi-schlendrian', `Schlendrian/Gewöhnung ungültig: ${GS.schlendrian} / ${GS.gewohnt}`);
    const f = GS.fest;
    if (f) { if (!ids.has(f.b)) fail('gaudi-fest-ort', `Fest (${f.art}, ${f.phase}) an einem Ort, den es nicht mehr gibt`); const k = 'gf' + f.id + f.phase; if (!seen.has(k)) seen.set(k, S.t); else if (S.t - seen.get(k) > 900) fail('gaudi-fest-haengt:' + f.phase, `Das Fest (${f.art}) hängt seit über 900 s in der Phase „${f.phase}“`, f); }
    for (const a of S.agents) if (a.duty && a.duty.k === 'fest' && a.duty.r !== 'hocker' && !f) fail('gaudi-auftrag-ohne-fest', `${a.name} hat einen Festauftrag (${a.duty.r}), aber es läuft kein Fest`);
    if (!f && !GS.plan && GS.leut.some(l => l.k === 'gast' && l.st !== 'geht')) fail('gaudi-gast-ohne-fest', 'Festgäste aus dem Tal stehen herum, obwohl kein Fest läuft');
  }
  // Feinde
  for (const f of S.foes || []) {
    if (!fin(f.x) || !fin(f.z) || !fin(f.hp)) fail('feind-nan', `Feind ${f.kind} mit ungültigen Zahlen`, f);
    if (!seen.has(f.id)) seen.set(f.id, S.t); else if (S.t - seen.get(f.id) > 1500) fail('feind-ewig:' + f.kind, `Ein ${f.kind} ist seit ${(S.t - seen.get(f.id)).toFixed(0)} s auf der Alm (Zustand ${f.state})`, f);
  }
  // Kadaver, Wild, Adler
  for (const c of S.corpses || []) { if (!fin(c.x) || !fin(c.z) || !fin(c.age)) fail('kadaver-nan', 'Kadaver mit ungültigen Zahlen', c); if (c.by && !agentIds.has(c.by)) note('kadaver-traeger-weg', 'Kadaver merkt sich einen Träger, den es nicht mehr gibt (wird im nächsten Takt gelöst)'); }
  for (const w of S.game || []) if (!fin(w.x) || !fin(w.z)) fail('wild-nan', 'Wild mit ungültigen Zahlen', w);
  if ((S.game || []).length > 40) fail('wild-unbegrenzt', `Zu viel Wild: ${S.game.length}`);
  if (S.eagle && (!fin(S.eagle.x) || !fin(S.eagle.z))) fail('adler-nan', 'Adler mit ungültigen Zahlen', S.eagle);
  if (S.eagle) { if (!seen.has('adler')) seen.set('adler', S.t); else if (S.t - seen.get('adler') > 400) fail('adler-ewig', 'Der Adler kreist seit über 400 s', S.eagle); } else seen.delete('adler');
  // Meldungsfluten: derselbe Text (Zahlen ausgeblendet) öfter als achtmal an einem Spieltag
  while (toasts.length && toasts[0][0] < S.t - 720) toasts.shift();
  const cnt = {};
  for (const t of toasts) { const k = t[1].replace(/\d+/g, '#'); cnt[k] = (cnt[k] || 0) + 1; }
  for (const k in cnt) if (cnt[k] > 8) fail('meldungsflut:' + k.slice(0, 40), `Die Meldung kam ${cnt[k]}-mal binnen eines Spieltags: „${k}“`);
}
function saveLoad() {
  const bad = []; badJSON(S, 'S', bad);
  if (bad.length) fail('spielstand-nan', 'Im Spielstand stehen ungültige Zahlen: ' + bad.join('; '));
  const json = Sim.serialize();
  try { Sim.load(json); } catch (e) { fail('laden', 'Der eigene Spielstand lässt sich nicht laden: ' + e.message); }
  S = Sim.S; relink();
  const again = Sim.serialize();
  if (again.length !== json.length) note('laden-veraendert', `Speichern → Laden → Speichern ändert die Größe des Spielstands (${json.length} → ${again.length} Zeichen)`);
}

// --------------------------------- Lauf ------------------------------------
const days = YEARS * yearLen;
let lastDay = S.day, acc = 0, steps = 0;
const t0 = Date.now();
while (S.day <= days) {
  try { Sim.update(DT); } catch (e) { fail('absturz', 'Sim.update wirft: ' + e.message, e.stack); if (ALL) break; }
  steps++; acc += DT;
  // zweite Stichprobe mitten in der Sekunde: Wer genau im Sekundentakt wartet (wait(1) im Gleichschritt mit der Prüfung), hat zum
  // Prüfzeitpunkt immer gerade einen leeren Plan, ohne planlos zu sein – planlos ist nur, wer zu beiden Zeitpunkten nichts vorhat
  if (!mid && acc >= 0.45) { mid = true; busyMid.clear(); for (const a of S.agents) if (a.plan.length) busyMid.add(a.id); }
  if (acc >= 1) {
    acc = 0; mid = false;
    try { player(); schmuggler(); if (FORCE) forced(); } catch (e) { fail('absturz-spieler', 'Spieleraktion wirft: ' + e.message, e.stack); }
    check();
  }
  if (S.day !== lastDay) {
    lastDay = S.day;
    if (!QUIET) console.log(`${stamp().padEnd(44)} Leute ${String(S.agents.length).padStart(2)} · Kühe ${S.cows.length}${S.jahr && S.jahr.tal.length ? '+' + S.jahr.tal.length + ' im Tal' : ''} · Hühner ${(S.hens || []).length} · Gäste ${(S.guests || []).length} · Zufr. ${S.sat.toFixed(0)} · Taler ${Math.floor(S.res.taler)} · Bretter ${Math.floor(S.res.bretter)} · Essen ${Math.floor(S.res.proviant)}`);
    if (S.day - lastSave >= 3) { lastSave = S.day; saveLoad(); }
    rebuild();
    if (S.agents.length === 0) { note('alm-leer', 'Niemand lebt mehr auf der Alm – der Lauf endet vorzeitig'); break; }
  }
}
saveLoad();
console.log(`\nFertig: ${S.day - 1} Spieltage, ${steps} Schritte in ${((Date.now() - t0) / 1000).toFixed(1)} s, ${rebuilt} Gebäude wieder aufgebaut. Statistik: ` +
  ['produced.bretter', 'produced.milch', 'produced.bergkaese', 'produced.ei', 'cooked', 'hunted', 'hunted.wolf', 'caught.forelle', 'guests.served', 'guests.dishes', 'produced.molke', 'fed.molke', 'sau.geschlachtet', 'produced.speck', 'sold.speck', 'sau.ferkel', 'sau.wolf', 'sau.verendet', 'sau.funken', 'kampf.ueberfaelle', 'kampf.wolf', 'kadaver.verscharrt', 'kadaver.graeber', 'ev.fire', 'hof.wolfHens', ' ', 'gaudi.feste', 'gaudi.gelungen', 'gaudi.abgebrochen', 'gaudi.abende', 'gaudi.kater', 'produced.schnaps', 'earned.fest', 'gaudi.frischler', ' ', 'produced.wolle', 'produced.loden', 'schafe.trieb', 'schafe.lost', 'schafe.gefuehrt', ' ', 'berg.wetterstuerze', 'berg.stuerze', 'berg.gerettet', 'berg.tote', 'berg.vieh', 'berg.gesichert', 'berg.gipfel', 'berg.kreuz', 'berg.abgewiesen', 'berg.zeugVerloren', 'earned.leihzeug', 'burned.bretter', 'bruchholz'].map(k => `${k}=${Sim.stat(k)}`).join(' '));
if (STATUS) { console.log('\nHäufigste Meldungen im ganzen Lauf:'); for (const [k, v] of [...toastN].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log('  ' + String(v).padStart(5) + '  ' + k.slice(0, 150)); }
if (STATUS) { console.log('\nZeit je Status (Bewohner-Sekunden):'); for (const [k, v] of [...statusT].sort((a, b) => b[1] - a[1]).slice(0, 90)) console.log('  ' + String(v).padStart(7) + '  ' + k); }
if (notes.size) { console.log('\nAuffälligkeiten (kein Abbruch):'); for (const [k, e] of notes) console.log(`  [${k}] ×${e.n} – zuerst ${e.first}`); }
if (Terrain.floors.length) {   // Bergalm: die Erschließung muss von unten bis oben gelungen sein
  console.log('Erschließung (höchster Stand): ' + Object.keys(ERSCH.max).map(k => `${k}=${ERSCH.max[k]}/3`).join(' ') + ` · Gebäude am Hochleger: ${S.buildings.filter(b => Terrain.region(b.x, b.z) === 'hoch').map(b => b.type).join(', ') || '–'}`);
  for (const k of ['hochleger', 'joch', 'gipfel']) if (!(ERSCH.max[k] >= 3)) fail('erschliessung', `Stockwerk „${k}“ wurde nicht vollständig erschlossen (Stand ${ERSCH.max[k] || 0}/3)`);
}
if (Terrain.floors.length) { const st = Sim.saum.stand(); console.log(`Saumzug: ${Sim.stat('saum.gaenge')} Gänge, ${Sim.stat('saum.getragen')} Stück getragen, ${Sim.stat('saum.bestellt')} Lieferungen · Lager oben ${JSON.stringify(st.lager)}, Soll ${JSON.stringify(st.soll)}, offen ${st.offen.length} · Weg mit Last ${st.weg.voll} s (frei ${st.weg.frei} s)`);
  if (!(Sim.stat('saum.gaenge') > 0)) fail('saum-nie', 'Im ganzen Lauf wurde keine Last über den Steig getragen'); }
// Gipfel (alle Landschaften): Der Berg-Spieler muss den Klettersteig gebaut, Bergzeug gekauft und das Kreuz geweiht haben – und am Ende ist kein Bergzeug verschollen
{ const B = Sim.berg, z = B.zeug(); console.log(`Gipfel: Kreuz ${B.kreuz().stage}, Klettersteig ${B.offen('gipfel') ? 'gangbar' : 'gesperrt (' + B.sperre().name + ')'}, Bergzeug ${z.gesamt} (${z.unterwegs} unterwegs), verloren ${Sim.stat('berg.zeugVerloren')}`);
  if (YEARS >= 2 && !(Sim.stat('berg.kreuz') >= 1)) fail('gipfelkreuz', `Das Gipfelkreuz wurde nicht geweiht (Stand: ${B.kreuz().stage}, Klettersteig ${B.offen('gipfel') ? 'gangbar' : 'gesperrt'}, Bergzeug ${z.gesamt})`); }
// Stein: Der Spieler muss einen Steinbruch gebaut, Stein gebrochen und am Ring gemauert haben; gemauerte Stücke bleiben Palisade/Tor
if (Sim.stein) {
  const bars = S.buildings.filter(b => b.type === 'palisade' || b.type === 'tor'), q = S.buildings.find(b => b.type === 'steinbruch');
  console.log(`Stein: Bruch ${q ? Sim.stein.yieldOf(q).name + ' (' + Math.round(Sim.stein.yieldOf(q).q * 100) + ' %)' : 'fehlt'}, gebrochen ${Sim.stat('produced.stein')}, gekauft ${STEIN.gekauft}, Vorrat ${Math.floor(S.res.stein)} · Mauer ${bars.filter(Sim.stein.stone).length}/${bars.length} aus Stein (insgesamt ${Sim.stat('stein.gemauert')} Stück gemauert, Ring ${STEIN.ring})`);
  if (!(Sim.stat('produced.stein') > 0)) fail('stein-bruch', 'Im ganzen Lauf wurde kein Stein gebrochen');
  if (STEIN.ring && !(Sim.stat('stein.gemauert') > 0)) fail('stein-mauer', 'Am Ring wurde kein einziges Stück gemauert');
  for (const b of bars) if ((b.lvl || 0) > 1 || (b.up !== undefined && !(b.up > 0 && b.up < 300))) fail('stein-stufe', `Wandstück ${b.id}: Stufe ${b.lvl}, Umbau ${b.up}`);
}
if (found.size) { console.log('\nVerstöße:'); for (const [k, e] of found) console.log(`  [${k}] ×${e.n} – zuerst ${e.first}`); process.exit(1); }
console.log('\nKeine Verstöße gegen die Invarianten.');
