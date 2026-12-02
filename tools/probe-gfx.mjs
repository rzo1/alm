// Grafik-Prüfung: node tools/probe-gfx.mjs <outdir> [szenen|perf|touch|all] [stufe]
// Macht an festen Kamerapositionen Bilder (Tag, Dämmerung, Nacht, Regen, Gewitter, alle Grafikstufen)
// und misst die Bildrate ohne VSync-Begrenzung samt Draw-Calls/Dreiecken (Gfx.info()).
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const [out, mode = 'all', q0 = 'high', only = ''] = process.argv.slice(2);   // only = Regex auf Bildnamen (z. B. "tag-|regen")
const onlyRe = only ? new RegExp(only) : null;
const mobile = mode === 'touch', perf = mode === 'perf' || mode === 'all';
const args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
if (perf) args.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 810 } });
const page = await ctx.newPage(); page.setDefaultTimeout(10000);
const seen = new Set(); let errors = 0;
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 900); if (seen.has(t)) return; seen.add(t); errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + (mobile ? 'low' : q0));
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1200);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async n => { await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
await (mobile ? page.tap('[data-m="start"]') : page.click('[data-m="start"]')); await page.waitForTimeout(1600);
await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const S = ALM.Sim.S; S.unlocked = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette']; S.res.bretter = 99; S.mode = 'endless'; ALM.Tutorial.stop(); ALM.UI.setBuildList(S.unlocked);
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['holzfaeller', -42, -4, 1], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0], ['kaesekeller', 2, -30, 0], ['sudhuette', 17, 20, 3]]) ALM.Sim.place(t, x, z, r, { free: true, instant: true });
  for (let i = 0; i < 3000; i++) ALM.Sim.update(1 / 30); const st = ALM.Sim.builtOf('stall')[0]; S.res.taler = 99; for (let i = 0; i < 4; i++) ALM.Sim.buyCow(st.id); for (let i = 0; i < 4000; i++) ALM.Sim.update(1 / 30);
});
await page.waitForTimeout(600);
// Szene einstellen: Uhrzeit, Wetter (direkt, ohne Überblendung), Kamera
const set = (o) => ev(o => {
  const S = ALM.Sim.S, w = S.weather, W = { clear: [0.18, 0, 0, 0.6], cloudy: [0.62, 0, 0.2, 0.9], rain: [0.9, 0.6, 0.45, 1.1], storm: [1, 1, 0.85, 2.2] }[o.w || 'clear'];
  ALM.Sim.setWeather(o.w || 'clear', 9999); w.cover = W[0]; w.rain = W[1]; w.dark = W[2]; w.wind = W[3]; w.lt = 9999;
  if ((o.season || 'sommer') !== S.season) { const was = S.season; S.season = o.season || 'sommer'; ALM.Bus.emit('season', S.season, was); }
  S.clock = o.clock; const C = ALM.Gfx.Cam; C.set(o.cam, true); C.tilt = C.ttilt = o.tilt || 0;
  document.getElementById('ui').style.display = o.ui ? '' : 'none';
}, o);
const CAMS = {
  weit: { cam: { x: 6, z: -8, dist: 95, az: 0.4 } },
  mittel: { cam: { x: 10, z: -10, dist: 48, az: 0.55 } },
  nah: { cam: { x: 10, z: -17, dist: 17, az: 0.5 } },
  panorama: { cam: { x: 6, z: -8, dist: 60, az: 2.4 }, tilt: -0.28 },
  bach: { cam: { x: 44, z: 4, dist: 20, az: -0.9 }, tilt: -0.15 },
  wald: { cam: { x: -44, z: -6, dist: 26, az: 1.2 }, tilt: -0.2 },
  kuehe: { cam: { x: 30, z: -24, dist: 22, az: 0.2 }, tilt: -0.1 },
};
const scene = async (name, cam, o = {}) => { if (onlyRe && !onlyRe.test(name)) return; await set(Object.assign({ clock: 11 }, CAMS[cam], o)); await page.waitForTimeout(o.wait || 2200); await shot(name); };
if (mode === 'szenen' || mode === 'all') {
  for (const c of Object.keys(CAMS)) await scene('tag-' + c, c);
  await scene('ui-mittel', 'mittel', { ui: true });
  await scene('morgen-weit', 'weit', { clock: 6.1 });
  await scene('abend-panorama', 'panorama', { clock: 20.2 });
  await scene('abend-mittel', 'mittel', { clock: 19.6 });
  await scene('nacht-mittel', 'mittel', { clock: 23.5 });
  await scene('nacht-panorama', 'panorama', { clock: 1 });
  await scene('bewoelkt-weit', 'weit', { w: 'cloudy' });
  await scene('regen-mittel', 'mittel', { w: 'rain', wait: 9000 });
  await scene('regen-nah', 'nah', { w: 'rain' });
  await scene('gewitter-weit', 'weit', { w: 'storm', clock: 15 });
  if (!onlyRe || onlyRe.test('gewitter-blitz')) { await ev(() => ALM.Bus.emit('lightning', 30, -60)); await page.waitForTimeout(60); await shot('gewitter-blitz'); }
  await scene('gewitter-mittel', 'mittel', { w: 'storm', clock: 15 });
  // Jahreszeiten (die Überblendung dauert rund eine halbe Minute)
  await scene('herbst-panorama', 'panorama', { season: 'herbst', clock: 16, wait: 32000 }); await scene('herbst-mittel', 'mittel', { season: 'herbst', clock: 16 });
  await scene('winter-mittel', 'mittel', { season: 'winter', clock: 11, wait: 38000 }); await scene('winter-panorama', 'panorama', { season: 'winter', clock: 15 }); await scene('winter-nacht', 'mittel', { season: 'winter', clock: 23.5 });
  if (!onlyRe || /herbst|winter/.test(only)) { await set(Object.assign({ clock: 11 }, CAMS.mittel)); await page.waitForTimeout(38000); }
  // Bauvorschau (Geist) und Bauleiste mit Vorschaubildern
  if (!onlyRe || onlyRe.test('bauvorschau')) { await set(Object.assign({ clock: 11, ui: true }, CAMS.mittel)); await page.waitForTimeout(1500);
    await page.click('[data-build="wohnhuette"]'); await page.mouse.move(640, 470); await page.waitForTimeout(900); await shot('bauvorschau'); await page.keyboard.press('Escape'); }
  for (const ql of ['low', 'medium', 'ultra']) { if (onlyRe && !onlyRe.test('stufe-' + ql)) continue; await ev(q => ALM.Gfx.setQuality(q), ql); await scene('stufe-' + ql + '-mittel', 'mittel', { wait: 2500 }); await scene('stufe-' + ql + '-nah', 'nah', {}); await scene('stufe-' + ql + '-regen', 'bach', { w: 'rain', wait: 2500 }); await scene('stufe-' + ql + '-nacht', 'mittel', { clock: 23.5 }); }
  await ev(q => ALM.Gfx.setQuality(q), q0);
}
if (perf) {
  const measure = () => ev(() => new Promise(res => { let n = 0, worst = 0, lt = performance.now(); const t0 = lt; const f = () => { const t = performance.now(); worst = Math.max(worst, t - lt); lt = t; n++; if (t - t0 > 4000) res({ fps: n / 4, worst }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  for (const ql of ['low', 'medium', 'high', 'ultra']) {
    if (mode === 'perf' && onlyRe && !onlyRe.test(ql)) continue;
    await ev(q => ALM.Gfx.setQuality(q), ql);
    for (const [c, o] of [['mittel', {}], ['weit', {}], ['nah', { w: 'rain' }]]) {
      await set(Object.assign({ clock: 11 }, CAMS[c], o)); await page.waitForTimeout(2500);
      const r = await measure(), info = await ev(() => ALM.Gfx.info());
      // GPU-Zeit je Bild: 60 Bilder am Stück rendern und mit gl.finish() auf die Grafikkarte warten
      const gpu = await ev(() => { const gl = document.getElementById('view').getContext('webgl2'); ALM.Gfx.render(); gl.finish(); const t0 = performance.now(); for (let i = 0; i < 60; i++) ALM.Gfx.render(); gl.finish(); return (performance.now() - t0) / 60; });
      console.log(ql.padEnd(7), (c + (o.w ? '+regen' : '')).padEnd(10), 'fps', r.fps.toFixed(1).padStart(6), 'längster Frame', r.worst.toFixed(0).padStart(3) + 'ms', 'GPU', gpu.toFixed(2) + ' ms/Bild', JSON.stringify(info));
    }
  }
}
if (mobile) {
  await set(Object.assign({ clock: 11, ui: true }, CAMS.mittel)); await page.waitForTimeout(2500); await shot('touch-tag');
  await set(Object.assign({ clock: 23.5, ui: true }, CAMS.mittel)); await page.waitForTimeout(2000); await shot('touch-nacht');
  await set(Object.assign({ clock: 12, ui: true, w: 'rain' }, CAMS.nah)); await page.waitForTimeout(2000); await shot('touch-regen');
}
console.log(errors ? `FEHLER/WARNUNGEN in der Konsole: ${errors}` : 'Konsole sauber');
await browser.close();
