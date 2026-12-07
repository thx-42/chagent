import {
  type GitCheckout,
  gitBranchesSchema,
  gitDiffLinesSchema,
  gitLogSchema,
  gitStatusSchema,
  z,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../lib/api.ts";

/** Polling of the status: fast while the Git panel is open, slow for the badge. */
const statusEveryMs = { fast: 5000, slow: 15_000 };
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

/**
 * The repository's state, polled only while the window is visible: every 5 s
 * with `fast` (the Git panel is open), every 15 s otherwise.
 */
export function useGitStatus(
  workspaceId: string,
  projectId: string,
  options: { fast: boolean; enabled?: boolean } = { fast: false },
) {
  return useQuery({
    queryKey: key(workspaceId, projectId, "status"),
    queryFn: () =>
      api(`${base(workspaceId, projectId)}/status`, gitStatusSchema),
    enabled: options.enabled ?? true,
    refetchInterval: options.fast ? statusEveryMs.fast : statusEveryMs.slow,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

/** One window of a file's diff, from line `start`. */
export function readDiffLines(
  workspaceId: string,
  projectId: string,
  input: { path: string; staged: boolean; start: number },
) {
  return api(
    `${base(workspaceId, projectId)}/diff/lines?path=${encodeURIComponent(input.path)}&staged=${input.staged ? 1 : 0}&start=${input.start}`,
    gitDiffLinesSchema,
  );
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
