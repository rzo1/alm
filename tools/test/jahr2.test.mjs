// Realismus rund um den Jahreslauf (src/2a_jahr.js): Heu und Winterfütterung, Almabtrieb, Verderb,
// Tageslänge, Holunder und Preise nach Jahreszeit. Den Kern-Jahreslauf prüft jahr.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';

// Mission mit laufendem Jahr, aber ohne Zufallsereignisse und Markttage (mode bleibt 'tutorial')
const year = (extra, seed) => boot(Object.assign({}, ALM, { seasons: true }, extra), seed);
const without = (...types) => ALM.buildings.filter(b => !types.includes(b.type));
const stadel = g => g.S().buildings.find(b => b.type === 'heustadel');
const stall = g => g.S().buildings.find(b => b.type === 'stall');
const allIn = g => g.S().cows.length > 0 && g.S().cows.every(c => c.state === 'inStall');
const holdSeason = g => { g.S().seasonDay = 0; };
const nextDay = g => { const d = g.S().day; assert.ok(g.run(1500, () => { holdSeason(g); return g.S().day > d; }) >= 0); };
const idx = (g, re) => g.toasts.findIndex(t => re.test(t));

test('Mahder: füllt im Sommer den Stadel – nachts und im Winter nicht', () => {
  const g = year();
  assert.equal(g.S().res.heu, g.BALANCE.jahr.hayStart, 'der alte Stadel ist zu Beginn nicht leer');
  assert.ok(g.run(20, () => !!stadel(g).worker) >= 0, 'ein freier Knecht wird Mahder');
  const m = g.Sim.getA(stadel(g).worker);
  let mowed = false;
  assert.ok(g.run(300, () => { if (m.anim === 'mow') mowed = true; return g.Sim.stat('produced.heu') >= 4; }) >= 0, 'es kommt Heu herein');
  assert.ok(mowed, 'er mäht sichtbar auf der Wiese');
  assert.equal(g.S().res.heu, g.BALANCE.jahr.hayStart + g.Sim.stat('produced.heu'));
  // Nacht
  g.S().clock = 22; g.run(40); const night = g.Sim.stat('produced.heu');
  assert.ok(g.Sim.isNight()); g.run(25); assert.ok(g.Sim.isNight());
  assert.equal(g.Sim.stat('produced.heu'), night, 'nachts wird nicht gemäht');
  assert.ok(m.asleep);
  // Winter
  g.S().clock = 9; g.Sim.jahr.setSeason('winter'); g.run(40);
  const w = g.Sim.stat('produced.heu');
  assert.equal(stadel(g).worker, null, 'im Winter wird der Mahder frei');
  g.run(150); assert.equal(g.Sim.stat('produced.heu'), w, 'im Winter wird nicht gemäht');
  g.Sim.jahr.setSeason('fruehling');
  assert.ok(g.run(20, () => !!stadel(g).worker) >= 0, 'im Frühling geht es wieder los');
});

test('Mahder: bei Regen und vollem Stadel bleibt die Sense stehen; die Mahd lässt sich abschalten', () => {
  const g = year();
  g.run(20); g.S().res.heu = g.Sim.jahr.hay().cap;
  g.run(60); const full = g.Sim.stat('produced.heu');
  g.run(120); assert.equal(g.Sim.stat('produced.heu'), full); assert.equal(g.S().res.heu, g.Sim.jahr.hay().cap, 'der Stadel fasst nur eine begrenzte Menge');
  g.S().res.heu = 0; g.Sim.setWeather('rain', 1e9); g.run(60); const wet = g.Sim.stat('produced.heu');
  g.run(120); assert.equal(g.Sim.stat('produced.heu'), wet, 'nasses Gras gibt kein Heu');
  g.Sim.setWeather('clear', 1e9);
  assert.ok(g.run(200, () => g.Sim.stat('produced.heu') > wet) >= 0);
  g.Sim.jahr.setMow(stadel(g).id, false); g.run(3);
  assert.equal(stadel(g).worker, null);
  g.Sim.jahr.setMow(stadel(g).id, true);
  assert.ok(g.run(20, () => !!stadel(g).worker) >= 0);
});

