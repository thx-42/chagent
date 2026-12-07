import { describe, expect, it } from "vitest";
import { accessQueue, commandLabel } from "./git-access-model.ts";

const ask = (askId: string, askedAt: string) => ({
  askId,
  host: "github.com",
  path: null,
  command: "git push",
  askedAt,
  keyName: null,
});

describe("accessQueue", () => {
  it("shows the oldest ask and counts the others", () => {
    const queue = accessQueue([
      ask("b", "2026-12-08T10:00:05.000Z"),
      ask("a", "2026-12-08T10:00:01.000Z"),
      ask("c", "2026-12-08T10:00:09.000Z"),
    ]);
    expect(queue.first?.askId).toBe("a");
    expect(queue.more).toBe(2);
  });

  it("is empty without asks", () => {
    expect(accessQueue([])).toEqual({ first: null, more: 0 });
  });
});

describe("commandLabel", () => {
  it("keeps git and its subcommand, past options and paths", () => {
    expect(
      commandLabel("/usr/bin/git -c core.quotepath=off push -u origin HEAD"),
    ).toBe("git push");
    expect(commandLabel("git -C /workspace fetch --prune")).toBe("git fetch");
    expect(commandLabel("git")).toBe("git");
  });

  it("shortens another program's long command line", () => {
    expect(commandLabel("")).toBe("git");
    expect(commandLabel(`npm run ${"x".repeat(60)}`)).toHaveLength(40);
  });
});
