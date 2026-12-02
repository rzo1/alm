// Tests zum Modul „komfort“: Wetterglocke, Wetterhahn, abendliches Eintreiben, Feuerstelle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

const WORK = /Fällt|Sägt|Melkt|Rührt|Pflückt|Kocht|Holt Milch|Geht zum Baum|Geht zum Holunder/;
const stalls = g => g.S().buildings.filter(b => b.type === 'stall');
const inStall = (g, b) => g.S().cows.filter(c => c.stall === b.id).every(c => c.state === 'inStall');
const outside = (g, b) => g.S().cows.filter(c => c.stall === b.id).every(c => c.state !== 'inStall' && c.next !== 'inStall');
// Alm mit zwei Ställen (beide mit Hirte und Kühen)
function twoStalls(extra) {
  const g = boot(Object.assign({}, ALM, { res: { taler: 100, bretter: 60, proviant: 500 } }, extra));
  const s1 = stalls(g)[0], s2 = g.put('stall', 52, -8);
  for (let i = 0; i < 3; i++) assert.ok(g.Sim.buyCow(s2.id));
  assert.ok(g.run(400, () => s2.worker && g.S().cows.every(c => c.state === 'graze')) >= 0, 'zweiter Stall hat Hirte und Kühe');
  return { g, s1, s2 };
}

test('Daten: Wetterhahn und Feuerstelle sind baubare Gebäude mit Beschreibung', () => {
  const g = boot(ALM);
  for (const t of ['wetterhahn', 'feuerstelle']) {
    assert.ok(g.BUILD_ORDER.includes(t)); assert.ok(g.BUILDINGS[t].desc.length > 20); assert.ok(g.BUILDINGS[t].cost.bretter > 0);
    const b0 = g.S().res.bretter, b = g.Sim.place(t, ...g.findSpot(t, 0, 12), 0);
    assert.ok(b, t + ' lässt sich bauen'); assert.equal(g.S().res.bretter, b0 - g.BUILDINGS[t].cost.bretter);
    assert.ok(g.run(30, () => b.prog >= 1) >= 0);
  }
  assert.ok(g.BUILDINGS.wetterhahn.cost.bretter <= 4, 'der Wetterhahn ist günstig');
});

test('Wetterglocke: ruft die Kühe aller Ställe und lässt sie wieder aus (Tutorial-Ziele sheltered/grazing)', () => {
  const { g, s1, s2 } = twoStalls();
  let rung = null; g.Bus.on('komfort:ring', (on, n) => { rung = [on, n]; });
  assert.equal(g.Sim.komfort.ringAll(true), 2);
  assert.deepEqual(rung, [true, 2]);
  assert.ok(s1.shelter && s2.shelter, 'gilt als Handbefehl an beiden Ställen');
  assert.ok(g.run(200, () => g.Sim.cowsSheltered()) >= 0, 'alle Kühe sind im Stall');
  assert.equal(g.Sim.komfort.ringState().in, g.S().cows.length);
  assert.equal(g.Sim.komfort.ringAll(true), 0, 'nochmal läuten ändert nichts');
  assert.equal(g.Sim.komfort.ringAll(false), 2);
  assert.ok(g.run(200, () => g.Sim.cowsGrazing() && !g.S().buildings.some(b => b.shelter)) >= 0, 'alle Kühe grasen wieder, kein Stall hält sie fest');
  const m0 = g.Sim.stat('produced.milch');
  assert.ok(g.run(300, () => g.Sim.stat('produced.milch') > m0) >= 0, 'danach wird wieder gemolken');
});

test('Wetterhahn: ohne ihn bleiben die Kühe beim Gewitter draußen', () => {
  const g = boot(ALM);
  g.Sim.setWeather('brewing', 20, 'storm', 20);
  g.run(30);
  assert.equal(g.Sim.cowsSheltered(), false);
  assert.equal(g.Sim.komfort.hasVane(), false);
});

