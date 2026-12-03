import { healthSchema } from "@chagent/shared";
import { expect, test } from "vitest";
import { createApp } from "./app.ts";

test("returns the shared health contract", async () => {
  const response = await createApp().request("/api/health");
  expect(response.status).toBe(200);
  expect(healthSchema.parse(await response.json())).toEqual({
    status: "ok",
    name: "chagent",
  });
});

test("returns 404 for an unknown route", async () => {
  const response = await createApp().request("/api/unknown");
  expect(response.status).toBe(404);
});
