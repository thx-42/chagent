import { AppearanceSection } from "./appearance-section.tsx";
import { CatSection } from "./cat-section.tsx";
import { NextStepsCard } from "./next-steps-card.tsx";
import { ProfileSection } from "./profile-section.tsx";
import { ProvidersSection } from "./providers-section.tsx";
import { SecuritySection } from "./security-section.tsx";

export function MePage() {
  return (
    <div className="mx-auto grid w-full max-w-6xl items-start gap-4 p-4 lg:grid-cols-2">
      <h1 className="text-2xl font-semibold lg:col-span-2">Moi</h1>
      <div className="lg:col-span-2">
        <NextStepsCard />
      </div>
      <div id="profil">
        <ProfileSection />
      </div>
      <div className="flex flex-col gap-4">
        <CatSection />
        <AppearanceSection />
      </div>
      <div id="securite">
        <SecuritySection />
      </div>
      <div className="lg:col-span-2">
        <ProvidersSection />
      </div>
    </div>
  );
}
