import type { Dm } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { UnreadBadge } from "./unread-badge.tsx";

/** Threads of a private conversation, shown once it has more than one. */
export function DmThreadLinks({ dm }: { dm: Dm }) {
  const threads = dm.threads.filter((thread) => !thread.temporary);
  if (threads.length <= 1) return null;
  return (
    <ul className="mt-0.5 flex flex-col gap-0.5 pl-4">
      {threads.map((thread) => (
        <li key={thread.id}>
          <Link
            to="/w/$workspaceId/t/$threadId"
            params={{ workspaceId: dm.workspaceId, threadId: thread.id }}
            className="flex min-h-[var(--touch)] items-center justify-between gap-2 rounded-md px-2 py-1 text-sm md:min-h-0 md:text-xs text-muted hover:bg-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className="truncate">{thread.title}</span>
            <UnreadBadge count={thread.unread} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
