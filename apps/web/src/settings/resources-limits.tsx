import type { WorkspaceLimitsView } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { currentLocale } from "../i18n/i18n.ts";
import { Button } from "../ui/button.tsx";
import { errorText } from "./errors.ts";
import { LimitField } from "./limit-field.tsx";
import { fieldText, parseGigabytes, parseWhole } from "./limits-model.ts";
import { useSetWorkspaceLimits } from "./limits-queries.ts";
import { gigabytes } from "./resources-model.ts";
import { Section } from "./section.tsx";

const gibibyte = 1024 ** 3;

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="row flex h-9 items-center justify-between rounded-sm px-2.5">
      <span className="t2">{label}</span>
      <span className="num">{value}</span>
    </div>
  );
}

function LimitsForm({
  workspaceId,
  view,
  onDone,
}: {
  workspaceId: string;
  view: WorkspaceLimitsView;
  onDone: () => void;
}) {
  const { t } = useTranslation("settings");
  const locale = currentLocale();
  const save = useSetWorkspaceLimits(workspaceId);
  const { limits } = view;
  const [cpus, setCpus] = useState(fieldText(limits.cpus, locale));
  const [memory, setMemory] = useState(
    fieldText(
      limits.memoryBytes === null ? null : limits.memoryBytes / gibibyte,
      locale,
    ),
  );
  const [vmHours, setVmHours] = useState(
    fieldText(limits.vmHours ?? null, locale),
  );
  const parsed = {
    cpus: parseWhole(cpus),
    memoryBytes: parseGigabytes(memory),
    vmHours: parseWhole(vmHours),
  };
  const submit = () => {
    const { cpus, memoryBytes, vmHours } = parsed;
    if (cpus === undefined || memoryBytes === undefined) return;
    if (vmHours === undefined) return;
    save.mutate({ cpus, memoryBytes, vmHours }, { onSuccess: onDone });
  };
  const invalid = Object.values(parsed).includes(undefined);
  return (
    <form
      className="card flex flex-col gap-3 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="grid grid-cols-3 gap-3">
        <LimitField
          label={t("resources.limits.cpusField")}
          value={cpus}
          placeholder={t("resources.limits.none")}
          onChange={setCpus}
        />
        <LimitField
          label={t("resources.limits.memoryField")}
          value={memory}
          placeholder={t("resources.limits.none")}
          onChange={setMemory}
        />
        <LimitField
          label={t("resources.limits.vmHoursField")}
          value={vmHours}
          placeholder={t("resources.limits.none")}
          onChange={setVmHours}
        />
      </div>
      {invalid ? (
        <p className="t3 text-xs">{t("resources.limits.invalid")}</p>
      ) : null}
      {save.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(save.error)}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onDone}>
          {t("resources.limits.cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={invalid || save.isPending}>
          {t("resources.limits.save")}
        </Button>
      </div>
    </form>
  );
}

/** The workspace's limits, as the board's « Limites » card, with their editor. */
export function ResourceLimits({
  workspaceId,
  view,
}: {
  workspaceId: string;
  view: WorkspaceLimitsView;
}) {
  const { t } = useTranslation("settings");
  const locale = currentLocale();
  const [editing, setEditing] = useState(false);
  const { cpus, memoryBytes, vmHours } = view.limits;
  const none = t("resources.limits.none");
  return (
    <Section
      title={t("resources.limits.title")}
      action={
        view.canEdit && !editing ? (
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
            {t("resources.limits.edit")}
          </Button>
        ) : null
      }
    >
      {editing ? (
        <LimitsForm
          workspaceId={workspaceId}
          view={view}
          onDone={() => setEditing(false)}
        />
      ) : (
        <div className="card grid grid-cols-3 gap-x-3 p-1.5">
          <Row
            label={t("resources.tiles.cpus")}
            value={cpus === null ? none : t("resources.cores", { count: cpus })}
          />
          <Row
            label={t("resources.tiles.memory")}
            value={
              memoryBytes === null
                ? none
                : t("resources.gb", { value: gigabytes(memoryBytes, locale) })
            }
          />
          <Row
            label={t("resources.limits.vmHoursField")}
            value={
              vmHours === null || vmHours === undefined
                ? none
                : t("resources.limits.vmHoursValue", { value: vmHours })
            }
          />
        </div>
      )}
    </Section>
  );
}
