import { type ReactNode, useEffect } from "react";
import { cn } from "../lib/cn.ts";
import { AppearanceSection } from "./appearance-section.tsx";
import { CatSection } from "./cat-section.tsx";
import { NextStepsCard } from "./next-steps-card.tsx";
import { ProfileSection } from "./profile-section.tsx";
import { SecuritySection } from "./security-section.tsx";
import type { SettingsSection } from "./settings-sections.ts";

function Section(props: {
  id: SettingsSection;
  current: SettingsSection;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={props.id}
      className={cn(
        "scroll-mt-4 rounded-sm",
        props.wide && "lg:col-span-2",
        props.current === props.id && "ring-2 ring-accent",
      )}
    >
      {props.children}
    </div>
  );
}

/** « Mon compte », as in the mockup: compact cards, two by two. */
export function AccountPage({ section }: { section: SettingsSection }) {
  useEffect(() => {
    document.getElementById(section)?.scrollIntoView({ block: "start" });
  }, [section]);
  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <div className="lg:col-span-2">
        <NextStepsCard />
      </div>
      <h2 className="text-xl font-semibold lg:col-span-2">Mon compte</h2>
      <Section id="profil" current={section}>
        <ProfileSection />
      </Section>
      <Section id="securite" current={section}>
        <SecuritySection />
      </Section>
      <Section id="apparence" current={section}>
        <AppearanceSection />
      </Section>
      <Section id="chat" current={section}>
        <CatSection />
      </Section>
    </div>
  );
}
