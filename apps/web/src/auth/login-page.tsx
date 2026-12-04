import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "../i18n/i18n.ts";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { setupStatus, signInWithPasskey } from "./actions.ts";
import { AuthLayout } from "./auth-layout.tsx";
import { PasswordSignIn, SecondFactorStep } from "./password-sign-in.tsx";

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return i18n.t("auth:errors.generic");
}

export function LoginPage() {
  const { t } = useTranslation("auth");
  const [installed, setInstalled] = useState<boolean>();
  const [checkFailed, setCheckFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [needsCode, setNeedsCode] = useState(false);

  useEffect(() => {
    let active = true;
    setupStatus()
      .then((status) => {
        if (active) setInstalled(status.installed);
      })
      .catch(() => {
        if (active) setCheckFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function signIn() {
    setBusy(true);
    setError(undefined);
    try {
      await signInWithPasskey();
      window.location.assign("/");
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  if (needsCode) {
    return (
      <AuthLayout title={t("secondFactor.title")}>
        <p className="text-sm text-muted">{t("secondFactor.intro")}</p>
        <SecondFactorStep onBack={() => setNeedsCode(false)} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t("login.title")}>
      <p className="text-sm text-muted">{t("login.intro")}</p>
      {installed === false ? (
        <aside
          role="alert"
          className="flex flex-col gap-2 rounded-sm border border-warn p-3 text-sm text-warn"
        >
          <p>{t("login.noAccount")}</p>
          <p className="text-muted">{t("login.installLinkHint")}</p>
          <code className="overflow-x-auto rounded-sm border border-line bg-sunken p-2 font-mono text-xs">
            docker compose logs chagent
          </code>
        </aside>
      ) : null}
      {installed === undefined && !checkFailed ? (
        <p role="status" className="text-sm text-muted">
          {t("login.checking")}
        </p>
      ) : null}
      {installed === undefined && checkFailed ? (
        <p role="alert" className="text-sm text-danger">
          {t("login.checkFailed")}
        </p>
      ) : null}
      {installed === false ? null : (
        <Button onClick={signIn} disabled={busy}>
          {busy ? t("login.signingIn") : t("login.passkeyButton")}
        </Button>
      )}
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {installed === false ? null : (
        <>
          <p className="text-center text-xs text-muted">{t("login.or")}</p>
          <PasswordSignIn onCode={() => setNeedsCode(true)} />
        </>
      )}
      <p className="text-xs text-muted">{t("login.lostAccess")}</p>
    </AuthLayout>
  );
}
