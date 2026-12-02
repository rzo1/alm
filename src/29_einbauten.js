// ---------------------------------------------------------------------------
// EINBAUTEN: welche Betriebe der Module sich statt als eigenes Gebäude in ein Haus einbauen lassen
// (Mehrzweckgebäude – spart Bauplätze der Alm). Steht hinter allen Modulen, weil es deren Gebäudetypen braucht.
// ---------------------------------------------------------------------------
(() => {
  const into = (type, hosts) => { const d = BUILDINGS[type]; if (!d || d.future) return; d.annexOf = (d.annexOf || []).concat(hosts.filter(h => BUILDINGS[h] && !(d.annexOf || []).includes(h))); };
  into('kueche', ['almhaus', 'almhuette', 'wirtshaus']);       // Küche im Almhaus oder gleich im Gasthaus
  into('waffenkammer', ['almhaus', 'almhuette']);              // Gewehrschrank in der Stube
  into('kaesekeller', ['wirtshaus']);                          // Keller unterm Gasthaus
  if (BUILDINGS.wirtshaus && !BUILDINGS.wirtshaus.future) BUILDINGS.wirtshaus.annexSlots = 1;
  // Mehr Personal: diesen Betrieben lässt sich eine zweite Kraft zuteilen
  for (const t of ['fischer', 'jagdhuette', 'kueche', 'wirtshaus']) if (BUILDINGS[t] && BUILDINGS[t].worker && !BUILDINGS[t].maxWorkers) BUILDINGS[t].maxWorkers = 2;
})();
