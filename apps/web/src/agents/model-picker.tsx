import { prettyModel } from "../models/model-name.ts";
import { useModels, useProviders } from "../onboarding/queries.ts";

const fieldClass = "flex flex-col gap-1 text-sm font-semibold";
const selectClass =
  "min-h-[var(--touch)] w-full rounded-md border border-line bg-sunken px-3 text-md font-normal text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** Readable names; the exact id when two would read the same. */
function optionLabels(models: readonly string[]): [string, string][] {
  const pretty = models.map(prettyModel);
  return models.map((model, index) => {
    const label = pretty[index] ?? model;
    const twice = pretty.indexOf(label) !== pretty.lastIndexOf(label);
    return [model, twice ? `${label} (${model})` : label];
  });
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
  const providers = useProviders(workspaceId);
  const list = providers.data ?? [];
  // The agent file names its provider; the models route takes its id.
  const models = useModels(list.find((entry) => entry.name === provider)?.id);
  return (
    <>
      <label htmlFor="agent-provider" className={fieldClass}>
        Fournisseur
        <select
          id="agent-provider"
          value={provider}
          onChange={(event) =>
            onChange({ provider: event.target.value, model: "" })
          }
          className={selectClass}
        >
          <option value="">Choisir un fournisseur…</option>
          {list.map((entry) => (
            <option key={entry.id} value={entry.name}>
              {entry.name}
            </option>
          ))}
        </select>
      </label>
      {providers.isError ? (
        <p role="alert" className="text-sm text-danger">
          La liste des fournisseurs n’a pas pu être chargée.
        </p>
      ) : null}
      {providers.isSuccess && list.length === 0 ? (
        <p className="text-sm text-muted">
          Aucun fournisseur. Reviens à l’étape précédente pour en ajouter un.
        </p>
      ) : null}
      <label htmlFor="agent-model" className={fieldClass}>
        Modèle
        <select
          id="agent-model"
          value={model}
          onChange={(event) => onChange({ model: event.target.value })}
          disabled={provider === "" || models.isPending}
          className={selectClass}
        >
          <option value="">Choisir un modèle…</option>
          {optionLabels(models.data?.models ?? []).map(([model, label]) => (
            <option key={model} value={model}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {models.isError ? (
        <p role="alert" className="text-sm text-danger">
          Les modèles de ce fournisseur n’ont pas pu être chargés.
        </p>
      ) : null}
    </>
  );
}
