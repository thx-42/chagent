import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMe } from "../../onboarding/queries.ts";
import { errorText } from "../../settings/errors.ts";
import { Button } from "../../ui/button.tsx";
import { useProjectTree } from "../ide-queries.ts";
import { machineName } from "../machine-name.ts";
import { ProjectSettingsDialog } from "../project-settings-dialog.tsx";
import { useMachines, useProjects, useStartProject } from "../queries.ts";
import { ActivityBar, type IdeView } from "./activity-bar.tsx";
import { BottomPanel } from "./bottom-panel.tsx";
import { BrowserPanel } from "./browser-panel.tsx";
import { EditorTabs } from "./editor-tabs.tsx";
import { FileEditor } from "./file-editor.tsx";
import { FileTree } from "./file-tree.tsx";
import { GitAccessCard } from "./git/git-access-card.tsx";
import { GitDiffView } from "./git/git-diff-view.tsx";
import { changeList, diffTabKey, parseDiffTab } from "./git/git-model.ts";
import { GitPanel } from "./git/git-panel.tsx";
import { useGitStatus } from "./git/git-queries.ts";
import { languageOf } from "./language.ts";
import { MissingProject } from "./missing-project.tsx";
import { ProjectBar } from "./project-bar.tsx";
import { SearchPanel } from "./search-panel.tsx";
import { StatusBar } from "./status-bar.tsx";
import { useDirtyPaths } from "./use-dirty-paths.ts";
import { useRun } from "./use-run.ts";
import type { Terminals } from "./use-terminals.ts";

function Stopped({ workspaceId, projectId }: Ids) {
  const { t } = useTranslation("projects");
  const start = useStartProject(workspaceId);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4">
      <p className="t3 text-sm">{t("ide.stopped")}</p>
      <Button
        variant="accent"
        disabled={start.isPending}
        onClick={() => start.mutate(projectId)}
      >
        {t("power.start")}
      </Button>
    </div>
  );
}

type Ids = { workspaceId: string; projectId: string };

/** Where a search result sends the editor; `nonce` makes a repeated click count. */
export type Reveal = {
  path: string;
  line: number;
  column: number;
  nonce: number;
};

/** The number of changed files, for the Git badge; polled slowly while the project runs. */
function useGitChanges(ids: Ids, running: boolean): number {
  const status = useGitStatus(ids.workspaceId, ids.projectId, {
    fast: false,
    enabled: running,
  });
  return running ? changeList(status.data?.files ?? []).length : 0;
}

/** What an editor tab shows: a diff of the Git panel, or a file. */
function OpenTab(
  props: Ids & {
    tab: string;
    reveal: Reveal | null;
    onDirty: (dirty: boolean) => void;
    onOpenDiff: (path: string) => void;
  },
) {
  const diff = parseDiffTab(props.tab);
  return diff === null ? (
    <FileEditor {...props} path={props.tab} />
  ) : (
    <GitDiffView {...props} path={diff} />
  );
}

