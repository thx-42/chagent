import { useState } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("settings");
  const providers = useProviders(workspaceId);
  const [adding, setAdding] = useState(false);
  const list = providers.data ?? [];
  return (
    <section className="flex flex-col gap-4">
      <div className="flex min-h-[var(--touch)] items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">
          {titled
            ? t("providersPage.titleNamed", { name })
            : t("providersPage.title")}
        </h2>
        <Button variant="secondary" onClick={() => setAdding(true)}>
          {t("providersPage.add")}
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
        <p className="text-sm text-muted">{t("providersPage.empty")}</p>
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

/** The mockup's "Providers" page: one card per provider, per workspace. */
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
