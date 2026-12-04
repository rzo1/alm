// Sichtprüfung des Easter Eggs „Unheimliche Nächte“ im Browser: node tools/probe-zombie.mjs <outdir> [desktop|touch] [qualität]
// Schaltet den Modus in den Einstellungen ein, beginnt ein Endlosspiel, lässt eine Nacht kommen (Nebel, Untote, Anzeige),
// bietet die Knechte auf, prüft Gefallene/Bestatten, das Ende mit Neubeginn und dass das Tutorial unberührt bleibt. Vorher: node build.mjs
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
const tap = sel => mobile ? page.tap(sel) : page.click(sel);
const shot = async n => { await page.screenshot({ path: `${out}/${scen}-${n}.png` }); console.log('shot', n); };
let bad = 0;
const check = (label, ok, extra = '') => { console.log(ok ? 'ok  ' : 'FEHL', label, extra); if (!ok) bad++; };
const ff = sec => ev(n => { for (let i = 0; i < n * 30; i++) ALM.Sim.update(1 / 30); }, sec);
const hud = () => ev(() => { const e = document.getElementById('zombie-hud'); return e && !e.classList.contains('hidden') ? e.textContent : ''; });

// 1. Schalter in den Einstellungen (ganz unten, standardmäßig aus)
await tap('[data-m="settings"]'); await page.waitForTimeout(400);
check('Schalter steht ganz unten und ist aus', await ev(() => { const b = document.querySelector('[data-t="zombie:0"]'), x = document.querySelector('#modal-box [data-x]'); return !!b && b.classList.contains('on') && (b.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_PRECEDING) > 0; }));
check('Modus ist ohne Schalter aus', !(await ev(() => ALM.Sim.zombie.preferred())));
await tap('[data-t="zombie:1"]'); await page.waitForTimeout(300);
await shot('01-einstellungen');
check('Schalter an → gespeichert und gemeldet', await ev(() => ALM.Sim.zombie.preferred() && JSON.parse(localStorage.getItem('almsim.settings.v1')).zombie === true));
await tap('#modal-box [data-x]'); await page.waitForTimeout(300);
check('Titelbild bleibt unberührt', await ev(() => !ALM.Sim.zombie.enabled() && ALM.Sim.S.zombies.length === 0));

// 2. Tutorial: trotz Schalter aus
await tap('[data-m="start"]'); await page.waitForTimeout(1700);
check('Tutorial: Modus aus', await ev(() => ALM.Sim.S.mode === 'tutorial' && !ALM.Sim.zombie.enabled()));
await ev(() => ALM.Game.startMenu()); await page.waitForTimeout(1500);

