// Sichtprüfung „Wald und Rodung“ im Browser: node tools/probe-wald.mjs <ausgabeordner> [qualität]
// Arbeitsgebiet per echtem Klick setzen (Infofenster → „Arbeitsgebiet festlegen“ → Klick auf die Karte), Abbruch mit Esc und
// Rechtsklick, Vorschau-Ring, „Bleibt Wiese“, Bauplatz im Wald (Hinweis in der Bauvorschau, markierte Bäume, Rodung), Almanach,
// dasselbe per Touch. Jeder Konsolenfehler und jede nicht erfüllte Erwartung ist ein Fehlschlag (Exit-Code 1).
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out = '.', q = 'high'] = process.argv.slice(2);
const url = 'file://' + fileURLToPath(new URL('../index.html', import.meta.url));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let errors = 0;
const fail = t => { errors++; console.log('[FEHLER]', t); };
const expect = (ok, t) => { if (!ok) fail(t); else console.log('  ok:', t); };

async function open(touch) {
  const ctx = await browser.newContext(touch ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 810 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(15000); blaettern(page);
  const seen = new Set();
  page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 500); if (seen.has(t)) return; seen.add(t); errors++; console.log('[' + m.type() + ']', t); });
  page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
  await page.goto(url + '?q=' + (touch ? 'low' : q));
  await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await ev(() => ALM.Game.startMission('endlos', { season: 'sommer' }));
  await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless'); await page.waitForTimeout(900);
  // Heimalm mit Holzfällerhütte und drei Knechten; Uhr anhalten
  await ev(() => {
    const { Sim } = ALM, S = Sim.S; S.clock = 10; S.frozenClock = true; Sim.setWeather('clear', 9999); S.res.bretter = 200; S.res.proviant = 900;
    for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['holzfaeller', -42, -4, 1]]) Sim.place(t, x, z, r, { free: true, instant: true });
    for (let i = 0; i < 3; i++) { const h = Sim.housing().free[0]; if (!h) break; const d = Sim.doorOf(h); Sim.X.addAgent({ name: 'Knecht ' + (i + 1), look: 'knecht', x: d[0], z: d[1], home: h.id }); }
    const hut = Sim.builtOf('holzfaeller')[0]; Sim.setStaff(hut.id, 3);
    for (let i = 0; i < 90; i++) Sim.update(1 / 30);
  });
  const shot = async (n, wait = 1100) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${touch ? 'touch-' : ''}${n}.png` }); console.log('shot', (touch ? 'touch-' : '') + n); };
  const cam = o => ev(o => ALM.Gfx.Cam.set(Object.assign({ tilt: 0 }, o), true), o);
  const toScreen = (x, z) => ev(([x, z]) => { const p = ALM.Gfx.toScreen(x, ALM.Terrain.h(x, z), z); return [p.x, p.y]; }, [x, z]);
  const press = sel => touch ? page.tap(sel) : page.click(sel);
  const clickAt = async (x, z) => { const p = await toScreen(x, z); if (touch) await page.touchscreen.tap(p[0], p[1]); else await page.mouse.click(p[0], p[1]); await page.waitForTimeout(350); return p; };
  const selectHut = () => ev(() => { const b = ALM.Sim.builtOf('holzfaeller')[0]; ALM.UI.select({ kind: 'building', ref: b }); return b.id; });
  const run = sec => ev(sec => { for (let i = 0; i < sec * 30; i++) ALM.Sim.update(1 / 30); }, sec);
  return { page, ev, shot, cam, toScreen, press, clickAt, selectHut, run, close: () => ctx.close() };
}

// ------------------------------ Maus ------------------------------
{
  const { page, ev, shot, cam, toScreen, press, clickAt, selectHut, run, close } = await open(false);
  console.log('== Maus');
  const hutId = await selectHut();
  await cam({ x: -56, z: 6, dist: 70, az: 0.3 });
  await shot('1-huette-ohne-gebiet');
  expect(/Arbeitsgebiet festlegen/.test(await page.textContent('#info')), 'Infofenster bietet „Arbeitsgebiet festlegen“ an');
  // Zuweisen beginnen, mit Esc abbrechen, mit Rechtsklick abbrechen
  await press('[data-act="waldArea"]'); await page.waitForTimeout(250);
  expect(await ev(() => ALM.WaldView.assigning) === hutId, 'Zuweisungsmodus an');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  expect(await ev(() => ALM.WaldView.assigning) === 0 && await ev(() => !!ALM.UI.selection), 'Esc bricht ab, die Hütte bleibt ausgewählt');
  await press('[data-act="waldArea"]'); await page.waitForTimeout(200);
  const pr = await toScreen(-70, 20); await page.mouse.move(pr[0], pr[1]); await page.waitForTimeout(400);
  await shot('2-vorschau-ring');
  await page.mouse.click(pr[0], pr[1], { button: 'right' }); await page.waitForTimeout(300);
  expect(await ev(() => ALM.WaldView.assigning) === 0 && await ev(() => !ALM.Sim.builtOf('holzfaeller')[0].area), 'Rechtsklick bricht ab, nichts gesetzt');
  // zu weit weg: rote Vorschau, Meldung, Modus bleibt
  await selectHut(); await press('[data-act="waldArea"]'); await page.waitForTimeout(200);
  await cam({ x: 10, z: 10, dist: 120, az: 0.3 }); await page.waitForTimeout(500);
  const far = await toScreen(70, 30); await page.mouse.move(far[0], far[1]); await page.waitForTimeout(400); await shot('3-zu-weit-rot');
  await page.mouse.click(far[0], far[1]); await page.waitForTimeout(300);
  expect(await ev(() => ALM.WaldView.assigning) !== 0 && await ev(() => !ALM.Sim.builtOf('holzfaeller')[0].area), 'zu weit entfernt: abgelehnt, Modus bleibt an');
  // gültiger Klick im Westwald
  await cam({ x: -56, z: 6, dist: 70, az: 0.3 }); await page.waitForTimeout(500);
  await clickAt(-72, 22);
  const ar = await ev(() => ALM.Sim.builtOf('holzfaeller')[0].area);
  expect(ar && Math.abs(ar.x + 72) < 2.5 && Math.abs(ar.z - 22) < 2.5, `Klick setzt das Arbeitsgebiet (${ar && ar.x}, ${ar && ar.z})`);
  expect(await ev(() => ALM.WaldView.assigning) === 0, 'Modus ist beendet');
  await shot('4-gebiet-gesetzt');
  expect(/Bäumen stehen/.test(await page.textContent('#info')) && /Zurücksetzen/.test(await page.textContent('#info')), 'Infofenster zeigt Gebiet, Schalter und „Zurücksetzen“');
  await press('[data-act="waldKeep1"]'); await page.waitForTimeout(200);
  expect(await ev(() => ALM.Sim.builtOf('holzfaeller')[0].area.keep) === true, '„Bleibt Wiese“ eingeschaltet');
  await run(260); await cam({ x: -66, z: 14, dist: 46, az: 0.5 }); await shot('5-wird-gerodet');
  const st = await ev(() => { const S = ALM.Sim.S, a = ALM.Sim.builtOf('holzfaeller')[0].area; const f = Object.keys(S.trees).filter(i => S.trees[i] === -2); return { n: f.length, inside: f.every(i => Math.hypot(ALM.World.trees[i].x - a.x, ALM.World.trees[i].z - a.z) <= 22.01) }; });
  expect(st.n >= 5 && st.inside, `${st.n} Bäume gerodet, alle im Gebiet, bleiben Wiese`);
  // Bauplatz im Wald: Vorschau mit Hinweis, dann bauen
  await ev(() => ALM.UI.select(null));
  const site = await ev(() => { const { Sim } = ALM; for (const n of [6, 5, 4, 3]) for (let z = -34; z <= 34; z += 1) for (let x = -44; x >= -66; x -= 1) { const c = Sim.canPlace('wohnhuette', x, z, 0); if (c.ok && c.trees >= n && Math.hypot(x + 72, z - 22) > 30) return [x, z, c.trees, c.note]; } return null; });
  expect(!!site, 'Bauplatz im Wald gefunden: ' + (site && site[3]));
  await cam({ x: site[0], z: site[1], dist: 44, az: 0.4 }); await page.waitForTimeout(400);
  await ev(() => ALM.Game.startPlacing('wohnhuette'));
  const sp = await toScreen(site[0], site[1]); await page.mouse.move(sp[0], sp[1]); await page.waitForTimeout(500);
  const hint = await page.textContent('#place-hint');
  expect(/Bauplatz im Wald: \d+ Bäume werden zuerst gefällt/.test(hint), 'Bauvorschau nennt die Rodung: ' + hint.trim());
  await shot('6-bauvorschau-im-wald');
  await page.mouse.click(sp[0], sp[1]); await page.waitForTimeout(400);
  const b = await ev(() => { const S = ALM.Sim.S, b = S.buildings[S.buildings.length - 1]; return { id: b.id, type: b.type, rod: b.rod && b.rod.left.length, marks: ALM.Sim.wald.marks().length }; });
  expect(b.type === 'wohnhuette' && b.rod >= 3 && b.marks === b.rod, `Bauplatz gesetzt, ${b.rod} Bäume markiert`);
  await shot('7-markierte-baeume');
  await cam({ x: site[0], z: site[1], dist: 60, az: 0.4, tilt: 0.3 }); await shot('7b-markiert-von-oben');
  await ev(id => ALM.UI.select({ kind: 'building', ref: ALM.Sim.getB(id) }), b.id); await run(25); await page.waitForTimeout(600);
  expect(/Bauplatz wird gerodet/.test(await page.textContent('#info')), 'Infofenster: „Bauplatz wird gerodet …“');
  await cam({ x: site[0], z: site[1], dist: 34, az: 0.4 }); await shot('8-rodung-laeuft');
  const done = await ev(id => { const { Sim } = ALM, b = Sim.getB(id); let t = 0; for (; t < 900 && b.prog < 1; t += 1 / 30) Sim.update(1 / 30); return { t, prog: b.prog, marks: Sim.wald.marks().length }; }, b.id);
  expect(done.prog >= 1 && done.marks === 0, `gerodet und fertig gebaut nach ${done.t.toFixed(0)} s`);
  await shot('9-fertig');
  // Zurücksetzen und Almanach
  await selectHut(); await page.waitForTimeout(300); await press('[data-act="waldReset"]'); await page.waitForTimeout(250);
  expect(await ev(() => !ALM.Sim.builtOf('holzfaeller')[0].area), '„Zurücksetzen“ hebt die Zuweisung auf');
  const alm = await ev(() => { const p = ALM.Almanach ? ALM.Almanach.pages().find(p => p.id === 'wald') : null; return p ? ALM.Almanach.render('wald', ALM.Sim.S) : ''; });
  expect(/Arbeitsgebiet/.test(alm) && /Schutzwald/.test(alm) && /Bauen im Wald/.test(alm), 'Almanach-Seite „Wald und Rodung“ vorhanden');
  if (await ev(() => !!ALM.Almanach)) { await ev(() => ALM.Almanach.open('wald')); await shot('10-almanach'); await ev(() => ALM.UI.closeModal()); }
  // Speichern/Laden im Browser: Markierungen und Ring kommen wieder
  await ev(() => { const { Sim } = ALM, hut = Sim.builtOf('holzfaeller')[0]; Sim.wald.setArea(hut.id, -72, 22); Sim.setStaff(hut.id, 0); for (let z = -34; z <= 34; z += 1) for (let x = -44; x >= -66; x -= 1) { const c = Sim.canPlace('wohnhuette', x, z, 0); if (c.ok && c.trees >= 3) { Sim.place('wohnhuette', x, z, 0); return; } } });
  const before = await ev(() => ALM.Sim.wald.marks().length);
  await ev(() => { const j = ALM.Sim.serialize(); ALM.Sim.load(j); }); await page.waitForTimeout(600);
  expect(before >= 3 && await ev(() => ALM.Sim.wald.marks().length) === before, `nach dem Laden sind ${before} Markierungen wieder da`);
  await selectHut(); await cam({ x: -60, z: 22, dist: 60, az: 0.4 }); await shot('11-nach-laden');
  await close();
}

// ------------------------------ Touch -----------------------------
{
  const { page, ev, shot, cam, press, clickAt, selectHut, close } = await open(true);
  console.log('== Touch');
  await cam({ x: -56, z: 6, dist: 80, az: 0.3 }); await page.waitForTimeout(500);
  // Hütte antippen, Knopf antippen, Karte antippen
  const hut = await ev(() => { const b = ALM.Sim.builtOf('holzfaeller')[0]; return [b.x, b.z]; });
  await clickAt(hut[0], hut[1]);
  if (!(await ev(() => { const s = ALM.UI.selection; return !!s && s.ref && s.ref.type === 'holzfaeller'; }))) await selectHut();
  await page.waitForTimeout(300); await shot('1-info');
  await page.evaluate(() => { const el = document.querySelector('[data-act="waldArea"]'); if (el) el.scrollIntoView({ block: 'center' }); });
  await press('[data-act="waldArea"]'); await page.waitForTimeout(300);
  expect(await ev(() => ALM.WaldView.assigning) !== 0, 'Touch: Zuweisungsmodus an');
  await shot('2-hinweisbalken');
  // Der Tipp muss auf freie Karte treffen (nicht aufs Infofenster): Stelle wählen, die auf dem Bildschirm frei liegt
  const spot = await ev(() => { const { Gfx, Terrain, Sim } = ALM, hut = Sim.builtOf('holzfaeller')[0]; for (const [x, z] of [[-72, 22], [-70, 0], [-66, -20], [-60, 30], [-76, 10]]) { const p = Gfx.toScreen(x, Terrain.h(x, z), z), el = document.elementFromPoint(p.x, p.y); if (el && el.tagName === 'CANVAS' && Sim.wald.areaCheck(hut.id, x, z).ok) return [x, z]; } return null; });
  expect(!!spot, 'Touch: freie Stelle auf der Karte gefunden');
  if (spot) {
    await clickAt(spot[0], spot[1]);
    const ar = await ev(() => ALM.Sim.builtOf('holzfaeller')[0].area);
    expect(ar && Math.hypot(ar.x - spot[0], ar.z - spot[1]) < 4, `Touch: Antippen setzt das Arbeitsgebiet (${ar && ar.x}, ${ar && ar.z})`);
    await shot('3-gebiet-gesetzt');
  }
  // Abbrechen über den Knopf im Hinweisbalken
  await selectHut(); await page.waitForTimeout(300);
  await page.evaluate(() => { const el = document.querySelector('[data-act="waldArea"]'); if (el) el.scrollIntoView({ block: 'center' }); });
  await press('[data-act="waldArea"]'); await page.waitForTimeout(250);
  await page.tap('#wald-bar button'); await page.waitForTimeout(250);
  expect(await ev(() => ALM.WaldView.assigning) === 0, 'Touch: „Abbrechen“ im Hinweisbalken beendet den Modus');
  await close();
}
console.log(errors ? `FEHLER/WARNUNGEN: ${errors}` : 'Konsole sauber');
await browser.close();
process.exit(errors ? 1 : 0);
