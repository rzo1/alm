// Sichtprüfung „Schmuggel“ im Browser: node tools/probe-schmuggel.mjs <ausgabeordner> [qualität]
// Endlosspiel im Grenzgebiet: Grenzsteine und Posten, Kraxenkammer, Schwärzerbuch (alle Reiter, echte Klicks), Kundschafter, Gang bei
// Nacht mit Kraxen, Streife mit Laterne, Auswahl eines Zöllners und Angriffsbefehl, Razzia, Soldaten, Speichern/Laden – am Desktop und
// per Touch. Zuerst ein Spiel OHNE Schmuggel: dort darf nichts davon zu sehen sein. Jeder Konsolenfehler und jede nicht erfüllte
// Erwartung ist ein Fehlschlag (Exit-Code 1).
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
  const shot = async (n, wait = 1000) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${touch ? 'touch-' : ''}${n}.png` }); console.log('shot', (touch ? 'touch-' : '') + n); };
  const cam = o => ev(o => ALM.Gfx.Cam.set(Object.assign({ tilt: 0 }, o), true), o);
  const run = sec => ev(sec => { for (let i = 0; i < sec * 30; i++) ALM.Sim.update(1 / 30); }, sec);
  const tap = async sel => { const e = page.locator(sel).first(); if (touch) await e.tap(); else await e.click(); await page.waitForTimeout(150); };
  return { page, ev, shot, cam, run, tap, close: () => ctx.close() };
}

for (const touch of [false, true]) {
  console.log(touch ? '== Touch (844 × 390) ==' : '== Desktop ==');
  const { page, ev, shot, cam, run, tap, close } = await open(touch);

  // ---- ohne Schmuggel: nichts davon zu sehen ----
  if (!touch) {
    await ev(() => ALM.Game.startMission('endlos', { season: 'sommer' }));
    await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless'); await page.waitForTimeout(900);
    const off = await ev(() => { ALM.UI.togglePop('vorrat'); const v = document.getElementById('vorrat').innerHTML; ALM.UI.togglePop('');
      return { vorrat: /Bohnenkaffee|Saccharin|Schmuggelware/.test(v), bau: !!document.querySelector('[data-build="kraxenkammer"]'), szene: !!ALM.Gfx.scene.getObjectByName('schmuggel'), zoll: ALM.Sim.S.zoll.length,
        alm: ALM.Almanach.pages().some(p => p.id === 'schwaerzen'), hud: !document.getElementById('schwarz-hud') || document.getElementById('schwarz-hud').classList.contains('hidden'), buch: SchmuggelView.open() }; });
    expect(!off.vorrat && !off.bau && !off.szene && !off.zoll && !off.alm && off.hud && off.buch === false, 'ohne Einschalten: keine Waren im Vorrat, kein Gebäude in der Bauleiste, keine Grenze, kein Almanach-Eintrag, kein Schwärzerbuch');
    await ev(() => ALM.Game.startMenu()); await page.waitForFunction(() => ALM.Game.state === 'menu'); await page.waitForTimeout(700);
    // Startdialog des Endlosspiels: Schalter „Grenzgebiet“
    await tap('[data-m="endless"]'); await tap('[data-g="1"]'); await shot('00-startdialog', 300);
    expect(await ev(() => /Schwärzerpfade/.test(document.getElementById('modal-box').textContent)), 'Startdialog: Grenzgebiet lässt sich einschalten');
    await tap('[data-x="go"]');
  } else await ev(() => ALM.Game.startMission('endlos', { season: 'sommer', schmuggel: true }));
  await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless' && ALM.Sim.schmuggel.active()); await page.waitForTimeout(900);

  // ---- Alm im Grenzgebiet ----
  await ev(() => {
    const { Sim } = ALM, S = Sim.S, M = Sim.schmuggel; S.clock = 10; S.frozenClock = true; Sim.setWeather('clear', 9999); Object.assign(S.res, { bretter: 200, proviant: 900, taler: 500, gewehr: 4, munition: 80, bergkaese: 6 });
    for (const [t, x, z, r] of [['wohnhuette', 9, -19, 0], ['wohnhuette', -22, -22, 0], ['kraxenkammer', -22, 4, 0], ['versteck_kreuz', -30, -12, 0], ['waffenkammer', 14, 14, 0]]) Sim.place(t, x, z, r, { free: true, instant: true });
    for (let i = 0; i < 4; i++) { const h = Sim.housing().free[0]; if (!h) break; const d = Sim.doorOf(h); Sim.X.addAgent({ name: 'Knecht ' + (i + 1), look: 'knecht', x: d[0], z: d[1], home: h.id }); }
    for (let i = 0; i < 60; i++) Sim.update(1 / 30);
  });
  const B = await ev(() => ALM.Sim.schmuggel.border());
  expect(await ev(() => !!ALM.Gfx.scene.getObjectByName('schmuggel')), 'Grenzsteine und Posten stehen in der Szene');
  expect(await ev(() => !!document.querySelector('[data-build="kraxenkammer"]') || !!document.querySelector('.bb-tab')), 'die Kraxenkammer steht in der Bauleiste');
  await cam({ x: B.post.x, z: B.post.z - 6, dist: 34, az: 0.5 }); await shot('01-grenzposten');
  await cam({ x: -22, z: 2, dist: 30, az: 0.3 }); await shot('02-kammer-und-kreuz');

  // ---- Schwärzerbuch über die Kammer ----
  await ev(() => ALM.UI.select({ kind: 'building', ref: ALM.Sim.builtOf('kraxenkammer')[0] })); await page.waitForTimeout(400);
  await tap('[data-act="swBuch"]');
  expect(await ev(() => ALM.UI.modal === 'schwarz' && /Unbekannter Steig/.test(document.getElementById('modal-box').textContent)), 'Schwärzerbuch offen, Steige sind noch unbekannt');
  await shot('03-buch-unbekannt', 300);
  await tap('[data-s="scout:w"]');
  expect(await ev(() => ALM.Sim.S.agents.some(a => a.duty && a.duty.k === 'schwarz' && a.duty.role === 'kund')), 'Klick schickt einen Kundschafter');
  await ev(() => SchmuggelView.close());
  await run(120);
  expect(await ev(() => ALM.Sim.schmuggel.paths().find(p => p.id === 'w').known), 'der Steig ist ausgekundschaftet');
  await ev(() => { ALM.Sim.schmuggel.reveal('alle'); const a = ALM.Sim.schmuggel.watch(); });
  await run(320);
  expect(await ev(() => ALM.Sim.schmuggel.patrols().known), 'der Ausguck kennt die Runden');
  const P = await ev(() => ALM.Sim.schmuggel.paths());
  await cam({ x: P[0].x * 0.75, z: P[0].z * 0.75, dist: 70, az: 0.2 }); await shot('04-steig-und-runden');

  // ---- Gang planen (echte Klicks) ----
  await ev(() => { ALM.Sim.S.clock = 23; SchmuggelView.open('gaenge'); }); await page.waitForTimeout(300);
  for (let i = 0; i < 6; i++) await tap('[data-s="w_kaffee:1"]');
  await tap('[data-s="n:1"]'); for (let i = 0; i < 6; i++) await tap('[data-s="w_saccharin:1"]');
  await shot('05-buch-gang', 300);
  const box = await ev(() => { const b = document.getElementById('modal-box').getBoundingClientRect(); return { w: b.width, h: b.height, ok: b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1 }; });
  expect(box.ok, `das Buch passt auf den Bildschirm (${Math.round(box.w)} × ${Math.round(box.h)})`);
  await tap('[data-s="los"]');
  expect(await ev(() => ALM.Sim.schmuggel.runs().length === 1 && ALM.Sim.schmuggel.runs()[0].m.length === 2), '„Jetzt losschicken“ startet den Gang mit zwei Trägern');
  for (const t of ['ware', 'verstecke', 'verdacht', 'bande']) { await tap(`[data-s="tab:${t}"]`); expect(await ev(t => SchmuggelView.tab === t && document.querySelector('.sw-body').children.length > 1, t), 'Reiter ' + t); await shot('06-buch-' + t, 250); }
  await ev(() => SchmuggelView.close());
  // für diesen Schritt bleibt die Zollwache im Posten und der Berg friedlich (die Begegnung wird weiter unten gezielt gestellt)
  await ev(() => { const S = ALM.Sim.S; S.frozenClock = false; S.clock = 23; S.zoll.length = 0; for (const d of S.schmuggel.dienste) d.last = S.day + 1; ALM.BALANCE.schmuggel.berg.basis = 0; });
  await run(22);
  const tr = await ev(() => { const r = ALM.Sim.schmuggel.runs()[0], a = r && ALM.Sim.getA(r.m[0].a); return a ? { x: a.x, z: a.z, carry: a.carry, st: r.st } : null; });
  expect(tr && tr.carry === 'kraxe', 'die Träger sind mit Kraxe unterwegs (' + (tr && tr.st) + ')');
  if (tr) { await cam({ x: tr.x, z: tr.z, dist: 24, az: 0.4 }); await shot('07-traeger-nachts'); }
  expect(await ev(() => !document.getElementById('schwarz-hud').classList.contains('hidden')), 'die Meldeleiste zeigt den laufenden Gang');
  await ev(() => { const S = ALM.Sim.S; for (let i = 0; i < 30 * 400 && ALM.Sim.schmuggel.runs().length; i++) ALM.Sim.update(1 / 30); });
  expect(await ev(() => ALM.Sim.S.res.kaffee === 6 && ALM.Sim.S.res.saccharin === 6), 'die Ware ist daheim');
  expect(await ev(() => { ALM.UI.togglePop('vorrat'); const v = document.getElementById('vorrat').innerHTML; ALM.UI.togglePop(''); return /Schmuggelware/.test(v) && /Bohnenkaffee/.test(v); }), 'das Vorratsfenster führt die Gruppe „Schmuggelware“');

  // ---- Hehler, Verstecke ----
  await ev(() => { ALM.Sim.schmuggel.fenceCome(600); SchmuggelView.open('ware'); }); await page.waitForTimeout(300);
  const t0 = await ev(() => ALM.Sim.S.res.taler); await tap('[data-s="sell:kaffee:5"]');
  expect(await ev(t0 => ALM.Sim.S.res.taler > t0 && ALM.Sim.S.res.kaffee === 1, t0), 'Verkauf an den Hehler per Klick');
  await tap('[data-s="tab:verstecke"]'); const kid = await ev(() => ALM.Sim.schmuggel.stashes()[0].id);
  await tap(`[data-s="hide:${kid}:saccharin"]`);
  expect(await ev(id => ALM.Sim.schmuggel.stash(id).ware.saccharin === 5, kid), 'Ware ins Almkreuz gesteckt');
  await ev(() => SchmuggelView.close());
  const f = await ev(() => ALM.Sim.schmuggel.fence()); await cam({ x: f.x, z: f.z, dist: 22, az: 0.3 }); await shot('08-hehler');

  // ---- Streife, Auswahl, Angriffsbefehl ----
  await ev(() => { const { Sim } = ALM, S = Sim.S, M = Sim.schmuggel; S.clock = 22.2; M.addSuspicion(30); M.trigger('streife'); S.zoll.forEach((z, i) => { z.x = 6 + i * 1.5; z.z = 36 + i; z.st = 'schau'; z.t = 999; z.hd0 = z.hd = Math.PI; }); });
  await cam({ x: 6, z: 34, dist: 20, az: 0.4 }); await shot('09-streife-mit-laterne');
  await ev(() => { ALM.Sim.S.clock = 11; ALM.Sim.S.frozenClock = true; ALM.UI.select({ kind: 'zoll', ref: ALM.Sim.S.zoll[0] }); }); await page.waitForTimeout(400);
  expect(await ev(() => /Zöllner/.test(document.getElementById('info').textContent) && !document.querySelector('[data-act="swAttack"]')), 'Zöllner anwählbar; ohne Wehrleute kein Angriffsknopf');
  await ev(() => { const { Sim } = ALM, S = Sim.S; const l = S.agents.filter(a => a.base === 'knecht').slice(0, 3); l.forEach((a, i) => { Sim.kampf.muster(a.id); a.x = 2 + i * 1.6; a.z = 14; a.duty.x = a.x; a.duty.z = a.z; }); ALM.UI.select({ kind: 'zoll', ref: S.zoll[0] }); });
  await page.waitForTimeout(400); await shot('10-zoellner-auswahl', 300);
  const zid = await ev(() => ALM.Sim.S.zoll[0].id);
  await tap('[data-act="swAttack"]');
  expect(await ev(id => !ALM.Sim.S.zoll.some(z => z.id === id) && ALM.Sim.S.foes.some(f => f.kind === 'zoellner'), zid), 'Angriffsbefehl: Die Streife ist jetzt Gegner im Kampfmodul');
  await run(6); await cam({ x: 5, z: 26, dist: 34, az: 0.4 }); await shot('11-gefecht');
  expect(await ev(() => ALM.Sim.schmuggel.military().st === 'frist' && !document.getElementById('schwarz-hud').classList.contains('hidden')), 'Warnung: Das Militär rückt aus (Meldeleiste)');
  // Speichern/Laden mitten im Gefecht
  const n = await ev(() => ALM.Sim.S.foes.length);
  await ev(() => ALM.Sim.load(ALM.Sim.serialize())); await page.waitForTimeout(700);
  expect(await ev(n => ALM.Sim.S.foes.length === n && ALM.Sim.schmuggel.active() && !!ALM.Gfx.scene.getObjectByName('schmuggel'), n), 'nach dem Laden mitten im Gefecht ist alles wieder da');
  await ev(() => { const { Sim } = ALM, S = Sim.S; for (const f of S.foes) f.gone = true; for (let i = 0; i < 60; i++) Sim.update(1 / 30); Sim.kampf.dismiss('all'); });

  // ---- Soldaten, Razzia ----
  await ev(() => { const { Sim } = ALM; Sim.schmuggel.trigger('militaer'); for (let i = 0; i < 30 * 45; i++) Sim.update(1 / 30); });
  const so = await ev(() => { const f = ALM.Sim.S.foes.find(q => q.kind === 'soldat'); return f ? [f.x, f.z] : null; });
  expect(!!so, 'Soldaten sind auf der Alm');
  if (so) { await cam({ x: so[0], z: so[1], dist: 26, az: 0.4 }); await shot('12-soldaten'); }
  await ev(() => { const { Sim } = ALM, S = Sim.S; for (let i = 0; i < 30 * 900 && S.foes.length; i++) Sim.update(1 / 30); });
  expect(await ev(() => !ALM.Sim.S.foes.length), 'die Soldaten rücken wieder ab');
  await ev(() => { const { Sim } = ALM; Sim.S.res.tabak = 4; Sim.schmuggel.raid({ warn: 0 }); for (let i = 0; i < 30 * 50; i++) Sim.update(1 / 30); });
  const rz = await ev(() => { const z = ALM.Sim.S.zoll[0]; return z ? [z.x, z.z] : null; });
  if (rz) { await cam({ x: rz[0], z: rz[1], dist: 26, az: 0.4 }); await shot('13-razzia'); } else fail('Razzia: keine Zöllner unterwegs');
  await ev(() => { ALM.UI.select({ kind: 'posten', ref: ALM.Sim.schmuggel.border().post }); }); await page.waitForTimeout(300);
  expect(await ev(() => /Grenzposten/.test(document.getElementById('info').textContent)), 'der Grenzposten ist anwählbar');
  await ev(() => ALM.UI.select(null));
  // Almanach
  expect(await ev(() => { const p = ALM.Almanach.pages().find(p => p.id === 'schwaerzen'); return !!p && /Blutzoll/.test(ALM.Almanach.render('schwaerzen', ALM.Sim.S)); }), 'Almanach-Seite „Schwärzen“');
  await ev(() => ALM.Almanach.open('schwaerzen')); await shot('14-almanach', 400); await ev(() => ALM.UI.closeModal());
  await ev(() => { ALM.UI.togglePop('vorrat'); }); await shot('15-vorrat', 300); await ev(() => ALM.UI.togglePop(''));
  await close();
}
await browser.close();
console.log(errors ? `\n${errors} Fehler` : '\nSchmuggel-Sichtprüfung ohne Befund');
process.exit(errors ? 1 : 0);
