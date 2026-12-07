import type { Project } from "@chagent/shared";
import { expect, test } from "vitest";
import {
  filterProjects,
  machineChoices,
  type ProjectDraft,
  projectBody,
} from "./project-form.ts";

const draft: ProjectDraft = {
  name: "kumo-web",
  source: "empty",
  url: "",
  credential: "",
  machineId: "local",
  size: "medium",
  idleMinutes: 60,
};

const project = (name: string, state: Project["state"]) =>
  ({ name, state }) as Project;

test("the filters keep running, starting or archived projects", () => {
  const all = [
    project("a", "running"),
    project("b", "starting"),
    project("c", "stopped"),
    project("d", "archived"),
  ];
  expect(filterProjects(all, "all")).toHaveLength(4);
  expect(filterProjects(all, "running").map((p) => p.name)).toEqual(["a", "b"]);
  expect(filterProjects(all, "archived").map((p) => p.name)).toEqual(["d"]);
});

test("builds the body of an empty project and of a clone", () => {
  expect(projectBody(draft)).toEqual({
    name: "kumo-web",
    machineId: "local",
    source: { kind: "empty" },
    size: "medium",
    idleMinutes: 60,
  });
  expect(
    projectBody({
      ...draft,
      source: "clone",
      url: " https://github.com/teo/kumo-web ",
      credential: "{{vault:github-teo}}",
      idleMinutes: null,
    }),
  ).toMatchObject({
    source: {
      kind: "clone",
      url: "https://github.com/teo/kumo-web",
      credential: "{{vault:github-teo}}",
    },
    idleMinutes: null,
  });
});

test("refuses a bad name, a clone without URL and a plain secret", () => {
  expect(projectBody({ ...draft, name: "Kumo Web" })).toBeUndefined();
  expect(projectBody({ ...draft, source: "clone" })).toBeUndefined();
  expect(
    projectBody({
      ...draft,
      source: "clone",
      url: "https://github.com/teo/kumo-web",
      credential: "ghp_secret",
    }),
  ).toBeUndefined();
});

test("offers this server alone when no machine is listed", () => {
  expect(machineChoices([])).toEqual([
    { id: "local", kind: "local", name: "", online: true },
  ]);
});
