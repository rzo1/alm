// Sichtprüfung der Kampagne im Browser: Gibt es die Bedienelemente wirklich, auf die die Missionen mit ihren Hervorhebungen (hl) zeigen?
// Dazu je ein Bild vom Missionsstart mit Aufgabenliste (und Stichtag). Vorher: node build.mjs
//   node tools/probe-kampagne.mjs <bildordner> [grafikstufe]
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const [out = '/tmp', q = 'low'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
let errors = 0, bad = 0;
page.on('console', m => { if (m.type() === 'error') { errors++; console.log('[error]', m.text().slice(0, 300)); } });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message); });
const ev = (fn, arg) => page.evaluate(fn, arg);
const check = (label, ok) => { console.log(ok ? 'ok  ' : 'FEHL', label); if (!ok) bad++; };
const visible = sel => ev(sel => { const e = document.querySelector(sel); return !!e && !!e.offsetParent; }, sel);
async function start(id) {
  await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?alle&q=' + q);
  await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
  await page.waitForTimeout(800);
  check(`${id}: im Menü wählbar`, await ev(id => { const b = document.querySelector(`[data-m="mission:${id}"]`); return !!b && !b.disabled; }, id));
  await page.click(`[data-m="mission:${id}"]`); await page.waitForTimeout(250);
  if (await visible('[data-c="yes"]')) await page.click('[data-c="yes"]');   // „Spielstand überschreiben?“ nach der vorigen Mission
  await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'tutorial', null, { timeout: 15000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/probe-${id}-dialog.png` });
  for (let i = 0; i < 12 && await ev(() => ALM.UI.dialogOpen()); i++) { await ev(() => { ALM.UI.nextDialog(); ALM.UI.nextDialog(); }); await page.waitForTimeout(100); }
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/probe-${id}-ziele.png` });
  check(`${id}: Aufgabenliste sichtbar`, await visible('#objectives .goal'));
}
// wählt das erste Gebäude des Typs an (auch Einbauten); put = vorher kostenlos hinstellen
const sel = (type, put) => ev(([type, put]) => {
  const S = ALM.Sim.S; if (!S.unlocked.includes(type) && ALM.BUILDINGS[type].cost) S.unlocked.push(type);
  if (put && !ALM.Sim.builtOf(type).length) ALM.Sim.place(type, put[0], put[1], 0, { free: true, instant: true });
  const b = ALM.Sim.builtOf(type)[0]; ALM.UI.select(b ? { kind: 'building', ref: b } : null); return !!b;
}, [type, put]);
const has = async (label, selector) => { await page.waitForTimeout(250); check(label + ' → ' + selector, await visible(selector)); };

await start('sommer');
check('sommer: erstes Ziel zeigt auf „Ausbauen“', await ev(() => ALM.MISSIONS.sommer.steps[0].goals[0].hl === '[data-act="upgrade"]'));
await sel('wohnhuette'); await has('Wohnhütte', '[data-act="upgrade"]');
await ev(() => { ALM.Sim.S.unlocked.push('kueche'); ALM.Sim.S.res.bretter = 99; ALM.Sim.S.res.taler = 300; }); await sel('almhaus'); await has('Almhaus', '[data-act="upgrade"]'); await has('Almhaus', '[data-act="annex:kueche"]');
await sel('huehnerstall', [-20, 4]); await has('Hühnerstall', '[data-act="buyhen"]');
await sel('fischer', [48, 18]); await has('Fischerhütte am Bach', '[data-ev^="shore:"]');
await ev(() => ALM.Sim.damage(ALM.Sim.builtOf('fischer')[0].id, 0.3, 'flood')); await sel('fischer'); await has('beschädigte Fischerhütte', '[data-act="repair"]');
await sel('kapelle'); await has('Kapelle', '[data-act="kfringin"]');
await sel('stall'); await has('Stall', '[data-act="buycow"]');
await ev(() => { const S = ALM.Sim.S; S.flags.wehr = true; ALM.UI.select({ kind: 'agent', ref: S.agents.find(a => a.base === 'sepp') }); }); await has('Sepp', '[data-act="kMuster"]');
await page.click('[data-act="kMuster"]'); await has('aufgebotener Sepp', '[data-act="kDismissSel"]'); await ev(() => ALM.UI.select(null)); await has('Wehrleute', '#kampf-all');
await page.click('#kampf-all'); await has('nach „Alle Wehrleute“', '[data-act="kDismissSel"]');
await ev(() => { ALM.Sim.kampf.dismiss('all'); ALM.Sim.spawnTrader(); const t = ALM.Sim.S.trader; t.x = ALM.Sim.MARKET[0]; t.z = ALM.Sim.MARKET[1]; t.pi = t.path.length; for (let i = 0; i < 30; i++) ALM.Sim.update(1 / 30); });
await has('Händler am Almhaus', '#trade-btn');
await page.click('#trade-btn'); await page.waitForTimeout(300); check('Handelsfenster ohne falsche Zielmarken', await ev(() => !/verkauft \d+ \/ \d+/.test(document.querySelector('#modal-box').textContent))); await ev(() => ALM.UI.closeModal());

