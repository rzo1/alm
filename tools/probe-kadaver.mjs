// Sichtprüfung des Kadaver-Moduls im Browser: node tools/probe-kadaver.mjs <outdir> [desktop|touch] [qualität]
// Legt Leichnam, Kuh-, Wolfskadaver und einen toten Söldner hin, prüft Anklicken, Infofenster, „Vorrangig wegräumen“,
// das Tragen zur Kapelle, den Friedhof und Speichern/Laden. Vorher: node build.mjs
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out, scen = 'desktop', q = 'high'] = process.argv.slice(2);
const mobile = scen === 'touch';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext(mobile ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 810 } });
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
const scr = (x, z, dy = 0.5) => ev(([x, z, dy]) => { const p = ALM.Gfx.toScreen(x, ALM.Terrain.h(x, z) + dy, z); return [p.x, p.y]; }, [x, z, dy]);
const tap = (x, y) => mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);

// Im Titelbild passiert nichts
check('Titelbild: kein Kadaver möglich', await ev(() => ALM.Sim.kadaver.add('wolf', 0, 20) === null));
await (mobile ? page.tap('[data-m="start"]') : page.click('[data-m="start"]')); await page.waitForTimeout(1700);
await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const S = ALM.Sim.S; S.unlocked = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette'];
  S.mode = 'endless'; S.kampf.next = 1e9; ALM.Sim.events.random(false); ALM.Tutorial.stop(); S.res.bretter = 99; S.res.taler = 300; S.res.proviant = 400;
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['holzfaeller', -42, -4, 1], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0], ['sudhuette', 17, 20, 3]]) ALM.Sim.place(t, x, z, r, { free: true, instant: true });
  for (let i = 0; i < 3600; i++) ALM.Sim.update(1 / 30);
  S.clock = 10; ALM.UI.setBuildList(S.unlocked);
  ALM.Game.setSpeed(0);
  const kd = ALM.Sim.kadaver;
  window.P = {
    m: kd.add('mensch', -3, 16, { name: 'Hias', title: 'Holzknecht', look: 'knecht', cause: 'wolf' }),
    k: kd.add('kuh', 4, 18, { name: 'Liesl', cause: 'wolf', age: 30 }),
    w: kd.add('wolf', 0, 21, { seed: 3 }),
    f: kd.add('feind', -7, 20, { sub: 'soeldner', look: 'soeldner', gun: true }),
  };
  ALM.Gfx.Cam.set({ x: -1, z: 18, dist: 20, az: 0.5 }, true);
});
await page.waitForTimeout(1500);
check('vier Liegende', await ev(() => ALM.Sim.kadaver.list().length === 4));
check('Figuren und Tiere werden in allen Detailstufen abgedunkelt', await ev(() => {
  let n = 0, ok = true;
  ALM.Gfx.scene.traverse(o => {
    if (!o.isSkinnedMesh || !o.userData.km) return;
    n++; const m = o.material;
    ok = ok && m.isMaterial && m !== o.userData.km && m.onBeforeCompile === o.userData.km.onBeforeCompile && (Math.abs(m.color.r - .34) < 1e-8 || Math.abs(m.color.r - .12) < 1e-8);
  });
  return ok && n >= 12;   // zwei Menschen, Kuh und Wolf zu je drei Stufen
}));
check('die alte Kuh verwest', await ev(() => P.k.rot === true));
await shot(scen + '-01-kadaver');

// Anklicken → Infofenster
let p = await scr(-3, 16); await tap(p[0], p[1]); await page.waitForTimeout(400);
check('Klick wählt den Leichnam', await ev(() => { const s = ALM.UI.selection; return !!s && s.kind === 'kadaver' && s.ref === P.m; }));
check('Infofenster nennt Namen und Beruf', await ev(() => { const t = document.getElementById('info').textContent; return t.includes('Leichnam von Hias') && t.includes('Holzknecht') && t.includes('Vorrangig wegräumen'); }));
await shot(scen + '-02-info-leichnam');
p = await scr(4, 18); await tap(p[0], p[1]); await page.waitForTimeout(400);
check('Klick wählt die Kuh', await ev(() => { const s = ALM.UI.selection; return !!s && s.kind === 'kadaver' && s.ref === P.k; }));
check('Zustand „Verwest“', await ev(() => document.getElementById('info').textContent.includes('Verwest')));
await shot(scen + '-03-info-kuh');
await (mobile ? page.tap('[data-act="kadPrio"]') : page.click('[data-act="kadPrio"]')); await page.waitForTimeout(300);
check('Knopf „Vorrangig wegräumen“', await ev(() => P.k.prio === true));

