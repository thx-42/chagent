import { useNavigate } from "@tanstack/react-router";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import { OnboardingLayout } from "./onboarding-layout.tsx";
import { useWorkspaceForm, WorkspaceFields } from "./workspace-fields.tsx";

function WorkspaceForm() {
  const { t } = useTranslation("onboarding");
  const navigate = useNavigate();
  const form = useWorkspaceForm((workspace) =>
    navigate({
      to: "/welcome/$workspaceId/providers",
      params: { workspaceId: workspace.id },
    }),
  );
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
      <Button
        type="submit"
        variant="accent"
        size="lg"
        className="w-full"
        disabled={mutation.isPending || form.name.trim() === ""}
      >
        {mutation.isPending ? t("workspace.creating") : t("workspace.continue")}
      </Button>
    </form>
  );
}

export function WorkspacePage() {
  const { t } = useTranslation("onboarding");
  return (
    <OnboardingLayout step={1} title={t("workspace.title")}>
      <WorkspaceForm />
    </OnboardingLayout>
  );
}
