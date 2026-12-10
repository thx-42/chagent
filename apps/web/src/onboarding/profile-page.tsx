import { handleSchema, profileSchema } from "@felis/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { IdentityFields } from "../auth/identity-fields.tsx";
import { api } from "../lib/api.ts";
import type { CropRect } from "../settings/crop.ts";
import { uploadAvatar } from "../settings/upload-avatar.ts";
import { Button } from "../ui/button.tsx";
import { OnboardingLayout } from "./onboarding-layout.tsx";
import { useMe } from "./queries.ts";

function ProfileForm({
  initial,
}: {
  initial: Record<"name" | "handle", string>;
}) {
  const { t } = useTranslation("onboarding");
  const { t: tAuth } = useTranslation("auth");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState(initial.name);
  const [handle, setHandle] = useState(initial.handle);
  const [photo, setPhoto] = useState<{ file: File; area: CropRect }>();
  const save = useMutation({
    mutationFn: async () => {
      await api("/api/me", profileSchema, {
        method: "PATCH",
        body: { displayName: displayName.trim(), handle },
      });
      if (photo !== undefined) await uploadAvatar(photo.file, photo.area);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      await navigate({ to: "/welcome" });
    },
  });
  const valid =
    displayName.trim() !== "" && handleSchema.safeParse(handle).success;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (valid) save.mutate();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <IdentityFields
        displayName={displayName}
        handle={handle}
        photo={photo}
        onDisplayName={setDisplayName}
        onHandle={setHandle}
        onPhoto={setPhoto}
      />
      {valid ? null : (
        <p className="t3 text-xs">{tAuth("install.handleHint")}</p>
      )}
      {save.error === null ? null : (
        <p role="alert" className="text-sm text-danger">
          {save.error.message}
        </p>
      )}
      <Button
        type="submit"
        variant="accent"
        size="lg"
        className="w-full"
        disabled={!valid || save.isPending}
      >
        {t("providers.continue")}
      </Button>
    </form>
  );
}

/**
 * The first step where the account already exists: the Mac app creates it from
 * the names macOS knows, and the person makes it theirs.
 */
export function ProfilePage() {
  const { t } = useTranslation("onboarding");
  const user = useMe().data?.user;
  return (
    <OnboardingLayout step={1} title={t("profile.title")}>
      {user === undefined ? null : (
        <ProfileForm
          initial={{ name: user.displayName, handle: user.handle }}
        />
      )}
    </OnboardingLayout>
  );
}
