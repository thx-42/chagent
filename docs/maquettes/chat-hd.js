/* Simple pixel cat, drawn by hand: flat shapes on a 16-pixel grid, no outline, so it stays
   readable when small. Accessories use half pixels. Each box is [x, y, width, height]. */
(() => {
const box = (fill, boxes, more = "") =>
  `<path fill="${fill}" d="${boxes.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}z`).join("")}" ${more}/>`;
const mirrored = (boxes) => [...boxes, ...boxes.map(([x, y, w, h]) => [16 - x - w, y, w, h])];

const head = [[2, 2, 2, 1], [12, 2, 2, 1], [2, 3, 3, 1], [11, 3, 3, 1], [2, 4, 12, 2], [1, 6, 14, 6], [2, 12, 12, 1], [3, 13, 10, 1], [5, 14, 6, 1]];
const innerEars = mirrored([[3, 3, 1, 2], [4, 4, 1, 1]]);
const muzzle = [[6, 10, 4, 1], [5, 11, 6, 2], [6, 13, 4, 1]];
const markings = {
  solid: [],
  stripes: [[5.5, 4, 1, 1.5], [7.5, 4, 1, 2.5], [9.5, 4, 1, 1.5], ...mirrored([[1, 9, 2, 1], [1, 11, 2, 1]])],
  spots: [[9, 4, 3, 1], [10, 5, 1, 1], [2, 10, 2, 2], [12, 12, 1, 1]],
  patch: [[12, 2, 2, 1], [11, 3, 3, 1], [9, 4, 5, 2], [9, 6, 6, 4], [10, 10, 4, 1]],
};
const irises = { noir: null, ambre: "oklch(.8 .16 80)", vert: "oklch(.78 .19 140)", bleu: "oklch(.74 .14 240)", cuivre: "oklch(.66 .17 40)", violet: "oklch(.7 .18 300)" };
const tones = { vif: [0.72, 0.14], pastel: [0.86, 0.07], gris: [0.68, 0.015], noir: [0.34, 0.015], creme: [0.92, 0.045] };

