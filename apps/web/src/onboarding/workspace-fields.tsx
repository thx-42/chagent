import {
  type CreateWorkspace,
  localeFlags,
  localeNames,
  locales,
  type Workspace,
  workspaceSchema,
} from "@felis/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { lookOf, startingChoice } from "../app-views/face-choice.tsx";
import { currentLocale } from "../i18n/i18n.ts";
import { api } from "../lib/api.ts";
import { uploadWorkspacePhoto } from "../settings/upload-avatar.ts";
import { Input } from "../ui/input.tsx";
import { FacePicker } from "./face-picker.tsx";
import { buildWorkspaceBody, detectedTimeZone, timeZones } from "./form.ts";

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

/** What is typed for a new workspace, and its creation. */
export function useWorkspaceForm(
  onCreated: (workspace: Workspace) => unknown,
  options: { takeSpaceProviders?: boolean } = {},
) {
  const [name, setName] = useState("");
  const [locale, setLocale] = useState<string>(currentLocale);
  const [timezone, setTimezone] = useState(detectedTimeZone);
  const [face, setFace] = useState(() => startingChoice());
  const queryClient = useQueryClient();
  // A photo that fails to upload is retried on the workspace already created.
  const created = useRef<Workspace>(undefined);
  const mutation = useMutation({
    mutationFn: async () => {
      if (created.current === undefined) {
        const { icon, cat, color } = lookOf(face);
        const body: CreateWorkspace = {
          ...buildWorkspaceBody({
            name,
            icon,
            ...(cat && { cat }),
            locale,
            timezone,
            color,
          }),
          ...options,
        };
        created.current = await api("/api/workspaces", workspaceSchema, {
          body,
        });
      }
      const workspace = created.current;
      if (face.kind === "image" && face.photo !== undefined) {
        const { file, area } = face.photo;
        await uploadWorkspacePhoto(workspace.id, file, area);
      }
      return workspace;
    },
    onSuccess: async (workspace) => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      return onCreated(workspace);
    },
  });
  return {
    name,
    setName,
    locale,
    setLocale,
    timezone,
    setTimezone,
    face,
    setFace,
    mutation,
  };
}

export function WorkspaceFields({
  form,
}: {
  form: ReturnType<typeof useWorkspaceForm>;
}) {
  const { t } = useTranslation("onboarding");
  const { name } = form;
  const [options, setOptions] = useState(false);
  return (
    <>
      <FacePicker name={name} face={form.face} onChange={form.setFace} />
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
