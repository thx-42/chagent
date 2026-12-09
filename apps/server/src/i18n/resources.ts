import en_agents from "./locales/en/agents.json" with { type: "json" };
import en_api from "./locales/en/api.json" with { type: "json" };
import en_artifacts from "./locales/en/artifacts.json" with { type: "json" };
import en_auth from "./locales/en/auth.json" with { type: "json" };
import en_chat from "./locales/en/chat.json" with { type: "json" };
import en_common from "./locales/en/common.json" with { type: "json" };
import en_computers from "./locales/en/computers.json" with { type: "json" };
import en_machines from "./locales/en/machines.json" with { type: "json" };
import en_mcp from "./locales/en/mcp.json" with { type: "json" };
import en_projects from "./locales/en/projects.json" with { type: "json" };
import en_providers from "./locales/en/providers.json" with { type: "json" };
import en_runs from "./locales/en/runs.json" with { type: "json" };
import en_skills from "./locales/en/skills.json" with { type: "json" };
import fr_agents from "./locales/fr/agents.json" with { type: "json" };
import fr_api from "./locales/fr/api.json" with { type: "json" };
import fr_artifacts from "./locales/fr/artifacts.json" with { type: "json" };
import fr_auth from "./locales/fr/auth.json" with { type: "json" };
import fr_chat from "./locales/fr/chat.json" with { type: "json" };
import fr_common from "./locales/fr/common.json" with { type: "json" };
import fr_computers from "./locales/fr/computers.json" with { type: "json" };
import fr_machines from "./locales/fr/machines.json" with { type: "json" };
import fr_mcp from "./locales/fr/mcp.json" with { type: "json" };
import fr_projects from "./locales/fr/projects.json" with { type: "json" };
import fr_providers from "./locales/fr/providers.json" with { type: "json" };
import fr_runs from "./locales/fr/runs.json" with { type: "json" };
import fr_skills from "./locales/fr/skills.json" with { type: "json" };

const fr = {
  common: fr_common,
  agents: fr_agents,
  api: fr_api,
  artifacts: fr_artifacts,
  auth: fr_auth,
  chat: fr_chat,
  computers: fr_computers,
  machines: fr_machines,
  mcp: fr_mcp,
  projects: fr_projects,
  providers: fr_providers,
  runs: fr_runs,
  skills: fr_skills,
};

const en = {
  common: en_common,
  agents: en_agents,
  api: en_api,
  artifacts: en_artifacts,
  auth: en_auth,
  chat: en_chat,
  computers: en_computers,
  machines: en_machines,
  mcp: en_mcp,
  projects: en_projects,
  providers: en_providers,
  runs: en_runs,
  skills: en_skills,
};

/**
 * Every server catalog, by locale then namespace: one namespace per area.
 * Errors, texts written into the chat, and instructions given to models.
 */
export const resources = { fr, en };

export type Namespace = keyof typeof fr;
export const namespaces = Object.keys(fr) as Namespace[];
