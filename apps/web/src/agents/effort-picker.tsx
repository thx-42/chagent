import {
  type Effort,
  effortSchema,
  type FixedEffort,
  fixedEffortSchema,
} from "@chagent/shared";
import { useTranslation } from "react-i18next";

const fieldClass = "flex flex-col gap-1 text-sm font-semibold";
const selectClass =
  "min-h-[var(--touch)] w-full rounded-md border border-line bg-sunken px-3 text-md font-normal text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

const levels = fixedEffortSchema.options;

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
  const { t } = useTranslation("agents");
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label htmlFor="agent-effort" className={fieldClass}>
        {t("effort.label")}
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
          <option value="">{t("effort.default")}</option>
          <option value="auto">{t("effort.auto")}</option>
          {levels.map((value) => (
            <option key={value} value={value}>
              {t(`effort.levels.${value}`)}
            </option>
          ))}
        </select>
      </label>
      {effort === "auto" ? (
        <label htmlFor="agent-effort-max" className={fieldClass}>
          {t("effort.max")}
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
            {levels.map((value) => (
              <option key={value} value={value}>
                {t(`effort.levels.${value}`)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <p className="text-xs font-normal text-muted sm:col-span-2">
        {t(effort === "auto" ? "effort.autoHint" : "effort.hint")}
      </p>
    </div>
  );
}
