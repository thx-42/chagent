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
import { UnreadStack, unreadAgentStack } from "./unread-stack.tsx";

const agents: AgentSummary[] = [
  {
    id: "a1",
    workspaceId: "maison",
    handle: "miso",
    name: "Miso",
    title: "",
    description: "Un chat agent",
    appearance: agentAppearanceSchema.parse({ hue: 24, pattern: "solid" }),
    provider: "deepseek",
    model: "deepseek-chat",
    busy: false,
  },
  {
    id: "a2",
    workspaceId: "maison",
    handle: "sushi",
    name: "Sushi",
    title: "",
    description: "Un autre chat",
    appearance: agentAppearanceSchema.parse({ hue: 200, pattern: "solid" }),
    provider: "deepseek",
    model: "deepseek-chat",
    busy: false,
  },
];

const dms: Dm[] = [
  {
    channelId: "c1",
    workspaceId: "maison",
    agentId: "a1",
    unread: 3,
    muted: false,
    threads: [
      { id: "t1", title: "Conversation", main: true, unread: 0 },
      { id: "t2", title: "Projet", main: true, unread: 3 },
    ],
  },
  {
    channelId: "c2",
    workspaceId: "boulot",
    agentId: "a2",
    unread: 0,
    muted: false,
    threads: [{ id: "t3", title: "Conversation", main: true, unread: 0 }],
  },
];

test("keeps only unread agents and points at their unread thread", () => {
  const stack = unreadAgentStack(dms, agents);
  expect(stack.map((entry) => entry.agent.id)).toEqual(["a1"]);
  expect(stack[0]).toMatchObject({
    workspaceId: "maison",
    threadId: "t2",
    unread: 3,
  });
  expect(unreadAgentStack(dms, [])).toEqual([]);
});

test("renders a round avatar link with the unread count", async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routeTree: createRootRoute({
      component: () => <UnreadStack entries={unreadAgentStack(dms, agents)} />,
    }),
  });
  await router.load();

  const html = renderToStaticMarkup(<RouterProvider router={router} />);

  expect(html).toContain('href="/w/maison/t/t2"');
  expect(html).toContain("Miso · messages non lus");
  expect(html).toContain("3 messages non lus");
  expect(html).toContain("rounded-full");
});

test("renders nothing when every private message is read", async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routeTree: createRootRoute({
      component: () => <UnreadStack entries={[]} />,
    }),
  });
  await router.load();

  const html = renderToStaticMarkup(<RouterProvider router={router} />);

  expect(html).not.toContain("Messages privés non lus");
});
