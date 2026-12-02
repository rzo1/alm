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
await page.evaluate(() => { ALM.Sim.events.random(false); ALM.Sim.schwierigkeit.set('friedlich'); Object.assign(ALM.Sim.S.res, { bretter: 5000, taler: 5000, proviant: 5000, bergzeug: 12 }); });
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
// Landschaft „Hochgebirge“ (2g_hochgebirge.js): alles, was dort an Szenenobjekten kommt und geht – und der Wechsel zurück auf die Alm
const HG = { size: 'mittel', land: 'hochgebirge' };
const to = async map => { ALM.Game.startMenu(); await new Promise(r => setTimeout(r, 1500)); ALM.Game.startMission('endlos', { map }); await new Promise(r => setTimeout(r, 2500)); ALM.Sim.events.random(false); ALM.Sim.S.berg.wsGap = 1e9; Object.assign(ALM.Sim.S.res, { bretter: 5000, taler: 5000, proviant: 5000, eisen: 500 }); };
await step('Menü → Endlos Hochgebirge', to, HG);
await step('Hochgebirge: 4× Wettersturz', E('for (let i = 0; i < 4; i++) { Sim.berg.wettersturz({ warn: 5, dur: 40 }); await run(70); Sim.berg.setSnow(0); }'));
await step('Hochgebirge: alle Abschnitte sichern', E('S.frozenClock = true; S.clock = 10; for (const s of Sim.berg.segments()) for (const o of Sim.berg.options(s.id)) { Sim.berg.secure(s.id, o.art); for (let t = 0; t < 900 && Sim.berg.segments().find(q => q.id === s.id).job; t += 30) await run(30); }'));
await step('Hochgebirge: 3× Verfall + Ausbessern', E('for (let i = 0; i < 3; i++) { for (let k = 0; k < 6; k++) Sim.berg.winter(); await run(5); const s = Sim.berg.segments()[2]; Sim.berg.secure(s.id, "stangen"); await run(200); }'));
await step('Hochgebirge: Sturz + Bergung 3×', E('for (let i = 0; i < 3; i++) { const c = ALM.Terrain.crevasses[0], a = S.agents[S.agents.length - 1]; for (let t = 0; t < 200 && !Sim.berg.falls().length; t++) { a.x = c.x; a.z = c.z; a.plan = [Sim.X.wait(99)]; delete a.seilT; await run(1); } await run(200); }'));
await step('Hochgebirge: Gipfelkreuz bis zur Weihe, Blitz, Reparatur', E('for (const q of Sim.berg.segments()) if (q.klettern) (S.berg.seg[q.id] || (S.berg.seg[q.id] = { s: {}, job: null })).s.seil = 1; Sim.berg.kreuzStart(); for (let t = 0; t < 9000 && Sim.berg.kreuz().st < 4; t += 30) await run(30); Sim.berg.kreuzWeihe(); await run(120); Sim.berg.kreuzHit(0.7); await run(5); Sim.berg.kreuzRepair(); await run(600);'));
await step('Hochgebirge: Lawinenverbau, Steinschlag, Lawine', E('const q = ALM.Terrain.slides[1]; const b = Sim.place("lawinenverbau", Math.round(q.x - q.dx * 12), Math.round(q.z - q.dz * 12), 0, { free: true, instant: true }); await run(2); Sim.berg.hazard("rockfall"); await run(60); Sim.berg.hazard("avalanche", q.id); await run(80); if (b) Sim.demolish(b.id); await run(2);'));
for (let i = 0; i < 3; i++) { await step('Hochgebirge → Alm mittel #' + i, to, { size: 'mittel' }); await step('Alm mittel → Hochgebirge #' + i, to, HG); }
await step('Hochgebirge → Endlos klein', to, { size: 'klein' });
// Bergalm: Erschließung (Schneise, Stufen, Alm am Hochleger) und Wechsel
const BA = { size: 'gross', land: 'bergalm' };
await step('Endlos klein → Bergalm', to, BA);
await step('Bergalm: Schneise, Stufen, Hochleger, Wettersturz', E('S.frozenClock = true; S.clock = 10; Sim.wald.clearing(-12, -70, 14); Sim.wald.clearing(-12, -92, 14); Sim.wald.clearing(-12, -108, 12); Sim.berg.secure("stufe", "stufen"); for (let t = 0; t < 1500 && !Sim.berg.offen("hochleger"); t += 30) await run(30); const sp = ALM.Terrain.spots.hoch[0]; Sim.place("almhuette", sp[0], sp[1], 0, { free: true, instant: true }); await run(5); Sim.berg.wettersturz({ warn: 0, dur: 60 }); await run(90); Sim.berg.setSnow(0);'));
for (let i = 0; i < 2; i++) { await step('Bergalm → Alm mittel #' + i, to, { size: 'mittel' }); await step('Alm mittel → Bergalm #' + i, to, BA); }
await step('Bergalm → Endlos klein', to, { size: 'klein' });
await browser.close();
