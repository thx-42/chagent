# syntax=docker/dockerfile:1

FROM node:26-slim AS build
WORKDIR /app
RUN npm install -g pnpm@12.25.1 \
 && npm cache clean --force
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY apps/spawner/package.json apps/spawner/
# Build scripts are replayed for the packages that need them, without the
# git-only prepare hook (lefthook cannot install outside a repository).
RUN pnpm install --frozen-lockfile --ignore-scripts \
 && pnpm rebuild esbuild
COPY . .
RUN pnpm --filter @chagent/web exec vite build
# chagent-node is one file, installed over SSH on a user's server (D-136).
RUN pnpm --filter @chagent/spawner bundle

FROM build AS deps
WORKDIR /prod
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY apps/spawner/package.json apps/spawner/
# Optional peers of Better Auth (build tools, React), the SQLite sources and
# Codex's voice host are never loaded by the server.
RUN pnpm install --prod --frozen-lockfile --ignore-scripts --filter "@chagent/server..." --filter "@chagent/spawner..." \
 && cd node_modules/.pnpm \
 && rm -rf esbuild@* @esbuild* drizzle-kit@* @types+* react@* react-dom@* \
      better-sqlite3@*/node_modules/better-sqlite3/deps \
 && rm -rf @openai+codex@*-linux-*/node_modules/@openai/codex/vendor/*/codex-resources/voice

FROM node:26-slim AS runtime
WORKDIR /app
# The Codex and Claude binaries verify TLS with the system's root certificates.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates \
 && rm -rf /var/lib/apt/lists/*
RUN groupadd --system --gid 1001 chagent \
 && useradd --system --uid 1001 --gid chagent --home-dir /data chagent \
 && mkdir -p /data /run/chagent-spawner \
 && chown chagent:chagent /data /run/chagent-spawner
ENV NODE_ENV=production \
    CHAGENT_LISTEN=0.0.0.0:8787 \
    CHAGENT_DATA_DIR=/data \
    CHAGENT_WEB_DIR=/app/apps/web/dist
COPY --from=deps /prod ./
COPY --chmod=755 scripts/docker-pnpm.sh /usr/local/bin/pnpm
COPY apps/server/src apps/server/src
COPY apps/server/drizzle apps/server/drizzle
COPY packages/shared/src packages/shared/src
COPY apps/spawner/src apps/spawner/src
COPY --from=build /app/apps/spawner/dist/chagent-node.mjs /app/chagent-node.mjs
COPY --from=build /app/apps/web/dist apps/web/dist
USER chagent
EXPOSE 8787
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8787/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "apps/server/src/main.ts"]
