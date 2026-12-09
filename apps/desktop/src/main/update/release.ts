import { z } from "zod";

/** The repository the releases come from. */
export const releasesUrl =
  "https://api.github.com/repos/thx-42/chagent/releases/latest";

const releaseSchema = z.object({
  tag_name: z.string(),
  body: z.string().nullable().optional(),
  assets: z.array(
    z.object({ name: z.string(), browser_download_url: z.string().url() }),
  ),
});

export type Update = {
  version: string;
  notes: string;
  archiveUrl: string;
  signatureUrl: string;
};

/** "v1.4.1" or "1.4.1" → [1, 4, 1]; anything else is not a version. */
function partsOf(version: string): number[] | undefined {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  return match === null ? undefined : match.slice(1).map(Number);
}

export function isNewer(candidate: string, current: string): boolean {
  const next = partsOf(candidate);
  const now = partsOf(current);
  if (next === undefined || now === undefined) return false;
  for (let index = 0; index < 3; index += 1) {
    const a = next[index] ?? 0;
    const b = now[index] ?? 0;
    if (a !== b) return a > b;
  }
  return false;
}

/** The latest release's archive for this Mac, when it is newer than this app. */
export function updateIn(
  raw: unknown,
  current: string,
  arch: string,
): Update | undefined {
  const release = releaseSchema.parse(raw);
  if (!isNewer(release.tag_name, current)) return undefined;
  const name = `chagent-mac-${arch}.zip`;
  const archive = release.assets.find((asset) => asset.name === name);
  const signature = release.assets.find(
    (asset) => asset.name === `${name}.sig`,
  );
  if (archive === undefined || signature === undefined) return undefined;
  return {
    version: release.tag_name.replace(/^v/, ""),
    notes: release.body ?? "",
    archiveUrl: archive.browser_download_url,
    signatureUrl: signature.browser_download_url,
  };
}
