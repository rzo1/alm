// ---------------------------------------------------------------------------
// OBERFLÄCHE (Daten): Einteilung der Gebäude in Kategorien der Bauleiste und der Waren in Gruppen
// des Vorratsfensters, dazu die Kurzbeschreibungen der Waren. Kein DOM – wird auch von
// tools/test/oberflaeche.test.mjs geladen.
//
//   Oberflaeche.CATS                 Kategorien der Bauleiste in Anzeigereihenfolge [{ id, name, short }]
//   Oberflaeche.catOf(typ)           Kategorie eines Gebäudetyps (BUILDINGS.x.cat; Unbekanntes → 'sonstiges')
//   Oberflaeche.groups(typen)        [{ cat, types }] – nur Kategorien, in denen einer der Typen liegt
//   Oberflaeche.FLAT_MAX             bis zu so vielen freigeschalteten Gebäuden bleibt die Bauleiste flach
//   Oberflaeche.RES_GROUPS           Gruppen des Vorratsfensters [{ id, name }]
//   Oberflaeche.resInfo(ware)        { group, core (0 = nur im Vorratsfenster, 1…3 = Rang in der oberen Leiste), use, from }
//   Oberflaeche.resGroups()          [{ group, list }] – alle Waren aus RES_ORDER, keine geht verloren
//   Oberflaeche.resFacts(ware)       ['Nährwert 2', 'Händler zahlt 3 T', …] – aus FOOD/BALANCE/RES errechnet
//
// Neue Gebäude/Waren eines Moduls: BUILDINGS.x.cat = 'nahrung' bzw. RES.x.group = 'nahrung', RES.x.use / RES.x.from
// setzen – oder nichts tun, dann landen sie unter „Sonstiges“ und bleiben trotzdem sichtbar.
// ---------------------------------------------------------------------------
const Oberflaeche = (() => {
  const CATS = [
    { id: 'wohnen', name: 'Wohnen & Alm', short: 'Wohnen' },
    { id: 'vieh', name: 'Vieh & Käse', short: 'Vieh' },
    { id: 'nahrung', name: 'Nahrung', short: 'Nahrung' },
    { id: 'handwerk', name: 'Handwerk & Holz', short: 'Handwerk' },
    { id: 'gaeste', name: 'Gäste & Handel', short: 'Gäste' },
    { id: 'wehr', name: 'Wehr & Schutz', short: 'Wehr' },
    { id: 'sonstiges', name: 'Sonstiges', short: 'Sonstiges' },
  ];
  const CAT_OF = {
    almhaus: 'wohnen', kapelle: 'wohnen', wohnhuette: 'wohnen', almhuette: 'wohnen', bruecke: 'wohnen', feuerstelle: 'wohnen',
    weide: 'vieh', stall: 'vieh', heustadel: 'vieh', heuschober: 'vieh', sennerei: 'vieh', kaesekeller: 'vieh',
    fischer: 'nahrung', jagdhuette: 'nahrung', huehnerstall: 'nahrung', kueche: 'nahrung', raeucherkammer: 'nahrung',
    holzfaeller: 'handwerk', sudhuette: 'handwerk', saegewerk: 'handwerk', brennerei: 'handwerk',
    wirtshaus: 'gaeste', lager_gaeste: 'gaeste', markt: 'gaeste', lager: 'gaeste',
    waffenkammer: 'wehr', wachturm: 'wehr', wetterhahn: 'wehr', palisade: 'wehr', tor: 'wehr',
  };
  const isCat = id => CATS.some(c => c.id === id);
  for (const t in BUILDINGS) if (!isCat(BUILDINGS[t].cat)) BUILDINGS[t].cat = CAT_OF[t] || 'sonstiges';
  // Auch für Gebäude, die erst nach dieser Datei angelegt werden
  const catOf = t => { const d = BUILDINGS[t]; return d && isCat(d.cat) ? d.cat : CAT_OF[t] || 'sonstiges'; };
  const groups = types => CATS.map(c => ({ cat: c, types: types.filter(t => catOf(t) === c.id) })).filter(g => g.types.length);

  const RES_GROUPS = [
    { id: 'handel', name: 'Geld & Handelsware', short: 'Handel' },   // short: Aufschrift des Reiters im Vorratsfenster (sonst der Name)
    { id: 'nahrung', name: 'Nahrung' },
    { id: 'rohstoff', name: 'Rohstoffe', short: 'Rohstoffe' },
    { id: 'ausruestung', name: 'Ausrüstung', short: 'Ausrüstung' },
    { id: 'sonstiges', name: 'Sonstiges', short: 'Sonstiges' },
  ];
  const RES_INFO = {
    taler:     { group: 'handel', core: 1, use: 'Für Kühe, Hühner, Ausbauten und alles, was der Händler bringt.', from: 'Verkauf beim Händler, Gäste im Berggasthaus.' },
    bretter:   { group: 'rohstoff', core: 1, use: 'Baustoff für alles – und Brennholz für Winter und Feuerstelle.', from: 'Holzfällerhütte, Händler.' },
    proviant:  { group: 'nahrung', core: 1, use: 'Wird als Erstes gegessen.', from: 'Vom Händler; frisch gerissenes oder notgeschlachtetes Vieh.' },
    milch:     { group: 'nahrung', core: 2, use: 'Wird zu Käse, in der Küche gebraucht, getrunken und ausgeschenkt.', from: 'Kühe auf der Weide – der Hirte melkt, du darfst auch selbst.' },
    kaese:     { group: 'handel', core: 3, use: 'Reift im Käsekeller zu Bergkäse; für Kasnocken.', from: 'Sennerei.' },
    bergkaese: { group: 'handel', core: 2, use: 'Die beste Handelsware der Alm.', from: 'Käsekeller (gereifter Jungkäse).' },
    holunder:  { group: 'rohstoff', use: 'Wird in der Sudhütte zu Sirup gekocht.', from: 'Holundersträucher am Bach.' },
    sirup:     { group: 'handel', use: 'Handelsware; auch für den Hollerkuchen.', from: 'Sudhütte.' },
    gewehr:    { group: 'ausruestung', use: 'Bewaffnet aufgebotene Wehrleute (braucht Munition).', from: 'Händler; manchmal Beute.' },
    munition:  { group: 'ausruestung', use: 'Für Gewehre und den Stutzen am Wachturm.', from: 'Händler; manchmal Beute.' },
    medizin:   { group: 'ausruestung', use: 'Hilft kranken Leuten und krankem Vieh.', from: 'Händler.' },
    forelle:   { group: 'nahrung', use: 'Nahrhaftes Essen, auch verkäuflich.', from: 'Fischerhütte am Bach.' },
    wildbret:  { group: 'nahrung', use: 'Kräftiges Essen, auch verkäuflich.', from: 'Jagdhütte.' },
    fell:      { group: 'handel', use: 'Reine Handelsware.', from: 'Erlegte Wölfe, die weggeräumt wurden.' },
    ei:        { group: 'nahrung', use: 'Zum Essen und für die Almküche.', from: 'Hühnerstall.' },
    mehl:      { group: 'rohstoff', use: 'Zutat für die Almküche.', from: 'Nur vom Händler.' },
    schmarrn:  { group: 'nahrung', use: 'Sehr nahrhaft, hebt die Stimmung, gut für Gäste.', from: 'Almküche.' },
    kuchen:    { group: 'nahrung', use: 'Das Nahrhafteste und Teuerste aus der Küche.', from: 'Almküche.' },
    nocken:    { group: 'nahrung', use: 'Nahrhaft, hebt die Stimmung, gut für Gäste.', from: 'Almküche.' },
    heu:       { group: 'rohstoff', use: 'Winterfutter für die Kühe.', from: 'Der Mahder am Heustadel oder Heuschober.' },
  };
  const isGroup = id => RES_GROUPS.some(g => g.id === id);
  function resInfo(k) {
    const d = RES[k] || {}, i = RES_INFO[k] || {};
    const group = isGroup(d.group) ? d.group : i.group || (FOOD.some(f => f[0] === k) ? 'nahrung' : BALANCE.prices[k] > 0 ? 'handel' : 'sonstiges');
    return { group, core: i.core || 0, use: d.use || i.use || '', from: d.from || i.from || '' };
  }
  const resGroups = () => RES_GROUPS.map(g => ({ group: g, list: RES_ORDER.filter(k => resInfo(k).group === g.id) })).filter(g => g.list.length);
  const num = v => String(Math.round(v * 10) / 10).replace('.', ',');
  // Haltbarkeit in Spieltagen als Text („1 Tag“, „1,5 Tage“)
  const tage = sec => { const d = sec / BALANCE.dayLength; return `${num(d)} ${d === 1 ? 'Tag' : 'Tage'}`; };
  function resFacts(k) {
    const f = [], food = FOOD.find(q => q[0] === k), d = RES[k] || {};
    if (food) f.push(`Nährwert ${num(food[1])}`);
    if (BALANCE.prices[k] > 0) f.push(`Händler zahlt ${num(BALANCE.prices[k])} T`);
    if (BALANCE.buy[k] > 0) f.push(`Einkauf ${num(BALANCE.buy[k])} T`);
    if (d.perish > 0) f.push(`hält etwa ${tage(d.perish)}`);
    return f;
  }
  return { CATS, CAT_OF, catOf, groups, FLAT_MAX: 7, RES_GROUPS, RES_INFO, resInfo, resGroups, resFacts, num, tage };
})();
