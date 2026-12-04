import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { authClient } from "../auth/client.ts";
import { Button } from "../ui/button.tsx";
import { Card, CardTitle } from "../ui/card.tsx";
import { errorText } from "./errors.ts";
import { PasswordSettings, useSecurityState } from "./password-security.tsx";
import { describeSession } from "./session-label.ts";
import { TwoFactorSettings } from "./two-factor-settings.tsx";

type AuthFailure = { message?: string | undefined; status: number };

function authFailure(error: AuthFailure, fallback: string): Error {
  return new Error(error.message ?? fallback);
}

async function loadPasskeys() {
  const result = await authClient.passkey.listUserPasskeys();
  if (result.error) {
    throw authFailure(result.error, "Les passkeys n’ont pas pu être chargées.");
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
    throw authFailure(list.error, "Les sessions n’ont pas pu être chargées.");
  }
  return { sessions: list.data, currentToken: current.data?.session.token };
}

function Passkeys() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["passkeys"], queryFn: loadPasskeys });
  const [message, setMessage] = useState<string>();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["passkeys"] });

  const add = useMutation({
    mutationFn: async () => {
      const result = await authClient.passkey.addPasskey({
        name: `Passkey ${new Date().toLocaleDateString("fr")}`,
      });
      if (result.error) {
        throw authFailure(
          result.error,
          "La création de la passkey a échoué. Réessayez.",
        );
      }
    },
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const result = await authClient.passkey.deletePasskey({ id });
      if (result.error) {
        throw authFailure(
          result.error,
          "La passkey n’a pas pu être supprimée.",
        );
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
      <h3 className="text-sm font-semibold">Passkeys</h3>
      {query.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(query.error)}
        </p>
      ) : null}
      <ul className="flex flex-col gap-1">
        {(query.data ?? []).map((passkey) => (
          <li key={passkey.id} className="flex items-center gap-2 text-sm">
            <span className="flex-1">{passkey.name ?? "Passkey"}</span>
            <Button
              variant="ghost"
              disabled={remove.isPending}
              onClick={() => void removePasskey(passkey)}
            >
              Supprimer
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
        {add.isPending ? "Création…" : "Ajouter une passkey"}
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
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["sessions"], queryFn: loadSessions });
  const [message, setMessage] = useState<string>();
  const revoke = useMutation({
    mutationFn: async (token: string) => {
      const result = await authClient.revokeSession({ token });
      if (result.error) {
        throw authFailure(
          result.error,
          "La session n’a pas pu être fermée. Réessayez.",
        );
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
      <h3 className="text-sm font-semibold">Sessions ouvertes</h3>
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
                  {new Date(session.createdAt).toLocaleDateString("fr")}
                </span>
                {current ? (
                  <span className="ml-2 text-xs font-semibold text-ok">
                    cette session
                  </span>
                ) : null}
              </span>
              {current ? null : (
                <Button
                  variant="ghost"
                  disabled={revoke.isPending}
                  onClick={() => void closeSession(session.token)}
                >
                  Fermer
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
  const navigate = useNavigate();
  const [error, setError] = useState<string>();

  async function signOut() {
    const result = await authClient.signOut();
    if (result.error) {
      setError(authFailure(result.error, "La déconnexion a échoué.").message);
      return;
    }
    await navigate({ to: "/connexion" });
  }

  return (
    <Card className="flex flex-col gap-4">
      <CardTitle>Sécurité</CardTitle>
      <Passkeys />
      <SignInSecrets />
      <Sessions />
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button variant="secondary" onClick={() => void signOut()}>
        Se déconnecter
      </Button>
    </Card>
  );
}
