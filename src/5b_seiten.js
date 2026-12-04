// ---------------------------------------------------------------------------
// SEITEN: Bausteine gegen überladene Fenster – Reiter, Blättern, Klappabschnitte, Scroll-Hinweis.
// Die Module liefern weiter HTML-Stücke; die Bausteine sind reines Markup, das hier nachträglich „belebt“ wird
// (ein MutationObserver auf #ui, dazu Seiten.apply(wurzel) für sofort). Der Zustand (gewählter Reiter, Seite, auf/zu)
// hängt am Schlüssel und überlebt jedes Neuzeichnen des Fensters.
//
//   Seiten.reiter(schluessel, [{ id, titel, html, n? }])   Reiter; leere Seiten entfallen, bleibt nur eine, gibt es keine Leiste
//   Seiten.liste(schluessel, [html, …], je)                lange gleichartige Liste mit „‹ Seite 1 / 3 ›“; je = Zahl oder
//                                                          [groß, mittel, klein, flach] Einträge je Seite (siehe Seiten.format());
//                                                          fehlt „flach“, gilt die Hälfte von „klein“; ein einzelner Eintrag
//                                                          zu viel bekommt keine eigene Seite (er bleibt auf der ersten)
//   Seiten.klapp(schluessel, titel, html, offen?)          einklappbarer Abschnitt (<details>), merkt sich auf/zu
//   Seiten.seite(id, html, titel?)                         Beitrag zum Infofenster einer Seite zuordnen (UI.seite) – erst wenn das
//                                                          Fenster zu lang wird, macht UI daraus Reiter; Namen in Seiten.TITEL
//   Seiten.apply(wurzel?)      Markup sofort beleben (sonst beim nächsten Mikrotask)
//   Seiten.zeige(element)      blättert/klappt so, dass das Element sichtbar wird (Missions-Hervorhebung); true = etwas geändert
//   Seiten.griff(element)      der Reiter/Blätterknopf/Klappkopf, hinter dem das Element gerade verborgen ist
//   Seiten.zu(element)         true, wenn das Element in einem zugeklappten Abschnitt steckt
//   Seiten.setze(art, schluessel, wert)   Zustand von außen: art 'r' Reiter-Id, 'p' Seitenzahl ab 0, 'k' auf/zu
//   Seiten.je(je)              Einträge je Seite im gerade geltenden Format
//   Seiten.format()            0 groß · 1 mittel (Notebook, iPad quer) · 2 klein (Handy hoch) · 3 flach (Handy quer)
// Bedienung: Klick/Tipp; Bild auf/ab blättert (im Dialog auch ←/→, dort wechseln ←/→ sonst die Reiter); Wischen auf Touch.
// Eigene Scrollbereiche eines Moduls bekommen mit dem Attribut data-scroll den „es geht weiter“-Verlauf am unteren Rand.
// ---------------------------------------------------------------------------
const Seiten = (() => {
  const state = new Map(), hoehe = new Map();
  let obs = null;
  const TITEL = { betrieb: 'Betrieb', leute: 'Personal', vieh: 'Vieh', karte: 'Karte', fest: 'Fest', lager: 'Lager', wehr: 'Wehr', alm: 'Alm', jahr: 'Jahr', lage: 'Lage', ausbau: 'Ausbau', einbauten: 'Einbauten' };   // Seiten des Infofensters in Anzeigereihenfolge
  const SCROLLER = '#info .ibody, #info .rt-page, .pop, #modal-box, .alm-body, .sw-body, #objectives, #dock-left > .panel, #menu, #dev-box, [data-scroll]';
  const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const format = () => innerHeight <= 560 ? 3 : innerWidth <= 600 ? 2 : innerHeight <= 780 ? 1 : 0;
  const klick = () => { try { Sound.play('click'); } catch (e) { /* ohne Ton */ } };

  // ------------------------------- Markup ----------------------------------
  function reiter(key, pages, cls) {
    const live = pages.filter(p => p && p.html);
    if (live.length < 2) return live.length ? live[0].html : '';
    return `<div class="rt${cls ? ' ' + cls : ''}" data-reiter="${attr(key)}">${live.map(p => `<section class="rt-page" data-rt="${attr(p.id)}" data-titel="${attr(p.titel)}"${p.n !== undefined ? ` data-n="${attr(p.n)}"` : ''}>${p.html}</section>`).join('')}</div>`;
  }
  const liste = (key, rows, je, cls) => `<div class="pg${cls ? ' ' + cls : ''}" data-seiten="${attr(key)}" data-je="${[].concat(je || 8).join(',')}">${rows.join('')}</div>`;
  const klapp = (key, titel, html, offen) => html ? `<details class="klapp" data-klapp="${attr(key)}"${offen ? ' data-offen' : ''}><summary>${titel}</summary>${html}</details>` : '';
  const seite = (id, html, titel) => html ? `<section class="iseite" data-seite="${attr(id)}"${titel ? ` data-titel="${attr(titel)}"` : ''}>${html}</section>` : '';

  // ------------------------------- Reiter ----------------------------------
  const pagesOf = e => [...e.children].filter(c => c.hasAttribute('data-rt') && c.tagName !== 'BUTTON' && !c.classList.contains('rt-bar'));
  function setupTabs(e) {
    e._rt = 1;
    const secs = pagesOf(e), live = secs.filter(s => s.childElementCount || s.textContent.trim());
    for (const s of secs) s.classList.toggle('rt-off', !live.includes(s));
    if (live.length < 2) return;
    let cur = state.get('r:' + e.dataset.reiter); if (!live.some(s => s.dataset.rt === cur)) cur = live[0].dataset.rt;
    const bar = document.createElement('div'); bar.className = 'rt-bar';
    bar.innerHTML = live.map(s => `<button class="rt-tab" data-rt="${attr(s.dataset.rt)}">${s.dataset.titel || TITEL[s.dataset.rt] || s.dataset.rt}${s.dataset.n ? `<small>${attr(s.dataset.n)}</small>` : ''}</button>`).join('');
    e.insertBefore(bar, e.firstChild); balance(bar); showTab(e, cur);
  }
  function balance(bar) {
    bar.style.display = ''; bar.style.gridTemplateColumns = '';
    const h = bar.firstChild.offsetHeight, rows = h ? Math.round(bar.scrollHeight / (h + 2)) : 1;
    if (rows > 1) { bar.style.display = 'grid'; bar.style.gridTemplateColumns = `repeat(${Math.ceil(bar.children.length / rows)}, 1fr)`;
      if ([...bar.children].some(b => b.scrollWidth > b.clientWidth + 1)) { bar.style.display = ''; bar.style.gridTemplateColumns = ''; } }   // gleich breite Spalten nur, wenn keine Aufschrift abgeschnitten würde
  }
  function showTab(e, id) {
    const bar = e.querySelector(':scope > .rt-bar'); if (!bar) return false;
    if (![...bar.children].some(b => b.dataset.rt === id)) return false;
    state.set('r:' + e.dataset.reiter, id);
    for (const b of bar.children) b.classList.toggle('on', b.dataset.rt === id);
    for (const s of pagesOf(e)) s.classList.toggle('rt-off', s.dataset.rt !== id);
    for (const b of e.querySelectorAll('.rt-bar')) if (b !== bar && b.offsetParent) balance(b);   // Maße erst messbar, wenn sichtbar
    for (const p of e.querySelectorAll('[data-seiten]')) if (p._pg) layoutPager(p);
    hints(); return true;
  }
  function stepTab(e, dir) {
    const bar = e.querySelector(':scope > .rt-bar'); if (!bar) return false;
    const l = [...bar.children], i = l.findIndex(b => b.classList.contains('on')), n = Math.max(0, Math.min(l.length - 1, i + dir));
    return n !== i && showTab(e, l[n].dataset.rt);
  }

  // ------------------------------ Blättern ---------------------------------
  const itemsOf = e => [...e.children].filter(c => !c.classList.contains('pg-nav'));
  // Fehlt die Angabe für ein Format, gilt die letzte; im Querformat des Handys (wenig Höhe) ohne eigene Angabe die Hälfte davon
  const jeSeite = spec => { const je = [].concat(spec || 8).map(Number), f = format(), last = je[je.length - 1] || 8; return Math.max(1, je[f] || (f === 3 ? Math.max(2, Math.ceil(last / 2)) : last)); };
  // Fiele nur ein einziger Eintrag auf eine zweite Seite, bleibt er da: Die Blätterzeile bräuchte so viel Platz wie er selbst
  const perOf = e => { const per = jeSeite(String(e.dataset.je || '8').split(',')), n = itemsOf(e).length; return n === per + 1 ? n : per; };
  function layoutPager(e) {
    const key = 'p:' + e.dataset.seiten, items = itemsOf(e), per = perOf(e), pages = Math.ceil(items.length / per);
    let nav = e.querySelector(':scope > .pg-nav');
    if (pages < 2) { for (const i of items) i.classList.remove('pg-off'); if (nav) nav.remove(); e.style.minHeight = ''; return; }
    const cur = Math.max(0, Math.min(pages - 1, state.get(key) || 0)); state.set(key, cur);
    items.forEach((it, i) => it.classList.toggle('pg-off', Math.floor(i / per) !== cur));
    if (!nav) {
      nav = document.createElement('div'); nav.className = 'pg-nav';
      nav.innerHTML = `<button class="pg-b" data-pg="-1" title="Vorige Seite (Bild auf)">‹</button><span class="pg-pos"></span><button class="pg-b" data-pg="1" title="Nächste Seite (Bild ab)">›</button>`;
      e.appendChild(nav);
    }
    nav.querySelector('.pg-pos').textContent = `Seite ${cur + 1} / ${pages}`;
    nav.firstChild.disabled = cur === 0; nav.lastChild.disabled = cur === pages - 1;
    // Die letzte, kürzere Seite behält die Höhe einer vollen – die Knöpfe springen nicht unter dem Finger weg
    const hk = key + '|' + format(); e.style.minHeight = '';
    if (cur < pages - 1) { if (e.offsetHeight) hoehe.set(hk, e.offsetHeight); } else if (hoehe.get(hk)) e.style.minHeight = hoehe.get(hk) + 'px';
  }
  function step(e, dir) {
    const key = 'p:' + e.dataset.seiten, pages = Math.ceil(itemsOf(e).length / perOf(e)), cur = state.get(key) || 0, n = Math.max(0, Math.min(pages - 1, cur + dir));
    if (n === cur) return false;
    state.set(key, n); layoutPager(e); hints(); return true;
  }

  // --------------------------- Scroll-Hinweis ------------------------------
  // Wo ein Bereich scrollt und noch nicht am Ende ist, liegt unten ein weicher Verlauf (auf Touch gibt es keine Balken).
  function hint(e) {
    if (!e.isConnected) return;
    const more = e.clientHeight > 0 && e.scrollHeight - e.clientHeight - e.scrollTop > 6;
    let i = e._more && e._more.parentNode === e ? e._more : null;
    if (!more) { if (i) i.remove(); return; }
    if (!i) { i = e._more = document.createElement('i'); i.className = 'sc-more'; i.setAttribute('aria-hidden', 'true'); }
    if (e.lastChild !== i) e.appendChild(i);
  }
  // Seitlich wischbare Leisten (Bauleiste auf dem Handy): Geht es rechts weiter, läuft der Rand weich aus
  const QUER = '.bb-list, .bb-tabs', hintX = e => e.classList.toggle('sc-x', e.scrollWidth - e.clientWidth - e.scrollLeft > 6);
  function hints() { for (const e of document.querySelectorAll(SCROLLER)) hint(e); for (const e of document.querySelectorAll(QUER)) hintX(e); if (obs) obs.takeRecords(); }

  // ------------------------------ Beleben ----------------------------------
  function apply(root) { markup(root); hints(); }
  function markup(root) {
    root = root || document;
    for (const e of root.querySelectorAll('[data-reiter]')) if (!e._rt) setupTabs(e);
    for (const e of root.querySelectorAll('[data-seiten]')) if (!e._pg) { e._pg = 1; layoutPager(e); }
    for (const e of root.querySelectorAll('details[data-klapp]')) if (!e._kl) {
      e._kl = 1; const k = 'k:' + e.dataset.klapp;
      e.open = state.has(k) ? state.get(k) : e.hasAttribute('data-offen');
      e.addEventListener('toggle', () => { state.set(k, e.open); hints(); });
    }
  }
  function relayout() { for (const b of document.querySelectorAll('.rt-bar')) if (b.offsetParent) balance(b); for (const e of document.querySelectorAll('[data-seiten]')) if (e._pg) layoutPager(e); hints(); }

  // Verborgenes Ziel sichtbar machen (Reiter wechseln, zur Seite blättern, Abschnitt aufklappen)
  function zeige(el) {
    let changed = false;
    for (let p = el; p && p.parentElement; p = p.parentElement) {
      const par = p.parentElement;
      if (par._rt && p.classList.contains('rt-off') && showTab(par, p.dataset.rt)) changed = true;
      if (par._pg && p.classList.contains('pg-off')) { state.set('p:' + par.dataset.seiten, Math.floor(itemsOf(par).indexOf(p) / perOf(par))); layoutPager(par); changed = true; }
      if (par.tagName === 'DETAILS' && !par.open && p.tagName !== 'SUMMARY') { par.open = true; state.set('k:' + par.dataset.klapp, true); changed = true; }
    }
    if (changed) hints();
    return changed;
  }
  // Liegt das Element in einem zugeklappten Abschnitt? (Sein Kasten hat dort trotzdem Maße – offsetParent allein genügt nicht.)
  function zu(el) { for (let p = el; p && p.parentElement; p = p.parentElement) if (p.parentElement.tagName === 'DETAILS' && !p.parentElement.open && p.tagName !== 'SUMMARY') return true; return false; }
  function griff(el) {
    let g = null;
    for (let p = el; p && p.parentElement; p = p.parentElement) {
      const par = p.parentElement;
      if (par._rt && p.classList.contains('rt-off')) g = par.querySelector(`:scope > .rt-bar > [data-rt="${p.dataset.rt}"]`);
      else if (par._pg && p.classList.contains('pg-off')) g = par.querySelector(':scope > .pg-nav');
      else if (par.tagName === 'DETAILS' && !par.open && p.tagName !== 'SUMMARY') g = par.querySelector('summary');
    }
    return g;   // der äußerste Griff: Er ist als einziger sicher sichtbar
  }
  function setze(art, key, v) { state.set(art + ':' + key, v); for (const e of document.querySelectorAll('[data-reiter],[data-seiten]')) { if (art === 'r' && e._rt && e.dataset.reiter === key) showTab(e, v); if (art === 'p' && e._pg && e.dataset.seiten === key) layoutPager(e); } }

  // ------------------------------ Bedienung --------------------------------
  const vis = e => !!(e && e.offsetParent);
  function init() {
    const ui = document.getElementById('ui'); if (!ui || obs) return;
    document.addEventListener('click', e => {
      const t = e.target.closest && e.target.closest('.rt-tab, .pg-nav [data-pg]'); if (!t) return;
      e.stopPropagation(); if (t.disabled) return;
      klick();
      if (t.classList.contains('rt-tab')) showTab(t.parentElement.parentElement, t.dataset.rt); else step(t.parentElement.parentElement, +t.dataset.pg);
    }, true);
    window.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const k = e.key, dir = k === 'PageDown' || k === 'ArrowRight' ? 1 : k === 'PageUp' || k === 'ArrowLeft' ? -1 : 0; if (!dir) return;
      const modal = document.getElementById('modal-box'), arrow = k.startsWith('Arrow');
      const scope = vis(modal) ? modal : arrow ? null : [...document.querySelectorAll('#ui .pop:not(.hidden):not(#dialog)')].find(vis) || (vis(document.getElementById('info')) ? document.getElementById('info') : null);
      if (!scope) return;   // Pfeiltasten gehören im Spiel der Kamera – außerhalb von Dialogen blättert nur Bild auf/ab
      const pg = [...scope.querySelectorAll('[data-seiten]')].find(x => vis(x) && x.querySelector(':scope > .pg-nav')), rt = [...scope.querySelectorAll('[data-reiter]')].find(x => vis(x) && x.querySelector(':scope > .rt-bar'));
      const first = arrow ? rt || pg : pg || rt; if (!first) return;
      e.preventDefault(); e.stopPropagation();
      if (first === pg ? step(pg, dir) : stepTab(rt, dir)) klick();
    }, true);
    // Wischen: waagrecht über einer Liste blättert, über Reitern wechselt die Seite
    let t0 = null;
    document.addEventListener('touchstart', e => { const t = e.touches[0]; t0 = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, el: e.target, t: Date.now() } : null; }, { passive: true, capture: true });
    document.addEventListener('touchend', e => {
      const s = t0; t0 = null; if (!s || !s.el.closest) return;
      const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.8 || Date.now() - s.t > 800) return;
      if (s.el.closest('input, select, textarea')) return;
      for (let p = s.el; p && p !== document.body; p = p.parentElement) {
        if (p.scrollWidth > p.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(p).overflowX)) return;   // dort wird seitlich gescrollt
        if (p._pg && p.querySelector(':scope > .pg-nav')) { if (step(p, dx < 0 ? 1 : -1)) klick(); return; }
        if (p._rt && p.querySelector(':scope > .rt-bar')) { if (stepTab(p, dx < 0 ? 1 : -1)) klick(); return; }
      }
    }, { passive: true, capture: true });
    document.addEventListener('scroll', e => { const t = e.target; if (t && t.nodeType === 1 && t.matches(SCROLLER)) { hint(t); if (obs) obs.takeRecords(); } else if (t && t.nodeType === 1 && t.matches(QUER)) hintX(t); }, true);
    let rz = 0; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(relayout, 120); });
    // Jede Änderung an der Oberfläche belebt neues Markup, bevor das Bild gezeichnet wird. Ausgenommen: was sich ständig ändert.
    const QUIET = '#topbar, #floaters, #toasts, #arrow, #placebar';
    let ht = 0;
    obs = new MutationObserver(recs => {
      if (!recs.some(r => r.target.nodeType === 1 && !r.target.closest(QUIET))) return;
      markup(); obs.takeRecords();
      if (!ht) ht = setTimeout(() => { ht = 0; hints(); }, 120);   // der Scroll-Hinweis misst das Layout – gebündelt, nicht bei jeder kleinen Änderung
    });
    obs.observe(ui, { childList: true, subtree: true });
    apply();
  }
  return { reiter, liste, klapp, seite, apply, zeige, griff, zu, setze, je: jeSeite, format, init, relayout, TITEL, get: (art, key) => state.get(art + ':' + key) };
})();
