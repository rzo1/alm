// Sichtprüfung der Kampagne im Browser: Gibt es die Bedienelemente wirklich, auf die die Missionen mit ihren Hervorhebungen (hl) zeigen?
// Dazu je ein Bild vom Missionsstart mit Aufgabenliste (und Stichtag). Vorher: node build.mjs
//   node tools/probe-kampagne.mjs <bildordner> [grafikstufe]
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out = '/tmp', q = 'low'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
let errors = 0, bad = 0;
page.on('console', m => { if (m.type() === 'error') { errors++; console.log('[error]', m.text().slice(0, 300)); } });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message); });
blaettern(page);   // Fenster mit Reitern/Seiten: vor jedem echten Klick zur Seite mit dem Ziel blättern (im Spiel tut das die Hervorhebung der Mission)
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
// Einbau-Knöpfe liegen ab vier Möglichkeiten in einer eingeklappten Liste (im Spiel öffnet sie der Missionshinweis von selbst)
const has = async (label, selector) => {
  await page.waitForTimeout(250); await ev(s => { ALM.UI.zeige(s); }, selector);
  if (selector.includes('annex:') && !(await visible(selector)) && await page.locator('[data-act="annexlist"]').count()) { await page.click('[data-act="annexlist"]'); await page.waitForTimeout(250); }
  check(label + ' → ' + selector, await visible(selector));
};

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

// ------------------------------ Kampagne II „Speck und Gaudi“ ------------------------------
const trader = () => ev(() => { ALM.Sim.spawnTrader(); const t = ALM.Sim.S.trader; t.x = ALM.Sim.MARKET[0]; t.z = ALM.Sim.MARKET[1]; t.pi = t.path.length; for (let i = 0; i < 30; i++) ALM.Sim.update(1 / 30); });
const hlNow = () => ev(() => { const S = ALM.Sim.S, st = ALM.MISSIONS[S.mission].steps[S.tut.step], g = st.goals.find(q => !S.tut.done[q.id] && !(q.after && !S.tut.done[q.after])); return g && g.hl; });
const rich = () => ev(() => { ALM.Sim.S.res.bretter = 99; ALM.Sim.S.res.taler = 400; });

await start('sauwetter');
check('sauwetter: erstes Ziel hebt den Saustall in der Bauleiste hervor (Kategorie öffnet sich)', await hlNow() === '[data-build="saustall"]' && await visible('[data-build="saustall"]'));
await sel('saustall', [-50, 30]); await rich(); await sel('saustall'); await has('Saustall', '[data-act="buypig"]');
await ev(() => { const b = ALM.Sim.builtOf('saustall')[0]; ALM.Sim.sau.addPig(b.id, { kg: 100 }); ALM.Sim.sau.addPig(b.id, { kg: 60 }); ALM.Sim.sau.sicken(); ALM.Sim.S.res.medizin = 1; }); await sel('saustall');
await has('Saustall mit krankem Schwein', '[data-act="sautreat"]'); await has('Saustall mit schlachtreifem Schwein', '[data-act="sauripe"]'); await has('Saustall', '[data-act="saushut"]');
await sel('wirtshaus'); await has('Berggasthaus am Bach', '[data-ev^="shore:"]');
await sel('almhuette'); await has('Almhütte am Bach', '[data-ev^="shore:"]');
await sel('sennerei'); await has('Sennerei', '[data-act="staff+"]');
await page.screenshot({ path: `${out}/probe-sauwetter-stall.png` });

await start('rauch');
check('rauch: Stichtag in der Aufgabenliste', await ev(() => /Liefertermin: Tag 3, 18 Uhr/.test(document.querySelector('#objectives').textContent)));
await sel('saustall'); await has('Saustall (drei schlachtreife)', '[data-act="sauripe"]');
await ev(() => { ALM.Sim.S.unlocked.push('raeucherkammer'); ALM.UI.setBuildList(ALM.Sim.S.unlocked); }); await rich(); await sel('almhaus');
// die Einbau-Auswahl ist ab vier Möglichkeiten eingeklappt (im Spiel öffnet sie der Missionshinweis von selbst)
if (!(await page.locator('[data-act="annex:raeucherkammer"]').count()) && await page.locator('[data-act="annexlist"]').count()) await page.click('[data-act="annexlist"]');
await has('Almhaus', '[data-act="annex:raeucherkammer"]');
await page.click('[data-act="annex:raeucherkammer"]'); await ev(() => { for (let i = 0; i < 900; i++) ALM.Sim.update(1 / 30); });
await sel('raeucherkammer'); await has('Räucherkammer (Einbau)', '[data-act="smokeSafe1"]');
await page.click('[data-act="smokeSafe1"]'); check('Glut abgedeckt', await ev(() => ALM.Sim.sau.smokehouse(ALM.Sim.builtOf('raeucherkammer')[0].id).safe));
await sel('holzfaeller'); await has('Holzfällerhütte mit kahlem Arbeitsgebiet', '[data-act="waldArea"]'); await has('Holzfällerhütte', '[data-act="waldReset"]');
await trader(); await page.waitForTimeout(300); await page.click('#trade-btn'); await page.waitForTimeout(300);
check('Handelsfenster zeigt die Zielmarke der Mission (24 Seiten Speck)', await ev(() => /verkauft \d+ \/ 24/.test(document.querySelector('#modal-box').textContent)));
await ev(() => ALM.UI.closeModal());

