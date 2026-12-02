// Speicherprüfung im Browser: node tools/probe-leck.mjs   (vorher: node build.mjs)
// Führt Vorgänge aus, bei denen Szenenobjekte kommen und gehen (bauen/abreißen, Feinde, Gäste, Tod, Ereignisse, Laden, Spielstart),
// und nennt davor und danach die Zahl der Geometrien in der Grafikkarte (renderer.info), der Szenenobjekte, der DOM-Knoten und den Heap.
// Erwartung: Nach „Menü → Endlos klein“ steht die Geometriezahl wieder beim Ausgangswert (Gfx.drop gibt frei, was verschwindet).
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.setDefaultTimeout(30000);
page.on('pageerror', e => console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')));
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=low');
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
const m = () => page.evaluate(() => { if (window.gc) gc(); const i = ALM.Gfx.info(); let n = 0; ALM.Gfx.scene.traverse(() => n++); return `geo ${i.geo} tex ${i.tex} scene ${n} dom ${document.querySelectorAll('*').length} heap ${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)}MB`; });
const frames = n => page.evaluate(async n => { for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(() => r())); }, n);
const step = async (name, fn, arg) => { const a = await m(); await page.evaluate(fn, arg); await frames(8); console.log(name.padEnd(46), a, ' → ', await m()); };
await page.evaluate(() => ALM.Game.startMission('endlos', { season: 'sommer', map: 'klein' }));
await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless'); await frames(20);
await page.evaluate(() => { ALM.Sim.events.random(false); ALM.Sim.schwierigkeit.set('friedlich'); Object.assign(ALM.Sim.S.res, { bretter: 5000, taler: 5000, proviant: 5000 }); });
const run = `const run = async (sec) => { for (let t = 0; t < sec; t += 1) { for (let k = 0; k < 20; k++) ALM.Sim.update(1 / 20); if (t % 3 === 0) await new Promise(r => requestAnimationFrame(() => r())); } };`;
const E = body => new Function('arg', `return (async () => { const { Sim, Gfx, UI, Game } = ALM; const S = Sim.S; ${run} ${body} })()`);
await step('Leerlauf 60 s', E('await run(60);'));
await step('10× Holzfäller bauen+abreißen', E('for (let i = 0; i < 10; i++) { const b = Sim.place("holzfaeller", -42, -4, 1, { free: true, instant: true }); await run(1); Sim.demolish(b.id); await run(1); }'));
await step('10× Wohnhütte bauen+abreißen', E('for (let i = 0; i < 10; i++) { const b = Sim.place("wohnhuette", 9, -19, 0, { free: true, instant: true }); await run(1); Sim.demolish(b.id); await run(1); }'));
await step('10× Wohnhütte im Bau (Gerüst) + abreißen', E('for (let i = 0; i < 10; i++) { const b = Sim.place("wohnhuette", 9, -19, 0, { free: true }); await run(3); Sim.demolish(b.id); await run(1); }'));
await step('20× Palisade bauen+abreißen', E('for (let i = 0; i < 20; i++) { const b = Sim.place("palisade", 20, 20, 0, { free: true, instant: true }); await run(1); Sim.demolish(b.id); await run(1); }'));
await step('Wohnhütte 2× ausbauen', E('const b = Sim.place("wohnhuette", 9, -19, 0, { free: true, instant: true }); await run(1); Sim.upgrade(b.id); await run(20); Sim.upgrade(b.id); await run(25); window.__wb = b.id;'));
await step('…und abreißen', E('Sim.demolish(window.__wb); await run(2);'));
await step('10× 3 Wölfe spawnen+entfernen', E('for (let i = 0; i < 10; i++) { const f = Sim.kampf.spawn("wolf", 3, { x: 30, z: 30 }); await run(1); for (const q of f) Sim.kampf.hurtFoe(q, 999); await run(2); }'));
await step('Kadaver begraben lassen (120 s)', E('await run(120);'));
await step('10× 2 Söldner', E('for (let i = 0; i < 10; i++) { const f = Sim.kampf.spawn("soeldner", 2, { x: 30, z: 30 }); await run(1); for (const q of f) Sim.kampf.hurtFoe(q, 999); await run(2); } await run(60);'));
await step('20 Gäste kommen (Gasthaus) 300 s', E('Sim.place("wirtshaus", -6, 28, 0, { free: true, instant: true }); await run(5); for (let i = 0; i < 20; i++) Sim.gaeste.spawn(); await run(300);'));
await step('…weitere 400 s', E('await run(400);'));
await step('10 Knechte kommen und sterben', E('for (let i = 0; i < 10; i++) { const a = Sim.X.addAgent({ name: "T" + i, look: "knecht", x: 5 + i, z: 10 }); await run(1); Sim.kampf.hurtAgent(a, 999, "wolf"); await run(1); } await run(60);'));
await step('6 Kühe kaufen, 3 keulen', E('const w = Sim.place("weide", 30, -24, 0, { free: true, instant: true }), st = Sim.place("stall", 28, -8, 0, { free: true, instant: true }); for (let i = 0; i < 6; i++) Sim.buyCow(st.id); await run(60); for (const c of S.cows.slice(0, 3)) Sim.events.cull(c.id); await run(30);'));
await step('Brand + Löschen', E('const b = Sim.place("sudhuette", 17, 20, 3, { free: true, instant: true }); await run(2); Sim.events.trigger("fire", { id: b.id }); await run(20); Sim.events.extinguish(b.id); await run(10);'));
await step('Hochwasser', E('Sim.events.trigger("flood", { warn: 0 }); await run(90);'));
await step('Lawine+Steinschlag', E('Sim.events.trigger("avalanche", { warn: 0, id: S.buildings[0].id }); await run(40); Sim.events.trigger("rockfall", { warn: 0, id: S.buildings[0].id }); await run(40);'));
await step('Gewitter 60 s', E('Sim.setWeather("storm", 60); await run(70);'));
await step('Jahreszeiten 4×', E('for (const k of ["herbst", "winter", "fruehling", "sommer"]) { Sim.jahr.setSeason(k); await run(10); }'));
await step('Nacht (Feuer, Schlaf) 1 Tag', E('Sim.place("feuerstelle", 0, 14, 0, { free: true, instant: true }); await run(720);'));
await step('5× Speichern+Laden (Sim.load)', E('for (let i = 0; i < 5; i++) { Game.save(); Sim.load(JSON.parse(localStorage.getItem("almsim.save.v1")).sim); await run(2); }'));
await step('Auswahl 30× wechseln', E('for (let i = 0; i < 30; i++) { UI.select({ kind: "building", ref: Sim.S.buildings[i % Sim.S.buildings.length] }); await run(1); } UI.select(null);'));
await step('Bauvorschau 12 Typen', E('for (const t of Sim.S.unlocked.slice(0, 12)) { Game.startPlacing(t); await run(1); } Game.startPlacing(Sim.S.unlocked[11]);'));
for (let i = 0; i < 3; i++) {
  await step('Menü → Endlos klein #' + i, async () => { ALM.Game.startMenu(); await new Promise(r => setTimeout(r, 1500)); ALM.Game.startMission('endlos', { map: 'klein' }); await new Promise(r => setTimeout(r, 1500)); });
}
for (const k of ['mittel', 'gross', 'klein']) await step('Menü → Endlos ' + k, async k => { ALM.Game.startMenu(); await new Promise(r => setTimeout(r, 1500)); ALM.Game.startMission('endlos', { map: k }); await new Promise(r => setTimeout(r, 2500)); }, k);
await browser.close();
