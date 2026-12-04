// Sichtprüfung des Gaudi-Moduls im Browser: node tools/probe-gaudi.mjs <ausgabeordner> [qualität]
// Baut eine Alm mit Tanzboden, Gasthaus und Brennerei, setzt eine Kirchweih an und begleitet sie vom Aufbau bis zum Katermorgen.
// Geprüft wird auch der Klang: Während des Fests müssen Töne geplant werden (Sound.festInfo().notes steigt) und am Regler der Festmusik
// ein Signal anliegen (AnalyserNode); nahe am Tanzboden lauter als fern davon. Anhören lässt es sich hier nicht.
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const [out, q = 'high'] = process.argv.slice(2);
if (!out) { console.log('Aufruf: node tools/probe-gaudi.mjs <ausgabeordner> [low|medium|high|ultra]'); process.exit(1); }
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(8000); blaettern(page);
let errors = 0; const seen = new Set();
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); if (m.type() === 'error') errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async n => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const ff = async (sec, until) => { for (let t = 0; t < sec; t += 5) { const stop = await ev(([n, u]) => { for (let i = 0; i < n * 30; i++) { ALM.Sim.update(1 / 30); if (u && eval(u)) return true; } return false; }, [Math.min(5, sec - t), until || '']); await page.waitForTimeout(40); if (stop) return true; } return !until; };
const check = (ok, text) => { if (!ok) { errors++; console.log('FEHLER:', text); } else console.log('ok:', text); };

