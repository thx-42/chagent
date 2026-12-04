import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";

export type SignInMethod = "passkey" | "password";

/** Passkeys need HTTPS (or localhost) and a browser that has them. */
export function passkeysAvailable(): boolean {
  return window.isSecureContext && "PublicKeyCredential" in window;
}

const methods: {
  value: SignInMethod;
  titleKey: "signInMethod.passkeyTitle" | "signInMethod.passwordTitle";
  textKey: "signInMethod.passkeyText" | "signInMethod.passwordText";
}[] = [
  {
    value: "passkey",
    titleKey: "signInMethod.passkeyTitle",
    textKey: "signInMethod.passkeyText",
  },
  {
    value: "password",
    titleKey: "signInMethod.passwordTitle",
    textKey: "signInMethod.passwordText",
  },
];

export function SignInMethodChoice({
  value,
  onChange,
}: {
  value: SignInMethod;
  onChange: (value: SignInMethod) => void;
}) {
  const { t } = useTranslation("auth");
  const passkeys = passkeysAvailable();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold">
        {t("signInMethod.legend")}
      </legend>
      {methods.map((option) => {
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
              <span className="font-semibold">{t(option.titleKey)}</span>
              <span className="text-xs text-muted">
                {disabled ? t("signInMethod.unavailable") : t(option.textKey)}
              </span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
