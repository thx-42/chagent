export type Scale = 1 | 2;

/** A board's PNG file name: its file's own name, `@2x` when doubled. */
export function pngName(board: string, scale: Scale): string {
  const base = board.split("/").pop() ?? board;
  const stem = base.replace(/\.html?$/i, "") || "board";
  return `${stem}${scale === 2 ? "@2x" : ""}.png`;
}

const prefix = "data:image/png;base64,";

/** The bytes of a PNG a board sent as a data URL; none if it is not one. */
export function pngBytes(dataUrl: string): Uint8Array<ArrayBuffer> | undefined {
  if (!dataUrl.startsWith(prefix)) return undefined;
  const binary = atob(dataUrl.slice(prefix.length));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
