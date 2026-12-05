import type { ComputerStatus } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { useComputerRight } from "./queries.ts";

type Computer = ComputerStatus["computers"][number];

/** The computers of the workspace, ticked for those this agent may use. */
function AgentComputers({
  agentName,
  computers,
  busy,
  onAllow,
}: {
  agentName: string;
  computers: readonly Computer[];
  busy: boolean;
  onAllow: (computerId: string, allowed: boolean) => void;
}) {
  const { t } = useTranslation("computer");
  const label = (computer: Computer) =>
    computer.name ?? t("computers.number", { number: computer.number });
  const allowed = computers.filter((computer) => computer.allowed);
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-semibold">
        {t("agent.legend", { name: agentName })}
      </legend>
      {computers.map((computer) => (
        <label
          key={computer.id}
          className="flex cursor-pointer items-center gap-2 rounded-sm border border-line px-3 py-2 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft"
        >
          <input
            type="checkbox"
            className="accent-accent"
            checked={computer.allowed}
            disabled={busy}
            onChange={(event) => onAllow(computer.id, event.target.checked)}
          />
          {label(computer)}
        </label>
      ))}
      <p className={allowed.length === 0 ? "text-sm text-warn" : "text-sm"}>
        {allowed.length === 0
          ? t("agent.none", { name: agentName })
          : t("agent.some", {
              name: agentName,
              list: allowed.map(label).join(", "),
            })}
      </p>
    </fieldset>
  );
}

/** Which computers it has; a workspace without any gets its first here. */
export function ComputerRights({
  agentId,
  agentName,
  status,
  busy,
  onFirst,
}: {
  agentId: string;
  agentName: string;
  status: ComputerStatus;
  busy: boolean;
  onFirst: () => void;
}) {
  const { t } = useTranslation("computer");
  const right = useComputerRight();
  if (status.computers.length === 0) {
    return (
      <div className="grid justify-items-start gap-2">
        <p className="text-sm text-warn">
          {t("agent.none", { name: agentName })}
        </p>
        <Button disabled={busy} onClick={onFirst}>
          {t("agent.first")}
        </Button>
      </div>
    );
  }
  return (
    <>
      <AgentComputers
        agentName={agentName}
        computers={status.computers}
        busy={busy || right.isPending}
        onAllow={(computerId, allowed) =>
          right.mutate({ computerId, agentId, allowed })
        }
      />
      {right.error ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(right.error)}
        </p>
      ) : null}
    </>
  );
}
