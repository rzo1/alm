// Sichtprüfung der Seilschaft (Issue #1) im Browser: node tools/probe-seilschaft.mjs <ausgabeordner> [qualität]
// Endlosspiel im Hochgebirge, auf der Bergalm und auf der gewöhnlichen Alm: Gasthaus, Bergführer, Klettersteig und Gipfelkreuz stehen;
// drei Gipfelgeher brechen auf. Bilder vom Anseilen am Einstieg, von der Seilschaft im Fels, am Grat, am Gipfelkreuz und im Abstieg,
// dazu ein Verstiegener abseits des Steigs und seine Bergung am Seil. Geprüft wird nebenbei, dass Gäste und Führer am Berg wirklich
// gezeichnet werden (sichtbare Figuren auf Geländehöhe, Seilstücke zwischen ihnen) und dass ein Gast am Berg anwählbar ist.
// Jeder Konsolenfehler ist ein Fehlschlag (Exit-Code 1).
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const [out = '.', q = 'high'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); page.setDefaultTimeout(20000);
const seen = new Set(); let errors = 0;
const fail = t => { errors++; console.log('[FEHLER]', t); };
page.on('console', m => { if (m.type() !== 'error' && m.type() !== 'warning') return; const t = m.text().slice(0, 600); if (seen.has(t)) return; seen.add(t); errors++; console.log('[' + m.type() + ']', t); });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
await page.goto('file://' + fileURLToPath(new URL('../index.html', import.meta.url)) + '?q=' + q);
await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = async (n, wait = 900) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const ui = on => ev(on => { document.getElementById('ui').style.display = on ? '' : 'none'; }, on);
// Spiel anhalten (Tempo 0) und von Hand vorspulen, damit Bild und Zustand zusammenpassen
const until = (cond, max = 1500) => ev(([cond, max]) => { const f = new Function('S', 'G', 'return ' + cond); let t = 0; for (; t < max; t += 1 / 30) { ALM.Sim.update(1 / 30); if (f(ALM.Sim.S, ALM.Sim.gaeste)) return +t.toFixed(1); } return -1; }, [cond, max]);
// Kamera auf den Führer (oder einen Punkt): Blick von der Talseite, damit man den Hang sieht
const look = (dist, az, tilt, wer = 'f') => ev(([dist, az, tilt, wer]) => {
  const S = ALM.Sim.S, a = wer === 'f' ? ALM.Sim.getA(S.schafe.guide) : S.guests.find(g => g.id === wer);
  ALM.Gfx.Cam.set({ x: a.x, z: a.z, dist, az, tilt }, true);
}, [dist, az, tilt, wer]);
// Was wird gezeichnet? Führer und Gäste am Berg: sichtbar, auf Geländehöhe; dazu die Seilstücke in der Szene
const sicht = () => ev(() => {
  const S = ALM.Sim.S, T = ALM.Terrain, f = ALM.Sim.getA(S.schafe.guide), fo = f && ALM.Gfx.agentObj(f.id), sc = ALM.Gfx.scene; let seile = 0, fig = 0, schweb = 0;
  sc.traverse(o => { if (o.isMesh && o.visible && o.geometry && o.geometry.type === 'CylinderGeometry' && o.parent === sc && Math.abs(o.scale.x - 1) < 1e-6 && o.scale.y > 0.3 && o.scale.y < 9 && o.geometry.parameters.radiusTop < 0.05) seile++; });
  const am = S.guests.filter(g => g.kl);
  for (const o of sc.children) { if (!o.visible || !o.isObject3D || o.isMesh) continue; for (const g of am) if (Math.hypot(o.position.x - g.x, o.position.z - g.z) < 0.05) { fig++; if (Math.abs(o.position.y - T.h(g.x, g.z)) > 0.6) schweb++; break; } }
  return { amBerg: am.length, figuren: fig, schweben: schweb, seile, fuehrer: !!(fo && fo.root.visible), fy: fo ? +(fo.root.position.y - T.h(f.x, f.z)).toFixed(2) : null, draussen: f ? !T.inPlay(f.x, f.z) : null, status: f && f.status };
});
const pruefe = async (wo, seile) => {
  await page.waitForTimeout(400); const s = await sicht(); console.log('  ' + wo + ':', JSON.stringify(s));
  if (s.figuren < s.amBerg) fail(`${wo}: nur ${s.figuren} von ${s.amBerg} Gästen am Berg werden gezeichnet`);
  if (s.schweben) fail(`${wo}: ${s.schweben} Gäste stehen nicht auf dem Gelände`);
  if (!s.fuehrer || Math.abs(s.fy) > 0.6) fail(`${wo}: der Führer ist nicht zu sehen oder steht nicht auf dem Gelände (${s.fy})`);
  if (seile !== undefined && s.seile !== seile) fail(`${wo}: ${s.seile} Seilstücke statt ${seile}`);
  return s;
};

