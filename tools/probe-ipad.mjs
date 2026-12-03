// iPad-Prüfung: Hauptmenü in iPad-Größen, Scrollen per Wischgeste, Einstellungen, Spielstart. node tools/probe-ipad.mjs <outdir> [chromium|webkit]
import { chromium, webkit } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const [out, eng = 'chromium'] = process.argv.slice(2);
const browser = eng === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0;
for (const [name, w, h] of [['ipad-quer', 1024, 768], ['ipad-hoch', 768, 1024], ['ipad-air-quer', 1180, 820], ['ipad-mini-hoch', 744, 1133], ['ipad-pro-quer', 1366, 1024], ['ipad-splitview', 507, 768]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: eng !== 'webkit', deviceScaleFactor: 2 });
  const page = await ctx.newPage(); page.setDefaultTimeout(15000);
  page.on('pageerror', e => { bad++; console.log('[pageerror]', e.message); });
  await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=low');
  await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${name}-menu.png` });
  const m = await page.evaluate(() => { const e = document.getElementById('menu'); return { sh: e.scrollHeight, ch: e.clientHeight, sw: e.scrollWidth, cw: e.clientWidth }; });
  let scrolled = 'passt ohne Scrollen';
  if (m.sh > m.ch + 2) {
    if (eng === 'chromium') { const cdp = await ctx.newCDPSession(page); for (let left = m.sh - m.ch + 50; left > 0; left -= h * 0.5) await cdp.send('Input.synthesizeScrollGesture', { x: w / 2, y: h * 0.75, yDistance: -Math.min(left, h * 0.5), gestureSourceType: 'touch', speed: 2000 }); }
    else await page.evaluate(() => document.getElementById('menu').scrollBy(0, 9999));
    await page.waitForTimeout(400);
    const st = await page.evaluate(() => document.getElementById('menu').scrollTop);
    scrolled = `Wischen: scrollTop ${st} von ${m.sh - m.ch}`; if (st < m.sh - m.ch - 3) { bad++; scrolled += '  <<< FEHLER'; }
    await page.screenshot({ path: `${out}/${name}-menu-unten.png` });
  }
  const foot = await page.evaluate(() => { const r = document.getElementById('menu-foot').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.height > 0; });
  if (m.sw > m.cw + 1) { bad++; console.log('  <<< horizontaler Überlauf', m.sw, m.cw); }
  console.log(name.padEnd(16), `${w}x${h}`, JSON.stringify(m), scrolled, 'Fuß erreichbar:', foot);
  await page.tap('[data-m="settings"]'); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${name}-settings.png` });
  await page.tap('[data-x]'); await page.waitForTimeout(200);
  await page.tap('[data-m="start"]'); await page.waitForTimeout(2500);
  for (let i = 0; i < 8; i++) { if (!(await page.evaluate(() => ALM.UI.dialogOpen()))) break; await page.evaluate(() => ALM.UI.nextDialog()); await page.waitForTimeout(150); }
  await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}-spiel.png` });
  await page.evaluate(() => ALM.UI.openPause()); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${name}-pause.png` });
  await ctx.close();
}
await browser.close(); console.log(bad ? `FEHLER: ${bad}` : 'alles ok'); process.exit(bad ? 1 : 0);
