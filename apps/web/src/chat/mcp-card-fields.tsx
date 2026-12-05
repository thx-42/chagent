import type { McpCardField } from "@chagent/shared";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "../ui/input.tsx";

type Values = Record<string, string>;

/** The values a human types to connect the server; they never reach a model. */
export function McpCardFields({
  fields,
  values,
  onChange,
}: {
  fields: McpCardField[];
  values: Values;
  onChange: (values: Values) => void;
}) {
  const { t } = useTranslation("mcp");
  const id = useId();
  if (fields.length === 0) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {fields.map((field) => (
        <label
          key={field.key}
          htmlFor={`${id}-${field.key}`}
          className="flex flex-col gap-1 text-sm font-semibold"
        >
          {field.label}
          <Input
            id={`${id}-${field.key}`}
            type={field.secret ? "password" : "text"}
            autoComplete="off"
            value={values[field.key] ?? ""}
            onChange={(event) =>
              onChange({ ...values, [field.key]: event.target.value })
            }
          />
        </label>
      ))}
      <p className="text-xs text-muted sm:col-span-2">{t("card.secretNote")}</p>
    </div>
  );
}
