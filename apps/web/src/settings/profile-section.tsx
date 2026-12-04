import { type Profile, profileSchema } from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { api, apiBinary } from "../lib/api.ts";
import { useMe } from "../onboarding/queries.ts";
import { Button } from "../ui/button.tsx";
import { Card, CardTitle } from "../ui/card.tsx";
import { Input } from "../ui/input.tsx";
import { toAvatarImage } from "./avatar-file.ts";
import { errorText } from "./errors.ts";

function useSaveProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { displayName: string }) =>
      api("/api/me", profileSchema, { method: "PATCH", body }),
    onSuccess: (profile) => {
      queryClient.setQueryData(["me"], (me: { user: Profile } | undefined) =>
        me === undefined ? me : { ...me, user: profile },
      );
      return queryClient.invalidateQueries({ queryKey: ["me"] });
    },
  });
}

function useAvatar() {
  const queryClient = useQueryClient();
  const onSuccess = (profile: Profile) => {
    queryClient.setQueryData(["me"], (me: { user: Profile } | undefined) =>
      me === undefined ? me : { ...me, user: profile },
    );
    return queryClient.invalidateQueries({ queryKey: ["me"] });
  };
  const upload = useMutation({
    mutationFn: (image: { blob: Blob; contentType: string }) =>
      apiBinary("/api/me/avatar", profileSchema, {
        method: "PUT",
        body: image.blob,
        contentType: image.contentType,
      }),
    onSuccess,
  });
  const remove = useMutation({
    mutationFn: () =>
      api("/api/me/avatar", profileSchema, { method: "DELETE" }),
    onSuccess,
  });
  return { upload, remove };
}

function Avatar({
  profile,
  onFile,
  onRemove,
  busy,
  error,
}: {
  profile: Profile;
  onFile: (file: File) => void;
  onRemove: () => void;
  busy: boolean;
  error: string | undefined;
}) {
  return (
    <div className="flex items-center gap-3">
      {profile.avatarUrl === null ? (
        <div className="flex size-16 items-center justify-center rounded-full border border-line bg-sunken text-lg font-semibold">
          {profile.displayName.slice(0, 1).toUpperCase()}
        </div>
      ) : (
        <img
          src={profile.avatarUrl}
          alt={`Avatar de ${profile.displayName}`}
          width={64}
          height={64}
          className="size-16 rounded-full border border-line object-cover"
        />
      )}
      <div className="flex flex-col gap-2">
        <label className="cursor-pointer text-sm font-semibold text-accent">
          Choisir une photo
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={busy}
            onChange={(event: ChangeEvent<HTMLInputElement>) => {
              const file = event.target.files?.[0];
              if (file) onFile(file);
              event.target.value = "";
            }}
          />
        </label>
        {profile.avatarUrl === null ? null : (
          <Button variant="ghost" size="md" disabled={busy} onClick={onRemove}>
            Retirer la photo
          </Button>
        )}
        {error === undefined ? null : (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

export function ProfileSection() {
  const me = useMe();
  const save = useSaveProfile();
  const { upload, remove } = useAvatar();
  const [name, setName] = useState<string>();
  const [notice, setNotice] = useState<string>();

  if (me.isError) {
    return (
      <Card>
        <p role="alert" className="text-sm text-danger">
          {errorText(me.error)}
        </p>
      </Card>
    );
  }
  const profile = me.data?.user;
  if (profile === undefined) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(undefined);
    try {
      await save.mutateAsync({
        displayName: name ?? profile?.displayName ?? "",
      });
      setName(undefined);
      setNotice("Pseudo enregistré.");
    } catch (failure) {
      setNotice(errorText(failure));
    }
  }

  async function chooseFile(file: File) {
    setNotice(undefined);
    try {
      await upload.mutateAsync(await toAvatarImage(file));
    } catch (failure) {
      setNotice(errorText(failure));
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <CardTitle>Profil</CardTitle>
      <Avatar
        profile={profile}
        busy={upload.isPending || remove.isPending}
        error={
          upload.isError
            ? errorText(upload.error)
            : remove.isError
              ? errorText(remove.error)
              : undefined
        }
        onFile={(file) => void chooseFile(file)}
        onRemove={() => remove.mutate()}
      />
      <form onSubmit={submit} className="flex items-end gap-2">
        <label
          htmlFor="profile-name"
          className="flex flex-1 flex-col gap-1 text-sm font-semibold"
        >
          Pseudo
          <Input
            id="profile-name"
            value={name ?? profile.displayName}
            onChange={(event) => setName(event.target.value)}
            maxLength={64}
            autoComplete="nickname"
            className="font-normal"
          />
        </label>
        <Button
          type="submit"
          disabled={save.isPending || (name ?? profile.displayName) === ""}
        >
          {save.isPending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </form>
      <p className="text-xs text-muted">
        Votre identifiant public reste <code>{profile.handle}</code>.
      </p>
      {notice === undefined ? null : (
        <p role="status" className="text-sm text-muted">
          {notice}
        </p>
      )}
    </Card>
  );
}
