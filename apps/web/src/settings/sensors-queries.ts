import {
  type GoogleCalendarStart,
  type GoogleGmailStart,
  googleCalendarStartedSchema,
  type SaveSensor,
  sensorCreatedSchema,
  sensorsSchema,
  z,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiVoid } from "../lib/api.ts";

const base = (workspaceId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}/sensors`;

export function useSensors(workspaceId: string) {
  return useQuery({
    queryKey: ["sensors", workspaceId],
    queryFn: () => api(base(workspaceId), sensorsSchema),
    enabled: workspaceId !== "",
  });
}

function useRefresh(workspaceId: string) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: ["sensors", workspaceId] });
}

/** Creates (no id) or changes a sensor; a new webhook comes with its secret, once. */
export function useSaveSensor(workspaceId: string) {
  const refresh = useRefresh(workspaceId);
  return useMutation({
    mutationFn: (input: { id?: string; data: SaveSensor }) =>
      api(
        input.id
          ? `${base(workspaceId)}/${encodeURIComponent(input.id)}`
          : base(workspaceId),
        sensorCreatedSchema,
        { method: input.id ? "PUT" : "POST", body: input.data },
      ),
    onSettled: refresh,
  });
}

/** Starts Google's sign-in: the browser then goes to the returned URL. */
export function useStartGoogle(
  workspaceId: string,
  service: "calendar" | "gmail",
) {
  return useMutation({
    mutationFn: (input: GoogleCalendarStart | GoogleGmailStart) =>
      api(
        `${base(workspaceId)}/${service === "gmail" ? "gmail" : "google"}`,
        googleCalendarStartedSchema,
        {
          method: "POST",
          body: input,
        },
      ),
  });
}

export function useDeleteSensor(workspaceId: string) {
  const refresh = useRefresh(workspaceId);
  return useMutation({
    mutationFn: (id: string) =>
      apiVoid(`${base(workspaceId)}/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),
    onSettled: refresh,
  });
}

const testResultSchema = z.object({
  messages: z.number().optional(),
  calendars: z.array(z.string()).optional(),
});

export function useTestSensor(workspaceId: string) {
  return useMutation({
    mutationFn: (id: string) =>
      api(
        `${base(workspaceId)}/${encodeURIComponent(id)}/test`,
        testResultSchema,
        {
          body: {},
        },
      ),
  });
}
