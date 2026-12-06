import { type Canvas, canvasSchema, z } from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

const commentSchema = z.object({
  id: z.string(),
  board: z.string(),
  x: z.number(),
  y: z.number(),
  text: z.string(),
  version: z.number(),
  settled: z.boolean(),
  createdAt: z.number(),
});
export type DesignComment = z.infer<typeof commentSchema>;

/** A design's index, read from its own files like its boards. */
export function useCanvas(contentUrl: string) {
  return useQuery({
    queryKey: ["canvas", contentUrl],
    queryFn: async (): Promise<Canvas> => {
      const response = await fetch(`${contentUrl}canvas.json`);
      if (!response.ok) throw new Error(`canvas.json: ${response.status}`);
      return canvasSchema.parse(await response.json());
    },
  });
}

const path = (id: string) =>
  `/api/artifacts/${encodeURIComponent(id)}/comments`;

export function useComments(id: string, enabled: boolean) {
  return useQuery({
    queryKey: ["artifact-comments", id],
    enabled,
    queryFn: () =>
      api(path(id), z.object({ comments: z.array(commentSchema) })),
  });
}

export type NewComment = {
  board: string;
  boardTitle: string;
  x: number;
  y: number;
  text: string;
};

export function useAddComment(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (comment: NewComment) =>
      api(path(id), z.object({ id: z.string() }), { body: comment }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["artifact-comments", id] }),
  });
}
