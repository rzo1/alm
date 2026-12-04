// Sichtprüfung des Moduls „krise“ im Browser: node tools/probe-krise.mjs <outdir> [qualität]
// Endlosspiel mit „Unsichere Zeiten“: Startdialog (Option), Vorratsspeicher (Modell, Vorschaubild, Infofenster), Leiste und Fenster „Lage“,
// Requirierungstrupp mit Entscheidungsfenster, Flüchtlinge, Bettler, harter Winter (Schneelast), Almanach-Seite – in vier Bildschirmgrößen
// wird gemessen, dass Leiste, Fenster und Knöpfe im Bild bleiben. Achtet auf Konsolenfehler; endet mit Fehlercode 1 bei Problemen.
import { chromium } from 'playwright-core';
import { blaettern } from './blaettern.mjs';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const [out, q = 'low'] = process.argv.slice(2);
if (!out) { console.log('Aufruf: node tools/probe-krise.mjs <outdir> [low|medium|high]'); process.exit(1); }
mkdirSync(out, { recursive: true });
const SIZES = {
  desktop: { viewport: { width: 1440, height: 810 } },
  notebook: { viewport: { width: 1280, height: 720 } },
  quer: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  hoch: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
};
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let problems = 0;
for (const size of Object.keys(SIZES)) {
  const cfg = SIZES[size], touch = !!cfg.hasTouch, W = cfg.viewport.width, H = cfg.viewport.height, big = size === 'desktop';
  const ctx = await browser.newContext(cfg), page = await ctx.newPage(); page.setDefaultTimeout(8000); blaettern(page);
  const problem = t => { problems++; console.log(`PROBLEM [${size}] ${t}`); };
  page.on('console', m => { if (m.type() === 'error') problem('Konsole: ' + m.text().slice(0, 300)); });
  page.on('pageerror', e => problem('Seitenfehler: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = ms => page.waitForTimeout(ms);
  const shot = async n => { await page.screenshot({ path: `${out}/${size}-${n}.png` }); };
  const press = sel => touch ? page.tap(sel) : page.click(sel);
  // liegt das Element ganz im Bild (bzw. sein Fenster), sind seine Knöpfe erreichbar?
  const inView = async (label, sel) => {
    const r = await ev(sel => { const e = document.querySelector(sel); if (!e || !e.offsetParent) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); }, sel);
    if (!r) return problem(`${label}: ${sel} ist nicht sichtbar`);
    if (r[0] < -1 || r[1] < -1 || r[2] > W + 1 || r[3] > H + 1) problem(`${label}: ${sel} ragt aus dem Bild ${r}`);
    return r;
  };
  const buttons = async label => {
    const bad = await ev(async () => {
      const box = document.querySelector('#modal-box'), out = [];
      for (const e of [...box.querySelectorAll('button:not(.rt-tab)')]) { ALM.UI.seiten.zeige(e);   /* Fenster mit Reitern: jeder Knopf auf seiner Seite */ e.scrollIntoView({ block: 'center' }); await new Promise(f => setTimeout(f, 15)); const b = e.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); if (!(t && (t === e || e.contains(t))) || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 || b.left < -1) out.push((e.textContent || '').trim().slice(0, 30)); }
      const rt = box.querySelector('.rt-tab'); if (rt) rt.click(); box.scrollTop = 0; return out;
    });
    if (bad.length) problem(`${label}: Knöpfe nicht erreichbar: ${bad.join(' | ')}`);
    if (touch) { const small = await ev(() => [...document.querySelectorAll('#modal-box button:not(.close)')].filter(e => { ALM.UI.seiten.zeige(e); return e.getBoundingClientRect().height < 36; }).map(e => e.textContent.trim().slice(0, 20))); if (small.length) problem(`${label}: Touch-Ziele zu klein: ${small.join(' | ')}`); }
  };

  await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
  await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
  await wait(600);
  // Startdialog: die Option gibt es, auf „Friedlich“ verschwindet sie
  await ev(() => ALM.UI.openEndless(false, o => { window.__opt = o; }));
  await wait(200);
  if (!(await page.locator('[data-k="1"]').count())) problem('Startdialog: Option „Unsichere Zeiten“ fehlt');
  await press('[data-k="1"]'); await wait(150); await inView('Startdialog', '#modal-box'); await buttons('Startdialog'); await shot('0-startdialog');
  await press('[data-d="friedlich"]'); await wait(150);
  if (await page.locator('[data-k="1"]').count()) problem('Startdialog: auf „Friedlich“ darf die Option nicht angeboten werden');
  await press('[data-d="normal"]'); await wait(100); await press('[data-x="go"]'); await wait(100);
  const opt = await ev(() => window.__opt);
  if (!opt || opt.krise !== true) problem('Startdialog: krise wird nicht durchgereicht: ' + JSON.stringify(opt));
  await ev(() => ALM.Game.startMission('endlos', { season: 'herbst', diff: 'normal', map: 'klein', krise: true }));
  await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless', null, { timeout: 15000 });
  await wait(900);
  const setup = await ev(() => {
    const { Sim, UI } = ALM, S = Sim.S;
    Sim.events.random(false); S.kampf.next = 1e9; S.weather.t = 1e9; S.nextMarket = 999;
    Object.assign(S.res, { bretter: 150, taler: 150, proviant: 300, bergkaese: 24, wildbret: 6, heu: 50 });
    for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['weide', 30, -24, 0], ['stall', 28, -8, 0], ['holzfaeller', -42, -4, 1], ['speicher', -24, 4, 0]]) if (!Sim.place(t, x, z, r, { free: true, instant: true })) return 'Platz fehlt: ' + t;
    const st = Sim.builtOf('stall')[0]; for (let i = 0; i < 5; i++) Sim.buyCow(st.id);
    for (let i = 0; i < 2400; i++) { Sim.update(1 / 30); if (S.clock > 15) S.clock = 9; S.seasonDay = 0; }
    UI.setBuildList(S.unlocked);
    Sim.krise.einlagern('bergkaese', 10); Sim.krise.einlagern('proviant', 30); Sim.krise.reserve('proviant', 40);
    const sp = Sim.builtOf('speicher')[0]; Sim.setStaff(sp.id, 1);
    ALM.Gfx.Cam.set({ x: sp.x, z: sp.z + 2, dist: 26, az: 0.6 }, true); UI.select({ kind: 'building', ref: sp });
    return { aktiv: Sim.krise.active(), an: Sim.krise.an(), jahr: Sim.krise.jahr().name, leute: S.agents.length, speicher: Sim.krise.speicher() };
  });
  console.log(`[${size}] Aufbau:`, JSON.stringify(setup));
  await wait(1200); await shot('1-speicher');
  if (!(await page.locator('#info [data-act="krIn_proviant"]').count())) problem('Speicher: Knöpfe zum Einlagern fehlen im Infofenster');
  await inView('Leiste', '#krise-hud');
  if (big) { await ev(() => ALM.UI.select(null)); if (!(await page.locator('[data-build="speicher"]').count())) await page.click('.bb-tab[data-cat="nahrung"]'); await page.locator('[data-build="speicher"]').screenshot({ path: `${out}/${size}-1b-vorschaubild.png` }); }
  // Fenster „Lage“
  await ev(() => { ALM.UI.select(null); ALM.Sim.krise.setJahr('hart'); ALM.Sim.jahr.setSeason('herbst', 1); ALM.Sim.S.krise.nb.schwaig.not = 0.6; ALM.Sim.krise.not('schwaig', 0.6); });
  await press('#krise-hud [data-kr="lage"]'); await wait(300);
  await inView('Lage', '#modal-box'); await buttons('Lage'); await shot('2-lage');
  const lage = await ev(() => document.querySelector('#modal-box').textContent.replace(/\s+/g, ' '));   // textContent: auch die Seiten hinter den anderen Reitern
  for (const w of ['Das Jahr', 'Schwalben', 'Winterbericht', 'Nachbarn', 'Moarhof', 'Alarmplan']) if (!lage.toLowerCase().includes(w.toLowerCase())) problem(`Lage: „${w}“ fehlt`);
  // Anliegen an den Nachbarn
  await press('[data-l="nb:hilfe:schwaig"]'); await wait(250); await inView('Hilfe', '#modal-box'); await buttons('Hilfe'); await shot('3-hilfe');
  await press('.kr-ant'); await wait(200);
  console.log(`[${size}] Bote:`, await ev(() => { const a = ALM.Sim.S.agents.find(a => a.duty && a.duty.k === 'bote'); return a ? a.name + ' – ' + a.duty.anl : 'keiner'; }));
  // Requirierung
  await ev(() => { ALM.UI.closeModal(); ALM.Sim.krise.fordere(); const f = ALM.Sim.S.krise.zug[0]; for (let i = 0; i < 30 * 28; i++) ALM.Sim.update(1 / 30); ALM.Gfx.Cam.set({ x: f.x, z: f.z, dist: 20, az: 0.3 }, true); });
  await wait(900); await shot('4-trupp-marsch');
  await ev(() => { for (let i = 0; i < 30 * 200 && ALM.Sim.S.krise.ford.st !== 'da'; i++) ALM.Sim.update(1 / 30); const f = ALM.Sim.S.krise.zug[0]; ALM.Gfx.Cam.set({ x: f.x, z: f.z, dist: 18, az: 0.5 }, true); });
  await wait(700);
  if (await ev(() => ALM.UI.modal) !== 'entscheid') problem('Requirierung: Entscheidungsfenster öffnet sich nicht von selbst');
  await inView('Requirierung', '#modal-box'); await buttons('Requirierung'); await shot('5-requirierung');
  await press('#modal-box .close'); await wait(400); await shot('6-trupp-wartet');
  if (!(await page.locator('#krise-hud [data-kr="forderung"]').count())) problem('Leiste: offene Forderung fehlt');
  await inView('Leiste mit Forderung', '#krise-hud');
  await press('#krise-hud [data-kr="forderung"]'); await wait(250);
  await ev(() => [...document.querySelectorAll('.kr-ant')].find(b => /Liefern/.test(b.textContent)).click()); await wait(300);
  console.log(`[${size}] geliefert:`, await ev(() => JSON.stringify({ schutz: ALM.Sim.krise.schutz(), rel: ALM.Sim.krise.obrigkeit().rel })));
  // Flüchtlinge und Bettler
  await ev(() => { const K = ALM.Sim.krise, S = ALM.Sim.S; for (let i = 0; i < 30 * 120; i++) ALM.Sim.update(1 / 30); K.not('moar'); for (let i = 0; i < 30 * 400 && !(K.fluechtlinge() && K.fluechtlinge().st === 'da'); i++) ALM.Sim.update(1 / 30); const f = S.krise.zug.find(q => q.g === 'flucht'); if (f) ALM.Gfx.Cam.set({ x: f.x, z: f.z, dist: 16, az: 0.4 }, true); });
  await wait(700);
  if (await ev(() => ALM.UI.modal) === 'entscheid') { await inView('Flüchtlinge', '#modal-box'); await buttons('Flüchtlinge'); await shot('7-fluechtlinge'); await press('.kr-ant'); await wait(300); } else problem('Flüchtlinge: Entscheidungsfenster fehlt');
  await ev(() => { ALM.Sim.krise.bettler(3, { sofort: true }); for (let i = 0; i < 60; i++) ALM.Sim.update(1 / 30); });
  await wait(500);
  if (await ev(() => ALM.UI.modal) === 'entscheid') { await inView('Bettler', '#modal-box'); await buttons('Bettler'); await shot('8-bettler'); await ev(() => [...document.querySelectorAll('.kr-ant')].find(b => /arbeiten/.test(b.textContent)).click()); await wait(900); await shot('8b-bettler-arbeiten'); } else problem('Bettler: Entscheidungsfenster fehlt');
  // harter Winter: Schneelast am Gebäude
  await ev(() => { const { Sim, UI } = ALM, S = Sim.S; UI.closeModal(); Sim.jahr.setSeason('winter'); S.res.proviant = 900; S.res.bretter = 500; for (let i = 0; i < 30 * 700; i++) Sim.update(1 / 30); const b = Sim.builtOf('stall')[0]; UI.select({ kind: 'building', ref: b }); ALM.Gfx.Cam.set({ x: b.x, z: b.z, dist: 34, az: 0.5 }, true); });
  await wait(900); await shot('9-schneelast');
  if (!(await page.locator('#info [data-act="krDach"]').count())) problem('Schneelast: Knopf „Dach abschaufeln“ fehlt');
  await ev(() => { ALM.UI.select(null); ALM.UI.lage(); }); await wait(250); await inView('Lage im Winter', '#modal-box'); await buttons('Lage im Winter'); await shot('10-lage-winter');
  await ev(() => { ALM.UI.closeModal(); ALM.Almanach.open('notzeiten'); }); await wait(300); await shot('11-almanach');
  const alm = await ev(() => document.querySelector('#modal-box').innerText);
  if (!/Jahrgänge/.test(alm) || !/Dienstkarabiner/.test(alm)) problem('Almanach: Seite „Notzeiten“ unvollständig');
  // Widerstand: Soldaten als Feinde
  if (big) {
    await ev(() => { const { Sim } = ALM; ALM.UI.closeModal(); Sim.jahr.setSeason('sommer'); Sim.S.clock = 10; Sim.krise.fordere({ sofort: true }); Sim.krise.widersetzen(); ALM.UI.closeModal(); for (let i = 0; i < 90; i++) Sim.update(1 / 30); const f = Sim.S.foes[0]; if (f) ALM.Gfx.Cam.set({ x: f.x, z: f.z, dist: 18, az: 0.5 }, true); });
    await wait(900); await shot('12-widerstand');
    console.log(`[${size}] Ende:`, await ev(() => { const e = ALM.Sim.krise.ende(); return e.titel + ' – ' + e.grund.join(' '); }));
  }
  await ctx.close();
}
await browser.close();
console.log(problems ? `${problems} Problem(e)` : 'Krise: keine Probleme in vier Bildschirmgrößen');
process.exit(problems ? 1 : 0);
