import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ButtonMenu, type MenuEntry } from "./menu.tsx";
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

/** The "+" of the sidebar: a room, an agent or a category. */
export function CreateMenu({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("rooms");
  const [request, setRequest] = useState<RoomDialogRequest>();
  const navigate = useNavigate();
  const entries: MenuEntry[] = [
    {
      label: t("createMenu.room"),
      onSelect: () => setRequest({ kind: "room", categoryId: null }),
    },
    {
      label: t("createMenu.agent"),
      onSelect: () =>
        void navigate({
          to: "/welcome/$workspaceId/agent",
          params: { workspaceId },
        }),
    },
    {
      label: t("createMenu.category"),
      onSelect: () => setRequest({ kind: "category" }),
    },
  ];
  return (
    <>
      <ButtonMenu
        label={t("createMenu.label")}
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
