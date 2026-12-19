// Sichtprüfung des Kampfmoduls im Browser: node tools/probe-kampf.mjs <outdir> [desktop|touch] [qualität]
// Baut eine fertige Alm auf, bietet die Knechte auf, prüft die Bedienung (Auswahl, Rahmen, Rechtsklick, Kamera unverändert)
// und macht Bilder von Wölfen, Viehdieben und Söldnern. Vorher: node build.mjs
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out, scen = 'desktop', q = 'high'] = process.argv.slice(2);
const mobile = scen === 'touch' || scen === 'hoch';   // touch = Handy quer (844×390), hoch = Handy hochkant (390×844), notebook = 1280×720
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext(mobile ? { viewport: scen === 'hoch' ? { width: 390, height: 844 } : { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: scen === 'notebook' ? { width: 1280, height: 720 } : { width: 1440, height: 810 } });
const page = await ctx.newPage(); page.setDefaultTimeout(8000); blaettern(page);
const seen = new Set(); let errors = 0;
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); if (m.type() === 'error') errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1200);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async n => { await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
let bad = 0;
const check = (label, ok, extra = '') => { console.log(ok ? 'ok  ' : 'FEHL', label, extra); if (!ok) bad++; };
const ff = sec => ev(n => { for (let i = 0; i < n * 30; i++) ALM.Sim.update(1 / 30); }, sec);
const scr = (x, z, dy = 1) => ev(([x, z, dy]) => { const p = ALM.Gfx.toScreen(x, ALM.Terrain.h(x, z) + dy, z); return [p.x, p.y]; }, [x, z, dy]);
const wehr = () => ev(() => ALM.Sim.kampf.wehr().map(a => ({ id: a.id, x: a.x, z: a.z, mode: a.duty.mode, arm: a.duty.arm })));
const selN = () => ev(() => { const s = ALM.UI.selection; return s && s.kind === 'wehr' ? s.ref.ids.length : 0; });

await (mobile ? page.tap('[data-m="start"]') : page.click('[data-m="start"]')); await page.waitForTimeout(1700);
await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const S = ALM.Sim.S; S.unlocked = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette', 'waffenkammer', 'wachturm'];
  S.mode = 'endless'; S.kampf.next = 1e9; ALM.Tutorial.stop(); S.res.bretter = 99; S.res.taler = 300; S.res.gewehr = 3; S.res.munition = 60;
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['wohnhuette', -26, 32, 0], ['holzfaeller', -42, -4, 1], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0],
    ['kaesekeller', 2, -30, 0], ['sudhuette', 17, 20, 3], ['waffenkammer', -24, 6, 0], ['wachturm', 14, 30, 0]]) ALM.Sim.place(t, x, z, r, { free: true, instant: true });
  for (let i = 0; i < 3600; i++) ALM.Sim.update(1 / 30);
  const st = ALM.Sim.builtOf('stall')[0]; for (let i = 0; i < 5; i++) ALM.Sim.buyCow(st.id);
  for (let i = 0; i < 4200; i++) ALM.Sim.update(1 / 30);
  S.clock = 11; ALM.UI.setBuildList(S.unlocked); ALM.Gfx.Cam.set({ x: -6, z: 14, dist: 62, az: 0.5 }, true);
});
await page.waitForTimeout(900);
console.log('Bewohner', await ev(() => ALM.Sim.S.agents.map(a => `${a.name}:${a.status}`).join(' | ')));
check('Wächter steht auf dem Turm', await ev(() => ALM.Sim.S.agents.some(a => a.onTower)));
await shot(scen + '-01-alm');

