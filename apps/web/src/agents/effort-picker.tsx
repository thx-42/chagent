import {
  type Effort,
  effortSchema,
  type FixedEffort,
  fixedEffortSchema,
} from "@chagent/shared";
import { useTranslation } from "react-i18next";

const selectClass = "input max-md:min-h-[var(--touch)]";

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
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="field">
        <label htmlFor="agent-effort" className="label">
          {t("effort.label")}
        </label>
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
      </div>
      {effort === "auto" ? (
        <div className="field">
          <label htmlFor="agent-effort-max" className="label">
            {t("effort.max")}
          </label>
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
        </div>
      ) : null}
    </div>
  );
}
