// Sichtprüfung des Moduls „almen“ im Browser: node tools/probe-almen.mjs <ausgabeordner> [qualität]
// Baut Brücke und zweite Alm auf, macht Screenshots (Brücke, Almhütte, Einzugskreise, Infofenster, Bauvorschau)
// und meldet Konsolenfehler.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const [out = '.', q = 'high'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(8000);
const seen = new Set(); let errors = 0;
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async n => { await page.waitForTimeout(900); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const cam = o => ev(o => ALM.Gfx.Cam.set(o, true), o);
await page.click('[data-m="start"]'); await page.waitForTimeout(1600);
// fertige Heimalm im Endlosmodus
await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const S = ALM.Sim.S; S.mode = 'endless'; ALM.Tutorial.stop(); S.res.bretter = 400; S.res.taler = 200; S.res.proviant = 900;
  S.unlocked = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette', 'bruecke', 'almhuette']; ALM.UI.setBuildList(S.unlocked);
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['holzfaeller', -42, -4, 1], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0], ['kaesekeller', 2, -30, 0], ['sudhuette', 17, 20, 3]]) ALM.Sim.place(t, x, z, r, { free: true, instant: true });
  for (let i = 0; i < 1500; i++) ALM.Sim.update(1 / 30);
});
console.log('Almen:', await ev(() => JSON.stringify(ALM.Sim.almen.list().map(a => [a.name, a.main, a.pastures]))));
// Bauvorschau: Einzugskreis der Heimalm, Begründungen neben der Vorschau
await cam({ x: 20, z: 0, dist: 150, az: 0.2 });
const why = async (type, x, z, rot = 0) => { const r = await ev(([type, x, z, rot]) => { if (!ALM.Game.placing || ALM.Game.placing.type !== type) ALM.Game.startPlacing(type); const p = ALM.Game.placing; p.x = x; p.z = z; p.rot = rot; p.touched = true; ALM.Game.confirmPlacing(false); return [!!ALM.Game.placing, document.querySelector('#place-hint').textContent]; }, [type, x, z, rot]); console.log('  ', type, x, z, rot, r[0] ? 'abgelehnt: ' + r[1] : 'gebaut'); return r; };
await why('wohnhuette', -75, 20); await shot('a1-kreis-heimalm');
await why('wohnhuette', 80, 6); await shot('a2-ostufer-gesperrt');
await ev(() => ALM.Game.startPlacing('wohnhuette'));   // Baumodus beenden (gleicher Typ schaltet ab)
// Brücke: Vorschau falsch gedreht, dann richtig
await cam({ x: 59, z: 6, dist: 34, az: 0.5 });
await why('bruecke', 59, 6, 1); await shot('b1-bruecke-laengs');
await why('bruecke', 20, 20, 0); await why('bruecke', 59, 6, 0);
await shot('b2-bruecke-im-bau');
await ev(() => { for (let i = 0; i < 400; i++) ALM.Sim.update(1 / 30); }); await shot('b3-bruecke-fertig');
await cam({ x: 59, z: 6, dist: 24, az: 0.05 }); await shot('b4-bruecke-nah');
// jemand geht hinüber
await ev(() => { const X = ALM.Sim.X, a = X.addAgent({ name: 'Probe', look: 'knecht', x: 50, z: 8 }); a.duty = { k: 'probe' }; let d = false; X.ACTIONS.probeDone = () => { d = true; }; X.DUTIES.probe = () => d ? [X.wait(60, 'Schaut ins Wasser')] : [X.go(59.5, 6.3, 'Geht auf die Brücke'), X.act('probeDone')]; });
await cam({ x: 59, z: 6, dist: 16, az: -0.5 }); await page.waitForTimeout(3500); await shot('b5-auf-der-bruecke');
console.log('Belaghöhe / Figur:', await ev(() => { const a = ALM.Sim.S.agents.find(q => q.name === 'Probe'), o = ALM.Gfx.agentObj(a.id); return [ALM.Sim.almen.deckY(a.x, a.z), o.root.position.y, ALM.Terrain.h(a.x, a.z)].map(v => v && v.toFixed(2)).join(' / '); }));
await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('bruecke')[0] })); await shot('b6-bruecke-info'); await ev(() => ALM.UI.select(null));
// zweite Alm
await cam({ x: 78, z: 6, dist: 70, az: 0.3 });
await why('wohnhuette', 82, 20); await ev(() => ALM.Game.startPlacing('wohnhuette'));
await why('almhuette', 80, 6); await shot('c1-almhuette-im-bau');
await ev(() => { for (let i = 0; i < 500; i++) ALM.Sim.update(1 / 30); }); await page.waitForTimeout(600); await shot('c2-alm-gegruendet');
for (const [t, x, z] of [['wohnhuette', 82, 22], ['stall', 76, -12], ['weide', 78, -32], ['sudhuette', 72, 20]]) await why(t, x, z);
await ev(() => { if (ALM.Game.placing) ALM.Game.startPlacing(ALM.Game.placing.type); for (let i = 0; i < 500; i++) ALM.Sim.update(1 / 30); });
await cam({ x: 78, z: 4, dist: 46, az: 0.9 }); await shot('c3-zweite-alm');
await cam({ x: 80, z: 6, dist: 22, az: 0.4 }); await shot('c4-almhuette-nah');
await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('almhuette')[0] })); await shot('c5-almhuette-info');
await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('almhaus')[0] })); await cam({ x: -8, z: -3, dist: 40 }); await shot('c6-almhaus-info'); await ev(() => ALM.UI.select(null));
// beide Kreise in der Bauvorschau
await cam({ x: 30, z: 0, dist: 165, az: 0.2 }); await ev(() => ALM.Game.startPlacing('sennerei')); await page.mouse.move(700, 420); await shot('d1-zwei-kreise');
await ev(() => ALM.Game.startPlacing('sennerei'));
// Bauleiste mit den Vorschaubildern
await shot('d2-bauleiste');
// Speichern und Laden
await ev(() => ALM.Game.save(true)); const before = await ev(() => JSON.stringify(ALM.Sim.almen.list()));
await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await page.waitForTimeout(800);
await page.click('[data-m="continue"]'); await page.waitForTimeout(2200);
const after = await ev(() => JSON.stringify(ALM.Sim.almen.list()));
console.log('Laden:', before === after ? 'Almen gleich' : 'ABWEICHUNG\n' + before + '\n' + after, '| Brücke:', await ev(() => ALM.Sim.almen.bridged()));
await cam({ x: 66, z: 6, dist: 60, az: 0.6 }); await shot('e1-nach-laden');
console.log('Almen:', after);
console.log(errors ? `${errors} Konsolenmeldung(en)` : 'keine Konsolenfehler');
await browser.close();
