// ---------------------------------------------------------------------------
// KERN: Mathe-Helfer, Zufall, Rauschen, Ereignisbus
// ---------------------------------------------------------------------------
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const angLerp = (a, b, t) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * t; };
const pick = (arr, rnd = Math.random) => arr[Math.floor(rnd() * arr.length)];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Perlin-Rauschen 2D mit fBm und Grat-Variante
function makeNoise(seed) {
  const rnd = mulberry32(seed), p = new Uint8Array(512);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const G = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1.4142, 0], [-1.4142, 0], [0, 1.4142], [0, -1.4142]];
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  function n2(x, y) {
    const X = Math.floor(x), Y = Math.floor(y), xf = x - X, yf = y - Y, xi = X & 255, yi = Y & 255;
    const g = (ix, iy, dx, dy) => { const v = G[p[p[ix] + iy] & 7]; return v[0] * dx + v[1] * dy; };
    const u = fade(xf), v = fade(yf);
    return lerp(lerp(g(xi, yi, xf, yf), g(xi + 1, yi, xf - 1, yf), u),
      lerp(g(xi, yi + 1, xf, yf - 1), g(xi + 1, yi + 1, xf - 1, yf - 1), u), v) * 0.7071;
  }
  function fbm(x, y, oct = 4, lac = 2, gain = 0.5) {
    let a = 1, f = 1, s = 0, n = 0;
    for (let i = 0; i < oct; i++) { s += a * n2(x * f, y * f); n += a; a *= gain; f *= lac; }
    return s / n;
  }
  function ridged(x, y, oct = 5) {
    let a = 1, f = 1, s = 0, n = 0, w = 1;
    for (let i = 0; i < oct; i++) {
      let v = 1 - Math.abs(n2(x * f, y * f) * 1.6); v = clamp(v, 0, 1); v *= v;
      s += a * v * w; n += a; w = clamp(v * 1.6, 0, 1); a *= 0.5; f *= 2.05;
    }
    return s / n;
  }
  return { n2, fbm, ridged };
}

// Einfacher Ereignisbus – entkoppelt Spiellogik von Rendering, Audio und Oberfläche
const Bus = (() => {
  const map = {};
  return {
    on(ev, fn) { (map[ev] || (map[ev] = [])).push(fn); },
    emit(ev, a, b, c) { const l = map[ev]; if (l) for (let i = 0; i < l.length; i++) l[i](a, b, c); },
  };
})();

const IS_TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
