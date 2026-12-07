import { useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { Button } from "../ui/button.tsx";
import { Section } from "./new-project-dialog.tsx";

/** The variables of a project, as name → `{{vault:name}}` references. */
export function VariablesSection({
  variables,
  readOnly,
  onChange,
}: {
  variables: Record<string, string>;
  readOnly: boolean;
  onChange: (variables: Record<string, string>) => void;
}) {
  const { t } = useTranslation("projects");
  const [name, setName] = useState("");
  const [reference, setReference] = useState("");
  const ready = name.trim() !== "" && reference.trim() !== "";
  const add = () => {
    onChange({ ...variables, [name.trim()]: reference.trim() });
    setName("");
    setReference("");
  };
  return (
    <Section title={t("settings.variables")}>
      <span className="chip self-start text-warn">{t("settings.visible")}</span>
      <ul className="flex flex-col gap-1.5">
        {Object.entries(variables).map(([key, value]) => (
          <li key={key} className="mono flex items-center gap-2 text-xs">
            <span>{key}</span>
            <span className="t3" aria-hidden="true">
              →
            </span>
            <span className="t2 flex-1 truncate">{value}</span>
            {readOnly ? null : (
              <Button
                variant="ghost"
                size="sm"
                aria-label={t("settings.remove", { name: key })}
                onClick={() => {
                  const { [key]: _removed, ...rest } = variables;
                  onChange(rest);
                }}
              >
                ×
              </Button>
            )}
          </li>
        ))}
      </ul>
      {readOnly ? null : (
        <div className="flex items-center gap-2">
          <input
            aria-label={t("settings.variableName")}
            placeholder="API_KEY"
            value={name}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
            className={`${fieldClass} mono w-40`}
          />
          <input
            aria-label={t("settings.variableReference")}
            placeholder="{{vault:api-key}}"
            value={reference}
            autoComplete="off"
            onChange={(event) => setReference(event.target.value)}
            className={`${fieldClass} mono flex-1`}
          />
          <Button size="sm" disabled={!ready} onClick={add}>
            {t("settings.add")}
          </Button>
        </div>
      )}
    </Section>
  );
}
