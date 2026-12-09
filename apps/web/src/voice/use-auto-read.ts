import type { Message } from "@chagent/shared";
import { useContext, useEffect, useRef } from "react";
import { MessageActionsContext } from "../chat/message-actions.tsx";
import { desktopBridge } from "../desktop/bridge.ts";
import { loadReadAloud, plainText, speak } from "./read-aloud.ts";

/**
 * In the Mac app, with « Lire chaque réponse à voix haute » on: each new
 * message from someone else is read once it arrives (D-197). Messages there
 * when the thread opened are never read.
 */
export function useAutoRead(messages: readonly Message[]): void {
  const self = useContext(MessageActionsContext)?.selfMemberId;
  const seen = useRef<Set<string> | undefined>(undefined);
  useEffect(() => {
    if (seen.current === undefined) {
      seen.current = new Set(messages.map((message) => message.id));
      return;
    }
    const fresh = messages.filter((message) => !seen.current?.has(message.id));
    for (const message of fresh) seen.current.add(message.id);
    if (desktopBridge() === undefined) return;
    const settings = loadReadAloud();
    if (!settings.auto) return;
    const reply = fresh.findLast(
      (message) =>
        message.authorMemberId !== self &&
        !message.hidden &&
        message.bodyMd.trim() !== "",
    );
    if (reply !== undefined) speak(plainText(reply.bodyMd), settings);
  }, [messages, self]);
}
