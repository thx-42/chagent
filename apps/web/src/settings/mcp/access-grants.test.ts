import { expect, test } from "vitest";
import { permissionOf, withPermission, withServer } from "./access-grants.ts";

const grants = [{ server: "git" }, { server: "notes" }];

test("gives and takes back a server", () => {
  expect(withServer(grants, "git", false)).toEqual([{ server: "notes" }]);
  expect(withServer([], "git", true)).toEqual([{ server: "git" }]);
});

test("shows the permission that applies, then the one chosen", () => {
  const agent = { access: "ask" as const, mcp: grants };
  const read = { name: "list", readOnly: true };
  const write = { name: "push", readOnly: false };
  expect(permissionOf(agent, "git", read)).toBe("allow");
  expect(permissionOf(agent, "git", write)).toBe("ask");
  const mcp = withPermission(grants, "git", "push", "deny");
  expect(permissionOf({ ...agent, mcp }, "git", write)).toBe("deny");
  expect(permissionOf({ ...agent, mcp }, "notes", write)).toBe("ask");
});
