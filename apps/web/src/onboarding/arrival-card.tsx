import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "../ui/button.tsx";
import { arrivalPending, dismissArrival } from "./arrival.ts";

/** Shown in the first conversation, until the user closes it. */
export function ArrivalCard() {
  const [open, setOpen] = useState(() => arrivalPending(localStorage));
  if (!open) return null;
  return (
    <aside
      aria-label="Prochaines étapes"
      className="flex flex-none flex-wrap items-center gap-3 border-b border-accent bg-accent-soft px-4 py-2 text-sm"
    >
      <p className="min-w-0 flex-1">
        <strong>Prochaines étapes :</strong>{" "}
        <Link to="/moi" className="font-semibold text-accent underline">
          ajoute une passkey sur ton téléphone
        </Link>{" "}
        pour ne jamais perdre l’accès.
      </p>
      <Button
        variant="ghost"
        onClick={() => {
          dismissArrival(localStorage);
          setOpen(false);
        }}
      >
        Fermer
      </Button>
    </aside>
  );
}
