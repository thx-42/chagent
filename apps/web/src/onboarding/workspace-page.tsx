import {
  type CreateWorkspace,
  localeNames,
  locales,
  type Workspace,
  workspaceSchema,
} from "@chagent/shared";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { currentLocale } from "../i18n/i18n.ts";
import { api } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import {
  buildWorkspaceBody,
  defaultIcon,
  detectedTimeZone,
  iconInput,
  timeZones,
} from "./form.ts";
import { OnboardingLayout } from "./onboarding-layout.tsx";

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

function WorkspaceForm() {
  const { t } = useTranslation("onboarding");
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  const [locale, setLocale] = useState<string>(currentLocale);
  const [timezone, setTimezone] = useState(detectedTimeZone);
  const [error, setError] = useState<string>();
  const mutation = useMutation({
    mutationFn: (body: CreateWorkspace) =>
      api("/api/workspaces", workspaceSchema, { body }),
    onSuccess: (workspace: Workspace) =>
      navigate({
        to: "/welcome/$workspaceId/providers",
        params: { workspaceId: workspace.id },
      }),
  });
  const preview = icon.trim() || defaultIcon(name);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    try {
      await mutation.mutateAsync(
        buildWorkspaceBody({ name, icon: preview, locale, timezone }),
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : t("workspace.createFailed"),
      );
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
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
            onChange={(event) => setIcon(iconInput(event.target.value))}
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
          onChange={(event) => setName(event.target.value)}
          maxLength={64}
          autoComplete="off"
          autoFocus
          className="font-normal"
        />
      </label>
      <WorkspaceOptions
        locale={locale}
        timezone={timezone}
        onLocale={setLocale}
        onTimezone={setTimezone}
      />
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={mutation.isPending || name.trim() === ""}>
        {mutation.isPending ? t("workspace.creating") : t("workspace.continue")}
      </Button>
    </form>
  );
}

export function WorkspacePage() {
  const { t } = useTranslation("onboarding");
  return (
    <OnboardingLayout step={1} title={t("workspace.title")}>
      <p className="text-sm text-muted">{t("workspace.intro")}</p>
      <WorkspaceForm />
    </OnboardingLayout>
  );
}
