import {
  type CreateProvider,
  type Provider,
  type ProviderPreset,
  providerSchema,
} from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { ApiError, api } from "../lib/api.ts";
import { ModelLabel } from "../models/model-label.tsx";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { buildProviderBody } from "./form.ts";
import { OnboardingLayout } from "./onboarding-layout.tsx";
import { useModels, useProviders } from "./queries.ts";

const presets: { value: ProviderPreset; label: string; hint: string }[] = [
  { value: "opencode-go", label: "OpenCode Go", hint: "Passerelle OpenCode." },
  { value: "deepseek", label: "DeepSeek", hint: "API DeepSeek officielle." },
  { value: "openai", label: "OpenAI", hint: "API OpenAI, au jeton." },
  { value: "anthropic", label: "Anthropic", hint: "API Claude, au jeton." },
  {
    value: "openrouter",
    label: "OpenRouter",
    hint: "Passerelle multi-modèles.",
  },
  { value: "inception", label: "Inception", hint: "Modèles Mercury." },
  {
    value: "openai-compatible",
    label: "Compatible OpenAI",
    hint: "Toute API /v1 compatible.",
  },
];

const fieldClass = "flex flex-col gap-1 text-sm font-semibold";

function PresetPicker({
  preset,
  onChange,
}: {
  preset: ProviderPreset;
  onChange: (preset: ProviderPreset) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold">Fournisseur</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {presets.map((option) => (
          <Button
            key={option.value}
            variant={preset === option.value ? "primary" : "secondary"}
            aria-pressed={preset === option.value}
            onClick={() => onChange(option.value)}
            className="h-auto flex-col gap-0.5 py-2"
          >
            <span>{option.label}</span>
            <span className="text-xs font-normal opacity-80">
              {option.hint}
            </span>
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

function ProviderForm({
  workspaceId,
  onCreated,
}: {
  workspaceId: string;
  onCreated: (provider: Provider) => void;
}) {
  const [preset, setPreset] = useState<ProviderPreset>("opencode-go");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState<string>();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (body: CreateProvider) =>
      api(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/providers`,
        providerSchema,
        { body },
      ),
    onSuccess: (provider) => {
      setApiKey("");
      setError(undefined);
      onCreated(provider);
      return queryClient.invalidateQueries({
        queryKey: ["providers", workspaceId],
      });
    },
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    try {
      await mutation.mutateAsync(
        buildProviderBody({ preset, baseUrl, apiKey }),
      );
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : failure instanceof Error
            ? failure.message
            : "Le test de la clé a échoué. Vérifiez-la puis réessayez.",
      );
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <PresetPicker preset={preset} onChange={setPreset} />
      {preset === "openai-compatible" ? (
        <label htmlFor="provider-base-url" className={fieldClass}>
          Adresse de base
          <Input
            id="provider-base-url"
            type="url"
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            placeholder="https://api.exemple.fr/v1"
            autoComplete="off"
            className="font-normal"
          />
        </label>
      ) : null}
      <label htmlFor="provider-key" className={fieldClass}>
        Clé API
        <Input
          id="provider-key"
          type="password"
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          maxLength={500}
          className="font-normal"
        />
        <span className="text-xs font-normal text-muted">
          La clé part directement dans le coffre ; les agents n’en voient qu’une
          référence.
        </span>
      </label>
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button
        type="submit"
        disabled={mutation.isPending || apiKey.trim() === ""}
      >
        {mutation.isPending ? "Test en cours…" : "Tester et enregistrer"}
      </Button>
    </form>
  );
}

function CreatedProvider({
  provider,
  models,
}: {
  provider: Provider;
  models: string[] | undefined;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-md border border-ok bg-sunken p-3 text-sm">
      <p role="status" className="font-semibold text-ok">
        ✓ {provider.name} est enregistré
        {models === undefined ? "." : ` · ${models.length} modèles.`}
      </p>
      <p className="text-muted">
        Clé rangée dans le coffre sous{" "}
        <code className="break-all font-mono">{provider.apiKeyRef}</code>
      </p>
      {models === undefined ? null : (
        <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto text-xs">
          {models.map((model) => (
            <li key={model} className="break-all">
              <ModelLabel model={model} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ProvidersPage() {
  const params = useParams({ strict: false });
  const workspaceId = params.workspaceId ?? "";
  const navigate = useNavigate();
  const providers = useProviders(workspaceId);
  const [created, setCreated] = useState<Provider>();
  const models = useModels(created?.id);
  const existing = providers.data ?? [];
  const ready = existing.length > 0 || created !== undefined;

  if (workspaceId === "") {
    return (
      <OnboardingLayout step={2} title="Fournisseurs">
        <p className="text-sm text-danger">
          Workspace introuvable. Revenez à l’étape précédente.
        </p>
      </OnboardingLayout>
    );
  }

  return (
    <OnboardingLayout step={2} title="Tes fournisseurs">
      <p className="text-sm text-muted">
        Choisis au moins un fournisseur. Tu pourras en ajouter d’autres plus
        tard.
      </p>
      <ProviderForm workspaceId={workspaceId} onCreated={setCreated} />
      {created === undefined ? null : (
        <CreatedProvider provider={created} models={models.data?.models} />
      )}
      {existing.length === 0 ? null : (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">Déjà configurés</h2>
          <ul className="flex flex-col gap-1">
            {existing.map((provider) => (
              <li key={provider.id} className="flex items-center gap-2 text-sm">
                <Badge>{provider.preset}</Badge>
                <span>{provider.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {providers.isError ? (
        <p role="alert" className="text-sm text-danger">
          La liste des fournisseurs n’a pas pu être chargée.
        </p>
      ) : null}
      <Button
        type="button"
        disabled={!ready}
        onClick={() =>
          navigate({
            to: "/bienvenue/$workspaceId/agent",
            params: { workspaceId },
          })
        }
      >
        Continuer
      </Button>
    </OnboardingLayout>
  );
}
