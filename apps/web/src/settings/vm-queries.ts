import {
  type CreateVmAccount,
  type CreateVmMachine,
  type UpdateVmAccount,
  type VmAccount,
  vmAccountSchema,
  vmAccountsSchema,
  vmMachineCreatedSchema,
  vmSizesSchema,
  vmUsageSchema,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api, apiVoid } from "../lib/api.ts";

const accountsPath = (workspaceId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}/vm-accounts`;

/** A workspace's provider accounts; null for anyone but its owners (403). */
export function useVmAccounts(workspaceId: string) {
  return useQuery({
    queryKey: ["vm-accounts", workspaceId],
    enabled: workspaceId !== "",
    queryFn: async (): Promise<VmAccount[] | null> => {
      try {
        return (await api(accountsPath(workspaceId), vmAccountsSchema))
          .accounts;
      } catch (error) {
        if (error instanceof ApiError && error.status === 403) return null;
        throw error;
      }
    },
  });
}

/** The sizes an account offers, with their prices; asked of the provider. */
export function useVmSizes(workspaceId: string, accountId: string) {
  return useQuery({
    queryKey: ["vm-accounts", workspaceId, accountId, "sizes"],
    enabled: workspaceId !== "" && accountId !== "",
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async () =>
      (
        await api(
          `${accountsPath(workspaceId)}/${encodeURIComponent(accountId)}/sizes`,
          vmSizesSchema,
        )
      ).sizes,
  });
}

export function useAddVmAccount(workspaceId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateVmAccount) =>
      api(accountsPath(workspaceId), vmAccountSchema, { body: input }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["vm-accounts", workspaceId] }),
  });
}

export function useUpdateVmAccount(workspaceId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateVmAccount & { id: string }) =>
      api(
        `${accountsPath(workspaceId)}/${encodeURIComponent(id)}`,
        vmAccountSchema,
        { method: "PATCH", body: input },
      ),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["vm-accounts", workspaceId] });
      client.invalidateQueries({ queryKey: ["vm-usage", workspaceId] });
    },
  });
}

/** Refused while a machine uses the account (VM_ACCOUNT_IN_USE). */
export function useDeleteVmAccount(workspaceId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiVoid(`${accountsPath(workspaceId)}/${encodeURIComponent(id)}`),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["vm-accounts", workspaceId] }),
  });
}

/** Creates the server, waits for it, then installs chagent-node: one long request. */
export function useCreateVmMachine() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateVmMachine) =>
      api("/api/instance/machines/vm", vmMachineCreatedSchema, { body: input }),
    onSettled: () => client.invalidateQueries({ queryKey: ["machines"] }),
  });
}

/** The workspace's provider hours this month, by machine, with the cap. */
export function useVmUsage(workspaceId: string) {
  return useQuery({
    queryKey: ["vm-usage", workspaceId],
    enabled: workspaceId !== "",
    queryFn: () =>
      api(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/vm-usage`,
        vmUsageSchema,
      ),
    refetchInterval: 60_000,
  });
}
