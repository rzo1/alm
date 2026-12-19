// Infofenster mehrerer Berggasthäuser im Browser: node tools/probe-gasthaus.mjs <ausgabeordner> [alm|bergalm]
// Endlosspiel auf der großen Karte mit drei Gasthäusern – einfach (A), Großes Berggasthaus mit Matratzenlager unterm Dach (B), Berghotel (C) –,
// Übernachtungsgästen und einem Tanzabend. Öffnet die Fenster (offen, ohne Wirt, alle Häuser zu), schreibt ihren Text auf die Konsole und
// macht je ein Bild (Zeilenumbruch von „geschlossen · Kein Wirt im Haus …“ und der Alm-Zeilen selbst ansehen).
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out, land = 'bergalm'] = process.argv.slice(2);
if (!out) { console.log('Aufruf: node tools/probe-gasthaus.mjs <ausgabeordner> [alm|bergalm]'); process.exit(1); }
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(15000); blaettern(page);
let errors = 0; const fail = t => { errors++; console.log('FEHLER:', t); };
page.on('console', m => { if (m.type() === 'error') fail('[console] ' + m.text().slice(0, 400)); });
page.on('pageerror', e => fail('[pageerror] ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 4).join(' | ')));
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=low');
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(800);
const ev = (fn, arg) => page.evaluate(fn, arg);
await ev(land => ALM.Game.startMission('endlos', { season: 'sommer', map: { size: 'gross', land } }), land);
await page.waitForFunction(land => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless' && ALM.Terrain.map.land === land && ALM.Terrain.map.size === 'gross', land);
await page.waitForTimeout(1200);
const sim = sec => ev(sec => { for (let i = 0; i < sec * 20; i++) ALM.Sim.update(1 / 20); }, sec);

const H = await ev(() => {
  const { Sim, UI, Bus, BUILDINGS } = ALM, S = Sim.S; while (UI.dialogOpen()) UI.nextDialog();
  Sim.setWeather('clear', 99999); if (Sim.events && Sim.events.random) Sim.events.random(false);
  Object.assign(S.res, { bretter: 900, taler: 100, proviant: 3000, kaese: 200, sirup: 200, milch: 40 });
  const put = (t, x, z) => { for (const o of [undefined, { ignoreAlm: true }]) for (let r = 0; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const px = Math.round(x + Math.cos(a) * r), pz = Math.round(z + Math.sin(a) * r); if (Sim.canPlace(t, px, pz, 0, o).ok) return Sim.place(t, px, pz, 0, { free: true, instant: true }); } throw new Error('kein Platz für ' + t); };
  for (const [x, z] of [[9, -19], [-22, -22]]) { const h = put('wohnhuette', x, z), d = Sim.doorOf(h); for (let i = 0; i < 2; i++) Sim.X.addAgent({ name: 'Knecht ' + (S.agents.length - 1), look: 'knecht', x: d[0] + i, z: d[1] + 1, home: h.id }); }
  for (const [t, x, z] of [['holzfaeller', -40, -6], ['sennerei', 13, 1], ['kaesekeller', 2, -30], ['sudhuette', 17, 20], ['feuerstelle', -14, 10], ['tanzboden', -24, 2], ['lager_gaeste', -20, 34]]) put(t, x, z);
  for (const b of S.buildings) if (BUILDINGS[b.type].worker && b.type !== 'wirtshaus') Sim.setStaff(b.id, 0);   // die Knechte sollen Wirte werden
  const A = put('wirtshaus', -6, 26), B = put('wirtshaus', 16, 44), C = put('wirtshaus', -30, 52);
  B.lvl = 1; Bus.emit('building:upgraded', B); C.lvl = 2; Bus.emit('building:upgraded', C);
  const L = Sim.addAnnex(B.id, 'lager_gaeste'); L.prog = 1; Bus.emit('building:done', L);
  Sim.gaeste.enable(false);
  return { A: A.id, B: B.id, C: C.id, L: L.id, frei: S.buildings.find(b => b.type === 'lager_gaeste' && !b.host).id };
});
await sim(120);
console.log('Wirte:', JSON.stringify(await ev(H => [H.A, H.B, H.C].map(id => ALM.Sim.gaeste.open(ALM.Sim.getB(id))), H)));
// Gäste an jedes Haus (die anderen sind für den Augenblick der Ankunft nicht nutzbar): A 3, B 9 (zwei mehr als Betten), C 5
await ev(H => {
  const { Sim } = ALM, S = Sim.S, inns = [H.A, H.B, H.C].map(Sim.getB); S.clock = 16; S.frozenClock = true;
  const an = (b, n) => { for (const o of inns) if (o !== b) o.prog = 0.5; Sim.gaeste.spawn(n, { arrived: true, goal: 'einkehr' }); for (const o of inns) o.prog = 1; };
  an(inns[0], 3); an(inns[1], 9); an(inns[2], 5);
}, H);
await sim(240);
await ev(() => { ALM.Sim.gaudi.start('tanz', { gaeste: 6 }); });
await sim(20);
const zahlen = () => ev(H => { const G = ALM.Sim.gaeste, b = id => ALM.Sim.getB(id), S = ALM.Sim.S; return { betten: Object.fromEntries(Object.entries(H).map(([k, id]) => [k, G.beds(b(id))])), alm: G.beds(),
  kasse: { A: G.income(b(H.A)).today, B: G.income(b(H.B)).today, C: G.income(b(H.C)).today, sonst: G.sonstiges().today, alm: G.income().today }, schlaeftImEigenenHaus: S.guests.filter(g => g.bed && (g.bed === g.inn || b(g.bed).host === g.inn)).length, mitBett: S.guests.filter(g => g.bed).length }; }, H);
const fenster = async (name, id) => {
  await ev(id => { const b = ALM.Sim.getB(id), h = (b.host && ALM.Sim.getB(b.host)) || b; ALM.UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x: h.x, z: h.z, dist: 40, az: 0.4 }, true); }, id);
  await page.waitForTimeout(700);
  const t = await ev(() => { const p = document.querySelector('#info'), w = p.querySelectorAll('.row').length; return { text: p.innerText.split('\n').map(s => s.trim()).filter(Boolean).join(' | '), rows: w, breit: p.getBoundingClientRect().width, ueber: p.scrollWidth > p.clientWidth + 1,
    umbruch: [...p.querySelectorAll('.row')].filter(r => r.offsetParent && r.children.length === 2 && r.children[1].getBoundingClientRect().top > r.children[0].getBoundingClientRect().bottom - 2).map(r => r.innerText.replace(/\n/g, ' → ')) }; });
  console.log(`\n[${name}] ${t.text.slice(0, 900)}`);
  if (t.ueber) fail(`Fenster ${name} läuft in der Breite über`);
  if (t.umbruch.length) fail(`Fenster ${name}: Wert rutscht unter die Beschriftung: ${t.umbruch.join(' · ')}`);
  if (/\d+ \/ 0\b/.test(t.text.replace(/\d+ \/ 100/g, ''))) fail(`Fenster ${name} zeigt „N / 0“`);
  for (const m of t.text.matchAll(/(\d+) \/ (\d+)/g)) if (+m[1] > +m[2]) fail(`Fenster ${name} zeigt mehr belegt als vorhanden: „${m[0]}“`);
  await page.screenshot({ path: `${out}/gasthaus-${name}.png` });
  const box = await (await page.$('#info')).boundingBox(); if (box) await page.screenshot({ path: `${out}/gasthaus-${name}-fenster.png`, clip: { x: Math.max(0, box.x - 4), y: Math.max(0, box.y - 4), width: box.width + 8, height: Math.min(box.height + 8, 810 - Math.max(0, box.y - 4)) } });
};
const z1 = await zahlen(); console.log('offen:', JSON.stringify(z1));
if (z1.kasse.A + z1.kasse.B + z1.kasse.C + z1.kasse.sonst !== z1.kasse.alm) fail('Häuser + Sonstiges ≠ Alm');
for (const [k, v] of Object.entries(z1.betten)) if (v.used > v.cap) fail(`Haus ${k} ist überbelegt`);
await ev(() => ALM.Game.setSpeed(0));
await fenster('1-A-offen', H.A); await fenster('2-B-ausbau-lager', H.B); await fenster('3-lager-unterm-dach', H.L); await fenster('4-C-berghotel', H.C); await fenster('5-lager-frei', H.frei);
// C verliert den Wirt (Stelle auf 0): geschlossen, die Betten bleiben belegt
await ev(H => { ALM.Sim.setStaff(H.C, 0); }, H); await fenster('6-C-ohne-wirt', H.C); await fenster('7-A-neben-geschlossenem', H.A);
const z2 = await zahlen(); console.log('C zu:', JSON.stringify(z2));
if (!z2.alm.rest || z2.alm.used - z2.alm.rest > z2.alm.cap) fail(`C zu: Alm ${z2.alm.used - z2.alm.rest} / ${z2.alm.cap}, in geschlossenen Häusern ${z2.alm.rest}`);
// alle Häuser ohne Wirt: kein „N / 0“ in der Alm-Zeile
await ev(H => { ALM.Sim.setStaff(H.A, 0); ALM.Sim.setStaff(H.B, 0); }, H); await fenster('8-A-alle-zu', H.A); await fenster('9-B-alle-zu', H.B); await fenster('10-lager-alle-zu', H.L);
console.log('alle zu:', JSON.stringify(await zahlen()));
// große Zahlen: auch vierstellige Kassen und zweistellige Betten dürfen die Zeilen nicht umbrechen
await ev(H => { const S = ALM.Sim.S, b = ALM.Sim.getB(H.A); b.kasse.today += 1000; b.kasse.last += 2345; S.inn.sonst.today += 1210; S.inn.sonst.last += 1380; S.inn.today += 2210; S.inn.last += 3725; }, H);
await fenster('11-B-grosse-zahlen', H.B); await ev(H => { ALM.Sim.setStaff(H.C, 1); }, H);
console.log(errors ? `\nFEHLER: ${errors}` : '\nkeine Fehler');
await browser.close();
process.exit(errors ? 1 : 0);
