// ---------------------------------------------------------------------------
// ALMANACH: das Nachschlagewerk im Spiel. Eine Seite je Thema, dazu selbst erzeugte Einträge
// für jedes Gebäude und jede Ware. Alle Zahlen im Text kommen aus den Spieldaten (BALANCE,
// BUILDINGS, SEASONS, RES, FOOD …) – ändert sich die Balance, stimmt der Almanach weiter.
//
//   Almanach.open(seitenId?, zurück?)   öffnet das Fenster (UI.modal === 'almanach' – das Spiel pausiert)
//   Almanach.pages()                    alle Seiten [{ id, title, html: S => '…' }] samt denen der Module
//   Almanach.render(seitenId, S)        HTML einer Seite (ohne DOM, auch für Tests)
//
// Module tragen eigene Seiten nach:  UI.ext.almanach.push({ id, title, html: S => '<h3>…</h3><p>…</p>' })
// Bausteine für den Text: Almanach.fmt = { num, sek (Sekunden → „3 Spielstunden“), uhr, kosten, pct, tabelle }
// ---------------------------------------------------------------------------
const Almanach = (() => {
  const B = BALANCE, ic = n => UI.ic(n), num = Oberflaeche.num;
  // Spielsekunden als Zeitspanne der Spieluhr (BALANCE.dayLength Sekunden = 24 Spielstunden)
  const sek = s => { const h = s / B.dayLength * 24; return h >= 1 ? `${num(h)} ${h === 1 ? 'Spielstunde' : 'Spielstunden'}` : `${Math.max(1, Math.round(h * 60))} Spielminuten`; };
  const uhr = h => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')} Uhr`;
  const pct = v => `${Math.round(v * 100)} %`;
  const kosten = c => Object.keys(c || {}).map(k => `${ic(k)} ${num(c[k])} ${RES[k] ? RES[k].name : k}`).join(', ') || 'nichts';
  const name = t => BUILDINGS[t] ? BUILDINGS[t].name : t;
  const ware = k => RES[k] ? RES[k].name : k;
  const tabelle = (kopf, zeilen) => `<div class="alm-tw"><table class="alm-t"><tr>${kopf.map(k => `<th>${k}</th>`).join('')}</tr>${zeilen.map(z => `<tr>${z.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`;
  const zitat = (text, wer) => `<blockquote>„${text}“<cite>– ${wer}</cite></blockquote>`;
  const liste = l => `<ul>${l.filter(Boolean).map(x => `<li>${x}</li>`).join('')}</ul>`;
  const fmt = { num, sek, uhr, pct, kosten, tabelle, zitat, liste };
  const built = t => !!BUILDINGS[t] && !BUILDINGS[t].future;
  const faktor = (o, f) => SEASON_ORDER.filter(k => (o[k] || {})[f]).map(k => `${SEASONS[k].name}: ${Object.keys(SEASONS[k][f]).map(w => `${ware(w)} ×${num(SEASONS[k][f][w])}`).join(', ')}`);

  const PAGES = [
    { id: 'grundlagen', title: 'Grundlagen', html: () => `<h3>Grundlagen</h3>
      ${zitat('A Alm baut ma ned an oam Tag – aber oa Hüttn nach der andern.', 'Sepp')}
      <h4>Bauen</h4>
      <p>Unten in der Bauleiste wählst du ein Gebäude und setzt es auf die Wiese; <b>R</b> dreht es. Ab ${Oberflaeche.FLAT_MAX + 1} freigeschalteten Gebäuden ist die Leiste nach Kategorien geordnet (<b>Tab</b> wechselt). Gebaut wird nur im Umkreis einer Alm – siehe „Almen“. Wer abreißt, bekommt die halben Baukosten zurück.</p>
      <p>Beschädigte Gebäude zeigen im Infofenster ihren Zustand. Unter der Hälfte steht der Betrieb still, bis du reparierst.</p>
      <h4>Leute und Arbeit</h4>
      <p>Jeder freie Schlafplatz lockt einen Knecht oder eine Magd aus dem Tal herauf (etwa alle ${sek(B.immigration)}, solange Betten frei sind). Betriebe mit Arbeitsplatz holen sich von selbst einen freien Bewohner. Wer keine Stelle hat, steht im Bewohnerfenster als <b>„ohne Arbeit“</b>.</p>
      <p>Gearbeitet wird von ${uhr(B.nightTo)} bis ${uhr(B.nightFrom)} – läuft das Jahr, hängt das Tagwerk von der Jahreszeit ab. Nachts schlafen die Leute, und die Uhr läuft ${num(B.nightSpeed)}-mal so schnell.</p>
      <h4>Bedürfnisse</h4>
      <p>Vier Dinge machen die Zufriedenheit aus: <b>Nahrung</b>, <b>Unterkunft</b> (ein Bett für jeden, im Winter eine warme Stube), <b>Glaube</b> (die Bergkapelle) und <b>Feiern</b> (Feuerstelle, Schmankerl aus der Küche, Feste). Zufriedene Leute arbeiten schneller, unzufriedene trödeln.</p>
      <h4>Essen und Rationen</h4>
      <p>Gegessen wird alle ${sek(B.eatInterval)} – also ${Math.round(B.dayLength / B.eatInterval)}-mal am Tag. Die Leute nehmen zuerst, was beim Händler am wenigsten brächte; der Bergkäse kommt zuletzt auf den Tisch. Die Rationen stellst du im Almhaus oder im Bewohnerfenster ein:</p>
      ${tabelle(['Ration', 'Essen je Kopf und Mahlzeit', 'Bedürfnis Nahrung'], B.rationNames.map((n, i) => [n, num(B.eatPerHead * B.rations[i]), `bis ${B.rationFood[i]} %`]))}
      <p>Das Vorratsfenster (Knopf „Vorrat“ oben, Taste <b>V</b>) rechnet dir vor, für wie viele Mahlzeiten das Essen reicht.</p>
      <h4>Bedienung</h4>
      ${tabelle(['Taste', 'Wirkung'], [['W A S D / Pfeile', 'Karte verschieben'], ['Q / E', 'Kamera drehen'], ['+ / − / Mausrad', 'Näher heran, weiter weg'], ['Leertaste', 'Pause'], ['1 · 2 · 3', 'Spieltempo'], ['B', 'Bauen'], ['R', 'Gebäude beim Setzen drehen'], ['Tab', 'Nächste Kategorie der Bauleiste'], ['V', 'Vorrat'], ['M', 'Meldungen'], ['F1', 'Almanach'], ['Esc', 'Schließen, abbrechen, Pausenmenü']])}
      <p>Am Handy: mit einem Finger schieben, mit zweien drehen und zoomen. Ist etwas ausgewählt, macht die Bauleiste dem Infofenster Platz – ✕ schließt es wieder.</p>` },

    { id: 'vieh', title: 'Vieh und Milch', html: () => `<h3>Vieh und Milch</h3>
      ${zitat('A Kuah, de ned auf d’Woad kimmt, gibt koa Milli.', 'Vroni')}
      <p>Ein <b>${name('stall')}</b> fasst ${BUILDINGS.stall.cows} Kühe und braucht einen ${BUILDINGS.stall.worker}n. Eine Kuh kostet ${B.cowPrice} Taler (Knopf „Kuh holen“ im Stall) und steigt dann vom Tal herauf. Dazu gehört eine <b>${name('weide')}</b>${B.alm ? ` – jede Alm trägt höchstens ${B.alm.pastures}` : ''}.</p>
      <h4>Melken</h4>
      <p>Milch gibt es nur auf der Weide: Etwa alle ${sek(B.milkTime)} füllt sich eine Kanne, mehr als ${B.milkMax} trägt eine Kuh nicht. Der Hirte melkt reihum und trägt die Milch in den Stall. Dauert dir das zu lang, klick eine Kuh an und wähle <b>„Selber melken“</b>.</p>
      <h4>Stall, Abendtrieb und Wetterglocke</h4>
      ${liste([
        'Bei <b>Gewitter</b> gehören die Kühe in den Stall. Draußen geraten sie in Panik und verlieren ihre Milch.',
        'Im Stall: „Glocke läuten“ holt die Kühe dieses Stalls herein und lässt sie wieder aus.',
        Sim.komfort ? 'Die <b>Wetterglocke</b> der Kapelle ruft die Kühe aller Ställe auf einmal.' : '',
        built('wetterhahn') ? `Steht ein <b>${name('wetterhahn')}</b> (${kosten(BUILDINGS.wetterhahn.cost)}), treiben die Hirten bei Gewitter von selbst ein.` : '',
        Sim.komfort ? '<b>Abendtrieb:</b> Zum Feierabend bringt der Hirte die Herde in den Stall und lässt sie in der Früh wieder aus.' : '',
      ])}
      <p>Milch ist frisch am besten: Läuft das Jahr, verdirbt sie nach etwa ${RES.milch.perish ? Oberflaeche.tage(RES.milch.perish) : 'einiger Zeit'} – mach Käse draus.</p>` },

    { id: 'kaese', title: 'Käse', html: () => `<h3>Käse</h3>
      ${zitat('Da Kas braucht sei Zeit. Wer’n z’früh verkafft, verschenkt as Göld.', 'Vroni')}
      <p>In der <b>${name('sennerei')}</b> wird aus ${B.milkPerCheese} Kannen Milch ein Laib ${ware('kaese')}; das Rühren im Kessel dauert ${sek(B.cheeseTime)}. Kurze Wege zwischen Stall und Sennerei sparen Zeit.</p>
      <p>Im <b>${name('kaesekeller')}</b> (${BUILDINGS.kaesekeller.slots} Plätze) reift der Jungkäse in ${sek(B.ripenTime)} zu ${ware('bergkaese')} – auch nachts. Die Laibe wandern von selbst in den Keller.</p>
      ${tabelle(['Ware', 'Händler zahlt', 'Nährwert'], ['milch', 'kaese', 'bergkaese'].map(k => [`${ic(k)} ${ware(k)}`, `${num(B.prices[k] || 0)} Taler`, num((FOOD.find(f => f[0] === k) || [0, 0])[1])]))}
      <p>Für den Bergkäse steckt ${B.milkPerCheese}-mal Milch im Laib – und er bringt das ${num(B.prices.bergkaese / B.prices.kaese)}fache des Jungkäses. Sennerei und Käsekeller lassen sich auch ins Almhaus einbauen (siehe „Almen“).</p>` },

    { id: 'almen', title: 'Almen', need: () => !!B.alm, html: () => { const A = B.alm, lv = t => (BUILDINGS[t].levels || []).map((l, i) => [`${l.name} <small>(${i ? BUILDINGS[t].levels[i - 1].name : name(t)})</small>`, kosten(l.cost), sek(l.time || 10), Sim.ausbau.perks(t, i).join(' · ') || '–']);
      const klein = Object.keys(BUILDINGS).filter(t => built(t) && Sim.almen.kindOf(t) === 'klein').map(name), anx = Object.keys(BUILDINGS).filter(t => built(t) && BUILDINGS[t].annexOf);
      return `<h3>Almen</h3>
      ${zitat(`Mehra wia ${A.main} Häusa vertragt koa Alm – nachad wird’s a Dorf, und des mog da Berg ned.`, 'Sepp')}
      <p>Jede Alm hat einen Mittelpunkt (auf der Heimalm das Almhaus) und ein Einzugsgebiet von ${A.radius} Metern. Nur dort darfst du bauen – und je Alm höchstens <b>${A.main} Hauptgebäude</b> und <b>${A.pastures} Weiden</b>. Der Zähler über der Bauleiste zeigt, wie viele Plätze schon vergeben sind.</p>
      <p>Nicht mitgezählt werden die festen Gebäude, Einbauten und Kleinbauten${klein.length ? ` (${klein.join(', ')})` : ''}.</p>
      <h4>Ausbauen statt neu bauen</h4>
      <p>Wohnhäuser und Betriebe lassen sich im Infofenster ausbauen – mehr Leistung auf demselben Bauplatz, der Betrieb läuft während des Umbaus weiter. In der Bauleiste tragen ausbaubare Gebäude ein kleines ▲. Die Reparatur eines ausgebauten Gebäudes kostet entsprechend mehr; eingebaute Betriebe lassen sich nicht ausbauen.</p>
      ${tabelle(['Stufe', 'Kosten', 'Umbau', 'Nutzen'], Object.keys(BUILDINGS).filter(t => built(t) && BUILDINGS[t].levels).flatMap(lv))}
      <h4>Einbauten</h4>
      <p>Manche Betriebe müssen kein eigenes Haus sein. Als Einbau sitzen sie in einem anderen Gebäude und zählen nicht zur Grenze:</p>
      ${tabelle(['Betrieb', 'lässt sich einbauen in'], anx.map(t => [name(t), Sim.ausbau.hosts(t).map(h => h.name).join(', ')]))}
      ${BUILDINGS.wohnhuette.levels ? `<p>Ein Betrieb im Wohnhaus stört die Bewohner ein wenig (Lärm, Rauch): Je Einbau sinkt die Wohnlichkeit um bis zu ${BUILDINGS.wohnhuette.levels[0].annexNoise} Punkte – eine Waffenkammer stört weniger als eine Küche.</p>` : ''}
      ${built('bruecke') && built('almhuette') ? `<h4>Brücke und zweite Alm</h4>
      <p>Jenseits des Bachs ist Platz für eine zweite Alm. Dazu braucht es zuerst eine <b>${name('bruecke')}</b> (${kosten(BUILDINGS.bruecke.cost)}) und drüben eine <b>${name('almhuette')}</b> (${kosten(BUILDINGS.almhuette.cost)}) als neuen Mittelpunkt. In ihrem Umkreis darfst du wieder ${A.main} Hauptgebäude und ${A.pastures} Weiden errichten. Die Vorräte bleiben gemeinsam.</p>
      <p>Geht die Brücke bei Sturm oder Hochwasser zu Bruch, müssen Leute und Vieh durch den Bach waten – das kostet Zeit.</p>` : ''}`; } },

    { id: 'jahr', title: 'Das Jahr', html: () => { const J = B.jahr, heu = Object.keys(BUILDINGS).filter(t => built(t) && BUILDINGS[t].hay);
      return `<h3>Das Jahr</h3>
      ${zitat('Im Summa denkt koana an Winta. Drum hod da Winta scho so manchn dawischt.', 'Sepp')}
      <p>Im Endlosspiel und in manchen Missionen zieht das Jahr durchs Land. Ein Jahr hat ${SEASON_ORDER.reduce((n, k) => n + SEASONS[k].days, 0)} Tage:</p>
      ${tabelle(['Jahreszeit', 'Tage', 'Tagwerk', 'Arbeit', 'Milch', 'Händler'], SEASON_ORDER.map(k => { const s = SEASONS[k]; return [s.name, s.days, `${uhr(s.nightTo === undefined ? B.nightTo : s.nightTo)} – ${uhr(s.nightFrom === undefined ? B.nightFrom : s.nightFrom)}`, pct(s.work), pct(s.milk), s.trader ? /*t*/'kommt' : 'bleibt aus']; }))}
      <h4>Winter und Brennholz</h4>
      <p>Im Winter ist der Saumpfad verschneit: kein Händler, wenig Milch, nichts wächst nach. Jedes bewohnte Haus braucht alle ${sek(B.heatInterval)} ${num(SEASONS.winter.heat)} ${SEASONS.winter.heat === 1 ? 'Brett' : 'Bretter'} Brennholz – fehlt es, frieren die Leute, die Unterkunft gilt weniger und die Arbeit geht langsamer. Leg vor dem ersten Schnee Bretter und Essen zurück.</p>
      ${J ? `<h4>Heu und Winterfütterung</h4>
      <p>Im Winter stehen die Kühe im Stall und fressen ${J.hayPerCowDay} Heu je Kuh und Tag – macht ${J.hayPerCowDay * SEASONS.winter.days} Heu je Kuh für den ganzen Winter. Das Heu macht der Mahder am ${heu.map(name).join(' oder ')} (je ${heu.map(t => BUILDINGS[t].hay).join(' bzw. ')} Heu Fassungsvermögen). Ohne Heu gibt es keine Milch mehr, und nach etwa ${J.starveDays} Tagen verendet das Vieh.</p>
      <h4>Almabtrieb</h4>
      <p>Reicht das Heu nicht, gib die Kühe im Herbst im Stall auf den <b>Almabtrieb</b>: Sie ziehen geschmückt ins Tal, überwintern dort und kommen im Frühling von selbst zurück – ab ${J.calfMin} Kühen mit einem Kalb. Bis dahin gibt es keine Milch, dafür brauchst du kein Heu.</p>
      <h4>Verderb</h4>
      <p>Frische Ware hält nicht ewig. In der Winterkälte hält alles ${num(1 / SEASONS.winter.spoil)}-mal so lang.</p>
      ${tabelle(['Ware', 'hält etwa'], RES_ORDER.filter(k => RES[k].perish).map(k => [`${ic(k)} ${ware(k)}`, Oberflaeche.tage(RES[k].perish)]))}
      <p>Alles andere – Käse, Sirup, Proviant, Mehl, Bretter – hält unbegrenzt. Im Vorratsfenster siehst du, was als Nächstes verdirbt.</p>` : ''}`; } },

    { id: 'handel', title: 'Handel', html: () => { const E = B.events && B.events.blockade, R = Sim.events && Sim.events.REASONS;
      return `<h3>Handel</h3>
      ${zitat('Griaß di! Was host heit Guats für mi?', 'Händler Xaver')}
      <p>Im Endlosspiel ist alle ${B.marketEvery} Tage <b>Markttag</b>: Händler Xaver kommt gegen ${uhr(B.marketFrom)} den Saumpfad herauf und bleibt bis ${uhr(B.marketTo)}. Im Winter kommt er nicht. Wann der nächste Markttag ist, steht im Infofenster des Almhauses.</p>
      ${tabelle(['Ware', 'Händler zahlt'], Object.keys(B.prices).filter(k => RES[k]).sort((a, b) => B.prices[b] - B.prices[a]).map(k => [`${ic(k)} ${ware(k)}`, `${num(B.prices[k])} Taler`]))}
      ${tabelle(['Ware', 'kostet beim Händler'], Object.keys(B.buy).filter(k => RES[k]).map(k => [`${ic(k)} ${ware(k)}`, `${num(B.buy[k])} Taler`]))}
      ${faktor(SEASONS, 'sell').length || faktor(SEASONS, 'buy').length ? `<h4>Preise nach Jahreszeit</h4>${liste(faktor(SEASONS, 'sell').map(t => 'Verkauf im ' + t).concat(faktor(SEASONS, 'buy').map(t => 'Einkauf im ' + t)))}` : ''}
      ${built('wirtshaus') ? '<p>Besser als der Händler zahlen die Gäste im Berggasthaus – siehe „Gasthaus und Ruf“.</p>' : ''}
      ${E ? `<h4>Der Händler bleibt aus</h4>
      <p>Manchmal ist der Weg ins Tal versperrt – dann fallen bis zu ${E.markets} Markttage aus. ${R ? `Mögliche Gründe: ${R.map(r => r.text).join('; ')}.` : ''}</p>
      <p>Lässt sich der Grund beheben, erscheint im Gefahren-Fenster links der Knopf <b>„Jemanden ins Tal entsenden“</b>. Der Bote ist etwa ${sek(E.away)} unten beschäftigt, dazu kommt der Weg${R && R.some(r => r.cost && Object.keys(r.cost).length) ? '; manche Arbeit kostet Bretter' : ''}. Danach ist der Pfad wieder frei.</p>` : ''}`; } },

    { id: 'gasthaus', title: 'Gasthaus und Ruf', need: () => !!B.gaeste && built('wirtshaus'), html: () => { const G = B.gaeste, W = BUILDINGS.wirtshaus, L = BUILDINGS.lager_gaeste;
      return `<h3>Gasthaus und Ruf</h3>
      ${zitat('A zfriedna Gast kimmt wieda – und bringt an zwoatn mit.', 'Vroni')}
      <p>Das <b>${W.name}</b> (${kosten(W.cost)}) braucht einen ${W.worker}. Wanderer steigen zwischen ${uhr(G.from)} und ${uhr(G.to)} herauf, kehren ein und zahlen für das, was die Alm hergibt – deutlich mehr als der Händler:</p>
      ${tabelle(['Ware', 'Gast zahlt', 'Händler zahlt'], Object.keys(G.prices).filter(k => RES[k]).map(k => [`${ic(k)} ${ware(k)}`, `${num(G.prices[k])} Taler`, `${num(B.prices[k] || 0)} Taler`]))}
      <p>Alles andere, was sich ausschenken lässt, geht zum ${num(G.markup)}fachen des Händlerpreises über den Tresen. Im Gasthaus legst du fest, was ausgeschenkt wird.</p>
      <h4>Betten</h4>
      <p>Manche Wanderer wollen auf den Gipfel und übernachten. Sie gehen den Anstieg wirklich – du siehst sie hinaufsteigen, oben rasten und wieder herunterkommen. Ist der Weg zu weit für den Rest des Tages, bleiben sie über Nacht und brechen in aller Früh auf; bei Gewitter, Wettersturz und vor der Nacht kehren sie um. Das Gasthaus hat ${W.beds} Betten${L && built('lager_gaeste') ? `, ein <b>${L.name}</b> (${kosten(L.cost)}) bringt ${L.beds} weitere` : ''}; eine Nacht kostet ${G.bedPrice} Taler.</p>
      <h4>Ruf</h4>
      <p>Der Ruf der Alm beginnt bei ${G.repStart} von 100. Satte Gäste mit Auswahl und Bett heben ihn; wer nichts bekommt, zu lange wartet (${sek(G.patience)}) oder kein Bett findet, erzählt es im Tal herum. Vom Ruf hängt ab, wie viele kommen.</p>
      ${tabelle(['Jahreszeit', 'Zustrom'], SEASON_ORDER.map(k => [SEASONS[k].name, G.season[k] ? pct(G.season[k]) : /*t*/'niemand']))}
      <p>Bei Regen kommen wenige (${pct(G.weather.rain)}), bei Gewitter niemand. Kapelle, brennende Feuerstelle und ein Gipfelsieg bessern die Laune der Gäste; Brände, Wölfe und Überfälle verderben sie.</p>`; } },

    { id: 'nahrung', title: 'Nahrung', html: () => { const N = B.nahrung, H = B.hof, rec = Sim.hof && Sim.hof.RECIPES;
      return `<h3>Nahrung</h3>
      ${zitat('Vo Proviant alloa werd koana oid. A Forelln, a Oa, a Schmarrn – des is a Lebn!', 'Sepp')}
      <p>Alles Essbare zählt. Je höher der Nährwert, desto weiter reicht ein Stück:</p>
      ${tabelle(['Ware', 'Nährwert', 'Händler zahlt'], FOOD.filter(f => RES[f[0]]).map(f => [`${ic(f[0])} ${ware(f[0])}`, num(f[1]), B.prices[f[0]] ? `${num(B.prices[f[0]])} Taler` : '–']))}
      ${N && built('fischer') ? `<h4>Fischen</h4>
      <p>Die <b>${name('fischer')}</b> (${kosten(BUILDINGS.fischer.cost)}) muss nah am Bach stehen. Jeder Bachabschnitt trägt höchstens ${N.fishMax} Forellen; ein Fisch wächst in ${sek(N.fishRegrow)} nach, in leergefischten Abschnitten nur halb so schnell. Eine zweite Hütte am selben Wasser bringt deshalb wenig. Bei Regen und in der Dämmerung beißen die Fische besser, bei Gewitter wird nicht geangelt.</p>` : ''}
      ${N && built('jagdhuette') ? `<h4>Jagd</h4>
      <p>Der Jäger der <b>${name('jagdhuette')}</b> (${kosten(BUILDINGS.jagdhuette.cost)}) pirscht am Waldrand auf Rehe und Gämsen; ein erlegtes Tier gibt ${N.meat} ${ware('wildbret')}. Die letzten ${N.gameKeep} Tiere schont er, damit sich der Bestand erholt (Nachwuchs etwa alle ${sek(N.gameBreed)}).</p>` : ''}
      ${H && built('huehnerstall') ? `<h4>Hühner</h4>
      <p>Ein <b>${name('huehnerstall')}</b> (${kosten(BUILDINGS.huehnerstall.cost)}, Kleinbau) hält ${BUILDINGS.huehnerstall.hens} Hennen; ein Huhn kostet ${H.henPrice} Taler. Frei laufend legt jede Henne etwa alle ${sek(H.eggTime)} ein Ei, eingesperrt nur ${pct(H.shutLay)} davon – dafür ist sie im Stall vor dem Adler sicher. Kreist der Adler, sperr die Hühner ein oder stell jemanden dazu. Wer ein Gewehr führt – aufgebotene Schützen, der Turmwächter, der Jäger –, schießt auch auf den Adler: schwer zu treffen, aber ein Treffer vertreibt ihn für lange Zeit oder holt ihn vom Himmel.</p>` : ''}
      ${rec && built('kueche') ? `<h4>Almküche</h4>
      <p>Die Köchin der <b>${name('kueche')}</b> (${kosten(BUILDINGS.kueche.cost)}) macht aus einfachen Zutaten Schmankerl. Mehl gibt es nur beim Händler. Jedes Rezept lässt sich in der Küche an- und abschalten.</p>
      ${tabelle(['Gericht', 'Zutaten', 'Nährwert', 'Händler zahlt'], rec.map(r => [`${ic(r.id)} ${ware(r.id)}`, Object.keys(r.in).map(k => `${r.in[k]} ${ware(k)}`).join(', '), num((FOOD.find(f => f[0] === r.id) || [0, 0])[1]), `${num(B.prices[r.id] || 0)} Taler`]))}` : ''}`; } },

    { id: 'gefahren', title: 'Gefahren', need: () => !!B.events, html: () => { const E = B.events;
      return `<h3>Gefahren</h3>
      ${zitat('Da Berg gibt, und da Berg nimmt. Schau, dass d’ vorbereit’ bist.', 'Sepp')}
      <p>Im Endlosspiel schlägt der Berg von Zeit zu Zeit zu – frühestens nach ${sek(E.grace)} Schonfrist und nie zweimal zugleich. Was droht oder läuft, zeigt das Fenster <b>„Gefahren“</b> links; ein Klick springt zum Ort. Alle Meldungen stehen im Protokoll (Taste <b>M</b>).</p>
      <h4>Gewitter</h4>
      <p>Zieht ein Gewitter auf, gehören die Kühe in den Stall (siehe „Vieh und Milch“). Im Sommer können Blitz und Funkenflug Gebäude in Brand setzen.</p>
      <p>Solange es blitzt, <b>ruht die Arbeit im Freien</b>: Holzfällen, Holunderpflücken, Mahd, Jagd, Angeln und Steinbruch. Die Leute warten drinnen und machen danach von selbst weiter. Unter Dach wird weitergearbeitet, und der Hirte bleibt bei der Herde, bis sie im Stall steht.</p>
      <h4>Hochwasser</h4>
      <p>Nach starkem Regen und zur Schneeschmelze steigt der Bach. Zwischen Warnung und Flut liegen etwa ${sek(E.flood.warn)}. Gebäude am Ufer nehmen Schaden, und ein Teil der Vorräte geht verloren. Ein <b>Uferverbau</b> (${kosten(E.flood.shoreCost)}, im Infofenster ufernaher Gebäude) senkt den Schaden auf ${pct(E.flood.shoreK)}.</p>
      <h4>Mure und Lawine</h4>
      <p>Unter Steilhängen droht im Sommer die Mure, bei Schnee die Lawine (Vorwarnung etwa ${sek(E.avalanche.warn)}). Ein voller Treffer kostet ein Gebäude bis zu ${pct(E.avalanche.dmg)} seines Zustands. <b>Schutzwald</b> hilft: Stehen Bäume zwischen Hang und Haus, bremst das den Abgang – lass den Holzknecht dort nicht alles schlagen. Das Infofenster gefährdeter Gebäude zeigt die Gefahr.</p>
      ${E.rockfall ? `<h4>Steinschlag</h4>
      <p>Kommt fast ohne Vorwarnung (${sek(E.rockfall.warn)}) von den Felsen und trifft, was im Weg steht: Gebäude (${pct(E.rockfall.dmg)} Schaden), Leute und Vieh.</p>` : ''}
      <h4>Feuer und Löschen</h4>
      <p>Brennt ein Gebäude, bilden bis zu ${E.fire.crew} Bewohner von selbst eine Eimerkette zum Bach – je näher das Wasser, desto schneller. Regen hilft mit. Ein Feuer kann auf Nachbarn überspringen, die näher als ${E.fire.spreadDist} Meter stehen; bau also nicht zu eng. Nach dem Löschen bleibt Schaden, den du reparieren musst.</p>
      <h4>Krankheit</h4>
      <p>Ein Fieber geht von Haus zu Haus. Kranke bleiben im Bett. ${ic('medizin')} <b>${ware('medizin')}</b> vom Händler (${num(B.buy.medizin || 0)} Taler) lässt sie ${num(E.plague.medK)}-mal so schnell genesen; üppige Rationen helfen, Hunger verschlimmert es. Schwere Fälle sterben, wenn sie weder Medizin noch durchgehend üppige Rationen bekommen – die Medizin geht zuerst an sie.</p>
      <h4>Viehseuche</h4>
      <p>Kranke Kühe stecken die Herde an. Im Infofenster kannst du sie <b>absondern</b>, mit Medizin <b>behandeln</b> oder <b>notschlachten</b> (${E.cattle.meat} ${ware('proviant')}).</p>
      <h4>Hunger</h4>
      <p>Reicht das Essen für weniger als ${E.hunger.warnMeals} Mahlzeiten, warnt das Gefahren-Fenster. Ist nichts mehr da, sinkt die Arbeitsleistung auf ${pct(E.hunger.work[1])}; nach ${sek(E.hunger.leaveAt)} ziehen die ersten Leute fort, nach ${sek(E.hunger.sickAt)} werden die Leute krank.</p>`; } },

    { id: 'wehr', title: 'Wehr', need: () => !!B.kampf, html: () => { const K = B.kampf, W = K.weapons, F = K.foes;
      return `<h3>Wehr</h3>
      ${zitat('Mit da Mistgabel hob i scho mehra Wölf vertriebn wia du Kiah gmolkn host.', 'Sepp')}
      <p>Im Endlosspiel kommen nach einer Schonfrist von ${sek(K.grace)} Wölfe, Viehdiebe und – frühestens ab Tag ${K.soeldnerFromDay} – Söldner.</p>
      <h4>Aufbieten</h4>
      <p>Wähle einen Bewohner und drück <b>„Aufbieten“</b> – oder biete in der Waffenkammer alle auf. Wehrleute lassen ihre Arbeit liegen, bis du sie mit „Zurück an die Arbeit“ entlässt. Vroni bleibt bei ihrer Arbeit. Verwundete erholen sich mit der Zeit, im Schlaf zu Hause ${num(K.healHome)}-mal so schnell.</p>
      <h4>Waffen</h4>
      ${tabelle(['Waffe', 'Schaden', 'Reichweite', 'Pause'], Object.keys(W).map(k => [W[k].name, W[k].dmg, `${num(W[k].range)} m`, `${num(W[k].cd)} s`]))}
      <p>Ohne <b>${name('waffenkammer')}</b> greifen die Leute zu Axt, Mistgabel oder Knüppel. Mit Waffenkammer und ${ic('gewehr')} Gewehren (${num(B.buy.gewehr || 0)} Taler) schießen sie – solange ${ic('munition')} Munition da ist (${num(B.buy.munition || 0)} Taler je Schuss).</p>
      <h4>Befehle</h4>
      ${tabelle(['', 'Maus und Tasten', 'Touch'], [
        ['Auswählen', 'Klick auf einen Wehrmann; Umschalt+Klick nimmt dazu; Umschalt+Ziehen zieht einen Rahmen; <b>G</b> wählt alle', 'Wehrmann antippen oder Knopf „Alle Wehrleute“ unten links'],
        ['Hingehen', 'Rechtsklick auf den Boden', 'Ziel am Boden antippen'],
        ['Angreifen', 'Rechtsklick auf einen Feind', 'Feind antippen'],
        ['Stellung halten', 'Taste <b>H</b> oder Knopf im Infofenster', 'Knopf im Infofenster']])}
      <h4>Feinde</h4>
      ${tabelle(['Feind', 'Leben', 'Schaden', 'Vorwarnung'], Object.keys(F).map(k => [F[k].name, F[k].hp, F[k].dmg, K.warn[k] ? sek(K.warn[k]) : /*t*/'keine']))}
      ${liste([
        `<b>Wölfe</b> reißen Kühe auf der Weide. Feuer hält sie fern: Im Umkreis von ${K.fireRadius} Metern um eine brennende Feuerstelle trauen sie sich nicht heran. Verliert das Rudel die Hälfte, flieht es. Erlegte Wölfe geben ein ${ware('fell')}.`,
        `<b>Viehdiebe</b> treiben eine Kuh weg oder bestehlen das Almhaus. Sie fliehen, sobald ein Wehrmann näher als ${K.scare} Meter kommt – stell sie, bevor sie entkommen, dann bleibt die Beute da.`,
        `<b>Söldner</b> plündern das Almhaus (${pct(K.plunder)} der Taler) und zünden Häuser an. Sie sind zäh, manche schießen.`])}
      ${built('wachturm') ? `<h4>${name('wachturm')}</h4>
      <p>Der Turmwächter (${kosten(BUILDINGS.wachturm.cost)}) meldet Überfälle ${sek(K.towerWarn)} früher und schießt mit dem Stutzen ${W.turm.range} Meter weit; ohne Munition wirft er Steine (${W.steine.range} Meter).</p>` : ''}`; } },

    { id: 'tote', title: 'Tote und Friedhof', need: () => !!B.kadaver, html: () => { const K = B.kadaver;
      return `<h3>Tote und Friedhof</h3>
      ${zitat('An jedn, der do herobn bleibt, tragn mia zur Kapelln. Des san mia eahm schuldig.', 'Vroni')}
      <p>Wer stirbt, bleibt liegen. Ein freier Bewohner trägt Tote zur Kapelle und begräbt sie auf dem <b>Friedhof</b>; Kadaver und tote Feinde werden am Waldrand verscharrt. Nachts und bei Gefahr räumt niemand. Eilt es, wähle den Leichnam und drück <b>„Vorrangig wegräumen“</b>.</p>
      <h4>Liegenlassen hat Folgen</h4>
      ${liste([
        `Unbestattete Bewohner drücken die Zufriedenheit (je ${K.sat.mensch} Punkte, höchstens ${K.sat.menschMax}).`,
        `Nach ${K.rotAfter} Spielstunden beginnt die Verwesung (Warnung nach ${K.warnAt}): Dann drohen Krankheit und Viehseuche, und nachts lockt der Geruch Wölfe an.`,
        `Nach ${K.boneAfter} Spielstunden ist nur noch Gebein übrig.`,
        `Jeder Tote hinterlässt Trauer: ${K.sat.burial} Punkte nach einem Begräbnis, ${K.sat.lost}, wenn nur Gebeine bleiben. Sie vergeht mit der Zeit.`])}
      <h4>Beute</h4>
      ${liste([
        `Ein frisch gerissenes Rind gibt noch ${K.meat} ${ware('proviant')}, wenn es binnen ${K.meatHours} Spielstunden geborgen wird.`,
        `Ein Wolf gibt ein ${ware('fell')} (${num(B.prices.fell || 0)} Taler beim Händler).`,
        `Diebe und Söldner tragen Taler bei sich, Söldner manchmal ein Gewehr oder Munition.`])}`; } },

    { id: 'gebaeude', title: 'Gebäude', html: S => { const types = Object.keys(BUILDINGS).filter(built);
      const card = t => { const d = BUILDINGS[t], locked = S && !d.fixed && !(S.unlocked || []).includes(t) && !S.buildings.some(b => b.type === t);
        const facts = [d.fixed ? 'steht von Anfang an' : d.annexOnly ? `nur als Einbau: ${kosten(Sim.annexCost(t))}` : `Kosten: ${kosten(d.cost)}`, d.buildTime ? `Bauzeit ${sek(d.buildTime)}` : '', d.worker ? `Arbeitsplatz: ${d.worker}` : d.hand ? `Hilfskraft: ${d.hand}` : '', d.housing ? `${d.housing} Betten` : '',
          d.levels ? `Ausbau: ${d.levels.map((l, i) => `${l.name} (${kosten(l.cost)}${Sim.ausbau.perks(t, i).length ? ': ' + Sim.ausbau.perks(t, i).join(', ') : ''})`).join(' → ')}` : '', d.annexOf && Sim.ausbau.hosts(t).length ? `Einbau möglich in: ${Sim.ausbau.hosts(t).map(h => h.name).join(', ')}` : '',
          Sim.ausbau.guests(t).length ? `nimmt als Einbau auf: ${Sim.ausbau.guests(t).map(name).join(', ')}` : '', d.small ? 'Kleinbau – zählt nicht zur Alm-Grenze' : ''].filter(Boolean);
        return `<div class="alm-card${locked ? ' locked' : ''}" data-typ="${t}"><img src="${UI.thumb(t)}" alt=""><div><b>${d.name}</b>${locked ? ' <small>(noch nicht freigeschaltet)</small>' : ''}<p>${d.desc || ''}</p><small>${facts.join(' · ')}</small></div></div>`; };
      return `<h3>Gebäude</h3>` + gruppen('alm-gebaeude', Oberflaeche.groups(types).map(g => ({ id: g.cat.id, titel: g.cat.name, kurz: g.cat.short, n: g.types.length, html: g.types.map(card).join('') }))); } },

    { id: 'waren', title: 'Waren', html: S => `<h3>Waren</h3>` + gruppen('alm-waren', Oberflaeche.resGroups().map(g => ({ id: g.group.id, titel: g.group.name, n: g.list.length, html: g.list.map(k => { const i = Oberflaeche.resInfo(k), f = Oberflaeche.resFacts(k);
      return `<div class="alm-card" data-ware="${k}">${ic(k)}<div><b>${RES[k].name}</b>${S ? ` <small>(Vorrat: ${Math.floor(S.res[k] || 0)})</small>` : ''}<p>${i.use}${i.from ? ` <i>Woher:</i> ${i.from}` : ''}</p><small>${f.join(' · ')}</small></div></div>`; }).join('') }))) },
  ];

  // Lange Seiten aus gleichartigen Karten: je Gruppe ein Reiter (5b_seiten.js); ohne den Baustein (Tests ohne DOM) untereinander mit Überschrift
  function gruppen(key, l) { return typeof Seiten !== 'undefined' ? Seiten.reiter(key, l.map(g => ({ id: g.id, titel: g.kurz || g.titel, n: g.n, html: g.html }))) : l.map(g => `<h4>${g.titel}</h4>${g.html}`).join(''); }
  const pages = () => PAGES.filter(p => !p.need || p.need()).concat(UI.ext.almanach || []);
  function render(id, S) {
    const p = pages().find(q => q.id === id) || pages()[0];
    try { return p.html(S) || ''; } catch (e) { console.error('Almanach', p.id, e); return `<h3>${p.title}</h3><p class="bad">Diese Seite lässt sich gerade nicht aufschlagen.</p>`; }
  }
  let cur = 'grundlagen';
  function open(id, back) {
    if (id && pages().some(p => p.id === id)) cur = id;
    if (!pages().some(p => p.id === cur)) cur = pages()[0].id;
    const html = () => `<button class="close" title="Schließen">✕</button><h2>Almanach</h2>
      <div class="alm-wrap">${(typeof Seiten !== 'undefined' ? Seiten.liste : (k, r) => `<div class="alm-nav">${r.join('')}</div>`)('alm-nav', pages().map(p => `<button class="${p.id === cur ? 'on' : ''}" data-alm="${p.id}">${p.title}</button>`), [13, 12, 8, 7], 'alm-nav')}
      <div class="alm-body">${render(cur, Sim.S)}</div></div>`;
    const zeig = () => { if (typeof Seiten === 'undefined') return; const b = document.getElementById('modal-box'), on = b.querySelector('.alm-nav .on'); Seiten.apply(b); if (on) Seiten.zeige(on); };   // im Inhaltsverzeichnis zur Seite mit dem aufgeschlagenen Thema blättern
    UI.openModal('almanach', html()); zeig(); Sound.play('open');
    const box = document.getElementById('modal-box');
    box.onclick = e => {
      const n = e.target.closest('[data-alm]');
      if (n) { Sound.play('click'); cur = n.dataset.alm; box.innerHTML = html(); zeig(); }
      else if (e.target.closest('.close')) { Sound.play('click'); UI.closeModal(); if (back) back(); }
    };
  }
  return { open, pages, render, fmt, get page() { return cur; } };
})();
