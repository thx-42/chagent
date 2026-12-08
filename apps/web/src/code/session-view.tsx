import type { ProjectSession } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useSidebar } from "../app-views/queries.ts";
import { Conversation } from "../chat/conversation.tsx";
import { useProjectAgentRights } from "../projects/agent-queries.ts";
import { presentInProject } from "../projects/ide/project-present.ts";

/**
 * A session's conversation, the ordinary chat of its thread (D-172): « Ouvrir
 * comme conversation » leads to the same thread in the normal view (D-184).
 */
export function SessionView({
  workspaceId,
  session,
}: {
  workspaceId: string;
  session: ProjectSession;
}) {
  const { t } = useTranslation("projects");
  const members = useSidebar(workspaceId).data?.members;
  const rights = useProjectAgentRights(workspaceId, session.projectId).data;
  return (
    <section className="flex h-full min-h-0 flex-col bg-bg">
      <header className="flex h-11 flex-none items-center gap-2.5 border-b border-line px-4">
        <h2 className="min-w-0 max-w-[40%] truncate font-semibold">
          {session.title}
        </h2>
        {session.branch === null ? null : (
          <span className="chip mono h-6 text-[11.5px]">{session.branch}</span>
        )}
        <span className="flex-1" />
        <Link
          to="/w/$workspaceId/t/$threadId"
          params={{ workspaceId, threadId: session.threadId }}
          className="btn btn-ghost btn-sm"
        >
          {t("code.openAsChat")}
        </Link>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">
        {members === undefined ? null : (
          <Conversation
            headless
            workspaceId={workspaceId}
            threadId={session.threadId}
            title={session.title}
            members={members}
            present={presentInProject(members, rights)}
          />
        )}
      </div>
    </section>
  );
}
