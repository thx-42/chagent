import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { authClient } from "../auth/client.ts";
import { i18n } from "../i18n/i18n.ts";
import { Button } from "../ui/button.tsx";
import { errorText } from "./errors.ts";
import { Passkeys } from "./passkeys-section.tsx";
import { PasswordSettings, useSecurityState } from "./password-security.tsx";
import { RowIcon, Section } from "./section.tsx";
import { authFailure, formatDate } from "./security-shared.ts";
import { describeSession } from "./session-label.ts";
import { TwoFactorSettings } from "./two-factor-settings.tsx";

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
    <Section title={t("security.sessions.title")}>
      {query.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(query.error)}
        </p>
      ) : null}
      {(query.data?.sessions ?? []).length === 0 ? null : (
        <ul className="card flex flex-col p-1.5">
          {(query.data?.sessions ?? []).map((session) => {
            const current = session.token === query.data?.currentToken;
            return (
              <li key={session.id} className="row">
                <RowIcon>
                  <rect x="5" y="5" width="14" height="10" rx="1.5" />
                  <path d="M3 19h18" />
                </RowIcon>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">
                    {describeSession(session.userAgent)}
                  </div>
                  <div className="t3 text-xs">
                    {formatDate(session.createdAt)}
                  </div>
                </div>
                {current ? (
                  <span className="chip accent">
                    <i className="dot size-1.5" />
                    {t("security.sessions.current")}
                  </span>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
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
      )}
      {message === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
    </Section>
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
    <div className="flex flex-col gap-7">
      <h2 className="h1 px-1">{t("security.title")}</h2>
      <Passkeys />
      <SignInSecrets />
      <Sessions />
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div>
        <Button variant="danger" onClick={() => void signOut()}>
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9" />
          </svg>
          {t("security.signOut")}
        </Button>
      </div>
    </div>
  );
}
