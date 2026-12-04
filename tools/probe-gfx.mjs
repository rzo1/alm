// Grafik-Prüfung: node tools/probe-gfx.mjs <outdir> [szenen|ausbau|hang|perf|touch|all] [stufe]
// Macht an festen Kamerapositionen Bilder (Tag, Dämmerung, Nacht, Regen, Gewitter, alle Grafikstufen)
// und misst die Bildrate ohne VSync-Begrenzung samt Draw-Calls/Dreiecken (Gfx.info()).
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out, mode = 'all', q0 = 'high', only = ''] = process.argv.slice(2);   // only = Regex auf Bildnamen (z. B. "tag-|regen")
const onlyRe = only ? new RegExp(only) : null;
const mobile = mode === 'touch', perf = mode === 'perf' || mode === 'all';
const args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
if (perf) args.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 810 } });
const page = await ctx.newPage(); page.setDefaultTimeout(10000); blaettern(page);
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
  if (o.jahr !== undefined) S.seasons = o.jahr;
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
  bachabend: { cam: { x: 28, z: -10, dist: 45, az: -Math.PI / 2 } },   // Blick nach Osten zum Bach
};
const scene = async (name, cam, o = {}) => { if (onlyRe && !onlyRe.test(name)) return; await set(Object.assign({ clock: 11 }, CAMS[cam], o)); await page.waitForTimeout(o.wait || 2200); await shot(name); };
if (mode === 'szenen' || mode === 'all') {
  for (const c of Object.keys(CAMS)) await scene('tag-' + c, c);
  await scene('ui-mittel', 'mittel', { ui: true });
  await scene('morgen-weit', 'weit', { clock: 6.1 });
  await scene('abend-panorama', 'panorama', { clock: 20.2 });
  await scene('abend-mittel', 'mittel', { clock: 19.6 });
  await scene('bach-abend', 'bachabend', { clock: 19.33 }); await scene('bach-mittag', 'bachabend', { clock: 12.5 });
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
// Ausbaustufen, Einbauten (alle Kombinationen an allen Wirtsgebäuden), Gerüst, Tageslicht nach Jahreszeit
if (mode === 'ausbau' || mode === 'all') {
  const at = (name, o) => { if (onlyRe && !onlyRe.test(name)) return false; return true; };
  await ev(() => { const S = ALM.Sim.S; ALM.Sim.place('almhuette', -14, 24, 0, { free: true, instant: true }); ALM.Sim.place('wirtshaus', -36, 10, 0, { free: true, instant: true }); S.mode = 'tutorial'; });   // 'tutorial': keine Zufallsereignisse während der Aufnahmen
  const lvl = (type, l) => ev(([type, l]) => { for (const b of ALM.Sim.S.buildings) if (b.type === type && !b.host) { b.lvl = l; ALM.Bus.emit('building:upgraded', b); } }, [type, l]);
  const annex = (host, list, prog = 1) => ev(([host, list, prog]) => { const S = ALM.Sim.S, h = S.buildings.find(b => b.type === host && !b.host);
    for (const q of S.buildings.filter(q => q.host === h.id)) { S.buildings.splice(S.buildings.indexOf(q), 1); ALM.Bus.emit('building:remove', q); }
    for (const type of list) { const b = { id: S.nextId++, type, x: h.x, z: h.z, rot: h.rot, prog, worker: null, host: h.id }; if (ALM.BUILDINGS[type].slots) b.slots = [0.2, 0.9, 0.5]; S.buildings.push(b); ALM.Bus.emit('building:add', b); } }, [host, list, prog]);
  const look = async (name, type, az, dist, o = {}) => { if (!at(name)) return; const p = await ev(type => { const b = ALM.Sim.S.buildings.find(b => b.type === type && !b.host); return [b.x, b.z]; }, type);
    await set(Object.assign({ clock: 11, cam: { x: p[0], z: p[1], dist, az } }, o)); await page.waitForTimeout(o.wait || 1600); await shot(name); };
  for (const l of [0, 1, 2]) {
    await lvl('wohnhuette', l); await lvl('almhaus', l); await lvl('almhuette', Math.min(l, 1));
    await look(`stufe${l}-wohnhuette`, 'wohnhuette', 0.6, 20); await look(`stufe${l}-almhaus`, 'almhaus', 0.5, 34);
    if (l < 2) await look(`stufe${l}-almhuette`, 'almhuette', 0.5, 22);
    if (l === 2) await look('stufe2-almhaus-seite', 'almhaus', 1.7, 44);
  }
  await ev(() => { const b = ALM.Sim.S.buildings.find(b => b.type === 'wohnhuette'); b.lvl = 1; ALM.Bus.emit('building:upgraded', b); b.up = 9999; }); await look('umbau-geruest', 'wohnhuette', 0.6, 22); await ev(() => { delete ALM.Sim.S.buildings.find(b => b.type === 'wohnhuette').up; });
  // Einbauten: Almhaus (3 Plätze: rechts, links, hinten), Almhütte (2: links, hinten), Gasthaus (1: rechts) – jede Art an jedem Platz einmal
  const ALMH = [['sennerei', 'kaesekeller', 'kueche'], ['waffenkammer', 'sennerei', 'kaesekeller'], ['kueche', 'waffenkammer', 'sennerei'], ['kaesekeller', 'kueche', 'waffenkammer']];
  for (let i = 0; i < ALMH.length; i++) { await annex('almhaus', ALMH[i]); await look(`einbau-almhaus-${i}-rechts`, 'almhaus', 1.25, 24); await look(`einbau-almhaus-${i}-links`, 'almhaus', -1.3, 24); await look(`einbau-almhaus-${i}-hinten`, 'almhaus', 3.3, 24); }
  await annex('almhaus', ['kueche', 'sudhuette', 'kaesekeller'], 0.4); await look('einbau-almhaus-im-bau', 'almhaus', 1.25, 24, { wait: 500 });
  await annex('almhaus', ['kueche', 'sudhuette']); await look('einbau-almhaus-unbekannt-schild', 'almhaus', -1.3, 22);
  for (const l of [0, 1]) { await lvl('almhaus', l); await annex('almhaus', ['sennerei', 'kaesekeller'].slice(0, l + 1)); await look(`einbau-almhaus-stufe${l}`, 'almhaus', 0.9, 26); }
  await lvl('almhaus', 2);
  const HUT = [['sennerei', 'kaesekeller'], ['kaesekeller', 'kueche'], ['kueche', 'waffenkammer'], ['waffenkammer', 'sennerei']];
  for (let i = 0; i < HUT.length; i++) { await annex('almhuette', HUT[i]); await look(`einbau-almhuette-${i}-links`, 'almhuette', -1.2, 20); await look(`einbau-almhuette-${i}-hinten`, 'almhuette', 3.5, 20); }
  for (const t of ['kueche', 'kaesekeller']) { await annex('wirtshaus', [t]); await look(`einbau-gasthaus-${t}`, 'wirtshaus', 1.2, 26); }
  await annex('almhaus', ['sennerei', 'kaesekeller', 'kueche']); await annex('almhuette', ['waffenkammer', 'sennerei']);
  await look('einbau-almhaus-nacht', 'almhaus', 1.25, 24, { clock: 23.5, wait: 2500 }); await look('einbau-almhuette-nacht', 'almhuette', -1.2, 20, { clock: 23.5 }); await look('stufe2-wohnhuette-nacht', 'wohnhuette', 0.6, 20, { clock: 23.5 });
  // Ausbaustufen aller Betriebe (jede Stufe von vorn) und die Einbauten der weiteren Wirtsgebäude (Wohnhaus, Stall, Stadel, Keller, Sägewerk, Turm, Gasthaus, Sennerei)
  if (!onlyRe || /betrieb|wirt|fenster/.test(only)) {
    const types = await ev(() => { const { Sim, BUILDINGS, Terrain } = ALM, S = Sim.S, out = []; S.unlocked = Object.keys(BUILDINGS).filter(t => BUILDINGS[t].cost && !BUILDINGS[t].future);
      for (const t in BUILDINGS) { const d = BUILDINGS[t]; if (!d.levels || !d.size) continue;
        if (!S.buildings.some(b => b.type === t && !b.host)) { let done = false;
          if (t === 'bruecke') { for (let z = -30; z <= 60 && !done; z += 2) for (const rot of [0, 1]) { const x = Math.round(Terrain.streamX(z)); if (!done && Sim.canPlace(t, x, z, rot).ok) done = !!Sim.place(t, x, z, rot, { free: true, instant: true }); } }
          else for (let r = 14; r < 80 && !done; r += 3) for (let a = 0; a < 6.28 && !done; a += 0.25) { const x = Math.round(-8 + Math.cos(a) * r), z = Math.round(-3 + Math.sin(a) * r); if (Sim.canPlace(t, x, z, 0, { ignoreAlm: true }).ok && !S.buildings.some(b => Math.hypot(b.x - x, b.z - z) < 17)) done = !!Sim.place(t, x, z, 0, { free: true, instant: true }); }
          if (!done) continue; }
        out.push([t, d.levels.length, Math.max(d.size[0], d.size[1]), d.h]); }
      return out; });
    for (const [t, n, size, h] of types) { if (['wohnhuette', 'almhaus', 'almhuette'].includes(t)) continue;
      for (let l = 0; l <= n; l++) { await lvl(t, l); await look(`betrieb-${t}-stufe${l}`, t, t === 'bruecke' ? 1.1 : 0.55, 12 + size * 1.25 + (l ? h * 0.5 : 0), { wait: 900 }); } }
    const WIRT = [['wohnhuette', 1, ['kueche'], 3.6], ['wohnhuette', 2, ['waffenkammer', 'kaesekeller'], 3.6], ['wohnhuette', 2, ['stall', 'sudhuette'], 2.7], ['wohnhuette', 2, ['jagdhuette', 'lager_gaeste'], 3.6], ['wohnhuette', 2, ['huehnerstall', 'raeucherkammer'], 2.7],
      ['stall', 1, ['kammer'], -1.2], ['stall', 2, ['sennerei', 'kammer'], -2.2], ['stall', 2, ['huehnerstall', 'sennerei'], 3.6], ['heustadel', 0, ['kammer'], 1.2], ['heustadel', 0, ['huehnerstall'], 1.2], ['heuschober', 1, ['kammer', 'huehnerstall'], 1.0], ['heuschober', 1, ['lager_gaeste', 'kammer'], -1.0],
      ['kaesekeller', 1, ['sudhuette', 'raeucherkammer'], 0.9], ['kaesekeller', 1, ['raeucherkammer', 'sudhuette'], -0.9], ['holzfaeller', 1, ['waffenkammer'], 3.4], ['holzfaeller', 1, ['kammer'], 2.6], ['wachturm', 1, ['waffenkammer'], 3.5], ['wachturm', 2, ['waffenkammer'], 2.7],
      ['wirtshaus', 2, ['kueche', 'kammer', 'lager_gaeste'], 2.4], ['wirtshaus', 2, ['jagdhuette', 'sudhuette', 'kaesekeller'], -2.4], ['wirtshaus', 1, ['kammer', 'kueche'], 3.6], ['sennerei', 1, ['kammer'], 2.7], ['sennerei', 0, ['kammer'], 3.6], ['kapelle', 1, ['speicher'], -1.3],
      ['almhaus', 2, ['stall', 'sennerei', 'kaesekeller'], 1.25], ['almhaus', 2, ['huehnerstall', 'stall', 'jagdhuette'], -1.3], ['almhaus', 2, ['sudhuette', 'lager_gaeste', 'stall'], 3.3]];
    let wi = 0;
    for (const [host, l, list, az] of WIRT) { const ok = await ev(([host, list]) => ALM.Sim.S.buildings.some(b => b.type === host) && list.every(t => ALM.BUILDINGS[t] && !ALM.BUILDINGS[t].future), [host, list]); if (!ok) continue;
      await lvl(host, l); await annex(host, list); await look(`wirt-${String(wi++).padStart(2, '0')}-${host}${l}-${list.join('+')}`, host, az, host === 'wirtshaus' || host === 'almhaus' ? 27 : host === 'stall' ? 24 : 19, { wait: 900 }); await annex(host, []); }
    // Infofenster: Stichpunkte der nächsten Stufe und aufklappbare Einbau-Auswahl
    for (const [name, type, l] of [['fenster-stall', 'stall', 0], ['fenster-wohnhaus', 'wohnhuette', 1], ['fenster-almhaus', 'almhaus', 1]]) { if (!at(name)) continue; await lvl(type, l);
      const p = await ev(type => { const S = ALM.Sim.S, b = S.buildings.find(b => b.type === type && !b.host); S.res.bretter = 200; S.res.taler = 300; ALM.UI.select({ kind: 'building', ref: b }); return [b.x, b.z]; }, type);
      await set({ clock: 11, cam: { x: p[0], z: p[1], dist: 30, az: 0.6 }, ui: true }); await page.waitForTimeout(500);
      if (await page.$('[data-act="annexlist"]')) { await page.click('[data-act="annexlist"]'); await page.waitForTimeout(300); }
      await shot(name); await ev(() => ALM.UI.select(null)); }
    await ev(() => { document.getElementById('ui').style.display = 'none'; });
  }
  // Tageslicht nach Jahreszeit (laufendes Jahr): gleiche Uhrzeit, Sommer und Winter
  await look('licht-sommer-18uhr', 'almhaus', 0.5, 60, { jahr: true, season: 'sommer', clock: 18, wait: 34000 }); await look('licht-sommer-5uhr', 'almhaus', 0.5, 60, { jahr: true, season: 'sommer', clock: 5.2 }); await look('licht-sommer-12uhr', 'almhaus', 0.5, 60, { jahr: true, season: 'sommer', clock: 12.5 });
  if (!onlyRe || /winter|licht/.test(only)) {
    await look('licht-winter-18uhr', 'almhaus', 0.5, 60, { jahr: true, season: 'winter', clock: 18, wait: 40000 }); await look('licht-winter-5uhr', 'almhaus', 0.5, 60, { jahr: true, season: 'winter', clock: 5.2 }); await look('licht-winter-12uhr', 'almhaus', 0.5, 60, { jahr: true, season: 'winter', clock: 12.5 });
    console.log('env.night Winter 18 Uhr/Sonnenzeiten:', JSON.stringify(await ev(() => [ALM.Sim.nightTo(), ALM.Sim.nightFrom()])));
    await look('einbau-almhaus-winter-rechts', 'almhaus', 1.25, 24, { jahr: true, season: 'winter', clock: 12 }); await look('einbau-almhaus-winter-links', 'almhaus', -1.3, 24, { jahr: true, season: 'winter', clock: 12 }); await look('einbau-almhaus-winter-hinten', 'almhaus', 3.3, 24, { jahr: true, season: 'winter', clock: 12 });
    await look('einbau-almhuette-winter', 'almhuette', -1.2, 20, { jahr: true, season: 'winter', clock: 12 }); await look('einbau-gasthaus-winter', 'wirtshaus', 1.2, 26, { jahr: true, season: 'winter', clock: 12 });
    await look('stufe2-wohnhuette-winter', 'wohnhuette', 0.6, 20, { jahr: true, season: 'winter', clock: 12 }); await look('kaesekeller-winter', 'kaesekeller', 0.2, 16, { jahr: true, season: 'winter', clock: 12 });
    await look('einbau-almhaus-winternacht', 'almhaus', 1.25, 24, { jahr: true, season: 'winter', clock: 22 });
  }
}
// Hanglage: jeder Gebäudetyp (alle Ausbaustufen, mit Einbauten) am steilsten zulässigen Bauplatz, in allen vier Drehungen, von der
// Talseite fotografiert. Dazu die automatische Prüfung Gfx.floaters(): Teile ohne Bodenkontakt und ohne Auflage (Abstand > 0,25 m).
if (mode === 'hang' || mode === 'all') {
  const has = await ev(() => !!ALM.Gfx.floaters);
  await ev(() => { ALM.Sim.S.mode = 'tutorial'; });
  const types = await ev(() => { const B = ALM.BUILDINGS, out = []; for (const t of ['almhaus', 'kapelle', 'heustadel'].concat(Object.keys(B))) if (B[t] && !B[t].future && !B[t].annexOnly && B[t].size && !out.includes(t)) out.push(t); return out; });
  const put = (o) => ev(o => {
    const { Sim, Terrain, BUILDINGS, Gfx, Bus } = ALM, S = Sim.S, def = BUILDINGS[o.type], lim = def.open ? 5 : 2.6;
    const diff = (x, z) => { const r = Sim.rectOf(o.type, x, z, o.rot); let lo = 1e9, hi = -1e9; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const px = r.x0 + (r.x1 - r.x0) * i / 4, pz = r.z0 + (r.z1 - r.z0) * j / 4; if (Terrain.isWater(px, pz) || !Terrain.inPlay(px, pz)) return -1; const h = Terrain.h(px, pz); lo = Math.min(lo, h); hi = Math.max(hi, h); } return hi - lo; };
    let best = null;
    for (const strict of [true, false]) { if (best) break; for (let x = -92; x <= 92; x += 2) for (let z = -92; z <= 92; z += 2) { const d = diff(x, z); if (d < 0 && strict) { if (!Sim.canPlace(o.type, x, z, o.rot).ok) continue; } if (strict ? !Sim.canPlace(o.type, x, z, o.rot).ok : (d < 0 || d > lim || S.buildings.some(b => Math.hypot(b.x - x, b.z - z) < 16))) continue; if (!best || d > best.d) best = { x, z, d }; } }
    if (!best) return null;
    const b = Sim.place(o.type, best.x, best.z, o.rot, { free: true, instant: !o.prog }); if (!b) return null;
    if (o.prog) b.prog = o.prog;
    if (o.lvl) { b.lvl = o.lvl; Bus.emit('building:upgraded', b); }
    for (const t of o.annex || []) { const a = { id: S.nextId++, type: t, x: b.x, z: b.z, rot: b.rot, prog: 1, worker: null, host: b.id }; if (BUILDINGS[t].slots) a.slots = [0.3, 0.8]; S.buildings.push(a); Bus.emit('building:add', a); }
    const e = 5, gx = Terrain.h(b.x + e, b.z) - Terrain.h(b.x - e, b.z), gz = Terrain.h(b.x, b.z + e) - Terrain.h(b.x, b.z - e);
    return { id: b.id, x: b.x, z: b.z, d: +best.d.toFixed(2), az: Math.atan2(-gx, -gz), size: Math.max(def.size[0], def.size[1]), fl: Gfx.floaters ? Gfx.floaters(b.id) : null, raw: Gfx.floaters ? Gfx.floaters(b.id, true) : null };
  }, o);
  const drop = id => ev(id => { const S = ALM.Sim.S; for (const q of S.buildings.filter(q => q.host === id || q.id === id).reverse()) { S.buildings.splice(S.buildings.indexOf(q), 1); ALM.Bus.emit('building:remove', q); } }, id);
  const sum = L => L && L.length ? `${L.length} Teile, größter Abstand ${Math.max(...L.map(f => f.gap)).toFixed(2)} m` : 'nichts';
  let bad = 0, before = 0;
  const run = async (name, o, shots = true) => {
    if (onlyRe && !onlyRe.test(name)) return;
    const r = await put(o); if (!r) { console.log(name.padEnd(34), 'kein Bauplatz gefunden'); return; }
    if (shots) { await set({ clock: 11, cam: { x: r.x, z: r.z, dist: 19 + r.size * 1.2, az: r.az + 0.45 }, tilt: -0.06 }); await page.waitForTimeout(450); await page.screenshot({ path: `${out}/hang-${name}.png` }); }
    if (has) { if (r.raw.length) before++; if (r.fl.length) { bad++; console.log(name.padEnd(34), `Gefälle ${r.d} m – SCHWEBT NOCH: ${sum(r.fl)}`, JSON.stringify(r.fl.slice(0, 4))); } else if (r.raw.length) console.log(name.padEnd(34), `Gefälle ${r.d} m – ohne Ausgleich: ${sum(r.raw)} → jetzt nichts`); }
    await drop(r.id);
  };
  const info = await ev(() => { const B = ALM.BUILDINGS, o = {}; for (const t in B) if (B[t].size) o[t] = { lv: (B[t].levels || []).length, slots: ALM.Sim.prop({ type: t, lvl: (B[t].levels || []).length }, 'annexSlots') || 0, hosts: B[t].annexOf || [] }; return o; });   // Plätze auf höchster Stufe
  for (const t of types) {
    for (let rot = 0; rot < 4; rot++) await run(`${t}-r${rot}`, { type: t, rot });
    for (let l = 1; l <= info[t].lv; l++) for (const rot of [0, 2]) await run(`${t}-stufe${l}-r${rot}`, { type: t, rot, lvl: l });
    const ann = types.filter(a => info[a].hosts.includes(t));
    if (ann.length) for (let rot = 0; rot < 4; rot++) await run(`${t}-einbauten-r${rot}`, { type: t, rot, lvl: info[t].lv, annex: [0, 1, 2].slice(0, Math.max(1, info[t].slots)).map(i => ann[(i + rot * 3) % ann.length]) });   // so viele Einbauten, wie das Haus Plätze hat – über die vier Drehungen kommen alle Arten dran
  }
  for (const t of ['wohnhuette', 'weide', 'almhaus', 'feuerstelle', 'huehnerstall']) if (info[t]) await run(`${t}-rohbau`, { type: t, rot: 1, prog: 0.3 });
  if (has) console.log(`Hanglage: ${before} Fälle schwebten ohne Ausgleich, ${bad} schweben noch.`);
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
