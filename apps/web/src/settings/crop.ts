export type CropRect = { sx: number; sy: number; size: number };

/** Largest centered square inside a source of the given size. */
export function squareCrop(width: number, height: number): CropRect {
  const size = Math.min(width, height);
  return {
    sx: Math.floor((width - size) / 2),
    sy: Math.floor((height - size) / 2),
    size,
  };
}

/** The square the user framed, in the source image's pixels. */
export function toCropRect(area: {
  x: number;
  y: number;
  width: number;
  height: number;
}): CropRect {
  return {
    sx: Math.round(area.x),
    sy: Math.round(area.y),
    size: Math.round(Math.min(area.width, area.height)),
  };
}
