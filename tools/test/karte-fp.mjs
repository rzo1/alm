// Fingerabdruck der aktiven Karte: Höhen, Bäume, Felsen, Sträucher, Wegegitter (für den Prüfsummen-Test der Karte „klein“).
// Aufruf von Hand: node tools/test/karte-fp.mjs  → gibt den Fingerabdruck der Karte „klein“ aus.
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
// Gehasht wird auf sechs Nachkommastellen gerundet, nicht das exakte Bitmuster: Math.sin, Math.cos und Math.pow liefern je nach
// Node-/V8-Version in der letzten Stelle andere Werte (Kulissenbäume und Felsen werden mit ihnen gesetzt) – die Karte ist dann
// dieselbe, die Prüfsumme der rohen Bits aber nicht (Issue 12). FP_ROH=1 hasht wie früher (nur zum Vergleichen).
export const runden = v => (typeof v === 'number' && !process.env.FP_ROH ? Math.round(v * 1e6) / 1e6 || 0 : v);
export const sha = arr => createHash('sha1').update(typeof arr === 'string' ? arr : Buffer.from(new Float64Array(arr.map(runden)).buffer)).digest('hex').slice(0, 16);
export const json = v => JSON.stringify(v, (k, x) => runden(x));
export function fingerprint(g) {
  const T = g.Terrain, W = g.World, X = g.Sim.X, hs = [], raw = [], nav = [];
  for (let z = -140; z <= 140; z += 3.5) for (let x = -140; x <= 140; x += 3.5) hs.push(T.h(x, z), T.slope(x, z));
  for (let z = -600; z <= 600; z += 37) for (let x = -600; x <= 600; x += 37) raw.push(T.raw(x, z));
  for (let z = -127; z <= 127; z += 2) for (let x = -127; x <= 127; x += 2) nav.push(X.blocked(x, z) ? 1 : 0, T.isWater(x, z) ? 1 : 0, T.inPlay(x, z) ? 1 : 0, T.onPath(x, z) ? 1 : 0, X.cellOf(x, z));
  return {
    heights: sha(hs), raw: sha(raw), nav: sha(nav), water: sha(Array.from(X.navWater)),
    trees: sha(W.trees.flatMap(t => [t.x, t.z, t.s, t.type, t.rot, t.play ? 1 : 0])), nTrees: W.trees.length, playTrees: W.playTreeCount,
    rocks: sha(W.rocks.flatMap(r => [r.x, r.z, r.s, r.rot, r.tilt])), nRocks: W.rocks.length,
    bushes: sha(W.bushes.flatMap(b => [b.x, b.z, b.s, b.rot])), nBushes: W.bushes.length,
    misc: sha([T.PLAY_R, T.HALF, T.KNOLL.x, T.KNOLL.z, X.VALLEY.z, X.CELL, T.streamX(-80), T.streamX(33.3), T.pathX(50), T.pathX(120.5), T.waterY(10), T.waterY(-70)]),
    path: sha(g.Sim.findPath(-60, -60, 80, 60).flat()),
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { boot } = await import('./harness.mjs');
  console.log(JSON.stringify(fingerprint(boot({ clock: 8, weather: 'clear' })), null, 1));
}
