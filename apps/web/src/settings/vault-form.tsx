import type { AgentSecretView, SaveAgentSecret } from "@chagent/shared";
import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { Button } from "../ui/button.tsx";

function Field(props: {
  label: string;
  value: string;
  hint?: string;
  type?: string;
  disabled?: boolean;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  const hintId = useId();
  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {props.label}
        <input
          className={fieldClass}
          type={props.type ?? "text"}
          value={props.value}
          disabled={props.disabled}
          placeholder={props.placeholder}
          autoComplete="off"
          aria-describedby={props.hint ? hintId : undefined}
          onChange={(event) => props.onChange(event.target.value)}
        />
      </label>
      {props.hint ? (
        <small id={hintId} className="text-muted">
          {props.hint}
        </small>
      ) : null}
    </div>
  );
}

/** Adds a login, or changes one (`editing`): its value may stay as it is. */
export function VaultForm({
  editing,
  saving,
  onSave,
  onCancel,
}: {
  editing?: AgentSecretView | undefined;
  saving: boolean;
  onSave: (name: string, data: SaveAgentSecret) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("settings");
  const [name, setName] = useState(editing?.name ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [sites, setSites] = useState(editing?.sites.join(", ") ?? "");
  const [value, setValue] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    onSave(name.trim(), {
      description: description.trim(),
      sites: sites
        .split(",")
        .map((site) => site.trim())
        .filter(Boolean),
      ...(value !== "" && { value }),
    });
  }
  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <Field
        label={t("vault.name")}
        value={name}
        hint={t("vault.nameHint")}
        placeholder="tdac-password"
        disabled={editing !== undefined}
        onChange={setName}
      />
      <Field
        label={t("vault.description")}
        value={description}
        placeholder={t("vault.descriptionExample")}
        onChange={setDescription}
      />
      <Field
        label={t("vault.sites")}
        value={sites}
        hint={t("vault.sitesHint")}
        placeholder="tdac.immigration.go.th"
        onChange={setSites}
      />
      <Field
        label={t("vault.value")}
        type="password"
        value={value}
        hint={editing ? t("vault.valueKeep") : t("vault.valueHint")}
        onChange={setValue}
      />
      <div className="flex gap-2">
        <Button
          type="submit"
          disabled={saving || name.trim() === "" || (!editing && value === "")}
        >
          {t("vault.save")}
        </Button>
        {editing ? (
          <Button type="button" variant="secondary" onClick={onCancel}>
            {t("vault.cancel")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
