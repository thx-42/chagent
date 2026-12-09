import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";

export type SignInMethod = "passkey" | "password";

/** Passkeys need HTTPS (or localhost) and a browser that has them. */
export function passkeysAvailable(): boolean {
  return window.isSecureContext && "PublicKeyCredential" in window;
}

const icons: Record<SignInMethod, ReactNode> = {
  passkey: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l9-9M16 7l3 3M14 9l2 2" />
    </>
  ),
  password: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
};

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
    <fieldset className="field m-0 min-w-0 border-0 p-0">
      <legend className="label mb-1.5 p-0">{t("signInMethod.legend")}</legend>
      <div className="flex gap-2.5">
        {methods.map((option) => {
          const disabled = option.value === "passkey" && !passkeys;
          const selected = value === option.value;
          return (
            <label
              key={option.value}
              className={cn(
                "relative flex flex-1 cursor-pointer flex-col gap-1.5 rounded-md border border-line-2 bg-raised p-3 text-left hover:bg-hover",
                selected && "bg-hover",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
                disabled && "cursor-not-allowed opacity-50",
              )}
            >
              <input
                type="radio"
                name="sign-in-method"
                value={option.value}
                checked={selected}
                disabled={disabled}
                onChange={() => onChange(option.value)}
                className="absolute inset-0 size-full cursor-[inherit] opacity-0"
              />
              <span className="flex items-center justify-between">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className={selected ? "text-accent" : "text-ink-2"}
                >
                  {icons[option.value]}
                </svg>
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-4 flex-none rounded-full border-[1.5px] border-ink-3",
                    selected && "border-[5px] border-accent bg-bg",
                  )}
                />
              </span>
              <span className="text-sm font-semibold">
                {t(option.titleKey)}
              </span>
              {disabled ? (
                <span className="chip self-start text-warn">
                  {t("signInMethod.unavailable")}
                </span>
              ) : (
                <>
                  <span className="t3 text-xs">{t(option.textKey)}</span>
                  {option.value === "passkey" ? (
                    <span className="chip accent self-start">
                      {t("signInMethod.recommended")}
                    </span>
                  ) : null}
                </>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