async function szene(name, map, steig = true) {
  await ev(map => ALM.Game.startMission('endlos', { season: 'sommer', map }), map);
  await page.waitForFunction(() => ALM.Game.state === 'game' && ALM.Sim.S.mode === 'endless'); await page.waitForTimeout(900);
  const info = await ev(steig => {
    const { Sim, Terrain: T } = ALM, S = Sim.S;
    S.clock = 10.5; Sim.setWeather('clear', 99999); S.frozenClock = true; Sim.events.random(false); S.berg.wsGap = 1e9; Sim.gaeste.enable(false); ALM.Game.setSpeed && ALM.Game.setSpeed(0);
    Object.assign(S.res, { bretter: 900, taler: 900, proviant: 3000, eisen: 60, bergzeug: 0, kaese: 300, sirup: 300 });
    const spot = (type, cx, cz) => { for (let r = 0; r < 70; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (Sim.canPlace(type, x, z, 0, { ignoreAlm: true }).ok) return [x, z]; } return null; };
    if (!S.buildings.some(b => b.type === 'wirtshaus')) { const p = spot('wirtshaus', 4, 34); Sim.place('wirtshaus', p[0], p[1], 0, { free: true, instant: true }); }
    for (let i = 0; i < 90; i++) Sim.update(1 / 20);
    if (steig) for (const s of Sim.berg.segments()) if (s.klettern) (S.berg.seg[s.id] || (S.berg.seg[s.id] = { s: {}, job: null })).s.seil = 1;
    S.berg.kreuz.st = 5; S.berg.kreuz.hp = 1; ALM.Bus.emit('berg:kreuz', Sim.berg.kreuz());
    const f = Sim.X.addAgent({ name: 'Korbinian', look: 'knecht', x: 6, z: 40 }); Sim.schafe.setGuide(f.id);
    const gs = Sim.gaeste.spawn(3, { goal: 'gipfel', arrived: true });
    return { land: T.map.land, gipfel: T.summit, ids: gs.map(g => g.id), speed: typeof ALM.Game.setSpeed };
  }, steig);
  console.log(name + ':', JSON.stringify(info));
  await ui(false);
  return info;
}
// dieselbe Stelle aus vier Himmelsrichtungen (am Grat und am Gipfel verdeckt der Berg sonst leicht die Figuren)
const rund = async (name, dist, tilt = TILT) => { for (let i = 0; i < 4; i++) { await look(dist, i * Math.PI / 2 + 0.4, tilt); await shot(`${name}-${'NOSW'[i]}`, 500); } };
const AZ = { hochgebirge: 0.7, bergalm: 0.7, alm: 0.5 }, TILT = +(process.argv[4] || -0.22);

