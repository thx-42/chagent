import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ApiError } from "../lib/api.ts";
import { useDms, useOpenDm } from "./queries.ts";

/** Opens the private conversation with an agent, optionally on its screen. */
export function useDmSender(
  workspaceId: string | undefined,
  onOpened: () => void,
) {
  const [error, setError] = useState<string>();
  const navigate = useNavigate();
  const dms = useDms();
  const openDm = useOpenDm();

  async function sendDm(agentId: string, screen = false) {
    setError(undefined);
    try {
      const result = await openDm.mutateAsync(agentId);
      await dms.refetch();
      if (workspaceId === undefined) return;
      await navigate({
        to: "/w/$workspaceId/t/$threadId",
        params: { workspaceId, threadId: result.threadId },
        search: screen ? { ecran: agentId } : {},
      });
      onOpened();
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Le message privé n’a pas pu être ouvert.",
      );
    }
  }

  return { error, pending: openDm.isPending, sendDm };
}
