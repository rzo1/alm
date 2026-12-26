// Streifen (Patrouillen) des Kampfmoduls: Sim.kampf.patrol
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, ALM } from './harness.mjs';
const holzer = a => a.g === 'f' ? 'Holzfällerin' : 'Holzknecht';   // Berufsbezeichnung je nach Person

const start = extra => Object.assign({}, ALM, extra);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const knechte = g => g.S().agents.filter(a => a.base === 'knecht');
const at = (a, p) => Math.hypot(a.x - p[0], a.z - p[1]) < 1.6;
// offene Wiese südlich des Almhauses
const SQ = [[-14, 30], [2, 30], [2, 44], [-14, 44]];
// Reihenfolge, in der ein Bewohner die Wegpunkte erreicht
function visits(g, a, p, sec) {
  const seen = []; let last = -1;
  g.run(sec, () => { const i = p.pts.findIndex(q => at(a, q)); if (i >= 0 && i !== last) { seen.push(i); last = i; } else if (i < 0) last = -1; return false; });
  return seen;
}

test('Streife: geht die Punkte der Reihe nach ab – im Rundgang und hin und zurück – mit Halt und Umschau', () => {
  const g = boot(start({ clock: 9 })), kf = g.Sim.kampf, a = knechte(g)[0];
  g.run(3);
  const ev = []; g.Bus.on('kampf:patrol', (p, what) => ev.push(what));
  assert.equal(kf.patrol.set([a.id], [[0, 0]]), null, 'ein Punkt ist kein Weg');
  const p = kf.patrol.set([a.id], SQ, { loop: true, name: 'Südwiese' });
  assert.ok(p && p.pts.length === 4 && p.loop && p.name === 'Südwiese'); assert.ok(ev.includes('set'));
  assert.ok(kf.isWehr(a), 'wer auf Streife geht, ist aufgeboten'); assert.equal(kf.patrol.of(a), p); assert.equal(kf.patrol.list().length, 1);
  assert.equal(g.Sim.stat('kampf.streifen'), 1);
  let halt = false, walk = false;
  g.Bus.on('toast', () => {});
  const seen = [];
  let last = -1;
  g.run(150, () => { if (a.status === 'Hält Umschau') halt = true; if (/Geht Streife/.test(a.status)) walk = true; const i = p.pts.findIndex(q => at(a, q)); if (i >= 0 && i !== last) { seen.push(i); last = i; } else if (i < 0) last = -1; return seen.length >= 7; });
  assert.deepEqual(seen.slice(0, 7), [0, 1, 2, 3, 0, 1, 2], 'Rundgang: ' + seen);
  assert.ok(halt && walk, 'unterwegs „Geht Streife“, an den Punkten „Hält Umschau“');
  // hin und zurück
  assert.equal(kf.patrol.update(p.id, { loop: false }), true);
  const s2 = visits(g, a, p, 200).slice(0, 8), txt = s2.join('');
  assert.ok(/0123210|1232101|2321012|3210123|1012321|2101232|3212101/.test(txt) || /3210/.test(txt) && /0123/.test(txt), 'hin und zurück: ' + txt);
  assert.ok(!/30|03/.test(txt), 'kein Sprung vom letzten zum ersten Punkt: ' + txt);
  // ein anderer Befehl beendet die Streife für ihn
  kf.order([a.id], { hold: true });
  assert.equal(kf.patrol.of(a), null); assert.ok(kf.isWehr(a)); assert.equal(p.members.length, 0);
  assert.equal(kf.patrol.list().length, 1, 'der Weg bleibt als Streife bestehen und lässt sich neu besetzen');
  assert.equal(kf.patrol.assign(p.id, [a.id]), 1); assert.equal(kf.patrol.of(a), p);
  assert.equal(kf.patrol.clear(p.id), 1); assert.equal(kf.patrol.list().length, 0); assert.ok(kf.isWehr(a), 'aufgelöst – die Leute bleiben aufgeboten');
});

