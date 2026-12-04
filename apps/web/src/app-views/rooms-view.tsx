import type { Sidebar, Workspace } from "@chagent/shared";
import { Link, useNavigate } from "@tanstack/react-router";
import { MembersList } from "./members-list.tsx";

const linkClass =
  "flex min-h-[var(--touch)] items-center rounded-md px-2 py-1.5 text-sm hover:bg-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

const selectClass =
  "min-h-[var(--touch)] w-full rounded-md border border-line bg-sunken px-3 text-md text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

export function RoomsView({
  workspaces,
  workspaceId,
  sidebar,
}: {
  workspaces: readonly Workspace[];
  workspaceId: string;
  sidebar: Sidebar | undefined;
}) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <label
        htmlFor="workspace-picker"
        className="flex flex-col gap-1 text-sm font-semibold"
      >
        Workspace
        <select
          id="workspace-picker"
          value={workspaceId}
          onChange={(event) =>
            navigate({
              to: "/w/$workspaceId",
              params: { workspaceId: event.target.value },
            })
          }
          className={selectClass}
        >
          {workspaces.map((workspace) => (
            <option key={workspace.id} value={workspace.id}>
              {workspace.name}
            </option>
          ))}
        </select>
      </label>
      <nav aria-label="Salons et fils">
        <h2 className="px-2 text-xs font-semibold uppercase tracking-wide text-muted">
          Salons
        </h2>
        {sidebar === undefined ? (
          <p className="mt-3 px-2 text-sm text-muted">Chargement…</p>
        ) : (
          <ul className="mt-1 flex flex-col gap-1">
            {sidebar.rooms.map((room) => (
              <li key={room.id}>
                <span className="block px-2 py-1.5 text-sm font-semibold">
                  # {room.name ?? "sans nom"}
                </span>
                <ul className="flex flex-col gap-0.5 pl-4">
                  {room.threads.map((thread) => (
                    <li key={thread.id}>
                      <Link
                        to="/w/$workspaceId/t/$threadId"
                        params={{ workspaceId, threadId: thread.id }}
                        className={linkClass}
                      >
                        <span className="truncate">{thread.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </nav>
      <MembersList members={sidebar?.members ?? []} workspaceId={workspaceId} />
    </div>
  );
}
