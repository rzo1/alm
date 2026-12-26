// Oberfläche ohne DOM: Vollständigkeit der Kategorien (Bauleiste), der Warengruppen (Vorratsfenster) und des Almanachs.
// Lädt die Spiellogik wie der Harness, dazu 61_oberflaeche_daten.js und 6d_almanach.js mit einem Stellvertreter für UI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../../src/', import.meta.url);
const logic = readdirSync(dir).filter(f => /^[0-2][0-9a-z]_.*\.js$/.test(f)).sort();
const src = logic.concat(['61_oberflaeche_daten.js', '6d_almanach.js']).map(f => {
  const code = readFileSync(new URL(f, dir), 'utf8');
  return f.startsWith('61_') ? `const UI = { ext: { almanach: [] }, ic: n => '[' + n + ']', thumb: t => 'bild:' + t, openModal() {}, closeModal() {} }, Sound = { play() {} };\n` + code : code;
}).join('\n');

function boot(mission = 'endlos') {
  const g = new Function('window', 'navigator', src + '\nreturn {Sim,Bus,MISSIONS,BUILDINGS,BUILD_ORDER,BALANCE,RES,RES_ORDER,FOOD,SEASONS,SEASON_ORDER,Oberflaeche,Almanach,UI};')({}, { maxTouchPoints: 0 });
  g.Sim.newGame(g.MISSIONS[mission]);
  if (mission === 'endlos') g.Sim.unlockAll();
  return g;
}
const THEMEN = ['grundlagen', 'vieh', 'kaese', 'almen', 'jahr', 'handel', 'gasthaus', 'nahrung', 'gefahren', 'wehr', 'tote', 'gebaeude', 'waren'];

test('Bauleiste: jedes baubare Gebäude hat eine sinnvolle Kategorie', () => {
  const g = boot(), O = g.Oberflaeche, ids = O.CATS.map(c => c.id);
  assert.equal(ids[ids.length - 1], 'sonstiges');
  for (const t of g.BUILD_ORDER) {
    assert.ok(ids.includes(g.BUILDINGS[t].cat), `${t}: Kategorie fehlt`);
    assert.equal(O.catOf(t), g.BUILDINGS[t].cat);
    assert.notEqual(g.BUILDINGS[t].cat, 'sonstiges', `${t} ist keiner Kategorie zugeordnet (CAT_OF in 61_oberflaeche_daten.js ergänzen)`);
  }
  // Auch die festen Gebäude (für den Almanach)
  for (const t in g.BUILDINGS) assert.ok(ids.includes(g.BUILDINGS[t].cat), t);
});

test('Bauleiste: die Gruppen decken alle Gebäude genau einmal ab, leere Kategorien fehlen', () => {
  const g = boot(), O = g.Oberflaeche, groups = O.groups(g.BUILD_ORDER);
  const all = groups.flatMap(x => x.types);
  assert.deepEqual(all.slice().sort(), g.BUILD_ORDER.slice().sort());
  assert.ok(groups.length >= 4, 'zu wenige Kategorien für die volle Bauleiste');
  assert.ok(groups.every(x => x.types.length >= 2), 'Kategorie mit nur einem Gebäude: ' + groups.filter(x => x.types.length < 2).map(x => x.cat.id));
  // Innerhalb einer Kategorie bleibt die Reihenfolge aus BUILD_ORDER erhalten
  for (const x of groups) assert.deepEqual(x.types, g.BUILD_ORDER.filter(t => x.types.includes(t)));
  // Nur Kategorien mit freigeschalteten Gebäuden
  const few = O.groups(['holzfaeller', 'wachturm']);
  assert.deepEqual(few.map(x => x.cat.id), ['handwerk', 'wehr']);
  assert.deepEqual(O.groups([]), []);
});

test('Bauleiste: im Tutorial bleibt es bei der flachen Leiste', () => {
  const g = boot('tutorial'), O = g.Oberflaeche;
  const kern = ['holzfaeller', 'wohnhuette', 'weide', 'stall', 'sennerei', 'kaesekeller', 'sudhuette'];
  assert.ok(kern.length <= O.FLAT_MAX, 'die sieben Gebäude des Tutorials müssen in die flache Leiste passen');
  assert.ok(g.Sim.S.unlocked.length <= O.FLAT_MAX);
  assert.ok(g.BUILD_ORDER.length > O.FLAT_MAX, 'im Endlosspiel greifen die Kategorien');
});

