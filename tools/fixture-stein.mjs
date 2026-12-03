// Erzeugt den Alt-Stand tools/test/fixtures/stand-vor-stein.json: ein echtes Endlosspiel vom Stand VOR der Ware „Stein“ (Issue #3).
// Die Datei ist eingecheckt und wird von tools/test/stein.test.mjs geladen – sie belegt, dass alte Stände mit Steinbrücke, gemauertem
// Wachturm, Palisadenring, voller Gebäudegrenze, laufendem Ausbau, Schäden, Händler und Überfall nach der Einführung von Stein
// unverändert weiterlaufen.
//
// WICHTIG: Dieses Skript wurde auf dem Commit unmittelbar vor dem Stein-Modul ausgeführt (Branch ausbau, 6cb20d9). Wer es heute
// noch einmal laufen lässt, bekommt einen Stand, der die Ware schon kennt – als Alt-Stand taugt nur die eingecheckte Datei.
// Aufruf (nur zur Nachvollziehbarkeit):  node tools/fixture-stein.mjs [zieldatei]
import { writeFileSync } from 'node:fs';
import { boot, ALM } from './test/harness.mjs';

const ziel = process.argv[2] || new URL('./test/fixtures/stand-vor-stein.json', import.meta.url);
// Heimalm: sieben Hauptgebäude aus der Startaufstellung (zwei Wohnhütten, Holzfäller, Stall, Sennerei, Käsekeller, Sudhütte)
const g = boot(Object.assign({}, ALM, { mode: 'endless', seasons: true, res: { taler: 900, bretter: 400, proviant: 600, munition: 20 } }), 7);
const { Sim, BUILDINGS, BALANCE } = g, S = g.S(), fail = t => { throw new Error(t); };
const heim = () => Sim.almen.list().find(a => a.home);

// das achte Hauptgebäude: ein Wachturm – regulär gebaut (bezahlt, mit Bauzeit), danach bis zum gemauerten Turm ausgebaut
const tp = (() => { for (let r = 16; r < 50; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.round(-8 + Math.cos(a) * r), z = Math.round(-3 + Math.sin(a) * r); const v = Sim.canPlace('wachturm', x, z, 0); if (v.ok && !v.trees) return [x, z]; } fail('kein Platz für den Turm'); })();
const turm = Sim.place('wachturm', tp[0], tp[1], 0) || fail('Turm nicht gebaut');
g.run(300, () => turm.prog >= 1);
for (let l = 0; l < 2; l++) { Sim.upgrade(turm.id) || fail('Turm-Ausbau ' + l); g.run(60, () => !turm.up); }
if (turm.lvl !== 2) fail('Turm nicht gemauert');
if (heim().main !== BALANCE.alm.main || !heim().full) fail('Heimalm nicht voll: ' + heim().main);
if (Sim.canPlace('waffenkammer', 0, 20, 0).ok) fail('volle Alm nimmt noch ein Hauptgebäude');

// Steinbrücke über den Bergbach
const bp = (() => { for (let z = -30; z < 40; z += 2) for (let dx = -3; dx <= 3; dx++) for (const rot of [0, 1]) { const x = Math.round(g.Terrain.streamX(z)) + dx; const v = Sim.canPlace('bruecke', x, z, rot); if (v.ok && !v.trees) return [x, z, rot]; } fail('kein Platz für die Brücke'); })();
const br = Sim.place('bruecke', bp[0], bp[1], bp[2]) || fail('Brücke nicht gebaut');
g.run(300, () => br.prog >= 1);
Sim.upgrade(br.id) || fail('Steinbrücke'); g.run(60, () => !br.up);
if (br.lvl !== 1) fail('Brücke nicht aus Stein');