test('Streife: mehrere Leute verteilen sich über den Weg', () => {
  const g = boot(start({ clock: 9 })), kf = g.Sim.kampf, ks = knechte(g).slice(0, 3);
  g.run(3);
  const p = kf.patrol.set(ks.map(a => a.id), SQ.concat([[-22, 37]]), { loop: true });
  assert.equal(p.members.length, 3);
  assert.equal(new Set(p.members.map(m => m.i)).size, 3, 'jeder beginnt an einem anderen Wegpunkt: ' + p.members.map(m => m.i));
  g.run(60);
  let min = 1e9; for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) min = Math.min(min, dist(ks[i], ks[j]));
  assert.ok(min > 6, 'sie gehen nicht im Pulk: ' + min.toFixed(1));
});

test('Streife entdeckt Feinde: Meldung, Angriff und Rückkehr auf den Weg – Späher melden nur', () => {
  for (const scout of [false, true]) {
    const g = boot(start({ clock: 9 })), kf = g.Sim.kampf, a = knechte(g)[0];
    g.run(3); a.x = -14; a.z = 30; a.plan = [];
    const p = kf.patrol.set([a.id], SQ, { loop: true, scout });
    const ev = []; g.Bus.on('kampf:sighting', (who, f, pat) => ev.push([who.id, f && f.kind, pat.id]));
    g.run(4);
    const [w] = kf.spawn('wolf', 1, { x: a.x + 20, z: a.z + 6, quiet: true }); w.state = 'eat'; w.t = 1e6;   // bleibt, wo er ist
    assert.ok(g.run(5, () => ev.length > 0) >= 0, 'die Streife meldet den Wolf');
    assert.deepEqual(ev[0], [a.id, 'wolf', p.id]); assert.equal(g.Sim.stat('kampf.sichtungen'), 1);
    assert.ok(g.toasts.some(t => /Streife .* meldet einen Wolf/.test(t)), g.toasts.slice(-1)[0]);
    g.run(3); assert.equal(ev.length, 1, 'je Trupp nur eine Meldung');
    if (scout) {
      let fought = false, watched = false;
      g.run(30, () => { if (/Kämpft|Greift an/.test(a.status)) fought = true; if (/Beobachtet einen Wolf/.test(a.status)) watched = true; return false; });
      assert.ok(watched && !fought, 'der Späher beobachtet nur: ' + a.status); assert.equal(w.hp, w.max);
      continue;
    }
    w.x = a.x + 6; w.z = a.z + 1;   // jetzt ist er in Reichweite des Wachmodus
    assert.ok(g.run(60, () => w.dead || !g.S().foes.includes(w)) >= 0, 'die Streife greift an und erlegt ihn');
    assert.equal(kf.patrol.of(a), p, 'er ist weiter auf Streife');
    const seen = visits(g, a, p, 120);
    assert.ok(seen.length >= 3, 'nach dem Gefecht geht es zurück auf den Weg: ' + seen);
  }
});

test('Streife gibt Vorwarnzeit – je weiter draußen, desto mehr; Alarm früher als ohne Streife', () => {
  const lead = far => {
    const g = boot(start({ clock: 9, mode: 'endless' })), kf = g.Sim.kampf, a = knechte(g)[0];
    g.S().diff = 'hart'; if (g.S().ev) g.S().ev.off = true; g.run(3);
    g.BALANCE.kampf.chance = { wolf: 0, dieb: 0, soeldner: 1 }; g.BALANCE.kampf.foes.soeldner.fromDay = 0;
    if (far !== null) assert.ok(kf.patrol.set([a.id], far ? [[-14, 30], [-14, 80]] : [[-12, 8], [-4, 10]]));
    g.run(2);
    const w = kf.patrol.warn(); let got = null; g.Bus.on('raid:warn', (kind, s) => { got = s; });
    g.S().kampf.next = 0.1; g.run(1);
    return { w, got, sight: g.Sim.stat('kampf.sichtungen'), toasts: g.toasts };
  };
  const none = lead(null), near = lead(false), far = lead(true);
  assert.equal(none.w, 0); assert.ok(near.w > 0 && far.w > near.w, `nah ${near.w} < fern ${far.w}`);
  assert.ok(far.w <= 25 + 1e-9);
  assert.ok(Math.abs(far.got - none.got - far.w) < 1e-6, `Vorwarnung ${none.got} → ${far.got}`);
  assert.equal(far.sight, 1); assert.ok(far.toasts.some(t => /schon von Weitem bemerkt/.test(t)));
  assert.equal(none.sight, 0);
});

