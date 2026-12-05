import {
  type ComputerControlInput,
  type ComputerList,
  type ComputerSettings,
  computerListSchema,
  computerStatusSchema,
} from "@chagent/shared";
import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "../lib/api.ts";

const path = (agentId: string) =>
  `/api/agents/${encodeURIComponent(agentId)}/computer`;
export const computerKey = (agentId: string) => ["computer", agentId] as const;
/** The status of an agent's computer, shared by every observer of it. */
export const computerQuery = (agentId: string) => ({
  queryKey: computerKey(agentId),
  queryFn: () => api(path(agentId), computerStatusSchema),
});

const workspacePath = (workspaceId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}/computers`;
const workspaceKey = (workspaceId: string) =>
  ["computer", "workspace", workspaceId] as const;

export function useComputer(agentId: string | undefined) {
  return useQuery({
    ...computerQuery(agentId ?? ""),
    enabled: agentId !== undefined && agentId !== "",
    // The computer starts and stops by itself: its state is read again.
    refetchInterval: 10_000,
  });
}

export function useComputerSettings(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ComputerSettings) =>
      api(path(agentId), computerStatusSchema, { method: "PUT", body }),
    onSuccess: (status) =>
      queryClient.setQueryData(computerKey(agentId), status),
  });
}

export function useComputerControl(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ComputerControlInput) =>
      api(`${path(agentId)}/control`, computerStatusSchema, { body }),
    onSuccess: (status) =>
      queryClient.setQueryData(computerKey(agentId), status),
  });
}

/** The workspace's shared computers, their holders and the line waiting. */
export function useWorkspaceComputers(workspaceId: string | undefined) {
  return useQuery({
    queryKey: workspaceKey(workspaceId ?? ""),
    queryFn: () => api(workspacePath(workspaceId ?? ""), computerListSchema),
    enabled: workspaceId !== undefined && workspaceId !== "",
    // Agents take and release computers: the line changes on its own.
    refetchInterval: 10_000,
  });
}

/** Writes a list returned by a computer route into the workspace it belongs to. */
function updateWorkspaceCache(
  queryClient: QueryClient,
  list: ComputerList,
  computerId: string,
) {
  queryClient.setQueriesData<ComputerList>(
    { queryKey: ["computer", "workspace"] },
    (previous) =>
      previous?.computers.some((computer) => computer.id === computerId)
        ? list
        : previous,
  );
}

export function useAddComputer(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api(workspacePath(workspaceId), computerListSchema, {
        method: "POST",
        body: { name: null },
      }),
    onSuccess: (list) =>
      queryClient.setQueryData(workspaceKey(workspaceId), list),
  });
}

export function useRenameComputer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      computerId,
      name,
    }: {
      computerId: string;
      name: string | null;
    }) =>
      api(
        `/api/computers/${encodeURIComponent(computerId)}`,
        computerListSchema,
        {
          method: "PATCH",
          body: { name },
        },
      ),
    onSuccess: (list, { computerId }) =>
      updateWorkspaceCache(queryClient, list, computerId),
  });
}

export function useRemoveComputer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (computerId: string) =>
      api(
        `/api/computers/${encodeURIComponent(computerId)}`,
        computerListSchema,
        {
          method: "DELETE",
        },
      ),
    onSuccess: (list, computerId) =>
      updateWorkspaceCache(queryClient, list, computerId),
  });
}

export function useControlComputer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      computerId,
      action,
    }: {
      computerId: string;
      action: ComputerControlInput["action"];
    }) =>
      api(
        `/api/computers/${encodeURIComponent(computerId)}/control`,
        computerListSchema,
        { method: "POST", body: { action } },
      ),
    onSuccess: (list, { computerId }) =>
      updateWorkspaceCache(queryClient, list, computerId),
  });
}

/** Where noVNC connects: the server relays to the computer's screen. */
export function screenUrl(agentId: string): string {
  const scheme = window.location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${window.location.host}${path(agentId).replace("/computer", "/screen")}`;
}

export function computerScreenUrl(computerId: string): string {
  const scheme = window.location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${window.location.host}/api/computers/${encodeURIComponent(computerId)}/screen`;
}

/** Allows an agent a computer, or takes it back. */
export function useComputerRight() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      computerId,
      agentId,
      allowed,
    }: {
      computerId: string;
      agentId: string;
      allowed: boolean;
    }) =>
      api(
        `/api/computers/${encodeURIComponent(computerId)}/agents/${encodeURIComponent(agentId)}`,
        computerListSchema,
        { method: "PUT", body: { allowed } },
      ),
    // The lists and each agent's own status say the same thing.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["computer"] }),
  });
}
