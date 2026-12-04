// Sichtprüfung „Licht und Jahreszeiten“: node tools/probe-darst-licht.mjs <ausgabeordner> [stufen=high,low] [regex auf Bildnamen]
// Macht mit fester Kamera Bildreihen über den Tag (Frühling, Sommer: 5, 6, 7:30, 9, 12, 17, 19, 20:30, 22 Uhr), je ein Mittags- und
// Abendbild für Herbst und Winter, Regen und Gewitter – in den angegebenen Grafikstufen (auf „low“ eine Auswahl). Zu jedem Bild wird
// die mittlere Helligkeit gemessen (Rec.-709-Luma der sRGB-Werte, 0…255): ganzes Bild und untere 60 % (Gelände ohne Himmel).
// Die Zahlen stehen in <ausgabeordner>/helligkeit.json und als Tabelle auf der Konsole. Zusätzlich prüft der Lauf den Tagesverlauf
// in Viertelstunden auf Sprünge (Belichtung, Sonnen- und Umgebungslicht) und meldet Konsolenfehler mit Fehlercode.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
const [out = '.', stufen = 'high,low', only = ''] = process.argv.slice(2);
const onlyRe = only ? new RegExp(only) : null;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const seen = new Set(); let errors = 0, fails = 0;
const check = (ok, text) => { console.log((ok ? '  ok   ' : '  FEHLER ') + text); if (!ok) fails++; };
const mess = await (await browser.newContext()).newPage();   // Hilfsseite: PNG dekodieren und Helligkeit mitteln
const luma = buf => mess.evaluate(async b64 => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const c = document.createElement('canvas'); c.width = 360; c.height = Math.round(360 * img.height / img.width); const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data, y0 = Math.floor(c.height * 0.4); let a = 0, b = 0, nb = 0;
  for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; a += l; if (y >= y0) { b += l; nb++; } }
  return [Math.round(a / (c.width * c.height) * 10) / 10, Math.round(b / nb * 10) / 10];
}, buf.toString('base64'));

