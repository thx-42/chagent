import { expect, test } from "vitest";
import { linkMentions } from "./mentions.tsx";
import { mentionsOf } from "./use-draft.ts";

const projects = [{ id: "p1", name: "kumo-web" }];

test("#project becomes a link to its project, after the cards of the same name", () => {
  const cards = [
    {
      id: "c1",
      title: "kumo",
      boardId: "b1",
      boardName: "Général",
      columnName: "À faire",
    },
  ];
  expect(
    linkMentions(
      "Ouvre #kumo-web, pas #kumo ni `#kumo-web`",
      [],
      [],
      cards,
      projects,
    ),
  ).toBe(
    "Ouvre [#kumo-web](#project-p1), pas [#kumo](#card-c1) ni `#kumo-web`",
  );
});

test("a project picked after # is sent while its token stays in the text", () => {
  const pick = { kind: "project" as const, id: "p1", token: "#kumo-web" };
  expect(mentionsOf("regarde #kumo-web", [pick], []).projects).toEqual(["p1"]);
  expect(mentionsOf("regarde", [pick], []).projects).toBeUndefined();
});

test("a note picked after # is sent by its path while its token stays in the text", () => {
  const pick = {
    kind: "note" as const,
    id: "Charte kumo.md",
    token: "#Charte kumo",
  };
  expect(mentionsOf("applique #Charte kumo", [pick], []).notes).toEqual([
    "Charte kumo.md",
  ]);
  expect(mentionsOf("applique", [pick], []).notes).toBeUndefined();
});
