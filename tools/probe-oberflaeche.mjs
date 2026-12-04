// Prüft die Oberfläche in vier Bildschirmgrößen: node tools/probe-oberflaeche.mjs <ausgabeordner> [desktop|notebook|quer|hoch] [low|high]
// Je Größe: Tutorial (flache Bauleiste), Endlosspiel (Kategorien, Vorrat, Meldungen, Almanach, Infofenster, Leisten der Module).
// Gemessen wird, was sich messen lässt (nichts ragt aus dem Bild, nichts überlappt, Knöpfe im Infofenster sind erreichbar,
// Touch-Ziele groß genug); jede Abweichung erscheint als „PROBLEM“. Die Bilder im Ausgabeordner sind zum Ansehen da.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const [out, only, q = 'low'] = process.argv.slice(2);
if (!out) { console.error('Aufruf: node tools/probe-oberflaeche.mjs <ausgabeordner> [desktop|notebook|quer|hoch] [low|high]'); process.exit(2); }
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
  if (only && only !== 'alle' && only !== size) continue;
  const cfg = SIZES[size], touch = !!cfg.hasTouch, W = cfg.viewport.width, H = cfg.viewport.height;
  const ctx = await browser.newContext(cfg), page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const problem = t => { problems++; console.log(`PROBLEM [${size}] ${t}`); };
  page.on('console', m => { if (m.type() === 'error') problem('Konsole: ' + m.text().slice(0, 300)); });
  page.on('pageerror', e => problem('Seitenfehler: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = ms => page.waitForTimeout(ms);
  const shot = async n => { await page.screenshot({ path: `${out}/${size}-${n}.png` }); };
  const press = sel => touch ? page.tap(sel) : page.click(sel);
  const check = (ok, text) => { if (!ok) problem(text); };

  // Rechtecke aller sichtbaren Teile der Oberfläche; meldet, was aus dem Bild ragt oder sich überlappt
  const layout = async (label, ids) => {
    const r = await ev(ids => { const o = {}; for (const id of ids) { const e = document.querySelector(id); if (e && e.offsetParent) { const b = e.getBoundingClientRect(); let r = [b.left, b.top, b.right, b.bottom];
        for (let p = e.parentElement; p && p.id !== 'ui'; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { const q = p.getBoundingClientRect(); r = [Math.max(r[0], q.left), Math.max(r[1], q.top), Math.min(r[2], q.right), Math.min(r[3], q.bottom)]; } }   // sichtbarer Teil (in Scrollbereichen)
        if (r[2] - r[0] > 0 && r[3] - r[1] > 0) o[id] = r.map(v => Math.round(v)); } } return o; }, ids);
    const k = Object.keys(r);
    for (const a of k) if (r[a][0] < -1 || r[a][1] < -1 || r[a][2] > W + 1 || r[a][3] > H + 1) problem(`${label}: ${a} ragt aus dem Bild ${r[a]}`);
    for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) {
      const a = r[k[i]], b = r[k[j]], w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
      if (w > 2 && h > 2) problem(`${label}: ${k[i]} ${a} überlappt ${k[j]} ${b}`);
    }
    return r;
  };
  const HUD = ['#topbar', '#objectives', '#ev-panel', '#kampf-status', '#kampf-all', '#zombie-hud', '#info', '#buildbar', '#placebar', '#trade-btn'];
  // Obere Leiste: einzeilig geordnet, nichts abgeschnitten, Waren laufen nicht über die Uhr
  const topbar = async label => {
    const t = await ev(() => {
      const tb = document.querySelector('#topbar'), rb = document.querySelector('#resbar'), kids = [...tb.children].filter(e => e.offsetParent && e.getBoundingClientRect().width > 0 && !e.classList.contains('grow'));
      const rects = kids.map(e => { const b = e.getBoundingClientRect(); return { id: e.id || e.className, l: b.left, t: b.top, r: b.right, b: b.bottom }; }), tr = tb.getBoundingClientRect();
      return { over: tb.scrollWidth - tb.clientWidth, clip: rb.scrollWidth - rb.clientWidth, h: tr.height, rects, tr: { l: tr.left, r: tr.right, t: tr.top, b: tr.bottom }, rows: new Set(rects.map(r => Math.round((r.t + r.b) / 20))).size, chips: [...rb.children].filter(e => e.offsetParent).length };
    });
    check(t.over <= 1, `${label}: obere Leiste läuft über (${t.over}px)`);
    check(t.clip <= 1, `${label}: Warenleiste abgeschnitten (${t.clip}px)`);
    check(t.chips >= 2, `${label}: zu wenige Kernwaren sichtbar (${t.chips})`);
    check(t.rows <= (W <= 600 ? 2 : 1), `${label}: obere Leiste bricht um (${t.rows} Zeilen, ${t.h}px hoch)`);
    for (const r of t.rects) check(r.l >= t.tr.l - 1 && r.r <= t.tr.r + 1 && r.t >= t.tr.t - 1 && r.b <= t.tr.b + 1, `${label}: ${r.id} ragt aus der oberen Leiste`);
    for (let i = 0; i < t.rects.length; i++) for (let j = i + 1; j < t.rects.length; j++) { const a = t.rects[i], b = t.rects[j]; if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1) problem(`${label}: in der oberen Leiste überlappen ${a.id} und ${b.id}`); }
    return t;
  };
  // Infofenster: ganz im Bild, nicht verdeckt, bis zum letzten Knopf scrollbar und dort wirklich anklickbar
  const infoReach = async label => {
    const sp = await ev(() => { const v = ALM.Game.speed; ALM.Game.setSpeed(0); return v; }); await wait(350);   // angehalten, damit das Fenster während der Messung nicht neu aufgebaut wird
    const r = await ev(async () => {
      const p = document.querySelector('#info'); if (!p || !p.offsetParent) return { none: true };
      const hit = e => { const b = e.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!t && (t === e || e.contains(t)); };
      const res = { n: 0, bad: [], scroll: p.scrollHeight - p.clientHeight };
      // mit Reitern (langes Fenster): jede Seite einzeln; verborgene Seiten und Blätter-Einträge zählen dort, wo sie sichtbar sind
      const tabs = [...p.querySelectorAll('.rt-tab')].map(t => t.dataset.rt); res.tabs = tabs.length;
      for (const tab of tabs.length ? tabs : [null]) { if (tab) { p.querySelector(`.rt-tab[data-rt="${tab}"]`).click(); await new Promise(f => setTimeout(f, 40)); }
      for (const e of [...p.querySelectorAll('button:not(.close):not(.rt-tab), a[data-act], .hint, .row')]) {
        if (!e.offsetParent || e.closest('details:not([open])') && !e.closest('summary')) continue;   // zugeklappt: einen Klick entfernt
        e.scrollIntoView({ block: 'center' }); await new Promise(f => setTimeout(f, 20));
        const b = e.getBoundingClientRect(), pr = p.getBoundingClientRect(); res.n++;
        if (b.top < pr.top - 1 || b.bottom > pr.bottom + 1 || b.bottom > innerHeight || !hit(e)) res.bad.push((e.dataset.act || e.className || e.tagName) + ':' + (e.textContent || '').trim().slice(0, 30));
      } }
      if (tabs.length) p.querySelector('.rt-tab').click();
      const c = p.querySelector('.close'); p.scrollTop = p.scrollHeight; await new Promise(f => setTimeout(f, 30)); res.closeBottom = hit(c); p.scrollTop = 0; await new Promise(f => setTimeout(f, 30)); res.closeTop = hit(c);
      const b = p.getBoundingClientRect(); res.rect = [b.left, b.top, b.right, b.bottom].map(Math.round); res.h = innerHeight;
      return res;
    });
    await ev(v => ALM.Game.setSpeed(v), sp);
    if (r.none) return problem(`${label}: Infofenster fehlt`);
    check(!r.bad.length, `${label}: im Infofenster nicht erreichbar: ${r.bad.join(' | ')}`);
    check(r.closeTop && r.closeBottom, `${label}: Schließen-Knopf des Infofensters nicht erreichbar (oben ${r.closeTop}, unten ${r.closeBottom})`);
    check(r.rect[3] <= r.h && r.rect[1] >= 0, `${label}: Infofenster ragt aus dem Bild ${r.rect}`);
    console.log(`   ${label}: ${r.n} Zeilen/Knöpfe erreichbar, Scrollweg ${r.scroll}px`);
  };
  // Touch: alle sichtbaren Knöpfe mindestens ~40 px (38 px Toleranz)
  const targets = async (label, scope) => {
    if (!touch) return;
    const bad = await ev(scope => [...document.querySelectorAll(scope + ' button')].filter(e => e.offsetParent && !e.disabled).map(e => { const b = e.getBoundingClientRect(); return { t: (e.id || e.dataset.act || e.dataset.cat || e.dataset.build || e.className || '') + ' „' + e.textContent.trim().slice(0, 18) + '“', w: Math.round(b.width), h: Math.round(b.height) }; }).filter(x => x.w && (x.w < 38 || x.h < 38)), scope);
    check(!bad.length, `${label}: Touch-Ziele zu klein: ${bad.map(b => `${b.t} ${b.w}×${b.h}`).join(', ')}`);
  };

  await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
  await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
  await wait(900);
  console.log(`== ${size} ${W}×${H}${touch ? ' (Touch)' : ''}`);

  // ---------------------------------------------------------------- Tutorial: flache Leiste, ein Gebäude
  await press('[data-m="start"]'); await wait(1500);
  await ev(() => { for (let i = 0; i < 30 && ALM.UI.dialogOpen(); i++) ALM.UI.nextDialog(); });
  await page.waitForFunction(() => ALM.Sim.S.unlocked.length > 0 || ALM.UI.dialogOpen(), null, { timeout: 20000 }).catch(() => {});
  for (let k = 0; k < 40; k++) { if (await ev(() => ALM.Sim.S.unlocked.length > 0 && !ALM.UI.dialogOpen())) break; await ev(() => { const S = ALM.Sim.S; S.flags.camPan = S.flags.camZoom = S.flags.camRot = true; for (let i = 0; i < 12 && ALM.UI.dialogOpen(); i++) ALM.UI.nextDialog(); }); await wait(350); }
  await wait(700);
  const tut = await ev(() => ({ unlocked: ALM.Sim.S.unlocked.slice(), tabs: document.querySelectorAll('.bb-tab').length, btns: [...document.querySelectorAll('#buildbar [data-build]')].filter(e => e.offsetParent).map(e => e.dataset.build), hl: (document.querySelector('.hl') || { dataset: {} }).dataset.build || '', arrow: !document.querySelector('#arrow').classList.contains('hidden') }));
  console.log('   Tutorial:', JSON.stringify(tut));
  check(tut.unlocked.length >= 1 && tut.unlocked.length <= 7, 'Tutorial: unerwartete Freischaltungen ' + tut.unlocked);
  check(tut.tabs === 0, 'Tutorial: Bauleiste zeigt Reiter, obwohl nur wenige Gebäude frei sind');
  check(tut.btns.join() === tut.unlocked.join(), `Tutorial: sichtbare Bauknöpfe ${tut.btns} ≠ freigeschaltet ${tut.unlocked}`);
  check(tut.hl === tut.unlocked[0] && tut.arrow, `Tutorial: Hervorhebung zeigt nicht auf den Bauknopf (${tut.hl}, Pfeil ${tut.arrow})`);
  await topbar('Tutorial'); await layout('Tutorial', HUD); await targets('Tutorial', '#hud'); await shot('01-tutorial');
  // Bauen wie im Tutorial: ein Druck auf den Knopf, Platzierleiste erscheint
  await press(`[data-build="${tut.unlocked[0]}"]`); await wait(400);
  check(await ev(() => !!ALM.Game.placing && !!document.querySelector('#placebar').offsetParent && !document.querySelector('#buildbar').offsetParent), 'Tutorial: Platzieren startet nicht per Bauknopf');
  await layout('Tutorial/Platzieren', HUD); await targets('Tutorial/Platzieren', '#placebar'); await shot('02-platzieren');
  await press('[data-place="cancel"]'); await wait(300);
  // Bewohner auswählen: Infofenster neben Aufgaben, Rollenanzeige
  await ev(() => { const S = ALM.Sim.S; ALM.UI.select({ kind: 'agent', ref: S.agents.find(a => a.base === 'sepp') || S.agents[0] }); }); await wait(500);
  await layout('Tutorial/Bewohner', HUD); await infoReach('Tutorial/Bewohner'); await targets('Tutorial/Bewohner', '#info'); await shot('03-bewohner');
  console.log('   Rolle:', await ev(() => document.querySelector('#info .sub').textContent));
  // Gefahr und Wehr zusammen mit den Aufgaben: nichts überlappt
  await ev(() => { ALM.UI.select(null); const S = ALM.Sim.S; ALM.Sim.events.trigger('flood', { warn: 600 }); ALM.Sim.events.trigger('blockade', { reason: 0 }); S.flags.wehr = true; ALM.Sim.kampf.spawn('wolf', 3, { quiet: true }); ALM.Sim.kampf.muster('all'); });
  await wait(900);
  const dock = await ev(() => ['ev-panel', 'kampf-hud', 'zombie-hud'].map(id => { const e = document.getElementById(id); return id + ':' + (e ? e.parentNode.id + (e.offsetParent ? '' : ' (verborgen)') : 'fehlt'); }).join(', '));
  console.log('   Andocken:', dock);
  check(/ev-panel:dock-left(?! \(verborgen)/.test(dock), 'Gefahren-Fenster ist nicht im Andockbereich sichtbar: ' + dock);
  check(/kampf-hud:dock-left(?! \(verborgen)/.test(dock), 'Wehrleute-Leiste ist nicht im Andockbereich sichtbar: ' + dock);
  await layout('Tutorial/Gefahren', HUD); await targets('Tutorial/Gefahren', '#col-left'); await shot('04-gefahren-aufgaben');
  await ev(() => { const S = ALM.Sim.S; ALM.UI.select({ kind: 'agent', ref: ALM.Sim.kampf.wehr()[0] || S.agents[0] }); }); await wait(500);
  await layout('Tutorial/Gefahren+Info', HUD); await infoReach('Tutorial/Wehrmann'); await shot('05-gefahren-info');
  await ev(() => { ALM.UI.select(null); ALM.Sim.kampf.dismiss('all'); ALM.Sim.S.foes.length = 0; });

  // ---------------------------------------------------------------- Endlosspiel: alles freigeschaltet
  await ev(() => ALM.Game.startMission('endlos', { season: 'herbst' })); await wait(1500);
  await ev(() => { for (let i = 0; i < 30 && ALM.UI.dialogOpen(); i++) ALM.UI.nextDialog(); });
  await ev(() => {
    const S = ALM.Sim.S, Sim = ALM.Sim; Sim.unlockAll(); ALM.UI.setBuildList(S.unlocked);
    Object.assign(S.res, { taler: 1234, bretter: 388, proviant: 240, milch: 12, kaese: 7, bergkaese: 15, sirup: 4, ei: 9, forelle: 3, wildbret: 2, mehl: 6, gewehr: 2, munition: 14, medizin: 1, heu: 18, fell: 1, schmarrn: 2 });
    const spot = (t, cx, cz) => { for (let r = 0; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (Sim.canPlace(t, x, z, 0).ok) return [x, z]; } return null; };
    for (const [t, x, z] of [['wohnhuette', 9, -19], ['wohnhuette', -22, -22], ['holzfaeller', -30, -4], ['weide', 30, -24], ['stall', 28, -8], ['sennerei', 13, 4], ['kaesekeller', 2, -30], ['waffenkammer', -14, 14], ['wirtshaus', 4, 18]]) { const p = spot(t, x, z); if (p) Sim.place(t, p[0], p[1], 0, { free: true, instant: true }); }
    // Schweine (2e_sau.js): Saustall mit sechs Tieren und eine Räucherkammer – über die Gebäudegrenze hinweg hingestellt
    if (Sim.sau) { for (const [t, cx, cz] of [['saustall', 40, 10], ['raeucherkammer', -24, 30]]) { let ok = false; for (let r = 0; r < 60 && !ok; r += 2) for (let a = 0; a < 6.28 && !ok; a += 0.3) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (Sim.canPlace(t, x, z, 0, { ignoreAlm: true }).ok) { Sim.place(t, x, z, 0, { free: true, instant: true }); ok = true; } } }
      const sty = Sim.builtOf('saustall')[0]; if (sty) { for (let i = 0; i < 6; i++) Sim.sau.addPig(sty.id, { kg: 20 + i * 20 }); Sim.sau.setAuto(sty.id, { on: true }); } S.res.fleisch = 6; }
    for (let i = 0; i < 2400; i++) Sim.update(1 / 30);
    const st = Sim.builtOf('stall')[0]; if (st) for (let i = 0; i < 4; i++) Sim.buyCow(st.id);
    for (let i = 0; i < 1500; i++) Sim.update(1 / 30);
  });
  await wait(1200);
  const bar = await ev(() => ({ cats: [...document.querySelectorAll('.bb-tab')].map(e => e.dataset.cat), on: (document.querySelector('.bb-tab.on') || { dataset: {} }).dataset.cat, shown: [...document.querySelectorAll('#buildbar [data-build]')].filter(e => e.offsetParent).map(e => e.dataset.build), all: ALM.Sim.S.unlocked.filter(t => !ALM.BUILDINGS[t].annexOnly).length, alm: (document.querySelector('.bb-alm') || {}).textContent, h: document.querySelector('#buildbar').getBoundingClientRect().height }));
  console.log('   Bauleiste:', JSON.stringify(bar));
  check(bar.cats.length >= 4, 'Endlos: Bauleiste ohne Kategorien');
  check(/\d+ \/ \d+/.test(bar.alm || ''), 'Endlos: Zähler der Alm-Grenze fehlt (' + bar.alm + ')');
  await topbar('Endlos'); await layout('Endlos', HUD); await targets('Endlos', '#hud'); await shot('10-endlos');
  // Jede Kategorie öffnen: alle Gebäude kommen genau einmal vor
  const seen = [];
  for (const c of bar.cats) { await press(`.bb-tab[data-cat="${c}"]`).catch(async () => { await press('.bb-tab.on'); await press(`.bb-tab[data-cat="${c}"]`); }); await wait(150); seen.push(...await ev(() => [...document.querySelectorAll('#buildbar [data-build]')].filter(e => e.offsetParent).map(e => e.dataset.build)));
    const o = await ev(() => { const l = document.querySelector('.bb-list'), b = document.querySelector('#buildbar').getBoundingClientRect(); return { scroll: l.scrollWidth - l.clientWidth, l: b.left, r: b.right }; });
    check(o.l >= 0 && o.r <= W, `Endlos: Bauleiste (${c}) ragt aus dem Bild`);
    if (H <= 560 || W <= 600) await press('.bb-tab.on');   // niedrig: zurück zur Reiterzeile
  }
  check(seen.length === bar.all && new Set(seen).size === bar.all, `Endlos: über die Reiter erreichbar ${seen.length} von ${bar.all} Gebäuden`);
  await press('.bb-tab[data-cat="vieh"]'); await wait(250); await layout('Endlos/Kategorie', HUD); await targets('Endlos/Kategorie', '#buildbar'); await shot('11-kategorie');
  if (!touch) { await page.keyboard.press('Tab'); await wait(200); check(await ev(() => document.querySelector('.bb-tab.on').dataset.cat) === bar.cats[(bar.cats.indexOf('vieh') + 1) % bar.cats.length], 'Tab wechselt die Kategorie nicht'); }
  // Hervorhebung auf ein Gebäude in einer anderen Kategorie: Kategorie geht auf; danach zeigt der Pfeil auf den Reiter
  await ev(() => ALM.UI.highlight('[data-build="wachturm"]')); await wait(500);
  const h1 = await ev(() => ({ hl: (document.querySelector('.hl') || { dataset: {} }).dataset.build || '', on: document.querySelector('.bb-tab.on').dataset.cat, arrow: !document.querySelector('#arrow').classList.contains('hidden') }));
  check(h1.hl === 'wachturm' && h1.on === 'wehr' && h1.arrow, 'Hervorhebung öffnet die Kategorie nicht: ' + JSON.stringify(h1)); await shot('12-hervorhebung');
  if (H <= 560 || W <= 600) await press('.bb-tab.on'); else await press('.bb-tab[data-cat="vieh"]');
  await wait(500);
  const h2 = await ev(() => ({ hl: (document.querySelector('.hl') || { dataset: {} }).dataset.cat || '', arrow: !document.querySelector('#arrow').classList.contains('hidden') }));
  check(h2.hl === 'wehr' && h2.arrow, 'Hervorhebung zeigt nicht auf den Reiter: ' + JSON.stringify(h2)); await shot('13-hervorhebung-reiter');
  await ev(() => ALM.UI.highlight(null));
  // Vorratsfenster
  await press('#btn-vorrat'); await wait(400);
  const vor = await ev(() => { const p = document.querySelector('#vorrat'), b = p.getBoundingClientRect(); return { rows: p.querySelectorAll('.vrow').length, groups: p.querySelectorAll('h4, .rt-tab').length, r: [b.left, b.top, b.right, b.bottom].map(Math.round), spoil: /verdirbt in/.test(p.textContent), meals: /Mahlzeiten/.test(p.textContent) }; });
  console.log('   Vorrat:', JSON.stringify(vor));
  check(vor.rows >= 18 && vor.groups >= 4 && vor.meals, 'Vorratsfenster unvollständig');
  check(vor.spoil, 'Vorratsfenster zeigt keine Haltbarkeit');
  check(vor.r[0] >= 0 && vor.r[2] <= W && vor.r[3] <= H, 'Vorratsfenster ragt aus dem Bild ' + vor.r);
  await targets('Vorrat', '#vorrat'); await shot('14-vorrat');
  await ev(() => { const p = document.querySelector('#vorrat'); p.scrollTop = p.scrollHeight; }); await wait(150); await shot('15-vorrat-unten');
  await press('#btn-vorrat'); await wait(200); check(await ev(() => !document.querySelector('#vorrat').offsetParent), 'Vorratsfenster schließt nicht');
  // Meldungen: viele auf einmal, höchstens drei sichtbar, alle im Protokoll
  await ev(() => { for (let i = 0; i < 9; i++) ALM.UI.toast(i % 3 ? `Meldung Nummer ${i}: Auf der Alm ist allerhand los.` : `Warnung ${i}: Das Brennholz geht zur Neige – schlag Holz oder kauf Bretter!`, i % 3 ? '' : 'warn'); ALM.UI.toast('Zweimal dasselbe.'); ALM.UI.toast('Zweimal dasselbe.'); });
  await wait(400);
  const ts = await ev(() => ({ n: document.querySelectorAll('.toast').length, log: ALM.UI.log.length, badge: document.querySelector('#btn-log .badge').textContent, r: [...document.querySelectorAll('.toast')].map(e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); }) }));
  console.log('   Meldungen:', JSON.stringify(ts));
  check(ts.n <= 3 && ts.n >= 1, `Meldungen stapeln sich (${ts.n})`); check(+ts.badge >= 3 && +ts.badge <= 5, 'Zähler ungelesener Warnungen: ' + ts.badge);   // drei eigene; das laufende Spiel darf eine eigene Warnung beisteuern
  for (const r of ts.r) check(r[0] >= 0 && r[2] <= W && r[3] <= H, 'Meldung ragt aus dem Bild ' + r);
  await shot('16-meldungen');
  await press('#btn-log'); await wait(300);
  const lg = await ev(() => ({ rows: document.querySelectorAll('#logpanel .lrow').length, twice: /2×/.test(document.querySelector('#logpanel').textContent), badge: document.querySelector('#btn-log .badge').classList.contains('hidden') }));
  check(lg.rows >= 10 && lg.twice && lg.badge, 'Protokoll unvollständig: ' + JSON.stringify(lg)); await shot('17-protokoll');
  await press('#btn-log'); await wait(3000);
  // Infofenster: Almhaus (das längste), Stall, Gasthaus, Kuh
  for (const [n, pick] of [['almhaus', "S.buildings.find(b => b.type === 'almhaus')"], ['stall', "S.buildings.find(b => b.type === 'stall')"], ['wirtshaus', "S.buildings.find(b => b.type === 'wirtshaus')"], ['waffenkammer', "S.buildings.find(b => b.type === 'waffenkammer')"], ['saustall', "S.buildings.find(b => b.type === 'saustall')"], ['raeucherkammer', "S.buildings.find(b => b.type === 'raeucherkammer')"]]) {
    const ok = await ev(pick => { const S = ALM.Sim.S, b = eval(pick); if (b) ALM.UI.select({ kind: 'building', ref: b }); return !!b; }, pick);
    if (!ok) { console.log('   (kein ' + n + ' gebaut)'); continue; }
    await wait(600); await layout('Info/' + n, HUD); await infoReach('Info/' + n); await targets('Info/' + n, '#info'); await shot('20-info-' + n);
    if (n === 'almhaus') { await ev(() => { const p = document.querySelector('#info'); p.scrollTop = p.scrollHeight; }); await wait(200); await shot('21-info-almhaus-unten'); }
  }
  check(await ev(() => (innerHeight <= 560 || innerWidth <= 820) === !document.querySelector('#buildbar').offsetParent), 'Bauleiste weicht dem Infofenster nicht wie vorgesehen');
  // Knopf im gescrollten Infofenster wirklich drücken (Ration ganz unten im Almhaus)
  await ev(() => { const S = ALM.Sim.S; ALM.UI.select({ kind: 'building', ref: S.buildings.find(b => b.type === 'almhaus') }); }); await wait(400);
  await ev(() => document.querySelector('#info [data-act="ration2"]').scrollIntoView({ block: 'center' })); await wait(150); await press('#info [data-act="ration2"]'); await wait(300);
  check(await ev(() => ALM.Sim.S.ration) === 2, 'Knopf im Infofenster (Ration) ließ sich nicht drücken');
  await press('#info .close'); await wait(400);
  check(await ev(() => !document.querySelector('#info').offsetParent && !!document.querySelector('#buildbar').offsetParent), 'Nach dem Schließen des Infofensters fehlt die Bauleiste');
  // Gefahren, Wehr und Händler zugleich
  await ev(() => { const S = ALM.Sim.S, Sim = ALM.Sim; Sim.events.trigger('flood', { warn: 900 }); Sim.events.trigger('fire', { id: (S.buildings.find(b => b.type === 'holzfaeller') || {}).id }); Sim.events.trigger('blockade', { reason: 1 }); Sim.kampf.spawn('wolf', 3, { quiet: true }); Sim.kampf.muster('all'); if (!S.trader) Sim.spawnTrader(); });
  await wait(1200); await ev(() => { const t = ALM.Sim.S.trader; if (t) { t.state = 'waiting'; } }); await wait(500);
  const lg2 = await layout('Endlos/Gefahren', HUD); await targets('Endlos/Gefahren', '#hud'); await shot('30-gefahren');
  for (const id of ['#ev-panel', '#kampf-status', '#kampf-all', '#trade-btn']) check(lg2[id] && lg2[id][3] - lg2[id][1] >= 28, `Endlos/Gefahren: ${id} nicht (ganz) sichtbar ${lg2[id]}`);
  await ev(() => ALM.UI.select({ kind: 'agent', ref: ALM.Sim.kampf.wehr()[0] || ALM.Sim.S.agents[0] })); await wait(500);
  await layout('Endlos/Gefahren+Info', HUD); await infoReach('Endlos/Wehrmann'); await shot('31-gefahren-info');
  await ev(() => { ALM.UI.select(null); ALM.Sim.kampf.dismiss('all'); ALM.Sim.S.foes.length = 0; }); await wait(300);
  // Almanach: über den Knopf, pausiert, jede Seite ohne Querlauf
  await press('#btn-alm'); await wait(400);
  const t0 = await ev(() => ALM.Sim.S.t); await wait(700);
  const al = await ev(() => ({ modal: ALM.UI.modal, t: ALM.Sim.S.t, pages: [...document.querySelectorAll('[data-alm]')].map(e => e.dataset.alm) }));
  check(al.modal === 'almanach', 'Almanach öffnet nicht'); check(al.t === t0, 'Almanach pausiert das Spiel nicht'); check(al.pages.length >= 13, 'Almanach: Seiten fehlen ' + al.pages);
  for (const id of al.pages) {
    await ev(id => ALM.UI.zeige(`[data-alm="${id}"]`), id); await press(`[data-alm="${id}"]`); await wait(id === 'gebaeude' ? 900 : 120);   // (das Inhaltsverzeichnis blättert)
    const m = await ev(() => { const b = document.querySelector('.alm-body'), box = document.querySelector('#modal-box').getBoundingClientRect(), img = [...b.querySelectorAll('img')]; return { over: b.scrollWidth - b.clientWidth, len: b.textContent.length, box: [box.left, box.top, box.right, box.bottom].map(Math.round), broken: img.filter(i => !i.complete || !i.naturalWidth).length, imgs: img.length, on: document.querySelector('.alm-nav .on').dataset.alm, bad: /undefined|NaN/.test(b.textContent) }; });
    check(m.on === id, `Almanach: Seite ${id} lässt sich nicht aufschlagen`); check(m.over <= 1, `Almanach/${id}: läuft quer über (${m.over}px)`); check(!m.bad && m.len > 200, `Almanach/${id}: Inhalt fehlerhaft`);
    check(m.broken === 0, `Almanach/${id}: ${m.broken} Bilder fehlen`); check(m.box[0] >= 0 && m.box[1] >= 0 && m.box[2] <= W && m.box[3] <= H, `Almanach/${id}: Fenster ragt aus dem Bild ${m.box}`);
    if (['grundlagen', 'almen', 'wehr', 'gebaeude', 'waren'].includes(id)) await shot('40-almanach-' + id);
  }
  await targets('Almanach', '#modal-box');
  await press('#modal-box .close'); await wait(300); check(await ev(() => !ALM.UI.modal), 'Almanach schließt nicht');
  // … und über das Pausenmenü (zurück führt wieder dorthin)
  await press('#btn-menu'); await wait(300); await targets('Pause', '#modal-box'); await shot('41-pause'); await press('[data-p="almanach"]'); await wait(300);
  check(await ev(() => ALM.UI.modal) === 'almanach', 'Pausenmenü öffnet den Almanach nicht');
  await press('#modal-box .close'); await wait(300); check(await ev(() => ALM.UI.modal) === 'pause', 'Almanach kehrt nicht ins Pausenmenü zurück');
  await press('[data-p="resume"]'); await wait(300);
  // Handel und Sieg-/Einstellungsfenster passen ins Bild
  await ev(() => ALM.UI.openTrade()); await wait(400);
  if (await ev(() => ALM.UI.modal === 'trade')) { const b = await ev(() => { const r = document.querySelector('#modal-box').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }); check(b[0] >= 0 && b[2] <= W && b[3] <= H, 'Handelsfenster ragt aus dem Bild ' + b); await targets('Handel', '#modal-box'); await shot('42-handel'); await ev(() => ALM.UI.closeModal()); }
  await ctx.close();
}
await browser.close();
console.log(problems ? `${problems} PROBLEME` : 'Oberfläche: keine Probleme gefunden');
process.exit(problems ? 1 : 0);
