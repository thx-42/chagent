import { createInterface, type Interface } from "node:readline";
import type { Readable, Writable } from "node:stream";
import type { Logger } from "pino";
import { z } from "zod";
import { AppError } from "../../errors.ts";

export type RpcHandlers = {
  /** A request sent by Codex; the returned value is the result. Throwing answers with an error. */
  onRequest: (method: string, params: unknown) => Promise<unknown>;
  onNotification: (method: string, params: unknown) => void;
};

export type RpcConnection = {
  request<T>(method: string, params: unknown, schema: z.ZodType<T>): Promise<T>;
  notify(method: string, params: unknown): void;
  /** Rejects every pending request with CODEX_CLOSED. */
  close(): void;
};

const requestIdSchema = z.union([z.number(), z.string()]);

const envelopeSchema = z.object({
  id: requestIdSchema.optional(),
  method: z.string().optional(),
  params: z.unknown().optional(),
  result: z.unknown().optional(),
  error: z.object({ code: z.number(), message: z.string() }).optional(),
});

type Envelope = z.infer<typeof envelopeSchema>;

type PendingRequest = {
  method: string;
  resolve: (value: unknown) => void;
  reject: (cause: unknown) => void;
};

const invalidLineLimit = 200;

class RpcConnectionImpl implements RpcConnection {
  readonly #handlers: RpcHandlers;
  readonly #logger: Logger;
  readonly #output: Writable;
  readonly #lines: Interface;
  readonly #pending = new Map<string, PendingRequest>();
  #nextId = 1;
  #closed = false;

  constructor(
    input: Readable,
    output: Writable,
    handlers: RpcHandlers,
    logger: Logger,
  ) {
    this.#handlers = handlers;
    this.#logger = logger;
    this.#output = output;
    this.#lines = createInterface({ input, crlfDelay: Infinity });
    this.#lines.on("line", (line) => this.#handleLine(line));
    input.on("error", (cause) => this.#fail(cause));
    output.on("error", (cause) => this.#fail(cause));
  }

  async request<T>(
    method: string,
    params: unknown,
    schema: z.ZodType<T>,
  ): Promise<T> {
    if (this.#closed) throw closedError();
    const id = this.#nextId++;
    const promise = new Promise<T>((resolve, reject) => {
      this.#pending.set(String(id), {
        method,
        resolve: (value) => {
          const parsed = schema.safeParse(value);
          if (parsed.success) resolve(parsed.data);
          else reject(protocolError(method, parsed.error));
        },
        reject,
      });
    });
    try {
      this.#send({ id, method, params });
    } catch (cause) {
      this.#pending.delete(String(id));
      throw cause;
    }
    return promise;
  }

  notify(method: string, params: unknown): void {
    this.#send({ method, params });
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    this.#lines.close();
    const pending = [...this.#pending.values()];
    this.#pending.clear();
    for (const request of pending) request.reject(closedError());
  }

  #handleLine(line: string): void {
    if (this.#closed) return;
    let raw: unknown;
    try {
      raw = JSON.parse(line);
    } catch {
      this.#warnInvalid(line);
      return;
    }
    const parsed = envelopeSchema.safeParse(raw);
    if (!parsed.success) {
      this.#warnInvalid(line);
      return;
    }
    this.#dispatch(parsed.data, line);
  }

  #dispatch(message: Envelope, line: string): void {
    if (message.id !== undefined) {
      if (message.method !== undefined) {
        this.#handleRequest(message.id, message.method, message.params);
      } else {
        this.#handleResponse(message);
      }
      return;
    }
    if (message.method !== undefined) {
      this.#handleNotification(message.method, message.params);
      return;
    }
    this.#warnInvalid(line);
  }

  #handleRequest(id: number | string, method: string, params: unknown): void {
    void this.#answerRequest(id, method, params).catch((cause: unknown) => {
      this.#logger.warn(
        { err: cause, method },
        "réponse à une requête Codex non envoyée",
      );
    });
  }

  async #answerRequest(
    id: number | string,
    method: string,
    params: unknown,
  ): Promise<void> {
    try {
      const result = await this.#handlers.onRequest(method, params);
      this.#send({ id, result });
    } catch (cause) {
      this.#send({ id, error: { code: -32000, message: errorMessage(cause) } });
    }
  }

  #handleResponse(message: Envelope): void {
    const id = message.id;
    if (id === undefined) return;
    const pending = this.#pending.get(String(id));
    if (!pending) {
      this.#logger.debug({ id }, "réponse Codex sans requête en attente");
      return;
    }
    this.#pending.delete(String(id));
    if (message.error) {
      pending.reject(rpcError(pending.method, message.error.message));
      return;
    }
    pending.resolve(message.result);
  }

  #handleNotification(method: string, params: unknown): void {
    try {
      this.#handlers.onNotification(method, params);
    } catch (cause) {
      this.#logger.warn(
        { err: cause, method },
        "notification Codex non traitée",
      );
    }
  }

  #send(message: unknown): void {
    if (this.#closed) throw closedError();
    this.#output.write(`${JSON.stringify(message)}\n`);
  }

  #warnInvalid(line: string): void {
    this.#logger.warn(
      `Message JSON-RPC de Codex ignoré : ${line.slice(0, invalidLineLimit)}`,
    );
  }

  #fail(cause: unknown): void {
    this.#logger.warn({ err: cause }, "flux Codex interrompu");
    this.close();
  }
}

function closedError(): AppError {
  return new AppError(
    "CODEX_CLOSED",
    "La connexion à Codex est fermée. Relancez l’opération ou vérifiez que le processus Codex tourne.",
  );
}

function rpcError(method: string, message: string): AppError {
  return new AppError(
    "CODEX_RPC_ERROR",
    `Codex a refusé « ${method} » : ${message}. Corrigez la demande puis réessayez.`,
  );
}

function protocolError(method: string, cause: unknown): AppError {
  return new AppError(
    "CODEX_PROTOCOL",
    `Codex a renvoyé une réponse inattendue pour « ${method} ». Vérifiez la version de @openai/codex épinglée.`,
    { cause },
  );
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/** Reads one JSON message per line from Codex and writes replies on the same pipe. */
export function createRpcConnection(
  input: Readable,
  output: Writable,
  handlers: RpcHandlers,
  logger: Logger,
): RpcConnection {
  return new RpcConnectionImpl(input, output, handlers, logger);
}
