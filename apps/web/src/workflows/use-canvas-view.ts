import type { WorkflowGraph } from "@chagent/shared";
import {
  type Node,
  type NodeMouseHandler,
  useReactFlow,
  useViewport,
} from "@xyflow/react";
import {
  type Dispatch,
  type MouseEvent,
  type SetStateAction,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import type { FlowData, StepState } from "./flow-model.ts";
import { useCanvasAnnotations } from "./use-canvas-annotations.ts";
import { useCanvasEditing } from "./use-canvas-editing.ts";

type FlowNode = Node<FlowData>;

function useCanvasHandlers({
  editable,
  annotations,
  setSelectedId,
}: {
  editable: boolean;
  annotations: ReturnType<typeof useCanvasAnnotations>;
  setSelectedId: Dispatch<SetStateAction<string | undefined>>;
}) {
  const selectNode: NodeMouseHandler<FlowNode> = (_event, node) => {
    if (!editable || node.data.kind !== "step") return;
    annotations.clearDrawing();
    setSelectedId(node.id);
  };

  const contextNode: NodeMouseHandler<FlowNode> = (event, node) => {
    event.preventDefault();
    selectNode(event, node);
  };

  const clickPane = (event: MouseEvent): void => {
    if (!editable) return;
    if (annotations.tool === "comment") {
      annotations.placeComment(event);
      return;
    }
    annotations.clearDrawing();
    setSelectedId(undefined);
  };

  return { selectNode, contextNode, clickPane };
}

/** Everything the canvas surface and its editing overlays need to render. */
export function useCanvasView({
  graph,
  states,
  onChange,
}: {
  graph: WorkflowGraph;
  states?: Record<string, StepState> | undefined;
  onChange?: ((graph: WorkflowGraph) => void) | undefined;
}) {
  const { t } = useTranslation("workflows");
  const editable = onChange !== undefined;
  const container = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition, flowToScreenPosition } = useReactFlow();
  const { zoom } = useViewport();
  const [selectedId, setSelectedId] = useState<string>();
  const { flow, editing, clearSelection } = useCanvasEditing(
    graph,
    states,
    onChange,
  );
  const annotations = useCanvasAnnotations({
    graph,
    nodes: flow.nodes,
    onChange,
    toFlow: screenToFlowPosition,
    clearSelection,
  });
  const handlers = useCanvasHandlers({ editable, annotations, setSelectedId });
  const closePopover = useCallback(() => setSelectedId(undefined), []);
  const labelledEdges = useMemo(
    () =>
      flow.edges.map((edge) => {
        const branch = edge.data?.branch;
        if (branch !== "yes" && branch !== "no") return edge;
        return { ...edge, label: t(`branches.${branch}`) };
      }),
    [flow.edges, t],
  );

  return {
    graph,
    editable,
    container,
    zoom,
    flow,
    editing,
    annotations,
    selectedId,
    closePopover,
    labelledEdges,
    screenToFlowPosition,
    flowToScreenPosition,
    selectLabel: t("drawing.select"),
    ...handlers,
  };
}

export type CanvasView = ReturnType<typeof useCanvasView>;
