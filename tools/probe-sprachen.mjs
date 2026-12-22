// Ansichten je Sprache: node tools/probe-sprachen.mjs <ordner> [sprachen …] – Bilder von Menü, Dialog, Spiel, Handel und Almanach;
// meldet Texte, die aus Knöpfen, Reitern und Zeilen herauslaufen (nur, was auf Deutsch noch passt), und Konsolenfehler.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const [out = '/tmp/alm-sprachen', ...ls] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0;
const lauf = async (l, w = 1280, h = 800) => {
  const c = await browser.newContext({ viewport: { width: w, height: h } }), p = await c.newPage(), raus = new Map(), tag = l + '-' + w;
  p.on('pageerror', e => { bad++; console.log('[pageerror]', l, e.message); }); p.on('console', m => { if (m.type() === 'error') { bad++; console.log('[error]', l, m.text().slice(0, 200)); } });
  await p.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=low&lang=' + l); await p.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 60000 }); await p.waitForTimeout(1100);
  const seh = async (wo, bild) => { if (bild) await p.screenshot({ path: `${out}/${tag}-${wo}.png` });
    for (const [k, t] of await p.evaluate(() => [...document.querySelectorAll('#ui button, #ui .row, #ui .bbtn span, #ui .camp h3, #ui h2, #ui h3, #ui .res')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && getComputedStyle(e).overflowX !== 'auto').map(e => [(e.id || e.className || e.tagName) + '|' + (e.dataset.act || e.dataset.build || ''), e.innerText.replace(/\s+/g, ' ').slice(0, 70) + ` (${e.scrollWidth}>${e.clientWidth})`]))) raus.set(wo + '|' + k + '|' + (raus.size && k.endsWith('|') ? t.length : ''), wo + ': ' + t); };
  await seh('menue', true); await p.click('[data-m="settings"]'); await seh('einstellungen', true); await p.evaluate(() => ALM.UI.closeModal()); await p.click('[data-m="endless"]'); await seh('endlos', false); await p.evaluate(() => ALM.UI.closeModal());
  await p.click('[data-m="start"]'); await p.waitForTimeout(1300); await p.evaluate(() => ALM.UI.nextDialog()); await p.waitForTimeout(200); await seh('dialog', true);
  await p.evaluate(() => { for (let i = 0; i < 9; i++) ALM.UI.nextDialog(); const S = ALM.Sim.S; ALM.Tutorial.stop(); S.mode = 'endless'; for (const k in S.res) S.res[k] = 200; S.unlocked = Object.keys(ALM.BUILDINGS).filter(t => ALM.BUILDINGS[t].size && !ALM.BUILDINGS[t].future && !ALM.BUILDINGS[t].fixed); ALM.UI.setBuildList(S.unlocked);
    let i = 0; for (const t of S.unlocked.concat('almhaus')) { try { ALM.Sim.place(t, -70 + (i % 9) * 17, -70 + Math.floor(i / 9) * 17, 0, { free: true, instant: true }); i++; } catch (e) { /* nicht setzbar */ } } for (let k = 0; k < 900; k++) ALM.Sim.update(1 / 30); });
  const typen = await p.evaluate(() => ALM.Sim.S.buildings.map(b => b.type));
  for (let i = 0; i < typen.length; i++) { await p.evaluate(i => ALM.UI.select({ kind: 'building', ref: ALM.Sim.S.buildings[i] }), i); await seh('fenster-' + typen[i], ['stall', 'wirtshaus'].includes(typen[i])); }
  await p.evaluate(() => { ALM.UI.select({ kind: 'agent', ref: ALM.Sim.S.agents[0] }); ALM.Sim.spawnTrader(); for (let k = 0; k < 4000 && ALM.Sim.S.trader && ALM.Sim.S.trader.state !== 'waiting'; k++) ALM.Sim.update(1 / 30); ALM.UI.openTrade(); }); await seh('handel', true);
  await p.evaluate(() => { ALM.UI.closeModal(); ALM.UI.openPause(); }); await seh('pause', false); await p.click('[data-p="almanach"]'); await seh('almanach', true); await c.close(); return raus; };
const alle = ls.length ? ls : ['en', 'fr', 'it', 'gsw'], [de, deK, ...rest] = await Promise.all([lauf('de'), lauf('de', 844, 390), ...alle.flatMap(l => [lauf(l), lauf(l, 844, 390)])]);
alle.forEach((l, i) => { for (const [r, d, b] of [[rest[2 * i], de, 'Schirm'], [rest[2 * i + 1], deK, 'Handy']]) { const neu = [...r].filter(([k]) => !d.has(k)); console.log(l, b, 'läuft heraus:', neu.length); for (const [, t] of neu.slice(0, 30)) console.log('   ', t); } });
await browser.close(); console.log(bad ? 'FEHLER ' + bad : 'keine Fehler'); process.exit(bad ? 1 : 0);
