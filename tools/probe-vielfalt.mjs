// Mägde, Knechte und Hauttöne: Musterbögen (nah und klein) und Bilder aus dem laufenden Spiel bei Tag, Abend und Nacht.
// node tools/probe-vielfalt.mjs <Ausgabeordner> [low|medium|high] [nur: bogen|spiel]      (vorher: node build.mjs)
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const out = process.argv[2] || '/tmp/alm-vielfalt', q = process.argv[3] || 'high', nur = process.argv[4] || ''; mkdirSync(out, { recursive: true });
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace('window.ALM = { Game,', 'window.ALM = { Models, GfxCore, Leute, Game,');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
let errors = 0; const speichern = (name, url) => writeFileSync(`${out}/${q}-${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', e => { errors++; console.error(e.message); }); page.on('console', m => { if (m.type() === 'error') { errors++; console.error(m.text().slice(0, 600)); } });
  await page.route('http://alm.test/index.html*', r => r.fulfill({ contentType: 'text/html', body: html }));
  await page.goto('http://alm.test/index.html?lang=de&q=' + q); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 60000 });
  if (nur !== 'spiel') {
    const boegen = await page.evaluate(() => {
      const { Models, GfxCore, Gfx } = ALM, R = GfxCore.renderer, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1.6, .01, 100), res = {};
      scene.background = new THREE.Color(0x4a5548); scene.add(new THREE.HemisphereLight(0xe4edf4, 0x676056, 1.35));
      const key = new THREE.DirectionalLight(0xffe6cc, 2.7); key.position.set(-3, 4, 5); scene.add(key); const rim = new THREE.DirectionalLight(0xc0dbde, 1.2); rim.position.set(2, 3, -3); scene.add(rim);
      R.setPixelRatio(1); R.setSize(1600, 1000, false); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
      const reihe = (name, leute) => {
        const hs = leute.map(([look, seed, wer], i) => { const h = Models.human(look, seed, undefined, wer); h.root.position.x = (i - (leute.length - 1) / 2) * .95; scene.add(h.root); for (let k = 0; k < 60; k++) Models.animateHuman(h, 'idle', .1, null, 1); h.head.rotation.set(.02, -.1, 0); return h; });
        const B = leute.length * .95; cam.position.set(0, 1.35, B * 1.55); cam.lookAt(0, 1.05, 0); R.render(scene, cam); res[name] = R.domElement.toDataURL('image/png');
        for (let t = 0; t < 2; t++) { const n = Math.ceil(leute.length / 2), teil = hs.slice(t * n, (t + 1) * n), x = teil.reduce((s, h) => s + h.root.position.x, 0) / teil.length; cam.position.set(x, 1.98, 3.4); cam.lookAt(x, 1.88, 0); R.render(scene, cam); res[name + '-kopf' + t] = R.domElement.toDataURL('image/png'); }
        for (const h of hs) h.root.rotation.y = Math.PI * .85; const x = 0; cam.position.set(x, 1.5, B * 1.2); cam.lookAt(x, 1.2, 0); R.render(scene, cam); res[name + '-hinten'] = R.domElement.toDataURL('image/png');
        for (const h of hs) Gfx.drop(h.root);
      };
      const f = { g: 'f' }, m = { g: 'm' }, b = o => ({ ...o, haut: 1 }), d = o => ({ ...o, haut: 2 });
      reihe('maegde', [10, 11, 12, 13, 14, 15, 16, 17].map(s => ['knecht', s, f]));
      reihe('haut-f', [20, 21, 22, 23, 24, 25, 26, 27].map((s, i) => ['knecht', s, i < 3 ? b(f) : d(f)]));
      reihe('haut-m', [30, 31, 32, 33, 34, 35, 36, 37].map((s, i) => ['knecht', s, i < 3 ? b(m) : d(m)]));
      reihe('berufe-f', ['hirte', 'koch', 'fischer', 'jaeger', 'sauhirt', 'selcher', 'fuehrer', 'nachbar'].map((l, i) => [l, 40 + i, i % 3 === 2 ? d(f) : i % 3 === 1 ? b(f) : f]));
      reihe('berufe-m', ['hirte', 'koch', 'fischer', 'jaeger', 'sauhirt', 'selcher', 'fuehrer', 'nachbar'].map((l, i) => [l, 50 + i, i % 3 === 2 ? b(m) : i % 3 === 1 ? d(m) : m]));
      reihe('gaeste', [['wanderer', 1, f], ['wanderer', 2, d(f)], ['wanderer', 3, b(m)], ['wanderer', 4, d(m)], ['festgast', 5, d(f)], ['festgast', 6, b(f)], ['festgast', 7, d(m)], ['musikant', 8, b(m)]]);
      return res;
    });
    for (const k in boegen) speichern(k, boegen[k]);
  }
  if (nur !== 'bogen') {
    await page.goto('http://alm.test/index.html?lang=de&q=' + q); await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 60000 });
    await page.evaluate(async () => {
      ALM.Game.startMission('endlos'); await new Promise(r => setTimeout(r, 2500)); const { Sim } = ALM, S = Sim.S; S.immT = 1e9;
      const wer = [['f', 0], ['m', 2], ['f', 2], ['m', 0], ['f', 1], ['m', 1], ['f', 0], ['f', 2]];
      window.leute = wer.map(([g, haut], i) => Sim.X.addAgent({ name: 'Probe' + i, look: i === 3 ? 'hirte' : 'knecht', g, haut, x: 2 + (i % 4) * 1.5, z: 10 + Math.floor(i / 4) * 1.6 }));
    });
    for (const [zeit, clock] of [['tag', 11], ['abend', 19.6], ['nacht', 23.5]]) for (const [ab, d] of [['nah', 14], ['spiel', 42]]) {
      await page.evaluate(([clock, d]) => { const { Sim, Gfx } = ALM; Sim.S.clock = clock; Sim.setWeather && Sim.setWeather('clear', 9999); for (const [i, a] of leute.entries()) { a.x = 2 + (i % 4) * 1.5; a.z = 10 + Math.floor(i / 4) * 1.6; a.hd = .2; a.arriving = true; a.asleep = false; a.plan = [{ k: 'wait', t: 1e6 }]; } Gfx.Cam.set({ x: 4.2, z: 11, dist: d, az: .2, tilt: d < 20 ? -.25 : 0 }, true); }, [clock, d]);
      await page.waitForTimeout(1800); await page.screenshot({ path: `${out}/${q}-spiel-${zeit}-${ab}.png` });
    }
  }
  console.log(`${q}: Bilder in ${out}, ${errors} Browserfehler`);
} finally { await browser.close(); }
if (errors) process.exitCode = 1;
