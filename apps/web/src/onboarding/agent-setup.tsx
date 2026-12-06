import { type Birth, birthResponseSchema, birthSchema } from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ModelPicker } from "../agents/model-picker.tsx";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { i18n } from "../i18n/i18n.ts";
import { ApiError, api } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { wovenClass } from "../ui/woven.ts";
import { KindChoice } from "./kind-choice.tsx";

function failureText(failure: Error | null): string | undefined {
  if (failure === null) return undefined;
  if (failure instanceof ApiError) return failure.message;
  return i18n.t("onboarding:agent.createFailed");
}

function useBirth(workspaceId: string, onBorn: (threadId: string) => unknown) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Birth) =>
      api(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/agents/birth`,
        birthResponseSchema,
        { body },
      ),
    onSuccess: async ({ threadId }) => {
      await queryClient.invalidateQueries();
      await onBorn(threadId);
    },
  });
}

const steps = ["model", "talk", "accept"] as const;

/** The cat to come, and what happens between now and its first day. */
function WhatComes() {
  const { t } = useTranslation("onboarding");
  return (
    <div
      className={`${wovenClass} flex flex-col items-center gap-4 border-b border-line p-6 md:border-b-0 md:border-r`}
    >
      <CatAvatar seed="newborn" kind="agent" size={112} />
      <ol className="flex w-full flex-col gap-3 text-sm">
        {steps.map((step, index) => (
          <li key={step} className="flex items-start gap-2">
            <span className="grid size-6 flex-none place-items-center rounded-sm bg-accent font-mono text-xs font-semibold text-accent-ink">
              {index + 1}
            </span>
            <span>{t(`agent.steps.${step}`)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** All an agent needs before it can talk: whose it is, and what it thinks with. */
export function AgentSetup({
  workspaceId,
  onBorn,
  onCancel,
}: {
  workspaceId: string;
  onBorn: (threadId: string) => unknown;
  /** Absent for the very first agent, which there is no doing without. */
  onCancel?: (() => void) | undefined;
}) {
  const { t } = useTranslation("onboarding");
  const [choice, setChoice] = useState({
    provider: "",
    model: "",
    personal: false,
  });
  const birth = useBirth(workspaceId, onBorn);
  const body = birthSchema.safeParse(choice);
  const error = failureText(birth.error);
  return (
    <div className="grid md:grid-cols-[16rem_minmax(0,1fr)]">
      <WhatComes />
      <div className="flex flex-col gap-5 p-6">
        <p className="text-sm text-muted">{t("agent.intro")}</p>
        <KindChoice
          personal={choice.personal}
          onChange={(personal) => setChoice((now) => ({ ...now, personal }))}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <ModelPicker
            workspaceId={workspaceId}
            provider={choice.provider}
            model={choice.model}
            onChange={(patch) => setChoice((now) => ({ ...now, ...patch }))}
          />
        </div>
        {error === undefined ? null : (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="mt-auto flex flex-wrap justify-end gap-2">
          {onCancel === undefined ? null : (
            <Button variant="secondary" onClick={onCancel}>
              {t("agent.cancel")}
            </Button>
          )}
          <Button
            disabled={!body.success || birth.isPending}
            onClick={() => body.success && birth.mutate(body.data)}
          >
            {birth.isPending ? t("agent.creating") : t("agent.submit")}
          </Button>
        </div>
      </div>
    </div>
  );
}
