import type { Dm } from "@chagent/shared";

/** Unread total per workspace, the value shown on each rail icon. */
export function unreadByWorkspace(
  dms: readonly Dm[],
): Readonly<Record<string, number>> {
  const totals: Record<string, number> = {};
  for (const dm of dms) {
    if (dm.muted) continue;
    totals[dm.workspaceId] = (totals[dm.workspaceId] ?? 0) + dm.unread;
  }
  return totals;
}

export function totalUnread(dms: readonly Dm[]): number {
  return dms.reduce((total, dm) => total + (dm.muted ? 0 : dm.unread), 0);
}

export function unreadForWorkspace(
  dms: readonly Dm[],
  workspaceId: string,
): number {
  return dms
    .filter((dm) => dm.workspaceId === workspaceId && !dm.muted)
    .reduce((total, dm) => total + dm.unread, 0);
}
