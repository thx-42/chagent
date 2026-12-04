import { cn } from "../lib/cn.ts";

export type SignInMethod = "passkey" | "password";

/** Passkeys need HTTPS (or localhost) and a browser that has them. */
export function passkeysAvailable(): boolean {
  return window.isSecureContext && "PublicKeyCredential" in window;
}

const options: { value: SignInMethod; title: string; text: string }[] = [
  {
    value: "passkey",
    title: "Passkey (recommandée)",
    text: "Face ID, empreinte ou clé de sécurité : rien à retenir, rien à se faire voler.",
  },
  {
    value: "password",
    title: "Mot de passe",
    text: "Pour un appareil sans passkey. Ajoutez ensuite un code à usage unique (TOTP) dans les paramètres.",
  },
];

export function SignInMethodChoice({
  value,
  onChange,
}: {
  value: SignInMethod;
  onChange: (value: SignInMethod) => void;
}) {
  const passkeys = passkeysAvailable();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold">
        Comment te connecter ?
      </legend>
      {options.map((option) => {
        const disabled = option.value === "passkey" && !passkeys;
        return (
          <label
            key={option.value}
            className={cn(
              "flex cursor-pointer gap-3 rounded-md border p-3 text-sm",
              value === option.value ? "border-accent" : "border-line",
              disabled && "cursor-not-allowed opacity-50",
            )}
          >
            <input
              type="radio"
              name="sign-in-method"
              value={option.value}
              checked={value === option.value}
              disabled={disabled}
              onChange={() => onChange(option.value)}
              className="mt-1 accent-[var(--accent)]"
            />
            <span className="flex flex-col gap-1">
              <span className="font-semibold">{option.title}</span>
              <span className="text-xs text-muted">
                {disabled
                  ? "Indisponible ici : les passkeys demandent HTTPS ou localhost."
                  : option.text}
              </span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
