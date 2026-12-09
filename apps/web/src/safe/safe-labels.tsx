import type { SafeItemKind, SafeView } from "@chagent/shared";
import { useTranslation } from "react-i18next";

const marks: Record<SafeItemKind, string> = {
  login: "ID",
  passkey: "PK",
  secret: "{ }",
  card: "CB",
};

export function KindMark({ kind }: { kind: SafeItemKind }) {
  const { t } = useTranslation("safe");
  return (
    <span
      role="img"
      aria-label={t(`kinds.${kind}`)}
      className="grid size-9 flex-none place-items-center rounded-md bg-raised font-mono text-xs text-ink-2"
    >
      {marks[kind]}
    </span>
  );
}

/** Personal, the workspace's own shared vault, or a named shared one. */
export function useSafeName() {
  const { t } = useTranslation("safe");
  return (safe: Pick<SafeView, "kind" | "name">) =>
    safe.kind === "personal"
      ? t("safes.personal")
      : (safe.name ?? t("safes.workspace"));
}
