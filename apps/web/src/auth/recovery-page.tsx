import { type FormEvent, useState } from "react";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { startRecovery } from "./actions.ts";
import { AuthLayout } from "./auth-layout.tsx";
import {
  CredentialFields,
  credentialError,
  finishRegistration,
  useCredential,
} from "./credential.tsx";
import { InvalidLink } from "./invalid-link.tsx";

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Une erreur est survenue. Vérifiez votre connexion, puis réessayez.";
}

function RecoveryForm({ token }: { token: string }) {
  const [credential, setCredential] = useCredential();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = credentialError(credential);
    if (invalid !== undefined) return setError(invalid);
    setBusy(true);
    setError(undefined);
    try {
      const { context } = await startRecovery(token);
      await finishRegistration(context, credential, "Passkey de récupération");
      window.location.assign("/");
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <CredentialFields
        idPrefix="recovery"
        credential={credential}
        onChange={setCredential}
      />
      {credential.method === "password" ? (
        <p className="text-xs text-muted">
          Le nouveau mot de passe remplace l’ancien. La double authentification
          est désactivée et toutes les sessions sont fermées : réactivez-la
          ensuite dans les paramètres.
        </p>
      ) : null}
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy
          ? "Récupération…"
          : credential.method === "passkey"
            ? "Enregistrer une nouvelle passkey"
            : "Enregistrer le nouveau mot de passe"}
      </Button>
    </form>
  );
}

export function RecoveryPage({ token }: { token: string | null }) {
  if (token === null) return <InvalidLink purpose="recovery" />;
  return (
    <AuthLayout title="Récupérer ton compte">
      <div className="flex items-center gap-3">
        <CatAvatar seed="chagent-recovery" kind="human" size={48} />
        <p className="text-sm text-muted">
          Ce lien de récupération est à usage unique et valable 30 minutes.
        </p>
      </div>
      <RecoveryForm token={token} />
    </AuthLayout>
  );
}
