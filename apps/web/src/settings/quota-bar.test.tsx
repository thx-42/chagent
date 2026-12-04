import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { QuotaBar, quotaLabel, resetText } from "./quota-bar.tsx";

test("names the short and the weekly windows", () => {
  expect(
    quotaLabel({ usedPercent: 0, windowMinutes: 300, resetsAt: null }),
  ).toBe("5 heures");
  expect(
    quotaLabel({ usedPercent: 0, windowMinutes: 10080, resetsAt: null }),
  ).toBe("Semaine");
});

test("formats the reset time in French", () => {
  expect(resetText("2026-12-07T09:12:00.000Z")).toContain("remis à zéro le");
  expect(resetText("2026-12-07T09:12:00.000Z")).toMatch(/\d{2}:\d{2}/);
});

test("shows the share used and warns from 80 %", () => {
  const html = renderToStaticMarkup(
    <QuotaBar
      label="Semaine"
      window={{ usedPercent: 88, windowMinutes: 10080, resetsAt: null }}
    />,
  );
  expect(html).toContain("88 % utilisés");
  expect(html).toContain("bg-warn");
});
