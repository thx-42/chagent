import { type Machine, machinesSchema } from "@chagent/shared";
import { useQuery } from "@tanstack/react-query";
import { ApiError, api } from "../lib/api.ts";

/** The machines for an administrator; null for anyone else (403). */
export function useMachineList() {
  return useQuery({
    queryKey: ["machines", "admin"],
    queryFn: async (): Promise<Machine[] | null> => {
      try {
        return (await api("/api/instance/machines", machinesSchema)).machines;
      } catch (error) {
        if (error instanceof ApiError && error.status === 403) return null;
        throw error;
      }
    },
    refetchInterval: 10_000,
  });
}
