// Prüft „Spielstand als Datei" im Browser: sichern (Download), laden (Dateiauswahl) im Hauptmenü und im Spiel, kaputte Datei.
//   node tools/probe-stand.mjs <ordner>      Vorher: node build.mjs
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const [out = '/tmp'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const base = 'file://' + fileURLToPath(new URL('../index.html', import.meta.url));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, acceptDownloads: true });
const page = await ctx.newPage(); const errs = []; let bad = 0;
const check = (ok, t) => { console.log(ok ? '  ok ' : '  FEHLER ', t); if (!ok) bad++; };
page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); }); page.on('pageerror', e => errs.push('pageerror ' + e.message.slice(0, 160)));
await page.goto(base + '?q=low'); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu');
// Spiel beginnen, etwas spielen, aus dem Pausenmenü sichern
await page.evaluate(() => ALM.Game.startMission('endlos')); await page.waitForFunction(() => ALM.Game.state === 'game'); await page.waitForTimeout(800);
await page.evaluate(() => { for (let i = 0; i < 3000; i++) ALM.Sim.update(1 / 30); ALM.Sim.S.res.taler = 4321; ALM.Game.dev.unlockAll(); });   // Fortschritt: alle Missionen gemeistert
await page.evaluate(() => ALM.UI.openPause()); await page.waitForTimeout(300); await page.screenshot({ path: out + '/stand-pause.png' });
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-p="export"]')]);
const file = out + '/' + dl.suggestedFilename(); await dl.saveAs(file);
const d = JSON.parse(readFileSync(file, 'utf8'));
check(/^almsimulator-endlos-tag\d+-\d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()), 'Dateiname ' + dl.suggestedFilename());
check(d.app === 'almsimulator' && d.save && d.save.sim.res.taler === 4321 && typeof d.version === 'string', `Datei enthält den Stand (4321 Taler), Version „${d.version}“, ${(readFileSync(file).length / 1024).toFixed(0)} KB`);
// Browserdaten löschen (anderes Gerät), im Hauptmenü aus der Datei laden
// (beim Verlassen der Seite speichert das Spiel noch einmal – deshalb erst neu laden, dann im Hauptmenü löschen, dann wieder neu laden)
await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await page.evaluate(() => { localStorage.clear(); }); await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu');
check(await page.evaluate(() => document.querySelector('[data-m="continue"]').disabled), 'nach dem Löschen gibt es nichts fortzusetzen');
await page.screenshot({ path: out + '/stand-menue.png' });
let [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-m="import"]')]); await fc.setFiles(file);
await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.res.taler === 4321, null, { timeout: 30000 }).then(() => check(true, 'Hauptmenü: Stand aus Datei geladen, Spiel läuft'), () => check(false, 'Hauptmenü: Stand aus Datei geladen'));
check(await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('almsim.progress.v1') || '{}'); return p.done && p.done.sommer === true && !!localStorage.getItem('almsim.save.v1'); }), 'Fortschritt und Stand liegen wieder im Browser');
// im laufenden Spiel: kaputte Datei → Hinweis, Stand unverändert
await page.evaluate(() => { ALM.Sim.S.res.taler = 77; });
const kaputt = out + '/kaputt.json'; writeFileSync(kaputt, '{"app":"almsimulator","format":1,"save":{"sim":{"res":{}}}}');
await page.evaluate(() => ALM.UI.openPause()); await page.waitForTimeout(300);
[fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-p="import"]')]); await fc.setFiles(kaputt); await page.waitForTimeout(700);
check(await page.evaluate(() => /nicht ladbar/.test(document.querySelector('#modal-box').textContent) && ALM.Sim.S.res.taler === 77), 'kaputte Datei: Hinweis, Stand unverändert'); await page.screenshot({ path: out + '/stand-kaputt.png' });
await page.evaluate(() => ALM.UI.closeModal());
// im laufenden Spiel: gute Datei → Rückfrage → geladen
await page.evaluate(() => ALM.UI.openPause()); await page.waitForTimeout(300);
[fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-p="import"]')]); await fc.setFiles(file); await page.waitForTimeout(700);
check(await page.evaluate(() => /Spielstand aus Datei laden/.test(document.querySelector('#modal-box').textContent)), 'im Spiel: Rückfrage vor dem Ersetzen'); await page.screenshot({ path: out + '/stand-frage.png' });
await page.evaluate(() => { const b = [...document.querySelectorAll('#modal-box button')].find(q => /^Laden$/.test(q.textContent.trim())); b.click(); });
await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.res.taler === 4321 && !ALM.UI.modal, null, { timeout: 30000 }).then(() => check(true, 'im Spiel: Datei geladen'), () => check(false, 'im Spiel: Datei geladen'));
check(await page.evaluate(() => { const b = JSON.parse(localStorage.getItem('almsim.save.backup') || 'null'); return !!b && b.sim.res.taler === 77; }), 'der ersetzte Stand liegt als Sicherung im Browser');
await page.evaluate(() => { for (let i = 0; i < 600; i++) ALM.Sim.update(1 / 30); });
console.log(bad ? bad + ' FEHLER' : 'alles in Ordnung', '· Konsolenfehler:', errs.length, errs.slice(0, 3).join(' | '));
await browser.close(); process.exit(bad || errs.length ? 1 : 0);
