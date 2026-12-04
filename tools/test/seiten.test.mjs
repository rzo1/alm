// Bausteine gegen überladene Fenster (5b_seiten.js) ohne DOM: Das Markup verliert nichts – jede Zeile, jede Seite, jeder Beitrag
// steht im HTML, auch wenn er gerade nicht zu sehen ist. (Bedienung, Maße und Hervorhebungen prüft tools/probe-menues.mjs im Browser.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const code = readFileSync(new URL('../../src/5b_seiten.js', import.meta.url), 'utf8');
const boot = (w = 1440, h = 810) => new Function('innerWidth', 'innerHeight', 'document', 'window', 'Sound', code + '\nreturn Seiten;')(w, h, {}, {}, { play() {} });

test('Reiter: leere Seiten entfallen, eine einzige Seite braucht keine Leiste', () => {
  const S = boot();
  assert.equal(S.reiter('x', [{ id: 'a', titel: 'A', html: '' }, { id: 'b', titel: 'B', html: '<p>nur ich</p>' }]), '<p>nur ich</p>');
  assert.equal(S.reiter('x', [{ id: 'a', titel: 'A', html: '' }]), '');
  const h = S.reiter('handel', [{ id: 'verkauf', titel: 'Verkaufen', n: 3, html: '<i>v</i>' }, { id: 'kauf', titel: 'Kaufen', html: '<i>k</i>' }, null, { id: 'leer', titel: 'Leer', html: '' }]);
  assert.match(h, /^<div class="rt" data-reiter="handel">/);
  assert.equal((h.match(/<section class="rt-page"/g) || []).length, 2);
  assert.match(h, /data-rt="verkauf" data-titel="Verkaufen" data-n="3"><i>v<\/i>/);
  assert.match(h, /data-rt="kauf" data-titel="Kaufen"><i>k<\/i>/);
});

test('Blättern: alle Zeilen stehen im Markup, die Seitengröße je Format ist angegeben', () => {
  const S = boot(), rows = Array.from({ length: 23 }, (_, i) => `<div class="z">${i}</div>`);
  const h = S.liste('waren', rows, [8, 6, 5]);
  assert.match(h, /^<div class="pg" data-seiten="waren" data-je="8,6,5">/);
  assert.equal((h.match(/class="z"/g) || []).length, 23);
  assert.match(S.liste('k', ['<b>1</b>'], 4, 'mis-list'), /^<div class="pg mis-list" data-seiten="k" data-je="4"><b>1<\/b><\/div>$/);
  assert.match(S.liste('k', []), /data-je="8"/);
});

test('Format: Desktop groß, Notebook und iPad quer mittel, Handy klein', () => {
  assert.equal(boot(1440, 810).format(), 0);
  assert.equal(boot(1280, 720).format(), 1);
  assert.equal(boot(1024, 768).format(), 1);
  assert.equal(boot(390, 844).format(), 2);
  assert.equal(boot(844, 390).format(), 3);
});

test('Klappabschnitt und Seiten des Infofensters: leerer Inhalt erzeugt nichts, Sonderzeichen im Schlüssel bleiben heil', () => {
  const S = boot();
  assert.equal(S.klapp('k', 'Titel', ''), '');
  assert.equal(S.seite('ausbau', ''), '');
  assert.equal(S.klapp('ware:kaese', 'Mehr <small>3</small>', '<p>x</p>'), '<details class="klapp" data-klapp="ware:kaese"><summary>Mehr <small>3</small></summary><p>x</p></details>');
  assert.match(S.klapp('k', 'T', '<p>x</p>', true), /data-offen/);
  assert.equal(S.seite('ausbau', '<b>x</b>'), '<section class="iseite" data-seite="ausbau"><b>x</b></section>');
  assert.equal(S.seite('musik', '<b>x</b>', 'Musik & "Tanz"'), '<section class="iseite" data-seite="musik" data-titel="Musik &amp; &quot;Tanz&quot;"><b>x</b></section>');
  for (const id of ['betrieb', 'leute', 'ausbau', 'einbauten']) assert.ok(S.TITEL[id], id);
  assert.equal(Object.keys(S.TITEL)[0], 'betrieb');
});
