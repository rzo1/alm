// ---------------------------------------------------------------------------
// KADAVER (Darstellung und Bedienung): liegende Tote und Tierkadaver (vorhandene Modelle, gekippt und
// abgedunkelt), Fliegen über Verwesendem, Trage/Bündel beim Tragen, Friedhof mit Grabkreuzen neben der
// Kapelle, frische Erdhügel am Waldrand, Symbol „fell“, Totenglocke, Infofenster.
//
// Bedienung: Kadaver anklicken → Art, Alter, Zustand, wer ihn holt, Knopf „Vorrangig wegräumen“.
//            Grabkreuz anklicken → Inschrift („Hier ruht Hias, Holzknecht, † Tag 12“).
// ---------------------------------------------------------------------------
const KadaverView = (() => {
  const K = BALANCE.kadaver, kd = Sim.kadaver;
  let ready = false, flyT = 0, bundles = 0;
  const cObj = new Map(), gObj = new Map(), mounds = [];

  // -------------------------------- Symbol ---------------------------------
  Icons.D.fell = g => {
    const gr = g.createLinearGradient(12, 8, 52, 58); gr.addColorStop(0, '#8d8f93'); gr.addColorStop(1, '#55575c');
    g.fillStyle = gr; g.strokeStyle = '#25262a'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(32, 5); g.lineTo(40, 13); g.lineTo(57, 9); g.lineTo(50, 23); g.quadraticCurveTo(46, 32, 51, 42); g.lineTo(59, 55); g.lineTo(42, 51);
    g.lineTo(36, 61); g.lineTo(32, 55); g.lineTo(28, 61); g.lineTo(22, 51); g.lineTo(5, 55); g.lineTo(13, 42); g.quadraticCurveTo(18, 32, 14, 23); g.lineTo(7, 9); g.lineTo(24, 13); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#3a3b40'; g.beginPath(); g.ellipse(32, 31, 5, 19, 0, 0, TAU); g.fill();
    g.fillStyle = '#c9c6bc'; g.beginPath(); g.ellipse(22, 36, 3.5, 9, 0.25, 0, TAU); g.fill(); g.beginPath(); g.ellipse(42, 36, 3.5, 9, -0.25, 0, TAU); g.fill();
  };

  // --------------------------------- Klang ---------------------------------
  // Totenglocke: drei tiefe, langsame Schläge
  Sound.FX.totenglocke = (k = 1) => {
    const { tone, now } = Sound.kit, t = now(), f = 247;
    for (let i = 0; i < 3; i++) for (const [m, a] of [[1, 1], [2.76, 0.5], [5.4, 0.22], [0.5, 0.35]]) tone('sine', f * m, t + i * 1.7, 0.004, 2.6 / Math.sqrt(m), 0.2 * a * k, undefined, { rev: true });
  };

  // ------------------------------ Szenenobjekte ----------------------------
  // Abgedunkelte Kopien der gemeinsamen Materialien (Stufe 1 = tot, 2 = verwest); je Ausgangsmaterial nur eine Kopie
  const darkCache = new Map();
  function darkMat(m, lvl) {
    if (Array.isArray(m)) return m.map(material => darkMat(material, lvl));
    const key = m.uuid + ':' + lvl; let d = darkCache.get(key);
    if (!d) {
      d = m.clone();
      if (d.emissive) { d.emissive.setRGB(0, 0, 0); d.emissiveIntensity = 0; }
      if (lvl === 2) d.color.setRGB(0.12, 0.16, 0.08); else d.color.setRGB(0.34, 0.32, 0.31);   // kräftig: die Szene ist hell belichtet
      darkCache.set(key, d);
    }
    return d;
  }
  function tint(o, lvl) {
    o.lvl = lvl;
    o.root.traverse(n => { if (n.isMesh) { if (!n.userData.km) n.userData.km = n.material; n.material = darkMat(n.userData.km, lvl); } });
  }
  function addCorpse(c, delay) {
    let o, off, lift;
    if (c.kind === 'kuh') { o = Models.quadruped('cow', (c.hue || 0) % 3 + 3 * (c.seed || 0)); off = 1.05; lift = 0.38; }
    else if (c.kind === 'sau') { o = SauView.pig(c.hue || 0); o.root.scale.setScalar(SauView.scaleOf(c.kg || 60)); off = 0.5; lift = 0.3; }   // 6f_sau_view.js (zur Laufzeit vorhanden)
    else if (c.kind === 'wolf') { o = typeof KampfView !== 'undefined' && KampfView.wolf ? KampfView.wolf(c.seed || 0) : Models.quadruped('cow', 0); if (!o.quad) o.root.scale.setScalar(0.6); off = 0.8; lift = 0.24; }
    else { const look = Models.LOOKS[c.look] ? c.look : c.kind === 'feind' ? 'knecht' : 'knecht'; o = Models.human(look, c.seed || 0, undefined, c); off = 1.05; lift = 0.2; o.armL.rotation.z = -0.5; o.armR.rotation.x = -0.4; o.legL.rotation.x = 0.25; o.legR.rotation.x = -0.2; if (o.props.staff) o.props.staff.visible = false; }
    o.off = off; o.lift = lift; o.delay = delay || 0; o.c = c;
    o.root.rotation.set(0, c.hd || 0, 1.5);
    tint(o, c.rot ? 2 : 1);
    put(o); o.root.visible = !c.carried && o.delay <= 0;
    Gfx.scene.add(o.root); cObj.set(c.id, o);
    return o;
  }
  // Der Körper kippt um die Füße: so verschieben, dass seine Mitte auf (c.x, c.z) liegt
  function put(o) {
    const c = o.c, hd = c.hd || 0, x = c.x + Math.cos(hd) * o.off, z = c.z - Math.sin(hd) * o.off;
    o.root.position.set(x, Terrain.h(c.x, c.z) + o.lift, z); o.px = c.x; o.pz = c.z;
  }
  function addGrave(g, S) {
    const fresh = S.day - (g.at || g.day) < 3;
    const m = Models.partMesh(b => {
      b.ball('plain', 0.5, 0, 0.02, 0.42, { sx: 0.85, sy: 0.4, sz: 1.75, c: fresh ? 0x5d4634 : 0x5d7a3c, detail: 1 });
      b.box('wood', 0.11, 1.2, 0.11, 0, 0, -0.55, { c: 0x4a3524 }); b.box('wood', 0.64, 0.11, 0.1, 0, 0.74, -0.55, { c: 0x4a3524 });
      b.beam('wood', [-0.4, 1.12, -0.55], [0, 1.36, -0.55], 0.06, { c: 0x3a2a1c, t2: 0.2 }); b.beam('wood', [0.4, 1.12, -0.55], [0, 1.36, -0.55], 0.06, { c: 0x3a2a1c, t2: 0.2 });
      if (!fresh) for (const [x, z, col] of [[-0.2, 0.2, 0xf1ece0], [0.18, 0.5, 0xe2c84a], [0, 0.85, 0xc9507a]]) b.ball('plain', 0.07, x, 0.24, z, { c: col, detail: 0 });
    });
    m.position.set(g.x, Terrain.h(g.x, g.z) - 0.03, g.z); m.rotation.y = g.rot || 0;
    Gfx.scene.add(m); gObj.set(g.id, { m, fresh });
  }
  function addMound(x, z) {
    const m = Models.partMesh(b => { b.ball('plain', 0.5, 0, 0, 0, { sx: 1.5, sy: 0.38, sz: 1.1, c: 0x5d4634, detail: 1 }); b.ball('plain', 0.14, 0.5, 0.1, 0.3, { c: 0x8a8880, detail: 0 }); });
    m.position.set(x, Terrain.h(x, z), z); m.rotation.y = (x * 7 + z * 3) % TAU; Gfx.scene.add(m); mounds.push({ m, t: 240 });
  }
  // Traglast am Bewohner: Leichnam im Leintuch bzw. Kadaver im Sack (das Tragemodell des Kerns kennt nur seine eigenen Lasten)
  function bundleOf(h) {
    if (h.kadB) return h.kadB;
    const mk = fn => { const g = Models.partMesh(fn); g.position.set(0, 0.96, 0.42); g.visible = false; h.body.add(g); return g; };
    h.kadB = {
      leiche: mk(b => { b.ball('plain', 0.2, 0, 0, 0, { sx: 3.6, sy: 0.85, sz: 0.95, c: 0xd9d2bf, detail: 1 }); b.ball('plain', 0.15, 0.62, 0.03, 0, { c: 0xcfc8b4, detail: 1 }); for (const x of [-0.4, 0.1]) b.box('plain', 0.04, 0.36, 0.4, x, -0.18, 0, { c: 0x7d6044 }); }),
      sack: mk(b => { b.ball('plain', 0.24, 0, 0, 0, { sx: 2.6, sy: 0.9, sz: 1.0, c: 0x4a3a2c, detail: 1 }); b.box('plain', 0.05, 0.42, 0.46, 0.15, -0.21, 0, { c: 0x2b2019 }); }),
    };
    return h.kadB;
  }

  Gfx.hooks.reset.push(S => {
    ready = true;
    for (const o of cObj.values()) Gfx.drop(o.root); cObj.clear();
    for (const o of gObj.values()) Gfx.drop(o.m); gObj.clear();
    for (const q of mounds) Gfx.drop(q.m); mounds.length = 0;
    bundles = 0;
    for (const c of S.corpses || []) addCorpse(c);
    for (const g of S.graves || []) addGrave(g, S);
  });
  Gfx.hooks.update.push((S, dt) => {
    if (!ready || !S.corpses) return;
    for (const q of mounds) { q.t -= dt; if (q.t < 30) q.m.scale.y = Math.max(0.05, q.t / 30); }
    if (mounds.length && mounds[0].t <= 0) Gfx.drop(mounds.shift().m);
    if (!S.corpses.length && !cObj.size && !bundles) return;
    flyT -= dt; const fly = flyT <= 0; if (fly) flyT = 0.09;
    for (const c of S.corpses) {
      const o = cObj.get(c.id) || addCorpse(c);
      if (o.delay > 0) o.delay -= dt;
      o.root.visible = !c.carried && o.delay <= 0;
      if (c.carried) continue;
      if (o.px !== c.x || o.pz !== c.z) put(o);
      if (c.rot && o.lvl !== 2) tint(o, 2);
      if (c.rot && fly && Math.random() < 0.6) {   // Fliegen
        const a = Math.random() * TAU, r = 0.2 + Math.random() * 0.7;
        Gfx.emit(c.x + Math.sin(a) * r, Terrain.h(c.x, c.z) + 0.5 + Math.random() * 0.8, c.z + Math.cos(a) * r,
          { life: 0.45 + Math.random() * 0.5, vx: Math.cos(a) * 1.6, vy: (Math.random() - 0.5) * 1.4, vz: -Math.sin(a) * 1.6, s0: 0.075, s1: 0.06, a: 1, r: 0.02, g: 0.02, b: 0.02 });
      }
    }
    if (cObj.size > S.corpses.length) for (const [id, o] of cObj) if (!S.corpses.includes(o.c)) { Gfx.drop(o.root); cObj.delete(id); }
    // Traglasten
    let n = 0;
    for (const a of S.agents) {
      const h = Gfx.agentObj(a.id); if (!h || (!h.kadB && a.carry !== 'kadaver')) continue;
      const b = bundleOf(h), c = a.carry === 'kadaver' && a.duty && a.duty.k === 'kadaver' ? kd.get(a.duty.c) : null;
      b.leiche.visible = !!c && c.kind === 'mensch'; b.sack.visible = !!c && c.kind !== 'mensch';
      if (c) n++;
    }
    bundles = n;
  });
  Gfx.hooks.pick.push((ray, test, sphereT, big) => {
    const S = Sim.S; if (!S.corpses || S.mode === 'menu') return;
    for (const c of S.corpses) if (!c.carried) test(sphereT(ray, c.x, Terrain.h(c.x, c.z) + 0.45, c.z, 1.05 * big) - 3, 'kadaver', c);
    for (const g of S.graves) test(sphereT(ray, g.x, Terrain.h(g.x, g.z) + 0.6, g.z, 0.8 * big) - 3, 'grab', g);
  });

  // ------------------------------- Ereignisse ------------------------------
  Bus.on('corpse:add', c => { if (ready && !cObj.has(c.id)) addCorpse(c, c.cause === 'kampf' && c.kind !== 'mensch' && c.age < 0.05 ? 5 : 0); });   // gefallene Feinde: erst das Umfallen des Kampfmoduls abwarten
  Bus.on('corpse:cleared', (c, how) => {
    const o = cObj.get(c.id); if (o) { Gfx.drop(o.root); cObj.delete(c.id); }
    if (!ready) return;
    const sel = UI.selection; if (sel && sel.kind === 'kadaver' && sel.ref === c) UI.select(null);
    Gfx.setHover(null);
    if (how === 'verscharrt') { const x = c.gx !== undefined ? c.gx : c.x, z = c.gz !== undefined ? c.gz : c.z; addMound(x, z); Gfx.dust(x, Terrain.h(x, z) + 0.3, z, 10, 1.6); Sound.playAt('place', x, z, 160); }
    else if (how === 'zerfall') Gfx.dust(c.x, Terrain.h(c.x, c.z) + 0.3, c.z, 6, 1.4);
  });
  Bus.on('corpse:pickup', c => { if (ready) Gfx.dust(c.x, Terrain.h(c.x, c.z) + 0.3, c.z, 4, 1); });
  Bus.on('grave:add', g => {
    if (!ready) return;
    addGrave(g, Sim.S); Gfx.dust(g.x, Terrain.h(g.x, g.z) + 0.3, g.z, 14, 1.8);
    Sound.play('totenglocke');
  });
  Bus.on('loot', (c, got) => { if (ready && got.some(l => l.res === 'taler')) Sound.play('coin'); });
  Bus.on('newday', () => {   // frische Erde wächst nach ein paar Tagen zu
    const S = Sim.S; if (!ready || !S.graves) return;
    for (const g of S.graves) { const o = gObj.get(g.id); if (o && o.fresh && S.day - (g.at || g.day) >= 3) { Gfx.drop(o.m); gObj.delete(g.id); addGrave(g, S); } }
  });

  // ------------------------------ Oberfläche -------------------------------
  const CAUSE = { wolf: 'von Wölfen gerissen', soeldner: 'von Söldnern erschlagen', dieb: 'von Dieben erschlagen', plague: 'an der Seuche gestorben', cull: /*t*/'notgeschlachtet', kampf: 'im Kampf gefallen' };
  const ageText = h => h < 1 ? 'eben erst' : h < 24 ? `${Math.floor(h)} Std.` : `${Math.floor(h / 24)} ${h < 48 ? 'Tag' : 'Tage'}${Math.floor(h % 24) ? ` ${Math.floor(h % 24)} Std.` : ''}`;
  UI.ext.sel.kadaver = (sel, S) => {
    const c = sel.ref; if (!S.corpses || !S.corpses.includes(c)) return null;
    const a = c.by && Sim.getA(c.by), why = kd.block();
    const sub = c.kind === 'mensch' ? `${c.title} · † Tag ${c.day}` : c.kind === 'kuh' ? 'Milchkuh' : c.kind === 'sau' ? 'Schwein' : c.kind === 'wolf' ? 'Erlegter Räuber aus dem Bergwald' : 'Liegt erschlagen auf der Alm';
    const cause = c.kind === 'mensch' && c.cause === 'plague' ? 'am Fieber gestorben' : c.kind === 'mensch' && c.cause === 'wolf' ? 'von Wölfen getötet' : c.kind === 'kuh' && c.cause === 'plague' ? 'an der Seuche verendet' : CAUSE[c.cause] || '';
    const state = c.rot ? 'Verwest – Seuchengefahr!' : c.age >= K.warnAt ? 'Beginnt bald zu verwesen' : 'Frisch';
    const who = a ? `${esc(a.name)}${c.carried ? ' (trägt ihn)' : a.plan.some(st => st.kad === c.id) ? ' (unterwegs)' : ' (nach seinem Arbeitsgang)'}` : why === 'nacht' ? 'niemand – Nachtruhe' : why === 'gefahr' ? 'niemand – erst wenn die Gefahr vorbei ist' : 'noch niemand frei';
    let hint;
    if (c.kind === 'mensch') hint = `Ein Bewohner trägt den Leichnam zur Kapelle und begräbt ihn dort. Bis dahin trauern die Leute (Zufriedenheit −${K.sat.mensch} %).`;
    else if (c.kind === 'kuh') hint = c.cause === 'cull' ? 'Das Fleisch ist schon verwertet – der Rest wird am Waldrand verscharrt.' : c.tainted ? 'Verseucht – zu retten ist da nichts mehr. Verscharren, bevor sich andere anstecken.' : !c.rot && c.age <= K.meatHours ? `Rasch geborgen, lässt sich noch Fleisch retten (noch etwa ${Math.max(1, Math.ceil(K.meatHours - c.age))} Std.).` : 'Für Fleisch ist es zu spät – er wird am Waldrand verscharrt.';
    else if (c.kind === 'sau') hint = c.tainted ? 'Am Rotlauf verendet – zu verwerten ist da nichts. Verscharren, bevor sich andere anstecken.' : 'Verhungert – an dem Tier ist nichts mehr dran. Es wird am Waldrand verscharrt.';
    else if (c.kind === 'wolf') hint = c.rot ? 'Das Fell ist verdorben. Verscharren, bevor er Seuchen bringt.' : 'Beim Wegräumen wird ihm das Fell abgezogen – der Händler zahlt gut dafür.';
    else hint = 'Wird am Waldrand verscharrt. Was er bei sich trägt, sammelt der Totengräber ein.';
    if (!c.rot && kd.active()) hint += ` Bleibt er länger als einen Tag liegen, verwest er: Seuchen drohen, und nachts lockt der Geruch Wölfe an.`;
    return `<h3>${kd.label(c)}</h3><div class="sub">${sub}${cause ? ' · ' + cause : ''}</div><div class="status${c.rot ? ' bad' : ''}">${state}</div>
      <div class="row"><span>Liegt hier seit</span><b>${ageText(c.age)}</b></div>
      <div class="row"><span>Wird geholt von</span><b class="${a ? '' : 'bad'}">${who}</b></div>
      <button class="btn gold wide" data-act="kadPrio" ${c.prio || c.carried ? 'disabled' : ''}>${c.prio ? 'Hat Vorrang' : 'Vorrangig wegräumen'}</button>
      <div class="hint">${hint}</div>`;
  };
  UI.ext.act.kadPrio = sel => { if (kd.prioritize(sel.ref.id)) { Sound.play('click'); const why = kd.block(); if (why) UI.toast(why === 'nacht' ? 'Vorgemerkt – nachts wird nicht geräumt, gleich am Morgen geht es los.' : 'Vorgemerkt – solange Gefahr droht, geht niemand hinaus.'); } };
  UI.ext.sel.grab = (sel, S) => {
    const g = sel.ref; if (!S.graves || !S.graves.includes(g)) return null;
    const kap = S.buildings.some(b => b.type === 'kapelle');
    return `<h3>Grab von ${esc(g.name)}</h3><div class="sub">${kap ? 'Friedhof an der Bergkapelle' : 'Einsames Grab am Waldrand'}</div><div class="desc">„${g.text}“</div><div class="hint">Gräber bleiben – die Alm vergisst ihre Toten nicht.</div>`;
  };
  const prevKap = UI.ext.info.kapelle;
  UI.ext.info.kapelle = (b, S) => {
    const n = (S.graves || []).length, open = (S.corpses || []).filter(c => c.kind === 'mensch').length;
    return (prevKap ? prevKap(b, S) || '' : '') + (n || open ? `<div class="row"><span>Friedhof</span><b>${n} ${n === 1 ? 'Grab' : 'Gräber'}</b></div>` : '') +
      (open ? `<div class="status bad">${open === 1 ? 'Ein Toter wartet' : open + ' Tote warten'} noch auf das Begräbnis.</div>` : '') +
      (n ? `<div class="list">${S.graves.slice(-6).map(g => `${esc(g.name)} († Tag ${g.day})`).join(', ')}${n > 6 ? ' …' : ''}</div>` : '');
  };
  UI.ext.agent.push((a, S) => {
    const m = kd.malus(); if (!(m >= 0.5)) return '';
    const open = S.corpses.some(c => c.kind === 'mensch');
    return `<div class="row"><span>${open ? 'Trauer (Tote unbestattet)' : 'Trauer'}</span><b class="bad">−${m.toFixed(0)} %</b></div>`;
  });

  return { darkMat, obj: id => cObj.get(id) };
})();
