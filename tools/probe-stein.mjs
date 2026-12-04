// Sichtprüfung „Stein“ im Browser: node tools/probe-stein.mjs <ausgabeordner> [qualität]
// Endlosspiel auf der Alm: volle Gebäudegrenze → Steinbruch trotzdem baubar (Vorschau mit Begründung/Ertrag), Steinbrecher im Bild,
// Palisadenring → Ausbau über das Infofenster (Teilausbau, Mischzustand Holz/Stein, fertiger Ring mit Steintor), Vorrat, Handel,
// Almanach, Speichern/Laden. Dazu das Hochgebirge (Bruch am Geröllfeld, Ablehnungsgründe) und das Hochformat mit Touch.
// Meldet Konsolenfehler und endet dann mit Fehlercode.
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
const [out = '.', q = 'high'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const seen = new Set(); let errors = 0, fails = 0;
const check = (ok, text) => { console.log((ok ? '  ok   ' : '  FEHLER ') + text); if (!ok) fails++; };
async function open(cfg) {
  const page = await (await browser.newContext(cfg)).newPage(); page.setDefaultTimeout(15000); blaettern(page);
  page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); errors++; console.log('[' + m.type() + ']', t); });
  page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
  await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
  await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = async n => { await page.waitForTimeout(900); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
  const cam = o => ev(o => ALM.Gfx.Cam.set(o, true), o);
  const start = async map => { await ev(map => ALM.Game.startMission('endlos', { season: 'sommer', map }), map); await page.waitForFunction(() => ALM.Game.state === 'game'); await page.waitForTimeout(1200); await ev(() => { while (ALM.UI.dialogOpen()) ALM.UI.nextDialog(); }); };
  // Bauvorschau an eine Stelle setzen (ohne zu bauen) und den Hinweis der Platzierleiste lesen
  const hint = (type, x, z) => ev(([type, x, z]) => { if (!ALM.Game.placing || ALM.Game.placing.type !== type) ALM.Game.startPlacing(type); const p = ALM.Game.placing; p.x = x; p.z = z; p.rot = 0; p.touched = true; ALM.Game.movePlacing ? ALM.Game.movePlacing(x, z) : 0;
    const v = ALM.Sim.canPlace(type, x, z, 0); ALM.UI.setPlacing(type, v.ok ? '' : v.why, v.note); ALM.Gfx.setGhost(type, x, z, 0, v.ok); return document.querySelector('#place-hint').textContent; }, [type, x, z]);
  const build = (type, x, z) => ev(([type, x, z]) => { if (!ALM.Game.placing || ALM.Game.placing.type !== type) ALM.Game.startPlacing(type); const p = ALM.Game.placing; p.x = x; p.z = z; p.rot = 0; p.touched = true; ALM.Game.confirmPlacing(false); const still = !!ALM.Game.placing; if (still) ALM.Game.startPlacing(type); return !still; }, [type, x, z]);
  const stop = () => ev(() => { if (ALM.Game.placing) ALM.Game.startPlacing(ALM.Game.placing.type); ALM.Gfx.setGhost(null); });
  const run = sec => ev(sec => { for (let i = 0; i < sec * 30; i++) ALM.Sim.update(1 / 30); }, sec);
  // Bauplätze für den Steinbruch im Einzugsgebiet, je Gesteinsart der beste
  const sites = () => ev(() => { const o = {}; for (let z = -66; z <= 60; z += 3) for (let x = -66; x <= 52; x += 3) { const v = ALM.Sim.canPlace('steinbruch', x, z, 0); if (!v.ok || v.trees) continue; const s = ALM.Sim.stein.site(x, z), d = Math.hypot(x + 8, z + 3); if (!o[s.art] || s.q > o[s.art].q || (s.q === o[s.art].q && d < o[s.art].d)) o[s.art] = { x, z, q: s.q, d }; } return o; });
  const ring = () => ev(() => { const S = ALM.Sim.S, o = { free: true, instant: true }, x0 = -21, x1 = 5, z0 = -15, z1 = 9;
    for (const [a, b, c, d] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) ALM.Sim.kampf.buildLine('palisade', a, b, c, d, o);
    const m = S.buildings.filter(b => b.type === 'palisade' && Math.abs(b.z - ALM.Sim.X.snap(z1)) < 0.1).sort((p, q) => Math.abs(p.x + 3) - Math.abs(q.x + 3))[0];
    ALM.Sim.demolish(m.id); ALM.Sim.place('tor', m.x, m.z, 0, o); for (let i = 0; i < 30; i++) ALM.Sim.update(1 / 30); return S.buildings.filter(b => b.type === 'palisade').length; });
  const selectWall = k => ev(k => { const S = ALM.Sim.S, l = S.buildings.filter(b => b.type === 'palisade' && Math.abs(b.z - 9) < 1.2).sort((p, q) => p.x - q.x), b = k === 'tor' ? S.buildings.find(q => q.type === 'tor') : l[k]; ALM.UI.select({ kind: 'building', ref: b }); return [b.x, b.z]; }, k);
  const alm = () => ev(() => { const a = ALM.Sim.almen.list().find(q => q.home); return { main: a.main, max: a.mainMax, small: a.small, full: a.full, leiste: (document.querySelector('#buildbar .bb-alm') || {}).textContent || '' }; });
  const walls = () => ev(() => { const l = ALM.Sim.S.buildings.filter(b => b.type === 'palisade' || b.type === 'tor'); return { n: l.length, stein: l.filter(b => b.lvl >= 1).length, bau: l.filter(b => b.up > 0).length, stone: Math.floor(ALM.Sim.S.res.stein) }; });
  return { page, ev, shot, cam, start, hint, build, stop, run, sites, ring, selectWall, alm, walls };
}

