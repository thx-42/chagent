import { spawnerRequestSchema } from "@chagent/shared";
import { z } from "zod";
import { logger } from "../log.ts";
import { HostError, type HostScreen } from "./host-screen.ts";

const envelopeSchema = z.object({ hostRequest: spawnerRequestSchema });

type Reply =
  | { id: string; ok: true; result: unknown }
  | { id: string; ok: false; code: "BAD_REQUEST" | "REFUSED"; message: string };

async function answer(
  screen: HostScreen,
  request: z.infer<typeof spawnerRequestSchema>,
): Promise<unknown> {
  switch (request.type) {
    case "host.session.open":
      return screen.open(request);
    case "host.session.close":
      return screen.close(request.sessionId);
    case "host.screenshot":
      return screen.screenshot(request.sessionId);
    case "host.input":
      return screen.input(request.sessionId, request.input);
    default:
      throw new HostError(
        "BAD_REQUEST",
        `Not a screen request: ${request.type}.`,
      );
  }
}

/**
 * A message from chagent-node: `{ hostRequest }` gets `{ hostReply }` back
 * (D-198); anything else is not for the screen and is ignored.
 */
export async function hostReplyTo(
  screen: HostScreen,
  message: unknown,
): Promise<{ hostReply: Reply } | undefined> {
  const envelope = envelopeSchema.safeParse(message);
  if (!envelope.success) return undefined;
  const request = envelope.data.hostRequest;
  try {
    const result = await answer(screen, request);
    return { hostReply: { id: request.id, ok: true, result } };
  } catch (error) {
    if (error instanceof HostError) {
      return {
        hostReply: {
          id: request.id,
          ok: false,
          code: error.code,
          message: error.message,
        },
      };
    }
    logger.error({ err: error, type: request.type }, "a screen request failed");
    const message = error instanceof Error ? error.message : String(error);
    return {
      hostReply: { id: request.id, ok: false, code: "BAD_REQUEST", message },
    };
  }
}
