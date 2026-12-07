import {
  type GitCheckout,
  gitBranchesSchema,
  gitDiffSchema,
  gitLogSchema,
  gitStatusSchema,
  z,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../lib/api.ts";

const statusEveryMs = 5000;
const historyLimit = 200;
const okSchema = z.object({ ok: z.literal(true) });
const commitSchema = z.object({ hash: z.string() });

const base = (workspaceId: string, projectId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/git`;

const key = (workspaceId: string, projectId: string, part: string) => [
  "project-git",
  workspaceId,
  projectId,
  part,
];

/** The repository's state, polled while the panel is open and the window visible. */
export function useGitStatus(workspaceId: string, projectId: string) {
  return useQuery({
    queryKey: key(workspaceId, projectId, "status"),
    queryFn: () =>
      api(`${base(workspaceId, projectId)}/status`, gitStatusSchema),
    refetchInterval: statusEveryMs,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

/** Both sides of one file; asked again each time the tab is shown. */
export function useGitDiff(
  workspaceId: string,
  projectId: string,
  path: string,
  staged: boolean,
) {
  return useQuery({
    queryKey: [...key(workspaceId, projectId, "diff"), path, staged],
    queryFn: () =>
      api(
        `${base(workspaceId, projectId)}/diff?path=${encodeURIComponent(path)}&staged=${staged ? 1 : 0}`,
        gitDiffSchema,
      ),
    staleTime: 0,
    retry: false,
  });
}

export function useGitLog(
  workspaceId: string,
  projectId: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: key(workspaceId, projectId, "log"),
    queryFn: () =>
      api(
        `${base(workspaceId, projectId)}/log?limit=${historyLimit}`,
        gitLogSchema,
      ),
    enabled,
    retry: false,
  });
}

export function useGitBranches(
  workspaceId: string,
  projectId: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: key(workspaceId, projectId, "branches"),
    queryFn: () =>
      api(`${base(workspaceId, projectId)}/branches`, gitBranchesSchema),
    enabled,
    retry: false,
  });
}

/** The panel's writes; each one refreshes the status, the history, the branches and the diffs. */
export function useGitActions(workspaceId: string, projectId: string) {
  const queryClient = useQueryClient();
  const url = base(workspaceId, projectId);
  const onSettled = () =>
    queryClient.invalidateQueries({
      queryKey: ["project-git", workspaceId, projectId],
    });
  const stage = useMutation({
    mutationFn: (paths: string[]) =>
      api(`${url}/stage`, okSchema, { body: { paths } }),
    onSettled,
  });
  const unstage = useMutation({
    mutationFn: (paths: string[]) =>
      api(`${url}/unstage`, okSchema, { body: { paths } }),
    onSettled,
  });
  const commit = useMutation({
    mutationFn: (message: string) =>
      api(`${url}/commit`, commitSchema, { body: { message } }),
    onSettled,
  });
  const checkout = useMutation({
    mutationFn: (body: GitCheckout) =>
      api(`${url}/checkout`, okSchema, { body }),
    onSettled,
  });
  return { stage, unstage, commit, checkout };
}
