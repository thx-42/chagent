import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";
import { HealthStatus } from "./app.tsx";
import { AppShell } from "./shell/app-shell.tsx";
import { Rail } from "./shell/rail.tsx";
import { TabBar } from "./shell/tab-bar.tsx";

function RoomsSidebar() {
  return (
    <div className="flex flex-col bg-bg">
      <header className="border-b border-line p-4">
        <h2 className="text-xl font-bold">chagent</h2>
      </header>
      <nav aria-label="Salons et fils" className="p-3">
        <h3 className="px-2 text-xs font-semibold uppercase tracking-wide text-muted">
          Salons
        </h3>
        <p className="mt-3 px-2 text-sm text-muted">
          Aucun salon pour l’instant. Les salons et leurs fils apparaîtront ici
          une fois le serveur branché.
        </p>
      </nav>
    </div>
  );
}

function MembersList() {
  return (
    <div className="p-4">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
        Membres
      </h2>
      <p className="mt-3 text-sm text-muted">
        Les humains et les agents du workspace apparaîtront ici.
      </p>
    </div>
  );
}

function EmptyPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <section className="flex flex-1 items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted">{description}</p>
      </div>
    </section>
  );
}

function RoomsPage() {
  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <div>
        <h1 className="text-xl font-semibold">Salons</h1>
        <p className="mt-1 text-sm text-muted">
          Les salons et leurs fils apparaîtront ici une fois le serveur branché.
        </p>
      </div>
      <HealthStatus />
    </div>
  );
}

function MessagesPage() {
  return (
    <EmptyPage
      title="Messages"
      description="Les messages privés avec vos agents apparaîtront ici."
    />
  );
}

function AgentsPage() {
  return (
    <EmptyPage
      title="Agents"
      description="Tous vos agents, tous workspaces confondus, apparaîtront ici."
    />
  );
}

function MePage() {
  return (
    <EmptyPage
      title="Moi"
      description="Votre profil et vos paramètres apparaîtront ici."
    />
  );
}

function RootLayout() {
  return (
    <AppShell
      rail={<Rail workspaces={[]} />}
      sidebar={<RoomsSidebar />}
      main={<Outlet />}
      members={<MembersList />}
      tabBar={<TabBar />}
    />
  );
}

const rootRoute = createRootRoute({ component: RootLayout });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: RoomsPage,
});

const messagesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/messages",
  component: MessagesPage,
});

const agentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/agents",
  component: AgentsPage,
});

const moiRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/moi",
  component: MePage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  messagesRoute,
  agentsRoute,
  moiRoute,
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
