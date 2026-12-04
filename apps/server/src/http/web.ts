import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";

const immutable = "public, max-age=31536000, immutable";
const noCache = "no-cache";

type WebEnv = { Variables: { staticCache: string | undefined } };

function isApiPath(path: string): boolean {
  return path === "/api" || path.startsWith("/api/");
}

function cacheControl(path: string): string {
  return path.includes("/assets/") ? immutable : noCache;
}

/** Serves the built front, with a fallback to index.html for front routes. */
export function webRoutes(webDir: string) {
  const app = new Hono<WebEnv>();
  app.use("*", async (context, next) => {
    // API paths never fall back to index.html.
    if (isApiPath(context.req.path)) {
      return context.json(
        { code: "NOT_FOUND", message: "Route inconnue." },
        404,
      );
    }
    await next();
  });
  // Headers set in onFound are lost when the middleware returns its response,
  // so they are applied to the response afterwards.
  const files = serveStatic<WebEnv>({
    root: webDir,
    onFound: (path, context) => {
      context.set("staticCache", cacheControl(path));
    },
  });
  app.use("*", async (context, next) => {
    const response = await files(context, next);
    const cache = context.get("staticCache");
    if (response && cache) response.headers.set("Cache-Control", cache);
    return response;
  });
  // Front routes get index.html.
  const index = serveStatic({ root: webDir, path: "index.html" });
  app.get("*", async (context, next) => {
    const response = await index(context, next);
    if (response) response.headers.set("Cache-Control", noCache);
    return response;
  });
  return app;
}
