import { strToU8, zipSync } from "fflate";

type SourceFile = { path: string; content: string };

/** A design's files, each at its own path, as one zip. */
export function zipDesign(files: SourceFile[]): Uint8Array<ArrayBuffer> {
  return new Uint8Array(
    zipSync(
      Object.fromEntries(
        files.map((file) => [file.path, strToU8(file.content)]),
      ),
    ),
  );
}

/** A file name safe on any system, from a design's title. */
export function fileStem(title: string): string {
  const stem = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return stem === "" ? "design" : stem.toLowerCase();
}

/** Hands a file to the browser's download. */
export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
