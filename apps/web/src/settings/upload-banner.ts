import { type Profile, profileSchema } from "@chagent/shared";
import { apiBinary } from "../lib/api.ts";

/** Sends the wide image as chosen: no crop, no resize. */
export function uploadBanner(file: File): Promise<Profile> {
  return apiBinary("/api/me/banner", profileSchema, {
    method: "PUT",
    body: file,
    contentType: file.type,
  });
}
