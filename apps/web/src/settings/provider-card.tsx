import { type Provider, providerTestSchema } from "@chagent/shared";
import { useMutation } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "../i18n/i18n.ts";
import { api } from "../lib/api.ts";
import { cn } from "../lib/cn.ts";
import { BrandLogo } from "../models/brand-logo.tsx";
import { providerBrand } from "../models/provider-brand.ts";
import { Button } from "../ui/button.tsx";
import { errorText } from "./errors.ts";
import { QuotaBar } from "./quota-bar.tsx";
import { PendingLogin } from "./subscription-connection.tsx";
import {
  useLogoutChatgpt,
  useRemoveProvider,
  useRestartChatgptLogin,
  useSubscriptionStatus,
} from "./subscription-queries.ts";

const cliName = { chatgpt: "Codex", claude: "Claude Code" } as const;

/** "Connected · ChatGPT Plus", as in the mockup. */
export function planLabel(preset: string, plan: string | null): string {
  if (!plan) return i18n.t("settings:providerCard.connected");
  const name = plan.charAt(0).toUpperCase() + plan.slice(1);
  return i18n.t("settings:providerCard.connectedWithPlan", {
    plan: preset === "chatgpt" ? `ChatGPT ${name}` : name,
  });
}

/** A status chip: a green dot when connected, a ring when not. */
function Pill({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span className="chip">
      <i className={cn("dot", !ok && "off")} />
      {children}
    </span>
  );
}

type CardProps = {
  workspaceId: string;
  provider: Provider;
  /** The month's tokens and cap, under the header. */
  usage?: ReactNode;
};

function Frame({
  provider,
  pill,
  usage,
  children,
}: {
  provider: Provider;
  pill: ReactNode;
  usage: ReactNode;
  children: ReactNode;
}) {
  const { brand, label } = providerBrand(provider.preset);
  const named = [provider.preset, label].includes(provider.name);
  return (
    <article className="card flex flex-col gap-3 p-3.5">
      <header className="flex items-center gap-3">
        {brand === null ? null : (
          <span className="grid size-7 place-items-center rounded-sm bg-raised">
            <BrandLogo brand={brand} />
          </span>
        )}
        <h3 className="flex-1 font-medium">
          {label}
          {named ? null : (
            <span className="t3 ml-2 text-xs font-normal">{provider.name}</span>
          )}
        </h3>
        {pill}
      </header>
      {usage}
      {children}
    </article>
  );
}

function useRemove(workspaceId: string, provider: Provider) {
  const remove = useRemoveProvider(workspaceId, provider.id);
  return async (what: string) => {
    const question = i18n.t("settings:providerCard.removeConfirm", {
      name: providerBrand(provider.preset).label,
      what,
    });
    if (window.confirm(question)) await remove.mutateAsync();
  };
}

function ApiKeyCard({ workspaceId, provider, usage }: CardProps) {
  const { t } = useTranslation("settings");
  const [message, setMessage] = useState<string>();
  const remove = useRemove(workspaceId, provider);
  const test = useMutation({
    mutationFn: () =>
      api(
        `/api/providers/${encodeURIComponent(provider.id)}/test`,
        providerTestSchema,
        {
          method: "POST",
          body: {},
        },
      ),
    onSuccess: (result) =>
      setMessage(
        t("providerCard.modelsAvailable", { count: result.models.length }),
      ),
    onError: (failure) => setMessage(errorText(failure)),
  });
  return (
    <Frame
      provider={provider}
      usage={usage}
      pill={<Pill ok>{t("providerCard.connected")}</Pill>}
    >
      <p className="text-sm">
        {t("providerCard.apiKey")} ·{" "}
        <code className="mono break-all text-xs">{provider.apiKeyRef}</code>
      </p>
      {message === undefined ? null : <p className="t3 text-xs">{message}</p>}
      <div className="mt-auto flex gap-2">
        <Button
          variant="ghost"
          size="sm"
          disabled={test.isPending}
          onClick={() => test.mutate()}
        >
          {test.isPending ? t("providerCard.testing") : t("providerCard.test")}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            void remove(t("providerCard.removeWhatKey")).catch((e: unknown) =>
              setMessage(errorText(e)),
            )
          }
        >
          {t("providerCard.delete")}
        </Button>
      </div>
    </Frame>
  );
}

function SubscriptionCard({ workspaceId, provider, usage }: CardProps) {
  const { t } = useTranslation("settings");
  const status = useSubscriptionStatus(provider.id);
  const restart = useRestartChatgptLogin(workspaceId, provider.id);
  const logout = useLogoutChatgpt(workspaceId, provider.id);
  const remove = useRemove(workspaceId, provider);
  const chatgpt = provider.preset === "chatgpt";
  const data = status.data;
  const pill =
    data?.state === "connected" ? (
      <Pill ok>{planLabel(provider.preset, data.plan)}</Pill>
    ) : (
      <Pill ok={false}>
        {data?.state === "pending"
          ? t("providerCard.pending")
          : t("providerCard.disconnected")}
      </Pill>
    );
  const failure = status.error ?? restart.error ?? logout.error;
  const cli = chatgpt ? cliName.chatgpt : cliName.claude;
  return (
    <Frame provider={provider} pill={pill} usage={usage}>
      <p className="t3 text-sm">
        {data?.state === "connected" && data.email
          ? t("providerCard.viaCliEmail", { cli, email: data.email })
          : t("providerCard.viaCli", { cli })}
      </p>
      {data?.state === "pending" ? <PendingLogin login={data.login} /> : null}
      {data?.state === "error" ? (
        <p className="text-sm text-danger">{data.message}</p>
      ) : null}
      {data?.state === "connected" && data.quotas ? (
        <div className="flex flex-col gap-3">
          {[data.quotas.primary, data.quotas.secondary].map((window) =>
            window ? (
              <QuotaBar key={window.windowMinutes ?? 0} window={window} />
            ) : null,
          )}
        </div>
      ) : data?.state === "connected" ? (
        <p className="t3 text-xs">{t("providerCard.quotasLater")}</p>
      ) : null}
      {failure ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(failure)}
        </p>
      ) : null}
      <div className="mt-auto flex flex-wrap gap-2">
        {chatgpt &&
        (data?.state === "disconnected" || data?.state === "error") ? (
          <Button
            size="sm"
            onClick={() => restart.mutate()}
            disabled={restart.isPending}
          >
            {t("providerCard.connect")}
          </Button>
        ) : null}
        <Button variant="ghost" size="sm" onClick={() => void status.refetch()}>
          {t("providerCard.refresh")}
        </Button>
        {chatgpt && data?.state === "connected" ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              window.confirm(t("providerCard.logoutConfirm")) && logout.mutate()
            }
          >
            {t("providerCard.logout")}
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void remove(t("providerCard.removeWhatConnection"))}
        >
          {t("providerCard.delete")}
        </Button>
      </div>
    </Frame>
  );
}

/** One provider, as a card of the mockup's "Providers" page. */
export function ProviderCard(props: CardProps) {
  return providerBrand(props.provider.preset).subscription ? (
    <SubscriptionCard {...props} />
  ) : (
    <ApiKeyCard {...props} />
  );
}
