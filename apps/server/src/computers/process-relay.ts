import { randomUUID } from "node:crypto";
import { AppError } from "../errors.ts";
import type { ScreenEnd } from "./screen-relay.ts";

/** What the server hears from a process running in a computer. */
export type ProcessListener = {
  /** Bytes the process wrote on its standard output. */
  output(data: Uint8Array<ArrayBuffer>): void;
  /** Text the process wrote on its standard error. */
  errorOutput(text: string): void;
  /** The process ended, or its socket closed. Called once. */
  closed(): void;
};

/** What the server can do to a joined process. */
export type ProcessInput = {
  /** Writes on the process's standard input. */
  write(data: Uint8Array<ArrayBuffer>): void;
  /** Closes the standard input: a stdio MCP server then exits. */
  close(): void;
};

type Session = {
  listener: ProcessListener;
  spawner: ScreenEnd | undefined;
  joined: (input: ProcessInput) => void;
  failed: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

/**
 * Pairs a process the server asked the spawner to start with the socket the
 * spawner opens for it. A session the spawner never joins expires.
 */
export function createProcessRelay(waitMs = 30_000) {
  const sessions = new Map<string, Session>();

  function end(sessionId: string): void {
    const session = sessions.get(sessionId);
    if (!session) return;
    sessions.delete(sessionId);
    clearTimeout(session.timer);
    session.spawner?.close();
    session.listener.closed();
  }

  return {
    /** A process is wanted: the spawner will join `sessionId`. */
    open(listener: ProcessListener): {
      sessionId: string;
      joined: Promise<ProcessInput>;
    } {
      const sessionId = randomUUID();
      const joined = new Promise<ProcessInput>((resolve, reject) => {
        const timer = setTimeout(() => {
          const session = sessions.get(sessionId);
          if (!session || session.spawner) return;
          session.failed(
            new AppError("COMPUTER_TIMEOUT", "computers:errors.processTimeout"),
          );
          end(sessionId);
        }, waitMs);
        sessions.set(sessionId, {
          listener,
          spawner: undefined,
          joined: resolve,
          failed: reject,
          timer,
        });
      });
      return { sessionId, joined };
    },
    /** The spawner's end arrived; false for an unknown or taken session. */
    join(sessionId: string, spawner: ScreenEnd): boolean {
      const session = sessions.get(sessionId);
      if (!session || session.spawner) return false;
      session.spawner = spawner;
      clearTimeout(session.timer);
      session.joined({
        write: (data) => spawner.send(data),
        close: () => end(sessionId),
      });
      return true;
    },
    fromSpawner(sessionId: string, data: Uint8Array<ArrayBuffer>): void {
      sessions.get(sessionId)?.listener.output(data);
    },
    fromSpawnerText(sessionId: string, text: string): void {
      sessions.get(sessionId)?.listener.errorOutput(text);
    },
    /** Gives up a session, before or after the spawner joined. */
    fail(sessionId: string, error: Error): void {
      sessions.get(sessionId)?.failed(error);
      end(sessionId);
    },
    end,
  };
}

export type ProcessRelay = ReturnType<typeof createProcessRelay>;
