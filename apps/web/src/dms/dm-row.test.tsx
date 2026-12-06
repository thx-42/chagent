import type { AgentSummary, Dm } from "@chagent/shared";
import { agentAppearanceSchema } from "@chagent/shared";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { DmRow } from "./dm-row.tsx";

const dm: Dm = {
  channelId: "dm-1",
  workspaceId: "maison",
  agentId: "agent-1",
  unread: 4,
  muted: false,
  threads: [{ id: "thread-1", title: "Conversation", main: true, unread: 4 }],
};

const agent: AgentSummary = {
  id: "agent-1",
  workspaceId: "maison",
  handle: "miso",
  name: "Miso",
  title: "",
  description: "Un chat agent",
  appearance: agentAppearanceSchema.parse({ hue: 24, pattern: "solid" }),
  provider: "deepseek",
  model: "deepseek-chat",
  busy: false,
};

test("renders a private conversation row with its agent and unread badge", async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routeTree: createRootRoute({
      component: () => <DmRow dm={dm} agent={agent} workspaceName="Maison" />,
    }),
  });
  await router.load();

  const html = renderToStaticMarkup(<RouterProvider router={router} />);

  expect(html).toContain("Miso");
  expect(html).toContain("@miso");
  expect(html).toContain('href="/w/maison/t/thread-1"');
  expect(html).toContain("4 messages non lus");
});
