import type { SafeChoices } from "@chagent/shared";
import { describe, expect, it } from "vitest";
import { choiceGroups, refName, vaultRef } from "./vault-choices.ts";

const choices: SafeChoices = {
  safes: [
    { id: "p", kind: "personal", name: null },
    { id: "w", kind: "shared", name: null },
    { id: "o", kind: "shared", name: "Ops" },
  ],
  items: [
    { name: "github-teo", kind: "secret", genre: "token", safeId: "p" },
    { name: "nas-ssh", kind: "secret", genre: "ssh", safeId: "p" },
    { name: "gitlab", kind: "login", genre: null, safeId: "w" },
    { name: "visa", kind: "card", genre: null, safeId: "w" },
    { name: "ops-ssh", kind: "secret", genre: "ssh", safeId: "o" },
  ],
};

const names = (use: "git" | "ssh" | "any") =>
  choiceGroups(choices, use).map((group) => [
    group.safe.id,
    group.items.map((item) => item.name),
  ]);

describe("the keys offered for a use", () => {
  it("offers tokens and logins for Git, under their vault", () => {
    expect(names("git")).toEqual([
      ["p", ["github-teo"]],
      ["w", ["gitlab"]],
    ]);
  });

  it("offers only SSH keys for a machine, leaving empty vaults out", () => {
    expect(names("ssh")).toEqual([
      ["p", ["nas-ssh"]],
      ["o", ["ops-ssh"]],
    ]);
  });

  it("offers everything for a variable", () => {
    expect(names("any").flatMap(([, items]) => items)).toHaveLength(5);
  });

  it("reads back the name of a reference it wrote", () => {
    expect(refName(vaultRef("nas-ssh"))).toBe("nas-ssh");
    expect(refName("ghp_raw-token")).toBeNull();
  });
});
