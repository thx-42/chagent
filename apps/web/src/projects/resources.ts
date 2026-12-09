import {
  customResourcesSchema,
  type ProjectResources,
  type ProjectSize,
  projectSizes,
} from "@chagent/shared";

const mebibyte = 1024 ** 2;
const gibibyte = 1024 ** 3;

export const sizeChoices = ["small", "medium", "large", "custom"] as const;

/** A size, and the figures typed for « custom » (kept while another size is picked). */
export type ResourcesDraft = {
  size: ProjectSize;
  cpus: string;
  memoryMb: string;
  diskGb: string;
};

/** The draft of a size; the custom figures start from `resources`, or the small size. */
export function resourcesDraftOf(
  size: ProjectSize,
  resources: ProjectResources = projectSizes.small,
): ResourcesDraft {
  return {
    size,
    cpus: String(resources.cpus),
    memoryMb: String(Math.round(resources.memoryBytes / mebibyte)),
    diskGb: String(Math.round(resources.diskBytes / gibibyte)),
  };
}

/** Accepts « 0,5 » as well as « 0.5 ». */
const numberOf = (text: string) => Number(text.trim().replace(",", "."));

/** The custom figures of a draft, or undefined while they are not valid. */
export function customOf(draft: ResourcesDraft): ProjectResources | undefined {
  const parsed = customResourcesSchema.safeParse({
    cpus: numberOf(draft.cpus),
    memoryBytes: Math.round(numberOf(draft.memoryMb) * mebibyte),
    diskBytes: Math.round(numberOf(draft.diskGb) * gibibyte),
  });
  return parsed.success ? parsed.data : undefined;
}

/** The resources a draft asks for; undefined while custom figures are not valid. */
export function resourcesOf(
  draft: ResourcesDraft,
): ProjectResources | undefined {
  return draft.size === "custom" ? customOf(draft) : projectSizes[draft.size];
}

/** `size` and, when custom, `custom`, as the API takes them; undefined while not valid. */
export function resourcesBody(
  draft: ResourcesDraft,
): { size: ProjectSize; custom?: ProjectResources } | undefined {
  if (draft.size !== "custom") return { size: draft.size };
  const custom = customOf(draft);
  return custom ? { size: "custom", custom } : undefined;
}

/** The figures of « 0,5 CPU · 256 Mo · 2 Go », in the reader's language. */
export function sizeFigures(resources: ProjectResources, locale: string) {
  const format = (value: number) => value.toLocaleString(locale);
  const megabytes = resources.memoryBytes < gibibyte;
  return {
    cpus: format(resources.cpus),
    memory: format(
      megabytes
        ? Math.round(resources.memoryBytes / mebibyte)
        : Math.round((resources.memoryBytes / gibibyte) * 10) / 10,
    ),
    memoryUnit: megabytes ? ("mb" as const) : ("gb" as const),
    disk: format(Math.round(resources.diskBytes / gibibyte)),
  };
}
