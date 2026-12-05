import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { MemberCard, ProposedCard } from "./org-cards.tsx";
import { useDropTarget } from "./org-drag.ts";
import type { OrgForest, OrgNode } from "./org-tree.ts";
import "./org-tree.css";

type Props = {
  workspaceId: string;
  selected: string | undefined;
  onSelect: (memberId: string) => void;
  /** Puts an agent under a member, or under nobody. */
  onMove: (memberId: string, bossHandle: string | null) => void;
};

const keyOf = ({ card }: OrgNode) =>
  card.kind === "member" ? card.member.id : card.change.id;

function Branch({ node, ...props }: Props & { node: OrgNode }) {
  const { card } = node;
  return (
    <li>
      {card.kind === "member" ? (
        <MemberCard
          card={card}
          selected={card.member.id === props.selected}
          onSelect={() => props.onSelect(card.member.id)}
          onDrop={(dragged) => props.onMove(dragged, card.member.handle)}
        />
      ) : (
        <ProposedCard workspaceId={props.workspaceId} card={card} />
      )}
      {node.reports.length === 0 ? null : (
        <ul>
          {node.reports.map((report) => (
            <Branch key={keyOf(report)} node={report} {...props} />
          ))}
        </ul>
      )}
    </li>
  );
}

function Trees({ nodes, ...props }: Props & { nodes: OrgNode[] }): ReactNode {
  return (
    <div className="flex flex-wrap items-start justify-center gap-6 [--org-line:var(--muted)]">
      {nodes.map((node) => (
        <ul key={keyOf(node)} className="org-tree">
          <Branch node={node} {...props} />
        </ul>
      ))}
    </div>
  );
}

/** The humans' trees, then the agents nobody is above. */
export function OrgChart({ forest, ...props }: Props & { forest: OrgForest }) {
  const { t } = useTranslation("rooms");
  const { over, targetProps } = useDropTarget(null, (dragged) =>
    props.onMove(dragged, null),
  );
  return (
    <div className="flex flex-col gap-6">
      <div className="overflow-x-auto pb-2">
        <Trees nodes={forest.humans} {...props} />
      </div>
      <section
        aria-label={t("org.alone")}
        className={cn(
          "flex min-h-28 flex-col gap-3 overflow-x-auto rounded-md border border-dashed border-line p-3",
          over && "border-accent bg-accent-soft",
        )}
        {...targetProps}
      >
        <h2 className="text-sm font-semibold">{t("org.alone")}</h2>
        {forest.alone.length === 0 ? (
          <p className="text-sm text-muted">{t("org.aloneEmpty")}</p>
        ) : (
          <Trees nodes={forest.alone} {...props} />
        )}
      </section>
    </div>
  );
}
