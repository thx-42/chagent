import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { cn } from "../lib/cn.ts";

/** The picture just chosen, shown before it is sent; the cat while it loads. */
function ChosenPhoto({ file, handle }: { file: File; handle: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const created = URL.createObjectURL(file);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [file]);
  return url === undefined ? (
    <CatAvatar
      seed={handle.length > 0 ? `@${handle}` : "chagent"}
      kind="human"
      size={44}
    />
  ) : (
    <img src={url} alt="" className="size-full rounded-full object-cover" />
  );
}

/** Optional photo of the new account. */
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
  const name = displayName.trim();
  return (
    <label
      title={name === "" ? undefined : name}
      className={cn(
        "flex size-16 flex-none cursor-pointer items-center overflow-hidden justify-center rounded-full border border-dashed border-ink-3 bg-raised text-ink-2 hover:bg-hover has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
        file !== undefined && "border-solid border-line-2",
      )}
    >
      {file === undefined ? (
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" />
          <circle cx="12" cy="13" r="3.2" />
        </svg>
      ) : (
        <ChosenPhoto file={file} handle={handle} />
      )}
      <span className="sr-only">
        {file === undefined ? t("accountPhoto.addPhoto") : file.name}
      </span>
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(event) => onFile(event.target.files?.[0])}
      />
    </label>
  );
}
