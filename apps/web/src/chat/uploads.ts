import { type Upload, uploadSchema, uploadsSchema } from "@chagent/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiBinary } from "../lib/api.ts";

export const filesKey = (workspaceId: string) => ["files", workspaceId];

/** The workspace's files, latest first: names for chips and for #. */
export function useWorkspaceFiles(workspaceId: string) {
  return useQuery({
    queryKey: filesKey(workspaceId),
    queryFn: async () =>
      (
        await api(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/files`,
          uploadsSchema,
        )
      ).files,
  });
}

/** Sends one file in a thread; the server checks its size and type. */
export function useUploadFile(workspaceId: string, threadId: string) {
  const queryClient = useQueryClient();
  return async (file: File): Promise<Upload> => {
    const sent = await apiBinary(
      `/api/threads/${encodeURIComponent(threadId)}/files`,
      uploadSchema,
      {
        method: "POST",
        body: file,
        contentType: file.type || "application/octet-stream",
        headers: { "x-file-name": encodeURIComponent(file.name) },
      },
    );
    await queryClient.invalidateQueries({ queryKey: filesKey(workspaceId) });
    return sent;
  };
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}
