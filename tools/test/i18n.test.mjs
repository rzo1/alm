// Übersetzung: Zerlegung der Texte, Kataloge vollständig und mit richtigen Platzhaltern, Sprachwahl
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { transform, hasText } from '../i18n-lib.mjs';
const src = new URL('../../src/', import.meta.url), rd = p => readFileSync(new URL(p, src), 'utf8');
const run = code => { const ids = new Map(), out = transform(code, { idOf: m => { if (!ids.has(m)) ids.set(m, ids.size); return ids.get(m); } }); return [out, [...ids.keys()]]; };
const ph = s => [...new Set(s.match(/\{\d+\}/g) || [])].sort().join(), tags = s => (s.match(/<[^>]*>/g) || []).sort().join();

test('Texte werden aus HTML gelöst, Werte als Platzhalter, Kennungen bleiben unberührt', () => {
  assert.deepEqual(run("x = `<div class=\"status bad\"><b>${n} Kühe</b> ${ok ? 'offen' : 'geschlossen'}</div>`;")[1].sort(), ['<b>{0} Kühe</b> {1}', 'geschlossen', 'offen']);
  assert.deepEqual(run("Bus.emit('building:add', b); a.anim = 'walk'; $('#menu'); f(k === 'offen' ? 1 : 2);")[1], []);
  const [out] = run("toast('Der Stall ist fertig.'); y = `Tag ${a + 1} · ${b}`;");
  assert.match(out, /toast\(__t\(0\)\)/); assert.match(out, /__t\(1, a \+ 1, b\)/);
});
test('Der Build-Quelltext bleibt gültiges JavaScript', () => { for (const f of readdirSync(src).filter(f => f.endsWith('.js'))) { const [out] = run(rd(f)); assert.doesNotThrow(() => new Function(out), f); } });
test('Auf Deutsch liefert der umgeschriebene Quelltext dieselben Daten und denselben Spielverlauf wie das Original', () => {
  const files = readdirSync(src).filter(f => /^[0-2][0-9a-z]_.*\.js$/.test(f)).sort().map(rd), ids = [], nr = new Map();
  const neu = files.map(f => transform(f, { idOf: m => { if (!nr.has(m)) { nr.set(m, ids.length); ids.push(m); } return nr.get(m); } }));
  let fremd = false; const t = (id, ...a) => { const x = ids[id].replace(/\{(\d+)\}/g, (_, i) => a[+i]); return fremd ? '⟦' + x + '⟧' : x; }, echt = Math.random;
  const spiel = code => { let z = 7; Math.random = () => { z = (z * 16807) % 2147483647; return z / 2147483647; };
    try { return new Function('window', 'navigator', '__t', '__q', '__komma', code + `
      const toasts = []; Bus.on('toast', x => toasts.push(x)); Sim.newGame(Object.assign(JSON.parse(JSON.stringify(MISSIONS.menu)), { mode: 'endless' })); for (let i = 0; i < 9000; i++) Sim.update(1 / 30);
      return JSON.stringify([RES, BUILDINGS, MISSIONS, CAMPAIGNS, WEATHER, SEASONS, toasts, Sim.S]);`)({}, { maxTouchPoints: 0 }, t, ['„', '“'], ','); } finally { Math.random = echt; } };
  const de = spiel(files.join('\n')); assert.equal(spiel(neu.join('\n')), de); assert.ok(ids.length > 1000);
  // Mit fremden Texten muss die Partie gleich verlaufen – sonst hängt Spiellogik an deutschem Wortlaut (Vergleich, Muster, Ersetzung)
  fremd = true; assert.equal(spiel(neu.join('\n')).replace(/[⟦⟧]/g, ''), de);
});
const ignore = new Set(JSON.parse(rd('i18n/ignore.json'))), all = new Set();
for (const f of readdirSync(src).filter(f => f.endsWith('.js') && hasText(f))) transform(rd(f), { ignore, onMsg: m => all.add(m) });
for (const f of readdirSync(new URL('i18n/', src)).filter(f => f.endsWith('.json') && f !== 'ignore.json')) test(`Katalog ${f}: Platzhalter und Auszeichnung stimmen, höchstens 3 % fehlen`, () => {
  const d = JSON.parse(rd('i18n/' + f));
  for (const k in d) { assert.equal(ph(d[k]), ph(k), k); assert.equal(tags(d[k]), tags(k), k); assert.ok(d[k].trim(), k); }
  const miss = [...all].filter(m => !d[m]); assert.ok(miss.length <= all.size * 0.03, `${miss.length} fehlen, z. B. ${miss.slice(0, 5).join(' | ')} (node tools/i18n.mjs offen ${f.replace('.json', '')})`);
});
test('Sprachwahl: Parameter vor Einstellung vor Browsersprache; de-CH ist Schweizerdeutsch, Unbekanntes Englisch; Rückfall je Sprache', () => {
  const lade = (langs, stored, q = '') => new Function('navigator', 'localStorage', 'location', 'document', 'I18N_DATA', rd('i18n/i18n.js') + '\nreturn I18n;')({ languages: langs }, { getItem: () => stored }, { search: q }, { documentElement: {} }, { de: ['{0} Kühe', 'Stall'], en: ['{0} cows', 'Cowshed'], fr: ['{0} vaches', 0], gsw: [0, 'Schtall'] });
  assert.equal(lade(['de-CH', 'en']).lang, 'gsw'); assert.equal(lade(['de-AT']).lang, 'de'); assert.equal(lade(['fr-CH']).lang, 'fr'); assert.equal(lade(['pt-BR', 'it']).lang, 'it'); assert.equal(lade(['ja']).lang, 'en');
  assert.equal(lade(['de'], 'it').lang, 'it'); assert.equal(lade(['de'], 'it', '?lang=fr').lang, 'fr');
  const fr = lade(['fr']); assert.equal(fr.t(0, 3), '3 vaches'); assert.equal(fr.t(1), 'Cowshed'); assert.equal(lade(['de-CH']).t(0, 3), '3 Kühe');
});
