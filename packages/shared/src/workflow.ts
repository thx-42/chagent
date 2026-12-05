import { z } from "zod";
import {
  externalTriggerTypes,
  triggerTypes,
  type WorkflowNode,
  workflowNodeIdSchema,
  workflowNodeSchema,
  workflowPositionSchema,
} from "./workflow-nodes.ts";
import { outputsOf } from "./workflow-outputs.ts";

export * from "./workflow-nodes.ts";
export * from "./workflow-outputs.ts";

export const workflowEdgeSchema = z.strictObject({
  from: workflowNodeIdSchema,
  to: workflowNodeIdSchema,
  /** Required after an `if` node: the branch this link follows. */
  branch: z.enum(["yes", "no"]).optional(),
});

const annotationId = z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/);

export const workflowCommentSchema = z.strictObject({
  id: annotationId,
  text: z.string().trim().min(1).max(2000),
  position: workflowPositionSchema.optional(),
  /** The member's handle; absent for a human editing in the canvas. */
  author: z.string().max(32).optional(),
});

export const workflowGroupSchema = z.strictObject({
  id: annotationId,
  label: z.string().trim().min(1).max(80),
  nodes: z.array(workflowNodeIdSchema).min(1).max(60),
});

export const workflowDrawingSchema = z.strictObject({
  id: annotationId,
  points: z
    .array(z.tuple([z.number().finite(), z.number().finite()]))
    .min(2)
    .max(2000),
});

/** `{{ node.field }}`; `{{vault:name}}` is a secret reference, not a node. */
const referencePattern = /\{\{\s*([a-z][a-z0-9_]*)\.([a-z][a-z0-9_.]*)\s*\}\}/g;

/** The `{{ node.field }}` a node's text fields refer to, each once. */
export function workflowReferences(
  node: WorkflowNode,
): { node: string; field: string }[] {
  const found = new Map<string, { node: string; field: string }>();
  const visit = (value: unknown): void => {
    if (typeof value === "string") {
      for (const [whole, id, field] of value.matchAll(referencePattern)) {
        if (id && field) found.set(whole, { node: id, field });
      }
    } else if (value && typeof value === "object") {
      for (const inner of Object.values(value)) visit(inner);
    }
  };
  visit(node.config);
  return [...found.values()];
}

type Graph = {
  nodes: WorkflowNode[];
  edges: z.infer<typeof workflowEdgeSchema>[];
};

/** For each node, the nodes that run before it; `undefined` if there is a cycle. */
export function workflowAncestors(
  graph: Graph,
): Map<string, Set<string>> | undefined {
  const parents = new Map(graph.nodes.map((n) => [n.id, [] as string[]]));
  for (const edge of graph.edges) parents.get(edge.to)?.push(edge.from);
  const result = new Map<string, Set<string>>();
  const visiting = new Set<string>();
  const walk = (id: string): Set<string> | undefined => {
    const known = result.get(id);
    if (known) return known;
    if (visiting.has(id)) return undefined;
    visiting.add(id);
    const all = new Set<string>();
    for (const parent of parents.get(id) ?? []) {
      const above = walk(parent);
      if (!above) return undefined;
      all.add(parent);
      for (const a of above) all.add(a);
    }
    visiting.delete(id);
    result.set(id, all);
    return all;
  };
  for (const node of graph.nodes) if (!walk(node.id)) return undefined;
  return result;
}

const isTrigger = (node: WorkflowNode) =>
  (triggerTypes as readonly string[]).includes(node.type);
const isExternal = (node: WorkflowNode) =>
  (externalTriggerTypes as readonly string[]).includes(node.type);

function checkEdges(graph: Graph, issue: (message: string) => void): void {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  for (const { from, to, branch } of graph.edges) {
    const source = byId.get(from);
    const target = byId.get(to);
    if (!source || !target) {
      issue(`Link ${from} → ${to}: both nodes must exist.`);
      continue;
    }
    const key = `${from}>${to}>${branch ?? ""}`;
    if (seen.has(key)) issue(`Link ${from} → ${to} is there twice.`);
    seen.add(key);
    if (isTrigger(target)) issue(`${to} is a trigger: nothing may lead to it.`);
    if ((source.type === "if") !== (branch !== undefined)) {
      issue(`Link ${from} → ${to}: set "branch" after an if node, only there.`);
    }
    if (isExternal(source) && target.type !== "quarantine") {
      issue(
        `${from} brings outside content: link it to a quarantine node, not to ${to}.`,
      );
    }
  }
}

