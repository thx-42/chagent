import type { ChoicesCard, Mentions, Upload } from "@chagent/shared";
import { useCallback, useState } from "react";
import { i18n } from "../i18n/i18n.ts";
import { ApiError } from "../lib/api.ts";
import { replyBody } from "./choice-picker.tsx";
import type { InboxChip } from "./composer-inbox.ts";

/** Something named in the draft from the menu: kept while its token is. */
export type Pick = {
  kind:
    | "member"
    | "group"
    | "file"
    | "artifact"
    | "card"
    | "project"
    | "note"
    | "skill";
  id: string;
  /** What stands for it in the text: @handle, @Group, #name, #title, $name. */
  token: string;
};

export type Send = (bodyMd: string, mentions: Mentions) => Promise<void>;

function errorMessage(failure: unknown): string {
  if (failure instanceof ApiError) return failure.message;
  return i18n.t("chat:draft.sendFailed");
}

/** The mentions still written in the text, plus the attached files. */
export function mentionsOf(
  text: string,
  picks: Pick[],
  attached: Upload[],
): Mentions {
  const kept = picks.filter((pick) => text.includes(pick.token));
  const ids = (kind: Pick["kind"]) =>
    kept.filter((pick) => pick.kind === kind).map((pick) => pick.id);
  const groups = [...new Set(ids("group"))];
  const projects = [...new Set(ids("project"))];
  const notes = [...new Set(ids("note"))];
  return {
    members: [...new Set(ids("member"))],
    files: [...new Set([...attached.map((file) => file.id), ...ids("file")])],
    artifacts: [...new Set(ids("artifact"))],
    cards: [...new Set(ids("card"))],
    skills: [...new Set(ids("skill"))],
    ...(groups.length > 0 && { groups }),
    ...(projects.length > 0 && { projects }),
    ...(notes.length > 0 && { notes }),
  };
}

function useAttachments() {
  const [attached, setAttached] = useState<Upload[]>([]);
  const [uploading, setUploading] = useState(0);
  async function attach(
    files: File[],
    upload: (file: File) => Promise<Upload>,
    onError: (text: string) => void,
  ): Promise<void> {
    setUploading((count) => count + files.length);
    for (const file of files) {
      try {
        const sent = await upload(file);
        setAttached((list) => [...list, sent]);
      } catch (failure) {
        onError(errorMessage(failure));
      } finally {
        setUploading((count) => count - 1);
      }
    }
  }
  const remove = (id: string) =>
    setAttached((list) => list.filter((file) => file.id !== id));
  return { attached, setAttached, uploading, attach, remove };
}

export function useDraft(choices: ChoicesCard | undefined, onSend: Send) {
  const [text, setText] = useState("");
  const [ticked, setTicked] = useState<string[]>([]);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const files = useAttachments();
  const [chips, setChips] = useState<InboxChip[]>([]);
  // Ticks only count for the question they were made on.
  const picked = ticked.filter((item) => choices?.options.includes(item));
  const written = replyBody(picked, text);
  const lead =
    written || files.attached.map((file) => `#${file.name}`).join(" ");
  // Labelled notes travel with the message, after what was written.
  const bodyMd = [lead, ...chips.map((chip) => chip.text)]
    .filter((part) => part !== "")
    .join("\n\n");

  function fill(draft: { text: string; ticked: string[]; picks: Pick[] }) {
    setText(draft.text);
    setTicked(draft.ticked);
    setPicks(draft.picks);
  }

  /** The field empties at once; a refused message comes back. */
  async function submit(): Promise<void> {
    if (bodyMd.length === 0 || sending || files.uploading > 0) return;
    const kept = { text, ticked, picks, attached: files.attached, chips };
    setSending(true);
    setError(undefined);
    fill({ text: "", ticked: [], picks: [] });
    files.setAttached([]);
    setChips([]);
    try {
      await onSend(bodyMd, mentionsOf(text, picks, files.attached));
    } catch (failure) {
      fill(kept);
      files.setAttached(kept.attached);
      setChips(kept.chips);
      setError(errorMessage(failure));
    } finally {
      setSending(false);
    }
  }

  const ready = !sending && files.uploading === 0 && bodyMd.length > 0;
  return {
    text,
    setText,
    picked,
    setTicked,
    addPick: (pick: Pick) => setPicks((list) => [...list, pick]),
    files,
    chips,
    addChip: useCallback(
      (chip: InboxChip) => setChips((list) => [...list, chip]),
      [],
    ),
    removeChip: (index: number) =>
      setChips((list) => list.filter((_, at) => at !== index)),
    error,
    setError,
    ready,
    submit,
  };
}
