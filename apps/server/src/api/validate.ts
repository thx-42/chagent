import { validator } from "hono/validator";
import type { z } from "zod";

/** Validates a JSON body against a shared schema, at the HTTP boundary. */
export function jsonBody<T extends z.ZodType>(schema: T) {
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
