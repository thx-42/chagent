import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { cn } from "../lib/cn.ts";
import { Card } from "../ui/card.tsx";

/** Centered single-column layout for the first-run screens, outside the app shell. */
export function OnboardingLayout({
  step,
  title,
  wide = false,
  children,
}: {
  /** Absent once past the first run. */
  step: number | undefined;
  title: string;
  /** A content that lays itself out, edge to edge, in a wider card. */
  wide?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation("onboarding");
  return (
    <main className="flex min-h-dvh justify-center bg-bg p-4 text-ink">
      <div
        className={cn(
          "flex w-full flex-col gap-4 py-4",
          wide ? "max-w-3xl justify-center" : "max-w-md",
        )}
      >
        <header className="flex items-center gap-3">
          <CatAvatar seed="chagent" kind="human" size={40} />
          <span className="font-mono text-lg font-semibold">chagent</span>
          <span className="ml-auto text-xs text-muted" aria-live="polite">
            {step === undefined ? null : t("layout.step", { step })}
          </span>
        </header>
        <Card
          className={cn(
            "flex flex-col gap-5",
            wide && "gap-0 overflow-hidden p-0",
          )}
        >
          <h1
            className={cn(
              "text-xl font-semibold",
              wide && "border-b border-line px-6 py-4",
            )}
          >
            {title}
          </h1>
          {children}
        </Card>
      </div>
    </main>
  );
}
