import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormDialog, fieldClass } from "../app-views/form-dialog.tsx";
import { cn } from "../lib/cn.ts";
import { VaultItemPicker } from "../safe/vault-item-picker.tsx";
import { useVmAccounts } from "../settings/vm-queries.ts";
import {
  boatAccountOf,
  idleChoices,
  localMachineId,
  type MachineChoice,
  machineChoices,
  type ProjectDraft,
  projectBody,
  sizeChoices,
  sizeFigures,
} from "./project-form.ts";
import { useCreateProject, useMachines } from "./queries.ts";

export function Choice<T>({
  values,
  value,
  label,
  onChange,
  disabled = false,
}: {
  values: readonly T[];
  value: T;
  label: (value: T) => string;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="seg self-start">
      {values.map((entry) => (
        <button
          key={label(entry)}
          type="button"
          aria-pressed={entry === value}
          disabled={disabled}
          className={cn(entry === value && "on")}
          onClick={() => onChange(entry)}
        >
          {label(entry)}
        </button>
      ))}
    </div>
  );
}

export function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="eyebrow">{title}</div>
      {children}
    </section>
  );
}

function SourceFields({
  workspaceId,
  draft,
  set,
}: {
  workspaceId: string;
  draft: ProjectDraft;
  set: (patch: Partial<ProjectDraft>) => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <Section title={t("form.source")}>
      <Choice
        values={["empty", "clone"] as const}
        value={draft.source}
        label={(kind) => t(`form.sources.${kind}`)}
        onChange={(source) => set({ source })}
      />
      {draft.source === "clone" ? (
        <>
          <input
            aria-label={t("form.url")}
            placeholder={t("form.url")}
            value={draft.url}
            onChange={(event) => set({ url: event.target.value })}
            className={cn(fieldClass, "mono")}
          />
          <VaultItemPicker
            workspaceId={workspaceId}
            use="git"
            value={draft.credential}
            onChange={(credential) => set({ credential })}
            label={t("form.credential")}
          />
        </>
      ) : null}
    </Section>
  );
}

/** A boat VM connects with an SSH key of the vault; its disk is kept 14 days once off (D-164). */
function BoatKey({
  workspaceId,
  value,
  onChange,
}: {
  workspaceId: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <>
      <VaultItemPicker
        workspaceId={workspaceId}
        use="ssh"
        value={value}
        onChange={onChange}
        label={t("form.vmKey")}
      />
      <p className="t3 text-xs">{t("form.boatDisk")}</p>
    </>
  );
}

function MachineTiles({
  choices,
  value,
  onChange,
  children,
}: {
  choices: MachineChoice[];
  value: string;
  onChange: (id: string) => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("projects");
  return (
    <Section title={t("form.machine")}>
      <div className="grid grid-cols-3 gap-2.5">
        {choices.map((machine) => (
          <button
            key={machine.id}
            type="button"
            aria-pressed={machine.id === value}
            disabled={!machine.online}
            onClick={() => onChange(machine.id)}
            className={cn(
              "card flex flex-col gap-1.5 p-3 text-left text-[13px]",
              machine.id === value && "bg-hover",
            )}
          >
            <span className="flex items-center gap-2 font-semibold">
              <span className="flex-1 truncate">
                {machine.kind === "local" ? t("machine.local") : machine.name}
              </span>
              {machine.kind === "boat" ? null : (
                <span className={cn("dot", !machine.online && "off")} />
              )}
            </span>
            <span className="t2 text-xs">
              {t(`machine.kind.${machine.kind}`)}
            </span>
          </button>
        ))}
      </div>
      {children}
    </Section>
  );
}

const emptyDraft: ProjectDraft = {
  name: "",
  source: "empty",
  url: "",
  credential: "",
  machineId: localMachineId,
  vmKeyRef: "",
  size: "medium",
  idleMinutes: 60,
};

export function NewProjectDialog({
  workspaceId,
  onClose,
}: {
  workspaceId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation("projects");
  const create = useCreateProject(workspaceId);
  const [draft, setDraft] = useState<ProjectDraft>(emptyDraft);
  const set = (patch: Partial<ProjectDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const choices = machineChoices(
    useMachines().data ?? [],
    useVmAccounts(workspaceId).data ?? [],
  );
  const machineId = choices.some((choice) => choice.id === draft.machineId)
    ? draft.machineId
    : (choices[0]?.id ?? localMachineId);
  const body = projectBody({ ...draft, machineId });
  return (
    <FormDialog
      wide
      title={t("form.title")}
      submitLabel={t("form.create")}
      canSubmit={body !== undefined}
      state={create}
      onClose={onClose}
      onSubmit={() => {
        if (body) create.mutate(body, { onSuccess: onClose });
      }}
    >
      <Section title={t("form.name")}>
        <input
          aria-label={t("form.name")}
          placeholder={t("form.namePlaceholder")}
          value={draft.name}
          maxLength={60}
          autoComplete="off"
          onChange={(event) => set({ name: event.target.value })}
          className={fieldClass}
        />
        <p className="t3 text-xs">{t("form.nameHint")}</p>
      </Section>
      <SourceFields workspaceId={workspaceId} draft={draft} set={set} />
      <MachineTiles
        choices={choices}
        value={machineId}
        onChange={(machineId) => set({ machineId })}
      >
        {boatAccountOf(machineId) === null ? null : (
          <BoatKey
            workspaceId={workspaceId}
            value={draft.vmKeyRef}
            onChange={(vmKeyRef) => set({ vmKeyRef })}
          />
        )}
      </MachineTiles>
      <Section title={t("form.resources")}>
        <div className="flex items-center gap-3.5">
          <Choice
            values={sizeChoices}
            value={draft.size}
            label={(size) => t(`form.sizes.${size}`)}
            onChange={(size) => set({ size })}
          />
          <span className="mono t3 text-xs">
            {t("sizeLine", sizeFigures(draft.size))}
          </span>
        </div>
      </Section>
      <Section title={t("form.idle")}>
        <Choice
          values={idleChoices}
          value={draft.idleMinutes}
          label={(minutes) => t(`form.idles.${minutes ?? "never"}`)}
          onChange={(idleMinutes) => set({ idleMinutes })}
        />
      </Section>
    </FormDialog>
  );
}
