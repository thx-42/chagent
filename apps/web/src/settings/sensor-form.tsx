import type { SaveSensor } from "@chagent/shared";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { Button } from "../ui/button.tsx";

type Kind = SaveSensor["config"]["kind"];
const kinds = ["imap", "caldav", "webhook"] as const satisfies readonly Kind[];
const kindOf = (value: string): Kind =>
  kinds.find((kind) => kind === value) ?? "imap";

function Field(props: {
  label: string;
  value: string;
  type?: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold">
      {props.label}
      <input
        className={fieldClass}
        type={props.type ?? "text"}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </label>
  );
}

type Values = Record<
  "name" | "host" | "user" | "password" | "url" | "calendar",
  string
>;

function toSave(kind: Kind, v: Values): SaveSensor {
  const name = v.name.trim();
  if (kind === "webhook") return { name, config: { kind } };
  if (kind === "imap") {
    return {
      name,
      config: {
        kind,
        host: v.host,
        port: 993,
        secure: true,
        user: v.user,
        password: v.password,
        mailbox: "INBOX",
        everyMinutes: 5,
      },
    };
  }
  return {
    name,
    config: {
      kind,
      url: v.url,
      user: v.user,
      password: v.password,
      everyMinutes: 15,
      ...(v.calendar.trim() ? { calendar: v.calendar.trim() } : {}),
    },
  };
}

/** A new sensor: a mailbox, a calendar or a webhook, with only what each needs. */
export function SensorForm({
  saving,
  onSave,
}: {
  saving: boolean;
  onSave: (data: SaveSensor) => void;
}) {
  const { t } = useTranslation("settings");
  const [kind, setKind] = useState<Kind>("imap");
  const [values, setValues] = useState<Values>({
    name: "",
    host: "",
    user: "",
    password: "",
    url: "",
    calendar: "",
  });
  const set = (key: keyof Values) => (value: string) =>
    setValues({ ...values, [key]: value });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave(toSave(kind, values));
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("sensors.kind")}
        <select
          className={fieldClass}
          value={kind}
          onChange={(event) => setKind(kindOf(event.target.value))}
        >
          {kinds.map((entry) => (
            <option key={entry} value={entry}>
              {t(`sensors.kinds.${entry}`)}
            </option>
          ))}
        </select>
      </label>
      <Field
        label={t("sensors.name")}
        value={values.name}
        onChange={set("name")}
      />
      {kind === "imap" ? (
        <Field
          label={t("sensors.host")}
          value={values.host}
          placeholder="imap.gmail.com"
          onChange={set("host")}
        />
      ) : null}
      {kind === "caldav" ? (
        <>
          <Field
            label={t("sensors.url")}
            value={values.url}
            placeholder="https://"
            onChange={set("url")}
          />
          <Field
            label={t("sensors.calendar")}
            value={values.calendar}
            onChange={set("calendar")}
          />
        </>
      ) : null}
      {kind === "webhook" ? null : (
        <>
          <Field
            label={t("sensors.user")}
            value={values.user}
            onChange={set("user")}
          />
          <Field
            label={t("sensors.password")}
            type="password"
            value={values.password}
            onChange={set("password")}
          />
          <small className="text-xs text-muted">
            {t(`sensors.passwordHint.${kind}`)}
          </small>
        </>
      )}
      <Button type="submit" disabled={saving || !values.name.trim()}>
        {t("sensors.add")}
      </Button>
    </form>
  );
}
