// Spiel-Trailer aufnehmen: node tools/trailer.mjs <ausgabe.mp4> [qualität] [--only=a,b] [--stills=<ordner>] [--keep] [--no-audio] [--mbit=12]
//   --only=a,b  nur diese Szenen · --stills=<ordner>  je Szene drei Standbilder statt Film (zum Einrichten) · --keep / --tmp=<ordner>  Zwischendateien behalten
//
// Weg: Das Spiel läuft NICHT in Echtzeit. Vor dem Laden der Seite ersetzt ein Init-Skript performance.now und
// requestAnimationFrame durch eine eigene Uhr; je Videobild schaltet das Skript diese Uhr um genau 1/30 s weiter (die Hauptschleife
// in src/80_main.js rechnet daraus ihr dt), greift das Bild als Screenshot ab (Szene + HTML-Titel in einem) und reicht es per Pipe an
// ffmpeg. Jede Szene wird ein eigener Abschnitt; am Ende blendet ffmpeg (xfade) die Abschnitte weich ineinander und legt den Ton darunter.
// Der Ton entsteht in einem zweiten Durchlauf in Echtzeit: Ländler, Festmusik und Klänge des Spiels (src/50_audio.js) werden über einen
// MediaStreamAudioDestinationNode + MediaRecorder mitgeschnitten, die Akzente (Glocke, Jodler, Donner …) setzt ein Zeitplan passend zum Schnitt.
// Nichts unter src/ wird geändert – alle Haken sitzen hier (Init-Skript, page.evaluate). Zwischendateien liegen im Temp-Ordner des Systems.
// Gipfel, Joch und Steig kommen aus Terrain.summit / Terrain.pass / Terrain.routes – nach Änderungen an der Landschaft einfach neu rendern.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { once } from 'node:events';

