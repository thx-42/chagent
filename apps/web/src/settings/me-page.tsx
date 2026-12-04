import { useSearch } from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";
import { cn } from "../lib/cn.ts";
import { AppearanceSection } from "./appearance-section.tsx";
import { CatSection } from "./cat-section.tsx";
import { NextStepsCard } from "./next-steps-card.tsx";
import { ProfileSection } from "./profile-section.tsx";
import { ProvidersSection } from "./providers-section.tsx";
import { SecuritySection } from "./security-section.tsx";
import type { SettingsSection } from "./settings-sections.ts";

function Section({
  id,
  current,
  wide = false,
  children,
}: {
  id: SettingsSection;
  current: SettingsSection | undefined;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      className={cn(
        "scroll-mt-4 rounded-sm",
        wide && "lg:col-span-2",
        current === id && "ring-2 ring-accent",
      )}
    >
      {children}
    </div>
  );
}

/** The settings, laid out as in the mockup: my account, then the workspace. */
export function MePage() {
  const { section } = useSearch({ from: "/app/moi" });
  useEffect(() => {
    if (section)
      document.getElementById(section)?.scrollIntoView({ block: "start" });
  }, [section]);
  return (
    <div className="mx-auto grid w-full max-w-6xl items-start gap-4 p-4 lg:grid-cols-2">
      <h1 className="text-2xl font-semibold lg:col-span-2">Paramètres</h1>
      <div className="lg:col-span-2">
        <NextStepsCard />
      </div>
      <h2 className="text-lg font-semibold lg:col-span-2">Mon compte</h2>
      <Section id="profil" current={section}>
        <ProfileSection />
      </Section>
      <Section id="chat" current={section}>
        <CatSection />
      </Section>
      <Section id="securite" current={section}>
        <SecuritySection />
      </Section>
      <Section id="apparence" current={section}>
        <AppearanceSection />
      </Section>
      <h2 className="text-lg font-semibold lg:col-span-2">Workspace</h2>
      <Section id="fournisseurs" current={section} wide>
        <ProvidersSection />
      </Section>
    </div>
  );
}
