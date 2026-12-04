import { expect, test } from "vitest";
import { authorize } from "./authorize.ts";

const self = { actorMemberId: "a", targetMemberId: "a" };

test("lets an agent offer choices and propose its own identity", () => {
  expect(authorize({ ...self, action: "choices.ask" })).toBe("allow");
  expect(authorize({ ...self, action: "profile.propose" })).toBe("allow");
});

test("refuses anything else, and anything about another member", () => {
  expect(authorize({ ...self, action: "profile.apply" })).toBe("deny");
  expect(
    authorize({
      actorMemberId: "a",
      targetMemberId: "b",
      action: "profile.propose",
    }),
  ).toBe("deny");
});
