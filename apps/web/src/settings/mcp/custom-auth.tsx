import { useTranslation } from "react-i18next";
import { Input } from "../../ui/input.tsx";
import type { CustomFormState } from "./custom-form.ts";

const labelClass = "flex flex-col gap-1 text-sm font-semibold";
const selectClass =
  "min-h-[var(--touch)] w-full rounded-md border border-line bg-sunken px-3 text-md text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

type Change = (change: Partial<CustomFormState>) => void;

function OAuthFields({
  form,
  change,
}: {
  form: CustomFormState;
  change: Change;
}) {
  const { t } = useTranslation("mcp");
  const callback = `${window.location.origin}/api/mcp/oauth/callback`;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label htmlFor="mcp-custom-client-id" className={labelClass}>
        {t("custom.auth.clientId")}
        <Input
          id="mcp-custom-client-id"
          value={form.clientId}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => change({ clientId: event.target.value })}
          className="font-normal"
        />
      </label>
      <label htmlFor="mcp-custom-client-secret" className={labelClass}>
        {t("custom.auth.clientSecret")}
        <Input
          id="mcp-custom-client-secret"
          type="password"
          value={form.clientSecret}
          autoComplete="off"
          onChange={(event) => change({ clientSecret: event.target.value })}
          className="font-normal"
        />
      </label>
      <p className="text-sm text-muted sm:col-span-2">
        {t("custom.auth.oauthHelp")}
      </p>
      <p className="font-mono text-xs break-all text-muted sm:col-span-2">
        {t("custom.auth.callback")} {callback}
      </p>
    </div>
  );
}

function HeaderFields({
  form,
  change,
}: {
  form: CustomFormState;
  change: Change;
}) {
  const { t } = useTranslation("mcp");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label htmlFor="mcp-custom-header-name" className={labelClass}>
        {t("custom.auth.headerName")}
        <Input
          id="mcp-custom-header-name"
          value={form.headerName}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => change({ headerName: event.target.value })}
          className="font-normal"
        />
      </label>
      <label htmlFor="mcp-custom-header-value" className={labelClass}>
        {t("custom.auth.headerValue")}
        <Input
          id="mcp-custom-header-value"
          // A typed value is a secret; a vault reference may be read.
          type={form.headerValue.startsWith("{") ? "text" : "password"}
          value={form.headerValue}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => change({ headerValue: event.target.value })}
          placeholder={t("custom.auth.headerPlaceholder")}
          className="font-normal"
        />
      </label>
      <p className="text-sm text-muted sm:col-span-2">
        {t("custom.auth.headerHelp")}
      </p>
    </div>
  );
}

/** The authentication choice, and the fields each choice opens. */
export function AuthFields({
  form,
  change,
}: {
  form: CustomFormState;
  change: Change;
}) {
  const { t } = useTranslation("mcp");
  if (form.kind !== "remote") return null;
  return (
    <>
      <label htmlFor="mcp-custom-auth" className={labelClass}>
        {t("custom.auth.title")}
        <select
          id="mcp-custom-auth"
          value={form.auth}
          onChange={(event) =>
            change({
              auth:
                event.target.value === "oauth"
                  ? "oauth"
                  : event.target.value === "header"
                    ? "header"
                    : "none",
            })
          }
          className={selectClass}
        >
          <option value="none">{t("custom.auth.none")}</option>
          <option value="oauth">{t("custom.auth.oauth")}</option>
          <option value="header">{t("custom.auth.header")}</option>
        </select>
      </label>
      {form.auth === "oauth" ? (
        <OAuthFields form={form} change={change} />
      ) : null}
      {form.auth === "header" ? (
        <HeaderFields form={form} change={change} />
      ) : null}
    </>
  );
}