test('Mahder: ist nachrangig – erst wenn alle Stellen besetzt sind, und er weicht, wenn anderswo jemand fehlt', () => {
  const e = boot(); e.Sim.newGame(e.MISSIONS.endlos);
  const hf = e.put('holzfaeller', -36, -6);
  e.run(15);
  assert.ok(hf.worker, 'Sepp wird Holzknecht, nicht Mahder'); assert.ok(!stadel(e).worker);
  const g = year();
  assert.ok(g.run(20, () => !!stadel(g).worker) >= 0);
  const a = g.put('holzfaeller', -50, 10), b = g.put('holzfaeller', -55, 25);
  assert.ok(g.run(30, () => a.worker && b.worker) >= 0, 'beide neuen Stellen werden besetzt');
  assert.ok(!stadel(g).worker, 'dafür gibt der Mahder die Sense ab');
  // zweiter Stadel: baubar, mehr Platz, eigener Mahder
  assert.ok(g.BUILD_ORDER.includes('heuschober') && g.BUILDINGS.heuschober.cost);
  const cap = g.Sim.jahr.hay().cap; g.put('heuschober', -30, 40);
  assert.equal(g.Sim.jahr.hay().cap, cap + g.BUILDINGS.heuschober.hay);
});

test('Winter: die Kühe stehen im Stall, fressen Heu und geben mit Heu weiter Milch; im Frühling geht es wieder hinaus', () => {
  const g = year(); g.S().res.heu = 60;
  g.run(10); g.Sim.jahr.setSeason('winter'); g.S().clock = 8;
  assert.ok(g.run(200, () => allIn(g)) >= 0, 'alle Kühe gehen in den Stall');
  assert.equal(g.Sim.komfort.autoIn(stall(g).id), 'winter');
  assert.equal(stall(g).shelter, false, 'der Handbefehl des Spielers bleibt unberührt');
  const h0 = g.S().res.heu, m0 = g.Sim.stat('produced.milch');
  assert.ok(g.run(400, () => { holdSeason(g); return g.Sim.stat('produced.milch') > m0; }) >= 0, 'der Hirte melkt im Stall');
  assert.ok(g.S().res.heu < h0, 'die Kühe fressen Heu');
  assert.equal(g.Sim.jahr.hungry().length, 0);
  // der Spieler kann sie nicht auf die verschneite Weide lassen
  g.Sim.setShelter(stall(g).id, true); g.Sim.setShelter(stall(g).id, false);
  assert.ok(g.run(120, () => allIn(g)) >= 0); g.run(20); assert.ok(allIn(g));
  assert.ok(g.toasts.some(t => /Im Winter bleibt das Vieh im Stall/.test(t)));
  // ein Tag kostet je Kuh hayPerCowDay
  const d0 = g.S().res.heu; nextDay(g); nextDay(g);
  const used = d0 - g.S().res.heu, per = g.S().cows.length * g.BALANCE.jahr.hayPerCowDay;
  assert.ok(used > per * 0.9 && used < per * 2.1, `Verbrauch in ein bis zwei Tagen: ${used.toFixed(1)}`);
  g.S().clock = 9; g.Sim.jahr.setSeason('fruehling');
  assert.ok(g.run(200, () => g.Sim.cowsGrazing()) >= 0, 'im Frühling lässt der Hirte sie wieder aus');
});

test('Winter ohne Heu: erst keine Milch, dann Warnung, dann verenden die Kühe – gemeldet als cow:died, bevor sie verschwinden', () => {
  const g = year(); g.S().res.heu = 0; g.Sim.jahr.setMow(stadel(g).id, false);
  const stages = [], died = [];
  g.Bus.on('jahr:hay', s => stages.push(s));
  g.Bus.on('cow:died', (c, why) => died.push([c.name, why, g.S().cows.includes(c), g.S().day]));
  g.run(5); g.Sim.jahr.setSeason('winter'); g.S().clock = 8; const day0 = g.S().day;
  assert.ok(g.run(200, () => allIn(g)) >= 0);
  g.run(30); const milk = g.S().cows.map(c => c.milk).join(), prod = g.Sim.stat('produced.milch');
  g.run(200);
  assert.equal(g.S().cows.map(c => c.milk).join(), milk, 'ohne Heu wächst kein Euter');
  assert.ok(g.Sim.stat('produced.milch') - prod <= 5, 'höchstens die Reste werden noch gemolken');
  assert.ok(idx(g, /Das Heu ist aus/) >= 0);
  assert.equal(g.S().cows.length, 5, 'zunächst stirbt niemand');
  assert.ok(g.run(6000, () => { holdSeason(g); return g.S().cows.length < 5; }) >= 0, 'schließlich verendet eine Kuh');
  assert.ok(idx(g, /Das Heu ist aus/) < idx(g, /magern ab/) && idx(g, /magern ab/) < idx(g, /verhungert/), 'Warnungen kommen der Reihe nach');
  assert.deepEqual(stages.slice(0, 2), [1, 2]);
  assert.equal(died[0][1], 'hunger'); assert.equal(died[0][2], true, 'beim Ereignis ist das Tier noch da');
  assert.ok(died[0][3] - day0 >= 1, `Vorlauf von mindestens einem Tag (Tag ${died[0][3] - day0})`);
  assert.equal(g.Sim.stat('jahr.starved'), 5 - g.S().cows.length);
  // kommt Heu, erholen sich die übrigen
  g.S().res.heu = 60; const left = g.S().cows.length;
  nextDay(g); nextDay(g);
  assert.equal(g.S().cows.length, left); assert.equal(g.Sim.jahr.hungry().length, 0); assert.equal(stages[stages.length - 1], 0);
});

