// Belegbilder „Stein und Bauten" (Darstellung): node tools/probe-darst-stein.mjs <ausgabeordner> [low|high|beide] [regex auf Bildnamen]
// Macht je Grafikstufe (Vorgabe: low und high) dieselben Einstellungen – Dateiname <stufe>-<bild>.png:
//   tor-*      Steintor nah von vorn / schräg / innen / aus der Übersicht, offen und (bei Feinden in der Nähe) geschlossen; Holztor zum Vergleich
//   schaden-*  Schadensstufen nebeneinander (heil, angeschlagen, Bresche, Ruine): Steinmauer mit Steintor, Holzpalisade mit Holztor
//   ring-*     Ring im Mischzustand Holz/Stein samt Ecken und Übergängen
//   bruch-*    Steinbruch an den drei Standortarten (Lesesteine, Felsblöcke, Geröllfeld): nah, von hinten, aus Spielentfernung,
//              mit arbeitenden Steinbrechern, im Sommer und im Winter
// Prüft dabei: keine Konsolenfehler, kein schwebendes Teil am Steinbruch und an den Toren (Gfx.floaters), Tor offen/zu wie erwartet.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const [out = '.', qArg = 'beide', only = ''] = process.argv.slice(2);
const onlyRe = only ? new RegExp(only) : null;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const seen = new Set(); let errors = 0, fails = 0;
const check = (ok, text) => { console.log((ok ? '  ok   ' : '  FEHLER ') + text); if (!ok) fails++; };
const STUFEN = [1, 0.68, 0.42, 0.12];   // heil, angeschlagen, Bresche, Ruine

