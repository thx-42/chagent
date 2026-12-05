import {
  type SaveSkill,
  saveSkillSchema,
  skillDetailSchema,
  skillSchema,
  skillsSchema,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiVoid } from "../lib/api.ts";

type SkillInput = SaveSkill & { name: string };

function skillsPath(workspaceId: string): string {
  return `/api/workspaces/${encodeURIComponent(workspaceId)}/skills`;
}

function skillPath(workspaceId: string, name: string): string {
  return `${skillsPath(workspaceId)}/${encodeURIComponent(name)}`;
}

/** The workspace's skills, as listed in the settings. */
export function useSkills(workspaceId: string, enabled = true) {
  return useQuery({
    queryKey: ["skills", workspaceId],
    enabled,
    queryFn: () => api(skillsPath(workspaceId), skillsSchema),
    select: (data) => data.skills,
  });
}

/** One skill with its Markdown body and files; disabled while creating. */
export function useSkill(workspaceId: string, name: string | null) {
  return useQuery({
    queryKey: ["skill", workspaceId, name],
    queryFn: () => api(skillPath(workspaceId, name ?? ""), skillDetailSchema),
    enabled: name !== null,
  });
}

/** Creates or replaces a skill, then reloads the lists that show it. */
export function useSaveSkill(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ name, ...body }: SkillInput) =>
      api(skillPath(workspaceId, name), skillSchema, {
        method: "PUT",
        body: saveSkillSchema.parse(body),
      }),
    onSuccess: async (skill) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["skills", workspaceId] }),
        queryClient.invalidateQueries({
          queryKey: ["skill", workspaceId, skill.name],
        }),
      ]);
    },
  });
}

/** Deletes a skill, then reloads the workspace's list. */
export function useDeleteSkill(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => apiVoid(skillPath(workspaceId, name)),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["skills", workspaceId] }),
  });
}
