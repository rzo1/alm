// Sichtprüfung des Moduls „nahrung“: node tools/probe-nahrung.mjs <ausgabeordner> [qualität]
// Baut eine Alm mit Fischer- und Jagdhütte auf, macht Screenshots (Hütten, Angeln, Wild, Pirsch, Schuss, Infofenster,
// Bauleiste, Händler) und meldet Konsolenfehler.
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out = '.', q = 'high'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(8000); blaettern(page);
const seen = new Set(); let errors = 0;
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); if (m.type() === 'error') errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1200);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async n => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const ff = (sec, untilSrc) => ev(([sec, untilSrc]) => { const until = untilSrc ? new Function('ALM', 'return ' + untilSrc) : null; for (let i = 0; i < sec * 30; i++) { ALM.Sim.update(1 / 30); if (until && until(ALM)) return i / 30; } return until ? -1 : sec; }, [sec, untilSrc]);

await page.click('[data-m="start"]'); await page.waitForTimeout(1600);
const info = await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const S = ALM.Sim.S; S.mode = 'endless'; ALM.Tutorial.stop();
  S.unlocked = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette', 'fischer', 'jagdhuette']; ALM.UI.setBuildList(S.unlocked);
  S.res.bretter = 99; S.res.taler = 99; S.res.proviant = 300; S.clock = 9;
  const spot = (type, cx, cz) => { for (let r = 0; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (ALM.Sim.canPlace(type, x, z, 0).ok) return [x, z]; } };
  const put = (type, cx, cz, rot = 0) => { const p = spot(type, cx, cz); return ALM.Sim.place(type, p[0], p[1], rot, { free: true, instant: true }); };
  put('wohnhuette', 9, -19); put('wohnhuette', -22, -22);
  const f = put('fischer', 40, 2), j = put('jagdhuette', -46, 26);
  for (let i = 0; i < 1500; i++) ALM.Sim.update(1 / 30);
  return { fischer: [f.x, f.z, f.id], jagd: [j.x, j.z, j.id], why: ALM.Sim.canPlace('fischer', -30, 40, 0).why, wild: ALM.Sim.nahrung.game().length, bach: ALM.Sim.nahrung.fishStock() };
});
console.log('Aufbau', JSON.stringify(info));
const cam = (o, tilt) => ev(([o, tilt]) => { ALM.Gfx.Cam.set(o, true); if (tilt !== undefined) ALM.Gfx.Cam.tilt = ALM.Gfx.Cam.ttilt = tilt; }, [o, tilt]);

// Hütten aus der Nähe
await cam({ x: info.fischer[0], z: info.fischer[1], dist: 26, az: 0.5 }); await page.waitForTimeout(1500); await shot('01-fischerhuette');
await cam({ x: info.jagd[0], z: info.jagd[1], dist: 26, az: 0.6 }); await page.waitForTimeout(1500); await shot('02-jagdhuette');
// Fischer beim Angeln
let t = await ff(400, `ALM.Sim.nahrung.fishers().some(a => a.anim === 'fish' && a.plan[0].t < 6)`);
const fp = await ev(() => { const a = ALM.Sim.nahrung.fishers()[0]; return a && [a.x, a.z, a.status, a.look]; });
console.log('Angeln nach', t, 's', JSON.stringify(fp));
if (fp) { await cam({ x: fp[0], z: fp[1], dist: 17, az: 1.2 }, -0.1); await page.waitForTimeout(2500); await shot('03-angeln'); }
t = await ff(200, `ALM.Sim.nahrung.fishers().some(a => a.carry === 'forelle')`);
const fc = await ev(() => { const a = ALM.Sim.nahrung.fishers()[0]; return a && [a.x, a.z]; });
if (fc) { await cam({ x: fc[0], z: fc[1], dist: 15, az: 0.4 }, -0.1); await page.waitForTimeout(1200); await shot('04-fang'); }
// Wild am Waldrand
const gp = await ev(() => { const g = ALM.Sim.nahrung.game().find(g => !g.hold) || ALM.Sim.nahrung.game()[0]; ALM.Sim.nahrung.spawnGame(1, { x: g.x + 3, z: g.z + 2, kind: 'gams', rad: 3 }); ALM.Sim.nahrung.spawnGame(1, { x: g.x - 3, z: g.z + 3, kind: 'reh', rad: 3 }); return [g.x, g.z]; });
await cam({ x: gp[0], z: gp[1], dist: 20, az: 0.8 }, 0); await page.waitForTimeout(2500); await shot('05-wild');
// Nahaufnahme der Modelle auf freier Wiese (Reh äsend, Gämse sichernd, eines flüchtend)
const cu = await ev(() => { const N = ALM.Sim.nahrung, a = N.spawnGame(1, { x: 14, z: 60, kind: 'reh', rad: 0 })[0], b = N.spawnGame(1, { x: 17, z: 61.5, kind: 'gams', rad: 0 })[0], c = N.spawnGame(1, { x: 11.5, z: 62, kind: 'reh', rad: 0 })[0];
  a.hd = 2.2; a.anim = 'graze'; a.t = 99; b.hd = 0.9; b.anim = 'idle'; b.t = 99; c.hd = 1.5; c.anim = 'walk'; c.state = 'walk'; c.tx = c.x + 6; c.tz = c.z + 1; return [a.x, a.z, [a.id, b.id, c.id]]; });
