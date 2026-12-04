import type { SidebarMember } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useAgents } from "../agents/queries.ts";
import { Conversation } from "../chat/conversation.tsx";
import { useComputer } from "../computer/queries.ts";
import { ScreenPanel } from "../computer/screen-panel.tsx";
import { NewDmThreadForm } from "../dms/new-dm-thread-form.tsx";
import { useDms } from "../dms/queries.ts";
import { Button } from "../ui/button.tsx";
import { useSidebar } from "./queries.ts";

/** A conversation, with the agent's screen beside it when it has a computer. */
function AgentConversation({
  agent,
  ...props
}: {
  agent: { id: string; name: string } | undefined;
  workspaceId: string;
  threadId: string;
  title: string;
  members: SidebarMember[];
}) {
  const computer = useComputer(agent?.id).data;
  const [open, setOpen] = useState(false);
  const shown = agent !== undefined && computer?.enabled === true;
  return (
    <Conversation
      {...props}
      actions={
        shown && !open ? (
          <Button
            variant="secondary"
            className="min-h-9 px-3"
            onClick={() => setOpen(true)}
          >
            Écran
          </Button>
        ) : null
      }
      {...(shown && open
        ? {
            aside: () => (
              <ScreenPanel
                agentId={agent.id}
                agentName={agent.name}
                onClose={() => setOpen(false)}
              />
            ),
          }
        : {})}
    />
  );
}

export function ThreadView({
  workspaceId,
  threadId,
}: {
  workspaceId: string;
  threadId: string;
}) {
  const sidebar = useSidebar(workspaceId);
  const dms = useDms();
  const agents = useAgents();
  const data = sidebar.data;
  const thread = data?.rooms
    .flatMap((room) => room.threads)
    .find((entry) => entry.id === threadId);
  const dm = dms.data?.dms.find((entry) =>
    entry.threads.some((candidate) => candidate.id === threadId),
  );
  const dmAgent = agents.data?.agents.find(
    (candidate) => candidate.id === dm?.agentId,
  );
  const dmThread = dm?.threads.find((entry) => entry.id === threadId);
  const dmName = dmAgent?.name ?? "Message privé";
  const title =
    dm !== undefined
      ? dm.threads.length > 1 && dmThread !== undefined
        ? `${dmName} · ${dmThread.title}`
        : dmName
      : (thread?.title ?? "Message privé");
  const loaded = data !== undefined && dms.data !== undefined;

  if (loaded && thread === undefined && dm === undefined) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-muted">
          Ce fil est introuvable. Il a peut-être été supprimé.
        </p>
        <Link
          to="/w/$workspaceId"
          params={{ workspaceId }}
          className="text-sm font-semibold text-accent"
        >
          ‹ Retour aux salons
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-line px-4 py-2 md:hidden">
        <Link
          to="/w/$workspaceId"
          params={{ workspaceId }}
          className="text-sm font-semibold text-accent"
        >
          ‹ Salons
        </Link>
      </div>
      {loaded === false || (thread === undefined && dm === undefined) ? (
        <p className="px-4 py-8 text-center text-sm text-muted">
          Chargement du fil…
        </p>
      ) : (
        <>
          {dm === undefined ? null : (
            <NewDmThreadForm
              workspaceId={workspaceId}
              channelId={dm.channelId}
            />
          )}
          <AgentConversation
            agent={dmAgent}
            workspaceId={workspaceId}
            threadId={threadId}
            title={title}
            members={data?.members ?? []}
          />
        </>
      )}
    </div>
  );
}
