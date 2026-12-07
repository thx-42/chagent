import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMe } from "../../onboarding/queries.ts";
import { errorText } from "../../settings/errors.ts";
import { Button } from "../../ui/button.tsx";
import { useProjectTree } from "../ide-queries.ts";
import { machineName } from "../machine-name.ts";
import { useMachines, useProjects, useStartProject } from "../queries.ts";
import { ActivityBar, type IdeView } from "./activity-bar.tsx";
import { BottomPanel } from "./bottom-panel.tsx";
import { EditorTabs } from "./editor-tabs.tsx";
import { FileEditor } from "./file-editor.tsx";
import { FileTree } from "./file-tree.tsx";
import { languageOf } from "./language.ts";
import { ProjectBar } from "./project-bar.tsx";
import { SearchPanel } from "./search-panel.tsx";
import { StatusBar } from "./status-bar.tsx";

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

/** The paths whose buffer holds changes not yet saved. */
function useDirtyPaths() {
  const [dirty, setDirty] = useState<ReadonlySet<string>>(new Set());
  const markDirty = useCallback((path: string, value: boolean) => {
    setDirty((old) => {
      if (old.has(path) === value) return old;
      const next = new Set(old);
      if (value) next.add(path);
      else next.delete(path);
      return next;
    });
  }, []);
  return { dirty, markDirty };
}

/** The files, the tabs and the editor of a running project. */
function Workbench({
  workspaceId,
  projectId,
  title,
  view,
  active,
  onActive,
}: Ids & {
  title: string;
  view: IdeView;
  active: string | null;
  onActive: (path: string | null) => void;
}) {
  const queryClient = useQueryClient();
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
  const closeFile = (path: string) => {
    const rest = open.filter((entry) => entry !== path);
    setOpen(rest);
    if (active === path) onActive(rest[rest.length - 1] ?? null);
  };
  return (
    <>
      {view === "search" ? (
        <SearchPanel
          workspaceId={workspaceId}
          projectId={projectId}
          onOpen={openAt}
        />
      ) : (
        <FileTree
          title={title}
          files={tree.data?.files ?? []}
          truncated={tree.data?.truncated ?? false}
          active={active}
          onOpen={openFile}
          onRefresh={() =>
            void queryClient.invalidateQueries({
              queryKey: ["project-tree", workspaceId, projectId],
            })
          }
        />
      )}
      <main className="flex min-w-0 flex-1 flex-col bg-bg">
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
            <FileEditor
              workspaceId={workspaceId}
              projectId={projectId}
              path={path}
              reveal={reveal?.path === path ? reveal : null}
              onDirty={(value) => markDirty(path, value)}
            />
          </div>
        ))}
        <BottomPanel workspaceId={workspaceId} projectId={projectId} />
      </main>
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
  const { t } = useTranslation("projects");
  const project = projects.data?.projects.find(
    (entry) => entry.id === projectId,
  );
  if (project === undefined) {
    return projects.isError ? (
      <p role="alert" className="p-6 text-sm text-danger">
        {errorText(projects.error)}
      </p>
    ) : null;
  }
  const machine = machineName(machines, project.machineId, t("machine.local"));
  const color = me.data?.workspaces.find((w) => w.id === workspaceId)?.color;
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-bg text-ink">
      <ProjectBar
        project={project}
        machine={machine}
        workspaceId={workspaceId}
        color={color}
      />
      <div className="flex min-h-0 flex-1">
        <ActivityBar view={view} onView={setView} />
        {project.state === "running" ? (
          <Workbench
            workspaceId={workspaceId}
            projectId={projectId}
            title={project.name}
            view={view}
            active={active}
            onActive={setActive}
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
    </div>
  );
}
