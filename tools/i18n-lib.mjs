// Übersetzung – Werkzeug für Build und Katalogpflege.
// Der Quelltext bleibt deutsch. Dieses Modul sucht im Syntaxbaum die Texte (Zeichenketten und Schablonen), zerlegt HTML in reine
// Textstücke und ersetzt sie im Build durch Katalogaufrufe:  `<b>${n} Kühe</b>`  →  `<b>${__t(17, n)}</b>`.
// Schlüssel im Katalog ist der deutsche Text; {0}, {1} … stehen für eingesetzte Werte, einfache Auszeichnung (<b>, <i>, <br>) bleibt im Text.
import { parse } from '../vendor/acorn.mjs';

const INLINE = /^<\/?(b|i|em|br|small)\s*\/?>$/i, MARK = '\u0001';
// Technische Zeichenketten (Shader, CSS, Selektoren, Pfade) – nie Text
const TECH = /\[data-|^data-|\bfloat \w+ =|vec3\(|viewMatrix|diffuseColor|:scope|^translate\(|^position:|^\{0\}\/issues|gl_|uniform |varying |#include|vec[234]\(|\{[^}]*:[^}]*;|^[#.][\w-]+[ .#>\[,:]|^\[data-|^--|^https?:|^url\(|^(bold |italic )?\d+px/;
const WORDS = /[A-Za-zÄÖÜäöüß]{2,}/;
// Kennungen wie „building:add“, „sold.sirup“, „dlg-next“, Tastennamen
const IDENT = /^[a-z][\w]*([:.-][\w]+)+:?$|^(Arrow(Left|Right|Up|Down)|Page(Up|Down)|Escape|Shift|Enter|Tab|Delete|Backspace|Home|End|Control|Alt|Meta)$|^[A-Z][a-z]+\.[a-z]\w+$|^[#.,][\w-]+$|^[a-z][\w.-]*[.-]$|^almsimulator-/;
// Kleingeschriebene Wortgruppen um Platzhalter herum („{0} statt {1}“) erkennt man an diesen Wörtern
const KLEIN = /(^|[\s(·+±])(statt|unterwegs|entfernt|automatisch|braucht|bis|etwa|offen|kaufen|auslagern|einlagern|ansetzen|je|von|und|oder|mit|ohne|noch|frei|weg|im|zu|für|aus|vom|zum|der|die|das|ein|eine|kein|keine|nicht|ist|sind|hat|wird|fehlt|fehlen|verloren|ausgegeben|arbeitet|abgeschnitten|verfallen|aufnehmen|schicken|krank|gemauert|gestern|heute|morgen)([\s,.:)·]|$)/;
const looksGerman = s => WORDS.test(s) && !IDENT.test(s) && !TECH.test(s) && (/[äöüÄÖÜß„“’]/.test(s) || /[A-Za-zÄÖÜäöüß]{2,}[ ,.!?:–-]+[A-Za-zÄÖÜäöüß]/.test(s) || /^[^a-z]*[A-ZÄÖÜ][a-zäöüß]{1,}/.test(s));

function walk(n, fn, parent, key) {
  if (!n || typeof n.type !== 'string') return;
  if (fn(n, parent, key) === false) return;
  for (const k in n) { const v = n[k]; if (k === 'type' || k === 'start' || k === 'end') continue; if (Array.isArray(v)) v.forEach(c => walk(c, fn, n, k)); else if (v && typeof v.type === 'string') walk(v, fn, n, k); }
}
// Stellen, an denen eine Zeichenkette kein Anzeigetext ist
function skipLiteral(p, key) {
  if (!p) return false;
  if ((p.type === 'Property' || p.type === 'MemberExpression') && (key === 'key' || key === 'property')) return true;
  if (p.type === 'SwitchCase' && key === 'test') return true;
  if (p.type === 'ExpressionStatement') return true;                                  // 'use strict'
  if (p.type === 'NewExpression' && p.callee.name === 'Error') return true;
  if (p.type === 'CallExpression' && key === 'arguments') {
    const c = p.callee, f = c.property ? c.property.name : c.name, o = c.object && c.object.name;
    if (o === 'console' || (o === 'Bus' && f === 'on') || ['querySelector', 'querySelectorAll', 'getElementById', 'createElement', 'closest', 'addEventListener', 'getContext', 'setProperty', 'getAttribute', '$', 'makeStat'].includes(f)) return true;
  }
  return false;
}
// Text (mit Platzhaltern MARKn MARK) in Stücke zerlegen: [{ raw } | { msg, args, pre, post }]
function segments(s, force, isTpl) {
  const out = [], push = raw => { if (raw) out.push({ raw }); };
  const text = (t, inTag) => {
    if (!t) return;
    // Auszeichnung und Platzhalter am Rand gehören nicht zum Text
    let pre = '', post = '', m;
    const edge0 = /^(\s+|<\/?(?:b|i|em|br|small)\s*\/?>|\u0001\d+\u0001(?=\s*(?:<|\u0001|$)))/i;
    for (;;) { m = edge0.exec(t); if (!m) break; pre += m[0]; t = t.slice(m[0].length); }
    for (;;) { m = /(\s+|<\/?(?:b|i|em|br|small)\s*\/?>)$/i.exec(t); if (!m) break; post = m[0] + post; t = t.slice(0, -m[0].length); }
    // <b>Text</b> am Rand: abgeschnittene Auszeichnung nur, wenn der Rest ausgeglichen bleibt
    const bal = x => ['b', 'i', 'em', 'small'].every(k => (x.match(new RegExp('<' + k + '>', 'gi')) || []).length === (x.match(new RegExp('</' + k + '>', 'gi')) || []).length);
    if (!bal(t)) { t = pre + t + post; const a = /^\s*/.exec(t)[0], b = /\s*$/.exec(t)[0]; pre = a; post = b; t = t.slice(a.length, t.length - b.length); }
    const plain = t.replace(/\u0001\d+\u0001/g, ' ').replace(/<[^>]*>/g, ' ');
    if (!t || !(force || inTag ? /[a-zäöüß]{2,}/i.test(plain) && !IDENT.test(plain.trim()) && !TECH.test(plain) : looksGerman(plain.trim()) || (isTpl && /\u0001/.test(t) && KLEIN.test(plain) && !TECH.test(plain)))) { push(pre + t + post); return; }
    const args = []; const msg = t.replace(/\u0001(\d+)\u0001/g, (_, i) => { args.push(+i); return `{${args.length - 1}}`; });
    push(pre); out.push({ msg, args }); push(post);
  };
  if (!/<[a-z/][^>]*>|<[a-z][^<]*$/i.test(s)) { text(s); return out; }
  // HTML: an blockbildenden Auszeichnungen trennen; Attribute title/alt/placeholder/aria-label/data-titel sind ebenfalls Text
  const re = /<\/?[a-z][^<>]*>|<[a-z][^<>]*$/gi; let last = 0, buf = '', m, seen = false;
  while ((m = re.exec(s))) {
    buf += s.slice(last, m.index); last = m.index + m[0].length;
    if (INLINE.test(m[0])) { buf += m[0]; continue; }
    text(buf, seen); buf = ''; seen = m[0].endsWith('>');
    const ar = /\b(title|alt|placeholder|aria-label|data-titel)="([^"]*)"/gi; let l2 = 0, a;
    while ((a = ar.exec(m[0]))) { const at = a.index + a[1].length + 2; push(m[0].slice(l2, at)); text(a[2], true); l2 = at + a[2].length; }
    push(m[0].slice(l2));
  }
  text(buf + s.slice(last), seen); return out;
}
// Datei verarbeiten. idOf(msg) liefert die Nummer im Katalog oder -1 (bleibt deutsch); onMsg meldet jeden gefundenen Text
// Modelle, Shader und Szene (31–36) enthalten keine Anzeigetexte; die Entwicklerleiste bleibt deutsch
export const hasText = f => !/^3[1-6]_|^6r_dev/.test(f);
export function transform(src, { idOf, onMsg, ignore = new Set(), onWord }) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true });
  // Kleingeschriebene Einzelwörter („offen“, „ist“) sehen aus wie Kennungen. Text sind sie, wenn sie als Zweig einer Bedingung oder
  // Verkettung unmittelbar in einem deutschen Text oder an einer Textstelle im HTML stehen – oder im Quelltext mit /*t*/ markiert sind.
  // /*t:Jungschwein*/'Läufer' unterscheidet gleichlautende Texte: Schlüssel „Läufer§Jungschwein“, angezeigt wird ohne den Zusatz.
  const forced = new Set(), ctx = new Map();
  const mark = e => {
    if (e.type === 'Literal' && typeof e.value === 'string') { if (/^\s*[a-zäöüß]{2,}/.test(e.value)) forced.add(e); }
    else if (e.type === 'ConditionalExpression') { mark(e.consequent); mark(e.alternate); }
    else if (e.type === 'LogicalExpression') { mark(e.right); if (e.operator !== '&&') mark(e.left); }
    else if (e.type === 'BinaryExpression' && e.operator === '+') { mark(e.left); mark(e.right); }
  };
  const german = n => n.type === 'Literal' ? typeof n.value === 'string' && looksGerman(n.value.replace(/<[^>]*>/g, ' ').trim()) : n.type === 'TemplateLiteral' ? !TECH.test(n.quasis.map(q => q.value.cooked).join(' ')) && looksGerman(n.quasis.map(q => q.value.cooked).join(' x ').replace(/<[^>]*>?/g, ' ').trim()) : n.type === 'BinaryExpression' && n.operator === '+' && (german(n.left) || german(n.right));
  walk(ast, n => {
    if (n.type === 'Literal') { const m = /\/\*t(?::([^*]+))?\*\/\s*$/.exec(src.slice(Math.max(0, n.start - 40), n.start)); if (m) { forced.add(n); if (m[1]) ctx.set(n, m[1]); } }
    if (n.type === 'BinaryExpression' && n.operator === '+' && german(n)) { mark(n.left); mark(n.right); }
    if (n.type !== 'TemplateLiteral') return;
    const html = n.quasis.some(q => /<\/?[a-z]/i.test(q.value.cooked)), g = german(n); let open = false;
    n.expressions.forEach((e, i) => { const q = n.quasis[i].value.cooked, a = q.lastIndexOf('<'), b = q.lastIndexOf('>'); if (a > b) open = true; else if (b > a) open = false; if (!open && (html || g)) mark(e); });
  });
  const gen = node => {                              // Quelltext des Knotens mit ersetzten Texten
    const edits = [];
    walk(node, (n, p, key) => {
      if (n === node && n.type !== 'Literal' && n.type !== 'TemplateLiteral') return;
      if (n.type === 'TaggedTemplateExpression') return false;
      if (n.type === 'Literal' && typeof n.value === 'string') { if (!skipLiteral(p, key)) { if (onWord && /^[a-zäöüß]{2,}$/.test(n.value.trim())) onWord(n, p, key); const r = lit(n, p); if (r) edits.push([n.start, n.end, r]); } return false; }
      if (n.type === 'TemplateLiteral') { const r = tpl(n); edits.push([n.start, n.end, r]); return false; }
    });
    let out = '', at = node.start; for (const [a, b, r] of edits) { out += src.slice(at, a) + r; at = b; } return out + src.slice(at, node.end);
  };
  const call = (seg, exprs, node) => {
    if (ignore.has(seg.msg)) return null; if (/^(px|deg|em|rem|ms|vh)$/.test(seg.msg)) return null;
    onMsg && onMsg(seg.msg, node); const id = idOf ? idOf(seg.msg) : -1;
    return id < 0 ? null : `__t(${id}${seg.args.map(i => ', ' + exprs[i]).join('')})`;
  };
  const lit = (n, p) => {
    const segs = segments(n.value, forced.has(n)); if (ctx.has(n)) for (const g of segs) if (g.msg) g.msg += '§' + ctx.get(n); if (!segs.some(s => s.msg)) return null;
    const cmp = p && p.type === 'BinaryExpression' && /^[!=]==?$/.test(p.operator);
    const parts = segs.map(s => (s.msg ? call(s, [], Object.assign(n, { cmp })) || JSON.stringify(s.msg) : JSON.stringify(s.raw)));
    if (!parts.some(x => x.startsWith('__t('))) return null;
    return parts.length === 1 ? parts[0] : '(' + parts.join(' + ') + ')';
  };
  const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
  const tpl = n => {
    const exprs = n.expressions.map(e => { const g = gen(e); return e.type === 'SequenceExpression' ? `(${g})` : g; });
    let s = ''; n.quasis.forEach((q, i) => { s += q.value.cooked; if (i < exprs.length) s += MARK + i + MARK; });
    const back = x => esc(x).replace(/\u0001(\d+)\u0001/g, (_, i) => '${' + exprs[i] + '}');
    if (TECH.test(s)) return src.slice(n.start, n.end);
    // Anführungszeichen um eingesetzte Werte richten sich nach der Sprache (__q)
    return '`' + segments(s, false, true).map(g => { if (g.raw !== undefined) return back(g.raw).replace(/„/g, '${__q[0]}').replace(/“/g, '${__q[1]}'); const c = call(g, exprs, n); return c ? '${' + c + '}' : back(g.msg.replace(/\{(\d+)\}/g, (_, i) => MARK + g.args[i] + MARK)); }).join('') + '`';
  };
  return gen(ast).replace(/\.replace\('\.', ','\)/g, ".replace('.', __komma)");   // Dezimalzeichen je Sprache
}