await page.click('[data-m="start"]'); await page.waitForTimeout(1600);
const pos = await ev(() => {
  for (let i = 0; i < 6; i++) ALM.UI.nextDialog();
  const S = ALM.Sim.S; ALM.Tutorial.stop(); ALM.Sim.goEndless(); ALM.Sim.schwierigkeit.set('friedlich');
  Object.assign(S.res, { bretter: 120, taler: 300, kaese: 20, bergkaese: 14, sirup: 16, milch: 10, proviant: 400, schnaps: 10 });
  for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['holzfaeller', -42, -4, 1], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['sennerei', 13, 1, 0], ['sudhuette', 17, 20, 3]]) ALM.Sim.place(t, x, z, r, { free: true, instant: true });
  const spot = (type, cx, cz) => { for (let r = 0; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (ALM.Sim.canPlace(type, x, z, 0).ok) return [x, z]; } };
  const put = (t, x, z) => { const p = spot(t, x, z); return ALM.Sim.place(t, p[0], p[1], 0, { free: true, instant: true }); };
  const tb = put('tanzboden', -14, 16), inn = put('wirtshaus', 14, 36), br = put('brennerei', -30, 6);
  ALM.UI.setBuildList(S.unlocked); S.clock = 9; ALM.Sim.setWeather('clear', 1e6);
  for (let i = 0; i < 2400; i++) ALM.Sim.update(1 / 30);
  ALM.Sound.init();
  return { tb: tb.id, x: tb.x, z: tb.z, inn: inn.id, ix: inn.x, iz: inn.z, br: br.id, bx: br.x, bz: br.z, brenner: br.worker, leute: S.agents.length };
});
console.log('Aufbau', JSON.stringify(pos));
check(await ev(() => ALM.Sim.S.unlocked.includes('tanzboden') && ALM.Sim.S.unlocked.includes('brennerei')), 'Tanzboden und Brennerei sind im Endlosspiel freigeschaltet');
check(await ev(() => !!document.querySelector('[data-build="tanzboden"]') || !!document.querySelector('.bb-tab')), 'Bauleiste kennt die neuen Gebäude');
await ev(p => ALM.Gfx.Cam.set({ x: p.x, z: p.z + 1, dist: 24, az: 0.45 }, true), pos); await shot('gd01-tanzboden');
await ev(p => ALM.Gfx.Cam.set({ x: p.bx, z: p.bz + 1, dist: 15, az: -0.5 }, true), pos); await ff(40); await shot('gd02-brennerei');
console.log('Brenner:', await ev(p => { const b = ALM.Sim.getB(p.br), a = b.worker && ALM.Sim.getA(b.worker); return a ? a.name + ' – ' + a.status : 'keiner'; }, pos), '· Schnaps', await ev(() => ALM.Sim.S.res.schnaps));
// Infofenster: Planung
await ev(p => { ALM.UI.select({ kind: 'building', ref: ALM.Sim.getB(p.tb) }); ALM.Gfx.Cam.set({ x: p.x + 4, z: p.z, dist: 40, az: 0.3 }, true); }, pos); await page.waitForTimeout(500);
await page.click('[data-act="gdArt_kirchweih"]'); await page.waitForTimeout(150); await page.click('[data-act="gdTafel_2"]'); await page.waitForTimeout(150);
await page.click('[data-act="gdSchnaps1"]'); await page.waitForTimeout(150); await page.click('[data-act="gdMusi_2"]'); await page.waitForTimeout(250); await shot('gd03-planung');
const t0 = await ev(() => ALM.Sim.S.res.taler);
await page.click('[data-act="gdPlan"]'); await page.waitForTimeout(300);
check(await ev(() => { const f = ALM.Sim.gaudi.fest(); return f && f.art === 'kirchweih' && f.phase === 'geplant' && f.opt.musi === 2 && f.opt.schnaps; }), 'Kirchweih über das Fenster angesetzt');
check(await ev(t => ALM.Sim.S.res.taler < t, t0), 'Musikanten bezahlt'); await shot('gd04-angesetzt');
await ev(p => { ALM.UI.select({ kind: 'building', ref: ALM.Sim.getB(p.inn) }); }, pos); await page.waitForTimeout(400); await shot('gd05-gasthaus-info');
await ev(() => ALM.UI.select(null));
// Aufbau: Helfer, Musikanten am Saumpfad
check(await ff(400, "ALM.Sim.gaudi.fest() && ALM.Sim.gaudi.fest().phase === 'aufbau'"), 'Aufbau beginnt');
await ff(30);
await ev(() => { const l = ALM.Sim.gaudi.leut().find(l => l.st === 'kommt') || ALM.Sim.gaudi.leut()[0]; if (l) ALM.Gfx.Cam.set({ x: l.x, z: l.z, dist: 17, az: 0.9 }, true); }); await page.waitForTimeout(600); await shot('gd06-saumpfad');
await ff(45); await ev(p => ALM.Gfx.Cam.set({ x: p.x, z: p.z + 1, dist: 26, az: 0.5 }, true), pos); await shot('gd07-aufbau');
// Fest
check(await ff(400, "ALM.Sim.gaudi.fest().phase === 'fest'"), 'das Fest beginnt');
await ff(25); await ev(() => ALM.Game.setSpeed(1)); await page.waitForTimeout(600);
const s1 = await ev(() => ({ info: ALM.Sound.festInfo(), state: ALM.Sound.kit.ctx && ALM.Sound.kit.ctx.state, band: ALM.Sim.gaudi.band(), tanz: ALM.Sim.S.agents.filter(a => a.anim === 'tanz').length + ALM.Sim.gaudi.leut().filter(l => l.anim === 'tanz').length }));
console.log('Fest:', JSON.stringify(s1));
check(s1.band.length >= 3, `Kapelle spielt (${s1.band.join(', ')})`); check(s1.tanz >= 2, `es wird getanzt (${s1.tanz})`);
await shot('gd08-fest'); await ev(p => ALM.Gfx.Cam.set({ x: p.x, z: p.z + 0.5, dist: 13, az: -0.35, el: 0.5 }, true), pos); await shot('gd09-fest-nah');
// Klang: Töne werden geplant, am Regler liegt ein Signal an; nah lauter als fern
if (s1.state === 'running') {
  const a = await ev(async p => {
    const S = ALM.Sound, ctx = S.kit.ctx, an = ctx.createAnalyser(); an.fftSize = 2048; S.festNode.connect(an);
    const rms = async ms => { let m = 0; const buf = new Float32Array(an.fftSize), end = performance.now() + ms; while (performance.now() < end) { an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; m = Math.max(m, Math.sqrt(s / buf.length)); await new Promise(f => setTimeout(f, 60)); } return m; };
    ALM.Gfx.Cam.set({ x: p.x, z: p.z, dist: 14 }, true); await new Promise(f => setTimeout(f, 1500));
    const n0 = S.festInfo().notes, near = await rms(2500), gNear = S.festInfo().gain, n1 = S.festInfo().notes, piece = S.festInfo().piece, laendler = S.festInfo().laendler;
    ALM.Gfx.Cam.set({ x: p.x + 90, z: p.z - 60, dist: 60 }, true); await new Promise(f => setTimeout(f, 2200));
    const far = await rms(1500), gFar = S.festInfo().gain;
    ALM.Gfx.Cam.set({ x: p.x, z: p.z, dist: 14 }, true);
    return { n0, n1, near, far, gNear, gFar, piece, laendler, instr: S.festInfo().instr };
  }, pos);
  console.log('Klang:', JSON.stringify(a));
  check(a.n1 > a.n0 + 5, `Festmusik plant Töne (${a.n1 - a.n0} in 2,5 s, Stück: ${a.piece})`); check(a.near > 0.001, `am Regler liegt ein Signal an (Spitzen-RMS ${a.near.toFixed(4)})`);
  check(a.gNear > a.gFar * 2 && a.near > a.far, `am Tanzboden lauter als fern davon (Regler ${a.gNear.toFixed(2)} gegen ${a.gFar.toFixed(2)}, RMS ${a.near.toFixed(4)} gegen ${a.far.toFixed(4)})`);
  check(a.laendler === false, 'der Ländler schweigt, solange die Kapelle nah ist');
  // dünne Besetzung: nur eine Ziehharmonika
  const thin = await ev(async () => { const S = ALM.Sound, i = S.festInfo(); S.hold = true; S.setBand(null); S.setBand({ on: true, instr: ['harmonika'], x: ALM.Gfx.Cam.x, z: ALM.Gfx.Cam.z }); const n0 = S.festInfo().notes; await new Promise(f => setTimeout(f, 2500)); const solo = S.festInfo().notes - n0;
    S.setBand(null); S.setBand({ on: true, instr: ['harmonika', 'klarinette', 'hackbrett', 'tuba', 'gstanzl'], x: ALM.Gfx.Cam.x, z: ALM.Gfx.Cam.z }); const n1 = S.festInfo().notes; await new Promise(f => setTimeout(f, 2500)); S.hold = false; return { solo, voll: S.festInfo().notes - n1 }; });
  console.log('Besetzung:', JSON.stringify(thin)); check(thin.voll > thin.solo * 2, `volle Kapelle spielt deutlich mehr Stimmen als die Harmonika allein (${thin.voll} gegen ${thin.solo} Töne)`);
} else { errors++; console.log('FEHLER: AudioContext läuft nicht (Zustand ' + s1.state + ') – Klang ungeprüft'); }
// Nacht: gefeiert wird über die Nachtruhe hinaus
check(await ff(400, 'ALM.Sim.isNight()'), 'es wird Nacht'); await ff(8);
check(await ev(() => ALM.Sim.gaudi.fest().phase === 'fest' && ALM.Sim.S.agents.filter(a => a.duty && a.duty.k === 'fest').length >= 4), 'in der Nacht wird weitergefeiert');
await ev(p => ALM.Gfx.Cam.set({ x: p.x, z: p.z + 1, dist: 30, az: 0.6 }, true), pos); await page.waitForTimeout(1500); await shot('gd10-nacht');
await ev(() => { const l = ALM.Sim.gaudi.leut().find(l => l.k === 'musi'); if (l) ALM.UI.select({ kind: 'gdleut', ref: l }); }); await page.waitForTimeout(300); await shot('gd11-musikant');
await ev(p => ALM.UI.select({ kind: 'building', ref: ALM.Sim.getB(p.tb) }), pos); await page.waitForTimeout(300); await shot('gd12-fest-info');
// Speichern und Laden mitten im Fest
await ev(() => ALM.Game.save(true)); await page.waitForTimeout(300);
const before = await ev(() => ({ leut: ALM.Sim.gaudi.leut().length, fest: ALM.Sim.gaudi.fest().phase }));
await page.reload(); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu'); await page.waitForTimeout(800);
await page.click('[data-m="continue"]'); await page.waitForTimeout(2200);
const after = await ev(() => ({ leut: ALM.Sim.gaudi.leut().length, fest: ALM.Sim.gaudi.fest() && ALM.Sim.gaudi.fest().phase }));
check(after.fest === 'fest' && after.leut === before.leut, `Laden mitten im Fest (${JSON.stringify(before)} → ${JSON.stringify(after)})`);
await ev(p => ALM.Gfx.Cam.set({ x: p.x, z: p.z + 1, dist: 26, az: 0.5 }, true), pos); await ff(6); await shot('gd13-geladen');
// Ende, Wertung, Katermorgen, Abbau
check(await ff(600, "!ALM.Sim.gaudi.fest() || ALM.Sim.gaudi.fest().phase !== 'fest'"), 'das Fest endet');
console.log('Ergebnis:', await ev(() => JSON.stringify(ALM.Sim.gaudi.stats().last)));
check(await ff(600, '!ALM.Sim.isNight()'), 'Morgen'); await ff(6);
console.log('Kater:', await ev(() => ALM.Sim.gaudi.kater().toFixed(2)), 'Moral', await ev(() => JSON.stringify(ALM.Sim.gaudi.moral())));
await ev(() => { const a = ALM.Sim.S.agents.slice().sort((p, q) => ALM.Sim.gaudi.kater(q.id) - ALM.Sim.gaudi.kater(p.id))[0]; ALM.UI.select({ kind: 'agent', ref: a }); }); await page.waitForTimeout(300); await shot('gd14-kater');
await ev(() => ALM.UI.select(null)); await ff(60); await shot('gd15-abbau');
check(await ff(400, '!ALM.Sim.gaudi.fest()'), 'nach dem Abbau ist der Platz frei');
check(await ev(() => ALM.Sim.gaudi.leut().length === 0 && !document.querySelector('#hud .err')), 'die Talleute sind fort');
// Almanach
const alm = await ev(() => { const h = ALM.Almanach.render('gaudi', ALM.Sim.S); return { len: h.length, bad: /undefined|NaN/.test(h) }; });
check(alm.len > 2000 && !alm.bad, `Almanach-Seite „Musik, Feste und Schnaps“ (${alm.len} Zeichen)`);
await ev(() => ALM.Almanach.open('gaudi')); await page.waitForTimeout(500); await shot('gd16-almanach'); await ev(() => ALM.UI.closeModal());
// Fest vor dem Gasthaus (ohne Tanzboden) und Abendmusik
await ev(p => { ALM.Sim.demolish(p.tb); const S = ALM.Sim.S; S.clock = 18.6; Object.assign(S.res, { kaese: 20, bergkaese: 10, sirup: 12, schnaps: 6, bretter: 60 }); ALM.Sim.gaudi.start('tanz', { tafel: 1, musi: 2, gaeste: 6 }); ALM.Gfx.Cam.set({ x: p.ix, z: p.iz + 10, dist: 30, az: 0.4 }, true); }, pos);
await ff(40); await shot('gd17-gasthausfest');
// Gewitter: das Fest fällt ins Wasser
await ev(() => ALM.Sim.setWeather('storm', 60)); await ff(4);
check(await ev(() => (ALM.Sim.gaudi.stats().last || {}).note === 'verregnet'), 'Gewitter beendet das Fest im Freien');
await ev(() => ALM.Sim.setWeather('clear', 1e6));
// Winter: Stubenmusi
await ev(() => { ALM.Sim.jahr.setSeason('winter'); const S = ALM.Sim.S; S.clock = 18; ALM.Sim.gaudi.start('tanz', { tafel: 1 }); }); await ff(30);
check(await ev(() => ALM.Sim.gaudi.venue().k === 'stube' && ALM.Sim.gaudi.band().length > 0), 'Stubenmusi im Winter: es wird drinnen aufgespielt'); await page.waitForTimeout(1200); await shot('gd18-stubenmusi');
// Schmale Bildschirme (Handy quer und hoch): Das Planungsfenster am Tanzboden bleibt ganz im Bild und bis zum letzten Knopf bedienbar
for (const [w, h] of [[844, 390], [390, 844]]) {
  await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500);
  const r = await ev(async () => {
    const S = ALM.Sim.S; ALM.Sim.gaudi.finish(); ALM.Sim.jahr.setSeason('sommer'); S.clock = 10;
    let tb = S.buildings.find(b => b.type === 'tanzboden');
    for (let r = 0; r < 60 && !tb; r += 2) for (let a = 0; a < 6.28 && !tb; a += 0.3) { const x = Math.round(-14 + Math.cos(a) * r), z = Math.round(16 + Math.sin(a) * r); if (ALM.Sim.canPlace('tanzboden', x, z, 0).ok) tb = ALM.Sim.place('tanzboden', x, z, 0, { free: true, instant: true }); }
    ALM.UI.select({ kind: 'building', ref: tb }); await new Promise(f => setTimeout(f, 500)); ALM.Game.setSpeed(0); await new Promise(f => setTimeout(f, 300));
    const p = document.querySelector('#info'), bad = []; let n = 0;
    for (const e of [...p.querySelectorAll('button:not(.close):not(.rt-tab), .row')]) {
      ALM.UI.seiten.zeige(e);   // Reiter wechseln, Klappabschnitt öffnen – wie ein Spieler mit einem Klick
      e.scrollIntoView({ block: 'center' }); await new Promise(f => setTimeout(f, 15));
      const b = e.getBoundingClientRect(), pr = p.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); n++;
      if (b.left < pr.left - 1 || b.right > pr.right + 1 || b.right > innerWidth + 1 || b.top < pr.top - 1 || b.bottom > pr.bottom + 1 || !(t && (t === e || e.contains(t)))) bad.push((e.dataset.act || e.className) + ':' + e.textContent.trim().slice(0, 24));
    }
    const pr = p.getBoundingClientRect(); p.scrollTop = 0; ALM.Game.setSpeed(1);
    return { n, bad, rect: [pr.left, pr.top, pr.right, pr.bottom].map(Math.round), w: innerWidth, h: innerHeight, plan: !!p.querySelector('[data-act="gdPlan"]') };
  });
  check(r.plan && !r.bad.length && r.rect[0] >= 0 && r.rect[2] <= r.w && r.rect[3] <= r.h, `Tanzboden-Fenster bei ${w}×${h}: ${r.n} Zeilen/Knöpfe erreichbar${r.bad.length ? ' – nicht erreichbar: ' + r.bad.join(' | ') : ''}`);
  await shot(`gd19-fenster-${w}`);
}
console.log(errors ? `FEHLER: ${errors} Fehler` : 'keine Fehler');
await browser.close();
process.exit(errors ? 1 : 0);
