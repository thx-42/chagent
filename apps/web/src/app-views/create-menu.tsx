import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ButtonMenu, type MenuEntry } from "./menu.tsx";
import { useSidebar } from "./queries.ts";
import { RoomDialog, type RoomDialogRequest } from "./room-dialog.tsx";

function PlusIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      fill="currentColor"
      className="size-5"
      aria-hidden="true"
    >
      <path d="M7 2h2v5h5v2H9v5H7V9H2V7h5V2Z" />
    </svg>
  );
}

/** The « + » of the sidebar: a thread, a room, an agent or a category. */
export function CreateMenu({ workspaceId }: { workspaceId: string }) {
  const [request, setRequest] = useState<RoomDialogRequest>();
  const navigate = useNavigate();
  const hasRoom = (useSidebar(workspaceId).data?.rooms.length ?? 0) > 0;
  const entries: MenuEntry[] = [
    {
      label: "Nouveau fil",
      disabled: !hasRoom,
      onSelect: () => setRequest({ kind: "thread" }),
    },
    {
      label: "Nouveau salon",
      onSelect: () => setRequest({ kind: "room", categoryId: null }),
    },
    {
      label: "Nouvel agent",
      onSelect: () =>
        void navigate({
          to: "/bienvenue/$workspaceId/agent",
          params: { workspaceId },
        }),
    },
    {
      label: "Nouvelle catégorie de salon",
      onSelect: () => setRequest({ kind: "category" }),
    },
  ];
  return (
    <>
      <ButtonMenu
        label="Créer"
        entries={entries}
        className="grid size-[var(--touch)] place-items-center rounded-sm text-muted hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <PlusIcon />
      </ButtonMenu>
      <RoomDialog
        workspaceId={workspaceId}
        request={request}
        onClose={() => setRequest(undefined)}
      />
    </>
  );
}