test('Winter: vor dem Hunger wird gewarnt – im Herbst, zu Winterbeginn und wenn das Heu zur Neige geht', () => {
  const g = year(); g.Sim.jahr.setMow(stadel(g).id, false); g.S().res.heu = 20; g.run(3);
  g.Sim.jahr.setSeason('herbst');
  assert.ok(g.toasts.some(t => /Herbst: Im Stadel liegen 20 Heu.*etwa 45/.test(t)), g.toasts.join(' | '));
  g.Sim.jahr.setSeason('winter');
  assert.ok(g.toasts.some(t => /reicht nur für etwa 1 Tag/.test(t)));
  assert.ok(g.run(1500, () => idx(g, /geht zur Neige/) >= 0) >= 0);
  assert.equal(idx(g, /Das Heu ist aus/), -1, 'die Warnung kommt, bevor es aus ist');
});

test('Almabtrieb im Herbst, Almauftrieb im Frühling (mit Kalb); im Tal brauchen die Kühe kein Heu', () => {
  const g = year(); g.run(5);
  assert.ok(g.Sim.jahr.abtriebBlock(), 'im Sommer gibt es keinen Almabtrieb'); assert.equal(g.Sim.jahr.abtrieb(), 0);
  g.Sim.jahr.setSeason('herbst'); g.S().clock = 9;
  assert.equal(g.Sim.jahr.abtriebBlock(), '');
  const names = g.S().cows.map(c => c.name).sort(), ids = g.S().cows.map(c => c.id).sort();
  let left = 0; g.Bus.on('cow:left', () => left++);
  // der Talbauer nimmt Kostgeld je Kuh; ohne Geld kein Abtrieb
  const cost = g.Sim.jahr.abtriebCost(); assert.equal(cost, 5 * g.BALANCE.jahr.abtriebCost);
  const kasse = g.S().res.taler; g.S().res.taler = cost - 1;
  assert.match(g.Sim.jahr.abtriebBlock(), /kostet/); assert.equal(g.Sim.jahr.abtrieb(), 0);
  g.S().res.taler = kasse + cost;
  assert.equal(g.Sim.jahr.abtrieb(), 5);
  assert.equal(g.S().res.taler, kasse, 'das Kostgeld ist bezahlt');
  assert.ok(g.S().cows.every(c => c.abtrieb && c.state === 'path'), 'die Herde zieht los');
  assert.ok(g.S().festBoost >= g.BALANCE.jahr.festAbtrieb, 'es wird gefeiert');
  assert.ok(g.Sim.jahr.abtriebBlock());
  let south = 0;
  assert.ok(g.run(400, () => { holdSeason(g); for (const c of g.S().cows) south = Math.max(south, c.z); return g.S().cows.length === 0; }) >= 0, 'alle kommen im Tal an');
  assert.ok(south > 100, 'sie gehen den Saumpfad hinunter');
  assert.equal(left, 5); assert.equal(g.Sim.jahr.inValley().length, 5);
  assert.ok(g.toasts.some(t => /im Tal angekommen/.test(t)));
  g.Sim.jahr.setSeason('winter'); const h = g.S().res.heu;
  nextDay(g); nextDay(g);
  assert.equal(g.S().res.heu, h, 'ohne Kühe wird kein Heu gefressen');
  assert.equal(g.Sim.jahr.auftrieb(), 0, 'im Winter ist der Pfad verschneit');
  assert.equal(g.toasts.filter(t => /Heu ist aus|verhungert/.test(t)).length, 0);
  g.S().clock = 8; g.Sim.jahr.setSeason('fruehling');   // der Auftrieb kommt von selbst
  assert.equal(g.Sim.jahr.inValley().length, 0);
  assert.equal(g.S().cows.length, 6, 'fünf Kühe und ein Kalb');
  assert.deepEqual(g.S().cows.map(c => c.id).filter(i => ids.includes(i)).sort(), ids);
  assert.ok(names.every(n => g.S().cows.some(c => c.name === n)));
  assert.equal(new Set(g.S().cows.map(c => c.name)).size, 6);
  assert.ok(g.S().cows.every(c => c.stall === stall(g).id && !c.abtrieb));
  assert.ok(g.run(500, () => g.S().cows.every(c => c.state === 'graze')) >= 0, 'sie steigen wieder auf die Weide');
  assert.ok(g.run(600, () => g.Sim.stat('produced.milch') > 0) >= 0, 'und geben wieder Milch');
});

