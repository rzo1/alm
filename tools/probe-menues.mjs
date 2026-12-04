// Prüft alle Fenster und Menüs in fünf Formaten (Desktop, Notebook, Handy hoch, iPad quer, Handy quer):
//   node tools/probe-menues.mjs <ausgabeordner> [desktop|notebook|hoch|ipad|quer|alle] [bilder]
// Baut ein reiches Endlosspiel (alles freigeschaltet, jedes Gebäude, volle Vorräte, 20 Leute, Grenzgebiet und unsichere Zeiten) und öffnet
// jedes Fenster: Infofenster jedes Gebäudetyps, Vorrat, Meldungen, Handel, Wehr-Übersicht, Almanach, Schwärzerbuch, Lage, Einstellungen, Pause,
// Sieg/Niederlage, Startdialog des Endlosspiels, Dialogfenster einer Mission, Entwicklermenü.
// Gemessen wird je Fenster: ragt nichts aus dem Bild, keine horizontale Scrollbarkeit, keine verschachtelten Scrollbereiche; dazu:
// Reiter und Blättern funktionieren (Maus/Touch, Tastatur), jeder data-act-Knopf eines Gebäudes ist über die Seiten des Infofensters erreichbar.
// Jede Abweichung erscheint als „PROBLEM“; „Hinweis“ nennt Fenster, die scrollen (erlaubt, aber im Auge behalten). Bilder mit drittem Argument „bilder“.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const [out, only, bilder] = process.argv.slice(2);
if (!out) { console.error('Aufruf: node tools/probe-menues.mjs <ausgabeordner> [desktop|notebook|hoch|ipad|quer|alle] [bilder]'); process.exit(2); }
mkdirSync(out, { recursive: true });
const SIZES = {
  desktop: { viewport: { width: 1440, height: 810 } },
  notebook: { viewport: { width: 1280, height: 720 } },
  hoch: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  ipad: { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 },
  quer: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
};
const browser = await chromium.launch({ channel: 'chrome', headless: true, ignoreDefaultArgs: ['--hide-scrollbars'], args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let problems = 0;
const summary = [];

for (const size of Object.keys(SIZES)) {
  if (only && only !== 'alle' && only !== size) continue;
  const cfg = SIZES[size], touch = !!cfg.hasTouch, W = cfg.viewport.width, H = cfg.viewport.height;
  const ctx = await browser.newContext(cfg), page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const problem = t => { problems++; console.log(`PROBLEM [${size}] ${t}`); };
  page.on('console', m => { if (m.type() === 'error') problem('Konsole: ' + m.text().slice(0, 300)); });
  page.on('pageerror', e => problem('Seitenfehler: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = ms => page.waitForTimeout(ms);
  const press = sel => touch ? page.tap(sel) : page.click(sel);
  let nr = 0;
  const shot = async n => { if (bilder) await page.screenshot({ path: `${out}/${size}-${String(++nr).padStart(2, '0')}-${n}.png` }); };

  // Misst ein Fenster: Lage im Bild, Scrollbereiche (eigener und innere), horizontaler Überlauf, Zahl der Knöpfe
  const audit = async (label, sel, opt = {}) => {
    const r = await ev(sel => {
      const e = document.querySelector(sel); if (!e || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return null;
      const b = e.getBoundingClientRect(), vis = x => !!(x.offsetParent || getComputedStyle(x).position === 'fixed') && x.getBoundingClientRect().width > 0;
      const scr = x => { const cs = getComputedStyle(x); return { y: /auto|scroll/.test(cs.overflowY) && x.scrollHeight - x.clientHeight > 1 ? x.scrollHeight - x.clientHeight : 0, x: /auto|scroll/.test(cs.overflowX) && x.scrollWidth - x.clientWidth > 1 ? x.scrollWidth - x.clientWidth : 0 }; };
      const own = scr(e), inner = [];
      for (const x of e.querySelectorAll('*')) { if (!vis(x)) continue; const s = scr(x); if (s.y || s.x) inner.push({ n: x.id || x.className || x.tagName, y: s.y, x: s.x, wanted: x.matches('.bb-list, .bb-tabs, .alm-tw, [data-quer]') }); }
      // Kinder, die seitlich aus dem Fenster ragen (abgeschnitten)
      let cut = 0; for (const x of e.querySelectorAll('button, .row, h2, h3, h4, p')) { if (!vis(x)) continue; const q = x.getBoundingClientRect(); if (q.right > b.right + 1 || q.left < b.left - 1) { let p = x.parentElement, ok = false; for (; p && p !== e; p = p.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowX)) { ok = true; break; } if (!ok) cut++; } }
      return { r: [b.left, b.top, b.right, b.bottom].map(Math.round), own, inner, cut, btns: [...e.querySelectorAll('button')].filter(x => vis(x)).length, content: e.scrollHeight, tabs: e.querySelectorAll('.rt-tab').length, pager: e.querySelectorAll('.pg-nav').length, sw: e.scrollWidth - e.clientWidth };
    }, sel);
    if (!r) { if (!opt.optional) problem(`${label}: Fenster ${sel} fehlt`); return null; }
    if (r.r[0] < -1 || r.r[1] < -1 || r.r[2] > W + 1 || r.r[3] > H + 1) problem(`${label}: ragt aus dem Bild ${r.r} (Bild ${W}×${H})`);
    if (r.own.x || r.sw > 1) problem(`${label}: horizontal scrollbar/übergelaufen (${r.own.x || r.sw}px)`);
    for (const i of r.inner) { if (i.x && !i.wanted) problem(`${label}: innerer Bereich ${i.n} scrollt horizontal (${i.x}px)`); }
    const innerY = r.inner.filter(i => i.y);
    if (r.own.y && innerY.length) problem(`${label}: verschachtelte Scrollbereiche (Fenster ${r.own.y}px und ${innerY.map(i => i.n + ' ' + i.y + 'px').join(', ')})`);
    if (innerY.length > 1) problem(`${label}: mehrere Scrollbereiche in einem Fenster (${innerY.map(i => i.n + ' ' + i.y + 'px').join(', ')})`);
    if (r.cut) problem(`${label}: ${r.cut} Elemente seitlich abgeschnitten`);
    const sc = r.own.y || (innerY[0] || {}).y || 0;
    summary.push(`${size.padEnd(9)} ${label.padEnd(34)} ${String(r.r[2] - r.r[0]).padStart(4)}×${String(r.r[3] - r.r[1]).padEnd(4)} Inhalt ${String(r.content).padStart(5)}px  scrollt ${String(sc).padStart(5)}px  Knöpfe ${String(r.btns).padStart(3)}  Reiter ${r.tabs}  Blättern ${r.pager}${innerY.length ? '  innen: ' + innerY.map(i => i.n).join(',') : ''}`);
    return r;
  };

  await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?dev&q=low');
  await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 60000 });
  await wait(900);
  console.log(`== ${size} ${W}×${H}${touch ? ' (Touch)' : ''}`);
  // Geht in einem Fenster alle Reiter und alle Seiten durch und sammelt, was dabei sichtbar (und auf Wunsch wirklich anklickbar) wird
  await ev(() => { window.__sweep = async (scope, sel, expr, hitTest) => {
    const root = document.querySelector(scope), key = new Function('e', 'return ' + expr), seen = new Set(), scroll = [], sleep = ms => new Promise(f => setTimeout(f, ms));
    const hit = e => { const b = e.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!t && (t === e || e.contains(t) || t.contains(e)) && b.top >= -1 && b.bottom <= innerHeight + 1; };
    const scan = async () => { const zu = [...root.querySelectorAll('details')].filter(d => d.offsetParent && !d.open); for (const d of zu) d.open = true; if (zu.length) await sleep(30);   // Klappabschnitte gelten als erreichbar: ein Klick mehr
      await scan1(); for (const d of zu) d.open = false; };
    const scan1 = async () => { for (const e of root.querySelectorAll(sel)) { if (!e.offsetParent || e.closest('details:not([open])') && !e.closest('summary')) continue; if (hitTest) { e.scrollIntoView({ block: 'center' }); await sleep(10); if (!hit(e)) continue; } seen.add(key(e)); } };
    const pagers = async () => {
      const pgs = [...root.querySelectorAll('[data-seiten]')].filter(p => p.offsetParent && p.querySelector(':scope > .pg-nav'));
      if (!pgs.length) return scan();
      for (const p of pgs) { const nav = () => p.querySelector(':scope > .pg-nav'); for (let i = 0; i < 30 && !nav().firstChild.disabled; i++) nav().firstChild.click();
        for (let i = 0; i < 30; i++) { await sleep(20); await scan(); if (nav().lastChild.disabled) break; nav().lastChild.click(); }
        for (let i = 0; i < 30 && !nav().firstChild.disabled; i++) nav().firstChild.click(); }
    };
    const far = () => { const sc = [root, ...root.querySelectorAll('*')].filter(x => x.offsetParent && /auto|scroll/.test(getComputedStyle(x).overflowY) && x.scrollHeight - x.clientHeight > 1); scroll.push(sc.length ? Math.max(...sc.map(x => x.scrollHeight - x.clientHeight)) : 0); };
    const tabs = () => [...root.querySelectorAll('.rt-tab')].filter(t => t.offsetParent), ids = tabs().map(t => t.dataset.rt);
    if (!ids.length) { await pagers(); far(); }
    for (const id of ids) { const t = tabs().find(t => t.dataset.rt === id); if (t) t.click(); await sleep(50); far(); await pagers(); }
    if (ids.length && tabs()[0]) tabs()[0].click();
    return { seen: [...seen], tabs: ids, scroll };
  }; });

  // ------------------------------------------------------------ Hauptmenü, Einstellungen, Startdialog
  const dev = async on => ev(on => { const b = document.querySelector('#dev-btn'), x = document.querySelector('#dev-box'); if (b && x && (x.style.display !== 'none') !== on) b.click(); }, on);
  await dev(true); await wait(150); await audit('Entwicklermenü (Menü)', '#dev-box', { optional: true }); await dev(false);   // mit ?dev klappt es im Hauptmenü von selbst auf
  await audit('Hauptmenü', '#menu'); await shot('menue');
  // Missionslisten der Kampagnen: jede Mission ist über das Blättern erreichbar
  const mis = await ev(async () => ({ all: document.querySelectorAll('#menu .mis').length, seen: (await __sweep('#menu', '.mis', 'e.dataset.m', true)).seen.length }));
  if (mis.seen < mis.all) problem(`Hauptmenü: nur ${mis.seen} von ${mis.all} Missionen über die Seiten erreichbar`);
  console.log(`   Hauptmenü: ${mis.seen} von ${mis.all} Missionen erreichbar`);
  await press('[data-m="settings"]'); await wait(300); await audit('Einstellungen', '#modal-box'); await shot('einstellungen');
  await press('#modal-box [data-x]'); await wait(200);
  await press('[data-m="endless"]'); await wait(300);
  for (const s of ['[data-g="1"]', '[data-k="1"]']) if (await page.$(s)) { await press(s); await wait(120); }
  await audit('Endlosspiel-Start', '#modal-box'); await shot('endlos-start');
  await ev(() => ALM.UI.closeModal());

  // ------------------------------------------------------------ Dialogfenster einer Mission (mit offenem Entwicklermenü)
  await ev(() => ALM.Game.startMission('zoellner')); await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mission === 'zoellner' && ALM.Tutorial.active, null, { timeout: 20000 });
  await wait(600);
  await ev(() => { for (let i = 0; i < 30 && ALM.UI.dialogOpen(); i++) ALM.UI.nextDialog(); ALM.Tutorial.jump(3); }); await wait(700);
  await dev(true); await wait(200);
  const dl = await ev(() => { const d = document.querySelector('#dialog'); if (!d.offsetParent) return null; ALM.UI.nextDialog(); const b = d.getBoundingClientRect(), t = document.querySelector('#dlg-body').getBoundingClientRect(); return { h: Math.round(b.height), text: Math.round(t.height), top: Math.round(b.top) }; });
  if (!dl) console.log('   (kein Dialog nach dem Sprung)');
  else { console.log('   Dialogfenster:', JSON.stringify(dl)); if (dl.h > Math.max(220, dl.text + 60)) problem(`Dialogfenster ist ${dl.h}px hoch für ${dl.text}px Text`); }
  await audit('Dialogfenster', '#dialog', { optional: true }); await audit('Entwicklermenü', '#dev-box', { optional: true }); await shot('dialog-dev');
  await ev(() => { for (let i = 0; i < 30 && ALM.UI.dialogOpen(); i++) ALM.UI.nextDialog(); }); await wait(300);
  await audit('Aufgaben (Mission)', '#objectives', { optional: true }); await shot('mission-aufgaben');
  await dev(false);
  // Sieg und Niederlage
  await ev(() => ALM.UI.victory({ title: 'Die Alm steht!', text: 'Der erste Käse ist verkauft, die Kühe sind wohlauf und im Tal spricht man von deiner Alm. Der Sepp nickt zufrieden, die Vroni lacht – und der Xaver will wiederkommen.' }, [['taler', 240, 'Taler verdient'], ['bergkaese', 12, 'Laibe gereift'], ['pop', 6, 'Bewohner'], ['sat', '82 %', 'Zufriedenheit']], 'Der lange Winter')); await wait(250);
  await audit('Sieg', '#modal-box'); await shot('sieg'); await ev(() => ALM.UI.closeModal());
  await ev(() => ALM.UI.defeat('Die Alm ist verloren', 'Der Winter war zu lang, die Vorräte zu knapp. Die Leute sind ins Tal gezogen.')); await wait(250);
  await audit('Niederlage', '#modal-box'); await shot('niederlage'); await ev(() => ALM.UI.closeModal());

  // ------------------------------------------------------------ reiches Endlosspiel
  await ev(() => ALM.Game.startMission('endlos', { season: 'sommer', schmuggel: true, krise: true })); await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless', null, { timeout: 20000 });
  await wait(1200);
  const setup = await ev(() => {
    const { Sim, BUILDINGS, UI, Bus } = ALM, S = Sim.S, log = [];
    for (let i = 0; i < 30 && UI.dialogOpen(); i++) UI.nextDialog();
    Sim.unlockAll(); UI.setBuildList(S.unlocked);
    for (const k in S.res) S.res[k] = 40 + (k.length * 7) % 50; S.res.taler = 2345; S.res.bretter = 900; S.res.proviant = 600; if ('stein' in S.res) S.res.stein = 300;
    const put = (t, x, z) => { for (let r = 0; r < 70; r += 2) for (let a = 0; a < 6.28; a += 0.35) { const px = Math.round(x + Math.cos(a) * r), pz = Math.round(z + Math.sin(a) * r); try { if (Sim.canPlace(t, px, pz, 0, { ignoreAlm: true }).ok) return Sim.place(t, px, pz, 0, { free: true, instant: true }); } catch (e) { return null; } } return null; };
    const alm = S.buildings.find(b => b.type === 'almhaus');
    // jedes baubare Gebäude einmal, die wichtigsten doppelt; rund ums Almhaus verteilt
    const types = S.unlocked.filter(t => BUILDINGS[t] && !BUILDINGS[t].annexOnly && BUILDINGS[t].cost);
    let i = 0; for (const t of types.concat(['wohnhuette', 'wohnhuette', 'wohnhuette', 'weide', 'weide', 'stall', 'palisade', 'palisade'])) { const a = i++ * 0.61, r = 16 + (i % 9) * 6; if (!put(t, alm.x + Math.cos(a) * r, alm.z + Math.sin(a) * r)) log.push('nicht gebaut: ' + t); }
    for (let k = 0; k < 900; k++) Sim.update(1 / 30);
    // Ausbaustufen und Einbauten
    const first = t => S.buildings.find(b => b.type === t && !b.host);
    const add = (h, t) => { if (!h) return; try { const a = Sim.addAnnex(h.id, t); if (a) { a.prog = 1; Bus.emit('building:done', a); } else log.push(`Einbau ${t} in ${h.type}: ${Sim.annexBlock ? Sim.annexBlock(h.id, t) : 'nein'}`); } catch (e) { log.push('Einbau ' + t + ': ' + e.message); } };
    for (const t of ['almhaus', 'stall', 'wachturm', 'palisade', 'holzfaeller']) { const b = first(t); if (b && (BUILDINGS[t].levels || []).length) { b.lvl = Math.max(0, BUILDINGS[t].levels.length - 1); Bus.emit('building:upgraded', b); } }
    add(first('almhaus'), 'sennerei'); add(first('stall'), 'huehnerstall'); add(first('stall'), 'kammer'); add(first('wirtshaus'), 'kueche'); add(first('wohnhuette'), 'jagdhuette');
    const st = first('stall'); if (st) for (let k = 0; k < 5; k++) Sim.buyCow(st.id);
    S.flags.wehr = true;
    for (let k = 0; k < 2400; k++) Sim.update(1 / 30);
    // 20 Leute für die Wehr-Übersicht
    const huts = S.buildings.filter(b => b.type === 'wohnhuette'); let n = 0;
    while (S.agents.length < 20 && n++ < 40) Sim.addAgent ? Sim.addAgent({ name: 'Knecht ' + n, look: 'knecht', x: alm.x + n, z: alm.z + 6, home: (huts[n % (huts.length || 1)] || alm).id }) : S.agents.push(Object.assign(JSON.parse(JSON.stringify(S.agents[S.agents.length - 1])), { id: S.nextId++, name: 'Knecht ' + n, job: null, plan: [], duty: null }));
    try { Sim.kampf.muster('all'); } catch (e) { log.push('muster: ' + e.message); }
    S.trader = S.trader || null;
    for (let k = 0; k < 300; k++) Sim.update(1 / 30);
    return { log, agents: S.agents.length, buildings: S.buildings.length, types: [...new Set(S.buildings.map(b => b.type))] };
  });
  console.log('   Aufbau:', setup.buildings, 'Gebäude,', setup.types.length, 'Arten,', setup.agents, 'Leute', setup.log.length ? '· ' + setup.log.join('; ') : '');
  await wait(800);
  await audit('Bauleiste', '#buildbar', { optional: true }); await audit('Aufgaben/Linke Spalte', '#dock-left', { optional: true }); await shot('endlos');
  for (const c of await ev(() => [...document.querySelectorAll('.bb-tab')].map(e => e.dataset.cat))) {
    await press(`.bb-tab[data-cat="${c}"]`).catch(async () => { await press('.bb-tab.on'); await press(`.bb-tab[data-cat="${c}"]`); }); await wait(120);
    await audit('Bauleiste/' + c, '#buildbar'); if (c === 'wehr' || c === 'vieh') await shot('bauleiste-' + c);
    if (H <= 560 || W <= 600) await press('.bb-tab.on');
  }

  // ------------------------------------------------------------ Infofenster jedes Gebäudetyps: Maße, Reiter, Erreichbarkeit aller data-act-Knöpfe
  const SHOTS = ['almhaus', 'stall', 'wachturm', 'wirtshaus', 'holzfaeller', 'palisade', 'kapelle', 'wohnhuette', 'tanzboden', 'saustall', 'schaeferei', 'waffenkammer', 'kraxenkammer', 'speicher'];
  await ev(() => ALM.Game.setSpeed(0));
  for (const t of setup.types) {
    const ok = await ev(t => { const S = ALM.Sim.S, b = S.buildings.find(b => b.type === t && !b.host) || S.buildings.find(b => b.type === t); if (!b) return false; ALM.UI.select({ kind: 'building', ref: b }); return true; }, t);
    if (!ok) continue; await wait(260);
    if (await page.$('#info [data-act="annexlist"]') && await ev(() => { const e = document.querySelector('#info [data-act="annexlist"]'); return !!e.offsetParent && /▸/.test(e.textContent); })) { await press('#info [data-act="annexlist"]'); await wait(150); }
    const a = await audit('Info/' + t, '#info'); if (!a) continue;
    if (SHOTS.includes(t)) await shot('info-' + t);
    // alle Seiten durchgehen: jeder Knopf mit data-act muss auf irgendeiner Seite sichtbar und (nach Scrollen) anklickbar sein
    const reach = await ev(async () => { const p = document.querySelector('#info'), all = [...new Set([...p.querySelectorAll('[data-act]')].map(e => e.dataset.act))], r = await __sweep('#info', '[data-act]', 'e.dataset.act', true); return { all: all.length, missing: all.filter(a => !r.seen.includes(a)), tabs: r.tabs, pages: r.scroll }; });
    if (reach.missing.length) problem(`Info/${t}: Knöpfe nicht erreichbar: ${reach.missing.join(', ')}`);
    if (reach.tabs.length) { summary.push(`${''.padEnd(9)}   └ Seiten: ${reach.tabs.join(' · ')}  (Scrollweg je Seite: ${reach.pages.join(', ')}px)`); if (SHOTS.includes(t)) for (const tb of reach.tabs.slice(1)) { await ev(tb => { const b = document.querySelector(`#info .rt-tab[data-rt="${tb}"]`); if (b) b.click(); }, tb); await wait(120); await shot(`info-${t}-${tb}`); } }
  }
  // Reiter im Infofenster: Wahl bleibt je Gebäudetyp erhalten; Hervorhebung blättert zur richtigen Seite
  const tabTest = await ev(async () => {
    const S = ALM.Sim.S, sleep = ms => new Promise(f => setTimeout(f, ms)), pick = t => { const b = S.buildings.find(b => b.type === t && !b.host); ALM.UI.select({ kind: 'building', ref: b }); };
    pick('stall'); await sleep(250);
    const tabs = [...document.querySelectorAll('#info .rt-tab')].map(e => e.dataset.rt); if (tabs.length < 2) return { tabs };
    document.querySelector(`#info .rt-tab[data-rt="${tabs[tabs.length - 1]}"]`).click(); await sleep(120);
    pick('almhaus'); await sleep(250); pick('stall'); await sleep(250);
    const kept = (document.querySelector('#info .rt-tab.on') || { dataset: {} }).dataset.rt;
    document.querySelector('#info .rt-tab').click(); await sleep(100);
    ALM.UI.highlight('[data-act="demolish"]'); await sleep(500);
    const e = document.querySelector('#info [data-act="demolish"]'), hl = !!e && !!e.offsetParent && e.classList.contains('hl'), arrow = !document.querySelector('#arrow').classList.contains('hidden');
    ALM.UI.highlight(null); ALM.UI.select(null);
    return { tabs, kept, want: tabs[tabs.length - 1], hl, arrow };
  });
  console.log('   Reiter im Infofenster (Stall):', JSON.stringify(tabTest));
  if (size === 'quer') { if (tabTest.tabs.length) problem('Handy quer: Infofenster hat Reiter, obwohl es dort einseitig bleiben soll'); }   // zu niedrig für eine Reiterleiste
  else if (tabTest.tabs.length < 2) problem('Infofenster des vollen Stalls hat keine Reiter');
  else { if (tabTest.kept !== tabTest.want) problem(`Reiter bleibt nicht je Gebäudetyp erhalten (${tabTest.kept} statt ${tabTest.want})`); if (!tabTest.hl || !tabTest.arrow) problem('Hervorhebung blättert nicht zur Seite mit dem Ziel: ' + JSON.stringify(tabTest)); }
  // Bewohner, Kuh
  await ev(() => { const S = ALM.Sim.S; ALM.UI.select({ kind: 'agent', ref: S.agents[0] }); }); await wait(250); await audit('Info/Bewohner', '#info'); await shot('info-bewohner');
  if (await ev(() => { const S = ALM.Sim.S; if (!S.cows.length) return false; ALM.UI.select({ kind: 'cow', ref: S.cows[0] }); return true; })) { await wait(250); await audit('Info/Kuh', '#info'); await shot('info-kuh'); }
  await ev(() => ALM.UI.select(null));

  // ------------------------------------------------------------ Blättern: gemeinsame Prüfung für Fenster mit Seiten
  const pagerTest = async (label, scope) => {
    const mark = await ev(scope => { document.querySelectorAll('[data-probe]').forEach(e => e.removeAttribute('data-probe')); const p = [...document.querySelectorAll(scope + ' [data-seiten]')].find(p => p.offsetParent && p.querySelector(':scope > .pg-nav')); if (!p) return null; p.setAttribute('data-probe', '1'); return { t: p.querySelector('.pg-pos').textContent, vis: [...p.children].filter(e => e.offsetParent && !e.classList.contains('pg-nav')).length }; }, scope);
    if (!mark) return null;
    const p0 = mark, pos = () => ev(() => document.querySelector('[data-probe] > .pg-nav .pg-pos').textContent);
    await press('[data-probe] > .pg-nav [data-pg="1"]'); await wait(120);
    const p1 = await pos();
    if (p1 === p0.t) problem(`${label}: Blättern mit › ändert die Seite nicht (${p0.t})`);
    if (!touch) { await page.keyboard.press('PageUp'); await wait(120); const p2 = await pos(); if (p2 !== p0.t) problem(`${label}: Bild-auf blättert nicht zurück (${p2})`); }
    else {   // Wischen nach rechts = zurück
      const box = await ev(() => { const b = document.querySelector('[data-probe]').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + Math.min(b.height / 2, 60) }; });
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x - 70, y: box.y }] });
      for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x - 70 + i * 28, y: box.y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(200);
      const p2 = await pos(); if (p2 !== p0.t) problem(`${label}: Wischen blättert nicht zurück (${p2})`);
    }
    console.log(`   ${label}: blättert (${p0.t} → ${p1}), ${p0.vis} Einträge je Seite`);
    return p0;
  };

  // ------------------------------------------------------------ Vorrat, Meldungen
  await press('#btn-vorrat'); await wait(350); await audit('Vorrat', '#vorrat'); await shot('vorrat');
  const vw = await ev(async () => ({ all: new Set([...document.querySelectorAll('#vorrat .vrow')].map(e => e.dataset.ware)).size, r: await __sweep('#vorrat', '.vrow', 'e.dataset.ware', true) }));
  if (vw.r.seen.length < vw.all) problem(`Vorrat: über Reiter und Seiten nur ${vw.r.seen.length} von ${vw.all} Waren sichtbar`);
  console.log(`   Vorrat: ${vw.r.seen.length} von ${vw.all} Waren über ${vw.r.tabs.length} Reiter erreichbar (Scrollweg je Reiter: ${vw.r.scroll.join(', ')}px)`);
  for (const t of vw.r.tabs) { await press(`#vorrat .rt-tab[data-rt="${t}"]`); await wait(120); await audit('Vorrat/' + t, '#vorrat'); }
  if (vw.r.tabs.length) await press(`#vorrat .rt-tab[data-rt="${vw.r.tabs[0]}"]`);
  await pagerTest('Vorrat', '#vorrat');
  await press('#btn-vorrat'); await wait(150);
  await ev(() => { for (let i = 0; i < 30; i++) ALM.UI.toast(i % 3 ? `Meldung Nummer ${i}: Auf der Alm ist allerhand los, und zwar nicht zu knapp.` : `Warnung ${i}: Das Brennholz geht zur Neige – schlag Holz oder kauf Bretter!`, i % 3 ? '' : 'warn'); });
  await press('#btn-log'); await wait(300); await audit('Meldungen', '#logpanel'); await shot('meldungen'); await pagerTest('Meldungen', '#logpanel'); await press('#btn-log'); await wait(150);

  // ------------------------------------------------------------ Handel (alle Waren)
  await ev(() => { const S = ALM.Sim.S; if (!S.trader) { try { ALM.Sim.callTrader ? ALM.Sim.callTrader() : null; } catch (e) { /* */ } } for (let i = 0; i < 4000 && !(S.trader && S.trader.state === 'waiting'); i++) { if (!S.trader && ALM.Sim.spawnTrader) ALM.Sim.spawnTrader(); ALM.Sim.update(1 / 30); } if (S.trader) S.trader.state = 'waiting'; });
  const tr = await ev(() => { ALM.UI.openTrade(); return ALM.UI.modal === 'trade'; }); await wait(300);
  if (!tr) problem('Handelsfenster ließ sich nicht öffnen (kein Händler)');
  else {
    await audit('Handel', '#modal-box'); await shot('handel');
    const hd = await ev(async () => ({ sell: new Set([...document.querySelectorAll('#modal-box [data-sell]')].map(e => e.dataset.sell.split(':')[0])).size, buy: new Set([...document.querySelectorAll('#modal-box [data-buy]')].map(e => e.dataset.buy.split(':')[0])).size,
      s: await __sweep('#modal-box', '[data-sell]', 'e.dataset.sell.split(":")[0]', true), b: await __sweep('#modal-box', '[data-buy]', 'e.dataset.buy.split(":")[0]', true) }));
    if (hd.s.seen.length < hd.sell || hd.b.seen.length < hd.buy) problem(`Handel: erreichbar ${hd.s.seen.length}/${hd.sell} Verkaufs- und ${hd.b.seen.length}/${hd.buy} Kaufwaren`);
    console.log(`   Handel: ${hd.s.seen.length} Verkaufs-, ${hd.b.seen.length} Kaufwaren über ${hd.s.tabs.length} Reiter erreichbar`);
    for (const t of hd.s.tabs) { await press(`#modal-box .rt-tab[data-rt="${t}"]`); await wait(150); await audit('Handel/' + t, '#modal-box'); await shot('handel-' + t); }
    if (hd.s.tabs.length) { await press(`#modal-box .rt-tab[data-rt="${hd.s.tabs[0]}"]`); await wait(100); if (!touch) { await page.keyboard.press('ArrowRight'); await wait(100); if (await ev(() => document.querySelector('#modal-box .rt-tab.on').dataset.rt) !== hd.s.tabs[1]) problem('Handel: Pfeil rechts wechselt den Reiter nicht'); await page.keyboard.press('ArrowLeft'); await wait(100); } }
    await pagerTest('Handel', '#modal-box');
    // Verkaufen funktioniert weiter mit echtem Klick
    const before = await ev(() => Math.floor(ALM.Sim.S.res.taler)); await press('#modal-box [data-sell]:not([disabled])'); await wait(150);
    if (await ev(() => Math.floor(ALM.Sim.S.res.taler)) <= before) problem('Handel: Verkaufen per Klick bringt keine Taler');
    await ev(() => ALM.UI.closeModal());
  }

  // ------------------------------------------------------------ Wehr-Übersicht, Almanach, Schwärzerbuch, Lage, Pause, Einstellungen, Rückmeldung
  if (await ev(() => { const b = document.querySelector('#kampf-roster'); if (b) b.click(); return ALM.UI.modal === 'kampf'; })) { await wait(300); await audit('Wehr-Übersicht', '#modal-box'); await shot('wehr'); await pagerTest('Wehr-Übersicht', '#modal-box'); await ev(() => ALM.UI.closeModal()); }
  else problem('Wehr-Übersicht ließ sich nicht öffnen');
  await ev(() => ALM.Almanach.open()); await wait(400); await audit('Almanach', '#modal-box'); await shot('almanach');
  const al = await ev(async () => { const ids = ALM.Almanach.pages().map(p => p.id), out = []; for (const id of ids) { ALM.Almanach.open(id); await new Promise(f => setTimeout(f, 40)); const b = document.querySelector('.alm-body'), n = document.querySelector('.alm-nav'), on = n.querySelector('.on'); out.push({ id, onVis: !!on && !!on.offsetParent, x: b.scrollWidth - b.clientWidth }); } return out; });
  for (const a of al) { if (!a.onVis) problem(`Almanach: Seite ${a.id} ist im Inhaltsverzeichnis nicht sichtbar markiert`); if (a.x > 1) problem(`Almanach: Seite ${a.id} läuft horizontal über (${a.x}px)`); }
  await ev(() => ALM.Almanach.open('gebaeude')); await wait(200); await audit('Almanach/Gebäude', '#modal-box'); await shot('almanach-gebaeude');
  await ev(() => ALM.UI.closeModal());
  if (await ev(() => !!(window.SchmuggelView && SchmuggelView.open()))) {
    await wait(300); await audit('Schwärzerbuch', '#modal-box'); await shot('schwaerzerbuch');
    for (const t of await ev(() => [...document.querySelectorAll('#modal-box .sw-tabs button')].map(e => e.dataset.s))) { await ev(t => document.querySelector(`#modal-box .sw-tabs [data-s="${t}"]`).click(), t); await wait(150); await audit('Schwärzerbuch/' + t.replace('tab:', ''), '#modal-box'); await shot('schwaerzerbuch-' + t.replace('tab:', '')); }
    await ev(() => ALM.UI.closeModal());
  } else console.log('   (kein Schwärzerbuch – Grenzgebiet nicht aktiv)');
  if (await ev(() => { if (!ALM.UI.lage || !ALM.Sim.S.krise) return false; ALM.UI.lage(); return ALM.UI.modal === 'lage'; })) { await wait(300); await audit('Lage', '#modal-box'); await shot('lage'); await ev(() => ALM.UI.closeModal()); }
  else console.log('   (kein Lagefenster – unsichere Zeiten nicht aktiv)');
  if (await ev(() => { if (!ALM.UI.entscheid) return false; ALM.UI.entscheid({ titel: 'Bettler am Gatter', wer: 'Eine Familie aus dem Tal', text: 'Drei Leute stehen am Gatter und bitten um Brot. Der Winter war hart im Tal, und sie haben seit Tagen nichts Rechtes gegessen. Was tust du?', antworten: [{ label: 'Brot geben', hint: '6 Proviant – die Leute im Tal vergessen es nicht', gold: true }, { label: 'Aufnehmen', hint: 'drei Esser mehr, aber auch zwei Arbeiter' }, { label: 'Fortschicken', hint: 'kostet nichts – außer dem Ruf' }, { label: 'Arbeit anbieten', hint: 'gegen Kost für drei Tage' }] }); return true; })) { await wait(250); await audit('Entscheidung', '#modal-box'); await shot('entscheidung'); await ev(() => ALM.UI.closeModal()); }
  await ev(() => ALM.UI.openPause(true)); await wait(250); await audit('Pause', '#modal-box'); await shot('pause');
  await ev(() => ALM.UI.closeModal()); await ev(() => ALM.UI.openSettings({ quality: 'low', master: 0.5, music: 0.5, sfx: 0.5 }, () => {})); await wait(250); await audit('Einstellungen (Spiel)', '#modal-box'); await ev(() => ALM.UI.closeModal());
  // Wehrleute-Leiste und Gefahren links
  await ev(() => { try { ALM.Sim.events.trigger('flood', { warn: 600 }); ALM.Sim.kampf.spawn('wolf', 3, { quiet: true }); } catch (e) { /* */ } ALM.Game.setSpeed(1); }); await wait(900);
  await audit('Linke Spalte', '#col-left'); await shot('linke-spalte');

  // ------------------------------------------------------------ Steig und Gipfel (Hochgebirge): Auswahlfenster eines Moduls mit eigenen Seiten
  await ev(() => { ALM.UI.select(null); const T = ALM.Terrain, size = Object.keys(T.SIZES).find(k => !T.LANDS.hochgebirge.sizes || T.LANDS.hochgebirge.sizes.includes(k)); ALM.Game.startMission('endlos', { season: 'sommer', map: { size, land: 'hochgebirge' }, land: 'hochgebirge' }); });
  await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless' && !!ALM.Sim.S.berg && !!ALM.Terrain.summit, null, { timeout: 30000 }); await wait(1500);
  await ev(() => { for (let i = 0; i < 30 && ALM.UI.dialogOpen(); i++) ALM.UI.nextDialog(); ALM.Game.setSpeed(0); ALM.BergView.open(''); }); await wait(400);
  if (await audit('Info/Steig und Gipfel', '#info')) {
    await shot('info-steig');
    const st = await ev(async () => { const p = document.querySelector('#info'), all = [...new Set([...p.querySelectorAll('[data-berg]')].map(e => e.dataset.berg))], r = await __sweep('#info', '[data-berg]', 'e.dataset.berg', true); return { missing: all.filter(a => !r.seen.includes(a)), tabs: r.tabs, pages: r.scroll }; });
    if (st.missing.length) problem(`Info/Steig und Gipfel: Knöpfe nicht erreichbar: ${st.missing.join(', ')}`);
    if (st.tabs.length) summary.push(`${''.padEnd(9)}   └ Seiten: ${st.tabs.join(' · ')}  (Scrollweg je Seite: ${st.pages.join(', ')}px)`);
  }
  await ev(() => ALM.UI.select(null));

  // ------------------------------------------------------------ Scrollbalken: gestaltet (Maus) bzw. verborgen (Touch)
  const sb = await ev(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:100px;height:100px;overflow-y:scroll;visibility:hidden'; d.innerHTML = '<div style="height:300px"></div>'; document.querySelector('#ui').appendChild(d); const w = d.offsetWidth - d.clientWidth; d.remove(); return w; });
  console.log('   Scrollbalken-Breite:', sb, 'px');
  if (touch ? sb > 0 : sb > 10 || sb < 4) problem(`Scrollbalken ${touch ? 'auf Touch sichtbar' : 'nicht im Spielstil (Breite)'}: ${sb}px`);
  await ctx.close();
}
await browser.close();
console.log('\n' + summary.join('\n'));
console.log(problems ? `\n${problems} PROBLEME` : '\nalles ok');
process.exit(problems ? 1 : 0);
