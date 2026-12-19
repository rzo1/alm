// Betten und Kassen mehrerer Berggasthäuser im Dauerlauf (ohne Grafik): spielt ein Endlosspiel mit vielen Gebäuden, drei Gasthäusern
// (einfach · Großes Berggasthaus mit eingebautem Matratzenlager · Berghotel), einem freistehenden Matratzenlager, Festen und Schmuggel
// über mehrere Tage und prüft jede Spielsekunde:
//   – kein Haus hat mehr Betten vergeben, als es hat
//   – Summe der Hauskassen + „Feste und Sonstiges“ = Kasse der Alm (heute und gestern)
//   – abgewiesen („kein Bett frei“) wird nur, wenn auf der ganzen Alm kein Bett mehr frei ist
//   – die Alm zeigt nie mehr belegte Betten als vorhanden (Betten in geschlossenen Häusern stehen unter rest), frei = Betten der offenen Häuser
//   – Mehrnachtgäste frühstücken im Haus mit ihrem Bett, solange es dort einen Wirt gibt
// Am Ende stehen die Zahlen fürs Balancing (vergebene Betten, Abgewiesene, Nächte, Einnahmen, Ruf) – zum Vergleich zweier Stände:
//
//   node tools/balance-betten.mjs [--seed=1] [--tage=12] [--karte=gross] [--land=alm|bergalm] [--andrang=0] [--src=<anderes src-Verzeichnis>] [--json]
//     --andrang=n   zusätzlich steigen jeden Nachmittag n Dreiergruppen herauf, die über Nacht bleiben wollen (Betten werden knapp)
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k, d) => { const a = process.argv.find(q => q.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SEED = +arg('seed', 1), DAYS = +arg('tage', 12), KARTE = arg('karte', 'gross'), LAND = arg('land', 'alm'), JSON_OUT = process.argv.includes('--json'), ANDRANG = +arg('andrang', 0);
const DIR = resolve(arg('src', fileURLToPath(new URL('../src/', import.meta.url))));
const src = readdirSync(DIR).filter(f => /^[0-2][0-9a-z]_.*\.js$/.test(f)).sort().map(f => readFileSync(resolve(DIR, f), 'utf8')).join('\n');
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
Math.random = seeded(SEED);
const { Sim, Bus, Terrain, MISSIONS, BUILDINGS, BALANCE } = new Function('window', 'navigator', src + '\nGuard.strict = true;\nreturn {Sim,Bus,Terrain,MISSIONS,BUILDINGS,BALANCE};')({}, { maxTouchPoints: 0 });

// -------------------------------- Aufbau -----------------------------------
const E = MISSIONS.endlos, VORRAT = { taler: 500, bretter: 300, proviant: 900, kaese: 200, sirup: 200, milch: 60, schnaps: 40, kaffee: 60 };
Sim.newGame(Object.assign({}, E, { season: 'sommer', map: { size: KARTE, land: LAND },
  start: Object.assign({}, E.start, { res: Object.assign({}, E.start.res, VORRAT), knechte: 14,
    buildings: E.start.buildings.concat([[9, -19], [-22, -22], [-34, 40], [30, -30]].map(([x, z]) => ({ type: 'wohnhuette', x, z, rot: 0 }))) }) }));
let S = Sim.S;
if (Terrain.map.land !== LAND || Terrain.map.size !== KARTE) throw new Error(`Karte ${KARTE}/${LAND} gibt es nicht (ist: ${Terrain.map.size}/${Terrain.map.land})`);
const have = t => !!BUILDINGS[t] && !BUILDINGS[t].future;
function put(type, cx, cz) {
  for (const opt of [undefined, { ignoreAlm: true }]) for (let r = 0; r < 70; r += 2) for (let a = 0; a < 6.28; a += 0.3) {
    const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r);
    if (Sim.canPlace(type, x, z, 0, opt).ok) return Sim.place(type, x, z, 0, { free: true, instant: true });
  }
  throw new Error('kein Platz für ' + type);
}
for (const b of S.buildings) if (b.type === 'wohnhuette') b.lvl = 1;
for (const [t, x, z] of [['holzfaeller', -40, -6], ['weide', 30, -24], ['stall', 28, -8], ['sennerei', 13, 1], ['kaesekeller', 2, -30], ['sudhuette', 17, 20], ['fischer', 30, 8], ['jagdhuette', -38, 22],
  ['huehnerstall', 4, 12], ['feuerstelle', -14, 10], ['wachturm', 14, -34], ['tanzboden', -24, 2], ['kueche', 22, 34], ['brennerei', 22, 30], ['raeucherkammer', 36, 20], ['webstube', 24, 44],
  ['saustall', 44, 14], ['wetterhahn', 0, -12], ['schaeferei', -16, 60], ['unterstand', 2, 66], ['speicher', -24, 12], ['heuschober', 40, -6], ['weide', 48, -30], ['stall', 44, -14], ['waffenkammer', -4, -22]]) if (have(t)) put(t, x, z);
// Gasthäuser in Baureihenfolge A, B, C – dazu ein freistehendes Matratzenlager und eines unterm Dach von B
const A = put('wirtshaus', -6, 26), B = put('wirtshaus', 16, 44), C = put('wirtshaus', -30, 52), LAGER = put('lager_gaeste', -20, 34);
B.lvl = 1; C.lvl = 2;
const EINBAU = Sim.addAnnex(B.id, 'lager_gaeste'); if (!EINBAU) throw new Error('Matratzenlager lässt sich nicht ins Gasthaus einbauen');
const INNS = [A.id, B.id, C.id], NAME = { [A.id]: 'A', [B.id]: 'B+', [C.id]: 'C++', [LAGER.id]: 'Lager', [EINBAU.id]: 'Lager in B' };
if (Sim.schmuggel) { Sim.schmuggel.enable(true, { quiet: true }); Sim.schmuggel.setHouse('kaffee', true); }

// ------------------------------- Protokoll ---------------------------------
const Z = { betten: 0, eigen: 0, lagerEigen: 0, fremd: 0, lagerFrei: 0, abgewiesen: 0, abgewiesenTrotzBett: 0, folgenaechte: 0, fruehstueckFremd: 0, max: {}, verstoss: [] };
const G = Sim.gaeste, NEU = typeof G.sonstiges === 'function', bedOf = g => S.buildings.find(b => b.id === g.bed);
const fail = (k, msg) => { if (Z.verstoss.length < 20 && !Z.verstoss.some(v => v.startsWith(k))) Z.verstoss.push(`${k}: Tag ${S.day} ${S.clock.toFixed(1)} Uhr – ${msg}`); };
Bus.on('guest:paid', (g, n, what) => {
  if (what !== 'bett') return; Z.betten++;
  const b = bedOf(g); if (!b) return;
  if (b.id === g.inn) Z.eigen++; else if (b.host && b.host === g.inn) Z.lagerEigen++; else if (b.type === 'wirtshaus' || b.host) Z.fremd++; else Z.lagerFrei++;
});
Bus.on('guest:nobed', () => { Z.abgewiesen++; if (G.beds().free > 0) { Z.abgewiesenTrotzBett++; fail('abgewiesen', `abgewiesen, obwohl ${G.beds().free} Betten frei sind`); } });
// Mehrnachtgäste: Nach jedem Morgen wird geprüft, ob sie im Haus mit ihrem Bett frühstücken (solange es dort einen Wirt gibt)
const frueh = []; Bus.on('guest:morning', g => frueh.push(g));
let rest = 0;   // Kasse der Alm minus Hauskassen (und Sonstiges): auf dem alten Stand der unerklärte Rest, auf dem neuen muss er 0 sein
function check() {
  for (const g of frueh.splice(0)) {
    const b = bedOf(g); if (!b) continue; Z.folgenaechte++;
    const haus = b.type === 'wirtshaus' ? b : b.host ? S.buildings.find(q => q.id === b.host) : null;
    if (haus && G.open(haus) && g.inn !== haus.id) { Z.fruehstueckFremd++; fail('fruehstueck', `${g.name} hat sein Bett in ${NAME[haus.id] || haus.id}, frühstückt aber in ${NAME[g.inn] || g.inn}`); }
  }
  const alm = G.beds();
  if (NEU && alm.rest !== undefined && (alm.used - alm.rest > alm.cap || alm.free !== alm.cap - (alm.used - alm.rest))) fail('alm', `Alm zeigt ${alm.used - alm.rest} / ${alm.cap} (frei ${alm.free}, in geschlossenen Häusern ${alm.rest})`);
  for (const b of S.buildings) {
    if (!BUILDINGS[b.type].beds) continue;
    const used = S.guests.filter(g => g.bed === b.id).length, cap = Sim.prop(b, 'beds'), k = NAME[b.id] || b.type;
    Z.max[k] = Math.max(Z.max[k] || 0, used);
    if (used > cap) fail('ueberbelegt ' + k, `${used} Betten vergeben, das Haus hat ${cap}`);
  }
  for (const [k, q, y] of [['today', 'today', 'today'], ['last', 'yesterday', 'yesterday']]) {
    let sum = 0; for (const b of S.buildings) if (b.type === 'wirtshaus') sum += G.income(b)[q];
    const d = S.inn[k] - sum - (NEU ? G.sonstiges()[y] : 0);
    if (k === 'today') rest = Math.max(rest, d);
    if (NEU && d !== 0) fail('kasse ' + k, `Alm ${S.inn[k]} ≠ Häuser ${sum} + Sonstiges ${G.sonstiges()[y]}`);
  }
}

// --------------------------------- Lauf ------------------------------------
const DT = 0.05; let sec = 0, tag = S.day, fest = 0, geladen = 0, schub = 0;
const d0 = S.day;
while (S.day < d0 + DAYS) {
  Sim.update(DT);
  if (S.mode !== 'endless') { fail('ende', 'das Spiel ist zu Ende: ' + S.mode); break; }
  if ((sec += DT) >= 1) { sec = 0; check(); }
  if (S.day !== tag) {   // neuer Tag: Vorräte auffüllen, jeden zweiten Tag speichern und laden, jeden dritten ein Tanzabend
    tag = S.day;
    for (const k in VORRAT) if (S.res[k] !== undefined) S.res[k] = Math.max(S.res[k], VORRAT[k]);
    if (tag % 2 === 0) { Sim.load(Sim.serialize()); S = Sim.S; geladen++; }
  }
  if (ANDRANG && schub !== S.day && S.clock >= 14.5) { schub = S.day; for (let i = 0; i < ANDRANG; i++) G.spawn(3, { goal: 'einkehr' }); }
  if (Sim.gaudi && S.day % 3 === 0 && fest !== S.day && S.clock >= 18 && S.clock < 19 && !Sim.gaudi.fest()) { fest = S.day; Sim.gaudi.start('tanz', { gaeste: 6, schnaps: true }); }
}
const inn = id => S.buildings.find(b => b.id === id), out = {
  stand: NEU ? 'neu' : 'alt', andrang: ANDRANG, karte: `${Terrain.map.size}/${Terrain.map.land}`, seed: SEED, tage: S.day - d0, gebaeude: S.buildings.length, haeuser: INNS.filter(id => inn(id)).length, leute: S.agents.length,
  angekommen: Sim.stat('guests.arrived'), betten: Z.betten, abgewiesen: Z.abgewiesen, abgewiesenTrotzBett: Z.abgewiesenTrotzBett, folgenaechte: Z.folgenaechte, fruehstueckImFremdenHaus: Z.fruehstueckFremd, naechte: Sim.stat('guests.nights'),
  eigenesHaus: Z.eigen, lagerImEigenenHaus: Z.lagerEigen, freiesLager: Z.lagerFrei, fremdesHaus: Z.fremd,
  einnahmenGaeste: Sim.stat('earned.gaeste'), einnahmenFeste: Sim.stat('earned.fest'), kasseAlm: S.inn.total, ruf: +S.inn.rep.toFixed(1), groessteBelegung: Z.max, unerklaerterRest: rest, geladen, verstoesse: Z.verstoss,
};
if (JSON_OUT) console.log(JSON.stringify(out)); else console.log(out);
process.exit(Z.verstoss.length ? 1 : 0);
