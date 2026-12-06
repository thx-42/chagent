import type { Delivery } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  readDelivery,
  readUndoSend,
  writeDelivery,
  writeUndoSend,
} from "../chat/send-prefs.ts";
import { Button } from "../ui/button.tsx";
import { Card, CardTitle } from "../ui/card.tsx";

const deliveries: readonly Delivery[] = ["later", "now"];

/** What happens to a message sent while an agent works, on this device. */
export function MessagesSection() {
  const { t } = useTranslation("settings");
  const [delivery, setDelivery] = useState<Delivery>(() => readDelivery());
  const [undo, setUndo] = useState(() => readUndoSend());
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>{t("messages.title")}</CardTitle>
      <h3 className="text-sm font-semibold">{t("messages.deliveryLabel")}</h3>
      <div className="flex flex-wrap gap-2">
        {deliveries.map((option) => (
          <Button
            key={option}
            variant={delivery === option ? "primary" : "secondary"}
            aria-pressed={delivery === option}
            onClick={() => {
              setDelivery(option);
              writeDelivery(option);
            }}
          >
            {t(`messages.${option}`)}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted">{t("messages.deliveryHint")}</p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={undo}
          onChange={(event) => {
            setUndo(event.target.checked);
            writeUndoSend(event.target.checked);
          }}
        />
        {t("messages.undo")}
      </label>
    </Card>
  );
}
