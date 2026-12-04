import type { SkillSummary } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMe } from "../onboarding/queries.ts";
import { Button } from "../ui/button.tsx";
import { errorText } from "./errors.ts";
import { SkillEditor } from "./skill-editor.tsx";
import { useSkills } from "./skill-queries.ts";

/** The workspace's skills, or the help text when there is none. */
export function SkillsList({
  skills,
  onSelect,
}: {
  skills: SkillSummary[];
  onSelect: (name: string) => void;
}) {
  const { t } = useTranslation("settings");
  if (skills.length === 0) {
    return <p className="text-sm text-muted">{t("skillsPage.empty")}</p>;
  }
  return (
    <ul className="flex flex-col gap-2">
      {skills.map((skill) => (
        <li key={skill.name}>
          <button
            type="button"
            onClick={() => onSelect(skill.name)}
            className="flex min-h-[var(--touch)] w-full flex-col items-start gap-1 rounded-sm border border-line bg-surface p-3 text-left hover:bg-sunken"
          >
            <span className="font-mono text-sm font-semibold">
              {skill.name}
            </span>
            <span className="text-sm text-muted">{skill.description}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function WorkspaceSkills({
  workspaceId,
  name,
  titled,
}: {
  workspaceId: string;
  name: string;
  titled: boolean;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const skills = useSkills(workspaceId);
  const [editing, setEditing] = useState<{ name: string | null } | null>(null);
  return (
    <section className="flex flex-col gap-4">
      <div className="flex min-h-[var(--touch)] items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">
          {titled
            ? t("skillsPage.titleNamed", { name })
            : t("skillsPage.title")}
        </h2>
        <Button variant="secondary" onClick={() => setEditing({ name: null })}>
          {t("skillsPage.new")}
        </Button>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(16rem,1fr)_2fr]">
        <div className="flex flex-col gap-2">
          {skills.isError ? (
            <p role="alert" className="text-sm text-danger">
              {errorText(skills.error)}
            </p>
          ) : null}
          {skills.isPending ? (
            <p className="text-sm text-muted">{t("common:loading")}</p>
          ) : skills.isSuccess ? (
            <SkillsList
              skills={skills.data}
              onSelect={(skillName) => setEditing({ name: skillName })}
            />
          ) : null}
        </div>
        {editing === null ? null : (
          <SkillEditor
            key={editing.name ?? "new"}
            workspaceId={workspaceId}
            name={editing.name}
            onClose={() => setEditing(null)}
          />
        )}
      </div>
    </section>
  );
}

/** "Skills": each workspace's skills, created and edited in place. */
export function SkillsPage() {
  const me = useMe();
  const workspaces = me.data?.workspaces ?? [];
  return (
    <div className="flex flex-col gap-8">
      {me.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(me.error)}
        </p>
      ) : null}
      {workspaces.map((workspace) => (
        <WorkspaceSkills
          key={workspace.id}
          workspaceId={workspace.id}
          name={workspace.name}
          titled={workspaces.length > 1}
        />
      ))}
    </div>
  );
}
