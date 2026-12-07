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
import {
  CodeCells,
  LockIcon,
  Panel,
  PasskeyIcon,
  Steps,
} from "./unlock-parts.tsx";

function Failure({ error }: { error: string | undefined }) {
  if (error === undefined) return null;
  return (
    <p role="alert" className="text-center text-sm text-danger">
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
      <LockIcon />
      <h1 className="h1">{t("unlock.title")}</h1>
      <Steps step={1} />
      <Button
        variant="accent"
        size="lg"
        className="gap-2"
        onClick={() => void passkey()}
      >
        <PasskeyIcon />
        {t("unlock.passkey")}
      </Button>
      <Failure error={error} />
      {hasPassword ? (
        <details className="w-full text-center">
          <summary className="btn btn-ghost btn-sm t3 mx-auto w-fit cursor-pointer list-none">
            {t("unlock.usePassword")}
          </summary>
          <form
            onSubmit={submit}
            className="mt-3 flex flex-col gap-2 text-left"
          >
            <PasswordInput
              id="safe-password"
              label={t("unlock.password")}
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
            />
            <Button type="submit" variant="primary" disabled={password === ""}>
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
    <Panel onBack={onBack}>
      <LockIcon />
      <h1 className="h1">
        {t(backup ? "unlock.backupTitle" : "unlock.codeTitle")}
      </h1>
      <form onSubmit={submit} className="flex flex-col items-center gap-5">
        <label htmlFor="safe-code" className={backup ? "label" : "sr-only"}>
          {t(backup ? "unlock.backupHint" : "unlock.codeHint")}
        </label>
        <div className="group relative">
          {backup ? null : <CodeCells code={code} />}
          <Input
            id="safe-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            inputMode={backup ? "text" : "numeric"}
            autoComplete="one-time-code"
            autoFocus
            className={
              backup
                ? "w-[320px] text-center font-mono text-lg"
                : "absolute inset-0 h-full w-full opacity-0"
            }
          />
        </div>
        <Failure error={unlock.error ? errorText(unlock.error) : undefined} />
        <Button
          type="submit"
          variant="accent"
          disabled={unlock.isPending || code.trim() === ""}
        >
          {t("unlock.open")}
        </Button>
      </form>
      <Steps step={2} />
      <Button variant="ghost" size="sm" onClick={() => setBackup(!backup)}>
        {t(backup ? "unlock.useCode" : "unlock.useBackup")}
      </Button>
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
      <LockIcon />
      <h1 className="h1 text-center">{t("enroll.title")}</h1>
      <p className="t3 text-center text-sm">{t("enroll.why")}</p>
      {enrollment ? (
        <Enroll enrollment={enrollment} onDone={done} />
      ) : (
        <Button variant="accent" onClick={() => void start()}>
          {t("enroll.start")}
        </Button>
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
