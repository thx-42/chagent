import { z } from "@chagent/shared";
import { type AnyRoute, createRoute, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "../i18n/i18n.ts";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { setupStatus, signInWithPasskey } from "./actions.ts";
import { AuthLayout } from "./auth-layout.tsx";
import { PasswordSignIn, SecondFactorStep } from "./password-sign-in.tsx";
import { safeRedirect } from "./safe-redirect.ts";

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return i18n.t("auth:errors.generic");
}

function PasskeyIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l9-9M16 7l3 3M14 9l2 2" />
    </svg>
  );
}

export function LoginPage({ redirect }: { redirect: string | undefined }) {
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
      window.location.assign(safeRedirect(redirect));
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  if (needsCode) {
    return (
      <AuthLayout title={t("secondFactor.title")}>
        <SecondFactorStep
          onBack={() => setNeedsCode(false)}
          redirect={redirect}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t("login.title")}>
      {installed === false ? (
        <aside role="alert" className="flex flex-col gap-2 text-sm">
          <p className="text-warn">{t("login.noAccount")}</p>
          <p className="t3">{t("login.installLinkHint")}</p>
          <code className="mono overflow-x-auto rounded-sm border border-line bg-raised p-2 text-xs">
            docker compose logs chagent
          </code>
        </aside>
      ) : null}
      {installed === undefined && !checkFailed ? (
        <p role="status" className="t3 text-sm">
          {t("login.checking")}
        </p>
      ) : null}
      {installed === undefined && checkFailed ? (
        <p role="alert" className="text-sm text-danger">
          {t("login.checkFailed")}
        </p>
      ) : null}
      {installed === false ? null : (
        <Button size="lg" className="w-full" onClick={signIn} disabled={busy}>
          <PasskeyIcon />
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
          <div className="t3 flex items-center gap-3 text-xs">
            <hr className="divider flex-1" />
            <span>{t("login.or")}</span>
            <hr className="divider flex-1" />
          </div>
          <PasswordSignIn
            onCode={() => setNeedsCode(true)}
            redirect={redirect}
          />
        </>
      )}
    </AuthLayout>
  );
}

const loginSearchSchema = z.object({
  redirect: z.string().optional(),
});

function LoginRoute() {
  const { redirect: target } = loginSearchSchema.parse(
    useSearch({ strict: false }),
  );
  return <LoginPage redirect={target} />;
}

/** The sign-in page, remembering where to go back to afterwards. */
export function loginRoute<Parent extends AnyRoute>(parent: Parent) {
  return createRoute({
    getParentRoute: () => parent,
    path: "/login",
    validateSearch: (search) => loginSearchSchema.parse(search),
    component: LoginRoute,
  });
}
