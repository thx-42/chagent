import type { Project, ProjectSize } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormDialog, fieldClass } from "../app-views/form-dialog.tsx";
import { cn } from "../lib/cn.ts";
import { useRunCommand } from "./ide/run-queries.ts";
import { Choice, Section } from "./new-project-dialog.tsx";
import { AgentsSection } from "./project-agents-section.tsx";
import {
  idleChoices,
  type SettingsDraft,
  settingsDraftOf,
  sizeChoices,
  sizeFigures,
  updateBody,
} from "./project-form.ts";
import { GitKeySection } from "./project-git-key.tsx";
import { VariablesSection } from "./project-variables.tsx";
import { useUpdateProject } from "./queries.ts";

const blockedRanges = "192.168.0.0/16 · 10.0.0.0/8";

/** The bridge is chosen when the environment starts: switched only while it is off (D-156). */
function NetworkSection({
  draft,
  readOnly,
  running,
  set,
}: {
  draft: SettingsDraft;
  readOnly: boolean;
  running: boolean;
  set: (patch: Partial<SettingsDraft>) => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <Section title={t("settings.network")}>
      <div className="flex min-h-[46px] items-center gap-4 border-b border-line text-[13px]">
        <span className="w-[180px] flex-none text-ink-2">
          {t("settings.localNetwork")}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={draft.localNetwork}
          aria-label={t("settings.localNetwork")}
          disabled={readOnly || running}
          className={cn("switch", draft.localNetwork && "on")}
          onClick={() => set({ localNetwork: !draft.localNetwork })}
        />
        <span className="flex-1" />
        {running ? (
          <span className="t3 text-xs">{t("settings.stopFirst")}</span>
        ) : draft.localNetwork ? null : (
          <span className="t3 mono text-xs">
            {t("settings.blocked", { ranges: blockedRanges })}
          </span>
        )}
      </div>
    </Section>
  );
}

/** The command « Lancer » runs; the detected one shows while the field is empty. */
function RunCommandField({
  workspaceId,
  project,
  draft,
  readOnly,
  focus,
  set,
}: {
  workspaceId: string;
  project: Project;
  draft: SettingsDraft;
  readOnly: boolean;
  focus: boolean;
  set: (patch: Partial<SettingsDraft>) => void;
}) {
  const { t } = useTranslation("projects");
  const run = useRunCommand(
    workspaceId,
    project.id,
    project.state === "running",
  );
  const detected = run.data?.detected ? run.data.command : null;
  return (
    <input
      aria-label={t("settings.runCommand")}
      placeholder={detected ?? t("settings.runCommandExample")}
      value={draft.runCommand}
      maxLength={500}
      autoComplete="off"
      spellCheck={false}
      // biome-ignore lint/a11y/noAutofocus: « Lancer » without a command opens the settings on this field.
      autoFocus={focus}
      disabled={readOnly}
      onChange={(event) => set({ runCommand: event.target.value })}
      className={cn(fieldClass, "mono")}
    />
  );
}

/** The command « Problèmes » runs; package.json's scripts stand in while it is empty. */
function CheckCommandField({
  draft,
  readOnly,
  set,
}: {
  draft: SettingsDraft;
  readOnly: boolean;
  set: (patch: Partial<SettingsDraft>) => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <input
      aria-label={t("settings.checkCommand")}
      placeholder={t("settings.checkCommandDetected")}
      value={draft.checkCommand}
      maxLength={500}
      autoComplete="off"
      spellCheck={false}
      disabled={readOnly}
      onChange={(event) => set({ checkCommand: event.target.value })}
      className={cn(fieldClass, "mono")}
    />
  );
}

function NameField({
  draft,
  readOnly,
  set,
}: {
  draft: SettingsDraft;
  readOnly: boolean;
  set: (patch: Partial<SettingsDraft>) => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <input
      aria-label={t("form.name")}
      value={draft.name}
      maxLength={60}
      autoComplete="off"
      disabled={readOnly}
      onChange={(event) => set({ name: event.target.value })}
      className={fieldClass}
    />
  );
}

/** The settings of a project: opened read-only when it is archived. */
export function ProjectSettingsDialog({
  workspaceId,
  project,
  focusRunCommand = false,
  onClose,
}: {
  workspaceId: string;
  project: Project;
  /** Opened by « Lancer » without a command: the cursor goes to that field. */
  focusRunCommand?: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation("projects");
  const update = useUpdateProject(workspaceId, project.id);
  const [draft, setDraft] = useState(() => settingsDraftOf(project));
  const set = (patch: Partial<SettingsDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const readOnly = project.state === "archived";
  const running = ["running", "starting", "stopping"].includes(project.state);
  const body = readOnly ? undefined : updateBody(project, draft);
  return (
    <FormDialog
      wide
      title={t("settings.title")}
      submitLabel={t("settings.save")}
      canSubmit={body !== undefined}
      state={update}
      onClose={onClose}
      onSubmit={() => {
        if (body) update.mutate(body, { onSuccess: onClose });
      }}
    >
      <Section title={t("settings.general")}>
        <NameField draft={draft} readOnly={readOnly} set={set} />
      </Section>
      <Section title={t("settings.runCommand")}>
        <RunCommandField
          workspaceId={workspaceId}
          project={project}
          draft={draft}
          readOnly={readOnly}
          focus={focusRunCommand}
          set={set}
        />
      </Section>
      <Section title={t("settings.checkCommand")}>
        <CheckCommandField draft={draft} readOnly={readOnly} set={set} />
      </Section>
      <Section title={t("settings.resources")}>
        <div className="flex items-center gap-3.5">
          <Choice<ProjectSize>
            values={sizeChoices}
            value={draft.size}
            disabled={readOnly}
            label={(size) => t(`form.sizes.${size}`)}
            onChange={(size) => set({ size })}
          />
          {draft.size === "custom" ? null : (
            <span className="mono t3 text-xs">
              {t("sizeLine", sizeFigures(draft.size))}
            </span>
          )}
        </div>
        <Choice
          values={idleChoices}
          value={draft.idleMinutes}
          disabled={readOnly}
          label={(minutes) => t(`form.idles.${minutes ?? "never"}`)}
          onChange={(idleMinutes) => set({ idleMinutes })}
        />
      </Section>
      <NetworkSection
        draft={draft}
        readOnly={readOnly}
        running={running}
        set={set}
      />
      <VariablesSection
        workspaceId={workspaceId}
        variables={draft.variables}
        readOnly={readOnly}
        onChange={(variables) => set({ variables })}
      />
      <GitKeySection
        workspaceId={workspaceId}
        credential={draft.credential}
        readOnly={readOnly}
        onChange={(credential) => set({ credential })}
      />
      <AgentsSection
        workspaceId={workspaceId}
        projectId={project.id}
        readOnly={readOnly}
      />
    </FormDialog>
  );
}
