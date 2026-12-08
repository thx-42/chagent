import {
  type ProjectFile,
  projectFileSchema,
  projectSearchSchema,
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

/** One file as it is on disk now. */
export function readProjectFile(
  workspaceId: string,
  projectId: string,
  path: string,
): Promise<ProjectFile> {
  return api(contentUrl(workspaceId, projectId, path), projectFileSchema);
}

/**
 * One file as last read. The editor owns it afterwards: it is never refetched,
 * an agent's write is read back by `readProjectFile`.
 */
export function useProjectFile(
  workspaceId: string,
  projectId: string,
  path: string,
) {
  return useQuery({
    queryKey: ["project-file", workspaceId, projectId, path],
    queryFn: () => readProjectFile(workspaceId, projectId, path),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}

/** A search in the running project's files; nothing is asked for an empty query. */
export function useProjectSearch(
  workspaceId: string,
  projectId: string,
  query: string,
  options: { caseSensitive: boolean; regex: boolean },
) {
  const flags = `case=${options.caseSensitive ? 1 : 0}&regex=${options.regex ? 1 : 0}`;
  return useQuery({
    queryKey: ["project-search", workspaceId, projectId, query, flags],
    queryFn: () =>
      api(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/search?q=${encodeURIComponent(query)}&${flags}`,
        projectSearchSchema,
      ),
    enabled: query.length > 0,
    staleTime: 0,
    gcTime: 60_000,
    retry: false,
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
