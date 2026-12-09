import {
  type CreateWorkspace,
  localeFlags,
  localeNames,
  locales,
  WORKSPACE_COLORS,
  type Workspace,
  workspaceSchema,
} from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type CSSProperties, useState } from "react";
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

const fieldClass = "field label";

const selectClass = "input";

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
              {localeFlags[option]} {localeNames[option]}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor="workspace-timezone" className={fieldClass}>
        {t("workspace.timezoneLabel")}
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

/** The eight colours a workspace may take, faded behind its name. */
function ColorChoice({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  const { t } = useTranslation("onboarding");
  return (
    <fieldset className="field border-0 p-0">
      <legend className="label mb-1.5">{t("workspace.colorLabel")}</legend>
      <div className="flex flex-wrap gap-2">
        {WORKSPACE_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={color}
            aria-pressed={color === value}
            onClick={() => onChange(color)}
            style={{ background: color }}
            className="size-7 rounded-full aria-pressed:shadow-[0_0_0_2px_var(--surface),0_0_0_4px_var(--ink)]"
          />
        ))}
      </div>
    </fieldset>
  );
}

/** What is typed for a new workspace, and its creation. */
export function useWorkspaceForm(onCreated: (workspace: Workspace) => unknown) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  const [locale, setLocale] = useState<string>(currentLocale);
  const [timezone, setTimezone] = useState(detectedTimeZone);
  const [color, setColor] = useState<string>(WORKSPACE_COLORS[0]);
  const queryClient = useQueryClient();
  const preview = icon.trim() || defaultIcon(name);
  const mutation = useMutation({
    mutationFn: async () => {
      const body: CreateWorkspace = buildWorkspaceBody({
        name,
        icon: preview,
        locale,
        timezone,
        color,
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
    color,
    setColor,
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
  const [options, setOptions] = useState(false);
  return (
    <>
      <div className="flex items-end gap-3">
        <span
          aria-hidden="true"
          style={{ "--ws": form.color } as CSSProperties}
          className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-md bg-raised text-2xl font-semibold text-ink shadow-[inset_0_0_0_1.5px_var(--ws)]"
        >
          <span className="fade fade-down o-40 h-14 [--fade:var(--ws)]" />
          <span className="relative">{preview}</span>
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
      <ColorChoice value={form.color} onChange={form.setColor} />
      {options ? (
        <WorkspaceOptions
          locale={form.locale}
          timezone={form.timezone}
          onLocale={form.setLocale}
          onTimezone={form.setTimezone}
        />
      ) : (
        <p className="flex items-center gap-2 text-[13px] text-ink-3">
          {t("workspace.detected", {
            locale:
              localeNames[form.locale as keyof typeof localeNames] ??
              form.locale,
            timezone: form.timezone,
          })}
          <button
            type="button"
            onClick={() => setOptions(true)}
            className="font-medium text-accent"
          >
            {t("workspace.change")}
          </button>
        </p>
      )}
    </>
  );
}