await start('wirt');
check('wirt: Saisonschluss in der Aufgabenliste', await ev(() => /Saisonschluss: Tag 4, 18 Uhr/.test(document.querySelector('#objectives').textContent)));
await sel('wirtshaus'); await has('Berggasthaus', '[data-act="ausschank_speck"]');
await page.click('[data-act="ausschank_speck"]'); check('Speck im Ausschank freigegeben', await ev(() => ALM.Sim.gaeste.serves('speck')));
await sel('saustall'); await has('alter Saustall', '[data-act="demolish"]');
await page.screenshot({ path: `${out}/probe-wirt-stall.png` });
await ev(() => ALM.Tutorial.ACT.guests({ n: 1, opt: { goal: 'einkehr', arrived: true }, name: 'Dr. Federl', flag: 'k2kritiker' })); await page.waitForTimeout(600);
await ev(() => ALM.UI.dialog([{ who: 'federl', text: 'Gestatten, Doktor Federl.' }, { who: 'alois', text: 'Griaß eich!' }])); await page.waitForTimeout(500);
check('Porträt des Reiseschriftstellers', await ev(() => document.querySelector('#dlg-name').textContent === 'Dr. Federl, Reiseschriftsteller' && document.querySelector('#dlg-portrait').src.length > 2000));
await page.screenshot({ path: `${out}/probe-wirt-federl.png` });
await ev(() => { ALM.UI.nextDialog(); ALM.UI.nextDialog(); }); await page.waitForTimeout(500);
check('Porträt des Kapellmeisters', await ev(() => document.querySelector('#dlg-name').textContent === 'Kapellmeister Alois'));
await page.screenshot({ path: `${out}/probe-wirt-alois.png` });
await ev(() => { ALM.UI.nextDialog(); ALM.UI.nextDialog(); });

await start('musikanten');
check('musikanten: erstes Ziel hebt den Tanzboden in der Bauleiste hervor', await hlNow() === '[data-build="tanzboden"]' && await visible('[data-build="tanzboden"]'));
check('musikanten: Liefertermin in der Aufgabenliste', await ev(() => /Liefertermin: Tag 4, 12 Uhr/.test(document.querySelector('#objectives').textContent)));
await rich(); await sel('almhaus'); await has('Almhof', '[data-act="annex:brennerei"]');
await sel('tanzboden', [0, 14]); await sel('tanzboden'); await has('Tanzboden', '[data-act="gdAbend1"]'); await has('Tanzboden', '[data-act="gdPlan"]'); await has('Tanzboden', '[data-act="gdArt_tanz"]');
await page.click('[data-act="gdMusi_2"]'); await page.waitForTimeout(200); await page.click('[data-act="gdPlan"]'); await page.waitForTimeout(300);
check('Tanzabend angesetzt', await ev(() => { const f = ALM.Sim.gaudi.fest(); return !!f && f.art === 'tanz' && f.opt.musi === 2; }));
await sel('tanzboden'); await has('Tanzboden mit angesetztem Fest', '[data-act="gdCancel"]');
await page.screenshot({ path: `${out}/probe-musikanten-fest.png` });

await start('almfest');
check('almfest: Kirchweih-Stichtag in der Aufgabenliste', await ev(() => /Kirchweih: Tag 4, 12 Uhr/.test(document.querySelector('#objectives').textContent)));
check('almfest: Herbst, Ruf-Stufe „Ausflugsziel“', await ev(() => ALM.Sim.S.season === 'herbst' && ALM.Sim.gaudi.milestone().stufe === 2));
await sel('tanzboden'); await has('Tanzboden', '[data-act="gdArt_kirchweih"]'); await has('Tanzboden', '[data-act="gdPlan"]');
await sel('saustall'); await has('Saustall', '[data-act="saushut"]');
await sel('kapelle'); await has('Kapelle', '[data-act="kfringin"]');
await ev(() => { ALM.UI.select({ kind: 'agent', ref: ALM.Sim.S.agents.find(a => a.base === 'sepp') }); }); await has('Sepp', '[data-act="kMuster"]');
await page.screenshot({ path: `${out}/probe-almfest.png` });

// Menü: Kampagne II wird spielbar, sobald Kampagne I gemeistert ist (ohne ?alle)
async function menu(done) {
  await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
  await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
  await ev(done => { localStorage.removeItem('almsim.save.v1'); localStorage.setItem('almsim.progress.v1', JSON.stringify({ tutorialDone: !!done.tutorial, done })); }, done);
  await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 }); await page.waitForTimeout(600);
  return ev(() => Object.fromEntries([...document.querySelectorAll('[data-m^="mission:"]')].map(b => [b.dataset.m.slice(8), !b.disabled])));
}
let m = await menu({ tutorial: true, sommer: true });
check('Menü: ohne gemeisterte Kampagne I ist „Sauwetter“ gesperrt', m.sauwetter === false || m.sauwetter === undefined);
m = await menu({ tutorial: true, sommer: true, bluete: true, schulden: true, markttag: true });
check('Menü: nach Kampagne I ist „Sauwetter“ spielbar, „Rauch überm Dach“ noch nicht', m.sauwetter === true && !m.rauch);
await page.screenshot({ path: `${out}/probe-menue-kampagne2.png` });
m = await menu({ tutorial: true, sommer: true, bluete: true, schulden: true, markttag: true, sauwetter: true, rauch: true, wirt: true, musikanten: true });
check('Menü: „Das größte Almfest“ wird nach vier Missionen frei', m.almfest === true);
await ev(() => localStorage.removeItem('almsim.progress.v1'));

