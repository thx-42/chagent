import type { WorkflowGraph, WorkflowNode } from "@chagent/shared";
import type { Node } from "@xyflow/react";
import { type JSX, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { type FlowData, familyOf, type NodeFamily } from "./flow-model.ts";
import { removeItems, updateNode } from "./graph-edit.ts";
import { NodeForm } from "./node-forms.tsx";
import type { RoomOption } from "./node-forms-fields.tsx";
import { upstreamFields } from "./upstream.ts";

const NODE_WIDTH = 180;
const NODE_HEIGHT = 92;
const POPOVER_WIDTH = 312;
const GAP = 12;
const MARGIN = 8;
const ARROW = 6;
const SHIFT = 60;

type Point = { x: number; y: number };

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

/** Where the popover sits, in container pixels, just under the node. */
function placement(
  position: Point,
  zoom: number,
  toScreen: (point: Point) => Point,
  container: HTMLDivElement | null,
): { left: number; top: number; arrow: number } {
  const screen = toScreen(position);
  const bounds = container?.getBoundingClientRect();
  const leftInContainer = screen.x - (bounds?.left ?? 0);
  const width = bounds?.width ?? POPOVER_WIDTH + MARGIN * 2;
  const left = clamp(
    leftInContainer - SHIFT,
    MARGIN,
    width - POPOVER_WIDTH - MARGIN,
  );
  return {
    left,
    top: screen.y - (bounds?.top ?? 0) + NODE_HEIGHT * zoom + GAP,
    arrow: clamp(
      leftInContainer + (NODE_WIDTH * zoom) / 2 - left - ARROW,
      MARGIN,
      POPOVER_WIDTH - ARROW * 2,
    ),
  };
}

/** Closes the popover on Escape, wherever the focus sits. */
function useEscape(onClose: () => void): void {
  useEffect(() => {
    function close(event: KeyboardEvent): void {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
}

function PopoverHeader({
  family,
  title,
  onClose,
  onDelete,
}: {
  family: NodeFamily;
  title: string;
  onClose: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation("workflows");
  return (
    <header className="flex items-center justify-between gap-2">
      <span className="flex min-w-0 items-center gap-2">
        <Badge>{t(`families.${family}`)}</Badge>
        <strong className="truncate text-sm">{title}</strong>
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          className="min-h-0 px-1.5 py-0.5 text-xs"
          onClick={onDelete}
        >
          {t("forms.delete")}
        </Button>
        <Button
          variant="ghost"
          className="min-h-0 px-1.5 py-0.5 text-xs"
          onClick={onClose}
        >
          {t("forms.close")}
        </Button>
      </span>
    </header>
  );
}

function LabelField({
  label,
  onChange,
}: {
  label: string;
  onChange: (label: string) => void;
}) {
  const { t } = useTranslation("workflows");
  return (
    <label className="grid gap-0.5 text-sm font-semibold">
      {t("forms.label")}
      <input
        type="text"
        value={label}
        maxLength={80}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-sm border border-line bg-bg px-2 py-1 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />
    </label>
  );
}

type SelectedNodePopoverProps = {
  graph: WorkflowGraph;
  selectedId: string | undefined;
  nodes: readonly Node<FlowData>[];
  zoom: number;
  toScreen: (point: Point) => Point;
  container: HTMLDivElement | null;
  agents: readonly string[];
  humans: readonly string[];
  rooms: readonly RoomOption[];
  onChange: (graph: WorkflowGraph) => void;
  onClose: () => void;
};

/** The settings of the selected node, floating under it in the canvas. */
export function SelectedNodePopover(
  props: SelectedNodePopoverProps,
): JSX.Element | null {
  const { t } = useTranslation("workflows");
  useEscape(props.onClose);
  const node = props.graph.nodes.find((entry) => entry.id === props.selectedId);
  const flowNode = props.nodes.find((entry) => entry.id === props.selectedId);
  if (node === undefined || flowNode === undefined) return null;

  const { left, top, arrow } = placement(
    flowNode.position,
    props.zoom,
    props.toScreen,
    props.container,
  );
  const title = node.label ?? t(`titles.${node.type}`);
  const nodeId = node.id;

  function changeLabel(label: string): void {
    props.onChange(
      updateNode(props.graph, nodeId, {
        label: label === "" ? undefined : label,
      }),
    );
  }

  function deleteNode(): void {
    props.onChange(removeItems(props.graph, [nodeId]));
    props.onClose();
  }

  function changeConfig(config: WorkflowNode["config"]): void {
    props.onChange(updateNode(props.graph, nodeId, { config }));
  }

  return (
    <div
      role="dialog"
      aria-label={title}
      style={{ left, top }}
      className="absolute z-20 grid max-h-[70vh] w-[312px] gap-2 overflow-y-auto rounded-sm border border-accent bg-surface p-3 text-ink shadow-soft"
    >
      <span
        aria-hidden="true"
        style={{ left: arrow }}
        className="absolute -top-[7px] size-3 rotate-45 border-t border-l border-accent bg-surface"
      />
      <PopoverHeader
        family={familyOf(node.type)}
        title={title}
        onClose={props.onClose}
        onDelete={deleteNode}
      />
      <LabelField label={node.label ?? ""} onChange={changeLabel} />
      <NodeForm
        key={node.id}
        node={node}
        upstream={upstreamFields(props.graph, node.id)}
        agents={props.agents}
        humans={props.humans}
        rooms={props.rooms}
        onChange={changeConfig}
      />
    </div>
  );
}
