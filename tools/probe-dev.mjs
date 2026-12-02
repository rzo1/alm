// Prüft das Entwicklermenü (?dev) im Browser: freischalten, Mission starten, Schritt springen, Sieg/Niederlage, alle Enden per Adresse.
//   node tools/probe-dev.mjs <bildordner>      Vorher: node build.mjs
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const [out = '/tmp'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const base = 'file://' + fileURLToPath(new URL('../index.html', import.meta.url));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errs = []; let bad = 0; const check = (ok, t) => { console.log(ok ? '  ok ' : '  FEHLER ', t); if (!ok) bad++; };
async function open(q) { const page = await browser.newPage({ viewport: { width: 1280, height: 760 } }); page.on('console', m => { if (m.type() === 'error') errs.push(q + ': ' + m.text().slice(0, 160)); }); page.on('pageerror', e => errs.push(q + ': pageerror ' + e.message.slice(0, 160))); await page.goto(base + q); return page; }
const victory = page => page.waitForFunction(() => ALM.UI.modal === 'victory', null, { timeout: 30000 }).then(() => page.evaluate(() => ({ h: document.querySelector('#modal-box h2').textContent, p: document.querySelector('#modal-box p').textContent.slice(0, 90) })));
// 1. ohne ?dev: kein Menü
{ const p = await open('?q=low'); await p.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); check(await p.evaluate(() => !document.querySelector('#dev-btn')), 'ohne ?dev gibt es keinen DEV-Knopf'); await p.close(); }
// 2. ?dev: Menü offen, alle Kampagnen wählbar, freischalten
{ const p = await open('?dev&q=low'); await p.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await p.waitForSelector('#dev-box select');
  const n = await p.evaluate(() => document.querySelectorAll('#dev-box select[data-s="mission"] option').length); check(n === 30, `alle 30 Missionen in der Auswahl (${n})`);
  await p.click('[data-d="unlock"]'); check(await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('almsim.progress.v1')).done).length >= 30), 'alle freischalten schreibt den Fortschritt');
  await p.screenshot({ path: out + '/dev-menue.png' });
  // Mission wählen, starten, zu Schritt springen, Schritt erfüllen, Niederlage
  await p.selectOption('[data-s="mission"]', 'zoellner'); await p.selectOption('[data-s="variante"]', 'gewalt'); await p.click('[data-d="start"]');
  await p.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mission === 'zoellner' && ALM.Tutorial.active, null, { timeout: 30000 }); await p.waitForTimeout(600);
  check(await p.evaluate(() => ALM.Sim.S.flags.k4weg === 'gewalt'), 'Variante gesetzt');
  await p.selectOption('[data-s="step"]', '3'); await p.waitForTimeout(500);
  check(await p.evaluate(() => ALM.Sim.S.tut.step === 3), 'Sprung zu Schritt 4'); await p.screenshot({ path: out + '/dev-schritt.png' });
  await p.evaluate(() => { while (ALM.UI.dialogOpen()) ALM.UI.nextDialog(); }); await p.waitForTimeout(300);
  await p.click('[data-d="geld"]'); await p.click('[data-d="h1"]'); await p.click('[data-d="done"]'); await p.waitForTimeout(2500);
  await p.evaluate(() => { while (ALM.UI.dialogOpen()) ALM.UI.nextDialog(); }); await p.waitForTimeout(300);
  check(await p.evaluate(() => ALM.Sim.S.tut.step === 4), 'Schritt erfüllen führt zum nächsten Schritt');
  await p.click('[data-d="lose"]'); await p.waitForTimeout(400); check(await p.evaluate(() => ALM.UI.modal === 'defeat'), 'Niederlage auslösbar');
  await p.close(); }
// 3. Enden per Adresse
for (const e of ['talschaft', 'fahne', 'frei', 'allein', 'offen', 'davon', 'kapelle', 'rein', 'bande', 'fort']) { const p = await open(`?dev&q=low&ende=${e}`); const v = await victory(p).catch(() => null); check(!!v, `Ende ${e}: ${v ? v.h + ' – ' + v.p : 'kein Sieg-Bildschirm'}`); if (e === 'kapelle') await p.screenshot({ path: out + '/dev-ende.png' }); await p.close(); }
// 4. Mission + Schritt per Adresse
{ const p = await open('?dev&q=low&mission=trieb&schritt=4'); await p.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mission === 'trieb' && ALM.Sim.S.tut.step === 3, null, { timeout: 30000 }).then(() => check(true, 'Adresse mission=trieb&schritt=4'), () => check(false, 'Adresse mission=trieb&schritt=4')); await p.close(); }
console.log(bad ? bad + ' FEHLER' : 'alles in Ordnung', '· Konsolenfehler:', errs.length, errs.slice(0, 4).join(' | '));
await browser.close();
process.exit(bad || errs.length ? 1 : 0);
