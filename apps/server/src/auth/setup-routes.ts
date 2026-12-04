import {
  type RegistrationContext,
  recoveryRequestSchema,
  type SetupStatus,
  setupRequestSchema,
} from "@chagent/shared";
import { Hono } from "hono";
import { jsonBody } from "../api/validate.ts";
import type { Setup } from "./setup.ts";

export function setupRoutes(setup: Setup) {
  return new Hono()
    .get("/api/setup", (context) =>
      context.json({ installed: setup.isInstalled() } satisfies SetupStatus),
    )
    .post("/api/setup", jsonBody(setupRequestSchema), (context) =>
      context.json({
        context: setup.start(context.req.valid("json")),
      } satisfies RegistrationContext),
    )
    .post("/api/recovery", jsonBody(recoveryRequestSchema), (context) =>
      context.json({
        context: setup.startRecovery(context.req.valid("json")),
      } satisfies RegistrationContext),
    );
}
