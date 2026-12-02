// ---------------------------------------------------------------------------
// ENTWICKLERMENÜ: nur mit dem Adress-Parameter ?dev. Schaltet alle Kampagnen frei, startet jede Mission, springt zu
// jedem Schritt, löst Sieg und Niederlage aus und zeigt die verschiedenen Enden – niemand muss zum Testen alles von vorn spielen.
//   index.html?dev                                 Knopf „DEV“ unten links (Taste F9), alle Missionen im Menü frei
//   index.html?dev&mission=zoellner&schritt=3      Mission starten und zum Schritt springen (Nummer ab 1 oder Kennung des Schritts)
//   index.html?dev&mission=zoellner&weg=gewalt     Variante vorwählen (siehe VARIANTEN)
//   index.html?dev&ende=talschaft                  ein Ende direkt zeigen (Kennungen siehe VARIANTEN.wasbleibt / .ueberberge)
// Springen überspringt, was frühere Schritte angerichtet hätten: Der Stand der Alm passt dann nicht unbedingt zur Geschichte.
// ---------------------------------------------------------------------------
const Dev = (() => {
  const Q = new URLSearchParams(location.search);
  if (!Q.has('dev')) return { on: false };
  // Varianten einer Mission: Merker in S.flags, den die Missionsdatei für Texte, Folgen und Schluss liest
  const VARIANTEN = {
    doppelspiel: { flag: 'k4weg', name: 'Weg', werte: { list: 'List', geld: 'Schweigegeld', verrat: 'Verrat' } },
    bande: { flag: 'k4weg', name: 'Weg', werte: { list: 'Schleichen', gewalt: 'Durchbrechen' } },
    zoellner: { flag: 'k4weg', name: 'Weg', werte: { list: 'Bloßstellen', geld: 'Bestechen', gewalt: 'Posten ausheben' } },
    ueberberge: { flag: 'k4ende', name: 'Ende', ende: true, werte: { rein: 'Reingewaschen', bande: 'Die Grenze gehört der Bande', fort: 'Über alle Berge' } },
    wasbleibt: { flag: 'k5ende', name: 'Ende', ende: true, werte: {} },   // wird unten aus den Enden des Krisen-Moduls gefüllt
  };
  try { for (const e of BALANCE.krise.enden) VARIANTEN.wasbleibt.werte[e.id] = e.titel; } catch (e) { /* Krisen-Modul fehlt */ }
  let open = false, sel = { mission: '', variante: '' }, box, btn;
  const inGame = () => Game.state === 'game' || Game.state === 'cine';
  const cur = () => (inGame() && Sim.S && Sim.S.mode === 'tutorial' ? Sim.S.mission : '');
  const say = t => UI.toast('DEV: ' + t);
  // wartet, bis die Mission geladen ist (der Start blendet über), dann fn
  function started(id, fn) { let n = 0; const iv = setInterval(() => { if (Game.state === 'game' && Sim.S && Sim.S.mission === id && Tutorial.active) { clearInterval(iv); fn(); } else if (++n > 200) clearInterval(iv); }, 50); }
  function setVar(id, wert) { const v = VARIANTEN[id]; if (v && wert && v.werte[wert] !== undefined) Sim.S.flags[v.flag] = wert; }
  function stepIndex(id, s) { const M = MISSIONS[id]; if (!M || s === null || s === undefined || s === '') return -1; const i = M.steps.findIndex(x => x.id === s); return i >= 0 ? i : /^\d+$/.test(s) ? +s - 1 : -1; }
  // Mission starten, Variante setzen, zu Schritt springen; schritt = Index, 'ende' = Sieg-Bildschirm
  function go(id, schritt, wert) {
    if (!MISSIONS[id] || !MISSIONS[id].steps) return;
    const after = () => {
      setVar(id, wert);
      if (schritt === 'ende') { Game.dev.fast = true; Tutorial.jump(MISSIONS[id].steps.length); }
      else if (schritt > 0) Tutorial.jump(schritt);
      render();
    };
    if (cur() === id && Tutorial.active && schritt !== 0) after(); else { UI.closeModal(); Game.startMission(id); started(id, after); }
  }
  function forward(hours) {   // Spielzeit vorspulen (ohne Bild); die Missionssteuerung läuft dabei nicht mit
    const S = Sim.S, t0 = S.day * 24 + S.clock; let n = 0;
    while (S.day * 24 + S.clock - t0 < hours && n++ < 400000) Sim.update(1 / 30);
    say(`Tag ${S.day}, ${S.clock.toFixed(1)} Uhr`);
  }
  const ACTS = {
    unlock() { Game.dev.unlockAll(); say('alle Missionen als gemeistert vermerkt'); if (Game.state === 'menu') Game.startMenu(); },
    reset() { Game.dev.resetProgress(); say('Kampagnen-Fortschritt gelöscht (mit ?dev bleibt im Menü trotzdem alles wählbar)'); if (Game.state === 'menu') Game.startMenu(); },
    start() { if (sel.mission) go(sel.mission, 0, sel.variante); },
    ende() { if (sel.mission) go(sel.mission, 'ende', sel.variante); },
    setvar() { const id = cur(); if (id && sel.variante) { setVar(id, sel.variante); say(`${VARIANTEN[id].name} = ${sel.variante}`); } },
    done() { if (Tutorial.finishStep()) say('Ziele des Schritts erfüllt'); },
    win() { const id = cur(); if (id) { Game.dev.fast = true; Tutorial.jump(MISSIONS[id].steps.length); } },
    lose() { Tutorial.lose(); },
    geld() { const r = Sim.S.res; r.taler += 500; r.bretter += 200; r.proviant += 200; say('+500 Taler, +200 Bretter, +200 Proviant'); },
    bauen() { Sim.unlockAll(); UI.setBuildList(Sim.S.unlocked); say('alle Gebäude baubar'); },
    h1() { forward(1); }, h6() { forward(6); }, d1() { forward(24); },
    fast() { Game.dev.fast = !Game.dev.fast; render(); },
  };
  const opt = (v, t, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(t)}</option>`;
  function render() {
    if (!box) return; box.style.display = open ? '' : 'none'; if (!open) return;
    const id = cur(), M = id && MISSIONS[id], T = M && Sim.S.tut;
    if (!sel.mission || !MISSIONS[sel.mission]) sel.mission = id || 'sommer';
    const V = VARIANTEN[sel.mission], VC = id && VARIANTEN[id];
    if (V && V.werte[sel.variante] === undefined) sel.variante = ''; if (!V) sel.variante = '';
    const missions = CAMPAIGNS.map((c, k) => `<optgroup label="${'I II III IV V VI VII'.split(' ')[k] || k + 1} ${esc(c.title)}">${c.missions.filter(m => m.id && MISSIONS[m.id]).map(m => opt(m.id, m.title, m.id === sel.mission)).join('')}</optgroup>`).join('');
    box.innerHTML = `<div class="dev-h"><b>Entwicklermenü</b><button data-d="x">✕</button></div>
      <div class="dev-s"><i>Kampagnen</i><button data-d="unlock">Alle freischalten</button><button data-d="reset">Fortschritt löschen</button></div>
      <div class="dev-s"><i>Mission</i><select data-s="mission">${missions}</select>
        ${V ? `<select data-s="variante">${opt('', V.name + ': wie gespielt', !sel.variante)}${Object.keys(V.werte).map(w => opt(w, V.name + ': ' + V.werte[w], w === sel.variante)).join('')}</select>` : ''}
        <button data-d="start">Starten</button><button data-d="ende">${V && V.ende ? 'Dieses Ende zeigen' : 'Sieg-Bildschirm zeigen'}</button></div>
      ${M ? `<div class="dev-s"><i>Läuft: ${esc(M.title)}${T && M.steps[T.step] ? ` · Schritt ${T.step + 1}/${M.steps.length}` : ''}${VC && Sim.S.flags[VC.flag] ? ` · ${VC.name}: ${esc(Sim.S.flags[VC.flag])}` : ''}</i>
        <select data-s="step">${M.steps.map((s, i) => opt(i, `${i + 1} · ${s.title || s.id || 'Schritt'}`, T && i === T.step)).join('')}</select>
        <button data-d="done">Schritt erfüllen</button><button data-d="win">Sieg</button><button data-d="lose">Niederlage</button>
        ${VC && id === sel.mission && sel.variante ? `<button data-d="setvar">${VC.name} jetzt setzen</button>` : ''}</div>` : ''}
      ${inGame() ? `<div class="dev-s"><i>Alm</i><button data-d="geld">+ Vorräte</button><button data-d="bauen">Alles baubar</button><button data-d="h1">+1 Std.</button><button data-d="h6">+6 Std.</button><button data-d="d1">+1 Tag</button></div>` : ''}
      <div class="dev-s"><label><input type="checkbox" data-d="fast" ${Game.dev.fast ? 'checked' : ''}> Sieg ohne Kamerafahrt</label></div>
      <div class="dev-n">Springen überspringt, was frühere Schritte angerichtet hätten. Adresse: <code>?dev&amp;mission=zoellner&amp;schritt=3&amp;weg=gewalt</code> · <code>?dev&amp;ende=talschaft</code></div>`;
  }
  function toggle(v) { open = v === undefined ? !open : v; render(); }
  function init() {
    btn = document.createElement('button'); btn.id = 'dev-btn'; btn.textContent = 'DEV'; btn.title = 'Entwicklermenü (F9)'; document.body.appendChild(btn);
    box = document.createElement('div'); box.id = 'dev-box'; document.body.appendChild(box);
    btn.onclick = () => toggle();
    box.onclick = e => { const b = e.target.closest('button[data-d]'); if (!b) return; const d = b.dataset.d; if (d === 'x') return toggle(false); if (ACTS[d]) { ACTS[d](); render(); } };
    box.onchange = e => {
      const t = e.target, s = t.dataset.s;
      if (t.dataset.d === 'fast') return ACTS.fast();
      if (s === 'mission') { sel.mission = t.value; sel.variante = ''; render(); }
      else if (s === 'variante') { sel.variante = t.value; render(); }
      else if (s === 'step') { Tutorial.jump(+t.value); render(); }
    };
    for (const ev of ['keydown', 'keyup', 'pointerdown', 'mousedown', 'wheel', 'touchstart', 'contextmenu']) box.addEventListener(ev, e => e.stopPropagation());
    window.addEventListener('keydown', e => { if (e.key === 'F9') { e.preventDefault(); toggle(); } });
    setInterval(() => { if (open && !box.contains(document.activeElement)) render(); }, 1000);   // Schrittanzeige nachführen
    // Direkteinstieg über die Adresse, sobald das Hauptmenü steht
    const ende = Q.get('ende'), mission = Q.get('mission') || (ende ? Object.keys(VARIANTEN).find(id => VARIANTEN[id].ende && VARIANTEN[id].werte[ende] !== undefined) : '');
    const iv = setInterval(() => {
      if (Game.state !== 'menu') return; clearInterval(iv);
      if (mission && MISSIONS[mission]) { sel.mission = mission; sel.variante = ende || Q.get('weg') || ''; go(mission, ende ? 'ende' : Math.max(0, stepIndex(mission, Q.get('schritt'))), sel.variante); }
      else toggle(true);
    }, 100);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);
  return { on: true, go, toggle, VARIANTEN };
})();
