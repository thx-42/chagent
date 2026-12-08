import type { useProjectTree } from "../ide-queries.ts";
import type { IdeView } from "./activity-bar.tsx";
import { AgentsPanel } from "./agents-panel.tsx";
import { FileTree } from "./file-tree.tsx";
import { GitPanel } from "./git/git-panel.tsx";
import { SearchPanel } from "./search-panel.tsx";
import type { AgentActivity } from "./use-agent-activity.tsx";

type Ids = { workspaceId: string; projectId: string };

/** The panel of the current view: the files, the search, the Git changes or the agents. */
export function SidePanel({
  ids,
  view,
  title,
  active,
  tree,
  agents,
  open,
}: {
  ids: Ids;
  view: IdeView;
  title: string;
  active: string | null;
  tree: ReturnType<typeof useProjectTree>;
  agents: AgentActivity;
  open: {
    file: (path: string) => void;
    at: (path: string, line: number, column: number) => void;
    diff: (path: string) => void;
  };
}) {
  if (view === "git") {
    return <GitPanel {...ids} activeTab={active} onOpenDiff={open.diff} />;
  }
  if (view === "search") return <SearchPanel {...ids} onOpen={open.at} />;
  if (view === "agents") {
    return <AgentsPanel {...ids} agents={agents} onOpen={open.at} />;
  }
  return (
    <FileTree
      title={title}
      files={tree.data?.files ?? []}
      truncated={tree.data?.truncated ?? false}
      active={active}
      onOpen={open.file}
      onRefresh={() => void tree.refetch()}
    />
  );
}
