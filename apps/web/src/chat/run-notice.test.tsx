import { expect, test } from "vitest";
import { quotaBrand } from "./run-notice.tsx";

test("recognizes a spent subscription quota by its brand", () => {
  expect(
    quotaBrand("Quota ChatGPT atteint ; remise à zéro le 04/12 16:40."),
  ).toBe("openai");
  expect(quotaBrand("Quota Claude atteint. Relancez plus tard.")).toBe(
    "claude",
  );
  expect(quotaBrand("Le modèle n’a pas répondu.")).toBeNull();
  expect(quotaBrand(null)).toBeNull();
});
