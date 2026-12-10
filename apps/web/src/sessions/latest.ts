type Listed = { id: string; unread: number; temporary?: boolean | undefined };

/**
 * Where a room or an agent opens: the session waiting to be read, else the
 * newest one, else its own first conversation.
 */
export function latestSession(
  threads: readonly Listed[],
  fallback: string,
): string {
  const kept = threads.filter((thread) => !thread.temporary);
  const unread = kept.findLast((thread) => thread.unread > 0);
  return (unread ?? kept.at(-1))?.id ?? fallback;
}
