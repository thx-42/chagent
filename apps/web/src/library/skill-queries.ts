import {
  restoreSkillSchema,
  type SaveSkill,
  saveSkillSchema,
  skillHistorySchema,
  skillListSchema,
  skillSchema,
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

/** The lists, the open skill and its history all follow one edit. */
function useRefreshSkills(workspaceId: string) {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["skills", workspaceId] }),
      queryClient.invalidateQueries({ queryKey: ["skill", workspaceId] }),
      queryClient.invalidateQueries({
        queryKey: ["skillHistory", workspaceId],
      }),
    ]);
  };
}

/**
 * The workspace's skills with their author, last edit and uses. Agents write
 * skills too, so the list refreshes while it is shown.
 */
export function useSkillList(workspaceId: string, enabled = true) {
  return useQuery({
    queryKey: ["skills", workspaceId],
    enabled,
    queryFn: () => api(skillsPath(workspaceId), skillListSchema),
    select: (data) => data.skills,
    refetchInterval: 15_000,
  });
}

/** One skill with its Markdown body; disabled while creating. */
export function useSkill(workspaceId: string, name: string | null) {
  return useQuery({
    queryKey: ["skill", workspaceId, name],
    queryFn: () => api(skillPath(workspaceId, name ?? ""), skillSchema),
    enabled: name !== null,
  });
}

/** The latest revisions of one skill, newest first. */
export function useSkillHistory(workspaceId: string, name: string | null) {
  return useQuery({
    queryKey: ["skillHistory", workspaceId, name],
    queryFn: () =>
      api(`${skillPath(workspaceId, name ?? "")}/history`, skillHistorySchema),
    enabled: name !== null,
    select: (data) => data.revisions,
  });
}

/** Creates or replaces a skill, then reloads everything that shows it. */
export function useSaveSkill(workspaceId: string) {
  const refresh = useRefreshSkills(workspaceId);
  return useMutation({
    mutationFn: ({ name, ...body }: SkillInput) =>
      api(skillPath(workspaceId, name), skillSchema, {
        method: "PUT",
        body: saveSkillSchema.parse(body),
      }),
    onSuccess: refresh,
  });
}

/** Deletes a skill, then reloads everything that showed it. */
export function useDeleteSkill(workspaceId: string) {
  const refresh = useRefreshSkills(workspaceId);
  return useMutation({
    mutationFn: (name: string) => apiVoid(skillPath(workspaceId, name)),
    onSuccess: refresh,
  });
}

/** Brings back an earlier revision, recorded as a restore. */
export function useRestoreSkill(workspaceId: string, name: string) {
  const refresh = useRefreshSkills(workspaceId);
  return useMutation({
    mutationFn: (revisionId: string) =>
      api(`${skillPath(workspaceId, name)}/restore`, skillSchema, {
        method: "POST",
        body: restoreSkillSchema.parse({ revisionId }),
      }),
    onSuccess: refresh,
  });
}
