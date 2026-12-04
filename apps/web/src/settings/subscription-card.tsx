import type {
  Provider,
  SubscriptionQuotas,
  SubscriptionStatus,
} from "@chagent/shared";
import { BrandLogo } from "../models/brand-logo.tsx";
import { providerBrand } from "../models/provider-brand.ts";
import { Button } from "../ui/button.tsx";
import { Card } from "../ui/card.tsx";
import { errorText } from "./errors.ts";
import { QuotaBar } from "./quota-bar.tsx";
import {
  useLogoutChatgpt,
  useRemoveProvider,
  useRestartChatgptLogin,
} from "./subscription-queries.ts";

type ConnectedStatus = Extract<SubscriptionStatus, { state: "connected" }>;

function Quotas({ quotas }: { quotas: SubscriptionQuotas | null }) {
  if (
    quotas === null ||
    (quotas.primary === null && quotas.secondary === null)
  ) {
    return (
      <p className="text-sm text-muted">
        Les jauges apparaîtront après le premier tour.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {quotas.primary === null ? null : <QuotaBar window={quotas.primary} />}
      {quotas.secondary === null ? null : (
        <QuotaBar window={quotas.secondary} />
      )}
    </div>
  );
}

function SubscriptionHeading({ provider }: { provider: Provider }) {
  const brand = providerBrand(provider.preset);
  return (
    <h3 className="flex items-center gap-2 font-semibold">
      {brand.brand === null ? null : <BrandLogo brand={brand.brand} />}
      {brand.label}
    </h3>
  );
}

function ConnectedSubscription({
  workspaceId,
  provider,
  status,
  isFetching,
  onRefetch,
}: {
  workspaceId: string;
  provider: Provider;
  status: ConnectedStatus;
  isFetching: boolean;
  onRefetch: () => void;
}) {
  const logout = useLogoutChatgpt(workspaceId, provider.id);
  const remove = useRemoveProvider(workspaceId, provider.id);
  const failure = logout.error ?? remove.error;
  const busy = logout.isPending || remove.isPending;

  function disconnect() {
    const question =
      provider.preset === "chatgpt"
        ? "Déconnecter ChatGPT de ce workspace ?"
        : `Supprimer « ${provider.name} » et sa connexion Claude ? Les agents qui l'utilisent ne répondront plus.`;
    if (!window.confirm(question)) return;
    if (provider.preset === "chatgpt") logout.mutate();
    else remove.mutate();
  }

  return (
    <Card className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <SubscriptionHeading provider={provider} />
        <span className="whitespace-nowrap text-sm text-ok">● Connecté</span>
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 break-words text-sm">
        {status.email === null ? null : (
          <>
            <dt className="text-muted">Compte</dt>
            <dd className="break-all">{status.email}</dd>
          </>
        )}
        {status.plan === null ? null : (
          <>
            <dt className="text-muted">Forfait</dt>
            <dd>{status.plan}</dd>
          </>
        )}
      </dl>
      <Quotas quotas={status.quotas} />
      {failure === null ? null : (
        <p role="alert" className="text-sm text-danger">
          {errorText(failure)}
        </p>
      )}
      <div className="mt-auto flex flex-wrap gap-2">
        <Button variant="secondary" onClick={onRefetch} disabled={isFetching}>
          {isFetching ? "Actualisation…" : "Actualiser"}
        </Button>
        <Button variant="ghost" onClick={disconnect} disabled={busy}>
          Se déconnecter
        </Button>
      </div>
    </Card>
  );
}

function ErroredSubscription({
  workspaceId,
  provider,
  message,
  isFetching,
  onRefetch,
}: {
  workspaceId: string;
  provider: Provider;
  message: string;
  isFetching: boolean;
  onRefetch: () => void;
}) {
  const restart = useRestartChatgptLogin(workspaceId, provider.id);
  const retry = () => {
    if (provider.preset === "chatgpt") restart.mutate();
    else onRefetch();
  };
  const busy = restart.isPending || isFetching;

  return (
    <Card className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <SubscriptionHeading provider={provider} />
        <span className="text-sm text-danger">● Erreur</span>
      </div>
      <p role="alert" className="text-sm text-danger">
        {message}
      </p>
      {restart.error === null ? null : (
        <p role="alert" className="text-sm text-danger">
          {errorText(restart.error)}
        </p>
      )}
      <Button
        variant="secondary"
        onClick={retry}
        disabled={busy}
        className="mt-auto"
      >
        {busy ? "Nouvelle tentative…" : "Réessayer"}
      </Button>
    </Card>
  );
}

/** The card of the selected subscription: connected, failed, or not yet. */
export function SubscriptionCard({
  workspaceId,
  provider,
  status,
  isFetching,
  onRefetch,
}: {
  workspaceId: string;
  provider: Provider;
  status: SubscriptionStatus | undefined;
  isFetching: boolean;
  onRefetch: () => void;
}) {
  if (status?.state === "connected") {
    return (
      <ConnectedSubscription
        workspaceId={workspaceId}
        provider={provider}
        status={status}
        isFetching={isFetching}
        onRefetch={onRefetch}
      />
    );
  }
  if (status?.state === "error") {
    return (
      <ErroredSubscription
        workspaceId={workspaceId}
        provider={provider}
        message={status.message}
        isFetching={isFetching}
        onRefetch={onRefetch}
      />
    );
  }
  return (
    <p className="text-sm text-muted">
      La carte apparaîtra une fois la connexion terminée.
    </p>
  );
}
