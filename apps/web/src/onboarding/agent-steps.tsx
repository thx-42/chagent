import { handleSchema } from "@chagent/shared";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import {
  ADDRESSES,
  type AgentAnswers,
  INITIATIVES,
  LENGTHS,
  MISSION_OPTIONS,
  TONES,
} from "./agent-draft.ts";
import {
  AppearanceStep,
  ContextStep,
  ModelStep,
} from "./agent-model-steps.tsx";
import { useHandleAvailability } from "./queries.ts";

const fieldClass = "flex flex-col gap-1 text-sm font-semibold";

export type StepProps = {
  answers: AgentAnswers;
  update: (patch: Partial<AgentAnswers>) => void;
};

function ChoiceGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
  hint,
}: {
  legend: string;
  options: readonly T[];
  value: string;
  onChange: (value: T) => void;
  hint?: string;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {options.map((option) => (
          <Button
            key={option}
            variant={value === option ? "primary" : "secondary"}
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className="h-auto py-2 text-xs"
          >
            {option}
          </Button>
        ))}
      </div>
      {hint === undefined ? null : (
        <p className="text-xs font-normal text-muted">{hint}</p>
      )}
    </fieldset>
  );
}

function NameStep({ answers, update }: StepProps) {
  const handle = answers.handle.trim();
  const valid = handleSchema.safeParse(handle).success;
  const availability = useHandleAvailability(handle);
  return (
    <>
      <label htmlFor="agent-name" className={fieldClass}>
        Pseudo
        <Input
          id="agent-name"
          value={answers.name}
          onChange={(event) => update({ name: event.target.value })}
          maxLength={64}
          autoComplete="off"
          className="font-normal"
        />
      </label>
      <label htmlFor="agent-handle" className={fieldClass}>
        Identifiant
        <span className="flex items-center gap-1">
          <span aria-hidden="true" className="text-muted">
            @
          </span>
          <Input
            id="agent-handle"
            value={answers.handle}
            onChange={(event) =>
              update({ handle: event.target.value.toLowerCase() })
            }
            maxLength={32}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="font-normal"
          />
        </span>
      </label>
      <p role="status" className="text-xs text-muted">
        {handle === ""
          ? "En minuscules, sans espace : lettres, chiffres et tirets bas."
          : !valid
            ? "L’identifiant commence par une lettre, puis 1 à 31 lettres, chiffres ou tirets bas."
            : availability.isPending
              ? "Vérification de la disponibilité…"
              : availability.isError
                ? "La disponibilité n’a pas pu être vérifiée."
                : availability.data.available
                  ? "Disponible."
                  : "Cet identifiant est déjà pris."}
      </p>
    </>
  );
}

function MissionsStep({ answers, update }: StepProps) {
  function toggle(mission: string) {
    const chosen = answers.missions.includes(mission);
    update({
      missions: chosen
        ? answers.missions.filter((item) => item !== mission)
        : [...answers.missions, mission],
    });
  }
  return (
    <>
      <p className="text-sm text-muted">
        Choisis autant de missions que tu veux.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {MISSION_OPTIONS.map((mission) => (
          <Button
            key={mission}
            variant={
              answers.missions.includes(mission) ? "primary" : "secondary"
            }
            aria-pressed={answers.missions.includes(mission)}
            onClick={() => toggle(mission)}
            className="h-auto py-2 text-xs"
          >
            {mission}
          </Button>
        ))}
      </div>
      <label htmlFor="agent-other-mission" className={fieldClass}>
        Autre…
        <Input
          id="agent-other-mission"
          value={answers.otherMission}
          onChange={(event) => update({ otherMission: event.target.value })}
          placeholder="Par exemple, préparer mes repas"
          maxLength={160}
          className="font-normal"
        />
      </label>
    </>
  );
}

function PersonalityStep({ answers, update }: StepProps) {
  return (
    <>
      <ChoiceGroup
        legend="Ton"
        options={TONES}
        value={answers.tone}
        onChange={(tone) => update({ tone })}
      />
      <ChoiceGroup
        legend="Réponses"
        options={LENGTHS}
        value={answers.length}
        onChange={(length) => update({ length })}
      />
      <ChoiceGroup
        legend="Façon de te parler"
        options={ADDRESSES}
        value={answers.address}
        onChange={(address) => update({ address })}
      />
      <ChoiceGroup
        legend="Initiative"
        options={INITIATIVES}
        value={answers.initiative}
        onChange={(initiative) => update({ initiative })}
        hint="La proactivité arrivera avec les déclencheurs."
      />
      <label htmlFor="agent-language" className={fieldClass}>
        Langue
        <Input
          id="agent-language"
          value={answers.language}
          onChange={(event) => update({ language: event.target.value })}
          maxLength={40}
          className="font-normal"
        />
      </label>
    </>
  );
}

export function AgentStep({
  step,
  answers,
  update,
  workspaceId,
}: StepProps & { step: number; workspaceId: string }) {
  switch (step) {
    case 0:
      return <NameStep answers={answers} update={update} />;
    case 1:
      return <MissionsStep answers={answers} update={update} />;
    case 2:
      return <PersonalityStep answers={answers} update={update} />;
    case 3:
      return <ContextStep answers={answers} update={update} />;
    case 4:
      return (
        <ModelStep
          answers={answers}
          update={update}
          workspaceId={workspaceId}
        />
      );
    case 5:
      return <AppearanceStep answers={answers} update={update} />;
    default:
      return null;
  }
}
