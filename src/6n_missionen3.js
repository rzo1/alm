// ---------------------------------------------------------------------------
// MISSIONEN der Kampagne III „Schafe und Gletscher“. Steuerung: 70_tutorial.js, Muster: 6c_missionen.js und 6m_missionen2.js.
//
//   pass         Über den Pass      die Jochalm, Schäferei, die erste Herde vom Schafjoch holen · Streuner am Gletscher, Holzmangel, erster Wettersturz
//   wolle        Wolle und Wetter   Schur, Webstube, Lodenjanker für alle, Wetterhahn · Wetterstürze mitten im Sommer, Brennholz, Lieferung Loden
//   hirtenhund   Der Hirtenhund     Hund (Streuner, Anschlagen, Wolf stellen), Streife der Wehrleute · versprengte Herde, ein Rudel, das der Herde folgt
//   steinschlag  Steinschlag        Bergführer, Wegsicherung in Abschnitten, Lawinenverbau am Steig, Klettersteig auf den Eiskogel (Felsstufe, Gipfelgrat),
//                                   Führung auf den Gipfel und Bergung · Steinschlag in der Jochrinne
//   trieb        Der lange Trieb    der große Trieb übers Joch mit Hund, Führer, Unterstand · Wettersturz auf halbem Weg, Neuschnee, Wölfe am Rückweg
//   eis          Im ewigen Eis      Klettersteig ausbessern, Bergzeug für die Träger, Gipfelkreuz in Etappen bis zur Weihe · früher Wintereinbruch,
//                                   Lawine, Blitzschlag, knappe Vorräte
//
// Alle sechs spielen auf der Jochalm: Landschaft „Hochgebirge“, Karte „mittel“ (2g_hochgebirge.js). Hauptfigur bleibt Vroni – der Abschluss der
// Kampagne II kündigt genau das an –, Sepp war als Bub Hüter hier oben, neu ist der wortkarge Bergführer Korbinian von jenseits des Jochs
// (er steht ab der zweiten Mission als Bewohner auf der Alm) und zur Kreuzweihe der Pfarrer. Schwierigkeit überall 'normal', Ereignisse kommen
// ausschließlich aus dem Drehbuch. Kühe gibt es hier oben keine; Bretter bringt der Xaver (über der Baumgrenze wächst kein Bauholz).
// Diese Datei kennt kein DOM; die Bots dazu stehen in tools/missionbot3.mjs.
// Der alte Sepp bleibt in dieser Kampagne auf der Alm (Sonderauftrag 'altenteil', siehe unten) – öffentlich: Sim.k3 = { sepp(), daheim(bewohner) }.
//
// Zielarten (MISSION_EXT.check): sheep { n } Schafe auf der Alm (samt Trieb) · strays kein Schaf mehr verlaufen · penned die Herde steht im Pferch
//   (oder der n-te Wettersturz ist schon vorbei) · storm { n } der n-te Wettersturz ist überstanden · seg { seg, art?, min? } Abschnitt des Steigs
//   gesichert · kreuz { st } Stand des Gipfelkreuzes · janker alle Bewohner tragen Loden.  Aktion (MISSION_EXT.act): wettersturz { warn, dur }.
// Missionszustand in S.flags (alles mit Vorsatz k3): k3herde (die Herde ist auf der Alm), k3gruppe (Tag der letzten Gästegruppe), k3einzel (Gast-Id des Einzelgängers), k3weg (er ist versorgt),
//   k3sturm (Wettersturz über dem Trieb ausgelöst), k3blitz (Blitzschlag ins Kreuz), k3versprengt (das Gewitter hat die Herde versprengt)
// Vorbereitete Steigsicherungen schreibt prep() unmittelbar in S.berg.seg (dokumentierter Zustand des Bergmoduls) – eine Abkürzung für die
// Startaufstellung, denn Sim.berg.secure() ließe erst einen Bautrupp aufsteigen.
// Bergzeug (2g_hochgebirge.js: ein Stück je Person für Gletscher und Fels, aus dem Vorrat geliehen) liegt in jeder Mission im Startvorrat – wer aufs
// Eis geht, soll es nicht ohne tun müssen; Korbinian hat als Bergführer sein eigenes. Nur in „eis“ fehlt eines für den dritten Träger (Kaufziel).
// ---------------------------------------------------------------------------
PORTRAITS.korbinian = 'Bergführer Korbinian'; PORTRAITS.pfarrer = 'Pfarrer Ägidius';
// Übergang ins Endlosspiel („Hier weiterspielen“ nach einem Sieg): Die Jochalm erzeugt selbst nichts Essbares und kein Holz – in den Missionen
// trägt der Xaver beides herauf. Damit der Bergherbst und der Winter nicht in den ersten Tagen in Hunger und Kälte enden, richtet er zum Abschied
// ein Lager ein: Proviant für gut zehn Tage, Brennholz (im Herbst und Winter für die ganze Heizzeit) und eine Anzahlung auf die nächste Wolle.
// Aufgefüllt wird nur, was fehlt; auf Dauer braucht die Alm eigene Nahrung (Fischer am Gletscherbach, Jagdhütte, Hühner, Küche).
// Korbinian trägt die Geschichte: Im Gefecht (und bei jedem anderen Schaden über Sim.kampf.hurtAgent) geht er in den Missionen dieser Kampagne
// nie ganz zu Boden – der Kern prüft den Tod erst nach dem Bus-Ereignis 'agent:hurt'. Erfrieren kann er in einer Spalte, wenn ihn niemand birgt:
// Das ist dann die Niederlage der Mission (lostKori). Im Endlosspiel ist er ein Bewohner wie jeder andere.
Bus.on('agent:hurt', a => { const S = Sim.S, m = S && MISSIONS[S.mission]; if (a && a.name === 'Korbinian' && S.mode === 'tutorial' && m && m.campaign === 'schafe' && a.hp < 0.06) a.hp = 0.06; });
// SEPP BLEIBT AUF DER ALM. Er ist alt: In dieser Kampagne geht er nicht mehr auf den Berg – keine Stelle (der Schäfer zieht mit Herde und Trieb),
// kein Steigbau, kein Kreuztragen, kein Trieb, keine Bergung, kein Bergführer, keine Wehr. Die Module wählen ihre Leute nach „hat keinen
// Sonderauftrag“ aus (2g_hochgebirge.js pickCrew/fit, 2h_schafe.js helpersFree/guideBlock, 22_kampf.js muster, 20_sim.js assignJobs); ein eigenes
// Kennzeichen „bleibt daheim“ kennen sie nicht. Deshalb trägt Sepp hier dauerhaft den Sonderauftrag 'altenteil' – ein Auftrag der Missionsdatei,
// der ihn am Hof leichte Arbeit tun lässt: das Feuer schüren, Eier holen, nach den Lämmern im Pferch sehen, im Gasthaus aushelfen, auf der
// Hausbank schnitzen; am Feierabend sitzt er am Feuer, nachts schläft er, bei Wölfen und im Wettersturz geht er ins Haus. Nimmt ihm ein anderes
// Modul den Auftrag (Fieber, verwundet), bekommt er ihn sofort wieder. Im Endlosspiel („Hier weiterspielen“) ist er ein Bewohner wie jeder andere.
(() => {
  const X = Sim.X;
  const k3 = S => !!S && S.mode === 'tutorial' && !!MISSIONS[S.mission] && MISSIONS[S.mission].campaign === 'schafe';
  const done = t => Sim.S.buildings.filter(b => b.type === t && b.prog >= 1 && !(b.fire > 0));
  const at = (b, dx, dz) => Sim.localToWorld(b, dx, BUILDINGS[b.type].size[1] / 2 + dz);
  X.ACTIONS.k3stube = a => { a.asleep = true; a.anim = 'idle'; };   // in der Stube (wie nachts im Haus)
  X.GEWITTER_DIENST.altenteil = 'leer';
  X.DUTIES.altenteil = a => {
    const S = Sim.S;
    if (!k3(S)) { a.duty = null; return null; }
    const home = (a.home && Sim.getB(a.home)) || X.depot(a.x, a.z), hd = home ? Sim.doorOf(home) : [a.x, a.z];
    const ws = Sim.berg && Sim.berg.storm(), gefahr = (Sim.kampf && Sim.kampf.threat()) || (ws && ws.phase === 'run');
    if (gefahr) return dist2(a.x, a.z, hd[0], hd[1]) > 1.5 ? [X.go(hd[0], hd[1], 'Geht ins Haus')] : [X.act('k3stube'), X.wait(3, 'Sitzt in der Stube am Ofen')];
    if (X.gewitter() && !X.isNight()) return X.schutz(a);
    const feuer = done('feuerstelle')[0];
    if (X.isNight()) {
      // Feierabend: eine Weile ans Feuer, dann greift die Nachtruhe des Kerns (null)
      const spaet = S.clock >= Sim.nightFrom() && S.clock < Sim.nightFrom() + BALANCE.fireGatherUntil - BALANCE.nightFrom;
      if (!spaet || !feuer || feuer.lit !== true) return null;
      const p = [feuer.x - 3.5, feuer.z + 1.2];
      return dist2(a.x, a.z, p[0], p[1]) > 0.8 ? [X.go(p[0], p[1], 'Geht zum Feuer am Dorfplatz')] : [X.anim('idle', 3, 'Sitzt am Feuer und erzählt von früher', { fx: feuer.x, fz: feuer.z })];
    }
    // tagsüber reihum leichte Arbeit am Hof
    const d = a.duty, tun = [];
    for (const b of done('huehnerstall')) if (b.eggs > 0 && !b.col && X.ACTIONS.eggsTake) {   // Eier holen geht vor
      const g = at(b, 0, 1.3), st = X.depot(b.x, b.z), sd = st ? Sim.doorOf(st) : hd;
      return [X.go(g[0], g[1], 'Geht zum Hühnerstall'), X.anim('gather', 2.5, 'Sammelt Eier ein', { fx: b.x, fz: b.z, snd: 'rustle' }), X.act('eggsTake', { stall: b.id }), X.go(sd[0], sd[1], 'Trägt die Eier heim')];
    }
    if (feuer) tun.push(() => { const p = [feuer.x + 2.4, feuer.z + 1.2]; return [X.go(p[0], p[1], 'Geht zur Feuerstelle'), X.anim('work', 7, feuer.lit === true ? 'Schürt das Feuer' : 'Richtet Holz fürs Feuer her', { fx: feuer.x, fz: feuer.z })]; });
    const pferch = done('schaeferei')[0];
    if (pferch) tun.push(() => { const p = at(pferch, 2.5, 1.6); return [X.go(p[0], p[1], 'Geht zum Pferch'), X.anim('idle', 9, 'Schaut nach den Lämmern im Pferch', { fx: pferch.x, fz: pferch.z })]; });
    const wirt = done('wirtshaus')[0];
    if (wirt) tun.push(() => { const p = Sim.doorOf(wirt); return [X.go(p[0], p[1], 'Geht zum Gasthaus'), X.anim('work', 9, 'Hilft im Gasthaus aus', { fx: wirt.x, fz: wirt.z })]; });
    if (home) tun.push(() => [X.go(hd[0] + 1.8, hd[1] + 0.6, 'Geht zur Hausbank'), X.anim('idle', 11, 'Sitzt auf der Hausbank und schnitzt')]);
    if (!tun.length) return [X.wait(4, 'Schaut sich auf der Alm um')];
    d.i = ((d.i || 0) + 1) % tun.length;
    return tun[d.i]();
  };
  const daheim = a => {
    const S = Sim.S; if (!a || a.base !== 'sepp' || a.arriving || !k3(S)) return;
    const d = a.duty;
    if (d && d.k === 'altenteil') { if (a.job) X.freeAgent(a); return; }
    if (d && (d.k === 'krank' || d.k === 'down' || d.k === 'spalte' || d.k === 'leave')) return;   // krank, verwundet … – das geht vor
    if (d) { if (d.k === 'wehr' && Sim.kampf) Sim.kampf.dismiss(a.id); X.endDuty(a, 'altenteil'); }   // sollte ihn doch ein Modul geholt haben
    X.freeAgent(a); a.plan = []; a.duty = { k: 'altenteil' };
  };
  Sim.k3 = { daheim, sepp: () => Sim.S.agents.find(a => a.base === 'sepp') || null };
  // gleich nach der Genesung bzw. dem Aufstehen – bevor ein anderes Modul ihn für frei hält
  Bus.on('agent:cured', daheim); Bus.on('agent:up', daheim);
  Sim.hooks.update.push(() => { const S = Sim.S; if (k3(S)) daheim(Sim.k3.sepp()); });
  Sim.hooks.endless.push(S => { for (const a of S.agents) if (a.duty && a.duty.k === 'altenteil') { a.duty = null; a.plan = []; } });
})();
BALANCE.k3lager = { proviant: 55, bretter: { fruehling: 110, sommer: 110, herbst: 320, winter: 320 }, taler: 250 };   // Proviant je Kopf
Sim.hooks.endless.push(S => {
  const m = MISSIONS[S.mission], L = BALANCE.k3lager; if (!m || m.campaign !== 'schafe' || S.flags.k3lager) return;
  S.flags.k3lager = true;
  const want = { proviant: S.agents.length * L.proviant, bretter: L.bretter[S.season] || 110, taler: L.taler }, got = [];
  for (const k in want) if (S.res[k] < want[k]) { got.push(`${Math.ceil(want[k] - S.res[k])} ${RES[k].name}`); S.res[k] = want[k]; }
  if (got.length) Bus.emit('toast', `Der Xaver richtet der Jochalm ein Lager ein (+${got.join(', +')}). Auf Dauer braucht die Alm eigene Nahrung: Fischer am Gletscherbach, Jagdhütte, Hühner.`, 'good');
});

