import type { WorkflowCard } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSidebar } from "../app-views/queries.ts";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { Card, CardTitle } from "../ui/card.tsx";
import { useDecideProposal, useProposal } from "./queries.ts";
import { WorkflowPreview } from "./workflow-preview.tsx";

/** A workflow an agent built: its name, what it does, preview and accept. */
export function WorkflowCardView({
  card,
  workspaceId,
}: {
  card: WorkflowCard;
  workspaceId: string;
}) {
  const { t, i18n } = useTranslation("chat");
  const proposal = useProposal(workspaceId, card.proposalId);
  const decide = useDecideProposal(workspaceId, card.proposalId);
  const [previewing, setPreviewing] = useState(false);
  const members = useSidebar(workspaceId).data?.members;
  const data = proposal.data;
  if (!data) {
    return proposal.error ? (
      <p role="alert" className="mt-1 text-sm text-danger">
        {errorText(proposal.error)}
      </p>
    ) : null;
  }
  const pending = data.status === "pending";
  const accept = () => decide.mutate("accept");
  return (
    <Card className="mt-2 flex max-w-2xl flex-col gap-2">
      <small className="text-xs font-semibold uppercase text-muted">
        {t("workflowCard.label")}
      </small>
      <CardTitle>{data.name}</CardTitle>
      {data.description ? <p className="text-sm">{data.description}</p> : null}
      <p className="text-sm text-muted">
        {t("workflowCard.steps", { count: data.graph.nodes.length })}
      </p>
      {decide.error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(decide.error)}
        </p>
      ) : null}
      {pending ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setPreviewing(true)}>
            {t("workflowCard.preview")}
          </Button>
          <Button onClick={accept} disabled={decide.isPending}>
            {decide.isPending
              ? t("workflowCard.accepting")
              : t("workflowCard.accept")}
          </Button>
        </div>
      ) : (
        <p role="status" className="text-sm text-muted">
          {t(
            data.status === "accepted"
              ? "workflowCard.acceptedBy"
              : "workflowCard.declinedBy",
            {
              name:
                members?.find((m) => m.id === data.decidedByMemberId)
                  ?.displayName ?? t("workflowCard.someone"),
              when: data.decidedAt
                ? new Date(data.decidedAt).toLocaleString(i18n.language, {
                    dateStyle: "long",
                    timeStyle: "short",
                  })
                : "",
            },
          )}
        </p>
      )}
      {previewing ? (
        <WorkflowPreview
          proposal={data}
          accepting={decide.isPending}
          onAccept={pending ? accept : undefined}
          onClose={() => setPreviewing(false)}
        />
      ) : null}
    </Card>
  );
}
