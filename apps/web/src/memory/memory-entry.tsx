import type { MemoryView, SaveMemory, SidebarMember } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { cn } from "../lib/cn.ts";
import { errorText } from "../settings/errors.ts";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { MemoryForm } from "./memory-form.tsx";
import { useForgetMemory, useSaveMemory } from "./queries.ts";

const small = "min-h-0 px-2 py-1 text-xs";

type Translate = ReturnType<typeof useTranslation<"rooms">>["t"];

/** What the line under the type says about this memory. */
function hintsOf(
  entry: MemoryView,
  t: Translate,
  date: (iso: string) => string,
) {
  return [
    entry.pinned ? t("memory.pinned") : "",
    entry.injected ? t("memory.injected") : t("memory.notInjected"),
    entry.type === "inferred"
      ? t(`memory.confidences.${entry.confidence ?? "likely"}`)
      : "",
    entry.expiresAt
      ? t(entry.expired ? "memory.expired" : "memory.expiresOn", {
          date: date(entry.expiresAt),
        })
      : "",
  ].filter(Boolean);
}

/** The same memory, pinned the other way. */
function flipped(entry: MemoryView): SaveMemory {
  const { ownerMemberId, type, confidence, text, expiresAt, pinned } = entry;
  return { ownerMemberId, type, confidence, text, expiresAt, pinned: !pinned };
}

/** Where it came from, who wrote it, and when. */
function Origin({
  workspaceId,
  entry,
  author,
  date,
}: {
  workspaceId: string;
  entry: MemoryView;
  author: SidebarMember | undefined;
  date: string;
}) {
  const { t } = useTranslation("rooms");
  return (
    <small className="flex flex-wrap items-center gap-2 text-muted">
      {entry.sourceThreadId ? (
        <Link
          className="text-accent underline"
          to="/w/$workspaceId/t/$threadId"
          params={{ workspaceId, threadId: entry.sourceThreadId }}
        >
          {t("memory.source")}
        </Link>
      ) : (
        <span>{t("memory.manual")}</span>
      )}
      <span className="flex items-center gap-1">
        <MemberAvatar member={author} size={16} />
        {author?.displayName ?? ""}
      </span>
      <time>{date}</time>
    </small>
  );
}

/** One memory: what it says, where it came from, and the human's actions. */
export function MemoryEntry({
  workspaceId,
  entry,
  members,
}: {
  workspaceId: string;
  entry: MemoryView;
  members: readonly SidebarMember[];
}) {
  const { t, i18n } = useTranslation("rooms");
  const save = useSaveMemory(workspaceId);
  const forget = useForgetMemory(workspaceId);
  const [editing, setEditing] = useState(false);
  const author = members.find((member) => member.id === entry.authorMemberId);
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language, {
      day: "numeric",
      month: "short",
    });
  if (editing) {
    return (
      <MemoryForm
        ownerMemberId={entry.ownerMemberId}
        initial={entry}
        saving={save.isPending}
        onCancel={() => setEditing(false)}
        onSave={(data) =>
          save.mutate(
            { id: entry.id, data },
            { onSuccess: () => setEditing(false) },
          )
        }
      />
    );
  }
  const hints = hintsOf(entry, t, date);
  const togglePin = () => save.mutate({ id: entry.id, data: flipped(entry) });
  return (
    <article
      className={cn(
        "flex flex-col gap-1 rounded-sm border border-line bg-surface p-3 text-sm",
        entry.expired && "opacity-60",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{t(`memory.types.${entry.type}`)}</Badge>
        <small className="text-muted">{hints.join(" · ")}</small>
      </div>
      <p>{entry.text}</p>
      <Origin
        workspaceId={workspaceId}
        entry={entry}
        author={author}
        date={date(entry.updatedAt)}
      />
      <div className="flex gap-2">
        <Button
          variant="secondary"
          className={small}
          aria-pressed={entry.pinned}
          disabled={save.isPending}
          onClick={togglePin}
        >
          {entry.pinned ? t("memory.unpin") : t("memory.pin")}
        </Button>
        <Button
          variant="secondary"
          className={small}
          onClick={() => setEditing(true)}
        >
          {t("memory.edit")}
        </Button>
        <Button
          variant="secondary"
          className={small}
          disabled={forget.isPending}
          onClick={() => forget.mutate(entry.id)}
        >
          {t("memory.forget")}
        </Button>
      </div>
      {save.error || forget.error ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(save.error ?? forget.error)}
        </p>
      ) : null}
    </article>
  );
}