(() => {
  // ------------------------------ Startaufstellungen ------------------------------
  const MAP = { size: 'mittel', land: 'hochgebirge' };
  const CORE = [{ type: 'almhaus', x: -8, z: -3, rot: 0 }, { type: 'kapelle', x: -40, z: -36, rot: 0 }, { type: 'heustadel', x: -27, z: 17, rot: 1 },
    { type: 'wohnhuette', x: 9, z: -19, rot: 0 }, { type: 'feuerstelle', x: -4, z: -18, rot: 0 }];
  const FOLD = { type: 'schaeferei', x: 7, z: -32, rot: 0 };          // unterm Gletschervorfeld: kurzer Weg zum Einstieg des Steigs
  const HUT2 = { type: 'wohnhuette', x: -22, z: -22, rot: 0 }, HAHN = { type: 'wetterhahn', x: 18, z: -8, rot: 0 };
  const INN = { type: 'wirtshaus', x: 27, z: -16, rot: 0 };
  const DACH = { type: 'unterstand', x: 22, z: -54, rot: 0 };         // der letzte Baugrund vor dem Eis: deckt den Steig bis über die Gletscherzunge
  const ALM2 = CORE.concat([FOLD]), ALM3 = ALM2.concat([HAHN]), ALM4 = ALM3.concat([HUT2, INN]);
  const VRONI = { name: 'Vroni', look: 'vroni', x: -5, z: 6 }, SEPP = { name: 'Sepp', look: 'sepp', x: -1, z: 5 }, KORI = { name: 'Korbinian', look: 'knecht', x: 2, z: 7 };
  const CAM = { x: 6, z: -22, dist: 92, az: 0.3 }, CAM_N = { x: 16, z: -60, dist: 104, az: 0.25 };
  const UNLOCK = ['wohnhuette', 'feuerstelle', 'schaeferei'], UNLOCK2 = UNLOCK.concat(['webstube', 'wetterhahn']), UNLOCK3 = UNLOCK2.concat(['wachturm', 'unterstand']),
    UNLOCK4 = UNLOCK3.concat(['wirtshaus', 'lager_gaeste']);

  // Betten = Leute: Freie Betten füllt der Kern von selbst mit Zuzüglern – jede Aufstellung ist deshalb voll belegt (M1: 6, M2/M3: 10, ab M4: 14 – Almhaus 4, zwei Wohnhäuser je 4, Kammer 2).
  // Korbinian wohnt in der Knechtkammer überm Heu (Einbau im Heustadel).
  const KAMMER = ['heustadel', 'kammer'], WEB = ['almhaus', 'webstube'];
  // Richtet die Jochalm fertig her: o = { lvl, annex: [[wirt, typ]], knechte, sheep, wool: [von, bis], lambs, dog, guide, staff: { typ: n },
  //   segs: { abschnitt: { art: zustand } }, janker, serve: { ware: bool } }
  function addInto(S, host, type) {
    const h = S.buildings.find(b => b.type === host); if (!h) return null;
    const b = { id: S.nextId++, type, x: h.x, z: h.z, rot: h.rot, prog: 1, worker: null, host: h.id };
    S.buildings.push(b); Bus.emit('building:add', b); return b;
  }
  function prep(S, o) {
    const X = Sim.X;
    // Sepp und Korbinian treten keine Stelle an, solange die Alm hergerichtet wird: Die Schäfer sollen Knechte sein (der Schäfer zieht mit dem Trieb)
    const story = S.agents.filter(a => a.name === 'Sepp' || a.name === 'Korbinian');
    for (const a of story) { const b = a.job && Sim.getB(a.job); if (b) { if (b.worker === a.id) b.worker = null; a.job = null; a.plan = []; } a.arriving = true; }
    for (const t in o.lvl || {}) for (const b of S.buildings) if (b.type === t) b.lvl = o.lvl[t];
    for (const [host, type] of o.annex || []) addInto(S, host, type);
    for (let i = 0; i < (o.knechte || 0); i++) {
      const h = Sim.housing().free[0]; if (!h) break;
      const d = Sim.doorOf(h);
      X.addAgent({ name: X.freshName(NAMES.knecht, S.agents.map(a => a.name).concat(['Korbi']), NAMES.hof), look: 'knecht', x: d[0] + (i % 3) - 1, z: d[1] + 1 + (i % 2), home: h.id });
    }
    const kori = S.agents.find(a => a.name === 'Korbinian'), kammer = S.buildings.find(b => b.type === 'kammer');
    if (kori && kammer) kori.home = kammer.id;   // der Bergführer schläft in der Kammer überm Heu, nicht in Vronis Stube
    const fold = S.buildings.find(b => b.type === 'schaeferei');
    if (fold && Sim.schafe) {
      const w = o.wool || [0.1, 0.5];
      for (let i = 0; i < (o.sheep || 0); i++) Sim.schafe.add(1, { f: fold.id, wool: w[0] + (w[1] - w[0]) * Math.random() });
      if (o.lambs) Sim.schafe.add(o.lambs, { f: fold.id, wool: 0, lamb: true });
      if (o.dog) Sim.schafe.addDog(fold.id);
    }
    for (const t in o.staff || {}) for (const b of S.buildings) if (b.type === t) Sim.setStaff(b.id, o.staff[t]);
    if (o.janker) for (const a of S.agents) a.loden = 1;
    if (Sim.gaeste) for (const k in o.serve || {}) Sim.gaeste.setServe(k, o.serve[k]);
    X.assignJobs();
    for (const a of story) a.arriving = false;
    Sim.k3.daheim(Sim.k3.sepp());   // Sepp bleibt auf der Alm (Sonderauftrag 'altenteil', siehe oben)
    if (o.guide && kori && Sim.schafe) Sim.schafe.setGuide(kori.id);
    if (S.berg) for (const id in o.segs || {}) S.berg.seg[id] = { s: Object.assign({}, o.segs[id]), job: null };
  }

  // ------------------------------ Hilfen ------------------------------
  const fold = () => Sim.builtOf('schaeferei')[0] || null;
  const flock = () => { const b = fold(); return b && Sim.schafe ? Sim.schafe.flock(b.id) : null; };
  const strayN = S => (S.sheep || []).filter(s => s.st === 's').length;
  const trieb = () => Sim.schafe.trieb.status(), lastTrieb = () => Sim.schafe.trieb.last();
  const segOf = id => Sim.berg.segments().find(s => s.id === id) || null;
  const stormOver = n => Sim.stat('berg.wetterstuerze') >= (n || 1) && !Sim.berg.storm();
  const kori = S => S.agents.find(a => a.name === 'Korbinian') || null;
  const markKori = S => { const a = kori(S); return a && { x: a.x, z: a.z, h: 4.5 }; };
  const markRoute = i => () => { const p = Terrain.route('pass')[i]; return p && { x: p[0], z: p[1], h: 6 }; };
  const markTrieb = () => { const t = Sim.schafe && trieb(); return t ? { x: t.x, z: t.z, h: 5 } : null; };
  const cnt = (v, n) => `${Math.min(v, n)} / ${n}`;
  const NIGHT_TO_MORNING = { do: 'clock', to: 7.5, when: [20.3, 5], nextDay: true, fade: true, text: 'Am nächsten Morgen …' };
  // from = erst ab dieser Uhrzeit wird übersprungen (fehlt: immer – auch früh am selben Tag nur bis „to“)
  const nextMorning = (to, from) => Object.assign({ do: 'clock', to, nextDay: true, fade: true, text: 'Am nächsten Morgen …' }, from === undefined ? {} : { when: [from, to] });
  const toEvening = to => ({ do: 'clock', to, when: [5, to], fade: true, text: 'Am Abend …' });
  const HL_STEIG = '[data-berg="open"]';
  const hlSeg = (seg, art) => `[data-berg="sec:${seg}:${art}"],[data-berg="seg:${seg}"],${HL_STEIG}`;
  // raid = der wievielte Überfall der Mission das ist: Ist er vorbei, gilt auch das Aufbieten als erledigt (wer nichts tut, hängt nicht fest)
  const raidOver = n => !!Sim.kampf && Sim.stat('kampf.ueberfaelle') >= n && !Sim.S.foes.length && !Sim.kampf.pending();
  // wen man aufbieten kann: der Sepp ist zu alt dafür, Vroni wird auf der Alm gebraucht
  const markWehr = S => { const a = S.agents.find(q => Sim.kampf && Sim.kampf.eligible(q) && !q.duty && !q.asleep) || S.agents.find(q => Sim.kampf && Sim.kampf.eligible(q) && !q.duty); return a ? { x: a.x, z: a.z, h: 4.5 } : null; };
  const wehrSteps = (n, text, raid = 1) => [
    { id: 'auf', type: 'fn', test: () => !!Sim.kampf && (Sim.kampf.wehr().length >= n || raidOver(raid)), text: `Biete mindestens ${n === 2 ? 'zwei' : 'drei'} Leute auf (Bewohner anwählen → „Aufbieten“)`, hl: '[data-act="kMuster"]', mark: markWehr },
    { id: 'weg', type: 'noFoes', n: raid, text, mark: 'foe', after: 'auf' },
    { id: 'heim', type: 'wehr', max: 0, text: 'Schick die Leute zurück an die Arbeit („Alle Wehrleute“ → „Zurück an die Arbeit“)', hl: '#kampf-all', after: 'weg' }];
  // Wölfe kommen in dieser Kampagne von festen Stellen abseits des Eises (West: vom Bergsee her, Ost: übers Bachufer, Süd: vom Krummholz herauf).
  // Ohne Ortsangabe wählt der Kern einen beliebigen Punkt am Kartenrand – auch das Schafjoch: Dann jagten die Wehrleute dem Rudel über den
  // ungesicherten Gletscher nach und brächen in die Spalten ein.
  const WOLF = { west: { x: -70, z: -40 }, ost: { x: 110, z: 20 }, sued: { x: -60, z: 60 } };
  const wolves = (n, von, warn) => ({ do: 'spawn', kind: 'wolf', n, opt: Object.assign({ warn }, WOLF[von]) });
  const lostFlock = n => ({ test: S => !!S.flags.k3herde && S.sheep.length < n, text: 'Von der Herde ist kaum etwas übrig. Ohne Schafe hat die Jochalm keinen Sinn – Vroni steigt mit leeren Händen ins Tal ab.' });
  const lostPeople = { test: S => S.agents.length < 4, text: 'Der Berg hat zu viele geholt. Mit den paar Leuten, die noch da sind, lässt sich die Jochalm nicht halten.' };
  const lostKori = { test: S => !kori(S), text: 'Korbinian ist am Berg geblieben. Ohne den Mann, der das Joch kennt wie kein anderer, wagt sich auf der Jochalm niemand mehr aufs Eis.' };

  Object.assign(MISSION_EXT.check, {
    sheep: (g, S) => { const v = (S.sheep || []).length; return [v >= g.n, cnt(v, g.n)]; },
    strays: (g, S) => { const v = strayN(S); return [v === 0, v ? `${v} unterwegs` : '']; },
    penned: g => { const f = flock(), b = fold(); return [stormOver(g.n) || !f || !f.n || (!!b.keep && (f.mode === 'pen' || f.mode === 'home'))]; },
    storm: g => [stormOver(g.n)],
    seg: g => { const s = Sim.berg ? segOf(g.seg) : null; return [!!s && (g.art ? (s.arten[g.art] || 0) >= (g.min || 0.99) : s.sicher >= (g.min || 0.3)), s && s.job ? `Bau ${Math.round((1 - s.job.left) * 100)} %` : '']; },
    kreuz: g => { const k = Sim.berg.kreuz(); return [k.st >= g.st, k.st === g.st - 1 || (g.st === 3 && k.st === 2) ? (k.st === 2 ? `Balken ${k.balken} / ${k.von}` : `${Math.round(k.progress * 100)} %`) : '']; },
    janker: () => { const j = Sim.schafe.janker(); return [j.pop > 0 && j.n >= j.pop, `${j.n} / ${j.pop}`]; },
  });
  MISSION_EXT.act.wettersturz = a => Sim.berg && Sim.berg.wettersturz({ warn: a.warn, dur: a.dur });

  // ================================ 1 · Über den Pass =================================
  const HERDE = 12;
  MISSIONS.pass = {
    id: 'pass', campaign: 'schafe', title: 'Über den Pass', season: 'sommer', diff: 'normal', map: MAP, tradeGoals: {},
    start: {
      clock: 5.5, weather: 'clear', ration: 1, camera: CAM,
      res: { taler: 180, bretter: 4, proviant: 110, bergzeug: 3 },
      buildings: CORE, agents: [VRONI, SEPP], unlocked: ['wohnhuette', 'feuerstelle'],
    },
    setup: S => prep(S, { lvl: { wohnhuette: 1 }, knechte: 4 }),
    fail: [lostFlock(3), lostPeople],
    steps: [
      { id: 'schaeferei', chapter: 1, title: 'Die verlassene Jochalm',
        unlock: ['schaeferei'],
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'vroni', text: 'Da sind wir, Sepp. Hinterm Hausberg, wo das Eis nie schmilzt. Hörst du das? Nichts. Kein Tanzboden, keine Tuba – nur der Wind und der Gletscherbach.' },
          { who: 'sepp', text: 'D\'Jochalm. Fuchzg Jahr is\'s her, dass i da herob\'n Hüatabua war. Küah halt\'s da ned, Madl – z\'steil, z\'karg. Aber a Schaf, des frisst si bis unter d\'Felsn auffi.' },
          { who: 'xaver', text: 'Und baut werd mit dem, was i auffitrag: Über da Baumgrenz wachst koa Brettl. Zwoarazwanzg brauchst fürs Erste – zehne für d\'Schäferei, da Rest is Brennholz. Glaub ma\'s: Du werst as brauch\'n.' },
        ],
        goals: [
          { id: 'h', type: 'res', key: 'bretter', n: 22, text: 'Kaufe beim Händler Bretter, bis 22 im Lager liegen – hier oben wächst kein Bauholz', mark: 'trader', hl: '#trade-btn' },
          { id: 'b', type: 'built', b: 'schaeferei', n: 1, text: 'Baue eine Schäferei unter dem Gletschervorfeld (Bauleiste: Vieh)', hl: '[data-build="schaeferei"]', mark: [FOLD.x, FOLD.z], after: 'h' },
          { id: 'w', type: 'fn', test: () => Sim.builtOf('schaeferei').some(b => b.worker), text: 'Warte, bis ein Knecht als Schäfer antritt', after: 'b' },
        ],
        onComplete: [{ do: 'traderGo' }, { do: 'call', fn: S => { const b = fold(); if (b && !Sim.schafe.away().length) Sim.schafe.away().push({ f: b.id, n: HERDE, wo: 'pass', zweck: 'kauf', day: S.day, wool: 0.35 }); } }],
        outro: [{ who: 'sepp', text: 'A Pferch, a Hütt\'n, a Schafer. Jetzt fehl\'n bloß no d\'Schaf – und de steh\'n drent überm Joch, bei de Bauern, von dene mas kafft ham.' }],
      },
      { id: 'holen', chapter: 2, title: 'Über den Pass',
        onStart: [{ do: 'focus', x: CAM_N.x, z: CAM_N.z, dist: CAM_N.dist }],
        intro: [
          { who: 'sepp', text: 'Schau auffi, Vroni: Des is as Schafjoch. Zwölf Schaf wart\'n da drob\'n, da Korbinian von drent hat s\' bis zum Übergang trieb\'n. Hol\'n müaß\'n mia s\' selber.' },
          { who: 'sepp', text: 'Übern Gletscher führt a Steig, mit Stanga markiert. Auf dem bleibt da Schafer – links und rechts san Spalt\'n, so tiaf, dass d\' an Stoa ned aufschlag\'n hörst.' },
          { who: 'vroni', text: 'Dann schicken wir ihn los, solange das Wetter hält. Und wer gerade nichts zu tun hat, geht als Helfer mit.' },
        ],
        goals: [
          { id: 's', type: 'fn', test: () => !!trieb() || Sim.stat('schafe.trieb') > 0, text: 'Schick den Schäfer los: Schäferei anwählen → „Herde vom Pass herunterholen“', mark: 'building:schaeferei', hl: '[data-act="sfT_pass_holen"]' },
          { id: 'j', type: 'fn', test: () => { const t = trieb(); return Sim.stat('schafe.trieb') > 0 || (!!t && (t.phase === 'ziel' || (t.phase === 'rueck' && !t.abbruch))); }, text: 'Die Hirten steigen über den Gletscher zum Schafjoch auf', mark: markTrieb, after: 's' },
          { id: 'h', type: 'fn', test: S => [Sim.stat('schafe.trieb') > 0 && !trieb(), S.sheep.length ? `${S.sheep.length} Schafe` : ''], text: 'Bring die Herde heil herunter auf die Alm', mark: markTrieb, after: 'j' },
        ],
        onComplete: [{ do: 'flag', key: 'k3herde' }, { do: 'call', fn: S => {
          if (kori(S)) return; const b = fold(), d = b ? Sim.doorOf(b) : [0, 0];
          const h = S.buildings.find(q => q.type === 'kammer') || addInto(S, KAMMER[0], KAMMER[1]);   // der Sepp richtet ihm die Kammer überm Heu
          Sim.X.addAgent({ name: 'Korbinian', look: 'knecht', x: d[0] + 2, z: d[1] + 2, home: h ? h.id : null }); Sim.X.assignJobs();
        } }],
        outro: [
          { who: 'korbinian', text: 'Zwölfe hab i g\'habt. Zähl nach.' },
          { who: 'vroni', text: 'Du bist der Korbinian? Der Sepp sagt, keiner kennt das Joch wie du. Bleib doch – überm Heu ist eine Kammer frei, und Arbeit gibt es genug.' },
          { who: 'korbinian', text: '… Passt.' },
        ],
      },
      { id: 'streuner', chapter: 3, title: 'Abseits vom Steig',
        onStart: [{ do: 'call', fn: () => { const b = fold(); if (b) Sim.schafe.scatter(b.id, 3, true); } }, { do: 'toast', text: 'Drei Schafe haben sich von der Herde abgesetzt – Richtung Gletscher.', kind: 'warn' }],
        intro: [
          { who: 'sepp', text: 'Kaum san s\' da, san drei scho wieder furt – d\'Neigier treibt s\' zum Eis auffi. A Schaf, des si verlauft, kimmt alloa nimmer hoam: Da Schafer muaß\'s suach\'n und z\'ruckpfeif\'n.' },
          { who: 'korbinian', text: 'Am Eis is a Schaf g\'schwind weg. A Mensch aa. Oaner hüat\', oaner suacht – nimm an Zwoat\'n.' },
        ],
        goals: [
          { id: 'p', type: 'fn', test: () => Sim.builtOf('schaeferei').some(b => Sim.crewOf(b).length >= 2), text: 'Stelle einen zweiten Schäfer ein (Schäferei anwählen → Personal „+“)', mark: 'building:schaeferei', hl: '[data-act="staff+"]' },
          { id: 's', type: 'strays', text: 'Die Schäfer holen die Streuner zurück zur Herde' },
        ],
        outro: [{ who: 'sepp', text: 'Alle wieder beinand. Aber schau zum Joch, Madl. De Wolk\'nbank da drob\'n – de war vor ana Stund no ned da.' }],
      },
      { id: 'wettersturz', chapter: 4, title: 'Der erste Wettersturz',
        onStart: [{ do: 'weather', type: 'cloudy', dur: 4000 }, { do: 'wettersturz', warn: 65, dur: 110 }],
        intro: [
          { who: 'korbinian', text: 'Wetter kimmt. A Stund, ned länger.' },
          { who: 'sepp', text: 'A Wettersturz, Vroni! Mitt\'n im Summa schneibt\'s da herob\'n, dass d\' d\'Hand ned vor de Aug\'n siehgst. A Herd im Frei\'n stiabt ausanand – de muaß in Pferch, bevor\'s losgeht.' },
          { who: 'sepp', text: 'Und in de Stub\'n werd g\'hoazt, aa im Juli. Jetzt woaßt, wofür da Xaver de Brettl auffitrag\'n hat.' },
        ],
        goals: [
          { id: 'p', type: 'penned', n: 1, text: 'Hol die Herde in den Pferch, bevor es losbricht (Schäferei anwählen → „Herde im Pferch halten“)', mark: 'building:schaeferei', hl: '[data-act="sfKeep"]' },
          { id: 'w', type: 'storm', n: 1, text: 'Überstehe den Wettersturz' },
          { id: 'f', type: 'fn', test: () => { const b = fold(); return !b || !b.keep; }, text: 'Lass die Herde wieder auf die Weide („Herde wieder ausweiden lassen“)', mark: 'building:schaeferei', hl: '[data-act="sfKeep"]', after: 'w' },
        ],
        outro: [{ who: 'vroni', text: 'Schnee im Juli – und eine Stunde später scheint die Sonne, als wär nichts gewesen. Sepp, hier oben muss man dem Himmel aufs Maul schauen.' }],
      },
      { id: 'sommer', chapter: 5, title: 'Der erste Sommer',
        onStart: [nextMorning(7.5, 12), { do: 'weather', type: 'clear', dur: 4000 }, { do: 'trader' }],
        intro: [
          { who: 'xaver', text: 'Da schau her, es lebt\'s no! I hab Brettl dabei und a Sackl Proviant. Und wenn eich a Schaf abgeht: A Wort g\'nügt, dann treib i oans vom Tal auffa – zehn Taler as Stück.' },
          { who: 'vroni', text: 'Zwölf Schafe wollen wir über den Sommer bringen. Und einen Stoß Brennholz für den nächsten Wettersturz – der kommt bestimmt.' },
        ],
        goals: [
          { id: 'n', type: 'sheep', n: HERDE, text: `Halte ${HERDE} Schafe auf der Alm (fehlt eines: Schäferei anwählen → „Schaf kaufen“)`, mark: 'building:schaeferei', hl: '[data-act="sfBuy1"]' },
          { id: 'h', type: 'res', key: 'bretter', n: 14, text: 'Lege 14 Bretter Brennholz zurück', mark: 'trader', hl: '#trade-btn' },
          { id: 'p', type: 'res', key: 'proviant', n: 80, text: 'Proviant für die nächsten Wochen: 80', mark: 'trader', hl: '#trade-btn' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [
          { who: 'sepp', text: 'Hörst as, Vroni? D\'Schelln von de Schaf, und sunst nix. So war\'s, wia i a Bua war.' },
          { who: 'korbinian', text: 'D\'Woll steht guat. Bald is Schurzeit.' },
        ],
      },
    ],
    victory: { title: 'Über den Pass', text: 'Eine Herde vom Schafjoch geholt, drei Ausreißer am Gletscherrand wieder eingefangen und den ersten Schnee im Juli überstanden: Die verlassene Jochalm hat wieder Leben – und einen schweigsamen Bergführer dazu.',
      stats: S => [['schaf', S.sheep.length, 'Schafe auf der Jochalm'], ['wettersturz', Sim.stat('berg.wetterstuerze'), 'Wettersturz überstanden'], ['bretter', Math.floor(S.res.bretter), 'Bretter Brennholz'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse']] },
  };

  // ============================== 2 · Wolle und Wetter ============================
  const LODEN = 12;
  MISSIONS.wolle = {
    id: 'wolle', campaign: 'schafe', title: 'Wolle und Wetter', season: 'sommer', diff: 'normal', map: MAP, tradeGoals: { loden: LODEN },
    deadline: { day: 3, clock: 18, label: 'Liefertermin', text: 'Der dritte Abend ist da, und die zwölf Ballen Loden liegen nicht beisammen. Der Xaver kauft sein Tuch jetzt beim Weber im Tal – „der liefert, aa wenn\'s schneibt“, sagt er.' },
    start: {
      clock: 7.5, weather: 'clear', ration: 1, camera: CAM,
      res: { taler: 80, bretter: 22, proviant: 150, bergzeug: 3 },
      buildings: ALM2, agents: [VRONI, SEPP, KORI], unlocked: UNLOCK,
    },
    setup: S => prep(S, { lvl: { wohnhuette: 1, almhaus: 1 }, annex: [KAMMER], knechte: 7, sheep: 20, wool: [0.955, 1] }),
    fail: [{ test: S => S.sheep.length < 6, text: 'Die Herde ist zusammengeschmolzen. Ohne Schafe keine Wolle, ohne Wolle kein Loden – der Xaver zieht ohne Tuch ins Tal.' }, lostKori],
    steps: [
      { id: 'schur', chapter: 1, title: 'Schurzeit',
        intro: [
          { who: 'korbinian', text: 'D\'Woll is reif.' },
          { who: 'sepp', text: 'Recht hat er. Im Fruahsumma und im Hirgst werd g\'schor\'n: Da Schafer packt as Schaf, und a Viertelstund später liegt a Büschl Woll da. Zu zwoat geht\'s doppelt so g\'schwind.' },
          { who: 'xaver', text: `Woll kauf i eich ab, Vroni – aber für an Lod\'n zahl i as Sechsfache. ${LODEN} Ball\'n brauch i, am dritt\'n Tag auf d\'Nacht hol i s\'. D\'Jaga im Tal wart\'n scho drauf.` },
        ],
        goals: [
          { id: 'p', type: 'fn', test: () => Sim.builtOf('schaeferei').some(b => Sim.crewOf(b).length >= 2), text: 'Stelle einen zweiten Schäfer ein (Schäferei anwählen → Personal „+“)', mark: 'building:schaeferei', hl: '[data-act="staff+"]' },
          { id: 's', type: 'stat', key: 'schafe.geschoren', n: 6, text: 'Lass 6 Schafe scheren – die Schäfer greifen von selbst zur Schere' },
        ],
        outro: [{ who: 'vroni', text: 'Vier Bündel Wolle von jedem Schaf! Aber ein Bündel Wolle ist noch kein Tuch, Sepp.' }],
      },
      { id: 'webstube', chapter: 2, title: 'Spinnrad und Webstuhl',
        unlock: ['webstube'],
        intro: [
          { who: 'sepp', text: 'A Spinnradl und a Webstuhl passn unters Dach vom Almhaus – klick\'s o und bau d\'Webstub\'n ei. Aus zwoa Büschl Woll werd a Ball\'n Lod\'n: dicht, warm, und koa Reg\'n kimmt durch.' },
          { who: 'vroni', text: 'Und wenn zwei am Webstuhl sitzen, klappert er doppelt so oft. Leute haben wir genug.' },
        ],
        goals: [
          { id: 'b', type: 'built', b: 'webstube', n: 1, text: 'Baue eine Spinn- und Webstube ins Almhaus ein (Almhaus anwählen → „Einbauen“)', mark: 'building:almhaus', hl: '[data-act="annex:webstube"]' },
          { id: 'p', type: 'fn', test: () => Sim.builtOf('webstube').some(b => Sim.crewOf(b).length >= 2), text: 'Setze eine zweite Weberin an den Webstuhl (Webstube anwählen → Personal „+“)', mark: 'building:webstube', hl: '[data-act="staff+"]', after: 'b' },
          { id: 'l', type: 'stat', key: 'produced.loden', n: 2, text: 'Webe die ersten 2 Ballen Loden', after: 'b' },
        ],
        outro: [{ who: 'sepp', text: 'Greif\'n o, Madl. Des is a Tuach! Da draus hat mei Vata an Janker g\'habt, der hat eahm vierzg Winter g\'halt\'n.' }],
      },
      { id: 'janker', chapter: 3, title: 'Lodenjanker',
        intro: [
          { who: 'korbinian', text: 'Erst d\'Leut. Dann da Handl.' },
          { who: 'sepp', text: 'Er moant: A jeder da herob\'n kriagt z\'erst sein Janker, bevor a Ball\'n ins Tal geht. Wer an Lod\'n tragt, friert im Wettersturz ned – und in da Stub\'n brauchst a Drittl weniger Holz.' },
          { who: 'vroni', text: 'So machen wir es. Die Webstube gibt die Janker von selbst aus, solange Loden da ist.' },
        ],
        goals: [
          { id: 'j', type: 'janker', text: 'Statte alle Leute mit einem Lodenjanker aus (ein Ballen Loden je Kopf)' },
        ],
        outro: [{ who: 'vroni', text: 'Steht dir gut, Sepp. Fast wie ein Jäger schaust du aus.' }, { who: 'sepp', text: 'Fast.' }],
      },
      { id: 'hahn', chapter: 4, title: 'Der Wetterhahn',
        unlock: ['wetterhahn'],
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'sepp', text: 'Da Korbinian riacht as Wetter. Mia andern brauch\'n an Wetterhahn: Wenn der jäh nach Nord\'n draht, is in ana guat\'n Stund da Wettersturz da.' },
          { who: 'xaver', text: 'Brettl hätt i dabei. Nimm gnua, Vroni: Wenn\'s da herob\'n schneibt, frisst a jed\'s Haus a Scheitl nach\'m andern – aa im Hochsumma.' },
        ],
        goals: [
          { id: 'b', type: 'built', b: 'wetterhahn', n: 1, text: 'Stelle einen Wetterhahn auf (Bauleiste: ein Kleinbau)', hl: '[data-build="wetterhahn"]', mark: [HAHN.x, HAHN.z] },
          { id: 'h', type: 'res', key: 'bretter', n: 16, text: 'Lege 16 Bretter Brennholz zurück', mark: 'trader', hl: '#trade-btn' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'korbinian', text: 'Der Gockel draht si.' }],
      },
      { id: 'sturz', chapter: 5, title: 'Schnee im Hochsommer',
        onStart: [nextMorning(6, 14), { do: 'weather', type: 'cloudy', dur: 4000 }, { do: 'wettersturz', warn: 70, dur: 140 }],
        intro: [
          { who: 'sepp', text: 'Nach Nord\'n! Und as Wetterglasl fallt wia a Stoa. Vroni, des werd a g\'scheiter Wettersturz – d\'Herd muaß in Pferch, und zwar glei.' },
          { who: 'vroni', text: 'Diesmal sind wir gerüstet: Holz im Haus, Loden am Leib. Soll er kommen.' },
        ],
        goals: [
          { id: 'p', type: 'penned', n: 1, text: 'Hol die Herde in den Pferch, bevor es losbricht (Schäferei anwählen → „Herde im Pferch halten“)', mark: 'building:schaeferei', hl: '[data-act="sfKeep"]' },
          { id: 'w', type: 'storm', n: 1, text: 'Überstehe den Wettersturz – in den Stuben wird geheizt' },
          { id: 'f', type: 'fn', test: () => { const b = fold(); return !b || !b.keep; }, text: 'Lass die Herde wieder auf die Weide', mark: 'building:schaeferei', hl: '[data-act="sfKeep"]', after: 'w' },
          { id: 's', type: 'strays', text: 'Kein Schaf ist mehr verlaufen', after: 'w' },
        ],
        outro: [{ who: 'sepp', text: 'Koa oanzig\'s Schaf fehlt, und g\'frorn hat aa koana. So g\'hört si des.' }],
      },
      { id: 'liefern', chapter: 6, title: 'Zwölf Ballen Loden',
        onStart: [{ do: 'trader' }],
        // noch ein Wettersturz, mitten in die Arbeit hinein – der Wetterhahn kündigt ihn an
        timers: [{ id: 'sturz2', at: 10, do: [{ do: 'wettersturz', warn: 50, dur: 90 }] }],
        intro: [
          { who: 'xaver', text: `So, Vroni: ${LODEN} Ball\'n Lod\'n, wia ausg\'macht. I wart beim Almhaus. Aber schau zum Gockel – der g\'fallt ma heit scho wieder ned.` },
          { who: 'sepp', text: 'Wenn\'s pressiert: Schalt in da Webstub\'n d\'Janker aus, dann bleibt a jeder Ball\'n für\'n Handl. Und d\'Schaf, de no Woll trag\'n, schert da Schafer von selber.' },
        ],
        goals: [
          { id: 's', type: 'stat', key: 'sold.loden', n: LODEN, text: `Verkaufe dem Händler ${LODEN} Ballen Loden`, mark: 'trader', hl: '#trade-btn' },
          { id: 'w', type: 'storm', n: 2, text: 'Überstehe auch den zweiten Wettersturz – die Herde gehört wieder in den Pferch', mark: 'building:schaeferei', hl: '[data-act="sfKeep"]' },
          { id: 'n', type: 'sheep', n: 16, text: 'Bring mindestens 16 Schafe durch die Wetterstürze' },
        ],
        outro: [
          { who: 'xaver', text: 'Zehne, elfe, zwölfe. Des is a War\'! Vroni, wennst so weitermachst, trag\'n s\' im Tal bald bloß no Jochalm-Lod\'n.' },
          { who: 'korbinian', text: 'Guat\'s Tuach. … Wölf hab i g\'spürt, drent am Bergsee. No weit weg.' },
        ],
      },
    ],
    victory: { title: 'Wolle und Wetter', text: 'Geschoren, gesponnen, gewebt: Zwölf Ballen Loden ziehen auf den Mulis ins Tal, und auf der Jochalm trägt jeder seinen Janker. Zweimal hat es mitten im Sommer geschneit – gefroren hat keiner.',
      stats: S => [['loden', Sim.stat('produced.loden'), 'Ballen Loden gewebt'], ['wolle', Sim.stat('schafe.geschoren'), 'Schafe geschoren'], ['wettersturz', Sim.stat('berg.wetterstuerze'), 'Wetterstürze überstanden'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse']] },
  };

  // ============================== 3 · Der Hirtenhund ==============================
  const ZIEL = 22, HALTEN = 20;
  MISSIONS.hirtenhund = {
    id: 'hirtenhund', campaign: 'schafe', title: 'Der Hirtenhund', season: 'sommer', diff: 'normal', map: MAP, tradeGoals: {},
    start: {
      clock: 7.5, weather: 'clear', ration: 1, camera: CAM,
      res: { taler: 170, bretter: 30, proviant: 170, wolle: 6, loden: 2, bergzeug: 3 },
      buildings: ALM3, agents: [VRONI, SEPP, KORI], unlocked: UNLOCK2,
    },
    setup: S => { prep(S, { lvl: { wohnhuette: 1, almhaus: 1 }, annex: [KAMMER, WEB], knechte: 7, sheep: 15, wool: [0.2, 0.7], janker: true, staff: { schaeferei: 2 } }); S.flags.k3herde = true; },
    fail: [lostFlock(8), lostPeople, lostKori],
    steps: [
      { id: 'hund', chapter: 1, title: 'Ein Hund muss her',
        onStart: [{ do: 'trader' }, { do: 'call', fn: () => { const b = fold(); if (b) Sim.schafe.scatter(b.id, 4, true); } }],
        intro: [
          { who: 'sepp', text: 'Scho wieder vier Schaf furt! D\'Schafer renna si d\'Fiaß wund, und derweil stiabt da Rest ausanand. So werd des nix, Vroni.' },
          { who: 'xaver', text: 'Drum hab i eich wen mitbracht. A Hirtenhund, vom alt\'n Schafer z\'Hinterberg: Der holt da an Streuner, bevor da Schafer sein Huat aufhat. Zwanzg Taler – und der is jed\'n wert.' },
          { who: 'korbinian', text: 'A guater Hund. Nimm\'n.' },
        ],
        goals: [
          { id: 'd', type: 'fn', test: S => S.dogs.length > 0, text: 'Kaufe den Hirtenhund (Schäferei anwählen → „Hirtenhund kaufen“)', mark: 'building:schaeferei', hl: '[data-act="sfDog"]' },
          { id: 's', type: 'strays', text: 'Der Hund treibt die Streuner zurück zur Herde', after: 'd' },
        ],
        outro: [{ who: 'vroni', text: 'Hast du das gesehen? Wie ein Pfeil den Hang hinauf, einmal gebellt – und die vier trotten brav zurück.' }],
      },
      { id: 'herde', chapter: 2, title: 'Eine größere Herde',
        intro: [
          { who: 'vroni', text: `Mit dem Hund können wir uns mehr zutrauen. ${ZIEL} Schafe soll die Herde haben, bevor der Sommer um ist – der Xaver treibt uns welche vom Tal herauf.` },
          { who: 'sepp', text: 'Dreißg fasst da Pferch. Aber denk dro: A jed\'s Schaf mehra is aa a Schaf mehra, des da Wolf hol\'n ko.' },
        ],
        goals: [
          { id: 'n', type: 'sheep', n: ZIEL, text: `Bring die Herde auf ${ZIEL} Schafe (Schäferei anwählen → „5 kaufen“)`, mark: 'building:schaeferei', hl: '[data-act="sfBuy5"],[data-act="sfBuy1"]' },
          { id: 'a', type: 'fn', test: S => !S.schafe.cars.length && S.sheep.length >= ZIEL, text: 'Warte, bis die gekauften Tiere vom Tal heraufgestiegen sind', after: 'n' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'korbinian', text: 'Spur\'n am Bach. Zwoa Wölf. Heit Nacht.' }],
      },
      { id: 'anschlagen', chapter: 3, title: 'Er schlägt an',
        onStart: [toEvening(19.2), { do: 'flag', key: 'wehr' }],
        intro: [
          { who: 'sepp', text: 'Wölf! Hörst, wia da Hund oschlagt? Der hat s\' in da Nas\'n, lang bevor mia s\' seh\'n – und d\'Schaf dränga von selber zum Pferch.' },
          { who: 'sepp', text: 'Aber alloa g\'winnt er ned geg\'n zwoa. Biet d\'Leut auf und stell s\' zur Schäferei. A Hund, der an Wolf stellt, und zwoa Mannsbilder dahinter – des mog koa Wolf.' },
        ],
        timers: [{ id: 'wolf', at: 4, do: [wolves(2, 'west', 35)] }],
        goals: wehrSteps(2, 'Vertreibe die Wölfe – der Hund stellt sie, die Wehrleute helfen ihm', 1),
        outro: [{ who: 'vroni', text: 'Sie sind fort. Und er hat sich hingestellt, Sepp, vor die ganze Herde. Dem koch ich heute was.' }],
      },
      { id: 'streife', chapter: 4, title: 'Streife ums Vieh',
        onStart: [NIGHT_TO_MORNING, { do: 'weather', type: 'clear', dur: 4000 }],
        intro: [
          { who: 'korbinian', text: 'De kemman wieder. A Rudel, des a Herd g\'fund\'n hat, bleibt dro.' },
          { who: 'sepp', text: 'Dann geh\'n ma eahna entgeg\'n. Biet zwoa Leut auf und schick s\' auf Streif\' um d\'Alm: Wer draußt umanandgeht, siehgt an Wolf, lang bevor er bei de Schaf is.' },
        ],
        timers: [{ id: 'rudel', when: () => Sim.stat('kampf.streifen') > 0, do: [wolves(3, 'sued', 45)] }],
        goals: [
          { id: 'auf', type: 'fn', test: () => Sim.kampf.wehr().length >= 2 || Sim.stat('kampf.streifen') > 0, text: 'Biete mindestens zwei Leute auf (Bewohner anwählen → „Aufbieten“)', hl: '[data-act="kMuster"]', mark: markWehr },
          { id: 'st', type: 'stat', key: 'kampf.streifen', n: 1, text: 'Schick sie auf Streife (Wehrmann anwählen → „Um die Alm“ oder „Streife festlegen“)', hl: '[data-act="kPre_alm"],[data-act="kPatrol"]', after: 'auf' },
          { id: 'weg', type: 'noFoes', n: 2, text: 'Die Streife meldet das Rudel – vertreibe es', mark: 'foe', after: 'st' },
        ],
        outro: [{ who: 'sepp', text: 'Drei warn\'s diesmal, und koa Schaf hat\'s kost\'. Lass d\'Streif\' ruhig weitergeh\'n – wer woaß, was no kimmt.' }],
      },
      { id: 'unwetter', chapter: 5, title: 'Versprengt',
        onStart: [{ do: 'weather', type: 'cloudy', dur: 4000 }, { do: 'call', fn: () => { if (Sim.kampf.wehr().length) Sim.kampf.dismiss('all'); } }],
        intro: [
          { who: 'sepp', text: 'Schau, wia schwarz\'s überm Bergsee steht. A Gwitter! Bei Blitz und Dunner rennt a Schaf, so weit\'s d\'Fiaß trag\'n – und d\'Herd is grad wieder draußt auf da Woad.' },
          { who: 'vroni', text: 'Dann zeigt sich, was der Hund wert ist. Jedes Schaf, das er vor der Nacht nicht findet, findet der Wolf.' },
        ],
        // das Gewitter bricht los, sobald die Herde wieder draußen weidet – und versprengt ein Drittel
        timers: [{ id: 'weg', at: 6, when: () => { const f = flock(); return !f || !f.n || (f.mode === 'graze' && f.out >= 8); }, do: [{ do: 'weather', type: 'storm', dur: 70, then: 'cloudy', thenDur: 4000 },
          { do: 'call', fn: S => { const b = fold(); if (b) Sim.schafe.scatter(b.id, 7, true); S.flags.k3versprengt = true; } }, { do: 'toast', text: 'Blitz und Donner! Die Herde stiebt auseinander – sieben Schafe sind über alle Hänge.', kind: 'warn' }] }],
        goals: [
          { id: 't', type: 'flag', key: 'k3versprengt', text: 'Ein Gewitter zieht über die Jochalm' },
          { id: 's', type: 'strays', text: 'Hund und Schäfer holen die versprengten Schafe zurück', after: 't' },
          { id: 'n', type: 'sheep', n: HALTEN, text: `Die Herde zählt wieder mindestens ${HALTEN} Schafe (sonst: Schäferei → „Schaf kaufen“)`, mark: 'building:schaeferei', hl: '[data-act="sfBuy1"]', after: 't' },
        ],
        outro: [{ who: 'korbinian', text: 'Alle da. … D\'Wölf ham zuag\'schaut.' }],
      },
      { id: 'wolfszeit', chapter: 6, title: 'Wolfszeit',
        onStart: [{ do: 'season', to: 'herbst' }, toEvening(18.6), { do: 'weather', type: 'cloudy', dur: 4000 }],
        intro: [
          { who: 'sepp', text: 'Hirgst is, und d\'Wölf san hungrig. Des Rudel is da Herd den ganz\'n Summa nachg\'schlich\'n – heit Nacht woll\'n s\' as wiss\'n.' },
          { who: 'sepp', text: 'Halt d\'Schaf im Pferch, biet d\'Leut auf und lass an Hund bei da Herd. Und wenn da erste Schwung furt is: ned glei hoamschick\'n. De kemman öfter ois oamoi.' },
        ],
        timers: [
          { id: 'w1', at: 5, do: [wolves(3, 'west', 40)] },
          { id: 'w2', when: () => raidOver(3), do: [wolves(3, 'ost', 40), { do: 'toast', text: 'Der Hund knurrt wieder: Das Rudel ist nicht weit gelaufen.', kind: 'warn' }] },
          { id: 'w3', when: () => raidOver(4), do: [wolves(4, 'west', 40), { do: 'toast', text: 'Noch einmal! Diesmal kommt das Rudel mit Verstärkung.', kind: 'warn' }] },
          // nach der Wolfszeit steigt der Xaver herauf: Wer Schafe verloren hat, kann Wolle, Loden und Felle zu Geld machen und nachkaufen
          { id: 'xaver', when: () => raidOver(5), do: [{ do: 'clock', to: 7.5, when: [20, 7.5], nextDay: true, fade: true, text: 'Am Morgen danach …' }, { do: 'trader' }] },
        ],
        goals: [
          { id: 'p', type: 'fn', test: () => { const b = fold(); return !b || !!b.keep || Sim.stat('kampf.ueberfaelle') >= 5; }, text: 'Halte die Herde im Pferch (Schäferei anwählen → „Herde im Pferch halten“)', mark: 'building:schaeferei', hl: '[data-act="sfKeep"]' },
          { id: 'auf', type: 'fn', test: () => Sim.kampf.wehr().length >= 3 || raidOver(5), text: 'Biete mindestens drei Leute auf', hl: '[data-act="kMuster"]', mark: markWehr },
          { id: 'weg', type: 'noFoes', n: 5, text: 'Überstehe die Wolfszeit: Das Rudel kommt dreimal', mark: 'foe', after: 'auf' },
          { id: 'n', type: 'sheep', n: HALTEN, text: `Halte die Herde bei mindestens ${HALTEN} Schafen (fehlen welche: Der Xaver kauft Wolle, Loden und Felle – Schäferei → „Schaf kaufen“)`, mark: 'building:schaeferei', hl: '[data-act="sfBuy1"]', after: 'weg' },
          { id: 'heim', type: 'wehr', max: 0, text: 'Schick die Leute zurück an die Arbeit und lass die Herde wieder hinaus', hl: '#kampf-all', after: 'weg' },
        ],
        onComplete: [{ do: 'traderGo' }, { do: 'call', fn: () => { const b = fold(); if (b) Sim.schafe.keep(b.id, false); if (Sim.kampf.patrol) for (const p of Sim.kampf.patrol.list().slice()) Sim.kampf.patrol.clear(p.id); } }],
        outro: [
          { who: 'sepp', text: 'Des war\'s. A Rudel, des dreimoi auf d\'Nas\'n kriagt hat, suacht si a leichtere Beut\'.' },
          { who: 'vroni', text: 'Und der da liegt vorm Pferch und tut, als wär nichts gewesen. Korbinian – was sagst du?' },
          { who: 'korbinian', text: 'Guater Hund.' },
        ],
      },
    ],
    victory: { title: 'Der Hirtenhund', text: 'Eine Herde von über zwanzig Schafen, ein Rudel, das dreimal kam und dreimal abzog, und kein Streuner, der nicht heimgefunden hätte. Auf der Jochalm weiß jetzt jeder, wer nachts vor dem Pferch liegt.',
      stats: S => [['schaf', S.sheep.length, 'Schafe in der Herde'], ['hund', Sim.stat('schafe.hundAlarm'), 'Mal hat der Hund angeschlagen'], ['pop', Sim.stat('kampf.ueberfaelle'), 'Wolfsrudel vertrieben'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse']] },
  };

  // ================================ 4 · Steinschlag ===============================
  const PASS_SEGS = ['vorfeld', 'zunge', 'bruch', 'firn', 'joch'], GEFUEHRT = 3;
  const einzel = S => (S.guests || []).find(g => g.id === S.flags.k3einzel) || null;
  MISSIONS.steinschlag = {
    id: 'steinschlag', campaign: 'schafe', title: 'Steinschlag', season: 'sommer', diff: 'normal', map: MAP, tradeGoals: {},
    start: {
      clock: 7, weather: 'clear', ration: 1, camera: CAM, ruf: 44,
      res: { taler: 190, bretter: 44, proviant: 180, bergkaese: 10, sirup: 12, speck: 8, wolle: 8, loden: 3, bergzeug: 4 },
      buildings: ALM4, agents: [VRONI, SEPP, KORI], unlocked: UNLOCK4,
    },
    setup: S => { prep(S, { lvl: { wohnhuette: 1, almhaus: 1 }, annex: [KAMMER, WEB], knechte: 11, sheep: 20, wool: [0.2, 0.7], dog: true, janker: true }); S.flags.k3herde = true; },
    fail: [lostFlock(6), lostPeople, lostKori],
    steps: [
      { id: 'fuehrer', chapter: 1, title: 'Der Bergführer',
        intro: [
          { who: 'vroni', text: 'Ein Gasthaus auf der Jochalm! Der Xaver sagt, im Tal reden sie von nichts anderem als vom Eiskogel überm Schafjoch – und jeder Zweite will hinauf. Aber allein über den Gletscher, Sepp?' },
          { who: 'sepp', text: 'Alloa geht da koana auffi, des gibt bloß Tote. Aber mia ham oan, der as Joch kennt wia sei Westntasch\'n. Mach an Korbinian zum Bergführer: acht Taler zahlt a jeder, den er auffibringt.' },
          { who: 'korbinian', text: 'Führ\'n tua i. Aber da Steig is nix für Stadtleut. Der g\'hört g\'richt.' },
        ],
        goals: [
          { id: 'g', type: 'fn', test: () => !!Sim.schafe.guide(), text: 'Mache Korbinian zum Bergführer (Korbinian anwählen → „Zum Bergführer machen“)', mark: markKori, hl: '[data-act="sfGuideOn"]' },
        ],
        outro: [{ who: 'korbinian', text: 'Stanga z\'erst. Im Nebel find\'t da sunst koana an Weg.' }],
      },
      { id: 'stangen', chapter: 2, title: 'Stangen und Steinmänner',
        onStart: [{ do: 'focus', x: CAM_N.x, z: CAM_N.z, dist: CAM_N.dist }],
        intro: [
          { who: 'sepp', text: 'Da Steig hat fünf Abschnitt, vom Gletschervorfeld bis zum Jochsteig, und a jeder hat sei eigne G\'fahr. An da Kapell\'n siehgst as: „Steig und Gipfel“.' },
          { who: 'sepp', text: 'Fang unt o: Stanga und Stoamandl im Vorfeld, zwoa Brettl, und da Steig bleibt aa im Nebel zum Find\'n. A Bautrupp steigt von selber auffi – da Korbinian vorndro.' },
        ],
        goals: [
          { id: 'v', type: 'seg', seg: 'vorfeld', text: 'Sichere das Gletschervorfeld mit Stangen und Steinmännern (Kapelle anwählen → „Steig und Gipfel“)', mark: 'building:kapelle', hl: hlSeg('vorfeld', 'stangen') },
        ],
        outro: [{ who: 'korbinian', text: 'Steht. Jetzt as Eis.' }],
      },
      { id: 'stege', chapter: 3, title: 'Über die Spalten',
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'xaver', text: 'Eis\'nzeug hab i dabei: Klammern, Drahtseil, Beschläg. Sechs Taler as Bündel – a Stadtherr, der in a Spalt\'n fallt, kost\' di mehra, Vroni.' },
          { who: 'sepp', text: 'Über d\'Gletscherzung und übern Spalt\'nbruch g\'hör\'n Loatern und Steg, sunst deckt da erste Neischnee d\'Spalt\'n zua und koana siehgt s\' mehr. Zwoa Trupps kenna z\'gleich bau\'n.' },
          { who: 'sepp', text: 'Und aufs Eis geht ma ned in de Holzschuah: In da Kammer hängt Bergzeug, vier Stück – Soal, Steigeis\'n, Pickel. A jeder nimmt si oans und bringt\'s wieder. Wer ohne geht, den holt d\'Spalt\'n.' },
        ],
        goals: [
          { id: 'e', type: 'res', key: 'eisen', n: 2, text: 'Kaufe Eisenzeug beim Händler (je Steg ein Bündel)', mark: 'trader', hl: '#trade-btn' },
          { id: 'z', type: 'seg', seg: 'zunge', art: 'steg', text: 'Gletscherzunge: baue Leitern und Stege', mark: markRoute(5), hl: hlSeg('zunge', 'steg') },
          { id: 'b', type: 'seg', seg: 'bruch', art: 'steg', text: 'Spaltenbruch: baue Leitern und Stege', mark: markRoute(8), hl: hlSeg('bruch', 'steg') },
        ],
        outro: [{ who: 'vroni', text: 'Jetzt kommt man trockenen Fußes über jede Spalte. Fehlt noch das letzte Stück unterm Joch – da, wo es so steil wird.' }],
      },
      { id: 'rinne', chapter: 4, title: 'Steinschlag!',
        intro: [
          { who: 'korbinian', text: 'D\'Jochrinn. Da kemman Stoana, jed\'n Tag. A Drahtseil brauch\'s, zum Festhalt\'n.' },
          { who: 'sepp', text: 'Drei Bündl Eis\'n und zwoa Brettl fürs Seil. Und merk da, Vroni: Was da Berg oamoi troffa hat, g\'hört ausbessert – a halbert\'s Seil halt\' bloß an halbert\'n Mo.' },
        ],
        timers: [{ id: 'stein', when: () => { const s = segOf('joch'); return !!s && (s.arten.seil || 0) >= 0.99; }, do: [{ do: 'call', fn: () => Sim.berg.hazard('rockfall', 'jochrinne') }, { do: 'toast', text: 'Es poltert in der Jochrinne!', kind: 'warn' }] }],
        goals: [
          { id: 'e', type: 'fn', test: S => S.res.eisen >= 3 || !!(segOf('joch') || {}).job || ((segOf('joch') || { arten: {} }).arten.seil || 0) > 0, text: 'Kaufe 3 Bündel Eisenzeug für das Drahtseil', mark: 'trader', hl: '#trade-btn' },
          { id: 's', type: 'fn', test: () => Sim.stat('ev.rockfall') > 0 || ((segOf('joch') || { arten: {} }).arten.seil || 0) >= 0.99, text: 'Jochsteig: spanne Drahtseil und Klammern', mark: markRoute(14), hl: hlSeg('joch', 'seil') },
          { id: 'f', type: 'evDone', ev: 'rockfall', text: 'Steinschlag in der Jochrinne – warte, bis sich der Staub legt', after: 's' },
          { id: 'r', type: 'seg', seg: 'joch', art: 'seil', text: 'Bessere das getroffene Drahtseil aus („Steig und Gipfel“ → Jochsteig → „Ausbessern“)', mark: 'building:kapelle', hl: hlSeg('joch', 'seil'), after: 'f' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'sepp', text: 'Grad no guat ganga – a Stund später, und da waar oana dring\'hängt. Jetzt woaßt, warum i sag: da Berg schlaft nia.' }],
      },
      { id: 'lahner', chapter: 5, title: 'Unterm Lahner',
        intro: [
          { who: 'korbinian', text: 'Oans fehlt. As Firnfeld unterm Westlahner. Nach Neischnee kimmt da a Brettl oba, des reißt alle mit.' },
          { who: 'sepp', text: 'A Lawinenverbau g\'hört über\'n Steig: Schneerech\'n aus Stämm, zehn Brettl. Dann is da Weg bis zum Joch g\'richt, vom erst\'n Stoamandl bis zum letzt\'n Hak\'n.' },
        ],
        goals: [
          { id: 'l', type: 'seg', seg: 'firn', art: 'verbau', text: 'Firnfeld unterm Lahner: baue den Lawinenverbau am Steig', mark: markRoute(11), hl: hlSeg('firn', 'verbau') },
          { id: 'a', type: 'fn', test: () => { const v = PASS_SEGS.filter(id => (segOf(id) || {}).sicher >= 0.3).length; return [v >= 5, cnt(v, 5)]; }, text: 'Alle fünf Abschnitte bis zum Schafjoch sind gesichert', after: 'l' },
        ],
        outro: [{ who: 'korbinian', text: 'Bis zum Joch. Weiter ned.' }],
      },
      { id: 'klettersteig', chapter: 6, title: 'Die Wand',
        onStart: [{ do: 'trader' }, { do: 'focus', x: -68, z: -144, dist: 190 }],   // Blick vom Joch hinüber zum Eiskogel (Karte „mittel“)
        intro: [
          { who: 'vroni', text: 'Bis zum Joch ist der Steig gerichtet. Aber die Herrschaften im Tal reden nicht vom Joch, Korbinian. Sie reden vom Eiskogel – vom Gipfel.' },
          { who: 'korbinian', text: 'Vom Joch umi is Fels. A Wand. Dann da Grat. Ohne Seil geht da koana auffi – i aa ned, ned mit Gäst.' },
          { who: 'sepp', text: 'A Klettersteig g\'hört her, Madl: Drahtseil und Klammern in d\'Felsstuf\'n, dann am Gipfelgrat – je drei Bündl Eis\'n und zwoa Brettl. Z\'erst d\'Wand, sunst kimmt da Trupp gar ned zum Grat. Und in\'n Fels steigt ma bloß mit Bergzeug.' },
        ],
        goals: [
          { id: 'e', type: 'fn', test: S => { const n = ['wand', 'grat'].filter(id => { const q = segOf(id) || { arten: {} }; return !!q.job || (q.arten.seil || 0) > 0; }).length; return S.res.eisen + n * 3 >= 6; }, text: 'Kaufe 6 Bündel Eisenzeug für zwei Drahtseile', mark: 'trader', hl: '#trade-btn' },
          { id: 'w', type: 'seg', seg: 'wand', art: 'seil', text: 'Felsstufe über dem Joch: spanne Drahtseil und Klammern („Steig und Gipfel“ → Felsstufe)', mark: () => { const m = (segOf('wand') || {}).mitte; return m && { x: m[0], z: m[1], h: 6 }; }, hl: hlSeg('wand', 'seil') },
          { id: 'g', type: 'seg', seg: 'grat', art: 'seil', text: 'Gipfelgrat: spanne Drahtseil und Klammern – dann ist der Klettersteig auf den Eiskogel gangbar', mark: () => { const m = (segOf('grat') || {}).mitte; return m && { x: m[0], z: m[1], h: 6 }; }, hl: hlSeg('grat', 'seil'), after: 'w' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'korbinian', text: 'Hebt. Jetzt derf\'n s\' kemma.' }],
      },
      { id: 'gaeste', chapter: 7, title: 'Zahlende Gäste',
        onStart: [nextMorning(8, 9.5), { do: 'weather', type: 'clear', dur: 4000 }],
        // Jeden Morgen sitzt eine Gruppe beim Frühstück, die auf den Eiskogel will – so lange, bis genug Gäste oben waren (wer den Vormittag verpasst
        // oder den Führer anderswo eingespannt hat, bekommt am nächsten Tag eine neue Gelegenheit)
        tick: S => {
          if (Sim.stat('schafe.gefuehrt') >= GEFUEHRT || S.flags.k3gruppe === S.day || S.clock < 7.5 || S.clock > 10 || Sim.schafe.tour() || !Sim.builtOf('wirtshaus').length) return;
          if ((S.guests || []).some(g => g.goal === 'gipfel' && !g.summited && g.id !== S.flags.k3einzel)) return;
          S.flags.k3gruppe = S.day; Sim.gaeste.spawn(GEFUEHRT, { goal: 'gipfel', arrived: true });
          Bus.emit('toast', 'Drei Gäste sitzen beim Frühstück im Gasthaus – sie wollen mit dem Bergführer auf den Eiskogel.', 'good');
        },
        timers: [
          // Während der Führer mit der Gruppe am Eis ist, steigt ein Einzelgänger auf eigene Faust hinterher – und versteigt sich
          { id: 'einzel', when: S => { const t = Sim.schafe.tour(); return !!t && t.st === 'oben'; }, do: [{ do: 'guests', n: 1, opt: { goal: 'gipfel', arrived: true, stur: true }, name: 'Herr Praxmarer', flag: 'k3einzel' },
            { do: 'call', fn: S => { if (S.flags.k3einzel === -1) S.flags.k3weg = true; } }, { do: 'toast', text: 'Ein Herr mit Spazierstock fragt im Gasthaus nach dem Weg zum Eiskogel – und wartet nicht auf den Führer.', kind: 'warn' }] },
          { id: 'verstiegen', when: S => { const g = einzel(S); return !!g && g.state === 'away'; }, do: [{ do: 'call', fn: S => { if (!Sim.schafe.accident(S.flags.k3einzel)) S.flags.k3weg = true; } }] },
          { id: 'fort', when: S => S.flags.k3einzel > 0 && !einzel(S), do: [{ do: 'flag', key: 'k3weg' }] },
        ],
        intro: [
          { who: 'vroni', text: 'Die ersten drei sitzen schon beim Frühstück: zwei Herren aus der Stadt und eine Dame mit Schleier am Hut. Sie wollen auf den Eiskogel, alle drei.' },
          { who: 'korbinian', text: 'Am Seil. Hinter mir. Koana geht alloa. Bergzeug kriag\'n s\' von mir – kost\' extra.' },
          { who: 'sepp', text: 'Lass eahm Zeit, Madl – des is a ganzer Tag: am Joch seilt er s\' o, z\'Mittag san s\' drob\'n beim Gipfel, auf\'n Abend wieder herunt. Schau eahna ruhig nach, ma siagt s\' am Grat. Und pass auf, dass derweil koa anderer auf eigne Faust losrennt.' },
        ],
        goals: [
          { id: 'f', type: 'stat', key: 'schafe.gefuehrt', n: GEFUEHRT, text: `Korbinian führt ${GEFUEHRT} Gäste über den Klettersteig auf den Eiskogel und bringt sie heil zurück`, mark: markKori },
          { id: 'r', type: 'fn', test: S => Sim.stat('schafe.gerettet') > 0 || !!S.flags.k3weg, text: 'Ein Einzelgänger hat sich verstiegen – der Bergführer holt ihn herunter, sobald er frei ist', mark: markKori },
          { id: 't', type: 'fn', test: () => Sim.stat('berg.tote') === 0, text: 'Niemand kommt am Berg zu Schaden' },
        ],
        outro: [
          { who: 'vroni', text: 'Alle wieder herunten – auch der Herr mit dem Spazierstock. Er hat dem Korbinian die Hand geschüttelt, bis sie blau war.' },
          { who: 'korbinian', text: 'Hat zahlt aa.' },
          { who: 'sepp', text: 'A g\'sicherter Steig übers Joch, Vroni. Woaßt, was des hoaßt? Da kimmt ma ned bloß mit Stadtleut umi – da kimmt ma mit ana ganz\'n Herd umi. Drent zahl\'n s\' fürs Schaf as Doppelte.' },
        ],
      },
    ],
    victory: { title: 'Steinschlag', text: 'Stangen im Vorfeld, Stege über die Spalten, ein Drahtseil in der Jochrinne, ein Verbau unterm Lahner – und ein Klettersteig durch die Felsstufe und über den Grat: Der Weg übers Schafjoch und hinauf auf den Eiskogel ist gesichert. Korbinian hat seine ersten Gäste auf den Gipfel geführt – und einen heruntergeholt, der es besser wusste.',
      stats: S => [['fuehrer', Sim.stat('schafe.gefuehrt'), 'Gäste auf den Eiskogel geführt'], ['bergung', Sim.stat('schafe.gerettet'), 'Verstiegene geborgen'], ['eisen', Sim.stat('berg.gesichert'), 'Sicherungen am Steig gebaut'], ['taler', Math.floor(S.res.taler), 'Taler in der Kasse']] },
  };

  // =============================== 5 · Der lange Trieb ============================
  const VERKAUF = 22, AUFTRIEB = 24;
  const SEGS5 = { vorfeld: { stangen: 1 }, zunge: { steg: 1 }, bruch: { stangen: 0.6 }, firn: { verbau: 0.9 }, joch: { seil: 1 } };
  MISSIONS.trieb = {
    id: 'trieb', campaign: 'schafe', title: 'Der lange Trieb', season: 'herbst', diff: 'normal', map: MAP, tradeGoals: {},
    deadline: { day: 3, clock: 18, label: 'Viehmarkt am Joch', text: 'Der dritte Abend ist da, und die Händler von drüben haben ihre Pferche abgebaut. Der Viehmarkt am Schafjoch ist vorüber – die Herde bleibt den Winter über auf der Jochalm, und das Heu reicht nicht für alle.' },
    start: {
      clock: 7, weather: 'clear', ration: 1, camera: CAM,
      res: { taler: 60, bretter: 30, eisen: 0, proviant: 190, bergkaese: 4, wolle: 4, loden: 2, bergzeug: 4 },
      buildings: ALM4, agents: [VRONI, SEPP, KORI], unlocked: UNLOCK4,
    },
    setup: S => { prep(S, { lvl: { wohnhuette: 1, almhaus: 1 }, annex: [KAMMER, WEB], knechte: 11, sheep: 26, lambs: 4, wool: [0.95, 1], dog: true, guide: true, janker: true, segs: SEGS5 }); S.flags.k3herde = true; },
    fail: [lostPeople, lostKori,
      { test: S => !!S.flags.k3herde && S.sheep.filter(s => !(s.lamb > 0)).length + Sim.stat('sold.schafe') < VERKAUF && S.res.taler < 10,
        text: 'Zu viele Tiere sind am Berg geblieben. Was von der Herde übrig ist, reicht nicht mehr für den Viehmarkt am Joch – der lange Trieb war umsonst.' }],
    steps: [
      { id: 'schur', chapter: 1, title: 'Herbstschur',
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'sepp', text: 'Hirgst is, Vroni, und as Hei reicht ned für dreißg Schaf. Übermorg\'n auf d\'Nacht is drent am Joch da große Viehmarkt aus – dreizehn Taler as Stück zahl\'n s\' da, im Tal ned amoi zehne.' },
          { who: 'sepp', text: 'Aber bevor a Schaf übers Joch geht, kimmt d\'Woll oba. De g\'hört uns, ned de Bauern drent – und g\'schor\'n geht a Schaf leichter übers Eis.' },
          { who: 'xaver', text: 'D\'Woll nimm i, an Lod\'n no liaba. Und Brettl hab i dabei: Im Hirgst werd da herob\'n jed\'n Tag g\'hoazt, und a Dach am Steig baut si aa ned aus Luft.' },
        ],
        goals: [
          { id: 's', type: 'stat', key: 'schafe.geschoren', n: 12, text: 'Lass vor dem Trieb 12 Schafe scheren' },
          { id: 'h', type: 'res', key: 'bretter', n: 44, text: 'Verkaufe Wolle oder Loden und lege 44 Bretter zurück – Brennholz und Bauholz für den Steig', mark: 'trader', hl: '#trade-btn' },
        ],
        outro: [{ who: 'vroni', text: 'Kahl wie die Kieselsteine stehen sie da. Jetzt zum Weg, Korbinian: Was fehlt noch, bevor wir dreißig Schafe über das Eis schicken können?' }],
      },
      { id: 'ruesten', chapter: 2, title: 'Vor dem Viehmarkt',
        unlock: ['unterstand'],
        onStart: [{ do: 'focus', x: CAM_N.x, z: CAM_N.z, dist: CAM_N.dist }],
        intro: [
          { who: 'korbinian', text: 'Dreißg Schaf übers Eis. Geht. Aber ned ohne Dach am Weg. Wenn\'s Wetter kimmt, muaß d\'Herd wo unterkemma.' },
          { who: 'xaver', text: 'Brettl und Eis\'n hab i dabei. An Unterstand stellst ganz ob\'n hi, wo d\'Wies\'n aufhört – weiter droben halt\' koa Fundament. Und überm Spalt\'nbruch fehl\'n no d\'Steg, sagt da Korbinian.' },
        ],
        goals: [
          { id: 'u', type: 'fn', test: () => Sim.builtOf('unterstand').some(b => Terrain.route('pass').some(p => Math.hypot(p[0] - b.x, p[1] - b.z) < 14)), text: 'Baue einen Unterstand am Steig, am letzten Wiesenfleck vor dem Eis (Bauleiste: Vieh)', hl: '[data-build="unterstand"]', mark: [DACH.x, DACH.z] },
          { id: 'e', type: 'fn', test: S => S.res.eisen >= 1 || !!(segOf('bruch') || {}).job || ((segOf('bruch') || { arten: {} }).arten.steg || 0) > 0, text: 'Kaufe ein Bündel Eisenzeug beim Händler', mark: 'trader', hl: '#trade-btn' },
          { id: 'b', type: 'seg', seg: 'bruch', art: 'steg', text: 'Spaltenbruch: baue Leitern und Stege (Kapelle → „Steig und Gipfel“)', mark: 'building:kapelle', hl: hlSeg('bruch', 'steg') },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'korbinian', text: 'Morg\'n in da Fruah. Vorm Tag.' }],
      },
      { id: 'aufbruch', chapter: 3, title: 'Aufbruch',
        onStart: [nextMorning(5.5), { do: 'weather', type: 'clear', dur: 4000 }],
        intro: [
          { who: 'vroni', text: 'Noch ist es kalt und klar. Der Schäfer treibt, der Hund hält die Herde beisammen, Korbinian geht voran – und zwei Helfer an den Flanken können nicht schaden.' },
          { who: 'sepp', text: 'D\'Lampl bleib\'n dahoam, de san z\'jung fürs Eis. Und merk da: Kimmt a Wettersturz, frag\'n di d\'Hirt\'n, was g\'scheg\'n soll – umkehr\'n, abwart\'n oder weiter. Überleg\'s da guat.' },
        ],
        goals: [
          { id: 'h', type: 'fn', test: () => { const b = fold(); return !b || (b.th || 0) >= 1 || !!trieb() || Sim.stat('schafe.trieb.pass') > 0; }, text: 'Gib dem Trieb Helfer mit (Schäferei anwählen → „2 Helfer“)', mark: 'building:schaeferei', hl: '[data-act="sfH2"]' },
          { id: 's', type: 'fn', test: () => { const t = trieb(); return (!!t && t.zweck === 'verkauf' && t.ziel === 'pass') || Sim.stat('sold.schafe') >= VERKAUF; }, text: 'Schick die Herde los: „Über den Pass: verkaufen“ – steht unter „Es ziehen mit“ auch Korbinian?', mark: 'building:schaeferei', hl: '[data-act="sfT_pass_verkauf"]' },
        ],
        outro: [{ who: 'korbinian', text: 'Auf geht\'s.' }],
      },
      { id: 'halbweg', chapter: 4, title: 'Auf halbem Weg',
        // sobald der Trieb das Gletschervorfeld erreicht (in Reichweite des Unterstands), bricht der Wettersturz los
        timers: [{ id: 'sturz', when: S => { const t = trieb(); return !!t && t.phase === 'hin' && t.z < -47 && !S.flags.k3sturm; }, do: [{ do: 'flag', key: 'k3sturm' }, { do: 'wettersturz', warn: 9, dur: 170 }] }],
        intro: [
          { who: 'sepp', text: 'Da ziag\'n s\' hi. Vroni – schau zum Gockel. Sag, dass des ned wahr is.' },
          { who: 'vroni', text: 'Er dreht nach Norden. Und die Herde ist gerade am Gletscher! Wenn die Hirten fragen, sollen sie unter den Unterstand – weiterziehen im Schneetreiben kostet Tiere, und vielleicht mehr.' },
        ],
        goals: [
          { id: 'e', type: 'fn', test: S => { const T = S.schafe.trieb; return Sim.stat('sold.schafe') >= VERKAUF || (!!S.flags.k3sturm && (!T || !!T.decided || T.phase === 'warten' || T.abbruch || stormOver(1))); }, text: 'Wettersturz über dem Trieb: Entscheide, was die Hirten tun sollen (Schäferei anwählen)', mark: markTrieb, hl: '[data-act="sfDec_warten"]' },
          { id: 'w', type: 'fn', test: () => Sim.stat('sold.schafe') >= VERKAUF || stormOver(1), text: 'Überstehe den Wettersturz', after: 'e' },
          { id: 't', type: 'fn', test: () => Sim.stat('sold.schafe') >= VERKAUF || !!trieb(), text: 'Der Trieb ist wieder unterwegs zum Joch (abgebrochen? Schick ihn noch einmal los)', mark: 'building:schaeferei', hl: '[data-act="sfT_pass_verkauf"]', after: 'w' },
        ],
        outro: [{ who: 'sepp', text: 'D\'Sunn kimmt wieder. Aber jetzt liegt a Schuah hoch Neischnee auf de Spalt\'n – guat, dass d\'Steg drüber san und da Korbinian vorausgeht.' }],
      },
      { id: 'markt', chapter: 5, title: 'Viehmarkt am Schafjoch',
        intro: [
          { who: 'vroni', text: `Jetzt heißt es Daumen drücken. ${VERKAUF} Schafe müssen am Joch ankommen, damit sich der Trieb gelohnt hat – so viele haben wir den Bauern von drüben zugesagt.` },
        ],
        goals: [
          { id: 'v', type: 'stat', key: 'sold.schafe', n: VERKAUF, text: `Bring mindestens ${VERKAUF} Schafe übers Joch zum Viehmarkt (zu wenige? kaufe nach und schick einen zweiten Trieb)`, mark: markTrieb },
        ],
        outro: [{ who: 'sepp', text: 'Verkafft! I siehg\'s am Rauch vom Joch – drei Feuer hoaßt: Handl is g\'macht. Jetzt müaß\'n s\' bloß no hoamkemma.' }],
      },
      { id: 'woelfe', chapter: 6, title: 'Wölfe am Rückweg',
        onStart: [{ do: 'flag', key: 'wehr' }],
        intro: [
          { who: 'sepp', text: 'Vroni! Wölf, drent überm Bach – und d\'Hirt\'n kemman grad vom Eis oba. Miad san s\', und a voller Geldbeutl hilft geg\'n koan Wolf.' },
          { who: 'sepp', text: 'Biet auf, wer no dahoam is, und stell s\' z\'samm zur Schäferei – oaner alloa richt\' geg\'n a Rudel nix aus. D\'Lampl bleib\'n im Pferch.' },
        ],
        timers: [{ id: 'rudel', at: 3, do: [wolves(3, 'ost', 30)] }],
        goals: wehrSteps(2, 'Vertreibe das Rudel, bevor die Hirten vom Gletscher kommen'),
        outro: [{ who: 'vroni', text: 'Sie sind fort. Und da oben, am Rand vom Eis – das sind sie! Ich seh den Hund vorauslaufen.' }],
      },
      { id: 'heim', chapter: 6, title: 'Heimkehr',
        intro: [{ who: 'sepp', text: 'Zähl s\' durch, Madl, wenn s\' da san: an Schafer, d\'Helfer, an Korbinian, an Hund. Erst wenn alle am Tisch sitz\'n, is a Trieb vorbei.' }],
        goals: [
          { id: 'h', type: 'fn', test: () => !trieb() && Sim.stat('schafe.trieb.pass') > 0, text: 'Die Hirten kehren heil vom Schafjoch zurück', mark: markTrieb },
          { id: 'l', type: 'fn', test: S => S.agents.every(a => !(a.duty && a.duty.k === 'spalte')), text: 'Niemand liegt mehr am Berg', after: 'h' },
        ],
        outro: [
          { who: 'korbinian', text: 'Alle da.' },
          { who: 'vroni', text: 'Alle da, und die Kasse voll. Korbinian – ohne dich läge die halbe Herde im Eis.' },
          { who: 'korbinian', text: '… Am Eiskogel drob\'n. Da g\'hört a Kreuz hi. Scho lang.' },
        ],
      },
    ],
    victory: { title: 'Der lange Trieb', text: 'Eine ganze Herde über den Gletscher, ein Wettersturz unter dem Unterstand ausgesessen, Neuschnee auf den Spalten und Wölfe am Heimweg – und am Ende sitzen alle wieder am Tisch. Vom Trieb übers Schafjoch erzählt man sich auf beiden Seiten des Bergs.',
      stats: S => [['schaf', Sim.stat('sold.schafe'), 'Schafe am Joch verkauft'], ['taler', Sim.stat('earned.trieb'), 'Taler Erlös'], ['trieb', Sim.stat('schafe.triebLost'), 'Tiere unterwegs verloren'], ['pop', S.agents.length, 'Leute heil daheim']] },
  };

  // ================================ 6 · Im ewigen Eis =============================
  const SEGS6 = { vorfeld: { stangen: 1 }, zunge: { steg: 1 }, bruch: { steg: 1 }, firn: { verbau: 1 }, joch: { seil: 1 }, wand: { seil: 0.8 }, rinne: { stangen: 0.8 }, grat: { stangen: 0.8, seil: 0.4 } };   // am Grat hat der Herbststurm das Seil gelockert: unter der Schwelle, der Klettersteig ist zu
  MISSIONS.eis = {
    id: 'eis', campaign: 'schafe', title: 'Im ewigen Eis', season: 'herbst', diff: 'normal', map: MAP, tradeGoals: {},
    deadline: { day: 5, clock: 12, label: 'Wintereinbruch', text: 'Der Winter ist da. Meterhoch liegt der Schnee auf dem Steig, das Joch ist zu – und auf dem Eiskogel liegen die Balken unter einer weißen Decke. Das Kreuz muss bis zum Frühjahr warten.' },
    start: {
      clock: 7, weather: 'clear', ration: 1, camera: CAM_N,
      res: { taler: 380, bretter: 46, eisen: 1, proviant: 110, wolle: 10, loden: 4, bergkaese: 4, bergzeug: 1 },
      buildings: ALM4.concat([DACH]), agents: [VRONI, SEPP, KORI], unlocked: UNLOCK4,
    },
    setup: S => { prep(S, { lvl: { wohnhuette: 1, almhaus: 1 }, annex: [KAMMER, WEB], knechte: 11, sheep: 14, lambs: 4, wool: [0.3, 0.8], dog: true, guide: true, janker: true, segs: SEGS6 }); S.flags.k3herde = true; },
    fail: [lostFlock(6), lostPeople, lostKori],
    steps: [
      { id: 'stiften', chapter: 1, title: 'Ein Kreuz für den Eiskogel',
        onStart: [{ do: 'trader' }],
        intro: [
          { who: 'vroni', text: 'Der Eiskogel. Jeden Morgen schau ich hinauf, und jeden Morgen denk ich an das, was der Korbinian gesagt hat: Da gehört ein Kreuz hin.' },
          { who: 'korbinian', text: 'Mei Vata is drob\'n blieb\'n. Vor dreißg Jahr. … Zwölf Brettl, zwoa Bündl Eis\'n. Zimmern herunt, trag\'n zu dritt, aufricht\'n drob\'n.' },
          { who: 'korbinian', text: 'Aber am Grat hängt as Seil nimmer. Da Herbststurm. Z\'erst des – sunst tragt koana an Balk\'n auffi.' },
          { who: 'sepp', text: 'Aber g\'schwind, Madl: In vier Tag macht da Winter as Joch zua, und dann geht koana mehr auffi bis zum Fruahjahr. Da Xaver is heit as letzte Moi da – Eis\'n, Brettl, Proviant, nimm, was d\' kriagst.' },
          { who: 'sepp', text: 'Und Bergzeug! Oans hängt no in da Kammer, da Korbinian hat sei eigns – für\'n dritt\'n Träger brauchst no oans vom Xaver. Ohne Soal und Steigeis\'n steigt da koana in d\'Wand.' },
        ],
        goals: [
          { id: 'e', type: 'fn', test: S => { const q = segOf('grat') || { arten: {} }; return S.res.eisen + (Sim.berg.kreuz().st >= 1 ? 2 : 0) + (q.job || q.arten.seil >= 0.99 ? 2 : 0) >= 5; }, text: 'Kaufe Eisenzeug beim Händler: 5 Bündel (zwei fürs Kreuz, zwei fürs Drahtseil am Grat, eines in Reserve)', mark: 'trader', hl: '#trade-btn' },
          { id: 'bz', type: 'fn', test: () => { const z = Sim.berg.zeug(); return [z.gesamt >= 2, `${Math.min(z.gesamt, 2)} / 2`]; }, text: 'Kaufe Bergzeug beim Händler: zwei Stück müssen im Haus sein (je Träger eines – Korbinian hat sein eigenes)', mark: 'trader', hl: '#trade-btn' },
          { id: 's', type: 'seg', seg: 'grat', art: 'seil', text: 'Bessere das Drahtseil am Gipfelgrat aus („Steig und Gipfel“ → Gipfelgrat → „Ausbessern“) – ohne Klettersteig kommt kein Balken hinauf', mark: 'building:kapelle', hl: hlSeg('grat', 'seil') },
          { id: 'k', type: 'kreuz', st: 1, text: 'Stifte das Gipfelkreuz (Kapelle anwählen → „Steig und Gipfel“ → „Gipfelkreuz stiften“)', mark: 'building:kapelle', hl: `[data-berg="kreuz"],${HL_STEIG}` },
          { id: 'z', type: 'kreuz', st: 2, text: 'Die Balken werden am Almhaus gezimmert', after: 'k' },
        ],
        outro: [{ who: 'sepp', text: 'Vier Balk\'n, a jeder so schwar wia a Kalbl. Und a jeder muaß übers Eis, über d\'Felsstuf\'n und an Grat auffi. Des werd a Schinderei.' }],
      },
      { id: 'tragen', chapter: 2, title: 'Vier Balken',
        intro: [
          { who: 'korbinian', text: 'Zwoa trag\'n, a jeder mit Bergzeug. I geh mit. Bei Nacht und bei Wetter steig\'n ma ab.' },
          { who: 'vroni', text: 'Und derweil richten wir herunten den Winter her. Der Xaver nimmt Loden und Wolle – und was wir an Brennholz und Proviant kriegen können, bleibt hier.' },
        ],
        goals: [
          { id: 'b', type: 'fn', test: () => { const k = Sim.berg.kreuz(); return [k.balken >= 2 || k.st >= 3, `${k.balken} / 2`]; }, text: 'Die ersten zwei Balken erreichen den Gipfel des Eiskogels', mark: () => { const a = Sim.S.agents.find(q => q.duty && q.duty.k === 'kreuz'); return a && { x: a.x, z: a.z, h: 5 }; } },
          { id: 'h', type: 'res', key: 'bretter', n: 70, text: 'Brennholz für den Winter: 70 Bretter', mark: 'trader', hl: '#trade-btn' },
          { id: 'p', type: 'res', key: 'proviant', n: 240, text: 'Proviant für den Winter: 240', mark: 'trader', hl: '#trade-btn' },
        ],
        onComplete: [{ do: 'traderGo' }],
        outro: [{ who: 'xaver', text: 'Pfiat eich, es Narr\'n da herob\'n! I geh, solang i an Weg no siehg. Im Fruahjahr kimm i wieder – und dann will i des Kreuz vom Tal aus seh\'n!' }],
      },
      { id: 'vorboten', chapter: 3, title: 'Der Winter schickt Vorboten',
        onStart: [{ do: 'weather', type: 'cloudy', dur: 4000 }, { do: 'wettersturz', warn: 70, dur: 150 }],
        intro: [
          { who: 'korbinian', text: 'Wetter. A schwar\'s.' },
          { who: 'sepp', text: 'Da Gockel draht nach Nord\'n – des is da Winter, der schickt seine Vorbot\'n. D\'Träger kehr\'n von selber um. Du schau auf d\'Herd: in Pferch mit eahna!' },
          { who: 'sepp', text: 'Und wenn\'s aufhört, dann horch zum Westlahner. A Meter Neischnee auf am steil\'n Hang – der bleibt ned lang lieg\'n.' },
        ],
        timers: [{ id: 'lawine', when: () => stormOver(1), do: [{ do: 'call', fn: () => { Sim.berg.setSnow(Math.max(Sim.berg.snow(), 0.5)); Sim.berg.hazard('avalanche', 'lahner'); } }] }],
        goals: [
          { id: 'p', type: 'penned', n: 1, text: 'Hol die Herde in den Pferch, bevor es losbricht („Herde im Pferch halten“)', mark: 'building:schaeferei', hl: '[data-act="sfKeep"]' },
          { id: 'w', type: 'storm', n: 1, text: 'Überstehe den Wettersturz – die Träger warten ihn im Tal ab' },
          { id: 'l', type: 'fn', test: () => Sim.stat('ev.avalanche') > 0 && !Sim.events.active('avalanche').length, text: 'Am Westlahner löst sich ein Schneebrett – warte, bis die Lawine steht', after: 'w' },
          { id: 'r', type: 'seg', seg: 'firn', art: 'verbau', min: 0.9, text: 'Bessere den Lawinenverbau am Firnfeld aus („Steig und Gipfel“ → Firnfeld → „Ausbessern“)', mark: 'building:kapelle', hl: hlSeg('firn', 'verbau'), after: 'l' },
          { id: 'f', type: 'fn', test: () => { const b = fold(); return !b || !b.keep; }, text: 'Lass die Herde wieder auf die Weide', mark: 'building:schaeferei', hl: '[data-act="sfKeep"]', after: 'w' },
        ],
        outro: [{ who: 'vroni', text: 'Der Verbau hat das Ärgste gehalten. Aber der Steig liegt jetzt im Schnee, und jeder Schritt dauert doppelt so lang. Viel Zeit bleibt uns nicht mehr, Sepp.' }],
      },
      { id: 'balken', chapter: 4, title: 'Hinauf, hinauf',
        onStart: [nextMorning(6.5, 13), { do: 'weather', type: 'clear', dur: 4000 }, { do: 'call', fn: () => Sim.berg.setSnow(Math.min(Sim.berg.snow(), 0.3)) }],
        intro: [
          { who: 'korbinian', text: 'Klar heit. Und koit. Heit müaß\'n alle Balk\'n auffi.' },
          { who: 'sepp', text: 'I schau derweil nach de Schaf. Sechzehn Stück woll\'n mia in Winter bringa – was drüber is, tat i schlacht\'n oder am Xaver mitgeb\'n, wenn er no da waar. As Hei is knapp.' },
        ],
        goals: [
          { id: 'b', type: 'kreuz', st: 3, text: 'Alle vier Balken sind auf dem Eiskogel' },
          { id: 'n', type: 'sheep', n: 12, text: 'Halte mindestens 12 Schafe für den Winter' },
        ],
        outro: [{ who: 'korbinian', text: 'Alle drob\'n. Jetzt aufricht\'n.' }],
      },
      { id: 'aufrichten', chapter: 5, title: 'Blitz und Balken',
        // Mitten ins Aufrichten fährt ein Herbstgewitter: Der Blitz wirft das halbfertige Kreuz noch einmal um
        timers: [{ id: 'blitz', when: S => { const k = Sim.berg.kreuz(); return k.st === 3 && k.progress >= 0.84 && !S.flags.k3blitz; }, do: [{ do: 'flag', key: 'k3blitz' }, { do: 'weather', type: 'storm', dur: 45, then: 'cloudy', thenDur: 4000 },
          { do: 'call', fn: () => Sim.berg.kreuzHit(0.45) }] }],
        intro: [
          { who: 'sepp', text: 'Jetzt steh\'n s\' drob\'n und stemman den Stamm in d\'Höh. Dreihundert Schlag mit\'m Schlegl, bis er sitzt – und da Himml werd scho wieder schwarz.' },
          { who: 'vroni', text: 'Kein Wettersturz, sagt der Gockel. Nur ein Gewitter. Aber ein Gewitter auf einem Gipfel, Sepp, mit Eisen in der Hand …' },
        ],
        goals: [
          { id: 'g', type: 'fn', test: S => !!S.flags.k3blitz || Sim.berg.kreuz().st >= 4, text: 'Das Kreuz wird aufgerichtet – ein Gewitter zieht über den Gipfel' },
          { id: 'k', type: 'kreuz', st: 4, text: 'Richte das Kreuz fertig auf: Was der Blitz umgeworfen hat, stemmen die Männer noch einmal hoch', after: 'g' },
        ],
        outro: [
          { who: 'sepp', text: 'Es steht! Vom Almhaus aus siehg i\'s, schwarz geg\'n an Himml. Mei Liaba … dass i des no derleb.' },
          { who: 'korbinian', text: '…' },
        ],
      },
      { id: 'weihe', chapter: 6, title: 'Kreuzweihe',
        onStart: [nextMorning(9.2), { do: 'weather', type: 'clear', dur: 4000 }],
        intro: [
          { who: 'pfarrer', text: 'Grüß Gott beisammen! Vier Stunden bin ich heraufgestiegen, und der Mesner hat zweimal umkehren wollen. Aber ein Kreuz auf dem Eiskogel – das weiht man nicht vom Tal aus.' },
          { who: 'vroni', text: 'Hochwürden, die ganze Alm steht bereit. Und droben am Gipfel wartet der Korbinian – er wollte nicht herunterkommen.' },
          { who: 'pfarrer', text: 'Dann läutet die Glocke, Frau Vroni. Was hier oben gebaut worden ist, mit so viel Mühe und gegen so viel Wetter, das soll den Segen haben, bevor der Schnee kommt.' },
        ],
        goals: [
          { id: 'w', type: 'stat', key: 'berg.kreuz', n: 1, text: 'Halte die Kreuzweihe (Kapelle → „Steig und Gipfel“ → „Kreuzweihe jetzt halten“)', mark: 'building:kapelle', hl: `[data-berg="weihe"],${HL_STEIG}` },
          { id: 'n', type: 'sheep', n: 12, text: 'Die Herde geht mit mindestens 12 Schafen in den Winter' },
        ],
        // Zur Weihe kommt das halbe Tal herauf – und lässt da, was die Jochalm in den Winter bringt (den Rest richtet der Übergang ins Endlosspiel, siehe oben)
        onComplete: [{ do: 'give', res: { proviant: 220, bretter: 150 } }, { do: 'toast', text: 'Weihegaben: Die Leute aus dem Tal haben Brot, Dörrobst und einen Berg Brennholz heraufgetragen (+220 Proviant, +150 Bretter).', kind: 'good' }],
        outro: [
          { who: 'pfarrer', text: 'So. Jetzt steht es, und es ist geweiht. Wer künftig über das Schafjoch geht, der sieht es schon vom Vorfeld aus – und weiß, dass hier Leute wohnen, die aufeinander schauen.' },
          { who: 'sepp', text: 'Fuchzg Jahr, Vroni. Fuchzg Jahr hab i g\'moant, d\'Jochalm is a verlorn\'s Platzl. Und jetzt: Schaf, Lod\'n, a Steig übers Joch und a Kreuz am Eiskogel.' },
          { who: 'korbinian', text: 'Vergelt\'s Gott, Vroni. … Oans no. Übers Joch geh\'n ned bloß Schaf und Stadtleut. Bei Nacht geht da no ganz was anders umi. Kaffee. Tabak. Salz.' },
          { who: 'vroni', text: 'Schmuggler, Korbinian? Bei uns? … Das erzählst du mir im Frühjahr. Jetzt schneit es – und wir haben einen Winter lang Zeit.' },
        ],
      },
    ],
    victory: { title: 'Im ewigen Eis', text: 'Auf dem Eiskogel steht ein Kreuz, gezimmert auf der Jochalm, Balken für Balken über Gletscher und Grat getragen, vom Blitz umgeworfen und wieder aufgerichtet. Am Abend der Weihe fällt der erste Schnee – und in den Stuben brennt das Feuer.',
      outlook: 'Du hast die Kampagne <b>„Schafe und Gletscher“</b> gemeistert! Über das Schafjoch gehen nachts nicht nur Schafe: In <b>„Schmugglerwaren“</b> wandern Kaffee, Tabak und Salz über geheime Pfade. Bis dahin gehört die Jochalm dir.',
      stats: S => [['kreuz', Sim.berg.kreuz().buch, 'Einträge im Gipfelbuch'], ['schaf', S.sheep.length, 'Schafe gehen in den Winter'], ['pop', S.agents.length, 'Leute auf der Jochalm'], ['bretter', Math.floor(S.res.bretter), 'Bretter Brennholz für den Winter']] },
  };
})();
