import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DmProfile } from "../dms/dm-profile.tsx";
import { cn } from "../lib/cn.ts";
import { SessionPanel } from "./session-panel.tsx";

/** Beside a conversation: its sessions and, with an agent, who it is. */
export function SessionColumn({
  workspaceId,
  channelId,
  threadId,
  agentId,
}: {
  workspaceId: string;
  channelId: string;
  threadId: string;
  /** In a private chat. */
  agentId?: string | undefined;
}) {
  const { t } = useTranslation(["chat", "dms"]);
  const [profile, setProfile] = useState(false);
  const panel = (
    <SessionPanel
      workspaceId={workspaceId}
      channelId={channelId}
      threadId={threadId}
    />
  );
  if (agentId === undefined) return panel;
  return (
    <>
      <div className="seg m-3 mb-0 self-start">
        {[false, true].map((entry) => (
          <button
            key={String(entry)}
            type="button"
            aria-pressed={profile === entry}
            className={cn(profile === entry && "on")}
            onClick={() => setProfile(entry)}
          >
            {entry ? t("dms:space.profile") : t("chat:sessions.title")}
          </button>
        ))}
      </div>
      {profile ? <DmProfile agentId={agentId} /> : panel}
    </>
  );
}