// ============================== Desktop: Alm ==============================
{
  const P = await open({ viewport: { width: 1440, height: 810 } }), { page, ev, shot, cam } = P;
  await P.start('klein');
  await ev(() => { const S = ALM.Sim.S; Object.assign(S.res, { bretter: 600, taler: 600, proviant: 2000 });
    for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['wohnhuette', -34, 6, 0], ['holzfaeller', -42, -4, 1], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0], ['kaesekeller', 2, -30, 0], ['sudhuette', 17, 20, 3]]) ALM.Sim.place(t, x, z, r, { free: true, instant: true });
    for (let i = 0; i < 6; i++) { const h = ALM.Sim.housing().free[0]; if (!h) break; const d = ALM.Sim.doorOf(h); ALM.Sim.X.addAgent({ name: ALM.Sim.X.freshName(['Hias', 'Girgl', 'Wastl', 'Toni', 'Lenz', 'Flori'], S.agents.map(a => a.name)), look: 'knecht', x: d[0], z: d[1], home: h.id }); }
    for (let i = 0; i < 300; i++) ALM.Sim.update(1 / 30); });
  await page.waitForTimeout(600); const a0 = await P.alm(); console.log('Heimalm vor dem Steinbruch:', JSON.stringify(a0));
  check(a0.main === 8 && a0.full, 'die Heimalm ist voll (8 / 8)');
  const s = await P.sites(); console.log('Bauplätze:', JSON.stringify(s));
  // Vorschau: volle Alm lehnt ein Hauptgebäude ab, der Steinbruch geht – mit Ertrag je Standort
  await cam({ x: -6, z: 4, dist: 95, az: 0.3 });
  const h1 = await P.hint('waffenkammer', -30, 34); console.log('Vorschau Waffenkammer:', h1); check(/voll/.test(h1), 'Hauptgebäude: Alm ist voll'); await shot('s01-volle-alm-waffenkammer-abgelehnt'); await P.stop();
  const h2 = await P.hint('steinbruch', s.lese.x, s.lese.z); console.log('Vorschau Steinbruch (Wiese):', h2); check(/Lesesteine/.test(h2), 'Vorschau nennt Lesesteine'); await cam({ x: s.lese.x, z: s.lese.z, dist: 48, az: 0.3 }); await shot('s02-vorschau-lesesteine');
  const h3 = await P.hint('steinbruch', s.fels.x, s.fels.z); console.log('Vorschau Steinbruch (Fels):', h3); check(/Fels/.test(h3), 'Vorschau nennt Felsblöcke'); await cam({ x: s.fels.x, z: s.fels.z, dist: 48, az: 0.3 }); await shot('s03-vorschau-fels');
  await P.stop();
  check(await P.build('steinbruch', s.fels.x, s.fels.z), 'Steinbruch trotz voller Alm gebaut (regulär über die Bauvorschau)');
  await P.run(4); await shot('s04-steinbruch-im-bau');
  await P.run(30); await page.waitForTimeout(600); const a1 = await P.alm(); console.log('Heimalm nach dem Steinbruch:', JSON.stringify(a1));
  check(a1.main === a0.main && a1.full && a1.small === a0.small + 1 && a1.leiste === a0.leiste, 'Zählung und Anzeige unverändert: ' + a1.leiste.trim());
  await ev(() => { const b = ALM.Sim.builtOf('steinbruch')[0]; ALM.Sim.setStaff(b.id, 2); });
  // Steinbrecher im Bild: warten, bis einer bricht und einer trägt
  for (const [name, test] of [['s05-steinbrecher-bricht', a => a.anim === 'chop'], ['s06-steinbrecher-traegt', a => a.carry === 'stein'], ['s07-steinbrecher-behaut', a => a.anim === 'work']]) {
    const hit = await ev(src => { const f = new Function('a', 'return (' + src + ')(a)'), b = ALM.Sim.builtOf('steinbruch')[0]; for (let i = 0; i < 6000; i++) { ALM.Sim.update(1 / 30); const a = ALM.Sim.crewOf(b).find(f); if (a && i > 60) { for (let k = 0; k < 40; k++) ALM.Sim.update(1 / 30); return [a.x, a.z, a.status]; } } return null; }, test.toString());
    check(!!hit, name + ': ' + (hit ? hit[2] : 'nicht gesehen'));
    if (hit) { await cam({ x: hit[0], z: hit[1], dist: 17, az: 0.5 }); await page.waitForTimeout(700); await shot(name); }
  }
  await cam({ x: s.fels.x, z: s.fels.z + 1, dist: 24, az: 0.45 }); await shot('s08-steinbruch-nah');
  await cam({ x: s.fels.x, z: s.fels.z + 1, dist: 22, az: 2.6 }); await shot('s09-steinbruch-von-hinten');
  await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('steinbruch')[0] })); await shot('s10-steinbruch-info'); await ev(() => ALM.UI.select(null));
  // Palisadenring ums Almhaus, Ausbau über das Infofenster
  const n = await P.ring(); console.log('Ring:', n, 'Wandstücke + Tor');
  await cam({ x: -8, z: -1, dist: 60, az: 0.35 }); await shot('s11-ring-holz');
  await ev(() => { ALM.Sim.S.res.stein = 0; }); const w = await P.selectWall(7); await shot('s12-wand-info-ohne-stein');
  check(await ev(() => !!document.querySelector('#info [data-act="steinRing"][disabled]')), 'ohne Stein ist der Ring-Knopf gesperrt und nennt, was fehlt');
  await ev(() => { ALM.Sim.S.res.stein = 37; }); await page.waitForTimeout(400); await shot('s13-wand-info-teilausbau');
  console.log('Knöpfe:', await ev(() => [...document.querySelectorAll('#info [data-act^="stein"]')].map(b => b.textContent.trim()).join(' | ')));
  await page.click('#info [data-act="steinRing"]'); await page.waitForTimeout(300);
  let ws = await P.walls(); console.log('nach Klick „Ring“:', JSON.stringify(ws)); check(ws.bau >= 10 && ws.bau < ws.n, 'Teilausbau läuft: ' + ws.bau + ' Stück');
  await ev(() => ALM.UI.select(null)); await cam({ x: w[0], z: w[1] + 2, dist: 26, az: 0.25 }); await P.run(5); await shot('s14-ausbau-laeuft');
  await P.run(6); await shot('s15-ausbau-laeuft-2');
  await P.run(40); ws = await P.walls(); console.log('Teilausbau fertig:', JSON.stringify(ws)); check(ws.stein >= 10 && ws.bau === 0, 'Mischzustand: ' + ws.stein + ' von ' + ws.n + ' aus Stein');
  await shot('s16-mischzustand-nah'); await cam({ x: -8, z: -1, dist: 60, az: 0.35 }); await shot('s17-mischzustand-ring');
  await cam({ x: w[0] - 8, z: w[1], dist: 13, az: 0.9 }); await shot('s18-uebergang-holz-stein');
  // Rest: Abschnitt und Ring
  await ev(() => { ALM.Sim.S.res.stein = 400; }); await P.selectWall(1); await page.waitForTimeout(400); await shot('s19-wand-info-rest');
  await page.click('#info [data-act="steinRing"]'); await ev(() => ALM.UI.select(null)); await P.run(80);
  ws = await P.walls(); console.log('Ring fertig:', JSON.stringify(ws)); check(ws.stein === ws.n, 'der ganze Ring ist aus Stein');
  await cam({ x: -8, z: -1, dist: 60, az: 0.35 }); await shot('s20-ring-stein');
  await cam({ x: -3, z: 9, dist: 10, az: 0.5 }); await shot('s21-steintor-nah');
  await cam({ x: 5, z: 9, dist: 20, az: -0.7 }); await shot('s22-ecke-nah');
  await P.selectWall('tor'); await shot('s23-steintor-info'); await ev(() => ALM.UI.select(null));
  // Schaden und Reparatur ohne Stein
  await ev(() => { const S = ALM.Sim.S, l = S.buildings.filter(b => b.type === 'palisade' && Math.abs(b.z - 9) < 1.2); S.res.stein = 0; for (const b of l.slice(2, 6)) ALM.Sim.damage(b.id, 4.5, 'probe'); ALM.UI.select({ kind: 'building', ref: l[3] }); });
  await cam({ x: -12, z: 12, dist: 18, az: 0.2 }); await shot('s24-steinmauer-beschaedigt');
  check(await ev(() => { const b = document.querySelector('#info [data-act="repair"]'); return !!b && !b.disabled && !/Stein/.test(b.textContent); }), 'Reparatur ohne Stein möglich');
  await ev(() => ALM.UI.select(null));
  // Vorrat, Handel, Almanach
  await ev(() => { ALM.Sim.S.res.stein = 23; ALM.UI.togglePop && ALM.UI.togglePop('vorrat'); }); await shot('s25-vorrat');
  check(await ev(() => !!document.querySelector('#vorrat [data-ware="stein"]')), 'Stein steht im Vorratsfenster'); await ev(() => ALM.UI.togglePop && ALM.UI.togglePop('vorrat'));
  await ev(() => { const S = ALM.Sim.S; S.clock = 9; ALM.Sim.spawnTrader(); for (let i = 0; i < 4000 && !(S.trader && S.trader.state === 'waiting'); i++) ALM.Sim.update(1 / 30); ALM.UI.openTrade(); });
  await shot('s26-handel'); check(await ev(() => !!document.querySelector('#modal-box [data-buy^="stein:"]') && !document.querySelector('#modal-box [data-sell^="stein:"]')), 'Händler verkauft Stein, kauft aber keinen');
  await ev(() => ALM.UI.closeModal()); await ev(() => ALM.Almanach.open('stein')); await shot('s27-almanach'); await ev(() => ALM.UI.closeModal());
  // Speichern und Laden
  await ev(() => ALM.Game.save(true)); const vor = JSON.stringify([await P.walls(), await P.alm()]);
  await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await page.waitForTimeout(800);
  await page.click('[data-m="continue"]'); await page.waitForTimeout(2200);
  const nach = JSON.stringify([await P.walls(), await P.alm()]); check(vor === nach, 'nach Speichern/Laden gleich: ' + nach);
  await cam({ x: -8, z: -1, dist: 60, az: 0.35 }); await shot('s28-nach-laden');
  await page.context().close();
}

