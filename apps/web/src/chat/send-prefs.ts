import { type Delivery, deliverySchema } from "@chagent/shared";
import { z } from "zod";

const deliveryKey = "chagent.delivery";
const undoKey = "chagent.undo-send";

/** How long a sent message may still be taken back, with Escape twice. */
export const undoDelayMs = 2000;

/** While an agent works, when it reads a message: after its task by default. */
export function readDelivery(
  storage: Storage | undefined = globalThis.localStorage,
): Delivery {
  return deliverySchema.catch("later").parse(storage?.getItem(deliveryKey));
}

export function writeDelivery(
  value: Delivery,
  storage: Storage | undefined = globalThis.localStorage,
): void {
  storage?.setItem(deliveryKey, value);
}

/** Whether a message waits two seconds before leaving; on by default. */
export function readUndoSend(
  storage: Storage | undefined = globalThis.localStorage,
): boolean {
  return (
    z.enum(["on", "off"]).catch("on").parse(storage?.getItem(undoKey)) === "on"
  );
}

export function writeUndoSend(
  value: boolean,
  storage: Storage | undefined = globalThis.localStorage,
): void {
  storage?.setItem(undoKey, value ? "on" : "off");
}
