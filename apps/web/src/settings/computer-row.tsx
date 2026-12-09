import type { WorkspaceComputer } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { AgentChecks } from "../picker/agent-checks.tsx";
import type { Pickable } from "../picker/pickable.ts";
import { Button } from "../ui/button.tsx";

export type ComputerActions = {
  screen: (computer: WorkspaceComputer) => void;
  power: (computer: WorkspaceComputer) => void;
  rename: (computer: WorkspaceComputer, name: string | null) => void;
  remove: (computer: WorkspaceComputer) => void;
  allow: (
    computer: WorkspaceComputer,
    agentId: string,
    allowed: boolean,
  ) => void;
};

export type ComputerAgent = Pickable;

/** Who may use this computer: what is ticked is all there is to know. */
function AllowedAgents({
  computer,
  label,
  agents,
  onAllow,
}: {
  computer: WorkspaceComputer;
  label: string;
  agents: readonly ComputerAgent[];
  onAllow: (agentId: string, allowed: boolean) => void;
}) {
  const { t } = useTranslation("computer");
  return (
    <div className="flex flex-col gap-1">
      <span aria-hidden="true" className="eyebrow">
        {t("computers.allowed")}
      </span>
      <AgentChecks
        legend={t("computers.allowedLegend", { name: label })}
        hideLegend
        options={agents}
        picked={computer.agentIds}
        onToggle={onAllow}
      />
      {computer.agentIds.length === 0 ? (
        <span className="text-xs text-warn">{t("computers.nobody")}</span>
      ) : null}
    </div>
  );
}

function StateDot({ state }: { state: WorkspaceComputer["state"] }) {
  const { t } = useTranslation("computer");
  const tone =
    state === "running"
      ? ""
      : state === "error"
        ? "err"
        : state === "stopped"
          ? "off"
          : "busy";
  return (
    <span className={cn("flex items-center gap-2", tone ? "t3" : "t2")}>
      <i aria-hidden="true" className={cn("dot", tone)} />
      {t(`computers.states.${state}`)}
    </span>
  );
}

function RenameForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: string;
  onSave: (name: string | null) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("computer");
  const [name, setName] = useState(initial);
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const value = name.trim();
        onSave(value === "" ? null : value);
      }}
    >
      <input
        value={name}
        maxLength={60}
        placeholder={t("computers.namePlaceholder")}
        onChange={(event) => setName(event.target.value)}
        className="input w-auto"
      />
      <Button type="submit" size="sm">
        {t("computers.save")}
      </Button>
      <Button variant="ghost" size="sm" onClick={onCancel}>
        {t("computers.cancel")}
      </Button>
    </form>
  );
}

function RowButtons({
  computer,
  label,
  onScreen,
  onPower,
  onRename,
  onRemove,
}: {
  computer: WorkspaceComputer;
  label: string;
  onScreen: () => void;
  onPower: () => void;
  onRename: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation("computer");
  return (
    <>
      <Button variant="secondary" size="sm" onClick={onScreen}>
        {t("computers.screen")}
      </Button>
      <Button variant="secondary" size="sm" onClick={onPower}>
        {t(computer.state === "running" ? "computers.stop" : "computers.start")}
      </Button>
      <Button variant="secondary" size="sm" onClick={onRename}>
        {t("computers.rename")}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="btn-danger"
        disabled={computer.holderAgentId !== null}
        onClick={() => {
          if (window.confirm(t("computers.removeConfirm", { name: label }))) {
            onRemove();
          }
        }}
      >
        {t("computers.remove")}
      </Button>
    </>
  );
}

/** One shared computer: its state, its holder and the ways to change it. */
export function ComputerRow({
  computer,
  holderName,
  agents,
  actions,
}: {
  computer: WorkspaceComputer;
  holderName: string | undefined;
  agents: readonly ComputerAgent[];
  actions: ComputerActions;
}) {
  const { t } = useTranslation("computer");
  const [editing, setEditing] = useState(false);
  const label =
    computer.name ?? t("computers.number", { number: computer.number });
  const holder = holderName ?? computer.holderAgentId;
  return (
    <li className="card flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <StateDot state={computer.state} />
        {editing ? (
          <RenameForm
            initial={computer.name ?? ""}
            onSave={(name) => {
              actions.rename(computer, name);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <strong className="mr-auto font-semibold">{label}</strong>
        )}
        {editing ? null : (
          <RowButtons
            computer={computer}
            label={label}
            onScreen={() => actions.screen(computer)}
            onPower={() => actions.power(computer)}
            onRename={() => setEditing(true)}
            onRemove={() => actions.remove(computer)}
          />
        )}
      </div>
      <small className="t3 text-xs">
        {holder === null
          ? t("computers.free")
          : t("computers.usedBy", { name: holder })}
        {computer.takenOver ? ` · ${t("computers.takenOver")}` : ""}
      </small>
      <AllowedAgents
        computer={computer}
        label={label}
        agents={agents}
        onAllow={(agentId, allowed) =>
          actions.allow(computer, agentId, allowed)
        }
      />
    </li>
  );
}
