import { useState } from "react";
import {
  applyThemeChoice,
  readThemeChoice,
  type ThemeChoice,
} from "../theme/theme.ts";
import { Button } from "../ui/button.tsx";
import { Card, CardTitle } from "../ui/card.tsx";

const choices: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "Système" },
  { value: "light", label: "Clair" },
  { value: "dark", label: "Sombre" },
];

export function AppearanceSection() {
  const [choice, setChoice] = useState<ThemeChoice>(() =>
    readThemeChoice(localStorage),
  );

  function choose(next: ThemeChoice) {
    setChoice(next);
    applyThemeChoice(next, document.documentElement, localStorage);
  }

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>Apparence</CardTitle>
      <div className="flex flex-wrap gap-2">
        {choices.map((option) => (
          <Button
            key={option.value}
            variant={choice === option.value ? "primary" : "secondary"}
            aria-pressed={choice === option.value}
            onClick={() => choose(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted">
        « Système » suit le réglage clair ou sombre de l’appareil.
      </p>
    </Card>
  );
}
