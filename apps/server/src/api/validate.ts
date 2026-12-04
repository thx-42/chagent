import { validator } from "hono/validator";
import type { z } from "zod";
import { translate } from "../i18n/i18n.ts";
import { requestLocale } from "../i18n/request-locale.ts";

/** Validates a JSON body against a shared schema, at the HTTP boundary. */
export function jsonBody<T extends z.ZodType>(schema: T) {
  return validator("json", (value, context) => {
    const result = schema.safeParse(value);
    if (result.success) return result.data as z.infer<T>;
    return context.json(
      {
        code: "INVALID_REQUEST",
        message: translate(requestLocale(context), "api:errors.invalidForm"),
      },
      400,
    );
  });
}
