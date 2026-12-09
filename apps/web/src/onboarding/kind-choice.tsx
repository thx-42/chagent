import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";

const kinds = [
  {
    key: "workspace",
    personal: false,
    icon: (
      <>
        <circle cx="9" cy="8" r="3.2" />
        <path d="M3 19c0-3 2.5-5 6-5s6 2 6 5M16 5.5a3 3 0 0 1 0 5.5M18 14.5c2 .6 3 2.3 3 4.5" />
      </>
    ),
  },
  {
    key: "personal",
    personal: true,
    icon: (
      <>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" />
      </>
    ),
  },
] as const satisfies readonly {
  key: string;
  personal: boolean;
  icon: ReactNode;
}[];

/** Whose the new agent is: this workspace's, or its creator's everywhere. */
export function KindChoice({
  personal,
  onChange,
}: {
  personal: boolean;
  onChange: (personal: boolean) => void;
}) {
  const { t } = useTranslation("onboarding");
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="label mb-1.5 p-0">{t("agent.kind.label")}</legend>
      <div className="flex gap-2.5">
        {kinds.map((kind) => {
          const selected = personal === kind.personal;
          return (
            <label
              key={kind.key}
              className={cn(
                "relative flex flex-1 cursor-pointer flex-col gap-1.5 rounded-md border border-line-2 bg-raised p-3 hover:bg-hover",
                selected && "bg-hover",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
              )}
            >
              <input
                type="radio"
                name="agent-kind"
                checked={selected}
                onChange={() => onChange(kind.personal)}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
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
                  {kind.icon}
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
                {t(`agent.kind.${kind.key}.title`)}
              </span>
              <span className="t3 text-xs">
                {t(`agent.kind.${kind.key}.text`)}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
