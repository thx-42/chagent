/** Where a terminal connects: the server relays it to a shell in the project's container. */
export function terminalUrl(
  workspaceId: string,
  projectId: string,
  size: { cols: number; rows: number },
  location: Pick<Location, "protocol" | "host"> = window.location,
): string {
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  const path = `/api/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/terminal`;
  return `${scheme}://${location.host}${path}?cols=${size.cols}&rows=${size.rows}`;
}
