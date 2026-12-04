// ---------------------------------------------------------------------------
// SCHWIERIGKEITSGRAD (Oberfläche im laufenden Spiel): Das Almhaus-Infofenster zeigt im Endlosspiel den Grad und lässt ihn ändern –
// leichter sofort, schwerer nach Rückfrage. Die Wahl vor Spielbeginn steht in 60_ui.js (openEndless), Daten und Logik in 2c_schwierigkeit.js.
// Hängt sich an einen schon vorhandenen Zusatz des Almhauses an (UI.ext.info.almhaus), statt ihn zu ersetzen.
// ---------------------------------------------------------------------------
(() => {
  const sw = Sim.schwierigkeit; if (!sw) return;
  const prev = UI.ext.info.almhaus;
  UI.ext.info.almhaus = (b, S) => {
    let h = prev ? prev(b, S) || '' : '';
    if (S.mode !== 'endless') return h;
    const cur = sw.info();
    h += UI.seite('alm', `<div class="row"><span>Schwierigkeit</span><b>${cur.name}</b></div><div class="seg" id="diff-row" style="margin:2px 0 4px">${sw.list().map(d => `<button style="flex:1;padding:6px 4px" class="${d.id === cur.id ? 'on' : ''}" data-act="diff_${d.id}">${d.name}</button>`).join('')}</div><div class="hint">${cur.desc}</div>`);
    return h;
  };
  for (const d of sw.list()) UI.ext.act['diff_' + d.id] = () => {
    const cur = sw.get(); if (cur === d.id) return;
    const go = () => { sw.set(d.id); UI.refresh(); };
    if (sw.harder(d.id, cur)) UI.confirm('Schwierigkeit erhöhen?', `${d.name}: ${d.desc}`, `Auf „${d.name}“ stellen`, go); else go();
  };
})();