test('Streife schreckt ab: Wölfe ziehen eher ab, Diebe brechen ab', () => {
  const age = patrol => {
    const g = boot(start({ clock: 11 })), kf = g.Sim.kampf, a = knechte(g)[0];
    g.run(3); a.x = -14; a.z = 30; a.plan = [];
    if (patrol) kf.patrol.set([a.id], [[-14, 30], [-10, 34]], { scout: true }); else { a.asleep = true; a.plan = [g.Sim.X.wait(1e6, 'Schläft')]; }
    const [w] = kf.spawn('wolf', 1, { x: -5, z: 34, quiet: true }); w.state = 'eat'; w.t = 1e6;   // lagert in Sichtweite der Streife
    g.run(20);
    return g.S().kampf.packs[w.pack].t;
  };
  const without = age(false), withP = age(true);
  assert.ok(Math.abs(without - 20) < 1, 'ohne Streife läuft die Uhr des Rudels normal: ' + without);
  assert.ok(withP > without * 1.8, `neben einer Streife verliert das Rudel schneller die Geduld: ${withP.toFixed(0)} statt ${without.toFixed(0)} s`);
  // Dieb
  const g = boot(start({ clock: 11 })), kf = g.Sim.kampf, a = knechte(g)[0];
  g.run(3); a.x = -14; a.z = 30; a.plan = [];
  kf.patrol.set([a.id], [[-14, 30], [-10, 34]], { scout: true });
  const [d] = kf.spawn('dieb', 1, { x: -3, z: 36, goal: 'loot', from: 'wald', quiet: true }); d.cd = 0;
  let near = false;
  assert.ok(g.run(60, () => { if (dist(d, a) < g.BALANCE.kampf.patrol.thiefScare) near = true; return d.state === 'flee' || d.gone; }) >= 0, 'der Dieb bricht ab');
  assert.ok(near);
});

test('Streife findet Kadaver, herrenloses Vieh und Brände am Weg', () => {
  const g = boot(start({ clock: 9 })), kf = g.Sim.kampf, a = knechte(g)[0];
  g.run(3); a.x = -14; a.z = 30; a.plan = [];
  const found = []; g.Bus.on('kampf:found', (who, what) => found.push(what));
  const c = g.S().cows[0]; c.stall = null; c.x = 2; c.z = 36; c.state = 'graze'; c.t = 1e6; c.moving = false;
  g.Sim.adoptStrays = () => {};
  if (g.Sim.kadaver) g.Sim.kadaver.add('wolf', -6, 26, {});
  kf.patrol.set([a.id], SQ, { loop: true });
  g.run(1); c.stall = null;
  g.run(90, () => { c.stall = null; return found.length >= (g.Sim.kadaver ? 2 : 1); });
  assert.ok(found.includes('vieh'), 'verirrtes Vieh: ' + found); if (g.Sim.kadaver) assert.ok(found.includes('kadaver'));
  assert.ok(g.toasts.some(t => /Streife .*gefunden/.test(t)));
  const n = found.length; g.run(60, () => { c.stall = null; return false; }); assert.equal(found.length, n, 'jeder Fund wird nur einmal gemeldet');
  if (g.Sim.events) {
    const b = g.S().buildings.find(q => q.type === 'sudhuette'); a.x = b.x + 8; a.z = b.z + 8; kf.patrol.set([a.id], [[b.x + 8, b.z + 8], [b.x + 12, b.z + 10]], { id: kf.patrol.of(a).id });
    g.Sim.events.ignite(b.id);
    assert.ok(g.run(20, () => found.includes('brand')) >= 0, 'die Streife meldet den Brand');
  }
  assert.ok(g.Sim.stat('kampf.funde') >= 2);
});

