import type { Sidebar, Workspace } from "@felis/shared";
import { useNavigate } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { SpaceLinks } from "../workflows/space-links.tsx";
import { AddWorkspace } from "./add-workspace.tsx";
import { CreateMenu } from "./create-menu.tsx";
import { MembersList } from "./members-list.tsx";
import { RoomGroups } from "./room-groups.tsx";

const selectClass = "input min-h-[var(--touch)] text-md font-semibold";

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
  const color = workspaces.find(
    (workspace) => workspace.id === workspaceId,
  )?.color;
  return (
    <div className="flex flex-1 flex-col">
      <div
        className="ws-tint flex items-end gap-2 border-b border-line px-4 py-4"
        style={color === undefined ? {} : ({ "--ws": color } as CSSProperties)}
      >
        <label
          htmlFor="workspace-picker"
          className="eyebrow flex min-w-0 flex-1 flex-col gap-1"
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
        <CreateMenu workspaceId={workspaceId} />
        <AddWorkspace className="icon-btn !size-[var(--touch)] flex-none text-accent" />
      </div>
      <nav aria-label={t("navLabel")} className="flex flex-col gap-4 px-3 pt-4">
        <SpaceLinks workspaceId={workspaceId} />
        <RoomGroups workspaceId={workspaceId} sidebar={sidebar} />
      </nav>
      <div className="px-3 pb-4">
        <MembersList
          members={sidebar?.members ?? []}
          workspaceId={workspaceId}
        />
      </div>
    </div>
  );
}
