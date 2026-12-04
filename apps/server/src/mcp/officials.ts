import type { McpServerConfig, OfficialNeeds } from "@chagent/shared";
import { AppError } from "../errors.ts";
import type { NewMcpServer } from "./store.ts";

export type OfficialInput = {
  clientId?: string | undefined;
  clientSecret?: string | undefined;
  token?: string | undefined;
};

export type Official = {
  id: string;
  title: string;
  needs: OfficialNeeds;
  /** The servers this entry installs, in order. */
  servers: readonly string[];
};

export const officials: readonly Official[] = [
  {
    id: "github",
    title: "GitHub",
    needs: "token-or-client",
    servers: ["github"],
  },
  {
    id: "google",
    title: "Google Workspace",
    needs: "client",
    servers: ["gmail", "google-drive", "google-calendar"],
  },
  { id: "notion", title: "Notion", needs: "oauth", servers: ["notion"] },
  { id: "linear", title: "Linear", needs: "oauth", servers: ["linear"] },
  {
    id: "browser",
    title: "Playwright",
    needs: "none",
    servers: ["browser"],
  },
];

const githubUrl = "https://api.githubcopilot.com/mcp/";

function missing(title: string): AppError {
  return new AppError("MCP_OFFICIAL_INPUT", "mcp:errors.officialInput", {
    params: { name: title },
  });
}

function unknown(): AppError {
  return new AppError("NOT_FOUND", "api:errors.notFound");
}

function github(input: OfficialInput): NewMcpServer[] {
  const title = "GitHub";
  if (input.token) {
    return [
      {
        name: "github",
        title,
        config: {
          kind: "remote",
          url: githubUrl,
          headers: { Authorization: `Bearer ${input.token}` },
        },
      },
    ];
  }
  if (!input.clientId || !input.clientSecret) throw missing(title);
  return [
    {
      name: "github",
      title,
      config: {
        kind: "remote",
        url: githubUrl,
        headers: {},
        oauth: { clientId: input.clientId, clientSecret: input.clientSecret },
      },
    },
  ];
}

function googleConfig(
  url: string,
  oauth: { clientId: string; clientSecret: string },
): McpServerConfig {
  return { kind: "remote", url, headers: {}, oauth };
}

function google(input: OfficialInput): NewMcpServer[] {
  if (!input.clientId || !input.clientSecret) {
    throw missing("Google Workspace");
  }
  const oauth = { clientId: input.clientId, clientSecret: input.clientSecret };
  return [
    {
      name: "gmail",
      title: "Gmail",
      config: googleConfig("https://gmailmcp.googleapis.com/mcp/v1", oauth),
    },
    {
      name: "google-drive",
      title: "Google Drive",
      config: googleConfig("https://drivemcp.googleapis.com/mcp/v1", oauth),
    },
    {
      name: "google-calendar",
      title: "Google Agenda",
      config: googleConfig("https://calendarmcp.googleapis.com/mcp/v1", oauth),
    },
  ];
}

function oauthServer(name: string, title: string, url: string): NewMcpServer[] {
  return [
    {
      name,
      title,
      config: { kind: "remote", url, headers: {}, oauth: {} },
    },
  ];
}

/** The servers installed by one official entry; missing inputs are a 400. */
export function officialServers(
  id: string,
  input: OfficialInput,
): NewMcpServer[] {
  switch (id) {
    case "github":
      return github(input);
    case "google":
      return google(input);
    case "notion":
      return oauthServer("notion", "Notion", "https://mcp.notion.com/mcp");
    case "linear":
      return oauthServer("linear", "Linear", "https://mcp.linear.app/mcp");
    case "browser":
      return [
        {
          name: "browser",
          title: "Playwright",
          config: {
            kind: "local",
            command: "chagent-browser-mcp",
            args: [],
            env: {},
          },
        },
      ];
    default:
      throw unknown();
  }
}
