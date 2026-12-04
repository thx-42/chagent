import { randomUUID } from "node:crypto";

/** One end of a screen session, whatever the WebSocket library. */
export type ScreenEnd = {
  send(data: Uint8Array<ArrayBuffer>): void;
  close(): void;
};

type Session = {
  browser: ScreenEnd;
  spawner: ScreenEnd | undefined;
  /** What the browser sent before the spawner's end arrived. */
  early: Uint8Array<ArrayBuffer>[];
  timer: ReturnType<typeof setTimeout>;
};

/**
 * Pairs a browser's screen socket with the one the spawner opens for it, and
 * passes bytes both ways. A session the spawner never joins expires.
 */
export function createScreenRelay(waitMs = 30_000) {
  const sessions = new Map<string, Session>();

  function end(sessionId: string): void {
    const session = sessions.get(sessionId);
    if (!session) return;
    sessions.delete(sessionId);
    clearTimeout(session.timer);
    session.browser.close();
    session.spawner?.close();
  }

  return {
    /** A browser wants a screen: returns the id the spawner will join. */
    open(browser: ScreenEnd): string {
      const sessionId = randomUUID();
      const timer = setTimeout(() => {
        if (!sessions.get(sessionId)?.spawner) end(sessionId);
      }, waitMs);
      sessions.set(sessionId, {
        browser,
        spawner: undefined,
        early: [],
        timer,
      });
      return sessionId;
    },
    /** The spawner's end arrived; false for an unknown or taken session. */
    join(sessionId: string, spawner: ScreenEnd): boolean {
      const session = sessions.get(sessionId);
      if (!session || session.spawner) return false;
      session.spawner = spawner;
      clearTimeout(session.timer);
      for (const chunk of session.early) spawner.send(chunk);
      session.early = [];
      return true;
    },
    fromBrowser(sessionId: string, data: Uint8Array<ArrayBuffer>): void {
      const session = sessions.get(sessionId);
      if (!session) return;
      if (session.spawner) session.spawner.send(data);
      else session.early.push(data);
    },
    fromSpawner(sessionId: string, data: Uint8Array<ArrayBuffer>): void {
      sessions.get(sessionId)?.browser.send(data);
    },
    end,
  };
}

export type ScreenRelay = ReturnType<typeof createScreenRelay>;
