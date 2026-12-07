// The org chart's rules: groups and their chief, moves, loops, reach (D-131).
import { afterEach, beforeEach, expect, test } from "vitest";
import { mentionedAgents } from "../chat/mentions.ts";
import type { Database } from "../db/database.ts";
import { member, workspace } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import {
  bossOf,
  createGroup,
  deleteGroup,
  reachOf,
  readOrg,
  setPlace,
  updateGroup,
} from "./org-store.ts";

let db: Database;
let cleanup: () => Promise<void>;
const ws = "ws";

beforeEach(async () => {
  ({ db, cleanup } = await createTestDatabase());
  db.insert(workspace)
    .values({
      id: ws,
      name: "Maison",
      icon: "M",
      locale: "fr",
      timezone: "UTC",
      createdAt: new Date(),
    })
    .run();
  // Agents a1…a5, in id order: a1 is the one everyone answers to.
  for (const id of ["a1", "a2", "a3", "a4", "a5"]) {
    db.insert(member)
      .values({ id, workspaceId: ws, agentId: `agent-${id}`, role: "member" })
      .run();
  }
});
afterEach(() => cleanup());

const place = (id: string, reportsTo: string | null, groupId: string | null) =>
  setPlace(db, ws, id, { reportsTo, groupId });
const group = (name: string) => createGroup(db, ws, { name, color: "blue" });
const chiefOf = (id: string) =>
  readOrg(db, ws).groups.find((entry) => entry.id === id)?.chiefMemberId;

test("the first agent in a group leads it, the others answer to it", () => {
  const g = group("Recherche");
  place("a2", "a1", g.id);
  place("a3", "a1", g.id);
  expect(chiefOf(g.id)).toBe("a2");
  expect(bossOf(db, "a2")).toBe("a1");
  expect(bossOf(db, "a3")).toBe("a2");
});

test("a chief who leaves hands the group to the next member, with its boss", () => {
  const g = group("Recherche");
  place("a2", "a1", g.id);
  place("a3", null, g.id);
  place("a4", null, g.id);
  place("a2", null, null);
  expect(chiefOf(g.id)).toBe("a3");
  expect(bossOf(db, "a3")).toBe("a1");
  expect(bossOf(db, "a4")).toBe("a3");
  expect(readOrg(db, ws).places.some((p) => p.memberId === "a2")).toBe(false);
});

test("a new chief re-points the group; moving the group moves its chief", () => {
  const g = group("Design");
  place("a2", "a1", g.id);
  place("a3", null, g.id);
  updateGroup(db, ws, g.id, { chiefMemberId: "a3" });
  expect([bossOf(db, "a3"), bossOf(db, "a2")]).toEqual(["a1", "a3"]);
  updateGroup(db, ws, g.id, { reportsTo: "a5" });
  expect(bossOf(db, "a3")).toBe("a5");
  expect(() => updateGroup(db, ws, g.id, { chiefMemberId: "a4" })).toThrow(
    expect.objectContaining({ key: "api:errors.orgChiefNotInGroup" }),
  );
});

test("a loop and a second group of the same name are refused", () => {
  place("a2", "a1", null);
  place("a3", "a2", null);
  expect(() => place("a1", "a3", null)).toThrow(
    expect.objectContaining({ key: "api:errors.orgLoop" }),
  );
  group("Recherche");
  expect(() => group("recherche")).toThrow(
    expect.objectContaining({ code: "GROUP_NAME_TAKEN" }),
  );
});

test("deleting a group keeps whom its agents answer to", () => {
  const g = group("Recherche");
  place("a2", "a1", g.id);
  place("a3", null, g.id);
  deleteGroup(db, ws, g.id);
  expect(readOrg(db, ws)).toEqual({
    groups: [],
    places: [
      { memberId: "a2", reportsTo: "a1", groupId: null },
      { memberId: "a3", reportsTo: "a2", groupId: null },
    ],
  });
});

test("an agent with no place is free; a placed one reaches its chief, reports and group", () => {
  const g = group("Recherche");
  place("a2", "a1", g.id);
  place("a3", null, g.id);
  place("a4", null, g.id);
  place("a5", "a3", null);
  expect(reachOf(db, "a5")).toEqual(["a3"]);
  expect(reachOf(db, "a3")?.sort()).toEqual(["a2", "a4", "a5"]);
  expect(reachOf(db, "a1")).toEqual(["a2"]);
  place("a5", null, null);
  expect(reachOf(db, "a5")).toBeNull();
});

test("a group named in a message wakes its chief, once", () => {
  const g = group("Recherche");
  place("a2", "a1", g.id);
  place("a3", null, g.id);
  const named = {
    members: ["a2"],
    files: [],
    artifacts: [],
    cards: [],
    skills: [],
    groups: [g.id],
  };
  expect(mentionedAgents(db, ws, named)).toEqual(["a2"]);
  const empty = group("Design");
  const nobody = {
    members: [],
    files: [],
    artifacts: [],
    cards: [],
    skills: [],
    groups: [empty.id],
  };
  expect(mentionedAgents(db, ws, nobody)).toEqual([]);
  const gone = {
    members: [],
    files: [],
    artifacts: [],
    cards: [],
    skills: [],
    groups: ["nope"],
  };
  expect(() => mentionedAgents(db, ws, gone)).toThrow(
    expect.objectContaining({ code: "MENTION_INVALID" }),
  );
});
