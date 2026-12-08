import { Hono } from "hono";
import type { UpgradeWebSocket } from "hono/ws";
import type { Logger } from "pino";
import { requireRunning } from "../api/project-files-routes.ts";
import { requireMember, requireUser, type SessionEnv } from "../api/session.ts";
import type { Auth } from "../auth/auth.ts";
import type { Database } from "../db/database.ts";
import type { MachineLinks } from "../machines/machine-links.ts";
import { projectOf } from "../projects/project-store.ts";
import type { ScreenRelay } from "./screen-relay.ts";
import { bytesOf, screenEnd } from "./screen-route.ts";

type Deps = {
  auth: Auth;
  db: Database;
  links: Pick<MachineLinks, "of">;
  relay: ScreenRelay;
  logger: Logger;
};

/**
 * The screen of a project's browser (D-142), on the computers' screen relay:
 * the spawner joins it from inside the browser. Same rights as the project.
 */
export function mountBrowserScreen(
  app: Hono,
  upgrade: UpgradeWebSocket,
  deps: Deps,
): void {
  const screens = new Hono<
    SessionEnv & { Variables: { projectId: string; machineId: string } }
  >();
  screens.use("*", requireUser(deps.auth));
  const handler = upgrade((context) => {
    const { projectId, machineId } = context.var;
    let sessionId = "";
    return {
      async onOpen(_event, socket) {
        sessionId = deps.relay.open(screenEnd(socket));
        try {
          await deps.links.of(machineId).request({
            type: "screen.open",
            projectId,
            sessionId,
          });
        } catch (error) {
          deps.logger.warn({ err: error, projectId }, "Browser screen failed");
          deps.relay.end(sessionId);
        }
      },
      onMessage(event) {
        const bytes = bytesOf(event.data);
        if (bytes) deps.relay.fromBrowser(sessionId, bytes);
      },
      onClose() {
        deps.relay.end(sessionId);
      },
    };
  });
  screens.get(
    "/workspaces/:workspaceId/projects/:projectId/browser/screen",
    async (context, next) => {
      const workspaceId = context.req.param("workspaceId") ?? "";
      const projectId = context.req.param("projectId") ?? "";
      requireMember(deps.db, context.var.userId, workspaceId);
      const project = projectOf(deps.db, workspaceId, projectId);
      requireRunning(deps.db, projectId);
      context.set("projectId", projectId);
      context.set("machineId", project.machineId);
      await next();
    },
    handler,
  );
  app.route("/api", screens);
}
