import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { apiVoid } from "../lib/api.ts";

const aliveMs = 30_000;

/**
 * Keeps a temporary thread while it is on screen, and erases it on leaving:
 * another page, a reload or a closed tab. The server sweeps what this misses.
 */
export function useTemporaryThread(
  workspaceId: string,
  threadId: string,
  temporary: boolean,
): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!temporary) return;
    const path = `/api/threads/${encodeURIComponent(threadId)}`;
    const alive = () => {
      // A missed beat is caught up by the next one.
      apiVoid(`${path}/alive`, { method: "POST" }).catch(() => undefined);
    };
    const erase = () => {
      // keepalive: the request outlives the page.
      fetch(path, { method: "DELETE", keepalive: true })
        .then(async () => {
          queryClient.removeQueries({ queryKey: ["thread", threadId] });
          await Promise.all([
            queryClient.invalidateQueries({
              queryKey: ["sidebar", workspaceId],
            }),
            queryClient.invalidateQueries({ queryKey: ["dms"] }),
          ]);
        })
        // The server erases it itself once no beat comes.
        .catch(() => undefined);
    };
    alive();
    const beat = setInterval(alive, aliveMs);
    window.addEventListener("pagehide", erase);
    return () => {
      clearInterval(beat);
      window.removeEventListener("pagehide", erase);
      erase();
    };
  }, [workspaceId, threadId, temporary, queryClient]);
}
