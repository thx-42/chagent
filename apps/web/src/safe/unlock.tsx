import type { SafeState } from "@chagent/shared";
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { authClient } from "../auth/client.ts";
import { PasswordInput } from "../auth/password-fields.tsx";
import { errorText } from "../settings/errors.ts";
import { Enroll, type Enrollment } from "../settings/two-factor-settings.tsx";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { useUnlock } from "./queries.ts";

function Steps({ step }: { step: 1 | 2 }) {
  return (
    <div className="flex gap-2" aria-hidden="true">
      <span className="h-1.5 flex-1 bg-accent" />
      <span
        className={
          step === 2 ? "h-1.5 flex-1 bg-accent" : "h-1.5 flex-1 bg-line"
        }
      />
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid flex-1 place-items-center overflow-auto p-8">
      <div className="flex w-full max-w-[420px] flex-col gap-4 rounded-sm border border-line bg-surface p-6">
        {children}
      </div>
    </div>
  );
}

function Failure({ error }: { error: string | undefined }) {
  if (error === undefined) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {error}
    </p>
  );
}

/** Step 1: a passkey sign-in now (or, step 2, the password with the code). */
function SignInAgain({
  hasPassword,
  onPassed,
}: {
  hasPassword: boolean;
  /** The password, or undefined after a passkey sign-in. */
  onPassed: (password: string | undefined) => void;
}) {
  const { t } = useTranslation("safe");
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  async function passkey() {
    setError(undefined);
    const result = await authClient.signIn.passkey();
    if (result?.error) {
      setError(result.error.message ?? t("unlock.passkeyFailed"));
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["safe-state"] });
    onPassed(undefined);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onPassed(password);
  }
  return (
    <Panel>
      <Steps step={1} />
      <h1 className="text-lg font-bold">{t("unlock.title")}</h1>
      <p className="text-sm text-muted">{t("unlock.step1")}</p>
      <Button onClick={() => void passkey()}>{t("unlock.passkey")}</Button>
      <Failure error={error} />
      {hasPassword ? (
        <details>
          <summary className="cursor-pointer text-sm text-muted">
            {t("unlock.usePassword")}
          </summary>
          <form onSubmit={submit} className="mt-2 flex flex-col gap-2">
            <PasswordInput
              id="safe-password"
              label={t("unlock.password")}
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={password === ""}
            >
              {t("unlock.next")}
            </Button>
          </form>
        </details>
      ) : null}
    </Panel>
  );
}

/** Step 2: the code of the authenticator app, or a backup code. */
function Code({
  password,
  onBack,
}: {
  password: string | undefined;
  onBack: () => void;
}) {
  const { t } = useTranslation("safe");
  const unlock = useUnlock();
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    unlock.mutate({
      code,
      backup,
      ...(password === undefined ? {} : { password }),
    });
  }
  return (
    <Panel>
      <Steps step={2} />
      <h1 className="text-lg font-bold">
        {t(backup ? "unlock.backupTitle" : "unlock.codeTitle")}
      </h1>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label
          htmlFor="safe-code"
          className="flex flex-col gap-1 text-sm font-semibold"
        >
          {t(backup ? "unlock.backupHint" : "unlock.codeHint")}
          <Input
            id="safe-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            inputMode={backup ? "text" : "numeric"}
            autoComplete="one-time-code"
            autoFocus
            className="text-center font-mono text-2xl tracking-[0.3em]"
          />
        </label>
        <Failure error={unlock.error ? errorText(unlock.error) : undefined} />
        <Button type="submit" disabled={unlock.isPending || code.trim() === ""}>
          {t("unlock.open")}
        </Button>
      </form>
      <div className="flex justify-between text-sm">
        <button
          type="button"
          className="text-muted underline"
          onClick={() => setBackup(!backup)}
        >
          {t(backup ? "unlock.useCode" : "unlock.useBackup")}
        </button>
        <button type="button" className="text-muted underline" onClick={onBack}>
          {t("unlock.back")}
        </button>
      </div>
    </Panel>
  );
}

/** A passkey account turns two-factor on, once, before the first opening. */
function TurnOnTwoFactor({ password }: { password: string | undefined }) {
  const { t } = useTranslation("safe");
  const queryClient = useQueryClient();
  const [enrollment, setEnrollment] = useState<Enrollment>();
  const [error, setError] = useState<string>();
  async function start() {
    setError(undefined);
    const result = await authClient.twoFactor.enable(
      password === undefined ? {} : { password },
    );
    if (result.error || !("totpURI" in result.data)) {
      setError(result.error?.message ?? t("enroll.failed"));
      return;
    }
    setEnrollment(result.data);
  }
  const done = () =>
    void queryClient.invalidateQueries({ queryKey: ["safe-state"] });
  return (
    <Panel>
      <h1 className="text-lg font-bold">{t("enroll.title")}</h1>
      <p className="text-sm text-muted">{t("enroll.why")}</p>
      {enrollment ? (
        <Enroll enrollment={enrollment} onDone={done} />
      ) : (
        <Button onClick={() => void start()}>{t("enroll.start")}</Button>
      )}
      <Failure error={error} />
    </Panel>
  );
}

/**
 * What the locked vault asks for, step by step (D-097): signing in again,
 * every time; turning 2FA on once; then the code.
 */
export function Unlock({ state }: { state: SafeState }) {
  const [passed, setPassed] = useState<{ password: string | undefined }>();
  if (passed === undefined) {
    return (
      <SignInAgain
        hasPassword={state.hasPassword}
        onPassed={(password) => setPassed({ password })}
      />
    );
  }
  if (!state.twoFactor) return <TurnOnTwoFactor password={passed.password} />;
  return (
    <Code password={passed.password} onBack={() => setPassed(undefined)} />
  );
}
