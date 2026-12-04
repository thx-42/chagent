import { type Provider, providerTestSchema } from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { api, apiVoid } from "../lib/api.ts";
import { BrandLogo } from "../models/brand-logo.tsx";
import { providerBrand } from "../models/provider-brand.ts";
import { useMe, useProviders } from "../onboarding/queries.ts";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { Card, CardTitle } from "../ui/card.tsx";
import { errorText } from "./errors.ts";
import { SubscriptionsPanel } from "./subscriptions-panel.tsx";

function ProviderRow({
  provider,
  workspaceId,
  onMessage,
}: {
  provider: Provider;
  workspaceId: string;
  onMessage: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const preset = providerBrand(provider.preset);
  const [models, setModels] = useState<number>();
  const test = useMutation({
    mutationFn: () =>
      api(
        `/api/providers/${encodeURIComponent(provider.id)}/test`,
        providerTestSchema,
        { method: "POST", body: {} },
      ),
    onSuccess: (result) => setModels(result.models.length),
    onError: (failure) => onMessage(errorText(failure)),
  });
  const remove = useMutation({
    mutationFn: () =>
      apiVoid(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/providers/${encodeURIComponent(provider.id)}`,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["providers", workspaceId] }),
  });

  return (
    <li className="flex flex-wrap items-center gap-2 text-sm">
      {preset.brand === null ? null : <BrandLogo brand={preset.brand} />}
      <span className="flex-1">
        {preset.label}
        {[provider.preset, preset.label].includes(provider.name) ? null : (
          <span className="ml-2 text-muted">{provider.name}</span>
        )}
        {provider.apiKeyRef === null ? null : (
          <code className="ml-2 break-all font-mono text-xs text-muted">
            {provider.apiKeyRef}
          </code>
        )}
      </span>
      <Badge>{preset.subscription ? "ABONNEMENT" : "CLÉ API"}</Badge>
      {models === undefined ? null : (
        <span className="text-xs text-ok">{models} modèles</span>
      )}
      <Button
        variant="ghost"
        disabled={test.isPending || remove.isPending}
        onClick={() => {
          setModels(undefined);
          test.mutate();
        }}
      >
        {test.isPending ? "Test…" : "Tester"}
      </Button>
      <Button
        variant="ghost"
        disabled={remove.isPending}
        onClick={async () => {
          const secret = preset.subscription ? "sa connexion" : "sa clé";
          const question = `Supprimer « ${provider.name} » et ${secret} ? Les agents qui l’utilisent ne répondront plus.`;
          if (!window.confirm(question)) return;
          try {
            await remove.mutateAsync();
          } catch (failure) {
            onMessage(errorText(failure));
          }
        }}
      >
        Supprimer
      </Button>
    </li>
  );
}

function WorkspaceProviders({
  workspaceId,
  name,
}: {
  workspaceId: string;
  name: string;
}) {
  const providers = useProviders(workspaceId);
  const [message, setMessage] = useState<string>();

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{name}</h3>
      {providers.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(providers.error)}
        </p>
      ) : null}
      {(providers.data ?? []).length === 0 ? (
        <p className="text-sm text-muted">Aucun fournisseur configuré.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {(providers.data ?? []).map((provider) => (
            <ProviderRow
              key={provider.id}
              provider={provider}
              workspaceId={workspaceId}
              onMessage={setMessage}
            />
          ))}
        </ul>
      )}
      {providers.data === undefined ? null : (
        <SubscriptionsPanel
          workspaceId={workspaceId}
          providers={providers.data}
        />
      )}
      <Link
        to="/bienvenue/$workspaceId/fournisseurs"
        params={{ workspaceId }}
        className="text-sm font-semibold text-accent underline-offset-4 hover:underline"
      >
        Ajouter un fournisseur à {name}
      </Link>
      {message === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
    </section>
  );
}

export function ProvidersSection() {
  const me = useMe();
  return (
    <Card className="flex flex-col gap-4">
      <CardTitle>Fournisseurs</CardTitle>
      <p className="text-sm text-muted">
        Chaque workspace garde ses propres fournisseurs et ses propres clés.
      </p>
      {me.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(me.error)}
        </p>
      ) : null}
      {(me.data?.workspaces ?? []).map((workspace) => (
        <WorkspaceProviders
          key={workspace.id}
          workspaceId={workspace.id}
          name={workspace.name}
        />
      ))}
    </Card>
  );
}
