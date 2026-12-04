/* Pixel cat: shapes are described geometrically, then rasterised on a 48-unit canvas.
   The cat uses a grid of `grid` pixels a side, accessories a grid twice as fine. */
(() => {
const SIZE = 48;
window.catGrid = 32;
let CAT = 1.5, FINE = 0.75, thinnest = 0;
const ell = (cx, cy, rx, ry, n = 2) => (x, y) => Math.abs((x - cx) / rx) ** n + Math.abs((y - cy) / ry) ** n <= 1;
const poly = (...pts) => (x, y) => pts.reduce((inside, [ax, ay], i) => {
  const [bx, by] = pts[(i + pts.length - 1) % pts.length];
  return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !inside : inside;
}, false);
const line = (width, ...pts) => {
  const w = Math.max(width, thinnest);
  return (x, y) => pts.slice(1).some(([bx, by], i) => {
  const [ax, ay] = pts[i], dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy) <= w / 2;
  });
};
const any = (...s) => (x, y) => s.some((f) => f(x, y));
const and = (...s) => (x, y) => s.every((f) => f(x, y));
const not = (a, b) => (x, y) => a(x, y) && !b(x, y);
const mirror = (f) => (x, y) => f(SIZE - x, y);
const both = (f) => any(f, mirror(f));

function raster(shape, fill, step = CAT, extra = "") {
  let d = "";
  for (let y = 0; y < SIZE; y += step) {
    let start = null;
    for (let x = 0; x <= SIZE; x += step) {
      const on = x < SIZE && shape(x + step / 2, y + step / 2);
      if (on && start === null) start = x;
      if (!on && start !== null) { d += `M${start} ${y}h${x - start}v${step}h${start - x}z`; start = null; }
    }
  }
  return d ? `<path fill="${fill}" d="${d}" ${extra}/>` : "";
}
/* A shape with its own darker rim, so it reads against any coat. */
function solid(shape, fill, rim, step = FINE) {
  const grown = (x, y) => [[0, 0], [step, 0], [-step, 0], [0, step], [0, -step]].some(([i, j]) => shape(x + i, y + j));
  return raster(grown, rim, step) + raster(shape, fill, step);
}

const tones = { vif: [0.72, 0.14], pastel: [0.86, 0.07], gris: [0.68, 0.015], noir: [0.34, 0.015], creme: [0.92, 0.045] };
const irises = { ambre: "oklch(.8 .16 80)", vert: "oklch(.76 .18 140)", bleu: "oklch(.72 .14 240)", cuivre: "oklch(.66 .16 45)", violet: "oklch(.68 .17 300)" };

const ear = poly([6.8, 28], [9.6, 7.5], [11.6, 7.5], [22, 19.5]);
const head = any(ell(24, 30, 17, 13.2, 2.15), both(ear), both(poly([9, 31], [4.5, 38], [14, 38.5])));
const innerEar = poly([10, 22], [11, 12], [17.5, 19.8]);

const markings = {
  solid: null,
  stripes: any(line(2.4, [24, 17], [24, 21]), both(line(2.2, [18, 18], [19, 21])), both(line(2.2, [7, 29], [11, 30])), both(line(2.2, [7, 34], [11, 34.5]))),
  spots: any(ell(20, 19, 3, 2), ell(37, 36, 3, 2.5), ell(10, 33, 2, 2), ell(29, 41, 2.5, 1.5)),
  patch: any(ell(31, 25, 10, 11), mirror(ear)),
};

function eye(cx, mood, c) {
  const cy = 28, big = mood === "surpris" ? 1.12 : 1;
  const lid = mood === "grognon" ? (x, y) => y > cy - 1.4 + (cx < 24 ? 1 : -1) * (x - cx) * 0.55 : () => true;
  const pupil = mood === "surpris" ? ell(cx, cy, 1.6, 2) : ell(cx, cy, 2.2, 4);
  return raster(and(ell(cx, cy, 5 * big, 5.6 * big), lid), c.ink) + raster(and(ell(cx, cy, 3.8 * big, 4.4 * big), lid), irises[c.eyes]) +
    raster(and(pupil, lid), "#14100e") + raster(and(ell(cx - 1.5, cy - 1.8, 1.5, 1.5), lid), "#fff");
}
/* Small features are placed pixel by pixel: rasterised curves turn into blobs.
   Each run is [column from the centre, row, width], in cat pixels. */
function pixels(runs, cx, y, fill) {
  const col = Math.round(cx / CAT), row = Math.round(y / CAT);
  const d = runs.map(([x, r, w]) => `M${(col + x) * CAT} ${(row + r) * CAT}h${w * CAT}v${CAT}h${-w * CAT}z`).join("");
  return `<path fill="${fill}" d="${d}"/>`;
}
const closed = {
  content: [[-1, 0, 2], [-2, 1, 1], [1, 1, 1], [-3, 2, 1], [2, 2, 1]],
  endormi: [[-3, 0, 1], [2, 0, 1], [-2, 1, 1], [1, 1, 1], [-1, 2, 2]],
};
const mouths = {
  smile: [[-1, 0, 2], [-3, 1, 2], [1, 1, 2]],
  grognon: [[-1, 0, 2], [-2, 1, 1], [1, 1, 1], [-3, 2, 1], [2, 2, 1]],
  endormi: [[-1, 1, 2]],
  surpris: [[-1, 0, 2], [-1, 1, 2]],
  content: [[-3, 0, 6], [-2, 1, 4]],
};
function face(mood, c) {
  const shut = (cx, kind) => pixels(closed[kind], cx, 26, c.ink);
  let eyes;
  if (mood === "content" || mood === "endormi") eyes = shut(16, mood) + shut(32, mood);
  else if (mood === "clin") eyes = eye(16, mood, c) + shut(32, "content");
  else eyes = eye(16, mood, c) + eye(32, mood, c);
  const nose = pixels([[-2, 0, 4], [-1, 1, 2]], 24, 32, c.pink);
  const top = (Math.round(32 / CAT) + 2) * CAT;
  const tongue = mood === "content" ? pixels([[-1, 1, 2]], 24, top, c.pink) : "";
  return eyes + nose + pixels(mouths[mood] ?? mouths.smile, 24, top, c.ink) + tongue;
}

function accessories(c) {
  const a = `oklch(.62 .18 ${c.acc})`, hi = `oklch(.78 .13 ${c.acc})`, lo = `oklch(.36 .11 ${c.acc})`;
  const gold = "oklch(.83 .15 88)", goldHi = "oklch(.94 .09 95)", goldLo = "oklch(.5 .11 70)", dark = "#1c1917", darkHi = "#4a4440";
  const heads = {
    chapeau: () => solid(and(ell(24, 17, 11.5, 11), (x, y) => y < 17), a, lo) + raster(and(ell(24, 17, 11.5, 11), (x, y) => y > 12.5 && y < 17), lo, FINE) +
      raster(line(1.6, [16.5, 11], [19, 8.5], [22, 7.5]), hi, FINE) + solid(ell(24, 17.5, 15, 2, 3), a, lo),
    hautdeforme: () => solid(poly([15, 2], [33, 2], [31.5, 17], [16.5, 17]), dark, "#000") + raster(poly([16.2, 11.5], [31.8, 11.5], [31.5, 15], [16.5, 15]), a, FINE) +
      raster(line(1.4, [18.5, 4], [19.3, 10]), darkHi, FINE) + solid(ell(24, 17.5, 14.5, 1.8, 3), dark, "#000"),
    couronne: () => solid(poly([15.4, 18], [14.2, 6], [19.3, 11.5], [24, 3], [28.7, 11.5], [33.8, 6], [32.6, 18]), gold, goldLo) +
      raster(line(1.2, [16, 9.5], [16.8, 15]), goldHi, FINE) + raster(line(1.2, [23.6, 7], [20.5, 12.5]), goldHi, FINE) +
      raster(line(1, [15.8, 15.5], [32.2, 15.5]), goldLo, FINE) + solid(any(ell(14.2, 6, 1.5, 1.5), ell(24, 3, 1.7, 1.7), ell(33.8, 6, 1.5, 1.5)), goldHi, goldLo) +
      solid(ell(24, 13, 2, 2.2), a, lo) + solid(any(ell(18.9, 13.5, 1.2, 1.2), ell(29.1, 13.5, 1.2, 1.2)), hi, lo),
    bandeau: () => { const band = and(head, (x, y) => { const mid = 18.5 + ((x - 24) / 17) ** 2 * 4; return Math.abs(y - mid) < 2; });
      return solid(band, a, lo) + raster(and(band, (x, y) => y < 18 + ((x - 24) / 17) ** 2 * 4), hi, FINE) +
        solid(any(poly([39, 22], [47, 17], [45.5, 23]), poly([39, 23], [46, 28], [41.5, 29])), a, lo) + solid(ell(39.5, 22.5, 2.2, 2.2), hi, lo); },
    fleur: () => { const petals = [0, 1, 2, 3, 4].map((i) => { const t = (i / 5) * 2 * Math.PI - Math.PI / 2; return ell(36 + Math.cos(t) * 4, 13 + Math.sin(t) * 4, 3.1, 3.1); });
      return solid(poly([30, 18], [26, 14.5], [27, 20.5]), "oklch(.7 .16 145)", "oklch(.4 .1 145)") + petals.map((p) => solid(p, a, lo)).join("") +
        raster(any(...[0, 1, 4].map((i) => { const t = (i / 5) * 2 * Math.PI - Math.PI / 2; return ell(36 + Math.cos(t) * 4.8, 13 + Math.sin(t) * 4.8, 1.2, 1.2); })), hi, FINE) +
        solid(ell(36, 13, 2.4, 2.4), gold, goldLo) + raster(ell(35.2, 12.2, 0.8, 0.8), goldHi, FINE); },
  };
  const ring = (cx) => not(ell(cx, 28, 7, 6.6, 2.4), ell(cx, 28, 5.6, 5.2, 2.4));
  const lens = (cx) => poly([cx - 7, 23.5], [cx + 7, 23.5], [cx + 6, 30], [cx + 2.5, 33.5], [cx - 3, 33], [cx - 6.5, 29]);
  const faces = {
    lunettes: () => raster(any(ell(16, 28, 5.6, 5.2, 2.4), ell(32, 28, 5.6, 5.2, 2.4)), "#fff", FINE, 'opacity=".16"') +
      solid(any(ring(16), ring(32), line(1.2, [22.5, 26.5], [24, 25.5], [25.5, 26.5]), both(line(1.2, [9.5, 26.5], [5.5, 25]))), a, lo) +
      raster(both(line(0.8, [12.5, 26], [14.5, 24])), "#fff", FINE, 'opacity=".8"'),
    soleil: () => solid(any(lens(15.5), lens(32.5), line(1.6, [21, 24.5], [27, 24.5]), both(line(1.4, [9, 24.5], [5, 24]))), dark, "#000") +
      raster(any(line(1.4, [11.5, 29], [15, 25.5]), line(0.8, [14.5, 30], [17.5, 27]), line(1.4, [28.5, 29], [32, 25.5]), line(0.8, [31.5, 30], [34.5, 27])), "#fff", FINE, 'opacity=".45"'),
    monocle: () => raster(ell(32, 28, 5.6, 5.2, 2.4), "#fff", FINE, 'opacity=".16"') + solid(ring(32), gold, goldLo) +
      solid(line(0.7, [37.5, 32], [40, 36], [39.5, 41], [37, 45]), gold, goldLo) + raster(line(0.8, [28.5, 26], [30.5, 24]), "#fff", FINE),
  };
  const necks = {
    noeud: () => solid(any(poly([13, 39], [22, 42], [22, 45], [13, 48]), poly([35, 39], [26, 42], [26, 45], [35, 48])), a, lo) +
      raster(any(line(0.9, [14.5, 41], [20, 43]), line(0.9, [33.5, 41], [28, 43])), hi, FINE) + solid(ell(24, 43.5, 3, 3, 3), a, lo),
    collier: () => { const band = and(ell(24, 35.5, 15, 10), (x, y) => y > 36.5 && !ell(24, 33.5, 14.5, 9)(x, y));
      return solid(band, a, lo) + solid(ell(24, 44.5, 3.2, 3.2), gold, goldLo) + raster(any(line(0.9, [21, 44.5], [27, 44.5]), ell(24, 46, 0.8, 0.8)), goldLo, FINE) + raster(ell(22.8, 42.4, 1, 0.8), goldHi, FINE); },
  };
  return { neck: necks[c.neck]?.() ?? "", face: faces[c.face]?.() ?? "", head: heads[c.head]?.() ?? "" };
}

window.cat = (config, size, grid = window.catGrid) => {
  const c = { eyes: "ambre", ...config };
  if (c.tone === "creme") c.hue = 85;
  const [l, k] = tones[c.tone];
  const coat = `oklch(${l} ${k} ${c.hue})`, light = `oklch(${Math.min(l + 0.14, 0.97)} ${k * 0.55} ${c.hue})`;
  const mark = c.tone === "noir" ? `oklch(.52 .04 ${c.hue})` : `oklch(${l - 0.2} ${Math.max(k, 0.04)} ${c.hue})`;
  c.ink = `oklch(.22 .04 ${c.hue})`; c.pink = "oklch(.72 .13 15)";
  CAT = SIZE / grid; FINE = CAT / 2;
  thinnest = FINE;
  const worn = accessories(c);
  thinnest = CAT * 1.05;
  const muzzle = any(ell(24, 36.5, 9.5, 6.5), ell(24, 33, 3.5, 3.5));
  const body = solid(head, coat, c.ink, CAT) + raster(both(innerEar), c.pink) +
    (markings[c.pattern] ? raster(and(head, markings[c.pattern]), mark) : "") + raster(and(head, muzzle), light) + face(c.mood, c);
  thinnest = 0;
  return `<svg class="cat" width="${size}" height="${size}" viewBox="0 0 ${SIZE} ${SIZE}" shape-rendering="${size < 96 ? "geometricPrecision" : "crispEdges"}" role="img" aria-label="Tête de chat">` +
    body + worn.neck + worn.face + worn.head + "</svg>";
};
})();
