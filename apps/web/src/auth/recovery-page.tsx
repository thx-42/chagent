import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "../i18n/i18n.ts";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { startRecovery } from "./actions.ts";
import { AuthLayout } from "./auth-layout.tsx";
import {
  CredentialFields,
  credentialError,
  finishRegistration,
  useCredential,
} from "./credential.tsx";
import { InvalidLink } from "./invalid-link.tsx";

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return i18n.t("auth:errors.generic");
}

function RecoveryForm({ token }: { token: string }) {
  const { t } = useTranslation("auth");
  const [credential, setCredential] = useCredential();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = credentialError(credential);
    if (invalid !== undefined) return setError(invalid);
    setBusy(true);
    setError(undefined);
    try {
      const { context } = await startRecovery(token);
      await finishRegistration(context, credential, t("recovery.passkeyName"));
      window.location.assign("/");
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <CredentialFields
        idPrefix="recovery"
        credential={credential}
        onChange={setCredential}
      />
      {credential.method === "password" ? (
        <p className="t3 text-xs">{t("recovery.passwordHint")}</p>
      ) : null}
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button
        type="submit"
        variant="accent"
        size="lg"
        className="w-full"
        disabled={busy}
      >
        {busy
          ? t("recovery.busy")
          : credential.method === "passkey"
            ? t("recovery.savePasskey")
            : t("recovery.savePassword")}
      </Button>
    </form>
  );
}

export function RecoveryPage({ token }: { token: string | null }) {
  const { t } = useTranslation("auth");
  if (token === null) return <InvalidLink purpose="recovery" />;
  return (
    <AuthLayout title={t("recovery.title")}>
      <p className="t3 text-sm">{t("recovery.intro")}</p>
      <RecoveryForm token={token} />
    </AuthLayout>
  );
}
