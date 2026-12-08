import type { SidebarMember } from "@chagent/shared";
import { useArtifacts } from "../artifacts/queries.ts";
import { useCardIndex } from "../board/board-queries.ts";
import { useOrg } from "../org/org-queries.ts";
import { useProjects } from "../projects/queries.ts";
import { useCodeMode } from "../settings/features-queries.ts";
import type { SuggestSource } from "./mention-menu.tsx";
import { useWorkspaceFiles } from "./uploads.ts";

/** Everything the @ and # menus can name in a workspace, and its files. */
export function useSuggestSource(
  workspaceId: string,
  present: readonly SidebarMember[],
) {
  const files = useWorkspaceFiles(workspaceId).data;
  const groups = useOrg(workspaceId).data?.groups;
  const artifacts = useArtifacts(workspaceId).data?.artifacts;
  const cards = useCardIndex(workspaceId).data?.cards;
  // Without the code mode, # offers no project (D-184).
  const code = useCodeMode(workspaceId);
  const projects = useProjects(workspaceId).data?.projects;
  const source: SuggestSource = {
    workspaceId,
    members: present,
    files: files ?? [],
    groups,
    artifacts: artifacts ?? [],
    cards: cards ?? [],
    projects: code ? (projects ?? []) : [],
  };
  return { files, source };
}
