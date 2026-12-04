// Erzeugt den Alt-Stand tools/test/fixtures/stand-vor-saumzug.json: ein echtes Bergalm-Endlosspiel vom Stand VOR dem Warentransport
// über die Geländestufe (Saumzug, 2n_saumzug.js). Der Hochleger ist auf dem regulären Weg erschlossen (Holzknechte schlagen die Schneise,
// ein Bautrupp setzt die Stufen) und besiedelt (Almhütte, Wohnhütte); oben laufen eine Baustelle (Schäferei), ein Ausbau (Almhütte), ein
// Einbau (Sennerei in der Almhütte) und eine Sicherung am Steig (Stangen am Gletschervorfeld); ein Haus oben ist beschädigt.
// Die Datei ist eingecheckt und wird von tools/test/saumzug.test.mjs geladen – sie belegt, dass alte Bergalm-Stände nach der Einführung
// des Saumzugs weiterlaufen: Laufende Baustellen oben werden fertig, das Lager oben bekommt einen Anfangsbestand, nichts hängt.
//
// WICHTIG: Dieses Skript wurde auf dem Commit unmittelbar vor dem Saumzug ausgeführt (Branch ausbau, a1ae055). Wer es heute noch einmal
// laufen lässt, bekommt einen Stand, der S.saum schon kennt – als Alt-Stand taugt nur die eingecheckte Datei.
// Aufruf (nur zur Nachvollziehbarkeit):  node tools/fixture-saumzug.mjs [zieldatei]
import { writeFileSync } from 'node:fs';
import { boot, ALM } from './test/harness.mjs';

const ziel = process.argv[2] || new URL('./test/fixtures/stand-vor-saumzug.json', import.meta.url);
const g = boot(Object.assign({}, JSON.parse(JSON.stringify(ALM)), { mode: 'endless', seasons: true, map: { size: 'gross', land: 'bergalm' }, knechte: 4,
  res: { taler: 900, bretter: 300, proviant: 900, eisen: 30, bergzeug: 4 } }), 11);
const { Sim, Terrain, BALANCE } = g, S = g.S(), B = Sim.berg, fail = t => { throw new Error(t); };
Sim.events.random(false); S.berg.wsGap = 1e9;   // der Lauf soll ohne Zufallskatastrophen bis zum gewünschten Stand kommen
const ersch = id => B.erschlossen().find(e => e.id === id);
const tags = (max, until) => { for (let d = 0; d < max; d++) { if (g.run(BALANCE.dayLength, until) >= 0) return true; } return false; };
const bau = (typ, cx, cz) => { for (let r = 0; r < 40; r += 2) for (let a = 0; a < 6.28; a += 0.4) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); const v = Sim.canPlace(typ, x, z, 0); if (v.ok && !v.trees) return Sim.place(typ, x, z, 0) || fail('place ' + typ); } fail('kein Platz für ' + typ); };

// mehr Leute: zwei weitere Wohnhütten unten (Zuzug aus dem Tal)
for (const [x, z] of [[-30, 8], [20, -34]]) g.put('wohnhuette', x, z);
// Schneise: eine Holzfällerhütte unter dem Bannwald, drei Holzknechte, Arbeitsgebiet „bleibt Wiese“ erst unten, dann auf der Stufe
const cut = g.put('holzfaeller', -12, -44); Sim.setStaff(cut.id, 3);
let area = '';
const schlagen = () => {
  const want = B.segments().find(s => s.id === 'bannwald').sicher < 1 - BALANCE.berg.schneise ? [-12, -76] : [-12, -100];
  if (area !== want.join()) { const r = Sim.wald.setArea(cut.id, want[0], want[1]); if (r.ok) { Sim.wald.setKeep(cut.id, true); area = want.join(); } }
  return ersch('hochleger').stufe >= 1;
};
if (!tags(14, schlagen)) fail('Schneise nicht geschlagen');
console.log(`Schneise geschlagen an Tag ${S.day}`);
// Stufen und Leitern: regulär bezahlt, ein Bautrupp steigt auf
const r = B.secure('stufe', 'stufen'); if (!r.ok) fail('Stufen: ' + r.why);
if (!tags(6, () => ersch('hochleger').stufe >= 2)) fail('Stufen nicht gebaut');
console.log(`Stufen stehen an Tag ${S.day}`);
// zweite Alm am Hochleger: Almhütte, dann Wohnhütte
const sp = Terrain.spots.hoch[0];
const hut = bau('almhuette', sp[0], sp[1]);
if (!tags(3, () => ersch('hochleger').stufe >= 3)) fail('Hochleger nicht besiedelt');
const wohn = bau('wohnhuette', hut.x + 14, hut.z + 10);
if (!tags(3, () => wohn.prog >= 1)) fail('Wohnhütte oben nicht fertig');
g.run(300);
console.log(`Hochleger besiedelt an Tag ${S.day}`);

// laufende Vorhaben oben: Baustelle, Ausbau, Einbau, Sicherung am Steig; dazu ein Schaden
S.clock = 9;
const fold = bau('schaeferei', hut.x - 16, hut.z + 12);
const stall = bau('unterstand', hut.x + 4, hut.z - 18);
Sim.upgrade(hut.id) || fail('Ausbau der Almhütte');
const senn = Sim.addAnnex(hut.id, 'sennerei') || fail('Einbau: ' + Sim.annexBlock(hut.id, 'sennerei'));
const s2 = B.secure('vorfeld', 'stangen'); if (!s2.ok) fail('Stangen: ' + s2.why);
Sim.damage(wohn.id, 0.4, 'storm');
g.run(3);

if (!(fold.prog > 0 && fold.prog < 1)) fail('Schäferei ist keine laufende Baustelle: ' + fold.prog);
if (!(stall.prog < 1) || !hut.up || !(senn.prog < 1)) fail('Ausbau/Einbau/Unterstand laufen nicht');
if (!S.berg.seg.vorfeld.job) fail('Sicherung läuft nicht');
if (!S.berg.hl) fail('Hochleger nicht als erschlossen gemerkt');
if (S.saum !== undefined || S.buildings.some(b => b.mat)) fail('dieser Stand kennt den Saumzug schon – er taugt nicht als Alt-Stand (Skript auf dem Commit vor dem Saumzug ausführen)');
writeFileSync(ziel, JSON.stringify({ v: S.v, at: 0, sim: JSON.parse(Sim.serialize()), cam: { x: hut.x, z: hut.z, dist: 90, az: 0.35 } }));
console.log(`geschrieben: ${ziel.pathname || ziel}`);
console.log(`Tag ${S.day}, ${S.clock.toFixed(1)} Uhr (${S.season}) · ${S.buildings.length} Gebäude, ${S.agents.length} Bewohner · oben: ${S.buildings.filter(b => Terrain.region(b.x, b.z) === 'hoch').map(b => b.type + (b.prog < 1 ? ' (' + Math.round(b.prog * 100) + ' %)' : '') + (b.up ? ' (Ausbau)' : '')).join(', ')}`);
console.log(`Bretter ${S.res.bretter}, Eisen ${S.res.eisen} · Sicherung Vorfeld: ${JSON.stringify(S.berg.seg.vorfeld.job)} · Wohnhütte oben hp ${Sim.hpOf(wohn).toFixed(2)}`);
g.restoreRandom();