test('Dienstplan: die Nachtstreife schläft am Tag, ihre Stelle bleibt gemerkt; die Tagstreife schläft nachts', () => {
  const g = boot(start({ clock: 9 })), kf = g.Sim.kampf;
  g.run(5);
  const a = g.S().agents.find(q => q.job && g.Sim.getB(q.job).type === 'holzfaeller'), hut = g.Sim.getB(a.job);
  const p = kf.patrol.set([a.id], SQ, { loop: true, shift: 'nacht' });
  assert.equal(p.shift, 'nacht'); assert.equal(a.job, null);
  assert.ok(g.run(120, () => a.asleep && a.duty && a.duty.k === 'ruhe' && /Schläft bis zur nächsten Schicht/.test(a.status)) >= 0, 'am Tag schläft er daheim: ' + a.status);
  assert.ok(!g.Sim.isNight());
  assert.deepEqual(kf.jobOf(a), { type: 'holzfaeller', name: holzer(a) }, 'die frühere Stelle ist gemerkt');
  assert.equal(kf.patrol.onDuty(p).length, 0); assert.equal(kf.patrol.of(a), p);
  g.run(30); assert.notEqual(hut.worker, a.id, 'bei der Arbeit fehlt er');
  // nachts geht er
  g.S().clock = 22; let walked = false;
  assert.ok(g.run(120, () => { if (/Geht Streife mit der Laterne/.test(a.status)) walked = true; return walked && p.pts.some(q => at(a, q)); }) >= 0, 'nachts geht er Streife: ' + a.status);
  assert.ok(kf.isWehr(a) && !a.asleep); assert.equal(kf.patrol.onDuty(p).length, 1);
  // am Morgen wieder ins Bett
  g.S().clock = 8; assert.ok(g.run(150, () => a.asleep) >= 0);
  // Tagstreife
  const b = knechte(g).find(q => q !== a), q = kf.patrol.set([b.id], SQ, { shift: 'tag' });
  assert.ok(g.run(60, () => /Geht Streife/.test(b.status)) >= 0); assert.ok(!/Laterne/.test(b.status));
  g.S().clock = 23; assert.ok(g.run(150, () => b.asleep && b.duty.k === 'ruhe') >= 0, 'nachts schläft die Tagstreife');
  assert.equal(kf.patrol.of(b), q);
  // „Zurück an die Arbeit“ erreicht auch den Schlafenden
  assert.equal(kf.dismiss(b.id), 1); assert.equal(b.duty, null); assert.equal(kf.patrol.of(b), null); assert.equal(q.members.length, 0);
});

test('Ablösung im Wechsel und Müdigkeit ohne Ablösung', () => {
  // zwei Mann im Wechsel: immer genau einer unterwegs, nach einer Schicht der andere – niemand wird müde
  let g = boot(start({ clock: 6 })), kf = g.Sim.kampf, ks = knechte(g).slice(0, 2);
  g.run(3);
  let p = kf.patrol.set(ks.map(a => a.id), SQ, { loop: true, relief: true });
  g.run(5);
  const first = kf.patrol.onDuty(p); assert.equal(first.length, 1, 'einer geht, einer ruht');
  const P = g.BALANCE.kampf.patrol, hour = g.BALANCE.dayLength / 24;
  let both = 0; g.run(hour * (P.shiftHours + 1.5), () => { if (kf.patrol.onDuty(p).length > 1) both++; return false; });
  const second = kf.patrol.onDuty(p);
  assert.equal(second.length, 1); assert.notEqual(second[0].id, first[0].id, 'nach einer Schicht geht der andere');
  assert.ok(g.Sim.kampf.patrol.resting(first[0]), 'der Abgelöste ruht'); assert.equal(both, 0);
  g.run(hour * 30); assert.ok(p.members.every(m => m.tired < 0.7 && !m.forced), 'im Wechsel bleibt man frisch: ' + p.members.map(m => m.tired.toFixed(2)));
  // einer allein rund um die Uhr: wird müde (langsamer, unsicherer) und muss sich hinlegen
  g = boot(start({ clock: 6 })); kf = g.Sim.kampf; const a = knechte(g)[0];
  g.run(3); p = kf.patrol.set([a.id], SQ, { loop: true });
  const m = p.members[0];
  g.run(hour * 14); assert.ok(m.tired > 0.6 && m.tired < 1, 'nach 14 Stunden müde: ' + m.tired.toFixed(2)); assert.ok(a.duty.tired > 0, 'das wirkt auf Tempo und Trefferchance');
  assert.ok(g.run(hour * 9, () => m.forced) >= 0, 'irgendwann ist er erschöpft');
  assert.ok(g.toasts.some(t => /erschöpft/.test(t)));
  assert.ok(g.run(60, () => a.duty && a.duty.k === 'ruhe') >= 0); assert.equal(a.duty.why, 'muede');
  assert.ok(g.run(hour * 9, () => !m.forced && kf.isWehr(a)) >= 0, 'ausgeschlafen geht er wieder');
  assert.equal(kf.patrol.of(a), p);
});

