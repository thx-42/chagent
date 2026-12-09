import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { i18n } from "../i18n/i18n.ts";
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
      const list = await dms.refetch();
      if (workspaceId === undefined) return;
      // A personal agent's private conversation is in its home workspace.
      const home = list.data?.dms.find(
        (dm) => dm.channelId === result.channelId,
      )?.workspaceId;
      await navigate({
        to: "/w/$workspaceId/t/$threadId",
        params: { workspaceId: home ?? workspaceId, threadId: result.threadId },
        search: screen ? { screen: agentId } : {},
      });
      onOpened();
    } catch (failure) {
      setError(
        failure instanceof ApiError ? failure.message : i18n.t("dms:openError"),
      );
    }
  }

  return { error, pending: openDm.isPending, sendDm };
}
