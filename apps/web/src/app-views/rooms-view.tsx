import type { Sidebar, Workspace } from "@chagent/shared";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AddWorkspace } from "./add-workspace.tsx";
import { MembersList } from "./members-list.tsx";
import { RoomGroups } from "./room-groups.tsx";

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
  const { t } = useTranslation("rooms");
  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <div className="flex items-end gap-2">
        <label
          htmlFor="workspace-picker"
          className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-semibold"
        >
          {t("workspacePicker.label")}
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
        <AddWorkspace className="grid size-[var(--touch)] flex-none place-items-center rounded-md border border-dashed border-muted text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" />
      </div>
      <nav aria-label={t("navLabel")}>
        <RoomGroups workspaceId={workspaceId} sidebar={sidebar} />
      </nav>
      <MembersList members={sidebar?.members ?? []} workspaceId={workspaceId} />
    </div>
  );
}
