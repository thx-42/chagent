import { expect, test } from "vitest";
import { withEditor } from "./editor-script.ts";
import { filesPolicy } from "./page.ts";

test("a board carries the screenshot build before the editor, before </body>", () => {
  const page = withEditor("<html><body><p>Hi</p></body></html>");
  const library = page.indexOf("modernScreenshot");
  const editor = page.indexOf('chagent: "design"');
  expect(library).toBeGreaterThan(0);
  expect(editor).toBeGreaterThan(library);
  expect(page.endsWith("</script></body></html>")).toBe(true);
});

test("only a design's board may fetch its fonts, for the PNG", () => {
  const connect = (policy: string) =>
    policy.split("; ").find((rule) => rule.startsWith("connect-src"));
  expect(connect(filesPolicy("https://x/f/", true))).toContain(
    "https://fonts.gstatic.com",
  );
  expect(connect(filesPolicy("https://x/f/"))).not.toContain("fonts");
});
