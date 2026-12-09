import { projectSchema } from "@chagent/shared";
import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { vmRun } from "../db/schema.ts";
import { sleepIdleMachines } from "../machines/vm/vm-sleep.ts";
import {
  json,
  later,
  machineRow,
  serverWithProject,
  sleepDeps,
  useVmApp,
  vmProviders,
} from "./vm-testing-app.ts";

const app = useVmApp();

test.each(vmProviders)(
  "a server with no started project sleeps after its delay: image kept, server deleted ($kind)",
  async (provider) => {
    const { machineId } = await serverWithProject(provider);

    expect(await sleepIdleMachines(sleepDeps(), later(1))).toEqual([]);
    expect(await sleepIdleMachines(sleepDeps(), later(3))).toEqual([machineId]);

    const row = machineRow(machineId);
    expect(row).toMatchObject({ state: "asleep", externalId: null });
    expect(row?.imageId).toEqual(expect.any(String));
    const calls = app.fake?.calls.map((call) => `${call.method} ${call.path}`);
    expect(calls?.some((call) => call.startsWith("DELETE"))).toBe(true);
    const runs = app.server.db
      .select()
      .from(vmRun)
      .where(eq(vmRun.machineId, machineId))
      .all();
    expect(runs).toHaveLength(1);
    expect(runs[0]?.endedAt).not.toBeNull();
    expect(runs[0]?.hourlyPrice).toBeGreaterThan(0);
  },
);

test.each(vmProviders)(
  "starting a project wakes its asleep server with the same host key, then deletes the image ($kind)",
  async (provider) => {
    const { machineId, at } = await serverWithProject(provider);
    const fingerprint = machineRow(machineId)?.hostKeyFingerprint;
    await sleepIdleMachines(sleepDeps(), later(3));
    const imageId = machineRow(machineId)?.imageId ?? "";

    const response = await app.server.browser.post(`${at}/start`, {});

    expect(response.status).toBe(200);
    const started = projectSchema.parse(
      ((await json(response)) as { project: unknown }).project,
    );
    expect(started.state).toBe("running");
    expect(app.fake?.created).toHaveLength(2);
    expect(String(app.fake?.created[1]?.image)).toBe(imageId);
    expect(app.booted[1]?.fingerprint).toBe(fingerprint);
    expect(app.booted[1]?.commands).toContain("cloud-init status --wait");
    expect(machineRow(machineId)).toMatchObject({
      state: "online",
      imageId: null,
      hostKeyFingerprint: fingerprint,
    });
    const calls = app.fake?.calls.map((call) => `${call.method} ${call.path}`);
    expect(calls).toContain(provider.imageDeleted(imageId));
    expect(app.asked).toContain("project.start");
  },
);
