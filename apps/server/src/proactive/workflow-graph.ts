import type {
  WorkflowEdge,
  WorkflowGraph,
  WorkflowNode,
} from "@chagent/shared";

/** What one node left for the others: `{{ node.field }}` reads it. */
export type NodeValues = ReadonlyMap<string, Readonly<Record<string, string>>>;

const reference = /\{\{\s*([a-z][a-z0-9_]*)\.([a-z][a-z0-9_.]*)\s*\}\}/g;

/**
 * Replaces each `{{ node.field }}` with the value that node left; an unknown
 * one becomes empty. `{{vault:name}}` is left alone: it is resolved only at
 * the network call that needs it.
 */
export function fillTemplate(text: string, values: NodeValues): string {
  return text.replace(
    reference,
    (_, node: string, field: string) => values.get(node)?.[field] ?? "",
  );
}

/** The nodes reachable from `start`, in an order where parents come first. */
export function reachableInOrder(
  graph: WorkflowGraph,
  start: string,
): WorkflowNode[] {
  const children = new Map<string, string[]>();
  for (const edge of graph.edges) {
    children.set(edge.from, [...(children.get(edge.from) ?? []), edge.to]);
  }
  const reached = new Set<string>();
  const visit = (id: string): void => {
    if (reached.has(id)) return;
    reached.add(id);
    for (const child of children.get(id) ?? []) visit(child);
  };
  visit(start);
  const placed = new Set<string>();
  const order: WorkflowNode[] = [];
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const place = (id: string): void => {
    if (placed.has(id) || !reached.has(id)) return;
    placed.add(id);
    for (const edge of graph.edges) if (edge.to === id) place(edge.from);
    const node = byId.get(id);
    if (node) order.push(node);
  };
  for (const id of reached) place(id);
  return order;
}

/** The links leading into a node from nodes of this run. */
export function incoming(
  graph: WorkflowGraph,
  id: string,
  inRun: ReadonlySet<string>,
): WorkflowEdge[] {
  return graph.edges.filter((edge) => edge.to === id && inRun.has(edge.from));
}
