// Ausbau und Einbauten im Browser: node tools/probe-ausbau.mjs <outdir>
// Baut einen Einhof (Almhof mit Stallteil, Sennerei, Keller), einen Stallhof mit Hühnersteige und Knechtkammer, ein Wohnhaus mit Küche und Jagdkammer,
// lässt Kühe und Hennen darin leben, öffnet das Infofenster jedes Einbaus und jedes ausgebauten Gebäudes und achtet auf Konsolenfehler.
// (Bilder aller Stufenmodelle und Einbau-Plätze: tools/probe-gfx.mjs <outdir> ausbau high "betrieb|wirt|fenster" und … hang.)
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out = '.'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(15000); blaettern(page);
let errors = 0;
page.on('console', m => { if (m.type() === 'error') { errors++; console.log('[error]', m.text().slice(0, 600)); } });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=low');
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.click('[data-m="start"]'); await page.waitForTimeout(1500);
const info = await page.evaluate(() => {
  const { Sim, BUILDINGS, UI, Bus, Tutorial } = ALM; for (let i = 0; i < 6; i++) UI.nextDialog();
  const S = Sim.S; Tutorial.stop(); S.mode = 'tutorial'; S.unlocked = Object.keys(BUILDINGS).filter(t => BUILDINGS[t].cost && !BUILDINGS[t].future); UI.setBuildList(S.unlocked);
  Object.assign(S.res, { bretter: 900, taler: 900, proviant: 900, mehl: 50 });
  const put = (t, x, z) => { for (let r = 0; r < 40; r += 2) for (let a = 0; a < 6.28; a += 0.4) { const px = Math.round(x + Math.cos(a) * r), pz = Math.round(z + Math.sin(a) * r); if (Sim.canPlace(t, px, pz, 0, { ignoreAlm: true }).ok) return Sim.place(t, px, pz, 0, { free: true, instant: true }); } return null; };
  const max = b => { b.lvl = (BUILDINGS[b.type].levels || []).length; Bus.emit('building:upgraded', b); return b; };
  const alm = max(S.buildings.find(b => b.type === 'almhaus')), hut = max(put('wohnhuette', 9, -19)), hut2 = put('wohnhuette', -22, -22), stall = max(put('stall', 28, -8)), holz = max(put('holzfaeller', -42, -4));
  put('weide', 30, -26); const stadel = S.buildings.find(b => b.type === 'heustadel');
  const log = [], add = (h, t) => { const a = Sim.addAnnex(h.id, t); log.push(`${t} in ${Sim.prop(h, 'name')}: ${a ? 'ok' : Sim.annexBlock(h.id, t)}`); if (a) { a.prog = 1; Bus.emit('building:done', a); } return a; };
  const st2 = add(alm, 'stall'); add(alm, 'sennerei'); add(alm, 'kaesekeller'); const hen = add(stall, 'huehnerstall'); add(stall, 'kammer'); add(hut, 'kueche'); add(hut, 'jagdhuette'); add(stadel, 'kammer'); add(holz, 'waffenkammer');
  for (let i = 0; i < 4; i++) Sim.buyCow(stall.id); if (st2) for (let i = 0; i < 3; i++) Sim.buyCow(st2.id); if (hen && Sim.hof) for (let i = 0; i < 4; i++) Sim.hof.addHen(hen.id);
  for (let i = 0; i < 6000; i++) Sim.update(1 / 30);
  return { log, cows: S.cows.length, hens: (S.hens || []).length, milk: Sim.stat('produced.milch'), eggs: Sim.stat('produced.ei'), homes: S.agents.filter(a => a.home && BUILDINGS[Sim.getB(a.home).type].annexOnly).length, pop: S.agents.length };
});
console.log(info.log.join('\n')); console.log(JSON.stringify(Object.assign({}, info, { log: undefined })));
await page.waitForTimeout(1500);
// Infofenster jedes Einbaus und jedes Wirts öffnen, Einbau-Auswahl aufklappen
const ids = await page.evaluate(() => ALM.Sim.S.buildings.filter(b => b.host || b.lvl || ALM.Sim.prop(b, 'annexSlots')).map(b => b.id));
for (const id of ids) {
  await page.evaluate(id => { const b = ALM.Sim.getB(id); ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x: b.x, z: b.z, dist: 34, az: 0.6 }, true); }, id);
  await page.waitForTimeout(180);
  if (await page.$('[data-act="annexlist"]')) { await page.click('[data-act="annexlist"]'); await page.waitForTimeout(120); }
}
await page.evaluate(() => { const b = ALM.Sim.S.buildings.find(b => b.type === 'almhaus'); ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x: b.x, z: b.z, dist: 34, az: 1.0 }, true); });
await page.waitForTimeout(600); await page.screenshot({ path: `${out}/ausbau-einhof.png` });
// Abendtrieb und Nacht mit Stallteil, Hühnersteige und Kammer; dann Abriss und Brand eines Wirtsgebäudes
await page.evaluate(() => { const { Sim } = ALM, S = Sim.S; S.clock = 20.8; for (let i = 0; i < 2500; i++) Sim.update(1 / 30); const st = S.buildings.find(b => b.type === 'stall' && !b.host); Sim.damage(st.id, 99, 'fire'); for (let i = 0; i < 300; i++) Sim.update(1 / 30); });
await page.waitForTimeout(1200); await page.screenshot({ path: `${out}/ausbau-nacht.png` });
console.log(errors ? `FEHLER in der Konsole: ${errors}` : 'Konsole sauber');
await browser.close(); process.exit(errors ? 1 : 0);
