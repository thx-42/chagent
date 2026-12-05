import type { WorkspaceComputer } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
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

export type ComputerAgent = { id: string; name: string };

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
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="sr-only">
        {t("computers.allowedLegend", { name: label })}
      </legend>
      <span aria-hidden="true" className="text-xs font-semibold text-muted">
        {t("computers.allowed")}
      </span>
      {agents.map((agent) => (
        <label
          key={agent.id}
          className="flex cursor-pointer items-center gap-1 rounded-sm border border-line px-2 py-1 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft"
        >
          <input
            type="checkbox"
            className="accent-accent"
            checked={computer.agentIds.includes(agent.id)}
            onChange={(event) => onAllow(agent.id, event.target.checked)}
          />
          {agent.name}
        </label>
      ))}
      {computer.agentIds.length === 0 ? (
        <span className="text-xs text-warn">{t("computers.nobody")}</span>
      ) : null}
    </fieldset>
  );
}

function StateDot({ state }: { state: WorkspaceComputer["state"] }) {
  const { t } = useTranslation("computer");
  const tone =
    state === "running"
      ? "bg-ok"
      : state === "error"
        ? "bg-danger"
        : state === "stopped"
          ? "bg-muted"
          : "bg-line";
  return (
    <span className="flex items-center gap-1 text-xs text-muted">
      <span aria-hidden="true" className={`size-2 rounded-full ${tone}`} />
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
        className="min-h-8 rounded-sm border border-line bg-sunken px-2 text-sm"
      />
      <Button type="submit" className="min-h-0 px-2 py-1">
        {t("computers.save")}
      </Button>
      <Button variant="ghost" className="min-h-0 px-2 py-1" onClick={onCancel}>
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
      <Button
        variant="secondary"
        className="min-h-0 px-2 py-1"
        onClick={onScreen}
      >
        {t("computers.screen")}
      </Button>
      <Button
        variant="secondary"
        className="min-h-0 px-2 py-1"
        onClick={onPower}
      >
        {t(computer.state === "running" ? "computers.stop" : "computers.start")}
      </Button>
      <Button
        variant="secondary"
        className="min-h-0 px-2 py-1"
        onClick={onRename}
      >
        {t("computers.rename")}
      </Button>
      <Button
        variant="ghost"
        className="min-h-0 px-2 py-1 text-danger"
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
    <li className="flex flex-col gap-2 border-b border-line py-3 last:border-b-0">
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
          <strong className="mr-auto">{label}</strong>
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
      <small className="text-xs text-muted">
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
