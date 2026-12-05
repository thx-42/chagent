import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { cn } from "../lib/cn.ts";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { dragProps, useDropTarget } from "./org-drag.ts";
import type { OrgCard } from "./org-tree.ts";
import { useAnswerChange } from "./queries.ts";

type Member = Extract<OrgCard, { kind: "member" }>;

function CardBody({ card }: { card: Member }) {
  const { t } = useTranslation("rooms");
  const { member, hierarchy } = card;
  const chief = hierarchy?.manageReports ? t("org.chief") : null;
  return (
    <>
      <MemberAvatar member={member} size={32} />
      <span className="min-w-0 text-left">
        <strong className="block truncate">{member.displayName}</strong>
        <small className="block text-muted">
          {member.kind === "human" ? t("org.human") : (chief ?? t("org.agent"))}
          {hierarchy?.directLine
            ? ` · ${t("org.urgent", { handle: hierarchy.directLine })}`
            : ""}
        </small>
      </span>
    </>
  );
}

/** A member of the chart: agents are dragged, anyone takes a drop. */
export function MemberCard({
  card,
  selected,
  onSelect,
  onDrop,
}: {
  card: Member;
  selected: boolean;
  onSelect: () => void;
  /** An agent (its member id) was dropped onto this card. */
  onDrop: (draggedId: string) => void;
}) {
  const { over, targetProps } = useDropTarget(card.member.id, onDrop);
  const className = cn(
    "flex w-56 items-center gap-2 rounded-md border bg-surface p-2",
    selected ? "border-accent ring-2 ring-accent" : "border-line",
    over && "border-dashed border-accent bg-accent-soft",
  );
  if (card.member.kind === "human") {
    return (
      <div className={className} {...targetProps}>
        <CardBody card={card} />
      </div>
    );
  }
  return (
    <button
      type="button"
      className={cn(className, "cursor-grab")}
      onClick={onSelect}
      aria-pressed={selected}
      {...dragProps(card.member.id)}
      {...targetProps}
    >
      <CardBody card={card} />
    </button>
  );
}

export function ProposedCard({
  workspaceId,
  card,
}: {
  workspaceId: string;
  card: Extract<OrgCard, { kind: "proposed" }>;
}) {
  const { t } = useTranslation("rooms");
  const answer = useAnswerChange(workspaceId);
  const [busy, setBusy] = useState(false);
  const reply = (value: "accept" | "decline") => {
    setBusy(true);
    answer.mutate(
      { id: card.change.id, answer: value },
      { onSettled: () => setBusy(false) },
    );
  };
  return (
    <div className="flex w-56 flex-col gap-2 rounded-md border border-dashed border-muted bg-surface p-2">
      <span className="text-sm">
        <strong>{card.change.name}</strong> <code>@{card.change.handle}</code>
        <small className="block text-muted">
          {t("org.proposedBy", { name: card.chief })}
        </small>
      </span>
      <span className="flex gap-2">
        <Button
          className="min-h-0 px-2 py-1"
          disabled={busy}
          onClick={() => reply("accept")}
        >
          {t("org.accept")}
        </Button>
        <Button
          variant="secondary"
          className="min-h-0 px-2 py-1"
          disabled={busy}
          onClick={() => reply("decline")}
        >
          {t("org.decline")}
        </Button>
      </span>
      {answer.error ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(answer.error)}
        </p>
      ) : null}
    </div>
  );
}
