// ---------------------------------------------------------------------------
// WAS IST NEU: Band oben rechts im Hauptmenü und das Fenster mit den Neuerungen.
// Neue Fassung veröffentlicht? Oben in LISTE einen Eintrag ergänzen (oder am selben Tag Punkte vorn anfügen) – kurz, aus Sicht der Spieler, nur was
// man im Spiel bemerkt. Das Band leuchtet dann wieder, bis das Fenster einmal offen war (localStorage 'almsim.neu.v1').
//   Neuigkeiten.band()    HTML des Bands fürs Hauptmenü (60_ui.js)      Neuigkeiten.open()    öffnet das Fenster
// ---------------------------------------------------------------------------
const Neuigkeiten = (() => {
  // d = Tag der Veröffentlichung, punkte = [Symbol, Titel, Text]
  const LISTE = [
    { d: '2026-12-30', punkte: [
      ['gewehr', 'Musik bei Gefahr', 'Drei kurze Motive kündigen an, was droht: Unwetter, Wölfe oder Banden. Der Ländler schweigt solange. Laut oder leise stellst du sie mit dem Musikregler.'],
      ['storm', 'Wetter im Endlosspiel', 'Im Endlosspiel blieb das Wetter oft für immer schön. Jetzt gibt es dort Wolken, Regen und Gewitter, auch in bestehenden Spielständen.'],
      ['fo_pfosten', 'Dichte Palisaden, auch per Finger', 'Wandstücke, die sich nur über Eck berühren, schließen jetzt ohne Lücke. Am Tablet ziehst du die Palisade mit einem Finger als Linie.'],
      ['pop', 'Abwechslung im Gasthaus', 'Es bleiben nicht mehr jeden Abend dieselben hängen. Und im Infofenster steht beim Personal, wie viele Leute höchstens hier arbeiten können.'],
    ] },
    { d: '2026-12-29', punkte: [
      ['neu_pause', 'Abspann überspringen', 'Die Kamerafahrt am Ende einer Mission lässt sich überspringen: mit dem Knopf unten rechts, Esc, Leertaste oder Enter.'],
      ['fo_weg', 'Leiserer Bach', 'Der Bach rauscht nur noch halb so laut und übertönt die anderen Geräusche nicht mehr.'],
      ['kaese', 'Rühren im Kessel', 'Vroni und die Sirupkocher stehen jetzt wirklich am Kessel und rühren darin. Der Dampf zieht durch einen Rauchfang ab, und der Käselaib liegt auf den Händen.'],
      ['pop', 'Kein Wedeln mehr', 'Der Wirt und alle anderen schwenken bei der Arbeit keinen Stecken mehr durch die Luft. Sie hämmern, misten, ziehen oder werkeln mit den Händen.'],
      ['fo_weg', 'Über die Brücke', 'Alle gehen über den Belag statt durch den Bach, auch die Gäste, und betreten die Brücke nur an ihren Enden.'],
      ['fo_kuh', 'Kühe weichen aus', 'Kühe gehen umeinander und um den Hirten herum. Und die Knöpfe im Infofenster flackern nicht mehr.'],
    ] },
    { d: '2026-12-27', punkte: [
      ['bergwerk', 'Bergwerk und Schmiede', 'Im Endlosspiel holen Knappen Eisenerz aus dem Berg, später auch Silber und Gold. Die Schmiede macht daraus Eisenzeug und Kuhglocken. Aber Vorsicht: Der Berg arbeitet.'],
      ['forschung', 'Forschung', 'In der Schreibstube erforschst du im Endlosspiel vier Zweige mit Synergien. Es gibt nur 24 Ränge zu vergeben – du musst dich entscheiden.'],
    ] },
    { d: '2026-12-26', punkte: [
      ['storm', 'Schutz bei Gewitter', 'Zieht ein Gewitter auf, ruht die Arbeit im Freien. Alle warten unter Dach und machen danach von selbst weiter.'],
      ['pop', 'Vielfältigere Leute', 'Neben Knechten arbeiten jetzt auch Mägde auf der Alm, und die Bewohner und Gäste sehen unterschiedlicher aus.'],
      ['fo_weg', 'Bessere Wege', 'Leute und Tiere gehen durchs Gatter und um Tröge, Zäune und Veranden herum statt mitten hindurch.'],
    ] },
    { d: '2026-12-22', punkte: [
      ['fo_berg', 'Neue Grafik', 'Landschaft, Gebäude, Tiere und Figuren sind von Grund auf neu gestaltet, mit besserem Licht und mehr Einzelheiten.'],
      ['neu_pause', 'Echte Pause', 'In der Pause stehen auch Figuren, Tiere, Rauch und Wasser still. Umsehen kannst du dich weiterhin.'],
    ] },
  ];
  Icons.D.neu_pause = g => { g.fillStyle = '#c9a65a'; g.strokeStyle = '#4a3208'; g.lineWidth = 2; g.beginPath(); g.arc(32, 32, 27, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#2b2113'; g.fillRect(21, 18, 8, 28); g.fillRect(35, 18, 8, 28); };

  const KEY = 'almsim.neu.v1', stand = () => LISTE[0].d + ':' + LISTE[0].punkte.length;
  let gesehen = null; try { gesehen = localStorage.getItem(KEY); } catch (e) { /* ohne Speicher gilt es nur für diese Sitzung */ }
  const frisch = () => gesehen !== stand();
  const tag = d => { const [y, m, t] = d.split('-').map(Number); return new Date(y, m - 1, t).toLocaleDateString(document.documentElement.lang || 'de', { day: 'numeric', month: 'long', year: 'numeric' }); };

  const band = () => `<div id="menu-neu" class="${frisch() ? 'frisch' : ''}"><button data-m="neu">Was ist neu</button></div>`;
  function open() {
    gesehen = stand(); try { localStorage.setItem(KEY, gesehen); } catch (e) { /* egal */ }
    const b = document.getElementById('menu-neu'); if (b) b.classList.remove('frisch');
    UI.openModal('neu', `<button class="close">✕</button><h2>Was ist neu</h2>${LISTE.map(v => `<h4>${tag(v.d)}</h4>${v.punkte.map(([i, t, x]) => `<div class="neu-p">${UI.ic(i, 'lg')}<div><b>${t}</b><p>${x}</p></div></div>`).join('')}`).join('')}`);
    document.getElementById('modal-box').onclick = e => { if (e.target.closest('.close')) { Sound.play('click'); UI.closeModal(); } };
  }
  Bus.on('ui:menu', m => { if (m === 'neu') open(); });

  const css = document.createElement('style');
  css.textContent = `#menu #btn-fs{right:auto;left:10px}#modal-box.m-neu{width:min(560px,100%)}
    .neu-p{display:flex;gap:12px;align-items:flex-start;padding:7px 0;line-height:1.4}.neu-p .ic{flex:none;margin-top:2px}.neu-p b{color:#fff3d2;font-size:16px}.neu-p p{margin:1px 0 0;font-size:14px}
    #menu>#menu-neu{position:absolute;top:0;right:0;width:168px;height:168px;overflow:hidden;pointer-events:none;z-index:2}
    #menu-neu button{position:absolute;top:39px;right:-52px;width:226px;height:38px;transform:rotate(45deg);pointer-events:auto;cursor:pointer;font:inherit;font-size:15px;font-weight:600;letter-spacing:.05em;color:#fff3d2;text-shadow:0 1px 2px rgba(0,0,0,.6);background:linear-gradient(#a8382c,#7c2219);border:solid #e3c88a;border-width:1px 0;box-shadow:0 3px 10px rgba(0,0,0,.5),inset 0 3px 0 -1px #7c2219,inset 0 4px 0 -1px rgba(227,200,138,.45)}
    #menu-neu button:hover{filter:brightness(1.15)}#menu-neu button:focus-visible{outline:2px solid #fff3d2;outline-offset:-5px}
    #menu-neu.frisch button::before{content:'';display:inline-block;width:8px;height:8px;margin-right:8px;border-radius:50%;background:#ffd75a;vertical-align:2px;animation:neu-puls 1.8s ease-in-out infinite}
    @keyframes neu-puls{50%{box-shadow:0 0 0 5px rgba(255,215,90,.3)}}@media (prefers-reduced-motion:reduce){#menu-neu.frisch button::before{animation:none}}
    @media (max-height:560px){#menu>#menu-neu{width:138px;height:138px}#menu-neu button{top:29px;right:-52px;width:200px;height:34px;font-size:13.5px}}
    @media (max-width:1249px) and (min-height:561px),(max-width:700px){#menu>#menu-neu{top:8px;width:auto;height:auto;overflow:visible}#menu-neu button{position:static;transform:none;width:auto;height:38px;padding:0 12px 0 24px;font-size:14px;clip-path:polygon(0 0,100% 0,100% 100%,0 100%,11px 50%)}}
    @media (max-width:480px){#menu>#menu-neu{top:4px}#menu-neu button{height:32px;font-size:12.5px;letter-spacing:0;padding:0 8px 0 18px}}`;
  document.head.appendChild(css);
  return { band, open, frisch, LISTE };
})();
