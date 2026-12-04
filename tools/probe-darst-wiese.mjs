// Sichtprüfung „Wiese, Anzeigen, Kleinigkeiten“ im Browser:
//   node tools/probe-darst-wiese.mjs <ausgabeordner> [qualität=high] [teile=gras,kampf,rauch] [perf]
// gras   Große Karte, feste Kameramitte, Entfernung in 3-m-Schritten über jede frühere Schwelle des Grasfensters (165 / 206 / 258 m)
//        hinaus und wieder herein, je Schritt ein Bild. Gemessen wird bei stehender Kamera (205 m): Nur die Entfernung, nach der sich das
//        Grasfenster richtet, läuft durch – der mittlere Bildunterschied je Schritt (0…255) zeigt einen Sprung im Muster als Ausreißer.
//        Dazu Nahaufnahmen der Wiese und ein Filmstreifen einer Zoomfahrt.
// kampf  Wehrleute gegen Wölfe im Winter an der Palisade (Mission „Der harte Winter“): Lebensbalken über Feinden (auch hinter Bäumen),
//        verwundeten Wehrleuten und Untoten in der Nähe, Halbtotale und Totale; dazu die Einstellung aus dem Trailer, in der die Tränke
//        der Weide als „Kasten“ über einem Wolf steht, und die Tränke von der Seite.
// rauch  Kamera dicht an rauchenden Kaminen, Rauch unmittelbar vor der Linse, ein Brand; dazu verwundetes Vieh auf der Sommerweide.
// perf   (viertes Argument) misst zusätzlich die Bildrate ohne VSync auf „low“ und „high“ an fünf Kameraentfernungen der großen Karte;
//        „nur“ statt „perf“ lässt die Bildfolgen weg und misst allein.
// Umgebungsvariable ALM_HTML=<pfad>: einen anderen Build laden (Vorher-Vergleich).
// Meldet Konsolenfehler und endet dann mit Fehlercode.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const [out = '.', q = 'high', teile = 'gras,kampf,rauch', perf = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const want = k => teile.split(',').includes(k);
const args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
if (perf) args.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
const seen = new Set(); let errors = 0;
const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 } });
const page = await ctx.newPage(); page.setDefaultTimeout(20000);
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + (process.env.ALM_HTML || fileURLToPath(new URL('../index.html', import.meta.url))) + '?q=' + q);   // ALM_HTML: anderer Build (Vorher-Vergleich)
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(800);
const ev = (fn, arg) => page.evaluate(fn, arg);
const hud = on => ev(on => { let s = document.getElementById('probe-nohud'); if (!s) { s = document.createElement('style'); s.id = 'probe-nohud'; document.head.appendChild(s); } s.textContent = on ? '' : 'body > *:not(canvas), #ui, #hud { visibility: hidden !important; } canvas { visibility: visible !important; }'; }, on);
const shot = async (n, wait = 700) => { await page.waitForTimeout(wait); const buf = await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); return buf; };
const cam = o => ev(o => { const C = ALM.Gfx.Cam; C.set(o, true); if (o.pitchTilt !== undefined) { C.ttilt = C.tilt = o.pitchTilt; } }, o);
const start = async (id, opt) => { await ev(([id, opt]) => ALM.Game.startMission(id, opt), [id, opt]); await page.waitForFunction(() => ALM.Game.state === 'game'); await page.waitForTimeout(1200); await ev(() => { while (ALM.UI.dialogOpen()) ALM.UI.nextDialog(); }); };
const sim = sec => ev(sec => { for (let i = 0; i < sec * 30; i++) ALM.Sim.update(1 / 30); }, sec);
const quiet = h => ev(h => { const S = ALM.Sim.S; S.clock = h; S.weather.kind = 'clear'; S.weather.rain = 0; S.weather.dark = 0; if (S.weather.t !== undefined) S.weather.t = 600; }, h);
const measure = () => ev(() => new Promise(res => { let n = 0, worst = 0, lt = performance.now(); const t0 = lt; const f = () => { const t = performance.now(); worst = Math.max(worst, t - lt); lt = t; n++; if (t - t0 > 4000) res({ fps: n / 4, worst }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
// mittlerer Unterschied zweier Bilder (0…255) im Ausschnitt der Wiese (untere zwei Drittel)
const cmp = await ctx.newPage(); await cmp.setContent('<canvas id=c></canvas>');
const diff = (a, b) => cmp.evaluate(async ([a, b]) => {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; });
  const [A, B] = await Promise.all([load(a), load(b)]), c = document.getElementById('c'); c.width = A.width; c.height = A.height; const g = c.getContext('2d', { willReadFrequently: true });
  const y0 = Math.floor(A.height / 3), h = A.height - y0;
  g.drawImage(A, 0, 0); const p = g.getImageData(0, y0, A.width, h).data; g.drawImage(B, 0, 0); const r = g.getImageData(0, y0, A.width, h).data;
  let s = 0; for (let i = 0; i < p.length; i += 4) s += Math.abs(p[i] - r[i]) + Math.abs(p[i + 1] - r[i + 1]) + Math.abs(p[i + 2] - r[i + 2]);
  return s / (p.length / 4 * 3);
}, [a.toString('base64'), b.toString('base64')]);

// ================================ Gras ================================
if (want('gras')) {
  await start('endlos', { season: 'sommer', map: 'gross' });
  await ev(() => ALM.Game.setSpeed(0)); await quiet(11); await hud(false);
  const C0 = { x: 30, z: 40, az: 0.5 };
  if (perf !== 'nur') {
  // Nahaufnahmen: die Wiese selbst darf sich nicht verschlechtern
  for (const d of [18, 45, 90, 140]) { await cam({ ...C0, dist: d }); await shot(`gras-nah-${String(d).padStart(3, '0')}`); }
  // über jede Schwelle hinweg, hinaus und wieder herein (Nachlauf)
  const folge = [];
  for (const [name, a, b] of [['s1', 153, 177], ['s2', 194, 218], ['s3', 246, 261]]) for (let d = a; d <= b; d += 3) folge.push([name, d, 'aus']);
  for (let d = 261; d >= 228; d -= 3) folge.push(['s3', d, 'ein']);
  for (let d = 204; d >= 180; d -= 3) folge.push(['s2', d, 'ein']);
  for (let d = 164; d >= 140; d -= 3) folge.push(['s1', d, 'ein']);
  await cam({ ...C0, dist: 150 }); await page.waitForTimeout(1500);
  let prev = null, pk = '', pd = 0; const rows = [];
  for (const [name, d, dir] of folge) {
    await cam({ ...C0, dist: d }); const buf = await shot(`gras-${name}-${dir}-${d}`, 900);
    if (prev && pk === name + dir) { const v = await diff(prev, buf); rows.push([name, dir, pd, d, v]); }
    prev = buf; pk = name + dir; pd = d;
  }
  // Ruhebild: gleiche Stelle zweimal (Wind, Wolkenschatten) als Vergleichsmaß
  await cam({ ...C0, dist: 200 }); const r1 = await shot('gras-ruhe-a', 900), r2 = await shot('gras-ruhe-b', 900);
  console.log('Bildunterschied in Ruhe (gleiche Kamera, 0,9 s später):', (await diff(r1, r2)).toFixed(2));
  console.log('Bildunterschied je 3-m-Zoomschritt (Schwellen bei 165 / 206 / 258 m, zurück bei 152 / 190 / 237 m):');
  for (const [name, dir, a, b, v] of rows) console.log('  ', name, dir.padEnd(3), String(a).padStart(3), '→', String(b).padStart(3), v.toFixed(2).padStart(6), '#'.repeat(Math.round(v * 2)));
  for (const k of ['s1aus', 's2aus', 's3aus', 's1ein', 's2ein', 's3ein']) { const l = rows.filter(r => r[0] + r[1] === k).map(r => r[4]).sort((a, b) => a - b); if (l.length > 2) console.log('   ', k, 'größter Schritt / Median:', (l[l.length - 1] / l[Math.floor(l.length / 2)]).toFixed(2)); }
  // Dasselbe bei stehender Kamera (205 m): nur die Entfernung, nach der sich das Grasfenster richtet, läuft durch – so zeigt der
  // Bildunterschied allein, was sich an Halmen und Blumen tut (ohne die Kamerafahrt, die sonst alles überdeckt).
  const fest = await ev(() => { const W = ALM.GfxWorld; if (!W) return false; if (!W.__u) { W.__u = W.update; W.update = (dt, f, wet, d) => W.__u(dt, f, wet, window.__gd || d); } return true; });
  if (fest) {
    await cam({ ...C0, dist: 205 }); const fr = []; let pb = null, pg = 0;
    for (let g = 150; g <= 264; g += 3) { await ev(g => { window.__gd = g; }, g); const buf = await shot(`gras-fest-${g}`, 500); if (pb) fr.push([pg, g, await diff(pb, buf)]); pb = buf; pg = g; }
    await ev(() => { window.__gd = 0; });
    console.log('Stehende Kamera (205 m), Bildunterschied je 3 m „Gras-Entfernung“:');
    for (const [a, b, v] of fr) console.log('  ', String(a).padStart(3), '→', String(b).padStart(3), v.toFixed(2).padStart(6), '#'.repeat(Math.round(v * 3)));
    const l = fr.map(r => r[2]).sort((a, b) => a - b); console.log('   größter Schritt', l[l.length - 1].toFixed(2), '· Median', l[l.length >> 1].toFixed(2), '· Verhältnis', (l[l.length - 1] / l[l.length >> 1]).toFixed(2));
  } else console.log('ALM.GfxWorld nicht freigegeben – Messung bei stehender Kamera entfällt');
  // stetiger Zoom als Filmstreifen: während die Kamera herausfährt (weicher Nachlauf der Kamera) alle 120 ms ein Bild
  await cam({ ...C0, dist: 196 }); await page.waitForTimeout(1200);
  await ev(() => ALM.Gfx.Cam.set({ dist: 216 })); for (let i = 0; i < 8; i++) { await page.screenshot({ path: `${out}/gras-fahrt-${i}.png` }); await page.waitForTimeout(110); }
  }
  if (perf) {
    for (const ql of ['low', 'high']) { await ev(ql => ALM.Gfx.setQuality(ql), ql); await page.waitForTimeout(1500);
      for (const d of [60, 160, 200, 230, 258]) { await cam({ ...C0, dist: d }); await page.waitForTimeout(600); const r = await measure(); console.log('perf', ql.padEnd(5), 'Entfernung', String(d).padStart(3), 'fps', r.fps.toFixed(1).padStart(6), 'längster Frame', r.worst.toFixed(0) + ' ms', JSON.stringify(await ev(() => ALM.Gfx.info()))); } }
    await ev(q => ALM.Gfx.setQuality(q), q);
  }
  await hud(true);
}

// ================================ Kampf ================================
if (want('kampf')) {
  await start('harterwinter');
  await quiet(11); await sim(40); await quiet(11);
  const info = await ev(() => { const { Sim } = ALM, S = Sim.S, K = Sim.kampf; S.res.munition = Math.max(S.res.munition || 0, 60);
    K.alarm(); for (let i = 0; i < 180; i++) Sim.update(1 / 30);
    K.order(K.wehr().map(a => a.id), { move: [22, -14] }); for (let i = 0; i < 3000 && !K.wehr().every(a => Math.hypot(a.x - 22, a.z + 14) < 9); i++) Sim.update(1 / 30);
    K.spawn('wolf', 7, { x: 44, z: -36, quiet: true }); for (let i = 0; i < 135; i++) Sim.update(1 / 30);
    for (const c of S.cows.slice(0, 2)) if (c.state !== 'inStall') c.hp = 0.5;
    K.foes().forEach((e, i) => { e.hp = e.max * [1, 0.6, 0.15, 0.9, 0.4, 1, 0.75][i % 7]; });   // auch fast leere Balken: der dunkle Grund muss auf Schnee zu sehen sein
    const f = K.foes(), w = K.wehr(); let x = 0, z = 0; for (const e of f) { x += e.x; z += e.z; } x /= f.length || 1; z /= f.length || 1; let wx = 0, wz = 0; for (const e of w) { wx += e.x; wz += e.z; }
    return { season: S.season, wehr: w.length, foes: f.map(e => [Math.round(e.x), Math.round(e.z), +(e.hp / e.max).toFixed(2)]), mx: (x + wx / (w.length || 1)) / 2, mz: (z + wz / (w.length || 1)) / 2, hurt: S.agents.filter(a => a.hp !== undefined).length, cows: S.cows.filter(c => c.hp !== undefined).length }; });
  console.log('Kampfszene:', JSON.stringify(info));
  await ev(() => ALM.Game.setSpeed(0)); await hud(false);
  for (const [n, d, az] of [['nah', 17, 1.25], ['nah2', 22, 0.9], ['mittel', 45, 0.6], ['weit', 90, 0.6], ['totale', 160, 0.6]]) { await cam({ x: info.mx, z: info.mz, dist: d, az }); await shot('kampf-' + n); }
  // ein einzelner Wolf formatfüllend
  const w0 = await ev(() => { const f = ALM.Sim.kampf.foes()[0]; return f && [f.x, f.z]; });
  if (w0) { await cam({ x: w0[0], z: w0[1], dist: 14, az: 1.0 }); await shot('kampf-wolf-gross'); }
  // Das Standbild aus dem Trailer: flache Kamera (Neigung 0,4), ein Wolf läuft vor der Tränke der Weide vorbei – steht der „Kasten“ über ihm?
  const tr = await ev(() => { const { Sim, Gfx } = ALM, S = Sim.S, w = S.buildings.filter(b => b.type === 'weide').sort((p, q) => Math.hypot(p.x - 33, p.z + 24) - Math.hypot(q.x - 33, q.z + 24))[0], f = Sim.kampf.foes(); if (!w || f.length < 2) return null;
    const t = Sim.localToWorld(w, 5.5, -3.5), az = 0.9; f[0].x = t[0] + Math.sin(az) * 3.2; f[0].z = t[1] + Math.cos(az) * 3.2; f[0].hp = f[0].max * 0.55; f[1].x = t[0] + Math.sin(az) * 5 + 3; f[1].z = t[1] + Math.cos(az) * 5 - 2;
    const k = { x: f[0].x, z: f[0].z, dist: 20, az, pitch: 0.4, lift: 1 }; Gfx.Cam.cine = { t: 0, dur: 1e9, keys: [k, k] }; return { weide: [w.x, w.z, w.lvl || 0], trog: t }; });
  console.log('Trailer-Einstellung an der Tränke:', JSON.stringify(tr));
  if (tr) { await shot('kampf-trog-trailer', 1200); await ev(() => { const C = ALM.Gfx.Cam, k = C.cine.keys[0]; k.dist = 12; k.pitch = 0.3; k.az = -0.7; }); await shot('kampf-trog-seite', 1200); await ev(() => { ALM.Gfx.Cam.cine = null; }); }
  // Verwundete Wehrleute (einer liegt am Boden) neben unversehrten
  const st = await ev(() => { const S = ALM.Sim.S, K = ALM.Sim.kampf, w = K.wehr(); w.slice(0, 3).forEach((a, i) => { a.hp = [0.25, 0.5, 0.8][i]; }); let x = 0, z = 0; for (const e of w) { x += e.x; z += e.z; } return { x: x / (w.length || 1), z: z / (w.length || 1), hurt: S.agents.filter(a => a.hp !== undefined).map(a => +a.hp.toFixed(2)) }; });
  console.log('Verwundete:', JSON.stringify(st));
  // Blickrichtung suchen, aus der kein Gebäude die Verwundeten verdeckt (sonst zeigt die Nahaufnahme nur ein Hausdach)
  let az = 0.9, frei = -1;
  for (let k = 0; k < 12 && frei < 3; k++) { const a = 0.9 + k * Math.PI / 6; await cam({ x: st.x, z: st.z, dist: 18, az: a }); await page.waitForTimeout(250);
    const n = await ev(() => { const { Sim, Gfx } = ALM, c = Gfx.camera, rc = new THREE.Raycaster(), p = new THREE.Vector3(), objs = Sim.S.buildings.map(b => Gfx.buildingObj(b.id)).filter(Boolean).map(o => o.g); c.updateMatrixWorld(); let n = 0;
      for (const a of Sim.kampf.wehr().slice(0, 3)) { const h = Gfx.agentObj(a.id); if (!h) continue; p.set(a.x, h.root.position.y + 1.6, a.z); const d = p.distanceTo(c.position); rc.set(c.position, p.sub(c.position).normalize()); rc.far = d - 0.5; if (!rc.intersectObjects(objs, true).length) n++; }
      return n; });
    if (n > frei) { frei = n; az = a; } }
  console.log('Verwundete: Blickrichtung', az.toFixed(2), '– frei sichtbar', frei, 'von 3');
  await cam({ x: st.x, z: st.z, dist: 18, az }); await shot('kampf-verwundet-nah'); await cam({ x: st.x, z: st.z, dist: 60, az }); await shot('kampf-verwundet-mittel'); await cam({ x: st.x, z: st.z, dist: 150, az }); await shot('kampf-verwundet-totale');
  // dieselbe Nahaufnahme bei Nacht: der helle Saum der Balken darf nicht gleißen
  await quiet(23.5); await cam({ x: st.x, z: st.z, dist: 18, az }); await shot('kampf-verwundet-nacht', 2500); await quiet(11); await page.waitForTimeout(1500);
  // Untote (Easter Egg) tragen dieselben Balken
  const zo = await ev(() => { const Z = ALM.Sim.zombie, S = ALM.Sim.S; if (!Z || !Z.wave) return null; Z.wave(3, { x: 6, z: 30, day: true, quiet: true }); for (let i = 0; i < 150; i++) ALM.Sim.update(1 / 30); (S.zombies || []).forEach((u, i) => { u.hp = u.max * [0.7, 0.35, 0.9][i % 3]; }); const u = (S.zombies || [])[0]; return u ? [u.x, u.z, S.zombies.length] : null; });
  if (zo) { await cam({ x: zo[0], z: zo[1], dist: 18, az: 0.4 }); await shot('kampf-untote-nah'); await cam({ x: zo[0], z: zo[1], dist: 70, az: 0.4 }); await shot('kampf-untote-weit'); }
  await hud(true);
}

// ================================ Rauch ================================
if (want('rauch')) {
  await start('endlos', { season: 'sommer', map: 'klein' });
  await quiet(18.5);
  const b = await ev(() => { const { Sim, Gfx } = ALM, S = Sim.S; Object.assign(S.res, { bretter: 600, taler: 600, proviant: 2000 });
    if (!S.buildings.some(b => b.type === 'sennerei')) Sim.place('sennerei', 13, 1, 0, { free: true, instant: true });
    for (let i = 0; i < 300; i++) Sim.update(1 / 30);
    const l = S.buildings.filter(b => b.prog >= 1 && Gfx.buildingObj(b.id) && (Gfx.buildingObj(b.id).g.userData.smoke || []).length).map(b => ({ id: b.id, type: b.type, x: b.x, z: b.z }));
    return l.find(b => b.type === 'sennerei') || l[0]; });
  console.log('Rauch an:', JSON.stringify(b));
  await hud(false);
  const puff = n => ev(([b, n]) => { const { Gfx } = ALM, o = Gfx.buildingObj(b.id), v = new THREE.Vector3(); for (let k = 0; k < n; k++) for (const p of o.g.userData.smoke) { v.set(p[0], p[1], p[2]); o.g.localToWorld(v); Gfx.smoke(v.x, v.y, v.z, 1.2); } }, [b, n]);
  // dichter Rauch wie bei laufendem Betrieb: 6 s lang nachlegen, dann Bilder aus verschiedenen Nähen
  const fuellen = async () => { for (let i = 0; i < 40; i++) { await puff(1); await page.waitForTimeout(150); } };
  for (const [n, d, az, tilt] of [['nah-14', 14, 0.5, -0.24], ['nah-14b', 14, 2.6, -0.24], ['nah-20', 20, 0.5, -0.2], ['mittel-40', 40, 0.5, 0], ['weit-90', 90, 0.5, 0]]) {
    await cam({ x: b.x, z: b.z, dist: d, az, pitchTilt: tilt }); await fuellen(); await shot('rauch-' + n, 100);
  }
  // Rauch dicht vor der Linse (wie der Kamin eines Hauses im Vordergrund): Ballen steigen 3 bis 6 m vor der Kamera durchs Bild
  await cam({ x: b.x, z: b.z, dist: 30, az: 0.5, pitchTilt: -0.2 }); await page.waitForTimeout(400);
  for (let i = 0; i < 45; i++) { await ev(() => { const { Gfx } = ALM, c = Gfx.camera, f = new THREE.Vector3(); c.getWorldDirection(f); for (const [d, s] of [[4, -0.6], [6.5, 0.9]]) { const p = c.position.clone().addScaledVector(f, d); f.y = 0; Gfx.smoke(p.x + f.z * s * 2, p.y - 2.6, p.z - f.x * s * 2, 1.2); c.getWorldDirection(f); } }); await page.waitForTimeout(130); }
  await shot('rauch-vor-der-linse', 100);
  // verwundetes Vieh auf der Sommerweide
  await quiet(11);
  const cw = await ev(() => { const { Sim } = ALM, S = Sim.S, o = { free: true, instant: true }; S.res.taler += 900;
    if (!S.buildings.some(b => b.type === 'weide')) Sim.place('weide', 30, -24, 0, o); let st = S.buildings.find(b => b.type === 'stall'); if (!st) { Sim.place('stall', 28, -8, 0, o); st = S.buildings.find(b => b.type === 'stall'); }
    for (let i = S.cows.length; i < 3 && st; i++) Sim.buyCow(st.id); for (let i = 0; i < 1500 && !S.cows.some(c => c.state !== 'inStall'); i++) Sim.update(1 / 30); for (let i = 0; i < 300; i++) Sim.update(1 / 30);
    const l = S.cows.filter(c => c.state !== 'inStall'); l.forEach((c, i) => { if (i < 3) c.hp = [0.3, 0.6, 0.85][i]; }); return l[0] && [l[0].x, l[0].z, l.length]; });
  if (cw) { await ev(() => ALM.Game.setSpeed(0)); await cam({ x: cw[0], z: cw[1], dist: 18, az: 0.4 }); await shot('balken-kuh-nah'); await cam({ x: cw[0], z: cw[1], dist: 80, az: 0.4 }); await shot('balken-kuh-weit'); await ev(() => ALM.Game.setSpeed(1)); }
  else console.log('keine Kuh auf der Weide – Viehbalken nicht im Bild');
  // Brand: dichter Schadensrauch
  const br = await ev(b => { const E = ALM.Sim.events; if (!E || !E.ignite) return false; E.ignite(b.id); for (let i = 0; i < 240; i++) ALM.Sim.update(1 / 30); return true; }, b);
  if (br) { for (const [n, d] of [['brand-nah', 16], ['brand-mittel', 45]]) { await cam({ x: b.x, z: b.z, dist: d, az: 0.5, pitchTilt: -0.2 }); await page.waitForTimeout(5000); await shot('rauch-' + n, 100); } }
  await hud(true);
}

await browser.close();
console.log(errors ? `FEHLER: ${errors} Konsolenmeldungen` : 'keine Konsolenfehler');
process.exit(errors ? 1 : 0);
