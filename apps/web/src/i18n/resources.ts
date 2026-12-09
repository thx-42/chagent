import en_agents from "./locales/en/agents.json" with { type: "json" };
import en_artifacts from "./locales/en/artifacts.json" with { type: "json" };
import en_auth from "./locales/en/auth.json" with { type: "json" };
import en_avatar from "./locales/en/avatar.json" with { type: "json" };
import en_birth from "./locales/en/birth.json" with { type: "json" };
import en_chat from "./locales/en/chat.json" with { type: "json" };
import en_common from "./locales/en/common.json" with { type: "json" };
import en_computer from "./locales/en/computer.json" with { type: "json" };
import en_dms from "./locales/en/dms.json" with { type: "json" };
import en_mcp from "./locales/en/mcp.json" with { type: "json" };
import en_models from "./locales/en/models.json" with { type: "json" };
import en_onboarding from "./locales/en/onboarding.json" with { type: "json" };
import en_projects from "./locales/en/projects.json" with { type: "json" };
import en_rooms from "./locales/en/rooms.json" with { type: "json" };
import en_safe from "./locales/en/safe.json" with { type: "json" };
import en_settings from "./locales/en/settings.json" with { type: "json" };
import en_shell from "./locales/en/shell.json" with { type: "json" };
import en_workflows from "./locales/en/workflows.json" with { type: "json" };
import fr_agents from "./locales/fr/agents.json" with { type: "json" };
import fr_artifacts from "./locales/fr/artifacts.json" with { type: "json" };
import fr_auth from "./locales/fr/auth.json" with { type: "json" };
import fr_avatar from "./locales/fr/avatar.json" with { type: "json" };
import fr_birth from "./locales/fr/birth.json" with { type: "json" };
import fr_chat from "./locales/fr/chat.json" with { type: "json" };
import fr_common from "./locales/fr/common.json" with { type: "json" };
import fr_computer from "./locales/fr/computer.json" with { type: "json" };
import fr_dms from "./locales/fr/dms.json" with { type: "json" };
import fr_mcp from "./locales/fr/mcp.json" with { type: "json" };
import fr_models from "./locales/fr/models.json" with { type: "json" };
import fr_onboarding from "./locales/fr/onboarding.json" with { type: "json" };
import fr_projects from "./locales/fr/projects.json" with { type: "json" };
import fr_rooms from "./locales/fr/rooms.json" with { type: "json" };
import fr_safe from "./locales/fr/safe.json" with { type: "json" };
import fr_settings from "./locales/fr/settings.json" with { type: "json" };
import fr_shell from "./locales/fr/shell.json" with { type: "json" };
import fr_workflows from "./locales/fr/workflows.json" with { type: "json" };

const fr = {
  common: fr_common,
  agents: fr_agents,
  rooms: fr_rooms,
  artifacts: fr_artifacts,
  auth: fr_auth,
  avatar: fr_avatar,
  birth: fr_birth,
  chat: fr_chat,
  computer: fr_computer,
  dms: fr_dms,
  mcp: fr_mcp,
  models: fr_models,
  onboarding: fr_onboarding,
  projects: fr_projects,
  safe: fr_safe,
  settings: fr_settings,
  shell: fr_shell,
  workflows: fr_workflows,
};

const en = {
  common: en_common,
  agents: en_agents,
  rooms: en_rooms,
  artifacts: en_artifacts,
  auth: en_auth,
  avatar: en_avatar,
  birth: en_birth,
  chat: en_chat,
  computer: en_computer,
  dms: en_dms,
  mcp: en_mcp,
  models: en_models,
  onboarding: en_onboarding,
  projects: en_projects,
  safe: en_safe,
  settings: en_settings,
  shell: en_shell,
  workflows: en_workflows,
};

/** Every catalog, by locale then namespace: one namespace per feature folder. */
export const resources = { fr, en };

export type Namespace = keyof typeof fr;
export const namespaces = Object.keys(fr) as Namespace[];
