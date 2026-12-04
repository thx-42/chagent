import { catalogDifferences, locales } from "@chagent/shared";
import { expect, test } from "vitest";
import { namespaces, resources } from "./resources.ts";

test.each(
  locales.flatMap((locale) =>
    namespaces.map((namespace) => [locale, namespace] as const),
  ),
)("the %s catalog %s matches the French one", (locale, namespace) => {
  expect(
    catalogDifferences(resources.fr[namespace], resources[locale][namespace]),
  ).toEqual([]);
});
