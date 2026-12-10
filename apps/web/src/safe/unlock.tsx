import type { SafeState } from "@felis/shared";
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { authMessage } from "../auth/auth-messages.ts";
import { authClient } from "../auth/client.ts";
import { PasswordInput } from "../auth/password-fields.tsx";
import { ApiError } from "../lib/api.ts";
import { errorText } from "../settings/errors.ts";
import { Enroll, type Enrollment } from "../settings/two-factor-settings.tsx";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { useUnlock } from "./queries.ts";
import { CodeCells, LockIcon, Panel, Steps } from "./unlock-parts.tsx";

function Failure({ error }: { error: string | undefined }) {
  if (error === undefined) return null;
  return (
    <p role="alert" className="text-center text-sm text-danger">
      {error}
    </p>
  );
}

/** A wrong password speaks for itself; anything else keeps the generic path. */
function failureText(
  error: unknown,
  invalidPassword: string,
): string | undefined {
  if (error === null || error === undefined) return undefined;
  if (error instanceof ApiError && error.code === "INVALID_PASSWORD") {
    return invalidPassword;
  }
  return errorText(error);
}

/** Step 1: the password, asked again each time. */
function Password({ onPassed }: { onPassed: (password: string) => void }) {
  const { t } = useTranslation("safe");
  const [password, setPassword] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onPassed(password);
  }
  return (
    <Panel>
      <LockIcon />
      <h1 className="h1">{t("unlock.title")}</h1>
      <Steps step={1} />
      <form onSubmit={submit} className="flex w-full flex-col gap-3 text-left">
        <PasswordInput
          id="safe-password"
          label={t("unlock.password")}
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />
        <Button
          type="submit"
          variant="accent"
          size="lg"
          disabled={password === ""}
        >
          {t("unlock.next")}
        </Button>
      </form>
    </Panel>
  );
}

/** Step 2: the code of the authenticator app, or a backup code. */
function Code({ password, onBack }: { password: string; onBack: () => void }) {
  const { t } = useTranslation("safe");
  const unlock = useUnlock();
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    unlock.mutate({ code, backup, password });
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
        <Failure
          error={failureText(unlock.error, t("unlock.invalidPassword"))}
        />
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

/** The authenticator app is set up once, before the first opening. */
function TurnOnTwoFactor({ password }: { password: string }) {
  const { t } = useTranslation("safe");
  const queryClient = useQueryClient();
  const [enrollment, setEnrollment] = useState<Enrollment>();
  const [error, setError] = useState<string>();
  async function start() {
    setError(undefined);
    const result = await authClient.twoFactor.enable({ password });
    if (result.error || !("totpURI" in result.data)) {
      setError(
        result.error
          ? authMessage(result.error, t("enroll.failed"))
          : t("enroll.failed"),
      );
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
 * What the locked vault asks for, step by step (D-097): the password, every
 * time; the authenticator app set up once; then its code.
 */
export function Unlock({ state }: { state: SafeState }) {
  const [password, setPassword] = useState<string>();
  if (password === undefined) return <Password onPassed={setPassword} />;
  if (!state.twoFactor) return <TurnOnTwoFactor password={password} />;
  return <Code password={password} onBack={() => setPassword(undefined)} />;
}