const TAG = [5, 6, 7.5, 9, 12, 17, 19, 20.5, 22];
const uhr = h => String(Math.floor(h)).padStart(2, '0') + (h % 1 ? String(Math.round(h % 1 * 60)).padStart(2, '0') : '00');
const CAMS = { weit: { x: 6, z: -8, dist: 95, az: 0.4 }, mittel: { x: 10, z: -10, dist: 48, az: 0.55 }, wald: { x: -40, z: -6, dist: 60, az: 1.2 } };
const result = {};
for (const q of stufen.split(',')) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(20000);
  page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); errors++; console.log('[' + m.type() + ']', t); });
  page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
  await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
  await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  // Endlosspiel in der gewünschten Jahreszeit (neuer Stand: Sonnenlauf und Färbung springen sofort um), kleine Alm aufbauen, anhalten
  const start = async season => {
    await ev(season => ALM.Game.startMission('endlos', { season }), season); await page.waitForFunction(() => ALM.Game.state === 'game'); await page.waitForTimeout(1200);
    await ev(() => { while (ALM.UI.dialogOpen()) ALM.UI.nextDialog(); const S = ALM.Sim.S; Object.assign(S.res, { bretter: 600, taler: 600, proviant: 2000 });
      for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['holzfaeller', -42, -4, 1], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0], ['kaesekeller', 2, -30, 0], ['sudhuette', 17, 20, 3]]) ALM.Sim.place(t, x, z, r, { free: true, instant: true });
      const st = ALM.Sim.builtOf('stall')[0]; if (st) for (let i = 0; i < 4; i++) ALM.Sim.buyCow(st.id);
      S.clock = 9; for (let i = 0; i < 900; i++) ALM.Sim.update(1 / 30); ALM.Game.setSpeed(0); document.getElementById('ui').style.display = 'none'; });
  };
  const set = o => ev(o => {
    const S = ALM.Sim.S, w = S.weather, W = { clear: [0.18, 0, 0, 0.6], rain: [0.9, 0.6, 0.45, 1.1], storm: [1, 1, 0.85, 2.2] }[o.w || 'clear'];
    w.type = o.w || 'clear'; w.t = 1e9; w.cover = W[0]; w.rain = W[1]; w.dark = W[2]; w.wind = W[3]; w.lt = 9999;
    S.clock = o.clock; ALM.Gfx.Cam.set(o.cam, true); ALM.Gfx.Cam.tilt = ALM.Gfx.Cam.ttilt = 0; document.getElementById('ui').style.display = 'none';
  }, o);
  const shot = async (name, o) => {
    name = q + '-' + name; if (onlyRe && !onlyRe.test(name)) return;
    await set(Object.assign({ cam: CAMS.weit }, o)); await page.waitForTimeout(o.w ? 5000 : 1500);
    const buf = await page.screenshot({ path: `${out}/${name}.png` }); result[name] = await luma(buf); console.log('shot', name, result[name].join(' / '));
  };
  const full = q !== 'low';
  for (const season of ['fruehling', 'sommer', 'herbst', 'winter']) {
    const s = season.slice(0, 2), list = [];
    if (season === 'fruehling' || season === 'sommer') { for (const h of (full ? TAG : season === 'fruehling' ? [7.5, 12, 20.5, 22] : [])) list.push([`${s}-${uhr(h)}`, { clock: h }]); }
    if (season === 'fruehling') list.push([`${s}-0730-mittel`, { clock: 7.5, cam: CAMS.mittel }], [`${s}-2200-mittel`, { clock: 22, cam: CAMS.mittel }]);
    if (season === 'sommer') list.push([`${s}-1200-wald`, { clock: 12, cam: CAMS.wald }], [`${s}-1200-regen`, { clock: 12, w: 'rain' }], [`${s}-1200-gewitter`, { clock: 12, w: 'storm' }]);
    if (season === 'herbst') { list.push([`${s}-1200`, { clock: 12 }], [`${s}-1200-wald`, { clock: 12, cam: CAMS.wald }]); if (full) list.push([`${s}-1200-mittel`, { clock: 12, cam: CAMS.mittel }], [`${s}-1830`, { clock: 18.5 }]); }
    if (season === 'winter') { list.push([`${s}-1200`, { clock: 12 }]); if (full) list.push([`${s}-1700`, { clock: 17 }]); }
    if (onlyRe && !list.some(l => onlyRe.test(q + '-' + l[0]))) continue;
    await start(season);
    for (const [n, o] of list) await shot(n, o);
    // Verlauf ohne Sprünge: Belichtung, Sonnen-/Mondlicht und Umgebungslicht in Viertelstunden (klar und bei Regen)
    if (full) for (const w of ['clear', 'rain']) {
      const v = await ev(async ([w, cam]) => { const r = [], wt = ALM.Sim.S.weather, W = w === 'rain' ? [0.9, 0.6, 0.45, 1.1] : [0.18, 0, 0, 0.6]; wt.type = w; wt.t = 1e9; wt.cover = W[0]; wt.rain = W[1]; wt.dark = W[2]; wt.wind = W[3]; wt.lt = 9999;
        for (let h = 0; h <= 24; h += 0.25) { ALM.Sim.S.clock = h % 24; await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)));
          const c = ALM.GfxCore, e = c.env, u = c.U, lc = v => 0.2126 * v.r + 0.7152 * v.g + 0.0722 * v.b;
          r.push([h, e.exposure, lc(u.uSunCol.value) * Math.max(0, u.uSunDir.value.y), lc(u.uAmbCol.value), e.night]); }
        return r; }, [w, CAMS.weit]).catch(e => { console.log('Verlauf nicht messbar:', e.message.split('\n')[0]); return null; });
      if (!v) break;
      // Bodenhelligkeit (linear, nach Belichtung) = (Sonne·Höhe + Umgebung)·Belichtung; größter Schritt je Viertelstunde im Verhältnis zum Tagesmaximum
      const g = v.map(r => (r[2] + r[3]) * r[1]), mx = Math.max(...g); let step = 0, at = 0;
      for (let i = 1; i < g.length; i++) { const d = Math.abs(g[i] - g[i - 1]) / mx; if (d > step) { step = d; at = v[i][0]; } }
      const noon = g[48], n22 = g[v.findIndex(r => r[0] === 0)];
      console.log(`  Verlauf ${season}/${w}: Boden mittags ${noon.toFixed(2)}, 7:30 ${(g[30]).toFixed(2)}, Mitternacht ${n22.toFixed(2)}, größter Viertelstundenschritt ${(step * 100).toFixed(1)} % um ${at} Uhr`);
      result[`verlauf-${q}-${season}-${w}`] = v.map((r, i) => [r[0], +g[i].toFixed(3), +r[1].toFixed(3)]);
      check(step < 0.22, `${season}/${w}: kein harter Sprung im Tagesverlauf (${(step * 100).toFixed(1)} %)`);
    }
  }
  await page.context().close();
}
writeFileSync(`${out}/helligkeit.json`, JSON.stringify(result, null, 1));
console.log('\nBild; Helligkeit ganz; untere 60 %');
for (const k of Object.keys(result)) if (!k.startsWith('verlauf')) console.log(`${k}; ${result[k][0]}; ${result[k][1]}`);
await browser.close();
console.log(errors ? `\n${errors} Konsolenfehler` : '\nkeine Konsolenfehler', fails ? `, ${fails} Prüfungen fehlgeschlagen` : '');
process.exit(errors || fails ? 1 : 0);
