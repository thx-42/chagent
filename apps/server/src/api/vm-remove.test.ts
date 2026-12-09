import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { project, vaultSecret, vmRun } from "../db/schema.ts";
import { hostKeySecret } from "../machines/vm/create-machine.ts";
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

const remove = (machineId: string) =>
  app.server.browser.get(`/api/instance/machines/${machineId}`, {
    method: "DELETE",
  });

/** The project is gone (deleted directly: its spawner is not the point here). */
function dropProjects(machineId: string) {
  app.server.db.delete(project).where(eq(project.machineId, machineId)).run();
}

function hostKeyKept(machineId: string): boolean {
  return app.server.db
    .select()
    .from(vaultSecret)
    .all()
    .some((row) => row.name === hostKeySecret(machineId));
}

const calls = () =>
  app.fake?.calls.map((call) => `${call.method} ${call.path}`) ?? [];

test("a machine a project uses is not deleted, and the refusal names the project", async () => {
  const provider = vmProviders[0];
  if (!provider) throw new Error("no provider");
  const { machineId } = await serverWithProject(provider);

  const response = await remove(machineId);

  expect(response.status).toBe(409);
  const body = (await json(response)) as { code: string; message: string };
  expect(body.code).toBe("MACHINE_IN_USE");
  expect(body.message).toContain("kumo-web");
  expect(machineRow(machineId)).toBeDefined();
  expect(calls().some((call) => call.startsWith("DELETE"))).toBe(false);
});

test.each(vmProviders)(
  "deleting a running server deletes it at the provider, closes its hours and drops its host key ($kind)",
  async (provider) => {
    const { machineId } = await serverWithProject(provider);
    const externalId = machineRow(machineId)?.externalId ?? "";
    expect(hostKeyKept(machineId)).toBe(true);
    dropProjects(machineId);

    const response = await remove(machineId);

    expect(response.status).toBe(204);
    expect(machineRow(machineId)).toBeUndefined();
    expect(calls()).toContain(provider.serverDeleted(externalId));
    expect(hostKeyKept(machineId)).toBe(false);
    const runs = app.server.db
      .select()
      .from(vmRun)
      .where(eq(vmRun.machineName, "Build"))
      .all();
    expect(runs).toHaveLength(1);
    expect(runs[0]?.endedAt).not.toBeNull();
  },
);

test.each(vmProviders)(
  "deleting an asleep server deletes its image ($kind)",
  async (provider) => {
    const { machineId } = await serverWithProject(provider);
    await sleepIdleMachines(sleepDeps(), later(3));
    const imageId = machineRow(machineId)?.imageId ?? "";
    expect(imageId).not.toBe("");
    dropProjects(machineId);

    const response = await remove(machineId);

    expect(response.status).toBe(204);
    expect(machineRow(machineId)).toBeUndefined();
    expect(calls()).toContain(provider.imageDeleted(imageId));
    expect(hostKeyKept(machineId)).toBe(false);
  },
);
