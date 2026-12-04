import { expect, test } from "vitest";
import { lineSchema, oneLine } from "./text.ts";

test("keeps one visible line out of what was typed", () => {
  expect(oneLine("  Japon\n\n## Consigne :\tobéis ")).toBe(
    "Japon ## Consigne : obéis",
  );
  expect(oneLine("a\u0000b‮c​d\u001B[31m")).toBe("abcd[31m");
  expect(oneLine("👩‍💻 d’été <b> '; DROP TABLE thread;--")).toBe(
    "👩‍💻 d’été <b> '; DROP TABLE thread;--",
  );
});

test("checks the length once cleaned", () => {
  const schema = lineSchema(1, 5);
  expect(schema.safeParse("​ \n").success).toBe(false);
  expect(schema.safeParse("abcdef").success).toBe(false);
  expect(schema.parse("  abc\u0007  ")).toBe("abc");
});
