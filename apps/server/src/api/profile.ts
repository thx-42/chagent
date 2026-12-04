import { updateAppearanceSchema, updateProfileSchema } from "@chagent/shared";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Database } from "../db/database.ts";
import {
  avatarMaxBytes,
  readAvatar,
  removeAvatar,
  saveAvatar,
  updateAppearance,
  updateDisplayName,
} from "../profile/avatar.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

const avatarLimit = bodyLimit({
  maxSize: avatarMaxBytes,
  onError: (context) =>
    context.json(
      {
        code: "IMAGE_TOO_LARGE",
        message: "L'image dépasse 512 Ko. Choisissez une image plus petite.",
      },
      413,
    ),
});

export function profileRoutes(db: Database, dataDir: string) {
  return new Hono<SessionEnv>()
    .patch("/me", jsonBody(updateProfileSchema), (context) =>
      context.json(
        updateDisplayName(
          db,
          context.var.userId,
          context.req.valid("json").displayName,
        ),
      ),
    )
    .put("/me/appearance", jsonBody(updateAppearanceSchema), (context) =>
      context.json(
        updateAppearance(
          db,
          context.var.userId,
          context.req.valid("json").appearance,
        ),
      ),
    )
    .put("/me/avatar", avatarLimit, async (context) => {
      const bytes = new Uint8Array(await context.req.arrayBuffer());
      return context.json(
        await saveAvatar(
          db,
          dataDir,
          context.var.userId,
          context.req.header("content-type") ?? "",
          bytes,
        ),
      );
    })
    .delete("/me/avatar", async (context) =>
      context.json(await removeAvatar(db, dataDir, context.var.userId)),
    )
    .get("/avatars/:file", async (context) => {
      const avatar = await readAvatar(dataDir, context.req.param("file"));
      return new Response(avatar.bytes, {
        headers: {
          "cache-control": "private, max-age=31536000, immutable",
          "content-type": avatar.contentType,
        },
      });
    });
}
