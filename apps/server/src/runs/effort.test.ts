import type { ModelMessage } from "ai";
import { expect, test } from "vitest";
import { effortFor, guessEffort } from "./effort.ts";

const ask = (content: string): ModelMessage[] => [{ role: "user", content }];

test("weighs a request by its length and what it asks", () => {
  expect(guessEffort(ask("Salut !"))).toBe("low");
  expect(guessEffort(ask("Peux-tu comparer ces deux offres ?"))).toBe("high");
  expect(guessEffort(ask("a\nb\nc"))).toBe("medium");
  expect(guessEffort(ask("x".repeat(700)))).toBe("high");
});

test("reacts lightly to a tool result", () => {
  const messages: ModelMessage[] = [
    ...ask("Analyse tout"),
    { role: "tool", content: [] },
  ];
  expect(guessEffort(messages)).toBe("low");
});

test("keeps the default, a fixed level, or auto under its cap", () => {
  const deep = ask("Analyse ce bug");
  expect(effortFor({}, deep)).toBeUndefined();
  expect(effortFor({ effort: "low" }, deep)).toBe("low");
  expect(effortFor({ effort: "auto", effortMax: "medium" }, deep)).toBe(
    "medium",
  );
  expect(effortFor({ effort: "auto" }, deep)).toBe("high");
});
