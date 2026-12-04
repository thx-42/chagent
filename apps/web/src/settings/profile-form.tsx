import {
  handleSchema,
  type Profile,
  profileSchema,
  type UpdateProfile,
} from "@chagent/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api.ts";
import { useHandleAvailability } from "../onboarding/queries.ts";
import { Input } from "../ui/input.tsx";
import { errorText } from "./errors.ts";
import { useProfileSaved } from "./profile-saved.ts";

const labelClass = "flex flex-col gap-1 text-sm font-semibold";

type Fields = { name: string; handle: string; description: string };

function fieldsOf(profile: Profile): Fields {
  return {
    name: profile.displayName,
    handle: profile.handle,
    description: profile.description ?? "",
  };
}

/** What the new handle says: free, taken, or badly written. */
function handleHint(
  handle: string,
  current: string,
  available: boolean | undefined,
) {
  if (handle === current) return "Ton identifiant pour les @mentions.";
  if (!handleSchema.safeParse(handle).success) {
    return "Minuscules, chiffres ou tirets bas, commence par une lettre (2 à 32).";
  }
  if (available === false) return `@${handle} est déjà pris.`;
  return "Les anciens messages qui te mentionnent gardent l’ancien @.";
}

/**
 * The profile being edited: pseudo, handle, description (D-043). Saved
 * together from the unsaved-changes bar.
 */
export function useProfileDraft(profile: Profile) {
  const [fields, setFields] = useState(() => fieldsOf(profile));
  const [error, setError] = useState<string>();
  const onSuccess = useProfileSaved();
  const save = useMutation({
    mutationFn: (body: UpdateProfile) =>
      api("/api/me", profileSchema, { method: "PATCH", body }),
    onSuccess,
  });
  const free = useHandleAvailability(
    fields.handle === profile.handle ? "" : fields.handle,
  );
  const patch: UpdateProfile = {
    ...(fields.name.trim() !== profile.displayName && {
      displayName: fields.name.trim(),
    }),
    ...(fields.handle !== profile.handle && { handle: fields.handle }),
    ...(fields.description.trim() !== (profile.description ?? "") && {
      description: fields.description.trim(),
    }),
  };
  const handleOk =
    fields.handle === profile.handle ||
    (handleSchema.safeParse(fields.handle).success &&
      free.data?.available === true);
  return {
    fields,
    hint: handleHint(fields.handle, profile.handle, free.data?.available),
    set: (change: Partial<Fields>) =>
      setFields((current) => ({ ...current, ...change })),
    dirty: Object.keys(patch).length > 0,
    saving: save.isPending,
    error,
    reset: () => {
      setError(undefined);
      setFields(fieldsOf(profile));
    },
    async save() {
      setError(undefined);
      if (fields.name.trim() === "" || !handleOk) {
        setError("Vérifie le pseudo et le handle avant d’enregistrer.");
        return;
      }
      try {
        await save.mutateAsync(patch);
      } catch (failure) {
        setError(errorText(failure));
      }
    },
  };
}

export type ProfileDraft = ReturnType<typeof useProfileDraft>;

/** Pseudo, handle and description; no button: the bar saves them. */
export function ProfileFields({ draft }: { draft: ProfileDraft }) {
  const { fields, set } = draft;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label htmlFor="profile-name" className={labelClass}>
          Pseudo
          <Input
            id="profile-name"
            value={fields.name}
            onChange={(e) => set({ name: e.target.value })}
            maxLength={64}
            autoComplete="nickname"
            className="font-normal"
          />
        </label>
        <label htmlFor="profile-handle" className={labelClass}>
          Handle
          <span className="flex items-center gap-1 font-normal">
            <span className="text-muted">@</span>
            <Input
              id="profile-handle"
              value={fields.handle}
              onChange={(e) => set({ handle: e.target.value.toLowerCase() })}
              maxLength={32}
              autoComplete="username"
            />
          </span>
          <span className="text-xs font-normal text-muted">{draft.hint}</span>
        </label>
      </div>
      <label htmlFor="profile-description" className={labelClass}>
        Description
        <Input
          id="profile-description"
          value={fields.description}
          onChange={(e) => set({ description: e.target.value })}
          maxLength={120}
          placeholder="Une ligne sur toi, montrée sur ton profil"
          className="font-normal"
        />
      </label>
    </div>
  );
}