async function lauf(q) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(20000);
  page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); errors++; console.log('[' + m.type() + ']', t); });
  page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
  await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
  await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = async (n, wait = 900) => { if (onlyRe && !onlyRe.test(n)) return; await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${q}-${n}.png` }); console.log('shot', q + '-' + n); };
  const cam = o => ev(o => ALM.Gfx.Cam.set(Object.assign({ tilt: 0 }, o), true), o);
  const run = sec => ev(sec => { for (let i = 0; i < sec * 30; i++) ALM.Sim.update(1 / 30); }, sec);
  const start = async (map, season = 'sommer') => {
    await ev(([map, season]) => ALM.Game.startMission('endlos', { season, map }), [map, season]); await page.waitForFunction(() => ALM.Game.state === 'game'); await page.waitForTimeout(1200);
    await ev(() => { while (ALM.UI.dialogOpen()) ALM.UI.nextDialog(); const S = ALM.Sim.S; S.clock = 10.5; S.frozenClock = true; ALM.Sim.setWeather('clear', 99999); ALM.Sim.events && ALM.Sim.events.random(false); S.kampf.next = 1e9;
      ALM.Sim.gaeste && ALM.Sim.gaeste.enable && ALM.Sim.gaeste.enable(false); ALM.Game.setSpeed(0); Object.assign(S.res, { bretter: 900, taler: 900, proviant: 3000, stein: 900 }); document.getElementById('ui').style.display = 'none'; });
  };
  const winter = async () => { await ev(() => { ALM.Sim.jahr.setSeason('winter'); ALM.Sim.S.clock = 11; }); await page.waitForFunction(() => !ALM.GfxCore || ALM.GfxCore.U.uSnowAmt.value > 0.9, null, { timeout: 60000 }).catch(() => console.log('  (Schnee nicht voll)')); await page.waitForTimeout(ALM_WAIT); };
  const ALM_WAIT = 1500;
  const sites = () => ev(() => { const o = {}, R = ALM.Terrain.PLAY_R - 8; for (let z = -R; z <= R; z += 3) for (let x = -R; x <= R; x += 3) { const v = ALM.Sim.canPlace('steinbruch', x, z, 0); if (!v.ok || v.trees || (Math.abs(x + 8) < 26 && Math.abs(z + 3) < 24) || (z > 26 && x < 6)) continue; const s = ALM.Sim.stein.site(x, z), d = Math.hypot(x + 8, z + 3); if (!o[s.art] || s.q > o[s.art].q || (s.q === o[s.art].q && d < o[s.art].d)) o[s.art] = { x, z, q: s.q, d }; } return o; });
  // Steinbruch sofort hinstellen, zwei Steinbrecher dazu; läuft, bis einer bricht → Ort des Brechers
  const bruch = p => ev(p => { const { Sim } = ALM, S = Sim.S, b = Sim.place('steinbruch', p.x, p.z, 0, { free: true, instant: true }); if (!b) return null;
    const d = Sim.doorOf(b); for (let i = 0; i < 2; i++) { const a = Sim.X.addAgent({ name: 'Brecher ' + S.nextId, look: 'knecht', x: d[0] + i, z: d[1] }); a.job = null; } Sim.setStaff(b.id, 2);
    let hit = null; for (let i = 0; i < 9000 && !hit; i++) { Sim.update(1 / 30); const a = Sim.crewOf(b).find(a => a.anim === 'chop' || a.anim === 'gather'); if (a && i > 90) { for (let k = 0; k < 45; k++) Sim.update(1 / 30); hit = [a.x, a.z]; } }
    return { id: b.id, x: b.x, z: b.z, rot: b.rot, hit, crew: Sim.crewOf(b).length, schwebt: (ALM.Gfx.floaters(b.id) || []).length }; }, p);
  const bruchBilder = async (name, B, jz) => {
    const az0 = 0.45;
    await cam({ x: B.x, z: B.z + 0.5, dist: 22, az: az0 }); await shot(`bruch-${name}-${jz}-nah`);
    await cam({ x: B.x, z: B.z, dist: 13, az: -0.5, tilt: -0.12 }); await shot(`bruch-${name}-${jz}-ganz-nah`);
    await cam({ x: B.x, z: B.z - 0.5, dist: 22, az: Math.PI + 0.4 }); await shot(`bruch-${name}-${jz}-hinten`);
    await cam({ x: B.x, z: B.z, dist: 62, az: 0.3 }); await shot(`bruch-${name}-${jz}-spiel`);
    if (B.hit) { await ev(B => { const b = ALM.Sim.getB(B.id); for (let i = 0; i < 9000; i++) { ALM.Sim.update(1 / 30); const a = ALM.Sim.crewOf(b).find(a => a.anim === 'chop' || a.anim === 'gather' || a.anim === 'work'); if (a && i > 30) { B.hit = [a.x, a.z]; break; } } return B.hit; }, B).then(h => { if (h) B.hit = h; });
      await cam({ x: (B.hit[0] + B.x) / 2, z: (B.hit[1] + B.z) / 2, dist: Math.max(20, Math.hypot(B.hit[0] - B.x, B.hit[1] - B.z) * 2.2), az: az0 }); await shot(`bruch-${name}-${jz}-brecher`); }
  };

  // ================================ Alm ================================
  await start('klein');
  const s = await sites(); console.log(q, 'Bauplätze Alm:', JSON.stringify(s));
  // ---- Ring ums Almhaus: Holz → Mischzustand → Stein, Tor in der Südseite
  const R = await ev(() => { const { Sim } = ALM, S = Sim.S, o = { free: true, instant: true }, x0 = -21, x1 = 5, z0 = -15, z1 = 9;
    for (const [a, b, c, d] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) Sim.kampf.buildLine('palisade', a, b, c, d, o);
    const zs = Sim.X.snap(z1), m = S.buildings.filter(b => b.type === 'palisade' && Math.abs(b.z - zs) < 0.1).sort((p, q) => Math.abs(p.x + 3) - Math.abs(q.x + 3))[0];
    Sim.demolish(m.id); const t = Sim.place('tor', m.x, m.z, 0, o); for (let i = 0; i < 30; i++) Sim.update(1 / 30);
    return { tor: t.id, x: t.x, z: t.z, n: S.buildings.filter(b => b.type === 'palisade').length }; });
  console.log(q, 'Ring:', JSON.stringify(R));
  const stufe = (ids, lvl) => ev(([ids, lvl]) => { for (const id of ids) { const b = ALM.Sim.getB(id); b.lvl = lvl; delete b.up; ALM.Bus.emit('building:upgraded', b); } for (let i = 0; i < 6; i++) ALM.Sim.update(1 / 30); }, [ids, lvl]);
  const torBilder = async art => {
    await cam({ x: R.x, z: R.z, dist: 11, az: 0, tilt: -0.2 }); await shot(`tor-${art}-vorn`);
    await cam({ x: R.x, z: R.z, dist: 12, az: 0.75, tilt: -0.1 }); await shot(`tor-${art}-schraeg`);
    await cam({ x: R.x, z: R.z, dist: 12, az: Math.PI - 0.5, tilt: -0.1 }); await shot(`tor-${art}-innen`);
    await cam({ x: R.x, z: R.z - 6, dist: 60, az: 0.35 }); await shot(`tor-${art}-uebersicht`);
  };
  const torOffen = () => ev(id => { const o = ALM.Gfx.buildingObj(id), v = o && o.g.userData.torOffen; return v === undefined ? null : v; }, R.tor);
  await torBilder('holz-offen');
  // Mischzustand: die Südseite links vom Tor und die Westseite aus Stein, der Rest Holz
  const halb = await ev(() => ALM.Sim.S.buildings.filter(b => b.type === 'palisade' && ((Math.abs(b.z - 9) < 1.2 && b.x < -6) || (b.x < -20 && b.z > -4))).map(b => b.id));
  await stufe(halb, 1);
  await cam({ x: -8, z: -1, dist: 60, az: 0.35 }); await shot('ring-misch-uebersicht');
  await cam({ x: -8, z: 9, dist: 13, az: 0.3, tilt: -0.1 }); await shot('ring-misch-uebergang');
  await cam({ x: -21, z: 9, dist: 14, az: -0.7, tilt: -0.05 }); await shot('ring-misch-ecke-stein');
  await cam({ x: -21, z: -4, dist: 13, az: -1.2, tilt: -0.1 }); await shot('ring-misch-uebergang-west');
  await cam({ x: -8, z: 9, dist: 13, az: Math.PI + 0.3, tilt: -0.1 }); await shot('ring-misch-uebergang-innen');
  // Steintor zwischen Holz (rechts) und Stein (links)
  await stufe([R.tor], 1); await page.waitForTimeout(300);
  await cam({ x: R.x, z: R.z, dist: 13, az: 0.2, tilt: -0.1 }); await shot('ring-misch-steintor-zwischen-holz-und-stein');
  // ganzer Ring aus Stein
  await stufe(await ev(() => ALM.Sim.S.buildings.filter(b => b.type === 'palisade').map(b => b.id)), 1);
  await torBilder('stein-offen');
  const offen = await torOffen(); if (offen !== null) check(offen > 0.5, 'Steintor steht offen, solange kein Feind in der Nähe ist');
  check((await ev(id => (ALM.Gfx.floaters(id) || []).length, R.tor)) === 0, 'am Steintor schwebt nichts');
  await cam({ x: 5, z: 9, dist: 16, az: -0.7, tilt: -0.05 }); await shot('ring-stein-ecke');
  await cam({ x: -8, z: -1, dist: 60, az: 0.35 }); await shot('ring-stein-uebersicht');
  // Feinde vor dem Tor: es geht zu
  await ev(R => { const f = ALM.Sim.kampf.spawn('wolf', 2, { x: R.x + 3, z: R.z + 16 }); void f; }, R);
  await page.waitForTimeout(2500);
  const zu = await torOffen(); if (zu !== null) check(zu < 0.1, 'Steintor ist geschlossen, wenn Feinde davor stehen');
  await torBilder('stein-zu');
  await stufe([R.tor], 0); await page.waitForTimeout(2000); await cam({ x: R.x, z: R.z, dist: 11, az: 0, tilt: -0.2 }); await shot('tor-holz-zu-vorn'); await cam({ x: R.x, z: R.z, dist: 12, az: 0.75, tilt: -0.1 }); await shot('tor-holz-zu-schraeg');
  await ev(() => { const S = ALM.Sim.S; S.foes.length = 0; });

  // ---- Schadensreihe: je Stufe  Wand Wand Tor Wand Wand, vorn Stein, dahinter Holz
  const D = await ev(STUFEN => { const { Sim, Terrain: T } = ALM, S = Sim.S, o = { free: true, instant: true }, n = STUFEN.length * 5, CL = 2;
    let best = null;   // ebenste freie Doppelreihe suchen
    for (let z = 20; z <= T.PLAY_R - 14; z += 2) for (let x = -T.PLAY_R + 10; x <= T.PLAY_R - 10 - n * CL; x += 2) {
      let ok = true, lo = 1e9, hi = -1e9;
      for (const dz of [0, 8]) for (let i = 0; i < n && ok; i++) { const px = x + i * CL, pz = z + dz; if (!Sim.canPlace('palisade', px, pz, 0).ok || Sim.canPlace('palisade', px, pz, 0).trees) ok = false; const h = T.h(px, pz); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (ok && (!best || hi - lo < best.d)) best = { x, z, d: hi - lo };
    }
    if (!best) return null;
    const rows = [];
    for (const [dz, lvl] of [[0, 1], [8, 0]]) { const row = [];
      for (let i = 0; i < n; i++) { const g = i % 5 === 2, b = Sim.place(g ? 'tor' : 'palisade', best.x + i * CL, best.z + dz, 0, o); if (!b) continue; if (lvl) b.lvl = lvl; const hp = STUFEN[Math.floor(i / 5)]; if (hp < 1) b.hp = hp; row.push(b.id); }
      rows.push(row); }
    for (let i = 0; i < 20; i++) Sim.update(1 / 30);
    for (const row of rows) for (const id of row) { const b = Sim.getB(id); if (b.lvl) ALM.Bus.emit('building:upgraded', b); if (b.hp < 1) ALM.Bus.emit('building:damaged', b, 'probe'); }
    for (let i = 0; i < 6; i++) Sim.update(1 / 30);
    return { x: best.x, z: best.z, len: n * CL, d: best.d, tore: rows.map(r => r.filter(id => Sim.getB(id).type === 'tor')) }; }, STUFEN);
  console.log(q, 'Schadensreihe:', JSON.stringify(D));
  if (D) {
    const mx = D.x + D.len / 2 - 1;
    await page.waitForTimeout(600);
    await cam({ x: mx, z: D.z + 6, dist: 44, az: 0, tilt: -0.05 }); await shot('schaden-alle-stufen');
    await cam({ x: mx, z: D.z + 8, dist: 30, az: 0.25, tilt: -0.22 }); await shot('schaden-holz-reihe');
    await cam({ x: mx, z: D.z, dist: 34, az: 0.25, tilt: 0.25 }); await shot('schaden-stein-reihe');
    for (let i = 0; i < STUFEN.length; i++) {
      const cx = D.x + i * 10 + 4;
      await cam({ x: cx, z: D.z + 8, dist: 14, az: 0.35, tilt: -0.12 }); await shot(`schaden-holz-${i}-hp${Math.round(STUFEN[i] * 100)}`, 500);
      await cam({ x: cx, z: D.z, dist: 14, az: Math.PI - 0.35, tilt: -0.12 }); await shot(`schaden-stein-${i}-hp${Math.round(STUFEN[i] * 100)}`, 500);
    }
    await cam({ x: mx, z: D.z + 4, dist: 70, az: 0.35 }); await shot('schaden-spielentfernung');
    const fl = await ev(D => D.tore.flat().map(id => (ALM.Gfx.floaters(id) || []).length), D); check(fl.every(n => n === 0), 'an den beschädigten Toren schwebt nichts (' + fl.join(',') + ')');
  } else check(false, 'kein Platz für die Schadensreihe gefunden');

  // ---- Steinbruch: Lesesteine und Felsblöcke
  const brueche = {};
  for (const art of ['lese', 'fels']) {
    if (!s[art]) { check(false, 'kein Bauplatz für Standortart ' + art); continue; }
    const B = brueche[art] = await bruch(s[art]); console.log(q, 'Steinbruch', art, JSON.stringify(B));
    check(!!B && B.schwebt === 0, `Steinbruch (${art}) steht, nichts schwebt`); check(!!B && !!B.hit, `Steinbrecher (${art}) arbeiten`);
    if (B) await bruchBilder(art, B, 'sommer');
  }
  await winter();
  for (const art of ['lese', 'fels']) if (brueche[art]) await bruchBilder(art, brueche[art], 'winter');
  await cam({ x: -8, z: -1, dist: 60, az: 0.35 }); await shot('ring-stein-winter');
  await cam({ x: R.x, z: R.z, dist: 12, az: 0.75, tilt: -0.1 }); await shot('tor-holz-winter');
  if (D) { await cam({ x: D.x + D.len / 2 - 1, z: D.z + 4, dist: 36, az: 0.25, tilt: 0.2 }); await shot('schaden-reihen-winter'); }

  // ============================ Hochgebirge: Geröll ============================
  await start({ size: 'mittel', land: 'hochgebirge' });
  const sh = await sites(); console.log(q, 'Bauplätze Hochgebirge:', JSON.stringify(sh));
  if (sh.geroell) {
    const B = await bruch(sh.geroell); console.log(q, 'Steinbruch geroell', JSON.stringify(B));
    check(!!B && B.schwebt === 0, 'Steinbruch (geroell) steht, nichts schwebt'); check(!!B && !!B.hit, 'Steinbrecher (geroell) arbeiten');
    if (B) { await bruchBilder('geroell', B, 'sommer'); await winter(); await bruchBilder('geroell', B, 'winter'); }
  } else check(false, 'kein Bauplatz am Geröllfeld');
  // Vorschaubild der Bauleiste (immer schneefrei) – zeigt das Modell ohne Gelände
  await page.context().close();
}

for (const q of qArg === 'beide' ? ['high', 'low'] : [qArg]) await lauf(q);
console.log(errors ? `${errors} Konsolenmeldung(en)` : 'keine Konsolenfehler', '·', fails ? `${fails} Prüfung(en) fehlgeschlagen` : 'alle Prüfungen bestanden');
await browser.close();
if (errors || fails) process.exitCode = 1;