// Zeit läuft: jemand trägt den Toten zur Kapelle
await ev(() => { ALM.UI.select(null); ALM.Game.setSpeed(1); });
const picked = await ev(() => { for (let i = 0; i < 30 * 200 && !P.m.carried; i++) ALM.Sim.update(1 / 30); return P.m.carried; });
check('der Leichnam wird getragen', picked);
await ev(() => { ALM.Game.setSpeed(0); const a = ALM.Sim.getA(P.m.by); ALM.Sim.update(1 / 30); ALM.Gfx.Cam.set({ x: a.x, z: a.z, dist: 13, az: 0.6 }, true); });
await page.waitForTimeout(900); await shot(scen + '-04-traeger');
await ev(() => ALM.Game.setSpeed(1));
const buried = await ev(() => { const S = ALM.Sim.S; for (let i = 0; i < 30 * 400 && !S.graves.length; i++) ALM.Sim.update(1 / 30); return S.graves.length; });
check('ein Grab ist entstanden', buried === 1);
await ev(() => { for (let i = 0; i < 30 * 300 && ALM.Sim.S.corpses.length; i++) ALM.Sim.update(1 / 30); });
check('alles weggeräumt', await ev(() => ALM.Sim.S.corpses.length === 0), await ev(() => JSON.stringify(ALM.Sim.S.corpses.map(c => [c.kind, c.by]))));
check('Beute und Fell eingesammelt', await ev(() => ALM.Sim.S.res.fell === 1 && ALM.Sim.S.res.taler > 300), await ev(() => JSON.stringify([ALM.Sim.S.res.fell, ALM.Sim.S.res.taler])));

// Friedhof
await ev(() => {
  const kd = ALM.Sim.kadaver; let i = 0;
  for (const n of ['Girgl', 'Wastl', 'Toni', 'Lenz', 'Flori', 'Zenz']) kd.bury(kd.add('mensch', 0, 20, { name: n, title: i++ % 2 ? 'Hirte' : 'Knecht' }).id);
  ALM.Sim.S.graves[1].at = -5;   // ein altes, bewachsenes Grab
  ALM.Game.save(true);
});
await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await page.waitForTimeout(800);
await (mobile ? page.tap('[data-m="continue"]') : page.click('[data-m="continue"]')); await page.waitForTimeout(2200);
check('Gräber überstehen Speichern und Laden', await ev(() => ALM.Sim.S.graves.length === 7));
await ev(() => { ALM.Game.setSpeed(0); const k = ALM.Sim.S.buildings.find(b => b.type === 'kapelle'); ALM.Gfx.Cam.set({ x: k.x + 3, z: k.z, dist: 22, az: 0.9 }, true); });
await page.waitForTimeout(1500); await shot(scen + '-05-friedhof');
await ev(() => { for (const a of ALM.Sim.S.agents) { a.x = 0; a.z = 10; a.plan = []; } });   // niemand steht im Weg
await page.waitForTimeout(300);
const g0 = await ev(() => { const g = ALM.Sim.S.graves[0]; return [g.x, g.z]; });
p = await scr(g0[0], g0[1], 0.6); await tap(p[0], p[1]); await page.waitForTimeout(400);
check('Grabkreuz anklickbar', await ev(() => { const s = ALM.UI.selection; return !!s && s.kind === 'grab'; }));
check('Inschrift', await ev(() => document.getElementById('info').textContent.includes('Hier ruht Hias, Holzknecht, † Tag')), await ev(() => document.getElementById('info').textContent.slice(0, 120)));
await shot(scen + '-06-grab');
await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.S.buildings.find(b => b.type === 'kapelle') })); await page.waitForTimeout(300);
check('Kapelle zeigt den Friedhof', await ev(() => document.getElementById('info').textContent.includes('7 Gräber')));
// Handel: Fell hat ein Symbol und einen Preis
check('Symbol „fell“', await ev(() => /data:image/.test(ALM.UI.ic('fell')))   /* die obere Leiste zeigt nur noch Kernwaren; das Fell steht im Vorratsfenster */);

console.log(errors ? `${errors} Konsolenfehler` : 'keine Konsolenfehler', bad ? `· ${bad} Prüfungen fehlgeschlagen` : '· alle Prüfungen bestanden');
await browser.close();
process.exit(errors || bad ? 1 : 0);
