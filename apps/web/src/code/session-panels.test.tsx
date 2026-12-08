// @vitest-environment happy-dom
import type { ProjectSession } from "@chagent/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import { SessionPanels } from "./session-panels.tsx";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

afterEach(() => {
  document.body.replaceChildren();
});

const session: ProjectSession = {
  id: "s1",
  projectId: "p1",
  threadId: "t1",
  agentMemberId: "m1",
  title: "Créneaux",
  branch: "session/creneaux-s1",
  baseBranch: "main",
  path: "/workspace/.chagent/sessions/s1",
  state: "closed",
  responder: { kind: "agent" },
  mode: "edits",
  activity: "idle",
  cardId: null,
  createdAt: "2026-12-08T10:00:00.000Z",
};

function tabs(phone: boolean, withSession = true): string[] {
  const root = document.createElement("div");
  document.body.append(root);
  act(() => {
    createRoot(root).render(
      <QueryClientProvider client={new QueryClient()}>
        <SessionPanels
          workspaceId="w1"
          projectId="p1"
          session={withSession ? session : undefined}
          running={false}
          phone={phone}
          onElement={() => undefined}
        />
      </QueryClientProvider>,
    );
  });
  return [...root.querySelectorAll(".seg button")].map(
    (b) => b.textContent ?? "",
  );
}

test("a desktop offers the review, the page, VS Code and the terminal; a phone only the first two", () => {
  expect(tabs(false)).toEqual(["Diff", "Aperçu", "VS Code", "Terminal"]);
  document.body.replaceChildren();
  expect(tabs(true)).toEqual(["Diff", "Aperçu"]);
});

test("the project's own conversation has nothing to review: no Diff tab", () => {
  expect(tabs(false, false)).toEqual(["Aperçu", "VS Code", "Terminal"]);
  document.body.replaceChildren();
  expect(tabs(true, false)).toEqual(["Aperçu"]);
});
