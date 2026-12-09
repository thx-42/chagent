import type { SpawnerRequest } from "@chagent/shared";
import { z } from "zod";
import { DriverError } from "./docker-runtime.ts";

export type HostRequest = Extract<
  SpawnerRequest,
  {
    type:
      | "host.session.open"
      | "host.session.close"
      | "host.screenshot"
      | "host.input";
  }
>;

export function isHostRequest(request: SpawnerRequest): request is HostRequest {
  return request.type.startsWith("host.");
}

/** The Mac app's screen, reached through the app's main process (D-198). */
export type HostBridge = { request(request: HostRequest): Promise<unknown> };

/** How Electron's utility process talks to its parent; absent under plain Node. */
export type ParentPort = {
  postMessage(message: unknown): void;
  on(event: "message", listener: (event: { data: unknown }) => void): void;
};

const replySchema = z.object({
  hostReply: z.discriminatedUnion("ok", [
    z.object({ id: z.string(), ok: z.literal(true), result: z.unknown() }),
    z.object({
      id: z.string(),
      ok: z.literal(false),
      code: z.enum(["BAD_REQUEST", "REFUSED", "TIMEOUT"]),
      message: z.string(),
    }),
  ]),
});

type Waiting = {
  done: (result: unknown) => void;
  fail: (error: Error) => void;
};

/** Requests go to the parent as `{ hostRequest }`, answers come back as `{ hostReply }`. */
export function hostBridgeOver(port: ParentPort): HostBridge {
  const waiting = new Map<string, Waiting>();
  port.on("message", (event) => {
    const reply = replySchema.safeParse(event.data);
    if (!reply.success) return;
    const answer = reply.data.hostReply;
    const found = waiting.get(answer.id);
    waiting.delete(answer.id);
    if (answer.ok) found?.done(answer.result);
    else found?.fail(new DriverError(answer.code, answer.message));
  });
  return {
    request: (request) =>
      new Promise((done, fail) => {
        waiting.set(request.id, { done, fail });
        port.postMessage({ hostRequest: request });
      }),
  };
}

/** The bridge when this chagent-node runs inside the Mac app, else undefined. */
export function appHostBridge(): HostBridge | undefined {
  const { parentPort } = process as { parentPort?: ParentPort };
  return parentPort === undefined ? undefined : hostBridgeOver(parentPort);
}
