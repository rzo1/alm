// ---------------------------------------------------------------------------
// SAUMZUG – DARSTELLUNG (Bergalm): Block „Saumzug zum Hochleger“ im Fenster „Erschließung · Steig und Gipfel“ (6i_hochgebirge_view.js ruft
// SaumView.block) und im Fenster der Almhütte am Hochleger (das Lager oben): Bestand oben, Sollbestand, unterwegs, wer trägt, offene
// Lieferungen, Zustand des Wegs. Baustellen, Ausbauten und Reparaturen oben zeigen „Wartet auf Material (3 Bretter fehlen)“.
// Dazu Bretterstapel am Lager oben, am Fuß der Geländestufe und an wartenden Baustellen. Logik: 2n_saumzug.js (Sim.saum).
//
// Der Hinweis im Gebäudefenster hängt an der Beschreibung (Sim.prop(b, 'desc')): Das Fenster einer Baustelle kennt keinen eigenen
// Erweiterungspunkt (60_ui.js zeigt dort nur „Im Bau …“), die Beschreibung steht aber in jedem Zustand darüber.
// Für Prüfskripte: SaumView.block(S) (HTML), SaumView.info() → { stapel }.
// ---------------------------------------------------------------------------
const SaumView = (() => {
  const W = BALANCE.saum, M = () => Sim.saum;
  const an = () => !!(Sim.saum && Sim.S && Sim.saum.aktiv());
  const name = k => (RES[k] && RES[k].name) || k;
  const sek = s => s >= 90 ? `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} s` : Math.round(s) + ' s';
  const liste = f => Object.keys(f).map(k => `${UI.ic(k)} ${f[k]}`).join(' ');
  const wohin = to => to === 'seg:stufe' ? 'zum Stufenfuß' : to && to.startsWith('b:') ? 'zur Baustelle' : 'ins Lager';

  // Block fürs Fenster: Weg, Lager mit Soll, Träger, offene Lieferungen
  function block(S, kurz) {
    if (!an()) return '';
    const st = M().stand(), w = st.weg, un = st.unterwegs;
    if (!w) return '';
    const zu = !w.schneise, langsam = w.voll > w.frei * 1.25;
    let h = `<div class="row"><span>Saumzug zum Hochleger</span><b>${st.traeger.length ? st.traeger.length + ' Träger unterwegs' : st.offen.length ? 'wartet' : 'ruht'}</b></div>`;
    h += `<div class="status${langsam || !w.stufen ? ' bad' : ''}">${!w.stufen ? 'Über die Geländestufe kommt noch keine Last – erst „Stufen und Leitern“ bauen (ihr Material tragen die Träger an den Stufenfuß).'
      : zu ? `Die Schneise ist ${w.offen && S.berg.hl ? 'wieder zugewachsen' : 'noch nicht geschlagen'}: Mit Last dauert ein Gang hinauf ${sek(w.voll)} statt ${sek(w.frei)}.`
      : `Schneise frei, Stufen stehen: ein Gang hinauf dauert mit Last ${sek(w.voll)}${S.season === 'winter' ? ' (Winter: verschneiter Steig)' : ''}.`}</div>`;
    if (w.stufen || st.offen.length || Object.keys(st.lager).some(k => st.lager[k] > 0)) {
      h += `<div class="row sm"><span>${esc(st.platz.name)}</span><b>oben · Soll</b></div>`;
      for (const k of M().WAREN) {
        if (RES[k].when && !RES[k].when(S) && !(st.lager[k] > 0)) continue;
        const so = st.soll[k] || 0;
        h += `<div class="row sm"><span>${UI.ic(k)} ${name(k)} <b>${Math.floor(st.lager[k] || 0)}</b>${un[k] ? ` <small>+${un[k]} unterwegs</small>` : ''}</span><div class="seg"><button data-saum="soll:${k}:-" ${so > 0 ? '' : 'disabled'}>−</button><button class="on" disabled>${so}</button><button data-saum="soll:${k}:+" ${so < W.sollMax ? '' : 'disabled'}>+</button></div></div>`;
      }
      if (!st.sollAn) h += '<div class="hint">Auf Vorrat wird getragen, sobald am Hochleger eine Almhütte steht – sie ist das Lager oben.</div>';
      h += `<div class="row sm"><span>${UI.ic('pop')} Träger höchstens</span><div class="seg"><button data-saum="n:-" ${st.n > 0 ? '' : 'disabled'}>−</button><button class="on" disabled>${st.n}</button><button data-saum="n:+" ${st.n < st.max ? '' : 'disabled'}>+</button></div></div>`;
    }
    for (const t of st.traeger) h += `<div class="row sm"><span>${esc(t.name)}</span><b>${t.res ? `${UI.ic(t.res)} ${t.n} ${wohin(t.to)}` : 'holt die nächste Last'}</b></div>`;
    for (const o of st.offen.slice(0, kurz ? 3 : 6)) h += `<div class="row sm"><span>${esc(o.name)}</span><b class="bad">${liste(o.fehlt)} ${Object.values(o.fehlt).reduce((s, n) => s + n, 0) === 1 ? 'fehlt' : 'fehlen'}</b></div>`;
    if (st.offen.length > (kurz ? 3 : 6)) h += `<div class="row sm"><span>… und ${st.offen.length - (kurz ? 3 : 6)} weitere Lieferungen</span><b></b></div>`;
    if (st.offen.length && !st.traeger.length) h += `<div class="status bad">${st.n ? Sim.isNight() ? 'Nachtruhe – am Morgen wird wieder getragen.' : Sim.berg.storm() && Sim.berg.storm().phase === 'run' ? 'Wettersturz – über die Stufe trägt jetzt niemand.' : 'Gerade ist kein Träger frei.' : 'Der Saumzug ruht (0 Träger) – das Material bleibt unten liegen.'}</div>`;
    if (!kurz) h += `<div class="hint">Was über der Stufe verbaut wird, muss hinauf: Träger laden am Almhaus auf (${Object.keys(W.last).map(k => `${W.last[k]} ${name(k)}`).join(', ')} je Gang) und tragen es über den Steig. Der <b>Sollbestand</b> lässt sie auf Vorrat tragen – dann beginnt oben jeder Bau sofort.</div>`;
    return h;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-saum]'); if (!b || b.disabled || !an()) return;
    const [cmd, a1, a2] = b.dataset.saum.split(':'), st = M().stand();
    if (cmd === 'soll') M().setSoll(a1, (st.soll[a1] || 0) + (a2 === '+' ? W.sollStep : -W.sollStep));
    else if (cmd === 'n') M().setTraeger(st.n + (a1 === '+' ? 1 : -1));
    Sound.play('click'); UI.refresh();
  });

  // Hinweis im Gebäudefenster (Baustelle, Ausbau, Reparatur oben): hängt an der Beschreibung
  const prop0 = Sim.prop;
  Sim.prop = (b, key) => {
    const v = prop0(b, key);
    if (key !== 'desc' || !b || !b.mat || !an()) return v;
    const f = M().fehlt(b); if (!f || !Object.keys(f).length) return v;
    const was = b.mat.up ? 'Der Ausbau beginnt' : b.mat.rep ? 'Ausgebessert wird' : 'Der Bau geht weiter';
    return (v || BUILDINGS[b.type].desc || '') + `</div><div class="status bad">${M().fehltText(f)}. ${was}, sobald die Träger es über die Stufe gebracht haben.</div><div>`;
  };
  // Almhütte am Hochleger: das Lager oben
  { const prev = UI.ext.info.almhuette; UI.ext.info.almhuette = (b, S) => (prev ? prev(b, S) || '' : '') + (an() && Terrain.region(b.x, b.z) === 'hoch' ? block(S, true) + '<button class="btn wide" data-berg="open">Erschließung · Steig und Gipfel</button>' : ''); }
  UI.ext.agent.push(a => {
    const d = a.duty; if (!d || d.k !== 'saum' || !an()) return '';
    return `<div class="status">Träger im Saumzug${d.load ? `: ${d.load.n} ${name(d.load.res)} ${wohin(d.to)}` : ' – holt die nächste Traglast am Almhaus'}.</div>`;
  });

  // -------------------------------- Stapel ---------------------------------
  // Was oben liegt, sieht man: Bretter- und Steinstapel am Lager, am Stufenfuß (Material für die Stufen) und an wartenden Baustellen
  let grp = null, sig = '', stapel = 0, tick = 0;
  function pile(b, x, z, n, k, rot) {
    const y = Terrain.h(x, z);
    b.at(x, y, z, rot || 0.4, () => {
      if (k === 'stein') { for (let i = 0; i < Math.min(n, 12); i++) b.box('stone', 0.5, 0.34, 0.4, (i % 3) * 0.56 - 0.56, Math.floor(i / 6) * 0.36, (Math.floor(i / 3) % 2) * 0.46, { c: 0x9a968f }); return; }
      if (k === 'eisen') { for (let i = 0; i < Math.min(n, 6); i++) b.cyl('metal', 0.26, 0.26, 0.09, 0.9, i * 0.1, 0.9, { c: 0x6a7078, seg: 8 }); return; }
      const m = Math.min(Math.ceil(n), 40);
      for (let i = 0; i < m; i++) { const lay = Math.floor(i / 4); b.box('wood', 2.4, 0.09, 0.3, 0, 0.1 + lay * 0.1, (i % 4) * 0.33 - 0.5, { c: lay % 2 ? 0xc9a36b : 0xb88f58 }); }
      b.box('wood', 0.16, 0.1, 1.5, -0.8, 0, 0, { c: 0x6a4a30 }); b.box('wood', 0.16, 0.1, 1.5, 0.8, 0, 0, { c: 0x6a4a30 });
    });
    stapel++;
  }
  // Platz neben dem Eingang eines Gebäudes: seitlich um lx versetzt, lz Meter vor der Tür → [x, z, Drehung]
  const neben = (o, lx, lz) => { const p = Sim.localToWorld(o, lx, BUILDINGS[o.type].size[1] / 2 + 1.5 + lz); return [p[0], p[1], o.rot * Math.PI / 2]; };
  function build(S) {
    if (grp) { Gfx.drop(grp); grp = null; }
    stapel = 0; if (!an()) return;
    const st = M().stand(), q = Terrain.routes.pass, f = q.pts[q.segs.find(s => s.id === 'stufe').a], segJ = S.berg.seg.stufe && S.berg.seg.stufe.job;
    grp = Models.partMesh(b => {
      let i = 0;
      const hut = S.buildings.find(o => BUILDINGS[o.type].almCenter && o.prog >= 1 && Terrain.region(o.x, o.z) === 'hoch'), lp = hut ? neben(hut, 3.4, 1.4) : [st.platz.x + 2, st.platz.z, 0.4];
      for (const k of M().WAREN) { const n = Math.floor(st.lager[k] || 0); if (n > 0) { pile(b, lp[0] + Math.cos(lp[2]) * i * 1.9, lp[1] - Math.sin(lp[2]) * i * 1.9, n, k, lp[2]); i++; } }
      if (segJ && segJ.mat) for (const k in segJ.mat.got) if (segJ.mat.got[k] > 0) pile(b, f[0] + 2.4, f[1] + (k === 'bretter' ? 0 : 1.6), segJ.mat.got[k], k, 0);
      for (const o of S.buildings) { if (!o.mat || o.host || o.mat.rep) continue; let j = 0; for (const k in o.mat.got) if (o.mat.got[k] > 0) { const q = neben(o, -3.2 - j * 1.9, 1.2); pile(b, q[0], q[1], o.mat.got[k], k, q[2]); j++; } }
    });
    grp.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    Gfx.scene.add(grp);
  }
  const key = S => { const st = M().stand(), sj = S.berg.seg.stufe && S.berg.seg.stufe.job; return JSON.stringify([st.lager, st.platz.x, st.platz.z, sj && sj.mat ? sj.mat.got : 0, S.buildings.filter(b => b.mat && !b.host).map(b => [b.id, b.mat.got])]); };
  Gfx.hooks.reset.push(() => { sig = ''; if (grp) { Gfx.drop(grp); grp = null; } stapel = 0; });
  let exported = false;
  Gfx.hooks.update.push((S, dt) => {
    if (!exported && window.ALM) { exported = true; window.ALM.SaumView = SaumView; }   // für Prüfskripte
    tick -= dt; if (tick > 0) return; tick = 0.5;
    if (!an()) { if (grp) { Gfx.drop(grp); grp = null; sig = ''; stapel = 0; } return; }
    const k = key(S); if (k !== sig) { sig = k; build(S); }
  });
  for (const ev of ['saum:lieferung', 'saum:bestellt', 'saum:fertig']) Bus.on(ev, () => { tick = 0; if (typeof UI !== 'undefined' && UI.refresh) UI.refresh(); });

  return { block, info: () => ({ stapel }) };
})();
