import { randomUUID } from "node:crypto";
import {
  type ComputerState,
  type SpawnerRequest,
  type SpawnerResult,
  spawnerMessageSchema,
  spawnerResultSchemas,
} from "@chagent/shared";
import type { Logger } from "pino";
import { AppError } from "../errors.ts";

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
  new AppError(
    "SPAWNER_OFFLINE",
    "Le spawner n’est pas connecté : vérifiez que le service « spawner » tourne (docker compose ps).",
  );

type LinkOptions = {
  logger?: Logger | undefined;
  /** Extra time on top of a command's own limit. */
  marginMs?: number;
  onStates?(states: { computerId: string; state: ComputerState }[]): void;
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
    options.logger?.warn("Message illisible du spawner, ignoré.");
    return;
  }
  const message = spawnerMessageSchema.safeParse(parsed);
  if (!message.success) {
    options.logger?.warn("Message invalide du spawner, ignoré.");
    return;
  }
  const data = message.data;
  if ("type" in data) {
    options.onStates?.(data.type === "hello" ? data.computers : [data]);
    return;
  }
  const waiter = waiting.get(data.id);
  if (!waiter) return;
  waiting.delete(data.id);
  clearTimeout(waiter.timer);
  if (!data.ok) {
    waiter.reject(
      new AppError(`COMPUTER_${data.error.code}`, data.error.message),
    );
    return;
  }
  const result = spawnerResultSchemas[waiter.type].safeParse(data.result);
  if (result.success) waiter.resolve(result.data);
  else
    waiter.reject(
      new AppError("SPAWNER_BAD_REPLY", "Réponse invalide du spawner."),
    );
}

/** The one link to the spawner: requests out, replies and states back. */
export function createSpawnerLink(options: LinkOptions) {
  let socket: SpawnerSocket | undefined;
  const waiting = new Map<string, Waiter>();
  const margin = options.marginMs ?? 30_000;

  function failAll(error: Error): void {
    for (const [id, waiter] of waiting) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
      waiting.delete(id);
    }
  }

  return {
    connected: () => socket !== undefined,
    /** A spawner connected: it replaces any previous one. */
    attach(next: SpawnerSocket) {
      socket?.close();
      failAll(offline());
      socket = next;
      options.logger?.info("Spawner connecté");
      return {
        message: (raw: string) => receive(waiting, options, raw),
        close() {
          if (socket !== next) return;
          socket = undefined;
          failAll(offline());
          options.logger?.warn("Spawner déconnecté");
        },
      };
    },
    request<R extends Request>(request: R): Promise<SpawnerResult<R["type"]>> {
      const current = socket;
      if (!current) return Promise.reject(offline());
      const id = randomUUID();
      const limit = "timeoutMs" in request ? request.timeoutMs : 0;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting.delete(id);
          reject(
            new AppError(
              "SPAWNER_TIMEOUT",
              "Le spawner n’a pas répondu à temps.",
            ),
          );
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
    },
  };
}

export type SpawnerLink = ReturnType<typeof createSpawnerLink>;
