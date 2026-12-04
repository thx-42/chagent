import {
  type DmThread,
  type SidebarMember,
  type SidebarRoom,
  z,
} from "@chagent/shared";
import { Link, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { useAgents } from "../agents/queries.ts";
import { Conversation } from "../chat/conversation.tsx";
import { useComputer } from "../computer/queries.ts";
import { ScreenPanel } from "../computer/screen-panel.tsx";
import { useDms } from "../dms/queries.ts";
import { Button } from "../ui/button.tsx";
import { useSidebar } from "./queries.ts";

type ScreenAgent = { id: string; name: string };

/** `ecran`: the agent whose screen opens with the thread. */
export const threadSearchSchema = z.object({
  ecran: z.string().optional().catch(undefined),
});

/** In a private thread, its agent; in a room, every agent of the workspace. */
function screenAgents(
  dmAgent: ScreenAgent | undefined,
  members: readonly SidebarMember[],
): ScreenAgent[] {
  if (dmAgent !== undefined) return [{ id: dmAgent.id, name: dmAgent.name }];
  return members.flatMap((member) =>
    member.kind === "agent" && member.agentId
      ? [{ id: member.agentId, name: member.displayName }]
      : [],
  );
}

/** Opens an agent's screen, once it has a computer. */
function ScreenButton({
  agent,
  named,
  onOpen,
}: {
  agent: ScreenAgent;
  named: boolean;
  onOpen: () => void;
}) {
  const computer = useComputer(agent.id).data;
  if (computer?.enabled !== true) return null;
  return (
    <Button variant="secondary" className="min-h-9 px-3" onClick={onOpen}>
      {named ? `Écran de ${agent.name}` : "Écran"}
    </Button>
  );
}

/** A conversation, with the screen of one of its agents beside it. */
function AgentConversation({
  agents,
  screen,
  ...props
}: {
  agents: ScreenAgent[];
  screen: string | undefined;
  workspaceId: string;
  threadId: string;
  title: string;
  subtitle: string;
  members: SidebarMember[];
}) {
  const [openId, setOpenId] = useState(screen);
  const open = agents.find((agent) => agent.id === openId);
  return (
    <Conversation
      {...props}
      actions={
        open === undefined
          ? agents.map((agent) => (
              <ScreenButton
                key={agent.id}
                agent={agent}
                named={agents.length > 1}
                onOpen={() => setOpenId(agent.id)}
              />
            ))
          : null
      }
      {...(open === undefined
        ? {}
        : {
            aside: () => (
              <ScreenPanel
                agentId={open.id}
                agentName={open.name}
                onClose={() => setOpenId(undefined)}
              />
            ),
          })}
    />
  );
}

/** The name at the top, and what says where one is under it. */
function heading(
  room: SidebarRoom | undefined,
  thread: { title: string } | undefined,
  dmName = "Message privé",
  dmThread: DmThread | undefined,
): { title: string; subtitle: string } {
  if (room !== undefined) {
    const name = `# ${room.name ?? "sans nom"}`;
    return thread === undefined
      ? { title: name, subtitle: room.description }
      : { title: thread.title, subtitle: `Fil de ${name}` };
  }
  return dmThread === undefined || dmThread.main
    ? { title: dmName, subtitle: "" }
    : { title: dmThread.title, subtitle: `Fil avec ${dmName}` };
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
  const room = data?.rooms.find(
    (entry) =>
      entry.mainThreadId === threadId ||
      entry.threads.some((candidate) => candidate.id === threadId),
  );
  const thread = room?.threads.find((entry) => entry.id === threadId);
  const dm = dms.data?.dms.find((entry) =>
    entry.threads.some((candidate) => candidate.id === threadId),
  );
  const dmAgent = agents.data?.agents.find(
    (candidate) => candidate.id === dm?.agentId,
  );
  const { title, subtitle } = heading(
    room,
    thread,
    dmAgent?.name,
    dm?.threads.find((entry) => entry.id === threadId),
  );
  const { ecran } = useSearch({ strict: false });
  const loaded = data !== undefined && dms.data !== undefined;

  if (loaded && room === undefined && dm === undefined) {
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
      {loaded === false || (room === undefined && dm === undefined) ? (
        <p className="px-4 py-8 text-center text-sm text-muted">
          Chargement du fil…
        </p>
      ) : (
        <AgentConversation
          key={`${threadId}:${ecran ?? ""}`}
          screen={ecran}
          subtitle={subtitle}
          agents={screenAgents(dmAgent, data?.members ?? [])}
          workspaceId={workspaceId}
          threadId={threadId}
          title={title}
          members={data?.members ?? []}
        />
      )}
    </div>
  );
}
