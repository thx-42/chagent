import { expect, test } from "vitest";
import { projectNameOf } from "./bridge.ts";

test("makes a project name out of a folder name", () => {
  expect(projectNameOf("Factures 2026")).toBe("factures-2026");
  expect(projectNameOf("Été_Photos")).toBe("ete-photos");
});

test("keeps a long project name within 60 characters and its shape", () => {
  const name = projectNameOf("Projet ".repeat(11));
  expect(name.length).toBeLessThanOrEqual(60);
  expect(name).toMatch(/^[a-z0-9][a-z0-9-]*$/);
  expect(name.endsWith("-")).toBe(false);
});

test("falls back to dossier when the folder name has no letters or digits", () => {
  expect(projectNameOf("☃ ★ /\\")).toBe("dossier");
});
