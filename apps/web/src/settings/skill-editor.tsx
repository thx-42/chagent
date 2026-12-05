import {
  type Skill,
  type SkillDetail,
  saveSkillSchema,
  skillNameSchema,
} from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "../i18n/i18n.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { errorText } from "./errors.ts";
import { SkillFiles } from "./skill-files.tsx";
import { useDeleteSkill, useSaveSkill, useSkill } from "./skill-queries.ts";

const labelClass = "flex flex-col gap-1 text-sm font-semibold";
const textClass =
  "min-h-[var(--touch)] w-full resize-y rounded-md border border-line bg-sunken px-3 py-2 font-mono text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

type Draft = { name: string; description: string; body: string };

/** The name's rule, shown under the field once something is typed. */
export function skillNameProblem(name: string): string | undefined {
  if (name === "") return undefined;
  return skillNameSchema.safeParse(name).success
    ? undefined
    : i18n.t("settings:skillEditor.nameHint");
}

export type SkillEditorFormProps = {
  creating: boolean;
  draft: Draft;
  error: string | undefined;
  busy: boolean;
  onChange: (change: Partial<Draft>) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete: (() => void) | undefined;
};

function SkillFields({
  creating,
  draft,
  onChange,
}: {
  creating: boolean;
  draft: Draft;
  onChange: (change: Partial<Draft>) => void;
}) {
  const { t } = useTranslation("settings");
  const problem = creating ? skillNameProblem(draft.name) : undefined;
  return (
    <>
      {creating ? (
        <label htmlFor="skill-name" className={labelClass}>
          {t("skillEditor.name")}
          <Input
            id="skill-name"
            value={draft.name}
            onChange={(event) => onChange({ name: event.target.value })}
            maxLength={64}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            placeholder={t("skillEditor.namePlaceholder")}
            className="font-mono font-normal"
          />
          {problem === undefined ? null : (
            <span className="text-xs font-normal text-danger">{problem}</span>
          )}
        </label>
      ) : null}
      <label htmlFor="skill-description" className={labelClass}>
        {t("skillEditor.description")}
        <Input
          id="skill-description"
          value={draft.description}
          onChange={(event) => onChange({ description: event.target.value })}
          maxLength={1024}
          placeholder={t("skillEditor.descriptionPlaceholder")}
          className="font-normal"
        />
      </label>
      <label htmlFor="skill-body" className={labelClass}>
        {t("skillEditor.body")}
        <textarea
          id="skill-body"
          value={draft.body}
          onChange={(event) => onChange({ body: event.target.value })}
          rows={12}
          maxLength={50000}
          spellCheck={false}
          placeholder={t("skillEditor.bodyPlaceholder")}
          className={textClass}
        />
      </label>
    </>
  );
}

/** The skill's fields, independent of where their values come from. */
export function SkillEditorForm({
  creating,
  draft,
  error,
  busy,
  onChange,
  onSave,
  onCancel,
  onDelete,
}: SkillEditorFormProps) {
  const { t } = useTranslation("settings");
  const ready =
    draft.description.trim() !== "" &&
    (!creating || skillNameSchema.safeParse(draft.name).success);
  return (
    <section className="flex flex-col gap-4 rounded-sm border border-accent bg-surface p-4">
      <h3 className="font-semibold">
        {creating
          ? t("skillEditor.new")
          : t("skillEditor.edit", { name: draft.name })}
      </h3>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSave();
        }}
      >
        <SkillFields creating={creating} draft={draft} onChange={onChange} />
        {error === undefined ? null : (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy || !ready}>
            {busy ? t("skillEditor.saving") : t("skillEditor.save")}
          </Button>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            {t("skillEditor.cancel")}
          </Button>
          {onDelete === undefined ? null : (
            <Button
              variant="ghost"
              className="ml-auto"
              onClick={onDelete}
              disabled={busy}
            >
              {t("skillEditor.delete")}
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}

function initialDraft(name: string | null, skill: Skill | undefined): Draft {
  return {
    name: name ?? "",
    description: skill?.description ?? "",
    body: skill?.body ?? "",
  };
}

function SkillEditorFields({
  workspaceId,
  name,
  skill,
  onClose,
}: {
  workspaceId: string;
  name: string | null;
  skill: Skill | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation("settings");
  const [draft, setDraft] = useState<Draft>(() => initialDraft(name, skill));
  const [error, setError] = useState<string>();
  const save = useSaveSkill(workspaceId);
  const remove = useDeleteSkill(workspaceId);

  const submit = async () => {
    setError(undefined);
    const body = saveSkillSchema.safeParse({
      description: draft.description,
      body: draft.body,
    });
    const skillName = name ?? draft.name;
    if (!body.success || !skillNameSchema.safeParse(skillName).success) {
      setError(t("skillEditor.invalid"));
      return;
    }
    try {
      await save.mutateAsync({ name: skillName, ...body.data });
      onClose();
    } catch (failure) {
      setError(errorText(failure));
    }
  };

  const destroy = async () => {
    if (name === null) return;
    if (!window.confirm(t("skillEditor.deleteConfirm", { name }))) return;
    setError(undefined);
    try {
      await remove.mutateAsync(name);
      onClose();
    } catch (failure) {
      setError(errorText(failure));
    }
  };

  return (
    <SkillEditorForm
      creating={name === null}
      draft={draft}
      error={error}
      busy={save.isPending || remove.isPending}
      onChange={(change) => setDraft((current) => ({ ...current, ...change }))}
      onSave={() => void submit()}
      onCancel={onClose}
      onDelete={name === null ? undefined : () => void destroy()}
    />
  );
}

/** The skill being created or edited: fields, then saved in place. */
export function SkillEditor({
  workspaceId,
  name,
  onClose,
}: {
  workspaceId: string;
  name: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const skill = useSkill(workspaceId, name);
  if (name !== null && skill.isPending) {
    return <p className="text-sm text-muted">{t("common:loading")}</p>;
  }
  if (name !== null && skill.isError) {
    return (
      <p role="alert" className="text-sm text-danger">
        {errorText(skill.error)}
      </p>
    );
  }
  const detail: SkillDetail | undefined =
    name === null ? undefined : skill.data;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SkillEditorFields
        key={name ?? "new"}
        workspaceId={workspaceId}
        name={name}
        skill={detail}
        onClose={onClose}
      />
      <SkillFiles files={detail?.files ?? []} />
    </div>
  );
}
