// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test } from "vitest";
import {
  defaultReadAloud,
  loadReadAloud,
  plainText,
  READ_ALOUD_STORAGE_KEY,
  type ReadAloudSettings,
  saveReadAloud,
} from "./read-aloud.ts";

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

test("reading settings start from the defaults", () => {
  expect(loadReadAloud()).toEqual({ voiceURI: null, rate: 1, auto: false });
});

test("saved reading settings are read back", () => {
  const settings: ReadAloudSettings = {
    voiceURI: "com.apple.voice.compact.fr-FR.Thomas",
    rate: 1.25,
    auto: true,
  };
  saveReadAloud(settings);
  expect(loadReadAloud()).toEqual(settings);
});

test("a corrupt or incomplete value falls back to the defaults", () => {
  localStorage.setItem(READ_ALOUD_STORAGE_KEY, "{not json");
  expect(loadReadAloud()).toEqual(defaultReadAloud);
  localStorage.setItem(READ_ALOUD_STORAGE_KEY, JSON.stringify({ rate: 2 }));
  expect(loadReadAloud()).toEqual(defaultReadAloud);
});

test("plainText turns a Markdown message into readable text", () => {
  const markdown = [
    "# Bilan de la nuit",
    "",
    "Trois mails **importants** t’attendent, voir [les factures](https://chagent.example/factures).",
    "",
    "```ts",
    "const total = 42;",
    "```",
    "",
    "- la facture Hetzner",
    "- le devis d’Atelier Brique",
  ].join("\n");
  expect(plainText(markdown)).toBe(
    "Bilan de la nuit\n\nTrois mails importants t’attendent, voir les factures.\n\nla facture Hetzner\nle devis d’Atelier Brique",
  );
});
