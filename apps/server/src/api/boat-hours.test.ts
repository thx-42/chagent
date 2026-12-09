import { projectSchema, vmUsageSchema } from "@chagent/shared";
import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { vmRun } from "../db/schema.ts";
import { monthOf } from "../machines/vm/vm-hours.ts";
import {
  boatProject,
  json,
  machineOf,
  onlySandbox,
  useBoatApp,
} from "./boat-testing-app.ts";

const app = useBoatApp();
const hourMs = 3_600_000;

function runsOf(machineId: string) {
  return app.server.db
    .select()
    .from(vmRun)
    .where(eq(vmRun.machineId, machineId))
    .all();
}

test("archiving a boat project stops it, then its VM, without asking a spawner to remove it", async () => {
  const { created, post } = await boatProject();
  await post("/start");

  const response = await post("/archive");

  expect(response.status).toBe(200);
  const archived = projectSchema.parse(
    ((await json(response)) as { project: unknown }).project,
  );
  expect(archived.state).toBe("archived");
  expect(onlySandbox().state).toBe("archived");
  const asked = app.requests.map((request) => request.type);
  expect(asked).toContain("project.stop");
  expect(asked).not.toContain("project.remove");
  expect(machineOf(created.machineId)?.state).toBe("offline");
  expect(runsOf(created.machineId).every((run) => run.endedAt)).toBe(true);
});

test("a boat VM's hours and cost are counted for the month, at its size's price", async () => {
  const { created, post, workspaceId } = await boatProject();
  await post("/start");
  await post("/stop");
  const [run] = runsOf(created.machineId);
  // Moved to straddle the start of November: 4 h fall in it.
  app.server.db
    .update(vmRun)
    .set({
      startedAt: new Date(2026, 9, 31, 22),
      endedAt: new Date(2026, 10, 1, 4, 0),
    })
    .where(eq(vmRun.id, run?.id ?? ""))
    .run();

  const response = await app.server.browser.get(
    `/api/workspaces/${workspaceId}/vm-usage?month=2026-11`,
  );

  const usage = vmUsageSchema.parse(await json(response));
  expect(run).toMatchObject({ hourlyPrice: 0.018, currency: "USD" });
  expect(usage).toMatchObject({ month: "2026-11", hours: 4, cap: null });
  expect(usage.machines).toEqual([
    {
      machineId: created.machineId,
      name: "kumo-web",
      hours: 4,
      cost: 0.07,
      currency: "USD",
      state: "offline",
      sleepAfterHours: null,
    },
  ]);
  expect(usage.costs).toEqual([{ currency: "USD", amount: 0.07 }]);
});

test("at the monthly hours cap, a start is refused before any VM starts", async () => {
  const { created, post, workspaceId } = await boatProject();
  const capped = await app.server.browser.get(
    `/api/workspaces/${workspaceId}/limits`,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ memoryBytes: null, cpus: null, vmHours: 2 }),
    },
  );
  expect(capped.status).toBe(200);
  const { from } = monthOf(new Date());
  app.server.db
    .insert(vmRun)
    .values({
      id: "run-1",
      workspaceId,
      machineId: created.machineId,
      machineName: "kumo-web",
      hourlyPrice: 0.018,
      currency: "USD",
      startedAt: from,
      endedAt: new Date(from.getTime() + 2 * hourMs),
    })
    .run();

  const response = await post("/start");

  expect(response.status).toBe(409);
  const body = (await json(response)) as { code: string; message: string };
  expect(body.code).toBe("VM_HOURS_CAP");
  expect(body.message).toContain("2");
  expect(app.fake.created).toEqual([]);
});
