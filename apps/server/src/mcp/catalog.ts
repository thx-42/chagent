import type { Official } from "./officials.ts";

type Entry = Omit<Official, "servers">;

/** An entry that installs one remote server, named after it. */
function one(
  id: string,
  title: string,
  [category, needs]: [Entry["category"], Entry["needs"]],
  url: string,
): Official {
  const servers = [{ name: id, title, url }];
  return { id, title, category, needs, servers };
}

const google = (name: string) => `https://${name}.googleapis.com/mcp/v1`;

/**
 * Our own catalog (D-077). Every remote address answered on 2026-12-05; the
 * `oauth` ones advertise automatic client registration.
 */
export const catalog: readonly Official[] = [
  one(
    "github",
    "GitHub",
    ["dev", "token-or-client"],
    "https://api.githubcopilot.com/mcp/",
  ),
  {
    id: "google",
    title: "Google Workspace",
    category: "work",
    needs: "client",
    servers: [
      { name: "gmail", title: "Gmail", url: google("gmailmcp") },
      { name: "google-drive", title: "Google Drive", url: google("drivemcp") },
      {
        name: "google-calendar",
        title: "Google Agenda",
        url: google("calendarmcp"),
      },
    ],
  },
  {
    id: "browser",
    title: "Playwright",
    category: "search",
    needs: "none",
    servers: [{ name: "browser", title: "Playwright" }],
  },
  one("notion", "Notion", ["work", "oauth"], "https://mcp.notion.com/mcp"),
  one("linear", "Linear", ["work", "oauth"], "https://mcp.linear.app/mcp"),
  one(
    "atlassian",
    "Atlassian",
    ["work", "oauth"],
    "https://mcp.atlassian.com/v1/mcp",
  ),
  one("monday", "monday.com", ["work", "oauth"], "https://mcp.monday.com/mcp"),
  one("clickup", "ClickUp", ["work", "oauth"], "https://mcp.clickup.com/mcp"),
  one("todoist", "Todoist", ["work", "oauth"], "https://ai.todoist.net/mcp"),
  one(
    "airtable",
    "Airtable",
    ["work", "oauth"],
    "https://mcp.airtable.com/mcp",
  ),
  one("miro", "Miro", ["work", "oauth"], "https://mcp.miro.com/"),
  one("granola", "Granola", ["work", "oauth"], "https://mcp.granola.ai/mcp"),
  one("gitlab", "GitLab", ["dev", "oauth"], "https://gitlab.com/api/v4/mcp"),
  one("sentry", "Sentry", ["dev", "oauth"], "https://mcp.sentry.dev/mcp"),
  one(
    "cloudflare",
    "Cloudflare",
    ["dev", "oauth"],
    "https://mcp.cloudflare.com/mcp",
  ),
  one("supabase", "Supabase", ["dev", "oauth"], "https://mcp.supabase.com/mcp"),
  one("neon", "Neon", ["dev", "oauth"], "https://mcp.neon.tech/mcp"),
  one(
    "netlify",
    "Netlify",
    ["dev", "oauth"],
    "https://netlify-mcp.netlify.app/mcp",
  ),
  one("posthog", "PostHog", ["dev", "oauth"], "https://mcp.posthog.com/mcp"),
  one("stripe", "Stripe", ["business", "oauth"], "https://mcp.stripe.com"),
  one("paypal", "PayPal", ["business", "oauth"], "https://mcp.paypal.com/mcp"),
  one(
    "square",
    "Square",
    ["business", "oauth"],
    "https://mcp.squareup.com/mcp",
  ),
  one(
    "intercom",
    "Intercom",
    ["business", "oauth"],
    "https://mcp.intercom.com/mcp",
  ),
  one(
    "webflow",
    "Webflow",
    ["business", "oauth"],
    "https://mcp.webflow.com/mcp",
  ),
  one("wix", "Wix", ["business", "oauth"], "https://mcp.wix.com/mcp"),
  one("tavily", "Tavily", ["search", "oauth"], "https://mcp.tavily.com/mcp"),
  one("exa", "Exa", ["search", "none"], "https://mcp.exa.ai/mcp"),
  one(
    "context7",
    "Context7",
    ["search", "none"],
    "https://mcp.context7.com/mcp",
  ),
  one(
    "deepwiki",
    "DeepWiki",
    ["search", "none"],
    "https://mcp.deepwiki.com/mcp",
  ),
  one(
    "mslearn",
    "Microsoft Learn",
    ["search", "none"],
    "https://learn.microsoft.com/api/mcp",
  ),
  one(
    "huggingface",
    "Hugging Face",
    ["search", "none"],
    "https://huggingface.co/mcp",
  ),
];
