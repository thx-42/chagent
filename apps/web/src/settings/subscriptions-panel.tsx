import type {
  Provider,
  SubscriptionPreset,
  SubscriptionStatus,
} from "@chagent/shared";
import { useState } from "react";
import { cn } from "../lib/cn.ts";
import { type Brand, BrandLogo } from "../models/brand-logo.tsx";
import { SubscriptionCard } from "./subscription-card.tsx";
import { SubscriptionConnection } from "./subscription-connection.tsx";
import { useSubscriptionStatus } from "./subscription-queries.ts";

function stateText(
  provider: Provider | undefined,
  status: SubscriptionStatus | undefined,
): string {
  if (provider === undefined) return "À connecter";
  if (status === undefined) return "…";
  if (status.state === "connected") return "Connecté";
  if (status.state === "pending") return "En attente";
  return "À connecter";
}

function stateClass(state: string): string {
  if (state === "Connecté") return "text-ok";
  if (state === "En attente") return "text-warn";
  return "text-muted";
}

function Choice({
  brand,
  title,
  hint,
  state,
  selected,
  onSelect,
}: {
  brand: Brand;
  title: string;
  hint: string;
  state: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "flex flex-col gap-1 rounded-sm border p-3 text-left",
        selected
          ? "border-accent bg-accent-soft"
          : "border-line bg-surface hover:bg-sunken",
      )}
    >
      <span className="flex items-center gap-2 font-semibold">
        <BrandLogo brand={brand} />
        {title}
      </span>
      <span className="text-xs text-muted">{hint}</span>
      <span className={cn("text-xs", stateClass(state))}>{state}</span>
    </button>
  );
}

/** The subscription choices, the selected login, and its live card. */
export function SubscriptionsPanel({
  workspaceId,
  providers,
}: {
  workspaceId: string;
  providers: Provider[];
}) {
  const [choice, setChoice] = useState<SubscriptionPreset>("chatgpt");
  const chatgpt = providers.find((provider) => provider.preset === "chatgpt");
  const claude = providers.find((provider) => provider.preset === "claude");
  const chatgptStatus = useSubscriptionStatus(chatgpt?.id);
  const claudeStatus = useSubscriptionStatus(claude?.id);
  const provider = choice === "chatgpt" ? chatgpt : claude;
  const query = choice === "chatgpt" ? chatgptStatus : claudeStatus;

  return (
    <section className="grid gap-4 rounded-md border border-line bg-surface p-4 lg:grid-cols-[16rem_1fr_1fr]">
      <div className="flex flex-col gap-2">
        <h4 className="text-sm font-semibold">Abonnements</h4>
        <Choice
          brand="openai"
          title="ChatGPT"
          hint="Codex, sur ton forfait ChatGPT"
          state={stateText(chatgpt, chatgptStatus.data)}
          selected={choice === "chatgpt"}
          onSelect={() => setChoice("chatgpt")}
        />
        <Choice
          brand="claude"
          title="Claude"
          hint="Pro ou Max, par un jeton"
          state={stateText(claude, claudeStatus.data)}
          selected={choice === "claude"}
          onSelect={() => setChoice("claude")}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-3 border-t border-line pt-4 lg:border-t-0 lg:border-l lg:pl-4 lg:pt-0">
        <SubscriptionConnection
          kind={choice}
          workspaceId={workspaceId}
          provider={provider}
          status={query.data}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-3 border-t border-line pt-4 lg:border-t-0 lg:border-l lg:pl-4 lg:pt-0">
        {provider === undefined ? (
          <p className="text-sm text-muted">
            Aucun abonnement à afficher pour l'instant.
          </p>
        ) : (
          <SubscriptionCard
            workspaceId={workspaceId}
            provider={provider}
            status={query.data}
            isFetching={query.isFetching}
            onRefetch={() => void query.refetch()}
          />
        )}
      </div>
    </section>
  );
}