// 3. Endlosspiel: Modus an
await tap('[data-m="endless"]'); await page.waitForTimeout(400);
await tap('#modal-box [data-x="go"]'); await page.waitForTimeout(2000);
check('Endlosspiel übernimmt den Schalter', await ev(() => ALM.Sim.S.mode === 'endless' && ALM.Sim.zombie.enabled()));
await page.waitForTimeout(400);
check('Anzeige am Tag', /erste Nacht/.test(await hud()), await hud());
await ev(() => {
  const S = ALM.Sim.S; S.res.bretter = 300; S.res.taler = 300; S.res.proviant = 400; S.res.gewehr = 2; S.res.munition = 80; S.kampf.next = 1e9;
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['feuerstelle', -8, 12, 0], ['waffenkammer', -24, 6, 0], ['holzfaeller', -42, -4, 1]]) ALM.Sim.place(t, x, z, r, { free: true, instant: true });
  for (let i = 0; i < 3600; i++) ALM.Sim.update(1 / 30);
  S.clock = 19.4; ALM.UI.setBuildList(S.unlocked); ALM.Gfx.Cam.set({ x: -8, z: 4, dist: 60, az: 0.5 }, true);
});
await page.waitForTimeout(500);
console.log('Bewohner', await ev(() => ALM.Sim.S.agents.map(a => `${a.name}:${a.status}`).join(' | ')));
await ff(5); await page.waitForTimeout(700); await shot('02-daemmerung');
check('Vorwarnung in der Dämmerung', await ev(() => [...document.querySelectorAll('.toast')].some(t => /Sonne sinkt/.test(t.textContent))));
await ev(() => { ALM.Sim.S.clock = 20.95; ALM.Sim.kampf.muster('all'); }); await ff(6); await page.waitForTimeout(1200);
check('Nacht 1 beginnt', await ev(() => ALM.Sim.zombie.night() === 1 && ALM.Sim.S.zombies.length > 0), await hud());
check('Anzeige in der Nacht', /^☠ Nacht 1 – \d+ Untote/.test(await hud()), await hud());
await ev(() => { const u = ALM.Sim.S.zombies[0]; ALM.Gfx.Cam.set({ x: u.x, z: u.z, dist: 16, az: 0.6 }, true); }); await page.waitForTimeout(900);
await shot('03-auferstehung');
await ff(3); await page.waitForTimeout(900);
await ev(() => { const u = ALM.Sim.S.zombies[0]; ALM.Gfx.Cam.set({ x: u.x, z: u.z, dist: 13, az: 0.6 }, true); }); await page.waitForTimeout(700);
await shot('04-schlurfer');
// Senner und Läufer dazu, Auswahl eines Untoten
await ev(() => { const S = ALM.Sim.S, u = S.zombies[0]; ALM.Sim.zombie.wave(1, { kind: 'senner', x: u.x + 2, z: u.z + 1, quiet: true }); ALM.Sim.zombie.wave(2, { kind: 'laeufer', x: u.x - 2, z: u.z + 2, quiet: true }); });
await ff(5); await page.waitForTimeout(600);
await ev(() => { const u = ALM.Sim.S.zombies.find(q => q.kind === 'senner'); ALM.Gfx.Cam.set({ x: u.x, z: u.z, dist: 14, az: 0.2 }, true); ALM.UI.select({ kind: 'zombie', ref: u }); }); await page.waitForTimeout(800);
await shot('05-senner-auswahl');
check('Infofenster des Untoten mit Angriffsknopf', await ev(() => /Untoter Senner/.test(document.getElementById('info').textContent) && !!document.querySelector('[data-act="zAttack"]')));
await tap('[data-act="zAttack"]'); await page.waitForTimeout(200);
check('Angriffsbefehl kommt an', await ev(() => ALM.Sim.kampf.wehr().some(a => a.duty.zt !== undefined)));
await ev(() => ALM.UI.select(null));
// Kampf am Almhaus
await ev(() => { const S = ALM.Sim.S, w = ALM.Sim.kampf.wehr()[0]; ALM.Sim.zombie.wave(3, { x: w.x + 7, z: w.z + 4, quiet: true }); ALM.Gfx.Cam.set({ x: w.x + 3, z: w.z + 2, dist: 22, az: 0.4 }, true); });
await ff(6); await page.waitForTimeout(1200); await shot('06-kampf');
await ev(() => ALM.Gfx.Cam.set({ x: -8, z: 4, dist: 70, az: 0.5 }, true)); await page.waitForTimeout(900); await shot('07-nacht-uebersicht');
// Gefallener, Bestatten
await ev(() => { const S = ALM.Sim.S, a = S.agents.find(q => q.base === 'knecht'); window.__dead = a.name; ALM.Sim.kampf.hurtAgent(a, 999, 'zombie'); });
await page.waitForTimeout(900);
const nf = await ev(() => ALM.Sim.zombie.fallen().length);
check('Gefallener liegt da', nf >= 1, String(nf));
await ev(() => { const f = ALM.Sim.zombie.fallen()[0]; ALM.Gfx.Cam.set({ x: f.x, z: f.z, dist: 14, az: 0.4 }, true); ALM.UI.select({ kind: 'gefallen', ref: f }); }); await page.waitForTimeout(800);
await shot('08-gefallener');
await tap('[data-act="zBury"]'); await page.waitForTimeout(700);
check('Bestattet: Grab statt Leichnam', await ev(() => ALM.Sim.S.zombie.graves.length === 1 && ALM.Sim.stat('zombie.bestattet') === 1 && !ALM.UI.selection), await ev(() => `gefallen ${ALM.Sim.zombie.fallen().length}, Gräber ${ALM.Sim.S.zombie.graves.length}, Bretter ${Math.floor(ALM.Sim.S.res.bretter)}`));
await shot('09-grab');
// Morgengrauen
await ev(() => { ALM.Gfx.Cam.set({ x: -8, z: 4, dist: 60, az: 0.5 }, true); const S = ALM.Sim.S; for (let i = 0; i < 30 * 200 && ALM.Sim.isNight(); i++) ALM.Sim.update(1 / 30); });
await page.waitForTimeout(600); await shot('10-morgengrauen');
await ff(12); await page.waitForTimeout(500);
check('Im Morgengrauen sind sie fort, Nacht gezählt', await ev(() => ALM.Sim.S.zombies.length === 0 && ALM.Sim.zombie.survived() === 1), await hud());
check('Anzeige am Tag danach', /1 Nacht überstanden/.test(await hud()), await hud());
// Speichern und Laden behält den Modus
await ev(() => { ALM.Game.save(); const d = JSON.parse(localStorage.getItem('almsim.save.v1')); window.__saved = d.sim.zombie.on === true && d.sim.zombie.survived === 1; });
check('Spielstand merkt sich Modus und Zählung', await ev(() => window.__saved));
// Niederlage
await ev(() => {
  const S = ALM.Sim.S; ALM.Sim.kampf.dismiss('all'); S.clock = 22.5;
  for (const a of S.agents.filter(q => q.base === 'knecht')) ALM.Sim.kampf.hurtAgent(a, 999, 'zombie');
  for (const b of S.buildings) if (b.type === 'feuerstelle') ALM.Sim.demolish(b.id);
  for (let i = 0; i < 900; i++) ALM.Sim.update(1 / 30);
  const alm = S.buildings.find(b => b.type === 'almhaus'), d = ALM.Sim.doorOf(alm); ALM.Sim.damage(alm.id, 0.7, 'test');
  ALM.Sim.zombie.wave(10, { x: d[0] + 3, z: d[1] + 7, quiet: true });
  for (let i = 0; i < 30 * 120 && !ALM.Sim.zombie.isOver(); i++) ALM.Sim.update(1 / 30);
});
check('Niederlage erkannt', await ev(() => ALM.Sim.zombie.isOver()), await ev(() => ALM.Sim.zombie.status()));
await page.waitForFunction(() => ALM.UI.modal === 'defeat', null, { timeout: 8000 }).catch(() => {});
await page.waitForTimeout(500); await shot('11-ende');
check('Ende zeigt die überstandenen Nächte und „Neu beginnen“', await ev(() => { const b = document.getElementById('modal-box'); return ALM.UI.modal === 'defeat' && /Die Alm ist gefallen/.test(b.textContent) && !!b.querySelector('[data-z="again"]') && b.querySelector('.z-n').textContent === '1'; }));
check('Bestwert gespeichert', await ev(() => JSON.parse(localStorage.getItem('almsim.zombie.best')) === 1));
await tap('[data-z="again"]'); await page.waitForTimeout(2200);
check('Neu beginnen: frisches Endlosspiel im Modus', await ev(() => ALM.Sim.S.mode === 'endless' && ALM.Sim.zombie.enabled() && !ALM.Sim.zombie.isOver() && ALM.Sim.zombie.survived() === 0 && ALM.Sim.S.day === 1));
await shot('12-neubeginn');
// Schalter wieder aus → nächstes Endlosspiel ohne Modus
await ev(() => ALM.Game.startMenu()); await page.waitForTimeout(1500);
await tap('[data-m="settings"]'); await page.waitForTimeout(300); await tap('[data-t="zombie:0"]'); await tap('#modal-box [data-x]'); await page.waitForTimeout(300);
await tap('[data-m="endless"]'); await page.waitForTimeout(400); await tap('#modal-box [data-x="go"]'); await page.waitForTimeout(2000);
check('Schalter aus: Endlosspiel ohne Modus, keine Anzeige', await ev(() => ALM.Sim.S.mode === 'endless' && !ALM.Sim.zombie.enabled()) && (await hud()) === '');
console.log(`Konsolenfehler: ${errors}, fehlgeschlagene Prüfungen: ${bad}`);
await browser.close();
process.exit(errors || bad ? 1 : 0);
