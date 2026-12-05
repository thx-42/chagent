import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { loadVapid } from "./vapid.ts";

test("keeps the same VAPID keys and a private file", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "chagent-vapid-"));
  try {
    const first = await loadVapid(dataDir, "https://chagent.example.test");
    const second = await loadVapid(dataDir, "https://chagent.example.test");

    expect(second.publicKey).toBe(first.publicKey);
    expect(second.privateKey).toBe(first.privateKey);
    expect(first.publicKey).toMatch(/^[A-Za-z0-9_-]{87}$/);
    expect(first.subject).toBe("https://chagent.example.test");

    const file = await stat(join(dataDir, "vapid.json"));
    expect(file.mode & 0o777).toBe(0o600);
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});