function eye(x, mood, c) {
  const [y, h] = mood === "surpris" ? [6.5, 3.5] : mood === "grognon" ? [8, 2] : [7, 3];
  const iris = irises[c.eyes];
  // On a black coat the eye itself is coloured, so it needs no patch behind it.
  if (c.tone === "noir") return box(iris ?? irises.ambre, [[x, y, 2, h]]) + box(c.ink, [[x + 1, y + 0.5, 1, h - 1]]);
  return box(c.ink, [[x, y, 2, h]]) + (iris ? box(iris, [[x, y + h - 1, 2, 1]]) : "") + box("#fff", [[x, y, 1, 1]]);
}
function face(mood, c) {
  const lid = c.tone === "noir" ? irises[c.eyes] ?? irises.ambre : c.ink;
  const arc = (x) => box(lid, [[x - 0.5, 8.5, 1, 1], [x + 0.5, 7.5, 1, 1], [x + 1.5, 8.5, 1, 1]]);
  let eyes;
  if (mood === "content") eyes = arc(4) + arc(10);
  else if (mood === "endormi") eyes = box(lid, mirrored([[3.5, 8.5, 3, 1]]));
  else if (mood === "clin") eyes = eye(4, mood, c) + arc(10);
  else eyes = eye(4, mood, c) + eye(10, mood, c);
  if (mood === "grognon") eyes += box(lid, mirrored([[3.5, 6, 1.5, 1], [5, 7, 1.5, 1]]));
  const mouths = {
    smile: [[7.5, 11, 1, 1], ...mirrored([[6.5, 12, 1, 0.5]])],
    content: [[6.5, 11.5, 3, 1], [7, 12.5, 2, 0.5]],
    surpris: [[7, 11.5, 2, 1.5]],
    endormi: [[7, 12, 2, 0.5]],
    grognon: [[7, 11.5, 2, 0.5], ...mirrored([[6, 12, 1, 0.5]])],
  };
  return eyes + box(c.pink, [[7, 10, 2, 1]]) + box(c.ink, mouths[mood] ?? mouths.smile);
}
function accessories(c) {
  const a = `oklch(.62 .18 ${c.acc})`, lo = `oklch(.42 .13 ${c.acc})`, gold = "oklch(.83 .16 85)", dark = "#1c1917";
  const ring = (x) => [[x, 6, 4, 0.5], [x, 10.5, 4, 0.5], [x - 0.5, 6.5, 0.5, 4], [x + 4, 6.5, 0.5, 4]];
  const heads = {
    chapeau: () => box(a, [[5, 0.5, 6, 0.5], [4, 1, 8, 3]]) + box(lo, [[2, 3.5, 12, 1.5]]),
    hautdeforme: () => box(dark, [[5, -1, 6, 5], [3, 3.5, 10, 1]]) + box(a, [[5, 2, 6, 1]]),
    couronne: () => box(gold, [[4.5, 0.5, 1.5, 2], [7.25, 0, 1.5, 2.5], [10, 0.5, 1.5, 2], [4.5, 2.5, 7, 2]]) + box(a, [[7.25, 3, 1.5, 1]]),
    bandeau: () => box(a, [[2, 4.5, 12, 1.5], [14, 3.5, 1.5, 1.5], [14, 6, 1.5, 1.5]]) + box(lo, [[13.5, 4.5, 1, 1.5]]),
    fleur: () => box(a, [[11, 0.5, 2, 1.5], [11, 4, 2, 1.5], [9.5, 2, 1.5, 2], [13, 2, 1.5, 2]]) + box(gold, [[11, 2, 2, 2]]),
  };
  const faces = {
    lunettes: () => box(a, [...ring(3), ...ring(9), [7.5, 8, 1, 0.5], [1, 8, 1.5, 0.5], [13.5, 8, 1.5, 0.5]]),
    soleil: () => box(dark, [[1, 6.5, 14, 1], [3, 7.5, 4, 2.5], [9, 7.5, 4, 2.5]]) + box("#fff", [[3.5, 8, 1, 0.5], [9.5, 8, 1, 0.5]], 'opacity=".7"'),
    monocle: () => box(gold, [...ring(9), [13, 11, 0.5, 3]]),
  };
  const necks = {
    noeud: () => box(a, mirrored([[4.5, 13, 2.5, 3]])) + box(lo, [[7, 13.5, 2, 2]]),
    collier: () => box(a, [[3, 13.5, 10, 1]]) + box(gold, [[7, 14, 2, 2]]),
  };
  return (necks[c.neck]?.() ?? "") + (faces[c.face]?.() ?? "") + (heads[c.head]?.() ?? "");
}

window.cat = (config, size) => {
  const c = { eyes: "noir", ...config };
  if (c.tone === "creme") c.hue = 85;
  const [l, k] = tones[c.tone];
  const coat = `oklch(${l} ${k} ${c.hue})`, light = `oklch(${Math.min(l + 0.14, 0.97)} ${k * 0.6} ${c.hue})`;
  const mark = c.tone === "noir" ? `oklch(.5 .03 ${c.hue})` : `oklch(${l - 0.18} ${Math.max(k, 0.04)} ${c.hue})`;
  c.ink = c.tone === "noir" ? "#0e0c0b" : `oklch(.24 .04 ${c.hue})`;
  c.pink = "oklch(.74 .12 15)";
  return `<svg class="cat" width="${size}" height="${size}" viewBox="-1 -1.5 18 18" shape-rendering="crispEdges" role="img" aria-label="Tête de chat">` +
    box(coat, head) + box(c.pink, innerEars) + (markings[c.pattern].length ? box(mark, markings[c.pattern]) : "") +
    box(light, muzzle) + face(c.mood, c) + accessories(c) + "</svg>";
};
})();
