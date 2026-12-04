import type { Run } from "@chagent/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { MessageList } from "./message-list.tsx";

function run(patch: Partial<Run>): Run {
  return {
    id: "r1",
    agentMemberId: "a1",
    status: "interrupted",
    model: "demo",
    error: null,
    usage: null,
    startedAt: "2026-12-04T10:00:00.000Z",
    text: "",
    ...patch,
  };
}

const partial = {
  id: "m1",
  authorMemberId: "a1",
  bodyMd: "Je commence",
  runId: "r1",
  card: null,
  mentions: { members: [], files: [], skills: [] },
  createdAt: "2026-12-04T10:00:01.000Z",
};

function render(runs: Run[]) {
  return renderToStaticMarkup(
    <MessageList
      messages={[partial]}
      runs={runs}
      members={[]}
      onRetry={async () => undefined}
    />,
  );
}

test("offers another turn under a partial interrupted answer", () => {
  const html = render([run({})]);
  expect(html).toContain("Je commence");
  expect(html).toContain("interrompue par un redémarrage");
  expect(html).toContain("Relancer un tour");
});

test("stops offering it once a later run exists", () => {
  const html = render([run({}), run({ id: "r2", status: "done" })]);
  expect(html).not.toContain("Relancer un tour");
});

test("keeps only the question in the message, not its answers", () => {
  const card = {
    kind: "choices" as const,
    question: "Quel pelage ?",
    options: ["Turquoise"],
    multiple: false,
  };
  const html = renderToStaticMarkup(
    <MessageList
      messages={[{ ...partial, card }]}
      runs={[]}
      members={[]}
      onRetry={async () => undefined}
    />,
  );
  expect(html).toContain("Quel pelage ?");
  expect(html).not.toContain("Turquoise");
});

test("writes the text in progress under what the run already posted", () => {
  const html = render([run({ status: "running", text: "Et maintenant" })]);
  expect(html.indexOf("Je commence")).toBeLessThan(
    html.indexOf("Et maintenant"),
  );
});
