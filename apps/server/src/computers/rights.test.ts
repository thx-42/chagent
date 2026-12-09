// A human chooses which computers each agent may use (D-107).
import { expect, test } from "vitest";
import { createLeases } from "./leases.ts";
import { allowedComputers } from "./rights.ts";

test("an agent only gets a computer it was given", async () => {
  const leases = createLeases({
    computersOf: () => ["one", "two"],
    onChange: () => {},
  });
  expect(await leases.acquire("ws", "pixel", ["two"])).toBe("two");
  // The only one Léa may use is taken: she waits although "one" is free.
  let granted: string | undefined;
  const waiting = leases.acquire("ws", "lea", ["two"]).then((id) => {
    granted = id;
  });
  expect(await leases.acquire("ws", "max")).toBe("one");
  expect(granted).toBeUndefined();
  leases.release("pixel");
  await waiting;
  expect(granted).toBe("two");
});

test("taking a computer back frees it, and ends a wait with nothing left", async () => {
  const leases = createLeases({
    computersOf: () => ["one"],
    onChange: () => {},
  });
  await leases.acquire("ws", "pixel");
  const waiting = leases.acquire("ws", "lea");
  const lost = leases.acquire("ws", "max");
  leases.restrict("max", [], new Error("none"));
  await expect(lost).rejects.toThrow("none");
  leases.restrict("pixel", [], new Error("none"));
  expect(await waiting).toBe("one");
});

test("a file naming no computer allows them all; none without the right", () => {
  expect(allowedComputers({ computer: true }, ["a", "b"])).toEqual(["a", "b"]);
  expect(
    allowedComputers({ computer: true, computers: ["b", "gone"] }, ["a", "b"]),
  ).toEqual(["b"]);
  expect(allowedComputers({}, ["a"])).toEqual([]);
});
