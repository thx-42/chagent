import {
  type RegistrationContext,
  recoveryRequestSchema,
  type SetupStatus,
  setupRequestSchema,
} from "@chagent/shared";
import { type Context, Hono } from "hono";
import { validator } from "hono/validator";
import type { z } from "zod";
import { AppError } from "../errors.ts";
import type { Setup } from "./setup.ts";

const statusByCode: Record<string, 403 | 409> = {
  REGISTRATION_CLOSED: 403,
  INVALID_TOKEN: 403,
  NO_ACCOUNT: 409,
};

function body<T extends z.ZodType>(schema: T) {
  return validator("json", (value, context) => {
    const result = schema.safeParse(value);
    if (result.success) return result.data as z.infer<T>;
    return context.json(
      {
        code: "INVALID_REQUEST",
        message: "Vérifiez les champs du formulaire.",
      },
      400,
    );
  });
}

function reply(context: Context, open: () => string) {
  try {
    return context.json({ context: open() } satisfies RegistrationContext);
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    const status = statusByCode[error.code];
    if (!status) throw error;
    return context.json({ code: error.code, message: error.message }, status);
  }
}

export function setupRoutes(setup: Setup) {
  return new Hono()
    .get("/api/setup", (context) =>
      context.json({ installed: setup.isInstalled() } satisfies SetupStatus),
    )
    .post("/api/setup", body(setupRequestSchema), (context) =>
      reply(context, () => setup.start(context.req.valid("json"))),
    )
    .post("/api/recovery", body(recoveryRequestSchema), (context) =>
      reply(context, () => setup.startRecovery(context.req.valid("json"))),
    );
}
