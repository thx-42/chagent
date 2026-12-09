import "@material-symbols/font-400/outlined.css";
import "./workflow-blocks.css";
import type { WorkflowNodeType } from "@chagent/shared";
import { cn } from "../lib/cn.ts";
import type { NodeFamily } from "./flow-model.ts";

/** The Material Symbols glyph of each node type. */
const NODE_GLYPHS: Record<WorkflowNodeType, string> = {
  manual: "play_circle",
  schedule: "schedule",
  mail: "mail",
  webhook: "webhook",
  calendar: "event",
  agent: "smart_toy",
  quarantine: "shield",
  http: "public",
  bash: "terminal",
  read_file: "description",
  mcp: "extension",
  if: "alt_route",
  wait: "hourglass_top",
  message: "chat",
  notify: "notifications",
  calendar_event: "event_available",
};

const FAMILY_GLYPHS: Record<NodeFamily, string> = {
  trigger: "bolt",
  ai: "auto_awesome",
  action: "build",
  logic: "account_tree",
  output: "send",
};

/** A decorative Material Symbols glyph; the label sits next to it. */
export function Glyph({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("material-symbols-outlined flow-glyph", className)}
    >
      {name}
    </span>
  );
}

/** A node type's glyph on a tile tinted with its family's colour. */
export function NodeIcon({
  type,
  family,
}: {
  type: WorkflowNodeType;
  family: NodeFamily;
}) {
  return (
    <span className={cn("flow-icon-tile", `flow-family-${family}`)}>
      <Glyph name={NODE_GLYPHS[type]} />
    </span>
  );
}

export function familyGlyph(family: NodeFamily): string {
  return FAMILY_GLYPHS[family];
}
