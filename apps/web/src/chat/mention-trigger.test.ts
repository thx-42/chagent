import type { Upload } from "@chagent/shared";
import { expect, test } from "vitest";
import {
  applyToken,
  findTrigger,
  localCommand,
  newThreadCommand,
} from "./mention-trigger.ts";
import { mentionsOf } from "./use-draft.ts";

test("le mot sous le curseur ouvre le menu, la commande seulement au début", () => {
  expect(findTrigger("Salut @mo", 9)).toEqual({
    char: "@",
    query: "mo",
    start: 6,
  });
  expect(findTrigger("vois #lis", 9)).toMatchObject({
    char: "#",
    query: "lis",
  });
  expect(findTrigger("/pl", 3)).toMatchObject({ char: "/", query: "pl" });
  expect(findTrigger("puis /plan", 10)).toBeUndefined();
  expect(findTrigger("mail@site", 9)).toBeUndefined();
});

test("le choix remplace le mot tapé et place le curseur après", () => {
  const text = "Salut @mo, ça va";
  const trigger = findTrigger(text, 9);
  if (!trigger) throw new Error("trigger expected");
  expect(applyToken(text, trigger, 9, "@moka")).toEqual({
    text: "Salut @moka , ça va",
    caret: 12,
  });
});

test("seules les mentions encore écrites partent, avec les pièces jointes", () => {
  const attached = [{ id: "f1", name: "liste.csv" } as Upload];
  const mentions = mentionsOf(
    "@moka lis #plan.pdf",
    [
      { kind: "member", id: "m1", token: "@moka" },
      { kind: "member", id: "m2", token: "@pixel" },
      { kind: "file", id: "f2", token: "#plan.pdf" },
      { kind: "skill", id: "courses", token: "$courses" },
    ],
    attached,
  );
  expect(mentions).toEqual({
    members: ["m1"],
    files: ["f1", "f2"],
    skills: [],
  });
});

test("/usage et /stats seuls restent dans chagent", () => {
  expect(localCommand(" /usage ")).toBe("usage");
  expect(localCommand("/stats")).toBe("stats");
  expect(localCommand("/plan range le garage")).toBeUndefined();
});

test("reads /new and the name that follows", () => {
  expect(newThreadCommand("/new ")).toEqual({ title: undefined });
  expect(newThreadCommand("/new Voyage au\nJapon")).toEqual({
    title: "Voyage au Japon",
  });
  expect(newThreadCommand("/newsletter")).toBeUndefined();
  expect(newThreadCommand("voir /new")).toBeUndefined();
});
