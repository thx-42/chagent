import { expect, test } from "vitest";
import { editorAddress } from "./session-editor.tsx";

test("VS Code opens the folder the session works in, whatever the entry address already carries", () => {
  const entry = "https://p-abc.localhost:8787/__chagent/enter?t=tok123";
  const url = new URL(editorAddress(entry, "/workspace/.chagent/sessions/s1"));
  expect(url.searchParams.get("t")).toBe("tok123");
  expect(url.searchParams.get("to")).toBe(
    "/?folder=%2Fworkspace%2F.chagent%2Fsessions%2Fs1",
  );
  // The relay reads `to` as a path of its own origin: it never leaves it.
  expect(url.origin).toBe("https://p-abc.localhost:8787");
});