// ------------------------------ Kampagne III „Schafe und Gletscher“ ------------------------------
{
  const fast = n => ev(n => { for (let i = 0; i < n; i++) ALM.Sim.update(1 / 30); }, n);
  const selAgent = name => ev(name => { const a = ALM.Sim.S.agents.find(q => q.name === name); ALM.UI.select(a ? { kind: 'agent', ref: a } : null); return !!a; }, name);
  const click = async s => { await page.click(s); await page.waitForTimeout(300); };

  await start('pass');
  check('pass: Hochgebirge geladen, Steig zum Schafjoch vorhanden', await ev(() => ALM.Terrain.map.land === 'hochgebirge' && ALM.Terrain.route('pass').length > 10 && ALM.Sim.S.cows.length === 0));
  await trader(); await has('pass: Händler am Almhaus', '#trade-btn');
  await ev(() => { const S = ALM.Sim.S; S.res.bretter = 30; S.tut.done.h = true; for (let i = 0; i < 30; i++) ALM.Sim.update(1 / 30); }); await page.waitForTimeout(400);
  check('pass: zweites Ziel hebt die Schäferei in der Bauleiste hervor', await hlNow() === '[data-build="schaeferei"]' && await visible('[data-build="schaeferei"]'));
  await sel('schaeferei', [7, -32]); await fast(300);
  await ev(() => { const b = ALM.Sim.builtOf('schaeferei')[0]; ALM.Sim.schafe.away().push({ f: b.id, n: 12, wo: 'pass', zweck: 'kauf', day: 1, wool: 0.3 }); ALM.Sim.schafe.add(4, { f: b.id }); });
  await sel('schaeferei'); await has('Schäferei mit Herde jenseits des Jochs', '[data-act="sfT_pass_holen"]'); await has('Schäferei', '[data-act="staff+"]'); await has('Schäferei', '[data-act="sfKeep"]'); await has('Schäferei', '[data-act="sfBuy1"]');
  await page.screenshot({ path: `${out}/probe-pass-schaeferei.png` });

  await start('wolle');
  check('wolle: Liefertermin in der Aufgabenliste', await ev(() => /Liefertermin: Tag 3, 18 Uhr/.test(document.querySelector('#objectives').textContent)));
  await sel('schaeferei'); await has('Schäferei', '[data-act="staff+"]');
  await ev(() => { ALM.Sim.S.unlocked.push('webstube', 'wetterhahn'); ALM.UI.setBuildList(ALM.Sim.S.unlocked); }); await rich(); await sel('almhaus'); await has('Almhaus', '[data-act="annex:webstube"]');
  await click('[data-act="annex:webstube"]'); await fast(900); await sel('webstube'); await has('Webstube (Einbau)', '[data-act="sfJanker"]'); await has('Webstube', '[data-act="staff+"]');
  check('wolle: Wetterhahn steht in der Bauleiste', await ev(() => !!document.querySelector('[data-build="wetterhahn"]')));
  await trader(); await page.waitForTimeout(300); await click('#trade-btn');
  check('Handelsfenster zeigt die Zielmarke der Mission (12 Ballen Loden)', await ev(() => /verkauft \d+ \/ 12/.test(document.querySelector('#modal-box').textContent)));
  await ev(() => ALM.UI.closeModal());

  await start('hirtenhund');
  await sel('schaeferei'); await has('Schäferei ohne Hund', '[data-act="sfDog"]'); await has('Schäferei', '[data-act="sfBuy5"]');
  await click('[data-act="sfDog"]'); check('Hirtenhund gekauft', await ev(() => ALM.Sim.S.dogs.length === 1));
  // Der alte Sepp bleibt in dieser Kampagne auf der Alm (Sonderauftrag 'altenteil'): Er lässt sich nicht aufbieten – ein Knecht schon
  await ev(() => { const S = ALM.Sim.S; S.flags.wehr = true; ALM.UI.select({ kind: 'agent', ref: S.agents.find(a => a.base === 'sepp') }); }); await page.waitForTimeout(300);
  check('Sepp bleibt daheim: kein „Aufbieten“', !(await visible('[data-act="kMuster"]')) && await ev(() => ALM.Sim.S.agents.find(a => a.base === 'sepp').duty.k === 'altenteil'));
  await ev(() => { const S = ALM.Sim.S; ALM.UI.select({ kind: 'agent', ref: S.agents.find(a => a.base === 'knecht' && !a.duty && ALM.Sim.kampf.eligible(a)) }); }); await has('Knecht', '[data-act="kMuster"]');
  await click('[data-act="kMuster"]'); await has('aufgebotener Knecht', '[data-act="kPre_alm"]'); await has('aufgebotener Knecht', '[data-act="kPatrol"]');
  await click('[data-act="kPre_alm"]'); check('Streife „Um die Alm“ eingerichtet', await ev(() => ALM.Sim.stat('kampf.streifen') >= 1));
  await ev(() => ALM.Sim.kampf.dismiss('all')); await page.screenshot({ path: `${out}/probe-hirtenhund.png` });

  await start('steinschlag');
  check('steinschlag: erstes Ziel zeigt auf „Zum Bergführer machen“', await hlNow() === '[data-act="sfGuideOn"]');
  await selAgent('Korbinian'); await has('Korbinian', '[data-act="sfGuideOn"]');
  await click('[data-act="sfGuideOn"]'); check('Korbinian ist Bergführer', await ev(() => { const a = ALM.Sim.schafe.guide(); return !!a && a.name === 'Korbinian'; }));
  await rich(); await ev(() => { ALM.Sim.S.res.eisen = 9; }); await sel('kapelle'); await has('Kapelle', '[data-berg="open"]');
  await click('[data-berg="open"]'); await has('„Steig und Gipfel“', '[data-berg="seg:vorfeld"]'); await has('„Steig und Gipfel“', '[data-berg="seg:joch"]');
  await page.screenshot({ path: `${out}/probe-steinschlag-steig.png` });
  await click('[data-berg="seg:vorfeld"]'); await has('Gletschervorfeld', '[data-berg="sec:vorfeld:stangen"]');
  await click('[data-berg="sec:vorfeld:stangen"]'); check('Bautrupp fürs Gletschervorfeld bestellt', await ev(() => !!ALM.Sim.berg.segments().find(s => s.id === 'vorfeld').job));
  for (const [seg, art] of [['zunge', 'steg'], ['bruch', 'steg'], ['joch', 'seil'], ['firn', 'verbau'], ['wand', 'seil'], ['grat', 'seil']]) {   // zuletzt der Klettersteig auf den Eiskogel
    await ev(() => ALM.UI.closeModal && ALM.UI.closeModal()); await sel('kapelle'); await click('[data-berg="open"]'); await click(`[data-berg="seg:${seg}"]`); await has(`Abschnitt ${seg}`, `[data-berg="sec:${seg}:${art}"]`);
  }
  await ev(() => ALM.UI.closeModal && ALM.UI.closeModal());
  await ev(() => ALM.UI.dialog([{ who: 'korbinian', text: 'Am Seil. Hinter mir.' }, { who: 'pfarrer', text: 'Grüß Gott beisammen!' }])); await page.waitForTimeout(500);
  check('Porträt des Bergführers', await ev(() => document.querySelector('#dlg-name').textContent === 'Bergführer Korbinian' && document.querySelector('#dlg-portrait').src.length > 2000));
  await page.screenshot({ path: `${out}/probe-steinschlag-korbinian.png` });
  await ev(() => { ALM.UI.nextDialog(); ALM.UI.nextDialog(); }); await page.waitForTimeout(500);
  check('Porträt des Pfarrers', await ev(() => document.querySelector('#dlg-name').textContent === 'Pfarrer Ägidius' && document.querySelector('#dlg-portrait').src.length > 2000));
  await page.screenshot({ path: `${out}/probe-eis-pfarrer.png` });
  await ev(() => { ALM.UI.nextDialog(); ALM.UI.nextDialog(); });

  await start('trieb');
  check('trieb: Viehmarkt als Stichtag in der Aufgabenliste, Herbst', await ev(() => /Viehmarkt am Joch: Tag 3, 18 Uhr/.test(document.querySelector('#objectives').textContent) && ALM.Sim.S.season === 'herbst'));
  await ev(() => { ALM.Sim.S.unlocked.push('unterstand'); ALM.UI.setBuildList(ALM.Sim.S.unlocked); });
  if (await page.locator('.bb-tab[data-cat="vieh"]').count()) await click('.bb-tab[data-cat="vieh"]');
  check('trieb: Unterstand steht in der Bauleiste (Vieh)', await visible('[data-build="unterstand"]'));
  await ev(() => ALM.Sim.place('unterstand', 22, -54, 0, { free: true, instant: true }));
  await sel('schaeferei'); await has('Schäferei', '[data-act="sfH2"]'); await has('Schäferei', '[data-act="sfT_pass_verkauf"]');
  await click('[data-act="sfH2"]'); await sel('schaeferei'); await click('[data-act="sfT_pass_verkauf"]');
  check('Trieb übers Joch gestartet – mit Bergführer, Hund und Helfern', await ev(() => { const t = ALM.Sim.schafe.trieb.status(); return !!t && t.fuehrer && t.hund && t.crew >= 3; }));
  await ev(() => { for (let i = 0; i < 4000 && !(ALM.Sim.S.schafe.trieb.phase === 'hin' && ALM.Sim.S.schafe.trieb.z < -50); i++) ALM.Sim.update(1 / 30); ALM.Sim.berg.wettersturz({ warn: 0, dur: 120 }); for (let i = 0; i < 60; i++) ALM.Sim.update(1 / 30); });
  await page.waitForTimeout(600); await sel('schaeferei'); await has('Schäferei im Wettersturz', '[data-act="sfDec_warten"]');
  await page.screenshot({ path: `${out}/probe-trieb-entscheidung.png` });
  await click('[data-act="sfDec_warten"]'); check('Hirten warten unter dem Unterstand', await ev(() => ALM.Sim.S.schafe.trieb.phase === 'warten' && !!ALM.Sim.S.schafe.trieb.shelter));

  await start('eis');
  check('eis: Wintereinbruch als Stichtag in der Aufgabenliste', await ev(() => /Wintereinbruch: Tag 5, 12 Uhr/.test(document.querySelector('#objectives').textContent)));
  check('eis: der Klettersteig ist am Anfang zu (Seil am Grat), ein Bergzeug liegt im Haus', await ev(() => !ALM.Sim.berg.offen('gipfel') && ALM.Sim.berg.sperre().id === 'grat' && ALM.Sim.berg.zeug().gesamt === 1));
  await sel('kapelle'); await click('[data-berg="open"]'); check('eis: das Fenster nennt die Sperre und den Bestand an Bergzeug', await ev(() => /Klettersteig gesperrt/.test(document.querySelector('#info').textContent) && /Bergzeug/.test(document.querySelector('#info').textContent)));
  await click('[data-berg="seg:grat"]'); await has('Gipfelgrat', '[data-berg="sec:grat:seil"]'); await page.screenshot({ path: `${out}/probe-eis-klettersteig.png` });
  await rich(); await ev(() => { ALM.Sim.S.res.eisen = 5; }); await sel('kapelle'); await click('[data-berg="open"]'); await has('„Steig und Gipfel“', '[data-berg="kreuz"]');
  await click('[data-berg="kreuz"]'); check('Gipfelkreuz gestiftet', await ev(() => ALM.Sim.berg.kreuz().st === 1));
  await ev(() => { const k = ALM.Sim.S.berg.kreuz; k.st = 4; k.up = 6; k.t = 0; k.tag = ALM.Sim.S.day; ALM.UI.closeModal && ALM.UI.closeModal(); });
  await sel('kapelle'); await click('[data-berg="open"]'); await has('„Steig und Gipfel“ mit stehendem Kreuz', '[data-berg="weihe"]');
  await page.screenshot({ path: `${out}/probe-eis-kreuz.png` });
  await ev(() => ALM.UI.closeModal && ALM.UI.closeModal());

  const K2 = { tutorial: true, sommer: true, bluete: true, schulden: true, markttag: true, sauwetter: true, rauch: true, wirt: true, musikanten: true };
  let m3 = await menu(K2);
  check('Menü: ohne gemeisterte Kampagne II ist „Über den Pass“ gesperrt', !m3.pass);
  m3 = await menu(Object.assign({ almfest: true }, K2));
  check('Menü: nach Kampagne II ist „Über den Pass“ spielbar, „Wolle und Wetter“ noch nicht', m3.pass === true && !m3.wolle);
  await page.screenshot({ path: `${out}/probe-menue-kampagne3.png` });
  m3 = await menu(Object.assign({ almfest: true, pass: true, wolle: true, hirtenhund: true, steinschlag: true, trieb: true }, K2));
  check('Menü: „Im ewigen Eis“ wird nach fünf Missionen frei', m3.eis === true);
  await ev(() => localStorage.removeItem('almsim.progress.v1'));
}
// ------------------------------ Kampagne V „Unsichere Zeiten“ ------------------------------
// Bedienelemente, auf die die Missionen zeigen; Entscheidungsfenster (des Krisen-Moduls und der Missionen); Porträts; Fortschrittsspeicher über einen Seitenneustart
const fertig = () => ev(() => { for (let i = 0; i < 600; i++) ALM.Sim.update(1 / 30); });
await start('schlechtesjahr');
check('schlechtesjahr: Leiste „Lage“ ist da', await visible('#krise-hud [data-kr="lage"]'));
check('schlechtesjahr: erstes Ziel hebt den Vorratsspeicher in der Bauleiste hervor', await ev(() => ALM.MISSIONS.schlechtesjahr.steps[0].goals[0].hl === '[data-build="speicher"]') && await page.locator('[data-build="speicher"]').count() > 0);
await sel('speicher', [-24, -14]); await has('Vorratsspeicher', '[data-act="staff+"]'); await has('Vorratsspeicher', '[data-act="krIn_proviant"]'); await has('Vorratsspeicher', '[data-act="krIn_heu"]');
await page.click('[data-act="krIn_proviant"]'); check('5 Proviant eingelagert', await ev(() => ALM.Sim.krise.speicher().lager.proviant === 5));
await sel('almhaus'); await has('Almhaus', '[data-act="ration2"]'); await has('Almhaus', '[data-act="krLage"]');
await ev(() => { ALM.UI.select(null); ALM.Sim.krise.bettler(3, { sofort: true }); }); await fertig(); await page.waitForTimeout(700);
check('Bettler: das Entscheidungsfenster des Krisen-Moduls öffnet sich', await ev(() => ALM.UI.modal === 'entscheid' && document.querySelectorAll('#modal-box [data-a]').length === 3));
await page.screenshot({ path: `${out}/probe-k5-bettler.png` });
await page.click('#modal-box .close'); await has('Leiste „Lage“ mit wartenden Bettlern', '[data-kr="bettler"]');
await page.click('[data-kr="bettler"]'); await page.waitForTimeout(300); await page.click('#modal-box [data-a="1"]'); await page.waitForTimeout(300);
check('Bettler arbeiten für ihr Essen – die Mission merkt es sich', await ev(() => ALM.Sim.S.flags.k5bettler === 'arbeit'));

