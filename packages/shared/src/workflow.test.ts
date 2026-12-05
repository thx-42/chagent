import { describe, expect, it } from "vitest";
import { workflowGraphSchema } from "./workflow.ts";

const serverWatch = {
  nodes: [
    { id: "hourly", type: "schedule", config: { cron: "0 * * * *" } },
    {
      id: "stats",
      type: "bash",
      config: { computer: "minou", script: "df -h /; uptime" },
    },
    {
      id: "review",
      type: "agent",
      config: {
        agent: "minou",
        input: "Server report:\n{{ stats.output }}",
        instructions: "Review the report; say nothing if all is well.",
      },
    },
    {
      id: "post",
      type: "message",
      config: {
        agent: "minou",
        destination: { kind: "room", roomId: "r1" },
        text: "{{ review.reply }}",
      },
    },
  ],
  edges: [
    { from: "hourly", to: "stats" },
    { from: "stats", to: "review" },
    { from: "review", to: "post" },
  ],
  comments: [{ id: "c1", text: "Threshold: 85 %." }],
  groups: [{ id: "g1", label: "Collect", nodes: ["hourly", "stats"] }],
};

const mailNode = { id: "mail", type: "mail", config: { sensor: "s1" } };
const quarantine = {
  id: "safe",
  type: "quarantine",
  config: { agent: "archiviste", fields: ["flight"] },
};
const agentReading = (text: string) => ({
  id: "act",
  type: "agent",
  config: { agent: "archiviste", input: text, instructions: "Prepare it." },
});

function messages(graph: unknown): string[] {
  const result = workflowGraphSchema.safeParse(graph);
  return result.success ? [] : result.error.issues.map((i) => i.message);
}

describe("workflow graph", () => {
  it("accepts a schedule, a script, an agent and a message, with defaults", () => {
    const graph = workflowGraphSchema.parse(serverWatch);
    const review = graph.nodes.find((n) => n.id === "review");
    expect(review?.type === "agent" && review.config.maySkip).toBe(true);
    expect(graph.drawings).toEqual([]);
  });

  it("refuses outside content that skips the quarantine", () => {
    const direct = {
      nodes: [mailNode, agentReading("{{ mail.body }}")],
      edges: [{ from: "mail", to: "act" }],
    };
    expect(messages(direct)).toEqual([
      "mail brings outside content: link it to a quarantine node, not to act.",
      "act reads mail directly: only a quarantine node may.",
    ]);
  });

  it("lets an agent read what the quarantine extracted", () => {
    const safe = {
      nodes: [mailNode, quarantine, agentReading("{{ safe.summary }}")],
      edges: [
        { from: "mail", to: "safe" },
        { from: "safe", to: "act" },
      ],
    };
    expect(messages(safe)).toEqual([]);
  });

  it("refuses a reference to a node that does not run before", () => {
    const graph = structuredClone(serverWatch);
    graph.edges = graph.edges.filter((e) => e.from !== "stats");
    graph.edges.push({ from: "hourly", to: "review" });
    expect(messages(graph)).toContain(
      "review uses {{ stats.output }}: stats must run before it.",
    );
  });

  it("says which fields a node leaves when a reference names another", () => {
    const graph = structuredClone(serverWatch);
    const post = graph.nodes[3];
    if (post?.type === "message") post.config.text = "{{ review.answer }}";
    expect(messages(graph)).toEqual([
      "post uses {{ review.answer }}: review leaves reply.",
    ]);
  });

  it("refuses loops, branchless if links and groups of missing nodes", () => {
    const graph = {
      nodes: [
        ...serverWatch.nodes.slice(0, 2),
        {
          id: "check",
          type: "if",
          config: {
            mode: "model",
            agent: "minou",
            question: "Disk over 85 %?",
          },
        },
      ],
      edges: [
        { from: "hourly", to: "stats" },
        { from: "stats", to: "check" },
        { from: "check", to: "stats" },
      ],
      groups: [{ id: "g1", label: "x", nodes: ["ghost"] }],
    };
    expect(messages(graph)).toEqual([
      'Link check → stats: set "branch" after an if node, only there.',
      "Group g1 names a missing node ghost.",
      "Links may not loop back to an earlier node.",
    ]);
  });
});

describe("workflow http nodes", () => {
  it("lets an earlier value fill an HTTP path, never choose the server", () => {
    const fetching = (url: string) => ({
      nodes: [
        serverWatch.nodes[0],
        serverWatch.nodes[1],
        { id: "call", type: "http", config: { url } },
      ],
      edges: [
        { from: "hourly", to: "stats" },
        { from: "stats", to: "call" },
      ],
    });
    expect(
      messages(fetching("https://api.test/disk?v={{ stats.output }}")),
    ).toEqual([]);
    expect(messages(fetching("{{ stats.output }}/disk"))).toEqual([
      "call: write the URL's https://host in full; {{ }} may only fill its path or query.",
    ]);
  });
});