test('Wetterhahn: Hirten treiben bei aufziehendem Gewitter ein und lassen danach wieder aus', () => {
  const { g, s1, s2 } = twoStalls();
  g.put('wetterhahn', 10, 10);
  assert.equal(g.Sim.komfort.hasVane(), true);
  g.run(3); assert.equal(g.Sim.cowsSheltered(), false, 'bei schönem Wetter passiert nichts');
  g.Sim.setWeather('brewing', 40, 'storm', 40);
  assert.ok(g.run(40, () => g.Sim.cowsSheltered()) >= 0, 'alle Kühe sind drin, bevor das Gewitter losbricht');
  assert.equal(g.S().weather.type, 'brewing');
  assert.ok(!s1.shelter && !s2.shelter, 'kein Handbefehl gesetzt');
  assert.equal(g.Sim.komfort.autoIn(s1.id), 'wetter');
  assert.ok(g.toasts.some(t => /Wetterhahn/.test(t)), 'der Spieler wird informiert');
  assert.ok(g.run(200, () => g.S().weather.type === 'rain') >= 0);
  assert.ok(!g.S().flags.cowsPanicked, 'keine Kuh gerät in Panik');
  assert.ok(g.run(60, () => g.Sim.cowsGrazing()) >= 0, 'nach dem Gewitter grasen sie wieder');
  assert.equal(g.Sim.komfort.autoIn(s1.id), '');
  assert.ok(g.toasts.some(t => /vorüber/.test(t)));
  const m0 = g.Sim.stat('produced.milch');
  assert.ok(g.run(300, () => g.Sim.stat('produced.milch') > m0) >= 0, 'und werden wieder gemolken');
});

test('Wetterhahn: ein Handbefehl hat Vorrang und bleibt bestehen, bis der Spieler ihn aufhebt', () => {
  const { g, s1, s2 } = twoStalls();
  g.put('wetterhahn', 10, 10);
  g.Sim.setShelter(s1.id, true);            // Stall 1: von Hand eingesperrt
  assert.ok(g.run(100, () => inStall(g, s1)) >= 0);
  g.Sim.setWeather('brewing', 30, 'storm', 30);
  assert.ok(g.run(30, () => g.Sim.cowsSheltered()) >= 0);
  assert.ok(g.run(200, () => g.S().weather.type === 'clear') >= 0);
  assert.ok(g.run(60, () => outside(g, s2)) >= 0, 'Stall 2 (selbsttätig) lässt wieder aus');
  g.run(20);
  assert.ok(s1.shelter && inStall(g, s1), 'Stall 1 bleibt eingesperrt');
  g.Sim.setShelter(s1.id, false);
  assert.ok(g.run(60, () => g.Sim.cowsGrazing()) >= 0, 'erst der Spieler lässt sie wieder aus');
});

test('Wetterhahn: lässt der Spieler die Kühe trotz Gewitter aus, bleibt es dabei', () => {
  const { g, s1, s2 } = twoStalls();
  g.put('wetterhahn', 10, 10);
  g.Sim.setWeather('brewing', 60, 'clear', 0);
  assert.ok(g.run(40, () => g.Sim.cowsSheltered()) >= 0);
  g.Sim.setShelter(s1.id, true); g.Sim.setShelter(s1.id, false);   // Glocke am Stall: rein, dann wieder raus
  g.run(12);
  assert.ok(outside(g, s1), 'Stall 1 wird nicht erneut eingetrieben');
  assert.ok(inStall(g, s2), 'Stall 2 bleibt selbsttätig drin');
  assert.equal(g.Sim.komfort.ringAll(false), 1, 'die Wetterglocke lässt auch selbsttätig Eingetriebene aus');
  g.run(12); assert.ok(outside(g, s2));
  assert.ok(g.run(200, () => g.S().weather.type === 'clear') >= 0); g.run(2);
  g.Sim.setWeather('brewing', 60, 'clear', 0);
  assert.ok(g.run(40, () => g.Sim.cowsSheltered()) >= 0, 'beim nächsten Gewitter treiben die Hirten wieder ein');
});

test('Abend: Kühe eines Stalls mit Hirte kommen nachts in den Stall, morgens wieder auf die Weide und geben Milch', () => {
  const g = boot(Object.assign({}, ALM, { clock: 20.5 }));
  const s1 = stalls(g)[0];
  assert.ok(g.run(60, () => g.Sim.isNight()) >= 0);
  assert.ok(g.run(60, () => g.Sim.cowsSheltered()) >= 0, 'bald nach Einbruch der Nacht sind alle im Stall');
  assert.equal(s1.shelter, false, 'ohne Handbefehl');
  assert.equal(g.Sim.komfort.autoIn(s1.id), 'nacht');
  assert.equal(g.Sim.cowsGrazing(), false);
  let allIn = true;
  assert.ok(g.run(400, () => { if (!g.Sim.isNight()) return true; if (!inStall(g, s1)) allIn = false; return false; }) >= 0, 'es wird Morgen');
  assert.ok(allIn, 'die ganze Nacht über bleiben sie drin');
  assert.ok(g.run(60, () => g.Sim.cowsGrazing()) >= 0, 'morgens geht es wieder auf die Weide');
  const m0 = g.Sim.stat('produced.milch');
  assert.ok(g.run(200, () => g.Sim.stat('produced.milch') > m0) >= 0, 'und es gibt wieder Milch');
  assert.equal(g.toasts.filter(t => /Feierabend/.test(t)).length, 1);
});

