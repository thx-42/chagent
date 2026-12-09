import { expect, test } from "vitest";
import { checkPages, PageProblems } from "./page-check.ts";

const page = (body: string, head = "") =>
  `<!doctype html><html><head><title>t</title>${head}</head><body>${body}</body></html>`;

/** The problems' keys and where, as the model reads them in French. */
function problemsOf(files: { path: string; content: string }[]): string[] {
  try {
    checkPages(files);
    return [];
  } catch (error) {
    if (!(error instanceof PageProblems)) throw error;
    return error.messageIn("fr").split("\n").slice(1);
  }
}

test("a globe page cut short is refused before anyone sees it", () => {
  // What a model sent on 2026-12-06: the data, then nothing that draws.
  const html = page(
    `<canvas id="globe"></canvas>
<script src="https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js"></script>
<script>const countries=[{name:'États-Unis',lat:39,-lon:98}];</script>`,
  );
  const problems = problemsOf([{ path: "index.html", content: html }]);
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain("index.html <script> 1 : erreur de syntaxe");
});

test("a working page with modules, an import map and its own files passes", () => {
  const map = `<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js"}}</script>`;
  const files = [
    {
      path: "index.html",
      content: page(
        `<div id="app"></div><script type="module" src="app.js"></script>`,
        `${map}<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter"><link rel="stylesheet" href="style.css">`,
      ),
    },
    {
      path: "app.js",
      content: `import * as THREE from "three";
const shapes = await fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json");
await chagent.storage.set("seen", new THREE.Vector3().x);`,
    },
    {
      path: "style.css",
      content: "body{background:url(data:image/png;base64,AA)}",
    },
  ];
  expect(problemsOf(files)).toEqual([]);
});

test("each way a page would break is named, with where it is", () => {
  const files = [
    {
      path: "index.html",
      content: page(
        `<img src="https://example.com/map.png"><script src="/app.js"></script><script src="lib.js"></script><script type="module">import gsap from "gsap"; localStorage.x = 1; fetch("https://api.example.com/visas");</script>`,
      ),
    },
    { path: "data.json", content: "{ nope" },
  ];
  const problems = problemsOf(files).join("\n");
  for (const expected of [
    "https://example.com/map.png serait bloqué",
    "« /app.js » commence par « / »",
    "« lib.js » n'est pas un fichier",
    "import « gsap » sans adresse",
    "localStorage lève une erreur",
    "requête vers https://api.example.com/visas",
    "data.json : JSON invalide",
  ]) {
    expect(problems).toContain(expected);
  }
});

test("an app whose body shows nothing is refused", () => {
  const html = page(`<script>document.title = "x";</script>`);
  expect(problemsOf([{ path: "index.html", content: html }])).toEqual([
    "- index.html : le <body> est vide. Mets-y au moins le conteneur que tes scripts remplissent.",
  ]);
});