test('Bauleiste: unbekannte Gebäude verschwinden nicht, sondern landen unter „Sonstiges“', () => {
  const g = boot(), O = g.Oberflaeche;
  g.BUILDINGS.zukunft = { name: 'Zukunftsbau', size: [4, 4], h: 3, cost: { bretter: 1 }, desc: 'Test' };
  assert.equal(O.catOf('zukunft'), 'sonstiges');
  assert.deepEqual(O.groups(['stall', 'zukunft']).map(x => [x.cat.id, x.types]), [['vieh', ['stall']], ['sonstiges', ['zukunft']]]);
  g.BUILDINGS.zukunft.cat = 'wehr';           // ein Modul darf die Kategorie selbst setzen …
  assert.equal(O.catOf('zukunft'), 'wehr');
  g.BUILDINGS.zukunft.cat = 'gibtsnicht';     // … Unsinn fällt zurück
  assert.equal(O.catOf('zukunft'), 'sonstiges');
  assert.equal(O.catOf('nirgends'), 'sonstiges');
});

test('Waren: jede Ware hat Gruppe, Zweck und Herkunft; die Gruppen decken alles genau einmal ab', () => {
  const g = boot(), O = g.Oberflaeche, ids = O.RES_GROUPS.map(x => x.id);
  for (const k of g.RES_ORDER) {
    const i = O.resInfo(k);
    assert.ok(ids.includes(i.group), `${k}: Gruppe`);
    assert.notEqual(i.group, 'sonstiges', `${k} ist keiner Gruppe zugeordnet (RES_INFO ergänzen)`);
    assert.ok(i.use.length > 8, `${k}: Erklärung „wofür“ fehlt`);
    assert.ok(i.from.length > 3, `${k}: Erklärung „woher“ fehlt`);
  }
  assert.deepEqual(O.resGroups().flatMap(x => x.list).sort(), g.RES_ORDER.slice().sort());
  for (const [k] of g.FOOD) if (k !== 'kaese' && k !== 'bergkaese' && k !== 'sirup') assert.equal(O.resInfo(k).group, 'nahrung', k);
});

test('Waren: wenige Kernwaren in der oberen Leiste, der Rest steht im Vorratsfenster', () => {
  const g = boot(), O = g.Oberflaeche, core = g.RES_ORDER.filter(k => O.resInfo(k).core);
  assert.ok(core.length <= 6, 'zu viele Kernwaren: ' + core);
  for (const k of ['taler', 'bretter', 'proviant']) assert.equal(O.resInfo(k).core, 1, k);
  assert.ok(g.RES_ORDER.length - core.length >= 10, 'der Rest gehört ins Vorratsfenster');
});

test('Waren: unbekannte Ware fällt in eine Gruppe, Kennzahlen kommen aus den Daten', () => {
  const g = boot(), O = g.Oberflaeche;
  g.RES.testware = { name: 'Testware', perish: g.BALANCE.dayLength * 2 }; g.RES_ORDER.push('testware');
  assert.equal(O.resInfo('testware').group, 'sonstiges');
  g.FOOD.push(['testware', 4]); g.BALANCE.prices.testware = 7;
  assert.equal(O.resInfo('testware').group, 'nahrung');
  assert.deepEqual(O.resFacts('testware'), ['Nährwert 4', 'Händler zahlt 7 T', 'hält etwa 2 Tage']);
  assert.ok(O.resGroups().some(x => x.list.includes('testware')));
  g.RES.testware.group = 'handel'; g.RES.testware.use = 'Zum Tauschen.';
  assert.equal(O.resInfo('testware').group, 'handel'); assert.equal(O.resInfo('testware').use, 'Zum Tauschen.');
  // verderbliche Waren nennen ihre Haltbarkeit
  for (const k of g.RES_ORDER) if (g.RES[k].perish) assert.ok(O.resFacts(k).some(f => f.startsWith('hält etwa')), k);
});