test('Abend: ohne Hirte bleiben die Kühe draußen; ein Handbefehl übersteht die Nacht', () => {
  const leer = boot({ clock: 20.8, weather: 'clear', res: { proviant: 50 }, cows: 3,
    buildings: [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'weide', x: 30, z: -24, rot: 0 }, { type: 'stall', x: 28, z: -8, rot: 0 }] });
  assert.ok(leer.run(60, () => leer.Sim.isNight()) >= 0); leer.run(30);
  assert.ok(leer.S().cows.every(c => c.state === 'graze'), 'niemand treibt sie ein');

  const g = boot(Object.assign({}, ALM, { clock: 20.5 }));
  const s1 = stalls(g)[0];
  g.Sim.setShelter(s1.id, true);
  assert.ok(g.run(60, () => g.Sim.isNight()) >= 0);
  assert.ok(g.run(400, () => !g.Sim.isNight()) >= 0); g.run(30);
  assert.ok(s1.shelter && inStall(g, s1), 'von Hand eingesperrte Kühe bleiben auch morgens drin');
  g.Sim.setShelter(s1.id, false);
  assert.ok(g.run(60, () => g.Sim.cowsGrazing()) >= 0);
});

test('Abend: lässt der Spieler die Kühe nachts aus, bleiben sie bis zum Morgen draußen', () => {
  const g = boot(Object.assign({}, ALM, { clock: 20.5 }));
  const s1 = stalls(g)[0];
  assert.ok(g.run(120, () => g.Sim.isNight() && g.Sim.cowsSheltered()) >= 0);
  g.Sim.komfort.ringAll(false);
  g.run(15);
  assert.ok(g.Sim.isNight() && outside(g, s1));
  assert.ok(g.run(400, () => !g.Sim.isNight()) >= 0);
  g.S().clock = 20.9; assert.ok(g.run(120, () => g.Sim.isNight() && g.Sim.cowsSheltered()) >= 0, 'am nächsten Abend treibt der Hirte wieder ein');
});

test('Tutorial bei Nacht: die Ziele „sheltered“ und „grazing“ bleiben über die Stallglocke erreichbar', () => {
  const g = boot(Object.assign({}, ALM, { clock: 20.9 }));
  const s1 = stalls(g)[0], grazingGoal = () => g.Sim.cowsGrazing() && !g.S().buildings.some(b => b.shelter);
  assert.ok(g.run(120, () => g.Sim.isNight() && g.Sim.cowsSheltered()) >= 0, 'nachts sind die Kühe ohnehin drin (Ziel „sheltered“)');
  assert.equal(grazingGoal(), false);
  g.Sim.setShelter(s1.id, !s1.shelter);     // Knopf am Stall: „Glocke läuten“
  assert.equal(s1.shelter, true); g.run(5); assert.ok(g.Sim.cowsSheltered());
  g.Sim.setShelter(s1.id, !s1.shelter);     // derselbe Knopf: „auf die Weide lassen“
  assert.ok(g.run(60, grazingGoal) >= 0, 'der Spieler kann sie auch nachts auslassen (Ziel „grazing“)');
  assert.ok(g.Sim.isNight());
});

