// Katalogpflege: node tools/i18n.mjs            → Stand je Sprache (fehlend / veraltet / Platzhalter falsch)
//                node tools/i18n.mjs liste [datei] → alle deutschen Texte (mit Fundstelle) als JSON
//                node tools/i18n.mjs offen <sprache> → noch nicht übersetzte Texte als JSON
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { transform, hasText } from './i18n-lib.mjs';
const src = new URL('../src/', import.meta.url), rd = p => readFileSync(new URL(p, src), 'utf8');
const ignore = new Set(existsSync(new URL('i18n/ignore.json', src)) ? JSON.parse(rd('i18n/ignore.json')) : []);
const all = new Map(), cmps = new Set();
for (const f of readdirSync(src).filter(f => f.endsWith('.js') && hasText(f)).sort()) { const s = rd(f); transform(s, { ignore, onMsg: (m, n) => { if (!all.has(m)) all.set(m, []); all.get(m).push(f + ':' + s.slice(0, n.start).split('\n').length); if (n.cmp) cmps.add(m); } }); }
const [cmd, arg] = process.argv.slice(2), ph = s => [...new Set(s.match(/\{\d+\}/g) || [])].sort().join();
if (cmd === 'liste') console.log(JSON.stringify(Object.fromEntries([...all].filter(([, w]) => !arg || w[0].startsWith(arg))), null, 1));
else if (cmd === 'vergleiche') console.log([...cmps].map(m => m + '   ' + all.get(m).join(' ')).join('\n'));
else if (cmd === 'offen') { const d = JSON.parse(rd(`i18n/${arg}.json`)); console.log(JSON.stringify([...all.keys()].filter(m => !d[m]), null, 1)); }
else {
  let bad = 0; console.log('Texte:', all.size, 'Zeichen:', [...all.keys()].join('').length);
  for (const f of readdirSync(new URL('i18n/', src)).filter(f => f.endsWith('.json') && f !== 'ignore.json')) {
    const d = JSON.parse(rd('i18n/' + f)), miss = [...all.keys()].filter(m => !d[m]).length, old = Object.keys(d).filter(m => !all.has(m)), wrong = Object.keys(d).filter(m => ph(m) !== ph(d[m]));
    console.log(f.padEnd(10), 'übersetzt', all.size - miss, 'fehlt', miss, 'veraltet', old.length, 'Platzhalter falsch', wrong.length, wrong.slice(0, 5)); bad += wrong.length;
  }
  process.exit(bad ? 1 : 0);
}