test('Almabtrieb: Abendtrieb und Glocke halten die Herde nicht auf', () => {
  const g = year(); g.run(5); g.Sim.jahr.setSeason('herbst'); g.S().clock = 19.7;
  assert.equal(g.Sim.jahr.abtrieb(), 5);
  g.run(5); g.Sim.setShelter(stall(g).id, true);
  assert.ok(g.run(600, () => { holdSeason(g); return g.S().cows.length === 0; }) >= 0);
  assert.equal(g.Sim.jahr.inValley().length, 5);
});

// Vorratskammer ohne Betrieb: ein Bewohner isst vom reichlichen Proviant, alles andere bleibt liegen
const larder = (res, extra) => boot(Object.assign({ clock: 8, weather: 'clear', seasons: true, res: Object.assign({ proviant: 5000 }, res), buildings: [{ type: 'almhaus', x: -8, z: -3, rot: 0 }], agents: [{ name: 'Vroni', look: 'vroni', x: -5, z: 6 }], ration: 1 }, extra));
const until = (g, day) => { while (g.S().day < day) nextDay(g); };

test('Verderb: gehortete Milch verdirbt nach etwa einem Tag, Käse nie; der Spieler erfährt es', () => {
  const g = larder({ milch: 40, kaese: 12, bergkaese: 7, sirup: 9, mehl: 5 });
  const spoiled = []; g.Bus.on('spoiled', (k, n) => spoiled.push([k, n]));
  g.run(300);
  assert.equal(g.S().res.milch, 40, 'am ersten Tag ist die Milch noch gut');
  const info = g.Sim.jahr.spoilage().find(e => e.res === 'milch');
  assert.ok(info && info.left > 5 && info.left < 20, `Restzeit in Stunden: ${info && info.left}`);
  until(g, 3);
  assert.ok(g.S().res.milch < 20, `nach zwei Tagen ist der Großteil hin: ${g.S().res.milch}`);
  assert.equal(g.Sim.stat('spoiled.milch'), 40 - g.S().res.milch);
  assert.ok(spoiled.length && spoiled.every(s => s[0] === 'milch'));
  assert.equal(g.toasts.filter(t => /Milch.*verdorben!/.test(t)).length, 1, 'eine Meldung beim ersten Verlust');
  assert.ok(g.toasts.some(t => /Verdorben seit gestern: \d+ Milch/.test(t)), 'danach eine Tagesbilanz');
  until(g, 6);
  assert.deepEqual([g.S().res.kaese, g.S().res.bergkaese, g.S().res.sirup, g.S().res.mehl], [12, 7, 9, 5], 'Käse, Sirup und Mehl halten');
  assert.ok(g.S().res.milch <= 1);
});

