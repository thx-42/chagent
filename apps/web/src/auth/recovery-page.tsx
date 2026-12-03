import { type FormEvent, useState } from "react";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { addThisDevicePasskey, startRecovery } from "./actions.ts";
import { AuthLayout } from "./auth-layout.tsx";
import { InvalidLink } from "./invalid-link.tsx";

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Une erreur est survenue. Vérifiez votre connexion, puis réessayez.";
}

export function RecoveryPage({ token }: { token: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  if (token === null) return <InvalidLink purpose="recovery" />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (token === null) return;
    setBusy(true);
    setError(undefined);
    try {
      const { context } = await startRecovery(token);
      await addThisDevicePasskey(context, "Passkey de récupération");
      window.location.assign("/");
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Récupérer ton compte">
      <div className="flex items-center gap-3">
        <CatAvatar seed="chagent-recovery" kind="human" size={48} />
        <p className="text-sm text-muted">
          Ce lien de récupération est à usage unique et valable 30 minutes.
        </p>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-sm">
          Enregistrez une nouvelle passkey sur cet appareil pour retrouver
          l’accès à votre compte.
        </p>
        {error === undefined ? null : (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy
            ? "Création de la passkey…"
            : "Enregistrer une nouvelle passkey"}
        </Button>
      </form>
    </AuthLayout>
  );
}
