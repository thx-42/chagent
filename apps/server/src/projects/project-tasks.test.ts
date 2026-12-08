import { expect, test } from "vitest";
import type { SpawnerLink } from "../computers/link.ts";
import { projectTasks } from "./project-tasks.ts";

const answering = (stdout: string) =>
  ({
    request: async () => ({
      exitCode: 0,
      stdout,
      stderr: "",
      truncated: false,
      timedOut: false,
      durationMs: 1,
    }),
  }) as unknown as Pick<SpawnerLink, "request">;

test("the tasks of mise.toml become commands to type, whatever else mise lists", async () => {
  const tasks = await projectTasks(
    answering(
      JSON.stringify([
        {
          name: "dev",
          description: "Serveur de dev",
          source: "/workspace/mise.toml",
        },
        { name: "test:unit", aliases: ["tu"] },
        { name: "rm -rf /; echo", description: "piège" },
      ]),
    ),
    "p",
  );
  expect(tasks).toEqual([
    { name: "dev", description: "Serveur de dev", command: "mise run 'dev'" },
    { name: "test:unit", description: "", command: "mise run 'test:unit'" },
  ]);
});

test("without mise, without tasks or with an unreadable answer, there is none", async () => {
  expect(await projectTasks(answering(""), "p")).toEqual([]);
  expect(await projectTasks(answering("mise: command not found"), "p")).toEqual(
    [],
  );
  expect(await projectTasks(answering('{"not":"a list"}'), "p")).toEqual([]);
});