await start('seuche');
await sel('speicher'); await has('Vorratsspeicher mit Medizin', '[data-act="krOut_medizin"]');
await ev(() => { ALM.Sim.events.trigger('blockade', { warn: 0, reason: 0, markets: 3 }); ALM.Sim.events.trigger('cattlePlague', { warn: 0, n: 1, severe: true }); }); await page.waitForTimeout(300);
await sel('almhaus'); await has('Almhaus bei gesperrtem Saumpfad', '[data-ev="send"]');
await sel('stall'); await ev(() => { const c = ALM.Sim.events.sickCows()[0], b = ALM.Sim.S.buildings.find(q => q.id === c.stall); ALM.UI.select({ kind: 'building', ref: b }); });
await has('Stall mit kranker Kuh', '[data-ev^="iso:"]'); await has('Stall mit kranker Kuh', '[data-ev^="cull:"]');

await start('soldaten');
await ev(() => { for (let i = 0; i < 6000 && !(ALM.Sim.krise.forderung() && ALM.Sim.krise.forderung().st === 'da'); i++) ALM.Sim.update(1 / 30); }); await page.waitForTimeout(700);
check('soldaten: Die Forderung steht im Entscheidungsfenster (vier Antworten)', await ev(() => ALM.UI.modal === 'entscheid' && document.querySelectorAll('#modal-box [data-a]').length === 4));
await page.screenshot({ path: `${out}/probe-k5-forderung.png` });
await page.click('#modal-box .close'); await has('Leiste „Lage“ mit offener Forderung', '[data-kr="forderung"]');
await ev(() => ALM.UI.dialog([{ who: 'hauptmann', text: 'Im Namen des Landesherrn.' }, { who: 'notburga', text: 'Vergelt\'s Gott.' }])); await page.waitForTimeout(500);
check('Porträt des Hauptmanns', await ev(() => document.querySelector('#dlg-name').textContent === 'Hauptmann von Rechberg' && document.querySelector('#dlg-portrait').src.length > 2000));
await page.screenshot({ path: `${out}/probe-k5-hauptmann.png` });
await ev(() => { ALM.UI.nextDialog(); ALM.UI.nextDialog(); }); await page.waitForTimeout(500);
check('Porträt der Witwe Notburga', await ev(() => document.querySelector('#dlg-name').textContent === 'Witwe Notburga vom Sonnberg' && document.querySelector('#dlg-portrait').src.length > 2000));
await page.screenshot({ path: `${out}/probe-k5-notburga.png` });
await ev(() => { ALM.UI.nextDialog(); ALM.UI.nextDialog(); });

