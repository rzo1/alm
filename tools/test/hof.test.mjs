// Tests zum Modul „hof“: Hühnerstall, Eier, Adler, Almküche.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const start = extra => Object.assign({}, ALM, extra);
// Alm mit Hühnerstall und n Hennen
function withHens(extra, n = 4) {
  const g = boot(start(extra));
  const stall = g.put('huehnerstall', 0, 18);
  for (let i = 0; i < n; i++) g.Sim.hof.addHen(stall.id);
  return Object.assign(g, { stall });
}
// alle Eier, die es gibt: im Nest, unterwegs im Korb, im Vorrat
const eggs = g => g.S().buildings.reduce((s, b) => s + (b.eggs || 0), 0) + g.S().agents.reduce((s, a) => s + (a.duty && a.duty.k === 'eier' ? a.duty.n : 0), 0) + g.S().res.ei;
const count = (g, ev) => { const l = []; g.Bus.on(ev, (a, b) => l.push([a, b])); return l; };

test('Daten: neue Waren, Gebäude und Kennzeichnungen sind vollständig', () => {
  const g = boot(start());
  for (const k of ['ei', 'mehl', 'schmarrn', 'kuchen', 'nocken']) { assert.ok(g.RES[k] && g.RES[k].name, k); assert.ok(g.RES_ORDER.includes(k)); assert.equal(g.S().res[k], 0); }
  assert.equal(g.BUILDINGS.huehnerstall.small, true, 'Hühnerstall ist ein Kleinbau');
  assert.ok(!g.BUILDINGS.kueche.small && g.BUILDINGS.kueche.worker);
  for (const t of ['huehnerstall', 'kueche']) { assert.ok(g.BUILD_ORDER.includes(t)); assert.ok(g.BUILDINGS[t].desc && g.BUILDINGS[t].cost); }
  for (const k of ['schmarrn', 'kuchen', 'nocken']) { assert.equal(g.RES[k].dish, true); assert.ok(g.RES[k].perish > 0); assert.ok(g.BALANCE.prices[k] > 0); }
  assert.ok(g.BALANCE.prices.ei > 0 && g.FOOD.some(f => f[0] === 'ei'), 'Eier sind essbar und verkaufbar');
  const food = Object.fromEntries(g.FOOD);
  for (const r of g.Sim.hof.recipes()) {
    const raw = Object.keys(r.in).reduce((s, k) => s + (food[k] || 0) * r.in[k], 0);
    assert.ok(food[r.id] > raw * 1.3, `${r.id} sättigt deutlich mehr als die Zutaten (${food[r.id]} gegen ${raw})`);
    for (const k in r.in) assert.ok(g.RES[k], 'Zutat bekannt: ' + k);
  }
});

test('Hühner kaufen: kostet Taler, begrenzte Zahl je Stall', () => {
  const g = boot(start());
  const stall = g.put('huehnerstall', 0, 18), cap = g.BUILDINGS.huehnerstall.hens, price = g.BALANCE.hof.henPrice;
  const added = count(g, 'hen:add');
  g.S().res.taler = price * cap + 50;
  for (let i = 0; i < cap; i++) assert.equal(g.Sim.hof.buyHen(stall.id), true);
  assert.equal(g.S().res.taler, 50);
  assert.equal(g.Sim.hof.buyHen(stall.id), false, 'voller Stall');
  assert.match(g.Sim.hof.henBlock(stall.id), /voll/);
  assert.equal(g.Sim.hof.hens().length, cap); assert.equal(added.length, cap);
  const s2 = g.put('huehnerstall', -20, 30); g.S().res.taler = 0;
  assert.equal(g.Sim.hof.buyHen(s2.id), false, 'ohne Taler kein Huhn');
  assert.equal(g.Sim.hof.buyHen(g.Sim.builtOf('stall')[0].id), false, 'nur im Hühnerstall');
});

