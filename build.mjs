// Baut aus src/ und vendor/ die eigenständige index.html (alles inline, keine externen Assets).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { transform, hasText } from './tools/i18n-lib.mjs';
const root = dirname(fileURLToPath(import.meta.url));
const rd = p => readFileSync(join(root, p), 'utf8');
let three = rd('vendor/three.min.js').replace(/^console\.warn\([^\n]*\n/, '0,\n');
const css = rd('src/style.css');
// Versionsangabe für Rückmeldungen: Datum des Builds und Kurzkennung des letzten Commits
let ver = new Date().toISOString().slice(0, 10);
try { ver += ' · ' + execSync('git rev-parse --short HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { /* ohne git nur das Datum */ }
// Übersetzung: deutsche Texte im Quelltext werden zu __t(nummer, …); die Kataloge aus src/i18n/*.json kommen als I18N_DATA mit hinein
const ignore = new Set(JSON.parse(rd('src/i18n/ignore.json'))), ids = new Map();
const idOf = m => { if (!ids.has(m)) ids.set(m, ids.size); return ids.get(m); };
const code = readdirSync(join(root, 'src')).filter(f => f.endsWith('.js')).sort()
  .map(f => `\n/* ===================== ${f} ===================== */\n` + (f > '00_core.js' ? `__MOD = '${f.replace(/\.js$/, '')}';\n` : '') + (hasText(f) ? transform(rd('src/' + f), { idOf, ignore }) : rd('src/' + f))).join('\n') + `\n__MOD = '';`;
const msgs = [...ids.keys()], data = { de: msgs.map(m => m.split('§')[0]) };
for (const f of readdirSync(join(root, 'src/i18n')).filter(f => f.endsWith('.json') && f !== 'ignore.json').sort()) {
  const d = JSON.parse(rd('src/i18n/' + f)), l = f.replace('.json', ''); data[l] = msgs.map(m => d[m] || 0);
  const miss = data[l].filter(x => !x).length; if (miss) console.log(`  ${l}: ${miss} von ${msgs.length} Texten noch nicht übersetzt`);
}
const js = `const I18N_DATA = ${JSON.stringify(data).replace(/</g, '\\u003c')};\n${rd('src/i18n/i18n.js')}\n${code}`;
if (/<\/script/i.test(three + js)) throw new Error('</script> im Code gefunden');
const html = rd('src/index.tpl.html')
  .replace('/*__CSS__*/', () => css)
  .replace('/*__THREE__*/', () => three)
  .replace('/*__GAME__*/', () => `(function(){\n'use strict';\nconst VERSION = ${JSON.stringify(ver)};\n${js}\n})();`);
writeFileSync(join(root, 'index.html'), html);
console.log('index.html', (html.length / 1024).toFixed(0) + ' KB');
