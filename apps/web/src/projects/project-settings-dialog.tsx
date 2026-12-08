import type { Project } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormDialog } from "../app-views/form-dialog.tsx";
import { Choice, Section } from "./form-parts.tsx";
import { AgentsSection } from "./project-agents-section.tsx";
import {
  idleChoices,
  type SettingsDraft,
  settingsDraftOf,
  updateBody,
} from "./project-form.ts";
import { GitKeySection } from "./project-git-key.tsx";
import { VariablesSection } from "./project-variables.tsx";
import { useUpdateProject } from "./queries.ts";
import { ResourcesField } from "./resources-field.tsx";
import {
  GeneralTab,
  NetworkSection,
  type TabProps,
} from "./settings-fields.tsx";
import { type SettingsTab, SettingsTabs } from "./settings-tabs.tsx";

/** The fields of the chosen tab; the draft stays whole across tabs. */
function TabContent({ tab, ...props }: TabProps & { tab: SettingsTab }) {
  const { workspaceId, project, draft, readOnly, set } = props;
  const { t } = useTranslation("projects");
  const running = ["running", "starting", "stopping"].includes(project.state);
  switch (tab) {
    case "general":
      return <GeneralTab {...props} />;
    case "resources":
      return (
        <Section title={t("settings.resources")}>
          <ResourcesField
            value={draft.resources}
            disabled={readOnly}
            onChange={(patch) =>
              set({ resources: { ...draft.resources, ...patch } })
            }
          />
          <Choice
            values={idleChoices}
            value={draft.idleMinutes}
            disabled={readOnly}
            label={(minutes) => t(`form.idles.${minutes ?? "never"}`)}
            onChange={(idleMinutes) => set({ idleMinutes })}
          />
        </Section>
      );
    case "network":
      return (
        <NetworkSection
          draft={draft}
          readOnly={readOnly}
          running={running}
          set={set}
        />
      );
    case "variables":
      return (
        <VariablesSection
          workspaceId={workspaceId}
          variables={draft.variables}
          readOnly={readOnly}
          onChange={(variables) => set({ variables })}
        />
      );
    case "git":
      return (
        <GitKeySection
          workspaceId={workspaceId}
          credential={draft.credential}
          readOnly={readOnly}
          onChange={(credential) => set({ credential })}
        />
      );
    case "agents":
      return (
        <AgentsSection
          workspaceId={workspaceId}
          projectId={project.id}
          readOnly={readOnly}
        />
      );
  }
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
  const body = readOnly ? undefined : updateBody(project, draft);
  const [tab, setTab] = useState<SettingsTab>("general");
  return (
    <FormDialog
      large
      title={t("settings.title")}
      submitLabel={t("settings.save")}
      canSubmit={body !== undefined}
      state={update}
      onClose={onClose}
      onSubmit={() => {
        if (body) update.mutate(body, { onSuccess: onClose });
      }}
    >
      <SettingsTabs value={tab} onChange={setTab}>
        <TabContent
          tab={tab}
          workspaceId={workspaceId}
          project={project}
          draft={draft}
          readOnly={readOnly}
          focusRunCommand={focusRunCommand}
          set={set}
        />
      </SettingsTabs>
    </FormDialog>
  );
}
