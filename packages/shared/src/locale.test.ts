import { expect, test } from "vitest";
import { catalogDifferences, toLocale } from "./locale.ts";

test("a browser tag maps to a supported locale, or the default", () => {
  expect(toLocale("en-GB")).toBe("en");
  expect(toLocale("FR_ca")).toBe("fr");
  expect(toLocale("zh-CN")).toBe("zh");
  expect(toLocale("it")).toBe("fr");
  expect(toLocale(undefined)).toBe("fr");
});

test("a translation must have the same keys and placeholders", () => {
  const reference = {
    title: "Bonjour {{name}}",
    files_one: "{{count}} fichier",
    files_other: "{{count}} fichiers",
    nested: { save: "Enregistrer", gone: "Parti" },
  };
  const translation = {
    title: "Hello {{who}}",
    files_one: "{{count}} file",
    files_other: "{{count}} files",
    nested: { save: "Save", extra: "Extra" },
  };
  expect(catalogDifferences(reference, translation)).toEqual([
    "missing: nested.gone",
    "unknown: nested.extra",
    "placeholders differ: title",
  ]);
});
