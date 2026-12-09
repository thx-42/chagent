import { customLimits, type ProjectResources } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { cn } from "../lib/cn.ts";
import { Choice } from "./form-parts.tsx";
import {
  type ResourcesDraft,
  resourcesOf,
  sizeChoices,
  sizeFigures,
} from "./resources.ts";

/** « 2 CPU · 4 Go · 10 Go », or « 0,5 CPU · 256 Mo · 2 Go ». */
export function SizeText({ resources }: { resources: ProjectResources }) {
  const { t, i18n } = useTranslation("projects");
  const figures = sizeFigures(resources, i18n.language);
  return (
    <span className="mono t3 text-xs">
      {t("sizeLine", {
        cpus: figures.cpus,
        memory: t(`units.${figures.memoryUnit}`, { value: figures.memory }),
        disk: figures.disk,
      })}
    </span>
  );
}

const mebibyte = 1024 ** 2;
const gibibyte = 1024 ** 3;

function Figure({
  label,
  unit,
  value,
  min,
  max,
  step,
  disabled,
  onChange,
}: {
  label: string;
  unit: string;
  value: string;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center gap-1.5 text-xs">
      <span className="t2">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={cn(fieldClass, "mono w-[84px]")}
      />
      <span className="t3">{unit}</span>
    </label>
  );
}

/** The size of an environment: three presets, or figures typed by hand. */
export function ResourcesField({
  value,
  onChange,
  disabled = false,
}: {
  value: ResourcesDraft;
  onChange: (patch: Partial<ResourcesDraft>) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation("projects");
  const resources = resourcesOf(value);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-3.5">
        <Choice
          values={sizeChoices}
          value={value.size}
          disabled={disabled}
          label={(size) => t(`form.sizes.${size}`)}
          onChange={(size) => onChange({ size })}
        />
        {value.size !== "custom" && resources ? (
          <SizeText resources={resources} />
        ) : null}
      </div>
      {value.size === "custom" ? (
        <div className="flex flex-wrap items-center gap-4">
          <Figure
            label={t("form.custom.cpus")}
            unit="CPU"
            value={value.cpus}
            min={customLimits.minCpus}
            max={customLimits.maxCpus}
            step={0.25}
            disabled={disabled}
            onChange={(cpus) => onChange({ cpus })}
          />
          <Figure
            label={t("form.custom.memory")}
            unit={t("units.mbShort")}
            value={value.memoryMb}
            min={customLimits.minMemoryBytes / mebibyte}
            max={customLimits.maxMemoryBytes / mebibyte}
            step={128}
            disabled={disabled}
            onChange={(memoryMb) => onChange({ memoryMb })}
          />
          <Figure
            label={t("form.custom.disk")}
            unit={t("units.gbShort")}
            value={value.diskGb}
            min={customLimits.minDiskBytes / gibibyte}
            max={customLimits.maxDiskBytes / gibibyte}
            step={1}
            disabled={disabled}
            onChange={(diskGb) => onChange({ diskGb })}
          />
          {resources ? null : (
            <span role="alert" className="text-xs text-danger">
              {t("form.custom.invalid")}
            </span>
          )}
        </div>
      ) : null}
    </div>
  );
}