await start('palisaden');
await sel('holzfaeller'); await has('Holzfällerhütte mit kahlem Arbeitsgebiet', '[data-act="waldArea"]'); await has('Holzfällerhütte', '[data-act="staff+"]');
check('palisaden: Palisade, Tor und Wachturm sind freigeschaltet', await ev(() => ['palisade', 'tor', 'wachturm'].every(t => ALM.Sim.S.unlocked.includes(t))));
await ev(() => ALM.Game.startPlacing('palisade')); await page.waitForTimeout(300); check('palisaden: Die Palisade lässt sich zum Bauen wählen', await ev(() => !!ALM.Game.placing && ALM.Game.placing.type === 'palisade')); await ev(() => ALM.Game.startPlacing('palisade'));
await ev(() => { ALM.Sim.S.res.bretter = 99; ALM.Sim.S.res.taler = 99; }); await sel('wachturm', [8, 18]); await has('Wachturm', '[data-act="kSturmOn"]'); await has('Wachturm', '[data-act="upgrade"]');

await start('nachbar');
check('nachbar: Palisadenring und Wachturm stehen', await ev(() => ALM.Sim.krise.alarmplan().ring && ALM.Sim.builtOf('wachturm').length === 1 && ALM.Sim.builtOf('tor').length === 1));
await ev(() => ALM.Tutorial.ACT.frage({ id: 'not' })); await page.waitForTimeout(900);
check('Frage der Mission: Fenster mit drei Antworten, ohne „Später“', await ev(() => ALM.UI.modal === 'entscheid' && document.querySelectorAll('#modal-box [data-a]').length === 3 && !document.querySelector('#modal-box .close')));
await page.screenshot({ path: `${out}/probe-k5-frage.png` });
await page.click('#modal-box [data-a="1"]'); await page.waitForTimeout(400);
check('Antwort „Proviant schicken“: gemerkt, ein Bote ist unterwegs, das Fenster ist zu', await ev(() => ALM.Sim.S.flags.k5w_not === 'essen' && !ALM.Sim.k5.frage() && ALM.Sim.S.agents.some(a => a.duty && a.duty.k === 'bote') && !ALM.UI.modal));
await ev(() => ALM.Sim.krise.streit('moar')); await page.waitForTimeout(600); if (await ev(() => ALM.UI.modal === 'entscheid')) await page.click('#modal-box .close'); await has('Leiste „Lage“ mit Streit', '[data-kr="streit"]');