await start('bluete');
check('bluete: Stichtag in der Aufgabenliste', await ev(() => /Liefertermin: Tag 4, 18 Uhr/.test(document.querySelector('#objectives').textContent) && !!document.querySelector('#objectives .goal.info')));
await sel('kueche'); await has('Almküche (Einbau)', '[data-act="rec_kuchen"]');
await page.click('[data-act="rec_kuchen"]'); check('Hollerkuchen abgeschaltet', await ev(() => !ALM.Sim.hof.recipeOn(ALM.Sim.builtOf('kueche')[0], 'kuchen')));
await sel('wirtshaus', [74, 50]); await ev(() => { for (let i = 0; i < 60; i++) ALM.Sim.update(1 / 30); }); await sel('wirtshaus'); await has('Berggasthaus', '[data-act="ausschank_sirup"]');
await page.click('[data-act="ausschank_sirup"]'); check('Sirup im Ausschank gesperrt', await ev(() => !ALM.Sim.gaeste.serves('sirup')));
await ev(() => { ALM.Sim.spawnTrader(); const t = ALM.Sim.S.trader; t.x = ALM.Sim.MARKET[0]; t.z = ALM.Sim.MARKET[1]; t.pi = t.path.length; for (let i = 0; i < 30; i++) ALM.Sim.update(1 / 30); });
await page.waitForTimeout(300); await page.click('#trade-btn'); await page.waitForTimeout(300);
check('Handelsfenster zeigt die Zielmarke der Mission (80 Flaschen)', await ev(() => /verkauft \d+ \/ 80/.test(document.querySelector('#modal-box').textContent)));
await page.screenshot({ path: `${out}/probe-bluete-handel.png` }); await ev(() => ALM.UI.closeModal());

await start('schulden');
check('schulden: Rate und Stichtag in der Aufgabenliste', await ev(() => /Erste Rate/.test(document.querySelector('#objectives').textContent) && /Letzte Rate: Tag 4/.test(document.querySelector('#objectives').textContent)));
await ev(() => { ALM.Sim.S.unlocked.push('waffenkammer'); ALM.Sim.S.res.bretter = 99; }); await sel('almhaus'); await has('Almhaus', '[data-act="annex:waffenkammer"]');

await start('markttag');
await sel('waffenkammer'); await has('Waffenkammer (Einbau)', '[data-act="kMusterAll"]');
check('markttag: Herbst zu Beginn', await ev(() => ALM.Sim.S.season === 'herbst'));
await ev(() => ALM.Tutorial.ACT.season({ to: 'winter' })); await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/probe-markttag-winter.png` });

console.log(bad ? `${bad} Prüfung(en) fehlgeschlagen` : 'alle Prüfungen bestanden', '· Konsolenfehler:', errors);
await browser.close();
process.exit(bad || errors ? 1 : 0);
