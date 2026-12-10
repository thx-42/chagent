import { canvasSchema } from "@felis/shared";

/**
 * A design's canvas as a visitor gets it: the notes people pinned beside the
 * boards are working notes between them, not part of the design (D-120).
 */
export function publicCanvas(text: string): string {
  const { notes: _, ...shown } = canvasSchema.parse(JSON.parse(text));
  return JSON.stringify(shown);
}