if (!mobile) {
  // Waffenkammer: Infofenster und „Alle aufbieten“
  await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('waffenkammer')[0] })); await page.waitForTimeout(400);
  await shot('desktop-02-waffenkammer');
  await page.click('[data-act="kMusterAll"]'); await page.waitForTimeout(400);
  let w = await wehr();
  check('Alle aufbieten', w.length >= 4, `${w.length} Wehrleute, Waffen: ${w.map(a => a.arm).join(',')}`);
  check('drei Gewehre ausgegeben', w.filter(a => a.arm === 'gewehr').length === 3);
  // G wählt alle, Rechtsklick schickt sie los
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  await page.keyboard.press('g'); await page.waitForTimeout(200);
  check('G wählt alle Wehrleute', await selN() === w.length, String(await selN()));
  await page.mouse.click(700, 470, { button: 'right' }); await page.waitForTimeout(250);
  w = await wehr(); check('Rechtsklick auf den Boden = Bewegungsbefehl', w.every(a => a.mode === 'move'));
  check('Auswahl bleibt nach dem Befehl', await selN() === w.length);
  await page.waitForTimeout(350); await shot('desktop-03-befehl');
  await ff(25); await page.waitForTimeout(500);
  w = await wehr(); check('alle angekommen (Wachmodus)', w.every(a => a.mode === 'guard'));
  await shot('desktop-04-aufstellung');
  // Kamera: Rechts-Ziehen dreht weiterhin, Links-Ziehen auf der Wiese verschiebt weiterhin
  const cam0 = await ev(() => [ALM.Gfx.Cam.taz, ALM.Gfx.Cam.tx, ALM.Gfx.Cam.tz]);
  await page.mouse.move(900, 300); await page.mouse.down({ button: 'right' }); await page.mouse.move(1000, 320, { steps: 5 }); await page.mouse.up({ button: 'right' }); await page.waitForTimeout(200);
  const cam1 = await ev(() => [ALM.Gfx.Cam.taz, ALM.Gfx.Cam.tx, ALM.Gfx.Cam.tz]);
  check('Rechts-Ziehen dreht die Kamera und gibt keinen Befehl', Math.abs(cam1[0] - cam0[0]) > 0.2 && (await wehr()).every(a => a.mode === 'guard'));
  await ev(a => ALM.Gfx.Cam.set({ az: a }, true), cam0[0]);
  await page.mouse.move(330, 300); await page.mouse.down(); await page.mouse.move(430, 350, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(200);
  const cam2 = await ev(() => [ALM.Gfx.Cam.taz, ALM.Gfx.Cam.tx, ALM.Gfx.Cam.tz]);
  check('Links-Ziehen verschiebt die Karte', Math.hypot(cam2[1] - cam1[1], cam2[2] - cam1[2]) > 2 && await selN() === w.length);
  await ev(c => ALM.Gfx.Cam.set({ x: c[1], z: c[2] }, true), cam0); await page.waitForTimeout(300);
  // Klick auf einen Wehrmann, Umschalt+Klick, Auswahlrahmen
  w = await wehr();
  let p = await scr(w[0].x, w[0].z); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(200);
  check('Klick wählt einen Wehrmann', await selN() === 1);
  await shot('desktop-05-einzeln');
  p = await scr(w[1].x, w[1].z); await page.keyboard.down('Shift'); await page.mouse.click(p[0], p[1]); await page.keyboard.up('Shift'); await page.waitForTimeout(200);
  check('Umschalt+Klick nimmt einen dazu', await selN() === 2, String(await selN()));
  await page.keyboard.press('Escape'); await page.waitForTimeout(150); check('Esc hebt die Auswahl auf', await selN() === 0);
  const pts = []; for (const a of w) pts.push(await scr(a.x, a.z));
  const xa = Math.min(...pts.map(q => q[0])) - 30, xb = Math.max(...pts.map(q => q[0])) + 30, ya = Math.min(...pts.map(q => q[1])) - 30, yb = Math.max(...pts.map(q => q[1])) + 30;
  await page.keyboard.down('Shift'); await page.mouse.move(xa, ya); await page.mouse.down(); await page.mouse.move((xa + xb) / 2, (ya + yb) / 2, { steps: 4 }); await page.mouse.move(xb, yb, { steps: 4 });
  await shot('desktop-06-rahmen'); await page.mouse.up(); await page.keyboard.up('Shift'); await page.waitForTimeout(200);
  check('Auswahlrahmen (Umschalt+Ziehen) wählt alle', await selN() === w.length, String(await selN()));
  const cam3 = await ev(() => [ALM.Gfx.Cam.tx, ALM.Gfx.Cam.tz]);
  check('Rahmen verschiebt die Karte nicht', Math.hypot(cam3[0] - cam0[1], cam3[1] - cam0[2]) < 0.5);
  await page.keyboard.press('Escape');
  p = await scr(w[0].x, w[0].z); await page.mouse.move(p[0], p[1]); await page.mouse.down(); await page.mouse.move(p[0] + 60, p[1] + 40, { steps: 4 }); await page.mouse.move(xb, yb, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(200);
  check('Rahmen durch Ziehen ab einem Wehrmann', await selN() >= 1, String(await selN()));
  // Söldner am Tag: Rechtsklick auf einen Feind = Angriff
  await page.keyboard.press('g');
  await ev(() => { ALM.Sim.kampf.spawn('soeldner', 5, { x: 4, z: 46 }); ALM.Gfx.Cam.set({ x: 0, z: 34, dist: 58 }, true); }); await page.waitForTimeout(500);
  const f = await ev(() => { const f = ALM.Sim.S.foes[0]; return [f.id, f.x, f.z]; });
  p = await scr(f[1], f[2]); await page.mouse.click(p[0], p[1], { button: 'right' }); await page.waitForTimeout(200);
  w = await wehr(); check('Rechtsklick auf einen Feind = Angriffsbefehl', w.some(a => a.mode === 'attack'), w.map(a => a.mode).join(','));
  await page.waitForTimeout(1800); await shot('desktop-07-soeldner');
  await ev(() => { const f = ALM.Sim.S.foes[0]; ALM.Gfx.Cam.set({ x: f.x, z: f.z - 4, dist: 24, az: 0.9 }, true); }); await page.waitForTimeout(2500); await shot('desktop-08-gefecht-nah');
  p = await ev(() => { const f = ALM.Sim.S.foes[0]; const p = ALM.Gfx.toScreen(f.x, ALM.Terrain.h(f.x, f.z) + 1.2, f.z); return [p.x, p.y]; });
  await page.keyboard.press('Escape'); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(300); await shot('desktop-09-feind-info');
  await ff(60); await page.waitForTimeout(600); await shot('desktop-10-nach-gefecht');
  console.log('Stand:', await ev(() => JSON.stringify({ foes: ALM.Sim.S.foes.length, wehr: ALM.Sim.kampf.wehr().length, mun: ALM.Sim.S.res.munition, taler: Math.floor(ALM.Sim.S.res.taler), tot: ALM.Sim.stat('kampf.gefallen'), erlegt: ALM.Sim.stat('kampf.soeldner') })));
  await ff(200);
  // Nacht: Wölfe an der Weide
  await ev(() => { const S = ALM.Sim.S; ALM.Sim.kampf.dismiss('all'); S.clock = 22.5; ALM.Sim.kampf.spawn('wolf', 4, { x: 44, z: -34 }); ALM.Gfx.Cam.set({ x: 34, z: -24, dist: 34, az: 0.6 }, true); });
  await page.waitForTimeout(2500); await shot('desktop-11-woelfe-nacht');
  await ev(() => { const f = ALM.Sim.S.foes[0]; if (f) ALM.Gfx.Cam.set({ x: f.x, z: f.z, dist: 15, az: 1.2 }, true); }); await page.waitForTimeout(700); await shot('desktop-12-wolf-nah');
  await ev(() => { ALM.Sim.S.clock = 12; const f = ALM.Sim.S.foes[0]; if (f) ALM.Gfx.Cam.set({ x: f.x, z: f.z, dist: 14, az: 1.2 }, true); }); await page.waitForTimeout(900); await shot('desktop-13-wolf-tag');
  await ff(120);
  // Viehdieb, Wachturm, Bauleiste
  await ev(() => { ALM.Sim.kampf.spawn('dieb', 2, { x: 20, z: 38, from: 'pfad' }); ALM.Gfx.Cam.set({ x: 16, z: 32, dist: 26, az: 0.2 }, true); });
  await page.waitForTimeout(1500); await shot('desktop-14-diebe-turm');
  await ff(90);
  await ev(() => { ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('wachturm')[0] }); document.getElementById('toasts').innerHTML = ''; ALM.Gfx.Cam.set({ x: 14, z: 30, dist: 30, az: 0.7 }, true); ALM.Gfx.Cam.lift = ALM.Gfx.Cam.tlift = 4; }); await page.waitForTimeout(900); await shot('desktop-15-wachturm'); await ev(() => { ALM.Gfx.Cam.tlift = 0; });
  await ev(() => { ALM.UI.select(null); ALM.Gfx.Cam.set({ x: -24, z: 8, dist: 20, az: 0.5 }, true); }); await page.waitForTimeout(900); await shot('desktop-16-waffenkammer-nah');
  // ---- Feindarten als Register: eine angemeldete und eine unbekannte Art dürfen die Ansicht nicht zum Absturz bringen ----
  await ff(60);
  await ev(() => {
    const S = ALM.Sim.S, K = ALM.BALANCE.kampf; S.foes.length = 0; S.kampf.packs = {}; S.clock = 11;
    K.foes.baer = { name: 'Bär', plural: ['Bär', 'Bären'], akk: 'einen Bären', hp: 90, dmg: 12, range: 2, cd: 1.5, speed: 3.5, ai: 'wolf', via: 'wald', beast: true, scares: true, model: 'wolf', sub: 'Brummt', states: { main: 'Sucht Honig' } };
    ALM.Sim.kampf.spawn('baer', 1, { x: -2, z: 30 });
    S.foes.push({ id: S.nextId++, kind: 'drache', x: 2, z: 32, hd: 0, hp: 900, max: 900, state: 'main', pack: 999, anim: 'idle' });
    ALM.Gfx.Cam.set({ x: 0, z: 30, dist: 26, az: 0.3 }, true);
  });
  await page.waitForTimeout(900);
  const hudTxt = await ev(() => document.getElementById('kampf-status').textContent);
  check('Statuszeile nennt angemeldete und unbekannte Feindarten', /Bär/.test(hudTxt) && /Eindringling/.test(hudTxt), hudTxt);
  await ev(() => ALM.UI.select({ kind: 'foe', ref: ALM.Sim.S.foes.find(f => f.kind === 'drache') })); await page.waitForTimeout(300);
  check('Infofenster einer unbekannten Feindart', /Eindringling/.test(await ev(() => document.getElementById('info').textContent)));
  await shot('desktop-18-feindarten');
  await ev(() => { ALM.UI.select(null); for (const f of ALM.Sim.S.foes) ALM.Sim.kampf.hurtFoe(f, 999); }); await ff(3);
  check('unbekannte Feinde lassen sich erlegen', await ev(() => ALM.Sim.S.foes.length === 0));

  // ---- Sturmläuten bei Nacht: echter Klick auf den Alarmknopf ----
  await ev(() => { ALM.Sim.kampf.dismiss('all'); ALM.Sim.S.clock = 23; ALM.Sim.S.kampf.next = 1e9; });
  await ff(40); await page.waitForTimeout(500);
  const asleep = await ev(() => ALM.Sim.S.agents.filter(a => a.asleep).length);
  check('nachts schlafen (fast) alle', asleep >= 5, String(asleep));
  check('Alarmknopf sitzt im Andockbereich und im Bild', await ev(() => { const b = document.getElementById('kampf-alarm'), r = b.getBoundingClientRect(), d = document.getElementById('dock-left'); return (!d || d.contains(b)) && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
  check('Alarmknopf ist sichtbar', await ev(() => { const b = document.getElementById('kampf-alarm'); return !!b && !b.classList.contains('hidden') && /Sturm läuten/.test(b.textContent) && b.getBoundingClientRect().width > 20; }));
  await ev(() => ALM.Sim.kampf.spawn('wolf', 2, { warn: 60 })); await page.waitForTimeout(500);
  check('bei Gefahr blinkt der Knopf', await ev(() => document.getElementById('kampf-alarm').classList.contains('blink')));
  await shot('desktop-19-nacht-alarmknopf');
  await page.click('#kampf-alarm'); await page.waitForTimeout(400);
  w = await wehr();
  check('Klick auf „Sturm läuten“ weckt und bietet alle auf', w.length >= 5 && await ev(() => ALM.Sim.kampf.wehr().every(a => !a.asleep) && !ALM.Sim.kampf.wehr().some(a => a.base === 'vroni')), `${w.length} Wehrleute`);
  check('Knopf zeigt jetzt „Entwarnung“', /Entwarnung/.test(await ev(() => document.getElementById('kampf-alarm').textContent)));
  await page.click('#kampf-roster'); await page.waitForTimeout(300);
  check('Wehr-Übersicht listet alle Wehrfähigen', await ev(() => document.querySelectorAll('#modal-box [data-kwho]').length) >= 5);
  await shot('desktop-20-wehr-uebersicht');
  await page.click('#modal-box [data-kwho]'); await page.waitForTimeout(300);
  check('einzeln entlassen in der Übersicht', (await wehr()).length === w.length - 1);
  await page.click('#modal-box [data-k="close"]'); await page.waitForTimeout(200);

  await ev(() => { ALM.Sim.S.kampf.pending = null; window.__l = []; window.addEventListener('keydown', e => window.__l.push([e.key, e.target.tagName, ALM.Game.state, ALM.UI.modal, ALM.UI.dialogOpen(), !!ALM.Game.placing, e.ctrlKey, e.metaKey, ALM.Sim.kampf.alarmed()]), true); }); await page.keyboard.press('l'); await page.waitForFunction(() => ALM.Sim.kampf.wehr().length === 0, null, { timeout: 4000 }).catch(() => {});
  check('Taste L gibt Entwarnung', (await wehr()).length === 0, await ev(() => JSON.stringify([ALM.Sim.kampf.alarmed(), ALM.Sim.kampf.wehr().length, ALM.UI.modal, ALM.Game.state, ALM.UI.dialogOpen(), ALM.Sim.S.foes.length, window.__l, [...document.querySelectorAll('#toasts > *')].map(t => t.textContent).slice(-3)])));
  await ev(() => { ALM.Sim.S.clock = 23; }); await ff(45);
  check('nach der Entwarnung schlafen sie wieder', await ev(() => ALM.Sim.S.agents.filter(a => a.asleep).length) >= 5);
  await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('kapelle')[0] })); await page.waitForTimeout(300);
  check('Kapelle: Knopf „Sturm läuten“ im Infofenster', await ev(() => !!document.querySelector('#info [data-act="kAlarm"]')));
  await ev(() => { if (!ALM.Sim.builtOf('wachturm').length) ALM.Sim.place('wachturm', 14, 30, 0, { free: true, instant: true }); });   // falls er im Gefecht abgebrannt ist
  await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('wachturm')[0] })); await page.waitForSelector('#info [data-act="kSturmOn"]');
  await page.click('#info [data-act="kSturmOn"]'); await page.waitForTimeout(200);
  check('Wachturm: „selbst Sturm läuten“ lässt sich einschalten', await ev(() => ALM.Sim.builtOf('wachturm')[0].sturm === true));
  await ev(() => { ALM.Sim.builtOf('wachturm')[0].sturm = false; ALM.UI.select(null); ALM.Sim.S.clock = 10; }); await ff(30);

  // ---- Adler: anklickbar, Schützen holen ihn herunter ----
  if (await ev(() => !!ALM.Sim.hof)) {
    await ev(() => { const S = ALM.Sim.S; S.res.munition = 60; S.res.gewehr = 3; const st = ALM.Sim.place('huehnerstall', 0, 40, 0, { free: true, instant: true }); for (let i = 0; i < 3; i++) ALM.Sim.hof.addHen(st.id);
      ALM.Sim.kampf.muster('all'); ALM.Sim.kampf.order(ALM.Sim.kampf.wehr().map(a => a.id), { move: [2, 48] }); });
    await ff(20);
    await ev(() => { ALM.BALANCE.kampf.eagle.circle = 0; ALM.BALANCE.kampf.eagle.dive = 0; for (const a of ALM.Sim.S.agents) if (a.duty) a.duty.cd = 999; ALM.Sim.hof.eagle({ x: 0, z: 44, warn: 1e6 }); ALM.Gfx.Cam.set({ x: 0, z: 44, dist: 60, az: 0.3 }, true); });
    await ff(8); await ev(() => { ALM.Game.setSpeed(0); const e = ALM.Sim.S.eagle; document.getElementById('toasts').innerHTML = ''; ALM.Gfx.Cam.set({ x: e.x, z: e.z + 8, dist: 80, az: 0.3 }, true); }); await page.waitForTimeout(900);
    const pe = await ev(() => { const e = ALM.Sim.S.eagle, p = ALM.Gfx.toScreen(e.x, e.y, e.z); return [p.x, p.y]; });
    await page.mouse.click(pe[0], pe[1]); await page.waitForTimeout(300);
    check('Klick auf den Adler wählt ihn an', /Adler/.test(await ev(() => document.getElementById('info').textContent)) && await ev(() => !!document.querySelector('#info [data-act="kEagle"]')));
    await shot('desktop-18b-adler');
    await ev(() => { ALM.BALANCE.kampf.eagle.circle = 1; for (const a of ALM.Sim.S.agents) if (a.duty) a.duty.cd = 0; });
    await page.click('#info [data-act="kEagle"]'); await ev(() => ALM.Game.setSpeed(1)); await ff(3); await page.waitForTimeout(1200);
    check('Schützen holen den Adler herunter oder vertreiben ihn', await ev(() => !ALM.Sim.hof.eagleState()), await ev(() => JSON.stringify([ALM.Sim.stat('hof.adler'), ALM.Sim.S.res.munition])));
    await shot('desktop-18c-adler-getroffen');
    await ev(() => { ALM.BALANCE.kampf.eagle.circle = 0.14; ALM.BALANCE.kampf.eagle.dive = 0.4; ALM.UI.select(null); });
  }

  // ---- Streife: per echten Klicks festlegen, Linie im Bild, vorgefertigter Weg, Wehr-Übersicht ----
  await ev(() => { const S = ALM.Sim.S; S.clock = 10; S.kampf.next = 1e9; S.foes.length = 0; S.kampf.packs = {}; S.kampf.pending = null; ALM.Sim.kampf.muster('all'); ALM.Sim.kampf.order(ALM.Sim.kampf.wehr().map(a => a.id), { move: [-8, 34] }); ALM.Gfx.Cam.set({ x: -6, z: 38, dist: 52, az: 0.2 }, true); document.getElementById('toasts').innerHTML = ''; });
  await ff(25); await page.waitForTimeout(500);
  await ev(() => { ALM.UI.closeModal(); ALM.UI.select(null); }); await page.keyboard.press('g'); await page.waitForTimeout(250);
  const nSel = await selN(); check('Wehrleute für die Streife ausgewählt', nSel >= 3, String(nSel));
  check('Auswahlfenster bietet „Streife festlegen“ und fertige Wege', await ev(() => !!document.querySelector('#info [data-act="kPatrol"]') && !!document.querySelector('#info [data-act="kPre_alm"]')));
  await page.keyboard.press('p'); await page.waitForTimeout(250);
  check('P öffnet die Leiste „Streife festlegen“', await ev(() => { const b = document.getElementById('kampf-patrolbar'), r = b.getBoundingClientRect(); return !b.classList.contains('hidden') && r.width > 50 && r.left >= 0 && r.bottom <= innerHeight; }));
  for (const q of [[-14, 32], [0, 32], [0, 42], [-14, 42]]) { const c = await scr(q[0], q[1], 0); await page.mouse.click(c[0], c[1]); await page.waitForTimeout(450); }
  check('vier Wegpunkte gesetzt, die Auswahl bleibt', /4 Punkte/.test(await ev(() => document.getElementById('kampf-patrolbar').textContent)) && await selN() === nSel);
  await page.waitForTimeout(300); await shot('desktop-20b-streife-festlegen');
  await page.mouse.click(700, 300, { button: 'right' }); await page.waitForTimeout(400);
  let pat = await ev(() => ALM.Sim.kampf.patrol.list().map(p => ({ id: p.id, n: p.pts.length, loop: p.loop, m: p.members.length, name: p.name })));
  check('Rechtsklick schließt ab: Streife mit vier Punkten und allen Ausgewählten', pat.length === 1 && pat[0].n === 4 && pat[0].loop && pat[0].m === nSel, JSON.stringify(pat));
  check('die Leiste ist wieder zu', await ev(() => document.getElementById('kampf-patrolbar').classList.contains('hidden')));
  await ff(75); await page.waitForTimeout(700);
  check('sie gehen Streife und verteilen sich', await ev(() => { const w = ALM.Sim.kampf.wehr(); let min = 1e9; for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) min = Math.min(min, Math.hypot(w[i].x - w[j].x, w[i].z - w[j].z)); return w.some(a => /Streife|Umschau/.test(a.status)) && min > 0.9 && Math.max(...w.map(a => Math.hypot(a.x - w[0].x, a.z - w[0].z))) > 12; }), await ev(() => ALM.Sim.kampf.wehr().map(a => a.status).join(' | ')));
  await shot('desktop-20c-streife-unterwegs');
  await ev(() => document.querySelector('#info [data-act="kPShift_nacht"]').scrollIntoView()); await page.click('#info [data-act="kPShift_nacht"]'); await page.waitForTimeout(300);
  check('Dienstplan im Auswahlfenster: bei Nacht', await ev(() => ALM.Sim.kampf.patrol.list()[0].shift) === 'nacht');
  await ff(60);
  check('am Tag ruht die Nachtstreife', await ev(() => ALM.Sim.kampf.patrol.onDuty(ALM.Sim.kampf.patrol.list()[0]).length === 0 && ALM.Sim.S.agents.filter(a => a.duty && a.duty.k === 'ruhe').length >= 3));
  await page.click('#kampf-roster').catch(async () => { await ev(() => document.getElementById('kampf-roster').click()); }); await page.waitForTimeout(400);
  check('Wehr-Übersicht zeigt Streifen und Zuteilung', await ev(() => !!document.querySelector('#modal-box .kampf-pat') && document.querySelectorAll('#modal-box select[data-kpat]').length >= 3));
  await shot('desktop-20d-streifen-uebersicht');
  await page.click('#modal-box [data-k$=":shift:immer"]'); await page.waitForTimeout(250);
  check('Dienstplan in der Übersicht ändern', await ev(() => ALM.Sim.kampf.patrol.list()[0].shift) === 'immer');
  await page.selectOption('#modal-box select[data-kpat]', '0'); await page.waitForTimeout(250);
  check('Zuteilung in der Übersicht ändern', await ev(() => ALM.Sim.kampf.patrol.list()[0].members.length) === nSel - 1);
  await page.click('#modal-box [data-k$=":x:1"]'); await page.waitForTimeout(250);
  check('Streife auflösen', await ev(() => ALM.Sim.kampf.patrol.list().length) === 0);
  await page.click('#modal-box [data-k="close"]'); await page.waitForTimeout(200);
  await ff(10); await page.keyboard.press('g'); await page.waitForTimeout(250);
  await ev(() => document.querySelector('#info [data-act="kPre_alm"]').scrollIntoView()); await page.click('#info [data-act="kPre_alm"]'); await page.waitForTimeout(400);
  pat = await ev(() => ALM.Sim.kampf.patrol.list().map(p => ({ n: p.pts.length, name: p.name })));
  check('Knopf „Um die Alm“ richtet einen Rundweg ein', pat.length === 1 && pat[0].n >= 6 && pat[0].name === 'Um die Alm', JSON.stringify(pat));
  await ev(() => { ALM.UI.select(ALM.UI.selection); ALM.Gfx.Cam.set({ x: -8, z: 0, dist: 150, az: 0.2 }, true); }); await page.waitForTimeout(900); await shot('desktop-20e-streife-um-die-alm');
  await ev(() => { ALM.Sim.kampf.patrol.clear(ALM.Sim.kampf.patrol.list()[0].id); ALM.Sim.kampf.dismiss('all'); ALM.UI.select(null); });

  // ---- Palisade: Linie ziehen, Tor setzen ----
  await ev(() => { const S = ALM.Sim.S; S.res.bretter = 99; if (!S.unlocked.includes('palisade')) S.unlocked.push('palisade', 'tor'); ALM.UI.setBuildList(S.unlocked); ALM.Gfx.Cam.set({ x: -6, z: 44, dist: 44, az: 0.2 }, true); ALM.Game.startPlacing('palisade'); });
  await page.waitForTimeout(500);
  let pa = await scr(-14, 38, 0), pb = await scr(2, 38, 0), pc = await scr(2, 50, 0);
  await page.mouse.move(pa[0], pa[1]); await page.mouse.down(); await page.mouse.move((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, { steps: 4 }); await page.mouse.move(pb[0], pb[1], { steps: 4 });
  await page.waitForTimeout(200); await shot('desktop-21-palisade-ziehen');
  check('Kostenanzeige beim Ziehen', /Stück/.test(await ev(() => document.getElementById('kampf-line').textContent)));
  await page.mouse.up(); await page.waitForTimeout(300);
  let nw = await ev(() => ALM.Sim.S.buildings.filter(b => b.type === 'palisade').length);
  check('Linie ziehen setzt mehrere Wandstücke', nw >= 7, String(nw));
  check('Kosten je Stück', await ev(() => ALM.Sim.S.res.bretter) === 99 - nw);
  check('die Karte wurde dabei nicht verschoben, Baumodus bleibt', await ev(() => !!ALM.Game.placing && ALM.Game.placing.type === 'palisade'));
  await page.mouse.move(pb[0], pb[1]); await page.mouse.down(); await page.mouse.move(pc[0], pc[1], { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(300);
  const nw2 = await ev(() => ALM.Sim.S.buildings.filter(b => b.type === 'palisade').length);
  check('zweite Linie schließt lückenlos an', nw2 > nw, String(nw2));
  const pd = await scr(-10, 46, 0); await page.mouse.click(pd[0], pd[1]); await page.waitForTimeout(200);
  check('Klick setzt ein einzelnes Stück', await ev(() => ALM.Sim.S.buildings.filter(b => b.type === 'palisade').length) === nw2 + 1);
  await page.keyboard.press('Escape'); await ev(() => ALM.Game.startPlacing('tor'));
  const pt = await scr(4, 44, 0); await page.mouse.move(pt[0], pt[1]); await page.mouse.click(pt[0], pt[1]); await page.waitForTimeout(200);
  await ff(12); await page.waitForTimeout(700);
  check('Tor gesetzt', await ev(() => ALM.Sim.S.buildings.filter(b => b.type === 'tor').length) >= 1);
  check('Wandstücke fertig und im Wegegitter', await ev(() => ALM.Sim.S.buildings.filter(b => b.type === 'palisade').every(b => b.prog >= 1) && ALM.Sim.X.wallCount() > 8));
  await ev(() => { ALM.UI.select(null); ALM.Gfx.Cam.set({ x: -4, z: 44, dist: 30, az: 0.5 }, true); }); await page.waitForTimeout(900); await shot('desktop-22-palisade');
  // Die Stämme müssen ganz gezeichnet sein, nicht nur die Spitzen (Issue #14): die gemeinsame Geometrie reicht vom Boden bis zur Spitze
  const stamm = await ev(() => { let r = null; ALM.Gfx.scene.traverse(o => { if (o.isInstancedMesh && o.name === 'palisade') { o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox; r = { n: o.count, sichtbar: o.visible, unten: +bb.min.y.toFixed(2), oben: +bb.max.y.toFixed(2) }; } }); return r; });
  check('Palisadenstämme sind vom Boden bis zur Spitze gezeichnet', !!stamm && stamm.n > 0 && stamm.sichtbar && stamm.unten <= 0 && stamm.oben > 2.5, JSON.stringify(stamm));
  await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.S.buildings.find(b => b.type === 'palisade') })); await page.waitForTimeout(300); await shot('desktop-23-palisade-info');
  // Ring ohne Tor vermeiden: Das Infofenster der Palisade bietet „Hier ein Tor einsetzen“ – ein Klick baut das Wandstück zum Tor um
  check('Infofenster der Palisade bietet „Hier ein Tor einsetzen“', await ev(() => { const k = document.querySelector('#info [data-act="kTor"]'); return !!k && /Tor einsetzen/.test(k.textContent) && !k.disabled; }));
  const tore0 = await ev(() => ALM.Sim.S.buildings.filter(b => b.type === 'tor').length), wand0 = await ev(() => ALM.Sim.S.buildings.filter(b => b.type === 'palisade').length);
  await page.click('#info [data-act="kTor"]'); await page.waitForTimeout(400);
  check('ein Klick macht aus dem Wandstück ein Tor', await ev(() => ALM.Sim.S.buildings.filter(b => b.type === 'tor').length) === tore0 + 1 && await ev(() => ALM.Sim.S.buildings.filter(b => b.type === 'palisade').length) === wand0 - 1);
  check('das neue Tor ist angewählt', await ev(() => !!ALM.UI.selection && ALM.UI.selection.kind === 'building' && ALM.UI.selection.ref.type === 'tor'));
  await shot('desktop-23b-tor-eingesetzt');

  // ---- Schwierigkeitsgrad im Almhaus-Infofenster ----
  await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('almhaus')[0] })); await page.waitForTimeout(300);
  check('Almhaus zeigt den Grad', await ev(() => !!document.querySelector('#info #diff-row .on')) && await ev(() => ALM.Sim.S.diff) === await ev(() => document.querySelector('#info #diff-row .on').dataset.act.slice(5)));
  await ev(() => ALM.Sim.schwierigkeit.set('normal')); await ev(() => ALM.UI.refresh());
  await ev(() => { ALM.UI.zeige('#info [data-act="diff_friedlich"]'); document.querySelector('#info [data-act="diff_friedlich"]').scrollIntoView(); }); await page.click('#info [data-act="diff_friedlich"]'); await page.waitForTimeout(300);
  check('leichter stellen geht sofort', await ev(() => ALM.Sim.S.diff) === 'friedlich');
  await shot('desktop-24-schwierigkeit');
  await ev(() => { ALM.UI.zeige('#info [data-act="diff_hart"]'); document.querySelector('#info [data-act="diff_hart"]').scrollIntoView(); }); await page.click('#info [data-act="diff_hart"]'); await page.waitForTimeout(300);
  check('schwerer stellen fragt nach', await ev(() => ALM.Sim.S.diff) === 'friedlich' && await ev(() => !!document.querySelector('#modal-box [data-c="yes"]')));
  await page.click('#modal-box [data-c="yes"]'); await page.waitForTimeout(300);
  check('nach der Rückfrage gilt der neue Grad', await ev(() => ALM.Sim.S.diff) === 'hart');
  await ev(() => ALM.UI.select(null));

  // Speichern und Laden mit Feinden
  await ev(() => { ALM.Sim.kampf.muster('all'); ALM.Sim.kampf.spawn('soeldner', 3, { x: 0, z: 40 }); ALM.Game.save(true); });
  const before = await ev(() => JSON.stringify([ALM.Sim.S.foes.length, ALM.Sim.kampf.wehr().length]));
  await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await page.waitForTimeout(800);
  await page.click('[data-m="continue"]'); await page.waitForTimeout(2200);
  const after = await ev(() => JSON.stringify([ALM.Sim.S.foes.length, ALM.Sim.kampf.wehr().length]));
  { const b = JSON.parse(before), a = JSON.parse(after);   // das Gefecht läuft nach dem Laden gleich weiter: bis zum Vergleich kann schon ein Feind gefallen sein
    check('Laden mitten im Gefecht', a[1] === b[1] && a[0] <= b[0] && a[0] >= b[0] - 1 && a[0] > 0, `${before} → ${after}`); }
  await ev(() => ALM.Gfx.Cam.set({ x: 0, z: 34, dist: 40, az: 0.4 }, true)); await page.waitForTimeout(1500); await shot('desktop-17-geladen');
  check('Grad und Palisade überstehen das Laden', await ev(() => ALM.Sim.S.diff === 'hart' && ALM.Sim.X.wallCount() > 8));
  // ---- Auswahl vor dem Endlosspiel ----
  await ev(() => ALM.Game.startMenu()); await page.waitForFunction(() => ALM.Game.state === 'menu'); await page.waitForTimeout(1200);
  await page.click('[data-m="endless"]'); await page.waitForTimeout(400);
  check('Dialog „Endlosspiel“ bietet drei Grade', await ev(() => document.querySelectorAll('#modal-box [data-d]').length) === 3);
  await page.click('#modal-box [data-d="friedlich"]'); await page.waitForTimeout(200); await shot('desktop-25-endlos-dialog');
  check('Erklärtext je Grad', /keine Überfälle/.test(await ev(() => document.getElementById('modal-box').textContent)));
  await page.click('#modal-box [data-x="go"]'); await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless', null, { timeout: 15000 }); await page.waitForTimeout(600);
  check('das Endlosspiel startet im gewählten Grad', await ev(() => ALM.Sim.S.diff) === 'friedlich');
} else {
  await ev(() => { ALM.Sim.S.trader = null; ALM.Sim.S.traderT = 1e9; ALM.Sim.kampf.muster('all'); ALM.Gfx.Cam.set({ x: -12, z: 28, dist: 40, az: 0.5 }, true); });
  await ev(() => ALM.Sim.kampf.order(ALM.Sim.kampf.wehr().map(a => a.id), { move: [-12, 30] })); await ff(30); await page.waitForTimeout(600);
  await shot('touch-02-aufgeboten');
  let w = await wehr();
  let p = await scr(w[0].x, w[0].z); await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(300);
  check('Antippen wählt einen Wehrmann', await selN() === 1);
  await shot('touch-03-auswahl');
  p = await scr(-20, 24, 0); await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(300);
  w = await wehr(); if (scen !== 'hoch') check('Ziel antippen = Bewegungsbefehl', w.filter(a => a.mode === 'move').length === 1);   // hochkant liegt dieser Punkt unter dem Auswahlfenster
  await page.tap('#kampf-all'); await page.waitForTimeout(300);
  check('Knopf „Alle Wehrleute“', await selN() === w.length, String(await selN()));
  await ev(() => { ALM.Sim.kampf.spawn('soeldner', 2, { x: -4, z: 44 }); ALM.Game.setSpeed(0); const f = ALM.Sim.S.foes[0]; ALM.Gfx.Cam.set({ x: f.x - 2, z: f.z - 5, dist: 40 }, true); }); await page.waitForTimeout(600);
  p = await ev(() => { const f = ALM.Sim.S.foes[0]; const p = ALM.Gfx.toScreen(f.x, ALM.Terrain.h(f.x, f.z) + 1.1, f.z); return [p.x, p.y]; });
  await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(300);
  w = await wehr(); if (scen !== 'hoch') check('Feind antippen = Angriffsbefehl', w.some(a => a.mode === 'attack'), w.map(a => a.mode).join(','));   // hochkant liegt der Feind dieser Szene unter den Leisten
  await ev(() => ALM.Game.setSpeed(1));
  await page.waitForTimeout(1500); await shot('touch-04-angriff');
  // Ein-Finger-Ziehen verschiebt weiterhin
  const c0 = await ev(() => [ALM.Gfx.Cam.tx, ALM.Gfx.Cam.tz]);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i })) });
  const dx0 = scen === 'hoch' ? 300 : 500, dy0 = scen === 'hoch' ? 420 : 200;
  await touch('touchStart', [[dx0, dy0]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[dx0 - i * 15, dy0 - i * 5]]); await touch('touchEnd', []); await page.waitForTimeout(200);
  const c1 = await ev(() => [ALM.Gfx.Cam.tx, ALM.Gfx.Cam.tz]);
  check('Ein-Finger-Ziehen verschiebt die Karte', Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) > 2);
  // Sturmläuten bei Nacht per Antippen
  await ev(() => { const S = ALM.Sim.S; for (const f of S.foes) ALM.Sim.kampf.hurtFoe(f, 999); ALM.Sim.kampf.dismiss('all'); ALM.UI.select(null); S.clock = 23; S.kampf.next = 1e9; });
  await ff(40); await page.waitForTimeout(500);
  check('Alarmknopf ist auf dem Handy sichtbar und im Bild', await ev(() => { const r = document.getElementById('kampf-alarm').getBoundingClientRect(); return r.width > 30 && r.left >= 0 && r.bottom <= innerHeight && r.top >= 0; }));
  await page.tap('#kampf-alarm'); await page.waitForTimeout(400);
  check('Antippen läutet Sturm: alle wach und aufgeboten', (await wehr()).length >= 5 && await ev(() => ALM.Sim.kampf.wehr().every(a => !a.asleep)));
  await shot('touch-05-alarm-nacht');
  await page.tap('#kampf-alarm'); await page.waitForTimeout(400);
  check('zweites Antippen = Entwarnung', (await wehr()).length === 0);
  // Streife per Antippen festlegen
  await ev(() => { const S = ALM.Sim.S; S.clock = 10; ALM.Sim.kampf.muster('all'); ALM.Sim.kampf.order(ALM.Sim.kampf.wehr().map(a => a.id), { move: [-8, 34] }); ALM.Gfx.Cam.set({ x: -6, z: 36, dist: 60, az: 0.2 }, true); document.getElementById('toasts').innerHTML = ''; });
  await ff(25); await page.waitForTimeout(400);
  await page.tap('#kampf-all'); await page.waitForTimeout(300);
  await ev(() => document.querySelector('#info [data-act="kPatrol"]').scrollIntoView()); await page.tap('#info [data-act="kPatrol"]'); await page.waitForTimeout(300);
  check('Leiste „Streife festlegen“ ist auf dem Handy im Bild', await ev(() => { const r = document.getElementById('kampf-patrolbar').getBoundingClientRect(); return r.width > 50 && r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1; }));
  { const vw = await ev(() => [innerWidth, innerHeight]); const spots = scen === 'hoch' ? [[0.3, 0.2], [0.7, 0.25], [0.5, 0.33]] : [[0.45, 0.4], [0.62, 0.5], [0.5, 0.62]];
    for (const q of spots) { await page.touchscreen.tap(vw[0] * q[0], vw[1] * q[1]); await page.waitForTimeout(500); } }
  const tp = await ev(() => document.getElementById('kampf-patrolbar').textContent);
  check('Antippen setzt Wegpunkte', /[23] Punkte/.test(tp), tp.slice(0, 120));
  await shot('touch-05b-streife-festlegen');
  await page.tap('#kampf-patrol-ok'); await page.waitForTimeout(400);
  check('„Fertig“ richtet die Streife ein', await ev(() => { const l = ALM.Sim.kampf.patrol.list(); return l.length === 1 && l[0].pts.length >= 2 && l[0].members.length >= 3; }), await ev(() => JSON.stringify(ALM.Sim.kampf.patrol.list().map(p => [p.pts.length, p.members.length]))));
  await ff(20); await page.waitForTimeout(600); await shot('touch-05c-streife');
  await ev(() => { ALM.Sim.kampf.patrol.clear(ALM.Sim.kampf.patrol.list()[0].id); ALM.Sim.kampf.dismiss('all'); ALM.UI.select(null); });
  // Palisade Stück für Stück
  await ev(() => { const S = ALM.Sim.S; S.clock = 10; S.res.bretter = 50; document.getElementById('toasts').innerHTML = ''; ALM.Gfx.Cam.set({ x: -6, z: innerHeight > innerWidth ? 60 : 44, dist: 40, az: 0.2 }, true); ALM.Game.startPlacing('palisade'); }); await page.waitForTimeout(500);
  for (const x of [-9, -7]) { p = await scr(x, 43, 0); await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(200); await ev(() => ALM.Bus.emit('ui:place', 'ok')); await page.waitForTimeout(200); }
  check('Palisade auf Touch: Stück für Stück, Baumodus bleibt', await ev(() => ALM.Sim.S.buildings.filter(b => b.type === 'palisade').length === 2 && !!ALM.Game.placing));
  await ff(6); await page.waitForTimeout(500); await shot('touch-06-palisade');
  check('unbekannte Feindart auf Touch', await ev(() => { const S = ALM.Sim.S; S.foes.push({ id: S.nextId++, kind: 'drache', x: -6, z: 40, hd: 0, hp: 30, max: 30, state: 'main', pack: 998, anim: 'idle' }); for (let i = 0; i < 60; i++) ALM.Sim.update(1 / 30); return true; }));
  await page.waitForTimeout(500);
}
console.log(bad || errors ? `FEHLER: ${bad} Prüfungen, ${errors} Konsolenfehler` : 'alles in Ordnung');
await browser.close();
process.exit(bad || errors ? 1 : 0);
