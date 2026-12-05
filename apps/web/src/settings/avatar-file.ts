import { i18n } from "../i18n/i18n.ts";
import { type CropRect, squareCrop } from "./crop.ts";

export const AVATAR_SIZE = 256;

function canvasBlob(
  canvas: HTMLCanvasElement,
  type: string,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.9));
}

/** Crops the chosen file (its framing, or centered) to a 256×256 WebP. */
export async function toAvatarImage(
  file: File,
  area?: CropRect,
): Promise<{ blob: Blob; contentType: string }> {
  const bitmap = await createImageBitmap(file);
  try {
    const crop = area ?? squareCrop(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error(i18n.t("settings:avatar.cropFailed"));
    context.drawImage(
      bitmap,
      crop.sx,
      crop.sy,
      crop.size,
      crop.size,
      0,
      0,
      AVATAR_SIZE,
      AVATAR_SIZE,
    );
    const candidates = ["image/webp", "image/png"] as const;
    for (const contentType of candidates) {
      const blob = await canvasBlob(canvas, contentType);
      if (blob && blob.type === contentType) return { blob, contentType };
    }
    throw new Error(i18n.t("settings:avatar.prepareFailed"));
  } finally {
    bitmap.close();
  }
}
