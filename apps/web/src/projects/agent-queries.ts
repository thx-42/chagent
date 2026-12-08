import {
  agentEditsSchema,
  type ProjectAgentRight,
  projectAgentRightsSchema,
  projectThreadSchema,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

/** An agent's writes are polled this often while the IDE shows a running project. */
const editsEveryMs = 2000;

const base = (workspaceId: string, projectId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}`;

const rightsKey = (workspaceId: string, projectId: string) => [
  "project-agents",
  workspaceId,
  projectId,
];

/** Every agent of the workspace and its right on the project (D-141). */
export function useProjectAgentRights(workspaceId: string, projectId: string) {
  return useQuery({
    queryKey: rightsKey(workspaceId, projectId),
    queryFn: () =>
      api(`${base(workspaceId, projectId)}/agents`, projectAgentRightsSchema),
  });
}

/** Gives an agent a right on the project at once; the answer is the new list. */
export function useSetProjectAgentRight(
  workspaceId: string,
  projectId: string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { agentId: string; right: ProjectAgentRight }) =>
      api(
        `${base(workspaceId, projectId)}/agents/${encodeURIComponent(input.agentId)}`,
        projectAgentRightsSchema,
        { method: "PUT", body: { right: input.right } },
      ),
    onSuccess: (rights) =>
      queryClient.setQueryData(rightsKey(workspaceId, projectId), rights),
  });
}

/** The agents' last writes in the project, every 2 s while the window is visible. */
export function useAgentEdits(
  workspaceId: string,
  projectId: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["project-agent-edits", workspaceId, projectId],
    queryFn: () =>
      api(`${base(workspaceId, projectId)}/agent-edits`, agentEditsSchema),
    enabled,
    refetchInterval: editsEveryMs,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

/** The project's conversation (D-141): opened on the server at its first reading. */
export function useProjectThread(workspaceId: string, projectId: string) {
  return useQuery({
    queryKey: ["project-thread", workspaceId, projectId],
    queryFn: () =>
      api(`${base(workspaceId, projectId)}/thread`, projectThreadSchema, {
        method: "POST",
        body: {},
      }),
    staleTime: Number.POSITIVE_INFINITY,
  });
}
