import type { AddOfficial, Official } from "@chagent/shared";
import github from "@lobehub/icons-static-svg/icons/github.svg?no-inline";
import google from "@lobehub/icons-static-svg/icons/google-color.svg?no-inline";
import notion from "@lobehub/icons-static-svg/icons/notion.svg?no-inline";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Logo } from "../../models/brand-logo.tsx";
import { Button } from "../../ui/button.tsx";
import { Card } from "../../ui/card.tsx";
import { Input } from "../../ui/input.tsx";
import { errorText } from "../errors.ts";

const brands: Record<string, { url: string; mono: boolean }> = {
  github: { url: github, mono: true },
  google: { url: google, mono: false },
  notion: { url: notion, mono: true },
};

/** One official server, with its add action. */
export function OfficialCard({
  official,
  onAdd,
}: {
  official: Official;
  onAdd: (official: Official) => void;
}) {
  const { t } = useTranslation("mcp");
  const brand = brands[official.id];
  return (
    <Card className="flex min-h-32 flex-col justify-between gap-3">
      <div className="flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <strong className="flex items-center gap-2 text-ink">
            {brand ? <Logo url={brand.url} mono={brand.mono} /> : null}
            {official.title}
          </strong>
          <span className="rounded-sm border border-line px-2 py-0.5 text-xs text-muted">
            {t("catalog.official")}
          </span>
        </div>
        {official.id === "google" ? (
          <small className="text-muted">{t("catalog.googleServices")}</small>
        ) : null}
      </div>
      {official.added ? (
        <span className="text-sm font-semibold text-ok">
          {t("catalog.added")}
        </span>
      ) : (
        <Button variant="secondary" onClick={() => onAdd(official)}>
          {t("catalog.add")}
        </Button>
      )}
    </Card>
  );
}

type Method = "token" | "client";

function TokenCredential({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation("mcp");
  const id = useId();
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-sm">
      {t("catalog.form.token")}
      <Input
        id={id}
        type="password"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function ClientCredentials({
  clientId,
  clientSecret,
  onChange,
}: {
  clientId: string;
  clientSecret: string;
  onChange: (field: "clientId" | "clientSecret", value: string) => void;
}) {
  const { t } = useTranslation("mcp");
  const clientIdField = useId();
  const clientSecretField = useId();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label htmlFor={clientIdField} className="flex flex-col gap-1 text-sm">
        {t("catalog.form.clientId")}
        <Input
          id={clientIdField}
          value={clientId}
          onChange={(event) => onChange("clientId", event.target.value)}
        />
      </label>
      <label
        htmlFor={clientSecretField}
        className="flex flex-col gap-1 text-sm"
      >
        {t("catalog.form.clientSecret")}
        <Input
          id={clientSecretField}
          type="password"
          value={clientSecret}
          onChange={(event) => onChange("clientSecret", event.target.value)}
        />
      </label>
    </div>
  );
}

function MethodPicker({
  officialId,
  method,
  onChange,
}: {
  officialId: string;
  method: Method;
  onChange: (method: Method) => void;
}) {
  const { t } = useTranslation("mcp");
  return (
    <div className="flex flex-wrap gap-4">
      {(["token", "client"] as const).map((value) => (
        <label key={value} className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name={`method-${officialId}`}
            checked={method === value}
            onChange={() => onChange(value)}
          />
          {t(`catalog.form.${value}Method`)}
        </label>
      ))}
    </div>
  );
}

/** Client ID and secret, or a personal token, for one official server. */
export function OfficialForm({
  official,
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  official: Official;
  busy: boolean;
  error: unknown;
  onCancel: () => void;
  onSubmit: (input: AddOfficial) => void;
}) {
  const { t } = useTranslation("mcp");
  // A personal token is the shortest way, when the service takes one.
  const [method, setMethod] = useState<Method>(
    official.needs === "token-or-client" ? "token" : "client",
  );
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [token, setToken] = useState("");
  const byToken = official.needs === "token-or-client" && method === "token";
  const missing = byToken
    ? token.trim() === ""
    : clientId.trim() === "" || clientSecret.trim() === "";
  const submit = () => {
    if (byToken) onSubmit({ token: token.trim() });
    else
      onSubmit({
        clientId: clientId.trim(),
        clientSecret: clientSecret.trim(),
      });
  };
  const setClient = (field: "clientId" | "clientSecret", value: string) =>
    field === "clientId" ? setClientId(value) : setClientSecret(value);
  return (
    <form
      className="flex flex-col gap-3 rounded-md border border-line bg-sunken p-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <strong>{t("catalog.form.title", { name: official.title })}</strong>
      {official.needs === "token-or-client" ? (
        <MethodPicker
          officialId={official.id}
          method={method}
          onChange={setMethod}
        />
      ) : null}
      {byToken ? (
        <TokenCredential value={token} onChange={setToken} />
      ) : (
        <ClientCredentials
          clientId={clientId}
          clientSecret={clientSecret}
          onChange={setClient}
        />
      )}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(error)}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || missing}>
          {t("catalog.form.submit")}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          {t("catalog.cancel")}
        </Button>
      </div>
    </form>
  );
}