test('Verwundete brechen ab und gehen heim; Entwarnung, Krankheit und Tod räumen die Streife auf', () => {
  const g = boot(start({ clock: 9 })), kf = g.Sim.kampf, ks = knechte(g).slice(0, 4);
  g.run(3);
  const p = kf.patrol.set(ks.map(a => a.id), SQ, { loop: true });
  g.run(5);
  // verwundet
  kf.hurtAgent(ks[0], 70, 'wolf');
  assert.ok(g.run(5, () => ks[0].duty && ks[0].duty.k === 'ruhe') >= 0); assert.equal(ks[0].duty.why, 'wund');
  assert.ok(g.run(90, () => ks[0].asleep && /Erholt sich/.test(ks[0].status)) >= 0, 'er geht heim: ' + ks[0].status);
  assert.equal(kf.patrol.of(ks[0]), p, 'bleibt der Streife zugeteilt');
  // Tod
  kf.hurtAgent(ks[1], 999, 'wolf'); g.run(1);
  assert.ok(!p.members.some(m => m.a === ks[1].id), 'der Tote ist ausgetragen');
  // Krankheit
  if (g.Sim.events) { g.Sim.events.trigger('plague', { warn: 0, ids: [ks[2].id], severe: false }); g.run(1); assert.ok(!p.members.some(m => m.a === ks[2].id), 'der Kranke ist ausgetragen'); assert.equal(ks[2].duty.k, 'krank'); }
  // Entwarnung: alle gehen zurück – auch der, der gerade ruht
  kf.alarm(); assert.ok(kf.alarmed());
  kf.allClear(); g.run(1);
  assert.equal(p.members.length, 0, 'niemand ist mehr auf Streife'); assert.equal(kf.wehr().length, 0);
  assert.ok(g.S().agents.every(a => !a.duty || !['wehr', 'ruhe'].includes(a.duty.k)), 'keine Wehr- oder Ruheaufträge übrig');
  assert.equal(kf.patrol.list().length, 1, 'der Weg bleibt, bis er aufgelöst wird');
  g.run(60); assert.ok(g.S().buildings.filter(b => g.BUILDINGS[b.type].worker && g.Sim.usable(b)).some(b => b.worker), 'die Arbeit geht weiter');
});

test('Sturmläuten: Streifen sammeln sich (halten an) – oder halten ihren Abschnitt', () => {
  for (const hold of [false, true]) {
    const g = boot(start({ clock: 9 })), kf = g.Sim.kampf, ks = knechte(g).slice(0, 2);
    g.run(3);
    const p = kf.patrol.set(ks.map(a => a.id), SQ, { loop: true, relief: true, hold });
    g.run(5); assert.equal(kf.patrol.onDuty(p).length, 1);
    kf.alarm(); g.run(2);
    if (hold) { assert.equal(kf.patrol.onDuty(p).length, 1, 'der Abschnitt wird weiter im Wechsel begangen'); assert.ok(visits(g, kf.patrol.onDuty(p)[0], p, 60).length >= 2); continue; }
    assert.equal(kf.patrol.onDuty(p).length, 2, 'auch der Ruhende ist geweckt');
    const pos = ks.map(a => [a.x, a.z]); g.run(20);
    assert.ok(ks.every((a, i) => Math.hypot(a.x - pos[i][0], a.z - pos[i][1]) < 4), 'sie halten Wache, statt weiterzugehen');
  }
});

