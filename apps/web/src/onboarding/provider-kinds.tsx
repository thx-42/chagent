import type { Provider } from "@felis/shared";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { type Brand, BrandLogo } from "../models/brand-logo.tsx";
import { errorText } from "../settings/errors.ts";
import { PendingLogin } from "../settings/subscription-connection.tsx";
import {
  useConnectChatgpt,
  useRestartChatgptLogin,
  useSubscriptionStatus,
} from "../settings/subscription-queries.ts";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";

export type Kind = "key" | "chatgpt" | "claude";

const kinds: { id: Kind; brand: Brand | null }[] = [
  { id: "key", brand: null },
  { id: "chatgpt", brand: "openai" },
  { id: "claude", brand: "claude" },
];

/** An API key, or one of the two subscriptions. */
export function KindTabs({
  kind,
  onChange,
}: {
  kind: Kind;
  onChange: (kind: Kind) => void;
}) {
  const { t } = useTranslation("settings");
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {kinds.map((entry) => (
        <button
          key={entry.id}
          type="button"
          aria-pressed={kind === entry.id}
          onClick={() => onChange(entry.id)}
          className={cn(
            "card flex flex-col items-start gap-1 p-3 text-left hover:bg-hover",
            kind === entry.id && "bg-hover",
          )}
        >
          <span className="flex items-center gap-2 text-sm font-semibold">
            {entry.brand === null ? null : <BrandLogo brand={entry.brand} />}
            {t(`addProvider.kinds.${entry.id}.title`)}
          </span>
          <span className="t3 text-xs">
            {t(`addProvider.kinds.${entry.id}.hint`)}
          </span>
        </button>
      ))}
    </div>
  );
}

export function ChatgptConnect({
  workspaceId,
  existing,
}: {
  workspaceId: string;
  existing: boolean;
}) {
  const { t } = useTranslation("settings");
  const connect = useConnectChatgpt(workspaceId);
  if (existing) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">{t("addProvider.codex.hint")}</p>
      <Button
        variant="accent"
        size="lg"
        onClick={() => connect.mutate()}
        disabled={connect.isPending}
      >
        {connect.isPending
          ? t("addProvider.codex.connecting")
          : t("addProvider.codex.connect")}
      </Button>
      {connect.error === null ? null : (
        <p role="alert" className="text-sm text-danger">
          {errorText(connect.error)}
        </p>
      )}
    </div>
  );
}

/** A ChatGPT provider on the way: its code to type, until it is signed in. */
function ChatgptState({
  workspaceId,
  providerId,
}: {
  workspaceId: string;
  providerId: string;
}) {
  const { t } = useTranslation("settings");
  const status = useSubscriptionStatus(providerId);
  const restart = useRestartChatgptLogin(workspaceId, providerId);
  const data = status.data;
  const failure = status.error ?? restart.error;
  return (
    <>
      {data?.state === "pending" ? <PendingLogin login={data.login} /> : null}
      {data?.state === "error" ? (
        <p role="alert" className="text-sm text-danger">
          {data.message}
        </p>
      ) : null}
      {data?.state === "error" || data?.state === "disconnected" ? (
        <Button size="sm" onClick={() => restart.mutate()}>
          {t("providerCard.connect")}
        </Button>
      ) : null}
      {failure ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(failure)}
        </p>
      ) : null}
    </>
  );
}

export function ConfiguredProviders({
  workspaceId,
  providers,
}: {
  workspaceId: string;
  providers: Provider[];
}) {
  const { t } = useTranslation("onboarding");
  if (providers.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="eyebrow">{t("providers.existing")}</h2>
      <ul className="flex flex-col gap-2">
        {providers.map((provider) => (
          <li key={provider.id} className="flex flex-col gap-2 text-sm">
            <span className="flex items-center gap-2">
              <Badge>{provider.preset}</Badge>
              <span>{provider.name}</span>
            </span>
            {provider.preset === "chatgpt" ? (
              <ChatgptState
                workspaceId={workspaceId}
                providerId={provider.id}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
