import type { Provider, ProviderUsageList } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { providerBrand } from "../models/provider-brand.ts";
import { useMe, useProviders } from "../onboarding/queries.ts";
import { Button } from "../ui/button.tsx";
import { AddProvider } from "./add-provider.tsx";
import { errorText } from "./errors.ts";
import { useProviderUsage } from "./limits-queries.ts";
import { ProviderCard } from "./provider-card.tsx";
import { ProviderUsageLine } from "./provider-usage.tsx";
import { Section } from "./section.tsx";

function usageOf(
  workspaceId: string,
  provider: Provider,
  list: ProviderUsageList | undefined,
) {
  const usage = list?.providers.find((e) => e.providerId === provider.id);
  if (list === undefined || usage === undefined) return null;
  return (
    <ProviderUsageLine
      workspaceId={workspaceId}
      usage={usage}
      subscription={providerBrand(provider.preset).subscription}
      canEdit={list.canEdit}
    />
  );
}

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
  const usage = useProviderUsage(workspaceId).data;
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
            usage={usageOf(workspaceId, provider, usage)}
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
