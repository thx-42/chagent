import type { Provider } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { BrandLogo } from "../models/brand-logo.tsx";
import { ModelIcon } from "../models/model-label.tsx";
import { prettyModel } from "../models/model-name.ts";
import { providerBrand } from "../models/provider-brand.ts";
import { useModels, useProviders } from "../onboarding/queries.ts";

const selectClass = "input max-md:min-h-[var(--touch)]";

/** Readable names; the exact id when two would read the same. */
function optionLabels(models: readonly string[]): [string, string][] {
  const pretty = models.map(prettyModel);
  return models.map((model, index) => {
    const label = pretty[index] ?? model;
    const twice = pretty.indexOf(label) !== pretty.lastIndexOf(label);
    return [model, twice ? `${label} (${model})` : label];
  });
}

function providerOption(entry: Provider) {
  const { label } = providerBrand(entry.preset);
  const named = [entry.preset, label].includes(entry.name);
  return (
    <option key={entry.id} value={entry.name}>
      {named ? label : `${label} · ${entry.name}`}
    </option>
  );
}

/** The provider and model an agent file names. */
export function ModelPicker({
  workspaceId,
  provider,
  model,
  onChange,
}: {
  workspaceId: string;
  provider: string;
  model: string;
  onChange: (patch: { provider?: string; model?: string }) => void;
}) {
  const { t } = useTranslation("agents");
  const providers = useProviders(workspaceId);
  const list = providers.data ?? [];
  // The agent file names its provider; the models route takes its id.
  const chosen = list.find((entry) => entry.name === provider);
  const models = useModels(chosen?.id);
  const brand = chosen ? providerBrand(chosen.preset).brand : null;
  const paid = list.filter(
    (entry) => !providerBrand(entry.preset).subscription,
  );
  const plans = list.filter(
    (entry) => providerBrand(entry.preset).subscription,
  );
  return (
    <>
      <div className="field">
        <label
          htmlFor="agent-provider"
          className="label flex items-center gap-1.5"
        >
          {t("model.provider")}
          {brand === null ? null : <BrandLogo brand={brand} />}
        </label>
        <select
          id="agent-provider"
          value={provider}
          onChange={(event) =>
            onChange({ provider: event.target.value, model: "" })
          }
          className={selectClass}
        >
          <option value="">{t("model.chooseProvider")}</option>
          {paid.length === 0 ? null : (
            <optgroup label={t("model.apiKeys")}>
              {paid.map(providerOption)}
            </optgroup>
          )}
          {plans.length === 0 ? null : (
            <optgroup label={t("model.subscriptions")}>
              {plans.map(providerOption)}
            </optgroup>
          )}
        </select>
      </div>
      {providers.isError ? (
        <p role="alert" className="text-sm text-danger">
          {t("model.providersError")}
        </p>
      ) : null}
      {providers.isSuccess && list.length === 0 ? (
        <p className="t3 text-sm">{t("model.noProvider")}</p>
      ) : null}
      <div className="field">
        <label
          htmlFor="agent-model"
          className="label flex items-center gap-1.5"
        >
          {t("model.model")}
          {model === "" ? null : <ModelIcon model={model} />}
        </label>
        <select
          id="agent-model"
          value={model}
          onChange={(event) => onChange({ model: event.target.value })}
          disabled={provider === "" || models.isPending}
          className={selectClass}
        >
          <option value="">{t("model.chooseModel")}</option>
          {optionLabels(models.data?.models ?? []).map(([model, label]) => (
            <option key={model} value={model}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {models.isError ? (
        <p role="alert" className="text-sm text-danger">
          {t("model.modelsError")}
        </p>
      ) : null}
    </>
  );
}
