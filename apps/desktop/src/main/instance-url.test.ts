import { expect, test } from "vitest";
import { displayHost, instanceOrigin } from "./instance-url.ts";

test.each([
  ["chagent.teo.dev", "https://chagent.teo.dev"],
  ["  https://chagent.teo.dev/w/abc?x=1 ", "https://chagent.teo.dev"],
  ["localhost:3000", "http://localhost:3000"],
  ["http://192.168.1.20:3000", "http://192.168.1.20:3000"],
  ["mac-mini.local", "http://mac-mini.local"],
])("%s is the instance %s", (input, origin) => {
  expect(instanceOrigin(input)).toEqual({ origin });
});

test.each([
  ["", "empty"],
  ["not a url", "invalid"],
  ["ftp://chagent.teo.dev", "invalid"],
  ["https://me:pw@chagent.teo.dev", "invalid"],
  ["intranet", "invalid"],
  ["http://chagent.teo.dev", "insecure"],
])("%j is refused as %s", (input, error) => {
  expect(instanceOrigin(input)).toEqual({ error });
});

test("the shown host drops the scheme", () => {
  expect(displayHost("https://chagent.teo.dev")).toBe("chagent.teo.dev");
});
