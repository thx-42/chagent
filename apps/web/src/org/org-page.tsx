import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSidebar } from "../app-views/queries.ts";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { cn } from "../lib/cn.ts";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { AgentPanel, ChangeHistory } from "./agent-panel.tsx";
import { type OrgCard, orgRows } from "./org-tree.ts";
import { useAgentChanges, useAnswerChange, useHierarchies } from "./queries.ts";

function MemberCard({
  card,
  selected,
  onSelect,
}: {
  card: Extract<OrgCard, { kind: "member" }>;
  selected: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation("rooms");
  const { member, hierarchy } = card;
  const chief = hierarchy?.manageReports ? t("org.chief") : null;
  const body = (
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
  const className = cn(
    "flex w-56 items-center gap-2 rounded-md border bg-surface p-2",
    selected ? "border-accent ring-2 ring-accent" : "border-line",
  );
  if (member.kind === "human") return <div className={className}>{body}</div>;
  return (
    <button
      type="button"
      className={className}
      onClick={onSelect}
      aria-pressed={selected}
    >
      {body}
    </button>
  );
}

function ProposedCard({
  workspaceId,
  card,
}: {
  workspaceId: string;
  card: Extract<OrgCard, { kind: "proposed" }>;
}) {
  const { t } = useTranslation("rooms");
  const answer = useAnswerChange(workspaceId);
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
          onClick={() =>
            answer.mutate({ id: card.change.id, answer: "accept" })
          }
        >
          {t("org.accept")}
        </Button>
        <Button
          variant="secondary"
          className="min-h-0 px-2 py-1"
          onClick={() =>
            answer.mutate({ id: card.change.id, answer: "decline" })
          }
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

/** Who answers to whom; a click on an agent opens its place and its history (D-082, D-085). */
export function OrgPage({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation(["rooms", "common"]);
  const sidebar = useSidebar(workspaceId);
  const members = sidebar.data?.members ?? [];
  const hierarchies = useHierarchies(
    members.flatMap((member) => (member.agentId ? [member.agentId] : [])),
  );
  const changes = useAgentChanges(workspaceId).data?.changes ?? [];
  const pending = changes.filter(
    (change) => change.kind === "create" && change.status === "pending",
  );
  const [selected, setSelected] = useState<string>();
  if (!sidebar.data)
    return <p className="p-6 text-sm text-muted">{t("common:loading")}</p>;
  const rows = orgRows(members, hierarchies, pending);
  const open = members.find((member) => member.id === selected);
  const openHierarchy = open?.agentId
    ? hierarchies.get(open.agentId)
    : undefined;
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-auto p-6">
        <h1 className="text-xl font-bold">{t("org.title")}</h1>
        {rows.map((row, level) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a row is its level in the chart.
          <div key={level} className="flex flex-wrap justify-center gap-4">
            {row.map((card) =>
              card.kind === "member" ? (
                <MemberCard
                  key={card.member.id}
                  card={card}
                  selected={card.member.id === selected}
                  onSelect={() => setSelected(card.member.id)}
                />
              ) : (
                <ProposedCard
                  key={card.change.id}
                  workspaceId={workspaceId}
                  card={card}
                />
              ),
            )}
          </div>
        ))}
        {open ? null : (
          <ChangeHistory workspaceId={workspaceId} changes={changes} />
        )}
      </div>
      {open && openHierarchy ? (
        <AgentPanel
          key={open.id}
          workspaceId={workspaceId}
          member={open}
          hierarchy={openHierarchy}
          members={members}
          changes={changes.filter(
            (change) =>
              change.chiefMemberId === open.id ||
              change.agentId === open.agentId,
          )}
        />
      ) : null}
    </div>
  );
}