// ============================ Desktop: Hochgebirge =========================
{
  const P = await open({ viewport: { width: 1440, height: 810 } }), { ev, shot, cam } = P;
  await P.start({ size: 'mittel', land: 'hochgebirge' });
  await ev(() => { Object.assign(ALM.Sim.S.res, { bretter: 300, taler: 300, proviant: 2000 }); });
  const s = await P.sites(); console.log('Hochgebirge, Bauplätze:', JSON.stringify(s));
  const bad = await ev(() => { const o = {}; for (let z = -60; z <= 56; z += 3) for (let x = -60; x <= 44; x += 3) { const v = ALM.Sim.canPlace('steinbruch', x, z, 0); if (v.ok) continue; const k = /Gestein/.test(v.why) ? 'nichts' : /Fundament/.test(v.why) ? 'geroell' : null; if (k && !o[k]) o[k] = [x, z]; } return o; });
  await cam({ x: bad.nichts[0], z: bad.nichts[1], dist: 60, az: 0.3 });
  const h1 = await P.hint('steinbruch', bad.nichts[0], bad.nichts[1]); console.log('Vorschau ohne Gestein:', h1); check(/Kein Gestein/.test(h1), 'Begründung: kein Gestein in der Nähe'); await shot('h01-vorschau-kein-gestein');
  await cam({ x: bad.geroell[0], z: bad.geroell[1], dist: 60, az: 0.3 });
  const h2 = await P.hint('steinbruch', bad.geroell[0], bad.geroell[1]); console.log('Vorschau im Geröll:', h2); check(/Fundament/.test(h2), 'Begründung: im Geröll hält kein Fundament'); await shot('h02-vorschau-im-geroell');
  await cam({ x: s.geroell.x, z: s.geroell.z, dist: 60, az: 0.3 });
  const h3 = await P.hint('steinbruch', s.geroell.x, s.geroell.z); console.log('Vorschau am Geröllfeld:', h3); check(/Geröllfeld/.test(h3), 'Vorschau nennt den Ertrag am Geröllfeld'); await shot('h03-vorschau-am-geroell'); await P.stop();
  check(await P.build('steinbruch', s.geroell.x, s.geroell.z), 'Steinbruch am Geröllfeld gebaut');
  await ev(() => { const S = ALM.Sim.S; for (let i = 0; i < 2; i++) { const d = ALM.Sim.doorOf(S.buildings[0]); ALM.Sim.X.addAgent({ name: 'Brecher ' + (i + 1), look: 'knecht', x: d[0] + i, z: d[1], home: S.buildings[0].id }); } for (let i = 0; i < 900; i++) ALM.Sim.update(1 / 30); const b = ALM.Sim.builtOf('steinbruch')[0]; if (b) ALM.Sim.setStaff(b.id, 2); for (let i = 0; i < 2400; i++) ALM.Sim.update(1 / 30); });
  await cam({ x: s.geroell.x, z: s.geroell.z, dist: 42, az: 0.4 }); await shot('h04-steinbruch-am-geroell');
  await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('steinbruch')[0] })); await shot('h05-steinbruch-info');
  console.log('Stein nach kurzer Zeit:', await ev(() => ALM.Sim.S.res.stein), '· Ertrag:', await ev(() => JSON.stringify(ALM.Sim.stein.yieldOf(ALM.Sim.builtOf('steinbruch')[0]))));
  await P.page.context().close();
}