/** The panel of the current view: the Git changes, the search or the files. */
function SidePanel({
  ids,
  view,
  title,
  active,
  tree,
  open,
}: {
  ids: Ids;
  view: IdeView;
  title: string;
  active: string | null;
  tree: ReturnType<typeof useProjectTree>;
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

type WorkbenchProps = Ids & {
  terminals: Terminals;
  title: string;
  view: IdeView;
  active: string | null;
  onActive: (path: string | null) => void;
  onSettings: () => void;
  /** Set while the browser column is shown. */
  onCloseBrowser: (() => void) | null;
};

/** The files, the tabs and the editor of a running project. */
function Workbench({
  workspaceId,
  projectId,
  terminals,
  title,
  view,
  active,
  onActive,
  onSettings,
  onCloseBrowser,
}: WorkbenchProps) {
  const tree = useProjectTree(workspaceId, projectId, true);
  const [open, setOpen] = useState<string[]>([]);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const { dirty, markDirty } = useDirtyPaths();
  const openFile = (path: string) => {
    setOpen((old) => (old.includes(path) ? old : [...old, path]));
    onActive(path);
  };
  const openAt = (path: string, line: number, column: number) => {
    openFile(path);
    setReveal((old) => ({ path, line, column, nonce: (old?.nonce ?? 0) + 1 }));
  };
  const openDiff = (path: string) => openFile(diffTabKey(path));
  const closeFile = (path: string) => {
    const rest = open.filter((entry) => entry !== path);
    setOpen(rest);
    if (active === path) onActive(rest[rest.length - 1] ?? null);
  };
  return (
    <>
      <SidePanel
        ids={{ workspaceId, projectId }}
        view={view}
        title={title}
        active={active}
        tree={tree}
        open={{ file: openFile, at: openAt, diff: openDiff }}
      />
      <main className="relative flex min-w-0 flex-1 flex-col bg-bg">
        <GitAccessCard
          workspaceId={workspaceId}
          projectId={projectId}
          onSettings={onSettings}
        />
        <EditorTabs
          paths={open}
          active={active}
          dirty={dirty}
          onSelect={onActive}
          onClose={closeFile}
        />
        {tree.isError ? (
          <p role="alert" className="p-4 text-sm text-danger">
            {errorText(tree.error)}
          </p>
        ) : null}
        {open.map((path) => (
          <div
            key={path}
            className={path === active ? "flex min-h-0 flex-1" : "hidden"}
          >
            <OpenTab
              workspaceId={workspaceId}
              projectId={projectId}
              tab={path}
              reveal={reveal?.path === path ? reveal : null}
              onDirty={(value) => markDirty(path, value)}
              onOpenDiff={openDiff}
            />
          </div>
        ))}
        <BottomPanel
          workspaceId={workspaceId}
          projectId={projectId}
          terminals={terminals}
        />
      </main>
      {onCloseBrowser ? (
        <BrowserPanel
          workspaceId={workspaceId}
          projectId={projectId}
          onClose={onCloseBrowser}
        />
      ) : null}
    </>
  );
}

/** The IDE of a project (D-140): its bar, its views, its files and its editor. */
export default function IdePage({ workspaceId, projectId }: Ids) {
  const projects = useProjects(workspaceId);
  const machines = useMachines().data ?? [];
  const me = useMe();
  const [active, setActive] = useState<string | null>(null);
  const [view, setView] = useState<IdeView>("files");
  const [settings, setSettings] = useState<"open" | "run" | null>(null);
  const [browser, setBrowser] = useState(false);
  const { t } = useTranslation("projects");
  const project = projects.data?.projects.find(
    (entry) => entry.id === projectId,
  );
  const running = project?.state === "running";
  const gitChanges = useGitChanges({ workspaceId, projectId }, running);
  const run = useRun({ workspaceId, projectId }, running, () =>
    setSettings("run"),
  );
  if (project === undefined) return <MissingProject projects={projects} />;
  const machine = machineName(machines, project.machineId, t("machine.local"));
  const color = me.data?.workspaces.find((w) => w.id === workspaceId)?.color;
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-bg text-ink">
      <ProjectBar
        project={project}
        machine={machine}
        workspaceId={workspaceId}
        color={color}
        run={run.control}
        browser={{ open: browser, onToggle: () => setBrowser((on) => !on) }}
      />
      <div className="flex min-h-0 flex-1">
        <ActivityBar
          view={view}
          gitChanges={gitChanges}
          onView={setView}
          onSettings={() => setSettings("open")}
        />
        {project.state === "running" ? (
          <Workbench
            workspaceId={workspaceId}
            projectId={projectId}
            terminals={run.terminals}
            title={project.name}
            view={view}
            active={active}
            onActive={setActive}
            onSettings={() => setSettings("open")}
            onCloseBrowser={browser ? () => setBrowser(false) : null}
          />
        ) : (
          <Stopped workspaceId={workspaceId} projectId={projectId} />
        )}
      </div>
      <StatusBar
        project={project}
        machine={machine}
        language={active === null ? null : languageOf(active)}
      />
      {settings ? (
        <ProjectSettingsDialog
          workspaceId={workspaceId}
          project={project}
          focusRunCommand={settings === "run"}
          onClose={() => setSettings(null)}
        />
      ) : null}
    </div>
  );
}