test('Verderb: im Winter hält die Kälte alles deutlich länger frisch; Eier, Fisch und Wild halten länger als Milch', () => {
  const s = larder({ milch: 40 }), w = larder({ milch: 40 }); w.Sim.jahr.setSeason('winter');
  until(s, 3); until(w, 3);
  assert.equal(w.S().res.milch, 40, 'nach zwei Wintertagen ist noch alles da');
  assert.ok(s.S().res.milch < 20);
  until(w, 6);
  assert.ok(w.S().res.milch < 40 && w.S().res.milch > s.S().res.milch, `auch im Winter hält sie nicht ewig: ${w.S().res.milch}`);
  assert.equal(s.RES.milch.perish, s.BALANCE.dayLength);
  assert.ok(s.RES.forelle.perish >= 2 * s.BALANCE.dayLength && s.RES.wildbret.perish >= s.RES.forelle.perish && s.RES.ei.perish === 2160);
  const f = larder({ milch: 30, forelle: 30, ei: 30 });
  until(f, 3);
  assert.ok(f.S().res.milch < 20); assert.equal(f.S().res.forelle, 30); assert.equal(f.S().res.ei, 30);
  until(f, 7);
  assert.ok(f.S().res.forelle < 20 && f.S().res.ei < 25, `Forelle ${f.S().res.forelle}, Eier ${f.S().res.ei}`);
});

test('Verderb: durchlaufende Produktion (Milch → Käse binnen Stunden) verliert so gut wie nichts', () => {
  const g = year();
  until(g, 4);
  assert.ok(g.Sim.stat('produced.milch') > 25, `Milch erzeugt: ${g.Sim.stat('produced.milch')}`);
  assert.ok(g.Sim.stat('produced.kaese') > 8);
  assert.ok(g.Sim.stat('spoiled.milch') <= 1, `verdorben: ${g.Sim.stat('spoiled.milch')}`);
  assert.equal(g.toasts.filter(t => /verdorben/i.test(t)).length, g.Sim.stat('spoiled.milch') ? 1 : 0);
});

test('Verderb: die Milchmenge je Stall bleibt stimmig (nie mehr als der Gesamtvorrat)', () => {
  const g = year({ buildings: without('sennerei') });
  let ok = true, worst = 0;
  const check = () => { const sum = g.S().buildings.reduce((s, b) => s + (b.milk || 0), 0); if (sum > g.S().res.milch + 1e-9) { ok = false; worst = Math.max(worst, sum - g.S().res.milch); } return false; };
  for (let d = 0; d < 4; d++) { const day = g.S().day; g.run(1500, () => { check(); return g.S().day > day; }); }
  assert.ok(g.Sim.stat('spoiled.milch') > 5, `gehortete Stallmilch verdirbt: ${g.Sim.stat('spoiled.milch')}`);
  assert.ok(stall(g).milk > 0);
  assert.ok(ok, `Milch im Stall über dem Vorrat: ${worst}`);
});

test('Tutorial-Modus bleibt unberührt: kein Verderb, kein Heu-Zwang, kein Mahder, alte Arbeitszeiten', () => {
  const g = boot(Object.assign({}, ALM, { buildings: without('sennerei'), res: { taler: 100, bretter: 60, proviant: 5000, milch: 40, ei: 20 } }));
  assert.equal(g.Sim.jahr.active(), false);
  const st = stadel(g);
  for (let d = 0; d < 3; d++) { const day = g.S().day; g.run(1500, () => g.S().day > day); }
  assert.equal(st.worker, null); assert.equal(g.S().res.heu, 0); assert.equal(g.Sim.stat('produced.heu'), 0);
  assert.ok(g.S().res.milch >= 40, 'nichts verdirbt'); assert.equal(g.S().res.ei, 20);
  assert.equal(Object.keys(g.S().stats).filter(k => k.startsWith('spoiled.')).length, 0);
  assert.deepEqual(g.Sim.jahr.spoilage(), []);
  assert.equal(g.S().season, 'sommer'); assert.equal(g.S().cows.length, 5);
  assert.equal(g.toasts.filter(t => /Heu|verdorben|Mahder|Winter/.test(t)).length, 0, g.toasts.join(' | '));
  assert.deepEqual([g.Sim.nightTo(), g.Sim.nightFrom()], [g.BALANCE.nightTo, g.BALANCE.nightFrom]);
  // selbst mitten im „Winter“ ohne Jahreslauf: keine Stallpflicht, kein Hunger
  g.S().season = 'winter'; g.S().clock = 9; g.run(120);
  assert.equal(g.Sim.komfort.autoIn(stall(g).id), ''); assert.equal(g.Sim.jahr.hungry().length, 0); assert.ok(g.Sim.cowsGrazing());
  assert.ok(g.Sim.jahr.abtriebBlock());
  // der Händler rechnet ohne Jahreszeit
  g.Sim.spawnTrader(); assert.equal(g.S().trader.buy, undefined); assert.equal(g.Sim.buyPrice('proviant'), g.BALANCE.buy.proviant);
});

