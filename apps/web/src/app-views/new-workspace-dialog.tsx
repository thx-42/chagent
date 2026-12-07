import {
  type CreateWorkspace,
  localeNames,
  locales,
  type Workspace,
  workspaceSchema,
} from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNewAgent } from "../birth/new-agent.tsx";
import { currentLocale } from "../i18n/i18n.ts";
import { api } from "../lib/api.ts";
import {
  buildWorkspaceBody,
  defaultIcon,
  detectedTimeZone,
  iconInput,
  timeZones,
} from "../onboarding/form.ts";
import { FormDialog, fieldClass, NameField } from "./form-dialog.tsx";

const zones = timeZones();

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={fieldClass}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/**
 * A new workspace, asked in a dialog over the page one is on, so the tabs stay
 * and it can be given up. Its first agent follows in the agent dialog.
 */
export function NewWorkspaceDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation("onboarding");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const newAgent = useNewAgent();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  const [locale, setLocale] = useState<string>(currentLocale);
  const [timezone, setTimezone] = useState(detectedTimeZone);
  const mutation = useMutation({
    mutationFn: (body: CreateWorkspace) =>
      api("/api/workspaces", workspaceSchema, { body }),
    onSuccess: async (workspace: Workspace) => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      onClose();
      await navigate({
        to: "/w/$workspaceId",
        params: { workspaceId: workspace.id },
      });
      newAgent(workspace.id);
    },
  });
  const preview = icon.trim() || defaultIcon(name);
  return (
    <FormDialog
      title={t("workspace.newTitle")}
      submitLabel={t("workspace.create")}
      canSubmit={name.trim() !== ""}
      state={mutation}
      onClose={onClose}
      onSubmit={() =>
        mutation.mutate(
          buildWorkspaceBody({ name, icon: preview, locale, timezone }),
        )
      }
    >
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="grid size-11 shrink-0 place-items-center rounded-md border border-line bg-human-soft text-lg font-semibold text-human"
        >
          {preview}
        </span>
        <input
          aria-label={t("workspace.iconLabel")}
          placeholder={t("workspace.iconLabel")}
          value={icon}
          onChange={(event) => setIcon(iconInput(event.target.value))}
          autoComplete="off"
          className={fieldClass}
        />
      </div>
      <NameField
        label={t("workspace.nameLabel")}
        value={name}
        onChange={setName}
      />
      <Select
        label={t("workspace.localeLabel")}
        value={locale}
        onChange={setLocale}
        options={locales.map((value) => ({
          value,
          label: localeNames[value],
        }))}
      />
      <Select
        label={t("workspace.timezoneLabel")}
        value={timezone}
        onChange={setTimezone}
        options={zones.map((zone) => ({ value: zone, label: zone }))}
      />
    </FormDialog>
  );
}
