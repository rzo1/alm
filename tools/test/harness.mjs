// Gemeinsamer Unterbau der Logiktests: lädt die Spiellogik ohne Grafik/DOM in eine frische Instanz
// und macht den Zufall reproduzierbar (fester Seed).
import { readFileSync, readdirSync } from 'node:fs';
// Alles mit Präfix unter 30 ist Spiellogik ohne Grafik/DOM (20_sim.js und Erweiterungen 21–29)
const FILES = readdirSync(new URL('../../src/', import.meta.url)).filter(f => /^[0-2][0-9a-z]_.*\.js$/.test(f)).sort();
const src = FILES.map(f => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8')).join('\n');
const realRandom = Math.random;

function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Fertig aufgebaute Alm (wie das Titelbild), aber mit laufender Uhr
export const ALM = {
  clock: 8, weather: 'clear', res: { taler: 100, bretter: 60, proviant: 500 },
  buildings: [
    { type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 },
    { type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'wohnhuette', x: -22, z: -22, rot: 0 }, { type: 'holzfaeller', x: -42, z: -4, rot: 1 },
    { type: 'weide', x: 30, z: -24, rot: 0 }, { type: 'stall', x: 28, z: -8, rot: 0 }, { type: 'sennerei', x: 13, z: 1, rot: 0 },
    { type: 'kaesekeller', x: 2, z: -30, rot: 0 }, { type: 'sudhuette', x: 17, z: 20, rot: 3 },
  ],
  agents: [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }, { name: 'Sepp', look: 'sepp', x: -1, z: 5 }],
  knechte: 4, cows: 5, ration: 1,
};

export function boot(start, seed = 1) {
  Math.random = seeded(seed);
  const g = new Function('window', 'navigator', src + '\nreturn {Sim,Bus,World,Terrain,MISSIONS,BUILDINGS,BUILD_ORDER,BALANCE,NAMES,RES,RES_ORDER,FOOD,WEATHER,SEASONS,SEASON_ORDER};')({}, { maxTouchPoints: 0 });
  const toasts = []; g.Bus.on('toast', t => toasts.push(t));
  const mission = start ? { id: 'test', season: 'sommer', mode: start.mode, seasons: start.seasons, start: Object.assign({ buildings: [], res: {} }, start), steps: [] } : g.MISSIONS.tutorial;
  g.Sim.newGame(mission);
  const S = () => g.Sim.S;
  // Spielzeit vorspulen; mit Bedingung: liefert die verstrichenen Sekunden oder -1 bei Zeitüberschreitung
  const run = (sec, until) => { for (let t = 0; t < sec; t += 1 / 30) { g.Sim.update(1 / 30); if (until && until()) return t; } return until ? -1 : sec; };
  const findSpot = (type, cx, cz) => {
    for (let r = 0; r < 70; r += 2) for (let a = 0; a < 6.28; a += 0.3) {
      const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r);
      if (g.Sim.canPlace(type, x, z, 0, { ignoreAlm: true }).ok) return [x, z];   // reine Geländeprüfung: Tests stellen ihre Gebäude überall hin
    }
    throw new Error('kein Platz für ' + type);
  };
  // Gebäude sofort fertig hinstellen (kostenlos)
  const put = (type, cx, cz) => { const p = findSpot(type, cx, cz); return g.Sim.place(type, p[0], p[1], 0, { free: true, instant: true }); };
  return Object.assign(g, { S, run, put, findSpot, toasts, restoreRandom: () => { Math.random = realRandom; } });
}