test('Almanach: alle Themen vorhanden, jede Seite lässt sich ohne Fehler und ohne Lücken aufschlagen', () => {
  const g = boot(), A = g.Almanach, ids = A.pages().map(p => p.id);
  for (const t of THEMEN) assert.ok(ids.includes(t), `Seite ${t} fehlt`);
  assert.equal(new Set(ids).size, ids.length, 'doppelte Seiten-Id');
  for (const p of A.pages()) {
    const h = p.html(g.Sim.S);
    assert.ok(h.length > 300, `${p.id}: zu kurz`);
    assert.ok(h.startsWith('<h3>'), `${p.id}: Überschrift fehlt`);
    for (const bad of ['undefined', 'NaN', '[object', 'Infinity', 'null']) assert.ok(!h.includes(bad), `${p.id}: enthält „${bad}“ – ${h.slice(Math.max(0, h.indexOf(bad) - 80), h.indexOf(bad) + 30)}`);
    assert.ok(!/\$\{/.test(h), `${p.id}: unaufgelöster Platzhalter`);
    assert.equal(A.render(p.id, g.Sim.S), h);
  }
  // auch im Tutorial (ohne Jahreslauf, wenig freigeschaltet)
  const t = boot('tutorial');
  for (const p of t.Almanach.pages()) assert.ok(!/undefined|NaN/.test(p.html(t.Sim.S)), p.id);
});

test('Almanach: der Zombie-Modus bleibt unerwähnt', () => {
  const g = boot();
  for (const p of g.Almanach.pages()) assert.ok(!/zombie|untot|schlurfer/i.test(p.title + p.html(g.Sim.S)), p.id);
});

test('Almanach: die Zahlen kommen aus den Daten, nicht aus dem Text', () => {
  const g = boot(), A = g.Almanach, B = g.BALANCE, S = g.Sim.S, r = id => A.render(id, S);
  B.alm.main = 11; B.alm.pastures = 5;
  assert.match(r('almen'), /11 Hauptgebäude/); assert.match(r('almen'), /5 Weiden/); assert.match(r('almen'), /Mehra wia 11 Häusa/);
  B.cowPrice = 37; g.BUILDINGS.stall.cows = 9;
  assert.match(r('vieh'), /37 Taler/); assert.match(r('vieh'), /fasst 9 Kühe/);
  B.milkPerCheese = 5; g.BUILDINGS.kaesekeller.slots = 13; B.prices.bergkaese = 77;
  assert.match(r('kaese'), /aus 5 Kannen Milch/); assert.match(r('kaese'), /13 Plätze/); assert.match(r('kaese'), /77 Taler/);
  B.marketEvery = 4; B.buy.mehl = 9;
  assert.match(r('handel'), /alle 4 Tage/); assert.match(r('handel'), /Mehl<\/td><td>9 Taler/);
  g.SEASONS.winter.days = 7; B.jahr.hayPerCowDay = 4;
  assert.match(r('jahr'), /Winter<\/td><td>7</); assert.match(r('jahr'), /28 Heu je Kuh/);
  B.kampf.soeldnerFromDay = 21; B.kampf.weapons.axt.dmg = 99;
  assert.match(r('wehr'), /ab Tag 21/); assert.match(r('wehr'), /Axt<\/td><td>99</);
  B.events.fire.crew = 8; B.events.hunger.warnMeals = 6;
  assert.match(r('gefahren'), /bis zu 8 Bewohner/); assert.match(r('gefahren'), /weniger als 6 Mahlzeiten/);
  B.gaeste.bedPrice = 23; B.hof.henPrice = 14; B.kadaver.rotAfter = 31;
  assert.match(r('gasthaus'), /23 Taler/); assert.match(r('nahrung'), /14 Taler/); assert.match(r('tote'), /Nach 31 Spielstunden/);
  B.rationNames[1] = 'Mittel'; B.eatInterval = 90;
  assert.match(r('grundlagen'), /Mittel/); assert.match(r('grundlagen'), /8-mal am Tag/);
  g.BUILDINGS.wachturm.cost = { bretter: 44 };
  assert.match(r('gebaeude'), /44 Bretter/);
});

test('Almanach: je Gebäude und Ware ein Eintrag; noch nicht Freigeschaltetes ist ausgegraut', () => {
  const g = boot(), A = g.Almanach, S = g.Sim.S;
  const hb = A.render('gebaeude', S), hw = A.render('waren', S);
  for (const t in g.BUILDINGS) {
    if (g.BUILDINGS[t].future) { assert.ok(!hb.includes(`data-typ="${t}"`), `${t} ist noch nicht im Spiel`); continue; }
    assert.ok(hb.includes(`data-typ="${t}"`), `Gebäude ${t} fehlt`);
    assert.ok(hb.includes(`bild:${t}`), `Vorschaubild ${t} fehlt`);
    assert.ok(hb.includes(g.BUILDINGS[t].desc), `Beschreibung ${t} fehlt`);
  }
  for (const k of g.RES_ORDER) { assert.ok(hw.includes(`data-ware="${k}"`), `Ware ${k} fehlt`); assert.ok(hw.includes(`[${k}]`), `Symbol ${k} fehlt`); }
  assert.ok(!hb.includes('alm-card locked'), 'im Endlosspiel ist alles freigeschaltet');
  const t = boot('tutorial'), ht = t.Almanach.render('gebaeude', t.Sim.S);
  assert.match(ht, /class="alm-card locked" data-typ="wachturm"/);
  assert.match(ht, /class="alm-card" data-typ="almhaus"/);            // feste Gebäude sind nie gesperrt
  for (const u of t.Sim.S.unlocked) assert.ok(ht.includes(`class="alm-card" data-typ="${u}"`), u);
});

test('Almanach: Module tragen eigene Seiten nach; eine kaputte Seite reißt das Buch nicht mit', () => {
  const g = boot(), A = g.Almanach, n = A.pages().length, log = console.error;
  g.UI.ext.almanach.push({ id: 'bienen', title: 'Bienen', html: S => `<h3>Bienen</h3><p>${S.agents.length} Imker</p>` });
  g.UI.ext.almanach.push({ id: 'kaputt', title: 'Kaputt', html: () => { throw new Error('absichtlich'); } });
  assert.equal(A.pages().length, n + 2);
  assert.match(A.render('bienen', g.Sim.S), /<h3>Bienen<\/h3><p>\d+ Imker/);
  console.error = () => {};
  try { assert.match(A.render('kaputt', g.Sim.S), /Kaputt/); } finally { console.error = log; }
  assert.equal(A.render('gibtsnicht', g.Sim.S), A.render('grundlagen', g.Sim.S));
});

test('Missionsende: der Hinweis auf die vorgegebene Alm steht nur da, wenn es eine nächste Mission gibt (#28)', () => {
  const box = { className: '', scrollTop: 0 }, tun = [];
  const attrappe = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : attrappe, apply: () => attrappe, set: () => true });
  const doc = { querySelector: q => q === '#modal-box' ? box : attrappe, querySelectorAll: () => [], getElementById: () => attrappe, createElement: () => attrappe, addEventListener() {} };
  const UI = new Function('document', 'window', 'Bus', 'Seiten', 'Sound', 'Tex', readFileSync(new URL('60_ui.js', dir), 'utf8') + '\nreturn UI;')(
    doc, {}, { on() {}, emit: (e, v) => tun.push([e, v]) }, { apply() {} }, attrappe, attrappe);
  const v = { title: 'Geschafft', text: 'Text' }, seh = next => { UI.victory(v, [], next); return box.innerHTML; };
  const mit = seh('Der erste Almsommer'), ohne = seh(null);
  assert.match(mit, /nächste Mission beginnt mit einer vorgegebenen Alm/); assert.match(mit, /ersetzt sie diesen Spielstand/);
  assert.doesNotMatch(ohne, /vorgegebenen Alm|ersetzt sie/);
  // Der Hinweis nennt die Knöpfe so, wie sie heißen – und steht vor ihnen
  const knopf = /data-v="endless">([^<]+)</.exec(mit)[1]; assert.ok(mit.includes(`„${knopf}“`));
  assert.ok(mit.indexOf('v-keep') < mit.indexOf('data-v="next"'));
  const menue = /data-m="export">([^<]+)</.exec(readFileSync(new URL('60_ui.js', dir), 'utf8'))[1]; assert.ok(mit.includes(`„${menue}“`));
  // Dasselbe in jeder Sprache: Der Hinweis zitiert die übersetzte Beschriftung
  const nackt = s => s.replace(/[\u00a0\u202f]/g, ' ');
  for (const l of ['en', 'fr', 'it', 'gsw']) {
    const d = JSON.parse(readFileSync(new URL(`i18n/${l}.json`, dir), 'utf8')), satz = k => nackt(d[Object.keys(d).find(q => q.startsWith(k))]);
    assert.ok(satz('Willst du deine Alm behalten').includes(nackt(d[knopf])), l); assert.ok(satz('Startest du später eine Mission').includes(nackt(d[menue])), l);
  }
  // Die drei Wege bleiben, wie sie waren
  for (const [html, wege] of [[mit, ['next', 'endless', 'menu']], [ohne, ['endless', 'menu']]]) assert.deepEqual([...html.matchAll(/data-v="(\w+)"/g)].map(m => m[1]), wege);
});
