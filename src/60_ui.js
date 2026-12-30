// ---------------------------------------------------------------------------
// BENUTZEROBERFLÄCHE: Hauptmenü, Ressourcen- und Bauleiste, Infofenster, Dialoge,
// Aufgaben, Handel, Einstellungen. Reines DOM – spricht nur über Bus/Sim mit dem Spiel.
// ---------------------------------------------------------------------------
const Icons = (() => {
  const cache = {};
  const D = {
    taler(g) { const gr = g.createRadialGradient(26, 24, 4, 32, 32, 26); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(0.6, '#e2b23a'); gr.addColorStop(1, '#9a6a14'); g.fillStyle = gr; g.beginPath(); g.arc(32, 32, 24, 0, TAU); g.fill(); g.strokeStyle = '#7a520e'; g.lineWidth = 3; g.stroke(); g.beginPath(); g.arc(32, 32, 17, 0, TAU); g.lineWidth = 1.5; g.stroke(); g.fillStyle = '#7a520e'; g.font = 'bold 24px Georgia'; g.textAlign = 'center'; g.fillText('T', 32, 41); },
    bretter(g) { for (let i = 0; i < 4; i++) { g.save(); g.translate(32, 46 - i * 10); g.rotate((i % 2 ? -1 : 1) * 0.06); g.fillStyle = i % 2 ? '#c99a5b' : '#b98649'; g.fillRect(-26, -5, 52, 9); g.strokeStyle = '#6b4a22'; g.lineWidth = 1.5; g.strokeRect(-26, -5, 52, 9); g.fillStyle = '#e2bd86'; g.beginPath(); g.ellipse(-20, -0.5, 4, 3.4, 0, 0, TAU); g.fill(); g.restore(); } },
    proviant(g) { g.fillStyle = '#b8793a'; g.beginPath(); g.ellipse(32, 36, 25, 17, 0, 0, TAU); g.fill(); g.fillStyle = '#d99a52'; g.beginPath(); g.ellipse(32, 32, 23, 13, 0, 0, TAU); g.fill(); g.strokeStyle = '#8a5524'; g.lineWidth = 3; for (const x of [20, 32, 44]) { g.beginPath(); g.moveTo(x - 4, 25); g.lineTo(x + 4, 37); g.stroke(); } },
    milch(g) { const gr = g.createLinearGradient(16, 0, 48, 0); gr.addColorStop(0, '#8d9399'); gr.addColorStop(0.4, '#e9edf0'); gr.addColorStop(1, '#7c8288'); g.fillStyle = gr; g.beginPath(); g.moveTo(18, 56); g.lineTo(18, 28); g.quadraticCurveTo(18, 20, 25, 16); g.lineTo(25, 9); g.lineTo(39, 9); g.lineTo(39, 16); g.quadraticCurveTo(46, 20, 46, 28); g.lineTo(46, 56); g.closePath(); g.fill(); g.strokeStyle = '#4d5257'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#fff'; g.fillRect(24, 6, 16, 5); g.strokeRect(24, 6, 16, 5); },
    wheel(g, c1, c2, holes) { g.fillStyle = c2; g.beginPath(); g.ellipse(32, 38, 25, 15, 0, 0, TAU); g.fill(); g.fillStyle = c1; g.beginPath(); g.ellipse(32, 30, 25, 15, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(80,50,10,.7)'; g.lineWidth = 1.5; g.stroke(); if (holes) { g.fillStyle = c2; for (const [x, y, r] of [[22, 28, 3.5], [36, 25, 2.6], [40, 34, 3.2], [28, 36, 2.2]]) { g.beginPath(); g.ellipse(x, y, r, r * 0.7, 0, 0, TAU); g.fill(); } } },
    kaese(g) { D.wheel(g, '#f6eec0', '#d9cc8e', false); },
    bergkaese(g) { D.wheel(g, '#f0b93c', '#b9801c', true); },
    holunder(g) { g.strokeStyle = '#7a2f3a'; g.lineWidth = 2; for (const [x, y] of [[20, 40], [32, 46], [44, 40], [26, 30], [38, 30]]) { g.beginPath(); g.moveTo(32, 12); g.lineTo(x, y); g.stroke(); } for (const [x, y] of [[20, 40], [32, 46], [44, 40], [26, 30], [38, 30], [14, 32], [50, 32], [32, 36], [24, 48], [40, 48]]) { const gr = g.createRadialGradient(x - 2, y - 2, 1, x, y, 7); gr.addColorStop(0, '#7c5aa8'); gr.addColorStop(1, '#22102e'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 6.5, 0, TAU); g.fill(); } g.fillStyle = '#3d7a2c'; g.beginPath(); g.ellipse(42, 13, 10, 5, -0.4, 0, TAU); g.fill(); },
    sirup(g) { const gr = g.createLinearGradient(20, 0, 44, 0); gr.addColorStop(0, '#3b1140'); gr.addColorStop(0.45, '#9a3fa0'); gr.addColorStop(1, '#3b1140'); g.fillStyle = gr; g.beginPath(); g.moveTo(21, 58); g.lineTo(21, 30); g.quadraticCurveTo(21, 23, 28, 20); g.lineTo(28, 10); g.lineTo(36, 10); g.lineTo(36, 20); g.quadraticCurveTo(43, 23, 43, 30); g.lineTo(43, 58); g.closePath(); g.fill(); g.strokeStyle = '#1d0820'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#c9a66b'; g.fillRect(27, 4, 10, 7); g.fillStyle = '#f1e7cf'; g.fillRect(23, 34, 18, 13); g.fillStyle = '#5b1f55'; g.beginPath(); g.arc(32, 40.5, 4, 0, TAU); g.fill(); },
    pop(g) { g.fillStyle = '#f3e3bd'; g.beginPath(); g.arc(32, 20, 11, 0, TAU); g.fill(); g.beginPath(); g.moveTo(10, 58); g.quadraticCurveTo(10, 34, 32, 34); g.quadraticCurveTo(54, 34, 54, 58); g.closePath(); g.fill(); g.fillStyle = '#38543b'; g.beginPath(); g.ellipse(32, 12, 15, 4, 0, 0, TAU); g.fill(); g.fillRect(23, 2, 18, 10); },
    sat(g) { g.fillStyle = '#f0c95a'; g.beginPath(); g.arc(32, 32, 24, 0, TAU); g.fill(); g.strokeStyle = '#7a520e'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#5a3a0a'; g.beginPath(); g.arc(23, 26, 3.4, 0, TAU); g.arc(41, 26, 3.4, 0, TAU); g.fill(); g.beginPath(); g.arc(32, 33, 13, 0.2, Math.PI - 0.2); g.stroke(); },
    lock(g) { g.strokeStyle = '#c9c2b2'; g.lineWidth = 6; g.beginPath(); g.arc(32, 26, 11, Math.PI, 0); g.stroke(); g.fillStyle = '#c9c2b2'; g.beginPath(); g.roundRect(15, 26, 34, 28, 5); g.fill(); g.fillStyle = '#2a2622'; g.beginPath(); g.arc(32, 38, 4, 0, TAU); g.fill(); g.fillRect(30, 38, 4, 9); },
    clear(g) { g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(32, 32, 13, 0, TAU); g.fill(); g.strokeStyle = '#ffd24a'; g.lineWidth = 4; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.beginPath(); g.moveTo(32 + Math.cos(a) * 19, 32 + Math.sin(a) * 19); g.lineTo(32 + Math.cos(a) * 27, 32 + Math.sin(a) * 27); g.stroke(); } },
    cloudShape(g, c) { g.fillStyle = c; g.beginPath(); g.arc(22, 36, 11, 0, TAU); g.arc(34, 28, 14, 0, TAU); g.arc(46, 36, 10, 0, TAU); g.fill(); g.fillRect(22, 34, 24, 13); },
    cloudy(g) { g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(44, 20, 10, 0, TAU); g.fill(); D.cloudShape(g, '#eef2f6'); },
    rain(g) { D.cloudShape(g, '#b9c3cf'); g.strokeStyle = '#7fb4e0'; g.lineWidth = 3; for (const x of [22, 33, 44]) { g.beginPath(); g.moveTo(x, 50); g.lineTo(x - 4, 60); g.stroke(); } },
    brewing(g) { D.cloudShape(g, '#6d7480'); g.fillStyle = '#ffd24a'; g.font = 'bold 22px Georgia'; g.fillText('!', 30, 62); },
    storm(g) { D.cloudShape(g, '#59606c'); g.fillStyle = '#ffe14a'; g.beginPath(); g.moveTo(34, 44); g.lineTo(24, 56); g.lineTo(31, 56); g.lineTo(27, 64); g.lineTo(41, 51); g.lineTo(33, 51); g.closePath(); g.fill(); },
  };
  // Knöpfe der oberen Leiste: Vorrat (Kiste), Meldungen (Brief), Almanach (Buch)
  D.vorrat = g => { g.fillStyle = '#b98649'; g.fillRect(9, 24, 46, 30); g.strokeStyle = '#5a3a1a'; g.lineWidth = 3; g.strokeRect(9, 24, 46, 30); g.fillStyle = '#d6a868'; g.beginPath(); g.moveTo(6, 24); g.lineTo(16, 12); g.lineTo(48, 12); g.lineTo(58, 24); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(9, 38); g.lineTo(55, 38); g.moveTo(24, 24); g.lineTo(24, 54); g.moveTo(40, 24); g.lineTo(40, 54); g.stroke(); };
  D.protokoll = g => { g.fillStyle = '#f3e3bd'; g.beginPath(); g.roundRect(8, 16, 48, 34, 4); g.fill(); g.strokeStyle = '#6b4a22'; g.lineWidth = 3; g.stroke(); g.beginPath(); g.moveTo(9, 18); g.lineTo(32, 36); g.lineTo(55, 18); g.stroke(); };
  D.almanach = g => { g.fillStyle = '#8c2f25'; g.beginPath(); g.roundRect(12, 8, 42, 50, 4); g.fill(); g.strokeStyle = '#3a120c'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#f3e3bd'; g.fillRect(18, 50, 34, 5); g.fillStyle = '#f2c94c'; g.font = 'bold 26px Georgia'; g.textAlign = 'center'; g.fillText('A', 33, 40); };
  const get = name => { if (!cache[name]) { const c = Tex.mk(64), g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; (D[name] || D.lock)(g); cache[name] = c.toDataURL(); } return cache[name]; };
  get.D = D;   // eigene Symbole: Icons.D.name = g => { … } (64×64-Canvas)
  return get;
})();

const Portraits = (() => {
  const cache = {};
  function draw(who) {
    const c = Tex.mk(200), g = c.getContext('2d'), P = {
      sepp: { skin: '#dba27c', hair: '#d9d9d4', hat: '#38543b', coat: '#4f5b3b', shirt: '#efe9da', beard: '#e2e2dc', brow: '#bdbdb6' },
      vroni: { skin: '#f0c3a2', hair: '#e2b84c', coat: '#a3242b', shirt: '#f6f1e6', female: true, brow: '#b98a2c' },
      xaver: { skin: '#d9a682', hair: '#2b2019', hat: '#1d1d22', coat: '#2f4d80', shirt: '#e9e4d8', beard: '#3a2a1f', brow: '#2b2019', tall: true },
      // Kampagne II: Kapellmeister der Talmusik (roter Musikantenjanker, Schnauzbart) und der Reiseschriftsteller aus der Stadt (Strohhut, Zwicker)
      alois: { skin: '#e0ab86', hair: '#7a5a3a', hat: '#2f3f2c', coat: '#8c2f25', shirt: '#f1ece0', brow: '#6a4a2c', moustache: '#7a5a3a' },
      federl: { skin: '#eccdb4', hair: '#55504a', hat: '#d9c79a', coat: '#6d7480', shirt: '#fbfaf5', brow: '#55504a', glasses: true },
      // Kampagne III: der wortkarge Bergführer (wettergegerbt, grauer Bart, Lodenhut) und der Pfarrer zur Kreuzweihe (schwarzer Rock, Brille)
      korbinian: { skin: '#c48f6a', hair: '#8f8a80', hat: '#4a4a40', coat: '#5d6156', shirt: '#d8d2c2', beard: '#9a958a', brow: '#6f6a60' },
      pfarrer: { skin: '#ecc9ae', hair: '#cfcfca', hat: '#17171a', coat: '#1b1b20', shirt: '#ffffff', brow: '#a8a8a2', glasses: true },
      // Kampagne V: der Hauptmann der Obrigkeit (blauer Rock, hoher schwarzer Hut, grauer Schnauzbart) und die Witwe vom Sonnberg (graues Haar, schwarzes Tuch)
      hauptmann: { skin: '#d8a988', hair: '#8a8a84', hat: '#1d1d22', coat: '#2f4a7a', shirt: '#e6e0d0', brow: '#6a6a66', moustache: '#8a8a84', tall: true },
      notburga: { skin: '#e6c0a4', hair: '#b9b6ae', coat: '#2b2a2e', shirt: '#e9e6de', female: true, brow: '#8a8780' },
      // Kampagne IV: der Oberaufseher der Finanzwache (graugrüner Dienstrock, Schirmkappe, grauer Schnauzbart)
      griesbacher: { skin: '#dcae8e', hair: '#8d8a84', hat: '#3c4a44', coat: '#4a5a52', shirt: '#c9b46a', brow: '#5f5c57', moustache: '#8d8a84' },
    }[who];
    // Hintergrund: Himmel und Berge
    const sky = g.createLinearGradient(0, 0, 0, 200); sky.addColorStop(0, '#6f9fd1'); sky.addColorStop(0.7, '#d7e6ee'); g.fillStyle = sky; g.fillRect(0, 0, 200, 200);
    g.fillStyle = '#8fa3b0'; g.beginPath(); g.moveTo(0, 130); g.lineTo(40, 70); g.lineTo(70, 105); g.lineTo(120, 50); g.lineTo(165, 100); g.lineTo(200, 80); g.lineTo(200, 200); g.lineTo(0, 200); g.fill();
    g.fillStyle = '#f4f7fa'; g.beginPath(); g.moveTo(120, 50); g.lineTo(104, 68); g.lineTo(118, 64); g.lineTo(126, 72); g.lineTo(136, 66); g.fill();
    g.fillStyle = '#4f7a3a'; g.beginPath(); g.ellipse(100, 215, 170, 60, 0, 0, TAU); g.fill();
    // Schultern
    g.fillStyle = P.coat; g.beginPath(); g.moveTo(22, 200); g.quadraticCurveTo(26, 142, 76, 136); g.lineTo(124, 136); g.quadraticCurveTo(174, 142, 178, 200); g.fill();
    g.fillStyle = P.shirt; g.beginPath(); g.moveTo(78, 136); g.lineTo(100, 178); g.lineTo(122, 136); g.fill();
    if (P.female) { g.fillStyle = P.shirt; g.beginPath(); g.ellipse(44, 160, 22, 26, 0.3, 0, TAU); g.ellipse(156, 160, 22, 26, -0.3, 0, TAU); g.fill(); g.strokeStyle = '#2f6b4a'; g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(88, 150 + i * 12); g.lineTo(112, 156 + i * 12); g.stroke(); } }
    else { g.fillStyle = '#2a1d14'; g.fillRect(70, 150, 6, 50); g.fillRect(124, 150, 6, 50); }
    // Hals & Kopf
    g.fillStyle = P.skin; g.fillRect(86, 116, 28, 28);
    if (P.female) { g.fillStyle = P.hair; g.beginPath(); g.ellipse(100, 84, 47, 50, 0, 0, TAU); g.fill(); }
    g.fillStyle = P.skin; g.beginPath(); g.ellipse(100, 90, 38, 44, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(214,110,90,0.35)'; g.beginPath(); g.ellipse(74, 102, 10, 7, 0, 0, TAU); g.ellipse(126, 102, 10, 7, 0, 0, TAU); g.fill();
    g.fillStyle = P.skin; g.beginPath(); g.ellipse(62, 92, 6, 10, 0, 0, TAU); g.ellipse(138, 92, 6, 10, 0, 0, TAU); g.fill();
    // Haare / Hut
    if (P.female) {
      g.fillStyle = P.hair; g.beginPath(); g.moveTo(60, 84); g.quadraticCurveTo(64, 40, 100, 44); g.quadraticCurveTo(136, 40, 140, 84); g.quadraticCurveTo(120, 58, 100, 62); g.quadraticCurveTo(80, 58, 60, 84); g.fill();
      for (const s of [-1, 1]) { g.save(); g.translate(100 + s * 46, 100); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#c99a34' : P.hair; g.beginPath(); g.ellipse(s * i * 1.5, i * 14, 9, 9, 0, 0, TAU); g.fill(); } g.fillStyle = '#a3242b'; g.beginPath(); g.ellipse(s * 9, 86, 8, 5, 0, 0, TAU); g.fill(); g.restore(); }
    } else {
      g.fillStyle = P.hair; g.beginPath(); g.ellipse(100, 62, 39, 22, 0, Math.PI, 0); g.fill(); g.fillRect(61, 60, 8, 34); g.fillRect(131, 60, 8, 34);
      g.fillStyle = P.hat; g.beginPath(); g.ellipse(100, 58, 62, 12, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(66, 58); g.quadraticCurveTo(68, P.tall ? 4 : 18, 100, P.tall ? 2 : 16); g.quadraticCurveTo(132, P.tall ? 4 : 18, 134, 58); g.fill();
      g.fillStyle = who === 'sepp' ? '#b8862e' : '#8c2f25'; g.fillRect(67, 46, 66, 7);
      if (who === 'sepp') { g.fillStyle = '#f1ece0'; g.beginPath(); g.moveTo(128, 48); g.quadraticCurveTo(150, 20, 142, 4); g.quadraticCurveTo(132, 22, 122, 46); g.fill(); }
    }
    // Gesicht
    for (const s of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(100 + s * 15, 88, 7, 5, 0, 0, TAU); g.fill(); g.fillStyle = who === 'vroni' ? '#3b6ea8' : '#4a3a28'; g.beginPath(); g.arc(100 + s * 15, 88, 3.6, 0, TAU); g.fill(); g.strokeStyle = P.brow; g.lineWidth = who === 'sepp' ? 5 : 3; g.beginPath(); g.moveTo(100 + s * 6, 78 + (who === 'sepp' ? 2 : 0)); g.quadraticCurveTo(100 + s * 16, 73, 100 + s * 25, 79); g.stroke(); }
    g.strokeStyle = 'rgba(120,70,50,0.8)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(100, 90); g.quadraticCurveTo(106, 104, 98, 106); g.stroke();
    if (P.beard) {
      g.fillStyle = P.beard; g.beginPath(); g.moveTo(64, 100); g.quadraticCurveTo(66, 150, 100, 156); g.quadraticCurveTo(134, 150, 136, 100); g.quadraticCurveTo(120, 118, 100, 112); g.quadraticCurveTo(80, 118, 64, 100); g.fill();
      g.beginPath(); g.ellipse(88, 112, 15, 6, -0.2, 0, TAU); g.ellipse(112, 112, 15, 6, 0.2, 0, TAU); g.fill();
      g.strokeStyle = '#8a4a3a'; g.lineWidth = 2; g.beginPath(); g.arc(100, 116, 8, 0.25, Math.PI - 0.25); g.stroke();
    } else { g.strokeStyle = '#b5524a'; g.lineWidth = 3.5; g.beginPath(); g.arc(100, 110, 11, 0.3, Math.PI - 0.3); g.stroke(); }
    if (P.moustache) { g.fillStyle = P.moustache; g.beginPath(); g.ellipse(88, 107, 14, 5, -0.25, 0, TAU); g.ellipse(112, 107, 14, 5, 0.25, 0, TAU); g.fill(); }
    if (P.glasses) { g.strokeStyle = '#3a342c'; g.lineWidth = 2.5; for (const s of [-1, 1]) { g.beginPath(); g.arc(100 + s * 15, 88, 10, 0, TAU); g.stroke(); } g.beginPath(); g.moveTo(95, 87); g.lineTo(105, 87); g.stroke(); }
    if (who === 'sepp') { g.strokeStyle = 'rgba(120,80,60,0.45)'; g.lineWidth = 1.5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(100 + s * 26, 86); g.lineTo(100 + s * 34, 82); g.moveTo(100 + s * 26, 90); g.lineTo(100 + s * 34, 92); g.stroke(); } }
    // Vignette
    const v = g.createRadialGradient(100, 95, 60, 100, 100, 140); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(30,15,0,0.55)'); g.fillStyle = v; g.fillRect(0, 0, 200, 200);
    return c.toDataURL();
  }
  return who => cache[who] || (cache[who] = draw(who));
})();

const UI = (() => {
  const $ = s => document.querySelector(s), el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  let root, hl = null, hlSel = null, hlTab = false, hlAuto = '', infoSel = null, infoHTML = '', infoT = 0, thumbs = {}, lastRes = {}, dlg = null, floaters = [], modalKind = null, demolishArm = 0, annexOpen = false, infoPaged = null, tradeOrder = null;
  const ic = (n, cls = '') => `<img class="ic ${cls}" src="${Icons(n)}" alt="">`;
  const bar = (v, cls = '') => `<span class="bar ${cls}"><i style="width:${clamp(v, 0, 100).toFixed(0)}%"></i></span>`;
  const click = () => Sound.play('click');
  // Erweiterungspunkte: info[Gebäudetyp](b, S) → HTML-Zusatz; sel[Art](sel, S) → HTML für eigene Auswahl-Arten (null = Auswahl ungültig);
  // act[Name](sel, S) → Klick auf data-act="Name"; agent(a, S) → HTML-Zusatz im Bewohnerfenster; cow(c, S) → Zusatz im Kuhfenster;
  // settings: [{ key, label, hint, type: 'toggle' }] → zusätzliche Schalter ganz unten im Einstellungsdialog (Wert in settings[key], Bus 'settings')
  // almanach: [{ id, title, html: S => '…' }] → eigene Seiten im Almanach (6d_almanach.js)
  const EXT = { info: {}, sel: {}, act: {}, agent: [], cow: [], settings: [], almanach: [], bau: [] };
  // Bauleiste (Kategorien), Vorratsfenster, Meldungsprotokoll, Andockbereiche
  let bbUnlocked = [], bbCat = '', bbOpen = false, bbHTML = '', almHTML = '', chips = {}, pop = '', popHTML = '', log = [], unread = 0, lastToast = '', lastToastT = 0, layT = '', nowT = 0;
  const DOCK = { 'ev-panel': 'dock-left', 'kampf-hud': 'dock-left', 'zombie-hud': 'dock-top' };   // Leisten der Module → Andockbereich
  const small = () => innerHeight <= 560 || innerWidth <= 820;

  function init() {
    root = $('#ui');
    // Holztextur für die geschnitzte Oberfläche
    const w = Tex.wood(), c = Tex.mk(256), g = c.getContext('2d');
    g.drawImage(w, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#8a5a30'; g.fillRect(0, 0, 256, 256);
    document.documentElement.style.setProperty('--wood', `url(${c.toDataURL()})`);
    g.fillStyle = '#6b5a4a'; g.fillRect(0, 0, 256, 256);
    document.documentElement.style.setProperty('--wood-dark', `url(${c.toDataURL()})`);

    root.innerHTML = `
      <div id="hud" class="hidden">
        <div id="topbar" class="wood">
          <div id="resbar">${RES_ORDER.filter(r => Oberflaeche.resInfo(r).core).map(r => `<div class="res p${Oberflaeche.resInfo(r).core}" data-res="${r}" title="${RES[r].name}">${ic(r)}<b>0</b></div>`).join('')}</div>
          <button class="res rbtn" id="btn-vorrat" title="Vorrat: alle Waren (V)">${ic('vorrat')}<b>Vorrat</b></button>
          <div class="res" id="pop" title="Bewohner / Schlafplätze">${ic('pop')}<b>0</b></div>
          <div class="res" id="sat" title="Zufriedenheit">${ic('sat')}<b>0%</b></div>
          <div class="grow"></div>
          <div id="clock"><img class="ic" id="wx"><div><b id="clock-time">08:00</b><small id="clock-day">Tag 1 · Sommer</small></div></div>
          <div id="speed">${[['0', '❚❚', 'Pause (Leertaste)'], ['1', '▶', 'Normal (1)'], ['2', '▶▶', 'Schnell (2)'], ['3', '▶▶▶', 'Sehr schnell (3)']].map(s => `<button class="ibtn" data-speed="${s[0]}" title="${s[2]}">${s[1]}</button>`).join('')}<button class="ibtn" id="speed-cycle" title="Tempo wechseln">▶</button></div>
          <button class="ibtn" id="btn-log" title="Meldungen (M)">${ic('protokoll')}<i class="badge hidden"></i></button>
          <button class="ibtn" id="btn-alm" title="Almanach: Nachschlagewerk (F1)">${ic('almanach')}</button>
          <button class="ibtn" id="btn-menu" title="Menü (Esc)">☰</button>
        </div>
        <div id="col-left"><div id="dock-top"></div><div id="objectives" class="wood panel hidden"></div><div id="toasts"></div><div class="grow"></div><div id="dock-left"></div></div>
        <div id="info" class="wood panel hidden"></div>
        <div id="vorrat" class="wood panel pop hidden"></div>
        <div id="logpanel" class="wood panel pop hidden"></div>
        <div id="buildbar" class="wood hidden"></div>
        <div id="placebar" class="wood hidden"><span id="place-hint"></span><button class="btn" data-place="rot">⟳ Drehen (R)</button><button class="btn gold" data-place="ok">✓ Bauen</button><button class="btn" data-place="cancel">✕ Abbrechen</button></div>
        <button id="trade-btn" class="btn gold hidden">${ic('taler')} Mit dem Händler handeln</button>
        <div id="dialog" class="wood hidden"><img id="dlg-portrait"><div id="dlg-body"><div id="dlg-name"></div><div id="dlg-text"></div></div><button class="btn gold" id="dlg-next">Weiter ▸</button></div>
      </div>
      <div id="floaters"></div>
      <div id="arrow" class="hidden"><svg viewBox="0 0 40 48"><path d="M20 46 L4 22 H14 V2 H26 V22 H36 Z" fill="#f2c94c" stroke="#5a3a0a" stroke-width="3" stroke-linejoin="round"/></svg></div>
      <div id="letterbox"><i></i><i></i><button class="btn hidden" id="cine-skip">Überspringen ▸</button></div>
      <div id="menu" class="hidden"></div>
      <div id="modal" class="hidden"><div id="modal-box" class="wood panel"></div></div>`;

    $('#speed').addEventListener('click', e => { const b = e.target.closest('[data-speed]'); if (b) { click(); Bus.emit('ui:speed', +b.dataset.speed); } });
    $('#btn-menu').addEventListener('click', () => { click(); Bus.emit('ui:pause'); });
    $('#buildbar').addEventListener('click', e => {
      const b = e.target.closest('[data-build]'), c = e.target.closest('[data-cat]');
      if (b) { click(); Bus.emit('ui:build', b.dataset.build); }
      else if (c) { click(); if (c.dataset.cat === bbCat) bbOpen = !bbOpen; else { bbCat = c.dataset.cat; bbOpen = true; } renderBuild(); }
    });
    $('#speed-cycle').addEventListener('click', () => { click(); Bus.emit('ui:speed', lastSpeed >= 3 || lastSpeed < 1 ? 1 : lastSpeed + 1); });
    $('#btn-vorrat').addEventListener('click', () => { click(); togglePop('vorrat'); });
    $('#btn-log').addEventListener('click', () => { click(); togglePop('log'); });
    $('#btn-alm').addEventListener('click', () => { click(); Almanach.open(); });
    for (const id of ['vorrat', 'logpanel']) $('#' + id).addEventListener('click', e => { if (e.target.closest('.close')) { click(); togglePop(''); } });
    document.body.classList.toggle('touch', IS_TOUCH);
    // Tasten der Oberfläche: Tab = nächste Baukategorie, V = Vorrat, M = Meldungen, F1 = Almanach; Esc schließt zuerst ein offenes Klappfenster
    window.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT' || $('#hud').classList.contains('hidden') || document.body.classList.contains('cine')) return;
      const k = e.key.toLowerCase();
      if (k === 'escape' && pop && !modalKind) { togglePop(''); e.stopImmediatePropagation(); return; }
      if (modalKind || dlg || e.ctrlKey || e.metaKey || e.altKey) return;
      if (k === 'tab') { if (cycleCat(e.shiftKey ? -1 : 1)) e.preventDefault(); }
      else if (k === 'v') togglePop('vorrat'); else if (k === 'm') togglePop('log');
      else if (k === 'f1') { e.preventDefault(); Almanach.open(); }
    }, true);
    $('#placebar').addEventListener('click', e => { const b = e.target.closest('[data-place]'); if (b) { click(); Bus.emit('ui:place', b.dataset.place); } });
    $('#trade-btn').addEventListener('click', () => { click(); openTrade(); });
    $('#dlg-next').addEventListener('click', nextDialog);
    $('#dialog').addEventListener('click', e => { if (e.target.id !== 'dlg-next') nextDialog(); });
    $('#info').addEventListener('click', onInfoClick);
    $('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && modalKind !== 'victory') closeModal(); });
    for (const id of ['hud', 'menu', 'modal']) $('#' + id).addEventListener('pointerdown', e => e.stopPropagation());
    Seiten.init();
    Bus.on('toast', toast);
    Bus.on('produced', (res, n, at) => { if (Sim.S.mode !== 'menu') floater(`+${n} ${ic(res)}`, at.x, at.z); });
    Bus.on('sold', () => { infoHTML = ''; });
  }
  const show = (sel, on) => $(sel).classList.toggle('hidden', !on);

  // -------------------------------- Menü -----------------------------------
  function showMenu(hasSave, progress, all) {
    const done = progress.done || {};
    // Eine Kampagne ist spielbar, sobald es ihre erste Mission gibt, und offen, wenn die vorige Kampagne gemeistert ist
    const playable = c => c.missions.some(ms => ms.id && MISSIONS[ms.id]);
    const campOpen = i => i === 0 || all || CAMPAIGNS[i - 1].missions.filter(ms => ms.id && MISSIONS[ms.id]).every(ms => done[ms.id]);
    const missionList = (c, ci) => c.missions.map((ms, k) => {
      const exists = !!(ms.id && MISSIONS[ms.id]), open = exists && campOpen(ci) && (k === 0 || all || done[c.missions[k - 1].id]);
      return `<button class="mis ${done[ms.id] ? 'done' : ''}" data-m="mission:${ms.id || ''}" ${open ? '' : 'disabled'} title="${!exists ? 'Demnächst' : open ? 'Mission starten' : k === 0 ? 'Erst die vorige Kampagne meistern' : 'Erst die vorige Mission meistern'}"><i>${done[ms.id] ? '✔' : k + 1}</i>${ms.title}</button>`;
    });
    // Jede Kampagne schlägt die Seite mit ihrer nächsten offenen Mission auf
    CAMPAIGNS.forEach((c, i) => { const k = c.missions.findIndex(ms => !done[ms.id]); Seiten.setze('p', 'kampagne' + i, Math.floor((k < 0 ? 0 : k) / Seiten.je(4))); });
    const m = $('#menu');
    m.innerHTML = `
      <button class="ibtn" id="btn-fs" data-m="fullscreen" data-fs title="Vollbild (F)">⛶</button>${Neuigkeiten.band()}
      <div id="title"><div class="title-sub">Eine Wirtschaftssimulation in den Alpen</div><h1>ALMSIMULATOR</h1><div class="title-orn"><i></i><span>✦</span><i></i></div></div>
      <div id="menu-main" class="wood panel">
        <button class="btn gold big" data-m="start">Tutorial starten</button>
        <button class="btn big" data-m="endless">Endlosspiel</button>
        <button class="btn big" data-m="continue" ${hasSave ? '' : 'disabled'}>Fortsetzen</button>
        <button class="btn big" data-m="settings">Einstellungen</button>
      </div>
      <div id="campaigns">${CAMPAIGNS.map((c, i) => `
        <div class="camp wood ${playable(c) ? '' : 'locked'}" style="--cc:${c.color}">
          <div class="camp-n">Kampagne ${['I', 'II', 'III', 'IV', 'V'][i]}</div><h3>${c.title}</h3><p>${c.desc}</p>
          ${playable(c) ? Seiten.liste('kampagne' + i, missionList(c, i), 4, 'mis-list') : ''}
          <div class="camp-f">${!playable(c) ? `${ic('lock')}<span>Demnächst</span>` : `<span>${c.missions.filter(ms => done[ms.id]).length} von ${c.missions.length} gemeistert</span>`}<small>${c.missions.length} Missionen</small></div>
        </div>`).join('')}</div>
      <div id="menu-foot">Alles in diesem Spiel – Landschaft, Figuren, Klänge und Musik – entsteht prozedural im Browser. <button class="linkbtn" data-m="feedback">Fehler melden · Rückmeldung</button><br>Spielstand: <button class="linkbtn" data-m="export">als Datei sichern</button> · <button class="linkbtn" data-m="import">aus Datei laden</button></div>`;
    m.onclick = e => { const b = e.target.closest('[data-m]'); if (b && !b.disabled) { click(); Bus.emit('ui:menu', b.dataset.m); } };
    show('#menu', true); show('#hud', false); Seiten.apply(m);
  }
  function hideMenu() { show('#menu', false); }
  function showHUD(on) { show('#hud', on); }

  // ------------------------------- Bauleiste -------------------------------
  // Bis Oberflaeche.FLAT_MAX freigeschaltete Gebäude: flache Leiste wie eh und je. Darüber: Reiter je Kategorie (BUILDINGS.x.cat).
  // Auf niedrigen Bildschirmen zeigt die Leiste entweder die Reiter oder die Gebäude der offenen Kategorie (bbOpen).
  function setBuildList(unlocked) { bbUnlocked = unlocked.slice(); bbHTML = ''; renderBuild(); show('#buildbar', bbUnlocked.length > 0 && !$('#placebar').offsetParent); }
  const thumb = t => thumbs[t] || (thumbs[t] = Gfx.thumbnail(t));
  const buildTypes = () => BUILD_ORDER.filter(t => bbUnlocked.includes(t) && !BUILDINGS[t].annexOnly);   // annexOnly: gibt es nur als Einbau (Kammer)
  const buildCats = () => { const l = buildTypes(), g = Oberflaeche.groups(l); return l.length > Oberflaeche.FLAT_MAX && g.length > 1 ? g : null; };
  function renderBuild() {
    const bb = $('#buildbar'), list = buildTypes(), cats = buildCats(), placing = (bb.querySelector('.bbtn.active') || { dataset: {} }).dataset.build;
    const btn = t => { const d = BUILDINGS[t], lv = (d.levels || []).filter(l => !l.when || l.when(Sim.S)); return `<button class="bbtn${t === placing ? ' active' : ''}${lv.length ? ' up' : ''}" data-build="${t}" title="${d.desc}${lv.length ? ' – Ausbaubar: ' + lv.map(l => l.name).join(' → ') : ''}"><img src="${thumb(t)}"><span>${d.name}</span><em>${Object.keys(d.cost).map(k => `${ic(k)}${d.cost[k]}`).join(' ')}</em></button>`; };
    let h;
    if (!cats) h = `<div class="bb-list"><div class="bb-title">Bauen</div>${list.map(btn).join('')}<div class="bbtn soon" title="Räucherkammer, Sägewerk, Brennerei, Markt, Lager – in späteren Kampagnen">${ic('lock')}<span>Weitere</span><em>Demnächst</em></div></div>`;
    else {
      if (!cats.some(g => g.cat.id === bbCat)) bbCat = cats[0].cat.id;
      h = `<div class="bb-tabs" title="Kategorie wechseln: Tab">${cats.map(g => `<button class="bb-tab${g.cat.id === bbCat ? ' on' : ''}" data-cat="${g.cat.id}"><span class="l">${g.cat.name}</span><span class="s">${g.cat.short}</span><small>${g.types.length}</small></button>`).join('')}</div>
        <div class="bb-list">${cats.find(g => g.cat.id === bbCat).types.map(btn).join('')}</div>`;
    }
    if (h !== bbHTML) { bbHTML = h; almHTML = ''; bb.innerHTML = `<div class="bb-alm hidden"></div>` + h; }
    bb.classList.toggle('cats', !!cats); bb.classList.toggle('open', bbOpen);
  }
  function cycleCat(dir) {
    const cats = buildCats(); if (!cats || !$('#buildbar').offsetParent) return false;
    const i = cats.findIndex(g => g.cat.id === bbCat); bbCat = cats[(i + dir + cats.length) % cats.length].cat.id; bbOpen = true; click(); renderBuild(); return true;
  }
  // Dezenter Zähler der Alm-Grenze über der Bauleiste („Heimalm 5 / 8“); in der flachen Leiste erst, wenn es eng wird
  function updateAlmCount() {
    const e = $('#buildbar .bb-alm'); if (!e) return;
    const l = Sim.almen && Sim.S.mode !== 'menu' ? Sim.almen.list().filter(a => a.founded) : [], flat = !buildCats();
    const h = l.filter(a => !flat || a.main >= a.mainMax - 2).map(a => `<span class="${a.main >= a.mainMax ? 'bad' : ''}" title="Hauptgebäude dieser Alm – Kleinbauten, Weiden und Einbauten zählen nicht mit">${esc(a.name)} <b>${a.main} / ${a.mainMax}</b></span>`).join('');
    if (h !== almHTML) { almHTML = h; e.innerHTML = h; e.classList.toggle('hidden', !h); }
  }
  function setPlacing(type, why, note) {
    show('#placebar', !!type); show('#buildbar', !type && bbUnlocked.length > 0);
    if (type) $('#place-hint').innerHTML = `<b>${BUILDINGS[type].name}</b> ${why ? `<span class="bad">– ${why}</span>` : note ? `<span class="note">– ${note}</span>` : IS_TOUCH ? (BUILDINGS[type].line ? '– Mit einem Finger eine Linie ziehen, mit zweien die Ansicht verschieben' : '– Tippe auf die Wiese, dann „Bauen“') : '– Klicken zum Bauen, Rechtsklick bricht ab'}`;
    document.querySelectorAll('.bbtn').forEach(b => b.classList.toggle('active', b.dataset.build === type));
  }

  // -------------------------------- Dialog ---------------------------------
  function dialog(lines, onDone) {
    if (!lines || !lines.length) { if (onDone) onDone(); return; }
    dlg = { lines, i: -1, onDone, shown: 0, full: '' }; show('#dialog', true); nextDialog(true);
  }
  function nextDialog(first) {
    if (!dlg) return;
    if (first !== true && dlg.shown < dlg.full.length) { dlg.shown = dlg.full.length; $('#dlg-text').textContent = dlg.full; return; }
    if (first !== true) click();
    dlg.i++;
    if (dlg.i >= dlg.lines.length) { const cb = dlg.onDone; dlg = null; show('#dialog', false); if (cb) cb(); return; }
    const l = dlg.lines[dlg.i];
    $('#dlg-portrait').src = Portraits(l.who); $('#dlg-name').textContent = PORTRAITS[l.who]; dlg.full = l.text; dlg.shown = 0; dlg.tick = 0; $('#dlg-text').textContent = '';
    $('#dlg-next').textContent = dlg.i === dlg.lines.length - 1 ? 'Auf geht’s ▸' : 'Weiter ▸';
    const d = $('#dialog'); d.classList.remove('dlg-in'); void d.offsetWidth; d.classList.add('dlg-in');
  }
  const dialogOpen = () => !!dlg;

  // ------------------------------- Aufgaben --------------------------------
  function setObjectives(step, total, goals) {
    const o = $('#objectives');
    if (!step) { show('#objectives', false); return; }
    const html = `<div class="obj-h"><small>Schritt ${step.chapter} von ${total}</small><h3>${step.title}</h3></div>` +
      goals.map(g => `<div class="goal ${g.done ? 'done' : ''} ${g.locked ? 'locked' : ''} ${g.info ? 'info' : ''}"><i>${g.done ? '✔' : g.info ? '⏳' : ''}</i><span>${g.text}${g.prog ? ` <b>${g.prog}</b>` : ''}</span></div>`).join('');
    if (o.dataset.h !== html) { o.dataset.h = html; o.innerHTML = html; }
    show('#objectives', true);
  }
  function highlight(sel) { if (hlSel === sel) return; hlSel = sel; hlTab = false; hlAuto = ''; if (hl) hl.classList.remove('hl'); hl = null; }
  const visible = e => !!(e && e.offsetParent && e.getBoundingClientRect().width) && !Seiten.zu(e);
  // Zielt die Hervorhebung auf ein Gebäude der Bauleiste, das in einer nicht geöffneten Kategorie liegt, geht die Kategorie einmal
  // von selbst auf; wechselt der Spieler danach woandershin, zeigt der Pfeil auf den Reiter.
  function resolveHighlight() {
    const all = [...document.querySelectorAll(hlSel)]; let e = all.find(visible) || all[0]; hlTab = false;
    if (visible(e)) return e;
    // Das Ziel steht auf einer anderen Seite (Reiter, Blättern, eingeklappter Abschnitt): einmal von selbst dorthin blättern,
    // danach zeigt der Pfeil auf den Reiter bzw. die Blätterknöpfe.
    if (e && e.closest('#ui') && Seiten.griff(e)) {
      if (hlAuto !== hlSel) { hlAuto = hlSel; if (Seiten.zeige(e) && visible(e)) return e; }
      const g = Seiten.griff(e); if (visible(g)) { hlTab = true; return g; }
    }
    const m = /^\[data-build="([\w-]+)"\]$/.exec(hlSel), t = m && m[1];
    if (!t || !bbUnlocked.includes(t) || !buildCats()) return null;
    const cat = Oberflaeche.catOf(t);
    if (hlAuto !== hlSel) { hlAuto = hlSel; bbCat = cat; bbOpen = true; renderBuild(); e = document.querySelector(hlSel); if (visible(e)) return e; }
    e = document.querySelector(`.bb-tab[data-cat="${cat}"]`); hlTab = true;
    return visible(e) ? e : null;
  }
  function updateHighlight() {
    const a = $('#arrow');
    if (hl && (!hl.isConnected || !visible(hl) || (hlTab && [...document.querySelectorAll(hlSel)].some(visible)))) { hl.classList.remove('hl'); hl = null; }
    if (hlSel && !hl) { const e = resolveHighlight(); if (e) { hl = e; e.classList.add('hl'); } }
    if (!hl || !hlSel || dlg || modalKind) { a.classList.add('hidden'); return; }
    const r = hl.getBoundingClientRect(); if (!r.width) { a.classList.add('hidden'); return; }
    const above = r.top > innerHeight * 0.4;
    a.classList.remove('hidden'); a.classList.toggle('up', !above);
    a.style.left = (r.left + r.width / 2 - 20) + 'px'; a.style.top = (above ? r.top - 58 : r.bottom + 10) + 'px';
  }

  // ------------------------------ Infofenster ------------------------------
  const STATE_COW = { graze: 'Grast auf der Weide', path: 'Ist unterwegs', inStall: 'Steht im Stall', wait: 'Wird gemolken', panic: 'In Panik!' };
  function rationCtl(S) { return `<div class="row"><span>Rationen</span><div class="seg">${BALANCE.rationNames.map((n, i) => `<button class="${S.ration === i ? 'on' : ''}" data-act="ration${i}">${n}</button>`).join('')}</div></div>`; }
  function needsBlock(S, a) {
    const n = S.needs, m = a ? a.mood : 0;
    return `<div class="needs">${[['Nahrung', n.food], ['Unterkunft', a && !a.home ? 20 : n.housing], ['Glaube', n.faith], ['Feiern', n.fest]].map(([k, v]) => `<div class="row"><span>${k}</span>${bar(v + m, v < 45 ? 'low' : '')}</div>`).join('')}</div>
      <div class="row big"><span>${ic('sat')} Zufriedenheit</span><b>${clamp(S.sat + m, 0, 100).toFixed(0)} %</b></div>
      <div class="row"><span>Arbeitsleistung</span><b>${(S.workSpeed * 100).toFixed(0)} %</b></div>`;
  }
  function infoFor(sel) {
    const S = Sim.S;
    if (sel.kind === 'agent') {
      const a = sel.ref; if (!S.agents.includes(a)) return null;
      const job = a.job && Sim.getB(a.job), role = a.base !== 'vroni' && job ? Leute.beruf(job.type, a) : Leute.stand(a);
      const idle = !job && !a.duty && !a.arriving && a.base !== 'vroni';
      return `<h3>${esc(a.name)}</h3><div class="sub">${role}${job ? ' · ' + BUILDINGS[job.type].name : idle ? ' · <span class="idle">ohne Arbeit</span>' : ''}</div>${idle ? '<div class="hint idle-hint">Hat gerade keine Stelle – ein Betrieb mit freiem Arbeitsplatz bringt wieder Arbeit.</div>' : ''}<div class="status">${esc(a.status)}</div>${EXT.agent.map(f => f(a, S) || '').join('')}${needsBlock(S, a)}${rationCtl(S)}<div class="hint">Satte, gut untergebrachte Leute arbeiten schneller.</div>`;
    }
    if (sel.kind === 'cow') {
      const c = sel.ref; if (!S.cows.includes(c)) return null;
      return `<h3>${esc(c.name)}</h3><div class="sub">Milchkuh${c.stall ? '' : ' · herrenlos'}</div><div class="status${c.stall ? '' : ' bad'}">${c.stall ? STATE_COW[c.state] || '' : 'Hat keinen Stall – ein Kuhstall mit freiem Platz nimmt sie auf.'}</div><div class="row"><span>${ic('milch')} Milch</span>${bar(c.milk / BALANCE.milkMax * 100)}</div>${EXT.cow.map(f => f(c, S) || '').join('')}<button class="btn gold wide" data-act="milk" ${Sim.milkBlock(c.id) ? 'disabled' : ''} title="${Sim.milkBlock(c.id)}">${ic('milch')} Selber melken</button><div class="hint">${Sim.milkBlock(c.id) || 'Eine Kanne ist bereit.'} Kühe geben nur auf der Weide Milch. Bei Gewitter gehören sie in den Stall.</div>${(() => { const st = S.buildings.filter(q => q.type === 'stall' && q.prog >= 1 && q.id !== c.stall).map(q => ({ q, why: Sim.moveCowBlock(c.id, q.id), d: Math.round(Math.hypot(q.x - c.x, q.z - c.z)) })).sort((p, q) => p.d - q.d); return st.length ? `<div class="row"><span>Umstellen in</span></div>` + Seiten.liste('umstall', st.map(o => `<button class="btn wide" data-act="umstall:${o.q.id}" ${o.why ? 'disabled' : ''} title="${o.why}">Kuhstall, ${o.d} m entfernt (${S.cows.filter(x => x.stall === o.q.id).length} Kühe)</button>`), 3) : ''; })()}`;
    }
    if (sel.kind === 'bush') { const b = S.bushes[sel.ref]; return `<h3>Holunderstrauch</h3><div class="sub">Wild gewachsen am Bach</div><div class="row"><span>${ic('holunder')} Reife Dolden</span>${bar(b.n / BALANCE.bushMax * 100)}</div><div class="hint">Eine Sudhütte in der Nähe erntet die Dolden und kocht Sirup daraus.</div>`; }
    if (sel.kind === 'trader') return `<h3>Händler Xaver</h3><div class="sub">Fahrender Händler aus dem Tal</div><div class="status">${sel.ref.state === 'waiting' ? 'Wartet am Almhaus auf Kundschaft' : sel.ref.state === 'coming' ? 'Steigt den Saumpfad herauf' : 'Zieht zurück ins Tal'}</div>${sel.ref.state === 'waiting' ? `<button class="btn gold wide" data-act="trade">${ic('taler')} Handeln</button>` : ''}`;
    if (EXT.sel[sel.kind]) return EXT.sel[sel.kind](sel, S);
    const b = sel.ref; if (!S.buildings.includes(b)) return null;
    const d = BUILDINGS[b.type], host = b.host && Sim.getB(b.host); let h = `<h3>${Sim.prop(b, 'name')}</h3>${host ? `<div class="sub">Eingebaut: <a data-act="goto:${host.id}">${Sim.prop(host, 'name')}</a></div>` : ''}<div class="desc">${Sim.prop(b, 'desc') || d.desc}</div>`;   // eine Ausbaustufe darf ihre eigene Beschreibung mitbringen
    for (const f of EXT.bau) h += f(b, S) || '';   // Zusatz unter der Beschreibung – in jedem Zustand, auch auf der Baustelle (z. B. „Wartet auf Material“)
    if (b.prog < 1 && b.rod && b.rod.left.length) return h + `<div class="row"><span>Bauplatz wird gerodet …</span><b>${b.rod.n - b.rod.left.length} von ${b.rod.n} Bäumen</b></div>${bar((b.rod.n - b.rod.left.length) / b.rod.n * 100)}<div class="hint">Der Bau beginnt, sobald die Bäume gefällt sind. Holzknechte in der Nähe roden zuerst hier – sonst greifen die Bauleute selbst zur Axt (langsam, ohne Bretter).</div>`;
    if (b.prog < 1) return h + `<div class="row"><span>Im Bau …</span>${bar(b.prog * 100)}</div>`;
    if (Sim.hpOf(b) < 1) {
      const rc = Sim.repairCost(b), can = Object.keys(rc).every(k => S.res[k] >= rc[k]);
      h += `<div class="row"><span>Zustand</span>${bar(Sim.hpOf(b) * 100, Sim.hpOf(b) < 0.5 ? 'low' : '')}</div>${Sim.usable(b) ? '' : '<div class="status bad">Schwer beschädigt – der Betrieb steht still.</div>'}
        <button class="btn gold wide" data-act="repair" ${can ? '' : 'disabled'}>Reparieren (${Object.keys(rc).map(k => `${ic(k)} ${rc[k]}`).join(' ')})</button>`;
    }
    const pg = Seiten.seite, paged = infoPaged === b;
    if (d.worker) {
      const crew = Sim.crewOf(b), want = Sim.staffOf(b), max = Sim.maxStaff(b); let h0 = h; h = '';
      h += crew.map(w => `<div class="row"><span>${Leute.beruf(b.type, w)}</span><b>${esc(w.name)}</b></div><div class="status">${esc(w.status)}</div>`).join('');
      if (max > 1 || want === 0) h += `<div class="row"><span>${ic('pop')} Personal</span><div class="seg"><button data-act="staff-" ${want > 0 ? '' : 'disabled'}>−</button><button class="on" disabled>${crew.length} / ${max}</button><button data-act="staff+" ${want < max ? '' : 'disabled'}>+</button></div></div>`;   // besetzt / höchstens möglich
      if (max > 1 && crew.length < want) h += `<div class="row sm"><span>Zugeteilt</span><b>${want}</b></div>`;
      if (want === 0) h += `<div class="status">Der Betrieb ruht – niemand ist zugeteilt.</div>`;
      else if (crew.length < want) h += `<div class="status bad">${crew.length ? 'Es fehlen Leute' : 'Kein Arbeiter frei'} – baue oder erweitere eine Wohnhütte, dann zieht jemand zu.</div>`;
      h = h0 + pg('leute', h);
    }
    if (Sim.prop(b, 'housing')) { const res = S.agents.filter(a => a.home === b.id); h += `<div class="row"><span>${ic('pop')} Bewohner</span><b>${res.length} / ${Sim.prop(b, 'housing')}</b></div><div class="list">${res.map(a => a.name).join(', ') || '– noch niemand –'}</div>`;
      const noise = Sim.prop(b, 'annexNoise'), c0 = Sim.prop(b, 'comfort'), c1 = Sim.comfortOf(b);   // Betriebe im Wohnhaus stören ein wenig
      if (noise || b.host) h += `<div class="row"><span>Wohnlichkeit</span><b class="${c1 < c0 ? 'bad' : ''}">${c1}${c1 < c0 ? ` <small>(${c0} ohne Einbauten)</small>` : ''}</b></div>`; }
    if (b.type === 'almhaus') h += `<div class="row big"><span>${ic('sat')} Zufriedenheit</span><b>${S.sat.toFixed(0)} %</b></div>` + rationCtl(S) + `<div class="hint">Vorräte: ${ic('proviant')} ${Math.floor(S.res.proviant)} – reichen die nicht, essen deine Leute, was die Alm selbst hergibt: erst Milch und Jungkäse, zuletzt Bergkäse und Sirup.</div>`;
    if (b.type === 'almhaus' && SEASONS[S.season].heat) h += `<div class="row"><span>${ic('bretter')} Brennholz</span><b class="${S.warm < 1 ? 'bad' : ''}">${S.warm < 1 ? 'reicht nicht – die Leute frieren' : 'die Stuben sind warm'}</b></div>`;
    if (b.type === 'almhaus' && S.mode === 'endless') { const m = Sim.marketIn(); h += `<div class="row"><span>Nächster Markttag</span><b>${S.trader ? 'heute' : m < 0 ? 'erst nach dem Winter' : m === 0 ? 'heute' : m === 1 ? 'morgen' : 'in ' + m + ' Tagen'}</b></div>`; }
    if (b.type === 'kapelle') h += `<div class="row"><span>Glaube</span>${bar(S.needs.faith)}</div>`;
    if (b.type === 'stall') {
      const cows = S.cows.filter(c => c.stall === b.id), block = Sim.cowBlock(b.id);
      h += `<div class="row"><span>Kühe</span><b>${cows.length} / ${Sim.prop(b, 'cows')}</b></div>` + cows.map(c => `<div class="row sm"><span>${esc(c.name)}</span>${bar(c.milk / BALANCE.milkMax * 100)}</div>`).join('');
      h += `<div class="row"><span>${ic('milch')} Milch im Stall</span><b>${Math.floor(b.milk || 0)}</b></div>`;
      // Weide dieses Stalls: automatisch die nächste freie, auf Wunsch eine bestimmte
      const weiden = Sim.builtOf('weide').map(w => ({ w, d: Math.hypot(w.x - b.x, w.z - b.z) })).sort((p, q) => p.d - q.d), mine = Sim.pastureOfStall(b);
      if (weiden.length) {
        const shared = S.buildings.filter(q => q.type === 'stall' && q !== b && mine && Sim.pastureOfStall(q) === mine).length;
        h += `<div class="row"><span>Weide</span><b>${mine ? Math.round(Math.hypot(mine.x - b.x, mine.z - b.z)) + /*t*/' m entfernt' : '–'}${b.weideFix ? '' : /*t*/' · automatisch'}</b></div>`;
        if (shared) h += `<div class="status">Teilt sich die Weide mit ${shared === 1 ? 'einem anderen Stall' : shared + ' anderen Ställen'} – eine weitere Weide entzerrt die Herden.</div>`;
        if (weiden.length > 1) h += `<div class="row"><span>Weide wählen</span><div class="seg wrap"><button class="${b.weideFix ? '' : 'on'}" data-act="weide:0">Auto</button>${weiden.map((o, i) => `<button class="${b.weideFix && mine === o.w ? 'on' : ''}" data-act="weide:${o.w.id}" title="${Math.round(o.d)} m entfernt">${i + 1}</button>`).join('')}</div></div><div class="hint">Die Weiden sind nach Entfernung nummeriert (1 = nächste).</div>`;
      }
      h += `<button class="btn gold wide" data-act="buycow" ${block ? 'disabled' : ''}>Kuh holen (${ic('taler')} ${BALANCE.cowPrice})</button>`;
      if (block) h += `<div class="status bad">${block}</div>`;
      if (cows.length) h += `<button class="btn wide" data-act="shelter">${b.shelter ? 'Kühe auf die Weide lassen' : 'Glocke läuten: Kühe in den Stall'}</button>`;
    }
    if (b.slots) h += `<div class="row"><span>Jungkäse zurückhalten</span><div class="seg">${[0, 2, 4, 8].map(n => `<button class="${(S.keepKaese || 0) === n ? 'on' : ''}" data-act="keep:${n}">${n}</button>`).join('')}</div></div><div class="hint">So viele Laibe bleiben für Küche, Gasthaus und Handel im Vorrat, der Rest reift im Keller.</div>`;
    if (b.slots) h += `<div class="row"><span>Reifende Laibe</span><b>${b.slots.length} / ${Sim.prop(b, 'slots')}</b></div><div class="slots">${Array.from({ length: Sim.prop(b, 'slots') }, (_, i) => b.slots[i] === undefined ? '<div class="slot"></div>' : `<div class="slot full" style="--p:${(b.slots[i] * 100).toFixed(0)}%"><span>${(b.slots[i] * 100).toFixed(0)}%</span></div>`).join('')}</div><div class="hint">Jungkäse wandert von selbst in den Keller. Gereifter ${ic('bergkaese')} Bergkäse bringt beim Händler das Dreifache.</div>`;
    if (EXT.info[b.type]) h += EXT.info[b.type](b, S) || '';
    // Ausbau statt Neubau: höhere Stufe (mehr Betten) und Einbauten (Betrieb im Haus)
    const costHTML = c => Object.keys(c).map(k => `${ic(k)} ${c[k]}`).join(' ');
    const nl = Sim.nextLevel(b);
    const slots = Sim.prop(b, 'annexSlots');
    if (b.up) h += `<div class="row"><span>Wird ausgebaut …</span>${bar(100 - b.up / (nl && nl.time || 10) * 100)}</div>`;
    else if (nl) h += pg('ausbau', `<button class="btn gold wide" data-act="upgrade" ${Object.keys(nl.cost).every(k => S.res[k] >= nl.cost[k]) ? '' : 'disabled'}>Ausbauen: ${nl.name} (${costHTML(nl.cost)})</button><ul class="perks">${Sim.ausbau.perks(b.type, b.lvl || 0).map(t => `<li>${t}</li>`).join('')}</ul><div class="hint">Umbauzeit ${nl.time || 10} s – der Betrieb läuft weiter, und die Alm braucht dafür keinen Bauplatz.</div>`);
    if (slots && !b.host) {
      const h0 = h; h = '';
      // Einbauten: bei vielen Möglichkeiten klappt die Auswahl auf; jeder Eintrag nennt vorab, was der Betrieb als Einbau kann und kostet
      const ax = Sim.annexesOf(b), opts = Sim.annexOptions(b), free = slots - ax.length, open = opts.length <= 3 || annexOpen || paged || (hlSel || '').includes('annex:');   // auf der eigenen Seite „Einbauten“ steht die Auswahl immer offen
      if (ax.length || opts.length) h += `<div class="row"><span>Einbauten</span><b>${ax.length} / ${slots}</b></div>` + ax.map(q => `<button class="btn wide" data-act="goto:${q.id}">${BUILDINGS[q.type].name}${q.prog < 1 ? ' (im Bau)' : ''}</button>`).join('');
      if (opts.length > 3 && !paged) h += `<button class="btn wide" data-act="annexlist">${open ? '▾' : '▸'} Einbauen … <small>(${free > 0 ? opts.filter(o => o.ok).length + ' von ' + opts.length + ' möglich' : 'kein Platz frei'})</small></button>`;
      if (open && opts.length) h += Seiten.liste('einbau', opts.slice().sort((p, q) => (q.ok ? 1 : 0) - (p.ok ? 1 : 0)).map(o => `<div><button class="btn wide" data-act="annex:${o.type}" ${o.ok ? '' : 'disabled'} title="${o.why}">${opts.length > 3 ? '' : 'Einbauen: '}${BUILDINGS[o.type].name} (${costHTML(o.cost)})</button><div class="anote${o.ok ? '' : ' bad'}">${o.ok ? Sim.ausbau.annexNotes(o.type, b).join(' · ') : o.why}</div></div>`), [3, 3, 2, 2], 'annexlist');
      const an = Sim.prop(b, 'annexNoise'); if (an && opts.length) h += `<div class="hint">Ein Betrieb im Wohnhaus spart den Bauplatz, stört aber die Bewohner (Lärm, Rauch): je Einbau bis zu ${an} Punkte weniger Wohnlichkeit.</div>`;
      h = h0 + pg('einbauten', h);
    }
    if (b.host && host) { const n = Sim.ausbau.annexNotes(b.type, host, true); if (n.length) h += `<div class="hint">Als Einbau: ${n.join(' · ')}. Der Einbau teilt das Schicksal des Hauses.</div>`; }
    if (!d.fixed || b.host) { const dem = `<button class="btn danger wide" data-act="demolish">${demolishArm > 0 ? 'Wirklich abreißen?' : 'Abreißen (halbe Kosten zurück)'}</button>`; h += nl && !b.up ? pg('ausbau', dem) : dem; }
    return h;
  }
  function onInfoClick(e) {
    if (e.target.closest('.close')) { click(); select(null); return; }
    const b = e.target.closest('[data-act]'); if (!b || b.disabled || !infoSel) return;
    const act = b.dataset.act, S = Sim.S; click();
    if (EXT.act[act]) EXT.act[act](infoSel, S);
    else if (act === 'milk') { if (Sim.milkCow(infoSel.ref.id)) Sound.play('milk', 0.8); else Sound.play('error'); }
    else if (act === 'staff+' || act === 'staff-') Sim.setStaff(infoSel.ref.id, Sim.staffOf(infoSel.ref) + (act === 'staff+' ? 1 : -1));
    else if (act.startsWith('keep:')) Sim.setKeepKaese(+act.slice(5));
    else if (act.startsWith('weide:')) Sim.setPasture(infoSel.ref.id, +act.slice(6));
    else if (act.startsWith('umstall:')) { if (Sim.moveCow(infoSel.ref.id, +act.slice(8))) Sound.play('moo', 0.5); else Sound.play('error'); }
    else if (act === 'upgrade') { if (Sim.upgrade(infoSel.ref.id)) Sound.play('place'); else Sound.play('error'); }
    else if (act === 'annexlist') annexOpen = !annexOpen;
    else if (act.startsWith('annex:')) { if (Sim.addAnnex(infoSel.ref.id, act.slice(6))) Sound.play('place'); else Sound.play('error'); }
    else if (act.startsWith('goto:')) { const q = Sim.getB(+act.slice(5)); if (q) { select({ kind: 'building', ref: q }); return; } }
    else if (act === 'repair') { if (Sim.repair(infoSel.ref.id)) Sound.play('produce'); else Sound.play('error'); }
    else if (act.startsWith('ration')) Sim.setRation(+act.slice(6));
    else if (act === 'buycow') { if (Sim.buyCow(infoSel.ref.id)) { Sound.play('moo', 0.6); toast('Eine Kuh ist unterwegs – sie steigt vom Tal herauf.'); } else Sound.play('error'); }
    else if (act === 'shelter') Sim.setShelter(infoSel.ref.id, !infoSel.ref.shelter);
    else if (act === 'trade') openTrade();
    else if (act === 'demolish') { if (demolishArm > 0) { Sim.demolish(infoSel.ref.id); select(null); } else demolishArm = 3; }
    infoHTML = ''; refreshInfo();
  }
  function select(sel) {
    if (!sel || !infoSel || sel.ref !== infoSel.ref) { annexOpen = false; infoPaged = null; }
    infoSel = sel; Gfx.setSelection(sel); demolishArm = 0; infoHTML = '';
    if (sel && sel.kind === 'agent') Sim.S.flags.inspectedResident = true;
    if (sel && pop && small()) togglePop('');
    refreshInfo();
  }
  function refreshInfo() {
    const p = $('#info');
    const h = infoSel ? infoFor(infoSel) : null;
    if (!h) { if (infoSel) { infoSel = null; Gfx.setSelection(null); } show('#info', false); $('#hud').classList.remove('sel'); return; }
    show('#info', true); $('#hud').classList.add('sel');
    if (h !== infoHTML) { infoHTML = h; renderInfo(p, h); }
  }
  // Aufbau des Infofensters: Kopf (Titel), darunter der Inhalt. Passt er nicht in die verfügbare Höhe und haben die Beiträge Seiten
  // (UI.seite), wird daraus ein Fenster mit Reitern – der zuletzt gewählte Reiter bleibt je Gebäudetyp erhalten. Kurze Fenster bleiben einseitig.
  // Ändern sich nur Zahlen, Texte oder Balken, werden sie an Ort und Stelle ausgetauscht: Knöpfe und Reiter bleiben dieselben Elemente (kein Flackern,
  // kein verlorener Klick). infoAlt = das zuletzt gezeigte HTML als Baum, jeder Knoten kennt in _l sein Gegenstück im Fenster.
  let infoAlt = null;
  const FEST = /^data-(n|titel|reiter|rt|seiten|je|klapp|offen|seite)$/;   // daraus hat Seiten schon etwas gebaut
  function gleichGebaut(a, b) {
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName || a.childNodes.length !== b.childNodes.length) return false;
    if (a.nodeType === 1) for (const x of new Set([...a.getAttributeNames(), ...b.getAttributeNames()])) if (FEST.test(x) && a.getAttribute(x) !== b.getAttribute(x)) return false;
    for (let i = 0; i < a.childNodes.length; i++) if (!gleichGebaut(a.childNodes[i], b.childNodes[i])) return false;
    return true;
  }
  function merke(a, l) { a._l = l; for (let i = 0; i < a.childNodes.length; i++) merke(a.childNodes[i], l.childNodes[i]); }
  function tausche(a, b) {
    const l = b._l = a._l;
    if (a.nodeType !== 1) { if (a.data !== b.data) l.data = b.data; return; }
    for (const x of new Set([...a.getAttributeNames(), ...b.getAttributeNames()])) {
      const v = b.getAttribute(x); if (a.getAttribute(x) === v) continue;
      if (x === 'class') { for (const c of a.classList) if (!b.classList.contains(c)) l.classList.remove(c); for (const c of b.classList) if (!a.classList.contains(c)) l.classList.add(c); }
      else if (v === null) l.removeAttribute(x); else { l.setAttribute(x, v); if (x === 'value') l.value = v; }
    }
    for (let i = 0; i < a.childNodes.length; i++) tausche(a.childNodes[i], b.childNodes[i]);
  }
  function renderInfo(p, h) {
    const neu = el('div', '', h);
    if (infoAlt && infoAlt.ref === infoSel.ref && infoAlt.kopf.isConnected && gleichGebaut(infoAlt.baum, neu)) {
      tausche(infoAlt.baum, neu); infoAlt.baum = neu;
      const body = p.querySelector('.ibody'); if (!(body && infoPaged !== infoSel.ref && Seiten.format() !== 3 && body.querySelector(':scope > .iseite') && body.scrollHeight > body.clientHeight + 2)) return;
    }
    p.classList.add('still');   // Der Aufbau misst zwischendurch: Ohne das liefe an jedem neuen Knopf der Übergang von „aus“ nach „an“ ab
    try { baueInfo(p, h); void p.offsetHeight; } finally { p.classList.remove('still'); }
  }
  function baueInfo(p, h) {
    const sc = p.querySelector('.rt-page:not(.rt-off)') || p.querySelector('.ibody'), y = sc ? sc.scrollTop : 0;
    const build = html => {
      const tmp = el('div', '', html), head = el('div', 'ihead'), body = el('div', 'ibody');
      const baum = tmp.cloneNode(true); merke(baum, tmp); infoAlt = { ref: infoSel.ref, baum, kopf: head };
      while (tmp.firstElementChild && (tmp.firstElementChild.tagName === 'H3' || tmp.firstElementChild.classList.contains('sub'))) head.appendChild(tmp.firstElementChild);
      while (tmp.firstChild) body.appendChild(tmp.firstChild);
      p.innerHTML = `<button class="close" title="Schließen">✕</button>`; p.appendChild(head); p.appendChild(body);
      Seiten.apply(p);
      return body;
    };
    let body = build(h);
    const ref = infoSel.ref, pages = () => body.querySelector(':scope > .iseite');
    // (Handy quer: Für Reiter ist das Fenster zu niedrig – dort bleibt es bei einem Blatt, das in sich scrollt)
    if (pages() && infoPaged !== ref && Seiten.format() !== 3 && body.scrollHeight > body.clientHeight + 2) {   // zu lang: ab jetzt (bis zur nächsten Auswahl) mit Reitern
      infoPaged = ref; const h2 = infoFor(infoSel); if (h2) { infoHTML = h = h2; body = build(h); }
    }
    if (infoPaged === ref && pages()) {
      const groups = new Map([['betrieb', el('section', 'rt-page')]]);
      for (const n of [...body.childNodes]) {
        if (n.nodeType === 1 && n.classList.contains('sc-more')) { n.remove(); continue; }   // Scroll-Hinweis des einseitigen Blatts
        const id = n.nodeType === 1 && n.classList.contains('iseite') ? n.dataset.seite : 'betrieb';
        if (!groups.has(id)) { const s = el('section', 'rt-page'); if (n.dataset.titel) s.dataset.titel = n.dataset.titel; groups.set(id, s); }
        if (id === 'betrieb') groups.get(id).appendChild(n); else while (n.firstChild) groups.get(id).appendChild(n.firstChild);
      }
      const order = Object.keys(Seiten.TITEL), rank = id => order.includes(id) ? order.indexOf(id) : order.indexOf('ausbau') - 0.5;   // eigene Seiten der Module stehen vor „Ausbau“
      const rt = el('div', 'rt irt'); rt.dataset.reiter = 'info:' + (ref && ref.type || infoSel.kind);
      for (const id of [...groups.keys()].sort((a, b) => rank(a) - rank(b))) { const s = groups.get(id); s.dataset.rt = id; rt.appendChild(s); }
      // Steht unter „Betrieb“ nur Beschreibung und Abreißen (alles andere hat eigene Seiten), schlägt das Fenster beim ersten Mal die inhaltsreichste Seite auf
      if (Seiten.get('r', rt.dataset.reiter) === undefined && ![...groups.get('betrieb').children].some(c => !c.matches('.desc, .btn.danger'))) {
        let best = null, n = 0; for (const [id, s] of groups) { const k = s.querySelectorAll('button, .row').length; if (id !== 'betrieb' && k > n) { n = k; best = id; } }
        if (best) Seiten.setze('r', rt.dataset.reiter, best);
      }
      body.replaceWith(rt); Seiten.apply(p);
      // Passt eine Seite trotz Reitern nicht, wandern ihre Erklärtexte (.hint) in einen Klappabschnitt am Seitenende
      const key = rt.dataset.reiter, cur = (rt.querySelector('.rt-tab.on') || { dataset: {} }).dataset.rt;
      for (const s of rt.querySelectorAll(':scope > .rt-page')) {
        const hints = [...s.children].filter(c => c.classList.contains('hint')); if (!hints.length || !s.childElementCount) continue;
        Seiten.setze('r', key, s.dataset.rt); if (s.scrollHeight <= s.clientHeight + 2) continue;
        const d = el('details', 'klapp', `<summary>Gut zu wissen <small>${hints.length === 1 ? 'ein Hinweis' : hints.length + ' Hinweise'}</small></summary>`); d.dataset.klapp = `hilfe:${key}:${s.dataset.rt}`;
        for (const x of hints) d.appendChild(x); s.appendChild(d);
      }
      // Reicht auch das nicht, schrumpft die Beschreibung auf zwei Zeilen – ein Klick darauf zeigt sie ganz (bleibt je Gebäudetyp gemerkt)
      const dsc = rt.querySelector(':scope > .rt-page > .desc'), ds = dsc && dsc.parentElement;
      if (dsc) { Seiten.setze('r', key, ds.dataset.rt); if (Seiten.get('k', 'desc:' + key) || ds.scrollHeight > ds.clientHeight + 2) { dsc.classList.add('kurz'); dsc.title = 'Klick: ganze Beschreibung'; dsc.classList.toggle('auf', !!Seiten.get('k', 'desc:' + key)); dsc.onclick = () => { Seiten.setze('k', 'desc:' + key, !dsc.classList.contains('auf')); dsc.classList.toggle('auf'); Seiten.apply(p); }; } }
      if (cur) Seiten.setze('r', key, cur);
    }
    const now = p.querySelector('.rt-page:not(.rt-off)') || p.querySelector('.ibody'); if (now) now.scrollTop = y;
    Seiten.apply(p);
  }

  // ------------------------------ Meldungen --------------------------------
  // Jede Meldung landet im Protokoll (die letzten 40, Knopf mit dem Brief in der oberen Leiste); eingeblendet werden höchstens drei
  // zugleich, dieselbe Meldung nicht mehrfach kurz hintereinander.
  function toast(text, kind) {
    const S = Sim.S, dup = text === lastToast && nowT - lastToastT < 4;
    if (dup && log.length) log[0].n++; else { log.unshift({ text, kind: kind || '', day: S ? S.day : 0, clock: S ? S.clock : 0, n: 1 }); if (log.length > 40) log.pop(); }
    lastToast = text; lastToastT = nowT;
    if (pop !== 'log' && kind === 'warn' && !dup) { unread++; updateBadge(); }
    if (dup) return;
    const t = el('div', 'toast wood ' + (kind || '')); t.textContent = text; $('#toasts').appendChild(t);   // Meldungen sind reiner Text (Namen aus dem Spielstand)
    if (kind === 'warn') Sound.play('error');
    setTimeout(() => t.classList.add('out'), 5200); setTimeout(() => t.remove(), 5900);
    while ($('#toasts').children.length > (small() ? 2 : 3)) $('#toasts').firstChild.remove();
  }
  function updateBadge() { const b = $('#btn-log .badge'); b.textContent = unread > 9 ? '9+' : unread; b.classList.toggle('hidden', !unread); }
  const hhmm = c => `${String(Math.floor(c)).padStart(2, '0')}:${String(Math.floor((c % 1) * 6) * 10).padStart(2, '0')}`;
  function logHTML() {
    return `<button class="close" title="Schließen">✕</button><h3>Meldungen</h3>` + (log.length ? Seiten.liste('meldungen', log.map(m => `<div class="lrow ${m.kind}"><small>Tag ${m.day} · ${hhmm(m.clock)}${m.n > 1 ? ' · ' + m.n + '×' : ''}</small>${esc(m.text)}</div>`), [6, 5, 6]) : '<div class="hint">Noch ist nichts vorgefallen.</div>');
  }

  // ------------------------------ Vorratsfenster ----------------------------
  // Alle Waren nach Gruppen mit Bestand, Zweck, Herkunft und Haltbarkeit; die Kernwaren stehen zusätzlich oben in der Leiste.
  function vorratHTML(S) {
    const spoil = {}, live = !!(Sim.jahr && Sim.jahr.active());
    if (live) for (const e of Sim.jahr.spoilage()) spoil[e.res] = e;
    const std = h => h >= 24 ? `${Oberflaeche.num(h / 24)} Tagen` : `${Math.max(1, Math.round(h))} Std.`;
    const row = k => {
      const i = Oberflaeche.resInfo(k), v = Math.floor(S.res[k] || 0), sp = spoil[k], f = Oberflaeche.resFacts(k);
      const keep = !RES[k].perish ? '' : sp ? (sp.left <= 0 ? '<span class="bad">verdirbt gerade!</span>' : `verdirbt in ${std(sp.left)}`) : live ? '' : 'verdirbt nur, wenn das Jahr läuft';
      // Zeile: Name, Kennwerte, Bestand; Zweck und Herkunft klappen auf Klick auf (bleibt je Ware gemerkt)
      return `<details class="vrow${v ? '' : ' zero'}" data-klapp="ware:${k}" data-ware="${k}"><summary>${ic(k)}<div class="vn"><b>${RES[k].name}</b><small class="vf">${f.concat(keep || []).join(' · ')}</small></div><b class="vv">${v}</b></summary><div class="vd">${[i.use, i.from ? 'Woher: ' + i.from : ''].filter(Boolean).join(' ') || 'Dazu ist nichts weiter bekannt.'}</div></details>`;
    };
    const heads = S.agents.filter(a => !a.arriving).length || 1, meal = heads * BALANCE.eatPerHead * BALANCE.rations[S.ration];
    const food = FOOD.reduce((n, f) => n + Math.floor(S.res[f[0]] || 0) * f[1], 0), meals = Math.floor(food / meal);
    return `<button class="close" title="Schließen">✕</button><h3>Vorrat</h3>
      <div class="row"><span>Das Essen reicht für</span><b class="${meals < 8 ? 'bad' : ''}">${meals} Mahlzeiten</b></div>
      <div class="hint">${heads} ${heads === 1 ? 'Esser' : 'Esser'}, Rationen „${BALANCE.rationNames[S.ration]}“ – gegessen wird ${Math.round(BALANCE.dayLength / BALANCE.eatInterval)}-mal am Tag, das Billigste zuerst.</div>` +
      Seiten.reiter('vorrat', Oberflaeche.resGroups().map(g => { const l = g.list.filter(k => !RES[k].when || RES[k].when(S));   // RES.x.when(S): Ware erscheint erst, wenn es sie gibt (z. B. Molke)
        return { id: g.group.id, titel: g.group.short || g.group.name, n: l.filter(k => Math.floor(S.res[k] || 0) > 0).length, html: l.length ? Seiten.liste('vorrat:' + g.group.id, l.map(row), [5, 4, 6]) : '' }; }));
  }
  function togglePop(which) {
    pop = pop === which ? '' : which; popHTML = '';
    show('#vorrat', pop === 'vorrat'); show('#logpanel', pop === 'log');
    $('#btn-vorrat').classList.toggle('on', pop === 'vorrat'); $('#btn-log').classList.toggle('on', pop === 'log');
    if (pop === 'log') { unread = 0; updateBadge(); }
    if (pop && small() && infoSel) select(null);
    updatePop();
  }
  function updatePop() {
    if (!pop || !Sim.S) return;
    const h = pop === 'vorrat' ? vorratHTML(Sim.S) : logHTML();
    if (h !== popHTML) { popHTML = h; const e = $(pop === 'vorrat' ? '#vorrat' : '#logpanel'), y = e.scrollTop; e.innerHTML = h; Seiten.apply(e); e.scrollTop = y; }
  }
  // Andockbereiche: Leisten der Module (per Id aus DOCK oder über UI.dock) wandern in die linke Spalte und stapeln sich dort, statt sich
  // mit festen Abständen zu überlagern. Dazu die Maße für das Raster: --top (unter der oberen Leiste), --bar (Bau-/Platzierleiste), --bot.
  function dock(e, where) { const d = $('#' + (where || 'dock-left')); if (e && d && e.parentNode !== d) d.appendChild(e); }
  function updateLayout() {
    for (const id in DOCK) { const e = document.getElementById(id); if (e) dock(e, DOCK[id]); }
    const tb = $('#topbar'), info = $('#info'); let bar = 8, bot;
    for (const id of ['buildbar', 'placebar']) { const e = $('#' + id); if (e.offsetParent) bar = Math.max(bar, innerHeight - e.getBoundingClientRect().top + 8); }
    bot = bar;
    if (info.offsetParent) { const r = info.getBoundingClientRect(); if (r.left < 24 && r.bottom > innerHeight - 24) bot = Math.max(bot, innerHeight - r.top + 8); }   // Infofenster als Bodenblatt (Hochformat)
    // Schmal: Der Handelsknopf steht mittig über der Leiste – die linke Spalte endet dann darüber
    const tr = $('#trade-btn'), dockB = innerWidth <= 600 && tr.offsetParent ? bot + tr.offsetHeight + 12 : bot;
    const key = `${tb.offsetHeight}|${Math.round(bar)}|${Math.round(bot)}|${Math.round(dockB)}`;
    if (key !== layT) { layT = key; const st = document.documentElement.style; st.setProperty('--top', (tb.offsetHeight || 50) + 16 + 'px'); st.setProperty('--bar', Math.round(bar) + 'px'); st.setProperty('--bot', Math.round(bot) + 'px'); st.setProperty('--dock', Math.round(dockB) + 'px'); }
  }
  function floater(html, x, z) { const e = el('div', 'floater', html); $('#floaters').appendChild(e); floaters.push({ e, x, z, t: 0 }); }

  // -------------------------------- Modal ----------------------------------
  function openModal(kind, html) { modalKind = kind; const box = $('#modal-box'); box.innerHTML = html; box.className = 'wood panel m-' + kind; box.scrollTop = 0; show('#modal', true); Seiten.apply(box); Bus.emit('ui:modal', true); }
  function closeModal() { if (!modalKind) return; modalKind = null; show('#modal', false); Bus.emit('ui:modal', false); }
  function tradeHTML() {
    const S = Sim.S, t = S.trader; if (!t || t.state !== 'waiting') return null;
    const tg = (S.mode === 'tutorial' && MISSIONS[S.mission] && MISSIONS[S.mission].tradeGoals) || {};   // Zielmarken der laufenden Mission
    const goal = k => tg[k] ? `<small>verkauft ${Math.min(Sim.stat('sold.' + k), tg[k])} / ${tg[k]}</small>` : '';
    const row = (k, extra) => `<div class="trow">${ic(k, 'lg')}<div class="tn"><b>${RES[k].name}</b>${extra || ''}<small class="t-stock">Vorrat ${Math.floor(S.res[k])}</small></div><div class="ts">Vorrat <b>${Math.floor(S.res[k])}</b></div><div class="tp${Sim.priceNow(k) < Sim.X.preis(k) - 0.05 ? ' low' : ''}" title="${Sim.priceNow(k) < Sim.X.preis(k) - 0.05 ? 'Der Markt ist gesättigt – für weitere Stücke zahlt der Händler weniger. Er erholt sich über die nächsten Tage.' : ''}">${ic('taler')} ${Sim.priceNow(k) < Sim.X.preis(k) - 0.05 ? Sim.priceNow(k).toFixed(1).replace('.', ',') + ' ↓' : (Math.round(Sim.X.preis(k) * 10) / 10).toString().replace('.', ',')}</div>
      <div class="tb">${[1, 5, 999].map(n => `<button class="btn" data-sell="${k}:${n}" ${S.res[k] >= 1 ? '' : 'disabled'}>${n === 999 ? 'Alle' : n}</button>`).join('')}</div></div>`;
    // Verkaufsliste: Zielwaren der Mission, Bergkäse und Sirup vorn, dann was auf Lager ist, zuletzt der Rest – die Reihenfolge steht beim Öffnen fest, damit beim Verkaufen nichts springt
    const all = ['bergkaese', 'sirup'].concat(RES_ORDER.filter(k => t.prices[k] > 0 && k !== 'bergkaese' && k !== 'sirup')), rank = k => tg[k] ? 0 : k === 'bergkaese' || k === 'sirup' ? 1 : S.res[k] >= 1 ? 2 : 3;
    if (!tradeOrder) tradeOrder = all.map((k, i) => [rank(k), i, k]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
    const sell = tradeOrder.concat(all.filter(k => !tradeOrder.includes(k))).filter(k => all.includes(k) && (!RES[k].when || RES[k].when(S))), buy = RES_ORDER.filter(k => BALANCE.buy[k] > 0 && (!RES[k].when || RES[k].when(S)));
    const brow = k => `<div class="trow">${ic(k, 'lg')}<div class="tn"><b>${RES[k].name}</b><small class="t-stock">Vorrat ${Math.floor(S.res[k])}</small></div><div class="ts">Vorrat <b>${Math.floor(S.res[k])}</b></div><div class="tp">${ic('taler')} ${Sim.buyPrice(k)}</div>
      <div class="tb">${[1, 5, 20].map(n => `<button class="btn" data-buy="${k}:${n}" ${S.res.taler >= Sim.buyPrice(k) ? '' : 'disabled'}>${n}</button>`).join('')}</div></div>`;
    return `<button class="close">✕</button><div class="t-head"><img src="${Portraits('xaver')}"><div><h2>Händler Xaver</h2><p>„Griaß di! Was host heit Guats für mi?“</p></div><div class="t-gold">${ic('taler', 'lg')}<b>${Math.floor(S.res.taler)}</b></div></div>
      ${Seiten.reiter('handel', [{ id: 'verkauf', titel: 'Verkaufen', n: sell.filter(k => S.res[k] >= 1).length, html: Seiten.liste('handel:verkauf', sell.map(k => row(k, goal(k))), [8, 7, 5, 3]) },
        { id: 'kauf', titel: 'Kaufen', n: buy.length, html: Seiten.liste('handel:kauf', buy.map(brow), [8, 7, 5, 3]) }])}`;
  }
  function openTrade() {
    tradeOrder = null; const h = tradeHTML(); if (!h) { toast('Der Händler ist noch nicht da.'); return; }
    Seiten.setze('r', 'handel', 'verkauf'); Seiten.setze('p', 'handel:verkauf', 0); Seiten.setze('p', 'handel:kauf', 0);
    openModal('trade', h); Sound.play('open');
    $('#modal-box').onclick = e => {
      if (e.target.closest('.close')) { click(); closeModal(); return; }
      const s = e.target.closest('[data-sell]'), b = e.target.closest('[data-buy]');
      if (s && !s.disabled) { const [k, n] = s.dataset.sell.split(':'); Sim.sell(k, +n); } else if (b && !b.disabled) { const [k, n] = b.dataset.buy.split(':'); Sim.buy(k, +n); } else return;
      const nh = tradeHTML(); if (nh) { $('#modal-box').innerHTML = nh; Seiten.apply($('#modal-box')); } else closeModal();
    };
  }
  function openSettings(set, onChange, back) {
    const html = () => `<button class="close">✕</button><h2>Einstellungen</h2>
      <div class="row"><span>Sprache</span><select data-lang>${[['auto', 'Automatisch']].concat(Object.entries(I18n.LANGS)).map(([k, n]) => `<option value="${k}" ${I18n.choice === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="row"><span>Grafikstufe</span><div class="seg">${Object.keys(QUALITY).map(q => `<button class="${set.quality === q ? 'on' : ''}" data-q="${q}">${QUALITY[q].name}</button>`).join('')}</div></div>
      ${[['master', 'Gesamtlautstärke'], ['music', 'Musik'], ['sfx', 'Geräusche & Atmosphäre']].map(([k, n]) => `<div class="row"><span>${n}</span><input type="range" min="0" max="100" value="${Math.round(set[k] * 100)}" data-v="${k}"></div>`).join('')}
      <div class="hint">Niedrig: ohne Nachbearbeitung, wenig Gras · Ultra: volle Auflösung, Umgebungsverdeckung, Tiefenunschärfe, dichtes Gras.</div>
      <button class="btn gold wide" data-x="1">Fertig</button>
      ${EXT.settings.map(o => `<div class="row sm"><span>${o.label}</span><div class="seg"><button class="${set[o.key] ? '' : 'on'}" data-t="${o.key}:0">Aus</button><button class="${set[o.key] ? 'on' : ''}" data-t="${o.key}:1">An</button></div></div>${o.hint ? `<div class="hint">${o.hint}</div>` : ''}`).join('')}`;
    openModal('settings', html());
    const box = $('#modal-box');
    box.onclick = e => { const q = e.target.closest('[data-q]'), t = e.target.closest('[data-t]'); if (t) { click(); const [k, v] = t.dataset.t.split(':'); set[k] = v === '1'; onChange(k); box.innerHTML = html(); } else if (q) { click(); set.quality = q.dataset.q; onChange('quality'); box.innerHTML = html(); } else if (e.target.closest('.close,[data-x]')) { click(); closeModal(); if (back) back(); } };
    box.onchange = e => { if (e.target.dataset.lang !== undefined) { Bus.emit('ui:lang', e.target.value); } };
    box.oninput = e => { const k = e.target.dataset.v; if (k) { set[k] = e.target.value / 100; onChange(k); } };
  }
  function openPause(endless) {
    openModal('pause', `<h2>Pause</h2><button class="btn gold wide" data-p="resume">Weiterspielen</button><button class="btn wide" data-p="save">Spiel speichern</button><div class="pair"><button class="btn" data-p="export" title="Offline-Kopie: Spielstand und Fortschritt als Datei herunterladen">Als Datei sichern</button><button class="btn" data-p="import" title="Einen als Datei gesicherten Spielstand laden">Aus Datei laden</button></div><button class="btn wide" data-p="almanach">Almanach</button><button class="btn wide" data-p="settings">Einstellungen</button><button class="btn wide" data-p="fullscreen" data-fs>Vollbild an / aus</button><button class="btn wide" data-p="feedback">Fehler melden · Rückmeldung</button><button class="btn wide" data-p="menu">Speichern & zum Hauptmenü</button><div class="hint">Das Spiel speichert automatisch im Browser.</div>`);
    $('#modal-box').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { click(); const p = b.dataset.p; if (p !== 'save' && p !== 'fullscreen') closeModal(); if (p === 'almanach') Almanach.open(null, () => openPause(endless)); else if (p === 'feedback') Feedback.open(null, () => openPause(endless)); else Bus.emit('ui:pausemenu', p); } };
  }
  // stats: [[Symbol, Wert, Beschriftung], …]; next: Titel der nächsten Mission oder null
  // Jede Mission bringt ihre eigene Alm mit (Issue #28): Gibt es eine nächste, sagt der Kasten das vor der Wahl – und wie man die eigene behält
  function victory(v, stats, next) {
    openModal('victory', `<div class="v-orn">✦ ✦ ✦</div><h2>${v.title}</h2><p>${v.text}</p>
      <div class="v-stats">${stats.map(([i, n, t]) => `<div>${ic(i, 'lg')}<b>${n}</b><small>${t}</small></div>`).join('')}</div>
      <p class="v-next">${next ? `Als Nächstes: <b>„${next}“</b>` : v.outlook || 'Die Kampagne <b>„Käse und Holunder“</b> geht bald weiter. Bis dahin gehört die Alm dir.'}</p>
      ${next ? `<div class="v-keep"><p>Die nächste Mission beginnt mit einer vorgegebenen Alm – deine Gebäude und Ausbauten kommen nicht mit.</p><p><b>Willst du deine Alm behalten, wähle „Hier weiterspielen (Endlosspiel)“.</b></p><p class="sm">Startest du später eine Mission, ersetzt sie diesen Spielstand. Mit „als Datei sichern“ im Hauptmenü hebst du ihn vorher auf.</p></div>` : ''}
      <div class="v-btns">${next ? '<button class="btn gold wide" data-v="next">Nächste Mission</button>' : ''}<button class="btn ${next ? '' : 'gold'} wide" data-v="endless">Hier weiterspielen (Endlosspiel)</button><button class="btn wide" data-v="menu">Zum Hauptmenü</button></div>`);
    $('#modal-box').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { click(); closeModal(); Bus.emit('ui:victory', b.dataset.v); } };
  }
  // Einstellungen vor dem Endlosspiel (Jahreszeit zu Beginn)
  function openEndless(hasSave, onStart) {
    const HINT = { fruehling: 'Milder Einstieg: ein ganzes Jahr Zeit bis zum ersten Winter.', sommer: 'Beste Weide und viele Markttage – der Herbst kommt aber bald.', herbst: 'Wenig Zeit: In vier Tagen ist Winter. Vorräte und Brennholz gehen vor.', winter: 'Für Hartgesottene: kein Händler, wenig Milch, die Stuben wollen geheizt sein.' };
    let season = MISSIONS.endlos.season, diff = 'normal';
    let map = 'klein';   // Kartengröße (Terrain.SIZES)
    let schmuggel = false;   // Grenzgebiet (2i_schmuggel.js): nur wenn hier eingeschaltet, gibt es Grenze, Zöllner und Schmuggelware
    let krise = false;   // Option „Unsichere Zeiten“ (2j_krise.js), ab Schwierigkeit „Normal“
    let land = 'alm';    // Landschaftsart (Terrain.LANDS); manche Landschaften gibt es nicht in jeder Größe
    const sizesOf = l => Object.keys(Terrain.SIZES).filter(k => !Terrain.LANDS[l].sizes || Terrain.LANDS[l].sizes.includes(k));
    const DIFFS = (BALANCE.diffOrder || []).filter(k => BALANCE.diff && BALANCE.diff[k]);   // Schwierigkeitsgrade (2c_schwierigkeit.js)
    const html = () => `<button class="close">✕</button><h2>Endlosspiel</h2>
      <div class="row"><span>Beginn im</span><div class="seg">${SEASON_ORDER.map(k => `<button class="${season === k ? 'on' : ''}" data-s="${k}">${SEASONS[k].name}</button>`).join('')}</div></div>
      <div class="hint">${HINT[season]}</div>
      <div class="row"><span>Landschaft</span><div class="seg">${Object.keys(Terrain.LANDS).map(k => `<button class="${land === k ? 'on' : ''}" data-land="${k}">${Terrain.LANDS[k].name}</button>`).join('')}</div></div>
      <div class="hint">${Terrain.LANDS[land].hint}</div>
      <div class="row"><span>Karte</span><div class="seg">${sizesOf(land).map(k => `<button class="${map === k ? 'on' : ''}" data-map="${k}">${Terrain.SIZES[k].name}</button>`).join('')}</div></div>
      <div class="hint">${land === 'alm' ? Terrain.SIZES[map].hint : Terrain.LANDS[land].sizeHint ? Terrain.LANDS[land].sizeHint : map === 'gross' ? 'Weites Hochtal: langer Gletscher, mehr Raum zwischen Hochalm, See und Joch.' : 'Hochalm, Bergsee, Gletscher und Joch auf engem Raum.'}</div>${DIFFS.length ? `<div class="row"><span>Schwierigkeit</span><div class="seg">${DIFFS.map(k => `<button class="${diff === k ? 'on' : ''}" data-d="${k}">${BALANCE.diff[k].name}</button>`).join('')}</div></div><div class="hint">${BALANCE.diff[diff].desc}</div>` : ''}${Sim.schmuggel ? `<div class="row"><span>Grenzgebiet</span><div class="seg"><button class="${schmuggel ? '' : 'on'}" data-g="0">Aus</button><button class="${schmuggel ? 'on' : ''}" data-g="1">Schmuggel</button></div></div>${schmuggel ? '<div class="hint">Die Alm liegt an der Grenze: Schwärzerpfade, Zöllner, Razzien – mit dem Gewinn steigt das Risiko.</div>' : ''}` : ''}${Sim.krise && diff !== 'friedlich' ? `<div class="row"><span>Unsichere Zeiten</span><div class="seg"><button class="${krise ? '' : 'on'}" data-k="0">Aus</button><button class="${krise ? 'on' : ''}" data-k="1">An</button></div></div><div class="hint">${krise ? 'Missernten und harte Winter, Soldaten im Tal, Nachbarn in Not, Bettler und Marodeure – Vorräte, Palisaden und Bündnisse entscheiden.' : 'Jedes Jahr gleicht dem anderen, niemand fordert Abgaben.'}</div>` : ''}${hasSave ? '<div class="hint">Dein gespeicherter Spielstand wird dabei überschrieben.</div>' : ''}
      <button class="btn gold wide" data-x="go">Alm beziehen</button><button class="btn wide" data-x="no">Abbrechen</button>`;
    openModal('confirm', html());
    const box = $('#modal-box');
    box.onclick = e => {
      const s = e.target.closest('[data-s]'), d = e.target.closest('[data-d]'), x = e.target.closest('[data-x],.close');
      const mp = e.target.closest('[data-map]'); if (mp) { click(); map = mp.dataset.map; box.innerHTML = html(); return; }
      const ld = e.target.closest('[data-land]'); if (ld) { click(); land = ld.dataset.land; if (!sizesOf(land).includes(map)) map = sizesOf(land)[0]; box.innerHTML = html(); return; }
      const gz = e.target.closest('[data-g]'); if (gz) { click(); schmuggel = gz.dataset.g === '1'; box.innerHTML = html(); return; }
      const kr = e.target.closest('[data-k]'); if (kr) { click(); krise = kr.dataset.k === '1'; box.innerHTML = html(); return; }
      if (s) { click(); season = s.dataset.s; box.innerHTML = html(); }
      else if (d) { click(); diff = d.dataset.d; box.innerHTML = html(); }
      else if (x) { click(); closeModal(); if (x.dataset && x.dataset.x === 'go') { const o = { season, diff, map: land === 'alm' ? map : { size: map, land }, land }; if (schmuggel) o.schmuggel = true; if (krise && diff !== 'friedlich') o.krise = true; onStart(o); } }
    };
  }
  function defeat(title, text) {
    openModal('defeat', `<h2>${title}</h2><p style="text-align:center;line-height:1.45">${text}</p><button class="btn gold wide" data-d="retry">Mission neu beginnen</button><button class="btn wide" data-d="menu">Zum Hauptmenü</button>`);
    $('#modal-box').onclick = e => { const b = e.target.closest('[data-d]'); if (b) { click(); closeModal(); Bus.emit('ui:defeat', b.dataset.d); } };
  }
  function confirm(title, text, yes, onYes) {
    openModal('confirm', `<h2>${title}</h2><p style="text-align:center;line-height:1.45">${text}</p><button class="btn gold wide" data-c="yes">${yes}</button><button class="btn wide" data-c="no">Abbrechen</button>`);
    $('#modal-box').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { click(); closeModal(); if (b.dataset.c === 'yes') onYes(); } };
  }
  // Hinweis, der bleibt, bis er bestätigt ist (z. B. „Spielstand beiseitegelegt“ im Hauptmenü)
  function notice(title, text, ok, onOk) {
    openModal('confirm', `<h2>${esc(title)}</h2><p style="text-align:center;line-height:1.45">${esc(text)}</p><button class="btn gold wide" data-c="ok">${esc(ok || 'Verstanden')}</button>`);
    $('#modal-box').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { click(); closeModal(); if (onOk) onOk(); } };
  }
  // onSkip: Knopf „Überspringen“ zeigen (Abspann); ohne verschwindet er
  function cinematic(on, onSkip) { document.body.classList.toggle('cine', on); const b = $('#cine-skip'); show('#cine-skip', !!(on && onSkip)); b.onclick = on && onSkip ? () => { click(); onSkip(); } : null; if (!onSkip) b.blur(); }

  // ------------------------------ Aktualisieren ----------------------------
  let lastSpeed = -1, lastWx = '', slow = 0;
  function update(dt, S, speed) {
    if (dlg && dlg.shown < dlg.full.length) {
      dlg.tick += dt * 55; const n = Math.min(dlg.full.length, Math.floor(dlg.tick));
      if (n !== dlg.shown) { if (n % 4 === 0) Sound.play('talk', dlg.lines[dlg.i].who); dlg.shown = n; $('#dlg-text').textContent = dlg.full.slice(0, n); }
    }
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i]; f.t += dt;
      const p = Gfx.toScreen(f.x, Terrain.h(f.x, f.z) + 3.5 + f.t * 2.2, f.z);
      f.e.style.transform = `translate(${p.x.toFixed(0)}px,${p.y.toFixed(0)}px) translate(-50%,-50%)`; f.e.style.opacity = p.ok ? clamp(2.2 - f.t, 0, 1) : 0;
      if (f.t > 2.2) { f.e.remove(); floaters.splice(i, 1); }
    }
    nowT += dt; updateHighlight();
    slow -= dt; if (slow > 0) return; slow = 0.2;
    if (demolishArm > 0) { demolishArm -= 0.2; if (demolishArm <= 0) infoHTML = ''; }
    let hidden = false;
    for (const r of RES_ORDER) {
      const v = Math.floor(S.res[r] || 0); if (lastRes[r] === v) continue;
      const e = chips[r] === undefined ? (chips[r] = root.querySelector(`#resbar [data-res="${r}"]`)) : chips[r];
      if (e) { e.querySelector('b').textContent = v; if (lastRes[r] !== undefined) { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); } e.classList.toggle('zero', v === 0 && r !== 'taler'); }
      else if (lastRes[r] !== undefined && v > lastRes[r]) hidden = true;
      lastRes[r] = v;
    }
    if (hidden) { const e = $('#btn-vorrat'); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }   // Zuwachs bei einer Ware, die nur im Vorratsfenster steht
    const hs = Sim.housing(); $('#pop b').textContent = `${S.agents.length} / ${hs.cap}`;
    $('#sat b').textContent = S.sat.toFixed(0) + ' %'; $('#sat').classList.toggle('low', S.sat < 50);
    const hh = Math.floor(S.clock), mm = Math.floor((S.clock % 1) * 6) * 10;
    $('#clock-time').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; $('#clock-day').textContent = `Tag ${S.day} · ${SEASONS[S.season].name}`;
    if (lastWx !== S.weather.type) { lastWx = S.weather.type; $('#wx').src = Icons(lastWx); $('#wx').title = WEATHER[lastWx].name; }
    if (lastSpeed !== speed) { lastSpeed = speed; document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('on', +b.dataset.speed === speed)); $('#speed-cycle').textContent = '▶'.repeat(speed || 1); }
    updateAlmCount(); updatePop(); updateLayout();
    document.querySelectorAll('.bbtn[data-build]').forEach(b => b.classList.toggle('poor', !Sim.canAfford(b.dataset.build)));
    show('#trade-btn', !!(S.trader && S.trader.state === 'waiting') && !dlg && S.mode !== 'menu');
    if (infoSel) refreshInfo();
  }
  function reset() { lastRes = {}; log = []; unread = 0; updateBadge(); lastToast = ''; hlAuto = ''; bbOpen = false; if (pop) togglePop(''); select(null); highlight(null); floaters.forEach(f => f.e.remove()); floaters = []; $('#toasts').innerHTML = ''; dlg = null; show('#dialog', false); setObjectives(null); closeModal(); }
  return { init, update, reset, showMenu, hideMenu, showHUD, setBuildList, setPlacing, dialog, dialogOpen, nextDialog, setObjectives, highlight, select, toast, floater,
    openTrade, openSettings, openPause, openEndless, victory, defeat, confirm, notice, cinematic, closeModal, openModal, ext: EXT, ic, bar, thumb, dock, togglePop, seite: Seiten.seite, seiten: Seiten, zeige(sel) { const e = [...document.querySelectorAll(sel)].find(x => !x.offsetParent) || document.querySelector(sel); return !!e && Seiten.zeige(e); }, get log() { return log; }, refresh() { infoHTML = ''; refreshInfo(); }, get modal() { return modalKind; }, get selection() { return infoSel; } };
})();
