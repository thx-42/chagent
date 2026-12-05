import type {
  WorkflowDetail,
  WorkflowRunView,
  WorkflowSummary,
} from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { currentLocale } from "../i18n/i18n.ts";
import { cn } from "../lib/cn.ts";
import { errorText } from "../settings/errors.ts";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { NewWorkflowButton } from "./new-workflow.tsx";
import { useLaunchWorkflow, useSaveWorkflow } from "./queries.ts";
import { timeLabel } from "./run-cells.ts";
import { RUNS_PANEL_ID } from "./runs-panel.tsx";

type LastRun = Pick<WorkflowRunView, "startedAt" | "status">;

function WorkflowTab({
  workspaceId,
  workflow,
  current,
}: {
  workspaceId: string;
  workflow: WorkflowSummary;
  current: boolean;
}) {
  return (
    <Link
      to="/w/$workspaceId/workflows"
      params={{ workspaceId }}
      search={{ id: workflow.id }}
      aria-current={current ? "page" : undefined}
      className={cn(
        "-mb-px inline-flex items-center gap-2 whitespace-nowrap rounded-t-sm border border-transparent px-3 py-2 text-sm no-underline",
        current && "border-line border-b-0 bg-surface font-semibold",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-2 w-2 rounded-full",
          workflow.active ? "bg-ok" : "bg-muted",
        )}
      />
      {workflow.name}
    </Link>
  );
}

/** The thin bar over the canvas: tabs, runs, launch and the on/off switch. */
export function WorkflowBar({
  workspaceId,
  workflows,
  selectedId,
  workflow,
  lastRun,
  runsOpen,
  onToggleRuns,
}: {
  workspaceId: string;
  workflows: readonly WorkflowSummary[];
  selectedId: string;
  workflow: WorkflowDetail | undefined;
  lastRun: LastRun | null | undefined;
  runsOpen: boolean;
  onToggleRuns: () => void;
}) {
  const { t } = useTranslation("workflows");
  const launch = useLaunchWorkflow(workspaceId, selectedId);
  const save = useSaveWorkflow(workspaceId, selectedId);
  const error = launch.error ?? save.error;

  function toggleActive(): void {
    if (workflow === undefined) return;
    save.mutate({
      name: workflow.name,
      description: workflow.description,
      graph: workflow.graph,
      active: !workflow.active,
    });
  }

  return (
    <header className="flex flex-none flex-wrap items-end justify-between gap-3 border-b border-line bg-bg px-3 pt-2">
      <nav
        aria-label={t("bar.label")}
        className="flex min-w-0 items-end gap-1 overflow-x-auto"
      >
        {workflows.map((entry) => (
          <WorkflowTab
            key={entry.id}
            workspaceId={workspaceId}
            workflow={entry}
            current={entry.id === selectedId}
          />
        ))}
      </nav>
      <div className="mr-auto pb-1">
        <NewWorkflowButton workspaceId={workspaceId} />
      </div>
      <div className="flex flex-wrap items-center gap-2 pb-1">
        <Button
          variant="secondary"
          aria-expanded={runsOpen}
          aria-controls={RUNS_PANEL_ID}
          onClick={onToggleRuns}
          className="min-h-0 px-2 py-1 text-sm"
        >
          {t("bar.runs")}
          {lastRun === null || lastRun === undefined ? null : (
            <Badge>
              {timeLabel(lastRun.startedAt, currentLocale())} ·{" "}
              {t(`runStatus.${lastRun.status}`)}
            </Badge>
          )}
        </Button>
        <Button
          onClick={() => launch.mutate()}
          disabled={workflow === undefined || launch.isPending}
          className="min-h-0 px-2 py-1 text-sm"
        >
          {launch.isPending ? t("bar.launching") : t("bar.launch")}
        </Button>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            role="switch"
            className="accent-accent"
            aria-checked={workflow?.active ?? false}
            checked={workflow?.active ?? false}
            disabled={workflow === undefined || save.isPending}
            onChange={toggleActive}
          />
          {t("bar.active")}
        </label>
        {error === null ? null : (
          <p role="alert" className="text-xs text-danger">
            {errorText(error)}
          </p>
        )}
      </div>
    </header>
  );
}