// ============================ Hochformat mit Touch =========================
{
  const P = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), { page, ev, shot, cam } = P;
  await P.start('klein');
  await ev(() => { Object.assign(ALM.Sim.S.res, { bretter: 600, taler: 600, proviant: 2000, stein: 30 }); });
  const s = await P.sites();
  await cam({ x: s.fels.x, z: s.fels.z, dist: 50, az: 0.3 });
  const h = await P.hint('steinbruch', s.fels.x, s.fels.z); console.log('Hochformat, Vorschau:', h); await shot('t01-vorschau-hochformat'); await P.stop();
  check(await P.build('steinbruch', s.fels.x, s.fels.z), 'Hochformat: Steinbruch gebaut'); await P.run(40);
  await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('steinbruch')[0] })); await cam({ x: s.fels.x, z: s.fels.z, dist: 30, az: 0.4 }); await shot('t02-steinbruch-info-hochformat'); await ev(() => ALM.UI.select(null));
  await P.ring(); await cam({ x: -8, z: 4, dist: 70, az: 0.35 });
  await P.selectWall(6); await shot('t03-wand-info-hochformat');
  const btn = await page.$('#info [data-act="steinRing"]'); check(!!btn, 'Hochformat: Ring-Knopf vorhanden');
  if (btn) {
    await btn.scrollIntoViewIfNeeded(); const r = await btn.boundingBox(); console.log('Ring-Knopf:', JSON.stringify(r), await btn.textContent());
    check(r && r.height >= 36 && r.x >= 0 && r.x + r.width <= 390 && r.y + r.height <= 844, 'Knopf ist groß genug und liegt im Bild');
    await shot('t04-ring-knopf-sichtbar'); await btn.tap(); await page.waitForTimeout(400);
    const ws = await P.walls(); console.log('nach Tippen:', JSON.stringify(ws)); check(ws.bau >= 5, 'Tippen startet den Teilausbau: ' + ws.bau + ' Stück');
  }
  await ev(() => ALM.UI.select(null)); await P.run(45); await cam({ x: -8, z: 6, dist: 46, az: 0.3 }); await shot('t05-mischzustand-hochformat');
  await page.context().close();
}
console.log(errors ? `${errors} Konsolenmeldung(en)` : 'keine Konsolenfehler', '·', fails ? `${fails} Prüfung(en) fehlgeschlagen` : 'alle Prüfungen bestanden');
await browser.close();
if (errors || fails) process.exitCode = 1;
