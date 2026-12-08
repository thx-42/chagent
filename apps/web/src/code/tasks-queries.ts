import { projectTasksSchema } from "@chagent/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

/** The actions of the project's `mise.toml`, to run from the terminal (D-182). */
export function useProjectTasks(
  workspaceId: string,
  projectId: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["project-tasks", workspaceId, projectId],
    queryFn: async () =>
      (
        await api(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/tasks`,
          projectTasksSchema,
        )
      ).tasks,
    enabled,
    staleTime: 30_000,
  });
}
