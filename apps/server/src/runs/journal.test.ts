import { expect, test } from "vitest";
import { createSignedInApp } from "../api/testing.ts";
import { appendEvent, runDoing } from "./journal.ts";

test("a reload shows the tool in use, then the writing, then nothing", async () => {
  const server = await createSignedInApp();
  try {
    const response = await server.browser.post("/api/workspaces", {
      name: "Maison",
      icon: "M",
      locale: "fr",
      timezone: "Europe/Paris",
    });
    const { id } = (await response.json()) as { id: string };
    const run = { runId: "r1", threadId: "t1" };
    expect(runDoing(server.db, "r1")).toBeNull();
    appendEvent(server.db, id, "run.activity", { ...run, tool: "show_ui" });
    expect(runDoing(server.db, "r1")).toBe("show_ui");
    appendEvent(server.db, id, "run.text", { ...run, delta: "Voilà" });
    expect(runDoing(server.db, "r1")).toBe("writing");
    appendEvent(server.db, id, "run.activity", { ...run, tool: null });
    expect(runDoing(server.db, "r1")).toBeNull();
  } finally {
    await server.cleanup();
  }
});
