import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { Card } from "../ui/card.tsx";

/** Centered single-column layout for the first-run screens, outside the app shell. */
export function OnboardingLayout({
  step,
  title,
  children,
}: {
  step: number;
  title: string;
  children: ReactNode;
}) {
  const { t } = useTranslation("onboarding");
  return (
    <main className="flex min-h-dvh justify-center bg-bg p-4 text-ink">
      <div className="flex w-full max-w-md flex-col gap-4 py-4">
        <header className="flex items-center gap-3">
          <CatAvatar seed="chagent" kind="human" size={40} />
          <span className="font-mono text-lg font-semibold">chagent</span>
          <span className="ml-auto text-xs text-muted" aria-live="polite">
            {t("layout.step", { step })}
          </span>
        </header>
        <Card className="flex flex-col gap-5">
          <h1 className="text-xl font-semibold">{title}</h1>
          {children}
        </Card>
      </div>
    </main>
  );
}
