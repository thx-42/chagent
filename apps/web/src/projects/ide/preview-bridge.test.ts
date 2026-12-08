import { expect, test } from "vitest";
import { i18n } from "../../i18n/i18n.ts";
import {
  elementNote,
  type PickedElement,
  previewMessageSchema,
} from "./preview-bridge.ts";

const element: PickedElement = {
  selector: "main > button.primary",
  html: '<button class="primary">Envoyer</button>',
  text: "Envoyer",
  rect: { x: 10, y: 20, width: 120, height: 40 },
  path: "/form",
};

test("the bridge's three messages are accepted", () => {
  expect(
    previewMessageSchema.safeParse({
      source: "chagent-preview",
      type: "location",
      path: "/form",
      title: "Formulaire",
    }).success,
  ).toBe(true);
  expect(
    previewMessageSchema.safeParse({
      source: "chagent-preview",
      type: "picked",
      element,
    }).success,
  ).toBe(true);
  expect(
    previewMessageSchema.safeParse({
      source: "chagent-preview",
      type: "pickCancelled",
    }).success,
  ).toBe(true);
});

test("another source or an oversized element is refused", () => {
  expect(
    previewMessageSchema.safeParse({
      source: "elsewhere",
      type: "pickCancelled",
    }).success,
  ).toBe(false);
  expect(
    previewMessageSchema.safeParse({
      source: "chagent-preview",
      type: "picked",
      element: { ...element, html: "x".repeat(2001) },
    }).success,
  ).toBe(false);
});

test("the note keeps the selector, the size and the HTML", () => {
  const t = i18n.getFixedT("fr", "projects");
  const note = elementNote(element, t);
  expect(note).toContain("main > button.primary");
  expect(note).toContain("120 × 40");
  expect(note).toContain('<button class="primary">Envoyer</button>');
});
