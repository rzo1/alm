// Baut aus src/ und vendor/ die eigenständige index.html (alles inline, keine externen Assets).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
const root = dirname(fileURLToPath(import.meta.url));
const rd = p => readFileSync(join(root, p), 'utf8');
let three = rd('vendor/three.min.js').replace(/^console\.warn\([^\n]*\n/, '0,\n');
const css = rd('src/style.css');
// Versionsangabe für Rückmeldungen: Datum des Builds und Kurzkennung des letzten Commits
let ver = new Date().toISOString().slice(0, 10);
try { ver += ' · ' + execSync('git rev-parse --short HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { /* ohne git nur das Datum */ }
const js = readdirSync(join(root, 'src')).filter(f => f.endsWith('.js')).sort()
  .map(f => `\n/* ===================== ${f} ===================== */\n` + (f > '00_core.js' ? `__MOD = '${f.replace(/\.js$/, '')}';\n` : '') + rd('src/' + f)).join('\n') + `\n__MOD = '';`;
if (/<\/script/i.test(three + js)) throw new Error('</script> im Code gefunden');
const html = rd('src/index.tpl.html')
  .replace('/*__CSS__*/', () => css)
  .replace('/*__THREE__*/', () => three)
  .replace('/*__GAME__*/', () => `(function(){\n'use strict';\nconst VERSION = ${JSON.stringify(ver)};\n${js}\n})();`);
writeFileSync(join(root, 'index.html'), html);
console.log('index.html', (html.length / 1024).toFixed(0) + ' KB');
