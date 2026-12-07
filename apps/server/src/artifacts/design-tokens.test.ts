import { tweakSchema } from "@chagent/shared";
import { expect, test } from "vitest";
import { AppError } from "../errors.ts";
import { readTokens, setToken, tweakValues } from "./design-tokens.ts";

const sheet = `:root {
  /* @token color "Encre" */
  --ink: #1f1a15;
  --accent: #5a7d4a; /* @token color "Matcha" */
  --radius: 12px; /* @token length "Arrondi" */
  --plain: 4px;
}`;

function codeOf(run: () => unknown): string | undefined {
  try {
    run();
    return undefined;
  } catch (error) {
    return error instanceof AppError ? error.code : undefined;
  }
}

test("the tokens of :root are read in order, with their label and type", () => {
  expect(readTokens(sheet)).toEqual([
    { name: "--ink", label: "Encre", type: "color", value: "#1f1a15" },
    { name: "--accent", label: "Matcha", type: "color", value: "#5a7d4a" },
    { name: "--radius", label: "Arrondi", type: "length", value: "12px" },
  ]);
});

test("setting a token keeps its comment and the rest of the sheet", () => {
  const next = setToken(sheet, "--accent", "#0a0a0a");
  expect(next).toContain('--accent: #0a0a0a; /* @token color "Matcha" */');
  expect(next).toContain('/* @token color "Encre" */');
  expect(readTokens(next)[1]).toEqual({
    name: "--accent",
    label: "Matcha",
    type: "color",
    value: "#0a0a0a",
  });
  expect(codeOf(() => setToken(sheet, "--nope", "#fff"))).toBe(
    "ARTIFACT_NO_TOKEN",
  );
  expect(codeOf(() => setToken(sheet, "--accent", "red; color: blue"))).toBe(
    "ARTIFACT_BAD_VALUE",
  );
});

test("tweak values are read from :root, or empty when the variable is missing", () => {
  const tweaks = [
    tweakSchema.parse({
      name: "radius",
      label: "Arrondi",
      type: "range",
      var: "--radius",
      min: 0,
      max: 24,
      step: 1,
      unit: "px",
    }),
    tweakSchema.parse({
      name: "accent",
      label: "Accent",
      type: "color",
      var: "--accent",
    }),
    tweakSchema.parse({
      name: "shadow",
      label: "Ombre",
      type: "toggle",
      var: "--shadow",
      on: "0 1px 2px #000",
      off: "none",
    }),
  ];
  expect(tweakValues(sheet, tweaks)).toEqual({
    "--radius": "12px",
    "--accent": "#5a7d4a",
    "--shadow": "",
  });
});
