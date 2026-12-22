// Prüfsprache: node tools/probe-i18n.mjs → öffnet Menü, Einstellungen, Almanach, Endlosspiel mit vielen Gebäuden und alle Infofenster mit ?lang=xx
// und meldet sichtbare Texte, die nicht aus dem Katalog kommen (kein ⟦…⟧). Dazu: Konsolenfehler und die Wahl der Sprache nach Browsersprache.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const url = 'file://' + fileURLToPath(new URL('../index.html', import.meta.url));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0; const roh = new Map();
const open = async (locale, q) => { const c = await browser.newContext({ locale, viewport: { width: 1440, height: 810 } }), p = await c.newPage();
  p.on('pageerror', e => { bad++; console.log('[pageerror]', locale, e.message, (e.stack || '').split('\n')[1]); }); p.on('console', m => { if (m.type() === 'error') { bad++; console.log('[error]', locale, m.text().slice(0, 300)); } });
  await p.goto(url + '?q=low' + q); await p.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 60000 }); return p; };
const scan = async (p, wo) => { for (const t of await p.evaluate(() => { const out = [], ok = /⟦/, w = document.createTreeWalker(document.getElementById('ui'), NodeFilter.SHOW_TEXT);
    const namen = new Set(ALM.NAMES ? Object.values(ALM.NAMES).flat() : []);
    let tiefe = 0; const roh = s => { let o = ''; for (const ch of s) { if (ch === '⟦') tiefe++; else if (ch === '⟧') tiefe--; else if (!tiefe) o += ch; } return o; };
    while (w.nextNode()) { const n = w.currentNode; if (n.parentElement.closest('style,script,option')) continue; const s = roh(n.data).trim(); if (/[A-Za-zÄÖÜäöüß]{2,}/.test(s)) out.push(s.slice(0, 90)); }
    for (const e of document.querySelectorAll('#ui [title]')) { tiefe = 0; const s = roh(e.title).trim(); if (/[A-Za-zÄÖÜäöüß]{2,}/.test(s)) out.push('title: ' + s.slice(0, 90)); }
    return out; })) if (!roh.has(t)) roh.set(t, wo); };
const sprachen = await Promise.all([['de-DE', 'de'], ['de-CH', 'gsw'], ['fr-CH', 'fr'], ['it-IT', 'it'], ['en-US', 'en'], ['pt-BR', 'en']].map(async ([l, w]) => { const p = await open(l, ''), h = await p.evaluate(() => document.documentElement.lang); await p.context().close(); if (h.split('-')[0] !== w) bad++; return l + '→' + h; }));
console.log('Browsersprache:', sprachen.join('  '));
const p = await open('de-DE', '&lang=xx'); await scan(p, 'Menü');
await p.click('[data-m="settings"]'); await scan(p, 'Einstellungen'); await p.evaluate(() => ALM.UI.closeModal());
await p.click('[data-m="endless"]'); await p.waitForTimeout(200); await scan(p, 'Endlosspiel-Dialog'); await p.evaluate(() => ALM.UI.closeModal());
await p.click('[data-m="start"]'); await p.waitForTimeout(1500); await scan(p, 'Dialog');
await p.evaluate(() => { for (let i = 0; i < 9; i++) ALM.UI.nextDialog(); }); await p.waitForTimeout(500); await scan(p, 'Aufgaben');
await p.evaluate(() => { const S = ALM.Sim.S; ALM.Tutorial.stop(); S.mode = 'endless'; for (const k in S.res) S.res[k] = 200; S.unlocked = ALM.BUILD_ORDER ? ALM.BUILD_ORDER.slice() : Object.keys(ALM.BUILDINGS); ALM.UI.setBuildList(S.unlocked);
  let i = 0; for (const t of Object.keys(ALM.BUILDINGS)) { if (!ALM.BUILDINGS[t].size || ALM.BUILDINGS[t].future) continue; try { ALM.Sim.place(t, -70 + (i % 9) * 17, -70 + Math.floor(i / 9) * 17, 0, { free: true, instant: true }); i++; } catch (e) { /* nicht überall setzbar */ } } for (let k = 0; k < 900; k++) ALM.Sim.update(1 / 30); });
await p.waitForTimeout(500); await scan(p, 'Bauleiste');
const n = await p.evaluate(() => ALM.Sim.S.buildings.length + ALM.Sim.S.agents.length);
for (let i = 0; i < n; i++) { await p.evaluate(i => { const S = ALM.Sim.S, B = S.buildings.length; ALM.UI.select(i < B ? { kind: 'building', ref: S.buildings[i] } : { kind: 'agent', ref: S.agents[i - B] }); }, i); await scan(p, 'Fenster ' + await p.evaluate(i => (ALM.Sim.S.buildings[i] || { type: 'Bewohner' }).type, i)); }
for (const f of ['openPause', 'openTrade']) { await p.evaluate(f => { try { ALM.UI[f](); } catch (e) { /* kein Händler */ } }, f); await scan(p, f); await p.evaluate(() => ALM.UI.closeModal()); }
await p.evaluate(() => ALM.UI.openPause()); await p.click('[data-p="almanach"]').catch(() => {}); const ks = await p.evaluate(() => [...document.querySelectorAll('[data-alm]')].map(e => e.dataset.alm));
for (const k of ks) { await p.evaluate(k => { const e = document.querySelector(`[data-alm="${k}"]`); if (e) e.click(); }, k); await scan(p, 'Almanach ' + k); }
await browser.close();
console.log('ohne Übersetzung sichtbar:', roh.size); for (const [t, w] of roh) console.log('  ', w.padEnd(24), t); console.log(bad ? 'FEHLER ' + bad : 'keine Fehler'); process.exit(bad ? 1 : 0);
