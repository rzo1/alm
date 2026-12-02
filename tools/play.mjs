// Spielt das Tutorial im echten Browser durch (über die Oberfläche + Zeitraffer) und macht Screenshots.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const out = process.argv[2] || '/tmp', q = process.argv[3] || 'high', stopAt = process.argv[4] || '';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const seen = new Set();
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')));
page.on('dialog', d => d.accept());
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1500);
const shot = async n => { await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const ev = (fn, arg) => page.evaluate(fn, arg);
const skip = async () => { for (let i = 0; i < 12; i++) { const open = await ev(() => { if (ALM.UI.dialogOpen()) { ALM.UI.nextDialog(); ALM.UI.nextDialog(); return true; } return false; }); if (!open) break; await page.waitForTimeout(120); } };
const ff = async (sec) => { for (let t = 0; t < sec; t += 10) { await ev(n => { for (let i = 0; i < n * 30; i++) ALM.Sim.update(1 / 30); }, Math.min(10, sec - t)); await page.waitForTimeout(60); } };
const step = () => ev(() => { const S = ALM.Sim.S; return S.tut.step + ':' + S.tut.phase; });
const until = async (label, cond, max = 900) => { let t = 0; while (!(await ev(cond))) { await ff(5); t += 5; await skip(); if (t > max) { console.log('TIMEOUT', label, await step()); await shot('timeout-' + label); process.exit(1); } } console.log('ok', label.padEnd(24), 'nach', t, 's Zeitraffer; Schritt', await step()); };
const build = async (type, cx, cz) => {
  const r = await ev(([type, cx, cz]) => {
    ALM.Game.startPlacing(type); const p = ALM.Game.placing; if (!p) return 'kein Baumodus';
    for (let r = 0; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (ALM.Sim.canPlace(type, x, z, 0).ok) { p.x = x; p.z = z; p.touched = true; ALM.Game.confirmPlacing(false); return [x, z, ALM.Game.placing ? 'NICHT gebaut' : 'gebaut']; } }
    return 'kein Platz';
  }, [type, cx, cz]);
  console.log('  baue', type, JSON.stringify(r));
};
const waitStep = async (n) => { for (let i = 0; i < 60; i++) { await skip(); const s = await step(); if (s === n + ':goals') return; await page.waitForTimeout(250); } console.log('Schritt nicht erreicht', n, await step()); };
await shot('00-menu');
await page.click('[data-m="start"]'); await page.waitForTimeout(1800);
await shot('01-intro-dialog');
await skip(); await page.waitForTimeout(400); await shot('02-kamera');
// Kamera: echte Eingaben
await page.mouse.move(700, 450); await page.mouse.down(); await page.mouse.move(500, 380, { steps: 8 }); await page.mouse.up();
await page.mouse.wheel(0, -500); await page.waitForTimeout(200); await page.mouse.wheel(0, 300);
await page.keyboard.down('q'); await page.waitForTimeout(700); await page.keyboard.up('q');
await page.waitForTimeout(1600); await waitStep(1); await shot('03-holz');
await build('holzfaeller', -36, -6); await until('6 Bretter', () => ALM.Sim.stat('produced.bretter') >= 6); await shot('04-holz-laeuft');
await waitStep(2); await until('8 Bretter', () => ALM.Sim.S.res.bretter >= 8); await build('wohnhuette', 10, -16); await until('Knecht', () => ALM.Sim.stat('arrived') >= 1); await shot('05-wohnen');
await waitStep(3); await until('16 Bretter', () => ALM.Sim.S.res.bretter >= 16); await build('weide', 30, -22); await build('stall', 26, -6);
await until('Stall fertig', () => ALM.Sim.builtOf('stall').length > 0);
await ev(() => { const b = ALM.Sim.builtOf('stall')[0]; ALM.UI.select({ kind: 'building', ref: b }); }); await page.waitForTimeout(500); await shot('06-stall-info');
for (let i = 0; i < 3; i++) { await page.click('[data-act="buycow"]'); await page.waitForTimeout(250); }
await until('3 Milch', () => ALM.Sim.stat('produced.milch') >= 3); await ev(() => { const c = ALM.Sim.S.cows[0]; ALM.Gfx.Cam.set({ x: c.x, z: c.z, dist: 26 }, true); }); await shot('07-kuehe');
if (stopAt === 'kuehe') { await browser.close(); process.exit(0); }
await waitStep(4); await until('12 Bretter', () => ALM.Sim.S.res.bretter >= 12); await build('sennerei', 12, 2); await until('2 Käse', () => ALM.Sim.stat('produced.kaese') >= 2);
await ev(() => { const b = ALM.Sim.builtOf('sennerei')[0]; ALM.Gfx.Cam.set({ x: b.x, z: b.z + 2, dist: 22, az: 0.5 }, true); }); await shot('08-sennerei');
await waitStep(5); await until('10 Bretter', () => ALM.Sim.S.res.bretter >= 10); await build('kaesekeller', -2, -24); await until('Keller fertig', () => ALM.Sim.builtOf('kaesekeller').length > 0);
await ff(20); await ev(() => { const b = ALM.Sim.builtOf('kaesekeller')[0]; ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x: b.x, z: b.z + 2, dist: 20, az: 0.3 }, true); }); await shot('09-keller');
await until('1 Bergkäse', () => ALM.Sim.stat('produced.bergkaese') >= 1);
await waitStep(6); await shot('10-holunder'); await until('8 Bretter', () => ALM.Sim.S.res.bretter >= 8); await build('sudhuette', 22, 22); await until('1 Sirup', () => ALM.Sim.stat('produced.sirup') >= 1); await shot('11-sirup');
await waitStep(7); await ev(() => ALM.UI.select({ kind: 'agent', ref: ALM.Sim.S.agents[0] })); await page.waitForTimeout(500); await shot('12-beduerfnisse');
await page.click('[data-act="ration1"]'); await until('70% Zufriedenheit', () => ALM.Sim.S.sat >= 70);
// Feierabend: Feuerstelle bauen, die Uhr springt auf den Abend, um 21 Uhr brennt das Feuer
await waitStep(8); await until('6 Bretter', () => ALM.Sim.S.res.bretter >= 6); await build('feuerstelle', -4, -18);
await until('Feuerstelle fertig', () => ALM.Sim.builtOf('feuerstelle').length > 0);
await waitStep(9); console.log('  Uhr nach dem Bau:', (await ev(() => ALM.Sim.S.clock)).toFixed(2));
await until('Feuer brennt', () => ALM.Sim.komfort.fireLit() && ALM.Sim.S.tut.step > 9 || ALM.Sim.S.tut.phase === 'outro', 200);
await ev(() => { const b = ALM.Sim.builtOf('feuerstelle')[0]; ALM.Gfx.Cam.set({ x: b.x, z: b.z + 2, dist: 24, az: 0.6 }, true); }); await page.waitForTimeout(1500); await shot('13-feierabend');
const sel = (kind, ref) => ev(([kind, ref]) => { const S = ALM.Sim.S; ALM.UI.select({ kind, ref: kind === 'agent' ? S.agents.find(a => a.base === ref) : ALM.Sim.builtOf(ref)[0] }); }, [kind, ref]);
// Gewitter: die Wetterglocke der Kapelle (echte Klicks)
await waitStep(10); console.log('  Uhr beim Gewitter:', (await ev(() => ALM.Sim.S.clock)).toFixed(2)); await page.waitForTimeout(900); await ff(30); await ev(() => ALM.Gfx.Cam.set({ x: -4, z: 2, dist: 90 }, true)); await shot('14-gewitter-zieht-auf');
await sel('building', 'kapelle'); await page.waitForTimeout(400); await shot('14b-wetterglocke'); await page.click('[data-act="kfringin"]');
await until('Kühe im Stall', () => ALM.Sim.cowsSheltered()); await waitStep(11); await ff(14); await page.waitForTimeout(2500); await shot('15-gewitter');
await until('Gewitter vorbei', () => ['clear', 'cloudy'].includes(ALM.Sim.S.weather.type)); await page.waitForTimeout(500);
await sel('building', 'kapelle'); await page.waitForTimeout(400); await page.click('[data-act="kfringout"]');
// Der Wolf: Glocke läuten, Sepp aufbieten, per Rechtsklick hinschicken und angreifen lassen, entlassen
await waitStep(12); console.log('  Uhr beim Wolf:', (await ev(() => ALM.Sim.S.clock)).toFixed(2)); await page.waitForTimeout(900);
await sel('building', 'kapelle'); await page.waitForTimeout(400); await page.click('[data-act="kfringin"]');
await until('Wolf ist da', () => ALM.Sim.S.foes.length > 0, 200);
await sel('agent', 'sepp'); await page.waitForTimeout(400); await shot('16-wolf-aufbieten'); await page.click('[data-act="kMuster"]'); await page.waitForTimeout(300);
console.log('  aufgeboten:', await ev(() => ALM.Sim.kampf.wehr().map(a => a.name + ' (' + ALM.Sim.kampf.weaponOf(a) + ')').join(', ')), '· Auswahl:', await ev(() => ALM.UI.selection && ALM.UI.selection.kind));
const rclick = async (what) => {
  const p = await ev(what => { const S = ALM.Sim.S, f = S.foes[0]; if (!f) return null; const w = ALM.Sim.kampf.wehr()[0], d = Math.hypot(w.x - f.x, w.z - f.z) || 1, x = what === 'wolf' ? f.x : f.x + (w.x - f.x) / d * 7, z = what === 'wolf' ? f.z : f.z + (w.z - f.z) / d * 7;
    ALM.Gfx.Cam.set({ x: f.x, z: f.z, dist: 44, az: 0.35 }, true); return [x, z, what === 'wolf' ? 0.6 : 0]; }, what);
  if (!p) return false;
  await page.waitForTimeout(350);
  const s = await ev(([x, z, dy]) => { const q = ALM.Gfx.toScreen(x, ALM.Terrain.h(x, z) + dy, z); return [q.x, q.y]; }, p);
  await page.mouse.click(s[0], s[1], { button: 'right' }); await page.waitForTimeout(200); return true;
};
if (await rclick('wiese')) console.log('  Rechtsklick Wiese →', await ev(() => ALM.Sim.kampf.wehr().map(a => a.duty.mode).join(',')));
await ff(4); await shot('17-wolf');
let wolfT = 0;
while (await ev(() => ALM.Sim.S.foes.length > 0)) {
  if (await rclick('wolf')) { if (!wolfT) console.log('  Rechtsklick Wolf →', await ev(() => ALM.Sim.kampf.wehr().map(a => a.duty.mode).join(','))); }
  await ff(3); wolfT += 3; await skip();
  if (wolfT > 240) { console.log('TIMEOUT Wolf'); await shot('timeout-wolf'); process.exit(1); }
}
console.log('ok', 'Wolf vertrieben'.padEnd(24), 'nach', wolfT, 's Zeitraffer; Bewohner', await ev(() => ALM.Sim.S.agents.length), 'Kühe', await ev(() => ALM.Sim.S.cows.length));
await page.waitForTimeout(500);
if (await ev(() => !!document.querySelector('[data-act="kDismissSel"]'))) await page.click('[data-act="kDismissSel"]');
else { await page.click('#kampf-all'); await page.waitForTimeout(300); await page.click('[data-act="kDismissSel"]'); }
await waitStep(13); console.log('  Uhr am Markttag:', (await ev(() => ALM.Sim.S.clock)).toFixed(2));
await until('Händler da', () => ALM.Sim.S.flags.traderArrived); await page.waitForTimeout(600); await shot('18-haendler');
await page.click('#trade-btn'); await page.waitForTimeout(500); await shot('19-handel');
await ev(() => ALM.UI.closeModal());
await until('Waren bereit', () => ALM.Sim.S.res.bergkaese + ALM.Sim.stat('sold.bergkaese') >= 10 && ALM.Sim.S.res.sirup + ALM.Sim.stat('sold.sirup') >= 5, 2500);
await page.click('#trade-btn'); await page.waitForTimeout(300); await page.click('[data-sell="bergkaese:999"]'); await page.click('[data-sell="sirup:999"]'); await page.waitForTimeout(300); await ev(() => ALM.UI.closeModal());
await page.waitForTimeout(2500); await skip(); await page.waitForTimeout(600);
console.log('Zustand nach Sieg:', await ev(() => ALM.Game.state), await ev(() => JSON.stringify(ALM.Sim.S.res)));
await page.waitForTimeout(7000); await shot('20-outro-a'); await page.waitForTimeout(9000); await shot('21-outro-b'); await page.waitForTimeout(20000); await shot('22-sieg');
await page.click('[data-v="endless"]'); await page.waitForTimeout(1500); await shot('23-endlos');
const fps = await ev(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 3000) r(n / 3); else requestAnimationFrame(f); }; f(); }));
console.log('FPS (headless):', fps.toFixed(1), 'save vorhanden:', await ev(() => !!localStorage.getItem('almsim.save.v1')));
await browser.close();
