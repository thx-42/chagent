import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { cn } from "../lib/cn.ts";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { type Dragged, dragProps, useDropTarget } from "./org-drag.ts";
import type { MemberCardData, OrgCard } from "./org-tree.ts";
import { useAnswerChange } from "./queries.ts";

type Member = MemberCardData;

function CardBody({
  card,
  caption,
}: {
  card: Member;
  caption: string | undefined;
}) {
  const { t } = useTranslation("rooms");
  const { member, hierarchy } = card;
  const kind =
    member.kind === "human"
      ? t("org.human")
      : hierarchy?.manageReports
        ? t("org.chief")
        : t("org.agent");
  return (
    <>
      <MemberAvatar member={member} size={32} />
      <span className="min-w-0 text-left">
        <strong className="block truncate text-sm">{member.displayName}</strong>
        <small className="block truncate text-xs text-muted">
          {caption ?? kind}
          {hierarchy?.directLine
            ? ` · ${t("org.urgent", { handle: hierarchy.directLine })}`
            : ""}
        </small>
      </span>
    </>
  );
}

type CardProps = {
  card: Member;
  selected: boolean;
  onSelect: () => void;
  /** Something was dropped onto this card; none inside a group's frame. */
  onDrop?: ((dragged: Dragged) => void) | undefined;
  /** In a group: what the card says under the name, and the chief's crown. */
  caption?: string | undefined;
  chief?: boolean | undefined;
  onMakeChief?: (() => void) | undefined;
  /** The only agent under its human: the one who writes to them. */
  sole?: boolean | undefined;
};

/** A member of the chart: agents are dragged, a card outside a group takes drops. */
export function MemberCard(props: CardProps) {
  const { t } = useTranslation("rooms");
  const { card, onDrop } = props;
  const { over, targetProps } = useDropTarget(
    onDrop ? ["agent", "group"] : [],
    (dragged) => onDrop?.(dragged),
  );
  const className = cn(
    "relative flex w-52 items-center gap-2 rounded-sm border bg-surface p-2",
    props.chief ? "border-[var(--g)]" : "border-line",
    card.member.kind === "human" && "border-human",
    props.selected && "ring-2 ring-accent",
    over && "border-dashed border-accent bg-accent-soft",
  );
  const sole = props.sole ? (
    <span className="absolute top-1/2 left-[calc(100%+0.5rem)] -translate-y-1/2 whitespace-nowrap rounded-sm border border-accent px-1 font-[family-name:var(--font-pixel)] text-[10px] text-accent">
      {t("org.sole")}
    </span>
  ) : null;
  if (card.member.kind === "human") {
    return (
      <div className={className} {...targetProps}>
        <CardBody card={card} caption={undefined} />
      </div>
    );
  }
  return (
    <div className="group/card relative">
      <button
        type="button"
        className={cn(className, "cursor-grab")}
        onClick={(event) => {
          event.stopPropagation();
          props.onSelect();
        }}
        aria-pressed={props.selected}
        {...dragProps({ kind: "agent", id: card.member.id })}
        {...targetProps}
      >
        {props.chief ? (
          <span aria-hidden className="text-sm text-[var(--g)]">
            ♛
          </span>
        ) : null}
        <CardBody card={card} caption={props.caption} />
      </button>
      {props.onMakeChief ? (
        <button
          type="button"
          className="absolute -top-3 right-1 hidden rounded-sm border border-line bg-surface px-1.5 text-[11px] font-semibold group-hover/card:block focus:block"
          onClick={(event) => {
            event.stopPropagation();
            props.onMakeChief?.();
          }}
        >
          {t("org.group.makeChief")}
        </button>
      ) : null}
      {sole}
    </div>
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
