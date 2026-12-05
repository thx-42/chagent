import { expect, test } from "vitest";
import { toolView } from "./tool-view.ts";

test("names an MCP tool and the service that provides it", () => {
  expect(
    toolView({
      toolName: "gmail__search_threads",
      summary: "",
      source: { server: "gmail", title: "Gmail" },
    }),
  ).toEqual({
    name: "Search threads",
    provider: { server: "gmail", title: "Gmail" },
  });
});

test("a command goes by what the agent says it does, not by its text", () => {
  const bash = { toolName: "bash", summary: "pnpm install" };
  expect(toolView(bash)).toEqual({ name: "Terminal" });
  const told = { ...bash, input: { description: "Installe les dépendances" } };
  expect(toolView(told)).toEqual({ name: "Installe les dépendances" });
});

test("what concerns a skill reads as a sentence, not as a command", () => {
  const said = (toolName: string, summary: string, input = {}) =>
    toolView({ toolName, summary, input });
  const sentence = (name: string) => ({ name, sentence: true });
  expect(said("list_skills", "")).toEqual(
    sentence("Consulte la liste des skills"),
  );
  expect(said("use_skill", "compte-rendu")).toEqual(
    sentence("Utilise la skill Compte rendu"),
  );
  const run = { command: "./skills/compte-rendu/scripts/run.sh --week" };
  expect(said("bash", run.command, run)).toEqual(
    sentence("Utilise la skill Compte rendu"),
  );
  const told = {
    command: "./run.sh",
    cwd: "skills/sauvegarde",
    description: "Sauvegarde",
  };
  expect(said("bash", told.command, told)).toEqual(
    sentence("Utilise la skill Sauvegarde · Sauvegarde"),
  );
  // A project's own folder of that name is not a skill.
  const other = { command: "ls src/skills/store/" };
  expect(said("bash", other.command, other)).toEqual({ name: "Terminal" });
});
