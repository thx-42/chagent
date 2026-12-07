import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";

function CommentForm({
  pending,
  onSend,
}: {
  pending: boolean;
  onSend: (body: string, onSent: () => void) => void;
}) {
  const { t } = useTranslation("rooms");
  const [body, setBody] = useState("");
  const send = () => {
    const next = body.trim();
    if (next.length === 0 || pending) return;
    onSend(next, () => setBody(""));
  };
  return (
    <div className="flex flex-col gap-1">
      <textarea
        rows={3}
        maxLength={10000}
        value={body}
        aria-label={t("board.card.comment.label")}
        placeholder={t("board.card.comment.placeholder")}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) {
            return;
          }
          event.preventDefault();
          send();
        }}
        className="w-full resize-y rounded-md border border-line bg-sunken p-2 font-mono text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted">
          {t("board.card.comment.hint")}
        </span>
        <Button
          className="ml-auto min-h-8 px-3"
          disabled={pending || body.trim().length === 0}
          onClick={send}
        >
          {t("board.card.comment.send")}
        </Button>
      </div>
    </div>
  );
}

function PanelActions({
  archived,
  busy,
  onArchive,
  onDelete,
}: {
  archived: boolean;
  busy: boolean;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation("rooms");
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="secondary"
        className="min-h-8 px-3"
        disabled={busy}
        onClick={onArchive}
      >
        {t(archived ? "board.restore" : "board.card.archive")}
      </Button>
      <Button
        variant={confirming ? "danger" : "ghost"}
        className={confirming ? "min-h-8 px-3" : "min-h-8 px-3 text-danger"}
        disabled={busy}
        onClick={() => {
          if (confirming) onDelete();
          else setConfirming(true);
        }}
      >
        {t(confirming ? "board.card.confirmDelete" : "board.card.delete")}
      </Button>
    </div>
  );
}

/** The fixed foot of the card panel: write a comment, archive or delete. */
export function CardPanelFooter({
  archived,
  pending,
  onSend,
  onArchive,
  onDelete,
}: {
  archived: boolean;
  pending: boolean;
  onSend: (body: string, onSent: () => void) => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  return (
    <footer className="border-t border-line bg-bg p-3">
      <CommentForm pending={pending} onSend={onSend} />
      <div className="mt-2">
        <PanelActions
          archived={archived}
          busy={pending}
          onArchive={onArchive}
          onDelete={onDelete}
        />
      </div>
    </footer>
  );
}
