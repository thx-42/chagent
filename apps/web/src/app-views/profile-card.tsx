import type { SidebarMember } from "@chagent/shared";
import { useEffect, useRef } from "react";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";

export function ProfileCard({
  member,
  onClose,
}: {
  member: SidebarMember;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-label={`Profil de ${member.displayName}`}
      className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-0 text-ink shadow-hard backdrop:bg-black/40 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:m-0 max-md:w-full max-md:rounded-b-none"
    >
      <div
        aria-hidden="true"
        className="h-20 rounded-t-xl border-b border-line bg-accent-soft max-md:rounded-none"
      />
      <div className="-mt-10 flex flex-col items-center gap-2 px-4 pb-4 text-center">
        <span className="grid size-20 place-items-center rounded-full border border-line bg-surface">
          <CatAvatar
            seed={member.handle}
            kind={member.kind}
            {...(member.appearance === undefined
              ? {}
              : { appearance: member.appearance })}
            size={64}
          />
        </span>
        <h2 className="text-xl font-semibold">{member.displayName}</h2>
        <p className="font-mono text-sm text-muted">@{member.handle}</p>
        <Badge variant={member.kind === "agent" ? "agent" : "human"}>
          {member.kind === "agent" ? "AGENT" : "HUMAIN"}
        </Badge>
        <div className="mt-2 w-full text-left">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
            À propos
          </h3>
          <p className="mt-1 text-sm">
            {member.description === undefined || member.description === ""
              ? "Aucune description pour l’instant."
              : member.description}
          </p>
        </div>
        <p className="mt-2 font-mono text-xs uppercase tracking-wide text-muted">
          Membre
        </p>
        <Button variant="secondary" className="w-full" onClick={onClose}>
          Fermer
        </Button>
      </div>
    </dialog>
  );
}
