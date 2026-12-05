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
      className="grid size-8 place-items-center rounded-sm border border-line bg-sunken font-mono text-xs"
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
