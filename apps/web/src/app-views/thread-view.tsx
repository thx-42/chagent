import { Link } from "@tanstack/react-router";
import { Conversation } from "../chat/conversation.tsx";
import { useSidebar } from "./queries.ts";

export function ThreadView({
  workspaceId,
  threadId,
}: {
  workspaceId: string;
  threadId: string;
}) {
  const sidebar = useSidebar(workspaceId);
  const data = sidebar.data;
  const thread = data?.rooms
    .flatMap((room) => room.threads)
    .find((entry) => entry.id === threadId);

  if (data !== undefined && thread === undefined) {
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
      {data === undefined || thread === undefined ? (
        <p className="px-4 py-8 text-center text-sm text-muted">
          Chargement du fil…
        </p>
      ) : (
        <Conversation
          workspaceId={workspaceId}
          threadId={thread.id}
          title={thread.title}
          members={data.members}
        />
      )}
    </div>
  );
}
