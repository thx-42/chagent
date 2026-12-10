import type { Provider } from "@felis/shared";
import { useTranslation } from "react-i18next";
import { errorText } from "../settings/errors.ts";
import { PendingLogin } from "../settings/subscription-connection.tsx";
import {
  useConnectChatgpt,
  useRestartChatgptLogin,
  useSubscriptionStatus,
} from "../settings/subscription-queries.ts";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";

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
