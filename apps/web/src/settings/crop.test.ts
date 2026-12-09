import { describe, expect, it } from "vitest";
import { squareCrop, toCropRect } from "./crop.ts";

describe("squareCrop", () => {
  it("keeps a square source whole", () => {
    expect(squareCrop(600, 600)).toEqual({ sx: 0, sy: 0, size: 600 });
  });

  it("crops the sides of a landscape source", () => {
    expect(squareCrop(1000, 400)).toEqual({ sx: 300, sy: 0, size: 400 });
  });

  it("crops the top and bottom of a portrait source", () => {
    expect(squareCrop(400, 1000)).toEqual({ sx: 0, sy: 300, size: 400 });
  });
});

describe("toCropRect", () => {
  it("turns the framed pixels into a square crop", () => {
    expect(
      toCropRect({ x: 120.4, y: 40.6, width: 200.2, height: 199.8 }),
    ).toEqual({ sx: 120, sy: 41, size: 200 });
  });
});
