import { renderToStaticMarkup } from "react-dom/server";
import { Streamdown } from "streamdown";
import { expect, test } from "vitest";
import { markdownRehypePlugins } from "./markdown-plugins.ts";

test("a refused link or picture keeps its text, with no English label", () => {
  const html = renderToStaticMarkup(
    <Streamdown mode="static" skipHtml rehypePlugins={markdownRehypePlugins}>
      {"[clic](javascript:alert(1)) ![dessin](data:text/html,x)"}
    </Streamdown>,
  );

  expect(html).toContain("clic");
  expect(html).not.toMatch(/blocked/i);
  expect(html).not.toContain('href="javascript');
});