test('Tageslänge: lange Sommertage, kurze Wintertage – Nachtruhe und Abendtrieb folgen der Jahreszeit', () => {
  const g = year(); g.run(5);
  const at = (season, clock) => { g.S().season = season; g.S().clock = clock; return g.Sim.isNight(); };
  assert.equal(at('sommer', 21.2), false); assert.equal(at('sommer', 21.7), true); assert.equal(at('sommer', 4.7), false);
  assert.equal(at('winter', 19), true); assert.equal(at('winter', 6.5), true); assert.equal(at('winter', 7.2), false);
  assert.equal(at('herbst', 20.2), true); assert.equal(at('fruehling', 20.2), false);
  const len = k => { const s = g.SEASONS[k]; return s.nightFrom - s.nightTo; };
  assert.ok(len('sommer') > len('fruehling') && len('fruehling') > len('herbst') && len('herbst') > len('winter') + 2);
  // gemessen: Arbeitssekunden eines ganzen Tages
  const workday = season => {
    const h = year(); h.S().res.heu = 60; h.Sim.jahr.setSeason(season); h.S().clock = 0.01; h.run(1);
    let awake = 0; const day = h.S().day;
    h.run(2000, () => { h.S().seasonDay = 0; if (!h.Sim.isNight()) awake += 1 / 30; return h.S().day > day; });
    return awake;
  };
  const so = workday('sommer'), wi = workday('winter');
  assert.ok(wi < so * 0.75, `Winter ${wi.toFixed(0)} s, Sommer ${so.toFixed(0)} s Tagwerk`);
  // Abendtrieb: im Herbst schon um acht
  const a = year(); a.run(5); a.Sim.jahr.setSeason('herbst'); a.S().clock = 19.9;
  a.run(15); assert.ok(a.S().clock < 20.9 && a.Sim.isNight());
  assert.equal(a.Sim.komfort.autoIn(a.S().buildings.find(b => b.type === 'stall').id), 'nacht', 'der Hirte treibt schon vor der alten Feierabendzeit ein');
  assert.ok(a.run(120, () => a.Sim.cowsSheltered()) >= 0);
  assert.deepEqual(a.Sim.jahr.sun(), [a.SEASONS.herbst.nightTo, a.SEASONS.herbst.nightFrom]);
});

test('Holunder: Blüte im Frühling, wenig im Hochsommer, Beeren im Herbst – ohne Jahreslauf wie bisher', () => {
  const regrow = (season, seasons) => {
    const g = boot(Object.assign({}, ALM, { seasons, buildings: without('sudhuette') }));
    g.S().season = season; g.S().bushes[0].n = 0; g.S().bushes[0].t = 0;
    return g.run(400, () => { g.S().seasonDay = 0; return g.S().bushes[0].n >= 1; });
  };
  const fr = regrow('fruehling', true), so = regrow('sommer', true), he = regrow('herbst', true), wi = regrow('winter', true), tut = regrow('sommer', false);
  assert.ok(Math.abs(fr - 28) < 1, `Frühling: ${fr}`); assert.ok(so > fr * 1.9, `Sommer: ${so}`);
  assert.ok(he < fr * 1.1 && he > 0, `Herbst: ${he}`); assert.equal(wi, -1, 'im Winter wächst nichts');
  assert.ok(Math.abs(tut - 28) < 1, `ohne Jahreslauf: ${tut}`);
});

test('Preise: im Frühjahr zahlt der Händler mehr für Käse, im Herbst kostet Proviant mehr', () => {
  const trader = (season, seasons) => { const g = boot(Object.assign({}, ALM, { seasons }), 7); g.S().season = season; g.Sim.spawnTrader(); return g; };
  const base = trader('sommer', false), fr = trader('fruehling', true), he = trader('herbst', true);
  assert.ok(fr.S().trader.prices.kaese > base.S().trader.prices.kaese && fr.S().trader.prices.bergkaese > base.S().trader.prices.bergkaese);
  assert.equal(fr.S().trader.prices.sirup, base.S().trader.prices.sirup, 'der Rest bleibt gleich');
  assert.ok(he.S().trader.prices.sirup >= base.S().trader.prices.sirup);
  assert.equal(base.Sim.buyPrice('proviant'), 2); assert.equal(he.Sim.buyPrice('proviant'), 3);
  he.S().trader.state = 'waiting'; const t0 = he.S().res.taler, p0 = he.S().res.proviant;
  assert.equal(he.Sim.buy('proviant', 4), 4);
  assert.equal(he.S().res.taler, t0 - 12); assert.equal(he.S().res.proviant, p0 + 4);
});