test('Vorgefertigte Streifen liefern begehbare Wege – auf allen Kartengrößen', () => {
  const sizes = [undefined, 'mittel', 'gross'];
  for (const size of sizes) {
    let g;
    try { g = boot(start({ clock: 9, map: size })); } catch (e) { continue; }
    const kf = g.Sim.kampf, X = g.Sim.X, a = knechte(g)[0];
    g.run(2);
    // ein Palisadenring für den vierten Weg
    const x0 = X.snap(-6), z0 = X.snap(44);
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.max(Math.abs(i), Math.abs(j)) === 3 && !(i === 3 && j === 0)) g.Sim.place('palisade', x0 + i * 2, z0 + j * 2, 0, { free: true, instant: true });
    g.Sim.place('tor', x0 + 6, z0, 0, { free: true, instant: true });
    for (const art of ['alm', 'wald', 'weide', 'palisade']) {
      const r = kf.patrol.route(art, a);
      assert.ok(r && r.pts.length >= 2, `${art} (${size || 'klein'}): Weg vorhanden`);
      for (let i = 0; i < r.pts.length; i++) {
        const q = r.pts[i];
        assert.ok(g.Terrain.inPlay(q[0], q[1]) && !g.Terrain.isWater(q[0], q[1]) && !X.blocked(q[0], q[1]), `${art}: Punkt ${i} ist begehbar`);
        const n = r.pts[(i + 1) % r.pts.length];
        if (i + 1 < r.pts.length || r.loop) assert.ok(g.Sim.findPath(q[0], q[1], n[0], n[1], true), `${art}: von Punkt ${i} gibt es einen Weg zum nächsten`);
      }
      const p = kf.patrol.preset(art, [a.id]);
      assert.ok(p && p.name && kf.patrol.of(a) === p, art + ': Streife eingerichtet');
    }
    assert.equal(kf.patrol.route('gibtsnicht', a), null);
    assert.ok(kf.patrol.list().length >= 4);
    assert.doesNotThrow(() => g.run(120));
  }
});

test('Spielstand: Speichern und Laden mitten auf der Streife; alte Stände haben keine Streifen', () => {
  const g = boot(start({ clock: 9 })), kf = g.Sim.kampf, ks = knechte(g).slice(0, 3);
  g.run(3);
  const p = kf.patrol.set(ks.slice(0, 2).map(a => a.id), SQ, { loop: true, relief: true, name: 'Runde' });
  kf.patrol.set([ks[2].id], [[-14, 30], [-14, 44]], { shift: 'nacht', scout: true });
  g.run(40);
  const json = g.Sim.serialize();
  assert.doesNotThrow(() => JSON.parse(json)); assert.ok(!/NaN|undefined/.test(json));
  g.Sim.load(json);
  const l = g.Sim.kampf.patrol.list();
  assert.equal(l.length, 2); assert.equal(l[0].name, 'Runde'); assert.equal(l[0].members.length, 2); assert.equal(l[1].shift, 'nacht'); assert.equal(l[1].scout, true);
  const a = g.Sim.kampf.patrol.onDuty(l[0])[0]; assert.ok(a);
  const seen = visits(g, a, l[0], 120); assert.ok(seen.length >= 3, 'nach dem Laden geht es weiter: ' + seen);
  assert.ok(g.S().agents.find(q => q.id === ks[2].id).duty.k === 'ruhe', 'der Nachtgänger ruht weiter');
  // alter Stand
  const old = JSON.parse(json); delete old.kampf.patrols; delete old.kampf.patrolId;
  for (const q of old.agents) if (q.duty && q.duty.k === 'ruhe') q.duty = null; else if (q.duty) delete q.duty.pat;
  g.Sim.load(JSON.stringify(old));
  assert.deepEqual(g.Sim.kampf.patrol.list(), []); assert.doesNotThrow(() => g.run(30));
  // ein Mitglied, das es nicht mehr gibt, fällt beim Laden heraus
  const broken = JSON.parse(json); broken.kampf.patrols[0].members.push({ a: 99999, i: 0, dir: 1 });
  g.Sim.load(JSON.stringify(broken)); assert.equal(g.Sim.kampf.patrol.list()[0].members.length, 2);
  // neues Spiel
  g.Sim.newGame(g.MISSIONS.tutorial); assert.deepEqual(g.Sim.kampf.patrol.list(), []);
});