test('Hühner scharren tagsüber draußen in Stallnähe und legen Eier', () => {
  const g = withHens({ clock: 8 });
  g.run(240);
  assert.ok(eggs(g) + g.Sim.stat('produced.ei') > 0, 'es wurden Eier gelegt');
  for (const h of g.Sim.hof.hens()) {
    assert.equal(h.st, 'out');
    assert.ok(Math.hypot(h.x - g.stall.x, h.z - g.stall.z) < 14, 'Huhn bleibt beim Stall');
  }
  const moved = g.Sim.hof.hens().map(h => [h.x, h.z].join());
  g.run(40);
  assert.ok(g.Sim.hof.hens().some((h, i) => [h.x, h.z].join() !== moved[i]), 'die Hühner laufen umher');
});

test('Eier werden von einem Bewohner eingesammelt und landen im Vorrat', () => {
  const g = withHens({ clock: 8 }, 6);
  const t = g.run(600, () => g.S().res.ei >= 4);
  assert.ok(t >= 0, 'Eier im Vorrat: ' + g.S().res.ei + ', im Nest: ' + g.stall.eggs);
  assert.ok(g.Sim.stat('produced.ei') >= 4);
  // wer gesammelt hat, ist danach wieder frei bzw. bei seiner Arbeit
  g.run(60, () => !g.S().agents.some(a => a.duty));
  assert.ok(g.stall.eggs < g.BALANCE.hof.eggCap, 'das Nest läuft nicht voll');
  assert.ok(g.S().agents.filter(a => a.job).length >= 4, 'niemand hat seine Stelle verloren');
});

test('Eier einsammeln geht auch, wenn alle Bewohner Arbeit haben', () => {
  const g = boot(start({ clock: 8, knechte: 2 }));   // Vroni, Sepp, 2 Knechte – vier Betriebe, niemand frei
  const stall = g.put('huehnerstall', 0, 18);
  g.Sim.demolish(g.Sim.builtOf('wohnhuette').find(b => !g.S().agents.some(a => a.home === b.id)).id);   // kein Zuzug
  g.run(5);
  assert.ok(g.S().agents.length === 4 && g.S().agents.every(a => a.job), 'alle beschäftigt');
  for (let i = 0; i < 6; i++) g.Sim.hof.addHen(stall.id);
  assert.ok(g.run(900, () => g.S().res.ei >= g.BALANCE.hof.fetchBusy) >= 0, 'Eier im Vorrat: ' + g.S().res.ei);
  g.run(120, () => !g.S().agents.some(a => a.duty));
  assert.ok(g.S().agents.length === 4 && g.S().agents.every(a => a.job), 'alle haben ihre Stelle behalten');
});

test('Nachts sind die Hühner im Stall und legen nicht', () => {
  const g = withHens({ clock: 18.5 });
  assert.ok(g.run(120, () => g.Sim.isNight()) >= 0);
  assert.ok(g.Sim.hof.hens().every(h => h.st === 'in'), 'bei Einbruch der Nacht sind alle drin: ' + g.Sim.hof.hens().map(h => h.st));
  const before = eggs(g); let out = false;
  g.run(400, () => { if (!g.Sim.isNight()) return true; if (g.Sim.hof.hens().some(h => h.st !== 'in')) out = true; return false; });
  assert.equal(out, false, 'kein Huhn läuft nachts herum');
  assert.equal(eggs(g), before, 'nachts kommen keine Eier dazu');
  assert.ok(g.run(120, () => g.Sim.hof.hens().every(h => h.st === 'out')) >= 0, 'am Morgen kommen sie wieder heraus');
});

test('Im Winter legen die Hühner kaum', () => {
  const laid = season => {
    const g = withHens({ clock: 7, res: { taler: 100, bretter: 500, proviant: 500 } }, 6);
    g.S().season = season;
    g.run(360);
    return eggs(g);
  };
  const summer = laid('sommer'), winter = laid('winter');
  assert.ok(summer >= 12, 'Sommer: ' + summer);
  assert.ok(winter <= summer / 4, `Winter ${winter} gegen Sommer ${summer}`);
});

