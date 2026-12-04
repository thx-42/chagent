import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { renderSVG } from "uqr";
import { authClient } from "../auth/client.ts";
import { PasswordInput } from "../auth/password-fields.tsx";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { errorText } from "./errors.ts";
import { authError, securityStateKey } from "./password-security.tsx";

type Enrollment = { totpURI: string; backupCodes: string[] };

function qrDataUrl(uri: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(uri))}`;
}

function Enroll({
  enrollment,
  onDone,
}: {
  enrollment: Enrollment;
  onDone: () => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const secret = new URL(enrollment.totpURI).searchParams.get("secret");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    const result = await authClient.twoFactor.verifyTotp({
      code: code.replace(/\s/g, ""),
    });
    setBusy(false);
    if (result.error) {
      setError(authError(result.error, "Code refusé. Réessayez.").message);
      return;
    }
    onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 text-sm">
      <p>
        1. Scannez ce code avec votre application d’authentification (Aegis,
        2FAS, Google Authenticator, 1Password…).
      </p>
      <img
        src={qrDataUrl(enrollment.totpURI)}
        alt="QR code de la double authentification"
        className="size-44 self-center rounded-sm bg-white p-2"
      />
      <p className="text-xs text-muted">
        Sans appareil photo, saisissez la clé :{" "}
        <code className="break-all font-mono">{secret}</code>
      </p>
      <p>
        2. Gardez ces codes de secours en lieu sûr : chacun ouvre une connexion
        une fois si vous perdez votre téléphone.
      </p>
      <ul className="grid grid-cols-2 gap-1 rounded-sm border border-line bg-sunken p-2 font-mono text-xs">
        {enrollment.backupCodes.map((backup) => (
          <li key={backup}>{backup}</li>
        ))}
      </ul>
      <label
        htmlFor="totp-confirm"
        className="flex flex-col gap-1 font-semibold"
      >
        3. Code affiché par l’application
        <Input
          id="totp-confirm"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          inputMode="numeric"
          autoComplete="one-time-code"
          className="font-mono font-normal tracking-widest"
        />
      </label>
      {error === undefined ? null : (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy || code.trim() === ""}>
        {busy ? "Vérification…" : "Activer"}
      </Button>
    </form>
  );
}

/** Asks for the password, then turns two-factor on (enroll) or off. */
function PasswordGate({
  action,
  label,
  onPassed,
}: {
  action: "enable" | "disable";
  label: string;
  onPassed: (result: Enrollment | undefined) => void;
}) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      if (action === "enable") {
        const result = await authClient.twoFactor.enable({ password });
        if (result.error) throw authError(result.error, "Activation refusée.");
        onPassed("totpURI" in result.data ? result.data : undefined);
      } else {
        const result = await authClient.twoFactor.disable({ password });
        if (result.error)
          throw authError(result.error, "Désactivation refusée.");
        onPassed(undefined);
      }
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <PasswordInput
        id={`totp-${action}-password`}
        label="Mot de passe"
        value={password}
        onChange={setPassword}
        autoComplete="current-password"
      />
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button
        type="submit"
        variant="secondary"
        disabled={busy || password === ""}
      >
        {label}
      </Button>
    </form>
  );
}

export function TwoFactorSettings({
  hasPassword,
  enabled,
}: {
  hasPassword: boolean;
  enabled: boolean;
}) {
  const queryClient = useQueryClient();
  const [enrollment, setEnrollment] = useState<Enrollment>();
  const refresh = () => {
    setEnrollment(undefined);
    void queryClient.invalidateQueries({ queryKey: securityStateKey });
  };

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">
        Double authentification (TOTP){" "}
        {enabled ? <span className="text-xs text-ok">activée</span> : null}
      </h3>
      <p className="text-xs text-muted">
        {hasPassword
          ? "Après le mot de passe, un code à six chiffres de votre téléphone. Les passkeys n’en ont pas besoin."
          : "Elle protège la connexion par mot de passe : ajoutez d’abord un mot de passe."}
      </p>
      {hasPassword && enabled ? (
        <PasswordGate
          action="disable"
          label="Désactiver la double authentification"
          onPassed={refresh}
        />
      ) : null}
      {hasPassword && !enabled && enrollment === undefined ? (
        <PasswordGate
          action="enable"
          label="Configurer la double authentification"
          onPassed={setEnrollment}
        />
      ) : null}
      {enrollment === undefined ? null : (
        <Enroll enrollment={enrollment} onDone={refresh} />
      )}
    </div>
  );
}
