import { Link } from "@tanstack/react-router";
import { useAgents } from "../agents/queries.ts";
import { Conversation } from "../chat/conversation.tsx";
import { NewDmThreadForm } from "../dms/new-dm-thread-form.tsx";
import { useDms } from "../dms/queries.ts";
import { useSidebar } from "./queries.ts";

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
          <Conversation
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
