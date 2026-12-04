import { AppearanceSection } from "./appearance-section.tsx";
import { CatSection } from "./cat-section.tsx";
import { NextStepsCard } from "./next-steps-card.tsx";
import { ProfileSection } from "./profile-section.tsx";
import { ProvidersSection } from "./providers-section.tsx";
import { SecuritySection } from "./security-section.tsx";

export function MePage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
      <h1 className="text-2xl font-semibold">Moi</h1>
      <NextStepsCard />
      <div id="profil">
        <ProfileSection />
      </div>
      <CatSection />
      <div id="securite">
        <SecuritySection />
      </div>
      <ProvidersSection />
      <AppearanceSection />
    </div>
  );
}
