import { useEffect, useRef, useState } from "react";
import { undoDelayMs } from "./send-prefs.ts";

/** Thrown to the draft when the human took the message back. */
export class SendTakenBack extends Error {
  constructor() {
    super("send taken back");
    this.name = "SendTakenBack";
  }
}

/** Two Escapes this close to each other take the message back. */
const doubleEscapeMs = 600;

type Outgoing = { body: string; stop: () => void };

/**
 * Holds a message for two seconds before it leaves, when the setting asks
 * for it; pressing Escape twice meanwhile takes it back.
 */
export function useUndoSend(enabled: boolean) {
  const [outgoing, setOutgoing] = useState<Outgoing | undefined>(undefined);
  const lastEscape = useRef(0);

  useEffect(() => {
    if (outgoing === undefined) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (event.timeStamp - lastEscape.current < doubleEscapeMs) {
        outgoing.stop();
      }
      lastEscape.current = event.timeStamp;
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKey, { capture: true });
  }, [outgoing]);

  /** Resolves once the message may leave; rejects when it was taken back. */
  function hold(body: string): Promise<void> {
    if (!enabled) return Promise.resolve();
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    const timer = window.setTimeout(() => {
      setOutgoing(undefined);
      resolve();
    }, undoDelayMs);
    lastEscape.current = 0;
    setOutgoing({
      body,
      stop: () => {
        window.clearTimeout(timer);
        setOutgoing(undefined);
        reject(new SendTakenBack());
      },
    });
    return promise;
  }

  return { outgoing: outgoing?.body, hold, takeBack: () => outgoing?.stop() };
}
