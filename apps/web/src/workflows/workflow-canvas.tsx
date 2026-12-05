import "@xyflow/react/dist/style.css";
import type { WorkflowGraph } from "@chagent/shared";
import {
  Background,
  BackgroundVariant,
  Controls,
  type Edge,
  ReactFlow,
  ViewportPortal,
} from "@xyflow/react";
import type { TFunction } from "i18next";
import { type JSX, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { graphToFlow, type StepState } from "./flow-model.ts";
import { nodeTypes } from "./workflow-node.tsx";
import "./workflow-canvas.css";

function translateEdge(edge: Edge, t: TFunction<"workflows">): Edge {
  const branch = edge.data?.branch;
  if (branch !== "yes" && branch !== "no") return edge;
  return { ...edge, label: t(`branches.${branch}`) };
}

function drawingPath(points: [number, number][]): string {
  return points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x} ${y}`)
    .join(" ");
}

export function WorkflowCanvas({
  graph,
  states,
  className,
}: {
  graph: WorkflowGraph;
  states?: Record<string, StepState>;
  className?: string;
}): JSX.Element {
  const { t } = useTranslation("workflows");
  const { nodes, edges } = useMemo(
    () => graphToFlow(graph, states),
    [graph, states],
  );
  const labelledEdges = useMemo(
    () => edges.map((edge) => translateEdge(edge, t)),
    [edges, t],
  );

  return (
    <div className={cn("workflow-canvas", className)}>
      <ReactFlow
        nodes={nodes}
        edges={labelledEdges}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        fitView
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={16}
          size={1}
          color="var(--line)"
        />
        <Controls showInteractive={false} />
        <ViewportPortal>
          <svg className="workflow-ink" aria-hidden="true">
            {graph.drawings.map((drawing) => (
              <path key={drawing.id} d={drawingPath(drawing.points)} />
            ))}
          </svg>
        </ViewportPortal>
      </ReactFlow>
    </div>
  );
}
