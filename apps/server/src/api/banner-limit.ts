import { bodyLimit } from "hono/body-limit";
import { translate } from "../i18n/i18n.ts";
import { requestLocale } from "../i18n/request-locale.ts";
import { bannerMaxBytes } from "../profile/banner.ts";

/** A banner may be larger than an avatar: 1 MiB. */
export const bannerLimit = bodyLimit({
  maxSize: bannerMaxBytes,
  onError: (context) =>
    context.json(
      {
        code: "IMAGE_TOO_LARGE",
        message: translate(requestLocale(context), "api:errors.bannerTooLarge"),
      },
      413,
    ),
});
