import { useState } from "react";
import { useMe, useProviders } from "../onboarding/queries.ts";
import { Button } from "../ui/button.tsx";
import { AddProvider } from "./add-provider.tsx";
import { errorText } from "./errors.ts";
import { ProviderCard } from "./provider-card.tsx";

function WorkspaceProviders({
  workspaceId,
  name,
  titled,
}: {
  workspaceId: string;
  name: string;
  titled: boolean;
}) {
  const providers = useProviders(workspaceId);
  const [adding, setAdding] = useState(false);
  const list = providers.data ?? [];
  return (
    <section className="flex flex-col gap-4">
      <div className="flex min-h-[var(--touch)] items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">
          {titled ? `Fournisseurs · ${name}` : "Fournisseurs"}
        </h2>
        <Button variant="secondary" onClick={() => setAdding(true)}>
          + Ajouter
        </Button>
      </div>
      {adding ? (
        <AddProvider
          workspaceId={workspaceId}
          providers={list}
          onClose={() => setAdding(false)}
        />
      ) : null}
      {providers.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(providers.error)}
        </p>
      ) : null}
      {providers.isSuccess && list.length === 0 ? (
        <p className="text-sm text-muted">
          Aucun fournisseur : « + Ajouter » pour commencer.
        </p>
      ) : null}
      <div className="grid gap-3 lg:grid-cols-2">
        {list.map((provider) => (
          <ProviderCard
            key={provider.id}
            workspaceId={workspaceId}
            provider={provider}
          />
        ))}
      </div>
    </section>
  );
}

/** The mockup's « Fournisseurs » page: one card per provider, per workspace. */
export function ProvidersPage() {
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
        <WorkspaceProviders
          key={workspace.id}
          workspaceId={workspace.id}
          name={workspace.name}
          titled={workspaces.length > 1}
        />
      ))}
    </div>
  );
}
