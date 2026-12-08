import type { ProjectBrowserPage } from "@chagent/shared";
import { useMutation } from "@tanstack/react-query";
import { useEffect } from "react";
import { apiVoid } from "../../lib/api.ts";

/** Stops waiting a moment: a panel mounted again at once keeps its browser. */
const pendingStops = new Map<string, ReturnType<typeof setTimeout>>();
const STOP_DELAY_MS = 500;

function browserPath(workspaceId: string, projectId: string): string {
  return `/api/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/browser`;
}

/** Where the browser's screen connects: the server relays it to its desktop. */
export function browserScreenUrl(
  workspaceId: string,
  projectId: string,
  location: Pick<Location, "protocol" | "host"> = window.location,
): string {
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${location.host}${browserPath(workspaceId, projectId)}/screen`;
}

/**
 * The project's browser (D-142), on while the panel is shown: started when it
 * mounts, removed when it goes. `navigate` opens a page in it.
 */
export function useProjectBrowser(workspaceId: string, projectId: string) {
  const path = browserPath(workspaceId, projectId);
  const start = useMutation({
    mutationFn: () => apiVoid(path, { method: "POST" }),
  });
  const navigate = useMutation({
    mutationFn: (page: ProjectBrowserPage) =>
      apiVoid(`${path}/navigate`, { method: "POST", body: page }),
  });
  const begin = start.mutate;
  useEffect(() => {
    const pending = pendingStops.get(path);
    if (pending !== undefined) {
      clearTimeout(pending);
      pendingStops.delete(path);
    }
    begin();
    return () => {
      const timer = setTimeout(() => {
        pendingStops.delete(path);
        // The browser also goes with its project: a failed stop changes nothing for the human.
        void apiVoid(path, { method: "DELETE" }).catch(() => undefined);
      }, STOP_DELAY_MS);
      pendingStops.set(path, timer);
    };
  }, [path, begin]);
  return { start, navigate };
}
