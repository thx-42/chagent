import {
  type GitCheckout,
  gitAccessListSchema,
  gitBranchesSchema,
  gitDiffLinesSchema,
  gitLogSchema,
  gitStatusSchema,
  z,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiVoid } from "../../../lib/api.ts";

/** Polling of the status: fast while the Git panel is open, slow for the badge. */
const statusEveryMs = { fast: 5000, slow: 15_000 };
/** A Git command waits for the click: asks are polled often. */
const accessEveryMs = 2000;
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

/** Fetch, pull or push from the panel (D-154); then everything is read again. */
export function useGitRemote(workspaceId: string, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: "fetch" | "pull" | "push") =>
      api(`${base(workspaceId, projectId)}/${action}`, okSchema, { body: {} }),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: ["project-git", workspaceId, projectId],
      }),
  });
}

/** The Git credentials the project's container asks for, while the window is visible. */
export function useGitAccess(workspaceId: string, projectId: string) {
  return useQuery({
    queryKey: key(workspaceId, projectId, "access"),
    queryFn: () =>
      api(`${base(workspaceId, projectId)}/access`, gitAccessListSchema),
    refetchInterval: accessEveryMs,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

/** Allows once or refuses an ask. */
export function useDecideGitAccess(workspaceId: string, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { askId: string; allow: boolean }) =>
      apiVoid(
        `${base(workspaceId, projectId)}/access/${encodeURIComponent(input.askId)}`,
        { method: "POST", body: { allow: input.allow } },
      ),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: key(workspaceId, projectId, "access"),
      }),
  });
}
