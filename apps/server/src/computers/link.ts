import { randomUUID } from "node:crypto";
import {
  type ComputerState,
  type GitCredentialAsk,
  type SpawnerRequest,
  type SpawnerResult,
  spawnerMessageSchema,
  spawnerResultSchemas,
} from "@felis/shared";
import type { Logger } from "pino";
import { AppError } from "../errors.ts";
import { turnSignal } from "./turn-signal.ts";

/** The spawner's end of the socket, whatever the WebSocket library. */
export type SpawnerSocket = { send(data: string): void; close(): void };

type Waiter = {
  type: SpawnerRequest["type"];
  resolve(result: unknown): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
};

type Request = SpawnerRequest extends infer R
  ? R extends SpawnerRequest
    ? Omit<R, "id">
    : never
  : never;

const offline = () =>
  new AppError("SPAWNER_OFFLINE", "computers:errors.offline");

type LinkOptions = {
  logger?: Logger | undefined;
  /** Extra time on top of a command's own limit. */
  marginMs?: number;
  onStates?(states: { computerId: string; state: ComputerState }[]): void;
  /** Git in a project's container asks for a credential (D-154). */
  onGitAsk?(ask: GitCredentialAsk): void;
  /** A spawner just connected: what it has can be asked right away. */
  onConnect?(): void;
  /** The spawner said hello; `host` when it runs inside the Mac app (D-198). */
  onHello?(host: boolean): void;
};

function receive(
  waiting: Map<string, Waiter>,
  options: LinkOptions,
  raw: string,
): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    options.logger?.warn("Unreadable message from the spawner, ignored.");
    return;
  }
  const message = spawnerMessageSchema.safeParse(parsed);
  if (!message.success) {
    options.logger?.warn("Invalid message from the spawner, ignored.");
    return;
  }
  const data = message.data;
  if ("type" in data) {
    if (data.type === "hello") options.onHello?.(data.host === true);
    if (data.type === "git.credential.ask") options.onGitAsk?.(data);
    else options.onStates?.(data.type === "hello" ? data.computers : [data]);
    return;
  }
  const waiter = waiting.get(data.id);
  if (!waiter) return;
  waiting.delete(data.id);
  clearTimeout(waiter.timer);
  if (!data.ok) {
    waiter.reject(
      new AppError(`COMPUTER_${data.error.code}`, "computers:errors.spawner", {
        params: { detail: data.error.message },
      }),
    );
    return;
  }
  const result = spawnerResultSchemas[waiter.type].safeParse(data.result);
  if (result.success) waiter.resolve(result.data);
  else
    waiter.reject(
      new AppError("SPAWNER_BAD_REPLY", "computers:errors.badReply"),
    );
}

const isCommand = (type: SpawnerRequest["type"]) =>
  type === "exec" || type === "project.exec";

/** Tells the spawner to kill the command if the turn is stopped meanwhile. */
function cancellable<T>(
  reply: Promise<T>,
  signal: AbortSignal,
  socket: SpawnerSocket,
  target: string,
): Promise<T> {
  // The reply of a killed command still comes, with its exit code.
  const cancel = () =>
    socket.send(
      JSON.stringify({ type: "exec.cancel", id: randomUUID(), target }),
    );
  signal.addEventListener("abort", cancel, { once: true });
  return reply.finally(() => signal.removeEventListener("abort", cancel));
}

/** A link to one machine's spawner: requests out, replies and states back. */
export function createSpawnerLink(options: LinkOptions) {
  let socket: SpawnerSocket | undefined;
  const waiting = new Map<string, Waiter>();
  const margin = options.marginMs ?? 30_000;
  /** Its hello said it runs inside the Mac app (D-198). */
  let host = false;
  const heard: LinkOptions = {
    ...options,
    onHello: (canHost) => {
      host = canHost;
      options.onHello?.(canHost);
    },
  };

  function failAll(error: Error): void {
    for (const [id, waiter] of waiting) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
      waiting.delete(id);
    }
  }

  return {
    connected: () => socket !== undefined,
    /** Connected, and able to share the Mac's screen. */
    host: () => socket !== undefined && host,
    /** A spawner connected: it replaces any previous one. */
    attach(next: SpawnerSocket) {
      socket?.close();
      failAll(offline());
      socket = next;
      options.logger?.info("Spawner connected");
      options.onConnect?.();
      return {
        message: (raw: string) => receive(waiting, heard, raw),
        close() {
          if (socket !== next) return;
          socket = undefined;
          host = false;
          failAll(offline());
          options.logger?.warn("Spawner disconnected");
        },
      };
    },
    request<R extends Request>(request: R): Promise<SpawnerResult<R["type"]>> {
      const current = socket;
      if (!current) return Promise.reject(offline());
      const id = randomUUID();
      const limit = "timeoutMs" in request ? request.timeoutMs : 0;
      const signal = turnSignal.getStore();
      const killing = isCommand(request.type) ? signal : undefined;
      if (killing?.aborted) return Promise.reject(killing.reason);
      const reply = new Promise<SpawnerResult<R["type"]>>((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting.delete(id);
          reject(new AppError("SPAWNER_TIMEOUT", "computers:errors.timeout"));
        }, limit + margin);
        waiting.set(id, {
          type: request.type,
          // Checked against the schema of its type in receive().
          resolve: resolve as (result: unknown) => void,
          reject,
          timer,
        });
        current.send(JSON.stringify({ ...request, id }));
      });
      return killing ? cancellable(reply, killing, current, id) : reply;
    },
  };
}

export type SpawnerLink = ReturnType<typeof createSpawnerLink>;
