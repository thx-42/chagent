import type { AgentSummary, Dm } from "@chagent/shared";
import {
  createThreadSchema,
  type Sidebar,
  threadSchema,
} from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { DmSidebarSection } from "../dms/dm-sidebar-section.tsx";
import { api } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";

const linkClass =
  "block truncate rounded-md px-2 py-1.5 text-sm hover:bg-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const activeLinkClass = "bg-accent-soft text-accent";

function ThreadLinks({
  workspaceId,
  room,
}: {
  workspaceId: string;
  room: Sidebar["rooms"][number];
}) {
  return (
    <ul className="mt-1 flex flex-col gap-0.5 pl-4">
      {room.threads.map((thread) => (
        <li key={thread.id}>
          <Link
            to="/w/$workspaceId/t/$threadId"
            params={{ workspaceId, threadId: thread.id }}
            className={linkClass}
            activeProps={{ className: activeLinkClass }}
          >
            {thread.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function NewThreadForm({
  workspaceId,
  roomId,
}: {
  workspaceId: string;
  roomId: string;
}) {
  const [title, setTitle] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (value: string) =>
      api(`/api/channels/${encodeURIComponent(roomId)}/threads`, threadSchema, {
        body: createThreadSchema.parse({ title: value }),
      }),
    onSuccess: async (thread) => {
      setTitle("");
      await queryClient.invalidateQueries({
        queryKey: ["sidebar", workspaceId],
      });
      await navigate({
        to: "/w/$workspaceId/t/$threadId",
        params: { workspaceId, threadId: thread.id },
      });
    },
  });

  return (
    <form
      className="flex flex-col gap-2 border-t border-line p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (title.trim() !== "") mutation.mutate(title);
      }}
    >
      <label
        htmlFor="new-thread-title"
        className="text-xs font-semibold uppercase tracking-wide text-muted"
      >
        Nouveau fil
      </label>
      <Input
        id="new-thread-title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={120}
        placeholder="Titre du fil"
        autoComplete="off"
        className="font-normal"
      />
      <Button
        type="submit"
        variant="secondary"
        disabled={mutation.isPending || title.trim() === ""}
      >
        {mutation.isPending ? "Création…" : "Créer le fil"}
      </Button>
      {mutation.error === null ? null : (
        <p role="alert" className="text-xs text-danger">
          {mutation.error.message}
        </p>
      )}
    </form>
  );
}

export function WorkspaceSidebar({
  workspaceId,
  workspaceName,
  sidebar,
  dms,
  agents,
}: {
  workspaceId: string;
  workspaceName: string;
  sidebar: Sidebar | undefined;
  dms: readonly Dm[];
  agents: readonly AgentSummary[];
}) {
  const firstRoom = sidebar?.rooms[0];
  return (
    <div className="flex min-h-full flex-col bg-bg">
      <header className="flex-none border-b border-line p-4">
        <h2 className="truncate text-xl font-bold">{workspaceName}</h2>
      </header>
      <nav aria-label="Salons et fils" className="flex-1 p-3">
        <h3 className="px-2 text-xs font-semibold uppercase tracking-wide text-muted">
          Salons
        </h3>
        {sidebar === undefined ? (
          <p className="mt-3 px-2 text-sm text-muted">Chargement…</p>
        ) : sidebar.rooms.length === 0 ? (
          <p className="mt-3 px-2 text-sm text-muted">
            Aucun salon pour l’instant.
          </p>
        ) : (
          <ul className="mt-1 flex flex-col gap-1">
            {sidebar.rooms.map((room) => (
              <li key={room.id}>
                <Link
                  to="/w/$workspaceId"
                  params={{ workspaceId }}
                  className={linkClass}
                >
                  # {room.name ?? "sans nom"}
                </Link>
                <ThreadLinks workspaceId={workspaceId} room={room} />
              </li>
            ))}
          </ul>
        )}
        <DmSidebarSection dms={dms} agents={agents} workspaceId={workspaceId} />
      </nav>
      {firstRoom === undefined ? null : (
        <NewThreadForm workspaceId={workspaceId} roomId={firstRoom.id} />
      )}
    </div>
  );
}
