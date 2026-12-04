import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { authClient } from "../auth/client.ts";
import { currentLocale, i18n } from "../i18n/i18n.ts";
import { Button } from "../ui/button.tsx";
import { Card, CardTitle } from "../ui/card.tsx";
import { errorText } from "./errors.ts";
import { PasswordSettings, useSecurityState } from "./password-security.tsx";
import { describeSession } from "./session-label.ts";
import { TwoFactorSettings } from "./two-factor-settings.tsx";

type AuthFailure = { message?: string | undefined; status: number };

function formatDate(value: Date | string): string {
  return new Intl.DateTimeFormat(currentLocale()).format(new Date(value));
}

function authFailure(error: AuthFailure, fallback: string): Error {
  return new Error(error.message ?? fallback);
}

async function loadPasskeys() {
  const result = await authClient.passkey.listUserPasskeys();
  if (result.error) {
    throw authFailure(
      result.error,
      i18n.t("settings:security.passkeys.loadFailed"),
    );
  }
  return result.data;
}

type Passkey = Awaited<ReturnType<typeof loadPasskeys>>[number];

async function loadSessions() {
  const [list, current] = await Promise.all([
    authClient.listSessions(),
    authClient.getSession(),
  ]);
  if (list.error) {
    throw authFailure(
      list.error,
      i18n.t("settings:security.sessions.loadFailed"),
    );
  }
  return { sessions: list.data, currentToken: current.data?.session.token };
}

function Passkeys() {
  const { t } = useTranslation("settings");
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["passkeys"], queryFn: loadPasskeys });
  const [message, setMessage] = useState<string>();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["passkeys"] });

  const add = useMutation({
    mutationFn: async () => {
      const result = await authClient.passkey.addPasskey({
        name: t("security.passkeys.name", { date: formatDate(new Date()) }),
      });
      if (result.error) {
        throw authFailure(result.error, t("security.passkeys.createFailed"));
      }
    },
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const result = await authClient.passkey.deletePasskey({ id });
      if (result.error) {
        throw authFailure(result.error, t("security.passkeys.deleteFailed"));
      }
    },
    onSuccess: refresh,
  });

  async function removePasskey(passkey: Passkey) {
    setMessage(undefined);
    try {
      await remove.mutateAsync(passkey.id);
    } catch (failure) {
      setMessage(errorText(failure));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{t("security.passkeys.title")}</h3>
      {query.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(query.error)}
        </p>
      ) : null}
      <ul className="flex flex-col gap-1">
        {(query.data ?? []).map((passkey) => (
          <li key={passkey.id} className="flex items-center gap-2 text-sm">
            <span className="flex-1">
              {passkey.name ?? t("security.passkeys.defaultName")}
            </span>
            <Button
              variant="ghost"
              disabled={remove.isPending}
              onClick={() => void removePasskey(passkey)}
            >
              {t("security.passkeys.remove")}
            </Button>
          </li>
        ))}
      </ul>
      <Button
        variant="secondary"
        disabled={add.isPending}
        onClick={() => {
          setMessage(undefined);
          add.mutate();
        }}
      >
        {add.isPending
          ? t("security.passkeys.creating")
          : t("security.passkeys.add")}
      </Button>
      {message === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
    </div>
  );
}

function Sessions() {
  const { t } = useTranslation("settings");
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["sessions"], queryFn: loadSessions });
  const [message, setMessage] = useState<string>();
  const revoke = useMutation({
    mutationFn: async (token: string) => {
      const result = await authClient.revokeSession({ token });
      if (result.error) {
        throw authFailure(result.error, t("security.sessions.revokeFailed"));
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["sessions"] }),
  });

  async function closeSession(token: string) {
    setMessage(undefined);
    try {
      await revoke.mutateAsync(token);
    } catch (failure) {
      setMessage(errorText(failure));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{t("security.sessions.title")}</h3>
      {query.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(query.error)}
        </p>
      ) : null}
      <ul className="flex flex-col gap-1">
        {(query.data?.sessions ?? []).map((session) => {
          const current = session.token === query.data?.currentToken;
          return (
            <li key={session.id} className="flex items-center gap-2 text-sm">
              <span className="flex-1">
                {describeSession(session.userAgent)}
                <span className="ml-2 text-xs text-muted">
                  {formatDate(session.createdAt)}
                </span>
                {current ? (
                  <span className="ml-2 text-xs font-semibold text-ok">
                    {t("security.sessions.current")}
                  </span>
                ) : null}
              </span>
              {current ? null : (
                <Button
                  variant="ghost"
                  disabled={revoke.isPending}
                  onClick={() => void closeSession(session.token)}
                >
                  {t("security.sessions.close")}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {message === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
    </div>
  );
}

function SignInSecrets() {
  const state = useSecurityState();
  if (state.isError) {
    return (
      <p role="alert" className="text-sm text-danger">
        {errorText(state.error)}
      </p>
    );
  }
  if (state.data === undefined) return null;
  return (
    <>
      <PasswordSettings hasPassword={state.data.hasPassword} />
      <TwoFactorSettings
        hasPassword={state.data.hasPassword}
        enabled={state.data.twoFactor}
      />
    </>
  );
}

export function SecuritySection() {
  const { t } = useTranslation("settings");
  const navigate = useNavigate();
  const [error, setError] = useState<string>();

  async function signOut() {
    const result = await authClient.signOut();
    if (result.error) {
      setError(authFailure(result.error, t("security.signOutFailed")).message);
      return;
    }
    await navigate({ to: "/login" });
  }

  return (
    <Card className="flex flex-col gap-4">
      <CardTitle>{t("security.title")}</CardTitle>
      <Passkeys />
      <SignInSecrets />
      <Sessions />
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button variant="secondary" onClick={() => void signOut()}>
        {t("security.signOut")}
      </Button>
    </Card>
  );
}
