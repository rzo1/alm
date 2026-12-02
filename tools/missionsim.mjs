// Spielt Missionen ohne Browser durch (Spiellogik + Missionssteuerung, Oberfläche als Attrappe) und nennt die Spielzeit je Schritt.
//   node tools/missionsim.mjs [mission …] [--seed=n] [--toasts] [--profil=name]
// Ohne Angabe laufen alle Missionen der Kampagnen I und II. Endet mit Fehlercode, wenn eine Mission nicht gewonnen wird.
import { boot } from './test/harness.mjs';
import { playHeadless, BOTS } from './missionbot.mjs';
const args = process.argv.slice(2), opt = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')));
const ids = args.filter(a => !a.startsWith('--'));
// ohne Angabe: alle Missionen, für die es ein Drehbuch gibt
for (const id of ids.length ? ids : Object.keys(BOTS)) {
  const g = boot(id, +(opt.seed || 1), { missions: true });
  if (opt.profil) g.profil = opt.profil; if ('gehen' in opt) g.gehen = true;   // Entscheidungsprofil für Drehbücher mit Wahl (tools/missionbot5.mjs)
  if ('toasts' in opt) { g.Bus.on('toast', t => console.log('    ·', t)); }
  console.log(`\n== ${id}: ${g.MISSIONS[id].title}`);
  const r = playHeadless(g, id, 9000, s => console.log('  ' + s));
  const S = g.Sim.S, res = Object.keys(S.res).filter(k => S.res[k] >= 1).map(k => `${k} ${Math.floor(S.res[k])}`).join(', ');
  console.log(`  ${r.won ? 'SIEG' : r.lost ? 'NIEDERLAGE: ' + r.lost.text : 'TIMEOUT im Schritt ' + r.steps[r.steps.length - 1][0]} nach ${r.t} s Spielzeit (${(r.t / 60).toFixed(1)} min bei 1×), Tag ${S.day}, ${S.clock.toFixed(1)} Uhr`);
  console.log(`  Bewohner ${S.agents.length}, Kühe ${S.cows.length} · ${res}`);
  if (!r.won) { process.exitCode = 1; console.log('  Aufgaben:', (g.ui.view || []).map(v => `${v.done ? '✔' : '·'} ${v.text} ${v.prog || ''}`).join(' | ')); }
  g.restoreRandom();
}