const literalOrigin = /^https?:\/\/[^/?#{}\s]+(?:[/?#]|$)/i;

/**
 * The scheme and host of an HTTP node are written in full: a value from an
 * earlier node, such as a link in a mail, may fill the path, never the server.
 */
export function httpOriginIsLiteral(url: string): boolean {
  return literalOrigin.test(url.trim());
}

function checkHttp(graph: Graph, issue: (message: string) => void): void {
  for (const node of graph.nodes) {
    if (node.type === "http" && !httpOriginIsLiteral(node.config.url)) {
      issue(
        `${node.id}: write the URL's https://host in full; {{ }} may only fill its path or query.`,
      );
    }
  }
}

function checkReferences(
  graph: Graph,
  ancestors: Map<string, Set<string>>,
  issue: (message: string) => void,
): void {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  for (const node of graph.nodes) {
    for (const { node: id, field } of workflowReferences(node)) {
      const target = byId.get(id);
      if (!target || !ancestors.get(node.id)?.has(id)) {
        issue(
          `${node.id} uses {{ ${id}.${field} }}: ${id} must run before it.`,
        );
      } else if (isExternal(target) && node.type !== "quarantine") {
        issue(`${node.id} reads ${id} directly: only a quarantine node may.`);
      } else if (!outputsOf(target).includes(field)) {
        const known = outputsOf(target).join(", ") || "nothing";
        issue(`${node.id} uses {{ ${id}.${field} }}: ${id} leaves ${known}.`);
      }
    }
  }
}

function checkAnnotations(
  value: z.infer<typeof workflowGraphBase>,
  issue: (message: string) => void,
): void {
  const nodeIds = new Set(value.nodes.map((n) => n.id));
  const ids = [
    ...value.comments.map((c) => c.id),
    ...value.groups.map((g) => g.id),
    ...value.drawings.map((d) => d.id),
  ];
  if (new Set(ids).size !== ids.length) {
    issue("Comments, groups and drawings need distinct ids.");
  }
  const grouped = new Set<string>();
  for (const group of value.groups) {
    for (const id of group.nodes) {
      if (!nodeIds.has(id))
        issue(`Group ${group.id} names a missing node ${id}.`);
      if (grouped.has(id)) issue(`Node ${id} is in two groups.`);
      grouped.add(id);
    }
  }
}

const workflowGraphBase = z.strictObject({
  nodes: z.array(workflowNodeSchema).min(1).max(60),
  edges: z.array(workflowEdgeSchema).max(200).default([]),
  comments: z.array(workflowCommentSchema).max(50).default([]),
  groups: z.array(workflowGroupSchema).max(20).default([]),
  drawings: z.array(workflowDrawingSchema).max(50).default([]),
});

/**
 * A workflow's graph. Its rules keep outside content away from agents: a mail,
 * webhook or calendar trigger only feeds quarantine nodes.
 */
export const workflowGraphSchema = workflowGraphBase.superRefine(
  (value, context) => {
    const issue = (message: string) =>
      context.addIssue({ code: "custom", message });
    const ids = value.nodes.map((n) => n.id);
    if (new Set(ids).size !== ids.length) issue("Each node needs its own id.");
    if (!value.nodes.some(isTrigger))
      issue("A workflow starts with a trigger.");
    checkEdges(value, issue);
    checkHttp(value, issue);
    checkAnnotations(value, issue);
    const ancestors = workflowAncestors(value);
    if (!ancestors) issue("Links may not loop back to an earlier node.");
    else checkReferences(value, ancestors, issue);
  },
);

export const workflowDraftSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(1000),
  graph: workflowGraphSchema,
});

export type WorkflowEdge = z.infer<typeof workflowEdgeSchema>;
export type WorkflowGraph = z.infer<typeof workflowGraphSchema>;
export type WorkflowDraft = z.infer<typeof workflowDraftSchema>;
