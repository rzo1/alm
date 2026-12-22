// Holunderstrauch ansehen: node tools/probe-busch.mjs <ordner> [stufe] – Nahaufnahme, Spielansicht, abgeerntet und alle vier Jahreszeiten; dazu Dreiecke je Strauch
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const [out = '/tmp/alm-busch', q = 'high'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } }); let bad = 0;
page.on('console', m => { if (m.type() === 'error') { bad++; console.log('[error]', m.text().slice(0, 600)); } });
page.on('pageerror', e => { bad++; console.log('[pageerror]', e.message); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 60000 });
await page.waitForTimeout(1500);
await page.addStyleTag({ content: '#ui{display:none!important}' });
const view = async (name, dist, tilt, n, season, i = 0) => {
  await page.evaluate(([dist, tilt, n, season, i]) => {
    const S = ALM.Sim.S, C = ALM.Gfx.Cam, b = ALM.World.bushes[i]; S.clock = 11; S.weather.cover = 0.15;
    if (season && S.season !== season) { S.season = season; ALM.Bus.emit('season', season); }
    S.bushes.forEach(x => { x.n = n; x.t = 0; });
    C.orbit = null; C.cine = null; C.lift = C.tlift = dist < 20 ? 0.8 : 0; C.set({ x: b.x, z: b.z, dist, az: 0.6, tilt }, true);
    C.x = C.tx = b.x; C.z = C.tz = b.z; C.clampTargets = () => {}; C.dist = C.tdist = dist;
  }, [dist, tilt, n, season, i]);
  await page.waitForTimeout(1600); await page.screenshot({ path: `${out}/${name}.png` });
};
await view('nah', 9, -0.15, 4); await view('nah-2', 9, -0.15, 4, null, 3); await view('spiel', 34, 0, 4); await view('leer', 9, -0.15, 0);
for (const s of ['fruehling', 'herbst', 'winter', 'sommer']) await view('jahr-' + s, 14, -0.1, s === 'winter' || s === 'fruehling' ? 0 : 4, s);
await browser.close(); console.log(bad ? 'FEHLER: ' + bad : 'alles ok'); process.exit(bad ? 1 : 0);
