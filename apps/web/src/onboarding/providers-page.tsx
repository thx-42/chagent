import {
  type CreateProvider,
  type Provider,
  type ProviderPreset,
  providerSchema,
} from "@felis/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError, api } from "../lib/api.ts";
import { cn } from "../lib/cn.ts";
import { BrandLogo } from "../models/brand-logo.tsx";
import { ModelLabel } from "../models/model-label.tsx";
import { providerBrand } from "../models/provider-brand.ts";
import { ClaudeSetup } from "../settings/subscription-connection.tsx";
import { useSubscriptionStatus } from "../settings/subscription-queries.ts";
import { useSpace } from "../space/queries.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { buildProviderBody } from "./form.ts";
import { OnboardingLayout } from "./onboarding-layout.tsx";
import {
  ChatgptConnect,
  ConfiguredProviders,
  type Kind,
  KindTabs,
} from "./provider-kinds.tsx";
import { useModels, useProviders } from "./queries.ts";

const presets = [
  "opencode-go",
  "deepseek",
  "openai",
  "anthropic",
  "openrouter",
  "inception",
  "openai-compatible",
] as const;

const fieldClass = "field label";

function PresetPicker({
  preset,
  onChange,
}: {
  preset: ProviderPreset;
  onChange: (preset: ProviderPreset) => void;
}) {
  const { t } = useTranslation("onboarding");
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="sr-only">{t("providers.legend")}</legend>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {presets.map((option) => {
          const { brand } = providerBrand(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={preset === option}
              onClick={() => onChange(option)}
              className={cn(
                "card flex items-center gap-2.5 p-2.5 text-left text-[13px] font-semibold hover:bg-hover",
                preset === option && "bg-hover",
              )}
            >
              <span
                aria-hidden="true"
                className="mono grid size-[30px] flex-none place-items-center rounded-[9px] bg-raised text-[13px] text-ink"
              >
                {brand === null ? "{}" : <BrandLogo brand={brand} />}
              </span>
              {t(`providers.preset.${option}.label`)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function ProviderFields({
  preset,
  baseUrl,
  apiKey,
  onBaseUrl,
  onApiKey,
}: {
  preset: ProviderPreset;
  baseUrl: string;
  apiKey: string;
  onBaseUrl: (value: string) => void;
  onApiKey: (value: string) => void;
}) {
  const { t } = useTranslation("onboarding");
  return (
    <>
      {preset === "openai-compatible" ? (
        <label htmlFor="provider-base-url" className={fieldClass}>
          {t("providers.baseUrlLabel")}
          <Input
            id="provider-base-url"
            type="url"
            value={baseUrl}
            onChange={(event) => onBaseUrl(event.target.value)}
            placeholder={t("providers.baseUrlPlaceholder")}
            autoComplete="off"
          />
        </label>
      ) : null}
      <label htmlFor="provider-key" className={fieldClass}>
        {t("providers.apiKeyLabel")}
        <Input
          id="provider-key"
          type="password"
          value={apiKey}
          onChange={(event) => onApiKey(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          maxLength={500}
          className="mono"
        />
      </label>
    </>
  );
}

function ProviderForm({
  workspaceId,
  onCreated,
}: {
  workspaceId: string;
  onCreated: (provider: Provider) => void;
}) {
  const { t } = useTranslation("onboarding");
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
            : t("providers.testFailed"),
      );
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <PresetPicker preset={preset} onChange={setPreset} />
      <div className="flex flex-col gap-3 rounded-md border border-line bg-panel p-3.5">
        <ProviderFields
          preset={preset}
          baseUrl={baseUrl}
          apiKey={apiKey}
          onBaseUrl={setBaseUrl}
          onApiKey={setApiKey}
        />
        {error === undefined ? null : (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button
          type="submit"
          variant="accent"
          size="lg"
          className="w-full"
          disabled={mutation.isPending || apiKey.trim() === ""}
        >
          {mutation.isPending ? t("providers.testing") : t("providers.submit")}
        </Button>
      </div>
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
  const { t } = useTranslation("onboarding");
  return (
    <div className="flex flex-col gap-2 rounded-md border border-line bg-panel p-3 text-sm">
      <p role="status" className="font-semibold text-ok">
        {models === undefined
          ? t("providers.created.saved", { name: provider.name })
          : t("providers.created.savedWithModels", {
              name: provider.name,
              count: models.length,
            })}
      </p>
      <p className="t3">
        {t("providers.created.keyStored")}{" "}
        <code className="mono break-all">{provider.apiKeyRef}</code>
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

/** Whether at least one provider can answer: a pending login cannot yet. */
function useReady(providers: Provider[]): boolean {
  const chatgpt = providers.find((entry) => entry.preset === "chatgpt");
  const status = useSubscriptionStatus(chatgpt?.id);
  return (
    providers.some((entry) => entry.preset !== "chatgpt") ||
    status.data?.state === "connected"
  );
}

function ProviderSetup({
  workspaceId,
  step,
  onContinue,
}: {
  workspaceId: string;
  step: number | undefined;
  onContinue: () => void;
}) {
  const { t } = useTranslation("onboarding");
  const providers = useProviders(workspaceId);
  const [kind, setKind] = useState<Kind>("key");
  const [created, setCreated] = useState<Provider>();
  const models = useModels(created?.id);
  const existing = providers.data ?? [];
  const has = (preset: string) =>
    existing.some((entry) => entry.preset === preset);
  const ready = useReady(existing);

  return (
    <OnboardingLayout step={step} title={t("providers.titleOwned")} wide>
      <KindTabs kind={kind} onChange={setKind} />
      {kind === "key" ? (
        <ProviderForm workspaceId={workspaceId} onCreated={setCreated} />
      ) : kind === "chatgpt" ? (
        <ChatgptConnect workspaceId={workspaceId} existing={has("chatgpt")} />
      ) : has("claude") ? null : (
        <ClaudeSetup workspaceId={workspaceId} />
      )}
      {created === undefined ? null : (
        <CreatedProvider provider={created} models={models.data?.models} />
      )}
      <ConfiguredProviders workspaceId={workspaceId} providers={existing} />
      {providers.isError ? (
        <p role="alert" className="text-sm text-danger">
          {t("providers.loadFailed")}
        </p>
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        className="self-end"
        disabled={!ready}
        onClick={onContinue}
      >
        {t("providers.continue")}
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </Button>
    </OnboardingLayout>
  );
}

/** The first run: before any workspace, in one's own space (D-209). */
export function FirstProvidersPage() {
  const navigate = useNavigate();
  const space = useSpace();
  if (space === undefined) return null;
  return (
    <ProviderSetup
      workspaceId={space.id}
      step={2}
      onContinue={() => void navigate({ to: "/welcome/workspace" })}
    />
  );
}

/** The providers of a workspace added later, or of one reached from settings. */
export function ProvidersPage() {
  const { t } = useTranslation("onboarding");
  const params = useParams({ strict: false });
  const workspaceId = params.workspaceId ?? "";
  const navigate = useNavigate();
  if (workspaceId === "") {
    return (
      <OnboardingLayout step={undefined} title={t("providers.title")}>
        <p className="text-sm text-danger">{t("providers.missingWorkspace")}</p>
      </OnboardingLayout>
    );
  }
  return (
    <ProviderSetup
      workspaceId={workspaceId}
      step={undefined}
      onContinue={() =>
        void navigate({
          to: "/welcome/$workspaceId/agent",
          params: { workspaceId },
        })
      }
    />
  );
}
