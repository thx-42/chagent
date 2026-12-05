import { z } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { errorText } from "../settings/errors.ts";
import { useWorkflow, useWorkflowRuns, useWorkflows } from "./queries.ts";
import { statesOf } from "./run-cells.ts";
import { RunsPanel } from "./runs-panel.tsx";
import { WorkflowBar } from "./workflow-bar.tsx";
import { WorkflowCanvas } from "./workflow-canvas.tsx";

/** `id`: the open workflow; the first of the list when absent. */
export const workflowsSearchSchema = z.object({
  id: z.string().optional().catch(undefined),
});

function Centered({
  children,
  role,
  danger,
}: {
  children: string;
  role?: "alert";
  danger?: boolean;
}) {
  return (
    <div className="flex flex-1 items-center justify-center p-6 text-center text-sm">
      <p role={role} className={danger ? "text-danger" : "text-muted"}>
        {children}
      </p>
    </div>
  );
}

/** The workspace's workflows: read, launch and switch on or off. */
export function WorkflowsPage({
  workspaceId,
  id,
}: {
  workspaceId: string;
  id: string | undefined;
}) {
  const { t } = useTranslation(["workflows", "common"]);
  const list = useWorkflows(workspaceId);
  const summaries = list.data?.workflows ?? [];
  const selectedId = id ?? summaries[0]?.id;
  const detail = useWorkflow(workspaceId, selectedId);
  const runs = useWorkflowRuns(workspaceId, selectedId);
  const [runsOpen, setRunsOpen] = useState(false);
  const [pickedRunId, setPickedRunId] = useState<string>();

  if (list.isPending) return <Centered>{t("common:loading")}</Centered>;
  if (list.isError) {
    return (
      <Centered role="alert" danger>
        {errorText(list.error)}
      </Centered>
    );
  }
  if (selectedId === undefined) return <Centered>{t("page.empty")}</Centered>;

  const summary = summaries.find((entry) => entry.id === selectedId);
  const runList = runs.data?.runs ?? [];
  const shownRun = runList.find((run) => run.id === pickedRunId) ?? runList[0];
  const states = shownRun === undefined ? undefined : statesOf(shownRun);
  const lastRun = runList[0] ?? summary?.lastRun;

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <WorkflowBar
        workspaceId={workspaceId}
        workflows={summaries}
        selectedId={selectedId}
        workflow={detail.data}
        lastRun={lastRun}
        runsOpen={runsOpen}
        onToggleRuns={() => setRunsOpen((open) => !open)}
      />
      <div className="relative flex min-h-0 flex-1 flex-col">
        {detail.data === undefined ? (
          <Centered
            {...(detail.isError ? { role: "alert", danger: true } : {})}
          >
            {detail.isError ? errorText(detail.error) : t("common:loading")}
          </Centered>
        ) : (
          <WorkflowCanvas
            graph={detail.data.graph}
            {...(states === undefined ? {} : { states })}
            className="min-h-0 flex-1"
          />
        )}
        {runsOpen && detail.data !== undefined ? (
          <RunsPanel
            graph={detail.data.graph}
            runs={runList}
            selectedRunId={shownRun?.id}
            onSelect={setPickedRunId}
            onClose={() => setRunsOpen(false)}
          />
        ) : null}
      </div>
    </section>
  );
}