test('Eingesperrte Hühner bleiben drin und legen weniger', () => {
  const g = withHens({ clock: 8 }, 6);
  g.Sim.hof.setShut(g.stall.id, true);
  assert.ok(g.run(60, () => g.Sim.hof.hens().every(h => h.st === 'in')) >= 0);
  g.S().clock = 8; const a = eggs(g); g.run(200);
  assert.ok(g.Sim.hof.hens().every(h => h.st === 'in'));
  const shut = eggs(g) - a;
  g.Sim.hof.setShut(g.stall.id, false);
  assert.ok(g.run(30, () => g.Sim.hof.hens().every(h => h.st === 'out')) >= 0);
  g.S().clock = 8; const b = eggs(g); g.run(200);
  assert.ok(shut >= 1 && eggs(g) - b > shut * 2, `frei ${eggs(g) - b} gegen eingesperrt ${shut}`);
});

test('Adler schlägt ein frei laufendes Huhn', () => {
  const g = withHens({ clock: 9 });
  g.S().agents.forEach(a => { a.x = -60; a.z = -60; a.plan = [g.Sim.X.wait(999)]; });   // niemand in der Nähe
  const warn = count(g, 'eagle:warn'), lost = count(g, 'hen:lost');
  const e = g.Sim.hof.eagle({ warn: 2 });
  assert.equal(warn.length, 1); assert.equal(g.S().eagle, e);
  assert.ok(e.y > g.Terrain.h(e.cx, e.cz) + 20, 'kreist hoch am Himmel');
  assert.ok(!g.S().foes || !g.S().foes.includes(e), 'kein Feind des Kampfmoduls');
  assert.ok(g.run(60, () => lost.length > 0) >= 0, 'der Adler schlägt zu');
  assert.equal(lost.length, 1); assert.equal(lost[0][1], 'adler');
  assert.equal(g.Sim.hof.hens().length, 3);
  assert.ok(g.run(30, () => !g.S().eagle) >= 0, 'danach zieht er ab');
  assert.equal(g.Sim.hof.hens().length, 3, 'ein Angriff, ein Huhn');
  assert.ok(g.toasts.some(t => /Adler/.test(t)));
});

test('Adler: Hühner im Stall sind sicher', () => {
  const g = withHens({ clock: 9 });
  g.S().agents.forEach(a => { a.x = -60; a.z = -60; a.plan = [g.Sim.X.wait(999)]; });
  g.Sim.hof.setShut(g.stall.id, true);
  assert.ok(g.run(60, () => g.Sim.hof.hens().every(h => h.st === 'in')) >= 0);
  const lost = count(g, 'hen:lost');
  g.Sim.hof.eagle({ warn: 2 });
  assert.ok(g.run(120, () => !g.S().eagle) >= 0, 'der Adler zieht unverrichteter Dinge ab');
  assert.equal(lost.length, 0); assert.equal(g.Sim.hof.hens().length, 4);
});

test('Adler: ein Bewohner neben den Hühnern verscheucht ihn', () => {
  const g = withHens({ clock: 9 });
  const p = g.Sim.localToWorld(g.stall, 0, 6.2), guard = g.S().agents.find(a => !a.job);
  g.S().agents.forEach(a => { a.x = -60; a.z = -60; a.plan = [g.Sim.X.wait(999)]; });
  guard.x = p[0]; guard.z = p[1];
  const lost = count(g, 'hen:lost');
  g.Sim.hof.eagle({ warn: 2 });
  assert.ok(g.run(120, () => !g.S().eagle) >= 0);
  assert.equal(lost.length, 0, 'kein Huhn verloren'); assert.equal(g.Sim.hof.hens().length, 4);
  // ohne Wache holt er sich eins
  guard.x = -60; guard.z = -60;
  g.Sim.hof.eagle({ warn: 2 });
  assert.ok(g.run(120, () => !g.S().eagle) >= 0);
  assert.equal(lost.length, 1);
});

