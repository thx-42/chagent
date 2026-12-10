import { useNavigate } from "@tanstack/react-router";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useSpace } from "../space/queries.ts";
import { Button } from "../ui/button.tsx";
import { OnboardingLayout } from "./onboarding-layout.tsx";
import { useWorkspaceForm, WorkspaceFields } from "./workspace-fields.tsx";

const benefits = ["team", "agents", "separate"] as const;

/** What a workspace is and what it brings, before asking for one. */
function Explanation() {
  const { t } = useTranslation("onboarding");
  return (
    <div className="flex flex-col gap-3">
      <p className="t2 text-sm">{t("workspace.intro")}</p>
      <ul className="flex flex-col gap-2">
        {benefits.map((benefit) => (
          <li
            key={benefit}
            className="rounded-md border border-line bg-panel px-3.5 py-2.5"
          >
            <p className="text-sm font-semibold">
              {t(`workspace.benefits.${benefit}.title`)}
            </p>
            <p className="t3 text-xs">
              {t(`workspace.benefits.${benefit}.text`)}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function WorkspaceForm() {
  const { t } = useTranslation("onboarding");
  const navigate = useNavigate();
  const space = useSpace();
  const toAgent = (workspaceId: string) =>
    navigate({
      to: "/welcome/$workspaceId/agent",
      params: { workspaceId },
    });
  const form = useWorkspaceForm((workspace) => toAgent(workspace.id), {
    takeSpaceProviders: true,
  });
  const { mutation } = form;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <WorkspaceFields form={form} />
      {mutation.error === null ? null : (
        <p role="alert" className="text-sm text-danger">
          {mutation.error.message}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <Button
          type="submit"
          variant="accent"
          size="lg"
          className="w-full"
          disabled={mutation.isPending || form.name.trim() === ""}
        >
          {mutation.isPending ? t("workspace.creating") : t("workspace.create")}
        </Button>
        <Button
          variant="ghost"
          className="w-full"
          disabled={space === undefined || mutation.isPending}
          onClick={() => space && void toAgent(space.id)}
        >
          {t("workspace.later")}
        </Button>
      </div>
    </form>
  );
}

export function WorkspacePage() {
  const { t } = useTranslation("onboarding");
  return (
    <OnboardingLayout step={3} title={t("workspace.title")} wide>
      <Explanation />
      <WorkspaceForm />
    </OnboardingLayout>
  );
}
