import { type AgentAppearance, profileSchema } from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { defaultAppearance } from "../avatar/cat.ts";
import { CatStudio } from "../avatar/cat-studio.tsx";
import { api } from "../lib/api.ts";
import { useMe } from "../onboarding/queries.ts";
import { Button } from "../ui/button.tsx";
import { Card, CardTitle } from "../ui/card.tsx";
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

/** One's own cat, shown wherever there is no photo. */
export function CatSection() {
  const me = useMe();
  const save = useSaveCat();
  const [draft, setDraft] = useState<AgentAppearance>();
  const profile = me.data?.user;
  if (profile === undefined) return null;
  const appearance =
    draft ?? profile.appearance ?? defaultAppearance(profile.handle, "human");

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>Mon chat</CardTitle>
      {profile.avatarUrl === null ? null : (
        <p className="text-sm text-muted">
          Ta photo s’affiche à la place : retire-la dans « Profil » pour montrer
          ton chat.
        </p>
      )}
      <CatStudio
        seed={profile.handle}
        kind="human"
        appearance={appearance}
        onChange={(next) => {
          save.reset();
          setDraft(next);
        }}
      />
      {save.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(save.error)}
        </p>
      ) : null}
      {save.isSuccess ? (
        <p role="status" className="text-sm text-muted">
          Chat enregistré.
        </p>
      ) : null}
      <Button
        onClick={() => save.mutate(appearance)}
        disabled={save.isPending}
        className="self-start"
      >
        Enregistrer mon chat
      </Button>
    </Card>
  );
}