test('Adler kommt von selbst nur im Endlosspiel – nie im Tutorial oder im Titelbild', () => {
  for (const [extra, expect] of [[{ mode: 'endless' }, true], [{}, false], [{ mode: 'menu', frozenClock: true }, false]]) {
    const g = withHens(Object.assign({ clock: 9 }, extra), 6);
    const warn = count(g, 'eagle:warn');
    g.S().eagleT = 5;
    for (let i = 0; i < 3; i++) { g.run(100); g.S().clock = 9; if (g.S().weather.type !== 'clear') g.Sim.setWeather('clear'); g.S().eagleT = Math.min(g.S().eagleT, 5); }
    assert.equal(warn.length > 0, expect, `Modus ${g.S().mode}: ${warn.length} Adler`);
    if (!expect) assert.equal(g.Sim.hof.hens().length, 6);
  }
});

test('Almküche kocht nur mit vollständigen Zutaten und verbraucht sie genau', () => {
  const g = boot(start({ clock: 8, res: { taler: 100, bretter: 60, proviant: 500 } }));
  const k = g.put('kueche', -8, 12), cooked = count(g, 'cooked');
  g.Sim.hof.setRecipe(k.id, 'kuchen', false); g.Sim.hof.setRecipe(k.id, 'nocken', false);
  for (const t of ['stall', 'sennerei']) g.Sim.builtOf(t).forEach(b => g.Sim.demolish(b.id));   // keine frische Milch, kein Käsen – damit sich genau rechnen lässt
  g.S().res.milch = 3; g.S().res.ei = 5;                        // Mehl fehlt
  g.run(90);
  assert.ok(k.worker, 'die Küche hat eine Köchin');
  assert.equal(g.S().res.schmarrn, 0); assert.equal(g.S().res.ei, 5); assert.equal(g.S().res.milch, 3);
  assert.match(g.Sim.getA(k.worker).status, /Wartet auf Zutaten.*Mehl/);
  g.S().res.mehl = 2;
  assert.ok(g.run(200, () => g.S().res.schmarrn === 2) >= 0, 'zwei Kaiserschmarrn: ' + g.S().res.schmarrn);
  assert.equal(g.S().res.mehl, 0); assert.equal(g.S().res.ei, 1); assert.equal(g.S().res.milch, 1);
  g.run(60);
  assert.equal(g.S().res.schmarrn, 2, 'ohne Mehl geht nichts mehr');
  assert.equal(cooked.length, 2); assert.equal(cooked[0][0], 'schmarrn');
  assert.equal(g.Sim.stat('produced.schmarrn'), 2);
});

test('Almküche hält sich an die Rezeptschalter und kocht reihum', () => {
  const g = boot(start({ clock: 6, res: { taler: 100, bretter: 60, proviant: 500 } }));
  const k = g.put('kueche', -8, 12);
  g.Sim.builtOf('kaesekeller').forEach(b => g.Sim.demolish(b.id));   // sonst wandert der Jungkäse in den Keller
  g.Sim.builtOf('sennerei').forEach(b => g.Sim.demolish(b.id));
  Object.assign(g.S().res, { ei: 40, milch: 40, mehl: 40, sirup: 20, kaese: 20 });
  for (const r of g.Sim.hof.recipes()) assert.equal(g.Sim.hof.recipeOn(k, r.id), true, 'anfangs ist alles erlaubt');
  g.Sim.hof.setRecipe(k.id, 'schmarrn', false);
  assert.equal(g.Sim.hof.setRecipe(k.id, 'gibtsnicht', true), false);
  g.run(240);
  assert.equal(g.S().res.schmarrn, 0, 'abgeschaltetes Rezept wird nicht gekocht');
  assert.ok(g.S().res.kuchen >= 1 && g.S().res.nocken >= 1, `reihum: Kuchen ${g.S().res.kuchen}, Nocken ${g.S().res.nocken}`);
  assert.ok(Math.abs(g.S().res.kuchen - g.S().res.nocken) <= 1, 'abwechselnd');
  g.Sim.hof.setRecipe(k.id, 'kuchen', false); g.Sim.hof.setRecipe(k.id, 'nocken', false);
  g.run(40); const sum = () => g.S().res.kuchen + g.S().res.nocken + g.S().res.schmarrn, was = sum();
  g.run(120);
  assert.equal(sum(), was, 'ohne erlaubtes Rezept steht die Küche');
  g.Sim.hof.setRecipe(k.id, 'schmarrn', true);
  assert.ok(g.run(120, () => g.S().res.schmarrn >= 1) >= 0, 'wieder eingeschaltet');
});

