import {
  type CreateProjectSession,
  type ProjectSession,
  projectSessionSchema,
  z,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

const listSchema = z.object({ sessions: z.array(projectSessionSchema) });

const base = (workspaceId: string, projectId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/sessions`;

const key = (workspaceId: string, projectId: string) => [
  "project-sessions",
  workspaceId,
  projectId,
];

/** A project's sessions, newest first (D-172); polled slowly so a finished one shows. */
export function useProjectSessions(workspaceId: string, projectId: string) {
  return useQuery({
    queryKey: key(workspaceId, projectId),
    queryFn: async () =>
      (await api(base(workspaceId, projectId), listSchema)).sessions,
    refetchInterval: 20_000,
  });
}

/** Opens a session; the list refreshes and the new one is the answer. */
export function useCreateSession(workspaceId: string, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateProjectSession) =>
      api(base(workspaceId, projectId), projectSessionSchema, {
        method: "POST",
        body,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: key(workspaceId, projectId) }),
  });
}

/** /new inside a session: another one with the same settings (D-184). */
export function useNextSession(workspaceId: string, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (from: ProjectSession) =>
      api(
        `${base(workspaceId, projectId)}/${from.id}/next`,
        projectSessionSchema,
        {
          method: "POST",
          body: {},
        },
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: key(workspaceId, projectId) }),
  });
}