const argv = process.argv.slice(2), flags = {}, pos = [];
for (const a of argv) { const m = /^--([a-z-]+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; else pos.push(a); }
const OUT = resolve(pos[0] || 'almsimulator-trailer.mp4'), Q = pos[1] || 'high';
const MBIT = Number(flags.mbit) || 12;   // Obergrenze der Datenrate des fertigen Films (Mbit/s) – Gras und Wald sind teuer zu kodieren
const W = 1920, H = 1080, FPS = 30, XF = 0.7;   // XF = Länge der Überblendung zwischen zwei Szenen in Sekunden
const FFMPEG = process.env.FFMPEG || (existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg');
const INDEX = 'file://' + fileURLToPath(new URL('../index.html', import.meta.url));
const TMP = flags.tmp ? resolve(flags.tmp) : mkdtempSync(join(tmpdir(), 'alm-trailer-'));
mkdirSync(TMP, { recursive: true });
const ARGS = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--force-color-profile=srgb'];
const log = (...a) => console.log(...a);
const { SCENES, AUDIO } = await import('./trailer/szenen.mjs');

// ------------------------------------------------------------------ Init-Skript: eigene Uhr + Regie-Helfer (läuft in der Seite) ----
function INIT(fixed) {
  try { localStorage.clear(); localStorage.setItem('almsim.settings.v1', JSON.stringify({ quality: 'high', master: 0.8, music: 0.6, sfx: 0.8, auto: false })); } catch (e) { /* egal */ }
  const T = window.__T = { now: 1000, q: [], free: true, id: 0, fixed };
  if (fixed) {
    performance.now = () => T.now;
    window.requestAnimationFrame = cb => { T.q.push(cb); return ++T.id; };
    window.cancelAnimationFrame = () => {};
    T.tick = ms => { T.now += ms; const q = T.q; T.q = []; for (const cb of q) cb(T.now); };
    setInterval(() => { if (T.free) T.tick(1000 / 30); }, 16);   // außerhalb der Aufnahme (Laden, Kartenwechsel) läuft die Uhr von selbst
  }
  const TR = window.TR = { hook: null, keys: null, dur: 1, titles: [], fadeIn: 0, fadeOut: 0 };
  const cl = (v, a, b) => Math.max(a, Math.min(b, v)), sm = u => u * u * (3 - 2 * u);
  TR.overlay = () => {
    if (TR.ov) return;
    const st = document.createElement('style');
    st.textContent = `
      #tr-ov{position:fixed;inset:0;z-index:99999;pointer-events:none;font-family:"Palatino Linotype",Palatino,"Book Antiqua","URW Palladio L",Georgia,serif;color:#f7ecd0}
      #tr-ov .tr-t{position:absolute;left:0;right:0;text-align:center;opacity:0}
      #tr-ov .tr-zw{bottom:90px}
      #tr-ov .tr-zw .tr-shade{position:absolute;left:0;right:0;bottom:-90px;height:330px;background:linear-gradient(transparent,rgba(8,6,2,.62));z-index:-1}
      #tr-ov .tr-zw b{display:inline-block;font-size:62px;letter-spacing:.09em;font-weight:700;line-height:1.1;
        background:linear-gradient(#fff3c4 10%,#e9bd52 48%,#a8741e 54%,#e3b248 90%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
        filter:drop-shadow(0 2px 0 #2a1806) drop-shadow(0 5px 12px rgba(0,0,0,.85))}
      #tr-ov .tr-zw span{display:block;margin-top:10px;font-size:27px;letter-spacing:.3em;text-transform:uppercase;color:#fff3d2;text-shadow:0 2px 6px #000,0 0 14px rgba(0,0,0,.8)}
      #tr-ov .tr-orn{display:flex;align-items:center;justify-content:center;gap:18px;color:#f2c94c;text-shadow:0 2px 4px #000;font-size:26px;margin:8px 0}
      #tr-ov .tr-orn i{width:300px;height:2px;background:linear-gradient(90deg,transparent,#f2c94c,transparent)}
      #tr-ov .tr-big{top:50%;transform:translateY(-58%)}
      #tr-ov .tr-big .tr-vig{position:absolute;left:0;right:0;top:-420px;height:1300px;background:radial-gradient(ellipse at 50% 50%,rgba(8,6,2,.5) 0%,rgba(8,6,2,.22) 45%,rgba(8,6,2,0) 70%);z-index:-1}
      #tr-ov .tr-big h1{margin:6px 0;font-size:164px;letter-spacing:.14em;line-height:1;font-weight:700;
        background:linear-gradient(#fff3c4 10%,#e9bd52 48%,#8a5a14 54%,#d9a53a 90%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
        filter:drop-shadow(0 4px 0 #2a1806) drop-shadow(0 10px 22px rgba(0,0,0,.8))}
      #tr-ov .tr-big .tr-sub{font-size:31px;letter-spacing:.34em;text-transform:uppercase;color:#fff3d2;text-shadow:0 2px 6px #000,0 0 16px rgba(0,0,0,.9)}
      #tr-ov .tr-big .tr-line{margin-top:26px;font-size:36px;letter-spacing:.08em;color:#f7ecd0;text-shadow:0 2px 6px #000,0 0 16px rgba(0,0,0,.9)}
      #tr-ov .tr-big .tr-url{margin-top:22px;font-size:40px;letter-spacing:.06em;color:#f2c94c;font-weight:700;text-shadow:0 2px 0 #2a1806,0 4px 12px #000}
      #tr-black{position:absolute;inset:0;background:#000;opacity:0}`;
    document.head.appendChild(st);
    TR.ov = document.createElement('div'); TR.ov.id = 'tr-ov'; document.body.appendChild(TR.ov);
  };
  // Titel: { t0, t1, big?, html } – weich ein und aus (0,6 s), leicht aufsteigend
  TR.setTitles = list => {
    TR.overlay(); TR.ov.innerHTML = '<div id="tr-black"></div>'; TR.black = TR.ov.firstChild;
    TR.titles = (list || []).map(t => {
      const el = document.createElement('div'); el.className = 'tr-t ' + (t.big ? 'tr-big' : 'tr-zw');
      el.innerHTML = t.big ? '<div class="tr-vig"></div>' + t.html : `<div class="tr-shade"></div><b>${t.text}</b>` + (t.sub ? `<span>${t.sub}</span>` : '');
      TR.ov.appendChild(el); return Object.assign({ el }, t);
    });
  };
  TR.camAt = u => {
    const K = TR.keys, n = K.length; if (n === 1) return K[0];
    const x = cl(u, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i, k = j => K[cl(j, 0, n - 1)], o = {};
    for (const p of ['x', 'z', 'dist', 'az', 'pitch', 'lift']) {
      const a = k(i - 1)[p] || 0, b = k(i)[p] || 0, c = k(i + 1)[p] || 0, d = k(i + 2)[p] || 0;
      o[p] = 0.5 * ((2 * b) + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f * f * f);
    }
    return o;
  };
  // TR.track = () => [x, z]: Die Kamera folgt einem beweglichen Ziel (weich nachgeführt); die Schlüsselbilder geben dann nur Abstand, Winkel und Versatz
  TR.applyCam = t => {
    if (!TR.keys) return;
    const C = ALM.Gfx.Cam, k = Object.assign({}, TR.camAt(t / TR.dur));
    if (TR.track) { const p = TR.track(); if (p) { if (!TR.tp) TR.tp = [p[0], p[1]]; TR.tp[0] += (p[0] - TR.tp[0]) * 0.08; TR.tp[1] += (p[1] - TR.tp[1]) * 0.08; } if (TR.tp) { k.x += TR.tp[0]; k.z += TR.tp[1]; } }
    C.orbit = null; C.cine = { t: 0, dur: 1e9, loop: true, keys: [k, k] }; C.lift = C.tlift = k.lift || 0; C.fade = C.tfade = 1;
  };
  // ein Videobild: Kamera und Titel für den Zeitpunkt t (Sekunden seit Szenenbeginn) setzen, dann die Uhr um 1/30 s weiterschalten
  TR.frame = (t, dt) => {
    TR.applyCam(t);
    for (const ti of TR.titles) { const a = sm(cl((t - ti.t0) / 0.6, 0, 1)) * sm(cl((ti.t1 - t) / 0.6, 0, 1)); ti.el.style.opacity = a.toFixed(3); if (!ti.big) ti.el.style.transform = `translateY(${((1 - sm(cl((t - ti.t0) / 0.9, 0, 1))) * 14).toFixed(1)}px)`; }
    if (TR.black) TR.black.style.opacity = Math.max(TR.fadeIn ? 1 - cl(t / TR.fadeIn, 0, 1) : 0, TR.fadeOut ? cl((t - (TR.dur - TR.fadeOut)) / TR.fadeOut, 0, 1) : 0).toFixed(3);
    if (TR.hook) TR.hook(t, dt);
    if (T.tick) T.tick(dt * 1000);
  };
  // ---- Regie-Helfer ----
  TR.ui = on => { document.getElementById('ui').style.display = on ? '' : 'none'; };
  TR.sim = (sec, step = 1 / 20) => { for (let i = 0, n = Math.round(sec / step); i < n; i++) ALM.Sim.update(step); };
  TR.gfx = (sec, step = 1 / 15) => { for (let i = 0, n = Math.round(sec / step); i < n; i++) ALM.Gfx.update(step, ALM.Sim.S); };
  TR.until = (fn, max = 600, step = 1 / 20) => { let i = 0; const n = max / step; while (i++ < n && !fn()) ALM.Sim.update(step); return i < n; };
  TR.weather = (w = 'clear') => {
    const S = ALM.Sim.S, v = { clear: [0.18, 0, 0, 0.6], cloudy: [0.62, 0, 0.2, 0.9], rain: [0.9, 0.6, 0.45, 1.1], storm: [1, 1, 0.85, 2.2] }[w];
    ALM.Sim.setWeather(w, 99999); if (v) { const x = S.weather; x.cover = v[0]; x.rain = v[1]; x.dark = v[2]; x.wind = v[3]; x.lt = 99999; }
  };
  TR.season = (k, day = 0) => { const S = ALM.Sim.S; if (S.season !== k) { if (ALM.Sim.jahr && ALM.Sim.jahr.setSeason) ALM.Sim.jahr.setSeason(k, day); else { const was = S.season; S.season = k; ALM.Bus.emit('season', k, was); } } };
  // Ruhe im Karton: keine Zufallsereignisse, keine Missionsdialoge, Uhr steht, Vorräte reichlich
  TR.quiet = (clock = 11, w = 'clear') => {
    const { Sim, Tutorial, UI } = ALM, S = Sim.S;
    try { Tutorial.stop(); } catch (e) { /* egal */ }
    try { UI.closeModal(); } catch (e) { /* egal */ }
    for (let i = 0; i < 30 && UI.dialogOpen && UI.dialogOpen(); i++) UI.nextDialog();
    document.querySelectorAll('#toasts > *').forEach(e => e.remove());
    Sim.events.random(false); if (S.berg) S.berg.wsGap = 1e9;
    S.clock = clock; S.frozenClock = true; TR.weather(w);
    Object.assign(S.res, { bretter: 400, taler: 900, proviant: 600, heu: 300 });
    ALM.Gfx.Cam.fade = ALM.Gfx.Cam.tfade = 1;
  };
  TR.near = (t, cx, cz, rot = 0, opt = { free: true, instant: true }) => {
    const Sim = ALM.Sim;
    for (let r = 0; r < 44; r += 2) for (let a = 0; a < 6.28; a += 0.35) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (Sim.canPlace(t, x, z, rot).ok) return Sim.place(t, x, z, rot, opt); if (r === 0) break; }
    return null;
  };
  TR.b = t => ALM.Sim.builtOf(t)[0] || null;
  TR.dump = () => { const S = ALM.Sim.S, T = ALM.Terrain; return { land: T.map.land, R: T.PLAY_R, season: S.season, day: S.day, clock: S.clock, b: S.buildings.map(b => `${b.type}@${Math.round(b.x)},${Math.round(b.z)}${b.prog < 1 ? '*' : ''}`).join(' '), agents: S.agents.length, cows: S.cows.length, res: Object.entries(S.res).filter(e => e[1] > 0).map(e => e[0] + ':' + Math.round(e[1])).join(' '), summit: T.summit, pass: T.pass, routes: T.routes && Object.keys(T.routes) }; };
}

// ------------------------------------------------------------------ Browser ----
async function openPage(fixed) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ARGS });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); page.setDefaultTimeout(60000);
  const seen = new Set();
  page.on('console', m => { if (m.type() !== 'error') return; const t = m.text().slice(0, 400); if (seen.has(t)) return; seen.add(t); log('  [Konsole]', t); });
  page.on('pageerror', e => log('  [Seitenfehler]', e.message, (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  await page.addInitScript(INIT, fixed);
  await page.goto(INDEX + '?q=' + Q);
  await page.waitForFunction(() => window.ALM && ALM.Game.state === 'menu', null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  return { browser, page };
}
// Welt laden: Mission (mit Startaufstellung) oder Endlosspiel; danach steht die Uhr, bis die Aufnahme sie weiterschaltet
async function loadWorld(page, start) {
  await page.evaluate(() => { __T.free = true; TR.hook = null; });
  if (start.menu) { await page.evaluate(() => ALM.Game.startMenu()); await page.waitForTimeout(900); await page.waitForFunction(() => ALM.Game.state === 'menu'); await page.evaluate(() => ALM.UI.hideMenu()); }
  else {
    await page.evaluate(([id, opt]) => ALM.Game.startMission(id, opt || undefined), [start.mission, start.opt || null]);
    await page.waitForFunction(id => ALM.Game.state === 'game' && ALM.Sim.S && ALM.Sim.S.mission === id, start.mission);
  }
  await page.waitForTimeout(700);
  await page.evaluate(() => { __T.free = false; });
  if (start.init) await page.evaluate(start.init);
}

function ffmpeg(args, opt = {}) {
  const p = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: [opt.pipe ? 'pipe' : 'ignore', 'inherit', 'inherit'] });
  p.done = new Promise((res, rej) => p.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg beendet mit ' + c))));
  return p;
}

// ------------------------------------------------------------------ Bild ----
const only = flags.only ? String(flags.only).split(',') : null;
const scenes = SCENES.filter(s => !only || only.includes(s.id));
async function recordVideo() {
  const { browser, page } = await openPage(true);
  const segs = [];
  let cur = null, loaded = null;
  for (const sc of SCENES) {
    if (sc.start) cur = sc.start;
    const use = scenes.includes(sc);
    if (use && (cur !== loaded || sc.reload)) { await loadWorld(page, cur); loaded = cur; }
    if (!use) continue;
    const t0 = Date.now();
    await page.evaluate(() => { TR.hook = null; TR.track = null; TR.tp = null; });
    const info = await page.evaluate(sc.setup, sc.arg);
    await page.evaluate(([dur, titles, ui, fi, fo]) => { TR.dur = dur; TR.setTitles(titles); TR.ui(ui); TR.fadeIn = fi; TR.fadeOut = fo; }, [sc.dur, sc.titles || [], !!sc.ui, sc.fadeIn || 0, sc.fadeOut || 0]);
    if (flags.dump) log(JSON.stringify(await page.evaluate(() => TR.dump())));
    const n = Math.round(sc.dur * FPS);
    // zwei Bilder Vorlauf, damit Kamera, Schatten und Nachbearbeitung eingeschwungen sind
    for (let i = 0; i < 3; i++) await page.evaluate(() => TR.frame(0, 0.0001));
    if (flags.stills) {
      mkdirSync(resolve(flags.stills), { recursive: true });
      const at = (sc.stills || [0.05, 0.5, 0.95]).map(f => Math.round(f * (n - 1)));
      for (let i = 0; i < n; i++) {
        await page.evaluate(([t, dt]) => TR.frame(t, dt), [i / FPS, 1 / FPS]);
        const j = at.indexOf(i); if (j >= 0) await page.screenshot({ path: join(resolve(flags.stills), `${String(SCENES.indexOf(sc) + 1).padStart(2, '0')}-${sc.id}-${j}.png`) });
        if (i >= at[at.length - 1]) break;
      }
      log(`Szene ${sc.id}: Standbilder (${((Date.now() - t0) / 1000).toFixed(1)} s)`, info ? JSON.stringify(info) : '');
      continue;
    }
    const file = join(TMP, `seg-${sc.id}.mp4`);
    const ff = ffmpeg(['-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '10', '-g', '15', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-r', String(FPS), file], { pipe: true });
    for (let i = 0; i < n; i++) {
      await page.evaluate(([t, dt]) => TR.frame(t, dt), [i / FPS, 1 / FPS]);
      const buf = await page.screenshot({ type: 'jpeg', quality: 97 });
      if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain');
    }
    ff.stdin.end(); await ff.done;
    segs.push({ id: sc.id, file, dur: n / FPS });
    log(`Szene ${sc.id}: ${n} Bilder in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  await browser.close();
  return segs;
}

// Zeitplan: Beginn jeder Szene im fertigen Film (Überblendungen überlappen)
function timeline(list) { let t = 0; const tl = {}; for (const s of list) { tl[s.id] = t; t += s.dur - XF; } return { at: tl, total: t + XF }; }

// ------------------------------------------------------------------ Ton (Echtzeit) ----
async function recordAudio(tl) {
  const { browser, page } = await openPage(false);
  const file = join(TMP, 'ton.webm');
  const cues = AUDIO(tl.at, tl.total).sort((a, b) => a.t - b.t);
  log(`Ton: ${tl.total.toFixed(1)} s in Echtzeit, ${cues.length} Einsätze`);
  const b64 = await page.evaluate(async ([cues, total]) => {
    const { Sound, Game, Sim, UI, Gfx } = ALM;
    // alles, was zum Lautsprecher geht, zusätzlich in einen Aufnahme-Knoten leiten
    const AC = window.AudioContext, conn = AudioNode.prototype.connect; let tap = null;
    AudioNode.prototype.connect = function (dst, ...r) { if (dst instanceof AudioDestinationNode) { if (!tap) tap = dst.context.createMediaStreamDestination(); conn.call(this, tap); } return conn.call(this, dst, ...r); };
    UI.hideMenu(); TR.ui(false);
    Sim.events.random(false); Sim.S.frozenClock = true; Sim.S.clock = 10; TR.weather('clear');
    Sound.init(); Sound.setVolume({ master: 0.9, music: 0.85, sfx: 0.7 }); Sound.setMusic(true);
    await new Promise(r => setTimeout(r, 400));
    if (!tap) throw new Error('kein Audio-Ausgang gefunden');
    const ctx = tap.context; if (ctx.state !== 'running') await ctx.resume();
    const rec = new MediaRecorder(tap.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 256000 }), chunks = [];
    rec.ondataavailable = e => chunks.push(e.data);
    const fx = {
      play: c => Sound.play(c.name, c.a, c.b),
      music: c => Sound.setMusic(c.on),
      band: c => Sound.setBand(c.on ? { on: true, instr: c.instr, x: Gfx.Cam.x, z: Gfx.Cam.z, piece: c.piece || 0 } : null),
      weather: c => TR.weather(c.w),
      vol: c => Sound.setVolume(c.v),
      lightning: c => ALM.Bus.emit('lightning', Gfx.Cam.x + (c.d || 40), Gfx.Cam.z),
    };
    Sound.setMusic(false);
    rec.start(); const t0 = performance.now();
    await new Promise(res => {
      let i = 0;
      const iv = setInterval(() => {
        const t = (performance.now() - t0) / 1000;
        while (i < cues.length && cues[i].t <= t) { try { fx[cues[i].k](cues[i]); } catch (e) { console.error('Ton', e.message); } i++; }
        if (t >= total + 0.5) { clearInterval(iv); res(); }
      }, 10);
    });
    await new Promise(r => { rec.onstop = r; rec.stop(); });
    const buf = new Uint8Array(await new Blob(chunks).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return btoa(s);
  }, [cues, tl.total]);
  await browser.close();
  writeFileSync(file, Buffer.from(b64, 'base64'));
  return file;
}

// ------------------------------------------------------------------ Schnitt ----
async function assemble(segs, audio, total) {
  const inp = []; for (const s of segs) inp.push('-i', s.file);
  let fc = '', last = '[0:v]', off = 0;
  for (let i = 1; i < segs.length; i++) { off += segs[i - 1].dur - XF; fc += `${last}[${i}:v]xfade=transition=fade:duration=${XF}:offset=${off.toFixed(4)}[x${i}];`; last = `[x${i}]`; }
  fc += `${last}format=yuv420p,fps=${FPS}[v]`;
  const args = [...inp];
  if (audio) {
    args.push('-i', audio);
    fc += `;[${segs.length}:a]atrim=0:${total.toFixed(3)},afade=t=in:st=0:d=1.2,afade=t=out:st=${(total - 2.2).toFixed(3)}:d=2.2,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]`;
  }
  args.push('-filter_complex', fc, '-map', '[v]'); if (audio) args.push('-map', '[a]', '-c:a', 'aac', '-b:a', '192k', '-ac', '2');
  args.push('-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-maxrate', MBIT + 'M', '-bufsize', 2 * MBIT + 'M', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-t', total.toFixed(3), '-movflags', '+faststart', OUT);
  mkdirSync(dirname(OUT), { recursive: true });
  await ffmpeg(args).done;
}

const T0 = Date.now();
const segs = await recordVideo();
if (!flags.stills) {
  const tl = timeline(scenes);
  log('Zeitplan:', scenes.map(s => `${s.id} ${tl.at[s.id].toFixed(1)}`).join(' · '), '· gesamt', tl.total.toFixed(1), 's');
  const audio = flags['no-audio'] ? null : await recordAudio(tl);
  await assemble(segs, audio, tl.total);
  log(`Fertig: ${OUT} (${((Date.now() - T0) / 1000).toFixed(0)} s)`);
}
if (!flags.keep && !flags.tmp) rmSync(TMP, { recursive: true, force: true });
