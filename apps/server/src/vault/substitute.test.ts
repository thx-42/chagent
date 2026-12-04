import { expect, test } from "vitest";
import { substituteVaultRefs } from "./substitute.ts";

const resolve = (ref: string) => {
  const name = ref.slice("{{vault:".length, -"}}".length);
  return name === "a" ? "premier" : "second";
};

test("leaves text without a reference untouched", () => {
  expect(substituteVaultRefs("rien à remplacer", resolve)).toBe(
    "rien à remplacer",
  );
});

test("replaces one reference by its secret", () => {
  expect(substituteVaultRefs("clé={{vault:a}}", resolve)).toBe("clé=premier");
});

test("replaces every reference, even inside a header", () => {
  expect(substituteVaultRefs("Bearer {{vault:a}} {{vault:b}}", resolve)).toBe(
    "Bearer premier second",
  );
});

test("treats a secret containing $ patterns literally", () => {
  const dollars = () => "$& $1 $$";
  expect(substituteVaultRefs("x{{vault:a}}y", dollars)).toBe("x$& $1 $$y");
});
