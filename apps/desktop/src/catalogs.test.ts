import { catalogDifferences, locales } from "@chagent/shared";
import { expect, test } from "vitest";
import { resources } from "./i18n.ts";

test.each(locales)("the %s catalog matches the French one", (locale) => {
  expect(
    catalogDifferences(resources.fr.desktop, resources[locale].desktop),
  ).toEqual([]);
});
