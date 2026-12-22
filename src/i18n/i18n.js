// ---------------------------------------------------------------------------
// ÜBERSETZUNG (Laufzeit): wird vom Build vor allen anderen Dateien eingesetzt, zusammen mit I18N_DATA aus src/i18n/<sprache>.json.
// Der Quelltext ist deutsch; der Build ersetzt Texte durch __t(nummer, werte …). Die Sprache steht beim Laden fest:
//   ?lang=xx  →  Einstellung (almsim.lang.v1)  →  Browsersprache  →  Englisch.   Umschalten lädt die Seite neu.
// Fehlt eine Übersetzung: Schweizerdeutsch → Deutsch; Französisch/Italienisch → Englisch → Deutsch.
// ---------------------------------------------------------------------------
const I18n = (() => {
  const KEY = 'almsim.lang.v1', LANGS = { de: 'Deutsch', en: 'English', fr: 'Français', it: 'Italiano', gsw: 'Schwiizerdütsch' }, NEXT = { gsw: 'de', fr: 'en', it: 'en', en: 'de' };
  // Schweizer Browser melden de-CH, nicht gsw
  const match = tag => { const t = String(tag || '').toLowerCase().replace('_', '-'); if (t === 'de-ch' || t === 'de-li' || t.startsWith('gsw')) return 'gsw'; const b = t.split('-')[0]; return LANGS[b] ? b : null; };
  let stored = null; try { stored = localStorage.getItem(KEY); } catch (e) { /* gesperrter Speicher */ }
  const fromBrowser = () => { for (const l of (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language])) { const m = match(l); if (m) return m; } return 'en'; };
  const asked = match(new URLSearchParams(location.search).get('lang')), lang = asked || match(stored) || fromBrowser();
  const chain = []; for (let l = lang; l; l = NEXT[l]) chain.push(I18N_DATA[l] || []);
  const cache = [];
  const pseudo = /[?&]lang=xx\b/.test(location.search);   // Prüfsprache: jeder übersetzbare Text steht in ⟦…⟧ – was ohne Klammern erscheint, fehlt im Katalog
  const text = id => { for (const d of chain) if (d[id]) return pseudo ? '⟦' + d[id] + '⟧' : d[id]; return ''; };
  function t(id) {
    let p = cache[id]; if (p === undefined) { const s = text(id); p = cache[id] = /\{\d+\}/.test(s) ? s.split(/\{(\d+)\}/) : s; }
    if (typeof p === 'string') return p;
    let o = p[0]; for (let i = 1; i < p.length; i += 2) o += arguments[+p[i] + 1] + p[i + 1];
    return o;
  }
  document.documentElement.lang = lang === 'gsw' ? 'gsw-CH' : lang;
  return { t, lang, LANGS, choice: match(stored) || 'auto',
    set(l) { try { if (l === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, l); } catch (e) { /* egal */ } const u = new URL(location.href); u.searchParams.delete('lang'); if (u.href !== location.href) location.replace(u.href); else location.reload(); } };
})();
const __t = I18n.t;
const __q = { en: ['“', '”'], fr: ['«\u00a0', '\u00a0»'], it: ['«', '»'], gsw: ['«', '»'] }[I18n.lang] || ['„', '“'], __komma = I18n.lang === 'en' ? '.' : ',';
