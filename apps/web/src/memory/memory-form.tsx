import {
  type MemoryConfidence,
  type MemoryType,
  type MemoryView,
  memoryTypes,
  type SaveMemory,
} from "@chagent/shared";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";

const confidences = ["sure", "likely", "guess"] as const;
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

function ExpiryField(props: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation("rooms");
  return (
    <label className="label flex flex-col gap-1">
      {t("memory.expires")}
      <input
        type="date"
        className="input"
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </label>
  );
}

/** A memory being written or corrected, in place. */
export function MemoryForm({
  ownerMemberId,
  initial,
  saving,
  onSave,
  onCancel,
}: {
  ownerMemberId: string | null;
  initial?: MemoryView | undefined;
  saving: boolean;
  onSave: (data: SaveMemory) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("rooms");
  const [text, setText] = useState(initial?.text ?? "");
  const [type, setType] = useState<MemoryType>(initial?.type ?? "permanent");
  const [confidence, setConfidence] = useState<MemoryConfidence>(
    initial?.confidence ?? "likely",
  );
  const [expires, setExpires] = useState(day(initial?.expiresAt ?? null));
  const ready = text.trim() !== "" && (type !== "temporary" || expires !== "");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    onSave({
      ownerMemberId,
      type,
      confidence: type === "inferred" ? confidence : null,
      pinned: initial?.pinned ?? false,
      text: text.trim(),
      expiresAt:
        type === "temporary"
          ? new Date(`${expires}T23:59:00`).toISOString()
          : null,
    });
  };
  return (
    <form className="flex flex-col gap-2 card card-pad" onSubmit={submit}>
      <label className="label flex flex-col gap-1">
        {t("memory.text")}
        <textarea
          className="textarea min-h-20 py-2"
          maxLength={500}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <label className="label flex flex-col gap-1">
          {t("memory.type")}
          <select
            className="input"
            value={type}
            onChange={(event) =>
              setType(
                memoryTypes.find((entry) => entry === event.target.value) ??
                  "permanent",
              )
            }
          >
            {memoryTypes.map((entry) => (
              <option key={entry} value={entry}>
                {t(`memory.types.${entry}`)}
              </option>
            ))}
          </select>
        </label>
        {type === "inferred" ? (
          <label className="label flex flex-col gap-1">
            {t("memory.confidence")}
            <select
              className="input"
              value={confidence}
              onChange={(event) =>
                setConfidence(
                  confidences.find((entry) => entry === event.target.value) ??
                    "likely",
                )
              }
            >
              {confidences.map((entry) => (
                <option key={entry} value={entry}>
                  {t(`memory.confidences.${entry}`)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {type === "temporary" ? (
          <ExpiryField value={expires} onChange={setExpires} />
        ) : null}
      </div>
      <div className="flex gap-2">
        <Button type="submit" variant="accent" disabled={!ready || saving}>
          {t("memory.save")}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t("memory.cancel")}
        </Button>
      </div>
    </form>
  );
}
