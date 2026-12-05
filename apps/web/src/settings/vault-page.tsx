import type { AgentSecretView } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMe } from "../onboarding/queries.ts";
import { Button } from "../ui/button.tsx";
import { Card, CardTitle } from "../ui/card.tsx";
import { errorText } from "./errors.ts";
import { VaultForm } from "./vault-form.tsx";
import {
  useAgentSecrets,
  useDeleteAgentSecret,
  useSaveAgentSecret,
} from "./vault-queries.ts";

function SecretRow({
  secret,
  onEdit,
  onDelete,
}: {
  secret: AgentSecretView;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation("settings");
  return (
    <li className="flex flex-col gap-1 border-b border-line py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <code className="mr-auto font-semibold">{`{{vault:${secret.name}}}`}</code>
        <Button
          variant="secondary"
          className="min-h-0 px-2 py-1"
          onClick={onEdit}
        >
          {t("vault.edit")}
        </Button>
        <Button
          variant="ghost"
          className="min-h-0 px-2 py-1"
          onClick={onDelete}
        >
          {t("vault.remove")}
        </Button>
      </div>
      {secret.description ? (
        <p className="text-sm">{secret.description}</p>
      ) : null}
      <small className="text-xs text-muted">
        {secret.sites.length > 0
          ? t("vault.onSites", { sites: secret.sites.join(", ") })
          : t("vault.anySite")}
      </small>
    </li>
  );
}

function WorkspaceVault({
  workspaceId,
  name,
  titled,
}: {
  workspaceId: string;
  name: string;
  titled: boolean;
}) {
  const { t } = useTranslation("settings");
  const secrets = useAgentSecrets(workspaceId);
  const save = useSaveAgentSecret(workspaceId);
  const remove = useDeleteAgentSecret(workspaceId);
  const [editing, setEditing] = useState<AgentSecretView>();
  // A fresh form after each save: the value typed does not stay on screen.
  const [round, setRound] = useState(0);
  const list = secrets.data?.secrets ?? [];
  const failure = secrets.error ?? save.error ?? remove.error;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="flex flex-col gap-2">
        <CardTitle>
          {titled ? t("vault.titleIn", { name }) : t("vault.title")}
        </CardTitle>
        <p className="text-sm text-muted">{t("vault.intro")}</p>
        {failure ? (
          <p role="alert" className="text-sm text-danger">
            {errorText(failure)}
          </p>
        ) : null}
        <ul>
          {list.map((secret) => (
            <SecretRow
              key={secret.name}
              secret={secret}
              onEdit={() => setEditing(secret)}
              onDelete={() => remove.mutate(secret.name)}
            />
          ))}
        </ul>
        {secrets.data && list.length === 0 ? (
          <p className="text-sm text-muted">{t("vault.empty")}</p>
        ) : null}
      </Card>
      <Card className="flex flex-col gap-3">
        <CardTitle>
          {editing
            ? t("vault.editTitle", { name: editing.name })
            : t("vault.new")}
        </CardTitle>
        <VaultForm
          key={editing?.name ?? `new-${round}`}
          editing={editing}
          saving={save.isPending}
          onCancel={() => setEditing(undefined)}
          onSave={(secretName, data) =>
            save.mutate(
              { name: secretName, data },
              {
                onSuccess: () => {
                  setEditing(undefined);
                  setRound((value) => value + 1);
                },
              },
            )
          }
        />
      </Card>
    </div>
  );
}

/** ⚙ › Vault (D-096): the logins kept for the agents, never shown again. */
export function VaultPage() {
  const me = useMe();
  const workspaces = me.data?.workspaces ?? [];
  return (
    <div className="flex flex-col gap-8">
      {workspaces.map((workspace) => (
        <WorkspaceVault
          key={workspace.id}
          workspaceId={workspace.id}
          name={workspace.name}
          titled={workspaces.length > 1}
        />
      ))}
    </div>
  );
}
