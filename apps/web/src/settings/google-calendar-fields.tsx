import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";

/** A labelled text input, shared by the sensor forms. */
export function Field(props: {
  label: string;
  value: string;
  type?: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field">
      <span className="label">{props.label}</span>
      <input
        className="input"
        type={props.type ?? "text"}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </label>
  );
}

export type GoogleValues = Record<
  "user" | "calendar" | "clientId" | "clientSecret",
  string
>;

/** The human's own OAuth client: Google sends them back to this server. */
export function GoogleCalendarFields({
  service = "calendar",
  values,
  saving,
  onChange,
}: {
  service?: "calendar" | "gmail";
  values: GoogleValues;
  saving: boolean;
  onChange: (key: keyof GoogleValues, value: string) => void;
}) {
  const { t } = useTranslation("settings");
  const redirectUri = `${window.location.origin}/api/google-calendar/callback`;
  const incomplete =
    !values.user.trim() || !values.clientId.trim() || !values.clientSecret;
  return (
    <>
      <Field
        label={t("sensors.gmail")}
        value={values.user}
        onChange={(value) => onChange("user", value)}
      />
      {service === "calendar" ? (
        <Field
          label={t("sensors.calendar")}
          value={values.calendar}
          onChange={(value) => onChange("calendar", value)}
        />
      ) : null}
      <Field
        label={t("sensors.clientId")}
        value={values.clientId}
        onChange={(value) => onChange("clientId", value)}
      />
      <Field
        label={t("sensors.clientSecret")}
        type="password"
        value={values.clientSecret}
        onChange={(value) => onChange("clientSecret", value)}
      />
      <small className="t3 text-xs">
        {t(`sensors.googleHelp.create.${service}`)}
        <br />
        {t("sensors.googleHelp.redirect")}{" "}
        <code className="mono select-all break-all">{redirectUri}</code>
        <br />
        {t("sensors.googleHelp.finish")}
      </small>
      <div>
        <Button type="submit" variant="accent" disabled={saving || incomplete}>
          {t("sensors.connectGoogle")}
        </Button>
      </div>
    </>
  );
}
