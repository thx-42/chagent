/** A graph rule broken: its translation key and the values to fill in. */
export type GraphIssue = {
  key: GraphIssueKey;
  values: Record<string, string>;
};

export type GraphIssueKey =
  | "noTrigger"
  | "loop"
  | "duplicateNodeId"
  | "annotationIds"
  | "missingNodes"
  | "duplicateLink"
  | "triggerTarget"
  | "branch"
  | "externalSource"
  | "absoluteUrl"
  | "referenceOrder"
  | "referenceDirect"
  | "unknownOutput"
  | "missingGroupNode"
  | "duplicateGroupNode"
  | "generic";

/** The schema's rule messages, matched to their key and captured values. */
const issuePatterns: readonly {
  pattern: RegExp;
  key: GraphIssueKey;
  values: readonly string[];
}[] = [
  {
    pattern: /^Each node needs its own id\.$/,
    key: "duplicateNodeId",
    values: [],
  },
  {
    pattern: /^A workflow starts with a trigger\.$/,
    key: "noTrigger",
    values: [],
  },
  {
    pattern: /^Links may not loop back to an earlier node\.$/,
    key: "loop",
    values: [],
  },
  {
    pattern: /^Comments, groups and drawings need distinct ids\.$/,
    key: "annotationIds",
    values: [],
  },
  {
    pattern: /^Link (.+?) → (.+?): both nodes must exist\.$/,
    key: "missingNodes",
    values: ["from", "to"],
  },
  {
    pattern: /^Link (.+?) → (.+?) is there twice\.$/,
    key: "duplicateLink",
    values: ["from", "to"],
  },
  {
    pattern: /^(.+?) is a trigger: nothing may lead to it\.$/,
    key: "triggerTarget",
    values: ["to"],
  },
  {
    pattern:
      /^Link (.+?) → (.+?): set "branch" after an if node, only there\.$/,
    key: "branch",
    values: ["from", "to"],
  },
  {
    pattern:
      /^(.+?) brings outside content: link it to a quarantine node, not to (.+?)\.$/,
    key: "externalSource",
    values: ["from", "to"],
  },
  {
    pattern:
      /^(.+?): write the URL's https:\/\/host in full; \{\{ \}\} may only fill its path or query\.$/,
    key: "absoluteUrl",
    values: ["node"],
  },
  {
    pattern: /^(.+?) uses \{\{ (.+?)\.(.+?) \}\}: (.+?) must run before it\.$/,
    key: "referenceOrder",
    values: ["node", "from", "field", "before"],
  },
  {
    pattern: /^(.+?) reads (.+?) directly: only a quarantine node may\.$/,
    key: "referenceDirect",
    values: ["node", "from"],
  },
  {
    pattern: /^(.+?) uses \{\{ (.+?)\.(.+?) \}\}: (.+?) leaves (.+?)\.$/,
    key: "unknownOutput",
    values: ["node", "from", "field", "target", "known"],
  },
  {
    pattern: /^Group (.+?) names a missing node (.+?)\.$/,
    key: "missingGroupNode",
    values: ["group", "node"],
  },
  {
    pattern: /^Node (.+?) is in two groups\.$/,
    key: "duplicateGroupNode",
    values: ["node"],
  },
];

/** The key and values of one schema message; generic when nothing matches. */
export function graphIssue(message: string): GraphIssue {
  for (const entry of issuePatterns) {
    const match = entry.pattern.exec(message);
    if (match === null) continue;
    return {
      key: entry.key,
      values: Object.fromEntries(
        entry.values.map((name, index) => [name, match[index + 1] ?? ""]),
      ),
    };
  }
  return { key: "generic", values: {} };
}
