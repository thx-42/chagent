import { useEffect, useState } from "react";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { setupStatus, signInWithPasskey } from "./actions.ts";
import { AuthLayout } from "./auth-layout.tsx";
import { PasswordSignIn, SecondFactorStep } from "./password-sign-in.tsx";

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Une erreur est survenue. Vérifiez votre connexion, puis réessayez.";
}

export function LoginPage() {
  const [installed, setInstalled] = useState<boolean>();
  const [checkFailed, setCheckFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [needsCode, setNeedsCode] = useState(false);

  useEffect(() => {
    let active = true;
    setupStatus()
      .then((status) => {
        if (active) setInstalled(status.installed);
      })
      .catch(() => {
        if (active) setCheckFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function signIn() {
    setBusy(true);
    setError(undefined);
    try {
      await signInWithPasskey();
      window.location.assign("/");
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  if (needsCode) {
    return (
      <AuthLayout title="Double authentification">
        <p className="text-sm text-muted">
          Saisissez le code à six chiffres de votre application
          d’authentification.
        </p>
        <SecondFactorStep onBack={() => setNeedsCode(false)} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Connexion">
      <p className="text-sm text-muted">
        Cette instance est privée. La passkey est le plus sûr et le plus rapide.
      </p>
      {installed === false ? (
        <aside
          role="alert"
          className="flex flex-col gap-2 rounded-sm border border-warn p-3 text-sm text-warn"
        >
          <p>Aucun compte n’existe encore sur cette instance.</p>
          <p className="text-muted">
            Le lien d’installation à usage unique se trouve dans le journal du
            conteneur :
          </p>
          <code className="overflow-x-auto rounded-sm border border-line bg-sunken p-2 font-mono text-xs">
            docker compose logs chagent
          </code>
        </aside>
      ) : null}
      {installed === undefined && !checkFailed ? (
        <p role="status" className="text-sm text-muted">
          Vérification de l’instance…
        </p>
      ) : null}
      {installed === undefined && checkFailed ? (
        <p role="alert" className="text-sm text-danger">
          Impossible de vérifier l’état de l’instance. Vérifiez que le serveur
          fonctionne, puis rechargez la page.
        </p>
      ) : null}
      {installed === false ? null : (
        <Button onClick={signIn} disabled={busy}>
          {busy ? "Connexion…" : "Se connecter avec une passkey"}
        </Button>
      )}
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {installed === false ? null : (
        <>
          <p className="text-center text-xs text-muted">ou</p>
          <PasswordSignIn onCode={() => setNeedsCode(true)} />
        </>
      )}
      <p className="text-xs text-muted">
        Accès perdu ? L’administrateur de l’instance peut générer un lien de
        récupération.
      </p>
    </AuthLayout>
  );
}
