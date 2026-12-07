import { meSchema } from "@chagent/shared";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
  useParams,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { AgendaPage } from "./agenda/agenda-page.tsx";
import {
  AgentTalksPage,
  agentTalksSearchSchema,
} from "./agent-talks/agent-talks-page.tsx";
import { AgentEditPage } from "./agents/agent-edit-page.tsx";
import { agentSearchSchema } from "./agents/agent-tabs.tsx";
import { AgentsPage } from "./agents/agents-page.tsx";
import { AppLayout } from "./app-views/app-layout.tsx";
import { ThreadView, threadSearchSchema } from "./app-views/thread-view.tsx";
import { WorkspaceHome } from "./app-views/workspace-home.tsx";
import { artifactsRoute, publicArtifactRoute } from "./artifacts/routes.tsx";
import { authClient } from "./auth/client.ts";
import { tokenFromHash } from "./auth/hash-token.ts";
import { InstallPage } from "./auth/install-page.tsx";
import { LoginPage } from "./auth/login-page.tsx";
import { RecoveryPage } from "./auth/recovery-page.tsx";
import { BirthPage } from "./birth/birth-page.tsx";
import { BoardPage, boardSearchSchema } from "./board/board-page.tsx";
import { MessagesPage } from "./dms/messages-page.tsx";
import { api } from "./lib/api.ts";
import { LibraryPage, librarySearchSchema } from "./library/library-page.tsx";
import { AgentPage } from "./onboarding/agent-page.tsx";
import { ArrivalCard } from "./onboarding/arrival-card.tsx";
import { ProvidersPage } from "./onboarding/providers-page.tsx";
import { WorkspacePage } from "./onboarding/workspace-page.tsx";
import { TeamFrame, TeamOrgPage } from "./org/team-tabs.tsx";
import { SafePage } from "./safe/safe-page.tsx";
import { SettingsScreen } from "./settings/settings-screen.tsx";
import { meSearchSchema } from "./settings/settings-sections.ts";
import {
  WorkflowsPage,
  workflowsSearchSchema,
} from "./workflows/workflows-page.tsx";

function AgentDetailRoute() {
  const { agentId } = useParams({ strict: false });
  const { tab } = agentDetailRoute.useSearch();
  if (agentId === undefined) return null;
  return <AgentEditPage agentId={agentId} tab={tab ?? "profile"} />;
}

function ThreadRoute() {
  const { workspaceId, threadId } = useParams({ strict: false });
  if (workspaceId === undefined || threadId === undefined) return null;
  return (
    <>
      <ArrivalCard />
      <ThreadView workspaceId={workspaceId} threadId={threadId} />
    </>
  );
}

function AgentTalksRoute() {
  const { workspaceId } = useParams({ strict: false });
  const { thread } = agentTalksRoute.useSearch();
  if (workspaceId === undefined) return null;
  return (
    <TeamFrame workspaceId={workspaceId}>
      <AgentTalksPage workspaceId={workspaceId} thread={thread} />
    </TeamFrame>
  );
}

function LibraryRoute() {
  const { workspaceId } = useParams({ strict: false });
  const { tab, note, skill } = libraryRoute.useSearch();
  return workspaceId === undefined ? null : (
    <LibraryPage
      workspaceId={workspaceId}
      tab={tab ?? "notes"}
      note={note}
      skill={skill}
    />
  );
}

/** A page that needs only its workspace from the address. */
function inWorkspace(Page: (props: { workspaceId: string }) => ReactNode) {
  return function WorkspacePageRoute() {
    const { workspaceId } = useParams({ strict: false });
    return workspaceId === undefined ? null : (
      <Page workspaceId={workspaceId} />
    );
  };
}

/** A workspace page; its own search parameters, if any, it reads itself. */
function workspacePage<T extends string>(
  path: T,
  Page: (props: { workspaceId: string }) => ReactNode,
  search?: { parse: (value: unknown) => object },
) {
  return createRoute({
    getParentRoute: () => appRoute,
    path,
    ...(search && { validateSearch: (value) => search.parse(value) }),
    component: inWorkspace(Page),
  });
}

