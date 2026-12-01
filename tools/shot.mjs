// Screenshot-Werkzeug: node tools/shot.mjs <out.png> [query] [jsBeforeShot] [waitMs]
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const [out, query = '', js = '', wait = '2500'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const seen = new Set(); let nlog = 0;
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 500); if (seen.has(t) || nlog++ > 6) return; seen.add(t); console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')));
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + (query ? '?' + query : ''));
await page.waitForTimeout(1500);
if (js) { const r = await page.evaluate(js); if (r !== undefined) console.log('eval:', JSON.stringify(r)); }
await page.waitForTimeout(+wait);
await page.screenshot({ path: out });
await browser.close();
