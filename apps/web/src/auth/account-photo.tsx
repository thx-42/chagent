import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";

/** Optional photo of the new account; the generated cat stands in without one. */
export function AccountPhoto({
  displayName,
  handle,
  file,
  onFile,
}: {
  displayName: string;
  handle: string;
  file: File | undefined;
  onFile: (file: File | undefined) => void;
}) {
  const { t } = useTranslation("auth");
  return (
    <div className="flex items-center gap-3 rounded-md border border-line bg-sunken p-3">
      <CatAvatar
        seed={handle.length > 0 ? `@${handle}` : "chagent"}
        kind="human"
        size={48}
      />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">
          {displayName.trim() || t("accountPhoto.displayNamePlaceholder")}
        </p>
        <p className="text-muted">
          @{handle || t("accountPhoto.handlePlaceholder")}
        </p>
        <label className="mt-1 block cursor-pointer font-semibold text-accent">
          {file === undefined ? t("accountPhoto.addPhoto") : file.name}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(event) => onFile(event.target.files?.[0])}
          />
        </label>
      </div>
    </div>
  );
}