test('Köchin holt fehlende Eier selbst aus dem Nest', () => {
  const g = boot(start({ clock: 8, knechte: 3 }));   // genau eine Kraft für die Küche, sonst niemand frei
  const k = g.put('kueche', -8, 12), stall = g.put('huehnerstall', 0, 18);
  g.run(5);
  assert.ok(k.worker && g.S().agents.every(a => a.job));
  Object.assign(g.S().res, { mehl: 5, milch: 5 }); stall.eggs = 2;
  assert.ok(g.run(240, () => g.S().res.schmarrn >= 1) >= 0, 'aus den Nest-Eiern wird ein Schmarrn');
});

test('Gerichte werden gegessen und sättigen mehr als ihre Zutaten', () => {
  const fed = res => {
    const g = boot(start({ clock: 8, ration: 2, res: Object.assign({ taler: 0, bretter: 60, proviant: 0 }, res) }));
    for (const t of ['stall', 'sennerei', 'sudhuette']) g.Sim.builtOf(t).forEach(b => g.Sim.demolish(b.id));   // nichts Essbares nebenher
    g.S().cows.length = 0;
    g.run(g.BALANCE.eatInterval + 2);
    return g;
  };
  const a = fed({ schmarrn: 1 });
  assert.equal(a.S().res.schmarrn, 0, 'der Schmarrn wurde gegessen');
  assert.equal(a.S().fed, 1, 'ein Kaiserschmarrn macht alle satt');
  assert.ok(a.S().festBoost > 0, 'ein Schmankerl hebt die Stimmung');
  assert.equal(a.Sim.stat('eaten.dish'), 1);
  const b = fed({ ei: 2, milch: 1, mehl: 1 });
  assert.equal(b.S().res.ei, 0, 'auch Eier werden gegessen');
  assert.ok(b.S().fed < 1, 'die rohen Zutaten reichen nicht: ' + b.S().fed);
  assert.equal(b.S().festBoost, 0);
});

test('Mehl gibt es beim Händler, Eier und Gerichte nimmt er ab', () => {
  const g = boot(start({ clock: 9 }));
  g.Sim.spawnTrader();
  assert.ok(g.run(300, () => g.S().trader && g.S().trader.state === 'waiting') >= 0);
  const price = g.BALANCE.buy.mehl; assert.ok(price > 0);
  g.S().res.taler = price * 5;
  assert.equal(g.Sim.buy('mehl', 5), 5); assert.equal(g.S().res.mehl, 5); assert.equal(g.S().res.taler, 0);
  Object.assign(g.S().res, { ei: 3, kuchen: 2 });
  assert.equal(g.Sim.sell('ei', 3), 3); assert.equal(g.Sim.sell('kuchen', 2), 2);
  assert.ok(g.S().res.taler >= 3 + 2 * 10);
  assert.equal(g.Sim.sell('mehl', 1), 0, 'Mehl kauft er nicht zurück');
});