test('Speichern/Laden: Heu, Hunger, Herde im Tal und Verderb überstehen den Spielstand', () => {
  const g = year({ res: { taler: 100, bretter: 60, proviant: 5000, milch: 30 } }); g.run(5);
  g.Sim.jahr.setSeason('herbst'); g.S().clock = 9; g.Sim.jahr.abtrieb();
  assert.ok(g.run(400, () => { holdSeason(g); return g.S().cows.length === 0; }) >= 0);
  nextDay(g);
  const json = g.Sim.serialize(), heu = g.S().res.heu, age = g.S().jahr.age.milch;
  assert.ok(age > 0);
  g.Sim.load(json);
  assert.equal(g.Sim.serialize(), json, 'Laden verändert nichts');
  assert.equal(g.S().res.heu, heu); assert.equal(g.Sim.jahr.inValley().length, 5); assert.equal(g.S().jahr.age.milch, age);
  g.Sim.jahr.setSeason('fruehling');
  assert.equal(g.S().cows.length, 6);
  // mitten im Abtrieb und mit hungrigen Kühen
  const h = year(); h.S().res.heu = 0; h.Sim.jahr.setMow(stadel(h).id, false); h.run(5); h.Sim.jahr.setSeason('winter'); h.S().clock = 8;
  assert.ok(h.run(1500, () => { holdSeason(h); return h.Sim.jahr.hungry().length === 5 && h.S().jahr.stage === 1; }) >= 0);
  const hunger = h.S().cows.map(c => c.hunger);
  h.Sim.load(h.Sim.serialize());
  assert.deepEqual(h.S().cows.map(c => c.hunger), hunger); assert.equal(h.S().jahr.stage, 1);
  h.run(60); assert.ok(h.S().cows[0].hunger > hunger[0], 'der Hunger läuft nach dem Laden weiter');
  const t = year(); t.run(5); t.Sim.jahr.setSeason('herbst'); t.S().clock = 9; t.Sim.jahr.abtrieb(); t.run(20);
  t.Sim.load(t.Sim.serialize());
  assert.ok(t.run(400, () => { holdSeason(t); return t.S().cows.length === 0; }) >= 0, 'die Herde zieht nach dem Laden weiter');
});

test('Alte Spielstände: Heu und Zustand werden nachgetragen, der erste Winter ist zu schaffen', () => {
  const g = boot(Object.assign({}, ALM, { mode: 'endless', seasons: true, res: { taler: 100, bretter: 400, proviant: 5000, milch: 10 } }));
  g.run(30);
  const old = JSON.parse(g.Sim.serialize());
  delete old.jahr; delete old.res.heu; for (const c of old.cows) { delete c.hunger; delete c.abtrieb; }
  for (const b of old.buildings) { delete b.mow; if (b.type === 'heustadel') b.worker = null; }
  for (const a of old.agents) if (a.job === old.buildings.find(b => b.type === 'heustadel').id) { a.job = null; a.plan = []; }
  g.Sim.load(old);
  const S = g.S();
  assert.ok(S.jahr && Array.isArray(S.jahr.tal) && S.jahr.age && S.jahr.lost);
  assert.ok(S.res.heu >= 5 * g.BALANCE.jahr.hayPerCowDay * g.SEASONS.winter.days, `Heu reicht für den ersten Winter: ${S.res.heu}`);
  assert.ok(S.res.heu <= g.Sim.jahr.hay().cap);
  g.Sim.load(g.Sim.serialize()); assert.equal(g.S().res.heu, S.res.heu, 'mehrfaches Laden gibt kein Heu dazu');
  g.run(60);
  // Stand eines Tutorials (ohne Jahreslauf): bekommt kein Heu geschenkt und keinen Mahder
  const t = boot(ALM); t.run(10); const o2 = JSON.parse(t.Sim.serialize()); delete o2.jahr; delete o2.res.heu;
  t.Sim.load(o2); t.run(30);
  assert.equal(t.S().res.heu, 0); assert.equal(stadel(t).worker, null);
  // geht ein Tutorial ins Endlosspiel über, beginnt das Jahr samt Mahd
  t.Sim.goEndless();
  assert.ok(t.run(30, () => !!stadel(t).worker) >= 0);
});
