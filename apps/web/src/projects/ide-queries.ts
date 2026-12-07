import {
  type ProjectFile,
  projectFileSchema,
  projectTreeSchema,
  type SavedProjectFile,
  savedProjectFileSchema,
} from "@chagent/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

const base = (workspaceId: string, projectId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/files`;

const contentUrl = (workspaceId: string, projectId: string, path: string) =>
  `${base(workspaceId, projectId)}/content?path=${encodeURIComponent(path)}`;

/** The project's files; only a running project answers. */
export function useProjectTree(
  workspaceId: string,
  projectId: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["project-tree", workspaceId, projectId],
    queryFn: () => api(base(workspaceId, projectId), projectTreeSchema),
    enabled,
  });
}

/** One file as last read. The editor owns it afterwards: it is never refetched. */
export function useProjectFile(
  workspaceId: string,
  projectId: string,
  path: string,
) {
  return useQuery({
    queryKey: ["project-file", workspaceId, projectId, path],
    queryFn: (): Promise<ProjectFile> =>
      api(contentUrl(workspaceId, projectId, path), projectFileSchema),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}

export function saveProjectFile(
  workspaceId: string,
  projectId: string,
  path: string,
  body: { content: string; baseVersion: string },
): Promise<SavedProjectFile> {
  return api(contentUrl(workspaceId, projectId, path), savedProjectFileSchema, {
    method: "PUT",
    body,
  });
}
