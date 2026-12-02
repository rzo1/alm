// Headless-Test der Spiellogik: spielt die Produktionsketten ohne Grafik durch.
import { readFileSync, readdirSync } from 'node:fs';
const src = readdirSync(new URL('../src/', import.meta.url)).filter(f => /^[0-2][0-9a-z]_.*\.js$/.test(f)).sort().map(f => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');
const g = new Function('window', 'navigator', src + '\nGuard.strict = true;\nreturn {Sim,Bus,World,Terrain,MISSIONS,BUILDINGS,BALANCE};')({}, { maxTouchPoints: 0 });
const { Sim, Bus, World, Terrain, MISSIONS } = g;
Bus.on('toast', t => console.log('  TOAST', t));
Sim.newGame(MISSIONS.tutorial);
const S = Sim.S;
const run = (sec, until) => { for (let t = 0; t < sec; t += 1 / 30) { Sim.update(1 / 30); if (until && until()) return t; } return until ? -1 : sec; };
function findSpot(type, cx, cz) {
  for (let r = 0; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.3) {
    const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r);
    if (Sim.canPlace(type, x, z, 0).ok) return [x, z];
  }
  throw new Error('kein Platz für ' + type);
}
const build = (type, cx, cz) => { const p = findSpot(type, cx, cz); const b = Sim.place(type, p[0], p[1], 0); if (!b) throw new Error('place failed ' + type + JSON.stringify(S.res)); console.log('baue', type, p, 'res', JSON.stringify(S.res)); return b; };
let T = 0; const lap = (label, t) => { T += t; console.log(label.padEnd(34), 'dt', t.toFixed(0).padStart(4), 'T', T.toFixed(0), t < 0 ? '  <<<< TIMEOUT' : ''); if (t < 0) process.exitCode = 1; };
console.log('Bäume Spielfläche', World.playTreeCount, 'gesamt', World.trees.length, 'Felsen', World.rocks.length, 'Sträucher', World.bushes.length);
build('holzfaeller', -36, -6);
lap('6 Bretter', run(300, () => Sim.stat('produced.bretter') >= 6));
lap('8 Bretter Vorrat', run(300, () => S.res.bretter >= 8));
build('wohnhuette', 10, -16);
lap('Knecht eingezogen', run(300, () => Sim.stat('arrived') >= 1));
lap('16 Bretter', run(600, () => S.res.bretter >= 16));
build('weide', 28, -22); const stall = build('stall', 26, -6);
lap('Stall fertig', run(60, () => stall.prog >= 1));
for (let i = 0; i < 3; i++) console.log('Kuh', Sim.buyCow(stall.id));
lap('3 Milch', run(600, () => Sim.stat('produced.milch') >= 3));
lap('12 Bretter', run(600, () => S.res.bretter >= 12));
build('sennerei', 12, 2);
lap('2 Käse', run(600, () => Sim.stat('produced.kaese') >= 2));
lap('10 Bretter', run(600, () => S.res.bretter >= 10));
build('kaesekeller', 0, -22);
lap('1 Bergkäse', run(600, () => Sim.stat('produced.bergkaese') >= 1));
lap('8 Bretter', run(600, () => S.res.bretter >= 8));
build('sudhuette', 22, 20);
lap('1 Sirup', run(600, () => Sim.stat('produced.sirup') >= 1));
console.log('sat', S.sat.toFixed(1), 'needs', JSON.stringify(S.needs)); Sim.setRation(1); run(20); console.log('sat normal', S.sat.toFixed(1));
Sim.setWeather('brewing', 20, 'storm', 30); Sim.setShelter(stall.id, true);
lap('Kühe im Stall', run(120, () => Sim.cowsSheltered()));
lap('Gewitter vorbei', run(300, () => S.weather.type === 'clear'));
Sim.setShelter(stall.id, false); lap('Kühe grasen', run(120, () => Sim.cowsGrazing()));
// Feierabend am Feuer und der Wolf (wie im Tutorial: die Uhr wird gestellt, statt zu warten)
build('feuerstelle', -4, -18); run(8); S.clock = 20.7;
lap('Feierabend: Leute am Feuer', run(150, () => Sim.komfort.fireLit() && Sim.komfort.gathering() > 0));
S.clock = 19; Sim.komfort.ringAll(true); lap('Wetterglocke: Kühe im Stall', run(120, () => Sim.cowsSheltered()));
const wolf = Sim.kampf.spawn('wolf', 1, { x: stall.x + 20, z: stall.z - 16, quiet: true })[0], sepp = S.agents.find(a => a.base === 'sepp');
console.log('aufgeboten', Sim.kampf.muster(sepp.id), 'Waffe', Sim.kampf.weaponOf(sepp)); Sim.kampf.order([sepp.id], { attack: wolf.id });
lap('Wolf vertrieben', run(240, () => !S.foes.length));
Sim.kampf.dismiss('all'); Sim.komfort.ringAll(false); S.clock = 8; lap('Kühe grasen wieder', run(120, () => Sim.cowsGrazing()));
Sim.spawnTrader(); lap('Händler da', run(200, () => S.flags.traderArrived));
lap('10 Bergkäse + 5 Sirup', run(1500, () => { Sim.sell('bergkaese', 99); Sim.sell('sirup', 99); return Sim.stat('sold.bergkaese') >= 10 && Sim.stat('sold.sirup') >= 5; }));
console.log('res', JSON.stringify(S.res), 'pop', S.agents.length, 'Tag', S.day, 'Uhr', S.clock.toFixed(1));
console.log('agents', S.agents.map(a => `${a.name}:${a.look}:${a.status}`).join(' | '));
const j = Sim.serialize(); Sim.load(j); run(30); console.log('save/load ok', j.length, 'bytes');
