// Spielt eine Mission der Kampagne im echten Browser bis zum Sieg durch (Zeitraffer über ALM.Sim.update, Bauen über
// ALM.Game.startPlacing/confirmPlacing) und macht je Schritt ein Bild. Das Drehbuch ist dasselbe wie in den Logiktests
// (tools/missionbot.mjs). Vorher: node build.mjs
//   node tools/play-mission.mjs <sommer|bluete|schulden|markttag|tutorial|sauwetter|rauch|wirt|musikanten|almfest|pass|wolle|hirtenhund|steinschlag|trieb|eis> <bildordner> [grafikstufe]
// Das Tutorial hat zusätzlich sein eigenes Skript mit echten Klicks: tools/play.mjs
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { makeApi, BOTS } from './missionbot.mjs';
const [id = 'sommer', out = '/tmp', q = 'low', profil = ''] = process.argv.slice(2);   // profil: Entscheidungsprofil der Kampagne V (tools/missionbot5.mjs)
if (!BOTS[id]) { console.log('Unbekannte Mission:', id); process.exit(1); }
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const seen = new Set(); let errors = 0;
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); if (m.type() === 'error') errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?alle&q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1200);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async n => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${id}-${n}.png` }); };
// Drehbuch in die Seite geben
await page.evaluate(`window.__bot = (() => { const makeApi = ${makeApi.toString()}; const A = makeApi(window.ALM, true); const bots = { ${BOTS[id].toString()} }; return () => bots[${JSON.stringify(id)}](A); })();`);
if (profil) await page.evaluate(p => { window.ALM.profil = p; }, profil);
await shot('00-menue');
if (id !== 'tutorial') await page.evaluate(id => ALM.UI.zeige(`[data-m="mission:${id}"]`), id);   // Missionslisten blättern: zur Seite mit der Mission
await page.click(id === 'tutorial' ? '[data-m="start"]' : `[data-m="mission:${id}"]`);
await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'tutorial', null, { timeout: 15000 });
await page.waitForTimeout(900);
const mission = await ev(() => ({ id: ALM.Sim.S.mission, title: ALM.MISSIONS[ALM.Sim.S.mission].title, steps: ALM.MISSIONS[ALM.Sim.S.mission].steps.map(s => s.id) }));
if (mission.id !== id) { console.log('Falsche Mission gestartet:', mission.id); process.exit(1); }
console.log(`== ${id}: ${mission.title} (${mission.steps.length} Schritte)`);
await shot('01-einleitung');
const state = () => ev(() => { const S = ALM.Sim.S, m = ALM.MISSIONS[S.mission], st = m.steps[S.tut.step]; return { game: ALM.Game.state, modal: ALM.UI.modal, step: st ? st.id : 'ende', phase: S.tut.phase, t: S.t, day: S.day, clock: S.clock, dlg: ALM.UI.dialogOpen() }; });
let last = null, t0 = 0, n = 1, guard = 0, s;
for (;;) {
  s = await state();
  if (s.game === 'cine') break;
  if (s.modal === 'defeat') { console.log('NIEDERLAGE:', await ev(() => document.querySelector('#modal-box p').textContent)); await shot('niederlage'); await browser.close(); process.exit(1); }
  if (s.dlg) { await ev(() => { ALM.UI.nextDialog(); ALM.UI.nextDialog(); }); await page.waitForTimeout(90); continue; }
  if (s.phase === 'goals' && s.step !== last) {
    if (last) console.log(`  ${last.padEnd(14)} ${String(Math.round(s.t - t0)).padStart(5)} s   Tag ${s.day}, ${s.clock.toFixed(1)} Uhr`);
    last = s.step; t0 = s.t; await page.waitForTimeout(300); await shot(String(++n).padStart(2, '0') + '-' + s.step);
  }
  if (s.phase === 'goals') { await ev(() => { window.__bot(); for (let i = 0; i < 90; i++) ALM.Sim.update(1 / 30); }); await page.waitForTimeout(45); }
  else await page.waitForTimeout(120);
  if (++guard > 9000 || s.t > 6000) { console.log('TIMEOUT im Schritt', s.step, s.phase, '· Aufgaben:', await ev(() => document.querySelector('#objectives').innerText.replace(/\n/g, ' | '))); await shot('timeout'); await browser.close(); process.exit(1); }
}
console.log(`  ${last.padEnd(14)} ${String(Math.round(s.t - t0)).padStart(5)} s   Tag ${s.day}, ${s.clock.toFixed(1)} Uhr`);
console.log(`SIEG nach ${Math.round(s.t)} s Spielzeit (${(s.t / 60).toFixed(1)} min bei 1×) ·`, await ev(() => { const S = ALM.Sim.S; return `${S.agents.length} Bewohner, ${S.cows.length} Kühe, ${Math.floor(S.res.taler)} Taler`; }));
await page.waitForTimeout(6000); await shot('90-abspann');
await page.waitForFunction(() => ALM.UI.modal === 'victory', null, { timeout: 60000 });
await shot('91-sieg');
const v = await ev(() => ({ title: document.querySelector('#modal-box h2').textContent, stats: [...document.querySelectorAll('#modal-box .v-stats > div')].map(d => d.querySelector('b').textContent + ' ' + d.querySelector('small').textContent), next: !!document.querySelector('[data-v="next"]'), nextText: document.querySelector('#modal-box .v-next').textContent }));
console.log('Sieg-Bildschirm:', v.title, '·', v.stats.join(' · '), '·', v.nextText);
console.log('Fortschritt gespeichert:', await ev(() => localStorage.getItem('almsim.progress.v1')), '· Konsolenfehler:', errors);
await browser.close();
process.exit(errors ? 1 : 0);