test('Abriss des Hühnerstalls räumt die Hühner sauber auf', () => {
  const g = withHens({ clock: 8 }, 5);
  g.stall.eggs = 3;
  const lost = count(g, 'hen:lost');
  g.run(10);   // ein Bewohner ist schon zum Sammeln eingeteilt
  assert.equal(g.Sim.demolish(g.stall.id), true);
  assert.equal(g.Sim.hof.hens().length, 0); assert.equal(lost.length, 5); assert.equal(lost[0][1], 'abriss');
  assert.ok(g.S().res.ei >= 3, 'die Eier aus dem Nest sind im Vorrat');
  g.run(120);
  assert.ok(!g.S().agents.some(a => a.duty), 'kein hängender Sammelauftrag');
  assert.ok(!g.S().agents.some(a => /Hühnerstall|Eier/.test(a.status)), 'niemand läuft mehr zum Stall: ' + g.S().agents.map(a => a.status));
});

test('Abriss: Hühner ziehen in einen anderen Stall mit freiem Platz', () => {
  const g = withHens({ clock: 8 }, 5);
  const other = g.put('huehnerstall', -20, 30);
  for (let i = 0; i < 3; i++) g.Sim.hof.addHen(other.id);
  const lost = count(g, 'hen:lost');
  g.Sim.demolish(g.stall.id);
  assert.equal(lost.length, 2, 'drei finden Platz, zwei nicht');
  assert.equal(g.Sim.hof.hens().length, 6); assert.ok(g.Sim.hof.hens().every(h => h.stall === other.id));
  g.S().clock = 20;
  assert.ok(g.run(200, () => g.Sim.hof.hens().every(h => h.st === 'in')) >= 0, 'alle finden abends in den neuen Stall');
});

test('Speichern und Laden erhält Hühner, Eier, Adler und Rezeptschalter', () => {
  const g = withHens({ clock: 9, mode: 'endless' }, 4);
  const k = g.put('kueche', -8, 12);
  g.Sim.hof.setRecipe(k.id, 'kuchen', false);
  g.run(200); g.Sim.hof.eagle({ warn: 30 }); g.run(5);
  const json = g.Sim.serialize(), was = JSON.parse(json);
  assert.ok(was.hens.length === 4 && was.eagle);
  g.run(300);
  g.Sim.load(json);
  assert.deepEqual(g.S().hens, was.hens); assert.deepEqual(g.S().eagle, was.eagle);
  const k2 = g.Sim.getB(k.id);
  assert.equal(g.Sim.hof.recipeOn(k2, 'kuchen'), false); assert.equal(g.Sim.hof.recipeOn(k2, 'schmarrn'), true);
  assert.equal(g.Sim.serialize(), json, 'Laden verändert den Stand nicht');
  g.run(400);   // läuft ohne Fehler weiter
  assert.ok(eggs(g) + g.Sim.stat('produced.ei') > 0);
});

test('Alte Spielstände ohne Hof-Felder werden ergänzt', () => {
  const g = boot(start({ clock: 9 }));
  g.Sim.spawnTrader();
  const old = JSON.parse(g.Sim.serialize());
  for (const k of ['hens', 'eagle', 'eagleT', 'hofT']) delete old[k];
  for (const k of ['ei', 'mehl', 'schmarrn', 'kuchen', 'nocken']) { delete old.res[k]; delete old.trader.prices[k]; }
  g.Sim.load(JSON.stringify(old));
  assert.deepEqual(g.S().hens, []); assert.equal(g.S().eagle, null); assert.equal(g.S().res.ei, 0);
  assert.ok(g.S().trader.prices.schmarrn > 0);
  g.Sim.load(g.Sim.serialize());   // mehrfach aufrufbar
  const stall = g.put('huehnerstall', 0, 18); g.Sim.hof.addHen(stall.id);
  g.run(200);
  assert.equal(g.Sim.hof.hens().length, 1);
});

test('Ohne Hühner bleibt der Zufall der übrigen Simulation unberührt', () => {
  // das Modul darf bestehende Abläufe nicht verschieben, solange niemand einen Hühnerstall baut
  const g = boot(start({ clock: 8, mode: 'endless' }));
  const warn = count(g, 'eagle:warn');
  g.run(900);
  assert.equal(warn.length, 0, 'kein Adler ohne Hühner');
  assert.equal(g.S().eagle, null); assert.equal(g.S().hens.length, 0);
});