await start('harterwinter');
check('harterwinter: Winter, Jahrgang „hart“, noch vier Tage', await ev(() => ALM.Sim.S.season === 'winter' && ALM.Sim.krise.jahr().art === 'hart' && Math.round(ALM.Sim.krise.winterbericht().winter) === 4));
await page.waitForTimeout(600); await sel('stall'); await has('verschneiter Stall', '[data-act="krDach"]');
await page.click('[data-kr="lage"]'); await page.waitForTimeout(300); check('Fenster „Lage“ mit Schnee-Abschnitt', await visible('[data-l="daecher"]') && await visible('[data-l="wege"]'));
await page.screenshot({ path: `${out}/probe-k5-winter-lage.png` }); await ev(() => ALM.UI.closeModal());

// Fortschrittsspeicher der Kampagne: hält im Browser über einen Seitenneustart und bestimmt die Startaufstellung
await ev(() => ALM.Sim.krise.fortschritt.schreiben({ missionen: { soldaten: { widersetzt: 1, verloren: 1 } }, k5: { rel: -50, leute: 6, graeber: [{ name: 'Hias', m: 'soldaten' }], nb: { sonnberg: { rel: 40, bund: true }, schwaig: { rel: 0, tot: true }, moar: { rel: -10 } } } }));
await start('wasbleibt');
check('Fortschritt nach Seitenneustart: Speicher, Leute, Obrigkeit, Nachbarn und Gräber', await ev(() => { const S = ALM.Sim.S, K = ALM.Sim.krise; return JSON.parse(localStorage.getItem('almsim.krise.v1')).k5.rel === -50 && S.agents.length === 8 && K.obrigkeit().rel === -50 && K.buendnis('sonnberg') && K.nachbar('schwaig').tot && S.graves.some(g => g.name === 'Hias'); }));
check('wasbleibt: der Abspann nennt ein Ende und die Gräber', await ev(() => { const v = ALM.MISSIONS.wasbleibt.victory; return v.title.length > 5 && /Hias/.test(v.text) && /ALMSIMULATOR/.test(v.outlook) && v.stats().length === 4; }));
await ev(() => localStorage.removeItem('almsim.krise.v1'));
// ------------------------------ Kampagne IV „Schmugglerwaren“ ------------------------------
// Schwärzerbuch auf einem Reiter öffnen und nachsehen, ob die Knöpfe da sind, auf die die Missionen zeigen
const buch = async (tab, label, selectors) => {
  await ev(tab => { SchmuggelView.close(); SchmuggelView.open(tab); }, tab); await page.waitForTimeout(300);
  for (const q of selectors) check(`${label}: Schwärzerbuch „${tab}“ → ${q}`, await visible(q));
};
const k4hl = id => ev(id => ALM.MISSIONS[id].steps.every(st => st.goals.every(g => !g.hl || g.hl.split(',').every(q => { try { document.querySelector(q); return true; } catch (e) { return false; } }))), id);
await start('grenze');
check('grenze: erstes Ziel hebt die Kraxenkammer in der Bauleiste hervor', (await hlNow()) === '[data-build="kraxenkammer"]' && await visible('[data-build="kraxenkammer"]'));
check('grenze: Hervorhebungen sind gültige Selektoren', await k4hl('grenze'));
await sel('kraxenkammer', [-30, -20]); await has('Kraxenkammer', '[data-act="swBuch"]');
await page.click('[data-act="swBuch"]'); await page.waitForTimeout(300);
check('grenze: Schwärzerbuch offen, Kundschafter-Knopf da', await visible('[data-s^="scout:"]')); check('grenze: Ausguck-Knopf', await visible('[data-s="watch"]'));
await page.screenshot({ path: `${out}/probe-grenze-buch.png` });
await page.click('[data-s^="scout:"]'); await page.waitForTimeout(200); check('grenze: Kundschafter unterwegs', await ev(() => ALM.Sim.S.agents.some(a => a.duty && a.duty.role === 'kund')));
await ev(() => SchmuggelView.close());

