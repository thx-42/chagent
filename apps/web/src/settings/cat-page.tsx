import {
  type AgentAppearance,
  type Profile,
  profileSchema,
} from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { defaultAppearance } from "../avatar/cat.ts";
import { CatStudio } from "../avatar/cat-studio.tsx";
import { api } from "../lib/api.ts";
import { useMe } from "../onboarding/queries.ts";
import { UnsavedBar } from "../ui/unsaved-bar.tsx";
import { errorText } from "./errors.ts";

function useSaveCat() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (appearance: AgentAppearance) =>
      api("/api/me/appearance", profileSchema, {
        method: "PUT",
        body: { appearance },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      await queryClient.invalidateQueries({ queryKey: ["sidebar"] });
    },
  });
}

function Studio({ profile }: { profile: Profile }) {
  const saved =
    profile.appearance ?? defaultAppearance(profile.handle, "human");
  const [draft, setDraft] = useState(saved);
  const save = useSaveCat();
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div>
        <h2 className="text-xl font-semibold">Mon chat</h2>
        <p className="text-sm text-muted">
          {profile.avatarUrl === null
            ? "Ton chat s’affiche partout où tu apparais."
            : "Ta photo s’affiche à la place : retire-la dans « Profil » pour montrer ton chat."}
        </p>
      </div>
      <CatStudio
        seed={profile.handle}
        kind="human"
        appearance={draft}
        onChange={setDraft}
      />
      <UnsavedBar
        dirty={dirty}
        saving={save.isPending}
        error={save.isError ? errorText(save.error) : undefined}
        onReset={() => {
          save.reset();
          setDraft(saved);
        }}
        onSave={() => save.mutate(draft)}
      />
    </div>
  );
}

/** One's own cat, on a whole page: every choice at once (as Teo asked). */
export function CatPage() {
  const profile = useMe().data?.user;
  if (profile === undefined)
    return <p className="text-sm text-muted">Chargement…</p>;
  return <Studio key={profile.id} profile={profile} />;
}