function WorkflowsRoute() {
  const { workspaceId } = useParams({ strict: false });
  const { id } = workflowsRoute.useSearch();
  if (workspaceId === undefined) return null;
  return <WorkflowsPage workspaceId={workspaceId} id={id} />;
}

const rootRoute = createRootRoute({ component: () => <Outlet /> });

/** Every app route requires a session; install, login and recovery do not. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app",
  beforeLoad: async () => {
    const session = await authClient.getSession();
    if (!session.data) throw redirect({ to: "/login" });
  },
  component: AppLayout,
});

const indexRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/",
  beforeLoad: async () => {
    const me = await api("/api/me", meSchema);
    const first = me.workspaces[0];
    if (first === undefined) throw redirect({ to: "/welcome" });
    throw redirect({
      to: "/w/$workspaceId",
      params: { workspaceId: first.id },
    });
  },
});

const workspaceRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/w/$workspaceId",
  component: inWorkspace(WorkspaceHome),
});

const threadRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/w/$workspaceId/t/$threadId",
  validateSearch: (search) => threadSearchSchema.parse(search),
  component: ThreadRoute,
});

const workflowsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/w/$workspaceId/workflows",
  validateSearch: (search) => workflowsSearchSchema.parse(search),
  component: WorkflowsRoute,
});

const agentTalksRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/w/$workspaceId/agent-talks",
  validateSearch: (search) => agentTalksSearchSchema.parse(search),
  component: AgentTalksRoute,
});

const libraryRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/w/$workspaceId/library",
  validateSearch: (search) => librarySearchSchema.parse(search),
  component: LibraryRoute,
});

const boardRoute = workspacePage(
  "/w/$workspaceId/tasks",
  BoardPage,
  boardSearchSchema,
);
const safeRoute = workspacePage("/w/$workspaceId/safe", SafePage);
const agendaRoute = workspacePage("/w/$workspaceId/agenda", AgendaPage);
const orgRoute = workspacePage("/w/$workspaceId/org", TeamOrgPage);

const messagesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/messages",
  component: MessagesPage,
});

const agentsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/agents",
  component: AgentsPage,
});

const agentDetailRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/agents/$agentId",
  validateSearch: (search) => agentSearchSchema.parse(search),
  component: AgentDetailRoute,
});

const settingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/settings",
  validateSearch: (search) => meSearchSchema.parse(search),
  component: SettingsScreen,
});

/** First-run screens: session required, but no app shell around them. */
const onboardingRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "onboarding",
  beforeLoad: async () => {
    const session = await authClient.getSession();
    if (!session.data) throw redirect({ to: "/login" });
  },
  component: () => <Outlet />,
});

const workspaceOnboardingRoute = createRoute({
  getParentRoute: () => onboardingRoute,
  path: "/welcome",
  component: WorkspacePage,
});

const providersRoute = createRoute({
  getParentRoute: () => onboardingRoute,
  path: "/welcome/$workspaceId/providers",
  component: ProvidersPage,
});

const agentRoute = createRoute({
  getParentRoute: () => onboardingRoute,
  path: "/welcome/$workspaceId/agent",
  component: AgentPage,
});

const birthRoute = createRoute({
  getParentRoute: () => onboardingRoute,
  path: "/welcome/$workspaceId/birth/$threadId",
  component: BirthPage,
});

const installationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/setup",
  component: () => <InstallPage token={tokenFromHash(window.location.hash)} />,
});

const recoveryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/recovery",
  component: () => <RecoveryPage token={tokenFromHash(window.location.hash)} />,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  component: LoginPage,
});

const routeTree = rootRoute.addChildren([
  appRoute.addChildren([
    indexRoute,
    workspaceRoute,
    threadRoute,
    workflowsRoute,
    agentTalksRoute,
    orgRoute,
    agendaRoute,
    boardRoute,
    libraryRoute,
    artifactsRoute(appRoute),
    safeRoute,
    messagesRoute,
    agentsRoute,
    agentDetailRoute,
    settingsRoute,
  ]),
  onboardingRoute.addChildren([
    workspaceOnboardingRoute,
    providersRoute,
    agentRoute,
    birthRoute,
  ]),
  publicArtifactRoute(rootRoute),
  installationRoute,
  recoveryRoute,
  loginRoute,
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
