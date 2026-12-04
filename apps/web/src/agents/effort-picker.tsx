import {
  type Effort,
  effortSchema,
  type FixedEffort,
  fixedEffortSchema,
} from "@chagent/shared";

const fieldClass = "flex flex-col gap-1 text-sm font-semibold";
const selectClass =
  "min-h-[var(--touch)] w-full rounded-md border border-line bg-sunken px-3 text-md font-normal text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

export const effortLabels: Record<FixedEffort, string> = {
  low: "Faible",
  medium: "Moyen",
  high: "Élevé",
  xhigh: "Très élevé",
};

const levels = Object.entries(effortLabels) as [FixedEffort, string][];

/** How hard the model thinks: its default, a fixed level, or auto up to a cap. */
export function EffortPicker({
  effort,
  effortMax,
  onChange,
}: {
  effort: Effort | "";
  effortMax: FixedEffort;
  onChange: (patch: { effort?: Effort | ""; effortMax?: FixedEffort }) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label htmlFor="agent-effort" className={fieldClass}>
        Effort de réflexion
        <select
          id="agent-effort"
          value={effort}
          onChange={(event) =>
            onChange({
              effort: effortSchema.safeParse(event.target.value).data ?? "",
            })
          }
          className={selectClass}
        >
          <option value="">Par défaut du modèle</option>
          <option value="auto">Auto</option>
          {levels.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {effort === "auto" ? (
        <label htmlFor="agent-effort-max" className={fieldClass}>
          Au plus
          <select
            id="agent-effort-max"
            value={effortMax}
            onChange={(event) =>
              onChange({
                effortMax: fixedEffortSchema.parse(event.target.value),
              })
            }
            className={selectClass}
          >
            {levels.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <p className="text-xs font-normal text-muted sm:col-span-2">
        {effort === "auto"
          ? "Auto : réflexion légère pour une question simple ou après une action, plus poussée pour une analyse ou une longue demande, sans dépasser le plafond."
          : "Plus d’effort : des réponses plus réfléchies, mais plus lentes et plus chères. Certains modèles ignorent ce réglage."}
      </p>
    </div>
  );
}
