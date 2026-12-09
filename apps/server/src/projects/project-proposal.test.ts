import { agentAppearanceSchema } from "@chagent/shared";
import { expect, test } from "vitest";
import { cardFromCall } from "../runs/tools.ts";

const agent = {
  memberId: "m1",
  appearance: agentAppearanceSchema.parse({ hue: 240, pattern: "solid" }),
};
const call = (custom: { cpus: number; memoryMb: number; diskGb: number }) =>
  cardFromCall(
    {
      toolName: "propose_project",
      input: { name: "pizzeria-site", size: "custom", custom },
    },
    agent,
  );

test("a propose_project call becomes a project card, in bytes", () => {
  expect(call({ cpus: 0.5, memoryMb: 256, diskGb: 2 })).toEqual({
    kind: "project",
    name: "pizzeria-site",
    size: "custom",
    custom: {
      cpus: 0.5,
      memoryBytes: 256 * 1024 ** 2,
      diskBytes: 2 * 1024 ** 3,
    },
    idleMinutes: 60,
  });
});

test("a share that is not a quarter of a CPU becomes no card", () => {
  expect(call({ cpus: 0.3, memoryMb: 256, diskGb: 2 })).toBeUndefined();
});
