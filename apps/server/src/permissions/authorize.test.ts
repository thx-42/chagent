import { expect, test } from "vitest";
import { authorize } from "./authorize.ts";

const self = { actorMemberId: "a", targetMemberId: "a" };
const full = { computer: true as const };
const asking = { computer: true as const, access: "ask" as const };

test("lets an agent offer choices and propose its own identity", () => {
  expect(authorize({ ...self, action: "choices.ask" })).toBe("allow");
  expect(authorize({ ...self, action: "profile.propose" })).toBe("allow");
  expect(authorize({ ...self, action: "user.ask" })).toBe("allow");
});

test("refuses anything else, and anything about another member", () => {
  expect(authorize({ ...self, action: "profile.apply" })).toBe("deny");
  const other = { actorMemberId: "a", targetMemberId: "b", powers: full };
  expect(authorize({ ...other, action: "profile.propose" })).toBe("deny");
  expect(authorize({ ...other, action: "computer.exec" })).toBe("deny");
});

test("keeps the computer closed to an agent without one", () => {
  expect(authorize({ ...self, action: "computer.read" })).toBe("deny");
  expect(authorize({ ...self, action: "computer.exec", powers: {} })).toBe(
    "deny",
  );
});

test("opens the computer in full access, and asks when set to", () => {
  expect(authorize({ ...self, action: "computer.exec", powers: full })).toBe(
    "allow",
  );
  expect(authorize({ ...self, action: "computer.write", powers: full })).toBe(
    "allow",
  );
  expect(authorize({ ...self, action: "computer.exec", powers: asking })).toBe(
    "ask",
  );
  expect(authorize({ ...self, action: "computer.write", powers: asking })).toBe(
    "ask",
  );
  expect(authorize({ ...self, action: "computer.read", powers: asking })).toBe(
    "allow",
  );
  expect(authorize({ ...self, action: "computer.reset", powers: full })).toBe(
    "deny",
  );
});
