// ---------------------------------------------------------------------------
// EREIGNISSE (Darstellung): Flammen, Rauch und Glut, Eimer und Bündel als Traglast,
// braunes Hochwasser, Staub- und Geröllwolke der Mure, beschädigte Gebäude,
// Warnfenster mit Kamerasprung, Zusätze in den Infofenstern, Symbole und Klänge.
// Logik und öffentliche API: 23_ereignisse.js (Sim.events).
// Für Missionen: Tutorial.CHECK.evOver { ev } · fireOut { n } · healthy, Tutorial.ACT.event { ev, … }.
// ---------------------------------------------------------------------------
(() => {
  const E = BALANCE.events, rnd = (k = 1) => (Math.random() - 0.5) * k;

  // -------------------------------- Symbole --------------------------------
  const D = Icons.D;
  D.medizin = g => {
    g.fillStyle = '#7a4a22'; g.fillRect(27, 6, 10, 9); g.fillStyle = '#3d6b4a'; g.beginPath(); g.moveTo(26, 15); g.lineTo(38, 15); g.lineTo(46, 26); g.lineTo(46, 56); g.quadraticCurveTo(46, 60, 42, 60); g.lineTo(22, 60); g.quadraticCurveTo(18, 60, 18, 56); g.lineTo(18, 26); g.closePath(); g.fill();
    g.strokeStyle = '#1e3a27'; g.lineWidth = 2.5; g.stroke(); g.fillStyle = '#f4ecd8'; g.fillRect(21, 31, 22, 20); g.fillStyle = '#c0392b'; g.fillRect(29.5, 34, 5, 14); g.fillRect(25, 38.5, 14, 5);
  };
  D.ev_fire = g => {
    const fl = (c, s) => { g.fillStyle = c; g.beginPath(); g.moveTo(32, 32 - 26 * s); g.bezierCurveTo(32 + 6 * s, 32 - 10 * s, 32 + 22 * s, 32 - 4 * s, 32 + 17 * s, 32 + 14 * s); g.bezierCurveTo(32 + 12 * s, 32 + 28 * s, 32 - 12 * s, 32 + 28 * s, 32 - 17 * s, 32 + 14 * s); g.bezierCurveTo(32 - 22 * s, 32, 32 - 8 * s, 32 - 4 * s, 32 - 9 * s, 32 - 14 * s); g.bezierCurveTo(32 - 2 * s, 32 - 12 * s, 32 - 2 * s, 32 - 20 * s, 32, 32 - 26 * s); g.fill(); };
    fl('#c8321a', 1.05); fl('#f08a1c', 0.78); g.translate(0, 8); fl('#ffe27a', 0.42);
  };
  D.ev_flood = g => {
    g.fillStyle = '#7a5536'; g.fillRect(22, 22, 22, 20); g.fillStyle = '#5a3a26'; g.beginPath(); g.moveTo(16, 24); g.lineTo(33, 8); g.lineTo(50, 24); g.closePath(); g.fill();
    g.lineWidth = 6; for (let i = 0; i < 3; i++) { g.strokeStyle = ['#8a6a44', '#6f93a8', '#8a6a44'][i]; g.beginPath(); const y = 36 + i * 9; g.moveTo(4, y); for (let x = 4; x <= 60; x += 14) g.quadraticCurveTo(x + 3.5, y - 6, x + 7, y), g.quadraticCurveTo(x + 10.5, y + 6, x + 14, y); g.stroke(); }
  };
  D.ev_avalanche = g => {
    g.fillStyle = '#8f8a80'; g.beginPath(); g.moveTo(4, 58); g.lineTo(26, 8); g.lineTo(60, 58); g.closePath(); g.fill(); g.fillStyle = '#f4f4f0'; g.beginPath(); g.moveTo(26, 8); g.lineTo(18, 26); g.lineTo(25, 22); g.lineTo(30, 28); g.lineTo(37, 24); g.closePath(); g.fill();
    g.fillStyle = '#6b5a45'; for (const [x, y, r] of [[38, 34, 6], [46, 45, 8], [36, 50, 5], [53, 55, 5]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    g.strokeStyle = '#3a3026'; g.lineWidth = 2.5; for (const [x, y] of [[30, 30], [38, 42]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x - 7, y - 9); g.stroke(); }
  };
  D.ev_plague = g => {
    g.strokeStyle = '#6fa832'; g.lineWidth = 5; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.beginPath(); g.moveTo(32 + Math.cos(a) * 14, 32 + Math.sin(a) * 14); g.lineTo(32 + Math.cos(a) * 26, 32 + Math.sin(a) * 26); g.stroke(); g.fillStyle = '#6fa832'; g.beginPath(); g.arc(32 + Math.cos(a) * 26, 32 + Math.sin(a) * 26, 4, 0, TAU); g.fill(); }
    g.fillStyle = '#9bd14a'; g.beginPath(); g.arc(32, 32, 17, 0, TAU); g.fill(); g.fillStyle = '#3d6b1c'; for (const [x, y, r] of [[26, 27, 4], [38, 30, 3], [31, 39, 4.5]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  };
  D.ev_cattlePlague = g => {
    g.strokeStyle = '#e9e2cf'; g.lineWidth = 5; g.beginPath(); g.moveTo(14, 20); g.quadraticCurveTo(8, 8, 18, 6); g.moveTo(50, 20); g.quadraticCurveTo(56, 8, 46, 6); g.stroke();
    g.fillStyle = '#8a5a34'; g.beginPath(); g.ellipse(32, 32, 19, 21, 0, 0, TAU); g.fill(); g.fillStyle = '#e8c9b0'; g.beginPath(); g.ellipse(32, 46, 13, 9, 0, 0, TAU); g.fill();
    g.strokeStyle = '#1d1612'; g.lineWidth = 3; for (const x of [24, 40]) { g.beginPath(); g.moveTo(x - 4, 24); g.lineTo(x + 4, 32); g.moveTo(x + 4, 24); g.lineTo(x - 4, 32); g.stroke(); }
    g.fillStyle = '#9bd14a'; g.beginPath(); g.arc(52, 50, 9, 0, TAU); g.fill(); g.fillStyle = '#3d6b1c'; g.beginPath(); g.arc(50, 48, 2.5, 0, TAU); g.arc(55, 53, 2, 0, TAU); g.fill();
  };
  D.ev_famine = g => {
    g.fillStyle = '#8a5a34'; g.beginPath(); g.moveTo(8, 30); g.lineTo(56, 30); g.quadraticCurveTo(54, 54, 32, 54); g.quadraticCurveTo(10, 54, 8, 30); g.fill(); g.fillStyle = '#3a2616'; g.beginPath(); g.ellipse(32, 30, 24, 6, 0, 0, TAU); g.fill();
    g.strokeStyle = '#b9bcc0'; g.lineWidth = 4; g.beginPath(); g.moveTo(40, 30); g.lineTo(54, 8); g.stroke(); g.fillStyle = '#ffab8f'; g.font = 'bold 20px Georgia'; g.textAlign = 'center'; g.fillText('leer', 30, 49);
  };

  D.ev_rockfall = g => {
    g.fillStyle = '#8f8a80'; g.beginPath(); g.moveTo(2, 60); g.lineTo(2, 10); g.lineTo(20, 4); g.lineTo(30, 26); g.lineTo(22, 60); g.closePath(); g.fill();
    g.fillStyle = '#6b655c'; g.beginPath(); g.moveTo(2, 60); g.lineTo(12, 30); g.lineTo(22, 60); g.closePath(); g.fill();
    g.fillStyle = '#5a5148'; for (const [x, y, r] of [[38, 18, 6], [46, 34, 8], [36, 44, 5], [52, 52, 6]]) { g.beginPath(); g.moveTo(x - r, y); g.lineTo(x - r * 0.3, y - r); g.lineTo(x + r, y - r * 0.4); g.lineTo(x + r * 0.7, y + r * 0.8); g.lineTo(x - r * 0.5, y + r); g.closePath(); g.fill(); }
    g.strokeStyle = '#3a3026'; g.lineWidth = 2.5; for (const [x, y] of [[36, 8], [47, 22], [40, 36]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x - 5, y - 8); g.stroke(); }
  };
  D.ev_bridge = g => {
    g.strokeStyle = '#6fa3c0'; g.lineWidth = 5; for (const y of [50, 58]) { g.beginPath(); g.moveTo(4, y); for (let x = 4; x <= 60; x += 14) g.quadraticCurveTo(x + 3.5, y - 5, x + 7, y), g.quadraticCurveTo(x + 10.5, y + 5, x + 14, y); g.stroke(); }
    g.fillStyle = '#7a5536'; g.save(); g.translate(18, 34); g.rotate(-0.12); g.fillRect(-16, -4, 26, 7); g.fillRect(-12, 3, 4, 14); g.restore(); g.save(); g.translate(48, 30); g.rotate(0.45); g.fillRect(-10, -4, 22, 7); g.fillRect(4, 3, 4, 12); g.restore();
    g.strokeStyle = '#f4ecd8'; g.lineWidth = 3; for (const [y, w] of [[8, 34], [16, 24], [24, 30]]) { g.beginPath(); g.moveTo(10, y); g.quadraticCurveTo(10 + w * 0.6, y - 5, 10 + w, y + 2); g.stroke(); }
  };
  D.ev_blockade = g => {
    g.fillStyle = '#24365a'; g.beginPath(); g.ellipse(32, 30, 20, 4, 0, 0, TAU); g.fill(); g.fillStyle = '#1d1d22'; g.fillRect(22, 10, 20, 20); g.fillStyle = '#b8862e'; g.fillRect(22, 24, 20, 4);
    g.fillStyle = '#8a6a45'; g.fillRect(18, 40, 28, 16); g.strokeStyle = '#3a2616'; g.lineWidth = 2; g.strokeRect(18, 40, 28, 16);
    g.strokeStyle = '#c0392b'; g.lineWidth = 7; g.beginPath(); g.moveTo(10, 10); g.lineTo(54, 56); g.moveTo(54, 10); g.lineTo(10, 56); g.stroke();
  };

  // --------------------------------- Klänge --------------------------------
  const K = Sound.kit;
  Sound.FX.ev_alarm = (k = 1) => { const t = K.now(); for (let i = 0; i < 7; i++) [[1, 1], [2.76, 0.5], [5.4, 0.25]].forEach(([m, a]) => K.tone('sine', 830 * m, t + i * 0.2, 0.002, 0.32, 0.17 * a * k, null, { rev: true })); };
  Sound.FX.ev_crackle = (k = 1) => { const t = K.now(); for (let i = 0; i < 3; i++) K.noise(t + Math.random() * 0.25, 0.03 + Math.random() * 0.04, 'highpass', 1800 + Math.random() * 2500, 1, (0.18 + Math.random() * 0.25) * k); K.noise(t, 0.5, 'lowpass', 300, 0.6, 0.12 * k, null, { a: 0.1 }); };
  Sound.FX.ev_hiss = (k = 1) => { const t = K.now(); K.noise(t, 0.2, 'lowpass', 900, 0.8, 0.3 * k); K.noise(t + 0.05, 0.7, 'highpass', 3200, 0.6, 0.22 * k, null, { a: 0.03, to: 6000 }); };
  Sound.FX.ev_rumble = (k = 1) => { const t = K.now(); K.noise(t, 2.6, 'lowpass', 110, 0.8, 0.9 * k, null, { a: 0.5, to: 50, rev: true }); K.tone('sine', 46, t, 0.4, 2.2, 0.35 * k, null, { to: 34 }); };
  Sound.FX.ev_roar = (k = 1) => { const t = K.now(); K.noise(t, 5.5, 'lowpass', 420, 0.5, 1.3 * k, null, { a: 0.6, to: 70, rev: true }); K.noise(t + 0.3, 4, 'bandpass', 900, 0.7, 0.35 * k, null, { a: 0.8, to: 200 }); K.tone('sine', 55, t, 0.5, 4.5, 0.5 * k, null, { to: 30 }); };
  Sound.FX.ev_water = (k = 1) => { const t = K.now(); K.noise(t, 1.6, 'bandpass', 520, 0.5, 0.3 * k, null, { a: 0.5, to: 380 }); K.noise(t, 1.6, 'lowpass', 160, 0.7, 0.35 * k, null, { a: 0.5 }); };
  Sound.FX.ev_cough = (k = 1) => { const t = K.now(); for (let i = 0; i < 2; i++) { K.noise(t + i * 0.26, 0.11, 'bandpass', 750, 1.4, 0.4 * k); K.tone('sawtooth', 150, t + i * 0.26, 0.004, 0.1, 0.1 * k, null, { to: 95 }); } };
  Sound.FX.ev_crash = (k = 1) => { const t = K.now(); K.noise(t, 1.2, 'lowpass', 1400, 0.6, 0.9 * k, null, { to: 150, rev: true }); K.tone('sine', 70, t, 0.01, 0.7, 0.6 * k, null, { to: 32 }); };

  // ------------------------------ Oberfläche -------------------------------
  const style = document.createElement('style');
  style.textContent = `
#ev-panel{position:absolute;left:8px;bottom:150px;width:min(250px,calc(100vw - 16px));padding:9px 9px 5px;display:flex;flex-direction:column;gap:4px;z-index:2}
#ev-panel h4{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--gold);margin:0 0 1px 3px}
.ev-row{font:inherit;color:var(--cream);text-align:left;display:flex;align-items:center;gap:8px;padding:4px 8px 4px 5px;border-radius:7px;border:2px solid var(--iron);cursor:pointer;background:linear-gradient(rgba(60,38,20,.6),rgba(20,12,5,.7));min-height:44px;text-shadow:0 1px 0 #000}
.ev-row:hover{filter:brightness(1.25)}.ev-row .ic{width:32px;height:32px;flex:none}.ev-row b{display:block;font-size:14.5px;line-height:1.1}.ev-row small{display:block;font-size:12px;opacity:.9;line-height:1.2}
.ev-row.run{border-color:#7a2010;background:linear-gradient(rgba(140,50,25,.75),rgba(60,16,8,.8));animation:evpulse 1.3s infinite}.ev-row.warn b{color:#ffd98a}
@keyframes evpulse{50%{box-shadow:0 0 12px 2px rgba(255,120,60,.7)}}
.ev-send{display:block;width:100%;padding:5px 8px;min-height:34px;font-size:13px;margin:0 0 3px}.ev-send .ic{width:16px;height:16px}
.ev-btns{display:flex;gap:4px;flex-wrap:wrap;margin:2px 0 6px 12px}.ev-btns .btn{padding:4px 9px;min-height:32px;font-size:12.5px}
@media (max-width:820px),(max-height:520px){#ev-panel{bottom:96px;width:auto;max-width:46vw;padding:5px 5px 2px;gap:3px}#ev-panel h4{display:none}.ev-row{min-height:34px;padding:2px 8px 2px 3px}.ev-row .ic{width:24px;height:24px}.ev-row b{font-size:12.5px}.ev-row small{display:none}}`;
  document.head.appendChild(style);

  let panel = null, panelHTML = '', uiT = 0;
  const ICON = { flood: 'ev_flood', avalanche: 'ev_avalanche', fire: 'ev_fire', plague: 'ev_plague', cattlePlague: 'ev_cattlePlague', famine: 'ev_famine', rockfall: 'ev_rockfall', bridge: 'ev_bridge', blockade: 'ev_blockade' };
  // Knopf „Knecht entsenden“, solange der Händler aus einem behebbaren Grund ausbleibt
  function sendBtn(S, agentId) {
    const b = Sim.events.blockade(); if (!b || !b.fix || b.sent || b.cleared) return '';
    const c = b.cost || {}, can = Object.keys(c).every(k => (S.res[k] || 0) >= c[k]) && (agentId ? Sim.events.canSend(Sim.getA(agentId)) : S.agents.some(Sim.events.canSend));
    return `<button class="btn gold ev-send" data-ev="send${agentId ? ':' + agentId : ''}" ${can ? '' : 'disabled'}>${agentId ? 'Ins Tal schicken: Weg frei machen' : 'Jemanden ins Tal entsenden'}${Object.keys(c).length ? ' (' + Object.keys(c).map(k => `${UI.ic(k)} ${c[k]}`).join(' ') + ')' : ''}</button>`;
  }
  function jump(id) {
    const S = Sim.S, e = S.ev.list.find(q => q.id === id); if (!e) return;
    Sound.play('click');
    Gfx.Cam.set({ x: e.x, z: e.z, dist: Math.min(Gfx.Cam.tdist, 46) });
    const b = e.k === 'fire' ? Sim.getB(e.bid) : e.k === 'avalanche' || e.k === 'bridge' ? Sim.getB(e.tid) : e.k === 'famine' || e.k === 'blockade' ? S.buildings.find(q => q.type === 'almhaus') : null;
    if (b) UI.select({ kind: 'building', ref: b });
    else if (e.k === 'cattlePlague') { const c = S.cows.find(q => q.sick > 0); if (c) UI.select(c.state === 'inStall' ? { kind: 'building', ref: Sim.getB(c.stall) } : { kind: 'cow', ref: c }); }
  }
  function ensurePanel() {
    if (panel && panel.isConnected) return panel;
    const hud = document.getElementById('hud'); if (!hud) return null;
    panel = document.createElement('div'); panel.id = 'ev-panel'; panel.className = 'wood panel hidden'; hud.appendChild(panel); panelHTML = '';
    panel.addEventListener('click', e => { const r = e.target.closest('[data-evgo]'); if (r) jump(+r.dataset.evgo); });
    return panel;
  }
  function updatePanel(S) {
    const p = ensurePanel(); if (!p) return;
    const l = S.mode === 'menu' ? [] : Sim.events.active();
    const html = l.length ? '<h4>Gefahren</h4>' + l.map(e => `<button class="ev-row ${e.phase}" data-evgo="${e.id}" title="Hinspringen">${UI.ic(ICON[e.k])}<span><b>${e.name}</b><small>${e.text}</small></span></button>${e.k === 'blockade' ? sendBtn(S) : ''}`).join('') : '';
    if (html !== panelHTML) { panelHTML = html; p.innerHTML = html; p.classList.toggle('hidden', !html); }
  }

  // Zusätze in den Infofenstern
  const pct = v => Math.round(v * 100) + ' %';
  function cowRow(c, S) {
    return `<div class="row sm"><span class="bad">${esc(c.name)}: ${c.sev && c.crisis >= E.cattle.crisisWarn ? 'schwer krank' : 'krank'}${c.iso ? ' · abgesondert' : ''}</span></div>
      <div class="ev-btns"><button class="btn" data-ev="iso:${c.id}">${c.iso ? 'Zur Herde lassen' : 'Absondern'}</button><button class="btn" data-ev="treat:${c.id}" ${S.res.medizin >= 1 ? '' : 'disabled'}>${UI.ic('medizin')} Medizin</button><button class="btn danger" data-ev="cull:${c.id}">Notschlachten</button></div>`;
  }
  function buildingInfo(b, S) {
    let h = '';
    if (b.fire > 0) { const n = S.agents.filter(a => a.duty && a.duty.k === 'loeschen' && a.duty.b === b.id).length; h += `<div class="status bad">Es brennt! ${n ? n + (n === 1 ? ' Helfer trägt' : ' Helfer tragen') + ' Wasser vom Bach herbei.' : 'Niemand ist frei zum Löschen.'}</div><div class="row"><span>${UI.ic('ev_fire')} Feuer</span>${UI.bar(b.fire * 100, 'low')}</div>`; }
    if (!BUILDINGS[b.type].open) {
      const hz = Sim.events.hazard(b.id);
      if (hz && hz.risk > 0.25) h += `<div class="row"><span>${UI.ic('ev_avalanche')} ${BALANCE.events.snow.includes(S.season) ? 'Lawinengefahr' : 'Murengefahr'}</span><b class="${hz.forest < 0.5 ? 'bad' : ''}">${hz.risk > 0.6 ? 'hoch' : 'mittel'}</b></div><div class="row sm"><span>Schutzwald am Hang</span>${UI.bar(hz.forest * 100, hz.forest < 0.5 ? 'low' : '')}</div>${hz.forest < 1 ? '<div class="hint">Jeder Baum am Hang darüber bremst die Mure – wer dort abholzt, lebt gefährlich.</div>' : ''}`;
      const r = Sim.rectOf(b.type, b.x, b.z, b.rot);
      if (Math.max(Sim.events.flooded(b.x, b.z), Sim.events.flooded(r.x0, r.z0), Sim.events.flooded(r.x1, r.z0), Sim.events.flooded(r.x0, r.z1), Sim.events.flooded(r.x1, r.z1)) > 0) {
        const c = E.flood.shoreCost, can = Object.keys(c).every(k => (S.res[k] || 0) >= c[k]);
        h += `<div class="row"><span>${UI.ic('ev_flood')} Hochwassergefahr</span><b class="${b.shore ? '' : 'bad'}">${b.shore ? 'Ufer verbaut' : 'am Bach'}</b></div>` + (b.shore ? '' : `<button class="btn wide" data-ev="shore:${b.id}" ${can ? '' : 'disabled'}>Ufer verbauen (${Object.keys(c).map(k => `${UI.ic(k)} ${c[k]}`).join(' ')})</button>`);
      }
    }
    const ill = S.agents.filter(a => a.sick > 0 && a.home === b.id);
    if (ill.length) h += `<div class="status bad">${UI.ic('ev_plague')} Krank im Bett: ${ill.map(a => a.name + (a.sev === 2 ? ' (Lebensgefahr)' : a.sev ? ' (schwer)' : '')).join(', ')}</div>`;
    if (b.type === 'stall') { const cs = S.cows.filter(c => c.stall === b.id && c.sick > 0); if (cs.length) h += `<div class="status bad">${UI.ic('ev_cattlePlague')} Viehseuche im Stall – kranke Kühe geben keine Milch und stecken die anderen an.</div>` + cs.map(c => cowRow(c, S)).join(''); }
    if (b.type === 'almhaus') { const k = Sim.events.active('blockade')[0]; if (k) h += `<div class="status bad">${UI.ic('ev_blockade')} Der Händler bleibt aus. ${k.text}</div>${sendBtn(S)}`; }
    if (b.type === 'almhaus' && (S.res.medizin >= 1 || Sim.events.sick().length)) h += `<div class="row"><span>${UI.ic('medizin')} Medizin</span><b>${Math.floor(S.res.medizin)}</b></div>`;
    return h;
  }
  let evNest = 0;
  function wrapInfo() {
    for (const t in BUILDINGS) {
      const old = UI.ext.info[t]; if (old && old.evWrapped) continue;
      // Hängt sich später ein anderes Modul an, wird erneut umhüllt – nur die äußerste Hülle steuert den Zusatz bei
      const f = (b, S) => { evNest++; let h; try { h = old ? old(b, S) || '' : ''; } finally { evNest--; } return evNest ? h : h + buildingInfo(b, S); }; f.evWrapped = true; UI.ext.info[t] = f;
    }
  }
  UI.ext.agent.push((a, S) => {
    if (a.sick > 0) return `<div class="status bad">${UI.ic('ev_plague')} ${a.sev ? esc(Sim.events.care(a).text) + (a.sev === 2 ? '!' : '') : 'Krank – arbeitet nicht und steckt Mitbewohner an.'}${a.med ? ' Hat Medizin bekommen.' : ''}</div>`;
    if (a.duty && a.duty.k === 'loeschen') return `<div class="status bad">${UI.ic('ev_fire')} Hilft in der Eimerkette.</div>`;
    if (a.duty && a.duty.k === 'leave') return '<div class="status bad">Hat genug vom Hungern und verlässt die Alm.</div>';
    if (a.duty && a.duty.k === 'wegbau') return `<div class="status">${UI.ic('ev_blockade')} Macht im Tal den Weg für den Händler frei.</div>`;
    if (Sim.events.canSend(a)) return sendBtn(S, a.id);
    return '';
  });
  UI.ext.cow.push((c, S) => {
    if (c.sick > 0) return `<div class="status bad">${UI.ic('ev_cattlePlague')} Viehseuche – gibt keine Milch und steckt Stallgenossen an.</div>${cowRow(c, S)}`;
    return c.hp < 1 ? '<div class="status bad">Verletzt – erholt sich mit der Zeit.</div>' : '';
  });
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-ev]'); if (!t || t.disabled) return;
    const [act, id] = t.dataset.ev.split(':'), ev = Sim.events; let ok = true;
    if (act === 'iso') ok = ev.isolate(+id);
    else if (act === 'treat') ok = ev.treatCow(+id);
    else if (act === 'cull') { ok = ev.cull(+id); if (ok) Sound.play('moo', 0.5); }
    else if (act === 'shore') ok = ev.shore(+id);
    else if (act === 'send') { ok = ev.dispatch(id ? +id : undefined); if (!ok) UI.toast('Gerade ist niemand frei, den du ins Tal schicken könntest (oder es fehlt das Material).', 'warn'); }
    Sound.play(ok ? 'click' : 'error'); UI.refresh(); panelHTML = '-';
  });

  // ------------------------------ Szenenobjekte ----------------------------
  let flames = [], floodMesh = null, floodU = null, floodLvl = 0, rocks = [], marks = [], snd = { cr: 0, al: 0, ru: 0, wa: 0 };
  function buildScene() {
    const scene = Gfx.scene;
    if (buildScene.geo) for (const k of ['cone', 'disc', 'rock', 'mark']) Gfx.share(buildScene.geo[k]);   // gemeinsame Formen des Vorrats bleiben
    for (const f of flames) Gfx.drop(f.g); for (const r of rocks) Gfx.drop(r); for (const m of marks) Gfx.drop(m); if (floodMesh) Gfx.drop(floodMesh);
    flames = []; rocks = []; marks = [];
    if (!buildScene.geo) {
      const c = Tex.mk(64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.8)'); gr.addColorStop(0.35, 'rgba(255,255,255,.3)'); gr.addColorStop(0.7, 'rgba(255,255,255,.08)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      buildScene.geo = {
        cone: new THREE.LatheGeometry([[0.02, 0], [0.42, 0.18], [0.56, 0.5], [0.44, 0.95], [0.22, 1.45], [0.02, 1.95]].map(p => new THREE.Vector2(p[0], p[1])), 7), disc: new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), glowTex: new THREE.CanvasTexture(c),
        rock: new THREE.IcosahedronGeometry(1, 0), mark: new THREE.OctahedronGeometry(0.28, 0),
        fireMat: [new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.36, 0.04), transparent: true, opacity: 0.8, depthWrite: false }), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.95, 0.12), transparent: true, opacity: 0.85, depthWrite: false })],
        rockMat: new THREE.MeshStandardMaterial({ color: 0x6f6a62, roughness: 0.95, flatShading: true }), markMat: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 1.5, 0.25) }),
      };
    }
    const G = buildScene.geo;
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group(), cones = [], off = [];
      for (let k = 0; k < 10; k++) { const m = new THREE.Mesh(G.cone, G.fireMat[k % 2]); m.renderOrder = 5 + k % 2; g.add(m); cones.push(m); const q = k >> 1; off.push([Math.sin(q * 2.4 + i) * 0.9, Math.cos(q * 1.7 + i * 2) * 0.9, (q * 0.37 + i * 0.13) % 1]); }
      const glow = new THREE.Mesh(G.disc, new THREE.MeshBasicMaterial({ map: G.glowTex, color: new THREE.Color(1.5, 0.5, 0.1), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); glow.renderOrder = 3; glow.position.y = 0.6; g.add(glow);
      g.visible = false; scene.add(g); flames.push({ g, cones, off, glow });
    }
    for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(G.rock, G.rockMat); m.castShadow = true; m.visible = false; m.scale.set(0.6 + (i * 0.37 % 1) * 0.9, 0.5 + (i * 0.61 % 1) * 0.6, 0.6 + (i * 0.83 % 1) * 0.8); m.userData = { lat: ((i * 0.618) % 1 - 0.5) * 9, lag: i * 0.028 }; scene.add(m); rocks.push(m); }
    for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(G.mark, G.markMat); m.visible = false; scene.add(m); marks.push(m); }
    // Hochwasser: braunes Band über dem Bach, in der Mitte am höchsten (wie Sim.events.flooded)
    const pos = [], side = [], idx = []; let n = 0;
    for (let z = Math.max(-(Terrain.PLAY_R + 48), Terrain.streams[0].from === undefined ? -1e9 : Terrain.streams[0].from + 1); z <= Terrain.PLAY_R + 134; z += 3) {   // from: Quelle des Bachs (Gletschertor im Hochgebirge)
      const x = Terrain.streamX(z), y = Terrain.waterY(z);
      for (const s of [-1, 0, 1]) { pos.push(x, y, z); side.push(s); }
      if (n > 0) { const a = (n - 1) * 3; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
      n++;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1)); geo.setIndex(idx);
    const U = GfxCore.U; floodU = { uTime: U.uTime, uSunCol: U.uSunCol, uAmbCol: U.uAmbCol, uLvl: { value: 0 }, uReach: { value: E.flood.reach }, uH: { value: E.flood.height }, uSlope: { value: E.flood.slope } };
    floodMesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: floodU,
      vertexShader: `attribute float aSide; uniform float uLvl, uReach, uH, uSlope; varying vec2 vUv; varying float vEdge;
        void main(){ vec3 p = position; float w = 2.4 + uLvl*uReach; p.x += aSide*w; p.y += uLvl*uH - abs(aSide)*w*uSlope - 0.05; vUv = vec2(aSide*w, position.z); vEdge = abs(aSide);
          gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 vUv; varying float vEdge; uniform float uTime, uLvl; uniform vec3 uSunCol, uAmbCol; ${GLSL_NOISE}
        void main(){ float flow = vUv.y*0.35 - uTime*2.0;
          float n = fbm(vec2(vUv.x*0.55, flow*1.2)), n2 = fbm(vec2(vUv.x*1.5+3., flow*3.4));
          vec3 light = uAmbCol*0.55 + uSunCol*0.2;
          vec3 col = mix(vec3(0.085,0.05,0.02), vec3(0.25,0.165,0.075), n)*light;
          float streak = smoothstep(0.5, 0.75, fbm(vec2(vUv.x*2.6, flow*0.5)));
          col = mix(col, vec3(0.34,0.25,0.13)*light, streak*0.45);
          float foam = smoothstep(0.64, 0.86, n2)*(0.3 + 0.7*(1.-vEdge));
          col = mix(col, vec3(0.6,0.54,0.42)*light, foam*0.5);
          col += uSunCol*pow(n2, 8.)*0.25;
          gl_FragColor = vec4(col, 0.94*smoothstep(1.0, 0.8, vEdge)*smoothstep(0.0, 0.03, uLvl)); }`,
    }));
    floodMesh.frustumCulled = false; floodMesh.renderOrder = 3; floodMesh.visible = false; scene.add(floodMesh); floodLvl = 0;
  }

  // Beschädigte Gebäude: dunkler (verrußt nach einem Brand), unter halbem Zustand schief
  function look(b) {
    const o = Gfx.buildingObj(b.id); if (!o) return;
    const hp = Sim.hpOf(b), soot = b.soot && hp < 1, k = hp >= 1 ? 1 : lerp(0.42, 0.88, hp), key = Math.round(k * 40) + (soot ? 100 : 0);
    if (o.evKey !== key) {
      o.evKey = key;
      const kr = soot ? k * 0.72 : k, kg = soot ? k * 0.66 : k * 0.97, kb = soot ? k * 0.62 : k * 0.93;
      o.g.traverse(m => {
        if (!m.isMesh || !m.geometry.attributes.color || m.userData.evOwn) return;
        if (k >= 1 && !m.userData.c0) return; Bau.own(m);       // unbeschädigte Häuser teilen sich ihre Geometrie
        const a = m.geometry.attributes.color, c0 = m.userData.c0 || (m.userData.c0 = a.array.slice());
        for (let i = 0; i < c0.length; i += 3) { a.array[i] = c0[i] * kr; a.array[i + 1] = c0[i + 1] * kg; a.array[i + 2] = c0[i + 2] * kb; }
        a.needsUpdate = true;
      });
    }
    const tilt = hp < 0.5 && !BUILDINGS[b.type].open ? 1 : 0; o.g.rotation.z = tilt * 0.045; o.g.rotation.x = -tilt * 0.03;
    if (b.shore && !o.evShore) {    // Uferverbau: niedrige Holzwand an drei Seiten
      const s = BUILDINGS[b.type].size, w = s[0] + 1.6, d = s[1] + 1.6;
      o.evShore = Models.partMesh(m => {
        m.box('wood', w, 1.5, 0.22, 0, -0.8, -d / 2, { c: 0x6b4c30 }); for (const sx of [-1, 1]) m.box('wood', 0.22, 1.5, d, sx * w / 2, -0.8, 0, { c: 0x6b4c30 });
        for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 6) m.cyl('wood', 0.12, 0.14, 1.9, x, -0.9, -d / 2 - 0.16, { c: 0x4a3524, seg: 6 });
        for (const sx of [-1, 1]) for (let z = -d / 2; z <= d / 2 + 0.01; z += d / 4) m.cyl('wood', 0.12, 0.14, 1.9, sx * (w / 2 + 0.16), -0.9, z, { c: 0x4a3524, seg: 6 });
      });
      o.evShore.traverse(m => { m.userData.evOwn = true; }); o.g.add(o.evShore);
    }
  }
  Bus.on('building:damaged', look); Bus.on('building:repaired', look); Bus.on('building:shored', look);

  // Traglasten: Löscheimer und Bündel der Abwanderer
  const PROPS = {
    eimer: [b => { b.cyl('wood', 0.17, 0.13, 0.3, 0, 0, 0, { c: 0x8a6a45, seg: 9 }); b.cyl('metal', 0.175, 0.175, 0.04, 0, 0.22, 0, { c: 0x3a3a3c, seg: 9 }); b.cyl('plain', 0.15, 0.15, 0.02, 0, 0.27, 0, { c: 0x4f8fb0, seg: 9 }); }, 0, 0.84, 0.38],
    werkzeug: [b => { b.cyl('wood', 0.022, 0.022, 1.25, 0, 0, 0, { rx: 1.0, c: 0x7d6044, seg: 5 }); b.box('metal', 0.2, 0.26, 0.03, 0, 0.42, -0.58, { rx: 1.0, c: 0x8a8d92 }); }, 0.24, 1.42, 0],
    buendel: [b => { b.cyl('wood', 0.02, 0.02, 1.1, 0, 0, 0, { rx: 1.1, c: 0x6b4c30, seg: 5 }); b.ball('plain', 0.2, 0, 0.3, -0.5, { c: 0xb8554a, detail: 1, sy: 0.85 }); }, 0.24, 1.42, 0],
  };
  function carryProp(h, want) {
    h.evWant = want;
    for (const n in PROPS) {
      if (n === want && !h.props[n]) { const p = PROPS[n], g = Models.partMesh(p[0]); g.position.set(p[1], p[2], p[3]); h.body.add(g); h.props[n] = g; }
      if (h.props[n]) h.props[n].visible = n === want;
    }
  }
  // Staubwolke der Mure (braun) bzw. Schneewolke der Lawine (weiß)
  function slideCloud(x, z, n, sp, winter) {
    const y = Terrain.h(x, z);
    for (let i = 0; i < n; i++) Gfx.emit(x + rnd(sp), y + 0.6 + Math.random() * 1.6, z + rnd(sp), { life: 2 + Math.random() * 1.8, vx: rnd(2.6), vy: 0.8 + Math.random() * 2.2, vz: rnd(2.6), s0: 1.5, s1: 5 + Math.random() * 3.5, a: 1.5,
      r: winter ? 1.25 : 0.2, g: winter ? 1.3 : 0.15, b: winter ? 1.4 : 0.095, drag: 0.9 });
  }
  const pathAt = (path, u, out) => { const f = clamp(u, 0, 1) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)), t = f - i; out.x = lerp(path[i][0], path[i + 1][0], t); out.z = lerp(path[i][1], path[i + 1][1], t); return out; };
  const pt = { x: 0, z: 0 }, pt2 = { x: 0, z: 0 };

  Gfx.hooks.reset.push(S => {
    buildScene(); wrapInfo(); ensurePanel(); panelHTML = '-'; updatePanel(S);
    for (const b of S.buildings) if (Sim.hpOf(b) < 1 || b.shore) look(b);
    Tutorial.CHECK.evOver = g => [Sim.stat('ev.' + g.ev) > 0 && !Sim.events.active(g.ev).length];
    Tutorial.CHECK.fireOut = g => { const n = g.n || 1, v = Math.min(n, Sim.stat('ev.fire.out')); return [v >= n && !Sim.events.burning().length, n > 1 ? `${v} / ${n}` : '']; };
    Tutorial.CHECK.healthy = () => [!Sim.events.sick().length && !Sim.events.sickCows().length];
    Tutorial.ACT.event = a => Sim.events.trigger(a.ev, a);
    Tutorial.CHECK.traderFree = () => [!Sim.events.blockade()];
  });

  Gfx.hooks.update.push((S, dt, night) => {
    if (!S.ev || !flames.length) return;
    const t = GfxCore.U.uTime.value, quiet = S.mode === 'menu';
    // ---- Feuer und Schadensrauch ----
    let fi = 0, fx = 0, fz = 0, fmax = 0;
    for (const b of S.buildings) {
      if (b.fire > 0) {
        const o = Gfx.buildingObj(b.id); if (!o) continue;
        const s = BUILDINGS[b.type].size, w = b.rot & 1 ? s[1] : s[0], d = b.rot & 1 ? s[0] : s[1], h = BUILDINGS[b.type].h, f = flames[fi];
        if (b.fire > fmax) { fmax = b.fire; fx = b.x; fz = b.z; }
        if (f) {
          fi++; f.g.visible = true; f.g.position.set(b.x, o.y0, b.z);
          for (let k = 0; k < 10; k++) {     // je eine rote Außen- und eine gelbe Innenflamme
            const c = f.cones[k], q = f.off[k], in1 = k & 1, ph = (k >> 1) * 1.7 + b.id, fl = 0.78 + 0.22 * Math.sin(t * 9 + ph) + 0.14 * Math.sin(t * 21.3 + ph * 2), sc = (0.7 + 1.25 * b.fire) * fl * (in1 ? 0.55 : 1);
            c.visible = (k >> 1) < 1.2 + b.fire * 4.5; c.position.set(q[0] * w * 0.36 + Math.sin(t * 5 + ph) * 0.12, h * (0.42 + 0.4 * q[2]) + (in1 ? 0.1 : 0), q[1] * d * 0.36); c.scale.set(sc, sc * (1.05 + 0.25 * Math.sin(t * 15 + ph)), sc); c.rotation.y = t * 1.5 + ph; c.rotation.z = Math.sin(t * 6.5 + ph) * 0.14;
          }
          f.glow.scale.setScalar(6 + 9 * b.fire); f.glow.material.opacity = (0.1 + 0.34 * night) * Math.min(1, b.fire * 1.5) * (0.85 + 0.15 * Math.sin(t * 13 + b.id));
        }
        if (Math.random() < dt * (6 + 24 * b.fire)) Gfx.emit(b.x + rnd(w * 0.8), o.y0 + h * (0.5 + Math.random() * 0.4), b.z + rnd(d * 0.8), { life: 0.55 + Math.random() * 0.5, vx: rnd(0.8), vy: 2.4 + Math.random() * 2.2, vz: rnd(0.8), s0: 0.5 + 0.9 * b.fire, s1: 0.12, a: 0.9, r: 2.6 + night * 5, g: 0.85 + night * 1.6, b: 0.1, wind: 0.5 });
        if (Math.random() < dt * (7 + 16 * b.fire)) Gfx.emit(b.x + rnd(w * 0.6), o.y0 + h * 0.95, b.z + rnd(d * 0.6), { life: 5 + Math.random() * 3, vx: rnd(0.4), vy: 1.9 + Math.random(), vz: rnd(0.4), s0: 1.3, s1: 5.5 + Math.random() * 4, a: 1.2, r: 0.035, g: 0.032, b: 0.03, wind: 1 });
      } else if (b.hp < 0.5 && b.prog >= 1 && !BUILDINGS[b.type].open && Math.random() < dt * 1.4) {
        const o = Gfx.buildingObj(b.id); if (o) Gfx.emit(b.x + rnd(2), o.y0 + BUILDINGS[b.type].h * 0.8, b.z + rnd(2), { life: 4 + Math.random() * 2, vx: rnd(0.2), vy: 0.8 + Math.random() * 0.4, vz: rnd(0.2), s0: 0.5, s1: 2.6, a: 0.4, r: 0.12, g: 0.115, b: 0.11, wind: 1 });
      }
    }
    for (let i = fi; i < flames.length; i++) if (flames[i].g.visible) flames[i].g.visible = false;
    if (fmax > 0 && !quiet) {
      snd.cr -= dt; if (snd.cr <= 0) { snd.cr = 0.14 + Math.random() * 0.3; Sound.playAt('ev_crackle', fx, fz, 130, 0); }
      snd.al -= dt; if (snd.al <= 0) { snd.al = 8; Sound.play('ev_alarm', 0.75); }
    } else snd.al = 0;
    // ---- Traglasten und Krankheitszeichen ----
    let mi = 0;
    for (const a of S.agents) {
      const h = Gfx.agentObj(a.id); if (!h) continue;
      const want = PROPS[a.carry] ? a.carry : null; if (h.evWant !== want) carryProp(h, want);
      if (a.sick > 0 && !a.asleep && mi < marks.length) { const m = marks[mi++]; m.visible = true; m.position.set(a.x, Terrain.h(a.x, a.z) + 2.75 + Math.sin(t * 3 + a.id) * 0.12, a.z); m.rotation.y = t * 2; }
    }
    for (const c of S.cows) if (c.sick > 0 && c.state !== 'inStall' && mi < marks.length) { const m = marks[mi++]; m.visible = true; m.position.set(c.x, Terrain.h(c.x, c.z) + 2.5 + Math.sin(t * 3 + c.id) * 0.12, c.z); m.rotation.y = t * 2; }
    for (let i = mi; i < marks.length; i++) if (marks[i].visible) marks[i].visible = false;
    // ---- Hochwasser ----
    let fe = null, ae = null; for (const e of S.ev.list) { if (e.k === 'flood') fe = e; else if (e.k === 'avalanche' || e.k === 'rockfall') ae = e; }
    const target = fe ? (fe.phase === 'warn' ? 0.15 * clamp(1 - fe.t / E.flood.warn, 0, 1) + 0.02 : Math.max(fe.lvl, 0.02)) : 0;
    floodLvl = lerp(floodLvl, target, Math.min(1, dt * 1.6)); floodMesh.visible = floodLvl > 0.004; floodU.uLvl.value = floodLvl;
    if (fe && !quiet) { snd.wa -= dt; if (snd.wa <= 0) { snd.wa = 1.1; Sound.playAt('ev_water', Terrain.streamX(Gfx.Cam.z), Gfx.Cam.z, 150, 0); } }
    // ---- Lawine / Mure ----
    if (ae) {
      const path = ae.path, small = ae.k === 'rockfall', A = E[ae.k], cloud = (x, z, n, sp) => slideCloud(x, z, n, sp, !!ae.snow);
      if (ae.phase === 'warn') {
        if (Math.random() < dt * 2.5) cloud(path[0][0] + rnd(6), path[0][1] + rnd(6), 2, 2);
        snd.ru -= dt; if (snd.ru <= 0 && !quiet) { snd.ru = 4 + Math.random() * 3; Sound.playAt('ev_rumble', path[0][0], path[0][1], 260, 0); }
      } else {
        pathAt(path, ae.p, pt);
        if (!ae.done) { const n = Math.ceil(dt * (small ? 30 : 110)); for (let i = 0; i < n; i++) { pathAt(path, ae.p - Math.random() * 0.2, pt2); cloud(pt2.x + rnd(8), pt2.z + rnd(8), 1, 3); } }
        else if (Math.random() < dt * 14 * Math.max(0, 1 - (ae.age - ae.len / A.speed) / A.settle)) cloud(pt.x + rnd(small ? 5 : 12), pt.z + rnd(small ? 5 : 12), 1, 4);
        const n = small ? 4 : Math.round(rocks.length * clamp(0.3 + (ae.dmgK === undefined ? 1 : ae.dmgK), 0.3, 1)), lk = small ? 0.35 : 1;
        for (let i = 0; i < rocks.length; i++) {
          const r = rocks[i], u = clamp(ae.p - r.userData.lag, 0, 1 - r.userData.lag * 0.6); r.visible = i < n && u > 0; if (!r.visible) continue;
          pathAt(path, u, pt2); pathAt(path, Math.min(1, u + 0.02), pt);
          const dx = pt.x - pt2.x, dz = pt.z - pt2.z, dl = Math.hypot(dx, dz) || 1, x = pt2.x - dz / dl * r.userData.lat * lk * (0.3 + u), z = pt2.z + dx / dl * r.userData.lat * lk * (0.3 + u), roll = ae.done ? 0 : 1;
          r.position.set(x, Terrain.h(x, z) + r.scale.y * 0.5 + roll * Math.abs(Math.sin(t * 7 + i * 1.3)) * 1.3, z); if (roll) { r.rotation.x += dt * 7; r.rotation.z += dt * 4; }
        }
      }
    } else if (rocks[0].visible || rocks.some(r => r.visible)) for (const r of rocks) r.visible = false;
    // ---- Warnfenster ----
    uiT -= Gfx.uiDt; if (uiT <= 0) { uiT = 0.25; updatePanel(S); }
  });

  // Einmalige Effekte und Klänge
  const live = () => Sim.S && Sim.S.mode !== 'menu';
  Bus.on('event:warn', e => { if (!live()) return; panelHTML = '-'; if (e.k === 'avalanche' || e.k === 'rockfall') Sound.play('ev_rumble', 0.9); else if (e.k === 'bridge') Sound.play('ev_water', 0.7); else if (e.k === 'plague') Sound.play('ev_cough', 0.8); else if (e.k === 'cattlePlague') Sound.play('moo', 0.5); else if (e.k === 'flood') Sound.play('ev_water', 0.9); });
  Bus.on('event:start', e => { if (!live()) return; panelHTML = '-'; if (e.k === 'avalanche') Sound.playAt('ev_roar', e.x, e.z, 320, 0); else if (e.k === 'flood') Sound.play('ev_water', 1); else if (e.k === 'fire') Sound.play('ev_alarm', 1); });
  Bus.on('event:end', () => { panelHTML = '-'; });
  Bus.on('fire:start', b => { if (live()) Sound.playAt('ev_crackle', b.x, b.z, 200, 0); });
  Bus.on('fire:douse', b => {
    const o = Gfx.buildingObj(b.id), y = (o ? o.y0 : Terrain.h(b.x, b.z)) + BUILDINGS[b.type].h * 0.6;
    for (let i = 0; i < 9; i++) Gfx.emit(b.x + rnd(3), y + rnd(1), b.z + rnd(3), { life: 1.3 + Math.random(), vx: rnd(1.4), vy: 1.6 + Math.random() * 1.6, vz: rnd(1.4), s0: 0.6, s1: 3.2, a: 0.5, r: 1.1, g: 1.12, b: 1.15, wind: 0.6, drag: 0.8 });
    Sound.playAt('ev_hiss', b.x, b.z, 110, 0);
  });
  Bus.on('fire:out', (b, how) => { if (how === 'crew' && live()) Sound.play('goal'); if (how !== 'destroyed') look(b); });
  Bus.on('rockfall:hit', (e, hit) => { slideCloud(e.x, e.z, 14, 6, false); Sound.playAt('ev_crash', e.x, e.z, 220, 0); });
  Bus.on('bridge:hit', (b, dmg, gone) => { for (let i = 0; i < 5; i++) Gfx.dust(b.x + rnd(10), Terrain.h(b.x, b.z) + 1.5, b.z + rnd(4), 6, 4); if (live()) Sound.playAt(gone ? 'ev_crash' : 'treefall', b.x, b.z, 260, 0); });
  Bus.on('dispatch:back', () => { if (live()) Sound.play('goal'); });
  Bus.on('avalanche:hit', (e, dmg) => { slideCloud(e.x, e.z, 36, 13, !!e.snow); if (dmg > 0) Sound.playAt('ev_crash', e.x, e.z, 260, 0); });
  Bus.on('agent:sick', a => { if (live()) Sound.playAt('ev_cough', a.x, a.z, 120, 0); });
  Bus.on('agent:died', () => { if (live()) Sound.play('chapel'); });
  Bus.on('cow:sick', c => { if (live()) Sound.playAt('moo', c.x, c.z, 140); });
})();