test('Feuerstelle: brennt nur nachts, verbraucht ein paar Bretter und hebt „Feiern“', () => {
  const start = Object.assign({}, ALM, { clock: 12 });
  const g = boot(start), ohne = boot(start);
  const f = g.put('feuerstelle', 2, 10), K = g.Sim.komfort;
  g.run(10);
  assert.equal(f.lit, false); assert.equal(K.fireLit(), false); assert.deepEqual(K.fires(), []);
  assert.equal(g.Sim.stat('burned.bretter'), 0, 'tagsüber wird kein Holz verbrannt');
  let lit = 0, out = 0; g.Bus.on('fire:lit', () => lit++); g.Bus.on('fire:out', () => out++);
  for (const q of [g, ohne]) { q.S().clock = 20.9; q.S().festBoost = 0; }
  assert.ok(g.run(60, () => g.Sim.isNight()) >= 0); ohne.run(60, () => ohne.Sim.isNight());
  g.run(1); ohne.run(1);
  assert.equal(f.lit, true, 'bei Einbruch der Nacht wird das Feuer entzündet');
  assert.equal(K.fireLit(), true);
  assert.deepEqual(K.fires(), [{ id: f.id, x: f.x, z: f.z }]);
  assert.equal(g.Sim.stat('burned.bretter'), 1);
  assert.equal(lit, 1);
  let always = true;
  const t = g.run(400, () => { if (!g.Sim.isNight()) return true; if (!f.lit) always = false; return false; });
  ohne.run(t);
  assert.ok(t >= 0 && always, 'es brennt die ganze Nacht');
  g.run(1);
  assert.equal(f.lit, false, 'am Morgen ist es aus'); assert.equal(out, 1);
  const burned = g.Sim.stat('burned.bretter');
  assert.ok(burned >= 2 && burned <= 5, `ein paar Bretter pro Nacht (waren ${burned})`);
  assert.ok(g.S().needs.fest > ohne.S().needs.fest + 10, `Feiern steigt: ${g.S().needs.fest.toFixed(1)} gegen ${ohne.S().needs.fest.toFixed(1)}`);
  assert.ok(g.S().sat > ohne.S().sat, 'und damit die Zufriedenheit');
  assert.ok(g.S().festBoost <= g.BALANCE.fireFest);
});

test('Feuerstelle: ohne Holz kein Feuer; der Schalter spart Holz', () => {
  const g = boot(Object.assign({}, ALM, { clock: 20.9, res: { taler: 100, bretter: 0, proviant: 500 }, buildings: ALM.buildings.filter(b => b.type !== 'holzfaeller') }));
  const f = g.put('feuerstelle', 2, 10), K = g.Sim.komfort;
  assert.ok(g.run(60, () => g.Sim.isNight()) >= 0); g.run(5);
  assert.equal(f.lit, false); assert.equal(K.fireLit(), false);
  assert.equal(g.toasts.filter(t => /fehlen Bretter/.test(t)).length, 1, 'eine Meldung, nicht jede Sekunde eine');
  g.S().res.bretter = 2; g.run(1);
  assert.equal(f.lit, true, 'sobald Holz da ist, brennt es'); assert.equal(g.S().res.bretter, 1);
  assert.equal(K.setFire(f.id, false), true); g.run(1);
  assert.equal(f.lit, false, 'ausgeschaltet');
  g.run(15); assert.equal(g.S().res.bretter, 1, 'aus = kein Verbrauch');
  K.setFire(f.id, true); g.run(1);
  assert.equal(f.lit, true); assert.equal(g.S().res.bretter, 1, 'das angebrannte Brett wird erst aufgebraucht');
  assert.ok(g.run(400, () => !f.lit) >= 0);
  assert.equal(g.S().res.bretter, 0);
  assert.ok(g.Sim.isNight() && g.toasts.some(t => /ausgegangen/.test(t)), 'geht das Holz aus, erlischt das Feuer mitten in der Nacht');
  assert.equal(K.setFire(12345, true), false);
});

test('Feuerstelle: abends sitzen die Leute am Feuer, danach schlafen alle, morgens wird gearbeitet', () => {
  const g = boot(Object.assign({}, ALM, { clock: 20.5 }));
  const f = g.put('feuerstelle', 2, 10);
  let early = 0, most = 0, late = 0;
  // vor Feierabend geht niemand zum Feuer
  assert.ok(g.run(60, () => { early = Math.max(early, g.Sim.komfort.gathering()); return g.Sim.isNight(); }) >= 0);
  assert.equal(early, 0, 'der Arbeitstag wird nicht kürzer');
  const atFire = () => g.S().agents.filter(a => a.status === 'Sitzt am Feuer' && Math.hypot(a.x - f.x, a.z - f.z) < 4).length;
  assert.ok(g.run(200, () => { most = Math.max(most, atFire()); return g.S().agents.every(a => a.asleep); }) >= 0, 'am Ende schlafen alle: ' + g.S().agents.map(a => a.status).join(' | '));
  assert.ok(most >= 3, `mehrere Bewohner sitzen am Feuer (${most})`);
  assert.ok(g.Sim.isNight(), 'beim Einschlafen ist noch Nacht');
  assert.ok(g.S().clock > 22 || g.S().clock < 1, 'geschlafen wird erst nach der Runde am Feuer: ' + g.S().clock.toFixed(2));
  assert.ok(g.S().agents.every(a => !a.duty), 'kein Sonderauftrag bleibt hängen');
  let worked = false;
  assert.ok(g.run(400, () => { if (!g.Sim.isNight()) return true; if (g.S().agents.some(a => WORK.test(a.status) || !a.asleep)) worked = true; late = Math.max(late, g.Sim.komfort.gathering()); return false; }) >= 0);
  assert.equal(worked, false, 'die Nachtruhe bleibt erhalten'); assert.equal(late, 0);
  const b0 = g.Sim.stat('produced.bretter'), m0 = g.Sim.stat('produced.milch');
  assert.ok(g.run(200, () => g.Sim.stat('produced.bretter') > b0 && g.Sim.stat('produced.milch') > m0) >= 0, 'am Morgen wird wieder gearbeitet');
});

