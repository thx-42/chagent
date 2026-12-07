import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { MemberCard, ProposedCard } from "./org-cards.tsx";
import { type Dragged, useDropTarget } from "./org-drag.ts";
import { GroupFrame } from "./org-group.tsx";
import type { OrgForest, OrgNode } from "./org-tree.ts";
import "./org-tree.css";

/** Where something was dropped: on a member, in a group, or out of the chart. */
export type DropTarget =
  | { kind: "member"; id: string }
  | { kind: "group"; id: string }
  | { kind: "loose" };

export type ChartProps = {
  workspaceId: string;
  selected: string | undefined;
  onSelect: (memberId: string) => void;
  openGroup: string | undefined;
  onOpenGroup: (groupId: string | undefined) => void;
  /** Whom a group's chief answers to, by name. */
  bossOf: (groupId: string) => string | undefined;
  onDrop: (target: DropTarget, dragged: Dragged) => void;
};

function Card({
  node,
  sole,
  ...props
}: ChartProps & { node: OrgNode; sole: boolean }) {
  const { card } = node;
  if (card.kind === "proposed") {
    return <ProposedCard workspaceId={props.workspaceId} card={card} />;
  }
  if (card.kind === "group") {
    return (
      <GroupFrame
        workspaceId={props.workspaceId}
        group={card.group}
        chief={card.chief}
        crew={card.crew}
        boss={props.bossOf(card.group.id)}
        open={props.openGroup === card.group.id}
        onOpen={(open) => props.onOpenGroup(open ? card.group.id : undefined)}
        selected={props.selected}
        onSelect={props.onSelect}
        onDrop={(dragged) =>
          props.onDrop({ kind: "group", id: card.group.id }, dragged)
        }
      />
    );
  }
  return (
    <MemberCard
      card={card}
      selected={card.member.id === props.selected}
      onSelect={() => props.onSelect(card.member.id)}
      onDrop={(dragged) =>
        props.onDrop({ kind: "member", id: card.member.id }, dragged)
      }
      sole={sole}
    />
  );
}

function Branch({
  node,
  sole,
  ...props
}: ChartProps & { node: OrgNode; sole: boolean }) {
  const human =
    node.card.kind === "member" && node.card.member.kind === "human";
  const only = human && node.reports.length === 1;
  return (
    <li>
      <Card node={node} sole={sole} {...props} />
      {node.reports.length === 0 ? null : (
        <ul>
          {node.reports.map((report) => (
            <Branch
              key={report.key}
              node={report}
              sole={only && report.card.kind === "member"}
              {...props}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

/** The trees, then the agents with no place, where one is dropped to free it. */
export function OrgChart({
  forest,
  ...props
}: ChartProps & { forest: OrgForest }) {
  const { t } = useTranslation("rooms");
  const { over, targetProps } = useDropTarget(["agent"], (dragged) =>
    props.onDrop({ kind: "loose" }, dragged),
  );
  return (
    <div className="flex min-w-max flex-col items-center gap-8">
      <div className="flex flex-wrap items-start justify-center gap-10 [--org-line:var(--line-2)]">
        {forest.roots.map((node) => (
          <ul key={node.key} className="org-tree">
            <Branch node={node} sole={false} {...props} />
          </ul>
        ))}
      </div>
      <section
        aria-label={t("org.loose")}
        className={cn(
          "flex min-h-28 w-full max-w-5xl flex-wrap items-center gap-3 rounded-lg border border-dashed border-line-2 p-5 text-sm",
          over && "bg-hover",
        )}
        {...targetProps}
      >
        <span className="eyebrow w-full">{t("org.loose")}</span>
        {forest.loose.map((card) => (
          <MemberCard
            key={card.member.id}
            card={card}
            selected={card.member.id === props.selected}
            onSelect={() => props.onSelect(card.member.id)}
            onDrop={(dragged) =>
              props.onDrop({ kind: "member", id: card.member.id }, dragged)
            }
          />
        ))}
      </section>
    </div>
  );
}
