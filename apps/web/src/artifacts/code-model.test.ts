// @vitest-environment happy-dom
import { expect, test } from "vitest";
import { elementHtml } from "./code-model.ts";

const source =
  "<!doctype html><html><head><style>p{}</style></head><body><script>1</script><section><h1>Titre</h1><p>Texte</p></section></body></html>";

test("an element is found by its number, scripts and styles not counted", () => {
  expect(elementHtml(source, 1)).toBe("<h1>Titre</h1>");
  expect(elementHtml(source, 0)).toContain("<p>Texte</p>");
  expect(elementHtml(source, 9)).toBeUndefined();
});
