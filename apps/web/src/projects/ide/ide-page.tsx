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
import { EditorTabs } from "./editor-tabs.tsx";
import { FileEditor } from "./file-editor.tsx";
import { GitAccessCard } from "./git/git-access-card.tsx";
import { GitDiffView } from "./git/git-diff-view.tsx";
import { changeList, diffTabKey, parseDiffTab } from "./git/git-model.ts";
import { useGitStatus } from "./git/git-queries.ts";
import { languageOf } from "./language.ts";
import { MissingProject } from "./missing-project.tsx";
import { ProjectBar } from "./project-bar.tsx";
import { RightColumn, type RightTab } from "./right-column.tsx";
import { SidePanel } from "./side-panel.tsx";
import { StatusBar } from "./status-bar.tsx";
import { Stopped } from "./stopped.tsx";
import {
  type AgentActivity,
  AgentMarkStyles,
  useAgentActivity,
} from "./use-agent-activity.tsx";
import { useDirtyPaths } from "./use-dirty-paths.ts";
import { useRun } from "./use-run.ts";
import type { Terminals } from "./use-terminals.ts";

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
    agents: AgentActivity;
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

type WorkbenchProps = Ids & {
  terminals: Terminals;
  agents: AgentActivity;
  title: string;
  view: IdeView;
  active: string | null;
  onActive: (path: string | null) => void;
  onSettings: () => void;
};

/** The open tabs, and where a search result or an agent's write sends the editor. */
function useOpenTabs(
  active: string | null,
  onActive: (path: string | null) => void,
) {
  const [open, setOpen] = useState<string[]>([]);
  const [reveal, setReveal] = useState<Reveal | null>(null);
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
  return { open, reveal, openFile, openAt, openDiff, closeFile };
}

/** The files, the tabs and the editor of a running project. */
function Workbench(props: WorkbenchProps) {
  const { workspaceId, projectId, agents, active, onActive } = props;
  const tree = useProjectTree(workspaceId, projectId, true);
  const { open, reveal, openFile, openAt, openDiff, closeFile } = useOpenTabs(
    active,
    onActive,
  );
  const { dirty, markDirty } = useDirtyPaths();
  return (
    <>
      <AgentMarkStyles members={agents.members} />
      <SidePanel
        ids={{ workspaceId, projectId }}
        view={props.view}
        title={props.title}
        active={active}
        tree={tree}
        agents={agents}
        open={{ file: openFile, at: openAt, diff: openDiff }}
      />
      <main className="relative flex min-w-0 flex-1 flex-col bg-bg">
        <GitAccessCard
          workspaceId={workspaceId}
          projectId={projectId}
          onSettings={props.onSettings}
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
              agents={agents}
              onDirty={(value) => markDirty(path, value)}
              onOpenDiff={openDiff}
            />
          </div>
        ))}
        <BottomPanel
          workspaceId={workspaceId}
          projectId={projectId}
          terminals={props.terminals}
        />
      </main>
    </>
  );
}

/** The activity bar, the files and editor (or the start button), the right column. */
function IdeColumns(
  props: Ids & {
    title: string;
    running: boolean;
    run: ReturnType<typeof useRun>;
    agents: AgentActivity;
    gitChanges: number;
    view: IdeView;
    onView: (view: IdeView) => void;
    active: string | null;
    onActive: (path: string | null) => void;
    side: RightTab | null;
    onSide: (side: RightTab | null) => void;
    onSettings: () => void;
  },
) {
  const { workspaceId, projectId, side } = props;
  return (
    <div className="flex min-h-0 flex-1">
      <ActivityBar
        view={props.view}
        gitChanges={props.gitChanges}
        agentsBusy={props.agents.busy}
        onView={props.onView}
        onSettings={props.onSettings}
      />
      {props.running ? (
        <Workbench
          workspaceId={workspaceId}
          projectId={projectId}
          terminals={props.run.terminals}
          agents={props.agents}
          title={props.title}
          view={props.view}
          active={props.active}
          onActive={props.onActive}
          onSettings={props.onSettings}
        />
      ) : (
        <Stopped workspaceId={workspaceId} projectId={projectId} />
      )}
      {side === null ? null : (
        <RightColumn
          workspaceId={workspaceId}
          projectId={projectId}
          title={props.title}
          tab={side}
          running={props.running}
          onTab={props.onSide}
          onClose={() => props.onSide(null)}
        />
      )}
    </div>
  );
}

/** A bar button that shows the column on its tab, or hides it from there. */
function toggle(
  side: RightTab | null,
  tab: RightTab,
  onSide: (side: RightTab | null) => void,
) {
  const open = side === tab;
  return { open, onToggle: () => onSide(open ? null : tab) };
}

/** The IDE of a project (D-140): its bar, its views, its files and its editor. */
export default function IdePage({ workspaceId, projectId }: Ids) {
  const projects = useProjects(workspaceId);
  const machines = useMachines().data ?? [];
  const me = useMe();
  const [active, setActive] = useState<string | null>(null);
  const [view, setView] = useState<IdeView>("files");
  const [settings, setSettings] = useState<"open" | "run" | null>(null);
  const [side, setSide] = useState<RightTab | null>("conversation");
  const { t } = useTranslation("projects");
  const project = projects.data?.projects.find((p) => p.id === projectId);
  const running = project?.state === "running";
  const gitChanges = useGitChanges({ workspaceId, projectId }, running);
  const agents = useAgentActivity(workspaceId, projectId, running);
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
        browser={toggle(side, "browser", setSide)}
        conversation={toggle(side, "conversation", setSide)}
      />
      <IdeColumns
        workspaceId={workspaceId}
        projectId={projectId}
        title={project.name}
        running={running}
        run={run}
        agents={agents}
        gitChanges={gitChanges}
        view={view}
        onView={setView}
        active={active}
        onActive={setActive}
        side={side}
        onSide={setSide}
        onSettings={() => setSettings("open")}
      />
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
