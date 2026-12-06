import type { Delivery, Mentions, Message } from "@chagent/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { ReplyBar } from "./reply.tsx";
import { readDelivery, readUndoSend } from "./send-prefs.ts";
import { useUndoSend } from "./use-undo-send.ts";

export type SendOptions = { replyToId?: string; delivery?: Delivery };

export type SendWith = (
  bodyMd: string,
  mentions: Mentions,
  options: SendOptions,
) => Promise<void>;

export type Reply = {
  message: Message;
  /** Who wrote it, as the bar names them. */
  name: string;
};

/** While an agent works: when it will read the message, switched by a click. */
function DeliveryChoice({
  agentName,
  delivery,
  onSwitch,
}: {
  agentName: string;
  delivery: Delivery;
  onSwitch: () => void;
}) {
  const { t } = useTranslation("chat");
  return (
    <p className="flex flex-wrap items-center gap-1 text-xs text-muted">
      <span>{t("delivery.working", { name: agentName })}</span>
      <button
        type="button"
        onClick={onSwitch}
        title={t("delivery.switchTitle")}
        className="rounded-sm px-1 font-semibold text-accent underline decoration-dotted hover:bg-sunken"
      >
        {t(`delivery.${delivery}`)}
      </button>
    </p>
  );
}

/** The message about to leave, and how to take it back. */
function Outgoing({ body }: { body: string }) {
  const { t } = useTranslation("chat");
  return (
    <output className="flex min-w-0 items-center gap-2 text-xs text-muted">
      <span className="truncate italic">{body}</span>
      <span className="flex-none">{t("delivery.undoHint")}</span>
    </output>
  );
}

/**
 * What goes with a message as it leaves: the message it answers, when the
 * working agent reads it, and the two seconds to take it back.
 */
export function useSendFlow({
  onSend,
  reply,
  onReply,
  workingAgent,
}: {
  onSend: SendWith;
  reply: Reply | undefined;
  onReply: (message: Message | undefined) => void;
  /** The agent at work in the thread, if any. */
  workingAgent: string | undefined;
}) {
  const [delivery, setDelivery] = useState<Delivery>(readDelivery);
  const undo = useUndoSend(readUndoSend());
  async function send(bodyMd: string, mentions: Mentions): Promise<void> {
    const answering = reply?.message;
    const mode = delivery;
    onReply(undefined);
    setDelivery(readDelivery());
    try {
      await undo.hold(bodyMd);
      await onSend(bodyMd, mentions, {
        ...(answering && { replyToId: answering.id }),
        delivery: mode,
      });
    } catch (failure) {
      // Taken back or refused: the draft comes back as it was.
      if (answering) onReply(answering);
      setDelivery(mode);
      throw failure;
    }
  }
  const panel: ReactNode = (
    <>
      {undo.outgoing === undefined ? null : <Outgoing body={undo.outgoing} />}
      {workingAgent === undefined ? null : (
        <DeliveryChoice
          agentName={workingAgent}
          delivery={delivery}
          onSwitch={() =>
            setDelivery((current) => (current === "now" ? "later" : "now"))
          }
        />
      )}
      {reply === undefined ? null : (
        <ReplyBar name={reply.name} onCancel={() => onReply(undefined)} />
      )}
    </>
  );
  return { send, panel };
}