// Palisadenring ums Almhaus mit Tor nach Süden (zum Saumpfad)
const x0 = -21, x1 = 5, z0 = -15, z1 = 9, opt = { free: true, instant: true };
let n = 0, blocked = 0;
for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) { const r = Sim.kampf.buildLine('palisade', ax, az, bx, bz, opt); n += r.placed.length; blocked += r.blocked; }
const mitte = S.buildings.filter(b => b.type === 'palisade' && Math.abs(b.z - Sim.X.snap(z1)) < 0.1).sort((a, b) => Math.abs(a.x + 3) - Math.abs(b.x + 3))[0];
Sim.demolish(mitte.id);
Sim.place('tor', mitte.x, mitte.z, 0, opt) || fail('Tor nicht gesetzt');
g.run(2);
if (Sim.kampf.enclosed().n) fail('Ring schneidet etwas ab');

// einiges an Spielzeit, damit der Stand nach Betrieb aussieht (Vorräte, Wege, Statistik)
S.clock = 7; g.run(420);

// laufender Ausbau, Schäden (auch Steinbrücke, gemauerter Turm, ein Wandstück, das Tor), wartender Händler, laufender Überfall
S.clock = 9.5; Sim.spawnTrader(); g.run(200, () => S.trader && S.trader.state === 'waiting');
if (!S.trader || S.trader.state !== 'waiting') fail('Händler wartet nicht');
const haus = S.buildings.find(b => b.type === 'wohnhuette' && !b.lvl);
Sim.upgrade(haus.id) || fail('Ausbau der Wohnhütte'); g.run(1);
const wand = S.buildings.filter(b => b.type === 'palisade')[5], tor = S.buildings.find(b => b.type === 'tor');
Sim.damage(br.id, 2.2, 'flood');             // Steinbrücke nimmt nur 20 % → hp 0,56
Sim.damage(turm.id, 0.6, 'soeldner');        // gemauerter Turm nimmt die Hälfte → hp 0,7
Sim.damage(wand.id, 0.55, 'soeldner'); Sim.damage(tor.id, 0.3, 'soeldner');
Sim.damage(S.buildings.find(b => b.type === 'sudhuette').id, 0.6, 'fire');
const foes = Sim.kampf.spawn('soeldner', 3, { from: 'pfad', quiet: true });
if (foes.length !== 3) fail('kein Überfall');
g.run(4);

const hp = b => +Sim.hpOf(b).toFixed(2);
if (!haus.up) fail('Ausbau läuft nicht mehr');
if (!(hp(br) < 1 && hp(turm) < 1 && hp(wand) < 1 && hp(tor) < 1)) fail('Schäden fehlen');
if (S.trader.state !== 'waiting' || !S.foes.length) fail('Händler oder Überfall weg');
if ('stein' in S.res) fail('dieser Stand kennt die Ware Stein schon – er taugt nicht als Alt-Stand (Skript auf dem Commit vor dem Stein-Modul ausführen)');
const alm = S.buildings.find(b => b.type === 'almhaus');
writeFileSync(ziel, JSON.stringify({ v: S.v, at: 0, sim: JSON.parse(Sim.serialize()), cam: { x: alm.x, z: alm.z, dist: 70, az: 0.35 } }));
console.log(`geschrieben: ${ziel.pathname || ziel}`);
console.log(`Tag ${S.day}, ${S.clock.toFixed(1)} Uhr · ${S.buildings.length} Gebäude (${n} Wandstücke gesetzt, ${blocked} blockiert) · Heimalm ${heim().main}/${heim().mainMax}`);
console.log(`Brücke Stufe ${br.lvl} hp ${hp(br)} · Turm Stufe ${turm.lvl} hp ${hp(turm)} · Wand hp ${hp(wand)} · Tor hp ${hp(tor)} · Ausbau ${haus.type} noch ${haus.up.toFixed(1)} s`);
console.log(`Händler ${S.trader.state} · ${S.foes.length} Feinde (${S.foes.map(f => f.kind + ':' + f.state).join(', ')}) · Waren: ${Object.keys(S.res).join(', ')}`);
g.restoreRandom();
