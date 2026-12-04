import { z } from "@chagent/shared";
import { currentLocale, i18n } from "../i18n/i18n.ts";

const errorSchema = z.object({ code: z.string(), message: z.string() });

/** An error returned by chagent or by better-auth, with its user message. */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const payload = errorSchema.safeParse(
    await response.json().catch(() => null),
  );
  if (payload.success) {
    return new ApiError(
      payload.data.code,
      payload.data.message,
      response.status,
    );
  }
  return new ApiError("INTERNAL", i18n.t("errors.server"), response.status);
}

/** The server answers in the interface language. */
function requestHeaders(hasBody: boolean): Record<string, string> {
  const language = { "accept-language": currentLocale() };
  return hasBody
    ? { ...language, "content-type": "application/json" }
    : language;
}

/** Calls a JSON endpoint and validates the response against its schema. */
export async function api<T>(
  path: string,
  schema: z.ZodType<T>,
  init?: { method?: string; body?: unknown },
): Promise<T> {
  const body = init?.body;
  const hasBody = body !== undefined;
  const response = await fetch(path, {
    method: init?.method ?? (hasBody ? "POST" : "GET"),
    credentials: "same-origin",
    headers: requestHeaders(hasBody),
    ...(hasBody ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw await toApiError(response);
  return schema.parse(await response.json());
}

/** Calls an endpoint whose success response has no body (204). */
export async function apiVoid(
  path: string,
  init?: { method?: string; body?: unknown },
): Promise<void> {
  const body = init?.body;
  const hasBody = body !== undefined;
  const response = await fetch(path, {
    method: init?.method ?? "DELETE",
    credentials: "same-origin",
    headers: requestHeaders(hasBody),
    ...(hasBody ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw await toApiError(response);
}

/** Sends raw bytes (an image, a file) and validates the JSON response. */
export async function apiBinary<T>(
  path: string,
  schema: z.ZodType<T>,
  init: {
    method: string;
    body: Blob;
    contentType: string;
    headers?: Record<string, string>;
  },
): Promise<T> {
  const response = await fetch(path, {
    method: init.method,
    credentials: "same-origin",
    headers: {
      ...init.headers,
      "accept-language": currentLocale(),
      "content-type": init.contentType,
    },
    body: init.body,
  });
  if (!response.ok) throw await toApiError(response);
  return schema.parse(await response.json());
}