test('Feuerstelle: wird sie abgerissen oder geht sie aus, gehen die Leute schlafen', () => {
  const g = boot(Object.assign({}, ALM, { clock: 20.9 }));
  const f = g.put('feuerstelle', 2, 10);
  assert.ok(g.run(120, () => g.Sim.komfort.gathering() >= 3) >= 0);
  assert.equal(g.Sim.demolish(f.id), true);
  assert.equal(g.Sim.komfort.fireLit(), false);
  assert.ok(g.run(120, () => g.S().agents.every(a => a.asleep)) >= 0, g.S().agents.map(a => a.status).join(' | '));
  assert.ok(g.S().agents.every(a => !a.duty));
});

test('Spielstand: Speichern und Laden mitten in der Nacht (Feuer brennt, Kühe drin, Leute am Feuer)', () => {
  const g = boot(Object.assign({}, ALM, { clock: 20.9 }));
  g.put('feuerstelle', 2, 10); g.put('wetterhahn', 10, 10);
  assert.ok(g.run(200, () => g.Sim.isNight() && g.Sim.cowsSheltered() && g.Sim.komfort.gathering() >= 2) >= 0);
  const json = g.Sim.serialize(), burned = g.Sim.stat('burned.bretter');
  const h = boot(ALM, 7);                    // frische Instanz, anderer Zufall
  h.Sim.load(json);
  const K = h.Sim.komfort, s1 = stalls(h)[0];
  assert.equal(K.fireLit(), true); assert.equal(K.fires().length, 1);
  assert.equal(h.Sim.cowsSheltered(), true); assert.equal(K.autoIn(s1.id), 'nacht');
  assert.ok(K.gathering() >= 2);
  h.run(2); assert.equal(h.Sim.stat('burned.bretter'), burned, 'das Laden verbrennt kein zusätzliches Holz');
  assert.ok(h.run(200, () => h.S().agents.every(a => a.asleep)) >= 0, 'nach dem Laden gehen alle schlafen');
  assert.ok(h.run(400, () => !h.Sim.isNight()) >= 0); h.run(1);
  assert.equal(K.fireLit(), false);
  assert.ok(h.run(60, () => h.Sim.cowsGrazing()) >= 0, 'morgens kommen die Kühe wieder heraus');
  const m0 = h.Sim.stat('produced.milch');
  assert.ok(h.run(200, () => h.Sim.stat('produced.milch') > m0) >= 0);
  const again = h.Sim.serialize(); h.Sim.load(again); h.run(30);
});

test('Spielstand: alte Stände ohne Komfort-Felder werden ergänzt', () => {
  const g = boot(Object.assign({}, ALM, { clock: 20.9 }));
  const old = JSON.parse(g.Sim.serialize());
  delete old.komfort; for (const b of old.buildings) { delete b.auto; delete b.autoOff; }
  g.Sim.load(old);
  assert.ok(g.S().komfort); assert.equal(stalls(g)[0].auto, '');
  g.Sim.load(g.Sim.serialize());             // Migration ist mehrfach aufrufbar
  assert.ok(g.run(200, () => g.Sim.isNight() && g.Sim.cowsSheltered()) >= 0);
});

test('Titelbild: bei angehaltener Uhr brennt nichts und niemand wird eingetrieben', () => {
  const g = boot(Object.assign({}, ALM, { clock: 23, frozenClock: true, mode: 'menu' }));
  const f = g.put('feuerstelle', 2, 10); g.put('wetterhahn', 10, 10);
  g.run(30);
  assert.equal(f.lit, false); assert.equal(g.Sim.cowsSheltered(), false); assert.equal(g.Sim.komfort.gathering(), 0);
  assert.equal(g.Sim.stat('burned.bretter'), 0); assert.equal(g.toasts.length, 0);
});
