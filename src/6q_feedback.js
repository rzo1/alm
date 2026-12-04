// ---------------------------------------------------------------------------
// RÜCKMELDUNG: kleiner Dialog „Fehler melden / Rückmeldung geben". Er schickt nichts von selbst ab – er öffnet ein
// vorausgefülltes Issue auf GitHub in einem neuen Fenster (dort sieht man alles, bevor man es abschickt) oder kopiert
// den Text in die Zwischenablage. Erreichbar im Hauptmenü, im Pausenmenü und nach einem abgefangenen Programmfehler.
// ---------------------------------------------------------------------------
const Feedback = (() => {
  const REPO = 'https://github.com/rzo1/alm';
  const version = () => (typeof VERSION !== 'undefined' ? VERSION : 'lokal');
  // Technische Angaben zum Nachstellen – keine Namen, nichts Persönliches außer Browserkennung und Bildschirmgröße
  function context() {
    const S = Sim.S, L = [];
    L.push(`Version: ${version()}`);
    L.push(`Browser: ${navigator.userAgent}`);
    L.push(`Bildschirm: ${innerWidth}×${innerHeight}${IS_TOUCH ? ', Touch' : ''}, Pixelverhältnis ${(window.devicePixelRatio || 1).toFixed(2)}`);
    if (S && Game.state !== 'menu') {
      L.push(`Spiel: ${S.mode === 'endless' ? 'Endlosspiel' : 'Mission „' + ((MISSIONS[S.mission] || {}).title || S.mission) + '“'}${S.tut && S.mode === 'tutorial' ? ', Schritt ' + (S.tut.step + 1) : ''}`);
      L.push(`Stand: Tag ${S.day}, ${S.clock.toFixed(1)} Uhr, ${SEASONS[S.season].name}, Wetter ${S.weather.type}; Karte ${S.map ? S.map.size + (S.map.land && S.map.land !== 'alm' ? '/' + S.map.land : '') : 'klein'}; Schwierigkeit ${S.diff || '–'}`);
      L.push(`Alm: ${S.agents.length} Bewohner, ${S.cows.length} Kühe, ${S.buildings.length} Gebäude, ${Math.floor(S.res.taler)} Taler`);
    } else L.push('Ort: Hauptmenü');
    if (Guard.total) L.push(`Abgefangene Programmfehler in dieser Sitzung: ${Guard.total}`);
    return L.join('\n');
  }
  const KINDS = { fehler: ['Fehler', 'Was ist passiert, und was hättest du erwartet? Wenn möglich: Wie lässt es sich wiederholen?'], idee: ['Idee', 'Was fehlt dir, oder was sollte anders sein?'], balance: ['Balance', 'Was ist zu leicht, zu schwer, zu langsam, zu schnell?'] };
  function text(st) { return (st.body.trim() || '(keine Beschreibung)') + (st.ctx ? '\n\n---\n' + context() : ''); }
  function url(st) {
    const title = `[${KINDS[st.kind][0]}] ${st.title.trim() || 'Rückmeldung'}`;
    // Adressen dürfen nicht beliebig lang werden – Beschreibung notfalls kürzen
    return `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(text(st).slice(0, 5500))}`;
  }
  function open(pre, back) {
    const st = Object.assign({ kind: 'fehler', title: '', body: '', ctx: true }, pre);
    const html = () => `<button class="close">✕</button><h2>Rückmeldung</h2>
      <div class="row"><span>Art</span><div class="seg">${Object.keys(KINDS).map(k => `<button class="${st.kind === k ? 'on' : ''}" data-fk="${k}">${KINDS[k][0]}</button>`).join('')}</div></div>
      <input class="fb-in" id="fb-title" maxlength="90" placeholder="Kurzer Titel" value="${esc(st.title)}">
      <textarea class="fb-in" id="fb-body" rows="6" maxlength="4000" placeholder="${esc(KINDS[st.kind][1])}">${esc(st.body)}</textarea>
      <label class="fb-chk"><input type="checkbox" id="fb-ctx" ${st.ctx ? 'checked' : ''}> Technische Angaben anhängen (Version, Browser, Spielstand in Stichworten)</label>
      ${st.ctx ? Seiten.klapp('rueckmeldung-angaben', 'Was mitgeschickt wird', `<pre class="fb-ctx">${esc(context())}</pre>`) : ''}
      <button class="btn gold wide" data-fx="github">Auf GitHub melden</button>
      <button class="btn wide" data-fx="copy">Text kopieren</button>
      <div class="hint">„Auf GitHub melden“ öffnet ein vorausgefülltes Formular in einem neuen Fenster – abgeschickt wird erst dort, mit einem GitHub-Konto. Ohne Konto: Text kopieren und auf anderem Weg schicken.</div>`;
    UI.openModal('feedback', html());
    const box = document.querySelector('#modal-box');
    const read = () => { const t = box.querySelector('#fb-title'), b = box.querySelector('#fb-body'), c = box.querySelector('#fb-ctx'); if (t) st.title = t.value; if (b) st.body = b.value; if (c) st.ctx = c.checked; };
    // Tippen im Formular darf keine Spieltasten auslösen (W A S D, Leertaste, L …)
    box.onkeydown = box.onkeyup = e => { if (e.key !== 'Escape') e.stopPropagation(); };
    box.onchange = e => { if (e.target.id === 'fb-ctx') { read(); box.innerHTML = html(); } };
    box.onclick = e => {
      const k = e.target.closest('[data-fk]'), x = e.target.closest('[data-fx]');
      if (e.target.closest('.close')) { UI.closeModal(); if (back) back(); return; }
      if (k) { read(); st.kind = k.dataset.fk; box.innerHTML = html(); return; }
      if (!x) return;
      read();
      if (x.dataset.fx === 'github') { window.open(url(st), '_blank', 'noopener'); UI.toast('GitHub öffnet sich in einem neuen Fenster.'); }
      else {
        const t = `[${KINDS[st.kind][0]}] ${st.title}\n\n${text(st)}`;
        const done = ok => UI.toast(ok ? 'Text in die Zwischenablage kopiert.' : 'Kopieren nicht möglich – bitte den Text von Hand markieren.', ok ? 'good' : 'warn');
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => done(true), () => done(false)); else done(false);
      }
    };
  }
  Bus.on('ui:menu', m => { if (m === 'feedback') open(); });
  return { open, context, url, REPO };
})();
