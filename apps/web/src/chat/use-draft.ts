import {
  type ChoicesCard,
  type Mentions,
  messageBodyMaxLength,
  messageFilesMaxCount,
  type Upload,
} from "@felis/shared";
import { useCallback, useRef, useState } from "react";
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
  const [attached, setAttachedState] = useState<Upload[]>([]);
  const attachedRef = useRef<Upload[]>([]);
  const [uploading, setUploading] = useState(0);
  const setAttached = useCallback((list: Upload[]) => {
    attachedRef.current = list;
    setAttachedState(list);
  }, []);
  async function attach(
    files: File[],
    upload: (file: File) => Promise<Upload>,
    onError: (text: string) => void,
  ): Promise<void> {
    const room = messageFilesMaxCount - attachedRef.current.length;
    if (files.length > room) {
      onError(
        i18n.t("chat:composer.tooManyFiles", { max: messageFilesMaxCount }),
      );
    }
    const accepted = room > 0 ? files.slice(0, room) : [];
    setUploading((count) => count + accepted.length);
    for (const file of accepted) {
      try {
        const sent = await upload(file);
        setAttached([...attachedRef.current, sent]);
      } catch (failure) {
        onError(errorMessage(failure));
      } finally {
        setUploading((count) => count - 1);
      }
    }
  }
  const remove = (id: string) =>
    setAttached(attachedRef.current.filter((file) => file.id !== id));
  return { attached, setAttached, uploading, attach, remove };
}

/** What leaves: the ticked answers, the text, the files, then the notes. */
function bodyOf(
  picked: string[],
  text: string,
  attached: Upload[],
  chips: InboxChip[],
): string {
  const written = replyBody(picked, text);
  const lead = written || attached.map((file) => `#${file.name}`).join(" ");
  // Labelled notes travel with the message, after what was written.
  return [lead, ...chips.map((chip) => chip.text)]
    .filter((part) => part !== "")
    .join("\n\n");
}

type Sending = {
  body: string;
  mentions: Mentions;
  uploading: number;
  clear: () => void;
  restore: () => void;
};

/** Sends one draft: the field empties at once, a refused message comes back. */
function useDraftSender(onSend: Send) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  async function run(input: Sending): Promise<void> {
    if (input.body.length === 0 || sending || input.uploading > 0) return;
    if (input.body.length > messageBodyMaxLength) {
      setError(i18n.t("chat:draft.tooLong", { max: messageBodyMaxLength }));
      return;
    }
    setSending(true);
    setError(undefined);
    input.clear();
    try {
      await onSend(input.body, input.mentions);
    } catch (failure) {
      input.restore();
      setError(errorMessage(failure));
    } finally {
      setSending(false);
    }
  }
  return { sending, error, setError, run };
}

export function useDraft(choices: ChoicesCard | undefined, onSend: Send) {
  const [text, setText] = useState("");
  const [ticked, setTicked] = useState<string[]>([]);
  const [picks, setPicks] = useState<Pick[]>([]);
  const files = useAttachments();
  const [chips, setChips] = useState<InboxChip[]>([]);
  const { sending, error, setError, run } = useDraftSender(onSend);
  // Ticks only count for the question they were made on.
  const picked = ticked.filter((item) => choices?.options.includes(item));
  const bodyMd = bodyOf(picked, text, files.attached, chips);

  function fill(draft: { text: string; ticked: string[]; picks: Pick[] }) {
    setText(draft.text);
    setTicked(draft.ticked);
    setPicks(draft.picks);
  }

  function send(written: string, body: string): Promise<void> {
    return run({
      body,
      mentions: mentionsOf(written, picks, files.attached),
      uploading: files.uploading,
      clear: () => {
        fill({ text: "", ticked: [], picks: [] });
        files.setAttached([]);
        setChips([]);
      },
      restore: () => {
        fill({ text: written, ticked, picks });
        files.setAttached(files.attached);
        setChips(chips);
      },
    });
  }

  function submit(): Promise<void> {
    return send(text, bodyMd);
  }

  /** Sends what was dictated, after what is already written. */
  function submitDictation(spoken: string): Promise<void> {
    const joined = text.trim() === "" ? spoken : `${text.trimEnd()} ${spoken}`;
    return send(joined, bodyOf(picked, joined, files.attached, chips));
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
    submitDictation,
  };
}
