import type { AgentDetail } from "@chagent/shared";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { CatStudio } from "../avatar/cat-studio.tsx";
import { useDms, useOpenDm } from "../dms/queries.ts";
import { ApiError } from "../lib/api.ts";
import { UnsavedBar } from "../ui/unsaved-bar.tsx";
import { AgentIdentity } from "./agent-identity.tsx";
import { TabPanel } from "./agent-tab-panels.tsx";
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

/** Opens the agent's private thread, as the profile's « Envoyer un message ». */
function useSendDm(
  detail: AgentDetail,
  setError: (message: string | undefined) => void,
) {
  const navigate = useNavigate();
  const openDm = useOpenDm();
  const dms = useDms();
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

  return { sendDm, sending: openDm.isPending };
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
  const [saved, setSaved] = useState(() => initialForm(detail));
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const mutation = useUpdateAgent(detail.id);
  const { sendDm, sending } = useSendDm(detail, setError);

  function update(patch: Partial<AgentForm>) {
    setError(undefined);
    setForm((current) => ({ ...current, ...patch }));
  }

  async function submit() {
    setError(undefined);
    const parsed = parseUpdate(buildUpdateInput(form));
    if (!parsed.success) {
      setError(
        "Vérifiez le nom, le titre, la description (120 caractères, une ligne), le fournisseur et le modèle.",
      );
      return;
    }
    try {
      await mutation.mutateAsync(parsed.data);
      setSaved(form);
    } catch (failure) {
      setError(failureText(failure));
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 p-4 lg:p-10">
      <AgentIdentity
        detail={detail}
        onSendDm={() => void sendDm()}
        sending={sending}
      />
      <AgentTabStrip agentId={detail.id} tab={tab} />
      {tab === "apparence" ? (
        <CatStudio
          seed={detail.file.header.handle}
          kind="agent"
          appearance={form.appearance}
          onChange={(appearance) => update({ appearance })}
        />
      ) : (
        <div className="max-w-3xl">
          <TabPanel tab={tab} detail={detail} form={form} update={update} />
        </div>
      )}
      <UnsavedBar
        dirty={dirty}
        saving={mutation.isPending}
        error={error}
        onReset={() => {
          setError(undefined);
          setForm(saved);
        }}
        onSave={() => void submit()}
        // Its tabs share one draft: moving between them keeps it.
        stays={(next) => next.pathname === `/agents/${detail.id}`}
      />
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
