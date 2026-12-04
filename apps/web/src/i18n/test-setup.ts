import { beforeEach } from "vitest";
import { i18n } from "./i18n.ts";

// Tests read the reference catalog, whatever the machine's language.
beforeEach(async () => {
  await i18n.changeLanguage("fr");
});
