import type { AgentDetail } from "@chagent/shared";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { CatStudio } from "../avatar/cat-studio.tsx";
import { useDms, useOpenDm } from "../dms/queries.ts";
import { ApiError } from "../lib/api.ts";
import { AgentIdentity } from "./agent-identity.tsx";
import { SaveBar, TabPanel } from "./agent-tab-panels.tsx";
import { type AgentTab, AgentTabStrip } from "./agent-tabs.tsx";
import { type AgentForm, buildUpdateInput } from "./form.ts";
import { parseUpdate, useAgent, useUpdateAgent } from "./queries.ts";

function failureText(failure: unknown): string {
  if (failure instanceof ApiError) return failure.message;
  return "L’enregistrement a échoué. Réessayez dans un instant.";
}

function initialForm(detail: AgentDetail): AgentForm {
  const { header } = detail.file;
  return {
    name: header.name,
    title: header.title ?? "",
    // Older files could hold several lines; the profile shows one.
    description: header.description.replace(/\s*\n\s*/g, " "),
    provider: header.provider,
    model: header.model,
    body: detail.file.body,
    appearance: header.appearance,
    effort: header.effort ?? "",
    effortMax: header.effortMax ?? "high",
  };
}

function AgentEditForm({
  detail,
  tab,
}: {
  detail: AgentDetail;
  tab: AgentTab;
}) {
  const [form, setForm] = useState<AgentForm>(() => initialForm(detail));
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const mutation = useUpdateAgent(detail.id);
  const navigate = useNavigate();
  const openDm = useOpenDm();
  const dms = useDms();

  function update(patch: Partial<AgentForm>) {
    setSaved(false);
    setForm((current) => ({ ...current, ...patch }));
  }

  async function submit() {
    setError(undefined);
    setSaved(false);
    const parsed = parseUpdate(buildUpdateInput(form));
    if (!parsed.success) {
      setError(
        "Vérifiez le nom, le titre, la description (120 caractères, une ligne), le fournisseur et le modèle.",
      );
      return;
    }
    try {
      await mutation.mutateAsync(parsed.data);
      setSaved(true);
    } catch (failure) {
      setError(failureText(failure));
    }
  }

  async function sendDm() {
    setError(undefined);
    try {
      const result = await openDm.mutateAsync(detail.id);
      await dms.refetch();
      await navigate({
        to: "/w/$workspaceId/t/$threadId",
        params: {
          workspaceId: detail.workspaceId,
          threadId: result.threadId,
        },
      });
    } catch (failure) {
      setError(failureText(failure));
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 p-4 lg:p-6">
      <AgentIdentity
        detail={detail}
        onSendDm={() => void sendDm()}
        sending={openDm.isPending}
      />
      <AgentTabStrip agentId={detail.id} tab={tab} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="flex min-w-0 flex-col gap-5">
          <TabPanel tab={tab} detail={detail} form={form} update={update} />
          {tab === "ordinateur" ? null : (
            <SaveBar
              error={error}
              saved={saved}
              pending={mutation.isPending}
              onSubmit={() => void submit()}
            />
          )}
        </div>
        <div className="lg:sticky lg:top-4">
          <CatStudio
            seed={detail.file.header.handle}
            kind="agent"
            appearance={form.appearance}
            onChange={(appearance) => update({ appearance })}
          />
        </div>
      </div>
    </section>
  );
}

export function AgentEditPage({
  agentId,
  tab,
}: {
  agentId: string;
  tab: AgentTab;
}) {
  const query = useAgent(agentId);
  if (query.isPending) {
    return <p className="p-6 text-center text-sm text-muted">Chargement…</p>;
  }
  if (query.isError) {
    return (
      <p role="alert" className="p-6 text-center text-sm text-danger">
        Cet agent est introuvable.
      </p>
    );
  }
  return <AgentEditForm detail={query.data} tab={tab} />;
}
