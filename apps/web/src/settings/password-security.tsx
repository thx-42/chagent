import { z } from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { type AuthFailure, authMessage } from "../auth/auth-messages.ts";
import { authClient } from "../auth/client.ts";
import {
  checkNewPassword,
  NewPasswordFields,
  PasswordInput,
} from "../auth/password-fields.tsx";
import { i18n } from "../i18n/i18n.ts";
import { ApiError, api } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { errorText } from "./errors.ts";

export const securityStateKey = ["security-state"];

export function authError(failure: AuthFailure, fallback: string): Error {
  return new Error(authMessage(failure, fallback));
}

async function loadSecurityState() {
  const [accounts, current] = await Promise.all([
    authClient.listAccounts(),
    authClient.getSession(),
  ]);
  if (accounts.error) {
    throw authError(
      accounts.error,
      i18n.t("settings:password.accountLoadFailed"),
    );
  }
  return {
    hasPassword: accounts.data.some((item) => item.providerId === "credential"),
    twoFactor: current.data?.user.twoFactorEnabled === true,
  };
}

export function useSecurityState() {
  return useQuery({ queryKey: securityStateKey, queryFn: loadSecurityState });
}

async function savePassword(input: {
  current: string | undefined;
  password: string;
}): Promise<void> {
  if (input.current === undefined) {
    try {
      await api("/api/account/password", z.unknown(), {
        body: { password: input.password },
      });
      return;
    } catch (error) {
      if (error instanceof ApiError) {
        throw authError(error, i18n.t("settings:password.saveFailed"));
      }
      throw error;
    }
  }
  const result = await authClient.changePassword({
    currentPassword: input.current,
    newPassword: input.password,
    revokeOtherSessions: true,
  });
  if (result.error) {
    throw authError(result.error, i18n.t("settings:password.changeFailed"));
  }
}

export function PasswordSettings({ hasPassword }: { hasPassword: boolean }) {
  const { t } = useTranslation("settings");
  const queryClient = useQueryClient();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const save = useMutation({
    mutationFn: savePassword,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: securityStateKey }),
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = checkNewPassword(password, confirmation);
    if (invalid !== undefined) return setMessage({ ok: false, text: invalid });
    setMessage(undefined);
    try {
      await save.mutateAsync({
        current: hasPassword ? current : undefined,
        password,
      });
      setCurrent("");
      setPassword("");
      setConfirmation("");
      const text = hasPassword ? t("password.changed") : t("password.added");
      setMessage({ ok: true, text });
    } catch (failure) {
      setMessage({ ok: false, text: errorText(failure) });
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{t("password.title")}</h3>
      <p className="text-xs text-muted">
        {hasPassword
          ? t("password.hint.existing")
          : t("password.hint.optional")}
      </p>
      {hasPassword ? (
        <PasswordInput
          id="settings-current-password"
          label={t("password.current")}
          value={current}
          onChange={setCurrent}
          autoComplete="current-password"
        />
      ) : null}
      <NewPasswordFields
        idPrefix="settings-new"
        password={password}
        confirmation={confirmation}
        onPassword={setPassword}
        onConfirmation={setConfirmation}
      />
      {message === undefined ? null : (
        <p
          role={message.ok ? "status" : "alert"}
          className={message.ok ? "text-sm text-ok" : "text-sm text-danger"}
        >
          {message.text}
        </p>
      )}
      <Button type="submit" variant="secondary" disabled={save.isPending}>
        {hasPassword ? t("password.change") : t("password.add")}
      </Button>
    </form>
  );
}
