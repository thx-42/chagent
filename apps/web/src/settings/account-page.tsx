import type { Profile } from "@chagent/shared";
import { type ReactNode, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { useMe } from "../onboarding/queries.ts";
import { UnsavedBar } from "../ui/unsaved-bar.tsx";
import { AppearanceSection } from "./appearance-section.tsx";
import { MessagesSection } from "./messages-section.tsx";
import { NextStepsCard } from "./next-steps-card.tsx";
import { NotificationsSection } from "./notifications-section.tsx";
import { useProfileDraft } from "./profile-form.tsx";
import { ProfileSection } from "./profile-section.tsx";
import { SecuritySection } from "./security-section.tsx";
import { type SettingsSection, settingsPage } from "./settings-sections.ts";

function Section(props: {
  id: SettingsSection;
  current: SettingsSection;
  children: ReactNode;
}) {
  return (
    <div
      id={props.id}
      className={cn(
        "scroll-mt-4 rounded-sm",
        props.current === props.id && "ring-2 ring-accent",
      )}
    >
      {props.children}
    </div>
  );
}

function Account({
  profile,
  section,
}: {
  profile: Profile;
  section: SettingsSection;
}) {
  const draft = useProfileDraft(profile);
  const { t } = useTranslation("settings");
  return (
    <div className="flex flex-1 flex-col">
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <NextStepsCard />
        </div>
        <h2 className="text-xl font-semibold lg:col-span-2">
          {t("account.title")}
        </h2>
        <Section id="profile" current={section}>
          <ProfileSection draft={draft} />
        </Section>
        <Section id="security" current={section}>
          <SecuritySection />
        </Section>
        <Section id="appearance" current={section}>
          <AppearanceSection />
        </Section>
        <Section id="notifications" current={section}>
          <NotificationsSection />
        </Section>
        <Section id="messages" current={section}>
          <MessagesSection />
        </Section>
      </div>
      <UnsavedBar
        dirty={draft.dirty}
        saving={draft.saving}
        error={draft.error}
        onReset={draft.reset}
        onSave={() => void draft.save()}
        stays={(next) =>
          next.pathname === "/settings" &&
          settingsPage(next.search) === "account"
        }
      />
    </div>
  );
}

/** "My account", as in the mockup: cards two by two, saved from the bar. */
export function AccountPage({ section }: { section: SettingsSection }) {
  const { t } = useTranslation(["settings", "common"]);
  const profile = useMe().data?.user;
  useEffect(() => {
    document.getElementById(section)?.scrollIntoView({ block: "start" });
  }, [section]);
  if (profile === undefined)
    return <p className="text-sm text-muted">{t("common:loading")}</p>;
  return <Account key={profile.id} profile={profile} section={section} />;
}
