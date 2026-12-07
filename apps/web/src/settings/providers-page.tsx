import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMe, useProviders } from "../onboarding/queries.ts";
import { Button } from "../ui/button.tsx";
import { AddProvider } from "./add-provider.tsx";
import { errorText } from "./errors.ts";
import { ProviderCard } from "./provider-card.tsx";
import { Section } from "./section.tsx";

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
    <Section
      title={
        titled
          ? t("providersPage.titleNamed", { name })
          : t("providersPage.title")
      }
      action={
        <Button size="sm" onClick={() => setAdding(true)}>
          {t("providersPage.add")}
        </Button>
      }
    >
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
        <p className="t3 text-sm">{t("providersPage.empty")}</p>
      ) : null}
      <div className="flex flex-col gap-3">
        {list.map((provider) => (
          <ProviderCard
            key={provider.id}
            workspaceId={workspaceId}
            provider={provider}
          />
        ))}
      </div>
    </Section>
  );
}

/** The mockup's "Providers" page: one card per provider, per workspace. */
export function ProvidersPage() {
  const me = useMe();
  const workspaces = me.data?.workspaces ?? [];
  return (
    <div className="flex flex-col gap-7">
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
