import { desktopCapturer, screen } from "electron";
import type { Bounds } from "./frontmost.ts";

/** The model reads screenshots at most this wide (D-198). */
const maxWidth = 1280;

/** How a screenshot's pixels map back to screen points. */
export type Frame = { x: number; y: number; scale: number };

export type Shot = { png: string; width: number; height: number; frame: Frame };

/** The main display, or only the part `area` covers, sized for the model. */
export async function captureScreen(area?: Bounds): Promise<Shot> {
  const display = screen.getPrimaryDisplay();
  const factor = display.scaleFactor;
  const [source] = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: {
      width: display.size.width * factor,
      height: display.size.height * factor,
    },
  });
  if (source === undefined || source.thumbnail.isEmpty()) {
    throw new Error(
      "The screen could not be captured: allow chagent in System Settings › Privacy & Security › Screen Recording.",
    );
  }
  const region = area ?? {
    x: 0,
    y: 0,
    width: display.size.width,
    height: display.size.height,
  };
  const cropped = source.thumbnail.crop({
    x: Math.round(region.x * factor),
    y: Math.round(region.y * factor),
    width: Math.round(region.width * factor),
    height: Math.round(region.height * factor),
  });
  const width = Math.min(maxWidth, cropped.getSize().width);
  const image = cropped.resize({ width, quality: "good" });
  const size = image.getSize();
  return {
    png: image.toPNG().toString("base64"),
    width: size.width,
    height: size.height,
    frame: { x: region.x, y: region.y, scale: region.width / size.width },
  };
}

/** A point of the screenshot, in screen points. */
export function toScreen(frame: Frame, x: number, y: number) {
  return {
    x: Math.round(frame.x + x * frame.scale),
    y: Math.round(frame.y + y * frame.scale),
  };
}
