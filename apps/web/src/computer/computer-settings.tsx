import type { ComputerStatus } from "@chagent/shared";
import { useState } from "react";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import {
  useComputer,
  useComputerControl,
  useComputerSettings,
} from "./queries.ts";
import { ScreenPanel } from "./screen-panel.tsx";

const stateText: Record<ComputerStatus["state"], string> = {
  absent: "Pas encore allumé : il démarre à la première action de l’agent",
  stopped: "Éteint · ses fichiers sont conservés",
  running: "Allumé",
  error: "En erreur : réinitialise-le",
};

function failureText(failure: unknown): string {
  return failure instanceof ApiError
    ? failure.message
    : "L’action a échoué. Vérifiez votre connexion puis réessayez.";
}

function AccessChoice({
  status,
  onChange,
}: {
  status: ComputerStatus;
  onChange: (access: ComputerStatus["access"]) => void;
}) {
  const options = [
    ["full", "Accès complet"],
    ["ask", "Demander"],
  ] as const;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <b className="text-sm">Permissions</b>
          <p className="text-xs text-muted">
            Commandes et fichiers sur son ordinateur
          </p>
        </div>
        <fieldset
          className="flex rounded-sm border border-line"
          aria-label="Permissions"
        >
          {options.map(([value, label]) => (
            <Button
              key={value}
              variant={status.access === value ? "primary" : "ghost"}
              className="min-h-9 rounded-none px-3 shadow-none"
              aria-pressed={status.access === value}
              onClick={() => onChange(value)}
            >
              {label}
            </Button>
          ))}
        </fieldset>
      </div>
      <p className="text-xs text-muted">
        {status.access === "full"
          ? "Accès complet : l’agent agit sans demander, y compris avec les comptes ouverts sur cet ordinateur. Il lit toujours sans demander."
          : "Demander : chaque commande et chaque écriture attend ton accord. Il lit sans demander."}
      </p>
    </div>
  );
}

function PowerButtons({
  status,
  busy,
  onControl,
  onRemove,
}: {
  status: ComputerStatus;
  busy: boolean;
  onControl: (action: "start" | "stop" | "reset") => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() => onControl(status.state === "running" ? "stop" : "start")}
      >
        {status.state === "running" ? "Éteindre" : "Allumer"}
      </Button>
      <Button
        variant="secondary"
        className="text-danger"
        disabled={busy}
        onClick={() => {
          if (
            window.confirm(
              "Réinitialiser l’ordinateur ? Ses fichiers seront effacés.",
            )
          ) {
            onControl("reset");
          }
        }}
      >
        Réinitialiser…
      </Button>
      <Button
        variant="secondary"
        className="text-danger"
        disabled={busy}
        onClick={() => {
          if (
            window.confirm(
              "Retirer l’ordinateur ? Ses fichiers seront effacés.",
            )
          ) {
            onRemove();
          }
        }}
      >
        Retirer…
      </Button>
    </div>
  );
}

/** The computer section of an agent's page: power-zone settings and power. */
export function ComputerSettings({
  agentId,
  agentName,
}: {
  agentId: string;
  agentName: string;
}) {
  const status = useComputer(agentId).data;
  const [screen, setScreen] = useState(false);
  const settings = useComputerSettings(agentId);
  const control = useComputerControl(agentId);
  const [error, setError] = useState<string>();
  if (status === undefined) return null;

  function act(run: () => Promise<unknown>) {
    setError(undefined);
    run().catch((failure: unknown) => setError(failureText(failure)));
  }
  const busy = settings.isPending || control.isPending;
  const set = (enabled: boolean, access = status.access) =>
    act(() => settings.mutateAsync({ enabled, access }));

  return (
    <section
      aria-label="Ordinateur"
      className="grid gap-4 rounded-md border border-line bg-surface p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Ordinateur</h2>
          <p className="text-xs text-muted">
            {!status.available
              ? "Aucun spawner n’est configuré sur cette instance."
              : status.enabled
                ? stateText[status.state]
                : "Un bureau Linux à lui, avec terminal, fichiers et Chromium."}
          </p>
        </div>
        {status.available && !status.enabled ? (
          <Button disabled={busy} onClick={() => set(true)}>
            Lui donner un ordinateur
          </Button>
        ) : null}
        {status.available && status.enabled ? (
          <PowerButtons
            status={status}
            busy={busy}
            onControl={(action) => act(() => control.mutateAsync({ action }))}
            onRemove={() => set(false)}
          />
        ) : null}
      </div>
      {status.available && status.enabled ? (
        screen ? (
          <ScreenPanel
            agentId={agentId}
            agentName={agentName}
            onClose={() => setScreen(false)}
          />
        ) : (
          <Button variant="secondary" onClick={() => setScreen(true)}>
            Voir son écran
          </Button>
        )
      ) : null}
      {status.enabled ? (
        <AccessChoice
          status={status}
          onChange={(access) => set(true, access)}
        />
      ) : null}
      {error === undefined ? null : (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
