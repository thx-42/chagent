import {
  Handle,
  type Node,
  type NodeProps,
  type NodeTypes,
  Position,
} from "@xyflow/react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { type FlowData, familyOf } from "./flow-model.ts";
import { nodeSummary } from "./node-summary.ts";

type FlowNode = Node<FlowData>;

export function StepNode({ data }: NodeProps<FlowNode>) {
  const { t } = useTranslation("workflows");
  if (data.kind !== "step") return null;

  const { node, state } = data;
  const family = familyOf(node.type);
  const title = node.label ?? t(`titles.${node.type}`);
  const summary = nodeSummary(node, t);
  const quarantine = node.type === "quarantine";

  return (
    <div
      className={cn(
        "workflow-card",
        `workflow-card-${family}`,
        quarantine && "workflow-card-quarantine",
      )}
    >
      <header className="workflow-card-header">
        <span className="workflow-card-family">{t(`families.${family}`)}</span>
        <span className="workflow-card-marks">
          {quarantine ? (
            <span className="workflow-card-badge">{t("badge.noTools")}</span>
          ) : null}
          {state ? (
            <span className={cn("workflow-card-state", `state-${state}`)}>
              {t(`states.${state}`)}
            </span>
          ) : null}
        </span>
      </header>
      <strong className="workflow-card-title">{title}</strong>
      <small className="workflow-card-summary">
        {node.type === "schedule" ? <code>{summary}</code> : summary}
      </small>
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className="workflow-handle"
      />
      <Handle
        type="source"
        position={Position.Right}
        isConnectable={false}
        className="workflow-handle"
      />
    </div>
  );
}

export function CommentNode({ data }: NodeProps<FlowNode>) {
  const { t } = useTranslation("workflows");
  if (data.kind !== "comment") return null;

  return (
    <aside className="workflow-comment">
      <small>
        {data.author
          ? t("comment.meta", { author: data.author })
          : t("comment.anonymous")}
      </small>
      <p>{data.text}</p>
    </aside>
  );
}

export function GroupNode({ data }: NodeProps<FlowNode>) {
  if (data.kind !== "group") return null;
  return (
    <div className="workflow-group">
      <span>{data.label}</span>
    </div>
  );
}

export const nodeTypes: NodeTypes = {
  step: StepNode,
  comment: CommentNode,
  group: GroupNode,
};
