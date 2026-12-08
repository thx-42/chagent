import { projectPreviewSchema } from "@chagent/shared";
import { useMutation } from "@tanstack/react-query";
import { api } from "../../lib/api.ts";

const previewPath = (workspaceId: string, projectId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/preview`;

/** Opens a port of a running project in the preview relay (D-170). */
export function useProjectPreview(workspaceId: string, projectId: string) {
  return useMutation({
    mutationFn: (port: number) =>
      api(previewPath(workspaceId, projectId), projectPreviewSchema, {
        method: "POST",
        body: { port },
      }),
  });
}
