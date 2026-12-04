import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { Button } from "../ui/button.tsx";
import { PATTERNS } from "./agent-draft.ts";
import type { StepProps } from "./agent-steps.ts";
import { useModels, useProviders } from "./queries.ts";

const fieldClass = "flex flex-col gap-1 text-sm font-semibold";
const selectClass =
  "min-h-[var(--touch)] w-full rounded-md border border-line bg-sunken px-3 text-md text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

export function ContextStep({ answers, update }: StepProps) {
  return (
    <>
      <label htmlFor="agent-context" className={fieldClass}>
        À propos de toi{" "}
        <span className="font-normal text-muted">(facultatif)</span>
        <textarea
          id="agent-context"
          value={answers.context}
          onChange={(event) => update({ context: event.target.value })}
          placeholder="Je vis à Lyon, je voyage souvent en Asie…"
          maxLength={2000}
          rows={6}
          className="w-full rounded-md border border-line bg-sunken px-3 py-2 text-md font-normal text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
      </label>
      <p className="text-xs text-muted">
        Ces informations vont dans son fichier ; plus tard, dans sa mémoire.
      </p>
    </>
  );
}

export function ModelStep({
  answers,
  update,
  workspaceId,
}: StepProps & { workspaceId: string }) {
  const providers = useProviders(workspaceId);
  const list = providers.data ?? [];
  // The agent file names its provider; the models route takes its id.
  const models = useModels(
    list.find((provider) => provider.name === answers.provider)?.id,
  );
  return (
    <>
      <label htmlFor="agent-provider" className={fieldClass}>
        Fournisseur
        <select
          id="agent-provider"
          value={answers.provider}
          onChange={(event) =>
            update({ provider: event.target.value, model: "" })
          }
          className={selectClass}
        >
          <option value="">Choisir un fournisseur…</option>
          {list.map((provider) => (
            <option key={provider.id} value={provider.name}>
              {provider.name}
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
          value={answers.model}
          onChange={(event) => update({ model: event.target.value })}
          disabled={answers.provider === "" || models.isPending}
          className={selectClass}
        >
          <option value="">Choisir un modèle…</option>
          {(models.data?.models ?? []).map((model) => (
            <option key={model} value={model}>
              {model}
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

export function AppearanceStep({ answers, update }: StepProps) {
  return (
    <>
      <div className="flex justify-center rounded-md border border-line bg-sunken p-4">
        <CatAvatar
          seed={answers.handle || answers.name || "agent"}
          kind="agent"
          appearance={{ hue: answers.hue, pattern: answers.pattern }}
          size={96}
        />
      </div>
      <label htmlFor="agent-hue" className={fieldClass}>
        Teinte <span className="font-normal text-muted">{answers.hue}°</span>
        <input
          id="agent-hue"
          type="range"
          min={0}
          max={359}
          step={1}
          value={answers.hue}
          onChange={(event) => update({ hue: Number(event.target.value) })}
          className="w-full accent-accent"
        />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Motif</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {PATTERNS.map((pattern) => (
            <Button
              key={pattern.value}
              variant={
                answers.pattern === pattern.value ? "primary" : "secondary"
              }
              aria-pressed={answers.pattern === pattern.value}
              onClick={() => update({ pattern: pattern.value })}
              className="h-auto py-2 text-xs"
            >
              {pattern.label}
            </Button>
          ))}
        </div>
      </fieldset>
    </>
  );
}
