import type { Delivery, Message, SidebarMember } from "@chagent/shared";
import { createContext, useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { Button } from "../ui/button.tsx";

/** Where a right click may pick the message to answer, as on Discord. */
export const ReplyContext = createContext<
  | {
      onReply: (message: Message) => void;
      /** The thread's messages, to find the one a reply quotes. */
      messages: readonly Message[];
      members: readonly SidebarMember[];
    }
  | undefined
>(undefined);

export const messageAnchor = (id: string) => `message-${id}`;

/** The start of a message, on one line. */
export function excerpt(body: string): string {
  const line = body.replace(/\s+/g, " ").trim();
  return line.length > 120 ? `${line.slice(0, 120)}…` : line;
}

function jumpTo(id: string): void {
  const target = document.getElementById(messageAnchor(id));
  target?.scrollIntoView({ block: "center", behavior: "smooth" });
  target?.animate(
    [{ backgroundColor: "var(--color-accent-soft, #8882)" }, {}],
    { duration: 1200 },
  );
}

/** The line above a reply: who it answers and how that message began. */
export function ReplyQuote({ replyToId }: { replyToId: string }) {
  const { t } = useTranslation("chat");
  const place = useContext(ReplyContext);
  const answered = place?.messages.find((entry) => entry.id === replyToId);
  const author = place?.members.find(
    (entry) => entry.id === answered?.authorMemberId,
  );
  if (answered === undefined) {
    return <p className="ml-11 text-xs text-muted">{t("reply.gone")}</p>;
  }
  return (
    <button
      type="button"
      onClick={() => jumpTo(replyToId)}
      aria-label={t("reply.jump", { name: author?.displayName ?? "" })}
      className="ml-4 flex min-w-0 max-w-full items-center gap-1.5 text-left text-xs text-muted hover:text-ink"
    >
      <span
        aria-hidden
        className="mt-2 h-2.5 w-6 rounded-tl-md border-l-2 border-t-2 border-line"
      />
      <MemberAvatar member={author} size={16} />
      <strong className="flex-none font-semibold">
        {author?.displayName ?? t("messageFrame.unknownMember")}
      </strong>
      <span className="truncate">{excerpt(answered.bodyMd)}</span>
    </button>
  );
}

/** Above the field: the message being answered, and how to give it up. */
export function ReplyBar({
  name,
  onCancel,
}: {
  name: string;
  onCancel: () => void;
}) {
  const { t } = useTranslation("chat");
  return (
    <div className="flex items-center justify-between gap-2 rounded-t-md bg-sunken px-3 py-1 text-xs text-muted">
      <span>{t("reply.to", { name })}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t("reply.cancel")}
        title={t("reply.cancelTitle")}
        onClick={onCancel}
      >
        ×
      </Button>
    </div>
  );
}

/** Under a message the working agent has not read yet. */
export function PendingNote({ pending }: { pending: Delivery }) {
  const { t } = useTranslation("chat");
  return <p className="text-xs italic text-muted">{t(`pending.${pending}`)}</p>;
}

/** The message being answered in a thread, and who wrote it. */
export function useReplying(members: readonly SidebarMember[]) {
  const [message, setMessage] = useState<Message | undefined>(undefined);
  const author = members.find((entry) => entry.id === message?.authorMemberId);
  return {
    reply: message && { message, name: author?.displayName ?? "" },
    onReply: setMessage,
  };
}
