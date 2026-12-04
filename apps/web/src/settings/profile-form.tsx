import {
  handleSchema,
  type Profile,
  profileSchema,
  type UpdateProfile,
} from "@chagent/shared";
import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { api } from "../lib/api.ts";
import { useHandleAvailability } from "../onboarding/queries.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { errorText } from "./errors.ts";
import { useProfileSaved } from "./profile-saved.ts";

const labelClass = "flex flex-col gap-1 text-sm font-semibold";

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

/** Pseudo, handle and one-line description, saved together (D-043). */
export function ProfileForm({ profile }: { profile: Profile }) {
  const [name, setName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [description, setDescription] = useState(profile.description ?? "");
  const [notice, setNotice] = useState<string>();
  const onSuccess = useProfileSaved();
  const save = useMutation({
    mutationFn: (body: UpdateProfile) =>
      api("/api/me", profileSchema, { method: "PATCH", body }),
    onSuccess,
  });
  const availability = useHandleAvailability(
    handle === profile.handle ? "" : handle,
  );
  const patch: UpdateProfile = {
    ...(name.trim() !== profile.displayName && { displayName: name.trim() }),
    ...(handle !== profile.handle && { handle }),
    ...(description.trim() !== (profile.description ?? "") && {
      description: description.trim(),
    }),
  };
  const handleOk =
    handle === profile.handle ||
    (handleSchema.safeParse(handle).success &&
      availability.data?.available === true);
  const ready = Object.keys(patch).length > 0 && name.trim() !== "" && handleOk;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(undefined);
    try {
      await save.mutateAsync(patch);
      setNotice("Profil enregistré.");
    } catch (failure) {
      setNotice(errorText(failure));
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label htmlFor="profile-name" className={labelClass}>
          Pseudo
          <Input
            id="profile-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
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
              value={handle}
              onChange={(e) => setHandle(e.target.value.toLowerCase())}
              maxLength={32}
              autoComplete="username"
            />
          </span>
          <span className="text-xs font-normal text-muted">
            {handleHint(handle, profile.handle, availability.data?.available)}
          </span>
        </label>
      </div>
      <label htmlFor="profile-description" className={labelClass}>
        Description
        <Input
          id="profile-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={120}
          placeholder="Une ligne sur toi, montrée sur ton profil"
          className="font-normal"
        />
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={save.isPending || !ready}>
          {save.isPending ? "Enregistrement…" : "Enregistrer"}
        </Button>
        {notice === undefined ? null : (
          <p role="status" className="text-sm text-muted">
            {notice}
          </p>
        )}
      </div>
    </form>
  );
}
