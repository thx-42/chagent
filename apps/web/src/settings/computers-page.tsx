import type { WorkspaceComputer } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAgents } from "../agents/queries.ts";
import {
  useAddComputer,
  useControlComputer,
  useRemoveComputer,
  useRenameComputer,
  useWorkspaceComputers,
} from "../computer/queries.ts";
import { ScreenPanel } from "../computer/screen-panel.tsx";
import { useMe } from "../onboarding/queries.ts";
import { Button } from "../ui/button.tsx";
import { type ComputerActions, ComputerRow } from "./computer-row.tsx";
import { errorText } from "./errors.ts";

/** The workspace's computers and the line of agents waiting for one. */
export function ComputersList({
  computers,
  waiting,
  agentName,
  actions,
}: {
  computers: WorkspaceComputer[];
  waiting: string[];
  agentName: (id: string) => string | undefined;
  actions: ComputerActions;
}) {
  const { t } = useTranslation("computer");
  return (
    <div className="flex flex-col gap-2">
      {computers.length === 0 ? (
        <p className="text-sm text-muted">{t("computers.empty")}</p>
      ) : (
        <ul className="flex flex-col">
          {computers.map((computer) => (
            <ComputerRow
              key={computer.id}
              computer={computer}
              holderName={
                computer.holderAgentId === null
                  ? undefined
                  : agentName(computer.holderAgentId)
              }
              actions={actions}
            />
          ))}
        </ul>
      )}
      {waiting.length === 0 ? null : (
        <p className="text-sm">
          {t("computers.waiting", {
            names: waiting.map((id) => agentName(id) ?? id).join(", "),
          })}
        </p>
      )}
    </div>
  );
}

function WorkspaceComputers({
  workspaceId,
  name,
  titled,
}: {
  workspaceId: string;
  name: string;
  titled: boolean;
}) {
  const { t } = useTranslation(["computer", "common"]);
  const list = useWorkspaceComputers(workspaceId);
  const agents = useAgents();
  const add = useAddComputer(workspaceId);
  const rename = useRenameComputer();
  const remove = useRemoveComputer();
  const control = useControlComputer();
  const [screen, setScreen] = useState<WorkspaceComputer>();
  const names = new Map(
    (agents.data?.agents ?? []).map((agent) => [agent.id, agent.name]),
  );
  const actions: ComputerActions = {
    screen: setScreen,
    power: (computer) =>
      control.mutate({
        computerId: computer.id,
        action: computer.state === "running" ? "stop" : "start",
      }),
    rename: (computer, next) =>
      rename.mutate({ computerId: computer.id, name: next }),
    remove: (computer) => remove.mutate(computer.id),
  };
  const failure =
    list.error ?? add.error ?? rename.error ?? remove.error ?? control.error;
  const data = list.data;
  const screenName =
    screen === undefined
      ? ""
      : (screen.name ??
        t("computer:computers.number", { number: screen.number }));
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">
          {titled
            ? t("computer:computers.titleNamed", { name })
            : t("computer:computers.title")}
        </h2>
        {data?.available ? (
          <Button
            variant="secondary"
            disabled={add.isPending}
            onClick={() => add.mutate()}
          >
            {t("computer:computers.add")}
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-muted">{t("computer:computers.intro")}</p>
      {failure ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(failure)}
        </p>
      ) : null}
      {list.isPending ? (
        <p className="text-sm text-muted">{t("common:loading")}</p>
      ) : null}
      {data?.available === false ? (
        <p className="text-sm text-muted">{t("computer:unavailable")}</p>
      ) : null}
      {data?.available ? (
        <ComputersList
          computers={data.computers}
          waiting={data.waiting}
          agentName={(id) => names.get(id)}
          actions={actions}
        />
      ) : null}
      {screen ? (
        <ScreenPanel
          computerId={screen.id}
          computerName={screenName}
          workspaceId={workspaceId}
          onClose={() => setScreen(undefined)}
          className="w-full border border-line"
        />
      ) : null}
    </section>
  );
}

/** ⚙ › Computers: the workspace's shared computers. */
export function ComputersPage() {
  const me = useMe();
  const workspaces = me.data?.workspaces ?? [];
  return (
    <div className="flex flex-col gap-8">
      {me.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(me.error)}
        </p>
      ) : null}
      {workspaces.map((workspace) => (
        <WorkspaceComputers
          key={workspace.id}
          workspaceId={workspace.id}
          name={workspace.name}
          titled={workspaces.length > 1}
        />
      ))}
    </div>
  );
}
