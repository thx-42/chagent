import type { ApiKeyPreset } from "@chagent/shared";
import { z } from "zod";
import { AppError } from "../errors.ts";

const modelsResponseSchema = z.object({
  data: z.array(z.object({ id: z.string() })),
});

type Access = { preset: ApiKeyPreset; baseUrl: string; apiKey: string };

function unreachable(cause?: unknown): AppError {
  return new AppError(
    "PROVIDER_UNREACHABLE",
    "providers:errors.providerUnreachable",
    cause === undefined ? undefined : { cause },
  );
}

function authHeaders({ preset, apiKey }: Access): Record<string, string> {
  if (preset === "anthropic") {
    return { "x-api-key": apiKey, "anthropic-version": "2023-06-01" };
  }
  if (preset === "elevenlabs") return { "xi-api-key": apiKey };
  return { authorization: `Bearer ${apiKey}` };
}

/** Calls the provider with the key; throws when it is refused or unreachable. */
async function call(
  access: Access,
  path: string,
  body?: unknown,
): Promise<Response> {
  const url = `${access.baseUrl.replace(/\/+$/, "")}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        ...authHeaders(access),
        "user-agent": "chagent",
        ...(body !== undefined && { "content-type": "application/json" }),
      },
      ...(body !== undefined && {
        method: "POST",
        body: JSON.stringify(body),
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (cause) {
    throw unreachable(cause);
  }
  if (response.status === 401 || response.status === 403) {
    throw new AppError(
      "PROVIDER_REJECTED",
      "providers:errors.providerRejected",
    );
  }
  if (!response.ok) throw unreachable();
  return response;
}

/** Fetches the model identifiers the provider offers to this key. */
export async function listModels(access: Access): Promise<string[]> {
  // ElevenLabs only does voice: it has no chat model to offer.
  if (access.preset === "elevenlabs") return [];
  // Anthropic pages its list; one page of 1000 holds all of it.
  const path = access.preset === "anthropic" ? "/models?limit=1000" : "/models";
  const response = await call(access, path);
  let body: unknown;
  try {
    body = await response.json();
  } catch (cause) {
    throw unreachable(cause);
  }
  const parsed = modelsResponseSchema.safeParse(body);
  if (!parsed.success) throw unreachable();
  return parsed.data.data.map((model) => model.id);
}

/**
 * Checks a new key. OpenRouter and Inception list their models to anyone, so
 * the key is tried on a call that requires it.
 */
export async function checkApiKey(access: Access): Promise<void> {
  // ElevenLabs has no model list; its voices are the call that requires the key.
  if (access.preset === "elevenlabs") {
    await call(access, "/voices");
    return;
  }
  if (access.preset === "openrouter") await call(access, "/key");
  if (access.preset === "inception") {
    await call(access, "/chat/completions", {
      model: "mercury-2",
      max_tokens: 1,
      messages: [{ role: "user", content: "ok" }],
    });
  }
  await listModels(access);
}
