import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "../i18n/i18n.ts";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { signInWithPasskey } from "./actions.ts";
import {
  type SecondFactor,
  type SecondFactorMethod,
  signInWithPassword,
  verifySecondFactor,
} from "./password-actions.ts";
import { PasswordInput } from "./password-fields.tsx";
import { safeRedirect } from "./safe-redirect.ts";

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return i18n.t("auth:errors.generic");
}

function Alert({ text }: { text: string | undefined }) {
  if (text === undefined) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {text}
    </p>
  );
}

/** Runs a form action, showing its error; navigates when it succeeds. */
function useAction(redirect: string | undefined) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function run(action: () => Promise<boolean>) {
    setBusy(true);
    setError(undefined);
    try {
      if (await action()) window.location.assign(safeRedirect(redirect));
      else setBusy(false);
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function PasswordSignIn({
  onSecondFactor,
  redirect,
}: {
  onSecondFactor: (methods: SecondFactorMethod[]) => void;
  redirect: string | undefined;
}) {
  const { t } = useTranslation("auth");
  const [handle, setHandle] = useState("");
  const [password, setPassword] = useState("");
  const { busy, error, run } = useAction(redirect);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      const methods = await signInWithPassword(handle.trim(), password);
      if (methods !== undefined) onSecondFactor(methods);
      return methods === undefined;
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor="login-handle" className="field label">
        {t("fields.handle")}
        <Input
          id="login-handle"
          value={handle}
          onChange={(event) => setHandle(event.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
        />
      </label>
      <PasswordInput
        id="login-password"
        label={t("fields.password")}
        value={password}
        onChange={setPassword}
        autoComplete="current-password"
      />
      <Alert text={error} />
      <Button
        type="submit"
        variant="accent"
        size="lg"
        className="w-full"
        disabled={busy || handle.trim() === "" || password === ""}
      >
        {busy ? t("login.signingIn") : t("login.passwordButton")}
      </Button>
    </form>
  );
}

function CodeForm({
  onBack,
  redirect,
}: {
  onBack: () => void;
  redirect: string | undefined;
}) {
  const { t } = useTranslation("auth");
  const [kind, setKind] = useState<SecondFactor>("totp");
  const [code, setCode] = useState("");
  const [trust, setTrust] = useState(false);
  const { busy, error, run } = useAction(redirect);

  const field =
    kind === "totp"
      ? t("secondFactor.totpField")
      : t("secondFactor.backupField");
  const switchTo =
    kind === "totp"
      ? t("secondFactor.totpSwitchTo")
      : t("secondFactor.backupSwitchTo");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      await verifySecondFactor(kind, code, trust);
      return true;
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label htmlFor="login-code" className="field label">
        {field}
        <Input
          id="login-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          autoComplete="one-time-code"
          inputMode={kind === "totp" ? "numeric" : "text"}
          autoFocus
          className="mono h-[52px] text-center text-xl tracking-widest"
        />
      </label>
      <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink-2">
        <input
          type="checkbox"
          className="size-4 accent-[var(--accent-strong)]"
          checked={trust}
          onChange={(event) => setTrust(event.target.checked)}
        />
        {t("secondFactor.trustDevice")}
      </label>
      <Alert text={error} />
      <Button
        type="submit"
        variant="accent"
        size="lg"
        className="w-full"
        disabled={busy || code.trim() === ""}
      >
        {busy ? t("secondFactor.verifying") : t("secondFactor.submit")}
      </Button>
      <div className="flex justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          {t("secondFactor.back")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setCode("");
            setKind(kind === "totp" ? "backup" : "totp");
          }}
        >
          {switchTo}
        </Button>
      </div>
    </form>
  );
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

/** The second step: the passkey, the code of the authenticator app, or both. */
export function SecondFactorStep({
  methods,
  onBack,
  redirect,
}: {
  methods: SecondFactorMethod[];
  onBack: () => void;
  redirect: string | undefined;
}) {
  const { t } = useTranslation("auth");
  const { busy, error, run } = useAction(redirect);
  const passkey = methods.includes("passkey");
  const code = methods.includes("totp");
  return (
    <div className="flex flex-col gap-4">
      {passkey ? (
        <>
          <p className="t3 text-sm">{t("secondFactor.passkeyHint")}</p>
          <Button
            size="lg"
            variant="accent"
            className="w-full"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await signInWithPasskey();
                return true;
              })
            }
          >
            <PasskeyIcon />
            {busy ? t("secondFactor.verifying") : t("secondFactor.passkey")}
          </Button>
          <Alert text={error} />
        </>
      ) : null}
      {passkey && code ? (
        <div className="t3 flex items-center gap-3 text-xs">
          <hr className="divider flex-1" />
          <span>{t("login.or")}</span>
          <hr className="divider flex-1" />
        </div>
      ) : null}
      {code ? <CodeForm onBack={onBack} redirect={redirect} /> : null}
      {code ? null : (
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          {t("secondFactor.back")}
        </Button>
      )}
    </div>
  );
}
