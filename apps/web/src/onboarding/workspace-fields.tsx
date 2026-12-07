import {
  type CreateWorkspace,
  localeNames,
  locales,
  type Workspace,
  workspaceSchema,
} from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { currentLocale } from "../i18n/i18n.ts";
import { api } from "../lib/api.ts";
import { Input } from "../ui/input.tsx";
import {
  buildWorkspaceBody,
  defaultIcon,
  detectedTimeZone,
  iconInput,
  timeZones,
} from "./form.ts";

const zones = timeZones();

const fieldClass = "flex flex-col gap-1 text-sm font-semibold";

const selectClass =
  "min-h-[var(--touch)] w-full rounded-md border border-line bg-sunken px-3 text-md text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

function WorkspaceOptions({
  locale,
  timezone,
  onLocale,
  onTimezone,
}: {
  locale: string;
  timezone: string;
  onLocale: (value: string) => void;
  onTimezone: (value: string) => void;
}) {
  const { t } = useTranslation("onboarding");
  return (
    <>
      <label htmlFor="workspace-locale" className={fieldClass}>
        {t("workspace.localeLabel")}
        <select
          id="workspace-locale"
          value={locale}
          onChange={(event) => onLocale(event.target.value)}
          className={selectClass}
        >
          {locales.map((option) => (
            <option key={option} value={option}>
              {localeNames[option]}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor="workspace-timezone" className={fieldClass}>
        {t("workspace.timezoneLabel")}
        <span className="text-xs font-normal text-muted">
          {t("workspace.timezoneHint")}
        </span>
        <select
          id="workspace-timezone"
          value={timezone}
          onChange={(event) => onTimezone(event.target.value)}
          className={selectClass}
        >
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/** What is typed for a new workspace, and its creation. */
export function useWorkspaceForm(onCreated: (workspace: Workspace) => unknown) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  const [locale, setLocale] = useState<string>(currentLocale);
  const [timezone, setTimezone] = useState(detectedTimeZone);
  const queryClient = useQueryClient();
  const preview = icon.trim() || defaultIcon(name);
  const mutation = useMutation({
    mutationFn: async () => {
      const body: CreateWorkspace = buildWorkspaceBody({
        name,
        icon: preview,
        locale,
        timezone,
      });
      return api("/api/workspaces", workspaceSchema, { body });
    },
    onSuccess: async (workspace) => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      return onCreated(workspace);
    },
  });
  return {
    name,
    setName,
    icon,
    setIcon,
    locale,
    setLocale,
    timezone,
    setTimezone,
    preview,
    mutation,
  };
}

export function WorkspaceFields({
  form,
}: {
  form: ReturnType<typeof useWorkspaceForm>;
}) {
  const { t } = useTranslation("onboarding");
  const { name, icon, preview } = form;
  return (
    <>
      <div className="flex items-end gap-3">
        <span
          aria-hidden="true"
          className="grid size-14 shrink-0 place-items-center rounded-md border border-line bg-human-soft text-2xl font-semibold text-human"
        >
          {preview}
        </span>
        <label htmlFor="workspace-icon" className={`${fieldClass} flex-1`}>
          {t("workspace.iconLabel")}
          <Input
            id="workspace-icon"
            value={icon}
            onChange={(event) => form.setIcon(iconInput(event.target.value))}
            autoComplete="off"
            placeholder={defaultIcon(name)}
            className="font-normal"
          />
        </label>
      </div>
      <label htmlFor="workspace-name" className={fieldClass}>
        {t("workspace.nameLabel")}
        <Input
          id="workspace-name"
          value={name}
          onChange={(event) => form.setName(event.target.value)}
          maxLength={64}
          autoComplete="off"
          autoFocus
          className="font-normal"
        />
      </label>
      <WorkspaceOptions
        locale={form.locale}
        timezone={form.timezone}
        onLocale={form.setLocale}
        onTimezone={form.setTimezone}
      />
    </>
  );
}
