import type { ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Card, CardTitle } from "../ui/card.tsx";

const linkClass =
  "font-semibold text-accent underline-offset-4 hover:underline";

function StepLink({ href, children }: { href: string; children?: ReactNode }) {
  return (
    <a href={href} className={linkClass}>
      {children}
    </a>
  );
}

export function NextStepsCard() {
  const { t } = useTranslation("settings");
  return (
    <Card className="flex flex-col gap-3 border-accent bg-accent-soft">
      <CardTitle>{t("nextSteps.title")}</CardTitle>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm">
        <li>
          <Trans
            ns="settings"
            i18nKey="nextSteps.photo"
            components={{ link: <StepLink href="#profile" /> }}
          />
        </li>
        <li>
          <Trans
            ns="settings"
            i18nKey="nextSteps.passkey"
            components={{ link: <StepLink href="#security" /> }}
          />
        </li>
        <li>
          <Trans
            ns="settings"
            i18nKey="nextSteps.install"
            components={{ bold: <strong /> }}
          />
        </li>
      </ul>
    </Card>
  );
}
