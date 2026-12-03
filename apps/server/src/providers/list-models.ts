import { z } from "zod";
import { AppError } from "../errors.ts";

const modelsResponseSchema = z.object({
  data: z.array(z.object({ id: z.string() })),
});

function unreachable(cause?: unknown): AppError {
  return new AppError(
    "PROVIDER_UNREACHABLE",
    "Impossible de joindre le fournisseur. Vérifiez l’adresse de base et la connexion réseau, puis réessayez.",
    cause === undefined ? undefined : { cause },
  );
}

/** Fetches the model identifiers exposed by an OpenAI-compatible API. */
export async function listModels(input: {
  baseUrl: string;
  apiKey: string;
}): Promise<string[]> {
  const url = `${input.baseUrl.replace(/\/+$/, "")}/models`;
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        authorization: `Bearer ${input.apiKey}`,
        "user-agent": "chagent",
      },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (cause) {
    throw unreachable(cause);
  }

  if (response.status === 401 || response.status === 403) {
    throw new AppError(
      "PROVIDER_REJECTED",
      "La clé API a été refusée par le fournisseur. Vérifiez-la puis réessayez.",
    );
  }
  if (!response.ok) throw unreachable();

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
