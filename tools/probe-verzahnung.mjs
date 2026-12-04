// Sichtprüfung der Verzahnung im Browser: node tools/probe-verzahnung.mjs <ausgabeordner> [qualität]
// Gasthaus mit eingebauter Küche (Gerichte auf der Karte), Almhütte als Lagerstelle mit Handel, Jagdhütte in der Schonzeit,
// Jäger gegen Wölfe, Hühner flüchten vor dem Wolf. Macht Screenshots und meldet Konsolenfehler.
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out = '.', q = 'high'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(8000); blaettern(page);
const seen = new Set(); let errors = 0, bad = 0;
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async n => { await page.waitForTimeout(900); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const cam = o => ev(o => ALM.Gfx.Cam.set(o, true), o);
const check = (ok, text) => { console.log((ok ? 'ok   ' : 'FEHLT ') + text); if (!ok) bad++; };
await page.click('[data-m="start"]'); await page.waitForTimeout(1600);
// ausgebaute Heimalm im Endlosspiel (Frühling: Schonzeit), Gasthaus mit eingebauter Küche, zweite Alm am Ostufer
await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const Sim = ALM.Sim, S = Sim.S; ALM.Tutorial.stop(); Sim.goEndless(); if (Sim.events && Sim.events.random) Sim.events.random(false);
  Object.assign(S.res, { bretter: 400, taler: 300, proviant: 900, mehl: 30, ei: 30, milch: 20, kaese: 20, sirup: 12 });
  ALM.UI.setBuildList(S.unlocked);
  if (Sim.jahr) Sim.jahr.setSeason('fruehling'); S.clock = 9;
  const put = (t, x, z, r = 0) => Sim.place(t, x, z, r, { free: true, instant: true });
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['wohnhuette', -30, -8, 0], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['wirtshaus', -6, 26, 0], ['jagdhuette', -38, 22, 0], ['huehnerstall', 6, 12, 0], ['bruecke', 59, 6, 0], ['almhuette', 80, 6, 0], ['sennerei', 84, 22, 0]]) put(t, x, z, r);
  for (const b of S.buildings) if (b.type === 'wohnhuette') b.lvl = 2;
  const inn = Sim.builtOf('wirtshaus')[0], k = Sim.addAnnex(inn.id, 'kueche'); if (k) k.prog = 1;
  for (let i = 0; i < 4; i++) Sim.hof.addHen(Sim.builtOf('huehnerstall')[0].id);
  for (let i = 0; i < 2400; i++) Sim.update(1 / 30);
  Sim.gaeste.spawn(3, { arrived: true, goal: 'einkehr' });
  for (let i = 0; i < 900; i++) Sim.update(1 / 30);
});
// 1. Gasthaus: Gerichte auf der Karte, Köchin kocht nach
const inn = await ev(() => { const G = ALM.Sim.gaeste; return { menu: G.menu().filter(m => m.dish).map(m => `${m.res}:${m.price}`), cooked: ALM.Sim.stat('cooked'), dishes: ALM.Sim.stat('guests.dishes'), cook: (() => { const k = ALM.Sim.builtOf('kueche')[0], a = k && ALM.Sim.getA(k.worker); return a ? a.status : 'keine Köchin'; })() }; });
console.log('Gasthaus:', JSON.stringify(inn));
check(inn.menu.length === 3, 'drei Gerichte stehen auf der Karte');
check(inn.cooked > 0, 'die eingebaute Küche hat gekocht');
await cam({ x: -6, z: 28, dist: 30, az: 0.4 });
await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('wirtshaus')[0] })); await shot('v1-gasthaus-karte');
check(await ev(() => /Kaiserschmarrn|schmarrn/.test(document.querySelector('#info').innerHTML) && document.querySelectorAll('#info [data-act^="ausschank_"]').length >= 9), 'das Gasthausfenster zeigt die Gerichte im Ausschank');
await ev(() => document.querySelector('#info [data-act="ausschank_kuchen"]').click());
check(await ev(() => ALM.Sim.gaeste.serves('kuchen') === false), 'Gerichte lassen sich im Fenster sperren'); await ev(() => ALM.Sim.gaeste.setServe('kuchen', true));
await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('kueche')[0] })); await shot('v2-kueche-im-gasthaus');
// 2. Almhütte: Lagerstelle, Markttag, Handel
await cam({ x: 80, z: 8, dist: 34, az: 0.3 });
await ev(() => { ALM.Sim.spawnTrader(); for (let i = 0; i < 3000 && !(ALM.Sim.S.trader && ALM.Sim.S.trader.state === 'waiting'); i++) ALM.Sim.update(1 / 30); ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('almhuette')[0] }); });
await shot('v3-almhuette-handel');
check(await ev(() => !!document.querySelector('#info [data-act="trade"]') && /Nächster Markttag/.test(document.querySelector('#info').innerHTML)), 'die Almhütte bietet den Handel und zeigt den Markttag');
await ev(() => document.querySelector('#info [data-act="trade"]').click()); await page.waitForTimeout(400);
check(await ev(() => ALM.UI.modal === 'trade'), 'ein Klick öffnet das Handelsfenster'); await shot('v4-handel-von-der-almhuette');
await ev(() => ALM.UI.closeModal());
const senn = await ev(() => { const b = ALM.Sim.builtOf('sennerei')[0], h = ALM.Sim.builtOf('almhuette')[0], p = ALM.Sim.X.PLANNERS.sennerei({ id: -1, x: b.x, z: b.z, plan: [] }, b), d = ALM.Sim.doorOf(h); return Math.hypot(p[0].x - d[0], p[0].z - d[1]); });
check(senn < 0.1, 'die Sennerin der zweiten Alm holt die Milch an der Almhütte');
// 3. Jagdhütte: Schonzeit im Frühling
await cam({ x: -38, z: 24, dist: 30, az: 0.2 });
await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('jagdhuette')[0] })); await shot('v5-jagdhuette-schonzeit');
check(await ev(() => /Schonzeit/.test(document.querySelector('#info').innerHTML)), 'das Fenster der Jagdhütte nennt die Schonzeit');
// 4. Jäger gegen Wölfe
const hunt = await ev(() => {
  const Sim = ALM.Sim, b = Sim.builtOf('jagdhuette')[0], a = Sim.getA(b.worker); if (!a) return null;
  for (const st of Sim.builtOf('stall')) Sim.setShelter(st.id, true);
  Sim.kampf.spawn('wolf', 2, { x: a.x + 17, z: a.z + 5, quiet: true });
  return { id: a.id, job: a.job };
});
check(!!hunt, 'die Jagdhütte hat einen Jäger');
await page.waitForTimeout(2500); await ev(() => { const a = ALM.Sim.nahrung.hunters()[0]; if (a) ALM.Gfx.Cam.set({ x: a.x, z: a.z, dist: 26, az: 0.5 }, true); }); await shot('v6-jaeger-gegen-woelfe');
// (der Zufall spielt mit: flieht das Rudel, bevor ein Schuss sitzt, kommt ein zweites und drittes)
const after = await ev(h => { const Sim = ALM.Sim; let a = Sim.getA(h.id); for (let r = 0; r < 4 && a; r++) { for (let i = 0; i < 6000 && Sim.kampf.threat(); i++) Sim.update(1 / 30); a = Sim.getA(h.id); if (Sim.stat('hunted.wolf') >= 1 || !a) break; Sim.kampf.spawn('wolf', 2, { x: a.x + 17, z: a.z + 5, quiet: true }); } return { wolf: Sim.stat('hunted.wolf'), job: a && a.job, duty: a && a.duty, threat: Sim.kampf.threat(), corpses: Sim.kadaver.list().filter(c => c.kind === 'wolf').length + Sim.stat('produced.fell') }; }, hunt);
console.log('Wolfsjagd:', JSON.stringify(after));
check(after.wolf >= 1 && after.corpses >= 1, 'der Jäger hat mindestens einen Wolf erlegt – der Kadaver liegt da oder ist schon verscharrt (Fell)');
check(after.job === hunt.job && !after.duty, 'er ist Jäger geblieben und war nie aufgeboten');
// 5. Hühner flüchten vor dem Wolf
const hens = await ev(() => { const Sim = ALM.Sim, S = Sim.S; S.clock = 11; for (let i = 0; i < 600; i++) Sim.update(1 / 30); const h = S.hens.find(q => q.st === 'out') || S.hens[0]; const before = S.hens.map(q => q.st).join(','); Sim.kampf.spawn('wolf', 1, { x: h.x + 10, z: h.z + 4, quiet: true }); for (let i = 0; i < 45; i++) Sim.update(1 / 30); return { before, after: S.hens.map(q => q.st).join(','), x: h.x, z: h.z }; });
console.log('Hühner:', JSON.stringify(hens));
await cam({ x: hens.x, z: hens.z, dist: 20, az: 0.4 }); await shot('v7-huehner-fluechten');
check(!/out/.test(hens.after), 'keine Henne bleibt draußen, wenn der Wolf kommt');
await ev(() => { const Sim = ALM.Sim; for (const f of Sim.kampf.foes().slice()) Sim.kampf.hurtFoe(f, 999); for (let i = 0; i < 60; i++) Sim.update(1 / 30); });
// Speichern und Laden
await ev(() => ALM.Game.save(true)); const before = await ev(() => JSON.stringify([ALM.Sim.gaeste.menu().length, ALM.Sim.S.buildings.length, ALM.Sim.stat('hunted.wolf')]));
await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await page.waitForTimeout(800);
await page.click('[data-m="continue"]'); await page.waitForTimeout(2200);
const afterLoad = await ev(() => JSON.stringify([ALM.Sim.gaeste.menu().length, ALM.Sim.S.buildings.length, ALM.Sim.stat('hunted.wolf')]));
check(before === afterLoad, 'Speichern und Laden: ' + before + ' → ' + afterLoad);
await shot('v8-nach-laden');
console.log(errors ? `${errors} Konsolenmeldung(en)` : 'keine Konsolenfehler');
console.log(bad ? `${bad} Prüfung(en) fehlgeschlagen` : 'alle Prüfungen bestanden');
await browser.close();
process.exit(errors || bad ? 1 : 0);