// ------------------------------ Hochgebirge ------------------------------
for (const [name, map] of [['hg', { size: 'mittel', land: 'hochgebirge' }], ['ba', { size: 'gross', land: 'bergalm' }]]) {
  const I = await szene(name, map), az = AZ[I.land];
  // Sammeln am Gasthaus und gemeinsamer Aufbruch: der Führer voraus, die Gäste in kurzem Abstand dahinter
  if (await until(`S.schafe.tour && S.schafe.tour.st === 'sammeln' && S.guests.some(g => G.wartet(g))`) < 0) fail(name + ': der Führer sammelt seine Gäste nicht am Gasthaus');
  await look(22, az, TILT, I.ids[0]); await shot(`${name}-0-sammeln`);
  if (await until(`S.schafe.tour && S.schafe.tour.st === 'auf' && S.guests.filter(g => g.gf === S.schafe.tour.id && g.state === 'walk' && !G.wartet(g)).length === 3 && Math.hypot(S.guests.find(g => g.mo === 1).x - 4, S.guests.find(g => g.mo === 1).z - 34) > 40`) < 0) fail(name + ': die Gruppe bricht nicht gemeinsam auf – ' + await ev(() => JSON.stringify({ tour: ALM.Sim.S.schafe.tour, gaeste: ALM.Sim.S.guests.map(g => [g.state, g.then, g.gf || 0, g.mo || 0, g.goal, g.status]) })));
  if (await ev(() => !!ALM.Sim.S.schafe.tour)) { const m = await ev(() => { const S = ALM.Sim.S, w = S.guests.filter(g => g.gf === S.schafe.tour.id && g.state === 'walk'), f = ALM.Sim.schafe.guide(); if (!w.length) return { d: 0, f: 0 }; let d = 0; for (const p of w) for (const q of w) d = Math.max(d, Math.hypot(p.x - q.x, p.z - q.z)); return { d, f: Math.min(...w.map(q => Math.hypot(q.x - f.x, q.z - f.z))) }; });
    if (m.d > 9 || m.f > 5) fail(name + ': die Gruppe geht nicht beisammen (Gäste ' + m.d.toFixed(1) + ' m, Führer ' + m.f.toFixed(1) + ' m)'); }
  await look(26, az, TILT, I.ids[0]); await shot(`${name}-0-anmarsch`);
  if (await until(`S.schafe.tour && S.schafe.tour.st === 'seil'`) < 0) fail(name + ': niemand wird angeseilt');
  await look(26, az, TILT); await shot(`${name}-1-anseilen`); await pruefe('Anseilen');
  if (await until(`S.guests.filter(g => g.seil).length === 3 && G.steig(S.guests.find(g => g.seil)).frac > 0.22`) < 0) fail(name + ': die Seilschaft steigt nicht ein');
  await look(24, az, TILT); await shot(`${name}-2-fels-nah`); await pruefe('Felsstufe', 3);
  await look(70, az, TILT); await shot(`${name}-2-fels-weit`);
  await until(`G.steig(S.guests.find(g => g.seil)).frac > 0.5`); await look(22, az + 0.5, TILT); await shot(`${name}-3-rinne`); await pruefe('Rinne', 3);
  await until(`G.steig(S.guests.find(g => g.seil)).frac > 0.84`); await pruefe('Grat', 3); await rund(`${name}-4-grat`, 20); await look(60, az + Math.PI, 0); await shot(`${name}-4-grat-weit`);
  // ein Gast am Berg lässt sich anwählen (Auswahlfenster mit Status)
  await ui(true); const sel = await ev(id => { const g = ALM.Sim.S.guests.find(q => q.id === id); ALM.UI.select({ kind: 'guest', ref: g }); const el = document.getElementById('sel') || document.querySelector('.sel, #info'); return document.body.innerText.includes(g.status); }, I.ids[0]);
  if (!sel) fail(name + ': der Gast am Berg zeigt kein Auswahlfenster'); await look(20, az, TILT); await shot(`${name}-4-auswahl`, 500); await ev(() => ALM.UI.select(null)); await ui(false);
  if (await until(`G.steig(S.guests.find(g => g.seil)).ph === 'oben'`) < 0) fail(name + ': der Gipfel wird nicht erreicht');
  await until('false', 3); const buch = await ev(() => ALM.Sim.berg.kreuz().buch); if (buch < 3) fail(name + ': kein Eintrag im Gipfelbuch (' + buch + ')');
  await pruefe('Gipfel', 3); await rund(`${name}-5-gipfel`, 16, -0.1); await look(16, 3.6, 0.25); await shot(`${name}-5-gipfel-oben`, 500);
  await look(110, az + Math.PI, 0); await shot(`${name}-5-gipfel-weit`);
  await until(`G.steig(S.guests.find(g => g.seil)).ph === 'ab' && G.steig(S.guests.find(g => g.seil)).frac < 0.7`); await look(22, az, TILT); await shot(`${name}-6-abstieg`); await pruefe('Abstieg', 3);
  if (await until(`S.guests.every(g => g.state !== 'away') && !S.schafe.tour`) < 0) fail(name + ': die Seilschaft kommt nicht herunter');
  const lohn = await ev(() => ({ gefuehrt: ALM.Sim.stat('schafe.gefuehrt'), seile: 0 })); if (lohn.gefuehrt !== 3) fail(name + ': Führerlohn für ' + lohn.gefuehrt + ' statt 3 Gäste');
  await page.waitForTimeout(300); const s = await sicht(); if (s.seile) fail(name + ': nach der Tour hängt noch ein Seil in der Szene');
  // Einzelgänger: versteigt sich, sitzt abseits – der Führer holt ihn
  const e = await ev(() => { const S = ALM.Sim.S; ALM.Sim.schafe.setGuide(null); const g = ALM.Sim.gaeste.spawn(1, { goal: 'gipfel', arrived: true, stur: true })[0]; g.name = 'Herr Praxmarer'; return g.id; });
  await until(`S.guests.some(g => g.id === ${e} && g.state === 'away')`); await ev(id => ALM.Sim.schafe.accident(id), e);
  if (await until(`G.steig(S.guests.find(g => g.id === ${e})).halt`) < 0) fail(name + ': der Einzelgänger sitzt nicht fest');
  await ev(() => { const S = ALM.Sim.S, a = S.agents.find(q => q.name === 'Korbinian'); ALM.Sim.schafe.setGuide(a.id); });
  await look(18, az, TILT, e); await shot(`${name}-7-verstiegen`);
  if (await until(`S.schafe.tour && S.schafe.tour.s === 1`) < 0) fail(name + ': der Führer erreicht den Verstiegenen nicht');
  await look(14, az, TILT, e); await shot(`${name}-7-bergung`); await pruefe('Bergung');
  await until(`S.schafe.tour && S.schafe.tour.s === 2 && G.steig(S.guests.find(g => g.id === ${e})).frac < 0.2`); await look(18, az, TILT, e); await shot(`${name}-7-am-seil-herunter`); await pruefe('Bergung am Seil', 1);
  if (await until(`!S.schafe.tour && S.guests.every(g => g.state !== 'away')`) < 0) fail(name + ': die Bergung endet nicht');
}

// ------------------------------- Alm (Hausberg) --------------------------
for (const steig of [true, false]) {
  const name = steig ? 'alm-klettersteig' : 'alm-ohne', I = await szene(name, { size: 'mittel', land: 'alm' }, steig), az = AZ.alm;
  if (await until(`S.guests.filter(g => g.seil).length === 3 && G.steig(S.guests.find(g => g.seil)).frac > 0.5`) < 0) fail(name + ': keine Seilschaft');
  await look(20, az, TILT); await shot(`${name}-1-anstieg`); await pruefe(name + ' Anstieg', 3);
  await until(`G.steig(S.guests.find(g => g.seil)).ph === 'oben'`); await until('false', 2);
  await pruefe(name + ' oben', 3); await rund(`${name}-2-oben`, 16, -0.1); await look(60, az, 0); await shot(`${name}-2-oben-weit`);
  if (await until(`S.guests.every(g => g.state !== 'away') && !S.schafe.tour`) < 0) fail(name + ': kommt nicht herunter');
}
console.log(errors ? `${errors} Fehler` : 'Seilschaft: alles in Ordnung');
await browser.close();
process.exit(errors ? 1 : 0);
