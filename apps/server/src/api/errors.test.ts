import { Hono } from "hono";
import { expect, test } from "vitest";
import { AppError } from "../errors.ts";
import { errorHandler } from "./errors.ts";

test("a spawner's refusal is a known state, not a server failure", async () => {
  const app = new Hono()
    .get("/", () => {
      throw new AppError("COMPUTER_NOT_FOUND", "computers:errors.spawner", {
        params: { detail: "The browser is not running." },
      });
    })
    .onError(errorHandler());

  const response = await app.request("/");

  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({ code: "COMPUTER_NOT_FOUND" });
});
