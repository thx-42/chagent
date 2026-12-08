import { z } from "@chagent/shared";
import type { TFunction } from "i18next";

/** An element a human pointed at in the preview page (D-170). */
export const pickedElementSchema = z.object({
  selector: z.string().max(1000),
  html: z.string().max(2000),
  text: z.string().max(500),
  rect: z.object({
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite(),
    height: z.number().finite(),
  }),
  path: z.string().max(2000),
});

/** What the preview's bridge says to chagent's window (D-170). */
export const previewMessageSchema = z.discriminatedUnion("type", [
  z.object({
    source: z.literal("chagent-preview"),
    type: z.literal("location"),
    path: z.string().max(2000),
    title: z.string().max(500),
  }),
  z.object({
    source: z.literal("chagent-preview"),
    type: z.literal("picked"),
    element: pickedElementSchema,
  }),
  z.object({
    source: z.literal("chagent-preview"),
    type: z.literal("pickCancelled"),
  }),
]);

export type PickedElement = z.infer<typeof pickedElementSchema>;
export type PreviewMessage = z.infer<typeof previewMessageSchema>;

/** The note a pointed element leaves in the conversation being written. */
export function elementNote(
  element: PickedElement,
  t: TFunction<"projects">,
): string {
  return t("ide.browser.elementNote", {
    path: element.path,
    selector: element.selector,
    width: element.rect.width,
    height: element.rect.height,
    html: element.html,
  });
}
