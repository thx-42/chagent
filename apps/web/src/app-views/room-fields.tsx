import { useTranslation } from "react-i18next";
import { fieldClass } from "./form-dialog.tsx";

export function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <label className="flex flex-col gap-1 text-sm text-muted">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={fieldClass}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The rooms to place in a category, as checkboxes. */
export function RoomPicker({
  rooms,
  picked,
  onPick,
}: {
  rooms: readonly { id: string; name: string | null }[];
  picked: readonly string[];
  onPick: (update: (current: readonly string[]) => readonly string[]) => void;
}) {
  const { t } = useTranslation("rooms");
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm text-muted">
        {t("roomPicker.title")}
      </legend>
      {rooms.map((room) => (
        <label key={room.id} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={picked.includes(room.id)}
            onChange={() =>
              onPick((current) =>
                current.includes(room.id)
                  ? current.filter((id) => id !== room.id)
                  : [...current, room.id],
              )
            }
          />
          # {room.name ?? t("unnamed")}
        </label>
      ))}
    </fieldset>
  );
}
