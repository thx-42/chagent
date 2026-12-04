import {
  type ComputerControlInput,
  type ComputerSettings,
  computerStatusSchema,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

const path = (agentId: string) =>
  `/api/agents/${encodeURIComponent(agentId)}/computer`;
const key = (agentId: string) => ["computer", agentId] as const;

export function useComputer(agentId: string | undefined) {
  return useQuery({
    queryKey: key(agentId ?? ""),
    queryFn: () => api(path(agentId ?? ""), computerStatusSchema),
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
    onSuccess: (status) => queryClient.setQueryData(key(agentId), status),
  });
}

export function useComputerControl(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ComputerControlInput) =>
      api(`${path(agentId)}/control`, computerStatusSchema, { body }),
    onSuccess: (status) => queryClient.setQueryData(key(agentId), status),
  });
}

/** Where noVNC connects: the server relays to the computer's screen. */
export function screenUrl(agentId: string): string {
  const scheme = window.location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${window.location.host}${path(agentId).replace("/computer", "/screen")}`;
}
