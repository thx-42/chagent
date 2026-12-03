import { useNavigate } from "@tanstack/react-router";
import { Button } from "../ui/button.tsx";
import { OnboardingLayout } from "./onboarding-layout.tsx";

/** Honest placeholder until the first-agent screen lands in the next task. */
export function AgentWaitPage() {
  const navigate = useNavigate();
  return (
    <OnboardingLayout step={3} title="Premier agent">
      <p className="text-sm">
        Ton workspace et tes fournisseurs sont prêts. La création du premier
        agent arrive dans la prochaine étape de construction.
      </p>
      <p className="text-sm text-muted">
        En attendant, tu peux revenir à l’accueil : rien ne sera perdu.
      </p>
      <Button
        type="button"
        variant="secondary"
        onClick={() => navigate({ to: "/" })}
      >
        Retour à l’accueil
      </Button>
    </OnboardingLayout>
  );
}
