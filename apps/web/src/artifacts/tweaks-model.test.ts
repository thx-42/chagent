import type { DesignToken, Tweak } from "@chagent/shared";
import { expect, test } from "vitest";
import {
  colorTokens,
  tokenGroups,
  tokenReference,
  tweakRead,
} from "./tweaks-model.ts";

const range: Tweak = {
  name: "radius",
  label: "Arrondi",
  type: "range",
  var: "--radius",
  min: 0,
  max: 32,
  step: 2,
  unit: "px",
};
const toggle: Tweak = {
  name: "dense",
  label: "Dense",
  type: "toggle",
  var: "--dense",
  on: "8px",
  off: "16px",
};

test("a range is read as the bare number the server writes back", () => {
  expect(tweakRead(range, { "--radius": "12px" })).toBe("12");
  expect(tweakRead(range, {})).toBe("0");
});

test("a toggle reads on when its variable holds the on value", () => {
  expect(tweakRead(toggle, { "--dense": "8px" })).toBe("on");
  expect(tweakRead(toggle, { "--dense": "16px" })).toBe("off");
});

const tokens: DesignToken[] = [
  { name: "--accent", label: "Accent", type: "color", value: "#7B93FF" },
  { name: "--radius", label: "Arrondi", type: "length", value: "12px" },
  { name: "--ink", label: "Encre", type: "color", value: "#111111" },
];

test("colour tokens come first, as var() references", () => {
  expect(colorTokens(tokens).map(tokenReference)).toEqual([
    "var(--accent)",
    "var(--ink)",
  ]);
  expect(tokenGroups(tokens).map((group) => group.type)).toEqual([
    "color",
    "length",
  ]);
});
