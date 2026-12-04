import { meSchema } from "@chagent/shared";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
  useParams,
} from "@tanstack/react-router";
import { AgentEditPage } from "./agents/agent-edit-page.tsx";
import { agentSearchSchema } from "./agents/agent-tabs.tsx";
import { AgentsPage } from "./agents/agents-page.tsx";
import { AppLayout } from "./app-views/app-layout.tsx";
import { ThreadView, threadSearchSchema } from "./app-views/thread-view.tsx";
import { WorkspaceHome } from "./app-views/workspace-home.tsx";
import { authClient } from "./auth/client.ts";
import { tokenFromHash } from "./auth/hash-token.ts";
import { InstallPage } from "./auth/install-page.tsx";
import { LoginPage } from "./auth/login-page.tsx";
import { RecoveryPage } from "./auth/recovery-page.tsx";
import { BirthPage } from "./birth/birth-page.tsx";
import { MessagesPage } from "./dms/messages-page.tsx";
import { api } from "./lib/api.ts";
import { AgentPage } from "./onboarding/agent-page.tsx";
import { ArrivalCard } from "./onboarding/arrival-card.tsx";
import { ProvidersPage } from "./onboarding/providers-page.tsx";
import { WorkspacePage } from "./onboarding/workspace-page.tsx";
import { SettingsScreen } from "./settings/settings-screen.tsx";
import { meSearchSchema } from "./settings/settings-sections.ts";

function AgentDetailRoute() {
  const { agentId } = useParams({ strict: false });
  const { onglet } = agentDetailRoute.useSearch();
  if (agentId === undefined) return null;
  return <AgentEditPage agentId={agentId} tab={onglet ?? "profil"} />;
}

function WorkspaceHomeRoute() {
  const { workspaceId } = useParams({ strict: false });
  if (workspaceId === undefined) return null;
  return <WorkspaceHome workspaceId={workspaceId} />;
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

const rootRoute = createRootRoute({ component: () => <Outlet /> });

/** Every app route requires a session; install, login and recovery do not. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app",
  beforeLoad: async () => {
    const session = await authClient.getSession();
    if (!session.data) throw redirect({ to: "/connexion" });
  },
  component: AppLayout,
});

const indexRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/",
  beforeLoad: async () => {
    const me = await api("/api/me", meSchema);
    const first = me.workspaces[0];
    if (first === undefined) throw redirect({ to: "/bienvenue" });
    throw redirect({
      to: "/w/$workspaceId",
      params: { workspaceId: first.id },
    });
  },
});

const workspaceRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/w/$workspaceId",
  component: WorkspaceHomeRoute,
});

const threadRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/w/$workspaceId/t/$threadId",
  validateSearch: (search) => threadSearchSchema.parse(search),
  component: ThreadRoute,
});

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

const moiRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/moi",
  validateSearch: (search) => meSearchSchema.parse(search),
  component: SettingsScreen,
});

/** First-run screens: session required, but no app shell around them. */
const onboardingRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "onboarding",
  beforeLoad: async () => {
    const session = await authClient.getSession();
    if (!session.data) throw redirect({ to: "/connexion" });
  },
  component: () => <Outlet />,
});

const workspaceOnboardingRoute = createRoute({
  getParentRoute: () => onboardingRoute,
  path: "/bienvenue",
  component: WorkspacePage,
});

const providersRoute = createRoute({
  getParentRoute: () => onboardingRoute,
  path: "/bienvenue/$workspaceId/fournisseurs",
  component: ProvidersPage,
});

const agentRoute = createRoute({
  getParentRoute: () => onboardingRoute,
  path: "/bienvenue/$workspaceId/agent",
  component: AgentPage,
});

const birthRoute = createRoute({
  getParentRoute: () => onboardingRoute,
  path: "/bienvenue/$workspaceId/naissance/$threadId",
  component: BirthPage,
});

const installationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/installation",
  component: () => <InstallPage token={tokenFromHash(window.location.hash)} />,
});

const recoveryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/recuperation",
  component: () => <RecoveryPage token={tokenFromHash(window.location.hash)} />,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/connexion",
  component: LoginPage,
});

const routeTree = rootRoute.addChildren([
  appRoute.addChildren([
    indexRoute,
    workspaceRoute,
    threadRoute,
    messagesRoute,
    agentsRoute,
    agentDetailRoute,
    moiRoute,
  ]),
  onboardingRoute.addChildren([
    workspaceOnboardingRoute,
    providersRoute,
    agentRoute,
    birthRoute,
  ]),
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