await start('salz');
check('salz: Liefertermin in der Aufgabenliste', await ev(() => /Liefertermin: Tag 3, 18 Uhr/.test(document.querySelector('#objectives').textContent)));
await buch('gaenge', 'salz', ['.sw-lage', '[data-s="n:1"]', '[data-s="w_salz:1"]', '[data-s^="t_bergkaese"]', '[data-s^="alarm:"]', '[data-s="los"]']);
await ev(() => ALM.Sim.schmuggel.fenceCome(300)); await buch('ware', 'salz', ['[data-s="tab:ware"]', '[data-s^="sell:salz"]']);
await page.screenshot({ path: `${out}/probe-salz-hehler.png` }); await ev(() => SchmuggelView.close());

await start('versteck');
check('versteck: erstes Ziel hebt das Almkreuz in der Bauleiste hervor', (await hlNow()) === '[data-build="versteck_kreuz"]' && await visible('[data-build="versteck_kreuz"]'));
await rich(); await buch('verstecke', 'versteck', ['[data-s^="bau:versteck_boden"]', '[data-s^="dig:"]']);
await sel('versteck_kreuz', [-22, -34]); await buch('verstecke', 'versteck (mit Almkreuz)', ['[data-s^="hide:"]']);
await buch('ware', 'versteck', ['[data-s="haus_kaffee:0"]', '[data-s="haus_tabak:0"]']);
await ev(() => ALM.Sim.schmuggel.raid({ warn: 100 })); await buch('verdacht', 'versteck (Razzia angesagt)', ['[data-s="hinhalten"]']);
await page.screenshot({ path: `${out}/probe-versteck-razzia.png` }); await ev(() => SchmuggelView.close());

