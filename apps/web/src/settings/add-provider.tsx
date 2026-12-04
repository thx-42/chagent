import type { Provider } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { cn } from "../lib/cn.ts";
import { type Brand, BrandLogo } from "../models/brand-logo.tsx";
import { Button } from "../ui/button.tsx";
import { errorText } from "./errors.ts";
import { ClaudeSetup } from "./subscription-connection.tsx";
import { useConnectChatgpt } from "./subscription-queries.ts";

type Kind = "key" | "chatgpt" | "claude";

const kinds: { id: Kind; brand: Brand | null; title: string; hint: string }[] =
  [
    {
      id: "key",
      brand: null,
      title: "Clé API",
      hint: "OpenAI, Anthropic, OpenRouter, DeepSeek…",
    },
    {
      id: "chatgpt",
      brand: "openai",
      title: "Codex",
      hint: "Sur ton forfait ChatGPT",
    },
    {
      id: "claude",
      brand: "claude",
      title: "Claude",
      hint: "Pro ou Max, par un jeton",
    },
  ];

function Codex({
  workspaceId,
  onDone,
}: {
  workspaceId: string;
  onDone: () => void;
}) {
  const connect = useConnectChatgpt(workspaceId);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">
        chagent te donne un code à saisir chez OpenAI ; sa carte apparaît
        ensuite ici.
      </p>
      <Button
        onClick={() => connect.mutate(undefined, { onSuccess: onDone })}
        disabled={connect.isPending}
      >
        {connect.isPending ? "Connexion…" : "Se connecter"}
      </Button>
      {connect.error === null ? null : (
        <p role="alert" className="text-sm text-danger">
          {errorText(connect.error)}
        </p>
      )}
    </div>
  );
}

/** « + Ajouter » : a key, or one of the two subscriptions not yet there. */
export function AddProvider({
  workspaceId,
  providers,
  onClose,
}: {
  workspaceId: string;
  providers: Provider[];
  onClose: () => void;
}) {
  const [kind, setKind] = useState<Kind>("key");
  const has = (preset: string) =>
    providers.some((entry) => entry.preset === preset);
  const open = kinds.filter((entry) => entry.id === "key" || !has(entry.id));
  return (
    <section className="flex flex-col gap-4 rounded-sm border border-accent bg-surface p-4">
      <header className="flex items-center justify-between">
        <h3 className="font-semibold">Ajouter un fournisseur</h3>
        <Button variant="ghost" onClick={onClose}>
          Fermer
        </Button>
      </header>
      <div className="grid gap-2 sm:grid-cols-3">
        {open.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={kind === entry.id}
            onClick={() => setKind(entry.id)}
            className={cn(
              "flex flex-col items-start gap-1 rounded-sm border p-3 text-left",
              kind === entry.id
                ? "border-accent bg-accent-soft"
                : "border-line hover:bg-sunken",
            )}
          >
            <span className="flex items-center gap-2 font-semibold">
              {entry.brand === null ? null : <BrandLogo brand={entry.brand} />}
              {entry.title}
            </span>
            <span className="text-xs text-muted">{entry.hint}</span>
          </button>
        ))}
      </div>
      {kind === "key" ? (
        <Link
          to="/bienvenue/$workspaceId/fournisseurs"
          params={{ workspaceId }}
          className="text-sm font-semibold text-accent underline-offset-4 hover:underline"
        >
          Ajouter une clé API
        </Link>
      ) : kind === "chatgpt" ? (
        <Codex workspaceId={workspaceId} onDone={onClose} />
      ) : (
        <ClaudeSetup workspaceId={workspaceId} />
      )}
    </section>
  );
}