await cam({ x: cu[0] + 0.5, z: cu[1], dist: 14, az: 0.5 }, -0.22); await page.waitForTimeout(1400); await shot('05b-wild-nah');
await ev(ids => { for (const g of ALM.Sim.S.game.slice()) if (ids.includes(g.id)) { ALM.Sim.S.game.splice(ALM.Sim.S.game.indexOf(g), 1); } }, cu[2]);
await ev(() => { const g = ALM.Sim.nahrung.game()[0]; ALM.UI.select({ kind: 'game', ref: g }); }); await page.waitForTimeout(400); await shot('06-wild-info'); await ev(() => ALM.UI.select(null));
// Pirsch, Anlegen, Schuss
t = await ff(600, `ALM.Sim.nahrung.hunters().some(a => a.anim === 'aim')`);
const hp = await ev(() => { const a = ALM.Sim.nahrung.hunters()[0]; return a && [a.x, a.z, a.status, a.look]; });
console.log('Anlegen nach', t, 's', JSON.stringify(hp));
if (hp) {
  await cam({ x: hp[0], z: hp[1], dist: 19, az: 2.2 }, 0); await page.waitForTimeout(700); await shot('07-anlegen');
  await page.waitForFunction(() => ALM.Sim.S.stats.hunted >= 1 || ALM.Sim.nahrung.hunters()[0].anim !== 'aim', null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(80); await shot('08-schuss');
  t = await ff(300, `ALM.Sim.nahrung.hunters().some(a => a.carry === 'wildbret')`);
  const hc = await ev(() => { const a = ALM.Sim.nahrung.hunters()[0]; return [a.x, a.z, a.status]; });
  console.log('Wildbret nach', t, 's', JSON.stringify(hc));
  await cam({ x: hc[0], z: hc[1], dist: 18, az: 0.5 }, 0); await page.waitForTimeout(1200); await shot('09-wildbret');
}
// Infofenster, Bauleiste, Bauvorschau fern vom Bach, Händler
await ev(id => ALM.UI.select({ kind: 'building', ref: ALM.Sim.getB(id) }), info.fischer[2]); await cam({ x: info.fischer[0], z: info.fischer[1], dist: 40, az: 0.5 }, 0); await page.waitForTimeout(600); await shot('10-info-fischer');
await ev(id => ALM.UI.select({ kind: 'building', ref: ALM.Sim.getB(id) }), info.jagd[2]); await cam({ x: info.jagd[0], z: info.jagd[1], dist: 40 }); await page.waitForTimeout(600); await shot('11-info-jagd');
await ev(() => ALM.UI.select(null));
await cam({ x: 0, z: 10, dist: 60 }); if (!(await page.locator('[data-build="fischer"]').count())) await page.click('.bb-tab[data-cat="nahrung"]'); await page.click('[data-build="fischer"]'); await page.mouse.move(600, 420); await page.waitForTimeout(500); await shot('12-bauplatz-fern');
console.log('Bauhinweis:', await ev(() => document.querySelector('#place-hint').textContent));
await page.keyboard.press('Escape');
await ev(() => { ALM.Sim.S.res.forelle = 12; ALM.Sim.S.res.wildbret = 6; ALM.Sim.spawnTrader(); }); await ff(200, `ALM.Sim.S.flags.traderArrived`);
await ev(() => ALM.UI.openTrade()); await page.waitForTimeout(500); await shot('13-handel');
await page.click('[data-sell="forelle:5"]'); await page.click('[data-sell="wildbret:1"]');
console.log('nach Verkauf:', await ev(() => JSON.stringify([ALM.Sim.S.res.forelle, ALM.Sim.S.res.wildbret, ALM.Sim.S.stats['sold.forelle'], ALM.Sim.S.stats['sold.wildbret']])));
await ev(() => ALM.UI.closeModal());
// Regen am Bach (Fische springen), Übersicht, Speichern/Laden
await ev(() => { ALM.Sim.setWeather('rain', 999); const w = ALM.Sim.S.weather; w.cover = 0.9; w.rain = 0.6; w.dark = 0.45; ALM.Sim.nahrung.setFish(4); });
await cam({ x: 46, z: 4, dist: 20, az: 0.3 }, -0.1); await page.waitForTimeout(3000); await shot('14-regen-bach');
await cam({ x: await ev(() => ALM.Terrain.streamX(8)), z: 8, dist: 14, az: 0.3 }, -0.05); await page.waitForTimeout(800);
await ev(() => { for (const z of [5, 8, 11]) ALM.Bus.emit('nahrung:jump', ALM.Terrain.streamX(z) + (z - 8) * 0.2, z); }); await page.waitForTimeout(260); await page.screenshot({ path: `${out}/14b-fischsprung.png` }); console.log('shot 14b-fischsprung');
await ev(() => ALM.Sim.setWeather('clear'));
const before = await ev(() => { ALM.Game.save(true); const S = ALM.Sim.S; return JSON.stringify([S.game.length, S.fish.map(f => f.n).join(''), S.res.forelle]); });
await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await page.waitForTimeout(800);
await page.click('[data-m="continue"]'); await page.waitForTimeout(2200);
const after = await ev(() => { const S = ALM.Sim.S; return JSON.stringify([S.game.length, S.fish.map(f => f.n).join(''), S.res.forelle]); });
console.log('Speichern/Laden: vor', before, 'nach', after, before === after ? 'OK' : 'ABWEICHUNG');
await cam({ x: 0, z: 0, dist: 120, az: 0.4 }); await page.waitForTimeout(1500); await shot('15-uebersicht');
const perf = await ev(() => new Promise(res => { let n = 0, lt = performance.now(); const t0 = lt; const f = () => { const t = performance.now(); n++; if (t - t0 > 2000) res({ fps: n / 2, info: ALM.Gfx.info() }); else requestAnimationFrame(f); }; f(); }));
console.log('fps', perf.fps.toFixed(1), JSON.stringify(perf.info));
console.log(errors ? `FEHLER in der Konsole: ${errors}` : 'keine Konsolenfehler');
await browser.close();
process.exit(errors ? 1 : 0);