await start('doppelspiel');
check('doppelspiel: Stichtag in der Aufgabenliste', await ev(() => /Der Herr aus der Stadt: Tag 4, 18 Uhr/.test(document.querySelector('#objectives').textContent)));
await buch('bande', 'doppelspiel', ['[data-s="rival:verraten"]', '[data-s="rival:partner"]']);
await buch('verdacht', 'doppelspiel', ['[data-s^="bribe:"]', '[data-s="spitzel"]']);
await buch('gaenge', 'doppelspiel', ['[data-s^="lock:"]', '[data-s^="ziel:"]']);
await page.screenshot({ path: `${out}/probe-doppelspiel-gaenge.png` }); await ev(() => SchmuggelView.close());

await start('bande');
check('bande: Viehmarkt als Stichtag', await ev(() => /Viehmarkt: Tag 5, 18 Uhr/.test(document.querySelector('#objectives').textContent)));
await buch('gaenge', 'bande', ['[data-s="helfer:1"]', '[data-s^="ablenk:"]', '[data-s="bed:1"]']);
await page.click('[data-s="bed:1"]'); await page.waitForTimeout(200); check('bande: Haltung „durchbrechen“ wählbar', await visible('[data-s="modus:durchbrechen"]'));
await buch('bande', 'bande', ['[data-s="heim"]']);
await ev(() => { SchmuggelView.close(); ALM.Sim.schmuggel.setBlood(3); ALM.Sim.schmuggel.milFrist(200); }); await buch('verdacht', 'bande (Militär gewarnt)', ['[data-s="suehne"]', '[data-s="ausliefern"]']);
await page.screenshot({ path: `${out}/probe-bande-militaer.png` }); await ev(() => SchmuggelView.close());

await start('zoellner');
await ev(() => ALM.UI.dialog([{ who: 'griesbacher', text: 'Finanzwach-Oberaufseher Griesbacher.' }])); await page.waitForTimeout(500);
check('zoellner: Porträt des Oberaufsehers', await ev(() => document.querySelector('#dlg-name').textContent === 'Oberaufseher Griesbacher' && document.querySelector('#dlg-portrait').src.length > 2000));
await page.screenshot({ path: `${out}/probe-zoellner-griesbacher.png` });
await ev(() => { ALM.UI.nextDialog(); ALM.UI.nextDialog(); });
check('zoellner: Hausdurchsuchung angesagt, Stufe „Der Zöllner sitzt im Tal“', await ev(() => { const st = ALM.Sim.schmuggel.status(); return !!st.razzia && st.stufe === 3; }));
await ev(() => ALM.Sim.kampf.muster('all')); await buch('verdacht', 'zoellner', ['[data-s^="bribe:"]', '[data-s="spitzel"]', '[data-s="sturm"]']);
await ev(() => { SchmuggelView.close(); ALM.Sim.kampf.dismiss('all'); });
check('zoellner: Wachturm, Palisade und Tor sind freigeschaltet (Kategorie „Wehr & Schutz“)', await ev(() => ['wachturm', 'palisade', 'tor'].every(t => ALM.Sim.S.unlocked.includes(t)) && /Wehr/.test(document.querySelector('#buildbar').textContent)));
await ev(() => { ALM.UI.select({ kind: 'agent', ref: ALM.Sim.S.agents.find(a => a.base === 'sepp') }); }); await has('Sepp', '[data-act="kMuster"]');

await start('ueberberge');
check('ueberberge: Hochgebirge, der Pass ist ein bekannter Übergang', await ev(() => ALM.Terrain.map.land === 'hochgebirge' && ALM.Sim.schmuggel.paths().some(p => p.id === 'pass' && p.known)));
await buch('gaenge', 'ueberberge', ['[data-s="pfad:pass"]', '[data-s="w_saccharin:1"]']);
await buch('verdacht', 'ueberberge', ['[data-s="suehne"]', '[data-s="ausliefern"]']);
check('ueberberge: Die Frist der Strafexpedition läuft', await ev(() => ALM.Sim.schmuggel.military().st === 'frist' && ALM.Sim.schmuggel.blood() === 6));
await ev(() => SchmuggelView.close()); await page.screenshot({ path: `${out}/probe-ueberberge.png` });
for (const id of ['salz', 'versteck', 'doppelspiel', 'bande', 'zoellner', 'ueberberge']) check(`${id}: Hervorhebungen sind gültige Selektoren`, await k4hl(id));

console.log(bad ? `${bad} Prüfung(en) fehlgeschlagen` : 'alle Prüfungen bestanden', '· Konsolenfehler:', errors);
await browser.close();
process.exit(bad || errors ? 1 : 0);
