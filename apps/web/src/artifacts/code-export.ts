import { strToU8, zipSync } from "fflate";

type SourceFile = { path: string; content: string };
type Image = { path: string; bytes: Uint8Array };

/** A design's files, each at its own path, and its boards' PNGs, as one zip. */
export function zipDesign(
  files: SourceFile[],
  images: Image[] = [],
): Uint8Array<ArrayBuffer> {
  return new Uint8Array(
    zipSync(
      Object.fromEntries([
        ...files.map((file) => [file.path, strToU8(file.content)]),
        ...images.map((image) => [image.path, image.bytes]),
      ]),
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
