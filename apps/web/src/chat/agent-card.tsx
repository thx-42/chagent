import {
  type AgentAppearance,
  type AgentCard,
  type ApplyAgentCard,
  applyAgentCardSchema,
  createAgentResponseSchema,
  type Effort,
  type FixedEffort,
} from "@felis/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { EffortPicker } from "../agents/effort-picker.tsx";
import { ModelPicker } from "../agents/model-picker.tsx";
import { useAgent } from "../agents/queries.ts";
import { CatStudio } from "../avatar/cat-studio.tsx";
import { api } from "../lib/api.ts";
import { useHandleAvailability } from "../onboarding/queries.ts";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { Card, CardTitle } from "../ui/card.tsx";
import { Input } from "../ui/input.tsx";

type Props = {
  card: AgentCard;
  workspaceId: string;
  messageId: string;
  /** The agent that proposed it: its model is the default one. */
  proposerAgentId: string | undefined;
};

type Draft = {
  name: string;
  handle: string;
  title: string;
  description: string;
  instructions: string;
  appearance: AgentAppearance;
  provider: string;
  model: string;
  effort: Effort | "";
  effortMax: FixedEffort;
  computer: boolean;
  access: "ask" | "full";
};

function useCreate(workspaceId: string, messageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ApplyAgentCard) =>
      api(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/agent-cards/${encodeURIComponent(messageId)}`,
        createAgentResponseSchema,
        { body },
      ),
    onSettled: () => queryClient.invalidateQueries(),
  });
}

function bodyOf(draft: Draft) {
  const { effort, effortMax, title, ...rest } = draft;
  return applyAgentCardSchema.safeParse({
    ...rest,
    ...(title.trim() === "" ? {} : { title: title.trim() }),
    ...(effort === "" ? {} : { effort }),
    ...(effort === "auto" ? { effortMax } : {}),
  });
}

function TextField({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: string;
  max: number;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="field label">
      {label}
      <Input
        id={id}
        value={value}
        maxLength={max}
        autoComplete="off"
        spellCheck={false}
        className="font-normal text-ink"
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function Powers({
  draft,
  set,
}: {
  draft: Draft;
  set: (patch: Partial<Draft>) => void;
}) {
  const { t } = useTranslation("chat");
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="accent-accent"
          checked={draft.computer}
          onChange={(event) => set({ computer: event.target.checked })}
        />
        {t("agentCard.computer")}
      </label>
      <label className="flex items-center gap-2 text-sm">
        {t("agentCard.access")}
        <select
          className="input w-auto"
          value={draft.access}
          disabled={!draft.computer}
          onChange={(event) =>
            set({ access: event.target.value === "ask" ? "ask" : "full" })
          }
        >
          <option value="ask">{t("agentCard.accessAsk")}</option>
          <option value="full">{t("agentCard.accessFull")}</option>
        </select>
      </label>
    </div>
  );
}

/** The two columns of the form: who the agent is, and what it is told. */
function Fields({
  draft,
  set,
  taken,
}: {
  draft: Draft;
  set: (patch: Partial<Draft>) => void;
  taken: boolean;
}) {
  const { t } = useTranslation("chat");
  const [studio, setStudio] = useState(false);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="flex flex-col gap-3">
        <TextField
          label={t("agentCard.name")}
          value={draft.name}
          max={64}
          onChange={(name) => set({ name })}
        />
        <TextField
          label={t("agentCard.handle")}
          value={draft.handle}
          max={32}
          onChange={(value) =>
            set({ handle: value.replace(/^@/, "").toLowerCase() })
          }
        />
        {taken ? (
          <p role="status" className="text-xs text-danger">
            {t("agentCard.handleTaken")}
          </p>
        ) : null}
        <TextField
          label={t("agentCard.role")}
          value={draft.title}
          max={40}
          onChange={(title) => set({ title })}
        />
        <TextField
          label={t("agentCard.description")}
          value={draft.description}
          max={120}
          onChange={(description) => set({ description })}
        />
        <Button variant="ghost" onClick={() => setStudio((open) => !open)}>
          {studio ? t("agentCard.closeStudio") : t("agentCard.openStudio")}
        </Button>
        {studio ? (
          <CatStudio
            seed={draft.handle}
            kind="agent"
            appearance={draft.appearance}
            onChange={(appearance) => set({ appearance })}
          />
        ) : null}
      </div>
      <label className="field label">
        {t("agentCard.instructions")}
        <textarea
          className="input min-h-64 flex-1 font-normal text-ink"
          value={draft.instructions}
          maxLength={20000}
          onChange={(event) => set({ instructions: event.target.value })}
        />
      </label>
    </div>
  );
}

/** The agent as proposed, every part of it editable until a human accepts. */
export function AgentCardView({
  card,
  workspaceId,
  messageId,
  proposerAgentId,
}: Props) {
  const { t } = useTranslation("chat");
  const proposer = useAgent(proposerAgentId).data?.file.header;
  const [edits, setEdits] = useState<Partial<Draft>>({});
  const draft: Draft = {
    name: card.name,
    handle: card.handle,
    title: card.title ?? "",
    description: card.description,
    instructions: card.instructions,
    appearance: card.appearance,
    provider: card.provider ?? proposer?.provider ?? "",
    model: card.model ?? proposer?.model ?? "",
    effort: card.effort ?? "",
    effortMax: "high",
    computer: card.computer,
    access: card.access,
    ...edits,
  };
  const set = (patch: Partial<Draft>) => setEdits({ ...edits, ...patch });
  const create = useCreate(workspaceId, messageId);
  const availability = useHandleAvailability(draft.handle);
  const body = bodyOf(draft);
  const taken = availability.data?.available === false;
  if (card.createdHandle) {
    return (
      <p role="status" className="t3 mt-1 text-sm">
        {t("agentCard.created", { handle: card.createdHandle })}
      </p>
    );
  }
  return (
    <Card className="mt-2 flex max-w-4xl flex-col gap-4">
      <CardTitle>{t("agentCard.title", { name: draft.name })}</CardTitle>
      {card.reason ? <p className="t3 text-sm">{card.reason}</p> : null}
      <Fields draft={draft} set={set} taken={taken} />
      <ModelPicker
        workspaceId={workspaceId}
        provider={draft.provider}
        model={draft.model}
        onChange={set}
      />
      <EffortPicker
        effort={draft.effort}
        effortMax={draft.effortMax}
        onChange={set}
      />
      <Powers draft={draft} set={set} />
      {create.error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(create.error)}
        </p>
      ) : null}
      <Button
        variant="accent"
        className="self-start"
        disabled={!body.success || taken || create.isPending}
        onClick={() => body.success && create.mutate(body.data)}
      >
        {create.isPending ? t("agentCard.creating") : t("agentCard.create")}
      </Button>
    </Card>
  );
}
